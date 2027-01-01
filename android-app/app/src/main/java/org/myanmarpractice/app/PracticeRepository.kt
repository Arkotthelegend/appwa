package org.myanmarpractice.app

import android.database.SQLException
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.ResponseBody
import retrofit2.HttpException
import retrofit2.Response
import java.io.IOException
import javax.inject.Inject

class PracticeRepository @Inject constructor(
    private val api: PracticeApi,
    private val sessions: SessionStore,
    private val database: LocalDatabase,
    private val poolStore: PracticePoolStore,
) {
    private val packageImages = LruCache<String, Bitmap>(8)
    suspend fun signIn(email: String, password: String) = sessions.login(email, password)
    suspend fun signInWithGoogle(idToken: String) = sessions.loginWithGoogle(idToken)
    suspend fun register(email: String, password: String) = sessions.register(email, password)
    suspend fun restoreSignIn() = sessions.restore()
    suspend fun localAccount() = sessions.localAccount()
    suspend fun profilePhoto(owner: String): ProfilePhoto? = try {
        sessions.authorized(owner) { api.profilePhoto(it).decodeProfilePhoto() }
    } catch (error: HttpException) {
        if (error.code() != 404) throw error
        error.response()?.errorBody()?.close()
        null
    }

    suspend fun uploadProfilePhoto(owner: String, photo: ByteArray): ProfilePhoto {
        val part = MultipartBody.Part.createFormData("photo", "profile.jpg", photo.toRequestBody("image/jpeg".toMediaType()))
        return sessions.authorized(owner) { api.uploadProfilePhoto(it, part).decodeProfilePhoto() }
    }

    suspend fun removeProfilePhoto(owner: String) = sessions.authorized(owner) { api.removeProfilePhoto(it) }

    suspend fun setRankingPhotoVisibility(owner: String, photo: ProfilePhoto, shared: Boolean) = sessions.authorized(owner) {
        val result = api.setRankingPhotoVisibility(it, photo.version, RankingPhotoVisibility(shared))
        photo.copy(shared = result.shared)
    }

    private suspend fun Response<ResponseBody>.decodeProfilePhoto(): ProfilePhoto {
        if (!isSuccessful) throw HttpException(this)
        val body = body() ?: throw IOException("Missing profile photo response")
        val bitmap = body.use {
            withContext(Dispatchers.IO) {
                BitmapFactory.decodeStream(it.byteStream()) ?: throw IOException("Invalid profile photo response")
            }
        }
        val headers = headers()
        return ProfilePhoto(bitmap, headers["X-Reed-Photo-Shared"] == "true", headers["ETag"])
    }

    suspend fun access(owner: String) = sessions.authorized(owner) { api.access(it) }
    suspend fun appRelease() = api.appRelease()
    suspend fun paymentProducts() = api.paymentProducts()
    suspend fun paymentPackageImage(product: PaymentProduct): Bitmap? {
        val key = "${product.id}:${product.version}"
        packageImages.get(key)?.let { return it }
        return try {
            api.paymentPackageImage(product.id).use { body ->
                withContext(Dispatchers.IO) { BitmapFactory.decodeStream(body.byteStream()) }
                    ?.also { packageImages.put(key, it) }
            }
        } catch (error: HttpException) {
            error.response()?.errorBody()?.close()
            null
        } catch (_: IOException) {
            null
        }
    }
    suspend fun paymentOptions(owner: String) = sessions.authorized(owner) { api.paymentOptions(it) }
    suspend fun paymentNotices(owner: String) = sessions.authorized(owner) { api.paymentNotices(it) }
    suspend fun paymentNoticeSeen(owner: String, id: String) = sessions.authorized(owner) { api.paymentNoticeSeen(it, id) }
    suspend fun paymentReferences(owner: String, offset: Int = 0) = sessions.authorized(owner) { api.paymentReferences(it, offset) }
    suspend fun submitPaymentReference(owner: String, input: PaymentReferenceInput) = sessions.authorized(owner) {
        api.submitPaymentReference(it, input)
    }
    suspend fun premiumSubjects() = sessions.authorized { api.premiumSubjects(it) }
    suspend fun support(owner: String) = sessions.authorized(owner) { api.support(it) }
    suspend fun supportFaqs(owner: String, language: String) = sessions.authorized(owner) { api.supportFaqs(it, language).items }
    suspend fun supportChat(owner: String, entry: String, input: ChatInput) = sessions.authorized(owner) {
        api.supportChat(it, entry, input)
    }
    suspend fun supportConversations(owner: String) = sessions.authorized(owner) { api.supportConversations(it).items }
    suspend fun supportConversation(owner: String, id: String) = sessions.authorized(owner) { api.supportConversation(it, id) }
    suspend fun clearSupportConversation(owner: String, id: String) = sessions.authorized(owner) { api.clearSupportConversation(it, id) }
    suspend fun supportUsage(owner: String) = sessions.authorized(owner) { api.supportUsage(it) }
    suspend fun tickets(owner: String, offset: Int = 0) = sessions.authorized(owner) { api.tickets(it, offset) }
    suspend fun ticket(owner: String, input: TicketInput) = sessions.authorized(owner) { api.ticket(it, input) }

    suspend fun signOut(ownerId: String) {
        sessions.clear()
        try {
            database.cache().clear(ownerId)
        } catch (_: SQLException) {
            // The scheduled cleanup still expires this account's cache.
        }
        try {
            poolStore.clearOwner(ownerId)
        } catch (_: SQLException) {
            // The scheduled cleanup still expires this account's cache.
        }
    }

    suspend fun deleteAccount(ownerId: String) {
        sessions.authorized(ownerId) { api.deleteAccount(it) }
    }

    suspend fun updateDisplayName(ownerId: String, displayName: String): Account {
        val account = sessions.authorized(ownerId) {
            api.updateDisplayName(it, UpdateDisplayNameRequest(displayName))
        }
        val current = sessions.localAccount() ?: Account(ownerId, displayName)
        val updated = current.copy(
            displayName = account.displayName ?: displayName,
            schoolGrade = account.schoolGrade ?: current.schoolGrade,
            subjectCombination = account.subjectCombination ?: current.subjectCombination,
            curriculumUpdatedAt = account.curriculumUpdatedAt ?: current.curriculumUpdatedAt,
            curriculumRequired = account.curriculumRequired,
        )
        sessions.updateSavedAccount(updated)
        return updated
    }

    suspend fun updateCurriculum(ownerId: String, grade: SchoolGrade, combination: SubjectCombination): Account {
        val profile = sessions.authorized(ownerId) {
            api.updateCurriculum(it, UpdateCurriculumRequest(grade.wire, combination.wire))
        }
        val current = sessions.localAccount() ?: Account(ownerId, null)
        val updated = current.copy(
            schoolGrade = profile.schoolGrade ?: grade.wire,
            subjectCombination = profile.subjectCombination ?: combination.wire,
            curriculumUpdatedAt = profile.curriculumUpdatedAt,
            curriculumRequired = profile.curriculumRequired,
        )
        sessions.updateSavedAccount(updated)
        return updated
    }

    suspend fun subjects(bank: String? = null) = sessions.authorized { api.subjects(it, bank) }
    suspend fun topics(subjectId: String, bank: String? = null) =
        sessions.authorized { api.topics(it, subjectId, bank) }.inChapterOrder()
    suspend fun count(setup: Setup) = sessions.authorized {
        api.count(it, requireNotNull(setup.subject).id, setup.topicIds.joinToString(",").ifEmpty { null },
            setup.bank, setup.quizType, setup.subsection)
    }

    suspend fun start(ownerId: String, input: LearningInput, source: Screen): LearningSession {
        val session = sessions.authorized(ownerId) {
            when (source) {
                Screen.Bookmarks -> api.startBookmarks(it, input)
                Screen.Review -> api.startReview(it, input)
                else -> api.start(it, PracticeInput(input.subjectId, input.requestId, input.questionCount,
                    input.topicIds, retrySessionId = input.retrySessionId, bank = input.bank,
                    quizType = input.quizType, subsection = input.subsection))
            }
        }
        return session(Mode.PRACTICE, session.id)
    }

    suspend fun answer(sessionId: String, itemId: String, optionIds: List<String>, text: String? = null) =
        sessions.authorized { api.answer(it, sessionId, itemId, AnswerInput(optionIds.takeIf { text == null }, text)) }

    suspend fun startExam(input: LearningInput) = sessions.authorized { api.startExam(it, input) }
    suspend fun active(mode: Mode) = sessions.authorized { api.active(it, mode).session }
    suspend fun session(mode: Mode, id: String) = sessions.authorized {
        if (mode == Mode.EXAM) api.examState(it, id) else api.practiceState(it, id)
    }
    suspend fun finish(mode: Mode, id: String, submission: ExamSubmission = ExamSubmission(emptyList())) = retryTransient {
        sessions.authorized { if (mode == Mode.EXAM) api.submitExam(it, id, submission) else api.finishPractice(it, id) }
    }
    suspend fun saveExam(id: String, itemId: String, input: ExamAnswerInput) =
        retryTransient { sessions.authorized { api.saveExam(it, id, itemId, input) } }

    suspend fun summary() = sessions.authorized { api.summary(it) }
    suspend fun subjectProgress() = sessions.authorized { api.subjectProgress(it) }
    suspend fun topicProgress() = sessions.authorized { api.topicProgress(it) }
    suspend fun history(after: String?) = sessions.authorized { api.history(it, after) }

    suspend fun collection(review: Boolean, subjectId: String?, topicId: String?, after: String?) = sessions.authorized {
        if (review) api.wrongAnswers(it, subjectId, topicId, after) else api.bookmarks(it, subjectId, after)
    }
    suspend fun setBookmark(questionId: String, bookmarked: Boolean) = sessions.authorized {
        if (bookmarked) api.bookmark(it, BookmarkInput(questionId)) else api.removeBookmark(it, questionId)
    }

    suspend fun report(questionId: String, revisionId: String, reason: ReportReason, details: String?) =
        sessions.authorized { api.report(it, questionId, ReportInput(revisionId, reason.name, details)) }

    suspend fun reports(after: String?) = sessions.authorized { api.reports(it, after) }
    suspend fun notificationSummary(owner: String) = sessions.authorized(owner) { api.notificationSummary(it) }
    suspend fun notifications(owner: String) = sessions.authorized(owner) { api.notifications(it) }
    suspend fun markNotificationsRead(owner: String, input: MarkNotificationsReadInput) =
        sessions.authorized(owner) { api.markNotificationsRead(it, input) }
    suspend fun grammarNotes(owner: String) = sessions.authorized(owner) { api.grammarNotes(it) }

    suspend fun practicePool(
        ownerId: String,
        subjectId: String,
        topicId: String,
        bank: String? = null,
        quizType: String? = null,
        subsection: String? = null,
        knownVersion: String? = null,
    ) = sessions.authorized(ownerId) {
        api.practicePool(it, subjectId, topicId, bank, quizType, subsection, knownVersion)
    }

    suspend fun commitPractice(ownerId: String, request: PracticeCommitRequest) = retryTransient {
        sessions.authorized(ownerId) { api.commitPractice(it, request) }
    }

    suspend fun revisionImage(ownerId: String, revisionId: String, assetId: String): Bitmap? =
        withContext(Dispatchers.IO) {
            poolStore.readCachedAsset(ownerId, assetId)?.let { return@withContext it }
            sessions.authorized(ownerId) { api.revisionImage(it, revisionId, assetId) }.use { body ->
                if (body.contentType()?.toString() != "image/webp") return@use null
                val length = body.contentLength()
                if (length > MAX_PRACTICE_ASSET_BYTES.toLong() || length == 0L) return@use null
                val bytes = body.bytes()
                if (bytes.size !in 1..MAX_PRACTICE_ASSET_BYTES) return@use null
                poolStore.writeCachedAsset(ownerId, assetId, bytes)
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            }
        }

    suspend fun image(sessionId: String, itemId: String, assetId: String): Bitmap? =
        withContext(Dispatchers.IO) {
            sessions.authorized { api.image(it, sessionId, itemId, assetId) }.use { body ->
                if (body.contentLength() !in 1L..262144L || body.contentType()?.toString() != "image/webp") null
                else BitmapFactory.decodeStream(body.byteStream())
            }
        }
}
