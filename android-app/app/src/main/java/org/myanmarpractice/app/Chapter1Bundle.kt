package org.myanmarpractice.app

import com.google.gson.annotations.SerializedName
import java.security.MessageDigest

data class BundledChapter1Catalog(
    @SerializedName("formatVersion") val formatVersion: Int = 0,
    @SerializedName("generatedAt") val generatedAt: String = "",
    @SerializedName("topicCount") val topicCount: Int = 0,
    @SerializedName("questionCount") val questionCount: Int = 0,
    @SerializedName("topics") val topics: List<BundledChapter1TopicEntry> = emptyList(),
)

data class BundledChapter1TopicEntry(
    @SerializedName("subject") val subject: BundledChapter1Subject,
    @SerializedName("topic") val topic: BundledChapter1TopicInfo,
    @SerializedName("currentTopicVersion") val currentTopicVersion: String = "",
    @SerializedName("pastTopicVersion") val pastTopicVersion: String = "",
    @SerializedName("allTopicVersion") val allTopicVersion: String = "",
    @SerializedName("revisions") val revisions: List<BundledChapter1Revision> = emptyList(),
)

data class BundledChapter1Subject(
    @SerializedName("id") val id: String,
    @SerializedName("name") val name: String,
    @SerializedName("schoolGrade") val schoolGrade: String? = null,
)

data class BundledChapter1TopicInfo(
    @SerializedName("id") val id: String,
    @SerializedName("name") val name: String,
    @SerializedName("chapterNumber") val chapterNumber: Int = 1,
)

data class BundledChapter1Revision(
    @SerializedName("revisionId") val revisionId: String,
    @SerializedName("questionId") val questionId: String,
    @SerializedName("updatedAt") val updatedAt: String,
    @SerializedName("past") val past: Boolean = false,
    @SerializedName("subsections") val subsections: List<String> = emptyList(),
    @SerializedName("prompt") val prompt: String,
    @SerializedName("type") val type: String,
    @SerializedName("fillBlank") val fillBlank: Boolean = false,
    @SerializedName("explanation") val explanation: String = "",
    @SerializedName("image") val image: Diagram? = null,
    @SerializedName("explanationImage") val explanationImage: Diagram? = null,
    @SerializedName("options") val options: List<OfflineOption> = emptyList(),
)

internal fun contentVersionForBundled(revisions: List<BundledChapter1Revision>): String {
    if (revisions.isEmpty()) return ""
    val fingerprint = revisions
        .map { "${it.revisionId}:${it.updatedAt}" }
        .sorted()
        .joinToString("\n")
    val digest = MessageDigest.getInstance("SHA-256").digest(fingerprint.toByteArray(Charsets.UTF_8))
    val hex = buildString(16) {
        for (i in 0 until 8) {
            val b = digest[i].toInt() and 0xff
            append("0123456789abcdef"[b ushr 4])
            append("0123456789abcdef"[b and 0x0f])
        }
    }
    return hex
}

internal fun resolveBundledChapter1Pool(
    catalog: BundledChapter1Catalog,
    subjectId: String,
    topicId: String,
    expectedTopicVersion: String?,
    bank: String?,
    quizType: String?,
    subsection: String?,
    allowUnverifiedFallback: Boolean = false,
): PracticePoolResponse? {
    if (catalog.formatVersion != 1 || catalog.topics.isEmpty()) return null
    val entry = catalog.topics.firstOrNull {
        it.topic.chapterNumber == 1 && it.subject.id == subjectId && it.topic.id == topicId
    } ?: return null

    val bankRevisions = when (bank) {
        "CURRENT" -> entry.revisions.filter { !it.past }
        "PAST" -> if (entry.subject.schoolGrade == "G12") entry.revisions.filter { it.past } else emptyList()
        else -> entry.revisions
    }

    val bundledTopicVersion = when (bank) {
        "CURRENT" -> entry.currentTopicVersion
        "PAST" -> entry.pastTopicVersion
        else -> entry.allTopicVersion
    }.ifBlank { contentVersionForBundled(bankRevisions) }

    if (!expectedTopicVersion.isNullOrBlank()) {
        if (bundledTopicVersion != expectedTopicVersion) return null
    } else if (!allowUnverifiedFallback) {
        return null
    }

    val filtered = bankRevisions.filter { rev ->
        val matchesType = when (quizType) {
            null, "" -> true
            "FILL_BLANK" -> rev.type == "SINGLE_CHOICE" && rev.fillBlank
            "SINGLE_CHOICE" -> rev.type == "SINGLE_CHOICE" && !rev.fillBlank
            else -> rev.type == quizType
        }
        val matchesSection = subsection.isNullOrBlank() || subsection in rev.subsections
        matchesType && matchesSection
    }
    if (filtered.isEmpty()) return null

    val sliced = filtered.take(500)
    val sliceVersion = contentVersionForBundled(sliced)
    val items = sliced.map { rev ->
        PoolQuestion(
            revisionId = rev.revisionId,
            questionId = rev.questionId,
            prompt = rev.prompt,
            type = rev.type,
            fillBlank = rev.fillBlank,
            explanation = rev.explanation,
            image = rev.image,
            explanationImage = rev.explanationImage,
            options = rev.options,
            bookmarked = false,
        )
    }

    return PracticePoolResponse(
        unchanged = false,
        version = sliceVersion,
        topicVersion = bundledTopicVersion,
        subject = Subject(
            id = entry.subject.id,
            name = entry.subject.name,
            schoolGrade = entry.subject.schoolGrade,
        ),
        topic = Subject(
            id = entry.topic.id,
            name = entry.topic.name,
            chapterNumber = 1,
        ),
        count = items.size,
        totalCount = filtered.size,
        items = items,
    )
}
