#!/usr/bin/env bash
# Install Flutter on the Vercel builder and produce build/web.
set -euo pipefail

FLUTTER_ROOT="${FLUTTER_ROOT:-$HOME/flutter}"
FLUTTER_CHANNEL="${FLUTTER_CHANNEL:-stable}"

if [[ ! -x "$FLUTTER_ROOT/bin/flutter" ]]; then
  echo "Cloning Flutter ($FLUTTER_CHANNEL)…"
  rm -rf "$FLUTTER_ROOT"
  git clone https://github.com/flutter/flutter.git \
    --depth 1 \
    -b "$FLUTTER_CHANNEL" \
    "$FLUTTER_ROOT"
fi

export PATH="$FLUTTER_ROOT/bin:$PATH"
flutter config --no-analytics --enable-web
flutter precache --web
flutter pub get

if [[ -z "${API_BASE:-}" ]]; then
  echo "ERROR: set API_BASE (e.g. https://eschool-api.vercel.app/api/v1)" >&2
  exit 1
fi

echo "Building Flutter web → API_BASE=$API_BASE"
flutter build web --release --dart-define=API_BASE="$API_BASE"
