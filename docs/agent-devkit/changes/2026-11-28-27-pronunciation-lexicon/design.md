# Pronunciation lexicon before synthesis

Issue: 27

## Goal

Stop hand-respelling recurring terms in every script. Today text reaches
OmniVoice and VieNeu unchanged from MCP, REST, CLI and desktop, so terms such
as `MCP`, `CLI`, `URL`, `PDF`, `MVP` (read by VieNeu with Vietnamese letter
names) must be respelled by the caller each time. An opt-in lexicon file
applies those respellings automatically at the engine boundary.

## Scope

In scope:

- New module `src/tts_mcp/text_prep.py` with `prepare_text(text, provider, data_dir)`.
- Opt-in file `pronunciation.json` in the data directory (`TTS_MCP_DATA_DIR`,
  default `~/.tts-mcp`), edited by hand, never written by the app.
- Calls at the two engine choke points that every entry path already reaches:
  `Engine.generate` (`src/tts_mcp/engine.py`) and `VieNeuProvider._synthesize`
  (`src/tts_mcp/desktop_vieneu.py`). MCP `speak`/`clone`/`design`, the REST API,
  the CLI and the desktop sidecar all gain the behavior with no per-caller edit.
- A seed-reference bypass so desktop VieNeu seeding keeps audio and `ref_text`
  identical.
- Extra text clean-up rules (control characters, HTML entities, repeated
  punctuation, markdown emphasis) are candidates only: each is kept if and only
  if a measurement shows an engine mispronounces or degrades on the artifact.
  The outcome is recorded in `decisions.md`; if no rule survives, only the
  lexicon ships.

Out of scope (each needs its own evidence or change):

- Audio edge-silence trim and audio QC warnings. Measured on 29 rendered WAVs:
  leading silence p50 0.11 s / max 0.56 s, trailing p50 0.16 s / max 0.32 s at
  -50 dBFS, and 0 files with clipped samples.
- Chunking of long text (no measurement shows VieNeu degrades on long scripts).
- Inline `[[term|reading]]` overrides (a caller can write the respelling directly).
- A UI editor, per-language or per-voice scope, W3C PLS import.
- Vietnamese number rewriting (engine-specific and unmeasured on VieNeu).
- `hardware.py` `nvidia-smi` lookup (separate small change).

## Behavior

File format: a JSON object keyed by provider.

```json
{
  "vieneu": { "MCP": "em xi pi", "CLI": "xi eo ai" },
  "omnivoice": {}
}
```

- Provider keys are exactly `vieneu` and `omnivoice`; each value maps a term to
  its replacement, both non-empty strings.
- The file is read on every synthesis call (no cache), as UTF-8 with an
  optional BOM so Windows editors work. A missing file leaves the text unchanged.
- Matching is whole-word, case-insensitive and longest-key-first, in a single
  regex pass built from `re.escape`d keys, so a replacement is never rescanned.
  A `\b` guard is added on a key's edge only when that edge character is a word
  character, so `cat` does not match `category` while `C++` and `Node.js` still
  match. Vietnamese letters count as word characters.
- Only the text to synthesize is rewritten. `ref_text`, `instruct`, voice names
  and the text recorded in audio history are not.
- For OmniVoice the lexicon runs before the engine's own `normalize_text`.
- VieNeu synthesis requests accept an internal boolean `pronunciation`
  (default true). Desktop seed-reference synthesis passes `false` because the
  same fixed text is stored as the profile's `ref_text`.

## Edge cases

- Invalid JSON, a non-object root, an unknown provider key, a non-object
  section, a non-string or empty/whitespace term or replacement, or two terms
  equal after `casefold` raise `ValueError` naming the file and the problem.
  This happens before OmniVoice or audio.cpp is invoked. MCP surfaces it through
  the existing `ValueError` to `ToolError` wrapper; the desktop shows the message.
  A hand-edited file that silently does nothing is the failure this avoids.
- Overlapping keys: the longest key wins. A replacement containing another key
  is not expanded again.
- A replacement equal to its term is a no-op, not an error.
- An unreadable file (permission, I/O error) raises the original `OSError`
  through the same path.
- Concurrent synthesis only reads the file; no locking needed.
- The empty-text check in VieNeu runs on the original request text; replacements
  are non-empty, so the prepared text is never empty.

## Interfaces

- No MCP tool signature, REST route or sidecar protocol change.
- New persisted user file: `<data dir>/pronunciation.json` (schema above).
- New function: `prepare_text(text: str, provider: str, data_dir: Path) -> str`.
  `data_dir` is passed in, not imported, to avoid a cycle with `engine.py`.
- New internal VieNeu request key: `pronunciation: bool`, default true.
- Wiki: one `ADDED` requirement, `DVP-pronunciation-lexicon`, in the desktop
  provider page (see `delta.md`).

## Verification

- Unit tests in `tests/test_text_prep.py` (stdlib `unittest`): boundary
  behavior, longest-first, case-insensitive, single pass, BOM, missing file is a
  no-op, each validation error, provider isolation.
- `tests/test_engine.py`: `Engine.generate` passes the prepared text to the
  model and leaves `ref_text` untouched.
- `tests/test_desktop_vieneu.py`: `_synthesize` passes the prepared text to
  phonemization; `pronunciation: false` bypasses it.
- `tests/test_desktop.py`: seed-reference synthesis sends `pronunciation: false`;
  audio history still records the original text.
- Commands: `python -m unittest discover -s tests -v`,
  `python -m compileall -q src tests`.
- One real-engine smoke check: render a sentence containing `MCP` with and
  without the lexicon on VieNeu with a fixed `seed`, and compare the ASR
  transcripts. This shows the respelling reaches the engine; it is not a
  judgment of naturalness.
- Clean-up rule measurement: for each candidate artifact, render a clean and an
  artifact version per engine (fixed VieNeu seed), compare ASR text and
  duration, and keep the rule only if they differ beyond run-to-run noise.

## Related context

- [Desktop speech providers](../../../llm/workflows/desktop-vieneu.md)
- [MCP voice library](../../../llm/workflows/mcp-voice-library.md)
