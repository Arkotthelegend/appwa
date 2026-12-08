package org.myanmarpractice.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Test

class SupportPaymentNavigationTest {
    private val pending = ChatInput("conversation", "request", "How do I pay?", "en", null)
    private val reply = ChatTurn("turn", pending.requestId, pending.message, "Open KPay payments.", "GUIDE",
        "OPEN_KPAY_PAYMENTS", "2026-12-08T00:00:00Z")
    private val chat = PracticeState(screen = Screen.SupportChat, supportChat = SupportChatUi(
        conversationId = pending.conversationId, pending = pending,
    ))

    @Test fun freshPaymentReplyOffersNavigationOnlyInBuildsWithKPay() {
        val received = chat.withSupportChatReply(reply)
        assertEquals(BuildConfig.KPAY_REFERENCE_SUBMISSION, received.supportChat.openPayments)
        assertEquals(listOf(reply), received.supportChat.turns)
        assertNull(received.supportChat.pending)
        assertSame(received, received.withSupportChatReply(reply))
    }

    @Test fun statusRepliesAndRepliesReceivedOutsideSupportChatDoNotRedirect() {
        assertFalse(chat.withSupportChatReply(reply.copy(source = "ACCOUNT", notice = null)).supportChat.openPayments)
        assertFalse(chat.copy(screen = Screen.Home).withSupportChatReply(reply).supportChat.openPayments)
        assertSame(chat, chat.withSupportChatReply(reply.copy(requestId = "other-request")))
    }

    @Test fun retryingARestoredPendingTurnUpdatesTheReplyWithoutRedirecting() {
        val pendingTurn = reply.copy(answer = null, source = "PENDING", notice = null)
        val restored = chat.copy(supportChat = chat.supportChat.copy(turns = listOf(pendingTurn)))
        val received = restored.withSupportChatReply(reply)
        assertFalse(received.supportChat.openPayments)
        assertEquals(listOf(reply), received.supportChat.turns)
    }
}
