package org.myanmarpractice.app

import android.content.res.Configuration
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
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.SheetValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Switch
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.res.painterResource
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
import java.util.Locale

@Composable
internal fun SupportChatEntry(enabled: Boolean, openChat: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val entryModifier = Modifier.fillMaxWidth().semantics { role = Role.Button }
    Surface(
        onClick = openChat, enabled = enabled, modifier = entryModifier,
        shape = MaterialTheme.shapes.large,
        color = colors.primaryContainer,
        contentColor = colors.onPrimaryContainer,
        border = BorderStroke(1.dp, colors.primary.copy(alpha = .25f)),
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
    val language = chat.replyLanguage ?: if (usesMyanmarLayout()) "my" else "en"
    val suggestions = chat.suggestions.takeIf { chat.suggestionsLanguage == language }.orEmpty()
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
    val turns = remember(chat.turns, pending?.requestId) { chat.turns.filterNot { it.requestId == pending?.requestId } }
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

    LaunchedEffect(isEmpty, state.busy, state.offline, chat.usage != null, language, chat.suggestionsLanguage) {
        if (isEmpty && !state.busy && !state.offline && chat.usage != null &&
            chat.replyLanguage != null && chat.suggestionsLanguage != language
        ) {
            vm.loadSupportChatSuggestions(language)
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
            ChatReplyLanguagePicker(language, select = vm::setSupportReplyLanguage)
            LazyColumn(
                modifier = Modifier.fillMaxWidth().weight(1f), state = timeline,
                contentPadding = PaddingValues(horizontal = ReedLayout.inset, vertical = ReedLayout.cardPadding),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                if (isEmpty && showStatus) item(key = "status") { ChatStatus(state, language, vm) }
                if (isEmpty) {
                    item(key = "intro") {
                        ChatWelcome(language, suggestions.take(2), canSend, chat.usage?.enabled == false, vm::support, !state.busy) { question, faqId ->
                            vm.sendSupportChat(question, language, faqId)
                        }
                    }
                }
                items(turns, key = { it.id }) { turn ->
                    ChatTurnCard(turn, turn.id == turns.lastOrNull()?.id && pending == null, !state.busy, vm::requestSupport)
                }
                if (!isEmpty && showStatus) item(key = "status") { ChatStatus(state, language, vm) }
                if (pending != null) {
                    item(key = "pending") {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            ChatBubble(pending.message, learner = true)
                            ChatNotice(
                                if (state.busy) R.string.support_chat_waiting else state.error ?: R.string.support_chat_retry_notice,
                                if (state.busy) StudyTone.Slate else StudyTone.Warning,
                                loading = state.busy, enabled = !state.offline, action = if (state.busy) null else vm::retrySupportChat,
                            )
                        }
                    }
                }
            }
            if (everydayAvailable && !compact) {
                DailyAiAssistToggle(usage = chat.usage!!, active = everydayChat, enabled = canSend, change = { everydayChat = it })
            } else if (chat.usage?.everydayPremiumRequired == true && !compact) {
                Text(stringResource(R.string.everyday_ai_premium), Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
                    style = MaterialTheme.typography.bodySmall)
            }
            StaffContact(state, compact, vm::refreshTickets, vm::moreTickets, vm::sendTicket, vm::retry)
            ChatComposer(draft, maxInput, canSend, { draft = it.take(1000) }, compact, assistActive = everydayChat && everydayAvailable, send = ::sendDraft)
        }
    }

    if (showHistory) StudyDialog(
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
    if (confirmClear) StudyDialog(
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
internal fun DailyAiAssistToggle(usage: ChatUsage, active: Boolean, enabled: Boolean, change: (Boolean) -> Unit) {
    var showEverydayConsent by rememberSaveable { mutableStateOf(false) }
    val colors = MaterialTheme.colorScheme
    Surface(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp),
        shape = MaterialTheme.shapes.medium,
        color = if (active) colors.primaryContainer else colors.surfaceContainerLow,
        contentColor = if (active) colors.onPrimaryContainer else colors.onSurface,
    ) {
        Row(
            Modifier.toggleable(value = active, enabled = enabled, role = Role.Switch) { requested ->
                if (requested) showEverydayConsent = true else change(false)
            }.padding(horizontal = 12.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(stringResource(if (active) R.string.support_chat_everyday_on else R.string.support_chat_everyday_enable),
                    style = MaterialTheme.typography.titleSmall)
                if (!active) Text(stringResource(R.string.support_chat_assist_reminder), style = MaterialTheme.typography.bodySmall)
                if (usage.used != null && usage.limit != null) {
                    Text(stringResource(R.string.support_chat_credits, (usage.limit - usage.used).coerceAtLeast(0), usage.limit),
                        style = MaterialTheme.typography.labelMedium)
                }
            }
            Switch(checked = active, enabled = enabled, onCheckedChange = null)
        }
    }
    if (showEverydayConsent) StudyDialog(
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
internal fun ChatReplyLanguagePicker(language: String, forChat: Boolean = true, select: (AppLanguage) -> Unit) {
    val languages = listOf(AppLanguage.English, AppLanguage.Myanmar)
    SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth().padding(horizontal = ReedLayout.inset)) {
        languages.forEachIndexed { index, option ->
            val name = stringResource(option.label)
            val description = if (forChat) stringResource(R.string.support_chat_reply_in, name) else name
            SegmentedButton(
                selected = language == option.tag,
                onClick = { select(option) },
                shape = SegmentedButtonDefaults.itemShape(index, languages.size),
                modifier = Modifier.semantics { contentDescription = description },
            ) { Text(name) }
        }
    }
}

@Composable
private fun ChatToolbar(enabled: Boolean, canStartNew: Boolean, back: () -> Unit, history: () -> Unit, newChat: () -> Unit) {
    Column {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 4.dp)
                .tonalSurface(MaterialTheme.shapes.large).padding(horizontal = 4.dp),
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
internal fun ChatMark(size: Dp = 42.dp, alpha: Float = 1f) {
    val colors = MaterialTheme.colorScheme
    Surface(
        modifier = Modifier.alpha(alpha),
        shape = CircleShape,
        color = colors.primaryFixed,
        border = BorderStroke(1.dp, colors.primary.copy(alpha = if (colors.isReedDark) .45f else .25f)),
    ) {
        ReedMascot(Modifier.size(size).padding(top = 2.dp))
    }
}

@Composable
private fun ReedMascot(modifier: Modifier = Modifier) {
    Image(
        painterResource(R.drawable.reed_chat_mascot),
        contentDescription = null,
        modifier = modifier,
        contentScale = ContentScale.Fit,
        alignment = Alignment.BottomCenter,
    )
}

@Composable
internal fun ChatGreeting() {
    val field = StudyTone.Slate.colors()
    val largeText = LocalDensity.current.fontScale > 1.3f
    val colors = MaterialTheme.colorScheme
    Surface(
        Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.extraLarge,
        color = field.fill, contentColor = field.ink,
        border = BorderStroke(1.dp, field.ink.copy(alpha = .18f)),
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
            val haloFill = colors.primaryFixed
            val haloRing = colors.primary.copy(alpha = if (colors.isReedDark) .45f else .28f)
            val illustration: @Composable (Dp) -> Unit = { size ->
                Box(
                    Modifier.size(size).drawWithCache {
                        val radius = this.size.minDimension * .40f
                        val ring = Stroke(1.dp.toPx())
                        onDrawBehind {
                            drawCircle(haloFill, radius = radius)
                            drawCircle(haloRing, radius = radius * 1.10f, style = ring)
                        }
                    }, contentAlignment = Alignment.Center,
                ) {
                    Image(
                        painterResource(R.drawable.reed_chat_mascot_full),
                        contentDescription = null,
                        modifier = Modifier.fillMaxSize().padding(2.dp),
                        contentScale = ContentScale.Fit,
                    )
                }
            }
            if (largeText || maxWidth < 262.dp) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    illustration(80.dp)
                    greeting()
                }
            } else {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Box(Modifier.weight(1f)) { greeting() }
                    illustration(112.dp)
                }
            }
        }
    }
}

@Composable
private fun ChatWelcome(
    language: String,
    suggestions: List<ChatFaq>,
    canSend: Boolean,
    aiOff: Boolean,
    openHelp: () -> Unit,
    helpEnabled: Boolean,
    ask: (String, String?) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        ChatGreeting()
        if (aiOff) ChatNotice(R.string.support_chat_ai_off, StudyTone.Warning)
        Text(
            stringResource(R.string.support_chat_suggestions), Modifier.padding(top = 4.dp).semantics { heading() },
            style = MaterialTheme.typography.titleMedium,
        )
        val context = LocalContext.current
        val configuration = LocalConfiguration.current
        val replyResources = remember(context, configuration, language) {
            val localized = Configuration(configuration).apply { setLocale(Locale.forLanguageTag(language)) }
            context.createConfigurationContext(localized).resources
        }
        val catalogQuestion = localizedText(replyResources, R.string.support_chat_catalog_question)
        ChatSuggestion(catalogQuestion, canSend, featured = true) { ask(catalogQuestion, null) }
        val practiceQuestion = localizedText(replyResources, R.string.support_chat_practice_question)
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
    val tint = (if (featured) StudyTone.Slate else StudyTone.Brand).colors()
    val suggestionModifier = Modifier.fillMaxWidth().semantics { role = Role.Button }
    Surface(
        onClick = ask, enabled = enabled, modifier = suggestionModifier,
        shape = MaterialTheme.shapes.medium,
        color = colors.surface, contentColor = colors.onSurface,
        border = BorderStroke(1.dp, colors.outlineVariant),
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
            R.string.support_chat_offline, StudyTone.Warning,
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
        else -> ChatNotice(R.string.support_chat_not_ready, StudyTone.Warning, action = { vm.openSupportChat(language) })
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
        if (notice != null) ChatNotice(notice, StudyTone.Warning)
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
            Surface(
                modifier = Modifier,
                shape = bubbleShape,
                color = if (learner) colors.primaryContainer else colors.surfaceContainer,
                contentColor = colors.onSurface,
            ) {
                SelectionContainer {
                    Text(content, Modifier.padding(horizontal = 14.dp, vertical = 10.dp), style = MaterialTheme.typography.bodyLarge)
                }
            }
        }
    }
}

@Composable
internal fun ChatComposer(draft: String, maxInput: Int, canSend: Boolean, change: (String) -> Unit, compact: Boolean = false, assistActive: Boolean = false, send: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val count = draft.trim().length
    val tooLong = count > maxInput
    val sendEnabled = canSend && count > 0 && !tooLong
    val sendLabel = stringResource(R.string.support_chat_send)
    Surface(
        modifier = Modifier,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
        color = colors.surface,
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
                    label = { Text(stringResource(if (compact && assistActive) R.string.support_chat_assist_input else R.string.support_chat_input)) },
                    maxLines = if (compact) 1 else 3, shape = MaterialTheme.shapes.small, isError = tooLong,
                    colors = studyFieldColors(),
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

@Composable
@OptIn(ExperimentalMaterial3Api::class)
internal fun StaffContact(
    state: PracticeState,
    compact: Boolean,
    refresh: () -> Unit,
    loadMore: () -> Unit,
    send: (TicketInput, () -> Unit) -> Unit,
    retry: () -> Unit,
) {
    var showStaff by rememberSaveable { mutableStateOf(false) }
    val staffForm = rememberSaveableStateHolder()
    val busy by rememberUpdatedState(state.busy)
    val focus = LocalFocusManager.current
    val keyboard = LocalSoftwareKeyboardController.current
    if (!compact) {
        TextButton(
            modifier = Modifier.fillMaxWidth(),
            enabled = !busy,
            onClick = {
                focus.clearFocus()
                keyboard?.hide()
                showStaff = true
                if (!state.offline) refresh()
            },
        ) {
            PracticeSymbol(PracticeIcon.Chat, Modifier.size(18.dp))
            Text(stringResource(R.string.support_staff), Modifier.padding(start = 8.dp))
        }
    }
    if (showStaff) ModalBottomSheet(
        onDismissRequest = { showStaff = false },
        dragHandle = {
            TextButton(onClick = { showStaff = false }, enabled = !busy) { Text(stringResource(R.string.close)) }
        },
        sheetState = rememberModalBottomSheetState(
            skipPartiallyExpanded = true,
            confirmValueChange = { !busy || it != SheetValue.Hidden },
        ),
    ) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(ReedLayout.inset),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            LearningStatus(state, retry)
            staffForm.SaveableStateProvider("request") {
                SupportRequestForm(true, state.busy, state.offline, send)
            }
            SupportRequestHistory(state.tickets, state.nextTicket != null, !state.busy && !state.offline,
                refresh = refresh, loadMore = loadMore)
        }
    }
}
