"""Warm audio.cpp server timings for OmniVoice (temporary diagnostic).

usage: omni_speed.py LABEL SERVER_BIN MODEL BACKEND PROMPT_TOKENS REF_TEXT REF_RMS OUT_DIR
"""

import json
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

import psutil

label, server, model, backend, tokens, ref_text, ref_rms, out_dir = sys.argv[1:9]
TEXTS = {
    "vi": "Xin chào, đây là bản thử giọng đọc của Volo AI. Hôm nay trời đẹp, mình đi uống cà phê nhé.",
    "en": "Hello, this is a voice test for Volo AI. The weather is nice today, so let's grab a coffee.",
}


def emit(row):
    print(json.dumps({"label": label, "backend": backend, **row}, ensure_ascii=False), flush=True)


with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
config = Path(tempfile.mkdtemp()) / "server.json"
config.write_text(json.dumps({
    "host": "127.0.0.1", "port": port, "backend": backend,
    "models": [{"id": "omni", "family": "omnivoice", "path": model, "task": "tts", "mode": "offline"}],
}))
started = time.monotonic()
proc = subprocess.Popen([server, "--config", str(config)], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
process = psutil.Process(proc.pid)
peak = 0
try:
    while True:
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=2).read()
            break
        except Exception:
            if proc.poll() is not None:
                emit({"error": "server exited", "stderr": proc.stderr.read().decode()[-800:]})
                sys.exit(0)
            time.sleep(0.5)
    emit({"step": "server_ready", "s": round(time.monotonic() - started, 1)})

    def speak(options, text, name):
        global peak
        body = json.dumps({"model": "omni", "input": text, "response_format": "wav", "options": options}).encode()
        request = urllib.request.Request(f"http://127.0.0.1:{port}/v1/audio/speech", data=body,
                                         headers={"Content-Type": "application/json"})
        t0 = time.monotonic()
        try:
            data = urllib.request.urlopen(request, timeout=900).read()
        except Exception as exc:  # noqa: BLE001
            emit({"step": name, "error": str(exc)[:300]})
            return
        seconds = time.monotonic() - t0
        peak = max(peak, process.memory_info().rss)
        Path(out_dir, f"{label}-{backend}-{name}.wav").write_bytes(data)
        emit({"step": name, "s": round(seconds, 1), "rss_gb": round(process.memory_info().rss / 1e9, 2)})

    for lang, text in TEXTS.items():
        speak({"language": lang, "instruct": "female, young adult, moderate pitch", "seed": "1234"}, text, f"design-{lang}")
        speak({"language": lang, "reference_text": ref_text, "reference_tokens_file": tokens,
               "reference_rms": ref_rms, "seed": "1234"}, text, f"clone-saved-{lang}")
    # A repeat shows the warm cost once graphs exist.
    speak({"language": "vi", "reference_text": ref_text, "reference_tokens_file": tokens,
           "reference_rms": ref_rms, "seed": "1234"}, TEXTS["vi"], "clone-saved-vi-again")
    emit({"step": "peak", "rss_gb": round(peak / 1e9, 2)})
finally:
    proc.terminate()
    proc.wait(timeout=30)
