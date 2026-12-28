"""audio.cpp CLI vs warm server for VieNeu, and ASR options (temporary diagnostic).

usage: acpp_bench.py vieneu BIN_DIR MODELS_ROOT BACKEND OUT_JSONL
       acpp_bench.py asr BIN_DIR MODELS_ROOT BACKEND OUT_JSONL CLIP=REF ...
"""

import json
import os
import re
import socket
import subprocess
import sys
import tempfile
import time
import unicodedata
import urllib.request
from pathlib import Path

mode, bin_dir, models_root, backend, out_path, *rest = sys.argv[1:]
bin_dir = Path(bin_dir).resolve()
models_root = Path(models_root).resolve()
exe = ".exe" if os.name == "nt" else ""
cli = bin_dir / f"audiocpp_cli{exe}"
server = bin_dir / f"audiocpp_server{exe}"


def emit(row):
    print(json.dumps(row, ensure_ascii=False), flush=True)
    with open(out_path, "a", encoding="utf-8") as out:
        out.write(json.dumps(row, ensure_ascii=False) + "\n")


def peak_rss_run(command):
    """Run a command and return (seconds, peak RSS GB, completed)."""
    if sys.platform == "darwin":
        wrapped = ["/usr/bin/time", "-l", *command]
    else:
        wrapped = ["/usr/bin/time", "-v", *command]
    started = time.monotonic()
    completed = subprocess.run(wrapped, capture_output=True, text=True)
    seconds = time.monotonic() - started
    rss = None
    for line in completed.stderr.splitlines():
        if sys.platform == "darwin" and "maximum resident set size" in line:
            rss = int(line.split()[0]) / 1e9
        if sys.platform != "darwin" and "Maximum resident set size" in line:
            rss = int(line.split()[-1]) * 1024 / 1e9
    return seconds, rss, completed


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def rss_of(pid):
    try:
        import psutil

        return round(psutil.Process(pid).memory_info().rss / 1e9, 2)
    except Exception:
        return None


def start_server(models, port):
    config = {
        "host": "127.0.0.1",
        "port": port,
        "backend": backend,
        "models": models,
    }
    cfg = Path(tempfile.mkdtemp()) / "server.json"
    cfg.write_text(json.dumps(config), encoding="utf-8")
    started = time.monotonic()
    proc = subprocess.Popen(
        [str(server), "--config", str(cfg)],
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    for _ in range(600):
        if proc.poll() is not None:
            raise RuntimeError("server exited: " + proc.stdout.read()[-3000:])
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=1) as r:
                if r.status == 200:
                    break
        except Exception:
            time.sleep(0.5)
    return proc, time.monotonic() - started


def post(port, path, payload, timeout=600):
    data = json.dumps(payload).encode()
    req = urllib.request.Request(
        f"http://127.0.0.1:{port}{path}", data=data, headers={"Content-Type": "application/json"}
    )
    started = time.monotonic()
    with urllib.request.urlopen(req, timeout=timeout) as r:
        body = r.read()
        ctype = r.headers.get("Content-Type", "")
    return time.monotonic() - started, body, ctype


if mode == "vieneu":
    from vieneu_utils.phonemize_text import phonemize_text_with_emotions

    model = models_root / "VieNeu-TTS-v3-Turbo-GGUF" / "vieneu-v3-turbo-q8_0.gguf"
    voice_dir = next((models_root / "VieNeu-TTS-v3-Turbo-GGUF" / "voices").glob("*/ref_codes.txt")).parent
    texts = [
        "Xin chào, đây là bản thử giọng đọc.",
        "Hôm nay trời đẹp, mình đi uống cà phê nhé.",
        "Volo AI giúp bạn chuyển văn bản thành giọng nói tự nhiên ngay trên máy tính của mình.",
    ]
    phonemes = [phonemize_text_with_emotions(t) for t in texts]
    opts = {
        "reference_codes_file": str(voice_dir / "ref_codes.txt"),
        "speaker_embedding_file": str(voice_dir / "speaker.emb.txt"),
    }
    work = Path(tempfile.mkdtemp())
    for i, ph in enumerate(phonemes):
        out = work / f"cli_{i}.wav"
        command = [
            str(cli), "--task", "tts", "--family", "vieneu_v3_turbo", "--model", str(model),
            "--backend", backend, "--text", ph,
            "--request-option", f"reference_codes_file={opts['reference_codes_file']}",
            "--request-option", f"speaker_embedding_file={opts['speaker_embedding_file']}",
            "--out", str(out),
        ]
        seconds, rss, done = peak_rss_run(command)
        emit({"bench": "vieneu", "way": "cli", "i": i, "s": round(seconds, 2),
              "peak_rss_gb": rss and round(rss, 2), "ok": done.returncode == 0 and out.is_file(),
              "err": done.stderr[-400:] if done.returncode else ""})
    port = free_port()
    proc, boot = start_server(
        [{"id": "vieneu", "family": "vieneu_v3_turbo", "path": str(model), "task": "tts", "mode": "offline"}],
        port,
    )
    emit({"bench": "vieneu", "way": "server_boot", "s": round(boot, 2), "rss_gb": rss_of(proc.pid)})
    try:
        for i, ph in enumerate(phonemes):
            seconds, body, ctype = post(port, "/v1/audio/speech", {
                "model": "vieneu", "input": ph, "response_format": "wav", "options": opts,
            })
            (work / f"server_{i}.wav").write_bytes(body)
            emit({"bench": "vieneu", "way": "server", "i": i, "s": round(seconds, 2),
                  "bytes": len(body), "ctype": ctype, "rss_gb": rss_of(proc.pid)})
    except Exception as exc:
        emit({"bench": "vieneu", "way": "server", "error": repr(exc)[:800]})
    finally:
        proc.terminate()
        try:
            out_log = proc.communicate(timeout=20)[0]
        except Exception:
            proc.kill()
            out_log = ""
        print(out_log[-3000:])

if mode == "asr":
    def words(text):
        return re.findall(r"\w+", unicodedata.normalize("NFC", text.lower()))

    def wer(ref, hyp):
        r, h = words(ref), words(hyp)
        d = list(range(len(h) + 1))
        for i, rw in enumerate(r, 1):
            prev, d[0] = d[0], i
            for j, hw in enumerate(h, 1):
                cur = min(d[j] + 1, d[j - 1] + 1, prev + (rw != hw))
                prev, d[j] = d[j], cur
        return d[len(h)], max(len(r), 1)

    candidates = [
        ("whisper_q8_vi", "crisperwhisper",
         models_root / "whisper-large-v3-turbo-GGUF" / "whisper-large-v3-turbo-q8_0.gguf", ["language=vi"]),
        ("whisper_q8_detect", "crisperwhisper",
         models_root / "whisper-large-v3-turbo-GGUF" / "whisper-large-v3-turbo-q8_0.gguf", ["language=auto"]),
        ("whisper_q8_detect_words", "crisperwhisper",
         models_root / "whisper-large-v3-turbo-GGUF" / "whisper-large-v3-turbo-q8_0.gguf", ["language=auto", "words"]),
        ("whisper_q8_en", "crisperwhisper",
         models_root / "whisper-large-v3-turbo-GGUF" / "whisper-large-v3-turbo-q8_0.gguf", ["language=en"]),
    ]
    for spec in rest:
        clip, ref_file = spec.split("=", 1)
        ref = Path(ref_file).read_text(encoding="utf-8").strip()
        for name, family, model, options in candidates:
            if not model.is_file():
                emit({"bench": "asr", "clip": Path(clip).name, "way": name, "error": f"missing {model}"})
                continue
            text_out = Path(tempfile.mkdtemp()) / "t.txt"
            command = [str(cli), "--task", "asr", "--family", family, "--model", str(model),
                       "--backend", backend, "--audio", clip, "--text-out", str(text_out), "--log"]
            words_out = text_out.with_name("w.json")
            for option in options:
                if option == "words":
                    command += ["--words-out", str(words_out)]
                    continue
                command += ["--request-option", option]
            seconds, rss, done = peak_rss_run(command)
            text = text_out.read_text(encoding="utf-8").strip() if text_out.is_file() else ""
            errors, total = wer(ref, text)
            detected = re.findall(r"detected_language=(\w+)", done.stdout + done.stderr)
            emit({"bench": "asr", "detected": detected[-1] if detected else None, "clip": Path(clip).name, "way": name, "s": round(seconds, 2),
                  "peak_rss_gb": rss and round(rss, 2), "wer": f"{errors}/{total}", "text": text[:400],
                  "words": words_out.read_text(encoding="utf-8")[:600] if words_out.is_file() else None,
                  "err": done.stderr[-300:] if done.returncode else ""})
