## 2026-12-29

Source state at read time: branch `perf/53-omnivoice-audiocpp`

- Page: `architecture/overview.md`
  Sources:
  - `src/tts_mcp/engine.py`
  - `src/tts_mcp/audiocpp_omnivoice.py`
  - `src/tts_mcp/omnivoice_prompt.py`
  - `src/tts_mcp/omnivoice_text.py`
  - `patches/audiocpp/0002-omnivoice-reference-tokens.patch`
  - `patches/audiocpp/0003-omnivoice-pad-fade-options.patch`
  - `.github/workflows/release.yml`
  - `scripts/bundle_cuda_libraries.py`
- Page: `workflows/desktop-video-transcription.md`
  Sources:
  - `src/tts_mcp/audiocpp_whisper.py`
  - `src/tts_mcp/engine.py`
- Page: `INDEX.md`, `workflows/desktop-runtime-diagnostics.md`
  Sources:
  - `.github/workflows/release.yml`
  - `scripts/bundle_cuda_libraries.py`

## 2026-12-28

Source state at read time: branch `feat/51-idle-unload-setting`

- Page: `architecture/overview.md`
  Sources:
  - `src/tts_mcp/engine.py`
  - `src/tts_mcp/desktop.py`
  - `apps/desktop/src/lib/idleUnload.ts`
  - `apps/desktop/src/components/views/SettingsView.tsx`

## 2026-12-28

Source state at read time: branch `perf/49-whisper-audiocpp`

- Page: `workflows/desktop-video-transcription.md`
  Sources:
  - `src/tts_mcp/audiocpp_whisper.py`
  - `src/tts_mcp/engine.py`
  - `src/tts_mcp/transcribe.py`
  - `patches/audiocpp/0001-crisperwhisper-detect-language.patch`
  - `tests/test_audiocpp_whisper.py`
  - `apps/desktop/src/lib/transcribe.ts`

## 2026-11-28

Source state at read time: working tree (uncommitted)

- Page: `workflows/desktop-video-transcription.md`
  Sources:
  - `src/tts_mcp/transcribe.py`
  - `src/tts_mcp/desktop.py`
  - `src/tts_mcp/engine.py`
  - `tests/test_desktop.py`
  - `tests/test_engine.py`
  - `apps/desktop/src/App.tsx`
  - `apps/desktop/src/components/views/TranscribeView.tsx`
  - `apps/desktop/src/lib/i18n.ts`
  - `apps/desktop/src/lib/sidecar.ts`
- Page: `INDEX.md`
  Sources:
  - `docs/llm/workflows/desktop-video-transcription.md`

## 2026-11-28

Source state at read time: working tree (uncommitted, on `cc5a4cea7387d1ab1b317a64fc41a3cb494e67a4`)

- Page: `workflows/desktop-vieneu.md`
  Sources:
  - `apps/desktop/src/App.tsx`
  - `apps/desktop/src/lib/app-helpers.ts`
  - `apps/desktop/src/lib/sidecar.ts`
  - `apps/desktop/src/components/views/SetupView.tsx`
  - `apps/desktop/src/components/views/WorkspaceView.tsx`
  - `apps/desktop/src/components/views/SettingsView.tsx`
- Page: `workflows/desktop-video-transcription.md`
  Sources:
  - `apps/desktop/src/App.tsx`
  - `apps/desktop/src/components/views/SetupView.tsx`
- Page: `INDEX.md`
  Sources:
  - `docs/llm/workflows/desktop-vieneu.md`
  - `docs/llm/workflows/desktop-video-transcription.md`

- Page: `workflows/desktop-runtime-diagnostics.md`
  Sources:
  - `src/tts_mcp/hardware.py`
  - `src/tts_mcp/desktop.py`
  - `tests/test_hardware.py`
  - `tests/test_desktop.py`
  - `apps/desktop/src/lib/sidecar.ts`
- Page: `INDEX.md`
  Sources:
  - `docs/llm/workflows/desktop-runtime-diagnostics.md`

## 2026-09-28

Source commit at read time: `6b7c1d666c6a9f42d9ec0f48e203f11e008a9e7c`

- Page: `architecture/overview.md`
  Sources:
  - `pyproject.toml`
  - `src/tts_mcp/engine.py`
  - `src/tts_mcp/convert.py`
  - `src/tts_mcp/cli.py`
  - `src/tts_mcp/server.py`
  - `src/tts_mcp/desktop.py`
  - `apps/desktop/src/lib/sidecar.ts`
  - `apps/desktop/src/App.tsx`
  - `tests/test_server.py`
  - `tests/test_engine.py`
- Page: `workflows/mcp-voice-library.md`
  Sources:
  - `src/tts_mcp/server.py`
  - `src/tts_mcp/engine.py`
  - `src/tts_mcp/convert.py`
  - `apps/desktop/src/lib/sidecar.ts`
  - `apps/desktop/src/App.tsx`
  - `tests/test_server.py`
  - `tests/test_engine.py`
  - `README.md`
- Page: `INDEX.md`
  Sources:
  - `src/tts_mcp/server.py`
  - `src/tts_mcp/engine.py`
  - `src/tts_mcp/desktop.py`
  - `apps/desktop/src/App.tsx`

## 2026-09-12

Source commit at read time: `fca8f16` (`init: add core agent skills for feature development workflow`)

- Page: `architecture/overview.md`
  Sources:
  - `pyproject.toml`
  - `src/tts_mcp/engine.py`
  - `src/tts_mcp/convert.py`
  - `src/tts_mcp/cli.py`
  - `src/tts_mcp/server.py`
  - `src/tts_mcp/desktop.py`
  - `apps/desktop/package.json`

## 2026-09-12

Source commit at read time: `fca8f167f07b2a40950d1b9e6f3da963f5eb89c0`

- Page: `architecture/overview.md`
  Sources:
  - `src/tts_mcp/engine.py`
  - `src/tts_mcp/desktop.py`
  - `apps/desktop/src/App.tsx`
  - `apps/desktop/src/lib/sidecar.ts`
- Page: `INDEX.md`
  Sources:
  - `src/tts_mcp/engine.py`
  - `src/tts_mcp/desktop.py`
  - `apps/desktop/src/App.tsx`

## 2026-09-14

- Page: `architecture/overview.md`
  Sources:
  - `src/tts_mcp/engine.py`
  - `src/tts_mcp/desktop.py`
  - `src/tts_mcp/cli.py`
  - `src/tts_mcp/server.py`
  - `src/tts_mcp/convert.py`
  - `apps/desktop/src/lib/sidecar.ts`

## 2026-09-12

Source commit at read time: `fca8f16` (`init: add core agent skills for feature development workflow`)

- Page: `architecture/overview.md`
  Sources:
  - `apps/desktop/src/App.tsx`
  - `apps/desktop/src/lib/i18n.ts`
  - `apps/desktop/package.json`

## 2026-09-13

Source commit at read time: `fca8f167f07b2a40950d1b9e6f3da963f5eb89c0`

- Page: `architecture/overview.md`
  Sources:
  - `apps/desktop/src/App.tsx`
  - `apps/desktop/src/styles.css`
  - `apps/desktop/src/lib/i18n.ts`
- Page: `INDEX.md`
  Sources:
  - `apps/desktop/src/App.tsx`
  - `src/tts_mcp/desktop.py`
  - `src/tts_mcp/engine.py`

## 2026-09-13

- Page: `architecture/overview.md`
  Sources:
  - `apps/desktop/package.json`
  - `apps/desktop/components.json`
  - `apps/desktop/src/App.tsx`
  - `apps/desktop/src/components/ui.tsx`
  - `apps/desktop/src/lib/utils.ts`
  - `apps/desktop/src/styles.css`
- Page: `INDEX.md`
  Sources:
  - `apps/desktop/src/App.tsx`
  - `apps/desktop/src/components/ui.tsx`
  - `apps/desktop/src/lib/utils.ts`
  - `apps/desktop/src/lib/i18n.ts`
  - `apps/desktop/src/lib/sidecar.ts`

## 2026-09-13

- Page: `architecture/overview.md`
  Sources:
  - `apps/desktop/src/App.tsx`
  - `apps/desktop/src-tauri/capabilities/default.json`
  - `apps/desktop/src/lib/sidecar.ts`
  - `src/tts_mcp/desktop.py`
  - `src/tts_mcp/engine.py`
- Page: `INDEX.md`
  Sources:
  - `apps/desktop/src/App.tsx`
  - `src/tts_mcp/desktop.py`
  - `src/tts_mcp/engine.py`

## 2026-09-13

- Page: `architecture/overview.md`
  Sources:
  - `src/tts_mcp/engine.py`
  - `src/tts_mcp/desktop.py`
  - `apps/desktop/src/App.tsx`
  - `apps/desktop/src-tauri/tauri.conf.json`
  - `apps/desktop/src-tauri/resources/seed-voices/omnivoice-demo/manifest.json`
- Page: `INDEX.md`
  Sources:
  - `src/tts_mcp/engine.py`
  - `src/tts_mcp/desktop.py`
  - `apps/desktop/src/App.tsx`

## 2026-09-13

Source state at read time: working tree (uncommitted)

- Page: `architecture/overview.md`
  Sources:
  - `apps/desktop/src/App.tsx`
  - `src/tts_mcp/desktop.py`
  - `src/tts_mcp/engine.py`
- Page: `INDEX.md`
  Sources:
  - `apps/desktop/src/App.tsx`
  - `apps/desktop/src/lib/i18n.ts`
  - `apps/desktop/src/lib/sidecar.ts`
