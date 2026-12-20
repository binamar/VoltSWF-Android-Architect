package org.voltswf.emulator.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val VoltDarkColors = darkColorScheme(
    primary = Color(0xFFD97706),
    onPrimary = Color(0xFF0B0E14),
    background = Color(0xFF0B0E14),
    surface = Color(0xFF111620),
    surfaceVariant = Color(0xFF171D29),
    onBackground = Color(0xFFE6EAF2),
    onSurface = Color(0xFFE6EAF2),
    outline = Color(0xFF232B3A)
)

@Composable
fun VoltSwfTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = VoltDarkColors, content = content)
}
