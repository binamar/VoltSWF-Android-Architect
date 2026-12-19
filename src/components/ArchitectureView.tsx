import React from 'react';
import { ArrowRight, Download } from 'lucide-react';
import { ProjectFile, ProjectFileCategory, ProjectMetadata } from '../types/project';

interface ArchitectureViewProps {
  meta: ProjectMetadata;
  files: ProjectFile[];
  onJumpToCategory: (cat: ProjectFileCategory) => void;
  onDownloadZip: () => void;
  isZipping: boolean;
}

const LAYERS: {
  num: string;
  title: string;
  stack: string;
  category: ProjectFileCategory;
  summary: string;
}[] = [
  {
    num: '01',
    title: 'UI & Library Layer',
    stack: 'Kotlin 2.1 · Jetpack Compose · Material 3',
    category: 'kotlin-ui',
    summary: 'Zero-WebView launcher, SAF offline scanner, Deep Engine Settings, freeform layout editor, and toggleable Debug HUD.',
  },
  {
    num: '02',
    title: 'Runtime Host & Input Router',
    stack: 'Isolated :emulator process · InputDevice API',
    category: 'kotlin-core',
    summary: 'Dedicated process isolation, physical Bluetooth/USB gamepad remapping, macro sequencing, turbo ticker, and .sol persistence.',
  },
  {
    num: '03',
    title: 'C++20 JNI & Hardware Bridge',
    stack: 'NDK r27 · CMake · Oboe · dlopen ICD',
    category: 'cpp-jni',
    summary: 'ANativeWindow binding, lock-free AAudio/OpenSL ES streaming via Oboe, CPU core affinity masks, Turnip Vulkan hooks, and POSIX sigaction crash trampoline.',
  },
  {
    num: '04',
    title: 'Native Rust Emulation Core',
    stack: 'ruffle_core · wgpu (Vulkan/GLES) · ringbuf',
    category: 'rust-core',
    summary: 'AVM1 (AS1/2) & AVM2 (AS3) bytecode execution, hardware Vulkan/GLES 3.2/2.0/Software backends, ZLIB/LZMA/ZIP extraction, and catch_unwind panic boundaries.',
  },
  {
    num: '05',
    title: 'Build, Signing & Packaging',
    stack: 'Gradle 8.8 · cargo-ndk · 16 KB page-aligned',
    category: 'build-config',
    summary: 'Automated cross-compilation across arm64-v8a, armeabi-v7a, and x86_64 into a standalone signed APK with zero internet permission.',
  },
];

export const ArchitectureView: React.FC<ArchitectureViewProps> = ({
  meta,
  files,
  onJumpToCategory,
  onDownloadZip,
  isZipping,
}) => {
  const totalLines = files.reduce((acc, f) => acc + f.content.split('\n').length, 0);

  return (
    <div className="space-y-8 pb-10">
      {/* Hero overview */}
      <div className="border-b border-[#232b3a] pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-3 max-w-3xl">
          <div className="text-xs text-amber-400 font-medium tracking-wide">
            Native Android Stack · Zero WebView · Offline Standalone APK
          </div>
          <h1 className="text-3xl sm:text-4xl font-semibold text-slate-100 leading-tight">
            Rust ruffle_core + C++20 JNI/Oboe + Jetpack Compose
          </h1>
          <p className="text-sm sm:text-[15px] text-slate-400 leading-relaxed max-w-2xl">
            Why this stack beats WebView wrappers and JVM interpreters: ActionScript 1, 2, and 3 bytecode runs in compiled Rust machine code, vectors render directly over Vulkan or GLES 3.2 through wgpu, and Oboe feeds AAudio MMAP exclusive streams with single-digit millisecond latency. A dedicated <code className="text-slate-200 text-xs">:emulator</code> process with POSIX signal guards ensures a corrupt SWF can never crash your game library.
          </p>
        </div>

        <button
          onClick={onDownloadZip}
          disabled={isZipping}
          className="px-5 py-2.5 text-sm font-semibold rounded-md bg-amber-600 text-[#0b0e14] hover:bg-amber-500 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          <Download className="w-4 h-4" />
          {isZipping ? 'Packaging...' : 'Download Android Project'}
        </button>
      </div>

      {/* Flat Key Specs Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#232b3a] rounded-lg bg-[#111620] divide-y lg:divide-y-0 lg:divide-x divide-[#232b3a]">
        <Spec label="Generated Files" value={`${files.length}`} sub={`${totalLines.toLocaleString()} lines of source`} />
        <Spec label="Target ABIs" value={`${meta.abis.length}`} sub={meta.abis.join(', ')} />
        <Spec label="Android SDK" value={`API ${meta.minSdk}–${meta.targetSdk}`} sub={`NDK ${meta.ndkVersion}`} />
        <Spec label="Permissions" value="Offline Only" sub="Zero INTERNET permission" />
      </div>

      {/* Clickable 5-Layer Architecture Diagram */}
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-lg font-semibold text-slate-100">01. Five-Layer Native Architecture</h2>
          <span className="text-xs text-slate-500">Click any layer to open its source files</span>
        </div>

        <div className="border border-[#232b3a] rounded-lg bg-[#111620] divide-y divide-[#232b3a]">
          {LAYERS.map((layer) => {
            const count = files.filter((f) => f.category === layer.category).length;
            return (
              <button
                key={layer.num}
                onClick={() => onJumpToCategory(layer.category)}
                className="w-full text-left px-5 py-4 hover:bg-white/[0.03] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <span className="font-mono text-xs text-amber-400 tabular-nums pt-0.5 shrink-0">
                    {layer.num}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">{layer.title}</span>
                      <span className="text-xs text-slate-500">·</span>
                      <span className="text-xs font-mono text-slate-400">{layer.stack}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 max-w-2xl">{layer.summary}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 pl-8 sm:pl-0">
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {count} files
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-amber-400 transition-colors" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Rationale Comparison Table */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-100">02. Why This Stack Outperforms Alternatives</h2>
        <div className="overflow-x-auto border border-[#232b3a] rounded-lg bg-[#111620]">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#232b3a] bg-[#141a26] text-slate-400">
                <th className="py-3 px-4 font-medium">Architecture Option</th>
                <th className="py-3 px-4 font-medium">AS1/2/3 Coverage</th>
                <th className="py-3 px-4 font-medium">GPU Pipeline</th>
                <th className="py-3 px-4 font-medium">Audio Latency</th>
                <th className="py-3 px-4 font-medium">Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1b2332] text-slate-300">
              <tr className="bg-amber-600/[0.06]">
                <td className="py-3 px-4 font-medium text-amber-300">Rust ruffle_core + C++20 JNI/Oboe</td>
                <td className="py-3 px-4">AVM1 &amp; AVM2 native</td>
                <td className="py-3 px-4">Vulkan / GLES 3.2 / 2.0 / CPU</td>
                <td className="py-3 px-4 font-mono tabular-nums">~2.7 ms (AAudio MMAP)</td>
                <td className="py-3 px-4 text-amber-300 font-medium">Selected Stack</td>
              </tr>
              <tr>
                <td className="py-3 px-4">Android WebView + WASM Ruffle</td>
                <td className="py-3 px-4">AVM1 &amp; AVM2 (JS bridge)</td>
                <td className="py-3 px-4">WebGL only (no MSAA/Turnip)</td>
                <td className="py-3 px-4 font-mono tabular-nums">~35–80 ms (WebAudio)</td>
                <td className="py-3 px-4 text-slate-500">Rejected (browser overhead)</td>
              </tr>
              <tr>
                <td className="py-3 px-4">Pure Kotlin / JVM SWF Interpreter</td>
                <td className="py-3 px-4">Partial AVM1 only</td>
                <td className="py-3 px-4">Canvas / Skia CPU</td>
                <td className="py-3 px-4 font-mono tabular-nums">~25 ms (AudioTrack)</td>
                <td className="py-3 px-4 text-slate-500">Rejected (GC stalls)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

const Spec: React.FC<{ label: string; value: string; sub: string }> = ({ label, value, sub }) => (
  <div className="px-5 py-4">
    <div className="text-xs text-slate-400">{label}</div>
    <div className="text-xl font-semibold text-slate-100 tabular-nums mt-1">{value}</div>
    <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">{sub}</div>
  </div>
);
