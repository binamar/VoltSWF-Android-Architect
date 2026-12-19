import React, { useRef, useState } from 'react';
import {
  Copy,
  Download,
  Eye,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ControlElement,
  ControlElementType,
  ControlProfile,
  ControlShape,
  EngineConfig,
  InputBindType,
} from '../types/project';

interface ControlStudioViewProps {
  profiles: ControlProfile[];
  onChangeProfiles: (next: ControlProfile[]) => void;
  engineConfig: EngineConfig;
}

const COLOR_SWATCHES = ['#334155', '#1e293b', '#475569', '#d97706', '#0f766e', '#b91c1c', '#4338ca'];

const KEY_OPTIONS = [
  'SPACE', 'ENTER', 'SHIFT', 'CTRL', 'ESC', 'Z', 'X', 'C', 'W', 'A', 'S', 'D',
  'ARROW_CLUSTER', 'WASD', 'MOUSE_MOVE', 'MOUSE_LEFT', 'MOUSE_RIGHT', 'MOUSE_MIDDLE',
];

const GAMEPAD_OPTIONS = [
  'KEYCODE_BUTTON_A', 'KEYCODE_BUTTON_B', 'KEYCODE_BUTTON_X', 'KEYCODE_BUTTON_Y',
  'KEYCODE_BUTTON_L1', 'KEYCODE_BUTTON_R1', 'KEYCODE_BUTTON_L2', 'KEYCODE_BUTTON_R2',
  'KEYCODE_BUTTON_START', 'KEYCODE_BUTTON_SELECT', 'DPAD_CLUSTER', 'LEFT_STICK', 'RIGHT_STICK',
];

export const ControlStudioView: React.FC<ControlStudioViewProps> = ({
  profiles,
  onChangeProfiles,
  engineConfig,
}) => {
  const [activeProfileId, setActiveProfileId] = useState(profiles[0]?.id || '');
  const [selectedElId, setSelectedElId] = useState(profiles[0]?.elements[0]?.id || '');
  const [playtestMode, setPlaytestMode] = useState(false);
  const [showHud, setShowHud] = useState(true);
  const [lastTriggered, setLastTriggered] = useState<string>('Ready — tap or drag controls');
  const [cursorPos, setCursorPos] = useState({ x: 50, y: 50 });
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || profiles[0];
  const selectedEl = activeProfile?.elements.find((e) => e.id === selectedElId) || activeProfile?.elements[0];

  const updateActiveProfile = (updater: (p: ControlProfile) => ControlProfile) => {
    onChangeProfiles(profiles.map((p) => (p.id === activeProfile.id ? updater(p) : p)));
  };

  const updateElement = (id: string, patch: Partial<ControlElement>) => {
    updateActiveProfile((p) => ({
      ...p,
      elements: p.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
    }));
  };

  const addElement = (type: ControlElementType) => {
    const id = `${type}_${Date.now().toString(36)}`;
    const defaults: Record<ControlElementType, Partial<ControlElement>> = {
      dpad: { label: 'D-PAD', sizeDp: 124, shape: 'rounded', bindType: 'analog_arrows', primaryKey: 'ARROW_CLUSTER', colorHex: '#334155' },
      joystick: { label: 'STICK', sizeDp: 118, shape: 'circle', bindType: 'analog_arrows', primaryKey: 'WASD', colorHex: '#334155' },
      touchpad: { label: 'PAD', sizeDp: 136, shape: 'rounded', bindType: 'analog_mouse', primaryKey: 'MOUSE_MOVE', opacity: 0.45, colorHex: '#1e293b' },
      button: { label: 'BTN', sizeDp: 56, shape: 'circle', bindType: 'key', primaryKey: 'SPACE', colorHex: '#d97706' },
      macro: { label: 'M2', sizeDp: 50, shape: 'diamond', bindType: 'macro_sequence', primaryKey: 'SHIFT+Z', macroKeys: ['SHIFT', 'Z'], colorHex: '#0f766e' },
    };
    const nextEl: ControlElement = {
      id,
      label: defaults[type].label || 'BTN',
      type,
      xPercent: 50,
      yPercent: 50,
      sizeDp: defaults[type].sizeDp || 56,
      rotationDeg: 0,
      shape: defaults[type].shape || 'circle',
      opacity: defaults[type].opacity ?? 0.85,
      deadzone: 0.14,
      colorHex: defaults[type].colorHex || '#334155',
      bindType: defaults[type].bindType || 'key',
      primaryKey: defaults[type].primaryKey || 'SPACE',
      macroKeys: defaults[type].macroKeys,
      gamepadButton: 'KEYCODE_BUTTON_A',
      turboEnabled: false,
      turboRateHz: 14,
    };
    updateActiveProfile((p) => ({ ...p, elements: [...p.elements, nextEl] }));
    setSelectedElId(id);
  };

  const deleteSelected = () => {
    if (!selectedEl) return;
    updateActiveProfile((p) => ({
      ...p,
      elements: p.elements.filter((e) => e.id !== selectedEl.id),
    }));
    setSelectedElId('');
  };

  const duplicateProfile = () => {
    const newId = `profile_${Date.now().toString(36)}`;
    const copy: ControlProfile = {
      ...activeProfile,
      id: newId,
      name: `${activeProfile.name} Copy`,
      elements: activeProfile.elements.map((e) => ({ ...e, id: `${e.id}_c` })),
    };
    onChangeProfiles([...profiles, copy]);
    setActiveProfileId(newId);
  };

  const exportProfile = () => {
    const blob = new Blob([JSON.stringify(activeProfile, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProfile.id}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportProfile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as ControlProfile;
        if (parsed.id && Array.isArray(parsed.elements)) {
          const next = [...profiles.filter((p) => p.id !== parsed.id), parsed];
          onChangeProfiles(next);
          setActiveProfileId(parsed.id);
          setLastTriggered(`Imported profile "${parsed.name}"`);
        }
      } catch {
        setLastTriggered('Invalid profile JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePointerDown = (e: React.PointerEvent, el: ControlElement) => {
    e.stopPropagation();
    setSelectedElId(el.id);

    if (playtestMode) {
      const desc = el.bindType === 'macro_sequence'
        ? `Macro fired: ${(el.macroKeys || []).join(' + ')}`
        : `${el.label} → ${el.primaryKey}${el.turboEnabled ? ` (Turbo ${el.turboRateHz} Hz)` : ''}`;
      setLastTriggered(desc);
      return;
    }

    if (!canvasRef.current) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      id: el.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.xPercent,
      origY: el.yPercent,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();

    if (playtestMode && e.buttons > 0 && selectedEl?.type === 'touchpad') {
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      setCursorPos({ x: Math.max(4, Math.min(96, x)), y: Math.max(6, Math.min(94, y)) });
      setLastTriggered(`Touchpad cursor: ${Math.round(x * 10)}, ${Math.round(y * 6)}`);
      return;
    }

    const ds = dragStateRef.current;
    if (!ds) return;
    const dxPct = ((e.clientX - ds.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - ds.startY) / rect.height) * 100;
    const nx = Math.max(5, Math.min(95, Number((ds.origX + dxPct).toFixed(1))));
    const ny = Math.max(8, Math.min(92, Number((ds.origY + dyPct).toFixed(1))));
    updateElement(ds.id, { xPercent: nx, yPercent: ny });
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const shapeRadius = (shape: ControlShape): string => {
    switch (shape) {
      case 'circle': return '9999px';
      case 'square': return '6px';
      case 'rounded': return '14px';
      case 'diamond': return '8px';
    }
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#232b3a] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100">Virtual Controller Studio</h1>
          <p className="text-sm text-slate-400 mt-1">
            Drag, resize, rotate, and rebind every button on a live landscape viewport. Exported profiles seed directly into <code className="text-amber-300 text-xs">assets/control_profiles.json</code>.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setPlaytestMode(!playtestMode)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
              playtestMode
                ? 'bg-amber-600 text-[#0b0e14] border-amber-500'
                : 'border-[#323d52] text-slate-200 hover:bg-white/[0.05]'
            }`}
          >
            {playtestMode ? 'Exit Test Mode' : 'Test Live Input'}
          </button>
          <button
            onClick={() => setShowHud(!showHud)}
            className="px-3 py-2 text-xs font-medium rounded-md border border-[#323d52] text-slate-200 hover:bg-white/[0.05] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            {showHud ? 'Hide HUD' : 'Show HUD'}
          </button>
        </div>
      </div>

      {/* Profile Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {profiles.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                setActiveProfileId(p.id);
                setSelectedElId(p.elements[0]?.id || '');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                p.id === activeProfile.id
                  ? 'bg-[#1f2737] text-amber-400'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            onClick={duplicateProfile}
            className="px-2.5 py-1.5 text-xs rounded-md border border-[#323d52] text-slate-300 hover:bg-white/[0.05] flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" />
            Duplicate
          </button>
          <button
            onClick={exportProfile}
            className="px-2.5 py-1.5 text-xs rounded-md border border-[#323d52] text-slate-300 hover:bg-white/[0.05] flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1.5 text-xs rounded-md border border-[#323d52] text-slate-300 hover:bg-white/[0.05] flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Import
          </button>
          <input ref={fileInputRef} type="file" accept=".json" onChange={handleImportProfile} className="hidden" />
        </div>
      </div>

      {/* Main Split: Landscape Canvas + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-3">
          {/* Add Elements Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500 mr-1">Add control:</span>
            {(['button', 'dpad', 'joystick', 'touchpad', 'macro'] as ControlElementType[]).map((t) => (
              <button
                key={t}
                onClick={() => addElement(t)}
                className="px-2.5 py-1 text-xs rounded-md bg-[#111620] border border-[#232b3a] text-slate-300 hover:border-amber-500/60 hover:text-amber-300 flex items-center gap-1 capitalize cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                {t}
              </button>
            ))}
          </div>

          {/* Landscape Android Emulator Frame */}
          <div
            ref={canvasRef}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="relative w-full aspect-[16/9] rounded-xl border border-[#2c3648] bg-[#0a0f18] overflow-hidden select-none touch-none"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, rgba(148,163,184,0.12) 1px, transparent 0)',
              backgroundSize: '28px 28px',
            }}
          >
            {/* Stage center cue */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="text-center opacity-40">
                <div className="text-xs font-mono text-slate-400">
                  {engineConfig.graphicsBackend.toUpperCase()} · {engineConfig.resolutionScale.toFixed(2)}x · {engineConfig.aspectScaleMode.replace('_', ' ')}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {playtestMode ? lastTriggered : 'Drag any control to reposition'}
                </div>
              </div>
            </div>

            {/* Simulated Mouse Cursor in Test Mode */}
            {playtestMode && (
              <div
                className="absolute w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 pointer-events-none border-2 border-amber-400 rounded-full"
                style={{ left: `${cursorPos.x}%`, top: `${cursorPos.y}%` }}
              />
            )}

            {/* Toggleable Debug Overlay HUD */}
            {showHud && (
              <div className="absolute top-3 left-3 px-3 py-1.5 rounded-md bg-[#0b0e14]/85 border border-[#232b3a] flex items-center gap-3 text-[11px] font-mono tabular-nums pointer-events-none">
                <span className="text-amber-400 font-semibold">
                  {engineConfig.targetFpsCap === 0 ? '120.0' : `${engineConfig.targetFpsCap}.0`} FPS
                </span>
                <span className="text-slate-300">
                  {engineConfig.targetFpsCap === 0 ? '8.3' : (1000 / engineConfig.targetFpsCap).toFixed(1)} ms
                </span>
                <span className="text-slate-400">68 MB</span>
                <span className="text-slate-400">AVM2</span>
                <span className="text-slate-400 uppercase">{engineConfig.graphicsBackend}</span>
              </div>
            )}

            {/* Virtual Controls */}
            {activeProfile.elements.map((el) => {
              const isSelected = selectedEl?.id === el.id;
              const pxSize = Math.max(36, Math.round(el.sizeDp * 0.72));
              const rot = el.shape === 'diamond' ? el.rotationDeg + 45 : el.rotationDeg;

              return (
                <button
                  key={el.id}
                  type="button"
                  onPointerDown={(e) => handlePointerDown(e, el)}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center border transition-shadow cursor-grab active:cursor-grabbing ${
                    isSelected && !playtestMode
                      ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-[#0a0f18] border-white/60'
                      : 'border-white/25'
                  }`}
                  style={{
                    left: `${el.xPercent}%`,
                    top: `${el.yPercent}%`,
                    width: `${pxSize}px`,
                    height: `${pxSize}px`,
                    opacity: el.opacity,
                    backgroundColor: el.colorHex,
                    borderRadius: shapeRadius(el.shape),
                    transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                  }}
                >
                  <span
                    className="text-[11px] font-mono font-semibold text-white tracking-wide pointer-events-none"
                    style={{
                      transform: el.shape === 'diamond' ? `rotate(-${rot}deg)` : undefined,
                    }}
                  >
                    {el.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400 px-1 tabular-nums">
            <span>Last event: <span className="text-slate-200 font-mono">{lastTriggered}</span></span>
            <span>{activeProfile.elements.length} controls on canvas</span>
          </div>
        </div>

        {/* Element Inspector */}
        <aside className="xl:col-span-4 border border-[#232b3a] rounded-lg bg-[#111620] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#232b3a] bg-[#141a26] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                {selectedEl ? `Control: ${selectedEl.label}` : 'Select a Control'}
              </h2>
              <p className="text-[11px] text-slate-400 capitalize">
                {selectedEl ? `${selectedEl.type} · X ${selectedEl.xPercent}% / Y ${selectedEl.yPercent}%` : 'Click any element on the canvas'}
              </p>
            </div>
            {selectedEl && (
              <button
                onClick={deleteSelected}
                className="p-1.5 rounded-md text-slate-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                aria-label="Delete control"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {selectedEl ? (
            <div className="p-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-400">Label</span>
                  <input
                    type="text"
                    value={selectedEl.label}
                    onChange={(e) => updateElement(selectedEl.id, { label: e.target.value.slice(0, 8) })}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-100 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Shape</span>
                  <select
                    value={selectedEl.shape}
                    onChange={(e) => updateElement(selectedEl.id, { shape: e.target.value as ControlShape })}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-100"
                  >
                    <option value="circle">Circle</option>
                    <option value="rounded">Rounded</option>
                    <option value="square">Square</option>
                    <option value="diamond">Diamond</option>
                  </select>
                </label>
              </div>

              <SliderRow
                label="Size"
                value={selectedEl.sizeDp}
                min={44}
                max={180}
                step={2}
                suffix=" dp"
                onChange={(v) => updateElement(selectedEl.id, { sizeDp: v })}
              />
              <SliderRow
                label="Rotation"
                value={selectedEl.rotationDeg}
                min={-180}
                max={180}
                step={5}
                suffix="°"
                onChange={(v) => updateElement(selectedEl.id, { rotationDeg: v })}
              />
              <SliderRow
                label="Opacity"
                value={Math.round(selectedEl.opacity * 100)}
                min={15}
                max={100}
                step={5}
                suffix="%"
                onChange={(v) => updateElement(selectedEl.id, { opacity: v / 100 })}
              />
              <SliderRow
                label="Deadzone"
                value={Math.round(selectedEl.deadzone * 100)}
                min={0}
                max={45}
                step={1}
                suffix="%"
                onChange={(v) => updateElement(selectedEl.id, { deadzone: v / 100 })}
              />

              <div className="space-y-1.5">
                <span className="text-slate-400">Button Color</span>
                <div className="flex items-center gap-2 flex-wrap">
                  {COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      onClick={() => updateElement(selectedEl.id, { colorHex: hex })}
                      className={`w-6 h-6 rounded-full border cursor-pointer ${
                        selectedEl.colorHex === hex ? 'border-amber-400 scale-110' : 'border-white/20'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Set color ${hex}`}
                    />
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-[#1e2636] space-y-3">
                <label className="block space-y-1">
                  <span className="text-slate-400">Binding Type</span>
                  <select
                    value={selectedEl.bindType}
                    onChange={(e) => updateElement(selectedEl.id, { bindType: e.target.value as InputBindType })}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-100"
                  >
                    <option value="key">Keyboard Key</option>
                    <option value="mouse_button">Mouse Button</option>
                    <option value="analog_arrows">Analog → Arrows / WASD</option>
                    <option value="analog_mouse">Analog → Mouse Cursor</option>
                    <option value="macro_sequence">Macro Combo Sequence</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-slate-400">Primary Key / Action</span>
                  <select
                    value={selectedEl.primaryKey}
                    onChange={(e) => updateElement(selectedEl.id, { primaryKey: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-100 font-mono"
                  >
                    {KEY_OPTIONS.map((k) => (
                      <option key={k} value={k}>{k}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-slate-400">Bluetooth / USB Gamepad Map</span>
                  <select
                    value={selectedEl.gamepadButton || 'KEYCODE_BUTTON_A'}
                    onChange={(e) => updateElement(selectedEl.id, { gamepadButton: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-100 font-mono"
                  >
                    {GAMEPAD_OPTIONS.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </label>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-300">Turbo / Rapid-Fire</span>
                  <input
                    type="checkbox"
                    checked={selectedEl.turboEnabled}
                    onChange={(e) => updateElement(selectedEl.id, { turboEnabled: e.target.checked })}
                    className="w-4 h-4 accent-amber-500 cursor-pointer"
                  />
                </div>
                {selectedEl.turboEnabled && (
                  <SliderRow
                    label="Turbo Rate"
                    value={selectedEl.turboRateHz}
                    min={4}
                    max={30}
                    step={1}
                    suffix=" Hz"
                    onChange={(v) => updateElement(selectedEl.id, { turboRateHz: v })}
                  />
                )}
              </div>
            </div>
          ) : (
            <div className="p-6 text-xs text-slate-500 text-center">
              Select a control on the viewport to customize its size, shape, deadzone, color, and bindings.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, suffix, onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-slate-400">
      <span>{label}</span>
      <span className="font-mono tabular-nums text-slate-200">{value}{suffix}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-amber-500"
    />
  </div>
);
