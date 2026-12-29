"""Read and write OmniVoice voice prompts (prompt.pt) without PyTorch.

``VoiceClonePrompt.save`` writes ``torch.save({"format_version": 1, "ref_audio_tokens": LongTensor
(codebooks, frames), "ref_text": str, "ref_rms": float})``: a zip archive
holding a pickle and one raw storage per tensor. This module reads that file
with a restricted unpickler (it builds only plain containers and numpy arrays,
never arbitrary objects), writes new prompts in the same format so earlier
app versions and OmniVoice itself still load them, and converts between that
file and the binary token files the patched audio.cpp OmniVoice exchanges
(``reference_tokens_file`` and ``export_reference_tokens_file``).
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
# VoiceClonePrompt.save's _VOICE_CLONE_PROMPT_FORMAT_VERSION (omnivoice 0.2).
PROMPT_FORMAT_VERSION = 1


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
        except Exception as exc:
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


def read_exported_tokens(path: Path, ref_text: str) -> SavedPrompt:
    """Read audio.cpp's export_reference_tokens_file output.

    Layout: int32 codebooks, int32 frames, frame-major int32 ids, float32 RMS.
    """
    try:
        data = Path(path).read_bytes()
    except OSError as exc:
        raise PromptFormatError(f"exported tokens could not be read: {exc}") from exc
    if len(data) < 12:
        raise PromptFormatError("exported tokens are truncated")
    codebooks, frames = struct.unpack_from("<ii", data)
    if not (0 < codebooks <= 64 and 0 < frames and codebooks * frames <= MAX_TOKENS):
        raise PromptFormatError("exported tokens have an invalid shape")
    expected = 8 + codebooks * frames * 4 + 4
    if len(data) != expected:
        raise PromptFormatError("exported tokens have an unexpected size")
    ids = np.frombuffer(data, dtype="<i4", count=codebooks * frames, offset=8)
    (rms,) = struct.unpack_from("<f", data, expected - 4)
    if ids.min() < 0 or not np.isfinite(rms) or rms < 0:
        raise PromptFormatError("exported tokens are out of range")
    tokens = ids.reshape(frames, codebooks).T.astype(np.int32)
    return SavedPrompt(tokens=tokens, ref_text=ref_text, ref_rms=float(rms))


def _pickle_str(value: str) -> bytes:
    raw = value.encode("utf-8")
    return b"X" + struct.pack("<I", len(raw)) + raw


def _pickle_int(value: int) -> bytes:
    return b"J" + struct.pack("<i", value)


def write_prompt(prompt: SavedPrompt, destination: Path) -> None:
    """Write ``prompt`` as torch.save would write VoiceClonePrompt.save's dict.

    The pickle is built opcode by opcode (protocol 2) because PyTorch is not
    installed: {"format_version": 1, "ref_audio_tokens": LongTensor
    (codebooks, frames), "ref_text": str, "ref_rms": float}, with the tensor
    stored in data/0. VoiceClonePrompt.load refuses a file without the version.
    """
    tokens = np.ascontiguousarray(prompt.tokens, dtype="<i8")
    if tokens.ndim != 2 or tokens.size == 0 or tokens.size > MAX_TOKENS:
        raise PromptFormatError("prompt tokens must be a non-empty 2-D array")
    codebooks, frames = (int(v) for v in tokens.shape)
    tensor = (
        b"ctorch._utils\n_rebuild_tensor_v2\n("
        + b"("
        + _pickle_str("storage")
        + b"ctorch\nLongStorage\n"
        + _pickle_str("0")
        + _pickle_str("cpu")
        + _pickle_int(tokens.size)
        + b"tQ"  # TUPLE, BINPERSID
        + _pickle_int(0)
        + b"("
        + _pickle_int(codebooks)
        + _pickle_int(frames)
        + b"t("
        + _pickle_int(frames)
        + _pickle_int(1)
        + b"t\x89"  # requires_grad=False
        + b"ccollections\nOrderedDict\n)R"
        + b"tR"
    )
    body = (
        b"\x80\x02}("
        + _pickle_str("format_version")
        + _pickle_int(PROMPT_FORMAT_VERSION)
        + _pickle_str("ref_audio_tokens")
        + tensor
        + _pickle_str("ref_text")
        + _pickle_str(prompt.ref_text)
        + _pickle_str("ref_rms")
        + b"G"
        + struct.pack(">d", float(prompt.ref_rms))
        + b"u."
    )
    with zipfile.ZipFile(destination, "w", compression=zipfile.ZIP_STORED) as archive:
        archive.writestr("archive/data.pkl", body)
        archive.writestr("archive/byteorder", "little")
        archive.writestr("archive/data/0", tokens.tobytes())
        archive.writestr("archive/version", "3\n")
