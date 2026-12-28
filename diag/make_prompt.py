"""Save an OmniVoice prompt with the app engine, then export it torch-free."""
import json
import sys
from pathlib import Path

src, out, ref_wav, ref_text = sys.argv[1:5]
sys.path.insert(0, src)
from tts_mcp import engine as engine_module  # noqa: E402

sys.path.insert(0, str(Path(__file__).parent))
from omnivoice_prompt import read_prompt, write_tokens_file  # noqa: E402

model = engine_module.Engine().model
prompt = model.create_voice_clone_prompt(ref_audio=ref_wav, ref_text=ref_text)
prompt.save(str(Path(out) / "prompt.pt"))
saved = read_prompt(Path(out) / "prompt.pt")
write_tokens_file(saved, Path(out) / "prompt.tokens")
Path(out, "prompt.json").write_text(json.dumps({"ref_text": saved.ref_text, "ref_rms": saved.ref_rms}, ensure_ascii=False))
print("prompt", saved.tokens.shape, saved.ref_rms, flush=True)
