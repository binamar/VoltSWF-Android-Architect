use std::collections::VecDeque;
use parking_lot::Mutex;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct NativeLogEntry {
    pub level: String,
    pub source: String,
    pub message: String,
}

pub struct LogRingBuffer {
    cap: usize,
    items: Mutex<VecDeque<NativeLogEntry>>,
}

impl LogRingBuffer {
    pub fn new(cap: usize) -> Self {
        Self {
            cap,
            items: Mutex::new(VecDeque::with_capacity(cap)),
        }
    }

    pub fn push(&self, level: &str, source: &str, message: &str) {
        let mut guard = self.items.lock();
        if guard.len() >= self.cap {
            guard.pop_front();
        }
        guard.push_back(NativeLogEntry {
            level: level.into(),
            source: source.into(),
            message: message.into(),
        });
    }

    pub fn drain_json(&self) -> String {
        let mut guard = self.items.lock();
        let drained: Vec<NativeLogEntry> = guard.drain(..).collect();
        serde_json::to_string(&drained).unwrap_or_else(|_| "[]".into())
    }
}
