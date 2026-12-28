"""Transcribe Vietnamese clips with Whisper in fp32 and fp16 and compare (temporary).

usage: whisper_dtype.py ASR_DIR OUT_DIR CLIP=REFERENCE_TEXT_FILE ...
"""

import json
import re
import sys
import time
import unicodedata

import numpy as np
import soundfile as sf
import torch
import torchaudio.functional as F
from transformers import pipeline

asr_dir, out_dir, *clips = sys.argv[1:]
device = "mps" if torch.backends.mps.is_available() else "cpu"


def words(text):
    text = unicodedata.normalize("NFC", text.lower())
    return re.findall(r"\w+", text)


def wer(ref, hyp):
    r, h = words(ref), words(hyp)
    d = list(range(len(h) + 1))
    for i, rw in enumerate(r, 1):
        prev, d[0] = d[0], i
        for j, hw in enumerate(h, 1):
            cur = min(d[j] + 1, d[j - 1] + 1, prev + (rw != hw))
            prev, d[j] = d[j], cur
    return d[len(h)], max(len(r), 1)


results = {}
for name, dtype in (("fp32", torch.float32), ("fp16", torch.float16)):
    pipe = pipeline("automatic-speech-recognition", model=asr_dir, dtype=dtype, device=device)
    for spec in clips:
        clip, ref_file = spec.split("=", 1)
        wav, sr = sf.read(clip, dtype="float32")
        if wav.ndim > 1:
            wav = wav.mean(axis=1)
        wav16 = F.resample(torch.from_numpy(wav), sr, 16000).numpy()
        started = time.monotonic()
        with torch.inference_mode():
            text = pipe({"array": wav16, "sampling_rate": 16000}, return_timestamps=True)["text"]
        results.setdefault(clip, {})[name] = {"text": text.strip(), "s": round(time.monotonic() - started, 1)}
    del pipe
    if device == "mps":
        torch.mps.empty_cache()

report = []
for spec in clips:
    clip, ref_file = spec.split("=", 1)
    ref = open(ref_file, encoding="utf-8").read().strip()
    row = {"clip": clip.rsplit("/", 1)[-1], "device": device, "reference": ref}
    for name in ("fp32", "fp16"):
        errors, total = wer(ref, results[clip][name]["text"])
        row[name] = {**results[clip][name], "word_errors_vs_reference": errors, "reference_words": total}
    errors, total = wer(results[clip]["fp32"]["text"], results[clip]["fp16"]["text"])
    row["fp16_vs_fp32_word_diffs"] = errors
    report.append(row)
    print(json.dumps(row, ensure_ascii=False), flush=True)
with open(f"{out_dir}/whisper-fp16-vs-fp32.json", "w", encoding="utf-8") as out:
    json.dump(report, out, ensure_ascii=False, indent=2)
