package org.myanmarpractice.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.StatFs
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.preferencesDataStore
import androidx.room.withTransaction
import com.google.gson.Gson
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import retrofit2.HttpException
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import javax.inject.Inject
import javax.inject.Singleton

private val Context.offlinePreferences by preferencesDataStore("offline_preferences")
private val digestPattern = Regex("[0-9a-f]{64}")
private val ownerPattern = Regex("[0-9a-fA-F-]{36}")
private const val maxAssetBytes = 262144L
private const val maxEntryBytes = 65536

fun contentHash(bytes: ByteArray): String =
    MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
fun manifestHash(items: List<PackReference>): String =
    contentHash(items.joinToString("\n") { "${it.revisionId}:${it.checksum}" }.encodeToByteArray())

class OfflineDataError(val reason: String) : IOException(reason)

@Singleton
class OfflineSettings @Inject constructor(@param:ApplicationContext private val context: Context) {
    private val connectivity = context.getSystemService(ConnectivityManager::class.java)
    fun connected() = connectivity.getNetworkCapabilities(connectivity.activeNetwork)
        ?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
    fun wifi() = connectivity.getNetworkCapabilities(connectivity.activeNetwork)
        ?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
    fun connection() = callbackFlow {
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onLost(network: Network) { trySend(false) }
            override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
                trySend(capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET))
            }
        }
        connectivity.registerDefaultNetworkCallback(callback)
        trySend(connected())
        awaitClose { connectivity.unregisterNetworkCallback(callback) }
    }.distinctUntilChanged()
    fun wifiOnly(owner: String) = context.offlinePreferences.data.map { it[key(owner)] ?: true }
    suspend fun wifiOnly(owner: String, value: Boolean) { context.offlinePreferences.edit { it[key(owner)] = value } }
    private fun key(owner: String) = booleanPreferencesKey("wifi_$owner")
}

@Singleton
class OfflineDownloads @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val db: LocalDatabase,
    private val api: OfflineApi,
    private val sessions: SessionStore,
    private val gson: Gson,
    private val access: OfflineAccess = OfflineAccess(context),
) {
    private val dao = db.offline()
    private val storageLock = Mutex()

    fun packs(owner: String) = dao.observePacks(owner)
    fun transfers(owner: String) = dao.observeTransfers(owner)
    suspend fun catalog(owner: String, after: String?, query: String?) =
        sessions.authorized(owner) { api.catalog(it, after, query) }

    suspend fun manifest(owner: String, id: String) = sessions.authorized(owner) { api.manifest(it, id) }

    suspend fun updateAvailable(owner: String, pack: OfflinePack): Boolean {
        if (pack.id.isPremiumPack()) return reauthorize(owner, pack.id)
        val changed = try {
            !sessions.authorized(owner) { api.changes(it, pack.id, pack.cursor) }.unchanged
        } catch (error: HttpException) {
            if (error.code() != 409) throw error
            val current = manifest(owner, pack.id)
            if (current.version == pack.version) dao.savePackCursor(owner, pack.id, current.version, current.cursor)
            current.version != pack.version
        }
        dao.markUpdate(owner, pack.id, changed, System.currentTimeMillis())
        return changed
    }

    suspend fun reauthorize(owner: String, id: String): Boolean = withContext(Dispatchers.IO) {
        storageLock.withLock {
            val pack = dao.pack(owner, id) ?: return@withLock false
            if (!id.isPremiumPack()) return@withLock false
            val anchor = access.elapsed()
            val current = try { manifest(owner, id) } catch (error: HttpException) {
                if (error.code() !in listOf(403, 404)) throw error
                dao.invalidateAuthorization(owner, id, pack.version)
                dao.markUpdate(owner, id, false, System.currentTimeMillis())
                return@withLock false
            }
            validateManifest(id, current)
            if (current.version != pack.version) {
                dao.invalidateAuthorization(owner, id, pack.version)
                dao.markUpdate(owner, id, true, System.currentTimeMillis())
                return@withLock true
            }
            dao.savePack(access.attach(pack.copy(cursor = current.cursor, updateAvailable = false,
                checkedAt = System.currentTimeMillis()), current.authorization, anchor))
            false
        }
    }

    suspend fun clearAuthorizations(owner: String) = storageLock.withLock { dao.clearAuthorizations(owner) }

    suspend fun download(owner: String, packId: String, workId: String, progress: suspend (Long, Long) -> Unit) =
        withContext(Dispatchers.IO) {
            val anchor = access.elapsed()
            val manifest = manifest(owner, packId)
            validateManifest(packId, manifest)
            val dir = folder(owner).also { it.mkdirs() }
            val old = dao.questions(owner, packId).associateBy { it.revisionId }
            val entries = manifest.items.associateBy { it.revisionId }
            val payloads = old.values.filter { row ->
                entries[row.revisionId]?.checksum == row.checksum && contentHash(row.payload.encodeToByteArray()) == row.checksum
            }.associate { it.revisionId to it.payload }.toMutableMap()
            val missing = manifest.items.filterNot { it.revisionId in payloads }
            val assets = manifest.assets.associateBy { it.id }
            val needed = missing.sumOf { it.bytes.toLong() } + storageLock.withLock {
                clean(owner, dir)
                manifest.assets.distinctBy { it.checksum }.filterNot { fileMatches(dir, it) }.sumOf { it.bytes }
            }
            if (needed > 0 && StatFs(dir.absolutePath).availableBytes < needed + 4L * 1024 * 1024) {
                throw OfflineDataError("NO_SPACE")
            }
            var done = manifest.items.filter { it.revisionId in payloads }.sumOf { it.bytes.toLong() }
            progress(done, manifest.bytes)
            missing.chunked(20).forEach { chunk ->
                val batch = sessions.authorized(owner) {
                    api.content(it, packId, manifest.version, chunk.joinToString(",") { row -> row.revisionId })
                }
                checked(batch.version == manifest.version && batch.items.map { it.revisionId } == chunk.map { it.revisionId })
                batch.items.zip(chunk).forEach { (entry, reference) ->
                    val bytes = entry.payload.encodeToByteArray()
                    checked(bytes.size.toLong() == reference.bytes && entry.bytes == reference.bytes && entry.checksum == reference.checksum &&
                        contentHash(bytes) == reference.checksum)
                    payloads[entry.revisionId] = entry.payload
                    done += reference.bytes
                }
                progress(done, manifest.bytes)
            }
            val questions = manifest.items.mapIndexed { index, reference ->
                val payload = requireNotNull(payloads[reference.revisionId])
                val question = gson.fromJson(payload, OfflineQuestion::class.java)
                checked(question.id == reference.revisionId && question.options.size in 2..8 &&
                    question.isPremium == packId.isPremiumPack() &&
                    question.type in setOf("SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE"))
                val keys = question.options.count { it.isCorrect }
                checked(if (question.type == "MULTIPLE_CHOICE") keys >= 2 else keys == 1)
                listOfNotNull(question.image, question.explanationImage).forEach {
                    checked(assets[it.id] == PackAsset(it.id, it.bytes, it.checksum))
                }
                OfflinePackQuestion(owner, packId, question.id, question.questionId, question.topic.id,
                    index, reference.checksum, payload)
            }
            // Only asset staging and installation need exclusive access to the shared files.
            storageLock.withLock {
                if (dao.transfer(owner, packId)?.workId != workId) throw CancellationException("Download superseded")
                val toDownload = manifest.assets.distinctBy { it.checksum }.filterNot { fileMatches(dir, it) }
                val missingHashes = toDownload.mapTo(mutableSetOf()) { it.checksum }
                done += manifest.assets.filterNot { it.checksum in missingHashes }.sumOf { it.bytes }
                try {
                    for (asset in toDownload) {
                        downloadAsset(owner, packId, asset, dir)
                        done += manifest.assets.filter { it.checksum == asset.checksum }.sumOf { it.bytes }
                        progress(done, manifest.bytes)
                    }
                    db.withTransaction {
                        if (dao.transfer(owner, packId)?.workId != workId) throw CancellationException("Download superseded")
                        val now = System.currentTimeMillis()
                        val pack = OfflinePack(owner, packId, manifest.subject.id, manifest.subject.name, manifest.topic?.name,
                            manifest.version, manifest.cursor, manifest.count, manifest.bytes, now, checkedAt = now,
                            schoolGrade = manifest.subject.schoolGrade, applicability = manifest.subject.applicability)
                        dao.savePack(access.attach(pack, manifest.authorization, anchor))
                        dao.clearQuestions(owner, packId)
                        dao.clearAssets(owner, packId)
                        dao.addQuestions(questions)
                        dao.addAssets(manifest.assets.distinctBy { it.checksum }.map { OfflinePackAsset(owner, packId, it.checksum, it.bytes) })
                    }
                } finally {
                    // Remove staged files without touching assets referenced by committed packs or past attempts.
                    withContext(kotlinx.coroutines.NonCancellable) { clean(owner, dir) }
                }
            }
        }

    suspend fun delete(owner: String, pack: String) = withContext(Dispatchers.IO) {
        storageLock.withLock {
            db.withTransaction {
                dao.deletePack(owner, pack)
                dao.clearTransfer(owner, pack)
            }
            clean(owner, folder(owner))
        }
    }

    suspend fun clearAccount(owner: String) = withContext(Dispatchers.IO) {
        storageLock.withLock {
            db.withTransaction {
                dao.clearPacks(owner)
                dao.clearTransfers(owner)
                dao.clearSessions(owner)
                dao.clearBookmarks(owner)
                dao.clearSync(owner)
                dao.deleteQuestionAllowance(owner)
                db.outbox().clearOwner(owner)
                db.cache().clear(owner)
            }
            folder(owner).deleteRecursively()
        }
    }

    suspend fun clean(owner: String) = withContext(Dispatchers.IO) {
        storageLock.withLock { clean(owner, folder(owner)) }
    }

    suspend fun bytes(owner: String) = withContext(Dispatchers.IO) {
        dao.packTextBytes(owner) + dao.historyTextBytes(owner) +
            folder(owner).listFiles().orEmpty().filter { it.name.endsWith(".webp") }.sumOf { it.length() }
    }

    suspend fun image(owner: String, checksum: String): Bitmap? = withContext(Dispatchers.IO) {
        if (!digestPattern.matches(checksum)) null
        else BitmapFactory.decodeFile(File(folder(owner), "$checksum.webp").absolutePath)
    }

    private fun folder(owner: String): File {
        require(ownerPattern.matches(owner))
        return File(context.filesDir, "offline/$owner")
    }

    private suspend fun clean(owner: String, dir: File) {
        val referenced = dao.referencedAssets(owner).toSet()
        dir.listFiles()?.forEach { file ->
            if (file.isFile && (file.name.endsWith(".part") ||
                    file.name.endsWith(".webp") && file.name.removeSuffix(".webp") !in referenced)) file.delete()
        }
    }

    private fun fileMatches(dir: File, asset: PackAsset): Boolean {
        val file = File(dir, "${asset.checksum}.webp")
        return file.isFile && file.length() == asset.bytes && contentHash(file.readBytes()) == asset.checksum
    }

    private suspend fun downloadAsset(owner: String, pack: String, asset: PackAsset, dir: File) {
        val temp = File.createTempFile("diagram-", ".part", dir)
        try {
            sessions.authorized(owner) { api.asset(it, pack, asset.id) }.use { response ->
                checked(response.contentType()?.toString() == "image/webp")
                response.byteStream().use { input ->
                    temp.outputStream().use { output ->
                        val buffer = ByteArray(8192)
                        var count = 0L
                        while (true) {
                            currentCoroutineContext().ensureActive()
                            val read = input.read(buffer)
                            if (read == -1) break
                            count += read
                            checked(count <= asset.bytes)
                            output.write(buffer, 0, read)
                        }
                    }
                }
            }
            checked(temp.length() == asset.bytes && contentHash(temp.readBytes()) == asset.checksum)
            val target = File(dir, "${asset.checksum}.webp")
            // A verified file with this hash can be reused by all the user's packs.
            if (!temp.renameTo(target)) {
                if (!fileMatches(dir, asset)) throw OfflineDataError("STORAGE_WRITE")
            }
        } finally {
            temp.delete()
        }
    }

    private fun validateManifest(packId: String, manifest: PackManifest) {
        val grant = manifest.authorization
        checked(if (packId.isPremiumPack()) grant != null && grant.issuedAtMs > 0 &&
            grant.validForMs in 1..maxOfflineAuthorizationMs && grant.token.length in 1..5600 else grant == null)
        checked(manifest.id == packId && manifest.count == manifest.items.size && manifest.count in 0..60 &&
            manifest.items.map { it.revisionId }.distinct().size == manifest.count &&
            manifest.assets.size <= 120 && manifest.assets.map { it.id }.distinct().size == manifest.assets.size &&
            digestPattern.matches(manifest.version) &&
            manifest.items.all { it.bytes in 1..maxEntryBytes && digestPattern.matches(it.checksum) } &&
            manifest.assets.all { it.bytes in 1..maxAssetBytes && digestPattern.matches(it.checksum) } &&
            manifest.bytes == manifest.items.sumOf { it.bytes.toLong() } + manifest.assets.sumOf { it.bytes } &&
            manifestHash(manifest.items) == manifest.checksum)
    }

    private fun checked(valid: Boolean) {
        if (!valid) throw OfflineDataError("CHECKSUM")
    }
}
