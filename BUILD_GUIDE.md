# VoltSWF — Standalone Native Android Build Guide

## Prerequisites
- **JDK 17** (Temurin / OpenJDK 17)
- **Android SDK** API 35 & **NDK** `27.2.12479018`
- **CMake** `3.22.1`
- **Rust** `1.84.0+` with `cargo-ndk` (`cargo install cargo-ndk`)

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
./gradlew assembleDebug

# 3. Build signed release APK
bash scripts/build-release-apk.sh
```

## Option 3: Manual Sign & Zipalign Verification
```bash
zipalign -v -p 4 app/build/outputs/apk/release/app-release-unsigned.apk voltswf-aligned.apk
apksigner sign --ks voltswf-release.jks --ks-key-alias voltswf_key --out voltswf-signed.apk voltswf-aligned.apk
apksigner verify --verbose voltswf-signed.apk
adb install -r voltswf-signed.apk
```
