package org.myanmarpractice.app

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private enum class MyanmarSection(val key: String, val label: Int) {
    Poetry("poetry", R.string.mm_poetry),
    Prose("prose", R.string.mm_prose),
    Play("play", R.string.mm_play),
    Figures("figures", R.string.mm_figures),
}

@Composable
internal fun MyanmarNotesScreen(
    profileGrade: SchoolGrade?,
    topicId: String?,
    openTopic: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current.applicationContext
    // The packaged catalog is independent of the English Grammar service and cache.
    val catalog by produceState<GrammarCatalog?>(null, context) {
        value = withContext(Dispatchers.IO) {
            context.assets.open("myanmar_notes.json").bufferedReader().use(::parseGrammarCatalog)
        }
    }
    val notes = catalog
    if (notes == null) {
        ScreenColumn(modifier) { Text(stringResource(R.string.mm_loading)) }
        return
    }
    val pages = rememberSaveableStateHolder()
    var grade by rememberSaveable(profileGrade) { mutableStateOf(profileGrade ?: SchoolGrade.G10) }
    var section by rememberSaveable(grade) { mutableStateOf(MyanmarSection.Poetry) }
    val groups = notes.topics.filter { it.group.startsWith(grade.wire + "/") }
        .groupBy { it.group.substringAfter('/') }
    val sections = MyanmarSection.entries.filter { it.key in groups }
    val active = section.takeIf { it in sections } ?: sections.first()
    if (topicId != null) {
        NoteDetailScreen(topicId, notes, modifier, R.string.mm_card_count)
        return
    }
    pages.SaveableStateProvider("lessons") {
        ScreenColumn(modifier, study = true) {
            Title(stringResource(R.string.mm_notes_title))
            Chips(SchoolGrade.entries, { it == grade }, { stringResource(it.label) }, enabled = true) { grade = it }
            Chips(sections, { it == active }, { stringResource(it.label) }, enabled = true,
                tone = StudyTone.Slate) { section = it }
            val topics = groups.getValue(active.key)
            Section(stringResource(if (active == MyanmarSection.Figures) R.string.mm_figures else R.string.mm_glossary))
            Text(stringResource(R.string.mm_hint), style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
            topics.forEachIndexed { index, topic ->
                NoteTopicCard(index + 1, topic, R.string.mm_card_count) { openTopic(topic.id) }
            }
        }
    }
}
