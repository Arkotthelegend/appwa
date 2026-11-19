package org.myanmarpractice.app

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.colorResource
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.sin

internal const val ReedIntroDurationMillis = 940

private fun phase(playhead: Float, start: Float, end: Float) =
    FastOutSlowInEasing.transform(((playhead - start) / (end - start)).coerceIn(0f, 1f))

@Composable
internal fun ReedWelcomeScreen() {
    val reveal = remember { Animatable(0f) }
    LaunchedEffect(reveal) {
        reveal.animateTo(1f, tween(durationMillis = ReedIntroDurationMillis, easing = LinearEasing))
    }
    val playhead = reveal.asState()

    BoxWithConstraints(
        modifier = Modifier.fillMaxSize()
            .testTag("reed-intro-background")
            .background(colorResource(R.color.reed_welcome_background))
            .drawWithCache {
                val tint = ReedPalette.BlueBright
                val glow = Brush.radialGradient(
                    0f to tint.copy(alpha = .37f),
                    .40f to tint.copy(alpha = .20f),
                    .74f to tint.copy(alpha = .06f),
                    1f to tint.copy(alpha = 0f),
                    center = Offset(size.width * .5f, size.height * .37f),
                    radius = size.minDimension * .78f,
                )
                onDrawBehind {
                    val open = phase(playhead.value, .02f, .47f)
                    drawRect(glow, alpha = .45f + open * .55f)
                }
            }
            .safeDrawingPadding()
            .padding(horizontal = 16.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center,
    ) {
        val compact = maxHeight < 430.dp
        Column(
            modifier = Modifier.widthIn(max = 350.dp).verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(if (compact) 6.dp else 12.dp),
        ) {
            OpeningBook(
                playhead,
                markSize = if (compact) 68.dp else 100.dp,
                modifier = Modifier.width(if (compact) 220.dp else 310.dp)
                    .height(if (compact) 126.dp else 208.dp),
            )
            Column(
                Modifier.graphicsLayer {
                    val fraction = phase(playhead.value, .53f, .95f)
                    alpha = fraction
                    translationY = (1f - fraction) * 10.dp.toPx()
                },
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(if (compact) 3.dp else 6.dp),
            ) {
                Text(
                    stringResource(R.string.welcome_to_reed),
                    modifier = Modifier.semantics { heading() },
                    color = ReedPalette.Paper,
                    style = if (compact) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.headlineMedium,
                    textAlign = TextAlign.Center,
                )
                Text(
                    stringResource(R.string.reed_starting),
                    color = ReedPalette.BlueMist,
                    style = MaterialTheme.typography.bodyMedium,
                    textAlign = TextAlign.Center,
                )
                LinearProgressIndicator(
                    modifier = Modifier.width(72.dp).padding(top = 4.dp),
                    color = ReedPalette.Amber,
                    trackColor = ReedPalette.PrimaryBlue,
                )
            }
        }
    }
}

@Composable
private fun OpeningBook(playhead: State<Float>, markSize: Dp, modifier: Modifier) {
    val shape = MaterialTheme.shapes.extraLarge
    Box(
        modifier = modifier.testTag("reed-intro-artwork").drawWithCache {
            val w = size.width
            val h = size.height
            fun point(x: Float, y: Float) = Offset(w * x, h * y)

            val spine = point(.5f, .82f)
            val leftPage = Path().apply {
                moveTo(spine.x, spine.y)
                cubicTo(.40f * w, .68f * h, .29f * w, .66f * h, .12f * w, .74f * h)
                lineTo(.16f * w, .41f * h)
                cubicTo(.31f * w, .33f * h, .42f * w, .38f * h, .50f * w, .53f * h)
                close()
            }
            val rightPage = Path().apply {
                moveTo(spine.x, spine.y)
                cubicTo(.60f * w, .68f * h, .71f * w, .66f * h, .88f * w, .74f * h)
                lineTo(.84f * w, .41f * h)
                cubicTo(.69f * w, .33f * h, .58f * w, .38f * h, .50f * w, .53f * h)
                close()
            }
            val ribbons = listOf(.0f, .08f).map { line ->
                Path().apply {
                    moveTo(.19f * w, (.48f + line) * h)
                    quadraticTo(.31f * w, (.42f + line) * h, .42f * w, (.54f + line) * h)
                    moveTo(.58f * w, (.54f + line) * h)
                    quadraticTo(.69f * w, (.42f + line) * h, .81f * w, (.48f + line) * h)
                }
            }
            val swoosh = PathMeasure().apply {
                setPath(Path().apply {
                    moveTo(.08f * w, .63f * h)
                    cubicTo(.10f * w, .92f * h, .57f * w, .93f * h, .82f * w, .59f * h)
                    cubicTo(.91f * w, .47f * h, .92f * w, .29f * h, .87f * w, .17f * h)
                }, false)
            }
            val segment = Path()
            val pageFill = Brush.verticalGradient(
                listOf(ReedPalette.BlueBright.copy(alpha = .79f), ReedPalette.BlueDeep),
                startY = h * .34f, endY = h * .86f,
            )
            val ink = Brush.linearGradient(listOf(ReedPalette.Amber, ReedPalette.AmberLight, ReedPalette.Paper))
            val outline = Stroke(1.4.dp.toPx(), cap = StrokeCap.Round)
            val pen = Stroke(2.6.dp.toPx(), cap = StrokeCap.Round)
            val penGlow = Stroke(8.dp.toPx(), cap = StrokeCap.Round)
            val pages = listOf(leftPage, rightPage)
            val sparks = listOf(point(.13f, .27f), point(.91f, .17f), point(.83f, .095f))
            onDrawBehind {
                val frame = playhead.value
                val open = phase(frame, .02f, .47f)
                val inkProgress = phase(frame, .19f, .79f)
                val twinkle = phase(frame, .65f, 1f)
                drawOval(
                    ReedPalette.BlueBright, topLeft = point(.23f, .81f), size = Size(.54f * w, .10f * h),
                    alpha = open * .16f,
                )
                scale(scaleX = .08f + .92f * open, scaleY = .75f + .25f * open, pivot = spine) {
                    for (page in pages) {
                        drawPath(page, pageFill, alpha = .3f + open * .7f)
                        drawPath(page, ReedPalette.BlueLight, alpha = open * .75f, style = outline)
                    }
                    ribbons.forEach { rule ->
                        drawPath(rule, ReedPalette.BlueMist, alpha = open * .35f, style = outline)
                    }
                }

                val end = swoosh.length * inkProgress
                segment.reset()
                if (swoosh.getSegment(0f, end, segment)) {
                    drawPath(segment, ReedPalette.Amber, style = penGlow, alpha = .10f)
                    drawPath(segment, ink, style = pen)
                    val tip = swoosh.getPosition(end)
                    drawCircle(ReedPalette.Amber, radius = 9.dp.toPx(), center = tip, alpha = (1f - twinkle) * .34f)
                    drawCircle(ReedPalette.Paper, radius = 2.5.dp.toPx(), center = tip, alpha = 1f - twinkle * .55f)
                }
                sparks.forEachIndexed { index, center ->
                    val visible = phase(frame, .54f + index * .075f, .82f + index * .06f)
                    val spread = (if (index == 1) 6.dp else 4.dp).toPx() * visible
                    val color = if (index == 0) ReedPalette.BlueLight else ReedPalette.Amber
                    drawLine(color, center - Offset(spread, 0f), center + Offset(spread, 0f), outline.width, cap = StrokeCap.Round, alpha = visible)
                    drawLine(color, center - Offset(0f, spread), center + Offset(0f, spread), outline.width, cap = StrokeCap.Round, alpha = visible)
                }
            }
        },
        contentAlignment = Alignment.Center,
    ) {
        Image(
            painter = painterResource(R.drawable.reed_logo),
            contentDescription = null,
            modifier = Modifier.offset(y = (-15).dp).size(markSize)
                .graphicsLayer {
                    val fraction = phase(playhead.value, .24f, .7f)
                    val flourish = sin(fraction * PI.toFloat()) * .07f
                    scaleX = .82f + .18f * fraction + flourish
                    scaleY = scaleX
                    alpha = .74f + .26f * fraction
                    rotationZ = -5f * (1f - fraction)
                    translationY = (1f - fraction) * 18.dp.toPx()
                    shadowElevation = 14.dp.toPx() * fraction
                    this.shape = shape
                }
                .clip(shape)
                .background(Color.White)
                .border(1.dp, ReedPalette.BlueLight, shape)
                .padding(9.dp),
        )
    }
}
