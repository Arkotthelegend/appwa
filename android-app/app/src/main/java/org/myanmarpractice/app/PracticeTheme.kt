package org.myanmarpractice.app

import android.content.res.Configuration
import androidx.annotation.StringRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Locale

internal enum class AppLanguage(val tag: String, @get:StringRes val label: Int) {
    Myanmar("my", R.string.language_myanmar),
    English("en", R.string.language_english),
}

@Composable
internal fun usesMyanmarLayout() = LocalConfiguration.current.locales[0]?.language == AppLanguage.Myanmar.tag

internal val AcademicBlue = Color(0xFF1E40AF)
internal val AcademicNavy = Color(0xFF1E3A8A)
private val AcademicSlate = Color(0xFF475569)
private val AcademicAmber = Color(0xFFF59E0B)
private val AmberInk = Color(0xFF451A03)
private val LightBackground = Color(0xFFF8FAFC)
private val DarkBackground = Color(0xFF0F172A)
private val DarkPrimary = Color(0xFF93C5FD)

private val Light = lightColorScheme(
    primary = AcademicBlue, onPrimary = Color.White,
    primaryContainer = Color(0xFFDBEAFE), onPrimaryContainer = AcademicNavy,
    inversePrimary = DarkPrimary,
    secondary = AcademicSlate, onSecondary = Color.White,
    secondaryContainer = Color(0xFFE2E8F0), onSecondaryContainer = Color(0xFF1E293B),
    tertiary = AcademicAmber, onTertiary = AmberInk,
    tertiaryContainer = Color(0xFFFEF3C7), onTertiaryContainer = AmberInk,
    background = LightBackground, onBackground = DarkBackground,
    surface = Color.White, onSurface = DarkBackground,
    surfaceVariant = Color(0xFFF1F5F9), onSurfaceVariant = AcademicSlate,
    surfaceDim = Color(0xFFE2E8F0), surfaceBright = Color.White,
    inverseSurface = DarkBackground, inverseOnSurface = LightBackground,
    surfaceContainerLowest = Color.White, surfaceContainerLow = LightBackground,
    surfaceContainer = Color(0xFFF1F5F9), surfaceContainerHigh = Color(0xFFE2E8F0),
    surfaceContainerHighest = Color(0xFFCBD5E1),
    outline = Color(0xFF64748B), outlineVariant = Color(0xFFCBD5E1),
    error = Color(0xFFB91C1C), onError = Color.White,
    errorContainer = Color(0xFFFEE2E2), onErrorContainer = Color(0xFF7F1D1D),
)

private val Dark = darkColorScheme(
    primary = DarkPrimary, onPrimary = AcademicNavy,
    primaryContainer = AcademicBlue, onPrimaryContainer = Color(0xFFEFF6FF),
    inversePrimary = AcademicBlue,
    secondary = Color(0xFFCBD5E1), onSecondary = DarkBackground,
    secondaryContainer = Color(0xFF334155), onSecondaryContainer = Color(0xFFF1F5F9),
    tertiary = AcademicAmber, onTertiary = AmberInk,
    tertiaryContainer = AmberInk, onTertiaryContainer = Color(0xFFFEF3C7),
    background = DarkBackground, onBackground = LightBackground,
    surface = Color(0xFF1E293B), onSurface = LightBackground,
    surfaceVariant = Color(0xFF334155), onSurfaceVariant = Color(0xFFCBD5E1),
    surfaceDim = DarkBackground, surfaceBright = Color(0xFF334155),
    inverseSurface = LightBackground, inverseOnSurface = DarkBackground,
    surfaceContainerLowest = Color(0xFF020617), surfaceContainerLow = DarkBackground,
    surfaceContainer = Color(0xFF1E293B), surfaceContainerHigh = Color(0xFF334155),
    surfaceContainerHighest = AcademicSlate,
    outline = Color(0xFF94A3B8), outlineVariant = Color(0xFF334155),
    error = Color(0xFFFCA5A5), onError = Color(0xFF450A0A),
    errorContainer = Color(0xFF7F1D1D), onErrorContainer = Color(0xFFFEE2E2),
)

private val GlassShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(14.dp),
    medium = RoundedCornerShape(18.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

private fun readingStyle(size: Int, height: Int, weight: FontWeight = FontWeight.Normal) = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontSize = size.sp,
    lineHeight = height.sp,
    fontWeight = weight,
    platformStyle = PlatformTextStyle(includeFontPadding = true),
)

private val ReadingType = Typography(
    headlineMedium = readingStyle(28, 40, FontWeight.SemiBold),
    headlineSmall = readingStyle(24, 34, FontWeight.SemiBold),
    titleLarge = readingStyle(20, 30, FontWeight.SemiBold),
    titleMedium = readingStyle(16, 24, FontWeight.SemiBold),
    bodyLarge = readingStyle(17, 27),
    bodyMedium = readingStyle(15, 23),
    bodySmall = readingStyle(13, 20),
    labelLarge = readingStyle(14, 22, FontWeight.SemiBold),
)

private val EnglishType = ReadingType.copy(
    headlineMedium = readingStyle(31, 39, FontWeight.Medium).copy(fontFamily = FontFamily.Serif),
    headlineSmall = readingStyle(24, 31, FontWeight.Medium).copy(fontFamily = FontFamily.Serif),
)

private val MyanmarType = ReadingType.copy(
    headlineMedium = readingStyle(28, 46, FontWeight.SemiBold),
    headlineSmall = readingStyle(24, 39, FontWeight.SemiBold),
    titleLarge = readingStyle(20, 35, FontWeight.SemiBold),
    titleMedium = readingStyle(16, 29, FontWeight.Medium),
    bodyLarge = readingStyle(17, 32),
    bodyMedium = readingStyle(15, 28),
    bodySmall = readingStyle(14, 25),
    labelLarge = readingStyle(14, 25, FontWeight.Medium),
)

@Composable
internal fun PracticeTheme(language: AppLanguage, content: @Composable () -> Unit) {
    val context = LocalContext.current
    val currentConfiguration = LocalConfiguration.current
    val configuration = remember(currentConfiguration, language) {
        Configuration(currentConfiguration).apply { setLocale(Locale.forLanguageTag(language.tag)) }
    }
    val resources = remember(context, configuration) { context.createConfigurationContext(configuration).resources }
    CompositionLocalProvider(LocalConfiguration provides configuration, LocalResources provides resources) {
        MaterialTheme(
            colorScheme = if (isSystemInDarkTheme()) Dark else Light,
            shapes = GlassShapes,
            typography = if (language == AppLanguage.English) EnglishType else MyanmarType,
            content = content,
        )
    }
}

@Composable
internal fun PracticeBackdrop(content: @Composable () -> Unit) {
    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        content()
    }
}

@Composable
internal fun panelEdge() = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)

@Composable
internal fun Modifier.frostedSurface(shape: Shape, prominent: Boolean = false): Modifier {
    val colors = MaterialTheme.colorScheme
    val dark = isSystemInDarkTheme()
    val gloss = if (dark) colors.onSurface else colors.surface
    val fill = if (prominent) colors.primaryContainer else colors.surfaceContainerLow
    return clip(shape).drawWithCache {
        val glass = Brush.linearGradient(listOf(
            colors.surface.copy(alpha = if (dark) .92f else .91f),
            fill.copy(alpha = if (dark) .84f else .74f),
        ))
        val reflection = Brush.linearGradient(
            listOf(gloss.copy(alpha = if (dark) .16f else .60f), gloss.copy(alpha = 0f)),
            start = Offset(size.width * .94f, 0f),
            end = Offset(size.width * .52f, size.height * .42f),
        )
        val rim = Stroke(1.dp.toPx())
        onDrawBehind {
            drawRect(glass)
            if (prominent) {
                drawArc(reflection, 93f, 181f, useCenter = false,
                    topLeft = Offset(size.width * .68f, -size.width * .33f),
                    size = Size(size.width * .66f, size.width * .66f), style = rim)
                drawArc(reflection, 93f, 181f, useCenter = false,
                    topLeft = Offset(size.width * .73f, -size.width * .28f),
                    size = Size(size.width * .56f, size.width * .56f), style = rim)
            }
        }
    }.border(BorderStroke(1.dp, Brush.linearGradient(listOf(
        gloss.copy(alpha = if (dark) .28f else .85f),
        colors.outlineVariant.copy(alpha = if (dark) .65f else .80f),
    ))), shape)
}

@Composable
internal fun SecondaryButton(
    onClick: () -> Unit,
    enabled: Boolean = true,
    modifier: Modifier = Modifier,
    contentPadding: PaddingValues = ButtonDefaults.ContentPadding,
    shape: Shape = RoundedCornerShape(22.dp),
    content: @Composable RowScope.() -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier,
        shape = shape,
        border = panelEdge(),
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = colors.surface,
            contentColor = colors.secondary,
        ),
        contentPadding = contentPadding,
        content = content,
    )
}

@Composable
internal fun GlassPanel(
    modifier: Modifier = Modifier,
    prominent: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val shape = if (prominent) MaterialTheme.shapes.extraLarge else MaterialTheme.shapes.large
    val myanmar = usesMyanmarLayout()
    val surface = modifier.fillMaxWidth()
    val fill = if (prominent) surface.frostedSurface(shape, prominent = true)
        else surface.clip(shape).background(colors.surface).border(panelEdge(), shape)
    Column(
        fill.padding(if (prominent) 20.dp else 16.dp),
        verticalArrangement = Arrangement.spacedBy(if (myanmar || prominent) 12.dp else 8.dp),
    ) {
        CompositionLocalProvider(LocalContentColor provides colors.onSurface) { content() }
    }
}
