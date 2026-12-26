package org.myanmarpractice.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.http.HTTP

class PlayReleaseTest {
    @Test fun deleteAccountUsesRetrofitHttpDeleteWithBody() {
        val method = PracticeApi::class.java.declaredMethods.firstOrNull { it.name == "deleteAccount" }
        assertNotNull(method)
        val http = method!!.getAnnotation(HTTP::class.java)
        assertNotNull(http)
        assertEquals("DELETE", http!!.method)
        assertEquals("v1/me", http.path)
        assertTrue(http.hasBody)
    }

    @Test fun deleteAccountRequestDefaultsToConfirmTrue() {
        assertTrue(DeleteAccountRequest().confirm)
    }

    @Test fun legalUrlHandlesConfiguredAndUnconfiguredOrigins() {
        val privacy = legalUrl("legal/privacy")
        if (BuildConfig.API_URL == "https://unconfigured.invalid/" || BuildConfig.API_URL.isBlank()) {
            assertEquals(null, privacy)
        } else {
            assertTrue(privacy!!.endsWith("/legal/privacy"))
        }
    }
}
