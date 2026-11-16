package org.myanmarpractice.app

import android.graphics.Bitmap
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.annotation.StringRes
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    private val viewModel: PracticeViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.RESUMED) {
                viewModel.onForeground()
                viewModel.synchronize()
                while (true) {
                    delay(20_000)
                    viewModel.synchronize()
                }
            }
        }
        val display = getSharedPreferences("display", MODE_PRIVATE)
        setContent {
            var language by remember {
                val saved = display.getString("language", null)
                mutableStateOf(AppLanguage.entries.firstOrNull { it.tag == saved } ?: AppLanguage.Myanmar)
            }
            PracticeTheme(language) {
                val state by viewModel.state.collectAsStateWithLifecycle()
                PracticeApp(state, viewModel, language) { selected ->
                    language = selected
                    display.edit().putString("language", selected.tag).apply()
                }
            }
        }
    }
}

@Composable
private fun PracticeApp(
    state: PracticeState,
    viewModel: PracticeViewModel,
    language: AppLanguage,
    chooseLanguage: (AppLanguage) -> Unit,
) {
    val nav = rememberNavController()
    val latestState = rememberUpdatedState(state)
    val currentLanguage = rememberUpdatedState(language)
    val updateLanguage = rememberUpdatedState(chooseLanguage)
    var leavePractice by rememberSaveable { mutableStateOf(false) }
    var homeTab by rememberSaveable { mutableStateOf(HomeTab.Today) }
    fun back() {
        if (state.busy) return
        when (state.screen) {
            Screen.Subjects, Screen.Home, Screen.Login -> viewModel.home()
            Screen.Topics -> viewModel.subjects(state.setup.mode)
            Screen.Setup -> viewModel.editTopics()
            Screen.OfflineSetup, Screen.OfflineHistory, Screen.OfflineReview, Screen.OfflineBookmarks -> viewModel.offlineLibrary()
            Screen.CompetitionRules -> state.competitive.event?.let { viewModel.competitionDetails(it.id) }
            Screen.CompetitionBoard -> if (state.competitive.boardFromAccount) viewModel.home() else viewModel.competitionHub()
            Screen.CompetitionDetails, Screen.CompetitionProfile, Screen.CompetitionRatings,
            Screen.CompetitionHistory, Screen.CompetitionResult -> viewModel.competitionHub()
            Screen.Question -> leavePractice = true
            else -> viewModel.home()
        }
    }
    val navigateBack = rememberUpdatedState { back() }
    LaunchedEffect(state.screen) {
        if (state.screen == Screen.Login) homeTab = HomeTab.Today
        val current = nav.currentBackStackEntryFlow.first()
        if (current.destination.route != state.screen.name) {
            nav.navigate(state.screen.name) {
                popUpTo(nav.graph.id)
                launchSingleTop = true
            }
        }
    }
    BackHandler(state.screen != Screen.Login && (state.screen != Screen.Home || homeTab != HomeTab.Today)) {
        if (state.screen == Screen.Home) homeTab = HomeTab.Today else back()
    }
    if (leavePractice && state.screen == Screen.Question) {
        val exam = state.run?.session?.mode == Mode.EXAM
        AlertDialog(
            onDismissRequest = { leavePractice = false },
            title = { Text(stringResource(R.string.leave_session_question)) },
            text = { Text(if (exam) stringResource(R.string.exam_leave_notice)
                else stringResource(R.string.practice_leave_notice)) },
            confirmButton = { TextButton(onClick = { leavePractice = false; viewModel.home() }) { Text(stringResource(R.string.leave_session)) } },
            dismissButton = { TextButton(onClick = { leavePractice = false }) { Text(stringResource(R.string.continue_answering)) } },
        )
    }
    if (state.reportOpen && state.screen == Screen.Question) {
        ReportDialog(state.busy, state.error, { viewModel.reportDialog(false) }, viewModel::submitReport)
    }
    PracticeBackdrop {
        Scaffold(containerColor = Color.Transparent, contentColor = MaterialTheme.colorScheme.onBackground) { padding ->
            Box(Modifier.fillMaxSize().padding(padding).imePadding(), contentAlignment = Alignment.TopCenter) {
                NavHost(nav, startDestination = Screen.Login.name, modifier = Modifier.widthIn(max = 600.dp).fillMaxSize()) {
                    Screen.entries.forEach { route ->
                        composable(route.name) {
                            val state = latestState.value
                            if (route == state.screen) key(route, state.run?.item?.id.takeIf { route == Screen.Question }) {
                                Column(Modifier.fillMaxSize()) {
                                    PracticeHeader(route, state.busy, currentLanguage.value, updateLanguage.value) {
                                        if (route == Screen.Question) leavePractice = true else navigateBack.value()
                                    }
                                    if (route == Screen.Home) {
                                        AnimatedContent(
                                            targetState = homeTab,
                                            modifier = Modifier.weight(1f),
                                            transitionSpec = {
                                                val direction = if (targetState.ordinal > initialState.ordinal) 1 else -1
                                                (fadeIn(tween(210)) + slideInHorizontally(tween(240)) { direction * it / 14 })
                                                    .togetherWith(fadeOut(tween(130)) + slideOutHorizontally(tween(180)) { -direction * it / 18 })
                                            },
                                            label = "Home tab",
                                        ) { tab ->
                                            ScreenColumn(Modifier.fillMaxSize()) {
                                                LearningStatus(state, viewModel::retry)
                                                LearningHome(state, viewModel, tab)
                                            }
                                        }
                                        HomeNavigation(homeTab) { homeTab = it }
                                    } else ScreenColumn(Modifier.weight(1f)) {
                                        LearningStatus(state, viewModel::retry)
                                        when (route) {
                                            Screen.Login -> LoginScreen(state.busy, viewModel::login,
                                                viewModel::register, viewModel::clearAuthenticationError)
                                            Screen.Home -> Unit
                                            Screen.Subjects -> SubjectSelection(state, viewModel)
                                            Screen.Topics -> TopicSelection(state, viewModel)
                                            Screen.Setup -> SessionSetup(state, viewModel)
                                            Screen.Question -> state.run?.let { LearningQuestion(it, state, viewModel) }
                                            Screen.Results -> state.run?.session?.let { DetailedResult(it, state.busy, viewModel, state.offlineRun) }
                                            Screen.Progress -> ProgressScreen(state, viewModel)
                                            Screen.Bookmarks, Screen.Review -> CollectionScreen(state, viewModel)
                                            Screen.History -> HistoryScreen(state, viewModel)
                                            Screen.Reports -> MyReportsScreen(state, viewModel)
                                            Screen.AccountAccess -> AccountAccessScreen(state, viewModel)
                                            Screen.Support -> SupportScreen(state, viewModel)
                                            Screen.AccessLocked -> {
                                                Title(stringResource(R.string.premium_locked_title))
                                                Text(stringResource(R.string.premium_locked_body))
                                                Action(stringResource(R.string.view_account_access), !state.busy, click = viewModel::accountAccess)
                                                if (state.run?.session?.result == null && state.run != null) {
                                                    Action(stringResource(R.string.finish_current_practice), !state.busy, click = viewModel::finish)
                                                }
                                            }
                                            Screen.OfflineLibrary -> OfflineLibrary(state, viewModel)
                                            Screen.OfflineSetup -> OfflineSetup(state, viewModel)
                                            Screen.OfflineHistory -> OfflineHistory(state, viewModel)
                                            Screen.OfflineReview, Screen.OfflineBookmarks -> OfflineCollection(state, viewModel)
                                            Screen.CompetitionHub, Screen.CompetitionDetails, Screen.CompetitionRules, Screen.CompetitionBoard,
                                            Screen.CompetitionProfile, Screen.CompetitionRatings, Screen.CompetitionHistory, Screen.CompetitionResult ->
                                                CompetitionScreen(state, viewModel)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ScreenColumn(modifier: Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 20.dp),
        verticalArrangement = Arrangement.spacedBy(if (usesMyanmarLayout()) 22.dp else 18.dp),
        content = content,
    )
}

@Composable
private fun PracticeHeader(
    route: Screen,
    busy: Boolean,
    language: AppLanguage,
    selectLanguage: (AppLanguage) -> Unit,
    back: () -> Unit,
) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp)) {
        Row(Modifier.fillMaxWidth().frostedSurface(MaterialTheme.shapes.large).heightIn(min = 56.dp)
            .padding(horizontal = 12.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            if (route == Screen.Home || route == Screen.Login) {
                Image(painterResource(R.drawable.reed_logo), contentDescription = null,
                    modifier = Modifier.size(28.dp).clip(MaterialTheme.shapes.small))
                Text(stringResource(R.string.app_name), Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                OptionDropdown(stringResource(R.string.language), AppLanguage.entries, { it == language },
                    { stringResource(it.label) }, compact = true, onSelect = selectLanguage)
            } else {
                TextButton(enabled = !busy, onClick = back, contentPadding = PaddingValues(horizontal = 6.dp)) {
                    Text(if (route == Screen.Question) stringResource(R.string.pause_session) else stringResource(R.string.go_back))
                }
            }
        }
    }
}

@Composable
internal fun LearningStatus(state: PracticeState, retry: () -> Unit) {
    if (state.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
    if (state.reportOpen) return
    state.error?.let { error ->
        Text(stringResource(error), Modifier.semantics { liveRegion = LiveRegionMode.Polite }, color = MaterialTheme.colorScheme.error)
        if (state.offline && state.run?.session?.mode == Mode.EXAM) Text(stringResource(R.string.exam_offline_timer))
        if (state.canRetry) SecondaryButton(enabled = !state.busy, onClick = retry) { Text(stringResource(R.string.try_again)) }
    }
}

@Composable
internal fun Title(text: String) {
    Text(text, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium)
}

@Composable
private fun LoginScreen(
    busy: Boolean,
    login: (String, String) -> Unit,
    register: (String, String) -> Unit,
    clearError: () -> Unit,
) {
    var creatingAccount by rememberSaveable { mutableStateOf(false) }
    var email by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmation by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    val mismatch = confirmation.isNotEmpty() && confirmation != password
    val canSubmit = !busy && email.isNotBlank() && password.isNotEmpty() &&
        (!creatingAccount || password.length >= 6 && confirmation == password)
    val action = if (creatingAccount) R.string.create_account else R.string.sign_in
    val passwordDisplay = if (showPassword) VisualTransformation.None else PasswordVisualTransformation()
    val submit = {
        if (creatingAccount) register(email, password) else login(email, password)
        password = ""
        confirmation = ""
        showPassword = false
    }
    val switchMode = {
        creatingAccount = !creatingAccount
        password = ""
        confirmation = ""
        showPassword = false
        clearError()
    }
    BackHandler(enabled = creatingAccount && !busy, onBack = switchMode)
    GlassPanel(prominent = true) {
        Title(stringResource(action))
        OutlinedTextField(email, { email = it.take(254) }, enabled = !busy, modifier = Modifier.fillMaxWidth(),
            label = { Text(stringResource(R.string.email_address)) }, shape = MaterialTheme.shapes.medium,
            singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next))
        OutlinedTextField(password, { password = it.take(256) }, enabled = !busy, modifier = Modifier.fillMaxWidth(),
            label = { Text(stringResource(R.string.password)) }, shape = MaterialTheme.shapes.medium,
            singleLine = true,
            visualTransformation = passwordDisplay,
            supportingText = if (creatingAccount) {
                { Text(stringResource(R.string.registration_password_hint)) }
            } else null,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password,
                imeAction = if (creatingAccount) ImeAction.Next else ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { if (canSubmit) submit() }),
            trailingIcon = if (password.isEmpty()) null else {
                {
                    TextButton(onClick = { showPassword = !showPassword }, enabled = !busy) {
                        Text(stringResource(if (showPassword) R.string.hide_password else R.string.show_password))
                    }
                }
            })
        if (creatingAccount) {
            OutlinedTextField(confirmation, { confirmation = it.take(256) }, enabled = !busy,
                modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.medium,
                label = { Text(stringResource(R.string.confirm_password)) }, singleLine = true,
                visualTransformation = passwordDisplay, isError = mismatch,
                supportingText = if (mismatch) {
                    { Text(stringResource(R.string.registration_password_mismatch)) }
                } else null,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { if (canSubmit) submit() }))
        }
        Button(onClick = submit, enabled = canSubmit, shape = MaterialTheme.shapes.small,
            modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp)) {
            Text(stringResource(action))
        }
        TextButton(onClick = switchMode, enabled = !busy, modifier = Modifier.fillMaxWidth()) {
            Text(stringResource(if (creatingAccount) R.string.back_to_sign_in else R.string.create_account))
        }
    }
}

@Composable
internal fun QuestionDiagram(diagram: Diagram, load: suspend () -> Bitmap?) {
    val state by produceState<Pair<Boolean, Bitmap?>>(false to null, diagram.id) {
        value = try {
            true to load()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            true to null
        }
    }
    state.second?.let { bitmap ->
        Image(bitmap.asImageBitmap(), contentDescription = diagram.alt, modifier = Modifier.fillMaxWidth().heightIn(max = 300.dp))
    } ?: Text(if (state.first) diagram.alt else stringResource(R.string.loading_image))
}

@Composable
private fun ReportDialog(busy: Boolean, @StringRes error: Int?, close: () -> Unit, submit: (ReportReason, String) -> Unit) {
    var reason by remember { mutableStateOf<ReportReason?>(null) }
    var details by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = close,
        title = { Text(stringResource(R.string.report_question)) },
        text = {
            Column(Modifier.heightIn(max = 410.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Column(Modifier.selectableGroup()) {
                    ReportReason.entries.forEach { value ->
                        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp)
                            .selectable(reason == value, enabled = !busy, role = Role.RadioButton) { reason = value },
                            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            RadioButton(selected = reason == value, onClick = null, enabled = !busy)
                            Text(stringResource(value.label))
                        }
                    }
                }
                OutlinedTextField(details, { details = it.take(1000) }, enabled = !busy,
                    label = { Text(stringResource(R.string.report_details)) }, minLines = 2)
                error?.let { Text(stringResource(it), Modifier.semantics { liveRegion = LiveRegionMode.Polite }, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = { TextButton(enabled = !busy && reason != null, onClick = { reason?.let { submit(it, details) } }) { Text(stringResource(R.string.send)) } },
        dismissButton = { TextButton(enabled = !busy, onClick = close) { Text(stringResource(R.string.close)) } },
    )
}

@Composable
private fun MyReportsScreen(state: PracticeState, viewModel: PracticeViewModel) {
    Title(stringResource(R.string.my_reports))
    SecondaryButton(enabled = !state.busy, onClick = { viewModel.reports() }) { Text(stringResource(R.string.refresh_status)) }
    if (!state.busy && state.reports.isEmpty() && state.error == null) Text(stringResource(R.string.no_reports))
    state.reports.forEach { report ->
        ReadingPanel {
            Text(report.revision.prompt, style = MaterialTheme.typography.titleLarge)
            val reason = stringResource(ReportReason.entries.firstOrNull { it.name == report.reasonCode }?.label ?: R.string.other)
            val status = when (report.status) {
                "RESOLVED" -> stringResource(R.string.report_resolved)
                "REJECTED", "DISMISSED" -> stringResource(R.string.status_rejected)
                "DUPLICATE" -> stringResource(R.string.report_duplicate)
                else -> stringResource(R.string.report_pending)
            }
            Text(stringResource(R.string.report_revision, reason, status, report.revision.number))
            report.resolution?.let { Text(it) }
        }
    }
    if (state.nextReport != null) SecondaryButton(enabled = !state.busy, onClick = { viewModel.reports(more = true) }) {
        Text(stringResource(R.string.load_more))
    }
}

@Composable
internal fun ReadingPanel(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    GlassPanel(modifier, content = content)
}
