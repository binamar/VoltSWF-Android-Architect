package org.voltswf.emulator.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import org.voltswf.emulator.model.GameEntry
import org.voltswf.emulator.storage.SaveStateManager
import java.io.File

@Composable
fun SaveManagerScreen(
    games: List<GameEntry>,
    saveStateManager: SaveStateManager,
    modifier: Modifier = Modifier
) {
    val ctx = LocalContext.current
    var status by remember { mutableStateOf("") }

    Column(modifier = modifier.fillMaxSize().padding(16.dp)) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("SharedObject (.sol) & Snapshots", style = MaterialTheme.typography.titleLarge)
            Button(onClick = {
                val out = File(ctx.cacheDir, "exports/voltswf_saves_backup.zip").apply { parentFile?.mkdirs() }
                saveStateManager.backupAllToZip(out)
                status = "Backup saved: ${out.name}"
            }) { Text("Backup All") }
        }
        if (status.isNotEmpty()) {
            Spacer(Modifier.height(6.dp))
            Text(status, style = MaterialTheme.typography.bodySmall)
        }
        Spacer(Modifier.height(12.dp))
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(games, key = { it.id }) { g ->
                val saves = remember(g.id) { saveStateManager.listGameSaves(g.id) }
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Text(g.title, style = MaterialTheme.typography.titleMedium)
                        Text("${saves.size} save object(s) stored offline", style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}
