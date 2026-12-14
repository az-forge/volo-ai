import * as React from "react";
import { MotionConfig } from "motion/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { AppView } from "@/lib/app-view";
import type { UiCopy } from "@/lib/i18n";
import type { Language, ProviderId } from "@/lib/sidecar";
import type { ThemeMode } from "@/lib/theme";
import { CommandPalette } from "./CommandPalette";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { useAppShortcuts } from "./useAppShortcuts";
import type { ShellEngine, ShellUpdate } from "./types";

function AppShell({
  view,
  onNavigate,
  onRender,
  onExport,
  onCheckUpdates,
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
  shortcutsEnabled = true,
  bottomBar,
  children,
}: {
  view: AppView;
  onNavigate: (view: AppView) => void;
  onRender: () => void;
  onExport: () => void;
  onCheckUpdates: () => void;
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
  shortcutsEnabled?: boolean;
  bottomBar?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const paletteReturnFocus = React.useRef<HTMLElement | null>(null);

  const openPalette = React.useCallback(() => {
    paletteReturnFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPaletteOpen(true);
  }, []);

  const handlePaletteOpenChange = React.useCallback((open: boolean) => {
    setPaletteOpen(open);
    if (open) return;
    window.requestAnimationFrame(() => {
      const target =
        paletteReturnFocus.current && paletteReturnFocus.current !== document.body
          ? paletteReturnFocus.current
          : document.querySelector<HTMLElement>("[data-command-trigger]");
      target?.focus();
    });
  }, []);

  const cycleTheme = React.useCallback(() => {
    const next: ThemeMode = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
    onThemeChange(next);
  }, [theme, onThemeChange]);

  useAppShortcuts({
    enabled: shortcutsEnabled && !paletteOpen,
    onNavigate,
    onRender: () => {
      if (view === "workspace") onRender();
    },
    onOpenPalette: openPalette,
  });

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider>
        <div className="flex h-screen overflow-hidden bg-(--background) text-(--foreground)">
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:border focus:border-(--border-strong) focus:bg-(--surface) focus:px-3 focus:py-2 focus:text-sm focus:text-(--foreground) focus:shadow-(--shadow-raised)"
          >
            {copy.skipToContent}
          </a>
          <Sidebar
            view={view}
            onNavigate={onNavigate}
            copy={copy}
            theme={theme}
            onThemeChange={onThemeChange}
            engine={engine}
            provider={provider}
            language={language}
            update={update}
            onInstallUpdate={onInstallUpdate}
            onDownloadUpdate={onDownloadUpdate}
            onOpenUpdateRelease={onOpenUpdateRelease}
            onSupport={onSupport}
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <TopBar
              view={view}
              copy={copy}
              engine={engine}
              provider={provider}
              onOpenPalette={openPalette}
            />
            <main
              id="main-content"
              tabIndex={-1}
              className="min-h-0 flex-1 overflow-auto outline-none"
            >
              <div className="mx-auto w-full max-w-[1440px] px-5 py-6 sm:px-8 sm:py-8 lg:px-10">
                {children}
              </div>
            </main>
            {bottomBar}
          </div>
          <CommandPalette
            open={paletteOpen}
            onOpenChange={handlePaletteOpenChange}
            copy={copy}
            onNavigate={onNavigate}
            onRender={onRender}
            onExport={onExport}
            onToggleTheme={cycleTheme}
            onCheckUpdates={onCheckUpdates}
          />
        </div>
      </TooltipProvider>
    </MotionConfig>
  );
}

export { AppShell };
