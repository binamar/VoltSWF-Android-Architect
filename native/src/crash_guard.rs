use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::Arc;
use crate::metrics::LogRingBuffer;

pub fn run_guarded<T, F>(logs: &Arc<LogRingBuffer>, label: &str, f: F) -> Option<T>
where
    F: FnOnce() -> T,
{
    match catch_unwind(AssertUnwindSafe(f)) {
        Ok(value) => Some(value),
        Err(payload) => {
            let msg = if let Some(s) = payload.downcast_ref::<&str>() {
                (*s).to_string()
            } else if let Some(s) = payload.downcast_ref::<String>() {
                s.clone()
            } else {
                "Unknown Rust panic".to_string()
            };
            logs.push("ERROR", "CrashGuard", &format!("Contained fault in {label}: {msg}"));
            None
        }
    }
}
