package org.myanmarpractice.app

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import kotlin.math.abs
import kotlin.math.roundToInt
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class ReedWelcomeUiTest {
    @get:Rule val compose = createComposeRule()

    @Test fun showsTheMyanmarHeadingAndLoadingStatusOnACompactScreen() {
        compose.setContent {
            PracticeTheme(AppLanguage.Myanmar) {
                CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, 1.35f)) {
                    Box(Modifier.size(320.dp, 400.dp)) {
                        ReedWelcomeScreen()
                    }
                }
            }
        }
        compose.onNodeWithText("Reed ကနေ ကြိုဆိုပါတယ်").assertIsDisplayed()
        compose.onNodeWithText("လေ့ကျင့်ဖို့ ပြင်ဆင်နေပါတယ်…").assertIsDisplayed()
        compose.onNode(SemanticsMatcher.expectValue(
            SemanticsProperties.ProgressBarRangeInfo, ProgressBarRangeInfo.Indeterminate,
        )).assertIsDisplayed()
        val backdrop = compose.onNodeWithTag("reed-intro-background")
        val artwork = compose.onNodeWithTag("reed-intro-artwork").fetchSemanticsNode().boundsInRoot
        val backdropBounds = backdrop.fetchSemanticsNode().boundsInRoot
        val pixels = backdrop.captureToImage().toPixelMap()
        val x = (artwork.center.x - backdropBounds.left).roundToInt()
        val seam = (artwork.top - backdropBounds.top).roundToInt()
        val above = pixels[x, seam - 2]
        val below = pixels[x, seam + 2]
        val largestChannelJump = maxOf(abs(above.red - below.red), abs(above.green - below.green), abs(above.blue - below.blue))
        assertTrue("Backdrop has a visible edge at the top of the artwork: $largestChannelJump", largestChannelJump < .025f)
    }
}
