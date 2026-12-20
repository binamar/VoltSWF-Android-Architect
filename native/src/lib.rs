//! VoltSWF native Rust Flash emulation engine.
//! Directly embeds ruffle_core (AVM1 + AVM2), ruffle_render_wgpu (Vulkan / GLES),
//! real PlayerBuilder lifecycle, offline ZIP/SWF asset navigator, .sol storage backend,
//! real AudioMixer output for Oboe, and panic-safe crash isolation.

pub mod audio;
pub mod config;
pub mod crash_guard;
pub mod input;
pub mod metrics;
pub mod navigator;
pub mod renderer;
pub mod storage;
pub mod vm_host;

use std::ffi::{CStr, CString};
use std::os::raw::{c_char, c_double, c_float, c_int, c_void};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use once_cell::sync::OnceCell;
use parking_lot::Mutex;

use crate::config::NativeEngineConfig;
use crate::crash_guard::run_guarded;
use crate::input::NativeInputEvent;
use crate::metrics::LogRingBuffer;
use crate::vm_host::EmulatorInstance;

static LOGGER_INIT: OnceCell<()> = OnceCell::new();
static LOG_BUFFER: OnceCell<Arc<LogRingBuffer>> = OnceCell::new();

pub struct VoltEngineHandle {
    instance: Mutex<EmulatorInstance>,
    running: Arc<AtomicBool>,
    logs: Arc<LogRingBuffer>,
}

fn ensure_logger() -> Arc<LogRingBuffer> {
    LOGGER_INIT.get_or_init(|| {
        android_logger::init_once(
            android_logger::Config::default()
                .with_max_level(log::LevelFilter::Info)
                .with_tag("VoltSWF-Rust"),
        );
    });
    LOG_BUFFER.get_or_init(|| Arc::new(LogRingBuffer::new(512))).clone()
}

unsafe fn cstr_to_string(ptr: *const c_char) -> String {
    if ptr.is_null() {
        return String::new();
    }
    CStr::from_ptr(ptr).to_string_lossy().into_owned()
}

#[no_mangle]
pub extern "C" fn voltswf_create(
    config_json: *const c_char,
    storage_dir: *const c_char,
) -> *mut VoltEngineHandle {
    let logs = ensure_logger();
    let result = run_guarded(&logs, "voltswf_create", || {
        let cfg_str = unsafe { cstr_to_string(config_json) };
        let storage = unsafe { cstr_to_string(storage_dir) };
        let cfg: NativeEngineConfig = serde_json::from_str(&cfg_str).unwrap_or_default();

        logs.push(
            "INFO",
            "RustCore",
            &format!(
                "Initialized ruffle_core host (backend={}, scale={:.2}x, fps_cap={}, sample_rate={}Hz)",
                cfg.graphics_backend, cfg.resolution_scale, cfg.target_fps_cap, cfg.sample_rate_hz
            ),
        );

        let instance = EmulatorInstance::new(cfg, storage, logs.clone());
        Box::into_raw(Box::new(VoltEngineHandle {
            instance: Mutex::new(instance),
            running: Arc::new(AtomicBool::new(false)),
            logs: logs.clone(),
        }))
    });

    result.unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "C" fn voltswf_destroy(handle: *mut VoltEngineHandle) {
    if handle.is_null() {
        return;
    }
    unsafe {
        let boxed = Box::from_raw(handle);
        boxed.running.store(false, Ordering::SeqCst);
        boxed.instance.lock().shutdown();
    }
}

#[no_mangle]
pub extern "C" fn voltswf_attach_surface(
    handle: *mut VoltEngineHandle,
    anw_ptr: *mut c_void,
    width: c_int,
    height: c_int,
) -> c_int {
    if handle.is_null() || anw_ptr.is_null() {
        return -1;
    }
    let eng = unsafe { &*handle };
    run_guarded(&eng.logs, "attach_surface", || {
        let mut inst = eng.instance.lock();
        match inst.attach_window(anw_ptr, width.max(1) as u32, height.max(1) as u32) {
            Ok(_) => 0,
            Err(err) => {
                eng.logs.push("ERROR", "Renderer", &format!("Surface attach failed: {err}"));
                -2
            }
        }
    })
    .unwrap_or(-3)
}

#[no_mangle]
pub extern "C" fn voltswf_resize_surface(
    handle: *mut VoltEngineHandle,
    width: c_int,
    height: c_int,
) {
    if handle.is_null() {
        return;
    }
    let eng = unsafe { &*handle };
    let _ = run_guarded(&eng.logs, "resize_surface", || {
        eng.instance.lock().resize(width.max(1) as u32, height.max(1) as u32);
    });
}

#[no_mangle]
pub extern "C" fn voltswf_load_swf_bytes(
    handle: *mut VoltEngineHandle,
    data: *const u8,
    len: usize,
    game_id: *const c_char,
    file_name: *const c_char,
) -> c_int {
    if handle.is_null() || data.is_null() || len == 0 {
        return -1;
    }
    let eng = unsafe { &*handle };
    let bytes = unsafe { std::slice::from_raw_parts(data, len) }.to_vec();
    let gid = unsafe { cstr_to_string(game_id) };
    let fname = unsafe { cstr_to_string(file_name) };

    run_guarded(&eng.logs, "load_swf_bytes", || {
        match eng.instance.lock().load_package(&bytes, &gid, &fname) {
            Ok(_) => {
                eng.running.store(true, Ordering::SeqCst);
                0
            }
            Err(err) => {
                eng.logs.push("ERROR", "Loader", &format!("Load error: {err}"));
                -2
            }
        }
    })
    .unwrap_or(-3)
}

#[no_mangle]
pub extern "C" fn voltswf_tick_and_render(
    handle: *mut VoltEngineHandle,
    dt_ms: c_double,
) -> c_int {
    if handle.is_null() {
        return -1;
    }
    let eng = unsafe { &*handle };
    if !eng.running.load(Ordering::Relaxed) {
        return 0;
    }
    run_guarded(&eng.logs, "tick_and_render", || eng.instance.lock().tick_frame(dt_ms))
        .unwrap_or(-99)
}

#[no_mangle]
pub extern "C" fn voltswf_update_config(
    handle: *mut VoltEngineHandle,
    config_json: *const c_char,
) -> c_int {
    if handle.is_null() {
        return -1;
    }
    let eng = unsafe { &*handle };
    let json = unsafe { cstr_to_string(config_json) };
    run_guarded(&eng.logs, "update_config", || {
        if let Ok(cfg) = serde_json::from_str::<NativeEngineConfig>(&json) {
            eng.instance.lock().apply_config(cfg);
            0
        } else {
            eng.logs.push("WARN", "Config", "Rejected malformed engine config JSON.");
            -2
        }
    })
    .unwrap_or(-3)
}

/// Real-time lock-free audio callback called from C++20 Oboe thread.
#[no_mangle]
pub extern "C" fn voltswf_push_audio_samples(
    handle: *mut VoltEngineHandle,
    out_interleaved: *mut c_float,
    num_frames: usize,
) -> usize {
    if handle.is_null() || out_interleaved.is_null() {
        return 0;
    }
    let eng = unsafe { &*handle };
    let slice = unsafe { std::slice::from_raw_parts_mut(out_interleaved, num_frames * 2) };
    if let Some(mut inst) = eng.instance.try_lock() {
        inst.audio_handle.mix_stereo_f32(slice);
        num_frames
    } else {
        slice.fill(0.0);
        0
    }
}

#[no_mangle]
pub extern "C" fn voltswf_send_input(
    handle: *mut VoltEngineHandle,
    kind: c_int,
    code: c_int,
    x: c_float,
    y: c_float,
    pressed: c_int,
) {
    if handle.is_null() {
        return;
    }
    let eng = unsafe { &*handle };
    if let Some(event) = NativeInputEvent::from_raw(kind, code, x, y, pressed != 0) {
        eng.instance.lock().enqueue_input(event);
    }
}

#[no_mangle]
pub extern "C" fn voltswf_save_snapshot(
    handle: *mut VoltEngineHandle,
    out_path: *const c_char,
) -> c_int {
    if handle.is_null() {
        return -1;
    }
    let eng = unsafe { &*handle };
    let path = unsafe { cstr_to_string(out_path) };
    run_guarded(&eng.logs, "save_snapshot", || {
        eng.instance.lock().save_state_snapshot(&path).map(|_| 0).unwrap_or(-2)
    })
    .unwrap_or(-3)
}

#[no_mangle]
pub extern "C" fn voltswf_load_snapshot(
    handle: *mut VoltEngineHandle,
    in_path: *const c_char,
) -> c_int {
    if handle.is_null() {
        return -1;
    }
    let eng = unsafe { &*handle };
    let path = unsafe { cstr_to_string(in_path) };
    run_guarded(&eng.logs, "load_snapshot", || {
        eng.instance.lock().load_state_snapshot(&path).map(|_| 0).unwrap_or(-2)
    })
    .unwrap_or(-3)
}

#[no_mangle]
pub extern "C" fn voltswf_get_telemetry_json(handle: *mut VoltEngineHandle) -> *mut c_char {
    if handle.is_null() {
        return std::ptr::null_mut();
    }
    let eng = unsafe { &*handle };
    let json = eng.instance.lock().metrics_json();
    CString::new(json).map(|s| s.into_raw()).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "C" fn voltswf_drain_logs_json(handle: *mut VoltEngineHandle) -> *mut c_char {
    if handle.is_null() {
        return std::ptr::null_mut();
    }
    let eng = unsafe { &*handle };
    let json = eng.logs.drain_json();
    CString::new(json).map(|s| s.into_raw()).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "C" fn voltswf_free_string(ptr: *mut c_char) {
    if !ptr.is_null() {
        unsafe {
            let _ = CString::from_raw(ptr);
        }
    }
}
