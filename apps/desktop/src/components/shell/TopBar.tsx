import { ChevronRight, Search } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";
import type { AppView } from "@/lib/app-view";
import type { UiCopy } from "@/lib/i18n";
import type { ProviderId } from "@/lib/sidecar";
import { cn } from "@/lib/utils";
import { shortcutLabel } from "@/lib/platform";
import type { ShellEngine } from "./types";

function viewLabel(view: AppView, copy: UiCopy): string {
  switch (view) {
    case "workspace":
      return copy.synthesize;
    case "transcribe":
      return copy.transcribe;
    case "profiles":
      return copy.voiceProfiles;
    case "history":
      return copy.audioHistory;
    case "settings":
      return copy.settings;
    case "logs":
      return copy.logs;
  }
}

function TopBar({
  view,
  copy,
  engine,
  provider,
  onOpenPalette,
}: {
  view: AppView;
  copy: UiCopy;
  engine: ShellEngine;
  provider: ProviderId;
  onOpenPalette: () => void;
}) {
  return (
    <header className="flex h-[54px] shrink-0 items-center gap-3 border-b border-(--border) bg-(--surface-elevated) px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-2 font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] text-(--muted-foreground)">
        <span>{copy.studio}</span>
        <ChevronRight className="size-3 opacity-50" aria-hidden="true" />
        <b className="truncate font-medium text-(--secondary-foreground)">
          {viewLabel(view, copy)}
        </b>
      </div>

      <button
        type="button"
        onClick={onOpenPalette}
        className="ml-auto flex h-8 w-[248px] max-w-[38vw] items-center gap-2 rounded-lg border border-(--border) bg-(--surface) px-2.5 text-left text-xs text-(--muted-foreground) shadow-(--inset-highlight) transition-colors hover:border-(--border-strong) hover:text-(--secondary-foreground) focus-visible:border-(--ring) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)/50"
        aria-label={copy.commandPalette}
        data-command-trigger
      >
        <Search className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{copy.searchOrJump}</span>
        <Kbd className="ml-auto shrink-0">{shortcutLabel("K")}</Kbd>
      </button>

      <span
        className={cn(
          "hidden h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 font-mono text-[9px] uppercase tracking-[0.1em] sm:inline-flex",
          engine.providerReady
            ? "border-(--success-border) bg-(--success-surface) text-(--success)"
            : "border-(--border) bg-(--surface) text-(--muted-foreground)",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 rounded-full",
            engine.providerReady ? "bg-(--success)" : "bg-(--muted-foreground)",
          )}
        />
        {provider.toUpperCase()} · {engine.providerReady ? copy.ready : copy.unavailable}
      </span>
    </header>
  );
}

export { TopBar };
