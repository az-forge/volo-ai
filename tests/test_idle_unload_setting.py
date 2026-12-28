import os
import unittest
from unittest.mock import MagicMock, patch

from tts_mcp import engine as engine_module
from tts_mcp.desktop import dispatch_request
from tts_mcp.engine import Engine, _idle_unload_seconds, set_idle_unload_seconds


class IdleUnloadSettingTests(unittest.TestCase):
    def setUp(self):
        patcher = patch.object(engine_module, "_idle_unload_override", None)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_setting_wins_over_the_environment(self):
        with patch.dict(os.environ, {"TTS_MCP_IDLE_UNLOAD_SECONDS": "120"}):
            self.assertEqual(_idle_unload_seconds(), 120.0)
            set_idle_unload_seconds(900)
            self.assertEqual(_idle_unload_seconds(), 900.0)
            set_idle_unload_seconds(0)
            self.assertEqual(_idle_unload_seconds(), 0.0)

    def test_rejects_out_of_range_values(self):
        for value in (-1, 24 * 60 * 60 + 1, float("nan"), float("inf")):
            with self.subTest(value=value), self.assertRaises(ValueError):
                set_idle_unload_seconds(value)
        self.assertIsNone(engine_module._idle_unload_override)

    def test_apply_starts_releasing_loaded_models(self):
        engine = Engine()
        with (
            patch.object(engine, "_model", object()),
            patch.object(type(engine), "_start_idle_reaper") as start,
        ):
            self.assertEqual(engine.apply_idle_unload_seconds(60), 60.0)
            start.assert_called_once()
            start.reset_mock()
            engine.apply_idle_unload_seconds(0)
            start.assert_not_called()

    def test_sidecar_operation_sets_and_validates(self):
        engine = MagicMock()
        engine.apply_idle_unload_seconds.side_effect = set_idle_unload_seconds
        response = dispatch_request({"id": "1", "type": "set_idle_unload", "seconds": 1800}, engine)
        self.assertEqual(
            response, {"id": "1", "ok": True, "result": {"idle_unload_seconds": 1800.0}}
        )
        for bad in ("60", True, -5):
            with self.subTest(bad=bad):
                response = dispatch_request(
                    {"id": "2", "type": "set_idle_unload", "seconds": bad}, engine
                )
                self.assertFalse(response["ok"])
                self.assertEqual(response["error"]["code"], "invalid_input")
        response = dispatch_request({"id": "3", "type": "set_idle_unload"}, engine)
        self.assertEqual(response["error"]["code"], "invalid_input")


if __name__ == "__main__":
    unittest.main()
