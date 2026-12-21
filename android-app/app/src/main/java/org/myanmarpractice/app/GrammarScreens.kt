@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Image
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
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import java.util.Locale

@Composable
internal fun NotesMenu(
    openGrammar: () -> Unit,
    openMyanmar: () -> Unit,
    openSubject: (NoteSubject) -> Unit = {},
) {
    val colors = MaterialTheme.colorScheme
    Title(stringResource(R.string.notes_title))
    Text(
        text = stringResource(R.string.notes_subtitle),
        style = MaterialTheme.typography.bodyMedium,
        color = colors.onSurfaceVariant,
    )
    NoteSubjectCard(R.string.notes_grammar_title, R.string.notes_grammar_subtitle,
        R.drawable.reed_3d_note_grammar, openGrammar)
    NoteSubjectCard(R.string.mm_notes_title, R.string.mm_notes_subtitle,
        R.drawable.reed_3d_note_myanmar, openMyanmar)
    NoteSubjectCard(NoteSubject.English.label, NoteSubject.English.subtitle,
        R.drawable.reed_3d_note_english) { openSubject(NoteSubject.English) }
    NoteSubjectCard(NoteSubject.Physics.label, NoteSubject.Physics.subtitle,
        R.drawable.reed_3d_note_physics) { openSubject(NoteSubject.Physics) }
    NoteSubjectCard(NoteSubject.Chemistry.label, NoteSubject.Chemistry.subtitle,
        R.drawable.reed_3d_note_chemistry) { openSubject(NoteSubject.Chemistry) }
    NoteSubjectCard(NoteSubject.Economics.label, NoteSubject.Economics.subtitle,
        R.drawable.reed_3d_note_economics) { openSubject(NoteSubject.Economics) }
}

@Composable
private fun NoteSubjectCard(title: Int, subtitle: Int, artwork: Int, open: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    Surface(
        onClick = open,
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
                painter = painterResource(artwork),
                contentDescription = null,
                modifier = Modifier.size(48.dp),
            )
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = stringResource(title),
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.onSurface,
                    )
                    StudyTag(stringResource(R.string.notes_offline_free_tag), StudyTone.Brand)
                }
                Text(
                    text = stringResource(subtitle),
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
        val pageSlice = remember(filteredTopics, currentPage) {
            paginateList(filteredTopics, currentPage, GRAMMAR_TOPICS_PAGE_SIZE)
        }

        LaunchedEffect(pageSlice.page, selectedGroupName, searchQuery) {
            listState.scrollToItem(0)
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
                    StudyBanner(primary = true, illustration = R.drawable.reed_study_notebook) {
                        Title(stringResource(R.string.grammar_topics_title))
                        Text(stringResource(R.string.grammar_topics_subtitle), color = StudyBannerTint)
                    }
                }
                item(key = "grammar-filters") {
                    Column(
                        modifier = Modifier.padding(top = 4.dp),
                        verticalArrangement = Arrangement.spacedBy(ReedLayout.gap),
                    ) {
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
                                    onClick = {
                                        selectedGroupName = GrammarGroup.STANDARD.name
                                        currentPage = 0
                                    },
                                    label = { Text(stringResource(R.string.grammar_group_standard, standardCount)) },
                                    colors = chipColors,
                                )
                                FilterChip(
                                    selected = selectedGroup == GrammarGroup.PAST_EXAM,
                                    onClick = {
                                        selectedGroupName = GrammarGroup.PAST_EXAM.name
                                        currentPage = 0
                                    },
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
                            onValueChange = {
                                searchQuery = it.take(80)
                                currentPage = 0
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
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 4.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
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
                    onPageSelect = { currentPage = it },
                )
            }
        }
    }
}

@Composable
internal fun NoteTopicCard(number: Int, topic: GrammarTopic, countLabel: Int = R.string.grammar_item_count, onClick: () -> Unit) {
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
                    .size(34.dp)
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
                        StudyTag(stringResource(countLabel, topic.items.size), StudyTone.Neutral)
                    } else if (topic.exerciseCount > 0) {
                        StudyTag("Premium", StudyTone.Gold)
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
internal fun NoteDetailScreen(
    topicId: String,
    catalog: GrammarCatalog?,
    modifier: Modifier,
    countLabel: Int = R.string.grammar_item_count,
    grammar: Boolean = false,
) {
    val colors = MaterialTheme.colorScheme
    var revealedIndices by rememberSaveable(topicId) { mutableStateOf(arrayListOf<Int>()) }
    var activeTab by rememberSaveable(topicId) { mutableIntStateOf(0) }
    var sentencePage by rememberSaveable(topicId) { mutableIntStateOf(0) }
    val revealedSet = remember(revealedIndices) { revealedIndices.toSet() }
    val noteListState = rememberLazyListState()
    val sentenceListState = rememberLazyListState()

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

        val hasNote = topic.noteBlocks.isNotEmpty()
        val hasItems = topic.items.isNotEmpty()
        val effectiveTab = when {
            hasNote && hasItems -> activeTab.coerceIn(0, 1)
            hasNote -> 0
            else -> 1
        }
        val pageSlice = remember(topic.items, sentencePage) {
            paginateList(topic.items, sentencePage, GRAMMAR_ITEMS_PAGE_SIZE)
        }
        val pageRange = pageSlice.startIndex until pageSlice.endIndexExclusive
        val allPageRevealed = !pageRange.isEmpty() && pageRange.all { it in revealedSet }

        LaunchedEffect(pageSlice.page, effectiveTab) {
            if (effectiveTab == 1) sentenceListState.scrollToItem(0)
        }

        Column(Modifier.fillMaxSize()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = gutter, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = topic.title,
                    style = MaterialTheme.typography.headlineSmall,
                    color = colors.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    topic.rule?.takeIf { it.isNotBlank() }?.let { rule ->
                        StudyTag(rule, StudyTone.Slate)
                    }
                    if (hasItems) {
                        StudyTag(stringResource(countLabel, topic.items.size), StudyTone.Neutral)
                    }
                }
            }

            if (hasNote && hasItems) {
                PrimaryTabRow(
                    selectedTabIndex = effectiveTab,
                    containerColor = colors.background,
                ) {
                    Tab(
                        selected = effectiveTab == 0,
                        onClick = { activeTab = 0 },
                        text = { Text(stringResource(R.string.grammar_tab_note)) },
                    )
                    Tab(
                        selected = effectiveTab == 1,
                        onClick = { activeTab = 1 },
                        text = { Text(stringResource(R.string.grammar_tab_self_check, topic.items.size)) },
                    )
                }
            } else {
                HorizontalDivider(color = colors.outlineVariant)
            }

            if (grammar && !hasItems && topic.exerciseCount > 0) {
                Text(stringResource(R.string.grammar_locked), modifier = Modifier.padding(gutter),
                    color = colors.primary, style = MaterialTheme.typography.bodyMedium)
                if (!hasNote) return@Column
            }

            if (effectiveTab == 0 && hasNote) {
                LazyColumn(
                    state = noteListState,
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth(),
                    contentPadding = PaddingValues(horizontal = gutter, vertical = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    item(key = "note-card") {
                        StudyPanel(featured = true) {
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                topic.noteBlocks.forEach { block ->
                                    GrammarNoteBlockView(block)
                                }
                            }
                        }
                    }
                    if (topic.items.isNotEmpty()) {
                        item(key = "note-cta") {
                            StudyPrimaryButton(
                                text = stringResource(R.string.grammar_start_self_check, topic.items.size),
                                enabled = true,
                                icon = PracticeIcon.Play,
                                onClick = { activeTab = 1 },
                            )
                        }
                    }
                }
            } else {
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = gutter, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        StudyProgressBar(
                            fraction = (pageSlice.page + 1f) / pageSlice.totalPages.coerceAtLeast(1),
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                text = stringResource(
                                    R.string.grammar_page_range,
                                    if (topic.items.isEmpty()) 0 else pageSlice.startIndex + 1,
                                    pageSlice.endIndexExclusive,
                                    topic.items.size,
                                ) + " · " + stringResource(
                                    R.string.grammar_page_indicator,
                                    pageSlice.page + 1,
                                    pageSlice.totalPages,
                                ),
                                style = MaterialTheme.typography.labelLarge,
                                color = colors.onSurfaceVariant,
                            )
                            if (!pageRange.isEmpty()) {
                                TextButton(
                                    onClick = {
                                        val pageSet = pageRange.toSet()
                                        revealedIndices = if (allPageRevealed) {
                                            ArrayList(revealedIndices.filterNot { it in pageSet })
                                        } else {
                                            ArrayList((revealedSet + pageSet).sorted())
                                        }
                                    },
                                ) {
                                    Text(
                                        stringResource(
                                            if (allPageRevealed) R.string.grammar_hide_page else R.string.grammar_show_page,
                                        ),
                                    )
                                }
                            }
                        }
                        Text(
                            text = stringResource(R.string.grammar_sentences_hint),
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.onSurfaceVariant,
                        )
                    }

                    LazyColumn(
                        state = sentenceListState,
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth(),
                        contentPadding = PaddingValues(horizontal = gutter, vertical = 6.dp),
                        verticalArrangement = Arrangement.spacedBy(ReedLayout.groupGap),
                    ) {
                        itemsIndexed(pageSlice.items, key = { offset, _ ->
                            "${topic.id}-${pageSlice.startIndex + offset}"
                        }) { offset, item ->
                            val globalIndex = pageSlice.startIndex + offset
                            val isRevealed = globalIndex in revealedSet
                            GrammarSentenceCard(
                                number = globalIndex + 1,
                                item = item,
                                revealed = isRevealed,
                                onToggle = {
                                    revealedIndices = if (isRevealed) {
                                        ArrayList(revealedIndices.filter { it != globalIndex })
                                    } else {
                                        ArrayList(revealedIndices + globalIndex)
                                    }
                                },
                            )
                        }
                    }

                    if (pageSlice.totalPages > 1) {
                        GrammarPaginationBar(
                            currentPage = pageSlice.page,
                            totalPages = pageSlice.totalPages,
                            gutter = gutter,
                            onPageSelect = { sentencePage = it },
                        )
                    }
                }
            }
        }
    }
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
                Text(
                    text = styledSegmentsText(parseBoldSegments(block.text), SpanStyle(fontWeight = FontWeight.SemiBold)),
                    modifier = Modifier
                        .weight(1f)
                        .padding(horizontal = 12.dp, vertical = 10.dp),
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
                Box(
                    modifier = Modifier
                        .background(colors.surfaceContainerHigh, MaterialTheme.shapes.small)
                        .padding(horizontal = 8.dp, vertical = 3.dp),
                ) {
                    Text(
                        text = "#$number",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.onSurfaceVariant,
                    )
                }
                CompositionLocalProvider(LocalContentColor provides colors.onSurfaceVariant) {
                    PracticeSymbol(
                        icon = if (revealed) PracticeIcon.EyeOff else PracticeIcon.Eye,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }
            if (hasFormula(item.q)) {
                QuestionText(
                    text = item.q,
                    style = MaterialTheme.typography.bodyLarge.copy(color = colors.onSurface),
                )
            } else {
                Text(
                    text = styledSegmentsText(
                        splitPromptSegments(item.q),
                        SpanStyle(color = colors.primary, fontWeight = FontWeight.Medium),
                    ),
                    style = MaterialTheme.typography.bodyLarge,
                    color = colors.onSurface,
                )
            }
            AnimatedContent(
                targetState = revealed,
                transitionSpec = { fadeIn(tween(ReedMotion.selection)) togetherWith fadeOut(tween(110)) },
                label = "Grammar answer reveal",
            ) { isShown ->
                if (!isShown) {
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
                                fontWeight = FontWeight.SemiBold,
                                color = answerTone.ink,
                            )
                            Text(
                                text = stringResource(R.string.grammar_tap_to_hide_answer),
                                style = MaterialTheme.typography.labelMedium,
                                color = answerTone.ink.copy(alpha = 0.8f),
                            )
                        }
                        if (hasFormula(item.a)) {
                            QuestionText(
                                text = item.a,
                                style = MaterialTheme.typography.bodyLarge.copy(color = colors.onSurface),
                            )
                        } else {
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
