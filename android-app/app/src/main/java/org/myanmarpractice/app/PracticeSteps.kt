package org.myanmarpractice.app

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource

internal fun Subject.chapterLabel() = name.removePrefix("Past Questions — ")

// Past questions deliberately have no chapterNumber for access checks.
private val numberedChapter = Regex("""^(?:Chapter|Unit)\s+(\d+)\b""", RegexOption.IGNORE_CASE)

internal fun List<Subject>.inChapterOrder() = sortedBy { topic ->
    topic.chapterNumber ?: numberedChapter.find(topic.chapterLabel())?.groupValues?.get(1)?.toIntOrNull()
        ?: Int.MAX_VALUE
}

private val quizLabels = linkedMapOf(
    "SINGLE_CHOICE" to R.string.practice_single,
    "TRUE_FALSE" to R.string.practice_tf,
    "MULTIPLE_CHOICE" to R.string.practice_multiple,
)

@Composable
internal fun PracticeSteps(state: PracticeState, vm: PracticeViewModel) =
    PracticeSteps(state, vm::upgradeChapter, vm::toggleTopic, vm::selectQuizType, vm::selectSection)

@Composable
internal fun PracticeSteps(
    state: PracticeState,
    upgrade: (String) -> Unit,
    chooseChapter: (String) -> Unit,
    chooseType: (String) -> Unit,
    chooseSection: (String?) -> Unit,
) {
    val setup = state.setup
    if (setup.past) Section(stringResource(R.string.past_title))
    val chapter = state.topics.firstOrNull { it.id in setup.topicIds }
    if (chapter == null) {
        TopicSelection(state, upgrade, single = true, toggleTopic = chooseChapter)
        return
    }
    val options = chapter.practiceOptions.orEmpty().associateBy { it.type }
    Text(listOfNotNull(setup.subject?.name, chapter.chapterLabel()).joinToString("  /  "),
        color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.titleSmall)
    val type = setup.quizType
    if (type == null) {
        Title(stringResource(R.string.practice_type))
        quizLabels.forEach { (value, label) ->
            if (value in options) Action(stringResource(label), !state.busy) { chooseType(value) }
        }
        Action(stringResource(R.string.practice_blank_later), enabled = false) {}
        if (options.isEmpty()) Text(stringResource(R.string.no_matching_questions))
    } else {
        Section(stringResource(quizLabels.getValue(type)))
        Title(stringResource(R.string.practice_scope))
        Action(stringResource(R.string.practice_whole), !state.busy, primary = true) { chooseSection(null) }
        val sections = options[type]?.subsections.orEmpty()
        if (sections.isNotEmpty()) {
            Section(stringResource(R.string.practice_sections))
            sections.forEach { section ->
                Action(section, !state.busy) { chooseSection(section) }
            }
        }
    }
}

@Composable
internal fun PracticeSummary(state: PracticeState) {
    val setup = state.setup
    val label = quizLabels[setup.quizType] ?: return
    StudyPanel {
        if (setup.past) Section(stringResource(R.string.past_title))
        state.topics.firstOrNull { it.id in setup.topicIds }?.let { Section(it.chapterLabel()) }
        Text(stringResource(label) + "  ·  " + (setup.subsection ?: stringResource(R.string.practice_whole)))
    }
}
