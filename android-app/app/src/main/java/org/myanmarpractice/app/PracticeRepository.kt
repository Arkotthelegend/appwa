package org.myanmarpractice.app

import android.database.SQLException
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import javax.inject.Inject

class PracticeRepository @Inject constructor(
    private val api: PracticeApi,
    private val sessions: SessionStore,
    private val database: LocalDatabase,
) {
    suspend fun signIn(email: String, password: String) = sessions.login(email, password)
    suspend fun register(email: String, password: String) = sessions.register(email, password)
    suspend fun restoreSignIn() = sessions.restore()
    suspend fun localAccount() = sessions.localAccount()
    suspend fun access(owner: String) = sessions.authorized(owner) { api.access(it) }
    suspend fun paymentProducts() = api.paymentProducts()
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
    }

    suspend fun subjects() = sessions.authorized { api.subjects(it) }
    suspend fun topics(subjectId: String) = sessions.authorized { api.topics(it, subjectId) }
    suspend fun count(setup: Setup) = sessions.authorized {
        api.count(it, requireNotNull(setup.subject).id, setup.topicIds.joinToString(",").ifEmpty { null },
            setup.difficulties.joinToString(",") { value -> value.name }.ifEmpty { null }).count
    }

    suspend fun start(ownerId: String, input: LearningInput, source: Screen): LearningSession {
        val session = sessions.authorized(ownerId) {
            when (source) {
                Screen.Bookmarks -> api.startBookmarks(it, input)
                Screen.Review -> api.startReview(it, input)
                else -> api.start(it, PracticeInput(input.subjectId, input.requestId, input.questionCount,
                    input.topicIds, input.difficulties, retrySessionId = input.retrySessionId))
            }
        }
        return session(Mode.PRACTICE, session.id)
    }

    suspend fun answer(sessionId: String, itemId: String, optionIds: List<String>) =
        sessions.authorized { api.answer(it, sessionId, itemId, AnswerInput(optionIds)) }

    suspend fun startExam(input: LearningInput) = sessions.authorized { api.startExam(it, input) }
    suspend fun active(mode: Mode) = sessions.authorized { api.active(it, mode).session }
    suspend fun session(mode: Mode, id: String) = sessions.authorized {
        if (mode == Mode.EXAM) api.examState(it, id) else api.practiceState(it, id)
    }
    suspend fun finish(mode: Mode, id: String) = sessions.authorized {
        if (mode == Mode.EXAM) api.submitExam(it, id) else api.finishPractice(it, id)
    }
    suspend fun saveExam(id: String, itemId: String, input: ExamAnswerInput) =
        sessions.authorized { api.saveExam(it, id, itemId, input) }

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

    suspend fun image(sessionId: String, itemId: String, assetId: String): Bitmap? =
        withContext(Dispatchers.IO) {
            sessions.authorized { api.image(it, sessionId, itemId, assetId) }.use { body ->
                if (body.contentLength() !in 1L..262144L || body.contentType()?.toString() != "image/webp") null
                else BitmapFactory.decodeStream(body.byteStream())
            }
        }
}
