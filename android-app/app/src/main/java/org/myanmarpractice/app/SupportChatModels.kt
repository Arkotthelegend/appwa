package org.myanmarpractice.app

import java.text.Normalizer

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

private val formatChars = Regex("\\p{Cf}")
private val nonWordSpacing = Regex("[^\\p{L}\\p{M}\\p{N}]+")
private val myanmarSpace = Regex("(?<=[\\u1000-\\u109F\\uA9E0-\\uA9FF\\uAA60-\\uAA7F]) +(?=[\\u1000-\\u109F\\uA9E0-\\uA9FF\\uAA60-\\uAA7F])")
private val sensitiveTextCheck = Regex(
    "(?i)[\\w%+.-]+@[\\w.-]+\\.[a-z]{2,}|\\p{Nd}(?:[\\p{Nd}\\s-]*\\p{Nd}){5}|\\beyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]+|(?:password|token|otp|pin|စကားဝှက်)\\s*[:=]|(?:https?|mailto|intent|kpay|kbzpay)\\s*:|\\bwww\\s*\\.|\\b[\\p{L}\\p{N}-]+\\.(?:com|net|org|app|io|me|co|mm|page|link)\\b|(?:\\b(?:reference|transaction\\s+(?:id|code)|payment\\s+code|voucher\\s+code)\\b|ငွေလွှဲ\\s*အမှတ်)(?:\\s*[:=]\\s*[a-z\\d-]{4,}|(?:\\s+is)?\\s+(?=[a-z\\d-]*\\d)[a-z\\d-]{4,})",
)
private val unrelatedBillPattern = Regex(
    "\\b(?:rent|electricity|water|utility|utilities|phone\\s+bill|internet\\s+bill|wifi\\s+bill|tax|taxes|loan|salary|tuition|grocery|groceries|restaurant|hotel|flight|parking)\\b",
)
private val directPaymentTerms = Regex(
    "\\b(?:kpay|kbzpay|kbz\\s+pay|wavepay|wave\\s+pay|wavemoney|wave\\s+money|pay|pays|paying|paid|payment|payments|billing|premium|premuim|subscribe|subscription|subscriptions|upgrade|upgrading|purchase|purchasing|buy|buying|receipt|receipts|voucher|vouchers|transaction\\s+(?:id|reference|code)|refund|telegram\\s+id)\\b",
)
private val contextualWavePattern = Regex(
    "^wave$|\\bwave\\b.*\\b(?:pay|pays|paying|paid|payment|payments|wallet|premium|premuim|transfer|buy|number|status|receipt|voucher|account|app|reed)\\b|\\b(?:pay|pays|paying|paid|payment|payments|wallet|premium|premuim|transfer|buy|number|status|receipt|voucher|account|app|reed)\\b.*\\bwave\\b|\\bwave\\b.*(?:ငွေ|ပရီမီယ|ဝယ်|လွှဲ|ပြေစာ|ပိုက်ဆံ)|(?:ငွေ|ပရီမီယ|ဝယ်|လွှဲ|ပြေစာ|ပိုက်ဆံ).*\\bwave\\b",
)
private val contextualTransferPattern = Regex(
    "\\btransfer\\b.*\\b(?:payment|money|kpay|kbzpay|wave|premium|premuim|bank|voucher|receipt|reference|status|approved|rejected|reed|app)\\b|\\b(?:payment|money|kpay|kbzpay|wave|premium|premuim|bank|voucher|receipt|reference|status|approved|rejected|reed|app)\\b.*\\btransfer\\b",
)
private val contextualPricePattern = Regex(
    "^(?:price|prices|pricing|how\\s+much(?:\\s+is\\s+it)?)$|\\b(?:price|prices|pricing|cost|costs|how\\s+much)\\b.*\\b(?:reed|app|premium|premuim|plan|plans|package|packages|subject|subjects|subscription|pay|buy|month|monthly|week|weekly|year|yearly)\\b|\\b(?:reed|app|premium|premuim|plan|plans|package|packages|subject|subjects|subscription|pay|buy|month|monthly|week|weekly|year|yearly)\\b.*\\b(?:price|prices|pricing|cost|costs|how\\s+much)\\b",
)
private val myanmarPaymentTerms = Regex(
    "ငွေပေး|ငွေလွှဲ|ငွေချေ|ငွေသွင်း|ငွေပြန်|ပိုက်ဆံ|ပရီမီယ(?:ံ|မ်)|ဈေးနှုန်း|ဈေး|ပြေစာ|စာရင်းသွင်းမှု|ဘယ်လောက်(?:ကျ|လဲ|ပေး)|အခကြေးငွေ",
)

internal fun isPaymentRelatedQuestion(message: String): Boolean {
    val cleaned = Normalizer.normalize(message, Normalizer.Form.NFKC).replace(formatChars, "")
    if (cleaned.isBlank() || sensitiveTextCheck.containsMatchIn(cleaned)) return false
    val normalized = cleaned.lowercase().replace(nonWordSpacing, " ").trim()
        .replace(Regex("\\b(k|kbz)\\s+pay\\b"), "$1pay")
    if (normalized.isEmpty() || unrelatedBillPattern.containsMatchIn(normalized)) return false
    val compactMyanmar = normalized.replace(myanmarSpace, "")
    return directPaymentTerms.containsMatchIn(normalized) ||
        contextualWavePattern.containsMatchIn(normalized) ||
        contextualTransferPattern.containsMatchIn(normalized) ||
        contextualPricePattern.containsMatchIn(normalized) ||
        myanmarPaymentTerms.containsMatchIn(compactMyanmar)
}

internal fun PracticeState.withSupportChatReply(row: ChatTurn): PracticeState {
    val chat = supportChat
    val pending = chat.pending ?: return this
    if (row.requestId != pending.requestId || row.source == "PENDING") return this

    val history = listOf(ChatConversation(pending.conversationId, row.createdAt)) +
        chat.history.filterNot { it.id == pending.conversationId }
    val isFreshOnSupportChat = BuildConfig.KPAY_REFERENCE_SUBMISSION &&
        screen == Screen.SupportChat &&
        chat.turns.none { it.requestId == row.requestId }
    val openPayments = isFreshOnSupportChat && (
        row.notice == "OPEN_KPAY_PAYMENTS" ||
            (row.answer != null && isPaymentRelatedQuestion(pending.message))
    )
    return copy(offline = false, supportChat = chat.copy(
        pending = null, history = history, turns = chat.turns.filterNot { it.id == row.id } + row,
        openPayments = openPayments,
    ))
}
