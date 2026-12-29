import type { UpdateInstallPhase } from "@/lib/app-updater";

export type ShellEngine = {
  online: boolean;
  modelReady: boolean;
  providerReady: boolean;
  device: string;
  /** A model download that is running, shown under the engine status. */
  download?: { label: string; progress: number | null; detail: string | null } | null;
};

export type ShellUpdate = {
  tag: string;
  installPhase: UpdateInstallPhase;
  canDownload: boolean;
  downloadStarted: boolean;
};
