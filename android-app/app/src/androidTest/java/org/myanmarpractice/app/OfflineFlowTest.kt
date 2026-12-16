package org.myanmarpractice.app

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isEnabled
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performTextReplacement
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test

class OfflineFlowTest {
    @get:Rule val compose = createAndroidComposeRule<MainActivity>()
    private val instrument = InstrumentationRegistry.getInstrumentation()
    private val waitingToSync = "ဖုန်းထဲတွင် သိမ်းထားပြီး · အကောင့်သို့ ပို့ရန် စောင့်နေသည်"
    private val synced = "သင့်အကောင့်သို့ ပို့ပြီးပါပြီ"
    private val choice = SemanticsMatcher("downloaded answer choice") {
        it.config.getOrNull(SemanticsProperties.TestTag)?.startsWith("choice-") == true
    } and isEnabled()

    @Test fun downloadsPracticesWithoutNetworkAndSyncsAfterReconnection() {
        val args = InstrumentationRegistry.getArguments()
        val email = args.getString("offlineLearnerEmail")
        val password = args.getString("offlineLearnerPassword")
        assumeTrue("Requires a seeded local API and dedicated learner", !email.isNullOrBlank() && !password.isNullOrBlank())
        waitFor(hasSetTextAction() or hasText("လေ့လာရန်"))
        if (compose.onAllNodes(hasSetTextAction()).fetchSemanticsNodes().isNotEmpty()) {
            compose.onAllNodes(hasSetTextAction())[0].performTextReplacement(requireNotNull(email))
            compose.onAllNodes(hasSetTextAction())[1].performTextReplacement(requireNotNull(password))
            tap("အကောင့်ဝင်ရန်")
        }
        tap("လေ့လာရန်", scroll = false)
        tap("အော့ဖ်လိုင်း မေးခွန်းများ")
        val saved = hasText("သင်္ချာ") and hasClickAction()
        if (compose.onAllNodes(saved).fetchSemanticsNodes().isNotEmpty()) {
            openSavedPack()
            tap("ဖျက်ရန်")
            compose.onNodeWithTag("offline-delete-confirm").performClick()
            waitFor(hasText("မေးခွန်းအစု မရှိသေးပါ။", substring = true))
        }
        tap("စီမံရန်", scroll = false)
        val wifi = compose.onNodeWithTag("offline-wifi-only")
        if (wifi.fetchSemanticsNode().config.getOrNull(SemanticsProperties.ToggleableState) == ToggleableState.On) {
            wifi.performScrollTo().performClick()
        }
        tap("မေးခွန်းအုပ် ရှာရန်", scroll = false)
        waitFor(hasSetTextAction())
        compose.onNode(hasSetTextAction()).performScrollTo().performTextReplacement("သင်္ချာ")
        tap("သင်္ချာ")
        tap("ဘာသာရပ်အလိုက်")
        tap("မေးခွန်း 3 ခု")
        tap("ဒေါင်းလုဒ်လုပ်ရန်", scroll = false)
        tap("ဒေါင်းလုဒ်များ", scroll = false)
        waitFor(saved and isEnabled(), 60_000)

        try {
            network(false)
            tap("စီမံရန်", scroll = false)
            waitFor(hasText("အင်တာနက် ပြန်ရလျှင် ဆက်ပို့ပါမည်။"))
            tap("ဒေါင်းလုဒ်များ", scroll = false)
            openSavedPack()
            tap("လေ့ကျင့်ရန်")
            pickOneQuestion()
            tap("အော့ဖ်လိုင်း လေ့ကျင့်မှု စတင်ရန်")
            waitFor(choice)
            compose.onAllNodes(choice)[0].performScrollTo().performClick()
            compose.activityRule.scenario.recreate()
            waitFor(hasText("အဖြေ သိမ်းရန်") and isEnabled())
            tap("အဖြေ သိမ်းရန်", scroll = false)
            waitFor(hasText("အဖြေမမှန်ပါ"))
            tap("မေးခွန်း မှတ်ထားရန်")
            tap("ရလဒ်ကြည့်ရန်", scroll = false)
            waitFor(hasText(waitingToSync))
            tap("နောက်ထပ် လေ့ကျင့်ရန်")
            waitFor(hasText("ပို့ရန် 4 ခု · စစ်ဆေးရန် 0 ခု"))
            // Keep a second draft for a cold-start check after instrumentation exits.
            openSavedPack()
            tap("လေ့ကျင့်ရန်")
            pickOneQuestion()
            tap("အော့ဖ်လိုင်း လေ့ကျင့်မှု စတင်ရန်")
            waitFor(choice)
            compose.onAllNodes(choice)[0].performScrollTo().performClick()
            waitFor(hasText("အဖြေ သိမ်းရန်") and isEnabled())
            tap("ခေတ္တ ထွက်ရန်")
            tap("ထွက်ရန်", scroll = false)
            tap("လေ့လာရန်", scroll = false)
            tap("အော့ဖ်လိုင်း မေးခွန်းများ")
            waitFor(hasText("ပို့ရန် 5 ခု · စစ်ဆေးရန် 0 ခု"))
            openCompletedMathResult()
            waitFor(hasText(waitingToSync))
        } finally {
            network(true)
        }
        waitFor(hasText(synced), 75_000)
        tap("နောက်ထပ် လေ့ကျင့်ရန်")
        waitFor(hasText("ပို့ရန် 0 ခု · စစ်ဆေးရန် 0 ခု"), 75_000)
        tap("ယခု ချိတ်ဆက်ရန်")
        tap("ဒေါင်းလုဒ်များ", scroll = false)
        openSavedPack()
        tap("ဖျက်ရန်")
        compose.onNodeWithTag("offline-delete-confirm").performClick()
        waitFor(hasText("မေးခွန်းအစု မရှိသေးပါ။ အင်တာနက်ချိတ်ပြီး မေးခွန်းအုပ် ရှာရန်ကို ဖွင့်ပါ။"))
        openCompletedMathResult()
        waitFor(hasText(synced))
    }

    private fun openSavedPack() {
        tap("သင်္ချာ")
        tap("သင်္ချာ")
    }

    private fun openCompletedMathResult() {
        tap("မှတ်တမ်း")
        val math = hasText("သင်္ချာ") and hasText("ပြီးဆုံး", substring = true) and hasClickAction() and isEnabled()
        waitFor(math)
        compose.onAllNodes(math)[0].performScrollTo().performClick()
    }

    private fun tap(text: String, scroll: Boolean = true) {
        val action = hasText(text) and hasClickAction() and isEnabled()
        waitFor(action)
        val node = compose.onNode(action)
        if (scroll) node.performScrollTo()
        node.performClick()
    }

    private fun pickOneQuestion() {
        compose.onNodeWithTag("question-count-picker").performScrollTo().performClick()
        compose.onNodeWithTag("number-wheel").performScrollToIndex(0)
        compose.onNodeWithText("အတည်ပြုရန်").performClick()
    }

    private fun waitFor(matcher: SemanticsMatcher, timeout: Long = 30_000) {
        compose.waitUntil(timeout) { compose.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty() }
    }

    private fun network(enabled: Boolean) {
        val value = if (enabled) "enable" else "disable"
        val airplane = if (enabled) "disable" else "enable"
        for (command in listOf("cmd connectivity airplane-mode $airplane", "svc wifi $value", "svc data $value")) {
            instrument.uiAutomation.executeShellCommand(command).use {
                android.os.ParcelFileDescriptor.AutoCloseInputStream(it).readBytes()
            }
        }
    }
}
