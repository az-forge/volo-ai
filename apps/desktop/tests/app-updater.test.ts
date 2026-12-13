import assert from "node:assert/strict";
import test from "node:test";

import { downloadPercent } from "../src/lib/app-updater.ts";

test("reports download progress as a whole percent", () => {
  assert.equal(downloadPercent(0, 200), 0);
  assert.equal(downloadPercent(99, 200), 49);
  assert.equal(downloadPercent(200, 200), 100);
  assert.equal(downloadPercent(250, 200), 100);
});

test("reports no percent when the size is unknown", () => {
  assert.equal(downloadPercent(50, null), null);
  assert.equal(downloadPercent(50, 0), null);
  assert.equal(downloadPercent(50, Number.NaN), null);
});
