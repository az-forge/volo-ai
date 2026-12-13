import { ArrowUpRight, Download, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { UiCopy } from "@/lib/i18n";
import type { UpdatePlatform } from "@/lib/update-check";

function UpdateBanner({
  copy,
  tag,
  platform,
  canDownload,
  downloadStarted,
  onDownload,
  onOpenRelease,
  onDismiss,
}: {
  copy: UiCopy;
  tag: string;
  platform: UpdatePlatform | null;
  canDownload: boolean;
  downloadStarted: boolean;
  onDownload: () => void;
  onOpenRelease: () => void;
  onDismiss: () => void;
}) {
  const description = downloadStarted
    ? copy.updateReinstallSteps(platform)
    : canDownload
      ? copy.updateBannerDescription
      : copy.updateBannerReleaseOnly;
  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-(--border) bg-(--surface) px-4 py-3 shadow-(--inset-highlight)"
    >
      <Sparkles className="size-5 shrink-0 text-(--accent)" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {downloadStarted ? copy.updateDownloadStartedTitle(tag) : copy.updateBannerTitle(tag)}
        </p>
        <p className="text-xs leading-5 text-(--muted-foreground)">{description}</p>
      </div>
      {canDownload && (
        <Button size="sm" variant={downloadStarted ? "secondary" : "default"} onClick={onDownload}>
          <Download className="size-4" />
          {downloadStarted ? copy.updateDownloadAgain : copy.updateDownload(tag)}
        </Button>
      )}
      <Button size="sm" variant={canDownload ? "ghost" : "default"} onClick={onOpenRelease}>
        <ArrowUpRight className="size-4" />
        {copy.updateViewRelease}
      </Button>
      <Button size="icon-sm" variant="ghost" onClick={onDismiss} aria-label={copy.updateDismiss}>
        <X className="size-4" />
      </Button>
    </div>
  );
}

export { UpdateBanner };
