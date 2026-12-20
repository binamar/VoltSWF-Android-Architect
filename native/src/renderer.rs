use std::ffi::c_void;
use std::num::NonZeroIsize;
use std::sync::Arc;

use raw_window_handle::{
    AndroidDisplayHandle, AndroidNdkWindowHandle, RawDisplayHandle, RawWindowHandle,
};
use ruffle_render::backend::ViewportDimensions;
use ruffle_render_wgpu::backend::WgpuRenderBackend;
use ruffle_render_wgpu::descriptors::Descriptors;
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

/// Holds the active ANativeWindow-backed wgpu surface parameters so both
/// initial Player creation and surface re-creation/resize work cleanly.
pub struct AndroidSurfaceState {
    pub backend: ActiveRenderBackend,
    pub raw_window_ptr: Option<*mut c_void>,
    pub surface_width: u32,
    pub surface_height: u32,
    pub scale_factor: f32,
    pub sample_count: u32,
    pub vsync_enabled: bool,
    pub configured_backend_pref: String,
}

unsafe impl Send for AndroidSurfaceState {}

impl AndroidSurfaceState {
    pub fn new() -> Self {
        Self {
            backend: ActiveRenderBackend::Vulkan,
            raw_window_ptr: None,
            surface_width: 1,
            surface_height: 1,
            scale_factor: 1.0,
            sample_count: 1,
            vsync_enabled: true,
            configured_backend_pref: "vulkan".into(),
        }
    }

    pub fn update_window(
        &mut self,
        anw_ptr: *mut c_void,
        width: u32,
        height: u32,
        cfg: &NativeEngineConfig,
    ) {
        self.raw_window_ptr = Some(anw_ptr);
        self.surface_width = width.max(1);
        self.surface_height = height.max(1);
        self.scale_factor = cfg.resolution_scale.clamp(0.5, 4.0);
        self.sample_count = match cfg.anti_aliasing.as_str() {
            "msaa4x" => 4,
            "msaa2x" => 2,
            _ => 1,
        };
        self.vsync_enabled = cfg.vsync_enabled;
        self.configured_backend_pref = cfg.graphics_backend.clone();
    }

    pub fn viewport_dimensions(&self) -> ViewportDimensions {
        ViewportDimensions {
            width: ((self.surface_width as f32) * self.scale_factor).max(1.0) as u32,
            height: ((self.surface_height as f32) * self.scale_factor).max(1.0) as u32,
            scale_factor: self.scale_factor as f64,
        }
    }

    /// Creates a real ruffle_render_wgpu WgpuRenderBackend bound directly to Android's ANativeWindow.
    pub fn build_wgpu_backend(&mut self) -> Result<WgpuRenderBackend<SwapChainTarget>, String> {
        let anw_ptr = self
            .raw_window_ptr
            .ok_or_else(|| "ANativeWindow is not attached yet.".to_string())?;

        let backends = match self.configured_backend_pref.as_str() {
            "vulkan" => Backends::VULKAN | Backends::GL,
            "gles32" | "gles20" => Backends::GL,
            _ => Backends::GL,
        };

        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor {
            backends,
            ..Default::default()
        });

        let nn = NonZeroIsize::new(anw_ptr as isize)
            .ok_or_else(|| "Null ANativeWindow pointer".to_string())?;
        let raw_win = RawWindowHandle::AndroidNdk(AndroidNdkWindowHandle::new(nn.cast()));
        let raw_disp = RawDisplayHandle::Android(AndroidDisplayHandle::new());

        // SAFETY: ANativeWindow_acquire is held by C++ NativeSession for the lifetime of the surface.
        let surface = unsafe {
            instance.create_surface_unsafe(wgpu::SurfaceTargetUnsafe::RawHandle {
                raw_display_handle: raw_disp,
                raw_window_handle: raw_win,
            })
        }
        .map_err(|e| format!("wgpu create_surface failed: {e}"))?;

        let adapter = futures::executor::block_on(instance.request_adapter(
            &wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: Some(&surface),
                force_fallback_adapter: self.configured_backend_pref == "software",
            },
        ))
        .ok_or_else(|| "No compatible GPU adapter found.".to_string())?;

        self.backend = match adapter.get_info().backend {
            wgpu::Backend::Vulkan => ActiveRenderBackend::Vulkan,
            _ if self.configured_backend_pref == "gles20" => ActiveRenderBackend::Gles20,
            _ => ActiveRenderBackend::Gles32,
        };

        let limits = match self.backend {
            ActiveRenderBackend::Gles20 => wgpu::Limits::downlevel_webgl2_defaults(),
            _ => wgpu::Limits::downlevel_defaults().using_resolution(adapter.limits()),
        };

        let (device, queue) = futures::executor::block_on(adapter.request_device(
            &wgpu::DeviceDescriptor {
                label: Some("VoltSWF-WgpuDevice"),
                required_features: wgpu::Features::empty(),
                required_limits: limits,
                memory_hints: wgpu::MemoryHints::Performance,
            },
            None,
        ))
        .map_err(|e| format!("request_device failed: {e}"))?;

        let caps = surface.get_capabilities(&adapter);
        let format = caps
            .formats
            .iter()
            .copied()
            .find(|f| f.is_srgb())
            .unwrap_or(caps.formats[0]);

        let present_mode = if self.vsync_enabled {
            PresentMode::AutoVsync
        } else if caps.present_modes.contains(&PresentMode::Mailbox) {
            PresentMode::Mailbox
        } else {
            PresentMode::Immediate
        };

        let dims = self.viewport_dimensions();
        let surf_cfg = SurfaceConfiguration {
            usage: TextureUsages::RENDER_ATTACHMENT,
            format,
            width: dims.width,
            height: dims.height,
            present_mode,
            alpha_mode: caps.alpha_modes[0],
            view_formats: vec![],
            desired_maximum_frame_latency: if self.vsync_enabled { 2 } else { 1 },
        };

        let device = Arc::new(device);
        let queue = Arc::new(queue);
        let target = SwapChainTarget::new(surface, format, (dims.width, dims.height), &device);
        let _ = surf_cfg;

        let descriptors = Descriptors::new(instance, adapter, device, queue);
        WgpuRenderBackend::new(Arc::new(descriptors), target)
            .map_err(|e| format!("WgpuRenderBackend::new failed: {e}"))
    }
}
