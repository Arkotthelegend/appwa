@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import androidx.annotation.StringRes
import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.util.Locale

internal val working = setOf("QUEUED", "DOWNLOADING", "RETRYING")
private fun size(bytes: Long) = if (bytes >= 1024 * 1024) String.format(Locale.ROOT, "%.1f MB", bytes / 1048576.0)
    else "${(bytes + 1023) / 1024} KB"
@Composable
private fun date(millis: Long) = displayDate(Instant.ofEpochMilli(millis).toString())

@StringRes
internal fun offlineError(code: String?) = when (code) {
    "WIFI_REQUIRED" -> R.string.waiting_for_wifi
    "NO_SPACE" -> R.string.storage_full
    "CHECKSUM" -> R.string.pack_verification_failed
    "PACK_CHANGED" -> R.string.pack_updated_error
    "AUTH_REQUIRED" -> R.string.offline_auth_required
    "QUESTION_UNAVAILABLE" -> R.string.offline_questions_unavailable
    "PREMIUM_OFFLINE_LOCKED" -> R.string.offline_premium_refresh
    "OFFLINE_QUESTION_ALLOWANCE_INVALID" -> R.string.offline_question_reserve_details
    "DAILY_QUESTION_LIMIT" -> R.string.daily_question_limit
    "SYNC_FAILED" -> R.string.offline_server_error
    else -> R.string.download_incomplete
}

@Composable
internal fun OfflineLibrary(state: PracticeState, vm: PracticeViewModel, section: Int) {
    val local = state.local
    val colors = MaterialTheme.colorScheme
    var removeId by rememberSaveable { mutableStateOf<String?>(null) }
    when (section) {
        R.string.section_downloaded -> {
            if (state.offline) Text(stringResource(R.string.offline_library_description))
            if (local.active) StudyLink(stringResource(R.string.resume_saved_practice), !state.busy, StudyTone.Slate, onClick = vm::resumeOffline)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                SecondaryButton(enabled = !state.busy, onClick = { vm.offlineHistory() }) { Text(stringResource(R.string.history)) }
                SecondaryButton(enabled = !state.busy, onClick = { vm.offlineCollection(review = false) }) { Text(stringResource(R.string.bookmarks)) }
                SecondaryButton(enabled = !state.busy, onClick = { vm.offlineCollection(review = true) }) { Text(stringResource(R.string.review_wrong_offline)) }
            }
            if (state.setup.past) Section(stringResource(R.string.past_title))
            val transfers = local.transfers.filter { it.status != "COMPLETE" }
            if (transfers.isNotEmpty()) {
                var showTransfers by rememberSaveable { mutableStateOf(false) }
                SecondaryButton(onClick = { showTransfers = !showTransfers }, modifier = Modifier.fillMaxWidth()) {
                    Text(if (showTransfers) stringResource(R.string.hide_transfers)
                        else stringResource(R.string.show_transfers, transfers.size))
                }
                if (showTransfers) PackPage(transfers, Unit) { transfer ->
                    DownloadStatus(transfer, !state.busy, { vm.cancelDownload(transfer.packId) },
                        { vm.downloadPack(transfer.packId, transfer.name) })
                }
            }
            val packs = remember(local.packs, state.setup.past) {
                local.packs.filter { pack ->
                    !state.setup.past || pack.topicName == null || pack.topicName.startsWith("Past Questions — ")
                }
            }
            if (packs.isEmpty()) {
                if (transfers.isEmpty()) StudyPanel(tone = StudyTone.Neutral) { Text(stringResource(R.string.no_downloaded_packs)) }
            } else {
                DownloadedDirectory(packs, local.transfers, !state.busy, vm::offlineSetup, vm::previewPack) { removeId = it }
            }
        }
        R.string.section_find_packs -> {
            LaunchedEffect(state.account?.id, state.offline, local.catalogLoaded) {
                if (!state.offline && !local.catalogLoaded && !local.catalogFailed) vm.loadCatalog()
            }
            PackBrowser(local, state.offline, state.busy, vm::loadCatalog, vm::previewPack, vm::downloadSubject)
        }
        R.string.section_manage -> {
            Text(stringResource(R.string.pack_storage_summary, local.packs.count { it.count > 0 },
                local.packs.sumOf { it.count }, size(local.bytes)), color = colors.onSurfaceVariant)
            SyncPanel(local, state.offline, !state.busy, vm::syncNow)
            StudyPanel {
                Section(stringResource(R.string.on_device_storage))
                Text(stringResource(R.string.answers_on_device, local.answered), color = colors.onSurfaceVariant)
                SwitchRow(stringResource(R.string.wifi_only_downloads), local.wifiOnly, !state.busy,
                    modifier = Modifier.testTag("offline-wifi-only"), onCheckedChange = vm::wifiOnly)
                TextButton(enabled = !state.busy, onClick = vm::cleanOfflineStorage) { Text(stringResource(R.string.clear_unused_images)) }
            }
        }
    }
    local.preview?.let { pack ->
        val title = pack.topic?.name ?: pack.subject.name
        StudyDialog(onDismissRequest = vm::closePreview, icon = { PackIcon(StudyTone.Slate) }, title = { Text(title) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    StudyTag(stringResource(R.string.pack_download_summary, pack.count, size(pack.bytes)).trim(), StudyTone.Slate)
                    Text(stringResource(if (pack.id.isPremiumPack()) R.string.premium_offline_duration else R.string.reuse_downloaded_data))
                }
            }, confirmButton = { Button(onClick = { vm.downloadPack(pack.id, title) }, enabled = !state.busy) {
                Text(stringResource(R.string.download))
            } }, dismissButton = { TextButton(onClick = vm::closePreview) { Text(stringResource(R.string.close)) } })
    }
    removeId?.let { pack ->
        StudyDialog(onDismissRequest = { removeId = null }, title = { Text(stringResource(R.string.delete_pack_question)) },
            text = { Text(stringResource(R.string.delete_pack_notice)) },
            confirmButton = { TextButton(onClick = { removeId = null; vm.deletePack(pack) },
                modifier = Modifier.testTag("offline-delete-confirm")) { Text(stringResource(R.string.delete), color = colors.error) } },
            dismissButton = { TextButton(onClick = { removeId = null }) { Text(stringResource(R.string.cancel_delete)) } })
    }
}

@Composable
internal fun DownloadedDirectory(
    packs: List<OfflinePack>, transfers: List<OfflineTransfer>, enabled: Boolean,
    practice: (OfflinePack) -> Unit, preview: (String) -> Unit, remove: (String) -> Unit,
) {
    val byId = remember(packs) { packs.associateBy { it.id } }
    val items = remember(packs) { packs.map { it.directoryItem() } }
    var expandedId by rememberSaveable { mutableStateOf<String?>(null) }
    PackDirectory(items) { item ->
        val pack = byId.getValue(item.id)
        val transferring = transfers.any { it.packId == item.id && it.status in working }
        CatalogPackRow(item, installed = false, enabled = true, queued = transferring) {
            expandedId = if (expandedId == item.id) null else item.id
        }
        if (expandedId == item.id) {
            DownloadedPackCard(pack, enabled, transferring, { practice(pack) }, { preview(pack.id) }) { remove(pack.id) }
        }
    }
}

@Composable
private fun DownloadedPackCard(pack: OfflinePack, enabled: Boolean, transferring: Boolean,
    practice: () -> Unit, preview: () -> Unit, remove: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    StudyPanel {
        if (pack.id.isPremiumPack() || pack.updateAvailable || pack.count == 0) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (pack.id.isPremiumPack()) StudyTag("Premium", StudyTone.Gold)
                if (pack.updateAvailable) StudyTag(stringResource(R.string.pack_update_available), StudyTone.Warning)
                if (pack.count == 0) StudyTag(stringResource(R.string.pack_removed), StudyTone.Neutral)
            }
        }
        Text(size(pack.bytes), color = colors.onSurfaceVariant)
        Text(stringResource(R.string.last_downloaded, date(pack.downloadedAt)), color = colors.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall)
        if (!pack.id.isChapterPack()) {
            Text(stringResource(R.string.download_chapter_pack_again), color = colors.onSurfaceVariant)
        } else if (pack.count > 0) {
            StudyLink(stringResource(R.string.practice_action), enabled, StudyTone.Slate, onClick = practice)
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            TextButton(enabled = enabled && !transferring && pack.id.isChapterPack(), onClick = preview) {
                Text(stringResource(if (pack.id.isPremiumPack()) R.string.check_access_and_updates else R.string.check_for_updates))
            }
            TextButton(enabled = enabled, onClick = remove) {
                Text(stringResource(R.string.delete), color = if (enabled) colors.error else Color.Unspecified)
            }
        }
    }
}

@Composable
internal fun CatalogPackRow(item: PackCatalogItem, installed: Boolean, enabled: Boolean, queued: Boolean = false, preview: () -> Unit) {
    val title = (item.topicName ?: item.subjectName) + if (item.id.isPremiumPack()) " · Premium" else ""
    val part = when {
        item.parts == 0 -> stringResource(R.string.saved_pack_part, item.part)
        item.parts > 1 -> stringResource(R.string.pack_part, item.part, item.parts)
        else -> ""
    }
    val colors = MaterialTheme.colorScheme
    val rowModifier = Modifier.fillMaxWidth().semantics { role = Role.Button }
    Surface(onClick = preview, enabled = enabled, modifier = rowModifier,
        shape = MaterialTheme.shapes.medium,
        color = colors.surface,
        border = panelEdge()) {
        Row(Modifier.heightIn(min = 58.dp).padding(horizontal = 12.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            PackIcon(if (installed) StudyTone.Slate else StudyTone.Brand)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Text(stringResource(R.string.pack_question_total, item.count) + part,
                    style = MaterialTheme.typography.bodyMedium, color = colors.onSurfaceVariant)
                if (queued) StudyTag(stringResource(R.string.pack_queued), StudyTone.Information)
                else if (installed) StudyTag(stringResource(R.string.pack_downloaded_badge), StudyTone.Slate)
            }
            NavigationChevron()
        }
    }
}

@Composable
internal fun SyncPanel(local: OfflineUi, offline: Boolean, enabled: Boolean, sync: () -> Unit) {
    val status = local.sync?.status
    val tone = when {
        status == "FAILED" -> StudyTone.Error
        status == "AUTH_REQUIRED" || local.conflicts > 0 -> StudyTone.Warning
        offline -> StudyTone.Neutral
        status == "SYNCING" || local.pending > 0 -> StudyTone.Information
        local.sync?.lastSync != null -> StudyTone.Slate
        else -> StudyTone.Neutral
    }
    StudyPanel {
        Section(stringResource(R.string.sync_answers))
        StudyLoading(status == "SYNCING" && !offline)
        StudyTag(when {
            status == "AUTH_REQUIRED" -> stringResource(offlineError("AUTH_REQUIRED"))
            offline -> stringResource(R.string.sync_when_online)
            status == "SYNCING" -> stringResource(R.string.sync_in_progress)
            local.conflicts > 0 -> stringResource(R.string.sync_conflicts)
            status == "FAILED" -> stringResource(offlineError("SYNC_FAILED"))
            local.pending > 0 -> stringResource(R.string.sync_waiting)
            local.sync?.lastSync != null -> stringResource(R.string.sync_current)
            else -> stringResource(R.string.sync_empty)
        }, tone)
        Text(stringResource(R.string.sync_counts, local.pending, local.conflicts))
        local.sync?.lastSync?.let { Text(stringResource(R.string.last_sync, date(it))) }
        if (local.conflicts > 0) Text(stringResource(R.string.sync_held_locally))
        SecondaryButton(onClick = sync, enabled = enabled) { Text(stringResource(R.string.sync_now)) }
    }
}

@Composable
internal fun DownloadStatus(transfer: OfflineTransfer, enabled: Boolean, cancel: () -> Unit, retry: () -> Unit) {
    val tone = when (transfer.status) {
        "DOWNLOADING" -> StudyTone.Slate
        "QUEUED" -> StudyTone.Information
        "RETRYING" -> StudyTone.Warning
        "CANCELED" -> StudyTone.Neutral
        else -> StudyTone.Error
    }
    StudyPanel {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            PackIcon(tone)
            Text(transfer.name, Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
        }
        StudyLoading(transfer.status == "DOWNLOADING")
        val percent = if (transfer.total > 0) ((transfer.done * 100) / transfer.total).coerceIn(0, 100).toInt() else null
        StudyTag(when (transfer.status) {
            "DOWNLOADING" -> stringResource(R.string.download_in_progress)
            "QUEUED" -> stringResource(R.string.download_waiting)
            "CANCELED" -> stringResource(R.string.download_cancelled)
            else -> stringResource(offlineError(transfer.error))
        }, tone)
        if (percent != null) {
            val tint = tone.colors()
            LinearProgressIndicator(progress = { percent / 100f }, modifier = Modifier.fillMaxWidth(),
                color = tint.ink, trackColor = tint.fill, gapSize = 0.dp, drawStopIndicator = {})
            Text("$percent% • ${size(transfer.done)} / ${size(transfer.total)}", style = MaterialTheme.typography.bodySmall)
        } else if (transfer.status == "DOWNLOADING") {
            LinearProgressIndicator(Modifier.fillMaxWidth())
        }
        if (transfer.status in working) TextButton(onClick = cancel, enabled = enabled) { Text(stringResource(R.string.stop_download)) }
        else TextButton(onClick = retry, enabled = enabled) { Text(stringResource(R.string.retry_download)) }
    }
}

@Composable
internal fun OfflineSetup(state: PracticeState, vm: PracticeViewModel) {
    StudyBanner(illustration = R.drawable.reed_3d_download) {
        Title(stringResource(R.string.practice_offline))
        val name = state.local.selectedPack?.topicName ?: state.setup.subject?.name
        name?.let { Text(it, color = StudyBannerTint) }
    }
    if (state.setup.available == null) {
        PracticeSteps(state, vm)
        return
    }
    PracticeSummary(state)
    StudyPanel {
        val counts = PracticeQuestionCounts
        NumberWheelPicker(stringResource(R.string.question_count), counts, minOf(state.setup.count, counts.last()),
            modifier = Modifier.testTag("question-count-picker"), enabled = !state.busy) { vm.changeLimits(count = it) }
        state.setup.available?.let {
            StudyTag(stringResource(R.string.downloaded_question_count, it), if (it > 0) StudyTone.Slate else StudyTone.Warning)
        }
    }
    Action(stringResource(R.string.start_offline_practice),
        !state.busy && (state.setup.available ?: 0) > 0,
        primary = true, click = vm::startOffline)
}

@Composable
internal fun OfflineCollection(state: PracticeState, vm: PracticeViewModel, modifier: Modifier = Modifier) {
    val review = state.screen == Screen.OfflineReview
    ScreenLazyColumn(modifier, study = true) {
        item { LearningStatus(state, vm::retry) }
        item {
            StudyBanner(illustration = if (review) R.drawable.reed_3d_review else R.drawable.reed_3d_bookmark) {
                Title(stringResource(if (review) R.string.offline_wrong_answers else R.string.offline_bookmarks))
            }
        }
        if (state.local.collection.isEmpty() && !state.busy && state.error == null) {
            item { StudyPanel(tone = StudyTone.Neutral) { Text(stringResource(R.string.no_local_questions)) } }
        }
        items(state.local.collection, key = { it.questionId }) { item ->
            StudyPanel {
                QuestionText(item.prompt ?: stringResource(R.string.question_needs_download), style = MaterialTheme.typography.titleMedium)
                item.mastered?.let {
                    StudyTag(stringResource(if (it) R.string.last_answer_was_correct else R.string.needs_review),
                        if (it) StudyTone.Slate else StudyTone.Warning)
                }
                if (!item.available) Text(stringResource(R.string.redownload_pack_notice), color = StudyTone.Warning.colors().ink)
                if (item.available) StudyLink(stringResource(R.string.answer_again), !state.busy, StudyTone.Slate) {
                    vm.retryOfflineQuestion(item.questionId)
                }
                if (!review) TextButton(onClick = { vm.removeOfflineBookmark(item.questionId) }, enabled = !state.busy) {
                    Text(stringResource(R.string.remove_bookmark))
                }
            }
        }
        if (state.local.next != null) {
            item { Action(stringResource(R.string.load_more), !state.busy) { vm.offlineCollection(review, more = true) } }
        }
    }
}
