package org.myanmarpractice.app

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Bitmap
import android.os.Build
import android.widget.Toast
import androidx.annotation.StringRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.ui.res.painterResource
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import java.text.NumberFormat
import java.util.UUID

data class PaymentProduct(
    val id: String, val name: String, val priceMmk: Int, val version: Int, val quote: String? = null,
    val durationDays: Int? = null, val descriptionMm: String? = null, val descriptionEn: String? = null,
    val hasImage: Boolean = false, val alreadyPurchased: Boolean = false, val waveQuote: String? = null,
)
data class PaymentRecipient(val displayName: String, val transferIdentifier: String)
data class PaymentOptions(val products: List<PaymentProduct>, val recipient: PaymentRecipient?, val waveRecipient: PaymentRecipient? = null)
data class PaymentNotice(val id: String, val submissionId: String, val status: String, val feedback: String?)
data class PaymentReferenceInput(
    val productId: String, val version: Int, val requestId: String, val claimedReference: String, val quote: String? = null,
)
data class PaymentReference(
    val id: String, val productName: String, val referenceEnding: String, val status: String,
    val submittedAt: String, val customerFeedback: String?, val paymentMethod: String? = null,
)
data class PaymentReferencePage(val items: List<PaymentReference>, val next: Int?)
data class PaymentReferenceUi(
    val products: List<PaymentProduct>? = null,
    val history: List<PaymentReference> = emptyList(),
    val next: Int? = null,
    @get:StringRes val error: Int? = null,
    val recipient: PaymentRecipient? = null,
    val needsRecipient: Boolean = false,
    val waveRecipient: PaymentRecipient? = null,
)

@Composable
internal fun PaymentReferences(
    payments: PaymentReferenceUi,
    owner: String?,
    busy: Boolean,
    offline: Boolean,
    submit: (PaymentReferenceInput, () -> Unit) -> Unit,
    more: () -> Unit,
    loadCover: suspend (PaymentProduct) -> Bitmap? = { null },
) {
    var productId by rememberSaveable(owner) { mutableStateOf<String?>(null) }
    var useWave by rememberSaveable(owner, payments.recipient, payments.waveRecipient) {
        mutableStateOf(payments.recipient == null && payments.waveRecipient != null)
    }
    val recipient = if (useWave) payments.waveRecipient else payments.recipient
    var reference by remember(owner, useWave, recipient) { mutableStateOf("") }
    var requestId by remember(owner, useWave, recipient) { mutableStateOf(UUID.randomUUID().toString()) }
    var sent by remember(owner, useWave, recipient) { mutableStateOf(false) }
    val enabled = !busy && !offline
    val products = payments.products
    val selected = products?.firstOrNull { it.id == productId } ?: products?.singleOrNull()
    val quote = if (useWave) selected?.waveQuote else selected?.quote
    val canSubmit = enabled && selected?.alreadyPurchased == false &&
        (!payments.needsRecipient || recipient != null && quote != null)
    val locale = LocalConfiguration.current.locales[0]
    val amount = remember(locale) { NumberFormat.getIntegerInstance(locale) }

    StudyPanel {
        Section(stringResource(R.string.premium_package_choose))
        if (!products.isNullOrEmpty()) {
            val choose: (PaymentProduct) -> Unit = { product ->
                if (product.id != selected?.id) {
                    productId = product.id
                    reference = ""
                    requestId = UUID.randomUUID().toString()
                    sent = false
                }
            }
            if (products.size == 1) {
                PackageChoice(products.single(), true, enabled, offline, amount, Modifier.fillMaxWidth(), loadCover, choose)
            } else {
                LazyRow(Modifier.fillMaxWidth().selectableGroup(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(products, key = { it.id }) { product ->
                        PackageChoice(product, product.id == selected?.id, enabled, offline, amount, Modifier.width(240.dp), loadCover, choose)
                    }
                }
            }
            selected?.let { product ->
                val description = if (locale.language == "my") product.descriptionMm ?: product.descriptionEn
                    else product.descriptionEn ?: product.descriptionMm
                description?.takeIf { it.isNotBlank() }?.let {
                    Text(it, style = MaterialTheme.typography.bodyMedium)
                }
            }
        } else if (products?.isEmpty() == true) {
            Text(stringResource(R.string.payment_reference_no_packages))
        } else if (busy && !offline) {
            Text(stringResource(R.string.payment_reference_loading))
        }
    }

    if (selected != null) {
        StudyPanel {
            Section(stringResource(R.string.payment_reference_title))
            if (products.orEmpty().size > 1) {
                Text(stringResource(R.string.payment_reference_package_price, selected.name, amount.format(selected.priceMmk)),
                    style = MaterialTheme.typography.titleSmall)
            }
            if (!selected.alreadyPurchased) {
                Text(stringResource(R.string.payment_reference_description), style = MaterialTheme.typography.bodyMedium)
                if (payments.needsRecipient) {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        FilterChip(selected = !useWave && payments.recipient != null,
                            onClick = { useWave = false }, enabled = enabled && payments.recipient != null,
                            label = { Text("KPay") })
                        FilterChip(selected = useWave && payments.waveRecipient != null,
                            onClick = { useWave = true }, enabled = enabled && payments.waveRecipient != null,
                            label = { Text("Wave") })
                    }
                }
                recipient?.let { account ->
                    val context = LocalContext.current
                    val clipboardLabel = stringResource(R.string.payment_recipient_number)
                    Surface(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large,
                        color = MaterialTheme.colorScheme.surface, border = panelEdge()) {
                        Column {
                            Row(
                                Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.primaryFixed)
                                    .padding(ReedLayout.cardPadding),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(ReedLayout.cardPadding),
                            ) {
                                Image(painterResource(R.drawable.reed_3d_wallet), contentDescription = null,
                                    modifier = Modifier.size(54.dp))
                                Text(stringResource(R.string.payment_recipient_name, account.displayName),
                                    Modifier.weight(1f), style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onPrimaryFixed)
                            }
                            Column(Modifier.padding(ReedLayout.cardPadding),
                                verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(clipboardLabel, style = MaterialTheme.typography.labelLarge,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(account.transferIdentifier, style = MaterialTheme.typography.headlineSmall)
                                Button(modifier = Modifier.fillMaxWidth(), onClick = {
                                    val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                    clipboard.setPrimaryClip(ClipData.newPlainText(clipboardLabel, account.transferIdentifier))
                                    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
                                        Toast.makeText(context, R.string.payment_recipient_copied, Toast.LENGTH_SHORT).show()
                                    }
                                }) {
                                    Text(stringResource(R.string.payment_recipient_copy))
                                }
                            }
                        }
                    }
                }
                if (payments.needsRecipient && recipient == null) Text(stringResource(R.string.payment_recipient_unavailable))
            }
            OutlinedTextField(
                value = reference,
                onValueChange = {
                    reference = it.take(80)
                    requestId = UUID.randomUUID().toString()
                    sent = false
                },
                modifier = Modifier.fillMaxWidth(),
                label = { Text(stringResource(R.string.payment_reference_input)) },
                supportingText = { Text(stringResource(if (selected.alreadyPurchased) R.string.premium_package_purchased
                    else R.string.payment_reference_hint)) },
                enabled = canSubmit,
                singleLine = true,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, autoCorrectEnabled = false),
                shape = MaterialTheme.shapes.medium,
            )
            Action(stringResource(R.string.payment_reference_send), canSubmit && reference.trim().length >= 4, primary = true) {
                submit(PaymentReferenceInput(selected.id, selected.version, requestId, reference.trim(), quote)) {
                    reference = ""
                    requestId = UUID.randomUUID().toString()
                    sent = true
                }
            }
            if (sent) Text(stringResource(R.string.payment_reference_sent),
                Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        }
    }
    if (offline) Text(stringResource(R.string.payment_reference_online))
    payments.error?.let {
        Text(stringResource(it), Modifier.semantics { liveRegion = LiveRegionMode.Polite }, color = MaterialTheme.colorScheme.error)
    }

    if (payments.history.isNotEmpty()) {
        Section(stringResource(R.string.payment_reference_history))
        payments.history.forEach { payment ->
            key(payment.id) {
                StudyPanel {
                    val status = when (payment.status) {
                        "APPROVED" -> R.string.review_approved to StudyTone.Success
                        "REJECTED" -> R.string.status_rejected to StudyTone.Error
                        "ON_HOLD" -> R.string.payment_not_received to StudyTone.Warning
                        "CANCELLED" -> R.string.payment_reference_cancelled to StudyTone.Neutral
                        "UNDER_REVIEW" -> R.string.review_in_progress to StudyTone.Gold
                        else -> R.string.review_submitted to StudyTone.Neutral
                    }
                    StudyTag(stringResource(status.first), status.second)
                    Text(listOfNotNull(payment.paymentMethod, payment.productName).joinToString(" · "), style = MaterialTheme.typography.titleSmall)
                    Text(stringResource(R.string.payment_reference_entry, payment.referenceEnding, displayDate(payment.submittedAt)),
                        style = MaterialTheme.typography.bodySmall)
                    StaffReply(payment.customerFeedback, status.second)
                }
            }
        }
        if (payments.next != null) Action(stringResource(R.string.payment_reference_more), enabled, click = more)
    }
}

@Composable
private fun PackageChoice(
    product: PaymentProduct,
    selected: Boolean,
    enabled: Boolean,
    offline: Boolean,
    amount: NumberFormat,
    modifier: Modifier,
    loadCover: suspend (PaymentProduct) -> Bitmap?,
    choose: (PaymentProduct) -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val shape = MaterialTheme.shapes.medium
    var previewCover by remember(product.id, product.version) { mutableStateOf<Bitmap?>(null) }
    val cover by produceState<Bitmap?>(null, product.id, product.version, product.hasImage, offline) {
        value = null
        if (product.hasImage && !offline) value = loadCover(product)
    }
    Surface(
        modifier.clip(shape),
        shape = shape,
        color = when {
            product.alreadyPurchased -> colors.surfaceVariant
            selected -> colors.primaryContainer
            else -> colors.surfaceContainer
        },
        contentColor = when {
            product.alreadyPurchased -> colors.onSurfaceVariant
            selected -> colors.onPrimaryContainer
            else -> colors.onSurface
        },
        border = BorderStroke(if (selected) 2.dp else 1.dp, when {
            selected && product.alreadyPurchased -> colors.outline
            selected -> colors.primary
            else -> colors.outlineVariant
        }),
    ) {
        Column {
            cover?.let { bitmap ->
                Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f).background(colors.surfaceVariant)
                    .clickable(role = Role.Button, onClickLabel = stringResource(R.string.premium_package_view_cover)) {
                        previewCover = bitmap
                    }) {
                    val filter = if (product.alreadyPurchased) ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) }) else null
                    Image(bitmap.asImageBitmap(), stringResource(R.string.premium_package_cover, product.name),
                        Modifier.matchParentSize(), contentScale = ContentScale.Crop, colorFilter = filter)
                }
            }
            Row(Modifier.fillMaxWidth()
                .selectable(selected, enabled = enabled, role = Role.RadioButton, onClick = { choose(product) })
                .padding(start = 14.dp, end = 10.dp, top = 12.dp, bottom = 12.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(product.name, style = MaterialTheme.typography.titleSmall)
                    Text(stringResource(R.string.premium_package_price, amount.format(product.priceMmk)),
                        style = MaterialTheme.typography.titleMedium)
                    val days = product.durationDays
                    if (days != null) {
                        Text(stringResource(R.string.premium_package_days, amount.format(days)), style = MaterialTheme.typography.bodySmall)
                    } else if (product.descriptionMm != null || product.descriptionEn != null) {
                        Text(stringResource(R.string.premium_package_no_expiry), style = MaterialTheme.typography.bodySmall)
                    }
                    if (product.alreadyPurchased) {
                        Text(stringResource(R.string.premium_package_purchased), style = MaterialTheme.typography.bodySmall)
                    }
                }
                RadioButton(selected, onClick = null, enabled = enabled && !product.alreadyPurchased)
            }
        }
    }
    previewCover?.let { bitmap ->
        StudyImagePreview(
            bitmap,
            title = product.name,
            description = stringResource(R.string.premium_package_cover, product.name),
            onDismiss = { previewCover = null },
        )
    }
}
