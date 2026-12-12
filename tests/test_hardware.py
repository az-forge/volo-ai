import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from tts_mcp import hardware


def _sysconf(pages, page_size):
    values = {"SC_PHYS_PAGES": pages, "SC_PAGE_SIZE": page_size}
    return lambda name: values[name]


class HardwareSnapshotTests(unittest.TestCase):
    def setUp(self):
        hardware._static_snapshot.cache_clear()
        self.addCleanup(hardware._static_snapshot.cache_clear)
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.data_dir = Path(temporary.name)

    def test_macos_arm64_reports_apple_gpu(self):
        with (
            patch.object(sys, "platform", "darwin"),
            patch("platform.system", return_value="Darwin"),
            patch("platform.machine", return_value="arm64"),
            patch("os.sysconf", side_effect=_sysconf(8_388_608, 4096)),
        ):
            result = hardware.snapshot(self.data_dir)

        self.assertEqual(result["os"], "Darwin")
        self.assertEqual(result["arch"], "arm64")
        self.assertEqual(result["ram_gb"], 32.0)
        self.assertIsInstance(result["cpu_threads"], int)
        self.assertEqual(
            result["gpu"], {"vendor": "apple", "name": None, "vram_gb": None}
        )
        self.assertIsInstance(result["disk_free_gb"], float)
        self.assertTrue(result["probe_ok"])

    def test_nvidia_gpu_is_parsed_from_first_csv_line(self):
        completed = Mock(
            returncode=0,
            stdout="NVIDIA GeForce RTX 4090, 24576\nNVIDIA Other, 8192\n",
        )
        with (
            patch.object(sys, "platform", "linux"),
            patch("platform.machine", return_value="x86_64"),
            patch("subprocess.run", return_value=completed) as run,
        ):
            result = hardware.snapshot(self.data_dir)

        run.assert_called_once()
        self.assertEqual(
            result["gpu"],
            {"vendor": "nvidia", "name": "NVIDIA GeForce RTX 4090", "vram_gb": 24.0},
        )
        self.assertTrue(result["probe_ok"])

    def test_missing_nvidia_smi_returns_null_gpu(self):
        with (
            patch.object(sys, "platform", "linux"),
            patch("subprocess.run", side_effect=FileNotFoundError("nvidia-smi")),
        ):
            result = hardware.snapshot(self.data_dir)

        self.assertIsNone(result["gpu"])
        self.assertTrue(result["probe_ok"])

    def test_nvidia_smi_timeout_returns_null_gpu(self):
        with (
            patch.object(sys, "platform", "linux"),
            patch(
                "subprocess.run",
                side_effect=subprocess.TimeoutExpired(cmd="nvidia-smi", timeout=3),
            ),
        ):
            result = hardware.snapshot(self.data_dir)

        self.assertIsNone(result["gpu"])

    def test_nvidia_smi_nonzero_exit_returns_null_gpu(self):
        with (
            patch.object(sys, "platform", "linux"),
            patch("subprocess.run", return_value=Mock(returncode=9, stdout="")),
        ):
            result = hardware.snapshot(self.data_dir)

        self.assertIsNone(result["gpu"])

    def test_nvidia_smi_garbled_output_returns_null_gpu(self):
        for stdout in ("garbage\n", "NVIDIA GeForce, not-a-number\n", ""):
            hardware._static_snapshot.cache_clear()
            with (
                self.subTest(stdout=stdout),
                patch.object(sys, "platform", "linux"),
                patch("subprocess.run", return_value=Mock(returncode=0, stdout=stdout)),
            ):
                self.assertIsNone(hardware.snapshot(self.data_dir)["gpu"])

    def test_sysconf_failure_nulls_ram_and_marks_probe_failed(self):
        with (
            patch.object(sys, "platform", "darwin"),
            patch("platform.machine", return_value="arm64"),
            patch("os.sysconf", side_effect=OSError("sysconf failed")),
        ):
            result = hardware.snapshot(self.data_dir)

        self.assertIsNone(result["ram_gb"])
        self.assertFalse(result["probe_ok"])
        self.assertEqual(result["gpu"]["vendor"], "apple")

    def test_disk_usage_failure_returns_null_disk(self):
        with patch("shutil.disk_usage", side_effect=OSError("disk failed")):
            result = hardware.snapshot(self.data_dir)

        self.assertIsNone(result["disk_free_gb"])

    def test_missing_data_dir_falls_back_to_existing_parent(self):
        missing = self.data_dir / "not-created" / "deeper"
        seen = []

        real_disk_usage = shutil.disk_usage

        def spy(path):
            seen.append(Path(path))
            return real_disk_usage(path)

        with patch("shutil.disk_usage", side_effect=spy):
            result = hardware.snapshot(missing)

        self.assertEqual(seen, [self.data_dir])
        self.assertIsInstance(result["disk_free_gb"], float)

    def test_snapshot_never_raises_when_every_probe_fails(self):
        with (
            patch.object(sys, "platform", "linux"),
            patch("platform.system", side_effect=RuntimeError("boom")),
            patch("platform.machine", side_effect=RuntimeError("boom")),
            patch("os.sysconf", side_effect=RuntimeError("boom")),
            patch("os.cpu_count", side_effect=RuntimeError("boom")),
            patch("subprocess.run", side_effect=RuntimeError("boom")),
            patch("shutil.disk_usage", side_effect=RuntimeError("boom")),
        ):
            result = hardware.snapshot(self.data_dir)

        self.assertEqual(
            set(result),
            {"os", "arch", "ram_gb", "cpu_threads", "gpu", "disk_free_gb", "probe_ok"},
        )
        self.assertFalse(result["probe_ok"])

    def test_static_fields_are_computed_once_per_process(self):
        sysconf = Mock(side_effect=_sysconf(4_194_304, 4096))
        machine = Mock(return_value="arm64")
        disk = Mock(side_effect=lambda path: Mock(free=10 * 1024**3))
        with (
            patch.object(sys, "platform", "darwin"),
            patch("platform.machine", machine),
            patch("os.sysconf", sysconf),
            patch("shutil.disk_usage", disk),
        ):
            hardware.snapshot(self.data_dir)
            hardware.snapshot(self.data_dir)

        self.assertEqual(sysconf.call_count, 2)
        self.assertEqual(machine.call_count, 2)
        self.assertEqual(disk.call_count, 2)

    def test_win32_nvidia_probe_suppresses_console_window(self):
        completed = Mock(returncode=0, stdout="NVIDIA T1000, 4096\n")
        with (
            patch.object(sys, "platform", "win32"),
            patch("platform.machine", return_value="AMD64"),
            patch("subprocess.run", return_value=completed) as run,
        ):
            result = hardware.snapshot(self.data_dir)

        self.assertEqual(run.call_args.kwargs.get("creationflags"), 0x08000000)
        self.assertEqual(
            result["gpu"],
            {"vendor": "nvidia", "name": "NVIDIA T1000", "vram_gb": 4.0},
        )


if __name__ == "__main__":
    unittest.main()
