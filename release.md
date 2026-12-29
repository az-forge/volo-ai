# Volo AI 0.4.0

## Highlights

- Volo AI no longer uses PyTorch. OmniVoice, Whisper and VieNeu-TTS now all run on the bundled audio.cpp engine, from compact Q8_0 models. On a 4-core Linux test machine, OmniVoice used about 1.8 GB of memory instead of about 7.4 GB. The OmniVoice download shrinks from about 4.5 GB to about 2.2 GB, and the optional NVIDIA add-on on Linux from 4.7 GB to 1.46 GB.
- After updating, Volo AI downloads the new OmniVoice and Whisper models (about 2.2 GB) once. Your saved voices keep working as they are, and the old model files stay on disk; you can delete the `omnivoice`, `whisper-large-v3-turbo` folders and `ready.json` inside the app's `models` folder to free about 4.5 GB.
- A new "Free memory when idle" setting in Settings chooses how long an unused model stays loaded: 1, 5, 15 or 30 minutes, or never. The default is 5 minutes.
- Video transcription detects the spoken language by itself, and VieNeu keeps its model loaded between renders, so the second render starts faster.
- On Macs, OmniVoice and Whisper use the GPU through Metal. If the GPU fails, they switch to the CPU for the rest of the session, which is slower. On Linux, the NVIDIA add-on now runs audio.cpp with CUDA.

## Known limitations

- This release has not been tried on a real Mac or a real NVIDIA card yet; it was tested on GitHub's Linux, Windows and virtual Mac machines. On the virtual Mac, the GPU failed and OmniVoice ran about 10 times slower on the CPU than the previous version. Please report how it runs on your machine.
- Voices cloned in this version are encoded by audio.cpp instead of PyTorch, so they can sound slightly different from a clone made in an earlier version from the same recording.
