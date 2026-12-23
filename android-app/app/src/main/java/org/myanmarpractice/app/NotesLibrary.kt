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

@Composable
internal fun NotesMenu(openGrammar: () -> Unit, openMyanmar: () -> Unit, openSubject: (NoteSubject) -> Unit = {}) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), itemVerticalAlignment = Alignment.CenterVertically) {
            Title(stringResource(R.string.notes_title))
            StudyTag(stringResource(R.string.notes_offline_free_tag), StudyTone.Brand)
        }
        Text(stringResource(R.string.notes_subtitle), style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = if (maxWidth >= 620.dp) 2 else 1
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            NoteBook.entries.chunked(columns).forEach { books ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    books.forEach { book ->
                        Surface(
                            onClick = {
                                when (book) {
                                    NoteBook.Grammar -> openGrammar()
                                    NoteBook.Myanmar -> openMyanmar()
                                    else -> openSubject(requireNotNull(book.subject))
                                }
                            },
                            modifier = Modifier.weight(1f).semantics { role = Role.Button },
                            color = MaterialTheme.colorScheme.surface, border = panelEdge(), shape = MaterialTheme.shapes.large,
                        ) {
                            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                BookArt(book)
                                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text(stringResource(book.title), Modifier.fillMaxWidth(), style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.SemiBold)
                                    Text(stringResource(book.subtitle), style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                NavigationChevron()
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun BookArt(book: NoteBook) {
    Image(painterResource(book.art), null, Modifier.size(52.dp)
        .background(book.tone.colors().fill, MaterialTheme.shapes.medium).padding(5.dp))
}

@Composable
internal fun BookHeading(book: NoteBook, title: String, context: String? = null) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        BookArt(book)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            if (context != null) Text(context, style = MaterialTheme.typography.labelLarge, color = book.tone.colors().ink)
            Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.SemiBold)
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
    title.contains(query, true) || pictures.any { it.caption.contains(query, true) } || items.any { it.q.contains(query, true) } || noteBlocks.any { it.text.contains(query, true) }

@Composable
internal fun GradedNotes(book: NoteBook, catalog: GrammarCatalog, profileGrade: SchoolGrade?,
    topicId: String?, openTopic: (String) -> Unit, modifier: Modifier) {
    val updates = LocalStudyNotes.current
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
    val sections = NoteSection.entries.filter { it.key in groups }
    if (sections.isEmpty()) return
    var section by rememberSaveable(book, grade) { mutableStateOf(sections.first()) }
    var search by rememberSaveable(book, grade, section) { mutableStateOf("") }
    val pages = rememberSaveableStateHolder()
    val focus = LocalFocusManager.current
    val active = section.takeIf { it in sections } ?: sections.first()
    val query = search.trim()
    if (topicId != null) {
        NoteDetailScreen(topicId, merged, modifier, book = book, query = query)
        return
    }
    val topics = groups.getValue(active.key)
    pages.SaveableStateProvider(book.name) {
        ScreenColumn(modifier, study = true) {
            BookHeading(book, stringResource(book.title))
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Chips(available, { it == grade }, { stringResource(it.label) }, enabled = true, tone = book.tone) {
                    focus.clearFocus()
                    selectedGrade = it
                }
                if (sections.size > 1) {
                    Chips(sections, { it == active }, { stringResource(it.label) }, enabled = true, tone = StudyTone.Slate) {
                        focus.clearFocus()
                        section = it
                    }
                } else {
                    Text(stringResource(active.label), style = MaterialTheme.typography.titleMedium)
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
                        ?: topic.noteBlocks.firstOrNull { it.text.contains(query, true) }?.text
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
                            Text(if (topic.items.isEmpty() && active != NoteSection.Dialogues) stringResource(R.string.grammar_tab_note)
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
