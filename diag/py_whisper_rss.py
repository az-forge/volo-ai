"""Current app path: transformers Whisper turbo, timed with peak RSS (temporary)."""
import json, re, sys, time, unicodedata
import numpy as np, psutil, soundfile as sf, torch
import torchaudio.functional as F
from transformers import pipeline

asr_dir, out_path, *clips = sys.argv[1:]
device = "mps" if torch.backends.mps.is_available() else "cpu"
dtype = torch.float16 if device == "mps" else torch.float32
proc = psutil.Process()
def words(t): return re.findall(r"\w+", unicodedata.normalize("NFC", t.lower()))
def wer(ref, hyp):
    r, h = words(ref), words(hyp); d = list(range(len(h) + 1))
    for i, rw in enumerate(r, 1):
        prev, d[0] = d[0], i
        for j, hw in enumerate(h, 1):
            cur = min(d[j] + 1, d[j - 1] + 1, prev + (rw != hw)); prev, d[j] = d[j], cur
    return d[len(h)], max(len(r), 1)
t0 = time.monotonic()
pipe = pipeline("automatic-speech-recognition", model=asr_dir, dtype=dtype, device=device)
load = time.monotonic() - t0
for spec in clips:
    clip, ref_file = spec.split("=", 1)
    ref = open(ref_file, encoding="utf-8").read().strip()
    wav, sr = sf.read(clip, dtype="float32")
    if wav.ndim > 1: wav = wav.mean(axis=1)
    wav16 = F.resample(torch.from_numpy(wav), sr, 16000).numpy()
    t = time.monotonic()
    with torch.inference_mode():
        text = pipe({"array": wav16, "sampling_rate": 16000}, return_timestamps=True)["text"].strip()
    e, n = wer(ref, text)
    row = {"bench": "asr", "clip": clip.rsplit("/", 1)[-1], "way": f"python_whisper_{device}",
           "s": round(time.monotonic() - t, 2), "load_s": round(load, 1),
           "rss_gb": round(proc.memory_info().rss / 1e9, 2),
           "mps_gb": round(torch.mps.driver_allocated_memory() / 1e9, 2) if device == "mps" else None,
           "wer": f"{e}/{n}", "text": text[:400]}
    print(json.dumps(row, ensure_ascii=False), flush=True)
    open(out_path, "a", encoding="utf-8").write(json.dumps(row, ensure_ascii=False) + "\n")
