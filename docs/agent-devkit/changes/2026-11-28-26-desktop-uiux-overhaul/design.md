# Desktop UI/UX overhaul — Studio Console

Issue: 26

## Goal

Replace the Volo AI desktop presentation layer with a coherent "Studio Console"
design system across the shell, first-run setup, synthesis workspace, transcribe,
voice profiles, audio history, settings, and logs. The redesign must make the
primary action visible, make navigation and state legible, support light and dark
themes as equals, and preserve every existing sidecar, engine, storage, and
provider behavior.

## Previous work

- [Volo AI Desktop UI System](../../specs/2026-09-13-desktop-ui-system-design.md)
- [Volo AI Desktop UI System plan](../../plans/2026-09-13-desktop-ui-system-plan.md)

The prior UI system established Tailwind v4, Base UI-backed shadcn components,
Geist, motion, EN/VI copy, and the warm palette. It also planned to extract screen
boundaries from `App.tsx`; that extraction was not completed and `App.tsx` remains
a 5,468-line file. This change completes the extraction as part of the redesign so
each screen can be changed and reviewed independently.

## Scope

In scope:

- A new Studio Console token system in `apps/desktop/src/styles.css` for dark and
  light themes, including color, typography, spacing, radii, shadows, grain, focus,
  and motion.
- A reworked application shell: sidebar navigation, top bar, page header, command
  palette, keyboard navigation, engine status, theme switch, skip link, and the
  workspace transport bar.
- Redesigned first-run setup, workspace, transcribe, voice profiles, audio
  history, settings, and logs screens.
- Shared presentation primitives for tooltips, disclosures, empty states, status
  banners, page headers, section labels, metrics, waveforms, and the transport bar.
- Extraction of screen components out of `App.tsx` into `components/views/` and
  shell components into `components/shell/`, keeping state ownership and sidecar
  orchestration in `App.tsx`.
- EN/VI copy for every new interface string, with a Vietnamese length and
  truncation review.
- Desktop responsive behavior from 768 px upward, including an icon rail below
  1100 px.
- Accessibility and reduced-motion verification.
- A verified wiki page for the desktop UI shell and an update to the architecture
  overview.

Out of scope:

- No Python engine, sidecar JSONL protocol, Tauri permission, provider, model,
  storage format, export format, or API behavior changes.
- No new cloud, auth, recording, batch, mobile, or account features.
- No new runtime dependency. The redesign uses the installed `@base-ui/react`,
  `lucide-react`, `motion`, and Tailwind CSS v4.
- No change to persisted keys or user data. Existing `volo-ai.*` local-storage
  keys remain valid.
- No marketing site work.

## Behavior

### Visual system

The direction is Studio Console: a warm charcoal console in dark mode and a warm
paper "daylight" console in light mode, with copper as the single accent.

Dark tokens:

- Background `#121110`, elevated `#171614`, panel `#1b1917`, raised `#201d1a`,
  strong raised `#26221e`.
- Hairline `#2d2925`, strong hairline `#3d3832`.
- Text `#f1ede5`, secondary `#b5ada1`, tertiary `#8e867b`.
- Copper `#c97b4a`, strong `#db8b57`, soft `#2a1d16`, border `#4a2f22`; filled
  primary controls use solid copper `#b3542f` with `#fff8f1` text.
- Success `#74b087`, success surface `#17251c`; destructive `#d96a5f`; warning
  `#d9a441`.

Light tokens:

- Background `#f2efe7`, elevated `#f8f6f0`, panel `#fbf9f4`, raised `#f2eee4`,
  strong raised `#eae5d9`.
- Hairline `#ddd7cb`, strong hairline `#c9c2b4`.
- Text `#1e1c19`, secondary `#6d675d`, tertiary `#746e64`.
- Copper `#b3542f`, strong `#9c4526`, soft `#f4e4d9`, border `#e2bda7`; filled
  primary controls use solid copper `#9c4526` with `#fff8f1` text.
- Success `#3f7a52`, success surface `#e6f0e7`; destructive `#b34e46`; warning
  `#a56b35`.

Theme behavior keeps the existing contract: `applyTheme` sets `html.dark` and
`data-theme="dark|light"`, and `system` follows `prefers-color-scheme` changes
while the app is open. Both themes must render every view with no hard-coded
color outside the token layer.

Typography uses Geist and Geist Mono. Display headings use 31-34 px with
`-0.035em` tracking and `text-wrap: balance`; section titles use 16-17 px;
body copy uses 13.5-14 px with `text-wrap: pretty` and a 65-character measure;
mono labels use 9.5-10 px with `0.14-0.18em` tracking; numeric data uses
`font-variant-numeric: tabular-nums`.

Surfaces use a 16 px outer radius, 12 px inner radius, and 8-9 px control radius.
Spacing follows a 4, 8, 12, 16, 24, 32 px rhythm, with 18-24 px between major
sections. Panels use a 1 px hairline, an inset top highlight, and a tinted shadow rather
than pure black. A fixed pointer-events-none grain overlay is allowed at no more
than 3.5% opacity. Gradients are limited to the brand mark and the primary button's
subtle vertical shade. Copper is the only accent; success, warning, and destructive
colors appear only for state.

### Shell and navigation

The shell is a 248 px sidebar plus a flexible main column.

- Sidebar: brand block, `WORKSPACE` group with Synthesize, Transcribe, Voice
  profiles, Audio history; `SYSTEM` group with Settings, Logs. The active item has
  a copper left bar, a panel background, and a copper icon. Each item reveals its
  shortcut (`⌘1` to `⌘6`) on hover and focus.
- Sidebar footer: engine card with an LED, readiness label, provider and device
  summary; theme switch with light, dark, and system options.
- Top bar: breadcrumb `STUDIO / <VIEW>`, command palette trigger showing
  `Search or jump to…` and `⌘K`, and a provider-readiness chip.
- Page header: mono eyebrow, display title, description, and page actions.
- A visually hidden "Skip to content" link becomes visible on focus and moves
  focus to the main content region.
- Below 1100 px the sidebar collapses to a 72 px icon rail with accessible names
  and tooltips; the main content keeps its own scroll.

### Command palette and keyboard

`⌘K` on macOS and `Ctrl+K` elsewhere opens a modal command palette. It contains
two groups: Navigate (the six views) and Actions (render current take, export the
last take, toggle theme, check for updates). Typing filters items by visible
label. Up/Down moves the active option, Enter activates it, Escape closes it,
clicking the backdrop closes it, and focus returns to the element that opened it.
The palette uses Base UI Dialog semantics with a labelled input and listbox-style
active option.

Global shortcuts:

- `⌘1`..`⌘6` / `Ctrl+1`..`Ctrl+6` navigate to the six views.
- `⌘Enter` / `Ctrl+Enter` renders from the workspace.
- `Escape` closes the topmost palette, menu, disclosure, or dialog.
- Shortcuts do not fire while a modal dialog or the command palette is open, or
  during IME composition.

### Workspace

The workspace is a two-column layout: script canvas on the left and a 356 px
inspector on the right. Below 1180 px the inspector stacks below the canvas.

- Canvas header: `SCRIPT CANVAS`, document title, live word/character/estimated
  duration stats, sample-script menu, copy, and clear.
- The sample-script menu is a Base UI Menu/Popover with outside-click close,
  Escape close, keyboard navigation, and focus return.
- The script textarea uses 16.5 px text at 1.85 line-height, a 200 px minimum
  height, `⌘Enter` rendering, and a footer hint.
- Output preview shows one of four states: idle prompt, busy with elapsed time and
  cancel, ready with player and export, or error with the message. The existing
  five-take session history remains.
- The inspector is labelled `SIGNAL PATH` and contains provider, language, voice
  source, speed, output format, advanced controls, and a device strip. Provider
  and language use segmented controls; voice uses the existing select; speed uses
  a fader plus presets for OmniVoice; advanced controls use a Base UI Collapsible
  disclosure instead of native `<details>`.
- The transport bar is fixed to the bottom of the workspace content area and
  always shows estimated duration, take summary, active provider/format/speed
  chips, and the primary `Render speech` button. The render button reflects busy,
  disabled, and provider-not-ready states with a visible reason.
- Existing synthesis, cancel, export, take selection, advanced validation, and
  profile/reference selection behavior is unchanged.

### Transcribe

The transcribe view is a two-panel layout: source input on the left and result on
the right, stacking below 1180 px.

- Source panel: URL field, paste/clear affordance, host validation message, and a
  primary `Transcribe` action.
- Progress shows the reported phases (metadata, fetch, audio, transcribe) as a
  labelled timeline with elapsed time and a cancel action. No phase advances
  without a sidecar event.
- Result panel: title, plain transcript with copy, timestamped SRT preview, save
  action, saved confirmation, and error recovery. Empty and error states use the
  shared components.
- Existing host allowlist, playlist rejection, duration limit, and save behavior
  are unchanged.

### Voice profiles

The view is a library on the left and a create panel on the right, stacking below
1180 px.

- Library header: count, search field, kind filter (All, Clone, Design, VieNeu
  preset), and language filter. Filtering is client-side over the loaded profile
  list.
- Rows show name, kind badge, language, default marker, readiness, and actions Use
  and Delete. Delete uses the existing confirmation dialog. Loading uses skeleton
  rows; empty, error, and retry states use shared components.
- Create panel: kind selector (Clone, Design, VieNeu preset), name, reference
  audio and reference text for Clone, design instruction for Design, preset
  selector for VieNeu preset, validation, save busy state, and inline errors.
- Import voice file, import seed folder, and seed VieNeu catalog actions remain in
  the page header. Seed progress, cancellation, and result summary remain.
- Existing profile data, sidecar operations, and seeded-profile behavior are
  unchanged.

### Audio history

- Header shows total count and refresh, plus a search field and format/provider
  filter chips. Filtering applies only to the loaded page and the UI states that
  scope in the result count so it is not mistaken for a server-wide search.
- Rows use hairline separators instead of stacked cards. Each row shows a small
  waveform preview, title or script, format, date, provider, voice, and actions
  play, rename, copy path, and delete.
- Actions reveal on hover and remain reachable by keyboard. Rename uses the
  existing dialog and validation; delete uses the existing confirmation dialog;
  copy path reports success and failure inline.
- Pagination remains 20 items per page with numbered pages. Loading, empty, error,
  and retry states use shared components.
- Existing history operations and metadata behavior are unchanged.

### Settings

- Page header with title, description, and back-to-workspace action.
- A status strip summarizes engine online state, selected provider readiness,
  device, and data directory.
- Four tabs remain: Model, General, Storage, MCP. The tab list is keyboard
  operable and scrolls horizontally at narrow widths.
- Model: provider cards with readiness, prepare/cancel, progress, asset summary,
  error recovery, and the Linux NVIDIA runtime section when reported.
- General: interface language, theme, update check, community links.
- Storage: data directory with copy, storage explanation, and related actions.
- MCP: client selector, generated config with copy, local API start/stop with
  state and errors, and the trust-boundary explanation.
- Existing actions, mutations, and sidecar calls are unchanged.

### Logs

- Summary metrics for total requests, errors, and running requests.
- Status filter (All, Success, Error, Running) and a clear-logs action with
  confirmation.
- Request rows show status LED, operation, time, duration, provider or voice
  context, and error text. Empty, loading, and error states use shared components.
- Export diagnostics keeps its busy state and incomplete-report warning; the
  privacy note remains.
- Logs remain reachable during first-run setup.

### First-run setup

- Branded header, title, description, and storage guidance.
- Provider cards show readiness, progress, current asset, phase, error, retry,
  cancel, and a prepared state. Progress is indeterminate when the sidecar does not
  report a total.
- A "what is downloaded" panel lists assets and storage requirements.
- An "after setup" panel explains offline use and links to Voice profiles, Audio
  history, Transcribe, Settings, and Logs.
- Engine failure shows a retry action and a readable reason. Setup remains
  keyboard operable and respects reduced motion.

### Shared states and components

The redesign adds source-owned presentation components:

- `PageHeader` (eyebrow, title, description, actions).
- `SectionLabel`, `Metric`.
- `StatusBanner` with success, error, and info tones and `role="status"` or
  `role="alert"`.
- `EmptyState` with icon, title, description, and optional action.
- `Disclosure` backed by Base UI Collapsible.
- `Tooltip` backed by Base UI Tooltip for icon-only controls.
- `Waveform` for the output player and history previews; it is decorative with an
  accessible label on its container.
- `TransportBar` for the workspace primary action.
- `CommandPalette` and a `useAppShortcuts` hook.

Existing `components/ui/` primitives are restyled through tokens rather than
duplicated. New components are added only where a shared state or interaction
appears in two or more views.

### Responsive behavior

- 1440 px and wider: 248 px sidebar, 356 px inspector, two-column settings.
- 1100-1439 px: sidebar remains, content padding reduces, inspector narrows.
- 768-1099 px: sidebar becomes a 72 px icon rail; workspace, profiles, transcribe,
  and settings stack to one column; page headers wrap.
- The app keeps its existing 768 px minimum width; no mobile layout is added.

### Motion

View changes use a 180-220 ms opacity and 8 px translate transition through
Motion. Disclosure, hover, and focus use CSS transitions of 150-200 ms. Busy
states use a spinner only where a determinate shape is unavailable. All motion is
disabled or reduced to 0.01 ms under `prefers-reduced-motion: reduce`, and no
animation implies progress that the sidecar has not reported.

### Accessibility

- Every interactive control is reachable by keyboard and shows a visible focus
  ring using the copper token.
- Icon-only buttons keep accessible names and gain tooltips.
- Dialogs and the palette trap focus, label themselves, close on Escape, and
  restore focus.
- Status and error regions use `role="status"` or `role="alert"` as appropriate.
- Text and interactive colors meet WCAG AA contrast in both themes; the design
  review checks body, secondary, tertiary, copper-on-panel, and button text pairs.
- The skip link is the first focusable element.
- Reduced motion and system theme changes are honored.

### Localization

Every new label, description, empty state, error, shortcut hint, filter, and
tooltip is added to `apps/desktop/src/lib/i18n.ts` in English and Vietnamese.
The interface language remains independent of the synthesis language. Vietnamese
labels are reviewed at the narrowest supported widths for truncation, and buttons
use wrapping or shorter copy rather than clipped text.

### Code organization

`App.tsx` remains the state and sidecar orchestration owner. Screen components move
to `apps/desktop/src/components/views/` and shell components to
`apps/desktop/src/components/shell/`. Existing `components/ui/` primitives remain
the shared control layer. The extraction preserves every prop, callback, query,
mutation, and sidecar request; it is a move plus presentation change, not a state
rewrite. No new global store is introduced.

## Edge cases

- Theme is `system` and the OS theme changes while the app is open: tokens switch
  without reload and without losing unsaved form state.
- A provider is not ready: the render action is disabled and the transport bar
  shows the reason; setup remains reachable.
- The sidecar is offline or exits: every view shows its error state and retry path;
  the shell engine card reflects the offline state.
- A modal is open: global navigation shortcuts do not fire; Escape closes the
  topmost layer and restores focus.
- The user is composing IME text: global shortcuts do not fire.
- Voice, profile, history, log, and result lists are empty: a composed empty state
  with the relevant next action is shown.
- Vietnamese copy is longer than English: labels wrap or shorten; no clipped
  primary action.
- A history filter is active: the result count states that filtering applies to the
  loaded page.
- Rename or delete fails: the dialog stays open with an inline error and the row is
  unchanged.
- Copy or export fails: inline error or failed-copy feedback appears; no silent
  failure.
- Setup progress has no total: the bar is indeterminate and no percentage is shown.
- Window is resized across 1100 px or 1180 px: the sidebar and grids change without
  losing focus or scroll position.
- Reduced motion is enabled: transitions are effectively instant; no layout jump.
- A long script is rendered: the transport bar stays visible and the canvas scrolls
  independently.

## Interfaces

Theme contract:

- `html.dark` and `data-theme="dark"` for dark; `data-theme="light"` for light.
- CSS custom properties own every color; components use `var(--token)` or Tailwind
  theme mappings only.
- `ThemeMode` remains `"light" | "dark" | "system"`; `applyTheme` remains the single
  writer.

New component interfaces (names and responsibilities, not implementations):

- `AppShell({ view, onNavigate, copy, theme, onThemeChange, provider, engine, device, children })`
  — sidebar, top bar, skip link, and main content region.
- `CommandPalette({ open, onOpenChange, onNavigate, onAction, copy })` — modal
  search and action list.
- `useAppShortcuts({ onNavigate, onRender, enabled })` — registers global shortcuts
  and ignores events while a modal is open or IME composition is active.
- `TransportBar({ estimate, takeSummary, chips, state, onRender, copy })` — fixed
  workspace action bar.
- `PageHeader({ eyebrow, title, description, actions })`.
- `StatusBanner({ tone, children, role })`.
- `EmptyState({ icon, title, description, action })`.
- `Disclosure({ title, children, defaultOpen })`.
- `Tooltip({ label, children })`.
- `Waveform({ values, progress, label })` — decorative bars with a container label.
- `Metric({ label, value, tone })`.

Shortcut map:

- `mod+1`..`mod+6` → views in sidebar order.
- `mod+k` → command palette.
- `mod+enter` → render from workspace.
- `escape` → close topmost layer.

No backend, sidecar, Tauri, schema, or dependency interface changes.

## Verification

Baseline before the first source edit: run the checks below and record any
pre-existing failure.

Automated checks:

- `python -m unittest discover -s tests -v`
- `python -m compileall -q src tests`
- `npm --prefix apps/desktop run build` (TypeScript and Vite)
- `npm --prefix apps/desktop run format:check`
- `cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml`

Manual checks in `npm --prefix apps/desktop run tauri dev`:

- Each of the seven screens renders in light and dark themes.
- `⌘K`, `⌘1`..`⌘6`, `⌘Enter`, and Escape behave as specified, including focus
  restoration.
- Setup, workspace render/cancel/export, transcribe success and invalid URL,
  profile create/use/delete, history play/rename/copy/delete/pagination, settings
  provider and local API actions, logs clear/export, and update check still work.
- Empty, loading, busy, error, and recovery states appear where specified.
- EN and VI at 768, 1100, and 1440 px with no clipped primary action.
- Keyboard-only walkthrough of every view; visible focus on every control.
- `prefers-reduced-motion` produces effectively instant transitions.
- Contrast spot check of body, secondary, tertiary, copper button, and status
  colors in both themes.

Verification limit: the Tauri desktop UI cannot be exercised in a plain browser
because the sidecar requires the Tauri runtime. Visual review of setup, settings,
and logs can use the Vite dev server; workspace, profiles, history, and transcribe
require `tauri dev`.

## Related context

- [Architecture overview](../../../llm/architecture/overview.md) — entry points,
  `App.tsx` ownership, sidecar boundaries, and existing desktop view behavior.
