package org.myanmarpractice.app

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import java.text.NumberFormat
import java.util.UUID

data class PaymentProduct(val id: String, val name: String, val priceMmk: Int, val version: Int)
data class PaymentReferenceInput(val productId: String, val version: Int, val requestId: String, val claimedReference: String)
data class PaymentReference(
    val id: String, val productName: String, val referenceEnding: String, val status: String,
    val submittedAt: String, val customerFeedback: String?,
)
data class PaymentReferencePage(val items: List<PaymentReference>, val next: Int?)
data class PaymentReferenceUi(
    val products: List<PaymentProduct>? = null,
    val history: List<PaymentReference> = emptyList(),
    val next: Int? = null,
    @get:StringRes val error: Int? = null,
)

@Composable
internal fun PaymentReferences(
    payments: PaymentReferenceUi,
    owner: String?,
    busy: Boolean,
    offline: Boolean,
    submit: (PaymentReferenceInput, () -> Unit) -> Unit,
    more: () -> Unit,
) {
    var productId by rememberSaveable(owner) { mutableStateOf<String?>(null) }
    var reference by remember(owner) { mutableStateOf("") }
    var requestId by remember(owner) { mutableStateOf(UUID.randomUUID().toString()) }
    var sent by remember(owner) { mutableStateOf(false) }
    val enabled = !busy && !offline
    val products = payments.products
    val selected = products?.firstOrNull { it.id == productId } ?: products?.firstOrNull()
    val locale = LocalConfiguration.current.locales[0]
    val amount = remember(locale) { NumberFormat.getIntegerInstance(locale) }

    StudyPanel {
        Section(stringResource(R.string.payment_reference_title))
        if (products != null && selected != null) {
            Text(stringResource(R.string.payment_reference_description), style = MaterialTheme.typography.bodyMedium)
            OptionDropdown(stringResource(R.string.payment_reference_package), products, { it.id == selected.id },
                { stringResource(R.string.payment_reference_package_price, it.name, amount.format(it.priceMmk)) },
                enabled = enabled, onSelect = {
                    productId = it.id
                    requestId = UUID.randomUUID().toString()
                    sent = false
                })
            OutlinedTextField(
                value = reference,
                onValueChange = {
                    reference = it.take(80)
                    requestId = UUID.randomUUID().toString()
                    sent = false
                },
                modifier = Modifier.fillMaxWidth(),
                label = { Text(stringResource(R.string.payment_reference_input)) },
                supportingText = { Text(stringResource(R.string.payment_reference_hint)) },
                enabled = enabled,
                singleLine = true,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, autoCorrectEnabled = false),
                shape = MaterialTheme.shapes.medium,
            )
            Action(stringResource(R.string.payment_reference_send), enabled && reference.trim().length >= 4, primary = true) {
                submit(PaymentReferenceInput(selected.id, selected.version, requestId, reference.trim())) {
                    reference = ""
                    requestId = UUID.randomUUID().toString()
                    sent = true
                }
            }
        } else if (products?.isEmpty() == true) {
            Text(stringResource(R.string.payment_reference_no_packages))
        } else if (busy && !offline) {
            Text(stringResource(R.string.payment_reference_loading))
        }
        if (offline) Text(stringResource(R.string.payment_reference_online))
        payments.error?.let {
            Text(stringResource(it), Modifier.semantics { liveRegion = LiveRegionMode.Polite }, color = MaterialTheme.colorScheme.error)
        }
        if (sent) Text(stringResource(R.string.payment_reference_sent), Modifier.semantics { liveRegion = LiveRegionMode.Polite })
    }

    if (payments.history.isNotEmpty()) {
        Section(stringResource(R.string.payment_reference_history))
        payments.history.forEach { payment ->
            key(payment.id) {
                StudyPanel {
                    val status = when (payment.status) {
                        "APPROVED" -> R.string.review_approved to StudyTone.Success
                        "REJECTED" -> R.string.status_rejected to StudyTone.Error
                        "CANCELLED" -> R.string.payment_reference_cancelled to StudyTone.Neutral
                        "UNDER_REVIEW" -> R.string.review_in_progress to StudyTone.Gold
                        else -> R.string.review_submitted to StudyTone.Neutral
                    }
                    StudyTag(stringResource(status.first), status.second)
                    Text(payment.productName, style = MaterialTheme.typography.titleSmall)
                    Text(stringResource(R.string.payment_reference_entry, payment.referenceEnding, displayDate(payment.submittedAt)),
                        style = MaterialTheme.typography.bodySmall)
                    payment.customerFeedback?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                }
            }
        }
        if (payments.next != null) Action(stringResource(R.string.payment_reference_more), enabled, click = more)
    }
}
