# Desktop VieNeu emotion cues: decisions

### D1 — Keep Audio History on request text

Question: Should Audio History keep the script's emoji or the tags sent to VieNeu?
Decision: Keep the approved frontend-only plan. Audio History stores and shows the outgoing tags through its existing request-text path. The editor, Copy action, and session takes retain the script's emoji.
Impact: Verify history metadata, display, and search against the submitted VieNeu tags. No sidecar protocol, storage, or feature scope changes.
Confirmed by user: 2026-12-14

### D2 — Copy/paste cue buttons instead of editor insertion

Question: Should the cue UI insert emoji at the editor caret, or hand the emoji to the user?
Decision: Per explicit user request, the Emotions row shows the literal cue characters and copies the exact canonical emoji to the clipboard; the user pastes at their chosen insertion point. No icon, popover, or caret/selection machinery; the draft is never modified or refocused.
Impact: `WorkspaceView` drops the `savedRange`/`pendingCaret`/`finalFocus` caret path and gains three clipboard buttons with a localized hint and a live "Copied!" status. The Task 2 conversion and Task 3 request transform are unchanged; Audio History behavior stays as decided in D1. Caret/selection QA is replaced by clipboard and paste checks.
Confirmed by user: 2026-12-14
