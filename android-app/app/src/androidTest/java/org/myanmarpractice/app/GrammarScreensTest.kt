package org.myanmarpractice.app

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.performScrollToIndex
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

    @Test fun freeGrammarShowsTheNoteAndLocksTheExercise() {
        val notes = pagedDetailCatalog.notesOnly()
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                GrammarDetailScreen(notes.topics.first().id, catalogOverride = notes)
            }
        }
        compose.onNodeWithText("Self-check exercises require full Premium.", substring = true).assertExists()
        compose.onNodeWithText("Sentence prompt 1.").assertDoesNotExist()
        compose.onNodeWithText("Active to Passive Voice").assertExists()
    }

    @Test fun notesMenuShowsGrammarCardAndOpensTopics() {
        var opened = false
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                Column {
                    NotesMenu(openGrammar = { opened = true }, openMyanmar = {})
                }
            }
        }
        compose.onNodeWithText("Grammar").performClick()
        assertEquals(true, opened)
    }

    @Test fun myanmarNotesStartAtProfileGradeAndRestoreLocalBrowsing() {
        val selected = mutableStateOf<String?>(null)
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                MyanmarNotesScreen(SchoolGrade.G11, selected.value, { selected.value = it })
            }
        }
        compose.waitUntil(15_000) { compose.onAllNodesWithText("Grade 11").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("Grade 11").assertIsSelected()
        compose.onNodeWithText("Figures of speech").assertDoesNotExist()
        compose.onNodeWithText("Drama").performClick()
        compose.onNodeWithText("မဲဇာတောင်ခြေ").assertExists()
        compose.onNodeWithText("Grade 10").performClick()
        compose.onNodeWithText("Drama").assertDoesNotExist()
        compose.onNodeWithText("Poetry").assertIsSelected()
        compose.onNodeWithText("သီကုံးပန်းသွင်နေ့တိုင်းဆင်").performScrollTo().performClick()
        compose.onNodeWithText("အက္ခရာအသံတို့၏ဖြစ်ကြောင်း။").assertDoesNotExist()
        compose.onNodeWithText("ကရိုဏ်း").performClick()
        compose.onNodeWithText("အက္ခရာအသံတို့၏ဖြစ်ကြောင်း။").assertExists()
        compose.runOnIdle { selected.value = null }
        compose.onNodeWithText("Grade 10").assertIsSelected()
        compose.onNodeWithText("Grade 12").performClick()
        compose.onNodeWithText("Figures of speech").performClick()
        compose.onNodeWithText("ဥပမာအလင်္ကာ").assertExists()
    }

    @Test fun myanmarNotesMenuAndGradeTwelveLabels() {
        val opened = mutableStateOf(false)
        compose.setContent {
            PracticeTheme(AppLanguage.Myanmar) {
                if (opened.value) MyanmarNotesScreen(SchoolGrade.G12, null, {})
                else Column { NotesMenu(openGrammar = {}, openMyanmar = { opened.value = true }) }
            }
        }
        compose.onNodeWithText("မြန်မာစာ").performClick()
        compose.waitUntil(15_000) { compose.onAllNodesWithText("Grade 12").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("Grade 12").assertIsSelected()
        compose.onNodeWithText("ပြဇာတ်").performClick()
        compose.onNodeWithText("ရေသည်").assertExists()
        compose.onNodeWithText("ကတ် ၁၅၇ ခု").assertExists()
    }

    @Test fun crowdedPaginationKeepsNavigationReadableAndCurrentPageVisible() {
        val page = mutableStateOf(95)
        val language = mutableStateOf(AppLanguage.English)
        compose.setContent {
            PracticeTheme(language.value) {
                CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, 1.5f)) {
                    Column(Modifier.width(320.dp)) {
                        GrammarPaginationBar(page.value, 120, 16.dp) { page.value = it }
                    }
                }
            }
        }
        fun checkLabel(label: String) {
            val results = mutableListOf<TextLayoutResult>()
            compose.onNodeWithText(label, useUnmergedTree = true).assertIsDisplayed()
                .performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(results) }
            val layout = results.single()
            assertEquals(1, layout.lineCount)
            assertEquals(label.length, layout.getLineEnd(0, visibleEnd = true))
            // The paragraph can span the parent constraints. Check the painted line instead.
            org.junit.Assert.assertTrue(label, layout.getLineRight(0) - layout.getLineLeft(0) <= layout.size.width + 1f)
        }
        checkLabel("Prev")
        checkLabel("Next")
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("97").assertIsDisplayed()
        compose.runOnIdle { language.value = AppLanguage.Myanmar }
        checkLabel("ယခင်")
        checkLabel("နောက်")
        compose.onNodeWithText("ယခင်").performClick()
        compose.runOnIdle { assertEquals(95, page.value) }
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
        val sentences = compose.onNode(hasScrollToIndexAction())
        sentences.performScrollToIndex(5)
        compose.onNodeWithText("Sentence answer 5.").assertExists()
        sentences.performScrollToIndex(0)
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

    @Test fun subjectNotesSupportGradeSwitchingKaTeXFormulasEconomicsAndDialogues() {
        val opened = mutableListOf<NoteSubject>()
        val selected = mutableStateOf<String?>(null)
        val stage = mutableStateOf("menu")
        lateinit var root: android.view.View
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                root = androidx.compose.ui.platform.LocalView.current.rootView
                when (stage.value) {
                    "menu" -> Column {
                        NotesMenu(openGrammar = {}, openMyanmar = {}, openSubject = { opened += it })
                    }
                    "physics" -> SubjectNotesScreen(NoteSubject.Physics, SchoolGrade.G11, selected.value, { selected.value = it })
                    "eco" -> SubjectNotesScreen(NoteSubject.Economics, SchoolGrade.G10, null, {})
                    else -> SubjectNotesScreen(NoteSubject.English, SchoolGrade.G12, "G12/en/dialogues/1", {})
                }
            }
        }
        compose.onNodeWithText("Physics").performClick()
        compose.onNodeWithText("Chemistry").performClick()
        compose.onNodeWithText("Economics").performClick()
        compose.onNodeWithText("English Dialogues & Q&A").performClick()
        assertEquals(
            listOf(NoteSubject.Physics, NoteSubject.Chemistry, NoteSubject.Economics, NoteSubject.English),
            opened,
        )

        compose.runOnIdle { stage.value = "physics" }
        compose.waitUntil(15_000) { compose.onAllNodesWithText("Grade 11").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("Grade 11").assertIsSelected()
        compose.onNodeWithText("Grade 10").performClick()
        compose.onNodeWithText("Formulas").performClick()
        compose.onNodeWithText("Chapter 1").performClick()
        compose.waitUntil(15_000) {
            compose.onAllNodesWithText("Tap to view answer").fetchSemanticsNodes().isNotEmpty()
        }
        compose.onAllNodesWithText("Tap to view answer")[0].performClick()
        fun formulaViews(view: android.view.View): List<FormulaView> = when (view) {
            is FormulaView -> listOf(view)
            is android.view.ViewGroup -> (0 until view.childCount).flatMap { formulaViews(view.getChildAt(it)) }
            else -> emptyList()
        }
        val rendered = java.util.concurrent.atomic.AtomicBoolean()
        compose.waitUntil(30_000) {
            compose.runOnUiThread {
                val fv = formulaViews(root).firstOrNull() ?: return@runOnUiThread
                check(fv.settings.blockNetworkLoads)
                fv.evaluateJavascript("!!document.querySelector('.katex') && !document.querySelector('.katex-error')") {
                    if (it == "true") rendered.set(true)
                }
            }
            rendered.get()
        }

        compose.runOnIdle { stage.value = "eco" }
        compose.waitUntil(15_000) { compose.onAllNodesWithText("Grade 12").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("Grade 12").assertIsSelected()
        compose.onNodeWithText("Chapter 1").assertExists()

        compose.runOnIdle { stage.value = "dialogue" }
        compose.waitUntil(15_000) {
            compose.onAllNodesWithText("Unit 1 – Good Manners").fetchSemanticsNodes().isNotEmpty()
        }
        compose.onNodeWithText("Self-check (0)").assertDoesNotExist()
        compose.onAllNodesWithText("The Traveller's Guide", substring = true)[0].assertExists()
    }

    @Test fun sectionSearchOpensLaterCardsAndPreservesFiltersAfterBack() {
        val selected = mutableStateOf<String?>(null)
        val topic = GrammarTopic("chem", "G12/chem/definitions", "Chapter 4",
            items = (1..12).map { GrammarItem("Concept $it", "Definition $it") })
        val catalog = GrammarCatalog(topics = listOf(topic))
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = false) {
                GradedNotes(NoteBook.Chemistry, catalog, SchoolGrade.G12, selected.value,
                    { selected.value = it }, Modifier)
            }
        }
        compose.onNodeWithText("Search this section").performTextInput("concept 9")
        compose.onNodeWithText("Chapter 4").performClick()
        compose.onNodeWithText("Concept 9").assertIsDisplayed().performClick()
        compose.onNodeWithText("Definition 9").assertExists()
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("Concept 11").assertExists()
        compose.onNodeWithText("Prev").performClick()
        compose.onNode(hasScrollToIndexAction()).performScrollToIndex(4)
        compose.onNodeWithText("Definition 9").assertExists()
        compose.runOnIdle { selected.value = null }
        compose.onNodeWithText("concept 9").assertExists()
        compose.onNodeWithText("Grade 12").assertIsSelected()
    }

    @Test fun largeTextReaderKeepsLongMyanmarAnswersReachable() {
        val topic = GrammarTopic("eco", "G12/eco/definitions", "Chapter 1",
            items = listOf(GrammarItem("ဝယ်လိုအား", "အဓိပ္ပာယ်".repeat(60) + "[span_0](start_span)[span_0](end_span)")))
        compose.setContent {
            PracticeTheme(AppLanguage.Myanmar, dark = true) {
                CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, 1.5f)) {
                    NoteDetailScreen(topic.id, GrammarCatalog(topics = listOf(topic)), Modifier.width(320.dp),
                        book = NoteBook.Economics)
                }
            }
        }
        compose.onNode(hasScrollToIndexAction()).performScrollToIndex(1)
        compose.onNodeWithText("ဝယ်လိုအား").performClick()
        compose.onNodeWithText("အဓိပ္ပာယ်".repeat(60)).assertExists()
        compose.onNodeWithText("start_span", substring = true).assertDoesNotExist()
    }

    @Test fun notesMenuKeepsLongTitlesAndOfflineTagsReadableAtNarrowWidth() {
        val language = mutableStateOf(AppLanguage.English)
        compose.setContent {
            PracticeTheme(language.value) {
                val baseDensity = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(baseDensity.density, 1.3f)) {
                    Column(Modifier.width(320.dp).verticalScroll(rememberScrollState())) {
                        NotesMenu(openGrammar = {}, openMyanmar = {}, openSubject = {})
                    }
                }
            }
        }
        val enTitles = listOf(
            "Grammar", "Myanmar", "English Dialogues & Q&A", "Physics", "Chemistry", "Economics",
        )
        compose.onNodeWithText("Offline · Free", useUnmergedTree = true).performScrollTo().assertIsDisplayed()
        fun checkTitle(title: String) {
            val layouts = mutableListOf<TextLayoutResult>()
            compose.onNodeWithText(title, useUnmergedTree = true).performScrollTo().assertIsDisplayed()
                .performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(layouts) }
            val layout = layouts.single()
            // The paragraph may span the parent constraints. Check every painted line and the last character.
            assertEquals(title.length, layout.getLineEnd(layout.lineCount - 1, visibleEnd = true))
            repeat(layout.lineCount) { line ->
                org.junit.Assert.assertFalse(title, layout.isLineEllipsized(line))
                org.junit.Assert.assertTrue("$title line $line at ${layout.size}",
                    layout.getLineLeft(line) >= -1f && layout.getLineRight(line) <= layout.size.width + 1f &&
                        layout.getLineBottom(line) <= layout.size.height + 1f)
            }
        }
        enTitles.forEach(::checkTitle)

        compose.runOnIdle { language.value = AppLanguage.Myanmar }
        val myTitles = listOf(
            "Grammar", "မြန်မာစာ", "အင်္ဂလိပ်စာ ဖတ်စာနှင့် စကားပြော", "ရူပဗေဒ", "ဓာတုဗေဒ", "ဘောဂဗေဒ",
        )
        compose.onNodeWithText("အော့ဖ်လိုင်း · အခမဲ့", useUnmergedTree = true).performScrollTo().assertIsDisplayed()
        myTitles.forEach(::checkTitle)
    }
}
