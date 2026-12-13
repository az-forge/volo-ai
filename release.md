# Volo AI 0.3.0

## Highlights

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
