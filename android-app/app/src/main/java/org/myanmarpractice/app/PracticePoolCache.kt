package org.myanmarpractice.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.room.Dao
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Upsert
import androidx.room.withTransaction
import com.google.gson.Gson
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.text.Normalizer
import java.time.Instant
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.random.Random

private val poolAssetUuid = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
internal const val MAX_PRACTICE_ASSET_BYTES = 262_144

@Entity(
    primaryKeys = ["ownerId", "scopeKey"],
    indices = [Index("ownerId", "topicId"), Index("lastUsedAt")],
)
data class CachedPracticeScope(
    val ownerId: String,
    val scopeKey: String,
    val subjectId: String,
    val subjectName: String,
    val topicId: String,
    val topicName: String,
    val chapterNumber: Int?,
    val bank: String?,
    val quizType: String?,
    val subsection: String?,
    val version: String,
    val topicVersion: String,
    val questionCount: Int,
    val cachedAt: Long,
    val lastUsedAt: Long,
)

@Entity(
    primaryKeys = ["ownerId", "scopeKey", "revisionId"],
    foreignKeys = [
        ForeignKey(
            entity = CachedPracticeScope::class,
            parentColumns = ["ownerId", "scopeKey"],
            childColumns = ["ownerId", "scopeKey"],
            onDelete = ForeignKey.CASCADE,
        ),
    ],
    indices = [Index("ownerId", "scopeKey", "position"), Index("ownerId", "revisionId")],
)
data class CachedPracticeQuestion(
    val ownerId: String,
    val scopeKey: String,
    val revisionId: String,
    val questionId: String,
    val position: Int,
    val payloadJson: String,
    val lastPracticedAt: Long = 0L,
)

@Entity(
    primaryKeys = ["ownerId", "sessionId"],
    indices = [Index("ownerId", "createdAt")],
)
data class PendingPracticeCommit(
    val ownerId: String,
    val sessionId: String,
    val subjectId: String,
    val payloadJson: String,
    val createdAt: Long,
    val attemptCount: Int = 0,
)

@Dao
interface PracticePoolDao {
    @Query("SELECT * FROM CachedPracticeScope WHERE ownerId = :ownerId AND scopeKey = :scopeKey")
    suspend fun scope(ownerId: String, scopeKey: String): CachedPracticeScope?

    @Upsert
    suspend fun saveScope(scope: CachedPracticeScope)

    @Query("UPDATE CachedPracticeScope SET topicVersion = :topicVersion, lastUsedAt = :lastUsedAt WHERE ownerId = :ownerId AND scopeKey = :scopeKey")
    suspend fun touchScope(ownerId: String, scopeKey: String, topicVersion: String, lastUsedAt: Long)

    @Query("SELECT * FROM CachedPracticeQuestion WHERE ownerId = :ownerId AND scopeKey = :scopeKey ORDER BY position")
    suspend fun questions(ownerId: String, scopeKey: String): List<CachedPracticeQuestion>

    @Query("SELECT * FROM CachedPracticeQuestion WHERE ownerId = :ownerId AND revisionId IN (:revisionIds)")
    suspend fun questionsByRevisions(ownerId: String, revisionIds: List<String>): List<CachedPracticeQuestion>

    @Query("DELETE FROM CachedPracticeQuestion WHERE ownerId = :ownerId AND scopeKey = :scopeKey")
    suspend fun clearScopeQuestions(ownerId: String, scopeKey: String)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertQuestions(rows: List<CachedPracticeQuestion>)

    @Query("UPDATE CachedPracticeQuestion SET lastPracticedAt = :practicedAt WHERE ownerId = :ownerId AND revisionId IN (:revisionIds)")
    suspend fun markPracticed(ownerId: String, revisionIds: List<String>, practicedAt: Long)

    @Query("DELETE FROM CachedPracticeScope WHERE lastUsedAt < :cutoff")
    suspend fun pruneUnusedScopes(cutoff: Long)

    @Query("DELETE FROM CachedPracticeScope WHERE ownerId = :ownerId")
    suspend fun clearOwnerScopes(ownerId: String)

    @Upsert
    suspend fun savePendingCommit(commit: PendingPracticeCommit)

    @Query("SELECT * FROM PendingPracticeCommit WHERE ownerId = :ownerId ORDER BY createdAt ASC")
    suspend fun pendingCommits(ownerId: String): List<PendingPracticeCommit>

    @Query("DELETE FROM PendingPracticeCommit WHERE ownerId = :ownerId AND sessionId = :sessionId")
    suspend fun deletePendingCommit(ownerId: String, sessionId: String)

    @Query("UPDATE PendingPracticeCommit SET attemptCount = attemptCount + 1 WHERE ownerId = :ownerId AND sessionId = :sessionId")
    suspend fun incrementCommitAttempt(ownerId: String, sessionId: String)

    @Query("DELETE FROM PendingPracticeCommit WHERE ownerId = :ownerId")
    suspend fun clearOwnerCommits(ownerId: String)
}

internal fun practiceScopeKey(
    subjectId: String,
    topicId: String,
    bank: String?,
    quizType: String?,
    subsection: String?,
): String {
    val bankPart = bank ?: ""
    val typePart = quizType ?: ""
    val sectionPart = subsection?.let { "S:$it" } ?: "ALL"
    return "$subjectId|$topicId|$bankPart|$typePart|$sectionPart"
}

internal fun normalizeBlankAnswer(text: String): String =
    Normalizer.normalize(text, Normalizer.Form.NFC)
        .trim()
        .lowercase()
        .replace(Regex("\\s+"), " ")
        .trimEnd('.', '!', '?')
        .trim()

internal data class LocalGradeResult(
    val isCorrect: Boolean,
    val selectedOptionIds: List<String>,
    val correctOptionIds: List<String>,
    val explanation: String,
    val explanationImage: Diagram?,
    val typedText: String? = null,
)

internal fun PoolQuestion.grade(selectedOptionIds: List<String>, typedText: String?): LocalGradeResult {
    val correctIds = options.filter { it.isCorrect }.map { it.id }
    require(correctIds.isNotEmpty()) { "Question has no correct option" }
    if (fillBlank) {
        val raw = requireNotNull(typedText) { "Blank answer text required" }.trim()
        require(raw.isNotEmpty()) { "Blank answer text required" }
        val normalized = normalizeBlankAnswer(raw)
        val matched = options.firstOrNull { it.isCorrect && normalizeBlankAnswer(it.text) == normalized }
        val recordedId = (matched ?: options.firstOrNull { !it.isCorrect })?.id
            ?: throw IllegalStateException("Invalid answer key")
        return LocalGradeResult(
            isCorrect = matched != null,
            selectedOptionIds = listOf(recordedId),
            correctOptionIds = correctIds,
            explanation = explanation,
            explanationImage = explanationImage,
            typedText = raw,
        )
    }
    val multiple = type == "MULTIPLE_CHOICE"
    require(selectedOptionIds.isNotEmpty()) { "Choose an option" }
    val distinct = selectedOptionIds.distinct()
    require(distinct.size == selectedOptionIds.size) { "Duplicate option" }
    require(multiple || distinct.size == 1) { "Choose one option" }
    require(distinct.all { id -> options.any { it.id == id } }) { "Foreign option" }
    val correct = distinct.size == correctIds.size && correctIds.all { it in distinct }
    return LocalGradeResult(
        isCorrect = correct,
        selectedOptionIds = distinct,
        correctOptionIds = correctIds,
        explanation = explanation,
        explanationImage = explanationImage,
    )
}

internal fun selectQuestionsForSession(
    rows: List<CachedPracticeQuestion>,
    count: Int,
    random: Random = Random.Default,
): List<CachedPracticeQuestion> {
    if (count <= 0 || rows.isEmpty()) return emptyList()
    return rows.groupBy { it.lastPracticedAt }
        .toSortedMap()
        .values
        .flatMap { bucket -> bucket.shuffled(random) }
        .take(count)
}

internal data class LocalPracticeItemEntry(
    val itemId: String,
    val revisionId: String,
    val questionId: String,
    val optionIds: List<String>? = null,
    val text: String? = null,
    val isCorrect: Boolean? = null,
    val answeredAt: String? = null,
)

internal data class ActiveLocalPractice(
    val ownerId: String,
    val sessionId: String,
    val subjectId: String,
    val subjectName: String,
    val startedAt: String,
    val startedAtMs: Long,
    val items: List<LocalPracticeItemEntry>,
) {
    val answeredCount: Int get() = items.count { it.answeredAt != null }

    fun recordAnswer(itemId: String, grade: LocalGradeResult, answeredAtIso: String): ActiveLocalPractice =
        copy(
            items = items.map { entry ->
                if (entry.itemId != itemId) entry
                else entry.copy(
                    optionIds = if (grade.typedText != null) null else grade.selectedOptionIds,
                    text = grade.typedText,
                    isCorrect = grade.isCorrect,
                    answeredAt = answeredAtIso,
                )
            },
        )

    fun toCommitRequest(completedAtIso: String): PracticeCommitRequest =
        PracticeCommitRequest(
            sessionId = sessionId,
            subjectId = subjectId,
            startedAt = startedAt,
            completedAt = completedAtIso,
            items = items.map { entry ->
                PracticeCommitItem(
                    itemId = entry.itemId,
                    revisionId = entry.revisionId,
                    optionIds = entry.optionIds,
                    text = entry.text,
                    answeredAt = entry.answeredAt,
                )
            },
        )

    fun revisionIdForItem(itemId: String): String? =
        items.firstOrNull { it.itemId == itemId }?.revisionId
}

internal class ActivePracticeDraftStore(
    private val readRaw: () -> String? = { null },
    private val writeRaw: (String?) -> Unit = {},
    private val gson: Gson = Gson(),
) {
    fun load(): ActiveLocalPractice? {
        val raw = readRaw() ?: return null
        return runCatching { gson.fromJson(raw, ActiveLocalPractice::class.java) }.getOrNull()
    }

    fun save(draft: ActiveLocalPractice) {
        writeRaw(gson.toJson(draft))
    }

    fun clear() {
        writeRaw(null)
    }

    companion object {
        private const val PREFS_NAME = "practice_pool_draft"
        private const val KEY_ACTIVE = "active_v1"

        fun fromContext(context: Context, gson: Gson = Gson()): ActivePracticeDraftStore {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            return ActivePracticeDraftStore(
                readRaw = { prefs.getString(KEY_ACTIVE, null) },
                writeRaw = { raw ->
                    if (raw == null) prefs.edit().remove(KEY_ACTIVE).apply()
                    else prefs.edit().putString(KEY_ACTIVE, raw).apply()
                },
                gson = gson,
            )
        }
    }
}

internal fun buildLocalCompletedSession(
    session: LearningSession,
    startedAtMs: Long,
    completedAtMs: Long,
    completedAtIso: String,
    retryQuestionCount: Int,
): LearningSession {
    val total = session.items.size
    val answered = session.items.count { it.feedback != null }
    val correct = session.items.count { it.feedback?.isCorrect == true }
    val incorrect = answered - correct
    val unanswered = total - answered
    val accuracy = if (total > 0) correct.toDouble() / total else 0.0
    val durationSeconds = ((completedAtMs - startedAtMs) / 1000L).coerceIn(0L, Int.MAX_VALUE.toLong()).toInt()
    return session.copy(
        serverNow = completedAtIso,
        status = SessionStatus.COMPLETED,
        result = LearningResult(
            total = total,
            answered = answered,
            correct = correct,
            incorrect = incorrect,
            unanswered = unanswered,
            accuracy = accuracy,
            durationSeconds = durationSeconds,
            score = correct,
        ),
        retryQuestionCount = retryQuestionCount,
    )
}

internal fun PoolQuestion.toLearningItem(itemId: String, position: Int, bookmarked: Boolean): LearningItem =
    LearningItem(
        id = itemId,
        position = position,
        revision = Question(
            id = revisionId,
            prompt = prompt,
            options = options.map { Choice(it.id, it.text) },
            questionId = questionId,
            type = type,
            image = image,
            fillBlank = fillBlank,
        ),
        visited = false,
        marked = false,
        selectedIds = emptyList(),
        bookmarked = bookmarked,
        feedback = null,
    )

@Singleton
class PracticePoolStore @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val db: LocalDatabase,
    private val gson: Gson,
) {
    private val dao = db.practicePool()
    private val offlineDao = db.offline()
    private val draftStore = ActivePracticeDraftStore.fromContext(context, gson)
    private val assetRoot = File(context.filesDir, "practice-assets")
    @Volatile private var chapter1Catalog: BundledChapter1Catalog? = null

    private suspend fun loadChapter1Catalog(): BundledChapter1Catalog? {
        chapter1Catalog?.let { return it }
        return withContext(Dispatchers.IO) {
            chapter1Catalog?.let { return@withContext it }
            val loaded = runCatching {
                context.assets.open("chapter1_bundle.json").bufferedReader(Charsets.UTF_8).use { reader ->
                    gson.fromJson(reader, BundledChapter1Catalog::class.java)
                }
            }.getOrNull()
            if (loaded != null && loaded.formatVersion == 1) {
                chapter1Catalog = loaded
            }
            chapter1Catalog
        }
    }

    suspend fun bundledChapter1Pool(
        subjectId: String,
        topicId: String,
        expectedTopicVersion: String?,
        bank: String?,
        quizType: String?,
        subsection: String?,
        allowUnverifiedFallback: Boolean = false,
    ): PracticePoolResponse? {
        val catalog = loadChapter1Catalog() ?: return null
        return resolveBundledChapter1Pool(
            catalog = catalog,
            subjectId = subjectId,
            topicId = topicId,
            expectedTopicVersion = expectedTopicVersion,
            bank = bank,
            quizType = quizType,
            subsection = subsection,
            allowUnverifiedFallback = allowUnverifiedFallback,
        )
    }

    suspend fun scope(ownerId: String, scopeKey: String): CachedPracticeScope? =
        dao.scope(ownerId, scopeKey)

    suspend fun touchScope(ownerId: String, scopeKey: String, topicVersion: String) {
        dao.touchScope(ownerId, scopeKey, topicVersion, System.currentTimeMillis())
    }

    suspend fun savePool(
        ownerId: String,
        scopeKey: String,
        setup: Setup,
        response: PracticePoolResponse,
    ) {
        val now = System.currentTimeMillis()
        db.withTransaction {
            val previous = dao.questions(ownerId, scopeKey).associateBy { it.revisionId }
            val scope = CachedPracticeScope(
                ownerId = ownerId,
                scopeKey = scopeKey,
                subjectId = response.subject.id,
                subjectName = response.subject.name,
                topicId = response.topic.id,
                topicName = response.topic.name,
                chapterNumber = response.topic.chapterNumber,
                bank = setup.bank,
                quizType = setup.quizType,
                subsection = setup.subsection,
                version = response.version,
                topicVersion = response.topicVersion,
                questionCount = response.items.size,
                cachedAt = now,
                lastUsedAt = now,
            )
            dao.saveScope(scope)
            dao.clearScopeQuestions(ownerId, scopeKey)
            val rows = response.items.mapIndexed { position, question ->
                CachedPracticeQuestion(
                    ownerId = ownerId,
                    scopeKey = scopeKey,
                    revisionId = question.revisionId,
                    questionId = question.questionId,
                    position = position,
                    payloadJson = gson.toJson(question),
                    lastPracticedAt = previous[question.revisionId]?.lastPracticedAt ?: 0L,
                )
            }
            if (rows.isNotEmpty()) dao.insertQuestions(rows)
            val bookmarkedIds = response.items.filter { it.bookmarked }.map { it.questionId }.distinct()
            if (bookmarkedIds.isNotEmpty()) {
                val existing = offlineDao.bookmarkStates(ownerId, bookmarkedIds).associateBy { it.questionId }
                bookmarkedIds.forEach { qid ->
                    val current = existing[qid]
                    if (current == null) {
                        offlineDao.saveBookmark(OfflineBookmark(ownerId, qid, true, null, true))
                    } else if (current.pendingEventId != null) {
                        offlineDao.saveBookmark(current.copy(serverBookmarked = true))
                    }
                }
            }
        }
    }

    internal suspend fun buildLocalSession(
        ownerId: String,
        setup: Setup,
        topic: Subject,
    ): Pair<LearningSession, ActiveLocalPractice>? {
        val subject = setup.subject ?: return null
        val scopeKey = practiceScopeKey(subject.id, topic.id, setup.bank, setup.quizType, setup.subsection)
        val rows = dao.questions(ownerId, scopeKey)
        if (rows.isEmpty()) return null
        val desired = setup.sessionCount.takeIf { it > 0 } ?: return null
        val chosen = selectQuestionsForSession(rows, desired)
        val parsed = chosen.mapNotNull { row ->
            runCatching { gson.fromJson(row.payloadJson, PoolQuestion::class.java) }.getOrNull()
        }
        if (parsed.isEmpty()) return null
        return createLocalRun(ownerId, subject, parsed, scopeKey)
    }

    internal suspend fun buildRetrySession(
        ownerId: String,
        completedSession: LearningSession,
    ): Pair<LearningSession, ActiveLocalPractice>? {
        val subject = completedSession.subject ?: return null
        val missedRevisionIds = completedSession.items
            .filter { it.feedback?.isCorrect != true }
            .map { it.revision.id }
            .distinct()
        if (missedRevisionIds.isEmpty()) return null
        val rows = dao.questionsByRevisions(ownerId, missedRevisionIds)
        val byRevision = rows.distinctBy { it.revisionId }.associateBy { it.revisionId }
        if (missedRevisionIds.any { it !in byRevision }) return null
        val parsed = missedRevisionIds.mapNotNull { revId ->
            runCatching { gson.fromJson(byRevision.getValue(revId).payloadJson, PoolQuestion::class.java) }.getOrNull()
        }
        if (parsed.size != missedRevisionIds.size) return null
        return createLocalRun(ownerId, subject, parsed, scopeKey = null)
    }

    private suspend fun createLocalRun(
        ownerId: String,
        subject: Subject,
        questions: List<PoolQuestion>,
        scopeKey: String?,
    ): Pair<LearningSession, ActiveLocalPractice> {
        val nowMs = System.currentTimeMillis()
        val nowIso = Instant.ofEpochMilli(nowMs).toString()
        val sessionId = UUID.randomUUID().toString()
        val revisionIds = questions.map { it.revisionId }
        val bookmarkStates = offlineDao.bookmarkStates(ownerId, questions.map { it.questionId }.distinct())
            .associateBy { it.questionId }
        db.withTransaction {
            dao.markPracticed(ownerId, revisionIds, nowMs)
            if (scopeKey != null) {
                dao.scope(ownerId, scopeKey)?.let {
                    dao.touchScope(ownerId, scopeKey, it.topicVersion, nowMs)
                }
            }
        }
        val items = questions.mapIndexed { position, question ->
            val itemId = UUID.randomUUID().toString()
            val bookmarked = bookmarkStates[question.questionId]?.bookmarked ?: question.bookmarked
            question.toLearningItem(itemId, position, bookmarked)
        }
        val active = ActiveLocalPractice(
            ownerId = ownerId,
            sessionId = sessionId,
            subjectId = subject.id,
            subjectName = subject.name,
            startedAt = nowIso,
            startedAtMs = nowMs,
            items = items.map { item ->
                LocalPracticeItemEntry(
                    itemId = item.id,
                    revisionId = item.revision.id,
                    questionId = item.revision.questionId.orEmpty(),
                )
            },
        )
        draftStore.save(active)
        val session = LearningSession(
            id = sessionId,
            mode = Mode.PRACTICE,
            subject = subject,
            createdAt = nowIso,
            deadline = null,
            serverNow = nowIso,
            status = SessionStatus.ACTIVE,
            items = items,
            result = null,
        )
        return session to active
    }

    internal suspend fun questionByRevision(ownerId: String, revisionId: String): PoolQuestion? {
        val row = dao.questionsByRevisions(ownerId, listOf(revisionId)).firstOrNull() ?: return null
        return runCatching { gson.fromJson(row.payloadJson, PoolQuestion::class.java) }.getOrNull()
    }

    internal suspend fun canRetryLocally(ownerId: String, revisionIds: List<String>): Boolean {
        val distinct = revisionIds.distinct()
        if (distinct.isEmpty()) return false
        return dao.questionsByRevisions(ownerId, distinct).map { it.revisionId }.distinct().size == distinct.size
    }

    internal fun saveActiveDraft(draft: ActiveLocalPractice) {
        draftStore.save(draft)
    }

    internal fun clearActiveDraft() {
        draftStore.clear()
    }

    internal suspend fun queuePendingCommit(ownerId: String, request: PracticeCommitRequest) {
        dao.savePendingCommit(
            PendingPracticeCommit(
                ownerId = ownerId,
                sessionId = request.sessionId,
                subjectId = request.subjectId,
                payloadJson = gson.toJson(request),
                createdAt = System.currentTimeMillis(),
            ),
        )
    }

    internal suspend fun pendingCommits(ownerId: String): List<Pair<PendingPracticeCommit, PracticeCommitRequest?>> =
        dao.pendingCommits(ownerId).map { row ->
            val request = runCatching { gson.fromJson(row.payloadJson, PracticeCommitRequest::class.java) }.getOrNull()
            row to request
        }

    internal suspend fun deletePendingCommit(ownerId: String, sessionId: String) {
        dao.deletePendingCommit(ownerId, sessionId)
    }

    internal suspend fun incrementCommitAttempt(ownerId: String, sessionId: String) {
        dao.incrementCommitAttempt(ownerId, sessionId)
    }

    internal suspend fun closeAbandonedToPending(ownerId: String): Boolean {
        val active = draftStore.load() ?: return false
        if (active.ownerId != ownerId) return false
        val hasAnswers = active.answeredCount > 0
        if (hasAnswers) {
            val completedAtIso = Instant.ofEpochMilli(System.currentTimeMillis().coerceAtLeast(active.startedAtMs)).toString()
            queuePendingCommit(ownerId, active.toCommitRequest(completedAtIso))
        }
        draftStore.clear()
        return hasAnswers
    }

    suspend fun readCachedAsset(ownerId: String, assetId: String): Bitmap? = withContext(Dispatchers.IO) {
        val file = assetFile(ownerId, assetId) ?: return@withContext null
        if (!file.isFile || file.length() !in 1L..MAX_PRACTICE_ASSET_BYTES.toLong()) return@withContext null
        runCatching { BitmapFactory.decodeFile(file.absolutePath) }.getOrNull()
    }

    suspend fun writeCachedAsset(ownerId: String, assetId: String, bytes: ByteArray) = withContext(Dispatchers.IO) {
        if (bytes.isEmpty() || bytes.size > MAX_PRACTICE_ASSET_BYTES) return@withContext
        val target = assetFile(ownerId, assetId) ?: return@withContext
        val dir = target.parentFile ?: return@withContext
        if (!dir.exists()) dir.mkdirs()
        val temp = File(dir, "${target.name}.tmp")
        runCatching {
            temp.writeBytes(bytes)
            if (!temp.renameTo(target)) {
                target.writeBytes(bytes)
                temp.delete()
            }
        }.onFailure { temp.delete() }
    }

    suspend fun clearOwner(ownerId: String) {
        if (draftStore.load()?.ownerId == ownerId) draftStore.clear()
        dao.clearOwnerScopes(ownerId)
        dao.clearOwnerCommits(ownerId)
        withContext(Dispatchers.IO) {
            if (poolAssetUuid.matches(ownerId)) {
                File(assetRoot, ownerId).deleteRecursively()
            }
        }
    }

    private fun assetFile(ownerId: String, assetId: String): File? {
        if (!poolAssetUuid.matches(ownerId) || !poolAssetUuid.matches(assetId)) return null
        return File(File(assetRoot, ownerId), "$assetId.webp")
    }
}
