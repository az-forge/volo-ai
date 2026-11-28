import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-(--border-strong) bg-(--surface-muted) px-6 py-12 text-center",
        className,
      )}
    >
      <div className="grid size-12 place-items-center rounded-2xl bg-(--accent-soft) text-(--accent)">
        <Icon className="size-5" />
      </div>
      <h3 className="mt-4 text-sm font-semibold text-(--foreground)">{title}</h3>
      {description && (
        <p className="mt-2 max-w-md text-sm leading-6 text-(--muted-foreground)">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export { EmptyState };
