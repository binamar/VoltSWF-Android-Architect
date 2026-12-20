package org.voltswf.emulator.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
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
fun ControlEditorScreen(
    profiles: List<ControlProfile>,
    modifier: Modifier = Modifier,
    onProfilesChange: (List<ControlProfile>) -> Unit
) {
    var activeIndex by remember { mutableIntStateOf(0) }
    var canvasSize by remember { mutableStateOf(IntSize(1, 1)) }
    val density = LocalDensity.current
    val active = profiles.getOrNull(activeIndex) ?: return

    Column(modifier = modifier.fillMaxSize().padding(16.dp)) {
        Text("Freeform Control Editor — ${active.name}", style = MaterialTheme.typography.titleLarge)
        Spacer(Modifier.height(10.dp))
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .background(Color(0xFF0E131D), RoundedCornerShape(10.dp))
                .onSizeChanged { canvasSize = it }
        ) {
            active.elements.forEachIndexed { idx, el ->
                val shape = when (el.shape) {
                    "square" -> RoundedCornerShape(4.dp)
                    "rounded" -> RoundedCornerShape(12.dp)
                    else -> CircleShape
                }
                val halfPx = with(density) { (el.sizeDp.dp.toPx()) / 2f }

                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .offset {
                            IntOffset(
                                ((el.xPercent / 100f) * canvasSize.width - halfPx).roundToInt(),
                                ((el.yPercent / 100f) * canvasSize.height - halfPx).roundToInt()
                            )
                        }
                        .size(el.sizeDp.dp)
                        .rotate(el.rotationDeg)
                        .alpha(el.opacity)
                        .background(Color(android.graphics.Color.parseColor(el.colorHex)), shape)
                        .pointerInput(el.id, canvasSize) {
                            detectDragGestures { change, drag ->
                                change.consume()
                                val nx = (el.xPercent + (drag.x / canvasSize.width) * 100f).coerceIn(5f, 95f)
                                val ny = (el.yPercent + (drag.y / canvasSize.height) * 100f).coerceIn(5f, 95f)
                                val nextElements = active.elements.toMutableList()
                                nextElements[idx] = el.copy(xPercent = nx, yPercent = ny)
                                val nextProfiles = profiles.toMutableList()
                                nextProfiles[activeIndex] = active.copy(elements = nextElements)
                                onProfilesChange(nextProfiles)
                            }
                        }
                ) {
                    Text(el.label, color = Color.White, style = MaterialTheme.typography.labelSmall)
                }
            }
        }
    }
}
