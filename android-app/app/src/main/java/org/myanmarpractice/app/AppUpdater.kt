package org.myanmarpractice.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import com.google.gson.annotations.SerializedName
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton

private const val MAX_UPDATE_APK_BYTES = 150L * 1024L * 1024L
private val sha256Pattern = Regex("^[0-9a-fA-F]{64}$")
private val cachedApkNamePattern = Regex("^reed-([1-9][0-9]*)\\.apk$")

data class AppReleaseResponse(
    @SerializedName("published") val published: Boolean = false,
    @SerializedName("versionCode") val versionCode: Int = 0,
    @SerializedName("versionName") val versionName: String = "",
    @SerializedName("minVersionCode") val minVersionCode: Int = 1,
    @SerializedName("apkUrl") val apkUrl: String = "",
    @SerializedName("sha256") val sha256: String = "",
    @SerializedName("notesEn") val notesEn: String = "",
    @SerializedName("notesMy") val notesMy: String = "",
    @SerializedName("updatedAt") val updatedAt: String? = null,
)

data class AvailableAppUpdate(
    val versionCode: Int,
    val versionName: String,
    val mandatory: Boolean,
    val apkUrl: String,
    val sha256: String,
    val notesEn: String,
    val notesMy: String,
)

enum class AppUpdateStatus {
    IDLE,
    CHECKING,
    UP_TO_DATE,
    AVAILABLE,
    DOWNLOADING,
    VERIFYING,
    PERMISSION_REQUIRED,
    READY_TO_INSTALL,
    ERROR,
}

data class AppUpdateUi(
    val status: AppUpdateStatus = AppUpdateStatus.IDLE,
    val available: AvailableAppUpdate? = null,
    val downloadedBytes: Long = 0L,
    val totalBytes: Long = -1L,
    val apkFile: File? = null,
    val dismissed: Boolean = false,
    @get:StringRes val error: Int? = null,
)

internal fun evaluateAppUpdate(currentVersionCode: Int, release: AppReleaseResponse?): AvailableAppUpdate? {
    if (release == null || !release.published) return null
    if (release.versionCode <= currentVersionCode) return null
    if (release.versionName.isBlank()) return null
    val url = release.apkUrl.trim()
    if (!url.startsWith("https://")) return null
    val digest = release.sha256.trim().lowercase(Locale.ROOT)
    if (!sha256Pattern.matches(digest)) return null
    return AvailableAppUpdate(
        versionCode = release.versionCode,
        versionName = release.versionName.trim(),
        mandatory = currentVersionCode < release.minVersionCode,
        apkUrl = url,
        sha256 = digest,
        notesEn = release.notesEn.trim(),
        notesMy = release.notesMy.trim(),
    )
}

internal fun sha256Hex(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
        val buffer = ByteArray(16 * 1024)
        while (true) {
            val read = input.read(buffer)
            if (read <= 0) break
            digest.update(buffer, 0, read)
        }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
}

internal fun pruneOldUpdateApks(updatesDir: File, currentVersionCode: Int) {
    if (!updatesDir.isDirectory) return
    updatesDir.listFiles()?.forEach { file ->
        if (!file.isFile) return@forEach
        if (file.name.endsWith(".part")) {
            file.delete()
            return@forEach
        }
        val match = cachedApkNamePattern.matchEntire(file.name) ?: return@forEach
        val code = match.groupValues[1].toIntOrNull() ?: return@forEach
        if (code <= currentVersionCode) {
            file.delete()
        }
    }
}

class UpdateIntegrityException : IOException("Downloaded APK checksum mismatch")

@Singleton
class AppUpdateDownloader @Inject constructor(
    @param:ApplicationContext private val context: Context,
    client: OkHttpClient,
) {
    // Derived client allows HTTPS redirects (e.g. GitHub Releases / R2) and longer downloads.
    private val downloadClient: OkHttpClient = client.newBuilder()
        .followRedirects(true)
        .followSslRedirects(true)
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .callTimeout(300, TimeUnit.SECONDS)
        .build()

    private val updatesDir: File
        get() = File(context.cacheDir, "updates")

    fun pruneOld(currentVersionCode: Int) {
        pruneOldUpdateApks(updatesDir, currentVersionCode)
    }

    suspend fun downloadVerified(
        update: AvailableAppUpdate,
        onProgress: (downloaded: Long, total: Long) -> Unit,
    ): File = withContext(Dispatchers.IO) {
        val dir = updatesDir.apply { mkdirs() }
        val target = File(dir, "reed-${update.versionCode}.apk")
        if (target.isFile && target.length() > 0 && sha256Hex(target).equals(update.sha256, ignoreCase = true)) {
            onProgress(target.length(), target.length())
            return@withContext target
        }
        target.delete()

        val temp = File(dir, "reed-${update.versionCode}.part")
        temp.delete()
        val request = Request.Builder().url(update.apkUrl).build()
        try {
            downloadClient.newCall(request).execute().use { response ->
                if (!response.isSuccessful) throw IOException("Update download failed with HTTP ${response.code}")
                if (!response.request.url.isHttps) throw IOException("Update redirect must use HTTPS")
                val body = response.body ?: throw IOException("Empty update response")
                val contentLength = body.contentLength()
                if (contentLength > MAX_UPDATE_APK_BYTES) throw IOException("Update file exceeds size limit")

                val digest = MessageDigest.getInstance("SHA-256")
                var received = 0L
                var lastReported = 0L
                body.byteStream().use { input ->
                    temp.outputStream().use { output ->
                        val buffer = ByteArray(16 * 1024)
                        while (true) {
                            currentCoroutineContext().ensureActive()
                            val read = input.read(buffer)
                            if (read == -1) break
                            received += read
                            if (received > MAX_UPDATE_APK_BYTES) throw IOException("Update file exceeds size limit")
                            digest.update(buffer, 0, read)
                            output.write(buffer, 0, read)
                            if (received - lastReported >= 64 * 1024 || (contentLength > 0 && received == contentLength)) {
                                lastReported = received
                                onProgress(received, contentLength)
                            }
                        }
                    }
                }
                val computed = digest.digest().joinToString("") { "%02x".format(it) }
                if (!computed.equals(update.sha256, ignoreCase = true)) {
                    temp.delete()
                    throw UpdateIntegrityException()
                }
            }
            if (!temp.renameTo(target)) {
                temp.copyTo(target, overwrite = true)
                temp.delete()
            }
            pruneOldUpdateApks(dir, update.versionCode - 1)
            target
        } catch (error: Exception) {
            temp.delete()
            throw error
        }
    }

    fun canInstallPackages(): Boolean = context.packageManager.canRequestPackageInstalls()

    fun installIntent(apkFile: File): Intent {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", apkFile)
        return Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    fun unknownSourcesIntent(): Intent =
        Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
}

private fun formatMegabytes(bytes: Long): String =
    String.format(Locale.US, "%.1f MB", bytes.coerceAtLeast(0L) / (1024.0 * 1024.0))

@Composable
internal fun AppUpdateDialog(
    ui: AppUpdateUi,
    onStartDownload: () -> Unit,
    onOpenUnknownSources: () -> Unit,
    onInstallReady: () -> Unit,
    onDownloadInBrowser: () -> Unit,
    onDismiss: () -> Unit,
) {
    val update = ui.available ?: return
    val myanmar = usesMyanmarLayout()
    val notes = if (myanmar) update.notesMy.ifBlank { update.notesEn } else update.notesEn.ifBlank { update.notesMy }
    val downloading = ui.status == AppUpdateStatus.DOWNLOADING || ui.status == AppUpdateStatus.VERIFYING

    StudyDialog(
        onDismissRequest = { if (!update.mandatory && !downloading) onDismiss() },
        title = {
            Text(
                stringResource(
                    if (update.mandatory) R.string.app_update_required_title else R.string.app_update_available_title,
                    update.versionName,
                ),
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    stringResource(
                        if (update.mandatory) R.string.app_update_required_body else R.string.app_update_available_body,
                    ),
                    style = MaterialTheme.typography.bodyMedium,
                )
                if (notes.isNotBlank()) {
                    StudyPanel {
                        Text(notes, style = MaterialTheme.typography.bodySmall)
                    }
                }
                when (ui.status) {
                    AppUpdateStatus.DOWNLOADING -> {
                        if (ui.totalBytes > 0L) {
                            LinearProgressIndicator(
                                progress = { (ui.downloadedBytes.toFloat() / ui.totalBytes.toFloat()).coerceIn(0f, 1f) },
                                modifier = Modifier.fillMaxWidth(),
                            )
                            Text(
                                "${formatMegabytes(ui.downloadedBytes)} / ${formatMegabytes(ui.totalBytes)}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        } else {
                            LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                            Text(
                                stringResource(R.string.app_update_downloading, formatMegabytes(ui.downloadedBytes)),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                    AppUpdateStatus.VERIFYING -> {
                        LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                        Text(stringResource(R.string.app_update_verifying), style = MaterialTheme.typography.bodySmall)
                    }
                    AppUpdateStatus.PERMISSION_REQUIRED -> {
                        StudyPanel(tone = StudyTone.Warning) {
                            Text(stringResource(R.string.app_update_permission_body), style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    AppUpdateStatus.READY_TO_INSTALL -> {
                        StudyPanel(tone = StudyTone.Success) {
                            Text(stringResource(R.string.app_update_ready_body), style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    else -> Unit
                }
                ui.error?.let { err ->
                    Text(stringResource(err), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }
            }
        },
        confirmButton = {
            when (ui.status) {
                AppUpdateStatus.DOWNLOADING, AppUpdateStatus.VERIFYING -> Unit
                AppUpdateStatus.PERMISSION_REQUIRED -> {
                    TextButton(onClick = onOpenUnknownSources) {
                        Text(stringResource(R.string.app_update_allow_install))
                    }
                }
                AppUpdateStatus.READY_TO_INSTALL -> {
                    TextButton(onClick = onInstallReady) {
                        Text(stringResource(R.string.app_update_install_now))
                    }
                }
                else -> {
                    TextButton(onClick = onStartDownload) {
                        Text(stringResource(R.string.app_update_now))
                    }
                }
            }
        },
        dismissButton = {
            when {
                downloading -> Unit
                ui.status == AppUpdateStatus.ERROR -> {
                    TextButton(onClick = onDownloadInBrowser) {
                        Text(stringResource(R.string.app_update_download_browser))
                    }
                }
                !update.mandatory -> {
                    TextButton(onClick = onDismiss) {
                        Text(stringResource(R.string.app_update_later))
                    }
                }
                else -> {
                    TextButton(onClick = onDownloadInBrowser) {
                        Text(stringResource(R.string.app_update_download_browser))
                    }
                }
            }
        },
    )
}
