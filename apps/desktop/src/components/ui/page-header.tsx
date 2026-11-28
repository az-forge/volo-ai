import * as React from "react";
import { cn } from "@/lib/utils";

function PageHeader({
  eyebrow,
  title,
  description,
  action,
  className,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn("mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4", className)}
    >
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-mono text-[9.5px] font-semibold uppercase tracking-[0.18em] text-(--accent)">
          <span className="h-px w-3.5 bg-(--accent)" aria-hidden="true" />
          {eyebrow}
        </p>
        <h1 className="mt-2 text-[31px] font-semibold leading-[1.08] tracking-[-0.035em] text-(--foreground) sm:text-[34px]">
          {title}
        </h1>
        {description && (
          <p className="mt-2.5 max-w-2xl text-[13.5px] leading-6 text-(--secondary-foreground)">
            {description}
          </p>
        )}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </header>
  );
}

export { PageHeader };
