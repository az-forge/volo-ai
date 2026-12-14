# Delta

Merged into docs/llm/: 2026-12-14

## ADDED Requirements

### DVP-desktop-emotion-cues

Page: `docs/llm/workflows/desktop-vieneu.md`
Search: Checked all DVP headings in the only DVP page; none covers inline emoji or the script picker.

Requirement:

````md
### DVP-desktop-emotion-cues

Desktop Synthesize SHALL expose a VieNeu-only picker for laugh, sigh and
throat clear and convert supported emoji only in the outgoing VieNeu request,
preserving the original script and session take.

#### Scenario: insert and render

- GIVEN VieNeu is selected and the caret is inside the script
- WHEN the user inserts a cue and renders
- THEN the picker replaces only the current selection or inserts at the caret, and the editor retains the emoji
- AND 😂, 🤣, 😆 and 🤭 map to `[cười]`, 😮‍💨 to `[thở dài]` and 🗣 with or without the emoji selector to `[hắng giọng]`
- AND existing manual tags and unrelated emoji are not rewritten

#### Scenario: change provider

- GIVEN a draft containing emoji
- WHEN the user selects OmniVoice and renders
- THEN the picker is hidden and the original text is sent unchanged

Evidence: `apps/desktop/src/components/views/WorkspaceView.tsx`, `apps/desktop/src/App.tsx`, `apps/desktop/src/lib/app-helpers.ts`, `apps/desktop/tests/app-helpers.test.ts`
````
