package org.myanmarpractice.app

import androidx.compose.foundation.layout.Column
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import org.junit.Rule
import org.junit.Test

class CompetitionScheduleTest {
    @get:Rule val compose = createComposeRule()

    @Test fun scheduledWindowShowsRegistrationAndFreeEntryInBothLanguages() {
        val event = CompetitionEvent(
            id = "event", seasonId = "season", title = "Timed competition", subject = Subject("subject", "Math"),
            startsAt = "2028-05-10T11:30:00Z", endsAt = "2028-05-10T12:30:00Z",
            registrationClosesAt = "2028-05-10T12:30:00Z", status = "ACTIVE", questionCount = 20,
            durationSeconds = 3600, participants = 199, capacity = 200, minimumCompletedPractice = 0,
            canEnter = true, scoring = CompetitionScoring(1, 0, 0), format = "SCHEDULED_WINDOW",
        )
        compose.setContent {
            Column {
                PracticeTheme(AppLanguage.English) { CompetitionSchedule(event) }
                PracticeTheme(AppLanguage.Myanmar) { CompetitionSchedule(event) }
            }
        }
        compose.onNodeWithText("Open to Free and Premium learners.", substring = true).assertIsDisplayed()
        compose.onNodeWithText("Free နှင့် Premium နှစ်မျိုးလုံး ပါဝင်နိုင်ပြီး", substring = true).assertIsDisplayed()
    }
}
