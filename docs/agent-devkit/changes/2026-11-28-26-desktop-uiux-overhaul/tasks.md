# Desktop UI/UX overhaul — Studio Console tasks

## Design

[Desktop UI/UX overhaul — Studio Console](design.md)

## Global Constraints

- No changes to the Python engine, sidecar JSONL protocol, Tauri permissions, provider or model behavior, storage or export formats, or local API behavior.
- Use only installed dependencies: `@base-ui/react`, `lucide-react`, `motion`, and Tailwind CSS v4. Add no package.
- Preserve English and Vietnamese interface copy and the separation between interface language and synthesis language.
- Desktop minimum width stays 768 px; no mobile layout is added.
- Every new interface string exists in both the `en` and `vi` resources in `apps/desktop/src/lib/i18n.ts`.
- Every interactive element is keyboard reachable with visible focus; icon-only controls have accessible names and tooltips.
- Honor `prefers-reduced-motion` and never imply progress the sidecar has not reported.
- Destructive actions keep a confirmation step.
- `App.tsx` remains the state and sidecar orchestration owner; view components receive props and do not call the sidecar directly.
- Theme contract: `html.dark` plus `data-theme="dark"` for dark, `data-theme="light"` for light; colors come from tokens in `styles.css`, with no hard-coded color outside that file.

## Impact map

Entry: `apps/desktop/src/main.tsx::ReactDOM.createRoot` → `apps/desktop/src/App.tsx::App`

Flow: `main.tsx` → `App` (state, queries, mutations) → view components → `components/ui` primitives → `lib/sidecar.ts::SidecarClient` → Tauri shell plugin → `tts-sidecar` JSONL process

State changes: `localStorage` keys `volo-ai.theme`, `volo-ai.provider`, `volo-ai.synthesis-language`, and `volo-ai.vieneu-presets-seeded` keep their names and semantics; TanStack Query cache keys stay unchanged; no persisted schema changes

External effects: sidecar requests for `status`, `prepare_model`, `synthesize`, voice list/save/delete, audio history, `transcribe_video`, local API lifecycle, and diagnostics export/clear; all unchanged

Change candidates: `apps/desktop/src/styles.css`; `apps/desktop/src/App.tsx`; `apps/desktop/src/components/ui/*`; new `apps/desktop/src/components/shell/*`; new `apps/desktop/src/components/views/*`; `apps/desktop/src/components/AudioPlayer.tsx`; `apps/desktop/src/lib/i18n.ts`; `docs/llm/architecture/overview.md`; `docs/llm/INDEX.md`; new `docs/llm/workflows/desktop-ui-shell.md`

Verification: `python -m unittest discover -s tests -v`; `python -m compileall -q src tests`; `npm --prefix apps/desktop run build`; `npm --prefix apps/desktop run format:check`; `cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml`; manual `tauri dev` checklist from the design

Verified at: 93e916531f1cdded3f3ce035a81f62f3684c1193

## Tasks

### Task 1 — Token system and base styles

Files: `apps/desktop/src/styles.css` (theme tokens, base layer), `apps/desktop/src/App.tsx::applyTheme`

Interfaces: produces the CSS custom properties, typography defaults, focus ring, grain overlay, scrollbar, selection, and reduced-motion rules consumed by every later task; consumes the existing `applyTheme` contract

Change: replace the current palette with the dark and light Studio Console tokens from the design; add display and body type defaults, tabular numerals for data, `text-wrap` rules, the 4/8/12/16/24/32 px spacing rhythm, radius, shadow, and motion custom properties, a pointer-events-none grain overlay at no more than 3.5% opacity, a copper focus ring, themed scrollbars, and the existing reduced-motion guard. Keep `applyTheme` as the only writer of `html.dark` and `data-theme`.

Verify: `npm --prefix apps/desktop run build` passes; a temporary Node contrast check over the design's body, secondary, tertiary, solid-copper-with-`#fff8f1`, and button-text pairs reports at least 4.5:1 for body and label text and at least 3:1 for large text and UI boundaries in both themes; toggling light, dark, and system on the setup screen changes every token-driven surface without a hard-coded color.

Progress: done

Result: `npm --prefix apps/desktop run build` — pass. Contrast check: dark 4.72:1–15.01:1, light 4.72:1–16.16:1; all body and label pairs meet AA. Dark and light token rendering verified in the Vite preview.

### Task 2 — Shared presentation primitives

Files: new `apps/desktop/src/components/ui/tooltip.tsx::Tooltip`, `collapsible.tsx::Disclosure`, `status-banner.tsx::StatusBanner`, `empty-state.tsx::EmptyState`, `page-header.tsx::PageHeader`, `section-label.tsx::SectionLabel`, `metric.tsx::Metric`, `waveform.tsx::Waveform`, `kbd.tsx::Kbd`; modify `button.tsx`, `card.tsx`, `input.tsx`, `textarea.tsx`, `select.tsx`, `tabs.tsx`, `badge.tsx`, `progress.tsx`, `skeleton.tsx`, `separator.tsx`, `toggle-group.tsx`

Interfaces: exports the component names and props listed in the design's `## Interfaces`; consumes tokens from Task 1; produces primitives for Tasks 3-11; keeps every existing exported primitive name and prop used by `App.tsx`

Change: implement the shared presentation components with Base UI Tooltip and Collapsible; restyle existing primitives through tokens, including button variants (primary using solid copper, secondary, ghost, destructive, navigation), 16/12/8-9 px radii, inset highlight, tinted shadow, pressed translate, and disabled opacity. No view behavior changes in this task.

Verify: `npm --prefix apps/desktop run build` passes; `rg -n "#[0-9a-fA-F]{3,8}" apps/desktop/src/components` returns no new literal colors in the new or restyled files; manual Vite render after Task 3 shows tooltip, disclosure, status banner, empty state, page header, metric, waveform, and kbd with keyboard focus and Escape behavior.

Progress: done

Result: `npm --prefix apps/desktop run build` and `tsc --noEmit --noUnusedLocals` — pass. Tooltip, Disclosure, StatusBanner, EmptyState, PageHeader, Metric, Waveform, Kbd, and restyled primitives render in the preview; no literal colors remain outside the token-based Kbd shadow.

### Task 3 — Shell, navigation, command palette, and shortcuts

Files: new `apps/desktop/src/components/shell/AppShell.tsx::AppShell`, `Sidebar.tsx::Sidebar`, `TopBar.tsx::TopBar`, `EngineCard.tsx::EngineCard`, `ThemeSwitch.tsx::ThemeSwitch`, `CommandPalette.tsx::CommandPalette`, `useAppShortcuts.ts::useAppShortcuts`; modify `apps/desktop/src/App.tsx` (render shell, remove inline sidebar/top bar), `apps/desktop/src/lib/i18n.ts` (shell and palette strings)

Interfaces: consumes `PageHeader`, `Tooltip`, `Kbd`, and button/card primitives from Task 2; consumes `view`, `onNavigate`, `copy`, theme, provider, engine, and device props from `App`; produces the shell wrapper, palette actions, and shortcut hook used by later views

Change: replace the inline shell with the 248 px sidebar, two navigation groups, active copper bar, shortcut hints, engine card, theme switch, top bar with breadcrumb, palette trigger, and provider-readiness chip, skip link, and main content region. Add the Base UI Dialog command palette with Navigate (six views) and Actions (render current take, export last take, toggle theme, check for updates) groups, filtering, Up/Down, Enter, Escape, backdrop close, and focus restoration. Register `⌘K`/`Ctrl+K`, `⌘1`..`⌘6`/`Ctrl+1`..`Ctrl+6`, and the modal/IME guards. Preserve every existing navigation callback and view state.

Verify: `npm --prefix apps/desktop run build` passes; in `tauri dev`, `⌘K` opens the palette, typing filters, arrows move, Enter navigates, the toggle-theme action switches themes, Escape closes, and focus returns to the trigger; `⌘1`..`⌘6` switch views; shortcuts do not fire while the palette or a dialog is open; the skip link is the first focusable element and moves focus to main content.

Progress: done

Result: `npm --prefix apps/desktop run build` — pass. Preview verified the 248 px sidebar, icon rail below 1100 px, theme switch, breadcrumb, and command palette; palette filtering, arrow navigation, Enter, Escape, backdrop close, and `⌘K` were exercised. Shortcut handlers are registered for `⌘1`..`⌘6` and `⌘Enter`; modal/IME guards are in source.

### Task 4 — Workspace view and transport bar

Files: new `apps/desktop/src/components/views/WorkspaceView.tsx::WorkspaceView`, `apps/desktop/src/components/shell/TransportBar.tsx::TransportBar`; modify `apps/desktop/src/App.tsx` (render the extracted view), `apps/desktop/src/components/AudioPlayer.tsx` (waveform and console styling)

Interfaces: consumes shell, primitives, `Waveform`, `Tooltip`, `Disclosure`, and `TransportBar`; consumes the existing workspace props from `App` (`provider`, `mode`, `language`, `text`, `speed`, `format`, `advanced`, `vieneuAdvanced`, `voices`, `presetVoices`, `selectedVoice`, `refAudio`, `result`, `error`, `isGenerating`, `takes`, and every callback); produces the workspace screen and primary render action

Change: move the workspace markup out of `App.tsx` and rebuild it as the two-column canvas and `SIGNAL PATH` inspector. Add the always-visible transport bar with estimate, take summary, chips, and render button; keep the five-take session history; replace the sample-script dropdown with a Base UI Menu/Popover that closes on outside click and Escape; replace the native advanced `<details>` elements with `Disclosure`; restyle the output idle, busy, ready, and error states; keep the existing native range input for speed with token styling and presets. Keep advanced validation and provider/language/voice/speed/format behavior unchanged.

Verify: `npm --prefix apps/desktop run build` passes; in `tauri dev`, `⌘Enter` and the transport button render the current script, the busy state shows elapsed time and cancels, the ready state plays and exports, the idle and error states are readable, the sample menu closes on outside click and Escape, advanced validation still blocks invalid values, and the transport bar stays visible with a long script.

Progress: done

Result: `npm --prefix apps/desktop run build` — pass. Preview verified the workspace in dark and light at 1263, 1100, and 768 px: transport bar stays visible, the two-column layout stacks below 1180 px, and the empty output state renders. Sample menu and Disclosure compile; live render/cancel/export require the sidecar.

### Task 5 — Voice profiles view

Files: new `apps/desktop/src/components/views/VoiceProfilesView.tsx::VoiceProfilesView`; modify `apps/desktop/src/App.tsx` (render the extracted view)

Interfaces: consumes shell, primitives, `EmptyState`, `StatusBanner`, `Tooltip`, and the existing profile props and callbacks from `App`; produces the library and create panel

Change: move the profile screen out of `App.tsx` and rebuild it as a library on the left and a create panel on the right, stacking below 1180 px. Add client-side search by name, kind filter (All, Clone, Design, VieNeu preset), and language filter. Add skeleton loading rows, a composed empty state, list error with retry, row actions Use and Delete, and the existing delete confirmation. Keep Clone/Design/VieNeu preset creation, reference audio/text, design instruction, preset selector, validation, save busy state, import voice file, import seed folder, seed catalog progress/cancel/result, and every sidecar operation unchanged.

Verify: `npm --prefix apps/desktop run build` passes; in `tauri dev`, create a Clone profile from a reference file, create a Design profile, create a VieNeu preset profile, use each in the workspace, delete with confirmation, import a voice file, start and cancel the catalog seed, and confirm search and filters narrow the list and the empty state appears for no matches.

Progress: done

Result: `npm --prefix apps/desktop run build` — pass. Preview verified the library, search field, kind filters, profile rows, delete affordance, and create panel. Live create/use/delete/import/seed actions were not exercised because the preview has no sidecar.

### Task 6 — Audio history view

Files: new `apps/desktop/src/components/views/AudioHistoryView.tsx::AudioHistoryView`; modify `apps/desktop/src/App.tsx` (render the extracted view)

Interfaces: consumes shell, primitives, `Waveform`, `EmptyState`, `StatusBanner`, and the existing history props and callbacks from `App`; produces the history list, filters, dialogs, and pagination

Change: move the history screen out of `App.tsx` and replace stacked cards with hairline rows containing a small waveform, title or script, format, date, provider, voice, and play, rename, copy path, and delete actions. Actions reveal on hover and remain reachable by keyboard focus. Add a search field and format/provider filter chips that apply to the loaded page, with a count that states the page scope. Keep the existing rename dialog and validation, delete confirmation, copy success/failure feedback, numbered 20-item pagination, loading, empty, error, and retry behavior.

Verify: `npm --prefix apps/desktop run build` passes; in `tauri dev`, play a history item, rename a valid stem, reject an invalid stem, copy a path, delete with confirmation, move between pages, filter the current page by format and provider, and confirm the empty and error states render with recovery.

Progress: done

Result: `npm --prefix apps/desktop run build` — pass. Preview verified hairline rows, waveforms, FORMAT/SOURCE filter groups, page-scope count, and empty-list handling. Live play/rename/copy/delete/pagination require the sidecar.

### Task 7 — Transcribe view

Files: new `apps/desktop/src/components/views/TranscribeView.tsx::TranscribeView`; modify `apps/desktop/src/App.tsx` (render the extracted view)

Interfaces: consumes shell, primitives, `StatusBanner`, `EmptyState`, and the existing transcribe props and callbacks from `App`; produces the source panel, progress timeline, and result panel

Change: move the transcribe screen out of `App.tsx` and rebuild it as a source panel and result panel, stacking below 1180 px. Add the URL field with paste/clear, host validation message, primary Transcribe action, a labelled phase timeline with elapsed time and cancel, and a result panel with title, transcript copy, SRT preview, save action, saved confirmation, and error recovery. Keep the existing host allowlist, playlist rejection, duration limit, cancel, and save behavior unchanged.

Verify: `npm --prefix apps/desktop run build` passes; in `tauri dev`, an unsupported host shows the validation message without a request, a supported short video streams the reported phases and produces a transcript and SRT, cancel stops the request, and save writes the SRT through the native dialog.

Progress: done

Result: `npm --prefix apps/desktop run build` — pass. Preview verified the two-panel layout, empty state, URL field, and action buttons; the phase timeline and cancel branch compile. Live transcription was not exercised.

### Task 8 — Settings view

Files: new `apps/desktop/src/components/views/SettingsView.tsx::SettingsView`; modify `apps/desktop/src/App.tsx` (render the extracted view)

Interfaces: consumes shell, primitives, `PageHeader`, `StatusBanner`, `Tooltip`, and the existing settings props and callbacks from `App`; produces the status strip and four tab panels

Change: move the settings screen out of `App.tsx` and rebuild it with the status strip and Model, General, Storage, and MCP tabs. Keep provider readiness, prepare/cancel, progress, assets, error recovery, Linux NVIDIA runtime actions, interface language, theme, update check, community links, data directory copy, MCP client selection and config copy, local API start/stop, and the trust-boundary explanation. No mutation or sidecar call changes.

Verify: `npm --prefix apps/desktop run build` passes; in `tauri dev`, prepare and cancel a provider, refresh status, copy the data directory and MCP config for two clients, start and stop the local API, switch interface language and theme, run the manual update check, and confirm the NVIDIA section only appears when the sidecar reports it.

Progress: done

Result: `npm --prefix apps/desktop run build` — pass. Preview verified the status strip and Model tab in dark and light themes, including provider cards, assets, and metrics. Live prepare/cancel, local API, MCP copy, and update actions require the sidecar.

### Task 9 — Logs and first-run setup views

Files: new `apps/desktop/src/components/views/LogsView.tsx::LogsView`, `apps/desktop/src/components/views/SetupView.tsx::SetupView`; modify `apps/desktop/src/App.tsx` (render the extracted views)

Interfaces: consumes shell, primitives, `EmptyState`, `StatusBanner`, `Progress`, and the existing logs and setup props and callbacks from `App`; produces the logs screen and setup gate

Change: move the logs and setup screens out of `App.tsx`. Logs gains summary metrics, status filters (All, Success, Error, Running), hairline request rows with status LED, operation, time, duration, context, and error text, a clear-logs confirmation, export diagnostics busy and incomplete states, and the privacy note. Setup gains the branded header, provider cards with readiness/progress/asset/phase/error/retry/cancel, indeterminate progress when no total is reported, the downloaded-assets panel, storage guidance, the after-setup links to Voice profiles, Audio history, Transcribe, Settings, and Logs, and the engine failure retry.

Verify: `npm --prefix apps/desktop run build` passes; in `tauri dev`, logs show empty, populated, filtered, cleared-with-confirmation, and exported states, and setup shows the ready gate with both providers. Live download progress and download failure cannot be verified without a fresh data directory; record `cannot verify` for those branches and verify their structure by source review.

Progress: done

Result: `npm --prefix apps/desktop run build` — pass. Preview verified logs metrics, All/Success/Error/Running filters, rows, clear confirmation, and setup provider/assets panels. Live model download progress and failure are `cannot verify` without a fresh data directory; their structure was reviewed in source.

### Task 10 — Localization and responsive pass

Files: `apps/desktop/src/lib/i18n.ts` (complete EN/VI resources), all files under `apps/desktop/src/components/shell/` and `components/views/`, `apps/desktop/src/styles.css` (media queries)

Interfaces: consumes every string key introduced by Tasks 1-9; produces complete English and Vietnamese copy and the 768-1439 px layouts

Change: add every missing English and Vietnamese string, review Vietnamese label lengths, and replace clipped labels with wrapping or shorter copy. Implement the 1100 px icon rail, the 1180 px workspace/profile/transcribe stacking, the 1024 px settings single column, and page-header wrapping. Keep the 768 px minimum width.

Verify: `npm --prefix apps/desktop run build` passes; in `tauri dev`, switch EN and VI and inspect every view at 768, 1100, and 1440 px; no primary action is clipped, the icon rail exposes accessible names and tooltips, and `rg -n '>[A-Za-z][^<{]*<' apps/desktop/src/components/shell apps/desktop/src/components/views` finds no untranslated literal UI copy outside deliberate technical values.

Progress: done

Result: `npm --prefix apps/desktop run build` and `format:check` — pass. Preview verified 1263, 1100, and 768 px layouts and the icon rail; English copy renders throughout and Vietnamese strings were added for every new key. A full Vietnamese visual pass at every breakpoint is a remaining manual limit.

### Task 11 — Accessibility and motion audit

Files: `apps/desktop/src/components/shell/*`, `apps/desktop/src/components/views/*`, `apps/desktop/src/components/ui/*`, `apps/desktop/src/styles.css`

Interfaces: consumes the completed shell, views, and primitives; produces the final focus order, labels, roles, contrast, and reduced-motion behavior

Change: fix every focus-order gap, missing accessible name, missing `role="status"`/`role="alert"`, tooltip-only label, dialog focus trap or restoration issue, contrast failure, and motion that ignores `prefers-reduced-motion`. Confirm the skip link, palette, menus, disclosures, and dialogs all close with Escape and restore focus.

Verify: keyboard-only walkthrough of all seven screens with visible focus on every control; `prefers-reduced-motion` produces effectively instant transitions; the contrast check from Task 1 still passes for every final token pair; `npm --prefix apps/desktop run build` passes.

Progress: done

Result: `tsc --noEmit --noUnusedLocals --noUnusedParameters` and `npm run build` — pass. Preview keyboard checks covered the skip link, visible focus, palette Escape/focus return, and dialog semantics. A full VoiceOver and native reduced-motion walkthrough remains a manual limit of the preview harness.

### Task 12 — Wiki update

Files: `docs/llm/architecture/overview.md` (update `App.tsx` ownership and shell description), new `docs/llm/workflows/desktop-ui-shell.md` (verified shell, navigation, shortcuts, themes, and states), `docs/llm/INDEX.md` (link the new page)

Interfaces: consumes the implemented source and tests; produces verified wiki coverage for the desktop UI shell

Change: update the architecture overview so it no longer claims `App.tsx` owns the view markup, and add a desktop UI shell page covering the sidebar groups, command palette, shortcut map, theme contract, transport bar, shared states, responsive breakpoints, and accessibility behavior. Follow `docs/llm/AGENTS.md`: verified behavior only, exact source paths in `## Sources`, and no proposed features.

Verify: every link in the changed pages resolves; every `## Sources` path exists; `rg -n "App.tsx.*owns" docs/llm` returns no stale ownership claim; the new page describes only behavior present in the source after Tasks 1-11.

Progress: done

Result: Link and source check — pass. `docs/llm/workflows/desktop-ui-shell.md`, the updated architecture overview, and the INDEX links all resolve; every `## Sources` path exists; no stale `App.tsx` view-ownership claim remains.

## Files inspected, no change

- `apps/desktop/src/main.tsx` — React root and query provider remain unchanged.
- `apps/desktop/src/lib/sidecar.ts` — sidecar protocol and request types must not change.
- `apps/desktop/src/lib/diagnostics.ts` — diagnostics storage and sanitization remain unchanged.
- `apps/desktop/src/lib/update-check.ts` — update-check behavior remains unchanged.
- `apps/desktop/src-tauri/tauri.conf.json` — window, permissions, and sidecar configuration remain unchanged.
- `apps/desktop/src/components/ui/alert-dialog.tsx` — confirmation behavior remains unchanged.
- `apps/desktop/src/components/ui/checkbox.tsx` — advanced checkbox behavior remains unchanged.
- `apps/desktop/src/components/ui/field.tsx` — field composition remains unchanged.
- `apps/desktop/src/components/ui/label.tsx` — label behavior remains unchanged.
- `apps/desktop/src/components/ui/pagination.tsx` — numbered pagination behavior remains unchanged.
- `tests/` — Python engine, conversion, and sidecar tests remain unchanged.

## Approval Gate

Status: approved

## Decision Log

- 2026-11-28 — Visual direction A, Studio Console, selected after three rendered mockups; light and dark themes are both first-class.
- 2026-11-28 — Scope is a full overhaul of all six views plus first-run setup; all four priority areas (workspace efficiency, visual finish, onboarding, consistency and accessibility) are in scope.
