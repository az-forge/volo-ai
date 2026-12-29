# Desktop runtime and diagnostics

## Requirements

### DSET-hardware-snapshot

The desktop sidecar `status` response SHALL include a `hardware` object that probes OS, architecture, total RAM, CPU thread count, GPU, and free disk space on the data directory, degrading each failed field independently to null and setting `probe_ok` to false exactly when `ram_gb` is null.

#### Scenario: Apple Silicon

- GIVEN the sidecar runs on macOS arm64
- WHEN `status` is requested
- THEN `hardware.gpu` reports `{"vendor": "apple", "name": null, "vram_gb": null}` and `ram_gb` reports total unified memory in GiB

#### Scenario: NVIDIA GPU present

- GIVEN the sidecar runs on Windows or Linux and `nvidia-smi` is available
- WHEN `status` is requested
- THEN `hardware.gpu` reports the first listed GPU's name and total memory converted from MiB to GiB

#### Scenario: no GPU detected

- GIVEN `nvidia-smi` is missing, times out, exits non-zero, or returns garbled output, or the platform has no GPU rule
- WHEN `status` is requested
- THEN `hardware.gpu` is null and the remaining fields are still populated

#### Scenario: probe failure degrades to nulls

- GIVEN one or more hardware probes fail
- WHEN `status` is requested
- THEN the failed fields are null, `probe_ok` is false only when `ram_gb` is null, and the response still succeeds

Evidence: `src/tts_mcp/hardware.py`, `src/tts_mcp/desktop.py`, `tests/test_hardware.py`, `tests/test_desktop.py`

### DSET-linux-nvidia-runtime

The desktop app SHALL keep Linux x64 on its bundled CPU runtime by default and
offer a version-matched optional NVIDIA CUDA sidecar that falls back to CPU
when the installed sidecar cannot pass its CUDA health check. The Settings
NVIDIA section — its status badge and install, update, cancel, and remove
controls — is shown only while the sidecar reports `nvidia_runtime.supported`
(Linux x64); nothing installs, updates, or removes the runtime without an
explicit user action, and only the section's advisory copy is hidden while
the OmniVoice backend already reports working CUDA (`cuda` or `cuda:N`).

#### Scenario: CUDA runtime is unavailable

- GIVEN an installed optional runtime is stale, damaged, or cannot initialize CUDA
- WHEN the bundled Linux sidecar starts
- THEN the app remains available on CPU and records the fallback reason locally

#### Scenario: Settings section on a supported platform

- GIVEN the sidecar reports `nvidia_runtime.supported` true
- WHEN the user opens Settings
- THEN the NVIDIA section shows its status badge and the install, update, cancel, or remove controls appropriate to the current state, and only the advisory copy is hidden while the OmniVoice backend reports `cuda` or `cuda:N`

#### Scenario: unsupported platform

- GIVEN the sidecar does not report `nvidia_runtime.supported`
- WHEN the user opens Settings
- THEN no NVIDIA section or controls are shown

Evidence: `apps/desktop/src/App.tsx`, `apps/desktop/src/lib/sidecar.ts`, `apps/desktop/src/components/views/SettingsView.tsx`, `src/tts_mcp/desktop.py`, `src/tts_mcp/desktop_runtime.py`, `tests/test_desktop.py`, `tests/test_desktop_runtime.py`

### DSET-local-diagnostics

The desktop app SHALL retain bounded local diagnostic events, make Logs and user-triggered export available from first-run setup before providers are ready, include sanitized failed-request context in home-path-redacted reports without request payloads or generated content, and keep nonessential model-load stderr logging from aborting synthesis.

#### Scenario: Open Logs during setup

- GIVEN one or more providers are not ready or the sidecar is unavailable
- WHEN the user opens Logs from first-run setup
- THEN the app opens Logs and allows an explicit export, using a frontend-only report marked incomplete when the sidecar cannot respond

#### Scenario: Export a failed request

- GIVEN a failed request has diagnostic details
- WHEN the user chooses Export
- THEN the report includes its timestamp, operation, request ID, provider and last-known setup stage or asset when available, error code, sanitized error message, elapsed time, and sanitized stack details, while excluding request payloads, synthesized text, audio, and voice content

#### Scenario: Failed request raises an OS error

- GIVEN a failed request whose exception is an OSError, or whose exception was raised from an OSError
- WHEN the user exports diagnostics
- THEN the event's error message retains only safe OS details — errno, the Windows winerror code when present, and the OS strerror text — and never the exception's filename, request content, or full exception formatting

#### Scenario: stderr is unavailable during model load

- GIVEN the sidecar's stderr stream raises OSError when written
- WHEN the OmniVoice engine logs its nonessential model-load lines
- THEN loading continues, and each failed stderr write is itself recorded as a bounded local diagnostic event

Evidence: `apps/desktop/src/App.tsx`, `apps/desktop/src/lib/diagnostics.ts`, `apps/desktop/src/lib/sidecar.ts`, `src/tts_mcp/desktop.py`, `src/tts_mcp/desktop_diagnostics.py`, `src/tts_mcp/engine.py`, `tests/test_desktop_diagnostics.py`, `tests/test_desktop.py`, `tests/test_engine.py`

## Flow

The normal Linux x64 desktop sidecar runs audio.cpp on the CPU and has no
PyTorch. A separate job installs the CUDA toolkit, builds audio.cpp with CUDA,
copies the CUDA runtime and cuBLAS libraries beside it
(`scripts/bundle_cuda_libraries.py`, RUNPATH `$ORIGIN`; `libcuda.so.1` comes
from the user's driver), and builds the CUDA sidecar without the Tauri
bundle. The CUDA sidecar uses PyInstaller onedir mode;
the job streams its files into a gzip-compressed POSIX PAX tar archive and
splits that archive into numbered release parts under the same app-version tag.
The format-2 manifest records the archive size and SHA-256, expanded file size,
fixed entrypoint, and each part's size and SHA-256. The publisher verifies all
installer targets, required Linux installer formats, archive contents, part
sizes, and manifest hashes.

The UI passes Tauri's app version and app-data directory when it starts the
sidecar. Linux x64 Settings can request an install, cancel it, or remove the
installed runtime. The Python worker fetches only manifest and part names
constructed for that exact version from the fixed GitHub repository. It checks
the target, version, fixed part names, archive and expanded-size limits,
available disk space, and SHA-256 values while streaming the archive into a
temporary app-data directory. It rejects unsafe paths, duplicate members,
unsupported tar types, unsafe symlinks, members nested under symlinks, and a
missing or non-executable entrypoint. It allows only regular files,
directories, and safe relative symlinks. The archive is not saved as a second
full-size file. After extraction, the worker hashes the tree and moves it to a
directory named by that digest; `current.json` is atomically replaced only
after the runtime is complete and verified. Progress events use the existing
JSONL channel during download and extraction.

On the next app start, the bundled CPU sidecar checks the app version, extracted
tree hash, and CUDA health check before replacing itself with the fixed worker
entrypoint. Before handoff it passes the bundled audio.cpp path in
`TTS_MCP_AUDIOCPP_PATH`. A missing optional runtime leaves the bundled CPU
worker as the normal default. A stale, damaged, or unusable installed runtime
keeps that worker active and records the fallback reason. A legacy format-1
single-file runtime is not selected; users can install the current archive.
Install, update, and remove actions take effect after the app restarts.

The first-run setup screen can open Logs even while a provider is not ready or
the sidecar failed to start. Logs combines the sidecar request history with
frontend events from browser local storage when status data is available. When
the user chooses Export, the app sends path-redacted frontend events to the
sidecar for a combined report, then writes the JSON only to the destination
chosen in the save dialog. If the sidecar request fails, it saves only the
frontend events in an explicitly incomplete report.

The `status` response also carries a `hardware` object. Its static fields —
OS, architecture, total RAM, CPU thread count, and GPU — are probed once per
sidecar process and cached, while free disk space on the data directory (or
its nearest existing parent) is measured on every request. On Apple Silicon
the GPU block reports a null name and VRAM because memory is unified with RAM;
on Windows and Linux the sidecar runs `nvidia-smi` with a three-second
timeout — without opening a console window on Windows — and keeps the first
listed GPU, converting MiB to GiB. Missing, timed-out, failing, or garbled
`nvidia-smi` output, and platforms without a GPU rule, report a null GPU.
Each field degrades to null independently and `probe_ok` is false only when
RAM could not be probed; the probe never imports Torch, performs no network
or disk writes, and does not log GPU details.

## State changes

- The extracted runtime directory and `current.json` live below the Tauri
  app-data directory in `nvidia-runtime/`. The state file records the app
  version, total regular-file size, and deterministic tree SHA-256. A failed or
  cancelled download or extraction removes its staging directory and leaves the
  previously selected runtime intact.
- Python diagnostics are stored in `diagnostics.jsonl`, bounded to 500 events
  and 1 MB. Frontend diagnostics are stored separately in browser local storage,
  bounded to 500 events and 1 MB. Sidecar stderr bursts are deduplicated to one
  recorded event per five-second window, and the next recorded message notes
  how many similar messages were suppressed. The Logs list marks a failed
  stderr write as an error.
- Export creates a JSON file only at the path selected by the user. Clearing
  Logs clears both local histories.
- Failed request events retain the operation, request ID, error code and type,
  elapsed time, and, for model preparation, the provider and latest preparation
  phase and asset when available. Detailed error messages are retained for
  `status` and `prepare_model`; other request failures retain the exception type
  to limit collection of operation input. For `OSError` failures the message
  retains only safe OS details — `errno`, the Windows `winerror` code when
  present, and the OS `strerror` text — never the exception's filename, and a
  non-OS exception raised from an `OSError` records the same safe details for
  its cause.

## Side effects

- Runtime installation downloads versioned release assets from
  `az-forge/volo-ai`; it does not send app data or synthesis content.
- Reports include the app version, operating system, architecture, runtime
  state, and recent error events. Home-directory paths are redacted in messages,
  asset names, and stack details. The report excludes request payloads,
  synthesized text, audio, and voice content, and is never uploaded
  automatically.
- Logging and report collection failures do not interrupt synthesis or runtime
  operations. The Logs view marks diagnostics as incomplete when collection or
  export fails.

## Authorization & constraints

- NVIDIA runtime controls are shown only when the sidecar reports
  `nvidia_runtime.supported` (Linux x64); installing, updating, and removing
  the runtime each require an explicit user action.
- App version and target must match the downloaded format-2 manifest. Fixed
  part names, archive and expanded sizes, checksums, member paths and types, and
  the entrypoint are validated before the installed worker is selected. Archive
  and expanded file sizes are each limited to 20 GB, there can be at most
  100,000 members, and each release part is below 1.9 GB.
- A CUDA health check (`--runtime-check`) must find a CUDA audio.cpp build
  whose `--list-devices` lists a `CUDA:` device before startup selects the
  optional sidecar. A render that still fails on the GPU retries on the CPU.
- Runtime management requires internet access; CPU synthesis remains available
  without the optional download or a compatible GPU and driver.

## Error paths

- Unsafe, missing, oversized, wrong-version, wrong-target, malformed archive,
  unsafe member, or checksum-mismatched assets fail installation and remove the
  staging directory.
- Cancellation is checked during download and extraction. A replacement is not
  made active until all parts, archive members, extracted files, and the tree
  digest pass validation; a failed replacement preserves the previous runtime.
- A failed CUDA startup health check, missing driver/device, stale version, or
  changed extracted-tree hash records a CPU fallback reason and leaves synthesis
  on the bundled worker. A missing optional runtime is the default CPU state.
- Logs remains available from first-run setup while providers are not ready or
  the sidecar is unavailable. If the sidecar cannot respond during report
  export, the app can save an explicitly incomplete frontend-only report. If the
  home directory cannot be resolved, frontend freeform messages, stack details,
  and asset names are omitted from that export and it is marked incomplete.
  Filesystem or diagnostics-store failures are surfaced in Logs.
- The OmniVoice engine's nonessential model-load stderr lines cannot abort
  loading or synthesis: a stderr write that raises `OSError` is itself recorded
  as a `stderr_write_failed` diagnostic event, and loading continues.

## Tests

- `tests/test_desktop_runtime.py` checks format-2 manifest validation, version
  and target mismatch, streaming part/archive checksums, traversal and duplicate
  names, unsafe links and tar types, expanded-size limits, cancellation cleanup,
  atomic update behavior, extracted-tree tampering, legacy fallback, GPU
  health-check selection, and managed removal scope.
- `tests/test_desktop_diagnostics.py` checks bounded persistence, home-path
  redaction, failed-request context in reports, export field exclusions,
  clearing, write failures, and safe OS error message details.
- `tests/test_engine.py` checks that OmniVoice model loading continues and
  records a `stderr_write_failed` event when the stderr stream raises
  `OSError`.
- `tests/test_package_cuda_runtime.py` checks onedir PAX archiving, splitting,
  part and archive hashes, unsafe archive rejection, release target validation,
  missing installer targets, allowed installer metadata, and unknown assets.
- `tests/test_release_manifest.py` checks the installer manifest URLs and
  SHA-256 values, missing assets, invalid versions, and symlinked assets.
- `tests/test_build_sidecar.py` checks the onedir staging layout with the
  audio.cpp CLI inside the folder, Windows executable naming, and the CUDA
  build's onedir tree staged outside Tauri without audio.cpp.
- `tests/test_desktop.py` checks failed model-preparation context, safe
  `OSError` and wrapped-cause details in failed-request events, the
  `hardware` block shape in `status`, and JSONL cancellation of an optional
  runtime install.
- `tests/test_hardware.py` checks the Apple Silicon GPU block, NVIDIA CSV
  parsing, missing, timed-out, failing, and garbled `nvidia-smi` output, RAM
  probe failure, disk fallback to an existing parent, never-raising probes,
  per-process caching of static fields, and the Windows no-window flag.

## Related

- [Architecture overview](../architecture/overview.md)

## Sources

- `.github/workflows/release.yml`
- `scripts/bundle_cuda_libraries.py`
- `scripts/build_sidecar.py`
- `scripts/package_cuda_runtime.py`
- `scripts/release_manifest.py`
- `distribution/install.sh`
- `distribution/install.ps1`
- `src/tts_mcp/desktop.py`
- `src/tts_mcp/desktop_runtime.py`
- `src/tts_mcp/desktop_diagnostics.py`
- `src/tts_mcp/engine.py`
- `src/tts_mcp/hardware.py`
- `tests/test_build_sidecar.py`
- `tests/test_package_cuda_runtime.py`
- `tests/test_release_manifest.py`
- `tests/test_desktop.py`
- `tests/test_desktop_runtime.py`
- `tests/test_desktop_diagnostics.py`
- `tests/test_engine.py`
- `tests/test_hardware.py`
- `apps/desktop/src/App.tsx`
- `apps/desktop/src/lib/sidecar.ts`
- `apps/desktop/src/components/views/SettingsView.tsx`
- `apps/desktop/src/lib/diagnostics.ts`
- `apps/desktop/src/lib/i18n.ts`
- `apps/desktop/src-tauri/capabilities/default.json`
