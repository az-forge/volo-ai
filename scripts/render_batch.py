"""Render many paragraphs in one process so the model and voice load once.

Examples:
  python scripts/render_batch.py --texts paras.txt --outdir out --voice narrator
  python scripts/render_batch.py --texts paras.txt --outdir out --voice narrator \
      --ref ref.wav --ref-text "transcript" --language vi
"""

from __future__ import annotations

import argparse
import gc
import sys
import time
from pathlib import Path

from tts_mcp.convert import save_audio
from tts_mcp.engine import get_engine


def _clear_mps_cache() -> None:
    import torch

    if torch.backends.mps.is_available():
        torch.mps.empty_cache()


def render(
    engine,
    prompt,
    lines,
    outdir: Path,
    *,
    language: str = "vi",
    speed: float = 0.75,
    steps: int = 16,
    empty_cache_every: int = 10,
    ext: str = "mp3",
) -> list[Path]:
    outdir = Path(outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    for i, text in enumerate(lines):
        started = time.perf_counter()
        audio = engine.generate(
            text=text,
            voice_clone_prompt=prompt,
            language=language,
            speed=speed,
            num_step=steps,
        )
        path = outdir / f"{i:04d}.{ext}"
        save_audio(audio, str(path))
        written.append(path)
        elapsed = time.perf_counter() - started
        print(f"[{i + 1}/{len(lines)}] {path.name} {elapsed:.1f}s", flush=True)
        # ponytail: cache-clear interval is a guess, tune by watching MPS memory
        if empty_cache_every and (i + 1) % empty_cache_every == 0:
            gc.collect()
            _clear_mps_cache()
    return written


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--texts", required=True, type=Path, help="file with one paragraph per line")
    parser.add_argument("--outdir", required=True, type=Path)
    parser.add_argument("--voice", required=True, help="saved voice name")
    parser.add_argument("--ref", help="reference audio; saves --voice before rendering")
    parser.add_argument("--ref-text", help="transcript of --ref")
    parser.add_argument("--language", default="vi")
    parser.add_argument("--speed", type=float, default=0.75)
    # 16 chosen after listening to a 16/24/32 comparison on voice Tony-Hoang.
    parser.add_argument("--steps", type=int, default=16)
    parser.add_argument("--empty-cache-every", type=int, default=10)
    parser.add_argument("--ext", default="mp3")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.ref and not args.ref_text:
        parser.error("--ref requires --ref-text")

    lines = [line.strip() for line in args.texts.read_text(encoding="utf-8").splitlines()]
    lines = [line for line in lines if line]
    if not lines:
        parser.error(f"no non-empty lines in {args.texts}")

    setup_started = time.perf_counter()
    engine = get_engine()
    if args.ref:
        engine.save_voice(args.voice, args.ref, args.ref_text, args.language)
    prompt = engine.load_voice_profile(args.voice)["prompt"]
    print(f"setup (engine + voice prompt): {time.perf_counter() - setup_started:.1f}s", flush=True)

    total_started = time.perf_counter()
    render(
        engine,
        prompt,
        lines,
        args.outdir,
        language=args.language,
        speed=args.speed,
        steps=args.steps,
        empty_cache_every=args.empty_cache_every,
        ext=args.ext,
    )
    print(f"render total: {time.perf_counter() - total_started:.1f}s", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
