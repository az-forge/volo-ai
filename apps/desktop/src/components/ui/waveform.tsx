import * as React from "react";
import { cn } from "@/lib/utils";

function hashSeed(seed: string): number {
  let value = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    value ^= seed.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function buildValues(seed: string, count: number): number[] {
  let state = hashSeed(seed) || 1;
  return Array.from({ length: count }, (_, index) => {
    state = (state * 16807) % 2147483647;
    const envelope = Math.sin(((index + 1) / count) * Math.PI);
    return 0.18 + envelope * (0.35 + (state / 2147483647) * 0.47);
  });
}

function Waveform({
  values,
  progress = 0,
  label,
  seed = "volo",
  bars = 64,
  className,
  barClassName,
}: {
  values?: number[];
  progress?: number;
  label: string;
  seed?: string;
  bars?: number;
  className?: string;
  barClassName?: string;
}) {
  const data = React.useMemo(() => values ?? buildValues(seed, bars), [values, seed, bars]);
  const clamped = Math.max(0, Math.min(1, progress));
  const activeCount = Math.round(clamped * data.length);
  return (
    <div role="img" aria-label={label} className={cn("flex h-9 items-center gap-[2px]", className)}>
      {data.map((value, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={cn(
            "min-w-px flex-1 rounded-[1px] transition-colors duration-200",
            index < activeCount ? "bg-(--accent)" : "bg-(--border-strong)",
            barClassName,
          )}
          style={{ height: `${Math.max(8, Math.min(100, value * 100))}%` }}
        />
      ))}
    </div>
  );
}

export { Waveform };
