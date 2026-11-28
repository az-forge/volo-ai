# Delta: hardware snapshot in status

Approved: 2026-11-28 — user approved the Bounded design in chat
Merged into docs/llm/: 2026-11-28

## ADDED Requirements

### DSET-hardware-snapshot

Page: `docs/llm/workflows/desktop-runtime-diagnostics.md`

Search: checked every page using the DSET prefix (only `desktop-runtime-diagnostics.md`); no existing requirement covers a hardware probe block in the sidecar `status` response.

Requirement:

````md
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
````
