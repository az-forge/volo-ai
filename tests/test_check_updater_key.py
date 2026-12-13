import json
import tempfile
import unittest
from pathlib import Path

from scripts.check_updater_key import check, public_key_id

# Throwaway keys made for this test with "tauri signer generate"; only their
# public halves and one signature by key A are kept.
KEY_A_PUBLIC = "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEQzQjlGMUMyN0Q5NUQ3NzEKUldSeDE1Vjl3dkc1MHk4Zk9rNjlwRUNtU2gweEZlMExrMGhxR1lVT0l0azl3bWxmcGw3a05sRXcK"
KEY_B_PUBLIC = "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEI0NjJGOERBRTdEOTNCNzEKUldSeE85bm4ydmhpdFBRZzF4N0d6WE14dTR6MTZLUHMwRGtLRWJVV3VXQmZneDJnOHlwRTBoQUMK"
SIGNATURE_BY_A = "dW50cnVzdGVkIGNvbW1lbnQ6IHNpZ25hdHVyZSBmcm9tIHRhdXJpIHNlY3JldCBrZXkKUlVSeDE1Vjl3dkc1MDJNc1VROE1hdHRLRWJzcUNuS1lheDZIUlNpT2FKQ2tmNGw1SlRsaUtUbllXSklxWmphUWYzNjd2cElUTDgveXZhVm9XakJJWFZWWUcwQW5tSzdYbEE0PQp0cnVzdGVkIGNvbW1lbnQ6IHRpbWVzdGFtcDoxNzk3MTQ5OTk4CWZpbGU6ZgpaT0t6b3MwSnh4cjBTTjhRay91ZXpxM3U0M3JoTHdOY2tibFBGVGJ5NWRwLy9lamg0SXZaNjBlWm8zUmh4WHkzUTEvT2lLVThmQ3p3aTZNenkrUklEdz09Cg=="


class CheckUpdaterKeyTests(unittest.TestCase):
    def run_check(self, pubkey: str, signature: str = SIGNATURE_BY_A) -> str:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            config = root / "tauri.conf.json"
            config.write_text(json.dumps({"plugins": {"updater": {"pubkey": pubkey}}}))
            sig = root / "probe.sig"
            sig.write_text(signature)
            return check(sig, config)

    def test_accepts_a_signature_from_the_configured_key(self):
        self.assertEqual(
            self.run_check(KEY_A_PUBLIC), public_key_id(KEY_A_PUBLIC)[::-1].hex().upper()
        )

    def test_rejects_a_signature_from_another_key(self):
        with self.assertRaisesRegex(ValueError, "does not match"):
            self.run_check(KEY_B_PUBLIC)

    def test_rejects_an_empty_or_malformed_public_key(self):
        with self.assertRaisesRegex(ValueError, "pubkey is empty"):
            self.run_check("")
        with self.assertRaisesRegex(ValueError, "public key"):
            self.run_check("not a key")

    def test_reads_the_project_public_key(self):
        config = json.loads(Path("apps/desktop/src-tauri/tauri.conf.json").read_text())
        key_id = public_key_id(config["plugins"]["updater"]["pubkey"])
        self.assertEqual(key_id[::-1].hex().upper(), "E5838A16799FF925")


if __name__ == "__main__":
    unittest.main()
