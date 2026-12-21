package org.myanmarpractice.app

import android.graphics.Bitmap
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isEnabled
import androidx.compose.ui.test.isDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performTextReplacement
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test

class LocalLearningFlowTest {
    @get:Rule val compose = createAndroidComposeRule<MainActivity>()

    @Test fun seededPracticeAndTimedExamSurviveActivityRecreation() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val args = InstrumentationRegistry.getArguments()
        val email = args.getString("localLearnerEmail")
        val password = args.getString("localLearnerPassword")
        assumeTrue("Use a dedicated learner on a seeded local API", !email.isNullOrBlank() && !password.isNullOrBlank())
        waitFor(hasSetTextAction() or hasText("ဘာသာရပ် ရွေးပါ"))
        if (compose.onAllNodes(hasSetTextAction()).fetchSemanticsNodes().isNotEmpty()) {
            compose.onAllNodes(hasSetTextAction())[0].performTextReplacement(requireNotNull(email))
            compose.onAllNodes(hasSetTextAction())[1].performTextReplacement(requireNotNull(password))
            tap("အကောင့်ဝင်ရန်")
        }
        val startPractice = "ဘာသာရပ် ရွေးပါ"
        waitFor(hasText(startPractice) and isEnabled())
        screenshot("phase3-home.png")
        tap(startPractice)
        tap("သင်္ချာ")
        tap("အခြေခံ တွက်ချက်မှု")
        tap("အခန်းတစ်ခုလုံး")
        tap("လေ့ကျင့်မှု စတင်ရန်")
        selectFirstChoice()
        tap("အဖြေ သိမ်းရန်", scroll = false)
        tap("မေးခွန်း မှတ်ထားရန်")
        tap("ရလဒ်ကြည့်ရန်", scroll = false)
        waitFor(hasText("လေ့ကျင့်မှု ရလဒ်"))
        tap("ပင်မစာမျက်နှာ")
        tap("အချိန်ကန့်သတ် စာမေးပွဲ")
        selectMath()
        waitFor(hasText("ဖြေဆိုချိန် (မိနစ်)"))
        pickFirstNumber("exam-duration-picker")
        tap("စာမေးပွဲ စတင်ရန်")
        selectFirstChoice()
        tap("ပြန်စစ်ရန် မှတ်ထားရန်")
        compose.onNodeWithText("ပြန်စစ်ရန် မှတ်ထားရန်").assertIsOn()
        compose.activityRule.scenario.recreate()
        waitFor(hasText("မေးခွန်းစာရင်း") and isEnabled())
        compose.onNodeWithText("ပြန်စစ်ရန် မှတ်ထားရန်").assertIsOn()
        tap("မေးခွန်းစာရင်း")
        waitFor(hasText("⚑ ပြန်စစ်ရန်   ✓⚑ ဖြေပြီး၊ ပြန်စစ်ရန်"))
        screenshot("phase3-exam.png")
        instrumentation.waitForIdleSync()
    }

    private fun selectMath() {
        tap("သင်္ချာ")
        tap("အခြေခံ တွက်ချက်မှု")
        tap("ဆက်ရန်")
    }

    private fun pickFirstNumber(tag: String) {
        compose.onNodeWithTag(tag).performScrollTo().performClick()
        compose.onNodeWithTag("number-wheel").performScrollToIndex(0)
        compose.onNodeWithText("အတည်ပြုရန်").performClick()
    }

    private fun selectFirstChoice() {
        val choice = SemanticsMatcher("answer choice") {
            it.config.getOrNull(SemanticsProperties.TestTag)?.startsWith("choice-") == true
        } and isEnabled()
        waitFor(choice)
        compose.onAllNodes(choice)[0].performScrollTo().performClick()
    }

    private fun tap(text: String, scroll: Boolean = true) {
        val action = hasText(text) and hasClickAction() and isEnabled()
        waitFor(action)
        val node = compose.onNode(action)
        if (scroll && !node.isDisplayed()) node.performScrollTo()
        node.performClick()
    }

    private fun waitFor(matcher: SemanticsMatcher) {
        compose.waitUntil(25_000) { compose.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty() }
    }

    private fun screenshot(name: String) {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val bitmap = checkNotNull(instrumentation.uiAutomation.takeScreenshot())
        File(instrumentation.targetContext.cacheDir, name).outputStream().use {
            check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it))
        }
    }
}
