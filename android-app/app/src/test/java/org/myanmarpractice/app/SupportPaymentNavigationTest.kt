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

    private fun stateFor(message: String, language: String = "en", source: String = "GUIDE", notice: String? = null): PracticeState {
        val input = ChatInput("conversation", "request-$message", message, language, null)
        val turn = ChatTurn("turn-$message", input.requestId, message, "Reply.", source, notice, "2026-12-26T00:00:00Z")
        return PracticeState(screen = Screen.SupportChat, supportChat = SupportChatUi(
            conversationId = input.conversationId, pending = input,
        )).withSupportChatReply(turn)
    }

    @Test fun freshPaymentReplyOffersNavigationOnlyInBuildsWithKPay() {
        val received = chat.withSupportChatReply(reply)
        assertEquals(BuildConfig.KPAY_REFERENCE_SUBMISSION, received.supportChat.openPayments)
        assertEquals(listOf(reply), received.supportChat.turns)
        assertNull(received.supportChat.pending)
        assertSame(received, received.withSupportChatReply(reply))
    }

    @Test fun paymentRelatedQuestionsOpenPaymentsEvenWithoutServerNotice() {
        val paymentQuestions = listOf(
            "payment" to "en",
            "KPay" to "en",
            "Wave Pay" to "en",
            "I want to pay with Wave" to "en",
            "Buy Premium" to "en",
            "How much is Premium?" to "en",
            "What is my payment status?" to "en",
            "Where do I submit my voucher?" to "en",
            "ငွေပေးချေမှု" to "my",
            "ပရီမီယံ" to "my",
            "Wave နဲ့ ငွေလွှဲချင်တယ်" to "my",
        )
        for ((question, language) in paymentQuestions) {
            val source = if (question.contains("status")) "ACCOUNT" else "GUIDE"
            val received = stateFor(question, language, source = source, notice = null)
            assertEquals(question, BuildConfig.KPAY_REFERENCE_SUBMISSION, received.supportChat.openPayments)
        }
    }

    @Test fun nonPaymentAcademicAndUnrelatedQuestionsDoNotOpenPayments() {
        val excluded = listOf(
            "How do I practice?",
            "What is a sound wave?",
            "What is heat transfer?",
            "What is price elasticity?",
            "How do I pay my rent?",
            "How do I pay my electricity bill?",
            "My reference is 123456",
        )
        for (question in excluded) {
            assertFalse(question, stateFor(question, notice = null).supportChat.openPayments)
        }
    }

    @Test fun repliesReceivedOutsideSupportChatOrMismatchedDoNotRedirect() {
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
