# Delta

Issue: 27

## ADDED Requirements

### DVP-pronunciation-lexicon

Page: `docs/llm/workflows/desktop-vieneu.md`
Search: checked every DVP requirement in `desktop-vieneu.md` and every VLIB requirement in `mcp-voice-library.md`; none covers rewriting synthesis text before it reaches an engine.

Requirement:

````md
### DVP-pronunciation-lexicon

OmniVoice and VieNeu synthesis SHALL replace whole-word, case-insensitive matches of the entries for that provider in the data directory's `pronunciation.json` before the text reaches the engine, and an absent file leaves the text unchanged.

#### Scenario: apply a provider entry

- GIVEN `pronunciation.json` contains `{"vieneu": {"MCP": "em xi pi"}}`
- WHEN VieNeu synthesizes "Dùng MCP và mcpx"
- THEN phonemization receives "Dùng em xi pi và mcpx"

#### Scenario: ignore another provider's entries

- GIVEN `pronunciation.json` has entries only under `vieneu`
- WHEN OmniVoice synthesizes text containing one of those terms
- THEN the model receives the text unchanged

#### Scenario: absent file

- GIVEN no `pronunciation.json` exists in the data directory
- WHEN either provider synthesizes
- THEN the text reaches the engine unchanged

#### Scenario: invalid file

- GIVEN `pronunciation.json` is not valid JSON or has an unknown provider key
- WHEN a provider synthesizes
- THEN the request fails with an error naming the file before the engine is invoked

#### Scenario: seed reference text

- GIVEN a lexicon entry matches a word in the fixed seed reference sentence
- WHEN desktop VieNeu seeding renders the reference WAV
- THEN the sentence is synthesized unchanged so the audio matches the stored `ref_text`

Evidence: `src/tts_mcp/text_prep.py`, `src/tts_mcp/engine.py`, `src/tts_mcp/desktop_vieneu.py`, `src/tts_mcp/desktop.py`, `tests/test_text_prep.py`, `tests/test_engine.py`, `tests/test_desktop_vieneu.py`, `tests/test_desktop.py`
````
