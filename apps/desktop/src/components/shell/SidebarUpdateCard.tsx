import { ArrowUpRight, Download, LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { UiCopy } from "@/lib/i18n";
import type { ShellUpdate } from "./types";

// A sidebar card that stays visible while a newer release is available, even
// after the banner above the content is dismissed, so a person can always find
// the update and start it from the same place.
function SidebarUpdateCard({
  copy,
  update,
  onInstall,
  onDownload,
  onOpenRelease,
}: {
  copy: UiCopy;
  update: ShellUpdate;
  onInstall: () => void;
  onDownload: () => void;
  onOpenRelease: () => void;
}) {
  const { tag, installPhase, canDownload, downloadStarted } = update;
  const busy =
    installPhase.kind === "checking" ||
    installPhase.kind === "downloading" ||
    installPhase.kind === "installing";

  let title = copy.updateSidebarTitle(tag);
  if (installPhase.kind === "checking" || installPhase.kind === "downloading") {
    title =
      installPhase.kind === "downloading" && installPhase.percent !== null
        ? copy.updateDownloadingPercent(tag, installPhase.percent)
        : copy.updateDownloading(tag);
  } else if (installPhase.kind === "installing") {
    title = copy.updateInstalling(tag);
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-3 rounded-xl border border-(--accent-border) bg-(--surface) p-3 shadow-(--inset-highlight)"
    >
      <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.15em] text-(--accent)">
        {copy.updateSidebarLabel}
      </p>
      <div className="mt-2 flex items-center gap-2 text-xs font-semibold text-(--foreground)">
        {busy ? (
          <LoaderCircle className="size-3.5 shrink-0 animate-spin text-(--accent)" />
        ) : (
          <span aria-hidden="true" className="size-[7px] shrink-0 rounded-full bg-(--accent)" />
        )}
        <span className="min-w-0 truncate">{title}</span>
      </div>
      {installPhase.kind === "downloading" && installPhase.percent !== null && (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-(--border)">
          <div
            className="h-full rounded-full bg-(--accent) transition-[width]"
            style={{ width: `${installPhase.percent}%` }}
          />
        </div>
      )}
      {installPhase.kind === "idle" && (
        <Button size="sm" className="mt-2.5 w-full" onClick={onInstall}>
          <RefreshCw className="size-4" />
          {copy.updateInstallNow}
        </Button>
      )}
      {installPhase.kind === "manual" && canDownload && (
        <Button
          size="sm"
          variant={downloadStarted ? "secondary" : "default"}
          className="mt-2.5 w-full"
          onClick={onDownload}
        >
          <Download className="size-4" />
          <span className="truncate">
            {downloadStarted ? copy.updateDownloadAgain : copy.updateDownload(tag)}
          </span>
        </Button>
      )}
      {installPhase.kind === "manual" && !canDownload && (
        <Button size="sm" className="mt-2.5 w-full" onClick={onOpenRelease}>
          <ArrowUpRight className="size-4" />
          {copy.updateViewRelease}
        </Button>
      )}
    </div>
  );
}

export { SidebarUpdateCard };
