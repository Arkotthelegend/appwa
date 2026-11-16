package org.myanmarpractice.app

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isEnabled
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextReplacement
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test

class CompetitionFlowTest {
    @get:Rule val compose = createAndroidComposeRule<MainActivity>()

    @Test fun joinsRankedExamAndShowsVerifiedResultAndLiveBoard() {
        val args = InstrumentationRegistry.getArguments()
        val email = args.getString("rankedLearnerEmail")
        val password = args.getString("rankedLearnerPassword")
        val title = args.getString("rankedEventTitle")
        assumeTrue("Use a fresh learner and an open one-minute event with one question and zero eligibility minimum",
            !email.isNullOrBlank() && !password.isNullOrBlank() && !title.isNullOrBlank())

        val hub = "အဆင့်သတ်မှတ် ပြိုင်ပွဲများ"
        waitFor(hasSetTextAction() or hasText("လေ့လာရန်"))
        if (compose.onAllNodes(hasSetTextAction()).fetchSemanticsNodes().isNotEmpty()) {
            compose.onAllNodes(hasSetTextAction())[0].performTextReplacement(requireNotNull(email))
            compose.onAllNodes(hasSetTextAction())[1].performTextReplacement(requireNotNull(password))
            tap("အကောင့်ဝင်ရန်")
        }
        tap("လေ့လာရန်", scroll = false)
        tap(hub)
        waitFor(hasText(requireNotNull(title)))
        compose.onNodeWithText("◆  Silver").assertExists()
        tap("ပြိုင်ပွဲ ဝင်ရန်")
        tap("စည်းမျဉ်းများ")
        waitFor(hasText("ပြိုင်ပွဲ စည်းမျဉ်းများ"))
        compose.activityRule.scenario.onActivity { it.onBackPressedDispatcher.onBackPressed() }
        tap("ပြိုင်ပွဲ ဝင်ရန်")
        waitFor(hasText("အဆင့်သတ်မှတ် ပြိုင်ပွဲ · အွန်လိုင်း"))
        compose.onNodeWithText("မေးခွန်း မှတ်ထားရန်").assertDoesNotExist()
        val timer = SemanticsMatcher("server countdown") {
            it.config.getOrNull(SemanticsProperties.ContentDescription)?.any { text -> text.startsWith("ကျန်ချိန် ") } == true
        }
        waitFor(timer)
        val choice = SemanticsMatcher("answer choice") {
            it.config.getOrNull(SemanticsProperties.TestTag)?.startsWith("choice-") == true
        } and isEnabled()
        waitFor(choice)
        compose.onAllNodes(choice)[0].performScrollTo().performClick()
        tap("ပြိုင်ပွဲ အဖြေ အပ်ရန်")
        waitFor(hasText("ပြိုင်ပွဲ အဖြေ အပ်မည်လား။"))
        compose.onNodeWithText("အတည်ပြုရန်").performClick()
        waitFor(hasText("Elo အတည်ပြုရန် စောင့်ဆိုင်းနေသည်။"))
        waitFor(hasText("အတည်ပြုအမှတ်", substring = true))
        tap("ဤပြိုင်ပွဲ အဆင့်စာရင်း")
        waitFor(hasText("ကျွန်ုပ်၏ အဆင့် #1"))
        tap("ပြန်ဖွင့်ရန်")
        waitFor(hasText("ကျွန်ုပ်၏ အဆင့် #1"))
    }

    private fun tap(text: String, scroll: Boolean = true) {
        val action = hasText(text) and hasClickAction() and isEnabled()
        waitFor(action)
        val node = compose.onNode(action)
        if (scroll) node.performScrollTo()
        node.performClick()
    }

    private fun waitFor(matcher: SemanticsMatcher) {
        compose.waitUntil(25_000) { compose.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty() }
    }
}
