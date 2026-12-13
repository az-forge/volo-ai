import { ArrowUpRight, Download, LoaderCircle, RefreshCw, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { UpdateInstallPhase } from "@/lib/app-updater";
import type { UiCopy } from "@/lib/i18n";
import type { UpdatePlatform } from "@/lib/update-check";

function UpdateBanner({
  copy,
  tag,
  platform,
  canDownload,
  downloadStarted,
  installPhase,
  onInstall,
  onDownload,
  onOpenRelease,
  onDismiss,
}: {
  copy: UiCopy;
  tag: string;
  platform: UpdatePlatform | null;
  canDownload: boolean;
  downloadStarted: boolean;
  installPhase: UpdateInstallPhase;
  onInstall: () => void;
  onDownload: () => void;
  onOpenRelease: () => void;
  onDismiss: () => void;
}) {
  const busy =
    installPhase.kind === "checking" ||
    installPhase.kind === "downloading" ||
    installPhase.kind === "installing";
  const manual = installPhase.kind === "manual";

  let title = copy.updateBannerTitle(tag);
  let description = copy.updateBannerDescription;
  if (installPhase.kind === "checking" || installPhase.kind === "downloading") {
    title =
      installPhase.kind === "downloading" && installPhase.percent !== null
        ? copy.updateDownloadingPercent(tag, installPhase.percent)
        : copy.updateDownloading(tag);
    description = copy.updateKeepOpen;
  } else if (installPhase.kind === "installing") {
    title = copy.updateInstalling(tag);
    description = copy.updateReopening;
  } else if (manual && downloadStarted) {
    title = copy.updateDownloadStartedTitle(tag);
    description = copy.updateReinstallSteps(platform);
  } else if (manual) {
    description =
      installPhase.reason === "failed" ? copy.updateInstallFailed : copy.updateManualOnly;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-(--border) bg-(--surface) px-4 py-3 shadow-(--inset-highlight)"
    >
      {busy ? (
        <LoaderCircle className="size-5 shrink-0 animate-spin text-(--accent)" />
      ) : (
        <Sparkles className="size-5 shrink-0 text-(--accent)" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs leading-5 text-(--muted-foreground)">{description}</p>
        {installPhase.kind === "downloading" && installPhase.percent !== null && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-(--border)">
            <div
              className="h-full rounded-full bg-(--accent) transition-[width]"
              style={{ width: `${installPhase.percent}%` }}
            />
          </div>
        )}
      </div>
      {installPhase.kind === "idle" && (
        <Button size="sm" onClick={onInstall}>
          <RefreshCw className="size-4" />
          {copy.updateInstallNow}
        </Button>
      )}
      {manual && canDownload && (
        <Button size="sm" variant={downloadStarted ? "secondary" : "default"} onClick={onDownload}>
          <Download className="size-4" />
          {downloadStarted ? copy.updateDownloadAgain : copy.updateDownload(tag)}
        </Button>
      )}
      {!busy && (
        <Button
          size="sm"
          variant={manual && !canDownload ? "default" : "ghost"}
          onClick={onOpenRelease}
        >
          <ArrowUpRight className="size-4" />
          {copy.updateViewRelease}
        </Button>
      )}
      {!busy && (
        <Button size="icon-sm" variant="ghost" onClick={onDismiss} aria-label={copy.updateDismiss}>
          <X className="size-4" />
        </Button>
      )}
    </div>
  );
}

export { UpdateBanner };
