"""End-to-end check of the torch-free engine on a runner (temporary diag).

Usage: e2e_omni.py OUT REF_WAV REF_TEXT
Env: TTS_MCP_DATA_DIR, TTS_MCP_AUDIOCPP_PATH set by the workflow.
"""

import json
import resource
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import soundfile as sf

out, ref_wav, ref_text = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
out.mkdir(parents=True, exist_ok=True)

from tts_mcp.engine import get_engine  # noqa: E402

engine = get_engine()
print("status before", engine.model_status(), flush=True)
t = time.time()
engine.ensure_model(on_progress=None)
print(f"ensure_model {time.time() - t:.0f}s", engine.model_status(), flush=True)
results = {}


def timed(name, fn):
    started = time.time()
    try:
        value = fn()
    except Exception as exc:  # noqa: BLE001
        results[name] = {"error": f"{type(exc).__name__}: {exc}"}
        print(name, "FAILED", exc, flush=True)
        return None
    results[name] = {"seconds": round(time.time() - started, 1)}
    print(name, results[name], flush=True)
    return value


def server_rss():
    try:
        output = subprocess.run(
            ["ps", "-C", "audiocpp_server", "-o", "rss="], capture_output=True, text=True
        ).stdout.split()
        return max(int(v) for v in output) // 1024 if output else None
    except Exception:  # noqa: BLE001
        return None


TEXT_VI = "Xin chào, đây là giọng nói được tạo hoàn toàn bằng audio.cpp, không cần PyTorch."
TEXT_EN = "Hello, this voice was rendered by audio.cpp without PyTorch."

timed("save_voice_with_text", lambda: engine.save_voice("linh", ref_wav, ref_text, "vi"))
timed("save_voice_auto_text", lambda: engine.save_voice("linh_auto", ref_wav, None, "vi"))
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", ref_wav, str(out / "ref.mp3")], check=True)

profile = engine.load_voice_profile("linh")
for name, kwargs in {
    "saved_vi": dict(text=TEXT_VI, voice_clone_prompt=profile["prompt"], language="vi"),
    "saved_auto_vi": dict(
        text=TEXT_VI, voice_clone_prompt=engine.load_voice_profile("linh_auto")["prompt"], language="vi"
    ),
    "normalize_vi": dict(text="Tôi có 25 con mèo.", language="vi", normalize_text=True),
    "pad_fade_vi": dict(
        text=TEXT_VI,
        voice_clone_prompt=profile["prompt"],
        language="vi",
        generation_config={"pad_duration": 0.5, "fade_duration": 0.0},
    ),
}.items():
    audio = timed(name, lambda kwargs=kwargs: engine.generate(num_step=16, **kwargs))
    if audio is not None:
        sf.write(str(out / f"{name}.wav"), audio, 24000)
        results[name]["duration"] = round(len(audio) / 24000, 2)
        loud = np.flatnonzero(np.abs(audio) > 0.02)
        results[name]["first_sound_ms"] = int(loud[0] / 24) if loud.size else None
        results[name]["first_300ms_rms"] = float(np.sqrt(np.mean(audio[loud[0]:loud[0] + 7200] ** 2))) if loud.size else None
        results[name]["server_rss_mb"] = server_rss()
        heard = engine.transcribe_with_timestamps((audio.astype(np.float32), 24000))["text"]
        results[name]["heard"] = heard
        print("  heard:", heard, flush=True)

results["sidecar_peak_rss_mb"] = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024
(out / "results.json").write_text(json.dumps(results, ensure_ascii=False, indent=2))
print(json.dumps(results, ensure_ascii=False, indent=2))
