# Default to VieNeu and offer OmniVoice by hardware fit

Issue: 29

## Goal

A new install downloads only VieNeu (about 0.2 GB) and reaches the synthesis
workspace without the OmniVoice package (about 4.5 GB: model 3.0 GB plus Whisper
1.5 GB, measured from the model folders). OmniVoice stays one click away and is
recommended only on machines the hardware snapshot rates as strong.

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
  label derived from the sidecar's `status.hardware` snapshot.
- The workspace provider toggle and the Settings select button do not offer a
  provider that is not ready.
- English and Vietnamese copy, including the two sizes.
- Wiki delta: the both-provider gate is replaced.

Out of scope:

- The MCP, REST and CLI default provider (still OmniVoice).
- Smoothing the download progress bar and checking real free disk space (found
  separately; the first run now downloads 0.2 GB, so they matter less).
- Splitting Whisper out of the OmniVoice package.
- Any sidecar protocol change; `status.hardware` and `prepare_model` exist.

## Behavior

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

## Related context

- [Desktop speech providers](../../../llm/workflows/desktop-vieneu.md)
- [Desktop video transcription](../../../llm/workflows/desktop-video-transcription.md)
- [Desktop UI shell](../../../llm/workflows/desktop-ui-shell.md)

## Previous work

- [Hardware snapshot in sidecar status](../archive/2026-11-28-hardware-snapshot/delta.md) —
  supplies `status.hardware`; this change reads it. That work is still
  uncommitted in the working tree and must land with or before this change.
