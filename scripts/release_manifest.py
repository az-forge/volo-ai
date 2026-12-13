"""Write latest.json for the curl installers and updater.json for the in-app updater."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path


TARGETS = {
    "macos-arm64": ("macos_arm64", ".app.tar.gz"),
    "linux-x64": ("linux_x64", ".appimage"),
    "windows-x64": ("windows_x64", ".exe"),
}
# Tauri's updater picks "<os>-<arch>-<installer>" first, then "<os>-<arch>".
# Each key points at a staged asset whose Tauri signature is staged beside it
# as "<asset>.sig".
UPDATER_PLATFORMS = {
    "windows-x86_64": ("windows_x64", ".exe"),
    "windows-x86_64-nsis": ("windows_x64", ".exe"),
    "windows-x86_64-msi": ("windows_x64", ".msi"),
    "darwin-aarch64": ("macos_arm64", ".app.tar.gz"),
    "darwin-aarch64-app": ("macos_arm64", ".app.tar.gz"),
    "linux-x86_64": ("linux_x64", ".appimage"),
    "linux-x86_64-appimage": ("linux_x64", ".appimage"),
}
_VERSION = re.compile(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)")


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def build_manifest(assets_dir: Path, version: str, base_url: str) -> Path:
    if not _VERSION.fullmatch(version):
        raise ValueError(f"Invalid app version: {version}")
    base_url = base_url.rstrip("/")
    prefix = f"volo-ai_v{version}_"
    targets = {}
    for target, (platform_arch, extension) in TARGETS.items():
        name = f"{prefix}{platform_arch}{extension}"
        path = assets_dir / name
        if path.is_symlink() or not path.is_file():
            raise ValueError(f"Missing installer asset: {name}")
        if path.stat().st_size <= 0:
            raise ValueError(f"Empty installer asset: {name}")
        targets[target] = {"url": f"{base_url}/{name}", "sha256": _sha256(path)}
    output = assets_dir / "latest.json"
    output.write_text(
        json.dumps({"version": version, "targets": targets}, indent=2) + "\n",
        encoding="utf-8",
    )
    return output


def build_updater_manifest(
    assets_dir: Path,
    version: str,
    base_url: str,
    pub_date: str,
    notes: str = "",
) -> Path:
    if not _VERSION.fullmatch(version):
        raise ValueError(f"Invalid app version: {version}")
    base_url = base_url.rstrip("/")
    prefix = f"volo-ai_v{version}_"
    platforms = {}
    for platform, (platform_arch, extension) in UPDATER_PLATFORMS.items():
        name = f"{prefix}{platform_arch}{extension}"
        path = assets_dir / name
        signature_path = assets_dir / f"{name}.sig"
        if path.is_symlink() or not path.is_file() or path.stat().st_size <= 0:
            raise ValueError(f"Missing updater asset: {name}")
        if signature_path.is_symlink() or not signature_path.is_file():
            raise ValueError(f"Missing updater signature: {signature_path.name}")
        signature = signature_path.read_text(encoding="utf-8").strip()
        if not signature:
            raise ValueError(f"Empty updater signature: {signature_path.name}")
        platforms[platform] = {"signature": signature, "url": f"{base_url}/{name}"}
    output = assets_dir / "updater.json"
    output.write_text(
        json.dumps(
            {"version": version, "notes": notes, "pub_date": pub_date, "platforms": platforms},
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    return output


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("assets_dir", type=Path, help="Directory holding the staged release assets")
    parser.add_argument("--version", required=True, help="Release version without the v prefix")
    parser.add_argument("--base-url", required=True, help="Base URL that serves the release assets")
    parser.add_argument("--notes", type=Path, help="Markdown release notes for updater.json")
    args = parser.parse_args()
    print(build_manifest(args.assets_dir, args.version, args.base_url))
    notes = args.notes.read_text(encoding="utf-8").strip() if args.notes else ""
    pub_date = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    print(build_updater_manifest(args.assets_dir, args.version, args.base_url, pub_date, notes))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
