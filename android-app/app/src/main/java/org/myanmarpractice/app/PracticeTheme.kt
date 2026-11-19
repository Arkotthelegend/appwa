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
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.Icon
import androidx.compose.material3.IconToggleButton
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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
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

internal object ReedPalette {
    val CanvasLight = Color(0xFFF8FAFC)
    val Paper = Color(0xFFFFFFFF)
    val PrimaryBlue = Color(0xFF1E40AF)
    val Slate = Color(0xFF475569)
    val Amber = Color(0xFFF59E0B)

    val CanvasDark = Color(0xFF0F172A)
    val Ink = CanvasDark
    val SlateDark = Color(0xFF334155)
    val BlueDeep = Color(0xFF172554)
    val BlueBright = Color(0xFF2563EB)
    val BlueLight = Color(0xFFBFDBFE)
    val BlueMist = Color(0xFFDBEAFE)
    val AmberLight = Color(0xFFFDE68A)
    val AmberInk = Color(0xFF451A03)
    val AmberContainerLight = Color(0xFFFEF3C7)
    val AmberContainerDark = Color(0xFF5C3308)
}

private fun ColorScheme.withReedFixedColors() = copy(
    primaryFixed = ReedPalette.BlueMist,
    primaryFixedDim = ReedPalette.BlueLight,
    onPrimaryFixed = ReedPalette.Ink,
    onPrimaryFixedVariant = ReedPalette.BlueDeep,
    secondaryFixed = Color(0xFFE2E8F0),
    secondaryFixedDim = Color(0xFFCBD5E1),
    onSecondaryFixed = ReedPalette.Ink,
    onSecondaryFixedVariant = ReedPalette.SlateDark,
    tertiaryFixed = ReedPalette.AmberContainerLight,
    tertiaryFixedDim = ReedPalette.Amber,
    onTertiaryFixed = ReedPalette.AmberInk,
    onTertiaryFixedVariant = ReedPalette.AmberInk,
)

internal val ReedLightColors = lightColorScheme(
    primary = ReedPalette.PrimaryBlue, onPrimary = ReedPalette.Paper,
    primaryContainer = ReedPalette.BlueMist, onPrimaryContainer = ReedPalette.BlueDeep,
    inversePrimary = ReedPalette.BlueLight,
    secondary = ReedPalette.Slate, onSecondary = ReedPalette.Paper,
    secondaryContainer = Color(0xFFE2E8F0), onSecondaryContainer = ReedPalette.SlateDark,
    tertiary = ReedPalette.Amber, onTertiary = ReedPalette.AmberInk,
    tertiaryContainer = ReedPalette.AmberContainerLight, onTertiaryContainer = ReedPalette.AmberInk,
    background = ReedPalette.CanvasLight, onBackground = ReedPalette.Ink,
    surface = ReedPalette.Paper, onSurface = ReedPalette.Ink,
    surfaceVariant = Color(0xFFF1F5F9), onSurfaceVariant = ReedPalette.Slate,
    surfaceDim = Color(0xFFCBD5E1), surfaceBright = ReedPalette.Paper,
    inverseSurface = ReedPalette.SlateDark, inverseOnSurface = ReedPalette.CanvasLight,
    surfaceContainerLowest = ReedPalette.Paper, surfaceContainerLow = ReedPalette.CanvasLight,
    surfaceContainer = Color(0xFFF1F5F9), surfaceContainerHigh = Color(0xFFE8EEF5),
    surfaceContainerHighest = Color(0xFFE2E8F0), surfaceTint = ReedPalette.PrimaryBlue,
    outline = ReedPalette.Slate, outlineVariant = Color(0xFF64748B), scrim = ReedPalette.Ink,
    error = Color(0xFF92400E), onError = ReedPalette.Paper,
    errorContainer = Color(0xFFFDE8BC), onErrorContainer = Color(0xFF78350F),
).withReedFixedColors()

internal val ReedDarkColors = darkColorScheme(
    primary = ReedPalette.BlueLight, onPrimary = ReedPalette.BlueDeep,
    primaryContainer = ReedPalette.PrimaryBlue, onPrimaryContainer = ReedPalette.CanvasLight,
    inversePrimary = ReedPalette.PrimaryBlue,
    secondary = Color(0xFFCBD5E1), onSecondary = ReedPalette.SlateDark,
    secondaryContainer = ReedPalette.SlateDark, onSecondaryContainer = Color(0xFFE2E8F0),
    tertiary = ReedPalette.Amber, onTertiary = ReedPalette.AmberInk,
    tertiaryContainer = ReedPalette.AmberContainerDark, onTertiaryContainer = ReedPalette.AmberLight,
    background = ReedPalette.CanvasDark, onBackground = ReedPalette.CanvasLight,
    surface = Color(0xFF182236), onSurface = ReedPalette.CanvasLight,
    surfaceVariant = ReedPalette.SlateDark, onSurfaceVariant = Color(0xFFCBD5E1),
    surfaceDim = ReedPalette.CanvasDark, surfaceBright = Color(0xFF3D4B60),
    inverseSurface = ReedPalette.CanvasLight, inverseOnSurface = ReedPalette.Ink,
    surfaceContainerLowest = Color(0xFF020617), surfaceContainerLow = Color(0xFF141E30),
    surfaceContainer = Color(0xFF1E293B), surfaceContainerHigh = Color(0xFF29364A),
    surfaceContainerHighest = ReedPalette.SlateDark, surfaceTint = ReedPalette.BlueLight,
    outline = Color(0xFF94A3B8), outlineVariant = Color(0xFF526176), scrim = Color(0xFF020617),
    error = Color(0xFFFCD388), onError = ReedPalette.AmberInk,
    errorContainer = Color(0xFF713F12), onErrorContainer = Color(0xFFFEE9B8),
).withReedFixedColors()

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
internal fun PracticeTheme(
    language: AppLanguage,
    dark: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    val context = LocalContext.current
    val currentConfiguration = LocalConfiguration.current
    val configuration = remember(currentConfiguration, language) {
        Configuration(currentConfiguration).apply { setLocale(Locale.forLanguageTag(language.tag)) }
    }
    val resources = remember(context, configuration) { context.createConfigurationContext(configuration).resources }
    CompositionLocalProvider(LocalConfiguration provides configuration, LocalResources provides resources) {
        MaterialTheme(
            colorScheme = if (dark) ReedDarkColors else ReedLightColors,
            shapes = GlassShapes,
            typography = if (language == AppLanguage.English) EnglishType else MyanmarType,
            content = content,
        )
    }
}

@Composable
internal fun ThemeToggle(onToggle: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val label = stringResource(R.string.dark_mode)
    IconToggleButton(
        checked = dark,
        onCheckedChange = { onToggle() },
        modifier = Modifier.semantics { contentDescription = label },
    ) {
        Icon(
            painterResource(if (dark) R.drawable.ic_theme_sun else R.drawable.ic_theme_moon),
            contentDescription = null,
            tint = colors.primary,
        )
    }
}

@Composable
internal fun PracticeBackdrop(content: @Composable () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    Box(Modifier.fillMaxSize().drawWithCache {
        onDrawBehind {
            if (dark) {
                val wash = Brush.radialGradient(
                    listOf(colors.secondaryContainer.copy(alpha = .55f), colors.background.copy(alpha = 0f)),
                    center = Offset(size.width * .88f, 0f), radius = size.width.coerceAtLeast(1f),
                )
                drawRect(colors.background)
                drawRect(wash)
            } else {
                // Calmer, soothing tinted slate canvas base - prevents bright screen glare
                val canvasBase = Color(0xFFDFE6ED)
                drawRect(canvasBase)
                val liquidBlue = Brush.radialGradient(
                    listOf(Color(0xFF38BDF8).copy(alpha = 0.32f), Color(0xFF60A5FA).copy(alpha = 0.16f), Color.Transparent),
                    center = Offset(size.width * 0.92f, size.height * 0.06f),
                    radius = size.width * 1.15f,
                )
                drawRect(liquidBlue)
                val liquidIndigo = Brush.radialGradient(
                    listOf(Color(0xFF818CF8).copy(alpha = 0.24f), Color(0xFFA5B4FC).copy(alpha = 0.12f), Color.Transparent),
                    center = Offset(size.width * 0.05f, size.height * 0.46f),
                    radius = size.width * 1.0f,
                )
                drawRect(liquidIndigo)
                val liquidAmber = Brush.radialGradient(
                    listOf(ReedPalette.Amber.copy(alpha = 0.18f), Color(0xFFFCD34D).copy(alpha = 0.08f), Color.Transparent),
                    center = Offset(size.width * 0.88f, size.height * 0.90f),
                    radius = size.width * 0.85f,
                )
                drawRect(liquidAmber)
            }
        }
    }) {
        content()
    }
}

@Composable
internal fun panelEdge(): BorderStroke {
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    return if (dark) {
        BorderStroke(1.dp, colors.outlineVariant)
    } else {
        BorderStroke(
            1.2.dp,
            Brush.linearGradient(
                listOf(
                    Color.White.copy(alpha = 0.95f),
                    Color(0xFFBFDBFE).copy(alpha = 0.60f),
                    Color(0xFF94A3B8).copy(alpha = 0.35f),
                    Color.White.copy(alpha = 0.85f),
                ),
                start = Offset(0f, 0f),
                end = Offset(400f, 600f),
            ),
        )
    }
}

@Composable
internal fun Modifier.frostedSurface(shape: Shape, prominent: Boolean = false): Modifier {
    val colors = MaterialTheme.colorScheme
    val dark = colors.background == ReedPalette.CanvasDark
    val gloss = if (dark) colors.onSurface else colors.surface
    val fill = if (prominent) colors.primaryContainer else colors.surfaceContainerLow
    val edge = if (dark) {
        BorderStroke(1.dp, Brush.linearGradient(listOf(
            gloss.copy(alpha = .28f),
            colors.outlineVariant.copy(alpha = .65f),
        )))
    } else {
        BorderStroke(1.2.dp, Brush.linearGradient(
            listOf(
                Color.White.copy(alpha = 0.95f),
                if (prominent) ReedPalette.BlueLight.copy(alpha = 0.80f) else Color(0xFFBFDBFE).copy(alpha = 0.60f),
                Color(0xFF94A3B8).copy(alpha = 0.35f),
                Color.White.copy(alpha = 0.85f),
            ),
            start = Offset(0f, 0f),
            end = Offset(400f, 600f),
        ))
    }
    val shadowModifier = if (!dark) {
        Modifier.shadow(
            elevation = if (prominent) 16.dp else 12.dp,
            shape = shape,
            clip = false,
            ambientColor = Color(0x480F2544),
            spotColor = Color(0x600F2544),
        )
    } else Modifier

    return this.then(shadowModifier).clip(shape).drawWithCache {
        val glass = if (dark) {
            Brush.linearGradient(listOf(
                colors.surface.copy(alpha = .92f),
                fill.copy(alpha = .84f),
            ))
        } else {
            if (prominent) {
                Brush.linearGradient(
                    listOf(
                        Color.White.copy(alpha = 0.90f),
                        ReedPalette.BlueMist.copy(alpha = 0.82f),
                        Color(0xFFE0EDFF).copy(alpha = 0.75f),
                    ),
                    start = Offset(0f, 0f),
                    end = Offset(size.width * 0.85f, size.height),
                )
            } else {
                Brush.linearGradient(
                    listOf(
                        Color.White.copy(alpha = 0.88f),
                        Color(0xFFF8FAFC).copy(alpha = 0.78f),
                        Color(0xFFEDF2F7).copy(alpha = 0.70f),
                    ),
                    start = Offset(0f, 0f),
                    end = Offset(size.width * 0.85f, size.height),
                )
            }
        }
        val reflection = Brush.linearGradient(
            listOf(gloss.copy(alpha = if (dark) .16f else .75f), gloss.copy(alpha = 0f)),
            start = Offset(size.width * .94f, 0f),
            end = Offset(size.width * .52f, size.height * .42f),
        )
        val specularTop = Brush.horizontalGradient(
            listOf(
                Color.White.copy(alpha = 0.20f),
                Color.White.copy(alpha = 0.95f),
                Color.White.copy(alpha = 0.35f),
            )
        )
        val rim = Stroke(1.dp.toPx())
        val specularStroke = 1.2.dp.toPx()
        onDrawBehind {
            drawRect(glass)
            if (dark) {
                if (prominent) {
                    drawArc(reflection, 93f, 181f, useCenter = false,
                        topLeft = Offset(size.width * .68f, -size.width * .33f),
                        size = Size(size.width * .66f, size.width * .66f), style = rim)
                    drawArc(reflection, 93f, 181f, useCenter = false,
                        topLeft = Offset(size.width * .73f, -size.width * .28f),
                        size = Size(size.width * .56f, size.width * .56f), style = rim)
                }
            } else {
                drawLine(
                    brush = specularTop,
                    start = Offset(size.width * 0.08f, 1.dp.toPx()),
                    end = Offset(size.width * 0.92f, 1.dp.toPx()),
                    strokeWidth = specularStroke,
                    cap = StrokeCap.Round,
                )
                drawArc(reflection, 93f, 181f, useCenter = false,
                    topLeft = Offset(size.width * .65f, -size.width * .35f),
                    size = Size(size.width * .68f, size.width * .68f), style = rim)
                if (prominent) {
                    drawArc(reflection, 93f, 181f, useCenter = false,
                        topLeft = Offset(size.width * .70f, -size.width * .30f),
                        size = Size(size.width * .58f, size.width * .58f), style = rim)
                }
            }
        }
    }.border(edge, shape)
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
    val dark = colors.background == ReedPalette.CanvasDark
    val buttonModifier = if (!dark) {
        modifier.shadow(
            elevation = 4.dp,
            shape = shape,
            clip = false,
            ambientColor = Color(0x300F2544),
            spotColor = Color(0x400F2544),
        )
    } else modifier
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = buttonModifier,
        shape = shape,
        border = panelEdge(),
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = if (dark) colors.surface else Color.White.copy(alpha = 0.85f),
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
        else surface.frostedSurface(shape)
    Column(
        fill.padding(if (prominent) 20.dp else 16.dp),
        verticalArrangement = Arrangement.spacedBy(if (myanmar || prominent) 12.dp else 8.dp),
    ) {
        CompositionLocalProvider(LocalContentColor provides colors.onSurface) { content() }
    }
}
