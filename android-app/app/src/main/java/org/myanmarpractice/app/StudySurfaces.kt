package org.myanmarpractice.app

import androidx.annotation.DrawableRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.runtime.getValue
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

internal enum class StudyTone { Neutral, Blue, Slate, Gold, Amber, Error, Success }

internal data class StudyColors(val fill: Color, val ink: Color)

@Composable
internal fun StudyTone.colors(): StudyColors = colors(MaterialTheme.colorScheme)

internal fun StudyTone.colors(colors: ColorScheme): StudyColors {
    val dark = colors.background == ReedPalette.CanvasDark
    return when (this) {
        StudyTone.Neutral -> StudyColors(colors.surfaceContainer, colors.onSurfaceVariant)
        StudyTone.Blue -> StudyColors(colors.primaryContainer, colors.onPrimaryContainer)
        StudyTone.Slate -> StudyColors(colors.secondaryContainer, colors.onSecondaryContainer)
        StudyTone.Gold -> StudyColors(colors.tertiaryContainer, colors.onTertiaryContainer)
        StudyTone.Amber -> if (dark) StudyColors(ReedPalette.AmberContainerDark, ReedPalette.AmberLight)
            else StudyColors(ReedPalette.AmberContainerLight, ReedPalette.AmberInk)
        StudyTone.Error -> StudyColors(colors.errorContainer, colors.onErrorContainer)
        StudyTone.Success -> if (dark) StudyColors(ReedPalette.BlueDeep, ReedPalette.BlueLight)
            else StudyColors(ReedPalette.BlueMist, ReedPalette.BlueDeep)
    }
}

internal val StudyBannerInk = ReedPalette.Paper
internal val StudyBannerTint = ReedPalette.BlueMist

@Composable
internal fun StudyBanner(
    offline: Boolean = false,
    primary: Boolean = false,
    icon: PracticeIcon? = null,
    @DrawableRes illustration: Int? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val base = ReedPalette.BlueDeep
    val edge = when {
        offline -> ReedPalette.SlateDark
        primary -> ReedPalette.PrimaryBlue
        else -> ReedPalette.SlateDark
    }
    val accent = if (offline) ReedPalette.Amber else ReedPalette.BlueLight
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val bannerModifier = if (!dark) {
        Modifier
            .fillMaxWidth()
            .shadow(
                elevation = 14.dp,
                shape = MaterialTheme.shapes.extraLarge,
                clip = false,
                ambientColor = Color(0x450F2544),
                spotColor = Color(0x550F2544),
            )
            .border(
                1.2.dp,
                Brush.linearGradient(
                    listOf(
                        Color.White.copy(alpha = 0.50f),
                        accent.copy(alpha = 0.35f),
                        base.copy(alpha = 0.70f),
                    )
                ),
                MaterialTheme.shapes.extraLarge,
            )
    } else {
        Modifier.fillMaxWidth()
    }
    Surface(modifier = bannerModifier, shape = MaterialTheme.shapes.extraLarge,
        color = base, contentColor = StudyBannerInk) {
        BoxWithConstraints(
            Modifier.drawWithCache {
                val gradient = Brush.horizontalGradient(listOf(base, edge))
                val center = Offset(size.width, size.height)
                val ring = Stroke(1.dp.toPx())
                onDrawBehind {
                    drawRect(gradient)
                    for (radius in listOf(56.dp, 81.dp, 106.dp)) {
                        drawCircle(accent.copy(alpha = .18f), radius.toPx(), center, style = ring)
                    }
                }
            }.padding(horizontal = 20.dp, vertical = 16.dp),
        ) {
            val ampleSpace = maxWidth >= 240.dp * LocalDensity.current.fontScale.coerceAtLeast(1f)
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp), content = content)
                if (ampleSpace && illustration != null) {
                    Image(painterResource(illustration), contentDescription = null, modifier = Modifier.size(92.dp))
                } else if (ampleSpace && icon != null) {
                    Box(Modifier.size(46.dp).background(accent.copy(alpha = .16f), MaterialTheme.shapes.medium),
                        contentAlignment = Alignment.Center) {
                        CompositionLocalProvider(LocalContentColor provides accent) { PracticeSymbol(icon) }
                    }
                }
            }
        }
    }
}

@Composable
internal fun StudyPrimaryButton(
    text: String,
    enabled: Boolean,
    icon: PracticeIcon? = null,
    onClick: () -> Unit,
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val depth by animateFloatAsState(if (pressed) 0f else 4f, label = "Primary button depth")
    val shape = MaterialTheme.shapes.medium
    val dark = MaterialTheme.colorScheme.background == ReedPalette.CanvasDark
    val fill = if (dark) ReedPalette.BlueLight else ReedPalette.PrimaryBlue
    val ink = if (dark) ReedPalette.BlueDeep else ReedPalette.Paper
    val foundation = if (dark) ReedPalette.PrimaryBlue else ReedPalette.BlueDeep
    Box(Modifier.fillMaxWidth().then(
        if (enabled) Modifier.background(foundation, shape) else Modifier,
    ).padding(bottom = 4.dp)) {
        Button(onClick = onClick, enabled = enabled, interactionSource = interaction,
            modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp).graphicsLayer {
                translationY = if (enabled) (4f - depth).dp.toPx() else 0f
            },
            shape = shape, colors = ButtonDefaults.buttonColors(containerColor = fill, contentColor = ink)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                if (icon != null) PracticeSymbol(icon, Modifier.size(20.dp))
                Text(text)
            }
        }
    }
}

@Composable
internal fun StudyPanel(
    modifier: Modifier = Modifier,
    tone: StudyTone? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val tint = tone?.colors()
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val shape = MaterialTheme.shapes.large
    val edge = if (dark) {
        BorderStroke(1.dp, tint?.ink?.copy(alpha = .18f) ?: colors.outlineVariant)
    } else {
        if (tint != null) {
            BorderStroke(1.2.dp, Brush.linearGradient(listOf(
                Color.White.copy(alpha = 0.95f),
                tint.ink.copy(alpha = 0.35f),
                tint.fill.copy(alpha = 0.85f),
                Color.White.copy(alpha = 0.80f),
            )))
        } else {
            panelEdge()
        }
    }
    val surfaceColor = if (dark) {
        tint?.fill ?: colors.surface
    } else {
        Color.Transparent
    }
    val contentColor = tint?.ink ?: colors.onSurface

    val panelModifier = if (!dark) {
        modifier
            .fillMaxWidth()
            .shadow(
                elevation = 12.dp,
                shape = shape,
                clip = false,
                ambientColor = Color(0x480F2544),
                spotColor = Color(0x600F2544),
            )
            .clip(shape)
            .drawWithCache {
                val glassGradient = if (tint != null) {
                    Brush.linearGradient(
                        listOf(
                            Color.White.copy(alpha = 0.92f),
                            tint.fill.copy(alpha = 0.80f),
                            tint.fill.copy(alpha = 0.65f),
                        ),
                        start = Offset(0f, 0f),
                        end = Offset(size.width * 0.85f, size.height),
                    )
                } else {
                    Brush.linearGradient(
                        listOf(
                            Color.White.copy(alpha = 0.88f),
                            Color(0xFFF8FAFC).copy(alpha = 0.76f),
                            Color(0xFFE9F0F8).copy(alpha = 0.66f),
                        ),
                        start = Offset(0f, 0f),
                        end = Offset(size.width * 0.85f, size.height),
                    )
                }
                val specularTop = Brush.horizontalGradient(
                    listOf(
                        Color.White.copy(alpha = 0.20f),
                        Color.White.copy(alpha = 0.98f),
                        Color.White.copy(alpha = 0.30f),
                    )
                )
                val reflection = Brush.linearGradient(
                    listOf(Color.White.copy(alpha = 0.70f), Color.White.copy(alpha = 0f)),
                    start = Offset(size.width * .94f, 0f),
                    end = Offset(size.width * .52f, size.height * .42f),
                )
                val rim = Stroke(1.dp.toPx())
                val specularStroke = 1.3.dp.toPx()
                onDrawBehind {
                    drawRect(glassGradient)
                    drawLine(
                        brush = specularTop,
                        start = Offset(14.dp.toPx(), 1.dp.toPx()),
                        end = Offset(size.width - 14.dp.toPx(), 1.dp.toPx()),
                        strokeWidth = specularStroke,
                        cap = StrokeCap.Round,
                    )
                    drawArc(
                        reflection, 93f, 181f, useCenter = false,
                        topLeft = Offset(size.width * .68f, -size.width * .33f),
                        size = Size(size.width * .66f, size.width * .66f), style = rim
                    )
                }
            }
            .border(edge, shape)
    } else {
        modifier.fillMaxWidth()
    }

    Surface(
        modifier = panelModifier,
        shape = shape,
        color = surfaceColor,
        contentColor = contentColor,
        border = if (dark) edge else null,
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(9.dp), content = content)
    }
}

@Composable
internal fun StudyTag(text: String, tone: StudyTone) {
    val (fill, ink) = tone.colors()
    Text(text, Modifier.background(fill, MaterialTheme.shapes.small).padding(horizontal = 10.dp, vertical = 4.dp),
        color = ink, style = MaterialTheme.typography.labelLarge)
}

@Composable
internal fun StudyLink(text: String, enabled: Boolean, tone: StudyTone = StudyTone.Blue, onClick: () -> Unit) {
    val (fill, ink) = tone.colors()
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val interaction = remember { MutableInteractionSource() }
    val pressed = interaction.collectIsPressedAsState()
    val scale = animateFloatAsState(if (pressed.value) .985f else 1f, label = "Study link press")
    val linkShape = MaterialTheme.shapes.medium
    val linkModifier = if (!dark) {
        Modifier
            .fillMaxWidth()
            .shadow(
                elevation = 4.dp,
                shape = linkShape,
                clip = false,
                ambientColor = Color(0x300F2544),
                spotColor = Color(0x400F2544),
            )
            .graphicsLayer {
                scaleX = scale.value
                scaleY = scale.value
            }
            .semantics { role = Role.Button }
            .border(
                1.dp,
                Brush.linearGradient(
                    listOf(
                        Color.White.copy(alpha = 0.90f),
                        fill.copy(alpha = 0.50f),
                        Color.White.copy(alpha = 0.70f),
                    )
                ),
                linkShape,
            )
    } else {
        Modifier
            .fillMaxWidth()
            .graphicsLayer {
                scaleX = scale.value
                scaleY = scale.value
            }
            .semantics { role = Role.Button }
    }
    Surface(onClick = onClick, enabled = enabled, interactionSource = interaction,
        modifier = linkModifier,
        shape = linkShape, color = fill,
        contentColor = if (enabled) ink else ink.copy(alpha = .55f)) {
        Row(Modifier.heightIn(min = 52.dp).padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(text, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
            NavigationChevron()
        }
    }
}

@Composable
internal fun PackIcon(tone: StudyTone) {
    val (fill, ink) = tone.colors()
    Box(Modifier.size(42.dp).background(fill, MaterialTheme.shapes.small), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(20.dp)) {
            val width = size.width
            val height = size.height
            val pen = 1.5.dp.toPx()
            drawRoundRect(ink, topLeft = Offset(width * .18f, height * .10f),
                size = Size(width * .64f, height * .73f), cornerRadius = CornerRadius(2.dp.toPx()),
                style = Stroke(pen))
            drawLine(ink, Offset(width * .34f, height * .34f), Offset(width * .66f, height * .34f), pen, StrokeCap.Round)
            drawLine(ink, Offset(width * .34f, height * .54f), Offset(width * .55f, height * .54f), pen, StrokeCap.Round)
        }
    }
}
