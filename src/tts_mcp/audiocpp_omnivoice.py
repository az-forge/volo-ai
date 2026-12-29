"""OmniVoice through the bundled audio.cpp server, without PyTorch.

audio.cpp runs OmniVoice from a Q8_0 GGUF in about a quarter of the memory
PyTorch needed on CPU. Saved voices are reused as they are: the reference
audio tokens in prompt.pt go to audio.cpp through ``reference_tokens_file``,
and new voices are encoded by audio.cpp through
``export_reference_tokens_file``, both options of the app's audio.cpp build
(patches/audiocpp/0002-...). Pad and fade lengths come from 0003-....

A GPU backend that fails (Metal on some Macs, CUDA without a working driver)
falls back to audio.cpp on the CPU for the rest of the session.
"""

from __future__ import annotations

import io
import os
import subprocess
import sys
import tempfile
import threading
import time
import wave
from collections.abc import Callable
from pathlib import Path
from typing import Any

from tts_mcp.audiocpp_server import AudioCppServer, AudioCppServerError

REPO_ID = "audio-cpp/audio.cpp-gguf"
REVISION = "b0cc520b36ebcf0434a97184224a670677379895"
MODEL_FILE = "OmniVoice-GGUF/omnivoice-q8_0.gguf"
MODEL_BYTES = 1_350_296_096
FAMILY = "omnivoice"
ASSET_NAME = "OmniVoice (audio.cpp)"
SAMPLE_RATE = 24000
# App generation keys and the audio.cpp request option each maps to.
OPTION_NAMES = {
    "guidance_scale": "guidance_scale",
    "t_shift": "shift",
    "position_temperature": "position_temperature",
    "class_temperature": "class_temperature",
    "layer_penalty_factor": "layer_penalty_factor",
    "denoise": "denoise",
    "preprocess_prompt": "preprocess_prompt",
    "postprocess_output": "postprocess_output",
    "audio_chunk_duration": "audio_chunk_duration_sec",
    "audio_chunk_threshold": "audio_chunk_threshold_sec",
    "pad_duration": "pad_duration_sec",
    "fade_duration": "fade_duration_sec",
}


class AudioCppOmniVoiceError(RuntimeError):
    """audio.cpp could not render or encode the request."""


def request_options(
    *,
    language: str | None,
    speed: float,
    num_step: int,
    duration: float | None,
    generation_config: dict[str, Any] | None,
) -> dict[str, str]:
    """Map the engine's generation arguments to audio.cpp request options."""
    options: dict[str, str] = {
        "speed": repr(float(speed)),
        "num_inference_steps": str(int(num_step)),
    }
    if language:
        options["language"] = language
    if duration is not None:
        options["duration_sec"] = repr(float(duration))
    for key, value in (generation_config or {}).items():
        name = OPTION_NAMES.get(key)
        if name is None or value is None:
            continue
        options[name] = ("true" if value else "false") if isinstance(value, bool) else repr(value)
    return options


def decode_wav(data: bytes):
    """Return mono float32 samples at 24 kHz from audio.cpp's WAV reply."""
    import numpy as np

    try:
        with wave.open(io.BytesIO(data)) as reader:
            rate = reader.getframerate()
            channels = reader.getnchannels()
            width = reader.getsampwidth()
            frames = reader.readframes(reader.getnframes())
    except (wave.Error, EOFError) as exc:
        raise AudioCppOmniVoiceError(f"audio.cpp returned an unreadable WAV: {exc}") from exc
    if rate != SAMPLE_RATE or width not in (2, 4) or not frames:
        raise AudioCppOmniVoiceError(
            f"audio.cpp returned {rate} Hz, {width * 8}-bit audio; expected {SAMPLE_RATE} Hz"
        )
    if width == 2:
        samples = np.frombuffer(frames, dtype="<i2").astype(np.float32) / 32768.0
    else:
        samples = np.frombuffer(frames, dtype="<f4").astype(np.float32)
    if channels > 1:
        samples = samples.reshape(-1, channels).mean(axis=1)
    if not np.isfinite(samples).all():
        raise AudioCppOmniVoiceError("audio.cpp returned non-finite samples")
    return samples


class AudioCppOmniVoice:
    """Download the OmniVoice GGUF and render through a warm audio.cpp server."""

    def __init__(
        self,
        models_dir: Path,
        cli_path: Callable[[], Path | None],
        server_path: Callable[[Path], Path | None],
        backend_for: Callable[[Path], str],
        idle_seconds: Callable[[], float],
        log_path: Path | None = None,
    ):
        self.root = Path(models_dir) / "omnivoice-gguf"
        self._cli_path = cli_path
        self._server_path = server_path
        self._backend_for = backend_for
        self._idle_seconds = idle_seconds
        self._log_path = log_path
        self._lock = threading.Lock()
        self._download_lock = threading.Lock()
        self._download_thread: threading.Thread | None = None
        self._loader_cache: dict[tuple, bool] = {}
        self._backend_cache: dict[tuple, str] = {}
        # Binaries whose GPU backend failed; they run on the CPU from then on.
        self._cpu_only_key: tuple | None = None
        self._server: AudioCppServer | None = None
        self._server_key: tuple | None = None

    @property
    def model_path(self) -> Path:
        return self.root / MODEL_FILE

    @staticmethod
    def _file_key(path: Path) -> tuple:
        try:
            stat = path.stat()
        except OSError:
            return (str(path), None)
        return (str(path), stat.st_size, stat.st_mtime_ns)

    def _has_loader(self, cli: Path) -> bool:
        key = self._file_key(cli)
        if key not in self._loader_cache:
            try:
                result = subprocess.run(
                    [str(cli), "--list-loaders"],
                    capture_output=True,
                    text=True,
                    errors="replace",
                    timeout=10,
                    check=False,
                )
                found = result.returncode == 0 and any(
                    line.strip().startswith(f"{FAMILY}:")
                    for line in (result.stdout or "").splitlines()
                )
            except (OSError, subprocess.SubprocessError):
                found = False
            self._loader_cache[key] = found
        return self._loader_cache[key]

    def binaries(self) -> tuple[Path, Path] | None:
        """Return (cli, server) when they can run OmniVoice, else None."""
        cli = self._cli_path()
        if cli is None or not cli.is_file():
            return None
        server = self._server_path(cli)
        if server is None or not server.is_file():
            return None
        if os.name != "nt" and not os.access(server, os.X_OK):
            return None
        if not self._has_loader(cli):
            return None
        return cli, server

    def _key(self, cli: Path, server: Path) -> tuple:
        return (self._file_key(cli), self._file_key(server))

    def model_ready(self) -> bool:
        try:
            if self.model_path.stat().st_size != MODEL_BYTES:
                return False
            with self.model_path.open("rb") as handle:
                return handle.read(4) == b"GGUF"
        except OSError:
            return False

    def ready(self) -> bool:
        return self.model_ready() and self.binaries() is not None

    def ensure_model(
        self,
        on_progress: Callable[[dict[str, Any]], None] | None = None,
        should_cancel: Callable[[], bool] | None = None,
        cancelled: type[Exception] = RuntimeError,
    ) -> None:
        """Download the pinned GGUF once, reporting progress."""
        if self.model_ready():
            return
        from huggingface_hub import snapshot_download
        from tqdm.auto import tqdm

        def report(progress: float | None, message: str) -> None:
            if on_progress:
                on_progress(
                    {
                        "phase": "download",
                        "asset": ASSET_NAME,
                        "progress": progress,
                        "message": message,
                    }
                )

        class ProgressBar(tqdm):
            def update(bar, n=1):
                if should_cancel and should_cancel():
                    raise cancelled("OmniVoice GGUF download cancelled")
                result = super(ProgressBar, bar).update(n)
                if bar.total:
                    now = time.monotonic()
                    last = getattr(bar, "_last_emit", None)
                    if last is None or bar.n >= bar.total or now - last >= 0.1:
                        bar._last_emit = now
                        report(min(1.0, bar.n / bar.total), "Downloading OmniVoice for audio.cpp")
                return result

        with self._download_lock:
            if self.model_ready():
                return
            if should_cancel and should_cancel():
                raise cancelled("OmniVoice GGUF download cancelled")
            report(0.0, "Preparing OmniVoice for audio.cpp")
            self.root.mkdir(parents=True, exist_ok=True)
            snapshot_download(
                repo_id=REPO_ID,
                revision=REVISION,
                local_dir=str(self.root),
                allow_patterns=[MODEL_FILE],
                max_workers=4,
                tqdm_class=ProgressBar,
            )
            if not self.model_ready():
                raise AudioCppOmniVoiceError("The downloaded OmniVoice GGUF is incomplete")
            report(1.0, "OmniVoice for audio.cpp ready")

    def backend(self, cli: Path, server: Path) -> str:
        """Return the backend renders use: the build's GPU, or CPU after a GPU failure."""
        if self._key(cli, server) == self._cpu_only_key:
            return "cpu"
        key = self._file_key(cli)
        if key not in self._backend_cache:
            self._backend_cache[key] = self._backend_for(cli)
        return self._backend_cache[key]

    def _warm_server(self, cli: Path, server: Path) -> AudioCppServer:
        backend = self.backend(cli, server)
        key = (*self._key(cli, server), self._file_key(self.model_path), backend)
        with self._lock:
            if self._server is not None and self._server_key == key:
                return self._server
            if self._server is not None:
                self._server.stop()
            self._server = AudioCppServer(
                server,
                {
                    "id": "omnivoice",
                    "family": FAMILY,
                    "path": str(self.model_path.resolve()),
                    "task": "tts",
                    "mode": "offline",
                },
                backend,
                idle_seconds=self._idle_seconds,
                log_path=self._log_path,
            )
            self._server_key = key
            return self._server

    def stop(self) -> None:
        with self._lock:
            server, self._server, self._server_key = self._server, None, None
        if server is not None:
            server.stop()

    def release_if_idle(self) -> bool:
        """Stop the warm server when it has been idle past the limit."""
        with self._lock:
            server = self._server
        return server is not None and server.release_if_idle()

    def loaded(self) -> bool:
        with self._lock:
            return self._server is not None and self._server.running()

    def _post(self, payload: dict[str, Any]) -> bytes:
        """Send one speech request, moving to the CPU if the GPU backend fails."""
        binaries = self.binaries()
        if binaries is None:
            raise AudioCppOmniVoiceError("This build has no audio.cpp OmniVoice")
        if not self.model_ready():
            raise AudioCppOmniVoiceError("The OmniVoice model is not downloaded yet")
        server = self._warm_server(*binaries)
        try:
            return server.request("/v1/audio/speech", payload)
        except AudioCppServerError as exc:
            # A 4xx is about the request itself; anything else on a GPU backend
            # (a crash, an unsupported op) is retried on the CPU, which is slower
            # but works everywhere.
            if server.backend == "cpu" or str(exc).startswith("audio.cpp server error 4"):
                raise AudioCppOmniVoiceError(str(exc)) from exc
            print(
                f"[tts-mcp] audio.cpp OmniVoice failed on {server.backend}, using CPU: {exc}",
                file=sys.stderr,
                flush=True,
            )
            self._cpu_only_key = self._key(*binaries)
            server = self._warm_server(*binaries)
            try:
                return server.request("/v1/audio/speech", payload)
            except AudioCppServerError as retry_exc:
                raise AudioCppOmniVoiceError(str(retry_exc)) from retry_exc

    def synthesize(
        self,
        text: str,
        *,
        options: dict[str, str],
        instruct: str | None = None,
        prompt_path: Path | None = None,
        ref_wav: Path | None = None,
        ref_text: str | None = None,
    ):
        """Render one request; return float32 samples at 24 kHz.

        ``ref_wav`` must be a WAV file; the engine converts other formats.
        """
        from tts_mcp.omnivoice_prompt import PromptFormatError, read_prompt, write_tokens_file

        payload: dict[str, Any] = {"input": text, "response_format": "wav"}
        request = dict(options)
        with tempfile.TemporaryDirectory(prefix="tts-omnivoice-") as temp_dir:
            if prompt_path is not None:
                try:
                    saved = read_prompt(prompt_path)
                except PromptFormatError as exc:
                    raise AudioCppOmniVoiceError(f"The saved voice cannot be read: {exc}") from exc
                tokens = Path(temp_dir) / "prompt.tokens"
                write_tokens_file(saved, tokens)
                request["reference_tokens_file"] = str(tokens)
                request["reference_rms"] = repr(saved.ref_rms)
                request["reference_text"] = saved.ref_text
            elif ref_wav is not None:
                payload["voice_ref"] = str(Path(ref_wav).resolve())
                request["reference_text"] = ref_text or ""
            elif instruct is not None:
                request["instruct"] = instruct
            payload["options"] = request
            data = self._post(payload)
        return decode_wav(data)

    def encode_reference(self, ref_wav: Path, ref_text: str, *, preprocess: bool = True):
        """Encode a reference voice once; return a SavedPrompt for prompt.pt."""
        from tts_mcp.omnivoice_prompt import PromptFormatError, read_exported_tokens

        with tempfile.TemporaryDirectory(prefix="tts-omnivoice-") as temp_dir:
            exported = Path(temp_dir) / "reference.tokens"
            payload = {
                "input": ".",
                "response_format": "wav",
                "voice_ref": str(Path(ref_wav).resolve()),
                "options": {
                    "reference_text": ref_text,
                    "preprocess_prompt": "true" if preprocess else "false",
                    "export_reference_tokens_file": str(exported),
                    "export_reference_only": "true",
                },
            }
            self._post(payload)
            try:
                return read_exported_tokens(exported, ref_text)
            except PromptFormatError as exc:
                raise AudioCppOmniVoiceError(f"audio.cpp did not save the voice: {exc}") from exc
