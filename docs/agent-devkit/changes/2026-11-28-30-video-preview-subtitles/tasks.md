# Video preview and subtitle-first transcription tasks

## Design

[Video preview and subtitle-first transcription](design.md)

## Global Constraints

- Public videos only: no cookies, login, PO-token provider or access-control bypass; the existing host allowlist (YouTube, Facebook) and URL validation apply to `inspect_video` too.
- `inspect_video` lists every manual subtitle track and, from automatic captions, only the track whose key ends in `-orig`; machine-translated automatic tracks are never listed; a track with no `json3` format is omitted; `key` is the exact yt-dlp key and `label` is the track name when present, else the key.
- `duration_ok` is true only when the duration is positive and at most 60 minutes; `inspect_video` returns `duration_ok` false with the title instead of a `duration_limit` error; `transcribe_video` still enforces the 60-minute rule for both sources.
- `transcribe_video` `source` defaults to `whisper` and behaves exactly as today; `subtitles` requires a `subtitle_key` that the video currently lists, else `invalid_input`; it needs no model, no audio download and no ffmpeg.
- For an `auto` track each cue's end is clamped to the next cue's start; manual cues are used as they are; empty cues are dropped.
- A caption fetch failure (including HTTP 429) returns `subtitles_unavailable`; never fall back to Whisper silently.
- `inspect_video` must not block the protocol loop and must not make a concurrent transcription answer `busy`.
- No thumbnails, no caching of metadata, no batch or playlist support, no media saving.
- The Transcribe view is reachable without OmniVoice; only the Whisper source needs it.
- All new user-facing strings exist in both `en` and `vi`.

## Impact map

Entry: `src/tts_mcp/desktop.py::dispatch_request` (`transcribe_video` branch, new `inspect_video` branch) and `src/tts_mcp/transcribe.py::transcribe_video`; UI entry `apps/desktop/src/App.tsx` (`startTranscription`, `transcribeMutation`) feeding `apps/desktop/src/components/views/TranscribeView.tsx`.
Flow: UI Check → sidecar `inspect_video` → `validate_video_url` → yt-dlp `extract_info(download=False)` → tracks and `duration_ok` → preview card; UI Start → `transcribe_video` with `source` → Whisper path (`_fetch_audio` → `_normalize_audio` → `engine.transcribe_with_timestamps` → `_transcript_and_srt`) or subtitles path (re-extract → chosen track `json3` → cues → SRT) → result shown and saved through the existing save flow.
State changes: none persisted (temporary directory behavior of the Whisper path unchanged).
External effects: yt-dlp network requests to the video site: one extra metadata request per preview, plus one metadata and one caption request per subtitle transcription.
Change candidates: `src/tts_mcp/transcribe.py`, `src/tts_mcp/desktop.py`, `tests/test_desktop.py`, `apps/desktop/src/lib/sidecar.ts`, `apps/desktop/src/lib/transcribe.ts`, `apps/desktop/src/App.tsx`, `apps/desktop/src/components/views/TranscribeView.tsx`, `apps/desktop/src/lib/i18n.ts`; docs under `docs/llm/`.
Verification: `python -m unittest discover -s tests -v`; `python -m compileall -q src tests`; `npm --prefix apps/desktop run build`; real-sidecar and browser-harness checks. Baseline before the first edit: the working tree already holds uncommitted user changes, including the not-yet-reviewed change `2026-11-28-29-vieneu-default-provider` in `App.tsx`, `i18n.ts`, `sidecar.ts`, `SetupView.tsx`, `WorkspaceView.tsx`, `SettingsView.tsx`, `app-helpers.ts` and the wiki; record existing failures, edit those shared files minimally, and never revert or reformat other changes.
Verified at: cc5a4cea7387d1ab1b317a64fc41a3cb494e67a4

## Tasks

### Task 1 — `inspect_video` in the sidecar

Files: `src/tts_mcp/transcribe.py::inspect_video` (new), `src/tts_mcp/desktop.py::dispatch_request`, `tests/test_desktop.py`
Interfaces: produces the `inspect_video` request and `{platform, title, uploader, duration_seconds, duration_ok, subtitle_tracks}` response for Task 3.
Change: add `inspect_video` that validates the URL, extracts metadata with the existing public-only options and `skip_download`, applies the track rules from Global Constraints, and maps metadata failures to the existing error codes. Wire it as a new operation that runs off the protocol loop without sharing the single-transcription `busy` slot.
Verify: `python -m unittest tests.test_desktop -v` with yt-dlp mocked and these new cases, each failing first: 3 manual tracks plus 150 automatic languages including `en-orig` → 3 manual and 1 auto track listed; a track lacking `json3` → omitted; duration 4000 s → `duration_ok` false with the title; duration missing → `duration_ok` false; live stream → the same error code `transcribe_video` returns; unsupported host → `invalid_url`; a running transcription does not stop `inspect_video` from answering.
Progress: done
Result: Baseline before first edit: `.venv/bin/python -m unittest discover -s tests` → 321 tests, OK; `npm --prefix apps/desktop run build` → built in 3.05s, no errors (existing chunk-size warning only). `.venv/bin/python -m unittest tests.test_desktop -v` → 115 tests, OK; the 7 new `inspect_video` cases failed first (`invalid_request`, unknown operation) and pass after adding `inspect_video` to `transcribe.py`/`desktop.py` as a long operation outside `active_transcriptions`.

### Task 2 — Subtitles source in `transcribe_video`

Files: `src/tts_mcp/transcribe.py::transcribe_video`, `src/tts_mcp/desktop.py::dispatch_request`, `tests/test_desktop.py`
Interfaces: consumes the track rules from Task 1; produces `source` and `subtitle_key` request fields, the `source` result field and the `subtitles_unavailable` code for Tasks 3 and 4.
Change: accept `source` (`whisper` default, `subtitles`) and `subtitle_key`; for `subtitles` skip the model check, audio download and ffmpeg, re-extract metadata, require the key to be a listed track, fetch its `json3`, build cues, clamp `auto` cue ends, and return the existing result shape plus `source`, emitting phases `metadata` then `subtitles`. Map fetch failures to `subtitles_unavailable`; honor cancellation before and after the fetch; keep the 60-minute rule.
Verify: `python -m unittest tests.test_desktop -v` with new cases, each failing first: a `json3` sample with 3 events → 3 cues and a matching SRT; segments joined and newlines turned into spaces; an event with no segments dropped; auto cues `0-5`, `3-8` → ends `3` and `8`; manual cues left as given; `subtitle_key` not listed → `invalid_input`; `source` `subtitles` without `subtitle_key` → `invalid_input`; `source` `other` → `invalid_input`; with OmniVoice not ready the subtitles source succeeds and neither the model nor `_fetch_audio` is called; HTTP error 429 on the fetch → `subtitles_unavailable`; cancel before the fetch → `cancelled`; the existing Whisper tests still pass unchanged.
Progress: done
Result: `.venv/bin/python -m unittest tests.test_desktop -v` → 127 tests, OK. New `TranscribeSubtitlesTests` class (12 cases) failed first (`missing_audio`/unknown source ran the Whisper path), then passed after adding `_transcribe_subtitles`, `_cue_list`, `_srt_from_cues` and the `source`/`subtitle_key` dispatch in `transcribe.py`; the cancel-before-fetch case already passed via the early `_check_cancel`. Whisper path unchanged and still passes; both results now echo `source`. Caption fetch goes through `ydl.urlopen` inside the same public-only yt-dlp context.

### Task 3 — TypeScript contract and app wiring

Files: `apps/desktop/src/lib/sidecar.ts`, `apps/desktop/src/lib/transcribe.ts`, `apps/desktop/src/App.tsx`
Interfaces: consumes Tasks 1 and 2; produces for Task 4 the preview state, an `onCheck` action, a `source` and `subtitleKey` selection, an `omniVoiceReady` flag and an OmniVoice install callback.
Change: add the response and result types and the `subtitles` phase to the transcribe phases list; add the `inspect_video` mutation and preview state to `App.tsx` (cleared when the URL changes); pass the chosen `source` and `subtitle_key` into the existing `transcribe_video` mutation; remove the app-level gate that required OmniVoice to open the Transcribe view, leaving the workspace gate as it is.
Verify: `npm --prefix apps/desktop run build` passes; behavior checked in Task 5.
Progress: done
Result: `npm --prefix apps/desktop run build` passes (tsc + vite, 3.52s). Added `TranscribeSource`/`SubtitleTrack`/`InspectVideoResult` types and `source` on `TranscribeVideoResult` in `sidecar.ts`; `subtitles` phase in `transcribe.ts`; `inspectMutation` + `transcribePreview`/`transcribeSource`/`transcribeSubtitleKey` state in `App.tsx` (preview cleared on URL change), `checkTranscribeVideo` with the default-choice rules (first manual track → Whisper if OmniVoice ready → auto track → Whisper), `transcribe_video` request now sends `source` and `subtitle_key`; removed the app-level Transcribe gate (`setupBlocked` is workspace-only; the unreachable `view === "transcribe"` props on `SetupView` became literals). `npm run format:check` clean after prettier write on touched files.

### Task 4 — Transcribe view and copy

Files: `apps/desktop/src/components/views/TranscribeView.tsx`, `apps/desktop/src/lib/i18n.ts`
Interfaces: consumes Task 3.
Change: add the Check action, the preview card, the source choice with the default rules from the design, the disabled Whisper choice with its reason and the existing OmniVoice install action, the disabled Start rules, and the over-limit message. Add the `subtitles` phase label and the `subtitles_unavailable` error text, plus all new strings, in both `en` and `vi`.
Verify: `npm --prefix apps/desktop run build` passes; a one-off Node check that the `en` and `vi` key sets are equal and `{{placeholder}}` tokens match; visual result checked in Task 5.
Progress: done
Result: `npm --prefix apps/desktop run build` passes (tsc + vite). TranscribeView gained the Check action, preview card (title/channel/duration/platform badges), radio-style source list (each subtitle track with an AUTO badge for auto tracks, Whisper row disabled with reason + `downloadProvider` install action when OmniVoice is not ready, empty-tracks message), Start disabled when the chosen source is unusable or `duration_ok` is false, and a phase list filtered per source (whisper vs subtitles). i18n: `check`, `checking`, `previewTitle`, `channelLabel`, `sourceLabel`, `sourceSubtitles`, `sourceAutoBadge`, `sourceWhisper`, `whisperUnavailable`, `durationTooLong`, `noSubtitles`, `phases.subtitles`, `errors.invalid_input`, `errors.subtitles_unavailable`, `logs.operation.inspect_video` added in both `en` and `vi` plus `createUiCopy`. One-off Node check: flattened `resources` — 510 keys each, en-only: [], vi-only: [].

### Task 5 — Real checks

Files: none in the repo; scratch scripts in the session scratchpad; browser harness technique as recorded for this project (Vite dev server, system Chrome, real sidecar, a copy of the test data directory, never the user's real one).
Interfaces: consumes Tasks 1-4.
Change: (a) run `inspect_video` and one subtitles transcription against the real sidecar on one public video that has a manual track and an `-orig` track; (b) in the UI, check the preview card, default choice rules, Whisper disabled with OmniVoice not ready, an over-limit video and an error case, in English and Vietnamese.
Verify: (a) the track list excludes machine-translated tracks and the SRT cues are non-overlapping and match the track; at most three network requests, and an HTTP 429 is recorded as "cannot verify", not retried in a loop; (b) each default and disabled state matches the design. Record findings in `Result:`.
Progress: done
Result: (a) Real sidecar (`.venv/bin/python -m tts_mcp.desktop`, `TTS_MCP_DATA_DIR=/tmp/tts-mcp-task5-data`, scratch script /tmp/task5_sidecar_check.py) on https://www.youtube.com/watch?v=iG9CE55wbtY — exactly 3 outbound video requests, no 429. `inspect_video` → 66 tracks: 65 manual + `en-orig` auto; every auto key ends `-orig`; `duration_ok` true (1203 s). `transcribe_video source=subtitles subtitle_key=af` → phases metadata→subtitles, `source:"subtitles"`, 417 SRT cues, zero overlapping cues, transcript == joined cues. (b) Browser harness (Vite dev server on a scratch dir outside the repo rendering the real `TranscribeView`/`i18n` with a mock that mirrors `checkTranscribeVideo`, driven via system Chrome; component-level like change 29 — no full-app sidecar bridge is recorded in the repo). Verified: preview card (title/channel/duration/platform); defaults — manual+auto w/o OmniVoice → first manual track selected; auto-only w/o OmniVoice → auto track; auto-only with OmniVoice → Whisper; no tracks → Whisper; Whisper disabled + reason + "Download model" action when OmniVoice not ready; over-limit video → 60-minute banner and Start disabled even with a track selected; check failure → error banner and preview cleared; subtitles run shows the 2-item metadata/subtitles phase list; result card shows the "Subtitles/Phụ đề" source badge. All states verified in both `en` and `vi` ("Kiểm tra video", "Phụ đề · …", "TỰ ĐỘNG", "Whisper (cục bộ)", "Tải model", "Lưu .srt").

### Task 6 — Documentation

Files: `docs/llm/workflows/desktop-video-transcription.md`, `docs/llm/INDEX.md`, `docs/llm/LOG.md`
Interfaces: consumes the final behavior from Tasks 1-5.
Change: through `document-wiki`'s `## Task updates`, apply `delta.md`: add `DVT-video-preview` and `DVT-subtitle-transcription`, replace `DVT-transcribe-whisper-readiness` and `DVT-local-model-reuse`; refresh the Flow text and the INDEX.md feature inventory entry for transcription; append the LOG entry.
Verify: each new ID appears exactly once; every `Evidence:` path exists; `rg -n "Transcribe is available when local OmniVoice" docs/llm` shows no remaining claim that contradicts the new behavior.
Progress: done
Result: Delta merged per `document-wiki` `## Task updates`/`## Merge a task delta`: pre-checks passed (change-29 delta already merged — its `DVT-transcribe-whisper-readiness` post-merge state equals this delta's Baseline; DVT prefix registered; all Evidence paths exist). `DVT-subtitle-transcription` and `DVT-video-preview` added in ID order; `DVT-transcribe-whisper-readiness` and `DVT-local-model-reuse` replaced with the delta text; Flow steps rewritten for the Check/preview/source flow and the subtitles path; Error paths gained `invalid_input` and `subtitles_unavailable` (`model_not_ready` scoped to the Whisper source); Sources gained `TranscribeView.tsx` and dropped `SetupView.tsx` (no remaining claim cites it); INDEX.md inventory entry refreshed; LOG.md entry appended; `Merged into docs/llm/: 2026-11-28` marker added to delta.md. `node .agents/skills/document-wiki/scripts/validate-llm-wiki.mjs` → 9 files, 44 requirements, 0 errors, 0 warnings; `git diff --check` clean; each new ID appears exactly once; the stale-claim grep is clean.

## Files inspected, no change

- `src/tts_mcp/engine.py` — `transcribe_with_timestamps` is only used by the Whisper source.
- `apps/desktop/src/lib/app-helpers.ts` — `formatDuration` is reused for the preview duration.

## Approval Gate

Status: approved

## Decision Log

- 2026-11-28 — Approval basis: the user's standing instruction "plan xong cho devin làm nha, tao đi ngủ chút tao check", given while this plan was being written and before they saw these files. Implementation is delegated to Devin `swe-2-max`; the user reviews the result afterwards and can reject or revert it. Scope limits: no commits or pushes, no edits outside this change.
