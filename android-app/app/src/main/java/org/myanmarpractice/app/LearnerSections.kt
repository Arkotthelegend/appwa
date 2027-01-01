package org.myanmarpractice.app

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PrimaryScrollableTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.MutableIntState
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

@Composable
internal fun LearnerSections(
    modifier: Modifier,
    @StringRes title: Int? = null,
    labels: List<Int> = emptyList(),
    @StringRes initialSection: Int = labels.firstOrNull() ?: 0,
    study: Boolean = false,
    enabled: Boolean = true,
    selection: MutableIntState? = null,
    isRefreshing: Boolean = false,
    onRefresh: (() -> Unit)? = null,
    content: @Composable ColumnScope.(Int) -> Unit,
) {
    if (labels.isEmpty()) {
        ScreenColumn(modifier, study, isRefreshing = isRefreshing, onRefresh = onRefresh) { content(0) }
        return
    }

    var selected by selection ?: rememberSaveable(initialSection) { mutableIntStateOf(initialSection) }
    val pages = rememberSaveableStateHolder()
    val activeSection = selected
    Column(modifier.fillMaxWidth()) {
        if (title != null) Text(stringResource(title), Modifier.semantics { heading() }
            .padding(horizontal = ReedLayout.inset, vertical = 6.dp),
            style = MaterialTheme.typography.titleLarge)
        PrimaryScrollableTabRow(selectedTabIndex = labels.indexOf(selected), edgePadding = 8.dp,
            containerColor = MaterialTheme.colorScheme.background) {
            labels.forEach { label ->
                Tab(selected = selected == label, onClick = { selected = label }, enabled = enabled,
                    text = { Text(stringResource(label)) })
            }
        }
        pages.SaveableStateProvider(activeSection) {
            ScreenColumn(Modifier.weight(1f), study, isRefreshing = isRefreshing, onRefresh = onRefresh) { content(activeSection) }
        }
    }
}

internal val ResultSections = listOf(R.string.section_summary, R.string.section_questions)

internal fun learnerSectionLabels(route: Screen) = when (route) {
    Screen.Results -> ResultSections
    Screen.OfflineLibrary -> listOf(R.string.section_downloaded, R.string.section_find_packs, R.string.section_manage)
    Screen.Support -> listOf(R.string.section_topics, R.string.section_new_request, R.string.section_requests)
    Screen.Progress -> listOf(R.string.section_summary, R.string.section_topics, R.string.section_results)
    Screen.CompetitionHub -> listOf(R.string.section_events, R.string.section_rankings)
    Screen.AccountAccess -> if (BuildConfig.KPAY_REFERENCE_SUBMISSION) listOf(R.string.section_access, R.string.section_kpay_payments) else emptyList()
    else -> emptyList()
}

internal fun learnerSectionTitle(route: Screen, mode: Mode?) = when (route) {
    Screen.Results -> if (mode == Mode.EXAM) R.string.exam_result else R.string.practice_result
    Screen.OfflineLibrary -> R.string.offline_library
    Screen.Support -> R.string.help
    Screen.Progress -> R.string.practice_progress
    Screen.CompetitionHub -> R.string.ranked_competitions
    Screen.CustomCompetitionDetail -> R.string.custom_competitions_title
    Screen.DailyExamDetails -> R.string.daily_exam_title
    Screen.DailyExamResult -> R.string.daily_exam_completed_title
    Screen.DailyExamLeaderboard -> R.string.daily_leaderboard_title
    Screen.CurriculumSetup -> R.string.learning_profile_title
    Screen.AccountAccess -> R.string.account_access.takeIf { BuildConfig.KPAY_REFERENCE_SUBMISSION }
    else -> null
}
