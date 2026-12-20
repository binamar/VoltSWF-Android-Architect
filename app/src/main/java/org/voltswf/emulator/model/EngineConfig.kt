package org.voltswf.emulator.model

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
