@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val shortSessionDate = DateTimeFormatter.ofPattern("d MMM").withZone(ZoneId.of("Asia/Yangon"))

@Composable
internal fun RecentPractice(
    records: List<SessionRecord>,
    enabled: Boolean,
    showEmpty: Boolean,
    openRecord: (SessionRecord) -> Unit,
    openHistory: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
            itemVerticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(R.string.recent_practice), Modifier.semantics { heading() },
                style = MaterialTheme.typography.titleLarge)
            TextButton(onClick = openHistory, enabled = enabled, contentPadding = PaddingValues(horizontal = 8.dp)) {
                Text(stringResource(R.string.all_practice_history))
            }
        }
        if (records.isEmpty() && showEmpty) {
            Text(stringResource(R.string.first_practice_prompt), color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        SessionRecords(records.take(3), enabled, compact = true, open = openRecord)
    }
}

@Composable
internal fun SessionRecords(
    records: List<SessionRecord>,
    enabled: Boolean,
    compact: Boolean = false,
    open: (SessionRecord) -> Unit,
) {
    if (records.isEmpty()) return
    val rows: @Composable ColumnScope.() -> Unit = {
        records.forEachIndexed { index, record ->
            if (index > 0) HorizontalDivider(Modifier.padding(horizontal = 16.dp))
            SessionRow(record, enabled, compact) { open(record) }
        }
    }
    if (compact) Column(Modifier.fillMaxWidth().frostedSurface(MaterialTheme.shapes.large), content = rows)
    else DividedList(content = rows)
}

@Composable
private fun SessionRow(record: SessionRecord, enabled: Boolean, compact: Boolean, open: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val date = if (compact) {
        shortSessionDate.withLocale(LocalConfiguration.current.locales[0]).format(Instant.parse(record.createdAt))
    } else displayDate(record.createdAt)
    BoxWithConstraints(
        Modifier.fillMaxWidth().heightIn(min = 68.dp).clickable(enabled = enabled, role = Role.Button, onClick = open)
            .padding(horizontal = 16.dp, vertical = 13.dp),
    ) {
        val stacked = usesMyanmarLayout() || maxWidth < 310.dp || LocalDensity.current.fontScale >= 1.25f
        Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
            if (stacked) Text(record.subject.name, style = MaterialTheme.typography.titleMedium)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    if (!stacked) Text(record.subject.name, style = MaterialTheme.typography.titleMedium)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(9.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(record.mode.label(), style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceVariant)
                        Text(date, style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceVariant)
                        if (record.status != SessionStatus.COMPLETED || !compact) {
                            Text(record.status.label(), style = MaterialTheme.typography.bodySmall,
                                color = if (record.status == SessionStatus.ACTIVE) colors.primary else colors.onSurfaceVariant)
                        }
                    }
                    if (!compact && record.score != null && record.accuracy != null && record.durationSeconds != null) {
                        Text(stringResource(R.string.result_accuracy_duration, percent(record.accuracy), clock(record.durationSeconds.toLong())),
                            style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceVariant)
                    }
                }
                SessionMetric(record)
                NavigationChevron()
            }
        }
    }
}

@Composable
private fun SessionMetric(record: SessionRecord) {
    val colors = MaterialTheme.colorScheme
    val score = record.score
    val description = if (score == null) stringResource(R.string.record_answered, record.answered, record.total)
        else stringResource(R.string.record_score_description, score, record.total)
    Column(
        Modifier.widthIn(max = 96.dp).clearAndSetSemantics { contentDescription = description },
        horizontalAlignment = Alignment.End,
    ) {
        Text("${score ?: record.answered}/${record.total}", style = MaterialTheme.typography.titleMedium,
            color = if (score == null) colors.onSurface else colors.primary, textAlign = TextAlign.End)
        if (score == null) {
            Text(stringResource(R.string.palette_answered), style = MaterialTheme.typography.bodySmall,
                color = colors.onSurfaceVariant, textAlign = TextAlign.End)
        }
    }
}

@Composable
internal fun DividedList(content: @Composable ColumnScope.() -> Unit) {
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val listModifier = if (!dark) {
        Modifier.fillMaxWidth().frostedSurface(MaterialTheme.shapes.large)
    } else {
        Modifier.fillMaxWidth()
    }
    Surface(
        shape = MaterialTheme.shapes.large,
        color = if (dark) colors.surface else Color.Transparent,
        border = if (dark) panelEdge() else null,
        modifier = listModifier,
    ) {
        Column(content = content)
    }
}

@Composable
internal fun NavigationChevron(
    modifier: Modifier = Modifier,
    color: Color = MaterialTheme.colorScheme.onSurfaceVariant,
) {
    Canvas(modifier.size(12.dp)) {
        val tip = Offset(size.width * .66f, size.height / 2)
        val stroke = 1.4.dp.toPx()
        drawLine(color, Offset(size.width * .32f, size.height * .2f), tip, stroke, cap = StrokeCap.Round)
        drawLine(color, tip, Offset(size.width * .32f, size.height * .8f), stroke, cap = StrokeCap.Round)
    }
}
