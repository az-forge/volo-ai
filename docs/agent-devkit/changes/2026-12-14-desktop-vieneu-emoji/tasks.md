# Desktop VieNeu emotion cues: execution plan

Tracking: [#40](https://github.com/az-forge/volo-ai/issues/40)

## Design

[Desktop VieNeu emotion cues](design.md)

## Global Constraints

Desktop Synthesize only. No changes to the sidecar protocol, engine, model,
dependencies, MCP, CLI, REST API or saved data formats. Convert only the
outgoing VieNeu `synthesize.text` field. Preserve editor and session take text.

## Impact map

- Entry: `apps/desktop/src/components/views/WorkspaceView.tsx::WorkspaceView` and `apps/desktop/src/App.tsx::synthesize`.
- Flow: VieNeu cue button → `navigator.clipboard.writeText` → user pastes into the controlled textarea. Render, shortcuts and the command palette call `App.synthesize` → `synthesisMutation.mutateAsync` → sidecar → `VieNeuProvider._synthesize` → `phonemize_text_with_emotions` → `audiocpp_cli --text`.
- State changes: copying a cue does not edit the draft or the selection. Session takes retain the draft. `src/tts_mcp/desktop.py::_record_audio_history` stores `request["text"]` in SQLite; Audio History titles and search use the converted tags.
- External effects: clipboard write, existing local audio generation, history metadata writes and WAV/MP3 export; no new network calls.
- Change candidates: desktop `app-helpers.ts`, `App.tsx`, `WorkspaceView.tsx`, `i18n.ts`, helper tests, provider and UI wiki pages.
- Verification: real CLI listening gate, Node helper tests, desktop smoke checks and repository commands below.
- Verified at: 4c85393faa36fc7fa937a11889dfef302856049f

## Review Focus

- Partial emoji sequences must not trigger a sigh (design: Edge cases) → Task 2 `fragment`.
- Adjacent repeated cues must survive without duplicated spaces (design: Edge cases) → Task 2 `adjacent`.
- Switching engines after a render must not leak converted tags (design: Behavior) → Task 3 `switch`.
- Copying a cue must not edit the script or move its selection (design: Behavior) → Task 4 `paste`.
- A failed render must not corrupt a draft (design: Edge cases) → Task 4 `failed render`.

## Tasks

### Task 1 — Prove native cue support before UI work

Files: `src/tts_mcp/desktop_vieneu.py::VieNeuProvider._synthesize`, `tests/test_desktop_vieneu.py::phonemizer_modules` (inspect only).

Interfaces: Real desktop sidecar, its Python interpreter with `vieneu==3.8.7`, installed `audio.cpp` and local model assets. The mocked phonemizer is not acoustic evidence.

Change: No production edits. Run baseline commands in Task 5 before source changes. Record failures, interpreter, runtime/backend, presets and output locations. Use an isolated output location, no overwrites. Compare `Anh nói thật đấy à?` against each of `[cười]`, `[thở dài]`, `[hắng giọng]` at the start, after `Anh`, and at the end. Start with one installed preset. Repeat ambiguous cases; check each cue at least once with a saved Clone and a local reference file where available.

Verify: Confirm the actual CLI receives the corresponding `<|emotion_1|>`, `<|emotion_2|>` or `<|emotion_3|>` in order. Have a listener check for the sound at the intended position, intelligible speech and no spoken tag names. Record samples and observations per cue. If unavailable, systematically ignored, spoken literally or rejected, stop before Task 2 and report the failing case. Do not substitute ONNX, patch the runtime or silently ship fewer cues.

Progress: done
Result: The packaged sidecar with `vieneu==3.8.7` and audio.cpp v0.9.0 (`795c45f`) rendered 10 Metal and 17 CPU samples with the desktop GGUF. Both `minh_quan_pro` preset runs passed the expected tokens at the start, middle and end; CPU also verified all three tokens with a saved Clone and a one-off reference file. The model defines the three special token IDs as 9, 10 and 11. All 27 outputs are nonempty 48 kHz WAVs with exact native argv captured. On 2026-12-14, the user listened to the Metal preset montage and confirmed laugh, sigh and throat clear at the intended positions without spoken tag names. See [handoff](handoff.md) for the samples.

Baseline: The repo environment reproduced three Python packaging-check failures (stale installed `tts-mcp` requirement metadata and macOS temporary directory path aliasing) and a desktop build failure (missing installed Tauri updater and process packages). With current project metadata and a canonical `TMPDIR` in a scratch environment, Python passed all 393 tests; the desktop build passed from a clean, lockfile-installed scratch checkout. Python compile, all eight Node helper tests, and Cargo check passed as-is.

### Task 2 — Map complete emoji sequences

Files: `apps/desktop/src/lib/app-helpers.ts::resolveEmotionCues` (new), `apps/desktop/tests/app-helpers.test.ts` (new named cases).

Interfaces: Pure string-to-string helper; use the design table as the only supported mapping. Keep picker labels separate from spoken tags.

Change: Write failing cases first, then implement the conversion. No global whitespace cleanup, broad emoji stripping or new package.

Verify: `node --experimental-strip-types --test apps/desktop/tests/app-helpers.test.ts`. `aliases`: every table entry maps as specified. `fragment`: `😮 💨` unchanged; `😮‍💨` → `[thở dài]`. `adjacent`: `Anh😂😂à?` → `Anh [cười] [cười] à?`. `punctuation`: `Ồ😮‍💨!\n🗣️ Chào` → `Ồ [thở dài]!\n[hắng giọng] Chào`. `unchanged`: empty, blank, manual tags, unrelated ❤️ and normal text unchanged; applying twice equals applying once.

Progress: done
Result: `resolveEmotionCues` scans the script for the exact emoji code-unit sequences (no `Intl.Segmenter` — it is absent on older Tauri WebViews and a module-level construction would break the whole app), consumes a trailing VS16 as part of the emoji, and rejects matches that continue into a ZWJ join (both directions, per UAX #29 GB11), combining marks (keycap, other variation selectors), flag-tag characters or emoji modifiers — preserving whole-grapheme semantics so partials (`😮`, `💨`, `😮💨` unjoined), longer ZWJ sequences (`😮‍💨‍🔥`, `👨‍😂`, `x❤️‍😂`) and modifier-extended clusters (`😂🏾`) never trigger. A generated tag attaches to following Unicode punctuation like any word (`😂—Ồ` → `[cười]—Ồ`, `😂。` → `[cười]。`), except when it opens a recognized manual cue tag (`😂[cười]` → `[cười] [cười]`); one space is inserted only where missing before a tag, whitespace/newlines/other emoji pass through, and the transform is idempotent. Named cases `aliases`, `fragment`, `adjacent`, `mixed`, `punctuation`, `whitespace` and `unchanged` (with idempotence) were written failing first — the file erred on the missing export — and `node --experimental-strip-types --test apps/desktop/tests/app-helpers.test.ts` reports 15/15 passing. A differential harness against an `Intl.Segmenter` reference showed byte-identical output on 79 crafted inputs. Scoped `tsc --noEmit` shows only the three pre-existing `app-updater.ts` missing-package errors.

### Task 3 — Transform only the VieNeu request

Files: `apps/desktop/src/App.tsx::synthesize`, `apps/desktop/src/lib/app-helpers.ts::resolveEmotionCues`.

Interfaces: Existing `request.text`, `provider`, `newTake.text`; no new fields.

Change: Apply Task 2 only to the request copy for VieNeu, before dispatch. Leave validation, selected voice, advanced settings, cancellation and take creation intact.

Verify: `switch`: paste `Ơ 😂 thật à?`, render in VieNeu, then OmniVoice. Inspect request text at dispatch: `Ơ [cười] thật à?` then original emoji. Copy and session take retain the original both times. Compare manual `[cười]` with pasted 😂 using the same preset. Check no-cue payload parity and existing blank input error.

Progress: done
Result: BrowserOS against the desktop UI and an isolated local sidecar bridge captured `Ơ [cười] thật à?` for VieNeu, including an identical request from a manual `[cười]` draft. Switching to OmniVoice kept `Ơ 😂 thật à?` in the draft and dispatched the original emoji. The packaged OmniVoice QA binary failed on `kernels` package data; the same request through the source sidecar rendered a WAV and an emoji-preserving take. The UI copy action and VieNeu session takes retained the original, and Audio History displayed the submitted tags as decided. A plain draft dispatched unchanged and the existing blank-input validation produced no take. See [handoff](handoff.md) for the pending listening comparison.

### Task 4 — Add the localized cue buttons

Files: `apps/desktop/src/components/views/WorkspaceView.tsx::WorkspaceView`, `apps/desktop/src/lib/i18n.ts::resources`, `apps/desktop/src/lib/i18n.ts::createUiCopy`.

Interfaces: Existing `Button`, `navigator.clipboard`, localized labels and a `role="status"` confirmation. The controlled `Textarea`/`onTextChange` stay untouched — no caret, selection or focus handling.

Change: Show the three canonical entries for VieNeu only as an always-visible row of text buttons above the script editor, with a brief localized copy/paste hint and experimental note. Activation copies the exact canonical emoji (joiners and variation selectors included) — no labels, spaces or tags — and never modifies or refocuses the draft; show a small success status only after a successful clipboard write (D2).

Verify: `paste`: activate each button by mouse and keyboard; the clipboard holds exactly the canonical emoji, the draft and its caret are untouched, and pasting the clipboard text at any position converts correctly via Task 2. Confirmation appears only on success and clears. Test Vietnamese and English UI, narrow-window wrap, provider switch, Render and Cmd/Ctrl+Enter. `failed render`: cancel or trigger an existing validation error; original draft remains editable and no false success appears.

Progress: done
Result: BrowserOS verified all three literal emoji with mouse and Enter using the isolated clipboard bridge; no label, space, or native tag was copied. Copy left the draft and selection offsets intact. The success notice cleared and a denied write did not show success. At 768×750 the row was above the textarea and transport without horizontal overflow. English/Vietnamese labels appeared and OmniVoice hid the row. Pasting the joined sigh after `Anh` preserved the emoji in the editor and rendered via Ctrl+Enter with `[thở dài]` in the VieNeu request. Render with a missing file reference kept the emoji draft editable and did not add a take. See [handoff](handoff.md) for the earlier picker evidence.

### Task 5 — Verify desktop output and document shipped behavior

Files: `docs/llm/workflows/desktop-vieneu.md::Requirements`, `docs/llm/workflows/desktop-ui-shell.md::Keyboard shortcuts` (editor controls).

Interfaces: [Proposed requirement](delta.md), actual desktop run, existing repo checks.

Change: Record the verified behavior and experimental limitations via `document-wiki` task updates. Never link the wiki back to this plan. Attach audio evidence outside source control; do not commit generated WAVs.

Verify: Render emoji with preset, saved profile and file reference. Compare against Task 1 manual tags by listening, not byte equality. Play a WAV and MP3, verify original script and take, and check unaffected OmniVoice. Record unavailable assets or modes as missing evidence, not passes. Run from repository root on the baseline and final tree; expect no new failures:

```sh
python -m unittest discover -s tests -v
python -m compileall -q src tests
npm --prefix apps/desktop run build
node --experimental-strip-types --test apps/desktop/tests/app-helpers.test.ts
cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml
```

Progress: todo
Result: Preset and saved Clone WAVs and one-off reference MP3s rendered through the desktop UI and local sidecar bridge. WAV and MP3 playback started and advanced. Preset/Clone/file emoji requests matched their manual-tag counterparts; the final listening comparison is still pending. The editor/clipboard/take retained emoji, Audio History searched by tags, and the OmniVoice source sidecar rendered the unchanged request. Both wiki pages were updated; the validator found only its existing architecture reference error. Node passed 15/15, Python compile and Cargo check passed, Python passed 393/393 with current installed metadata and a canonical temporary directory, and the desktop build passed with locked dependencies in the scratch checkout. The unadjusted checkout reproduced the same three Python packaging test failures and two missing Tauri packages noted in the baseline. See [handoff](handoff.md) for listening evidence and harness limits.

## Files inspected, no change

- `src/tts_mcp/desktop_vieneu.py` — already phonemizes tags before native generation.
- `tests/test_desktop_vieneu.py` — mocks phonemization; not a real runtime check.
- `apps/desktop/package.json` — Base UI is already installed.

## Approval Gate

Status: approved
Approved: 2026-12-14 — user requested review and implementation of the existing design, tasks, and delta; Task 1 remains the native feasibility gate.

## Decision Log

- [D1: Preserve draft text; keep current Audio History behavior](decisions.md#d1--keep-audio-history-on-request-text)
