"""Measure process RAM for one engine scenario (temporary diagnostic, do not merge).

usage: measure_ram.py SRC_DIR LABEL SCENARIO OUT_JSONL CLIP_WAV
"""

import json
import os
import sys
import threading
import time

src_dir, label, scenario, out_path, clip = sys.argv[1:6]
sys.path.insert(0, src_dir)

import psutil  # noqa: E402

proc = psutil.Process()
state = {"peak": proc.memory_info().rss, "run": True}


def sample():
    while state["run"]:
        rss = proc.memory_info().rss
        if rss > state["peak"]:
            state["peak"] = rss
        time.sleep(0.02)


threading.Thread(target=sample, daemon=True).start()
rows = []
t0 = time.monotonic()


def mark(step, **extra):
    rss = proc.memory_info().rss
    row = {
        "label": label,
        "scenario": scenario,
        "step": step,
        "rss_gb": round(rss / 1e9, 2),
        "peak_gb": round(max(state["peak"], rss) / 1e9, 2),
        "t": round(time.monotonic() - t0, 1),
        **extra,
    }
    try:
        import torch

        if torch.backends.mps.is_available():
            row["mps_driver_gb"] = round(torch.mps.driver_allocated_memory() / 1e9, 2)
    except Exception:
        pass
    rows.append(row)
    print(json.dumps(row), flush=True)
    state["peak"] = rss


import numpy as np  # noqa: E402

from tts_mcp import engine as engine_module  # noqa: E402
from tts_mcp.engine import Engine  # noqa: E402

e = Engine()
mark("start", device=engine_module._detect_device())

if scenario in ("tts", "both"):
    audio = e.generate(
        text="Hello, this is a short memory test for Volo AI speech.",
        language="en",
        num_step=16,
    )
    mark("tts")
    if not os.path.exists(clip):
        import soundfile as sf

        sf.write(clip, np.asarray(audio, dtype=np.float32), engine_module.SAMPLE_RATE)

if scenario in ("transcribe", "both"):
    import soundfile as sf
    import torch
    import torchaudio.functional as F

    wav, sr = sf.read(clip, dtype="float32")
    wav16 = F.resample(torch.from_numpy(wav), sr, 16000).numpy()
    result = e.transcribe_with_timestamps((wav16, 16000))
    mark("transcribe", text=str(result.get("text", ""))[:60])

wait = float(os.environ.get("DIAG_IDLE_WAIT", "0"))
if wait:
    time.sleep(wait)
    mark(f"idle_{int(wait)}s")

state["run"] = False
with open(out_path, "a", encoding="utf-8") as out:
    for row in rows:
        out.write(json.dumps(row) + "\n")
