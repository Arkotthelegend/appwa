package org.myanmarpractice.app

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PackBrowserTest {
    private fun pack(part: Int) = PackCatalogItem("pt.lesson.$part.v2", "math", "Math",
        "lesson", "Chapter 10", 60, part, 43)

    @Test fun subjectQueueSkipsDuplicatesAndActiveWorkAndRestoresExpiredAccess() {
        val chapters = (1..5).map(::pack)
        val whole = pack(1).copy(id = "ps.math.0.v2", topicName = null, topicId = null)
        val free = whole.copy(id = "s.math.0.v2")
        val other = free.copy(subjectId = "other", id = "s.other.0.v2")
        val saved = OfflinePack("me", chapters[0].id, "math", "Math", "Chapter 10", "v", "c", 60, 0, 0,
            authorizationBoot = 1, authorizationElapsed = 100, authorizationDuration = 1000,
            authorizationIssued = 100, authorizationToken = "token")
        val ui = OfflineUi(catalogLoaded = true, catalog = chapters + whole + free + other + chapters,
            packs = listOf(saved, saved.copy(id = chapters[1].id, updateAvailable = true)),
            transfers = listOf(OfflineTransfer("me", chapters[2].id, "job", "queued"),
                OfflineTransfer("me", chapters[3].id, "failed", "retry", status = "FAILED")))
        val queue = ui.subjectQueue("math", 1, 200)
        assertEquals(1, queue.active)
        assertEquals(listOf(chapters[1], chapters[3], chapters[4], free), queue.pending)
        assertTrue(chapters.first() in ui.subjectQueue("math", 1, 1200).pending)
        assertTrue(ui.copy(catalogFailed = true).subjectQueue("math", 1, 200).pending.isEmpty())
    }

    @Test fun allPagesAreSearchableAndCountedOnce() = runBlocking {
        val parts = (1..43).map(::pack).sortedBy { it.id }
        val subject = pack(1).copy(id = "ps.math.0.v2", topicId = null, topicName = null)
        val last = pack(1).copy(id = "t.first.0.v2", topicId = "first", topicName = "Chapter 2", count = 8)
        val pages = mapOf(null to LearningPage(parts.take(20), "a"),
            "a" to LearningPage(parts.drop(20).take(20), "b"),
            "b" to LearningPage(parts.drop(40) + subject + last, null))
        var result = emptyList<PackCatalogItem>()
        val snapshots = mutableListOf<List<PackCatalogItem>>()
        loadPackIndex(null, emptyList(), { pages.getValue(it) }) { rows, next ->
            snapshots.add(rows)
            if (next != null) {
                val partial = OfflineUi(catalog = rows, catalogLoading = true)
                assertTrue(partial.subjectQueue("math", 1, 200).pending.isEmpty())
            }
            result = rows
        }
        assertEquals(listOf(20, 40, 45), snapshots.map { it.size })
        val math = packSubjects(result, "MATH").single()
        assertEquals(43 * 60 + 8, math.questions)
        assertEquals(listOf(subject), math.subjectPacks)
        assertEquals(last, math.chapters.first())
        assertEquals((1..43).toList(), math.chapters.drop(1).map { it.part })
        assertEquals(listOf(last), packSubjects(result, "chapter 2").single().chapters)
        assertTrue(packSubjects(result, "absent").isEmpty())
    }

    @Test fun retryContinuesAfterLastCompletedPageAndRejectsRepeatedCursors() = runBlocking {
        var saved = emptyList<PackCatalogItem>()
        var next: String? = null
        val error = runCatching {
            loadPackIndex(null, saved, { LearningPage(listOf(pack(1)), "a") }) { rows, cursor ->
                saved = rows
                next = cursor
            }
        }.exceptionOrNull()
        assertTrue(error is IllegalStateException)
        assertEquals("a", next)
        loadPackIndex(next, saved, {
            assertEquals("a", it)
            LearningPage(listOf(pack(1), pack(2)), null)
        }) { rows, cursor ->
            saved = rows
            next = cursor
        }
        assertEquals(listOf(pack(1), pack(2)), saved)
        assertEquals(null, next)
    }
}
