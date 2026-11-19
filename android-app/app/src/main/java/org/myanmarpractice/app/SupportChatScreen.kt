package org.myanmarpractice.app

import androidx.annotation.StringRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.border
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

@Composable
internal fun SupportChatEntry(enabled: Boolean, openChat: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val entryModifier = if (!dark) {
        Modifier.fillMaxWidth().frostedSurface(MaterialTheme.shapes.large, prominent = true).semantics { role = Role.Button }
    } else {
        Modifier.fillMaxWidth().semantics { role = Role.Button }
    }
    Surface(
        onClick = openChat, enabled = enabled, modifier = entryModifier,
        shape = MaterialTheme.shapes.large,
        color = if (dark) colors.primaryContainer else Color.Transparent,
        contentColor = colors.onPrimaryContainer,
        border = if (dark) BorderStroke(1.dp, colors.primary.copy(alpha = .25f)) else null,
    ) {
        Row(
            Modifier.padding(14.dp).heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            ChatMark()
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.support_chat_title), style = MaterialTheme.typography.titleMedium)
                Text(stringResource(R.string.support_chat_entry_summary), style = MaterialTheme.typography.bodySmall)
            }
            NavigationChevron()
        }
    }
}

@Composable
internal fun SupportChatScreen(
    state: PracticeState,
    vm: PracticeViewModel,
    back: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val chat = state.supportChat
    val language = if (usesMyanmarLayout()) "my" else "en"
    val maxInput = chat.usage?.maxInput ?: 500
    val pending = chat.pending
    val canSend = !state.busy && !state.offline && pending == null && chat.usage != null
    var draft by rememberSaveable { mutableStateOf("") }
    var showHistory by rememberSaveable { mutableStateOf(false) }
    var confirmClear by rememberSaveable { mutableStateOf(false) }
    var everydayChat by rememberSaveable { mutableStateOf(false) }
    val everydayAvailable = chat.usage?.conversationEnabled == true
    val keyboard = LocalSoftwareKeyboardController.current
    val focus = LocalFocusManager.current
    val timeline = rememberLazyListState()
    val turns = chat.turns.filterNot { it.requestId == pending?.requestId }
    val isEmpty = turns.isEmpty() && pending == null
    val showStatus = state.offline || (pending == null && (state.error != null || chat.usage == null || state.busy))
    val tail = turns.size + (if (isEmpty) 1 else 0) + (if (showStatus) 1 else 0) + (if (pending != null) 1 else 0) - 1
    LaunchedEffect(chat.conversationId, turns.lastOrNull()?.id, pending?.requestId) {
        if (!isEmpty) {
            timeline.scrollToItem(tail)
        } else {
            timeline.scrollToItem(0)
        }
    }

    fun newChat() {
        draft = ""
        everydayChat = false
        vm.newSupportConversation()
    }

    fun sendDraft() {
        val message = draft.trim()
        if (!canSend || message.isEmpty() || message.length > maxInput) return
        vm.sendSupportChat(message, language, everydayChat = everydayChat && everydayAvailable)
        draft = ""
        focus.clearFocus()
        keyboard?.hide()
    }

    BoxWithConstraints(modifier.fillMaxSize()) {
        val compact = maxHeight < 240.dp && WindowInsets.ime.getBottom(LocalDensity.current) > 0
        Column(Modifier.fillMaxSize()) {
            if (!compact) ChatToolbar(
                enabled = !state.busy, canStartNew = !isEmpty, back = back,
                history = { showHistory = true }, newChat = ::newChat,
            )
            LazyColumn(
                modifier = Modifier.fillMaxWidth().weight(1f), state = timeline,
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                if (isEmpty && showStatus) item(key = "status") { ChatStatus(state, language, vm) }
                if (isEmpty) {
                    item(key = "intro") {
                        ChatWelcome(chat.suggestions.take(2), canSend, chat.usage?.enabled == false, vm::support, !state.busy) { question, faqId ->
                            vm.sendSupportChat(question, language, faqId)
                        }
                    }
                }
                items(turns, key = { it.id }) { turn ->
                    ChatTurnCard(turn, turn.id == turns.lastOrNull()?.id && pending == null, !state.busy, vm::support)
                }
                if (!isEmpty && showStatus) item(key = "status") { ChatStatus(state, language, vm) }
                if (pending != null) {
                    item(key = "pending") {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            ChatBubble(pending.message, learner = true)
                            ChatNotice(
                                if (state.busy) R.string.support_chat_waiting else state.error ?: R.string.support_chat_retry_notice,
                                if (state.busy) StudyTone.Slate else StudyTone.Amber,
                                loading = state.busy, enabled = !state.offline, action = if (state.busy) null else vm::retrySupportChat,
                            )
                        }
                    }
                }
            }
            if (everydayAvailable && !compact) {
                EverydayChatToggle(active = everydayChat, enabled = canSend, change = { everydayChat = it })
            }
            ChatComposer(draft, maxInput, canSend, { draft = it.take(1000) }, compact, ::sendDraft)
        }
    }

    if (showHistory) AlertDialog(
        onDismissRequest = { showHistory = false },
        title = { Text(stringResource(R.string.support_chat_history)) },
        text = {
            Column(Modifier.heightIn(max = 320.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                if (chat.history.isEmpty()) Text(stringResource(R.string.support_chat_empty))
                chat.history.forEach { conversation ->
                    val current = conversation.id == chat.conversationId
                    Surface(
                        onClick = {
                            showHistory = false
                            if (!current) {
                                draft = ""
                                everydayChat = false
                                vm.openSupportConversation(conversation.id, language)
                            }
                        }, enabled = current || !state.offline,
                        modifier = Modifier.fillMaxWidth().semantics { role = Role.Button },
                        shape = MaterialTheme.shapes.medium,
                        color = if (current) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh,
                        contentColor = if (current) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
                    ) {
                        Column(Modifier.heightIn(min = 48.dp).padding(horizontal = 12.dp, vertical = 9.dp)) {
                            Text(displayDate(conversation.updatedAt), style = MaterialTheme.typography.bodyMedium)
                            if (current) Text(stringResource(R.string.support_chat_current), style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = { showHistory = false; newChat() }) { Text(stringResource(R.string.support_chat_new)) }
        },
        dismissButton = {
            if (chat.conversationId != null) TextButton(onClick = { showHistory = false; confirmClear = true }, enabled = !state.offline) {
                Text(stringResource(R.string.support_chat_clear))
            }
        },
    )
    if (confirmClear) AlertDialog(
        onDismissRequest = { confirmClear = false },
        title = { Text(stringResource(R.string.support_chat_clear)) },
        text = { Text(stringResource(R.string.support_chat_clear_notice)) },
        confirmButton = {
            TextButton(onClick = {
                confirmClear = false
                draft = ""
                everydayChat = false
                vm.clearSupportConversation()
            }) {
                Text(stringResource(R.string.support_chat_clear))
            }
        },
        dismissButton = {
            TextButton(onClick = { confirmClear = false }) { Text(stringResource(R.string.support_chat_keep)) }
        },
    )
}

@Composable
internal fun EverydayChatToggle(active: Boolean, enabled: Boolean, change: (Boolean) -> Unit) {
    var showEverydayConsent by rememberSaveable { mutableStateOf(false) }
    TextButton(
        onClick = { if (active) change(false) else showEverydayConsent = true },
        enabled = enabled,
        modifier = Modifier.padding(horizontal = 12.dp),
    ) {
        Text(stringResource(if (active) R.string.support_chat_everyday_on else R.string.support_chat_everyday_enable))
    }
    if (showEverydayConsent) AlertDialog(
        onDismissRequest = { showEverydayConsent = false },
        title = { Text(stringResource(R.string.support_chat_everyday_enable)) },
        text = { Text(stringResource(R.string.support_chat_everyday_consent)) },
        confirmButton = {
            TextButton(onClick = { change(true); showEverydayConsent = false }, enabled = enabled) {
                Text(stringResource(R.string.support_chat_everyday_confirm))
            }
        },
        dismissButton = {
            TextButton(onClick = { showEverydayConsent = false }) { Text(stringResource(R.string.support_chat_everyday_cancel)) }
        },
    )
}

@Composable
private fun ChatToolbar(enabled: Boolean, canStartNew: Boolean, back: () -> Unit, history: () -> Unit, newChat: () -> Unit) {
    Column {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 4.dp)
                .frostedSurface(MaterialTheme.shapes.large).padding(horizontal = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            ChatTool(PracticeIcon.Back, R.string.go_back, enabled, back)
            Text(
                stringResource(R.string.support_chat_title), Modifier.weight(1f).semantics { heading() },
                style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onBackground,
            )
            ChatTool(PracticeIcon.Review, R.string.support_chat_history, enabled, history)
            if (canStartNew) ChatTool(PracticeIcon.Add, R.string.support_chat_new, enabled, newChat)
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
    }
}

@Composable
private fun ChatTool(icon: PracticeIcon, @StringRes label: Int, enabled: Boolean, click: () -> Unit) {
    val description = stringResource(label)
    IconButton(onClick = click, enabled = enabled, modifier = Modifier.size(48.dp).semantics {
        contentDescription = description
    }) {
        PracticeSymbol(icon)
    }
}

@Composable
private fun ChatMark(size: Dp = 42.dp) {
    val tint = StudyTone.Slate.colors()
    Surface(shape = CircleShape, color = tint.fill) {
        ReedMascot(Modifier.size(size).padding(3.dp))
    }
}

@Composable
private fun ReedMascot(modifier: Modifier = Modifier) {
    Image(
        painterResource(R.drawable.reed_chat_mascot), contentDescription = null,
        modifier = modifier, contentScale = ContentScale.Fit,
    )
}

@Composable
internal fun ChatGreeting() {
    val field = StudyTone.Slate.colors()
    val accent = StudyTone.Gold.colors()
    val largeText = LocalDensity.current.fontScale > 1.3f
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val greetingModifier = if (!dark) {
        Modifier.fillMaxWidth().frostedSurface(MaterialTheme.shapes.extraLarge)
    } else {
        Modifier.fillMaxWidth()
    }
    Surface(
        greetingModifier, shape = MaterialTheme.shapes.extraLarge,
        color = if (dark) field.fill else Color.Transparent, contentColor = field.ink,
        border = if (dark) BorderStroke(1.dp, field.ink.copy(alpha = .18f)) else null,
    ) {
        BoxWithConstraints(Modifier.padding(16.dp)) {
            val greeting: @Composable () -> Unit = {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        stringResource(R.string.support_chat_welcome), Modifier.semantics { heading() },
                        style = MaterialTheme.typography.headlineSmall,
                    )
                    Text(stringResource(R.string.support_chat_intro), style = MaterialTheme.typography.bodyMedium)
                }
            }
            val illustration: @Composable (Dp) -> Unit = { size ->
                Box(
                    Modifier.size(size).drawWithCache {
                        val radius = this.size.minDimension * .41f
                        val ring = Stroke(1.dp.toPx())
                        onDrawBehind {
                            drawCircle(accent.fill, radius = radius)
                            drawCircle(field.ink.copy(alpha = .18f), radius = radius * 1.10f, style = ring)
                        }
                    }, contentAlignment = Alignment.Center,
                ) {
                    ReedMascot(Modifier.fillMaxSize().padding(3.dp))
                }
            }
            if (largeText || maxWidth < 262.dp) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    illustration(72.dp)
                    greeting()
                }
            } else {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Box(Modifier.weight(1f)) { greeting() }
                    illustration(104.dp)
                }
            }
        }
    }
}

@Composable
private fun ChatWelcome(
    suggestions: List<ChatFaq>,
    canSend: Boolean,
    aiOff: Boolean,
    openHelp: () -> Unit,
    helpEnabled: Boolean,
    ask: (String, String?) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        ChatGreeting()
        if (aiOff) ChatNotice(R.string.support_chat_ai_off, StudyTone.Amber)
        Text(
            stringResource(R.string.support_chat_suggestions), Modifier.padding(top = 4.dp).semantics { heading() },
            style = MaterialTheme.typography.titleMedium,
        )
        val catalogQuestion = stringResource(R.string.support_chat_catalog_question)
        ChatSuggestion(catalogQuestion, canSend, featured = true) { ask(catalogQuestion, null) }
        val practiceQuestion = stringResource(R.string.support_chat_practice_question)
        ChatSuggestion(practiceQuestion, canSend) { ask(practiceQuestion, null) }
        suggestions.forEach { faq -> ChatSuggestion(faq.question, canSend) { ask(faq.question, faq.id) } }
        TextButton(onClick = openHelp, enabled = helpEnabled) { Text(stringResource(R.string.help)) }
        Text(
            stringResource(R.string.support_sensitive_info), style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun ChatSuggestion(question: String, enabled: Boolean, featured: Boolean = false, ask: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val tint = (if (featured) StudyTone.Slate else StudyTone.Blue).colors()
    val suggestionModifier = if (!dark) {
        Modifier.fillMaxWidth().semantics { role = Role.Button }.frostedSurface(MaterialTheme.shapes.medium)
    } else {
        Modifier.fillMaxWidth().semantics { role = Role.Button }
    }
    Surface(
        onClick = ask, enabled = enabled, modifier = suggestionModifier,
        shape = MaterialTheme.shapes.medium,
        color = if (dark) colors.surface else Color.Transparent, contentColor = colors.onSurface,
        border = if (dark) BorderStroke(1.dp, colors.outlineVariant) else null,
    ) {
        Row(
            Modifier.heightIn(min = 52.dp).padding(horizontal = 12.dp, vertical = 9.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically,
        ) {
            Surface(shape = CircleShape, color = tint.fill, contentColor = tint.ink) {
                Box(Modifier.size(30.dp), contentAlignment = Alignment.Center) { PracticeSymbol(PracticeIcon.Chat, Modifier.size(16.dp)) }
            }
            Text(question, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
            NavigationChevron()
        }
    }
}

@Composable
private fun ChatStatus(state: PracticeState, language: String, vm: PracticeViewModel) {
    val chat = state.supportChat
    val error = state.error
    when {
        state.offline -> ChatNotice(
            R.string.support_chat_offline, StudyTone.Amber,
            action = if (chat.pending == null) ({ vm.openSupportChat(language) }) else null, enabled = !state.busy,
        )
        error != null -> ChatNotice(
            error, StudyTone.Error,
            action = when {
                chat.pending != null -> null
                state.canRetry -> vm::retry
                chat.usage == null -> ({ vm.openSupportChat(language) })
                else -> null
            }, enabled = !state.busy,
        )
        state.busy -> ChatNotice(R.string.support_chat_connecting, StudyTone.Slate, loading = true)
        else -> ChatNotice(R.string.support_chat_not_ready, StudyTone.Amber, action = { vm.openSupportChat(language) })
    }
}

@Composable
private fun ChatNotice(
    @StringRes label: Int,
    tone: StudyTone,
    loading: Boolean = false,
    enabled: Boolean = true,
    action: (() -> Unit)? = null,
) {
    val (fill, ink) = tone.colors()
    Surface(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.medium, color = fill, contentColor = ink) {
        Column(Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp),
                modifier = Modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
            ) {
                if (loading) CircularProgressIndicator(Modifier.size(16.dp), color = ink, strokeWidth = 2.dp)
                Text(stringResource(label), style = MaterialTheme.typography.bodySmall)
            }
            if (action != null) TextButton(onClick = action, enabled = enabled) { Text(stringResource(R.string.try_again), color = ink) }
        }
    }
}

@Composable
private fun ChatTurnCard(turn: ChatTurn, latest: Boolean, enabled: Boolean, openTickets: () -> Unit) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        ChatBubble(turn.question, learner = true)
        turn.answer?.let {
            ChatBubble(it, learner = false, announce = latest, generated = turn.source == "CONVERSATION" && turn.notice == null)
        }
        val notice = when (turn.notice) {
            "USER_LIMIT" -> R.string.support_chat_daily_limit
            "GLOBAL_LIMIT", "PROVIDER_LIMIT" -> R.string.support_chat_provider_limit
            "DISABLED", "UNAVAILABLE" -> R.string.support_chat_ai_off
            else -> null
        }
        if (notice != null) ChatNotice(notice, StudyTone.Amber)
        if (turn.source == "ESCALATE") {
            TextButton(onClick = openTickets, enabled = enabled) { Text(stringResource(R.string.request_support)) }
        }
    }
}

@Composable
internal fun ChatBubble(content: String, learner: Boolean, announce: Boolean = false, generated: Boolean = false) {
    val colors = MaterialTheme.colorScheme
    val side = if (learner) Alignment.End else Alignment.Start
    Box(Modifier.fillMaxWidth(), contentAlignment = if (learner) Alignment.CenterEnd else Alignment.CenterStart) {
        Column(
            Modifier.fillMaxWidth(if (learner) .86f else .96f).wrapContentWidth(side)
                .semantics(mergeDescendants = announce) { if (announce) liveRegion = LiveRegionMode.Polite },
            horizontalAlignment = side,
            verticalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            Row(
                Modifier.padding(horizontal = 5.dp), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                if (!learner) ChatMark(26.dp)
                Text(
                    stringResource(when {
                        learner -> R.string.support_chat_you
                        generated -> R.string.support_chat_ai_reply
                        else -> R.string.app_name
                    }),
                    style = MaterialTheme.typography.labelLarge,
                    color = if (learner) colors.onSurfaceVariant else StudyTone.Slate.colors().ink,
                )
            }
            val bubbleShape = RoundedCornerShape(
                topStart = 20.dp, topEnd = 20.dp,
                bottomStart = if (learner) 20.dp else 5.dp, bottomEnd = if (learner) 5.dp else 20.dp,
            )
            val dark = colors.background == ReedPalette.CanvasDark
            val bubbleModifier = if (!dark) {
                Modifier.shadow(
                    elevation = if (learner) 5.dp else 3.dp,
                    shape = bubbleShape,
                    clip = false,
                    ambientColor = Color(0x300F2544),
                    spotColor = Color(0x400F2544),
                ).border(
                    1.dp,
                    if (learner) Brush.linearGradient(listOf(Color.White.copy(alpha = 0.85f), colors.primaryContainer))
                    else Brush.linearGradient(listOf(Color.White.copy(alpha = 0.95f), Color(0xFFBFDBFE).copy(alpha = 0.5f), Color.White)),
                    bubbleShape,
                )
            } else Modifier
            Surface(
                modifier = bubbleModifier,
                shape = bubbleShape,
                color = if (learner) (if (dark) colors.primaryContainer else Color(0xFFD6E4FF).copy(alpha = 0.90f))
                    else (if (dark) colors.surface else Color.White.copy(alpha = 0.90f)),
                contentColor = if (learner) colors.onPrimaryContainer else colors.onSurface,
                border = if (dark) (if (learner) null else BorderStroke(1.dp, colors.outlineVariant)) else null,
            ) {
                SelectionContainer {
                    Text(content, Modifier.padding(horizontal = 14.dp, vertical = 10.dp), style = MaterialTheme.typography.bodyLarge)
                }
            }
        }
    }
}

@Composable
internal fun ChatComposer(draft: String, maxInput: Int, canSend: Boolean, change: (String) -> Unit, compact: Boolean = false, send: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val count = draft.trim().length
    val tooLong = count > maxInput
    val sendEnabled = canSend && count > 0 && !tooLong
    val sendLabel = stringResource(R.string.support_chat_send)
    val dark = colors.background == ReedPalette.CanvasDark
    val composerModifier = if (!dark) {
        Modifier.shadow(
            elevation = 14.dp,
            shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
            clip = false,
            ambientColor = Color(0x400F2544),
            spotColor = Color(0x500F2544),
        )
    } else Modifier
    Surface(
        modifier = composerModifier,
        shape = if (dark) RoundedCornerShape(0.dp) else RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
        color = if (dark) colors.surface else Color.White.copy(alpha = 0.90f),
        contentColor = colors.onSurface,
    ) {
        Column(Modifier.fillMaxWidth()) {
            HorizontalDivider(color = colors.outlineVariant)
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically,
            ) {
                OutlinedTextField(
                    value = draft, onValueChange = change, modifier = Modifier.weight(1f),
                    label = { Text(stringResource(R.string.support_chat_input)) },
                    maxLines = if (compact) 1 else 3, shape = MaterialTheme.shapes.large, isError = tooLong,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                    keyboardActions = KeyboardActions(onSend = { if (sendEnabled) send() }),
                    textStyle = MaterialTheme.typography.bodyMedium,
                )
                FilledIconButton(onClick = send, enabled = sendEnabled, modifier = Modifier.size(48.dp).semantics {
                    contentDescription = sendLabel
                }) {
                    PracticeSymbol(PracticeIcon.Send)
                }
            }
            if (count >= maxInput * 4 / 5) Text(
                stringResource(R.string.support_chat_character_count, count, maxInput),
                Modifier.align(Alignment.End).padding(end = 16.dp, bottom = 6.dp),
                color = if (tooLong) colors.error else colors.onSurfaceVariant, style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}
