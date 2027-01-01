package org.myanmarpractice.app

import androidx.annotation.StringRes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable

internal fun Subject.chapterLabel() = name.removePrefix("Past Questions — ")

// Past questions deliberately have no chapterNumber for access checks.
private val numberedChapter = Regex("""^(?:Chapter|Unit)\s+(\d+)\b""", RegexOption.IGNORE_CASE)

internal fun List<Subject>.inChapterOrder() = sortedBy { topic ->
    topic.chapterNumber ?: numberedChapter.find(topic.chapterLabel())?.groupValues?.get(1)?.toIntOrNull()
        ?: Int.MAX_VALUE
}

internal fun Subject?.isEnglishSubject(): Boolean {
    if (this == null) return false
    return curriculumSubject.equals("ENGLISH", ignoreCase = true) || name.contains("english", ignoreCase = true)
}

@StringRes
internal fun quizTypeLabel(type: String, subject: Subject?): Int = when (type) {
    "SINGLE_CHOICE" -> R.string.practice_single
    "FILL_BLANK" -> if (subject.isEnglishSubject()) R.string.practice_initial_letter else R.string.practice_blank
    "TRUE_FALSE" -> R.string.practice_tf
    "MULTIPLE_CHOICE" -> R.string.practice_multiple
    else -> R.string.practice_single
}

private val quizTypeOrder = listOf("SINGLE_CHOICE", "FILL_BLANK", "TRUE_FALSE", "MULTIPLE_CHOICE")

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
        quizTypeOrder.forEach { value ->
            if (value in options) Action(stringResource(quizTypeLabel(value, setup.subject)), !state.busy) { chooseType(value) }
        }
        if (options.isEmpty()) Text(stringResource(R.string.no_matching_questions))
    } else {
        Section(stringResource(quizTypeLabel(type, setup.subject)))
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
    val type = setup.quizType?.takeIf { it in quizTypeOrder } ?: return
    StudyPanel {
        if (setup.past) Section(stringResource(R.string.past_title))
        state.topics.firstOrNull { it.id in setup.topicIds }?.let { Section(it.chapterLabel()) }
        Text(stringResource(quizTypeLabel(type, setup.subject)) + "  ·  " + (setup.subsection ?: stringResource(R.string.practice_whole)))
    }
}
