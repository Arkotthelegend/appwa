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
                        resumeSession = { actions.add("resume $it") },
                        resumeOffline = { actions.add("resume offline") },
                        openOfflineLibrary = { actions.add("offline library") },
                        chooseGrade = {},
                    )
                }
            }
        }

        val offlineExam = compose.onNodeWithText("Resume exam · Connection required").assertIsNotEnabled()
        val library = compose.onNodeWithText("Offline library").assertIsEnabled()
        assertTrue(library.fetchSemanticsNode().boundsInRoot.top < offlineExam.fetchSemanticsNode().boundsInRoot.top)
        library.performClick()
        compose.runOnIdle { state.value = state.value.copy(local = state.value.local.copy(active = true)) }
        compose.onNodeWithText("Resume offline practice").assertIsEnabled().performClick()
        compose.onNodeWithText("Offline library").assertDoesNotExist()

        compose.runOnIdle { state.value = state.value.copy(offline = false) }
        compose.onNodeWithText("Resume exam").assertIsEnabled().performClick()
        compose.runOnIdle { assertEquals(listOf("offline library", "resume offline", "resume EXAM"), actions) }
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
