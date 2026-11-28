import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from scripts.release_manifest import TARGETS, build_manifest


class ReleaseManifestTests(unittest.TestCase):
    def make_assets(self, root: Path, version: str = "0.3.0") -> Path:
        assets = root / "assets"
        assets.mkdir()
        for target, (platform_arch, extension) in TARGETS.items():
            name = f"volo-ai_v{version}_{platform_arch}{extension}"
            (assets / name).write_bytes(f"{target} payload".encode())
        return assets

    def test_writes_urls_and_checksums(self):
        with tempfile.TemporaryDirectory() as tmp:
            assets = self.make_assets(Path(tmp))
            output = build_manifest(
                assets,
                "0.3.0",
                "https://github.com/az-forge/volo-ai/releases/download/v0.3.0/",
            )
            self.assertEqual(output, assets / "latest.json")
            manifest = json.loads(output.read_text())
            self.assertEqual(manifest["version"], "0.3.0")
            self.assertEqual(set(manifest["targets"]), set(TARGETS))
            for target, (platform_arch, extension) in TARGETS.items():
                name = f"volo-ai_v0.3.0_{platform_arch}{extension}"
                entry = manifest["targets"][target]
                self.assertEqual(
                    entry["url"],
                    f"https://github.com/az-forge/volo-ai/releases/download/v0.3.0/{name}",
                )
                self.assertEqual(
                    entry["sha256"], hashlib.sha256(f"{target} payload".encode()).hexdigest()
                )

    def test_missing_target_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            assets = self.make_assets(Path(tmp))
            (assets / "volo-ai_v0.3.0_linux_x64.appimage").unlink()
            with self.assertRaisesRegex(ValueError, "Missing installer asset"):
                build_manifest(assets, "0.3.0", "https://example.com/releases")

    def test_invalid_version_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            assets = self.make_assets(Path(tmp))
            for version in ("v0.3.0", "0.3", "01.2.3"):
                with self.assertRaisesRegex(ValueError, "Invalid app version"):
                    build_manifest(assets, version, "https://example.com/releases")

    def test_symlink_asset_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            assets = self.make_assets(root)
            target = assets / "volo-ai_v0.3.0_macos_arm64.app.tar.gz"
            real = root / "real.tar.gz"
            target.rename(real)
            target.symlink_to(real)
            with self.assertRaisesRegex(ValueError, "Missing installer asset"):
                build_manifest(assets, "0.3.0", "https://example.com/releases")


if __name__ == "__main__":
    unittest.main()
