import React, { useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import {
  AntiAliasingMode,
  AspectScaleMode,
  AudioBackend,
  AudioSampleRate,
  EngineConfig,
  EngineProfilePreset,
  ExecutionQuality,
  GcTuningMode,
  GpuDriverMode,
  GraphicsBackend,
  TargetFpsCap,
  TextureFilter,
} from '../types/project';
import { ENGINE_PRESETS } from '../data/presets';
import { copyToClipboard } from '../utils/zipExporter';
import { SyntaxCodeViewer } from './SyntaxCodeViewer';

interface EngineConfiguratorViewProps {
  config: EngineConfig;
  onChange: (next: EngineConfig) => void;
}

const PRESET_META: { id: Exclude<EngineProfilePreset, 'custom'>; label: string; desc: string }[] = [
  { id: 'max_performance', label: 'Max Performance', desc: 'Vulkan, 128-frame Oboe, aggressive GC, affinity 0xF0.' },
  { id: 'max_compatibility', label: 'Max Compatibility', desc: 'GLES 3.2, MSAA 2x, Best quality, 1024 recursion limit.' },
  { id: 'battery_saver', label: 'Battery Saver', desc: '30 FPS cap, 0.75x scale, OpenSL ES 22kHz, low clocks.' },
];

export const EngineConfiguratorView: React.FC<EngineConfiguratorViewProps> = ({
  config,
  onChange,
}) => {
  const [copied, setCopied] = useState(false);

  const patch = <K extends keyof EngineConfig>(key: K, value: EngineConfig[K]) => {
    onChange({ ...config, profile: 'custom', [key]: value });
  };

  const applyPreset = (id: Exclude<EngineProfilePreset, 'custom'>) => {
    onChange({ ...ENGINE_PRESETS[id] });
  };

  const jsonPreview = JSON.stringify(config, null, 2);

  const handleCopyJson = async () => {
    const ok = await copyToClipboard(jsonPreview);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header & Profiles */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#232b3a] pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100">Deep Engine Settings</h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Every tuning parameter below serializes straight into <code className="text-amber-300 text-xs">assets/default_engine_config.json</code> inside your exported Android APK project.
          </p>
        </div>
        <button
          onClick={() => applyPreset('max_performance')}
          className="px-3.5 py-2 text-xs font-medium rounded-md border border-[#323d52] text-slate-200 hover:bg-white/[0.05] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Defaults
        </button>
      </div>

      {/* Preset strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {PRESET_META.map((p) => {
          const active = config.profile === p.id;
          return (
            <button
              key={p.id}
              onClick={() => applyPreset(p.id)}
              className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1a2232] border-amber-500/80'
                  : 'bg-[#111620] border-[#232b3a] hover:border-[#323d52]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-100">{p.label}</span>
                {active && <span className="text-xs font-medium text-amber-400">Active</span>}
              </div>
              <p className="text-xs text-slate-400 mt-1">{p.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Main Split: Controls left, Live JSON right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-6">
          {/* 1. Graphics & Rendering Backend */}
          <Section title="Graphics & Rendering Backend">
            <Row label="API Backend" hint="Primary wgpu surface backend with runtime fallback.">
              <Segmented<GraphicsBackend>
                value={config.graphicsBackend}
                onChange={(v) => patch('graphicsBackend', v)}
                options={[
                  { value: 'vulkan', label: 'Vulkan' },
                  { value: 'gles32', label: 'GLES 3.2' },
                  { value: 'gles20', label: 'GLES 2.0' },
                  { value: 'software', label: 'Software' },
                ]}
              />
            </Row>
            <Row label="Resolution Scaling" hint={`Internal swapchain multiplier (${config.resolutionScale.toFixed(2)}x).`}>
              <div className="flex items-center gap-3 w-full sm:w-64">
                <input
                  type="range"
                  min={0.5}
                  max={4.0}
                  step={0.25}
                  value={config.resolutionScale}
                  onChange={(e) => patch('resolutionScale', parseFloat(e.target.value))}
                  className="flex-1 accent-amber-500"
                />
                <span className="text-xs font-mono tabular-nums text-amber-300 w-12 text-right">
                  {config.resolutionScale.toFixed(2)}x
                </span>
              </div>
            </Row>
            <Row label="Texture Filtering" hint="Raster sampler used for cached bitmap fills.">
              <SelectField<TextureFilter>
                value={config.textureFilter}
                onChange={(v) => patch('textureFilter', v)}
                options={[
                  { value: 'nearest', label: 'Nearest-Neighbor' },
                  { value: 'bilinear', label: 'Bilinear' },
                  { value: 'trilinear', label: 'Trilinear' },
                  { value: 'bicubic', label: 'Bicubic' },
                ]}
              />
            </Row>
            <Row label="Anti-Aliasing" hint="Vector edge smoothing mode.">
              <Segmented<AntiAliasingMode>
                value={config.antiAliasing}
                onChange={(v) => patch('antiAliasing', v)}
                options={[
                  { value: 'off', label: 'Off' },
                  { value: 'fxaa', label: 'FXAA' },
                  { value: 'msaa2x', label: 'MSAA 2x' },
                  { value: 'msaa4x', label: 'MSAA 4x' },
                ]}
              />
            </Row>
            <Row label="Aspect & Scale Mode" hint="How SWF stage maps onto Android display.">
              <SelectField<AspectScaleMode>
                value={config.aspectScaleMode}
                onChange={(v) => patch('aspectScaleMode', v)}
                options={[
                  { value: 'show_all', label: 'Show All (Letterbox)' },
                  { value: 'exact_fit', label: 'Exact Fit' },
                  { value: 'no_border', label: 'No Border (Crop)' },
                  { value: 'stretch', label: 'Stretch' },
                  { value: 'integer_scaling', label: 'Integer Scaling' },
                ]}
              />
            </Row>
          </Section>

          {/* 2. Frame Pacing & Timing */}
          <Section title="Frame Pacing & Timing">
            <Row label="Target FPS Cap" hint="0 disables the frame limiter (Unlimited).">
              <SelectField<string>
                value={String(config.targetFpsCap)}
                onChange={(v) => patch('targetFpsCap', Number(v) as TargetFpsCap)}
                options={[
                  { value: '15', label: '15 FPS' },
                  { value: '24', label: '24 FPS' },
                  { value: '30', label: '30 FPS' },
                  { value: '60', label: '60 FPS' },
                  { value: '90', label: '90 FPS' },
                  { value: '120', label: '120 FPS' },
                  { value: '0', label: 'Unlimited' },
                ]}
              />
            </Row>
            <Row label="VSync Presentation" hint="Enable Mailbox/FIFO sync to eliminate tearing.">
              <Toggle checked={config.vsyncEnabled} onChange={(v) => patch('vsyncEnabled', v)} />
            </Row>
            <Row label="Frame Skip Mode" hint="Auto drops draws if frame time exceeds 24 ms.">
              <div className="flex items-center gap-3 flex-wrap">
                <Segmented<'auto' | 'manual'>
                  value={config.frameSkipMode}
                  onChange={(v) => patch('frameSkipMode', v)}
                  options={[
                    { value: 'auto', label: 'Auto' },
                    { value: 'manual', label: 'Manual (0–5)' },
                  ]}
                />
                {config.frameSkipMode === 'manual' && (
                  <input
                    type="number"
                    min={0}
                    max={5}
                    value={config.manualFrameSkip}
                    onChange={(e) => patch('manualFrameSkip', Math.max(0, Math.min(5, Number(e.target.value))))}
                    className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-200"
                  />
                )}
              </div>
            </Row>
            <Row label="Speedhack / Clock Multiplier" hint="Fast-forward or slow-motion VM tick speed.">
              <div className="flex items-center gap-3 w-full sm:w-64">
                <input
                  type="range"
                  min={0.25}
                  max={5.0}
                  step={0.25}
                  value={config.speedMultiplier}
                  onChange={(e) => patch('speedMultiplier', parseFloat(e.target.value))}
                  className="flex-1 accent-amber-500"
                />
                <span className="text-xs font-mono tabular-nums text-amber-300 w-12 text-right">
                  {config.speedMultiplier.toFixed(2)}x
                </span>
              </div>
            </Row>
          </Section>

          {/* 3. ActionScript & VM Tuning */}
          <Section title="ActionScript & VM Tuning">
            <Row label="Execution Quality" hint="Matches Flash StageQuality tessellation level.">
              <Segmented<ExecutionQuality>
                value={config.executionQuality}
                onChange={(v) => patch('executionQuality', v)}
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                  { value: 'best', label: 'Best' },
                ]}
              />
            </Row>
            <Row label="Max Recursion Limit" hint="Stack guard limit (64–4096 calls).">
              <input
                type="number"
                min={64}
                max={4096}
                step={64}
                value={config.maxRecursionLimit}
                onChange={(e) => patch('maxRecursionLimit', Number(e.target.value) || 256)}
                className="w-28 px-3 py-1.5 text-xs font-mono tabular-nums rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-200"
              />
            </Row>
            <Row label="Script Timeout Override" hint="Seconds before halting runaway ActionScript loops.">
              <div className="flex items-center gap-3 w-full sm:w-64">
                <input
                  type="range"
                  min={5}
                  max={120}
                  step={5}
                  value={config.scriptTimeoutSeconds}
                  onChange={(e) => patch('scriptTimeoutSeconds', Number(e.target.value))}
                  className="flex-1 accent-amber-500"
                />
                <span className="text-xs font-mono tabular-nums text-slate-200 w-12 text-right">
                  {config.scriptTimeoutSeconds}s
                </span>
              </div>
            </Row>
            <Row label="Garbage Collection Tuning" hint="Collection cadence for AVM1/AVM2 heap arenas.">
              <SelectField<GcTuningMode>
                value={config.gcTuning}
                onChange={(v) => patch('gcTuning', v)}
                options={[
                  { value: 'conservative', label: 'Conservative' },
                  { value: 'balanced', label: 'Balanced' },
                  { value: 'aggressive', label: 'Aggressive (Low RAM)' },
                  { value: 'realtime_incremental', label: 'Real-time Incremental' },
                ]}
              />
            </Row>
            <Row label="AVM1 Strict Compatibility" hint="Preserve legacy AS1/AS2 coercion and undefined quirks.">
              <Toggle checked={config.avm1StrictCompat} onChange={(v) => patch('avm1StrictCompat', v)} />
            </Row>
            <Row label="AVM2 Strict Types" hint="Enforce ActionScript 3 bytecode verifier rules.">
              <Toggle checked={config.avm2StrictTypes} onChange={(v) => patch('avm2StrictTypes', v)} />
            </Row>
            <Row label="Offline Network Sandbox" hint="Block legacy external URL/socket calls immediately.">
              <Toggle checked={config.enableNetworkSandboxBlock} onChange={(v) => patch('enableNetworkSandboxBlock', v)} />
            </Row>
          </Section>

          {/* 4. Audio Engine */}
          <Section title="Audio Engine">
            <Row label="Audio Backend" hint="Oboe selects AAudio MMAP with OpenSL ES fallback.">
              <Segmented<AudioBackend>
                value={config.audioBackend}
                onChange={(v) => patch('audioBackend', v)}
                options={[
                  { value: 'oboe', label: 'Oboe (Auto)' },
                  { value: 'aaudio', label: 'AAudio' },
                  { value: 'opensles', label: 'OpenSL ES' },
                ]}
              />
            </Row>
            <Row label="Sample Rate" hint="Output mixer clock rate.">
              <Segmented<string>
                value={String(config.sampleRateHz)}
                onChange={(v) => patch('sampleRateHz', Number(v) as AudioSampleRate)}
                options={[
                  { value: '22050', label: '22050 Hz' },
                  { value: '44100', label: '44100 Hz' },
                  { value: '48000', label: '48000 Hz' },
                ]}
              />
            </Row>
            <Row label="Buffer Size / Latency" hint={`Approx ${((config.bufferSizeFrames / config.sampleRateHz) * 1000).toFixed(2)} ms per burst.`}>
              <div className="flex items-center gap-3 w-full sm:w-64">
                <input
                  type="range"
                  min={64}
                  max={2048}
                  step={64}
                  value={config.bufferSizeFrames}
                  onChange={(e) => patch('bufferSizeFrames', Number(e.target.value))}
                  className="flex-1 accent-amber-500"
                />
                <span className="text-xs font-mono tabular-nums text-slate-200 w-16 text-right">
                  {config.bufferSizeFrames} f
                </span>
              </div>
            </Row>
            <Row label="Master Volume & Mute" hint="Applied inside Rust lock-free ring buffer mixer.">
              <div className="flex items-center gap-3 w-full sm:w-72">
                <Toggle checked={!config.muted} onChange={(v) => patch('muted', !v)} />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={config.masterVolume}
                  disabled={config.muted}
                  onChange={(e) => patch('masterVolume', parseFloat(e.target.value))}
                  className="flex-1 accent-amber-500 disabled:opacity-40"
                />
                <span className="text-xs font-mono tabular-nums text-slate-200 w-10 text-right">
                  {Math.round(config.masterVolume * 100)}%
                </span>
              </div>
            </Row>
            <Row label="Pitch Correction" hint="Independent pitch ratio (0.5x–2.0x).">
              <div className="flex items-center gap-3 w-full sm:w-64">
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  value={config.pitchCorrection}
                  onChange={(e) => patch('pitchCorrection', parseFloat(e.target.value))}
                  className="flex-1 accent-amber-500"
                />
                <span className="text-xs font-mono tabular-nums text-slate-200 w-12 text-right">
                  {config.pitchCorrection.toFixed(2)}x
                </span>
              </div>
            </Row>
          </Section>

          {/* 5. Hardware & System Optimization */}
          <Section title="Hardware & System Optimization">
            <Row label="Multi-threading" hint="Offload tessellation and audio mixing across cores.">
              <Toggle checked={config.multiThreadingEnabled} onChange={(v) => patch('multiThreadingEnabled', v)} />
            </Row>
            <Row label="CPU Core Affinity Mask" hint="Hex bitmask passed to Linux sched_setaffinity (e.g. 0xF0 = big cores).">
              <input
                type="text"
                value={config.cpuCoreAffinityMask}
                onChange={(e) => patch('cpuCoreAffinityMask', e.target.value)}
                className="w-28 px-3 py-1.5 text-xs font-mono rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-200"
              />
            </Row>
            <Row label="GPU Driver Mode" hint="Optional Mesa/Turnip ICD preload hook via dlopen.">
              <SelectField<GpuDriverMode>
                value={config.gpuDriverMode}
                onChange={(v) => patch('gpuDriverMode', v)}
                options={[
                  { value: 'system_default', label: 'System Default' },
                  { value: 'turnip_mesa_hook', label: 'Turnip / Mesa Hook' },
                  { value: 'custom_libvulkan', label: 'Custom libvulkan .so' },
                ]}
              />
            </Row>
            {config.gpuDriverMode !== 'system_default' && (
              <Row label="Custom Driver Path" hint="Absolute path to imported Turnip/Mesa .so file.">
                <input
                  type="text"
                  value={config.customDriverPath}
                  onChange={(e) => patch('customDriverPath', e.target.value)}
                  placeholder="/data/user/0/org.voltswf.emulator/files/libvulkan_freedreno.so"
                  className="w-full sm:w-80 px-3 py-1.5 text-xs font-mono rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-200 placeholder:text-slate-600"
                />
              </Row>
            )}
            <Row label="RAM / Heap Cache Limit" hint="Max cached bitmap/shape arena before eviction.">
              <div className="flex items-center gap-3 w-full sm:w-64">
                <input
                  type="range"
                  min={64}
                  max={1024}
                  step={64}
                  value={config.ramCacheLimitMb}
                  onChange={(e) => patch('ramCacheLimitMb', Number(e.target.value))}
                  className="flex-1 accent-amber-500"
                />
                <span className="text-xs font-mono tabular-nums text-slate-200 w-16 text-right">
                  {config.ramCacheLimitMb} MB
                </span>
              </div>
            </Row>
            <Row label="Keep Screen Awake" hint="Adds FLAG_KEEP_SCREEN_ON during active gameplay.">
              <Toggle checked={config.keepScreenAwake} onChange={(v) => patch('keepScreenAwake', v)} />
            </Row>
            <Row label="Immersive Fullscreen" hint="Hides Android system bars with shortEdges cutout.">
              <Toggle checked={config.immersiveFullscreen} onChange={(v) => patch('immersiveFullscreen', v)} />
            </Row>
            <Row label="Crash-Safe Recovery" hint="Isolates SWF faults with :emulator process + sigaction guard.">
              <Toggle checked={config.crashRecoveryEnabled} onChange={(v) => patch('crashRecoveryEnabled', v)} />
            </Row>
          </Section>
        </div>

        {/* Sticky JSON Preview */}
        <aside className="xl:col-span-4 xl:sticky xl:top-6 border border-[#232b3a] rounded-lg overflow-hidden bg-[#111620]">
          <div className="px-4 py-3 border-b border-[#232b3a] flex items-center justify-between gap-2 bg-[#141a26]">
            <div>
              <div className="text-xs font-mono text-slate-100">default_engine_config.json</div>
              <div className="text-[11px] text-slate-400">
                Profile: {config.profile.replace(/_/g, ' ')}
              </div>
            </div>
            <button
              onClick={handleCopyJson}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#323d52] text-slate-200 hover:bg-white/[0.06] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="max-h-[70vh] overflow-auto">
            <SyntaxCodeViewer code={jsonPreview} language="json" />
          </div>
        </aside>
      </div>
    </div>
  );
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="border border-[#232b3a] rounded-lg bg-[#111620] overflow-hidden">
    <div className="px-5 py-3.5 border-b border-[#232b3a] bg-[#141a26]">
      <h2 className="text-sm font-semibold text-slate-100">{title}</h2>
    </div>
    <div className="divide-y divide-[#1b2332]">{children}</div>
  </section>
);

const Row: React.FC<{ label: string; hint: string; children: React.ReactNode }> = ({
  label,
  hint,
  children,
}) => (
  <div className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div className="min-w-0">
      <div className="text-sm text-slate-200 font-medium">{label}</div>
      <div className="text-xs text-slate-400 mt-0.5">{hint}</div>
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="inline-flex items-center gap-1 p-1 rounded-md bg-[#0b0e14] border border-[#232b3a] flex-wrap">
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            onClick={() => onChange(opt.value)}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              active ? 'bg-amber-600 text-[#0b0e14]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function SelectField<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className="px-3 py-1.5 text-xs rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-200 focus:border-amber-500 cursor-pointer"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({
  checked,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer flex items-center ${
      checked ? 'bg-amber-600 justify-end' : 'bg-[#232b3a] justify-start'
    }`}
  >
    <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
  </button>
);
