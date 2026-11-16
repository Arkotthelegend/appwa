package org.myanmarpractice.app

import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import java.util.UUID

data class AccessGrant(val name: String, val scope: String, val scopeLabel: String?, val expiresAt: String?)
data class AccountAccess(val access: String, val checkedAt: String, val hadPremium: Boolean, val active: List<AccessGrant>)
data class PremiumSubject(val id: String, val name: String, val lockedCount: Int, val availableCount: Int)
data class ReviewStatus(val id: String, val status: String, val updatedAt: String)
data class SupportContext(val reviews: List<ReviewStatus>)
data class SupportTicket(val id: String, val category: String, val message: String, val response: String?, val createdAt: String)
data class TicketInput(val requestId: String, val category: String, val message: String)
data class TicketPage(val items: List<SupportTicket>, val next: Int?)

@Composable
internal fun accessLabel(access: AccountAccess?): String = when {
    access == null -> stringResource(R.string.access_check_needed)
    access.access == "PREMIUM" -> stringResource(R.string.access_premium_active)
    access.hadPremium -> stringResource(R.string.access_premium_inactive)
    else -> stringResource(R.string.access_free)
}

@Composable
internal fun AccountAccessScreen(state: PracticeState, vm: PracticeViewModel) {
    Title(stringResource(R.string.account_access))
    Text(state.account?.displayName ?: state.account?.id.orEmpty())
    ReadingPanel {
        Text(accessLabel(state.access))
        state.access?.let { access ->
            Text(stringResource(R.string.access_last_checked, displayDate(access.checkedAt)))
            access.active.forEach { grant ->
                Section(grant.name)
                Text(when (grant.scope) {
                    "SUBJECT" -> stringResource(R.string.access_subject, grant.scopeLabel.orEmpty())
                    "PACK" -> stringResource(R.string.access_pack, grant.scopeLabel.orEmpty())
                    else -> stringResource(R.string.access_all_premium)
                })
                Text(grant.expiresAt?.let { stringResource(R.string.access_expiration, displayDate(it)) } ?: stringResource(R.string.access_no_expiration))
            }
        }
    }
    if (state.offline) Text(stringResource(R.string.access_online_required))
    Action(stringResource(R.string.check_access_again), !state.busy, click = vm::accountAccess)
}

private val faq = listOf(
    Triple("ACCOUNT", R.string.faq_sign_in_title, R.string.faq_sign_in_answer),
    Triple("ACCESS", R.string.faq_access_title, R.string.faq_access_answer),
    Triple("REVIEW", R.string.faq_review_title, R.string.faq_review_answer),
    Triple("APP", R.string.faq_offline_title, R.string.faq_offline_answer),
)
private val statusLabels = mapOf(
    "SUBMITTED" to R.string.review_submitted, "UNDER_REVIEW" to R.string.review_in_progress,
    "MORE_INFO_REQUIRED" to R.string.review_needs_info, "APPROVED" to R.string.review_approved, "REJECTED" to R.string.status_rejected,
)

@Composable
internal fun SupportScreen(state: PracticeState, vm: PracticeViewModel) {
    var category by rememberSaveable { mutableStateOf("APP") }
    var message by rememberSaveable { mutableStateOf("") }
    var requestId by rememberSaveable { mutableStateOf(UUID.randomUUID().toString()) }
    Title(stringResource(R.string.help))
    faq.forEach { (key, title, _) -> Action(stringResource(title), !state.busy, primary = category == key) { category = key } }
    ReadingPanel {
        Text(stringResource(faq.first { it.first == category }.third))
        if (category == "ACCESS") Text(accessLabel(state.access))
        if (category == "REVIEW") state.support?.reviews?.let { reviews ->
            if (reviews.isEmpty()) Text(stringResource(R.string.no_review_history))
            reviews.forEach { review -> Text("${statusLabels[review.status]?.let { stringResource(it) }.orEmpty()} · ${displayDate(review.updatedAt)}") }
        }
    }
    Action(stringResource(R.string.reload_status), !state.busy, click = vm::support)
    Section(stringResource(R.string.request_support))
    Text(stringResource(R.string.support_sensitive_info))
    OutlinedTextField(value = message, onValueChange = {
        message = it.take(1000)
        requestId = UUID.randomUUID().toString()
    }, modifier = Modifier.fillMaxWidth(), label = { Text(stringResource(R.string.support_problem)) })
    Action(stringResource(R.string.send_support_request), !state.busy && !state.offline && message.isNotBlank()) {
        vm.sendTicket(TicketInput(requestId, category, message.trim())) {
            message = ""
            requestId = UUID.randomUUID().toString()
        }
    }
    state.tickets.forEach { ticket ->
        ReadingPanel {
            Text(displayDate(ticket.createdAt))
            Text(ticket.message)
            Text(ticket.response ?: stringResource(R.string.support_waiting))
        }
    }
    if (state.nextTicket != null) Action(stringResource(R.string.more_support_requests), !state.busy) { vm.moreTickets() }
}
