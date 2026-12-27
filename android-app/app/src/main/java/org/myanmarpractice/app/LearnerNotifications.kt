package org.myanmarpractice.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import androidx.core.app.NotificationCompat
import androidx.hilt.work.HiltWorker
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import kotlinx.coroutines.CancellationException
import retrofit2.HttpException
import java.util.Locale

internal const val OPEN_NOTIFICATIONS = "org.myanmarpractice.app.OPEN_NOTIFICATIONS"
internal const val EXTRA_NOTIFICATION_TAB = "notification_tab"
private const val NOTIFICATIONS_CHANNEL_ID = "learner-updates"
private const val NOTIFICATIONS_PREFS = "learner_notifications"
private const val MAX_ALERTED_IDS = 60

enum class NotificationsTab(val wire: String) {
    UPDATES("UPDATES"),
    REPORTS("REPORTS");

    companion object {
        fun fromWire(value: String?): NotificationsTab =
            if (value == REPORTS.wire) REPORTS else UPDATES
    }
}

internal fun recordSeenNotificationIds(context: Context, owner: String, ids: Collection<String>) {
    if (ids.isEmpty()) return
    val prefs = context.getSharedPreferences(NOTIFICATIONS_PREFS, Context.MODE_PRIVATE)
    val key = "alerted:$owner"
    val existing = prefs.getString(key, "").orEmpty()
        .split(',')
        .filter { it.isNotBlank() }
    val merged = LinkedHashSet<String>()
    merged.addAll(existing)
    merged.addAll(ids.filter { it.isNotBlank() })
    val trimmed = merged.toList().takeLast(MAX_ALERTED_IDS)
    prefs.edit().putString(key, trimmed.joinToString(",")).apply()
}

internal fun ensureLearnerNotificationsChannel(context: Context): NotificationManager {
    val manager = context.getSystemService(NotificationManager::class.java)
    val tag = context.getSharedPreferences("display", Context.MODE_PRIVATE).getString("language", "en") ?: "en"
    val config = Configuration(context.resources.configuration).apply { setLocale(Locale.forLanguageTag(tag)) }
    val resources = context.createConfigurationContext(config).resources
    val name = resources.getString(R.string.notifications_channel_name)
    manager.createNotificationChannel(
        NotificationChannel(NOTIFICATIONS_CHANNEL_ID, name, NotificationManager.IMPORTANCE_HIGH),
    )
    return manager
}

internal fun maybePostSystemNotification(
    context: Context,
    owner: String,
    summary: NotificationSummaryResponse,
) {
    val latestId = summary.latestId ?: return
    if (summary.unreadTotal <= 0) return

    val prefs = context.getSharedPreferences(NOTIFICATIONS_PREFS, Context.MODE_PRIVATE)
    val key = "alerted:$owner"
    val alerted = prefs.getString(key, "").orEmpty()
        .split(',')
        .filter { it.isNotBlank() }
        .toSet()
    if (latestId in alerted) return

    val notifications = ensureLearnerNotificationsChannel(context)
    if (!notifications.areNotificationsEnabled()) return
    if (notifications.getNotificationChannel(NOTIFICATIONS_CHANNEL_ID)?.importance == NotificationManager.IMPORTANCE_NONE) {
        return
    }

    val tag = context.getSharedPreferences("display", Context.MODE_PRIVATE).getString("language", "en") ?: "en"
    val myanmar = tag == AppLanguage.Myanmar.tag
    val title = (if (myanmar) summary.latestTitleMy else summary.latestTitleEn)
        ?.takeIf { it.isNotBlank() }
        ?: summary.latestTitleEn
        ?: summary.latestTitleMy
        ?: return
    val body = (if (myanmar) summary.latestBodyMy else summary.latestBodyEn)
        ?.takeIf { it.isNotBlank() }
        ?: summary.latestBodyEn
        ?: summary.latestBodyMy
        ?: ""
    val tab = NotificationsTab.fromWire(summary.latestCategory)

    val intent = Intent(context, MainActivity::class.java).apply {
        action = OPEN_NOTIFICATIONS
        putExtra(EXTRA_NOTIFICATION_TAB, tab.wire)
        flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
    }
    val pending = PendingIntent.getActivity(
        context,
        tab.ordinal + 100,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    val notification = NotificationCompat.Builder(context, NOTIFICATIONS_CHANNEL_ID)
        .setSmallIcon(R.drawable.ic_notifications_bell)
        .setContentTitle(title)
        .setContentText(body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        .setContentIntent(pending)
        .setAutoCancel(true)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .build()

    try {
        notifications.notify(NOTIFICATIONS_CHANNEL_ID, latestId.hashCode(), notification)
        recordSeenNotificationIds(context, owner, listOf(latestId))
    } catch (_: SecurityException) {
        // Permission may be revoked concurrently on Android 13+.
    }
}

@HiltWorker
class NotificationPollWorker @AssistedInject constructor(
    @Assisted context: Context,
    @Assisted params: WorkerParameters,
    private val sessions: SessionStore,
    private val api: PracticeApi,
) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val owner = inputData.getString("owner") ?: return Result.success()
        if (sessions.localAccount()?.id != owner) return Result.success()
        return try {
            val summary = sessions.authorized(owner) { api.notificationSummary(it) }
            if (sessions.localAccount()?.id == owner) {
                maybePostSystemNotification(applicationContext, owner, summary)
            }
            Result.success()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: HttpException) {
            error.response()?.errorBody()?.close()
            if (error.code() == 404 || error.code() == 401 || error.code() == 403) Result.success()
            else Result.retry()
        } catch (_: Exception) {
            Result.retry()
        }
    }
}
