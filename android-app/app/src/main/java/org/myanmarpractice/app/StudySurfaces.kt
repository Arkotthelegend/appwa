package org.myanmarpractice.app

import android.graphics.Bitmap
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.getValue
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.progressSemantics
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.center
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

internal enum class StudyTone { Neutral, Brand, Slate, Gold, Bronze, Warning, Error, Success, Information, Special }

internal data class StudyColors(val fill: Color, val ink: Color)

internal val DarkStudyColors = StudyTone.entries.associateWith { it.colors(ReedDarkColors) }
internal val LightStudyColors = StudyTone.entries.associateWith { it.colors(ReedLightColors) }
internal val LocalStudyColors = staticCompositionLocalOf<Map<StudyTone, StudyColors>?> { null }

@Composable
internal fun StudyTone.colors(): StudyColors = LocalStudyColors.current?.getValue(this) ?: colors(MaterialTheme.colorScheme)

internal fun StudyTone.colors(colors: ColorScheme): StudyColors {
    val dark = colors.isReedDark
    return when (this) {
        StudyTone.Neutral -> StudyColors(colors.surfaceContainer, colors.onSurfaceVariant)
        StudyTone.Brand -> StudyColors(colors.primaryContainer, colors.onPrimaryContainer)
        StudyTone.Slate -> StudyColors(colors.secondaryContainer, colors.onSecondaryContainer)
        StudyTone.Gold -> StudyColors(colors.tertiaryContainer, colors.onTertiaryContainer)
        StudyTone.Bronze -> if (dark) StudyColors(ReedPalette.PodiumBronzeContainer, ReedPalette.PodiumBronze)
            else StudyColors(ReedPalette.LightPodiumBronzeContainer, ReedPalette.LightPodiumBronze)
        StudyTone.Warning -> if (dark) StudyColors(ReedPalette.WarningContainer, ReedPalette.Warning)
            else StudyColors(ReedPalette.LightWarningContainer, ReedPalette.LightWarning)
        StudyTone.Error -> StudyColors(colors.errorContainer, colors.onErrorContainer)
        StudyTone.Success -> if (dark) StudyColors(ReedPalette.SuccessContainer, ReedPalette.Success)
            else StudyColors(ReedPalette.LightSuccessContainer, ReedPalette.LightSuccess)
        StudyTone.Information -> if (dark) StudyColors(ReedPalette.InformationContainer, ReedPalette.Information)
            else StudyColors(ReedPalette.LightInfoContainer, ReedPalette.LightInfo)
        StudyTone.Special -> if (dark) StudyColors(ReedPalette.SpecialContainer, ReedPalette.SpecialAchievement)
            else StudyColors(ReedPalette.LightSpecialContainer, ReedPalette.LightSpecial)
    }
}

internal val StudyBannerInk = ReedPalette.TextPrimary
internal val StudyBannerTint = ReedPalette.TextSecondary

@Composable
internal fun StudyBanner(
    offline: Boolean = false,
    primary: Boolean = false,
    icon: PracticeIcon? = null,
    @DrawableRes illustration: Int? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val dark = MaterialTheme.colorScheme.isReedDark
    val glass = dark && primary
    val shape = MaterialTheme.shapes.large
    val base = when {
        glass -> Color.Transparent
        dark -> ReedPalette.SurfaceContainer
        primary -> ReedPalette.LightInverseSurface
        else -> Color(0xFF1E2329)
    }
    val accent = when {
        offline -> ReedPalette.Warning
        dark -> ReedPalette.DarkPrimary
        else -> ReedPalette.Primary
    }
    val finish = if (glass) Modifier.studyGlass(shape) else Modifier
    Surface(modifier = Modifier.fillMaxWidth(), shape = shape,
        color = base, contentColor = StudyBannerInk) {
        BoxWithConstraints(finish.padding(horizontal = ReedLayout.inset, vertical = ReedLayout.cardPadding)) {
            val ampleSpace = maxWidth >= 240.dp * LocalDensity.current.fontScale.coerceAtLeast(1f)
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp), content = content)
                if (ampleSpace && illustration != null) {
                    Image(painterResource(illustration), contentDescription = null, modifier = Modifier.size(64.dp))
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
    val fill by animateColorAsState(if (pressed) ReedPalette.PrimaryPressed else ReedPalette.PrimaryLight,
        tween(ReedMotion.press), label = "Action fill")
    Button(onClick = onClick, enabled = enabled, interactionSource = interaction,
        modifier = Modifier.fillMaxWidth().heightIn(min = ReedLayout.actionHeight),
        shape = MaterialTheme.shapes.small,
        colors = ButtonDefaults.buttonColors(containerColor = fill,
            contentColor = ReedPalette.OnPrimary)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(ReedLayout.gap)) {
            if (icon != null) PracticeSymbol(icon, Modifier.size(20.dp))
            Text(text)
        }
    }
}

@Composable
internal fun StudyPanel(
    modifier: Modifier = Modifier,
    tone: StudyTone? = null,
    featured: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    val tint = tone?.colors()
    val colors = MaterialTheme.colorScheme
    val shape = if (featured) MaterialTheme.shapes.large else MaterialTheme.shapes.medium
    val glass = colors.isReedDark && featured && tint == null
    val fill = when {
        tint != null -> tint.fill
        glass -> Color.Transparent
        featured -> colors.surfaceContainer
        else -> colors.surface
    }
    val finish = if (glass) Modifier.studyGlass(shape) else Modifier
    Surface(modifier = modifier.fillMaxWidth(), shape = shape, color = fill,
        contentColor = tint?.ink ?: colors.onSurface) {
        Column(finish.padding(if (featured) ReedLayout.inset else ReedLayout.cardPadding),
            verticalArrangement = Arrangement.spacedBy(if (featured) ReedLayout.cardPadding else ReedLayout.gap), content = content)
    }
}

private fun Modifier.studyGlass(shape: Shape) =
    fillMaxWidth().background(ReedDarkLayers.glass, shape).border(1.dp, ReedDarkLayers.glassEdge, shape)

@Composable
internal fun StudyProgressRing(fraction: Float, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.colorScheme
    val progress by animateFloatAsState(fraction.coerceIn(0f, 1f), tween(ReedMotion.progress), label = "Study progress")
    Canvas(modifier.progressSemantics(fraction.coerceIn(0f, 1f))) {
        val stroke = 5.dp.toPx()
        val inset = stroke / 2
        drawCircle(colors.onSurface.copy(alpha = .18f), radius = size.minDimension / 2 - inset, style = Stroke(stroke))
        if (progress > 0f) {
            drawArc(colors.primary, -90f, 360f * progress, useCenter = false,
                topLeft = Offset(inset, inset), size = Size(size.width - stroke, size.height - stroke),
                style = Stroke(stroke, cap = StrokeCap.Round))
        }
    }
}

@Composable
internal fun StudyProgressBar(fraction: Float, modifier: Modifier = Modifier, animate: Boolean = true) {
    val colors = MaterialTheme.colorScheme
    val target = fraction.coerceIn(0f, 1f)
    val progress = if (animate) {
        val value by animateFloatAsState(target, tween(ReedMotion.progress), label = "Study progress")
        value
    } else target
    LinearProgressIndicator(progress = { progress }, modifier = modifier.fillMaxWidth(),
        color = colors.primary, trackColor = colors.surfaceContainerHighest, gapSize = 0.dp, drawStopIndicator = {})
}

@Composable
internal fun studyFieldColors() = MaterialTheme.colorScheme.let { colors ->
    OutlinedTextFieldDefaults.colors(
        focusedContainerColor = colors.surface,
        unfocusedContainerColor = colors.surfaceContainerLow,
        focusedBorderColor = colors.primary,
        unfocusedBorderColor = colors.outline,
    )
}

@Composable
internal fun StudyDialog(
    onDismissRequest: () -> Unit,
    confirmButton: @Composable () -> Unit,
    dismissButton: (@Composable () -> Unit)? = null,
    icon: (@Composable () -> Unit)? = null,
    title: (@Composable () -> Unit)? = null,
    text: (@Composable () -> Unit)? = null,
) {
    val colors = MaterialTheme.colorScheme
    AlertDialog(
        onDismissRequest = onDismissRequest,
        confirmButton = confirmButton,
        dismissButton = dismissButton,
        icon = icon,
        title = title,
        text = text,
        shape = MaterialTheme.shapes.extraLarge,
        containerColor = colors.surfaceContainer,
        iconContentColor = colors.onSurfaceVariant,
        titleContentColor = colors.onSurface,
        textContentColor = colors.onSurfaceVariant,
        tonalElevation = 0.dp,
    )
}

@Composable
internal fun StudyImagePreview(image: Bitmap, title: String, description: String, onDismiss: () -> Unit) {
    StudyDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            val heightLimit = LocalConfiguration.current.screenHeightDp.dp * .56f
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val aspect = image.width.toFloat() / image.height
                val frameHeight = minOf(maxWidth / aspect, heightLimit)
                val density = LocalDensity.current
                val frame = with(density) { Size(maxWidth.toPx(), frameHeight.toPx()) }
                val fittedWidth = minOf(frame.width, frame.height * aspect)
                val fittedHeight = minOf(frame.height, frame.width / aspect)
                var scale by remember(image, frame) { mutableStateOf(1f) }
                var offset by remember(image, frame) { mutableStateOf(Offset.Zero) }
                val bitmap = remember(image) { image.asImageBitmap() }

                fun transform(zoom: Float, anchor: Offset = frame.center, pan: Offset = Offset.Zero) {
                    val nextScale = (scale * zoom).coerceIn(1f, 4f)
                    val fromCenter = anchor - frame.center
                    val nextOffset = fromCenter + (offset - fromCenter) * (nextScale / scale) + pan
                    val maxX = ((fittedWidth * nextScale - frame.width) / 2f).coerceAtLeast(0f)
                    val maxY = ((fittedHeight * nextScale - frame.height) / 2f).coerceAtLeast(0f)
                    offset = Offset(nextOffset.x.coerceIn(-maxX, maxX), nextOffset.y.coerceIn(-maxY, maxY))
                    scale = nextScale
                }

                Column {
                    Box(
                        Modifier.fillMaxWidth().height(frameHeight).clipToBounds()
                            .pointerInput(image, frame) {
                                detectTransformGestures { centroid, pan, zoom, _ -> transform(zoom, centroid, pan) }
                            }
                            .pointerInput(image, frame) {
                                detectTapGestures(onDoubleTap = { tap -> transform(if (scale > 1f) 1f / scale else 2f, tap) })
                            }
                    ) {
                        Image(
                            bitmap, description,
                            Modifier.matchParentSize().graphicsLayer {
                                scaleX = scale
                                scaleY = scale
                                translationX = offset.x
                                translationY = offset.y
                            },
                            contentScale = ContentScale.Fit,
                        )
                    }
                    Row(Modifier.align(Alignment.CenterHorizontally)) {
                        val zoomOut = stringResource(R.string.image_zoom_out)
                        val zoomIn = stringResource(R.string.image_zoom_in)
                        TextButton(
                            onClick = { transform(0.5f) }, enabled = scale > 1f,
                            modifier = Modifier.semantics { contentDescription = zoomOut },
                        ) { Text("−", style = MaterialTheme.typography.titleLarge) }
                        TextButton(
                            onClick = { transform(2f) }, enabled = scale < 4f,
                            modifier = Modifier.semantics { contentDescription = zoomIn },
                        ) { Text("+", style = MaterialTheme.typography.titleLarge) }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.close)) } },
    )
}

@Composable
internal fun StudyTag(text: String, tone: StudyTone) {
    val (fill, ink) = tone.colors()
    Text(text, Modifier.background(fill, MaterialTheme.shapes.small).padding(horizontal = 10.dp, vertical = 4.dp),
        color = ink, style = MaterialTheme.typography.labelLarge)
}

@Composable
internal fun StudyLink(
    text: String,
    enabled: Boolean,
    tone: StudyTone = StudyTone.Neutral,
    icon: PracticeIcon? = null,
    onClick: () -> Unit,
) {
    val (fill, ink) = tone.colors()
    Surface(onClick = onClick, enabled = enabled,
        modifier = Modifier.fillMaxWidth().semantics { role = Role.Button },
        shape = MaterialTheme.shapes.small, color = fill,
        contentColor = if (enabled) ink else ink.copy(alpha = .55f)) {
        Row(Modifier.heightIn(min = 52.dp).padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            if (icon != null) PracticeSymbol(icon)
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
