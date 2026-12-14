import assert from "node:assert/strict";
import test from "node:test";

import {
  hardwareFit,
  providerUnavailableText,
  resolveEmotionCues,
  withErrorDetail,
} from "../src/lib/app-helpers.ts";
import type { HardwareStatus, ProviderStatus } from "../src/lib/sidecar.ts";

function hardware(overrides: Partial<HardwareStatus> = {}): HardwareStatus {
  return {
    os: "Darwin",
    arch: "arm64",
    ram_gb: 32,
    cpu_threads: 10,
    gpu: null,
    disk_free_gb: 100,
    probe_ok: true,
    ...overrides,
  };
}

const APPLE_32 = hardware({ gpu: { vendor: "apple", name: "Apple M", vram_gb: null } });
const APPLE_16 = hardware({
  ram_gb: 16,
  gpu: { vendor: "apple", name: "Apple M", vram_gb: null },
});
const APPLE_15_9 = hardware({
  ram_gb: 15.9,
  gpu: { vendor: "apple", name: "Apple M", vram_gb: null },
});
const NVIDIA_8 = hardware({
  arch: "x86_64",
  gpu: { vendor: "nvidia", name: "RTX", vram_gb: 8 },
});
const NVIDIA_7_9 = hardware({
  arch: "x86_64",
  gpu: { vendor: "nvidia", name: "RTX", vram_gb: 7.9 },
});

test("hardwareFit is unknown without a usable hardware probe", () => {
  assert.equal(hardwareFit(undefined, "mps"), "unknown");
  assert.equal(hardwareFit(hardware({ probe_ok: false }), "mps"), "unknown");
});

test("hardwareFit is strong only for Apple Silicon with mps", () => {
  assert.equal(hardwareFit(APPLE_16, "mps"), "strong");
  assert.equal(hardwareFit(APPLE_15_9, "mps"), "weak");
  for (const backend of ["metal", "cpu", "cuda", undefined] as const) {
    assert.equal(hardwareFit(APPLE_32, backend), "weak", `backend ${backend}`);
  }
});

test("hardwareFit is strong only for NVIDIA with cuda", () => {
  assert.equal(hardwareFit(NVIDIA_8, "cuda"), "strong");
  assert.equal(hardwareFit(NVIDIA_8, "cuda:0"), "strong");
  assert.equal(hardwareFit(NVIDIA_7_9, "cuda"), "weak");
  for (const backend of ["mps", "metal", "cpu", "cuda:abc", "cuda:", undefined] as const) {
    assert.equal(hardwareFit(NVIDIA_8, backend), "weak", `backend ${backend}`);
  }
});

test("hardwareFit is weak on other probed hardware", () => {
  assert.equal(hardwareFit(hardware(), "mps"), "weak");
  assert.equal(hardwareFit(hardware(), "cuda"), "weak");
});

function provider(overrides: Partial<ProviderStatus> = {}): ProviderStatus {
  return {
    model_ready: false,
    runtime_available: true,
    preprocessing_available: true,
    unavailable_reason:
      "VieNeu model assets are not ready; run prepare_model(provider='vieneu') first",
    ...overrides,
  };
}

test("providerUnavailableText hides the engine reason when only model files are missing", () => {
  assert.equal(providerUnavailableText(provider(), "Not downloaded"), "Not downloaded");
});

test("providerUnavailableText keeps the engine reason when the runtime is broken", () => {
  const status = provider({
    runtime_available: false,
    unavailable_reason: "audio.cpp CLI is missing",
  });
  assert.equal(providerUnavailableText(status, "Not downloaded"), "audio.cpp CLI is missing");
});

test("providerUnavailableText is null for a ready provider or no status", () => {
  assert.equal(
    providerUnavailableText(provider({ model_ready: true, unavailable_reason: null }), "x"),
    null,
  );
  assert.equal(providerUnavailableText(undefined, "x"), null);
});

test("withErrorDetail appends the engine's error detail when there is one", () => {
  assert.equal(
    withErrorDetail("The local transcription could not be completed.", "FileNotFoundError: x"),
    "The local transcription could not be completed. (FileNotFoundError: x)",
  );
  assert.equal(withErrorDetail("Failed.", undefined), "Failed.");
  assert.equal(withErrorDetail("Failed.", "   "), "Failed.");
});

const LAUGH = ["😂", "🤣", "😆", "🤭"];
const SIGH = "😮‍💨"; // 😮 + ZWJ + 💨
const SIGH_VS16 = "😮‍💨️"; // 😮 + ZWJ + 💨 + VS16
const THROAT_BARE = "🗣"; // 🗣 without variation selector
const THROAT = "🗣️"; // 🗣 + VS16

test("resolveEmotionCues aliases: every picker alias maps to its tag", () => {
  for (const emoji of LAUGH) {
    assert.equal(resolveEmotionCues(`Ơ ${emoji} thật à?`), "Ơ [cười] thật à?", emoji);
  }
  assert.equal(resolveEmotionCues("Ơ 😂️ thật à?"), "Ơ [cười] thật à?", "😂 + VS16");
  assert.equal(resolveEmotionCues(`Ơ ${SIGH} thật à?`), "Ơ [thở dài] thật à?");
  assert.equal(resolveEmotionCues(`Ơ ${SIGH_VS16} thật à?`), "Ơ [thở dài] thật à?", "VS16 variant");
  for (const emoji of [THROAT, THROAT_BARE]) {
    assert.equal(resolveEmotionCues(`${emoji} Chào`), "[hắng giọng] Chào", emoji);
  }
});

test("resolveEmotionCues fragment: partial or extended sequences never match", () => {
  assert.equal(resolveEmotionCues("Anh 😮 💨 à?"), "Anh 😮 💨 à?");
  assert.equal(resolveEmotionCues("Anh 😮 à?"), "Anh 😮 à?");
  assert.equal(resolveEmotionCues("Anh 💨 à?"), "Anh 💨 à?");
  assert.equal(resolveEmotionCues("Anh 😮‍💨 à?"), "Anh [thở dài] à?");
  const longer = "😮‍💨‍🔥"; // 😮 + ZWJ + 💨 + ZWJ + 🔥 — not the sigh sequence
  assert.equal(resolveEmotionCues(`Anh ${longer} à?`), `Anh ${longer} à?`);
  assert.equal(resolveEmotionCues(`Anh 😮💨 à?`), "Anh 😮💨 à?");
  // A ZWJ joins only after an Extended_Pictographic (GB11): ❤️‍😂 stays one
  // cluster, while a dangling ZWJ after plain text leaves 😂 free to match.
  assert.equal(resolveEmotionCues("x‍😂"), "x‍ [cười]");
  assert.equal(resolveEmotionCues("x❤️‍😂"), "x❤️‍😂");
});

test("resolveEmotionCues adjacent: repeated cues keep order without doubled spaces", () => {
  assert.equal(resolveEmotionCues("Anh😂😂à?"), "Anh [cười] [cười] à?");
  assert.equal(resolveEmotionCues(`😂${THROAT}${SIGH}`), "[cười] [hắng giọng] [thở dài]");
});

test("resolveEmotionCues mixed: generated tags are spaced from manual tags", () => {
  assert.equal(resolveEmotionCues("😂[cười]"), "[cười] [cười]");
  assert.equal(resolveEmotionCues("Anh😂[cười]x"), "Anh [cười] [cười]x");
  assert.equal(resolveEmotionCues(`Ồ${THROAT}[thở dài]`), "Ồ [hắng giọng] [thở dài]");
  assert.equal(resolveEmotionCues("😂[hắng giọng]"), "[cười] [hắng giọng]");
  // Other brackets and punctuation still attach like ordinary punctuation.
  assert.equal(resolveEmotionCues("😂[khác]"), "[cười][khác]");
  assert.equal(resolveEmotionCues("😂(nhạc)"), "[cười](nhạc)");
  assert.equal(resolveEmotionCues("😂]và"), "[cười]]và");
  // Emoji-modifier-extended clusters never split into a converted prefix.
  assert.equal(resolveEmotionCues("😂🏾à?"), "😂🏾à?");
});

test("resolveEmotionCues punctuation: tags attach to punctuation, keep newlines", () => {
  assert.equal(resolveEmotionCues(`Ồ${SIGH}!\n${THROAT} Chào`), "Ồ [thở dài]!\n[hắng giọng] Chào");
  assert.equal(resolveEmotionCues("Ồ😂,ồ"), "Ồ [cười],ồ");
  // Non-ASCII punctuation attaches the same way.
  assert.equal(resolveEmotionCues("😂—Ồ"), "[cười]—Ồ");
  assert.equal(resolveEmotionCues("😂。"), "[cười]。");
  assert.equal(resolveEmotionCues("😂《sách》"), "[cười]《sách》");
});

test("resolveEmotionCues whitespace: existing spacing and newlines are preserved", () => {
  assert.equal(resolveEmotionCues("Anh  😂\n\tnói"), "Anh  [cười]\n\tnói");
  assert.equal(resolveEmotionCues("\n😂\n"), "\n[cười]\n");
});

test("resolveEmotionCues unchanged: text without supported emoji passes through", () => {
  const plain = [
    "",
    "   ",
    "Anh nói thật đấy à?",
    "[cười] Anh à?",
    "Anh [thở dài] nói",
    "Anh [hắng giọng] nói",
    "Anh ❤️ nói",
    "không emoji ở đây",
  ];
  for (const sample of plain) {
    assert.equal(resolveEmotionCues(sample), sample, JSON.stringify(sample));
  }
  const once = resolveEmotionCues("Anh😂à?");
  assert.equal(resolveEmotionCues(once), once, "idempotent");
});
