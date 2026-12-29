import { cn } from "@/lib/utils";

function Metric({
  label,
  value,
  tone,
  size = "lg",
  className,
}: {
  label: string;
  value: string;
  tone?: "default" | "success" | "destructive" | "accent";
  /** "sm" for dense detail grids, such as long model ids. */
  size?: "lg" | "sm";
  className?: string;
}) {
  const toneClass =
    tone === "success"
      ? "text-(--success)"
      : tone === "destructive"
        ? "text-(--destructive)"
        : tone === "accent"
          ? "text-(--accent)"
          : "text-(--foreground)";
  return (
    <div className={cn("min-w-0", className)}>
      <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-(--muted-foreground)">
        {label}
      </p>
      <p
        title={value}
        className={cn(
          "mt-1.5 truncate font-semibold leading-tight tabular-nums",
          size === "sm" ? "text-sm" : "text-xl tracking-[-0.03em]",
          toneClass,
        )}
      >
        {value}
      </p>
    </div>
  );
}

export { Metric };
