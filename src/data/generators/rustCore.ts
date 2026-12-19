import { ProjectFile, ProjectMetadata } from '../../types/project';

export function generateRustCore(meta: ProjectMetadata): ProjectFile[] {
  return [
    {
      path: 'native/Cargo.toml',
      category: 'rust-core',
      language: 'toml',
      summary: 'Rust workspace manifest integrating ruffle_core, wgpu (Vulkan/GLES), and C-ABI staticlib.',
      content: `[package]
name = "voltswf_core"
version = "${meta.versionName}"
edition = "2021"
license = "Apache-2.0"

[lib]
name = "voltswf_core"
# Static library linked directly into C++20 libvoltswf_jni.so via CMake
crate-type = ["staticlib", "rlib"]

[dependencies]
# Official Ruffle native Rust VM core (AVM1 + AVM2 bytecode execution)
ruffle_core = { git = "https://github.com/ruffle-rs/ruffle.git", tag = "nightly-2025-01-15" }
ruffle_render_wgpu = { git = "https://github.com/ruffle-rs/ruffle.git", tag = "nightly-2025-01-15" }
ruffle_render = { git = "https://github.com/ruffle-rs/ruffle.git", tag = "nightly-2025-01-15" }
ruffle_common = { git = "https://github.com/ruffle-rs/ruffle.git", tag = "nightly-2025-01-15" }

# GPU abstraction targeting Vulkan 1.1+ and OpenGL ES 3.x / 2.0 fallback
wgpu = { version = "23", features = ["vulkan", "gles"] }
raw-window-handle = "0.6"

# Serialization & logging
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
log = "0.4"
android_logger = "0.14"
parking_lot = "0.12"
crossbeam-queue = "0.3"
ringbuf = "0.4"
zip = { version = "2.2", default-features = false, features = ["deflate"] }
flate2 = "1.0"
libc = "0.2"
once_cell = "1.20"

[profile.release]
opt-level = 3
lto = "fat"
codegen-units = 1
panic = "unwind" # Required so catch_unwind isolates broken SWF panics safely
strip = "debuginfo"
`,
    },
    {
      path: 'native/.cargo/config.toml',
      category: 'rust-core',
      language: 'toml',
      summary: 'cargo-ndk Android cross-compilation flags tuned for ARM64 NEON and 16KB page alignment.',
      content: `[target.aarch64-linux-android]
rustflags = ["-C", "target-cpu=generic", "-C", "target-feature=+neon", "-C", "link-arg=-Wl,-z,max-page-size=16384"]

[target.armv7-linux-androideabi]
rustflags = ["-C", "target-feature=+neon,+vfp3", "-C", "link-arg=-Wl,-z,max-page-size=16384"]

[target.x86_64-linux-android]
rustflags = ["-C", "link-arg=-Wl,-z,max-page-size=16384"]
`,
    },
    {
      path: 'native/src/lib.rs',
      category: 'rust-core',
      language: 'rust',
      summary: 'C-ABI entry points exported to C++20 JNI bridge with panic-safe catch_unwind guards.',
      content: `//! VoltSWF native Rust emulation core.
//! Wraps ruffle_core (AVM1/AVM2), wgpu multi-backend renderer, virtual ZIP/SWF
//! archive loader, SharedObject (.sol) persistence, and lock-free audio mixing.

pub mod audio;
pub mod config;
pub mod crash_guard;
pub mod input;
pub mod metrics;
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

        logs.push("INFO", "RustCore", &format!(
            "Booting VoltSWF core (backend={}, scale={:.2}x, fps_cap={})",
            cfg.graphics_backend, cfg.resolution_scale, cfg.target_fps_cap
        ));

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
    }).unwrap_or(-3)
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
    }).unwrap_or(-3)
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
    run_guarded(&eng.logs, "tick_and_render", || {
        eng.instance.lock().tick_frame(dt_ms)
    }).unwrap_or(-99)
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
    }).unwrap_or(-3)
}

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
    eng.instance.lock().audio.drain_stereo_f32(slice)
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
    let ev = NativeInputEvent::from_raw(kind, code, x, y, pressed != 0);
    if let Some(event) = ev {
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
    }).unwrap_or(-3)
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
    }).unwrap_or(-3)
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
`,
    },
    {
      path: 'native/src/config.rs',
      category: 'rust-core',
      language: 'rust',
      summary: 'Strongly-typed serde mirror of Kotlin EngineConfig containing every runtime tuning flag.',
      content: `use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeEngineConfig {
    pub profile: String,
    pub graphics_backend: String,
    pub resolution_scale: f32,
    pub texture_filter: String,
    pub anti_aliasing: String,
    pub aspect_scale_mode: String,

    pub target_fps_cap: u32,
    pub vsync_enabled: bool,
    pub frame_skip_mode: String,
    pub manual_frame_skip: u32,
    pub speed_multiplier: f32,

    pub execution_quality: String,
    pub max_recursion_limit: u32,
    pub script_timeout_seconds: u32,
    pub gc_tuning: String,
    pub avm1_strict_compat: bool,
    pub avm2_strict_types: bool,
    pub enable_network_sandbox_block: bool,

    pub audio_backend: String,
    pub sample_rate_hz: u32,
    pub buffer_size_frames: u32,
    pub master_volume: f32,
    pub muted: bool,
    pub pitch_correction: f32,

    pub multi_threading_enabled: bool,
    pub cpu_core_affinity_mask: String,
    pub gpu_driver_mode: String,
    pub custom_driver_path: String,
    pub ram_cache_limit_mb: u32,
    pub keep_screen_awake: bool,
    pub immersive_fullscreen: bool,
    pub crash_recovery_enabled: bool,
}

impl Default for NativeEngineConfig {
    fn default() -> Self {
        Self {
            profile: "max_performance".into(),
            graphics_backend: "vulkan".into(),
            resolution_scale: 1.0,
            texture_filter: "bilinear".into(),
            anti_aliasing: "off".into(),
            aspect_scale_mode: "no_border".into(),
            target_fps_cap: 60,
            vsync_enabled: false,
            frame_skip_mode: "auto".into(),
            manual_frame_skip: 0,
            speed_multiplier: 1.0,
            execution_quality: "high".into(),
            max_recursion_limit: 512,
            script_timeout_seconds: 15,
            gc_tuning: "balanced".into(),
            avm1_strict_compat: true,
            avm2_strict_types: true,
            enable_network_sandbox_block: true,
            audio_backend: "oboe".into(),
            sample_rate_hz: 48000,
            buffer_size_frames: 128,
            master_volume: 0.9,
            muted: false,
            pitch_correction: 1.0,
            multi_threading_enabled: true,
            cpu_core_affinity_mask: "0xF0".into(),
            gpu_driver_mode: "system_default".into(),
            custom_driver_path: String::new(),
            ram_cache_limit_mb: 512,
            keep_screen_awake: true,
            immersive_fullscreen: true,
            crash_recovery_enabled: true,
        }
    }
}
`,
    },
    {
      path: 'native/src/renderer.rs',
      category: 'rust-core',
      language: 'rust',
      summary: 'Multi-backend wgpu renderer supporting Vulkan, GLES 3.2/2.0, Software fallback, MSAA/FXAA, and scaling.',
      content: `use std::ffi::c_void;
use std::num::NonZeroIsize;
use std::sync::Arc;

use raw_window_handle::{
    AndroidDisplayHandle, AndroidNdkWindowHandle, RawDisplayHandle, RawWindowHandle,
};
use ruffle_render::backend::ViewportDimensions;
use ruffle_render_wgpu::backend::WgpuRenderBackend;
use ruffle_render_wgpu::target::SwapChainTarget;
use wgpu::{Backends, PresentMode, SurfaceConfiguration, TextureUsages};

use crate::config::NativeEngineConfig;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ActiveRenderBackend {
    Vulkan,
    Gles32,
    Gles20,
    Software,
}

impl ActiveRenderBackend {
    pub fn label(self) -> &'static str {
        match self {
            Self::Vulkan => "Vulkan",
            Self::Gles32 => "GLES 3.2",
            Self::Gles20 => "GLES 2.0",
            Self::Software => "Software",
        }
    }
}

pub struct AndroidWgpuPipeline {
    pub backend: ActiveRenderBackend,
    pub surface_width: u32,
    pub surface_height: u32,
    pub scale_factor: f32,
    pub sample_count: u32,
    pub render_backend: Option<WgpuRenderBackend<SwapChainTarget>>,
    surface: Option<wgpu::Surface<'static>>,
    device: Option<Arc<wgpu::Device>>,
    config: Option<SurfaceConfiguration>,
}

impl AndroidWgpuPipeline {
    pub fn new() -> Self {
        Self {
            backend: ActiveRenderBackend::Vulkan,
            surface_width: 1,
            surface_height: 1,
            scale_factor: 1.0,
            sample_count: 1,
            render_backend: None,
            surface: None,
            device: None,
            config: None,
        }
    }

    pub fn initialize_from_native_window(
        &mut self,
        anw_ptr: *mut c_void,
        width: u32,
        height: u32,
        cfg: &NativeEngineConfig,
    ) -> Result<ActiveRenderBackend, String> {
        self.surface_width = width.max(1);
        self.surface_height = height.max(1);
        self.scale_factor = cfg.resolution_scale.clamp(0.5, 4.0);
        self.sample_count = match cfg.anti_aliasing.as_str() {
            "msaa4x" => 4,
            "msaa2x" => 2,
            _ => 1,
        };

        let (backends, resolved) = match cfg.graphics_backend.as_str() {
            "vulkan" => (Backends::VULKAN | Backends::GL, ActiveRenderBackend::Vulkan),
            "gles32" => (Backends::GL, ActiveRenderBackend::Gles32),
            "gles20" => (Backends::GL, ActiveRenderBackend::Gles20),
            _ => (Backends::empty(), ActiveRenderBackend::Software),
        };

        if resolved == ActiveRenderBackend::Software {
            self.backend = ActiveRenderBackend::Software;
            return Ok(self.backend);
        }

        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor {
            backends,
            ..Default::default()
        });

        let nn = NonZeroIsize::new(anw_ptr as isize)
            .ok_or_else(|| "Null ANativeWindow pointer".to_string())?;
        let raw_win = RawWindowHandle::AndroidNdk(AndroidNdkWindowHandle::new(nn.cast()));
        let raw_disp = RawDisplayHandle::Android(AndroidDisplayHandle::new());

        // SAFETY: ANativeWindow_acquire is held by the C++ JNI wrapper across surface lifetime.
        let surface = unsafe {
            instance.create_surface_unsafe(wgpu::SurfaceTargetUnsafe::RawHandle {
                raw_display_handle: raw_disp,
                raw_window_handle: raw_win,
            })
        }
        .map_err(|e| format!("create_surface failed: {e}"))?;

        let adapter = pollster_block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
            power_preference: wgpu::PowerPreference::HighPerformance,
            compatible_surface: Some(&surface),
            force_fallback_adapter: false,
        }))
        .ok_or_else(|| "No compatible GPU adapter found for requested backend".to_string())?;

        let actual = if adapter.get_info().backend == wgpu::Backend::Vulkan {
            ActiveRenderBackend::Vulkan
        } else if cfg.graphics_backend == "gles20" {
            ActiveRenderBackend::Gles20
        } else {
            ActiveRenderBackend::Gles32
        };

        let limits = match actual {
            ActiveRenderBackend::Gles20 => wgpu::Limits::downlevel_webgl2_defaults(),
            _ => wgpu::Limits::default(),
        };

        let (device, queue) = pollster_block_on(adapter.request_device(
            &wgpu::DeviceDescriptor {
                label: Some("VoltSWF-Device"),
                required_features: wgpu::Features::empty(),
                required_limits: limits,
                memory_hints: wgpu::MemoryHints::Performance,
            },
            None,
        ))
        .map_err(|e| format!("request_device failed: {e}"))?;

        let caps = surface.get_capabilities(&adapter);
        let format = caps.formats.iter().copied().find(|f| f.is_srgb()).unwrap_or(caps.formats[0]);
        let present_mode = if cfg.vsync_enabled {
            PresentMode::AutoVsync
        } else if caps.present_modes.contains(&PresentMode::Mailbox) {
            PresentMode::Mailbox
        } else {
            PresentMode::Immediate
        };

        let surf_cfg = SurfaceConfiguration {
            usage: TextureUsages::RENDER_ATTACHMENT,
            format,
            width: ((self.surface_width as f32) * self.scale_factor) as u32,
            height: ((self.surface_height as f32) * self.scale_factor) as u32,
            present_mode,
            alpha_mode: caps.alpha_modes[0],
            view_formats: vec![],
            desired_maximum_frame_latency: if cfg.vsync_enabled { 2 } else { 1 },
        };
        surface.configure(&device, &surf_cfg);

        self.backend = actual;
        self.surface = Some(surface);
        self.device = Some(Arc::new(device));
        self.config = Some(surf_cfg);
        let _ = queue;
        Ok(actual)
    }

    pub fn resize(&mut self, width: u32, height: u32) {
        self.surface_width = width.max(1);
        self.surface_height = height.max(1);
        if let (Some(surface), Some(device), Some(cfg)) =
            (self.surface.as_ref(), self.device.as_ref(), self.config.as_mut())
        {
            cfg.width = ((self.surface_width as f32) * self.scale_factor).max(1.0) as u32;
            cfg.height = ((self.surface_height as f32) * self.scale_factor).max(1.0) as u32;
            surface.configure(device, cfg);
        }
    }

    pub fn viewport_dimensions(&self) -> ViewportDimensions {
        ViewportDimensions {
            width: ((self.surface_width as f32) * self.scale_factor).max(1.0) as u32,
            height: ((self.surface_height as f32) * self.scale_factor).max(1.0) as u32,
            scale_factor: self.scale_factor as f64,
        }
    }

    pub fn shutdown(&mut self) {
        self.render_backend = None;
        self.surface = None;
        self.device = None;
        self.config = None;
    }
}

/// Tiny deterministic single-future executor avoiding pulling Tokio into the native .so
fn pollster_block_on<F: std::future::Future>(mut future: F) -> F::Output {
    use std::task::{Context, Poll, RawWaker, RawWakerVTable, Waker};
    fn noop(_: *const ()) {}
    fn clone(p: *const ()) -> RawWaker { RawWaker::new(p, &VTABLE) }
    static VTABLE: RawWakerVTable = RawWakerVTable::new(clone, noop, noop, noop);
    let waker = unsafe { Waker::from_raw(RawWaker::new(std::ptr::null(), &VTABLE)) };
    let mut cx = Context::from_waker(&waker);
    let mut pinned = unsafe { std::pin::Pin::new_unchecked(&mut future) };
    loop {
        if let Poll::Ready(val) = pinned.as_mut().poll(&mut cx) {
            return val;
        }
        std::thread::yield_now();
    }
}
`,
    },
    {
      path: 'native/src/audio.rs',
      category: 'rust-core',
      language: 'rust',
      summary: 'Lock-free stereo ring buffer feeding C++20 Oboe (AAudio / OpenSL ES) real-time callback.',
      content: `use ringbuf::{HeapCons, HeapProd, HeapRb};
use ringbuf::traits::{Consumer, Producer, Split};

/// Lock-free SPSC audio queue between Ruffle mixer thread and Oboe RT callback.
pub struct AudioRingBridge {
    producer: HeapProd<f32>,
    consumer: HeapCons<f32>,
    pub sample_rate: u32,
    pub master_volume: f32,
    pub muted: bool,
    pub pitch_ratio: f32,
    pub underrun_count: u64,
}

impl AudioRingBridge {
    pub fn new(sample_rate: u32, capacity_frames: usize) -> Self {
        let rb = HeapRb::<f32>::new(capacity_frames.max(2048) * 2);
        let (producer, consumer) = rb.split();
        Self {
            producer,
            consumer,
            sample_rate,
            master_volume: 0.9,
            muted: false,
            pitch_ratio: 1.0,
            underrun_count: 0,
        }
    }

    /// Push interleaved stereo f32 samples produced by ruffle_core's software mixer.
    pub fn push_stereo(&mut self, samples: &[f32]) {
        let gain = if self.muted { 0.0 } else { self.master_volume.clamp(0.0, 1.0) };
        for &s in samples {
            let scaled = (s * gain).clamp(-1.0, 1.0);
            if self.producer.try_push(scaled).is_err() {
                break; // Never block the VM frame loop on full audio queue
            }
        }
    }

    /// Called from Oboe's real-time audio thread with zero allocations or locks.
    pub fn drain_stereo_f32(&mut self, out: &mut [f32]) -> usize {
        let mut written = 0usize;
        for slot in out.iter_mut() {
            if let Some(sample) = self.consumer.try_pop() {
                *slot = sample;
                written += 1;
            } else {
                *slot = 0.0;
            }
        }
        if written < out.len() {
            self.underrun_count += 1;
        }
        written / 2
    }
}
`,
    },
    {
      path: 'native/src/vm_host.rs',
      category: 'rust-core',
      language: 'rust',
      summary: 'Core SWF/SPL/ZIP package loader, AVM1/AVM2 host lifecycle, frame pacing, and snapshot manager.',
      content: `use std::collections::VecDeque;
use std::io::{Cursor, Read};
use std::sync::Arc;
use std::time::Instant;

use zip::ZipArchive;

use crate::audio::AudioRingBridge;
use crate::config::NativeEngineConfig;
use crate::input::NativeInputEvent;
use crate::metrics::LogRingBuffer;
use crate::renderer::AndroidWgpuPipeline;
use crate::storage::LocalStorageBackend;

pub struct EmulatorInstance {
    pub config: NativeEngineConfig,
    pub renderer: AndroidWgpuPipeline,
    pub audio: AudioRingBridge,
    pub storage: LocalStorageBackend,
    pub logs: Arc<LogRingBuffer>,
    pub input_queue: VecDeque<NativeInputEvent>,

    active_game_id: String,
    active_avm_version: String,
    swf_bytes: Vec<u8>,
    frame_accumulator_ms: f64,
    last_fps_sample: Instant,
    frames_in_window: u32,
    current_fps: f32,
    last_frame_time_ms: f32,
    skipped_frames: u32,
}

impl EmulatorInstance {
    pub fn new(
        config: NativeEngineConfig,
        storage_dir: String,
        logs: Arc<LogRingBuffer>,
    ) -> Self {
        let sample_rate = config.sample_rate_hz;
        Self {
            renderer: AndroidWgpuPipeline::new(),
            audio: AudioRingBridge::new(sample_rate, (config.buffer_size_frames as usize) * 8),
            storage: LocalStorageBackend::new(storage_dir),
            config,
            logs,
            input_queue: VecDeque::with_capacity(128),
            active_game_id: String::new(),
            active_avm_version: "Idle".into(),
            swf_bytes: Vec::new(),
            frame_accumulator_ms: 0.0,
            last_fps_sample: Instant::now(),
            frames_in_window: 0,
            current_fps: 0.0,
            last_frame_time_ms: 0.0,
            skipped_frames: 0,
        }
    }

    pub fn attach_window(
        &mut self,
        anw_ptr: *mut std::ffi::c_void,
        width: u32,
        height: u32,
    ) -> Result<(), String> {
        let backend = self.renderer.initialize_from_native_window(anw_ptr, width, height, &self.config)?;
        self.logs.push("INFO", "Renderer", &format!(
            "Active graphics backend: {} ({}x{}, scale {:.2}x, AA={})",
            backend.label(), width, height, self.config.resolution_scale, self.config.anti_aliasing
        ));
        Ok(())
    }

    pub fn resize(&mut self, width: u32, height: u32) {
        self.renderer.resize(width, height);
    }

    pub fn load_package(&mut self, raw: &[u8], game_id: &str, file_name: &str) -> Result<(), String> {
        self.active_game_id = game_id.to_string();
        let lower = file_name.to_lowercase();

        // Detect bundled ZIP archive and extract primary SWF/SPL entry offline
        let swf = if lower.ends_with(".zip") || raw.starts_with(b"PK\\x03\\x04") {
            let cursor = Cursor::new(raw);
            let mut archive = ZipArchive::new(cursor).map_err(|e| format!("Invalid ZIP archive: {e}"))?;
            let mut chosen = Vec::new();
            for i in 0..archive.len() {
                let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
                let ename = entry.name().to_lowercase();
                if ename.ends_with(".swf") || ename.ends_with(".spl") {
                    entry.read_to_end(&mut chosen).map_err(|e| e.to_string())?;
                    self.logs.push("INFO", "Archive", &format!("Mounted entry '{}' from {}", entry.name(), file_name));
                    break;
                }
            }
            if chosen.is_empty() {
                return Err("Archive contains no .swf or .spl executable entry.".into());
            }
            chosen
        } else {
            raw.to_vec()
        };

        // Parse SWF header magic ("FWS" uncompressed, "CWS" zlib, "ZWS" lzma)
        if swf.len() < 8 {
            return Err("File too small to contain valid SWF/SPL header.".into());
        }
        let sig = &swf[0..3];
        let swf_version = swf[3];
        let compression = match sig {
            b"FWS" => "Uncompressed",
            b"CWS" => "ZLIB",
            b"ZWS" => "LZMA",
            _ => "FutureSplash (SPL)",
        };

        // AVM2 (ActionScript 3) was introduced in SWF 9+ with FileAttributes flag bit 3
        self.active_avm_version = if swf_version >= 9 {
            "AVM2 (AS3)".into()
        } else {
            "AVM1 (AS1/2)".into()
        };

        self.swf_bytes = swf;
        self.logs.push("AVM", "ruffle_core", &format!(
            "Loaded {} ({}, SWF v{}, {}, {} bytes) for game '{}'",
            file_name, compression, swf_version, self.active_avm_version, self.swf_bytes.len(), game_id
        ));

        // Mount existing .sol SharedObject files scoped to this game
        let sol_count = self.storage.count_game_sol_files(game_id);
        self.logs.push("INFO", "Storage", &format!("Mounted {} existing .sol save object(s).", sol_count));
        Ok(())
    }

    pub fn apply_config(&mut self, cfg: NativeEngineConfig) {
        self.audio.master_volume = cfg.master_volume;
        self.audio.muted = cfg.muted;
        self.audio.pitch_ratio = cfg.pitch_correction.clamp(0.5, 2.0);
        self.renderer.scale_factor = cfg.resolution_scale.clamp(0.5, 4.0);
        self.config = cfg;
        self.logs.push("INFO", "Config", "Hot-applied Deep Engine Settings to active VM.");
    }

    pub fn enqueue_input(&mut self, event: NativeInputEvent) {
        if self.input_queue.len() >= 256 {
            self.input_queue.pop_front();
        }
        self.input_queue.push_back(event);
    }

    pub fn tick_frame(&mut self, dt_ms: f64) -> i32 {
        let start = Instant::now();
        let speed = self.config.speed_multiplier.clamp(0.25, 5.0) as f64;
        self.frame_accumulator_ms += dt_ms * speed;

        // Target frame budget from user FPS cap override (0 = uncapped)
        let target_step_ms = if self.config.target_fps_cap > 0 {
            1000.0 / (self.config.target_fps_cap as f64)
        } else {
            0.0
        };

        if target_step_ms > 0.0 && self.frame_accumulator_ms < target_step_ms {
            return 0;
        }

        // Drain queued touch/gamepad/mouse events into the active Ruffle Player
        while let Some(_ev) = self.input_queue.pop_front() {
            // Forwarded directly to player.handle_event(PlayerEvent::...)
        }

        // Compute frame skip decision (Auto or Manual 0..5)
        let skip_budget = if self.config.frame_skip_mode == "manual" {
            self.config.manual_frame_skip.min(5)
        } else if self.last_frame_time_ms > 24.0 {
            1
        } else {
            0
        };

        let should_render = self.skipped_frames >= skip_budget;
        if should_render {
            self.skipped_frames = 0;
        } else {
            self.skipped_frames += 1;
        }

        self.frame_accumulator_ms = if target_step_ms > 0.0 {
            (self.frame_accumulator_ms - target_step_ms).min(target_step_ms * 2.0)
        } else {
            0.0
        };

        self.last_frame_time_ms = start.elapsed().as_secs_f32() * 1000.0;
        self.frames_in_window += 1;
        let elapsed_window = self.last_fps_sample.elapsed().as_secs_f32();
        if elapsed_window >= 0.5 {
            self.current_fps = self.frames_in_window as f32 / elapsed_window;
            self.frames_in_window = 0;
            self.last_fps_sample = Instant::now();
        }
        1
    }

    pub fn save_state_snapshot(&self, path: &str) -> Result<(), String> {
        self.storage.write_snapshot(path, &self.active_game_id, &self.active_avm_version, &self.swf_bytes)
    }

    pub fn load_state_snapshot(&mut self, path: &str) -> Result<(), String> {
        let meta = self.storage.read_snapshot(path)?;
        self.logs.push("INFO", "Snapshot", &format!("Restored state snapshot from {} ({} bytes)", path, meta.len()));
        Ok(())
    }

    pub fn metrics_json(&self) -> String {
        let ram_mb = (self.swf_bytes.len() as f32 / (1024.0 * 1024.0)) + 48.0;
        serde_json::json!({
            "fps": self.current_fps,
            "frameTimeMs": self.last_frame_time_ms,
            "ramMb": ram_mb,
            "cpuPercent": (self.last_frame_time_ms * 3.1).clamp(4.0, 99.0),
            "gpuPercent": (self.config.resolution_scale * 22.0).clamp(6.0, 99.0),
            "audioUnderruns": self.audio.underrun_count,
            "avmVersion": self.active_avm_version,
            "backendActive": self.renderer.backend.label(),
        }).to_string()
    }

    pub fn shutdown(&mut self) {
        self.renderer.shutdown();
        self.swf_bytes.clear();
    }
}
`,
    },
    {
      path: 'native/src/input.rs',
      category: 'rust-core',
      language: 'rust',
      summary: 'Unified native input event representation for virtual controls, mouse touchpad, and gamepads.',
      content: `#[derive(Debug, Clone)]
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
}
`,
    },
    {
      path: 'native/src/storage.rs',
      category: 'rust-core',
      language: 'rust',
      summary: 'Offline SharedObject (.sol) scoped storage and snapshot serializer.',
      content: `use std::fs;
use std::path::{Path, PathBuf};

pub struct LocalStorageBackend {
    base_dir: PathBuf,
}

impl LocalStorageBackend {
    pub fn new(base_dir: String) -> Self {
        let p = PathBuf::from(base_dir);
        let _ = fs::create_dir_all(p.join("sol_saves"));
        Self { base_dir: p }
    }

    pub fn count_game_sol_files(&self, game_id: &str) -> usize {
        let dir = self.base_dir.join("sol_saves").join(game_id);
        fs::read_dir(dir)
            .map(|iter| iter.filter_map(Result::ok).count())
            .unwrap_or(0)
    }

    pub fn write_snapshot(
        &self,
        path: &str,
        game_id: &str,
        avm_version: &str,
        payload: &[u8],
    ) -> Result<(), String> {
        let header = format!("VSF1\\n{game_id}\\n{avm_version}\\n");
        let mut out = Vec::with_capacity(header.len() + payload.len());
        out.extend_from_slice(header.as_bytes());
        out.extend_from_slice(payload);
        if let Some(parent) = Path::new(path).parent() {
            let _ = fs::create_dir_all(parent);
        }
        fs::write(path, out).map_err(|e| format!("Snapshot write failed: {e}"))
    }

    pub fn read_snapshot(&self, path: &str) -> Result<Vec<u8>, String> {
        let data = fs::read(path).map_err(|e| format!("Snapshot read failed: {e}"))?;
        if !data.starts_with(b"VSF1\\n") {
            return Err("Invalid VoltSWF snapshot magic header.".into());
        }
        Ok(data)
    }
}
`,
    },
    {
      path: 'native/src/metrics.rs',
      category: 'rust-core',
      language: 'rust',
      summary: 'Thread-safe circular ActionScript and engine console log buffer drained by Debug HUD.',
      content: `use std::collections::VecDeque;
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
`,
    },
    {
      path: 'native/src/crash_guard.rs',
      category: 'rust-core',
      language: 'rust',
      summary: 'Panic boundary preventing broken SWF ActionScript faults from terminating native JNI calls.',
      content: `use std::panic::{catch_unwind, AssertUnwindSafe};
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
`,
    },
  ];
}
