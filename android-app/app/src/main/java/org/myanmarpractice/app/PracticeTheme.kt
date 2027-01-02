package org.myanmarpractice.app

import android.content.res.Configuration
import androidx.annotation.StringRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.Icon
import androidx.compose.material3.IconToggleButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import java.util.Locale

internal enum class AppLanguage(val tag: String, @get:StringRes val label: Int) {
    Myanmar("my", R.string.language_myanmar),
    English("en", R.string.language_english),
}

@Composable
internal fun usesMyanmarLayout() = LocalConfiguration.current.locales[0]?.language == AppLanguage.Myanmar.tag

internal object ReedPalette {
    val Primary = Color(0xFFF0B90B)
    val PrimaryLight = Color(0xFFFCD535)
    val DarkPrimary = Color(0xFFFCD535)
    val PrimaryPressed = Color(0xFFF0B90B)
    val PrimaryContainer = Color(0xFF352D16)
    val OnPrimary = Color(0xFF0B0E11)
    val OnPrimaryContainer = Color(0xFFFCD535)
    val Background = Color(0xFF0B0E11)
    val Surface = Color(0xFF181A20)
    val SurfaceContainer = Color(0xFF1E2329)
    val SurfaceElevated = Color(0xFF2B3139)
    val SurfaceHighest = Color(0xFF303640)
    val Outline = Color(0xFF363C45)
    val SubtleDivider = Color(0xFF252A31)
    val TextPrimary = Color(0xFFEAECEF)
    val TextSecondary = Color(0xFFB7BDC6)
    val TextMuted = Color(0xFF929AA5)
    val TextDisabled = Color(0xFF565F6B)
    val Success = Color(0xFF0ECB81)
    val SuccessContainer = Color(0xFF102D23)
    val Error = Color(0xFFF6465D)
    val ErrorText = Color(0xFFFF8996)
    val ErrorContainer = Color(0xFF351C23)
    val Warning = Color(0xFFFB923C)
    val WarningContainer = Color(0xFF35251A)
    val Information = Color(0xFF60A5FA)
    val InformationContainer = Color(0xFF18283D)
    val SpecialAchievement = Color(0xFFA78BFA)
    val SpecialContainer = Color(0xFF29213D)
    val PodiumBronze = Color(0xFFE7B28A)
    val PodiumBronzeContainer = Color(0xFF30251F)
    val LightPodiumBronze = Color(0xFF734422)
    val LightPodiumBronzeContainer = Color(0xFFF5E9DF)
    val CanvasLight = Color(0xFFFAFAFA)
    val Paper = Color(0xFFFFFFFF)
    val LightInverseSurface = Color(0xFF2B3139)
    val LightPrimary = Color(0xFF715600)
    val LightPrimaryContainer = Color(0xFFF9E8AB)
    val LightError = Color(0xFFA42139)
    val LightErrorContainer = Color(0xFFFFE1E5)
    val LightSuccess = Color(0xFF075A39)
    val LightSuccessContainer = Color(0xFFDAF5E7)
    val LightWarning = Color(0xFF784018)
    val LightWarningContainer = Color(0xFFFFEBDA)
    val LightInfo = Color(0xFF214F7A)
    val LightInfoContainer = Color(0xFFDEEDFF)
    val LightSpecial = Color(0xFF553684)
    val LightSpecialContainer = Color(0xFFEFE5FF)
}

private fun ColorScheme.withReedFixedColors() = copy(
    primaryFixed = ReedPalette.LightPrimaryContainer,
    primaryFixedDim = ReedPalette.PrimaryLight,
    onPrimaryFixed = ReedPalette.OnPrimary,
    onPrimaryFixedVariant = ReedPalette.PrimaryContainer,
    secondaryFixed = Color(0xFFEAECEF),
    secondaryFixedDim = Color(0xFFCDD1D6),
    onSecondaryFixed = ReedPalette.OnPrimary,
    onSecondaryFixedVariant = ReedPalette.LightInverseSurface,
    tertiaryFixed = ReedPalette.LightWarningContainer,
    tertiaryFixedDim = ReedPalette.Primary,
    onTertiaryFixed = ReedPalette.LightWarning,
    onTertiaryFixedVariant = ReedPalette.OnPrimary,
)

internal val ReedLightColors = lightColorScheme(
    primary = ReedPalette.LightPrimary, onPrimary = ReedPalette.Paper,
    primaryContainer = ReedPalette.LightPrimaryContainer, onPrimaryContainer = ReedPalette.PrimaryContainer,
    inversePrimary = ReedPalette.PrimaryLight,
    secondary = ReedPalette.TextDisabled, onSecondary = ReedPalette.Paper,
    secondaryContainer = Color(0xFFEAECEF), onSecondaryContainer = ReedPalette.LightInverseSurface,
    tertiary = ReedPalette.Primary, onTertiary = ReedPalette.OnPrimary,
    tertiaryContainer = ReedPalette.LightPrimaryContainer, onTertiaryContainer = ReedPalette.PrimaryContainer,
    background = ReedPalette.CanvasLight, onBackground = ReedPalette.OnPrimary,
    surface = ReedPalette.Paper, onSurface = ReedPalette.OnPrimary,
    surfaceVariant = Color(0xFFF5F5F5), onSurfaceVariant = ReedPalette.TextDisabled,
    surfaceDim = Color(0xFFCDD1D6), surfaceBright = ReedPalette.Paper,
    inverseSurface = ReedPalette.LightInverseSurface, inverseOnSurface = ReedPalette.CanvasLight,
    surfaceContainerLowest = ReedPalette.Paper, surfaceContainerLow = ReedPalette.CanvasLight,
    surfaceContainer = Color(0xFFF5F5F5), surfaceContainerHigh = Color(0xFFF0F1F2),
    surfaceContainerHighest = Color(0xFFEAECEF), surfaceTint = ReedPalette.LightPrimary,
    outline = ReedPalette.TextDisabled, outlineVariant = Color(0xFF707A8A), scrim = ReedPalette.OnPrimary,
    error = ReedPalette.LightError, onError = ReedPalette.Paper,
    errorContainer = ReedPalette.LightErrorContainer, onErrorContainer = ReedPalette.LightError,
).withReedFixedColors()

internal val ReedDarkColors = darkColorScheme(
    primary = ReedPalette.DarkPrimary,
    onPrimary = ReedPalette.OnPrimary,
    primaryContainer = ReedPalette.PrimaryContainer,
    onPrimaryContainer = ReedPalette.OnPrimaryContainer,
    inversePrimary = ReedPalette.LightPrimary,
    secondary = ReedPalette.TextSecondary,
    onSecondary = ReedPalette.Background,
    secondaryContainer = ReedPalette.SurfaceElevated,
    onSecondaryContainer = ReedPalette.TextPrimary,
    tertiary = ReedPalette.DarkPrimary,
    onTertiary = ReedPalette.OnPrimary,
    tertiaryContainer = ReedPalette.PrimaryContainer,
    onTertiaryContainer = ReedPalette.OnPrimaryContainer,
    background = ReedPalette.Background,
    onBackground = ReedPalette.TextPrimary,
    surface = ReedPalette.Surface,
    onSurface = ReedPalette.TextPrimary,
    surfaceVariant = ReedPalette.SurfaceContainer,
    onSurfaceVariant = ReedPalette.TextSecondary,
    surfaceDim = ReedPalette.Background,
    surfaceBright = ReedPalette.SurfaceElevated,
    inverseSurface = ReedPalette.TextPrimary,
    inverseOnSurface = ReedPalette.Background,
    surfaceContainerLowest = ReedPalette.Background,
    surfaceContainerLow = ReedPalette.Surface,
    surfaceContainer = ReedPalette.SurfaceContainer,
    surfaceContainerHigh = ReedPalette.SurfaceElevated,
    surfaceContainerHighest = ReedPalette.SurfaceHighest,
    surfaceTint = ReedPalette.DarkPrimary,
    outline = ReedPalette.TextMuted,
    outlineVariant = ReedPalette.Outline,
    scrim = ReedPalette.Background,
    error = ReedPalette.ErrorText,
    onError = ReedPalette.OnPrimary,
    errorContainer = ReedPalette.ErrorContainer,
    onErrorContainer = ReedPalette.ErrorText,
).withReedFixedColors()

internal val ColorScheme.isReedDark: Boolean
    get() = background == ReedPalette.Background

internal object ReedDarkLayers {
    val CanvasTop = Color(0xFF181A20)
    val GlassTop = Color(0xD9363C45)
    val GlassBottom = Color(0xE61E2329)
    val NavigationTop = Color(0xEE2B3139)
    val NavigationBottom = Color(0xF2181A20)
    val Rim = Color(0xFF505863)
    val ControlWell = Color(0xFF0B0E11)

    val canvas = Brush.verticalGradient(0f to CanvasTop, .46f to ReedPalette.Background, 1f to ReedPalette.Background)
    val glass = Brush.verticalGradient(listOf(GlassTop, GlassBottom))
    val glassEdge = Brush.verticalGradient(listOf(Rim, ReedPalette.SubtleDivider))
    val controlEdge = Brush.verticalGradient(listOf(ReedPalette.Background, Rim))
}

private val StudyShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(24.dp),
)

@Composable
internal fun PracticeTheme(
    language: AppLanguage,
    appText: AppText = AppText(),
    notes: List<NoteUpdate> = emptyList(),
    customNoteSubjects: List<CustomNoteSubject> = emptyList(),
    builtinNoteSections: Map<String, List<CustomNoteSection>> = emptyMap(),
    selectLanguage: (AppLanguage) -> Unit = {},
    dark: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    val context = LocalContext.current
    val currentConfiguration = LocalConfiguration.current
    val configuration = remember(currentConfiguration, language) {
        Configuration(currentConfiguration).apply { setLocale(Locale.forLanguageTag(language.tag)) }
    }
    val resources = remember(context, configuration) { context.createConfigurationContext(configuration).resources }
    CompositionLocalProvider(
        LocalConfiguration provides configuration,
        LocalResources provides resources,
        LocalAppText provides appText,
        LocalStudyNotes provides notes,
        LocalCustomNoteSubjects provides customNoteSubjects,
        LocalBuiltinNoteSections provides builtinNoteSections,
        LocalSelectLanguage provides selectLanguage,
        LocalStudyColors provides if (dark) DarkStudyColors else LightStudyColors,
    ) {
        MaterialTheme(
            colorScheme = if (dark) ReedDarkColors else ReedLightColors,
            shapes = StudyShapes,
            typography = if (language == AppLanguage.English) ReedEnglishType else ReedMyanmarType,
            content = content,
        )
    }
}

@Composable
internal fun ThemeToggle(onToggle: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val dark = colors.isReedDark
    val label = stringResource(R.string.dark_mode)
    IconToggleButton(
        checked = dark,
        onCheckedChange = { onToggle() },
        modifier = Modifier.semantics { contentDescription = label },
    ) {
        val inset = if (dark) Modifier.size(36.dp)
            .background(ReedDarkLayers.ControlWell, CircleShape)
            .border(1.dp, ReedDarkLayers.controlEdge, CircleShape) else Modifier
        Box(inset, contentAlignment = Alignment.Center) {
            Icon(
                painterResource(if (dark) R.drawable.ic_theme_sun else R.drawable.ic_theme_moon),
                contentDescription = null,
                tint = colors.primary,
            )
        }
    }
}

@Composable
internal fun PracticeBackdrop(content: @Composable () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val backdrop = if (colors.isReedDark) Modifier.background(ReedDarkLayers.canvas)
        else Modifier.background(colors.background)
    Box(Modifier.fillMaxSize().then(backdrop)) { content() }
}

@Composable
internal fun panelEdge() = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)

@Composable
internal fun Modifier.tonalSurface(shape: Shape, prominent: Boolean = false): Modifier {
    val colors = MaterialTheme.colorScheme
    return clip(shape).background(if (prominent) colors.surfaceContainerHigh else colors.surface)
}

@Composable
internal fun SecondaryButton(
    onClick: () -> Unit,
    enabled: Boolean = true,
    modifier: Modifier = Modifier,
    contentPadding: PaddingValues = ButtonDefaults.ContentPadding,
    shape: Shape = MaterialTheme.shapes.small,
    content: @Composable RowScope.() -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = ReedLayout.touch),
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
internal fun TonalPanel(
    modifier: Modifier = Modifier,
    prominent: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val shape = if (prominent) MaterialTheme.shapes.large else MaterialTheme.shapes.medium
    val myanmar = usesMyanmarLayout()
    val surface = modifier.fillMaxWidth()
    val fill = surface.tonalSurface(shape, prominent)
    Column(
        fill.padding(if (prominent) ReedLayout.inset else ReedLayout.cardPadding),
        verticalArrangement = Arrangement.spacedBy(if (myanmar || prominent) ReedLayout.groupGap else ReedLayout.gap),
    ) {
        CompositionLocalProvider(LocalContentColor provides colors.onSurface) { content() }
    }
}


internal object ReedLayout {
    val inset = 20.dp
    val cardPadding = 16.dp
    val gap = 8.dp
    val groupGap = 12.dp
    val sectionGap = 24.dp
    val wideInset = 32.dp
    val touch = 48.dp
    val actionHeight = 52.dp
}

internal object ReedMotion {
    const val press = 120
    const val selection = 180
    const val progress = 240
    const val navigation = 260
}
