package org.myanmarpractice.app

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

@Composable
internal fun LearnerProfile(displayName: String?, summary: LearningSummary?) {
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val profileModifier = if (!dark) {
        Modifier.fillMaxWidth().frostedSurface(MaterialTheme.shapes.extraLarge)
    } else {
        Modifier.fillMaxWidth()
    }
    Surface(
        modifier = profileModifier,
        shape = MaterialTheme.shapes.extraLarge,
        color = if (dark) colors.surface else Color.Transparent,
        border = if (dark) panelEdge() else null,
        shadowElevation = if (dark) 3.dp else 0.dp,
    ) {
        Column(Modifier.fillMaxWidth()) {
            Row(
                Modifier.fillMaxWidth()
                    .background(Brush.linearGradient(listOf(ReedPalette.BlueDeep, ReedPalette.PrimaryBlue)))
                    .drawBehind {
                        val center = Offset(size.width, 0f)
                        for (ring in 1..4) {
                            drawCircle(ReedPalette.BlueBright.copy(alpha = .30f), ring * 22.dp.toPx(),
                                center, style = Stroke(1.dp.toPx()))
                        }
                    }.padding(20.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Box(Modifier.size(54.dp).background(ReedPalette.Amber, RoundedCornerShape(18.dp)),
                    contentAlignment = Alignment.Center) {
                    CompositionLocalProvider(LocalContentColor provides ReedPalette.BlueDeep) {
                        PracticeSymbol(PracticeIcon.Notebook, Modifier.size(28.dp))
                    }
                }
                Column(Modifier.weight(1f)) {
                    val name = displayName?.trim().orEmpty()
                    Text(stringResource(R.string.learner_profile), Modifier.semantics { heading() },
                        color = ReedPalette.Paper,
                        style = if (name.isEmpty()) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.labelLarge)
                    if (name.isNotEmpty()) Text(name, style = MaterialTheme.typography.headlineSmall, color = ReedPalette.Paper)
                }
            }
            if (summary != null) BoxWithConstraints(Modifier.fillMaxWidth().padding(12.dp)) {
                val columns = when {
                    LocalDensity.current.fontScale > 1.45f || maxWidth < 240.dp -> 1
                    maxWidth >= 580.dp -> 4
                    else -> 2
                }
                val metrics = listOf(
                    summary.answered.toString() to R.string.profile_answered,
                    percent(summary.accuracy) to R.string.profile_accuracy,
                    summary.completedSessions.toString() to R.string.profile_sessions,
                    summary.studyStreak.toString() to R.string.profile_streak,
                )
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    metrics.chunked(columns).forEach { group ->
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            group.forEach { (value, label) ->
                                Column(Modifier.weight(1f).background(colors.surfaceContainerLow, MaterialTheme.shapes.medium)
                                    .semantics(mergeDescendants = true) {}.padding(12.dp)) {
                                    Text(value, color = colors.primary, style = MaterialTheme.typography.headlineSmall)
                                    Text(stringResource(label), color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                }
            }
        }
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
