# Desktop video transcription

## Requirements

### DVT-concurrency-cancellation

The sidecar SHALL run one active transcription at a time, reject a second
request with `busy`, emit request-correlated progress for the metadata,
fetch, audio, and transcribe phases, and honor `cancel` cooperatively during
download and around the ASR call.

#### Scenario: reject a second transcription

- GIVEN a `transcribe_video` request is already running
- WHEN another `transcribe_video` request arrives
- THEN the sidecar answers `busy` immediately while the active job continues

#### Scenario: cancel an active transcription

- GIVEN a `transcribe_video` request is running
- WHEN a `cancel` request names its id
- THEN the worker raises cancellation — promptly during download and
  cooperatively around ASR — and the request answers `cancelled`

Evidence: `src/tts_mcp/transcribe.py`, `src/tts_mcp/desktop.py`, `tests/test_desktop.py`

### DVT-duration-limit

The sidecar SHALL reject videos with unknown, non-positive, or
over-60-minute durations with `duration_limit` before downloading.

#### Scenario: reject an over-length or unknown duration

- GIVEN metadata reports no duration, a non-positive duration, or a duration
  over 60 minutes
- WHEN the sidecar inspects the metadata
- THEN it returns `duration_limit` without downloading

Evidence: `src/tts_mcp/transcribe.py`, `tests/test_desktop.py`

### DVT-local-model-reuse

The sidecar SHALL verify `engine.model_status()` before any lazy model access for the Whisper source and transcribe through the bundled audio.cpp CLI's Whisper when it is available, else through the engine's single shared Whisper ASR pipeline, loading Whisper without OmniVoice when it is not resident and without loading a second ASR model. The only download it may start is the one-time audio.cpp Whisper GGUF, reported as the `asr_model` phase.

#### Scenario: model not ready

- GIVEN OmniVoice/Whisper assets are incomplete
- WHEN a `transcribe_video` request with the Whisper source is validated
- THEN the sidecar returns `model_not_ready` without calling the downloader
  or loading the model

Evidence: `src/tts_mcp/transcribe.py`, `src/tts_mcp/engine.py`, `tests/test_desktop.py`, `tests/test_engine.py`

### DVT-public-access-only

The sidecar SHALL fetch only publicly available single videos without
browser cookies, login, PO-token providers, or access-control bypasses and
reject private, age-restricted, members-only, live, upcoming, or multi-entry
sources before downloading.

#### Scenario: reject a restricted video

- GIVEN metadata marks the video private, subscriber/premium only,
  needs-auth, age-restricted, live, or upcoming
- WHEN the sidecar inspects the metadata
- THEN it returns `video_unavailable` before downloading

#### Scenario: reject a playlist result

- GIVEN yt-dlp resolves the link to a playlist or multi-entry result
- WHEN the sidecar inspects the metadata
- THEN it returns `invalid_url` without downloading

Evidence: `src/tts_mcp/transcribe.py`, `tests/test_desktop.py`

### DVT-save-flow

The Transcribe view SHALL preview the title, duration, transcript, and
timestamped SRT and write the SRT as UTF-8 only after the user chooses a
destination in the native save dialog with a forced `.srt` extension.

#### Scenario: dismiss the save dialog

- GIVEN a completed transcription
- WHEN the user closes the save dialog without a path
- THEN no file is written and the preview remains

Evidence: `apps/desktop/src/App.tsx`, `apps/desktop/src/lib/sidecar.ts`, `apps/desktop/src/lib/i18n.ts`

### DVT-source-scope

The desktop SHALL accept one HTTPS video URL per `transcribe_video` request
on the approved YouTube and Facebook host allowlists, presenting YouTube as
the primary source and Facebook as a secondary source.

#### Scenario: accept a public YouTube link

- GIVEN the user pastes an HTTPS link on `youtube.com`, `www.youtube.com`,
  `m.youtube.com`, or `youtu.be`
- WHEN the sidecar validates the request
- THEN it accepts the URL and reports the platform as `youtube`

#### Scenario: accept a public Facebook link

- GIVEN the user pastes an HTTPS link on `facebook.com`, `www.facebook.com`,
  `m.facebook.com`, `web.facebook.com`, or `fb.watch`
- WHEN the sidecar validates the request
- THEN it accepts the URL and reports the platform as `facebook`

#### Scenario: reject other links

- GIVEN the URL is empty, malformed, non-HTTPS, on another host, carries
  embedded credentials, or references a playlist
- WHEN the sidecar validates the request
- THEN it returns `invalid_url` before any download

Evidence: `src/tts_mcp/transcribe.py`, `src/tts_mcp/desktop.py`, `tests/test_desktop.py`

### DVT-srt-output

A successful request SHALL return the source platform, title, duration, a
plain transcript, and sequentially numbered SRT entries with
`HH:MM:SS,mmm` timestamps that preserve Unicode text.

#### Scenario: invalid or empty ASR output

- GIVEN the ASR result contains malformed chunks or timestamps
- WHEN the sidecar formats the output
- THEN it returns `transcription_failed`; output without usable speech
  returns `no_speech`

Evidence: `src/tts_mcp/transcribe.py`, `tests/test_desktop.py`

### DVT-subtitle-transcription

The sidecar SHALL transcribe a video from a chosen subtitle track when `transcribe_video` is requested with `source` `subtitles` and a `subtitle_key` the video lists, without a model, audio download, or ffmpeg, and fail with `subtitles_unavailable` rather than fall back to Whisper.

#### Scenario: transcribe from manual subtitles

- GIVEN a public video lists a manual subtitle track and OmniVoice is not installed
- WHEN `transcribe_video` is requested with that track
- THEN the result contains the transcript and an SRT built from the track's cues, and no model or audio download is used

#### Scenario: automatic captions overlap

- GIVEN the chosen track is an automatic caption whose cues overlap the next cue
- WHEN the SRT is built
- THEN each cue ends no later than the next cue starts

#### Scenario: unknown track

- GIVEN `subtitle_key` is not a track the video lists
- WHEN `transcribe_video` is requested
- THEN the sidecar returns `invalid_input`

#### Scenario: captions cannot be fetched

- GIVEN the site refuses or rate limits the caption request
- WHEN `transcribe_video` runs with `source` `subtitles`
- THEN the sidecar returns `subtitles_unavailable` and does not start Whisper

Evidence: `src/tts_mcp/transcribe.py`, `src/tts_mcp/desktop.py`, `tests/test_desktop.py`

### DVT-temporary-media

Downloaded source media SHALL stay in a temporary directory outside app
data, be normalized to mono 16 kHz WAV through the bundled FFmpeg resolver,
and be removed on handled success, error, and cancellation paths.

#### Scenario: clean temporary media after a request

- GIVEN a `transcribe_video` request succeeds, fails, or is cancelled
- WHEN the request ends
- THEN the `tts-transcribe-*` temporary directory and its contents are
  removed

Evidence: `src/tts_mcp/transcribe.py`, `src/tts_mcp/desktop.py`, `tests/test_desktop.py`

### DVT-transcribe-whisper-readiness

The desktop SHALL make the Transcribe view available regardless of provider readiness and require the local OmniVoice Whisper ASR provider only for the Whisper source, offering its sized download action when it is not ready.

#### Scenario: open transcription with VieNeu unavailable

- GIVEN OmniVoice/Whisper is ready and VieNeu is unavailable or not ready
- WHEN the user opens Transcribe from first-run setup or app navigation
- THEN the transcription workflow is available without preparing VieNeu
  assets

#### Scenario: OmniVoice not ready

- GIVEN OmniVoice is not ready
- WHEN the user opens Transcribe and checks a link
- THEN the Transcribe view is available, the subtitles source works when the video has tracks, and the Whisper source is disabled with a reason and OmniVoice's download action

Evidence: `apps/desktop/src/App.tsx`, `apps/desktop/src/components/views/TranscribeView.tsx`

### DVT-video-preview

The sidecar SHALL answer `inspect_video` for one allowlisted public video URL with its title, channel, duration, platform, whether the duration is within the limit, and the usable subtitle tracks, without downloading media or loading a model.

#### Scenario: list usable subtitle tracks

- GIVEN a public video has manual subtitle tracks and many automatic caption languages
- WHEN `inspect_video` is requested
- THEN the tracks list every manual track and only the original-language automatic track, never machine-translated automatic tracks

#### Scenario: over-limit video

- GIVEN a public video is longer than 60 minutes or has no usable duration
- WHEN `inspect_video` is requested
- THEN the response includes the title with `duration_ok` false instead of an error

#### Scenario: unavailable video

- GIVEN a link is private, age-restricted, live, unavailable, or on an unsupported host
- WHEN `inspect_video` is requested
- THEN the sidecar returns the same error code `transcribe_video` would

Evidence: `src/tts_mcp/transcribe.py`, `src/tts_mcp/desktop.py`, `tests/test_desktop.py`

## Flow

1. Transcribe is available regardless of provider readiness; synthesis is
   still gated on the selected provider. The user pastes a link and runs
   Check: `inspect_video` (a JSONL long operation that does not take the
   transcription slot) validates the same URL rules and returns the title,
   channel, duration, `duration_ok`, and the usable subtitle tracks — every
   manual track plus only the original-language (`-orig`) automatic track,
   never machine-translated automatic tracks. The preview card shows the
   video with a source choice of each listed track plus Whisper. The default
   choice is the first manual track, else Whisper when OmniVoice is ready,
   else the automatic track, else Whisper. Whisper is disabled with a reason
   and the OmniVoice download action when OmniVoice is not ready, and Start
   is disabled when the chosen source is unusable or `duration_ok` is false.
   The Transcribe view badges YouTube as the primary source and Facebook as a
   supported secondary source, and shows an authorization notice telling
   users to process only media they are allowed to use. The UI checks that
   the input is an HTTPS URL on an allowlisted host without credentials for
   immediate feedback; the sidecar validates it again.
2. `transcribe_video` runs as a JSONL long operation. With `source`
   `subtitles` the request must carry a `subtitle_key`; the sidecar re-reads
   the metadata, resolves the key against the listed tracks (`invalid_input`
   when absent), fetches the track's `json3` form through yt-dlp
   (`subtitles_unavailable` on fetch failure or empty cues), and builds the
   transcript and SRT from the cues — automatic captions are clamped so each
   cue ends no later than the next one starts. This path uses no model check,
   media download, or FFmpeg and never falls back to Whisper.
3. The Whisper source validates the URL (exact host allowlist, no
   credentials, no playlist forms), checks `engine.model_status().ready` and
   returns `model_not_ready` otherwise, then yt-dlp fetches metadata with
   `download=False`.
4. Metadata validation rejects playlist or multi-entry results, restricted
   availability, age limits, live or upcoming streams, and unknown or
   over-60-minute durations. `process_ie_result` then downloads the strict
   `bestaudio` audio-only stream — no audiovisual fallback — into a
   `tts-transcribe-*` `TemporaryDirectory` with `noplaylist` and no cookie or
   token-provider configuration.
5. The `_resolve_ffmpeg()` binary — bundled, then `TTS_MCP_FFMPEG_PATH`, then
   a PATH `ffmpeg` — normalizes the downloaded file to mono 16 kHz WAV
   (`-vn -ac 1 -ar 16000`). At startup the frozen sidecar restores the
   pre-launch values of the library-path variables its bootloader injects
   (`*_ORIG`), so spawned helpers resolve their own libraries instead of the
   bundled ones.
6. Before the `transcribe` phase, `Engine.prepare_transcription` fetches the
   pinned Whisper large-v3-turbo Q8_0 GGUF
   (`amx-community/whisper-large-v3-turbo-GGUF`, about 934 MB, under
   `models/whisper-large-v3-turbo-GGUF/`) once, as `asr_model` progress
   events that the view shows under the transcribe step. It does this only
   when the audio.cpp CLI lists the `crisperwhisper` loader and the device is
   not CUDA (`TTS_MCP_AUDIOCPP_WHISPER=1` forces it, `0` turns it off). A
   failed download is logged and transcription falls back; a cancel stops it.
   `Engine.transcribe_with_timestamps` then runs `audiocpp_cli --task asr
   --family crisperwhisper --request-option language=auto --words-out` on a
   16-bit WAV (Metal on macOS with a CPU retry, CPU elsewhere). The app's
   audio.cpp build carries `patches/audiocpp/0001-crisperwhisper-detect-language.patch`,
   which adds `language=auto`: one decoder step after `<|startoftranscript|>`
   picks the highest-scoring language token, as openai/whisper does, and the
   first window reuses that encoder pass. Word timestamps take the
   transcript's punctuation (audio.cpp drops it from words) and become chunks that
   end at sentence punctuation, a pause over 1 s, or 7 s. The run is a
   separate process, so renders do not wait on it. When the GGUF or CLI is
   missing or a run fails (the CLI is then not retried until it changes),
   the sidecar reads the WAV through soundfile and
   runs the engine's own Whisper pipeline (`Engine._asr`, loaded alone on
   first use without OmniVoice; fp16 on CUDA and MPS, fp32 on CPU) with
   `return_timestamps=True` and no `chunk_length_s`, so audio longer than 30 seconds uses Whisper's sequential
   long-form decoding; the model detects the spoken language and no
   translation is applied. Chunked decoding was dropped because it merged
   minutes of speech into single segments and lost words on long videos.
7. Valid `(start, end)` chunks become sequentially numbered
   `HH:MM:SS,mmm` SRT blocks; a missing chunk end falls back to the video
   duration. A chunk longer than `MAX_CUE_SECONDS` (7 s) is split into
   word groups of at most that length, timed in proportion to their word
   count; text without spaces stays one cue. The response returns `platform`, `title`, `duration_seconds`,
   `transcript`, `srt`, and `source` (`whisper` or `subtitles`). The view
   previews all of them and saves the SRT through the native dialog with a
   sanitized title as the default filename.
8. The Whisper source emits `metadata`, `fetch` (with a progress fraction),
   `audio`, `asr_model` (only while the GGUF downloads), and `transcribe`
   progress events; the subtitles source emits
   `metadata` and `subtitles`. All are correlated by request id. A second
   concurrent request returns `busy`. `cancel` raises `DownloadCancelled` in
   the worker — promptly during download, cooperatively around the ASR call —
   and answers `cancelled` without a save offer.

## State changes

- URL, progress, result, error, and saved state are in-memory only. Source
  URLs and transcripts are never written to audio history, the voice
  library, or diagnostics; diagnostics record only the operation name, error
  code, and exception type.
- The only durable write is the user-selected `.srt` file via
  `writeTextFile`.
- Downloaded media lives only inside a `tts-transcribe-*` temporary
  directory and is removed on every handled path; abrupt process
  termination may leave OS temporary files behind.

## Side effects

- HTTPS requests to YouTube/Facebook and their media hosts through yt-dlp;
  no cookies, login, or PO-token providers are configured.
- Local Whisper inference on the shared OmniVoice pipeline for the Whisper
  source; the ASR model is loaded once by the engine and reused.
- The `transcribe_video` request uses a three-hour sidecar timeout.

## Authorization & constraints

- The sidecar is a local JSONL process with no account or remote
  authorization layer; extraction never attempts cookies, sign-in,
  CAPTCHA handling, or rate-limit bypass, and restricted sources fail with
  `video_unavailable`.
- One video per job, up to 60 minutes. The feature does not translate,
  summarize, diarize speakers, batch playlists, or export the extracted
  audio.
- The view and its errors are localized in English and Vietnamese.
- yt-dlp extractor behavior and YouTube/Facebook availability can change
  upstream; public extraction that starts requiring authentication fails
  with an actionable error rather than a workaround.
- The shipped dependency is base `yt-dlp` only (`pyproject.toml`), and the
  packaged sidecar collects `yt_dlp` with no `yt-dlp-ejs` scripts or
  external JavaScript runtime (`scripts/build_sidecar.py`). Per yt-dlp's
  EJS guidance, full YouTube support needs those components, so videos
  requiring EJS may fail with `video_unavailable`; extraction of other
  public videos remains best-effort and was not live-tested. See the
  [yt-dlp EJS wiki](https://github.com/yt-dlp/yt-dlp/wiki/EJS).

## Error paths

- `invalid_url` — malformed or empty URL, non-HTTPS scheme, unapproved host,
  embedded credentials, playlist URL, or playlist-shaped result.
- `video_unavailable` — private, needs-auth, premium, or subscriber
  availability; age restriction; live or upcoming stream; extractor or
  download failure.
- `source_blocked` — the site rate-limits or bot-checks this network
  ("not a bot", HTTP 429, "too many requests"); checked before the sign-in
  wording so a bot check is not reported as a private video.
- `duration_limit` — missing, non-positive, or over-60-minute duration.
- `missing_audio` — the video offers no audio-only stream, or the download
  produced no usable audio track.
- `model_not_ready` — OmniVoice/Whisper assets incomplete; checked before
  any lazy model access on the Whisper source so no model download starts.
- `audio_prepare_failed` — bundled FFmpeg missing or normalization failed.
- `transcription_failed` — the ASR call raised or returned malformed timed
  output.
- `no_speech` — the result contained no usable speech chunks.
- `invalid_input` — the subtitles source ran without a `subtitle_key`, or
  the key is not a track the video lists.
- `subtitles_unavailable` — the chosen subtitle track has no fetchable
  `json3` form, the caption request failed, or the track produced no cues;
  the request fails rather than falling back to Whisper.
- `busy` — a second transcription request while one is running.
- `cancelled` — cooperative cancellation during download or around ASR.

## Tests

- `tests/test_desktop.py::TranscribeVideoTests` covers URL
  acceptance/rejection, playlist and restricted-metadata rejection, duration
  limits, download-error mapping, missing audio, FFmpeg failures,
  cancellation before and during download, ASR failure and empty-output
  handling, SRT formatting with Unicode and duration fallback, progress
  phases, model-not-ready, and temporary-directory cleanup.
- `tests/test_desktop.py::DesktopWorkerTests` covers `busy` rejection of a
  second concurrent `transcribe_video` request through `run_protocol`.
- `tests/test_desktop.py::InspectVideoTests` covers `inspect_video` metadata,
  the manual/`-orig`-only track rules, `duration_ok`, and shared error codes.
- `tests/test_desktop.py::TranscribeSubtitlesTests` covers the subtitles
  source: track-key validation, json3 fetch via `urlopen`, cue clamping for
  automatic captions, SRT output, `subtitles_unavailable`, and that no model
  or media path runs.
- `tests/test_engine.py` covers the timestamped ASR adapter's reuse of the
  engine's `_asr_pipe` without loading OmniVoice, its call arguments, the
  Whisper loader's device and dtype, and the missing-pipeline error.
- `tests/test_build_sidecar.py` covers `yt_dlp` collection in the packaged
  sidecar.
- All tests mock yt-dlp, FFmpeg, and the ASR pipeline; none performs a
  platform network request. Live YouTube/Facebook fetching remains
  unverified.

## Related

- [Architecture overview](../architecture/overview.md)
- [Desktop speech providers](desktop-vieneu.md)

## Sources

- `src/tts_mcp/transcribe.py`
- `src/tts_mcp/desktop.py`
- `src/tts_mcp/engine.py`
- `tests/test_desktop.py`
- `tests/test_engine.py`
- `tests/test_build_sidecar.py`
- `apps/desktop/src/App.tsx`
- `apps/desktop/src/lib/sidecar.ts`
- `apps/desktop/src/lib/i18n.ts`
- `pyproject.toml`
- `scripts/build_sidecar.py`
- `apps/desktop/src/components/views/TranscribeView.tsx`
