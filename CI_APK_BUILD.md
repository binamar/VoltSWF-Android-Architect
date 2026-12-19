# CI: building the Android APK with GitHub Actions

> Written for humans **and for other AI assistants** that continue this work.

## What this repository is
`VoltSWF Android Architect` is a Vite + React + TypeScript web app. It does **not** contain the Android app
directly: the generators in `src/data/generators/*.ts` emit the full native project as strings
(Rust `ruffle_core` + `wgpu`, C++20 JNI/Oboe, Kotlin/Jetpack Compose, Gradle). The web UI normally exports it as a ZIP.

## What was added (nothing existing was modified)
| File | Purpose |
| --- | --- |
| `scripts/export-android-project.ts` | Imports `buildAndroidProjectFiles` + the presets and writes the generated project to `android-project/`. Overrides come from env vars only. |
| `.github/workflows/build-apk.yml` | Generates the project, builds the Rust core with `cargo-ndk`, then builds debug/release APKs with Gradle and uploads them. |
| `CI_APK_BUILD.md` | This file. |

## Pipeline
1. Generate `android-project/` with Bun (no `bun install` needed, the generators only import types).
2. JDK 17, Android SDK platform/build-tools 35, NDK `27.2.12479018`, CMake `3.22.1` (all read from the generated metadata).
3. Rust stable + Android targets + `cargo-ndk`, cached with `Swatinem/rust-cache`.
4. `scripts/build-native.sh` (generated) cross-compiles `libvoltswf_core.a` per ABI.
5. Guard step: fails if any `libvoltswf_core.a` is missing (otherwise CMake silently builds an APK **without** the emulator core).
6. Gradle 8.11.1 (no wrapper is generated) runs `assembleDebug` / `assembleRelease` with `SKIP_RUST_BUILD=1`.
7. Verification: each APK must contain `lib/<abi>/libvoltswf_jni.so` and pass `apksigner verify`.
8. Artifacts: `voltswf-apks`, `voltswf-android-project-source`. Tags `v*` also publish a GitHub Release (all 3 ABIs).

## Running it
Actions tab, **Build Android APK**, **Run workflow**. Inputs: `abis`, `build_type`, `engine_preset`, `rust_lto`.
Pushes to `main` build `arm64-v8a` only (fast). `git tag v1.0.0 && git push --tags` builds all ABIs and creates a release.

## Signing
Release APKs use repository secrets when present: `VOLTSWF_KEYSTORE_BASE64`, `VOLTSWF_STORE_PASSWORD`,
`VOLTSWF_KEY_ALIAS`, `VOLTSWF_KEY_PASSWORD`. Without them a throw-away keystore is generated: the APK installs,
but a later build cannot update it in place.

## Rules for future edits
* Do not edit the web app to make CI pass. Fix CI in the workflow/script, or override via env vars.
* The generated project is a build output; never commit `android-project/`.
