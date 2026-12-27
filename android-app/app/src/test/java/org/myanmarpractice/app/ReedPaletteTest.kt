package org.myanmarpractice.app

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.luminance
import org.junit.Assert.assertTrue
import org.junit.Test

class ReedPaletteTest {
    @Test fun textAndStatusTonesStayReadableInBothThemes() {
        for ((mode, colors) in listOf("light" to ReedLightColors, "dark" to ReedDarkColors)) {
            val textPairs = listOf(
                "primary button" to (colors.onPrimary to colors.primary),
                "selected control" to (colors.onPrimaryContainer to colors.primaryContainer),
                "secondary button" to (colors.onSecondary to colors.secondary),
                "secondary panel" to (colors.onSecondaryContainer to colors.secondaryContainer),
                "gold action" to (colors.onTertiary to colors.tertiary),
                "gold panel" to (colors.onTertiaryContainer to colors.tertiaryContainer),
                "page" to (colors.onBackground to colors.background),
                "card" to (colors.onSurface to colors.surface),
                "muted text" to (colors.onSurfaceVariant to colors.surfaceContainerHighest),
                "dialog error" to (colors.error to colors.surfaceContainerHigh),
                "error banner" to (colors.onErrorContainer to colors.errorContainer),
                "error action" to (colors.onError to colors.error),
                "inverse notification" to (colors.inverseOnSurface to colors.inverseSurface),
                "fixed primary" to (colors.onPrimaryFixedVariant to colors.primaryFixedDim),
                "fixed secondary" to (colors.onSecondaryFixedVariant to colors.secondaryFixedDim),
                "fixed gold" to (colors.onTertiaryFixedVariant to colors.tertiaryFixedDim),
            )
            for ((label, pair) in textPairs) {
                assertContrast("$mode $label", pair.first, pair.second, 4.5f)
            }
            for (tone in StudyTone.entries) {
                val (fill, ink) = tone.colors(colors)
                assertContrast("$mode $tone", ink, fill, 4.5f)
            }
            assertContrast("$mode field outline", colors.outline, colors.surfaceContainerHigh, 3f)
            assertContrast("$mode selected track", colors.primary, colors.secondaryContainer, 3f)
        }
    }

    @Test fun lightCardBordersStandOutAgainstPaperAndCanvas() {
        val colors = ReedLightColors
        val tintedCanvas = colors.secondaryContainer.copy(alpha = .55f).compositeOver(colors.background)
        for (fill in listOf(colors.surface, colors.background, tintedCanvas)) {
            assertContrast("light card border", colors.outlineVariant, fill, 3f)
        }
    }

    @Test fun illustrationSurfacesAndExamTimerKeepTheirTextContrast() {
        assertContrast("pressed action", ReedPalette.OnPrimary, ReedPalette.PrimaryPressed, 4.5f)
        assertContrast("urgent exam timer", ReedPalette.Warning, ReedPalette.WarningContainer, 4.5f)
        assertContrast("notification badge", NotificationBadgeInk, NotificationBadgeFill, 4.5f)
    }

    @Test fun studyBannerAdaptsToLightAndDarkThemesWithContrast() {
        for ((mode, colors) in listOf("light" to ReedLightColors, "dark" to ReedDarkColors)) {
            for (primary in listOf(true, false)) {
                val banner = colors.studyBannerColors(primary)
                val startFill = if (banner.glass) banner.gradientStart.compositeOver(ReedDarkLayers.CanvasTop) else banner.gradientStart
                val endFill = if (banner.glass) banner.gradientEnd.compositeOver(colors.background) else banner.gradientEnd
                val label = "$mode banner primary=$primary"
                if (mode == "light") {
                    assertTrue("$label start should be light", startFill.luminance() > 0.7f)
                    assertTrue("$label end should be light", endFill.luminance() > 0.7f)
                } else {
                    assertTrue("$label start should be dark", startFill.luminance() < 0.25f)
                    assertTrue("$label end should be dark", endFill.luminance() < 0.1f)
                }
                assertContrast("$label ink start", banner.ink, startFill, 4.5f)
                assertContrast("$label ink end", banner.ink, endFill, 4.5f)
                assertContrast("$label tint start", banner.tint, startFill, 4.5f)
                assertContrast("$label tint end", banner.tint, endFill, 4.5f)
            }
        }
    }

    @Test fun darkGlassKeepsLegibleTextAcrossTheCanvas() {
        val colors = ReedDarkColors
        for (canvas in listOf(ReedDarkLayers.CanvasTop, colors.background)) {
            for (layer in listOf(ReedDarkLayers.GlassTop, ReedDarkLayers.GlassBottom)) {
                val fill = layer.compositeOver(canvas)
                assertContrast("featured heading", colors.onSurface, fill, 4.5f)
                assertContrast("featured caption", colors.onSurfaceVariant, fill, 4.5f)
            }
            for (layer in listOf(ReedDarkLayers.NavigationTop, ReedDarkLayers.NavigationBottom)) {
                val fill = layer.compositeOver(canvas)
                assertContrast("navigation label", colors.onSurfaceVariant, fill, 4.5f)
                assertContrast("selected navigation label", colors.primary, fill, 4.5f)
            }
        }
        assertContrast("theme toggle icon", colors.primary, ReedDarkLayers.ControlWell, 3f)
    }

    @Test fun todayCardsAndGoldHeaderBadgesKeepContrastInBothThemes() {
        for ((mode, colors) in listOf("light" to ReedLightColors, "dark" to ReedDarkColors)) {
            val tinted = colors.todayCardWash().compositeOver(colors.surface)
            assertContrast("$mode today card heading", colors.onSurface, tinted, 4.5f)
            assertContrast("$mode today stats link", colors.primary, tinted, 4.5f)
        }
        for (tone in listOf(StudyTone.Warning, StudyTone.Success)) {
            val badge = DarkStudyColors.getValue(tone)
            assertContrast("gold header $tone badge text", badge.ink, badge.fill, 4.5f)
            for (header in listOf(ReedLightColors.primaryFixed, ReedLightColors.primaryFixedDim)) {
                assertContrast("gold header $tone pill", badge.fill, header, 3f)
            }
        }
    }

    @Test fun buyPremiumCardAdaptsToLightAndDarkThemesWithContrast() {
        val light = ReedLightColors.buyPremiumCardColors()
        val dark = ReedDarkColors.buyPremiumCardColors()
        assertTrue("light card gradient should use a light surface", light.gradientStart.luminance() > 0.7f)
        assertTrue("dark card gradient should use a dark surface", dark.gradientStart.luminance() < 0.1f)
        for ((mode, card) in listOf("light" to light, "dark" to dark)) {
            assertContrast("$mode premium card title start", card.title, card.gradientStart, 4.5f)
            assertContrast("$mode premium card title end", card.title, card.gradientEnd, 4.5f)
            assertContrast("$mode premium card body start", card.body, card.gradientStart, 4.5f)
            assertContrast("$mode premium card body end", card.body, card.gradientEnd, 4.5f)
            assertContrast("$mode premium card action", card.actionContent, card.actionContainer, 4.5f)
        }
    }

    @Test fun chooseSubjectCardAdaptsToLightAndDarkThemesWithContrast() {
        val light = ReedLightColors.chooseSubjectCardColors()
        val dark = ReedDarkColors.chooseSubjectCardColors()
        assertTrue("light card gradient should use a light surface", light.gradientStart.luminance() > 0.7f)
        assertTrue("dark card gradient should use a dark surface", dark.gradientStart.luminance() < 0.1f)
        for ((mode, card) in listOf("light" to light, "dark" to dark)) {
            assertContrast("$mode choose subject title start", card.title, card.gradientStart, 4.5f)
            assertContrast("$mode choose subject title end", card.title, card.gradientEnd, 4.5f)
            assertContrast("$mode choose subject pill", card.pillContent, card.pillContainer, 4.5f)
        }
    }

    private fun assertContrast(label: String, ink: Color, fill: Color, threshold: Float) {
        val first = ink.luminance()
        val second = fill.luminance()
        val ratio = (maxOf(first, second) + .05f) / (minOf(first, second) + .05f)
        assertTrue("$label contrast is $ratio, expected $threshold", ratio >= threshold)
    }
}
