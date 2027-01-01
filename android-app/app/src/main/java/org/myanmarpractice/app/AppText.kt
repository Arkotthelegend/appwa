package org.myanmarpractice.app

import android.content.Context
import android.content.res.Resources
import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.platform.LocalResources
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import java.util.IllegalFormatException
import java.util.Locale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

internal data class AppText(val version: Int = 0, val overrides: Map<String, Map<String, String>> = emptyMap())
internal val LocalAppText = compositionLocalOf { AppText() }
internal val LocalSelectLanguage = compositionLocalOf<(AppLanguage) -> Unit> { {} }

internal fun decodeAppText(json: JsonObject): AppText {
    val version = json.getValueOrThrow("version").asInt
    require(version >= 0)
    val overrides = json.getValueOrThrow("overrides").asJsonObject.entrySet().associate { (key, pair) ->
        key to pair.asJsonObject.entrySet().associate { (language, value) ->
            require(language in setOf("my", "en") && value.isJsonPrimitive && value.asJsonPrimitive.isString)
            language to value.asString.also { require(it.isNotBlank() && it.length <= 2000) }
        }
    }
    return AppText(version, overrides)
}

private fun JsonObject.getValueOrThrow(key: String) = requireNotNull(get(key))

internal class AppTextCache(context: Context) {
    private val prefs = context.getSharedPreferences("app-text", Context.MODE_PRIVATE)
    private val key = BuildConfig.API_URL

    suspend fun load() = withContext(Dispatchers.IO) {
        runCatching { decodeAppText(JsonParser.parseString(prefs.getString(key, "")).asJsonObject) }
            .getOrDefault(AppText())
    }

    suspend fun refresh(current: AppText, fetch: suspend (Int) -> JsonObject): AppText = withContext(Dispatchers.IO) {
        try {
            val response = fetch(current.version)
            if (response["version"].asInt == current.version) return@withContext current
            val next = decodeAppText(response)
            if (prefs.edit().putString(key, response.toString()).commit()) next else current
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            current
        }
    }
}

private val formatToken = Regex("""%(?:[1-9]\d*\${'$'}[sd]|%|.?)""")
private fun tokens(text: String) = formatToken.findAll(text).map { it.value }.sorted().toList()

// Old installations may still have a different formatting contract for the same key.
internal fun compatibleText(original: String, replacement: String?) =
    replacement?.takeIf { tokens(it) == tokens(original) } ?: original

@Composable
internal fun stringResource(@StringRes id: Int, vararg formatArgs: Any): String =
    localizedText(LocalResources.current, id, *formatArgs)

@Composable
internal fun localizedText(resources: Resources, @StringRes id: Int, vararg args: Any): String {
    return LocalAppText.current.resolve(resources, id, *args)
}

internal fun AppText.resolve(resources: Resources, @StringRes id: Int, vararg args: Any): String {
    val strings = overrides
    val locale = resources.configuration.locales[0] ?: Locale.ENGLISH
    val original = resources.getString(id)
    val entry = if (strings.isEmpty()) null else strings[resources.getResourceEntryName(id)]
    val replacement = entry?.get(locale.language) ?: entry?.get("en") ?: entry?.get("my")
    val text = compatibleText(original, replacement)
    if (args.isEmpty()) return text
    return try {
        String.format(locale, text, *args)
    } catch (_: IllegalFormatException) {
        resources.getString(id, *args)
    }
}
