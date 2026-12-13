import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from scripts.release_manifest import (
    TARGETS,
    UPDATER_PLATFORMS,
    build_manifest,
    build_updater_manifest,
)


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


class UpdaterManifestTests(unittest.TestCase):
    BASE = "https://github.com/az-forge/volo-ai/releases/download/v0.3.0/"

    def make_assets(self, root: Path, version: str = "0.3.0") -> Path:
        assets = root / "assets"
        assets.mkdir()
        for platform_arch, extension in set(UPDATER_PLATFORMS.values()):
            name = f"volo-ai_v{version}_{platform_arch}{extension}"
            (assets / name).write_bytes(b"payload")
            (assets / f"{name}.sig").write_text(f"sig-of-{name}\n")
        return assets

    def test_lists_each_platform_with_its_signature(self):
        with tempfile.TemporaryDirectory() as tmp:
            assets = self.make_assets(Path(tmp))
            output = build_updater_manifest(
                assets, "0.3.0", self.BASE, "2026-12-13T07:00:00Z", "# Volo AI 0.3.0"
            )
            self.assertEqual(output, assets / "updater.json")
            manifest = json.loads(output.read_text())
            self.assertEqual(manifest["version"], "0.3.0")
            self.assertEqual(manifest["pub_date"], "2026-12-13T07:00:00Z")
            self.assertEqual(manifest["notes"], "# Volo AI 0.3.0")
            self.assertEqual(set(manifest["platforms"]), set(UPDATER_PLATFORMS))
            nsis = manifest["platforms"]["windows-x86_64"]
            self.assertEqual(nsis["url"], self.BASE + "volo-ai_v0.3.0_windows_x64.exe")
            self.assertEqual(nsis["signature"], "sig-of-volo-ai_v0.3.0_windows_x64.exe")
            self.assertEqual(
                manifest["platforms"]["windows-x86_64-msi"]["url"],
                self.BASE + "volo-ai_v0.3.0_windows_x64.msi",
            )
            self.assertEqual(
                manifest["platforms"]["darwin-aarch64"]["url"],
                self.BASE + "volo-ai_v0.3.0_macos_arm64.app.tar.gz",
            )
            self.assertEqual(
                manifest["platforms"]["linux-x86_64"]["url"],
                self.BASE + "volo-ai_v0.3.0_linux_x64.appimage",
            )

    def test_missing_or_empty_signature_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            assets = self.make_assets(Path(tmp))
            signature = assets / "volo-ai_v0.3.0_linux_x64.appimage.sig"
            signature.write_text("  \n")
            with self.assertRaisesRegex(ValueError, "Empty updater signature"):
                build_updater_manifest(assets, "0.3.0", self.BASE, "2026-12-13T07:00:00Z")
            signature.unlink()
            with self.assertRaisesRegex(ValueError, "Missing updater signature"):
                build_updater_manifest(assets, "0.3.0", self.BASE, "2026-12-13T07:00:00Z")

    def test_missing_installer_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            assets = self.make_assets(Path(tmp))
            (assets / "volo-ai_v0.3.0_windows_x64.msi").unlink()
            with self.assertRaisesRegex(ValueError, "Missing updater asset"):
                build_updater_manifest(assets, "0.3.0", self.BASE, "2026-12-13T07:00:00Z")


if __name__ == "__main__":
    unittest.main()
