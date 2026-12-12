"""Write latest.json for the curl installers."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path


TARGETS = {
    "macos-arm64": ("macos_arm64", ".app.tar.gz"),
    "linux-x64": ("linux_x64", ".appimage"),
    "windows-x64": ("windows_x64", ".exe"),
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


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("assets_dir", type=Path, help="Directory holding the staged release assets")
    parser.add_argument("--version", required=True, help="Release version without the v prefix")
    parser.add_argument("--base-url", required=True, help="Base URL that serves the release assets")
    args = parser.parse_args()
    print(build_manifest(args.assets_dir, args.version, args.base_url))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
