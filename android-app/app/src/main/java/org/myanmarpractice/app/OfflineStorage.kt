package org.myanmarpractice.app

import androidx.room.Dao
import androidx.room.Embedded
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.Insert
import androidx.room.Query
import androidx.room.Upsert
import kotlinx.coroutines.flow.Flow

@Entity(primaryKeys = ["ownerId", "id"])
data class OfflinePack(
    val ownerId: String, val id: String, val subjectId: String, val subjectName: String, val topicName: String?,
    val version: String, val cursor: String, val count: Int, val bytes: Long, val downloadedAt: Long,
    val updateAvailable: Boolean = false,
    val checkedAt: Long = 0,
    val authorizationElapsed: Long? = null,
    val authorizationDuration: Long? = null,
    val authorizationIssued: Long? = null,
    val authorizationBoot: Int? = null,
    val authorizationToken: String? = null,
    val schoolGrade: String? = null,
    val applicability: String? = null,
) {
    fun matchesCurriculum(grade: String?, combination: String?): Boolean {
        if (grade.isNullOrBlank() || combination.isNullOrBlank()) return true
        if (schoolGrade.isNullOrBlank() || applicability.isNullOrBlank()) return false
        return schoolGrade == grade && (applicability == "COMMON" || applicability == combination)
    }
}

@Entity(primaryKeys = ["ownerId", "packId"])
data class OfflineTransfer(
    val ownerId: String, val packId: String, val workId: String, val name: String,
    val status: String = "QUEUED", val done: Long = 0, val total: Long = 0, val error: String? = null,
)

@Entity(
    primaryKeys = ["ownerId", "packId", "revisionId"],
    foreignKeys = [ForeignKey(OfflinePack::class, ["ownerId", "id"], ["ownerId", "packId"], onDelete = ForeignKey.CASCADE)],
    indices = [Index("ownerId", "questionId"), Index("ownerId", "packId", "position", unique = true)],
)
data class OfflinePackQuestion(
    val ownerId: String, val packId: String, val revisionId: String, val questionId: String, val topicId: String,
    val position: Int, val checksum: String, val payload: String,
)

@Entity(
    primaryKeys = ["ownerId", "packId", "checksum"],
    foreignKeys = [ForeignKey(OfflinePack::class, ["ownerId", "id"], ["ownerId", "packId"], onDelete = ForeignKey.CASCADE)],
)
data class OfflinePackAsset(val ownerId: String, val packId: String, val checksum: String, val bytes: Long)

@Entity(primaryKeys = ["ownerId", "id"], indices = [Index("ownerId", "startedAt")])
data class OfflineSession(
    val ownerId: String, val id: String, val subjectId: String, val subjectName: String, val startedAt: Long,
    val completedAt: Long? = null, val currentIndex: Int = 0, val draft: String = "[]",
    val premiumPackId: String? = null,
)

data class OfflineHistorySummary(
    @Embedded val session: OfflineSession, val total: Int, val answered: Int, val correct: Int,
)

@Entity(
    primaryKeys = ["ownerId", "sessionId", "id"],
    foreignKeys = [ForeignKey(OfflineSession::class, ["ownerId", "id"], ["ownerId", "sessionId"], onDelete = ForeignKey.CASCADE)],
    indices = [Index("ownerId", "questionId", "answeredAt"), Index("ownerId", "sessionId", "position", unique = true)],
)
data class OfflineSessionItem(
    val ownerId: String, val sessionId: String, val id: String, val position: Int, val questionId: String,
    val revisionId: String, val payload: String, val stemAsset: String?, val explanationAsset: String?,
    val selected: String = "[]", val correct: Boolean? = null, val answeredAt: Long? = null,
)

@Entity(primaryKeys = ["ownerId", "questionId"])
data class OfflineBookmark(
    val ownerId: String, val questionId: String, val bookmarked: Boolean, val pendingEventId: String?,
    val serverBookmarked: Boolean? = null,
)

@Entity(primaryKeys = ["ownerId"])
data class OfflineSyncState(
    val ownerId: String, val cursor: String? = null, val lastSync: Long? = null, val summary: String? = null,
    val status: String = "IDLE", val error: String? = null,
)

@Dao
interface OfflineDao {
    @Query("SELECT * FROM OfflineTransfer WHERE ownerId = :owner ORDER BY name")
    fun observeTransfers(owner: String): Flow<List<OfflineTransfer>>

    @Query("SELECT * FROM OfflineTransfer WHERE ownerId = :owner AND status IN ('QUEUED', 'DOWNLOADING', 'RETRYING')")
    suspend fun activeTransfers(owner: String): List<OfflineTransfer>

    @Query("SELECT * FROM OfflineTransfer WHERE ownerId = :owner AND packId = :pack")
    suspend fun transfer(owner: String, pack: String): OfflineTransfer?

    @Upsert suspend fun saveTransfer(transfer: OfflineTransfer)

    @Query("""UPDATE OfflineTransfer SET status = :status, done = :done, total = :total, error = :error
        WHERE ownerId = :owner AND packId = :pack AND workId = :work""")
    suspend fun updateTransfer(owner: String, pack: String, work: String, status: String, done: Long, total: Long, error: String?)

    @Query("DELETE FROM OfflineTransfer WHERE ownerId = :owner AND packId = :pack")
    suspend fun clearTransfer(owner: String, pack: String)

    @Query("SELECT * FROM OfflinePack WHERE ownerId = :owner ORDER BY downloadedAt DESC")
    fun observePacks(owner: String): Flow<List<OfflinePack>>

    @Query("SELECT * FROM OfflinePack WHERE ownerId = :owner ORDER BY id")
    suspend fun packs(owner: String): List<OfflinePack>

    @Query("SELECT * FROM OfflinePack WHERE ownerId = :owner AND id = :id")
    suspend fun pack(owner: String, id: String): OfflinePack?

    @Upsert suspend fun savePack(pack: OfflinePack)
    @Insert suspend fun addQuestions(rows: List<OfflinePackQuestion>)
    @Insert suspend fun addAssets(rows: List<OfflinePackAsset>)

    @Query("DELETE FROM OfflinePackQuestion WHERE ownerId = :owner AND packId = :pack")
    suspend fun clearQuestions(owner: String, pack: String)

    @Query("DELETE FROM OfflinePackAsset WHERE ownerId = :owner AND packId = :pack")
    suspend fun clearAssets(owner: String, pack: String)

    @Query("DELETE FROM OfflinePack WHERE ownerId = :owner AND id = :pack")
    suspend fun deletePack(owner: String, pack: String)

    @Query("UPDATE OfflinePack SET updateAvailable = :available, checkedAt = :checkedAt WHERE ownerId = :owner AND id = :pack")
    suspend fun markUpdate(owner: String, pack: String, available: Boolean, checkedAt: Long)

    @Query("UPDATE OfflinePack SET cursor = :cursor WHERE ownerId = :owner AND id = :pack AND version = :version")
    suspend fun savePackCursor(owner: String, pack: String, version: String, cursor: String)

    @Query("""UPDATE OfflinePack SET authorizationElapsed = NULL, authorizationDuration = NULL, authorizationIssued = NULL,
        authorizationBoot = NULL, authorizationToken = NULL WHERE ownerId = :owner AND id = :pack AND version = :version""")
    suspend fun invalidateAuthorization(owner: String, pack: String, version: String)

    @Query("""UPDATE OfflinePack SET authorizationElapsed = NULL, authorizationDuration = NULL, authorizationIssued = NULL,
        authorizationBoot = NULL, authorizationToken = NULL WHERE ownerId = :owner AND authorizationToken IS NOT NULL""")
    suspend fun clearAuthorizations(owner: String)

    @Query("SELECT * FROM OfflinePackQuestion WHERE ownerId = :owner AND packId = :pack ORDER BY position")
    suspend fun questions(owner: String, pack: String): List<OfflinePackQuestion>

    @Query("""SELECT count(*) FROM OfflinePackQuestion WHERE ownerId = :owner AND packId = :pack
        AND (:allTopics OR topicId IN (:topics))""")
    suspend fun countQuestions(owner: String, pack: String, topics: List<String>, allTopics: Boolean): Int

    @Query("""SELECT q.* FROM OfflinePackQuestion q JOIN OfflinePack p ON p.ownerId = q.ownerId AND p.id = q.packId
        WHERE q.ownerId = :owner AND q.questionId = :question ORDER BY p.downloadedAt DESC, p.id LIMIT 1""")
    suspend fun question(owner: String, question: String): OfflinePackQuestion?

    @Query("""SELECT q.* FROM OfflinePackQuestion q JOIN OfflinePack p ON p.ownerId = q.ownerId AND p.id = q.packId
        WHERE q.ownerId = :owner AND p.subjectId = :subjectId AND q.questionId IN (:questions)
        ORDER BY p.downloadedAt DESC, p.id""")
    suspend fun downloadedQuestions(owner: String, subjectId: String, questions: List<String>): List<OfflinePackQuestion>

    @Query("SELECT DISTINCT checksum FROM OfflinePackAsset WHERE ownerId = :owner UNION " +
        "SELECT stemAsset FROM OfflineSessionItem WHERE ownerId = :owner AND stemAsset IS NOT NULL UNION " +
        "SELECT explanationAsset FROM OfflineSessionItem WHERE ownerId = :owner AND explanationAsset IS NOT NULL")
    suspend fun referencedAssets(owner: String): List<String>

    @Query("SELECT coalesce(sum(length(CAST(payload AS BLOB))), 0) FROM OfflinePackQuestion WHERE ownerId = :owner")
    suspend fun packTextBytes(owner: String): Long

    @Query("SELECT coalesce(sum(length(CAST(payload AS BLOB))), 0) FROM OfflineSessionItem WHERE ownerId = :owner")
    suspend fun historyTextBytes(owner: String): Long

    @Insert suspend fun addSession(session: OfflineSession)
    @Insert suspend fun addSessionItems(items: List<OfflineSessionItem>)
    @Upsert suspend fun saveSession(session: OfflineSession)
    @Upsert suspend fun saveSessionItem(item: OfflineSessionItem)

    @Query("SELECT * FROM OfflineSession WHERE ownerId = :owner AND id = :id")
    suspend fun session(owner: String, id: String): OfflineSession?

    @Query("SELECT * FROM OfflineSession WHERE ownerId = :owner AND completedAt IS NULL ORDER BY startedAt DESC, id DESC")
    suspend fun activeSessions(owner: String): List<OfflineSession>

    @Query("DELETE FROM OfflineSession WHERE ownerId = :owner AND id = :id AND completedAt IS NULL")
    suspend fun deleteIncompleteSession(owner: String, id: String)

    @Query("""SELECT s.*,
        (SELECT count(*) FROM OfflineSessionItem i WHERE i.ownerId = s.ownerId AND i.sessionId = s.id) AS total,
        (SELECT count(*) FROM OfflineSessionItem i WHERE i.ownerId = s.ownerId AND i.sessionId = s.id AND i.answeredAt IS NOT NULL) AS answered,
        (SELECT count(*) FROM OfflineSessionItem i WHERE i.ownerId = s.ownerId AND i.sessionId = s.id AND i.correct = 1) AS correct
        FROM (SELECT * FROM OfflineSession WHERE ownerId = :owner AND completedAt IS NOT NULL ORDER BY startedAt DESC, id DESC LIMIT :limit OFFSET :offset) s
        ORDER BY s.startedAt DESC, s.id DESC""")
    suspend fun history(owner: String, limit: Int, offset: Int): List<OfflineHistorySummary>

    @Query("""DELETE FROM OfflineSession WHERE ownerId = :owner AND completedAt IS NOT NULL
        AND id NOT IN (SELECT id FROM OfflineSession WHERE ownerId = :owner AND completedAt IS NOT NULL
            ORDER BY startedAt DESC, id DESC LIMIT :keep)
        AND NOT EXISTS (SELECT 1 FROM OutboxEntry WHERE ownerId = :owner AND aggregateId = OfflineSession.id)""")
    suspend fun pruneSyncedHistory(owner: String, keep: Int): Int

    @Query("SELECT * FROM OfflineSessionItem WHERE ownerId = :owner AND sessionId = :id ORDER BY position")
    suspend fun items(owner: String, id: String): List<OfflineSessionItem>

    @Query("SELECT count(*) FROM OfflineSessionItem WHERE ownerId = :owner AND answeredAt IS NOT NULL")
    fun answered(owner: String): Flow<Int>

    @Query("""SELECT * FROM OfflineSessionItem i WHERE i.ownerId = :owner AND i.answeredAt IS NOT NULL
        AND EXISTS (SELECT 1 FROM OfflineSessionItem w WHERE w.ownerId = i.ownerId AND w.questionId = i.questionId AND w.correct = 0)
        AND NOT EXISTS (SELECT 1 FROM OfflineSessionItem n WHERE n.ownerId = i.ownerId AND n.questionId = i.questionId
          AND (n.answeredAt > i.answeredAt OR (n.answeredAt = i.answeredAt AND n.id > i.id)))
        ORDER BY i.answeredAt DESC, i.id DESC LIMIT :limit OFFSET :offset""")
    suspend fun review(owner: String, limit: Int, offset: Int): List<OfflineSessionItem>

    @Query("""SELECT * FROM OfflineBookmark WHERE ownerId = :owner AND bookmarked = 1
        ORDER BY questionId LIMIT :limit OFFSET :offset""")
    suspend fun bookmarks(owner: String, limit: Int, offset: Int): List<OfflineBookmark>

    @Query("SELECT * FROM OfflineBookmark WHERE ownerId = :owner AND questionId IN (:ids)")
    suspend fun bookmarkStates(owner: String, ids: List<String>): List<OfflineBookmark>

    @Upsert suspend fun saveBookmark(bookmark: OfflineBookmark)

    @Query("""UPDATE OfflineBookmark SET pendingEventId = NULL, bookmarked = coalesce(serverBookmarked, bookmarked)
        WHERE ownerId = :owner AND pendingEventId = :eventId""")
    suspend fun acknowledgeBookmark(owner: String, eventId: String)

    @Query("DELETE FROM OfflineBookmark WHERE ownerId = :owner AND pendingEventId IS NULL")
    suspend fun resetBookmarks(owner: String)

    @Query("UPDATE OfflineBookmark SET serverBookmarked = NULL WHERE ownerId = :owner AND pendingEventId IS NOT NULL")
    suspend fun resetBookmarkShadows(owner: String)

    @Query("DELETE FROM OfflineBookmark WHERE ownerId = :owner AND pendingEventId IS NULL AND bookmarked = 0")
    suspend fun pruneBookmarks(owner: String)

    @Query("DELETE FROM OfflineBookmark WHERE ownerId = :owner AND questionId = :id AND pendingEventId IS NULL")
    suspend fun removeServerBookmark(owner: String, id: String)

    @Query("SELECT * FROM OfflineSyncState WHERE ownerId = :owner")
    fun observeSync(owner: String): Flow<OfflineSyncState?>

    @Query("SELECT * FROM OfflineSyncState WHERE ownerId = :owner")
    suspend fun sync(owner: String): OfflineSyncState?

    @Upsert suspend fun saveSync(state: OfflineSyncState)

    @Query("SELECT * FROM OfflineQuestionAllowance WHERE ownerId = :owner")
    suspend fun questionAllowance(owner: String): OfflineQuestionAllowance?

    @Upsert suspend fun saveQuestionAllowance(allowance: OfflineQuestionAllowance)

    @Query("DELETE FROM OfflineQuestionAllowance WHERE ownerId = :owner")
    suspend fun deleteQuestionAllowance(owner: String)

    @Query("DELETE FROM OfflinePack WHERE ownerId = :owner")
    suspend fun clearPacks(owner: String)

    @Query("DELETE FROM OfflineTransfer WHERE ownerId = :owner")
    suspend fun clearTransfers(owner: String)

    @Query("DELETE FROM OfflineSession WHERE ownerId = :owner")
    suspend fun clearSessions(owner: String)

    @Query("DELETE FROM OfflineBookmark WHERE ownerId = :owner")
    suspend fun clearBookmarks(owner: String)

    @Query("DELETE FROM OfflineSyncState WHERE ownerId = :owner")
    suspend fun clearSync(owner: String)
}
