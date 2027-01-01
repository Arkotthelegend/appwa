package org.myanmarpractice.app

import androidx.compose.material3.Typography
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

@OptIn(ExperimentalTextApi::class)
private fun readingFamily(resource: Int) = FontFamily(
    listOf(FontWeight.Normal, FontWeight.Medium, FontWeight.SemiBold, FontWeight.Bold).map { weight ->
        Font(resource, weight = weight, variationSettings = FontVariation.Settings(FontVariation.weight(weight.weight)))
    },
)

private fun readingType(family: FontFamily, myanmar: Boolean): Typography {
    fun style(size: Int, height: Int, weight: FontWeight = FontWeight.Normal, numeric: Boolean = false) = TextStyle(
        fontFamily = family,
        fontSize = size.sp,
        lineHeight = (if (myanmar) maxOf(height, size * 2) else maxOf(height, (size * 1.55f).toInt())).sp,
        fontWeight = weight,
        fontFeatureSettings = if (numeric) "tnum" else null,
        platformStyle = PlatformTextStyle(includeFontPadding = true),
    )
    return Typography(
        displayLarge = style(36, 44, FontWeight.Bold, numeric = true),
        displayMedium = style(32, 40, FontWeight.Bold, numeric = true),
        displaySmall = style(32, 40, FontWeight.Bold, numeric = true),
        headlineLarge = style(28, 36, FontWeight.SemiBold),
        headlineMedium = style(26, 34, FontWeight.SemiBold),
        headlineSmall = style(24, 32, FontWeight.SemiBold),
        titleLarge = style(20, 28, FontWeight.SemiBold),
        titleMedium = style(16, 24, FontWeight.Medium),
        titleSmall = style(14, 22, FontWeight.SemiBold),
        bodyLarge = style(16, 25),
        bodyMedium = style(14, 22),
        bodySmall = style(13, 20),
        labelLarge = style(14, 22, FontWeight.Medium),
        labelMedium = style(13, 20, FontWeight.Medium),
        labelSmall = style(12, 18, FontWeight.Medium),
    )
}

internal val ReedEnglishType = readingType(readingFamily(R.font.inter), myanmar = false)
internal val ReedMyanmarType = readingType(readingFamily(R.font.noto_sans_myanmar), myanmar = true)
