# Desktop UI shell

## Purpose

The desktop app presents every screen through one Studio Console shell: a
sidebar, a top bar, an optional bottom transport bar, and a shared set of
presentation states. Screen markup lives in `components/views/`; `App.tsx`
keeps state, queries, mutations, and sidecar orchestration.

## Navigation

- The full sidebar is 248 px wide and appears at 1100 px and wider. It groups
  Synthesize, Transcribe, Voice profiles, and Audio history under `WORKSPACE`,
  and Settings and Logs under `SYSTEM`.
- Below 1100 px the sidebar becomes a 72 px icon rail. Each rail item has an
  accessible name and a tooltip.
- The active destination has a copper left bar, a panel background, and a
  copper icon. `aria-current="page"` marks the active navigation button.
- A visually hidden skip link is the first focusable element and moves focus to
  the `main` content region.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘K` / `Ctrl+K` | Open the command palette |
| `⌘1`..`⌘6` / `Ctrl+1`..`Ctrl+6` | Navigate to Synthesize, Transcribe, Voice profiles, Audio history, Settings, Logs |
| `⌘Enter` / `Ctrl+Enter` | Render the current workspace script |
| `Escape` | Close the topmost palette, menu, disclosure, or dialog |

Shortcuts are ignored while a modal dialog or the command palette is open, and
during IME composition.

## Script editor controls

With VieNeu selected, an always-visible row above the script editor shows
three cue buttons with their literal characters — 😂 Cười/Laugh,
😮‍💨 Thở dài/Sigh and 🗣️ Hắng giọng/Clear throat. Each accessible name is the
localized copy action plus the cue label, and a localized hint explains that
activating copies the cue for pasting into the script and that cues are
experimental (the model may ignore them).

Activating a button writes exactly the canonical emoji — joiners and
variation selectors included, with no label, spaces or tags — to the
clipboard; the draft, its caret and its focus are never touched. A
`role="status"` confirmation shows the copied emoji briefly after a
successful write and nothing on failure. Typing or pasting the same emoji
works without the buttons. The draft, Copy action, and session take retain
the original text. Render and the render shortcut both use the
[VieNeu request conversion](desktop-vieneu.md#dvp-desktop-emotion-cues).

## Command palette

The palette is a Base UI dialog with a search input and two groups: Navigate
(six destinations) and Actions (render current take, export last take, toggle
theme, check for updates). Typing filters by visible label. Up/Down moves the
active option, Enter activates it, Escape or a backdrop click closes it, and
focus returns to the trigger. Opening the palette focuses the search input.

## Theme

`applyTheme` in `lib/theme.ts` is the only writer of the theme attributes. It
adds `html.dark` and `data-theme="dark"` for dark mode, and
`data-theme="light"` for light mode. The `system` mode follows
`prefers-color-scheme`; the app re-applies the theme when that media query
changes. The sidebar theme switch exposes light, dark, and system.

Every color comes from custom properties in `styles.css`. Dark mode uses a warm
charcoal background with copper accents; light mode uses a warm paper palette.
The filled primary action uses the solid copper token so its white label meets
WCAG AA contrast.

## Workspace transport bar

The workspace renders a 68 px transport bar below the scrollable content. It
shows the estimated duration, word/language summary, provider/format/speed
chips, and the primary render button. The button shows a busy spinner while
synthesis runs and is disabled when the selected provider is not ready. The bar
stays visible while a long script scrolls.

## Shared presentation states

- `PageHeader` renders the mono eyebrow, display title, description, and page
  actions.
- `StatusBanner` renders success, error, or info messages with
  `role="status"` or `role="alert"`.
- `EmptyState` renders a composed icon, title, description, and optional action.
- `Metric` renders a mono label and a tabular display value.
- `Waveform` renders a decorative, seeded bar pattern with an accessible
  container label.
- `Disclosure` is a Base UI Collapsible with keyboard focus and a rotating
  chevron.
- `Tooltip` is a Base UI Tooltip used for icon-only controls.
- `Kbd` renders a compact keyboard hint.

## Responsive behavior

- 1100 px and wider: full sidebar.
- Below 1100 px: 72 px icon rail.
- Below 1180 px: the workspace, voice profiles, and transcribe two-column
  layouts stack to one column.
- Settings uses a two-column card grid at 1024 px and wider.
- The app keeps a 768 px minimum width; no mobile layout is provided.

## Accessibility and motion

- Every interactive control is keyboard reachable and uses the copper focus
  ring.
- Dialogs and the palette trap focus and restore it on close.
- `prefers-reduced-motion` reduces transitions and animations to effectively
  instant, and Motion uses reduced-motion mode.
- Icon-only controls keep accessible names; the shell rail and tooltip-wrapped
  controls also expose visible tooltips.

## Sources

- `apps/desktop/src/App.tsx`
- `apps/desktop/src/components/shell/AppShell.tsx`
- `apps/desktop/src/components/shell/Sidebar.tsx`
- `apps/desktop/src/components/shell/TopBar.tsx`
- `apps/desktop/src/components/shell/CommandPalette.tsx`
- `apps/desktop/src/components/shell/TransportBar.tsx`
- `apps/desktop/src/components/shell/useAppShortcuts.ts`
- `apps/desktop/src/components/ui/page-header.tsx`
- `apps/desktop/src/components/ui/status-banner.tsx`
- `apps/desktop/src/components/ui/empty-state.tsx`
- `apps/desktop/src/components/ui/metric.tsx`
- `apps/desktop/src/components/ui/waveform.tsx`
- `apps/desktop/src/components/ui/collapsible.tsx`
- `apps/desktop/src/components/ui/tooltip.tsx`
- `apps/desktop/src/components/ui/kbd.tsx`
- `apps/desktop/src/components/views/WorkspaceView.tsx`
- `apps/desktop/src/lib/i18n.ts`
- `apps/desktop/src/lib/theme.ts`
- `apps/desktop/src/styles.css`
