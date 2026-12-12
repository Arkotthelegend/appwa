@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp

@Composable
internal fun NotesMenu(openGrammar: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    Title(stringResource(R.string.notes_title))
    Text(
        text = stringResource(R.string.notes_subtitle),
        style = MaterialTheme.typography.bodyMedium,
        color = colors.onSurfaceVariant,
    )
    Surface(
        onClick = openGrammar,
        modifier = Modifier
            .fillMaxWidth()
            .semantics { role = Role.Button },
        shape = MaterialTheme.shapes.extraLarge,
        color = colors.surface,
        border = panelEdge(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 84.dp)
                .padding(ReedLayout.cardPadding),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Image(
                painter = painterResource(R.drawable.reed_study_notebook),
                contentDescription = null,
                modifier = Modifier.size(48.dp),
            )
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = stringResource(R.string.notes_grammar_title),
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.onSurface,
                    )
                    StudyTag(stringResource(R.string.notes_offline_free_tag), StudyTone.Brand)
                }
                Text(
                    text = stringResource(R.string.notes_grammar_subtitle),
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.onSurfaceVariant,
                )
            }
            NavigationChevron()
        }
    }
}

@Composable
internal fun GrammarTopicsScreen(
    onOpenTopic: (String) -> Unit,
    modifier: Modifier = Modifier,
    catalogOverride: GrammarCatalog? = null,
    syncing: Boolean = false,
    onRefresh: (() -> Unit)? = null,
) {
    val catalog = rememberGrammarCatalog(catalogOverride)
    var selectedGroupName by rememberSaveable { mutableStateOf(GrammarGroup.STANDARD.name) }
    var searchQuery by rememberSaveable { mutableStateOf("") }
    val selectedGroup = remember(selectedGroupName) {
        GrammarGroup.entries.firstOrNull { it.name == selectedGroupName } ?: GrammarGroup.STANDARD
    }
    val colors = MaterialTheme.colorScheme

    BoxWithConstraints(modifier.fillMaxSize()) {
        val gutter = if (maxWidth >= 560.dp) ReedLayout.wideInset else ReedLayout.inset
        if (catalog == null) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = gutter, vertical = 20.dp),
                verticalArrangement = Arrangement.spacedBy(ReedLayout.groupGap),
            ) {
                StudyBanner(primary = true, illustration = R.drawable.reed_study_notebook) {
                    Title(stringResource(R.string.grammar_topics_title))
                    Text(stringResource(R.string.grammar_loading), color = StudyBannerTint)
                }
            }
            return@BoxWithConstraints
        }

        val standardCount = remember(catalog) { catalog.topics.count { it.group == GrammarGroup.STANDARD.wire } }
        val pastExamCount = remember(catalog) { catalog.topics.count { it.group == GrammarGroup.PAST_EXAM.wire } }
        val filteredTopics = remember(catalog, selectedGroup, searchQuery) {
            filterGrammarTopics(catalog.topics, selectedGroup, searchQuery)
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = gutter, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(ReedLayout.groupGap),
        ) {
            item(key = "grammar-banner") {
                StudyBanner(primary = true, illustration = R.drawable.reed_study_notebook) {
                    Title(stringResource(R.string.grammar_topics_title))
                    Text(stringResource(R.string.grammar_topics_subtitle), color = StudyBannerTint)
                }
            }
            item(key = "grammar-filters") {
                Column(verticalArrangement = Arrangement.spacedBy(ReedLayout.gap)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        FlowRow(
                            modifier = Modifier.weight(1f),
                            horizontalArrangement = Arrangement.spacedBy(ReedLayout.gap),
                            verticalArrangement = Arrangement.spacedBy(ReedLayout.gap),
                        ) {
                            val chipColors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = colors.primaryContainer,
                                selectedLabelColor = colors.onPrimaryContainer,
                            )
                            FilterChip(
                                selected = selectedGroup == GrammarGroup.STANDARD,
                                onClick = { selectedGroupName = GrammarGroup.STANDARD.name },
                                label = { Text(stringResource(R.string.grammar_group_standard, standardCount)) },
                                colors = chipColors,
                            )
                            FilterChip(
                                selected = selectedGroup == GrammarGroup.PAST_EXAM,
                                onClick = { selectedGroupName = GrammarGroup.PAST_EXAM.name },
                                label = { Text(stringResource(R.string.grammar_group_past_exam, pastExamCount)) },
                                colors = chipColors,
                            )
                        }
                        if (onRefresh != null) {
                            TextButton(enabled = !syncing, onClick = onRefresh) {
                                Text(stringResource(if (syncing) R.string.grammar_updating else R.string.grammar_refresh))
                            }
                        }
                    }
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it.take(80) },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        label = { Text(stringResource(R.string.grammar_search_label)) },
                        colors = studyFieldColors(),
                        trailingIcon = if (searchQuery.isNotBlank()) {
                            {
                                TextButton(onClick = { searchQuery = "" }) {
                                    Text(stringResource(R.string.grammar_clear_search))
                                }
                            }
                        } else null,
                    )
                }
            }
            if (filteredTopics.isEmpty()) {
                item(key = "grammar-empty") {
                    StudyPanel {
                        Text(
                            text = stringResource(R.string.grammar_no_results),
                            color = colors.onSurfaceVariant,
                        )
                    }
                }
            } else {
                items(filteredTopics, key = { it.id }) { topic ->
                    GrammarTopicCard(topic = topic, onClick = { onOpenTopic(topic.id) })
                }
            }
        }
    }
}

@Composable
private fun GrammarTopicCard(topic: GrammarTopic, onClick: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    Surface(
        onClick = onClick,
        modifier = Modifier
            .fillMaxWidth()
            .semantics { role = Role.Button },
        shape = MaterialTheme.shapes.large,
        color = colors.surface,
        border = panelEdge(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 64.dp)
                .padding(horizontal = ReedLayout.cardPadding, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(
                    text = topic.title,
                    style = MaterialTheme.typography.titleMedium,
                    color = colors.onSurface,
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    topic.rule?.takeIf { it.isNotBlank() }?.let { rule ->
                        StudyTag(rule, StudyTone.Slate)
                    }
                    if (topic.noteBlocks.isNotEmpty()) {
                        StudyTag(stringResource(R.string.grammar_note_badge), StudyTone.Brand)
                    }
                    StudyTag(stringResource(R.string.grammar_item_count, topic.items.size), StudyTone.Neutral)
                }
            }
            NavigationChevron()
        }
    }
}

@Composable
internal fun GrammarDetailScreen(
    topicId: String,
    modifier: Modifier = Modifier,
    catalogOverride: GrammarCatalog? = null,
) {
    val catalog = rememberGrammarCatalog(catalogOverride)
    val colors = MaterialTheme.colorScheme
    var revealedIndices by rememberSaveable(topicId) { mutableStateOf(arrayListOf<Int>()) }
    var noteExpanded by rememberSaveable(topicId) { mutableStateOf(true) }
    val revealedSet = remember(revealedIndices) { revealedIndices.toSet() }

    BoxWithConstraints(modifier.fillMaxSize()) {
        val gutter = if (maxWidth >= 560.dp) ReedLayout.wideInset else ReedLayout.inset
        if (catalog == null) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = gutter, vertical = 20.dp),
            ) {
                StudyPanel { Text(stringResource(R.string.grammar_loading)) }
            }
            return@BoxWithConstraints
        }

        val topic = remember(catalog, topicId) { catalog.topics.firstOrNull { it.id == topicId } }
        if (topic == null) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = gutter, vertical = 20.dp),
            ) {
                StudyPanel(tone = StudyTone.Warning) {
                    Text(stringResource(R.string.grammar_not_found))
                }
            }
            return@BoxWithConstraints
        }

        val allRevealed = topic.items.isNotEmpty() && revealedSet.size >= topic.items.size

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = gutter, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(ReedLayout.groupGap),
        ) {
            item(key = "detail-header") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Title(topic.title)
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        topic.rule?.takeIf { it.isNotBlank() }?.let { rule ->
                            StudyTag(rule, StudyTone.Slate)
                        }
                        StudyTag(stringResource(R.string.grammar_item_count, topic.items.size), StudyTone.Neutral)
                    }
                }
            }

            if (topic.noteBlocks.isNotEmpty()) {
                item(key = "detail-note") {
                    StudyPanel(featured = true) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                text = stringResource(R.string.grammar_note_section),
                                modifier = Modifier.semantics { heading() },
                                style = MaterialTheme.typography.titleMedium,
                                color = colors.onSurface,
                            )
                            TextButton(onClick = { noteExpanded = !noteExpanded }) {
                                Text(
                                    stringResource(
                                        if (noteExpanded) R.string.grammar_hide_note else R.string.grammar_show_note,
                                    ),
                                )
                            }
                        }
                        AnimatedVisibility(
                            visible = noteExpanded,
                            enter = fadeIn(tween(ReedMotion.selection)) + expandVertically(tween(ReedMotion.selection)),
                            exit = fadeOut(tween(120)) + shrinkVertically(tween(140)),
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                topic.noteBlocks.forEach { block ->
                                    GrammarNoteBlockView(block)
                                }
                            }
                        }
                    }
                }
            }

            item(key = "detail-sentences-header") {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = stringResource(R.string.grammar_sentences_heading, topic.items.size),
                            modifier = Modifier
                                .weight(1f)
                                .semantics { heading() },
                            style = MaterialTheme.typography.titleLarge,
                        )
                        if (topic.items.isNotEmpty()) {
                            TextButton(
                                onClick = {
                                    revealedIndices = if (allRevealed) arrayListOf()
                                    else ArrayList(topic.items.indices.toList())
                                },
                            ) {
                                Text(
                                    stringResource(
                                        if (allRevealed) R.string.grammar_hide_all else R.string.grammar_show_all,
                                    ),
                                )
                            }
                        }
                    }
                    Text(
                        text = stringResource(R.string.grammar_sentences_hint),
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.onSurfaceVariant,
                    )
                }
            }

            itemsIndexed(topic.items, key = { index, _ -> "${topic.id}-$index" }) { index, item ->
                val isRevealed = index in revealedSet
                GrammarSentenceCard(
                    number = index + 1,
                    item = item,
                    revealed = isRevealed,
                    onToggle = {
                        revealedIndices = if (isRevealed) {
                            ArrayList(revealedIndices.filter { it != index })
                        } else {
                            ArrayList(revealedIndices + index)
                        }
                    },
                )
            }
        }
    }
}

@Composable
private fun GrammarNoteBlockView(block: GrammarNoteBlock) {
    val colors = MaterialTheme.colorScheme
    when (block.type) {
        "heading" -> {
            Text(
                text = block.text,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold,
                color = colors.onSurface,
            )
        }
        "example" -> {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(colors.surfaceContainerHigh, MaterialTheme.shapes.medium)
                    .padding(horizontal = 12.dp, vertical = 10.dp),
            ) {
                Text(
                    text = styledSegmentsText(parseBoldSegments(block.text), SpanStyle(fontWeight = FontWeight.SemiBold)),
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.onSurface,
                )
            }
        }
        "bullet" -> {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.Top,
            ) {
                Text(
                    text = "•",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.primary,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    text = styledSegmentsText(parseBoldSegments(block.text), SpanStyle(fontWeight = FontWeight.SemiBold)),
                    modifier = Modifier.weight(1f),
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.onSurface,
                )
            }
        }
        else -> {
            Text(
                text = styledSegmentsText(parseBoldSegments(block.text), SpanStyle(fontWeight = FontWeight.SemiBold)),
                style = MaterialTheme.typography.bodyMedium,
                color = colors.onSurface,
            )
        }
    }
}

@Composable
private fun GrammarSentenceCard(
    number: Int,
    item: GrammarItem,
    revealed: Boolean,
    onToggle: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val hiddenTone = StudyTone.Brand.colors()
    val answerTone = StudyTone.Success.colors()

    Surface(
        onClick = onToggle,
        modifier = Modifier
            .fillMaxWidth()
            .semantics { role = Role.Button },
        shape = MaterialTheme.shapes.large,
        color = colors.surface,
        border = panelEdge(),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(ReedLayout.cardPadding),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "#$number",
                    style = MaterialTheme.typography.labelLarge,
                    color = colors.onSurfaceVariant,
                )
                CompositionLocalProvider(LocalContentColor provides colors.onSurfaceVariant) {
                    PracticeSymbol(
                        icon = if (revealed) PracticeIcon.EyeOff else PracticeIcon.Eye,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }
            Text(
                text = styledSegmentsText(
                    splitPromptSegments(item.q),
                    SpanStyle(color = colors.primary, fontWeight = FontWeight.Medium),
                ),
                style = MaterialTheme.typography.bodyLarge,
                color = colors.onSurface,
            )
            if (!revealed) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(hiddenTone.fill, MaterialTheme.shapes.medium)
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    CompositionLocalProvider(LocalContentColor provides hiddenTone.ink) {
                        PracticeSymbol(PracticeIcon.Eye, modifier = Modifier.size(18.dp))
                    }
                    Text(
                        text = stringResource(R.string.grammar_tap_to_view_answer),
                        style = MaterialTheme.typography.labelLarge,
                        color = hiddenTone.ink,
                    )
                }
            } else {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(answerTone.fill, MaterialTheme.shapes.medium)
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = stringResource(R.string.grammar_answer_label),
                            style = MaterialTheme.typography.labelLarge,
                            color = answerTone.ink,
                        )
                        Text(
                            text = stringResource(R.string.grammar_tap_to_hide_answer),
                            style = MaterialTheme.typography.labelMedium,
                            color = answerTone.ink.copy(alpha = 0.8f),
                        )
                    }
                    Text(
                        text = item.a,
                        style = MaterialTheme.typography.bodyLarge,
                        color = colors.onSurface,
                    )
                }
            }
        }
    }
}

private fun styledSegmentsText(
    segments: List<StyledSegment>,
    emphasizedStyle: SpanStyle,
): AnnotatedString = buildAnnotatedString {
    segments.forEach { segment ->
        if (segment.emphasized) {
            withStyle(emphasizedStyle) { append(segment.text) }
        } else {
            append(segment.text)
        }
    }
}

@Composable
private fun rememberGrammarCatalog(catalogOverride: GrammarCatalog?): GrammarCatalog? {
    if (catalogOverride != null) return catalogOverride
    val context = LocalContext.current.applicationContext
    val loaded by produceState<GrammarCatalog?>(initialValue = null, context) {
        value = GrammarNotesStore.load(context)
    }
    return loaded
}
