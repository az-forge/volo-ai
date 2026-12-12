import { ArrowUpRight, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { UiCopy } from "@/lib/i18n";

function UpdateBanner({
  copy,
  tag,
  onOpenRelease,
  onDismiss,
}: {
  copy: UiCopy;
  tag: string;
  onOpenRelease: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-(--border) bg-(--surface) px-4 py-3 shadow-(--inset-highlight)"
    >
      <Sparkles className="size-5 shrink-0 text-(--accent)" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{copy.updateBannerTitle(tag)}</p>
        <p className="text-xs leading-5 text-(--muted-foreground)">
          {copy.updateBannerDescription}
        </p>
      </div>
      <Button size="sm" onClick={onOpenRelease}>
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
