# Handoff: Desktop VieNeu emoji

## Objective

Add inline laugh, sigh and throat-clear controls in Desktop Synthesize. Start
with [design](design.md), [execution plan](tasks.md) and [wiki delta](delta.md).

## State

- Phase: implementation and verification.
- Current change: [#40](https://github.com/az-forge/volo-ai/issues/40), branch `feat/40-desktop-vieneu-emoji`.
- Approval: the [current plan](tasks.md#approval-gate) is approved and Task 1 passed.
- Status: Tasks 1–4 are verified. The user confirmed all three cues in the Task 1 native preset sample on 2026-12-14. Final app listening is tracked separately.

## Decisions

- [D1](decisions.md#d1--keep-audio-history-on-request-text): Audio History stores and shows the tags as submitted. The editor, whole-script copy, and session takes retain emoji.
- [D2](decisions.md#d2--copypaste-cue-buttons-instead-of-editor-insertion): the VieNeu cue row shows literal emoji above the editor. Activating a cue copies it for the user to paste; it no longer inserts into the draft.

## Evidence

- Baseline SHA: `1a57c4eb92ef42b52412f312f7e6b64225bbc1a5`. See [Task 1](tasks.md#task-1--prove-native-cue-support-before-ui-work) for the baseline results and subsequent isolated checks.
- `audio.cpp --inspect` loaded the desktop GGUF with special token IDs 9, 10 and 11. The checked-out audio.cpp source is tagged `v0.9.0` at the same commit reported by the bundled native binary (`795c45f`).
- `/private/tmp/volo-40-metal-k9d9evlj/samples.json` records all 10 Metal renders (preset `minh_quan_pro`, seed 42), exact phonemes, duration and SHA-256. The complete native arguments are in `argv.jsonl` in the same directory.
- `open /private/tmp/volo-40-metal-k9d9evlj/listen.wav` plays the preset samples in this order: plain, laugh, sigh, throat clear. Each cue group is start, middle, end. The groups begin at 0:00, 0:02, 0:10 and 0:17.
- `/tmp/issue40-task1.ROSD88/SUMMARY.md` records 17 CPU renders from Devin CLI session `gravel-bobolink` (preset `minh_quan_pro`, saved Clone and one-off file using the bundled Tony-Hoang reference, seed 12345). Native argv is in `shim/argv.log`. `open /tmp/issue40-task1.ROSD88/listen-reference.wav` plays the three middle-position reference cues in the same order; corresponding Clone and file WAVs are byte-identical.
- BrowserOS exercised the desktop React UI through an isolated QA bridge to the packaged sidecar for VieNeu and the source sidecar for OmniVoice. Request and reply logs are in `build/cue40-qa.3eFXVJ/data/`. Preset and saved Clone WAVs and one-off file MP3s rendered with all three cues. WAV and MP3 playback started and advanced in the UI. The emoji and manual-tag inputs sent the same script for each respective voice/format. The native shell's file dialog was substituted with the bundled Tony-Hoang fixture.
- `open /private/tmp/volo-40-app-listen.radCTD/listen.wav` plays the app comparison. Starts: 0:00 plain, 0:01.72 manual preset, 0:04.72 emoji preset, 0:08.28 manual Clone, 0:11.76 emoji Clone, 0:15.24 manual file, 0:18.80 emoji file. Request IDs 18, 23, 20, 24, 21, 25, and 22 in the first bridge run. These are data artifacts, not checked-in files.
- OmniVoice emitted the raw emoji in the captured request and produced a WAV and an unchanged take via the source sidecar. The existing packaged test binary failed loading `kernels` package data; it was not changed for this feature.
- Historical (pre-D2 insert-at-caret popover): mouse and keyboard insertion returned focus after the complete emoji; the old selection was discarded when loading a sample. BrowserOS used a 768 px viewport without horizontal overflow. The picker inserted `Anh😂 nói thật đấy à?`; Cmd+Enter sent `Anh [cười] nói thật đấy à?` to VieNeu, then Ctrl+Enter sent the original emoji draft after switching to OmniVoice. Both takes retained the emoji.
- Current copy buttons: BrowserOS verified literal characters in both locales, exact clipboard writes through the test bridge, mouse and keyboard activation, no false success on denied clipboard, unchanged draft and caret, and no row on OmniVoice. At 768×750 the final row appeared above the editor without overlapping the transport. Pasting the joined sigh after `Anh` and rendering produced `Anh [thở dài] nói thật đấy à?` in the VieNeu request, while the editor retained 😮‍💨.

## Changed files

- `apps/desktop/src/App.tsx`, `apps/desktop/src/components/views/WorkspaceView.tsx`, `apps/desktop/src/lib/app-helpers.ts`, `apps/desktop/src/lib/i18n.ts`, and `apps/desktop/tests/app-helpers.test.ts` — editor cues and outgoing request conversion.
- [Tasks](tasks.md) and this handoff track verification; the [artifact index](../../INDEX.md) retains the approved open change.

## Remaining work

1. Record the listener's comparison of the app-generated tag and emoji renders.
2. Resolve the existing wiki validator failure separately before final archive.

## Risks and blockers

Task 1 listening was for the manual-tag preset runs. The final comparison
montage still needs a listener's result; matching payloads do not replace it.
The wiki validator also reports an unrelated pre-existing missing
`apps/web/components/kofi-widget.tsx` source reference in the architecture page.
Native WebView and file-dialog QA are outside the browser bridge evidence.

## Next action

Finish the scoped verification and leave the change open for any remaining
review gates.
