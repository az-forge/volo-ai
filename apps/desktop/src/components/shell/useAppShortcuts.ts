import * as React from "react";
import { APP_VIEWS, type AppView } from "@/lib/app-view";

function useAppShortcuts({
  enabled,
  onNavigate,
  onRender,
  onOpenPalette,
}: {
  enabled: boolean;
  onNavigate: (view: AppView) => void;
  onRender: () => void;
  onOpenPalette: () => void;
}) {
  React.useEffect(() => {
    if (!enabled) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) {
        return;
      }
      if (document.querySelector('[role="dialog"][data-open], [role="alertdialog"][data-open]')) {
        return;
      }
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;

      if (event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenPalette();
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        onRender();
        return;
      }
      const index = Number(event.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < APP_VIEWS.length) {
        event.preventDefault();
        onNavigate(APP_VIEWS[index]);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, onNavigate, onRender, onOpenPalette]);
}

export { useAppShortcuts };
