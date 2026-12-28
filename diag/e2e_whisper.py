"""End-to-end: the app's AudioCppWhisper with a standalone patched CLI."""
import json
import sys
import time
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, sys.argv[1])  # app/src
from tts_mcp.audiocpp_whisper import AudioCppWhisper, WhisperPipe  # noqa: E402
from tts_mcp.transcribe import _transcript_and_srt  # noqa: E402

cli = Path(sys.argv[2])
models = Path(sys.argv[3])
whisper = AudioCppWhisper(models, lambda: cli, lambda _c: "cpu")
print("cli usable:", whisper.cli() is not None, flush=True)
events = []
started = time.monotonic()
whisper.ensure_model(events.append)
print("download", round(time.monotonic() - started, 1), "s, events", len(events),
      "first", events[:1], "last", events[-1:], flush=True)
print("ready:", whisper.ready(), flush=True)
for clip in sys.argv[4:]:
    with wave.open(clip) as w:
        rate = w.getframerate()
        pcm = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768
    started = time.monotonic()
    result = whisper.transcribe(pcm, rate, words=True)
    seconds = round(time.monotonic() - started, 2)
    transcript, srt = _transcript_and_srt(result, len(pcm) / rate)
    print(json.dumps({"clip": clip, "rate": rate, "s": seconds, "chunks": len(result["chunks"]),
                      "transcript": transcript}, ensure_ascii=False), flush=True)
    print(srt, flush=True)
pipe = WhisperPipe(whisper, lambda: (_ for _ in ()).throw(RuntimeError("fallback used")))
with wave.open(sys.argv[4]) as w:
    pcm = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768
    print("pipe:", pipe({"array": pcm.reshape(1, -1), "sampling_rate": w.getframerate()}), flush=True)
