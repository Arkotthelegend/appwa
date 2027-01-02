package org.myanmarpractice.app

import android.content.ContentResolver
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import androidx.annotation.StringRes
import android.os.SystemClock
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.google.gson.JsonParser
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import retrofit2.HttpException
import java.io.IOException
import java.net.SocketTimeoutException
import java.util.UUID
import javax.inject.Inject

enum class Screen {
    Login, Home, CurriculumSetup, Subjects, Topics, Setup, Question, Results, Progress, Bookmarks, Review, History, Reports, AccountAccess, Support, SupportChat, AccessLocked,
    OfflineLibrary, OfflineSetup, OfflineHistory, OfflineReview, OfflineBookmarks,
    CompetitionHub, CompetitionDetails, CompetitionRules, CompetitionBoard, CompetitionProfile,
    CompetitionRatings, CompetitionHistory, CompetitionResult, CustomCompetitionDetail,
    DailyExamDetails, DailyExamResult, DailyExamLeaderboard,
    GrammarTopics, GrammarDetail, MyanmarNotes, SubjectNotes, CustomSubjectNotes,
    Notifications,
}

enum class ReportReason(@get:StringRes val label: Int) {
    WRONG_ANSWER(R.string.report_wrong_answer),
    UNCLEAR_QUESTION(R.string.report_unclear_question),
    WRONG_EXPLANATION(R.string.report_wrong_explanation),
    TYPO(R.string.report_typo),
    DUPLICATE(R.string.report_duplicate_question),
    OTHER(R.string.other),
}

data class LearningRun(
    val session: LearningSession,
    val index: Int = 0,
    val draft: Set<String> = emptySet(),
    val typed: String = "",
) {
    val item get() = session.items[index]
    val isLast get() = index == session.items.lastIndex
    fun move(to: Int): LearningRun =
        if (to !in session.items.indices || (session.mode == Mode.PRACTICE && item.feedback == null)) this
        else copy(index = to, draft = emptySet(), typed = "")
}

data class NotificationsUi(
    val tab: NotificationsTab = NotificationsTab.UPDATES,
    val unreadTotal: Int = 0,
    val unreadUpdates: Int = 0,
    val unreadReports: Int = 0,
    val updates: List<LearnerNotificationItem> = emptyList(),
    val highlightedUpdateIds: Set<String> = emptySet(),
    val highlightedReportIds: Set<String> = emptySet(),
    val loading: Boolean = false,
)

data class PracticeState(
    val screen: Screen = Screen.Login,
    val busy: Boolean = false,
    @get:StringRes val error: Int? = null,
    @get:StringRes val loginNotice: Int? = null,
    val offline: Boolean = false,
    val canRetry: Boolean = false,
    val account: Account? = null,
    val profilePhoto: ProfilePhoto? = null,
    val profilePhotoDraft: Bitmap? = null,
    val profilePhotoPreparing: Boolean = false,
    val profilePhotoBusy: Boolean = false,
    @get:StringRes val profilePhotoError: Int? = null,
    val displayNameSaving: Boolean = false,
    @get:StringRes val displayNameError: Int? = null,
    @get:StringRes val displayNameNotice: Int? = null,
    val access: AccountAccess? = null,
    val paymentReferenceUi: PaymentReferenceUi = PaymentReferenceUi(),
    val paymentNotices: List<PaymentNotice> = emptyList(),
    val customRewards: List<CustomCompetitionReward> = emptyList(),
    val unseenCustomRewards: List<CustomCompetitionReward> = emptyList(),
    val accountAccessFromSupportChat: Boolean = false,
    val upgradeTopicId: String? = null,
    val premiumSubjects: List<PremiumSubject> = emptyList(),
    val support: SupportContext? = null,
    val supportFromOfflineResult: Boolean = false,
    val supportFromChat: Boolean = false,
    @get:StringRes val supportSection: Int = R.string.section_topics,
    val supportChat: SupportChatUi = SupportChatUi(),
    val tickets: List<SupportTicket> = emptyList(),
    val nextTicket: Int? = null,
    val setup: Setup = Setup(Mode.PRACTICE),
    val subjects: List<Subject> = emptyList(),
    val pastSubjects: List<Subject>? = null,
    val topics: List<Subject> = emptyList(),
    val run: LearningRun? = null,
    val countdown: ExamCountdown? = null,
    val summary: LearningSummary? = null,
    val activeExam: LearningSession? = null,
    val subjectStats: List<Breakdown> = emptyList(),
    val topicStats: List<Breakdown> = emptyList(),
    val history: List<SessionRecord> = emptyList(),
    val nextHistory: String? = null,
    val collection: List<CollectionQuestion> = emptyList(),
    val collectionSubject: Subject? = null,
    val collectionTopic: Subject? = null,
    val nextCollection: String? = null,
    val reportOpen: Boolean = false,
    @get:StringRes val reportNotice: Int? = null,
    val reports: List<LearnerReport> = emptyList(),
    val nextReport: String? = null,
    val offlineRun: Boolean = false,
    val local: OfflineUi = OfflineUi(),
    val competitive: CompetitionUi = CompetitionUi(),
    val dailyExam: DailyExamUi = DailyExamUi(),
    val curriculumSaving: Boolean = false,
    val grammarTopicId: String? = null,
    val myanmarTopicId: String? = null,
    val subjectNoteSubject: NoteSubject = NoteSubject.Physics,
    val subjectNoteTopicId: String? = null,
    val customNoteSubjectKey: String? = null,
    val customNoteTopicId: String? = null,
    val grammarCatalog: GrammarCatalog? = null,
    val grammarSyncing: Boolean = false,
    val appUpdate: AppUpdateUi = AppUpdateUi(),
    val notifications: NotificationsUi = NotificationsUi(),
) {
    val questionKey: String?
        get() = if (screen == Screen.Question) run?.let { it.session.items.getOrNull(it.index)?.id } else null
}

@HiltViewModel
class PracticeViewModel @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val repository: PracticeRepository,
    private val saved: SavedStateHandle,
    private val offlinePractice: OfflinePractice,
    private val downloads: OfflineDownloads,
    private val offlineWork: OfflineWork,
    private val offlineSync: OfflineSynchronizer,
    private val offlineSettings: OfflineSettings,
    private val competitions: CompetitionRepository,
    private val telemetry: ReedTelemetry,
    private val appUpdater: AppUpdateDownloader,
    private val practicePool: PracticePoolStore,
) : ViewModel() {
    private val mutable = MutableStateFlow(PracticeState())
    private val practiceCueEvents = MutableSharedFlow<PracticeCue>(extraBufferCapacity = 1)
    internal val practiceCues = practiceCueEvents.asSharedFlow()
    val state = mutable.asStateFlow()
    private var retryWork: (suspend () -> Unit)? = null
    private var pendingStart: Pair<Screen, LearningInput>? = null
    private var pendingCurriculumAction: (() -> Unit)? = null
    private var autoSubmitAttempt: String? = null
    private var synchronization: Job? = null
    private var localObservation: Job? = null
    private var networkObservation: Job? = null
    private var catalogRequest: Job? = null
    private var dashboardRequest: Job? = null
    private var dashboardCards: Job? = null
    private var accessRequest: Job? = null
    private var notificationSummaryRequest: Job? = null
    private val pendingNoticeAcknowledgements = mutableSetOf<String>()
    private val pendingRewardAcknowledgements = mutableSetOf<String>()
    private var profilePhotoRequest: Job? = null
    private var profilePhotoDecodeJob: Job? = null
    private var profilePhotoReading = false
    private var offlineAccessWatch: Job? = null
    private var updateCheckJob: Job? = null
    private var updateDownloadJob: Job? = null
    private var localPoolRun: ActiveLocalPractice? = null
    private var pendingCommitFlush: Job? = null
    private val dailyExamDrafts = DailyExamDraftStore.fromContext(context)
    private val examWrites = ExamWrites(viewModelScope, save = { id, answer ->
        val session = repository.saveExam(id, answer.itemId, ExamAnswerInput(optionIds = answer.optionIds))
        val current = mutable.value
        if (session.result != null) {
            if (!current.busy && current.run?.session?.id == id && current.run.session.result == null) display(session)
        } else if (session.items.find { it.id == answer.itemId }?.selectedIds?.toSet() != answer.optionIds.toSet()) {
            throw IOException("Answer was not acknowledged")
        }
    }, failed = { id, item, error ->
        if (error is SignInRequired) {
            reset()
            mutable.update { it.copy(error = R.string.sign_in_again) }
        } else {
            mutable.update { state ->
                if (state.run?.session?.id != id) state else state.copy(dailyExam = state.dailyExam.copy(
                    unacknowledgedItemIds = state.dailyExam.unacknowledgedItemIds + item,
                ))
            }
        }
    })

    init {
        restore()
        if (BuildConfig.IN_APP_APK_UPDATE) {
            appUpdater.pruneOld(BuildConfig.VERSION_CODE)
            checkAppUpdate(manual = false)
        }
    }

    fun checkAppUpdate(manual: Boolean = false) {
        if (!BuildConfig.IN_APP_APK_UPDATE) return
        val currentStatus = mutable.value.appUpdate.status
        if (currentStatus == AppUpdateStatus.DOWNLOADING || currentStatus == AppUpdateStatus.VERIFYING) return
        updateCheckJob?.cancel()
        if (manual) {
            mutable.update {
                it.copy(appUpdate = it.appUpdate.copy(status = AppUpdateStatus.CHECKING, error = null))
            }
        }
        updateCheckJob = viewModelScope.launch {
            try {
                if (!offlineSettings.connected()) {
                    if (manual) {
                        mutable.update {
                            it.copy(appUpdate = it.appUpdate.copy(status = AppUpdateStatus.ERROR, error = R.string.app_update_offline))
                        }
                    }
                    return@launch
                }
                val release = repository.appRelease()
                val available = evaluateAppUpdate(BuildConfig.VERSION_CODE, release)
                if (available == null) {
                    mutable.update {
                        it.copy(
                            appUpdate = AppUpdateUi(
                                status = if (manual) AppUpdateStatus.UP_TO_DATE else AppUpdateStatus.IDLE,
                            ),
                        )
                    }
                } else {
                    mutable.update { state ->
                        val prev = state.appUpdate
                        val sameRelease = prev.available?.versionCode == available.versionCode &&
                            prev.available.sha256 == available.sha256
                        if (sameRelease && prev.status in setOf(AppUpdateStatus.PERMISSION_REQUIRED, AppUpdateStatus.READY_TO_INSTALL)) {
                            state.copy(appUpdate = prev.copy(available = available, dismissed = false))
                        } else {
                            state.copy(
                                appUpdate = AppUpdateUi(
                                    status = AppUpdateStatus.AVAILABLE,
                                    available = available,
                                    dismissed = false,
                                ),
                            )
                        }
                    }
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                if (manual) {
                    mutable.update {
                        it.copy(appUpdate = it.appUpdate.copy(status = AppUpdateStatus.ERROR, error = R.string.app_update_check_failed))
                    }
                }
            }
        }
    }

    fun startAppUpdate() {
        val update = mutable.value.appUpdate.available ?: return
        if (updateDownloadJob?.isActive == true) return
        updateDownloadJob = viewModelScope.launch {
            mutable.update {
                it.copy(
                    appUpdate = it.appUpdate.copy(
                        status = AppUpdateStatus.DOWNLOADING,
                        downloadedBytes = 0L,
                        totalBytes = -1L,
                        error = null,
                    ),
                )
            }
            try {
                val apkFile = appUpdater.downloadVerified(update) { downloaded, total ->
                    mutable.update { state ->
                        if (state.appUpdate.available?.versionCode != update.versionCode) state
                        else state.copy(
                            appUpdate = state.appUpdate.copy(
                                status = if (total > 0L && downloaded >= total) AppUpdateStatus.VERIFYING else AppUpdateStatus.DOWNLOADING,
                                downloadedBytes = downloaded,
                                totalBytes = total,
                            ),
                        )
                    }
                }
                val canInstall = appUpdater.canInstallPackages()
                mutable.update { state ->
                    state.copy(
                        appUpdate = state.appUpdate.copy(
                            status = if (canInstall) AppUpdateStatus.READY_TO_INSTALL else AppUpdateStatus.PERMISSION_REQUIRED,
                            apkFile = apkFile,
                            error = null,
                        ),
                    )
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: UpdateIntegrityException) {
                mutable.update {
                    it.copy(appUpdate = it.appUpdate.copy(status = AppUpdateStatus.ERROR, error = R.string.app_update_checksum_failed))
                }
            } catch (_: Exception) {
                mutable.update {
                    it.copy(appUpdate = it.appUpdate.copy(status = AppUpdateStatus.ERROR, error = R.string.app_update_download_failed))
                }
            }
        }
    }

    fun dismissAppUpdate() {
        mutable.update { state ->
            if (state.appUpdate.available?.mandatory == true) state
            else state.copy(appUpdate = state.appUpdate.copy(dismissed = true))
        }
    }

    fun onResumeAppUpdateCheck() {
        val current = mutable.value.appUpdate
        if (current.status == AppUpdateStatus.PERMISSION_REQUIRED && current.apkFile != null && appUpdater.canInstallPackages()) {
            mutable.update { it.copy(appUpdate = current.copy(status = AppUpdateStatus.READY_TO_INSTALL)) }
        }
    }

    fun installUpdateIntent(apkFile: java.io.File) = appUpdater.installIntent(apkFile)
    fun unknownSourcesIntent() = appUpdater.unknownSourcesIntent()

    val diagnosticsAvailable get() = telemetry.available
    val diagnosticsEnabled get() = telemetry.enabled
    fun setDiagnosticsEnabled(enabled: Boolean) = telemetry.setEnabled(enabled)

    private fun restore() = perform(diagnostic = ReedTelemetry.Diagnostic.SESSION_RESTORE) {
        val localAccount = repository.localAccount()
        if (localAccount != null) {
            useAccount(localAccount)
            if (offlineSettings.connected()) refreshDashboard(resumeExam = true)
            return@perform
        }
        if (!offlineSettings.connected()) {
            mutable.update { it.copy(error = R.string.sign_in_offline_notice) }
            return@perform
        }
        val account = repository.restoreSignIn() ?: return@perform
        enter(account, resumeExam = true)
    }

    fun login(email: String, password: String) = perform(retryable = false) {
        val account = repository.signIn(email, password)
        telemetry.event(ReedTelemetry.Event.LOGIN)
        enter(account, resumeExam = true)
    }

    fun register(email: String, password: String) = perform(retryable = false) {
        enter(repository.register(email, password), resumeExam = false)
    }

    fun loginWithGoogle(selectToken: suspend () -> String?) = perform(retryable = false) {
        if (!offlineSettings.connected()) {
            mutable.update { it.copy(error = R.string.sign_in_offline_notice) }
            return@perform
        }
        val idToken = selectToken() ?: return@perform
        val account = repository.signInWithGoogle(idToken)
        telemetry.event(ReedTelemetry.Event.LOGIN)
        enter(account, resumeExam = true)
    }

    fun clearAuthenticationError() {
        mutable.update { it.copy(error = null, loginNotice = null) }
    }
    private suspend fun enter(account: Account, resumeExam: Boolean) {
        useAccount(account)
        dashboard(resumeExam)
    }

    private suspend fun useAccount(account: Account) {
        mutable.update { it.copy(account = account, screen = Screen.Home, offline = !offlineSettings.connected()) }
        val finalized = offlinePractice.closeAbandoned(account.id)
        practicePool.closeAbandonedToPending(account.id)
        observeOffline(account.id)
        offlineWork.enable(account.id)
        if (finalized) offlineWork.enqueueSync(account.id)
        if (offlineSettings.connected()) {
            refreshAccess(account.id)
            flushPendingPracticeCommits(account.id)
        }
    }

    private fun observeOffline(owner: String) {
        localObservation?.cancel()
        networkObservation?.cancel()
        networkObservation = viewModelScope.launch {
            offlineSettings.connection().collect { connected ->
                if (mutable.value.account?.id != owner) return@collect
                if (!connected) mutable.update { it.copy(offline = true) }
                else {
                    refreshAccess(owner)
                    offlineWork.enqueueSync(owner)
                    flushPendingPracticeCommits(owner)
                    val state = mutable.value
                    if (state.screen == Screen.Home && state.offline) refreshDashboard()
                    if (state.screen == Screen.SupportChat && state.offline) mutable.update { it.copy(offline = false) }
                }
            }
        }
        localObservation = viewModelScope.launch {
            val storage = downloads.packs(owner).map { it to downloads.bytes(owner) }
            val core = combine(storage, downloads.transfers(owner), offlineSettings.wifiOnly(owner), offlineSync.state(owner),
                offlineSync.queued(owner)) { (packs, bytes), transfers, wifi, sync, pending ->
                OfflineUi(packs = packs, bytes = bytes, transfers = transfers, wifiOnly = wifi, sync = sync, pending = pending)
            }
            combine(core, offlineSync.conflicts(owner), offlinePractice.answered(owner)) { local, conflicts, answered ->
                local.copy(conflicts = conflicts, answered = answered)
            }.collect { local ->
                if (mutable.value.account?.id != owner) return@collect
                if ((local.sync?.status == "AUTH_REQUIRED" || local.transfers.any { it.error == "AUTH_REQUIRED" }) &&
                    repository.localAccount() == null) {
                    reset()
                    mutable.update { it.copy(error = R.string.sign_in_again) }
                    return@collect
                }
                mutable.update { state ->
                    val reconciled = offlineSync.summary(local.sync)
                    val justSynced = local.sync?.lastSync != null && local.sync.lastSync != state.local.sync?.lastSync
                    val account = state.account
                    val visiblePacks = local.packs.filter {
                        it.matchesCurriculum(account?.schoolGrade, account?.subjectCombination)
                    }
                    state.copy(offline = if (justSynced && offlineSettings.connected()) false else state.offline,
                        local = state.local.copy(packs = visiblePacks, bytes = local.bytes, transfers = local.transfers,
                        wifiOnly = local.wifiOnly, sync = local.sync, pending = local.pending, conflicts = local.conflicts,
                        answered = local.answered), summary = reconciled?.takeIf {
                            state.summary == null || local.sync?.lastSync != state.local.sync?.lastSync && it.answered >= state.summary.answered
                        } ?: state.summary)
                }
            }
        }
    }

    private fun refreshDashboard(resumeExam: Boolean = false) {
        val owner = mutable.value.account?.id ?: return
        dashboardRequest?.cancel()
        dashboardCards?.cancel()
        dashboardRequest = viewModelScope.launch {
            try {
                dashboard(resumeExam)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: SignInRequired) {
                if (mutable.value.account?.id == owner && repository.localAccount() == null) {
                    reset()
                    mutable.update { it.copy(error = R.string.sign_in_again) }
                }
            } catch (_: Exception) {
                if (mutable.value.account?.id == owner) mutable.update { it.copy(offline = true) }
            }
        }
    }

    fun signOut() = perform {
        dashboardRequest?.cancel()
        dashboardCards?.cancel()
        profilePhotoRequest?.cancel()
        profilePhotoDecodeJob?.cancel()
        mutable.value.account?.let {
            repository.signOut(it.id)
            offlineWork.cancelAccount(it.id)
        }
        clearGoogleCredentialState(context)
        reset()
    }

    fun deleteAccount(onComplete: () -> Unit = {}) = perform(retryable = false) {
        val accountId = mutable.value.account?.id ?: return@perform
        try {
            repository.deleteAccount(accountId)
        } catch (error: HttpException) {
            val code = error.response()?.errorBody()?.use { body ->
                runCatching { JsonParser.parseReader(body.charStream()).asJsonObject.get("code").asString }.getOrNull()
            }
            val message = when (code) {
                "REAUTH_REQUIRED" -> R.string.delete_account_reauth_required
                "STAFF_ACCOUNT_PROTECTED" -> R.string.delete_account_staff_blocked
                else -> R.string.delete_account_failed
            }
            mutable.update { it.copy(error = message, canRetry = false) }
            return@perform
        }
        dashboardRequest?.cancel()
        dashboardCards?.cancel()
        profilePhotoRequest?.cancel()
        profilePhotoDecodeJob?.cancel()
        offlineWork.cancelAccount(accountId)
        runCatching { downloads.clearAccount(accountId) }
        runCatching { practicePool.clearOwner(accountId) }
        repository.signOut(accountId)
        clearGoogleCredentialState(context)
        FormulaViewPool.clear()
        reset()
        mutable.update { it.copy(loginNotice = R.string.delete_account_done) }
        onComplete()
    }

    fun refreshProfilePhoto() = requestProfilePhoto(R.string.profile_photo_load_error, readOnly = true) { repository.profilePhoto(it) }

    fun uploadProfilePhoto(resolver: ContentResolver, uri: Uri) = requestProfilePhoto(R.string.profile_photo_upload_error) { owner ->
        val image = try {
            prepareProfilePhoto(resolver, uri)
        } catch (_: IOException) {
            throw InvalidProfilePhoto()
        } catch (_: SecurityException) {
            throw InvalidProfilePhoto()
        }
        repository.uploadProfilePhoto(owner, image)
    }

    fun openProfilePhotoCrop(resolver: ContentResolver, uri: Uri) {
        val current = mutable.value
        val owner = current.account?.id ?: return
        if (current.offline || current.profilePhotoBusy || current.busy) return
        profilePhotoDecodeJob?.cancel()
        mutable.update {
            if (it.account?.id == owner) {
                it.copy(profilePhotoPreparing = true, profilePhotoError = null, profilePhotoDraft = null)
            } else it
        }
        profilePhotoDecodeJob = viewModelScope.launch {
            try {
                val bitmap = loadProfilePhotoForCrop(resolver, uri)
                mutable.update {
                    if (it.account?.id == owner) {
                        it.copy(profilePhotoDraft = bitmap, profilePhotoPreparing = false)
                    } else it
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Throwable) {
                mutable.update {
                    if (it.account?.id == owner) {
                        it.copy(profilePhotoPreparing = false, profilePhotoError = R.string.profile_photo_invalid)
                    } else it
                }
            }
        }
    }

    fun dismissProfilePhotoCrop() {
        val current = mutable.value
        if (current.profilePhotoBusy) return
        profilePhotoDecodeJob?.cancel()
        mutable.update {
            it.copy(profilePhotoDraft = null, profilePhotoPreparing = false, profilePhotoError = null)
        }
    }

    fun confirmProfilePhotoCrop(crop: ProfilePhotoCrop) {
        val draft = mutable.value.profilePhotoDraft ?: return
        requestProfilePhoto(
            errorLabel = R.string.profile_photo_upload_error,
            clearDraftOnSuccess = true,
        ) { owner ->
            val image = try {
                encodeCroppedProfilePhoto(draft, crop)
            } catch (_: IOException) {
                throw InvalidProfilePhoto()
            } catch (_: OutOfMemoryError) {
                throw InvalidProfilePhoto()
            }
            repository.uploadProfilePhoto(owner, image)
        }
    }

    fun uploadCroppedProfilePhoto(source: Bitmap, crop: ProfilePhotoCrop) = requestProfilePhoto(R.string.profile_photo_upload_error) { owner ->
        val image = try {
            encodeCroppedProfilePhoto(source, crop)
        } catch (_: IOException) {
            throw InvalidProfilePhoto()
        } catch (_: OutOfMemoryError) {
            throw InvalidProfilePhoto()
        }
        repository.uploadProfilePhoto(owner, image)
    }

    fun reportInvalidProfilePhoto() {
        mutable.update { it.copy(profilePhotoError = R.string.profile_photo_invalid) }
    }

    fun clearDisplayNameFeedback() {
        mutable.update { it.copy(displayNameError = null, displayNameNotice = null) }
    }

    fun updateDisplayName(rawName: String, onSuccess: () -> Unit = {}) {
        val current = mutable.value
        val owner = current.account?.id ?: return
        if (current.offline || current.busy || current.displayNameSaving) return
        val normalized = normalizeDisplayName(rawName)
        val validationError = when {
            normalized.length < DISPLAY_NAME_MIN_LENGTH -> R.string.display_name_too_short
            normalized.length > DISPLAY_NAME_MAX_LENGTH -> R.string.display_name_too_long
            normalized.contains('@') -> R.string.display_name_no_at
            else -> null
        }
        if (validationError != null) {
            mutable.update { it.copy(displayNameError = validationError, displayNameNotice = null) }
            return
        }
        mutable.update { it.copy(displayNameSaving = true, displayNameError = null, displayNameNotice = null) }
        viewModelScope.launch {
            try {
                val updated = repository.updateDisplayName(owner, normalized)
                mutable.update {
                    if (it.account?.id == owner) {
                        it.copy(account = updated, displayNameSaving = false, displayNameNotice = R.string.display_name_saved)
                    } else it
                }
                onSuccess()
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: SignInRequired) {
                if (mutable.value.account?.id == owner && repository.localAccount() == null) {
                    reset()
                    mutable.update { it.copy(error = R.string.sign_in_again) }
                } else {
                    mutable.update { if (it.account?.id == owner) it.copy(displayNameSaving = false) else it }
                }
            } catch (error: Exception) {
                val httpError = error as? HttpException
                httpError?.response()?.errorBody()?.close()
                val message = if (httpError?.code() == 429) R.string.rate_limited else R.string.display_name_save_error
                mutable.update {
                    if (it.account?.id == owner) it.copy(displayNameSaving = false, displayNameError = message) else it
                }
            }
        }
    }

    fun removeProfilePhoto() = requestProfilePhoto(R.string.profile_photo_remove_error) {
        repository.removeProfilePhoto(it)
        null
    }

    fun setRankingPhotoVisibility(shared: Boolean) {
        val photo = mutable.value.profilePhoto ?: return
        requestProfilePhoto(R.string.profile_photo_sharing_error) { repository.setRankingPhotoVisibility(it, photo, shared) }
    }

    private fun requestProfilePhoto(
        @StringRes errorLabel: Int,
        readOnly: Boolean = false,
        clearDraftOnSuccess: Boolean = false,
        request: suspend (String) -> ProfilePhoto?,
    ) {
        val current = mutable.value
        val owner = current.account?.id ?: return
        if (current.offline || (current.profilePhotoBusy && (readOnly || !profilePhotoReading))) return
        // A picker result can arrive while a recreated Profile tab is refreshing.
        profilePhotoRequest?.cancel()
        profilePhotoReading = readOnly
        mutable.update { it.copy(profilePhotoBusy = true, profilePhotoError = null) }
        profilePhotoRequest = viewModelScope.launch {
            try {
                val photo = request(owner)
                mutable.update {
                    if (it.account?.id == owner) {
                        it.copy(
                            profilePhoto = photo,
                            profilePhotoDraft = if (clearDraftOnSuccess) null else it.profilePhotoDraft,
                        )
                    } else it
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: SignInRequired) {
                if (mutable.value.account?.id == owner && repository.localAccount() == null) {
                    reset()
                    mutable.update { it.copy(error = R.string.sign_in_again) }
                }
            } catch (error: Exception) {
                val httpError = error as? HttpException
                httpError?.response()?.errorBody()?.close()
                val message = when {
                    error is InvalidProfilePhoto || httpError?.code() in listOf(400, 413) -> R.string.profile_photo_invalid
                    errorLabel == R.string.profile_photo_sharing_error && httpError?.code() in listOf(404, 409) ->
                        R.string.profile_photo_sharing_reload
                    httpError?.code() == 429 -> R.string.rate_limited
                    else -> errorLabel
                }
                mutable.update { if (it.account?.id == owner) it.copy(profilePhotoError = message) else it }
            } finally {
                if (isActive) mutable.update { if (it.account?.id == owner) it.copy(profilePhotoBusy = false) else it }
            }
        }
    }

    fun home() = perform {
        mutable.update { it.copy(screen = Screen.Home, run = null, countdown = null, reportOpen = false, reportNotice = null, offlineRun = false) }
        if (offlineSettings.connected()) refreshDashboard()
    }

    internal suspend fun pullRefreshHome(tab: HomeTab) {
        val account = mutable.value.account ?: return
        val owner = account.id
        if (!offlineSettings.connected()) {
            mutable.update { if (it.account?.id == owner) it.copy(offline = true) else it }
            return
        }
        coroutineScope {
            launch {
                try {
                    dashboard(resumeExam = false)
                    dashboardCards?.join()
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: SignInRequired) {
                    if (mutable.value.account?.id == owner && repository.localAccount() == null) {
                        reset()
                        mutable.update { it.copy(error = R.string.sign_in_again) }
                    }
                } catch (_: Exception) {
                    if (mutable.value.account?.id == owner) mutable.update { it.copy(offline = true) }
                }
            }
            launch {
                try {
                    updateAccess(owner)
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: Exception) {
                    // Keep the cached entitlement snapshot if the refresh fails.
                }
            }
            if (tab == HomeTab.Past && account.parsedGrade == SchoolGrade.G12) {
                launch {
                    try {
                        val subjects = repository.subjects("PAST")
                        mutable.update { if (it.account?.id == owner) it.copy(pastSubjects = subjects) else it }
                    } catch (cancelled: CancellationException) {
                        throw cancelled
                    } catch (_: Exception) {
                        // Keep the last past subjects list if refresh fails.
                    }
                }
            }
        }
        if (mutable.value.account?.id != owner) return
        refreshNotificationSummary(owner)
        refreshProfilePhoto()
        if (tab == HomeTab.Notes) refreshGrammarNotes(force = true)
    }

    fun leaveSession() = perform {
        val state = mutable.value
        val run = state.run
        val activePool = localPoolRun?.takeIf { it.sessionId == run?.session?.id }
        if (activePool != null && run != null && run.session.result == null) {
            val ownerId = owner()
            val answered = run.session.items.any { it.feedback != null }
            practicePool.clearActiveDraft()
            localPoolRun = null
            if (answered) {
                val nowIso = java.time.Instant.ofEpochMilli(System.currentTimeMillis().coerceAtLeast(activePool.startedAtMs)).toString()
                val request = activePool.toCommitRequest(nowIso)
                practicePool.queuePendingCommit(ownerId, request)
                try {
                    repository.commitPractice(ownerId, request)
                    practicePool.deletePendingCommit(ownerId, request.sessionId)
                    telemetry.event(ReedTelemetry.Event.PRACTICE_COMPLETED)
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (expired: SignInRequired) {
                    throw expired
                } catch (error: Exception) {
                    val code = (error as? HttpException)?.code()
                    if (code in setOf(400, 403, 404, 409)) {
                        practicePool.deletePendingCommit(ownerId, request.sessionId)
                    }
                    // Otherwise keep queued in PendingPracticeCommit for retry on reconnect/foreground.
                }
            }
        } else if (run != null && run.session.mode == Mode.PRACTICE && run.session.result == null) {
            val answered = run.session.items.any { it.feedback != null }
            if (state.offlineRun) {
                val accountId = owner()
                if (answered) {
                    offlinePractice.finish(accountId, run.session.id)
                    offlineWork.enqueueSync(accountId)
                } else {
                    offlinePractice.discard(accountId, run.session.id)
                }
            } else if (answered) {
                try {
                    repository.finish(Mode.PRACTICE, run.session.id)
                    telemetry.event(ReedTelemetry.Event.PRACTICE_COMPLETED)
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (expired: SignInRequired) {
                    throw expired
                } catch (_: Exception) {
                    // Best-effort completion: a transient network failure must not trap the user on the question screen.
                }
            }
        }
        mutable.update { it.copy(screen = Screen.Home, run = null, countdown = null, reportOpen = false, reportNotice = null, offlineRun = false) }
        if (offlineSettings.connected()) refreshDashboard()
    }

    private var grammarExpiryJob: Job? = null
    private var grammarSyncJob: Job? = null

    fun openMyanmarNotes(topicId: String? = null) {
        mutable.update { it.copy(screen = Screen.MyanmarNotes, myanmarTopicId = topicId, error = null, canRetry = false) }
    }

    fun backFromMyanmarNotes() {
        mutable.update {
            it.copy(screen = if (it.myanmarTopicId == null) Screen.Home else Screen.MyanmarNotes,
                myanmarTopicId = null, error = null, canRetry = false)
        }
    }

    fun openSubjectNotes(subject: NoteSubject, topicId: String? = null) {
        mutable.update {
            it.copy(screen = Screen.SubjectNotes, subjectNoteSubject = subject, subjectNoteTopicId = topicId,
                error = null, canRetry = false)
        }
    }

    fun backFromSubjectNotes() {
        mutable.update {
            it.copy(screen = if (it.subjectNoteTopicId == null) Screen.Home else Screen.SubjectNotes,
                subjectNoteTopicId = null, error = null, canRetry = false)
        }
    }

    fun openCustomSubjectNotes(subjectKey: String, topicId: String? = null) {
        mutable.update {
            it.copy(screen = Screen.CustomSubjectNotes, customNoteSubjectKey = subjectKey,
                customNoteTopicId = topicId, error = null, canRetry = false)
        }
    }

    fun backFromCustomSubjectNotes() {
        mutable.update {
            it.copy(screen = if (it.customNoteTopicId == null) Screen.Home else Screen.CustomSubjectNotes,
                customNoteTopicId = null, error = null, canRetry = false)
        }
    }

    fun openGrammarTopics() {
        mutable.update { it.copy(screen = Screen.GrammarTopics, error = null, canRetry = false) }
        refreshGrammarNotes(force = false)
    }

    fun refreshGrammarNotes(force: Boolean = true) {
        if (!force && grammarSyncJob?.isActive == true) return
        grammarSyncJob?.cancel()
        grammarSyncJob = viewModelScope.launch {
            val ownerId = mutable.value.account?.id ?: return@launch
            val local = GrammarNotesStore.load(context)
            mutable.update { if (it.account?.id == ownerId) it.copy(grammarCatalog = local) else it }
            if (!offlineSettings.connected()) return@launch
            mutable.update { it.copy(grammarSyncing = true) }
            try {
                updateAccess(ownerId)
                val remote = repository.grammarNotes(ownerId)
                val merged = GrammarNotesStore.saveSynced(context, remote)
                mutable.update {
                    if (it.account?.id == ownerId) it.copy(grammarCatalog = if (it.access?.fullPremium == true) merged else merged.notesOnly())
                    else it
                }
                val access = mutable.value.access
                if (access?.fullPremium == true && merged.topics.any { it.items.isNotEmpty() }) {
                    val full = access.active.filter { it.scope == "ALL" }
                    if (full.all { it.expiresAt != null }) {
                        val expiry = full.maxOf { java.time.Instant.parse(it.expiresAt).toEpochMilli() }
                        val remaining = expiry - java.time.Instant.parse(access.checkedAt).toEpochMilli()
                        grammarExpiryJob?.cancel()
                        grammarExpiryJob = viewModelScope.launch {
                            delay(remaining.coerceAtLeast(0))
                            mutable.update { if (it.grammarCatalog === merged) it.copy(grammarCatalog = merged.notesOnly()) else it }
                        }
                    }
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                // Keep local/bundled Grammar catalog when offline or when the backend has not seeded Grammar notes.
            } finally {
                mutable.update { it.copy(grammarSyncing = false) }
            }
        }
    }

    fun openGrammarTopic(topicId: String) {
        mutable.update { it.copy(screen = Screen.GrammarDetail, grammarTopicId = topicId, error = null, canRetry = false) }
    }

    fun backFromGrammarDetail() {
        mutable.update { it.copy(screen = Screen.GrammarTopics, error = null, canRetry = false) }
    }

    fun backFromGrammarTopics() {
        mutable.update { it.copy(screen = Screen.Home, error = null, canRetry = false) }
    }

    private suspend fun dashboard(resumeExam: Boolean = false) = coroutineScope {
        dashboardCards?.cancel()
        val owner = mutable.value.account?.id ?: return@coroutineScope
        if (!offlineSettings.connected()) {
            mutable.update { it.copy(offline = true) }
            return@coroutineScope
        }
        // Check the exam first. History and progress can finalize an expired exam as a side effect.
        val exam = repository.active(Mode.EXAM)
        if (mutable.value.account?.id != owner) return@coroutineScope
        mutable.update { it.copy(activeExam = exam, offline = false) }
        if (resumeExam && exam != null && mutable.value.screen == Screen.Home) {
            show(exam)
            return@coroutineScope
        }
        // The exam gate is complete. Do not keep sign-in or the other cards waiting on a slow read.
        dashboardCards = viewModelScope.launch {
            try {
                coroutineScope {
                    launch { loadCard(owner, { repository.summary() }) { copy(summary = it) } }
                    launch {
                        loadCard(owner, { repository.history(null) }) {
                            copy(history = it.items.filterNot { item -> item.mode == Mode.PRACTICE && item.status == SessionStatus.ACTIVE })
                        }
                    }
                    launch {
                        loadCard(owner, { competitions.dailyExamToday() }) {
                            copy(dailyExam = dailyExam.copy(today = it, todayAnchorElapsedMs = SystemClock.elapsedRealtime()))
                        }
                    }
                }
            } catch (_: SignInRequired) {
                if (mutable.value.account?.id == owner && repository.localAccount() == null) {
                    reset()
                    mutable.update { it.copy(error = R.string.sign_in_again) }
                }
            }
        }
    }

    private suspend fun <T> loadCard(owner: String, read: suspend () -> T, apply: PracticeState.(T) -> PracticeState) {
        val result = try {
            read()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (expired: SignInRequired) {
            throw expired
        } catch (_: Exception) {
            // Preserve the last value. A failed card must not take the others offline.
            return
        }
        mutable.update { state ->
            if (state.account?.id == owner && state.screen == Screen.Home) apply(state, result) else state
        }
    }

    private fun requireCurriculumThen(action: () -> Unit) {
        val account = mutable.value.account
        if (account != null && !account.hasCurriculum && account.curriculumRequired) {
            pendingCurriculumAction = action
            mutable.update { it.copy(screen = Screen.CurriculumSetup, error = null, canRetry = false) }
            return
        }
        action()
    }

    fun cancelCurriculumSetup() {
        pendingCurriculumAction = null
        home()
    }

    fun saveCurriculum(grade: SchoolGrade, combination: SubjectCombination) {
        if (mutable.value.busy || mutable.value.curriculumSaving) return
        val owner = mutable.value.account?.id ?: return
        mutable.update { it.copy(curriculumSaving = true, error = null, canRetry = false) }
        viewModelScope.launch {
            try {
                val updated = repository.updateCurriculum(owner, grade, combination)
                catalogRequest?.cancel()
                val allPacks = mutable.value.local.packs.filter {
                    it.matchesCurriculum(updated.schoolGrade, updated.subjectCombination)
                }
                val action = pendingCurriculumAction
                pendingCurriculumAction = null
                mutable.update {
                    it.copy(
                        account = updated,
                        curriculumSaving = false,
                        subjects = emptyList(), pastSubjects = null,
                        topics = emptyList(),
                        setup = Setup(Mode.PRACTICE),
                        collection = emptyList(),
                        collectionSubject = null,
                        collectionTopic = null,
                        nextCollection = null,
                        local = it.local.copy(packs = allPacks, catalog = emptyList(), catalogNext = null,
                            catalogLoaded = false, catalogFailed = false, catalogLoading = false, selectedPack = null),
                        dailyExam = it.dailyExam.copy(today = null, leaderboard = null, result = null),
                    )
                }
                if (action != null) {
                    action()
                } else if (mutable.value.screen == Screen.CurriculumSetup) {
                    home()
                } else if (offlineSettings.connected()) {
                    refreshDashboard()
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: SignInRequired) {
                reset()
                mutable.update { it.copy(error = R.string.sign_in_again, curriculumSaving = false) }
            } catch (error: Exception) {
                val code = (error as? HttpException)?.response()?.errorBody()?.use { body ->
                    runCatching { JsonParser.parseReader(body.charStream()).asJsonObject.get("code").asString }.getOrNull()
                }
                val message = when {
                    code == "ACTIVE_EXAM_EXISTS" -> R.string.curriculum_active_exam_blocked
                    error is IOException -> R.string.connection_error
                    else -> R.string.curriculum_save_error
                }
                mutable.update { it.copy(curriculumSaving = false, error = message) }
            }
        }
    }

    fun resumeExam() = perform {
        val previous = mutable.value.activeExam
        val session = previous?.let { repository.session(Mode.EXAM, it.id) } ?: repository.active(Mode.EXAM)
        if (session != null) show(session)
        else dashboard()
    }

    fun loadPastSubjects() = perform {
        val account = mutable.value.account ?: return@perform
        if (account.parsedGrade != SchoolGrade.G12) return@perform
        val subjects = repository.subjects("PAST")
        mutable.update { if (it.account == account) it.copy(pastSubjects = subjects) else it }
    }

    fun pastLibrary() = perform { openOfflineLibrary(past = true) }

    fun subjects(mode: Mode) = requireCurriculumThen {
        perform {
            if (!offlineSettings.connected() && mode == Mode.PRACTICE) {
                openOfflineLibrary()
                return@perform
            }
            mutable.update { it.copy(screen = Screen.Subjects, setup = Setup(mode), subjects = emptyList(), premiumSubjects = emptyList()) }
            refreshAccess(owner())
            val subjects = repository.subjects(mutable.value.setup.bank)
            mutable.update { it.copy(subjects = subjects) }
            val premium = repository.premiumSubjects()
            mutable.update { it.copy(premiumSubjects = premium) }
        }
    }

    fun topics(subject: Subject, past: Boolean = false) = perform {
        val mode = if (past) Mode.PRACTICE else mutable.value.setup.mode
        mutable.update { it.copy(screen = Screen.Topics, setup = Setup(mode, subject, past = past), topics = emptyList()) }
        val topics = repository.topics(subject.id, mutable.value.setup.bank)
        mutable.update { it.copy(topics = topics) }
        telemetry.event(ReedTelemetry.Event.SUBJECT_SELECTED)
    }

    fun toggleTopic(id: String) {
        if (mutable.value.busy || mutable.value.topics.any { it.id == id && it.locked }) return
        mutable.update {
            it.copy(setup = if (it.setup.mode == Mode.PRACTICE) it.setup.chapter(id).copy(
                quizType = "SINGLE_CHOICE".takeIf { _ -> it.setup.skipType(it.topics.find { topic -> topic.id == id }) })
                else it.setup.copy(topicIds = it.setup.topicIds.toggle(id), available = null))
        }
    }

    fun selectQuizType(type: String) {
        if (mutable.value.busy) return
        mutable.update { it.copy(setup = it.setup.copy(quizType = type, subsection = null, available = null)) }
    }

    fun configure() = selectSection(null)

    fun selectSection(section: String?) = perform {
        val offline = mutable.value.screen == Screen.OfflineSetup
        mutable.update { it.copy(screen = if (offline) Screen.OfflineSetup else Screen.Setup,
            setup = it.setup.copy(subsection = section, available = null)) }
        if (offline) {
            refreshOfflineCount()
        } else {
            val setup = mutable.value.setup
            if (setup.mode == Mode.PRACTICE && setup.topicIds.size == 1) preparePracticePool()
            else checkAvailability()
        }
    }

    fun previousPracticeStep() {
        val state = mutable.value
        if (state.busy) return
        val setup = state.setup
        when {
            state.screen == Screen.OfflineSetup && setup.available != null ->
                mutable.update { it.copy(setup = setup.copy(available = null, subsection = null)) }
            setup.skipType(state.topics.find { it.id in setup.topicIds }) ->
                mutable.update { it.copy(setup = setup.chapter()) }
            setup.quizType != null -> mutable.update { it.copy(setup = setup.copy(quizType = null, subsection = null)) }
            setup.mode == Mode.PRACTICE && setup.topicIds.isNotEmpty() -> mutable.update { it.copy(setup = setup.chapter()) }
            state.screen == Screen.OfflineSetup -> perform { openOfflineLibrary(setup.past) }
            setup.past -> home()
            else -> subjects(setup.mode)
        }
    }

    fun editTopics() {
        if (!mutable.value.busy) mutable.update { it.copy(screen = Screen.Topics, setup = it.setup.copy(available = null, subsection = null), error = null, canRetry = false) }
    }

    fun changeLimits(count: Int? = null, minutes: Int? = null) {
        if (mutable.value.busy) return
        mutable.update { it.copy(setup = it.setup.copy(count = count ?: it.setup.count, minutes = minutes ?: it.setup.minutes)) }
    }

    private suspend fun checkAvailability() {
        val availability = repository.count(mutable.value.setup)
        mutable.update { it.copy(setup = it.setup.copy(available = availability.count)) }
    }

    private suspend fun preparePracticePool() {
        val state = mutable.value
        val setup = state.setup
        val subject = setup.subject ?: return checkAvailability()
        val topicId = setup.topicIds.singleOrNull() ?: return checkAvailability()
        val topic = state.topics.firstOrNull { it.id == topicId }
        if (topic?.locked == true) {
            mutable.update { it.copy(setup = it.setup.copy(available = 0)) }
            return
        }
        val ownerId = owner()
        val scopeKey = practiceScopeKey(subject.id, topicId, setup.bank, setup.quizType, setup.subsection)
        val cached = practicePool.scope(ownerId, scopeKey)
        val hasMatchingVersion = topic != null &&
            !topic.contentVersion.isNullOrBlank() &&
            cached != null &&
            cached.questionCount > 0 &&
            cached.topicVersion == topic.contentVersion
        if (hasMatchingVersion) {
            mutable.update { it.copy(setup = it.setup.copy(available = cached.questionCount)) }
            return
        }
        if (topic?.chapterNumber == 1 && !topic.contentVersion.isNullOrBlank()) {
            val bundled = practicePool.bundledChapter1Pool(
                subjectId = subject.id,
                topicId = topicId,
                expectedTopicVersion = topic.contentVersion,
                bank = setup.bank,
                quizType = setup.quizType,
                subsection = setup.subsection,
            )
            if (bundled != null) {
                practicePool.savePool(ownerId, scopeKey, setup, bundled)
                mutable.update { it.copy(setup = it.setup.copy(available = bundled.count)) }
                return
            }
        }
        try {
            val response = repository.practicePool(
                ownerId = ownerId,
                subjectId = subject.id,
                topicId = topicId,
                bank = setup.bank,
                quizType = setup.quizType,
                subsection = setup.subsection,
                knownVersion = cached?.version,
            )
            if (response.unchanged && cached != null) {
                practicePool.touchScope(ownerId, scopeKey, response.topicVersion)
            } else {
                practicePool.savePool(ownerId, scopeKey, setup, response)
            }
            mutable.update { it.copy(setup = it.setup.copy(available = response.count)) }
        } catch (error: HttpException) {
            if (error.code() != 404) throw error
            error.response()?.errorBody()?.close()
            checkAvailability()
        } catch (error: IOException) {
            if (topic?.chapterNumber == 1 && cached == null) {
                val bundled = practicePool.bundledChapter1Pool(
                    subjectId = subject.id,
                    topicId = topicId,
                    expectedTopicVersion = null,
                    bank = setup.bank,
                    quizType = setup.quizType,
                    subsection = setup.subsection,
                    allowUnverifiedFallback = true,
                )
                if (bundled != null) {
                    practicePool.savePool(ownerId, scopeKey, setup, bundled)
                    mutable.update { it.copy(setup = it.setup.copy(available = bundled.count)) }
                    return
                }
            }
            throw error
        }
    }

    fun start() = perform {
        val state = mutable.value
        val setup = state.setup
        val subject = requireNotNull(setup.subject)
        val count = setup.sessionCount.takeIf { it > 0 } ?: return@perform
        if (setup.mode == Mode.PRACTICE && setup.topicIds.size == 1) {
            val topicId = setup.topicIds.single()
            val topic = state.topics.firstOrNull { it.id == topicId }
            val accessBlocked = topic?.chapterNumber != null && topic.chapterNumber != 1 && state.access?.access == "FREE"
            if (topic != null && !topic.locked && !accessBlocked) {
                val local = practicePool.buildLocalSession(owner(), setup, topic)
                if (local != null) {
                    val (session, active) = local
                    localPoolRun = active
                    display(session)
                    practiceCueEvents.tryEmit(PracticeCue.Start)
                    telemetry.event(ReedTelemetry.Event.PRACTICE_STARTED)
                    return@perform
                }
            }
        }
        val input = LearningInput(subject.id, "", count, setup.topicIds.toList(),
            setup.minutes.takeIf { setup.mode == Mode.EXAM }, bank = setup.bank,
            quizType = setup.quizType, subsection = setup.subsection)
        startSession(input, Screen.Setup)
        if (setup.mode == Mode.PRACTICE && mutable.value.screen == Screen.Question) practiceCueEvents.tryEmit(PracticeCue.Start)
    }

    fun startCollection(question: CollectionQuestion? = null) = perform {
        val screen = mutable.value.screen
        val subjectId = question?.subjectId ?: mutable.value.collectionSubject?.id ?: return@perform
        val topics = if (question == null) listOfNotNull(mutable.value.collectionTopic?.id) else emptyList()
        startSession(LearningInput(subjectId, "", if (question == null) 10 else 1, topics,
            questionId = question?.questionId), screen)
    }

    fun retryMissedQuestions() = perform {
        val current = mutable.value
        val session = current.run?.session ?: return@perform
        if (current.screen != Screen.Results || session.retryQuestionCount <= 0) return@perform
        if (current.offlineRun) localWrite { offlinePractice.retryMissed(it, session.id) }
        else {
            val localRetry = practicePool.buildRetrySession(owner(), session)
            if (localRetry != null) {
                val (retrySession, active) = localRetry
                localPoolRun = active
                display(retrySession)
                practiceCueEvents.tryEmit(PracticeCue.Start)
                telemetry.event(ReedTelemetry.Event.PRACTICE_STARTED)
                return@perform
            }
            val subjectId = session.subject?.id ?: return@perform
            startSession(LearningInput(subjectId, "", session.retryQuestionCount, emptyList(),
                retrySessionId = session.id), Screen.Results)
        }
    }

    private suspend fun startSession(input: LearningInput, source: Screen) {
        val owner = mutable.value.account ?: throw SignInRequired()
        val requestId = pendingStart?.takeIf { it.first == source && it.second.copy(requestId = "") == input }?.second?.requestId
            ?: UUID.randomUUID().toString()
        val request = input.copy(requestId = requestId)
        pendingStart = source to request
        val session = if (request.durationMinutes != null) {
            try {
                repository.startExam(request)
            } catch (error: HttpException) {
                if (error.code() != 409) throw error
                repository.active(Mode.EXAM) ?: throw error
            }
        } else repository.start(owner.id, request, source)
        show(session)
        refreshAccess(owner.id)
        telemetry.event(if (session.mode == Mode.EXAM) ReedTelemetry.Event.EXAM_STARTED else ReedTelemetry.Event.PRACTICE_STARTED)
        pendingStart = null
    }

    fun select(optionId: String) {
        val run = mutable.value.run ?: return
        if (mutable.value.busy || run.session.result != null || examTimeUp()) return
        if (mutable.value.offlineRun) {
            perform { showOffline(offlinePractice.draft(owner(), run.session.id, run.item.id, run.item.select(optionId, run.draft))) }
        } else if (run.session.mode == Mode.EXAM) {
            val nextSelected = run.item.select(optionId, run.item.selectedIds.toSet()).toList()
            val targetItem = run.item
            val updatedItems = run.session.items.toMutableList().also {
                it[run.index] = targetItem.copy(visited = true, selectedIds = nextSelected)
            }
            mutable.update { state ->
                val activeRun = state.run ?: return@update state
                if (activeRun.session.id != run.session.id) return@update state
                state.copy(
                    run = activeRun.copy(session = activeRun.session.copy(items = updatedItems)),
                    dailyExam = state.dailyExam.copy(unacknowledgedItemIds = state.dailyExam.unacknowledgedItemIds - targetItem.id),
                )
            }
            if (run.session.isDailyExam) {
                dailyExamDrafts.select(run.session.id, targetItem.id, nextSelected)
            } else {
                examWrites.select(run.session.id, targetItem.id, nextSelected)
            }
        } else {
            mutable.update { it.copy(run = run.copy(draft = run.item.select(optionId, run.draft))) }
        }
    }

    fun typeAnswer(text: String) {
        mutable.update { state ->
            val run = state.run
            if (state.busy || run == null || !run.item.revision.fillBlank || run.item.feedback != null || text.length > 400) state
            else state.copy(run = run.copy(typed = text))
        }
    }

    fun answer() = perform {
        val run = mutable.value.run ?: return@perform
        val text = run.typed.takeIf { run.item.revision.fillBlank }
        if (run.session.mode != Mode.PRACTICE || run.item.feedback != null || (text?.isBlank() ?: run.draft.isEmpty())) return@perform
        if (mutable.value.offlineRun) {
            localWrite { offlinePractice.answer(it, run.session.id, run.item.id, text) }
            mutable.value.run?.item?.feedback?.isCorrect?.let(::announcePracticeGrade)
            return@perform
        }
        val activePool = localPoolRun?.takeIf { it.sessionId == run.session.id }
        if (activePool != null) {
            val ownerId = owner()
            val poolItem = practicePool.questionByRevision(ownerId, run.item.revision.id)
            if (poolItem != null) {
                val localGrade = poolItem.grade(run.draft.toList(), text)
                val answeredAtIso = java.time.Instant.ofEpochMilli(System.currentTimeMillis().coerceAtLeast(activePool.startedAtMs)).toString()
                val updatedActive = activePool.recordAnswer(run.item.id, localGrade, answeredAtIso)
                localPoolRun = updatedActive
                practicePool.saveActiveDraft(updatedActive)
                val item = run.item.copy(
                    visited = true,
                    selectedIds = localGrade.selectedOptionIds,
                    feedback = Feedback(
                        localGrade.isCorrect,
                        localGrade.correctOptionIds,
                        localGrade.explanation,
                        localGrade.explanationImage,
                    ),
                )
                val items = run.session.items.toMutableList().also { it[run.index] = item }
                mutable.update { it.copy(run = run.copy(session = run.session.copy(items = items))) }
                announcePracticeGrade(localGrade.isCorrect)
                return@perform
            }
        }
        val grade = repository.answer(run.session.id, run.item.id, run.draft.toList(), text)
        val correctIds = grade.correctOptionIds ?: listOf(grade.correctOptionId)
        val recordedSelection = if (run.item.revision.fillBlank) {
            listOfNotNull(
                if (grade.isCorrect) correctIds.firstOrNull()
                else run.item.revision.options.firstOrNull { it.id !in correctIds }?.id
            )
        } else run.draft.toList()
        val item = run.item.copy(visited = true, selectedIds = recordedSelection, feedback = Feedback(
            grade.isCorrect, correctIds, grade.explanation, grade.explanationImage,
        ))
        val items = run.session.items.toMutableList().also { it[run.index] = item }
        mutable.update { it.copy(run = run.copy(session = run.session.copy(items = items))) }
        announcePracticeGrade(grade.isCorrect)
    }

    private fun announcePracticeGrade(correct: Boolean) {
        practiceCueEvents.tryEmit(if (correct) PracticeCue.Correct else PracticeCue.Incorrect)
    }

    fun advance() {
        val run = mutable.value.run ?: return
        if (run.session.mode == Mode.PRACTICE && run.isLast) finish() else jump(run.index + 1)
    }

    fun jump(index: Int) {
        if (mutable.value.busy) return
        val run = mutable.value.run ?: return
        val updated = run.move(index)
        if (updated == run) return
        perform {
            if (mutable.value.offlineRun) showOffline(offlinePractice.jump(owner(), run.session.id, index))
            else {
                remember(updated)
                mutable.update { it.copy(run = updated, reportNotice = null) }
                visitExamItem(updated)
            }
        }
    }

    fun mark() {
        val run = mutable.value.run ?: return
        if (mutable.value.busy || examTimeUp()) return
        if (run.session.isDailyExam) {
            val nextMarked = !run.item.marked
            val items = run.session.items.toMutableList().also {
                it[run.index] = run.item.copy(visited = true, marked = nextMarked)
            }
            mutable.update { state ->
                if (state.run?.session?.id != run.session.id) state
                else state.copy(run = state.run.copy(session = state.run.session.copy(items = items)))
            }
            dailyExamDrafts.setMarked(run.session.id, run.item.id, nextMarked)
            return
        }
        perform {
            val currentRun = mutable.value.run ?: return@perform
            if (!examTimeUp()) saveExam(currentRun, ExamAnswerInput(marked = !currentRun.item.marked))
        }
    }

    private suspend fun visitExamItem(run: LearningRun) {
        if (run.session.mode != Mode.EXAM || run.session.result != null || run.item.visited || examTimeUp()) return
        if (run.session.isRanked) {
            val items = run.session.items.toMutableList().also { it[run.index] = run.item.copy(visited = true) }
            mutable.update { state ->
                if (state.run?.session?.id != run.session.id) state
                else state.copy(run = state.run.copy(session = state.run.session.copy(items = items)))
            }
            return
        }
        saveExam(run, ExamAnswerInput())
    }

    private suspend fun saveExam(run: LearningRun, input: ExamAnswerInput) {
        val session = try {
            repository.saveExam(run.session.id, run.item.id, input)
        } catch (error: HttpException) {
            if (error.code() != 410 && error.code() != 409) throw error
            val refreshed = repository.session(Mode.EXAM, run.session.id)
            if (refreshed.result == null) throw error
            refreshed
        }
        display(session)
    }

    fun finish() = perform {
        val run = mutable.value.run ?: return@perform
        val activePool = localPoolRun?.takeIf { it.sessionId == run.session.id }
        if (activePool != null) {
            val ownerId = owner()
            val nowMs = System.currentTimeMillis().coerceAtLeast(activePool.startedAtMs)
            val nowIso = java.time.Instant.ofEpochMilli(nowMs).toString()
            val request = activePool.toCommitRequest(nowIso)
            practicePool.queuePendingCommit(ownerId, request)
            practicePool.clearActiveDraft()
            localPoolRun = null
            try {
                val committed = repository.commitPractice(ownerId, request)
                practicePool.deletePendingCommit(ownerId, request.sessionId)
                display(committed)
                practiceCueEvents.tryEmit(PracticeCue.Complete)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (expired: SignInRequired) {
                throw expired
            } catch (error: Exception) {
                val httpCode = (error as? HttpException)?.code()
                if (httpCode == 403) {
                    val code = (error as HttpException).response()?.errorBody()?.use { body ->
                        runCatching { JsonParser.parseReader(body.charStream()).asJsonObject.get("code").asString }.getOrNull()
                    }
                    if (code == "PREMIUM_LOCKED") {
                        practicePool.deletePendingCommit(ownerId, request.sessionId)
                        throw error
                    }
                }
                if (error is IOException || httpCode == 429 || (httpCode != null && httpCode >= 500)) {
                    val missedRevisionIds = run.session.items
                        .filter { it.feedback?.isCorrect != true }
                        .map { it.revision.id }
                    val retryCount = if (practicePool.canRetryLocally(ownerId, missedRevisionIds)) {
                        missedRevisionIds.distinct().size
                    } else {
                        0
                    }
                    display(buildLocalCompletedSession(run.session, activePool.startedAtMs, nowMs, nowIso, retryCount))
                    practiceCueEvents.tryEmit(PracticeCue.Complete)
                    telemetry.event(ReedTelemetry.Event.PRACTICE_COMPLETED)
                } else {
                    practicePool.deletePendingCommit(ownerId, request.sessionId)
                    throw error
                }
            }
            return@perform
        }
        if (mutable.value.offlineRun) localWrite { offlinePractice.finish(it, run.session.id) }
        else if (run.session.mode == Mode.EXAM) {
            val id = run.session.id
            if (run.session.isDailyExam) {
                val submission = dailyExamDrafts.submissionFor(run.session)
                if (mutable.value.run?.session?.id != id) return@perform
                val submitted = try {
                    repository.finish(Mode.EXAM, id, submission)
                } catch (error: HttpException) {
                    if (error.code() != 409 && error.code() != 410) throw error
                    error.response()?.errorBody()?.close()
                    repository.session(Mode.EXAM, id)
                }
                display(submitted)
                return@perform
            }
            val submission = examWrites.flush(id)
            if (mutable.value.run?.session?.id != id) return@perform
            try {
                display(repository.finish(Mode.EXAM, id, submission))
            } catch (error: HttpException) {
                if (error.code() != 409) throw error
                error.response()?.errorBody()?.close()
                val server = repository.session(Mode.EXAM, id)
                if (server.result != null) {
                    display(server)
                } else {
                    examWrites.compare(id, server.items.associate { it.id to it.selectedIds })
                    display(repository.finish(Mode.EXAM, id, examWrites.flush(id)))
                }
            }
        } else display(repository.finish(run.session.mode, run.session.id))
        if (run.session.mode == Mode.PRACTICE && run.session.result == null &&
            mutable.value.run?.session?.result != null) {
            practiceCueEvents.tryEmit(PracticeCue.Complete)
        }
    }

    fun timeExpired() {
        val run = mutable.value.run ?: return
        if (mutable.value.busy || run.session.mode != Mode.EXAM || run.session.result != null ||
            !examTimeUp() || autoSubmitAttempt == run.session.id) return
        val sessionId = run.session.id
        autoSubmitAttempt = sessionId
        if (run.session.isDailyExam) {
            viewModelScope.launch {
                delay(kotlin.random.Random.nextLong(150L, 2_000L))
                val current = mutable.value
                if (!current.busy && current.run?.session?.id == sessionId && current.run.session.result == null) {
                    refreshExpired()
                }
            }
            return
        }
        refreshExpired()
    }

    fun refreshExpired() = perform(diagnostic = ReedTelemetry.Diagnostic.EXAM_REFRESH) {
        val run = mutable.value.run ?: return@perform
        val refreshed = if (run.session.isDailyExam && run.session.result == null) {
            val submission = dailyExamDrafts.submissionFor(run.session)
            try {
                repository.finish(Mode.EXAM, run.session.id, submission)
            } catch (error: HttpException) {
                if (error.code() != 409 && error.code() != 410) throw error
                error.response()?.errorBody()?.close()
                repository.session(Mode.EXAM, run.session.id)
            }
        } else {
            repository.session(Mode.EXAM, run.session.id)
        }
        if (refreshed.result == null) autoSubmitAttempt = null
        display(refreshed)
    }

    fun synchronize() {
        val current = mutable.value
        val run = current.run ?: return
        if (run.session.isDailyExam) return
        if (current.screen != Screen.Question || run.session.mode != Mode.EXAM || current.busy || synchronization?.isActive == true) return
        synchronization = viewModelScope.launch {
            try {
                val refreshed = repository.session(Mode.EXAM, run.session.id)
                val latest = mutable.value
                if (latest.screen != Screen.Question || latest.busy || latest.run !== run) return@launch
                if (refreshed.result != null) {
                    retryWork = null
                    mutable.update { it.copy(error = null, offline = false, canRetry = false) }
                    display(refreshed)
                } else if (latest.canRetry) {
                    mutable.update { it.copy(countdown = ExamCountdown.from(refreshed, SystemClock.elapsedRealtime()), offline = false) }
                } else {
                    display(refreshed)
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: SignInRequired) {
                if (mutable.value.account == current.account) reset()
            } catch (_: Exception) {
                // Keep the monotonic countdown and any pending user action during a transient outage.
            }
        }
    }

    private fun examTimeUp() = mutable.value.countdown?.secondsAt(SystemClock.elapsedRealtime()) == 0L

    private suspend fun show(session: LearningSession) {
        val run = display(session)
        if (session.items.isNotEmpty()) visitExamItem(run)
    }

    private fun display(incoming: LearningSession): LearningRun {
        if (incoming.mode == Mode.EXAM && incoming.result != null) examWrites.clear()
        if (incoming.isDailyExam && incoming.result != null) dailyExamDrafts.clear(incoming.id)
        val session = when {
            incoming.mode != Mode.EXAM || incoming.result != null -> incoming
            incoming.isDailyExam -> dailyExamDrafts.overlay(incoming)
            else -> incoming.copy(items = incoming.items.map { item ->
                examWrites.choices(incoming.id, item.id)?.let { item.copy(selectedIds = it, visited = true) } ?: item
            })
        }
        val existing = mutable.value.run?.takeIf { it.session.id == session.id }
        if (existing != null && existing.session.result == null && session.result != null) {
            telemetry.event(if (session.mode == Mode.EXAM) ReedTelemetry.Event.EXAM_COMPLETED else ReedTelemetry.Event.PRACTICE_COMPLETED)
        }
        val remembered = saved.get<String>("item").takeIf { saved.get<String>("session") == session.id }
        val index = session.resumeIndex(existing?.session?.items?.getOrNull(existing.index)?.id ?: remembered)
        val run = LearningRun(session, index)
        remember(run)
        mutable.update {
            val event = session.competitionEventId
            val isDaily = session.isDailyExam
            it.copy(screen = when {
                session.items.isEmpty() && session.result == null -> Screen.AccessLocked
                session.result == null -> Screen.Question
                isDaily -> Screen.DailyExamResult
                event != null -> Screen.CompetitionResult
                else -> Screen.Results
            }, run = run,
                countdown = ExamCountdown.from(session, SystemClock.elapsedRealtime()), reportNotice = null,
                reportOpen = it.reportOpen && session.result == null, offlineRun = false,
                competitive = if (event != null && session.result != null) it.competitive.copy(
                    resultEventId = event, result = null, reconnecting = false,
                ) else it.competitive,
                dailyExam = if (isDaily && session.result != null) it.dailyExam.copy(
                    result = null, resultDate = null, unacknowledgedItemIds = emptySet(),
                ) else if (session.result != null || existing == null) it.dailyExam.copy(unacknowledgedItemIds = emptySet())
                else it.dailyExam)
        }
        if (session.isDailyExam && session.result != null) {
            viewModelScope.launch {
                runCatching { competitions.dailyExamResult() }.onSuccess { res ->
                    mutable.update { state -> state.copy(dailyExam = state.dailyExam.copy(result = res)) }
                }
            }
        }
        return run
    }

    private fun remember(run: LearningRun) {
        saved["session"] = run.session.id
        saved["item"] = run.session.items.getOrNull(run.index)?.id
    }

    fun openExamReminder() {
        viewModelScope.launch {
            // Never interrupt a sitting or confirm entry on the learner’s behalf.
            val ready = withTimeoutOrNull(15_000) {
                state.first { !it.busy && it.account != null }
            }
            if (ready?.screen == Screen.Home) openDailyExamDetails()
        }
    }

    fun openNotificationsFromSystemAlert(tab: NotificationsTab) {
        viewModelScope.launch {
            val ready = withTimeoutOrNull(15_000) {
                state.first { !it.busy && it.account != null }
            } ?: return@launch
            if (ready.screen != Screen.Question) openNotifications(tab)
        }
    }

    fun openDailyExamDetails() = requireCurriculumThen {
        perform {
            mutable.update { it.copy(screen = Screen.DailyExamDetails, dailyExam = it.dailyExam.copy(confirmStartOpen = false, error = null)) }
            if (offlineSettings.connected()) {
                val summary = competitions.dailyExamToday()
                val anchor = SystemClock.elapsedRealtime()
                mutable.update { it.copy(dailyExam = it.dailyExam.copy(today = summary, todayAnchorElapsedMs = anchor), offline = false) }
            }
        }
    }

    fun setDailyExamStartConfirm(open: Boolean) {
        if (!mutable.value.busy) {
            mutable.update { it.copy(dailyExam = it.dailyExam.copy(confirmStartOpen = open)) }
        }
    }

    fun joinDailyExam() = requireCurriculumThen {
        perform {
            mutable.update { it.copy(dailyExam = it.dailyExam.copy(confirmStartOpen = false, unacknowledgedItemIds = emptySet())) }
            val session = competitions.dailyExamEnter()
            show(session)
            telemetry.event(ReedTelemetry.Event.COMPETITION_ENTERED)
        }
    }

    fun openDailyExamResult(day: String? = null, fromHistory: Boolean = false) = requireCurriculumThen {
        perform {
            mutable.update {
                it.copy(
                    screen = Screen.DailyExamResult,
                    dailyExam = it.dailyExam.copy(result = null, resultDate = day, resultFromHistory = fromHistory, error = null),
                )
            }
            val res = competitions.dailyExamResult(day)
            mutable.update { it.copy(dailyExam = it.dailyExam.copy(result = res), offline = false) }
        }
    }

    fun backFromDailyExamResult() {
        if (mutable.value.dailyExam.resultFromHistory) {
            mutable.update {
                it.copy(
                    screen = Screen.CompetitionHistory,
                    dailyExam = it.dailyExam.copy(resultFromHistory = false),
                )
            }
        } else {
            home()
        }
    }

    fun openDailyExamLeaderboard(request: DailyExamLeaderboardRequest = DailyExamLeaderboardRequest()) = requireCurriculumThen {
        val grade = request.grade ?: mutable.value.account?.schoolGrade
        val nextReq = request.copy(grade = grade)
        mutable.update {
            it.copy(
                screen = Screen.DailyExamLeaderboard,
                error = null,
                canRetry = false,
                dailyExam = it.dailyExam.copy(leaderboardRequest = nextReq, leaderboard = null, reconnecting = false),
            )
        }
    }

    suspend fun pollDailyExamLeaderboard(): Boolean {
        val snapshot = mutable.value
        if (snapshot.screen != Screen.DailyExamLeaderboard) return false
        val req = snapshot.dailyExam.leaderboardRequest
        return try {
            val board = competitions.dailyExamLeaderboard(req)
            mutable.update { current ->
                if (current.screen != Screen.DailyExamLeaderboard || current.dailyExam.leaderboardRequest != req) current
                else current.copy(offline = false, dailyExam = current.dailyExam.copy(leaderboard = board, reconnecting = false))
            }
            board.rankingStatus != "FINAL"
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: SignInRequired) {
            if (mutable.value.account == snapshot.account) reset()
            false
        } catch (_: Exception) {
            mutable.update { current ->
                if (current.screen != Screen.DailyExamLeaderboard) current
                else current.copy(dailyExam = current.dailyExam.copy(reconnecting = true))
            }
            true
        }
    }

    fun loadDailyExamHistory(more: Boolean = false) = perform {
        val offset = if (more) mutable.value.dailyExam.nextHistory ?: return@perform else 0
        val page = competitions.dailyExamHistory(20, offset)
        mutable.update {
            val combined = if (more) it.dailyExam.history + page.items else page.items
            it.copy(dailyExam = it.dailyExam.copy(history = combined, nextHistory = page.next))
        }
    }

    fun openDailyExamHistory() {
        mutable.update { it.copy(screen = Screen.CompetitionHistory, error = null, canRetry = false) }
        if (offlineSettings.connected()) {
            loadDailyExamHistory(more = false)
        }
    }

    fun competitionHub() = requireCurriculumThen {
        perform {
            mutable.update { it.copy(screen = Screen.CompetitionHub, run = null) }
            if (!offlineSettings.connected()) return@perform
            coroutineScope {
                val customDeferred = async { runCatching { competitions.customCompetitions().items }.getOrDefault(emptyList()) }
                val dailyExamDeferred = async { runCatching { competitions.dailyExamToday() }.getOrNull() }
                val dailyHistoryDeferred = async { runCatching { competitions.dailyExamHistory(20, 0) }.getOrNull() }
                val customList = customDeferred.await()
                val dailySummary = dailyExamDeferred.await()
                val dailyHistoryPage = dailyHistoryDeferred.await()
                val anchor = SystemClock.elapsedRealtime()
                mutable.update {
                    it.copy(
                        competitive = it.competitive.copy(customCompetitions = customList),
                        offline = false,
                        dailyExam = it.dailyExam.copy(
                            today = dailySummary ?: it.dailyExam.today,
                            todayAnchorElapsedMs = if (dailySummary != null) anchor else it.dailyExam.todayAnchorElapsedMs,
                            history = dailyHistoryPage?.items ?: it.dailyExam.history,
                            nextHistory = if (dailyHistoryPage != null) dailyHistoryPage.next else it.dailyExam.nextHistory,
                        ),
                    )
                }
            }
        }
    }

    fun openCustomCompetition(competitionId: String, refresh: Boolean = false) = requireCurriculumThen {
        perform {
            mutable.update {
                val cached = it.competitive.customCompetitions.find { item -> item.id == competitionId }
                it.copy(
                    screen = Screen.CustomCompetitionDetail,
                    competitive = it.competitive.copy(
                        selectedCustomCompetition = if (refresh) it.competitive.selectedCustomCompetition ?: cached else cached,
                        customSubmitError = null,
                        customSubmitNotice = null,
                    ),
                )
            }
            if (!offlineSettings.connected()) return@perform
            val detail = competitions.customCompetitionDetail(competitionId)
            mutable.update { current ->
                val updatedList = if (current.competitive.customCompetitions.any { it.id == detail.id }) {
                    current.competitive.customCompetitions.map { if (it.id == detail.id) detail else it }
                } else {
                    listOf(detail) + current.competitive.customCompetitions
                }
                current.copy(
                    offline = false,
                    competitive = current.competitive.copy(
                        selectedCustomCompetition = detail,
                        customCompetitions = updatedList,
                    ),
                )
            }
        }
    }

    fun openCustomCompetitionReminder(competitionId: String) {
        viewModelScope.launch {
            val ready = withTimeoutOrNull(15_000) {
                state.first { !it.busy && it.account != null }
            }
            if (ready != null && ready.screen != Screen.Question) {
                openCustomCompetition(competitionId)
            }
        }
    }

    suspend fun loadCustomCompetitionPoster(item: CustomCompetitionItem) =
        competitions.customCompetitionPoster(item)

    suspend fun loadCustomSubmissionImage(competitionId: String, imageId: String) =
        competitions.customSubmissionImage(competitionId, imageId)

    fun submitCustomCompetition(
        competitionId: String,
        participantName: String,
        currentGrade: String,
        phoneNumber: String,
        answerText: String?,
        images: List<PreparedAnswerImage>,
    ) {
        if (mutable.value.competitive.customSubmitting) return
        viewModelScope.launch {
            mutable.update {
                it.copy(
                    competitive = it.competitive.copy(
                        customSubmitting = true,
                        customSubmitError = null,
                        customSubmitNotice = null,
                    ),
                )
            }
            try {
                val submission = competitions.submitCustomCompetition(
                    competitionId = competitionId,
                    participantName = participantName,
                    currentGrade = currentGrade,
                    phoneNumber = phoneNumber,
                    answerText = answerText,
                    images = images,
                )
                mutable.update { current ->
                    val updatedSelected = current.competitive.selectedCustomCompetition?.let {
                        if (it.id == competitionId) it.copy(mySubmission = submission) else it
                    }
                    val updatedList = current.competitive.customCompetitions.map {
                        if (it.id == competitionId) it.copy(mySubmission = submission) else it
                    }
                    current.copy(
                        competitive = current.competitive.copy(
                            selectedCustomCompetition = updatedSelected,
                            customCompetitions = updatedList,
                            customSubmitting = false,
                            customSubmitNotice = R.string.custom_comp_submitted_notice,
                        ),
                    )
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: SignInRequired) {
                reset()
                mutable.update { it.copy(error = R.string.sign_in_again) }
            } catch (error: HttpException) {
                val errRes = when (error.code()) {
                    409 -> R.string.custom_comp_submit_conflict
                    410 -> R.string.custom_comp_ended
                    400 -> R.string.custom_comp_submit_invalid
                    else -> R.string.custom_comp_submit_error
                }
                error.response()?.errorBody()?.close()
                mutable.update {
                    it.copy(competitive = it.competitive.copy(customSubmitting = false, customSubmitError = errRes))
                }
            } catch (_: Exception) {
                mutable.update {
                    it.copy(
                        competitive = it.competitive.copy(
                            customSubmitting = false,
                            customSubmitError = R.string.custom_comp_submit_error,
                        ),
                    )
                }
            }
        }
    }

    fun competitionDetails(eventId: String, refresh: Boolean = false) = perform {
        if (!refresh) mutable.update { it.copy(screen = Screen.CompetitionDetails, competitive = it.competitive.copy(event = null)) }
        val event = competitions.event(eventId)
        val entry = if (event.serverNow != null) event.viewerEntry else competitions.entry(eventId)
        mutable.update { it.copy(competitive = it.competitive.copy(event = event, entry = entry), offline = false) }
    }

    fun competitionRules() {
        if (!mutable.value.busy) mutable.update { it.copy(screen = Screen.CompetitionRules) }
    }

    fun enterCompetition(eventId: String) = perform {
        val resume = mutable.value.competitive.entry?.status == "IN_PROGRESS"
        show(competitions.enter(eventId))
        if (!resume) telemetry.event(ReedTelemetry.Event.COMPETITION_ENTERED)
    }

    fun competitionBoard(request: BoardRequest = BoardRequest(), fromAccount: Boolean = false) {
        if (mutable.value.busy) return
        if (mutable.value.screen != Screen.CompetitionBoard) telemetry.event(ReedTelemetry.Event.LEADERBOARD_VIEWED)
        mutable.update {
            if (it.screen == Screen.CompetitionBoard && it.competitive.boardRequest == request) return@update it
            val boardFromAccount = fromAccount || (it.screen == Screen.CompetitionBoard && it.competitive.boardFromAccount)
            it.copy(screen = Screen.CompetitionBoard, error = null, canRetry = false, competitive = it.competitive.copy(
                board = null, boardRequest = request, reconnecting = false, boardFromAccount = boardFromAccount,
            ))
        }
    }

    suspend fun pollCompetitionBoard(request: BoardRequest): Boolean {
        val snapshot = mutable.value
        if (snapshot.screen != Screen.CompetitionBoard || snapshot.competitive.boardRequest != request) return false
        return try {
            val board = competitions.board(request)
            val seasons = if (request.kind == BoardKind.ELO && snapshot.competitive.seasons == null) competitions.seasons()
                else snapshot.competitive.seasons
            mutable.update { current ->
                if (current.screen != Screen.CompetitionBoard || current.competitive.boardRequest != request) current
                else current.copy(offline = false, competitive = current.competitive.copy(board = board, reconnecting = false, seasons = seasons))
            }
            true
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: SignInRequired) {
            if (mutable.value.account == snapshot.account) reset()
            false
        } catch (_: Exception) {
            mutable.update { current ->
                if (current.screen != Screen.CompetitionBoard || current.competitive.boardRequest != request) current
                else current.copy(competitive = current.competitive.copy(reconnecting = true))
            }
            false
        }
    }

    fun competitionProfile() = perform {
        mutable.update { it.copy(screen = Screen.CompetitionProfile) }
        val profile = competitions.profile()
        mutable.update { it.copy(competitive = it.competitive.copy(profile = profile)) }
        mutable.value.account?.id?.let { owner -> runCatching { refreshCustomRewards(owner) } }
    }

    fun competitionHistory(rating: Boolean, more: Boolean = false) = perform {
        mutable.update { it.copy(screen = if (rating) Screen.CompetitionRatings else Screen.CompetitionHistory) }
        val current = mutable.value.competitive
        if (rating) {
            val offset = if (more) current.ratings?.next ?: return@perform else 0
            val page = competitions.ratingHistory(offset)
            val old = if (more) current.ratings?.items.orEmpty() else emptyList()
            mutable.update { it.copy(competitive = it.competitive.copy(ratings = page.copy(items = old + page.items))) }
        } else {
            val offset = if (more) current.history?.next ?: return@perform else 0
            val page = competitions.history(offset)
            val old = if (more) current.history?.items.orEmpty() else emptyList()
            mutable.update { it.copy(competitive = it.competitive.copy(history = page.copy(items = old + page.items))) }
            if (!more) mutable.value.account?.id?.let { owner -> runCatching { refreshCustomRewards(owner) } }
        }
    }

    fun openCompetitionResult(eventId: String) = perform {
        mutable.update { it.copy(screen = Screen.CompetitionResult, competitive = it.competitive.copy(
            resultEventId = eventId, result = null, reconnecting = false)) }
    }

    suspend fun loadCompetitionResult(eventId: String) {
        val snapshot = mutable.value
        try {
            val result = competitions.result(eventId)
            val profile = competitions.profile(result.event.seasonId)
            mutable.update { current ->
                if (current.screen != Screen.CompetitionResult || current.competitive.resultEventId != eventId) current
                else current.copy(competitive = current.competitive.copy(result = result, profile = profile, reconnecting = false))
            }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: SignInRequired) {
            if (mutable.value.account == snapshot.account) reset()
        } catch (_: Exception) {
            mutable.update { current ->
                if (current.screen != Screen.CompetitionResult || current.competitive.resultEventId != eventId) current
                else current.copy(competitive = current.competitive.copy(reconnecting = true))
            }
        }
    }

    fun bookmark() = perform {
        val run = mutable.value.run ?: return@perform
        val questionId = run.item.revision.questionId ?: return@perform
        if (mutable.value.offlineRun) {
            localWrite { owner ->
                offlinePractice.bookmark(owner, questionId, !run.item.bookmarked)
                offlinePractice.run(owner, run.session.id)
            }
            announceBookmark(!run.item.bookmarked, run.session.mode)
            return@perform
        }
        val change = repository.setBookmark(questionId, !run.item.bookmarked)
        offlinePractice.mirrorBookmark(owner(), change)
        val items = run.session.items.toMutableList().also {
            it[run.index] = run.item.copy(bookmarked = change.bookmarked)
        }
        mutable.update { it.copy(run = run.copy(session = run.session.copy(items = items))) }
        announceBookmark(change.bookmarked, run.session.mode)
    }

    private fun announceBookmark(saved: Boolean, mode: Mode) {
        if (mode == Mode.PRACTICE) practiceCueEvents.tryEmit(if (saved) PracticeCue.BookmarkSaved else PracticeCue.BookmarkRemoved)
    }

    fun progress() = perform {
        mutable.update { it.copy(screen = Screen.Progress) }
        coroutineScope {
            val summary = async { repository.summary() }
            val subjects = async { repository.subjectProgress() }
            val topics = async { repository.topicProgress() }
            val recent = async { repository.history(null) }
            val statistics = summary.await()
            val subjectStats = subjects.await()
            val topicStats = topics.await()
            val history = recent.await()
            mutable.update {
                it.copy(
                    summary = statistics,
                    subjectStats = subjectStats,
                    topicStats = topicStats,
                    history = history.items.filterNot { item -> item.mode == Mode.PRACTICE && item.status == SessionStatus.ACTIVE },
                )
            }
        }
    }

    fun history(more: Boolean = false) = perform {
        val after = if (more) mutable.value.nextHistory ?: return@perform else null
        if (!more) mutable.update { it.copy(screen = Screen.History, history = emptyList(), nextHistory = null) }
        val page = repository.history(after)
        val filtered = page.items.filterNot { item -> item.mode == Mode.PRACTICE && item.status == SessionStatus.ACTIVE }
        mutable.update { it.copy(history = if (more) it.history + filtered else filtered, nextHistory = page.next) }
    }

    private var resultOrigin: Pair<String, Screen>? = null

    fun openRecord(record: SessionRecord) = perform {
        val origin = mutable.value.screen
        show(repository.session(record.mode, record.id))
        resultOrigin = (record.id to origin).takeIf { origin == Screen.History || origin == Screen.Progress }
    }

    fun backFromResult() {
        val origin = resultOrigin?.takeIf { it.first == mutable.value.run?.session?.id }?.second
        resultOrigin = null
        if (origin == null) home() else perform {
            mutable.update { it.copy(screen = origin, run = null, countdown = null, offlineRun = false) }
        }
    }

    fun collection(review: Boolean) = requireCurriculumThen {
        perform {
            mutable.update { it.copy(screen = if (review) Screen.Review else Screen.Bookmarks,
                collectionSubject = null, collectionTopic = null, collection = emptyList(), nextCollection = null, topics = emptyList()) }
            val subjects = repository.subjects()
            mutable.update { it.copy(subjects = subjects) }
            loadCollection()
        }
    }

    fun filterSubject(subject: Subject?) = perform {
        mutable.update { it.copy(collectionSubject = subject, collectionTopic = null, collection = emptyList(), nextCollection = null) }
        val topics = if (subject != null && mutable.value.screen == Screen.Review) repository.topics(subject.id) else emptyList()
        mutable.update { it.copy(topics = topics) }
        loadCollection()
    }

    fun filterTopic(topic: Subject?) = perform {
        mutable.update { it.copy(collectionTopic = topic, collection = emptyList(), nextCollection = null) }
        loadCollection()
    }

    fun moreCollection() = perform { mutable.value.nextCollection?.let { loadCollection(it) } }

    fun removeBookmark(question: CollectionQuestion) = perform {
        offlinePractice.mirrorBookmark(owner(), repository.setBookmark(question.questionId, false))
        loadCollection()
    }

    private suspend fun loadCollection(after: String? = null) {
        val current = mutable.value
        val page = repository.collection(current.screen == Screen.Review, current.collectionSubject?.id, current.collectionTopic?.id, after)
        mutable.update { it.copy(collection = if (after == null) page.items else it.collection + page.items, nextCollection = page.next) }
    }

    fun reportDialog(open: Boolean) {
        if (!mutable.value.busy) mutable.update { it.copy(reportOpen = open, error = null, canRetry = false) }
    }

    fun submitReport(reason: ReportReason, details: String) = perform(retryable = false) {
        val question = mutable.value.run?.item?.revision ?: return@perform
        val questionId = question.questionId ?: return@perform
        try {
            repository.report(questionId, question.id, reason, details.trim().takeIf { it.isNotEmpty() })
            telemetry.event(ReedTelemetry.Event.QUESTION_REPORTED)
            mutable.update { it.copy(reportOpen = false, reportNotice = R.string.report_sent) }
        } catch (error: HttpException) {
            if (error.code() != 409) throw error
            mutable.update { it.copy(error = R.string.report_already_sent) }
        }
    }

    fun reports(more: Boolean = false) {
        if (!more) {
            openNotifications(NotificationsTab.REPORTS)
            return
        }
        perform {
            val after = mutable.value.nextReport ?: return@perform
            val page = repository.reports(after)
            mutable.update { it.copy(reports = it.reports + page.items, nextReport = page.next) }
        }
    }

    fun openNotifications(tab: NotificationsTab = NotificationsTab.UPDATES) = perform {
        val owner = owner()
        mutable.update {
            it.copy(
                screen = Screen.Notifications,
                notifications = it.notifications.copy(tab = tab, loading = true),
            )
        }
        try {
            loadNotificationsData(owner, tab, markActiveTab = true)
        } finally {
            mutable.update { it.copy(notifications = it.notifications.copy(loading = false)) }
        }
    }

    fun selectNotificationsTab(tab: NotificationsTab) {
        val current = mutable.value
        val owner = current.account?.id ?: return
        val shouldMark = (tab == NotificationsTab.UPDATES && current.notifications.unreadUpdates > 0) ||
            (tab == NotificationsTab.REPORTS && current.notifications.unreadReports > 0)
        mutable.update { it.copy(notifications = it.notifications.copy(tab = tab)) }
        if (shouldMark && offlineSettings.connected()) {
            viewModelScope.launch { markNotificationsTabRead(owner, tab) }
        }
        if (tab == NotificationsTab.REPORTS && current.reports.isEmpty() && !current.busy && offlineSettings.connected()) {
            refreshNotificationsScreen()
        }
    }

    fun refreshNotificationsScreen() = perform {
        val owner = owner()
        val tab = mutable.value.notifications.tab
        mutable.update { it.copy(notifications = it.notifications.copy(loading = true)) }
        try {
            loadNotificationsData(owner, tab, markActiveTab = true)
        } finally {
            mutable.update { it.copy(notifications = it.notifications.copy(loading = false)) }
        }
    }

    fun openNotificationUpdateAction(item: LearnerNotificationItem) {
        when (item.kind) {
            "PAYMENT_REVIEW" -> accountAccess()
            "SUPPORT_REPLY" -> support()
        }
    }

    fun openAppUpdateFromNotifications() {
        val current = mutable.value.appUpdate
        if (current.available != null) {
            mutable.update { it.copy(appUpdate = it.appUpdate.copy(dismissed = false)) }
        } else {
            checkAppUpdate(manual = true)
        }
    }

    fun pollNotifications() {
        val current = mutable.value
        val owner = current.account?.id ?: return
        if (current.screen == Screen.Question || !offlineSettings.connected()) return
        refreshNotificationSummary(owner)
    }

    private suspend fun loadNotificationsData(owner: String, tab: NotificationsTab, markActiveTab: Boolean) {
        if (!offlineSettings.connected()) {
            mutable.update { it.copy(offline = true) }
            return
        }
        coroutineScope {
            val feedDeferred = async {
                try {
                    repository.notifications(owner)
                } catch (error: HttpException) {
                    if (error.code() != 404) throw error
                    error.response()?.errorBody()?.close()
                    null
                }
            }
            val reportsDeferred = async { repository.reports(null) }
            val feed = feedDeferred.await()
            val reportPage = reportsDeferred.await()
            val unreadUpdateIds = feed?.updates?.filter { !it.read }?.map { it.id }?.toSet().orEmpty()
            val unreadReportIds = feed?.unreadReportIds?.toSet().orEmpty()
            if (feed != null) {
                val seenIds = mutableListOf<String>()
                if (tab == NotificationsTab.UPDATES) seenIds.addAll(unreadUpdateIds)
                if (tab == NotificationsTab.REPORTS) seenIds.addAll(unreadReportIds)
                recordSeenNotificationIds(context, owner, seenIds)
            }
            mutable.update { state ->
                if (state.account?.id != owner) return@update state
                state.copy(
                    offline = false,
                    reports = reportPage.items,
                    nextReport = reportPage.next,
                    notifications = state.notifications.copy(
                        unreadTotal = feed?.unreadTotal ?: state.notifications.unreadTotal,
                        unreadUpdates = feed?.unreadUpdates ?: state.notifications.unreadUpdates,
                        unreadReports = feed?.unreadReports ?: state.notifications.unreadReports,
                        updates = feed?.updates ?: state.notifications.updates,
                        highlightedUpdateIds = if (tab == NotificationsTab.UPDATES && unreadUpdateIds.isNotEmpty()) {
                            unreadUpdateIds
                        } else {
                            state.notifications.highlightedUpdateIds
                        },
                        highlightedReportIds = if (tab == NotificationsTab.REPORTS && unreadReportIds.isNotEmpty()) {
                            unreadReportIds
                        } else {
                            state.notifications.highlightedReportIds
                        },
                    ),
                )
            }
            if (markActiveTab && feed != null) {
                val hasUnread = (tab == NotificationsTab.UPDATES && feed.unreadUpdates > 0) ||
                    (tab == NotificationsTab.REPORTS && feed.unreadReports > 0)
                if (hasUnread) markNotificationsTabRead(owner, tab)
            }
        }
    }

    private suspend fun markNotificationsTabRead(owner: String, tab: NotificationsTab) {
        try {
            val result = repository.markNotificationsRead(owner, MarkNotificationsReadInput(category = tab.wire))
            mutable.update { state ->
                if (state.account?.id != owner) return@update state
                state.copy(
                    notifications = state.notifications.copy(
                        unreadTotal = result.unreadTotal,
                        unreadUpdates = result.unreadUpdates,
                        unreadReports = result.unreadReports,
                    ),
                )
            }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            // Keep UI responsive; unread count will sync again on next refresh.
        }
    }

    private fun refreshNotificationSummary(owner: String) {
        if (notificationSummaryRequest?.isActive == true) return
        notificationSummaryRequest = viewModelScope.launch {
            try {
                val summary = repository.notificationSummary(owner)
                val latest = mutable.value
                if (latest.account?.id != owner) return@launch
                val viewingSameTab = latest.screen == Screen.Notifications &&
                    latest.notifications.tab.wire == summary.latestCategory
                if (!viewingSameTab) {
                    maybePostSystemNotification(context, owner, summary)
                } else {
                    summary.latestId?.let { recordSeenNotificationIds(context, owner, listOf(it)) }
                }
                mutable.update { state ->
                    if (state.account?.id != owner) return@update state
                    state.copy(
                        notifications = state.notifications.copy(
                            unreadTotal = summary.unreadTotal,
                            unreadUpdates = summary.unreadUpdates,
                            unreadReports = summary.unreadReports,
                        ),
                    )
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: HttpException) {
                if (error.code() == 404) error.response()?.errorBody()?.close()
            } catch (_: Exception) {
                // Keep the previous unread count through transient outages.
            }
        }
    }

    suspend fun image(sessionId: String, itemId: String, assetId: String) =
        if (mutable.value.offlineRun) {
            val owner = owner()
            offlinePractice.asset(owner, sessionId, itemId, assetId)?.let { downloads.image(owner, it) }
        } else {
            val activePool = localPoolRun?.takeIf { it.sessionId == sessionId }
            val ownerId = owner()
            if (activePool != null) {
                val revisionId = activePool.revisionIdForItem(itemId)
                if (revisionId != null) repository.revisionImage(ownerId, revisionId, assetId)
                else null
            } else {
                val run = mutable.value.run
                if (run?.session?.id == sessionId && run.session.mode == Mode.PRACTICE) {
                    practicePool.readCachedAsset(ownerId, assetId)?.let { return it }
                }
                repository.image(sessionId, itemId, assetId)
            }
        }

    fun onForeground() {
        val current = mutable.value
        val owner = current.account?.id ?: return
        if (offlineSettings.connected()) {
            refreshAccess(owner)
            offlineWork.enqueueSync(owner)
            flushPendingPracticeCommits(owner)
            if (current.screen == Screen.Home && !current.busy) refreshDashboard()
        } else mutable.update { it.copy(offline = true) }
        if (current.offlineRun) current.run?.let { watchOfflineAccess(owner, it.session.id) }
    }

    private fun flushPendingPracticeCommits(owner: String) {
        if (pendingCommitFlush?.isActive == true) return
        pendingCommitFlush = viewModelScope.launch {
            var committedAny = false
            try {
                for ((row, request) in practicePool.pendingCommits(owner)) {
                    if (mutable.value.account?.id != owner) break
                    if (request == null) {
                        practicePool.deletePendingCommit(owner, row.sessionId)
                        continue
                    }
                    try {
                        repository.commitPractice(owner, request)
                        practicePool.deletePendingCommit(owner, row.sessionId)
                        committedAny = true
                    } catch (cancelled: CancellationException) {
                        throw cancelled
                    } catch (_: SignInRequired) {
                        break
                    } catch (error: Exception) {
                        val code = (error as? HttpException)?.code()
                        if (code in setOf(400, 403, 404, 409)) {
                            practicePool.deletePendingCommit(owner, row.sessionId)
                        } else {
                            practicePool.incrementCommitAttempt(owner, row.sessionId)
                        }
                    }
                }
            } finally {
                if (committedAny && mutable.value.account?.id == owner && mutable.value.screen == Screen.Home) {
                    refreshDashboard()
                }
            }
        }
    }

    private fun refreshAccess(owner: String) {
        refreshNotificationSummary(owner)
        if (accessRequest?.isActive == true) return
        accessRequest = viewModelScope.launch {
            try {
                updateAccess(owner)
                refreshPaymentNotices(owner)
                refreshCustomRewards(owner)
            }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { /* Keep the previous server result and its check time. */ }
        }
    }

    private suspend fun updateAccess(owner: String) {
        val access = repository.access(owner)
        if (access.access != "PREMIUM") downloads.clearAuthorizations(owner)
        mutable.update { if (it.account?.id == owner) it.copy(access = access, grammarCatalog = if (access.fullPremium) it.grammarCatalog else it.grammarCatalog?.notesOnly()) else it }
    }

    private suspend fun refreshPaymentNotices(owner: String) {
        if (!BuildConfig.KPAY_REFERENCE_SUBMISSION) return
        val notices = try { repository.paymentNotices(owner) } catch (error: HttpException) {
            if (error.code() != 404) throw error
            error.response()?.errorBody()?.close()
            emptyList()
        }
        val bySubmission = notices.associateBy { it.submissionId }
        mutable.update { state ->
            if (state.account?.id != owner) return@update state
            val history = state.paymentReferenceUi.history.map { payment ->
                bySubmission[payment.id]?.let { payment.copy(status = it.status, customerFeedback = it.feedback) } ?: payment
            }
            state.copy(paymentNotices = notices.filterNot { it.id in pendingNoticeAcknowledgements },
                paymentReferenceUi = state.paymentReferenceUi.copy(history = history))
        }
        for (notice in notices.filter { it.id in pendingNoticeAcknowledgements }) acknowledgePaymentNotice(owner, notice.id)
    }

    fun dismissPaymentNotice(id: String) {
        val owner = mutable.value.account?.id ?: return
        pendingNoticeAcknowledgements.add(id)
        mutable.update { it.copy(paymentNotices = it.paymentNotices.filterNot { notice -> notice.id == id }) }
        viewModelScope.launch { acknowledgePaymentNotice(owner, id) }
    }

    private suspend fun refreshCustomRewards(owner: String) {
        val response = try {
            competitions.customCompetitionRewards(owner)
        } catch (error: HttpException) {
            if (error.code() != 404) throw error
            error.response()?.errorBody()?.close()
            return
        }
        mutable.update { state ->
            state.copy(
                customRewards = response.items,
                unseenCustomRewards = response.unseen.filterNot { it.id in pendingRewardAcknowledgements },
            )
        }
        for (reward in response.unseen.filter { it.id in pendingRewardAcknowledgements }) {
            acknowledgeCustomReward(owner, reward.id)
        }
    }

    fun dismissCustomRewardPopup(rewardId: String) {
        val owner = mutable.value.account?.id ?: return
        pendingRewardAcknowledgements.add(rewardId)
        mutable.update { state ->
            state.copy(
                unseenCustomRewards = state.unseenCustomRewards.filterNot { it.id == rewardId },
                customRewards = state.customRewards.map {
                    if (it.id == rewardId && it.popupSeenAt == null) it.copy(popupSeenAt = "seen") else it
                },
            )
        }
        viewModelScope.launch { acknowledgeCustomReward(owner, rewardId) }
    }

    private suspend fun acknowledgeCustomReward(owner: String, rewardId: String) {
        try {
            competitions.markCustomRewardSeen(owner, rewardId)
            pendingRewardAcknowledgements.remove(rewardId)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            // Retry acknowledgement on the next online refresh.
        }
    }

    private suspend fun acknowledgePaymentNotice(owner: String, id: String) {
        try {
            repository.paymentNoticeSeen(owner, id)
            pendingNoticeAcknowledgements.remove(id)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            // Retry dismissal during the next online access refresh.
        }
    }

    fun accountAccess() = openAccountAccess(fromSupportChat = false)

    fun upgradeChapter(topicId: String) = openAccountAccess(fromSupportChat = false, upgradeTopicId = topicId)


    internal fun openPaymentsFromSupportChat() {
        val current = mutable.value
        if (current.screen == Screen.SupportChat && current.supportChat.openPayments) {
            openAccountAccess(fromSupportChat = true)
        }
    }

    internal fun backFromAccountAccess() {
        if (mutable.value.upgradeTopicId != null) {
            perform {
                val current = mutable.value
                val subject = requireNotNull(current.setup.subject)
                val topics = if (offlineSettings.connected()) repository.topics(subject.id, current.setup.bank) else current.topics
                val selected = topics.firstOrNull { it.id == current.upgradeTopicId && !it.locked }
                val available = topics.filterNot { it.locked }.map { it.id }.toSet()
                mutable.update {
                    it.copy(screen = Screen.Topics, upgradeTopicId = null, topics = topics,
                        setup = it.setup.copy(topicIds = selected?.let { topic -> setOf(topic.id) }
                            ?: it.setup.topicIds.intersect(available), available = null))
                }
            }
            return
        }
        if (!mutable.value.accountAccessFromSupportChat) {
            home()
            return
        }
        retryWork = null
        mutable.update { it.copy(screen = Screen.SupportChat, accountAccessFromSupportChat = false, error = null, canRetry = false) }
    }

    private fun openAccountAccess(fromSupportChat: Boolean, upgradeTopicId: String? = null) = perform {
        if (mutable.value.screen != Screen.AccountAccess) telemetry.event(ReedTelemetry.Event.PREMIUM_ACCESS_VIEWED)
        val owner = owner()
        mutable.update {
            it.copy(
                screen = Screen.AccountAccess,
                upgradeTopicId = upgradeTopicId ?: it.upgradeTopicId,
                accountAccessFromSupportChat = fromSupportChat || it.screen == Screen.AccountAccess && it.accountAccessFromSupportChat,
                supportChat = it.supportChat.copy(openPayments = false),
            )
        }
        if (offlineSettings.connected()) {
            updateAccess(owner)
            mutable.update { it.copy(offline = false) }
            if (BuildConfig.KPAY_REFERENCE_SUBMISSION) {
                loadPaymentReferences(owner)
                refreshPaymentNotices(owner)
            }
        }
    }

    private suspend fun loadPaymentReferences(owner: String) {
        try {
            val (options, history) = coroutineScope {
                val options = async {
                    try { repository.paymentOptions(owner) } catch (error: HttpException) {
                        if (error.code() != 404) throw error
                        error.response()?.errorBody()?.close()
                        null
                    }
                }
                val history = async { repository.paymentReferences(owner) }
                options.await() to history.await()
            }
            val products = options?.products ?: repository.paymentProducts()
            mutable.update { it.copy(paymentReferenceUi = PaymentReferenceUi(products, history.items, history.next,
                recipient = options?.recipient, waveRecipient = options?.waveRecipient, needsRecipient = options != null)) }
        } catch (error: HttpException) {
            if (error.code() != 404) throw error
            mutable.update { it.copy(paymentReferenceUi = PaymentReferenceUi(error = R.string.payment_reference_unavailable)) }
        }
    }

    suspend fun paymentPackageImage(product: PaymentProduct) = repository.paymentPackageImage(product)

    fun morePaymentReferences() = perform {
        val current = mutable.value.paymentReferenceUi
        val offset = current.next ?: return@perform
        val history = repository.paymentReferences(owner(), offset)
        mutable.update { it.copy(paymentReferenceUi = current.copy(
            history = (current.history + history.items).distinctBy { row -> row.id }, next = history.next,
        )) }
    }

    fun submitPaymentReference(input: PaymentReferenceInput, sent: () -> Unit) = perform(retryable = false) {
        val current = mutable.value.paymentReferenceUi
        mutable.update { it.copy(paymentReferenceUi = current.copy(error = null)) }
        val row = try {
            repository.submitPaymentReference(owner(), input)
        } catch (error: HttpException) {
            val alreadyPurchased = error.code() == 409 && error.response()?.errorBody()?.use { body ->
                runCatching { JsonParser.parseReader(body.charStream()).asJsonObject.get("code").asString }.getOrNull()
            } == "PLAN_ALREADY_PURCHASED"
            if (alreadyPurchased) {
                mutable.update { it.copy(paymentReferenceUi = current.copy(error = null, products = current.products?.map { product ->
                    if (product.id == input.productId) product.copy(alreadyPurchased = true, quote = null, waveQuote = null) else product
                })) }
                return@perform
            }
            val message = when (error.code()) {
                400 -> R.string.payment_reference_invalid
                404, 409 -> R.string.payment_reference_refresh
                429 -> R.string.rate_limited
                503 -> R.string.payment_reference_unavailable
                else -> throw error
            }
            mutable.update { it.copy(paymentReferenceUi = current.copy(error = message)) }
            return@perform
        }
        mutable.update { it.copy(paymentReferenceUi = current.copy(
            history = (listOf(row) + current.history).distinctBy { entry -> entry.id }, error = null,
        )) }
        sent()
    }

    fun support() = openSupport()

    fun requestSupport(fromChat: Boolean = false) = openSupport(R.string.section_new_request, fromChat = fromChat)

    private fun openSupport(@StringRes section: Int? = null, fromChat: Boolean = false) = perform {
        if (mutable.value.screen != Screen.Support) telemetry.event(ReedTelemetry.Event.SUPPORT_OPENED)
        val owner = owner()
        mutable.update {
            it.copy(screen = Screen.Support,
                supportSection = section ?: if (it.screen == Screen.Support) it.supportSection else R.string.section_topics,
                supportFromChat = if (it.screen == Screen.Support) it.supportFromChat else fromChat,
                supportFromOfflineResult = when (it.screen) {
                Screen.Results -> it.offlineRun
                Screen.Support, Screen.SupportChat -> it.supportFromOfflineResult
                else -> false
            })
        }
        if (offlineSettings.connected()) {
            val support = repository.support(owner)
            val tickets = repository.tickets(owner)
            mutable.update { it.copy(support = support, tickets = tickets.items, nextTicket = tickets.next, offline = false) }
            refreshAccess(owner)
        }
    }

    fun backFromSupport() {
        when {
            mutable.value.supportFromOfflineResult -> {
                perform { mutable.update { it.copy(screen = Screen.Results, supportFromOfflineResult = false) } }
            }
            mutable.value.supportFromChat -> {
                mutable.update { it.copy(screen = Screen.SupportChat, supportFromChat = false) }
            }
            else -> home()
        }
    }

    fun openSupportChat(appLanguage: String, fromAccount: Boolean? = null) = perform {
        val language = mutable.value.supportChat.replyLanguage ?: appLanguage
        mutable.update {
            it.copy(screen = Screen.SupportChat, supportChat = it.supportChat.copy(
                fromAccount = fromAccount ?: it.supportChat.fromAccount,
                openPayments = false,
            ))
        }
        if (!offlineSettings.connected()) {
            mutable.update { it.copy(offline = true) }
            return@perform
        }
        val owner = owner()
        try {
            val (faqs, history, usage) = coroutineScope {
                val faqs = async { repository.supportFaqs(owner, language) }
                val history = async { repository.supportConversations(owner) }
                val usage = async { repository.supportUsage(owner) }
                Triple(faqs.await(), history.await(), usage.await())
            }
            val current = mutable.value.supportChat
            val selected = current.conversationId ?: history.firstOrNull()?.id
            val transcript = selected?.takeIf { current.pending == null && history.any { entry -> entry.id == it } }
                ?.let { repository.supportConversation(owner, it).messages } ?: current.turns
            mutable.update { it.copy(offline = false, supportChat = it.supportChat.copy(
                conversationId = selected, history = history, turns = transcript, usage = usage,
                suggestions = faqs, suggestionsLanguage = language,
                pending = current.pending ?: pendingChatTurn(selected, transcript, language),
            )) }
        } catch (error: HttpException) {
            if (error.code() != 404) throw error
            mutable.update { it.copy(error = R.string.support_chat_not_ready, offline = false) }
        }
    }

    internal fun setSupportReplyLanguage(language: AppLanguage) {
        mutable.update { it.copy(supportChat = it.supportChat.copy(replyLanguage = language.tag)) }
    }

    internal suspend fun loadSupportChatSuggestions(language: String) {
        val owner = mutable.value.account?.id ?: return
        val suggestions = try {
            repository.supportFaqs(owner, language)
        } catch (_: IOException) {
            return
        } catch (_: HttpException) {
            return
        } catch (_: SignInRequired) {
            return
        }
        mutable.update {
            if (it.account?.id != owner || it.supportChat.replyLanguage != language) it
            else it.copy(supportChat = it.supportChat.copy(suggestions = suggestions, suggestionsLanguage = language))
        }
    }

    fun sendSupportChat(message: String, language: String, faqId: String? = null, everydayChat: Boolean = false) {
        if (mutable.value.busy || message.isBlank() || mutable.value.supportChat.pending != null) return
        val current = mutable.value.supportChat
        val conversationId = current.conversationId ?: UUID.randomUUID().toString()
        val optIn = true.takeIf { everydayChat && faqId == null && current.usage?.conversationEnabled == true }
        val pending = ChatInput(conversationId, UUID.randomUUID().toString(), message, language, faqId, optIn)
        mutable.update { it.copy(supportChat = current.copy(conversationId = conversationId, pending = pending)) }
        retrySupportChat()
    }

    fun retrySupportChat() = perform {
        val chat = mutable.value.supportChat
        val pending = chat.pending ?: return@perform
        val owner = owner()
        val row = try {
            repository.supportChat(owner, if (chat.fromAccount) "account" else "help", pending)
        } catch (error: HttpException) {
            if (error.code() !in listOf(400, 404, 409)) throw error
            mutable.update { it.copy(error = when (error.code()) {
                400 -> R.string.support_chat_bad_message
                404 -> R.string.support_chat_not_ready
                else -> R.string.support_chat_history_limit
            }, supportChat = it.supportChat.copy(pending = null)) }
            return@perform
        }
        if (row.source == "PENDING" || row.requestId != pending.requestId || mutable.value.account?.id != owner) return@perform
        mutable.update { it.withSupportChatReply(row) }
        if (chat.usage?.conversationEnabled == true) {
            val refreshed = try {
                repository.supportUsage(owner)
            } catch (_: IOException) {
                null
            } catch (_: HttpException) {
                null
            }
            mutable.update {
                it.copy(supportChat = it.supportChat.copy(usage = refreshed ?: it.supportChat.usage?.copy(used = null)))
            }
        }
    }

    fun openSupportConversation(id: String, language: String) = perform {
        val transcript = repository.supportConversation(owner(), id)
        mutable.update { it.copy(offline = false, supportChat = it.supportChat.copy(
            conversationId = transcript.id, turns = transcript.messages,
            pending = pendingChatTurn(transcript.id, transcript.messages, language),
            openPayments = false,
        )) }
    }

    fun newSupportConversation() {
        if (mutable.value.busy) return
        mutable.update { it.copy(error = null, canRetry = false,
            supportChat = it.supportChat.copy(conversationId = null, turns = emptyList(), pending = null, openPayments = false)) }
    }

    fun clearSupportConversation() = perform {
        val id = mutable.value.supportChat.conversationId ?: return@perform
        try {
            repository.clearSupportConversation(owner(), id)
        } catch (error: HttpException) {
            if (error.code() != 404) throw error
        }
        mutable.update { it.copy(offline = false, supportChat = it.supportChat.copy(
            conversationId = null, turns = emptyList(), pending = null, openPayments = false,
            history = it.supportChat.history.filterNot { row -> row.id == id },
        )) }
    }

    private fun pendingChatTurn(id: String?, turns: List<ChatTurn>, language: String): ChatInput? {
        if (id == null) return null
        val row = turns.lastOrNull()?.takeIf { it.source == "PENDING" } ?: return null
        return ChatInput(id, row.requestId, row.question, language, null)
    }

    fun refreshTickets() = perform {
        val page = repository.tickets(owner())
        mutable.update { it.copy(tickets = page.items, nextTicket = page.next, offline = false) }
    }

    fun moreTickets() = perform {
        val offset = mutable.value.nextTicket ?: return@perform
        val page = repository.tickets(owner(), offset)
        mutable.update { it.copy(tickets = (it.tickets + page.items).distinctBy { ticket -> ticket.id }, nextTicket = page.next) }
    }

    fun sendTicket(input: TicketInput, sent: () -> Unit) = perform(retryable = false) {
        val ticket = repository.ticket(owner(), input)
        mutable.update { it.copy(tickets = (listOf(ticket) + it.tickets).distinctBy { row -> row.id }) }
        sent()
    }

    fun offlineLibrary() = requireCurriculumThen { perform { openOfflineLibrary() } }

    private suspend fun openOfflineLibrary(past: Boolean = false) {
        catalogRequest?.cancel()
        mutable.update { it.copy(screen = Screen.OfflineLibrary, run = null, offlineRun = false,
            setup = Setup(Mode.PRACTICE, past = past),
            local = it.local.copy(preview = null, catalogLoading = false, catalogFailed = false,
                catalogLoaded = false, catalog = emptyList(), catalogNext = null)) }
        val owner = owner()
        val bytes = downloads.bytes(owner)
        updateLocal(owner) { it.copy(bytes = bytes) }
    }

    fun loadCatalog() {
        val state = mutable.value
        val owner = state.account?.id ?: return
        val local = state.local
        if (local.catalogLoading) return
        val resume = local.catalogFailed && local.catalogNext != null
        catalogRequest?.cancel()
        updateLocal(owner) { it.copy(catalogLoading = true, catalogFailed = false, catalogLoaded = false,
            catalog = if (resume) local.catalog else emptyList(), catalogNext = if (resume) local.catalogNext else null) }
        catalogRequest = viewModelScope.launch {
            try {
                loadPackIndex(
                    start = if (resume) local.catalogNext else null,
                    initial = if (resume) local.catalog else emptyList(),
                    fetch = { after ->
                        withTimeoutOrNull(15_000) { downloads.catalog(owner, after, null) }
                            ?: throw OfflineDataError("SYNC_FAILED")
                    },
                ) { items, next ->
                    updateLocal(owner) { it.copy(catalog = items, catalogNext = next,
                        catalogLoaded = next == null, catalogLoading = next != null) }
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: SignInRequired) {
                updateLocal(owner) { it.copy(catalogFailed = true, catalogLoading = false) }
                if (mutable.value.account?.id == owner && repository.localAccount() == null) {
                    reset()
                    mutable.update { it.copy(error = R.string.sign_in_again) }
                }
            } catch (_: Exception) {
                updateLocal(owner) { it.copy(catalogFailed = true, catalogLoading = false) }
            }
        }
    }

    fun previewPack(id: String) = perform {
        val owner = owner()
        if (id.isPremiumPack()) downloads.reauthorize(owner, id)
        val preview = withTimeoutOrNull(20_000) { downloads.manifest(owner, id) } ?: throw OfflineDataError("SYNC_FAILED")
        updateLocal(owner) { it.copy(preview = preview) }
    }

    fun closePreview() {
        mutable.update { it.copy(local = it.local.copy(preview = null)) }
    }

    fun downloadPack(id: String, name: String) = perform(diagnostic = ReedTelemetry.Diagnostic.OFFLINE_DOWNLOAD) {
        offlineWork.download(owner(), id, name)
        closePreview()
    }

    fun downloadSubject(parts: List<PackCatalogItem>) = perform(diagnostic = ReedTelemetry.Diagnostic.OFFLINE_DOWNLOAD) {
        val owner = owner()
        for (part in parts) {
            if (mutable.value.account?.id != owner) return@perform
            val name = listOfNotNull(part.subjectName, part.topicName,
                if (part.parts > 1) "${part.part}/${part.parts}" else null).joinToString(" · ")
            offlineWork.download(owner, part.id, name)
        }
    }

    fun cancelDownload(id: String) = perform { offlineWork.cancelDownload(owner(), id) }

    fun deletePack(id: String) = perform {
        val owner = owner()
        offlineWork.cancelDownload(owner, id)
        downloads.delete(owner, id)
    }

    fun wifiOnly(value: Boolean) = perform { offlineWork.setWifiOnly(owner(), value) }
    fun cleanOfflineStorage() = perform {
        val owner = owner()
        downloads.clean(owner)
        val bytes = downloads.bytes(owner)
        updateLocal(owner) { it.copy(bytes = bytes) }
    }

    fun syncNow() = perform { offlineWork.enqueueSync(owner(), manual = true) }

    fun offlineSetup(pack: OfflinePack) = perform {
        val owner = owner()
        if (pack.id.isPremiumPack() && offlineSettings.connected()) {
            try { downloads.reauthorize(owner, pack.id) }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (_: IOException) { /* A valid local authorization can survive a network outage. */ }
            catch (error: HttpException) { if (error.code() < 500) throw error }
        }
        val past = mutable.value.setup.past || pack.topicName?.startsWith("Past Questions — ") == true
        val topics = offlinePractice.topics(owner, pack.id, past)
        mutable.update { it.copy(screen = Screen.OfflineSetup,
            setup = Setup(Mode.PRACTICE, Subject(pack.subjectId, pack.subjectName), past = past),
            topics = topics, local = it.local.copy(selectedPack = pack)) }
    }

    private suspend fun refreshOfflineCount() {
        val state = mutable.value
        val pack = state.local.selectedPack ?: return
        val available = offlinePractice.count(owner(), pack.id, state.setup)
        mutable.update { it.copy(setup = it.setup.copy(available = available)) }
    }

    fun startOffline() = perform {
        val state = mutable.value
        val pack = state.local.selectedPack ?: return@perform
        val count = state.setup.sessionCount.takeIf { it > 0 } ?: return@perform
        localWrite { offlinePractice.start(it, pack.id, state.setup, count) }
        practiceCueEvents.tryEmit(PracticeCue.Start)
    }

    fun offlineHistory(more: Boolean = false) = perform {
        val after = if (more) mutable.value.local.next ?: return@perform else 0
        val page = offlinePractice.history(owner(), after)
        mutable.update { it.copy(screen = Screen.OfflineHistory, history = if (more) it.history + page.items else page.items,
            local = it.local.copy(next = page.next?.toInt())) }
    }

    fun openOfflineRecord(record: SessionRecord) = perform {
        showOffline(offlinePractice.run(owner(), record.id))
        resultOrigin = record.id to Screen.OfflineHistory
    }

    internal fun offlineResultSyncStatus(owner: String, sessionId: String) = offlineSync.resultSyncStatus(owner, sessionId)

    fun offlineCollection(review: Boolean, more: Boolean = false) = perform { loadLocalCollection(review, more) }

    private suspend fun loadLocalCollection(review: Boolean, more: Boolean = false) {
        val after = if (more) mutable.value.local.next ?: return else 0
        val page = offlinePractice.collection(owner(), review, after)
        mutable.update { it.copy(screen = if (review) Screen.OfflineReview else Screen.OfflineBookmarks,
            local = it.local.copy(collection = if (more) it.local.collection + page.items else page.items, next = page.next?.toInt())) }
    }

    fun retryOfflineQuestion(questionId: String) = perform { localWrite { offlinePractice.startQuestion(it, questionId) } }

    fun removeOfflineBookmark(questionId: String) = perform {
        val owner = owner()
        offlinePractice.bookmark(owner, questionId, false)
        offlineWork.enqueueSync(owner)
        loadLocalCollection(review = false)
    }

    private suspend fun localWrite(write: suspend (String) -> OfflineRun) {
        val owner = owner()
        showOffline(write(owner))
        offlineWork.enqueueSync(owner)
    }

    private fun showOffline(run: OfflineRun) {
        mutable.update { it.copy(screen = if (run.session.result == null) Screen.Question else Screen.Results,
            run = LearningRun(run.session, run.index, run.draft), countdown = null, reportOpen = false,
            reportNotice = null, offlineRun = true) }
        mutable.value.account?.id?.let { watchOfflineAccess(it, run.session.id) }
    }

    private fun watchOfflineAccess(owner: String, sessionId: String) {
        offlineAccessWatch?.cancel()
        offlineAccessWatch = viewModelScope.launch {
            downloads.packs(owner).collectLatest {
                val remaining = offlinePractice.currentAccess(owner, sessionId)
                if (remaining == Long.MAX_VALUE) return@collectLatest
                delay(remaining)
                val current = mutable.value
                if (current.account?.id != owner || !current.offlineRun || current.run?.session?.id != sessionId) return@collectLatest
                if (current.run.session.result == null) {
                    mutable.update { it.copy(screen = Screen.AccessLocked, run = null, offlineRun = false) }
                } else {
                    val locked = offlinePractice.run(owner, sessionId)
                    mutable.update { it.copy(run = LearningRun(locked.session)) }
                }
            }
        }
    }

    private fun updateLocal(owner: String, update: (OfflineUi) -> OfflineUi) {
        mutable.update { if (it.account?.id == owner) it.copy(local = update(it.local)) else it }
    }

    private fun owner() = mutable.value.account?.id ?: throw SignInRequired()

    fun retry() { retryWork?.let { perform(work = it) } }

    private fun reset() {
        grammarExpiryJob?.cancel()
        grammarSyncJob?.cancel()
        localObservation?.cancel()
        networkObservation?.cancel()
        catalogRequest?.cancel()
        dashboardRequest?.cancel()
        dashboardCards?.cancel()
        accessRequest?.cancel()
        notificationSummaryRequest?.cancel()
        pendingNoticeAcknowledgements.clear()
        pendingRewardAcknowledgements.clear()
        profilePhotoRequest?.cancel()
        profilePhotoDecodeJob?.cancel()
        offlineAccessWatch?.cancel()
        pendingCommitFlush?.cancel()
        localPoolRun = null
        retryWork = null
        pendingStart = null
        pendingCurriculumAction = null
        autoSubmitAttempt = null
        examWrites.clear()
        dailyExamDrafts.clear()
        saved.remove<String>("session")
        saved.remove<String>("item")
        mutable.value = PracticeState()
    }

    private fun perform(retryable: Boolean = true, diagnostic: ReedTelemetry.Diagnostic? = null, work: suspend () -> Unit) {
        if (mutable.value.busy) return
        synchronization?.cancel()
        retryWork = null
        mutable.update { it.copy(busy = true, error = null, canRetry = false) }
        viewModelScope.launch {
            try {
                work()
                if (!offlineSettings.connected()) mutable.update { it.copy(offline = true) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: SignInRequired) {
                reset()
                mutable.update { it.copy(error = R.string.sign_in_again) }
            } catch (error: Exception) {
                if (diagnostic != null && error !is IOException && error !is HttpException) telemetry.failure(diagnostic)
                val errorCode = (error as? HttpException)?.takeIf { it.code() == 403 || it.code() == 409 }
                    ?.response()?.errorBody()?.use { body ->
                        runCatching { JsonParser.parseReader(body.charStream()).asJsonObject.get("code").asString }.getOrNull()
                    }
                if (errorCode == "PREMIUM_LOCKED") {
                    mutable.update { it.copy(screen = Screen.AccessLocked, run = null, countdown = null, reportOpen = false) }
                    return@launch
                }
                if (errorCode == "PROFILE_REQUIRED") {
                    mutable.update { it.copy(screen = Screen.CurriculumSetup, error = null, canRetry = false) }
                    return@launch
                }
                if (errorCode == "DAILY_QUESTION_LIMIT") {
                    mutable.value.account?.id?.let(::refreshAccess)
                    mutable.update { it.copy(error = R.string.daily_question_limit) }
                    return@launch
                }
                val retry = retryable && (error is IOException || error is HttpException)
                if (retry) retryWork = work
                val message = when (error) {
                    is MissingConfiguration -> R.string.missing_build_configuration
                    is SignInRejected -> error.messageRes
                    is OfflineDataError -> offlineError(error.reason)
                    is SocketTimeoutException -> R.string.server_timeout
                    is IOException -> R.string.connection_error
                    is HttpException -> when (errorCode) {
                        "EXAM_NOT_OPEN" -> R.string.daily_exam_not_open
                        "ENTRY_CLOSED" -> R.string.daily_exam_entry_closed
                        "ALREADY_PARTICIPATED" -> R.string.daily_exam_already_participated
                        "ACTIVE_EXAM_EXISTS" -> R.string.curriculum_active_exam_blocked
                        "PAPER_UNAVAILABLE" -> R.string.daily_exam_unavailable
                        "EVENT_CANCELLED" -> R.string.daily_exam_cancelled
                        "CURRICULUM_FORBIDDEN" -> R.string.curriculum_forbidden_error
                        else -> when (error.code()) {
                            400, 401 -> R.string.invalid_selection
                            403 -> R.string.competition_eligibility_error
                            404 -> R.string.selection_unavailable
                            409 -> R.string.data_changed
                            410 -> R.string.exam_expired_error
                            429 -> R.string.rate_limited
                            else -> R.string.server_unavailable
                        }
                    }
                    else -> R.string.data_unavailable
                }
                mutable.update { it.copy(error = message, offline = !offlineSettings.connected() ||
                    error is IOException && error !is SocketTimeoutException && error !is OfflineDataError,
                    canRetry = retry) }
            } finally {
                mutable.update { it.copy(busy = false) }
            }
        }
    }
}

private fun <T> Set<T>.toggle(value: T) = if (value in this) this - value else this + value
