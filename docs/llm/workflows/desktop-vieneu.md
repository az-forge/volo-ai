# Desktop speech providers

## Requirements

### DVP-default-provider

The desktop UI SHALL store a provider choice on the first sidecar status when none is stored — OmniVoice when its `model_ready` flag is true, VieNeu otherwise — and keep a stored choice through later provider readiness and backend refreshes.

#### Scenario: new install

- GIVEN no provider choice is stored and the first status reports OmniVoice `model_ready` false
- WHEN the first sidecar status arrives
- THEN VieNeu is stored and selected, and a later OmniVoice download or readiness change does not change the selection

#### Scenario: OmniVoice model already ready

- GIVEN no provider choice is stored and the first status reports OmniVoice `model_ready` true, regardless of its other readiness flags
- WHEN the first sidecar status arrives
- THEN OmniVoice is stored and stays the selected provider

#### Scenario: stored choice

- GIVEN a provider choice is stored
- WHEN the app starts or later status refreshes change provider readiness or backends
- THEN that choice is kept

Evidence: `apps/desktop/src/App.tsx`

### DVP-desktop-emotion-cues

Desktop Synthesize SHALL expose VieNeu-only cue buttons that copy the
canonical laugh, sigh and throat-clear emoji to the clipboard and convert
supported emoji only in the outgoing VieNeu request, preserving the original
script and session take.

#### Scenario: copy and render

- GIVEN VieNeu is selected
- WHEN the user activates a cue button, pastes the emoji into the script and renders
- THEN the button copies exactly the canonical emoji without modifying or refocusing the draft, confirms only on a successful write
- AND 😂, 🤣, 😆 and 🤭 map to `[cười]`, 😮‍💨 to `[thở dài]` and 🗣 with or without the emoji selector to `[hắng giọng]`
- AND existing manual tags and unrelated emoji are not rewritten

#### Scenario: change provider

- GIVEN a draft containing emoji
- WHEN the user selects OmniVoice and renders
- THEN the cue buttons are hidden and the original text is sent unchanged

Evidence: `apps/desktop/src/components/views/WorkspaceView.tsx`, `apps/desktop/src/App.tsx`, `apps/desktop/src/lib/app-helpers.ts`, `apps/desktop/tests/app-helpers.test.ts`

### DVP-omnivoice-fit

The desktop setup screen SHALL show OmniVoice's download size with a fit label combining the sidecar hardware snapshot with the reported OmniVoice compute backend — recommended only on Apple Silicon with at least 16 GB RAM while OmniVoice reports `mps`, or on an NVIDIA GPU with at least 8 GB VRAM while OmniVoice reports `cuda` or `cuda:N` — not recommended on other probed hardware or backends, and absent when the probe failed, without blocking OmniVoice on any hardware.

#### Scenario: strong machine on the matching backend

- GIVEN the hardware snapshot reports Apple Silicon with 16 GB or more RAM and OmniVoice reports the `mps` backend
- WHEN the setup screen lists OmniVoice
- THEN it shows the download size and a recommended label

#### Scenario: NVIDIA on a CUDA backend

- GIVEN the hardware snapshot reports an NVIDIA GPU with 8 GB or more VRAM and OmniVoice reports `cuda` or `cuda:N`
- WHEN the setup screen lists OmniVoice
- THEN it shows the download size and a recommended label

#### Scenario: strong hardware on a non-matching backend

- GIVEN the hardware snapshot reports a strong condition but OmniVoice reports another backend — Apple Silicon on `metal` or `cpu`, NVIDIA on `mps` or `metal`, or an absent or unrecognized backend
- WHEN the setup screen lists OmniVoice
- THEN it shows the download size and a not-recommended label, and the download button still works

#### Scenario: other probed hardware

- GIVEN the hardware snapshot succeeded and reports neither strong condition
- WHEN the setup screen lists OmniVoice
- THEN it shows the download size and a not-recommended label, and the download button still works

#### Scenario: probe failed

- GIVEN the hardware snapshot reports `probe_ok` false or is absent
- WHEN the setup screen lists OmniVoice
- THEN it shows the download size and no fit label

Evidence: `apps/desktop/src/lib/app-helpers.ts`, `apps/desktop/tests/app-helpers.test.ts`, `apps/desktop/src/components/views/SetupView.tsx`, `apps/desktop/src/lib/sidecar.ts`

### DVP-profile-availability

The desktop UI SHALL expose the shared voice library while the sidecar is
online, even when the selected provider is not ready.

#### Scenario: open saved profiles before model preparation

- GIVEN the sidecar reports status and the selected provider is not ready
- WHEN the user opens Voice Profiles from the setup screen
- THEN the app loads saved profiles so they can be inspected or deleted

Evidence: `apps/desktop/src/App.tsx`, `apps/desktop/src/lib/sidecar.ts`, `src/tts_mcp/desktop.py`

### DVP-provider-preparation

The desktop UI SHALL persist the selected provider and download model assets
only after the user explicitly starts preparation.

#### Scenario: select a provider without preparing it

- GIVEN the user selects VieNeu in the desktop app
- WHEN the user has not started preparation
- THEN the app stores the selection and does not download model assets

Evidence: `apps/desktop/src/App.tsx`, `tests/test_desktop_vieneu.py`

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

### DVP-provider-selection

The desktop sidecar SHALL accept only `omnivoice` or `vieneu` for
`prepare_model` and `synthesize` requests and reject unknown or missing IDs
before provider work.

#### Scenario: unknown provider rejected

- GIVEN a sidecar request has an unknown or missing provider
- WHEN it requests preparation or synthesis
- THEN the sidecar returns `invalid_input` without invoking either provider

Evidence: `src/tts_mcp/desktop.py`, `tests/test_desktop.py`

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

### DVP-provider-surface

The desktop and terminal interfaces SHALL keep their provider support split:
the desktop offers OmniVoice and VieNeu, while standalone CLI generation uses
OmniVoice only.

#### Scenario: choose a desktop provider

- GIVEN the user opens the desktop workspace
- WHEN the provider selector is displayed
- THEN it offers OmniVoice and VieNeu with VieNeu selected by default on a new install

#### Scenario: generate through the standalone CLI

- GIVEN the user invokes a terminal generation command
- WHEN the command runs
- THEN it uses OmniVoice without a provider selector

Evidence: `apps/desktop/src/App.tsx`, `src/tts_mcp/cli.py`, `tests/test_cli.py`, `tests/test_desktop.py`

### DVP-saved-preset-routing

The desktop sidecar SHALL route a saved VieNeu preset profile to its stored
preset ID for VieNeu and use its saved reference WAV and transcript for
OmniVoice when present.

#### Scenario: synthesize a seeded profile with VieNeu

- GIVEN a saved VieNeu profile has a preset ID and generated reference audio
- WHEN the desktop selects the VieNeu provider
- THEN the sidecar invokes the existing manifest-preset path with its stored ID

#### Scenario: synthesize a seeded profile with OmniVoice

- GIVEN a saved VieNeu profile has reference audio and its transcript
- WHEN the desktop selects OmniVoice
- THEN the sidecar generates from that audio and transcript

#### Scenario: use a preset-only profile with OmniVoice

- GIVEN a saved VieNeu profile has no reference audio
- WHEN the desktop selects OmniVoice
- THEN the sidecar returns guidance to use VieNeu or seed the profile

Evidence: `src/tts_mcp/desktop.py`, `src/tts_mcp/engine.py`, `tests/test_desktop.py`

### DVP-synthesis-execution

The desktop sidecar SHALL run each `synthesize` request on a worker thread so
the request loop stays responsive during rendering, serialize provider
execution through the provider locks, abort a waiting-for-lock synthesis on
`cancel`, and let a render in flight complete uninterrupted.

#### Scenario: status during rendering

- GIVEN a `synthesize` request is rendering on a worker
- WHEN a `status` or `list_voices` request arrives
- THEN the loop answers it without waiting for the render

#### Scenario: cancel a queued synthesis

- GIVEN a `synthesize` request is waiting for its provider lock
- WHEN a `cancel` request names its id
- THEN the waiting request raises cancellation and answers `cancelled`

#### Scenario: render in flight is not interrupted

- GIVEN a `synthesize` request has acquired its provider lock
- WHEN a `cancel` request names its id
- THEN the render continues to completion and answers normally

Evidence: `src/tts_mcp/desktop.py`, `src/tts_mcp/engine.py`, `src/tts_mcp/desktop_vieneu.py`, `tests/test_desktop.py`

### DVP-vieneu-backend

VieNeu SHALL select its `audiocpp_cli` backend per platform: the official
macOS builds bundle a CLI compiled with CPU and Metal (embedded Metal
library), macOS synthesis prefers `metal` when the CLI's `backends:` line
lists it and retries `cpu` once when the Metal render fails or leaves a
missing or invalid WAV, and every other platform and non-Metal CLI stays on
`cpu` without Metal probing.

#### Scenario: macOS package builds a Metal-capable CLI

- GIVEN the macOS local build or release job runs
- WHEN it compiles the pinned audio.cpp v0.9.9 CLI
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

### DVP-vieneu-generation-config

The desktop SHALL keep VieNeu generation settings separate from OmniVoice settings, validate the VieNeu sampler fields, and forward them only as VieNeu audio.cpp request options.

#### Scenario: configure VieNeu sampling

- GIVEN the user selects VieNeu and changes one or more sampler controls
- WHEN the app synthesizes speech
- THEN it sends only the changed VieNeu values in `vieneu_config`, which the sidecar maps to `--request-option` arguments

#### Scenario: reject cross-provider or invalid configuration

- GIVEN a request supplies `vieneu_config` to OmniVoice or supplies an invalid VieNeu value
- WHEN the sidecar validates the synthesis request
- THEN it returns `invalid_input` before invoking synthesis

Evidence: `apps/desktop/src/App.tsx`, `apps/desktop/src/lib/sidecar.ts`, `src/tts_mcp/desktop.py`, `src/tts_mcp/desktop_vieneu.py`, `tests/test_desktop.py`, `tests/test_desktop_vieneu.py`

### DVP-vieneu-output-contract

VieNeu synthesis SHALL accept only WAV or MP3 output and save converted audio
from a readable 48 kHz WAV produced by `audiocpp_cli`.

#### Scenario: export VieNeu audio

- GIVEN VieNeu produces a readable 48 kHz WAV and the requested output is WAV
  or MP3
- WHEN synthesis completes
- THEN the sidecar saves the selected format and returns its path and format

Evidence: `src/tts_mcp/desktop_vieneu.py`, `src/tts_mcp/convert.py`, `tests/test_desktop_vieneu.py`

### DVP-vieneu-seed-pack

Volo AI SHALL let the user seed every preset in the validated local VieNeu manifest as one saved profile containing its preset ID and a generated Clone reference WAV with its transcript, and show the preset's human-readable manifest name in Voice Profiles.

#### Scenario: seed the VieNeu catalog

- GIVEN VieNeu's model, preprocessing, runtime, and manifest are ready and no preset ID or generated profile name is ambiguous
- WHEN the user starts Seed VieNeu voices
- THEN the app saves one provider-capable profile per manifest preset, reports per-preset progress, and stores generated WAVs outside Audio History

#### Scenario: repeat or resume a seed run

- GIVEN a previous run already saved valid profiles for some preset IDs
- WHEN the user starts Seed VieNeu voices again
- THEN the app reuses those profiles and WAVs, creates no duplicate profile or WAV, and retries only missing or invalid entries

#### Scenario: concurrent seed requests for one preset

- GIVEN no saved profile exists for a manifest preset
- WHEN two Seed VieNeu voices requests process that preset concurrently
- THEN both requests resolve to the same profile identity and only one profile and one valid WAV are persisted

#### Scenario: continue after a preset failure

- GIVEN generating one preset's reference WAV fails or the batch is cancelled
- WHEN the seed operation returns
- THEN successful profiles remain saved and the result identifies failed or unfinished preset IDs for a later retry

#### Scenario: preserve a conflicting profile

- GIVEN a Clone or Design profile already uses the stable name for a preset
- WHEN the user seeds the catalog
- THEN the existing profile remains unchanged and the preset is reported as unresolved without adding a duplicate profile

Evidence: `apps/desktop/src/App.tsx`, `apps/desktop/src/lib/sidecar.ts`, `src/tts_mcp/desktop.py`, `src/tts_mcp/desktop_vieneu.py`, `tests/test_desktop.py`, `tests/test_desktop_vieneu.py`

### DVP-vieneu-voice-modes

VieNeu synthesis SHALL accept a validated manifest preset, a saved Clone
profile, or one-off reference audio, and reject saved Design profiles and
OmniVoice-only generation controls.

#### Scenario: use a saved Clone profile

- GIVEN the voice library contains a Clone profile with reference audio
- WHEN VieNeu synthesizes from that profile
- THEN it uses the profile audio without a transcript

Evidence: `src/tts_mcp/desktop_vieneu.py`, `src/tts_mcp/desktop.py`, `tests/test_desktop.py`, `tests/test_desktop_vieneu.py`

## Flow

1. The UI asks the sidecar for `status`, displays both providers, and persists
   the selected provider as `volo-ai.provider`. A new install selects VieNeu;
   an install with no stored choice selects OmniVoice when its model is already
   ready. The synthesis workspace is available when the selected provider
   reports model, runtime, and preprocessing readiness; Transcribe is available
   when OmniVoice is ready. Status also reports each
   provider's compute backend — OmniVoice's detected device and the backend
   VieNeu selects for its current CLI (`metal` on a Metal-capable macOS CLI,
   `cpu` otherwise and after a successful CPU fallback) — plus best-effort
   engine peak RSS and GPU memory once a model is loaded, without triggering
   a model load. On Windows the packaged
   sidecar installs PyPI's CPU-only torch, whose `torch/version.py` stamp
   records no CUDA build, so `status` reports `cpu` from that stamp without
   importing torch; other platforms and uncertain builds fall back to exact
   `_detect_device()` detection. MCP provider behavior
   is documented in the [MCP voice library](mcp-voice-library.md).
2. The setup screen lists the needed provider first and marks the other as
   optional. Each provider has its own download action, size, progress, and
   error; the UI sends `prepare_model` only for the provider the user asks to
   download. The sidecar allows one active preparation per provider, so
   OmniVoice and VieNeu can download together when the user starts both while
   duplicate downloads for one provider are rejected. Existing complete assets
   are reused. VieNeu downloads its pinned GGUF, manifest, listed preset assets,
   and CAM++ speaker encoder; progress and cancellation use the JSONL stream.
   Settings can still prepare one provider on demand.
3. For synthesis, the sidecar validates the requested provider and voice mode.
   Direct presets and seeded VieNeu profiles use their manifest ID. When
   OmniVoice is selected, a seeded profile uses its stored reference WAV and
   transcript; a preset-only profile returns guidance to select VieNeu or seed
   the voice. Clone profiles without a VieNeu preset ID use their reference
   audio with VieNeu. One-off references are normalized before VieNeu calls
   `audiocpp_cli`. Design profiles are not supported by VieNeu.
4. The `synthesize` request runs on a worker thread so the JSONL loop keeps
   answering `status` and other requests while a render is in flight.
   OmniVoice rendering serializes behind the engine's inference lock and
   VieNeu behind the provider's synthesis lock. A `cancel` request aborts a
   synthesis that is still waiting for its provider lock and answers
   `cancelled`; a render that already holds the lock completes uninterrupted.
   The provider phonemizes text and, when an `audiocpp_server` executable sits
   beside the CLI (`audiocpp-server-<target>` in desktop builds,
   `TTS_MCP_AUDIOCPP_SERVER_PATH` to override, `TTS_MCP_AUDIOCPP_SERVER=0` to
   turn it off), sends the request to that warm server on `127.0.0.1` so the
   model stays loaded between renders (`audiocpp_server.AudioCppServer`). The
   server stops after the same idle time as the other models (Settings, else
   `TTS_MCP_IDLE_UNLOAD_SECONDS`) and with the
   sidecar (a shell watchdog on macOS and Linux, a kill-on-close job object on
   Windows). If the server fails to start or returns an error, that render
   falls back to the CLI and the server stays off until its binary or the
   model file changes. Otherwise the provider invokes `audiocpp_cli` with its
   `tts` task.
   On macOS it prefers `--backend metal` when the CLI's `--version` `backends:`
   line lists Metal, and retries once with `--backend cpu` when the Metal
   render fails or leaves a missing or invalid WAV; other platforms and
   CPU-only CLIs run once on `cpu`. It requires a readable 48 kHz WAV, then
   writes WAV or MP3 through `save_audio` and returns `{audio_path, format}`.
5. With VieNeu selected, the workspace exposes separate sampler controls for
   temperature, top-k, top-p, repetition penalty and window, sampling mode, and
   an optional seed. Its defaults are `0.8`, `25`, `0.95`, `1.2`, `64`, and
   sampling enabled; an empty seed leaves the audio.cpp random default. The app
   sends only values changed from those defaults in `vieneu_config`, and the
   sidecar validates the whitelist before adding VieNeu `--request-option`
   arguments.
6. The desktop editor maps supported emoji from the picker, typing, or paste
   to native VieNeu tags on the outgoing request only. This works with presets,
   saved Clone profiles, and one-off reference files, for either WAV or MP3.
   Cues are experimental: VieNeu may ignore them, and a cue on its own is not
   guaranteed to produce an audible sound.

## State changes

- The selected provider is stored in browser local storage. Profile data stays
  in the shared SQLite voice library. A preset-only profile stores its name and
  manifest ID; a seeded profile also owns its generated reference WAV and
  transcript. Seeding does not copy or change VieNeu model assets.
- VieNeu sampler drafts stay in app memory for the current session, including
  when switching providers; they are not written to local storage or saved
  voice profiles.
- OmniVoice and VieNeu model assets are stored under `models/omnivoice` and
  `models/vieneu` in the Tauri app-data directory passed to the sidecar through
  `TTS_MCP_DATA_DIR`. Rebuilding the app with the same bundle identifier keeps
  this directory and its downloaded assets.
- VieNeu assets are stored below `models/vieneu`. Derived speaker embeddings
  for reference cloning are cached below `models/vieneu/speaker-embeddings` by
  source audio content hash.
- Generated files are stored below the configured data directory's `outputs`.
  Selecting one-off reference audio does not add a profile.
- The draft, Copy action, and session take retain the original emoji. Audio
  History stores the successful request's text, so its titles and search use
  the converted tags rather than the emoji for those VieNeu renders.

## Side effects

- VieNeu preparation downloads the pinned repository assets declared by
  `src/tts_mcp/desktop_vieneu.py`.
- Per-provider preparation uses the existing app-data model directories and can
  download OmniVoice and VieNeu assets at the same time when the user starts
  both. Complete provider assets are skipped by each provider's readiness check.
- Reference files are normalized by FFmpeg to mono, 48 kHz PCM WAV in a
  temporary directory. The temporary file is removed after the CLI call.
- Each VieNeu synthesis uses the warm `audiocpp_server` when it is bundled,
  and otherwise starts the bundled or configured `audiocpp_cli`, preferring
  its Metal backend on macOS with one CPU retry.
  The desktop release stages the native binary beside the Python sidecar. The
  frozen sidecar restores pre-launch library-path environment values at
  startup so spawned helpers such as FFmpeg and `audiocpp_cli` resolve their
  own libraries instead of the bundled ones.
- Each release build-matrix target smoke-verifies its staged sidecar folder
  with `scripts/smoke_sidecar.py --synthesize`: the bundled FFmpeg and exactly
  one `audiocpp-cli-<target>` binary must pass their launch checks, and the
  sidecar must answer an invalid-JSON probe, complete `prepare_model` and a
  ready `status`, and run a real VieNeu `synthesize` that writes a complete
  readable PCM WAV inside an isolated data directory. Local build scripts and
  routine CI run the same gate without `--synthesize` (launch checks plus a
  status probe only).
- VieNeu status caches its expensive probes — the `audiocpp_cli --help` run,
  the macOS `--version` `backends:` line parse, and the preset/model asset
  reads — keyed by the probed files' paths, modification times, and sizes, so
  repeated `status` requests stay cheap and invalidate automatically when a
  probed file changes. A successful CPU retry also rewrites the cached backend
  to `cpu` until the CLI binary changes.
- Model download progress events are throttled to roughly ten per second,
  except first and terminal updates, while cancellation is still checked on
  every progress tick.
- Changed VieNeu sampler fields and an optional seed are passed through the
  request options interface; default sampler values are omitted so the CLI
  keeps its defaults.
- Voice Profiles seeding runs locally after readiness checks, stores WAVs with
  profile assets, and does not add them to Audio History.
- Synthesis writes an output file. MP3 conversion uses the existing FFmpeg and
  pydub path.

## Authorization & constraints

- The desktop sidecar is a local JSONL process and has no account or remote
  authorization layer.
- Supported synthesis languages are English and Vietnamese. VieNeu outputs
  WAV or MP3; reference files may be WAV, MP3, FLAC, or OGG.
- VieNeu readiness requires a valid GGUF, local manifest, every listed preset
  reference-code and speaker-embedding file, the CAM++ encoder, an available
  audio.cpp runtime, and preprocessing support. Status reports these aspects
  separately.
- VieNeu preset IDs are validated against the manifest at save and synthesis
  boundaries. Clone profiles work with either provider; Design profiles work
  with OmniVoice only. Seeded VieNeu profiles route to the preset ID with
  VieNeu and to their WAV/transcript with OmniVoice; preset-only profiles need
  VieNeu.
- VieNeu does not consume OmniVoice speed or generation settings and does not
  apply speed post-processing. `vieneu_config` is accepted only for VieNeu and
  is restricted to its sampler fields. The standalone CLI remains
  OmniVoice-only.

## Error paths

- Missing or unknown provider IDs return `invalid_input` before provider work.
- An invalid manifest exposes no preset list. Invalid or incomplete assets
  remain not-ready and can be retried; cancellation leaves valid partial files
  available for retry.
- The setup screen stays visible while the selected provider (or OmniVoice for
  Transcribe) is not ready. A download error is shown for its provider and can
  be retried; a second active download for the same provider returns `busy`
  while downloads for the other provider remain independent.
- Missing audio.cpp runtime or VieNeu preprocessing is reported in status. A
  missing CLI output or unreadable/non-48 kHz WAV fails synthesis, and an
  incomplete final output is removed.
- Seeding requires the manifest, model, preprocessing, and runtime to be ready;
  it does not download assets. Per-preset errors and unfinished IDs remain
  visible so the user can retry.
- Unknown presets, missing references, unsupported Design profiles, invalid
  language or format, incompatible generation settings, and malformed or
  cross-provider sampler settings return structured errors before inference.
- A `cancel` naming a synthesis that still waits for its provider lock answers
  `cancelled`; a render in flight is not interruptible, so cancelling it makes
  the desktop client restart the sidecar after a short grace period.

## Tests

- `tests/test_desktop.py` checks provider status, provider-ID validation,
  concurrent provider preparation and per-provider progress, provider routing,
  seeded-profile asset selection, pure-preset OmniVoice
  guidance, Design rejection, seed retries/cancellation, and preparation
  behavior. It also covers the synthesis worker lane — answering `status`
  while a render holds the provider lock and cancelling a queued render — and
  the status backend and memory telemetry.
- `tests/test_desktop_vieneu.py` checks asset and manifest validation,
  cancellation and retry, runtime reporting, preset and Clone synthesis,
  reference normalization, VieNeu sampler validation and request-option
  mapping, output cleanup, and 48 kHz WAV/MP3 paths. It also covers the status
  probe cache invalidation, the throttled download progress, and backend
  selection — Metal on a Metal-capable macOS CLI, CPU on a CPU-only CLI, a
  failed probe, and non-macOS platforms, plus the Metal-to-CPU retry and its
  backend reporting.
- `tests/test_build_local_scripts.py` checks that the macOS audio.cpp build
  uses the embedded-Metal flag set and that packaging selects the
  `macos-metal-release` binary over a stale `macos-cpu-release` one.
- `tests/test_desktop.py` checks that VieNeu configuration routes to the VieNeu
  adapter and is rejected by OmniVoice before engine generation.
- `tests/test_build_sidecar.py` checks target-named sidecar and audio.cpp
  staging and collection of the optional VieNeu packages.
- `tests/test_smoke_sidecar.py` checks the package smoke gate: bundled FFmpeg
  and `audiocpp-cli-<target>` launch checks that reject backup or prefix-only
  names, the JSONL status probe, and the `--synthesize` path — matching reply
  IDs, typed provider readiness and preset selection, the audio path staying
  inside the isolated data dir, and complete PCM WAV validation.
- `tests/test_cli.py` covers terminal command behavior and VieNeu preset
  profile labels.
- `tests/test_engine.py` covers the OmniVoice device hint behind `status`: a
  Windows torch package whose `version.py` stamp records no CUDA build
  reports `cpu` without importing torch, while CUDA-stamped, uncertain, and
  non-Windows installs defer to `_detect_device()`.

## Related

- [Architecture overview](../architecture/overview.md)
- [MCP voice library](mcp-voice-library.md)

## Sources

- `src/tts_mcp/desktop.py`
- `src/tts_mcp/desktop_vieneu.py`
- `src/tts_mcp/engine.py`
- `src/tts_mcp/convert.py`
- `scripts/smoke_sidecar.py`
- `scripts/build_local_common.sh`
- `tests/test_desktop.py`
- `tests/test_desktop_vieneu.py`
- `tests/test_smoke_sidecar.py`
- `src/tts_mcp/cli.py`
- `apps/desktop/src/App.tsx`
- `apps/desktop/src/lib/i18n.ts`
- `apps/desktop/src/lib/sidecar.ts`
- `apps/desktop/src-tauri/tauri.conf.json`
- `scripts/build_sidecar.py`
- `pyproject.toml`
- `tests/test_build_sidecar.py`
- `tests/test_build_local_scripts.py`
- `tests/test_cli.py`
- `tests/test_engine.py`
- `.github/workflows/release.yml`
- `apps/desktop/src/lib/app-helpers.ts`
- `apps/desktop/tests/app-helpers.test.ts`
- `apps/desktop/src/components/views/SetupView.tsx`
- `apps/desktop/src/components/views/WorkspaceView.tsx`
- `apps/desktop/src/components/views/SettingsView.tsx`
