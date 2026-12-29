"""OmniVoice engine: audio.cpp rendering, Whisper transcription, voice profiles."""

from __future__ import annotations

import json
import os
import re
import shutil
import sqlite3
import sys
import tempfile
import threading
import uuid
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from typing import TYPE_CHECKING, Any, Callable

if TYPE_CHECKING:
    import numpy as np

# Default directories
DATA_DIR = Path(os.environ.get("TTS_MCP_DATA_DIR", Path.home() / ".tts-mcp"))
VOICES_DIR = DATA_DIR / "voices"
DB_PATH = DATA_DIR / "volo.db"
MODELS_DIR = DATA_DIR / "models"
SAMPLE_RATE = 24000  # OmniVoice outputs at 24 kHz
MODEL_ID = "k2-fsa/OmniVoice"
TOKENIZER_ID = "eustlb/higgs-audio-v2-tokenizer"
ASR_ID = "openai/whisper-large-v3-turbo"
SUPPORTED_LANGUAGES = ("en", "vi")
REFERENCE_AUDIO_EXTENSIONS = {".wav", ".mp3", ".flac", ".ogg"}
VOICE_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
SEED_ID_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,63}$")
PRESET_ID_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,63}$")
AUDIO_HISTORY_STEM_RE = re.compile(r"^[A-Za-z0-9 _-]+$")
DB_SCHEMA_VERSION = 5
_STORAGE_LOCK = threading.RLock()
_MIGRATED_STORAGES: set[tuple[Path, Path]] = set()
_DATABASE_DIRS_READY: set[tuple[Path, Path]] = set()
# Loaded models are released after this many idle seconds so a sidecar left open
# in the background does not keep several GB resident. 0 disables the release.
DEFAULT_IDLE_UNLOAD_SECONDS = 300
GENERATION_CONFIG_KEYS = frozenset(
    {
        "guidance_scale",
        "t_shift",
        "position_temperature",
        "class_temperature",
        "layer_penalty_factor",
        "denoise",
        "preprocess_prompt",
        "postprocess_output",
        "audio_chunk_duration",
        "audio_chunk_threshold",
        "pad_duration",
        "fade_duration",
    }
)


def _acquire_lock_cancelable(
    lock: threading.Lock,
    should_cancel: Callable[[], bool] | None,
    message: str,
) -> None:
    """Acquire ``lock``, aborting with DownloadCancelled while still queued.

    Once the lock is held the caller runs to completion; cancellation only
    applies to the wait itself.
    """
    while not lock.acquire(timeout=0.25):
        if should_cancel and should_cancel():
            raise DownloadCancelled(message)
    if should_cancel and should_cancel():
        lock.release()
        raise DownloadCancelled(message)


class SavedVoicePrompt:
    """A saved clone voice: the prompt.pt that audio.cpp reads directly."""

    def __init__(self, path: Path):
        self.path = Path(path)

    def __repr__(self) -> str:
        return f"SavedVoicePrompt({str(self.path)!r})"


class DownloadCancelled(RuntimeError):
    """Raised when a download or queued operation is cancelled by the client."""


def validate_language(language: str) -> str:
    """Validate and normalize the languages exposed by the desktop app."""
    value = str(language).strip().lower()
    if value not in SUPPORTED_LANGUAGES:
        raise ValueError(f"Unsupported language: {language}. Use en or vi.")
    return value


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _validate_audio_history_file_name(file_name: str) -> str:
    if (
        not isinstance(file_name, str)
        or not file_name
        or Path(file_name).name != file_name
        or "/" in file_name
        or "\\" in file_name
        or Path(file_name).stem in {"", ".", ".."}
        or Path(file_name).suffix.lower() not in {".wav", ".mp3"}
    ):
        raise ValueError("Audio history file name must be a WAV or MP3 basename")
    return file_name


def _validate_audio_history_rename_target(file_name: str) -> str:
    file_name = _validate_audio_history_file_name(file_name)
    if not AUDIO_HISTORY_STEM_RE.fullmatch(Path(file_name).stem):
        raise ValueError(
            "Audio history rename target must use only ASCII letters, digits, "
            "spaces, hyphens, and underscores"
        )
    return file_name


def _relative_data_path(path: Path) -> str:
    return path.resolve().relative_to(DATA_DIR.resolve()).as_posix()


def _resolve_data_path(value: str | None) -> Path | None:
    if not value:
        return None
    root = DATA_DIR.resolve()
    path = (root / value).resolve()
    if path != root and root not in path.parents:
        raise RuntimeError("Stored app-data path escaped the data directory")
    return path


def _copy_file_atomic(source: Path, destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(
        dir=destination.parent,
        prefix=f".{destination.name}.",
    )
    os.close(descriptor)
    temporary_path = Path(temporary)
    try:
        shutil.copy2(source, temporary_path)
        os.replace(temporary_path, destination)
    finally:
        temporary_path.unlink(missing_ok=True)


def _save_prompt_atomic(prompt: Any, destination: Path) -> None:
    from tts_mcp.omnivoice_prompt import write_prompt

    destination.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(
        dir=destination.parent,
        prefix=f".{destination.name}.",
        suffix=".pt",
    )
    os.close(descriptor)
    temporary_path = Path(temporary)
    try:
        write_prompt(prompt, temporary_path)
        os.replace(temporary_path, destination)
    finally:
        temporary_path.unlink(missing_ok=True)


# OmniVoice's reference handling, kept so voices clone as they did: a reference
# over 20 s with no transcript is cut to at most 15 s at a pause first, and
# only that part is transcribed and encoded.
REFERENCE_TRIM_THRESHOLD_SECONDS = 20.0
REFERENCE_MAX_SECONDS = 15.0
REFERENCE_MIN_SECONDS = 3.0


def _trim_long_reference(samples: Any, sample_rate: int) -> Any:
    """Port of OmniVoice's trim_long_audio: split at the last pause before 15 s."""
    import numpy as np

    if len(samples) / sample_rate <= REFERENCE_TRIM_THRESHOLD_SECONDS:
        return samples
    max_ms = int(REFERENCE_MAX_SECONDS * 1000)
    min_ms = int(REFERENCE_MIN_SECONDS * 1000)
    total_ms = len(samples) * 1000 // sample_rate
    try:
        from pydub import AudioSegment
        from pydub.silence import detect_nonsilent

        pcm = (np.clip(samples, -1.0, 1.0) * 32767.0).astype("<i2")
        segment = AudioSegment(pcm.tobytes(), frame_rate=sample_rate, sample_width=2, channels=1)
        nonsilent = detect_nonsilent(segment, min_silence_len=100, silence_thresh=-40, seek_step=10)
    except ImportError:
        nonsilent = []
    best_split = 0
    for start, end in nonsilent:
        if best_split < start <= max_ms:
            best_split = start
        if end > max_ms:
            break
    if best_split < min_ms:
        best_split = min(max_ms, total_ms)
    return samples[: best_split * sample_rate // 1000]


def _load_reference(path: Path) -> tuple[Any, int]:
    """Read reference audio as mono float32 samples and their sample rate."""
    import numpy as np
    import soundfile as sf

    try:
        samples, rate = sf.read(str(path), dtype="float32", always_2d=True)
    except (OSError, RuntimeError) as exc:
        raise ValueError(f"Reference audio could not be read: {exc}") from exc
    mono = samples.mean(axis=1) if samples.shape[1] > 1 else samples[:, 0]
    if mono.size == 0:
        raise ValueError("Reference audio is empty")
    return np.ascontiguousarray(mono, dtype=np.float32), int(rate)


def _write_wav(samples: Any, sample_rate: int, destination: Path) -> Path:
    import wave

    import numpy as np

    pcm = (np.clip(samples, -1.0, 1.0) * 32767.0).astype("<i2")
    with wave.open(str(destination), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(sample_rate)
        out.writeframes(pcm.tobytes())
    return destination


def _validate_reference_audio_path(value: str) -> Path:
    path = Path(value)
    if path.suffix.lower() not in REFERENCE_AUDIO_EXTENSIONS:
        raise ValueError("Reference audio must be a WAV, MP3, FLAC, or OGG file")
    if not path.is_file():
        raise FileNotFoundError(f"Reference audio not found: {value}")
    try:
        import soundfile as sf

        sf.info(str(path))
    except (OSError, RuntimeError, ValueError) as exc:
        raise ValueError("Reference audio file is not a readable audio file") from exc
    return path.resolve()


def _open_database() -> sqlite3.Connection:
    dirs_key = (DATA_DIR.resolve(), VOICES_DIR.resolve())
    if dirs_key not in _DATABASE_DIRS_READY:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        VOICES_DIR.mkdir(parents=True, exist_ok=True)
        _DATABASE_DIRS_READY.add(dirs_key)
    connection = sqlite3.connect(DB_PATH, timeout=5.0)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA busy_timeout = 5000")
    connection.execute("PRAGMA journal_mode = WAL")
    version = int(connection.execute("PRAGMA user_version").fetchone()[0])
    if version > DB_SCHEMA_VERSION:
        connection.close()
        raise RuntimeError(
            f"Database schema {version} is newer than this app supports ({DB_SCHEMA_VERSION})"
        )
    if version < 1:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS voice_profiles (
                name TEXT PRIMARY KEY,
                language TEXT NOT NULL CHECK (language IN ('en', 'vi')),
                kind TEXT NOT NULL DEFAULT 'clone' CHECK (kind IN ('clone', 'design')),
                ref_audio_path TEXT,
                prompt_path TEXT,
                design_instruction TEXT,
                ref_text TEXT,
                is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
                seed_key TEXT,
                seed_version INTEGER,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                CHECK (
                    (kind = 'clone' AND prompt_path IS NOT NULL AND design_instruction IS NULL)
                    OR (kind = 'design' AND prompt_path IS NULL AND design_instruction IS NOT NULL)
                )
            );
            CREATE UNIQUE INDEX IF NOT EXISTS idx_voice_profiles_default_language
                ON voice_profiles(language) WHERE is_default = 1;
            CREATE TABLE IF NOT EXISTS app_seeds (
                seed_key TEXT PRIMARY KEY,
                version INTEGER NOT NULL,
                installed_at TEXT NOT NULL
            );
            PRAGMA user_version = 2;
            """
        )
        connection.commit()
    elif version < 2:
        connection.executescript(
            """
            CREATE TABLE voice_profiles_v2 (
                name TEXT PRIMARY KEY,
                language TEXT NOT NULL CHECK (language IN ('en', 'vi')),
                kind TEXT NOT NULL DEFAULT 'clone' CHECK (kind IN ('clone', 'design')),
                ref_audio_path TEXT,
                prompt_path TEXT,
                design_instruction TEXT,
                ref_text TEXT,
                is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
                seed_key TEXT,
                seed_version INTEGER,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                CHECK (
                    (kind = 'clone' AND prompt_path IS NOT NULL AND design_instruction IS NULL)
                    OR (kind = 'design' AND prompt_path IS NULL AND design_instruction IS NOT NULL)
                )
            );
            INSERT INTO voice_profiles_v2
                (name, language, kind, ref_audio_path, prompt_path, design_instruction,
                 ref_text, is_default, seed_key, seed_version, created_at, updated_at)
            SELECT name, language, 'clone', ref_audio_path, prompt_path, NULL,
                   ref_text, is_default, seed_key, seed_version, created_at, updated_at
            FROM voice_profiles;
            DROP TABLE voice_profiles;
            ALTER TABLE voice_profiles_v2 RENAME TO voice_profiles;
            CREATE UNIQUE INDEX idx_voice_profiles_default_language
                ON voice_profiles(language) WHERE is_default = 1;
            PRAGMA user_version = 2;
            """
        )
        connection.commit()
    current_version = int(connection.execute("PRAGMA user_version").fetchone()[0])
    if current_version < 3:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS audio_history (
                file_name TEXT PRIMARY KEY,
                provider TEXT NOT NULL CHECK (provider IN ('omnivoice', 'vieneu')),
                voice_name TEXT NOT NULL,
                format TEXT NOT NULL CHECK (format IN ('wav', 'mp3')),
                text TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            PRAGMA user_version = 3;
            """
        )
        connection.commit()
        current_version = 3
    if current_version < 4:
        try:
            connection.execute("BEGIN IMMEDIATE")
            connection.execute(
                """
                CREATE TABLE voice_profiles_v4 (
                    name TEXT PRIMARY KEY,
                    language TEXT CHECK (language IN ('en', 'vi') OR language IS NULL),
                    kind TEXT NOT NULL DEFAULT 'clone'
                        CHECK (kind IN ('clone', 'design', 'vieneu_preset')),
                    preset_id TEXT,
                    ref_audio_path TEXT,
                    prompt_path TEXT,
                    design_instruction TEXT,
                    ref_text TEXT,
                    is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
                    seed_key TEXT,
                    seed_version INTEGER,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    CHECK (
                        (kind = 'clone' AND language IS NOT NULL AND preset_id IS NULL
                            AND prompt_path IS NOT NULL AND design_instruction IS NULL)
                        OR (kind = 'design' AND language IS NOT NULL AND preset_id IS NULL
                            AND prompt_path IS NULL AND design_instruction IS NOT NULL)
                        OR (kind = 'vieneu_preset' AND language IS NULL AND preset_id IS NOT NULL
                            AND ref_audio_path IS NULL AND prompt_path IS NULL
                            AND design_instruction IS NULL AND ref_text IS NULL
                            AND is_default = 0 AND seed_key IS NULL AND seed_version IS NULL)
                    )
                )
                """
            )
            connection.execute(
                """
                INSERT INTO voice_profiles_v4
                    (name, language, kind, preset_id, ref_audio_path, prompt_path,
                     design_instruction, ref_text, is_default, seed_key, seed_version,
                     created_at, updated_at)
                SELECT name, language, kind, NULL, ref_audio_path, prompt_path,
                       design_instruction, ref_text, is_default, seed_key, seed_version,
                       created_at, updated_at
                FROM voice_profiles
                """
            )
            connection.execute("DROP TABLE voice_profiles")
            connection.execute("ALTER TABLE voice_profiles_v4 RENAME TO voice_profiles")
            connection.execute(
                """
                CREATE UNIQUE INDEX idx_voice_profiles_default_language
                    ON voice_profiles(language) WHERE is_default = 1
                """
            )
            connection.execute("PRAGMA user_version = 4")
            connection.commit()
        except Exception:
            connection.rollback()
            connection.close()
            raise
        current_version = 4
    if current_version < 5:
        try:
            connection.execute("BEGIN IMMEDIATE")
            connection.execute(
                """
                CREATE TABLE voice_profiles_v5 (
                    name TEXT PRIMARY KEY,
                    language TEXT CHECK (language IN ('en', 'vi') OR language IS NULL),
                    kind TEXT NOT NULL DEFAULT 'clone'
                        CHECK (kind IN ('clone', 'design', 'vieneu_preset')),
                    preset_id TEXT,
                    ref_audio_path TEXT,
                    prompt_path TEXT,
                    design_instruction TEXT,
                    ref_text TEXT,
                    is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
                    seed_key TEXT,
                    seed_version INTEGER,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    CHECK (
                        (kind = 'clone' AND language IS NOT NULL AND preset_id IS NULL
                            AND prompt_path IS NOT NULL AND design_instruction IS NULL)
                        OR (kind = 'design' AND language IS NOT NULL AND preset_id IS NULL
                            AND prompt_path IS NULL AND design_instruction IS NOT NULL)
                        OR (kind = 'vieneu_preset' AND language IS NULL AND preset_id IS NOT NULL
                            AND prompt_path IS NULL AND design_instruction IS NULL
                            AND ((ref_audio_path IS NULL AND ref_text IS NULL)
                                OR (ref_audio_path IS NOT NULL AND ref_text IS NOT NULL))
                            AND is_default = 0 AND seed_key IS NULL AND seed_version IS NULL)
                    )
                )
                """
            )
            connection.execute(
                """
                INSERT INTO voice_profiles_v5
                    (name, language, kind, preset_id, ref_audio_path, prompt_path,
                     design_instruction, ref_text, is_default, seed_key, seed_version,
                     created_at, updated_at)
                SELECT name, language, kind, preset_id, ref_audio_path, prompt_path,
                       design_instruction, ref_text, is_default, seed_key, seed_version,
                       created_at, updated_at
                FROM voice_profiles
                """
            )
            connection.execute("DROP TABLE voice_profiles")
            connection.execute("ALTER TABLE voice_profiles_v5 RENAME TO voice_profiles")
            connection.execute(
                """
                CREATE UNIQUE INDEX idx_voice_profiles_default_language
                    ON voice_profiles(language) WHERE is_default = 1
                """
            )
            connection.execute("PRAGMA user_version = 5")
            connection.commit()
        except Exception:
            connection.rollback()
            connection.close()
            raise
    return connection


def _audio_cpp_cli() -> Path | None:
    from tts_mcp.desktop_vieneu import audio_cpp_cli_path

    return audio_cpp_cli_path()


def _detect_device_hint() -> str:
    """Return the backend audio.cpp renders on: "cuda", "metal" or "cpu".

    It is the GPU backend the bundled build advertises; a GPU that fails at
    render time moves that model to the CPU for the session.
    """
    cli = _audio_cpp_cli()
    if cli is None or not cli.is_file():
        return "cpu"
    from tts_mcp.desktop_vieneu import VieNeuProvider, _file_key

    # Status is polled; probe each CLI build once instead of on every call.
    key = _file_key(cli)
    if key not in _BACKEND_HINTS:
        _BACKEND_HINTS[key] = VieNeuProvider._detect_backend(cli)
    return _BACKEND_HINTS[key]


_BACKEND_HINTS: dict[tuple, str] = {}

# Download sizes, used to show both model downloads as one progress bar.
OMNIVOICE_GGUF_BYTES = 1_350_296_096
WHISPER_GGUF_BYTES = 934_337_536


def _overall_progress(
    on_progress: Callable[[dict[str, Any]], None] | None, done: int, size: int, total: int
) -> Callable[[dict[str, Any]], None] | None:
    """Rescale one model's download progress to the share of every missing byte.

    Each event is reported as the "download" phase, so the desktop shows it on
    the provider's bar instead of as a transcription step.
    """
    if on_progress is None:
        return None

    def report(event: dict[str, Any]) -> None:
        part = event.get("progress")
        if isinstance(part, (int, float)) and total > 0:
            downloaded = done + min(1.0, max(0.0, float(part))) * size
            event = {
                **event,
                "progress": downloaded / total,
                "downloaded_bytes": int(downloaded),
                "total_bytes": total,
            }
        on_progress({**event, "phase": "download"})

    return report


# Set from the desktop's Settings through set_idle_unload_seconds; it wins
# over TTS_MCP_IDLE_UNLOAD_SECONDS once set.
_idle_unload_override: float | None = None
MAX_IDLE_UNLOAD_SECONDS = 24 * 60 * 60


def set_idle_unload_seconds(value: float) -> float:
    """Set how long models stay loaded while unused; 0 keeps them resident."""
    global _idle_unload_override
    seconds = float(value)
    if not 0 <= seconds <= MAX_IDLE_UNLOAD_SECONDS:
        raise ValueError(f"idle unload time must be 0 to {MAX_IDLE_UNLOAD_SECONDS} seconds")
    _idle_unload_override = seconds
    return seconds


def _idle_unload_seconds() -> float:
    """Idle time before loaded models are released; 0 keeps them resident."""
    if _idle_unload_override is not None:
        return _idle_unload_override
    raw = os.environ.get("TTS_MCP_IDLE_UNLOAD_SECONDS")
    if raw is None or not raw.strip():
        return float(DEFAULT_IDLE_UNLOAD_SECONDS)
    try:
        value = float(raw)
    except ValueError:
        return float(DEFAULT_IDLE_UNLOAD_SECONDS)
    return value if value > 0 else 0.0


def _process_peak_rss() -> int | None:
    """Best-effort peak RSS of this process in bytes; None on failure."""
    if sys.platform == "win32":
        try:
            import ctypes
            from ctypes import wintypes

            class _Counters(ctypes.Structure):
                _fields_ = [
                    ("cb", wintypes.DWORD),
                    ("PageFaultCount", wintypes.DWORD),
                    ("PeakWorkingSetSize", ctypes.c_size_t),
                    ("WorkingSetSize", ctypes.c_size_t),
                    ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                    ("PagefileUsage", ctypes.c_size_t),
                    ("PeakPagefileUsage", ctypes.c_size_t),
                ]

            counters = _Counters()
            counters.cb = ctypes.sizeof(_Counters)
            if ctypes.windll.psapi.GetProcessMemoryInfo(  # type: ignore[attr-defined]
                ctypes.windll.kernel32.GetCurrentProcess(),  # type: ignore[attr-defined]
                ctypes.byref(counters),
                counters.cb,
            ):
                return int(counters.PeakWorkingSetSize)
        except (AttributeError, OSError, ValueError):
            pass
        return None
    try:
        import resource

        usage = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    except (ImportError, OSError):
        return None
    if usage <= 0:
        return None
    # Linux reports KiB; macOS reports bytes.
    return int(usage if sys.platform == "darwin" else usage * 1024)


def _record_stderr_failure(exc: OSError) -> None:
    """Persist a failed stderr write through bounded diagnostics; never raise."""
    try:
        from tts_mcp import desktop_diagnostics

        desktop_diagnostics.record(
            DATA_DIR,
            "stderr_write_failed",
            message=desktop_diagnostics.os_error_message(exc) or type(exc).__name__,
            error_type=type(exc).__name__,
        )
    except Exception:
        pass


def _log_stderr(message: str) -> None:
    """Write a nonessential progress line; a broken stderr must not abort."""
    try:
        print(message, file=sys.stderr)
    except OSError as exc:
        _record_stderr_failure(exc)


class Engine:
    """Singleton engine: OmniVoice and Whisper through audio.cpp, voice profiles."""

    _instance: "Engine | None" = None
    # OmniVoice through a warm audio.cpp server; see _audio_cpp_omnivoice.
    _omnivoice_cpp: Any = None
    # Whisper through the audio.cpp CLI, one process per transcription.
    _whisper_cpp: Any = None
    _model_lock = threading.Lock()
    # One render at a time. Transcription runs in its own process and does not
    # take this lock.
    _inference_lock = threading.Lock()

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def _audio_cpp_whisper(self) -> Any:
        """Return the audio.cpp Whisper runner."""
        if self._whisper_cpp is None:
            from tts_mcp.audiocpp_whisper import AudioCppWhisper
            from tts_mcp.desktop_vieneu import VieNeuProvider, audio_cpp_cli_path

            self._whisper_cpp = AudioCppWhisper(
                MODELS_DIR, audio_cpp_cli_path, VieNeuProvider._detect_backend
            )
        return self._whisper_cpp

    def _audio_cpp_omnivoice(self) -> Any:
        """Return the audio.cpp OmniVoice runner."""
        if self._omnivoice_cpp is None:
            from tts_mcp.audiocpp_omnivoice import AudioCppOmniVoice
            from tts_mcp.desktop_vieneu import VieNeuProvider, audio_cpp_cli_path

            self._omnivoice_cpp = AudioCppOmniVoice(
                MODELS_DIR,
                audio_cpp_cli_path,
                VieNeuProvider._audio_cpp_server_path,
                VieNeuProvider._detect_backend,
                _idle_unload_seconds,
                log_path=DATA_DIR / "audiocpp-omnivoice.log",
            )
        return self._omnivoice_cpp

    def runtime_available(self) -> bool:
        """Whether this build's audio.cpp can run OmniVoice."""
        return self._audio_cpp_omnivoice().binaries() is not None

    def prepare_transcription(
        self,
        on_progress: Callable[[dict[str, Any]], None] | None = None,
        should_cancel: Callable[[], bool] | None = None,
    ) -> bool:
        """Fetch the Whisper model if needed; True when transcription can run."""
        whisper = self._audio_cpp_whisper()
        if whisper.cli() is None:
            return False
        whisper.ensure_model(on_progress, should_cancel, cancelled=DownloadCancelled)
        return True

    def _transcribe_reference(self, samples: Any, sample_rate: int) -> str:
        whisper = self._audio_cpp_whisper()
        if whisper.cli() is None:
            raise RuntimeError("This build has no audio.cpp Whisper to transcribe the reference")
        if not whisper.model_ready():
            self.prepare_transcription()
        text = whisper.transcribe(samples, sample_rate)["text"].strip()
        if not text:
            raise ValueError("No speech was recognised in the reference audio")
        return text

    def _prepare_reference(
        self, ref_audio: str | Path, ref_text: str | None, work_dir: Path, preprocess: bool
    ) -> tuple[Path, str]:
        """Return a mono 16-bit WAV for audio.cpp and the transcript it matches."""
        from tts_mcp.omnivoice_text import add_punctuation

        samples, rate = _load_reference(Path(ref_audio))
        if ref_text is None or not ref_text.strip():
            if preprocess:
                samples = _trim_long_reference(samples, rate)
            ref_text = self._transcribe_reference(samples, rate)
        if preprocess:
            ref_text = add_punctuation(ref_text)
        return _write_wav(samples, rate, work_dir / "reference.wav"), ref_text

    def release_idle_models(
        self, idle_seconds: float | None = None, now: float | None = None
    ) -> list[str]:
        """Stop the OmniVoice server when idle; return what was released.

        The server also stops itself on the same limit; Whisper runs as a
        one-shot process and holds nothing between transcriptions.
        """
        runner = self._omnivoice_cpp
        if runner is None:
            return []
        return ["omnivoice"] if runner.release_if_idle() else []

    def apply_idle_unload_seconds(self, seconds: float) -> float:
        """Set the idle limit; running servers re-read it on their next check."""
        return set_idle_unload_seconds(seconds)

    def model_status(self) -> dict[str, Any]:
        """Return whether the models for offline generation are downloaded."""
        omnivoice = self._audio_cpp_omnivoice()
        whisper = self._audio_cpp_whisper()
        return {
            "ready": omnivoice.model_ready() and whisper.model_ready(),
            "device": _detect_device_hint(),
            "model": MODEL_ID,
            "tokenizer": TOKENIZER_ID,
            "asr_model": ASR_ID,
        }

    def gpu_memory_bytes(self) -> int | None:
        """GPU memory is held by the audio.cpp processes, which do not report it."""
        return None

    def ensure_model(
        self,
        on_progress: Callable[[dict[str, Any]], None] | None = None,
        should_cancel: Callable[[], bool] | None = None,
    ) -> dict[str, Any]:
        """Download and verify the OmniVoice and Whisper GGUF models.

        Progress covers both downloads as one bar: ``progress`` is the share
        of all missing bytes, with ``downloaded_bytes`` and ``total_bytes``.
        """
        if not self.model_status()["ready"]:
            with self._model_lock:
                if should_cancel and should_cancel():
                    raise DownloadCancelled("Model download cancelled")
                omnivoice = self._audio_cpp_omnivoice()
                whisper = self._audio_cpp_whisper()
                parts = [
                    (runner, size)
                    for runner, size in (
                        (omnivoice, OMNIVOICE_GGUF_BYTES),
                        (whisper, WHISPER_GGUF_BYTES),
                    )
                    if not runner.model_ready()
                ]
                total = sum(size for _, size in parts)
                done = 0
                for runner, size in parts:
                    runner.ensure_model(
                        _overall_progress(on_progress, done, size, total),
                        should_cancel,
                        cancelled=DownloadCancelled,
                    )
                    done += size
        if on_progress:
            on_progress({"phase": "verify", "progress": 1.0, "message": "Model verified"})
        return self.model_status()

    def generate(
        self,
        text: str,
        ref_audio: str | None = None,
        ref_text: str | None = None,
        instruct: str | None = None,
        voice_clone_prompt: Any = None,
        language: str | None = None,
        speed: float = 1.0,
        num_step: int = 32,
        normalize_text: bool = False,
        duration: float | None = None,
        generation_config: dict[str, Any] | None = None,
        should_cancel: Callable[[], bool] | None = None,
    ) -> np.ndarray:
        """Generate speech; return float32 samples at 24 kHz.

        Modes:
        - Voice clone: ref_audio provided (with optional ref_text)
        - Voice design: instruct provided (no ref_audio)
        - Auto voice: neither ref_audio nor instruct
        - Saved voice: voice_clone_prompt provided (overrides ref_audio)
        """
        from tts_mcp.audiocpp_omnivoice import request_options

        if should_cancel and should_cancel():
            raise DownloadCancelled("Synthesis cancelled")
        if normalize_text:
            from tts_mcp.omnivoice_text import normalize_text as normalize

            text = normalize(text, language)
        config = {
            key: value
            for key, value in (generation_config or {}).items()
            if key in GENERATION_CONFIG_KEYS
        }
        options = request_options(
            language=language,
            speed=speed,
            num_step=num_step,
            duration=duration,
            generation_config=config,
        )
        runner = self._audio_cpp_omnivoice()
        prompt_path = None
        if voice_clone_prompt is not None:
            prompt_path = getattr(voice_clone_prompt, "path", None)
            if prompt_path is None:
                raise ValueError("voice_clone_prompt must be a saved voice")
        with tempfile.TemporaryDirectory(prefix="tts-render-") as temp_dir:
            ref_wav = None
            if prompt_path is None and ref_audio is not None:
                ref_wav, ref_text = self._prepare_reference(
                    ref_audio,
                    ref_text,
                    Path(temp_dir),
                    bool(config.get("preprocess_prompt", True)),
                )
            _acquire_lock_cancelable(self._inference_lock, should_cancel, "Synthesis cancelled")
            try:
                return runner.synthesize(
                    text,
                    options=options,
                    instruct=instruct if prompt_path is None and ref_wav is None else None,
                    prompt_path=prompt_path,
                    ref_wav=ref_wav,
                    ref_text=ref_text,
                )
            finally:
                self._inference_lock.release()

    def transcribe_with_timestamps(self, audio: tuple) -> dict[str, Any]:
        """Return Whisper text and timestamped chunks, detecting the language.

        Callers must verify ``model_status()`` (or prepare_transcription) first.
        """
        whisper = self._audio_cpp_whisper()
        if not whisper.ready():
            raise RuntimeError("Whisper is not ready; download the models first")
        waveform, sample_rate = audio
        result = whisper.transcribe(waveform, sample_rate, words=True)
        if not result["chunks"] and result["text"]:
            result["chunks"] = [{"timestamp": (0.0, None), "text": result["text"]}]
        return result

    # ── Voice profile management ──────────────────────────────────────

    @staticmethod
    def validate_voice_name(name: str) -> str:
        """Validate a profile name before using it as a filename."""
        value = str(name).strip()
        if not VOICE_NAME_RE.fullmatch(value):
            raise ValueError(
                "Voice name must start with a letter or number and contain "
                "only letters, numbers, '_' or '-'."
            )
        return value

    @staticmethod
    def _migrate_legacy_profiles(connection: sqlite3.Connection) -> None:
        """Import legacy JSON metadata and prompts into the SQLite store."""
        for meta_path in sorted(VOICES_DIR.glob("*.json")):
            try:
                meta = json.loads(meta_path.read_text(encoding="utf-8"))
                name = Engine.validate_voice_name(meta.get("name", meta_path.stem))
            except (OSError, json.JSONDecodeError, TypeError, ValueError):
                continue
            if connection.execute(
                "SELECT 1 FROM voice_profiles WHERE name = ?", (name,)
            ).fetchone():
                continue

            legacy_prompt = VOICES_DIR / f"{name}.pt"
            if not legacy_prompt.is_file():
                continue
            profile_dir = VOICES_DIR / name
            prompt_path = profile_dir / "prompt.pt"
            try:
                if not prompt_path.exists():
                    _copy_file_atomic(legacy_prompt, prompt_path)
            except OSError:
                continue

            local_reference: Path | None = None
            raw_reference = meta.get("ref_audio")
            if isinstance(raw_reference, str):
                reference = Path(raw_reference)
                if reference.is_file() and reference.suffix.lower() in REFERENCE_AUDIO_EXTENSIONS:
                    local_reference = profile_dir / f"reference{reference.suffix.lower()}"
                    try:
                        if not local_reference.exists():
                            _copy_file_atomic(reference, local_reference)
                    except OSError:
                        local_reference = None

            try:
                language = validate_language(meta.get("language", "en"))
            except (TypeError, ValueError):
                language = "en"
            is_default = bool(meta.get("is_default", False))
            if is_default and connection.execute(
                "SELECT 1 FROM voice_profiles WHERE language = ? AND is_default = 1",
                (language,),
            ).fetchone():
                is_default = False
            ref_text = meta.get("ref_text")
            if not isinstance(ref_text, str):
                ref_text = None
            seed_key = meta.get("seed_key")
            if not isinstance(seed_key, str):
                seed_key = None
            seed_version = meta.get("seed_version")
            if isinstance(seed_version, bool) or not isinstance(seed_version, int):
                seed_version = None
            now = _utc_now()
            connection.execute(
                """
                INSERT INTO voice_profiles
                    (name, language, kind, ref_audio_path, prompt_path, design_instruction,
                     ref_text, is_default, seed_key, seed_version, created_at, updated_at)
                VALUES (?, ?, 'clone', ?, ?, NULL, ?, ?, ?, ?, ?, ?)
                """,
                (
                    name,
                    language,
                    _relative_data_path(local_reference) if local_reference else None,
                    _relative_data_path(prompt_path),
                    ref_text,
                    int(is_default),
                    seed_key,
                    seed_version,
                    now,
                    now,
                ),
            )
        connection.commit()

    @staticmethod
    def _open_storage() -> sqlite3.Connection:
        connection = _open_database()
        storage_key = (DB_PATH.resolve(), VOICES_DIR.resolve())
        if storage_key not in _MIGRATED_STORAGES:
            try:
                Engine._migrate_legacy_profiles(connection)
            except Exception:
                connection.close()
                raise
            _MIGRATED_STORAGES.add(storage_key)
        return connection

    def save_voice(
        self,
        name: str,
        ref_audio: str,
        ref_text: str | None = None,
        language: str = "en",
        *,
        seed_key: str | None = None,
        seed_version: int | None = None,
        is_default: bool = False,
    ) -> str:
        """Create a portable voice profile and save its metadata in SQLite."""
        name = self.validate_voice_name(name)
        language = validate_language(language)
        source = _validate_reference_audio_path(ref_audio)
        if ref_text is not None and not isinstance(ref_text, str):
            raise ValueError("Reference transcript must be a string")
        if seed_key is not None and not SEED_ID_RE.fullmatch(seed_key):
            raise ValueError("Seed id must contain only lowercase letters, numbers, '_' or '-'.")
        if isinstance(seed_version, bool) or (
            seed_version is not None and (not isinstance(seed_version, int) or seed_version <= 0)
        ):
            raise ValueError("Seed version must be a positive integer")
        if not isinstance(is_default, bool):
            raise ValueError("is_default must be a boolean")

        with _STORAGE_LOCK:
            connection = self._open_storage()
            profile_dir = VOICES_DIR / name
            staging_dir = VOICES_DIR / f".{name}.staging-{uuid.uuid4().hex}"
            backup_dir = VOICES_DIR / f".{name}.backup-{uuid.uuid4().hex}"
            current = connection.execute(
                "SELECT * FROM voice_profiles WHERE name = ?", (name,)
            ).fetchone()
            if current and current["kind"] == "vieneu_preset":
                connection.close()
                raise ValueError(
                    f"Voice profile '{name}' is a VieNeu preset and cannot be replaced by a Clone"
                )
            try:
                reference_path = staging_dir / f"reference{source.suffix.lower()}"
                prompt_path = staging_dir / "prompt.pt"
                _copy_file_atomic(source, reference_path)
                with tempfile.TemporaryDirectory(prefix="tts-voice-") as temp_dir:
                    ref_wav, transcript = self._prepare_reference(
                        reference_path, ref_text, Path(temp_dir), True
                    )
                    with self._inference_lock:
                        prompt = self._audio_cpp_omnivoice().encode_reference(ref_wav, transcript)
                _save_prompt_atomic(prompt, prompt_path)

                if profile_dir.exists():
                    profile_dir.rename(backup_dir)
                staging_dir.rename(profile_dir)
                final_reference = profile_dir / reference_path.name
                final_prompt = profile_dir / prompt_path.name
                has_other_default = connection.execute(
                    """
                    SELECT 1 FROM voice_profiles
                    WHERE language = ? AND is_default = 1 AND name <> ?
                    """,
                    (language, name),
                ).fetchone()
                if is_default and not has_other_default:
                    final_default = True
                elif current and current["language"] == language:
                    final_default = bool(current["is_default"])
                else:
                    final_default = False
                now = _utc_now()
                created_at = current["created_at"] if current else now
                with connection:
                    if final_default:
                        connection.execute(
                            "UPDATE voice_profiles SET is_default = 0 WHERE language = ? AND name <> ?",
                            (language, name),
                        )
                    connection.execute(
                        """
                        INSERT INTO voice_profiles
                            (name, language, kind, ref_audio_path, prompt_path, design_instruction,
                             ref_text, is_default, seed_key, seed_version, created_at, updated_at)
                        VALUES (?, ?, 'clone', ?, ?, NULL, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT(name) DO UPDATE SET
                            language = excluded.language,
                            kind = 'clone',
                            ref_audio_path = excluded.ref_audio_path,
                            prompt_path = excluded.prompt_path,
                            design_instruction = NULL,
                            ref_text = excluded.ref_text,
                            is_default = excluded.is_default,
                            seed_key = COALESCE(excluded.seed_key, voice_profiles.seed_key),
                            seed_version = COALESCE(excluded.seed_version, voice_profiles.seed_version),
                            updated_at = excluded.updated_at
                        """,
                        (
                            name,
                            language,
                            _relative_data_path(final_reference),
                            _relative_data_path(final_prompt),
                            ref_text,
                            int(final_default),
                            seed_key,
                            seed_version,
                            created_at,
                            now,
                        ),
                    )
            except Exception:
                if profile_dir.exists() and profile_dir != backup_dir:
                    shutil.rmtree(profile_dir, ignore_errors=True)
                if backup_dir.exists() and not profile_dir.exists():
                    backup_dir.rename(profile_dir)
                raise
            finally:
                if staging_dir.exists():
                    shutil.rmtree(staging_dir, ignore_errors=True)
                connection.close()
            if backup_dir.exists():
                shutil.rmtree(backup_dir, ignore_errors=True)
            return str(final_prompt)

    def save_design_voice(
        self,
        name: str,
        design_instruction: str,
        language: str = "en",
        *,
        is_default: bool = False,
    ) -> str:
        """Create or replace a profile backed by a voice design instruction."""
        name = self.validate_voice_name(name)
        language = validate_language(language)
        if not isinstance(design_instruction, str) or not design_instruction.strip():
            raise ValueError("Voice design instruction must be a non-empty string")
        if not isinstance(is_default, bool):
            raise ValueError("is_default must be a boolean")

        with _STORAGE_LOCK:
            connection = self._open_storage()
            profile_dir = VOICES_DIR / name
            backup_dir = VOICES_DIR / f".{name}.backup-{uuid.uuid4().hex}"
            current = connection.execute(
                "SELECT * FROM voice_profiles WHERE name = ?", (name,)
            ).fetchone()
            if current and current["kind"] == "vieneu_preset":
                connection.close()
                raise ValueError(
                    f"Voice profile '{name}' is a VieNeu preset and cannot be replaced by a Design profile"
                )
            try:
                if profile_dir.exists():
                    profile_dir.rename(backup_dir)
                has_other_default = connection.execute(
                    """
                    SELECT 1 FROM voice_profiles
                    WHERE language = ? AND is_default = 1 AND name <> ?
                    """,
                    (language, name),
                ).fetchone()
                if is_default and not has_other_default:
                    final_default = True
                elif current and current["language"] == language:
                    final_default = bool(current["is_default"])
                else:
                    final_default = False
                now = _utc_now()
                created_at = current["created_at"] if current else now
                with connection:
                    if final_default:
                        connection.execute(
                            "UPDATE voice_profiles SET is_default = 0 WHERE language = ? AND name <> ?",
                            (language, name),
                        )
                    connection.execute(
                        """
                        INSERT INTO voice_profiles
                            (name, language, kind, ref_audio_path, prompt_path,
                             design_instruction, ref_text, is_default, seed_key,
                             seed_version, created_at, updated_at)
                        VALUES (?, ?, 'design', NULL, NULL, ?, NULL, ?, NULL, NULL, ?, ?)
                        ON CONFLICT(name) DO UPDATE SET
                            language = excluded.language,
                            kind = 'design',
                            ref_audio_path = NULL,
                            prompt_path = NULL,
                            design_instruction = excluded.design_instruction,
                            ref_text = NULL,
                            is_default = excluded.is_default,
                            updated_at = excluded.updated_at
                        """,
                        (
                            name,
                            language,
                            design_instruction.strip(),
                            int(final_default),
                            created_at,
                            now,
                        ),
                    )
            except Exception:
                if backup_dir.exists() and not profile_dir.exists():
                    backup_dir.rename(profile_dir)
                raise
            finally:
                connection.close()
            if backup_dir.exists():
                shutil.rmtree(backup_dir, ignore_errors=True)
            return name

    def save_vieneu_preset(self, name: str, preset_id: str) -> str:
        """Save a named reference to a validated local VieNeu preset."""
        name = self.validate_voice_name(name)
        if not isinstance(preset_id, str) or not PRESET_ID_RE.fullmatch(preset_id):
            raise ValueError("Invalid VieNeu preset ID")

        with _STORAGE_LOCK, closing(self._open_storage()) as connection:
            with connection:
                cursor = connection.execute(
                    """
                    INSERT INTO voice_profiles
                        (name, language, kind, preset_id, ref_audio_path, prompt_path,
                         design_instruction, ref_text, is_default, seed_key, seed_version,
                         created_at, updated_at)
                    VALUES (?, NULL, 'vieneu_preset', ?, NULL, NULL, NULL, NULL, 0,
                            NULL, NULL, ?, ?)
                    ON CONFLICT(name) DO NOTHING
                    """,
                    (name, preset_id, _utc_now(), _utc_now()),
                )
                if cursor.rowcount == 0:
                    raise ValueError(f"A voice profile named '{name}' already exists")
        return name

    def save_vieneu_seed_reference(
        self, preset_id: str, stable_name: str, wav_path: str, ref_text: str
    ) -> str:
        """Persist clone audio on the single profile that represents a preset."""
        if not isinstance(preset_id, str) or not PRESET_ID_RE.fullmatch(preset_id):
            raise ValueError("Invalid VieNeu preset ID")
        stable_name = self.validate_voice_name(stable_name)
        if not isinstance(ref_text, str) or not ref_text.strip():
            raise ValueError("Reference transcript must be a non-empty string")
        if not isinstance(wav_path, str) or not wav_path.strip():
            raise ValueError("VieNeu seed reference path must be a non-empty string")
        source = _validate_reference_audio_path(wav_path)
        if source.suffix.lower() != ".wav":
            raise ValueError("VieNeu seed reference must be a WAV file")

        with _STORAGE_LOCK:
            connection = self._open_storage()
            target: Path | None = None
            backup: Path | None = None
            published = False
            committed = False
            try:
                connection.execute("BEGIN IMMEDIATE")
                matches = connection.execute(
                    "SELECT name FROM voice_profiles WHERE kind = 'vieneu_preset' AND preset_id = ?",
                    (preset_id,),
                ).fetchall()
                if len(matches) > 1:
                    raise ValueError(f"Multiple voice profiles use VieNeu preset ID '{preset_id}'")
                if matches:
                    name = matches[0]["name"]
                else:
                    collision = connection.execute(
                        "SELECT kind FROM voice_profiles WHERE name = ?", (stable_name,)
                    ).fetchone()
                    if collision:
                        raise ValueError(
                            f"A {collision['kind']} voice profile named '{stable_name}' already exists"
                        )
                    name = stable_name

                voices_root = VOICES_DIR.resolve()
                profile_dir = (VOICES_DIR / name).resolve()
                if profile_dir != voices_root / name:
                    raise RuntimeError("Voice profile directory escaped the voice library")
                target = profile_dir / "reference.wav"
                if source.resolve() != target.resolve():
                    if target.exists():
                        backup = profile_dir / f".reference.wav.backup-{uuid.uuid4().hex}"
                        _copy_file_atomic(target, backup)
                    _copy_file_atomic(source, target)
                    published = True

                now = _utc_now()
                relative_path = _relative_data_path(target)
                if matches:
                    connection.execute(
                        """
                        UPDATE voice_profiles
                        SET ref_audio_path = ?, ref_text = ?, updated_at = ?
                        WHERE name = ?
                        """,
                        (relative_path, ref_text, now, name),
                    )
                else:
                    connection.execute(
                        """
                        INSERT INTO voice_profiles
                            (name, language, kind, preset_id, ref_audio_path, prompt_path,
                             design_instruction, ref_text, is_default, seed_key, seed_version,
                             created_at, updated_at)
                        VALUES (?, NULL, 'vieneu_preset', ?, ?, NULL, NULL, ?, 0,
                                NULL, NULL, ?, ?)
                        """,
                        (name, preset_id, relative_path, ref_text, now, now),
                    )
                connection.commit()
                committed = True
                return name
            except Exception:
                connection.rollback()
                if published and target is not None:
                    target.unlink(missing_ok=True)
                    if backup and backup.exists():
                        os.replace(backup, target)
                raise
            finally:
                connection.close()
                if backup and (committed or backup.exists()):
                    backup.unlink(missing_ok=True)

    @staticmethod
    def _read_seed_manifest(seed_folder: Path) -> tuple[dict[str, Any], Path]:
        manifest_path = seed_folder / "manifest.json"
        if not manifest_path.is_file():
            raise FileNotFoundError(f"Seed manifest not found: {manifest_path}")
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise ValueError(f"Invalid seed manifest: {manifest_path}") from exc
        if not isinstance(manifest, dict):
            raise ValueError("Seed manifest must be a JSON object")
        seed_id = manifest.get("id")
        if not isinstance(seed_id, str) or not SEED_ID_RE.fullmatch(seed_id):
            raise ValueError("Seed manifest id must use lowercase letters, numbers, '_' or '-'")
        version = manifest.get("version")
        if isinstance(version, bool) or not isinstance(version, int) or version <= 0:
            raise ValueError("Seed manifest version must be a positive integer")
        name = Engine.validate_voice_name(manifest.get("name", ""))
        language = validate_language(manifest.get("language", ""))
        default = manifest.get("default", False)
        if not isinstance(default, bool):
            raise ValueError("Seed manifest default must be a boolean")
        ref_text = manifest.get("ref_text")
        if ref_text is not None and not isinstance(ref_text, str):
            raise ValueError("Seed manifest ref_text must be a string")
        audio_value = manifest.get("audio")
        if not isinstance(audio_value, str) or not audio_value.strip():
            raise ValueError("Seed manifest audio must be a relative file path")
        audio_relative = Path(audio_value)
        if audio_relative.is_absolute() or ".." in audio_relative.parts:
            raise ValueError("Seed manifest audio must stay inside its seed folder")
        audio_path = (seed_folder / audio_relative).resolve()
        if seed_folder.resolve() not in audio_path.parents:
            raise ValueError("Seed manifest audio must stay inside its seed folder")
        _validate_reference_audio_path(str(audio_path))
        return (
            {
                "id": seed_id,
                "version": version,
                "name": name,
                "language": language,
                "default": default,
                "ref_text": ref_text,
            },
            audio_path,
        )

    def import_seed_voices(self, seed_dir: str) -> dict[str, list[dict[str, str]]]:
        """Import versioned bundled voice folders into app-local storage."""
        root = Path(seed_dir)
        if not root.is_dir():
            raise FileNotFoundError(f"Seed directory not found: {seed_dir}")
        result: dict[str, list[dict[str, str]]] = {
            "imported": [],
            "skipped": [],
            "errors": [],
        }
        for seed_folder in sorted(path for path in root.iterdir() if path.is_dir()):
            try:
                manifest, audio_path = self._read_seed_manifest(seed_folder)
                seed_id = manifest["id"]
                version = manifest["version"]
                with _STORAGE_LOCK, closing(self._open_storage()) as connection:
                    installed = connection.execute(
                        "SELECT version FROM app_seeds WHERE seed_key = ?", (seed_id,)
                    ).fetchone()
                    existing = connection.execute(
                        "SELECT 1 FROM voice_profiles WHERE name = ?", (manifest["name"],)
                    ).fetchone()
                    default_exists = connection.execute(
                        """
                        SELECT 1 FROM voice_profiles
                        WHERE language = ? AND is_default = 1
                        """,
                        (manifest["language"],),
                    ).fetchone()
                if installed and installed["version"] >= version:
                    result["skipped"].append(
                        {"id": seed_id, "name": manifest["name"], "reason": "already_installed"}
                    )
                    continue
                if existing:
                    with _STORAGE_LOCK, closing(self._open_storage()) as connection:
                        with connection:
                            connection.execute(
                                """
                                INSERT INTO app_seeds(seed_key, version, installed_at)
                                VALUES (?, ?, ?)
                                ON CONFLICT(seed_key) DO UPDATE SET
                                    version = excluded.version,
                                    installed_at = excluded.installed_at
                                """,
                                (seed_id, version, _utc_now()),
                            )
                    result["skipped"].append(
                        {"id": seed_id, "name": manifest["name"], "reason": "profile_exists"}
                    )
                    continue

                self.save_voice(
                    manifest["name"],
                    str(audio_path),
                    manifest["ref_text"],
                    manifest["language"],
                    seed_key=seed_id,
                    seed_version=version,
                    is_default=bool(manifest["default"] and not default_exists),
                )
                with _STORAGE_LOCK, closing(self._open_storage()) as connection:
                    with connection:
                        connection.execute(
                            """
                            INSERT INTO app_seeds(seed_key, version, installed_at)
                            VALUES (?, ?, ?)
                            ON CONFLICT(seed_key) DO UPDATE SET
                                version = excluded.version,
                                installed_at = excluded.installed_at
                            """,
                            (seed_id, version, _utc_now()),
                        )
                result["imported"].append(
                    {"id": seed_id, "name": manifest["name"], "language": manifest["language"]}
                )
            except Exception as exc:
                result["errors"].append(
                    {"id": seed_folder.name, "message": str(exc)}
                )
        return result

    def load_voice_profile(self, name: str) -> dict[str, Any]:
        """Resolve a saved profile for a synthesis request."""
        name = self.validate_voice_name(name)
        with _STORAGE_LOCK:
            with closing(self._open_storage()) as connection:
                row = connection.execute(
                    """
                    SELECT kind, prompt_path, design_instruction, preset_id,
                           ref_audio_path, ref_text
                    FROM voice_profiles WHERE name = ?
                    """,
                    (name,),
                ).fetchone()
        if row and row["kind"] == "vieneu_preset":
            profile = {"kind": "vieneu_preset", "preset_id": row["preset_id"]}
            if row["ref_audio_path"]:
                profile["ref_audio"] = str(_resolve_data_path(row["ref_audio_path"]))
                profile["ref_text"] = row["ref_text"]
            return profile
        if row and row["kind"] not in {"clone", "design"}:
            raise ValueError(f"Unsupported voice profile kind: {row['kind']}")
        if row and row["kind"] == "design":
            instruction = row["design_instruction"]
            if not isinstance(instruction, str) or not instruction.strip():
                raise RuntimeError(f"Voice profile '{name}' has no design instruction")
            return {"kind": "design", "instruct": instruction}
        prompt_path = _resolve_data_path(row["prompt_path"] if row else None)
        if prompt_path is None or not prompt_path.exists():
            raise FileNotFoundError(
                f"Voice profile '{name}' not found. Saved voices: {self.list_voices()}"
            )
        return {"kind": "clone", "prompt": SavedVoicePrompt(prompt_path)}

    def load_voice(self, name: str):
        """Load a saved voice clone prompt by name for CLI and MCP callers."""
        profile = self.load_voice_profile(name)
        if profile["kind"] == "vieneu_preset":
            raise ValueError(f"Voice profile '{name}' is a VieNeu preset; select provider='vieneu'")
        if profile["kind"] != "clone":
            raise ValueError(f"Voice profile '{name}' is a design profile")
        return profile["prompt"]

    @staticmethod
    def list_voices() -> list[dict[str, Any]]:
        """List all saved voice profiles."""
        with _STORAGE_LOCK:
            with closing(Engine._open_storage()) as connection:
                rows = connection.execute(
                    """
                    SELECT name, language, kind, ref_audio_path, design_instruction,
                           ref_text, is_default, preset_id
                    FROM voice_profiles
                    ORDER BY is_default DESC, language ASC, name ASC
                    """
                ).fetchall()
        result = []
        for row in rows:
            profile = {
                "name": row["name"],
                "language": row["language"],
                "kind": row["kind"],
                "ref_audio": str(_resolve_data_path(row["ref_audio_path"]))
                if row["ref_audio_path"]
                else None,
                "design_instruction": row["design_instruction"],
                "ref_text": row["ref_text"],
                "is_default": bool(row["is_default"]),
            }
            if row["kind"] == "vieneu_preset":
                profile["preset_id"] = row["preset_id"]
            result.append(profile)
        return result

    @staticmethod
    def delete_voice(name: str) -> bool:
        """Delete a saved voice profile."""
        name = Engine.validate_voice_name(name)
        with _STORAGE_LOCK:
            with closing(Engine._open_storage()) as connection:
                row = connection.execute(
                    "SELECT kind, ref_audio_path FROM voice_profiles WHERE name = ?", (name,)
                ).fetchone()
                owned_reference = None
                if row and row["kind"] == "vieneu_preset" and row["ref_audio_path"]:
                    reference_path = _resolve_data_path(row["ref_audio_path"])
                    profile_dir = VOICES_DIR.resolve() / name
                    if (
                        reference_path is not None
                        and reference_path.parent == profile_dir
                        and reference_path.name == "reference.wav"
                    ):
                        owned_reference = reference_path
                backup = None
                if row and owned_reference:
                    if owned_reference.is_file():
                        backup = owned_reference.with_name(
                            f".{owned_reference.name}.backup-{uuid.uuid4().hex}"
                        )
                        _copy_file_atomic(owned_reference, backup)
                    try:
                        owned_reference.unlink(missing_ok=True)
                        with connection:
                            connection.execute(
                                "DELETE FROM voice_profiles WHERE name = ?", (name,)
                            )
                    except Exception:
                        if backup and backup.is_file():
                            os.replace(backup, owned_reference)
                            backup = None
                        raise
                    else:
                        if backup and backup.exists():
                            backup.unlink(missing_ok=True)
                elif row:
                    with connection:
                        connection.execute("DELETE FROM voice_profiles WHERE name = ?", (name,))
            deleted = bool(row)
            if row and row["kind"] == "vieneu_preset":
                if owned_reference:
                    deleted = True
                    try:
                        owned_reference.parent.rmdir()
                    except OSError:
                        pass
            else:
                profile_dir = VOICES_DIR / name
                legacy_prompt = VOICES_DIR / f"{name}.pt"
                legacy_meta = VOICES_DIR / f"{name}.json"
                if profile_dir.is_dir():
                    shutil.rmtree(profile_dir)
                    deleted = True
                for legacy_path in (legacy_prompt, legacy_meta):
                    if legacy_path.exists():
                        legacy_path.unlink()
                        deleted = True
            return deleted

    @staticmethod
    def record_audio_history(
        file_name: str,
        provider: str,
        voice_name: str,
        format: str,
        text: str,
        created_at: str,
    ) -> None:
        file_name = _validate_audio_history_file_name(file_name)
        if not isinstance(provider, str) or provider not in {"omnivoice", "vieneu"}:
            raise ValueError("Audio history provider must be omnivoice or vieneu")
        if (
            not isinstance(format, str)
            or format not in {"wav", "mp3"}
            or Path(file_name).suffix.lower() != f".{format}"
        ):
            raise ValueError("Audio history format must match the WAV or MP3 file name")
        if not isinstance(voice_name, str) or not voice_name.strip():
            raise ValueError("Audio history voice name must not be empty")
        if not isinstance(text, str):
            raise ValueError("Audio history text must be a string")
        if not isinstance(created_at, str) or not created_at.strip():
            raise ValueError("Audio history creation time must not be empty")
        with _STORAGE_LOCK:
            with closing(Engine._open_storage()) as connection:
                with connection:
                    connection.execute(
                        """
                        INSERT INTO audio_history
                            (file_name, provider, voice_name, format, text, created_at)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """,
                        (file_name, provider, voice_name.strip(), format, text, created_at),
                    )

    @staticmethod
    def list_audio_history() -> list[dict[str, Any]]:
        with _STORAGE_LOCK:
            with closing(Engine._open_storage()) as connection:
                rows = connection.execute(
                    """
                    SELECT file_name, provider, voice_name, format, text, created_at
                    FROM audio_history
                    ORDER BY created_at DESC, file_name ASC
                    """
                ).fetchall()
        return [dict(row) for row in rows]

    @staticmethod
    def delete_audio_history(file_name: str) -> bool:
        file_name = _validate_audio_history_file_name(file_name)
        with _STORAGE_LOCK:
            with closing(Engine._open_storage()) as connection:
                with connection:
                    cursor = connection.execute(
                        "DELETE FROM audio_history WHERE file_name = ?", (file_name,)
                    )
                return cursor.rowcount > 0

    @staticmethod
    def rename_audio_history(old_file_name: str, new_file_name: str) -> bool:
        old_file_name = _validate_audio_history_file_name(old_file_name)
        new_file_name = _validate_audio_history_rename_target(new_file_name)
        with _STORAGE_LOCK:
            with closing(Engine._open_storage()) as connection:
                with connection:
                    cursor = connection.execute(
                        "UPDATE audio_history SET file_name = ? WHERE file_name = ?",
                        (new_file_name, old_file_name),
                    )
                return cursor.rowcount > 0


# Module-level convenience
def get_engine() -> Engine:
    return Engine()
