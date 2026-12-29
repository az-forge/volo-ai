"""Keep one audio.cpp server process warm so each request skips the model load.

The CLI loads the model on every call. ``audiocpp_server`` keeps it loaded and
serves requests over HTTP on 127.0.0.1. This module starts the server on a
free port, waits until it answers ``/health``, sends JSON requests, and stops
it after an idle period. The server is tied to this process: on POSIX a small
shell watchdog stops it when this process goes away, and on Windows it joins a
job object that is closed with this process, so a killed sidecar never leaves
a server holding the model in memory.
"""

from __future__ import annotations

import atexit
import json
import os
import shlex
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Callable


class AudioCppServerError(RuntimeError):
    """The server could not start or answer a request."""


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _windows_kill_on_close_job() -> Any:
    """Return a job handle whose processes die when this process exits."""
    import ctypes
    from ctypes import wintypes

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)  # type: ignore[attr-defined]

    class _BasicLimits(ctypes.Structure):
        _fields_ = [
            ("PerProcessUserTimeLimit", ctypes.c_int64),
            ("PerJobUserTimeLimit", ctypes.c_int64),
            ("LimitFlags", wintypes.DWORD),
            ("MinimumWorkingSetSize", ctypes.c_size_t),
            ("MaximumWorkingSetSize", ctypes.c_size_t),
            ("ActiveProcessLimit", wintypes.DWORD),
            ("Affinity", ctypes.c_size_t),
            ("PriorityClass", wintypes.DWORD),
            ("SchedulingClass", wintypes.DWORD),
        ]

    class _IoCounters(ctypes.Structure):
        _fields_ = [(name, ctypes.c_uint64) for name in (
            "ReadOperationCount", "WriteOperationCount", "OtherOperationCount",
            "ReadTransferCount", "WriteTransferCount", "OtherTransferCount",
        )]

    class _ExtendedLimits(ctypes.Structure):
        _fields_ = [
            ("BasicLimitInformation", _BasicLimits),
            ("IoInfo", _IoCounters),
            ("ProcessMemoryLimit", ctypes.c_size_t),
            ("JobMemoryLimit", ctypes.c_size_t),
            ("PeakProcessMemoryUsed", ctypes.c_size_t),
            ("PeakJobMemoryUsed", ctypes.c_size_t),
        ]

    job = kernel32.CreateJobObjectW(None, None)
    if not job:
        raise OSError(ctypes.get_last_error(), "CreateJobObjectW failed")
    limits = _ExtendedLimits()
    limits.BasicLimitInformation.LimitFlags = 0x2000  # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
    if not kernel32.SetInformationJobObject(job, 9, ctypes.byref(limits), ctypes.sizeof(limits)):
        raise OSError(ctypes.get_last_error(), "SetInformationJobObject failed")
    return job


def _windows_assign(job: Any, process: subprocess.Popen) -> None:
    import ctypes

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)  # type: ignore[attr-defined]
    handle = int(process._handle)  # type: ignore[attr-defined]
    if not kernel32.AssignProcessToJobObject(job, handle):
        raise OSError(ctypes.get_last_error(), "AssignProcessToJobObject failed")


class AudioCppServer:
    """One warm ``audiocpp_server`` process serving a single model."""

    def __init__(
        self,
        binary: Path,
        model: dict[str, Any],
        backend: str,
        *,
        idle_seconds: Callable[[], float],
        log_path: Path | None = None,
        start_timeout: float = 120.0,
    ):
        self.binary = Path(binary)
        self.model = dict(model)
        self.backend = backend
        self._idle_seconds = idle_seconds
        self._log_path = log_path
        self._start_timeout = start_timeout
        self._lock = threading.Lock()
        self._process: subprocess.Popen | None = None
        self._port: int | None = None
        self._config_dir: tempfile.TemporaryDirectory | None = None
        self._last_used = 0.0
        self._active = 0
        self._reaper: threading.Thread | None = None
        self._job: Any = None

    @property
    def model_id(self) -> str:
        return str(self.model["id"])

    def running(self) -> bool:
        return self._process is not None and self._process.poll() is None

    def _command(self, config: Path) -> list[str]:
        server = [str(self.binary), "--config", str(config)]
        if os.name == "nt":
            return server
        # Stop the server when this process disappears, even after SIGKILL.
        script = (
            f"{shlex.join(server)} & child=$!; "
            f"trap 'kill $child 2>/dev/null' TERM INT HUP; "
            f"while kill -0 {os.getpid()} 2>/dev/null && kill -0 $child 2>/dev/null; "
            "do sleep 2; done; kill $child 2>/dev/null; wait $child"
        )
        return ["/bin/sh", "-c", script]

    def _start_locked(self) -> None:
        self._stop_locked()
        self._config_dir = tempfile.TemporaryDirectory(prefix="audiocpp-server-")
        port = _free_port()
        config = Path(self._config_dir.name) / "server.json"
        config.write_text(
            json.dumps(
                {
                    "host": "127.0.0.1",
                    "port": port,
                    "backend": self.backend,
                    "models": [self.model],
                }
            ),
            encoding="utf-8",
        )
        # The log keeps only the latest server run, so it never grows unbounded.
        log = open(self._log_path, "wb") if self._log_path else subprocess.DEVNULL
        kwargs: dict[str, Any] = {
            "stdin": subprocess.DEVNULL,
            "stdout": log,
            "stderr": subprocess.STDOUT,
        }
        if os.name == "nt":
            kwargs["creationflags"] = 0x08000000  # CREATE_NO_WINDOW
        try:
            process = subprocess.Popen(self._command(config), **kwargs)
        finally:
            if log is not subprocess.DEVNULL:
                log.close()
        if os.name == "nt":
            try:
                if self._job is None:
                    self._job = _windows_kill_on_close_job()
                _windows_assign(self._job, process)
            except OSError:
                process.kill()
                raise
        self._process = process
        self._port = port
        atexit.register(self.stop)
        deadline = time.monotonic() + self._start_timeout
        while time.monotonic() < deadline:
            if process.poll() is not None:
                self._stop_locked()
                raise AudioCppServerError(
                    f"audio.cpp server exited during startup (code {process.returncode})"
                )
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=1) as reply:
                    if reply.status == 200:
                        self._last_used = time.monotonic()
                        self._start_reaper()
                        return
            except (OSError, urllib.error.URLError):
                time.sleep(0.2)
        self._stop_locked()
        raise AudioCppServerError("audio.cpp server did not become ready in time")

    def _stop_locked(self) -> None:
        process, self._process = self._process, None
        self._port = None
        if process is not None and process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=5)
        if self._config_dir is not None:
            self._config_dir.cleanup()
            self._config_dir = None

    def stop(self) -> None:
        with self._lock:
            self._stop_locked()

    def request(self, path: str, payload: dict[str, Any], timeout: float = 3600.0) -> bytes:
        """POST JSON to the server, starting it first when needed."""
        with self._lock:
            if not self.running():
                self._start_locked()
            port = self._port
            self._active += 1
        try:
            body = json.dumps({"model": self.model_id, **payload}).encode("utf-8")
            req = urllib.request.Request(
                f"http://127.0.0.1:{port}{path}",
                data=body,
                headers={"Content-Type": "application/json"},
            )
            try:
                with urllib.request.urlopen(req, timeout=timeout) as reply:
                    return reply.read()
            except urllib.error.HTTPError as exc:
                detail = exc.read().decode("utf-8", "replace")[:500]
                raise AudioCppServerError(f"audio.cpp server error {exc.code}: {detail}") from exc
            except (OSError, urllib.error.URLError) as exc:
                raise AudioCppServerError(f"audio.cpp server request failed: {exc}") from exc
        finally:
            with self._lock:
                self._active -= 1
                self._last_used = time.monotonic()

    def release_if_idle(self, now: float | None = None) -> bool:
        """Stop the server when it has been idle past the limit."""
        limit = self._idle_seconds()
        if limit <= 0:
            return False
        current = time.monotonic() if now is None else now
        with self._lock:
            if self._active or not self.running() or current - self._last_used < limit:
                return False
            self._stop_locked()
            return True

    def _start_reaper(self) -> None:
        if self._reaper is not None and self._reaper.is_alive():
            return

        def reap() -> None:
            while True:
                # Re-read each round: the limit can change while running.
                limit = self._idle_seconds()
                time.sleep(max(1.0, min(30.0, limit / 4)) if limit > 0 else 30.0)
                try:
                    self.release_if_idle()
                except Exception:
                    pass
                if not self.running():
                    return

        self._reaper = threading.Thread(target=reap, name="audiocpp-server-idle", daemon=True)
        self._reaper.start()


def platform_suffix() -> str:
    return ".exe" if sys.platform == "win32" else ""
