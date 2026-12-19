import React, { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { ProjectMetadata } from '../types/project';
import { copyToClipboard } from '../utils/zipExporter';

interface BuildGuideViewProps {
  meta: ProjectMetadata;
  onChangeMeta: (next: ProjectMetadata) => void;
  onDownloadZip: () => void;
  isZipping: boolean;
}

const ALL_ABIS = ['arm64-v8a', 'armeabi-v7a', 'x86_64'];

export const BuildGuideView: React.FC<BuildGuideViewProps> = ({
  meta,
  onChangeMeta,
  onDownloadZip,
  isZipping,
}) => {
  const [copiedId, setCopiedId] = useState<string>('');

  const toggleAbi = (abi: string) => {
    const exists = meta.abis.includes(abi);
    if (exists && meta.abis.length === 1) return; // keep at least 1 ABI
    onChangeMeta({
      ...meta,
      abis: exists ? meta.abis.filter((a) => a !== abi) : [...meta.abis, abi],
    });
  };

  const handleCopy = async (id: string, cmd: string) => {
    const ok = await copyToClipboard(cmd);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1800);
    }
  };

  const step1Cmd = `rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android\ncargo install cargo-ndk`;
  const step2Cmd = `export ANDROID_HOME="$HOME/Android/Sdk"\nexport ANDROID_NDK_HOME="$ANDROID_HOME/ndk/${meta.ndkVersion}"\nbash scripts/build-native.sh`;
  const step3Cmd = `# Signed standalone release APK (generates keystore if absent)\nbash scripts/build-release-apk.sh`;
  const step4Cmd = `zipalign -v -p 4 app/build/outputs/apk/release/app-release-unsigned.apk ${meta.appName.toLowerCase()}-aligned.apk\napksigner sign --ks voltswf-release.jks --ks-key-alias voltswf_key --out ${meta.appName.toLowerCase()}-signed.apk ${meta.appName.toLowerCase()}-aligned.apk\napksigner verify --verbose ${meta.appName.toLowerCase()}-signed.apk\nadb install -r ${meta.appName.toLowerCase()}-signed.apk`;

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#232b3a] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100">APK Build &amp; Signing Guide</h1>
          <p className="text-sm text-slate-400 mt-1">
            Customize your Gradle package metadata below — every generated manifest, JNI symbol, and build script updates live before export.
          </p>
        </div>
        <button
          onClick={onDownloadZip}
          disabled={isZipping}
          className="px-4 py-2 text-xs font-semibold rounded-md bg-amber-600 text-[#0b0e14] hover:bg-amber-500 flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          <Download className="w-3.5 h-3.5" />
          {isZipping ? 'Packaging...' : 'Export Configured ZIP'}
        </button>
      </div>

      {/* Live Project Identity Editor */}
      <section className="border border-[#232b3a] rounded-lg bg-[#111620] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-100">Project Identity &amp; Toolchain Parameters</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <Field label="App Name">
            <input
              type="text"
              value={meta.appName}
              onChange={(e) => onChangeMeta({ ...meta, appName: e.target.value || 'VoltSWF' })}
              className="w-full px-3 py-2 rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-100"
            />
          </Field>
          <Field label="Package / Application ID">
            <input
              type="text"
              value={meta.packageName}
              onChange={(e) => onChangeMeta({ ...meta, packageName: e.target.value || 'org.voltswf.emulator' })}
              className="w-full px-3 py-2 rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-100 font-mono"
            />
          </Field>
          <Field label="Version Name / Code">
            <div className="flex gap-2">
              <input
                type="text"
                value={meta.versionName}
                onChange={(e) => onChangeMeta({ ...meta, versionName: e.target.value })}
                className="flex-1 px-3 py-2 rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-100 font-mono"
              />
              <input
                type="number"
                value={meta.versionCode}
                onChange={(e) => onChangeMeta({ ...meta, versionCode: Number(e.target.value) || 1 })}
                className="w-20 px-2 py-2 rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-100 font-mono tabular-nums"
              />
            </div>
          </Field>
          <Field label="Min SDK API">
            <input
              type="number"
              min={24}
              max={35}
              value={meta.minSdk}
              onChange={(e) => onChangeMeta({ ...meta, minSdk: Number(e.target.value) || 26 })}
              className="w-full px-3 py-2 rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-100 font-mono tabular-nums"
            />
          </Field>
          <Field label="Target / Compile SDK">
            <input
              type="number"
              min={30}
              max={36}
              value={meta.targetSdk}
              onChange={(e) => {
                const v = Number(e.target.value) || 35;
                onChangeMeta({ ...meta, targetSdk: v, compileSdk: v });
              }}
              className="w-full px-3 py-2 rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-100 font-mono tabular-nums"
            />
          </Field>
          <Field label="NDK Version">
            <input
              type="text"
              value={meta.ndkVersion}
              onChange={(e) => onChangeMeta({ ...meta, ndkVersion: e.target.value })}
              className="w-full px-3 py-2 rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-100 font-mono"
            />
          </Field>
        </div>

        <div className="pt-2 flex flex-wrap items-center gap-3 text-xs">
          <span className="text-slate-400">Included ABIs:</span>
          {ALL_ABIS.map((abi) => {
            const active = meta.abis.includes(abi);
            return (
              <button
                key={abi}
                onClick={() => toggleAbi(abi)}
                className={`px-3 py-1 rounded-md font-mono border cursor-pointer transition-colors ${
                  active
                    ? 'bg-amber-600/15 border-amber-500/70 text-amber-300'
                    : 'bg-[#0b0e14] border-[#232b3a] text-slate-500'
                }`}
              >
                {abi}
              </button>
            );
          })}
        </div>
      </section>

      {/* Step-by-Step Compilation Commands */}
      <div className="space-y-4">
        <CmdBlock
          id="s1"
          step="01. Install Rust Android targets & cargo-ndk"
          desc="Required once per build workstation alongside JDK 17 and Android Studio Ladybug+."
          command={step1Cmd}
          copied={copiedId === 's1'}
          onCopy={() => handleCopy('s1', step1Cmd)}
        />
        <CmdBlock
          id="s2"
          step="02. Cross-compile native Rust emulation core"
          desc={`Compiles ruffle_core + wgpu static libraries with 16 KB page alignment for ${meta.abis.join(', ')}.`}
          command={step2Cmd}
          copied={copiedId === 's2'}
          onCopy={() => handleCopy('s2', step2Cmd)}
        />
        <CmdBlock
          id="s3"
          step="03. Build & sign standalone release APK"
          desc="Generates a 4096-bit RSA keystore on first run, executes Gradle assembleRelease, and verifies the signature."
          command={step3Cmd}
          copied={copiedId === 's3'}
          onCopy={() => handleCopy('s3', step3Cmd)}
        />
        <CmdBlock
          id="s4"
          step="04. Manual zipalign, apksigner & ADB install"
          desc="Use this path when signing externally via Android SDK Build-Tools instead of Gradle."
          command={step4Cmd}
          copied={copiedId === 's4'}
          onCopy={() => handleCopy('s4', step4Cmd)}
        />
      </div>
    </div>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="space-y-1.5 block">
    <span className="text-slate-400">{label}</span>
    {children}
  </label>
);

const CmdBlock: React.FC<{
  id: string;
  step: string;
  desc: string;
  command: string;
  copied: boolean;
  onCopy: () => void;
}> = ({ step, desc, command, copied, onCopy }) => (
  <section className="border border-[#232b3a] rounded-lg bg-[#111620] overflow-hidden">
    <div className="px-5 py-3.5 border-b border-[#232b3a] flex flex-wrap items-center justify-between gap-3 bg-[#141a26]">
      <div>
        <h3 className="text-sm font-semibold text-slate-100">{step}</h3>
        <p className="text-xs text-slate-400 mt-0.5">{desc}</p>
      </div>
      <button
        onClick={onCopy}
        className="px-3 py-1.5 text-xs font-medium rounded-md border border-[#323d52] text-slate-200 hover:bg-white/[0.06] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
      >
        {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
    <pre className="p-4 text-xs font-mono text-amber-200/90 bg-[#0d1118] overflow-x-auto leading-relaxed">
      {command}
    </pre>
  </section>
);
