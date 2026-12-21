package org.myanmarpractice.app

import org.junit.Assert.*
import org.junit.Test

class AuditPracticeTest {
    @Test fun autoCountHonorsSmallSectionsAndTheSessionLimit() {
        val setup = Setup(Mode.PRACTICE)
        assertEquals(0, setup.sessionCount)
        assertEquals(3, setup.copy(available = 3).sessionCount)
        assertEquals(50, setup.copy(available = 130).sessionCount)
        assertEquals(10, setup.copy(mode = Mode.EXAM, available = 130).sessionCount)
    }

    @Test fun skipOnlyForMathWithExactlyOneMcqType() {
        val setup = Setup(Mode.PRACTICE, Subject("id", "Math", curriculumSubject = "MATHEMATICS"))
        val topic = Subject("c", "Chapter 1", practiceOptions = listOf(PracticeOption("SINGLE_CHOICE", emptyList())))
        assertTrue(setup.skipType(topic))
        assertFalse(setup.copy(subject = Subject("e", "English")).skipType(topic))
        assertFalse(setup.skipType(topic.copy(practiceOptions = topic.practiceOptions.orEmpty() + PracticeOption("TRUE_FALSE", emptyList()))))
        assertFalse(setup.skipType(null))
    }

    @Test fun offlineTypedBlanksMatchOnlineNormalizationAndFiltering() {
        val question = OfflineQuestion("r", "q", "b___", "", "SINGLE_CHOICE", Subject("c", "Test"), null, null,
            listOf(OfflineOption("y", "Blue sky", true), OfflineOption("n", "grey", false)), practiceTags = listOf("fill-blank"))
        val setup = Setup(Mode.PRACTICE, topicIds = setOf("c"), quizType = "FILL_BLANK")
        assertTrue(question.matches(setup))
        assertFalse(question.matches(setup.copy(quizType = "SINGLE_CHOICE")))
        assertTrue(question.correct(listOf(question.blankChoice(" BLUE  sky! "))))
        assertFalse(question.correct(listOf(question.blankChoice("sky"))))
    }

    @Test fun grammarCacheStripsExercisesWithoutLosingNotes() {
        val topic = GrammarTopic(noteBlocks = listOf(GrammarNoteBlock("heading", "Rule")),
            items = listOf(GrammarItem("private prompt", "answer")))
        val public = GrammarCatalog(topics = listOf(topic)).notesOnly().topics.single()
        assertEquals(topic.noteBlocks, public.noteBlocks)
        assertTrue(public.items.isEmpty())
        assertEquals(1, public.exerciseCount)
    }
}
