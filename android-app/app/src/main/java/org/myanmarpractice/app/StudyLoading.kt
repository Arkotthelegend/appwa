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
        val loop = rememberInfiniteTransition(label = "Study loading loop")
        loop.animateFloat(
            initialValue = 0f,
            targetValue = (2 * PI).toFloat(),
            animationSpec = infiniteRepeatable(tween(3_800, easing = LinearEasing)),
            label = "Loop phase",
        )
    } else {
        null
    }
    val accent = MaterialTheme.colorScheme.tertiary
    val glow = accent.copy(alpha = 0.23f)
    Box(modifier, contentAlignment = Alignment.Center) {
        Box(
            Modifier.fillMaxSize(0.94f)
                .background(Brush.radialGradient(listOf(glow, Color.Transparent))),
        )
        if (phase != null) {
            Canvas(Modifier.fillMaxSize()) {
                for (index in 0..2) {
                    val angle = phase.value + (2 * PI / 3 * index).toFloat()
                    val depth = (1f + sin(angle)) / 2f
                    drawCircle(
                        color = accent.copy(alpha = 0.28f + 0.32f * depth),
                        radius = (1.5f + depth).dp.toPx(),
                        center = Offset(
                            center.x + size.width * 0.43f * cos(angle),
                            center.y + size.height * 0.29f * sin(angle),
                        ),
                    )
                }
            }
        }
        Image(
            painterResource(R.drawable.reed_loading_bot),
            contentDescription = null,
            modifier = Modifier.fillMaxSize().graphicsLayer {
                val angle = phase?.value ?: 0f
                translationY = -5.dp.toPx() * (1f - cos(angle))
                rotationY = 7f * sin(angle)
                rotationZ = 2f * sin(angle)
                cameraDistance = 28.dp.toPx()
            },
        )
    }
}

@Composable
private fun StudyLoadingMessage() {
    Column(Modifier.fillMaxWidth()
        .semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(stringResource(R.string.study_loading_motivation), style = MaterialTheme.typography.titleLarge)
        LinearProgressIndicator(Modifier.fillMaxWidth().padding(vertical = 4.dp))
        Text(stringResource(R.string.study_loading_wait), style = MaterialTheme.typography.bodySmall)
    }
}
