"""Temporary diagnostic: run the app's Whisper path on real models, print the real error."""
import sys, time, traceback
import soundfile as sf
from tts_mcp.engine import Engine

engine = Engine()
t = time.time()
engine.ensure_model()
print("ensure_model", round(time.time() - t, 1), "s", engine.model_status(), flush=True)
for path in sys.argv[1:]:
    wav, sr = sf.read(path, dtype="float32")
    print(f"== {path}: {len(wav)/sr:.1f}s sr={sr} shape={wav.shape}", flush=True)
    t = time.time()
    try:
        result = engine.transcribe_with_timestamps((wav, sr))
        print("OK", round(time.time() - t, 1), "s", repr(result)[:600], flush=True)
    except Exception:
        print("FAILED", round(time.time() - t, 1), "s", flush=True)
        traceback.print_exc()
