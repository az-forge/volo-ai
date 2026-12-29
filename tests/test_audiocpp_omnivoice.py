import importlib.util
import io
import os
import sys
import tempfile
import textwrap
import unittest
import wave
import zipfile
from pathlib import Path
from unittest.mock import MagicMock, patch

import numpy as np

from tts_mcp import audiocpp_omnivoice as module
from tts_mcp.audiocpp_omnivoice import (
    AudioCppOmniVoice,
    AudioCppOmniVoiceError,
    decode_wav,
    request_options,
)
from tts_mcp.audiocpp_server import AudioCppServerError
from tts_mcp.omnivoice_prompt import (
    PromptFormatError,
    SavedPrompt,
    read_exported_tokens,
    read_prompt,
    write_prompt,
    write_tokens_file,
)

FAKE_CLI = textwrap.dedent(
    """\
    import os, sys
    if sys.argv[1:] == ["--list-loaders"]:
        print("registered_loaders=2")
        if os.environ.get("FAKE_NO_OMNIVOICE") != "1":
            print("omnivoice: tts (offline|streaming), clon (offline|streaming)")
        print("vieneu_v3_turbo: tts (offline|streaming)")
    """
)


def wav_bytes(rate=24000, width=2, samples=2400):
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(width)
        out.setframerate(rate)
        out.writeframes(b"\x00\x10" * samples if width == 2 else b"\x00" * 4 * samples)
    return buffer.getvalue()


class RequestMappingTests(unittest.TestCase):
    def test_options_map_names_and_types(self):
        options = request_options(
            language="vi",
            speed=1.25,
            num_step=16,
            duration=4.0,
            generation_config={
                "t_shift": 0.2,
                "guidance_scale": 3,
                "denoise": False,
                "audio_chunk_duration": 12.0,
                "pad_duration": 0.2,
                "fade_duration": 0.0,
            },
        )
        self.assertEqual(
            options,
            {
                "speed": "1.25",
                "num_inference_steps": "16",
                "language": "vi",
                "duration_sec": "4.0",
                "shift": "0.2",
                "guidance_scale": "3",
                "denoise": "false",
                "audio_chunk_duration_sec": "12.0",
                "pad_duration_sec": "0.2",
                "fade_duration_sec": "0.0",
            },
        )

    def test_decode_wav(self):
        samples = decode_wav(wav_bytes())
        self.assertEqual(samples.dtype, np.float32)
        self.assertEqual(len(samples), 2400)
        with self.assertRaises(AudioCppOmniVoiceError):
            decode_wav(wav_bytes(rate=48000))
        with self.assertRaises(AudioCppOmniVoiceError):
            decode_wav(b"not a wav")


class PromptFileTests(unittest.TestCase):
    def test_tokens_file_layout_is_frame_major(self):
        prompt = SavedPrompt(np.array([[1, 2, 3], [4, 5, 6]], dtype=np.int32), "xin chào", 0.05)
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "p.tokens"
            write_tokens_file(prompt, path)
            data = np.frombuffer(path.read_bytes(), dtype="<i4")
        self.assertEqual(list(data), [2, 3, 1, 4, 2, 5, 3, 6])

    def test_written_prompt_reads_back(self):
        prompt = SavedPrompt(np.arange(16, dtype=np.int32).reshape(8, 2), "Xin chào.", 0.031)
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "prompt.pt"
            write_prompt(prompt, path)
            loaded = read_prompt(path)
            with zipfile.ZipFile(path) as archive:
                names = sorted(archive.namelist())
        self.assertEqual(loaded.tokens.tolist(), prompt.tokens.tolist())
        self.assertEqual(loaded.ref_text, "Xin chào.")
        self.assertAlmostEqual(loaded.ref_rms, 0.031)
        self.assertEqual(
            names,
            ["archive/byteorder", "archive/data.pkl", "archive/data/0", "archive/version"],
        )

    def test_reads_tokens_exported_by_audio_cpp(self):
        import struct

        tokens = np.arange(24, dtype=np.int32).reshape(8, 3)
        body = struct.pack("<ii", 8, 3) + np.ascontiguousarray(tokens.T, "<i4").tobytes()
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "reference.tokens"
            path.write_bytes(body + struct.pack("<f", 0.25))
            exported = read_exported_tokens(path, "câu mẫu")
            self.assertEqual(exported.tokens.tolist(), tokens.tolist())
            self.assertEqual((exported.ref_text, exported.ref_rms), ("câu mẫu", 0.25))
            path.write_bytes(body)  # no RMS
            with self.assertRaises(PromptFormatError):
                read_exported_tokens(path, "x")

    def test_rejects_files_that_are_not_prompts(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "prompt.pt"
            path.write_bytes(b"plain text")
            with self.assertRaises(PromptFormatError):
                read_prompt(path)
            with zipfile.ZipFile(path, "w") as archive:
                archive.writestr("archive/data.pkl", b"cos\nsystem\n.")
            with self.assertRaises(PromptFormatError):
                read_prompt(path)

    @unittest.skipUnless(
        importlib.util.find_spec("torch") and hasattr(__import__("torch"), "arange"), "needs torch"
    )
    def test_reads_a_prompt_saved_by_torch(self):
        import torch

        tokens = torch.arange(24, dtype=torch.long).reshape(8, 3)
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "prompt.pt"
            torch.save({"ref_audio_tokens": tokens, "ref_text": "Hà Nội", "ref_rms": 0.12}, path)
            prompt = read_prompt(path)
            # And the other way: PyTorch loads what the app writes.
            written = Path(temp) / "written.pt"
            write_prompt(prompt, written)
            loaded = torch.load(written, weights_only=True)
        self.assertEqual(prompt.tokens.tolist(), tokens.tolist())
        self.assertEqual(prompt.ref_text, "Hà Nội")
        self.assertAlmostEqual(prompt.ref_rms, 0.12)
        self.assertTrue(torch.equal(loaded["ref_audio_tokens"], tokens))
        self.assertEqual(loaded["ref_text"], "Hà Nội")
        self.assertEqual(loaded["format_version"], 1)


@unittest.skipIf(os.name == "nt", "the fake CLI is a POSIX script")
class RunnerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.cli = self.root / "audiocpp-cli-x"
        self.cli.write_text(f"#!{sys.executable}\n" + FAKE_CLI, encoding="utf-8")
        self.cli.chmod(0o755)
        self.server = self.root / "audiocpp-server-x"
        self.server.write_text("#!/bin/sh\n", encoding="utf-8")
        self.server.chmod(0o755)
        self.runner = AudioCppOmniVoice(
            self.root / "models",
            lambda: self.cli,
            lambda _cli: self.server,
            lambda _cli: "cpu",
            lambda: 300.0,
        )
        env = patch.dict(os.environ, {}, clear=False)
        env.start()
        self.addCleanup(env.stop)
        os.environ.pop("FAKE_NO_OMNIVOICE", None)

    def write_model(self):
        path = self.runner.model_path
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("wb") as handle:
            handle.write(b"GGUF")
            handle.truncate(module.MODEL_BYTES)

    def test_needs_the_loader_the_server_and_the_model(self):
        self.assertIsNotNone(self.runner.binaries())
        self.assertFalse(self.runner.ready())
        self.write_model()
        self.assertTrue(self.runner.ready())
        os.environ["FAKE_NO_OMNIVOICE"] = "1"
        self.runner._loader_cache.clear()
        self.assertIsNone(self.runner.binaries())

    def test_saved_voice_is_sent_as_tokens(self):
        self.write_model()
        prompt = SavedPrompt(np.ones((8, 4), dtype=np.int32), "câu mẫu", 0.07)
        seen = {}

        def fake_request(path, payload):
            seen["path"] = path
            seen["payload"] = payload
            tokens = Path(payload["options"]["reference_tokens_file"])
            seen["tokens_size"] = tokens.stat().st_size
            return wav_bytes()

        server = MagicMock(request=fake_request)
        with (
            patch.object(self.runner, "_warm_server", return_value=server),
            patch("tts_mcp.omnivoice_prompt.read_prompt", return_value=prompt),
        ):
            audio = self.runner.synthesize(
                "Xin chào", options={"language": "vi"}, prompt_path=self.root / "prompt.pt"
            )
        self.assertEqual(len(audio), 2400)
        self.assertEqual(seen["path"], "/v1/audio/speech")
        options = seen["payload"]["options"]
        self.assertEqual(options["reference_text"], "câu mẫu")
        self.assertEqual(options["reference_rms"], "0.07")
        self.assertEqual(options["language"], "vi")
        self.assertEqual(seen["tokens_size"], 8 + 8 * 4 * 4)
        self.assertNotIn("instruct", options)

    def test_design_and_file_clone_payloads(self):
        self.write_model()
        payloads = []
        server = MagicMock(request=lambda _p, payload: payloads.append(payload) or wav_bytes())
        with patch.object(self.runner, "_warm_server", return_value=server):
            self.runner.synthesize("hi", options={}, instruct="female, young adult")
            self.runner.synthesize("hi", options={}, ref_wav=Path("ref.wav"), ref_text="hello")
        self.assertEqual(payloads[0]["options"], {"instruct": "female, young adult"})
        self.assertEqual(payloads[1]["options"], {"reference_text": "hello"})
        self.assertTrue(payloads[1]["voice_ref"].endswith("ref.wav"))

    def test_gpu_failure_retries_on_cpu_and_stays_there(self):
        self.write_model()
        backends = []

        def make_server(_cli, _server):
            backend = self.runner.backend(self.cli, self.server)
            backends.append(backend)
            server = MagicMock(backend=backend)
            if backend == "metal":
                server.request.side_effect = AudioCppServerError(
                    "audio.cpp server request failed: connection reset"
                )
            else:
                server.request.return_value = wav_bytes()
            return server

        self.runner._backend_for = lambda _cli: "metal"
        with patch.object(self.runner, "_warm_server", side_effect=make_server):
            self.runner.synthesize("hi", options={})
            self.runner.synthesize("hi", options={})
        self.assertEqual(backends, ["metal", "cpu", "cpu"])

    def test_request_errors_are_not_retried(self):
        self.write_model()
        server = MagicMock(backend="metal")
        server.request.side_effect = AudioCppServerError("audio.cpp server error 400: bad")
        with (
            patch.object(self.runner, "_warm_server", return_value=server),
            self.assertRaises(AudioCppOmniVoiceError),
        ):
            self.runner.synthesize("hi", options={})
        self.assertEqual(server.request.call_count, 1)

    def test_cpu_failure_is_an_error(self):
        self.write_model()
        server = MagicMock(backend="cpu")
        server.request.side_effect = AudioCppServerError("boom")
        with (
            patch.object(self.runner, "_warm_server", return_value=server),
            self.assertRaises(AudioCppOmniVoiceError),
        ):
            self.runner.synthesize("hi", options={})

    def test_encode_reference_exports_tokens(self):
        import struct

        self.write_model()
        seen = {}

        def fake_request(_path, payload):
            seen.update(payload)
            tokens = np.ones((4, 8), dtype=np.int32)
            Path(payload["options"]["export_reference_tokens_file"]).write_bytes(
                struct.pack("<ii", 8, 4) + tokens.tobytes() + struct.pack("<f", 0.06)
            )
            return wav_bytes()

        server = MagicMock(backend="cpu", request=fake_request)
        with patch.object(self.runner, "_warm_server", return_value=server):
            prompt = self.runner.encode_reference(self.root / "ref.wav", "câu mẫu.")
        self.assertEqual(prompt.tokens.shape, (8, 4))
        self.assertEqual(prompt.ref_text, "câu mẫu.")
        self.assertAlmostEqual(prompt.ref_rms, 0.06, places=6)
        self.assertEqual(seen["options"]["export_reference_only"], "true")
        self.assertEqual(seen["options"]["reference_text"], "câu mẫu.")
        self.assertTrue(seen["voice_ref"].endswith("ref.wav"))

    def test_missing_model_is_an_error(self):
        with self.assertRaises(AudioCppOmniVoiceError):
            self.runner.synthesize("hi", options={})


if __name__ == "__main__":
    unittest.main()
