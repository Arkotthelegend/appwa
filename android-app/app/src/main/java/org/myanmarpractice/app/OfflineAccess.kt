package org.myanmarpractice.app

import android.content.Context
import android.os.SystemClock
import android.provider.Settings
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject

data class PackAuthorization(val issuedAtMs: Long, val validForMs: Long, val token: String)

internal const val maxOfflineAuthorizationMs = 86_400_000L
internal fun String.isChapterPack() = endsWith(".v2")
internal fun String.isPremiumPack() = startsWith("ps.") || startsWith("pt.")

internal fun OfflinePack.authorizationRemaining(boot: Int, elapsed: Long): Long {
    if (!id.isChapterPack()) return 0
    if (!id.isPremiumPack()) return Long.MAX_VALUE
    val anchor = authorizationElapsed ?: return 0
    val duration = authorizationDuration ?: return 0
    if (boot < 0 || authorizationBoot != boot || authorizationToken.isNullOrBlank() || authorizationIssued == null ||
        duration !in 1..maxOfflineAuthorizationMs || elapsed < anchor) return 0
    return (duration - (elapsed - anchor)).coerceAtLeast(0)
}

class OfflineAccess @Inject constructor(@param:ApplicationContext private val context: Context) {
    fun elapsed() = SystemClock.elapsedRealtime()
    fun boot() = Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, -1)
    fun remaining(pack: OfflinePack) = pack.authorizationRemaining(boot(), elapsed())

    fun require(pack: OfflinePack): Long {
        val remaining = remaining(pack)
        if (remaining <= 0) throw OfflineDataError("PREMIUM_OFFLINE_LOCKED")
        return remaining
    }

    fun attach(pack: OfflinePack, authorization: PackAuthorization?, anchor: Long): OfflinePack {
        val boot = boot()
        if (authorization == null || !pack.id.isPremiumPack()) return pack
        return pack.copy(
            authorizationElapsed = anchor,
            authorizationDuration = authorization.validForMs,
            authorizationIssued = authorization.issuedAtMs,
            authorizationBoot = boot,
            authorizationToken = authorization.token,
        ).also { require(it) }
    }

    fun startedAt(pack: OfflinePack): Long {
        if (!pack.id.isPremiumPack()) return System.currentTimeMillis()
        val remaining = require(pack)
        val elapsedSinceRequest = pack.authorizationDuration!! - remaining
        return pack.authorizationIssued!! + elapsedSinceRequest
    }
}
