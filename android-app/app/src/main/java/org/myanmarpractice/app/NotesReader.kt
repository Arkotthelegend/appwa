@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package org.myanmarpractice.app

import android.graphics.Bitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

private val exportMarker = Regex("""\[span_\d+]\((?:start|end)_span\)""")
internal fun cleanNoteText(text: String) = text.replace(exportMarker, "").trim()

@Composable
internal fun NoteDetailScreen(
    topicId: String, catalog: GrammarCatalog?, modifier: Modifier,
    grammar: Boolean = false, book: NoteBook = NoteBook.Grammar,
    customSubject: CustomNoteSubject? = null, query: String = "",
) {
    val topic = remember(catalog, topicId) { catalog?.topics?.find { it.id == topicId } }
    if (topic == null) {
        ScreenColumn(modifier) {
            Text(stringResource(if (catalog == null) R.string.grammar_loading else R.string.grammar_not_found))
        }
        return
    }
    key(topic.id, topic.hashCode()) { TopicReader(topic, book, customSubject, query, modifier, grammar) }
}

@Composable
private fun TopicReader(
    topic: GrammarTopic, book: NoteBook, customSubject: CustomNoteSubject?,
    query: String, modifier: Modifier, grammar: Boolean,
) {
    val colors = MaterialTheme.colorScheme
    val context = LocalContext.current
    val grade = SchoolGrade.entries.find { topic.group.startsWith(it.wire + "/") }
    val rawSectionKey = topic.group.substringAfterLast('/').takeIf { it.isNotBlank() }
    val section = NoteSection.entries.find { it.key == rawSectionKey }
    val customSection = customSubject?.sections?.find { it.key == rawSectionKey }
    val bookSubjectKey = if (book == NoteBook.Myanmar) "my" else book.subject?.key
    val builtinCustomSection = if (customSubject == null && bookSubjectKey != null) {
        LocalBuiltinNoteSections.current[bookSubjectKey]?.find { it.key == rawSectionKey }
    } else null
    val headingArt = if (customSubject != null) R.drawable.reed_3d_books else book.art
    val headingTone = customSubject?.tone() ?: book.tone
    val bookTitle = customSubject?.localizedTitle() ?: stringResource(book.title)
    val sectionTitle = customSection?.localizedLabel()
        ?: builtinCustomSection?.localizedLabel()
        ?: section?.let { stringResource(it.label) }
        ?: rawSectionKey?.let(::humanizeSectionKey)
    val contextLabel = if (grade != null && sectionTitle != null) {
        listOf(bookTitle, stringResource(grade.label), sectionTitle).joinToString(" · ")
    } else bookTitle
    val pictureFile = topic.pictures.firstOrNull()?.data
    val pictureBitmaps by produceState<List<Bitmap?>>(emptyList(), pictureFile) {
        value = if (pictureFile == null) emptyList() else NotesCache(context).pictureBitmaps(pictureFile)
    }
    var zoomedPicture by remember(topic.id) { mutableStateOf<Pair<Bitmap, String>?>(null) }
    val placedPictureIndices = remember(topic.noteBlocks, topic.pictures.size) {
        topic.noteBlocks.mapNotNull { parseInlineImageIndex(it.text, topic.pictures.size) }.toSet()
    }
    val topPictureIndices = remember(topic.pictures.size, placedPictureIndices) {
        topic.pictures.indices.filter { it !in placedPictureIndices }
    }
    val locked = grammar && topic.items.isEmpty() && topic.exerciseCount > 0
    val hasReading = topic.noteBlocks.isNotEmpty()
    val hasTabs = hasReading && topic.items.isNotEmpty()
    var showCards by rememberSaveable { mutableStateOf(!hasReading) }
    val cards = topic.items.isNotEmpty() && (showCards || !hasReading)
    val match = remember(topic, query) {
        if (query.isEmpty() || topic.title.contains(query, true)) -1
        else topic.items.indexOfFirst { it.q.contains(query, true) }
    }
    var page by rememberSaveable { mutableIntStateOf(match.coerceAtLeast(0) / GRAMMAR_ITEMS_PAGE_SIZE) }
    val slice = remember(topic, page) { paginateList(topic.items, page, GRAMMAR_ITEMS_PAGE_SIZE) }
    var revealed by rememberSaveable { mutableStateOf<List<Int>>(emptyList()) }
    val visible = remember(revealed) { revealed.toSet() }
    val range = slice.startIndex until slice.endIndexExclusive
    val allShown = range.all { it in visible }
    val dialogue = section == NoteSection.Dialogues
    val firstSpeaker = topic.noteBlocks.firstOrNull { ':' in it.text }?.text?.substringBefore(':')?.trim()
    val line = remember(topic, query) {
        if (dialogue && query.isNotEmpty() && !topic.title.contains(query, true))
            topic.noteBlocks.indexOfFirst { it.text.contains(query, true) } else -1
    }
    val readingState = rememberLazyListState(if (line > 0) line + 1 else 0)
    val cardState = rememberLazyListState(if (match > 0 && match % GRAMMAR_ITEMS_PAGE_SIZE != 0)
        1 + match % GRAMMAR_ITEMS_PAGE_SIZE else 0)
    BoxWithConstraints(modifier.fillMaxSize()) {
        val gutter = if (maxWidth >= 560.dp) ReedLayout.wideInset else ReedLayout.inset
        Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
            LazyColumn(
                state = if (cards) cardState else readingState,
                modifier = Modifier.weight(1f).widthIn(max = 760.dp).fillMaxWidth(),
                contentPadding = PaddingValues(horizontal = gutter, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item(key = "heading") {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        BookHeading(headingArt, headingTone, topic.title, contextLabel)
                        topPictureIndices.forEach { picIndex ->
                            val pic = topic.pictures[picIndex]
                            NotePictureCard(
                                bitmap = pictureBitmaps.getOrNull(picIndex),
                                caption = pic.caption,
                                onOpen = { bmp -> zoomedPicture = bmp to cleanNoteText(pic.caption) },
                            )
                        }
                        topic.rule?.takeIf { it.isNotBlank() }?.let { StudyTag(it, StudyTone.Slate) }
                        if (hasTabs) {
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                FilterChip(!cards, { showCards = false }, { Text(stringResource(R.string.grammar_tab_note)) })
                                FilterChip(cards, { showCards = true }, {
                                    Text(stringResource(R.string.grammar_tab_self_check, topic.items.size))
                                })
                            }
                        }
                        if (locked) {
                            StudyPanel(tone = StudyTone.Gold) {
                                Text(stringResource(R.string.grammar_locked), style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                        if (cards) {
                            FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                                itemVerticalAlignment = Alignment.CenterVertically) {
                                Text(stringResource(R.string.grammar_page_range, slice.startIndex + 1,
                                    slice.endIndexExclusive, topic.items.size), style = MaterialTheme.typography.labelLarge,
                                    color = colors.onSurfaceVariant)
                                TextButton(onClick = {
                                    revealed = ArrayList(if (allShown) visible - range.toSet() else visible + range)
                                }) {
                                    Text(stringResource(if (allShown) R.string.grammar_hide_page else R.string.grammar_show_page))
                                }
                            }
                            StudyProgressBar(visible.size.toFloat() / topic.items.size)
                            Text(pluralStringResource(R.plurals.notes_revealed, topic.items.size, visible.size, topic.items.size),
                                style = MaterialTheme.typography.labelMedium, color = colors.onSurfaceVariant)
                        }
                    }
                }
                if (cards) {
                    itemsIndexed(slice.items, key = { offset, _ -> "card-" + (slice.startIndex + offset) }) { offset, item ->
                        val index = slice.startIndex + offset
                        RecallCard(index + 1, item, section, headingTone, index in visible) {
                            revealed = ArrayList(if (index in visible) visible - index else visible + index)
                        }
                    }
                } else {
                    itemsIndexed(topic.noteBlocks, key = { index, _ -> "line-" + index }) { _, block ->
                        val inlinePicIdx = parseInlineImageIndex(block.text, topic.pictures.size)
                        if (inlinePicIdx != null) {
                            val pic = topic.pictures[inlinePicIdx]
                            NotePictureCard(
                                bitmap = pictureBitmaps.getOrNull(inlinePicIdx),
                                caption = pic.caption,
                                onOpen = { bmp -> zoomedPicture = bmp to cleanNoteText(pic.caption) },
                            )
                        } else if (dialogue && ':' in block.text) {
                            DialogueTurn(block.text, firstSpeaker)
                        } else if (dialogue) {
                            val cleaned = cleanNoteText(block.text)
                            if (hasFormula(cleaned)) {
                                QuestionText(
                                    cleaned,
                                    style = MaterialTheme.typography.titleLarge.copy(
                                        fontWeight = FontWeight.Bold,
                                        color = colors.onSurface,
                                    ),
                                )
                            } else {
                                Text(cleaned, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                            }
                        } else {
                            GrammarNoteBlockView(block)
                        }
                    }
                    if (hasTabs) {
                        item {
                            StudyPrimaryButton(text = stringResource(R.string.grammar_start_self_check, topic.items.size),
                                enabled = true, icon = PracticeIcon.Play, onClick = { showCards = true })
                        }
                    }
                }
            }
            if (cards && slice.totalPages > 1) {
                GrammarPaginationBar(slice.page, slice.totalPages, gutter) {
                    page = it
                    cardState.requestScrollToItem(0)
                }
            }
        }
    }
    zoomedPicture?.let { (bmp, caption) ->
        val label = caption.ifBlank { topic.title }
        StudyImagePreview(bmp, title = label, description = label, onDismiss = { zoomedPicture = null })
    }
}

@Composable
private fun DialogueTurn(text: String, firstSpeaker: String?) {
    val speaker = text.substringBefore(':').trim()
    val message = cleanNoteText(text.substringAfter(':'))
    val first = speaker == firstSpeaker
    val colors = MaterialTheme.colorScheme
    val tone = if (first) StudyTone.Information.colors() else StudyTone.Slate.colors()
    Column(Modifier.fillMaxWidth().padding(start = if (first) 0.dp else 22.dp, end = if (first) 22.dp else 0.dp),
        horizontalAlignment = if (first) Alignment.Start else Alignment.End) {
        Column(Modifier.background(tone.fill, MaterialTheme.shapes.large).padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(speaker, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = tone.ink)
            if (hasFormula(message)) {
                QuestionText(message, style = MaterialTheme.typography.bodyLarge.copy(color = colors.onSurface))
            } else {
                Text(message, style = MaterialTheme.typography.bodyLarge, color = colors.onSurface)
            }
        }
    }
}

@Composable
private fun RecallCard(number: Int, item: GrammarItem, section: NoteSection?, toneChoice: StudyTone,
    revealed: Boolean, toggle: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val action = stringResource(if (revealed) R.string.grammar_tap_to_hide_answer else R.string.grammar_tap_to_view_answer)
    val answerLabel = stringResource(when (section) {
        NoteSection.Formulas -> R.string.notes_formula
        NoteSection.Definitions -> R.string.notes_definition
        NoteSection.Poetry, NoteSection.Prose, NoteSection.Play -> R.string.notes_meaning
        NoteSection.Figures -> R.string.notes_explanation
        else -> R.string.grammar_answer_label
    })
    val status = stringResource(if (revealed) R.string.notes_visible else R.string.notes_hidden)
    val tone = toneChoice.colors()
    Surface(onClick = toggle, modifier = Modifier.fillMaxWidth().semantics {
        role = Role.Button
        stateDescription = status
    }, shape = MaterialTheme.shapes.large, color = colors.surface, border = panelEdge()) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.Top) {
                Text(number.toString(), Modifier.background(tone.fill, MaterialTheme.shapes.small)
                    .padding(horizontal = 8.dp, vertical = 3.dp), style = MaterialTheme.typography.labelLarge,
                    color = tone.ink, fontWeight = FontWeight.Bold)
                val prompt = cleanNoteText(item.q)
                if (hasFormula(prompt)) {
                    QuestionText(prompt, Modifier.weight(1f), MaterialTheme.typography.bodyLarge.copy(color = colors.onSurface))
                } else {
                    Text(styledSegmentsText(splitPromptSegments(prompt), SpanStyle(color = colors.primary, fontWeight = FontWeight.Bold)),
                        Modifier.weight(1f), style = MaterialTheme.typography.titleMedium, color = colors.onSurface)
                }
            }
            if (revealed) {
                HorizontalDivider(color = colors.outlineVariant)
                Text(answerLabel, style = MaterialTheme.typography.labelLarge, color = colors.primary)
                QuestionText(cleanNoteText(item.a), style = MaterialTheme.typography.bodyLarge.copy(color = colors.onSurface))
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CompositionLocalProvider(LocalContentColor provides colors.primary) {
                    PracticeSymbol(if (revealed) PracticeIcon.EyeOff else PracticeIcon.Eye, modifier = Modifier.size(18.dp))
                }
                Text(action, style = MaterialTheme.typography.labelLarge, color = colors.primary)
            }
        }
    }
}
