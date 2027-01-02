package org.myanmarpractice.app

import androidx.annotation.StringRes
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.ButtonDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.unit.dp
import java.util.UUID
import java.time.Duration
import java.time.Instant
import androidx.compose.ui.res.pluralStringResource

data class AccessGrant(val name: String, val scope: String, val scopeLabel: String?, val expiresAt: String?)
internal fun AccessGrant.daysLeft(checkedAt: String): Int? {
    val end = expiresAt ?: return null
    val remaining = Duration.between(Instant.parse(checkedAt), Instant.parse(end))
    if (remaining.isNegative || remaining.isZero) return 0
    val days = remaining.toDays()
    return days.toInt() + if (remaining == Duration.ofDays(days)) 0 else 1
}

data class MembershipStatus(val enabled: Boolean, val premium: Boolean, val remaining: Int?, val resetsAt: String?)
data class AccountAccess(
    val access: String, val checkedAt: String, val hadPremium: Boolean, val active: List<AccessGrant>,
    val membership: MembershipStatus? = null,
) {
    val fullPremium: Boolean get() = active.any { it.scope == "ALL" }
}
data class PremiumSubject(val id: String, val name: String, val lockedCount: Int, val availableCount: Int)
data class ReviewStatus(val id: String, val status: String, val updatedAt: String)
data class SupportFaq(val category: String, val language: String, val answer: String)
data class SupportContext(val reviews: List<ReviewStatus>, val faqs: List<SupportFaq>? = null)
data class SupportTicket(
    val id: String, val category: String, val message: String, val response: String?, val createdAt: String, val status: String? = null,
)
data class TicketInput(val requestId: String, val category: String, val message: String)
data class TicketPage(val items: List<SupportTicket>, val next: Int?)

@Composable
internal fun accessLabel(access: AccountAccess?): String = when {
    access == null -> stringResource(R.string.access_check_needed)
    !access.fullPremium && access.access == "PREMIUM" -> stringResource(R.string.access_scoped_premium)
    access.access == "PREMIUM" -> stringResource(R.string.access_premium_active)
    access.hadPremium -> stringResource(R.string.access_premium_inactive)
    else -> stringResource(R.string.access_free)
}

@Composable
internal fun AccountAccessScreen(state: PracticeState, vm: PracticeViewModel, section: Int) {
    if (section == R.string.section_kpay_payments) {
        PaymentReferences(state.paymentReferenceUi, state.account?.id, state.busy, state.offline,
            vm::submitPaymentReference, vm::morePaymentReferences, vm::paymentPackageImage)
        Action(stringResource(R.string.check_access_again), !state.busy, click = vm::accountAccess)
        return
    }
    val access = state.access
    val premium = access?.fullPremium == true
    if (section == 0) Title(stringResource(R.string.account_access))
    StudyPanel(featured = true) {
        StudyTag(accessLabel(access), if (premium) StudyTone.Gold else StudyTone.Neutral)
        Text(stringResource(if (premium) R.string.premium_all_chapters else R.string.free_chapter_access))
        val name = state.account?.displayName ?: state.account?.id
        if (!name.isNullOrBlank()) Text(name, style = MaterialTheme.typography.titleMedium)
        access?.let { Text(stringResource(R.string.access_last_checked, displayDate(it.checkedAt)),
            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
    }
    access?.active?.forEach { grant ->
        StudyPanel {
            Section(grant.name)
            grant.daysLeft(access.checkedAt)?.let { days ->
                StudyTag(pluralStringResource(R.plurals.premium_days_left, days, days), StudyTone.Gold)
            }
            Text(when (grant.scope) {
                "SUBJECT" -> stringResource(R.string.access_subject, grant.scopeLabel.orEmpty())
                "PACK" -> stringResource(R.string.access_pack, grant.scopeLabel.orEmpty())
                else -> stringResource(R.string.access_all_premium)
            })
            Text(
                grant.expiresAt?.let { stringResource(R.string.access_expiration, displayDate(it)) }
                    ?: stringResource(R.string.access_no_expiration),
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
    if (state.offline) StudyPanel(tone = StudyTone.Warning) {
        Text(stringResource(R.string.access_online_required))
    }
    Action(stringResource(R.string.check_access_again), !state.busy, click = vm::accountAccess)
}

internal enum class HelpTopic(
    @get:StringRes val title: Int,
    @get:StringRes val answer: Int,
    @get:StringRes val keywords: Int,
    val icon: PracticeIcon,
    val tone: StudyTone,
    @get:StringRes val ticketLabel: Int = title,
) {
    ACCOUNT(R.string.faq_sign_in_title, R.string.faq_sign_in_answer, R.string.faq_sign_in_keywords, PracticeIcon.Person, StudyTone.Brand),
    ACCESS(R.string.faq_access_title, R.string.faq_access_answer, R.string.faq_access_keywords, PracticeIcon.Trophy, StudyTone.Gold),
    REVIEW(R.string.faq_review_title, R.string.faq_review_answer, R.string.faq_review_keywords, PracticeIcon.Review, StudyTone.Brand),
    APP(R.string.faq_offline_title, R.string.faq_offline_answer, R.string.faq_offline_keywords,
        PracticeIcon.Download, StudyTone.Slate, R.string.support_app_category),
}

private val helpWordSeparator = Regex("[^\\p{L}\\p{M}\\p{N}]+")

internal fun matchesHelpTopic(question: String, title: String, answer: String, keywords: String): Boolean {
    if (question.isBlank()) return true
    if (keywords.split('|').any { it.isNotBlank() && question.contains(it, ignoreCase = true) }) return true
    val words = question.split(helpWordSeparator).filter(String::isNotBlank)
    return words.isNotEmpty() && words.all { title.contains(it, ignoreCase = true) || answer.contains(it, ignoreCase = true) }
}

private val statusLabels = mapOf(
    "SUBMITTED" to R.string.review_submitted, "UNDER_REVIEW" to R.string.review_in_progress,
    "ON_HOLD" to R.string.payment_not_received,
    "MORE_INFO_REQUIRED" to R.string.review_needs_info, "APPROVED" to R.string.review_approved, "REJECTED" to R.string.status_rejected,
)

@Composable
internal fun SupportScreen(state: PracticeState, vm: PracticeViewModel, section: Int) {
    val language = if (usesMyanmarLayout()) "my" else "en"
    var expandedTopic by rememberSaveable(state.supportFromOfflineResult) {
        mutableStateOf(HelpTopic.APP.takeIf { state.supportFromOfflineResult })
    }
    var question by rememberSaveable { mutableStateOf("") }
    var showSingleMatch by rememberSaveable(question) { mutableStateOf(true) }
    SupportRequestForm(section == R.string.section_new_request, state.busy, state.offline, vm::sendTicket)

    when (section) {
        R.string.section_topics -> {
            SupportTopicsSection(
                state = state,
                language = language,
                question = question,
                onQuestionChange = { question = it },
                expandedTopic = expandedTopic,
                showSingleMatch = showSingleMatch,
                onToggleTopic = { topic, expanded ->
                    showSingleMatch = false
                    expandedTopic = if (expanded) null else topic
                },
                onRefresh = vm::support,
            )
        }
        R.string.section_requests -> {
            SupportRequestHistory(state.tickets, state.nextTicket != null, !state.busy && !state.offline,
                refresh = vm::support, loadMore = vm::moreTickets)
            if (vm.diagnosticsAvailable) {
                var enabled by rememberSaveable { mutableStateOf(vm.diagnosticsEnabled) }
                val label = stringResource(R.string.beta_diagnostics)
                StudyPanel {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(label, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
                        Switch(checked = enabled, onCheckedChange = { enabled = it; vm.setDiagnosticsEnabled(it) },
                            modifier = Modifier.semantics { contentDescription = label })
                    }
                    Text(stringResource(R.string.beta_diagnostics_description), style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@Composable
internal fun SupportTopicsSection(
    state: PracticeState,
    language: String,
    question: String,
    onQuestionChange: (String) -> Unit,
    expandedTopic: HelpTopic?,
    showSingleMatch: Boolean,
    onToggleTopic: (HelpTopic, Boolean) -> Unit,
    onRefresh: () -> Unit,
) {
    StudyPanel {
        Section(stringResource(R.string.help_topics))
        OutlinedTextField(
            value = question,
            onValueChange = { onQuestionChange(it.take(120)) },
            modifier = Modifier.fillMaxWidth(),
            label = { Text(stringResource(R.string.help_search)) },
            singleLine = true,
            shape = MaterialTheme.shapes.medium,
        )
        val topics = HelpTopic.entries.map { topic ->
            val usesSyncGuidance = state.supportFromOfflineResult && topic == HelpTopic.APP
            val published = state.support?.faqs?.firstOrNull { it.category == topic.name && it.language == language }
            val answer = published?.answer?.takeUnless { usesSyncGuidance } ?: stringResource(topic.answer)
            Triple(topic, stringResource(topic.title), answer)
        }.filter { (topic, title, answer) ->
            matchesHelpTopic(question, title, answer, stringResource(topic.keywords))
        }
        if (topics.isEmpty()) Text(stringResource(R.string.help_no_match), style = MaterialTheme.typography.bodyMedium)
        topics.forEach { (topic, title, answer) ->
            val expanded = expandedTopic == topic || (topics.size == 1 && showSingleMatch)
            HelpTopicItem(topic, title, answer, expanded, state, onRefresh) {
                onToggleTopic(topic, expanded)
            }
        }
    }
}

@Composable
internal fun SupportRequestForm(
    visible: Boolean,
    busy: Boolean,
    offline: Boolean,
    send: (TicketInput, () -> Unit) -> Unit,
) {
    var category by rememberSaveable { mutableStateOf(HelpTopic.APP) }
    var message by rememberSaveable { mutableStateOf("") }
    var requestId by rememberSaveable { mutableStateOf(UUID.randomUUID().toString()) }
    var requestSent by rememberSaveable { mutableStateOf(false) }

    if (!visible) return
    StudyPanel {
        Section(stringResource(R.string.request_support))
        OptionDropdown(
            stringResource(R.string.support_category), HelpTopic.entries, { it == category },
            { stringResource(it.ticketLabel) }, enabled = !busy, onSelect = {
                category = it
                requestId = UUID.randomUUID().toString()
                requestSent = false
            },
        )
        OutlinedTextField(
            value = message,
            onValueChange = {
                message = it.take(1000)
                requestId = UUID.randomUUID().toString()
                requestSent = false
            },
            modifier = Modifier.fillMaxWidth(),
            enabled = !busy,
            label = { Text(stringResource(R.string.support_problem)) },
            supportingText = { Text(stringResource(R.string.support_sensitive_info)) },
            shape = MaterialTheme.shapes.medium,
            minLines = 3,
            maxLines = 6,
        )
        if (offline) StudyTag(stringResource(R.string.support_online_required), StudyTone.Warning)
        Action(stringResource(R.string.send_support_request), !busy && !offline && message.isNotBlank(), primary = true) {
            send(TicketInput(requestId, category.name, message.trim())) {
                message = ""
                requestId = UUID.randomUUID().toString()
                requestSent = true
            }
        }
        if (requestSent) {
            val tint = StudyTone.Slate.colors()
            Text(
                stringResource(R.string.support_sent),
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = tint.ink,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
private fun HelpTopicItem(
    topic: HelpTopic,
    title: String,
    answer: String,
    expanded: Boolean,
    state: PracticeState,
    refresh: () -> Unit,
    toggle: () -> Unit,
) {
    val tint = topic.tone.colors()
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography
    val rotation by animateFloatAsState(if (expanded) 90f else 0f, label = "Help topic chevron")
    val expansion = stringResource(if (expanded) R.string.help_expanded else R.string.help_collapsed)
    Surface(
        shape = MaterialTheme.shapes.medium,
        color = if (expanded) tint.fill else colors.surfaceContainerLow,
        contentColor = if (expanded) tint.ink else colors.onSurface,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column {
            Surface(
                onClick = toggle,
                color = Color.Transparent,
                modifier = Modifier.fillMaxWidth().semantics {
                    role = Role.Button
                    stateDescription = expansion
                },
            ) {
                Row(
                    Modifier.heightIn(min = 54.dp).padding(horizontal = 12.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Surface(shape = MaterialTheme.shapes.small, color = tint.fill, contentColor = tint.ink) {
                        PracticeSymbol(topic.icon, Modifier.padding(8.dp))
                    }
                    Text(title, Modifier.weight(1f), style = typography.titleSmall)
                    NavigationChevron(Modifier.rotate(rotation), if (expanded) tint.ink else colors.onSurfaceVariant)
                }
            }
            AnimatedVisibility(expanded) {
                Column(
                    Modifier.fillMaxWidth().padding(start = 14.dp, end = 14.dp, bottom = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    HorizontalDivider(color = tint.ink.copy(alpha = .20f))
                    Text(answer, style = typography.bodyMedium)
                    when (topic) {
                        HelpTopic.ACCESS -> Text(accessLabel(state.access), style = typography.titleSmall)
                        HelpTopic.REVIEW -> state.support?.reviews?.let { reviews ->
                            if (reviews.isEmpty()) Text(stringResource(R.string.no_review_history), style = typography.bodyMedium)
                            reviews.forEach { ReviewUpdate(it) }
                        }
                        else -> Unit
                    }
                    if (topic == HelpTopic.ACCESS || topic == HelpTopic.REVIEW) {
                        TextButton(
                            onClick = refresh,
                            enabled = !state.busy && !state.offline,
                            colors = ButtonDefaults.textButtonColors(contentColor = tint.ink),
                        ) {
                            Text(stringResource(R.string.reload_status))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReviewUpdate(review: ReviewStatus) {
    val tone = when (review.status) {
        "APPROVED" -> StudyTone.Slate
        "MORE_INFO_REQUIRED" -> StudyTone.Warning
        "REJECTED" -> StudyTone.Error
        else -> StudyTone.Neutral
    }
    StudyPanel(tone = tone) {
        statusLabels[review.status]?.let { Text(stringResource(it), style = MaterialTheme.typography.titleSmall) }
        Text(displayDate(review.updatedAt), style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
internal fun SupportRequestHistory(
    tickets: List<SupportTicket>,
    hasMore: Boolean,
    enabled: Boolean,
    refresh: () -> Unit,
    loadMore: () -> Unit,
) {
    if (tickets.isEmpty() && !hasMore) return
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (tickets.isNotEmpty()) {
            FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                itemVerticalAlignment = Alignment.CenterVertically) {
                Text(stringResource(R.string.support_history), Modifier.semantics { heading() },
                    color = MaterialTheme.colorScheme.onBackground, style = MaterialTheme.typography.titleLarge)
                TextButton(onClick = refresh, enabled = enabled, contentPadding = PaddingValues(horizontal = 8.dp)) {
                    Text(stringResource(R.string.reload_status))
                }
            }
            tickets.forEach { SupportTicketCard(it) }
        }
        if (hasMore) {
            TextButton(onClick = loadMore, enabled = enabled, modifier = Modifier.align(Alignment.End)) {
                Text(stringResource(R.string.more_support_requests))
            }
        }
    }
}

@Composable
private fun SupportTicketCard(ticket: SupportTicket) {
    val topic = HelpTopic.entries.firstOrNull { it.name == ticket.category }
    val reply = ticket.response?.takeIf(String::isNotBlank)
    val (statusLabel, statusTone) = when (ticket.status) {
        "IN_PROGRESS" -> R.string.review_in_progress to StudyTone.Gold
        "RESOLVED" -> R.string.support_ticket_resolved to StudyTone.Success
        "OPEN" -> R.string.support_waiting to StudyTone.Neutral
        else -> if (reply == null) R.string.support_waiting to StudyTone.Neutral
            else R.string.support_ticket_resolved to StudyTone.Success
    }
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography
    val divider = colors.outlineVariant.copy(alpha = .28f)

    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.large,
        color = colors.surface,
        border = BorderStroke(1.dp, divider),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    topic?.let {
                        Text(stringResource(it.ticketLabel), Modifier.semantics { heading() }, style = typography.titleSmall)
                    }
                    Text(displayDate(ticket.createdAt), color = colors.onSurfaceVariant, style = typography.bodySmall)
                }
                StudyTag(stringResource(statusLabel), statusTone)
            }
            HorizontalDivider(color = divider)
            Text(ticket.message, style = typography.bodyMedium)
            StaffReply(reply)
        }
    }
}

@Composable
internal fun StaffReply(reply: String?, tone: StudyTone = StudyTone.Success) {
    if (reply.isNullOrBlank()) return
    val typography = MaterialTheme.typography
    val tint = tone.colors()
    Surface(modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.medium,
        color = tint.fill, contentColor = tint.ink) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
                PracticeSymbol(PracticeIcon.Chat, Modifier.size(18.dp))
                Text(stringResource(R.string.support_reply), Modifier.semantics { heading() },
                    style = typography.titleSmall)
            }
            Text(reply, style = typography.bodyMedium)
        }
    }
}
