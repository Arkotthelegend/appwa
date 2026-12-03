package org.myanmarpractice.app

import androidx.room.Entity
import androidx.room.PrimaryKey

data class OfflineQuestionRequest(val requestId: String)
data class OfflineQuestionPermit(
    val enabled: Boolean, val remaining: Int?, val issuedAtMs: Long, val validForMs: Long, val token: String?,
)

@Entity
data class OfflineQuestionAllowance(
    @PrimaryKey val ownerId: String,
    val premium: Boolean,
    val requestId: String? = null,
    val token: String? = null,
    val remaining: Int? = null,
    val issuedAt: Long = 0,
    val duration: Long = 0,
    val elapsed: Long = 0,
    val boot: Int = -1,
) {
    fun valid(bootCount: Int, elapsedNow: Long) =
        token != null && boot >= 0 && bootCount == boot && elapsedNow - elapsed in 0 until duration
}

data class OfflineQuestionBalance(val enabled: Boolean, val ready: Boolean, val remaining: Int?)
