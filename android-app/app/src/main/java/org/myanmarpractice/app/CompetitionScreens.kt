package org.myanmarpractice.app

import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.ZoneId
import kotlin.math.roundToInt

@Composable
private fun phase(status: String) = when (status) {
    "SCHEDULED" -> stringResource(R.string.competition_scheduled)
    "ACTIVE" -> stringResource(R.string.competition_open)
    "FINALIZING" -> stringResource(R.string.competition_finalizing)
    "FINALIZED", "CLOSED" -> stringResource(R.string.competition_closed)
    "CANCELLED" -> stringResource(R.string.competition_cancelled)
    "IN_PROGRESS" -> stringResource(R.string.competition_in_progress)
    "VERIFIED" -> stringResource(R.string.review_approved)
    "INVALIDATED" -> stringResource(R.string.competition_invalidated)
    else -> stringResource(R.string.competition_none)
}
private fun signed(value: Int) = if (value > 0) "+$value" else value.toString()
private val yangonZone = ZoneId.of("Asia/Yangon")
private fun day(value: String) = Instant.parse(value).atZone(yangonZone).toLocalDate()

@Composable
internal fun CompetitionScreen(state: PracticeState, vm: PracticeViewModel) {
    when (state.screen) {
        Screen.CompetitionHub -> CompetitionHub(state, vm)
        Screen.CompetitionDetails -> CompetitionDetails(state, vm)
        Screen.CompetitionRules -> CompetitionRules(state.competitive.event)
        Screen.CompetitionBoard -> Leaderboard(state.competitive, vm)
        Screen.CompetitionProfile -> CompetitionProfile(state, vm)
        Screen.CompetitionRatings -> CompetitionHistory(state, vm, true)
        Screen.CompetitionHistory -> CompetitionHistory(state, vm, false)
        Screen.CompetitionResult -> RankedResult(state, vm)
        else -> Unit
    }
}

@Composable
private fun CompetitionHub(state: PracticeState, vm: PracticeViewModel) {
    val ui = state.competitive
    Title(stringResource(R.string.ranked_competitions))
    if (state.offline) Text(stringResource(R.string.competition_online_required))
    Action(stringResource(R.string.reload), !state.busy, click = vm::competitionHub)
    Section(stringResource(R.string.todays_competition))
    val today = ui.active
    if (today == null) Text(stringResource(R.string.no_current_competition))
    else {
        Text(today.title, style = MaterialTheme.typography.titleLarge)
        Text(phase(ui.entry?.status ?: today.status))
        if (ui.entry?.status == "VERIFIED") {
            Action(stringResource(R.string.todays_result), !state.busy && !state.offline) { vm.openCompetitionResult(today.id) }
        } else if (today.canEnter || ui.entry?.status == "IN_PROGRESS") {
            Action(if (ui.entry?.status == "IN_PROGRESS") stringResource(R.string.resume_competition) else stringResource(R.string.join_competition),
                !state.busy && !state.offline, primary = true) { vm.competitionDetails(today.id) }
        }
        Action(stringResource(R.string.competition_details), !state.busy && !state.offline, primary = true) { vm.competitionDetails(today.id) }
    }
    ui.upcoming?.let {
        Section(stringResource(R.string.upcoming_competition))
        Text("${it.title} · ${displayDate(it.startsAt)}")
        Action(stringResource(R.string.view_schedule), !state.busy && !state.offline) { vm.competitionDetails(it.id) }
    }
    Section(stringResource(R.string.my_ranks))
    Text(stringResource(R.string.rank_summary, ui.daily?.let { "#$it" } ?: "—", ui.weekly?.let { "#$it" } ?: "—"))
    ui.profile?.let { LeagueCard(it) }
    ui.profile?.recent?.firstOrNull()?.let { Text(stringResource(R.string.latest_rating_change, signed(it.delta))) }
    Action(stringResource(R.string.leaderboard), !state.busy) { vm.competitionBoard() }
    Action(stringResource(R.string.competition_profile), !state.busy, click = vm::competitionProfile)
    Action(stringResource(R.string.competition_history), !state.busy) { vm.competitionHistory(false) }
}

@Composable
private fun CompetitionDetails(state: PracticeState, vm: PracticeViewModel) {
    val event = state.competitive.event ?: return
    val entry = state.competitive.entry
    Title(event.title)
    Text("${event.subject.name} · ${phase(event.status)}")
    Text(stringResource(R.string.competition_starts, displayDate(event.startsAt)))
    Text(stringResource(R.string.competition_ends, displayDate(event.endsAt)))
    Text(stringResource(R.string.registration_closes, displayDate(event.registrationClosesAt)))
    Text(stringResource(R.string.question_count_duration, event.questionCount, event.durationSeconds / 60))
    Text(stringResource(R.string.competition_participants, event.participants, event.capacity))
    if (event.minimumCompletedPractice > 0) Text(stringResource(R.string.competition_minimum_practice, event.minimumCompletedPractice))
    Action(stringResource(R.string.rules), !state.busy, click = vm::competitionRules)
    if (entry?.status in listOf("VERIFIED", "INVALIDATED")) {
        Action(stringResource(R.string.view_result), !state.busy, primary = true) { vm.openCompetitionResult(event.id) }
    } else {
        val resume = entry?.status == "IN_PROGRESS"
        Action(if (resume) stringResource(R.string.resume_competition) else stringResource(R.string.join_competition),
            !state.busy && !state.offline && (event.canEnter || resume), primary = true) { vm.enterCompetition(event.id) }
    }
    Action(stringResource(R.string.event_leaderboard), !state.busy) { vm.competitionBoard(BoardRequest(eventId = event.id)) }
}

@Composable
private fun CompetitionRules(event: CompetitionEvent?) {
    Title(stringResource(R.string.competition_rules))
    Text(stringResource(R.string.competition_attempt_rules))
    Text(stringResource(R.string.competition_timer_rules))
    event?.scoring?.let { Text(stringResource(R.string.competition_scoring, signed(it.correct), signed(it.incorrect), signed(it.unanswered))) }
    Text(stringResource(R.string.competition_ranking_rules))
    Text(stringResource(R.string.competition_rating_rules))
}

@Composable
private fun Leaderboard(ui: CompetitionUi, vm: PracticeViewModel) {
    val owner = LocalLifecycleOwner.current
    val request = ui.boardRequest
    var refresh by remember(request) { mutableIntStateOf(0) }
    LaunchedEffect(owner, request, refresh) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                vm.pollCompetitionBoard(request)
                delay(20_000)
            }
        }
    }
    Title(stringResource(R.string.leaderboard))
    Chips(BoardKind.entries, { it == request.kind }, { stringResource(it.label) }, true) {
        vm.competitionBoard(BoardRequest(kind = it))
    }
    if (request.kind == BoardKind.ELO) {
        val seasons = ui.seasons.orEmpty()
        if (seasons.isNotEmpty()) {
            OptionDropdown(stringResource(R.string.ranking_season), seasons,
                { it.id == (request.seasonId ?: seasons.first().id) }, { it.name }) {
                vm.competitionBoard(request.copy(seasonId = it.id, offset = 0, near = false))
            }
        }
    }
    Chips(listOf(10, 50, 100), { it == request.limit }, { stringResource(R.string.top_rank, it) }, true) {
        vm.competitionBoard(request.copy(limit = it, offset = 0, near = false))
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SecondaryButton(onClick = { refresh++ }) { Text(stringResource(R.string.reload)) }
        SecondaryButton(enabled = ui.board?.me != null, onClick = {
            vm.competitionBoard(request.copy(near = true, offset = 0))
        }) { Text(stringResource(R.string.around_me)) }
    }
    if (ui.reconnecting) Reconnecting()
    val board = ui.board
    if (board == null && !ui.reconnecting) CircularProgressIndicator()
    if (board == null) return
    Text(board.title, style = MaterialTheme.typography.titleLarge)
    Text(phase(board.status))
    val week = board.startsAt?.let(::day)
    if (request.kind == BoardKind.WEEKLY && week != null) {
        Text(stringResource(R.string.week_date_range, week, week.plusDays(6)))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SecondaryButton(onClick = { vm.competitionBoard(request.copy(day = week.minusWeeks(1).toString(), offset = 0, near = false)) }) {
                Text(stringResource(R.string.previous_week))
            }
            SecondaryButton(enabled = day(board.serverNow) >= week.plusWeeks(1), onClick = {
                vm.competitionBoard(request.copy(day = week.plusWeeks(1).toString(), offset = 0, near = false))
            }) { Text(stringResource(R.string.next_week)) }
        }
    }
    Text(board.me?.let { stringResource(R.string.my_rank, it.rank) } ?: stringResource(R.string.no_rank))
    if (board.rows.isEmpty()) Text(stringResource(R.string.no_verified_results))
    val colors = MaterialTheme.colorScheme
    val pointUnit = if (request.kind == BoardKind.ELO) "Elo" else stringResource(R.string.points)
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        board.rows.forEach { row ->
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = MaterialTheme.shapes.medium,
                color = if (row.isMe) colors.tertiary else colors.surface,
                contentColor = if (row.isMe) colors.onTertiary else colors.onSurface,
            ) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("#${row.rank}", style = MaterialTheme.typography.labelLarge)
                    Column(Modifier.weight(1f)) {
                        Text(row.displayName + if (row.isMe) stringResource(R.string.leaderboard_self) else "",
                            style = MaterialTheme.typography.titleMedium)
                        Text(row.league ?: stringResource(R.string.verified_participation, row.participation),
                            style = MaterialTheme.typography.bodySmall)
                    }
                    Column(Modifier.widthIn(max = 96.dp), horizontalAlignment = Alignment.End) {
                        Text(row.points.toString(), style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.End)
                        Text(pointUnit, style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.End)
                    }
                }
            }
        }
    }
    board.previous?.let { Action(stringResource(R.string.previous_page), true) { vm.competitionBoard(request.copy(offset = it, near = false)) } }
    board.next?.let { Action(stringResource(R.string.next_page), true) { vm.competitionBoard(request.copy(offset = it, near = false)) } }
}

@Composable
internal fun LeagueCard(profile: CompetitiveProfile) {
    val league = profile.league ?: return
    val minimum = league.minimum ?: 0
    val progress = league.nextMinimum?.let { next ->
        val width = (next - minimum).coerceAtLeast(1)
        ((profile.rating ?: minimum) - minimum).toFloat().div(width).coerceIn(0f, 1f)
    } ?: 1f
    val colors = MaterialTheme.colorScheme
    GlassPanel {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Surface(shape = MaterialTheme.shapes.medium, color = colors.secondaryContainer,
                contentColor = colors.onSecondaryContainer) {
                PracticeSymbol(PracticeIcon.Trophy, Modifier.padding(10.dp).size(22.dp))
            }
            Text(league.name, style = MaterialTheme.typography.headlineSmall)
        }
        Text(stringResource(R.string.league_summary, profile.rating?.toString() ?: "—", league.tier, profile.ratedMatches),
            style = MaterialTheme.typography.bodyMedium)
        LinearProgressIndicator(progress = { progress }, modifier = Modifier.fillMaxWidth(),
            color = colors.primary, trackColor = colors.secondaryContainer)
        Text(if (league.next == null) stringResource(R.string.highest_league)
            else stringResource(R.string.next_league_points, league.next, league.pointsToNext),
            style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceVariant)
    }
}

@Composable
private fun CompetitionProfile(state: PracticeState, vm: PracticeViewModel) {
    Title(stringResource(R.string.competition_profile))
    val profile = state.competitive.profile
    if (profile?.season == null) Text(stringResource(R.string.no_seasons))
    else {
        Section(profile.season.name)
        LeagueCard(profile)
        Section(stringResource(R.string.latest_rating_history))
        profile.recent.forEach { Text("${it.event.title} · ${signed(it.delta)} → ${it.ratingAfter}") }
        Section(stringResource(R.string.achievements))
        if (profile.achievements.isEmpty()) Text(stringResource(R.string.no_achievements))
        profile.achievements.forEach { Text(achievement(it.code)) }
    }
    Action(stringResource(R.string.rating_history), !state.busy) { vm.competitionHistory(true) }
    Action(stringResource(R.string.competition_history), !state.busy) { vm.competitionHistory(false) }
}

@Composable
private fun achievement(code: String) = when (code) {
    "FIRST_COMPETITION" -> stringResource(R.string.achievement_first_finish)
    "THREE_COMPETITIONS" -> stringResource(R.string.achievement_three_finishes)
    "FIRST_WIN" -> stringResource(R.string.achievement_first_win)
    "SEVEN_DAY_STREAK" -> stringResource(R.string.achievement_seven_days)
    "GOLD", "DIAMOND", "MASTER" -> stringResource(R.string.achievement_reached_league, code.lowercase().replaceFirstChar { it.uppercase() })
    else -> code
}

@Composable
private fun CompetitionHistory(state: PracticeState, vm: PracticeViewModel, rating: Boolean) {
    Title(if (rating) stringResource(R.string.rating_history) else stringResource(R.string.competition_history))
    if (rating) {
        val page = state.competitive.ratings ?: return
        if (page.items.isEmpty()) Text(stringResource(R.string.no_rating_history))
        page.items.forEach {
            Text("${it.event.title} · ${signed(it.delta)} → ${it.ratingAfter}")
            Text(displayDate(it.createdAt))
            HorizontalDivider()
        }
        if (page.next != null) Action(stringResource(R.string.more), !state.busy) { vm.competitionHistory(true, true) }
    } else {
        val page = state.competitive.history ?: return
        if (page.items.isEmpty()) Text(stringResource(R.string.no_competition_history))
        page.items.forEach {
            Action("${it.event.title} · ${it.score?.let { score -> stringResource(R.string.score_points, score) } ?: phase(it.status)}", !state.busy) {
                if (it.status == "IN_PROGRESS") vm.competitionDetails(it.event.id) else vm.openCompetitionResult(it.event.id)
            }
        }
        if (page.next != null) Action(stringResource(R.string.more), !state.busy) { vm.competitionHistory(false, true) }
    }
}

@Composable
private fun RankedResult(state: PracticeState, vm: PracticeViewModel) {
    val ui = state.competitive
    val eventId = ui.resultEventId ?: return
    val owner = LocalLifecycleOwner.current
    var refresh by remember(eventId) { mutableIntStateOf(0) }
    LaunchedEffect(owner, eventId, refresh) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { vm.loadCompetitionResult(eventId) }
    }
    Title(stringResource(R.string.competition_result))
    if (ui.reconnecting) Reconnecting()
    val result = ui.result
    if (result == null) {
        if (!ui.reconnecting) CircularProgressIndicator()
    } else {
        val entry = result.entry
        val verified = entry.status == "VERIFIED"
        Section(result.event.title)
        Text(phase(entry.status))
        if (verified) {
            val correct = entry.correctCount ?: 0
            val answered = entry.answeredCount ?: 0
            val accuracy = if (answered == 0) 0 else (100.0 * correct / answered).roundToInt()
            Text(stringResource(R.string.competition_verified_result, entry.score?.toString() ?: "—",
                correct, answered - correct, result.event.questionCount - answered))
            Text(stringResource(R.string.competition_accuracy_duration, accuracy, (entry.durationMs ?: 0) / 1000))
            Text(result.rank?.let { stringResource(R.string.daily_rank_result, it, if (result.event.status == "FINALIZED") stringResource(R.string.rank_final) else stringResource(R.string.rank_provisional)) }
                ?: stringResource(R.string.result_no_rank))
        }
        Text(when (result.ratingStatus) {
            "RATED" -> result.ratingChange?.let { "Elo ${signed(it.delta)} · ${it.ratingBefore} → ${it.ratingAfter}" }.orEmpty()
            "PENDING" -> stringResource(R.string.rating_pending)
            else -> stringResource(R.string.rating_unchanged)
        })
        if (ui.profile?.season?.id == result.event.seasonId) LeagueCard(ui.profile)
        Text(stringResource(R.string.ranked_answers_hidden))
        Action(stringResource(R.string.event_leaderboard), true) { vm.competitionBoard(BoardRequest(eventId = eventId)) }
    }
    Action(stringResource(R.string.reload_result), !state.busy) { refresh++ }
}

@Composable
private fun Reconnecting() {
    Text(stringResource(R.string.competition_reconnecting),
        Modifier.semantics { liveRegion = LiveRegionMode.Polite })
}
