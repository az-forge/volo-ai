import * as React from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/utils";

type StatusTone = "success" | "error" | "info";

const tones: Record<StatusTone, { className: string; icon: React.ElementType }> = {
  success: {
    className: "border-(--success-border) bg-(--success-surface) text-(--success)",
    icon: CheckCircle2,
  },
  error: {
    className: "border-(--destructive-border) bg-(--destructive-surface) text-(--destructive)",
    icon: AlertCircle,
  },
  info: {
    className: "border-(--border) bg-(--surface) text-(--foreground)",
    icon: Info,
  },
};

function StatusBanner({
  tone = "info",
  children,
  className,
  role,
}: {
  tone?: StatusTone;
  children: React.ReactNode;
  className?: string;
  role?: "status" | "alert";
}) {
  const { className: toneClass, icon: Icon } = tones[tone];
  return (
    <div
      role={role ?? (tone === "error" ? "alert" : "status")}
      className={cn(
        "flex items-start gap-3 rounded-xl border px-3.5 py-3 text-sm leading-5",
        toneClass,
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function ErrorMessage({ children }: { children: React.ReactNode }) {
  return <StatusBanner tone="error">{children}</StatusBanner>;
}

export { ErrorMessage, StatusBanner, type StatusTone };
