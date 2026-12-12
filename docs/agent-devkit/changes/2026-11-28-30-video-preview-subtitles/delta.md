# Delta

Issue: 30
Merged into docs/llm/: 2026-11-28

## ADDED Requirements

### DVT-video-preview

Page: `docs/llm/workflows/desktop-video-transcription.md`
Search: checked every DVT requirement in `desktop-video-transcription.md`; none returns video details before a transcription starts.

Requirement:

````md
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
````

### DVT-subtitle-transcription

Page: `docs/llm/workflows/desktop-video-transcription.md`
Search: checked every DVT requirement in `desktop-video-transcription.md`; `DVT-srt-output` covers the SRT format and none covers transcribing from existing subtitles.

Requirement:

````md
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
````

## MODIFIED Requirements

### DVT-transcribe-whisper-readiness

Previously: the Transcribe view was available only when OmniVoice was ready; otherwise the setup screen was shown.

Baseline:

````md
### DVT-transcribe-whisper-readiness

The desktop SHALL make the Transcribe view available when the local
OmniVoice Whisper ASR provider is ready, regardless of VieNeu readiness,
and otherwise show the setup screen with a sized OmniVoice download action.

#### Scenario: open transcription with VieNeu unavailable

- GIVEN OmniVoice/Whisper is ready and VieNeu is unavailable or not ready
- WHEN the user opens Transcribe from first-run setup or app navigation
- THEN the transcription workflow is available without preparing VieNeu
  assets

#### Scenario: OmniVoice not ready

- GIVEN OmniVoice is not ready
- WHEN the user opens Transcribe
- THEN the setup screen marks OmniVoice as needed to continue, shows its download size, and offers its download action

Evidence: `apps/desktop/src/App.tsx`, `apps/desktop/src/components/views/SetupView.tsx`
````

Replacement:

````md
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
````

### DVT-local-model-reuse

Previously: every `transcribe_video` request verified the model first.

Baseline:

````md
### DVT-local-model-reuse

The sidecar SHALL verify `engine.model_status()` before any lazy model
access and reuse the already-loaded OmniVoice Whisper ASR pipeline for
timestamped chunks without loading a second ASR model or triggering model
downloads.

#### Scenario: model not ready

- GIVEN OmniVoice/Whisper assets are incomplete
- WHEN a `transcribe_video` request is validated
- THEN the sidecar returns `model_not_ready` without calling the downloader
  or loading the model

Evidence: `src/tts_mcp/transcribe.py`, `src/tts_mcp/engine.py`, `tests/test_desktop.py`, `tests/test_engine.py`
````

Replacement:

````md
### DVT-local-model-reuse

The sidecar SHALL verify `engine.model_status()` before any lazy model access for the Whisper source and reuse the already-loaded OmniVoice Whisper ASR pipeline for timestamped chunks without loading a second ASR model or triggering model downloads.

#### Scenario: model not ready

- GIVEN OmniVoice/Whisper assets are incomplete
- WHEN a `transcribe_video` request with the Whisper source is validated
- THEN the sidecar returns `model_not_ready` without calling the downloader
  or loading the model

Evidence: `src/tts_mcp/transcribe.py`, `src/tts_mcp/engine.py`, `tests/test_desktop.py`, `tests/test_engine.py`
````
