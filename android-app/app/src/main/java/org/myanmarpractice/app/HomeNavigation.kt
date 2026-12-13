package org.myanmarpractice.app

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.Image
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.res.painterResource
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp

internal enum class PracticeIcon {
    Calendar, Notebook, Person, Progress, Review, Bookmark, Download, Trophy, Help, Chat, Back, Add, Send,
    Play, Timer, Check, Close, Skip, Sound, SignOut, Eye, EyeOff,
}

internal enum class HomeTab(@get:StringRes val label: Int, @get:DrawableRes val artwork: Int) {
    Today(R.string.home_tab_today, R.drawable.reed_3d_history),
    Study(R.string.home_tab_study, R.drawable.reed_3d_books),
    Past(R.string.home_tab_past, R.drawable.reed_3d_review),
    Notes(R.string.home_tab_notes, R.drawable.reed_study_notebook),
    Account(R.string.home_tab_account, R.drawable.reed_3d_profile),
}

@Composable
internal fun HomeNavigation(selected: HomeTab, rail: Boolean = false, showPast: Boolean = false, select: (HomeTab) -> Unit) {
    val colors = MaterialTheme.colorScheme
    val tabs = HomeTab.entries.filter { showPast || it != HomeTab.Past }
    val fill = if (colors.isReedDark) Color.Transparent else colors.surface
    val finish = if (colors.isReedDark) Modifier.navigationGlass(rail) else Modifier
    if (rail) {
        NavigationRail(modifier = finish, containerColor = fill, windowInsets = WindowInsets(0, 0, 0, 0)) {
            tabs.forEach { tab ->
                NavigationRailItem(
                    selected = selected == tab, onClick = { select(tab) },
                    icon = { HomeTabIcon(tab, selected == tab) },
                    label = { Text(stringResource(tab.label), maxLines = 2) },
                    colors = NavigationRailItemDefaults.colors(
                        selectedIconColor = colors.onPrimaryContainer,
                        selectedTextColor = colors.primary,
                        indicatorColor = colors.primaryContainer,
                        unselectedIconColor = colors.onSurfaceVariant,
                        unselectedTextColor = colors.onSurfaceVariant,
                    ),
                )
            }
        }
        return
    }
    NavigationBar(
        modifier = Modifier.fillMaxWidth().then(finish),
        containerColor = fill,
        tonalElevation = 0.dp,
        windowInsets = WindowInsets(0, 0, 0, 0),
    ) {
        tabs.forEach { tab ->
            NavigationBarItem(
                selected = tab == selected,
                onClick = { select(tab) },
                icon = { HomeTabIcon(tab, selected == tab) },
                label = { Text(stringResource(tab.label), style = MaterialTheme.typography.bodySmall, maxLines = 2) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = colors.onPrimaryContainer,
                    selectedTextColor = colors.primary,
                    indicatorColor = colors.primaryContainer,
                    unselectedIconColor = colors.onSurfaceVariant,
                    unselectedTextColor = colors.onSurfaceVariant,
                ),
            )
        }
    }
}

private val inactiveTabFilter = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) })

@Composable
private fun HomeTabIcon(tab: HomeTab, selected: Boolean) {
    Image(
        painter = painterResource(tab.artwork),
        contentDescription = null,
        modifier = Modifier.size(28.dp),
        colorFilter = if (selected) null else inactiveTabFilter,
    )
}

private val navigationGlass = Brush.verticalGradient(listOf(ReedDarkLayers.NavigationTop, ReedDarkLayers.NavigationBottom))

private fun Modifier.navigationGlass(rail: Boolean) = background(navigationGlass).drawWithContent {
    drawContent()
    val edge = 1.dp.toPx()
    if (rail) {
        val x = if (layoutDirection == LayoutDirection.Ltr) size.width - edge else 0f
        drawRect(ReedDarkLayers.Rim, topLeft = Offset(x, 0f), size = Size(edge, size.height))
    } else {
        drawRect(ReedDarkLayers.Rim, size = Size(size.width, edge))
    }
}

@Composable
internal fun PracticeSymbol(icon: PracticeIcon, modifier: Modifier = Modifier, emphasized: Boolean = false) {
    val ink = LocalContentColor.current
    Canvas(modifier.size(22.dp)) {
        val unit = size.width / 24
        val pen = Stroke((if (emphasized) 2.35f else 1.8f) * unit, cap = StrokeCap.Round)
        fun line(x1: Int, y1: Int, x2: Int, y2: Int) {
            drawLine(ink, Offset(x1 * unit, y1 * unit), Offset(x2 * unit, y2 * unit), pen.width, pen.cap)
        }
        when (icon) {
            PracticeIcon.Calendar -> {
                drawRoundRect(ink, Offset(4 * unit, 5 * unit), Size(16 * unit, 15 * unit),
                    CornerRadius(3 * unit), style = pen)
                drawLine(ink, Offset(4 * unit, 10 * unit), Offset(20 * unit, 10 * unit), pen.width, pen.cap)
                drawCircle(ink, 1.5f * unit, Offset(12 * unit, 15 * unit))
            }
            PracticeIcon.Notebook -> {
                drawRoundRect(ink, Offset(4 * unit, 4 * unit), Size(16 * unit, 16 * unit),
                    CornerRadius(3 * unit), style = pen)
                drawLine(ink, Offset(8 * unit, 9 * unit), Offset(15 * unit, 9 * unit), pen.width, pen.cap)
                drawLine(ink, Offset(8 * unit, 14 * unit), Offset(13 * unit, 14 * unit), pen.width, pen.cap)
            }
            PracticeIcon.Person -> {
                drawCircle(ink, 3.5f * unit, Offset(12 * unit, 8 * unit), style = pen)
                drawArc(ink, 180f, 180f, useCenter = false, topLeft = Offset(4 * unit, 14 * unit),
                    size = Size(16 * unit, 13 * unit), style = pen)
            }
            PracticeIcon.Progress -> {
                line(5, 19, 5, 13); line(12, 19, 12, 9); line(19, 19, 19, 5)
            }
            PracticeIcon.Review -> {
                drawArc(ink, -142f, 275f, false, Offset(5 * unit, 5 * unit), Size(14 * unit, 14 * unit), style = pen)
                line(4, 5, 4, 10); line(4, 10, 9, 10)
            }
            PracticeIcon.Bookmark -> {
                line(6, 4, 18, 4); line(6, 4, 6, 20); line(18, 4, 18, 20)
                line(6, 20, 12, 15); line(12, 15, 18, 20)
            }
            PracticeIcon.Download -> {
                line(12, 4, 12, 15); line(8, 11, 12, 15); line(12, 15, 16, 11)
                line(5, 19, 19, 19)
            }
            PracticeIcon.Trophy -> {
                drawArc(ink, 0f, 180f, false, Offset(7 * unit, 1 * unit), Size(10 * unit, 16 * unit), style = pen)
                line(7, 4, 17, 4); line(7, 4, 7, 9); line(17, 4, 17, 9)
                line(12, 17, 12, 21); line(8, 21, 16, 21)
            }
            PracticeIcon.Help -> {
                drawCircle(ink, 9 * unit, Offset(12 * unit, 12 * unit), style = pen)
                drawArc(ink, 180f, 230f, false, Offset(9 * unit, 6 * unit), Size(6 * unit, 6 * unit), style = pen)
                line(12, 13, 12, 14)
                drawCircle(ink, .85f * unit, Offset(12 * unit, 17 * unit))
            }
            PracticeIcon.Chat -> {
                drawRoundRect(ink, Offset(3 * unit, 4 * unit), Size(18 * unit, 13 * unit),
                    CornerRadius(4 * unit), style = pen)
                line(7, 17, 7, 21); line(7, 21, 11, 17)
                line(7, 9, 17, 9); line(7, 12, 14, 12)
            }
            PracticeIcon.Back -> {
                line(20, 12, 5, 12); line(5, 12, 11, 6); line(5, 12, 11, 18)
            }
            PracticeIcon.Add -> {
                line(5, 12, 19, 12); line(12, 5, 12, 19)
            }
            PracticeIcon.Send -> {
                line(12, 20, 12, 5); line(5, 12, 12, 5); line(12, 5, 19, 12)
            }
            PracticeIcon.Play -> {
                line(8, 5, 19, 12); line(19, 12, 8, 19); line(8, 19, 8, 5)
            }
            PracticeIcon.Timer -> {
                drawCircle(ink, 7.5f * unit, Offset(12 * unit, 13 * unit), style = pen)
                line(10, 3, 14, 3); line(12, 6, 12, 3); line(12, 9, 12, 13); line(12, 13, 15, 14)
            }
            PracticeIcon.Check -> { line(5, 12, 10, 17); line(10, 17, 19, 7) }
            PracticeIcon.Close -> { line(6, 6, 18, 18); line(18, 6, 6, 18) }
            PracticeIcon.Skip -> { line(5, 12, 19, 12) }
            PracticeIcon.Sound -> {
                line(4, 9, 8, 9); line(4, 9, 4, 15); line(4, 15, 8, 15)
                line(8, 9, 13, 5); line(8, 15, 13, 19); line(13, 5, 13, 19)
                drawArc(ink, -49f, 98f, false, Offset(8 * unit, 5 * unit), Size(14 * unit, 14 * unit), style = pen)
            }
            PracticeIcon.SignOut -> {
                line(11, 4, 5, 4); line(5, 4, 5, 20); line(5, 20, 11, 20)
                line(9, 12, 20, 12); line(16, 8, 20, 12); line(20, 12, 16, 16)
            }
            PracticeIcon.Eye, PracticeIcon.EyeOff -> {
                drawArc(ink, 195f, 150f, false, Offset(2 * unit, 6 * unit), Size(20 * unit, 18 * unit), style = pen)
                drawArc(ink, 15f, 150f, false, Offset(2 * unit, 0f), Size(20 * unit, 18 * unit), style = pen)
                drawCircle(ink, 2.5f * unit, Offset(12 * unit, 12 * unit), style = pen)
                if (icon == PracticeIcon.EyeOff) line(4, 4, 20, 20)
            }
        }
    }
}
