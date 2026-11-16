package org.myanmarpractice.app

import android.content.ContextWrapper
import androidx.room.Room
import androidx.test.platform.app.InstrumentationRegistry
import com.google.gson.Gson
import kotlinx.coroutines.runBlocking
import okhttp3.FormBody
import okhttp3.OkHttpClient
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.io.IOException
import java.util.UUID

class OfflineSyncTest {
    @Test fun retriesLostResponsesKeepsUnacknowledgedEventsAndReconcilesInvalidCursor() = runBlocking {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val owner = UUID.randomUUID().toString()
        val other = UUID.randomUUID().toString()
        val prefName = "offline-sync-test-$owner"
        val vault = SavedSignIn(object : ContextWrapper(context) {
            override fun getSharedPreferences(name: String, mode: Int) = baseContext.getSharedPreferences(prefName, mode)
        }, Gson())
        vault.save(SavedCredentials("refresh", "firebase-learner", Account(owner, "Offline learner")))
        val unused = Retrofit.Builder().baseUrl("https://unused.invalid/").build().create(PracticeApi::class.java)
        val practice = object : PracticeApi by unused {
            override suspend fun account(bearer: String): Account {
                assertEquals("Bearer access", bearer)
                return Account(owner, "Offline learner")
            }
        }
        val client = OkHttpClient.Builder().addInterceptor { chain ->
            val request = chain.request()
            assertEquals("securetoken.googleapis.com", request.url.host)
            assertEquals("/v1/token", request.url.encodedPath)
            assertEquals("POST", request.method)
            val form = request.body as FormBody
            assertEquals(mapOf("grant_type" to "refresh_token", "refresh_token" to "refresh"),
                (0 until form.size).associate { form.name(it) to form.value(it) })
            okhttp3.Response.Builder().request(request).protocol(okhttp3.Protocol.HTTP_1_1)
                .code(200).message("OK")
                .body("""{"id_token":"access","refresh_token":"refresh","expires_in":"3600","user_id":"firebase-learner","project_id":"1234567890"}""".toResponseBody())
                .build()
        }.build()
        val auth = Retrofit.Builder().baseUrl("https://identitytoolkit.googleapis.com/").client(client)
            .addConverterFactory(GsonConverterFactory.create()).build().create(AuthApi::class.java)
        val session = SessionStore(auth, practice, vault)
        val firstId = UUID.randomUUID().toString()
        val secondId = UUID.randomUUID().toString()
        val network = SyncFixture(firstId)
        try {
            Room.inMemoryDatabaseBuilder(context, LocalDatabase::class.java).build().useTestDatabase { db ->
                for ((index, eventId) in listOf(firstId, secondId).withIndex()) {
                    db.outbox().store(OutboxEntry(owner, eventId, "BOOKMARK_SET",
                        """{"eventId":"$eventId"}""", 1, "q$index", localOrder = index + 1L))
                }
                db.offline().saveBookmark(OfflineBookmark(owner, "stale", true, null))
                db.offline().saveBookmark(OfflineBookmark(owner, "dirty", true, secondId))
                db.offline().saveSync(OfflineSyncState(owner, cursor = "old"))
                val settings = OfflineSettings(context)
                val work = OfflineWork(context, db, settings)
                val downloads = OfflineDownloads(context, db, network, session, Gson())
                val sync = OfflineSynchronizer(db, network, session, downloads, work, Gson())
                assertTrue(runCatching { sync.run(owner) }.exceptionOrNull() is IOException)
                assertEquals(listOf(firstId, secondId), db.outbox().pending(owner, 20).map { it.operationId })
                assertTrue(sync.run(owner))
                assertEquals(listOf(secondId), db.outbox().pending(owner, 20).map { it.operationId })
                assertEquals(listOf("old", null), network.cursors)
                assertEquals(listOf("dirty", "remote"), db.offline().bookmarks(owner, 20, 0).map { it.questionId })
                assertFalse(sync.run(owner))
                assertTrue(db.outbox().pending(owner, 20).isEmpty())
                assertEquals(listOf("remote"), db.offline().bookmarks(owner, 20, 0).map { it.questionId })
                assertNotNull(db.offline().sync(owner)?.lastSync)
                assertEquals(listOf(firstId, secondId), network.accepted.toList())
                assertTrue(runCatching { sync.run(other) }.exceptionOrNull() is SignInRequired)
                assertEquals(3, network.posts)
            }
        } finally {
            vault.clear()
            context.deleteSharedPreferences(prefName)
        }
        Unit
    }

    private class SyncFixture(private val firstId: String) : OfflineApi {
        var posts = 0
        val accepted = linkedSetOf<String>()
        val cursors = mutableListOf<String?>()
        override suspend fun events(bearer: String, input: SyncBatch): SyncAcks {
            assertEquals("Bearer access", bearer)
            val ids = input.events.map { it["eventId"].asString }
            posts++
            if (posts == 1) {
                accepted.addAll(ids)
                throw IOException("Response lost after commit")
            }
            val ack = if (posts == 2) ids.filter { it == firstId } else ids
            return SyncAcks(ack.map { SyncAck(it, "ACCEPTED", null) })
        }
        override suspend fun progress(bearer: String, cursor: String?): ProgressDelta {
            cursors.add(cursor)
            if (cursor == "old") throw HttpException(Response.error<ProgressDelta>(409, "".toResponseBody()))
            val rows = if (cursor == null) listOf(RemoteBookmark("remote", true), RemoteBookmark("dirty", false)) else emptyList()
            return ProgressDelta(rows, "cursor", false, null)
        }
        override suspend fun catalog(bearer: String, after: String?, query: String?, difficulty: Difficulty?) =
            error("Unexpected catalog")
        override suspend fun manifest(bearer: String, id: String) = error("Unexpected manifest")
        override suspend fun content(bearer: String, id: String, version: String, revisions: String) = error("Unexpected content")
        override suspend fun asset(bearer: String, pack: String, asset: String) = error("Unexpected asset")
        override suspend fun changes(bearer: String, pack: String, cursor: String) = error("Unexpected changes")
    }
}
