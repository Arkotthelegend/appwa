@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import java.util.Locale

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
    var currentPage by rememberSaveable { mutableIntStateOf(0) }
    val selectedGroup = remember(selectedGroupName) {
        GrammarGroup.entries.firstOrNull { it.name == selectedGroupName } ?: GrammarGroup.STANDARD
    }
    val colors = MaterialTheme.colorScheme
    val listState = rememberLazyListState()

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
                    Text(stringResource(R.string.grammar_loading), color = studyBannerTint())
                }
            }
            return@BoxWithConstraints
        }

        val standardCount = remember(catalog) { catalog.topics.count { it.group == GrammarGroup.STANDARD.wire } }
        val pastExamCount = remember(catalog) { catalog.topics.count { it.group == GrammarGroup.PAST_EXAM.wire } }
        val filteredTopics = remember(catalog, selectedGroup, searchQuery) {
            filterGrammarTopics(catalog.topics, selectedGroup, searchQuery)
        }
        val pageSlice = remember(filteredTopics, currentPage) {
            paginateList(filteredTopics, currentPage, GRAMMAR_TOPICS_PAGE_SIZE)
        }

        Column(Modifier.fillMaxSize()) {
            LazyColumn(
                state = listState,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentPadding = PaddingValues(horizontal = gutter, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(ReedLayout.gap),
            ) {
                item(key = "grammar-banner") {
                    BookHeading(NoteBook.Grammar, stringResource(R.string.grammar_topics_title))
                }
                item(key = "grammar-filters") {
                    Column(
                        modifier = Modifier.padding(top = 4.dp),
                        verticalArrangement = Arrangement.spacedBy(ReedLayout.gap),
                    ) {
                        FlowRow(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            itemVerticalAlignment = Alignment.CenterVertically,
                        ) {
                            val chipColors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = colors.primaryContainer,
                                selectedLabelColor = colors.onPrimaryContainer,
                            )
                            FilterChip(
                                selected = selectedGroup == GrammarGroup.STANDARD,
                                onClick = {
                                    selectedGroupName = GrammarGroup.STANDARD.name
                                    currentPage = 0
                                    listState.requestScrollToItem(0)
                                },
                                label = { Text(stringResource(R.string.grammar_group_standard, standardCount)) },
                                colors = chipColors,
                            )
                            FilterChip(
                                selected = selectedGroup == GrammarGroup.PAST_EXAM,
                                onClick = {
                                    selectedGroupName = GrammarGroup.PAST_EXAM.name
                                    currentPage = 0
                                    listState.requestScrollToItem(0)
                                },
                                label = { Text(stringResource(R.string.grammar_group_past_exam, pastExamCount)) },
                                colors = chipColors,
                            )
                            if (onRefresh != null) {
                                TextButton(enabled = !syncing, onClick = onRefresh) {
                                    Text(stringResource(if (syncing) R.string.grammar_updating else R.string.grammar_refresh))
                                }
                            }
                        }
                        OutlinedTextField(
                            value = searchQuery,
                            onValueChange = {
                                searchQuery = it.take(80)
                                currentPage = 0
                                listState.requestScrollToItem(0)
                            },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            label = { Text(stringResource(R.string.grammar_search_label)) },
                            colors = studyFieldColors(),
                            trailingIcon = if (searchQuery.isNotBlank()) {
                                {
                                    TextButton(onClick = {
                                        searchQuery = ""
                                        currentPage = 0
                                        listState.requestScrollToItem(0)
                                    }) {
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
                    item(key = "grammar-range") {
                        FlowRow(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 4.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            itemVerticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = stringResource(
                                    R.string.grammar_page_range,
                                    pageSlice.startIndex + 1,
                                    pageSlice.endIndexExclusive,
                                    filteredTopics.size,
                                ),
                                style = MaterialTheme.typography.labelLarge,
                                color = colors.onSurfaceVariant,
                            )
                            Text(
                                text = stringResource(
                                    R.string.grammar_page_indicator,
                                    pageSlice.page + 1,
                                    pageSlice.totalPages,
                                ),
                                style = MaterialTheme.typography.labelMedium,
                                color = colors.onSurfaceVariant,
                            )
                        }
                    }
                    itemsIndexed(pageSlice.items, key = { _, topic -> topic.id }) { offset, topic ->
                        NoteTopicCard(
                            number = pageSlice.startIndex + offset + 1,
                            topic = topic,
                            onClick = { onOpenTopic(topic.id) },
                        )
                    }
                }
            }
            if (pageSlice.totalPages > 1) {
                GrammarPaginationBar(
                    currentPage = pageSlice.page,
                    totalPages = pageSlice.totalPages,
                    gutter = gutter,
                    onPageSelect = {
                        currentPage = it
                        listState.requestScrollToItem(0)
                    },
                )
            }
        }
    }
}

@Composable
internal fun NoteTopicCard(number: Int, topic: GrammarTopic, onClick: () -> Unit) {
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
                .heightIn(min = 68.dp)
                .padding(horizontal = ReedLayout.cardPadding, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .widthIn(min = 34.dp).heightIn(min = 34.dp).padding(2.dp)
                    .background(colors.surfaceContainerHigh, MaterialTheme.shapes.small),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = String.format(Locale.ROOT, "%02d", number),
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.SemiBold,
                    color = colors.onSurfaceVariant,
                )
            }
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
                    if (topic.items.isNotEmpty()) {
                        StudyTag(pluralStringResource(R.plurals.grammar_item_count, topic.items.size, topic.items.size), StudyTone.Neutral)
                    } else if (topic.exerciseCount > 0) {
                        StudyTag(stringResource(R.string.notes_premium_exercises), StudyTone.Gold)
                    }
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
    NoteDetailScreen(topicId, rememberGrammarCatalog(catalogOverride), modifier, grammar = true)
}

@Composable
internal fun GrammarPaginationBar(
    currentPage: Int,
    totalPages: Int,
    gutter: Dp,
    onPageSelect: (Int) -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val pages = remember(currentPage, totalPages) { visiblePageNumbers(currentPage, totalPages) }
    val selectedPage = remember { BringIntoViewRequester() }
    val scroll = rememberScrollState()
    LaunchedEffect(currentPage, scroll.maxValue) {
        selectedPage.bringIntoView()
    }
    Surface(
        modifier = Modifier.fillMaxWidth(),
        color = colors.surface,
    ) {
        Column(Modifier.fillMaxWidth()) {
            HorizontalDivider(color = colors.outlineVariant)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = gutter, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                TextButton(
                    enabled = currentPage > 0,
                    onClick = { onPageSelect((currentPage - 1).coerceAtLeast(0)) },
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                ) {
                    Text(stringResource(R.string.grammar_prev_page), maxLines = 1)
                }
                // Measure both labels first. Only the page strip can scroll.
                Row(
                    modifier = Modifier.weight(1f, fill = false).horizontalScroll(scroll),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    pages.forEach { target ->
                        if (target == null) {
                            Text(
                                text = "…",
                                modifier = Modifier.padding(horizontal = 2.dp),
                                style = MaterialTheme.typography.labelLarge,
                                color = colors.onSurfaceVariant,
                            )
                        } else {
                            val selected = target == currentPage
                            Surface(
                                onClick = { if (!selected) onPageSelect(target) },
                                modifier = Modifier
                                    .then(if (selected) Modifier.bringIntoViewRequester(selectedPage) else Modifier)
                                    .widthIn(min = 44.dp)
                                    .heightIn(min = 48.dp),
                                shape = MaterialTheme.shapes.small,
                                color = if (selected) colors.primary else colors.surfaceContainerHigh,
                                contentColor = if (selected) colors.onPrimary else colors.onSurface,
                            ) {
                                Box(
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Text(
                                        text = "${target + 1}",
                                        style = MaterialTheme.typography.labelLarge,
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                        textAlign = TextAlign.Center,
                                    )
                                }
                            }
                        }
                    }
                }
                TextButton(
                    enabled = currentPage < totalPages - 1,
                    onClick = { onPageSelect((currentPage + 1).coerceAtMost(totalPages - 1)) },
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                ) {
                    Text(stringResource(R.string.grammar_next_page), maxLines = 1)
                }
            }
        }
    }
}

@Composable
internal fun GrammarNoteBlockView(block: GrammarNoteBlock) {
    val colors = MaterialTheme.colorScheme
    val cleaned = cleanNoteText(block.text)
    when (block.type) {
        "heading" -> {
            if (hasFormula(cleaned)) {
                QuestionText(
                    text = cleaned,
                    modifier = Modifier.padding(top = 6.dp),
                    style = MaterialTheme.typography.titleLarge.copy(
                        fontWeight = FontWeight.SemiBold,
                        color = colors.primary,
                    ),
                )
            } else {
                Text(
                    text = cleaned,
                    modifier = Modifier.padding(top = 6.dp),
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.SemiBold,
                    color = colors.primary,
                )
            }
        }
        "example" -> {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(IntrinsicSize.Min)
                    .clip(MaterialTheme.shapes.medium)
                    .background(colors.surfaceContainerHigh),
            ) {
                Box(
                    modifier = Modifier
                        .width(3.dp)
                        .fillMaxHeight()
                        .background(colors.primary),
                )
                if (hasFormula(cleaned)) {
                    QuestionText(
                        text = cleaned,
                        modifier = Modifier
                            .weight(1f)
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        style = MaterialTheme.typography.bodyMedium.copy(color = colors.onSurface),
                    )
                } else {
                    Text(
                        text = styledSegmentsText(parseBoldSegments(cleaned), SpanStyle(fontWeight = FontWeight.SemiBold)),
                        modifier = Modifier
                            .weight(1f)
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.onSurface,
                    )
                }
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
                if (hasFormula(cleaned)) {
                    QuestionText(
                        text = cleaned,
                        modifier = Modifier.weight(1f),
                        style = MaterialTheme.typography.bodyMedium.copy(color = colors.onSurface),
                    )
                } else {
                    Text(
                        text = styledSegmentsText(parseBoldSegments(cleaned), SpanStyle(fontWeight = FontWeight.SemiBold)),
                        modifier = Modifier.weight(1f),
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.onSurface,
                    )
                }
            }
        }
        else -> {
            if (hasFormula(cleaned)) {
                QuestionText(
                    text = cleaned,
                    style = MaterialTheme.typography.bodyMedium.copy(color = colors.onSurface),
                )
            } else {
                Text(
                    text = styledSegmentsText(parseBoldSegments(cleaned), SpanStyle(fontWeight = FontWeight.SemiBold)),
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.onSurface,
                )
            }
        }
    }
}

internal fun styledSegmentsText(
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
