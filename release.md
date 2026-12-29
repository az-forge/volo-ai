# Volo AI 0.4.1

## Highlights

- Model downloads now show their progress. Downloading OmniVoice shows one bar for both of its model files with the percent and size (for example "42% · 960 / 2,179 MB"), in Settings → Model and on the Engine card in the sidebar, even while VieNeu-TTS is the selected provider. In 0.4.0 the bar and any download error only appeared for the selected provider, so the OmniVoice download looked stuck when VieNeu was selected.
- If an OmniVoice or VieNeu download fails, its error now shows on that provider's card in Settings.
- Settings now shows the selected provider's own status at the top, so it no longer says "VieNeu-TTS · UNAVAILABLE" while VieNeu is active.
- Buttons, chips, toggles and text render at their designed size and weight again, and long values are cut short instead of wrapping onto two lines.
- In Voice profiles, the search box has its own row, the filters read "All types" and "All languages", and "Listen" matches "Use voice".

If you are updating from 0.3.x, the 0.4.0 changes below apply too.

## From 0.4.0

- Volo AI no longer uses PyTorch. OmniVoice, Whisper and VieNeu-TTS now all run on the bundled audio.cpp engine, from compact Q8_0 models. On a 4-core Linux test machine, OmniVoice used about 1.8 GB of memory instead of about 7.4 GB. The OmniVoice download shrinks from about 4.5 GB to about 2.2 GB, and the optional NVIDIA add-on on Linux from 4.7 GB to 1.46 GB.
- After updating, Volo AI downloads the new OmniVoice and Whisper models (about 2.2 GB) once. Your saved voices keep working as they are, and the old model files stay on disk; you can delete the `omnivoice`, `whisper-large-v3-turbo` folders and `ready.json` inside the app's `models` folder to free about 4.5 GB.
- A new "Free memory when idle" setting in Settings chooses how long an unused model stays loaded: 1, 5, 15 or 30 minutes, or never. The default is 5 minutes.
- Video transcription detects the spoken language by itself, and VieNeu keeps its model loaded between renders, so the second render starts faster.
- On Macs, OmniVoice and Whisper use the GPU through Metal. If the GPU fails, they switch to the CPU for the rest of the session, which is slower. On Linux, the NVIDIA add-on now runs audio.cpp with CUDA.

## Known limitations (since 0.4.0)

- Volo AI 0.4 has had little testing on real Macs and none on a real NVIDIA card; it was mostly tested on GitHub's Linux, Windows and virtual Mac machines. On the virtual Mac, the GPU failed and OmniVoice ran about 10 times slower on the CPU than the previous version. Please report how it runs on your machine.
- Voices cloned in this version are encoded by audio.cpp instead of PyTorch, so they can sound slightly different from a clone made in an earlier version from the same recording.
