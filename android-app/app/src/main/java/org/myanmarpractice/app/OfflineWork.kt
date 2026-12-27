package org.myanmarpractice.app

import android.content.Context
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Build
import androidx.hilt.work.HiltWorker
import androidx.room.withTransaction
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.google.gson.Gson
import com.google.gson.JsonParser
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import retrofit2.HttpException
import java.io.IOException
import java.net.URI
import java.util.UUID
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.random.Random

private const val OWNER = "owner"
private const val PACK = "pack"
private const val MANUAL = "manual"
private const val batchSize = 20
private const val syncBodyBudget = 90_000
private val localBackend = BuildConfig.DEBUG && URI(BuildConfig.API_URL).host in setOf("localhost", "127.0.0.1", "10.0.2.2")
private val connected = networkConstraints(wifiOnly = false)
private fun accountTag(owner: String) = "offline:$owner"
private fun packWork(owner: String, pack: String) = "offline:download:$owner:$pack"

private fun networkConstraints(wifiOnly: Boolean): Constraints {
    val fallback = if (wifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED
    val constraints = Constraints.Builder()
    if (Build.VERSION.SDK_INT >= 28 && (localBackend || wifiOnly)) {
        val request = NetworkRequest.Builder().addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        if (wifiOnly) request.addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            .addCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
        return constraints.setRequiredNetworkRequest(request.build(), fallback).build()
    }
    return constraints.setRequiredNetworkType(fallback).build()
}

@Singleton
class OfflineWork @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val db: LocalDatabase,
    private val settings: OfflineSettings,
) {
    private val manager get() = WorkManager.getInstance(context)
    private val downloadsLock = Mutex()

    fun enqueueSync(owner: String, manual: Boolean = false) {
        val request = OneTimeWorkRequestBuilder<OfflineSyncWorker>().setInputData(workDataOf(OWNER to owner, MANUAL to manual))
            .setConstraints(connected).setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .setInitialDelay(if (manual) 0 else Random.nextLong(1, 9), TimeUnit.SECONDS)
            .addTag(accountTag(owner)).build()
        manager.enqueueUniqueWork("offline:sync:$owner", if (manual) ExistingWorkPolicy.REPLACE else ExistingWorkPolicy.KEEP, request)
    }

    fun enable(owner: String) {
        val periodic = PeriodicWorkRequestBuilder<OfflineSyncWorker>(12, TimeUnit.HOURS)
            .setInputData(workDataOf(OWNER to owner)).setConstraints(connected)
            .setInitialDelay(12, TimeUnit.HOURS).addTag(accountTag(owner)).build()
        manager.enqueueUniquePeriodicWork("offline:periodic:$owner", ExistingPeriodicWorkPolicy.UPDATE, periodic)
        val notificationPoll = PeriodicWorkRequestBuilder<NotificationPollWorker>(15, TimeUnit.MINUTES)
            .setInputData(workDataOf(OWNER to owner)).setConstraints(connected)
            .setInitialDelay(15, TimeUnit.MINUTES).addTag(accountTag(owner)).build()
        manager.enqueueUniquePeriodicWork("notifications:poll:$owner", ExistingPeriodicWorkPolicy.KEEP, notificationPoll)
        enqueueSync(owner)
    }

    suspend fun download(owner: String, pack: String, name: String, replace: Boolean = false) = downloadsLock.withLock {
        val dao = db.offline()
        val previous = dao.transfer(owner, pack)
        val constraints = networkConstraints(settings.wifiOnly(owner).first())
        if (!replace && previous != null && previous.status in setOf("QUEUED", "DOWNLOADING", "RETRYING")) {
            val workId = runCatching { UUID.fromString(previous.workId) }.getOrNull()
            val scheduled = workId?.let { manager.getWorkInfoByIdFlow(it).first() }
            if (scheduled != null && !scheduled.state.isFinished && scheduled.constraints == constraints) return@withLock
        }
        val work = OneTimeWorkRequestBuilder<OfflineDownloadWorker>()
            .setInputData(workDataOf(OWNER to owner, PACK to pack))
            .setConstraints(constraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .addTag(accountTag(owner)).build()
        dao.saveTransfer(OfflineTransfer(owner, pack, work.id.toString(), name))
        manager.enqueueUniqueWork(packWork(owner, pack), ExistingWorkPolicy.REPLACE, work)
    }

    suspend fun cancelDownload(owner: String, pack: String) = downloadsLock.withLock {
        val dao = db.offline()
        val transfer = dao.transfer(owner, pack) ?: return@withLock
        // Invalidate the work ID before cancellation so a finishing worker cannot overwrite the UI state.
        dao.saveTransfer(transfer.copy(workId = "", status = "CANCELED", error = null))
        manager.cancelUniqueWork(packWork(owner, pack))
    }

    suspend fun setWifiOnly(owner: String, value: Boolean) {
        settings.wifiOnly(owner, value)
        db.offline().activeTransfers(owner).forEach { download(owner, it.packId, it.name, replace = true) }
    }

    suspend fun cancelAccount(owner: String) {
        db.offline().activeTransfers(owner).forEach { cancelDownload(owner, it.packId) }
        manager.cancelAllWorkByTag(accountTag(owner))
    }
}

@HiltWorker
class OfflineDownloadWorker @AssistedInject constructor(
    @Assisted context: Context, @Assisted params: WorkerParameters,
    private val db: LocalDatabase, private val downloads: OfflineDownloads, private val settings: OfflineSettings,
) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val owner = inputData.getString(OWNER) ?: return Result.failure()
        val pack = inputData.getString(PACK) ?: return Result.failure()
        val dao = db.offline()
        val work = id.toString()
        if (dao.transfer(owner, pack)?.workId != work) return Result.success()
        var done = 0L
        var total = 0L
        suspend fun state(status: String, error: String? = null) = dao.updateTransfer(owner, pack, work, status, done, total, error)
        return try {
            val wifiOnly = settings.wifiOnly(owner).first()
            if (wifiOnly && !settings.wifi()) {
                state("RETRYING", "WIFI_REQUIRED")
                return Result.retry()
            }
            state("DOWNLOADING")
            downloads.download(owner, pack, work) { received, expected ->
                currentCoroutineContext().ensureActive()
                if (wifiOnly && !settings.wifi()) throw OfflineDataError("WIFI_REQUIRED")
                done = received
                total = expected
                state("DOWNLOADING")
            }
            state("COMPLETE")
            Result.success()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: SignInRequired) {
            state("FAILED", "AUTH_REQUIRED")
            Result.failure()
        } catch (error: Exception) {
            val reason = (error as? OfflineDataError)?.reason ?: when {
                error is HttpException && error.code() == 404 -> "QUESTION_UNAVAILABLE"
                error is HttpException && error.code() == 403 && pack.isPremiumPack() -> "PREMIUM_OFFLINE_LOCKED"
                error is HttpException && error.code() == 409 -> "PACK_CHANGED"
                error is IOException && error.message.orEmpty().contains("ENOSPC") -> "NO_SPACE"
                else -> "DOWNLOAD_FAILED"
            }
            val retry = reason == "WIFI_REQUIRED" || runAttemptCount < 4 &&
                (reason == "PACK_CHANGED" || reason == "DOWNLOAD_FAILED" && transientOfflineError(error))
            state(if (retry) "RETRYING" else "FAILED", reason)
            if (retry) Result.retry() else Result.failure()
        }
    }
}

@Singleton
class OfflineSynchronizer @Inject constructor(
    private val db: LocalDatabase,
    private val api: OfflineApi,
    private val sessions: SessionStore,
    private val downloads: OfflineDownloads,
    private val work: OfflineWork,
    private val gson: Gson,
) {
    private val syncLock = Mutex()
    private val dao = db.offline()
    private val outbox = db.outbox()

    fun state(owner: String) = dao.observeSync(owner)
    fun queued(owner: String) = outbox.queued(owner)
    fun conflicts(owner: String) = outbox.conflicts(owner)
    internal fun resultSyncStatus(owner: String, sessionId: String) = outbox.sessionQueueStatus(owner, sessionId).map {
        when (it) {
            null -> OfflineResultSyncStatus.SYNCED
            "CONFLICT" -> OfflineResultSyncStatus.NEEDS_REVIEW
            else -> OfflineResultSyncStatus.WAITING
        }
    }
    fun summary(state: OfflineSyncState?) = state?.summary?.let { gson.fromJson(it, LearningSummary::class.java) }

    suspend fun run(owner: String, forceContentCheck: Boolean = false): Boolean = syncLock.withLock {
        setState(owner, "SYNCING")
        try {
            // A worker started for a signed-out account must stop before its first upload.
            if (sessions.localAccount()?.id != owner) throw SignInRequired()
            val pending = upload(owner)
            val moreProgress = refreshProgress(owner)
            refreshPacks(owner, forceContentCheck)
            val retry = pending || moreProgress
            if (!retry) dao.pruneSyncedHistory(owner, keep = 250)
            setState(owner, if (retry) "PENDING" else "SYNCED", success = !retry)
            retry
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: SignInRequired) {
            setState(owner, "AUTH_REQUIRED", "AUTH_REQUIRED")
            throw error
        } catch (error: Exception) {
            setState(owner, "FAILED", "SYNC_FAILED")
            throw error
        }
    }

    private suspend fun upload(owner: String): Boolean {
        repeat(5) {
            var bytes = 16 // JSON envelope and separators.
            val pending = outbox.pending(owner, batchSize).takeWhile { row ->
                val first = bytes == 16
                bytes += row.payloadJson.encodeToByteArray().size + 1
                first || bytes <= syncBodyBudget
            }
            if (pending.isEmpty()) return false
            val batch = pending.mapNotNull { row ->
                val payload = runCatching { JsonParser.parseString(row.payloadJson).asJsonObject }.getOrNull()
                if (payload?.get("eventId")?.asString != row.operationId) {
                    outbox.failure(owner, row.operationId, "CONFLICT", "INVALID_LOCAL_EVENT")
                    null
                } else row to payload
            }
            if (batch.isEmpty()) return@repeat
            val ack = sessions.authorized(owner) { api.events(it, SyncBatch(batch.map { pair -> pair.second })) }
            val byId = ack.results.groupBy { it.eventId }
            db.withTransaction {
                batch.forEach { (row, _) ->
                    val result = byId[row.operationId]?.singleOrNull()
                    when (result?.status) {
                        "ACCEPTED" -> {
                            if (row.operation == "BOOKMARK_SET") dao.acknowledgeBookmark(owner, row.operationId)
                            outbox.acknowledge(owner, row.operationId)
                        }
                        "REJECTED" -> outbox.failure(owner, row.operationId, "CONFLICT", result.code)
                        "RETRY" -> {
                            val missingDependency = result.code == "SESSION_PENDING" && row.attemptCount >= 7
                            outbox.failure(owner, row.operationId, if (missingDependency) "CONFLICT" else "PENDING", result.code)
                        }
                    }
                }
                dao.pruneBookmarks(owner)
            }
            if (batch.any { (row, _) -> byId[row.operationId]?.singleOrNull()?.status !in setOf("ACCEPTED", "REJECTED") }) {
                return true
            }
        }
        return outbox.pending(owner, 1).isNotEmpty()
    }

    private suspend fun refreshProgress(owner: String): Boolean {
        var cursor = dao.sync(owner)?.cursor
        repeat(5) {
            var reset = cursor == null
            val delta = try {
                sessions.authorized(owner) { api.progress(it, cursor) }
            } catch (error: HttpException) {
                if (error.code() != 409 || cursor == null) throw error
                reset = true
                sessions.authorized(owner) { api.progress(it, null) }
            }
            db.withTransaction {
                if (reset) {
                    dao.resetBookmarks(owner)
                    dao.resetBookmarkShadows(owner)
                }
                val pending = dao.bookmarkStates(owner, delta.bookmarks.map { it.questionId })
                    .filter { it.pendingEventId != null }.associateBy { it.questionId }
                delta.bookmarks.forEach { row ->
                    val overlay = pending[row.questionId]
                    if (overlay != null) dao.saveBookmark(overlay.copy(serverBookmarked = row.bookmarked))
                    else if (row.bookmarked) dao.saveBookmark(OfflineBookmark(owner, row.questionId, true, null, true))
                    else dao.removeServerBookmark(owner, row.questionId)
                }
                val state = dao.sync(owner) ?: OfflineSyncState(owner)
                dao.saveSync(state.copy(cursor = delta.cursor, summary = delta.summary?.let(gson::toJson) ?: state.summary))
            }
            cursor = delta.cursor
            if (!delta.more) return false
        }
        return true
    }

    private suspend fun refreshPacks(owner: String, force: Boolean) {
        val cutoff = System.currentTimeMillis() - 15 * 60_000
        dao.packs(owner).filter { force || it.checkedAt < cutoff }.sortedBy { it.checkedAt }.take(20).forEach { pack ->
            if (downloads.updateAvailable(owner, pack)) {
                work.download(owner, pack.id, pack.topicName ?: pack.subjectName)
            }
        }
    }

    private suspend fun setState(owner: String, status: String, error: String? = null, success: Boolean = false) = db.withTransaction {
        val current = dao.sync(owner) ?: OfflineSyncState(owner)
        dao.saveSync(current.copy(status = status, error = error,
            lastSync = if (success) System.currentTimeMillis() else current.lastSync))
    }
}

@HiltWorker
class OfflineSyncWorker @AssistedInject constructor(
    @Assisted context: Context, @Assisted params: WorkerParameters, private val sync: OfflineSynchronizer,
) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val owner = inputData.getString(OWNER) ?: return Result.failure()
        if (runAttemptCount > 0) delay(Random.nextLong(100, 2500))
        return try {
            if (sync.run(owner, inputData.getBoolean(MANUAL, false))) Result.retry() else Result.success()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: SignInRequired) {
            Result.failure()
        } catch (error: Exception) {
            if (transientOfflineError(error)) Result.retry() else Result.failure()
        }
    }
}

private fun transientOfflineError(error: Exception) =
    error is IOException || error is HttpException && (error.code() == 429 || error.code() >= 500)
