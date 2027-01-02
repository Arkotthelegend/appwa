package org.myanmarpractice.app

import android.animation.ValueAnimator
import android.content.res.Configuration
import android.graphics.Bitmap
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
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
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Surface
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.PullToRefreshDefaults
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.toArgb
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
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
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.math.abs

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    @javax.inject.Inject lateinit var appTextApi: PracticeApi
    private val viewModel: PracticeViewModel by viewModels()

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        when (intent.action) {
            OPEN_EXAM -> viewModel.openExamReminder()
            OPEN_CUSTOM_COMPETITION -> intent.getStringExtra(EXTRA_CUSTOM_COMPETITION_ID)?.let {
                viewModel.openCustomCompetitionReminder(it)
            }
            OPEN_NOTIFICATIONS -> {
                val tab = NotificationsTab.fromWire(intent.getStringExtra(EXTRA_NOTIFICATION_TAB))
                viewModel.openNotificationsFromSystemAlert(tab)
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        setTheme(R.style.Theme_MyanmarPractice)
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) {
            when (intent.action) {
                OPEN_EXAM -> viewModel.openExamReminder()
                OPEN_CUSTOM_COMPETITION -> intent.getStringExtra(EXTRA_CUSTOM_COMPETITION_ID)?.let {
                    viewModel.openCustomCompetitionReminder(it)
                }
                OPEN_NOTIFICATIONS -> {
                    val tab = NotificationsTab.fromWire(intent.getStringExtra(EXTRA_NOTIFICATION_TAB))
                    viewModel.openNotificationsFromSystemAlert(tab)
                }
            }
        }
        val playWelcome = savedInstanceState == null && ValueAnimator.areAnimatorsEnabled()
        val display = getSharedPreferences("display", MODE_PRIVATE)
        val savedDarkTheme = if (display.contains("dark_theme")) display.getBoolean("dark_theme", false) else null
        if (playWelcome) {
            val darkBar = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
            enableEdgeToEdge(statusBarStyle = darkBar, navigationBarStyle = darkBar)
        } else {
            val systemDark = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK ==
                Configuration.UI_MODE_NIGHT_YES
            applyReedSystemBars(savedDarkTheme ?: systemDark)
        }
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.RESUMED) {
                viewModel.onForeground()
                viewModel.synchronize()
                var tick = 0
                while (true) {
                    delay(30_000)
                    tick += 1
                    viewModel.synchronize()
                    if (tick % 4 == 0) {
                        viewModel.pollNotifications()
                    }
                }
            }
        }
        setContent {
            var showingWelcome by remember { mutableStateOf(playWelcome) }
            var darkThemeOverride by remember { mutableStateOf(savedDarkTheme) }
            var soundsEnabled by remember { mutableStateOf(display.getBoolean("practice_sounds", false)) }
            LaunchedEffect(soundsEnabled) {
                if (soundsEnabled) lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
                    PracticeAudio(this@MainActivity).use { player -> viewModel.practiceCues.collect(player::play) }
                }
            }
            val darkTheme = darkThemeOverride ?: isSystemInDarkTheme()
            LaunchedEffect(showingWelcome, darkTheme) {
                if (!showingWelcome) applyReedSystemBars(darkTheme)
            }
            val appTextCache = remember { AppTextCache(applicationContext) }
            val notesCache = remember { NotesCache(applicationContext) }
            var appText by remember { mutableStateOf(AppText()) }
            var notes by remember { mutableStateOf(emptyList<NoteUpdate>()) }
            var customNoteSubjects by remember { mutableStateOf(emptyList<CustomNoteSubject>()) }
            var builtinNoteSections by remember { mutableStateOf(emptyMap<String, List<CustomNoteSection>>()) }
            val refreshRemoteContent: suspend () -> Unit = {
                coroutineScope {
                    launch {
                        appText = appTextCache.refresh(appText, appTextApi::appText)
                    }
                    launch {
                        try {
                            customNoteSubjects = notesCache.refreshSubjects(appTextApi::noteSubjects)
                        } catch (cancelled: CancellationException) {
                            throw cancelled
                        } catch (_: Exception) {
                            // Keep the last cached custom subjects list through network or storage failures.
                        }
                    }
                    launch {
                        try {
                            builtinNoteSections = notesCache.refreshBuiltinSections(appTextApi::builtinNoteSections)
                        } catch (cancelled: CancellationException) {
                            throw cancelled
                        } catch (_: Exception) {
                            // Keep the last cached built-in custom sections map through network or storage failures.
                        }
                    }
                    launch {
                        try {
                            notes = notesCache.refresh(appTextApi.notesManifest(), appTextApi::noteUpdate)
                        } catch (cancelled: CancellationException) {
                            throw cancelled
                        } catch (_: Exception) {
                            // Keep the last complete library through network or storage failures.
                        }
                    }
                }
            }
            LaunchedEffect(Unit) {
                appText = appTextCache.load()
                notes = notesCache.load()
                customNoteSubjects = notesCache.loadSubjects()
                builtinNoteSections = notesCache.loadBuiltinSections()
                lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
                    while (true) {
                        refreshRemoteContent()
                        delay(15 * 60_000L)
                    }
                }
            }
            PracticeTheme(AppLanguage.English, dark = darkTheme, appText = appText, notes = notes,
                customNoteSubjects = customNoteSubjects, builtinNoteSections = builtinNoteSections) {
                val state by viewModel.state.collectAsStateWithLifecycle()
                LaunchedEffect(Unit) {
                    if (playWelcome) {
                        withFrameNanos { }
                        delay(ReedIntroDurationMillis.toLong())
                        withTimeoutOrNull(320) { viewModel.state.first { !it.busy || it.account != null } }
                        showingWelcome = false
                    }
                }
                AnimatedContent(
                    targetState = showingWelcome,
                    transitionSpec = { fadeIn(tween(160)) togetherWith fadeOut(tween(160)) },
                    label = "Reed startup",
                ) { welcome ->
                    if (welcome) {
                        ReedWelcomeScreen()
                    } else {
                        PracticeApp(
                            state, viewModel,
                            soundsEnabled = soundsEnabled,
                            setSoundsEnabled = { enabled ->
                                soundsEnabled = enabled
                                display.edit().putBoolean("practice_sounds", enabled).apply()
                            },
                            toggleTheme = {
                                val selected = !darkTheme
                                darkThemeOverride = selected
                                display.edit().putBoolean("dark_theme", selected).apply()
                            },
                            onRefreshHome = { tab ->
                                coroutineScope {
                                    launch { refreshRemoteContent() }
                                    launch { viewModel.pullRefreshHome(tab) }
                                }
                            },
                        )
                    }
                }
                val blockingOverlay = (state.busy && state.screen != Screen.Question) ||
                    (state.screen == Screen.OfflineLibrary && state.local.catalogLoading && state.local.catalog.isEmpty())
                StudyLoading(blockingOverlay, modal = true)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        applyDisplayRefreshRate()
        viewModel.onResumeAppUpdateCheck()
    }

    @Suppress("DEPRECATION")
    private fun applyDisplayRefreshRate() {
        val screen = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) display else windowManager.defaultDisplay
        val activeMode = screen?.mode
        val preferredRate = screen?.supportedModes?.firstOrNull { mode ->
            mode.physicalWidth == activeMode?.physicalWidth &&
                mode.physicalHeight == activeMode.physicalHeight &&
                abs(mode.refreshRate - 90f) < 0.5f
        }?.refreshRate ?: 0f

        val attributes = window.attributes
        if (attributes.preferredRefreshRate != preferredRate) {
            attributes.preferredRefreshRate = preferredRate
            window.attributes = attributes
        }
    }

    private fun applyReedSystemBars(dark: Boolean) {
        val clear = android.graphics.Color.TRANSPARENT
        val darkScrim = ReedPalette.Background.toArgb()
        val statusBar = if (dark) SystemBarStyle.dark(clear) else SystemBarStyle.light(clear, darkScrim)
        val navigationBar = if (dark) SystemBarStyle.dark(darkScrim)
            else SystemBarStyle.light(ReedPalette.CanvasLight.toArgb(), darkScrim)
        enableEdgeToEdge(statusBarStyle = statusBar, navigationBarStyle = navigationBar)
    }
}

@Composable
private fun PracticeApp(
    state: PracticeState,
    viewModel: PracticeViewModel,
    soundsEnabled: Boolean,
    setSoundsEnabled: (Boolean) -> Unit,
    toggleTheme: () -> Unit,
    onRefreshHome: suspend (HomeTab) -> Unit,
) {
    val nav = rememberNavController()
    val latestState = rememberUpdatedState(state)
    val updateTheme = rememberUpdatedState(toggleTheme)
    val currentSoundsEnabled = rememberUpdatedState(soundsEnabled)
    val updateSounds = rememberUpdatedState(setSoundsEnabled)
    var leavePractice by rememberSaveable { mutableStateOf(false) }
    val accountSection = rememberSaveable(state.account?.id) { mutableIntStateOf(R.string.section_profile) }
    LaunchedEffect(state.account?.id, state.offline) {
        if (state.account != null && !state.offline) viewModel.refreshProfilePhoto()
    }
    var homeTab by rememberSaveable { mutableStateOf(HomeTab.Today) }
    var tabHistory by rememberSaveable { mutableStateOf(arrayListOf<HomeTab>()) }
    val showPast = state.account?.parsedGrade == SchoolGrade.G12
    LaunchedEffect(showPast) {
        if (!showPast) {
            if (homeTab == HomeTab.Past) homeTab = HomeTab.Today
            tabHistory = ArrayList(tabHistory.filterNot { it == HomeTab.Past })
        }
    }
    fun selectTab(next: HomeTab) {
        if (next == homeTab) return
        tabHistory = ArrayList((tabHistory + homeTab).filter { it != next })
        homeTab = next
    }
    val tabState = key(state.account?.id) { androidx.compose.runtime.saveable.rememberSaveableStateHolder() }
    fun back() {
        if (state.busy) return
        when (state.screen) {
            Screen.CurriculumSetup -> viewModel.cancelCurriculumSetup()
            Screen.Subjects, Screen.Home, Screen.Login -> viewModel.home()
            Screen.DailyExamDetails -> viewModel.home()
            Screen.DailyExamResult -> viewModel.backFromDailyExamResult()
            Screen.DailyExamLeaderboard -> viewModel.home()
            Screen.Topics, Screen.OfflineSetup -> viewModel.previousPracticeStep()
            Screen.Setup -> viewModel.editTopics()
            Screen.OfflineHistory, Screen.OfflineReview, Screen.OfflineBookmarks -> viewModel.offlineLibrary()
            Screen.Support -> viewModel.backFromSupport()
            Screen.SupportChat -> if (state.supportChat.fromAccount) viewModel.home() else viewModel.support()
            Screen.AccountAccess -> viewModel.backFromAccountAccess()
            Screen.CompetitionRules -> state.competitive.event?.let { viewModel.competitionDetails(it.id) }
            Screen.CompetitionBoard -> if (state.competitive.boardFromAccount) viewModel.home() else viewModel.competitionHub()
            Screen.CompetitionDetails, Screen.CompetitionProfile, Screen.CompetitionRatings,
            Screen.CompetitionHistory, Screen.CompetitionResult, Screen.CustomCompetitionDetail -> viewModel.competitionHub()
            Screen.MyanmarNotes -> viewModel.backFromMyanmarNotes()
            Screen.SubjectNotes -> viewModel.backFromSubjectNotes()
            Screen.CustomSubjectNotes -> viewModel.backFromCustomSubjectNotes()
            Screen.GrammarDetail -> viewModel.backFromGrammarDetail()
            Screen.GrammarTopics -> viewModel.backFromGrammarTopics()
            Screen.Question -> leavePractice = true
            Screen.Results -> viewModel.backFromResult()
            else -> viewModel.home()
        }
    }
    val navigateBack = rememberUpdatedState { back() }
    LaunchedEffect(state.screen, state.busy, state.supportChat.openPayments) {
        if (!state.busy && state.screen == Screen.SupportChat && state.supportChat.openPayments) {
            viewModel.openPaymentsFromSupportChat()
        }
    }
    LaunchedEffect(state.screen) {
        if (state.screen == Screen.Login) { homeTab = HomeTab.Today; tabHistory = arrayListOf() }
        val current = nav.currentBackStackEntryFlow.first()
        if (current.destination.route != state.screen.name) {
            nav.navigate(state.screen.name) {
                popUpTo(nav.graph.id)
                launchSingleTop = true
            }
        }
    }
    BackHandler(state.screen != Screen.Login && (state.screen != Screen.Home || tabHistory.isNotEmpty())) {
        if (state.screen == Screen.Home && tabHistory.isNotEmpty()) {
            homeTab = tabHistory.last()
            tabHistory = ArrayList(tabHistory.dropLast(1))
        } else back()
    }
    if (leavePractice && state.screen == Screen.Question) {
        val exam = state.run?.session?.mode == Mode.EXAM
        StudyDialog(
            onDismissRequest = { leavePractice = false },
            title = { Text(stringResource(R.string.leave_session_question)) },
            text = { Text(if (exam) stringResource(R.string.exam_leave_notice)
                else stringResource(R.string.practice_leave_notice)) },
            confirmButton = { TextButton(onClick = { leavePractice = false; if (exam) viewModel.home() else viewModel.leaveSession() }) { Text(stringResource(R.string.leave_session)) } },
            dismissButton = { TextButton(onClick = { leavePractice = false }) { Text(stringResource(R.string.continue_answering)) } },
        )
    }
    if (state.reportOpen && state.screen == Screen.Question) {
        ReportDialog(state.busy, state.error, { viewModel.reportDialog(false) }, viewModel::submitReport)
    }
    if (state.screen != Screen.Question && !state.busy) state.unseenCustomRewards.firstOrNull()?.let { reward ->
        CustomRewardCelebrationDialog(
            reward = reward,
            onDismiss = { viewModel.dismissCustomRewardPopup(reward.id) },
            onViewProfile = {
                viewModel.dismissCustomRewardPopup(reward.id)
                accountSection.intValue = R.string.section_profile
                selectTab(HomeTab.Account)
                if (state.screen != Screen.Home) viewModel.home()
            },
        )
    } else if (state.screen != Screen.Question && !state.busy) state.paymentNotices.firstOrNull()?.let { notice ->
        val approved = notice.status == "APPROVED"
        StudyDialog(
            onDismissRequest = { viewModel.dismissPaymentNotice(notice.id) },
            title = { Text(stringResource(if (approved) R.string.payment_now_premium else R.string.payment_not_received)) },
            text = { Text(notice.feedback ?: stringResource(if (approved) R.string.payment_premium_details else R.string.payment_hold_details)) },
            confirmButton = { TextButton(onClick = { viewModel.dismissPaymentNotice(notice.id) }) { Text(stringResource(R.string.close)) } },
        )
    }
    state.appUpdate.available?.let { update ->
        if (!state.appUpdate.dismissed && (update.mandatory || state.screen != Screen.Question)) {
            val context = androidx.compose.ui.platform.LocalContext.current
            AppUpdateDialog(
                ui = state.appUpdate,
                onStartDownload = viewModel::startAppUpdate,
                onOpenUnknownSources = { runCatching { context.startActivity(viewModel.unknownSourcesIntent()) } },
                onInstallReady = {
                    state.appUpdate.apkFile?.let { file ->
                        runCatching { context.startActivity(viewModel.installUpdateIntent(file)) }
                    }
                },
                onDownloadInBrowser = { openExternalUrl(context, update.apkUrl) },
                onDismiss = viewModel::dismissAppUpdate,
            )
        }
    }
    PracticeBackdrop {
        Scaffold(containerColor = Color.Transparent, contentColor = MaterialTheme.colorScheme.onBackground) { padding ->
            Box(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding).imePadding(), contentAlignment = Alignment.TopCenter) {
                NavHost(nav, startDestination = Screen.Login.name,
                    modifier = Modifier.widthIn(max = if (state.screen == Screen.Home) 880.dp else 680.dp).fillMaxSize(),
                    enterTransition = {
                        fadeIn(tween(ReedMotion.selection)) + slideInHorizontally(tween(ReedMotion.navigation)) { it / 28 }
                    },
                    exitTransition = { fadeOut(tween(110)) },
                    popEnterTransition = {
                        fadeIn(tween(ReedMotion.selection)) + slideInHorizontally(tween(ReedMotion.navigation)) { -it / 28 }
                    },
                ) {
                    Screen.entries.forEach { route ->
                        composable(route.name) {
                            val state = latestState.value
                            if (route == state.screen) key(route, state.questionKey) {
                                if (route == Screen.Login) {
                                    ReedLoginScreen(
                                        state,
                                        viewModel::login, viewModel::register,
                                        viewModel::clearAuthenticationError, viewModel::retry,
                                        updateTheme.value,
                                        loginWithGoogle = viewModel::loginWithGoogle,
                                    )
                                } else Column(Modifier.fillMaxSize()) {
                                    if (route != Screen.SupportChat) {
                                        PracticeHeader(
                                            state,
                                            updateTheme.value,
                                            openProfile = {
                                                accountSection.intValue = R.string.section_profile
                                                selectTab(HomeTab.Account)
                                            },
                                            openNotifications = {
                                                viewModel.openNotifications(NotificationsTab.UPDATES)
                                            },
                                        ) {
                                            if (route == Screen.Question) leavePractice = true else navigateBack.value()
                                        }
                                    }
                                    if (route == Screen.Home) {
                                        var homeRefreshing by remember { mutableStateOf(false) }
                                        val refreshScope = rememberCoroutineScope()
                                        val refreshHome = rememberUpdatedState(onRefreshHome)
                                        BoxWithConstraints(Modifier.weight(1f).fillMaxWidth()) {
                                            val rail = maxWidth >= 520.dp && maxHeight in 220.dp..420.dp
                                            Row(Modifier.fillMaxSize()) {
                                                if (rail) HomeNavigation(homeTab, showPast = showPast, rail = true, select = ::selectTab)
                                                Column(Modifier.weight(1f)) {
                                                    Box(Modifier.weight(1f)) {
                                                        AnimatedContent(
                                                            targetState = homeTab,
                                                            modifier = Modifier.fillMaxSize(),
                                                            transitionSpec = {
                                                                val direction = if (targetState.ordinal > initialState.ordinal) 1 else -1
                                                                (fadeIn(tween(210)) + slideInHorizontally(tween(240)) { direction * it / 14 })
                                                                    .togetherWith(fadeOut(tween(130)) + slideOutHorizontally(tween(180)) { -direction * it / 18 })
                                                            },
                                                            label = "Home tab",
                                                        ) { tab ->
                                                            tabState.SaveableStateProvider(tab.name) {
                                                                val sections = if (tab == HomeTab.Account) AccountSections else emptyList()
                                                                LearnerSections(
                                                                    Modifier.fillMaxSize(),
                                                                    labels = sections,
                                                                    selection = if (tab == HomeTab.Account) accountSection else null,
                                                                    enabled = !state.busy,
                                                                    isRefreshing = homeRefreshing,
                                                                    onRefresh = {
                                                                        if (!homeRefreshing) {
                                                                            refreshScope.launch {
                                                                                homeRefreshing = true
                                                                                try {
                                                                                    refreshHome.value(tab)
                                                                                } finally {
                                                                                    homeRefreshing = false
                                                                                }
                                                                            }
                                                                        }
                                                                    },
                                                                ) { section ->
                                                                    LearningStatus(state, viewModel::retry)
                                                                    LearningHome(state, viewModel, tab, section, currentSoundsEnabled.value, updateSounds.value)
                                                                }
                                                            }
                                                        }
                                                    }
                                                    if (!rail) HomeNavigation(homeTab, showPast = showPast, select = ::selectTab)
                                                }
                                            }
                                        }
                                    } else if (route == Screen.SupportChat) {
                                        SupportChatScreen(state, viewModel, navigateBack.value, Modifier.weight(1f))
                                    } else if (route == Screen.Question && state.run != null) {
                                        LearningQuestion(state.run, state, viewModel, Modifier.weight(1f))
                                    } else if (route == Screen.History || route == Screen.OfflineHistory) {
                                        val offline = route == Screen.OfflineHistory
                                        val historyModifier = Modifier.weight(1f)
                                        tabState.SaveableStateProvider(route.name) {
                                            PracticeHistoryScreen(state, offline, historyModifier,
                                                retry = viewModel::retry,
                                                openRecord = if (offline) viewModel::openOfflineRecord else viewModel::openRecord,
                                                loadMore = {
                                                    if (offline) viewModel.offlineHistory(more = true)
                                                    else viewModel.history(more = true)
                                                })
                                        }
                                    } else if (route == Screen.Bookmarks || route == Screen.Review) {
                                        CollectionScreen(state, viewModel, Modifier.weight(1f))
                                    } else if (route == Screen.OfflineReview || route == Screen.OfflineBookmarks) {
                                        OfflineCollection(state, viewModel, Modifier.weight(1f))
                                    } else if (route == Screen.Reports || route == Screen.Notifications) {
                                        NotificationsScreen(state, viewModel, Modifier.weight(1f))
                                    } else if (route == Screen.MyanmarNotes) {
                                        MyanmarNotesScreen(state.account?.parsedGrade, state.myanmarTopicId,
                                            viewModel::openMyanmarNotes, Modifier.weight(1f))
                                    } else if (route == Screen.SubjectNotes) {
                                        SubjectNotesScreen(
                                            subject = state.subjectNoteSubject,
                                            profileGrade = state.account?.parsedGrade,
                                            topicId = state.subjectNoteTopicId,
                                            openTopic = { viewModel.openSubjectNotes(state.subjectNoteSubject, it) },
                                            modifier = Modifier.weight(1f),
                                        )
                                    } else if (route == Screen.CustomSubjectNotes) {
                                        CustomSubjectNotesScreen(
                                            subjectKey = state.customNoteSubjectKey.orEmpty(),
                                            profileGrade = state.account?.parsedGrade,
                                            topicId = state.customNoteTopicId,
                                            openTopic = { key, id -> viewModel.openCustomSubjectNotes(key, id) },
                                            modifier = Modifier.weight(1f),
                                        )
                                    } else if (route == Screen.GrammarTopics) {
                                        val grammarModifier = Modifier.weight(1f)
                                        tabState.SaveableStateProvider(route.name) {
                                            GrammarTopicsScreen(
                                                onOpenTopic = viewModel::openGrammarTopic,
                                                modifier = grammarModifier,
                                                catalogOverride = state.grammarCatalog,
                                                syncing = state.grammarSyncing,
                                                onRefresh = if (state.offline) null else ({ viewModel.refreshGrammarNotes(force = true) }),
                                            )
                                        }
                                    } else if (route == Screen.GrammarDetail) {
                                        GrammarDetailScreen(
                                            topicId = state.grammarTopicId.orEmpty(),
                                            modifier = Modifier.weight(1f),
                                            catalogOverride = state.grammarCatalog,
                                        )
                                    } else {
                                        val sections = learnerSectionLabels(route)
                                        val initial = when {
                                            route == Screen.Support -> state.supportSection
                                            route == Screen.AccountAccess && BuildConfig.KPAY_REFERENCE_SUBMISSION &&
                                                (state.accountAccessFromSupportChat || state.upgradeTopicId != null ||
                                                    (!state.offline && state.access?.access == "FREE")) -> R.string.section_kpay_payments
                                            else -> sections.firstOrNull() ?: 0
                                        }
                                        val destinationBody: @Composable () -> Unit = {
                                            LearnerSections(Modifier.weight(1f), learnerSectionTitle(route, state.run?.session?.mode),
                                                sections, initialSection = initial, study = route in studyRoutes, enabled = !state.busy) { section ->
                                                LearningStatus(state, viewModel::retry)
                                                when (route) {
                                                    Screen.Login, Screen.Home -> Unit
                                                    Screen.CurriculumSetup -> CurriculumSetupScreen(state, viewModel)
                                                    Screen.Subjects -> SubjectSelection(state, viewModel)
                                                    Screen.Topics -> if (state.setup.mode == Mode.PRACTICE) PracticeSteps(state, viewModel)
                                                        else TopicSelection(state, viewModel::upgradeChapter, toggleTopic = viewModel::toggleTopic)
                                                    Screen.Setup -> SessionSetup(state, viewModel)
                                                    Screen.Question -> Unit
                                                    Screen.Results -> state.run?.session?.let { session ->
                                                        val owner = state.account?.id
                                                        val syncStatus = if (state.offlineRun && owner != null) key(owner, session.id) {
                                                            val status by remember {
                                                                viewModel.offlineResultSyncStatus(owner, session.id)
                                                            }.collectAsStateWithLifecycle(initialValue = null)
                                                            status
                                                        } else null
                                                        DetailedResult(
                                                            session, state.busy, state.offlineRun,
                                                            onPracticeMore = {
                                                                if (state.offlineRun) viewModel.offlineLibrary() else viewModel.subjects(session.mode)
                                                            },
                                                            onHome = viewModel::home,
                                                            syncStatus = syncStatus,
                                                            onSyncHelp = viewModel::support,
                                                            onRetryMissed = viewModel::retryMissedQuestions,
                                                            section = section,
                                                            loadImage = { itemId, assetId -> viewModel.image(session.id, itemId, assetId) },
                                                        )
                                                    }
                                                    Screen.Progress -> ProgressScreen(state, viewModel, section)
                                                    Screen.Bookmarks, Screen.Review, Screen.Reports, Screen.Notifications -> Unit
                                                    Screen.History, Screen.OfflineHistory -> Unit
                                                    Screen.AccountAccess -> AccountAccessScreen(state, viewModel, section)
                                                    Screen.Support -> SupportScreen(state, viewModel, section)
                                                    Screen.SupportChat -> Unit
                                                    Screen.AccessLocked -> {
                                                        Title(stringResource(R.string.premium_locked_title))
                                                        Text(stringResource(R.string.premium_locked_body))
                                                        Action(stringResource(R.string.view_account_access), !state.busy, click = viewModel::accountAccess)
                                                        if (state.run?.session?.result == null && state.run != null) {
                                                            Action(stringResource(R.string.finish_current_practice), !state.busy, click = viewModel::finish)
                                                        }
                                                    }
                                                    Screen.OfflineLibrary -> OfflineLibrary(state, viewModel, section)
                                                    Screen.OfflineSetup -> OfflineSetup(state, viewModel)
                                                    Screen.OfflineReview, Screen.OfflineBookmarks -> Unit
                                                    Screen.CompetitionHub, Screen.CompetitionDetails, Screen.CompetitionRules, Screen.CompetitionBoard,
                                                    Screen.CompetitionProfile, Screen.CompetitionRatings, Screen.CompetitionHistory, Screen.CompetitionResult,
                                                    Screen.CustomCompetitionDetail,
                                                    Screen.DailyExamDetails, Screen.DailyExamResult, Screen.DailyExamLeaderboard ->
                                                        CompetitionScreen(state, viewModel, section)
                                                    Screen.GrammarTopics, Screen.GrammarDetail, Screen.MyanmarNotes, Screen.SubjectNotes, Screen.CustomSubjectNotes -> Unit
                                                }
                                            }
                                        }
                                        when (route) {
                                            Screen.Topics, Screen.OfflineSetup -> {
                                                val setup = state.setup
                                                val chapter = setup.topicIds.singleOrNull().takeIf { setup.mode == Mode.PRACTICE }
                                                key(chapter, setup.quizType, setup.available != null) { destinationBody() }
                                            }
                                            Screen.OfflineLibrary, Screen.Progress, Screen.CompetitionHub ->
                                                tabState.SaveableStateProvider(route.name, destinationBody)
                                            else -> destinationBody()
                                        }
                                    }
                                    if (route == Screen.Topics && state.setup.mode == Mode.EXAM && state.topics.isNotEmpty()) {
                                        ChapterSelectionFooter(state.setup.topicIds.size, !state.busy,
                                            hasLockedChapters = state.topics.any { it.locked }, onNext = viewModel::configure)
                                    }
                                    if (route == Screen.Question) {
                                        state.run?.takeIf { it.session.mode == Mode.PRACTICE && it.session.items.isNotEmpty() }?.let {
                                            PracticeQuestionAction(it, state.busy, viewModel::answer, viewModel::advance)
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

private val studyRoutes = setOf(
    Screen.Subjects, Screen.Topics, Screen.Setup, Screen.Question, Screen.Results,
    Screen.OfflineLibrary, Screen.OfflineSetup, Screen.OfflineHistory, Screen.OfflineReview, Screen.OfflineBookmarks,
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ScreenColumn(
    modifier: Modifier,
    study: Boolean = false,
    isRefreshing: Boolean = false,
    onRefresh: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    if (onRefresh == null) {
        BoxWithConstraints(modifier.fillMaxWidth()) {
            val gutter = if (maxWidth >= 560.dp) ReedLayout.wideInset else ReedLayout.inset
            Column(
                Modifier.fillMaxWidth().verticalScroll(rememberScrollState())
                    .padding(horizontal = gutter, vertical = if (study) 12.dp else 20.dp),
                verticalArrangement = Arrangement.spacedBy(if (study) 14.dp else if (usesMyanmarLayout()) ReedLayout.sectionGap else 18.dp),
                content = content,
            )
        }
        return
    }
    val pullState = rememberPullToRefreshState()
    PullToRefreshBox(
        isRefreshing = isRefreshing,
        onRefresh = onRefresh,
        state = pullState,
        modifier = modifier.fillMaxWidth(),
        indicator = {
            PullToRefreshDefaults.Indicator(
                state = pullState,
                isRefreshing = isRefreshing,
                modifier = Modifier.align(Alignment.TopCenter),
                containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                color = MaterialTheme.colorScheme.primary,
            )
        },
    ) {
        BoxWithConstraints(Modifier.fillMaxSize()) {
            val gutter = if (maxWidth >= 560.dp) ReedLayout.wideInset else ReedLayout.inset
            Column(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState())
                    .padding(horizontal = gutter, vertical = if (study) 12.dp else 20.dp),
                verticalArrangement = Arrangement.spacedBy(if (study) 14.dp else if (usesMyanmarLayout()) ReedLayout.sectionGap else 18.dp),
                content = content,
            )
        }
    }
}

@Composable
internal fun ScreenLazyColumn(modifier: Modifier, study: Boolean = false, content: LazyListScope.() -> Unit) {
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val gutter = if (maxWidth >= 560.dp) ReedLayout.wideInset else ReedLayout.inset
        LazyColumn(
            Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = gutter, vertical = if (study) 12.dp else 20.dp),
            verticalArrangement = Arrangement.spacedBy(if (study) 14.dp else if (usesMyanmarLayout()) ReedLayout.sectionGap else 18.dp),
            content = content,
        )
    }
}

@Composable
internal fun PracticeHeader(
    state: PracticeState,
    toggleTheme: () -> Unit,
    openProfile: () -> Unit,
    openNotifications: () -> Unit,
    back: () -> Unit,
) {
    val route = state.screen
    val busy = state.busy
    if (route == Screen.Home) {
        val profile = stringResource(R.string.section_profile)
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(Modifier.size(48.dp).clip(CircleShape)
                .clickable(enabled = !busy, role = Role.Button, onClick = openProfile)
                .semantics { contentDescription = profile }, contentAlignment = Alignment.Center) {
                ProfileAvatar(state.profilePhoto?.bitmap, Modifier.size(40.dp))
            }
            Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(state.account?.displayName?.takeIf { it.isNotBlank() } ?: profile,
                    Modifier.weight(1f, fill = false), style = MaterialTheme.typography.titleMedium,
                    maxLines = 1, overflow = TextOverflow.Ellipsis)
                state.competitive.profile?.rating?.let { rating ->
                    val label = stringResource(R.string.current_elo, rating)
                    Surface(shape = CircleShape, color = MaterialTheme.colorScheme.primaryContainer) {
                        Row(Modifier.semantics { contentDescription = label }
                            .padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                            PracticeSymbol(PracticeIcon.Trophy, Modifier.size(18.dp))
                            Text(rating.toString(), style = MaterialTheme.typography.labelLarge)
                        }
                    }
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                NotificationBellButton(
                    unreadCount = state.notifications.unreadTotal,
                    hasAppUpdate = state.appUpdate.available != null,
                    enabled = !busy,
                    onClick = openNotifications,
                )
                ThemeToggle(toggleTheme)
            }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
    } else {
        val frame = Modifier.fillMaxWidth().padding(horizontal = 16.dp)
        val row = if (route in studyRoutes) frame else frame.padding(vertical = 6.dp)
            .tonalSurface(MaterialTheme.shapes.large).padding(horizontal = 8.dp, vertical = 4.dp)
        Row(row, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            TextButton(enabled = !busy, onClick = back, contentPadding = PaddingValues(horizontal = 8.dp)) {
                Text(if (route == Screen.Question) stringResource(R.string.pause_session) else stringResource(R.string.go_back))
            }
            ThemeToggle(toggleTheme)
        }
    }
}

@Composable
internal fun LearningStatus(state: PracticeState, retry: () -> Unit) {
    if (state.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
    if (state.reportOpen) return
    state.error?.let { error ->
        StudyPanel(tone = StudyTone.Error) {
            Text(stringResource(error), Modifier.semantics { liveRegion = LiveRegionMode.Polite })
            if (state.offline && state.run?.session?.mode == Mode.EXAM) Text(stringResource(R.string.exam_offline_timer))
            if (state.canRetry) SecondaryButton(enabled = !state.busy, onClick = retry) { Text(stringResource(R.string.try_again)) }
        }
    }
}

@Composable
internal fun Title(text: String) {
    Text(text, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium)
}

@Composable
internal fun QuestionDiagram(diagram: Diagram, load: suspend () -> Bitmap?) {
    val state by produceState<Pair<Boolean, Bitmap?>>(false to null, diagram.id) {
        value = false to null
        value = try {
            true to load()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            true to null
        }
    }
    state.second?.let { bitmap ->
        Image(bitmap.asImageBitmap(), contentDescription = diagram.alt,
            modifier = Modifier.fillMaxWidth().heightIn(max = 300.dp)
                .background(Color.White, MaterialTheme.shapes.small).padding(8.dp))
    } ?: Text(if (state.first) diagram.alt else stringResource(R.string.loading_image),
        style = MaterialTheme.typography.bodySmall)
    StudyLoading(!state.first)
}

@Composable
private fun ReportDialog(busy: Boolean, @StringRes error: Int?, close: () -> Unit, submit: (ReportReason, String) -> Unit) {
    var reason by rememberSaveable { mutableStateOf<ReportReason?>(null) }
    var details by rememberSaveable { mutableStateOf("") }
    StudyDialog(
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
internal fun ReadingPanel(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    TonalPanel(modifier, content = content)
}
