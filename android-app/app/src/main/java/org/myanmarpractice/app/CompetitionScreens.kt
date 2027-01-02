@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.border
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.time.Instant
import kotlin.math.roundToInt
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.minutes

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
private fun day(value: String) = Instant.parse(value).atZone(yangonZone).toLocalDate()

@Composable
private fun CompetitionHeading(title: String, icon: PracticeIcon = PracticeIcon.Trophy) {
    StudyBanner {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            PracticeSymbol(icon)
            Title(title)
        }
    }
}

@Composable
private fun CompetitionStatus(status: String) {
    val tone = when (status) {
        "ACTIVE", "VERIFIED" -> StudyTone.Slate
        "IN_PROGRESS", "FINALIZING" -> StudyTone.Warning
        "SCHEDULED" -> StudyTone.Brand
        "CANCELLED", "INVALIDATED" -> StudyTone.Error
        else -> StudyTone.Neutral
    }
    StudyTag(phase(status), tone)
}

@Composable
internal fun CompetitionScreen(state: PracticeState, vm: PracticeViewModel, section: Int) {
    when (state.screen) {
        Screen.CompetitionHub -> CompetitionHub(state, vm, section)
        Screen.CompetitionDetails -> CompetitionDetails(state, vm)
        Screen.CompetitionRules -> CompetitionRules(state.competitive.event)
        Screen.CompetitionBoard -> Leaderboard(state.competitive, vm)
        Screen.CompetitionProfile -> CompetitionProfile(state, vm)
        Screen.CompetitionRatings -> CompetitionHistory(state, vm, true)
        Screen.CompetitionHistory -> CompetitionHistory(state, vm, false)
        Screen.CompetitionResult -> RankedResult(state, vm)
        Screen.CustomCompetitionDetail -> CustomCompetitionDetailScreen(state, vm)
        Screen.DailyExamDetails -> DailyExamDetailsScreen(state, vm)
        Screen.DailyExamResult -> DailyExamResultScreen(state, vm)
        Screen.DailyExamLeaderboard -> DailyExamLeaderboardScreen(state, vm)
        else -> Unit
    }
}

@Composable
private fun CompetitionHub(state: PracticeState, vm: PracticeViewModel, section: Int) {
    val ui = state.competitive
    if (state.offline) StudyPanel(tone = StudyTone.Warning) {
        Text(stringResource(R.string.competition_online_required))
    }
    val enabled = !state.busy && !state.offline
    if (section == R.string.section_events) {
        DailyExamTodayCard(state, vm::openDailyExamDetails, vm::joinDailyExam, vm::openDailyExamLeaderboard)
        CustomCompetitionsSection(state, vm, enabled)
    } else {
        CompetitionRankingsSection(
            dailySummary = state.dailyExam.today,
            customRewards = state.customRewards,
            enabled = !state.busy,
            onOpenDailyLeaderboard = { vm.openDailyExamLeaderboard() },
            onOpenDailyHistory = vm::openDailyExamHistory,
        )
    }
    Action(stringResource(R.string.reload), !state.busy, click = vm::competitionHub)
}

@Composable
internal fun CompetitionRankingsSection(
    dailySummary: DailyExamSummary?,
    customRewards: List<CustomCompetitionReward>,
    enabled: Boolean,
    onOpenDailyLeaderboard: () -> Unit,
    onOpenDailyHistory: () -> Unit,
) {
    if (dailySummary?.hasParticipated == true) {
        StudyPanel {
            Section(stringResource(R.string.daily_exam_title))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                dailySummary.score?.let { score ->
                    Column {
                        Text(stringResource(R.string.daily_exam_your_score), style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("$score / ${dailySummary.questionCount}", style = MaterialTheme.typography.titleLarge)
                    }
                }
                when {
                    dailySummary.leaderboardReady == false -> {
                        StudyTag(stringResource(R.string.daily_exam_calculating_badge), StudyTone.Warning)
                    }
                    dailySummary.rank != null -> {
                        Column(horizontalAlignment = Alignment.End) {
                            Text(stringResource(R.string.daily_exam_your_rank), style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text("#${dailySummary.rank}", style = MaterialTheme.typography.titleLarge)
                        }
                    }
                }
            }
        }
    }
    StudyLink(stringResource(R.string.daily_leaderboard_title), enabled, onClick = onOpenDailyLeaderboard)
    if (customRewards.isNotEmpty()) {
        LearnerCustomAchievementsCard(customRewards)
    }
    StudyLink(stringResource(R.string.competition_history), enabled, tone = StudyTone.Neutral, onClick = onOpenDailyHistory)
}

@Composable
private fun RankTotal(label: String, rank: Int?) {
    val tint = StudyTone.Brand.colors()
    Surface(shape = MaterialTheme.shapes.medium, color = tint.fill, contentColor = tint.ink) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp).semantics(mergeDescendants = true) {}) {
            Text(label, style = MaterialTheme.typography.bodySmall)
            Text(rank?.let { "#$it" } ?: "—", style = MaterialTheme.typography.titleLarge)
        }
    }
}

@Composable
private fun CompetitionDetails(state: PracticeState, vm: PracticeViewModel) {
    val event = state.competitive.event ?: return
    val entry = state.competitive.entry
    val scheduled = event.format == "SCHEDULED_WINDOW"
    LaunchedEffect(event.id, event.serverNow, state.offline) {
        if (!scheduled || state.offline || event.status != "SCHEDULED") return@LaunchedEffect
        val serverNow = event.serverNow ?: return@LaunchedEffect
        val remaining = java.time.Duration.between(java.time.Instant.parse(serverNow), java.time.Instant.parse(event.startsAt))
            .toMillis().coerceAtLeast(0)
        delay(remaining + kotlin.random.Random.nextLong(250, 2_001))
        vm.competitionDetails(event.id, refresh = true)
    }
    StudyBanner {
        Title(event.title)
        Text(event.subject.name, color = studyBannerTint())
        CompetitionStatus(event.status)
    }
    CompetitionSchedule(event)
    StudyPanel {
        Text(stringResource(R.string.question_count_duration, event.questionCount, event.durationSeconds / 60))
        Text(stringResource(R.string.competition_participants, event.participants, event.capacity))
        if (event.minimumCompletedPractice > 0) {
            Text(stringResource(R.string.competition_minimum_practice, event.minimumCompletedPractice))
        }
    }
    if (entry?.status in listOf("VERIFIED", "INVALIDATED")) {
        Action(stringResource(R.string.view_result), !state.busy, primary = true) { vm.openCompetitionResult(event.id) }
    } else {
        val resume = entry?.status == "IN_PROGRESS"
        Action(if (resume) stringResource(R.string.resume_competition) else stringResource(R.string.join_competition),
            !state.busy && !state.offline && (event.canEnter || resume), primary = true) { vm.enterCompetition(event.id) }
    }
    StudyLink(stringResource(R.string.rules), !state.busy, tone = StudyTone.Neutral, onClick = vm::competitionRules)
    if (scheduled) StudyLink(stringResource(R.string.reload), !state.busy && !state.offline) {
        vm.competitionDetails(event.id, refresh = true)
    }
    StudyLink(stringResource(R.string.event_leaderboard), !state.busy) { vm.competitionBoard(BoardRequest(eventId = event.id)) }
}

@Composable
internal fun CompetitionSchedule(event: CompetitionEvent) {
    StudyPanel {
        Section(stringResource(R.string.competition_schedule))
        Text(stringResource(R.string.competition_starts, displayDate(event.startsAt)))
        Text(stringResource(R.string.competition_ends, displayDate(event.endsAt)))
        HorizontalDivider()
        Text(stringResource(R.string.registration_closes, displayDate(event.registrationClosesAt)))
        if (event.format == "SCHEDULED_WINDOW") Text(stringResource(R.string.scheduled_competition_access))
    }
}

@Composable
private fun CompetitionRules(event: CompetitionEvent?) {
    CompetitionHeading(stringResource(R.string.competition_rules), PracticeIcon.Notebook)
    StudyPanel {
        Text(stringResource(R.string.competition_attempt_rules))
        HorizontalDivider()
        Text(stringResource(R.string.competition_timer_rules))
    }
    StudyPanel(tone = StudyTone.Brand) {
        event?.scoring?.let {
            Text(stringResource(R.string.competition_scoring, signed(it.correct), signed(it.incorrect), signed(it.unanswered)),
                style = MaterialTheme.typography.titleSmall)
        }
        Text(stringResource(R.string.competition_ranking_rules))
        Text(stringResource(R.string.competition_rating_rules))
    }
}

@Composable
private fun Leaderboard(ui: CompetitionUi, vm: PracticeViewModel) {
    val owner = LocalLifecycleOwner.current
    val request = ui.boardRequest
    var refresh by remember(request) { mutableIntStateOf(0) }
    LaunchedEffect(owner, request, refresh) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            var consecutiveFailures = 0
            while (true) {
                val refreshed = vm.pollCompetitionBoard(request)
                if (refreshed || ++consecutiveFailures >= 3) {
                    consecutiveFailures = 0
                    delay(1.hours)
                } else {
                    delay(consecutiveFailures.minutes)
                }
            }
        }
    }
    val board = ui.board
    StudyBanner(primary = true, illustration = R.drawable.reed_3d_trophy) {
        Title(stringResource(R.string.leaderboard))
        if (board != null) {
            Text(board.title, color = studyBannerTint(), style = MaterialTheme.typography.bodyMedium)
            CompetitionStatus(board.status)
        }
    }
    StudyPanel {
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
        HorizontalDivider()
        Chips(listOf(10, 50, 100), { it == request.limit && !request.near }, { stringResource(R.string.top_rank, it) }, true) {
            vm.competitionBoard(request.copy(limit = it, offset = 0, near = false))
        }
    }
    AnimatedVisibility(ui.reconnecting) { Reconnecting() }
    if (board == null) {
        if (!ui.reconnecting) CircularProgressIndicator()
        StudyLoading(!ui.reconnecting)
        Action(stringResource(R.string.reload), true) { refresh++ }
        return
    }
    val week = board.startsAt?.let(::day)
    val pointUnit = if (request.kind == BoardKind.ELO) "Elo" else stringResource(R.string.points)
    StudyPanel(tone = StudyTone.Brand) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            board.me?.let { RankingAvatar(it.photoThumbnail, Modifier.size(40.dp)) }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(board.me?.let { stringResource(R.string.my_rank, it.rank) } ?: stringResource(R.string.no_rank),
                    style = MaterialTheme.typography.titleLarge)
                board.me?.league?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
            }
            board.me?.let {
                Column(horizontalAlignment = Alignment.End) {
                    Text(it.points.toString(), style = MaterialTheme.typography.titleLarge)
                    Text(pointUnit, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        if (request.kind == BoardKind.WEEKLY && week != null) {
            Text(stringResource(R.string.week_date_range, week, week.plusDays(6)))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                SecondaryButton(onClick = { vm.competitionBoard(request.copy(day = week.minusWeeks(1).toString(), offset = 0, near = false)) }) {
                    Text(stringResource(R.string.previous_week))
                }
                SecondaryButton(enabled = day(board.serverNow) >= week.plusWeeks(1), onClick = {
                    vm.competitionBoard(request.copy(day = week.plusWeeks(1).toString(), offset = 0, near = false))
                }) { Text(stringResource(R.string.next_week)) }
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            SecondaryButton(onClick = { refresh++ }) { Text(stringResource(R.string.reload)) }
            SecondaryButton(enabled = board.me != null && !request.near, onClick = {
                vm.competitionBoard(request.copy(near = true, offset = 0))
            }) { Text(stringResource(R.string.around_me)) }
        }
    }
    if (board.rows.isEmpty()) StudyPanel { Text(stringResource(R.string.no_verified_results)) }
    LeaderboardStandings(board.rows, pointUnit, showPodium = !request.near && request.offset == 0)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        board.previous?.let { offset ->
            SecondaryButton(onClick = { vm.competitionBoard(request.copy(offset = offset, near = false)) }) {
                Text(stringResource(R.string.previous_page))
            }
        }
        board.next?.let { offset ->
            SecondaryButton(onClick = { vm.competitionBoard(request.copy(offset = offset, near = false)) }) {
                Text(stringResource(R.string.next_page))
            }
        }
    }
}

@Composable
internal fun LeaderboardStandings(rows: List<BoardRow>, pointUnit: String, showPodium: Boolean) {
    val leaders = rows.take(3)
    val hasPodium = showPodium && leaders.isNotEmpty() && leaders.map { it.rank } == (1..leaders.size).toList()
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (hasPodium) {
            StudyPanel {
                Section(stringResource(R.string.leaderboard_podium))
                BoxWithConstraints(Modifier.fillMaxWidth()) {
                    if (maxWidth >= 260.dp * LocalDensity.current.fontScale.coerceAtLeast(1f)) {
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            for (index in listOf(1, 0, 2)) {
                                val place = Modifier.weight(1f)
                                val leader = leaders.getOrNull(index)
                                if (leader != null) PodiumPlace(leader, pointUnit, place) else Spacer(place)
                            }
                        }
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            leaders.forEach { RankedRow(it, pointUnit) }
                        }
                    }
                }
            }
        }
        val standings = if (hasPodium) rows.drop(leaders.size) else rows
        if (standings.isNotEmpty()) DividedList {
            standings.forEachIndexed { index, row ->
                if (index > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                RankedRow(row, pointUnit)
            }
        }
    }
}

@Composable
private fun PodiumPlace(row: BoardRow, pointUnit: String, modifier: Modifier) {
    val tone = when (row.rank) {
        1 -> StudyTone.Gold
        2 -> StudyTone.Slate
        else -> StudyTone.Bronze
    }
    val tint = tone.colors()
    val type = MaterialTheme.typography
    val colors = MaterialTheme.colorScheme
    val height = when (row.rank) {
        1 -> 144.dp
        2 -> 128.dp
        else -> 112.dp
    }
    val podiumModifier = modifier.semantics(mergeDescendants = true) {}
    Surface(
        modifier = podiumModifier,
        shape = MaterialTheme.shapes.small,
        color = tint.fill,
        contentColor = tint.ink,
        border = BorderStroke(if (row.isMe) 2.dp else 1.dp, tint.ink.copy(alpha = if (row.isMe) .68f else .25f)),
    ) {
        Column(Modifier.fillMaxWidth().heightIn(min = height).padding(horizontal = 6.dp, vertical = 9.dp),
            verticalArrangement = Arrangement.Bottom, horizontalAlignment = Alignment.CenterHorizontally) {
            RankingAvatar(row.photoThumbnail, Modifier.size(36.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                if (row.rank == 1) PracticeSymbol(PracticeIcon.Trophy, Modifier.size(16.dp))
                Text("#${row.rank}", style = type.titleMedium)
            }
            Text(row.displayName + if (row.isMe) stringResource(R.string.leaderboard_self) else "",
                style = type.labelLarge, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(row.points.toString(), style = type.titleLarge)
            Text(pointUnit, style = type.bodySmall)
        }
    }
}

@Composable
private fun RankedRow(row: BoardRow, pointUnit: String) {
    val colors = MaterialTheme.colorScheme
    val type = MaterialTheme.typography
    val personal = StudyTone.Brand.colors()
    val rowInk = if (row.isMe) personal.ink else colors.onSurface
    val rowModifier = Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}
    Surface(
        modifier = rowModifier,
        color = if (row.isMe) personal.fill else colors.surface,
        contentColor = rowInk,
    ) {
        Row(Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            RankingAvatar(row.photoThumbnail, Modifier.size(36.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    val rankTone = when (row.rank) {
                        1 -> StudyTone.Gold
                        2 -> StudyTone.Slate
                        3 -> StudyTone.Bronze
                        else -> StudyTone.Neutral
                    }
                    StudyTag("#${row.rank}", rankTone)
                    Text(row.displayName + if (row.isMe) stringResource(R.string.leaderboard_self) else "", style = type.titleMedium)
                }
                Text(row.league ?: stringResource(R.string.verified_participation, row.participation),
                    style = type.bodySmall, color = if (row.isMe) rowInk else colors.onSurfaceVariant)
            }
            Column(Modifier.weight(.4f), horizontalAlignment = Alignment.End) {
                Text(row.points.toString(), style = type.titleMedium, textAlign = TextAlign.End)
                Text(pointUnit, style = type.bodySmall, textAlign = TextAlign.End)
            }
        }
    }
}

@Composable
internal fun RankingAvatar(thumbnail: String?, modifier: Modifier) {
    // The API caps thumbnails at 8 KiB before base64 encoding.
    if (thumbnail == null || thumbnail.length > 10924) {
        ProfileAvatar(null, modifier)
        return
    }
    key(thumbnail) {
        val image by produceState<Bitmap?>(null) {
            value = withContext(Dispatchers.Default) {
                val bytes = try { Base64.decode(thumbnail, Base64.DEFAULT) } catch (_: IllegalArgumentException) { null }
                bytes?.let { BitmapFactory.decodeByteArray(it, 0, it.size) }
            }
        }
        ProfileAvatar(image, modifier)
    }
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
    StudyPanel {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Surface(shape = MaterialTheme.shapes.medium, color = colors.secondaryContainer,
                contentColor = colors.onSecondaryContainer) {
                PracticeSymbol(PracticeIcon.Trophy, Modifier.padding(10.dp).size(22.dp))
            }
            Text(league.name, style = MaterialTheme.typography.headlineSmall)
        }
        Text(stringResource(R.string.league_summary, profile.rating?.toString() ?: "—", league.tier, profile.ratedMatches),
            style = MaterialTheme.typography.bodyMedium)
        StudyProgressBar(progress)
        Text(if (league.next == null) stringResource(R.string.highest_league)
            else stringResource(R.string.next_league_points, league.next, league.pointsToNext),
            style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceVariant)
    }
}

@Composable
private fun CompetitionProfile(state: PracticeState, vm: PracticeViewModel) {
    CompetitionHeading(stringResource(R.string.competition_profile), PracticeIcon.Person)
    val profile = state.competitive.profile
    if (state.customRewards.isNotEmpty()) {
        LearnerCustomAchievementsCard(state.customRewards)
    }
    if (profile?.season == null) StudyPanel { Text(stringResource(R.string.no_seasons)) }
    else {
        Section(profile.season.name)
        LeagueCard(profile)
        if (profile.recent.isNotEmpty()) {
            Section(stringResource(R.string.latest_rating_history))
            profile.recent.forEach { RatingCard(it) }
        }
        StudyPanel {
            Section(stringResource(R.string.achievements))
            if (profile.achievements.isEmpty() && state.customRewards.isEmpty()) Text(stringResource(R.string.no_achievements))
            profile.achievements.forEach { earned ->
                val tone = if (earned.code == "SEVEN_DAY_STREAK") StudyTone.Special else StudyTone.Gold
                val (fill, ink) = tone.colors()
                Surface(shape = MaterialTheme.shapes.small, color = fill, contentColor = ink) {
                    Row(Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PracticeSymbol(PracticeIcon.Trophy, Modifier.size(20.dp))
                        Text(achievement(earned.code), style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }
    }
    StudyLink(stringResource(R.string.rating_history), !state.busy) { vm.competitionHistory(true) }
    StudyLink(stringResource(R.string.competition_history), !state.busy, tone = StudyTone.Neutral) { vm.competitionHistory(false) }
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
    CompetitionHeading(
        stringResource(if (rating) R.string.rating_history else R.string.competition_history),
        PracticeIcon.Review,
    )
    if (rating) {
        val page = state.competitive.ratings ?: return
        if (page.items.isEmpty()) StudyPanel { Text(stringResource(R.string.no_rating_history)) }
        page.items.forEach { RatingCard(it) }
        if (page.next != null) Action(stringResource(R.string.more), !state.busy) { vm.competitionHistory(true, true) }
    } else {
        DailyExamHistoryList(
            items = state.dailyExam.history,
            customRewards = state.customRewards,
            hasMore = state.dailyExam.nextHistory != null,
            enabled = !state.busy,
            onOpenResult = { eventDate -> vm.openDailyExamResult(eventDate, fromHistory = true) },
            onLoadMore = { vm.loadDailyExamHistory(more = true) },
        )
    }
}

@Composable
internal fun DailyExamHistoryList(
    items: List<DailyExamHistoryItem>,
    customRewards: List<CustomCompetitionReward>,
    hasMore: Boolean,
    enabled: Boolean,
    onOpenResult: (String) -> Unit,
    onLoadMore: () -> Unit,
) {
    if (customRewards.isNotEmpty()) {
        LearnerCustomAchievementsCard(customRewards)
    }
    if (items.isEmpty() && customRewards.isEmpty()) {
        StudyPanel { Text(stringResource(R.string.no_competition_history)) }
        return
    }
    items.forEach { item ->
        val subtitle = curriculumSubtitle(item.grade, item.combination)
        val scoreLabel = item.score?.let { "$it / ${item.maxScore}" } ?: phase(item.status)
        val title = if (subtitle != null) "${item.eventDate} · $subtitle" else item.eventDate
        if (item.score != null) {
            Surface(
                onClick = { onOpenResult(item.eventDate) },
                enabled = enabled,
                modifier = Modifier.fillMaxWidth(),
                shape = MaterialTheme.shapes.large,
                color = MaterialTheme.colorScheme.surface,
                border = panelEdge(),
            ) {
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(title, style = MaterialTheme.typography.titleSmall)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(scoreLabel, style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant)
                            item.rank?.let { rank ->
                                val isFinal = item.rankingStatus == "FINAL"
                                StudyTag(
                                    "#$rank · ${stringResource(if (isFinal) R.string.rank_final else R.string.rank_provisional)}",
                                    if (isFinal) StudyTone.Success else StudyTone.Warning,
                                )
                            }
                        }
                    }
                    NavigationChevron()
                }
            }
        } else {
            StudyPanel {
                Text(title, style = MaterialTheme.typography.titleSmall)
                Text(scoreLabel, style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
    if (hasMore) {
        Action(stringResource(R.string.more), enabled, click = onLoadMore)
    }
}

@Composable
private fun RatingCard(record: RatingRecord) {
    val tone = when {
        record.delta > 0 -> StudyTone.Slate
        record.delta < 0 -> StudyTone.Error
        else -> StudyTone.Neutral
    }
    StudyPanel {
        Text(record.event.title, style = MaterialTheme.typography.titleSmall)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            StudyTag(stringResource(R.string.rating_record, signed(record.delta), record.ratingAfter), tone)
            Text(displayDate(record.createdAt), style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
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
    CompetitionHeading(stringResource(R.string.competition_result))
    AnimatedVisibility(ui.reconnecting) { Reconnecting() }
    val result = ui.result
    if (result == null) {
        if (!ui.reconnecting) CircularProgressIndicator()
        StudyLoading(!ui.reconnecting)
    } else {
        val entry = result.entry
        val verified = entry.status == "VERIFIED"
        StudyPanel {
            Section(result.event.title)
            CompetitionStatus(entry.status)
            if (verified) {
                val correct = entry.correctCount ?: 0
                val answered = entry.answeredCount ?: 0
                val accuracy = if (answered == 0) 0 else (100.0 * correct / answered).roundToInt()
                entry.score?.let { score ->
                    Text(stringResource(R.string.score_points, score), style = MaterialTheme.typography.headlineMedium)
                }
                Text(stringResource(R.string.overall_answer_counts, answered, correct, answered - correct))
                Text(stringResource(R.string.competition_unanswered_count, result.event.questionCount - answered))
                Text(stringResource(R.string.competition_accuracy_duration, accuracy, (entry.durationMs ?: 0) / 1000))
                StudyTag(result.rank?.let {
                    val rankStatus = if (result.event.status == "FINALIZED") R.string.rank_final else R.string.rank_provisional
                    stringResource(R.string.daily_rank_result, it, stringResource(rankStatus))
                } ?: stringResource(R.string.result_no_rank), StudyTone.Brand)
            }
            HorizontalDivider()
            Text(when (result.ratingStatus) {
                "RATED" -> result.ratingChange?.let { "Elo ${signed(it.delta)} · ${it.ratingBefore} → ${it.ratingAfter}" }.orEmpty()
                "PENDING" -> stringResource(R.string.rating_pending)
                else -> stringResource(R.string.rating_unchanged)
            })
        }
        if (ui.profile?.season?.id == result.event.seasonId) LeagueCard(ui.profile)
        Text(stringResource(R.string.ranked_answers_hidden), style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
        StudyLink(stringResource(R.string.event_leaderboard), true) { vm.competitionBoard(BoardRequest(eventId = eventId)) }
    }
    Action(stringResource(R.string.reload_result), !state.busy) { refresh++ }
}

@Composable
private fun Reconnecting() {
    StudyPanel(tone = StudyTone.Warning, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
        Text(stringResource(R.string.competition_reconnecting))
    }
}
