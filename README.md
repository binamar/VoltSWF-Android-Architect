# VoltSWF — Native Android Flash Game Emulator (.SWF / .SPL / .ZIP)

A standalone, zero-WebView native Android Flash emulator built on top of the open-source **[Ruffle](https://github.com/ruffle-rs/ruffle)** Rust core (`ruffle_core` + `ruffle_render_wgpu`), **C++20 JNI + Oboe (AAudio / OpenSL ES)**, and **Kotlin / Jetpack Compose**.

## Project Layout (Ready for GitHub)
- `native/` — Real Rust `ruffle_core` engine (`PlayerBuilder`, `WgpuRenderBackend`, `AudioMixer` for Oboe, offline ZIP `NavigatorBackend`, `.sol` `StorageBackend`, `PlayerEvent` input mapping, and `catch_unwind` crash guard).
- `app/src/main/cpp/` — C++20 JNI bridge, `ANativeWindow` binding, lock-free Oboe audio engine, CPU affinity helper, optional Turnip/Mesa Vulkan driver loader, and POSIX `sigaction` crash trampoline.
- `app/src/main/java/org/voltswf/emulator/` — Kotlin + Jetpack Compose UI, SAF folder & single-file `.swf`/`.spl`/`.zip` picker, Deep Engine Settings, Freeform Virtual Controller Editor, Gamepad `InputDevice` router, `.sol` save manager, and isolated `:emulator` process host.
- `.github/workflows/build-apk.yml` — Automated GitHub Actions build that compiles Rust via `cargo-ndk` + Gradle and uploads an installable Android `.apk` artifact.
- `.github/workflows/build-ruffle-official.yml` — One-click manual workflow that builds the verified upstream **[ruffle-rs/ruffle-android](https://github.com/ruffle-rs/ruffle-android)** APK directly in GitHub Actions.

## How to Get the APK from GitHub (No PC Required)
1. Push this repository to GitHub.
2. Open the **Actions** tab in your GitHub repository.
3. Run **Build VoltSWF Native Android APK** (automatic on push) or **Build Verified Ruffle Android APK (Upstream Open-Source)** via *Run workflow*.
4. Download the generated `.apk` from the **Artifacts** section and install it on your Android phone.
