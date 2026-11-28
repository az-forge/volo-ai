# Delta

Issue: 29
Merged into docs/llm/: 2026-11-28

## ADDED Requirements

### DVP-provider-readiness-gate

Page: `docs/llm/workflows/desktop-vieneu.md`
Search: checked every DVP requirement in `desktop-vieneu.md`, every DVT requirement in `desktop-video-transcription.md`, and every VLIB requirement in `mcp-voice-library.md`; only `DVP-dual-model-readiness`, removed below, gates the synthesis workspace.

Requirement:

````md
### DVP-provider-readiness-gate

The desktop UI SHALL keep the synthesis workspace unavailable until the selected provider is ready and prepare only the providers the user explicitly asks to download.

#### Scenario: open the workspace with only the selected provider ready

- GIVEN VieNeu is selected and ready and OmniVoice is not ready
- WHEN the user opens the synthesis workspace
- THEN the workspace is available and no OmniVoice download starts

#### Scenario: selected provider not ready

- GIVEN the selected provider is not ready
- WHEN the user opens the synthesis workspace
- THEN the setup screen marks that provider as needed, lists the other provider as optional, and offers a separate download action for each

#### Scenario: reuse ready model assets

- GIVEN a provider's complete model assets are already available in app data
- WHEN the user starts model preparation for that provider
- THEN the app skips downloading and reuses its saved assets

#### Scenario: a provider that is not ready cannot be selected

- GIVEN a provider is not ready
- WHEN the user opens the workspace provider toggle or the Settings provider list
- THEN that provider cannot be selected and the reason is shown

Evidence: `apps/desktop/src/App.tsx`, `apps/desktop/src/components/views/SetupView.tsx`, `apps/desktop/src/components/views/WorkspaceView.tsx`, `apps/desktop/src/components/views/SettingsView.tsx`
````

### DVP-default-provider

Page: `docs/llm/workflows/desktop-vieneu.md`
Search: checked every DVP requirement in `desktop-vieneu.md`; `DVP-provider-preparation` covers persisting a selection but none covers the default for a new install.

Requirement:

````md
### DVP-default-provider

The desktop UI SHALL select VieNeu on a new install and keep a stored provider choice, or OmniVoice when it is already ready and no choice is stored, on an existing install.

#### Scenario: new install

- GIVEN no provider choice is stored and OmniVoice is not ready
- WHEN the first sidecar status arrives
- THEN VieNeu is stored and selected, and a later OmniVoice download does not change the selection

#### Scenario: install from before the default changed

- GIVEN no provider choice is stored and the OmniVoice model is ready
- WHEN the first sidecar status arrives
- THEN OmniVoice is stored and stays the selected provider

#### Scenario: stored choice

- GIVEN a provider choice is stored
- WHEN the app starts
- THEN that choice is kept

Evidence: `apps/desktop/src/App.tsx`
````

### DVP-omnivoice-fit

Page: `docs/llm/workflows/desktop-vieneu.md`
Search: checked every DVP requirement in `desktop-vieneu.md` and the hardware requirements in `desktop-runtime-diagnostics.md`; none uses the hardware snapshot to guide provider choice.

Requirement:

````md
### DVP-omnivoice-fit

The desktop setup screen SHALL show OmniVoice's download size with a fit label from the sidecar hardware snapshot, recommended on Apple Silicon with at least 16 GB RAM or NVIDIA with at least 8 GB VRAM, not recommended on other probed hardware, and absent when the probe failed, without blocking OmniVoice on any hardware.

#### Scenario: strong machine

- GIVEN the hardware snapshot reports Apple Silicon with 16 GB or more RAM
- WHEN the setup screen lists OmniVoice
- THEN it shows the download size and a recommended label

#### Scenario: other probed hardware

- GIVEN the hardware snapshot succeeded and reports neither strong condition
- WHEN the setup screen lists OmniVoice
- THEN it shows the download size and a not-recommended label, and the download button still works

#### Scenario: probe failed

- GIVEN the hardware snapshot reports `probe_ok` false or is absent
- WHEN the setup screen lists OmniVoice
- THEN it shows the download size and no fit label

#### Scenario: NVIDIA without the CUDA runtime

- GIVEN the fit is recommended because of an NVIDIA GPU and OmniVoice reports a backend other than `cuda`
- WHEN the setup screen lists OmniVoice
- THEN it notes that the NVIDIA runtime must be installed in Settings for OmniVoice to run fast

Evidence: `apps/desktop/src/lib/app-helpers.ts`, `apps/desktop/src/components/views/SetupView.tsx`, `apps/desktop/src/lib/sidecar.ts`
````

## MODIFIED Requirements

### DVT-transcribe-whisper-readiness

Previously: Transcribe was available when OmniVoice/Whisper was ready, with synthesis gated on both providers; the not-ready case was unspecified.

Baseline:

````md
### DVT-transcribe-whisper-readiness

The desktop SHALL make the Transcribe view available when the local
OmniVoice Whisper ASR provider is ready, regardless of VieNeu readiness,
while keeping synthesis gated on both providers.

#### Scenario: open transcription with VieNeu unavailable

- GIVEN OmniVoice/Whisper is ready and VieNeu is unavailable or not ready
- WHEN the user opens Transcribe from first-run setup or app navigation
- THEN the transcription workflow is available without preparing VieNeu
  assets

#### Scenario: keep synthesis gated

- GIVEN OmniVoice/Whisper is ready and VieNeu is not ready
- WHEN the user opens the synthesis workspace
- THEN the existing both-provider setup gate remains in effect

Evidence: `apps/desktop/src/App.tsx`
````

Replacement:

````md
### DVT-transcribe-whisper-readiness

The desktop SHALL make the Transcribe view available when the local
OmniVoice Whisper ASR provider is ready, regardless of VieNeu readiness,
and otherwise show the setup screen with a sized OmniVoice download action.

#### Scenario: open transcription with VieNeu unavailable

- GIVEN OmniVoice/Whisper is ready and VieNeu is unavailable or not ready
- WHEN the user opens Transcribe from first-run setup or app navigation
- THEN the transcription workflow is available without preparing VieNeu
  assets

#### Scenario: OmniVoice not ready

- GIVEN OmniVoice is not ready
- WHEN the user opens Transcribe
- THEN the setup screen marks OmniVoice as needed to continue, shows its download size, and offers its download action

Evidence: `apps/desktop/src/App.tsx`, `apps/desktop/src/components/views/SetupView.tsx`
````

## REMOVED Requirements

### DVP-dual-model-readiness

Reason: replaced by `DVP-provider-readiness-gate`; the workspace no longer waits for both providers and first run no longer prepares both with one action.

Baseline:

````md
### DVP-dual-model-readiness

The desktop UI SHALL keep the synthesis workspace unavailable until both
providers are ready and prepare every provider with missing model assets
concurrently after one explicit setup action.

#### Scenario: prepare both providers on first run

- GIVEN either or both providers are not ready
- WHEN the user starts model preparation from the first-run screen
- THEN the app starts preparation for each provider with missing model assets
  concurrently and keeps the synthesis workspace unavailable until both
  providers report model, runtime, and preprocessing readiness

#### Scenario: reuse ready model assets

- GIVEN a provider's complete model assets are already available in app data
- WHEN the user starts model preparation from the first-run screen
- THEN the app skips preparation for that provider and reuses its saved assets

Evidence: `apps/desktop/src/App.tsx`, `apps/desktop/src/lib/sidecar.ts`, `src/tts_mcp/desktop.py`, `src/tts_mcp/engine.py`, `src/tts_mcp/desktop_vieneu.py`, `tests/test_desktop.py`
````
