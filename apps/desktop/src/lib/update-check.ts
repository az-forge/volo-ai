const GITHUB_REPOSITORY = "az-forge/volo-ai";
const RELEASES_API = `https://api.github.com/repos/${GITHUB_REPOSITORY}/releases/latest`;
const RELEASE_TAG_PATTERN = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const INSTALLED_VERSION_PATTERN = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const REQUEST_TIMEOUT_MS = 5_000;
const AUTOMATIC_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const LAST_AUTOMATIC_CHECK_KEY = "volo-ai.update-last-check";
const DISMISSED_TAG_KEY = "volo-ai.update-dismissed-tag";

export type UpdatePlatform = "windows" | "macos" | "linux";

// The installer a person downloads by hand for each platform. Each name matches
// what .github/workflows/release.yml uploads: volo-ai_<tag>_<os>_<arch><suffix>.
const INSTALLER_SUFFIXES: Record<UpdatePlatform, string> = {
  windows: "_windows_x64.exe",
  macos: "_macos_arm64.dmg",
  linux: "_linux_x64.appimage",
};

export type LatestRelease = { tag: string; url: string; downloadUrl: string | null };

export type UpdateCheckResult =
  | ({ kind: "available"; platform: UpdatePlatform | null } & LatestRelease)
  | { kind: "current" }
  | { kind: "unavailable" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function automaticCheckDue(now: number = Date.now()): boolean {
  try {
    const last = Number(window.localStorage.getItem(LAST_AUTOMATIC_CHECK_KEY));
    return !Number.isFinite(last) || last > now || now - last >= AUTOMATIC_CHECK_INTERVAL_MS;
  } catch {
    return true;
  }
}

export function recordAutomaticCheck(now: number = Date.now()): void {
  try {
    window.localStorage.setItem(LAST_AUTOMATIC_CHECK_KEY, String(now));
  } catch {}
}

export function readDismissedTag(): string | null {
  try {
    return window.localStorage.getItem(DISMISSED_TAG_KEY);
  } catch {
    return null;
  }
}

export function dismissUpdateTag(tag: string): void {
  try {
    window.localStorage.setItem(DISMISSED_TAG_KEY, tag);
  } catch {}
}

export function clearDismissedTag(): void {
  try {
    window.localStorage.removeItem(DISMISSED_TAG_KEY);
  } catch {}
}

export function compareVersions(installedVersion: string, releaseTag: string): number | null {
  const installed = INSTALLED_VERSION_PATTERN.exec(installedVersion);
  const release = RELEASE_TAG_PATTERN.exec(releaseTag);
  if (!installed || !release) return null;
  for (let index = 1; index <= 3; index++) {
    const releasePart = BigInt(release[index]);
    const installedPart = BigInt(installed[index]);
    if (releasePart !== installedPart) return releasePart > installedPart ? 1 : -1;
  }
  return 0;
}

export function isSafeGithubReleaseUrl(value: unknown, tag: string): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "github.com" &&
      url.port === "" &&
      url.username === "" &&
      url.password === "" &&
      url.search === "" &&
      url.hash === "" &&
      url.pathname === `/${GITHUB_REPOSITORY}/releases/tag/${tag}`
    );
  } catch {
    return false;
  }
}

export function detectUpdatePlatform(userAgent: string | undefined): UpdatePlatform | null {
  if (!userAgent) return null;
  if (/Windows/i.test(userAgent)) return "windows";
  if (/Macintosh|Mac OS X/i.test(userAgent)) return "macos";
  if (/Linux|X11/i.test(userAgent) && !/Android/i.test(userAgent)) return "linux";
  return null;
}

export function installerAssetName(tag: string, platform: UpdatePlatform): string {
  return `volo-ai_${tag}${INSTALLER_SUFFIXES[platform]}`;
}

export function isSafeGithubDownloadUrl(value: unknown, tag: string, name: string): boolean {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "github.com" &&
      url.port === "" &&
      url.username === "" &&
      url.password === "" &&
      url.search === "" &&
      url.hash === "" &&
      url.pathname === `/${GITHUB_REPOSITORY}/releases/download/${tag}/${name}`
    );
  } catch {
    return false;
  }
}

export function pickInstallerUrl(
  assets: unknown,
  tag: string,
  platform: UpdatePlatform | null,
): string | null {
  if (platform === null || !Array.isArray(assets)) return null;
  const name = installerAssetName(tag, platform);
  for (const asset of assets) {
    if (!isRecord(asset) || asset.name !== name || asset.state !== "uploaded") continue;
    const url = asset.browser_download_url;
    if (typeof url === "string" && isSafeGithubDownloadUrl(url, tag, name)) return url;
  }
  return null;
}

export function parseLatestRelease(
  value: unknown,
  platform: UpdatePlatform | null = null,
): LatestRelease | null {
  if (!isRecord(value)) return null;
  const tag = value.tag_name;
  if (
    typeof tag !== "string" ||
    !RELEASE_TAG_PATTERN.test(tag) ||
    value.draft !== false ||
    value.prerelease !== false ||
    !isSafeGithubReleaseUrl(value.html_url, tag)
  ) {
    return null;
  }
  return { tag, url: value.html_url, downloadUrl: pickInstallerUrl(value.assets, tag, platform) };
}

export async function checkLatestRelease(
  installedVersion: string | null,
  platform: UpdatePlatform | null = detectUpdatePlatform(globalThis.navigator?.userAgent),
): Promise<UpdateCheckResult> {
  if (installedVersion === null || !INSTALLED_VERSION_PATTERN.test(installedVersion)) {
    return { kind: "unavailable" };
  }
  try {
    const response = await fetch(RELEASES_API, {
      headers: { accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return { kind: "unavailable" };
    const release = parseLatestRelease(await response.json(), platform);
    if (!release) return { kind: "unavailable" };
    return compareVersions(installedVersion, release.tag) === 1
      ? { kind: "available", platform, ...release }
      : { kind: "current" };
  } catch {
    return { kind: "unavailable" };
  }
}
