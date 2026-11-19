@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import androidx.compose.ui.res.stringResource
import androidx.compose.ui.res.pluralStringResource
import android.graphics.Bitmap
import android.os.SystemClock
import androidx.annotation.StringRes
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.border
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.progressSemantics
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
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
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Box(Modifier.size(4.dp, 18.dp).background(MaterialTheme.colorScheme.secondary, CircleShape))
        Text(text, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
    }
}

@Composable
internal fun Action(text: String, enabled: Boolean, primary: Boolean = false, icon: PracticeIcon? = null, click: () -> Unit) {
    if (primary) {
        StudyPrimaryButton(text, enabled, icon, click)
        return
    }
    val myanmar = usesMyanmarLayout()
    SecondaryButton(
        onClick = click,
        enabled = enabled,
        modifier = Modifier.fillMaxWidth().heightIn(min = if (myanmar) 54.dp else 48.dp),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = if (myanmar) 10.dp else 8.dp),
        shape = MaterialTheme.shapes.medium,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
            if (icon != null) PracticeSymbol(icon, Modifier.size(20.dp))
            Text(text)
        }
    }
}

@Composable
internal fun LearningHome(
    state: PracticeState,
    vm: PracticeViewModel,
    tab: HomeTab,
    soundsEnabled: Boolean,
    setSoundsEnabled: (Boolean) -> Unit,
) {
    when (tab) {
        HomeTab.Today -> TodayScreen(state, vm)
        HomeTab.Study -> {
            StudyBanner(icon = PracticeIcon.Notebook) { Title(stringResource(R.string.study_tools)) }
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
            var confirmSignOut by rememberSaveable { mutableStateOf(false) }
            LearnerProfile(state.account?.displayName, state.summary)
            val chatLanguage = if (usesMyanmarLayout()) "my" else "en"
            SupportChatEntry(enabled = !state.busy) { vm.openSupportChat(chatLanguage, fromAccount = true) }
            state.summary?.let { ProfileDailyProgress(it) }
            val colors = MaterialTheme.colorScheme
            val dark = colors.background == ReedPalette.CanvasDark
            val boardModifier = if (!dark) {
                Modifier.fillMaxWidth().frostedSurface(MaterialTheme.shapes.large)
            } else {
                Modifier.fillMaxWidth()
            }
            Surface(
                modifier = boardModifier,
                color = if (dark) colors.secondaryContainer else Color.Transparent,
                contentColor = colors.onSecondaryContainer,
                shape = MaterialTheme.shapes.large,
                border = if (dark) null else null,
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
            AccountSettingsCard(
                soundsEnabled = soundsEnabled,
                onSoundsChange = setSoundsEnabled,
                busy = state.busy,
                onSignOutClick = { confirmSignOut = true },
            )
            Spacer(Modifier.height(8.dp))
            if (confirmSignOut) {
                AlertDialog(
                    onDismissRequest = { confirmSignOut = false },
                    title = { Text(stringResource(R.string.confirm_account_sign_out)) },
                    text = { Text(stringResource(R.string.account_sign_out_notice)) },
                    confirmButton = {
                        TextButton(enabled = !state.busy, onClick = {
                            confirmSignOut = false
                            vm.signOut()
                        }) { Text(stringResource(R.string.sign_out)) }
                    },
                    dismissButton = { TextButton(onClick = { confirmSignOut = false }) { Text(stringResource(R.string.stay_signed_in)) } },
                )
            }
        }
    }
}

@Composable
private fun AccountSettingsCard(
    soundsEnabled: Boolean,
    onSoundsChange: (Boolean) -> Unit,
    busy: Boolean,
    onSignOutClick: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val cardModifier = if (!dark) {
        Modifier.fillMaxWidth().frostedSurface(MaterialTheme.shapes.extraLarge)
    } else {
        Modifier.fillMaxWidth()
    }
    Surface(
        modifier = cardModifier,
        shape = MaterialTheme.shapes.extraLarge,
        color = if (dark) colors.surface else Color.Transparent,
        border = if (dark) panelEdge() else null,
        shadowElevation = if (dark) 2.dp else 0.dp,
    ) {
        Column(
            modifier = Modifier.padding(vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(
                text = stringResource(R.string.account_settings),
                style = MaterialTheme.typography.titleMedium,
                color = colors.onSurface,
                modifier = Modifier
                    .semantics { heading() }
                    .padding(horizontal = 16.dp, vertical = 6.dp),
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 56.dp)
                    .clip(MaterialTheme.shapes.medium)
                    .toggleable(
                        value = soundsEnabled,
                        enabled = true,
                        role = Role.Switch,
                        onValueChange = onSoundsChange,
                    )
                    .padding(horizontal = 16.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                val iconFill = if (soundsEnabled) colors.primaryContainer else colors.surfaceContainerHigh
                val iconTint = if (soundsEnabled) colors.onPrimaryContainer else colors.onSurfaceVariant
                Box(
                    modifier = Modifier
                        .size(38.dp)
                        .background(iconFill, MaterialTheme.shapes.small),
                    contentAlignment = Alignment.Center,
                ) {
                    CompositionLocalProvider(LocalContentColor provides iconTint) {
                        PracticeSymbol(PracticeIcon.Sound)
                    }
                }
                Text(
                    text = stringResource(R.string.practice_sounds),
                    style = MaterialTheme.typography.bodyLarge,
                    color = colors.onSurface,
                    modifier = Modifier.weight(1f),
                )
                Switch(
                    checked = soundsEnabled,
                    onCheckedChange = null,
                    colors = SwitchDefaults.colors(
                        checkedTrackColor = colors.primary,
                        checkedThumbColor = colors.onPrimary,
                        checkedBorderColor = colors.onPrimary,
                        uncheckedTrackColor = colors.surfaceContainerHigh,
                        uncheckedBorderColor = colors.outline,
                    ),
                    thumbContent = {
                        AnimatedVisibility(
                            visible = soundsEnabled,
                            enter = fadeIn(tween(100)) + scaleIn(tween(140)),
                            exit = fadeOut(tween(100)) + scaleOut(tween(140)),
                        ) {
                            SelectionCheck(colors.primary, iconSize = 12.dp)
                        }
                    },
                )
            }
            HorizontalDivider(
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 2.dp),
                color = colors.outlineVariant.copy(alpha = 0.35f),
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 56.dp)
                    .clip(MaterialTheme.shapes.medium)
                    .clickable(
                        enabled = !busy,
                        role = Role.Button,
                        onClick = onSignOutClick,
                    )
                    .padding(horizontal = 16.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(38.dp)
                        .background(colors.errorContainer.copy(alpha = 0.5f), MaterialTheme.shapes.small),
                    contentAlignment = Alignment.Center,
                ) {
                    CompositionLocalProvider(LocalContentColor provides colors.error) {
                        PracticeSymbol(PracticeIcon.SignOut)
                    }
                }
                Text(
                    text = stringResource(R.string.sign_out),
                    style = MaterialTheme.typography.bodyLarge,
                    color = colors.error,
                    modifier = Modifier.weight(1f),
                )
                NavigationChevron(color = colors.error.copy(alpha = 0.7f))
            }
        }
    }
}

@Composable
private fun TodayScreen(state: PracticeState, vm: PracticeViewModel) {
    StudyBanner(offline = state.offline, primary = true, illustration = R.drawable.reed_study_notebook) {
        Title(state.account?.displayName?.let { stringResource(R.string.welcome_name, it) } ?: stringResource(R.string.welcome))
    }
    if (state.error != null && !state.canRetry) Action(stringResource(R.string.reload_home), !state.busy, click = vm::home)
    if (state.offline) Text(stringResource(R.string.home_offline_message))
    TodayPracticeActions(state, vm::subjects, vm::resume, vm::resumeOffline, vm::offlineLibrary)
    RecentPractice(state.history, enabled = !state.busy, showEmpty = !state.busy && state.error == null,
        openRecord = vm::openRecord, openHistory = { vm.history() })
}

@Composable
internal fun TodayPracticeActions(
    state: PracticeState,
    startSession: (Mode) -> Unit,
    resumeSession: (Mode) -> Unit,
    resumeOffline: () -> Unit,
    openOfflineLibrary: () -> Unit,
) {
    val online = !state.offline
    val start = TodayAction(stringResource(R.string.start_regular_practice), PracticeIcon.Play) { startSession(Mode.PRACTICE) }
    val exam = state.activeExam?.let {
        val title = stringResource(if (it.result == null) R.string.resume_exam else R.string.latest_exam_result)
        val label = if (online) title else stringResource(R.string.today_connection_required, title)
        TodayAction(label, PracticeIcon.Timer, enabled = online) { resumeSession(Mode.EXAM) }
    }
    val practice = state.activePractice?.let {
        TodayAction(stringResource(R.string.resume_practice_subject, it.subject.name), PracticeIcon.Play, enabled = online) {
            resumeSession(Mode.PRACTICE)
        }
    }
    val offline = when {
        state.local.active -> TodayAction(stringResource(R.string.resume_offline_practice), PracticeIcon.Download, open = resumeOffline)
        !online -> TodayAction(stringResource(R.string.offline_library), PracticeIcon.Download, open = openOfflineLibrary)
        else -> null
    }
    val timed = TodayAction(stringResource(R.string.timed_exam), PracticeIcon.Timer, enabled = online) { startSession(Mode.EXAM) }
    val primary = when {
        state.offline && offline != null -> offline
        exam != null && state.activeExam?.result == null -> exam
        else -> practice ?: start
    }
    StudyPanel {
        state.summary?.let { DailyPractice(it) }
        Action(primary.label, !state.busy && primary.enabled, primary = true, icon = primary.icon, click = primary.open)
    }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        listOfNotNull(exam, practice, offline, start.takeIf { online }, timed).forEach { action ->
            if (action !== primary) Action(action.label, !state.busy && action.enabled, icon = action.icon, click = action.open)
        }
    }
}

private data class TodayAction(val label: String, val icon: PracticeIcon, val enabled: Boolean = true, val open: () -> Unit)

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
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = if (maxWidth >= 350.dp && androidx.compose.ui.platform.LocalDensity.current.fontScale <= 1.3f) 2 else 1
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            links.chunked(columns).forEach { group ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    group.forEach { link ->
                        val tileModifier = if (!dark) {
                            Modifier.weight(1f).frostedSurface(MaterialTheme.shapes.large)
                        } else {
                            Modifier.weight(1f)
                        }
                        Surface(onClick = link.open, enabled = enabled, modifier = tileModifier,
                            shape = MaterialTheme.shapes.large,
                            color = if (dark) colors.surface else Color.Transparent,
                            border = if (dark) panelEdge() else null) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween) {
                                    Box(Modifier.size(36.dp).background(colors.secondaryContainer, MaterialTheme.shapes.small),
                                        contentAlignment = Alignment.Center) {
                                        CompositionLocalProvider(LocalContentColor provides colors.onSecondaryContainer) {
                                            PracticeSymbol(link.icon)
                                        }
                                    }
                                    NavigationChevron()
                                }
                                Text(stringResource(link.label), style = MaterialTheme.typography.titleMedium)
                            }
                        }
                    }
                    if (group.size < columns) Spacer(Modifier.weight(1f))
                }
            }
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
    StudyBanner(primary = state.setup.mode == Mode.PRACTICE, icon = PracticeIcon.Notebook) {
        Title(stringResource(R.string.choose_subject))
        Text(state.setup.mode.label(), color = StudyBannerTint)
    }
    if (state.subjects.isEmpty() && !state.busy && state.error == null) {
        StudyPanel { Text(stringResource(R.string.no_published_questions)) }
    }
    state.subjects.forEach { subject -> StudyLink(subject.name, !state.busy) { vm.topics(subject) } }
    state.premiumSubjects.filter { it.lockedCount > 0 }.forEach { subject ->
        StudyPanel(tone = StudyTone.Amber) {
            Text(stringResource(R.string.locked_subject_questions, subject.name, subject.lockedCount))
            TextButton(enabled = !state.busy, onClick = vm::accountAccess) { Text(stringResource(R.string.account_access)) }
        }
    }
}

@Composable
internal fun TopicSelection(state: PracticeState, toggleTopic: (String) -> Unit) {
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        state.setup.subject?.let { Text(it.name, color = colors.primary, style = typography.titleSmall) }
        Text(stringResource(R.string.choose_topics), Modifier.semantics { heading() },
            color = colors.onBackground, style = typography.headlineSmall)
    }
    if (state.topics.isEmpty()) {
        if (!state.busy && state.error == null) {
            Text(stringResource(R.string.no_topics), color = colors.onSurfaceVariant)
        }
    } else {
        Text(stringResource(R.string.choose_topics_instruction), color = colors.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium)
        val divider = colors.outlineVariant.copy(alpha = .28f)
        Surface(
            modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large,
            color = colors.surface, border = BorderStroke(1.dp, divider),
        ) {
            Column {
                state.topics.forEachIndexed { index, topic ->
                    if (index > 0) HorizontalDivider(color = divider)
                    val selected = topic.id in state.setup.topicIds
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 56.dp)
                            .background(if (selected) colors.primaryContainer else colors.surface)
                            .toggleable(selected, enabled = !state.busy, role = Role.Checkbox) { toggleTopic(topic.id) }
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Text(topic.name, Modifier.weight(1f),
                            color = if (selected) colors.onPrimaryContainer else colors.onSurface,
                            style = MaterialTheme.typography.titleSmall)
                        Checkbox(selected, onCheckedChange = null, enabled = !state.busy)
                    }
                }
            }
        }
    }
}

@Composable
internal fun ChapterSelectionFooter(selectedCount: Int, enabled: Boolean, onNext: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    Surface(modifier = Modifier.fillMaxWidth(), color = colors.surface) {
        Column {
            HorizontalDivider(color = colors.outlineVariant.copy(alpha = .28f))
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val gutter = if (maxWidth >= 560.dp) 28.dp else 16.dp
                Column(Modifier.padding(horizontal = gutter, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    val summary = if (selectedCount == 0) stringResource(R.string.all_chapters)
                        else pluralStringResource(R.plurals.chapters_selected, selectedCount, selectedCount)
                    Text(summary, color = colors.onSurfaceVariant, style = MaterialTheme.typography.labelLarge)
                    StudyPrimaryButton(stringResource(R.string.next), enabled, onClick = onNext)
                }
            }
        }
    }
}

@Composable
internal fun SessionSetup(state: PracticeState, vm: PracticeViewModel) {
    val setup = state.setup
    StudyBanner(primary = setup.mode == Mode.PRACTICE,
        icon = if (setup.mode == Mode.EXAM) PracticeIcon.Timer else PracticeIcon.Play) {
        Title(if (setup.mode == Mode.EXAM) stringResource(R.string.set_up_exam) else stringResource(R.string.set_up_practice))
        setup.subject?.let { Text(it.name, color = StudyBannerTint) }
    }
    StudyPanel {
        Chips(Mode.entries, { it == setup.mode }, { it.label() }, !state.busy, choose = vm::changeMode)
        HorizontalDivider()
        Section(stringResource(R.string.difficulty))
        Text(stringResource(R.string.difficulty_instruction), color = MaterialTheme.colorScheme.onSurfaceVariant)
        Chips(Difficulty.entries, { it in setup.difficulties }, { stringResource(it.label) }, !state.busy, choose = vm::toggleDifficulty)
    }
    StudyPanel {
        NumberWheelPicker(stringResource(R.string.question_count), PracticeQuestionCounts, setup.count,
            modifier = Modifier.testTag("question-count-picker"), enabled = !state.busy) { vm.changeLimits(count = it) }
        if (setup.mode == Mode.EXAM) {
            NumberWheelPicker(stringResource(R.string.exam_minutes), PracticeExamMinutes, setup.minutes,
                modifier = Modifier.testTag("exam-duration-picker"), enabled = !state.busy) { vm.changeLimits(minutes = it) }
            Text(stringResource(R.string.exam_deadline_instruction), color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
    setup.available?.let {
        StudyPanel(tone = if (it < setup.count) StudyTone.Amber else StudyTone.Success) {
            Text(if (it == 0) stringResource(R.string.no_matching_questions) else stringResource(R.string.available_questions, it))
            if (it in 1 until setup.count) Text(stringResource(R.string.start_available_questions, it))
        }
    }
    Action(if (setup.mode == Mode.EXAM) stringResource(R.string.start_exam) else stringResource(R.string.start_practice_session),
        !state.busy && (setup.available ?: 0) > 0, primary = true, click = vm::start)
}

@Composable
internal fun <T> Chips(values: List<T>, selected: (T) -> Boolean, label: @Composable (T) -> String,
    enabled: Boolean, tone: StudyTone = StudyTone.Blue, choose: (T) -> Unit) {
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val tint = tone.colors()
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        values.forEach { value ->
            val isSelected = selected(value)
            val fill by animateColorAsState(if (isSelected) tint.fill else colors.surface, tween(150), label = "Chip fill")
            val border by animateColorAsState(if (isSelected) tint.ink.copy(alpha = .65f) else colors.outlineVariant, tween(150), label = "Chip border")
            val chipModifier = if (!dark) {
                Modifier.shadow(
                    elevation = if (isSelected) 4.dp else 2.dp,
                    shape = RoundedCornerShape(20.dp),
                    clip = false,
                    ambientColor = Color(0x300F2544),
                    spotColor = Color(0x400F2544),
                )
            } else Modifier
            FilterChip(
                modifier = chipModifier,
                selected = isSelected,
                onClick = { choose(value) },
                enabled = enabled,
                shape = RoundedCornerShape(20.dp),
                colors = FilterChipDefaults.filterChipColors(
                    containerColor = if (dark) fill else if (isSelected) tint.fill.copy(alpha = 0.88f) else Color.White.copy(alpha = 0.82f),
                    labelColor = colors.onSurface,
                    selectedContainerColor = if (dark) fill else tint.fill.copy(alpha = 0.88f),
                    selectedLabelColor = tint.ink,
                ),
                border = FilterChipDefaults.filterChipBorder(
                    enabled = enabled,
                    selected = isSelected,
                    borderColor = if (dark) border else Color.White.copy(alpha = 0.90f),
                    selectedBorderColor = if (dark) border else tint.ink.copy(alpha = 0.50f),
                    borderWidth = 1.2.dp,
                    selectedBorderWidth = 1.4.dp,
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
    var palette by rememberSaveable { mutableStateOf(false) }
    var confirmation by rememberSaveable { mutableStateOf(false) }
    val feedbackLocation = remember { BringIntoViewRequester() }
    var hasRevealedFeedback by remember(item.id) { mutableStateOf(item.feedback != null) }
    LaunchedEffect(item.feedback) {
        if (!exam && !hasRevealedFeedback && item.feedback != null) {
            hasRevealedFeedback = true
            feedbackLocation.bringIntoView()
        }
    }
    val countdown = state.countdown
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
    QuestionProgress(run, state.offlineRun, seconds)
    if (exam) {
        if (seconds == 0L) StudyPanel(tone = StudyTone.Amber) {
            Text(stringResource(R.string.exam_opening_result))
            if (!state.busy) Action(stringResource(R.string.reload_result), true, click = vm::refreshExpired)
        }
        SecondaryButton(onClick = { palette = true }, enabled = enabled) { Text(stringResource(R.string.question_list)) }
    }
    StudyPanel {
        Text(item.revision.prompt, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
        item.revision.image?.let { diagram -> QuestionDiagram(diagram) { vm.image(session.id, item.id, diagram.id) } }
    }
    if (item.multiple && item.feedback == null) {
        StudyTag(stringResource(R.string.select_all_answers), StudyTone.Blue)
    }
    val selected = if (exam || item.feedback != null) item.selectedIds.toSet() else run.draft
    AnswerChoices(item, selected, enabled && item.feedback == null, vm::select)
    if (exam) {
        SwitchRow(stringResource(R.string.mark_for_review), item.marked, enabled, highlight = true) { vm.mark() }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            SecondaryButton(enabled = enabled && run.index > 0, onClick = { vm.jump(run.index - 1) }) { Text(stringResource(R.string.previous_question)) }
            SecondaryButton(enabled = enabled && !run.isLast, onClick = vm::advance) { Text(stringResource(R.string.next_question)) }
        }
        Action(if (ranked) stringResource(R.string.submit_competition) else stringResource(R.string.submit_exam), enabled, primary = true) { confirmation = true }
    } else {
        if (item.feedback != null) {
            FeedbackPanel(item, Modifier.bringIntoViewRequester(feedbackLocation)) { assetId ->
                vm.image(session.id, item.id, assetId)
            }
        }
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
                    StudyTag(stringResource(R.string.answered_count, answered), StudyTone.Blue)
                    StudyTag(stringResource(R.string.unanswered_count, session.items.size - answered), StudyTone.Neutral)
                    if (exam) StudyTag(stringResource(R.string.marked_count, marked), StudyTone.Amber)
                    if (ranked) Text(stringResource(R.string.competition_submission_notice))
                }
            },
            confirmButton = { TextButton(enabled = enabled, onClick = { confirmation = false; vm.finish() }) { Text(stringResource(R.string.confirm)) } },
            dismissButton = { TextButton(onClick = { confirmation = false }) { Text(stringResource(R.string.continue_answering)) } },
        )
    }
}

@Composable
internal fun PracticeQuestionAction(run: LearningRun, busy: Boolean, save: () -> Unit, next: () -> Unit) {
    val graded = run.item.feedback != null
    val label = when {
        !graded -> R.string.save_answer
        run.isLast -> R.string.view_result
        else -> R.string.next_question
    }
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val actionShape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)
    val actionModifier = if (!dark) {
        Modifier
            .fillMaxWidth()
            .shadow(
                elevation = 16.dp,
                shape = actionShape,
                clip = false,
                ambientColor = Color(0x480F2544),
                spotColor = Color(0x600F2544),
            )
            .clip(actionShape)
            .drawWithCache {
                val glass = Brush.verticalGradient(
                    listOf(
                        Color.White.copy(alpha = 0.92f),
                        Color(0xFFF1F5F9).copy(alpha = 0.82f),
                    )
                )
                val specularTop = Brush.horizontalGradient(
                    listOf(
                        Color.White.copy(alpha = 0.30f),
                        Color.White.copy(alpha = 0.98f),
                        Color.White.copy(alpha = 0.30f),
                    )
                )
                onDrawBehind {
                    drawRect(glass)
                    drawLine(
                        brush = specularTop,
                        start = Offset(24.dp.toPx(), 1.dp.toPx()),
                        end = Offset(size.width - 24.dp.toPx(), 1.dp.toPx()),
                        strokeWidth = 1.3.dp.toPx(),
                        cap = StrokeCap.Round,
                    )
                }
            }
            .border(
                1.2.dp,
                Brush.horizontalGradient(listOf(Color.White, Color(0xFFBFDBFE).copy(alpha = 0.6f), Color.White)),
                actionShape,
            )
    } else {
        Modifier.fillMaxWidth()
    }
    Surface(
        modifier = actionModifier,
        shape = if (dark) RoundedCornerShape(0.dp) else actionShape,
        color = if (dark) colors.surface else Color.Transparent,
        shadowElevation = if (dark) 8.dp else 0.dp,
    ) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val gutter = if (maxWidth >= 560.dp) 28.dp else 16.dp
            Box(Modifier.padding(horizontal = gutter, vertical = 8.dp)) {
                StudyPrimaryButton(
                    stringResource(label), !busy && (graded || run.draft.isNotEmpty()),
                    if (!graded) PracticeIcon.Check else if (run.isLast) PracticeIcon.Progress else PracticeIcon.Play,
                    if (graded) next else save,
                )
            }
        }
    }
}

@Composable
private fun QuestionProgress(run: LearningRun, offline: Boolean, seconds: Long?) {
    val exam = run.session.mode == Mode.EXAM
    val items = run.session.items
    val completed = if (exam) items.count { it.selectedIds.isNotEmpty() } else run.index + 1
    StudyBanner(offline = offline, primary = !exam) {
        Text(when {
            offline -> stringResource(R.string.offline_answers_saved)
            run.session.competitionEventId != null -> stringResource(R.string.ranked_online)
            else -> run.session.mode.label()
        }, color = StudyBannerTint, style = MaterialTheme.typography.bodySmall)
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
            itemVerticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(R.string.question_position, run.index + 1, items.size),
                style = MaterialTheme.typography.titleLarge)
            if (exam) {
                val time = seconds?.let(::clock) ?: "…"
                val label = stringResource(R.string.time_remaining) + time
                val urgent = seconds != null && seconds <= 60
                val tint = if (urgent) ReedPalette.AmberLight else StudyBannerInk
                val timerFill = if (urgent) ReedPalette.Amber else StudyBannerInk
                Text(time, Modifier.padding(start = 6.dp).background(timerFill.copy(alpha = .15f), MaterialTheme.shapes.small)
                    .padding(horizontal = 10.dp, vertical = 4.dp).clearAndSetSemantics { contentDescription = label },
                    color = tint, style = MaterialTheme.typography.titleMedium)
            }
        }
        val progress = completed.toFloat() / items.size.coerceAtLeast(1)
        val fill = if (offline) ReedPalette.Amber else ReedPalette.BlueLight
        val track = StudyBannerInk.copy(alpha = .18f)
        if (!exam && items.size in 2..12) {
            Row(Modifier.fillMaxWidth().progressSemantics(progress), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                items.forEachIndexed { index, question ->
                    val color = when {
                        question.feedback != null -> fill
                        index == run.index -> StudyBannerInk.copy(alpha = .55f)
                        else -> track
                    }
                    Box(Modifier.weight(1f).height(7.dp).background(color, CircleShape))
                }
            }
        } else {
            LinearProgressIndicator(progress = { progress }, modifier = Modifier.fillMaxWidth(), color = fill,
                trackColor = track, gapSize = 0.dp, drawStopIndicator = {})
        }
        if (exam) Text(stringResource(R.string.answered_count, completed), color = StudyBannerTint,
            style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
internal fun AnswerChoices(item: LearningItem, selected: Set<String>, enabled: Boolean, onSelect: (String) -> Unit) {
    val colors = MaterialTheme.colorScheme
    Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(11.dp)) {
        item.revision.options.forEachIndexed { index, option ->
            val checked = option.id in selected
            val correct = option.id in item.feedback?.correctOptionIds.orEmpty()
            val incorrect = checked && item.feedback != null && !correct
            val interaction = if (item.multiple) Modifier.toggleable(checked, enabled = enabled, role = Role.Checkbox) { onSelect(option.id) }
                else Modifier.selectable(checked, enabled = enabled, role = Role.RadioButton) { onSelect(option.id) }
            val tone = when {
                correct -> StudyTone.Success
                incorrect -> StudyTone.Error
                checked -> StudyTone.Blue
                else -> StudyTone.Neutral
            }
            val tint = tone.colors()
            val fill by animateColorAsState(if (tone == StudyTone.Neutral) colors.surface else tint.fill, tween(150), label = "Answer fill")
            val border = when (tone) {
                StudyTone.Blue -> colors.primary
                StudyTone.Neutral -> colors.outlineVariant
                else -> tint.ink.copy(alpha = .44f)
            }
            val dark = colors.background == ReedPalette.CanvasDark
            val choiceShape = MaterialTheme.shapes.medium
            val choiceModifier = if (!dark) {
                Modifier
                    .fillMaxWidth()
                    .shadow(
                        elevation = if (checked || correct) 8.dp else 4.dp,
                        shape = choiceShape,
                        clip = false,
                        ambientColor = Color(0x350F2544),
                        spotColor = Color(0x450F2544),
                    )
                    .clip(choiceShape)
                    .drawWithCache {
                        val choiceGlass = if (checked || correct || incorrect) {
                            Brush.linearGradient(
                                listOf(
                                    Color.White.copy(alpha = 0.95f),
                                    tint.fill.copy(alpha = 0.88f),
                                    tint.fill.copy(alpha = 0.72f),
                                ),
                                start = Offset(0f, 0f),
                                end = Offset(size.width * 0.85f, size.height),
                            )
                        } else {
                            Brush.linearGradient(
                                listOf(
                                    Color.White.copy(alpha = 0.90f),
                                    Color(0xFFF8FAFC).copy(alpha = 0.80f),
                                    Color(0xFFEBF1F7).copy(alpha = 0.70f),
                                ),
                                start = Offset(0f, 0f),
                                end = Offset(size.width * 0.85f, size.height),
                            )
                        }
                        val specularTop = Brush.horizontalGradient(
                            listOf(
                                Color.White.copy(alpha = 0.20f),
                                Color.White.copy(alpha = 0.98f),
                                Color.White.copy(alpha = 0.25f),
                            )
                        )
                        onDrawBehind {
                            drawRect(choiceGlass)
                            drawLine(
                                brush = specularTop,
                                start = Offset(12.dp.toPx(), 1.dp.toPx()),
                                end = Offset(size.width - 12.dp.toPx(), 1.dp.toPx()),
                                strokeWidth = 1.2.dp.toPx(),
                                cap = StrokeCap.Round,
                            )
                        }
                    }
                    .border(
                        BorderStroke(
                            if (checked || correct) 2.dp else 1.2.dp,
                            if (checked || correct || incorrect) {
                                Brush.linearGradient(listOf(Color.White, tint.ink.copy(alpha = 0.6f), tint.fill, Color.White))
                            } else {
                                panelEdge().brush
                            }
                        ),
                        choiceShape,
                    )
            } else {
                Modifier.fillMaxWidth()
            }
            Surface(
                modifier = choiceModifier,
                shape = choiceShape,
                border = if (dark) BorderStroke(if (checked || correct) 2.dp else 1.dp, border) else null,
                color = if (dark) fill else Color.Transparent,
                contentColor = colors.onSurface,
            ) {
                Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).testTag("choice-${option.id}").then(interaction)
                    .padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    val marker = when {
                        correct || checked && !incorrect -> "✓"
                        incorrect -> "×"
                        index < 26 -> ('A' + index).toString()
                        else -> (index + 1).toString()
                    }
                    val markerShape = if (item.multiple) MaterialTheme.shapes.extraSmall else CircleShape
                    Box(Modifier.widthIn(min = 34.dp).background(
                        if (tone == StudyTone.Neutral) tint.fill else tint.ink, markerShape)
                        .padding(horizontal = 8.dp, vertical = 4.dp).clearAndSetSemantics {},
                        contentAlignment = Alignment.Center) {
                        Text(marker, color = if (tone == StudyTone.Neutral) tint.ink else tint.fill,
                            style = MaterialTheme.typography.labelLarge)
                    }
                    Column(Modifier.weight(1f)) {
                        Text(option.text, style = MaterialTheme.typography.bodyLarge)
                        if (correct) Text(stringResource(R.string.correct_answer), color = tint.ink,
                            style = MaterialTheme.typography.labelLarge)
                        if (checked && item.feedback != null) Text(stringResource(R.string.your_selection), color = tint.ink,
                            style = MaterialTheme.typography.bodySmall)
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
                PaletteStatus.ANSWERED_MARKED -> colors.tertiaryContainer to colors.onTertiaryContainer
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
private fun FeedbackPanel(item: LearningItem, modifier: Modifier = Modifier, loadImage: suspend (String) -> Bitmap?) {
    val feedback = item.feedback ?: return
    StudyPanel(modifier.semantics { liveRegion = LiveRegionMode.Polite }, feedback.isCorrect.resultTone()) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            PracticeSymbol(feedback.isCorrect.resultIcon())
            Text(when (feedback.isCorrect) {
                true -> stringResource(R.string.answer_is_correct)
                false -> stringResource(R.string.answer_is_incorrect)
                null -> stringResource(R.string.answer_was_skipped)
            }, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
        }
        if (feedback.explanation.isNotBlank()) Text(feedback.explanation, style = MaterialTheme.typography.bodyLarge)
        feedback.explanationImage?.let { diagram -> QuestionDiagram(diagram) { loadImage(diagram.id) } }
    }
}

private fun Boolean?.resultTone() = when (this) {
    true -> StudyTone.Success
    false -> StudyTone.Error
    null -> StudyTone.Amber
}

private fun Boolean?.resultIcon() = when (this) {
    true -> PracticeIcon.Check
    false -> PracticeIcon.Close
    null -> PracticeIcon.Skip
}

@Composable
internal fun DetailedResult(
    session: LearningSession,
    busy: Boolean,
    offline: Boolean,
    onPracticeMore: () -> Unit,
    onHome: () -> Unit,
    syncStatus: OfflineResultSyncStatus? = null,
    onSyncHelp: () -> Unit = {},
    onRetryMissed: () -> Unit = {},
    loadImage: suspend (itemId: String, assetId: String) -> Bitmap?,
) {
    val result = session.result ?: return
    var onlyReview by rememberSaveable(session.id) { mutableStateOf(false) }
    Title(if (session.mode == Mode.EXAM) stringResource(R.string.exam_result) else stringResource(R.string.practice_result))
    Text("${session.subject.name}  •  ${session.status.label()}", color = MaterialTheme.colorScheme.onSurfaceVariant)
    if (offline) {
        val label = when (syncStatus) {
            null -> R.string.result_saved_locally
            OfflineResultSyncStatus.WAITING -> R.string.result_waiting_to_sync
            OfflineResultSyncStatus.SYNCED -> R.string.result_synced
            OfflineResultSyncStatus.NEEDS_REVIEW -> R.string.result_sync_needs_review
        }
        val needsReview = syncStatus == OfflineResultSyncStatus.NEEDS_REVIEW
        Box(Modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite }) {
            StudyTag(stringResource(label), if (needsReview) StudyTone.Amber else StudyTone.Slate)
        }
        if (needsReview) SecondaryButton(onClick = onSyncHelp, enabled = !busy) {
            Text(stringResource(R.string.help))
        }
    }
    ResultSummary(result) {
        val count = session.retryQuestionCount
        if (session.mode == Mode.PRACTICE && count > 0) {
            Action(pluralStringResource(R.plurals.retry_missed_questions, count, count),
                !busy, primary = true, icon = PracticeIcon.Review, click = onRetryMissed)
        }
    }
    if (session.accessLocked) StudyPanel(tone = StudyTone.Gold) { Text(stringResource(R.string.premium_result_notice)) }
    Section(stringResource(R.string.result_review_questions))
    SwitchRow(
        label = stringResource(R.string.only_wrong_questions),
        checked = onlyReview,
        enabled = session.items.isNotEmpty(),
        onCheckedChange = { onlyReview = it },
    )
    val visibleItems = if (onlyReview) session.items.filter { it.feedback?.isCorrect != true } else session.items
    if (visibleItems.isEmpty()) {
        val message = if (session.items.isEmpty()) R.string.no_questions_to_review else R.string.result_all_correct
        StudyPanel {
            Text(stringResource(message), style = MaterialTheme.typography.bodyMedium)
        }
    }
    visibleItems.forEach { item ->
        key(item.id) {
            var expanded by rememberSaveable { mutableStateOf(false) }
            val status = when (item.feedback?.isCorrect) {
                true -> stringResource(R.string.correct_short)
                false -> stringResource(R.string.wrong_short)
                null -> stringResource(R.string.skipped_short)
            }
            val colors = MaterialTheme.colorScheme
            val dark = colors.background == ReedPalette.CanvasDark
            val reviewCardModifier = if (!dark) {
                Modifier.fillMaxWidth().frostedSurface(MaterialTheme.shapes.medium)
            } else {
                Modifier.fillMaxWidth()
            }
            Surface(
                modifier = reviewCardModifier,
                shape = MaterialTheme.shapes.medium,
                color = if (dark) colors.surface else Color.Transparent,
                border = if (dark) panelEdge() else null,
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    val detailsLabel = if (expanded) R.string.hide_answer_details else R.string.show_answer_details
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 56.dp)
                            .clickable(role = Role.Button, onClickLabel = stringResource(detailsLabel)) {
                                expanded = !expanded
                            }.padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("${item.position + 1}. ${item.revision.prompt}", style = MaterialTheme.typography.titleMedium)
                            StudyTag(status, item.feedback?.isCorrect.resultTone())
                        }
                        Box(Modifier.rotate(if (expanded) -90f else 90f)) { NavigationChevron() }
                    }
                    if (expanded) Column(
                        Modifier.padding(start = 12.dp, end = 12.dp, bottom = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        item.revision.image?.let { diagram -> QuestionDiagram(diagram) { loadImage(item.id, diagram.id) } }
                        AnswerChoices(item, item.selectedIds.toSet(), enabled = false) {}
                        FeedbackPanel(item) { assetId -> loadImage(item.id, assetId) }
                    }
                }
            }
        }
    }
    Action(stringResource(R.string.practice_more), !busy, primary = session.retryQuestionCount == 0, click = onPracticeMore)
    Action(stringResource(R.string.home), !busy, click = onHome)
}

@Composable
internal fun ResultSummary(result: LearningResult, afterScore: @Composable () -> Unit = {}) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        StudyBanner(primary = true, illustration = R.drawable.reed_practice_medal) {
            Text(stringResource(R.string.result_score), style = MaterialTheme.typography.titleMedium)
            Text("${result.score} / ${result.total}", style = MaterialTheme.typography.headlineMedium)
            Text(stringResource(R.string.result_accuracy_duration, percent(result.accuracy), clock(result.durationSeconds.toLong())),
                style = MaterialTheme.typography.bodySmall, color = StudyBannerTint)
        }
        afterScore()
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val tiles = maxWidth >= 300.dp * LocalDensity.current.fontScale.coerceAtLeast(1f)
            FlowRow(
                maxItemsInEachRow = if (tiles) 3 else 1,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                ResultMetric(R.string.correct_short, result.correct, StudyTone.Success, PracticeIcon.Check, tiles, Modifier.weight(1f))
                ResultMetric(R.string.wrong_short, result.incorrect, StudyTone.Error, PracticeIcon.Close, tiles, Modifier.weight(1f))
                ResultMetric(R.string.skipped_short, result.unanswered, StudyTone.Neutral, PracticeIcon.Skip, tiles, Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun ResultMetric(@StringRes label: Int, value: Int, tone: StudyTone, icon: PracticeIcon, tile: Boolean, modifier: Modifier) {
    val (fill, ink) = tone.colors()
    val labelText = stringResource(label)
    val card = modifier.background(fill, MaterialTheme.shapes.small)
        .padding(horizontal = 10.dp, vertical = 7.dp).semantics(mergeDescendants = true) {}
    CompositionLocalProvider(LocalContentColor provides ink) {
        if (tile) {
            Column(card) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    PracticeSymbol(icon, Modifier.size(16.dp))
                    Text(value.toString(), style = MaterialTheme.typography.titleMedium)
                }
                Text(labelText, style = MaterialTheme.typography.bodySmall)
            }
        } else {
            Row(card, horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                PracticeSymbol(icon, Modifier.size(18.dp))
                Text(labelText, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                Text(value.toString(), style = MaterialTheme.typography.titleMedium)
            }
        }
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
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography
    StudyPanel {
        if (summary.answered > 0) {
            val (fill, ink) = StudyTone.Blue.colors()
            Column(
                Modifier.fillMaxWidth().background(fill, MaterialTheme.shapes.medium).padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Column(Modifier.semantics(mergeDescendants = true) {}) {
                    Text(stringResource(R.string.overall_accuracy), color = ink, style = typography.titleSmall)
                    Text(percent(summary.accuracy), color = ink, style = typography.headlineMedium)
                }
                LinearProgressIndicator(
                    progress = { summary.accuracy.toFloat() },
                    modifier = Modifier.fillMaxWidth().clearAndSetSemantics {},
                    color = ink,
                    trackColor = ink.copy(alpha = .18f),
                    gapSize = 0.dp,
                    drawStopIndicator = {},
                )
                Text(
                    stringResource(R.string.overall_answer_counts, summary.answered, summary.correct, summary.incorrect),
                    color = ink,
                    style = typography.bodySmall,
                )
            }
        } else {
            Text(stringResource(R.string.progress_empty), color = colors.onSurfaceVariant, style = typography.bodyMedium)
        }
        ProgressTotal(R.string.unique_questions, summary.uniqueQuestions)
        HorizontalDivider()
        ProgressTotal(R.string.profile_sessions, summary.completedSessions)
        HorizontalDivider()
        ProgressTotal(R.string.profile_streak, summary.studyStreak)
        summary.lastPracticedAt?.let {
            Text(stringResource(R.string.last_practiced, displayDate(it)),
                color = colors.onSurfaceVariant, style = typography.bodySmall)
        }
    }
}

@Composable
private fun ProgressTotal(@StringRes label: Int, value: Int) {
    Row(
        Modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(stringResource(label), Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        Text(value.toString(), style = MaterialTheme.typography.titleMedium)
    }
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
