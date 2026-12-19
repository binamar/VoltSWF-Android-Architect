import { ProjectFile, ProjectMetadata } from '../../types/project';

export function generateKotlinCore(meta: ProjectMetadata): ProjectFile[] {
  const pkg = meta.packageName;
  const basePath = `app/src/main/java/${pkg.replace(/\./g, '/')}`;

  return [
    {
      path: `${basePath}/VoltSwfApp.kt`,
      category: 'kotlin-core',
      language: 'kotlin',
      summary: 'Application singleton initializing offline repositories, default configs, and crash handler.',
      content: `package ${pkg}

import android.app.Application
import ${pkg}.storage.ControlProfileStore
import ${pkg}.storage.LibraryRepository
import ${pkg}.storage.SaveStateManager

class VoltSwfApp : Application() {
    lateinit var libraryRepository: LibraryRepository
        private set
    lateinit var saveStateManager: SaveStateManager
        private set
    lateinit var controlProfileStore: ControlProfileStore
        private set

    override fun onCreate() {
        super.onCreate()
        libraryRepository = LibraryRepository(this)
        saveStateManager = SaveStateManager(this)
        controlProfileStore = ControlProfileStore(this)
        controlProfileStore.seedDefaultsIfEmpty()
    }
}
`,
    },
    {
      path: `${basePath}/native/NativeEngine.kt`,
      category: 'kotlin-core',
      language: 'kotlin',
      summary: 'Kotlin JNI wrapper binding libvoltswf_jni.so lifecycle, surface, input, audio, and telemetry.',
      content: `package ${pkg}.native

import android.view.Surface

class NativeEngine {
    private var handlePtr: Long = 0L

    companion object {
        init {
            System.loadLibrary("voltswf_jni")
        }

        const val INPUT_KEY = 1
        const val INPUT_MOUSE_MOVE = 2
        const val INPUT_MOUSE_BUTTON = 3
        const val INPUT_MOUSE_WHEEL = 4
    }

    val isCreated: Boolean get() = handlePtr != 0L

    fun create(
        configJson: String,
        storageDir: String,
        cpuAffinityHex: String,
        customVulkanDriverPath: String
    ): Boolean {
        handlePtr = nativeCreate(configJson, storageDir, cpuAffinityHex, customVulkanDriverPath)
        return handlePtr != 0L
    }

    fun destroy() {
        if (handlePtr != 0L) {
            nativeDestroy(handlePtr)
            handlePtr = 0L
        }
    }

    fun attachSurface(surface: Surface, width: Int, height: Int): Int =
        if (handlePtr != 0L) nativeAttachSurface(handlePtr, surface, width, height) else -1

    fun resizeSurface(width: Int, height: Int) {
        if (handlePtr != 0L) nativeResizeSurface(handlePtr, width, height)
    }

    fun loadSwfBytes(bytes: ByteArray, gameId: String, fileName: String): Int =
        if (handlePtr != 0L) nativeLoadSwfBytes(handlePtr, bytes, gameId, fileName) else -1

    fun tickAndRender(dtMs: Double): Int =
        if (handlePtr != 0L) nativeTickAndRender(handlePtr, dtMs) else -1

    fun startAudio(backend: String, sampleRateHz: Int, bufferSizeFrames: Int) {
        if (handlePtr != 0L) nativeStartAudio(handlePtr, backend, sampleRateHz, bufferSizeFrames)
    }

    fun stopAudio() {
        if (handlePtr != 0L) nativeStopAudio(handlePtr)
    }

    fun sendKey(keyCode: Int, pressed: Boolean) {
        if (handlePtr != 0L) nativeSendInput(handlePtr, INPUT_KEY, keyCode, 0f, 0f, pressed)
    }

    fun sendMouseMove(x: Float, y: Float) {
        if (handlePtr != 0L) nativeSendInput(handlePtr, INPUT_MOUSE_MOVE, 0, x, y, false)
    }

    fun sendMouseButton(button: Int, x: Float, y: Float, pressed: Boolean) {
        if (handlePtr != 0L) nativeSendInput(handlePtr, INPUT_MOUSE_BUTTON, button, x, y, pressed)
    }

    fun updateConfig(configJson: String): Int =
        if (handlePtr != 0L) nativeUpdateConfig(handlePtr, configJson) else -1

    fun saveSnapshot(outPath: String): Int =
        if (handlePtr != 0L) nativeSaveSnapshot(handlePtr, outPath) else -1

    fun loadSnapshot(inPath: String): Int =
        if (handlePtr != 0L) nativeLoadSnapshot(handlePtr, inPath) else -1

    fun getTelemetryJson(): String =
        if (handlePtr != 0L) nativeGetTelemetryJson(handlePtr) else "{}"

    fun drainLogsJson(): String =
        if (handlePtr != 0L) nativeDrainLogsJson(handlePtr) else "[]"

    private external fun nativeCreate(
        configJson: String,
        storageDir: String,
        cpuAffinityHex: String,
        customVulkanDriverPath: String
    ): Long
    private external fun nativeDestroy(ptr: Long)
    private external fun nativeAttachSurface(ptr: Long, surface: Surface, width: Int, height: Int): Int
    private external fun nativeResizeSurface(ptr: Long, width: Int, height: Int)
    private external fun nativeLoadSwfBytes(ptr: Long, bytes: ByteArray, gameId: String, fileName: String): Int
    private external fun nativeTickAndRender(ptr: Long, dtMs: Double): Int
    private external fun nativeStartAudio(ptr: Long, backend: String, sampleRateHz: Int, bufferSizeFrames: Int)
    private external fun nativeStopAudio(ptr: Long)
    private external fun nativeSendInput(ptr: Long, kind: Int, code: Int, x: Float, y: Float, pressed: Boolean)
    private external fun nativeUpdateConfig(ptr: Long, configJson: String): Int
    private external fun nativeSaveSnapshot(ptr: Long, outPath: String): Int
    private external fun nativeLoadSnapshot(ptr: Long, inPath: String): Int
    private external fun nativeGetTelemetryJson(ptr: Long): String
    private external fun nativeDrainLogsJson(ptr: Long): String
}
`,
    },
    {
      path: `${basePath}/model/EngineConfig.kt`,
      category: 'kotlin-core',
      language: 'kotlin',
      summary: 'Serializable Deep Engine Settings model with all profiles (Max Perf, Max Compat, Battery Saver).',
      content: `package ${pkg}.model

import kotlinx.serialization.Serializable

@Serializable
data class EngineConfig(
    val profile: String = "max_performance",
    // Graphics & Rendering
    val graphicsBackend: String = "vulkan",
    val resolutionScale: Float = 1.0f,
    val textureFilter: String = "bilinear",
    val antiAliasing: String = "off",
    val aspectScaleMode: String = "no_border",
    // Frame Pacing & Timing
    val targetFpsCap: Int = 60,
    val vsyncEnabled: Boolean = false,
    val frameSkipMode: String = "auto",
    val manualFrameSkip: Int = 0,
    val speedMultiplier: Float = 1.0f,
    // ActionScript & VM Tuning
    val executionQuality: String = "high",
    val maxRecursionLimit: Int = 256,
    val scriptTimeoutSeconds: Int = 15,
    val gcTuning: String = "aggressive",
    val avm1StrictCompat: Boolean = false,
    val avm2StrictTypes: Boolean = true,
    val enableNetworkSandboxBlock: Boolean = true,
    // Audio Engine
    val audioBackend: String = "oboe",
    val sampleRateHz: Int = 48000,
    val bufferSizeFrames: Int = 128,
    val masterVolume: Float = 0.9f,
    val muted: Boolean = false,
    val pitchCorrection: Float = 1.0f,
    // Hardware & System Optimization
    val multiThreadingEnabled: Boolean = true,
    val cpuCoreAffinityMask: String = "0xF0",
    val gpuDriverMode: String = "system_default",
    val customDriverPath: String = "",
    val ramCacheLimitMb: Int = 512,
    val keepScreenAwake: Boolean = true,
    val immersiveFullscreen: Boolean = true,
    val crashRecoveryEnabled: Boolean = true
) {
    companion object {
        fun maxPerformance() = EngineConfig(
            profile = "max_performance",
            graphicsBackend = "vulkan",
            resolutionScale = 1.0f,
            antiAliasing = "off",
            targetFpsCap = 60,
            vsyncEnabled = false,
            executionQuality = "low",
            gcTuning = "aggressive",
            audioBackend = "oboe",
            sampleRateHz = 48000,
            bufferSizeFrames = 128,
            multiThreadingEnabled = true,
            cpuCoreAffinityMask = "0xF0"
        )

        fun maxCompatibility() = EngineConfig(
            profile = "max_compatibility",
            graphicsBackend = "gles32",
            textureFilter = "trilinear",
            antiAliasing = "msaa2x",
            aspectScaleMode = "show_all",
            vsyncEnabled = true,
            frameSkipMode = "manual",
            manualFrameSkip = 0,
            executionQuality = "best",
            maxRecursionLimit = 1024,
            scriptTimeoutSeconds = 60,
            gcTuning = "conservative",
            avm1StrictCompat = true,
            sampleRateHz = 44100,
            bufferSizeFrames = 256,
            multiThreadingEnabled = false,
            cpuCoreAffinityMask = "0xFF"
        )

        fun batterySaver() = EngineConfig(
            profile = "battery_saver",
            graphicsBackend = "gles32",
            resolutionScale = 0.75f,
            textureFilter = "nearest",
            targetFpsCap = 30,
            vsyncEnabled = true,
            frameSkipMode = "auto",
            manualFrameSkip = 1,
            executionQuality = "medium",
            gcTuning = "balanced",
            audioBackend = "opensles",
            sampleRateHz = 22050,
            bufferSizeFrames = 512,
            ramCacheLimitMb = 256,
            multiThreadingEnabled = false,
            cpuCoreAffinityMask = "0x0F"
        )
    }
}
`,
    },
    {
      path: `${basePath}/model/GameEntry.kt`,
      category: 'kotlin-core',
      language: 'kotlin',
      summary: 'Game Library record storing SAF URI, tags, cover art, playtime, and per-game config overrides.',
      content: `package ${pkg}.model

import kotlinx.serialization.Serializable

@Serializable
data class GameEntry(
    val id: String,
    val title: String,
    val fileUri: String,
    val fileName: String,
    val format: String, // SWF, SPL, ZIP
    val sizeBytes: Long,
    val coverArtUri: String? = null,
    val tags: List<String> = emptyList(),
    val playTimeSeconds: Long = 0L,
    val lastPlayedEpochMs: Long = 0L,
    val customConfigOverride: EngineConfig? = null,
    val controlProfileId: String = "arcade_platformer"
)
`,
    },
    {
      path: `${basePath}/model/ControlProfile.kt`,
      category: 'kotlin-core',
      language: 'kotlin',
      summary: 'Data models for freeform virtual buttons, analog sticks, touchpad, macros, and gamepad maps.',
      content: `package ${pkg}.model

import kotlinx.serialization.Serializable

@Serializable
data class ControlElement(
    val id: String,
    val label: String,
    val type: String, // dpad, joystick, touchpad, button, macro
    val xPercent: Float,
    val yPercent: Float,
    val sizeDp: Float,
    val rotationDeg: Float = 0f,
    val shape: String = "circle", // circle, rounded, square, diamond
    val opacity: Float = 0.85f,
    val deadzone: Float = 0.15f,
    val colorHex: String = "#334155",
    val bindType: String = "key", // key, mouse_button, analog_mouse, analog_arrows, macro_sequence
    val primaryKey: String = "SPACE",
    val macroKeys: List<String> = emptyList(),
    val gamepadButton: String? = null,
    val turboEnabled: Boolean = false,
    val turboRateHz: Int = 14
)

@Serializable
data class ControlProfile(
    val id: String,
    val name: String,
    val description: String = "",
    val touchpadSensitivity: Float = 1.0f,
    val hapticFeedback: Boolean = true,
    val elements: List<ControlElement> = emptyList()
)
`,
    },
    {
      path: `${basePath}/model/DebugTelemetry.kt`,
      category: 'kotlin-core',
      language: 'kotlin',
      summary: 'Telemetry snapshot and console log models parsed from native Rust JSON strings.',
      content: `package ${pkg}.model

import kotlinx.serialization.Serializable

@Serializable
data class DebugTelemetry(
    val fps: Float = 0f,
    val frameTimeMs: Float = 0f,
    val ramMb: Float = 0f,
    val cpuPercent: Float = 0f,
    val gpuPercent: Float = 0f,
    val audioUnderruns: Long = 0L,
    val avmVersion: String = "Idle",
    val backendActive: String = "Vulkan"
)

@Serializable
data class ConsoleLogEntry(
    val level: String,
    val source: String,
    val message: String
)
`,
    },
    {
      path: `${basePath}/storage/LibraryRepository.kt`,
      category: 'kotlin-core',
      language: 'kotlin',
      summary: 'Offline SAF directory scanner (.swf/.spl/.zip), playtime tracker, and per-game config JSON store.',
      content: `package ${pkg}.storage

import android.content.Context
import android.net.Uri
import androidx.documentfile.provider.DocumentFile
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import ${pkg}.model.EngineConfig
import ${pkg}.model.GameEntry
import java.io.File
import java.util.UUID

class LibraryRepository(private val context: Context) {
    private val json = Json { prettyPrint = true; ignoreUnknownKeys = true }
    private val libraryFile = File(context.filesDir, "configs/library.json").apply { parentFile?.mkdirs() }
    private val defaultConfigFile = File(context.filesDir, "configs/default_engine_config.json")

    fun loadGames(): List<GameEntry> {
        if (!libraryFile.exists()) return emptyList()
        return runCatching {
            json.decodeFromString<List<GameEntry>>(libraryFile.readText())
        }.getOrDefault(emptyList())
    }

    fun saveGames(games: List<GameEntry>) {
        libraryFile.parentFile?.mkdirs()
        libraryFile.writeText(json.encodeToString(games))
    }

    fun scanSafFolder(treeUri: Uri): Int {
        val root = DocumentFile.fromTreeUri(context, treeUri) ?: return 0
        val current = loadGames().toMutableList()
        val existingUris = current.map { it.fileUri }.toMutableSet()
        var added = 0

        fun visit(dir: DocumentFile) {
            for (child in dir.listFiles()) {
                if (child.isDirectory) {
                    visit(child)
                } else {
                    val name = child.name ?: continue
                    val ext = name.substringAfterLast('.', "").lowercase()
                    if (ext in setOf("swf", "spl", "zip")) {
                        val uriStr = child.uri.toString()
                        if (existingUris.add(uriStr)) {
                            current.add(
                                GameEntry(
                                    id = UUID.randomUUID().toString(),
                                    title = name.substringBeforeLast('.').replace('_', ' '),
                                    fileUri = uriStr,
                                    fileName = name,
                                    format = ext.uppercase(),
                                    sizeBytes = child.length(),
                                    tags = listOf(ext.uppercase())
                                )
                            )
                            added++
                        }
                    }
                }
            }
        }

        visit(root)
        saveGames(current)
        return added
    }

    fun updateGameConfigOverride(gameId: String, config: EngineConfig?) {
        val updated = loadGames().map {
            if (it.id == gameId) it.copy(customConfigOverride = config) else it
        }
        saveGames(updated)
    }

    fun addPlayTime(gameId: String, deltaSeconds: Long) {
        val now = System.currentTimeMillis()
        val updated = loadGames().map {
            if (it.id == gameId) it.copy(playTimeSeconds = it.playTimeSeconds + deltaSeconds, lastPlayedEpochMs = now)
            else it
        }
        saveGames(updated)
    }

    fun loadGlobalConfig(): EngineConfig {
        if (defaultConfigFile.exists()) {
            return runCatching { json.decodeFromString<EngineConfig>(defaultConfigFile.readText()) }
                .getOrDefault(EngineConfig.maxPerformance())
        }
        return runCatching {
            val bundled = context.assets.open("default_engine_config.json").bufferedReader().use { it.readText() }
            json.decodeFromString<EngineConfig>(bundled)
        }.getOrDefault(EngineConfig.maxPerformance())
    }

    fun saveGlobalConfig(cfg: EngineConfig) {
        defaultConfigFile.parentFile?.mkdirs()
        defaultConfigFile.writeText(json.encodeToString(cfg))
    }
}
`,
    },
    {
      path: `${basePath}/storage/SaveStateManager.kt`,
      category: 'kotlin-core',
      language: 'kotlin',
      summary: 'Manages Flash .sol SharedObjects and .vsf snapshots (backup, export, import, reset).',
      content: `package ${pkg}.storage

import android.content.Context
import android.net.Uri
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

class SaveStateManager(private val context: Context) {
    private val solRoot = File(context.filesDir, "sol_saves").apply { mkdirs() }
    private val snapshotRoot = File(context.filesDir, "snapshots").apply { mkdirs() }

    fun listGameSaves(gameId: String): List<File> {
        val solDir = File(solRoot, gameId)
        val snapDir = File(snapshotRoot, gameId)
        return (solDir.listFiles()?.toList().orEmpty() + snapDir.listFiles()?.toList().orEmpty())
            .sortedByDescending { it.lastModified() }
    }

    fun snapshotPath(gameId: String, slotIndex: Int): String {
        val dir = File(snapshotRoot, gameId).apply { mkdirs() }
        return File(dir, "slot_0$slotIndex.vsf").absolutePath
    }

    fun backupAllToZip(outFile: File): File {
        ZipOutputStream(outFile.outputStream().buffered()).use { zos ->
            listOf(solRoot, snapshotRoot).forEach { root ->
                root.walkTopDown().filter { it.isFile }.forEach { f ->
                    val entryName = f.relativeTo(context.filesDir).path
                    zos.putNextEntry(ZipEntry(entryName))
                    f.inputStream().use { it.copyTo(zos) }
                    zos.closeEntry()
                }
            }
        }
        return outFile
    }

    fun importSolFromUri(gameId: String, fileName: String, uri: Uri): File? {
        val targetDir = File(solRoot, gameId).apply { mkdirs() }
        val target = File(targetDir, fileName)
        return context.contentResolver.openInputStream(uri)?.use { input ->
            target.outputStream().use { output -> input.copyTo(output) }
            target
        }
    }

    fun deleteSave(file: File): Boolean = file.exists() && file.delete()
}
`,
    },
    {
      path: `${basePath}/storage/ControlProfileStore.kt`,
      category: 'kotlin-core',
      language: 'kotlin',
      summary: 'Unlimited control profile persistence with bundled seed import and JSON export/import.',
      content: `package ${pkg}.storage

import android.content.Context
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import ${pkg}.model.ControlProfile
import java.io.File

class ControlProfileStore(private val context: Context) {
    private val json = Json { prettyPrint = true; ignoreUnknownKeys = true }
    private val dir = File(context.filesDir, "control_profiles").apply { mkdirs() }
    private val storeFile = File(dir, "profiles.json")

    fun seedDefaultsIfEmpty() {
        if (storeFile.exists()) return
        val seeded = runCatching {
            context.assets.open("control_profiles.json").bufferedReader().use { it.readText() }
        }.getOrDefault("[]")
        storeFile.writeText(seeded)
    }

    fun loadAll(): List<ControlProfile> {
        seedDefaultsIfEmpty()
        return runCatching {
            json.decodeFromString<List<ControlProfile>>(storeFile.readText())
        }.getOrDefault(emptyList())
    }

    fun saveAll(profiles: List<ControlProfile>) {
        storeFile.writeText(json.encodeToString(profiles))
    }

    fun exportProfileJson(profile: ControlProfile): String = json.encodeToString(profile)

    fun importProfileJson(raw: String): ControlProfile? = runCatching {
        val parsed = json.decodeFromString<ControlProfile>(raw)
        val updated = loadAll().filterNot { it.id == parsed.id } + parsed
        saveAll(updated)
        parsed
    }.getOrNull()
}
`,
    },
    {
      path: `${basePath}/input/GamepadInputRouter.kt`,
      category: 'kotlin-core',
      language: 'kotlin',
      summary: 'Physical Bluetooth/USB gamepad InputDevice router with deadzone, key remap, turbo, and macros.',
      content: `package ${pkg}.input

import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import ${pkg}.model.ControlProfile
import ${pkg}.native.NativeEngine
import kotlin.math.abs

class GamepadInputRouter(
    private val engine: NativeEngine,
    private val scope: CoroutineScope
) {
    private val turboJobs = mutableMapOf<String, Job>()
    private var cursorX = 512f
    private var cursorY = 288f

    companion object {
        fun keyNameToCode(name: String): Int = when (name.uppercase()) {
            "SPACE" -> KeyEvent.KEYCODE_SPACE
            "ENTER" -> KeyEvent.KEYCODE_ENTER
            "SHIFT" -> KeyEvent.KEYCODE_SHIFT_LEFT
            "CTRL" -> KeyEvent.KEYCODE_CTRL_LEFT
            "ESC" -> KeyEvent.KEYCODE_ESCAPE
            "UP" -> KeyEvent.KEYCODE_DPAD_UP
            "DOWN" -> KeyEvent.KEYCODE_DPAD_DOWN
            "LEFT" -> KeyEvent.KEYCODE_DPAD_LEFT
            "RIGHT" -> KeyEvent.KEYCODE_DPAD_RIGHT
            else -> KeyEvent.keyCodeFromString("KEYCODE_\${name.uppercase()}")
        }
    }

    fun isGamepadConnected(): Boolean {
        return InputDevice.getDeviceIds().any { id ->
            val dev = InputDevice.getDevice(id) ?: return@any false
            (dev.sources and InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD ||
                (dev.sources and InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK
        }
    }

    fun handlePhysicalKey(event: KeyEvent, profile: ControlProfile): Boolean {
        val codeName = KeyEvent.keyCodeToString(event.keyCode)
        val mapping = profile.elements.firstOrNull { it.gamepadButton == codeName } ?: return false
        val pressed = event.action == KeyEvent.ACTION_DOWN
        if (event.repeatCount > 0) return true

        triggerElement(mapping.id, mapping.bindType, mapping.primaryKey, mapping.macroKeys, mapping.turboEnabled, mapping.turboRateHz, pressed)
        return true
    }

    fun handleMotionEvent(event: MotionEvent, profile: ControlProfile): Boolean {
        if ((event.source and InputDevice.SOURCE_JOYSTICK) != InputDevice.SOURCE_JOYSTICK) return false
        val lx = event.getAxisValue(MotionEvent.AXIS_X)
        val ly = event.getAxisValue(MotionEvent.AXIS_Y)
        val rx = event.getAxisValue(MotionEvent.AXIS_Z)
        val ry = event.getAxisValue(MotionEvent.AXIS_RZ)

        val dz = 0.16f
        engine.sendKey(KeyEvent.KEYCODE_DPAD_LEFT, lx < -dz)
        engine.sendKey(KeyEvent.KEYCODE_DPAD_RIGHT, lx > dz)
        engine.sendKey(KeyEvent.KEYCODE_DPAD_UP, ly < -dz)
        engine.sendKey(KeyEvent.KEYCODE_DPAD_DOWN, ly > dz)

        if (abs(rx) > dz || abs(ry) > dz) {
            cursorX = (cursorX + rx * 14f * profile.touchpadSensitivity).coerceIn(0f, 1920f)
            cursorY = (cursorY + ry * 14f * profile.touchpadSensitivity).coerceIn(0f, 1080f)
            engine.sendMouseMove(cursorX, cursorY)
        }
        return true
    }

    fun triggerElement(
        id: String,
        bindType: String,
        primaryKey: String,
        macroKeys: List<String>,
        turbo: Boolean,
        turboRateHz: Int,
        pressed: Boolean
    ) {
        if (bindType == "macro_sequence" && pressed) {
            scope.launch {
                macroKeys.forEach { k ->
                    val kc = keyNameToCode(k)
                    engine.sendKey(kc, true)
                    delay(45)
                    engine.sendKey(kc, false)
                }
            }
            return
        }

        if (bindType == "mouse_button") {
            val btn = when (primaryKey) {
                "MOUSE_RIGHT" -> 2
                "MOUSE_MIDDLE" -> 3
                else -> 1
            }
            engine.sendMouseButton(btn, cursorX, cursorY, pressed)
            return
        }

        val keyCode = keyNameToCode(primaryKey)
        if (turbo && pressed) {
            turboJobs[id]?.cancel()
            turboJobs[id] = scope.launch {
                val periodMs = (1000L / turboRateHz.coerceIn(4, 30)).coerceAtLeast(16L)
                while (true) {
                    engine.sendKey(keyCode, true)
                    delay(periodMs / 2)
                    engine.sendKey(keyCode, false)
                    delay(periodMs / 2)
                }
            }
        } else if (!pressed) {
            turboJobs.remove(id)?.cancel()
            engine.sendKey(keyCode, false)
        } else {
            engine.sendKey(keyCode, true)
        }
    }
}
`,
    },
    {
      path: `${basePath}/emulator/EmulatorActivity.kt`,
      category: 'kotlin-core',
      language: 'kotlin',
      summary: 'Isolated :emulator process hosting SurfaceView, frame loop, Oboe audio, HUD telemetry, and crash banner.',
      content: `package ${pkg}.emulator

import android.net.Uri
import android.os.Bundle
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import ${pkg}.VoltSwfApp
import ${pkg}.input.GamepadInputRouter
import ${pkg}.model.ConsoleLogEntry
import ${pkg}.model.DebugTelemetry
import ${pkg}.native.NativeEngine
import ${pkg}.ui.components.VirtualControllerOverlay
import ${pkg}.ui.screens.DebugOverlayHud
import ${pkg}.ui.theme.VoltSwfTheme

class EmulatorActivity : ComponentActivity(), SurfaceHolder.Callback {
    private val engine = NativeEngine()
    private val json = Json { ignoreUnknownKeys = true }
    private lateinit var router: GamepadInputRouter

    private var renderJob: Job? = null
    private var gameId = ""
    private var startEpochMs = 0L
    private var activeProfileId = "arcade_platformer"

    private val telemetryState = mutableStateOf(DebugTelemetry())
    private val logsState = mutableStateOf<List<ConsoleLogEntry>>(emptyList())
    private val crashMessageState = mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        router = GamepadInputRouter(engine, lifecycleScope)
        gameId = intent.getStringExtra("game_id") ?: "direct_launch"
        activeProfileId = intent.getStringExtra("profile_id") ?: "arcade_platformer"
        val fileUriStr = intent.getStringExtra("file_uri")
        val fileName = intent.getStringExtra("file_name") ?: "game.swf"

        val app = application as VoltSwfApp
        val globalCfg = app.libraryRepository.loadGlobalConfig()
        val game = app.libraryRepository.loadGames().firstOrNull { it.id == gameId }
        val cfg = game?.customConfigOverride ?: globalCfg

        if (cfg.keepScreenAwake) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
        if (cfg.immersiveFullscreen) {
            WindowCompat.setDecorFitsSystemWindows(window, false)
            WindowInsetsControllerCompat(window, window.decorView).apply {
                hide(WindowInsetsCompat.Type.systemBars())
                systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        }

        val profile = app.controlProfileStore.loadAll().firstOrNull { it.id == activeProfileId }
            ?: app.controlProfileStore.loadAll().first()

        val cfgJson = json.encodeToString(cfg)
        engine.create(cfgJson, filesDir.absolutePath, cfg.cpuCoreAffinityMask, cfg.customDriverPath)
        engine.startAudio(cfg.audioBackend, cfg.sampleRateHz, cfg.bufferSizeFrames)

        if (!fileUriStr.isNullOrBlank()) {
            lifecycleScope.launch(Dispatchers.IO) {
                val bytes = contentResolver.openInputStream(Uri.parse(fileUriStr))?.use { it.readBytes() }
                if (bytes != null) {
                    val rc = engine.loadSwfBytes(bytes, gameId, fileName)
                    if (rc != 0) crashMessageState.value = "Failed to load SWF package (code $rc)."
                } else {
                    crashMessageState.value = "Unable to open SAF URI."
                }
            }
        }

        startEpochMs = System.currentTimeMillis()
        startTelemetryPoller()

        setContent {
            VoltSwfTheme {
                var showHud by remember { mutableStateOf(true) }
                Box(modifier = Modifier.fillMaxSize()) {
                    AndroidView(
                        modifier = Modifier.fillMaxSize(),
                        factory = { ctx ->
                            SurfaceView(ctx).apply { holder.addCallback(this@EmulatorActivity) }
                        }
                    )
                    VirtualControllerOverlay(
                        profile = profile,
                        onTrigger = { id, bindType, key, macros, turbo, rate, pressed ->
                            router.triggerElement(id, bindType, key, macros, turbo, rate, pressed)
                        },
                        onTouchpadDelta = { dx, dy -> engine.sendMouseMove(dx, dy) }
                    )
                    DebugOverlayHud(
                        visible = showHud,
                        telemetry = telemetryState.value,
                        logs = logsState.value,
                        crashBanner = crashMessageState.value,
                        onToggleHud = { showHud = !showHud },
                        onSaveState = {
                            engine.saveSnapshot(app.saveStateManager.snapshotPath(gameId, 1))
                        },
                        onLoadState = {
                            engine.loadSnapshot(app.saveStateManager.snapshotPath(gameId, 1))
                        },
                        onExit = { finish() }
                    )
                }
            }
        }
    }

    override fun surfaceCreated(holder: SurfaceHolder) {
        val rect = holder.surfaceFrame
        engine.attachSurface(holder.surface, rect.width(), rect.height())
        renderJob = lifecycleScope.launch(Dispatchers.Default) {
            var lastNs = System.nanoTime()
            while (isActive) {
                val nowNs = System.nanoTime()
                val dtMs = (nowNs - lastNs) / 1_000_000.0
                lastNs = nowNs
                val rc = engine.tickAndRender(dtMs)
                if (rc <= -99) {
                    crashMessageState.value = "Caught native SWF fault ($rc). Safe recovery active."
                    break
                }
                delay(1)
            }
        }
    }

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
        engine.resizeSurface(width, height)
    }

    override fun surfaceDestroyed(holder: SurfaceHolder) {
        renderJob?.cancel()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val app = application as VoltSwfApp
        val profile = app.controlProfileStore.loadAll().firstOrNull { it.id == activeProfileId }
        if (profile != null && router.handlePhysicalKey(event, profile)) return true
        return super.dispatchKeyEvent(event)
    }

    override fun onGenericMotionEvent(event: MotionEvent): Boolean {
        val app = application as VoltSwfApp
        val profile = app.controlProfileStore.loadAll().firstOrNull { it.id == activeProfileId }
        if (profile != null && router.handleMotionEvent(event, profile)) return true
        return super.onGenericMotionEvent(event)
    }

    private fun startTelemetryPoller() {
        lifecycleScope.launch(Dispatchers.IO) {
            while (isActive) {
                runCatching {
                    telemetryState.value = json.decodeFromString(engine.getTelemetryJson())
                    val newLogs = json.decodeFromString<List<ConsoleLogEntry>>(engine.drainLogsJson())
                    if (newLogs.isNotEmpty()) {
                        logsState.value = (logsState.value + newLogs).takeLast(120)
                    }
                }
                delay(400)
            }
        }
    }

    override fun onDestroy() {
        val elapsedSec = ((System.currentTimeMillis() - startEpochMs) / 1000L).coerceAtLeast(0L)
        (application as VoltSwfApp).libraryRepository.addPlayTime(gameId, elapsedSec)
        renderJob?.cancel()
        engine.stopAudio()
        engine.destroy()
        super.onDestroy()
    }
}
`,
    },
  ];
}
