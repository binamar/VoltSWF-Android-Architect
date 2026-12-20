package org.voltswf.emulator.storage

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
