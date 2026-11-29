# Reference clip duration and advisory tasks

## Design

[Reference clip duration and advisory](design.md)

## Global Constraints

- The advisory is informational only: it never disables Save or any other control and never raises an error.
- Range is 3.0 s to 10.0 s; both bounds are inside the "fine" range, so only durations below 3.0 s or above 10.0 s show the banner. The two values are named constants in one place.
- The banner copy names OmniVoice; no VieNeu-specific limit is claimed.
- The duration is shown with one decimal (for example `6.2 s`); lossy formats are not described as exact.
- If `inspect_audio` fails for any reason, the form shows nothing extra.
- Scope is the Voice Profiles clone form only. No Workspace, MCP, REST or CLI change.
- New request `{"type": "inspect_audio", "path": string}` returns `{"duration_seconds": number}`; errors reuse `invalid_input` and `not_found`. It is read-only and needs no lock or cancellation.
- All new user-facing strings exist in both `en` and `vi`.

## Impact map

Entry: `src/tts_mcp/desktop.py::dispatch_request` (new `inspect_audio` branch) and `apps/desktop/src/App.tsx` (`refAudio` state, set by `chooseReference`) feeding `apps/desktop/src/components/views/VoiceProfilesView.tsx`.
Flow: user picks a file in `chooseReference` → `setRefAudio` → new `useQuery` in `App.tsx` → sidecar `inspect_audio` → `desktop.py::_validate_reference_audio` (extension and readability check) → `soundfile.info` → `{duration_seconds}` → `refAudioSeconds` prop → `VoiceProfilesView` shows duration and, outside 3-10 s, an info `StatusBanner`. `importVoiceFile` also sets `refAudio`, so it triggers the same cheap query.
State changes: none found (read-only; query result held in React Query cache).
External effects: none found.
Change candidates: `src/tts_mcp/desktop.py`, `tests/test_desktop.py`, `apps/desktop/src/lib/sidecar.ts`, `apps/desktop/src/lib/app-helpers.ts`, `apps/desktop/src/App.tsx`, `apps/desktop/src/components/views/VoiceProfilesView.tsx`, `apps/desktop/src/lib/i18n.ts`; docs under `docs/llm/`.
Verification: `python -m unittest discover -s tests -v`; `python -m compileall -q src tests`; `npm --prefix apps/desktop run build`; browser-harness check against the real sidecar. Baseline before the first edit: the working tree already holds uncommitted user changes (`desktop.py`, `hardware.py`, `sidecar.ts`, docs, and the other open change folders); record existing failures and do not revert those changes.
Verified at: cc5a4cea7387d1ab1b317a64fc41a3cb494e67a4

## Tasks

### Task 1 — Sidecar `inspect_audio` operation

Files: `src/tts_mcp/desktop.py::dispatch_request`, `tests/test_desktop.py`
Interfaces: produces the `inspect_audio` request and `{duration_seconds}` result for Task 2.
Change: add an `inspect_audio` branch beside `list_voices`. It validates `request["path"]` with `_validate_reference_audio`, reads the clip header with `soundfile.info`, and returns `duration_seconds` rounded to 3 decimals. Missing `path` and invalid values follow the existing `KeyError`/`ValueError` to `invalid_input` mapping; a missing file follows `FileNotFoundError` to `not_found`.
Verify: `python -m unittest tests.test_desktop -v` with new cases, each failing first:
- a generated 2 s mono WAV → response ok and `duration_seconds` equals 2.0 within 2 decimal places.
- path `notes.txt` → error code `invalid_input`.
- request with no `path` → error code `invalid_input`, message `Missing field: path`.
- path `missing.wav` that does not exist → error code `not_found`.
Progress: todo
Result: none

### Task 2 — TypeScript contract, thresholds and query

Files: `apps/desktop/src/lib/sidecar.ts`, `apps/desktop/src/lib/app-helpers.ts`, `apps/desktop/src/App.tsx`, `apps/desktop/src/components/views/VoiceProfilesView.tsx` (prop type only)
Interfaces: consumes Task 1; produces `refAudioSeconds: number | null` and `referenceAdvisory(seconds)` for Task 3.
Change: add the result type; add `REFERENCE_MIN_SECONDS = 3`, `REFERENCE_MAX_SECONDS = 10` and a pure `referenceAdvisory(seconds: number | null): "short" | "long" | null` to `app-helpers.ts`; add a `useQuery` in `App.tsx` keyed on `refAudio`, enabled only when `refAudio` is set, with `retry: false`, calling `inspect_audio`; pass the number (or `null` while pending, on error, or with no reference) to `VoiceProfilesView` as a new prop.
Verify: `npm --prefix apps/desktop run build` passes (type check). `referenceAdvisory` mapping is `null`→`null`, `2.99`→`short`, `3`→`null`, `10`→`null`, `10.01`→`long`, checked in the Task 4 UI run because the app has no TypeScript test runner.
Progress: todo
Result: none

### Task 3 — Copy and display in the clone form

Files: `apps/desktop/src/lib/i18n.ts`, `apps/desktop/src/components/views/VoiceProfilesView.tsx`
Interfaces: consumes `refAudioSeconds` and `referenceAdvisory` from Task 2.
Change: add keys for the duration label and the two advisory messages to both the `en` and `vi` resource blocks and expose them through `createUiCopy` (the duration as a function of seconds, like `updateBannerTitle`). In the clone form, under the existing `InlineAudioPreview`, render the duration when `refAudioSeconds` is set and, when `referenceAdvisory` is not `null`, an `info`-tone `StatusBanner` with the matching message. Nothing else in the form changes.
Verify: `npm --prefix apps/desktop run build` passes; every new key exists in both languages (a one-off Node check comparing the key sets of `en` and `vi`, as done for the 485/485 parity measurement).
Progress: todo
Result: none

### Task 4 — Real UI check

Files: none in the repo; scratch harness in the session scratchpad, following the browser-harness technique already recorded for this project (Vite dev server, system Chrome, real sidecar, a test data directory, not the user's real app data).
Interfaces: consumes Tasks 1-3.
Change: generate a 2 s, a 6 s and a 12 s WAV, choose each in the Voice Profiles clone form, in English and in Vietnamese.
Verify: 2 s shows `2.0 s` and the short banner; 6 s shows `6.0 s` and no banner; 12 s shows `12.0 s` and the long banner; choosing an unreadable file shows nothing extra and does not disable Save; Save stays enabled in all cases. Record screenshots' findings in `Result:`. This checks display, not cloning quality.
Progress: todo
Result: none

### Task 5 — Documentation

Files: `docs/llm/INDEX.md`, `docs/llm/LOG.md`, a new scoped page under `docs/llm/workflows/`
Interfaces: consumes the final behavior from Tasks 1-4.
Change: no wiki page covers desktop profile creation, so through `document-wiki`'s `## Task updates` create scoped coverage for this behavior (page name and requirement prefix chosen by `document-wiki` and registered in `INDEX.md`), with `## Sources` pointing at the real files and tests; append the LOG entry. No `delta.md` applies because the domain has no page yet.
Verify: the new page's `Evidence:` paths all exist; `INDEX.md` links it; `rg "inspect_audio" docs/llm` finds the page.
Progress: todo
Result: none

## Files inspected, no change

- `apps/desktop/src/components/views/WorkspaceView.tsx` — its reference button exists only for VieNeu, so it is out of scope.
- `apps/desktop/src/components/ui/status-banner.tsx` — the existing `info` tone is reused; no new tone.
- `src/tts_mcp/desktop_vieneu.py` — `_normalize_reference` does not trim, so the Python package's 8 s limit does not apply here.
- `src/tts_mcp/engine.py` — `_validate_reference_audio_path` checks extension and readability only.

## Approval Gate

Status: pending

## Decision Log

None.
