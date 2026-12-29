"""Smoke-test a staged PyInstaller onedir sidecar over its JSONL protocol."""

from __future__ import annotations

import json
import os
import queue
import subprocess
import sys
import tempfile
import threading
import time
import wave
from pathlib import Path

TOTAL_TIMEOUT = 120.0
SYNTHESIZE_TIMEOUT = 600.0
EXIT_TIMEOUT = 20.0
TRACEBACK_AFTER = 45
_EOF = object()


def _read_reply(
    lines: queue.Queue[str | object], deadline: float, request_id: str | None = None
) -> dict | None:
    """Return the first JSON reply (matching request_id when given) or None."""
    while time.perf_counter() < deadline:
        try:
            line = lines.get(timeout=max(0.0, deadline - time.perf_counter()))
        except queue.Empty:
            return None
        if line is _EOF:
            return None
        try:
            reply = json.loads(line)
        except (json.JSONDecodeError, TypeError):
            continue
        if (
            isinstance(reply, dict)
            and "event" not in reply
            and (request_id is None or str(reply.get("id")) == request_id)
        ):
            return reply
    return None


STDERR_TAIL_LINES = 200


def _print_stderr_tail(stderr_log: Path | None) -> None:
    """Print the end of the sidecar's stderr so a CI failure shows its cause."""
    if stderr_log is None:
        return
    try:
        text = stderr_log.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return
    lines = text.splitlines()[-STDERR_TAIL_LINES:]
    if not lines:
        print("smoke_sidecar: the sidecar wrote nothing to stderr", file=sys.stderr)
        return
    print("smoke_sidecar: sidecar stderr (last lines):", file=sys.stderr)
    for line in lines:
        print(f"  {line}", file=sys.stderr)


def _fail(proc: subprocess.Popen, message: str, stderr_log: Path | None = None) -> int:
    print(f"smoke_sidecar: {message}", file=sys.stderr)
    proc.kill()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        pass
    _print_stderr_tail(stderr_log)
    return 1


def _check_bundled_ffmpeg(sidecar_dir: Path) -> int:
    ffmpeg_name = "ffmpeg.exe" if os.name == "nt" else "ffmpeg"
    ffmpeg = sidecar_dir / "_internal" / ffmpeg_name
    if not ffmpeg.is_file():
        print(f"smoke_sidecar: bundled FFmpeg not found: {ffmpeg}", file=sys.stderr)
        return 1
    try:
        check = subprocess.run(
            [str(ffmpeg), "-version"], capture_output=True, text=True, timeout=60
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        print(f"smoke_sidecar: bundled FFmpeg failed to launch: {exc}", file=sys.stderr)
        return 1
    if check.returncode != 0:
        detail = check.stderr.strip() or check.stdout.strip()
        print(f"smoke_sidecar: bundled FFmpeg failed to launch: {detail}", file=sys.stderr)
        return 1
    version = check.stdout.splitlines() or ["<no output>"]
    print(f"bundled FFmpeg: {version[0]}")
    return 0


_AUDIOCPP_CLI_NAMES = frozenset(
    {
        "audiocpp-cli-aarch64-apple-darwin",
        "audiocpp-cli-x86_64-apple-darwin",
        "audiocpp-cli-x86_64-pc-windows-msvc.exe",
        "audiocpp-cli-x86_64-unknown-linux-gnu",
    }
)


def _find_audiocpp_cli(sidecar_dir: Path) -> Path | None:
    """Return the bundled audio.cpp CLI beside the sidecar, or None."""
    candidates = sorted(
        path
        for path in sidecar_dir.glob("audiocpp-cli-*")
        if path.is_file() and path.name in _AUDIOCPP_CLI_NAMES
    )
    return candidates[0] if len(candidates) == 1 else None


def _check_bundled_audiocpp(sidecar_dir: Path) -> int:
    audiocpp = _find_audiocpp_cli(sidecar_dir)
    if audiocpp is None:
        print(
            "smoke_sidecar: expected exactly one audiocpp-cli-<target> "
            f"beside the sidecar in {sidecar_dir}",
            file=sys.stderr,
        )
        return 1
    try:
        check = subprocess.run(
            [str(audiocpp), "--help"], capture_output=True, text=True, timeout=60
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        print(
            f"smoke_sidecar: bundled audio.cpp CLI failed to launch: {exc}",
            file=sys.stderr,
        )
        return 1
    if check.returncode != 0:
        detail = check.stderr.strip() or check.stdout.strip()
        print(
            f"smoke_sidecar: bundled audio.cpp CLI failed to launch: {detail}",
            file=sys.stderr,
        )
        return 1
    print(f"bundled audio.cpp CLI: {audiocpp.name}")
    try:
        loaders = subprocess.run(
            [str(audiocpp), "--list-loaders"], capture_output=True, text=True, timeout=60
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        print(f"smoke_sidecar: bundled audio.cpp CLI cannot list loaders: {exc}", file=sys.stderr)
        return 1
    # OmniVoice and Whisper run only through these loaders; a build without
    # one cannot speak or transcribe at all.
    for family, label in (("crisperwhisper", "Whisper"), ("omnivoice", "OmniVoice")):
        if not any(
            line.strip().startswith(f"{family}:") for line in loaders.stdout.splitlines()
        ):
            print(
                f"smoke_sidecar: bundled audio.cpp CLI has no {family} ({label}) loader",
                file=sys.stderr,
            )
            return 1
        print(f"bundled audio.cpp {label} loader: {family}")
    server = audiocpp.with_name(audiocpp.name.replace("audiocpp-cli-", "audiocpp-server-", 1))
    if server.is_file():
        try:
            check = subprocess.run(
                [str(server), "--help"], capture_output=True, text=True, timeout=60
            )
        except (OSError, subprocess.TimeoutExpired) as exc:
            print(f"smoke_sidecar: bundled audio.cpp server failed to launch: {exc}", file=sys.stderr)
            return 1
        if check.returncode != 0:
            detail = check.stderr.strip() or check.stdout.strip()
            print(
                f"smoke_sidecar: bundled audio.cpp server failed to launch: {detail}",
                file=sys.stderr,
            )
            return 1
        print(f"bundled audio.cpp server: {server.name}")
    return 0


IMPORT_CHECK_TIMEOUT = 300.0


def _check_imports(executable: Path, data_dir: str) -> int:
    """Import the OmniVoice and Whisper code in the frozen sidecar, without any model.

    The protocol checks below only drive VieNeu, so a bundle that cannot import
    that code (0.3.0 missed a package data file) would otherwise ship.
    """
    env = dict(os.environ, TTS_MCP_DATA_DIR=data_dir)
    started = time.perf_counter()
    try:
        check = subprocess.run(
            [str(executable), "--import-check"],
            check=False,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=IMPORT_CHECK_TIMEOUT,
            env=env,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        print(f"smoke_sidecar: import check did not finish: {exc}", file=sys.stderr)
        return 1
    if check.returncode != 0:
        detail = check.stderr.strip()[-4000:] or check.stdout.strip()[-4000:]
        print(
            f"smoke_sidecar: OmniVoice/Whisper import check failed: {detail}",
            file=sys.stderr,
        )
        return 1
    print(f"import check passed in {time.perf_counter() - started:.3f}s")
    return 0


def _validate_wav(path: Path) -> str | None:
    """Return None when path is a complete readable PCM WAV, else a reason."""
    try:
        with wave.open(str(path), "rb") as wav:
            nframes = wav.getnframes()
            nchannels = wav.getnchannels()
            sampwidth = wav.getsampwidth()
            rate = wav.getframerate()
            frames = wav.readframes(nframes)
    except (OSError, EOFError, wave.Error) as exc:
        return f"WAV is unreadable: {exc}"
    duration = nframes / rate if rate else 0.0
    if rate <= 0 or nframes <= 0 or duration <= 0:
        return f"WAV carries no audio: rate={rate} frames={nframes}"
    expected = nframes * nchannels * sampwidth
    if len(frames) != expected:
        return f"WAV payload truncated: read {len(frames)} of {expected} bytes"
    return None


def main() -> int:
    if len(sys.argv) not in (2, 3) or (len(sys.argv) == 3 and sys.argv[2] != "--synthesize"):
        print(
            "usage: smoke_sidecar.py <staged sidecar folder> [--synthesize]",
            file=sys.stderr,
        )
        return 1
    sidecar_dir = Path(sys.argv[1])
    synthesize = len(sys.argv) == 3
    name = "tts-sidecar.exe" if os.name == "nt" else "tts-sidecar"
    executable = sidecar_dir / name
    if not executable.is_file():
        print(f"smoke_sidecar: executable not found: {executable}", file=sys.stderr)
        return 1
    if _check_bundled_ffmpeg(sidecar_dir) != 0:
        return 1
    if _check_bundled_audiocpp(sidecar_dir) != 0:
        return 1
    with tempfile.TemporaryDirectory(prefix="tts-sidecar-imports-") as import_data_dir:
        if _check_imports(executable, import_data_dir) != 0:
            return 1

    timeout = SYNTHESIZE_TIMEOUT if synthesize else TOTAL_TIMEOUT
    deadline = time.perf_counter() + timeout
    with tempfile.TemporaryDirectory(prefix="tts-sidecar-smoke-") as data_dir:
        env = dict(os.environ)
        env["TTS_MCP_DATA_DIR"] = data_dir
        env["TTS_MCP_APP_VERSION"] = "0.0.0"
        env.pop("TTS_MCP_AUDIOCPP_PATH", None)
        # Dump every thread's stack to stderr if a request stalls, so a timeout
        # below shows where the sidecar is stuck instead of only "got None".
        env["TTS_MCP_TRACEBACK_AFTER"] = str(TRACEBACK_AFTER)
        stderr_log = Path(data_dir) / "sidecar-stderr.log"
        stderr_file = stderr_log.open("wb")
        step = time.perf_counter()
        proc = subprocess.Popen(
            [str(executable)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=stderr_file,
            env=env,
            text=True,
            encoding="utf-8",
            bufsize=1,
        )

        def fail(message: str) -> int:
            stderr_file.flush()
            return _fail(proc, message, stderr_log)
        lines: queue.Queue[str | object] = queue.Queue()

        def read_stdout() -> None:
            for line in proc.stdout:
                lines.put(line)
            lines.put(_EOF)

        threading.Thread(target=read_stdout, daemon=True).start()
        try:
            proc.stdin.write("not json\n")
            proc.stdin.flush()
            reply = _read_reply(lines, deadline)
            error = reply.get("error") if isinstance(reply, dict) else None
            if (
                reply is None
                or reply.get("ok") is not False
                or not isinstance(error, dict)
                or error.get("code") != "invalid_json"
            ):
                return fail(f"expected an invalid_json error reply, got {reply!r}")
            print(f"invalid_json reply in {time.perf_counter() - step:.3f}s")

            if synthesize:
                step = time.perf_counter()
                proc.stdin.write(
                    '{"id":"2","type":"prepare_model","provider":"vieneu"}\n'
                )
                proc.stdin.flush()
                reply = _read_reply(lines, deadline, request_id="2")
                if reply is None or reply.get("ok") is not True:
                    return fail(f"expected an ok prepare_model reply, got {reply!r}"
                    )
                print(f"prepare_model reply in {time.perf_counter() - step:.3f}s")

            step = time.perf_counter()
            proc.stdin.write('{"id":"1","type":"status"}\n')
            proc.stdin.flush()
            reply = _read_reply(lines, deadline, request_id="1")
            if reply is None or reply.get("ok") is not True:
                return fail(f"expected an ok status reply, got {reply!r}")
            print(f"status reply in {time.perf_counter() - step:.3f}s")

            if synthesize:
                result = reply.get("result")
                providers = result.get("providers") if isinstance(result, dict) else None
                vieneu = (
                    providers.get("vieneu") if isinstance(providers, dict) else None
                )
                if not isinstance(vieneu, dict):
                    return fail(f"status reply has no VieNeu provider object: {result!r}",
                    )
                if not all(
                    vieneu.get(key) is True
                    for key in (
                        "model_ready",
                        "runtime_available",
                        "preprocessing_available",
                    )
                ):
                    return fail(f"VieNeu is not ready after prepare_model: {vieneu!r}"
                    )
                presets = vieneu.get("preset_voices")
                if not isinstance(presets, list) or not presets:
                    return fail("VieNeu preset_voices is empty")
                preset_ids = [
                    preset.get("id")
                    for preset in presets
                    if isinstance(preset, dict)
                ]
                preset_ids = [
                    pid for pid in preset_ids if isinstance(pid, str) and pid
                ]
                default_voice = vieneu.get("default_voice")
                preset_id = (
                    default_voice
                    if default_voice in preset_ids
                    else next(iter(preset_ids), None)
                )
                if not preset_id:
                    return fail("VieNeu preset_voices has no usable preset id")

                step = time.perf_counter()
                synth_request = {
                    "id": "3",
                    "type": "synthesize",
                    "provider": "vieneu",
                    "voice": "preset",
                    "preset_id": preset_id,
                    "text": "Xin ch\u00e0o",
                    "language": "vi",
                    "format": "wav",
                }
                proc.stdin.write(json.dumps(synth_request, ensure_ascii=False) + "\n")
                proc.stdin.flush()
                reply = _read_reply(lines, deadline, request_id="3")
                if reply is None or reply.get("ok") is not True:
                    return fail(f"expected an ok synthesize reply, got {reply!r}"
                    )
                result = reply.get("result")
                if not isinstance(result, dict) or result.get("format") != "wav":
                    return fail(f"synthesize did not return a wav result: {result!r}"
                    )
                audio_path = result.get("audio_path")
                if not isinstance(audio_path, str) or not audio_path:
                    return fail(f"synthesize result has no audio_path: {result!r}")
                data_root = Path(data_dir).resolve()
                try:
                    audio = Path(audio_path).resolve()
                except (OSError, RuntimeError, ValueError) as exc:
                    return fail(f"invalid audio_path {audio_path!r}: {exc}")
                if not audio.is_relative_to(data_root):
                    return fail(f"audio_path escaped the temp data dir: {audio_path!r}"
                    )
                problem = _validate_wav(audio)
                if problem is not None:
                    return fail(f"{problem} ({audio_path})")
                print(f"synthesize reply in {time.perf_counter() - step:.3f}s")
                if any(sidecar_dir.glob("audiocpp-server-*")):
                    # A bundled server must actually serve the render; the CLI
                    # fallback would hide a broken server build.
                    stderr_file.flush()
                    log = stderr_log.read_text(encoding="utf-8", errors="replace")
                    if "audio.cpp server unavailable" in log:
                        return fail("the bundled audio.cpp server did not serve the render")
                    step = time.perf_counter()
                    synth_request["id"] = "4"
                    proc.stdin.write(json.dumps(synth_request, ensure_ascii=False) + "\n")
                    proc.stdin.flush()
                    reply = _read_reply(lines, deadline, request_id="4")
                    if reply is None or reply.get("ok") is not True:
                        return fail(f"expected an ok warm synthesize reply, got {reply!r}")
                    print(f"warm synthesize reply in {time.perf_counter() - step:.3f}s")

            step = time.perf_counter()
            proc.stdin.close()
            try:
                proc.wait(
                    timeout=min(EXIT_TIMEOUT, max(0.0, deadline - time.perf_counter()))
                )
            except subprocess.TimeoutExpired:
                return fail("sidecar did not exit within 20s of stdin close")
            print(f"exit in {time.perf_counter() - step:.3f}s")
            return 0
        except (BrokenPipeError, OSError) as exc:
            return fail(f"sidecar pipe failed: {exc}")
        finally:
            stderr_file.close()


if __name__ == "__main__":
    raise SystemExit(main())
