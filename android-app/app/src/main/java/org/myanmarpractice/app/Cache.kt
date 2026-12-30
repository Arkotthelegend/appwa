package org.myanmarpractice.app

import android.content.Context
import androidx.hilt.work.HiltWorker
import androidx.room.Dao
import androidx.room.AutoMigration
import androidx.room.ColumnInfo
import androidx.room.Database
import androidx.room.DeleteColumn
import androidx.room.Entity
import androidx.room.Index
import androidx.room.Query
import androidx.room.RoomDatabase
import androidx.room.Upsert
import androidx.room.migration.AutoMigrationSpec
import kotlinx.coroutines.flow.Flow
import androidx.work.CoroutineWorker
import androidx.work.ListenableWorker.Result as WorkResult
import androidx.work.WorkerParameters
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject

@Entity(primaryKeys = ["ownerId", "revisionId"], indices = [Index("cachedAt")])
data class CachedQuestion(
    val ownerId: String,
    val revisionId: String,
    val subjectId: String,
    val prompt: String,
    val optionsJson: String,
    val cachedAt: Long,
)

@Entity(primaryKeys = ["ownerId", "operationId"], indices = [
    Index("ownerId", "status", "localOrder"), Index("ownerId", "aggregateId", "status", "localOrder"),
])
data class OutboxEntry(
    val ownerId: String,
    val operationId: String,
    val operation: String,
    val payloadJson: String,
    val createdAt: Long,
    @ColumnInfo(defaultValue = "''") val aggregateId: String = "",
    @ColumnInfo(defaultValue = "'PENDING'") val status: String = "PENDING",
    @ColumnInfo(defaultValue = "0") val attemptCount: Int = 0,
    val error: String? = null,
    @ColumnInfo(defaultValue = "0") val localOrder: Long = 0,
)

@Dao
interface CacheDao {
    @Upsert suspend fun store(questions: List<CachedQuestion>)

    @Query("DELETE FROM CachedQuestion WHERE cachedAt < :cutoff")
    suspend fun prune(cutoff: Long)

    @Query("DELETE FROM CachedQuestion WHERE ownerId = :ownerId")
    suspend fun clear(ownerId: String)
}

@Dao
interface OutboxDao {
    @Upsert suspend fun store(entry: OutboxEntry)

    @Query("SELECT coalesce(max(localOrder), 0) + 1 FROM OutboxEntry WHERE ownerId = :ownerId")
    suspend fun nextOrder(ownerId: String): Long

    @Query("""SELECT * FROM OutboxEntry e WHERE ownerId = :ownerId AND status = 'PENDING'
        AND NOT EXISTS (SELECT 1 FROM OutboxEntry b WHERE b.ownerId = e.ownerId
          AND b.aggregateId = e.aggregateId AND b.status = 'CONFLICT'
          AND (b.localOrder < e.localOrder OR (b.localOrder = e.localOrder AND b.rowid < e.rowid)))
        ORDER BY e.localOrder, e.rowid LIMIT :limit""")
    suspend fun pending(ownerId: String, limit: Int): List<OutboxEntry>

    @Query("DELETE FROM OutboxEntry WHERE ownerId = :ownerId AND operationId = :eventId")
    suspend fun acknowledge(ownerId: String, eventId: String)

    @Query("DELETE FROM OutboxEntry WHERE ownerId = :ownerId AND aggregateId = :sessionId AND status = 'PENDING'")
    suspend fun deletePendingForAggregate(ownerId: String, sessionId: String)

    @Query("DELETE FROM OutboxEntry WHERE ownerId = :ownerId")
    suspend fun clearOwner(ownerId: String)

    @Query("""UPDATE OutboxEntry SET attemptCount = attemptCount + 1, status = :status, error = :error
        WHERE ownerId = :ownerId AND operationId = :eventId""")
    suspend fun failure(ownerId: String, eventId: String, status: String, error: String?)

    @Query("SELECT count(*) FROM OutboxEntry WHERE ownerId = :ownerId")
    fun queued(ownerId: String): Flow<Int>

    @Query("SELECT count(*) FROM OutboxEntry WHERE ownerId = :ownerId AND status = 'CONFLICT'")
    fun conflicts(ownerId: String): Flow<Int>

    @Query("""SELECT status FROM OutboxEntry WHERE ownerId = :ownerId AND aggregateId = :sessionId
        AND operation IN ('PRACTICE_START', 'PRACTICE_ANSWER', 'PRACTICE_COMPLETE')
        ORDER BY CASE WHEN status = 'CONFLICT' THEN 0 ELSE 1 END LIMIT 1""")
    fun sessionQueueStatus(ownerId: String, sessionId: String): Flow<String?>
}

@DeleteColumn(tableName = "OfflinePackQuestion", columnName = "difficulty")
class RemoveOfflineDifficulty : AutoMigrationSpec

@Database(
    entities = [CachedQuestion::class, OutboxEntry::class, OfflinePack::class, OfflinePackQuestion::class, OfflineTransfer::class,
        OfflinePackAsset::class, OfflineSession::class, OfflineSessionItem::class, OfflineBookmark::class,
        OfflineSyncState::class, OfflineQuestionAllowance::class,
        CachedPracticeScope::class, CachedPracticeQuestion::class, PendingPracticeCommit::class],
    version = 7, exportSchema = true, autoMigrations = [
        AutoMigration(from = 1, to = 2), AutoMigration(from = 2, to = 3),
        AutoMigration(from = 3, to = 4, spec = RemoveOfflineDifficulty::class),
        AutoMigration(from = 4, to = 5),
        AutoMigration(from = 5, to = 6),
        AutoMigration(from = 6, to = 7),
    ],
)
abstract class LocalDatabase : RoomDatabase() {
    abstract fun cache(): CacheDao
    abstract fun outbox(): OutboxDao
    abstract fun offline(): OfflineDao
    abstract fun practicePool(): PracticePoolDao
}

@HiltWorker
class CachePruneWorker @AssistedInject constructor(
    @Assisted context: Context,
    @Assisted params: WorkerParameters,
    private val database: LocalDatabase,
) : CoroutineWorker(context, params) {
    override suspend fun doWork(): WorkResult {
        val now = System.currentTimeMillis()
        val week = 7 * 24 * 60 * 60 * 1000L
        val month = 30L * 24 * 60 * 60 * 1000L
        database.cache().prune(now - week)
        database.practicePool().pruneUnusedScopes(now - month)
        return WorkResult.success()
    }
}
