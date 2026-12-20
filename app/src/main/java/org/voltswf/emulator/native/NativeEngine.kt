package org.voltswf.emulator.native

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
