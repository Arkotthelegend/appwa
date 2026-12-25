package org.myanmarpractice.app

import android.database.sqlite.SQLiteDatabase
import androidx.room.Room
import androidx.room.withTransaction
import androidx.test.platform.app.InstrumentationRegistry
import com.google.gson.Gson
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

class OfflineRoomTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val gson = Gson()
    private val owner = UUID.randomUUID().toString()
    private val other = UUID.randomUUID().toString()

    @Test fun sessionQueueTracksPartialAcknowledgmentsAndIsolatesConflicts() = runBlocking {
        Room.inMemoryDatabaseBuilder(context, LocalDatabase::class.java).build().useTestDatabase { db ->
            val outbox = db.outbox()
            val status = outbox.sessionQueueStatus(owner, "session")
            val start = OutboxEntry(owner, "start", "PRACTICE_START", "{}", 1, "session", localOrder = 1)
            val answer = start.copy(operationId = "answer", operation = "PRACTICE_ANSWER", localOrder = 2)
            val finish = start.copy(operationId = "finish", operation = "PRACTICE_COMPLETE", localOrder = 3)
            outbox.store(start)
            outbox.store(answer)
            outbox.store(finish)
            outbox.store(answer.copy(ownerId = other, status = "CONFLICT"))
            outbox.store(answer.copy(operationId = "unrelated", aggregateId = "another-session", status = "CONFLICT"))
            outbox.store(answer.copy(operationId = "bookmark", operation = "BOOKMARK_SET", status = "CONFLICT"))
            assertEquals("PENDING", status.first())

            outbox.acknowledge(owner, start.operationId)
            outbox.acknowledge(owner, answer.operationId)
            assertEquals("PENDING", status.first())
            outbox.acknowledge(owner, finish.operationId)
            assertNull(status.first())

            outbox.store(answer.copy(status = "CONFLICT"))
            outbox.store(finish)
            assertEquals("CONFLICT", status.first())
        }
    }

    @Test fun chapterOnePracticeHasNoOfflineQuotaAndLegacyPacksAreLocked() = runBlocking {
        Room.inMemoryDatabaseBuilder(context, LocalDatabase::class.java).build().useTestDatabase { db ->
            val clock = OfflineAccess(context)
            val practice = OfflinePractice(db, gson, clock)
            val pack = OfflinePack(owner, "s.subject.0.v2", "subject", "Math", null, "v1", "cursor", 1, 10, 1)
            val option = OfflineOption("option", "4", true)
            val question = OfflineQuestion("revision", "question", "2 + 2", "4", "SINGLE_CHOICE",
                Subject("topic", "Math", chapterNumber = 1), null, null, listOf(option))
            db.offline().savePack(pack)
            db.offline().addQuestions(listOf(OfflinePackQuestion(owner, pack.id, question.id, question.questionId,
                question.topic.id, 0, "checksum", gson.toJson(question))))
            val legacy = pack.copy(id = "s.subject.0")
            db.offline().savePack(legacy)
            val row = db.offline().questions(owner, pack.id).single()
            db.offline().addQuestions(listOf(row.copy(packId = legacy.id)))
            val blocked = runCatching { practice.start(owner, legacy.id, emptySet(), 1) }.exceptionOrNull()
            assertEquals("PREMIUM_OFFLINE_LOCKED", (blocked as OfflineDataError).reason)
            repeat(11) {
                val run = practice.start(owner, pack.id, emptySet(), 1)
                assertEquals(1, practice.run(owner, run.session.id).session.items.size)
            }
            val pending = db.outbox().pending(owner, 20)
            assertEquals(11, pending.size)
            assertTrue(pending.none { it.payloadJson.contains("questionPermit") })
        }
    }

    @Test fun premiumExpiryHidesHistoryContentAndPreservesTheScoreAndFreePractice() = runBlocking {
        Room.inMemoryDatabaseBuilder(context, LocalDatabase::class.java).build().useTestDatabase { db ->
            val access = OfflineAccess(context)
            val practice = OfflinePractice(db, gson, access)
            val dao = db.offline()
            val free = OfflinePack(owner, "s.subject.0.v2", "subject", "သင်္ချာ", null, "v1", "cursor", 1, 10, 1)
            val premium = access.attach(free.copy(id = "ps.subject.0.v2"),
                PackAuthorization(1_700_000_000_000, 60_000, "header.signature"), access.elapsed())
            val options = listOf(OfflineOption("a", "4", true), OfflineOption("b", "5", false))
            suspend fun install(pack: OfflinePack, isPremium: Boolean) {
                val item = OfflineQuestion(pack.id, pack.id, "၂ + ၂", "၄ ဖြစ်သည်။", "SINGLE_CHOICE",
                    Subject("topic", "အခြေခံ", chapterNumber = 1), null, null, options, isPremium)
                dao.savePack(pack)
                dao.addQuestions(listOf(OfflinePackQuestion(owner, pack.id, item.id, item.questionId, "topic",
                    0, "checksum", gson.toJson(item))))
            }
            install(free, false)
            install(premium, true)
            val paid = practice.start(owner, premium.id, emptySet(), 1)
            val itemId = paid.session.items.single().id
            practice.draft(owner, paid.session.id, itemId, setOf("a"))
            practice.answer(owner, paid.session.id, itemId)
            practice.finish(owner, paid.session.id)
            val queued = db.outbox().pending(owner, 10)
            assertTrue(queued.first().payloadJson.contains("header.signature"))
            dao.clearAuthorizations(owner)
            val history = practice.run(owner, paid.session.id)
            assertTrue(history.session.accessLocked)
            assertTrue(history.session.items.isEmpty())
            assertEquals(1, history.session.result?.score)
            assertTrue(runCatching { practice.start(owner, premium.id, emptySet(), 1) }.isFailure)
            assertEquals(1, practice.start(owner, free.id, emptySet(), 1).session.items.size)
        }
    }

    @Test fun upgradesPreserveLegacyDataAndSupportOfflineRecovery() = runBlocking {
        val name = "offline-migration-${UUID.randomUUID()}.db"
        val path = context.getDatabasePath(name).also { it.parentFile?.mkdirs() }
        SQLiteDatabase.openOrCreateDatabase(path, null).use { v1 ->
            v1.execSQL("""CREATE TABLE CachedQuestion (ownerId TEXT NOT NULL, revisionId TEXT NOT NULL,
                subjectId TEXT NOT NULL, prompt TEXT NOT NULL, optionsJson TEXT NOT NULL, cachedAt INTEGER NOT NULL,
                PRIMARY KEY(ownerId, revisionId))""")
            v1.execSQL("CREATE INDEX index_CachedQuestion_cachedAt ON CachedQuestion (cachedAt)")
            v1.execSQL("""CREATE TABLE OutboxEntry (ownerId TEXT NOT NULL, operationId TEXT NOT NULL,
                operation TEXT NOT NULL, payloadJson TEXT NOT NULL, createdAt INTEGER NOT NULL, PRIMARY KEY(ownerId, operationId))""")
            v1.execSQL("CREATE TABLE room_master_table (id INTEGER PRIMARY KEY, identity_hash TEXT)")
            v1.execSQL("INSERT INTO room_master_table VALUES (42, 'd6f362c6541feefa1682f41632230396')")
            v1.execSQL("INSERT INTO CachedQuestion VALUES (?, 'revision', 'subject', 'မြန်မာ', '[]', 1)", arrayOf(owner))
            v1.execSQL("INSERT INTO OutboxEntry VALUES (?, 'legacy', 'legacy', '{}', 1)", arrayOf(owner))
            v1.version = 1
        }
        val pack = OfflinePack(owner, "pack.v2", "subject", "သင်္ချာ", "အခြေခံ", "v1", "cursor", 1, 20, 1)
        val revision = OfflineQuestion("rev", "question", "၂ + ၂", "၄ ဖြစ်သည်။", "SINGLE_CHOICE",
            Subject("topic", "အခြေခံ", chapterNumber = 1), null, null, listOf(OfflineOption("a", "၄", true), OfflineOption("b", "၅", false)))
        val legacyPayload = gson.toJsonTree(revision).asJsonObject.apply { addProperty("difficulty", "EASY") }.toString()
        val initial = Room.databaseBuilder(context, LocalDatabase::class.java, name).build()
        var sessionId = ""
        try {
            initial.useTestDatabase { db ->
                assertEquals("legacy", db.outbox().pending(owner, 10).single().operationId)
                db.openHelper.readableDatabase.query("SELECT prompt FROM CachedQuestion").use {
                    assertTrue(it.moveToFirst())
                    assertEquals("မြန်မာ", it.getString(0))
                }
                val dao = db.offline()
                dao.savePack(pack)
                dao.addQuestions(listOf(OfflinePackQuestion(owner, pack.id, revision.id, revision.questionId,
                    revision.topic.id, 0, "checksum", legacyPayload)))
                val practice = OfflinePractice(db, gson, OfflineAccess(context))
                val run = practice.start(owner, pack.id, setOf("topic"), 1)
                sessionId = run.session.id
                practice.draft(owner, sessionId, run.session.items.single().id, setOf("b"))
                assertTrue(dao.packs(other).isEmpty())
            }
            // Restore the v3 columns and schema marker on the populated fixture before upgrading again.
            SQLiteDatabase.openDatabase(path.path, null, SQLiteDatabase.OPEN_READWRITE).use { v3 ->
                v3.execSQL("ALTER TABLE OfflinePackQuestion ADD COLUMN difficulty TEXT NOT NULL DEFAULT 'EASY'")
                v3.execSQL("ALTER TABLE OfflinePack DROP COLUMN schoolGrade")
                v3.execSQL("ALTER TABLE OfflinePack DROP COLUMN applicability")
                v3.execSQL("DROP TABLE OfflineQuestionAllowance")
                v3.execSQL("UPDATE room_master_table SET identity_hash = '09dadfdbe937b93883bc29b2981c15e1' WHERE id = 42")
                v3.version = 3
            }
            Room.databaseBuilder(context, LocalDatabase::class.java, name).build().useTestDatabase { db ->
                val practice = OfflinePractice(db, gson, OfflineAccess(context))
                assertEquals(legacyPayload, db.offline().questions(owner, pack.id).single().payload)
                val restored = practice.run(owner, sessionId)
                assertEquals(sessionId, restored.session.id)
                assertEquals(setOf("b"), restored.draft)
                val item = restored.session.items.single().id
                val saved = practice.answer(owner, sessionId, item)
                assertFalse(requireNotNull(saved.session.items.single().feedback?.isCorrect))
                practice.answer(owner, sessionId, item)
                practice.bookmark(owner, revision.questionId, true)
                val result = practice.finish(owner, sessionId)
                assertEquals(1, result.session.result?.incorrect)
                assertEquals(1, result.session.retryQuestionCount)
                assertFalse(requireNotNull(practice.collection(owner, review = true, offset = 0).items.single().mastered))
                val operations = db.outbox().pending(owner, 20).map { it.operation }
                assertEquals(listOf("legacy", "PRACTICE_START", "PRACTICE_ANSWER", "BOOKMARK_SET", "PRACTICE_COMPLETE"), operations)
                val secondPack = pack.copy(id = "shared")
                db.offline().savePack(secondPack)
                db.offline().addAssets(listOf(OfflinePackAsset(owner, pack.id, "asset", 10),
                    OfflinePackAsset(owner, secondPack.id, "asset", 10)))
                assertTrue(runCatching { db.offline().addAssets(listOf(OfflinePackAsset(other, pack.id, "asset", 10))) }.isFailure)
                db.offline().deletePack(owner, pack.id)
                assertEquals(listOf("asset"), db.offline().referencedAssets(owner))
                db.offline().deletePack(owner, secondPack.id)
                assertTrue(db.offline().referencedAssets(owner).isEmpty())
                assertTrue(db.offline().questions(owner, pack.id).isEmpty())
                assertEquals("၄ ဖြစ်သည်။", practice.run(owner, sessionId).session.items.single().feedback?.explanation)
                assertEquals(0, practice.run(owner, sessionId).session.retryQuestionCount)
                assertEquals(operations, db.outbox().pending(owner, 20).map { it.operation })
                assertFalse(practice.collection(owner, review = false, offset = 0).items.single().available)
                runCatching {
                    db.withTransaction {
                        db.offline().savePack(pack)
                        error("Abort transaction")
                    }
                }
                assertNull(db.offline().pack(owner, pack.id))
                db.offline().addSession(OfflineSession(owner, "synced-old", "subject", "Math", 1, completedAt = 2))
                db.offline().addSession(OfflineSession(owner, "pending-old", "subject", "Math", 1, completedAt = 2))
                db.outbox().store(OutboxEntry(owner, "pending", "PRACTICE_COMPLETE", "{}", 1, "pending-old"))
                assertEquals(1, db.offline().pruneSyncedHistory(owner, keep = 1))
                assertNull(db.offline().session(owner, "synced-old"))
                assertTrue(db.offline().session(owner, "pending-old") != null)
                db.offline().savePack(pack)
                db.offline().addQuestions(listOf(OfflinePackQuestion(owner, pack.id, revision.id, revision.questionId,
                    revision.topic.id, 0, "checksum", gson.toJson(revision))))
                val retried = practice.retryMissed(owner, sessionId).session
                assertFalse(retried.id == sessionId)
                assertNull(retried.result)
                assertEquals(revision.questionId, retried.items.single().revision.questionId)
                assertNull(retried.items.single().feedback)

                // Discarding an unanswered session deletes it and its pending outbox entry.
                val pendingCountBeforeDiscard = db.outbox().pending(owner, 50).size
                practice.discard(owner, retried.id)
                assertNull(db.offline().session(owner, retried.id))
                assertTrue(db.outbox().pending(owner, 50).none { it.aggregateId == retried.id })
                assertTrue(db.outbox().pending(owner, 50).size < pendingCountBeforeDiscard)

                // closeAbandoned completes answered sessions and deletes unanswered ones.
                val emptyRun = practice.start(owner, pack.id, setOf("topic"), 1)
                val partialRun = practice.start(owner, pack.id, setOf("topic"), 1)
                practice.draft(owner, partialRun.session.id, partialRun.session.items.single().id, setOf("a"))
                practice.answer(owner, partialRun.session.id, partialRun.session.items.single().id)
                assertTrue(practice.closeAbandoned(owner))
                assertNull(db.offline().session(owner, emptyRun.session.id))
                assertTrue(db.outbox().pending(owner, 50).none { it.aggregateId == emptyRun.session.id })
                val finalized = requireNotNull(db.offline().session(owner, partialRun.session.id))
                assertTrue(finalized.completedAt != null)
                assertTrue(db.outbox().pending(owner, 50).any {
                    it.aggregateId == partialRun.session.id && it.operation == "PRACTICE_COMPLETE"
                })
                val historyIds = practice.history(owner, 0).items.map { it.id }
                assertTrue(partialRun.session.id in historyIds)
                assertFalse(emptyRun.session.id in historyIds)
            }
        } finally {
            context.deleteDatabase(name)
        }
        Unit
    }
}

internal inline fun <T> LocalDatabase.useTestDatabase(block: (LocalDatabase) -> T): T =
    try { block(this) } finally { close() }
