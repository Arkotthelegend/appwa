@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

internal enum class NoteBook(val title: Int, val subtitle: Int, val art: Int, val tone: StudyTone, val subject: NoteSubject? = null) {
    Grammar(R.string.notes_grammar_title, R.string.notes_grammar_subtitle, R.drawable.reed_3d_note_grammar, StudyTone.Gold),
    Myanmar(R.string.mm_notes_title, R.string.mm_notes_subtitle, R.drawable.reed_3d_note_myanmar, StudyTone.Bronze),
    English(NoteSubject.English.label, NoteSubject.English.subtitle, R.drawable.reed_3d_note_english, StudyTone.Special, NoteSubject.English),
    Physics(NoteSubject.Physics.label, NoteSubject.Physics.subtitle, R.drawable.reed_3d_note_physics, StudyTone.Information, NoteSubject.Physics),
    Chemistry(NoteSubject.Chemistry.label, NoteSubject.Chemistry.subtitle, R.drawable.reed_3d_note_chemistry, StudyTone.Success, NoteSubject.Chemistry),
    Economics(NoteSubject.Economics.label, NoteSubject.Economics.subtitle, R.drawable.reed_3d_note_economics, StudyTone.Brand, NoteSubject.Economics),
}

private val customSubjectTones = listOf(
    StudyTone.Brand, StudyTone.Information, StudyTone.Success,
    StudyTone.Gold, StudyTone.Special, StudyTone.Bronze,
)

internal fun CustomNoteSubject.tone(): StudyTone =
    customSubjectTones[Math.floorMod(key.hashCode(), customSubjectTones.size)]

@Composable
internal fun CustomNoteSubject.localizedTitle(): String =
    if (usesMyanmarLayout()) titleMy.ifBlank { titleEn } else titleEn.ifBlank { titleMy }

@Composable
internal fun CustomNoteSection.localizedLabel(): String =
    if (usesMyanmarLayout()) labelMy.ifBlank { labelEn } else labelEn.ifBlank { labelMy }

@Composable
internal fun CustomNoteSubject.localizedSubtitle(): String {
    val explicit = if (usesMyanmarLayout()) subtitleMy.ifBlank { subtitleEn } else subtitleEn.ifBlank { subtitleMy }
    if (explicit.isNotBlank()) return explicit
    val labels = sections.map { it.localizedLabel() }.filter { it.isNotBlank() }
    return if (labels.isNotEmpty()) labels.joinToString(" · ") else stringResource(R.string.custom_notes_default_subtitle)
}

private data class NotesMenuEntry(
    val title: String,
    val subtitle: String,
    val art: Int,
    val tone: StudyTone,
    val onClick: () -> Unit,
)

@Composable
internal fun NotesMenu(
    openGrammar: () -> Unit,
    openMyanmar: () -> Unit,
    openSubject: (NoteSubject) -> Unit = {},
    openCustomSubject: (String) -> Unit = {},
) {
    val customSubjects = LocalCustomNoteSubjects.current
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), itemVerticalAlignment = Alignment.CenterVertically) {
            Title(stringResource(R.string.notes_title))
            StudyTag(stringResource(R.string.notes_offline_free_tag), StudyTone.Brand)
        }
        Text(stringResource(R.string.notes_subtitle), style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    val entries = NoteBook.entries.map { book ->
        NotesMenuEntry(
            title = stringResource(book.title),
            subtitle = stringResource(book.subtitle),
            art = book.art,
            tone = book.tone,
            onClick = {
                when (book) {
                    NoteBook.Grammar -> openGrammar()
                    NoteBook.Myanmar -> openMyanmar()
                    else -> openSubject(requireNotNull(book.subject))
                }
            },
        )
    } + customSubjects.map { custom ->
        NotesMenuEntry(
            title = custom.localizedTitle(),
            subtitle = custom.localizedSubtitle(),
            art = R.drawable.reed_3d_books,
            tone = custom.tone(),
            onClick = { openCustomSubject(custom.key) },
        )
    }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = if (maxWidth >= 620.dp) 2 else 1
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            entries.chunked(columns).forEach { rowEntries ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    rowEntries.forEach { entry ->
                        Surface(
                            onClick = entry.onClick,
                            modifier = Modifier.weight(1f).semantics { role = Role.Button },
                            color = MaterialTheme.colorScheme.surface, border = panelEdge(), shape = MaterialTheme.shapes.large,
                        ) {
                            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                BookArt(entry.art, entry.tone)
                                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text(entry.title, Modifier.fillMaxWidth(), style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.SemiBold)
                                    Text(entry.subtitle, style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                NavigationChevron()
                            }
                        }
                    }
                    if (columns == 2 && rowEntries.size == 1) {
                        Spacer(Modifier.weight(1f))
                    }
                }
            }
        }
    }
}

@Composable
private fun BookArt(art: Int, tone: StudyTone) {
    Image(painterResource(art), null, Modifier.size(52.dp)
        .background(tone.colors().fill, MaterialTheme.shapes.medium).padding(5.dp))
}

@Composable
internal fun BookHeading(art: Int, tone: StudyTone, title: String, context: String? = null) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        BookArt(art, tone)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            if (context != null) Text(context, style = MaterialTheme.typography.labelLarge, color = tone.colors().ink)
            Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
internal fun BookHeading(book: NoteBook, title: String, context: String? = null) {
    BookHeading(book.art, book.tone, title, context)
}

@Composable
internal fun CustomSubjectNotesScreen(
    subjectKey: String,
    profileGrade: SchoolGrade?,
    topicId: String?,
    openTopic: (String, String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val customSubjects = LocalCustomNoteSubjects.current
    val updates = LocalStudyNotes.current
    val subject = remember(customSubjects, subjectKey) {
        customSubjects.find { it.key == subjectKey }
    }
    if (subject == null) {
        ScreenColumn(modifier) { Text(stringResource(R.string.custom_notes_empty_subject)) }
        return
    }
    val catalog = remember(subjectKey, updates) {
        val topics = updates.mapNotNull { it.topic }.filter { topic ->
            topic.group.count { it == '/' } == 2 &&
                topic.group.substringAfter('/').substringBefore('/') == subjectKey
        }
        GrammarCatalog(topics = topics)
    }
    val grades = remember(catalog) {
        catalog.topics.groupBy { it.group.substringBefore('/') }
    }
    val available = SchoolGrade.entries.filter { it.wire in grades }
    val tone = subject.tone()
    if (available.isEmpty()) {
        ScreenColumn(modifier, study = true) {
            BookHeading(R.drawable.reed_3d_books, tone, subject.localizedTitle())
            Text(stringResource(R.string.custom_notes_empty_subject), color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        return
    }
    var selectedGrade by rememberSaveable(subjectKey, profileGrade) {
        mutableStateOf(profileGrade?.takeIf { it in available } ?: available.first())
    }
    val grade = selectedGrade.takeIf { it in available } ?: available.first()
    val groups = grades.getValue(grade.wire).groupBy { it.group.substringAfterLast('/') }
    val orderedKeys = remember(subject, groups) {
        val declared = subject.sections.map { it.key }.filter { it in groups }
        val extra = groups.keys.filter { it !in declared }
        declared + extra
    }
    if (orderedKeys.isEmpty()) {
        ScreenColumn(modifier, study = true) {
            BookHeading(R.drawable.reed_3d_books, tone, subject.localizedTitle())
            Text(stringResource(R.string.custom_notes_empty_subject), color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        return
    }
    var sectionKey by rememberSaveable(subjectKey, grade) { mutableStateOf(orderedKeys.first()) }
    var search by rememberSaveable(subjectKey, grade, sectionKey) { mutableStateOf("") }
    val pages = rememberSaveableStateHolder()
    val focus = LocalFocusManager.current
    val activeKey = sectionKey.takeIf { it in orderedKeys } ?: orderedKeys.first()
    val query = search.trim()
    if (topicId != null) {
        NoteDetailScreen(topicId, catalog, modifier, customSubject = subject, query = query)
        return
    }
    val sectionLabelMap = subject.sections.associate { it.key to it.localizedLabel() }
    val builtInSectionLabels = NoteSection.entries.associate { it.key to stringResource(it.label) }
    val labelForKey: (String) -> String = { key ->
        sectionLabelMap[key] ?: builtInSectionLabels[key] ?: key
    }
    val topics = groups.getValue(activeKey)
    pages.SaveableStateProvider("custom-" + subjectKey) {
        ScreenColumn(modifier, study = true) {
            BookHeading(R.drawable.reed_3d_books, tone, subject.localizedTitle())
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Chips(available, { it == grade }, { stringResource(it.label) }, enabled = true, tone = tone) {
                    focus.clearFocus()
                    selectedGrade = it
                }
                if (orderedKeys.size > 1) {
                    Chips(orderedKeys, { it == activeKey }, { labelForKey(it) }, enabled = true, tone = StudyTone.Slate) {
                        focus.clearFocus()
                        sectionKey = it
                    }
                } else {
                    Text(labelForKey(activeKey), style = MaterialTheme.typography.titleMedium)
                }
            }
            OutlinedTextField(value = search, onValueChange = { search = it.take(100) },
                modifier = Modifier.fillMaxWidth(), singleLine = true, colors = studyFieldColors(),
                label = { Text(stringResource(R.string.notes_search)) },
                trailingIcon = if (search.isEmpty()) null else ({
                    TextButton(onClick = { search = "" }) { Text(stringResource(R.string.grammar_clear_search)) }
                }))
            val results = topics.filter { it.matchesNote(query) }
            if (results.isEmpty()) Text(stringResource(R.string.notes_no_results))
            results.forEach { topic ->
                val preview = if (query.isNotEmpty()) {
                    topic.items.firstOrNull { it.q.contains(query, true) }?.q
                        ?: topic.noteBlocks.firstOrNull {
                            parseInlineImageIndex(it.text, topic.pictures.size) == null && it.text.contains(query, true)
                        }?.text
                } else if (topic.group.endsWith("/definitions")) {
                    topic.items.take(2).joinToString("  ·  ") { it.q }
                } else null
                Surface(onClick = { focus.clearFocus(); openTopic(subjectKey, topic.id) },
                    modifier = Modifier.fillMaxWidth().semantics { role = Role.Button },
                    color = MaterialTheme.colorScheme.surface, border = panelEdge(), shape = MaterialTheme.shapes.large) {
                    Row(Modifier.padding(horizontal = 16.dp, vertical = 14.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                            Text(topic.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            if (!preview.isNullOrBlank() && !hasFormula(preview)) {
                                Text(preview, style = MaterialTheme.typography.bodyMedium, maxLines = 2,
                                    overflow = TextOverflow.Ellipsis, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            Text(if (topic.items.isEmpty() && activeKey != NoteSection.Dialogues.key) stringResource(R.string.grammar_tab_note)
                                else if (topic.items.isEmpty()) pluralStringResource(R.plurals.notes_turns, topic.noteBlocks.size, topic.noteBlocks.size)
                                else pluralStringResource(R.plurals.mm_card_count, topic.items.size, topic.items.size),
                                color = tone.colors().ink, style = MaterialTheme.typography.labelLarge)
                        }
                        NavigationChevron()
                    }
                }
            }
        }
    }
}

internal enum class NoteSection(val key: String, val label: Int) {
    Poetry("poetry", R.string.mm_poetry), Prose("prose", R.string.mm_prose),
    Play("play", R.string.mm_play), Figures("figures", R.string.mm_figures),
    Definitions("definitions", R.string.subject_notes_definitions), Formulas("formulas", R.string.subject_notes_formulas),
    Dialogues("dialogues", R.string.subject_notes_dialogues), Qa("qa", R.string.subject_notes_qa),
}

internal fun GrammarTopic.matchesNote(query: String): Boolean =
    title.contains(query, true) ||
        pictures.any { it.caption.contains(query, true) } ||
        items.any { it.q.contains(query, true) } ||
        noteBlocks.any { parseInlineImageIndex(it.text, pictures.size) == null && it.text.contains(query, true) }

@Composable
internal fun GradedNotes(book: NoteBook, catalog: GrammarCatalog, profileGrade: SchoolGrade?,
    topicId: String?, openTopic: (String) -> Unit, modifier: Modifier) {
    val updates = LocalStudyNotes.current
    val bookSubjectKey = if (book == NoteBook.Myanmar) "my" else book.subject?.key
    val builtinCustomSections = if (bookSubjectKey != null) {
        LocalBuiltinNoteSections.current[bookSubjectKey].orEmpty()
    } else emptyList()
    val merged = remember(book, catalog, updates) { mergeNotes(catalog, updates, book == NoteBook.Myanmar) }
    val grades = remember(book, merged) {
        merged.topics.filter { topic ->
            book.subject == null || topic.group.substringAfter('/').substringBefore('/') == book.subject.key
        }.groupBy { it.group.substringBefore('/') }
    }
    val available = SchoolGrade.entries.filter { it.wire in grades }
    if (available.isEmpty()) {
        ScreenColumn(modifier) { Text(stringResource(R.string.notes_no_results)) }
        return
    }
    var selectedGrade by rememberSaveable(book, profileGrade) {
        mutableStateOf(profileGrade?.takeIf { it in available } ?: available.first())
    }
    val grade = selectedGrade.takeIf { it in available } ?: available.first()
    val groups = grades.getValue(grade.wire).groupBy { it.group.substringAfterLast('/') }
    val sectionKeys = remember(groups.keys, builtinCustomSections) {
        val defaultKeys = NoteSection.entries.map { it.key }
        val builtInSet = defaultKeys.toSet()
        val ordered = mutableListOf<String>()
        defaultKeys.filterTo(ordered) { it in groups }
        builtinCustomSections.map { it.key }.filterTo(ordered) { it in groups && it !in builtInSet && it !in ordered }
        groups.keys.filter { it !in ordered }.sorted().forEach(ordered::add)
        ordered.toList()
    }
    if (sectionKeys.isEmpty()) return
    var sectionKey by rememberSaveable(book, grade) { mutableStateOf(sectionKeys.first()) }
    var search by rememberSaveable(book, grade, sectionKey) { mutableStateOf("") }
    val pages = rememberSaveableStateHolder()
    val focus = LocalFocusManager.current
    val activeKey = sectionKey.takeIf { it in sectionKeys } ?: sectionKeys.first()
    val builtinSectionMap = NoteSection.entries.associate { it.key to stringResource(it.label) }
    val customSectionMap = builtinCustomSections.associate { it.key to it.localizedLabel() }
    val labelForSection: (String) -> String = { key ->
        builtinSectionMap[key] ?: customSectionMap[key] ?: humanizeSectionKey(key)
    }
    val query = search.trim()
    if (topicId != null) {
        NoteDetailScreen(topicId, merged, modifier, book = book, query = query)
        return
    }
    val topics = groups.getValue(activeKey)
    pages.SaveableStateProvider(book.name) {
        ScreenColumn(modifier, study = true) {
            BookHeading(book, stringResource(book.title))
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Chips(available, { it == grade }, { stringResource(it.label) }, enabled = true, tone = book.tone) {
                    focus.clearFocus()
                    selectedGrade = it
                }
                if (sectionKeys.size > 1) {
                    Chips(sectionKeys, { it == activeKey }, { labelForSection(it) }, enabled = true, tone = StudyTone.Slate) {
                        focus.clearFocus()
                        sectionKey = it
                    }
                } else {
                    Text(labelForSection(activeKey), style = MaterialTheme.typography.titleMedium)
                }
            }
            OutlinedTextField(value = search, onValueChange = { search = it.take(100) },
                modifier = Modifier.fillMaxWidth(), singleLine = true, colors = studyFieldColors(),
                label = { Text(stringResource(R.string.notes_search)) },
                trailingIcon = if (search.isEmpty()) null else ({
                    TextButton(onClick = { search = "" }) { Text(stringResource(R.string.grammar_clear_search)) }
                }))
            val results = topics.filter { it.matchesNote(query) }
            if (results.isEmpty()) Text(stringResource(R.string.notes_no_results))
            results.forEach { topic ->
                val preview = if (query.isNotEmpty()) {
                    topic.items.firstOrNull { it.q.contains(query, true) }?.q
                        ?: topic.noteBlocks.firstOrNull {
                            parseInlineImageIndex(it.text, topic.pictures.size) == null && it.text.contains(query, true)
                        }?.text
                } else if (topic.group.endsWith("/definitions")) {
                    topic.items.take(2).joinToString("  ·  ") { it.q }
                } else null
                Surface(onClick = { focus.clearFocus(); openTopic(topic.id) },
                    modifier = Modifier.fillMaxWidth().semantics { role = Role.Button },
                    color = MaterialTheme.colorScheme.surface, border = panelEdge(), shape = MaterialTheme.shapes.large) {
                    Row(Modifier.padding(horizontal = 16.dp, vertical = 14.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                            Text(topic.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            if (!preview.isNullOrBlank() && !hasFormula(preview)) {
                                Text(preview, style = MaterialTheme.typography.bodyMedium, maxLines = 2,
                                    overflow = TextOverflow.Ellipsis, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            Text(if (topic.items.isEmpty() && activeKey != NoteSection.Dialogues.key) stringResource(R.string.grammar_tab_note)
                                else if (topic.items.isEmpty()) pluralStringResource(R.plurals.notes_turns, topic.noteBlocks.size, topic.noteBlocks.size)
                                else pluralStringResource(R.plurals.mm_card_count, topic.items.size, topic.items.size),
                                color = book.tone.colors().ink, style = MaterialTheme.typography.labelLarge)
                        }
                        NavigationChevron()
                    }
                }
            }
        }
    }
}
