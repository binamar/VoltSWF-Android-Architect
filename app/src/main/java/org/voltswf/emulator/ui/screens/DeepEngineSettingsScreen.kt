package org.voltswf.emulator.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.voltswf.emulator.model.EngineConfig

@Composable
fun DeepEngineSettingsScreen(
    config: EngineConfig,
    modifier: Modifier = Modifier,
    onConfigChange: (EngineConfig) -> Unit
) {
    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("Deep Engine Settings", style = MaterialTheme.typography.headlineSmall)

        // Preset selector row
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { onConfigChange(EngineConfig.maxPerformance()) }) { Text("Max Perf") }
            OutlinedButton(onClick = { onConfigChange(EngineConfig.maxCompatibility()) }) { Text("Max Compat") }
            OutlinedButton(onClick = { onConfigChange(EngineConfig.batterySaver()) }) { Text("Battery") }
        }

        HorizontalDivider()
        Text("Graphics Backend: ${config.graphicsBackend.uppercase()}")
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("vulkan", "gles32", "gles20", "software").forEach { b ->
                FilterChip(
                    selected = config.graphicsBackend == b,
                    onClick = { onConfigChange(config.copy(profile = "custom", graphicsBackend = b)) },
                    label = { Text(b.uppercase()) }
                )
            }
        }

        Text("Resolution Scale: ${"%.2f".format(config.resolutionScale)}x")
        Slider(
            value = config.resolutionScale,
            onValueChange = { onConfigChange(config.copy(profile = "custom", resolutionScale = it)) },
            valueRange = 0.5f..4.0f
        )

        Text("Speed Multiplier: ${"%.2f".format(config.speedMultiplier)}x")
        Slider(
            value = config.speedMultiplier,
            onValueChange = { onConfigChange(config.copy(profile = "custom", speedMultiplier = it)) },
            valueRange = 0.25f..5.0f
        )

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("VSync")
            Switch(
                checked = config.vsyncEnabled,
                onCheckedChange = { onConfigChange(config.copy(profile = "custom", vsyncEnabled = it)) }
            )
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Multi-threading (Affinity ${config.cpuCoreAffinityMask})")
            Switch(
                checked = config.multiThreadingEnabled,
                onCheckedChange = { onConfigChange(config.copy(profile = "custom", multiThreadingEnabled = it)) }
            )
        }

        Text("Audio Backend: ${config.audioBackend.uppercase()} · ${config.sampleRateHz} Hz · ${config.bufferSizeFrames} frames")
        Slider(
            value = config.bufferSizeFrames.toFloat(),
            onValueChange = { onConfigChange(config.copy(profile = "custom", bufferSizeFrames = it.toInt())) },
            valueRange = 64f..2048f
        )
    }
}
