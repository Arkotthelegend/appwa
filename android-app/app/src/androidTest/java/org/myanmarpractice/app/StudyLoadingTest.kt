package org.myanmarpractice.app

import android.graphics.Bitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

class StudyLoadingTest {
    @get:Rule val compose = createComposeRule()

    @Test fun delayedMessageClearsAndRestartsForEachLoad() {
        val loading = mutableStateOf(true)
        compose.mainClock.autoAdvance = false
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = true) {
                ScreenColumn(Modifier) { StudyLoading(loading.value) }
            }
        }
        compose.mainClock.advanceTimeBy(1_900)
        val message = compose.onNodeWithText("Every small step builds your understanding.")
        message.assertDoesNotExist()
        compose.mainClock.advanceTimeBy(200)
        message.assertExists()
        compose.runOnUiThread { loading.value = false }
        compose.mainClock.advanceTimeByFrame()
        message.assertDoesNotExist()
        compose.runOnUiThread { loading.value = true }
        compose.mainClock.advanceTimeByFrame()
        compose.mainClock.advanceTimeBy(1_000)
        message.assertDoesNotExist()
        compose.runOnUiThread { loading.value = false }
        compose.mainClock.advanceTimeBy(2_100)
        message.assertDoesNotExist()
    }

    @Test fun modalCanBeDismissedWhileLoadingContinues() {
        compose.mainClock.autoAdvance = false
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = false) { StudyLoading(loading = true, modal = true) }
        }
        compose.mainClock.advanceTimeBy(2_100)
        val screen = compose.onNodeWithTag("study-loading-full-screen")
        screen.assertIsDisplayed()
        compose.onNodeWithText("Return to screen").performClick()
        compose.mainClock.advanceTimeBy(2_100)
        screen.assertDoesNotExist()
    }

    @Test fun fullScreenStaysVisibleAcrossLoopsAndClosesWhenLoadingFinishes() {
        val loading = mutableStateOf(true)
        compose.mainClock.autoAdvance = false
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = false) { StudyLoading(loading.value, modal = true) }
        }
        compose.mainClock.advanceTimeBy(2_100)
        val screen = compose.onNodeWithTag("study-loading-full-screen")
        screen.assertIsDisplayed()
        compose.onNodeWithText("Every small step builds your understanding.").assertIsDisplayed()
        compose.onNodeWithText("Show me a hint").assertDoesNotExist()
        if (InstrumentationRegistry.getArguments().getString("reedPreview") == "true") {
            val cache = InstrumentationRegistry.getInstrumentation().targetContext.cacheDir
            repeat(30) { frame ->
                val bitmap = screen.captureToImage().asAndroidBitmap()
                try {
                    File(cache, "study-launch-$frame.png").outputStream().use {
                        check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it))
                    }
                } finally {
                    bitmap.recycle()
                }
                compose.mainClock.advanceTimeBy(80)
            }
        }
        compose.mainClock.advanceTimeBy(8_000)
        screen.assertIsDisplayed()
        compose.runOnUiThread { loading.value = false }
        compose.mainClock.advanceTimeByFrame()
        screen.assertDoesNotExist()
    }

    @Test fun fullScreenFollowsTheSelectedTheme() {
        val dark = mutableStateOf(false)
        compose.mainClock.autoAdvance = false
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = dark.value) { StudyLoading(loading = true, modal = true) }
        }
        compose.mainClock.advanceTimeBy(2_100)
        val screen = compose.onNodeWithTag("study-loading-full-screen")
        screen.assertIsDisplayed()

        fun backdropColor(): Int {
            val pixels = screen.captureToImage().toPixelMap()
            return pixels[pixels.width / 20, pixels.height * 3 / 4].toArgb()
        }

        assertEquals(ReedPalette.CanvasLight.toArgb(), backdropColor())
        compose.runOnUiThread { dark.value = true }
        compose.mainClock.advanceTimeByFrame()
        assertEquals(ReedPalette.Background.toArgb(), backdropColor())
    }

    @Test fun showsTheMyanmarLoadingStatusAndDismissal() {
        compose.mainClock.autoAdvance = false
        compose.setContent {
            PracticeTheme(AppLanguage.Myanmar, dark = true) { StudyLoading(loading = true, modal = true) }
        }
        compose.mainClock.advanceTimeBy(2_100)
        compose.onNodeWithText("ပြင်ဆင်နေပါတယ်…")
            .assertIsDisplayed()
        compose.onNodeWithText("မျက်နှာပြင်သို့ ပြန်သွားမည်").assertIsDisplayed()
    }
}
