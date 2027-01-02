package org.myanmarpractice.app

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.annotation.StringRes
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.ResponseBody
import retrofit2.HttpException
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.Headers
import retrofit2.http.Multipart
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query
import retrofit2.http.Streaming
import javax.inject.Inject

data class CompetitionEvent(
    val id: String, val seasonId: String, val title: String, val subject: Subject,
    val startsAt: String, val endsAt: String, val registrationClosesAt: String,
    val status: String, val questionCount: Int, val durationSeconds: Int, val participants: Int,
    val capacity: Int, val minimumCompletedPractice: Int, val canEnter: Boolean, val scoring: CompetitionScoring,
    val format: String? = null, val serverNow: String? = null, val viewerEntry: CompetitionEntry? = null,
)
data class CompetitionScoring(val correct: Int, val incorrect: Int, val unanswered: Int)
data class FeaturedCompetition(val event: CompetitionEvent?)
data class CompetitionEntry(
    val status: String, val score: Int?, val correctCount: Int?, val answeredCount: Int?, val durationMs: Long?,
)
data class MyCompetitionEntry(val entry: CompetitionEntry?)
data class RatingChange(val ratingBefore: Int, val ratingAfter: Int, val delta: Int)
data class CompetitionResult(
    val entry: CompetitionEntry, val event: CompetitionEvent, val rank: Int?,
    val ratingChange: RatingChange?, val ratingStatus: String,
)
data class BoardRow(
    val displayName: String, val rank: Int, val points: Int, val participation: Int, val league: String?, val isMe: Boolean,
    val photoThumbnail: String? = null,
)
data class CompetitionBoard(
    val title: String, val status: String, val rows: List<BoardRow>, val me: BoardRow?, val next: Int?, val previous: Int?,
    val startsAt: String?, val endsAt: String?, val serverNow: String,
)
data class CurrentRank(val me: BoardRow?)
enum class BoardKind(val route: String, @get:StringRes val label: Int) {
    DAILY("daily", R.string.board_daily), WEEKLY("weekly", R.string.board_weekly), ELO("elo", R.string.board_elo),
}
data class BoardRequest(val kind: BoardKind = BoardKind.DAILY, val limit: Int = 10, val offset: Int = 0,
    val near: Boolean = false, val eventId: String? = null, val day: String? = null, val seasonId: String? = null)
data class LeagueProgress(val name: String, val tier: Int, val minimum: Int?, val next: String?, val nextMinimum: Int?, val pointsToNext: Int)
data class Achievement(val code: String, val awardedAt: String)
data class ProfileSeason(val id: String, val name: String)
data class CompetitiveProfile(
    val season: ProfileSeason?, val rating: Int?, val ratedMatches: Int, val league: LeagueProgress?,
    val recent: List<RatingRecord>, val achievements: List<Achievement>,
)
data class CompetitionReference(val id: String, val title: String)
data class RatingRecord(val matchId: String, val event: CompetitionReference, val delta: Int, val ratingAfter: Int,
    val outcome: Int, val createdAt: String)
data class CompetitionRecord(val event: CompetitionReference, val status: String, val score: Int?)
data class CompetitionPage<T>(val items: List<T>, val next: Int?)
data class CompetitionUi(
    val active: CompetitionEvent? = null, val upcoming: CompetitionEvent? = null, val event: CompetitionEvent? = null,
    val events: List<CompetitionEvent> = emptyList(),
    val entry: CompetitionEntry? = null, val profile: CompetitiveProfile? = null, val daily: Int? = null, val weekly: Int? = null,
    val boardRequest: BoardRequest = BoardRequest(), val board: CompetitionBoard? = null, val reconnecting: Boolean = false,
    val resultEventId: String? = null, val result: CompetitionResult? = null,
    val ratings: CompetitionPage<RatingRecord>? = null, val history: CompetitionPage<CompetitionRecord>? = null,
    val seasons: List<ProfileSeason>? = null,
    val boardFromAccount: Boolean = false,
    val customCompetitions: List<CustomCompetitionItem> = emptyList(),
    val selectedCustomCompetition: CustomCompetitionItem? = null,
    val customSubmitting: Boolean = false,
    @get:StringRes val customSubmitError: Int? = null,
    @get:StringRes val customSubmitNotice: Int? = null,
)

data class CustomCompetitionSubmissionImage(
    val id: String,
    val position: Int,
    val width: Int? = null,
    val height: Int? = null,
    val sizeBytes: Int = 0,
)

data class CustomCompetitionRewardSummary(
    val id: String,
    val tier: String,
    val achievementLabel: String,
    val message: String? = null,
    val awardedAt: String,
)

data class CustomCompetitionReward(
    val id: String,
    val submissionId: String,
    val competitionId: String,
    val competitionTitle: String,
    val tier: String,
    val achievementLabel: String,
    val message: String? = null,
    val awardedAt: String,
    val popupSeenAt: String? = null,
)

data class CustomCompetitionRewardsResponse(
    val items: List<CustomCompetitionReward> = emptyList(),
    val unseen: List<CustomCompetitionReward> = emptyList(),
)

data class CustomCompetitionSubmission(
    val id: String,
    val participantName: String,
    val currentGrade: String,
    val phoneNumber: String,
    val answerText: String?,
    val status: String,
    val submittedAt: String,
    val images: List<CustomCompetitionSubmissionImage> = emptyList(),
    val reward: CustomCompetitionRewardSummary? = null,
)

data class CustomCompetitionItem(
    val id: String,
    val title: String,
    val description: String = "",
    val dateMode: String,
    val startDate: String,
    val endDate: String,
    val startsAt: String,
    val endsAt: String,
    val phase: String,
    val hasPoster: Boolean = false,
    val version: Int = 1,
    val mySubmission: CustomCompetitionSubmission? = null,
    val serverNow: String? = null,
)

data class CustomCompetitionListResponse(
    val serverNow: String,
    val items: List<CustomCompetitionItem> = emptyList(),
)

data class DailyExamSummary(
    val serverNow: String,
    val eventDate: String,
    val profileRequired: Boolean = false,
    val enabled: Boolean = true,
    val grade: String? = null,
    val combination: String? = null,
    val occurrenceId: String? = null,
    val status: String,
    val startsAt: String,
    val entryClosesAt: String,
    val endsAt: String,
    val durationSeconds: Int,
    val questionCount: Int,
    val canEnter: Boolean = false,
    val canResume: Boolean = false,
    val hasParticipated: Boolean = false,
    val activeSessionId: String? = null,
    val startedAt: String? = null,
    val deadline: String? = null,
    val score: Int? = null,
    val rank: Int? = null,
    val rankingStatus: String? = null,
    val leaderboardReady: Boolean? = null,
    val leaderboardReleasesAt: String? = null,
    val unavailableReason: String? = null,
)

data class DailyExamResult(
    val serverNow: String,
    val eventDate: String,
    val occurrenceId: String,
    val grade: String,
    val combination: String,
    val score: Int,
    val maxScore: Int,
    val accuracy: Double,
    val correct: Int,
    val incorrect: Int,
    val unanswered: Int,
    val answered: Int,
    val total: Int,
    val durationSeconds: Int,
    val durationMs: Long,
    val rank: Int?,
    val rankingStatus: String,
    val leaderboardReady: Boolean? = null,
    val leaderboardReleasesAt: String? = null,
    val verifiedAt: String?,
)

data class DailyExamLeaderboardRow(
    val displayName: String,
    val combination: String,
    val rank: Int,
    val score: Int,
    val correct: Int,
    val durationSeconds: Int,
    val durationMs: Long,
    val isMe: Boolean,
    val photoThumbnail: String? = null,
)

data class DailyExamLeaderboard(
    val serverNow: String,
    val eventDate: String,
    val grade: String,
    val status: String,
    val rankingStatus: String,
    val leaderboardReady: Boolean? = null,
    val leaderboardReleasesAt: String? = null,
    val rows: List<DailyExamLeaderboardRow>,
    val me: DailyExamLeaderboardRow?,
    val total: Int,
    val next: Int?,
    val previous: Int?,
)

data class DailyExamLeaderboardRequest(
    val grade: String? = null,
    val day: String? = null,
    val limit: Int = 10,
    val offset: Int = 0,
    val near: Boolean = false,
)

data class DailyExamHistoryItem(
    val eventDate: String,
    val occurrenceId: String,
    val grade: String,
    val combination: String,
    val status: String,
    val score: Int?,
    val maxScore: Int,
    val correct: Int?,
    val total: Int,
    val durationSeconds: Int?,
    val rank: Int?,
    val rankingStatus: String,
)

data class DailyExamHistoryPage(val items: List<DailyExamHistoryItem>, val next: Int?)

data class DailyExamUi(
    val today: DailyExamSummary? = null,
    val todayAnchorElapsedMs: Long = 0L,
    val loading: Boolean = false,
    val error: Int? = null,
    val confirmStartOpen: Boolean = false,
    val result: DailyExamResult? = null,
    val resultDate: String? = null,
    val resultFromHistory: Boolean = false,
    val leaderboardRequest: DailyExamLeaderboardRequest = DailyExamLeaderboardRequest(),
    val leaderboard: DailyExamLeaderboard? = null,
    val reconnecting: Boolean = false,
    val history: List<DailyExamHistoryItem> = emptyList(),
    val nextHistory: Int? = null,
    val unacknowledgedItemIds: Set<String> = emptySet(),
)

interface CompetitionApi {
    @GET("v1/competitions") suspend fun list(@Header("Authorization") token: String,
        @Query("offset") offset: Int = 0): CompetitionPage<CompetitionEvent>
    @GET("v1/competitions/{featured}") suspend fun featured(@Header("Authorization") token: String,
        @Path("featured") featured: String): FeaturedCompetition
    @GET("v1/competitions/{id}") suspend fun event(@Header("Authorization") token: String, @Path("id") id: String): CompetitionEvent
    @GET("v1/competitions/{id}/my-entry") suspend fun entry(@Header("Authorization") token: String, @Path("id") id: String): MyCompetitionEntry
    @POST("v1/competitions/{id}/enter") suspend fun enter(@Header("Authorization") token: String, @Path("id") id: String): LearningSession
    @GET("v1/competitions/{id}/result") suspend fun result(@Header("Authorization") token: String, @Path("id") id: String): CompetitionResult
    @Headers("X-Reed-Ranking-Photos: true")
    @GET("v1/leaderboards/{kind}") suspend fun board(@Header("Authorization") token: String, @Path("kind") kind: String,
        @Query("limit") limit: Int, @Query("offset") offset: Int, @Query("near") near: Boolean,
        @Query("eventId") eventId: String?, @Query("day") day: String?, @Query("seasonId") seasonId: String?): CompetitionBoard
    @GET("v1/leaderboards/me") suspend fun rank(@Header("Authorization") token: String, @Query("type") type: String): CurrentRank
    @GET("v1/competitive-profile/me") suspend fun profile(@Header("Authorization") token: String,
        @Query("seasonId") seasonId: String?): CompetitiveProfile
    @GET("v1/ratings/me/history") suspend fun ratingHistory(@Header("Authorization") token: String,
        @Query("offset") offset: Int): CompetitionPage<RatingRecord>
    @GET("v1/ratings/seasons") suspend fun seasons(@Header("Authorization") token: String): CompetitionPage<ProfileSeason>
    @GET("v1/competitive-profile/me/history") suspend fun history(@Header("Authorization") token: String,
        @Query("offset") offset: Int): CompetitionPage<CompetitionRecord>

    @GET("v1/daily-exam/today") suspend fun dailyExamToday(@Header("Authorization") token: String): DailyExamSummary
    @POST("v1/daily-exam/enter") suspend fun dailyExamEnter(@Header("Authorization") token: String): LearningSession
    @POST("v1/daily-exam/submit") suspend fun dailyExamSubmit(@Header("Authorization") token: String): LearningSession
    @GET("v1/daily-exam/result") suspend fun dailyExamResult(@Header("Authorization") token: String,
        @Query("day") day: String?): DailyExamResult
    @Headers("X-Reed-Ranking-Photos: true")
    @GET("v1/daily-exam/leaderboard") suspend fun dailyExamLeaderboard(
        @Header("Authorization") token: String,
        @Query("grade") grade: String?,
        @Query("day") day: String?,
        @Query("limit") limit: Int,
        @Query("offset") offset: Int,
        @Query("near") near: Boolean,
    ): DailyExamLeaderboard
    @GET("v1/daily-exam/history") suspend fun dailyExamHistory(
        @Header("Authorization") token: String,
        @Query("limit") limit: Int,
        @Query("offset") offset: Int,
    ): DailyExamHistoryPage

    @GET("v1/custom-competitions") suspend fun customCompetitions(
        @Header("Authorization") token: String,
    ): CustomCompetitionListResponse

    @GET("v1/custom-competitions/{id}") suspend fun customCompetitionDetail(
        @Header("Authorization") token: String,
        @Path("id") id: String,
    ): CustomCompetitionItem

    @Streaming
    @GET("v1/custom-competitions/{id}/poster") suspend fun customCompetitionPoster(
        @Header("Authorization") token: String,
        @Path("id") id: String,
    ): ResponseBody

    @Multipart
    @POST("v1/custom-competitions/{id}/submit") suspend fun submitCustomCompetition(
        @Header("Authorization") token: String,
        @Path("id") id: String,
        @Part("details") details: RequestBody,
        @Part images: List<MultipartBody.Part>,
    ): CustomCompetitionSubmission

    @Streaming
    @GET("v1/custom-competitions/{id}/my-submission/images/{imageId}") suspend fun customCompetitionMyImage(
        @Header("Authorization") token: String,
        @Path("id") id: String,
        @Path("imageId") imageId: String,
    ): ResponseBody

    @GET("v1/custom-competitions/rewards/me") suspend fun customCompetitionRewards(
        @Header("Authorization") token: String,
    ): CustomCompetitionRewardsResponse

    @POST("v1/custom-competitions/rewards/{id}/seen") suspend fun customCompetitionRewardSeen(
        @Header("Authorization") token: String,
        @Path("id") id: String,
    )
}

internal suspend fun <T> retryTransient(request: suspend () -> T): T {
    val waits = longArrayOf(400L, 1_000L)
    for (attempt in waits.indices) {
        try {
            return request()
        } catch (error: retrofit2.HttpException) {
            if (error.code() !in setOf(429, 502, 503, 504)) throw error
            error.response()?.errorBody()?.close()
            kotlinx.coroutines.delay(waits[attempt] + kotlin.random.Random.nextLong(0L, 500L))
        }
    }
    return request()
}

class CompetitionRepository @Inject constructor(private val api: CompetitionApi, private val sessions: SessionStore) {
    private val posterCache = LruCache<String, Bitmap>(12)
    private val submissionImageCache = LruCache<String, Bitmap>(16)

    suspend fun list(offset: Int = 0) = retryTransient { sessions.authorized { api.list(it, offset).items } }
    suspend fun featured(upcoming: Boolean) = retryTransient { sessions.authorized { api.featured(it, if (upcoming) "upcoming" else "active").event } }
    suspend fun event(id: String) = retryTransient { sessions.authorized { api.event(it, id) } }
    suspend fun entry(id: String) = sessions.authorized { api.entry(it, id).entry }
    suspend fun enter(id: String) = retryTransient { sessions.authorized { api.enter(it, id) } }
    suspend fun result(id: String) = sessions.authorized { api.result(it, id) }
    suspend fun board(request: BoardRequest) = sessions.authorized {
        api.board(it, request.kind.route, request.limit, request.offset, request.near, request.eventId, request.day, request.seasonId)
    }
    suspend fun rank(kind: BoardKind) = sessions.authorized { api.rank(it, kind.route).me?.rank }
    suspend fun profile(seasonId: String? = null) = sessions.authorized { api.profile(it, seasonId) }
    suspend fun ratingHistory(offset: Int) = sessions.authorized { api.ratingHistory(it, offset) }
    suspend fun history(offset: Int) = sessions.authorized { api.history(it, offset) }
    suspend fun seasons() = sessions.authorized { api.seasons(it).items }

    suspend fun customCompetitions() = retryTransient { sessions.authorized { api.customCompetitions(it) } }
    suspend fun customCompetitionDetail(id: String) = retryTransient { sessions.authorized { api.customCompetitionDetail(it, id) } }
    suspend fun customCompetitionRewards(owner: String) = sessions.authorized(owner) { api.customCompetitionRewards(it) }
    suspend fun markCustomRewardSeen(owner: String, rewardId: String) =
        sessions.authorized(owner) { api.customCompetitionRewardSeen(it, rewardId) }

    suspend fun customCompetitionPoster(item: CustomCompetitionItem): Bitmap? {
        if (!item.hasPoster) return null
        val key = "${item.id}:${item.version}"
        posterCache.get(key)?.let { return it }
        return try {
            sessions.authorized { token ->
                api.customCompetitionPoster(token, item.id).use { body ->
                    withContext(Dispatchers.IO) { BitmapFactory.decodeStream(body.byteStream()) }
                        ?.also { posterCache.put(key, it) }
                }
            }
        } catch (error: HttpException) {
            error.response()?.errorBody()?.close()
            null
        } catch (_: java.io.IOException) {
            null
        }
    }

    suspend fun customSubmissionImage(competitionId: String, imageId: String): Bitmap? {
        val key = "$competitionId:$imageId"
        submissionImageCache.get(key)?.let { return it }
        return try {
            sessions.authorized { token ->
                api.customCompetitionMyImage(token, competitionId, imageId).use { body ->
                    withContext(Dispatchers.IO) { BitmapFactory.decodeStream(body.byteStream()) }
                        ?.also { submissionImageCache.put(key, it) }
                }
            }
        } catch (error: HttpException) {
            error.response()?.errorBody()?.close()
            null
        } catch (_: java.io.IOException) {
            null
        }
    }

    suspend fun submitCustomCompetition(
        competitionId: String,
        participantName: String,
        currentGrade: String,
        phoneNumber: String,
        answerText: String?,
        images: List<PreparedAnswerImage>,
    ): CustomCompetitionSubmission {
        val payload = com.google.gson.JsonObject().apply {
            addProperty("participantName", participantName.trim())
            addProperty("currentGrade", currentGrade.trim())
            addProperty("phoneNumber", phoneNumber.trim())
            answerText?.trim()?.takeIf { it.isNotEmpty() }?.let { addProperty("answerText", it) }
        }
        val detailsBody = payload.toString().toRequestBody("application/json; charset=utf-8".toMediaType())
        val imageParts = images.mapIndexed { index, img ->
            MultipartBody.Part.createFormData(
                "images",
                "answer_${index + 1}.${if (img.mimeType == "image/webp") "webp" else "jpg"}",
                img.bytes.toRequestBody(img.mimeType.toMediaType()),
            )
        }
        return sessions.authorized { token ->
            api.submitCustomCompetition(token, competitionId, detailsBody, imageParts)
        }
    }

    suspend fun dailyExamToday() = retryTransient { sessions.authorized { api.dailyExamToday(it) } }
    suspend fun dailyExamEnter() = retryTransient { sessions.authorized { api.dailyExamEnter(it) } }
    suspend fun dailyExamSubmit() = retryTransient { sessions.authorized { api.dailyExamSubmit(it) } }
    suspend fun dailyExamResult(day: String? = null) = sessions.authorized { api.dailyExamResult(it, day) }
    suspend fun dailyExamLeaderboard(request: DailyExamLeaderboardRequest) = sessions.authorized {
        api.dailyExamLeaderboard(it, request.grade, request.day, request.limit, request.offset, request.near)
    }
    suspend fun dailyExamHistory(limit: Int = 20, offset: Int = 0) = sessions.authorized {
        api.dailyExamHistory(it, limit, offset)
    }
}
