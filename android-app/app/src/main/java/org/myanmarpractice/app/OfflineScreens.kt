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
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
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
    "OFFLINE_QUESTION_ALLOWANCE_INVALID" -> R.string.offline_question_reserve_details
    "DAILY_QUESTION_LIMIT" -> R.string.daily_question_limit
    "SYNC_FAILED" -> R.string.offline_server_error
    else -> R.string.download_incomplete
}

@Composable
internal fun OfflineLibrary(state: PracticeState, vm: PracticeViewModel, section: Int) {
    val local = state.local
    val colors = MaterialTheme.colorScheme
    var query by rememberSaveable { mutableStateOf(local.catalogQuery) }
    var removeId by rememberSaveable { mutableStateOf<String?>(null) }
    when (section) {
        R.string.section_downloaded -> {
            if (state.offline) Text(stringResource(R.string.offline_library_description))
            OfflineQuestionAllowancePanel(state, vm)
            if (local.active) StudyLink(stringResource(R.string.resume_saved_practice), !state.busy, StudyTone.Slate, onClick = vm::resumeOffline)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                SecondaryButton(enabled = !state.busy, onClick = { vm.offlineHistory() }) { Text(stringResource(R.string.history)) }
                SecondaryButton(enabled = !state.busy, onClick = { vm.offlineCollection(review = false) }) { Text(stringResource(R.string.bookmarks)) }
                SecondaryButton(enabled = !state.busy, onClick = { vm.offlineCollection(review = true) }) { Text(stringResource(R.string.review_wrong_offline)) }
            }
            Section(stringResource(R.string.downloaded_packs))
            if (local.packs.isEmpty()) {
                StudyPanel(tone = StudyTone.Neutral) { Text(stringResource(R.string.no_downloaded_packs)) }
            }
            local.packs.forEach { pack ->
                val transferring = local.transfers.any { it.packId == pack.id && it.status in working }
                DownloadedPackCard(pack, !state.busy, transferring, { vm.offlineSetup(pack) }, { vm.previewPack(pack.id) }) {
                    removeId = pack.id
                }
            }
            local.transfers.filter { it.status != "COMPLETE" }.forEach { transfer ->
                DownloadStatus(transfer, !state.busy, { vm.cancelDownload(transfer.packId) },
                    { vm.downloadPack(transfer.packId, transfer.name) })
            }
        }
        R.string.section_find_packs -> {
            Section(stringResource(R.string.available_packs))
            StudyPanel {
                val focus = LocalFocusManager.current
                val search = {
                    focus.clearFocus()
                    vm.loadCatalog(query)
                }
                OutlinedTextField(query, { query = it.take(120) }, modifier = Modifier.fillMaxWidth(),
                    label = { Text(stringResource(R.string.search_packs_hint)) }, singleLine = true,
                    shape = MaterialTheme.shapes.small, keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = { if (!local.catalogLoading) search() }))
                SecondaryButton(onClick = search, enabled = !local.catalogLoading) { Text(stringResource(R.string.search)) }
            }
            if (local.catalogLoading) LinearProgressIndicator(Modifier.fillMaxWidth())
            if (local.catalogFailed) StudyPanel(tone = StudyTone.Error) { Text(stringResource(R.string.pack_catalog_error)) }
            if (state.offline && !local.catalogFailed && local.catalog.isEmpty()) {
                StudyPanel(tone = StudyTone.Neutral) { Text(stringResource(R.string.network_to_find_packs)) }
            }
            if (!state.offline && !local.catalogLoading && !local.catalogFailed && local.catalog.isEmpty()) {
                StudyPanel(tone = StudyTone.Neutral) { Text(stringResource(R.string.no_matching_packs)) }
            }
            if (local.catalog.isNotEmpty()) Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                local.catalog.forEach { item ->
                    CatalogPackRow(item, local.packs.any { it.id == item.id && it.count > 0 }, !state.busy) { vm.previewPack(item.id) }
                }
            }
            if (local.catalogNext != null) Action(stringResource(R.string.more_packs), !local.catalogLoading) {
                vm.loadCatalog(local.catalogQuery, more = true)
            }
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
private fun DownloadedPackCard(pack: OfflinePack, enabled: Boolean, transferring: Boolean,
    practice: () -> Unit, preview: () -> Unit, remove: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    StudyPanel {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            PackIcon(if (pack.count > 0) StudyTone.Success else StudyTone.Neutral)
            Column(Modifier.weight(1f)) {
                Text(pack.topicName ?: pack.subjectName, style = MaterialTheme.typography.titleLarge)
                if (pack.topicName != null) Text(pack.subjectName, color = colors.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall)
            }
        }
        if (pack.id.isPremiumPack() || pack.updateAvailable || pack.count == 0) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (pack.id.isPremiumPack()) StudyTag("Premium", StudyTone.Gold)
                if (pack.updateAvailable) StudyTag(stringResource(R.string.pack_update_available), StudyTone.Warning)
                if (pack.count == 0) StudyTag(stringResource(R.string.pack_removed), StudyTone.Neutral)
            }
        }
        Text(stringResource(R.string.pack_count_and_size, pack.count, size(pack.bytes)), color = colors.onSurfaceVariant)
        Text(stringResource(R.string.last_downloaded, date(pack.downloadedAt)), color = colors.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall)
        if (pack.count > 0) StudyLink(stringResource(R.string.practice_action), enabled, StudyTone.Slate, onClick = practice)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            TextButton(enabled = enabled && !transferring, onClick = preview) {
                Text(stringResource(if (pack.id.isPremiumPack()) R.string.check_access_and_updates else R.string.check_for_updates))
            }
            TextButton(enabled = enabled, onClick = remove) {
                Text(stringResource(R.string.delete), color = if (enabled) colors.error else Color.Unspecified)
            }
        }
    }
}

@Composable
private fun CatalogPackRow(item: PackCatalogItem, installed: Boolean, enabled: Boolean, preview: () -> Unit) {
    val title = (item.topicName ?: item.subjectName) + if (item.id.isPremiumPack()) " · Premium" else ""
    val part = if (item.parts > 1) stringResource(R.string.pack_part, item.part, item.parts) else ""
    val description = stringResource(R.string.pack_catalog_row, title, part, item.count)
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
                Text(description, style = MaterialTheme.typography.bodyMedium)
                if (installed) StudyTag(stringResource(R.string.pack_downloaded_badge), StudyTone.Slate)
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
    StudyPanel {
        Section(stringResource(R.string.topic))
        Chips(state.topics, { it.id in state.setup.topicIds }, { it.name }, !state.busy, StudyTone.Slate) { vm.toggleTopic(it.id) }
        Text(stringResource(R.string.offline_keep_all_topics), color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    StudyPanel {
        val remaining = state.local.questionBalance.remaining
        val counts = remaining?.takeIf { it > 0 }?.let { (1..it).toList() } ?: PracticeQuestionCounts
        NumberWheelPicker(stringResource(R.string.question_count), counts, minOf(state.setup.count, counts.last()),
            modifier = Modifier.testTag("question-count-picker"), enabled = !state.busy) { vm.changeLimits(count = it) }
        state.setup.available?.let {
            StudyTag(stringResource(R.string.downloaded_question_count, it), if (it > 0) StudyTone.Slate else StudyTone.Warning)
        }
    }
    OfflineQuestionAllowancePanel(state, vm)
    Action(stringResource(R.string.start_offline_practice),
        !state.busy && (state.setup.available ?: 0) > 0 && state.local.questionBalance.remaining != 0,
        primary = true, click = vm::startOffline)
}

@Composable
private fun OfflineQuestionAllowancePanel(state: PracticeState, vm: PracticeViewModel) {
    val balance = state.local.questionBalance
    if (!balance.enabled || (balance.ready && balance.remaining == null)) return
    StudyPanel {
        if (balance.ready) {
            balance.remaining?.let { Text(stringResource(R.string.offline_question_balance, it)) }
        } else {
            Text(stringResource(R.string.offline_question_reserve_details))
            Action(stringResource(R.string.offline_question_reserve), !state.busy && !state.offline, click = vm::reserveOfflineQuestions)
        }
    }
}

@Composable
internal fun OfflineCollection(state: PracticeState, vm: PracticeViewModel) {
    val review = state.screen == Screen.OfflineReview
    StudyBanner(illustration = if (review) R.drawable.reed_3d_review else R.drawable.reed_3d_bookmark) {
        Title(stringResource(if (review) R.string.offline_wrong_answers else R.string.offline_bookmarks))
    }
    if (state.local.collection.isEmpty() && !state.busy && state.error == null) {
        StudyPanel(tone = StudyTone.Neutral) { Text(stringResource(R.string.no_local_questions)) }
    }
    state.local.collection.forEach { item ->
        StudyPanel {
            Text(item.prompt ?: stringResource(R.string.question_needs_download), style = MaterialTheme.typography.titleMedium)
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
    if (state.local.next != null) Action(stringResource(R.string.load_more), !state.busy) { vm.offlineCollection(review, more = true) }
}
