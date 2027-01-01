package org.myanmarpractice.app

import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import java.io.IOException

@Composable
internal fun LearnerProfile(state: PracticeState, vm: PracticeViewModel) {
    val resolver = LocalContext.current.applicationContext.contentResolver
    var pendingCropUri by remember { mutableStateOf<Uri?>(null) }
    var cropBitmap by remember { mutableStateOf<Bitmap?>(null) }
    val picker = rememberLauncherForActivityResult(PickVisualMedia()) { uri ->
        if (uri != null) pendingCropUri = uri
    }

    LaunchedEffect(pendingCropUri) {
        val uri = pendingCropUri ?: return@LaunchedEffect
        val decoded = try {
            loadProfilePhotoForCrop(resolver, uri)
        } catch (_: IOException) {
            null
        } catch (_: SecurityException) {
            null
        }
        if (decoded == null) {
            pendingCropUri = null
            vm.reportInvalidProfilePhoto()
        } else {
            cropBitmap = decoded
        }
    }

    LearnerProfileCard(
        state = state,
        choosePhoto = { picker.launch(PickVisualMediaRequest(PickVisualMedia.ImageOnly)) },
        removePhoto = vm::removeProfilePhoto,
        retryPhoto = vm::refreshProfilePhoto,
        updateDisplayName = vm::updateDisplayName,
        clearDisplayNameFeedback = vm::clearDisplayNameFeedback,
    )
    LearnerCustomAchievementsCard(state.customRewards)
    LearningProfileCard(state, vm)

    val bitmapToCrop = cropBitmap
    if (bitmapToCrop != null) {
        ProfilePhotoCropDialog(
            bitmap = bitmapToCrop,
            busy = state.profilePhotoBusy,
            onDismiss = {
                pendingCropUri = null
                cropBitmap = null
            },
            onConfirm = { crop ->
                vm.uploadCroppedProfilePhoto(bitmapToCrop, crop)
                pendingCropUri = null
                cropBitmap = null
            },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun LearningProfileCard(state: PracticeState, vm: PracticeViewModel, editFromToday: Boolean = false) {
    val account = state.account ?: return
    val currentGrade = account.parsedGrade
    val currentCombination = account.parsedCombination
    val hasProfile = currentGrade != null && currentCombination != null
    var editing by rememberSaveable(account.id, hasProfile) { mutableStateOf(editFromToday || !hasProfile) }
    var selectedGrade by rememberSaveable(account.id, currentGrade?.wire) { mutableStateOf(currentGrade) }
    var selectedCombination by rememberSaveable(account.id, currentCombination?.wire) { mutableStateOf(currentCombination) }
    var confirmChange by rememberSaveable { mutableStateOf(false) }
    var validationError by rememberSaveable { mutableStateOf(false) }

    val enabled = !state.busy && !state.curriculumSaving && !state.offline

    StudyPanel(featured = !editFromToday) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(ReedLayout.cardPadding)) {
            if (!editFromToday) {
                Image(painterResource(R.drawable.reed_3d_books), contentDescription = null,
                    modifier = Modifier.size(if (editing) 52.dp else 72.dp))
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Section(stringResource(R.string.learning_profile_title))
                if (!editing && hasProfile) {
                    StudyTag(stringResource(currentGrade.label), StudyTone.Gold)
                    Text(stringResource(currentCombination.label), style = MaterialTheme.typography.bodyLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
        if (!editing && hasProfile) {
            if (state.offline) {
                Text(stringResource(R.string.curriculum_offline_notice), style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            SecondaryButton(
                onClick = {
                    selectedGrade = currentGrade
                    selectedCombination = currentCombination
                    validationError = false
                    editing = true
                },
                enabled = enabled,
            ) {
                Text(stringResource(R.string.change))
            }
        } else {
            CurriculumSelectorForm(
                selectedGrade = selectedGrade,
                selectedCombination = selectedCombination,
                onSelectGrade = { selectedGrade = it; validationError = false },
                onSelectCombination = { selectedCombination = it; validationError = false },
                validationError = validationError,
                saving = state.curriculumSaving,
                enabled = enabled,
                showCancel = hasProfile,
                onCancel = {
                    if (editFromToday) vm.cancelCurriculumSetup()
                    selectedGrade = currentGrade
                    selectedCombination = currentCombination
                    validationError = false
                    editing = false
                },
                onSave = {
                    val g = selectedGrade
                    val c = selectedCombination
                    if (g == null || c == null) {
                        validationError = true
                    } else if (hasProfile && (g != currentGrade || c != currentCombination)) {
                        confirmChange = true
                    } else {
                        vm.saveCurriculum(g, c)
                        editing = false
                    }
                },
            )
        }
    }

    if (confirmChange && selectedGrade != null && selectedCombination != null) {
        StudyDialog(
            onDismissRequest = { confirmChange = false },
            title = { Text(stringResource(R.string.curriculum_change_confirm_title)) },
            text = {
                Text(stringResource(
                    R.string.curriculum_change_confirm_body,
                    stringResource(selectedGrade!!.label),
                    stringResource(selectedCombination!!.label),
                ))
            },
            confirmButton = {
                TextButton(onClick = {
                    confirmChange = false
                    vm.saveCurriculum(selectedGrade!!, selectedCombination!!)
                    editing = false
                }) { Text(stringResource(R.string.save_changes)) }
            },
            dismissButton = {
                TextButton(onClick = { confirmChange = false }) { Text(stringResource(R.string.cancel)) }
            },
        )
    }
}

@Composable
internal fun CurriculumSetupScreen(state: PracticeState, vm: PracticeViewModel) {
    if (state.account?.hasCurriculum == true) {
        LearningProfileCard(state, vm, editFromToday = true)
        return
    }
    val account = state.account
    var selectedGrade by rememberSaveable(account?.id) {
        mutableStateOf(account?.parsedGrade)
    }
    var selectedCombination by rememberSaveable(account?.id) { mutableStateOf(account?.parsedCombination) }
    var validationError by rememberSaveable { mutableStateOf(false) }
    val enabled = !state.busy && !state.curriculumSaving && !state.offline

    StudyBanner(primary = true) {
        Title(stringResource(R.string.learning_profile_title))
        Text(stringResource(R.string.curriculum_setup_subtitle), color = studyBannerTint())
    }

    if (state.offline) {
        StudyPanel(tone = StudyTone.Warning) {
            Text(stringResource(R.string.curriculum_offline_notice))
        }
    }

    StudyPanel {
        CurriculumSelectorForm(
            selectedGrade = selectedGrade,
            selectedCombination = selectedCombination,
            onSelectGrade = { selectedGrade = it; validationError = false },
            onSelectCombination = { selectedCombination = it; validationError = false },
            validationError = validationError,
            saving = state.curriculumSaving,
            enabled = enabled,
            showCancel = true,
            onCancel = vm::cancelCurriculumSetup,
            onSave = {
                val g = selectedGrade
                val c = selectedCombination
                if (g == null || c == null) {
                    validationError = true
                } else {
                    vm.saveCurriculum(g, c)
                }
            },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CurriculumSelectorForm(
    selectedGrade: SchoolGrade?,
    selectedCombination: SubjectCombination?,
    onSelectGrade: (SchoolGrade) -> Unit,
    onSelectCombination: (SubjectCombination) -> Unit,
    validationError: Boolean,
    saving: Boolean,
    enabled: Boolean,
    showCancel: Boolean,
    onCancel: () -> Unit,
    onSave: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val type = MaterialTheme.typography

    Text(stringResource(R.string.choose_your_grade), style = type.titleMedium)
    FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(ReedLayout.gap),
        verticalArrangement = Arrangement.spacedBy(ReedLayout.gap),
    ) {
        SchoolGrade.entries.forEach { grade ->
            val selected = selectedGrade == grade
            FilterChip(
                selected = selected,
                onClick = { onSelectGrade(grade) },
                enabled = enabled,
                label = { Text(stringResource(grade.label)) },
                modifier = Modifier.heightIn(min = ReedLayout.touch),
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = colors.primaryContainer,
                    selectedLabelColor = colors.onPrimaryContainer,
                ),
            )
        }
    }

    Spacer(Modifier.height(4.dp))
    Text(stringResource(R.string.choose_your_combination), style = type.titleMedium)
    Column(verticalArrangement = Arrangement.spacedBy(ReedLayout.gap)) {
        SubjectCombination.entries.forEach { combo ->
            val selected = selectedCombination == combo
            val border = if (selected) colors.primary else colors.outlineVariant
            val bg = if (selected) colors.primaryContainer.copy(alpha = 0.4f) else colors.surface
            Surface(
                modifier = Modifier.fillMaxWidth().heightIn(min = ReedLayout.touch)
                    .clickable(enabled = enabled, role = Role.RadioButton) { onSelectCombination(combo) },
                shape = MaterialTheme.shapes.medium,
                color = bg,
                border = androidx.compose.foundation.BorderStroke(if (selected) 2.dp else 1.dp, border),
            ) {
                Column(Modifier.padding(horizontal = ReedLayout.cardPadding, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(stringResource(combo.label), style = type.titleMedium, color = colors.onSurface)
                    Text(
                        stringResource(if (combo == SubjectCombination.BIO) R.string.combination_bio_subjects else R.string.combination_eco_subjects),
                        style = type.bodySmall,
                        color = colors.onSurfaceVariant,
                    )
                }
            }
        }
    }

    if (validationError) {
        Text(
            stringResource(R.string.curriculum_validation_error),
            style = type.bodySmall,
            color = colors.error,
        )
    }

    if (saving) {
        LinearProgressIndicator(Modifier.fillMaxWidth())
    }

    Action(stringResource(R.string.save_changes), enabled = enabled, primary = true, click = onSave)
    if (showCancel) {
        SecondaryButton(onClick = onCancel, enabled = enabled && !saving) {
            Text(stringResource(R.string.cancel))
        }
    }
}

@Composable
internal fun LearnerProfileCard(
    state: PracticeState,
    choosePhoto: () -> Unit,
    removePhoto: () -> Unit,
    retryPhoto: () -> Unit,
    updateDisplayName: (String, () -> Unit) -> Unit = { _, _ -> },
    clearDisplayNameFeedback: () -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val colors = MaterialTheme.colorScheme
    val type = MaterialTheme.typography
    var confirmRemoval by rememberSaveable(state.account?.id) { mutableStateOf(false) }
    var editingName by rememberSaveable(state.account?.id) { mutableStateOf(false) }
    var nameDraft by rememberSaveable(state.account?.id) { mutableStateOf("") }
    var localNameError by rememberSaveable(state.account?.id) { mutableStateOf<Int?>(null) }
    val summary = state.summary
    val photo = state.profilePhoto
    var showPhoto by remember(state.account?.id, photo?.bitmap) { mutableStateOf(false) }
    val enabled = state.account != null && !state.offline && !state.profilePhotoBusy && !state.busy
    val nameEnabled = state.account != null && !state.offline && !state.busy && !state.displayNameSaving
    val name = state.account?.displayName?.trim().orEmpty()
    val accent = if (colors.isReedDark) ReedPalette.DarkPrimary else ReedPalette.Primary
    val premium = state.access?.access == "PREMIUM"
    val heroInk = colors.onSurface
    val heroMuted = colors.onSurfaceVariant
    val heroRule = heroInk.copy(alpha = .14f)

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.extraLarge,
        color = colors.surface,
        border = panelEdge(),
    ) {
        Column(Modifier.fillMaxWidth()) {
            Column(
                Modifier.fillMaxWidth()
                    .background(Brush.verticalGradient(listOf(
                        colors.surfaceBright, colors.surfaceContainer,
                    )))
                    .padding(horizontal = ReedLayout.inset, vertical = ReedLayout.inset),
                verticalArrangement = Arrangement.spacedBy(ReedLayout.groupGap),
            ) {
                Row(
                    Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(ReedLayout.cardPadding),
                ) {
                    val viewPhoto = if (photo == null) Modifier else Modifier.clickable(
                        role = Role.Button,
                        onClickLabel = stringResource(R.string.view_profile_photo),
                        onClick = { showPhoto = true },
                    )
                    Box {
                        Box(Modifier.size(80.dp).clip(CircleShape).then(viewPhoto)
                            .border(if (premium) 4.dp else 2.dp, accent, CircleShape)
                            .padding(if (premium) 6.dp else 3.dp)) {
                            ProfileAvatar(photo?.bitmap, Modifier.fillMaxSize())
                        }
                        if (premium) {
                            Image(painterResource(R.drawable.reed_3d_crown), contentDescription = null,
                                modifier = Modifier.align(Alignment.TopEnd).offset(x = 7.dp, y = (-12).dp).size(36.dp))
                        }
                    }
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        val displayName = if (name.isBlank()) stringResource(R.string.learner_profile) else name
                        Text(
                            text = displayName,
                            modifier = Modifier.semantics { heading() },
                            style = type.headlineSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = heroInk,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        if (premium) {
                            Surface(shape = CircleShape, color = ReedPalette.DarkPrimary, contentColor = ReedPalette.Background) {
                                Text(stringResource(R.string.premium_member), Modifier.padding(horizontal = 10.dp, vertical = 3.dp),
                                    style = type.labelLarge, fontWeight = FontWeight.Bold)
                            }
                        }
                        if (name.isBlank()) {
                            Text(stringResource(R.string.no_display_name_set),
                                style = type.bodySmall, color = heroMuted)
                        }
                    }
                }

                if (summary != null) {
                    HorizontalDivider(color = heroRule)
                    ProfileStats(summary, valueColor = heroInk, labelColor = heroMuted, dividerColor = heroRule)
                } else if (!state.busy) {
                    HorizontalDivider(color = heroRule)
                    Text(stringResource(R.string.profile_no_stats),
                        style = type.bodySmall, color = heroMuted)
                }
            }

            // ── Display name & profile photo controls ────────────
            Column(Modifier.fillMaxWidth().padding(horizontal = ReedLayout.inset, vertical = ReedLayout.gap)) {
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 56.dp)
                        .clickable(enabled = nameEnabled, role = Role.Button) {
                            clearDisplayNameFeedback()
                            localNameError = null
                            nameDraft = name.take(DISPLAY_NAME_MAX_LENGTH)
                            editingName = true
                        }
                        .padding(vertical = ReedLayout.gap)
                        .semantics(mergeDescendants = true) {},
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(ReedLayout.groupGap),
                ) {
                    Text(
                        stringResource(R.string.change_display_name),
                        Modifier.weight(1f),
                        style = type.bodyLarge,
                        color = if (nameEnabled) colors.onSurface else colors.onSurfaceVariant,
                    )
                    NavigationChevron()
                }
                state.displayNameNotice?.let { noticeRes ->
                    Text(
                        stringResource(noticeRes),
                        Modifier.padding(bottom = 4.dp).semantics { liveRegion = LiveRegionMode.Polite },
                        style = type.bodySmall,
                        color = colors.primary,
                    )
                }
                HorizontalDivider(color = colors.outlineVariant.copy(alpha = 0.6f))
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 56.dp)
                        .clickable(enabled = enabled, role = Role.Button, onClick = choosePhoto)
                        .padding(vertical = ReedLayout.gap)
                        .semantics(mergeDescendants = true) {},
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(ReedLayout.groupGap),
                ) {
                    Text(
                        stringResource(if (photo == null) R.string.add_profile_photo else R.string.change_profile_photo),
                        Modifier.weight(1f),
                        style = type.bodyLarge,
                        color = if (enabled) colors.onSurface else colors.onSurfaceVariant,
                    )
                    NavigationChevron()
                }

                if (photo != null) {
                    TextButton(
                        enabled = enabled,
                        onClick = { confirmRemoval = true },
                        contentPadding = PaddingValues(horizontal = 0.dp, vertical = 4.dp),
                    ) {
                        Text(
                            stringResource(R.string.remove_profile_photo),
                            color = if (enabled) colors.error else colors.onSurfaceVariant,
                        )
                    }
                }

                if (state.profilePhotoBusy) {
                    LinearProgressIndicator(Modifier.fillMaxWidth().padding(top = 4.dp))
                }
                val notice = if (state.offline) R.string.profile_photo_online else state.profilePhotoError
                if (notice != null) {
                    Text(stringResource(notice), Modifier.padding(top = 8.dp).semantics { liveRegion = LiveRegionMode.Polite },
                        style = type.bodySmall,
                        color = if (state.offline) colors.onSurfaceVariant else colors.error)
                }
                if (!state.offline && state.profilePhotoError in
                    listOf(R.string.profile_photo_load_error, R.string.profile_photo_sharing_reload)) {
                    TextButton(enabled = enabled, onClick = retryPhoto) { Text(stringResource(R.string.try_again)) }
                }
            }
        }
    }

    if (showPhoto && photo != null) {
        val label = stringResource(R.string.profile_photo)
        StudyImagePreview(photo.bitmap, title = label, description = label, onDismiss = { showPhoto = false })
    }

    if (editingName) {
        val normalized = normalizeDisplayName(nameDraft)
        val activeError = localNameError ?: state.displayNameError
        val submitName = {
            val validation = when {
                normalized.length < DISPLAY_NAME_MIN_LENGTH -> R.string.display_name_too_short
                normalized.length > DISPLAY_NAME_MAX_LENGTH -> R.string.display_name_too_long
                normalized.contains('@') -> R.string.display_name_no_at
                else -> null
            }
            if (validation != null) {
                localNameError = validation
            } else {
                localNameError = null
                updateDisplayName(normalized) { editingName = false }
            }
        }
        StudyDialog(
            onDismissRequest = { if (!state.displayNameSaving) editingName = false },
            title = { Text(stringResource(R.string.change_display_name)) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = nameDraft,
                        onValueChange = { raw ->
                            val cleaned = raw.replace('\n', ' ').replace('\r', ' ').take(DISPLAY_NAME_MAX_LENGTH)
                            nameDraft = cleaned
                            localNameError = null
                            if (state.displayNameError != null) clearDisplayNameFeedback()
                        },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = !state.displayNameSaving,
                        singleLine = true,
                        isError = activeError != null,
                        label = { Text(stringResource(R.string.display_name_label)) },
                        supportingText = {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                val helper = when (activeError) {
                                    R.string.display_name_too_short -> stringResource(activeError, DISPLAY_NAME_MIN_LENGTH)
                                    R.string.display_name_too_long -> stringResource(activeError, DISPLAY_NAME_MAX_LENGTH)
                                    null -> stringResource(R.string.display_name_hint, DISPLAY_NAME_MIN_LENGTH, DISPLAY_NAME_MAX_LENGTH)
                                    else -> stringResource(activeError)
                                }
                                Text(helper, Modifier.weight(1f))
                                Text(stringResource(R.string.display_name_counter, nameDraft.length, DISPLAY_NAME_MAX_LENGTH))
                            }
                        },
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                        keyboardActions = KeyboardActions(onDone = { if (!state.displayNameSaving) submitName() }),
                    )
                    if (state.displayNameSaving) LinearProgressIndicator(Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                TextButton(enabled = !state.displayNameSaving, onClick = submitName) {
                    Text(stringResource(R.string.save_changes))
                }
            },
            dismissButton = {
                TextButton(enabled = !state.displayNameSaving, onClick = { editingName = false }) {
                    Text(stringResource(R.string.cancel))
                }
            },
        )
    }

    if (confirmRemoval) {
        StudyDialog(
            onDismissRequest = { confirmRemoval = false },
            title = { Text(stringResource(R.string.confirm_remove_profile_photo)) },
            confirmButton = {
                TextButton(enabled = enabled, onClick = {
                    confirmRemoval = false
                    removePhoto()
                }) { Text(stringResource(R.string.remove_profile_photo)) }
            },
            dismissButton = {
                TextButton(onClick = { confirmRemoval = false }) { Text(stringResource(R.string.keep_profile_photo)) }
            },
        )
    }
}

@Composable
private fun ProfileStats(
    summary: LearningSummary,
    valueColor: Color,
    labelColor: Color,
    dividerColor: Color,
) {
    val type = MaterialTheme.typography
    val metrics = listOf(
        summary.answered.toString() to R.string.profile_answered,
        percent(summary.accuracy) to R.string.profile_accuracy,
        summary.completedSessions.toString() to R.string.profile_sessions,
        summary.studyStreak.toString() to R.string.profile_streak,
    )
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val perRow = when {
            LocalDensity.current.fontScale > 1.45f -> 1
            maxWidth >= 480.dp -> 4
            else -> 2
        }
        Column(verticalArrangement = Arrangement.spacedBy(ReedLayout.groupGap)) {
            metrics.chunked(perRow).forEachIndexed { rowIndex, group ->
                if (rowIndex > 0) HorizontalDivider(color = dividerColor)
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    group.forEachIndexed { index, (value, label) ->
                        if (index > 0) {
                            Spacer(Modifier.width(1.dp).height(34.dp).background(dividerColor))
                        }
                        Column(
                            Modifier.weight(1f)
                                .padding(start = if (index == 0) 0.dp else ReedLayout.groupGap)
                                .semantics(mergeDescendants = true) {},
                            verticalArrangement = Arrangement.spacedBy(1.dp),
                        ) {
                            Text(value, style = type.titleLarge.copy(fontFeatureSettings = "tnum"),
                                color = valueColor, maxLines = 1)
                            Text(stringResource(label), style = type.bodySmall,
                                color = labelColor, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun ProfileAvatar(photo: Bitmap?, modifier: Modifier) {
    val colors = MaterialTheme.colorScheme
    Box(modifier.clip(CircleShape).background(colors.primaryContainer), contentAlignment = Alignment.Center) {
        if (photo != null) {
            Image(photo.asImageBitmap(), stringResource(R.string.profile_photo),
                modifier = Modifier.matchParentSize(), contentScale = ContentScale.Crop)
        } else {
            CompositionLocalProvider(LocalContentColor provides colors.onPrimaryContainer) {
                PracticeSymbol(PracticeIcon.Person, Modifier.fillMaxSize(.5f))
            }
        }
    }
}

@Composable
internal fun ProfileDailyProgress(summary: LearningSummary) {
    val colors = MaterialTheme.colorScheme
    TonalPanel {
        Text(stringResource(R.string.todays_practice), Modifier.semantics { heading() },
            style = MaterialTheme.typography.titleMedium)
        StudyProgressBar(summary.dailyProgress)
        Text(stringResource(R.string.daily_question_count, summary.todayAnswered, summary.dailyGoal),
            style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceVariant)
    }
}
