#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

KEYSTORE="$ROOT_DIR/voltswf-release.jks"
if [ ! -f "$KEYSTORE" ]; then
  echo "==> Generating release signing keystore..."
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -alias voltswf_key \
    -keyalg RSA -keysize 4096 \
    -validity 10000 \
    -dname "CN=VoltSWF, OU=Emulator, O=VoltSWF, L=City, S=State, C=US"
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
