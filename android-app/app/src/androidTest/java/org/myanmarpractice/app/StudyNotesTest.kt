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
                    {}, {}, {}, Modifier.testTag("profile"))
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
}
