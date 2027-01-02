package org.myanmarpractice.app

import android.graphics.Bitmap
import android.util.Base64
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import java.io.ByteArrayOutputStream

class HomeNavigationTest {
    @get:Rule val compose = createComposeRule()

    @Test fun studyCompetitionCardOpensTheHub() {
        var opened = false
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                androidx.compose.foundation.layout.Column {
                    StudyMenu(true, {}, {}, {}, {}, { opened = true })
                }
            }
        }
        compose.onNodeWithText("Ranked competitions").performClick()
        compose.runOnIdle { org.junit.Assert.assertTrue(opened) }
    }

    @Test fun bottomBarSelectsTabs() = selectTabs(rail = false)
    @Test fun sideRailSelectsTabs() = selectTabs(rail = true)

    @Test fun todayPrioritizesDownloadedPracticeUntilTheConnectionReturns() {
        val exam = LearningSession(
            id = "exam", mode = Mode.EXAM, subject = Subject("math", "Mathematics"),
            createdAt = "", deadline = null, serverNow = "", status = SessionStatus.ACTIVE,
            items = emptyList(), result = null,
        )
        val state = mutableStateOf(PracticeState(offline = true, activeExam = exam))
        val actions = mutableListOf<String>()
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                Column {
                    TodayPracticeActions(
                        state.value,
                        startSession = { actions.add("start $it") },
                        resumeExam = { actions.add("resume EXAM") },
                        openOfflineLibrary = { actions.add("offline library") },
                    )
                }
            }
        }

        val offlineExam = compose.onNodeWithText("Resume exam · Connection required").assertIsNotEnabled()
        val library = compose.onNodeWithText("Offline library").assertIsEnabled()
        assertTrue(library.fetchSemanticsNode().boundsInRoot.top < offlineExam.fetchSemanticsNode().boundsInRoot.top)
        library.performClick()
        compose.onNodeWithText("Resume offline practice").assertDoesNotExist()
        compose.onNodeWithText("Resume practice", substring = true).assertDoesNotExist()

        compose.runOnIdle { state.value = state.value.copy(offline = false) }
        compose.onNodeWithText("Offline library").assertDoesNotExist()
        compose.onNodeWithText("Resume exam").assertIsEnabled().performClick()
        compose.runOnIdle { assertEquals(listOf("offline library", "resume EXAM"), actions) }
    }

    @Test fun leaderboardCentersTheWinnerAndShowsEveryRankOnce() {
        val podium = mutableStateOf(true)
        val rows = (1..4).map { rank -> BoardRow("Learner $rank", rank, 100 - rank, 1, null, rank == 2) }
        compose.setContent {
            PracticeTheme(AppLanguage.English) { LeaderboardStandings(rows, "points", podium.value) }
        }
        fun rankX(rank: Int) = compose.onNodeWithText("#$rank").fetchSemanticsNode().boundsInRoot.center.x
        compose.onNodeWithText("Top ranks").assertExists()
        assertTrue(rankX(2) < rankX(1))
        assertTrue(rankX(1) < rankX(3))
        for (rank in 1..4) compose.onAllNodesWithText("#$rank").assertCountEquals(1)
        compose.runOnIdle { podium.value = false }
        compose.onNodeWithText("Top ranks").assertDoesNotExist()
        for (rank in 1..4) compose.onAllNodesWithText("#$rank").assertCountEquals(1)
    }

    @Test fun leaderboardShowsSharedPhotosOnPodiumAndRowsUntilRemovedFromResponse() {
        val thumbnail = ByteArrayOutputStream().use { output ->
            val bitmap = Bitmap.createBitmap(24, 24, Bitmap.Config.ARGB_8888)
            check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, output))
            Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
        }
        val rows = mutableStateOf((1..4).map { rank ->
            BoardRow("Learner $rank", rank, 100 - rank, 1, null, false,
                photoThumbnail = thumbnail.takeIf { rank == 1 || rank == 4 })
        })
        compose.setContent {
            PracticeTheme(AppLanguage.English) { LeaderboardStandings(rows.value, "points", showPodium = true) }
        }
        fun photoFor(rank: Int) = hasText("Learner $rank") and hasContentDescription("Profile photo")
        compose.waitUntil(timeoutMillis = 5_000) {
            compose.onAllNodes(photoFor(1) or photoFor(4)).fetchSemanticsNodes().size == 2
        }
        compose.onNode(photoFor(2)).assertDoesNotExist()
        compose.runOnIdle { rows.value = rows.value.map { it.copy(photoThumbnail = null) } }
        compose.onNode(photoFor(1)).assertDoesNotExist()
        compose.onNode(photoFor(4)).assertDoesNotExist()
    }

    @Test fun oldQuestionsTabFollowsGradeTwelveVisibility() {
        val visible = mutableStateOf(false)
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                var tab by remember { mutableStateOf(HomeTab.Today) }
                HomeNavigation(tab, showPast = visible.value) { tab = it }
            }
        }
        compose.onNodeWithText("Old questions").assertDoesNotExist()
        compose.runOnIdle { visible.value = true }
        compose.onNodeWithText("Old questions").performClick().assertIsSelected()
    }

    @Test fun competitionRankingsShowsDailyExamAndHidesLegacyEloAndLeaderboard() {
        val actions = mutableListOf<String>()
        val summary = DailyExamSummary(
            serverNow = "2027-01-02T15:00:00Z",
            eventDate = "2027-01-02",
            grade = "G12",
            combination = "BIO",
            status = "COMPLETED",
            startsAt = "2027-01-02T11:35:00Z",
            entryClosesAt = "2027-01-02T11:55:00Z",
            endsAt = "2027-01-02T12:15:00Z",
            durationSeconds = 900,
            questionCount = 20,
            hasParticipated = true,
            score = 18,
            rank = 3,
            rankingStatus = "FINAL",
            leaderboardReady = true,
        )
        val reward = CustomCompetitionReward(
            id = "reward-1",
            submissionId = "sub-1",
            competitionId = "comp-1",
            competitionTitle = "Essay Cup",
            tier = "FIRST",
            achievementLabel = "First Prize",
            awardedAt = "2027-01-01T00:00:00Z",
        )
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                androidx.compose.foundation.layout.Column {
                    CompetitionRankingsSection(
                        dailySummary = summary,
                        customRewards = listOf(reward),
                        enabled = true,
                        onOpenDailyLeaderboard = { actions += "daily_board" },
                        onOpenDailyHistory = { actions += "daily_history" },
                    )
                }
            }
        }
        compose.onNodeWithText("18 / 20").assertExists()
        compose.onNodeWithText("#3").assertExists()
        compose.onNodeWithText("First Prize").assertExists()
        compose.onNodeWithText("Daily Leaderboard").performClick()
        compose.onNodeWithText("Competition history").performClick()
        compose.onNodeWithText("Leaderboard").assertDoesNotExist()
        compose.onNodeWithText("Competition profile").assertDoesNotExist()
        compose.onNodeWithText("Weekly").assertDoesNotExist()
        compose.runOnIdle { assertEquals(listOf("daily_board", "daily_history"), actions) }
    }

    @Test fun dailyExamHistoryListRendersEntriesAndOpensResult() {
        val opened = mutableListOf<String>()
        var loadedMore = false
        val items = listOf(
            DailyExamHistoryItem(
                eventDate = "2027-01-02",
                occurrenceId = "occ-2",
                grade = "G12",
                combination = "BIO",
                status = "COMPLETED",
                score = 17,
                maxScore = 20,
                correct = 17,
                total = 20,
                durationSeconds = 420,
                rank = 2,
                rankingStatus = "FINAL",
            ),
        )
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                androidx.compose.foundation.layout.Column {
                    DailyExamHistoryList(
                        items = items,
                        customRewards = emptyList(),
                        hasMore = true,
                        enabled = true,
                        onOpenResult = { opened += it },
                        onLoadMore = { loadedMore = true },
                    )
                }
            }
        }
        compose.onNodeWithText("17 / 20").assertExists()
        compose.onNodeWithText("#2 · Final").assertExists()
        compose.onNodeWithText("17 / 20").performClick()
        compose.onNodeWithText("Load more").performClick()
        compose.runOnIdle {
            assertEquals(listOf("2027-01-02"), opened)
            assertTrue(loadedMore)
        }
    }

    private fun selectTabs(rail: Boolean) {
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                var tab by remember { mutableStateOf(HomeTab.Today) }
                HomeNavigation(tab, rail) { tab = it }
            }
        }
        for (label in listOf("Study", "Notes", "Account", "Today")) {
            compose.onNodeWithText(label).performClick().assertIsSelected()
        }
    }
}
