package org.myanmarpractice.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PracticeRunTest {
    private val first = LearningItem("item1", 0, Question("revision1", "မေးခွန်း", listOf(Choice("a", "၄ ချောင်း"))),
        visited = false, marked = false, selectedIds = emptyList(), bookmarked = false, feedback = null)
    private val second = first.copy(id = "item2", position = 1,
        revision = Question("revision2", "မေးခွန်း", listOf(Choice("b", "၅ ချောင်း"))))
    private val session = LearningSession("session", Mode.PRACTICE, Subject("subject", "ဘာသာရပ်"),
        "2026-11-10T00:00:00Z", null, "2026-11-10T00:00:00Z", SessionStatus.ACTIVE, listOf(first, second), null)
    private val grade = Feedback(true, listOf("a"), "ရှင်းလင်းချက်", null)

    @Test fun pastChaptersSortNumericallyWithoutChangingAccessOrFillingGaps() {
        val chapters = listOf(1, 10, 11, 3, 9).map {
            Subject("$it", "Past Questions — Chapter $it", locked = true)
        }
        val ordered = chapters.inChapterOrder()
        assertEquals(listOf("1", "3", "9", "10", "11"), ordered.map { it.id })
        assertEquals(chapters.toSet(), ordered.toSet())
    }

    @Test fun resumingAfterPremiumLossDoesNotReadAnEmptySession() {
        val locked = session.copy(items = emptyList(), accessLocked = true)
        val state = PracticeState(screen = Screen.AccessLocked, run = LearningRun(locked))
        assertNull(state.questionKey)
        assertNull(state.copy(screen = Screen.Results).questionKey)
        assertEquals(second.id, state.copy(screen = Screen.Question, run = LearningRun(session, 1)).questionKey)
    }

    @Test fun premiumDaysRoundPartialDaysUpAndRespectUnlimitedPlans() {
        val plan = AccessGrant("Plan", "ALL", null, "2026-12-17T12:00:00Z")
        assertEquals(2, plan.daysLeft("2026-12-15T12:00:00Z"))
        assertEquals(1, plan.daysLeft("2026-12-17T11:59:00Z"))
        assertEquals(0, plan.daysLeft("2026-12-17T12:00:00Z"))
        assertNull(plan.copy(expiresAt = null).daysLeft("2026-12-15T12:00:00Z"))
    }

    @Test fun cannotSelectAChoiceFromAnotherQuestion() {
        assertEquals(emptySet<String>(), first.select("b", emptySet()))
    }

    @Test fun waitsForServerGradeBeforeAdvancing() {
        val run = LearningRun(session, draft = setOf("a"))
        assertEquals(first, run.move(1).item)
        val next = run.copy(session = session.copy(items = listOf(first.copy(feedback = grade), second))).move(1)
        assertEquals(second, next.item)
        assertNull(next.item.feedback)
        assertEquals(emptySet<String>(), next.draft)
    }

    @Test fun multipleChoiceTogglesOnlyOptionsInTheCurrentQuestion() {
        val multi = first.copy(revision = first.revision.copy(
            type = "MULTIPLE_CHOICE", options = listOf(Choice("a", "၂"), Choice("b", "၄")),
        ))
        val selected = multi.select("b", multi.select("a", emptySet()))
        assertEquals(setOf("a", "b"), selected)
        assertEquals(setOf("b"), multi.select("a", selected))
        assertEquals(selected, multi.select("foreign", selected))
        assertEquals(selected, multi.copy(feedback = grade).select("a", selected))
    }

    @Test fun examPaletteShowsAllFiveStatesAndAllowsUnansweredNavigation() {
        val answered = first.copy(visited = true, selectedIds = listOf("a"))
        assertEquals(PaletteStatus.UNVISITED, first.paletteStatus)
        assertEquals(PaletteStatus.UNANSWERED, first.copy(visited = true).paletteStatus)
        assertEquals(PaletteStatus.ANSWERED, answered.paletteStatus)
        assertEquals(PaletteStatus.MARKED, first.copy(visited = true, marked = true).paletteStatus)
        assertEquals(PaletteStatus.ANSWERED_MARKED, answered.copy(marked = true).paletteStatus)
        assertEquals(second, LearningRun(session.copy(mode = Mode.EXAM)).move(1).item)
    }

    @Test fun countdownUsesMonotonicTimeAndCanBeReanchoredAfterRestoration() {
        val exam = session.copy(mode = Mode.EXAM, deadline = "2026-11-10T00:01:00Z")
        val firstAnchor = ExamCountdown.from(exam, 10_000L)!!
        assertEquals(60L, firstAnchor.secondsAt(10_000L))
        assertEquals(21L, firstAnchor.secondsAt(49_500L))
        assertEquals(0L, firstAnchor.secondsAt(70_000L))
        val restored = ExamCountdown.from(exam.copy(serverNow = "2026-11-10T00:00:50Z"), 200L)!!
        assertEquals(10L, restored.secondsAt(200L))
        assertEquals(0L, restored.secondsAt(10_201L))
        assertNull(ExamCountdown.from(exam.copy(status = SessionStatus.EXPIRED), 200L))
    }

    @Test fun restoredSessionUsesSavedQuestionOrFirstUnansweredItem() {
        val saved = session.copy(items = listOf(first.copy(feedback = grade, visited = true), second))
        assertEquals(0, saved.resumeIndex(first.id))
        assertEquals(1, saved.resumeIndex(null))
        assertEquals(1, saved.copy(mode = Mode.EXAM).resumeIndex("old-item"))
    }
}
