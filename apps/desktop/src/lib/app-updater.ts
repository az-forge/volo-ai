import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";

export type UpdateInstallPhase =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "downloading"; percent: number | null }
  | { kind: "installing" }
  | { kind: "manual"; reason: "unsupported" | "failed" };

const CHECK_TIMEOUT_MS = 15_000;

export function downloadPercent(downloaded: number, total: number | null): number | null {
  if (total === null || !Number.isFinite(total) || total <= 0) return null;
  return Math.max(0, Math.min(100, Math.floor((downloaded / total) * 100)));
}

// Downloads, installs and reopens the signed update that the release's
// updater.json names. Returns "unsupported" when this install cannot update
// itself (no signed build for it, such as a .deb or .rpm install), so the
// caller can offer the installer download instead. On Windows the installer
// takes over and reopens the app, so this call never returns there.
export async function installSignedUpdate(
  expectedTag: string,
  onPhase: (phase: UpdateInstallPhase) => void,
  beforeInstall: () => Promise<void>,
): Promise<"unsupported"> {
  onPhase({ kind: "checking" });
  let update;
  try {
    update = await check({ timeout: CHECK_TIMEOUT_MS });
  } catch {
    return "unsupported";
  }
  if (!update || `v${update.version}` !== expectedTag) return "unsupported";

  let downloaded = 0;
  let total: number | null = null;
  onPhase({ kind: "downloading", percent: null });
  await update.download((event) => {
    if (event.event === "Started") {
      total = event.data.contentLength ?? null;
    } else if (event.event === "Progress") {
      downloaded += event.data.chunkLength;
      onPhase({ kind: "downloading", percent: downloadPercent(downloaded, total) });
    }
  });
  onPhase({ kind: "installing" });
  await beforeInstall();
  await update.install();
  await relaunch();
  return "unsupported";
}
