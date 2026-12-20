package org.voltswf.emulator.storage

import android.content.Context
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.voltswf.emulator.model.ControlProfile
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
