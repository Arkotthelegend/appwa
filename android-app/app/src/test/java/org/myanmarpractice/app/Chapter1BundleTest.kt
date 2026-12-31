package org.myanmarpractice.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class Chapter1BundleTest {
    private val mcq = BundledChapter1Revision(
        revisionId = "rev-1",
        questionId = "q-1",
        updatedAt = "2026-12-01T10:00:00.000Z",
        past = false,
        subsections = listOf("1.1"),
        prompt = "Force unit?",
        type = "SINGLE_CHOICE",
        fillBlank = false,
        explanation = "Newton",
        options = listOf(OfflineOption("o-1", "N", true), OfflineOption("o-2", "J", false)),
    )
    private val blank = BundledChapter1Revision(
        revisionId = "rev-2",
        questionId = "q-2",
        updatedAt = "2026-12-01T11:00:00.000Z",
        past = false,
        subsections = listOf("1.2"),
        prompt = "Velocity is ___",
        type = "SINGLE_CHOICE",
        fillBlank = true,
        explanation = "Vector",
        options = listOf(OfflineOption("o-3", "vector", true), OfflineOption("o-4", "scalar", false)),
    )
    private val past = BundledChapter1Revision(
        revisionId = "rev-3",
        questionId = "q-3",
        updatedAt = "2026-12-02T10:00:00.000Z",
        past = true,
        subsections = emptyList(),
        prompt = "Past Q",
        type = "TRUE_FALSE",
        fillBlank = false,
        explanation = "True",
        options = listOf(OfflineOption("o-5", "True", true), OfflineOption("o-6", "False", false)),
    )

    private fun catalog(): BundledChapter1Catalog {
        val currentVer = contentVersionForBundled(listOf(mcq, blank))
        val pastVer = contentVersionForBundled(listOf(past))
        val allVer = contentVersionForBundled(listOf(mcq, blank, past))
        return BundledChapter1Catalog(
            formatVersion = 1,
            generatedAt = "2026-12-31T00:00:00.000Z",
            topicCount = 1,
            questionCount = 3,
            topics = listOf(
                BundledChapter1TopicEntry(
                    subject = BundledChapter1Subject("sub-1", "G12 Physics", "G12"),
                    topic = BundledChapter1TopicInfo("top-1", "Chapter 1", 1),
                    currentTopicVersion = currentVer,
                    pastTopicVersion = pastVer,
                    allTopicVersion = allVer,
                    revisions = listOf(mcq, blank, past),
                ),
            ),
        )
    }

    @Test
    fun filtersByBankTypeAndSubsectionWhenVersionMatches() {
        val cat = catalog()
        val expectedCurrent = cat.topics.single().currentTopicVersion
        val mcqPool = resolveBundledChapter1Pool(
            cat, "sub-1", "top-1", expectedCurrent, "CURRENT", "SINGLE_CHOICE", "1.1",
        )
        assertNotNull(mcqPool)
        assertEquals(1, mcqPool!!.count)
        assertEquals("rev-1", mcqPool.items.single().revisionId)

        val blankPool = resolveBundledChapter1Pool(
            cat, "sub-1", "top-1", expectedCurrent, "CURRENT", "FILL_BLANK", null,
        )
        assertNotNull(blankPool)
        assertEquals(1, blankPool!!.count)
        assertEquals("rev-2", blankPool.items.single().revisionId)

        val pastPool = resolveBundledChapter1Pool(
            cat, "sub-1", "top-1", cat.topics.single().pastTopicVersion, "PAST", "TRUE_FALSE", null,
        )
        assertNotNull(pastPool)
        assertEquals(1, pastPool!!.count)
        assertEquals("rev-3", pastPool.items.single().revisionId)
    }

    @Test
    fun returnsNullOnVersionMismatchSoAppFallsBackToServer() {
        val cat = catalog()
        val result = resolveBundledChapter1Pool(
            cat, "sub-1", "top-1", "deadbeef00000000", "CURRENT", "SINGLE_CHOICE", null,
        )
        assertNull(result)
    }

    @Test
    fun matchesBackendSha256VersionFormat() {
        val v1 = contentVersionForBundled(listOf(mcq, blank))
        val v2 = contentVersionForBundled(listOf(blank, mcq))
        assertEquals(16, v1.length)
        assertEquals(v1, v2)
    }
}
