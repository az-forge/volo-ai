# Video preview and subtitle-first transcription

Issue: 30

## Goal

Let a user see what a video link is before transcribing, and transcribe from the
video's existing subtitles when it has them. Today Transcribe always downloads
audio and runs Whisper, which needs the OmniVoice package (about 4.5 GB), and
the user learns nothing about the link until the job is running.

## Scope

In scope:

- A sidecar operation `inspect_video` returning title, channel, duration,
  platform and the usable subtitle tracks, with no download.
- `transcribe_video` gains a `source` of `whisper` (today's behavior, still the
  default) or `subtitles`. The subtitles source needs no OmniVoice, no audio
  download and no ffmpeg.
- The Transcribe view checks the link, shows a preview card, and lets the user
  choose subtitles or Whisper.
- The Transcribe view opens without OmniVoice; only the Whisper choice needs it.

Out of scope (separate changes): batch and playlist transcription, saving video
or MP3, voice separation, cloning a voice from a clip, thumbnails (they would add
a remote image load), and any cookie, login or PO-token use (the existing
`DVT-public-access-only` requirement stays).

Measured on public YouTube videos with the installed yt-dlp 2026.08.19, and
shaping this design:

- One video listed 159 automatic caption languages; only the `<lang>-orig` track
  is real speech recognition, the others are machine translations.
- Manual subtitle track keys can carry suffixes (`en-eEY6OEpapPo`, `es-ES`).
- Automatic caption cues overlap the next cue (331 of 340); manual cues did not
  (0 of 243). Both formats were fetched in `json3` without a PO token.
- YouTube answered HTTP 429 on the third caption request in quick succession.

## Behavior

`inspect_video`:

- Request `{"type": "inspect_video", "url": string}`. The URL is validated with
  the same rules and host allowlist as `transcribe_video`.
- It extracts metadata with the same public-only yt-dlp options as the audio
  fetch, with no download. It needs no model and no ffmpeg.
- Response: `platform`, `title`, `uploader` (string or null),
  `duration_seconds`, `duration_ok` (true only when the duration is positive and
  at most 60 minutes) and `subtitle_tracks`, a list of `{key, label, kind}`.
- `subtitle_tracks` contains every manual track (`kind` `manual`) and, from the
  automatic captions, only the original-language track whose key ends in `-orig`
  (`kind` `auto`). Machine-translated automatic tracks are never listed. A track
  without a `json3` format is omitted. `label` is yt-dlp's per-track name when
  present, otherwise the key. `key` is the exact yt-dlp key.
- A video over the limit or with an unknown duration still returns its title with
  `duration_ok` false; other metadata failures (private, age-restricted, live,
  unavailable, unsupported host) return the same error codes as today.
- It must not block the protocol loop and must not make a concurrent
  transcription answer `busy`.

`transcribe_video` with `source`:

- `source` defaults to `whisper`, which behaves exactly as today.
- `source` `subtitles` requires `subtitle_key`. The sidecar re-extracts the
  metadata, accepts only a key that `inspect_video` would list, and otherwise
  returns `invalid_input`.
- The subtitles source emits progress phases `metadata` then `subtitles`, fetches
  the track's `json3` file, and builds cues from each event by joining its
  segments, turning newlines into spaces and trimming; empty cues are dropped.
- For an `auto` track, each cue's end time is clamped to the next cue's start so
  cues do not overlap. Manual cues are used as they are.
- The result has the same shape as today (`platform`, `title`,
  `duration_seconds`, `transcript`, `srt`) plus `source`, and the SRT uses the
  existing timestamp formatting.
- The 60-minute rule applies to both sources.
- A failure to fetch the track (including HTTP 429) returns the new error code
  `subtitles_unavailable`. There is no silent fallback to Whisper.
- Cancellation is honored before and after the fetch.

Transcribe view:

- A "Check" action (also Enter in the URL field) calls `inspect_video` and shows
  a preview card: title, channel, formatted duration, platform. Editing the URL
  clears the card.
- The card offers two sources: existing subtitles (a track list when there is
  more than one, auto tracks marked) and Whisper.
- Default choice: the first manual track when one exists; otherwise Whisper when
  OmniVoice is ready; otherwise the auto track if there is one. With no tracks the
  default is Whisper.
- Whisper is disabled with a reason and the existing OmniVoice install action
  when OmniVoice is not ready. Start is disabled while the chosen source is not
  usable, and when `duration_ok` is false (the existing duration-limit message is
  shown).
- Start calls `transcribe_video` with the chosen source and track.
- The Transcribe view is reachable without OmniVoice; the app-level gate that
  required OmniVoice to open it is removed.

## Edge cases

- No subtitle tracks: the card says so; Whisper is the only choice.
- OmniVoice not ready and no tracks: Start is disabled with the install action.
- Caption fetch fails or is rate limited: the error names the cause and suggests
  trying again later or choosing Whisper; the user decides.
- Facebook links normally have no tracks: the preview still works.
- A key not in the video's current track list (stale preview): `invalid_input`.
- Two metadata requests happen for one subtitle transcription (preview and
  transcribe); no cache is kept. Ceiling: more requests per video raise the chance
  of YouTube rate limiting; add a short-lived cache only if that is observed.
- A transcription already running: `inspect_video` still works; a second
  `transcribe_video` still returns `busy`.
- Cue text that is only a sound marker such as `[Music]` is kept as is.

## Interfaces

- New sidecar request `inspect_video` and response above.
- New optional request fields `source` and `subtitle_key` on `transcribe_video`,
  a new `source` field in its result, and a new error code `subtitles_unavailable`.
- New progress phase label `subtitles`.
- TypeScript types in `apps/desktop/src/lib/sidecar.ts` and new copy in
  `apps/desktop/src/lib/i18n.ts` in both `en` and `vi`.
- Wiki: see `delta.md`.

## Verification

- Python tests with yt-dlp mocked: track filtering (all manual, only `-orig`
  auto, no `json3` omitted), `duration_ok` false for over-limit and unknown
  duration, error codes for live and private videos, `json3` to cues to SRT, the
  auto-caption overlap clamp, unknown `subtitle_key` rejected, the subtitles
  source never touches the model, the downloader or ffmpeg, a fetch error maps to
  `subtitles_unavailable`, cancellation, and the Whisper source unchanged.
- `python -m unittest discover -s tests -v`, `python -m compileall -q src tests`,
  `npm --prefix apps/desktop run build`.
- Real sidecar check on one public video that has manual and `-orig` tracks. At
  most two or three network requests; an HTTP 429 is recorded as "cannot verify",
  not retried in a loop.
- UI check through the browser harness: preview card, default choice rules,
  Whisper disabled with OmniVoice not ready, over-limit video, in English and
  Vietnamese.

## Related context

- [Desktop video transcription](../../../llm/workflows/desktop-video-transcription.md)
- [Desktop speech providers](../../../llm/workflows/desktop-vieneu.md)

## Previous work

- [Default to VieNeu and offer OmniVoice by hardware fit](../2026-11-28-29-vieneu-default-provider/design.md) —
  made OmniVoice optional and gated Transcribe on it; this change relaxes that
  gate for the subtitles source. Its code and wiki edits are in the working tree
  but not yet reviewed or committed, so this change builds on that state.
