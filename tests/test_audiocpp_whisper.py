import importlib.util
import json
import os
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

import numpy as np

from tts_mcp.audiocpp_whisper import (
    MIN_MODEL_BYTES,
    AudioCppWhisper,
    AudioCppWhisperError,
    WhisperPipe,
    restore_punctuation,
    words_to_chunks,
)

# Stands in for audiocpp_cli: lists the Whisper loader, records each run and
# writes text and word timestamps (in samples of the input file's rate).
FAKE_CLI = textwrap.dedent(
    """\
    import json, os, sys, wave
    from pathlib import Path

    args = sys.argv[1:]
    here = Path(__file__).parent
    if args == ["--list-loaders"]:
        print("registered_loaders=1")
        if os.environ.get("FAKE_NO_WHISPER") != "1":
            print("crisperwhisper: asr (offline|streaming), align (offline|streaming)")
        sys.exit(0)
    with (here / "runs.jsonl").open("a") as log:
        log.write(json.dumps(args) + "\\n")
    def value(flag):
        return args[args.index(flag) + 1] if flag in args else None
    if os.environ.get("FAKE_FAIL_BACKEND") == value("--backend"):
        print("backend failed", file=sys.stderr)
        sys.exit(3)
    with wave.open(value("--audio")) as clip:
        rate = clip.getframerate()
    Path(value("--text-out")).write_text("Xin chao. Hello there", encoding="utf-8")
    if value("--words-out"):
        words = [
            {"start_sample": 0, "end_sample": rate // 2, "word": " Xin", "confidence": 0.9},
            {"start_sample": rate // 2, "end_sample": rate, "word": "chao.", "confidence": 0.9},
            {"start_sample": rate * 3, "end_sample": rate * 4, "word": "Hello", "confidence": 0.9},
            {"start_sample": rate * 4, "end_sample": rate * 5, "word": "there", "confidence": 0.9},
        ]
        Path(value("--words-out")).write_text(json.dumps(words), encoding="utf-8")
    """
)


def write_fake_cli(directory: Path) -> Path:
    script = directory / "audiocpp_cli"
    script.write_text(f"#!{sys.executable}\n" + FAKE_CLI, encoding="utf-8")
    script.chmod(0o755)
    return script


def write_model(models_dir: Path) -> Path:
    path = models_dir / "whisper-large-v3-turbo-GGUF" / "whisper-large-v3-turbo-q8_0.gguf"
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("wb") as handle:
        handle.write(b"GGUF")
        handle.truncate(MIN_MODEL_BYTES)
    return path


class WordsToChunksTests(unittest.TestCase):
    def test_breaks_at_sentence_end_long_pause_and_cue_length(self):
        words = [
            {"word": "Xin", "start": 0.0, "end": 0.4},
            {"word": "chào.", "start": 0.4, "end": 0.9},
            {"word": "Một", "start": 1.0, "end": 1.3},
            {"word": "hai", "start": 3.0, "end": 3.3},
        ] + [{"word": "ba", "start": 3.3 + i, "end": 3.9 + i} for i in range(8)]
        chunks = words_to_chunks(words)
        self.assertEqual(chunks[0], {"timestamp": (0.0, 0.9), "text": "Xin chào."})
        self.assertEqual(chunks[1], {"timestamp": (1.0, 1.3), "text": "Một"})
        self.assertEqual(chunks[2]["timestamp"][0], 3.0)
        for chunk in chunks:
            start, end = chunk["timestamp"]
            self.assertLessEqual(end - start, 7.0)
        joined = " ".join(chunk["text"] for chunk in chunks)
        self.assertEqual(joined.split(), [w["word"] for w in words])

    def test_restores_punctuation_from_the_transcript(self):
        words = [
            {"word": "Hà", "start": 0.0, "end": 0.3},
            {"word": "Nội", "start": 0.3, "end": 0.6},
            {"word": "đẹp", "start": 0.6, "end": 0.9},
            {"word": "Volo", "start": 1.0, "end": 1.2},
        ]
        restored = restore_punctuation(words, "Hà Nội, đẹp. Volo AI")
        self.assertEqual([w["word"] for w in restored], ["Hà", "Nội,", "đẹp.", "Volo"])
        self.assertEqual(restored[2]["start"], 0.6)
        self.assertEqual([c["text"] for c in words_to_chunks(restored)], ["Hà Nội, đẹp.", "Volo"])

    def test_unmatched_words_keep_their_spelling(self):
        restored = restore_punctuation([{"word": "xin", "start": 0, "end": 1}], "chào bạn.")
        self.assertEqual(restored[0]["word"], "xin")

    def test_skips_empty_words(self):
        self.assertEqual(words_to_chunks([{"word": " ", "start": 0, "end": 1}]), [])


@unittest.skipIf(os.name == "nt", "the fake CLI is a POSIX script")
class AudioCppWhisperTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.cli = write_fake_cli(self.root)
        self.backend = MagicMock(return_value="metal")
        self.whisper = AudioCppWhisper(self.root / "models", lambda: self.cli, self.backend)
        env = patch.dict(os.environ, {}, clear=False)
        env.start()
        self.addCleanup(env.stop)
        for key in ("TTS_MCP_AUDIOCPP_WHISPER", "FAKE_NO_WHISPER", "FAKE_FAIL_BACKEND"):
            os.environ.pop(key, None)

    def tearDown(self):
        self.temp.cleanup()

    def runs(self):
        log = self.root / "runs.jsonl"
        if not log.exists():
            return []
        return [json.loads(line) for line in log.read_text().splitlines()]

    def test_not_ready_without_the_model(self):
        self.assertIsNotNone(self.whisper.cli())
        self.assertFalse(self.whisper.ready())
        with self.assertRaises(AudioCppWhisperError):
            self.whisper.transcribe(np.zeros(1600, dtype=np.float32), 16000)

    def test_cli_without_whisper_loader_is_not_used(self):
        os.environ["FAKE_NO_WHISPER"] = "1"
        write_model(self.root / "models")
        self.assertIsNone(self.whisper.cli())
        self.assertFalse(self.whisper.ready())

    def test_env_turns_it_off(self):
        os.environ["TTS_MCP_AUDIOCPP_WHISPER"] = "0"
        write_model(self.root / "models")
        self.assertFalse(self.whisper.ready())

    def test_partial_model_is_not_ready(self):
        path = write_model(self.root / "models")
        with path.open("r+b") as handle:
            handle.truncate(1024)
        self.assertFalse(self.whisper.model_ready())

    def test_transcribe_detects_language_and_returns_timed_chunks(self):
        model = write_model(self.root / "models")
        result = self.whisper.transcribe(
            np.zeros((8000 * 6, 1), dtype=np.float32), 8000, words=True
        )
        self.assertEqual(result["text"], "Xin chao. Hello there")
        self.assertEqual(
            result["chunks"],
            [
                {"timestamp": (0.0, 1.0), "text": "Xin chao."},
                {"timestamp": (3.0, 5.0), "text": "Hello there"},
            ],
        )
        (args,) = self.runs()
        self.assertEqual(args[args.index("--family") + 1], "crisperwhisper")
        self.assertEqual(args[args.index("--model") + 1], str(model))
        self.assertEqual(args[args.index("--backend") + 1], "metal")
        self.assertIn("language=auto", args)
        self.assertIn("--words-out", args)

    def test_metal_failure_retries_on_cpu_and_stays_there(self):
        write_model(self.root / "models")
        os.environ["FAKE_FAIL_BACKEND"] = "metal"
        self.assertEqual(
            self.whisper.transcribe(np.zeros(1600), 16000)["text"], "Xin chao. Hello there"
        )
        self.whisper.transcribe(np.zeros(1600), 16000)
        backends = [args[args.index("--backend") + 1] for args in self.runs()]
        self.assertEqual(backends, ["metal", "cpu", "cpu"])
        self.backend.assert_called_once()

    def test_cpu_failure_raises(self):
        write_model(self.root / "models")
        self.backend.return_value = "cpu"
        os.environ["FAKE_FAIL_BACKEND"] = "cpu"
        with self.assertRaises(AudioCppWhisperError):
            self.whisper.transcribe(np.zeros(1600), 16000)

    def test_disable_stops_use_until_the_cli_changes(self):
        write_model(self.root / "models")
        with patch("sys.stderr"):
            self.whisper.disable("broken")
        self.assertFalse(self.whisper.ready())
        self.cli.write_text(self.cli.read_text() + "\n# rebuilt\n")
        self.assertTrue(self.whisper.ready())

    def test_pipe_returns_text_and_falls_back_on_failure(self):
        write_model(self.root / "models")
        pipeline = MagicMock(return_value={"text": "from python"})
        pipe = WhisperPipe(self.whisper, lambda: pipeline)
        audio = {"array": np.zeros(1600, dtype=np.float32), "sampling_rate": 16000}
        self.assertEqual(pipe(audio), {"text": "Xin chao. Hello there"})
        pipeline.assert_not_called()
        self.backend.return_value = "cpu"
        os.environ["FAKE_FAIL_BACKEND"] = "cpu"
        self.whisper._backend_cache.clear()
        with patch("sys.stderr"):
            self.assertEqual(pipe(audio), {"text": "from python"})
        pipeline.assert_called_once_with(audio)
        self.assertFalse(self.whisper.ready())

    @unittest.skipUnless(importlib.util.find_spec("tqdm"), "needs tqdm")
    def test_ensure_model_downloads_pinned_file_with_progress(self):
        events = []

        def fake_download(**kwargs):
            self.assertEqual(kwargs["repo_id"], "amx-community/whisper-large-v3-turbo-GGUF")
            self.assertEqual(kwargs["allow_patterns"], ["whisper-large-v3-turbo-q8_0.gguf"])
            write_model(self.root / "models")
            bar = kwargs["tqdm_class"](total=10, disable=True)
            bar.update(10)
            bar.close()

        hub = MagicMock(snapshot_download=fake_download)
        with patch.dict(sys.modules, {"huggingface_hub": hub}):
            self.whisper.ensure_model(events.append)
        self.assertTrue(self.whisper.model_ready())
        self.assertTrue(all(event["phase"] == "asr_model" for event in events))
        self.assertEqual([events[0]["progress"], events[-1]["progress"]], [0.0, 1.0])

    @unittest.skipUnless(importlib.util.find_spec("tqdm"), "needs tqdm")
    def test_ensure_model_cancel(self):
        class Cancelled(Exception):
            pass

        hub = MagicMock()
        with (
            patch.dict(sys.modules, {"huggingface_hub": hub}),
            self.assertRaises(Cancelled),
        ):
            self.whisper.ensure_model(None, lambda: True, cancelled=Cancelled)
        hub.snapshot_download.assert_not_called()


class EngineRoutingTests(unittest.TestCase):
    def setUp(self):
        from tts_mcp.engine import Engine

        self.engine = Engine()
        self.whisper = MagicMock()
        self.whisper.cli.return_value = Path("audiocpp_cli")
        self.whisper.ready.return_value = True
        patcher = patch.object(type(self.engine), "_whisper_cpp", self.whisper)
        patcher.start()
        self.addCleanup(patcher.stop)
        hint = patch("tts_mcp.engine._detect_device_hint", return_value="cpu")
        hint.start()
        self.addCleanup(hint.stop)
        os.environ.pop("TTS_MCP_AUDIOCPP_WHISPER", None)

    def test_transcription_uses_audio_cpp_when_ready(self):
        self.whisper.transcribe.return_value = {
            "text": "xin chào",
            "chunks": [{"timestamp": (0.0, 1.0), "text": "xin chào"}],
        }
        with patch.object(type(self.engine), "_asr") as asr:
            result = self.engine.transcribe_with_timestamps((np.zeros(16000), 16000))
        self.assertEqual(result["text"], "xin chào")
        asr.assert_not_called()

    def test_text_without_words_becomes_one_open_ended_chunk(self):
        self.whisper.transcribe.return_value = {"text": "xin chào", "chunks": []}
        result = self.engine.transcribe_with_timestamps((np.zeros(16000), 16000))
        self.assertEqual(result["chunks"], [{"timestamp": (0.0, None), "text": "xin chào"}])

    def test_cuda_keeps_python_whisper_unless_forced(self):
        with patch("tts_mcp.engine._detect_device_hint", return_value="cuda:0"):
            self.assertIsNone(self.engine._audio_cpp_whisper())
            with patch.dict(os.environ, {"TTS_MCP_AUDIOCPP_WHISPER": "1"}):
                self.assertIs(self.engine._audio_cpp_whisper(), self.whisper)

    def test_reference_transcription_uses_the_audio_cpp_pipe(self):
        model = MagicMock()
        model._asr_pipe = None
        used = set()
        with patch.object(type(self.engine), "_asr") as asr:
            self.engine._attach_asr(model, "ref.wav", None, used)
        self.whisper.pipeline.assert_called_once()
        self.assertIs(model._asr_pipe, self.whisper.pipeline.return_value)
        self.assertNotIn("whisper", used)
        asr.assert_not_called()

    def test_prepare_transcription_falls_back_when_download_fails(self):
        self.whisper.ensure_model.side_effect = OSError("offline")
        with patch("tts_mcp.engine._log_stderr"):
            self.assertFalse(self.engine.prepare_transcription())
        self.whisper.ensure_model.side_effect = None
        self.assertTrue(self.engine.prepare_transcription())

    def test_prepare_transcription_passes_cancel_through(self):
        from tts_mcp.engine import DownloadCancelled

        self.whisper.ensure_model.side_effect = DownloadCancelled("stop")
        with self.assertRaises(DownloadCancelled):
            self.engine.prepare_transcription()


if __name__ == "__main__":
    unittest.main()
