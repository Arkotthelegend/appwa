package org.myanmarpractice.app

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.yield
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class ExamWritesTest {
    @Test fun finishWaitsForLatestChoiceAndDifferentQuestionsSaveIndependently() = runBlocking {
        val release = CompletableDeferred<Unit>()
        val first = CompletableDeferred<Unit>()
        val other = CompletableDeferred<Unit>()
        val saved = mutableListOf<ExpectedAnswer>()
        val writes = ExamWrites(this, { _, answer ->
            if (answer.optionIds == listOf("a")) {
                first.complete(Unit)
                release.await()
            }
            if (answer.itemId == "two") other.complete(Unit)
            saved += answer
        }, { _, _, error -> throw error })
        writes.select("exam", "one", listOf("a"))
        first.await()
        writes.select("exam", "one", listOf("b"))
        writes.select("exam", "one", listOf("c"))
        writes.select("exam", "two", listOf("d"))
        other.await()
        val submit = async { writes.flush("exam") }
        yield()
        assertFalse(submit.isCompleted)
        assertEquals(listOf("c"), writes.choices("exam", "one"))
        release.complete(Unit)
        val final = submit.await()
        assertEquals(listOf("d", "a", "c"), saved.map { it.optionIds.single() })
        assertEquals(listOf("c", "d"), final.expectedAnswers!!.map { it.optionIds.single() })
    }

    @Test fun failedSaveBlocksFinishAndRetryIncludesExplicitClear() = runBlocking {
        var online = false
        var failures = 0
        val writes = ExamWrites(this, { _, _ -> if (!online) throw IOException() }, { _, _, _ -> failures++ })
        writes.select("exam", "one", emptyList())
        assertTrue(runCatching { writes.flush("exam") }.exceptionOrNull() is IOException)
        assertEquals(1, failures)
        online = true
        assertEquals(listOf(ExpectedAnswer("one", emptyList())), writes.flush("exam").expectedAnswers)
    }

    @Test fun reconcileOnlyResendsMismatchesIgnoringOptionOrder() = runBlocking {
        val saves = mutableListOf<String>()
        val writes = ExamWrites(this, { _, answer -> saves += answer.itemId }, { _, _, error -> throw error })
        writes.select("exam", "one", listOf("b", "a"))
        writes.select("exam", "two", listOf("c"))
        writes.flush("exam")
        saves.clear()
        writes.compare("exam", mapOf("one" to listOf("a", "b"), "two" to listOf("d")))
        writes.flush("exam")
        assertEquals(listOf("two"), saves)
        writes.clear()
        assertNull(writes.choices("exam", "one"))
        assertTrue(writes.flush("new").expectedAnswers!!.isEmpty())
    }

    @Test fun switchingSessionCancelsOldWrites() = runBlocking {
        val blocked = CompletableDeferred<Unit>()
        val saved = mutableListOf<String>()
        val writes = ExamWrites(this, { session, _ ->
            if (session == "old") blocked.await()
            saved += session
        }, { _, _, error -> throw error })
        writes.select("old", "one", listOf("a"))
        yield()
        writes.select("new", "one", listOf("b"))
        blocked.complete(Unit)
        writes.flush("new")
        assertEquals(listOf("new"), saved)
        assertNull(writes.choices("old", "one"))
    }
}
