# Delta

Merged into docs/llm/: 2026-12-14

## ADDED Requirements

### DVP-desktop-emotion-cues

Page: `docs/llm/workflows/desktop-vieneu.md`
Search: Checked all DVP headings in the only DVP page; none covers inline emoji or the script picker.

Requirement:

````md
### DVP-desktop-emotion-cues

Desktop Synthesize SHALL expose VieNeu-only cue buttons that copy the
canonical laugh, sigh and throat-clear emoji to the clipboard and convert
supported emoji only in the outgoing VieNeu request, preserving the original
script and session take.

#### Scenario: copy and render

- GIVEN VieNeu is selected
- WHEN the user activates a cue button, pastes the emoji into the script and renders
- THEN the button copies exactly the canonical emoji without modifying or refocusing the draft, confirms only on a successful write
- AND 😂, 🤣, 😆 and 🤭 map to `[cười]`, 😮‍💨 to `[thở dài]` and 🗣 with or without the emoji selector to `[hắng giọng]`
- AND existing manual tags and unrelated emoji are not rewritten

#### Scenario: change provider

- GIVEN a draft containing emoji
- WHEN the user selects OmniVoice and renders
- THEN the cue buttons are hidden and the original text is sent unchanged

Evidence: `apps/desktop/src/components/views/WorkspaceView.tsx`, `apps/desktop/src/App.tsx`, `apps/desktop/src/lib/app-helpers.ts`, `apps/desktop/tests/app-helpers.test.ts`
````
