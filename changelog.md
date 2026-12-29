# Changelog

## v0.4.1

### Highlights

- Model downloads now show their progress. Downloading OmniVoice shows one bar for both of its model files with the percent and size (for example "42% · 960 / 2,179 MB"), in Settings → Model and on the Engine card in the sidebar, even while VieNeu-TTS is the selected provider. In 0.4.0 the bar and any download error only appeared for the selected provider, so the OmniVoice download looked stuck when VieNeu was selected.
- If an OmniVoice or VieNeu download fails, its error now shows on that provider's card in Settings.
- Settings now shows the selected provider's own status at the top, so it no longer says "VieNeu-TTS · UNAVAILABLE" while VieNeu is active.
- Buttons, chips, toggles and text render at their designed size and weight again, and long values are cut short instead of wrapping onto two lines.
- In Voice profiles, the search box has its own row, the filters read "All types" and "All languages", and "Listen" matches "Use voice".

## v0.4.0

### Highlights

- Volo AI no longer uses PyTorch. OmniVoice, Whisper and VieNeu-TTS now all run on the bundled audio.cpp engine, from compact Q8_0 models. On a 4-core Linux test machine, OmniVoice used about 1.8 GB of memory instead of about 7.4 GB. The OmniVoice download shrinks from about 4.5 GB to about 2.2 GB, and the optional NVIDIA add-on on Linux from 4.7 GB to 1.46 GB.
- After updating, Volo AI downloads the new OmniVoice and Whisper models (about 2.2 GB) once. Your saved voices keep working as they are, and the old model files stay on disk; you can delete the `omnivoice`, `whisper-large-v3-turbo` folders and `ready.json` inside the app's `models` folder to free about 4.5 GB.
- A new "Free memory when idle" setting in Settings chooses how long an unused model stays loaded: 1, 5, 15 or 30 minutes, or never. The default is 5 minutes.
- Video transcription detects the spoken language by itself, and VieNeu keeps its model loaded between renders, so the second render starts faster.
- On Macs, OmniVoice and Whisper use the GPU through Metal. If the GPU fails, they switch to the CPU for the rest of the session, which is slower. On Linux, the NVIDIA add-on now runs audio.cpp with CUDA.

### Known limitations

- This release has not been tried on a real Mac or a real NVIDIA card yet; it was tested on GitHub's Linux, Windows and virtual Mac machines. On the virtual Mac, the GPU failed and OmniVoice ran about 10 times slower on the CPU than the previous version. Please report how it runs on your machine.
- Voices cloned in this version are encoded by audio.cpp instead of PyTorch, so they can sound slightly different from a clone made in an earlier version from the same recording.

## v0.3.4

### Highlights

- An MCP server set up from Volo AI's Settings → MCP command now finds the audio.cpp engine bundled with the installed app, so VieNeu no longer fails with "audio.cpp CLI is missing" on macOS, Windows or Linux. The server looks in the standard install locations, then `PATH`; the Linux AppImage has no fixed location, so set `TTS_MCP_AUDIOCPP_PATH` there. When the engine still can't be found, the error now names the path it checked. Update the Python environment that runs `tts mcp` to pick this up.

## v0.3.3

### Highlights

- With VieNeu selected, a row of emotion cues above the script lets you copy 😂 Laugh, 😮‍💨 Sigh or 🗣️ Clear throat and paste it where you want it. VieNeu reads each emoji as its laugh, sigh or throat-clear cue, while the script, copied text and session takes keep the emoji. The cues are experimental, and VieNeu may sometimes ignore one. OmniVoice is unchanged.
- The one-line install commands now show which step they are on and a progress bar while the installer downloads.

## v0.3.2

### Highlights

- When a newer release is out, a card above the engine status in the sidebar shows it with an Update now button and download progress. The card stays after the banner at the top of the window is dismissed.
- Volo AI now checks for a new release each time it opens and every 6 hours while it runs, instead of at most once a day at startup, so a release published during the day reaches you the same day.
- A Support Volo AI link to the project's Ko-fi page now sits in the sidebar under the theme switch.

## v0.3.1

### Highlights

- OmniVoice speech, voice cloning and video transcription with the local Whisper model work again. Version 0.3.0 shipped without a data file that the `kernels` library reads at startup, so all three failed with "Cannot load dependency data, is `kernels` correctly installed?" or "The local transcription could not be completed." on Windows, macOS and Linux. VieNeu-TTS was not affected.
- When a transcription fails, the error message now names the underlying reason, and local diagnostics record what caused it.
- Each release build now checks that its packaged engine can load OmniVoice and Whisper before it ships.

## v0.3.0

### Highlights

- Audio History is now paginated into numbered pages of 20 entries, with direct page links, previous/next controls, and the total entry count.
- Logs can be opened from the first-run setup screen before providers are ready, and a report exported while the engine is offline is saved as a frontend-only report marked incomplete.
- Exported diagnostics now include failed-request context — request ID, provider, setup stage or asset, elapsed time, and sanitized stack details — while still redacting home paths and excluding request text and generated audio. OS error failures also record the error number, Windows error code when present, and OS error text, never the file path.
- OmniVoice model loading no longer fails when the desktop's error stream is unavailable; a failed write is itself recorded in local diagnostics.
- The app stays responsive while a render is in flight: status and voice requests keep answering, and a synthesis still waiting in queue can be cancelled.
- Settings reports each provider's compute backend (NVIDIA CUDA, Apple Silicon, or CPU) and the engine's peak and GPU memory usage.
- The app and website now include a Ko-fi link for anyone who wants to support the project.
- On Windows, status checks on the packaged CPU-only build report readiness and device without waiting for the Torch runtime to load.
- VieNeu v3 Turbo is now the default provider on fresh installs, while saved provider choices and cached model assets are preserved — an existing install with no saved choice still selects OmniVoice only when it is already ready.
- The optional OmniVoice download stays manual and is recommended only on Apple Silicon with 16 GB or more RAM running MPS, or an NVIDIA GPU with 8 GB or more VRAM running CUDA; downloading it does not switch the provider.
- Desktop builds pin VieNeu to 3.8.7, and each base desktop release build must verify that its packaged sidecar synthesizes a valid VieNeu WAV; the optional CUDA job is not gated on it.
- When a newer stable release is out, Update now in the update notice downloads it, installs it and reopens Volo AI on the new version, keeping your models, voices and audio. Installs that cannot update themselves, such as a `.deb` or `.rpm`, get a download button for the new installer instead. Copies on v0.2.0 or earlier need one manual install of this version first.
- Model downloads that cannot reach Hugging Face now say so and ask you to check your connection, proxy or firewall, instead of showing a generic error.
- On Windows, the app no longer stalls on its first status check, and the MSI installer builds again.
- Releases now include `install.sh`, `install.ps1` and `latest.json`, so the one-line install commands in the README work instead of returning a 404.

## v0.2.0

### Highlights

- Audio History entries can be renamed and their local file path copied to the clipboard.
- An opt-in local REST API exposes desktop speech and voice profiles at `http://127.0.0.1:8765/api/v1`. It starts only from Settings, binds to loopback, and stops when the app closes.
- The desktop app checks for newer stable releases and shows an update notice with a link to the official release.
- The website now serves a localized changelog page that reads this file and links each version to its exact installer downloads.
- A Transcribe view turns a public YouTube or Facebook video of up to 60 minutes into a timestamped `.srt` file with the local Whisper model.
- Long scripts no longer fail after five minutes of rendering; a running render shows its elapsed time and can be cancelled.
- MCP tools now return the reason a call failed instead of a generic "Error executing tool" message.

## v0.1.1

### Highlights

- First-run setup prepares both OmniVoice and VieNeu-TTS before opening the synthesis workspace.
- Missing model assets download together, with progress and errors shown for each provider. Complete assets are reused.
- Settings still lets you prepare either provider individually.
