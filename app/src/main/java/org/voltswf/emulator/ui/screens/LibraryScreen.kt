package org.voltswf.emulator.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.voltswf.emulator.model.GameEntry

@Composable
fun LibraryScreen(
    games: List<GameEntry>,
    modifier: Modifier = Modifier,
    onScanFolder: () -> Unit,
    onOpenSingleFile: () -> Unit,
    onLaunchGame: (GameEntry) -> Unit
) {
    var query by remember { mutableStateOf("") }
    val filtered = remember(games, query) {
        if (query.isBlank()) games
        else games.filter { it.title.contains(query, true) || it.tags.any { t -> t.contains(query, true) } }
    }

    Column(modifier = modifier.fillMaxSize().padding(16.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text("Game Library", style = MaterialTheme.typography.headlineSmall)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = onOpenSingleFile) { Text("Open SWF") }
                Button(onClick = onScanFolder) { Text("Scan Folder") }
            }
        }
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            placeholder = { Text("Search SWF, SPL, ZIP or tags") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true
        )
        Spacer(Modifier.height(12.dp))
        if (filtered.isEmpty()) {
            Text("Tap Open SWF to play a game immediately, or Scan Folder to index your offline Flash library.")
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(filtered, key = { it.id }) { game ->
                    Card(onClick = { onLaunchGame(game) }, modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Text(game.title, style = MaterialTheme.typography.titleMedium)
                            Text(
                                "${game.format} · ${game.sizeBytes / 1024} KB · ${game.playTimeSeconds / 60} min played",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                }
            }
        }
    }
}
