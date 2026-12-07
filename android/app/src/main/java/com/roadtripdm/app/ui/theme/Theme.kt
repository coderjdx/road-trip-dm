package com.roadtripdm.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val Obsidian = Color(0xFF090B10)
val SlateCard = Color(0xFF121620)
val LanternGold = Color(0xFFF59E0B)
val EmeraldMic = Color(0xFF10B981)
val ArcaneViolet = Color(0xFF8B5CF6)
val CrimsonRx = Color(0xFFEF4444)

private val RoadTripDarkColors = darkColorScheme(
    primary = LanternGold,
    secondary = EmeraldMic,
    tertiary = ArcaneViolet,
    background = Obsidian,
    surface = SlateCard,
    onPrimary = Color(0xFF090B10),
    onBackground = Color(0xFFF1F5F9),
    onSurface = Color(0xFFF1F5F9),
    error = CrimsonRx
)

@Composable
fun RoadTripTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = RoadTripDarkColors,
        content = content
    )
}
