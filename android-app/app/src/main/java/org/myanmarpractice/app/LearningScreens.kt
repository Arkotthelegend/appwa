@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import androidx.compose.ui.res.stringResource
import android.os.SystemClock
import androidx.annotation.StringRes
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToInt

private val yangon = DateTimeFormatter.ofPattern("dd MMM yyyy, HH:mm")
    .withZone(ZoneId.of("Asia/Yangon"))
@Composable
internal fun displayDate(date: String) = yangon.withLocale(LocalConfiguration.current.locales[0]).format(Instant.parse(date))
internal fun percent(accuracy: Double) = "${(accuracy * 100).roundToInt()}%"
internal fun clock(seconds: Long) = String.format(Locale.ROOT, "%02d:%02d", seconds / 60, seconds % 60)
@Composable
internal fun Mode.label() = if (this == Mode.EXAM) stringResource(R.string.timed_exam) else stringResource(R.string.regular_practice)
@Composable
internal fun SessionStatus.label() = when (this) {
    SessionStatus.ACTIVE -> stringResource(R.string.session_available)
    SessionStatus.COMPLETED -> stringResource(R.string.session_complete)
    SessionStatus.EXPIRED -> stringResource(R.string.session_expired)
}

@Composable
internal fun Section(text: String) {
    Text(text, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
}

@Composable
internal fun Action(text: String, enabled: Boolean, primary: Boolean = false, click: () -> Unit) {
    val myanmar = usesMyanmarLayout()
    val modifier = Modifier.fillMaxWidth().heightIn(min = if (myanmar || primary) 54.dp else 48.dp)
    val padding = PaddingValues(horizontal = 16.dp, vertical = if (myanmar) 10.dp else 8.dp)
    val shape = RoundedCornerShape(24.dp)
    if (primary) {
        Button(
            onClick = click,
            enabled = enabled,
            modifier = modifier,
            shape = shape,
            colors = ButtonDefaults.buttonColors(
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
            ),
            contentPadding = padding,
        ) {
            Text(text)
        }
    } else {
        SecondaryButton(
            onClick = click,
            enabled = enabled,
            modifier = modifier,
            contentPadding = padding,
            shape = shape,
        ) {
            Text(text)
        }
    }
}

@Composable
internal fun LearningHome(state: PracticeState, vm: PracticeViewModel, tab: HomeTab) {
    when (tab) {
        HomeTab.Today -> TodayScreen(state, vm)
        HomeTab.Study -> {
            Title(stringResource(R.string.study_tools))
            val colors = MaterialTheme.colorScheme
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = colors.tertiaryContainer,
                contentColor = colors.onTertiaryContainer,
                shape = MaterialTheme.shapes.large,
                border = BorderStroke(1.dp, colors.tertiary.copy(alpha = .35f)),
            ) {
                HomeLinkRow(
                    HomeLink(R.string.review_wrong_answers, PracticeIcon.Review) { vm.collection(review = true) },
                    enabled = !state.busy,
                    iconColor = colors.onTertiaryContainer,
                )
            }
            HomeLinks(!state.busy, listOf(
                HomeLink(R.string.practice_progress, PracticeIcon.Progress, vm::progress),
                HomeLink(R.string.bookmarked_questions, PracticeIcon.Bookmark) { vm.collection(review = false) },
                HomeLink(R.string.offline_library, PracticeIcon.Download, vm::offlineLibrary),
                HomeLink(R.string.ranked_competitions, PracticeIcon.Trophy, vm::competitionHub),
            ))
        }
        HomeTab.Account -> {
            LearnerProfile(state.account?.displayName, state.summary)
            state.summary?.let { ProfileDailyProgress(it) }
            val colors = MaterialTheme.colorScheme
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = colors.secondaryContainer,
                contentColor = colors.onSecondaryContainer,
                shape = MaterialTheme.shapes.large,
            ) {
                HomeLinkRow(
                    HomeLink(R.string.leaderboard, PracticeIcon.Trophy) { vm.competitionBoard(fromAccount = true) },
                    enabled = !state.busy,
                    iconColor = colors.onSecondaryContainer,
                )
            }
            HomeLinks(!state.busy, listOf(
                HomeLink(R.string.account_access, PracticeIcon.Person, vm::accountAccess),
                HomeLink(R.string.my_reports, PracticeIcon.Notebook) { vm.reports() },
                HomeLink(R.string.help, PracticeIcon.Help, vm::support),
            ))
            TextButton(enabled = !state.busy, onClick = vm::signOut) { Text(stringResource(R.string.sign_out)) }
        }
    }
}

@Composable
private fun TodayScreen(state: PracticeState, vm: PracticeViewModel) {
    Title(state.account?.displayName?.let { stringResource(R.string.welcome_name, it) } ?: stringResource(R.string.welcome))
    if (state.error != null && !state.canRetry) Action(stringResource(R.string.reload_home), !state.busy, click = vm::home)
    if (state.offline) Text(stringResource(R.string.home_offline_message))
    val start = TodayAction(stringResource(R.string.start_regular_practice)) { vm.subjects(Mode.PRACTICE) }
    val exam = state.activeExam?.let {
        val label = if (it.result == null) R.string.resume_exam else R.string.latest_exam_result
        TodayAction(stringResource(label)) { vm.resume(Mode.EXAM) }
    }
    val practice = state.activePractice?.let {
        TodayAction(stringResource(R.string.resume_practice_subject, it.subject.name)) { vm.resume(Mode.PRACTICE) }
    }
    val offline = if (state.local.active) {
        TodayAction(stringResource(R.string.resume_offline_practice), open = vm::resumeOffline)
    } else null
    val timed = TodayAction(stringResource(R.string.timed_exam), enabled = !state.offline) { vm.subjects(Mode.EXAM) }
    val primary = when {
        state.offline && offline != null -> offline
        exam != null && state.activeExam?.result == null -> exam
        else -> practice ?: start
    }
    GlassPanel(prominent = true) {
        state.summary?.let { DailyPractice(it) }
        Action(primary.label, !state.busy && primary.enabled, primary = true, click = primary.open)
    }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        listOfNotNull(exam, practice, offline, start, timed).forEach { action ->
            if (action !== primary) Action(action.label, !state.busy && action.enabled, click = action.open)
        }
    }
    RecentPractice(state.history, enabled = !state.busy, showEmpty = !state.busy && state.error == null,
        openRecord = vm::openRecord, openHistory = { vm.history() })
}

private data class TodayAction(val label: String, val enabled: Boolean = true, val open: () -> Unit)

@Composable
private fun DailyPractice(summary: LearningSummary) {
    val fraction by animateFloatAsState(
        summary.dailyProgress,
        animationSpec = tween(380),
        label = "Daily practice progress",
    )
    val colors = MaterialTheme.colorScheme
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Text(stringResource(R.string.todays_practice), style = MaterialTheme.typography.titleMedium)
            val progressLabel = stringResource(R.string.daily_question_count, summary.todayAnswered, summary.dailyGoal)
            Text("${summary.todayAnswered} / ${summary.dailyGoal}", Modifier.semantics { contentDescription = progressLabel },
                style = MaterialTheme.typography.headlineSmall, color = colors.primary)
            if (summary.studyStreak > 0) {
                Text(stringResource(R.string.study_streak_days, summary.studyStreak),
                    style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceVariant)
            }
        }
        Canvas(Modifier.size(64.dp)) {
            val stroke = 5.dp.toPx()
            val inset = stroke / 2
            val bounds = Size(size.width - stroke, size.height - stroke)
            drawCircle(Brush.radialGradient(listOf(colors.surface, colors.primaryContainer.copy(alpha = .25f))))
            drawCircle(colors.outlineVariant, radius = size.minDimension / 2 - inset, style = Stroke(stroke))
            if (fraction > 0f) {
                drawArc(Brush.sweepGradient(listOf(colors.secondary, colors.primary, colors.secondary)),
                    -90f, 360f * fraction, useCenter = false, topLeft = Offset(inset, inset), size = bounds,
                    style = Stroke(stroke, cap = StrokeCap.Round))
            }
            drawCircle(colors.secondary.copy(alpha = .58f), radius = size.minDimension * .34f,
                style = Stroke(1.dp.toPx()))
        }
    }
}

private data class HomeLink(@get:StringRes val label: Int, val icon: PracticeIcon, val open: () -> Unit)

@Composable
private fun HomeLinks(enabled: Boolean, links: List<HomeLink>) {
    DividedList {
        links.forEachIndexed { index, link ->
            if (index > 0) HorizontalDivider(Modifier.padding(horizontal = 14.dp))
            HomeLinkRow(link, enabled)
        }
    }
}

@Composable
private fun HomeLinkRow(link: HomeLink, enabled: Boolean, iconColor: Color = MaterialTheme.colorScheme.primary) {
    Row(Modifier.fillMaxWidth().heightIn(min = 52.dp).clickable(enabled = enabled, role = Role.Button, onClick = link.open)
        .padding(horizontal = 16.dp, vertical = 11.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        CompositionLocalProvider(LocalContentColor provides iconColor) { PracticeSymbol(link.icon) }
        Text(stringResource(link.label), Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        NavigationChevron()
    }
}

@Composable
internal fun SubjectSelection(state: PracticeState, vm: PracticeViewModel) {
    Title(stringResource(R.string.choose_subject))
    Text(state.setup.mode.label())
    if (state.subjects.isEmpty() && !state.busy && state.error == null) Text(stringResource(R.string.no_published_questions))
    state.subjects.forEach { subject -> Action(subject.name, !state.busy) { vm.topics(subject) } }
    state.premiumSubjects.filter { it.lockedCount > 0 }.forEach { subject ->
        ReadingPanel {
            Text(stringResource(R.string.locked_subject_questions, subject.name, subject.lockedCount))
            TextButton(enabled = !state.busy, onClick = vm::accountAccess) { Text(stringResource(R.string.account_access)) }
        }
    }
}

@Composable
internal fun TopicSelection(state: PracticeState, vm: PracticeViewModel) {
    Title(stringResource(R.string.choose_topics))
    Text(state.setup.subject?.name.orEmpty())
    Text(stringResource(R.string.choose_topics_instruction))
    if (state.topics.isEmpty() && !state.busy && state.error == null) Text(stringResource(R.string.no_topics))
    state.topics.forEach { topic ->
        val selected = topic.id in state.setup.topicIds
        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp)
            .toggleable(selected, enabled = !state.busy, role = Role.Checkbox) { vm.toggleTopic(topic.id) },
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Checkbox(selected, onCheckedChange = null, enabled = !state.busy)
            Text(topic.name)
        }
    }
    Action(stringResource(R.string.next), !state.busy && state.topics.isNotEmpty(), primary = true, click = vm::configure)
}

@Composable
internal fun SessionSetup(state: PracticeState, vm: PracticeViewModel) {
    val setup = state.setup
    Title(if (setup.mode == Mode.EXAM) stringResource(R.string.set_up_exam) else stringResource(R.string.set_up_practice))
    Text(setup.subject?.name.orEmpty())
    Chips(Mode.entries, { it == setup.mode }, { it.label() }, !state.busy, vm::changeMode)
    Section(stringResource(R.string.difficulty))
    Text(stringResource(R.string.difficulty_instruction))
    Chips(Difficulty.entries, { it in setup.difficulties }, { stringResource(it.label) }, !state.busy, vm::toggleDifficulty)
    NumberWheelPicker(stringResource(R.string.question_count), PracticeQuestionCounts, setup.count,
        modifier = Modifier.testTag("question-count-picker"), enabled = !state.busy) { vm.changeLimits(count = it) }
    if (setup.mode == Mode.EXAM) {
        NumberWheelPicker(stringResource(R.string.exam_minutes), PracticeExamMinutes, setup.minutes,
            modifier = Modifier.testTag("exam-duration-picker"), enabled = !state.busy) { vm.changeLimits(minutes = it) }
        Text(stringResource(R.string.exam_deadline_instruction))
    }
    setup.available?.let {
        ReadingPanel {
            Text(if (it == 0) stringResource(R.string.no_matching_questions) else stringResource(R.string.available_questions, it))
            if (it in 1 until setup.count) Text(stringResource(R.string.start_available_questions, it))
        }
    }
    Action(if (setup.mode == Mode.EXAM) stringResource(R.string.start_exam) else stringResource(R.string.start_practice_session),
        !state.busy && (setup.available ?: 0) > 0, primary = true, click = vm::start)
}

@Composable
internal fun <T> Chips(values: List<T>, selected: (T) -> Boolean, label: @Composable (T) -> String, enabled: Boolean, choose: (T) -> Unit) {
    val colors = MaterialTheme.colorScheme
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        values.forEach { value ->
            val isSelected = selected(value)
            val fill by animateColorAsState(if (isSelected) colors.primaryContainer else colors.surface, tween(150), label = "Chip fill")
            val border by animateColorAsState(if (isSelected) colors.primary else colors.outlineVariant, tween(150), label = "Chip border")
            FilterChip(
                selected = isSelected,
                onClick = { choose(value) },
                enabled = enabled,
                shape = RoundedCornerShape(20.dp),
                colors = FilterChipDefaults.filterChipColors(
                    containerColor = fill,
                    labelColor = colors.onSurface,
                    selectedContainerColor = fill,
                    selectedLabelColor = colors.onSurface,
                ),
                border = FilterChipDefaults.filterChipBorder(
                    enabled = enabled,
                    selected = isSelected,
                    borderColor = border,
                    selectedBorderColor = border,
                ),
                label = { Text(label(value)) },
            )
        }
    }
}

@Composable
internal fun LearningQuestion(run: LearningRun, state: PracticeState, vm: PracticeViewModel) {
    val session = run.session
    val item = run.item
    val exam = session.mode == Mode.EXAM
    val ranked = session.competitionEventId != null
    if (ranked) Text(stringResource(R.string.ranked_online), color = MaterialTheme.colorScheme.primary)
    var palette by rememberSaveable { mutableStateOf(false) }
    var confirmation by rememberSaveable { mutableStateOf(false) }
    val countdown = state.countdown
    if (state.offlineRun) Text(stringResource(R.string.offline_answers_saved),
        color = MaterialTheme.colorScheme.primary)
    val seconds by produceState(countdown?.secondsAt(SystemClock.elapsedRealtime()), countdown) {
        while (countdown != null) {
            value = countdown.secondsAt(SystemClock.elapsedRealtime())
            delay(200)
        }
    }
    LaunchedEffect(seconds == 0L, state.busy) {
        if (exam && seconds == 0L && !state.busy) vm.timeExpired()
    }
    val enabled = !state.busy && (!exam || seconds != 0L)
    if (exam) {
        val time = seconds
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Text(stringResource(R.string.question_position, run.index + 1, session.items.size), Modifier.weight(1f))
            val timerDescription = stringResource(R.string.time_remaining) + (time?.let(::clock) ?: "")
            Text(time?.let(::clock) ?: "…", Modifier.semantics { contentDescription = timerDescription },
                color = if (time != null && time <= 60) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                style = MaterialTheme.typography.titleLarge)
        }
        if (seconds == 0L) Text(stringResource(R.string.exam_opening_result))
        if (seconds == 0L && !state.busy) Action(stringResource(R.string.reload_result), true, click = vm::refreshExpired)
        SecondaryButton(onClick = { palette = true }, enabled = enabled) { Text(stringResource(R.string.question_list)) }
    } else {
        Text(stringResource(R.string.question_position, run.index + 1, session.items.size), color = MaterialTheme.colorScheme.primary)
        LinearProgressIndicator(progress = { (run.index + 1).toFloat() / session.items.size }, modifier = Modifier.fillMaxWidth())
    }
    GlassPanel(prominent = true) {
        Text(item.revision.prompt, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
        item.revision.image?.let { diagram -> QuestionDiagram(diagram) { vm.image(session.id, item.id, diagram.id) } }
    }
    if (item.multiple) Text(stringResource(R.string.select_all_answers))
    val selected = if (exam || item.feedback != null) item.selectedIds.toSet() else run.draft
    AnswerChoices(item, selected, enabled && item.feedback == null, vm::select)
    if (exam) {
        SwitchRow(stringResource(R.string.mark_for_review), item.marked, enabled, highlight = true) { vm.mark() }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SecondaryButton(enabled = enabled && run.index > 0, onClick = { vm.jump(run.index - 1) }) { Text(stringResource(R.string.previous_question)) }
            SecondaryButton(enabled = enabled && !run.isLast, onClick = vm::advance) { Text(stringResource(R.string.next_question)) }
        }
        Action(if (ranked) stringResource(R.string.submit_competition) else stringResource(R.string.submit_exam), enabled, primary = true) { confirmation = true }
    } else {
        item.feedback?.let {
            FeedbackPanel(session.id, item, vm)
            Action(if (run.isLast) stringResource(R.string.view_result) else stringResource(R.string.next_question), enabled, primary = true, click = vm::advance)
        } ?: Action(stringResource(R.string.save_answer), enabled && selected.isNotEmpty(), primary = true, click = vm::answer)
        if (!run.isLast || item.feedback == null) {
            TextButton(onClick = { confirmation = true }, enabled = enabled) { Text(stringResource(R.string.end_practice)) }
        }
    }
    if (!ranked) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        TextButton(onClick = vm::bookmark, enabled = enabled) { Text(if (item.bookmarked) stringResource(R.string.remove_bookmark) else stringResource(R.string.bookmark_question)) }
        if (!state.offlineRun) TextButton(onClick = { vm.reportDialog(true) }, enabled = enabled) { Text(stringResource(R.string.report_question)) }
    }
    state.reportNotice?.let { Text(stringResource(it), Modifier.semantics { liveRegion = LiveRegionMode.Polite }) }
    if (palette) {
        AlertDialog(
            onDismissRequest = { palette = false },
            title = { Text(stringResource(R.string.question_list)) },
            text = {
                Column(Modifier.heightIn(max = 400.dp).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    PaletteGrid(session.items, run.index, enabled) { index ->
                        palette = false
                        vm.jump(index)
                    }
                    Text(stringResource(R.string.question_legend))
                    Text(stringResource(R.string.review_legend))
                }
            },
            confirmButton = { TextButton(onClick = { palette = false }) { Text(stringResource(R.string.close)) } },
        )
    }
    if (confirmation) {
        val answered = session.items.count { it.selectedIds.isNotEmpty() }
        val marked = session.items.count { it.marked }
        AlertDialog(
            onDismissRequest = { confirmation = false },
            title = { Text(when {
                ranked -> stringResource(R.string.confirm_submit_competition)
                exam -> stringResource(R.string.confirm_submit_exam)
                else -> stringResource(R.string.confirm_end_practice)
            }) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(stringResource(R.string.answered_count, answered))
                    Text(stringResource(R.string.unanswered_count, session.items.size - answered))
                    if (exam) Text(stringResource(R.string.marked_count, marked))
                    if (ranked) Text(stringResource(R.string.competition_submission_notice))
                }
            },
            confirmButton = { TextButton(enabled = enabled, onClick = { confirmation = false; vm.finish() }) { Text(stringResource(R.string.confirm)) } },
            dismissButton = { TextButton(onClick = { confirmation = false }) { Text(stringResource(R.string.continue_answering)) } },
        )
    }
}

@Composable
internal fun AnswerChoices(item: LearningItem, selected: Set<String>, enabled: Boolean, onSelect: (String) -> Unit) {
    val colors = MaterialTheme.colorScheme
    Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(11.dp)) {
        item.revision.options.forEach { option ->
            val checked = option.id in selected
            val correct = option.id in item.feedback?.correctOptionIds.orEmpty()
            val interaction = if (item.multiple) Modifier.toggleable(checked, enabled = enabled, role = Role.Checkbox) { onSelect(option.id) }
                else Modifier.selectable(checked, enabled = enabled, role = Role.RadioButton) { onSelect(option.id) }
            val fill by animateColorAsState(if (checked || correct) colors.primaryContainer else colors.surface,
                tween(150), label = "Answer fill")
            val border by animateColorAsState(if (checked) colors.primary else colors.outlineVariant,
                tween(150), label = "Answer border")
            Surface(
                shape = MaterialTheme.shapes.medium,
                border = BorderStroke(1.dp, border),
                color = fill,
                contentColor = colors.onSurface,
            ) {
                Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).testTag("choice-${option.id}").then(interaction)
                    .padding(horizontal = 12.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (item.multiple) Checkbox(checked, onCheckedChange = null, enabled = enabled)
                    else RadioButton(checked, onClick = null, enabled = enabled)
                    Column {
                        Text(option.text, style = MaterialTheme.typography.bodyLarge)
                        if (correct) Text(stringResource(R.string.correct_answer))
                        if (checked && item.feedback != null) Text(stringResource(R.string.your_selection))
                    }
                }
            }
        }
    }
}

@Composable
internal fun PaletteGrid(items: List<LearningItem>, current: Int, enabled: Boolean, jump: (Int) -> Unit) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), maxItemsInEachRow = 5) {
        items.forEachIndexed { index, item ->
            val status = item.paletteStatus
            val colors = MaterialTheme.colorScheme
            val (background, foreground) = when (status) {
                PaletteStatus.UNVISITED -> colors.surface to colors.onSurface
                PaletteStatus.UNANSWERED -> colors.surfaceVariant to colors.onSurfaceVariant
                PaletteStatus.ANSWERED -> colors.primaryContainer to colors.onPrimaryContainer
                PaletteStatus.MARKED -> colors.tertiaryContainer to colors.onTertiaryContainer
                PaletteStatus.ANSWERED_MARKED -> colors.secondaryContainer to colors.onSecondaryContainer
            }
            val symbol = when (status) {
                PaletteStatus.UNVISITED -> "○"
                PaletteStatus.UNANSWERED -> "·"
                PaletteStatus.ANSWERED -> "✓"
                PaletteStatus.MARKED -> "⚑"
                PaletteStatus.ANSWERED_MARKED -> "✓⚑"
            }
            val description = stringResource(R.string.question_accessibility, index + 1, stringResource(status.label))
            FilterChip(
                selected = index == current, enabled = enabled, onClick = { jump(index) },
                modifier = Modifier.widthIn(min = 48.dp).testTag("palette-$index")
                    .semantics { contentDescription = description },
                colors = FilterChipDefaults.filterChipColors(
                    containerColor = background, labelColor = foreground,
                    selectedContainerColor = colors.primary, selectedLabelColor = colors.onPrimary,
                ),
                label = { Text("${index + 1} $symbol") },
            )
        }
    }
}

@Composable
private fun FeedbackPanel(sessionId: String, item: LearningItem, vm: PracticeViewModel) {
    val feedback = item.feedback ?: return
    ReadingPanel(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
        Section(when (feedback.isCorrect) {
            true -> stringResource(R.string.answer_is_correct)
            false -> stringResource(R.string.answer_is_incorrect)
            null -> stringResource(R.string.answer_was_skipped)
        })
        if (feedback.explanation.isNotBlank()) Text(feedback.explanation, style = MaterialTheme.typography.bodyLarge)
        feedback.explanationImage?.let { diagram -> QuestionDiagram(diagram) { vm.image(sessionId, item.id, diagram.id) } }
    }
}

@Composable
internal fun DetailedResult(session: LearningSession, busy: Boolean, vm: PracticeViewModel, offline: Boolean = false) {
    val result = session.result ?: return
    var onlyReview by rememberSaveable(session.id) { mutableStateOf(false) }
    Title(if (session.mode == Mode.EXAM) stringResource(R.string.exam_result) else stringResource(R.string.practice_result))
    Text("${session.subject.name}  •  ${session.status.label()}")
    if (offline) Text(stringResource(R.string.result_saved_locally))
    ResultSummary(result)
    if (session.accessLocked) Text(stringResource(R.string.premium_result_notice))
    Action(stringResource(R.string.practice_more), !busy, primary = true) {
        if (offline) vm.offlineLibrary() else vm.subjects(session.mode)
    }
    FilterChip(onlyReview, onClick = { onlyReview = !onlyReview }, label = { Text(stringResource(R.string.only_wrong_questions)) })
    session.items.filter { !onlyReview || it.feedback?.isCorrect != true }.forEach { item ->
        key(item.id) {
            var expanded by rememberSaveable { mutableStateOf(false) }
            val status = when (item.feedback?.isCorrect) {
                true -> stringResource(R.string.correct_short)
                false -> stringResource(R.string.wrong_short)
                null -> stringResource(R.string.skipped_short)
            }
            SecondaryButton(onClick = { expanded = !expanded }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                Text("${item.position + 1}. ${item.revision.prompt}  ($status)")
            }
            if (expanded) {
                item.revision.image?.let { diagram -> QuestionDiagram(diagram) { vm.image(session.id, item.id, diagram.id) } }
                AnswerChoices(item, item.selectedIds.toSet(), enabled = false) {}
                FeedbackPanel(session.id, item, vm)
            }
        }
    }
    Action(stringResource(R.string.home), !busy, click = vm::home)
}

@Composable
internal fun ResultSummary(result: LearningResult) {
    val colors = MaterialTheme.colorScheme
    GlassPanel(prominent = true) {
        Text(stringResource(R.string.result_score), style = MaterialTheme.typography.titleMedium)
        Text("${result.score} / ${result.total}", style = MaterialTheme.typography.headlineMedium, color = colors.primary)
        Text(stringResource(R.string.result_accuracy_duration, percent(result.accuracy), clock(result.durationSeconds.toLong())),
            style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceVariant)
        HorizontalDivider()
        ResultMetric(R.string.correct_short, result.correct, colors.secondary)
        ResultMetric(R.string.wrong_short, result.incorrect, colors.error)
        ResultMetric(R.string.skipped_short, result.unanswered, colors.onSurfaceVariant)
    }
}

@Composable
private fun ResultMetric(@StringRes label: Int, value: Int, color: Color) {
    Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(stringResource(label), Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        Text(value.toString(), style = MaterialTheme.typography.titleMedium, color = color)
    }
}

@Composable
internal fun ProgressScreen(state: PracticeState, vm: PracticeViewModel) {
    Title(stringResource(R.string.practice_progress))
    state.summary?.let { ProgressSummary(it) }
    state.subjectStats.firstOrNull()?.let {
        Section(stringResource(R.string.best_subject))
        StatBar(it)
    }
    state.subjectStats.lastOrNull()?.takeIf { state.subjectStats.size > 1 }?.let {
        Section(stringResource(R.string.subject_to_review))
        StatBar(it)
    }
    val weakTopics = state.topicStats.asReversed().filter { it.accuracy < 1.0 }.take(5)
    if (weakTopics.isNotEmpty()) Section(stringResource(R.string.topics_to_review))
    weakTopics.forEach { StatBar(it) }
    val recent = state.history.filter { it.status != SessionStatus.ACTIVE }.take(3)
    if (recent.isNotEmpty()) Section(stringResource(R.string.latest_results))
    SessionRecords(recent, !state.busy, open = vm::openRecord)
}

@Composable
internal fun ProgressSummary(summary: LearningSummary) {
    ReadingPanel {
        Section(stringResource(R.string.overall_accuracy, percent(summary.accuracy)))
        Text(stringResource(R.string.overall_answer_counts, summary.answered, summary.correct, summary.incorrect))
        Text(stringResource(R.string.unique_questions, summary.uniqueQuestions))
        Text(stringResource(R.string.completed_sessions, summary.completedSessions))
        Text(stringResource(R.string.streak_days, summary.studyStreak))
        summary.lastPracticedAt?.let { Text(stringResource(R.string.last_practiced, displayDate(it))) }
    }
    if (summary.answered == 0) Text(stringResource(R.string.progress_empty))
}

@Composable
private fun StatBar(stat: Breakdown) {
    Text("${stat.name}  •  ${stat.correct}/${stat.answered}  •  ${percent(stat.accuracy)}")
    LinearProgressIndicator(progress = { stat.accuracy.toFloat() }, modifier = Modifier.fillMaxWidth())
}

@Composable
internal fun HistoryScreen(state: PracticeState, vm: PracticeViewModel) {
    Title(stringResource(R.string.practice_history))
    if (state.history.isEmpty() && !state.busy && state.error == null) Text(stringResource(R.string.no_history))
    SessionRecords(state.history, !state.busy, open = vm::openRecord)
    if (state.nextHistory != null) Action(stringResource(R.string.load_more), !state.busy) { vm.history(more = true) }
}

@Composable
internal fun CollectionScreen(state: PracticeState, vm: PracticeViewModel) {
    val review = state.screen == Screen.Review
    Title(if (review) stringResource(R.string.review_wrong_answers) else stringResource(R.string.bookmarked_questions))
    OptionDropdown(stringResource(R.string.subject), listOf<Subject?>(null) + state.subjects,
        { it == state.collectionSubject }, { it?.name ?: stringResource(R.string.all) },
        enabled = !state.busy, onSelect = vm::filterSubject)
    if (review && state.topics.isNotEmpty()) {
        OptionDropdown(stringResource(R.string.topic), listOf<Subject?>(null) + state.topics,
            { it == state.collectionTopic }, { it?.name ?: stringResource(R.string.all) },
            enabled = !state.busy, onSelect = vm::filterTopic)
    }
    if (state.collection.isEmpty() && !state.busy && state.error == null) {
        Text(if (review) stringResource(R.string.no_questions_to_review) else stringResource(R.string.no_bookmarks))
    }
    if (state.collectionSubject != null && state.collection.any { it.available && it.mastered != true }) {
        Action(if (review) stringResource(R.string.practice_wrong_questions) else stringResource(R.string.practice_bookmarks),
            !state.busy, primary = true) { vm.startCollection() }
    }
    state.collection.forEach { question ->
        ReadingPanel {
            Text(question.prompt ?: stringResource(R.string.question_unavailable), style = MaterialTheme.typography.bodyLarge)
            Text("${question.subjectName}  •  ${question.topicName}")
            if (review) Text(if (question.mastered == true) stringResource(R.string.last_answer_correct) else stringResource(R.string.needs_review))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (question.available) TextButton(onClick = { vm.startCollection(question) }, enabled = !state.busy) { Text(stringResource(R.string.answer_again)) }
                if (!review) TextButton(onClick = { vm.removeBookmark(question) }, enabled = !state.busy) { Text(stringResource(R.string.remove_bookmark)) }
            }
        }
    }
    if (state.nextCollection != null) Action(stringResource(R.string.load_more), !state.busy, click = vm::moreCollection)
}
