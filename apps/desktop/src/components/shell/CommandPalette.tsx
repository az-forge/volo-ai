import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import {
  AudioLines,
  Captions,
  Download,
  History,
  Library,
  Logs,
  Moon,
  Play,
  RefreshCw,
  Search,
  Settings2,
  type LucideIcon,
} from "lucide-react";
import { Kbd } from "@/components/ui/kbd";
import type { AppView } from "@/lib/app-view";
import { shortcutLabel } from "@/lib/platform";
import type { UiCopy } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type PaletteItem = {
  id: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  group: "navigate" | "actions";
  run: () => void;
};

function CommandPalette({
  open,
  onOpenChange,
  copy,
  onNavigate,
  onRender,
  onExport,
  onToggleTheme,
  onCheckUpdates,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  copy: UiCopy;
  onNavigate: (view: AppView) => void;
  onRender: () => void;
  onExport: () => void;
  onToggleTheme: () => void;
  onCheckUpdates: () => void;
}) {
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const items = React.useMemo<PaletteItem[]>(
    () => [
      {
        id: "workspace",
        label: copy.synthesize,
        hint: shortcutLabel("1"),
        icon: AudioLines,
        group: "navigate",
        run: () => onNavigate("workspace"),
      },
      {
        id: "transcribe",
        label: copy.transcribe,
        hint: shortcutLabel("2"),
        icon: Captions,
        group: "navigate",
        run: () => onNavigate("transcribe"),
      },
      {
        id: "profiles",
        label: copy.voiceProfiles,
        hint: shortcutLabel("3"),
        icon: Library,
        group: "navigate",
        run: () => onNavigate("profiles"),
      },
      {
        id: "history",
        label: copy.audioHistory,
        hint: shortcutLabel("4"),
        icon: History,
        group: "navigate",
        run: () => onNavigate("history"),
      },
      {
        id: "settings",
        label: copy.settings,
        hint: shortcutLabel("5"),
        icon: Settings2,
        group: "navigate",
        run: () => onNavigate("settings"),
      },
      {
        id: "logs",
        label: copy.logs,
        hint: shortcutLabel("6"),
        icon: Logs,
        group: "navigate",
        run: () => onNavigate("logs"),
      },
      {
        id: "render",
        label: copy.renderCurrentTake,
        hint: shortcutLabel("↵"),
        icon: Play,
        group: "actions",
        run: onRender,
      },
      {
        id: "export",
        label: copy.exportLastTake,
        icon: Download,
        group: "actions",
        run: onExport,
      },
      {
        id: "theme",
        label: copy.toggleTheme,
        icon: Moon,
        group: "actions",
        run: onToggleTheme,
      },
      {
        id: "updates",
        label: copy.checkForUpdates,
        icon: RefreshCw,
        group: "actions",
        run: onCheckUpdates,
      },
    ],
    [copy, onNavigate, onRender, onExport, onToggleTheme, onCheckUpdates],
  );

  const visibleItems = React.useMemo(() => {
    const term = query.trim().toLowerCase();
    return term ? items.filter((item) => item.label.toLowerCase().includes(term)) : items;
  }, [items, query]);

  React.useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  React.useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const groups = [
    {
      key: "navigate" as const,
      label: copy.navigate,
      items: visibleItems.filter((item) => item.group === "navigate"),
    },
    {
      key: "actions" as const,
      label: copy.actions,
      items: visibleItems.filter((item) => item.group === "actions"),
    },
  ].filter((group) => group.items.length > 0);

  const activeItem = visibleItems[activeIndex];

  function select(item: PaletteItem) {
    item.run();
    onOpenChange(false);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (visibleItems.length ? (index + 1) % visibleItems.length : 0));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) =>
        visibleItems.length ? (index - 1 + visibleItems.length) % visibleItems.length : 0,
      );
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (activeItem) select(activeItem);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      onOpenChange(false);
    }
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop
          className="fixed inset-0 z-[100] bg-(--overlay) backdrop-blur-[3px]"
          onClick={() => onOpenChange(false)}
        />
        <DialogPrimitive.Viewport className="fixed inset-0 z-[101] flex items-start justify-center px-5 pt-[12vh]">
          <DialogPrimitive.Popup
            className="w-full max-w-[560px] overflow-hidden rounded-[14px] border border-(--border-strong) bg-(--surface) shadow-(--shadow-modal) outline-none"
            aria-label={copy.commandPalette}
          >
            <DialogPrimitive.Title className="sr-only">{copy.commandPalette}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              {copy.paletteHint}
            </DialogPrimitive.Description>

            <div className="flex items-center gap-2.5 border-b border-(--border) px-3.5 py-3">
              <Search className="size-4 shrink-0 text-(--muted-foreground)" aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={copy.searchOrJump}
                autoComplete="off"
                spellCheck={false}
                role="combobox"
                aria-expanded="true"
                aria-controls="command-list"
                aria-activedescendant={activeItem ? `command-${activeItem.id}` : undefined}
                aria-label={copy.commandPalette}
                className="min-w-0 flex-1 border-0 bg-transparent text-sm text-(--foreground) outline-none placeholder:text-(--muted-foreground)"
              />
              <Kbd>ESC</Kbd>
            </div>

            <div
              id="command-list"
              role="listbox"
              aria-label={copy.commandPalette}
              className="max-h-[330px] overflow-y-auto p-1.5"
            >
              {groups.map((group) => (
                <div key={group.key}>
                  <p className="px-2.5 pb-1 pt-2 font-mono text-[9px] font-semibold uppercase tracking-[0.15em] text-(--muted-foreground)">
                    {group.label}
                  </p>
                  {group.items.map((item) => {
                    const index = visibleItems.indexOf(item);
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        id={`command-${item.id}`}
                        type="button"
                        role="option"
                        aria-selected={index === activeIndex}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => select(item)}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-(--secondary-foreground) outline-none transition-colors",
                          index === activeIndex
                            ? "bg-(--surface-strong) text-(--foreground)"
                            : "hover:bg-(--surface-strong) hover:text-(--foreground)",
                        )}
                      >
                        <Icon
                          className={cn(
                            "size-3.5 shrink-0",
                            index === activeIndex ? "text-(--accent)" : "text-(--muted-foreground)",
                          )}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                        {item.hint && (
                          <span className="ml-auto font-mono text-[9px] text-(--muted-foreground)">
                            {item.hint}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
              {visibleItems.length === 0 && (
                <p className="px-2.5 py-6 text-center text-xs text-(--muted-foreground)">
                  {copy.paletteHint}
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 border-t border-(--border) px-3.5 py-2 font-mono text-[9px] text-(--muted-foreground)">
              <span>{copy.paletteHint}</span>
            </div>
          </DialogPrimitive.Popup>
        </DialogPrimitive.Viewport>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export { CommandPalette };
