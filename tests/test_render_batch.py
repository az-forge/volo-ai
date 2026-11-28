import importlib.util
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "render_batch.py"
spec = importlib.util.spec_from_file_location("render_batch", SCRIPT)
render_batch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(render_batch)


class FakeEngine:
    def __init__(self):
        self.calls = []
        self.profile_loads = []

    def generate(self, **kwargs):
        self.calls.append(kwargs)
        return np.zeros(4, dtype=np.float32)

    def load_voice_profile(self, name):
        self.profile_loads.append(name)
        return {"kind": "clone", "prompt": "PROMPT"}


class RenderBatchTests(unittest.TestCase):
    def test_generates_once_per_line_with_saved_prompt_and_no_ref(self):
        engine = FakeEngine()
        lines = ["một", "hai", "ba"]
        with tempfile.TemporaryDirectory() as tmp, patch.object(render_batch, "save_audio") as save:
            render_batch.render(engine, "PROMPT", lines, Path(tmp))

        self.assertEqual(len(engine.calls), 3)
        for call in engine.calls:
            self.assertEqual(call["voice_clone_prompt"], "PROMPT")
            self.assertNotIn("ref_audio", call)
        self.assertEqual([c["text"] for c in engine.calls], lines)
        self.assertEqual(save.call_count, 3)

    def test_output_files_are_numbered(self):
        engine = FakeEngine()
        with tempfile.TemporaryDirectory() as tmp, patch.object(render_batch, "save_audio") as save:
            written = render_batch.render(engine, "PROMPT", ["a", "b"], Path(tmp), ext="wav")
            names = [Path(c.args[1]).name for c in save.call_args_list]

        self.assertEqual(names, ["0000.wav", "0001.wav"])
        self.assertEqual([p.name for p in written], ["0000.wav", "0001.wav"])

    def test_voice_profile_loaded_once_in_main(self):
        engine = FakeEngine()
        with tempfile.TemporaryDirectory() as tmp:
            texts = Path(tmp) / "texts.txt"
            texts.write_text("một\n\nhai\n", encoding="utf-8")
            with patch.object(render_batch, "get_engine", return_value=engine), \
                 patch.object(render_batch, "save_audio"), \
                 patch.object(render_batch, "_clear_mps_cache"):
                render_batch.main(["--texts", str(texts), "--outdir", str(Path(tmp) / "out"), "--voice", "v"])

        self.assertEqual(engine.profile_loads, ["v"])
        self.assertEqual(len(engine.calls), 2)

    def test_cache_cleared_every_n_items(self):
        engine = FakeEngine()
        with tempfile.TemporaryDirectory() as tmp, \
             patch.object(render_batch, "save_audio"), \
             patch.object(render_batch, "_clear_mps_cache") as clear:
            render_batch.render(engine, "PROMPT", ["a", "b", "c", "d", "e"], Path(tmp), empty_cache_every=2)

        self.assertEqual(clear.call_count, 2)

    def test_steps_default_is_16(self):
        args = render_batch.build_parser().parse_args(
            ["--texts", "t.txt", "--outdir", "out", "--voice", "v"]
        )
        self.assertEqual(args.steps, 16)


if __name__ == "__main__":
    unittest.main()
