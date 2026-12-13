package org.myanmarpractice.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class OfflineContentTest {
    private val options = listOf(OfflineOption("a", "က", true), OfflineOption("b", "ခ", false), OfflineOption("c", "ဂ", true))
    private val multi = OfflineQuestion("revision", "question", "မေးခွန်း", "ရှင်းလင်းချက်", "MULTIPLE_CHOICE",
        Subject("topic", "ခေါင်းစဉ်"), null, null, options)

    @Test fun chapterPracticeFiltersByBankTypeAndSubsection() {
        val setup = Setup(Mode.PRACTICE).chapter("topic").copy(quizType = multi.type, subsection = "1.1")
        val item = multi.copy(practiceTags = listOf("subsection:1.1", "subsection:1.2"))
        assertTrue(item.matches(setup))
        assertTrue(item.matches(setup.copy(subsection = "1.2")))
        assertFalse(item.matches(setup.copy(subsection = "1.10")))
        assertFalse(item.matches(setup.copy(quizType = "TRUE_FALSE")))
        assertFalse(item.matches(setup.copy(topicIds = setOf("other"))))
        assertFalse(item.matches(setup.copy(past = true)))
        val whole = setup.copy(subsection = null)
        assertTrue(multi.matches(whole))
        assertFalse(multi.matches(setup))
        val past = multi.copy(practiceTags = listOf("past-question"))
        assertFalse(past.matches(whole))
        assertTrue(past.matches(whole.copy(past = true)))
        assertTrue(multi.copy(topic = multi.topic.copy(name = "Past Questions — Chapter 1")).pastQuestion)
        assertEquals("CURRENT", whole.bank)
        assertEquals("PAST", whole.copy(past = true).bank)
        assertEquals(null, Setup(Mode.EXAM).bank)
        assertEquals(null, setup.chapter("another").quizType)
        assertEquals(null, setup.chapter("another").subsection)
    }

    @Test fun localGradingUsesExactSetsForAllQuestionTypes() {
        assertTrue(multi.correct(listOf("c", "a")))
        assertFalse(multi.correct(listOf("a")))
        assertFalse(multi.correct(listOf("a", "b", "c")))
        assertThrows(IllegalArgumentException::class.java) { multi.correct(listOf("a", "a")) }
        assertThrows(IllegalArgumentException::class.java) { multi.correct(listOf("foreign")) }
        for (type in listOf("SINGLE_CHOICE", "TRUE_FALSE")) {
            val single = multi.copy(type = type, options = options.take(2))
            assertTrue(single.correct(listOf("a")))
            assertFalse(single.correct(listOf("b")))
            assertThrows(IllegalArgumentException::class.java) { single.correct(listOf("a", "b")) }
        }
    }

    @Test fun validatesTheSameChecksumFormatAsTheServer() {
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", contentHash("abc".encodeToByteArray()))
        val first = PackReference("r1", 1, "one")
        val second = PackReference("r2", 2, "two")
        assertEquals(contentHash("r1:one\nr2:two".encodeToByteArray()), manifestHash(listOf(first, second)))
    }
}
