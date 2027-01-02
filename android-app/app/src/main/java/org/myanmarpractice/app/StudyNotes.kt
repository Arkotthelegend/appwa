package org.myanmarpractice.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.AtomicFile
import android.util.Base64
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.google.gson.Gson
import com.google.gson.annotations.SerializedName
import com.google.gson.reflect.TypeToken
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.util.Locale

data class NoteVersion(
    @SerializedName("id") val id: String,
    @SerializedName("liveVersion") val version: Int,
) {
    fun filename(): String {
        require(id.matches(Regex("[a-f0-9-]{36,64}")) && version > 0)
        return "$id-$version.json"
    }
}

data class NotePicture(
    @SerializedName("caption") val caption: String,
    @SerializedName("data") val data: String,
)

data class NoteUpdate(
    @SerializedName("version") val version: Int,
    @SerializedName("topicId") val topicId: String,
    @SerializedName("topic") val topic: GrammarTopic?,
)

data class CustomNoteSection(
    @SerializedName("key") val key: String,
    @SerializedName("labelEn") val labelEn: String,
    @SerializedName("labelMy") val labelMy: String,
)

data class CustomNoteSubject(
    @SerializedName("key") val key: String,
    @SerializedName("titleEn") val titleEn: String,
    @SerializedName("titleMy") val titleMy: String,
    @SerializedName("subtitleEn") val subtitleEn: String = "",
    @SerializedName("subtitleMy") val subtitleMy: String = "",
    @SerializedName("sections") val sections: List<CustomNoteSection> = emptyList(),
    @SerializedName("sortOrder") val sortOrder: Int = 100,
    @SerializedName("version") val version: Int = 1,
)

internal val LocalStudyNotes = compositionLocalOf { emptyList<NoteUpdate>() }
internal val LocalCustomNoteSubjects = compositionLocalOf { emptyList<CustomNoteSubject>() }
internal val LocalBuiltinNoteSections = compositionLocalOf { emptyMap<String, List<CustomNoteSection>>() }

private val inlineImageMarkerRegex = Regex("""^\s*\[image:(\d+)]\s*$""", RegexOption.IGNORE_CASE)

internal fun parseInlineImageIndex(text: String, pictureCount: Int): Int? {
    val match = inlineImageMarkerRegex.matchEntire(text) ?: return null
    val index = match.groupValues[1].toIntOrNull()?.minus(1) ?: return null
    return index.takeIf { it in 0 until pictureCount }
}

internal fun humanizeSectionKey(key: String): String =
    key.split('-', '_')
        .filter { it.isNotBlank() }
        .joinToString(" ") { part -> part.replaceFirstChar { it.titlecase(Locale.ENGLISH) } }

internal fun mergeNotes(base: GrammarCatalog, updates: List<NoteUpdate>, myanmar: Boolean): GrammarCatalog {
    if (updates.isEmpty()) return base
    val topics = base.topics.associateByTo(linkedMapOf()) { it.id }
    for ((_, id, topic) in updates) {
        if (topic == null || (topic.group.count { it == '/' } == 1) != myanmar) topics.remove(id)
        else topics[id] = topic
    }
    return base.copy(topics = topics.values.toList())
}

internal class NotesCache(private val directory: File) {
    constructor(context: Context) : this(File(context.filesDir, "notes-" + BuildConfig.API_URL.hashCode()))
    private val gson = Gson()
    private val index = AtomicFile(File(directory, "index"))
    private val subjectsFile = AtomicFile(File(directory, "subjects"))
    private val builtinSectionsFile = AtomicFile(File(directory, "builtin_sections"))
    private var loaded: List<NoteVersion>? = null
    private var current = emptyList<NoteUpdate>()
    private var currentSubjects = emptyList<CustomNoteSubject>()
    private var currentBuiltinSections = emptyMap<String, List<CustomNoteSection>>()

    private fun validSections(items: List<CustomNoteSection>): List<CustomNoteSection> =
        items.filter { it.key.isNotBlank() && (it.labelEn.isNotBlank() || it.labelMy.isNotBlank()) }

    suspend fun loadBuiltinSections(): Map<String, List<CustomNoteSection>> = withContext(Dispatchers.IO) {
        runCatching {
            val type = object : TypeToken<Map<String, List<CustomNoteSection>>>() {}.type
            val raw: Map<String, List<CustomNoteSection>>? =
                gson.fromJson(builtinSectionsFile.readFully().decodeToString(), type)
            currentBuiltinSections = raw.orEmpty()
                .mapValues { (_, list) -> validSections(list) }
                .filterValues { it.isNotEmpty() }
        }
        currentBuiltinSections
    }

    suspend fun refreshBuiltinSections(
        fetch: suspend () -> Map<String, List<CustomNoteSection>>,
    ): Map<String, List<CustomNoteSection>> = withContext(Dispatchers.IO) {
        directory.mkdirs()
        val cleaned = fetch()
            .mapValues { (_, list) -> validSections(list) }
            .filterValues { it.isNotEmpty() }
        if (cleaned != currentBuiltinSections) {
            builtinSectionsFile.save(gson.toJson(cleaned))
            currentBuiltinSections = cleaned
        }
        currentBuiltinSections
    }

    private fun validSubjects(items: List<CustomNoteSubject>): List<CustomNoteSubject> =
        items.filter { subject ->
            subject.key.isNotBlank() &&
                (subject.titleEn.isNotBlank() || subject.titleMy.isNotBlank()) &&
                subject.sections.isNotEmpty()
        }

    suspend fun loadSubjects(): List<CustomNoteSubject> = withContext(Dispatchers.IO) {
        runCatching {
            val loadedList = gson.fromJson(
                subjectsFile.readFully().decodeToString(),
                Array<CustomNoteSubject>::class.java,
            )?.toList().orEmpty()
            currentSubjects = validSubjects(loadedList)
        }
        currentSubjects
    }

    suspend fun refreshSubjects(fetch: suspend () -> List<CustomNoteSubject>): List<CustomNoteSubject> =
        withContext(Dispatchers.IO) {
            directory.mkdirs()
            val cleaned = validSubjects(fetch())
            if (cleaned != currentSubjects) {
                subjectsFile.save(gson.toJson(cleaned))
                currentSubjects = cleaned
            }
            currentSubjects
        }

    private fun read(file: File): NoteUpdate = file.bufferedReader().use { gson.fromJson(it, NoteUpdate::class.java) }

    private fun summary(update: NoteUpdate, entry: NoteVersion): NoteUpdate {
        require(update.version == entry.version && update.topicId.isNotBlank())
        val topic = update.topic ?: return update
        require(topic.id == update.topicId && topic.group.isNotBlank() && topic.title.isNotBlank())
        require(topic.items.isNotEmpty() || topic.noteBlocks.isNotEmpty() || topic.pictures.isNotEmpty())
        // Only keep captions and a local filename in memory until the reader opens the topic.
        return update.copy(topic = topic.copy(pictures = topic.pictures.map {
            require(it.data.startsWith("data:image/webp;base64,"))
            it.copy(data = entry.filename())
        }))
    }

    suspend fun load(): List<NoteUpdate> = withContext(Dispatchers.IO) {
        runCatching {
            val entries = gson.fromJson(index.readFully().decodeToString(), Array<NoteVersion>::class.java).toList()
            current = entries.map { summary(read(File(directory, it.filename())), it) }
            loaded = entries
        }
        current
    }

    // Switch snapshots only after every changed topic and its pictures are stored.
    suspend fun refresh(entries: List<NoteVersion>, fetch: suspend (String) -> NoteUpdate): List<NoteUpdate> =
        withContext(Dispatchers.IO) {
            if (entries == loaded) return@withContext current
            directory.mkdirs()
            val next = entries.map { entry ->
                val file = File(directory, entry.filename())
                if (file.exists()) {
                    runCatching { summary(read(file), entry) }.getOrNull()?.let { return@map it }
                }
                val update = fetch(entry.id)
                val info = summary(update, entry)
                AtomicFile(file).save(gson.toJson(update))
                info
            }
            index.save(gson.toJson(entries))
            loaded = entries
            current = next
            val retained = entries.map { it.filename() }.toSet()
            directory.listFiles()?.filter { it.extension == "json" && it.name !in retained }?.forEach { it.delete() }
            current
        }

    private fun AtomicFile.save(json: String) {
        val stream = startWrite()
        try {
            stream.write(json.encodeToByteArray())
            finishWrite(stream)
        } catch (error: Exception) {
            failWrite(stream)
            throw error
        }
    }

    suspend fun pictureBitmaps(filename: String): List<Bitmap?> = withContext(Dispatchers.IO) {
        require(filename.matches(Regex("[a-f0-9-]+[.]json")))
        runCatching {
            read(File(directory, filename)).topic?.pictures.orEmpty().map {
                val bytes = Base64.decode(it.data.substringAfter(','), Base64.DEFAULT)
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            }
        }.getOrDefault(emptyList())
    }

    suspend fun pictures(filename: String): List<ImageBitmap?> =
        pictureBitmaps(filename).map { it?.asImageBitmap() }
}

@Composable
internal fun NotePictureCard(
    bitmap: Bitmap?,
    caption: String,
    onOpen: ((Bitmap) -> Unit)? = null,
) {
    val colors = MaterialTheme.colorScheme
    val imageBitmap = remember(bitmap) { bitmap?.asImageBitmap() }
    val cleanedCaption = cleanNoteText(caption)
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
        color = colors.surfaceContainerLow,
        border = panelEdge(),
    ) {
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (bitmap != null && imageBitmap != null) {
                val openModifier = if (onOpen == null) Modifier else Modifier.clickable(
                    role = Role.Button,
                    onClickLabel = stringResource(R.string.view_profile_photo),
                ) { onOpen(bitmap) }
                Image(
                    bitmap = imageBitmap,
                    contentDescription = cleanedCaption.ifBlank { null },
                    contentScale = ContentScale.FillWidth,
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Color.White)
                        .then(openModifier),
                )
            }
            if (cleanedCaption.isNotBlank()) {
                val captionModifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 12.dp, end = 12.dp, top = if (imageBitmap == null) 10.dp else 0.dp, bottom = 10.dp)
                if (hasFormula(cleanedCaption)) {
                    QuestionText(
                        cleanedCaption,
                        modifier = captionModifier,
                        style = MaterialTheme.typography.bodySmall.copy(color = colors.onSurfaceVariant),
                    )
                } else {
                    Text(
                        cleanedCaption,
                        modifier = captionModifier,
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@Composable
internal fun NotePictures(pictures: List<NotePicture>) {
    val context = LocalContext.current
    val file = pictures.firstOrNull()?.data ?: return
    val images by produceState<List<Bitmap?>>(emptyList(), file) {
        value = NotesCache(context).pictureBitmaps(file)
    }
    pictures.forEachIndexed { i, picture ->
        NotePictureCard(images.getOrNull(i), picture.caption)
    }
}
