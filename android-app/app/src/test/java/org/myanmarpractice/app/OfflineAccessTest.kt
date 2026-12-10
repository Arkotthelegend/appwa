package org.myanmarpractice.app

import org.junit.Assert.assertEquals
import org.junit.Test

class OfflineAccessTest {
    private val base = OfflinePack("owner", "s.subject.0.v2", "subject", "Math", null, "v1", "cursor", 1, 10, 0)
    private val paid = base.copy(id = "ps.subject.0.v2", authorizationIssued = 12345L, authorizationElapsed = 1000,
        authorizationDuration = 3600, authorizationBoot = 42, authorizationToken = "token")

    @Test fun freePacksStayAvailableAcrossReboots() {
        assertEquals(Long.MAX_VALUE, base.authorizationRemaining(43, 0))
    }

    @Test fun premiumPacksUseElapsedTimeAndFailClosedAfterRebootOrExpiry() {
        assertEquals(3100L, paid.authorizationRemaining(42, 1500))
        assertEquals(0L, paid.authorizationRemaining(42, 4600))
        assertEquals(0L, paid.authorizationRemaining(42, 999))
        assertEquals(0L, paid.authorizationRemaining(43, 1100))
        assertEquals(0L, paid.authorizationRemaining(-1, 1100))
        assertEquals(0L, paid.copy(authorizationToken = null).authorizationRemaining(42, 1100))
        assertEquals(0L, paid.copy(authorizationDuration = 86_400_001).authorizationRemaining(42, 1100))
    }
}
