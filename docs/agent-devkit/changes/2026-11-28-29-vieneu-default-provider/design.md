# Default to VieNeu and offer OmniVoice by hardware fit

Issue: 29

## Goal

A new install downloads only VieNeu (about 0.2 GB) and reaches the synthesis
workspace without the OmniVoice package (about 4.5 GB: model 3.0 GB plus Whisper
1.5 GB, measured from the model folders). OmniVoice stays one click away and is
recommended only when the hardware snapshot and reported OmniVoice backend both
fit.

Measured on Apple Silicon with 32 GB RAM: OmniVoice took about 198 s for about
2 minutes of audio and VieNeu about 21 s, so a strong machine is a reason to
offer OmniVoice, not to force it.

## Scope

In scope:

- VieNeu is the default provider on a new install; an existing install keeps its
  current provider.
- The synthesis workspace needs only the selected provider to be ready. The
  first-run screen no longer prepares both providers with one action.
- Transcribe needs OmniVoice (its Whisper model lives in that package); when
  OmniVoice is not ready, Transcribe shows the setup screen with a sized install
  action for OmniVoice.
- The setup screen shows OmniVoice as optional with its download size and a fit
  label derived from the sidecar's `status.hardware` snapshot and reported
  OmniVoice backend.
- The workspace provider toggle and the Settings select button do not offer a
  provider that is not ready.
- English and Vietnamese copy, including the two sizes.
- Wiki delta: the both-provider gate is replaced.
- Follow-up (2026-12-12): release sidecars pin
  `vieneu==3.8.7`, and a packaged sidecar gate proves real VieNeu preset
  synthesis on each native release target. See `## Follow-up update`.

Out of scope:

- The MCP, REST and CLI default provider (still OmniVoice).
- Smoothing the download progress bar and checking real free disk space (found
  separately; the first run now downloads 0.2 GB, so they matter less).
- Splitting Whisper out of the OmniVoice package.
- Any sidecar protocol change; `status.hardware` and `prepare_model` exist.

## Behavior

> Follow-up (2026-12-12): the fit-label and NVIDIA-runtime-note
> rules below are superseded by `## Follow-up update`; the default-provider rule
> is extended there. The rest of this section still applies.

Default provider:

- With no stored provider choice, the app starts on VieNeu.
- When the first `status` arrives and there is still no stored choice, the app
  stores OmniVoice if its model is already ready (an install from before this
  change) and VieNeu otherwise. Storing the new-install default stops a later
  OmniVoice download from silently flipping the selection on the next launch.
  A stored choice is never overridden.

Gate:

- The synthesis workspace opens when the selected provider is ready (model,
  runtime and preprocessing, as `providerIsReady` defines it).
- Voice profiles, History, Settings and Logs stay reachable at all times, as
  today.
- Transcribe opens when OmniVoice is ready, regardless of VieNeu.
- Otherwise the setup screen is shown.

Setup screen:

- It lists both providers. The provider the user needs next is marked "needed to
  continue": the selected provider for synthesis, OmniVoice for Transcribe. The
  other is marked "optional".
- Each provider has its own download button, size, progress and error; there is
  no "prepare both" action.
- When the needed provider is not ready but the other one is, a button switches
  to the ready provider.
- OmniVoice shows a fit label from the hardware snapshot:
  - recommended: Apple Silicon (`gpu.vendor` is `apple`) with `ram_gb` at least
    16, or NVIDIA with `gpu.vram_gb` at least 8;
  - not recommended: the probe succeeded but neither condition holds;
  - no label: `probe_ok` is false or `hardware` is absent.
  The two thresholds are named constants in one place.
- When the fit is recommended because of NVIDIA and the OmniVoice provider's
  reported backend is not `cuda`, a note says the NVIDIA runtime must be
  installed in Settings for OmniVoice to run fast.
- OmniVoice can be downloaded on any hardware; the label never blocks or asks
  for confirmation.

Provider choice controls:

- The workspace provider toggle disables a provider that is not ready and says
  why (download it in Settings first).
- The Settings select button is disabled for a provider that is not ready; its
  download button is unchanged.

Seeding is unchanged: bundled seed import runs when OmniVoice becomes ready, and
VieNeu auto-seeding still requires both providers to be ready.

## Edge cases

- Existing install, stored `omnivoice`, but the OmniVoice model was removed: the
  setup screen shows OmniVoice as needed, with the switch button to VieNeu when
  VieNeu is ready.
- Existing install with both providers ready and a stored choice: no visible
  change.
- Hardware probe failed (`probe_ok` false) or the sidecar predates the field:
  no fit label, OmniVoice still downloadable.
- Intel Mac, or a machine with only an AMD or Intel GPU: `gpu` is null or another
  vendor, so the fit is not recommended.
- A provider download fails or is cancelled: the existing per-provider error and
  cancel behavior apply; the other provider's state is unaffected.
- Both downloads can still run at the same time when the user starts both.
- `status` not yet received: the setup screen shows the existing waiting state;
  no provider default is persisted until the first `status`.
- An engine failure (sidecar unavailable) keeps the existing retry behavior.

## Interfaces

- No sidecar request or response change. The UI reads `status.hardware` and
  `status.providers.omnivoice.backend`, which exist in the sidecar and in
  `apps/desktop/src/lib/sidecar.ts`.
- New pure TypeScript helper in `apps/desktop/src/lib/app-helpers.ts` that maps a
  hardware snapshot to `strong`, `weak` or `unknown`, plus the thresholds.
- `SetupScreen` props change: the `onPrepareAll` action is replaced by a
  per-provider prepare callback and a needed-provider indicator.
- New i18n keys in both `en` and `vi`; some existing setup keys are reworded
  because they say both models are required.
- Wiki: see `delta.md`.

## Verification

> Follow-up verification is in `## Follow-up update`; the checks below remain the
> historical 2026-11-28 verification record.

- `npm --prefix apps/desktop run build` (type check and build).
- A one-off check of the fit helper over: Apple Silicon 32 GB and 16 GB
  (strong), Apple Silicon 8 GB (weak), NVIDIA 8 GB VRAM (strong), NVIDIA 6 GB
  (weak), `gpu` null (weak), `probe_ok` false (unknown), hardware absent
  (unknown).
- A one-off Node check that every new key exists in both languages.
- Real UI run through the browser harness against the real sidecar, using a
  copy of the test data directory (never the user's real one), covering: no
  models (VieNeu default, setup shows VieNeu needed and OmniVoice optional with
  sizes); VieNeu only (workspace opens, Transcribe shows the sized OmniVoice
  install); both ready (no visible change); OmniVoice ready with no stored
  choice (stays OmniVoice); the fit label for strong, weak and unknown hardware
  by rewriting the `status` response in the harness bridge.
- Limit: a real model download is not run, so live progress and failure behavior
  are not exercised.
- `python -m unittest discover -s tests -v` and `python -m compileall -q src
  tests` still pass (no Python change is planned).

## Follow-up update (2026-12-12)

Records the #29 acceptance review and the pending `DVP-omnivoice-fit` update.
It supersedes the hardware-only fit rule and the setup-screen NVIDIA note above.
Historical Tasks 1-5 results and `delta.md` are unchanged.

- Defaults: the existing one-shot App behavior is preserved. With no stored
  `volo-ai.provider`, the first `status` persists `omnivoice` only when
  `providers.omnivoice.model_ready` is true (legacy install) and `vieneu`
  otherwise. A stored value is never overridden by a later OmniVoice download,
  backend refresh, or hardware refresh. No recommendation-driven fetch, switch,
  or runtime install.
- Fit: `hardwareFit(hardware, omniBackend)` is the only changed helper.
  `strong` only for Apple Silicon with sidecar-reported `ram_gb` at least 16 and
  OmniVoice backend `mps`, or NVIDIA with `gpu.vram_gb` at least 8 and backend
  `cuda` or `cuda:<index>`. `weak` on a usable snapshot for CPU, mismatch,
  below-threshold, or absent/unknown/unrecognized backend; `unknown` when the
  probe failed or hardware is absent. Capacities are the sidecar-reported
  totals; no conversion or multi-GPU aggregation. OmniVoice stays manually
  downloadable on every machine.
- Settings: the existing NVIDIA management section stays gated only by
  `nvidia_runtime.supported`. Keep the section and its existing install/update/
  remove/status controls and active state for supported systems, including
  OmniVoice backend `cuda:0`. Remove the SetupView note. Hide only the advisory
  copy that prompts installation when the OmniVoice backend is working CUDA;
  unsupported systems show no hint. No automatic install.
- Pin: `desktop-vieneu = ["vieneu==3.8.7"]`. `_check_build_environment` keeps
  reading real installed project metadata; tests filter to the real VieNeu entry
  and mock only the installed VieNeu version/missing distribution, with no
  hand-written spec. 3.8.3/3.8.6/2.x/missing fail; 3.8.7 passes.
  Base platform and optional CUDA builders consume the same extra without scope
  changes. VieNeu v3 Turbo model/manifest/cache identities and valid assets are
  unchanged.
- Packaged gate: add one `--synthesize` mode to the existing release smoke
  script. Run the actual staged bundle in a fresh temp data dir with
  `TTS_MCP_AUDIOCPP_PATH` removed; call `prepare_model`, require VieNeu ready
  and a non-empty preset list from `status`, use the default or first valid
  preset, then send a short Vietnamese `provider: "vieneu"` WAV synthesis with
  `language: "vi"`. Require the matching request-id `ok` reply and a WAV path
  inside the temp data dir before validating readable PCM: positive rate/frame
  count/duration and payload length equal to `nframes * nchannels * sampwidth`;
  status-only, missing, invalid, or truncated WAV fails. No fake WAV substitutes
  for the real artifact. Record macOS ARM64, Windows x64, and Linux x64 evidence
  separately; all unverified in this plan-only turn. Do not trigger publication;
  the CUDA builder has no audio.cpp and only consumes the pin.
- Verification: `node --experimental-strip-types --test
  apps/desktop/tests/app-helpers.test.ts`; `python -m unittest discover -s tests
  -p "test_build_sidecar.py" -v`; `python -m unittest discover -s tests -p
  "test_smoke_sidecar.py" -v`; `python scripts/smoke_sidecar.py
  <staged-sidecar> --synthesize` per native host; AGENTS.md commands; the
  document-wiki validator after docs. No CLI/MCP/REST default, subtitle, or
  Whisper change.

## Related context

- [Desktop speech providers](../../../llm/workflows/desktop-vieneu.md)
- [Desktop video transcription](../../../llm/workflows/desktop-video-transcription.md)
- [Desktop UI shell](../../../llm/workflows/desktop-ui-shell.md)

## Previous work

- [Hardware snapshot in sidecar status](../archive/2026-11-28-hardware-snapshot/delta.md) —
  supplies `status.hardware`; this change reads it. That work is still
  uncommitted in the working tree and must land with or before this change.
