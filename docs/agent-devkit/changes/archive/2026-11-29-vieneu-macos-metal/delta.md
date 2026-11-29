# Delta

Approved: 2026-11-29 — VieNeu prefers Metal on macOS, retries CPU once, and status reports the selected backend
Merged into docs/llm/: 2026-11-29

## ADDED Requirements

### DVP-vieneu-backend

Page: `docs/llm/workflows/desktop-vieneu.md`
Search: checked every DVP requirement in `desktop-vieneu.md` and every VLIB requirement in `mcp-voice-library.md`; `DVP-provider-status` covers reporting the backend but no requirement covers backend selection or the CPU retry.

Requirement:

````md
### DVP-vieneu-backend

VieNeu SHALL select its `audiocpp_cli` backend per platform: the official
macOS builds bundle a CLI compiled with CPU and Metal (embedded Metal
library), macOS synthesis prefers `metal` when the CLI's `backends:` line
lists it and retries `cpu` once when the Metal render fails or leaves a
missing or invalid WAV, and every other platform and non-Metal CLI stays on
`cpu` without Metal probing.

#### Scenario: macOS package builds a Metal-capable CLI

- GIVEN the macOS local build or release job runs
- WHEN it compiles the pinned audio.cpp v0.9.0 CLI
- THEN it sets `ENGINE_ENABLE_METAL=ON` and `GGML_METAL_EMBED_LIBRARY=ON` so
  the binary reports `backends: cpu,metal` and needs no external shader file
  or Xcode Metal toolchain

#### Scenario: Metal-capable CLI renders on Metal

- GIVEN a macOS `audiocpp_cli` reports `backends: cpu,metal`
- WHEN VieNeu synthesizes speech
- THEN the native render runs once with `--backend metal` and `status` reports
  the VieNeu backend as `metal`

#### Scenario: Metal render fails

- GIVEN a Metal-preferred CLI whose Metal render fails or leaves a missing or
  invalid output WAV
- WHEN VieNeu synthesizes speech
- THEN it retries once with `--backend cpu`, discards the stale partial WAV,
  and reports `cpu` while that binary is unchanged

#### Scenario: CPU-only CLI or non-macOS platform

- GIVEN a CLI without `metal` in its `backends:` line or a non-macOS platform
- WHEN VieNeu synthesizes speech
- THEN it runs once with `--backend cpu` and never probes Metal on Linux or
  Windows

Evidence: `src/tts_mcp/desktop_vieneu.py`, `src/tts_mcp/desktop.py`, `scripts/build_local_common.sh`, `.github/workflows/release.yml`, `tests/test_desktop_vieneu.py`, `tests/test_desktop.py`, `tests/test_build_local_scripts.py`
````

## MODIFIED Requirements

### DVP-provider-status

Previously: reported VieNeu's backend as always `cpu`.

Baseline:

````md
### DVP-provider-status

The desktop sidecar SHALL report model readiness separately from runtime and
preprocessing availability, include VieNeu presets and its default voice from
a valid local manifest, and report each provider's compute backend —
OmniVoice's detected device and VieNeu's CPU-only backend — plus best-effort
engine resource usage (peak process RSS, plus GPU memory only while a model
is loaded) without triggering a model load.

#### Scenario: inspect provider status

- GIVEN VieNeu has a valid local manifest
- WHEN the UI requests `status`
- THEN the response includes VieNeu preset entries and the default preset,
  independently of runtime and model readiness

#### Scenario: inspect backend and memory

- GIVEN the sidecar is running
- WHEN the UI requests `status`
- THEN the response reports the OmniVoice backend, the VieNeu `cpu` backend,
  and the engine's peak RSS, with GPU memory null until a model is loaded

Evidence: `src/tts_mcp/desktop.py`, `src/tts_mcp/engine.py`, `src/tts_mcp/desktop_vieneu.py`, `tests/test_desktop.py`, `tests/test_desktop_vieneu.py`, `tests/test_engine.py`
````

Replacement:

````md
### DVP-provider-status

The desktop sidecar SHALL report model readiness separately from runtime and
preprocessing availability, include VieNeu presets and its default voice from
a valid local manifest, and report each provider's compute backend —
OmniVoice's detected device and the backend VieNeu selects for its current
CLI (`metal` when a macOS `audiocpp_cli` advertises it, `cpu` otherwise and
after a successful CPU fallback) — plus best-effort engine resource usage
(peak process RSS, plus GPU memory only while a model is loaded) without
triggering a model load.

#### Scenario: inspect provider status

- GIVEN VieNeu has a valid local manifest
- WHEN the UI requests `status`
- THEN the response includes VieNeu preset entries and the default preset,
  independently of runtime and model readiness

#### Scenario: inspect backend and memory

- GIVEN the sidecar is running
- WHEN the UI requests `status`
- THEN the response reports the OmniVoice backend, the VieNeu backend selected
  for its current CLI, and the engine's peak RSS, with GPU memory null until a
  model is loaded

Evidence: `src/tts_mcp/desktop.py`, `src/tts_mcp/engine.py`, `src/tts_mcp/desktop_vieneu.py`, `tests/test_desktop.py`, `tests/test_desktop_vieneu.py`, `tests/test_engine.py`
````
