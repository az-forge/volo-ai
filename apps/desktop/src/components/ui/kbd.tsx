import * as React from "react";
import { cn } from "@/lib/utils";

function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] border border-(--border) border-b-(--border-strong) bg-(--surface-muted) px-1.5 font-mono text-[9.5px] leading-none text-(--secondary-foreground) shadow-[0_1px_0_var(--border-strong)]",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

export { Kbd };
