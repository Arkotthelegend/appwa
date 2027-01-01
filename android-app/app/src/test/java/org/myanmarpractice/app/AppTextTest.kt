package org.myanmarpractice.app

import com.google.gson.JsonParser
import org.junit.Assert.*
import org.junit.Test

class AppTextTest {
    @Test fun cacheRoundTrip() {
        val json = """{"version":2,"overrides":{"home_tab_today":{"en":"Start","my":"ပင်မ"}}}"""
        val snapshot = decodeAppText(JsonParser.parseString(json).asJsonObject)
        assertEquals(2, snapshot.version)
        assertEquals("ပင်မ", snapshot.overrides["home_tab_today"]?.get("my"))
        assertEquals("Start", snapshot.overrides["home_tab_today"]?.get("en"))
        assertTrue(runCatching { decodeAppText(JsonParser.parseString("""{"version":3}""").asJsonObject) }.isFailure)
    }

    @Test fun fallbackOnIncompatibleFormat() {
        val base = "Score %1\$d%%"
        assertEquals(base, compatibleText(base, "%1\$s%%"))
        assertEquals(base, compatibleText(base, null))
        assertEquals(base, compatibleText(base, "%1\$d%"))
        assertEquals("%1\$d%% correct", compatibleText(base, "%1\$d%% correct"))
    }

    @Test fun unifiedOverrideDecodesAndMatchesBothLanguages() {
        val json = """{"version":5,"overrides":{"home_tab_today":{"en":"ယနေ့ / Today","my":"ယနေ့ / Today"},"home_tab_study":{"my":"လေ့လာရန်"}}}"""
        val snapshot = decodeAppText(JsonParser.parseString(json).asJsonObject)
        assertEquals(5, snapshot.version)
        val today = snapshot.overrides["home_tab_today"]
        assertEquals("ယနေ့ / Today", today?.get("en"))
        assertEquals("ယနေ့ / Today", today?.get("my"))
        val study = snapshot.overrides["home_tab_study"]
        assertEquals("လေ့လာရန်", study?.get("en") ?: study?.get("my"))
    }
}
