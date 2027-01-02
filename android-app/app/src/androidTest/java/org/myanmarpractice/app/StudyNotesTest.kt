package org.myanmarpractice.app

import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import java.io.File

class StudyNotesTest {
    @get:Rule val compose = createComposeRule()

    @Test fun profileTracksTheme() {
        val dark = mutableStateOf(false)
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = dark.value) {
                LearnerProfileCard(PracticeState(account = Account("learner", "May Thida"),
                    access = AccountAccess("PREMIUM", "2027-12-16T00:00:00Z", true, emptyList()),
                    summary = LearningSummary(120, 96, 24, 90, null, 0.8, 14, 6, 10, 3)),
                    {}, {}, {}, modifier = Modifier.testTag("profile"))
            }
        }
        fun brightness(): Float {
            compose.onNodeWithText("Premium member").assertIsDisplayed()
            val pixels = compose.onNodeWithTag("profile").captureToImage().toPixelMap()
            return pixels[pixels.width * 9 / 10, pixels.height / 4].luminance()
        }
        assertTrue(brightness() > .75f)
        compose.runOnIdle { dark.value = true }
        assertTrue(brightness() < .15f)
    }

    @Test fun notesPersistThroughInterruptedSync() = runBlocking {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val dir = File(context.cacheDir, "test-notes-" + System.nanoTime())
        val version = NoteVersion("a".repeat(64), 1)
        val photo = NotePicture("Diagram", "data:image/webp;base64,UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoEAAQAAUAmJaACdLoB+AADsAD+8ut//NgVzXPv9//S4P0uD9Lg/9KQAAA=")
        val topic = GrammarTopic("lesson", "G10/poetry", "Poem", pictures = listOf(photo),
            items = listOf(GrammarItem("word", "meaning")))
        val base = GrammarCatalog(topics = listOf(topic.copy(title = "Old")))
        val cache = NotesCache(dir)
        val first = cache.refresh(listOf(version)) { NoteUpdate(1, topic.id, topic) }
        assertEquals(first, cache.refresh(listOf(version)) { error("Unchanged") })
        assertTrue(runCatching { cache.refresh(listOf(version.copy(version = 2))) { error("Offline") } }.isFailure)
        val offline = NotesCache(dir)
        val edits = offline.load()
        val saved = mergeNotes(base, edits, true).topics.single()
        assertEquals("Poem", saved.title)
        assertEquals(4, offline.pictures(saved.pictures.single().data).single()?.width)
        assertTrue(mergeNotes(GrammarCatalog(), edits, false).topics.isEmpty())
        val hidden = offline.refresh(listOf(version.copy(version = 2))) { NoteUpdate(2, topic.id, null) }
        assertTrue(mergeNotes(base, hidden, true).topics.isEmpty())
        assertEquals(hidden, NotesCache(dir).load())
    }

    @Test fun englishNotesRenderCustomBuiltinSectionChipsAndTopics() {
        val poemTopic = GrammarTopic(
            id = "en-poem-1",
            group = "G12/en/poems",
            title = "Daffodils",
            noteBlocks = listOf(GrammarNoteBlock("paragraph", "I wandered lonely as a cloud.")),
        )
        val update = NoteUpdate(version = 1, topicId = poemTopic.id, topic = poemTopic)
        val builtinSections = mapOf(
            "en" to listOf(CustomNoteSection(key = "poems", labelEn = "Poems", labelMy = "ကဗျာများ")),
        )
        compose.setContent {
            PracticeTheme(
                AppLanguage.English,
                notes = listOf(update),
                builtinNoteSections = builtinSections,
            ) {
                GradedNotes(
                    book = NoteBook.English,
                    catalog = GrammarCatalog(topics = listOf(
                        GrammarTopic(
                            id = "en-dlg-1",
                            group = "G12/en/dialogues",
                            title = "At the station",
                            noteBlocks = listOf(GrammarNoteBlock("paragraph", "A: Hello")),
                        ),
                    )),
                    profileGrade = SchoolGrade.G12,
                    topicId = null,
                    openTopic = {},
                    modifier = Modifier,
                )
            }
        }
        compose.onNodeWithText("Poems").assertIsDisplayed().performClick()
        compose.onNodeWithText("Daffodils").assertIsDisplayed()
    }

    @Test fun noteDetailRendersInlineImageAndKatexFormulaBetweenParagraphs() {
        val formula = "\$i^2=-1\$; if \$x^2=-n\$ then \$x=\\pm\\sqrt{n}\\,i\$"
        val topic = GrammarTopic(
            id = "math-ch1",
            group = "G12/math/summary",
            title = "Chapter 1",
            pictures = listOf(NotePicture(caption = "Diagram caption", data = "00000000-0000-0000-0000-000000000000-1.json")),
            noteBlocks = listOf(
                GrammarNoteBlock("paragraph", "Top paragraph"),
                GrammarNoteBlock("paragraph", "[image:1]"),
                GrammarNoteBlock("paragraph", formula),
                GrammarNoteBlock("paragraph", "Bottom paragraph"),
            ),
        )
        val customMath = CustomNoteSubject(
            key = "math",
            titleEn = "Math",
            titleMy = "သင်္ချာ",
            sections = listOf(CustomNoteSection(key = "summary", labelEn = "Summary", labelMy = "အကျဉ်းချုပ်")),
        )
        compose.setContent {
            PracticeTheme(AppLanguage.English, customNoteSubjects = listOf(customMath)) {
                NoteDetailScreen(
                    topicId = topic.id,
                    catalog = GrammarCatalog(topics = listOf(topic)),
                    modifier = Modifier,
                    customSubject = customMath,
                )
            }
        }
        val topBounds = compose.onNodeWithText("Top paragraph").assertIsDisplayed().getUnclippedBoundsInRoot()
        val captionBounds = compose.onNodeWithText("Diagram caption").assertIsDisplayed().getUnclippedBoundsInRoot()
        compose.onNodeWithContentDescription(formula).assertExists()
        val bottomBounds = compose.onNodeWithText("Bottom paragraph").assertIsDisplayed().getUnclippedBoundsInRoot()
        assertTrue("Expected inline image below top paragraph", topBounds.bottom <= captionBounds.top)
        assertTrue("Expected inline image above bottom paragraph", captionBounds.bottom <= bottomBounds.top)
    }
}
