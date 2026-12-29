import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
HELPER = ROOT / "scripts" / "build_local_common.sh"
PS_TAIL = (
    " -Preset windows-cpu-release -ModelSet custom -Models 'vieneu_v3_turbo,crisperwhisper,omnivoice'"
    " -Target audiocpp_cli -CpuArch baseline -DeploymentBuild;"
    " if (-not $?) { exit 1 }; if ($LASTEXITCODE) { exit $LASTEXITCODE }"
)


def ps_command(script_path: str) -> str:
    return subprocess.check_output(
        [
            "bash",
            "-c",
            'source "$1" && audiocpp_ps_command "$2"',
            "bash",
            str(HELPER),
            script_path,
        ],
        text=True,
        cwd=ROOT,
    )


@unittest.skipUnless(shutil.which("bash"), "bash is required to source the helper")
class AudiocppPsCommandTests(unittest.TestCase):
    def test_plain_path(self):
        path = r"C:\repo\build\audio.cpp\scripts\build_windows.ps1"
        self.assertEqual(ps_command(path), f"& '{path}'{PS_TAIL}")

    def test_apostrophes_are_doubled_for_powershell(self):
        path = r"C:\Users\O'Neil's\repo\build_windows.ps1"
        expected = "& 'C:\\Users\\O''Neil''s\\repo\\build_windows.ps1'" + PS_TAIL
        self.assertEqual(ps_command(path), expected)


@unittest.skipUnless(shutil.which("bash"), "bash is required to source the helper")
class AudiocppMacosBuildTests(unittest.TestCase):
    def find_audiocpp_cli(self, checkout: Path) -> subprocess.CompletedProcess:
        return subprocess.run(
            [
                "bash",
                "-c",
                'source "$1" && LOCAL_BUILD_OS=macos && AUDIOCPP_DIR="$2" && find_audiocpp_cli',
                "bash",
                str(HELPER),
                str(checkout),
            ],
            text=True,
            capture_output=True,
            cwd=ROOT,
        )

    def test_macos_uses_metal_build_over_stale_cpu_build(self):
        with tempfile.TemporaryDirectory() as temporary:
            checkout = Path(temporary) / "audio.cpp"
            stale = checkout / "build" / "macos-cpu-release" / "bin" / "audiocpp_cli"
            fresh = checkout / "build" / "macos-metal-release" / "bin" / "audiocpp_cli"
            stale.parent.mkdir(parents=True)
            fresh.parent.mkdir(parents=True)
            stale.write_text("cpu-only", encoding="utf-8")
            fresh.write_text("cpu+metal", encoding="utf-8")

            result = self.find_audiocpp_cli(checkout)

        self.assertEqual(result.returncode, 0)
        self.assertEqual(result.stdout.strip(), str(fresh))

    def test_macos_fails_when_only_a_stale_cpu_build_exists(self):
        with tempfile.TemporaryDirectory() as temporary:
            checkout = Path(temporary) / "audio.cpp"
            stale = checkout / "build" / "macos-cpu-release" / "bin" / "audiocpp_cli"
            stale.parent.mkdir(parents=True)
            stale.write_text("cpu-only", encoding="utf-8")

            result = self.find_audiocpp_cli(checkout)

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("macos-metal-release", result.stderr)

    def test_macos_builds_embedded_metal_cli(self):
        helper = HELPER.read_text(encoding="utf-8")
        release = (ROOT / ".github/workflows/release.yml").read_text(encoding="utf-8")
        for source in (helper, release):
            with self.subTest(source=source):
                self.assertIn("-DENGINE_ENABLE_METAL=ON", source)
                self.assertIn("-DGGML_METAL_EMBED_LIBRARY=ON", source)
                self.assertIn("macos-metal-release", source)


if __name__ == "__main__":
    unittest.main()
