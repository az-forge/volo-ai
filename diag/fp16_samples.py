"""Render the same sentences with OmniVoice in fp32 and fp16 (temporary diagnostic).

usage: fp16_samples.py SRC_DIR DTYPE OUT_DIR
"""

import json
import sys
import time

src_dir, dtype_name, out_dir = sys.argv[1:4]
sys.path.insert(0, src_dir)

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
import torch  # noqa: E402

from tts_mcp import engine as engine_module  # noqa: E402

dtype = {"fp32": torch.float32, "fp16": torch.float16}[dtype_name]
engine_module._get_dtype = lambda: dtype
e = engine_module.Engine()
sentences = {
    "vi": "Xin chào, đây là bản thử giọng đọc của Volo AI. Hôm nay trời đẹp, mình đi uống cà phê nhé.",
    "en": "Hello, this is a voice test for Volo AI. The weather is nice today, so let's grab a coffee.",
}
for lang, text in sentences.items():
    torch.manual_seed(1234)
    started = time.monotonic()
    audio = e.generate(text=text, language=lang, num_step=32)
    seconds = time.monotonic() - started
    path = f"{out_dir}/omnivoice-{lang}-{dtype_name}.wav"
    sf.write(path, np.asarray(audio, dtype=np.float32), engine_module.SAMPLE_RATE)
    info = {
        "file": path.rsplit("/", 1)[-1],
        "device": engine_module._detect_device(),
        "dtype": dtype_name,
        "render_s": round(seconds, 1),
        "audio_s": round(len(audio) / engine_module.SAMPLE_RATE, 1),
        "mps_gb": round(torch.mps.driver_allocated_memory() / 1e9, 2)
        if torch.backends.mps.is_available()
        else None,
        "nan": bool(np.isnan(np.asarray(audio)).any()),
    }
    print(json.dumps(info), flush=True)
