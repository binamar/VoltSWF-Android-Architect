# VoltSWF — Standalone Native Android Build Guide

## Prerequisites
- **JDK 17** (Temurin / OpenJDK 17)
- **Android SDK** API 35 & **NDK** `27.2.12479018`
- **CMake** `3.22.1`
- **Rust** `1.88.0+` with `cargo-ndk` (`cargo install cargo-ndk`)
- **Gradle** `8.11.1` when building from the command line (the GitHub workflow installs it for you).

## Option 1: Android Studio (Recommended)
1. Unzip the downloaded project and open the folder in **Android Studio Ladybug+**.
2. Install **NDK 27.2.12479018** and **CMake 3.22.1** via *SDK Manager → SDK Tools*.
3. Run `bash scripts/build-native.sh` once from the integrated Terminal to build `libvoltswf_core.a` for `arm64-v8a, armeabi-v7a, x86_64`.
4. Click **Build → Generate Signed Bundle / APK → APK**, select *release*, and finish.

## Option 2: Gradle CLI
```bash
export ANDROID_HOME="$HOME/Android/Sdk"
export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/27.2.12479018"

# 1. Cross-compile Rust core (AVM1/AVM2 + wgpu)
bash scripts/build-native.sh

# 2. Build debug APK (quick testing)
gradle assembleDebug --no-daemon

# 3. Build signed release APK
bash scripts/build-release-apk.sh
```

## Option 3: Verify and install the signed release APK
```bash
apksigner verify --verbose app/build/outputs/apk/release/app-release.apk
adb install -r app/build/outputs/apk/release/app-release.apk
```

## Option 4: Build and download from GitHub
Every successful push to `main`/`master`, or manual run of **Build VoltSWF Native Android APK**, builds Debug and Release APKs and publishes them on a GitHub Release. Open the repository's **Releases** page to download the APKs.

For upgrades that install over an earlier release, configure the repository signing secrets `VOLTSWF_KEYSTORE_BASE64`, `VOLTSWF_STORE_PASSWORD`, `VOLTSWF_KEY_ALIAS`, and `VOLTSWF_KEY_PASSWORD`. Without them, CI creates a temporary signing key for that run; the APK installs, but future builds cannot update it in place.
