import * as React from "react";
import { Collapsible as CollapsiblePrimitive } from "@base-ui/react/collapsible";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

function Disclosure({
  title,
  children,
  defaultOpen = false,
  actions,
  className,
}: {
  title: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <CollapsiblePrimitive.Root
      defaultOpen={defaultOpen}
      className={cn("group rounded-xl border border-(--border) bg-(--surface-muted)", className)}
    >
      <div className="flex items-center justify-between gap-2 pr-2">
        <CollapsiblePrimitive.Trigger className="group/trigger flex min-w-0 flex-1 items-center justify-between gap-3 px-3.5 py-3 text-left text-sm font-semibold text-(--foreground) outline-none focus-visible:ring-2 focus-visible:ring-(--ring)">
          <span className="min-w-0">{title}</span>
          <ChevronRight className="size-4 shrink-0 text-(--muted-foreground) transition-transform duration-200 group-data-[panel-open]/trigger:rotate-90" />
        </CollapsiblePrimitive.Trigger>
        {actions}
      </div>
      <CollapsiblePrimitive.Panel className="border-t border-(--border) px-3.5 pb-3.5 pt-3">
        {children}
      </CollapsiblePrimitive.Panel>
    </CollapsiblePrimitive.Root>
  );
}

export { Disclosure };
