import {
  AudioLines,
  Captions,
  Download,
  Heart,
  History,
  Library,
  Logs,
  Settings2,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import type { AppView } from "@/lib/app-view";
import type { UiCopy } from "@/lib/i18n";
import type { Language, ProviderId } from "@/lib/sidecar";
import type { ThemeMode } from "@/lib/theme";
import { shortcutLabel } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { EngineCard } from "./EngineCard";
import { SidebarUpdateCard } from "./SidebarUpdateCard";
import { ThemeSwitch } from "./ThemeSwitch";
import type { ShellEngine, ShellUpdate } from "./types";

type NavEntry = [AppView, string, LucideIcon, string];

function navEntries(copy: UiCopy): NavEntry[] {
  return [
    ["workspace", copy.synthesize, AudioLines, "1"],
    ["transcribe", copy.transcribe, Captions, "2"],
    ["profiles", copy.voiceProfiles, Library, "3"],
    ["history", copy.audioHistory, History, "4"],
    ["settings", copy.settings, Settings2, "5"],
    ["logs", copy.logs, Logs, "6"],
  ];
}

function Brand({ copy }: { copy: UiCopy }) {
  return (
    <div className="flex items-center gap-3 px-2">
      <div
        className="grid size-10 shrink-0 place-items-center rounded-xl text-primary-foreground shadow-(--shadow-raised)"
        style={{
          background:
            "radial-gradient(120% 120% at 30% 15%, color-mix(in oklab, var(--accent) 88%, white), var(--accent) 46%, var(--accent-solid-hover))",
        }}
      >
        <AudioLines className="size-5" />
      </div>
      <div className="min-w-0">
        <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.18em] text-(--muted-foreground)">
          VOLO AI
        </p>
        <p className="mt-0.5 line-clamp-2 text-[13.5px] leading-tight font-semibold text-(--foreground)">
          {copy.localVoiceStudio}
        </p>
      </div>
    </div>
  );
}

function Sidebar({
  view,
  onNavigate,
  copy,
  theme,
  onThemeChange,
  engine,
  provider,
  language,
  update,
  onInstallUpdate,
  onDownloadUpdate,
  onOpenUpdateRelease,
  onSupport,
}: {
  view: AppView;
  onNavigate: (view: AppView) => void;
  copy: UiCopy;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  engine: ShellEngine;
  provider: ProviderId;
  language: Language;
  update: ShellUpdate | null;
  onInstallUpdate: () => void;
  onDownloadUpdate: () => void;
  onOpenUpdateRelease: () => void;
  onSupport: () => void;
}) {
  const entries = navEntries(copy);
  const workspaceEntries = entries.slice(0, 4);
  const systemEntries = entries.slice(4);
  const ready = engine.online && engine.modelReady;

  return (
    <>
      <aside className="hidden w-[248px] shrink-0 flex-col overflow-y-auto border-r border-(--border) bg-(--surface-elevated) px-3.5 py-5 min-[1100px]:flex">
        <div className="pb-7">
          <Brand copy={copy} />
        </div>

        <nav aria-label={copy.workspace} className="space-y-1">
          <p className="mb-2 px-2.5 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-(--muted-foreground)">
            {copy.workspace}
          </p>
          {workspaceEntries.map(([item, label, Icon, shortcut]) => (
            <Button
              key={item}
              variant="navigation"
              size="default"
              onClick={() => onNavigate(item)}
              aria-current={view === item ? "page" : undefined}
              className="group/nav relative w-full justify-start gap-3 rounded-xl px-3 py-2.5 text-left font-medium aria-[current=page]:font-semibold"
            >
              {view === item && (
                <span
                  aria-hidden="true"
                  className="absolute -left-3.5 top-2 bottom-2 w-0.5 rounded-full bg-(--accent)"
                />
              )}
              <Icon data-icon="inline-start" />
              <span className="truncate">{label}</span>
              <span className="ml-auto font-mono text-[9px] text-(--muted-foreground) opacity-0 transition-opacity group-hover/nav:opacity-100 group-focus-visible/nav:opacity-100">
                {shortcutLabel(shortcut)}
              </span>
            </Button>
          ))}
        </nav>

        <nav aria-label={copy.system} className="mt-6 space-y-1">
          <p className="mb-2 px-2.5 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-(--muted-foreground)">
            {copy.system}
          </p>
          {systemEntries.map(([item, label, Icon, shortcut]) => (
            <Button
              key={item}
              variant="navigation"
              size="default"
              onClick={() => onNavigate(item)}
              aria-current={view === item ? "page" : undefined}
              className="group/nav relative w-full justify-start gap-3 rounded-xl px-3 py-2.5 text-left font-medium aria-[current=page]:font-semibold"
            >
              {view === item && (
                <span
                  aria-hidden="true"
                  className="absolute -left-3.5 top-2 bottom-2 w-0.5 rounded-full bg-(--accent)"
                />
              )}
              <Icon data-icon="inline-start" />
              <span className="truncate">{label}</span>
              <span className="ml-auto font-mono text-[9px] text-(--muted-foreground) opacity-0 transition-opacity group-hover/nav:opacity-100 group-focus-visible/nav:opacity-100">
                {shortcutLabel(shortcut)}
              </span>
            </Button>
          ))}
        </nav>

        <div className="mt-auto border-t border-(--border) pt-4">
          {update && (
            <SidebarUpdateCard
              copy={copy}
              update={update}
              onInstall={onInstallUpdate}
              onDownload={onDownloadUpdate}
              onOpenRelease={onOpenUpdateRelease}
            />
          )}
          <EngineCard copy={copy} engine={engine} provider={provider} language={language} />
          <div className="mt-3 flex items-center justify-between px-1">
            <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.15em] text-(--muted-foreground)">
              {copy.theme}
            </span>
            <ThemeSwitch theme={theme} onChange={onThemeChange} copy={copy} compact />
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onSupport}
            className="mt-2 w-full justify-start gap-2 text-(--muted-foreground) hover:text-(--foreground)"
          >
            <Heart className="size-3.5 text-pink-500" />
            {copy.supportOnKofi}
          </Button>
        </div>
      </aside>

      <aside className="flex w-[72px] shrink-0 flex-col items-center border-r border-(--border) bg-(--surface-elevated) px-2 py-4 min-[1100px]:hidden">
        <div
          className="grid size-9 place-items-center rounded-xl text-primary-foreground"
          style={{
            background:
              "radial-gradient(120% 120% at 30% 15%, color-mix(in oklab, var(--accent) 88%, white), var(--accent) 46%, var(--accent-solid-hover))",
          }}
        >
          <AudioLines className="size-[18px]" />
        </div>
        <nav aria-label={copy.workspace} className="mt-5 flex flex-col items-center gap-1">
          {entries.map(([item, label, Icon]) => (
            <Tooltip key={item} label={label} side="right">
              <Button
                variant={view === item ? "secondary" : "ghost"}
                size="icon"
                onClick={() => onNavigate(item)}
                aria-current={view === item ? "page" : undefined}
                aria-label={label}
                className={cn(
                  "size-10 rounded-xl",
                  view === item && "border-(--accent-border) text-(--accent)",
                )}
              >
                <Icon />
              </Button>
            </Tooltip>
          ))}
        </nav>
        <div className="mt-auto flex flex-col items-center gap-2">
          {update && (
            <Tooltip label={copy.updateSidebarTitle(update.tag)} side="right">
              <Button
                variant="secondary"
                size="icon"
                onClick={
                  update.installPhase.kind === "manual"
                    ? update.canDownload
                      ? onDownloadUpdate
                      : onOpenUpdateRelease
                    : onInstallUpdate
                }
                aria-label={copy.updateSidebarTitle(update.tag)}
                className="size-10 rounded-xl border-(--accent-border) text-(--accent)"
              >
                <Download />
              </Button>
            </Tooltip>
          )}
          <Tooltip label={copy.supportOnKofi} side="right">
            <Button
              variant="ghost"
              size="icon"
              onClick={onSupport}
              aria-label={copy.supportOnKofi}
              className="size-10 rounded-xl"
            >
              <Heart className="text-pink-500" />
            </Button>
          </Tooltip>
          <Tooltip label={ready ? copy.offlineEngine : copy.engineUnavailable} side="right">
            <span
              aria-hidden="true"
              className={cn(
                "block size-2 rounded-full",
                ready ? "bg-(--success)" : "bg-(--destructive)",
              )}
            />
          </Tooltip>
        </div>
      </aside>
    </>
  );
}

export { Sidebar };
