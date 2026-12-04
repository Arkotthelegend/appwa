package org.myanmarpractice.app

import android.animation.ValueAnimator
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.progressSemantics
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider
import androidx.core.view.WindowCompat
import kotlinx.coroutines.delay
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

@Composable
internal fun StudyLoading(loading: Boolean, modal: Boolean = false) {
    var ready by remember(loading) { mutableStateOf(false) }
    var dismissed by remember(loading) { mutableStateOf(false) }
    LaunchedEffect(loading) {
        if (loading) {
            delay(2_000)
            ready = true
        }
    }
    if (!loading || !ready || dismissed) return
    if (modal) {
        StudyLoadingScreen(onDismiss = { dismissed = true })
    } else StudyPanel { StudyLoadingMessage() }
}

@Composable
private fun StudyLoadingScreen(onDismiss: () -> Unit) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            decorFitsSystemWindows = false,
            dismissOnClickOutside = false,
        ),
    ) {
        val colors = MaterialTheme.colorScheme
        val view = LocalView.current
        SideEffect {
            val window = (view.parent as? DialogWindowProvider)?.window
            if (window != null) {
                window.setWindowAnimations(0)
                val bars = WindowCompat.getInsetsController(window, view)
                bars.isAppearanceLightStatusBars = !colors.isReedDark
                bars.isAppearanceLightNavigationBars = !colors.isReedDark
            }
        }
        PracticeBackdrop {
            BoxWithConstraints(
                modifier = Modifier.fillMaxSize()
                    .testTag("study-loading-full-screen")
                    .safeDrawingPadding()
                    .padding(horizontal = 24.dp),
                contentAlignment = Alignment.Center,
            ) {
                val compact = maxHeight < 540.dp
                Column(
                    modifier = Modifier.widthIn(max = 376.dp).fillMaxWidth()
                        .verticalScroll(rememberScrollState()).padding(vertical = 12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(if (compact) 6.dp else 12.dp),
                ) {
                    StudyLoadingBot(Modifier.size(if (compact) 150.dp else 270.dp))
                    Text(
                        stringResource(R.string.study_loading_title),
                        Modifier.semantics { heading() },
                        style = if (compact) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.headlineMedium,
                        color = colors.onBackground,
                        textAlign = TextAlign.Center,
                    )
                    Text(
                        stringResource(R.string.study_loading_motivation),
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                    )
                    Text(
                        stringResource(R.string.study_loading_status),
                        Modifier.progressSemantics().semantics { liveRegion = LiveRegionMode.Polite },
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                    )
                    TextButton(onClick = onDismiss) {
                        Text(stringResource(R.string.study_loading_continue))
                    }
                }
            }
        }
    }
}

@Composable
private fun StudyLoadingBot(modifier: Modifier = Modifier) {
    val phase = if (ValueAnimator.areAnimatorsEnabled()) {
        rememberInfiniteTransition(label = "Launch pad").animateFloat(
            initialValue = 0f, targetValue = 1f,
            animationSpec = infiniteRepeatable(tween(2_400, easing = LinearEasing)),
            label = "Mascot flight",
        )
    } else null
    val scheme = MaterialTheme.colorScheme
    val gold = ReedPalette.PrimaryLight
    val padEdge = if (scheme.isReedDark) ReedPalette.Primary else ReedPalette.LightPrimary
    val aura = remember(padEdge) { Brush.radialGradient(listOf(padEdge.copy(alpha = .16f), Color.Transparent)) }

    Box(modifier, contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val unit = size.minDimension
            val cycle = phase?.value ?: 0f
            val lift = flightLift(cycle)
            val padY = unit * .86f
            val padWidth = unit * .61f
            drawCircle(aura, radius = unit * .49f)
            val padLeft = center.x - padWidth / 2
            val padSize = Size(padWidth, unit * .115f)
            drawOval(ReedPalette.SurfaceContainer, Offset(padLeft, padY - unit * .04f), padSize)
            drawOval(ReedPalette.SurfaceElevated, Offset(padLeft, padY - unit * .0575f), padSize)
            drawOval(padEdge, Offset(padLeft, padY - unit * .0575f), padSize, style = Stroke(unit * .007f))
            val shadowWidth = unit * (.34f - .1f * lift)
            drawOval(Color.Black.copy(alpha = .48f - .18f * lift),
                Offset(center.x - shadowWidth / 2, padY - unit * .02f), Size(shadowWidth, unit * .04f))

            if (phase != null) {
                // A single expanding ring marks each launch and fades before the next one.
                val ripple = (cycle * 1.6f).coerceAtMost(1f)
                val radius = unit * (.21f + .24f * ripple)
                drawOval(padEdge.copy(alpha = .65f * (1f - ripple)),
                    Offset(center.x - radius, padY - radius * .22f),
                    Size(2 * radius, radius * .44f), style = Stroke(unit * .006f))

                val nozzle = Offset(center.x - unit * .02f * sin(2 * PI * cycle).toFloat(),
                    unit * (.75f - .12f * lift))
                val plume = Path().apply {
                    moveTo(nozzle.x - unit * .043f, nozzle.y)
                    quadraticTo(nozzle.x - unit * .036f, nozzle.y + unit * .06f,
                        nozzle.x, nozzle.y + unit * (.11f + .07f * lift))
                    quadraticTo(nozzle.x + unit * .036f, nozzle.y + unit * .06f,
                        nozzle.x + unit * .043f, nozzle.y)
                    close()
                }
                drawPath(plume, Brush.verticalGradient(listOf(gold, ReedPalette.Warning.copy(alpha = .08f)),
                    startY = nozzle.y, endY = nozzle.y + unit * (.11f + .07f * lift)))

                for (i in 0 until 4) {
                    val travel = (cycle + i * .25f) % 1f
                    val side = if (i % 2 == 0) -1f else 1f
                    val x = center.x + side * unit * (.24f + .13f * travel)
                    val y = unit * (.78f - .48f * travel)
                    val length = unit * .018f * sin(PI * travel).toFloat()
                    val ink = padEdge.copy(alpha = .68f * sin(PI * travel).toFloat())
                    drawLine(ink, Offset(x, y - length), Offset(x, y + length), unit * .006f)
                    drawLine(ink, Offset(x - length * .7f, y), Offset(x + length * .7f, y), unit * .006f)
                }
            }
        }
        Image(
            painterResource(R.drawable.reed_loading_bot),
            contentDescription = null,
            modifier = Modifier.fillMaxSize(.70f).graphicsLayer {
                val cycle = phase?.value ?: 0f
                val lift = flightLift(cycle)
                val sway = sin(2 * PI * cycle).toFloat()
                translationY = -size.height * (.05f + .12f / .70f * lift)
                rotationZ = sway * 3.5f
                rotationY = sway * 8f
                cameraDistance = 28.dp.toPx()
            },
        )
    }
}

// Smooth velocity at liftoff, apex and landing, including the loop boundary.
private fun flightLift(cycle: Float): Float = (1f - cos(2 * PI * cycle).toFloat()) * .5f

@Composable
private fun StudyLoadingMessage() {
    Column(Modifier.fillMaxWidth()
        .semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(stringResource(R.string.study_loading_motivation), style = MaterialTheme.typography.titleLarge)
        LinearProgressIndicator(Modifier.fillMaxWidth().padding(vertical = 4.dp))
        Text(stringResource(R.string.study_loading_wait), style = MaterialTheme.typography.bodySmall)
    }
}
