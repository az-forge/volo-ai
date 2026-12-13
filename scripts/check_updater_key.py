"""Check that an updater signature was made by the key in tauri.conf.json.

Tauri stores the minisign public key and each signature as base64 of the
minisign text. Both carry the signing key's 8-byte id, so a signature from
another key fails here before a release build spends time on it.
"""

from __future__ import annotations

import argparse
import base64
import binascii
import json
from pathlib import Path


def _minisign_lines(encoded: str, what: str) -> list[str]:
    try:
        text = base64.b64decode(encoded.strip(), validate=True).decode("utf-8")
    except (binascii.Error, UnicodeDecodeError) as exc:
        raise ValueError(f"The {what} is not base64-encoded minisign text") from exc
    lines = [line for line in text.splitlines() if line.strip()]
    if len(lines) < 2 or not lines[0].startswith("untrusted comment:"):
        raise ValueError(f"The {what} is not minisign text")
    return lines


def _key_id(line: str, size: int, what: str) -> bytes:
    try:
        raw = base64.b64decode(line.strip(), validate=True)
    except binascii.Error as exc:
        raise ValueError(f"The {what} has an invalid body") from exc
    if len(raw) != size:
        raise ValueError(f"The {what} has an unexpected length")
    return raw[2:10]


def public_key_id(encoded: str) -> bytes:
    return _key_id(_minisign_lines(encoded, "public key")[1], 42, "public key")


def signature_key_id(encoded: str) -> bytes:
    return _key_id(_minisign_lines(encoded, "signature")[1], 74, "signature")


def check(signature_path: Path, config_path: Path) -> str:
    config = json.loads(config_path.read_text(encoding="utf-8"))
    pubkey = str(config.get("plugins", {}).get("updater", {}).get("pubkey", ""))
    if not pubkey.strip():
        raise ValueError("plugins.updater.pubkey is empty")
    expected = public_key_id(pubkey)
    actual = signature_key_id(signature_path.read_text(encoding="utf-8"))
    if actual != expected:
        raise ValueError(
            "The TAURI_SIGNING_PRIVATE_KEY secret does not match plugins.updater.pubkey "
            f"(secret key id {actual[::-1].hex().upper()}, "
            f"public key id {expected[::-1].hex().upper()})"
        )
    return expected[::-1].hex().upper()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--signature", required=True, type=Path)
    parser.add_argument("--config", required=True, type=Path)
    args = parser.parse_args()
    try:
        key_id = check(args.signature, args.config)
    except ValueError as exc:
        raise SystemExit(str(exc)) from exc
    print(f"Updater signing key {key_id} matches tauri.conf.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
