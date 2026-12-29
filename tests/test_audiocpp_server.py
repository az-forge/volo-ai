import json
import os
import sys
import tempfile
import textwrap
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from tts_mcp.audiocpp_server import AudioCppServer, AudioCppServerError
from tts_mcp.desktop_vieneu import VieNeuProvider

FAKE_SERVER = textwrap.dedent(
    """\
    import json, os, sys, wave, io
    from http.server import BaseHTTPRequestHandler, HTTPServer
    from pathlib import Path

    config = json.loads(Path(sys.argv[sys.argv.index("--config") + 1]).read_text())
    log = Path(__file__).with_name("requests.jsonl")
    Path(__file__).with_name("server.pid").write_text(str(os.getpid()))

    def wav_bytes():
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as out:
            out.setnchannels(2)
            out.setsampwidth(2)
            out.setframerate(48000)
            out.writeframes(b"\\0\\0\\0\\0" * 480)
        return buffer.getvalue()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            self.send_response(200 if self.path == "/health" else 404)
            self.end_headers()
            self.wfile.write(b"{}")

        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            with log.open("a") as handle:
                handle.write(json.dumps({"path": self.path, "body": body, "config": config}) + "\\n")
            failing = os.environ.get("FAKE_AUDIOCPP_FAIL_BACKEND")
            if os.environ.get("FAKE_AUDIOCPP_FAIL") == "1" or failing == config["backend"]:
                self.send_response(500)
                self.end_headers()
                self.wfile.write(b"boom")
                return
            data = wav_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    HTTPServer((config["host"], config["port"]), Handler).serve_forever()
    """
)


def write_fake_server(directory: Path, name: str = "audiocpp_server") -> Path:
    script = directory / name
    script.write_text(f"#!{sys.executable}\n" + FAKE_SERVER, encoding="utf-8")
    script.chmod(0o755)
    return script


def logged_requests(directory: Path) -> list[dict]:
    log = directory / "requests.jsonl"
    if not log.is_file():
        return []
    return [json.loads(line) for line in log.read_text().splitlines()]


@unittest.skipIf(os.name == "nt", "the fake server is a POSIX script")
class AudioCppServerTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.binary = write_fake_server(self.root)
        self.server = AudioCppServer(
            self.binary,
            {"id": "vieneu", "family": "vieneu_v3_turbo", "path": "/m.gguf", "task": "tts"},
            "cpu",
            idle_seconds=lambda: 60.0,
            log_path=self.root / "server.log",
        )
        self.addCleanup(self.server.stop)

    def test_starts_once_and_reuses_the_process(self):
        first = self.server.request("/v1/audio/speech", {"input": "a"})
        process = self.server._process
        second = self.server.request("/v1/audio/speech", {"input": "b"})
        self.assertIs(self.server._process, process)
        self.assertTrue(first.startswith(b"RIFF") and second.startswith(b"RIFF"))
        requests = logged_requests(self.root)
        self.assertEqual([r["body"]["input"] for r in requests], ["a", "b"])
        self.assertEqual(requests[0]["body"]["model"], "vieneu")
        config = requests[0]["config"]
        self.assertEqual(config["host"], "127.0.0.1")
        self.assertEqual(config["backend"], "cpu")
        self.assertEqual(config["models"][0]["path"], "/m.gguf")

    def test_releases_after_idle_and_starts_again(self):
        self.server.request("/v1/audio/speech", {"input": "a"})
        self.assertFalse(self.server.release_if_idle(now=time.monotonic() + 10))
        self.assertTrue(self.server.release_if_idle(now=time.monotonic() + 61))
        self.assertFalse(self.server.running())
        self.server.request("/v1/audio/speech", {"input": "b"})
        self.assertTrue(self.server.running())

    def test_idle_release_disabled_with_zero(self):
        server = AudioCppServer(
            self.binary, {"id": "m"}, "cpu", idle_seconds=lambda: 0.0
        )
        self.addCleanup(server.stop)
        server.request("/v1/audio/speech", {"input": "a"})
        self.assertFalse(server.release_if_idle(now=time.monotonic() + 10_000))

    def test_http_error_is_reported(self):
        with patch.dict(os.environ, {"FAKE_AUDIOCPP_FAIL": "1"}):
            with self.assertRaises(AudioCppServerError) as caught:
                self.server.request("/v1/audio/speech", {"input": "a"})
        self.assertIn("500", str(caught.exception))

    def test_startup_failure_is_reported(self):
        broken = self.root / "broken_server"
        broken.write_text("#!/bin/sh\nexit 3\n")
        broken.chmod(0o755)
        server = AudioCppServer(broken, {"id": "m"}, "cpu", idle_seconds=lambda: 60.0)
        with self.assertRaises(AudioCppServerError):
            server.request("/v1/audio/speech", {"input": "a"})
        self.assertFalse(server.running())

    def test_stop_ends_the_server(self):
        self.server.request("/v1/audio/speech", {"input": "a"})
        process = self.server._process
        self.server.stop()
        self.assertIsNotNone(process.poll())


@unittest.skipIf(os.name == "nt", "POSIX watchdog")
class AudioCppServerWatchdogTests(unittest.TestCase):
    def test_server_stops_when_its_parent_is_killed(self):
        import signal
        import subprocess

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            binary = write_fake_server(root)
            src = Path(__file__).resolve().parents[1] / "src"
            parent = subprocess.Popen(
                [
                    sys.executable,
                    "-c",
                    "import sys, time; sys.path.insert(0, sys.argv[1]);"
                    "from pathlib import Path;"
                    "from tts_mcp.audiocpp_server import AudioCppServer;"
                    "s = AudioCppServer(Path(sys.argv[2]), {'id': 'm'}, 'cpu', idle_seconds=lambda: 600);"
                    "s.request('/v1/audio/speech', {'input': 'a'}); print('ready', flush=True);"
                    "time.sleep(600)",
                    str(src),
                    str(binary),
                ],
                stdout=subprocess.PIPE,
                text=True,
            )
            try:
                self.assertEqual(parent.stdout.readline().strip(), "ready")
                server_pid = int((root / "server.pid").read_text())
                os.kill(server_pid, 0)
                parent.send_signal(signal.SIGKILL)
                parent.wait(timeout=10)
                deadline = time.monotonic() + 15
                alive = True
                while time.monotonic() < deadline and alive:
                    try:
                        os.kill(server_pid, 0)
                        time.sleep(0.5)
                    except ProcessLookupError:
                        alive = False
                self.assertFalse(alive, "the server outlived its parent")
            finally:
                if parent.poll() is None:
                    parent.kill()


class VieNeuServerPathTests(unittest.TestCase):
    def test_server_found_beside_cli_and_can_be_turned_off(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            cli = root / "audiocpp-cli-x86_64-unknown-linux-gnu"
            cli.write_bytes(b"")
            self.assertIsNone(VieNeuProvider._audio_cpp_server_path(cli))
            server = root / "audiocpp-server-x86_64-unknown-linux-gnu"
            server.write_bytes(b"")
            with patch.dict(os.environ, {}, clear=False):
                os.environ.pop("TTS_MCP_AUDIOCPP_SERVER", None)
                os.environ.pop("TTS_MCP_AUDIOCPP_SERVER_PATH", None)
                self.assertEqual(VieNeuProvider._audio_cpp_server_path(cli), server)
            with patch.dict(os.environ, {"TTS_MCP_AUDIOCPP_SERVER": "0"}):
                self.assertIsNone(VieNeuProvider._audio_cpp_server_path(cli))
            dev_cli = root / "audiocpp_cli"
            dev_cli.write_bytes(b"")
            (root / "audiocpp_server").write_bytes(b"")
            with patch.dict(os.environ, {}, clear=False):
                os.environ.pop("TTS_MCP_AUDIOCPP_SERVER_PATH", None)
                os.environ.pop("TTS_MCP_AUDIOCPP_SERVER", None)
                self.assertEqual(
                    VieNeuProvider._audio_cpp_server_path(dev_cli), root / "audiocpp_server"
                )

    def test_payload_maps_voice_arguments_and_config(self):
        payload = VieNeuProvider._server_payload(
            "ph",
            [
                "--task", "tts", "--voice-ref", "/tmp/ref.wav",
                "--request-option", "speaker_embedding_file=/tmp/emb.txt",
            ],
            {"temperature": 0.5, "top_k": 10},
        )
        self.assertEqual(
            payload,
            {
                "input": "ph",
                "response_format": "wav",
                "voice_ref": "/tmp/ref.wav",
                "options": {
                    "speaker_embedding_file": "/tmp/emb.txt",
                    "temperature": 0.5,
                    "top_k": 10,
                },
            },
        )
