import { cn } from "@/lib/utils";

function Metric({
  label,
  value,
  tone,
  className,
}: {
  label: string;
  value: string;
  tone?: "default" | "success" | "destructive" | "accent";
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
          "mt-1.5 truncate text-xl font-semibold leading-tight tracking-[-0.03em] tabular-nums",
          toneClass,
        )}
      >
        {value}
      </p>
    </div>
  );
}

export { Metric };
