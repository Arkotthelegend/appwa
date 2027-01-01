@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.SystemClock
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.progressSemantics
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ColorScheme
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
import androidx.compose.runtime.State
import androidx.compose.runtime.derivedStateOf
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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import java.util.Locale
import kotlin.math.roundToInt
import kotlinx.coroutines.delay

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

internal val AccountSections = listOf(R.string.section_profile, R.string.section_settings, R.string.section_support)

@Composable
internal fun LearningHome(
    state: PracticeState,
    vm: PracticeViewModel,
    tab: HomeTab,
    section: Int,
    soundsEnabled: Boolean,
    setSoundsEnabled: (Boolean) -> Unit,
) {
    when (tab) {
        HomeTab.Today -> TodayScreen(state, vm)
        HomeTab.Study -> StudyMenu(!state.busy, { vm.collection(review = it) }, vm::progress,
            { vm.history() }, vm::offlineLibrary, vm::competitionHub)
        HomeTab.Past -> {
            StudyBanner(illustration = R.drawable.reed_3d_review) {
                Title(stringResource(R.string.past_title))
                Text(stringResource(R.string.past_intro), color = studyBannerTint())
            }
            if (!state.offline) {
                LaunchedEffect(state.busy, state.account?.id, state.pastSubjects) {
                    if (!state.busy && state.error == null && state.pastSubjects == null && state.screen == Screen.Home) {
                        vm.loadPastSubjects()
                    }
                }
                state.pastSubjects?.let { subjects ->
                    if (subjects.isEmpty()) Text(stringResource(R.string.no_published_questions))
                    else Section(stringResource(R.string.choose_subject))
                    SubjectGrid(subjects, !state.busy) { vm.topics(it, past = true) }
                }
            }
            Action(stringResource(R.string.practice_offline), !state.busy, click = vm::pastLibrary)
        }
        HomeTab.Notes -> NotesMenu(
            openGrammar = vm::openGrammarTopics,
            openMyanmar = { vm.openMyanmarNotes() },
            openSubject = { vm.openSubjectNotes(it) },
            openCustomSubject = { vm.openCustomSubjectNotes(it) },
        )
        HomeTab.Account -> {
            var confirmSignOut by rememberSaveable { mutableStateOf(false) }
            var confirmDelete by rememberSaveable { mutableStateOf(false) }
            var deleteAcknowledged by rememberSaveable { mutableStateOf(false) }
            when (section) {
                R.string.section_profile -> {
                    LearnerProfile(state, vm)
                    val premiumAction = when {
                        state.access?.access == "PREMIUM" -> R.string.view_premium_plan
                        BuildConfig.KPAY_REFERENCE_SUBMISSION && !state.offline && state.access != null -> R.string.buy_premium
                        else -> R.string.account_access
                    }
                    if (premiumAction == R.string.buy_premium) {
                        BuyPremiumCard(!state.busy, vm::accountAccess)
                    } else {
                        FeaturedLink(HomeLink(premiumAction, R.drawable.reed_3d_key, vm::accountAccess), !state.busy)
                    }
                    HomeLinks(!state.busy, listOf(
                        HomeLink(R.string.daily_leaderboard_title, R.drawable.reed_3d_daily_leaderboard) { vm.openDailyExamLeaderboard() },
                        HomeLink(R.string.leaderboard, R.drawable.reed_3d_trophy) { vm.competitionBoard(fromAccount = true) },
                    ))
                }
                R.string.section_settings -> AccountSettingsCard(
                    soundsEnabled = soundsEnabled,
                    onSoundsChange = setSoundsEnabled,
                    busy = state.busy,
                    offline = state.offline,
                    appUpdate = state.appUpdate,
                    onCheckUpdateClick = { vm.checkAppUpdate(manual = true) },
                    onSignOutClick = { confirmSignOut = true },
                    onDeleteAccountClick = {
                        deleteAcknowledged = false
                        confirmDelete = true
                    },
                )
                R.string.section_support -> {
                    val chatLanguage = if (usesMyanmarLayout()) "my" else "en"
                    SupportChatEntry(enabled = !state.busy) { vm.openSupportChat(chatLanguage, fromAccount = true) }
                    HomeLinks(!state.busy, listOf(
                        HomeLink(R.string.help, R.drawable.reed_chat_mascot, vm::support),
                        HomeLink(R.string.my_reports, R.drawable.reed_3d_books) { vm.reports() },
                    ))
                }
            }
            if (confirmSignOut) {
                StudyDialog(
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
            if (confirmDelete) {
                StudyDialog(
                    onDismissRequest = { confirmDelete = false },
                    title = { Text(stringResource(R.string.delete_account_confirm_title)) },
                    text = {
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text(stringResource(R.string.delete_account_confirm_body))
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .toggleable(
                                        value = deleteAcknowledged,
                                        role = Role.Checkbox,
                                        onValueChange = { deleteAcknowledged = it },
                                    ),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Checkbox(checked = deleteAcknowledged, onCheckedChange = null)
                                Text(
                                    stringResource(R.string.delete_account_confirm_checkbox),
                                    style = MaterialTheme.typography.bodySmall,
                                )
                            }
                        }
                    },
                    confirmButton = {
                        TextButton(
                            enabled = deleteAcknowledged && !state.busy && !state.offline,
                            onClick = {
                                confirmDelete = false
                                vm.deleteAccount()
                            },
                        ) {
                            Text(
                                stringResource(R.string.delete_account_confirm_action),
                                color = MaterialTheme.colorScheme.error,
                            )
                        }
                    },
                    dismissButton = {
                        TextButton(onClick = { confirmDelete = false }) {
                            Text(stringResource(R.string.cancel))
                        }
                    },
                )
            }
        }
    }
}

internal fun legalUrl(path: String): String? {
    val base = BuildConfig.API_URL
    if (base.isBlank() || base == "https://unconfigured.invalid/") return null
    return base.trimEnd('/') + "/" + path.trimStart('/')
}

internal fun openExternalUrl(context: Context, url: String) {
    runCatching {
        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
    }
}

@Composable
private fun AccountSettingsCard(
    soundsEnabled: Boolean,
    onSoundsChange: (Boolean) -> Unit,
    busy: Boolean,
    offline: Boolean,
    appUpdate: AppUpdateUi,
    onCheckUpdateClick: () -> Unit,
    onSignOutClick: () -> Unit,
    onDeleteAccountClick: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val context = LocalContext.current
    val privacyUrl = legalUrl("legal/privacy")
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.extraLarge,
        color = colors.surface,
        border = panelEdge(),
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
            if (BuildConfig.IN_APP_APK_UPDATE) {
                HorizontalDivider(
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 2.dp),
                    color = colors.outlineVariant.copy(alpha = 0.35f),
                )
                Column(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 52.dp)
                            .clip(MaterialTheme.shapes.medium)
                            .clickable(
                                enabled = appUpdate.status != AppUpdateStatus.CHECKING &&
                                    appUpdate.status != AppUpdateStatus.DOWNLOADING,
                                role = Role.Button,
                                onClick = onCheckUpdateClick,
                            )
                            .padding(horizontal = 16.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.app_update_check),
                                style = MaterialTheme.typography.bodyLarge,
                                color = colors.onSurface,
                            )
                            Text(
                                text = "v${BuildConfig.VERSION_NAME}",
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.onSurfaceVariant,
                            )
                        }
                        NavigationChevron()
                    }
                    val updateNote = when (appUpdate.status) {
                        AppUpdateStatus.CHECKING -> stringResource(R.string.app_update_checking)
                        AppUpdateStatus.UP_TO_DATE -> stringResource(R.string.app_update_up_to_date)
                        AppUpdateStatus.ERROR -> appUpdate.error?.let { stringResource(it) }
                        else -> null
                    }
                    if (updateNote != null && appUpdate.available == null) {
                        Text(
                            text = updateNote,
                            style = MaterialTheme.typography.bodySmall,
                            color = if (appUpdate.status == AppUpdateStatus.ERROR) colors.error else colors.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 2.dp),
                        )
                    }
                }
            }
            if (privacyUrl != null) {
                HorizontalDivider(
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 2.dp),
                    color = colors.outlineVariant.copy(alpha = 0.35f),
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 52.dp)
                        .clip(MaterialTheme.shapes.medium)
                        .clickable(role = Role.Button) { openExternalUrl(context, privacyUrl) }
                        .padding(horizontal = 16.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Text(
                        text = stringResource(R.string.privacy_policy),
                        style = MaterialTheme.typography.bodyLarge,
                        color = colors.onSurface,
                        modifier = Modifier.weight(1f),
                    )
                    NavigationChevron()
                }
            }
            HorizontalDivider(
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 2.dp),
                color = colors.outlineVariant.copy(alpha = 0.35f),
            )
            Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 52.dp)
                        .clip(MaterialTheme.shapes.medium)
                        .clickable(
                            enabled = !busy && !offline,
                            role = Role.Button,
                            onClick = onDeleteAccountClick,
                        )
                        .padding(horizontal = 16.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Text(
                        text = stringResource(R.string.delete_account),
                        style = MaterialTheme.typography.bodyLarge,
                        color = if (!busy && !offline) colors.error else colors.onSurfaceVariant,
                        modifier = Modifier.weight(1f),
                    )
                    NavigationChevron(color = (if (!busy && !offline) colors.error else colors.onSurfaceVariant).copy(alpha = 0.7f))
                }
                if (offline) {
                    Text(
                        text = stringResource(R.string.delete_account_online_required),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 2.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun TodayScreen(state: PracticeState, vm: PracticeViewModel) {
    if (state.error != null && !state.canRetry) Action(stringResource(R.string.reload_home), !state.busy, click = vm::home)
    if (state.offline) StudyPanel(tone = StudyTone.Warning) {
        Text(stringResource(R.string.home_offline_message))
    }
    TodayPracticeActions(state, vm::subjects, vm::resumeExam, vm::offlineLibrary) {
        DailyExamTodayCard(state, vm::openDailyExamDetails, vm::joinDailyExam, vm::openDailyExamLeaderboard, vm::home)
    }
}

@Composable
internal fun TodayPracticeActions(
    state: PracticeState,
    startSession: (Mode) -> Unit,
    resumeExam: () -> Unit,
    openOfflineLibrary: () -> Unit,
    daily: @Composable () -> Unit = {},
) {
    val online = !state.offline
    val exam = state.activeExam?.let {
        val title = stringResource(if (it.result == null) R.string.resume_exam else R.string.latest_exam_result)
        val label = if (online) title else stringResource(R.string.today_connection_required, title)
        TodayAction(label, PracticeIcon.Timer, enabled = online) { resumeExam() }
    }
    val offline = if (!online) TodayAction(stringResource(R.string.offline_library), PracticeIcon.Download, open = openOfflineLibrary) else null
    val primary = when {
        state.offline && offline != null -> offline
        exam != null && state.activeExam?.result == null -> exam
        else -> null
    }
    daily()
    TodayPracticeCard(state.summary, primary, state.busy)
    ChooseSubjectCard(enabled = online && !state.busy && !state.curriculumSaving) { startSession(Mode.PRACTICE) }
    val otherActions = listOfNotNull(exam, offline).filter { it !== primary }
    if (otherActions.isNotEmpty()) DividedList {
        otherActions.forEachIndexed { index, action ->
            if (index > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Row(
                Modifier.fillMaxWidth().heightIn(min = ReedLayout.actionHeight)
                    .clickable(enabled = !state.busy && action.enabled, role = Role.Button, onClick = action.open)
                    .padding(horizontal = ReedLayout.cardPadding, vertical = ReedLayout.groupGap),
                horizontalArrangement = Arrangement.spacedBy(ReedLayout.groupGap),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                val colors = MaterialTheme.colorScheme
                val ink = if (action.enabled && !state.busy) colors.onSurface else colors.onSurfaceVariant
                CompositionLocalProvider(LocalContentColor provides ink) {
                    PracticeSymbol(action.icon)
                    Text(action.label, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                    NavigationChevron()
                }
            }
        }
    }
    TimedExamButton(enabled = online && !state.busy) { startSession(Mode.EXAM) }
}

internal data class ChooseSubjectCardColors(
    val gradientStart: Color,
    val gradientEnd: Color,
    val border: Color,
    val title: Color,
    val pillContainer: Color,
    val pillContent: Color,
)

internal fun ColorScheme.chooseSubjectCardColors(): ChooseSubjectCardColors = if (isReedDark) {
    ChooseSubjectCardColors(
        gradientStart = ReedPalette.SurfaceContainer,
        gradientEnd = ReedPalette.PrimaryContainer,
        border = ReedPalette.DarkPrimary,
        title = ReedPalette.TextPrimary,
        pillContainer = ReedPalette.DarkPrimary,
        pillContent = ReedPalette.OnPrimary,
    )
} else {
    ChooseSubjectCardColors(
        gradientStart = ReedPalette.Paper,
        gradientEnd = ReedPalette.LightPrimaryContainer,
        border = ReedPalette.Primary,
        title = ReedPalette.OnPrimary,
        pillContainer = ReedPalette.Primary,
        pillContent = ReedPalette.OnPrimary,
    )
}

@Composable
private fun ChooseSubjectCard(enabled: Boolean, start: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val card = colors.chooseSubjectCardColors()
    val wash = if (enabled) {
        Modifier.background(Brush.horizontalGradient(listOf(card.gradientStart, card.gradientEnd)))
    } else Modifier
    val pillContainer = if (enabled) card.pillContainer else colors.surfaceContainerHighest
    val pillContent = if (enabled) card.pillContent else colors.onSurfaceVariant
    Surface(
        onClick = start,
        enabled = enabled,
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.extraLarge,
        color = if (enabled) card.gradientStart else colors.surface,
        contentColor = if (enabled) card.title else colors.onSurfaceVariant,
        border = if (enabled) BorderStroke(1.5.dp, card.border) else panelEdge(),
    ) {
        Row(
            Modifier.fillMaxWidth().then(wash).padding(ReedLayout.inset),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    stringResource(R.string.choose_subject),
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = if (enabled) card.title else colors.onSurfaceVariant,
                )
                Surface(
                    shape = CircleShape,
                    color = pillContainer,
                    contentColor = pillContent,
                ) {
                    Row(
                        Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        PracticeSymbol(PracticeIcon.Notebook, Modifier.size(16.dp))
                        Text(
                            stringResource(R.string.regular_practice),
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold,
                        )
                        NavigationChevron(color = pillContent)
                    }
                }
            }
            Image(
                painterResource(R.drawable.reed_3d_books),
                contentDescription = null,
                modifier = Modifier.size(64.dp).alpha(if (enabled) 1f else .45f),
            )
        }
    }
}

@Composable
private fun TimedExamButton(enabled: Boolean, start: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val wash = if (enabled) {
        Modifier.background(Brush.horizontalGradient(listOf(Color.Transparent, colors.todayCardWash())))
    } else Modifier
    Surface(
        onClick = start, enabled = enabled, modifier = Modifier.fillMaxWidth(),
        color = colors.surface,
        contentColor = if (enabled) colors.onSurface else colors.onSurfaceVariant,
        shape = MaterialTheme.shapes.extraLarge,
        border = panelEdge(),
    ) {
        Row(
            wash.padding(horizontal = ReedLayout.inset, vertical = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Image(
                painterResource(R.drawable.reed_3d_stopwatch), contentDescription = null,
                modifier = Modifier.size(52.dp).alpha(if (enabled) 1f else .45f),
            )
            Text(stringResource(R.string.timed_exam), Modifier.weight(1f),
                style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            Surface(
                shape = CircleShape,
                color = if (enabled) colors.primaryContainer else colors.surfaceContainerHighest,
                contentColor = if (enabled) colors.onPrimaryContainer else colors.onSurfaceVariant,
            ) {
                PracticeSymbol(PracticeIcon.Play, Modifier.padding(8.dp), emphasized = true)
            }
        }
    }
}

private data class TodayAction(val label: String, val icon: PracticeIcon, val enabled: Boolean = true, val open: () -> Unit)

@Composable
private fun TodayPracticeCard(summary: LearningSummary?, primary: TodayAction?, busy: Boolean) {
    var show by rememberSaveable { mutableStateOf(false) }
    val colors = MaterialTheme.colorScheme
    Surface(
        modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.extraLarge,
        color = colors.surface, border = panelEdge(),
    ) {
        Column(
            Modifier.background(Brush.horizontalGradient(listOf(Color.Transparent, colors.todayCardWash()))),
        ) {
            val stats = if (summary == null) Modifier else Modifier.clickable(role = Role.Button) { show = true }
            Row(
                Modifier.fillMaxWidth().then(stats).padding(start = ReedLayout.inset, end = 10.dp),
                verticalAlignment = Alignment.Bottom,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Column(
                    Modifier.weight(1f).align(Alignment.CenterVertically).padding(vertical = ReedLayout.inset),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        stringResource(R.string.todays_practice), Modifier.semantics { heading() },
                        style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold,
                    )
                    if (summary != null) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(stringResource(R.string.daily_stats), Modifier.weight(1f, fill = false),
                                style = MaterialTheme.typography.labelLarge, color = colors.primary)
                            NavigationChevron(color = colors.primary)
                        }
                    }
                }
                val glowCenter = colors.primaryFixed.copy(alpha = if (colors.isReedDark) .26f else .42f)
                Box(
                    Modifier.padding(top = 8.dp).size(width = 96.dp, height = 84.dp).drawBehind {
                        drawCircle(
                            brush = Brush.radialGradient(
                                colors = listOf(glowCenter, Color.Transparent),
                                center = center,
                                radius = size.maxDimension * .55f,
                            ),
                        )
                    },
                ) {
                    Image(
                        painterResource(R.drawable.reed_today_mascot),
                        contentDescription = null,
                        modifier = Modifier.fillMaxSize(),
                        contentScale = ContentScale.Fit,
                        alignment = Alignment.BottomCenter,
                    )
                }
            }
            if (primary != null) {
                Box(Modifier.padding(start = ReedLayout.inset, end = ReedLayout.inset, top = 8.dp, bottom = ReedLayout.inset)) {
                    Action(primary.label, !busy && primary.enabled, primary = true, icon = primary.icon, click = primary.open)
                }
            }
        }
    }
    if (summary == null) return
    if (show) StudyDialog(onDismissRequest = { show = false },
        title = { Text(stringResource(R.string.todays_practice)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                val n = summary.todayAnswered
                val correct = summary.todayCorrect
                if (correct != null) {
                    Text(stringResource(R.string.overall_answer_counts, n, correct, n - correct))
                    if (n > 0) Text(stringResource(R.string.profile_accuracy) + " · " + (100.0 * correct / n).roundToInt() + "%")
                } else Text(stringResource(R.string.daily_total, n))
                if (summary.studyStreak > 0) Text(stringResource(R.string.study_streak_days, summary.studyStreak))
                Text(stringResource(R.string.daily_scope), style = MaterialTheme.typography.bodySmall)
            }
        },
        confirmButton = { TextButton(onClick = { show = false }) { Text(stringResource(R.string.close)) } })
}

@Composable
internal fun StudyMenu(
    enabled: Boolean,
    openCollection: (Boolean) -> Unit,
    openProgress: () -> Unit,
    openHistory: () -> Unit,
    openLibrary: () -> Unit,
    openCompetitions: () -> Unit,
) {
    Title(stringResource(R.string.study_tools))
    HomeLinks(enabled, listOf(
        HomeLink(R.string.review_wrong_answers, R.drawable.reed_3d_review) { openCollection(true) },
        HomeLink(R.string.bookmarked_questions, R.drawable.reed_3d_bookmark) { openCollection(false) },
        HomeLink(R.string.practice_progress, R.drawable.reed_3d_progress, openProgress),
        HomeLink(R.string.history, R.drawable.reed_3d_history, openHistory),
        HomeLink(R.string.offline_library, R.drawable.reed_3d_download, openLibrary),
    ))
    Surface(
        onClick = openCompetitions, enabled = enabled, modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.extraLarge, border = panelEdge(),
    ) {
        Column {
            CompetitionCardHeader(stringResource(R.string.ranked_competitions), R.drawable.reed_3d_trophy)
            Row(
                Modifier.fillMaxWidth().padding(horizontal = ReedLayout.inset, vertical = ReedLayout.cardPadding),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    "${stringResource(R.string.section_events)} \u2022 ${stringResource(R.string.section_rankings)}",
                    Modifier.weight(1f), style = MaterialTheme.typography.titleMedium,
                )
                NavigationChevron()
            }
        }
    }
}

internal data class PremiumCardColors(
    val gradientStart: Color,
    val gradientEnd: Color,
    val border: Color,
    val title: Color,
    val body: Color,
    val actionContainer: Color,
    val actionContent: Color,
)

internal fun ColorScheme.buyPremiumCardColors(): PremiumCardColors = if (isReedDark) {
    PremiumCardColors(
        gradientStart = ReedPalette.SurfaceElevated,
        gradientEnd = ReedPalette.Background,
        border = ReedPalette.Primary,
        title = ReedPalette.DarkPrimary,
        body = ReedPalette.TextPrimary,
        actionContainer = ReedPalette.DarkPrimary,
        actionContent = ReedPalette.OnPrimary,
    )
} else {
    PremiumCardColors(
        gradientStart = ReedPalette.Paper,
        gradientEnd = ReedPalette.LightPrimaryContainer,
        border = ReedPalette.Primary,
        title = ReedPalette.LightPrimary,
        body = onSurface,
        actionContainer = ReedPalette.Primary,
        actionContent = ReedPalette.OnPrimary,
    )
}

@Composable
internal fun BuyPremiumCard(enabled: Boolean, open: () -> Unit) {
    val card = MaterialTheme.colorScheme.buyPremiumCardColors()
    Surface(
        onClick = open, enabled = enabled, modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.extraLarge, border = BorderStroke(1.dp, card.border),
        color = card.gradientStart, contentColor = card.body,
    ) {
        Column(
            Modifier.background(Brush.linearGradient(listOf(card.gradientStart, card.gradientEnd)))
                .padding(ReedLayout.inset),
            verticalArrangement = Arrangement.spacedBy(ReedLayout.cardPadding),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(ReedLayout.cardPadding)) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(ReedLayout.gap)) {
                    Text(stringResource(R.string.upgrade_premium), style = MaterialTheme.typography.titleLarge,
                        color = card.title)
                    Text(stringResource(R.string.premium_all_chapters), style = MaterialTheme.typography.bodyMedium,
                        color = card.body)
                }
                Image(painterResource(R.drawable.reed_3d_crown), contentDescription = null,
                    modifier = Modifier.size(if (LocalDensity.current.fontScale > 1.3f) 52.dp else 88.dp))
            }
            Surface(color = card.actionContainer, contentColor = card.actionContent,
                shape = MaterialTheme.shapes.large) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.buy_premium), Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                    NavigationChevron(color = card.actionContent)
                }
            }
        }
    }
}

@Composable
private fun FeaturedLink(link: HomeLink, enabled: Boolean) {
    val tint = StudyTone.Gold.colors()
    Surface(
        onClick = link.open, enabled = enabled, modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.large, color = tint.fill, contentColor = tint.ink,
        border = BorderStroke(1.dp, tint.ink.copy(alpha = .42f)),
    ) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            Image(painterResource(link.illustration), contentDescription = null, modifier = Modifier.size(56.dp))
            Text(stringResource(link.label), Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
            NavigationChevron()
        }
    }
}

private data class HomeLink(@get:StringRes val label: Int, @get:DrawableRes val illustration: Int, val open: () -> Unit)

@Composable
private fun HomeLinks(enabled: Boolean, links: List<HomeLink>) {
    DividedList {
        links.forEachIndexed { index, link ->
            if (index > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            HomeLinkRow(link, enabled)
        }
    }
}

@Composable
private fun HomeLinkRow(link: HomeLink, enabled: Boolean) {
    Row(Modifier.fillMaxWidth().heightIn(min = 52.dp).clickable(enabled = enabled, role = Role.Button, onClick = link.open)
        .padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        if (link.illustration == R.drawable.reed_chat_mascot) {
            ChatMark(38.dp, alpha = if (enabled) 1f else .45f)
        } else {
            Image(painterResource(link.illustration), contentDescription = null, modifier = Modifier.size(38.dp),
                alpha = if (enabled) 1f else .45f)
        }
        Text(stringResource(link.label), Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        NavigationChevron()
    }
}

@Composable
internal fun SubjectSelection(state: PracticeState, vm: PracticeViewModel) {
    StudyBanner(primary = state.setup.mode == Mode.PRACTICE, illustration = state.setup.mode.studyArtwork) {
        Title(stringResource(R.string.choose_subject))
        state.account?.parsedGrade?.let { Text(stringResource(it.label), color = studyBannerTint()) }
        Text(if (state.setup.past) stringResource(R.string.past_title) else state.setup.mode.label(), color = studyBannerTint())
    }
    if (state.subjects.isEmpty() && !state.busy && state.error == null) {
        StudyPanel { Text(stringResource(R.string.no_published_questions)) }
    }
    SubjectGrid(state.subjects, enabled = !state.busy, onSubject = { vm.topics(it) })
    state.premiumSubjects.filter { access -> access.lockedCount > 0 && state.subjects.any { it.id == access.id } }.forEach { subject ->
        StudyPanel(tone = StudyTone.Warning) {
            Text(stringResource(R.string.locked_subject_questions, subject.name, subject.lockedCount))
            TextButton(enabled = !state.busy, onClick = vm::accountAccess) { Text(stringResource(R.string.account_access)) }
        }
    }
}

@Composable
internal fun SubjectGrid(subjects: List<Subject>, enabled: Boolean, onSubject: (Subject) -> Unit) {
    val colors = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(ReedLayout.gap)) {
        subjects.chunked(2).forEach { row ->
            Row(
                Modifier.fillMaxWidth().height(IntrinsicSize.Min),
                horizontalArrangement = Arrangement.spacedBy(ReedLayout.gap),
            ) {
                row.forEach { subject ->
                    Surface(
                        onClick = { onSubject(subject) },
                        enabled = enabled,
                        modifier = Modifier.weight(1f).heightIn(min = 112.dp)
                            .fillMaxHeight(),
                        color = colors.surface,
                        shape = MaterialTheme.shapes.large,
                        border = panelEdge(),
                    ) {
                        Column(
                            Modifier.padding(ReedLayout.cardPadding),
                            verticalArrangement = Arrangement.spacedBy(ReedLayout.gap),
                        ) {
                            Box(
                                Modifier.size(36.dp).background(colors.primaryContainer, MaterialTheme.shapes.small),
                                contentAlignment = Alignment.Center,
                            ) {
                                CompositionLocalProvider(LocalContentColor provides colors.onPrimaryContainer) {
                                    PracticeSymbol(PracticeIcon.Notebook, Modifier.size(20.dp))
                                }
                            }
                            Text(subject.name, style = MaterialTheme.typography.titleMedium)
                        }
                    }
                }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

@Composable
internal fun TopicSelection(
    state: PracticeState,
    upgradeChapter: (String) -> Unit = {},
    single: Boolean = false,
    toggleTopic: (String) -> Unit,
) {
    var lockedTopic by remember { mutableStateOf<Subject?>(null) }
    lockedTopic?.let { topic ->
        AlertDialog(
            onDismissRequest = { lockedTopic = null },
            title = { Text(topic.name) },
            text = { Text(stringResource(R.string.premium_all_chapters)) },
            confirmButton = {
                TextButton(onClick = {
                    lockedTopic = null
                    upgradeChapter(topic.id)
                }) {
                    Text(stringResource(if (BuildConfig.KPAY_REFERENCE_SUBMISSION) R.string.upgrade_premium else R.string.view_account_access))
                }
            },
            dismissButton = { TextButton(onClick = { lockedTopic = null }) { Text(stringResource(android.R.string.cancel)) } },
        )
    }
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        state.setup.subject?.let { Text(it.name, color = colors.primary, style = typography.titleSmall) }
        Text(stringResource(if (single) R.string.practice_chapter else R.string.choose_topics), Modifier.semantics { heading() },
            color = colors.onBackground, style = typography.headlineSmall)
    }
    if (state.topics.isEmpty()) {
        if (!state.busy && state.error == null) {
            Text(stringResource(R.string.no_topics), color = colors.onSurfaceVariant)
        }
    } else {
        if (!single) Text(stringResource(R.string.choose_topics_instruction), color = colors.onSurfaceVariant,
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
                    val interaction = if (single && !topic.locked) {
                        Modifier.clickable(enabled = !state.busy, role = Role.Button) { toggleTopic(topic.id) }
                    } else if (topic.locked) {
                        Modifier.clickable(enabled = !state.busy, role = Role.Button) { lockedTopic = topic }
                    } else {
                        Modifier.toggleable(selected, enabled = !state.busy, role = Role.Checkbox) { toggleTopic(topic.id) }
                    }
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 56.dp)
                            .background(when {
                                topic.locked -> colors.surfaceVariant
                                selected -> colors.primaryContainer
                                else -> colors.surface
                            })
                            .then(interaction)
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Text(if (single) topic.chapterLabel() else topic.name, Modifier.weight(1f),
                            color = if (selected) colors.onPrimaryContainer else colors.onSurface,
                            style = MaterialTheme.typography.titleSmall)
                        if (topic.locked) {
                            Text(stringResource(R.string.premium_chapter_locked), color = colors.onSurfaceVariant,
                                style = typography.labelMedium)
                        } else if (!single) {
                            Checkbox(selected, onCheckedChange = null, enabled = !state.busy)
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun ChapterSelectionFooter(
    selectedCount: Int,
    enabled: Boolean,
    hasLockedChapters: Boolean = false,
    onNext: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    Surface(modifier = Modifier.fillMaxWidth(), color = colors.surface) {
        Column {
            HorizontalDivider(color = colors.outlineVariant.copy(alpha = .28f))
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val gutter = if (maxWidth >= 560.dp) 28.dp else 16.dp
                Column(Modifier.padding(horizontal = gutter, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    val summary = if (selectedCount == 0) stringResource(if (hasLockedChapters) R.string.all_available_chapters else R.string.all_chapters)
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
    val counts = PracticeQuestionCounts
    StudyBanner(primary = setup.mode == Mode.PRACTICE,
        illustration = setup.mode.studyArtwork) {
        Title(if (setup.mode == Mode.EXAM) stringResource(R.string.set_up_exam) else stringResource(R.string.set_up_practice))
        setup.subject?.let { Text(it.name, color = studyBannerTint()) }
    }
    if (setup.mode == Mode.PRACTICE) PracticeSummary(state)
    if (setup.mode == Mode.EXAM) StudyPanel {
        NumberWheelPicker(stringResource(R.string.question_count), counts, minOf(setup.count, counts.last()),
            modifier = Modifier.testTag("question-count-picker"), enabled = !state.busy) { vm.changeLimits(count = it) }
        NumberWheelPicker(stringResource(R.string.exam_minutes), PracticeExamMinutes, setup.minutes,
            modifier = Modifier.testTag("exam-duration-picker"), enabled = !state.busy) { vm.changeLimits(minutes = it) }
        Text(stringResource(R.string.exam_deadline_instruction), color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    setup.available?.let {
        StudyPanel(tone = if (it == 0 || (setup.mode == Mode.EXAM && it < setup.count)) StudyTone.Warning else StudyTone.Success) {
            Text(when {
                it == 0 -> stringResource(R.string.no_matching_questions)
                else -> stringResource(R.string.available_questions, it)
            })
            if (setup.mode == Mode.PRACTICE && it > 0) Text(stringResource(R.string.practice_size, setup.sessionCount))
            if (setup.mode == Mode.EXAM && it in 1 until setup.count) Text(stringResource(R.string.start_available_questions, it))
        }
    }
    Action(if (setup.mode == Mode.EXAM) stringResource(R.string.start_exam) else stringResource(R.string.start_practice_session),
        !state.busy && (setup.available ?: 0) > 0, primary = true, click = vm::start)
}

@Composable
internal fun <T> Chips(values: List<T>, selected: (T) -> Boolean, label: @Composable (T) -> String,
    enabled: Boolean, tone: StudyTone = StudyTone.Brand, choose: (T) -> Unit) {
    val colors = MaterialTheme.colorScheme
    val tint = tone.colors()
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        values.forEach { value ->
            val isSelected = selected(value)
            val fill by animateColorAsState(if (isSelected) tint.fill else colors.surface, tween(ReedMotion.selection), label = "Chip fill")
            val border by animateColorAsState(if (isSelected) tint.ink.copy(alpha = .65f) else colors.outlineVariant, tween(ReedMotion.selection), label = "Chip border")
            FilterChip(
                modifier = Modifier,
                selected = isSelected,
                onClick = { choose(value) },
                enabled = enabled,
                shape = MaterialTheme.shapes.small,
                colors = FilterChipDefaults.filterChipColors(
                    containerColor = fill,
                    labelColor = colors.onSurface,
                    selectedContainerColor = fill,
                    selectedLabelColor = tint.ink,
                ),
                border = FilterChipDefaults.filterChipBorder(
                    enabled = enabled,
                    selected = isSelected,
                    borderColor = border,
                    selectedBorderColor = border,
                    borderWidth = 1.2.dp,
                    selectedBorderWidth = 1.4.dp,
                ),
                label = { Text(label(value)) },
            )
        }
    }
}

@Composable
internal fun LearningQuestion(run: LearningRun, state: PracticeState, vm: PracticeViewModel, modifier: Modifier) {
    val session = run.session
    val item = run.item
    val exam = session.mode == Mode.EXAM
    val ranked = session.isRanked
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
    val seconds = produceState(countdown?.secondsAt(SystemClock.elapsedRealtime()), countdown) {
        while (countdown != null) {
            value = countdown.secondsAt(SystemClock.elapsedRealtime())
            delay(200)
        }
    }
    val expired by remember(seconds) { derivedStateOf { seconds.value == 0L } }
    LaunchedEffect(expired, state.busy) {
        if (exam && expired && !state.busy) vm.timeExpired()
    }
    val enabled = !state.busy && (!exam || !expired)
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val pinExamControls = exam && maxHeight >= 440.dp && LocalDensity.current.fontScale <= 1.3f
        Column(Modifier.fillMaxSize()) {
            if (pinExamControls) {
                ExamQuestionHeader(run, seconds, enabled) { palette = true }
            }
            ScreenColumn(Modifier.weight(1f), study = true) {
                LearningStatus(state, vm::retry)
                if (exam && !pinExamControls) {
                    ExamQuestionHeader(run, seconds, enabled, insideScroll = true) { palette = true }
                }
                if (!exam) QuestionProgress(run, state.offlineRun)
                if (exam) {
                    if (state.dailyExam.unacknowledgedItemIds.isNotEmpty() && !expired) {
                        StudyPanel(tone = StudyTone.Warning) {
                            Text(stringResource(R.string.daily_exam_unsaved_warning))
                        }
                    }
                    if (expired) StudyPanel(tone = StudyTone.Warning) {
                        Text(stringResource(R.string.exam_opening_result))
                        if (!state.busy) Action(stringResource(R.string.reload_result), true, click = vm::refreshExpired)
                    }
                }
                StudyPanel {
                    QuestionText(item.revision.prompt, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
                    item.revision.image?.let { diagram -> QuestionDiagram(diagram) { vm.image(session.id, item.id, diagram.id) } }
                }
                if (item.multiple && item.feedback == null) {
                    StudyTag(stringResource(R.string.select_all_answers), StudyTone.Brand)
                }
                val selected = if (exam || item.feedback != null) item.selectedIds.toSet() else run.draft
                if (!exam && item.revision.fillBlank && item.feedback == null) {
                    val activeSubject = session.subject ?: state.setup.subject
                    val answerLabel = if (activeSubject.isEnglishSubject()) R.string.initial_letter_answer else R.string.blank_answer
                    androidx.compose.material3.OutlinedTextField(value = run.typed, onValueChange = vm::typeAnswer,
                        modifier = Modifier.fillMaxWidth(), enabled = enabled, singleLine = true,
                        label = { Text(stringResource(answerLabel)) })
                } else AnswerChoices(item, selected, enabled && item.feedback == null, animateSelection = !exam, onSelect = vm::select)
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
            }
        }
    }
    if (palette) {
        StudyDialog(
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
        StudyDialog(
            onDismissRequest = { confirmation = false },
            title = { Text(when {
                ranked -> stringResource(R.string.confirm_submit_competition)
                exam -> stringResource(R.string.confirm_submit_exam)
                else -> stringResource(R.string.confirm_end_practice)
            }) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    StudyTag(stringResource(R.string.answered_count, answered), StudyTone.Brand)
                    StudyTag(stringResource(R.string.unanswered_count, session.items.size - answered), StudyTone.Neutral)
                    if (exam) StudyTag(stringResource(R.string.marked_count, marked), StudyTone.Warning)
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
    val actionShape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = actionShape,
        color = colors.surface,
    ) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val gutter = if (maxWidth >= 560.dp) 28.dp else 16.dp
            Box(Modifier.padding(horizontal = gutter, vertical = 8.dp)) {
                StudyPrimaryButton(
                    stringResource(label), !busy && (graded || run.draft.isNotEmpty() || run.typed.isNotBlank()),
                    if (!graded) PracticeIcon.Check else if (run.isLast) PracticeIcon.Progress else PracticeIcon.Play,
                    if (graded) next else save,
                )
            }
        }
    }
}

@Composable
internal fun ExamQuestionHeader(
    run: LearningRun,
    countdown: State<Long?>,
    enabled: Boolean,
    insideScroll: Boolean = false,
    openPalette: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val seconds = countdown.value
    val urgent = seconds != null && seconds <= 60
    val timer = if (urgent) StudyTone.Warning.colors() else StudyTone.Slate.colors()
    val time = seconds?.let(::clock) ?: "…"
    val timeLabel = stringResource(R.string.time_remaining) + time
    val items = run.session.items
    val answered = remember(items) { items.count { it.selectedIds.isNotEmpty() } }
    Surface(
        color = colors.surface,
        shape = if (insideScroll) MaterialTheme.shapes.medium else RoundedCornerShape(0.dp),
    ) {
        Column(
            Modifier.fillMaxWidth().padding(horizontal = ReedLayout.inset, vertical = ReedLayout.gap),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            if (run.session.isDailyExam) {
                Text(stringResource(R.string.daily_exam_live_label), style = MaterialTheme.typography.bodySmall,
                    color = colors.onSurfaceVariant)
            } else if (run.session.competitionEventId != null) {
                Text(stringResource(R.string.ranked_online), style = MaterialTheme.typography.bodySmall,
                    color = colors.onSurfaceVariant)
            }
            FlowRow(
                Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(ReedLayout.groupGap),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                Text(stringResource(R.string.question_position, run.index + 1, items.size),
                    style = MaterialTheme.typography.titleMedium)
                Text(time, Modifier.background(timer.fill, MaterialTheme.shapes.small)
                    .padding(horizontal = 10.dp, vertical = 4.dp)
                    .clearAndSetSemantics { contentDescription = timeLabel },
                    color = timer.ink, style = MaterialTheme.typography.titleMedium.copy(fontFeatureSettings = "tnum"))
            }
            StudyProgressBar(answered.toFloat() / items.size.coerceAtLeast(1), animate = false)
            FlowRow(
                Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                Text(stringResource(R.string.answered_count, answered), color = colors.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall)
                TextButton(onClick = openPalette, enabled = enabled, modifier = Modifier.heightIn(min = ReedLayout.touch)) {
                    Text(stringResource(R.string.question_list))
                }
            }
        }
    }
}

@Composable
private fun QuestionProgress(run: LearningRun, offline: Boolean) {
    val items = run.session.items
    val colors = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(ReedLayout.gap)) {
        Text(
            if (offline) stringResource(R.string.offline_answers_saved) else run.session.mode.label(),
            color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodySmall,
        )
        Text(stringResource(R.string.question_position, run.index + 1, items.size),
            style = MaterialTheme.typography.titleMedium)
        val progress = (run.index + 1).toFloat() / items.size.coerceAtLeast(1)
        if (items.size in 2..12) {
            Row(Modifier.fillMaxWidth().progressSemantics(progress), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                items.forEachIndexed { index, question ->
                    val color = when {
                        question.feedback != null || index == run.index -> colors.primary
                        else -> colors.outlineVariant
                    }
                    Box(Modifier.weight(1f).height(4.dp).background(color, CircleShape))
                }
            }
        } else StudyProgressBar(progress)
    }
}

@Composable
internal fun AnswerChoices(
    item: LearningItem,
    selected: Set<String>,
    enabled: Boolean,
    animateSelection: Boolean = true,
    onSelect: (String) -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(11.dp)) {
        item.revision.options.forEachIndexed { index, option ->
            if (item.revision.fillBlank && option.id !in item.feedback?.correctOptionIds.orEmpty()) return@forEachIndexed
            val checked = option.id in selected
            val correct = option.id in item.feedback?.correctOptionIds.orEmpty()
            val incorrect = checked && item.feedback != null && !correct
            val interaction = if (item.multiple) Modifier.toggleable(checked, enabled = enabled, role = Role.Checkbox) { onSelect(option.id) }
                else Modifier.selectable(checked, enabled = enabled, role = Role.RadioButton) { onSelect(option.id) }
            val tone = when {
                correct -> StudyTone.Success
                incorrect -> StudyTone.Error
                checked -> StudyTone.Brand
                else -> StudyTone.Neutral
            }
            val tint = tone.colors()
            val targetFill = if (tone == StudyTone.Neutral) colors.surface else tint.fill
            val fill = if (animateSelection) {
                val animated by animateColorAsState(targetFill, tween(ReedMotion.selection), label = "Answer fill")
                animated
            } else targetFill
            val border = when (tone) {
                StudyTone.Brand -> colors.primary
                StudyTone.Neutral -> colors.outlineVariant
                StudyTone.Error -> if (colors.background == ReedPalette.Background) ReedPalette.Error else colors.error
                else -> tint.ink
            }
            val choiceShape = MaterialTheme.shapes.medium
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = choiceShape,
                border = BorderStroke(if (checked || correct) 2.dp else 1.dp, border),
                color = fill,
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
                        QuestionText(option.text, style = MaterialTheme.typography.bodyLarge)
                        if (correct || incorrect) Text(
                            stringResource(if (correct) R.string.correct_answer else R.string.wrong_short),
                            color = tint.ink, style = MaterialTheme.typography.labelLarge,
                        )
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
        if (feedback.explanation.isNotBlank()) QuestionText(feedback.explanation, style = MaterialTheme.typography.bodyLarge)
        feedback.explanationImage?.let { diagram -> QuestionDiagram(diagram) { loadImage(diagram.id) } }
    }
}

private fun Boolean?.resultTone() = when (this) {
    true -> StudyTone.Success
    false -> StudyTone.Error
    null -> StudyTone.Warning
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
    section: Int = R.string.section_summary,
    loadImage: suspend (itemId: String, assetId: String) -> Bitmap?,
) {
    val result = session.result ?: return
    if (section == R.string.section_summary) {
        Text("${session.subject?.name ?: stringResource(R.string.daily_exam_title)}  •  ${session.status.label()}", color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (offline) {
            val label = when (syncStatus) {
                null -> R.string.result_saved_locally
                OfflineResultSyncStatus.WAITING -> R.string.result_waiting_to_sync
                OfflineResultSyncStatus.SYNCED -> R.string.result_synced
                OfflineResultSyncStatus.NEEDS_REVIEW -> R.string.result_sync_needs_review
            }
            val needsReview = syncStatus == OfflineResultSyncStatus.NEEDS_REVIEW
            Box(Modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite }) {
                StudyTag(stringResource(label), if (needsReview) StudyTone.Warning else StudyTone.Slate)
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
        Action(stringResource(R.string.practice_more), !busy, primary = session.retryQuestionCount == 0, click = onPracticeMore)
        Action(stringResource(R.string.home), !busy, click = onHome)
    } else {
        ResultQuestionReview(session, busy, loadImage)
    }
}

@Composable
private fun ResultQuestionReview(
    session: LearningSession,
    busy: Boolean,
    loadImage: suspend (itemId: String, assetId: String) -> Bitmap?,
) {
    var onlyReview by rememberSaveable(session.id) { mutableStateOf(false) }
    var selectedId by rememberSaveable(session.id) { mutableStateOf<String?>(null) }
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
        return
    }
    val index = visibleItems.indexOfFirst { it.id == selectedId }.coerceAtLeast(0)
    val item = visibleItems[index]
    OptionDropdown(
        stringResource(R.string.question_list), visibleItems, { it.id == item.id },
        { question ->
            val status = when (question.feedback?.isCorrect) {
                true -> R.string.correct_short
                false -> R.string.wrong_short
                null -> R.string.skipped_short
            }
            stringResource(R.string.section_question_status, question.position + 1, stringResource(status))
        },
        enabled = !busy,
        onSelect = { selectedId = it.id },
    )
    FlowRow(horizontalArrangement = Arrangement.spacedBy(ReedLayout.gap)) {
        SecondaryButton(onClick = { selectedId = visibleItems[index - 1].id }, enabled = !busy && index > 0) {
            Text(stringResource(R.string.previous_question))
        }
        SecondaryButton(onClick = { selectedId = visibleItems[index + 1].id }, enabled = !busy && index < visibleItems.lastIndex) {
            Text(stringResource(R.string.next_question))
        }
    }
    key(item.id) {
        StudyPanel {
            QuestionText("${item.position + 1}. ${item.revision.prompt}", style = MaterialTheme.typography.titleMedium)
            item.revision.image?.let { diagram -> QuestionDiagram(diagram) { loadImage(item.id, diagram.id) } }
            AnswerChoices(item, item.selectedIds.toSet(), enabled = false) {}
            FeedbackPanel(item) { assetId -> loadImage(item.id, assetId) }
        }
    }
}

@Composable
internal fun ResultSummary(result: LearningResult, afterScore: @Composable () -> Unit = {}) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        StudyPanel(featured = true) {
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val showRing = maxWidth >= 235.dp * LocalDensity.current.fontScale
                Row(verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(ReedLayout.groupGap)) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(stringResource(R.string.result_score), style = MaterialTheme.typography.titleMedium)
                        Text("${result.score} / ${result.total}", style = MaterialTheme.typography.displaySmall)
                        Text(stringResource(R.string.result_accuracy_duration, percent(result.accuracy),
                            clock(result.durationSeconds.toLong())), style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    if (showRing) StudyProgressRing(result.accuracy.toFloat(), Modifier.size(56.dp))
                }
            }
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
internal fun ProgressScreen(state: PracticeState, vm: PracticeViewModel, section: Int) {
    when (section) {
        R.string.section_summary -> {
            state.summary?.let { ProgressSummary(it) }
            StudyLink(stringResource(R.string.history), !state.busy) { vm.history() }
        }
        R.string.section_topics -> {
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
            if (state.subjectStats.isEmpty() && weakTopics.isEmpty()) {
                Text(stringResource(R.string.progress_empty))
            }
        }
        R.string.section_results -> {
            val recent = state.history.filter { it.status != SessionStatus.ACTIVE }.take(3)
            if (recent.isNotEmpty()) Section(stringResource(R.string.latest_results))
            SessionRecords(recent, !state.busy, open = vm::openRecord)
            if (recent.isEmpty()) Text(stringResource(R.string.first_practice_prompt))
            StudyLink(stringResource(R.string.history), !state.busy) { vm.history() }
        }
    }
}

@Composable
internal fun ProgressSummary(summary: LearningSummary) {
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography
    StudyPanel {
        if (summary.answered > 0) {
            val (fill, ink) = StudyTone.Brand.colors()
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
internal fun CollectionScreen(state: PracticeState, vm: PracticeViewModel, modifier: Modifier = Modifier) {
    val review = state.screen == Screen.Review
    ScreenLazyColumn(modifier) {
        item { LearningStatus(state, vm::retry) }
        item {
            StudyBanner(illustration = if (review) R.drawable.reed_3d_review else R.drawable.reed_3d_bookmark) {
                Title(stringResource(if (review) R.string.review_wrong_answers else R.string.bookmarked_questions))
            }
        }
        item {
            OptionDropdown(stringResource(R.string.subject), listOf<Subject?>(null) + state.subjects,
                { it == state.collectionSubject }, { it?.name ?: stringResource(R.string.all) },
                enabled = !state.busy, onSelect = vm::filterSubject)
        }
        if (review && state.topics.isNotEmpty()) {
            item {
                OptionDropdown(stringResource(R.string.topic), listOf<Subject?>(null) + state.topics,
                    { it == state.collectionTopic }, { it?.name ?: stringResource(R.string.all) },
                    enabled = !state.busy, onSelect = vm::filterTopic)
            }
        }
        if (state.collection.isEmpty() && !state.busy && state.error == null) {
            item {
                Text(if (review) stringResource(R.string.no_questions_to_review) else stringResource(R.string.no_bookmarks))
            }
        }
        if (state.collectionSubject != null && state.collection.any { it.available && it.mastered != true }) {
            item {
                Action(if (review) stringResource(R.string.practice_wrong_questions) else stringResource(R.string.practice_bookmarks),
                    !state.busy, primary = true) { vm.startCollection() }
            }
        }
        items(state.collection, key = { it.questionId }) { question ->
            ReadingPanel {
                QuestionText(question.prompt ?: stringResource(R.string.question_unavailable), style = MaterialTheme.typography.bodyLarge)
                Text("${question.subjectName}  •  ${question.topicName}")
                if (review) Text(if (question.mastered == true) stringResource(R.string.last_answer_correct) else stringResource(R.string.needs_review))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (question.available) TextButton(onClick = { vm.startCollection(question) }, enabled = !state.busy) { Text(stringResource(R.string.answer_again)) }
                    if (!review) TextButton(onClick = { vm.removeBookmark(question) }, enabled = !state.busy) { Text(stringResource(R.string.remove_bookmark)) }
                }
            }
        }
        if (state.nextCollection != null) {
            item { Action(stringResource(R.string.load_more), !state.busy, click = vm::moreCollection) }
        }
    }
}
