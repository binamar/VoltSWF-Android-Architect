/**
 * CI helper: materialises the native Android project (Rust + C++20 JNI/Oboe + Kotlin/Compose)
 * that "VoltSWF Android Architect" generates, so GitHub Actions can compile it into an APK.
 *
 * This script only IMPORTS the app's own generators. It does not modify any app source file,
 * so the web app and the generated project stay exactly as designed.
 *
 * Run with:  bun run scripts/export-android-project.ts
 *
 * Environment overrides (all optional):
 *   VOLTSWF_OUT_DIR              output folder                      (default: android-project)
 *   VOLTSWF_ENGINE_PRESET        max_performance | max_compatibility | battery_saver
 *                                                                    (default: max_performance)
 *   VOLTSWF_ABIS                 comma separated ABIs               (default: the app's defaults)
 *   VOLTSWF_VERSION_CODE_OFFSET  integer added to versionCode       (default: 0)
 *
 * stdout carries only `key=value` lines (consumed as $GITHUB_OUTPUT). All logs go to stderr.
 */
import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { buildAndroidProjectFiles } from '../src/data/androidProject';
import {
  DEFAULT_CONTROL_PROFILES,
  DEFAULT_PROJECT_METADATA,
  ENGINE_PRESETS,
} from '../src/data/presets';

const log = (...args: unknown[]): void => console.error('[export-android-project]', ...args);

const ALLOWED_ABIS = ['arm64-v8a', 'armeabi-v7a', 'x86_64'];
const REQUIRED_FILES = [
  'settings.gradle.kts',
  'build.gradle.kts',
  'app/build.gradle.kts',
  'app/src/main/AndroidManifest.xml',
  'app/src/main/cpp/CMakeLists.txt',
  'native/Cargo.toml',
  'scripts/build-native.sh',
];

const cwd = process.cwd();
const outDir = resolve(process.env.VOLTSWF_OUT_DIR || 'android-project');
if (outDir === cwd || !outDir.startsWith(cwd + sep)) {
  throw new Error(`Refusing to use output dir "${outDir}": it must be a sub-folder of ${cwd}`);
}

const presetName = (process.env.VOLTSWF_ENGINE_PRESET || 'max_performance') as keyof typeof ENGINE_PRESETS;
const engineConfig = ENGINE_PRESETS[presetName];
if (!engineConfig) {
  throw new Error(
    `Unknown VOLTSWF_ENGINE_PRESET "${presetName}". Use one of: ${Object.keys(ENGINE_PRESETS).join(', ')}`
  );
}

const abis = (process.env.VOLTSWF_ABIS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
for (const abi of abis) {
  if (!ALLOWED_ABIS.includes(abi)) {
    throw new Error(`Unsupported ABI "${abi}". Allowed: ${ALLOWED_ABIS.join(', ')}`);
  }
}

const versionOffset = Number.parseInt(process.env.VOLTSWF_VERSION_CODE_OFFSET || '0', 10) || 0;

const meta = {
  ...DEFAULT_PROJECT_METADATA,
  ...(abis.length > 0 ? { abis } : {}),
  versionCode: DEFAULT_PROJECT_METADATA.versionCode + versionOffset,
};

const files = buildAndroidProjectFiles(meta, engineConfig, DEFAULT_CONTROL_PROFILES);

rmSync(outDir, { recursive: true, force: true });
for (const file of files) {
  const target = resolve(outDir, file.path);
  if (!target.startsWith(outDir + sep)) {
    throw new Error(`Unsafe generated path: ${file.path}`);
  }
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, file.content, 'utf8');
  if (file.path.endsWith('.sh')) {
    chmodSync(target, 0o755);
  }
}

const written = new Set(files.map((f) => f.path));
const missing = REQUIRED_FILES.filter((p) => !written.has(p));
if (missing.length > 0) {
  throw new Error(`Generator output is missing required files: ${missing.join(', ')}`);
}

log(`Wrote ${files.length} files to ${outDir}`);
log(`preset=${presetName} abis=${meta.abis.join(',')} versionCode=${meta.versionCode}`);

console.log(`package=${meta.packageName}`);
console.log(`ndk_version=${meta.ndkVersion}`);
console.log(`compile_sdk=${meta.compileSdk}`);
console.log(`min_sdk=${meta.minSdk}`);
console.log(`abis=${meta.abis.join(',')}`);
console.log(`file_count=${files.length}`);
