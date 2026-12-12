import { LoaderCircle, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import type { UiCopy } from "@/lib/i18n";
import { shortcutLabel } from "@/lib/platform";
import { cn } from "@/lib/utils";

function TransportBar({
  estimate,
  takeSummary,
  chips,
  busy,
  disabled,
  disabledReason,
  onRender,
  copy,
}: {
  estimate: string;
  takeSummary: string;
  chips: string[];
  busy: boolean;
  disabled?: boolean;
  disabledReason?: string;
  onRender: () => void;
  copy: UiCopy;
}) {
  return (
    <footer className="flex h-[68px] shrink-0 items-center gap-4 border-t border-(--border) bg-(--surface-elevated) px-5 sm:px-8 lg:px-10">
      <div className="flex items-center gap-3">
        <div>
          <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-(--muted-foreground)">
            {copy.estimatedDuration}
          </p>
          <p className="mt-1 font-mono text-[11px] text-(--secondary-foreground) tabular-nums">
            {estimate}
          </p>
        </div>
        <div className="h-6 w-px bg-(--border)" aria-hidden="true" />
        <div>
          <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-(--muted-foreground)">
            {copy.take}
          </p>
          <p className="mt-1 font-mono text-[11px] text-(--secondary-foreground) tabular-nums">
            {takeSummary}
          </p>
        </div>
      </div>

      <div className="ml-auto hidden items-center gap-2 md:flex">
        {chips.map((chip) => (
          <span
            key={chip}
            className="inline-flex h-6 items-center rounded-md border border-(--border) bg-(--surface) px-2 font-mono text-[9px] uppercase tracking-[0.08em] text-(--muted-foreground)"
          >
            {chip}
          </span>
        ))}
      </div>

      {disabled && disabledReason && (
        <span className="hidden font-mono text-[9px] uppercase tracking-[0.08em] text-(--destructive) sm:inline">
          {disabledReason}
        </span>
      )}

      <Button
        size="lg"
        onClick={onRender}
        disabled={busy || disabled}
        title={disabledReason}
        className={cn("gap-2", disabled && "opacity-60")}
      >
        {busy ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : (
          <Play className="size-4 fill-current" />
        )}
        {busy ? copy.rendering : copy.renderSpeech}
        <Kbd className="ml-1 border-white/20 bg-white/10 text-white/80">{shortcutLabel("↵")}</Kbd>
      </Button>
    </footer>
  );
}

export { TransportBar };
