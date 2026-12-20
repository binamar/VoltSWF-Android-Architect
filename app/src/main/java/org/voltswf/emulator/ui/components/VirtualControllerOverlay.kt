package org.voltswf.emulator.ui.components

import android.view.KeyEvent
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import org.voltswf.emulator.model.ControlProfile
import kotlin.math.roundToInt

@Composable
fun VirtualControllerOverlay(
    profile: ControlProfile,
    onTrigger: (String, String, String, List<String>, Boolean, Int, Boolean) -> Unit,
    onTouchpadDelta: (Float, Float) -> Unit,
    onDirectionKey: (Int, Boolean) -> Unit
) {
    var size by remember { mutableStateOf(IntSize(1, 1)) }
    val density = LocalDensity.current

    Box(modifier = Modifier.fillMaxSize().onSizeChanged { size = it }) {
        profile.elements.forEach { el ->
            val shape = when (el.shape) {
                "square" -> RoundedCornerShape(6.dp)
                "rounded" -> RoundedCornerShape(14.dp)
                else -> CircleShape
            }
            val sizePx = with(density) { el.sizeDp.dp.toPx() }
            val halfPx = sizePx / 2f

            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .offset {
                        IntOffset(
                            ((el.xPercent / 100f) * size.width - halfPx).roundToInt(),
                            ((el.yPercent / 100f) * size.height - halfPx).roundToInt()
                        )
                    }
                    .size(el.sizeDp.dp)
                    .rotate(el.rotationDeg)
                    .alpha(el.opacity)
                    .background(Color(android.graphics.Color.parseColor(el.colorHex)), shape)
                    .pointerInput(el.id, sizePx) {
                        when (el.type) {
                            "touchpad" -> {
                                var absX = 512f
                                var absY = 288f
                                detectDragGestures { change, drag ->
                                    change.consume()
                                    absX = (absX + drag.x * profile.touchpadSensitivity).coerceIn(0f, 1920f)
                                    absY = (absY + drag.y * profile.touchpadSensitivity).coerceIn(0f, 1080f)
                                    onTouchpadDelta(absX, absY)
                                }
                            }
                            "dpad", "joystick" -> {
                                awaitEachGesture {
                                    val down = awaitFirstDown(requireUnconsumed = false)
                                    var prevUp = false
                                    var prevDown = false
                                    var prevLeft = false
                                    var prevRight = false
                                    fun updateDirs(x: Float, y: Float) {
                                        val nx = ((x - halfPx) / halfPx).coerceIn(-1f, 1f)
                                        val ny = ((y - halfPx) / halfPx).coerceIn(-1f, 1f)
                                        val dz = el.deadzone.coerceIn(0.05f, 0.5f)
                                        val u = ny < -dz
                                        val d = ny > dz
                                        val l = nx < -dz
                                        val r = nx > dz
                                        if (u != prevUp) { onDirectionKey(KeyEvent.KEYCODE_DPAD_UP, u); prevUp = u }
                                        if (d != prevDown) { onDirectionKey(KeyEvent.KEYCODE_DPAD_DOWN, d); prevDown = d }
                                        if (l != prevLeft) { onDirectionKey(KeyEvent.KEYCODE_DPAD_LEFT, l); prevLeft = l }
                                        if (r != prevRight) { onDirectionKey(KeyEvent.KEYCODE_DPAD_RIGHT, r); prevRight = r }
                                    }
                                    updateDirs(down.position.x, down.position.y)
                                    while (true) {
                                        val ev = awaitPointerEvent()
                                        val p = ev.changes.firstOrNull { it.id == down.id } ?: break
                                        if (!p.pressed) break
                                        p.consume()
                                        updateDirs(p.position.x, p.position.y)
                                    }
                                    if (prevUp) onDirectionKey(KeyEvent.KEYCODE_DPAD_UP, false)
                                    if (prevDown) onDirectionKey(KeyEvent.KEYCODE_DPAD_DOWN, false)
                                    if (prevLeft) onDirectionKey(KeyEvent.KEYCODE_DPAD_LEFT, false)
                                    if (prevRight) onDirectionKey(KeyEvent.KEYCODE_DPAD_RIGHT, false)
                                }
                            }
                            else -> {
                                awaitEachGesture {
                                    awaitFirstDown(requireUnconsumed = false)
                                    onTrigger(el.id, el.bindType, el.primaryKey, el.macroKeys, el.turboEnabled, el.turboRateHz, true)
                                    waitForUpOrCancellation()
                                    onTrigger(el.id, el.bindType, el.primaryKey, el.macroKeys, el.turboEnabled, el.turboRateHz, false)
                                }
                            }
                        }
                    }
            ) {
                Text(el.label, color = Color.White)
            }
        }
    }
}
