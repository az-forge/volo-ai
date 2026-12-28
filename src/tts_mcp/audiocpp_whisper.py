"""Whisper large-v3-turbo through the bundled audio.cpp CLI.

audio.cpp runs the plain Whisper checkpoint (GGUF Q8_0) through its
``crisperwhisper`` family in about a third of the memory PyTorch needs. The
app's audio.cpp build carries a patch that adds ``language=auto``, so the
spoken language is detected the way openai/whisper does it.

Everything here is optional: when the CLI, its Whisper loader or the GGUF is
missing, or a run fails, callers fall back to the Python Whisper pipeline.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

REPO_ID = "amx-community/whisper-large-v3-turbo-GGUF"
REVISION = "f9fa6fb36f38952b8d7fcce6e2272ae7429c78ea"
MODEL_FILE = "whisper-large-v3-turbo-q8_0.gguf"
MODEL_DIR_NAME = "whisper-large-v3-turbo-GGUF"
FAMILY = "crisperwhisper"
ASSET_NAME = "Whisper large-v3-turbo (audio.cpp)"
# The Q8_0 file is about 934 MB; anything far smaller is a partial download.
MIN_MODEL_BYTES = 500_000_000
# Cue limits for subtitles built from word timestamps.
MAX_CUE_SECONDS = 7.0
MAX_CUE_GAP_SECONDS = 1.0
SENTENCE_END = re.compile(r"[.!?…。！？]$")


class AudioCppWhisperError(RuntimeError):
    """The audio.cpp Whisper run failed; the caller should fall back."""


def enabled_by_env() -> bool | None:
    """Return the TTS_MCP_AUDIOCPP_WHISPER override: True, False or unset."""
    value = os.environ.get("TTS_MCP_AUDIOCPP_WHISPER", "").strip().lower()
    if value in {"0", "false", "off", "no"}:
        return False
    if value in {"1", "true", "on", "yes"}:
        return True
    return None


def words_to_chunks(words: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Group timed words into pipeline-style chunks for subtitle cues.

    A chunk ends at sentence punctuation, before a pause longer than
    MAX_CUE_GAP_SECONDS, or before it would run past MAX_CUE_SECONDS.
    """
    chunks: list[dict[str, Any]] = []
    current: list[str] = []
    start = end = 0.0

    def flush() -> None:
        if current:
            chunks.append({"timestamp": (start, end), "text": " ".join(current)})
            current.clear()

    for item in words:
        text = str(item.get("word") or "").strip()
        if not text:
            continue
        word_start = float(item["start"])
        word_end = max(word_start, float(item["end"]))
        if current and (
            word_start - end > MAX_CUE_GAP_SECONDS or word_end - start > MAX_CUE_SECONDS
        ):
            flush()
        if not current:
            start = word_start
        current.append(text)
        end = word_end
        if SENTENCE_END.search(text):
            flush()
    flush()
    return chunks


def _bare(token: str) -> str:
    return "".join(ch for ch in token if ch.isalnum()).casefold()


def restore_punctuation(words: list[dict[str, Any]], text: str) -> list[dict[str, Any]]:
    """Give timed words the punctuation of the transcript text.

    audio.cpp's word timestamps drop punctuation that the text keeps, and
    subtitle cues break at sentence ends, so match each word to the next
    transcript token with the same letters and take that token's spelling.
    """
    tokens = text.split()
    at = 0
    restored = []
    for item in words:
        word = str(item.get("word") or "").strip()
        bare = _bare(word)
        for index in range(at, min(at + 4, len(tokens))):
            if bare and _bare(tokens[index]) == bare:
                word, at = tokens[index], index + 1
                break
        restored.append({**item, "word": word})
    return restored


class AudioCppWhisper:
    """Download the Whisper GGUF and transcribe through the audio.cpp CLI."""

    def __init__(
        self,
        models_dir: Path,
        cli_path: Callable[[], Path | None],
        backend_for: Callable[[Path], str],
    ):
        self.root = Path(models_dir) / MODEL_DIR_NAME
        self._cli_path = cli_path
        self._backend_for = backend_for
        self._download_lock = threading.Lock()
        self._loader_cache: dict[tuple, bool] = {}
        self._backend_cache: dict[tuple, str] = {}
        self._disabled_key: tuple | None = None
        self._cpu_only_key: tuple | None = None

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
        """Return whether this CLI build registers the crisperwhisper loader."""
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
                    line.strip().startswith(f"{FAMILY}:") and "asr" in line
                    for line in (result.stdout or "").splitlines()
                )
            except (OSError, subprocess.SubprocessError):
                found = False
            self._loader_cache[key] = found
        return self._loader_cache[key]

    def cli(self) -> Path | None:
        """Return the audio.cpp CLI when it can run Whisper, else None."""
        if enabled_by_env() is False:
            return None
        cli = self._cli_path()
        if cli is None or not cli.is_file():
            return None
        if os.name != "nt" and not os.access(cli, os.X_OK):
            return None
        key = self._file_key(cli)
        if key == self._disabled_key or not self._has_loader(cli):
            return None
        return cli

    def model_ready(self) -> bool:
        path = self.model_path
        try:
            if not path.is_file() or path.stat().st_size < MIN_MODEL_BYTES:
                return False
            with path.open("rb") as handle:
                return handle.read(4) == b"GGUF"
        except OSError:
            return False

    def ready(self) -> bool:
        """Return whether a transcription can run now, without a download."""
        return self.model_ready() and self.cli() is not None

    def disable(self, reason: str) -> None:
        """Stop using audio.cpp for Whisper until the CLI changes."""
        cli = self._cli_path()
        if cli is not None:
            self._disabled_key = self._file_key(cli)
        print(f"[tts-mcp] audio.cpp Whisper unavailable: {reason}", file=sys.stderr, flush=True)

    def ensure_model(
        self,
        on_progress: Callable[[dict[str, Any]], None] | None = None,
        should_cancel: Callable[[], bool] | None = None,
        cancelled: type[Exception] = RuntimeError,
    ) -> None:
        """Download the pinned Whisper GGUF once, reporting progress."""
        if self.model_ready():
            return
        from huggingface_hub import snapshot_download
        from tqdm.auto import tqdm

        def report(progress: float | None, message: str) -> None:
            if on_progress:
                on_progress(
                    {
                        "phase": "asr_model",
                        "asset": ASSET_NAME,
                        "progress": progress,
                        "message": message,
                    }
                )

        class ProgressBar(tqdm):
            def update(bar, n=1):
                if should_cancel and should_cancel():
                    raise cancelled("Whisper model download cancelled")
                result = super(ProgressBar, bar).update(n)
                if bar.total:
                    now = time.monotonic()
                    last = getattr(bar, "_last_emit", None)
                    if last is None or bar.n >= bar.total or now - last >= 0.1:
                        bar._last_emit = now
                        report(min(1.0, bar.n / bar.total), "Downloading the transcription model")
                return result

        with self._download_lock:
            if self.model_ready():
                return
            if should_cancel and should_cancel():
                raise cancelled("Whisper model download cancelled")
            report(0.0, "Preparing the transcription model")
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
                raise AudioCppWhisperError("The downloaded Whisper GGUF is incomplete")
            report(1.0, "Transcription model ready")

    def _run(self, cli: Path, backend: str, wav: Path, work: Path, words: bool) -> tuple[str, list]:
        text_out = work / "text.txt"
        words_out = work / "words.json"
        for stale in (text_out, words_out):
            stale.unlink(missing_ok=True)
        command = [
            str(cli),
            "--task",
            "asr",
            "--family",
            FAMILY,
            "--model",
            str(self.model_path),
            "--backend",
            backend,
            "--audio",
            str(wav),
            "--text-out",
            str(text_out),
            "--request-option",
            "language=auto",
        ]
        if words:
            command += ["--words-out", str(words_out)]
        kwargs: dict[str, Any] = {}
        if os.name == "nt":
            kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        try:
            result = subprocess.run(
                command, capture_output=True, text=True, errors="replace", check=False, **kwargs
            )
        except OSError as exc:
            raise AudioCppWhisperError(f"audio.cpp CLI cannot run: {exc}") from exc
        if result.returncode != 0 or not text_out.is_file():
            detail = (result.stderr or result.stdout or "").strip()[-400:]
            raise AudioCppWhisperError(
                f"audio.cpp Whisper exited with {result.returncode} on {backend}: {detail}"
            )
        text = text_out.read_text(encoding="utf-8", errors="replace").strip()
        timed: list = []
        if words:
            if not words_out.is_file():
                # No words means no speech was recognised.
                return text, []
            try:
                timed = json.loads(words_out.read_text(encoding="utf-8"))
            except (OSError, ValueError) as exc:
                raise AudioCppWhisperError(
                    f"audio.cpp wrote invalid word timestamps: {exc}"
                ) from exc
            if not isinstance(timed, list):
                raise AudioCppWhisperError("audio.cpp wrote invalid word timestamps")
        return text, timed

    def transcribe(self, waveform: Any, sample_rate: int, *, words: bool = False) -> dict[str, Any]:
        """Transcribe mono audio; return ``text`` and, with words, ``chunks``."""
        import wave

        import numpy as np

        cli = self.cli()
        if cli is None or not self.model_ready():
            raise AudioCppWhisperError("audio.cpp Whisper is not ready")
        samples = np.asarray(waveform, dtype=np.float32)
        if samples.ndim > 1:
            # (1, T) from OmniVoice, or (T, channels) from soundfile.
            samples = samples.reshape(-1) if 1 in samples.shape else samples.mean(axis=-1)
        rate = int(sample_rate)
        with tempfile.TemporaryDirectory(prefix="tts-whisper-") as temp_dir:
            work = Path(temp_dir)
            wav = work / "input.wav"
            pcm = (np.clip(samples, -1.0, 1.0) * 32767.0).astype("<i2")
            with wave.open(str(wav), "wb") as out:
                out.setnchannels(1)
                out.setsampwidth(2)
                out.setframerate(rate)
                out.writeframes(pcm.tobytes())
            key = self._file_key(cli)
            if key == self._cpu_only_key:
                backend = "cpu"
            else:
                if key not in self._backend_cache:
                    self._backend_cache[key] = self._backend_for(cli)
                backend = self._backend_cache[key]
            try:
                text, timed = self._run(cli, backend, wav, work, words)
            except AudioCppWhisperError:
                if backend == "cpu":
                    raise
                # Metal can fail on some Macs; CPU still works and stays chosen.
                self._cpu_only_key = key
                text, timed = self._run(cli, "cpu", wav, work, words)
        result: dict[str, Any] = {"text": text}
        if words:
            parsed = []
            for item in timed:
                if not isinstance(item, dict):
                    raise AudioCppWhisperError("audio.cpp wrote invalid word timestamps")
                try:
                    start = float(item["start_sample"]) / rate
                    end = float(item["end_sample"]) / rate
                except (KeyError, TypeError, ValueError) as exc:
                    raise AudioCppWhisperError("audio.cpp wrote invalid word timestamps") from exc
                parsed.append({"word": item.get("word", ""), "start": start, "end": end})
            result["chunks"] = words_to_chunks(restore_punctuation(parsed, text))
        return result

    def pipeline(self, fallback: Callable[[], Any]) -> WhisperPipe:
        return WhisperPipe(self, fallback)


class WhisperPipe:
    """Callable that stands in for the transformers ASR pipeline.

    OmniVoice calls ``pipe(path)`` or ``pipe({"array", "sampling_rate"})`` and
    reads ``["text"]``. A failed audio.cpp run falls back to the real pipeline.
    """

    def __init__(self, whisper: AudioCppWhisper, fallback: Callable[[], Any]):
        self._whisper = whisper
        self._fallback = fallback

    def __call__(self, inputs: Any, **kwargs: Any) -> dict[str, Any]:
        if not kwargs:
            try:
                if isinstance(inputs, (str, os.PathLike)):
                    import soundfile as sf

                    waveform, rate = sf.read(str(inputs), dtype="float32")
                else:
                    waveform, rate = inputs["array"], inputs["sampling_rate"]
                return {"text": self._whisper.transcribe(waveform, rate)["text"]}
            except AudioCppWhisperError as exc:
                self._whisper.disable(str(exc))
            except Exception as exc:  # noqa: BLE001 - unreadable input: let the pipeline try it
                print(f"[tts-mcp] audio.cpp Whisper skipped: {exc}", file=sys.stderr, flush=True)
        return self._fallback()(inputs, **kwargs)
