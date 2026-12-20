package org.voltswf.emulator.emulator

import android.annotation.SuppressLint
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
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.voltswf.emulator.VoltSwfApp
import org.voltswf.emulator.input.GamepadInputRouter
import org.voltswf.emulator.model.ConsoleLogEntry
import org.voltswf.emulator.model.DebugTelemetry
import org.voltswf.emulator.native.NativeEngine
import org.voltswf.emulator.ui.components.VirtualControllerOverlay
import org.voltswf.emulator.ui.screens.DebugOverlayHud
import org.voltswf.emulator.ui.theme.VoltSwfTheme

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

    @SuppressLint("ClickableViewAccessibility")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        router = GamepadInputRouter(engine, lifecycleScope)
        gameId = intent.getStringExtra("game_id") ?: "direct_launch"
        activeProfileId = intent.getStringExtra("profile_id") ?: "arcade_platformer"
        val fileUriStr = intent.getStringExtra("file_uri") ?: intent.data?.toString()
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
                val bytes = runCatching {
                    contentResolver.openInputStream(Uri.parse(fileUriStr))?.use { it.readBytes() }
                }.getOrNull()
                if (bytes != null && bytes.isNotEmpty()) {
                    val rc = engine.loadSwfBytes(bytes, gameId, fileName)
                    if (rc != 0) crashMessageState.value = "Failed to load SWF package (code $rc)."
                } else {
                    crashMessageState.value = "Unable to open SWF file URI."
                }
            }
        } else {
            crashMessageState.value = "No SWF file provided."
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
                            SurfaceView(ctx).apply {
                                holder.addCallback(this@EmulatorActivity)
                                // Forward direct finger taps/drags directly to Flash mouse events
                                setOnTouchListener { _, ev ->
                                    when (ev.actionMasked) {
                                        MotionEvent.ACTION_DOWN -> {
                                            engine.sendMouseMove(ev.x, ev.y)
                                            engine.sendMouseButton(1, ev.x, ev.y, true)
                                            true
                                        }
                                        MotionEvent.ACTION_MOVE -> {
                                            engine.sendMouseMove(ev.x, ev.y)
                                            true
                                        }
                                        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                                            engine.sendMouseButton(1, ev.x, ev.y, false)
                                            true
                                        }
                                        else -> false
                                    }
                                }
                            }
                        }
                    )
                    VirtualControllerOverlay(
                        profile = profile,
                        onTrigger = { id, bindType, key, macros, turbo, rate, pressed ->
                            router.triggerElement(id, bindType, key, macros, turbo, rate, pressed)
                        },
                        onTouchpadDelta = { dx, dy -> engine.sendMouseMove(dx, dy) },
                        onDirectionKey = { keyCode, pressed -> engine.sendKey(keyCode, pressed) }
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
