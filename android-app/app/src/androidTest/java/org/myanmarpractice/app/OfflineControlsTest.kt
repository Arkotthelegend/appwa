package org.myanmarpractice.app

import android.net.NetworkCapabilities
import android.os.Build
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.room.Room
import androidx.test.platform.app.InstrumentationRegistry
import androidx.work.NetworkType
import androidx.work.WorkManager
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import java.util.UUID

class OfflineControlsTest {
    @get:Rule val compose = createComposeRule()

    @Test fun transferShowsProgressAndOffersCancelThenRetry() {
        compose.setContent {
            var status by remember { mutableStateOf("DOWNLOADING") }
            PracticeTheme(AppLanguage.Myanmar) {
                DownloadStatus(OfflineTransfer("user", "pack", "work", "သင်္ချာ", status, 2048, 4096),
                    enabled = true, cancel = { status = "CANCELED" }, retry = { status = "QUEUED" })
            }
        }
        compose.onNodeWithText("50% • 2 KB / 4 KB").assertExists()
        compose.onNodeWithText("ရပ်ရန်").performClick()
        compose.onNodeWithText("ဒေါင်းလုဒ် ရပ်ထားသည်").assertExists()
        compose.onNodeWithText("ပြန်ဒေါင်းလုဒ်လုပ်ရန်").performClick()
        compose.onNodeWithText("စတင်ရန် စောင့်နေသည်").assertExists()
    }

    @Test fun downloadSchedulingIsUniqueAndRespectsNetworkPreference() = runBlocking {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val owner = UUID.randomUUID().toString()
        val pack = "s.${UUID.randomUUID()}.0"
        val settings = OfflineSettings(context)
        Room.inMemoryDatabaseBuilder(context, LocalDatabase::class.java).build().useTestDatabase { db ->
            val work = OfflineWork(context, db, settings)
            try {
                settings.wifiOnly(owner, true)
                work.download(owner, pack, "သင်္ချာ")
                val scheduled = requireNotNull(db.offline().transfer(owner, pack))
                val manager = WorkManager.getInstance(context)
                val info = withTimeout(15_000) {
                    manager.getWorkInfoByIdFlow(UUID.fromString(scheduled.workId)).filterNotNull().first()
                }
                if (Build.VERSION.SDK_INT >= 28) {
                    val request = requireNotNull(info.constraints.requiredNetworkRequest)
                    if (Build.VERSION.SDK_INT >= 31) {
                        assertTrue(request.hasTransport(NetworkCapabilities.TRANSPORT_WIFI))
                        assertTrue(request.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED))
                    }
                } else assertEquals(NetworkType.UNMETERED, info.constraints.requiredNetworkType)
                work.download(owner, pack, "သင်္ချာ")
                val active = withTimeout(15_000) {
                    manager.getWorkInfosForUniqueWorkFlow("offline:download:$owner:$pack").first()
                }
                assertTrue(active.count { !it.state.isFinished } <= 1)
                work.cancelDownload(owner, pack)
                assertEquals("CANCELED", db.offline().transfer(owner, pack)?.status)
            } finally {
                work.cancelAccount(owner)
            }
        }
        Unit
    }
}
