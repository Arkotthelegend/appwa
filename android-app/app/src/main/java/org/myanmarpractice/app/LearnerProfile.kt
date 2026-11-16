package org.myanmarpractice.app

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

private val ProfileMuted = Color.White.copy(alpha = .86f)

@Composable
internal fun LearnerProfile(displayName: String?, summary: LearningSummary?) {
    val colors = MaterialTheme.colorScheme
    val type = MaterialTheme.typography
    val shape = RoundedCornerShape(28.dp)
    Column(
        Modifier.fillMaxWidth().clip(shape)
            .background(Brush.verticalGradient(listOf(AcademicBlue, AcademicNavy)))
            .border(1.dp, Color.White.copy(alpha = .24f), shape)
            .padding(horizontal = 20.dp, vertical = 18.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(stringResource(R.string.learner_profile), Modifier.semantics { heading() },
            style = type.titleMedium, color = ProfileMuted, textAlign = TextAlign.Center)
        Box(Modifier.size(94.dp), contentAlignment = Alignment.Center) {
            Canvas(Modifier.matchParentSize()) {
                drawCircle(colors.tertiary.copy(alpha = .45f), radius = size.minDimension / 2 - 1.dp.toPx(),
                    style = Stroke(1.dp.toPx()))
                drawCircle(colors.tertiary, radius = 2.dp.toPx(), center = Offset(size.width * .84f, size.height * .14f))
            }
            Box(
                Modifier.size(76.dp).background(colors.tertiary, CircleShape)
                    .border(1.dp, Color.White.copy(alpha = .30f), CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                CompositionLocalProvider(LocalContentColor provides colors.onTertiary) {
                    PracticeSymbol(PracticeIcon.Person, Modifier.size(41.dp))
                }
            }
        }
        displayName?.takeIf { it.isNotBlank() }?.let {
            Text(it, style = type.headlineSmall, color = Color.White, textAlign = TextAlign.Center)
        }
        if (summary != null) {
            HorizontalDivider(color = Color.White.copy(alpha = .24f))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                ProfileMetric(Modifier.weight(1f), summary.answered.toString(), stringResource(R.string.profile_answered))
                ProfileMetric(Modifier.weight(1f), percent(summary.accuracy), stringResource(R.string.profile_accuracy))
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                ProfileMetric(Modifier.weight(1f), summary.completedSessions.toString(), stringResource(R.string.profile_sessions))
                ProfileMetric(Modifier.weight(1f), summary.studyStreak.toString(), stringResource(R.string.profile_streak))
            }
        }
    }
}

@Composable
private fun ProfileMetric(modifier: Modifier, value: String, label: String) {
    Column(modifier.semantics(mergeDescendants = true) {}, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, style = MaterialTheme.typography.titleLarge, color = Color.White, textAlign = TextAlign.Center)
        Text(label, style = MaterialTheme.typography.bodySmall, color = ProfileMuted, textAlign = TextAlign.Center)
    }
}

@Composable
internal fun ProfileDailyProgress(summary: LearningSummary) {
    val colors = MaterialTheme.colorScheme
    val progress by animateFloatAsState(summary.dailyProgress, tween(380), label = "Daily goal progress")
    GlassPanel {
        Text(stringResource(R.string.todays_practice), Modifier.semantics { heading() },
            style = MaterialTheme.typography.titleMedium)
        LinearProgressIndicator(progress = { progress }, modifier = Modifier.fillMaxWidth(),
            color = colors.primary, trackColor = colors.secondaryContainer)
        Text(stringResource(R.string.daily_question_count, summary.todayAnswered, summary.dailyGoal),
            style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceVariant)
    }
}
