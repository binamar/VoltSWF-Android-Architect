export type EngineProfilePreset =
  | 'max_performance'
  | 'max_compatibility'
  | 'battery_saver'
  | 'custom';

export type GraphicsBackend = 'vulkan' | 'gles32' | 'gles20' | 'software';
export type TextureFilter = 'nearest' | 'bilinear' | 'trilinear' | 'bicubic';
export type AntiAliasingMode = 'off' | 'fxaa' | 'msaa2x' | 'msaa4x';
export type AspectScaleMode =
  | 'show_all'
  | 'exact_fit'
  | 'no_border'
  | 'stretch'
  | 'integer_scaling';
export type TargetFpsCap = 15 | 24 | 30 | 60 | 90 | 120 | 0; // 0 = Unlimited
export type ExecutionQuality = 'low' | 'medium' | 'high' | 'best';
export type AudioBackend = 'oboe' | 'aaudio' | 'opensles';
export type AudioSampleRate = 22050 | 44100 | 48000;
export type GpuDriverMode = 'system_default' | 'turnip_mesa_hook' | 'custom_libvulkan';
export type GcTuningMode = 'conservative' | 'balanced' | 'aggressive' | 'realtime_incremental';

export interface EngineConfig {
  profile: EngineProfilePreset;
  // Graphics & Rendering
  graphicsBackend: GraphicsBackend;
  resolutionScale: number; // 0.5 to 4.0
  textureFilter: TextureFilter;
  antiAliasing: AntiAliasingMode;
  aspectScaleMode: AspectScaleMode;
  // Frame Pacing & Timing
  targetFpsCap: TargetFpsCap;
  vsyncEnabled: boolean;
  frameSkipMode: 'auto' | 'manual';
  manualFrameSkip: number; // 0 to 5
  speedMultiplier: number; // 0.25 to 5.0
  // ActionScript & VM Tuning
  executionQuality: ExecutionQuality;
  maxRecursionLimit: number; // 64 to 4096
  scriptTimeoutSeconds: number; // 5 to 120
  gcTuning: GcTuningMode;
  avm1StrictCompat: boolean;
  avm2StrictTypes: boolean;
  enableNetworkSandboxBlock: boolean;
  // Audio Engine
  audioBackend: AudioBackend;
  sampleRateHz: AudioSampleRate;
  bufferSizeFrames: number; // 64 to 2048
  masterVolume: number; // 0.0 to 1.0
  muted: boolean;
  pitchCorrection: number; // 0.5 to 2.0
  // Hardware & System Optimization
  multiThreadingEnabled: boolean;
  cpuCoreAffinityMask: string; // hex bitmask e.g. "0xF0"
  gpuDriverMode: GpuDriverMode;
  customDriverPath: string;
  ramCacheLimitMb: number; // 64 to 1024
  keepScreenAwake: boolean;
  immersiveFullscreen: boolean;
  crashRecoveryEnabled: boolean;
}

export type ControlElementType =
  | 'dpad'
  | 'joystick'
  | 'touchpad'
  | 'button'
  | 'macro';

export type ControlShape = 'circle' | 'rounded' | 'square' | 'diamond';

export type InputBindType = 'key' | 'mouse_button' | 'analog_mouse' | 'analog_arrows' | 'macro_sequence';

export interface ControlElement {
  id: string;
  label: string;
  type: ControlElementType;
  xPercent: number; // 0..100
  yPercent: number; // 0..100
  sizeDp: number; // 44..180
  rotationDeg: number; // -180..180
  shape: ControlShape;
  opacity: number; // 0.15..1.0
  deadzone: number; // 0.0..0.45
  colorHex: string;
  bindType: InputBindType;
  primaryKey: string; // e.g. "SPACE", "ENTER", "SHIFT", "CTRL", "ESC", "W", "Z"
  macroKeys?: string[]; // e.g. ["SHIFT", "SPACE", "Z"]
  gamepadButton?: string; // e.g. "KEYCODE_BUTTON_A"
  turboEnabled: boolean;
  turboRateHz: number; // 4..30
}

export interface ControlProfile {
  id: string;
  name: string;
  description: string;
  touchpadSensitivity: number; // 0.5..3.0
  hapticFeedback: boolean;
  elements: ControlElement[];
}

export type ProjectFileCategory =
  | 'build-config'
  | 'manifest-res'
  | 'rust-core'
  | 'cpp-jni'
  | 'kotlin-core'
  | 'kotlin-ui'
  | 'assets-scripts';

export interface ProjectFile {
  path: string;
  category: ProjectFileCategory;
  language: 'kotlin' | 'rust' | 'cpp' | 'xml' | 'json' | 'bash' | 'gradle' | 'markdown' | 'toml';
  summary: string;
  content: string;
}

export interface ProjectMetadata {
  appName: string;
  packageName: string;
  versionName: string;
  versionCode: number;
  minSdk: number;
  targetSdk: number;
  compileSdk: number;
  ndkVersion: string;
  rustChannel: string;
  abis: string[];
}

export interface GameLibraryItem {
  id: string;
  title: string;
  fileName: string;
  format: 'SWF' | 'SPL' | 'ZIP';
  avmVersion: 'AVM1 (AS1/2)' | 'AVM2 (AS3)';
  sizeMb: number;
  playTimeMinutes: number;
  lastPlayed: string;
  tags: string[];
  accentHue: string;
  hasCustomConfig: boolean;
  overrideBackend?: GraphicsBackend;
  overrideFpsCap?: TargetFpsCap;
  controlProfileId: string;
  description: string;
}

export interface SolSaveEntry {
  id: string;
  gameId: string;
  gameTitle: string;
  objectName: string;
  sizeKb: number;
  updatedAt: string;
  slotType: 'shared_object' | 'snapshot';
  integrityHash: string;
}

export interface ConsoleLogEntry {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR' | 'AVM';
  source: string;
  message: string;
}

export interface TelemetrySnapshot {
  fps: number;
  frameTimeMs: number;
  ramMb: number;
  cpuPercent: number;
  gpuPercent: number;
  audioUnderruns: number;
  avmVersion: string;
  backendActive: string;
}
