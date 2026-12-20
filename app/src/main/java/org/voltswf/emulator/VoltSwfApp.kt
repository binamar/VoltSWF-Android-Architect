package org.voltswf.emulator

import android.app.Application
import org.voltswf.emulator.storage.ControlProfileStore
import org.voltswf.emulator.storage.LibraryRepository
import org.voltswf.emulator.storage.SaveStateManager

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
