# Desktop VieNeu emotion cues

## Goal

Let a Volo AI user place a laugh, sigh or throat clear in a script without
learning model syntax. Keep the script editable as typed.

## Scope

Desktop Synthesize only. No changes to the sidecar protocol, engine, model,
dependencies, MCP, CLI, REST API or saved data formats. No training, style
transfer, automatic rewriting, new emotion tokens or audio overlays.

## Behavior

- Verify the real desktop `audio.cpp` path before building the picker. A
  successful ONNX experiment in VieNeu-TTS is not evidence for this runtime.
- Show a compact, always-visible **Biểu cảm / Emotions** row above the script
  editor only for VieNeu: three text buttons showing the literal emoji and a
  localized label, brief localized copy/paste guidance and an experimental
  note. Do not advertise separate laugh styles.
- Activating a cue button copies the exact canonical emoji (joiners and
  variation selectors included) to the clipboard; the user pastes it at their
  chosen insertion point. The draft is never modified or refocused, and a
  small success confirmation appears only after a successful clipboard write.
  Support typing and paste equally.
- Convert only the outgoing VieNeu `synthesize.text` field. Preserve the
  editor, copy action and session take text. OmniVoice receives the original
  text. The same rules apply to render buttons and Cmd/Ctrl+Enter.

| Picker | Also accept when typed/pasted | Output |
| --- | --- | --- |
| 😂 Cười / Laugh | 🤣 😆 🤭 | `[cười]` |
| 😮‍💨 Thở dài / Sigh | | `[thở dài]` |
| 🗣️ Hắng giọng / Clear throat | 🗣 without variation selector | `[hắng giọng]` |

## Edge cases

- Match entire Unicode sequences, including the joiner in 😮‍💨. Standalone
  😮 and 💨 are not sighs. Leave unrelated emoji, manual tags and plain text
  unchanged. No new validation of unsupported expressions.
- Preserve cue order and repetition. Separate generated tags from adjacent
  words or tags with a single space where missing; do not trim, collapse
  whitespace, add a space before punctuation or remove line breaks.
- Keep current empty-input checks, cancellation, errors and output handling.
  Switching providers never rewrites the draft. Do not promise deterministic
  acting or guaranteed standalone emoji sounds.

## Interfaces

Use the existing controlled `WorkspaceView` textarea and `onTextChange`,
`createUiCopy` and installed Base UI primitives. A pure TypeScript helper
transforms the request copy at `App.synthesize`; keep the original `text`
for `newTake`. No additional request fields. Python already passes
`phonemize_text_with_emotions(text)` to `audiocpp_cli --text`.

## Verification

Compare real audio from plain text, manual tags and matching emoji. Require
human listening evidence, not just a valid WAV or a changed duration. Test
Unicode, selection, provider isolation, take preservation, both UI languages,
keyboard rendering, preset/profile/file inputs and WAV/MP3.

## Related context

- [Desktop speech providers](../../../llm/workflows/desktop-vieneu.md)
- [Desktop UI shell](../../../llm/workflows/desktop-ui-shell.md)
