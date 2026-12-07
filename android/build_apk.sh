#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TOOLCHAIN_DIR="/Users/michdeleon/.gemini/antigravity/scratch/android-toolchain"

export JAVA_HOME="$TOOLCHAIN_DIR/jdk-17/Contents/Home"
export ANDROID_HOME="$TOOLCHAIN_DIR/sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
GRADLE_BIN="$TOOLCHAIN_DIR/gradle-8.7/bin/gradle"

cd "$SCRIPT_DIR"
"$GRADLE_BIN" assembleDebug --no-daemon

APK_OUT="$SCRIPT_DIR/app/build/outputs/apk/debug/app-debug.apk"
ls -lh "$APK_OUT"
