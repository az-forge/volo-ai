# Reference clip duration and advisory

Issue: 28

## Goal

When a user picks a reference clip for a clone profile, tell them how long it
is and warn when it is outside the range OmniVoice recommends. Today the
Voice Profiles form shows only the file name and a play button, so a 60 s clip
is accepted silently. OmniVoice's own documentation says to use a 3-10 s clip
and that longer audio slows inference and may degrade cloning quality.

## Scope

In scope:

- A read-only sidecar operation `inspect_audio` returning the clip duration.
- The Voice Profiles clone form shows the duration under the selected reference
  and, when it is outside 3-10 s, a non-blocking info banner naming OmniVoice.
- English and Vietnamese copy in `apps/desktop/src/lib/i18n.ts`.
- Scoped wiki coverage for this behavior (no wiki page covers desktop profile
  creation today).

Out of scope:

- Blocking the save, trimming the clip, or detecting the clip's language.
- The Workspace file-mode reference button: it exists only for VieNeu, and
  VieNeu's limit on the audio.cpp path is unmeasured (the Python `vieneu`
  package trims references to 8 s, but this app calls audio.cpp, which was not
  checked).
- MCP, REST and CLI warnings.
- Showing duration for already-saved profiles.
- Microphone recording and drag and drop.

## Behavior

- Choosing a reference file in the Voice Profiles form requests `inspect_audio`
  for that path. While the request is pending, nothing extra is shown.
- On success the form shows the duration with one decimal, for example `6.2 s`.
- If the duration is below 3.0 s or above 10.0 s (both bounds inclusive of
  "fine"), an info banner appears under it:
  - short: "This clip is under 3 s. OmniVoice clones best from 3-10 s of clear speech."
  - long: "This clip is over 10 s. OmniVoice recommends 3-10 s; longer clips are slower and may clone worse."
  - Vietnamese equivalents are written with the same two meanings.
- The thresholds (3 and 10 seconds) are two named constants in one place.
- Clearing or changing the reference clears the previous duration and banner.
- The advisory never disables Save or any other control.

## Edge cases

- `inspect_audio` fails (unreadable file, unsupported extension, missing path):
  the form shows nothing extra and no error; the existing save validation still
  reports real problems.
- A request without a `path` string returns the existing `invalid_input` error.
- A missing file returns the existing `not_found` error.
- A zero-length clip reports `0.0 s` and shows the short advisory.
- Exactly 3.0 s and exactly 10.0 s show no banner.
- Lossy formats (MP3) report the decoder's frame count; the displayed value is
  approximate by nature and is not described as exact.
- The operation reads only the file header (`soundfile.info`), runs quickly, and
  needs no lock or cancellation.

## Interfaces

- New sidecar request `{"type": "inspect_audio", "path": string}`; response
  `{"duration_seconds": number}`. Errors reuse `invalid_input` and `not_found`.
- New TypeScript result type in `apps/desktop/src/lib/sidecar.ts`.
- New i18n keys in both `en` and `vi` resource blocks and in `createUiCopy`.
- No MCP tool, REST route or CLI change.

## Verification

- `tests/test_desktop.py`: `inspect_audio` returns the duration of a generated
  2 s WAV; an unsupported extension and a missing `path` return `invalid_input`;
  a missing file returns `not_found`.
- `npm --prefix apps/desktop run build` (type check and build). The desktop app
  has no TypeScript test runner, so this is a stated limit for the UI logic.
- Real UI check through the browser harness against the real sidecar: a 2 s
  clip and a 12 s clip show the banner, a 6 s clip shows only the duration, in
  both English and Vietnamese. This checks display, not cloning quality.
- `python -m unittest discover -s tests -v`, `python -m compileall -q src tests`.

## Related context

- [Architecture overview](../../../llm/architecture/overview.md)
- [Desktop UI shell](../../../llm/workflows/desktop-ui-shell.md)
