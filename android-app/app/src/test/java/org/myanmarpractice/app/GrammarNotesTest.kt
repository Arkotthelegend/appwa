package org.myanmarpractice.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class GrammarNotesTest {
    private fun assetFile(): File {
        val candidates = listOf(
            File("src/main/assets/grammar_notes.json"),
            File("app/src/main/assets/grammar_notes.json"),
        )
        return candidates.firstOrNull { it.exists() }
            ?: error("grammar_notes.json not found from ${File(".").absolutePath}")
    }

    @Test fun bundledGrammarAssetContainsAllStandardAndPastExamTopics() {
        val catalog = assetFile().bufferedReader(Charsets.UTF_8).use(::parseGrammarCatalog)
        val standard = catalog.topics.filter { it.group == GrammarGroup.STANDARD.wire }
        val pastExam = catalog.topics.filter { it.group == GrammarGroup.PAST_EXAM.wire }

        assertEquals(55, standard.size)
        assertEquals(53, standard.count { it.noteBlocks.isNotEmpty() })
        assertEquals(2316, standard.sumOf { it.items.size })

        assertEquals(31, pastExam.size)
        assertEquals(232, pastExam.sumOf { it.items.size })

        val inversion = standard.first { it.id == "inversion_full_verb" }
        assertTrue(inversion.noteBlocks.isNotEmpty())

        catalog.topics.forEach { topic ->
            assertTrue("Blank id", topic.id.isNotBlank())
            assertTrue("Blank title for ${topic.id}", topic.title.isNotBlank())
            assertTrue("Empty items for ${topic.id}", topic.items.isNotEmpty())
            topic.items.forEach { item ->
                assertTrue("Blank question in ${topic.id}", item.q.isNotBlank())
                assertTrue("Blank answer in ${topic.id}", item.a.isNotBlank())
            }
        }
    }

    @Test fun parsesBoldSegmentsSafelyIncludingUnmatchedMarkers() {
        val parsed = parseBoldSegments("Use **V2** for **past** actions")
        assertEquals(
            listOf(
                StyledSegment("Use ", false),
                StyledSegment("V2", true),
                StyledSegment(" for ", false),
                StyledSegment("past", true),
                StyledSegment(" actions", false),
            ),
            parsed,
        )

        val unmatched = parseBoldSegments("Keep **open marker safe")
        assertEquals(listOf(StyledSegment("Keep **open marker safe", false)), unmatched)
    }

    @Test fun splitsPromptHintsAndFiltersTopicsByGroupAndQuery() {
        val segments = splitPromptSegments("As he was driving fast, he met an accident. (Use 'cause')")
        assertEquals(2, segments.size)
        assertFalse(segments[0].emphasized)
        assertTrue(segments[1].emphasized)
        assertEquals("(Use 'cause')", segments[1].text)

        val sample = listOf(
            GrammarTopic(id = "past_simple", group = GrammarGroup.STANDARD.wire, title = "Past Simple", rule = "Past Simple · V2"),
            GrammarTopic(id = "old_din", group = GrammarGroup.PAST_EXAM.wire, title = "Direct Indirect"),
        )
        assertEquals(listOf("past_simple"), filterGrammarTopics(sample, GrammarGroup.STANDARD, "v2").map { it.id })
        assertEquals(listOf("old_din"), filterGrammarTopics(sample, GrammarGroup.PAST_EXAM, "direct").map { it.id })
        assertTrue(filterGrammarTopics(sample, GrammarGroup.STANDARD, "direct").isEmpty())
    }

    @Test fun selectGrammarCatalogKeepsBundledNotesWhenRemoteIsEmpty() {
        val local = GrammarCatalog(
            sourceCommit = "local",
            topics = listOf(GrammarTopic(id = "past_simple", group = "standard", title = "Past Simple")),
        )
        val emptyRemote = GrammarCatalog(version = "2026-12-12T00:00:00.000Z", topics = emptyList())
        val populatedRemote = GrammarCatalog(
            version = "2026-12-12T01:00:00.000Z",
            topics = listOf(GrammarTopic(id = "new_topic", group = "standard", title = "New Topic")),
        )

        assertEquals(local, selectGrammarCatalog(local, null))
        assertEquals(local, selectGrammarCatalog(local, emptyRemote))
        assertEquals(populatedRemote, selectGrammarCatalog(local, populatedRemote))
    }
}
