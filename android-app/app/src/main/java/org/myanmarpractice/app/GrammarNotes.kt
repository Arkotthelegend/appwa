package org.myanmarpractice.app

import android.content.Context
import com.google.gson.Gson
import com.google.gson.annotations.SerializedName
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.Reader

enum class GrammarGroup(val wire: String) {
    STANDARD("standard"),
    PAST_EXAM("past_exam"),
}

data class GrammarNoteBlock(
    @SerializedName("type") val type: String = "",
    @SerializedName("text") val text: String = "",
)

data class GrammarItem(
    @SerializedName("q") val q: String = "",
    @SerializedName("a") val a: String = "",
)

data class GrammarTopic(
    @SerializedName("id") val id: String = "",
    @SerializedName("group") val group: String = "",
    @SerializedName("title") val title: String = "",
    @SerializedName("rule") val rule: String? = null,
    @SerializedName("noteBlocks") val noteBlocks: List<GrammarNoteBlock> = emptyList(),
    @SerializedName("items") val items: List<GrammarItem> = emptyList(),
)

data class GrammarCatalog(
    @SerializedName("sourceCommit") val sourceCommit: String = "",
    @SerializedName("version") val version: String = "",
    @SerializedName("topics") val topics: List<GrammarTopic> = emptyList(),
)

internal data class StyledSegment(
    val text: String,
    val emphasized: Boolean,
)

internal fun parseGrammarCatalog(reader: Reader): GrammarCatalog =
    Gson().fromJson(reader, GrammarCatalog::class.java) ?: GrammarCatalog()

internal fun parseBoldSegments(text: String): List<StyledSegment> {
    if (text.isEmpty()) return emptyList()
    val segments = mutableListOf<StyledSegment>()
    var cursor = 0
    while (cursor < text.length) {
        val start = text.indexOf("**", cursor)
        if (start < 0) {
            segments.add(StyledSegment(text.substring(cursor), emphasized = false))
            break
        }
        val end = text.indexOf("**", start + 2)
        if (end < 0) {
            segments.add(StyledSegment(text.substring(cursor), emphasized = false))
            break
        }
        if (start > cursor) {
            segments.add(StyledSegment(text.substring(cursor, start), emphasized = false))
        }
        if (end > start + 2) {
            segments.add(StyledSegment(text.substring(start + 2, end), emphasized = true))
        }
        cursor = end + 2
    }
    return segments
}

private val promptHintRegex = Regex("\\([^()]+\\)")

internal fun splitPromptSegments(prompt: String): List<StyledSegment> {
    if (prompt.isEmpty()) return emptyList()
    val segments = mutableListOf<StyledSegment>()
    var cursor = 0
    for (match in promptHintRegex.findAll(prompt)) {
        if (match.range.first > cursor) {
            segments.add(StyledSegment(prompt.substring(cursor, match.range.first), emphasized = false))
        }
        segments.add(StyledSegment(match.value, emphasized = true))
        cursor = match.range.last + 1
    }
    if (cursor < prompt.length) {
        segments.add(StyledSegment(prompt.substring(cursor), emphasized = false))
    }
    return segments
}

internal fun filterGrammarTopics(
    topics: List<GrammarTopic>,
    group: GrammarGroup,
    query: String,
): List<GrammarTopic> {
    val needle = query.trim()
    return topics.filter { topic ->
        topic.group == group.wire && (
            needle.isEmpty() ||
                topic.title.contains(needle, ignoreCase = true) ||
                (topic.rule?.contains(needle, ignoreCase = true) == true)
            )
    }
}

internal fun selectGrammarCatalog(local: GrammarCatalog, remote: GrammarCatalog?): GrammarCatalog =
    if (remote != null && remote.topics.isNotEmpty()) remote else local

internal object GrammarNotesStore {
    private const val CACHE_FILE = "grammar_notes_cache.json"

    @Volatile
    private var cached: GrammarCatalog? = null

    suspend fun load(context: Context): GrammarCatalog {
        cached?.let { return it }
        val loaded = withContext(Dispatchers.IO) {
            val cacheFile = File(context.filesDir, CACHE_FILE)
            val fromDisk = if (cacheFile.isFile) {
                runCatching {
                    cacheFile.bufferedReader(Charsets.UTF_8).use(::parseGrammarCatalog)
                }.getOrNull()?.takeIf { it.topics.isNotEmpty() }
            } else null

            fromDisk ?: context.assets.open("grammar_notes.json").bufferedReader(Charsets.UTF_8).use(::parseGrammarCatalog)
        }
        cached = loaded
        return loaded
    }

    suspend fun saveSynced(context: Context, remote: GrammarCatalog): GrammarCatalog {
        val current = load(context)
        val selected = selectGrammarCatalog(current, remote)
        if (selected === current || remote.topics.isEmpty()) return current
        withContext(Dispatchers.IO) {
            val cacheFile = File(context.filesDir, CACHE_FILE)
            val tempFile = File(context.filesDir, "$CACHE_FILE.tmp")
            tempFile.writeText(Gson().toJson(selected), Charsets.UTF_8)
            if (!tempFile.renameTo(cacheFile)) {
                cacheFile.writeText(Gson().toJson(selected), Charsets.UTF_8)
                tempFile.delete()
            }
        }
        cached = selected
        return selected
    }
}
