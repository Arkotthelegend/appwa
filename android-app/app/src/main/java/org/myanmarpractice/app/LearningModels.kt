package org.myanmarpractice.app

import androidx.annotation.StringRes
import java.time.Instant

enum class Mode { PRACTICE, EXAM }
enum class SessionStatus { ACTIVE, COMPLETED, EXPIRED }
data class PracticeOption(val type: String, val subsections: List<String>)

data class Setup(
    val mode: Mode,
    val subject: Subject? = null,
    val topicIds: Set<String> = emptySet(),
    val count: Int = 10,
    val minutes: Int = 10,
    val available: Int? = null,
    val past: Boolean = false,
    val quizType: String? = null,
    val subsection: String? = null,
) {
    val bank: String? get() = when {
        mode == Mode.EXAM -> null
        past -> "PAST"
        else -> "CURRENT"
    }

    val sessionCount: Int get() = minOf(if (mode == Mode.EXAM) count else 50, available ?: 0).coerceAtLeast(0)

    fun skipType(topic: Subject?) = mode == Mode.PRACTICE &&
        (subject?.curriculumSubject == "MATHEMATICS" ||
            (subject?.curriculumSubject == null && subject?.name?.substringAfterLast(' ') in setOf("Mathematics", "သင်္ချာ"))) &&
        topic?.practiceOptions?.singleOrNull()?.type == "SINGLE_CHOICE"

    fun chapter(id: String? = null) = copy(topicIds = setOfNotNull(id), quizType = null,
        subsection = null, available = null)
}

data class LearningInput(
    val subjectId: String,
    val requestId: String,
    val questionCount: Int,
    val topicIds: List<String>,
    val durationMinutes: Int? = null,
    val questionId: String? = null,
    val retrySessionId: String? = null,
    val bank: String? = null, val quizType: String? = null, val subsection: String? = null,
)

data class Availability(val count: Int, val remaining: Int? = null, val resetsAt: String? = null)
data class ActiveLearning(val session: LearningSession?)
data class BookmarkChange(val questionId: String, val bookmarked: Boolean)
data class BookmarkInput(val questionId: String)
data class ExamAnswerInput(val optionIds: List<String>? = null, val marked: Boolean? = null)

data class Feedback(
    val isCorrect: Boolean?,
    val correctOptionIds: List<String>,
    val explanation: String,
    val explanationImage: Diagram?,
)

enum class PaletteStatus(@get:StringRes val label: Int) {
    UNVISITED(R.string.palette_unvisited), UNANSWERED(R.string.palette_unanswered), ANSWERED(R.string.palette_answered),
    MARKED(R.string.palette_marked), ANSWERED_MARKED(R.string.palette_answered_marked),
}

data class LearningItem(
    val id: String,
    val position: Int,
    val revision: Question,
    val visited: Boolean,
    val marked: Boolean,
    val selectedIds: List<String>,
    val bookmarked: Boolean,
    val feedback: Feedback?,
) {
    val multiple get() = revision.type == "MULTIPLE_CHOICE"

    fun select(id: String, current: Set<String>): Set<String> = when {
        feedback != null || revision.options.none { it.id == id } -> current
        multiple -> if (id in current) current - id else current + id
        else -> if (id in current) emptySet() else setOf(id)
    }

    val paletteStatus: PaletteStatus get() = when {
        marked && selectedIds.isNotEmpty() -> PaletteStatus.ANSWERED_MARKED
        marked -> PaletteStatus.MARKED
        selectedIds.isNotEmpty() -> PaletteStatus.ANSWERED
        visited -> PaletteStatus.UNANSWERED
        else -> PaletteStatus.UNVISITED
    }
}

data class LearningResult(
    val total: Int,
    val answered: Int,
    val correct: Int,
    val incorrect: Int,
    val unanswered: Int,
    val accuracy: Double,
    val durationSeconds: Int,
    val score: Int,
)

data class LearningSession(
    val id: String,
    val mode: Mode,
    val subject: Subject? = null,
    val createdAt: String,
    val deadline: String?,
    val serverNow: String,
    val status: SessionStatus,
    val items: List<LearningItem>,
    val result: LearningResult?,
    val competitionEventId: String? = null,
    val dailyExamPaperId: String? = null,
    val dailyExamOccurrenceId: String? = null,
    val accessLocked: Boolean = false,
    val retryQuestionCount: Int = 0,
) {
    val isRanked: Boolean get() = competitionEventId != null || dailyExamPaperId != null
    val isDailyExam: Boolean get() = dailyExamPaperId != null

    fun resumeIndex(savedItemId: String?): Int {
        val saved = items.indexOfFirst { it.id == savedItemId }
        if (saved >= 0) return saved
        val next = items.indexOfFirst { if (mode == Mode.EXAM) !it.visited else it.feedback == null }
        return if (next >= 0) next else items.lastIndex.coerceAtLeast(0)
    }
}

data class ExamCountdown(private val initialMillis: Long, private val anchorMillis: Long) {
    fun secondsAt(elapsedMillis: Long): Long {
        val remaining = (initialMillis - (elapsedMillis - anchorMillis).coerceAtLeast(0)).coerceAtLeast(0)
        return (remaining + 999) / 1000
    }

    companion object {
        fun from(session: LearningSession, elapsedMillis: Long): ExamCountdown? {
            val deadline = session.deadline ?: return null
            if (session.status != SessionStatus.ACTIVE) return null
            return ExamCountdown(
                Instant.parse(deadline).toEpochMilli() - Instant.parse(session.serverNow).toEpochMilli(),
                elapsedMillis,
            )
        }
    }
}

data class LearningSummary(
    val answered: Int,
    val correct: Int,
    val incorrect: Int,
    val uniqueQuestions: Int,
    val lastPracticedAt: String?,
    val accuracy: Double,
    val completedSessions: Int,
    val todayAnswered: Int,
    val dailyGoal: Int,
    val studyStreak: Int,
    val todayCorrect: Int? = null,
) {
    val dailyProgress: Float
        get() = (todayAnswered.toFloat() / dailyGoal.coerceAtLeast(1)).coerceIn(0f, 1f)
}

data class Breakdown(val id: String, val name: String, val answered: Int, val correct: Int, val accuracy: Double)
data class LearningPage<T>(val items: List<T>, val next: String?)
data class SessionRecord(
    val id: String,
    val mode: Mode,
    val subject: Subject,
    val createdAt: String,
    val completedAt: String?,
    val status: SessionStatus,
    val total: Int,
    val answered: Int,
    val score: Int?,
    val accuracy: Double?,
    val durationSeconds: Int?,
)
data class CollectionQuestion(
    val questionId: String,
    val prompt: String?,
    val subjectId: String,
    val subjectName: String,
    val topicId: String,
    val topicName: String,
    val mastered: Boolean?,
    val available: Boolean,
)

data class Account(
    val id: String,
    val displayName: String?,
    val schoolGrade: String? = null,
    val subjectCombination: String? = null,
    val curriculumUpdatedAt: String? = null,
    val curriculumRequired: Boolean = true,
) {
    val hasCurriculum: Boolean get() = !schoolGrade.isNullOrBlank() && !subjectCombination.isNullOrBlank()
    val parsedGrade: SchoolGrade? get() = SchoolGrade.fromWire(schoolGrade)
    val parsedCombination: SubjectCombination? get() = SubjectCombination.fromWire(subjectCombination)
}
