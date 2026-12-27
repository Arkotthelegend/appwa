package org.myanmarpractice.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CurriculumAndDailyExamTest {
    @Test fun yangonClockUsesTwelveHoursAcrossDayBoundariesAndLanguages() {
        val midnight = "2026-12-21T17:30:00Z"
        assertEquals("22 Dec 2026, 12:00 AM", formatYangonDateTime(midnight, java.util.Locale.US))
        assertEquals("11:59 PM", formatYangonTime("2026-12-21T17:29:00Z"))
        assertEquals("12:00 PM", formatYangonTime("2026-12-22T05:30:00Z"))
        assertEquals("6:05 PM", formatYangonTime("2026-12-22T18:05:00+06:30"))
        assertTrue(formatYangonDateTime(midnight, java.util.Locale.forLanguageTag("my")).endsWith("12:00 AM"))
    }


    @Test
    fun accountCurriculumParsingReflectsConfiguredAndUnconfiguredStates() {
        val unconfigured = Account(id = "u1", displayName = "Aung")
        assertFalse(unconfigured.hasCurriculum)
        assertNull(unconfigured.parsedGrade)
        assertNull(unconfigured.parsedCombination)

        val configured = Account(
            id = "u2",
            displayName = "Su",
            schoolGrade = "G11",
            subjectCombination = "BIO",
        )
        assertTrue(configured.hasCurriculum)
        assertEquals(SchoolGrade.G11, configured.parsedGrade)
        assertEquals(SubjectCombination.BIO, configured.parsedCombination)
    }

    @Test
    fun offlinePackFilteringRespectsGradeAndCombination() {
        val commonG11 = OfflinePack(
            ownerId = "u1", id = "s.math.0", subjectId = "math", subjectName = "Mathematics",
            topicName = null, version = "v1", cursor = "c1", count = 10, bytes = 1000, downloadedAt = 1L,
            schoolGrade = "G11", applicability = "COMMON",
        )
        val bioG11 = commonG11.copy(id = "s.bio.0", subjectId = "bio", subjectName = "Biology", applicability = "BIO")
        val ecoG11 = commonG11.copy(id = "s.eco.0", subjectId = "eco", subjectName = "Economics", applicability = "ECO")
        val bioG10 = bioG11.copy(id = "s.bio10.0", schoolGrade = "G10")
        val unmapped = commonG11.copy(id = "s.unmapped.0", schoolGrade = null, applicability = null)

        assertTrue(commonG11.matchesCurriculum("G11", "BIO"))
        assertTrue(commonG11.matchesCurriculum("G11", "ECO"))
        assertTrue(bioG11.matchesCurriculum("G11", "BIO"))
        assertFalse(bioG11.matchesCurriculum("G11", "ECO"))
        assertTrue(ecoG11.matchesCurriculum("G11", "ECO"))
        assertFalse(ecoG11.matchesCurriculum("G11", "BIO"))
        assertFalse(bioG10.matchesCurriculum("G11", "BIO"))
        assertFalse(unmapped.matchesCurriculum("G11", "BIO"))
    }

    @Test
    fun dailyExamSessionSupportsNullSubjectAndRankedFlags() {
        val dailySession = LearningSession(
            id = "sess-1",
            mode = Mode.EXAM,
            subject = null,
            createdAt = "2026-12-08T11:30:00Z",
            deadline = "2026-12-08T11:31:00Z",
            serverNow = "2026-12-08T11:30:05Z",
            status = SessionStatus.ACTIVE,
            items = emptyList(),
            result = null,
            dailyExamPaperId = "paper-1",
            dailyExamOccurrenceId = "occ-1",
        )
        assertTrue(dailySession.isDailyExam)
        assertTrue(dailySession.isRanked)
        val countdown = ExamCountdown.from(dailySession, 1000L)!!
        assertEquals(55L, countdown.secondsAt(1000L))
        assertEquals(0L, countdown.secondsAt(56_000L))
    }

    @Test
    fun dailyExamDraftStorePersistsSelectionsMarksOverlayAndBatchSubmission() {
        var persisted: String? = null
        val store = DailyExamDraftStore(readRaw = { persisted }, writeRaw = { persisted = it })
        val items = listOf(
            LearningItem("item-1", 0, Question("r1", "Q1", listOf(Choice("a", "A"), Choice("b", "B"))), false, false, emptyList(), false, null),
            LearningItem("item-2", 1, Question("r2", "Q2", listOf(Choice("c", "C"), Choice("d", "D"))), false, false, emptyList(), false, null),
        )
        val session = LearningSession(
            id = "daily-1",
            mode = Mode.EXAM,
            subject = null,
            createdAt = "2026-12-27T11:30:00Z",
            deadline = "2026-12-27T11:31:00Z",
            serverNow = "2026-12-27T11:30:00Z",
            status = SessionStatus.ACTIVE,
            items = items,
            result = null,
            dailyExamPaperId = "paper-1",
            dailyExamOccurrenceId = "occ-1",
        )

        store.select("daily-1", "item-1", listOf("a"))
        store.select("daily-1", "item-1", emptyList()) // clear choice
        store.select("daily-1", "item-2", listOf("d"))
        store.setMarked("daily-1", "item-1", true)

        // Simulate process restart with a fresh store reading persisted JSON
        val restored = DailyExamDraftStore(readRaw = { persisted }, writeRaw = { persisted = it })
        val overlaid = restored.overlay(session)
        assertTrue(overlaid.items[0].visited)
        assertTrue(overlaid.items[0].marked)
        assertEquals(emptyList<String>(), overlaid.items[0].selectedIds)
        assertEquals(listOf("d"), overlaid.items[1].selectedIds)

        val submission = restored.submissionFor(session)
        assertNull(submission.expectedAnswers)
        assertEquals(
            listOf(ExpectedAnswer("item-1", emptyList()), ExpectedAnswer("item-2", listOf("d"))),
            submission.answers,
        )

        restored.clear("daily-1")
        assertNull(persisted)
    }
}
