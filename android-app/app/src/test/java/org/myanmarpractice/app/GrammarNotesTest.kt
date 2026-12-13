package org.myanmarpractice.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class GrammarNotesTest {
    @Test fun myanmarNotesSeparateGradesAndPreserveBothVersionsOfMeza() {
        val file = File(assetFile().parentFile, "myanmar_notes.json")
        val topics = file.bufferedReader().use(::parseGrammarCatalog).topics
        assertEquals(58, topics.size)
        assertEquals(topics.size, topics.distinctBy { it.id }.size)
        assertEquals(mapOf(
            "G10/poetry" to 111, "G10/prose" to 72,
            "G11/poetry" to 102, "G11/prose" to 98, "G11/play" to 49,
            "G12/poetry" to 149, "G12/prose" to 156, "G12/play" to 157, "G12/figures" to 157,
        ), topics.groupBy { it.group }.mapValues { (_, lessons) -> lessons.sumOf { it.items.size } })
        assertEquals(5, topics.count { it.group == "G12/figures" })
        assertEquals(listOf(29, 49), topics.filter { it.title == "မဲဇာတောင်ခြေ" }.map { it.items.size })
        for (topic in topics) {
            assertTrue(topic.items.all { it.q.isNotBlank() && it.a.isNotBlank() })
            assertEquals(topic.items.distinct().size, topic.items.size)
        }
    }

    @Test fun subjectNotesCoverAllGradesSubjectsReconciledG11ChemAndLatexFormulas() {
        val file = File(assetFile().parentFile, "subject_notes.json")
        val topics = file.bufferedReader(Charsets.UTF_8).use(::parseGrammarCatalog).topics
        assertEquals(140, topics.size)
        assertEquals(topics.size, topics.distinctBy { it.id }.size)
        assertEquals(
            mapOf(
                "G10/phy/definitions" to 62, "G10/phy/formulas" to 78,
                "G11/phy/definitions" to 61, "G11/phy/formulas" to 118,
                "G12/phy/definitions" to 204, "G12/phy/formulas" to 89,
                "G10/chem/definitions" to 47, "G11/chem/definitions" to 60, "G12/chem/definitions" to 124,
                "G12/eco/definitions" to 116,
                "G10/en/dialogues" to 0, "G11/en/dialogues" to 0, "G12/en/dialogues" to 0,
                "G12/en/qa" to 154,
            ),
            topics.groupBy { it.group }.mapValues { (_, list) -> list.sumOf { it.items.size } },
        )
        assertEquals(6, topics.count { it.group == "G10/en/dialogues" })
        assertEquals(7, topics.count { it.group == "G11/en/dialogues" })
        assertEquals(8, topics.count { it.group == "G12/en/dialogues" })
        assertEquals(16, topics.count { it.group == "G12/en/qa" })

        val g11ChemCh1 = topics.first { it.id == "G11/chem/definitions/ch1" }
        assertEquals("Atmospheric Pressure", g11ChemCh1.items.first().q)
        assertEquals(6, g11ChemCh1.items.size)

        for (topic in topics) {
            assertTrue(topic.title.isNotBlank())
            assertTrue(topic.items.isNotEmpty() || topic.noteBlocks.isNotEmpty())
            assertTrue(topic.items.all { it.q.isNotBlank() && it.a.isNotBlank() })
            assertEquals(topic.items.distinct().size, topic.items.size)
            assertTrue(topic.noteBlocks.all { it.type.isNotBlank() && it.text.isNotBlank() })
            if (topic.group.endsWith("/formulas")) {
                assertTrue("Expected formula delimiters in ${topic.id}", topic.items.all { hasFormula(it.a) })
            }
        }
    }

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

    @Test fun paginatesListsAndBuildsCompactPageNumberWindows() {
        val empty = paginateList(emptyList<Int>(), requestedPage = 3, pageSize = 5)
        assertEquals(0, empty.page)
        assertEquals(1, empty.totalPages)
        assertTrue(empty.items.isEmpty())

        val items = (1..12).toList()
        val p0 = paginateList(items, requestedPage = -1, pageSize = 5)
        assertEquals(0, p0.page)
        assertEquals(3, p0.totalPages)
        assertEquals(0, p0.startIndex)
        assertEquals(5, p0.endIndexExclusive)
        assertEquals(listOf(1, 2, 3, 4, 5), p0.items)

        val p2 = paginateList(items, requestedPage = 99, pageSize = 5)
        assertEquals(2, p2.page)
        assertEquals(10, p2.startIndex)
        assertEquals(12, p2.endIndexExclusive)
        assertEquals(listOf(11, 12), p2.items)

        assertEquals(listOf(0, 1, 2, 3), visiblePageNumbers(currentPage = 1, totalPages = 4))
        assertEquals(listOf(0, 1, 2, null, 6), visiblePageNumbers(currentPage = 0, totalPages = 7))
        assertEquals(listOf(0, null, 2, 3, 4, null, 6), visiblePageNumbers(currentPage = 3, totalPages = 7))
        assertEquals(listOf(0, null, 4, 5, 6), visiblePageNumbers(currentPage = 6, totalPages = 7))
    }
}
