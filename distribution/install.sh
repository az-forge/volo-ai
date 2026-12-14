#!/bin/sh
# Installs Volo AI on macOS (Apple Silicon) or Linux (x86_64):
#
#   curl -fsSL https://github.com/az-forge/volo-ai/releases/latest/download/install.sh | sh
#
# Downloads the latest release, checks its sha256 (and, on macOS, its signature),
# and installs it: Volo AI.app in ~/Applications, or on Linux the AppImage under
# ~/.local/share/volo-ai with a `volo-ai` command and a desktop entry. Running it
# again updates the install.
#
# VOLO_AI_RELEASES_URL overrides the release base URL. On macOS,
# VOLO_AI_APP_DIR names the folder that holds Volo AI.app (default ~/Applications).
set -eu

releases=${VOLO_AI_RELEASES_URL:-https://github.com/az-forge/volo-ai/releases/latest/download}
releases=${releases%/}
bin="$HOME/.local/bin"
data=${XDG_DATA_HOME:-$HOME/.local/share}
icons="$data/icons/hicolor/256x256/apps"

say() { printf '%s\n' "$*"; }
fail() { say "volo-ai: $*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || fail "needs $1"; }
sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1
  else shasum -a 256 "$1" | cut -d' ' -f1; fi
}

need curl
need tar
case "$(uname -s)" in
  Darwin) os=macos ;;
  Linux) os=linux ;;
  *) fail "no build for $(uname -s); build from source: https://github.com/az-forge/volo-ai#build-a-release-app" ;;
esac
case "$(uname -m)" in
  x86_64 | amd64) arch=x86_64 ;;
  arm64 | aarch64) arch=aarch64 ;;
  *) fail "no build for $(uname -m)" ;;
esac
if [ "$os" = macos ]; then
  if [ "$arch" = x86_64 ] && [ "$(sysctl -n hw.optional.arm64 2>/dev/null || true)" = 1 ]; then
    arch=aarch64
  fi
  [ "$arch" = aarch64 ] || fail "Intel Macs are not supported; build from source: https://github.com/az-forge/volo-ai#build-a-release-app"
  target=macos-arm64
else
  [ "$arch" = x86_64 ] || fail "only x86_64 Linux is supported; build from source: https://github.com/az-forge/volo-ai#build-a-release-app"
  target=linux-x64
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

say "Checking the latest release ..."
curl -fsSL -o "$tmp/latest.json" -- "$releases/latest.json" || fail "cannot reach $releases"
flat=$(tr -d '\n ' < "$tmp/latest.json")
entry=$(printf '%s' "$flat" | sed -n "s/.*\"$target\":{\([^}]*\)}.*/\1/p")
url=$(printf '%s' "$entry" | sed -n 's/.*"url":"\([^"]*\)".*/\1/p')
want=$(printf '%s' "$entry" | sed -n 's/.*"sha256":"\([^"]*\)".*/\1/p')
version=$(printf '%s' "$flat" | sed -n 's/^{"version":"\([^"]*\)".*/\1/p')
[ -n "$url" ] && [ -n "$want" ] || fail "the release has no $target build"

name=$(printf '%s' "$url" | sed 's|.*/||')
say "Downloading Volo AI ${version:-} for $target ..."
curl -fSL --progress-bar -o "$tmp/$name" -- "$url" || fail "download failed"
say "Verifying the download ..."
[ "$(sha256 "$tmp/$name")" = "$want" ] || fail "download is damaged (checksum mismatch); try again"
say "Installing Volo AI ${version:-} ..."

if [ "$os" = macos ]; then
  apps=${VOLO_AI_APP_DIR:-$HOME/Applications}
  app="$apps/Volo AI.app"
  tar -xzf "$tmp/$name" -C "$tmp" || fail "cannot extract the app archive"
  [ -d "$tmp/Volo AI.app" ] || fail "the archive has no Volo AI.app"
  /usr/bin/codesign --verify --deep --strict "$tmp/Volo AI.app" || fail "invalid app signature"
  mkdir -p "$apps"
  rm -rf "$app"
  mv "$tmp/Volo AI.app" "$app"
  /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$app" 2>/dev/null || true
  say "Volo AI $version is installed in $app."
  if [ -d "/Applications/Volo AI.app" ] && [ "$apps" != "/Applications" ]; then
    say "Note: another copy exists at /Applications/Volo AI.app; open the one in $apps."
  fi
  if command -v pgrep >/dev/null 2>&1 && pgrep -f "$app/Contents/MacOS/volo-ai-desktop" >/dev/null 2>&1; then
    say "Quit and reopen Volo AI to use the new version."
  fi
else
  home="$data/volo-ai"
  mkdir -p "$bin" "$data/applications"
  rm -rf "$home.new"
  mkdir -p "$home.new"
  cp "$tmp/$name" "$home.new/volo-ai.AppImage"
  chmod +x "$home.new/volo-ai.AppImage"
  icon=applications-multimedia
  if ( cd "$tmp" && "$home.new/volo-ai.AppImage" --appimage-extract .DirIcon >/dev/null 2>&1 ); then
    if [ -f "$tmp/squashfs-root/.DirIcon" ]; then
      mkdir -p "$icons"
      cp "$tmp/squashfs-root/.DirIcon" "$icons/volo-ai.png"
      icon=volo-ai
    fi
    rm -rf "$tmp/squashfs-root"
  fi
  rm -rf "$home"
  mv "$home.new" "$home"
  ln -sfn "$home/volo-ai.AppImage" "$bin/volo-ai"
  cat > "$data/applications/volo-ai.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Volo AI
Comment=Local text-to-speech desktop app
Exec="$home/volo-ai.AppImage"
Icon=$icon
Terminal=false
Categories=AudioVideo;Audio;
StartupWMClass=volo-ai-desktop
DESKTOP
  command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$data/applications" 2>/dev/null || true
  say "Volo AI $version is installed in $home; run it with: volo-ai"
  case ":$PATH:" in
    *":$bin:"*) ;;
    *) say "Add $bin to your PATH to run volo-ai from a terminal." ;;
  esac
  say "Or launch Volo AI from your application menu."
  if command -v pgrep >/dev/null 2>&1 && pgrep -f "$home/volo-ai.AppImage" >/dev/null 2>&1; then
    say "Quit and reopen Volo AI to use the new version."
  fi
fi
