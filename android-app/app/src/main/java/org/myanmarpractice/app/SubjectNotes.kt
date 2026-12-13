package org.myanmarpractice.app

import android.content.Context
import androidx.annotation.StringRes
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

enum class NoteSubject(
    val key: String,
    @get:StringRes val label: Int,
    @get:StringRes val subtitle: Int,
) {
    Physics("phy", R.string.subject_notes_physics, R.string.subject_notes_physics_subtitle),
    Chemistry("chem", R.string.subject_notes_chemistry, R.string.subject_notes_chemistry_subtitle),
    Economics("eco", R.string.subject_notes_economics, R.string.subject_notes_economics_subtitle),
    English("en", R.string.subject_notes_english, R.string.subject_notes_english_subtitle),
}

private enum class SubjectNoteSection(val key: String, @get:StringRes val label: Int) {
    Definitions("definitions", R.string.subject_notes_definitions),
    Formulas("formulas", R.string.subject_notes_formulas),
    Dialogues("dialogues", R.string.subject_notes_dialogues),
    Qa("qa", R.string.subject_notes_qa),
}

internal object SubjectNotesStore {
    @Volatile
    private var cached: GrammarCatalog? = null

    suspend fun load(context: Context): GrammarCatalog {
        cached?.let { return it }
        val loaded = withContext(Dispatchers.IO) {
            context.assets.open("subject_notes.json").bufferedReader(Charsets.UTF_8).use(::parseGrammarCatalog)
        }
        cached = loaded
        return loaded
    }
}

@Composable
internal fun SubjectNotesScreen(
    subject: NoteSubject,
    profileGrade: SchoolGrade?,
    topicId: String?,
    openTopic: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current.applicationContext
    val catalog by produceState<GrammarCatalog?>(null, context) {
        value = SubjectNotesStore.load(context)
    }
    val notes = catalog
    if (notes == null) {
        ScreenColumn(modifier) { Text(stringResource(R.string.subject_notes_loading)) }
        return
    }
    if (topicId != null) {
        NoteDetailScreen(topicId, notes, modifier, R.string.mm_card_count)
        return
    }
    val subjectTopics = notes.topics.filter { it.group.contains("/${subject.key}/") }
    val availableGrades = SchoolGrade.entries.filter { g ->
        subjectTopics.any { it.group.startsWith("${g.wire}/${subject.key}/") }
    }
    if (availableGrades.isEmpty()) return

    val pages = rememberSaveableStateHolder()
    var grade by rememberSaveable(subject, profileGrade) {
        mutableStateOf(profileGrade?.takeIf { it in availableGrades } ?: availableGrades.first())
    }
    val effectiveGrade = grade.takeIf { it in availableGrades } ?: availableGrades.first()
    val groups = subjectTopics.filter { it.group.startsWith("${effectiveGrade.wire}/${subject.key}/") }
        .groupBy { it.group.substringAfterLast('/') }
    val sections = SubjectNoteSection.entries.filter { it.key in groups }
    if (sections.isEmpty()) return

    var section by rememberSaveable(subject, effectiveGrade) { mutableStateOf(sections.first()) }
    val active = section.takeIf { it in sections } ?: sections.first()

    pages.SaveableStateProvider("chapters-${subject.key}") {
        ScreenColumn(modifier, study = true) {
            Title(stringResource(subject.label))
            Chips(availableGrades, { it == effectiveGrade }, { stringResource(it.label) }, enabled = true) {
                grade = it
            }
            if (sections.size > 1) {
                Chips(sections, { it == active }, { stringResource(it.label) }, enabled = true,
                    tone = StudyTone.Slate) { section = it }
            }
            val topics = groups.getValue(active.key)
            Section(stringResource(active.label))
            Text(
                stringResource(
                    if (active == SubjectNoteSection.Dialogues) R.string.subject_notes_hint_dialogues
                    else R.string.subject_notes_hint_cards,
                ),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            topics.forEachIndexed { index, topic ->
                NoteTopicCard(index + 1, topic, R.string.mm_card_count) { openTopic(topic.id) }
            }
        }
    }
}
