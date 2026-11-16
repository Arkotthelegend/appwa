@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import androidx.annotation.StringRes
import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.util.Locale

private val working = setOf("QUEUED", "DOWNLOADING", "RETRYING")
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
    "SYNC_FAILED" -> R.string.offline_server_error
    else -> R.string.download_incomplete
}

@Composable
internal fun OfflineLibrary(state: PracticeState, vm: PracticeViewModel) {
    val local = state.local
    var query by rememberSaveable { mutableStateOf(local.catalogQuery) }
    var removeId by rememberSaveable { mutableStateOf<String?>(null) }
    Title(stringResource(R.string.offline_library))
    if (state.offline) Text(stringResource(R.string.offline_library_description))
    if (local.active) Action(stringResource(R.string.resume_saved_practice), !state.busy, primary = true, click = vm::resumeOffline)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        SecondaryButton(enabled = !state.busy, onClick = { vm.offlineHistory() }) { Text(stringResource(R.string.history)) }
        SecondaryButton(enabled = !state.busy, onClick = { vm.offlineCollection(review = false) }) { Text(stringResource(R.string.bookmarks)) }
        SecondaryButton(enabled = !state.busy, onClick = { vm.offlineCollection(review = true) }) { Text(stringResource(R.string.review_wrong_offline)) }
    }
    ReadingPanel {
        Section(stringResource(R.string.on_device_storage))
        Text(stringResource(R.string.pack_storage_summary, local.packs.count { it.count > 0 }, local.packs.sumOf { it.count }, size(local.bytes)))
        Text(stringResource(R.string.answers_on_device, local.answered))
        SwitchRow(stringResource(R.string.wifi_only_downloads), local.wifiOnly, !state.busy,
            modifier = Modifier.testTag("offline-wifi-only"), onCheckedChange = vm::wifiOnly)
        TextButton(enabled = !state.busy, onClick = vm::cleanOfflineStorage) { Text(stringResource(R.string.clear_unused_images)) }
    }
    SyncPanel(local, state.offline, !state.busy, vm::syncNow)
    OutlinedTextField(query, { query = it.take(120) }, modifier = Modifier.fillMaxWidth(),
        label = { Text(stringResource(R.string.search_packs_hint)) }, singleLine = true)
    SecondaryButton(onClick = { vm.loadCatalog(query) }, enabled = !local.catalogLoading) { Text(stringResource(R.string.search)) }
    Section(stringResource(R.string.downloaded_packs))
    if (local.packs.isEmpty()) Text(stringResource(R.string.no_downloaded_packs))
    local.packs.filter { query.isBlank() || it.subjectName.contains(query.trim(), true) ||
        it.topicName?.contains(query.trim(), true) == true }.forEach { pack ->
        ReadingPanel {
            Text((pack.topicName ?: pack.subjectName) + if (pack.id.isPremiumPack()) " · Premium" else "",
                style = MaterialTheme.typography.titleLarge)
            Text(stringResource(R.string.pack_count_and_size, pack.count, size(pack.bytes)))
            Text(stringResource(R.string.last_downloaded, date(pack.downloadedAt)))
            if (pack.updateAvailable) Text(stringResource(R.string.pack_update_available))
            if (pack.count == 0) Text(stringResource(R.string.pack_removed))
            val transfer = local.transfers.find { it.packId == pack.id }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                TextButton(enabled = !state.busy && pack.count > 0, onClick = { vm.offlineSetup(pack) }) { Text(stringResource(R.string.practice_action)) }
                TextButton(enabled = !state.busy && transfer?.status !in working,
                    onClick = { vm.previewPack(pack.id) }) { Text(if (pack.id.isPremiumPack()) stringResource(R.string.check_access_and_updates) else stringResource(R.string.check_for_updates)) }
                TextButton(enabled = !state.busy, onClick = { removeId = pack.id }) { Text(stringResource(R.string.delete)) }
            }
        }
    }
    local.transfers.filter { it.status != "COMPLETE" }.forEach { transfer ->
        DownloadStatus(transfer, !state.busy, { vm.cancelDownload(transfer.packId) },
            { vm.downloadPack(transfer.packId, transfer.name) })
    }
    HorizontalDivider()
    Section(stringResource(R.string.available_packs))
    OptionDropdown(stringResource(R.string.difficulty), listOf<Difficulty?>(null) + Difficulty.entries,
        { it == local.catalogDifficulty }, { stringResource(it?.label ?: R.string.all_difficulties) },
        enabled = !local.catalogLoading) { vm.loadCatalog(query, difficulty = it) }
    if (local.catalogLoading) LinearProgressIndicator(Modifier.fillMaxWidth())
    if (local.catalogFailed) Text(stringResource(R.string.pack_catalog_error))
    if (state.offline && local.catalog.isEmpty()) Text(stringResource(R.string.network_to_find_packs))
    if (!state.offline && !local.catalogLoading && !local.catalogFailed && local.catalog.isEmpty()) {
        Text(stringResource(R.string.no_matching_packs))
    }
    local.catalog.forEach { item ->
        val title = (item.topicName ?: item.subjectName) + if (item.id.isPremiumPack()) " · Premium" else ""
        val part = if (item.parts > 1) stringResource(R.string.pack_part, item.part, item.parts) else ""
        val installed = local.packs.any { it.id == item.id }
        SecondaryButton(onClick = { vm.previewPack(item.id) }, enabled = !state.busy, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
            Text(stringResource(R.string.pack_catalog_row, title, part, item.count) + if (installed) stringResource(R.string.pack_downloaded_badge) else "")
        }
    }
    if (local.catalogNext != null) Action(stringResource(R.string.more_packs), !local.catalogLoading) {
        vm.loadCatalog(local.catalogQuery, more = true)
    }
    local.preview?.let { pack ->
        val title = pack.topic?.name ?: pack.subject.name
        AlertDialog(onDismissRequest = vm::closePreview, title = { Text(title) },
            text = { Text(stringResource(R.string.pack_download_summary, pack.count, size(pack.bytes)) + if (pack.id.isPremiumPack())
                stringResource(R.string.premium_offline_duration) else stringResource(R.string.reuse_downloaded_data)) },
            confirmButton = { TextButton(onClick = { vm.downloadPack(pack.id, title) }, enabled = !state.busy) {
                Text(stringResource(R.string.download))
            } }, dismissButton = { TextButton(onClick = vm::closePreview) { Text(stringResource(R.string.close)) } })
    }
    removeId?.let { pack ->
        AlertDialog(onDismissRequest = { removeId = null }, title = { Text(stringResource(R.string.delete_pack_question)) },
            text = { Text(stringResource(R.string.delete_pack_notice)) },
            confirmButton = { TextButton(onClick = { removeId = null; vm.deletePack(pack) },
                modifier = Modifier.testTag("offline-delete-confirm")) { Text(stringResource(R.string.delete)) } },
            dismissButton = { TextButton(onClick = { removeId = null }) { Text(stringResource(R.string.cancel_delete)) } })
    }
}

@Composable
internal fun SyncPanel(local: OfflineUi, offline: Boolean, enabled: Boolean, sync: () -> Unit) {
    ReadingPanel {
        Section(stringResource(R.string.sync_answers))
        Text(when {
            local.sync?.status == "AUTH_REQUIRED" -> stringResource(offlineError("AUTH_REQUIRED"))
            offline -> stringResource(R.string.sync_when_online)
            local.sync?.status == "SYNCING" -> stringResource(R.string.sync_in_progress)
            local.conflicts > 0 -> stringResource(R.string.sync_conflicts)
            local.sync?.status == "FAILED" -> stringResource(offlineError("SYNC_FAILED"))
            local.pending > 0 -> stringResource(R.string.sync_waiting)
            local.sync?.lastSync != null -> stringResource(R.string.sync_current)
            else -> stringResource(R.string.sync_empty)
        })
        Text(stringResource(R.string.sync_counts, local.pending, local.conflicts))
        local.sync?.lastSync?.let { Text(stringResource(R.string.last_sync, date(it))) }
        if (local.conflicts > 0) Text(stringResource(R.string.sync_held_locally))
        SecondaryButton(onClick = sync, enabled = enabled) { Text(stringResource(R.string.sync_now)) }
    }
}

@Composable
internal fun DownloadStatus(transfer: OfflineTransfer, enabled: Boolean, cancel: () -> Unit, retry: () -> Unit) {
    ReadingPanel {
        Text(transfer.name, style = MaterialTheme.typography.titleLarge)
        val percent = if (transfer.total > 0) ((transfer.done * 100) / transfer.total).coerceIn(0, 100).toInt() else null
        Text(when (transfer.status) {
            "DOWNLOADING" -> stringResource(R.string.download_in_progress)
            "QUEUED" -> stringResource(R.string.download_waiting)
            "CANCELED" -> stringResource(R.string.download_cancelled)
            else -> stringResource(offlineError(transfer.error))
        })
        if (percent != null) {
            LinearProgressIndicator(progress = { percent / 100f }, modifier = Modifier.fillMaxWidth())
            Text("$percent% • ${size(transfer.done)} / ${size(transfer.total)}")
        }
        if (transfer.status in working) TextButton(onClick = cancel, enabled = enabled) { Text(stringResource(R.string.stop_download)) }
        else TextButton(onClick = retry, enabled = enabled) { Text(stringResource(R.string.retry_download)) }
    }
}

@Composable
internal fun OfflineSetup(state: PracticeState, vm: PracticeViewModel) {
    Title(stringResource(R.string.practice_offline))
    Text(state.local.selectedPack?.topicName ?: state.setup.subject?.name.orEmpty())
    Section(stringResource(R.string.topic))
    Chips(state.topics, { it.id in state.setup.topicIds }, { it.name }, !state.busy) { vm.toggleTopic(it.id) }
    Text(stringResource(R.string.offline_keep_all_topics))
    Section(stringResource(R.string.difficulty))
    Chips(Difficulty.entries, { it in state.setup.difficulties }, { stringResource(it.label) }, !state.busy, vm::toggleDifficulty)
    NumberWheelPicker(stringResource(R.string.question_count), PracticeQuestionCounts, state.setup.count,
        modifier = Modifier.testTag("question-count-picker"), enabled = !state.busy) { vm.changeLimits(count = it) }
    state.setup.available?.let { Text(stringResource(R.string.downloaded_question_count, it)) }
    Action(stringResource(R.string.start_offline_practice), !state.busy && (state.setup.available ?: 0) > 0,
        primary = true, click = vm::startOffline)
}

@Composable
internal fun OfflineHistory(state: PracticeState, vm: PracticeViewModel) {
    Title(stringResource(R.string.offline_practice_history))
    if (state.history.isEmpty()) Text(stringResource(R.string.no_offline_history))
    SessionRecords(state.history, !state.busy, open = vm::openOfflineRecord)
    if (state.local.next != null) Action(stringResource(R.string.load_more), !state.busy) { vm.offlineHistory(more = true) }
}

@Composable
internal fun OfflineCollection(state: PracticeState, vm: PracticeViewModel) {
    val review = state.screen == Screen.OfflineReview
    Title(if (review) stringResource(R.string.offline_wrong_answers) else stringResource(R.string.offline_bookmarks))
    if (state.local.collection.isEmpty()) Text(stringResource(R.string.no_local_questions))
    state.local.collection.forEach { item ->
        ReadingPanel {
            Text(item.prompt ?: stringResource(R.string.question_needs_download))
            item.mastered?.let { Text(if (it) stringResource(R.string.last_answer_was_correct) else stringResource(R.string.needs_review)) }
            if (!item.available) Text(stringResource(R.string.redownload_pack_notice))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (item.available) TextButton(onClick = { vm.retryOfflineQuestion(item.questionId) }, enabled = !state.busy) {
                    Text(stringResource(R.string.answer_again))
                }
                if (!review) TextButton(onClick = { vm.removeOfflineBookmark(item.questionId) }, enabled = !state.busy) {
                    Text(stringResource(R.string.remove_bookmark))
                }
            }
        }
    }
    if (state.local.next != null) Action(stringResource(R.string.load_more), !state.busy) { vm.offlineCollection(review, more = true) }
}
