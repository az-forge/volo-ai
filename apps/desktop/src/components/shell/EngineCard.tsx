import { Progress } from "@/components/ui/progress";
import type { UiCopy } from "@/lib/i18n";
import type { Language, ProviderId } from "@/lib/sidecar";
import type { ShellEngine } from "./types";

function EngineCard({
  copy,
  engine,
  provider,
  language,
}: {
  copy: UiCopy;
  engine: ShellEngine;
  provider: ProviderId;
  language: Language;
}) {
  const ready = engine.online && engine.modelReady;
  return (
    <div className="rounded-xl border border-(--border) bg-(--surface) p-3 shadow-(--inset-highlight)">
      <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.15em] text-(--muted-foreground)">
        {copy.engine}
      </p>
      <div className="mt-2 flex items-center gap-2 text-xs font-semibold text-(--foreground)">
        <span
          aria-hidden="true"
          className={`size-[7px] shrink-0 rounded-full ${
            ready ? "bg-(--success)" : "bg-(--destructive)"
          }`}
          style={
            ready
              ? {
                  boxShadow:
                    "0 0 0 3px color-mix(in oklab, var(--success) 14%, transparent), 0 0 10px color-mix(in oklab, var(--success) 45%, transparent)",
                }
              : undefined
          }
        />
        {ready ? copy.offlineEngine : copy.engineUnavailable}
      </div>
      <p className="mt-1.5 truncate font-mono text-[9px] uppercase tracking-[0.1em] text-(--muted-foreground)">
        {language.toUpperCase()} · {provider.toUpperCase()} · {engine.device.toUpperCase()}
      </p>
      {engine.download && (
        <div className="mt-2.5">
          <div className="flex items-baseline justify-between gap-2 text-[10px] text-(--muted-foreground)">
            <span className="truncate">{engine.download.label}</span>
            {engine.download.detail && (
              <span className="shrink-0 font-mono tabular-nums">{engine.download.detail}</span>
            )}
          </div>
          <Progress className="mt-1" value={Math.round((engine.download.progress ?? 0) * 100)} />
        </div>
      )}
    </div>
  );
}

export { EngineCard };
