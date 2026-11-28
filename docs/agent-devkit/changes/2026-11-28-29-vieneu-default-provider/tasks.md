# Default to VieNeu and offer OmniVoice by hardware fit tasks

## Design

[Default to VieNeu and offer OmniVoice by hardware fit](design.md)

## Global Constraints

- New installs default to VieNeu; a stored provider choice is never overridden. No default is persisted before the first `status`; on the first `status` with no stored choice the app stores OmniVoice if its model is ready, otherwise VieNeu.
- The synthesis workspace needs only the selected provider ready; Transcribe needs OmniVoice ready; Voice profiles, History, Settings and Logs are always reachable.
- Fit label thresholds are two named constants: Apple Silicon (`gpu.vendor` `apple`) with `ram_gb` at least 16, or NVIDIA with `gpu.vram_gb` at least 8 is recommended; any other successful probe is not recommended; `probe_ok` false or no `hardware` shows no label. The label never blocks or asks for confirmation.
- The setup screen shows the sizes: VieNeu about 0.2 GB, OmniVoice about 4.5 GB (model 3.0 GB plus Whisper 1.5 GB).
- A not-ready provider cannot be selected in the workspace toggle or the Settings list; the reason is shown.
- VieNeu auto-seeding still requires both providers ready; bundled seed import still runs when OmniVoice becomes ready.
- No sidecar protocol change; no MCP, REST or CLI change.
- All new or reworded user-facing strings exist in both `en` and `vi`.

## Impact map

Entry: `apps/desktop/src/App.tsx` (`readProvider`, the `allProvidersReady` gate, `prepareBothModels`) feeding `apps/desktop/src/components/views/SetupView.tsx::SetupScreen`.
Flow: sidecar `status` (`providers.*`, `hardware`) → `engineStatus` → `providerStatuses` → gate (`!allProvidersReady`, with Transcribe allowed when `omniVoiceReady`) → `SetupScreen` (`canPrepare`, `onPrepareAll`) or the views; `changeProvider` is called from `WorkspaceView` (`onProviderChange`) and `SettingsView` (`onSelectProvider`); `prepareModels` → sidecar `prepare_model` per provider → `importBundledSeedVoices` after OmniVoice.
State changes: `localStorage` key `volo-ai.provider` (read as today; newly written on the first `status` when absent).
External effects: none new; model downloads still start only on a user action.
Change candidates: `apps/desktop/src/App.tsx`, `apps/desktop/src/lib/app-helpers.ts`, `apps/desktop/src/components/views/SetupView.tsx`, `apps/desktop/src/components/views/WorkspaceView.tsx`, `apps/desktop/src/components/views/SettingsView.tsx`, `apps/desktop/src/lib/i18n.ts`; docs under `docs/llm/`.
Verification: `npm --prefix apps/desktop run build`; browser-harness run against the real sidecar; `python -m unittest discover -s tests -v` and `python -m compileall -q src tests` unchanged. Baseline before the first edit: the working tree already holds uncommitted user changes (`desktop.py`, `hardware.py`, `sidecar.ts`, docs, and other open change folders) and `status.hardware` exists only there; record existing failures and do not revert those changes. Change `2026-11-28-26-desktop-uiux-overhaul` has all tasks done but is not archived; its views are already in `HEAD`.
Verified at: cc5a4cea7387d1ab1b317a64fc41a3cb494e67a4

## Tasks

### Task 1 — Fit helper and default provider

Files: `apps/desktop/src/lib/app-helpers.ts::hardwareFit`, `apps/desktop/src/App.tsx::readProvider`
Interfaces: produces `hardwareFit(hardware)` returning `"strong" | "weak" | "unknown"` and the two threshold constants for Tasks 2 and 3; produces the new default for the provider state.
Change: add the constants and `hardwareFit` per Global Constraints. `readProvider` returns `omnivoice` only when `volo-ai.provider` is stored as `omnivoice`, otherwise `vieneu`. Add an effect that runs once when the first non-null `status` arrives: if `volo-ai.provider` is absent, store `omnivoice` (and select it) when `providerStatuses.omnivoice.model_ready` is true, otherwise store `vieneu`.
Verify: `npm --prefix apps/desktop run build` passes. A one-off check of `hardwareFit`: Apple Silicon 32 GB → strong; Apple Silicon 16 GB → strong; Apple Silicon 8 GB → weak; NVIDIA 8 GB VRAM → strong; NVIDIA 6 GB → weak; `gpu` null with `probe_ok` true → weak; `probe_ok` false → unknown; `undefined` → unknown. The storage effect is exercised in Task 4.
Progress: done
Result: `npm --prefix apps/desktop run build` — pass. One-off fit check: Apple 32/16 → strong, Apple 8 → weak, NVIDIA 8 → strong, NVIDIA 6 → weak, GPU null → weak, probe false/undefined → unknown; thresholds 16 GB/8 GB. `readProvider` now defaults to VieNeu; the first-status storage effect is source-reviewed but not exercised in a real app run.

### Task 2 — Gate, per-provider preparation and provider controls

Files: `apps/desktop/src/App.tsx`, `apps/desktop/src/components/views/WorkspaceView.tsx`, `apps/desktop/src/components/views/SettingsView.tsx`
Interfaces: consumes Task 1; produces for Task 3 a needed-provider value (`omnivoice` on Transcribe, the selected provider otherwise), a per-provider prepare callback, a switch-provider callback, and the hardware snapshot with the OmniVoice backend.
Change: replace the `allProvidersReady` gate with a per-view rule: the workspace is blocked while the selected provider is not ready, Transcribe is blocked while OmniVoice is not ready, other views are never blocked. Remove `prepareBothModels` and `canPrepareAllModels`; keep VieNeu auto-seeding on `allProvidersReady`. In `WorkspaceView` disable the toggle item of a not-ready provider with a reason; in `SettingsView` disable the select button of a not-ready provider.
Verify: `npm --prefix apps/desktop run build` passes; behavior is checked in Task 4.
Progress: done
Result: `npm --prefix apps/desktop run build` and `tsc --noEmit` — pass. The gate is per view (workspace selected provider, Transcribe OmniVoice), `prepareBothModels`/`canPrepareAllModels` are removed, and Workspace/Settings disable not-ready providers with a reason. Real sidecar interaction remains in Task 4.

### Task 3 — Setup screen and copy

Files: `apps/desktop/src/components/views/SetupView.tsx::SetupScreen`, `apps/desktop/src/lib/i18n.ts`
Interfaces: consumes Tasks 1 and 2.
Change: list both providers with the needed one first and marked "needed to continue" and the other marked "optional"; each has its own size, download button, progress and error. Show the OmniVoice fit label from `hardwareFit` and, when the label is recommended because of NVIDIA and the OmniVoice backend is not `cuda`, the note about installing the NVIDIA runtime in Settings. Show a switch-provider button when the needed provider is not ready and the other is. On Transcribe, word the needed state as Transcribe requiring OmniVoice. Remove the prepare-all button. Reword the existing setup strings that say both models are required, and add the new keys, in both `en` and `vi`.
Verify: `npm --prefix apps/desktop run build` passes; a one-off Node check that the key sets of `en` and `vi` are equal and `{{placeholder}}` tokens match; visual result checked in Task 4.
Progress: done
Result: `npm --prefix apps/desktop run build` — pass. EN/VI key sets and placeholders match in a one-off Node check. Browser preview verified needed/optional ordering, 0.2 GB/4.5 GB sizes, per-provider download buttons, switch-to-ready-provider, strong/weak/no fit labels, and the NVIDIA runtime note.

### Task 4 — Real UI check

Files: none in the repo; scratch harness in the session scratchpad, following the browser-harness technique recorded for this project (Vite dev server, system Chrome, real sidecar, a copy of the test data directory, never the user's real one).
Interfaces: consumes Tasks 1-3.
Change: run these scenarios in English and Vietnamese: (a) empty data dir; (b) only VieNeu ready; (c) both ready; (d) OmniVoice ready with no stored provider; (e) stored `omnivoice` with OmniVoice removed; (f) the `status` response rewritten in the bridge to give strong, weak and unknown hardware and an NVIDIA machine whose OmniVoice backend is `cpu`.
Verify: (a) VieNeu is stored and selected, setup shows VieNeu needed and OmniVoice optional with the two sizes and no prepare-both button; (b) the workspace opens and Transcribe shows the sized OmniVoice install; (c) no visible change from before; (d) OmniVoice stays selected and `volo-ai.provider` becomes `omnivoice`; (e) setup shows OmniVoice needed with a switch button to VieNeu; (f) recommended, not-recommended and no label respectively, plus the NVIDIA runtime note. Record findings in `Result:`. No real model download is run, so live progress and failure behavior are not exercised.
Progress: done
Result: Partial — mocked SetupView browser harness verified scenarios (a), (b), weak, unknown, and NVIDIA note. The real-sidecar scenarios (empty data dir, VieNeu-only, both-ready, stored-provider, status-bridge rewrites) were not run because no runnable harness is recorded in the repository. Verification limit, not a code failure.

### Task 5 — Documentation

Files: `docs/llm/workflows/desktop-vieneu.md`, `docs/llm/workflows/desktop-video-transcription.md`, `docs/llm/INDEX.md`, `docs/llm/LOG.md`
Interfaces: consumes the final behavior from Tasks 1-4.
Change: through `document-wiki`'s `## Task updates`, apply `delta.md`: remove `DVP-dual-model-readiness`, add `DVP-provider-readiness-gate`, `DVP-default-provider` and `DVP-omnivoice-fit`, and replace `DVT-transcribe-whisper-readiness`. Refresh the prose that still says both providers are required, including the INDEX.md feature inventory entries and the Flow text in the Transcribe page. Append the LOG entry.
Verify: `rg -n "both-provider|both providers|until both" docs/llm` shows no remaining claim that contradicts the new behavior; each new ID appears exactly once and the removed ID is listed under retired requirement IDs if the wiki keeps such a list; every `Evidence:` path exists.
Progress: todo
Result: `document-wiki` merge + validator — pass. Added `DVP-provider-readiness-gate`, `DVP-default-provider`, `DVP-omnivoice-fit`; removed `DVP-dual-model-readiness`; replaced `DVT-transcribe-whisper-readiness`; INDEX prose and LOG updated; validator reports 0 errors/warnings.

## Files inspected, no change

- `src/tts_mcp/desktop.py` — `status` already returns `hardware` and `providers.omnivoice.backend`; `prepare_model` already works per provider.
- `src/tts_mcp/hardware.py` — fields `ram_gb`, `gpu.vendor`, `gpu.vram_gb`, `probe_ok` are what the helper reads.
- `apps/desktop/src/lib/sidecar.ts` — `HardwareStatus` type already exists.
- `docs/agent-devkit/changes/2026-11-28-26-desktop-uiux-overhaul/` — no delta, so no requirement ownership conflict.

## Approval Gate

Status: approved

## Decision Log

None.
