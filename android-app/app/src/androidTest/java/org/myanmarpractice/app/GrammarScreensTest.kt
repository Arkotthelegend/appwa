package org.myanmarpractice.app

import androidx.compose.foundation.layout.Column
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

class GrammarScreensTest {
    @get:Rule val compose = createComposeRule()

    private val sampleCatalog = GrammarCatalog(
        sourceCommit = "test",
        topics = listOf(
            GrammarTopic(
                id = "active_passive_voice",
                group = GrammarGroup.STANDARD.wire,
                title = "Active Voice To Passive Voice",
                rule = "Active → Passive",
                noteBlocks = listOf(
                    GrammarNoteBlock("heading", "Active to Passive Voice"),
                    GrammarNoteBlock("paragraph", "**Structure:** Object + Be + V3"),
                ),
                items = listOf(
                    GrammarItem("The boy plays football.", "Football is played by the boy."),
                    GrammarItem("She wrote a letter.", "A letter was written by her."),
                ),
            ),
            GrammarTopic(
                id = "old_din",
                group = GrammarGroup.PAST_EXAM.wire,
                title = "Direct Indirect",
                items = listOf(
                    GrammarItem("He said, \"I am ready.\"", "He said that he was ready."),
                ),
            ),
        ),
    )

    @Test fun notesMenuShowsGrammarCardAndOpensTopics() {
        var opened = false
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                Column {
                    NotesMenu(openGrammar = { opened = true })
                }
            }
        }
        compose.onNodeWithText("Grammar").performClick()
        assertEquals(true, opened)
    }

    @Test fun grammarTopicsFiltersBetweenStandardPastExamAndSearch() {
        var openedTopic: String? = null
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                GrammarTopicsScreen(
                    onOpenTopic = { openedTopic = it },
                    catalogOverride = sampleCatalog,
                )
            }
        }

        compose.onNodeWithText("Active Voice To Passive Voice").assertExists()
        compose.onNodeWithText("Direct Indirect").assertDoesNotExist()

        compose.onNodeWithText("Past Exam (1)").performClick()
        compose.onNodeWithText("Direct Indirect").assertExists()
        compose.onNodeWithText("Active Voice To Passive Voice").assertDoesNotExist()

        compose.onNodeWithText("Grammar Topics (1)").performClick()
        compose.onNodeWithText("Search grammar topics").performTextInput("Passive")
        compose.onNodeWithText("Active Voice To Passive Voice").performClick()
        assertEquals("active_passive_voice", openedTopic)
    }

    @Test fun grammarDetailHidesAnswersUntilTappedAndSupportsShowAllHideAll() {
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                GrammarDetailScreen(
                    topicId = "active_passive_voice",
                    catalogOverride = sampleCatalog,
                )
            }
        }

        compose.onNodeWithText("Active to Passive Voice").assertExists()
        compose.onNodeWithText("The boy plays football.").assertExists()
        compose.onNodeWithText("Football is played by the boy.").assertDoesNotExist()

        compose.onNodeWithText("The boy plays football.").performClick()
        compose.onNodeWithText("Football is played by the boy.").assertExists()
        compose.onNodeWithText("A letter was written by her.").assertDoesNotExist()

        compose.onNodeWithText("Football is played by the boy.").performClick()
        compose.onNodeWithText("Football is played by the boy.").assertDoesNotExist()

        compose.onNodeWithText("Show all").performClick()
        compose.onNodeWithText("Football is played by the boy.").assertExists()
        compose.onNodeWithText("A letter was written by her.").assertExists()

        compose.onNodeWithText("Hide all").performClick()
        compose.onNodeWithText("Football is played by the boy.").assertDoesNotExist()
        compose.onNodeWithText("A letter was written by her.").assertDoesNotExist()
    }
}
