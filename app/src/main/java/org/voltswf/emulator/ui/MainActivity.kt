package org.voltswf.emulator.ui

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Gamepad
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.documentfile.provider.DocumentFile
import org.voltswf.emulator.VoltSwfApp
import org.voltswf.emulator.emulator.EmulatorActivity
import org.voltswf.emulator.model.GameEntry
import org.voltswf.emulator.ui.screens.ControlEditorScreen
import org.voltswf.emulator.ui.screens.DeepEngineSettingsScreen
import org.voltswf.emulator.ui.screens.LibraryScreen
import org.voltswf.emulator.ui.screens.SaveManagerScreen
import org.voltswf.emulator.ui.theme.VoltSwfTheme
import java.util.UUID

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val app = application as VoltSwfApp

        // Immediately launch external SWF/SPL opened via File Manager ACTION_VIEW intent
        if (intent?.action == Intent.ACTION_VIEW && intent.data != null) {
            launchDirectUri(intent.data!!)
        }

        setContent {
            VoltSwfTheme {
                var selectedTab by remember { mutableIntStateOf(0) }
                var games by remember { mutableStateOf(app.libraryRepository.loadGames()) }
                var config by remember { mutableStateOf(app.libraryRepository.loadGlobalConfig()) }
                var profiles by remember { mutableStateOf(app.controlProfileStore.loadAll()) }

                val safTreeLauncher = rememberLauncherForActivityResult(
                    contract = ActivityResultContracts.OpenDocumentTree()
                ) { uri ->
                    if (uri != null) {
                        contentResolver.takePersistableUriPermission(
                            uri, Intent.FLAG_GRANT_READ_URI_PERMISSION
                        )
                        app.libraryRepository.scanSafFolder(uri)
                        games = app.libraryRepository.loadGames()
                    }
                }

                val singleFileLauncher = rememberLauncherForActivityResult(
                    contract = ActivityResultContracts.OpenDocument()
                ) { uri ->
                    if (uri != null) {
                        runCatching {
                            contentResolver.takePersistableUriPermission(
                                uri, Intent.FLAG_GRANT_READ_URI_PERMISSION
                            )
                        }
                        launchDirectUri(uri)
                    }
                }

                Scaffold(
                    bottomBar = {
                        NavigationBar {
                            NavigationBarItem(
                                selected = selectedTab == 0,
                                onClick = { selectedTab = 0 },
                                icon = { Icon(Icons.Default.Folder, contentDescription = "Library") },
                                label = { Text("Library") }
                            )
                            NavigationBarItem(
                                selected = selectedTab == 1,
                                onClick = { selectedTab = 1 },
                                icon = { Icon(Icons.Default.Tune, contentDescription = "Engine") },
                                label = { Text("Engine") }
                            )
                            NavigationBarItem(
                                selected = selectedTab == 2,
                                onClick = { selectedTab = 2 },
                                icon = { Icon(Icons.Default.Gamepad, contentDescription = "Controls") },
                                label = { Text("Controls") }
                            )
                            NavigationBarItem(
                                selected = selectedTab == 3,
                                onClick = { selectedTab = 3 },
                                icon = { Icon(Icons.Default.Save, contentDescription = "Saves") },
                                label = { Text("Saves") }
                            )
                        }
                    }
                ) { padding ->
                    val mod = Modifier.padding(padding)
                    when (selectedTab) {
                        0 -> LibraryScreen(
                            games = games,
                            modifier = mod,
                            onScanFolder = { safTreeLauncher.launch(null) },
                            onOpenSingleFile = { singleFileLauncher.launch(arrayOf("*/*")) },
                            onLaunchGame = { game: GameEntry ->
                                val i = Intent(this@MainActivity, EmulatorActivity::class.java).apply {
                                    putExtra("game_id", game.id)
                                    putExtra("file_uri", game.fileUri)
                                    putExtra("file_name", game.fileName)
                                    putExtra("profile_id", game.controlProfileId)
                                }
                                startActivity(i)
                            }
                        )
                        1 -> DeepEngineSettingsScreen(
                            config = config,
                            modifier = mod,
                            onConfigChange = { next ->
                                config = next
                                app.libraryRepository.saveGlobalConfig(next)
                            }
                        )
                        2 -> ControlEditorScreen(
                            profiles = profiles,
                            modifier = mod,
                            onProfilesChange = { next ->
                                profiles = next
                                app.controlProfileStore.saveAll(next)
                            }
                        )
                        3 -> SaveManagerScreen(
                            games = games,
                            saveStateManager = app.saveStateManager,
                            modifier = mod
                        )
                    }
                }
            }
        }
    }

    private fun launchDirectUri(uri: Uri) {
        val docName = DocumentFile.fromSingleUri(this, uri)?.name ?: "game.swf"
        val i = Intent(this, EmulatorActivity::class.java).apply {
            putExtra("game_id", UUID.nameUUIDFromBytes(uri.toString().toByteArray()).toString())
            putExtra("file_uri", uri.toString())
            putExtra("file_name", docName)
            putExtra("profile_id", "arcade_platformer")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        startActivity(i)
    }
}
