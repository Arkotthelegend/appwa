@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import android.animation.ValueAnimator
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlin.math.cos
import kotlin.math.sin

internal data class RewardTierVisuals(
    val tone: StudyTone,
    val labelRes: Int,
    val badgeText: String,
    val accent: Color,
    val headerStart: Color,
    val headerEnd: Color,
)

@Composable
internal fun rewardTierVisuals(tier: String): RewardTierVisuals {
    val dark = MaterialTheme.colorScheme.isReedDark
    return when (tier) {
        "FIRST" -> RewardTierVisuals(
            tone = StudyTone.Gold,
            labelRes = R.string.reward_tier_first,
            badgeText = "#1",
            accent = if (dark) Color(0xFFFCD535) else Color(0xFFD49A00),
            headerStart = if (dark) Color(0xFF473711) else Color(0xFFFFF4CC),
            headerEnd = if (dark) Color(0xFF1E2329) else Color(0xFFFFE182),
        )
        "SECOND" -> RewardTierVisuals(
            tone = StudyTone.Information,
            labelRes = R.string.reward_tier_second,
            badgeText = "#2",
            accent = if (dark) Color(0xFF93C5FD) else Color(0xFF2563EB),
            headerStart = if (dark) Color(0xFF1D324D) else Color(0xFFE6F1FF),
            headerEnd = if (dark) Color(0xFF1E2329) else Color(0xFFBFDBFE),
        )
        "THIRD" -> RewardTierVisuals(
            tone = StudyTone.Bronze,
            labelRes = R.string.reward_tier_third,
            badgeText = "#3",
            accent = if (dark) Color(0xFFE7B28A) else Color(0xFF9A5B2F),
            headerStart = if (dark) Color(0xFF3E2B20) else Color(0xFFF9ECE2),
            headerEnd = if (dark) Color(0xFF1E2329) else Color(0xFFEDC9AD),
        )
        else -> RewardTierVisuals(
            tone = StudyTone.Special,
            labelRes = R.string.reward_tier_special,
            badgeText = "★",
            accent = if (dark) Color(0xFFA78BFA) else Color(0xFF6D28D9),
            headerStart = if (dark) Color(0xFF31224F) else Color(0xFFF2EAFF),
            headerEnd = if (dark) Color(0xFF1E2329) else Color(0xFFDDD6FE),
        )
    }
}

@Composable
internal fun CustomRewardCelebrationDialog(
    reward: CustomCompetitionReward,
    onDismiss: () -> Unit,
    onViewProfile: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val visuals = rewardTierVisuals(reward.tier)
    val animate = remember { ValueAnimator.areAnimatorsEnabled() }
    val phase = if (animate) {
        val transition = rememberInfiniteTransition(label = "Reward celebration")
        val value by transition.animateFloat(
            initialValue = 0f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = 3600, easing = LinearEasing),
                repeatMode = RepeatMode.Restart,
            ),
            label = "Sparkle phase",
        )
        value
    } else 0.25f

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 24.dp)
                .widthIn(max = 420.dp),
            shape = RoundedCornerShape(28.dp),
            color = colors.surface,
            border = BorderStroke(1.5.dp, visuals.accent.copy(alpha = 0.55f)),
            tonalElevation = 8.dp,
            shadowElevation = 18.dp,
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Brush.verticalGradient(listOf(visuals.headerStart, visuals.headerEnd)))
                        .padding(top = 24.dp, bottom = 20.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Canvas(modifier = Modifier.matchParentSize()) {
                        val confettiPalette = listOf(
                            visuals.accent,
                            Color(0xFFFCD535),
                            Color(0xFF0ECB81),
                            Color(0xFF60A5FA),
                            Color(0xFFA78BFA),
                            Color(0xFFFB923C),
                        )
                        val seeds = listOf(
                            0.10f to 0.20f, 0.22f to 0.65f, 0.16f to 0.82f,
                            0.88f to 0.22f, 0.78f to 0.68f, 0.84f to 0.85f,
                            0.34f to 0.14f, 0.66f to 0.16f, 0.08f to 0.50f,
                            0.92f to 0.48f,
                        )
                        seeds.forEachIndexed { index, (fx, fy) ->
                            val drift = sin((phase * 6.283f) + index * 0.9f) * 8f
                            val alpha = 0.42f + 0.45f * ((cos((phase * 6.283f) + index * 1.1f) + 1f) / 2f)
                            val cx = size.width * fx
                            val cy = size.height * fy + drift
                            val tint = confettiPalette[index % confettiPalette.size].copy(alpha = alpha)
                            if (index % 2 == 0) {
                                val r = if (index % 4 == 0) 8f else 5.5f
                                val star = Path().apply {
                                    moveTo(cx, cy - r)
                                    lineTo(cx + r * 0.35f, cy - r * 0.35f)
                                    lineTo(cx + r, cy)
                                    lineTo(cx + r * 0.35f, cy + r * 0.35f)
                                    lineTo(cx, cy + r)
                                    lineTo(cx - r * 0.35f, cy + r * 0.35f)
                                    lineTo(cx - r, cy)
                                    lineTo(cx - r * 0.35f, cy - r * 0.35f)
                                    close()
                                }
                                drawPath(star, color = tint)
                            } else {
                                rotate(degrees = (phase * 180f) + index * 37f, pivot = Offset(cx, cy)) {
                                    drawRoundRect(
                                        color = tint,
                                        topLeft = Offset(cx - 6f, cy - 2.5f),
                                        size = androidx.compose.ui.geometry.Size(12f, 5f),
                                        cornerRadius = androidx.compose.ui.geometry.CornerRadius(2f, 2f),
                                    )
                                }
                            }
                        }
                    }

                    Box(contentAlignment = Alignment.BottomCenter) {
                        Box(
                            modifier = Modifier
                                .size(98.dp)
                                .clip(CircleShape)
                                .background(colors.surface.copy(alpha = 0.85f))
                                .border(3.dp, visuals.accent, CircleShape),
                            contentAlignment = Alignment.Center,
                        ) {
                            Image(
                                painter = painterResource(R.drawable.reed_3d_trophy),
                                contentDescription = null,
                                modifier = Modifier.size(66.dp),
                            )
                        }
                        Surface(
                            modifier = Modifier.offset(y = 10.dp),
                            shape = CircleShape,
                            color = visuals.accent,
                            border = BorderStroke(2.dp, colors.surface),
                        ) {
                            Text(
                                text = visuals.badgeText,
                                color = if (reward.tier == "FIRST") ReedPalette.OnPrimary else Color.White,
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 2.dp),
                            )
                        }
                    }
                }

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 24.dp, vertical = 22.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    StudyTag(stringResource(visuals.labelRes), visuals.tone)

                    Text(
                        text = stringResource(R.string.reward_popup_congrats),
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        textAlign = TextAlign.Center,
                    )

                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        color = visuals.tone.colors().fill,
                        border = BorderStroke(1.dp, visuals.accent.copy(alpha = 0.4f)),
                    ) {
                        Column(
                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 14.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Text(
                                text = reward.achievementLabel,
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold,
                                color = visuals.tone.colors().ink,
                                textAlign = TextAlign.Center,
                            )
                            Text(
                                text = reward.competitionTitle,
                                style = MaterialTheme.typography.bodySmall,
                                color = visuals.tone.colors().ink.copy(alpha = 0.85f),
                                textAlign = TextAlign.Center,
                            )
                        }
                    }

                    if (!reward.message.isNullOrBlank()) {
                        Text(
                            text = reward.message,
                            style = MaterialTheme.typography.bodyMedium,
                            color = colors.onSurfaceVariant,
                            textAlign = TextAlign.Center,
                        )
                    }

                    Text(
                        text = stringResource(R.string.reward_popup_saved_hint),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                    )

                    Spacer(Modifier.height(4.dp))

                    StudyPrimaryButton(
                        text = stringResource(R.string.reward_popup_claim),
                        enabled = true,
                        onClick = onDismiss,
                    )

                    TextButton(onClick = onViewProfile) {
                        Text(stringResource(R.string.reward_popup_view_profile))
                    }
                }
            }
        }
    }
}

@Composable
internal fun CustomRewardBadgeRow(
    tier: String,
    achievementLabel: String,
    subtitle: String? = null,
    message: String? = null,
) {
    val visuals = rewardTierVisuals(tier)
    val colors = MaterialTheme.colorScheme
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
        color = visuals.tone.colors().fill,
        border = BorderStroke(1.dp, visuals.accent.copy(alpha = 0.35f)),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(visuals.accent),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = visuals.badgeText,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = if (tier == "FIRST") ReedPalette.OnPrimary else Color.White,
                )
            }
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    StudyTag(stringResource(visuals.labelRes), visuals.tone)
                }
                Text(
                    text = achievementLabel,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = visuals.tone.colors().ink,
                )
                if (!subtitle.isNullOrBlank()) {
                    Text(
                        text = subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceVariant,
                    )
                }
                if (!message.isNullOrBlank()) {
                    Text(
                        text = message,
                        style = MaterialTheme.typography.bodySmall,
                        color = visuals.tone.colors().ink.copy(alpha = 0.9f),
                    )
                }
            }
        }
    }
}

@Composable
internal fun LearnerCustomAchievementsCard(rewards: List<CustomCompetitionReward>) {
    if (rewards.isEmpty()) return
    StudyPanel(featured = true) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Image(
                painter = painterResource(R.drawable.reed_3d_trophy),
                contentDescription = null,
                modifier = Modifier.size(34.dp),
            )
            Section(stringResource(R.string.custom_achievements_title))
        }
        rewards.forEachIndexed { index, reward ->
            if (index > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            CustomRewardBadgeRow(
                tier = reward.tier,
                achievementLabel = reward.achievementLabel,
                subtitle = "${reward.competitionTitle} · ${displayDate(reward.awardedAt)}",
                message = reward.message,
            )
        }
    }
}
