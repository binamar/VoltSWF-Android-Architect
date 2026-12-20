package org.voltswf.emulator.storage

import android.content.Context
import android.net.Uri
import androidx.documentfile.provider.DocumentFile
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.voltswf.emulator.model.EngineConfig
import org.voltswf.emulator.model.GameEntry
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
