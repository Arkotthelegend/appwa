package org.myanmarpractice.app

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.border
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.pager.PageSize
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlin.math.abs

internal val PracticeQuestionCounts = listOf(1, 5, 10, 20, 50)
internal val PracticeExamMinutes = listOf(1, 5, 10, 20, 30, 60, 120)

@Composable
internal fun <T> OptionDropdown(
    label: String,
    values: List<T>,
    selected: (T) -> Boolean,
    valueLabel: @Composable (T) -> String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    compact: Boolean = false,
    onSelect: (T) -> Unit,
) {
    if (values.isEmpty()) return
    var expanded by remember { mutableStateOf(false) }
    LaunchedEffect(enabled) { if (!enabled) expanded = false }
    val colors = MaterialTheme.colorScheme
    val current = values.indexOfFirst(selected).coerceAtLeast(0)

    BoxWithConstraints {
        PickerButton(
            label, valueLabel(values[current]), expanded, enabled,
            modifier = if (compact) modifier else modifier.fillMaxWidth(),
            compact = compact,
            onClick = { expanded = true },
        )
        DropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false },
            modifier = if (compact) Modifier.widthIn(min = 150.dp) else Modifier.widthIn(min = maxWidth),
            shape = MaterialTheme.shapes.medium,
            containerColor = colors.surface,
            shadowElevation = 6.dp,
            border = panelEdge(),
        ) {
            values.forEachIndexed { index, value ->
                val active = index == current
                val shape = MaterialTheme.shapes.small
                DropdownMenuItem(
                    text = {
                        Text(valueLabel(value), style = MaterialTheme.typography.bodyMedium,
                            color = if (active) colors.onPrimaryContainer else colors.onSurface)
                    },
                    onClick = { expanded = false; onSelect(value) },
                    enabled = enabled,
                    modifier = Modifier.padding(horizontal = 6.dp).heightIn(min = 48.dp).clip(shape)
                        .background(if (active) colors.primaryContainer else Color.Transparent)
                        .semantics { this.selected = active },
                    trailingIcon = { if (active) SelectionCheck(colors.onPrimaryContainer) },
                )
            }
        }
    }
}

@Composable
private fun PickerButton(
    label: String,
    value: String,
    expanded: Boolean,
    enabled: Boolean,
    modifier: Modifier = Modifier,
    compact: Boolean = false,
    onClick: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val border by animateColorAsState(if (expanded) colors.primary else colors.outlineVariant, tween(160), label = "Picker border")
    val rotation by animateFloatAsState(if (expanded) 180f else 0f, tween(180), label = "Picker arrow")
    val pickerShape = if (compact) MaterialTheme.shapes.small else MaterialTheme.shapes.medium
    val pickerModifier = if (!dark) {
        modifier.semantics {
            role = Role.Button
            if (compact) contentDescription = label
        }.shadow(
            elevation = 4.dp,
            shape = pickerShape,
            clip = false,
            ambientColor = Color(0x300F2544),
            spotColor = Color(0x400F2544),
        ).border(
            1.dp,
            if (expanded) Brush.linearGradient(listOf(Color.White, colors.primary, Color.White))
            else Brush.linearGradient(listOf(Color.White.copy(alpha = 0.95f), Color(0xFFBFDBFE).copy(alpha = 0.5f), Color.White)),
            pickerShape,
        )
    } else {
        modifier.semantics {
            role = Role.Button
            if (compact) contentDescription = label
        }
    }
    Surface(
        onClick = onClick,
        enabled = enabled,
        modifier = pickerModifier,
        shape = pickerShape,
        border = if (dark) BorderStroke(1.dp, border) else null,
        color = if (dark) colors.surface else Color.White.copy(alpha = 0.88f),
        contentColor = if (enabled) colors.onSurface else colors.onSurfaceVariant.copy(alpha = .60f),
    ) {
        Row(
            Modifier.heightIn(min = if (compact) 48.dp else 60.dp)
                .padding(horizontal = if (compact) 12.dp else 16.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(if (compact) Modifier.widthIn(max = 116.dp) else Modifier.weight(1f)) {
                if (!compact) Text(label, style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceVariant)
                Text(value, style = if (compact) MaterialTheme.typography.labelLarge else MaterialTheme.typography.titleMedium,
                    maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            Canvas(Modifier.size(18.dp).rotate(rotation)) {
                val left = Offset(size.width * .24f, size.height * .40f)
                val point = Offset(size.width * .50f, size.height * .64f)
                val right = Offset(size.width * .76f, size.height * .40f)
                val ink = if (enabled) colors.primary else colors.onSurfaceVariant
                drawLine(ink, left, point, 1.7.dp.toPx(), StrokeCap.Round)
                drawLine(ink, point, right, 1.7.dp.toPx(), StrokeCap.Round)
            }
        }
    }
}

@Composable
internal fun NumberWheelPicker(
    label: String,
    values: List<Int>,
    value: Int,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    onSelect: (Int) -> Unit,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(enabled) { if (!enabled) open = false }
    PickerButton(label, value.toString(), open, enabled, modifier = modifier.fillMaxWidth()) { open = true }
    if (!open) return

    val choices = remember(values, value) { if (value in values) values else (values + value).sorted() }
    val pager = rememberPagerState(initialPage = choices.indexOf(value), pageCount = { choices.size })
    val scope = rememberCoroutineScope()
    val colors = MaterialTheme.colorScheme
    val type = MaterialTheme.typography.titleLarge
    val rowHeight = maxOf(52.dp, with(LocalDensity.current) { type.lineHeight.toDp() } + 8.dp)

    AlertDialog(
        onDismissRequest = { open = false },
        title = { Text(label) },
        text = {
            BoxWithConstraints(
                Modifier.fillMaxWidth().height(rowHeight * 3).clip(MaterialTheme.shapes.medium)
                    .background(colors.surfaceContainerLow),
            ) {
                val pageHeight = maxHeight / 3
                Box(Modifier.align(Alignment.Center).fillMaxWidth().padding(horizontal = 10.dp)
                    .height(pageHeight).clip(MaterialTheme.shapes.small).background(colors.primaryContainer))
                VerticalPager(
                    state = pager,
                    modifier = Modifier.fillMaxSize().selectableGroup().testTag("number-wheel"),
                    contentPadding = PaddingValues(vertical = pageHeight),
                    pageSize = PageSize.Fixed(pageHeight),
                    key = { choices[it] },
                ) { page ->
                    val active = page == pager.currentPage
                    val ink by animateColorAsState(if (active) colors.onPrimaryContainer else colors.onSurfaceVariant,
                        tween(130), label = "Wheel text")
                    Box(
                        Modifier.fillMaxSize().selectable(active, role = Role.RadioButton) {
                            scope.launch { pager.animateScrollToPage(page) }
                        },
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(choices[page].toString(), color = ink, style = type, modifier = Modifier.graphicsLayer {
                            val distance = abs(pager.currentPage - page + pager.currentPageOffsetFraction)
                                .coerceIn(0f, 1f)
                            scaleX = 1f - .18f * distance
                            scaleY = scaleX
                        })
                    }
                }
            }
        },
        confirmButton = {
            Button(enabled = enabled && !pager.isScrollInProgress, onClick = {
                open = false
                onSelect(choices[pager.settledPage])
            }) { Text(stringResource(R.string.confirm)) }
        },
        dismissButton = { TextButton(onClick = { open = false }) { Text(stringResource(R.string.close)) } },
    )
}

@Composable
internal fun SwitchRow(
    label: String,
    checked: Boolean,
    enabled: Boolean,
    modifier: Modifier = Modifier,
    highlight: Boolean = false,
    onCheckedChange: (Boolean) -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val track = if (highlight) colors.tertiary else colors.primary
    val thumb = if (highlight) colors.onTertiary else colors.onPrimary
    val checkedFill = if (highlight) colors.tertiaryContainer else colors.primaryContainer
    val fill by animateColorAsState(if (checked) checkedFill else colors.surface, tween(180), label = "Switch row fill")
    val rowModifier = if (!dark) {
        modifier.fillMaxWidth().shadow(
            elevation = 4.dp,
            shape = MaterialTheme.shapes.medium,
            clip = false,
            ambientColor = Color(0x250F2544),
            spotColor = Color(0x350F2544),
        ).border(panelEdge(), MaterialTheme.shapes.medium)
    } else {
        modifier.fillMaxWidth()
    }
    Surface(
        shape = MaterialTheme.shapes.medium,
        color = if (dark) fill else if (checked) checkedFill.copy(alpha = 0.85f) else Color.White.copy(alpha = 0.85f),
        contentColor = colors.onSurface,
        border = if (dark) panelEdge() else null,
        modifier = rowModifier,
    ) {
        Row(
            modifier.fillMaxWidth().heightIn(min = 56.dp)
                .toggleable(checked, enabled = enabled, role = Role.Switch, onValueChange = onCheckedChange)
                .padding(horizontal = 14.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(label, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
            Switch(
                checked = checked,
                onCheckedChange = null,
                enabled = enabled,
                colors = SwitchDefaults.colors(checkedTrackColor = track, checkedThumbColor = thumb, checkedBorderColor = thumb,
                    uncheckedTrackColor = colors.surfaceContainerHigh, uncheckedBorderColor = colors.outline),
                thumbContent = {
                    AnimatedVisibility(visible = checked, enter = fadeIn(tween(100)) + scaleIn(tween(140)),
                        exit = fadeOut(tween(100)) + scaleOut(tween(140))) {
                        SelectionCheck(track, iconSize = 12.dp)
                    }
                },
            )
        }
    }
}

@Composable
internal fun SelectionCheck(color: Color, iconSize: Dp = 16.dp) {
    Canvas(Modifier.size(iconSize)) {
        val left = Offset(size.width * .18f, size.height * .52f)
        val point = Offset(size.width * .41f, size.height * .74f)
        val right = Offset(size.width * .82f, size.height * .28f)
        drawLine(color, left, point, 1.65.dp.toPx(), StrokeCap.Round)
        drawLine(color, point, right, 1.65.dp.toPx(), StrokeCap.Round)
    }
}
