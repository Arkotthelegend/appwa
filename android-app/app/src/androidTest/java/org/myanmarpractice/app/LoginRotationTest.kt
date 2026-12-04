package org.myanmarpractice.app

import android.content.pm.ActivityInfo
import android.content.res.Configuration
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.click
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import org.junit.Rule
import org.junit.Test

class LoginRotationTest {
    @get:Rule val compose = createAndroidComposeRule<MainActivity>()

    @Test fun configuredGoogleOptionIsAvailableForSignInAndRegistration() {
        val fields = compose.onAllNodes(hasSetTextAction())
        compose.waitUntil(15000) { fields.fetchSemanticsNodes().size == 2 }
        val google = compose.onNode(hasClickAction() and
            (hasText("Google ဖြင့် ဆက်လုပ်ရန်") or hasText("Continue with Google")))
        if (BuildConfig.GOOGLE_WEB_CLIENT_ID.isBlank() || BuildConfig.FIREBASE_API_KEY.isBlank() ||
            BuildConfig.FIREBASE_PROJECT_ID.isBlank()
        ) {
            google.assertDoesNotExist()
            return
        }
        google.performScrollTo().assertIsDisplayed().assertIsEnabled()
        compose.onNode(hasClickAction() and (hasText("အကောင့်ဖွင့်ရန်") or hasText("Create account")))
            .performScrollTo().performClick()
        compose.waitUntil(10000) { fields.fetchSemanticsNodes().size == 3 }
        google.performScrollTo().assertIsDisplayed().assertIsEnabled()
    }

    @Test fun canContinueTypingAndReachSubmitAfterRotating() {
        val fields = compose.onAllNodes(hasSetTextAction())
        compose.waitUntil(15000) { fields.fetchSemanticsNodes().size == 2 }
        fields[0].performScrollTo().performClick().performTextInput("learner@example.test")
        fields[1].performScrollTo().performClick().performTextInput("sample")
        val submit = compose.onNode(hasClickAction() and
            (hasText("အကောင့်ဝင်ရန်") or hasText("Sign in")))

        for ((requested, expected) in listOf(
            ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE to Configuration.ORIENTATION_LANDSCAPE,
            ActivityInfo.SCREEN_ORIENTATION_PORTRAIT to Configuration.ORIENTATION_PORTRAIT,
        )) {
            compose.activityRule.scenario.onActivity { it.requestedOrientation = requested }
            compose.waitUntil(10000) {
                compose.activity.resources.configuration.orientation == expected && fields.fetchSemanticsNodes().size == 2
            }
            submit.assertIsEnabled()
            fields[1].performScrollTo().performTouchInput { click() }
            compose.waitUntil(10000) {
                ViewCompat.getRootWindowInsets(compose.activity.window.decorView)
                    ?.isVisible(WindowInsetsCompat.Type.ime()) == true
            }
            fields[1].performTextInput("1")
            fields[1].assertIsDisplayed()
            submit.performScrollTo().assertIsDisplayed().assertIsEnabled()
        }
    }
}
