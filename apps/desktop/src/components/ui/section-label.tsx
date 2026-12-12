import * as React from "react";
import { cn } from "@/lib/utils";

function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "font-mono text-[9.5px] font-semibold uppercase tracking-[0.15em] text-(--muted-foreground)",
        className,
      )}
    >
      {children}
    </p>
  );
}

export { SectionLabel };
