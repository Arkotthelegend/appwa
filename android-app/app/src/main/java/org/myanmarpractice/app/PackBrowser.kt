package org.myanmarpractice.app

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp

// Only metadata is paged here. Question payloads are fetched after download confirmation.
internal suspend fun loadPackIndex(
    start: String?,
    initial: List<PackCatalogItem>,
    fetch: suspend (String?) -> LearningPage<PackCatalogItem>,
    publish: (List<PackCatalogItem>, String?) -> Unit,
) {
    val items = initial.associateByTo(linkedMapOf()) { it.id }
    val seen = mutableSetOf<String?>()
    var cursor = start
    do {
        seen.add(cursor)
        val page = fetch(cursor)
        check(page.next == null || page.next !in seen) { "Repeated pack cursor" }
        page.items.forEach { items[it.id] = it }
        cursor = page.next
        publish(items.values.toList(), cursor)
    } while (cursor != null)
}

internal data class PackSubject(val chapters: List<PackCatalogItem>, val subjectPacks: List<PackCatalogItem>) {
    val first = chapters.firstOrNull() ?: subjectPacks.first()
    // Subject packs repeat the same questions in a different grouping.
    val questions = chapters.ifEmpty { subjectPacks }.sumOf { it.count }
}

private val chapterNumber = Regex("[0-9]+")
internal fun packSubjects(items: List<PackCatalogItem>, search: String): List<PackSubject> {
    val query = search.trim()
    return items.filter { it.subjectName.contains(query, true) || it.topicName?.contains(query, true) == true }
        .groupBy { it.subjectId }.values.map { group ->
            val (chapters, subjects) = group.partition { it.topicId != null }
            PackSubject(
                chapters.sortedWith(compareBy<PackCatalogItem> {
                    chapterNumber.find(it.topicName.orEmpty())?.value?.toIntOrNull() ?: Int.MAX_VALUE
                }.thenBy { it.topicName }.thenBy { it.topicId }.thenBy { it.part }),
                subjects.sortedWith(compareBy<PackCatalogItem> { it.id.isPremiumPack() }.thenBy { it.part }),
            )
        }.sortedBy { it.first.subjectName.lowercase() }
}

private fun subjectArt(code: String?) = when (code) {
    "MYANMAR" -> R.drawable.reed_3d_note_myanmar
    "ENGLISH" -> R.drawable.reed_3d_note_english
    "PHYSICS" -> R.drawable.reed_3d_note_physics
    "CHEMISTRY" -> R.drawable.reed_3d_note_chemistry
    "ECONOMICS" -> R.drawable.reed_3d_note_economics
    "MATHEMATICS" -> R.drawable.reed_3d_progress
    else -> R.drawable.reed_3d_books
}

@Composable
internal fun PackBrowser(
    local: OfflineUi, offline: Boolean, busy: Boolean, refresh: () -> Unit, preview: (String) -> Unit,
    downloadAll: (List<PackCatalogItem>) -> Unit,
) {
    if (offline) {
        StudyPanel { Text(stringResource(R.string.network_to_find_packs)) }
        return
    }
    if (local.catalogLoading || !local.catalogLoaded && !local.catalogFailed) {
        LinearProgressIndicator(Modifier.fillMaxWidth())
        if (local.catalog.isEmpty()) return
    }
    if (local.catalogFailed) {
        StudyPanel(tone = StudyTone.Error) {
            Text(stringResource(R.string.pack_catalog_error))
            SecondaryButton(onClick = refresh) { Text(stringResource(R.string.try_again)) }
        }
    }
    if (!local.catalogLoaded && local.catalog.isEmpty()) return

    PackDirectory(local.catalog, refresh = refresh.takeUnless { local.catalogFailed || local.catalogLoading },
        saved = false, complete = local.catalogLoaded,
        subjectAction = { subject ->
            if (local.catalogLoaded) SubjectDownload(local, subject, busy, downloadAll)
        },
    ) { item ->
        val active = local.transfers.any { it.packId == item.id && it.status in working }
        CatalogPackRow(item, local.packs.any { it.id == item.id && it.count > 0 }, !busy && !active,
            queued = active) { preview(item.id) }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun PackDirectory(
    items: List<PackCatalogItem>,
    refresh: (() -> Unit)? = null,
    saved: Boolean = true,
    complete: Boolean = true,
    subjectAction: @Composable (String) -> Unit = {},
    row: @Composable (PackCatalogItem) -> Unit,
) {
    var query by rememberSaveable { mutableStateOf("") }
    var subjectId by rememberSaveable { mutableStateOf<String?>(null) }
    var whole by rememberSaveable { mutableStateOf(false) }
    val focus = LocalFocusManager.current
    val subjects = remember(items, query) { packSubjects(items, query) }
    val selected = subjects.find { it.first.subjectId == subjectId }
    LaunchedEffect(selected == null) { if (selected == null) subjectId = null }
    BackHandler(selected != null) { subjectId = null }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(selected?.first?.subjectName ?: stringResource(R.string.choose_subject),
            Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
        if (selected != null) {
            TextButton(onClick = { subjectId = null }) { Text(stringResource(R.string.change)) }
        } else if (refresh != null) {
            TextButton(onClick = refresh) { Text(stringResource(R.string.grammar_refresh)) }
        }
    }
    if (selected == null || query.isNotEmpty() || selected.chapters.size > 5) {
        OutlinedTextField(query, {
            query = it.take(120)
            whole = false
        },
            modifier = Modifier.fillMaxWidth(), singleLine = true, shape = MaterialTheme.shapes.medium,
            label = { Text(stringResource(R.string.search_packs_hint)) },
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { focus.clearFocus() }),
            trailingIcon = if (query.isEmpty()) null else ({
                TextButton(onClick = { query = "" }) { Text(stringResource(R.string.grammar_clear_search)) }
            }))
    }
    if (selected == null) {
        if (complete && subjects.isEmpty()) Text(stringResource(R.string.no_matching_packs))
        PackPage(subjects, query) { subject ->
            Surface(onClick = {
                focus.clearFocus()
                whole = subject.chapters.isEmpty()
                subjectId = subject.first.subjectId
            }, shape = MaterialTheme.shapes.large, border = panelEdge()) {
                Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Image(painterResource(subjectArt(subject.first.curriculumSubject)), null, Modifier.size(48.dp))
                    Column(Modifier.weight(1f)) {
                        Text(subject.first.subjectName, style = MaterialTheme.typography.titleMedium)
                        Text(if (saved) stringResource(R.string.saved_pack_count, subject.chapters.size + subject.subjectPacks.size)
                            else stringResource(R.string.pack_question_total, subject.questions),
                            style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    NavigationChevron()
                }
            }
        }
    } else {
        subjectAction(selected.first.subjectId)
        val showWhole = selected.chapters.isEmpty() || whole && selected.subjectPacks.isNotEmpty()
        if (selected.chapters.isNotEmpty() && selected.subjectPacks.isNotEmpty()) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = !showWhole, onClick = { whole = false },
                    label = { Text(stringResource(R.string.pack_by_chapter)) })
                FilterChip(selected = showWhole, onClick = { whole = true },
                    label = { Text(stringResource(R.string.pack_by_subject)) })
            }
        }
        val packs = if (showWhole) selected.subjectPacks else selected.chapters
        PackPage(packs, query to showWhole, row)
    }
}

@Composable
internal fun <T> PackPage(items: List<T>, resetKey: Any, row: @Composable (T) -> Unit) {
    val size = 5
    var page by rememberSaveable(resetKey) { mutableIntStateOf(0) }
    val pages = (items.size + size - 1) / size
    val current = page.coerceAtMost((pages - 1).coerceAtLeast(0))
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (pages > 1) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween) {
                TextButton(enabled = current > 0, onClick = { page = current - 1 }) {
                    Text(stringResource(R.string.grammar_prev_page))
                }
                Text(stringResource(R.string.grammar_page_indicator, current + 1, pages),
                    style = MaterialTheme.typography.labelLarge)
                TextButton(enabled = current + 1 < pages, onClick = { page = current + 1 }) {
                    Text(stringResource(R.string.grammar_next_page))
                }
            }
        }
        items.subList(current * size, minOf(items.size, (current + 1) * size)).forEach { row(it) }
    }
}
