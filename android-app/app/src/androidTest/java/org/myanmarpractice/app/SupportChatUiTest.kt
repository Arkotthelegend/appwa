package org.myanmarpractice.app

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

class SupportChatUiTest {
    @get:Rule val compose = createComposeRule()

    @Test fun everydayChatStaysOffUntilTheLearnerAcceptsTheDisclosure() {
        var optedIn by mutableStateOf(false)
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                EverydayChatToggle(active = optedIn, enabled = true, change = { optedIn = it })
            }
        }
        compose.onNodeWithText("Try everyday AI chat").performClick()
        compose.onNodeWithText("AI provider", substring = true).assertIsDisplayed()
        compose.onNodeWithText("Keep off").performClick()
        compose.runOnIdle { assertEquals(false, optedIn) }
        compose.onNodeWithText("Try everyday AI chat").performClick()
        compose.onNodeWithText("Turn on").performClick()
        compose.runOnIdle { assertEquals(true, optedIn) }
        compose.onNodeWithText("Turn off", substring = true).performClick()
        compose.runOnIdle { assertEquals(false, optedIn) }
    }

    @Test fun displaysMyanmarQuestionAndApprovedAnswerOnANarrowScreen() {
        val question = "အော့ဖ်လိုင်း လေ့ကျင့်ရန် ဘယ်လိုလုပ်ရမလဲ။"
        val answer = "အင်တာနက် ချိတ်ဆက်ထားချိန်တွင် မေးခွန်းအစုကို ဒေါင်းလုဒ်လုပ်ပါ။"
        compose.setContent {
            PracticeTheme(AppLanguage.Myanmar) {
                CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, 1.35f)) {
                    Column(Modifier.width(320.dp)) {
                        ChatGreeting()
                        ChatBubble(question, learner = true)
                        ChatBubble(answer, learner = false)
                    }
                }
            }
        }
        compose.onNodeWithText("မင်္ဂလာပါ၊ Reed ပါ။").assertIsDisplayed()
        compose.onNodeWithText(question).assertIsDisplayed()
        compose.onNodeWithText(answer).assertIsDisplayed()
    }

    @Test fun chatEntryCanBeOpenedAndSendHasAnAccessibleLabel() {
        var opens = 0
        var sent = ""
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                var draft by remember { mutableStateOf("") }
                Column(Modifier.width(320.dp)) {
                    SupportChatEntry(enabled = true) { opens++ }
                    ChatComposer(draft, 500, true, { draft = it }) { sent = draft }
                }
            }
        }
        compose.onNodeWithText("Support chat").performClick()
        compose.onNodeWithContentDescription("Send").assertIsNotEnabled()
        compose.onNode(hasSetTextAction()).performTextInput("Question types")
        compose.onNodeWithContentDescription("Send").performClick()
        compose.runOnIdle {
            assertEquals(1, opens)
            assertEquals("Question types", sent)
        }
    }

    @Test fun requestHistoryShowsEveryStatusAndKeepsReloadAndPaginationAvailable() {
        val submitted = "2026-11-19T09:00:00Z"
        val reply = "Reconnect and reopen your result to check the sync status."
        val tickets = listOf(
            SupportTicket("3", "APP", "My result has not synced yet.", reply, submitted, "RESOLVED"),
            SupportTicket("1", "ACCOUNT", "I need help signing in.", null, submitted, "OPEN"),
            SupportTicket("2", "ACCESS", "My access is missing.", null, submitted, "IN_PROGRESS"),
        )
        val online = mutableStateOf(true)
        var refreshes = 0
        var pages = 0
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = false) {
                Column(Modifier.width(360.dp).background(MaterialTheme.colorScheme.background)
                    .padding(12.dp).verticalScroll(rememberScrollState())) {
                    SupportRequestHistory(tickets, hasMore = true, enabled = online.value,
                        refresh = { refreshes++ }, loadMore = { pages++ })
                }
            }
        }

        compose.onNodeWithText("Your support requests").assertIsDisplayed()
        compose.onNodeWithText("Reload status").performClick()
        compose.onNodeWithText("Waiting for a reply").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Under review").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Resolved").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Support reply").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(reply).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("More requests").performScrollTo().performClick()
        compose.runOnIdle {
            assertEquals(1, refreshes)
            assertEquals(1, pages)
            online.value = false
        }
        compose.onNodeWithText("Reload status").assertIsNotEnabled()
        compose.onNodeWithText("More requests").assertIsNotEnabled()
    }

    @Test fun requestHistoryKeepsMyanmarMessageAndReplyReadableAtLargeTextSize() {
        val message = "အော့ဖ်လိုင်း ဖြေထားတဲ့ လေ့ကျင့်မှု ရလဒ်ကို အကောင့်မှာ မတွေ့ရသေးပါ။"
        val reply = "အင်တာနက် ပြန်ချိတ်ပြီး ရလဒ်စာမျက်နှာကို ဖွင့်ကာ ချိန်ကိုက်မှု အခြေအနေကို စစ်ပါ။"
        val ticket = SupportTicket("1", "APP", message, reply, "2026-11-19T09:00:00Z", "RESOLVED")
        compose.setContent {
            PracticeTheme(AppLanguage.Myanmar, dark = true) {
                CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, 1.6f)) {
                    Column(Modifier.width(320.dp).background(MaterialTheme.colorScheme.background)
                        .padding(12.dp).verticalScroll(rememberScrollState())) {
                        SupportRequestHistory(listOf(ticket), hasMore = false, enabled = true, refresh = {}, loadMore = {})
                    }
                }
            }
        }

        compose.onNodeWithText("သင့်အကူအညီ တောင်းဆိုမှုများ").assertIsDisplayed()
        compose.onNodeWithText("အက်ပ်နှင့် အော့ဖ်လိုင်း လေ့ကျင့်မှု").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("ဖြေရှင်းပြီး").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(message).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("အကူအညီအဖွဲ့၏ အကြောင်းပြန်ချက်").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(reply).performScrollTo().assertIsDisplayed()
    }
}
