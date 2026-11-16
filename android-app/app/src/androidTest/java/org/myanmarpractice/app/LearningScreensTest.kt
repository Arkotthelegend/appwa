package org.myanmarpractice.app

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

class LearningScreensTest {
    @get:Rule val compose = createComposeRule()
    private val item = LearningItem("q1", 0, Question("r1", "ကိန်းစုံများကို ရွေးပါ",
        listOf(Choice("a", "၂"), Choice("b", "၄")), type = "MULTIPLE_CHOICE"),
        visited = false, marked = false, selectedIds = emptyList(), bookmarked = false, feedback = null)

    @Test fun multipleChoiceRowsAreAccessibleAndToggleIndependently() {
        compose.setContent {
            var selected by remember { mutableStateOf(emptySet<String>()) }
            PracticeTheme(AppLanguage.Myanmar) { AnswerChoices(item, selected, true) { selected = item.select(it, selected) } }
        }
        compose.onNodeWithText("၂").assertExists()
        compose.onNodeWithTag("choice-a").performClick().assertIsOn()
        compose.onNodeWithTag("choice-b").performClick().assertIsOn()
        compose.onNodeWithTag("choice-a").performClick().assertIsOff()
        compose.onNodeWithTag("choice-b").assertIsOn()
    }

    @Test fun paletteAnnouncesMarkStatusAndJumpsToQuestion() {
        val marked = item.copy(id = "q2", position = 1, visited = true, marked = true, selectedIds = listOf("a"))
        compose.setContent {
            var current by remember { mutableStateOf(0) }
            PracticeTheme(AppLanguage.Myanmar) { PaletteGrid(listOf(item, marked), current, true) { current = it } }
        }
        compose.onNodeWithContentDescription("မေးခွန်း 2၊ ဖြေပြီး၊ ပြန်စစ်ရန်").assertExists()
        compose.onNodeWithTag("palette-1").performClick().assertIsSelected()
    }

    @Test fun resultSeparatesCorrectWrongAndUnanswered() {
        compose.setContent {
            PracticeTheme(AppLanguage.Myanmar) {
                val density = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(density.density, 1.3f)) {
                    Box(Modifier.width(320.dp)) { ResultSummary(LearningResult(5, 3, 2, 1, 2, 0.4, 60, 2)) }
                }
            }
        }
        compose.onNodeWithText("2 / 5").assertExists()
        compose.onNode(hasText("မှန်") and hasText("2")).assertIsDisplayed()
        compose.onNode(hasText("မှား") and hasText("1")).assertIsDisplayed()
        compose.onNode(hasText("မဖြေ") and hasText("2")).assertIsDisplayed()
    }

    @Test fun changingLanguageUpdatesResultLabels() {
        val language = mutableStateOf(AppLanguage.Myanmar)
        compose.setContent {
            PracticeTheme(language.value) { ResultSummary(LearningResult(5, 3, 2, 1, 2, 0.4, 60, 2)) }
        }
        compose.onNode(hasText("မှန်") and hasText("2")).assertExists()
        compose.runOnIdle { language.value = AppLanguage.English }
        compose.onNode(hasText("Correct") and hasText("2")).assertExists()
        compose.onNode(hasText("Incorrect") and hasText("1")).assertExists()
        compose.onNode(hasText("Unanswered") and hasText("2")).assertExists()
    }

    @Test fun recentPracticeKeepsResultsAndNavigationReadableAtLargeTextSize() {
        val subject = Subject("math", "Mathematics and quantitative reasoning")
        val completed = SessionRecord("finished", Mode.PRACTICE, subject, "2026-11-15T12:10:00Z", "2026-11-15T12:11:00Z",
            SessionStatus.COMPLETED, 5, 5, 4, 0.8, 60)
        val active = completed.copy(id = "active", subject = Subject("science", "General science"), mode = Mode.EXAM,
            completedAt = null, status = SessionStatus.ACTIVE, answered = 2, score = null, accuracy = null, durationSeconds = null)
        var destination: String? = null

        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                val displayDensity = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(displayDensity.density, 1.3f)) {
                    Box(Modifier.width(320.dp)) {
                        RecentPractice(listOf(completed, active), enabled = true, showEmpty = false,
                            openRecord = { destination = it.id }, openHistory = { destination = "history" })
                    }
                }
            }
        }

        compose.onNodeWithContentDescription("Score 4 out of 5", useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithContentDescription("Answered 2/5", useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithText("80%", substring = true).assertDoesNotExist()
        compose.onNodeWithText(subject.name).performClick()
        assertEquals("finished", destination)
        compose.onNodeWithText("View all").performClick()
        assertEquals("history", destination)
    }

    @Test fun progressHasAnEmptyStateAndSupportsRetryAfterAnError() {
        compose.setContent {
            var failed by remember { mutableStateOf(true) }
            PracticeTheme(AppLanguage.Myanmar) {
                Column {
                    if (failed) LearningStatus(PracticeState(error = R.string.connection_error, offline = true, canRetry = true)) {
                        failed = false
                    } else ProgressSummary(LearningSummary(0, 0, 0, 0, null, 0.0, 0, 0, 10, 0))
                }
            }
        }
        compose.onNodeWithText("အင်တာနက်ချိတ်ဆက်မှုကို စစ်ဆေးပြီး ထပ်ကြိုးစားပါ။").assertExists()
        compose.onNodeWithText("ပြန်ကြိုးစားရန်").performClick()
        compose.onNodeWithText("မေးခွန်းများ စဖြေပြီးပါက ဤနေရာတွင် တိုးတက်ချက် ပေါ်လာပါမည်။").assertExists()
    }

    @Test fun learnerProfileShowsRealStatsInBothLanguagesAtLargeTextSize() {
        val language = mutableStateOf(AppLanguage.Myanmar)
        val summary = LearningSummary(120, 96, 24, 90, null, 0.8, 14, 6, 10, 3)
        compose.setContent {
            PracticeTheme(language.value) {
                val density = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(density.density, 1.3f)) {
                    Column(Modifier.width(320.dp).verticalScroll(rememberScrollState())) {
                        LearnerProfile("မေသီတာ", summary)
                        ProfileDailyProgress(summary)
                    }
                }
            }
        }

        compose.onNodeWithText("မေသီတာ").assertIsDisplayed()
        compose.onNode(hasText("ဖြေဆိုခဲ့သော မေးခွန်း") and hasText("120")).performScrollTo().assertIsDisplayed()
        compose.onNode(hasText("ပြီးဆုံးခဲ့သော လေ့ကျင့်မှု") and hasText("14")).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("6 / 10 မေးခွန်း").performScrollTo().assertIsDisplayed()

        compose.runOnIdle { language.value = AppLanguage.English }
        compose.onNode(hasText("Accuracy") and hasText("80%")).performScrollTo().assertIsDisplayed()
        compose.onNode(hasText("Streak (days)") and hasText("3")).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("6 / 10 questions").performScrollTo().assertIsDisplayed()
    }

    @Test fun burmeseHistoryAndHomeNavigationWorkAtLargeTextSize() {
        val subject = Subject("math", "သင်္ချာနှင့် ကိန်းဂဏန်းဆိုင်ရာ ကျိုးကြောင်းဆင်ခြင်မှု")
        val record = SessionRecord("finished", Mode.PRACTICE, subject, "2026-11-15T12:10:00Z",
            "2026-11-15T12:11:00Z", SessionStatus.COMPLETED, 5, 5, 4, 0.8, 60)
        var opened: String? = null
        compose.setContent {
            var tab by remember { mutableStateOf(HomeTab.Today) }
            PracticeTheme(AppLanguage.Myanmar) {
                val displayDensity = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(displayDensity.density, 1.3f)) {
                    Box(Modifier.width(320.dp)) {
                        PracticeBackdrop {
                            Column {
                                RecentPractice(listOf(record), enabled = true, showEmpty = false,
                                    openRecord = { opened = it.id }, openHistory = {})
                                HomeNavigation(tab) { tab = it }
                            }
                        }
                    }
                }
            }
        }
        compose.onNodeWithText(subject.name, useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithContentDescription("ရမှတ် 4 မှတ်၊ စုစုပေါင်း 5 မှတ်", useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithText("လေ့လာရန်").performClick().assertIsSelected()
        compose.onNodeWithText("အကောင့်").performClick().assertIsSelected()
        compose.onNodeWithText(subject.name).performClick()
        assertEquals("finished", opened)
    }
}
