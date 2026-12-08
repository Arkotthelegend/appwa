package org.myanmarpractice.app

data class ChatFaq(val id: String, val question: String)
data class ChatConversation(val id: String, val updatedAt: String)
data class ChatTurn(
    val id: String,
    val requestId: String,
    val question: String,
    val answer: String?,
    val source: String,
    val notice: String?,
    val createdAt: String,
)
data class ChatTranscript(val id: String, val updatedAt: String, val messages: List<ChatTurn>)
data class ChatPage<T>(val items: List<T>)
data class ChatUsage(val enabled: Boolean, val maxInput: Int, val conversationEnabled: Boolean = false,
    val used: Int? = null, val limit: Int? = null, val everydayPremiumRequired: Boolean = false,
)
data class ChatInput(
    val conversationId: String,
    val requestId: String,
    val message: String,
    val language: String,
    val faqId: String?,
    val everydayChat: Boolean? = null,
)
data class ChatClear(val cleared: Boolean)
data class SupportChatUi(
    val fromAccount: Boolean = false,
    val conversationId: String? = null,
    val history: List<ChatConversation> = emptyList(),
    val turns: List<ChatTurn> = emptyList(),
    val replyLanguage: String? = null,
    val suggestions: List<ChatFaq> = emptyList(),
    val suggestionsLanguage: String? = null,
    val usage: ChatUsage? = null,
    val pending: ChatInput? = null,
    val openPayments: Boolean = false,
)

internal fun PracticeState.withSupportChatReply(row: ChatTurn): PracticeState {
    val chat = supportChat
    val pending = chat.pending ?: return this
    if (row.requestId != pending.requestId || row.source == "PENDING") return this

    val history = listOf(ChatConversation(pending.conversationId, row.createdAt)) +
        chat.history.filterNot { it.id == pending.conversationId }
    val openPayments = BuildConfig.KPAY_REFERENCE_SUBMISSION && screen == Screen.SupportChat &&
        row.source == "GUIDE" && row.notice == "OPEN_KPAY_PAYMENTS" && chat.turns.none { it.requestId == row.requestId }
    return copy(offline = false, supportChat = chat.copy(
        pending = null, history = history, turns = chat.turns.filterNot { it.id == row.id } + row,
        openPayments = openPayments,
    ))
}
