package org.voltswf.emulator.model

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
