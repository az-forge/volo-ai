import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
import wave
from pathlib import Path
from unittest.mock import patch

from scripts import smoke_sidecar

# Passes both --help and --list-loaders checks of the bundled CLI.
CLI_OK_STDOUT = (
    "ok\ncrisperwhisper: asr (offline|streaming)\nomnivoice: tts (offline|streaming)\n"
)


class _FakeStdin:
    def __init__(self) -> None:
        self.writes: list[str] = []
        self.closed = False

    def write(self, data: str) -> int:
        self.writes.append(data)
        return len(data)

    def flush(self) -> None:
        pass

    def close(self) -> None:
        self.closed = True


class _FakeProcess:
    def __init__(self, stdout_lines: list[str]) -> None:
        self.stdin = _FakeStdin()
        self.stdout = iter(stdout_lines)
        self.killed = False

    def wait(self, timeout: float | None = None) -> int:
        return 0

    def kill(self) -> None:
        self.killed = True


def _staging(
    sidecar_dir: Path, exe_name: str, ffmpeg_name: str, audiocpp_names: list[str]
) -> Path:
    """Populate sidecar_dir with a fake onedir layout."""
    (sidecar_dir / "_internal").mkdir()
    (sidecar_dir / "_internal" / ffmpeg_name).write_bytes(b"")
    (sidecar_dir / exe_name).write_bytes(b"")
    for name in audiocpp_names:
        (sidecar_dir / name).write_bytes(b"")
    return sidecar_dir


def _write_wav(path: Path, nframes: int = 2400, rate: int = 24000) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(rate)
        wav.writeframes(b"\x01\x00" * nframes)


def _vieneu_status() -> dict:
    return {
        "id": "1",
        "ok": True,
        "result": {
            "model_ready": True,
            "providers": {
                "vieneu": {
                    "model_ready": True,
                    "runtime_available": True,
                    "preprocessing_available": True,
                    "preset_voices": [
                        {"id": "lam", "name": "Lam", "label": "Lam"},
                        {"id": "anh", "name": "Anh", "label": "Anh"},
                    ],
                    "default_voice": "lam",
                    "backend": "mps",
                },
                "omnivoice": {"model_ready": False},
            },
        },
    }


def _run_main(sidecar_dir: Path, proc: _FakeProcess, extra_env: dict | None = None):
    """Run smoke_sidecar.main() with fakes; returns (exit, stdout, stderr, popen)."""
    ok_check = subprocess.CompletedProcess(
        args=[], returncode=0, stdout=CLI_OK_STDOUT, stderr=""
    )
    patched_env = dict(os.environ)
    patched_env.update(extra_env or {})
    with (
        patch.object(
            sys, "argv", ["smoke_sidecar.py", str(sidecar_dir), "--synthesize"]
        ),
        patch.object(
            smoke_sidecar.subprocess, "Popen", side_effect=lambda *a, **k: proc
        ) as popen,
        patch.object(smoke_sidecar.subprocess, "run", return_value=ok_check),
        patch.dict(smoke_sidecar.os.environ, patched_env, clear=True),
        contextlib.redirect_stdout(io.StringIO()) as out,
        contextlib.redirect_stderr(io.StringIO()) as errors,
    ):
        result = smoke_sidecar.main()
    return result, out.getvalue(), errors.getvalue(), popen


class _SmokeCase(unittest.TestCase):
    def _tempdir(self) -> Path:
        td = tempfile.TemporaryDirectory()
        self.addCleanup(td.cleanup)
        return Path(td.name)

    def _staged(self, audiocpp_names: list[str]) -> Path:
        exe_name = "tts-sidecar.exe" if os.name == "nt" else "tts-sidecar"
        ffmpeg_name = "ffmpeg.exe" if os.name == "nt" else "ffmpeg"
        return _staging(self._tempdir(), exe_name, ffmpeg_name, audiocpp_names)


class SmokeSidecarTests(_SmokeCase):
    def test_find_audiocpp_cli_requires_exactly_one_bundled_cli(self):
        with tempfile.TemporaryDirectory() as staging:
            sidecar_dir = Path(staging)
            self.assertIsNone(smoke_sidecar._find_audiocpp_cli(sidecar_dir))
            macos_cli = sidecar_dir / "audiocpp-cli-aarch64-apple-darwin"
            macos_cli.write_bytes(b"")
            self.assertEqual(smoke_sidecar._find_audiocpp_cli(sidecar_dir), macos_cli)
            (sidecar_dir / "audiocpp-cli-x86_64-unknown-linux-gnu").write_bytes(b"")
            self.assertIsNone(smoke_sidecar._find_audiocpp_cli(sidecar_dir))

    def test_find_audiocpp_cli_accepts_posix_and_windows_names(self):
        with tempfile.TemporaryDirectory() as staging:
            sidecar_dir = Path(staging)
            linux_cli = sidecar_dir / "audiocpp-cli-x86_64-unknown-linux-gnu"
            linux_cli.write_bytes(b"")
            self.assertEqual(smoke_sidecar._find_audiocpp_cli(sidecar_dir), linux_cli)
            linux_cli.unlink()
            windows_cli = sidecar_dir / "audiocpp-cli-x86_64-pc-windows-msvc.exe"
            windows_cli.write_bytes(b"")
            self.assertEqual(smoke_sidecar._find_audiocpp_cli(sidecar_dir), windows_cli)

    def test_find_audiocpp_cli_ignores_backups_and_unrelated_files(self):
        with tempfile.TemporaryDirectory() as staging:
            sidecar_dir = Path(staging)
            for junk in (
                "audiocpp-cli.txt",
                "audiocpp-cli.bak",
                "audiocpp-cli-aarch64-apple-darwin.log",
                "audiocpp_cli",
            ):
                (sidecar_dir / junk).write_bytes(b"junk")
            self.assertIsNone(smoke_sidecar._find_audiocpp_cli(sidecar_dir))
            macos_cli = sidecar_dir / "audiocpp-cli-aarch64-apple-darwin"
            macos_cli.write_bytes(b"")
            self.assertEqual(smoke_sidecar._find_audiocpp_cli(sidecar_dir), macos_cli)

    def test_validate_wav_accepts_complete_pcm(self):
        with tempfile.TemporaryDirectory() as staging:
            path = Path(staging) / "ok.wav"
            _write_wav(path)
            self.assertIsNone(smoke_sidecar._validate_wav(path))

    def test_validate_wav_rejects_missing_invalid_and_truncated(self):
        with tempfile.TemporaryDirectory() as staging:
            missing = Path(staging) / "missing.wav"
            self.assertIsNotNone(smoke_sidecar._validate_wav(missing))

            invalid = Path(staging) / "invalid.wav"
            invalid.write_bytes(b"not a wave file")
            self.assertIsNotNone(smoke_sidecar._validate_wav(invalid))

            truncated = Path(staging) / "truncated.wav"
            _write_wav(truncated)
            data = truncated.read_bytes()
            truncated.write_bytes(data[: len(data) // 2])
            self.assertIsNotNone(smoke_sidecar._validate_wav(truncated))

    def test_main_fails_when_bundled_audiocpp_is_missing(self):
        sidecar_dir = self._staged([])
        ok_check = subprocess.CompletedProcess(
            args=[], returncode=0, stdout=CLI_OK_STDOUT, stderr=""
        )
        with (
            patch.object(sys, "argv", ["smoke_sidecar.py", str(sidecar_dir)]),
            patch.object(smoke_sidecar.subprocess, "run", return_value=ok_check),
            patch.object(smoke_sidecar.subprocess, "Popen") as popen,
            contextlib.redirect_stderr(io.StringIO()) as errors,
        ):
            result = smoke_sidecar.main()

        self.assertEqual(result, 1)
        popen.assert_not_called()
        self.assertIn("audiocpp-cli", errors.getvalue())

    def test_main_fails_when_only_unrelated_audiocpp_files_exist(self):
        sidecar_dir = self._staged(["audiocpp-cli.txt", "audiocpp-cli.bak"])
        ok_check = subprocess.CompletedProcess(
            args=[], returncode=0, stdout=CLI_OK_STDOUT, stderr=""
        )
        with (
            patch.object(sys, "argv", ["smoke_sidecar.py", str(sidecar_dir)]),
            patch.object(smoke_sidecar.subprocess, "run", return_value=ok_check),
            patch.object(smoke_sidecar.subprocess, "Popen") as popen,
            contextlib.redirect_stderr(io.StringIO()) as errors,
        ):
            result = smoke_sidecar.main()

        self.assertEqual(result, 1)
        popen.assert_not_called()
        self.assertIn("audiocpp-cli", errors.getvalue())

    def test_main_runs_bundled_audiocpp_help(self):
        audiocpp_name = "audiocpp-cli-x86_64-pc-windows-msvc.exe"
        exe_name = "tts-sidecar.exe" if os.name == "nt" else "tts-sidecar"
        sidecar_dir = self._staged([audiocpp_name])
        audiocpp = sidecar_dir / audiocpp_name

        proc = _FakeProcess(
            [
                '{"ok": false, "error": {"code": "invalid_json"}}\n',
                '{"id": "1", "ok": true}\n',
            ]
        )
        ok_check = subprocess.CompletedProcess(
            args=[], returncode=0, stdout=CLI_OK_STDOUT, stderr=""
        )
        with (
            patch.object(sys, "argv", ["smoke_sidecar.py", str(sidecar_dir)]),
            patch.object(
                smoke_sidecar.subprocess, "Popen", side_effect=lambda *a, **k: proc
            ),
            patch.object(
                smoke_sidecar.subprocess, "run", return_value=ok_check
            ) as run,
            contextlib.redirect_stdout(io.StringIO()),
        ):
            result = smoke_sidecar.main()

        self.assertEqual(result, 0)
        commands = [call.args[0] for call in run.call_args_list]
        self.assertIn([str(audiocpp), "--help"], commands)
        self.assertEqual(commands[-1], [str(sidecar_dir / exe_name), "--import-check"])

    def test_main_fails_without_the_whisper_loader(self):
        sidecar_dir = self._staged(["audiocpp-cli-x86_64-unknown-linux-gnu"])
        no_whisper = subprocess.CompletedProcess(
            args=[], returncode=0, stdout="registered_loaders=1\nvieneu_v3_turbo: tts\n", stderr=""
        )
        with (
            patch.object(sys, "argv", ["smoke_sidecar.py", str(sidecar_dir)]),
            patch.object(smoke_sidecar.subprocess, "run", return_value=no_whisper),
            patch.object(smoke_sidecar.subprocess, "Popen") as popen,
            contextlib.redirect_stdout(io.StringIO()),
            contextlib.redirect_stderr(io.StringIO()) as errors,
        ):
            result = smoke_sidecar.main()

        self.assertEqual(result, 1)
        popen.assert_not_called()
        self.assertIn("crisperwhisper", errors.getvalue())

    def test_main_fails_when_cli_has_no_omnivoice_loader(self):
        sidecar_dir = self._staged(["audiocpp-cli-x86_64-unknown-linux-gnu"])
        no_omnivoice = subprocess.CompletedProcess(
            args=[],
            returncode=0,
            stdout="registered_loaders=1\ncrisperwhisper: asr (offline|streaming)\n",
            stderr="",
        )
        with (
            patch.object(sys, "argv", ["smoke_sidecar.py", str(sidecar_dir)]),
            patch.object(smoke_sidecar.subprocess, "run", return_value=no_omnivoice),
            patch.object(smoke_sidecar.subprocess, "Popen") as popen,
            contextlib.redirect_stdout(io.StringIO()),
            contextlib.redirect_stderr(io.StringIO()) as errors,
        ):
            result = smoke_sidecar.main()

        self.assertEqual(result, 1)
        popen.assert_not_called()
        self.assertIn("omnivoice", errors.getvalue())

    def test_main_fails_when_import_check_fails(self):
        audiocpp_name = "audiocpp-cli-x86_64-unknown-linux-gnu"
        sidecar_dir = self._staged([audiocpp_name])
        proc = _FakeProcess(['{"ok": false, "error": {"code": "invalid_json"}}\n'])
        ok_check = subprocess.CompletedProcess(args=[], returncode=0, stdout=CLI_OK_STDOUT, stderr="")
        failed_import = subprocess.CompletedProcess(
            args=[],
            returncode=1,
            stdout="",
            stderr="Import check failed: FileNotFoundError: Cannot load dependency data",
        )

        def fake_run(command, *args, **kwargs):
            return failed_import if command[-1] == "--import-check" else ok_check

        with (
            patch.object(sys, "argv", ["smoke_sidecar.py", str(sidecar_dir)]),
            patch.object(
                smoke_sidecar.subprocess, "Popen", side_effect=lambda *a, **k: proc
            ) as popen,
            patch.object(smoke_sidecar.subprocess, "run", side_effect=fake_run),
            contextlib.redirect_stdout(io.StringIO()),
            contextlib.redirect_stderr(io.StringIO()) as errors,
        ):
            result = smoke_sidecar.main()

        self.assertEqual(result, 1)
        self.assertIn("Cannot load dependency data", errors.getvalue())
        popen.assert_not_called()

    def test_main_decodes_sidecar_pipes_as_utf8(self):
        sidecar_dir = self._staged(["audiocpp-cli-aarch64-apple-darwin"])

        proc = _FakeProcess(
            [
                '{"ok": false, "error": {"code": "invalid_json"}}\n',
                '{"id": "1", "ok": true}\n',
            ]
        )
        ffmpeg_check = subprocess.CompletedProcess(
            args=[], returncode=0, stdout="ffmpeg version 7.1\n" + CLI_OK_STDOUT, stderr=""
        )
        with (
            patch.object(sys, "argv", ["smoke_sidecar.py", str(sidecar_dir)]),
            patch.object(
                smoke_sidecar.subprocess, "Popen", side_effect=lambda *a, **k: proc
            ) as popen,
            patch.object(
                smoke_sidecar.subprocess, "run", return_value=ffmpeg_check
            ),
            contextlib.redirect_stdout(io.StringIO()),
        ):
            result = smoke_sidecar.main()

        self.assertEqual(result, 0)
        self.assertEqual(popen.call_args.kwargs["encoding"], "utf-8")
        self.assertTrue(popen.call_args.kwargs["text"])
        self.assertFalse(proc.killed)

    def test_main_rejects_unknown_second_flag(self):
        with patch.object(
            sys, "argv", ["smoke_sidecar.py", "stage", "--bogus"]
        ), contextlib.redirect_stderr(io.StringIO()) as errors:
            result = smoke_sidecar.main()
        self.assertEqual(result, 1)
        self.assertIn("usage", errors.getvalue())


class SmokeSidecarSynthesizeTests(_SmokeCase):
    def _synthesize_replies(self, audio_path: Path | None = None) -> list[str]:
        replies = [
            '{"ok": false, "error": {"code": "invalid_json"}}\n',
            '{"id": "2", "event": "progress", "phase": "download", "progress": 0.5}\n',
            '{"id": "2", "event": "model_progress", "detail": "vocoder"}\n',
            '{"id": "2", "ok": true, "result": {"model_ready": true}}\n',
            json.dumps(_vieneu_status()) + "\n",
        ]
        if audio_path is not None:
            replies.append(
                json.dumps(
                    {
                        "id": "3",
                        "ok": True,
                        "result": {"audio_path": str(audio_path), "format": "wav"},
                    }
                )
                + "\n"
            )
        return replies

    def _run_synth(self, replies: list[str], data_dir: Path, extra_env=None):
        """Run main() --synthesize; return (exit, stdout, stderr, popen, proc)."""
        sidecar_dir = self._staged(["audiocpp-cli-aarch64-apple-darwin"])
        proc = _FakeProcess(replies)
        with patch.object(
            smoke_sidecar.tempfile,
            "TemporaryDirectory",
            return_value=contextlib.nullcontext(str(data_dir)),
        ):
            result, out, errors, popen = _run_main(sidecar_dir, proc, extra_env)
        return result, out, errors, popen, proc

    def test_synthesize_happy_path_validates_wav_and_request(self):
        data_dir = self._tempdir()
        audio_path = data_dir / "outputs" / "clip.wav"
        _write_wav(audio_path)
        result, out, errors, popen, proc = self._run_synth(
            self._synthesize_replies(audio_path),
            data_dir,
            {"TTS_MCP_AUDIOCPP_PATH": "/inherited/cli"},
        )

        self.assertEqual(result, 0, errors)
        env = popen.call_args.kwargs["env"]
        self.assertNotIn("TTS_MCP_AUDIOCPP_PATH", env)
        synth_write = [
            write for write in proc.stdin.writes if '"synthesize"' in write
        ]
        self.assertEqual(len(synth_write), 1)
        request = json.loads(synth_write[0])
        self.assertEqual(
            request,
            {
                "id": "3",
                "type": "synthesize",
                "provider": "vieneu",
                "voice": "preset",
                "preset_id": "lam",
                "text": "Xin ch\u00e0o",
                "language": "vi",
                "format": "wav",
            },
        )
        self.assertIn("Xin ch\u00e0o", synth_write[0])

    def test_synthesize_fails_when_only_status_replies(self):
        replies = [
            '{"ok": false, "error": {"code": "invalid_json"}}\n',
            '{"id": "2", "ok": true, "result": {"model_ready": true}}\n',
            json.dumps(_vieneu_status()) + "\n",
        ]
        result, out, errors, popen, proc = self._run_synth(replies, self._tempdir())
        self.assertEqual(result, 1)
        self.assertTrue(proc.killed)
        self.assertIn('"synthesize"', "".join(proc.stdin.writes))

    def test_synthesize_fails_on_wrong_reply_id(self):
        data_dir = self._tempdir()
        replies = self._synthesize_replies(data_dir / "clip.wav")
        replies[-1] = (
            '{"id": "99", "ok": true, "result": {"audio_path": "x", "format": "wav"}}\n'
        )
        result, out, errors, popen, proc = self._run_synth(replies, data_dir)
        self.assertEqual(result, 1)
        self.assertTrue(proc.killed)
        self.assertIn("synthesize reply", errors)

    def test_synthesize_fails_on_non_object_synth_result(self):
        data_dir = self._tempdir()
        replies = self._synthesize_replies()
        replies.append('{"id": "3", "ok": true, "result": "no wav"}\n')
        result, out, errors, popen, proc = self._run_synth(replies, data_dir)
        self.assertEqual(result, 1)
        self.assertTrue(proc.killed)
        self.assertIn("wav result", errors)

    def test_synthesize_fails_on_invalid_status_shape(self):
        status = {"id": "1", "ok": True, "result": "unexpected"}
        replies = [
            '{"ok": false, "error": {"code": "invalid_json"}}\n',
            '{"id": "2", "ok": true, "result": {"model_ready": true}}\n',
            json.dumps(status) + "\n",
        ]
        result, out, errors, popen, proc = self._run_synth(replies, self._tempdir())
        self.assertEqual(result, 1)
        self.assertTrue(proc.killed)
        self.assertIn("VieNeu provider", errors)
        self.assertNotIn('"synthesize"', "".join(proc.stdin.writes))

    def test_synthesize_fails_on_audio_outside_data_dir(self):
        outside = self._tempdir() / "escape.wav"
        _write_wav(outside)
        data_dir = self._tempdir()
        result, out, errors, popen, proc = self._run_synth(
            self._synthesize_replies(outside), data_dir
        )
        self.assertEqual(result, 1)
        self.assertTrue(proc.killed)
        self.assertIn("escaped the temp data dir", errors)

    def test_synthesize_fails_on_empty_presets(self):
        status = _vieneu_status()
        status["result"]["providers"]["vieneu"]["preset_voices"] = []
        replies = [
            '{"ok": false, "error": {"code": "invalid_json"}}\n',
            '{"id": "2", "ok": true, "result": {"model_ready": true}}\n',
            json.dumps(status) + "\n",
        ]
        result, out, errors, popen, proc = self._run_synth(replies, self._tempdir())
        self.assertEqual(result, 1)
        self.assertIn("preset_voices is empty", errors)
        self.assertNotIn('"synthesize"', "".join(proc.stdin.writes))

    def test_synthesize_fails_on_malformed_presets(self):
        status = _vieneu_status()
        vieneu = status["result"]["providers"]["vieneu"]
        vieneu["preset_voices"] = [{"name": "no-id"}, 7, "junk"]
        vieneu["default_voice"] = ""
        replies = [
            '{"ok": false, "error": {"code": "invalid_json"}}\n',
            '{"id": "2", "ok": true, "result": {"model_ready": true}}\n',
            json.dumps(status) + "\n",
        ]
        result, out, errors, popen, proc = self._run_synth(replies, self._tempdir())
        self.assertEqual(result, 1)
        self.assertIn("no usable preset id", errors)
        self.assertNotIn('"synthesize"', "".join(proc.stdin.writes))

    def test_synthesize_fails_on_missing_wav(self):
        data_dir = self._tempdir()
        audio_path = data_dir / "outputs" / "never-written.wav"
        result, out, errors, popen, proc = self._run_synth(
            self._synthesize_replies(audio_path), data_dir
        )
        self.assertEqual(result, 1)
        self.assertTrue(proc.killed)

    def test_synthesize_fails_on_truncated_wav(self):
        data_dir = self._tempdir()
        audio_path = data_dir / "outputs" / "clip.wav"
        _write_wav(audio_path)
        data = audio_path.read_bytes()
        audio_path.write_bytes(data[: len(data) // 2])
        result, out, errors, popen, proc = self._run_synth(
            self._synthesize_replies(audio_path), data_dir
        )
        self.assertEqual(result, 1)

    def test_synthesize_fails_when_vieneu_not_ready(self):
        status = _vieneu_status()
        status["result"]["providers"]["vieneu"]["model_ready"] = False
        replies = [
            '{"ok": false, "error": {"code": "invalid_json"}}\n',
            '{"id": "2", "ok": true, "result": {"model_ready": true}}\n',
            json.dumps(status) + "\n",
        ]
        result, out, errors, popen, proc = self._run_synth(replies, self._tempdir())
        self.assertEqual(result, 1)
        self.assertNotIn('"synthesize"', "".join(proc.stdin.writes))


if __name__ == "__main__":
    unittest.main()
