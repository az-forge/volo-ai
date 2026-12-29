"""Compare the prompt.pt audio.cpp saved with what PyTorch OmniVoice makes (temporary diag).

Usage: compare_saved.py SRC PROMPT_PT REF_WAV REF_TEXT
"""
import sys

import numpy as np
import torch

src, saved_path, ref_wav, ref_text = sys.argv[1:5]
sys.path.insert(0, src)
from tts_mcp.omnivoice_prompt import read_prompt  # noqa: E402

loaded = torch.load(saved_path, weights_only=True)
print("torch.load ok:", type(loaded["ref_audio_tokens"]), tuple(loaded["ref_audio_tokens"].shape),
      repr(loaded["ref_text"]), loaded["ref_rms"])
from omnivoice import OmniVoice, VoiceClonePrompt  # noqa: E402

prompt = VoiceClonePrompt.load(saved_path)
print("VoiceClonePrompt.load ok:", tuple(prompt.ref_audio_tokens.shape))
model = OmniVoice.from_pretrained("k2-fsa/OmniVoice", device_map="cpu", dtype=torch.float32)
reference = model.create_voice_clone_prompt(ref_audio=ref_wav, ref_text=ref_text)
mine = read_prompt(saved_path)
theirs = reference.ref_audio_tokens.cpu().numpy()
print("torch shape", theirs.shape, "audio.cpp shape", mine.tokens.shape)
frames = min(theirs.shape[1], mine.tokens.shape[1])
same = (theirs[:, :frames] == mine.tokens[:, :frames]).mean()
print(f"token agreement over {frames} frames: {same:.4f}")
print("per codebook:", np.round((theirs[:, :frames] == mine.tokens[:, :frames]).mean(axis=1), 3).tolist())
print("ref_text torch", repr(reference.ref_text), "audio.cpp", repr(mine.ref_text))
print("ref_rms torch", reference.ref_rms, "audio.cpp", mine.ref_rms)
