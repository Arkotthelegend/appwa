package org.myanmarpractice.app

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.analytics.FirebaseAnalytics
import com.google.firebase.crashlytics.FirebaseCrashlytics
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class ReedTelemetry @Inject constructor(@param:ApplicationContext private val context: Context) {
    private val preferences = context.getSharedPreferences("diagnostics", Context.MODE_PRIVATE)
    val available get() = BuildConfig.FIREBASE_TELEMETRY_AVAILABLE &&
        FirebaseApp.getApps(context).any { it.name == FirebaseApp.DEFAULT_APP_NAME }
    val enabled get() = available && preferences.getBoolean("enabled", false)

    fun setEnabled(value: Boolean) {
        if (!available) return
        preferences.edit().putBoolean("enabled", value).apply()
        FirebaseAnalytics.getInstance(context).setAnalyticsCollectionEnabled(value)
        FirebaseCrashlytics.getInstance().setCrashlyticsCollectionEnabled(value)
        if (!value) FirebaseCrashlytics.getInstance().deleteUnsentReports()
    }

    internal fun event(event: Event) {
        if (enabled) FirebaseAnalytics.getInstance(context).logEvent(event.label, null)
    }

    internal fun failure(operation: Diagnostic) {
        if (enabled) FirebaseCrashlytics.getInstance().recordException(IllegalStateException(operation.name))
    }

    internal enum class Event(val label: String) {
        LOGIN("login"),
        SUBJECT_SELECTED("subject_selected"),
        PRACTICE_STARTED("practice_started"),
        PRACTICE_COMPLETED("practice_completed"),
        EXAM_STARTED("exam_started"),
        EXAM_COMPLETED("exam_completed"),
        QUESTION_REPORTED("question_reported"),
        COMPETITION_ENTERED("competition_entered"),
        LEADERBOARD_VIEWED("leaderboard_viewed"),
        SUPPORT_OPENED("support_chat_opened"),
        PREMIUM_ACCESS_VIEWED("premium_access_viewed"),
    }

    internal enum class Diagnostic { SESSION_RESTORE, EXAM_REFRESH, OFFLINE_DOWNLOAD }
}
