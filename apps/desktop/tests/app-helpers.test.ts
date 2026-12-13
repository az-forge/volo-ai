import assert from "node:assert/strict";
import test from "node:test";

import { hardwareFit, providerUnavailableText, withErrorDetail } from "../src/lib/app-helpers.ts";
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
