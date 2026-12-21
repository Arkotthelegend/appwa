@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import androidx.compose.foundation.Image
import androidx.compose.ui.res.painterResource
import android.os.SystemClock
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToInt

private val yangonZone = ZoneId.of("Asia/Yangon")
private val yangonTimeFormat = DateTimeFormatter.ofPattern("h:mm a", Locale.US)

private fun formatYangonTime(iso: String): String =
    Instant.parse(iso).atZone(yangonZone).format(yangonTimeFormat)

private fun formatDurationClock(totalSeconds: Long): String {
    val clamped = totalSeconds.coerceAtLeast(0)
    val h = clamped / 3600
    val m = (clamped % 3600) / 60
    val s = clamped % 60
    return if (h > 0) "%02d : %02d : %02d".format(h, m, s) else "%02d : %02d".format(m, s)
}

@Composable
private fun rememberTargetCountdown(targetIso: String?, serverNowIso: String?, anchorElapsedMs: Long): Long? {
    if (targetIso == null || serverNowIso == null || anchorElapsedMs <= 0L) return null
    val initialMs = remember(targetIso, serverNowIso) {
        (Instant.parse(targetIso).toEpochMilli() - Instant.parse(serverNowIso).toEpochMilli()).coerceAtLeast(0L)
    }
    val seconds by produceState<Long?>(initialValue = (initialMs + 999L) / 1000L, targetIso, serverNowIso, anchorElapsedMs) {
        while (true) {
            val elapsed = (SystemClock.elapsedRealtime() - anchorElapsedMs).coerceAtLeast(0L)
            val remaining = (initialMs - elapsed).coerceAtLeast(0L)
            value = (remaining + 999L) / 1000L
            if (remaining == 0L) break
            delay(250)
        }
    }
    return seconds
}

@Composable
private fun curriculumSubtitle(gradeWire: String?, combinationWire: String?): String? {
    val grade = SchoolGrade.fromWire(gradeWire) ?: return null
    val combo = SubjectCombination.fromWire(combinationWire) ?: return null
    return "${stringResource(grade.label)} • ${stringResource(combo.shortLabel)}"
}

@Composable
internal fun CompetitionCardHeader(
    title: String,
    @androidx.annotation.DrawableRes artwork: Int,
    badge: (@Composable () -> Unit)? = null,
) {
    val colors = MaterialTheme.colorScheme
    val header = Brush.horizontalGradient(listOf(colors.primaryFixed, colors.primaryFixedDim))
    BoxWithConstraints(
        Modifier.fillMaxWidth().background(header)
            .padding(horizontal = ReedLayout.inset, vertical = ReedLayout.cardPadding),
    ) {
        val showArtwork = maxWidth >= 220.dp * LocalDensity.current.fontScale
        Row(
            Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(ReedLayout.gap),
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(ReedLayout.gap)) {
                Text(
                    title,
                    Modifier.semantics { heading() },
                    style = MaterialTheme.typography.headlineMedium,
                    fontWeight = FontWeight.Bold,
                    color = colors.onPrimaryFixed,
                )
                badge?.invoke()
            }
            if (showArtwork) {
                Image(painterResource(artwork), contentDescription = null,
                    modifier = Modifier.size(88.dp))
            }
        }
    }
}

@Composable
private fun DailyExamCard(
    openDetails: () -> Unit,
    badge: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    Surface(onClick = openDetails, modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large,
        border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.primary)) {
        Column {
            Row(Modifier.fillMaxWidth().padding(horizontal = ReedLayout.inset).padding(top = 12.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                PracticeSymbol(PracticeIcon.Calendar)
                Text(stringResource(R.string.daily_exam_title), Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                badge?.invoke()
                NavigationChevron()
            }
            Column(
                Modifier.fillMaxWidth().padding(horizontal = ReedLayout.inset, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(ReedLayout.gap),
                content = content,
            )
        }
    }
}

@Composable
private fun DailyExamSchedule(text: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(ReedLayout.gap), verticalAlignment = Alignment.CenterVertically) {
        PracticeSymbol(PracticeIcon.Calendar)
        Text(text, style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
internal fun DailyExamTodayCard(
    state: PracticeState,
    openDetails: () -> Unit,
    resumeExam: () -> Unit,
    openLeaderboard: (DailyExamLeaderboardRequest) -> Unit,
    refresh: () -> Unit = {},
) {
    val summary = state.dailyExam.today
    val account = state.account
    val online = !state.offline
    val enabled = !state.busy && online

    if (account != null && !account.hasCurriculum && account.curriculumRequired) {
        DailyExamCard(openDetails) {
            Text(stringResource(R.string.daily_exam_setup_needed), color = MaterialTheme.colorScheme.onSurfaceVariant)
            Action(stringResource(R.string.choose_grade_and_combination), !state.busy, primary = false) {
                openDetails()
            }
        }
        return
    }

    if (summary == null) {
        DailyExamCard(openDetails) {
            if (state.offline) {
                Text(stringResource(R.string.competition_online_required))
            } else {
                DailyExamSchedule(stringResource(R.string.daily_exam_default_schedule))
            }
            Action(stringResource(R.string.view_details), enabled, icon = PracticeIcon.Calendar, click = openDetails)
        }
        return
    }

    val subtitle = curriculumSubtitle(summary.grade, summary.combination)
    val startCountdown = if (summary.status == "SCHEDULED") {
        rememberTargetCountdown(summary.startsAt, summary.serverNow, state.dailyExam.todayAnchorElapsedMs)
    } else null
    val closeCountdown = if (summary.canEnter || summary.canResume) {
        val target = if (summary.canResume && summary.deadline != null) summary.deadline else summary.entryClosesAt
        rememberTargetCountdown(target, summary.serverNow, state.dailyExam.todayAnchorElapsedMs)
    } else null

    LaunchedEffect(startCountdown == 0L, closeCountdown == 0L, summary.serverNow) {
        if (enabled && (startCountdown == 0L || closeCountdown == 0L)) refresh()
    }
    DailyExamCard(openDetails, badge = {
        if (summary.canEnter || summary.canResume) {
            StudyTag(stringResource(R.string.daily_exam_live_badge), StudyTone.Warning)
        } else if (summary.hasParticipated && summary.score != null) {
            StudyTag(stringResource(R.string.daily_exam_completed_badge), StudyTone.Success)
        }
    }) {
        if (subtitle != null) {
            Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }

        when {
            summary.canResume -> {
                closeCountdown?.let {
                    Text(
                        stringResource(R.string.daily_exam_time_left_clock, formatDurationClock(it)),
                        style = MaterialTheme.typography.titleLarge.copy(fontFeatureSettings = "tnum"),
                    )
                }
                Action(stringResource(R.string.resume_exam), enabled, primary = true, click = resumeExam)
            }
            summary.canEnter -> {
                closeCountdown?.let {
                    Text(
                        stringResource(R.string.daily_exam_entry_closes_in, formatDurationClock(it)),
                        style = MaterialTheme.typography.titleLarge.copy(fontFeatureSettings = "tnum"),
                    )
                }
                Action(stringResource(R.string.join_daily_exam), enabled, primary = true, click = openDetails)
            }
            summary.hasParticipated && summary.score != null -> {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Column {
                        Text(stringResource(R.string.daily_exam_your_score), style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("${summary.score} / ${summary.questionCount}", style = MaterialTheme.typography.titleLarge)
                    }
                    summary.rank?.let { rank ->
                        Column(horizontalAlignment = Alignment.End) {
                            Text(stringResource(R.string.daily_exam_your_rank), style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text("#$rank", style = MaterialTheme.typography.titleLarge)
                        }
                    }
                }
                Action(stringResource(R.string.view_leaderboard), enabled, primary = false) {
                    openLeaderboard(DailyExamLeaderboardRequest(grade = summary.grade, day = summary.eventDate))
                }
            }
            summary.status == "SCHEDULED" -> {
                DailyExamSchedule(stringResource(
                    R.string.daily_exam_window_today,
                    formatYangonTime(summary.startsAt),
                    formatYangonTime(summary.entryClosesAt),
                ))
                state.account?.let { ExamReminder(summary, it.id, enabled) }
            }
            summary.status == "CANCELLED" -> {
                Text(summary.unavailableReason ?: stringResource(R.string.daily_exam_cancelled),
                    color = MaterialTheme.colorScheme.error)
                Action(stringResource(R.string.view_details), enabled, icon = PracticeIcon.Calendar, click = openDetails)
            }
            summary.status == "UNAVAILABLE" -> {
                Text(summary.unavailableReason ?: stringResource(R.string.daily_exam_unavailable),
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                Action(stringResource(R.string.view_details), enabled, icon = PracticeIcon.Calendar, click = openDetails)
            }
            else -> {
                Text(stringResource(R.string.daily_exam_entry_closed), color = MaterialTheme.colorScheme.onSurfaceVariant)
                Action(stringResource(R.string.view_leaderboard), enabled, primary = false) {
                    openLeaderboard(DailyExamLeaderboardRequest(grade = summary.grade, day = summary.eventDate))
                }
            }
        }
    }
}

@Composable
internal fun DailyExamDetailsScreen(state: PracticeState, vm: PracticeViewModel) {
    val summary = state.dailyExam.today
    val subtitle = curriculumSubtitle(summary?.grade ?: state.account?.schoolGrade, summary?.combination ?: state.account?.subjectCombination)
    val enabled = !state.busy && !state.offline

    StudyBanner(primary = true) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            PracticeSymbol(PracticeIcon.Trophy)
            Title(stringResource(R.string.daily_exam_title))
        }
        subtitle?.let { Text(it, color = ReedPalette.TextSecondary) }
    }

    if (state.offline) {
        StudyPanel(tone = StudyTone.Warning) {
            Text(stringResource(R.string.competition_online_required))
        }
    }

    if (summary == null) {
        if (state.busy) {
            CircularProgressIndicator()
        } else {
            Action(stringResource(R.string.reload), enabled, click = vm::openDailyExamDetails)
        }
        return
    }

    val startCountdown = if (summary.status == "SCHEDULED") {
        rememberTargetCountdown(summary.startsAt, summary.serverNow, state.dailyExam.todayAnchorElapsedMs)
    } else null
    val closeCountdown = if (summary.canEnter || summary.canResume) {
        val target = if (summary.canResume && summary.deadline != null) summary.deadline else summary.entryClosesAt
        rememberTargetCountdown(target, summary.serverNow, state.dailyExam.todayAnchorElapsedMs)
    } else null

    StudyPanel {
        Section(stringResource(R.string.daily_exam_schedule_section))
        Text(stringResource(R.string.daily_exam_specs, summary.questionCount, summary.durationSeconds),
            style = MaterialTheme.typography.titleMedium)
        Text(stringResource(
            R.string.daily_exam_window_today,
            formatYangonTime(summary.startsAt),
            formatYangonTime(summary.entryClosesAt),
        ))
        startCountdown?.let {
            Text(stringResource(R.string.daily_exam_starts_in, formatDurationClock(it)),
                style = MaterialTheme.typography.titleLarge.copy(fontFeatureSettings = "tnum"))
        }
        closeCountdown?.let {
            val labelRes = if (summary.canResume) R.string.daily_exam_time_left_clock else R.string.daily_exam_entry_closes_in
            Text(stringResource(labelRes, formatDurationClock(it)),
                style = MaterialTheme.typography.titleLarge.copy(fontFeatureSettings = "tnum"))
        }
    }

    StudyPanel {
        Section(stringResource(R.string.daily_exam_rules_section))
        Text(stringResource(R.string.daily_exam_rule_one_attempt))
        Text(stringResource(R.string.daily_exam_rule_timer_starts))
        Text(stringResource(R.string.daily_exam_rule_auto_submit))
        Text(stringResource(R.string.daily_exam_rule_no_quota))
    }

    when {
        summary.canResume -> {
            Action(stringResource(R.string.resume_exam), enabled, primary = true, click = vm::joinDailyExam)
        }
        summary.canEnter -> {
            Action(stringResource(R.string.join_daily_exam), enabled, primary = true) {
                vm.setDailyExamStartConfirm(true)
            }
        }
        summary.hasParticipated && summary.score != null -> {
            Action(stringResource(R.string.view_results), enabled, primary = true) {
                vm.openDailyExamResult(summary.eventDate)
            }
            Action(stringResource(R.string.view_leaderboard), enabled, primary = false) {
                vm.openDailyExamLeaderboard(DailyExamLeaderboardRequest(grade = summary.grade, day = summary.eventDate))
            }
        }
        summary.status == "CANCELLED" -> {
            StudyPanel(tone = StudyTone.Error) {
                Text(summary.unavailableReason ?: stringResource(R.string.daily_exam_cancelled))
            }
        }
        summary.status == "UNAVAILABLE" -> {
            StudyPanel(tone = StudyTone.Warning) {
                Text(summary.unavailableReason ?: stringResource(R.string.daily_exam_unavailable))
            }
        }
        summary.status == "ENTRY_CLOSED" || summary.status == "FINALIZING" || summary.status == "COMPLETED" -> {
            StudyPanel(tone = StudyTone.Slate) {
                Text(stringResource(R.string.daily_exam_entry_closed))
            }
            Action(stringResource(R.string.view_leaderboard), enabled, primary = false) {
                vm.openDailyExamLeaderboard(DailyExamLeaderboardRequest(grade = summary.grade, day = summary.eventDate))
            }
        }
        else -> {
            Action(stringResource(R.string.reload), enabled, primary = false, click = vm::openDailyExamDetails)
        }
    }

    if (state.dailyExam.confirmStartOpen) {
        StudyDialog(
            onDismissRequest = { vm.setDailyExamStartConfirm(false) },
            title = { Text(stringResource(R.string.daily_exam_title)) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    subtitle?.let { Text(it, fontWeight = FontWeight.SemiBold) }
                    Text(stringResource(R.string.daily_exam_specs, summary.questionCount, summary.durationSeconds))
                    Text(stringResource(R.string.daily_exam_rule_one_attempt))
                    Text(stringResource(R.string.daily_exam_rule_timer_starts))
                    Text(stringResource(R.string.daily_exam_rule_auto_submit))
                }
            },
            confirmButton = {
                TextButton(enabled = enabled, onClick = vm::joinDailyExam) {
                    Text(stringResource(R.string.start_exam))
                }
            },
            dismissButton = {
                TextButton(onClick = { vm.setDailyExamStartConfirm(false) }) {
                    Text(stringResource(R.string.cancel))
                }
            },
        )
    }
}

@Composable
internal fun DailyExamResultScreen(state: PracticeState, vm: PracticeViewModel) {
    val result = state.dailyExam.result
    val sessionResult = state.run?.session?.result
    val enabled = !state.busy && !state.offline

    StudyBanner(primary = true) {
        Title(stringResource(R.string.daily_exam_completed_title))
        result?.let { res ->
            curriculumSubtitle(res.grade, res.combination)?.let {
                Text(it, color = ReedPalette.TextSecondary)
            }
        }
    }

    if (result == null && sessionResult == null) {
        CircularProgressIndicator()
        return
    }

    val score = result?.score ?: sessionResult?.score ?: 0
    val total = result?.total ?: sessionResult?.total ?: 0
    val accuracyPct = (((result?.accuracy ?: sessionResult?.accuracy ?: 0.0) * 1000).roundToInt() / 10.0)
    val correct = result?.correct ?: sessionResult?.correct ?: 0
    val incorrect = result?.incorrect ?: sessionResult?.incorrect ?: 0
    val unanswered = result?.unanswered ?: sessionResult?.unanswered ?: 0
    val durationSec = result?.durationSeconds ?: sessionResult?.durationSeconds ?: 0

    StudyPanel(featured = true) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column {
                Text("$score / $total", style = MaterialTheme.typography.displaySmall)
                Text("${accuracyPct}%", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            result?.let { res ->
                val final = res.rankingStatus == "FINAL"
                StudyTag(
                    stringResource(if (final) R.string.rank_final else R.string.rank_provisional),
                    if (final) StudyTone.Success else StudyTone.Warning,
                )
            }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        ResultStatRow(stringResource(R.string.correct_answers), correct.toString())
        ResultStatRow(stringResource(R.string.incorrect_answers), incorrect.toString())
        ResultStatRow(stringResource(R.string.unanswered_questions), unanswered.toString())
        ResultStatRow(stringResource(R.string.time_used), "${durationSec}s")
        result?.rank?.let { rank ->
            ResultStatRow(stringResource(R.string.daily_rank), "#$rank")
        }
        result?.eventDate?.let { date ->
            ResultStatRow(stringResource(R.string.exam_date), date)
        }
    }

    StudyPanel {
        Text(stringResource(R.string.ranked_answers_hidden), color = MaterialTheme.colorScheme.onSurfaceVariant)
    }

    Action(stringResource(R.string.view_leaderboard), enabled, primary = true) {
        vm.openDailyExamLeaderboard(
            DailyExamLeaderboardRequest(
                grade = result?.grade ?: state.account?.schoolGrade,
                day = result?.eventDate,
            ),
        )
    }
    Action(stringResource(R.string.back_to_today), !state.busy, primary = false, click = vm::home)
}

@Composable
private fun ResultStatRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
internal fun DailyExamLeaderboardScreen(state: PracticeState, vm: PracticeViewModel) {
    val ui = state.dailyExam
    val request = ui.leaderboardRequest
    val board = ui.leaderboard
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    var refresh by remember { mutableIntStateOf(0) }

    LaunchedEffect(request, refresh) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                val keepPolling = vm.pollDailyExamLeaderboard()
                if (!keepPolling) break
                delay(15_000L)
            }
        }
    }

    StudyBanner {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            PracticeSymbol(PracticeIcon.Trophy)
            Title(stringResource(R.string.daily_leaderboard_title))
        }
        board?.let {
            Text(it.eventDate, color = ReedPalette.TextSecondary)
        }
    }

    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        SchoolGrade.entries.forEach { grade ->
            FilterChip(
                selected = (request.grade ?: state.account?.schoolGrade) == grade.wire,
                onClick = { vm.openDailyExamLeaderboard(request.copy(grade = grade.wire, offset = 0, near = false)) },
                label = { Text(stringResource(grade.label)) },
                modifier = Modifier.heightIn(min = ReedLayout.touch),
            )
        }
    }

    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        listOf(10, 50, 100).forEach { limit ->
            FilterChip(
                selected = request.limit == limit,
                onClick = { vm.openDailyExamLeaderboard(request.copy(limit = limit, offset = 0, near = false)) },
                label = { Text(stringResource(R.string.top_rank, limit)) },
                modifier = Modifier.heightIn(min = ReedLayout.touch),
            )
        }
    }

    AnimatedVisibility(ui.reconnecting) {
        StudyPanel(tone = StudyTone.Warning) {
            Text(stringResource(R.string.competition_reconnecting))
        }
    }

    if (board == null) {
        if (!ui.reconnecting) CircularProgressIndicator()
        Action(stringResource(R.string.reload), true) { refresh++ }
        return
    }

    val final = board.rankingStatus == "FINAL"
    StudyPanel(tone = StudyTone.Brand) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                board.me?.let { RankingAvatar(it.photoThumbnail, Modifier.size(40.dp)) }
                Column {
                    Text(
                        board.me?.let { stringResource(R.string.my_rank, it.rank) } ?: stringResource(R.string.no_rank),
                        style = MaterialTheme.typography.titleLarge,
                    )
                    StudyTag(
                        stringResource(if (final) R.string.rank_final else R.string.rank_provisional),
                        if (final) StudyTone.Success else StudyTone.Warning,
                    )
                }
            }
            board.me?.let {
                Column(horizontalAlignment = Alignment.End) {
                    Text("${it.score}", style = MaterialTheme.typography.titleLarge)
                    Text(stringResource(R.string.points), style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            SecondaryButton(onClick = { refresh++ }) { Text(stringResource(R.string.reload)) }
            SecondaryButton(
                enabled = board.me != null && !request.near,
                onClick = { vm.openDailyExamLeaderboard(request.copy(near = true, offset = 0)) },
            ) { Text(stringResource(R.string.around_me)) }
        }
    }

    if (board.rows.isEmpty()) {
        StudyPanel { Text(stringResource(R.string.no_verified_results)) }
    } else {
        val mapped = board.rows.map { row ->
            val comboLabel = SubjectCombination.fromWire(row.combination)?.let { stringResource(it.shortLabel) } ?: row.combination
            BoardRow(
                displayName = row.displayName,
                rank = row.rank,
                points = row.score,
                participation = 1,
                league = "$comboLabel • ${row.durationSeconds}s",
                isMe = row.isMe,
                photoThumbnail = row.photoThumbnail,
            )
        }
        LeaderboardStandings(mapped, stringResource(R.string.points), showPodium = !request.near && request.offset == 0)
    }

    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        board.previous?.let { prev ->
            SecondaryButton(onClick = { vm.openDailyExamLeaderboard(request.copy(offset = prev, near = false)) }) {
                Text(stringResource(R.string.previous_page))
            }
        }
        board.next?.let { next ->
            SecondaryButton(onClick = { vm.openDailyExamLeaderboard(request.copy(offset = next, near = false)) }) {
                Text(stringResource(R.string.next_page))
            }
        }
    }
}
