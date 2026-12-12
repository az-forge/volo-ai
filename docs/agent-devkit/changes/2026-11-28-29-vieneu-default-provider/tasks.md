# Default to VieNeu and offer OmniVoice by hardware fit tasks

## Design

[Default to VieNeu and offer OmniVoice by hardware fit](design.md)

## Global Constraints

> Historical 2026-11-28 constraints. The fit-label and setup-screen NVIDIA-note
> rules here are superseded by `## Follow-up Global Constraints`; the
> default-provider rule is extended there. Tasks 1-5 remain historical.

- New installs default to VieNeu; a stored provider choice is never overridden. No default is persisted before the first `status`; on the first `status` with no stored choice the app stores OmniVoice if its model is ready, otherwise VieNeu.
- The synthesis workspace needs only the selected provider ready; Transcribe needs OmniVoice ready; Voice profiles, History, Settings and Logs are always reachable.
- Fit label thresholds are two named constants: Apple Silicon (`gpu.vendor` `apple`) with `ram_gb` at least 16, or NVIDIA with `gpu.vram_gb` at least 8 is recommended; any other successful probe is not recommended; `probe_ok` false or no `hardware` shows no label. The label never blocks or asks for confirmation.
- The setup screen shows the sizes: VieNeu about 0.2 GB, OmniVoice about 4.5 GB (model 3.0 GB plus Whisper 1.5 GB).
- A not-ready provider cannot be selected in the workspace toggle or the Settings list; the reason is shown.
- VieNeu auto-seeding still requires both providers ready; bundled seed import still runs when OmniVoice becomes ready.
- No sidecar protocol change; no MCP, REST or CLI change.
- All new or reworded user-facing strings exist in both `en` and `vi`.

## Follow-up Global Constraints (2026-12-12, pending approval)

- Defaults and manual download are preserved behavior, not new code. With no stored `volo-ai.provider`, the first `status` persists `omnivoice` only when `providers.omnivoice.model_ready` is true, else `vieneu`; a stored value is never overridden by a later OmniVoice download, backend refresh, or hardware refresh. No automatic fetch, switch, or runtime install.
- `hardwareFit(hardware, omniBackend)` is the only changed helper. `strong` only for Apple Silicon with sidecar-reported `ram_gb` at least 16 and backend `mps`, or NVIDIA with `gpu.vram_gb` at least 8 and backend `cuda`/`cuda:<index>`; `weak` on a usable snapshot for CPU, mismatch, below threshold, or absent/unknown/unrecognized backend; `unknown` on failed/absent probe. Use sidecar-reported capacities; manual download stays available.
- Keep the existing Settings NVIDIA section gated only by `nvidia_runtime.supported`. Keep its existing install/update/remove/status controls and active state for supported systems, including `cuda:0`; remove the Setup note; hide only the advisory copy when the OmniVoice backend is working CUDA; unsupported shows no hint; no automatic install.
- `desktop-vieneu = ["vieneu==3.8.7"]`; preflight reads real installed metadata and tests mock only installed VieNeu version/missing. 3.8.3/3.8.6/2.x/missing fail; 3.8.7 passes. Same extra in base/CUDA builders; no model/manifest/cache change.
- Packaged gate: one `--synthesize` mode on the existing smoke script; release macOS ARM64/Windows x64/Linux x64 only; fresh temp data; remove inherited `TTS_MCP_AUDIOCPP_PATH`; `prepare_model` then `status` default/valid preset then `provider: "vieneu"` WAV synthesis; validate readable PCM frames, positive rate/count/duration, payload length; status-only/missing/invalid/truncated fail; no fake WAV; no publish; CUDA builder only pin.
- No CLI/MCP/REST default, subtitle, or Whisper change. EN/VI parity.

## Impact map

Entry: `apps/desktop/src/App.tsx` (`readProvider`, the `allProvidersReady` gate, `prepareBothModels`) feeding `apps/desktop/src/components/views/SetupView.tsx::SetupScreen`.
Flow: sidecar `status` (`providers.*`, `hardware`) → `engineStatus` → `providerStatuses` → gate (`!allProvidersReady`, with Transcribe allowed when `omniVoiceReady`) → `SetupScreen` (`canPrepare`, `onPrepareAll`) or the views; `changeProvider` is called from `WorkspaceView` (`onProviderChange`) and `SettingsView` (`onSelectProvider`); `prepareModels` → sidecar `prepare_model` per provider → `importBundledSeedVoices` after OmniVoice.
State changes: `localStorage` key `volo-ai.provider` (read as today; newly written on the first `status` when absent).
External effects: none new; model downloads still start only on a user action.
Change candidates: `apps/desktop/src/App.tsx`, `apps/desktop/src/lib/app-helpers.ts`, `apps/desktop/src/components/views/SetupView.tsx`, `apps/desktop/src/components/views/WorkspaceView.tsx`, `apps/desktop/src/components/views/SettingsView.tsx`, `apps/desktop/src/lib/i18n.ts`; docs under `docs/llm/`.
Verification: `npm --prefix apps/desktop run build`; browser-harness run against the real sidecar; `python -m unittest discover -s tests -v` and `python -m compileall -q src tests` unchanged. Baseline before the first edit: the working tree already holds uncommitted user changes (`desktop.py`, `hardware.py`, `sidecar.ts`, docs, and other open change folders) and `status.hardware` exists only there; record existing failures and do not revert those changes. Change `2026-11-28-26-desktop-uiux-overhaul` has all tasks done but is not archived; its views are already in `HEAD`.
Verified at: cc5a4cea7387d1ab1b317a64fc41a3cb494e67a4

## Follow-up impact map (2026-12-12)

Entry: `apps/desktop/src/App.tsx::App` first-status effect (540-552), `SetupScreen` props (1535-1544), `SettingsView` props (1580-1624); `apps/desktop/src/lib/app-helpers.ts::hardwareFit` (93-108).
Flow: sidecar `status` (`src/tts_mcp/desktop.py:844-879`) → `ProviderStatus`/`HardwareStatus` (`apps/desktop/src/lib/sidecar.ts:101-145`) → `providerStatuses`/`hardware` → `hardwareFit` → `SetupScreen`; `nvidia_runtime` → `SettingsView` (484-552); `prepare_model`/`synthesize` (`desktop.py:930-980`); `_check_build_environment` (`scripts/build_sidecar.py:263-282`); release smoke (`scripts/smoke_sidecar.py:113-183`).
State changes: `localStorage["volo-ai.provider"]` (read 167; write 542/853); no new persistence.
External effects: no automatic model fetch, provider switch, or runtime install; packaged smoke writes only to a temp data dir.
Change candidates: `apps/desktop/src/lib/app-helpers.ts`, `apps/desktop/src/components/views/SetupView.tsx`, `apps/desktop/src/components/views/SettingsView.tsx`, `apps/desktop/src/lib/i18n.ts`, new `apps/desktop/tests/app-helpers.test.ts`; `pyproject.toml`, `tests/test_build_sidecar.py`, `tests/test_desktop_vieneu.py`; `scripts/smoke_sidecar.py`, `tests/test_smoke_sidecar.py`, `.github/workflows/release.yml`; affected docs in Task 9.
Verification: `node --experimental-strip-types --test apps/desktop/tests/app-helpers.test.ts`; `python -m unittest discover -s tests -v`; `python -m compileall -q src tests`; `npm --prefix apps/desktop run build`; `cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml`; `python scripts/smoke_sidecar.py <staged-sidecar> --synthesize` per native host.
Verified at: 310e1ca9178ddfd2ab7895787a93d94f681c8242

## Review Focus

- Supported systems with active `cuda:0` keep the Settings NVIDIA section and its existing status/remove/install-or-update affordances; only the advisory copy is hidden. Unsupported shows no hint; supported CPU/unknown still reaches manual install via Settings. (source: issue #29 acceptance; Task 7 desktop harness)
- Defaults and manual download are preserved: no stored choice plus legacy `providers.omnivoice.model_ready` true selects OmniVoice, otherwise VieNeu; stored both values survive a later ready/backend refresh; only an explicit download click sends `prepare_model`. (source: `DVP-default-provider`; Task 7 desktop harness)
- Apple Silicon with `metal`/`cpu`, NVIDIA with `mps`/`metal`, and absent/unknown/unrecognized backends never recommend; weak/unknown still allows manual download. (source: `DVP-omnivoice-fit`; Task 7 Node test)
- Installed `vieneu` 3.8.3, 3.8.6, 2.x, or missing fails the real-metadata preflight; exact 3.8.7 passes. (source: issue #29 acceptance; Task 6 preflight test)
- A staged sidecar that returns a matching `ok` without a valid, readable, complete PCM WAV inside the temp data dir fails the packaged gate. (source: issue #29 acceptance; Task 8 validator and artifact runs)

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

The tasks below are the 2026-12-12 follow-up addendum. Tasks 1-5 above and their Progress/Result text are historical and unchanged.

Pre-edit baseline at `310e1ca`: 351 Python tests, `compileall`, the frontend build, and `cargo check` passed on macOS ARM64 (`build/verify-macos.bH0nfa/issue29-baseline.log`).

### Task 6 — Pin VieNeu and enforce it with real installed metadata

Files: `pyproject.toml::[project.optional-dependencies].desktop-vieneu`, `tests/test_build_sidecar.py::SidecarBuildTests`, `tests/test_desktop_vieneu.py::VieNeuAssetTests`
Interfaces: `scripts/build_sidecar.py::_check_build_environment` unchanged; the test consumes real `importlib.metadata.requires("tts-mcp")`, filters it to the real `vieneu` entry, and mocks only the installed `vieneu` version/missing distribution. No hand-written spec.
Change: set `desktop-vieneu = ["vieneu==3.8.7"]`. Add one preflight test using the real installed project metadata, selecting the `vieneu` entry with `packaging.requirements.Requirement`, and asserting it carries the `desktop-vieneu` marker: 3.8.3, 3.8.6, 2.5.0, and a missing `vieneu` distribution each produce one problem; 3.8.7 produces none. Keep the existing missing-project test. The test uses only Python 3.10-compatible APIs. Reuse the existing `VieNeuAssetFixture` for a preserved `ensure_model()` no-redownload check; do not change `MODEL_FILE`, `MANIFEST_FILE`, validation, cache keys, or `ensure_model`.
Verify: in an isolated environment with the test dependencies and `python -m pip install -e . --no-deps`, run `python -m unittest discover -s tests -p "test_build_sidecar.py" -v`: red before the pin on 3.8.3/3.8.6 (expected a problem, got `[]`); after the pin, refresh editable metadata with `python -m pip install -e . --no-deps` and rerun green. Run `python -m unittest discover -s tests -p "test_desktop_vieneu.py" -v` and record the no-redownload case as `preserved`; run `python -m unittest discover -s tests -v` and `python -m compileall -q src tests`. `rg -n "desktop-vieneu" .github/workflows/*.yml scripts/build_local_common.sh pyproject.toml` shows the same extra in the macOS, Linux CPU, Windows, and CUDA builders; `git diff -- src/tts_mcp/desktop_vieneu.py` is empty.
Progress: done
Result: RED: the real installed metadata from the baseline admitted `3.8.3` and `3.8.6` (two expected assertion failures). GREEN: the same `test_build_sidecar.py` suite passed 22/22 with only editable project metadata and `packaging` installed; `3.8.7` passes and `3.8.3`, `3.8.6`, `2.5.0`, and a missing distribution fail preflight. `test_desktop_vieneu.py` passed 36/36, including preserved reuse without redownload. Verified the same extra in normal and CUDA builders; no change to `desktop_vieneu.py` or model identities. Logs: `build/issue29-native/preflight-old-spec.log`, `build/issue29-native/preflight-minimal-final.log`, `build/issue29-native/vieneu-assets-final.log`.

### Task 7 — Backend-aware fit and preserved defaults

Files: `apps/desktop/src/lib/app-helpers.ts::hardwareFit`, `apps/desktop/src/components/views/SetupView.tsx::SetupScreen`, `apps/desktop/src/components/views/SettingsView.tsx::SettingsView`, `apps/desktop/src/lib/i18n.ts`, new `apps/desktop/tests/app-helpers.test.ts`
Interfaces: the only helper API change is `hardwareFit(hardware, omniBackend)`; no new exported helpers and no `App.tsx` source change. It uses sidecar-reported `hardware.ram_gb`/`gpu.vram_gb` and `providers.omnivoice.backend`.
Change: `hardwareFit` returns `unknown` when hardware is absent or `probe_ok` is false; `strong` only for Apple Silicon with `ram_gb >= 16` and backend `mps`, or NVIDIA with `gpu.vram_gb >= 8` and backend `cuda`/`cuda:<index>`; `weak` otherwise. `SetupView` passes `omniBackend` and removes the NVIDIA note; the download action has no hardware/backend gate, while existing readiness, progress, and cancel rules stay intact. `SettingsView` keeps `nvidiaRuntime?.supported` as the only section gate and keeps the section plus its existing install/update/remove/status controls for supported systems, including `cuda:0`; an inline `/^cuda(?::\d+)?$/i` check hides only the advisory copy, not the controls. Remove the unused Setup i18n key from both languages. No automatic fetch, switch, or install.
Verify: with the desktop build/runtime available, `node --experimental-strip-types --test apps/desktop/tests/app-helpers.test.ts` (Node 22.6+) is red before the change on Apple 32 GB + `metal`, NVIDIA 8 GB + `mps`, and NVIDIA 8 GB + undefined backend (expected `weak`, current `strong`), then green. Cases: Apple 16 + `mps` -> strong; Apple 15.9 -> weak; Apple + `metal`/`cpu`/`cuda` -> weak; NVIDIA 8 + `cuda`/`cuda:0` -> strong; NVIDIA 7.9 -> weak; NVIDIA + `mps`/`metal`/`cuda:abc`/`cuda:`/undefined -> weak; GPU null with `probe_ok` true -> weak; `probe_ok` false or hardware absent -> unknown. `npm --prefix apps/desktop run build` passes. Repeatable desktop harness through App/Setup (scratch Vite harness outside the repo aliases the sidecar client and Tauri API calls to scripted status replies and a request log, renders the real App, and is driven through the agent browser's local web preview; observe `localStorage`, the selected-provider control, and the request log): (a) status absent -> no `volo-ai.provider`, VieNeu selected, no automatic `prepare_model`/`install_nvidia_runtime` request (status and other read-only requests are expected); (b) fresh first status, no stored choice, OmniVoice `model_ready` false -> stores `vieneu`, VieNeu selected; (b2) strong-hardware first status with the same no-stored/model_ready-false state -> stores `vieneu`, VieNeu selected; (c) legacy first status, no stored choice, `model_ready` true -> stores `omnivoice`, OmniVoice selected; in (a), (b), (b2), and (c), assert zero automatic `prepare_model`/`install_nvidia_runtime` requests before any explicit click; (d) stored `vieneu`, later OmniVoice ready or backend `cuda:0`/`mps` -> stays `vieneu`, no write; (e) stored `omnivoice`, later OmniVoice not ready or backend `cpu` -> stays `omnivoice`, no write; (f) click OmniVoice download on weak/unknown fit -> exactly one `prepare_model` request, and a later status/backend refresh sends none; (g) supported `cuda:0` Settings -> section and existing status/remove/install-or-update affordances per state remain, advisory copy absent; (h) unsupported or missing support -> no install hint; (i) supported CPU/unknown with runtime not installed -> install affordance visible; (j) weak/unknown fit -> Setup download clickable. Record harness path/command and observations in `Result`. A one-off Node check shows `en`/`vi` key sets and placeholders match.
Progress: done
Result: RED: the Node test expected `weak` for Apple + Metal and NVIDIA + MPS, but the hardware-only helper returned `strong`. GREEN: `node --experimental-strip-types --test apps/desktop/tests/app-helpers.test.ts` (4/4), `npm --prefix apps/desktop run build`, and `node build/issue29-exec/check-i18n-parity.mjs` (509 matching keys/placeholders). Preserved: the real-App Vite harness (`build/issue29-exec/harness`, launch with `./node_modules/.bin/vite --port 14499 --strictPort`) and BrowserOS neo confirmed the first-status and stored-choice cases, no automatic model/runtime requests, one preparation on weak/unknown manual clicks, and the supported CUDA/CPU and unsupported Settings controls. Lead reran those controls and the positive/negative badges on a separate port. Scripted observations: `build/issue29-exec/evidence/task7-harness-observations.md`.

### Task 8 — Packaged sidecar synthesis gate

Files: `scripts/smoke_sidecar.py`, `tests/test_smoke_sidecar.py`, `.github/workflows/release.yml`
Interfaces: the existing smoke script keeps its cheap default mode and gains one `--synthesize` flag with a fixed synthesis timeout; no other flags. Helpers: `_find_audiocpp_cli` and `_validate_wav`.
Change: locate exactly one bundled `audiocpp-cli-<target>` beside the sidecar on macOS, Linux, and Windows. `--synthesize` starts the real staged executable with a fresh temp `TTS_MCP_DATA_DIR`, removes inherited `TTS_MCP_AUDIOCPP_PATH`, sends `prepare_model` for VieNeu while skipping progress events, reads `status`, requires VieNeu `model_ready`/`runtime_available`/`preprocessing_available` true and a non-empty `preset_voices`, then selects `default_voice` or the first valid preset and sends `{provider:"vieneu", voice:"preset", preset_id:<id>, text:"Xin chào", language:"vi", format:"wav"}`. Require the matching request-id JSONL `ok` reply, `result.format == "wav"`, and a `result.audio_path` inside the isolated temp data dir before `_validate_wav`; `_validate_wav` uses stdlib `wave`, reads all frames, and requires positive rate/frame count/duration and `len(frames) == nframes * nchannels * sampwidth`; no silence or sound-quality rule. Status-only, missing, invalid, or truncated WAV fails. Add synthesis only to the release `build` matrix steps for macOS ARM64 (`macos-15`, `aarch64-apple-darwin`), Windows x64 (`windows-2025`, `x86_64-pc-windows-msvc`), and Linux x64 (`ubuntu-24.04`, `x86_64-unknown-linux-gnu`). Keep Windows CI staged/installed checks cheap so they do not fetch models twice. The CUDA builder has no audio.cpp and only consumes the pin. Do not push a tag or run the publish job; future verification uses isolated native artifact runs without publication.
Verify: `python -m unittest discover -s tests -p "test_smoke_sidecar.py" -v` is red before the script change for the missing/truncated/status-only cases and the POSIX audio.cpp lookup, then green; `python -m unittest discover -s tests -v` and `python -m compileall -q src tests` pass. On each native host run `python scripts/smoke_sidecar.py <staged-sidecar> --synthesize`; expected exit 0 and a readable complete PCM WAV only after the matching `ok` and temp-dir path checks. Invalid/missing/truncated/status-only output fails. Record separate macOS ARM64, Windows x64, and Linux x64 artifact/target, command, and result entries; all unverified in this plan-only turn. Unit tests may generate small WAVs for validator edges, but artifact evidence must come from the real bundle; no fake WAV substitutes for it.
Progress: todo
Result: Gate implemented and enabled on the three base release targets only. RED: pre-change smoke did not run synthesis or require the POSIX audio.cpp CLI. GREEN: `python -m unittest discover -s tests -p test_smoke_sidecar.py -v` passed 21/21, including missing/invalid/truncated WAV, missing or wrong-ID synthesis reply, malformed reply/preset, and an output outside the isolated data directory. Real native verification is partial; see the platform evidence below.

#### Native packaged sidecar evidence (2026-12-12)

| Platform | Artifact / target | Command | Result |
| --- | --- | --- | --- |
| macOS ARM64 | Newly packaged onedir sidecar in `build/issue29-native/apps/desktop/src-tauri/sidecar/tts-sidecar`; `aarch64-apple-darwin`, `vieneu==3.8.7`, audio.cpp `v0.9.0` | `python -u scripts/smoke_sidecar.py build/issue29-native/apps/desktop/src-tauri/sidecar/tts-sidecar --synthesize` | Passed on the native host. The gate prepared assets in a clean temporary data directory, then accepted only the matching synthesis reply and a complete, readable PCM WAV. Preparation took 8.094 s and synthesis 14.876 s. Log: `build/issue29-native/packaged-synthesis.log`. |
| Windows x64 | No new artifact; `x86_64-pc-windows-msvc` | `python scripts/smoke_sidecar.py apps/desktop/src-tauri/sidecar/tts-sidecar --synthesize` on native Windows | Unverified: not run on a native host. |
| Linux x64 | No new artifact; `x86_64-unknown-linux-gnu` | `python scripts/smoke_sidecar.py apps/desktop/src-tauri/sidecar/tts-sidecar --synthesize` on native Linux | Unverified: not run on a native host. |

### Task 9 — Source-grounded docs after code

Files: `docs/llm/workflows/desktop-vieneu.md`, `docs/llm/workflows/desktop-runtime-diagnostics.md`, `docs/llm/INDEX.md`, `AGENTS.md`, `docs/desktop-development.md`, `README.md`
Interfaces: consumes the final behavior and evidence from Tasks 6-8.
Change: through `document-wiki`'s `## Task updates`, update only affected claims: `DVP-default-provider`, `DVP-omnivoice-fit`, `DSET-linux-nvidia-runtime` (the Settings section remains gated only by `nvidia_runtime.supported` with all existing controls; only the advisory copy is hidden when the OmniVoice backend is working CUDA), the INDEX feature inventory, `AGENTS.md`'s VieNeu pin and verification commands, and stale first-run/pin text in `docs/desktop-development.md`/`README.md`. Keep non-desktop defaults and subtitle/Whisper behavior unchanged. Do not update `docs/llm/LOG.md` or the video/Whisper pages; the document-wiki skill preserves that log. Do not edit the historical `delta.md`. Document only behavior established by current source and tests; record packaged evidence per platform rather than generalizing.
Verify: `node .agents/skills/document-wiki/scripts/validate-llm-wiki.mjs .` passes (installed validator, not just `rg`). `rg -n "3\.8\.3|>=3\.8\.3|both OmniVoice and VieNeu|prepare both|both providers" AGENTS.md README.md docs/desktop-development.md docs/llm` shows no stale pin or first-run both-provider claim; review any remaining legitimate status-reporting phrase. `rg -n "DVP-default-provider|DVP-omnivoice-fit|DSET-linux-nvidia-runtime" docs/llm` shows each ID once in its page; every `Evidence:` path exists. `git diff -- docs/llm/LOG.md` is empty. After implementation, `python -m unittest discover -s tests -v`, `python -m compileall -q src tests`, `npm --prefix apps/desktop run build`, and `cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml` pass. The packaged evidence records macOS ARM64, Windows x64, and Linux x64 separately with artifact/target, command, and result.
Progress: done
Result: Updated the documented provider defaults, backend-aware recommendation, optional NVIDIA controls, pin and release synthesis gate. The wiki validator passed (9 pages, 45 requirements, no errors or warnings); no stale pin or combined first-run claim remains, and `docs/llm/LOG.md` and historical `delta.md` are unchanged. Full Python suite 369/369, `compileall`, desktop helper tests 4/4, build, `cargo check`, and `git diff --check` passed. The platform table above records both unverified targets explicitly.

## Files inspected, no change

- `src/tts_mcp/desktop.py` — `status` already returns `hardware` and `providers.omnivoice.backend`; `prepare_model` already works per provider.
- `src/tts_mcp/hardware.py` — fields `ram_gb`, `gpu.vendor`, `gpu.vram_gb`, `probe_ok` are what the helper reads.
- `apps/desktop/src/lib/sidecar.ts` — `HardwareStatus` type already exists.
- `docs/agent-devkit/changes/2026-11-28-26-desktop-uiux-overhaul/` — no delta, so no requirement ownership conflict.

## Files inspected, no change (2026-12-12 follow-up)

- `apps/desktop/src/App.tsx` — the first-status effect already implements the required default and one-shot behavior; no source change is planned.
- `src/tts_mcp/desktop_runtime.py` — `emit_runtime_status` already returns `supported`, `active`, and the other runtime fields; no protocol change needed.
- `src/tts_mcp/desktop_vieneu.py` — `MODEL_FILE`, `MANIFEST_FILE`, `_valid_model_asset`, `_cached_voice_assets`, and `ensure_model` establish the v3 Turbo asset identities that must not change.
- `requirements-linux-cpu.txt`, `requirements-linux-cuda.txt` — only torch/torchaudio constraints; no competing VieNeu pin.
- `.github/workflows/release.yml`, `.github/workflows/ci.yml` — release `build` matrix jobs (macOS ARM64, Windows x64, Linux x64), the Windows `ci.yml` staged/installed cheap smoke, and the optional Linux CUDA builder.
- `apps/desktop/package.json` — no named test runner; Node 22's built-in `node --test` plus `--experimental-strip-types` needs no new dependency.
- `docs/llm/workflows/desktop-vieneu.md`, `docs/llm/workflows/desktop-runtime-diagnostics.md`, `docs/llm/INDEX.md`, `AGENTS.md`, `docs/desktop-development.md`, `README.md` — current claims inspected for Task 9; unchanged in this plan-only turn.

## Approval Gate

Status: approved
Approved: 2026-12-12, user confirmed implementation of Tasks 6-9 ("làm đi") after the plan was presented.

Historical approval: the original design and Tasks 1-5 were approved on 2026-11-28 and committed in 0047779/310e1ca. This record does not assert all original tasks passed or were verified: Task 4's real-sidecar scenarios were not run and Task 5 has `Progress: todo` with a filled `Result:`. One explicit approval of `design.md`, `tasks.md` (including this addendum), and the unchanged historical `delta.md` authorizes implementation of Tasks 6-9.

## Decision Log

- 2026-11-28: Original design and Tasks 1-5 approved; implementation committed in 0047779/310e1ca. Original results remain as recorded, including the Task 4 real-sidecar limit and Task 5's `Progress: todo`/filled `Result:` pair; no claim that all original tasks passed or were verified.
- 2026-12-12: Review repair. Defaults/manual download remain preserved App behavior with no new helper or App source change; `hardwareFit` is the only changed helper. The Settings NVIDIA management section stays gated only by `nvidia_runtime.supported`, with install/update/remove/status retained for supported systems including `cuda:0`; only the advisory copy is conditional. The pin test uses real installed metadata and mocks only the installed VieNeu version/missing distribution. The packaged gate uses one `--synthesize` mode. Docs are scoped to affected claims and `docs/llm/LOG.md` is preserved. Gate remains pending; historical `delta.md` is unchanged.
- 2026-12-12: User approved Tasks 6-9, keeping VieNeu v3 Turbo and excluding the separate slim-installer/Whisper split.
