# Pronunciation lexicon before synthesis tasks

## Design

[Pronunciation lexicon before synthesis](design.md)

## Global Constraints

- Provider keys in `pronunciation.json` are exactly `vieneu` and `omnivoice`; each term and replacement is a non-empty (non-whitespace) string; terms are unique after `casefold`.
- The file is read on every call as UTF-8 with an optional BOM. A missing file leaves the text unchanged. Any invalid content raises `ValueError` naming `pronunciation.json`, before OmniVoice's model is loaded and before audio.cpp or phonemization runs. An unreadable file raises the original `OSError`.
- Matching is whole-word, case-insensitive, longest-key-first, one regex pass over `re.escape`d keys, with a `\b` guard on a key edge only when that edge character is a word character.
- Only the text to synthesize is rewritten; `ref_text`, `instruct`, voice names, and the text recorded in audio history are not.
- No MCP tool signature, REST route, or sidecar protocol change. The VieNeu request key `pronunciation` is an optional boolean, default true.
- Out of scope: audio trim, audio QC warnings, long-text chunking, inline `[[term|reading]]` overrides, UI editor, per-language or per-voice scope, PLS import, Vietnamese number rewriting, the `hardware.py` `nvidia-smi` lookup.

## Impact map

Entry: `src/tts_mcp/engine.py::Engine.generate` (OmniVoice) and `src/tts_mcp/desktop_vieneu.py::VieNeuProvider._synthesize` (VieNeu); both are the single points every entry path reaches.
Flow: MCP `speak`/`clone`/`design` (`src/tts_mcp/server.py`) and the REST API (`src/tts_mcp/api.py::_call_tool` → the same tools) → `Engine.generate` or `VieNeuProvider.synthesize` → `_synthesize`; CLI `cmd_speak` (`src/tts_mcp/cli.py`) → `Engine.generate`; desktop sidecar `dispatch_request` `synthesize` → `desktop.py::_synthesize` → `Engine.generate`, or `VieNeuProvider.synthesize` with the raw sidecar request; VieNeu seeding (`desktop.py`, `VIENEU_SEED_REFERENCE_TEXT`) → `provider.synthesize` → `_synthesize` → `phonemize_text_with_emotions` → audio.cpp.
State changes: none written. New read of `<data dir>/pronunciation.json` (`DATA_DIR` in `engine.py`; `VieNeuProvider.data_dir`).
External effects: none found.
Change candidates: new `src/tts_mcp/text_prep.py`, `tests/test_text_prep.py`; edit `src/tts_mcp/engine.py`, `src/tts_mcp/desktop_vieneu.py`, `src/tts_mcp/desktop.py` (one request key at the seeding call), `tests/test_engine.py`, `tests/test_desktop_vieneu.py`, `tests/test_desktop.py`; docs `docs/llm/workflows/desktop-vieneu.md`, `docs/llm/LOG.md`, `README.md`.
Verification: `python -m unittest discover -s tests -v`; `python -m compileall -q src tests`. Baseline before the first edit: the working tree already holds uncommitted user changes (`desktop.py`, `hardware.py`, `sidecar.ts`, docs); record any existing failures and do not revert those changes.
Verified at: cc5a4cea7387d1ab1b317a64fc41a3cb494e67a4

## Tasks

### Task 1 — Lexicon module

Files: `src/tts_mcp/text_prep.py::prepare_text`, `tests/test_text_prep.py`
Interfaces: produces `prepare_text(text: str, provider: str, data_dir: Path) -> str` for Tasks 2, 3 and 5. Imports nothing from `engine.py`.
Change: load `data_dir / "pronunciation.json"` (missing file returns `text` unchanged), validate per Global Constraints, build one case-insensitive alternation regex from the provider's entries and substitute in a single pass.
Verify: `python -m unittest tests.test_text_prep -v` with these cases, each written first and failing before the module exists:
- no file: `("Dùng MCP", "vieneu")` → `"Dùng MCP"`.
- `{"vieneu": {"MCP": "em xi pi"}}`: `"Dùng MCP và mcpx"` → `"Dùng em xi pi và mcpx"`; `"mcp"` → `"em xi pi"`.
- longest first: `{"Node": "nốt", "Node.js": "nốt jê ét"}` on `"Node.js và Node"` → `"nốt jê ét và nốt"`.
- boundaries: key `cat` leaves `"category"` unchanged; key `C++` turns `"dùng C++ nhé"` into the replacement.
- single pass: `{"a": "b", "b": "c"}` on `"a b"` → `"b c"`.
- provider isolation: `{"vieneu": {...}}` with provider `omnivoice` → unchanged.
- a file starting with a UTF-8 BOM loads.
- each of these raises `ValueError` whose message contains `pronunciation.json`: invalid JSON; list root; unknown provider key `vienue`; provider section not an object; non-string replacement; empty or whitespace term; empty or whitespace replacement; `{"MCP": "a", "mcp": "b"}`.
- a directory named `pronunciation.json` raises `OSError`.
Progress: todo
Result: none

### Task 2 — Apply in OmniVoice

Files: `src/tts_mcp/engine.py::Engine.generate`, `tests/test_engine.py::EngineTests`
Interfaces: consumes `prepare_text` from Task 1.
Change: at the top of `generate`, before the `kwargs` dict is built and before `self.model` is read, set `text = prepare_text(text, "omnivoice", DATA_DIR)`. `ref_text`, `instruct` and all other arguments are untouched.
Verify: `python -m unittest tests.test_engine -v` with new cases:
- lexicon `{"omnivoice": {"URL": "u rờ lờ"}}` in a patched data dir: `generate(text="Open URL", ref_text="URL")` calls the mocked model with `text="Open u rờ lờ"` and `ref_text="URL"`.
- invalid lexicon: `generate` raises `ValueError` and the mocked model's `generate` is never called and `_load_model` is not invoked.
- no file: the model receives the original text (the existing generate tests keep passing).
Progress: todo
Result: none

### Task 3 — Apply in VieNeu and bypass for seed references

Files: `src/tts_mcp/desktop_vieneu.py::VieNeuProvider._synthesize`, `src/tts_mcp/desktop.py::dispatch_request` (the seeding `provider.synthesize` call), `tests/test_desktop_vieneu.py`, `tests/test_desktop.py`
Interfaces: consumes `prepare_text` from Task 1; adds the optional request key `pronunciation` (bool, default true).
Change: in `_synthesize`, after the existing `vieneu_config` validation, reject a non-bool `pronunciation` with `ValueError("pronunciation must be a boolean")`; unless it is `False`, set `text = prepare_text(text, "vieneu", self.data_dir)`. The seeding call in `desktop.py` adds `"pronunciation": False` to its request dict. Audio history keeps recording the original `request["text"]`.
Verify: `python -m unittest tests.test_desktop_vieneu tests.test_desktop -v` with new cases:
- lexicon `{"vieneu": {"MCP": "em xi pi"}}` in the provider's data dir: the mocked `phonemize_text_with_emotions` receives the respelled text for `"Dùng MCP"`.
- `pronunciation: False`: the phonemizer receives the original text.
- invalid lexicon: `ValueError`, phonemizer and `subprocess.run` not called.
- `pronunciation: "no"`: `ValueError`.
- the existing seeding test (`test_seed_vieneu_voices_synthesizes_every_manifest_preset`) additionally asserts each seed request carries `pronunciation: False`.
- a desktop `synthesize` with a lexicon match records the original text in the audio history call.
Progress: todo
Result: none

### Task 4 — Real-engine checks and clean-up rule measurement

Files: scratch scripts outside the repo (the session scratchpad); outcome recorded in `docs/agent-devkit/changes/2026-11-28-27-pronunciation-lexicon/decisions.md`. No repo code change.
Interfaces: produces the list of surviving clean-up rules consumed by Task 5.
Change: Part A smoke: render `"Dùng MCP để gọi công cụ"` on VieNeu (`adam_bua`, fixed `vieneu_config.seed`) without and with `{"vieneu": {"MCP": "em xi pi"}}`, transcribe both with the app's ASR. Part B: for each candidate (markdown emphasis `**x**`, repeated punctuation `!!!!!!`, HTML entity `&amp;`, a zero-width/control character) render the clean sentence twice and the artifact sentence once per engine (fixed VieNeu seed), transcribe each. A rule survives only if the artifact transcript (lowercased, punctuation removed) differs from the clean one while the two clean renders agree, or its duration differs from the clean duration by more than 10%.
Verify: Part A passes when the two transcripts differ at the `MCP` segment; record both transcripts. Part B records, per candidate and engine, the transcripts, durations and the keep/drop verdict in `decisions.md`. Naturalness is not judged.
Progress: todo
Result: none

### Task 5 — Surviving clean-up rules

Files: `src/tts_mcp/text_prep.py::prepare_text`, `tests/test_text_prep.py`
Interfaces: consumes the verdicts from Task 4.
Change: for each candidate Task 4 marked keep, add that single rule inside `prepare_text`, applied before the lexicon and for the provider(s) where it showed an effect. If no candidate survives, record `none` in `decisions.md` and make no code change.
Verify: `python -m unittest tests.test_text_prep -v` with, per kept rule, a case `artifact input → cleaned output` and a second pass over the output returning it unchanged.
Progress: todo
Result: none

### Task 6 — Documentation

Files: `docs/llm/workflows/desktop-vieneu.md`, `docs/llm/LOG.md`, `README.md`
Interfaces: consumes the final behavior from Tasks 1–5.
Change: through `document-wiki`'s `## Task updates`, merge `DVP-pronunciation-lexicon` from `delta.md` into the desktop provider page with its `## Sources` updated and the evidence paths made real; append the LOG entry; add one README line documenting `pronunciation.json` next to the existing `TTS_MCP_DATA_DIR` text.
Verify: `rg -c "DVP-pronunciation-lexicon" docs/llm` shows the ID exactly once; every `Evidence:` path in the merged block exists; the README line names the file, the provider keys, and the example in `design.md`.
Progress: todo
Result: none

## Files inspected, no change

- `src/tts_mcp/server.py` — MCP tools reach the engines through the two choke points; no edit needed.
- `src/tts_mcp/api.py` — REST routes call the same MCP tool functions.
- `src/tts_mcp/cli.py` — `cmd_speak` calls `Engine.generate`.
- `src/tts_mcp/convert.py` — `save_audio`; audio output is out of scope.
- `src/tts_mcp/hardware.py` — separate change.
- `docs/llm/workflows/mcp-voice-library.md` — `VLIB` requirements checked; none covers text preparation.

## Approval Gate

Status: pending

## Decision Log

None.
