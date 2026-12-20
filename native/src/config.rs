use serde::{Deserialize, Serialize};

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
            aspect_scale_mode: "show_all".into(),
            target_fps_cap: 60,
            vsync_enabled: true,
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
