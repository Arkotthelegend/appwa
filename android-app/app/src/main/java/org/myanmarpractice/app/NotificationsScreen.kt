package org.myanmarpractice.app

import android.Manifest
import android.app.NotificationManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

internal val NotificationBadgeFill = Color(0xFFDC2626)
internal val NotificationBadgeInk = Color.White

private val CompactBadgeTextStyle = TextStyle(
    fontSize = 10.sp,
    lineHeight = 11.sp,
    fontWeight = FontWeight.Bold,
    fontFeatureSettings = "tnum",
    platformStyle = PlatformTextStyle(includeFontPadding = false),
)

@Composable
internal fun NotificationBellButton(
    unreadCount: Int,
    hasAppUpdate: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val dark = colors.isReedDark
    val label = if (unreadCount > 0) {
        stringResource(R.string.notifications_bell_unread, unreadCount)
    } else {
        stringResource(R.string.notifications_bell)
    }
    IconButton(
        onClick = onClick,
        enabled = enabled,
        modifier = Modifier.size(48.dp).semantics { contentDescription = label },
    ) {
        Box(Modifier.size(42.dp), contentAlignment = Alignment.Center) {
            val inset = if (dark) {
                Modifier.size(36.dp)
                    .background(ReedDarkLayers.ControlWell, CircleShape)
                    .border(1.dp, ReedDarkLayers.controlEdge, CircleShape)
            } else {
                Modifier.size(36.dp)
            }
            Box(inset, contentAlignment = Alignment.Center) {
                Icon(
                    painterResource(R.drawable.ic_notifications_bell),
                    contentDescription = null,
                    tint = colors.onSurface,
                    modifier = Modifier.size(20.dp),
                )
            }
            if (unreadCount > 0) {
                val badgeText = if (unreadCount > 99) "99+" else unreadCount.toString()
                Box(
                    Modifier
                        .align(Alignment.TopEnd)
                        .offset(x = 1.dp, y = 1.dp)
                        .height(17.dp)
                        .widthIn(min = 17.dp)
                        .background(NotificationBadgeFill, CircleShape)
                        .border(1.5.dp, colors.background, CircleShape)
                        .padding(horizontal = 4.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        badgeText,
                        color = NotificationBadgeInk,
                        style = CompactBadgeTextStyle,
                        maxLines = 1,
                        softWrap = false,
                    )
                }
            } else if (hasAppUpdate) {
                Box(
                    Modifier
                        .align(Alignment.TopEnd)
                        .offset(x = (-1).dp, y = 3.dp)
                        .size(10.dp)
                        .background(colors.primary, CircleShape)
                        .border(1.5.dp, colors.background, CircleShape),
                )
            }
        }
    }
}

@Composable
internal fun NotificationsScreen(
    state: PracticeState,
    viewModel: PracticeViewModel,
    modifier: Modifier = Modifier,
) {
    val ui = state.notifications
    val colors = MaterialTheme.colorScheme
    val context = LocalContext.current
    val notificationManager = remember(context) { context.getSystemService(NotificationManager::class.java) }
    var notificationsAllowed by remember { mutableStateOf(notificationManager.areNotificationsEnabled()) }
    var permissionDismissed by rememberSaveable { mutableStateOf(false) }
    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        notificationsAllowed = granted || notificationManager.areNotificationsEnabled()
        if (granted) ensureLearnerNotificationsChannel(context)
    }

    val updatesBadge = ui.unreadUpdates + if (state.appUpdate.available != null) 1 else 0
    val reportsBadge = ui.unreadReports

    Column(modifier.fillMaxSize()) {
        Column(Modifier.fillMaxWidth().padding(horizontal = ReedLayout.inset, vertical = 8.dp)) {
            Title(stringResource(R.string.notifications))
        }
        PrimaryTabRow(
            selectedTabIndex = ui.tab.ordinal,
            containerColor = colors.background,
        ) {
            Tab(
                selected = ui.tab == NotificationsTab.UPDATES,
                onClick = { viewModel.selectNotificationsTab(NotificationsTab.UPDATES) },
                text = {
                    TabLabelWithBadge(
                        text = stringResource(R.string.notifications_tab_updates),
                        count = updatesBadge,
                    )
                },
            )
            Tab(
                selected = ui.tab == NotificationsTab.REPORTS,
                onClick = { viewModel.selectNotificationsTab(NotificationsTab.REPORTS) },
                text = {
                    TabLabelWithBadge(
                        text = stringResource(R.string.notifications_tab_reports),
                        count = reportsBadge,
                    )
                },
            )
        }

        if (ui.tab == NotificationsTab.UPDATES) {
            UpdatesNotificationsTab(
                state = state,
                viewModel = viewModel,
                showPermissionBanner = Build.VERSION.SDK_INT >= 33 && !notificationsAllowed && !permissionDismissed,
                onEnableNotifications = {
                    permissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                },
                onDismissPermission = { permissionDismissed = true },
                modifier = Modifier.weight(1f),
            )
        } else {
            ReportsNotificationsTab(
                state = state,
                viewModel = viewModel,
                modifier = Modifier.weight(1f),
            )
        }
    }
}

@Composable
private fun TabLabelWithBadge(text: String, count: Int) {
    val colors = MaterialTheme.colorScheme
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(text, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (count > 0) {
            Box(
                Modifier
                    .height(18.dp)
                    .widthIn(min = 18.dp)
                    .background(colors.primaryContainer, CircleShape)
                    .padding(horizontal = 5.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    if (count > 99) "99+" else count.toString(),
                    color = colors.onPrimaryContainer,
                    style = CompactBadgeTextStyle,
                    maxLines = 1,
                    softWrap = false,
                )
            }
        }
    }
}

@Composable
private fun UpdatesNotificationsTab(
    state: PracticeState,
    viewModel: PracticeViewModel,
    showPermissionBanner: Boolean,
    onEnableNotifications: () -> Unit,
    onDismissPermission: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val myanmar = usesMyanmarLayout()
    val colors = MaterialTheme.colorScheme
    val appUpdate = state.appUpdate.available
    val items = state.notifications.updates
    val highlighted = state.notifications.highlightedUpdateIds

    ScreenLazyColumn(modifier) {
        item { LearningStatus(state, viewModel::refreshNotificationsScreen) }
        if (showPermissionBanner) {
            item {
                StudyPanel(tone = StudyTone.Information) {
                    Text(
                        stringResource(R.string.notifications_permission_title),
                        style = MaterialTheme.typography.titleSmall,
                    )
                    Text(
                        stringResource(R.string.notifications_permission_body),
                        style = MaterialTheme.typography.bodySmall,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        TextButton(onClick = onEnableNotifications) {
                            Text(stringResource(R.string.notifications_permission_enable))
                        }
                        TextButton(onClick = onDismissPermission) {
                            Text(stringResource(R.string.close))
                        }
                    }
                }
            }
        }
        item {
            SecondaryButton(
                enabled = !state.busy && !state.offline,
                onClick = viewModel::refreshNotificationsScreen,
            ) {
                Text(stringResource(R.string.refresh_status))
            }
        }
        if (appUpdate != null) {
            item(key = "app-update:${appUpdate.versionCode}") {
                val notes = if (myanmar) appUpdate.notesMy.ifBlank { appUpdate.notesEn }
                else appUpdate.notesEn.ifBlank { appUpdate.notesMy }
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = MaterialTheme.shapes.large,
                    color = colors.surface,
                    border = BorderStroke(1.5.dp, colors.primary),
                ) {
                    Column(
                        Modifier.padding(ReedLayout.cardPadding),
                        verticalArrangement = Arrangement.spacedBy(ReedLayout.gap),
                    ) {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            StudyTag(stringResource(R.string.notifications_app_update_badge), StudyTone.Brand)
                        }
                        Text(
                            stringResource(
                                if (appUpdate.mandatory) R.string.app_update_required_title
                                else R.string.app_update_available_title,
                                appUpdate.versionName,
                            ),
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold,
                        )
                        if (notes.isNotBlank()) {
                            Text(notes, style = MaterialTheme.typography.bodyMedium, color = colors.onSurfaceVariant)
                        }
                        Action(
                            stringResource(R.string.app_update_now),
                            enabled = !state.busy,
                            primary = true,
                            click = viewModel::openAppUpdateFromNotifications,
                        )
                    }
                }
            }
        }
        if (!state.busy && !state.notifications.loading && appUpdate == null && items.isEmpty() && state.error == null) {
            item {
                StudyPanel {
                    Text(
                        stringResource(R.string.notifications_updates_empty),
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.onSurfaceVariant,
                    )
                }
            }
        }
        items(items, key = { "${it.source}:${it.id}" }) { item ->
            val isNew = !item.read || item.id in highlighted
            val (kindLabel, kindTone) = when (item.kind) {
                "UPDATE" -> R.string.notifications_kind_update to StudyTone.Information
                "PAYMENT_REVIEW" -> R.string.notifications_kind_payment to StudyTone.Success
                "SUPPORT_REPLY" -> R.string.notifications_kind_support to StudyTone.Special
                "COMPETITION_REWARD" -> R.string.notifications_kind_reward to StudyTone.Gold
                else -> R.string.notifications_kind_announcement to StudyTone.Slate
            }
            val title = (if (myanmar) item.titleMy else item.titleEn).ifBlank { item.titleEn }
            val body = (if (myanmar) item.bodyMy else item.bodyEn).ifBlank { item.bodyEn }
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = MaterialTheme.shapes.large,
                color = colors.surface,
                border = if (isNew) BorderStroke(1.5.dp, colors.primary) else panelEdge(),
            ) {
                Column(
                    Modifier.padding(ReedLayout.cardPadding),
                    verticalArrangement = Arrangement.spacedBy(ReedLayout.gap),
                ) {
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            StudyTag(stringResource(kindLabel), kindTone)
                            if (isNew) StudyTag(stringResource(R.string.notifications_new_badge), StudyTone.Brand)
                        }
                        Text(
                            displayDate(item.createdAt),
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.onSurfaceVariant,
                        )
                    }
                    Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                    if (body.isNotBlank()) {
                        Text(body, style = MaterialTheme.typography.bodyMedium, color = colors.onSurfaceVariant)
                    }
                    if (item.kind == "PAYMENT_REVIEW" || item.kind == "SUPPORT_REPLY") {
                        TextButton(
                            enabled = !state.busy,
                            onClick = { viewModel.openNotificationUpdateAction(item) },
                        ) {
                            Text(
                                stringResource(
                                    if (item.kind == "PAYMENT_REVIEW") R.string.view_account_access
                                    else R.string.notifications_view_requests,
                                ),
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReportsNotificationsTab(
    state: PracticeState,
    viewModel: PracticeViewModel,
    modifier: Modifier = Modifier,
) {
    val colors = MaterialTheme.colorScheme
    val highlighted = state.notifications.highlightedReportIds

    ScreenLazyColumn(modifier) {
        item { LearningStatus(state, viewModel::refreshNotificationsScreen) }
        item {
            SecondaryButton(
                enabled = !state.busy && !state.offline,
                onClick = viewModel::refreshNotificationsScreen,
            ) {
                Text(stringResource(R.string.refresh_status))
            }
        }
        if (!state.busy && !state.notifications.loading && state.reports.isEmpty() && state.error == null) {
            item {
                StudyPanel {
                    Text(
                        stringResource(R.string.no_reports),
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.onSurfaceVariant,
                    )
                }
            }
        }
        items(state.reports, key = { it.id }) { report ->
            val isNewReply = report.id in highlighted
            val reason = stringResource(
                ReportReason.entries.firstOrNull { it.name == report.reasonCode }?.label ?: R.string.other,
            )
            val (statusLabel, statusTone) = when (report.status) {
                "RESOLVED" -> R.string.report_resolved to StudyTone.Success
                "REJECTED", "DISMISSED" -> R.string.status_rejected to StudyTone.Error
                "DUPLICATE" -> R.string.report_duplicate to StudyTone.Slate
                else -> R.string.report_pending to StudyTone.Neutral
            }
            val dateSource = report.closedAt ?: report.updatedAt ?: report.createdAt
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = MaterialTheme.shapes.large,
                color = colors.surface,
                border = if (isNewReply) BorderStroke(1.5.dp, colors.primary) else panelEdge(),
            ) {
                Column(
                    Modifier.padding(ReedLayout.cardPadding),
                    verticalArrangement = Arrangement.spacedBy(ReedLayout.gap),
                ) {
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            StudyTag(stringResource(statusLabel), statusTone)
                            if (isNewReply) {
                                StudyTag(stringResource(R.string.notifications_new_reply_badge), StudyTone.Brand)
                            }
                        }
                        dateSource?.let {
                            Text(
                                displayDate(it),
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.onSurfaceVariant,
                            )
                        }
                    }
                    QuestionText(report.revision.prompt, style = MaterialTheme.typography.titleMedium)
                    Text(
                        stringResource(R.string.report_revision, reason, stringResource(statusLabel), report.revision.number),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceVariant,
                    )
                    StaffReply(
                        report.resolution,
                        when (report.status) {
                            "RESOLVED" -> StudyTone.Success
                            "REJECTED", "DISMISSED" -> StudyTone.Error
                            else -> StudyTone.Neutral
                        },
                    )
                }
            }
        }
        if (state.nextReport != null) {
            item {
                SecondaryButton(
                    enabled = !state.busy,
                    onClick = { viewModel.reports(more = true) },
                ) {
                    Text(stringResource(R.string.load_more))
                }
            }
        }
    }
}
