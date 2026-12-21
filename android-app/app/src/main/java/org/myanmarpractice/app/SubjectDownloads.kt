package org.myanmarpractice.app

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp

internal data class SubjectQueue(val pending: List<PackCatalogItem>, val active: Int)

internal fun OfflineUi.subjectQueue(subject: String, boot: Int, elapsed: Long): SubjectQueue {
    // Work from the entire catalog, even when the learner searched for one chapter.
    if (!catalogLoaded || catalogFailed || catalogLoading) return SubjectQueue(emptyList(), 0)
    val installed = packs.associateBy { it.id }
    val active = transfers.filter { it.status in working }.mapTo(mutableSetOf()) { it.packId }
    val candidates = catalog.filter { it.subjectId == subject }.groupBy { it.id.isPremiumPack() }
        .flatMap { (_, group) ->
            val (chapters, whole) = group.partition { it.topicId != null }
            // These are alternative partitions of the same bank, separately for Free and Premium.
            chapters.ifEmpty { whole }
        }.distinctBy { it.id }
    val pending = candidates.filter { item ->
        val pack = installed[item.id]
        item.id !in active && (pack == null || pack.updateAvailable || pack.count != item.count ||
            pack.authorizationRemaining(boot, elapsed) <= 0)
    }
    return SubjectQueue(pending, candidates.count { it.id in active })
}

@Composable
internal fun SubjectDownload(local: OfflineUi, subject: String, busy: Boolean, enqueue: (List<PackCatalogItem>) -> Unit) {
    val context = LocalContext.current
    val access = remember(context) { OfflineAccess(context) }
    val boot = remember(access) { access.boot() }
    val activeIds = local.transfers.filter { it.status in working }.mapTo(mutableSetOf()) { it.packId }
    val queue = remember(local.catalog, local.packs, activeIds, subject, boot) {
        local.subjectQueue(subject, boot, access.elapsed())
    }
    var confirm by rememberSaveable(subject) { mutableStateOf(false) }
    val parts = queue.pending
    if (parts.isEmpty()) {
        StudyTag(stringResource(if (queue.active > 0) R.string.pack_queued else R.string.all_packs_saved),
            if (queue.active > 0) StudyTone.Information else StudyTone.Success)
        return
    }
    Button(onClick = { confirm = true }, enabled = !busy, modifier = Modifier.fillMaxWidth()) {
        Text(stringResource(R.string.download_all))
    }
    if (confirm) {
        StudyDialog(
            onDismissRequest = { confirm = false },
            title = { Text(parts.first().subjectName) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(stringResource(R.string.download_subject_summary, parts.size, parts.sumOf { it.count }))
                    if (local.wifiOnly) Text(stringResource(R.string.wifi_only_downloads))
                    if (parts.any { it.id.isPremiumPack() }) Text(stringResource(R.string.premium_offline_duration))
                }
            },
            confirmButton = {
                Button(enabled = !busy, onClick = { confirm = false; enqueue(parts) }) {
                    Text(stringResource(R.string.download))
                }
            },
            dismissButton = {
                TextButton(onClick = { confirm = false }) { Text(stringResource(R.string.cancel)) }
            },
        )
    }
}

// Installed IDs carry a zero-based part number, but do not tell us how many parts exist online.
internal fun OfflinePack.directoryItem(): PackCatalogItem {
    val segments = id.split('.')
    val number = segments.getOrNull(2)?.toIntOrNull()?.plus(1) ?: 1
    return PackCatalogItem(id, subjectId, subjectName, topicName?.let { segments.getOrNull(1) ?: id },
        topicName, count, number, parts = 0, schoolGrade = schoolGrade, applicability = applicability)
}
