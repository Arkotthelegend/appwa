package org.myanmarpractice.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class PracticePoolCacheTest {
    private val singleQuestion = PoolQuestion(
        revisionId = "rev-1",
        questionId = "q-1",
        prompt = "What is 2 + 2?",
        type = "SINGLE_CHOICE",
        fillBlank = false,
        explanation = "2 + 2 equals 4.",
        options = listOf(
            OfflineOption("opt-a", "3", false),
            OfflineOption("opt-b", "4", true),
        ),
    )

    private val trueFalseQuestion = PoolQuestion(
        revisionId = "rev-tf",
        questionId = "q-tf",
        prompt = "Water boils at 100C.",
        type = "TRUE_FALSE",
        fillBlank = false,
        explanation = "At sea level.",
        options = listOf(
            OfflineOption("tf-t", "True", true),
            OfflineOption("tf-f", "False", false),
        ),
    )

    private val multiQuestion = PoolQuestion(
        revisionId = "rev-m",
        questionId = "q-m",
        prompt = "Select prime numbers",
        type = "MULTIPLE_CHOICE",
        fillBlank = false,
        explanation = "2 and 3 are prime.",
        options = listOf(
            OfflineOption("m-2", "2", true),
            OfflineOption("m-3", "3", true),
            OfflineOption("m-4", "4", false),
        ),
    )

    private val blankQuestion = PoolQuestion(
        revisionId = "rev-b",
        questionId = "q-b",
        prompt = "The sky is ___.",
        type = "SINGLE_CHOICE",
        fillBlank = true,
        explanation = "Blue sky.",
        options = listOf(
            OfflineOption("b-ok", "Blue Sky", true),
            OfflineOption("b-no", "—", false),
        ),
    )

    @Test fun scopeKeyIsolatesFiltersCleanly() {
        val whole = practiceScopeKey("sub", "top", "CURRENT", "SINGLE_CHOICE", null)
        val section11 = practiceScopeKey("sub", "top", "CURRENT", "SINGLE_CHOICE", "1.1")
        val section12 = practiceScopeKey("sub", "top", "CURRENT", "SINGLE_CHOICE", "1.2")
        val tf = practiceScopeKey("sub", "top", "CURRENT", "TRUE_FALSE", "1.1")
        val past = practiceScopeKey("sub", "top", "PAST", "SINGLE_CHOICE", "1.1")
        val allNamed = practiceScopeKey("sub", "top", "CURRENT", "SINGLE_CHOICE", "ALL")

        assertEquals(whole, practiceScopeKey("sub", "top", "CURRENT", "SINGLE_CHOICE", null))
        assertNotEquals(whole, section11)
        assertNotEquals(whole, allNamed)
        assertNotEquals(section11, section12)
        assertNotEquals(section11, tf)
        assertNotEquals(section11, past)
    }

    @Test fun gradesSingleTrueFalseMultipleAndFillBlankLocally() {
        val singleOk = singleQuestion.grade(listOf("opt-b"), null)
        assertTrue(singleOk.isCorrect)
        assertEquals(listOf("opt-b"), singleOk.correctOptionIds)
        assertEquals("2 + 2 equals 4.", singleOk.explanation)

        val singleWrong = singleQuestion.grade(listOf("opt-a"), null)
        assertFalse(singleWrong.isCorrect)
        assertEquals(listOf("opt-b"), singleWrong.correctOptionIds)

        assertTrue(trueFalseQuestion.grade(listOf("tf-t"), null).isCorrect)
        assertFalse(trueFalseQuestion.grade(listOf("tf-f"), null).isCorrect)

        assertTrue(multiQuestion.grade(listOf("m-3", "m-2"), null).isCorrect)
        assertFalse(multiQuestion.grade(listOf("m-2"), null).isCorrect)
        assertFalse(multiQuestion.grade(listOf("m-2", "m-3", "m-4"), null).isCorrect)

        val blankOk = blankQuestion.grade(emptyList(), "  BLUE   sky! ")
        assertTrue(blankOk.isCorrect)
        assertEquals(listOf("b-ok"), blankOk.selectedOptionIds)
        assertEquals("BLUE   sky!", blankOk.typedText)

        val blankWrong = blankQuestion.grade(emptyList(), "green")
        assertFalse(blankWrong.isCorrect)
        assertEquals(listOf("b-no"), blankWrong.selectedOptionIds)
    }

    @Test fun selectsLeastRecentlyPracticedQuestionsFirstAndRespectsCap() {
        val rows = listOf(
            CachedPracticeQuestion("u", "s", "r1", "q1", 0, "{}", lastPracticedAt = 300L),
            CachedPracticeQuestion("u", "s", "r2", "q2", 1, "{}", lastPracticedAt = 0L),
            CachedPracticeQuestion("u", "s", "r3", "q3", 2, "{}", lastPracticedAt = 100L),
            CachedPracticeQuestion("u", "s", "r4", "q4", 3, "{}", lastPracticedAt = 0L),
        )
        val chosen = selectQuestionsForSession(rows, 3, Random(42))
        assertEquals(3, chosen.size)
        assertEquals(setOf("r2", "r4"), chosen.take(2).map { it.revisionId }.toSet())
        assertEquals("r3", chosen[2].revisionId)
        assertTrue(selectQuestionsForSession(rows, 0).isEmpty())
    }

    @Test fun activePracticeDraftStoreRoundTripsAndBuildsCommitRequest() {
        var raw: String? = null
        val store = ActivePracticeDraftStore(readRaw = { raw }, writeRaw = { raw = it })
        assertNull(store.load())

        val initial = ActiveLocalPractice(
            ownerId = "owner-1",
            sessionId = "sess-1",
            subjectId = "sub-1",
            subjectName = "Physics",
            startedAt = "2026-12-30T10:00:00Z",
            startedAtMs = 1_000_000L,
            items = listOf(
                LocalPracticeItemEntry("i1", "rev-1", "q-1"),
                LocalPracticeItemEntry("i2", "rev-b", "q-b"),
            ),
        )
        assertEquals(0, initial.answeredCount)

        val afterSingle = initial.recordAnswer("i1", singleQuestion.grade(listOf("opt-b"), null), "2026-12-30T10:00:10Z")
        val afterBlank = afterSingle.recordAnswer("i2", blankQuestion.grade(emptyList(), "blue sky"), "2026-12-30T10:00:20Z")
        store.save(afterBlank)

        val loaded = store.load()
        assertNotNull(loaded)
        assertEquals(2, loaded!!.answeredCount)
        assertEquals("rev-b", loaded.revisionIdForItem("i2"))

        val commit = loaded.toCommitRequest("2026-12-30T10:00:30Z")
        assertEquals("sess-1", commit.sessionId)
        assertEquals("sub-1", commit.subjectId)
        assertEquals(listOf("opt-b"), commit.items[0].optionIds)
        assertNull(commit.items[0].text)
        assertNull(commit.items[1].optionIds)
        assertEquals("blue sky", commit.items[1].text)

        store.clear()
        assertNull(store.load())
    }

    @Test fun buildsLocalCompletedSessionSummary() {
        val items = listOf(
            singleQuestion.toLearningItem("i1", 0, false).copy(
                visited = true,
                selectedIds = listOf("opt-b"),
                feedback = Feedback(true, listOf("opt-b"), "ok", null),
            ),
            trueFalseQuestion.toLearningItem("i2", 1, false).copy(
                visited = true,
                selectedIds = listOf("tf-f"),
                feedback = Feedback(false, listOf("tf-t"), "nope", null),
            ),
            multiQuestion.toLearningItem("i3", 2, false),
        )
        val active = LearningSession(
            id = "s-local",
            mode = Mode.PRACTICE,
            subject = Subject("sub", "Physics"),
            createdAt = "2026-12-30T10:00:00Z",
            deadline = null,
            serverNow = "2026-12-30T10:00:00Z",
            status = SessionStatus.ACTIVE,
            items = items,
            result = null,
        )
        val done = buildLocalCompletedSession(
            session = active,
            startedAtMs = 1_000_000L,
            completedAtMs = 1_045_500L,
            completedAtIso = "2026-12-30T10:00:45.500Z",
            retryQuestionCount = 2,
        )
        assertEquals(SessionStatus.COMPLETED, done.status)
        assertEquals(2, done.retryQuestionCount)
        assertEquals(3, done.result!!.total)
        assertEquals(2, done.result!!.answered)
        assertEquals(1, done.result!!.correct)
        assertEquals(1, done.result!!.incorrect)
        assertEquals(1, done.result!!.unanswered)
        assertEquals(1, done.result!!.score)
        assertEquals(45, done.result!!.durationSeconds)
        assertEquals(1.0 / 3.0, done.result!!.accuracy, 0.0001)
    }
}
