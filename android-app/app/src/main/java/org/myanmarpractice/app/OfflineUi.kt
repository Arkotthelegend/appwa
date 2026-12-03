package org.myanmarpractice.app

internal enum class OfflineResultSyncStatus { WAITING, SYNCED, NEEDS_REVIEW }

data class OfflineUi(
    val packs: List<OfflinePack> = emptyList(),
    val transfers: List<OfflineTransfer> = emptyList(),
    val wifiOnly: Boolean = true,
    val sync: OfflineSyncState? = null,
    val pending: Int = 0,
    val conflicts: Int = 0,
    val answered: Int = 0,
    val bytes: Long = 0,
    val active: Boolean = false,
    val catalog: List<PackCatalogItem> = emptyList(),
    val catalogNext: String? = null,
    val catalogQuery: String = "",
    val catalogLoading: Boolean = false,
    val catalogFailed: Boolean = false,
    val preview: PackManifest? = null,
    val selectedPack: OfflinePack? = null,
    val collection: List<OfflineCollectionItem> = emptyList(),
    val next: Int? = null,
    val questionBalance: OfflineQuestionBalance = OfflineQuestionBalance(false, true, null),
)
