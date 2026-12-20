package org.voltswf.emulator.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import org.voltswf.emulator.model.ConsoleLogEntry
import org.voltswf.emulator.model.DebugTelemetry

@Composable
fun DebugOverlayHud(
    visible: Boolean,
    telemetry: DebugTelemetry,
    logs: List<ConsoleLogEntry>,
    crashBanner: String?,
    onToggleHud: () -> Unit,
    onSaveState: () -> Unit,
    onLoadState: () -> Unit,
    onExit: () -> Unit
) {
    var showConsole by remember { mutableStateOf(false) }

    Box(modifier = Modifier.fillMaxSize().padding(12.dp)) {
        if (visible) {
            Row(
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .background(Color(0xC00B0E14), RoundedCornerShape(8.dp))
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text("${"%.1f".format(telemetry.fps)} FPS", color = Color(0xFFF59E0B))
                Text("${"%.2f".format(telemetry.frameTimeMs)} ms", color = Color.White)
                Text("${"%.0f".format(telemetry.ramMb)} MB", color = Color.LightGray)
                Text(telemetry.avmVersion, color = Color.LightGray)
                Text(telemetry.backendActive, color = Color.LightGray)
            }
        }

        Row(
            modifier = Modifier.align(Alignment.TopEnd),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            TextButton(onClick = onSaveState) { Text("Save") }
            TextButton(onClick = onLoadState) { Text("Load") }
            TextButton(onClick = { showConsole = !showConsole }) { Text("Log") }
            TextButton(onClick = onToggleHud) { Text("HUD") }
            TextButton(onClick = onExit) { Text("Exit") }
        }

        if (showConsole) {
            LazyColumn(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .height(140.dp)
                    .background(Color(0xE60B0E14), RoundedCornerShape(8.dp))
                    .padding(8.dp)
            ) {
                items(logs) { log ->
                    Text("[${log.level}] ${log.source}: ${log.message}", color = Color(0xFFCBD5E1))
                }
            }
        }

        if (crashBanner != null) {
            AlertDialog(
                onDismissRequest = onExit,
                title = { Text("Runtime Recovery") },
                text = { Text(crashBanner) },
                confirmButton = { Button(onClick = onExit) { Text("Return to Library") } }
            )
        }
    }
}
