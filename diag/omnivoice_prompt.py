"""Read OmniVoice voice prompts (prompt.pt) without PyTorch.

``VoiceClonePrompt.save`` writes ``torch.save({"ref_audio_tokens": LongTensor
(codebooks, frames), "ref_text": str, "ref_rms": float})``: a zip archive
holding a pickle and one raw storage per tensor. This module reads that file
with a restricted unpickler (it builds only plain containers and numpy arrays,
never arbitrary objects) and can write the tokens in the binary layout the
patched audio.cpp OmniVoice reads through ``reference_tokens_file``.
"""

from __future__ import annotations

import io
import pickle
import struct
import zipfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

_STORAGE_DTYPES = {
    "LongStorage": np.int64,
    "IntStorage": np.int32,
    "ShortStorage": np.int16,
    "CharStorage": np.int8,
    "ByteStorage": np.uint8,
    "BoolStorage": np.bool_,
    "FloatStorage": np.float32,
    "DoubleStorage": np.float64,
    "HalfStorage": np.float16,
}
# Largest prompt accepted: OmniVoice trims references to about 20 s, which
# is 500 frames of 8 codebooks; this leaves ample headroom.
MAX_TOKENS = 8 * 25 * 300


class PromptFormatError(ValueError):
    """prompt.pt is not an OmniVoice voice prompt this reader understands."""


@dataclass(frozen=True)
class SavedPrompt:
    tokens: np.ndarray  # int32, shape (codebooks, frames)
    ref_text: str
    ref_rms: float


class _StorageType:
    def __init__(self, name: str):
        if name not in _STORAGE_DTYPES:
            raise PromptFormatError(f"unsupported tensor storage {name}")
        self.dtype = np.dtype(_STORAGE_DTYPES[name])


class _Unpickler(pickle.Unpickler):
    def __init__(self, data: bytes, archive: zipfile.ZipFile, prefix: str):
        super().__init__(io.BytesIO(data))
        self._archive = archive
        self._prefix = prefix

    def find_class(self, module: str, name: str) -> Any:
        if module == "torch._utils" and name == "_rebuild_tensor_v2":
            return _rebuild_tensor
        if module == "torch" and name.endswith("Storage"):
            return _StorageType(name)
        if module == "collections" and name == "OrderedDict":
            import collections

            return collections.OrderedDict
        raise PromptFormatError(f"prompt.pt refers to {module}.{name}, which is not allowed")

    def persistent_load(self, pid: Any) -> Any:
        if not (isinstance(pid, tuple) and len(pid) == 5 and pid[0] == "storage"):
            raise PromptFormatError("prompt.pt has an unknown storage reference")
        storage_type, key, _location, numel = pid[1], pid[2], pid[3], pid[4]
        if not isinstance(storage_type, _StorageType) or not isinstance(numel, int):
            raise PromptFormatError("prompt.pt has an unknown storage reference")
        if numel < 0 or numel > MAX_TOKENS:
            raise PromptFormatError("prompt.pt holds a tensor of an unexpected size")
        raw = self._archive.read(f"{self._prefix}data/{key}")
        if len(raw) < numel * storage_type.dtype.itemsize:
            raise PromptFormatError("prompt.pt tensor data is truncated")
        return np.frombuffer(raw, dtype=storage_type.dtype.newbyteorder("<"), count=numel)


def _rebuild_tensor(storage, offset, size, stride, *_args):
    if not isinstance(storage, np.ndarray):
        raise PromptFormatError("prompt.pt tensor has no storage")
    size = tuple(int(v) for v in size)
    stride = tuple(int(v) for v in stride)
    count = int(np.prod(size)) if size else 1
    if offset < 0 or offset + count > storage.size:
        raise PromptFormatError("prompt.pt tensor runs past its storage")
    item = storage.itemsize
    return np.lib.stride_tricks.as_strided(
        storage[offset:], shape=size, strides=tuple(s * item for s in stride)
    ).copy()


def read_prompt(path: Path) -> SavedPrompt:
    """Return the tokens, transcript and loudness saved in ``path``."""
    try:
        archive = zipfile.ZipFile(path)
    except (OSError, zipfile.BadZipFile) as exc:
        raise PromptFormatError(f"prompt.pt is not a readable archive: {exc}") from exc
    with archive:
        pickles = [name for name in archive.namelist() if name.endswith("/data.pkl")]
        if len(pickles) != 1:
            raise PromptFormatError("prompt.pt has no single data.pkl")
        prefix = pickles[0][: -len("data.pkl")]
        try:
            data = _Unpickler(archive.read(pickles[0]), archive, prefix).load()
        except PromptFormatError:
            raise
        except Exception as exc:  # noqa: BLE001 - any unpickling failure is a format error
            raise PromptFormatError(f"prompt.pt could not be read: {exc}") from exc
    if not isinstance(data, dict):
        raise PromptFormatError("prompt.pt does not hold a dict")
    tokens = data.get("ref_audio_tokens")
    text = data.get("ref_text")
    rms = data.get("ref_rms")
    if not isinstance(tokens, np.ndarray) or tokens.ndim != 2 or tokens.size == 0:
        raise PromptFormatError("prompt.pt has no 2-D ref_audio_tokens")
    if not isinstance(text, str) or not isinstance(rms, (int, float)):
        raise PromptFormatError("prompt.pt has no ref_text or ref_rms")
    if tokens.min() < 0 or tokens.max() > np.iinfo(np.int32).max:
        raise PromptFormatError("prompt.pt tokens are out of range")
    return SavedPrompt(tokens=tokens.astype(np.int32), ref_text=text, ref_rms=float(rms))


def write_tokens_file(prompt: SavedPrompt, destination: Path) -> None:
    """Write tokens as audio.cpp's reference_tokens_file layout."""
    codebooks, frames = prompt.tokens.shape
    body = np.ascontiguousarray(prompt.tokens.T, dtype="<i4").tobytes()  # frame-major
    destination.write_bytes(struct.pack("<ii", codebooks, frames) + body)
