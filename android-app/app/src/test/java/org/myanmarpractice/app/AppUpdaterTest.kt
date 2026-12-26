package org.myanmarpractice.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import kotlin.io.path.createTempDirectory

class AppUpdaterTest {
    private val validSha = "a".repeat(64)
    private val validRelease = AppReleaseResponse(
        published = true,
        versionCode = 2,
        versionName = "1.0.1",
        minVersionCode = 1,
        apkUrl = "https://downloads.example.com/Reed-1.0.1.apk",
        sha256 = validSha.uppercase(),
        notesEn = "New UI",
        notesMy = "UI အသစ်",
    )

    @Test fun evaluatesOptionalAndMandatoryUpdates() {
        val optional = evaluateAppUpdate(1, validRelease)
        assertNotNull(optional)
        assertEquals(2, optional!!.versionCode)
        assertFalse(optional.mandatory)
        assertEquals(validSha, optional.sha256)

        val mandatory = evaluateAppUpdate(1, validRelease.copy(minVersionCode = 2))
        assertNotNull(mandatory)
        assertTrue(mandatory!!.mandatory)
    }

    @Test fun ignoresUnpublishedOlderOrInvalidReleases() {
        assertNull(evaluateAppUpdate(1, null))
        assertNull(evaluateAppUpdate(1, validRelease.copy(published = false)))
        assertNull(evaluateAppUpdate(2, validRelease))
        assertNull(evaluateAppUpdate(3, validRelease))
        assertNull(evaluateAppUpdate(1, validRelease.copy(apkUrl = "http://insecure.example.com/a.apk")))
        assertNull(evaluateAppUpdate(1, validRelease.copy(sha256 = "short")))
        assertNull(evaluateAppUpdate(1, validRelease.copy(versionName = "  ")))
    }

    @Test fun prunesStalePartAndOlderApkFilesOnly() {
        val dir = createTempDirectory("reed-updates-test").toFile()
        try {
            val part = File(dir, "reed-2.part").apply { writeText("partial") }
            val oldApk = File(dir, "reed-1.apk").apply { writeText("old") }
            val sameApk = File(dir, "reed-2.apk").apply { writeText("same") }
            val newerApk = File(dir, "reed-3.apk").apply { writeText("newer") }
            pruneOldUpdateApks(dir, currentVersionCode = 2)
            assertFalse(part.exists())
            assertFalse(oldApk.exists())
            assertFalse(sameApk.exists())
            assertTrue(newerApk.exists())
        } finally {
            dir.deleteRecursively()
        }
    }

    @Test fun computesKnownSha256Hex() {
        val dir = createTempDirectory("reed-sha-test").toFile()
        try {
            val file = File(dir, "sample.bin").apply { writeBytes("reed".toByteArray()) }
            assertEquals("d8252e5d78f9b929a157d4cd7e19ccf4a8adff7c4a7aa442fb84a3ecf8138ac9", sha256Hex(file))
        } finally {
            dir.deleteRecursively()
        }
    }
}
