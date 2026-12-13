# Volo AI 0.3.1

## Highlights

- OmniVoice speech, voice cloning and video transcription with the local Whisper model work again. Version 0.3.0 shipped without a data file that the `kernels` library reads at startup, so all three failed with "Cannot load dependency data, is `kernels` correctly installed?" or "The local transcription could not be completed." on Windows, macOS and Linux. VieNeu-TTS was not affected.
- When a transcription fails, the error message now names the underlying reason, and local diagnostics record what caused it.
- Each release build now checks that its packaged engine can load OmniVoice and Whisper before it ships.
