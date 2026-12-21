package org.myanmarpractice.app

import com.google.gson.JsonObject
import okhttp3.ResponseBody
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query
import retrofit2.http.Streaming

data class PackCatalogItem(
    val id: String, val subjectId: String, val subjectName: String, val topicId: String?, val topicName: String?,
    val count: Int, val part: Int, val parts: Int,
    val schoolGrade: String? = null, val curriculumSubject: String? = null, val applicability: String? = null,
)
data class PackAsset(val id: String, val bytes: Long, val checksum: String)
data class PackImage(val id: String, val alt: String, val bytes: Long, val checksum: String) {
    fun diagram() = Diagram(id, alt)
}
data class PackReference(val revisionId: String, val bytes: Long, val checksum: String)
data class PackEntry(val revisionId: String, val bytes: Long, val checksum: String, val payload: String)
data class PackManifest(
    val id: String, val subject: Subject, val topic: Subject?, val version: String, val checksum: String, val cursor: String,
    val count: Int, val bytes: Long, val updatedAt: String?,
    val items: List<PackReference>, val assets: List<PackAsset>,
    val authorization: PackAuthorization? = null,
)
data class PackChanges(val unchanged: Boolean, val manifest: PackManifest?, val removedRevisionIds: List<String>)
data class PackChunk(val version: String, val items: List<PackEntry>)
data class OfflineOption(val id: String, val text: String, val isCorrect: Boolean)
data class OfflineQuestion(
    val id: String, val questionId: String, val prompt: String, val explanation: String, val type: String,
    val topic: Subject, val image: PackImage?, val explanationImage: PackImage?,
    val options: List<OfflineOption>,
    val isPremium: Boolean = false,
    val practiceTags: List<String>? = null,
) {
    val practiceType get() = if (type == "SINGLE_CHOICE" && "fill-blank" in practiceTags.orEmpty()) "FILL_BLANK" else type
    fun blankChoice(text: String): String {
        require(practiceType == "FILL_BLANK" && text.isNotBlank())
        fun normalize(s: String) = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFC)
            .trim().lowercase().replace(Regex("\\s+"), " ").trimEnd('.', '!', '?').trim()
        return (options.find { it.isCorrect && normalize(it.text) == normalize(text) } ?: options.first { !it.isCorrect }).id
    }
    val pastQuestion get() = practiceTags?.contains("past-question") ?: topic.name.startsWith("Past Questions — ")
    fun matches(setup: Setup) = pastQuestion == setup.past && topic.id in setup.topicIds &&
        practiceType == setup.quizType && (setup.subsection == null || "subsection:${setup.subsection}" in practiceTags.orEmpty())

    fun question() = Question(id, prompt, options.map { Choice(it.id, it.text) }, questionId, type, image?.diagram(), practiceType == "FILL_BLANK")
    fun correct(selected: List<String>): Boolean {
        require(selected.isNotEmpty() && selected.toSet().size == selected.size)
        require(type == "MULTIPLE_CHOICE" || selected.size == 1)
        require(selected.all { id -> options.any { it.id == id } })
        return selected.toSet() == options.filter { it.isCorrect }.map { it.id }.toSet()
    }
    fun feedback(correct: Boolean?) =
        Feedback(correct, options.filter { it.isCorrect }.map { it.id }, explanation, explanationImage?.diagram())
}

data class SyncBatch(val events: List<JsonObject>)
data class SyncAck(val eventId: String?, val status: String, val code: String?)
data class SyncAcks(val results: List<SyncAck>)
data class RemoteBookmark(val questionId: String, val bookmarked: Boolean)
data class ProgressDelta(val bookmarks: List<RemoteBookmark>, val cursor: String, val more: Boolean, val summary: LearningSummary?)

interface OfflineApi {
    @retrofit2.http.Headers("X-Reed-Catalog-Size: 100")
    @GET("v1/offline/packs")
    suspend fun catalog(@Header("Authorization") bearer: String, @Query("after") after: String?,
        @Query("q") query: String?): LearningPage<PackCatalogItem>

    @GET("v1/offline/packs/{id}/manifest")
    suspend fun manifest(@Header("Authorization") bearer: String, @Path("id") id: String): PackManifest

    @GET("v1/offline/packs/{id}/content")
    suspend fun content(@Header("Authorization") bearer: String, @Path("id") id: String,
        @Query("version") version: String, @Query("revisions") revisions: String): PackChunk

    @Streaming
    @GET("v1/offline/packs/{pack}/assets/{asset}")
    suspend fun asset(@Header("Authorization") bearer: String, @Path("pack") pack: String,
        @Path("asset") asset: String): ResponseBody

    @GET("v1/offline/changes")
    suspend fun changes(@Header("Authorization") bearer: String, @Query("packId") pack: String,
        @Query("cursor") cursor: String): PackChanges

    @POST("v1/sync/events")
    suspend fun events(@Header("Authorization") bearer: String, @Body input: SyncBatch): SyncAcks

    @GET("v1/progress/sync")
    suspend fun progress(@Header("Authorization") bearer: String, @Query("cursor") cursor: String?): ProgressDelta
}
