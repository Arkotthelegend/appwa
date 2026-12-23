package org.myanmarpractice.app

import androidx.compose.material3.Text
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.platform.app.InstrumentationRegistry
import com.google.gson.JsonParser
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

class AppTextUiTest {
    @get:Rule val compose = createComposeRule()

    @Test fun publishedTabsSurviveOfflineAndReset() {
        val context = object : android.content.ContextWrapper(InstrumentationRegistry.getInstrumentation().targetContext) {
            override fun getSharedPreferences(name: String, mode: Int) =
                super.getSharedPreferences("test-$name", mode)
        }
        val cache = AppTextCache(context)
        val published = runBlocking {
            cache.refresh(AppText()) {
                JsonParser.parseString("""{"version":4,"overrides":{"home_tab_today":{"en":"Start","my":"ပင်မ"}}}""").asJsonObject
            }
        }
        assertEquals(4, published.version)
        val offline = runBlocking {
            val reloaded = AppTextCache(context).load()
            cache.refresh(reloaded) { throw java.io.IOException() }
        }
        assertEquals(published, offline)
        val language = mutableStateOf(AppLanguage.English)
        val copy = mutableStateOf(offline)
        compose.setContent {
            PracticeTheme(language.value, appText = copy.value) {
                Text(stringResource(R.string.home_tab_today))
            }
        }
        compose.onNodeWithText("Start").assertIsDisplayed()
        compose.runOnIdle { language.value = AppLanguage.Myanmar }
        compose.onNodeWithText("ပင်မ").assertIsDisplayed()
        val reset = runBlocking {
            cache.refresh(offline) { JsonParser.parseString("""{"version":5,"overrides":{}}""").asJsonObject }
        }
        compose.runOnIdle { copy.value = reset }
        compose.onNodeWithText("ယနေ့").assertIsDisplayed()
    }
}
