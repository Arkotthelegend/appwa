package org.myanmarpractice.app

import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalConfiguration
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

internal val yangonZone = ZoneId.of("Asia/Yangon")
private val calendarDate = DateTimeFormatter.ofPattern("dd MMM yyyy").withZone(yangonZone)
private val wallClock = DateTimeFormatter.ofPattern("h:mm a", Locale.US).withZone(yangonZone)

internal fun formatYangonTime(iso: String): String = wallClock.format(Instant.parse(iso))

// Keep the month localized while showing the same AM/PM clock in both languages.
internal fun formatYangonDateTime(iso: String, locale: Locale): String {
    val instant = Instant.parse(iso)
    return "${calendarDate.withLocale(locale).format(instant)}, ${wallClock.format(instant)}"
}

@Composable
internal fun displayDate(date: String) = formatYangonDateTime(date, LocalConfiguration.current.locales[0])
