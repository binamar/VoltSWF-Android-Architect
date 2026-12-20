package org.voltswf.emulator.model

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
