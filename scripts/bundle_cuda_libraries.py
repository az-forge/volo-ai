#!/usr/bin/env python3
"""Copy the CUDA libraries the bundled audio.cpp binaries need beside them.

The NVIDIA add-on's audio.cpp is built against the CUDA toolkit on the build
machine. Users have only the NVIDIA driver (libcuda.so.1), so the CUDA runtime
and cuBLAS libraries go into the sidecar folder, and each audio.cpp binary's
RUNPATH is set to $ORIGIN so it finds them there.

Usage: bundle_cuda_libraries.py SIDECAR_DIR CUDA_ROOT
"""

from __future__ import annotations

import re
import shutil
import subprocess
import sys
from pathlib import Path

# Provided by the user's NVIDIA driver, never shipped.
DRIVER_LIBRARIES = {"libcuda.so.1"}
_LDD_LINE = re.compile(r"^\s*(\S+)\s+=>\s+(\S+|not found)")


def _ldd(path: Path) -> dict[str, str]:
    output = subprocess.run(["ldd", str(path)], capture_output=True, text=True, check=True).stdout
    found = {}
    for line in output.splitlines():
        match = _LDD_LINE.match(line)
        if match:
            found[match.group(1)] = match.group(2)
    return found


def bundle(sidecar: Path, cuda_root: Path) -> list[str]:
    binaries = sorted(sidecar.glob("audiocpp-*-x86_64-unknown-linux-gnu"))
    if len(binaries) != 2:
        raise SystemExit(f"Expected the audio.cpp CLI and server in {sidecar}, found {binaries}")
    cuda_root = cuda_root.resolve()
    copied: dict[str, Path] = {}
    pending = list(binaries)
    while pending:
        current = pending.pop()
        for name, location in _ldd(current).items():
            if name in DRIVER_LIBRARIES or name in copied:
                continue
            if location == "not found":
                raise SystemExit(f"{current.name} needs {name}, which was not found")
            resolved = Path(location).resolve()
            if cuda_root not in resolved.parents:
                continue  # a system library every Linux desktop has
            target = sidecar / name
            shutil.copy2(resolved, target)
            target.chmod(0o755)
            copied[name] = target
            pending.append(target)
    if not any(name.startswith("libcudart") for name in copied):
        raise SystemExit("audio.cpp does not link the CUDA runtime; was it built with CUDA?")
    for path in [*binaries, *copied.values()]:
        subprocess.run(["patchelf", "--set-rpath", "$ORIGIN", str(path)], check=True)
    # Every dependency must now resolve from the bundle, except the driver.
    for path in binaries:
        missing = [
            name
            for name, location in _ldd(path).items()
            if location == "not found" and name not in DRIVER_LIBRARIES
        ]
        if missing:
            raise SystemExit(f"{path.name} still misses {', '.join(missing)}")
    return sorted(copied)


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__, file=sys.stderr)
        return 2
    for name in bundle(Path(sys.argv[1]), Path(sys.argv[2])):
        print(name)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
