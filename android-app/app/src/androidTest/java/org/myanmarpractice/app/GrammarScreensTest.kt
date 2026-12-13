package org.myanmarpractice.app

import androidx.compose.foundation.layout.Column
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

class GrammarScreensTest {
    @get:Rule val compose = createComposeRule()

    private val pagedTopicsCatalog = GrammarCatalog(
        sourceCommit = "test",
        topics = (1..10).map { i ->
            GrammarTopic(
                id = "topic_$i",
                group = GrammarGroup.STANDARD.wire,
                title = "Grammar Topic $i",
                rule = "Rule $i",
                noteBlocks = listOf(GrammarNoteBlock("heading", "Note $i")),
                items = listOf(GrammarItem("Prompt $i", "Answer $i")),
            )
        } + listOf(
            GrammarTopic(
                id = "old_din",
                group = GrammarGroup.PAST_EXAM.wire,
                title = "Direct Indirect",
                items = listOf(GrammarItem("He said, \"I am ready.\"", "He said that he was ready.")),
            ),
        ),
    )

    private val pagedDetailCatalog = GrammarCatalog(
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
                items = (1..7).map { i ->
                    GrammarItem("Sentence prompt $i.", "Sentence answer $i.")
                },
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

    @Test fun grammarTopicsPaginatesFiltersAndResetsPageOnSearch() {
        var openedTopic: String? = null
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                GrammarTopicsScreen(
                    onOpenTopic = { openedTopic = it },
                    catalogOverride = pagedTopicsCatalog,
                )
            }
        }

        compose.onNodeWithText("Grammar Topic 1").assertExists()
        compose.onNodeWithText("Grammar Topic 9").assertDoesNotExist()
        compose.onNodeWithText("Prev").assertIsNotEnabled()
        compose.onNodeWithText("Next").assertIsEnabled().performClick()

        compose.onNodeWithText("Grammar Topic 9").assertExists()
        compose.onNodeWithText("Grammar Topic 1").assertDoesNotExist()
        compose.onNodeWithText("Next").assertIsNotEnabled()

        compose.onNodeWithText("Past Exam (1)").performClick()
        compose.onNodeWithText("Direct Indirect").assertExists()
        compose.onNodeWithText("Grammar Topic 9").assertDoesNotExist()

        compose.onNodeWithText("Grammar Topics (10)").performClick()
        compose.onNodeWithText("Search grammar topics").performTextInput("Topic 10")
        compose.onNodeWithText("Grammar Topic 10").performClick()
        assertEquals("topic_10", openedTopic)
    }

    @Test fun grammarDetailSeparatesNoteAndSelfCheckTabsWithPagination() {
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                GrammarDetailScreen(
                    topicId = "active_passive_voice",
                    catalogOverride = pagedDetailCatalog,
                )
            }
        }

        // Starts on Note tab and shows the CTA button to jump to Self-check
        compose.onNodeWithText("Active to Passive Voice").assertExists()
        compose.onNodeWithText("Sentence prompt 1.").assertDoesNotExist()
        compose.onNodeWithText("Start self-check (7)").performClick()

        // Self-check page 1 shows items 1..5 with answers hidden
        compose.onNodeWithText("Sentence prompt 1.").assertExists()
        compose.onNodeWithText("Sentence prompt 6.").assertDoesNotExist()
        compose.onNodeWithText("Sentence answer 1.").assertDoesNotExist()

        // Tap item 1 to reveal and tap again to hide
        compose.onNodeWithText("Sentence prompt 1.").performClick()
        compose.onNodeWithText("Sentence answer 1.").assertExists()
        compose.onNodeWithText("Sentence answer 1.").performClick()
        compose.onNodeWithText("Sentence answer 1.").assertDoesNotExist()

        // Show page / Hide page affects current page only
        compose.onNodeWithText("Show page").performClick()
        compose.onNodeWithText("Sentence answer 1.").assertExists()
        compose.onNodeWithText("Sentence answer 5.").assertExists()
        compose.onNodeWithText("Hide page").performClick()
        compose.onNodeWithText("Sentence answer 1.").assertDoesNotExist()

        // Next page shows items 6..7
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("Sentence prompt 6.").assertExists()
        compose.onNodeWithText("Sentence prompt 7.").assertExists()
        compose.onNodeWithText("Sentence prompt 1.").assertDoesNotExist()
        compose.onNodeWithText("Prev").performClick()
        compose.onNodeWithText("Sentence prompt 1.").assertExists()
    }
}
