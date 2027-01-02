@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

private const val maxSubmissionImages = 5

@Composable
internal fun formatCustomCompetitionDates(item: CustomCompetitionItem): String {
    val locale = LocalConfiguration.current.locales[0] ?: Locale.ENGLISH
    val formatter = remember(locale) { DateTimeFormatter.ofPattern("dd MMM yyyy", locale) }
    val start = runCatching { formatter.format(LocalDate.parse(item.startDate)) }.getOrDefault(item.startDate)
    if (item.dateMode == "SINGLE_DAY" || item.startDate == item.endDate) return start
    val end = runCatching { formatter.format(LocalDate.parse(item.endDate)) }.getOrDefault(item.endDate)
    return "$start – $end"
}

@Composable
private fun CustomCompetitionBadge(item: CustomCompetitionItem) {
    val (labelRes, tone) = when {
        item.mySubmission != null -> R.string.custom_comp_submitted_badge to StudyTone.Success
        item.phase == "ACTIVE" -> R.string.custom_comp_active_badge to StudyTone.Warning
        item.phase == "UPCOMING" -> R.string.custom_comp_upcoming_badge to StudyTone.Brand
        else -> R.string.custom_comp_ended_badge to StudyTone.Neutral
    }
    StudyTag(stringResource(labelRes), tone)
}

@Composable
private fun CustomPosterBanner(
    item: CustomCompetitionItem,
    loadPoster: suspend (CustomCompetitionItem) -> Bitmap?,
    heightDp: Int = 176,
    onClick: ((Bitmap) -> Unit)? = null,
) {
    if (!item.hasPoster) return
    val poster by produceState<Bitmap?>(initialValue = null, item.id, item.version) {
        value = loadPoster(item)
    }
    val bitmap = poster ?: return
    val description = item.title
    Image(
        bitmap = bitmap.asImageBitmap(),
        contentDescription = description,
        contentScale = ContentScale.Crop,
        modifier = Modifier
            .fillMaxWidth()
            .height(heightDp.dp)
            .clip(MaterialTheme.shapes.medium)
            .let { base ->
                if (onClick != null) base.clickable { onClick(bitmap) } else base
            },
    )
}

@Composable
internal fun CustomCompetitionsSection(
    state: PracticeState,
    vm: PracticeViewModel,
    enabled: Boolean,
) {
    val items = state.competitive.customCompetitions
    val owner = state.account?.id

    Section(stringResource(R.string.custom_competitions_title))
    if (items.isEmpty()) {
        StudyPanel {
            Text(
                stringResource(R.string.custom_comp_empty),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        return
    }

    items.forEach { item ->
        val dateText = formatCustomCompetitionDates(item)
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = MaterialTheme.shapes.extraLarge,
            color = MaterialTheme.colorScheme.surface,
            border = panelEdge(),
            onClick = { if (enabled) vm.openCustomCompetition(item.id) },
        ) {
            Column {
                if (item.hasPoster) {
                    CustomPosterBanner(item, vm::loadCustomCompetitionPoster, heightDp = 164)
                }
                Column(
                    Modifier
                        .fillMaxWidth()
                        .padding(horizontal = ReedLayout.inset, vertical = ReedLayout.cardPadding),
                    verticalArrangement = Arrangement.spacedBy(ReedLayout.gap),
                ) {
                    FlowRow(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text(
                            item.title,
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.weight(1f, fill = false),
                        )
                        CustomCompetitionBadge(item)
                    }

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(ReedLayout.gap),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        PracticeSymbol(PracticeIcon.Calendar, Modifier.size(18.dp))
                        Text(
                            dateText,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }

                    if (item.description.isNotBlank()) {
                        Text(
                            item.description,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }

                    when {
                        item.mySubmission != null -> {
                            Action(stringResource(R.string.custom_comp_view_submission), enabled, primary = false) {
                                vm.openCustomCompetition(item.id)
                            }
                        }
                        item.phase == "ACTIVE" -> {
                            Action(stringResource(R.string.custom_comp_enter_submit), enabled, primary = true) {
                                vm.openCustomCompetition(item.id)
                            }
                        }
                        item.phase == "UPCOMING" -> {
                            if (owner != null) {
                                CustomCompetitionReminderButton(item, owner, enabled)
                            }
                            Action(stringResource(R.string.view_details), enabled, primary = false) {
                                vm.openCustomCompetition(item.id)
                            }
                        }
                        else -> {
                            Action(stringResource(R.string.view_details), enabled, primary = false) {
                                vm.openCustomCompetition(item.id)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun CustomCompetitionDetailScreen(state: PracticeState, vm: PracticeViewModel) {
    val item = state.competitive.selectedCustomCompetition
    if (item == null) {
        if (state.busy) {
            CircularProgressIndicator()
        } else {
            StudyPanel {
                Text(stringResource(R.string.custom_comp_empty))
            }
        }
        return
    }

    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val owner = state.account?.id
    val online = !state.offline
    val dateText = formatCustomCompetitionDates(item)

    var previewBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var previewTitle by remember { mutableStateOf("") }

    StudyBanner(primary = true) {
        Title(item.title)
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            PracticeSymbol(PracticeIcon.Calendar, Modifier.size(18.dp))
            Text(dateText, color = studyBannerTint(), style = MaterialTheme.typography.bodyMedium)
        }
        CustomCompetitionBadge(item)
    }

    if (!online) {
        StudyPanel(tone = StudyTone.Warning) {
            Text(stringResource(R.string.competition_online_required))
        }
    }

    if (item.hasPoster) {
        CustomPosterBanner(
            item = item,
            loadPoster = vm::loadCustomCompetitionPoster,
            heightDp = 240,
            onClick = { bitmap ->
                previewTitle = item.title
                previewBitmap = bitmap
            },
        )
    }

    if (item.description.isNotBlank()) {
        StudyPanel {
            Section(stringResource(R.string.custom_comp_details_section))
            Text(item.description, style = MaterialTheme.typography.bodyLarge)
        }
    }

    state.competitive.customSubmitNotice?.let { noticeRes ->
        StudyPanel(tone = StudyTone.Success) {
            Text(stringResource(noticeRes))
        }
    }

    val submission = item.mySubmission
    when {
        submission != null -> {
            SubmittedAnswerSheetView(
                competitionId = item.id,
                submission = submission,
                loadImage = vm::loadCustomSubmissionImage,
                onPreviewImage = { bitmap, label ->
                    previewTitle = label
                    previewBitmap = bitmap
                },
            )
        }
        item.phase == "UPCOMING" -> {
            StudyPanel(tone = StudyTone.Brand) {
                Section(stringResource(R.string.custom_comp_upcoming_badge))
                Text(stringResource(R.string.custom_comp_opens_on, dateText))
                if (owner != null) {
                    CustomCompetitionReminderButton(item, owner, online && !state.busy)
                }
            }
        }
        item.phase == "ENDED" -> {
            StudyPanel {
                Section(stringResource(R.string.custom_comp_ended_badge))
                Text(
                    stringResource(R.string.custom_comp_ended),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        else -> {
            var answerText by rememberSaveable(item.id) { mutableStateOf("") }
            var participantName by rememberSaveable(item.id) { mutableStateOf("") }
            var currentGrade by rememberSaveable(item.id) { mutableStateOf("") }
            var phoneNumber by rememberSaveable(item.id) { mutableStateOf("") }
            val images = remember(item.id) { mutableStateListOf<PreparedAnswerImage>() }
            var processingImage by remember { mutableStateOf(false) }
            var localError by remember { mutableStateOf<Int?>(null) }
            var pendingCameraUri by remember { mutableStateOf<Uri?>(null) }
            var confirmSubmitOpen by remember { mutableStateOf(false) }

            val submitting = state.competitive.customSubmitting
            val canEdit = online && !submitting && !processingImage

            fun processUris(uris: List<Uri>, deleteTempAfter: Boolean = false) {
                val remainingSlots = maxSubmissionImages - images.size
                if (remainingSlots <= 0 || uris.isEmpty()) {
                    if (deleteTempAfter) uris.forEach { deleteCompetitionCaptureFile(context, it) }
                    return
                }
                val batch = uris.take(remainingSlots)
                val overflow = if (deleteTempAfter && uris.size > remainingSlots) uris.drop(remainingSlots) else emptyList()
                overflow.forEach { deleteCompetitionCaptureFile(context, it) }
                scope.launch {
                    processingImage = true
                    localError = null
                    try {
                        for (uri in batch) {
                            try {
                                val prepared = prepareCustomCompetitionImage(context.contentResolver, uri)
                                images.add(prepared)
                            } finally {
                                if (deleteTempAfter) deleteCompetitionCaptureFile(context, uri)
                            }
                        }
                    } catch (_: Exception) {
                        localError = R.string.custom_comp_image_invalid
                    } finally {
                        processingImage = false
                    }
                }
            }

            val cameraLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { captured ->
                val uri = pendingCameraUri
                pendingCameraUri = null
                if (uri != null) {
                    if (captured) {
                        processUris(listOf(uri), deleteTempAfter = true)
                    } else {
                        deleteCompetitionCaptureFile(context, uri)
                    }
                }
            }

            val galleryMultiLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.PickMultipleVisualMedia(maxSubmissionImages),
            ) { uris ->
                if (uris.isNotEmpty()) processUris(uris)
            }

            val gallerySingleLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.PickVisualMedia(),
            ) { uri ->
                if (uri != null) processUris(listOf(uri))
            }

            val answerSheetLabel = stringResource(R.string.custom_comp_answer_section)

            StudyPanel {
                Section(answerSheetLabel)
                Text(
                    stringResource(R.string.custom_comp_answer_hint),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                OutlinedTextField(
                    value = answerText,
                    onValueChange = {
                        answerText = it.take(20_000)
                        localError = null
                    },
                    enabled = canEdit,
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text(stringResource(R.string.custom_comp_type_answer_label)) },
                    placeholder = { Text(stringResource(R.string.custom_comp_type_answer_hint)) },
                    minLines = 6,
                    maxLines = 14,
                    colors = studyFieldColors(),
                )
                Text(
                    "${answerText.length} / 20000",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )

                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        stringResource(R.string.custom_comp_photo_section),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                    )
                    StudyTag("${images.size} / $maxSubmissionImages", StudyTone.Neutral)
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    SecondaryButton(
                        enabled = canEdit && images.size < maxSubmissionImages,
                        modifier = Modifier.weight(1f),
                        onClick = {
                            val uri = runCatching { createCompetitionCaptureUri(context) }.getOrNull()
                            if (uri == null) {
                                localError = R.string.custom_comp_camera_error
                            } else {
                                pendingCameraUri = uri
                                runCatching { cameraLauncher.launch(uri) }.onFailure {
                                    pendingCameraUri = null
                                    deleteCompetitionCaptureFile(context, uri)
                                    localError = R.string.custom_comp_camera_error
                                }
                            }
                        },
                    ) {
                        Text(stringResource(R.string.custom_comp_take_photo))
                    }
                    SecondaryButton(
                        enabled = canEdit && images.size < maxSubmissionImages,
                        modifier = Modifier.weight(1f),
                        onClick = {
                            val remaining = maxSubmissionImages - images.size
                            if (remaining <= 1) {
                                gallerySingleLauncher.launch(
                                    PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
                                )
                            } else {
                                galleryMultiLauncher.launch(
                                    PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
                                )
                            }
                        },
                    ) {
                        Text(stringResource(R.string.custom_comp_upload_photo))
                    }
                }

                if (processingImage) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                        Text(
                            stringResource(R.string.custom_comp_compressing_image),
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }

                if (images.isNotEmpty()) {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(images, key = { it.id }) { img ->
                            val removeLabel = stringResource(R.string.custom_comp_remove_photo)
                            Box(
                                modifier = Modifier
                                    .width(124.dp)
                                    .clip(MaterialTheme.shapes.medium)
                                    .background(MaterialTheme.colorScheme.surfaceContainer),
                            ) {
                                Column {
                                    Image(
                                        bitmap = img.preview.asImageBitmap(),
                                        contentDescription = null,
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(110.dp)
                                            .clickable {
                                                scope.launch {
                                                    val full = withContext(Dispatchers.IO) {
                                                        BitmapFactory.decodeByteArray(img.bytes, 0, img.bytes.size)
                                                    } ?: img.preview
                                                    previewTitle = answerSheetLabel
                                                    previewBitmap = full
                                                }
                                            },
                                    )
                                    Text(
                                        "${img.sizeKb} KB",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                    )
                                }
                                Surface(
                                    onClick = { images.removeAll { it.id == img.id } },
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.9f),
                                    modifier = Modifier
                                        .align(Alignment.TopEnd)
                                        .padding(6.dp)
                                        .size(28.dp)
                                        .semantics { contentDescription = removeLabel },
                                ) {
                                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                        PracticeSymbol(PracticeIcon.Close, Modifier.size(16.dp))
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Participant information panel placed directly below the answer section.
            StudyPanel {
                Section(stringResource(R.string.custom_comp_participant_section))
                OutlinedTextField(
                    value = participantName,
                    onValueChange = {
                        participantName = it.take(120)
                        localError = null
                    },
                    enabled = canEdit,
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text(stringResource(R.string.custom_comp_name_label)) },
                    colors = studyFieldColors(),
                )
                OutlinedTextField(
                    value = currentGrade,
                    onValueChange = {
                        currentGrade = it.take(60)
                        localError = null
                    },
                    enabled = canEdit,
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text(stringResource(R.string.custom_comp_grade_label)) },
                    colors = studyFieldColors(),
                )
                OutlinedTextField(
                    value = phoneNumber,
                    onValueChange = {
                        phoneNumber = it.take(30)
                        localError = null
                    },
                    enabled = canEdit,
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text(stringResource(R.string.custom_comp_phone_label)) },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    colors = studyFieldColors(),
                )
            }

            val visibleError = localError ?: state.competitive.customSubmitError
            visibleError?.let { errRes ->
                StudyPanel(tone = StudyTone.Error) {
                    Text(stringResource(errRes))
                }
            }

            Action(
                text = if (submitting) {
                    stringResource(R.string.custom_comp_submitting)
                } else {
                    stringResource(R.string.custom_comp_submit_action)
                },
                enabled = canEdit,
                primary = true,
            ) {
                val trimmedName = participantName.trim()
                val trimmedGrade = currentGrade.trim()
                val trimmedPhone = phoneNumber.trim()
                val hasAnswer = answerText.trim().isNotEmpty() || images.isNotEmpty()
                when {
                    !hasAnswer -> localError = R.string.custom_comp_error_answer_required
                    trimmedName.isEmpty() -> localError = R.string.custom_comp_error_name_required
                    trimmedGrade.isEmpty() -> localError = R.string.custom_comp_error_grade_required
                    trimmedPhone.length < 6 -> localError = R.string.custom_comp_error_phone_required
                    else -> {
                        localError = null
                        confirmSubmitOpen = true
                    }
                }
            }

            if (confirmSubmitOpen) {
                StudyDialog(
                    onDismissRequest = { confirmSubmitOpen = false },
                    title = { Text(stringResource(R.string.custom_comp_confirm_title)) },
                    text = { Text(stringResource(R.string.custom_comp_confirm_body)) },
                    confirmButton = {
                        TextButton(
                            onClick = {
                                confirmSubmitOpen = false
                                vm.submitCustomCompetition(
                                    competitionId = item.id,
                                    participantName = participantName.trim(),
                                    currentGrade = currentGrade.trim(),
                                    phoneNumber = phoneNumber.trim(),
                                    answerText = answerText.trim().ifEmpty { null },
                                    images = images.toList(),
                                )
                            },
                        ) {
                            Text(stringResource(R.string.custom_comp_submit_action))
                        }
                    },
                    dismissButton = {
                        TextButton(onClick = { confirmSubmitOpen = false }) {
                            Text(stringResource(R.string.cancel))
                        }
                    },
                )
            }
        }
    }

    previewBitmap?.let { bitmap ->
        StudyImagePreview(
            image = bitmap,
            title = previewTitle,
            description = previewTitle,
            onDismiss = { previewBitmap = null },
        )
    }
}

@Composable
private fun SubmittedAnswerSheetView(
    competitionId: String,
    submission: CustomCompetitionSubmission,
    loadImage: suspend (String, String) -> Bitmap?,
    onPreviewImage: (Bitmap, String) -> Unit,
) {
    submission.reward?.let { reward ->
        CustomRewardBadgeRow(
            tier = reward.tier,
            achievementLabel = reward.achievementLabel,
            subtitle = displayDate(reward.awardedAt),
            message = reward.message,
        )
    }

    StudyPanel(tone = StudyTone.Success) {
        Section(stringResource(R.string.custom_comp_submitted_badge))
        Text(stringResource(R.string.custom_comp_submitted_at, displayDate(submission.submittedAt)))
    }

    StudyPanel {
        Section(stringResource(R.string.custom_comp_participant_section))
        Text("${stringResource(R.string.custom_comp_name_label)}: ${submission.participantName}")
        Text("${stringResource(R.string.custom_comp_grade_label)}: ${submission.currentGrade}")
        Text("${stringResource(R.string.custom_comp_phone_label)}: ${submission.phoneNumber}")
    }

    if (!submission.answerText.isNullOrBlank()) {
        StudyPanel {
            Section(stringResource(R.string.custom_comp_type_answer_label))
            Text(submission.answerText, style = MaterialTheme.typography.bodyLarge)
        }
    }

    if (submission.images.isNotEmpty()) {
        StudyPanel {
            Section(stringResource(R.string.custom_comp_photo_section))
            LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                items(submission.images, key = { it.id }) { meta ->
                    val pageLabel = stringResource(R.string.custom_comp_page_label, meta.position + 1)
                    val bitmap by produceState<Bitmap?>(initialValue = null, competitionId, meta.id) {
                        value = loadImage(competitionId, meta.id)
                    }
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surfaceContainer,
                        modifier = Modifier
                            .width(128.dp)
                            .clickable(enabled = bitmap != null) {
                                bitmap?.let { onPreviewImage(it, pageLabel) }
                            },
                    ) {
                        Column {
                            val loaded = bitmap
                            if (loaded != null) {
                                Image(
                                    bitmap = loaded.asImageBitmap(),
                                    contentDescription = pageLabel,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(112.dp),
                                )
                            } else {
                                Box(
                                    Modifier
                                        .fillMaxWidth()
                                        .height(112.dp)
                                        .background(Color.Transparent),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                                }
                            }
                            Text(
                                pageLabel,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            )
                        }
                    }
                }
            }
        }
    }
}
