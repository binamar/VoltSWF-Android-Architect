import { ControlProfile, EngineConfig, ProjectFile, ProjectMetadata } from '../../types/project';

export function generateScriptsAndDocs(
  meta: ProjectMetadata,
  engineConfig: EngineConfig,
  controlProfiles: ControlProfile[]
): ProjectFile[] {
  return [
    {
      path: 'app/src/main/assets/default_engine_config.json',
      category: 'assets-scripts',
      language: 'json',
      summary: 'Your customized Deep Engine Settings embedded as the default APK configuration.',
      content: JSON.stringify(engineConfig, null, 2),
    },
    {
      path: 'app/src/main/assets/control_profiles.json',
      category: 'assets-scripts',
      language: 'json',
      summary: 'Your customized virtual controller layouts seeded into the APK on first launch.',
      content: JSON.stringify(controlProfiles, null, 2),
    },
    {
      path: 'scripts/build-native.sh',
      category: 'assets-scripts',
      language: 'bash',
      summary: 'Cross-compiles Rust ruffle_core staticlib for all selected Android ABIs using cargo-ndk.',
      content: `#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
NATIVE_DIR="$ROOT_DIR/native"
JNI_OUT="$ROOT_DIR/app/src/main/jniLibs"
NDK_VERSION="${meta.ndkVersion}"

if [ -z "\${ANDROID_NDK_HOME:-}" ]; then
  if [ -d "\${ANDROID_HOME:-$HOME/Android/Sdk}/ndk/$NDK_VERSION" ]; then
    export ANDROID_NDK_HOME="\${ANDROID_HOME:-$HOME/Android/Sdk}/ndk/$NDK_VERSION"
  else
    echo "ERROR: Set ANDROID_NDK_HOME to NDK r27 ($NDK_VERSION)." >&2
    exit 1
  fi
fi

echo "==> Installing Rust Android targets (${meta.abis.join(', ')})..."
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android || true

cd "$NATIVE_DIR"
for ABI in ${meta.abis.join(' ')}; do
  case "$ABI" in
    arm64-v8a)   RUST_TARGET="aarch64-linux-android" ;;
    armeabi-v7a) RUST_TARGET="armv7-linux-androideabi" ;;
    x86_64)      RUST_TARGET="x86_64-linux-android" ;;
    *) continue ;;
  esac

  echo "==> Building libvoltswf_core.a for $ABI ($RUST_TARGET)..."
  cargo ndk -t "$ABI" --platform ${meta.minSdk} build --release
  mkdir -p "$JNI_OUT/$ABI"
  cp "target/$RUST_TARGET/release/libvoltswf_core.a" "$JNI_OUT/$ABI/libvoltswf_core.a"
done

echo "==> Native Rust static libraries ready in app/src/main/jniLibs/"
`,
    },
    {
      path: 'scripts/build-release-apk.sh',
      category: 'assets-scripts',
      language: 'bash',
      summary: 'Generates release keystore (if absent), builds native libs, compiles, signs, and aligns APK.',
      content: `#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

KEYSTORE="$ROOT_DIR/voltswf-release.jks"
if [ ! -f "$KEYSTORE" ]; then
  echo "==> Generating release signing keystore..."
  keytool -genkeypair -v \\
    -keystore "$KEYSTORE" \\
    -alias voltswf_key \\
    -keyalg RSA -keysize 4096 \\
    -validity 10000 \\
    -dname "CN=${meta.appName}, OU=Emulator, O=VoltSWF, L=City, S=State, C=US"
fi

if [ ! -f "$ROOT_DIR/keystore.properties" ]; then
  read -rsp "Enter keystore password: " KS_PASS; echo
  cat > "$ROOT_DIR/keystore.properties" <<EOF
storeFile=$KEYSTORE
storePassword=$KS_PASS
keyAlias=voltswf_key
keyPassword=$KS_PASS
EOF
fi

bash "$ROOT_DIR/scripts/build-native.sh"
gradle assembleRelease --no-daemon --stacktrace

APK_OUT="$ROOT_DIR/app/build/outputs/apk/release/app-release.apk"
echo "==> Signed standalone APK built at: $APK_OUT"
apksigner verify --verbose "$APK_OUT"
`,
    },
    {
      path: 'BUILD_GUIDE.md',
      category: 'assets-scripts',
      language: 'markdown',
      summary: 'Step-by-step instructions for Android Studio, Gradle CLI, and standalone signing.',
      content: `# ${meta.appName} — Standalone Native Android Build Guide

## Prerequisites
- **JDK 17** (Temurin / OpenJDK 17)
- **Android SDK** API ${meta.compileSdk} & **NDK** \`${meta.ndkVersion}\`
- **CMake** \`3.22.1\`
- **Rust** \`${meta.rustChannel}+\` with \`cargo-ndk\` (\`cargo install cargo-ndk\`)
- **Gradle** \`8.11.1\` when building from the command line (the GitHub workflow installs it for you).

## Option 1: Android Studio (Recommended)
1. Unzip the downloaded project and open the folder in **Android Studio Ladybug+**.
2. Install **NDK ${meta.ndkVersion}** and **CMake 3.22.1** via *SDK Manager → SDK Tools*.
3. Run \`bash scripts/build-native.sh\` once from the integrated Terminal to build \`libvoltswf_core.a\` for \`${meta.abis.join(', ')}\`.
4. Click **Build → Generate Signed Bundle / APK → APK**, select *release*, and finish.

## Option 2: Gradle CLI
\`\`\`bash
export ANDROID_HOME="$HOME/Android/Sdk"
export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/${meta.ndkVersion}"

# 1. Cross-compile Rust core (AVM1/AVM2 + wgpu)
bash scripts/build-native.sh

# 2. Build debug APK (quick testing)
gradle assembleDebug --no-daemon

# 3. Build signed release APK
bash scripts/build-release-apk.sh
\`\`\`

## Option 3: Verify and install the signed release APK
\`\`\`bash
apksigner verify --verbose app/build/outputs/apk/release/app-release.apk
adb install -r app/build/outputs/apk/release/app-release.apk
\`\`\`

## Option 4: Build and download from GitHub
Every successful push to \`main\`/\`master\`, or manual run of **Build VoltSWF Native Android APK**, builds Debug and Release APKs and publishes them on a GitHub Release. Open the repository's **Releases** page to download the APKs.

For upgrades that install over an earlier release, configure the repository signing secrets \`VOLTSWF_KEYSTORE_BASE64\`, \`VOLTSWF_STORE_PASSWORD\`, \`VOLTSWF_KEY_ALIAS\`, and \`VOLTSWF_KEY_PASSWORD\`. Without them, CI creates a temporary signing key for that run; the APK installs, but future builds cannot update it in place.
`,
    },
  ];
}
