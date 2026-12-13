import assert from "node:assert/strict";
import test from "node:test";

import {
  checkLatestRelease,
  detectUpdatePlatform,
  installerAssetName,
  parseLatestRelease,
  pickInstallerUrl,
} from "../src/lib/update-check.ts";

const TAG = "v0.3.0";
const DOWNLOAD = `https://github.com/az-forge/volo-ai/releases/download/${TAG}`;

function asset(name: string, overrides: Record<string, unknown> = {}) {
  return { name, state: "uploaded", browser_download_url: `${DOWNLOAD}/${name}`, ...overrides };
}

function release(overrides: Record<string, unknown> = {}) {
  return {
    tag_name: TAG,
    draft: false,
    prerelease: false,
    html_url: `https://github.com/az-forge/volo-ai/releases/tag/${TAG}`,
    assets: [
      asset("volo-ai_v0.3.0_windows_x64.exe"),
      asset("volo-ai_v0.3.0_windows_x64.msi"),
      asset("volo-ai_v0.3.0_macos_arm64.dmg"),
      asset("volo-ai_v0.3.0_macos_arm64.app.tar.gz"),
      asset("volo-ai_v0.3.0_linux_x64.appimage"),
      asset("volo-ai_v0.3.0_linux_x64.deb"),
      asset("install.sh"),
    ],
    ...overrides,
  };
}

test("detects the platform from each desktop webview's user agent", () => {
  assert.equal(
    detectUpdatePlatform(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
    ),
    "windows",
  );
  assert.equal(
    detectUpdatePlatform(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)",
    ),
    "macos",
  );
  assert.equal(
    detectUpdatePlatform(
      "Mozilla/5.0 (X11; Ubuntu; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
    ),
    "linux",
  );
  assert.equal(detectUpdatePlatform("Mozilla/5.0 (Linux; Android 14)"), null);
  assert.equal(detectUpdatePlatform(undefined), null);
});

test("picks the installer a person runs by hand on each platform", () => {
  const assets = release().assets;
  assert.equal(
    pickInstallerUrl(assets, TAG, "windows"),
    `${DOWNLOAD}/volo-ai_v0.3.0_windows_x64.exe`,
  );
  assert.equal(
    pickInstallerUrl(assets, TAG, "macos"),
    `${DOWNLOAD}/volo-ai_v0.3.0_macos_arm64.dmg`,
  );
  assert.equal(
    pickInstallerUrl(assets, TAG, "linux"),
    `${DOWNLOAD}/volo-ai_v0.3.0_linux_x64.appimage`,
  );
  assert.equal(pickInstallerUrl(assets, TAG, null), null);
  assert.equal(installerAssetName(TAG, "windows"), "volo-ai_v0.3.0_windows_x64.exe");
});

test("ignores installers that are missing, unfinished or served from elsewhere", () => {
  const name = "volo-ai_v0.3.0_linux_x64.appimage";
  assert.equal(pickInstallerUrl([], TAG, "linux"), null);
  assert.equal(pickInstallerUrl("not a list", TAG, "linux"), null);
  assert.equal(pickInstallerUrl([asset(name, { state: "starter" })], TAG, "linux"), null);
  for (const url of [
    `https://example.com/az-forge/volo-ai/releases/download/${TAG}/${name}`,
    `http://github.com/az-forge/volo-ai/releases/download/${TAG}/${name}`,
    `https://github.com/someone/volo-ai/releases/download/${TAG}/${name}`,
    `${DOWNLOAD}/${name}?redirect=https://example.com`,
    `https://github.com/az-forge/volo-ai/releases/download/v0.2.0/${name}`,
    "not a url",
  ]) {
    assert.equal(
      pickInstallerUrl([asset(name, { browser_download_url: url })], TAG, "linux"),
      null,
      url,
    );
  }
});

test("a release without an installer for this computer still links to its page", () => {
  const parsed = parseLatestRelease(release({ assets: [] }), "windows");
  assert.deepEqual(parsed, {
    tag: TAG,
    url: `https://github.com/az-forge/volo-ai/releases/tag/${TAG}`,
    downloadUrl: null,
  });
});

test("reports the installer of a newer release", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify(release())));
  const result = await checkLatestRelease("0.2.0", "windows");
  assert.deepEqual(result, {
    kind: "available",
    platform: "windows",
    tag: TAG,
    url: `https://github.com/az-forge/volo-ai/releases/tag/${TAG}`,
    downloadUrl: `${DOWNLOAD}/volo-ai_v0.3.0_windows_x64.exe`,
  });
  assert.deepEqual(await checkLatestRelease("0.3.0", "windows"), { kind: "current" });
});
