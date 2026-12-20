package org.voltswf.emulator.model

import kotlinx.serialization.Serializable

@Serializable
data class ControlElement(
    val id: String,
    val label: String,
    val type: String, // dpad, joystick, touchpad, button, macro
    val xPercent: Float,
    val yPercent: Float,
    val sizeDp: Float,
    val rotationDeg: Float = 0f,
    val shape: String = "circle", // circle, rounded, square, diamond
    val opacity: Float = 0.85f,
    val deadzone: Float = 0.15f,
    val colorHex: String = "#334155",
    val bindType: String = "key", // key, mouse_button, analog_mouse, analog_arrows, macro_sequence
    val primaryKey: String = "SPACE",
    val macroKeys: List<String> = emptyList(),
    val gamepadButton: String? = null,
    val turboEnabled: Boolean = false,
    val turboRateHz: Int = 14
)

@Serializable
data class ControlProfile(
    val id: String,
    val name: String,
    val description: String = "",
    val touchpadSensitivity: Float = 1.0f,
    val hapticFeedback: Boolean = true,
    val elements: List<ControlElement> = emptyList()
)
