"""OmniVoice: PyTorch (app engine) vs audio.cpp GGUF (temporary diagnostic).

  omni_compare.py torch SRC OUT REF_WAV REF_TEXT
  omni_compare.py acpp BIN MODELS OUT REF_WAV REF_TEXT
  omni_compare.py score BIN MODELS OUT
"""

import base64
import json
import re
import resource
import subprocess
import sys
import time
from pathlib import Path

TEXTS = {
    "vi": "Xin chào, đây là bản thử giọng đọc của Volo AI. Hôm nay trời đẹp, mình đi uống cà phê nhé.",
    "en": "Hello, this is a voice test for Volo AI. The weather is nice today, so let's grab a coffee.",
}
INSTRUCT = "female, young adult, moderate pitch"


def emit(row):
    print(json.dumps(row, ensure_ascii=False), flush=True)


def peak_rss_gb():
    value = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return round(value / (1e9 if sys.platform == "darwin" else 1e6), 2)


def run_torch(src, out, ref_wav, ref_text):
    sys.path.insert(0, src)
    import numpy as np
    import soundfile as sf
    import torch

    from tts_mcp import engine as engine_module

    sys.path.insert(0, str(Path(__file__).parent))
    from omnivoice_prompt import read_prompt, write_tokens_file

    out = Path(out)
    e = engine_module.Engine()
    started = time.monotonic()
    model = e.model
    emit({"way": "torch", "step": "load", "s": round(time.monotonic() - started, 1),
          "device": engine_module._detect_device(), "peak_rss_gb": peak_rss_gb()})
    started = time.monotonic()
    prompt = model.create_voice_clone_prompt(ref_audio=ref_wav, ref_text=ref_text)
    prompt.save(str(out / "prompt.pt"))
    emit({"way": "torch", "step": "make_prompt", "s": round(time.monotonic() - started, 1)})
    loaded = torch.load(str(out / "prompt.pt"), weights_only=True)
    mine = read_prompt(out / "prompt.pt")
    same = bool(np.array_equal(loaded["ref_audio_tokens"].numpy(), mine.tokens)) and \
        loaded["ref_text"] == mine.ref_text and abs(loaded["ref_rms"] - mine.ref_rms) < 1e-6
    emit({"way": "torch", "step": "torch_free_reader_matches", "ok": same,
          "shape": list(mine.tokens.shape), "ref_text": mine.ref_text, "ref_rms": mine.ref_rms})
    write_tokens_file(mine, out / "prompt.tokens")
    for lang, text in TEXTS.items():
        for kind, kwargs in (("design", {"instruct": INSTRUCT}), ("clone", {"voice_clone_prompt": prompt})):
            torch.manual_seed(1234)
            started = time.monotonic()
            audio = e.generate(text=text, language=lang, num_step=32, **kwargs)
            seconds = time.monotonic() - started
            name = f"torch-{kind}-{lang}.wav"
            sf.write(str(out / name), np.asarray(audio, dtype=np.float32), engine_module.SAMPLE_RATE)
            emit({"way": "torch", "step": name, "s": round(seconds, 1),
                  "audio_s": round(len(audio) / engine_module.SAMPLE_RATE, 1), "peak_rss_gb": peak_rss_gb()})


def timed(command):
    wrapped = ["/usr/bin/time", "-l" if sys.platform == "darwin" else "-v", *command]
    started = time.monotonic()
    done = subprocess.run(wrapped, capture_output=True, text=True)
    seconds = time.monotonic() - started
    rss = None
    for line in done.stderr.splitlines():
        if sys.platform == "darwin" and "maximum resident set size" in line:
            rss = int(line.split()[0]) / 1e9
        if sys.platform != "darwin" and "Maximum resident set size" in line:
            rss = int(line.split()[-1]) * 1024 / 1e9
    return seconds, rss, done


def run_acpp(bin_dir, models, out, ref_wav, ref_text):
    cli = Path(bin_dir) / "audiocpp_cli"
    out = Path(out)
    backend = sys.argv[7] if len(sys.argv) > 7 else ("metal" if sys.platform == "darwin" else "cpu")
    tokens = out / "prompt.tokens"
    prompt_text = None
    if (out / "prompt.pt").is_file():
        sys.path.insert(0, str(Path(__file__).parent))
        from omnivoice_prompt import read_prompt

        saved = read_prompt(out / "prompt.pt")
        prompt_text, prompt_rms = saved.ref_text, saved.ref_rms
    for quant in ("q8_0", "f16"):
        model = Path(models) / "OmniVoice-GGUF" / f"omnivoice-{quant}.gguf"
        if not model.is_file():
            emit({"way": f"acpp-{quant}", "error": f"missing {model}"})
            continue
        for lang, text in TEXTS.items():
            variants = [("design", ["--instruct", INSTRUCT])]
            variants.append(("clone-audio", ["--voice-ref", ref_wav, "--reference-text", ref_text]))
            if prompt_text is not None:
                variants.append(("clone-saved", [
                    "--reference-text", prompt_text,
                    "--request-option", f"reference_tokens_file={tokens}",
                    "--request-option", f"reference_rms={prompt_rms}"]))
            for kind, extra in variants:
                name = f"acpp-{quant}-{backend}-{kind}-{lang}.wav"
                command = [str(cli), "--task", "tts", "--family", "omnivoice", "--model", str(model),
                           "--backend", backend, "--text", text, "--language", lang,
                           "--seed", "1234", "--out", str(out / name), *extra]
                seconds, rss, done = timed(command)
                emit({"way": f"acpp-{quant}", "step": name, "s": round(seconds, 1),
                      "peak_rss_gb": rss and round(rss, 2), "ok": done.returncode == 0,
                      "err": "\n".join(line for line in (done.stderr or "").splitlines()
                                        if "failed" in line or "error" in line.lower())[-500:] if done.returncode else ""})


def wer(ref, hyp):
    def words(text):
        return re.sub(r"[^\w\s]", " ", text.lower()).split()

    r, h = words(ref), words(hyp)
    d = list(range(len(h) + 1))
    for i, rw in enumerate(r, 1):
        prev, d[0] = d[0], i
        for j, hw in enumerate(h, 1):
            cur = min(d[j] + 1, d[j - 1] + 1, prev + (rw != hw))
            prev, d[j] = d[j], cur
    return f"{d[len(h)]}/{len(r)}"


def run_score(bin_dir, models, out):
    cli = Path(bin_dir) / "audiocpp_cli"
    whisper = Path(models) / "whisper-large-v3-turbo-GGUF" / "whisper-large-v3-turbo-q8_0.gguf"
    backend = "cpu"  # the paravirtual runner GPU lacks ops Whisper needs
    for wav in sorted(Path(out).glob("*.wav")):
        lang = wav.stem.rsplit("-", 1)[-1]
        text_out = wav.with_suffix(".txt")
        done = subprocess.run([str(cli), "--task", "asr", "--family", "crisperwhisper", "--model", str(whisper),
                               "--backend", backend, "--audio", str(wav), "--text-out", str(text_out),
                               "--request-option", "language=auto"], capture_output=True, text=True)
        heard = text_out.read_text(encoding="utf-8").strip() if text_out.is_file() else ""
        emit({"score": wav.name, "wer": wer(TEXTS[lang], heard), "heard": heard,
              "err": done.stderr[-200:] if done.returncode else ""})
    for wav in sorted(Path(out).glob("*.wav")):
        print(f"B64 {wav.name} {base64.b64encode(wav.read_bytes()).decode()}", flush=True)


if __name__ == "__main__":
    mode = sys.argv[1]
    if mode == "torch":
        run_torch(*sys.argv[2:6])
    elif mode == "acpp":
        run_acpp(*sys.argv[2:7])
    else:
        run_score(*sys.argv[2:5])
