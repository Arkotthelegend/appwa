package org.myanmarpractice.app

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalContext
import androidx.core.app.NotificationCompat
import androidx.hilt.work.HiltWorker
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import java.time.Instant
import java.util.concurrent.TimeUnit

internal const val OPEN_EXAM = "org.myanmarpractice.app.OPEN_EXAM"
internal const val OPEN_CUSTOM_COMPETITION = "org.myanmarpractice.app.OPEN_CUSTOM_COMPETITION"
internal const val EXTRA_CUSTOM_COMPETITION_ID = "competition_id"
private const val CHANNEL = "daily-exam"
private const val CUSTOM_CHANNEL = "custom-competition"
private fun reminderKey(owner: String) = "daily-exam:$owner"
private fun customReminderKey(owner: String, competitionId: String) = "custom-competition:$owner:$competitionId"

@Composable
internal fun ExamReminder(exam: DailyExamSummary, owner: String, enabled: Boolean) {
    val context = LocalContext.current
    val title = stringResource(R.string.daily_exam_title)
    val manager = WorkManager.getInstance(context)
    val notifications = context.getSystemService(NotificationManager::class.java)
    val key = reminderKey(owner)
    val work by remember(key) { manager.getWorkInfosForUniqueWorkFlow(key) }.collectAsState(emptyList())
    val selected = work.any { !it.state.isFinished && exam.startsAt in it.tags }
    var blocked by remember(exam.startsAt) { mutableStateOf(false) }
    fun schedule() {
        notifications.createNotificationChannel(NotificationChannel(CHANNEL,
            title, NotificationManager.IMPORTANCE_HIGH))
        blocked = !notifications.areNotificationsEnabled() ||
            notifications.getNotificationChannel(CHANNEL)?.importance == NotificationManager.IMPORTANCE_NONE
        if (blocked) return
        val wait = Instant.parse(exam.startsAt).toEpochMilli() - System.currentTimeMillis()
        val request = OneTimeWorkRequestBuilder<ExamReminderWorker>()
            .setInitialDelay(wait.coerceAtLeast(0), TimeUnit.MILLISECONDS)
            .addTag("offline:$owner")
            .addTag(exam.startsAt)
            .setInputData(workDataOf("owner" to owner, "start" to exam.startsAt, "close" to exam.entryClosesAt))
            .build()
        manager.enqueueUniqueWork(key, ExistingWorkPolicy.REPLACE, request)
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        if (it) schedule() else blocked = true
    }
    Action(stringResource(if (selected) R.string.exam_cancel_reminder else R.string.exam_remind), enabled,
        icon = if (selected) PracticeIcon.Check else PracticeIcon.Calendar) {
        if (selected) manager.cancelUniqueWork(key)
        else if (Build.VERSION.SDK_INT >= 33 && !notifications.areNotificationsEnabled()) {
            permission.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else schedule()
    }
    if (blocked) Text(stringResource(R.string.exam_notify_blocked))
}

@HiltWorker
class ExamReminderWorker @AssistedInject constructor(
    @Assisted context: Context, @Assisted params: WorkerParameters,
    private val sessions: SessionStore, private val api: CompetitionApi,
) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val owner = inputData.getString("owner") ?: return Result.failure()
        val close = Instant.parse(inputData.getString("close") ?: return Result.failure())
        if (!Instant.now().isBefore(close) || sessions.localAccount()?.id != owner) return Result.success()
        val exam = try {
            sessions.authorized(owner) { api.dailyExamToday(it) }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            return Result.retry()
        }
        if (exam.startsAt != inputData.getString("start")) return Result.success()
        if (exam.status == "SCHEDULED") return Result.retry()
        if (!exam.canEnter || sessions.localAccount()?.id != owner || !Instant.now().isBefore(close)) return Result.success()
        val context = applicationContext
        val notifications = context.getSystemService(NotificationManager::class.java)
        if (!notifications.areNotificationsEnabled()) return Result.success()
        val intent = Intent(context, MainActivity::class.java).apply {
            action = OPEN_EXAM
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val tag = context.getSharedPreferences("display", Context.MODE_PRIVATE).getString("language", "en")
        val config = android.content.res.Configuration(context.resources.configuration).apply {
            setLocale(java.util.Locale.forLanguageTag(tag ?: "en"))
        }
        val resources = context.createConfigurationContext(config).resources
        val copy = AppTextCache(context).load()
        val notification = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(copy.resolve(resources, R.string.daily_exam_title))
            .setContentText(copy.resolve(resources, R.string.exam_notify_now))
            .setContentIntent(PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE))
            .setTimeoutAfter((close.toEpochMilli() - System.currentTimeMillis()).coerceAtLeast(1))
            .setAutoCancel(true).build()
        try { notifications.notify(CHANNEL, 1, notification) } catch (_: SecurityException) { return Result.success() }
        return Result.success()
    }
}

@Composable
internal fun CustomCompetitionReminderButton(
    competition: CustomCompetitionItem,
    owner: String,
    enabled: Boolean,
) {
    val context = LocalContext.current
    val channelName = stringResource(R.string.custom_competitions_title)
    val manager = WorkManager.getInstance(context)
    val notifications = context.getSystemService(NotificationManager::class.java)
    val key = customReminderKey(owner, competition.id)
    val work by remember(key) { manager.getWorkInfosForUniqueWorkFlow(key) }.collectAsState(emptyList())
    val selected = work.any { !it.state.isFinished && "start:${competition.startDate}" in it.tags }
    var blocked by remember(competition.id, competition.startDate) { mutableStateOf(false) }

    fun schedule() {
        notifications.createNotificationChannel(
            NotificationChannel(CUSTOM_CHANNEL, channelName, NotificationManager.IMPORTANCE_HIGH),
        )
        blocked = !notifications.areNotificationsEnabled() ||
            notifications.getNotificationChannel(CUSTOM_CHANNEL)?.importance == NotificationManager.IMPORTANCE_NONE
        if (blocked) return
        val reminderInstant = java.time.LocalDate.parse(competition.startDate)
            .atTime(8, 0)
            .atZone(yangonZone)
            .toInstant()
        val wait = reminderInstant.toEpochMilli() - System.currentTimeMillis()
        val request = OneTimeWorkRequestBuilder<CustomCompetitionReminderWorker>()
            .setInitialDelay(wait.coerceAtLeast(0L), TimeUnit.MILLISECONDS)
            .addTag("offline:$owner")
            .addTag("start:${competition.startDate}")
            .setInputData(
                workDataOf(
                    "owner" to owner,
                    "competitionId" to competition.id,
                    "title" to competition.title,
                    "endsAt" to competition.endsAt,
                ),
            )
            .build()
        manager.enqueueUniqueWork(key, ExistingWorkPolicy.REPLACE, request)
    }

    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) schedule() else blocked = true
    }

    Action(
        stringResource(if (selected) R.string.exam_cancel_reminder else R.string.exam_remind),
        enabled,
        icon = if (selected) PracticeIcon.Check else PracticeIcon.Calendar,
    ) {
        if (selected) {
            manager.cancelUniqueWork(key)
        } else if (Build.VERSION.SDK_INT >= 33 && !notifications.areNotificationsEnabled()) {
            permission.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            schedule()
        }
    }
    if (blocked) Text(stringResource(R.string.exam_notify_blocked))
}

@HiltWorker
class CustomCompetitionReminderWorker @AssistedInject constructor(
    @Assisted context: Context,
    @Assisted params: WorkerParameters,
    private val sessions: SessionStore,
    private val api: CompetitionApi,
) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val owner = inputData.getString("owner") ?: return Result.failure()
        val competitionId = inputData.getString("competitionId") ?: return Result.failure()
        val endsAt = runCatching { Instant.parse(inputData.getString("endsAt") ?: "") }.getOrNull()
            ?: return Result.failure()
        if (!Instant.now().isBefore(endsAt) || sessions.localAccount()?.id != owner) return Result.success()

        val detail = try {
            sessions.authorized(owner) { api.customCompetitionDetail(it, competitionId) }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            return Result.retry()
        }

        if (detail.phase == "UPCOMING") return Result.retry()
        if (detail.phase != "ACTIVE" || detail.mySubmission != null || sessions.localAccount()?.id != owner) {
            return Result.success()
        }

        val context = applicationContext
        val notifications = context.getSystemService(NotificationManager::class.java)
        if (!notifications.areNotificationsEnabled()) return Result.success()
        val intent = Intent(context, MainActivity::class.java).apply {
            action = OPEN_CUSTOM_COMPETITION
            putExtra(EXTRA_CUSTOM_COMPETITION_ID, competitionId)
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val tag = context.getSharedPreferences("display", Context.MODE_PRIVATE).getString("language", "en")
        val config = android.content.res.Configuration(context.resources.configuration).apply {
            setLocale(java.util.Locale.forLanguageTag(tag ?: "en"))
        }
        val resources = context.createConfigurationContext(config).resources
        val copy = AppTextCache(context).load()
        val title = detail.title.ifBlank { inputData.getString("title").orEmpty() }
            .ifBlank { copy.resolve(resources, R.string.custom_competitions_title) }
        val notification = NotificationCompat.Builder(context, CUSTOM_CHANNEL)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(title)
            .setContentText(copy.resolve(resources, R.string.custom_comp_notify_now))
            .setContentIntent(
                PendingIntent.getActivity(
                    context,
                    competitionId.hashCode(),
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                ),
            )
            .setTimeoutAfter((endsAt.toEpochMilli() - System.currentTimeMillis()).coerceAtLeast(1L))
            .setAutoCancel(true)
            .build()
        try {
            notifications.notify(CUSTOM_CHANNEL, competitionId.hashCode(), notification)
        } catch (_: SecurityException) {
            return Result.success()
        }
        return Result.success()
    }
}
