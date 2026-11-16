package org.myanmarpractice.app

import androidx.annotation.StringRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp

internal enum class PracticeIcon { Calendar, Notebook, Person, Progress, Review, Bookmark, Download, Trophy, Help }

internal enum class HomeTab(@get:StringRes val label: Int, val icon: PracticeIcon) {
    Today(R.string.home_tab_today, PracticeIcon.Calendar),
    Study(R.string.home_tab_study, PracticeIcon.Notebook),
    Account(R.string.home_tab_account, PracticeIcon.Person),
}

@Composable
internal fun HomeNavigation(selected: HomeTab, select: (HomeTab) -> Unit) {
    val colors = MaterialTheme.colorScheme
    NavigationBar(
        modifier = Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 6.dp)
            .frostedSurface(MaterialTheme.shapes.extraLarge),
        containerColor = Color.Transparent,
        tonalElevation = 0.dp,
        windowInsets = WindowInsets(0, 0, 0, 0),
    ) {
        HomeTab.entries.forEach { tab ->
            NavigationBarItem(
                selected = tab == selected,
                onClick = { select(tab) },
                icon = { PracticeSymbol(tab.icon) },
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

@Composable
internal fun PracticeSymbol(icon: PracticeIcon, modifier: Modifier = Modifier) {
    val ink = LocalContentColor.current
    Canvas(modifier.size(22.dp)) {
        val unit = size.width / 24
        val pen = Stroke(1.8f * unit, cap = StrokeCap.Round)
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
        }
    }
}
