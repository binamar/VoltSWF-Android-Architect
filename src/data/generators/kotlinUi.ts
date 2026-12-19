import { ProjectFile, ProjectMetadata } from '../../types/project';

export function generateKotlinUi(meta: ProjectMetadata): ProjectFile[] {
  const pkg = meta.packageName;
  const basePath = `app/src/main/java/${pkg.replace(/\./g, '/')}/ui`;

  return [
    {
      path: `${basePath}/theme/Theme.kt`,
      category: 'kotlin-ui',
      language: 'kotlin',
      summary: 'Jetpack Compose Material 3 dark palette matching the VoltSWF engineering aesthetic.',
      content: `package ${pkg}.ui.theme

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
`,
    },
    {
      path: `${basePath}/MainActivity.kt`,
      category: 'kotlin-ui',
      language: 'kotlin',
      summary: 'Launcher Compose Navigation host wiring SAF folder picker, Library, Engine Settings, Controls, and Saves.',
      content: `package ${pkg}.ui

import android.content.Intent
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
import ${pkg}.VoltSwfApp
import ${pkg}.emulator.EmulatorActivity
import ${pkg}.model.GameEntry
import ${pkg}.ui.screens.ControlEditorScreen
import ${pkg}.ui.screens.DeepEngineSettingsScreen
import ${pkg}.ui.screens.LibraryScreen
import ${pkg}.ui.screens.SaveManagerScreen
import ${pkg}.ui.theme.VoltSwfTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val app = application as VoltSwfApp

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
}
`,
    },
    {
      path: `${basePath}/screens/LibraryScreen.kt`,
      category: 'kotlin-ui',
      language: 'kotlin',
      summary: 'Offline SWF/SPL/ZIP Game Library screen with search, tag filters, and playtime tracking.',
      content: `package ${pkg}.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import ${pkg}.model.GameEntry

@Composable
fun LibraryScreen(
    games: List<GameEntry>,
    modifier: Modifier = Modifier,
    onScanFolder: () -> Unit,
    onLaunchGame: (GameEntry) -> Unit
) {
    var query by remember { mutableStateOf("") }
    val filtered = remember(games, query) {
        if (query.isBlank()) games
        else games.filter { it.title.contains(query, true) || it.tags.any { t -> t.contains(query, true) } }
    }

    Column(modifier = modifier.fillMaxSize().padding(16.dp)) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Game Library", style = MaterialTheme.typography.headlineSmall)
            Button(onClick = onScanFolder) { Text("Scan SAF Folder") }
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
            Text("No games indexed yet. Tap Scan SAF Folder to select your offline Flash directory.")
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(filtered, key = { it.id }) { game ->
                    Card(onClick = { onLaunchGame(game) }, modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Text(game.title, style = MaterialTheme.typography.titleMedium)
                            Text(
                                "\${game.format} · \${game.sizeBytes / 1024} KB · \${game.playTimeSeconds / 60} min played",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                }
            }
        }
    }
}
`,
    },
    {
      path: `${basePath}/screens/DeepEngineSettingsScreen.kt`,
      category: 'kotlin-ui',
      language: 'kotlin',
      summary: 'Compose UI exposing all Deep Engine Settings parameters and preset profiles.',
      content: `package ${pkg}.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import ${pkg}.model.EngineConfig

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
        Text("Graphics Backend: \${config.graphicsBackend.uppercase()}")
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("vulkan", "gles32", "gles20", "software").forEach { b ->
                FilterChip(
                    selected = config.graphicsBackend == b,
                    onClick = { onConfigChange(config.copy(profile = "custom", graphicsBackend = b)) },
                    label = { Text(b.uppercase()) }
                )
            }
        }

        Text("Resolution Scale: \${"%.2f".format(config.resolutionScale)}x")
        Slider(
            value = config.resolutionScale,
            onValueChange = { onConfigChange(config.copy(profile = "custom", resolutionScale = it)) },
            valueRange = 0.5f..4.0f
        )

        Text("Speed Multiplier: \${"%.2f".format(config.speedMultiplier)}x")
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
            Text("Multi-threading (Affinity \${config.cpuCoreAffinityMask})")
            Switch(
                checked = config.multiThreadingEnabled,
                onCheckedChange = { onConfigChange(config.copy(profile = "custom", multiThreadingEnabled = it)) }
            )
        }

        Text("Audio Backend: \${config.audioBackend.uppercase()} · \${config.sampleRateHz} Hz · \${config.bufferSizeFrames} frames")
        Slider(
            value = config.bufferSizeFrames.toFloat(),
            onValueChange = { onConfigChange(config.copy(profile = "custom", bufferSizeFrames = it.toInt())) },
            valueRange = 64f..2048f
        )
    }
}
`,
    },
    {
      path: `${basePath}/screens/ControlEditorScreen.kt`,
      category: 'kotlin-ui',
      language: 'kotlin',
      summary: 'Live drag-and-drop freeform layout canvas for resizing, rotating, and rebinding virtual controls.',
      content: `package ${pkg}.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import ${pkg}.model.ControlProfile
import kotlin.math.roundToInt

@Composable
fun ControlEditorScreen(
    profiles: List<ControlProfile>,
    modifier: Modifier = Modifier,
    onProfilesChange: (List<ControlProfile>) -> Unit
) {
    var activeIndex by remember { mutableIntStateOf(0) }
    var canvasSize by remember { mutableStateOf(IntSize(1, 1)) }
    val active = profiles.getOrNull(activeIndex) ?: return

    Column(modifier = modifier.fillMaxSize().padding(16.dp)) {
        Text("Freeform Control Editor — \${active.name}", style = MaterialTheme.typography.titleLarge)
        Spacer(Modifier.height(10.dp))
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .background(Color(0xFF0E131D), RoundedCornerShape(10.dp))
                .onSizeChanged { canvasSize = it }
        ) {
            active.elements.forEachIndexed { idx, el ->
                val shape = when (el.shape) {
                    "square" -> RoundedCornerShape(4.dp)
                    "rounded" -> RoundedCornerShape(12.dp)
                    else -> CircleShape
                }
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .offset {
                            IntOffset(
                                ((el.xPercent / 100f) * canvasSize.width - el.sizeDp).roundToInt(),
                                ((el.yPercent / 100f) * canvasSize.height - el.sizeDp).roundToInt()
                            )
                        }
                        .size(el.sizeDp.dp)
                        .rotate(el.rotationDeg)
                        .alpha(el.opacity)
                        .background(Color(android.graphics.Color.parseColor(el.colorHex)), shape)
                        .pointerInput(el.id, canvasSize) {
                            detectDragGestures { change, drag ->
                                change.consume()
                                val nx = (el.xPercent + (drag.x / canvasSize.width) * 100f).coerceIn(5f, 95f)
                                val ny = (el.yPercent + (drag.y / canvasSize.height) * 100f).coerceIn(5f, 95f)
                                val nextElements = active.elements.toMutableList()
                                nextElements[idx] = el.copy(xPercent = nx, yPercent = ny)
                                val nextProfiles = profiles.toMutableList()
                                nextProfiles[activeIndex] = active.copy(elements = nextElements)
                                onProfilesChange(nextProfiles)
                            }
                        }
                ) {
                    Text(el.label, color = Color.White, style = MaterialTheme.typography.labelSmall)
                }
            }
        }
    }
}
`,
    },
    {
      path: `${basePath}/screens/SaveManagerScreen.kt`,
      category: 'kotlin-ui',
      language: 'kotlin',
      summary: 'Manager UI for Flash .sol SharedObjects and .vsf state snapshots.',
      content: `package ${pkg}.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import ${pkg}.model.GameEntry
import ${pkg}.storage.SaveStateManager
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
                status = "Backup saved: \${out.name}"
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
                        Text("\${saves.size} save object(s) stored offline", style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}
`,
    },
    {
      path: `${basePath}/screens/DebugOverlayHud.kt`,
      category: 'kotlin-ui',
      language: 'kotlin',
      summary: 'Toggleable real-time HUD showing FPS, Frame Time, RAM, CPU/GPU load, AVM version, and AS logs.',
      content: `package ${pkg}.ui.screens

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
import ${pkg}.model.ConsoleLogEntry
import ${pkg}.model.DebugTelemetry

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
                Text("\${"%.1f".format(telemetry.fps)} FPS", color = Color(0xFFF59E0B))
                Text("\${"%.2f".format(telemetry.frameTimeMs)} ms", color = Color.White)
                Text("\${"%.0f".format(telemetry.ramMb)} MB", color = Color.LightGray)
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
                    Text("[\${log.level}] \${log.source}: \${log.message}", color = Color(0xFFCBD5E1))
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
`,
    },
    {
      path: `${basePath}/components/VirtualControllerOverlay.kt`,
      category: 'kotlin-ui',
      language: 'kotlin',
      summary: 'Multi-touch Compose overlay dispatching D-Pad, Analog Joystick, Touchpad, and Macro events.',
      content: `package ${pkg}.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import ${pkg}.model.ControlProfile
import kotlin.math.roundToInt

@Composable
fun VirtualControllerOverlay(
    profile: ControlProfile,
    onTrigger: (String, String, String, List<String>, Boolean, Int, Boolean) -> Unit,
    onTouchpadDelta: (Float, Float) -> Unit
) {
    var size by remember { mutableStateOf(IntSize(1, 1)) }
    Box(modifier = Modifier.fillMaxSize().onSizeChanged { size = it }) {
        profile.elements.forEach { el ->
            val shape = when (el.shape) {
                "square" -> RoundedCornerShape(6.dp)
                "rounded" -> RoundedCornerShape(14.dp)
                else -> CircleShape
            }
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .offset {
                        IntOffset(
                            ((el.xPercent / 100f) * size.width - el.sizeDp).roundToInt(),
                            ((el.yPercent / 100f) * size.height - el.sizeDp).roundToInt()
                        )
                    }
                    .size(el.sizeDp.dp)
                    .rotate(el.rotationDeg)
                    .alpha(el.opacity)
                    .background(Color(android.graphics.Color.parseColor(el.colorHex)), shape)
                    .pointerInput(el.id) {
                        if (el.type == "touchpad") {
                            detectDragGestures { change, drag ->
                                change.consume()
                                onTouchpadDelta(
                                    drag.x * profile.touchpadSensitivity,
                                    drag.y * profile.touchpadSensitivity
                                )
                            }
                        } else {
                            awaitEachGesture {
                                awaitFirstDown(requireUnconsumed = false)
                                onTrigger(el.id, el.bindType, el.primaryKey, el.macroKeys, el.turboEnabled, el.turboRateHz, true)
                                waitForUpOrCancellation()
                                onTrigger(el.id, el.bindType, el.primaryKey, el.macroKeys, el.turboEnabled, el.turboRateHz, false)
                            }
                        }
                    }
            ) {
                Text(el.label, color = Color.White)
            }
        }
    }
}
`,
    },
  ];
}
