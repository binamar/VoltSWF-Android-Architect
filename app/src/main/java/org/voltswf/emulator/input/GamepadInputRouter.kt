package org.voltswf.emulator.input

import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.voltswf.emulator.model.ControlProfile
import org.voltswf.emulator.native.NativeEngine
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
            else -> KeyEvent.keyCodeFromString("KEYCODE_${name.uppercase()}")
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
