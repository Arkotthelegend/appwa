package org.myanmarpractice.app

import android.os.SystemClock
import android.util.Log
import androidx.annotation.StringRes
import com.google.gson.JsonParser
import com.google.gson.annotations.SerializedName
import kotlinx.coroutines.delay
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import okhttp3.MultipartBody
import okhttp3.ResponseBody
import retrofit2.HttpException
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.Field
import retrofit2.http.FormUrlEncoded
import retrofit2.http.GET
import retrofit2.http.HTTP
import retrofit2.http.Header
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.Part
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Query
import retrofit2.http.Streaming
import javax.inject.Inject
import javax.inject.Singleton
import java.net.SocketTimeoutException
import java.net.URLEncoder

enum class SchoolGrade(val wire: String, @get:StringRes val label: Int) {
    G10("G10", R.string.grade_10),
    G11("G11", R.string.grade_11),
    G12("G12", R.string.grade_12);

    companion object {
        fun fromWire(value: String?): SchoolGrade? = entries.firstOrNull { it.wire == value }
    }
}

enum class SubjectCombination(val wire: String, @get:StringRes val label: Int, @get:StringRes val shortLabel: Int) {
    BIO("BIO", R.string.combination_bio, R.string.combination_bio_short),
    ECO("ECO", R.string.combination_eco, R.string.combination_eco_short);

    companion object {
        fun fromWire(value: String?): SubjectCombination? = entries.firstOrNull { it.wire == value }
    }
}

data class CurriculumProfile(
    val schoolGrade: String? = null,
    val subjectCombination: String? = null,
    val curriculumUpdatedAt: String? = null,
    val curriculumRequired: Boolean = true,
)
const val DISPLAY_NAME_MIN_LENGTH = 2
const val DISPLAY_NAME_MAX_LENGTH = 30

internal fun normalizeDisplayName(raw: String): String =
    raw.replace(Regex("[\\p{Cc}\\p{Cf}]"), "")
        .replace(Regex("\\s+"), " ")
        .trim()

data class UpdateDisplayNameRequest(val displayName: String)
data class UpdateCurriculumRequest(val schoolGrade: String, val subjectCombination: String)
data class DeleteAccountRequest(val confirm: Boolean = true)
data class DeleteAccountResponse(val deleted: Boolean = false)
data class Subject(
    val id: String,
    val name: String,
    val schoolGrade: String? = null,
    val curriculumSubject: String? = null,
    val applicability: String? = null,
    val chapterNumber: Int? = null,
    val locked: Boolean = false,
    val practiceOptions: List<PracticeOption>? = null,
    val contentVersion: String? = null,
)
data class Choice(val id: String, val text: String)
data class Question(
    val id: String, val prompt: String, val options: List<Choice>,
    val questionId: String? = null, val type: String? = null, val image: Diagram? = null,
    val fillBlank: Boolean = false,
)
data class Diagram(val id: String, val alt: String)
data class PracticeItem(val id: String, val revision: Question)
data class PracticeSession(val id: String, val subjectId: String, val items: List<PracticeItem>)
data class Grade(
    val isCorrect: Boolean, val correctOptionId: String, val explanation: String, val remaining: Int,
    val correctOptionIds: List<String>? = null, val explanationImage: Diagram? = null,
)
data class PracticeInput(val subjectId: String, val requestId: String, val questionCount: Int,
    val topicIds: List<String>, val allowMultiple: Boolean = true,
    val retrySessionId: String? = null,
    val bank: String? = null, val quizType: String? = null, val subsection: String? = null)
data class AnswerInput(val optionIds: List<String>?, val text: String? = null)
data class PoolQuestion(
    val revisionId: String,
    val questionId: String,
    val prompt: String,
    val type: String,
    val fillBlank: Boolean = false,
    val explanation: String,
    val image: Diagram? = null,
    val explanationImage: Diagram? = null,
    val options: List<OfflineOption>,
    val bookmarked: Boolean = false,
)
data class PracticePoolResponse(
    val unchanged: Boolean = false,
    val version: String,
    val topicVersion: String,
    val subject: Subject,
    val topic: Subject,
    val count: Int,
    val totalCount: Int = count,
    val items: List<PoolQuestion> = emptyList(),
)
data class PracticeCommitItem(
    val itemId: String,
    val revisionId: String,
    val optionIds: List<String>? = null,
    val text: String? = null,
    val answeredAt: String? = null,
)
data class PracticeCommitRequest(
    val sessionId: String,
    val subjectId: String,
    val startedAt: String,
    val completedAt: String? = null,
    val items: List<PracticeCommitItem>,
)
data class ReportInput(val revisionId: String, val reason: String, val details: String?)
data class ReportedRevision(val questionId: String, val prompt: String, val number: Int)
data class LearnerReport(
    val id: String,
    val reasonCode: String,
    val status: String,
    val resolution: String?,
    val revision: ReportedRevision,
    val createdAt: String? = null,
    val updatedAt: String? = null,
    val closedAt: String? = null,
)
data class ReportPage(val items: List<LearnerReport>, val next: String?)
data class NotificationSummaryResponse(
    val unreadTotal: Int = 0,
    val unreadUpdates: Int = 0,
    val unreadReports: Int = 0,
    val latestId: String? = null,
    val latestCategory: String? = null,
    val latestKind: String? = null,
    val latestTitleEn: String? = null,
    val latestTitleMy: String? = null,
    val latestBodyEn: String? = null,
    val latestBodyMy: String? = null,
    val latestCreatedAt: String? = null,
)
data class LearnerNotificationItem(
    val id: String,
    val source: String,
    val kind: String,
    val titleEn: String,
    val titleMy: String,
    val bodyEn: String,
    val bodyMy: String,
    val referenceId: String? = null,
    val read: Boolean = false,
    val createdAt: String,
)
data class NotificationsFeedResponse(
    val unreadTotal: Int = 0,
    val unreadUpdates: Int = 0,
    val unreadReports: Int = 0,
    val unreadReportIds: List<String> = emptyList(),
    val updates: List<LearnerNotificationItem> = emptyList(),
)
data class MarkNotificationsReadInput(
    val category: String? = null,
    val id: String? = null,
    val source: String? = null,
)
data class MarkNotificationsReadResponse(
    val unreadTotal: Int = 0,
    val unreadUpdates: Int = 0,
    val unreadReports: Int = 0,
)
data class Credentials(val email: String, val password: String, val returnSecureToken: Boolean = true)
data class GoogleCredentials(val postBody: String, val requestUri: String = "http://localhost",
    val returnSecureToken: Boolean = true)
data class RankingPhotoVisibility(val shared: Boolean)
data class FirebaseLogin(
    val idToken: String, val refreshToken: String, val expiresIn: Long, val localId: String, val email: String?,
    val needConfirmation: Boolean = false,
)
data class FirebaseRefresh(
    @SerializedName("id_token") val idToken: String,
    @SerializedName("refresh_token") val refreshToken: String,
    @SerializedName("expires_in") val expiresIn: Long,
    @SerializedName("user_id") val userId: String,
)

interface PracticeApi {
    @GET("v1/notes/subjects")
    suspend fun noteSubjects(): List<CustomNoteSubject>

    @GET("v1/notes/builtin-sections")
    suspend fun builtinNoteSections(): Map<String, List<CustomNoteSection>>

    @GET("v1/notes")
    suspend fun notesManifest(): List<NoteVersion>

    @GET("v1/notes/{id}")
    suspend fun noteUpdate(@Path("id") id: String): NoteUpdate

    @GET("v1/app-text")
    suspend fun appText(@Query("version") version: Int): com.google.gson.JsonObject

    @GET("v1/app-release")
    suspend fun appRelease(): AppReleaseResponse

    @GET("v1/me")
    suspend fun account(@Header("Authorization") bearer: String): Account

    @PATCH("v1/me")
    suspend fun updateDisplayName(
        @Header("Authorization") bearer: String,
        @Body input: UpdateDisplayNameRequest,
    ): Account

    @HTTP(method = "DELETE", path = "v1/me", hasBody = true)
    suspend fun deleteAccount(
        @Header("Authorization") bearer: String,
        @Body input: DeleteAccountRequest = DeleteAccountRequest(),
    ): DeleteAccountResponse

    @GET("v1/me/curriculum")
    suspend fun curriculum(@Header("Authorization") bearer: String): CurriculumProfile

    @PUT("v1/me/curriculum")
    suspend fun updateCurriculum(@Header("Authorization") bearer: String, @Body input: UpdateCurriculumRequest): CurriculumProfile

    @Streaming
    @GET("v1/me/profile-photo")
    suspend fun profilePhoto(@Header("Authorization") bearer: String): Response<ResponseBody>

    @Streaming
    @Multipart
    @PUT("v1/me/profile-photo")
    suspend fun uploadProfilePhoto(@Header("Authorization") bearer: String, @Part photo: MultipartBody.Part): Response<ResponseBody>

    @PUT("v1/me/profile-photo/ranking-visibility")
    suspend fun setRankingPhotoVisibility(
        @Header("Authorization") bearer: String, @Header("If-Match") version: String?, @Body visibility: RankingPhotoVisibility,
    ): RankingPhotoVisibility

    @DELETE("v1/me/profile-photo")
    suspend fun removeProfilePhoto(@Header("Authorization") bearer: String)

    @GET("v1/entitlements/me/status")
    suspend fun access(@Header("Authorization") bearer: String): AccountAccess

    @GET("v1/products")
    suspend fun paymentProducts(): List<PaymentProduct>

    @Streaming
    @GET("v1/products/{id}/image")
    suspend fun paymentPackageImage(@Path("id") id: String): ResponseBody

    @GET("v1/payments/references/options")
    suspend fun paymentOptions(@Header("Authorization") bearer: String): PaymentOptions

    @GET("v1/payments/references/notices")
    suspend fun paymentNotices(@Header("Authorization") bearer: String): List<PaymentNotice>

    @POST("v1/payments/references/notices/{id}/seen")
    suspend fun paymentNoticeSeen(@Header("Authorization") bearer: String, @Path("id") id: String)


    @GET("v1/payments/references")
    suspend fun paymentReferences(@Header("Authorization") bearer: String, @Query("offset") offset: Int): PaymentReferencePage

    @POST("v1/payments/references")
    suspend fun submitPaymentReference(@Header("Authorization") bearer: String, @Body input: PaymentReferenceInput): PaymentReference

    @GET("v1/subjects/premium-access")
    suspend fun premiumSubjects(@Header("Authorization") bearer: String): List<PremiumSubject>

    @GET("v1/grammar-notes")
    suspend fun grammarNotes(@Header("Authorization") bearer: String): GrammarCatalog

    @GET("v1/support/context")
    suspend fun support(@Header("Authorization") bearer: String): SupportContext

    @GET("v1/support/faqs")
    suspend fun supportFaqs(@Header("Authorization") bearer: String, @Query("language") language: String): ChatPage<ChatFaq>

    @POST("v1/support/chat")
    suspend fun supportChat(@Header("Authorization") bearer: String,
        @Header("X-Reed-Support-Entry") entry: String, @Body input: ChatInput): ChatTurn

    @GET("v1/support/conversations")
    suspend fun supportConversations(@Header("Authorization") bearer: String): ChatPage<ChatConversation>

    @GET("v1/support/conversations/{id}")
    suspend fun supportConversation(@Header("Authorization") bearer: String, @Path("id") id: String): ChatTranscript

    @DELETE("v1/support/conversations/{id}")
    suspend fun clearSupportConversation(@Header("Authorization") bearer: String, @Path("id") id: String): ChatClear

    @GET("v1/support/usage")
    suspend fun supportUsage(@Header("Authorization") bearer: String): ChatUsage

    @GET("v1/support/tickets")
    suspend fun tickets(@Header("Authorization") bearer: String, @Query("offset") offset: Int): TicketPage

    @POST("v1/support/tickets")
    suspend fun ticket(@Header("Authorization") bearer: String, @Body input: TicketInput): SupportTicket

    @GET("v1/subjects?multiple=true")
    suspend fun subjects(@Header("Authorization") bearer: String, @Query("bank") bank: String? = null): List<Subject>

    @GET("v1/subjects/{id}/topics")
    suspend fun topics(@Header("Authorization") bearer: String, @Path("id") id: String, @Query("bank") bank: String? = null): List<Subject>

    @GET("v1/questions/available-count")
    suspend fun count(@Header("Authorization") bearer: String, @Query("subjectId") subjectId: String,
        @Query("topicIds") topics: String?, @Query("bank") bank: String? = null,
        @Query("quizType") quizType: String? = null, @Query("subsection") subsection: String? = null): Availability

    @GET("v1/practice/pool")
    suspend fun practicePool(
        @Header("Authorization") bearer: String,
        @Query("subjectId") subjectId: String,
        @Query("topicId") topicId: String,
        @Query("bank") bank: String? = null,
        @Query("quizType") quizType: String? = null,
        @Query("subsection") subsection: String? = null,
        @Query("knownVersion") knownVersion: String? = null,
    ): PracticePoolResponse

    @POST("v1/practice/sessions/commit")
    suspend fun commitPractice(
        @Header("Authorization") bearer: String,
        @Body input: PracticeCommitRequest,
    ): LearningSession

    @Streaming
    @GET("v1/practice/revisions/{revisionId}/assets/{assetId}")
    suspend fun revisionImage(
        @Header("Authorization") bearer: String,
        @Path("revisionId") revisionId: String,
        @Path("assetId") assetId: String,
    ): ResponseBody

    @POST("v1/practice/sessions")
    suspend fun start(@Header("Authorization") bearer: String, @Body input: PracticeInput): PracticeSession

    @PUT("v1/practice/sessions/{sessionId}/items/{itemId}/answer")
    suspend fun answer(
        @Header("Authorization") bearer: String,
        @Path("sessionId") sessionId: String,
        @Path("itemId") itemId: String,
        @Body input: AnswerInput,
    ): Grade

    @GET("v1/practice/sessions/{id}/state")
    suspend fun practiceState(@Header("Authorization") bearer: String, @Path("id") id: String): LearningSession

    @POST("v1/practice/sessions/{id}/complete")
    suspend fun finishPractice(@Header("Authorization") bearer: String, @Path("id") id: String): LearningSession

    @GET("v1/learning/active")
    suspend fun active(@Header("Authorization") bearer: String, @Query("mode") mode: Mode): ActiveLearning

    @POST("v1/exams")
    suspend fun startExam(@Header("Authorization") bearer: String, @Body input: LearningInput): LearningSession

    @GET("v1/exams/{id}")
    suspend fun examState(@Header("Authorization") bearer: String, @Path("id") id: String): LearningSession

    @PUT("v1/exams/{id}/answers/{itemId}")
    suspend fun saveExam(@Header("Authorization") bearer: String, @Path("id") id: String, @Path("itemId") itemId: String,
        @Body input: ExamAnswerInput): LearningSession

    @POST("v1/exams/{id}/submit")
    suspend fun submitExam(@Header("Authorization") bearer: String, @Path("id") id: String,
        @Body input: ExamSubmission): LearningSession

    @GET("v1/progress/summary")
    suspend fun summary(@Header("Authorization") bearer: String): LearningSummary

    @GET("v1/progress/subjects")
    suspend fun subjectProgress(@Header("Authorization") bearer: String): List<Breakdown>

    @GET("v1/progress/topics")
    suspend fun topicProgress(@Header("Authorization") bearer: String): List<Breakdown>

    @GET("v1/progress/history")
    suspend fun history(@Header("Authorization") bearer: String, @Query("after") after: String?): LearningPage<SessionRecord>

    @GET("v1/bookmarks")
    suspend fun bookmarks(@Header("Authorization") bearer: String, @Query("subjectId") subjectId: String?,
        @Query("after") after: String?): LearningPage<CollectionQuestion>

    @POST("v1/bookmarks")
    suspend fun bookmark(@Header("Authorization") bearer: String, @Body input: BookmarkInput): BookmarkChange

    @DELETE("v1/bookmarks/{id}")
    suspend fun removeBookmark(@Header("Authorization") bearer: String, @Path("id") id: String): BookmarkChange

    @POST("v1/bookmarks/sessions")
    suspend fun startBookmarks(@Header("Authorization") bearer: String, @Body input: LearningInput): PracticeSession

    @GET("v1/review/wrong-answers")
    suspend fun wrongAnswers(@Header("Authorization") bearer: String, @Query("subjectId") subjectId: String?,
        @Query("topicId") topicId: String?, @Query("after") after: String?): LearningPage<CollectionQuestion>

    @POST("v1/review/sessions")
    suspend fun startReview(@Header("Authorization") bearer: String, @Body input: LearningInput): PracticeSession

    @POST("v1/questions/{questionId}/reports")
    suspend fun report(
        @Header("Authorization") bearer: String, @Path("questionId") questionId: String, @Body input: ReportInput,
    ): LearnerReport

    @GET("v1/me/question-reports")
    suspend fun reports(@Header("Authorization") bearer: String, @Query("after") after: String?): ReportPage

    @GET("v1/me/notifications/summary")
    suspend fun notificationSummary(@Header("Authorization") bearer: String): NotificationSummaryResponse

    @GET("v1/me/notifications")
    suspend fun notifications(@Header("Authorization") bearer: String): NotificationsFeedResponse

    @POST("v1/me/notifications/read")
    suspend fun markNotificationsRead(
        @Header("Authorization") bearer: String,
        @Body input: MarkNotificationsReadInput,
    ): MarkNotificationsReadResponse

    @Streaming
    @GET("v1/practice/sessions/{sessionId}/items/{itemId}/assets/{assetId}")
    suspend fun image(
        @Header("Authorization") bearer: String, @Path("sessionId") sessionId: String,
        @Path("itemId") itemId: String, @Path("assetId") assetId: String,
    ): ResponseBody
}

interface AuthApi {
    @POST("v1/accounts:signInWithPassword")
    suspend fun login(@Query("key") key: String, @Body credentials: Credentials): FirebaseLogin

    @POST("v1/accounts:signUp")
    suspend fun register(@Query("key") key: String, @Body credentials: Credentials): FirebaseLogin

    @POST("v1/accounts:signInWithIdp")
    suspend fun loginWithGoogle(@Query("key") key: String, @Body credentials: GoogleCredentials): FirebaseLogin

    @FormUrlEncoded
    @POST("https://securetoken.googleapis.com/v1/token")
    suspend fun refresh(@Query("key") key: String, @Field("grant_type") grantType: String,
        @Field("refresh_token") refreshToken: String): FirebaseRefresh
}

class SignInRequired : Exception()
class MissingConfiguration : Exception()
class SignInRejected(@get:StringRes val messageRes: Int, cause: Exception) : Exception(cause)

@Singleton
class SessionStore @Inject constructor(
    private val auth: AuthApi, private val practiceApi: PracticeApi, private val savedSignIn: SavedSignIn,
) {
    private data class ActiveSession(val idToken: String, val credentials: SavedCredentials, val refreshAt: Long) {
        fun header() = "Bearer $idToken"
    }

    private val lock = Mutex()
    private var active: ActiveSession? = null

    suspend fun login(email: String, password: String): Account = authenticate(email, password, register = false)

    suspend fun register(email: String, password: String): Account = authenticate(email, password, register = true)

    suspend fun loginWithGoogle(idToken: String): Account = lock.withLock {
        requireConfiguration()
        val encodedToken = URLEncoder.encode(idToken, Charsets.UTF_8.name())
        val login = try {
            auth.loginWithGoogle(BuildConfig.FIREBASE_API_KEY, GoogleCredentials("id_token=$encodedToken&providerId=google.com"))
        } catch (error: HttpException) {
            val message = when (firebaseErrorCode(error)) {
                "EMAIL_EXISTS", "ACCOUNT_EXISTS_WITH_DIFFERENT_CREDENTIAL", "FEDERATED_USER_ID_ALREADY_LINKED" ->
                    R.string.google_sign_in_account_exists
                "USER_DISABLED" -> R.string.sign_in_account_disabled
                "TOO_MANY_ATTEMPTS_TRY_LATER" -> R.string.rate_limited
                else -> if (error.code() == 429) R.string.rate_limited else R.string.google_sign_in_error
            }
            throw SignInRejected(message, error)
        }
        if (login.needConfirmation) throw SignInRejected(R.string.google_sign_in_account_exists, IllegalStateException())
        if (login.idToken.isNullOrBlank() || login.refreshToken.isNullOrBlank() || login.localId.isNullOrBlank()) {
            throw SignInRejected(R.string.google_sign_in_error, IllegalStateException())
        }
        completeSignIn(login, register = false)
    }

    private fun requireConfiguration() {
        if (BuildConfig.FIREBASE_API_KEY.isEmpty() || BuildConfig.FIREBASE_PROJECT_ID.isEmpty() ||
            BuildConfig.API_URL == "https://unconfigured.invalid/") {
            throw MissingConfiguration()
        }
    }

    private fun firebaseErrorCode(error: HttpException): String? = runCatching {
        error.response()?.errorBody()?.use { body ->
            JsonParser.parseReader(body.charStream()).asJsonObject.getAsJsonObject("error")
                .get("message").asString.substringBefore(" :").takeIf { it.matches(Regex("[A-Z_]{1,64}")) }
        }
    }.getOrNull()

    private suspend fun authenticate(email: String, password: String, register: Boolean): Account = lock.withLock {
        requireConfiguration()
        val credentials = Credentials(email.trim(), password)
        val login = try {
            if (register) auth.register(BuildConfig.FIREBASE_API_KEY, credentials)
            else auth.login(BuildConfig.FIREBASE_API_KEY, credentials)
        } catch (error: HttpException) {
            val code = firebaseErrorCode(error)
            if (BuildConfig.DEBUG) Log.i("PracticeSignIn", "Firebase HTTP ${error.code()}, code=${code ?: "unavailable"}")
            val message = when (code) {
                "INVALID_EMAIL" -> if (register) R.string.registration_invalid_email else R.string.check_credentials
                "INVALID_LOGIN_CREDENTIALS", "INVALID_PASSWORD", "EMAIL_NOT_FOUND" -> R.string.check_credentials
                "EMAIL_EXISTS" -> R.string.registration_account_exists
                "WEAK_PASSWORD", "PASSWORD_DOES_NOT_MEET_REQUIREMENTS" -> R.string.registration_weak_password
                "USER_DISABLED" -> R.string.sign_in_account_disabled
                "TOO_MANY_ATTEMPTS_TRY_LATER" -> R.string.rate_limited
                else -> when {
                    error.code() == 429 -> R.string.rate_limited
                    register -> R.string.registration_service_error
                    else -> R.string.sign_in_service_error
                }
            }
            throw SignInRejected(message, error)
        }
        completeSignIn(login, register)
    }

    private suspend fun completeSignIn(login: FirebaseLogin, register: Boolean): Account {
        val account = try {
            confirmAccount(login.idToken)
        } catch (error: HttpException) {
            if (BuildConfig.DEBUG) Log.i("PracticeSignIn", "Backend account HTTP ${error.code()}")
            if (register) throw SignInRejected(R.string.registration_finish_sign_in, error)
            if (error.code() in listOf(400, 401, 403)) throw SignInRejected(R.string.sign_in_account_verification_error, error)
            throw error
        } catch (error: java.io.IOException) {
            if (register) throw SignInRejected(R.string.registration_finish_sign_in, error)
            throw error
        }
        val displayName = account.displayName ?: login.email?.substringBefore('@')?.take(DISPLAY_NAME_MAX_LENGTH)
        val verifiedAccount = account.copy(displayName = displayName)
        activate(login.idToken, login.expiresIn, SavedCredentials(login.refreshToken, login.localId, verifiedAccount))
        return verifiedAccount
    }

    suspend fun restore(): Account? = lock.withLock {
        active?.let { return@withLock it.credentials.account }
        val saved = savedSignIn.read() ?: return@withLock null
        try {
            refresh(saved).credentials.account
        } catch (_: SignInRequired) {
            null
        }
    }

    suspend fun clear() = lock.withLock { clearSession() }

    suspend fun localAccount(): Account? = lock.withLock { active?.credentials?.account ?: savedSignIn.read()?.account }

    suspend fun updateSavedAccount(updated: Account) = lock.withLock {
        val currentActive = active
        if (currentActive != null && currentActive.credentials.account.id == updated.id) {
            val nextCreds = currentActive.credentials.copy(account = updated)
            savedSignIn.save(nextCreds)
            active = currentActive.copy(credentials = nextCreds)
        } else {
            val saved = savedSignIn.read()
            if (saved != null && saved.account.id == updated.id) {
                savedSignIn.save(saved.copy(account = updated))
            }
        }
    }

    suspend fun <T> authorized(ownerId: String? = null, request: suspend (String) -> T): T {
        val session = current(ownerId = ownerId)
        return try {
            request(session.header())
        } catch (error: HttpException) {
            if (error.code() != 401) throw error
            val renewed = current(rejectedToken = session.idToken, ownerId = session.credentials.account.id)
            try {
                request(renewed.header())
            } catch (retry: HttpException) {
                if (retry.code() != 401) throw retry
                lock.withLock { if (active === renewed) clearSession() }
                throw SignInRequired()
            }
        }
    }

    private suspend fun current(rejectedToken: String? = null, ownerId: String? = null): ActiveSession = lock.withLock {
        val session = active
        if (session == null) {
            val saved = savedSignIn.read() ?: throw SignInRequired()
            if (ownerId != null && saved.account.id != ownerId) throw SignInRequired()
            return@withLock refresh(saved)
        }
        if (ownerId != null && session.credentials.account.id != ownerId) throw SignInRequired()
        if (session.idToken != rejectedToken && SystemClock.elapsedRealtime() < session.refreshAt) {
            return@withLock session
        }
        refresh(session.credentials)
    }

    private suspend fun refresh(saved: SavedCredentials): ActiveSession {
        val renewed = try {
            auth.refresh(BuildConfig.FIREBASE_API_KEY, "refresh_token", saved.refreshToken)
        } catch (error: HttpException) {
            if (error.code() !in listOf(400, 401, 403)) throw error
            clearSession()
            throw SignInRequired()
        }
        if (renewed.userId != saved.firebaseUid) {
            clearSession()
            throw SignInRequired()
        }
        val account = try {
            confirmAccount(renewed.idToken)
        } catch (error: HttpException) {
            if (error.code() != 401) throw error
            clearSession()
            throw SignInRequired()
        }
        if (account.id != saved.account.id) {
            clearSession()
            throw SignInRequired()
        }
        val updated = account.copy(displayName = account.displayName ?: saved.account.displayName)
        return activate(renewed.idToken, renewed.expiresIn, saved.copy(refreshToken = renewed.refreshToken, account = updated))
    }

    private suspend fun clearSession() {
        active = null
        savedSignIn.clear()
    }

    private suspend fun confirmAccount(token: String): Account = withTimeoutOrNull(85_000L) {
        for (backoff in listOf(1_000L, 2_000L)) {
            try {
                return@withTimeoutOrNull practiceApi.account("Bearer $token")
            } catch (error: HttpException) {
                if (error.code() !in setOf(502, 503, 504)) throw error
                error.response()?.errorBody()?.close()
                delay(backoff)
            }
        }
        practiceApi.account("Bearer $token")
    } ?: throw SocketTimeoutException("Account verification timed out")

    private suspend fun activate(idToken: String, expiresIn: Long, credentials: SavedCredentials): ActiveSession {
        savedSignIn.save(credentials)
        val refreshAt = SystemClock.elapsedRealtime() + (expiresIn - 30).coerceAtLeast(0) * 1000
        return ActiveSession(idToken, credentials, refreshAt).also { active = it }
    }
}
