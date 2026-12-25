package org.myanmarpractice.app

import androidx.room.withTransaction
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import java.time.Instant
import java.util.UUID
import javax.inject.Inject

data class OfflineRun(val session: LearningSession, val index: Int, val draft: Set<String>)
data class OfflineCollectionItem(val questionId: String, val prompt: String?, val available: Boolean, val mastered: Boolean?)

class OfflinePractice @Inject constructor(
    private val db: LocalDatabase,
    private val gson: Gson,
    private val access: OfflineAccess,
) {
    private val dao = db.offline()
    private val idsType = object : TypeToken<List<String>>() {}.type

    fun answered(owner: String) = dao.answered(owner)

    suspend fun count(owner: String, pack: String, setup: Setup): Int {
        access.require(requireNotNull(dao.pack(owner, pack)))
        return matching(owner, pack, setup).size
    }

    private suspend fun matching(owner: String, pack: String, setup: Setup) =
        dao.questions(owner, pack).filter { it.topicId in setup.topicIds && question(it.payload).matches(setup) }

    suspend fun topics(owner: String, pack: String, past: Boolean = false): List<Subject> {
        val installed = requireNotNull(dao.pack(owner, pack))
        access.require(installed)
        // Apply the current syllabus to packs downloaded before the catalog change.
        val excluded = if (past || installed.schoolGrade != "G12") null else when (installed.subjectName.substringAfterLast(' ')) {
            "Mathematics", "သင်္ချာ" -> 2
            "Economics", "ဘောဂဗေဒ" -> 6
            else -> null
        }
        return dao.questions(owner, pack).map { question(it.payload) }
            .filter { it.pastQuestion == past && (excluded == null || it.topic.chapterNumber != excluded) }
            .groupBy { it.topic.id }.values.map { rows ->
                rows.first().topic.copy(practiceOptions = rows.groupBy { it.practiceType }.map { (type, items) ->
                    PracticeOption(type, items.flatMap { it.practiceTags.orEmpty() }
                        .filter { it.startsWith("subsection:") }.map { it.removePrefix("subsection:") }
                        .filter { it.isNotBlank() }.distinct().sortedWith(compareBy({ it.substringAfterLast('.').toIntOrNull() }, { it })))
                })
            }.sortedBy { it.name }.inChapterOrder()
    }

    suspend fun start(owner: String, packId: String, setup: Setup, count: Int): OfflineRun =
        db.withTransaction {
            val pack = requireNotNull(dao.pack(owner, packId))
            create(owner, pack, matching(owner, packId, setup).shuffled().take(count.coerceIn(1, 50)))
        }

    suspend fun start(owner: String, packId: String, topics: Set<String>, count: Int): OfflineRun =
        db.withTransaction {
            val pack = requireNotNull(dao.pack(owner, packId))
            val rows = dao.questions(owner, packId).filter {
                topics.isEmpty() || it.topicId in topics
            }.shuffled().take(count.coerceIn(1, 50))
            create(owner, pack, rows)
        }

    suspend fun startQuestion(owner: String, questionId: String): OfflineRun = db.withTransaction {
        val row = dao.question(owner, questionId) ?: throw OfflineDataError("QUESTION_UNAVAILABLE")
        create(owner, requireNotNull(dao.pack(owner, row.packId)), listOf(row))
    }

    suspend fun discard(owner: String, id: String) = db.withTransaction {
        val session = dao.session(owner, id) ?: return@withTransaction
        if (session.completedAt != null || dao.items(owner, id).any { it.answeredAt != null }) return@withTransaction
        db.outbox().deletePendingForAggregate(owner, id)
        dao.deleteIncompleteSession(owner, id)
    }

    suspend fun closeAbandoned(owner: String): Boolean = db.withTransaction {
        var finalized = false
        for (session in dao.activeSessions(owner)) {
            val items = dao.items(owner, session.id)
            val lastAnswer = items.mapNotNull { it.answeredAt }.maxOrNull()
            if (lastAnswer != null) {
                val completedAt = lastAnswer.coerceAtLeast(session.startedAt)
                dao.saveSession(session.copy(completedAt = completedAt, draft = "[]"))
                event(owner, session.id, "PRACTICE_COMPLETE", "sessionId" to session.id, "completedAt" to iso(completedAt))
                finalized = true
            } else {
                db.outbox().deletePendingForAggregate(owner, session.id)
                dao.deleteIncompleteSession(owner, session.id)
            }
        }
        finalized
    }

    suspend fun run(owner: String, id: String): OfflineRun = db.withTransaction { view(owned(owner, id)) }

    suspend fun retryMissed(owner: String, id: String): OfflineRun = db.withTransaction {
        val session = owned(owner, id)
        val (pack, rows) = missedQuestions(session, dao.items(owner, id))
            ?: throw OfflineDataError("QUESTION_UNAVAILABLE")
        create(owner, pack, rows)
    }

    private suspend fun missedQuestions(
        session: OfflineSession, items: List<OfflineSessionItem>,
    ): Pair<OfflinePack, List<OfflinePackQuestion>>? {
        if (session.completedAt == null) return null
        val missedIds = items.filter { it.correct != true }.map { it.questionId }.distinct()
        if (missedIds.isEmpty()) return null
        val owner = session.ownerId
        val premiumPack = session.premiumPackId?.let { coveringPack(session, items) ?: return null }
        val candidates = dao.downloadedQuestions(owner, session.subjectId, missedIds).filter {
            if (premiumPack == null) it.packId.isChapterPack() && !it.packId.isPremiumPack() else it.packId == premiumPack.id
        }
        val byQuestion = candidates.distinctBy { it.questionId }.associateBy { it.questionId }
        val rows = missedIds.mapNotNull(byQuestion::get)
        val first = rows.firstOrNull() ?: return null
        val pack = premiumPack ?: requireNotNull(dao.pack(owner, first.packId))
        return pack to rows
    }

    suspend fun draft(owner: String, id: String, itemId: String, selected: Set<String>): OfflineRun = db.withTransaction {
        val session = owned(owner, id)
        val rows = dao.items(owner, id)
        ensureReadable(session, rows)
        val item = rows.getOrNull(session.currentIndex)
        if (session.completedAt == null && item?.id == itemId && item.answeredAt == null) {
            dao.saveSession(session.copy(draft = gson.toJson(selected)))
        }
        view(owned(owner, id))
    }

    suspend fun answer(owner: String, id: String, itemId: String, text: String? = null): OfflineRun = db.withTransaction {
        val session = owned(owner, id)
        val rows = dao.items(owner, id)
        val pack = ensureReadable(session, rows)
        val item = rows.getOrNull(session.currentIndex)
        if (session.completedAt == null && item?.id == itemId && item.answeredAt == null) {
            val selected = if (text != null) listOf(question(item.payload).blankChoice(text)) else ids(session.draft)
            val correct = question(item.payload).correct(selected)
            val now = (pack?.let(access::startedAt) ?: System.currentTimeMillis()).coerceAtLeast(session.startedAt)
            dao.saveSessionItem(item.copy(selected = gson.toJson(selected), correct = correct, answeredAt = now))
            dao.saveSession(session.copy(draft = "[]"))
            event(owner, id, "PRACTICE_ANSWER", "sessionId" to id, "itemId" to itemId,
                "optionIds" to selected, "answeredAt" to iso(now))
        }
        view(owned(owner, id))
    }

    suspend fun jump(owner: String, id: String, index: Int): OfflineRun = db.withTransaction {
        val session = owned(owner, id)
        val items = dao.items(owner, id)
        ensureReadable(session, items)
        if (session.completedAt == null && index in items.indices && items[session.currentIndex].answeredAt != null) {
            dao.saveSession(session.copy(currentIndex = index, draft = "[]"))
        }
        view(owned(owner, id))
    }

    suspend fun finish(owner: String, id: String): OfflineRun = db.withTransaction {
        val session = owned(owner, id)
        if (session.completedAt == null) {
            val lastAnswer = dao.items(owner, id).mapNotNull { it.answeredAt }.maxOrNull() ?: session.startedAt
            val now = System.currentTimeMillis().coerceAtLeast(lastAnswer)
            dao.saveSession(session.copy(completedAt = now, draft = "[]"))
            event(owner, id, "PRACTICE_COMPLETE", "sessionId" to id, "completedAt" to iso(now))
        }
        view(owned(owner, id))
    }

    suspend fun bookmark(owner: String, questionId: String, bookmarked: Boolean) = db.withTransaction {
        val previous = dao.bookmarkStates(owner, listOf(questionId)).firstOrNull()
        val event = event(owner, questionId, "BOOKMARK_SET", "questionId" to questionId, "bookmarked" to bookmarked)
        dao.saveBookmark(OfflineBookmark(owner, questionId, bookmarked, event, previous?.serverBookmarked))
    }

    suspend fun mirrorBookmark(owner: String, change: BookmarkChange) = db.withTransaction {
        val previous = dao.bookmarkStates(owner, listOf(change.questionId)).firstOrNull()
        if (previous?.pendingEventId != null) {
            dao.saveBookmark(previous.copy(serverBookmarked = change.bookmarked))
        } else {
            if (change.bookmarked) dao.saveBookmark(OfflineBookmark(owner, change.questionId, true, null, true))
            else dao.removeServerBookmark(owner, change.questionId)
        }
    }

    suspend fun history(owner: String, offset: Int): LearningPage<SessionRecord> {
        val sessions = dao.history(owner, 21, offset)
        val rows = sessions.take(20).map { (local, total, answered, correct) ->
            val finished = local.completedAt
            SessionRecord(local.id, Mode.PRACTICE, Subject(local.subjectId, local.subjectName), iso(local.startedAt),
                finished?.let(::iso), if (finished == null) SessionStatus.ACTIVE else SessionStatus.COMPLETED, total, answered,
                correct.takeIf { finished != null }, if (finished != null && total > 0) correct.toDouble() / total else null,
                finished?.let { elapsedSeconds(local.startedAt, it) })
        }
        return LearningPage(rows, if (sessions.size > 20) (offset + 20).toString() else null)
    }

    suspend fun collection(owner: String, review: Boolean, offset: Int): LearningPage<OfflineCollectionItem> {
        val rows = if (review) {
            dao.review(owner, 21, offset).map {
                val current = accessibleQuestion(owner, it.questionId)
                val content = question(it.payload)
                OfflineCollectionItem(it.questionId, content.prompt.takeIf { !content.isPremium || current != null },
                    current != null, it.correct == true)
            }
        } else {
            dao.bookmarks(owner, 21, offset).map {
                val current = accessibleQuestion(owner, it.questionId)
                OfflineCollectionItem(it.questionId, current?.let { row -> question(row.payload).prompt }, current != null, null)
            }
        }
        return LearningPage(rows.take(20), if (rows.size > 20) (offset + 20).toString() else null)
    }

    suspend fun asset(owner: String, sessionId: String, itemId: String, assetId: String): String? {
        val rows = dao.items(owner, sessionId)
        val session = owned(owner, sessionId)
        if (!readable(session, rows)) return null
        val item = rows.find { it.id == itemId } ?: return null
        val content = question(item.payload)
        return if (content.image?.id == assetId) item.stemAsset else item.explanationAsset.takeIf {
            content.explanationImage?.id == assetId && (item.answeredAt != null || session.completedAt != null)
        }
    }

    private suspend fun create(owner: String, pack: OfflinePack, rows: List<OfflinePackQuestion>): OfflineRun {
        if (rows.isEmpty()) throw OfflineDataError("QUESTION_UNAVAILABLE")
        access.require(pack)
        val session = OfflineSession(owner, uuid(), pack.subjectId, pack.subjectName, access.startedAt(pack),
            premiumPackId = pack.id.takeIf { it.isPremiumPack() })
        val items = rows.mapIndexed { position, row ->
            val content = question(row.payload)
            OfflineSessionItem(owner, session.id, uuid(), position, row.questionId, row.revisionId, row.payload,
                content.image?.checksum, content.explanationImage?.checksum)
        }
        dao.addSession(session)
        dao.addSessionItems(items)
        val authorization = buildList {
            pack.authorizationToken?.let { add("accessToken" to it) }
        }
        event(owner, session.id, "PRACTICE_START", "sessionId" to session.id, "subjectId" to session.subjectId,
            "startedAt" to iso(session.startedAt), "items" to items.map { mapOf("itemId" to it.id, "revisionId" to it.revisionId) },
            *authorization.toTypedArray())
        return view(session)
    }

    private suspend fun event(owner: String, aggregate: String, type: String, vararg fields: Pair<String, Any>): String {
        val id = uuid()
        val payload = linkedMapOf<String, Any>("type" to type, "eventId" to id).apply { putAll(fields) }
        val outbox = db.outbox()
        outbox.store(OutboxEntry(owner, id, type, gson.toJson(payload), System.currentTimeMillis(), aggregate,
            localOrder = outbox.nextOrder(owner)))
        return id
    }

    private suspend fun view(local: OfflineSession): OfflineRun {
        val rows = dao.items(local.ownerId, local.id)
        val readable = readable(local, rows)
        if (!readable && local.completedAt == null) throw OfflineDataError("PREMIUM_OFFLINE_LOCKED")
        val visibleRows = rows.takeIf { readable }.orEmpty()
        val marked = dao.bookmarkStates(local.ownerId, rows.map { it.questionId })
            .filter { it.bookmarked }.map { it.questionId }.toSet()
        val items = visibleRows.map { item ->
            val content = question(item.payload)
            LearningItem(item.id, item.position, content.question(), item.answeredAt != null, false, ids(item.selected),
                item.questionId in marked, if (item.answeredAt != null || local.completedAt != null) content.feedback(item.correct) else null)
        }
        val result = local.completedAt?.let { finished ->
            val answered = rows.count { it.answeredAt != null }
            val correct = rows.count { it.correct == true }
            LearningResult(rows.size, answered, correct, answered - correct, rows.size - answered,
                correct.toDouble() / rows.size, elapsedSeconds(local.startedAt, finished), correct)
        }
        val session = LearningSession(local.id, Mode.PRACTICE, Subject(local.subjectId, local.subjectName),
            iso(local.startedAt), null, iso(System.currentTimeMillis()),
            if (result == null) SessionStatus.ACTIVE else SessionStatus.COMPLETED, items, result, accessLocked = !readable,
            retryQuestionCount = if (readable && result != null) missedQuestions(local, rows)?.second?.size ?: 0 else 0)
        return OfflineRun(session, local.currentIndex, ids(local.draft).toSet())
    }

    suspend fun currentAccess(owner: String, sessionId: String): Long {
        val session = owned(owner, sessionId)
        val rows = dao.items(owner, sessionId)
        if (session.premiumPackId == null) return if (freeChapterRows(rows)) Long.MAX_VALUE else 0
        return coveringPack(session, rows)?.let(access::remaining) ?: 0
    }

    private suspend fun accessibleQuestion(owner: String, question: String): OfflinePackQuestion? {
        val row = dao.question(owner, question) ?: return null
        return row.takeIf { (dao.pack(owner, row.packId)?.let(access::remaining) ?: 0) > 0 }
    }

    private suspend fun coveringPack(session: OfflineSession, rows: List<OfflineSessionItem>): OfflinePack? {
        val id = session.premiumPackId ?: return null
        val pack = dao.pack(session.ownerId, id) ?: return null
        if (access.remaining(pack) <= 0) return null
        val revisions = dao.questions(session.ownerId, id).mapTo(mutableSetOf()) { it.revisionId }
        return pack.takeIf { rows.all { row -> row.revisionId in revisions } }
    }

    private suspend fun readable(session: OfflineSession, rows: List<OfflineSessionItem>) =
        if (session.premiumPackId == null) freeChapterRows(rows) else coveringPack(session, rows) != null

    private fun freeChapterRows(rows: List<OfflineSessionItem>) =
        rows.all { question(it.payload).topic.chapterNumber == 1 }

    private suspend fun ensureReadable(session: OfflineSession, rows: List<OfflineSessionItem>): OfflinePack? {
        if (session.premiumPackId == null) {
            if (!freeChapterRows(rows)) throw OfflineDataError("PREMIUM_OFFLINE_LOCKED")
            return null
        }
        return coveringPack(session, rows) ?: throw OfflineDataError("PREMIUM_OFFLINE_LOCKED")
    }

    private suspend fun owned(owner: String, id: String) = requireNotNull(dao.session(owner, id))
    private fun question(payload: String) = gson.fromJson(payload, OfflineQuestion::class.java)
    private fun ids(json: String): List<String> = gson.fromJson(json, idsType)
    private fun iso(millis: Long) = Instant.ofEpochMilli(millis).toString()
    private fun elapsedSeconds(start: Long, finish: Long) = ((finish - start) / 1000).coerceIn(0, Int.MAX_VALUE.toLong()).toInt()
    private fun uuid() = UUID.randomUUID().toString()
}
