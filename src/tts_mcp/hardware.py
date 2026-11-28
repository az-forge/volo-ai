"""Best-effort hardware snapshot for the desktop sidecar status response."""

from __future__ import annotations

import functools
import os
import platform
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any, Callable

_GIB = 1024**3
_CREATE_NO_WINDOW = 0x08000000


def snapshot(data_dir: Path) -> dict[str, Any]:
    """Return the `status` hardware block; every field is best-effort, never raises."""
    try:
        static = _static_snapshot()
        return {
            **static,
            "disk_free_gb": _disk_free_gb(data_dir),
            "probe_ok": static["ram_gb"] is not None,
        }
    except Exception:
        return {
            "os": None,
            "arch": None,
            "ram_gb": None,
            "cpu_threads": None,
            "gpu": None,
            "disk_free_gb": None,
            "probe_ok": False,
        }


@functools.cache
def _static_snapshot() -> dict[str, Any]:
    # ponytail: cached until app restart — a driver installed while the app is
    # open is not seen.
    return {
        "os": _probe(platform.system),
        "arch": _probe(platform.machine),
        "ram_gb": _ram_gb(),
        "cpu_threads": _probe(os.cpu_count),
        "gpu": _gpu(),
    }


def _probe(probe: Callable[[], Any]) -> Any:
    try:
        return probe()
    except Exception:
        return None


def _ram_gb() -> float | None:
    try:
        if sys.platform == "win32":
            return _ram_gb_windows()
        pages = os.sysconf("SC_PHYS_PAGES")
        page_size = os.sysconf("SC_PAGE_SIZE")
        return round(pages * page_size / _GIB, 1)
    except Exception:
        return None


def _ram_gb_windows() -> float | None:
    """Best-effort total physical memory via GlobalMemoryStatusEx."""
    try:
        import ctypes
        from ctypes import wintypes

        class _MemoryStatus(ctypes.Structure):
            _fields_ = [
                ("dwLength", wintypes.DWORD),
                ("dwMemoryLoad", wintypes.DWORD),
                ("ullTotalPhys", ctypes.c_uint64),
                ("ullAvailPhys", ctypes.c_uint64),
                ("ullTotalPageFile", ctypes.c_uint64),
                ("ullAvailPageFile", ctypes.c_uint64),
                ("ullTotalVirtual", ctypes.c_uint64),
                ("ullAvailVirtual", ctypes.c_uint64),
                ("ullAvailExtendedVirtual", ctypes.c_uint64),
            ]

        status = _MemoryStatus()
        status.dwLength = ctypes.sizeof(_MemoryStatus)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(  # type: ignore[attr-defined]
            ctypes.byref(status)
        ):
            return round(int(status.ullTotalPhys) / _GIB, 1)
    except (AttributeError, OSError, ValueError):
        pass
    return None


def _gpu() -> dict[str, Any] | None:
    try:
        if sys.platform == "darwin":
            if platform.machine() == "arm64":
                # Apple Silicon has unified memory: VRAM is counted in RAM only.
                return {"vendor": "apple", "name": None, "vram_gb": None}
            return None
        if sys.platform in ("win32", "linux"):
            # ponytail: no AMD/Intel detection — add when an engine needs it.
            return _nvidia_gpu()
    except Exception:
        pass
    return None


def _nvidia_gpu() -> dict[str, Any] | None:
    # torch is not imported: the packaged Windows sidecar ships CPU-only torch,
    # which cannot see the GPU; nvidia-smi reads the driver directly.
    kwargs: dict[str, Any] = {}
    if sys.platform == "win32":
        kwargs["creationflags"] = _CREATE_NO_WINDOW
    try:
        result = subprocess.run(
            [
                "nvidia-smi",
                "--query-gpu=name,memory.total",
                "--format=csv,noheader,nounits",
            ],
            capture_output=True,
            text=True,
            timeout=3,
            **kwargs,
        )
        if result.returncode != 0:
            return None
        lines = result.stdout.splitlines()
        if not lines:
            return None
        # ponytail: first GPU only.
        parts = lines[0].rsplit(",", 1)
        if len(parts) != 2:
            return None
        name, memory_mib = parts[0].strip(), parts[1].strip()
        if not name:
            return None
        return {
            "vendor": "nvidia",
            "name": name,
            "vram_gb": round(float(memory_mib) / 1024, 1),
        }
    except Exception:
        return None


def _disk_free_gb(data_dir: Path) -> float | None:
    try:
        path = Path(data_dir)
        while not path.exists():
            parent = path.parent
            if parent == path:
                break
            path = parent
        return round(shutil.disk_usage(path).free / _GIB, 1)
    except Exception:
        return None
