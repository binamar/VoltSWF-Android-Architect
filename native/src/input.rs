use ruffle_core::events::{
    KeyDescriptor, LogicalKey, MouseButton, MouseWheelDelta, PhysicalKey, PlayerEvent,
};

#[derive(Debug, Clone)]
pub enum NativeInputEvent {
    Key { key_code: i32, pressed: bool },
    MouseMove { x: f32, y: f32 },
    MouseButton { button: i32, x: f32, y: f32, pressed: bool },
    MouseWheel { delta_y: f32 },
}

impl NativeInputEvent {
    pub fn from_raw(kind: i32, code: i32, x: f32, y: f32, pressed: bool) -> Option<Self> {
        match kind {
            1 => Some(Self::Key { key_code: code, pressed }),
            2 => Some(Self::MouseMove { x, y }),
            3 => Some(Self::MouseButton { button: code, x, y, pressed }),
            4 => Some(Self::MouseWheel { delta_y: y }),
            _ => None,
        }
    }

    /// Translates Android KeyEvent / touch coordinates directly into real Ruffle PlayerEvents.
    pub fn into_ruffle_event(self) -> Option<PlayerEvent> {
        match self {
            Self::Key { key_code, pressed } => {
                let descriptor = android_keycode_to_descriptor(key_code)?;
                if pressed {
                    Some(PlayerEvent::KeyDown { key: descriptor })
                } else {
                    Some(PlayerEvent::KeyUp { key: descriptor })
                }
            }
            Self::MouseMove { x, y } => Some(PlayerEvent::MouseMove { x: x as f64, y: y as f64 }),
            Self::MouseButton { button, x, y, pressed } => {
                let btn = match button {
                    2 => MouseButton::Right,
                    3 => MouseButton::Middle,
                    _ => MouseButton::Left,
                };
                if pressed {
                    Some(PlayerEvent::MouseDown {
                        x: x as f64,
                        y: y as f64,
                        button: btn,
                        index: None,
                    })
                } else {
                    Some(PlayerEvent::MouseUp {
                        x: x as f64,
                        y: y as f64,
                        button: btn,
                    })
                }
            }
            Self::MouseWheel { delta_y } => Some(PlayerEvent::MouseWheel {
                delta: MouseWheelDelta::Lines(delta_y as f64),
            }),
        }
    }
}

/// Maps Android KeyEvent integer keycodes to Ruffle KeyDescriptor values.
fn android_keycode_to_descriptor(kc: i32) -> Option<KeyDescriptor> {
    let (physical, logical) = match kc {
        // DPAD Arrows
        19 => (PhysicalKey::ArrowUp, LogicalKey::Named(ruffle_core::events::NamedKey::ArrowUp)),
        20 => (PhysicalKey::ArrowDown, LogicalKey::Named(ruffle_core::events::NamedKey::ArrowDown)),
        21 => (PhysicalKey::ArrowLeft, LogicalKey::Named(ruffle_core::events::NamedKey::ArrowLeft)),
        22 => (PhysicalKey::ArrowRight, LogicalKey::Named(ruffle_core::events::NamedKey::ArrowRight)),
        // Common Game Keys
        62 => (PhysicalKey::Space, LogicalKey::Character(' ')),
        66 => (PhysicalKey::Enter, LogicalKey::Named(ruffle_core::events::NamedKey::Enter)),
        59 | 60 => (PhysicalKey::ShiftLeft, LogicalKey::Named(ruffle_core::events::NamedKey::Shift)),
        113 | 114 => (PhysicalKey::ControlLeft, LogicalKey::Named(ruffle_core::events::NamedKey::Control)),
        111 | 4 => (PhysicalKey::Escape, LogicalKey::Named(ruffle_core::events::NamedKey::Escape)),
        // Letters A-Z (Android KEYCODE_A = 29 .. KEYCODE_Z = 54)
        29..=54 => {
            let ch = (b'a' + (kc - 29) as u8) as char;
            let phys = match ch {
                'a' => PhysicalKey::KeyA, 'b' => PhysicalKey::KeyB, 'c' => PhysicalKey::KeyC,
                'd' => PhysicalKey::KeyD, 'e' => PhysicalKey::KeyE, 'f' => PhysicalKey::KeyF,
                'g' => PhysicalKey::KeyG, 'h' => PhysicalKey::KeyH, 'i' => PhysicalKey::KeyI,
                'j' => PhysicalKey::KeyJ, 'k' => PhysicalKey::KeyK, 'l' => PhysicalKey::KeyL,
                'm' => PhysicalKey::KeyM, 'n' => PhysicalKey::KeyN, 'o' => PhysicalKey::KeyO,
                'p' => PhysicalKey::KeyP, 'q' => PhysicalKey::KeyQ, 'r' => PhysicalKey::KeyR,
                's' => PhysicalKey::KeyS, 't' => PhysicalKey::KeyT, 'u' => PhysicalKey::KeyU,
                'v' => PhysicalKey::KeyV, 'w' => PhysicalKey::KeyW, 'x' => PhysicalKey::KeyX,
                'y' => PhysicalKey::KeyY, _ => PhysicalKey::KeyZ,
            };
            (phys, LogicalKey::Character(ch))
        }
        // Digits 0-9 (Android KEYCODE_0 = 7 .. KEYCODE_9 = 16)
        7..=16 => {
            let ch = (b'0' + (kc - 7) as u8) as char;
            (PhysicalKey::Unknown, LogicalKey::Character(ch))
        }
        _ => return None,
    };

    Some(KeyDescriptor {
        physical_key: physical,
        logical_key: logical,
        key_location: ruffle_core::events::KeyLocation::Standard,
    })
}
