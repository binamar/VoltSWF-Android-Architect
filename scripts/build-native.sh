#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
NATIVE_DIR="$ROOT_DIR/native"
JNI_OUT="$ROOT_DIR/app/src/main/jniLibs"
NDK_VERSION="27.2.12479018"

if [ -z "${ANDROID_NDK_HOME:-}" ]; then
  if [ -d "${ANDROID_HOME:-$HOME/Android/Sdk}/ndk/$NDK_VERSION" ]; then
    export ANDROID_NDK_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}/ndk/$NDK_VERSION"
  else
    echo "ERROR: Set ANDROID_NDK_HOME to NDK r27 ($NDK_VERSION)." >&2
    exit 1
  fi
fi

echo "==> Installing Rust Android targets (arm64-v8a, armeabi-v7a, x86_64)..."
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android || true

cd "$NATIVE_DIR"
for ABI in arm64-v8a armeabi-v7a x86_64; do
  case "$ABI" in
    arm64-v8a)   RUST_TARGET="aarch64-linux-android" ;;
    armeabi-v7a) RUST_TARGET="armv7-linux-androideabi" ;;
    x86_64)      RUST_TARGET="x86_64-linux-android" ;;
    *) continue ;;
  esac

  echo "==> Building libvoltswf_core.a for $ABI ($RUST_TARGET)..."
  cargo ndk -t "$ABI" --platform 26 build --release
  mkdir -p "$JNI_OUT/$ABI"
  cp "target/$RUST_TARGET/release/libvoltswf_core.a" "$JNI_OUT/$ABI/libvoltswf_core.a"
done

echo "==> Native Rust static libraries ready in app/src/main/jniLibs/"
