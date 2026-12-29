import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { FileText, LoaderCircle, Logs, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Metric } from "@/components/ui/metric";
import { PageHeader } from "@/components/ui/page-header";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatLogTime } from "@/lib/app-helpers";
import type { UiCopy } from "@/lib/i18n";
import type { RequestLog } from "@/lib/sidecar";

function LogsView({
  logs,
  copy,
  onClearLogs,
  onExportDiagnostics,
  isExportingDiagnostics,
  diagnosticsIncomplete,
}: {
  logs: RequestLog[];
  copy: UiCopy;
  onClearLogs: () => void;
  onExportDiagnostics: () => void;
  isExportingDiagnostics: boolean;
  diagnosticsIncomplete: boolean;
}) {
  const [filter, setFilter] = useState<"all" | "success" | "error" | "running">("all");
  const [confirmClear, setConfirmClear] = useState(false);
  const successCount = logs.filter((entry) => entry.status === "success").length;
  const errorCount = logs.filter((entry) => entry.status === "error").length;
  const runningCount = logs.filter((entry) => entry.status === "pending").length;

  const filteredLogs = useMemo(() => {
    if (filter === "success") return logs.filter((l) => l.status === "success");
    if (filter === "error") return logs.filter((l) => l.status === "error");
    if (filter === "running") return logs.filter((l) => l.status === "pending");
    return logs;
  }, [logs, filter]);

  return (
    <div>
      <PageHeader
        eyebrow={copy.logsEyebrow}
        title={copy.localActivity}
        description={copy.logsDescription}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-(--border) bg-(--surface) p-1">
              <ToggleGroup
                multiple={false}
                value={[filter]}
                onValueChange={(value) => {
                  if (value[0]) setFilter(value[0] as "all" | "success" | "error" | "running");
                }}
                spacing={0}
                aria-label={copy.logsDescription}
              >
                {(
                  [
                    ["all", copy.filterAll],
                    ["success", copy.filterSuccess],
                    ["error", copy.filterError],
                    ["running", copy.filterRunning],
                  ] as const
                ).map(([f, label]) => (
                  <ToggleGroupItem key={f} value={f} size="sm">
                    {label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            {logs.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmClear(true)}
                title={copy.clearLogs}
              >
                <Trash2 className="size-3.5 text-(--destructive)" />
                <span className="text-xs text-(--destructive)">{copy.clearLogs}</span>
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={onExportDiagnostics}
              disabled={isExportingDiagnostics}
            >
              {isExportingDiagnostics ? (
                <LoaderCircle className="size-3.5 animate-spin" />
              ) : (
                <FileText className="size-3.5" />
              )}
              {isExportingDiagnostics ? copy.exportingDiagnostics : copy.exportDiagnostics}
            </Button>
          </div>
        }
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          [logs.length, copy.requests, "default"],
          [successCount, copy.success, "success"],
          // Only colour a count when there is something to look at.
          [errorCount, copy.errors, errorCount > 0 ? "destructive" : "default"],
          [runningCount, copy.filterRunning, runningCount > 0 ? "accent" : "default"],
        ].map(([value, label, tone]) => (
          <Card key={String(label)} className="rounded-xl">
            <CardContent className="p-4">
              <Metric
                label={String(label)}
                value={String(value)}
                tone={tone as "default" | "success" | "destructive" | "accent"}
              />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        {filteredLogs.length === 0 ? (
          <CardContent className="p-5">
            <EmptyState icon={Logs} title={copy.noRequests} description={copy.logsEmpty} />
          </CardContent>
        ) : (
          <div className="divide-y divide-(--border)">
            {filteredLogs.map((entry) => (
              <motion.article
                key={entry.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex gap-4 p-5"
              >
                <span
                  className={`mt-1.5 size-2 shrink-0 rounded-full ${entry.status === "success" ? "bg-(--success)" : entry.status === "error" ? "bg-(--destructive)" : "animate-pulse bg-(--accent)"}`}
                  aria-label={entry.status}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="font-semibold">
                      {copy.operationLabels[entry.operation as keyof UiCopy["operationLabels"]] ??
                        entry.operation}
                    </p>
                    <Badge
                      variant={
                        entry.status === "error"
                          ? "destructive"
                          : entry.status === "success"
                            ? "success"
                            : "default"
                      }
                    >
                      {entry.status === "pending"
                        ? copy.running
                        : (entry.status === "success"
                            ? copy.success
                            : copy.statusError
                          ).toUpperCase()}
                    </Badge>
                  </div>
                  {entry.errorMessage && (
                    <p
                      className={`mt-2 text-sm ${entry.status === "error" ? "text-(--destructive)" : "text-(--muted-foreground)"}`}
                    >
                      {entry.errorMessage}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] uppercase tracking-[0.08em] text-(--muted-foreground)">
                    <span>{entry.operation}</span>
                    <span>
                      {copy.request} / {entry.requestId ?? entry.id}
                    </span>
                    <span>{formatLogTime(entry.startedAt)}</span>
                    {entry.provider && <span>{entry.provider}</span>}
                    {entry.stage && <span>{entry.stage}</span>}
                    {entry.asset && <span>{entry.asset}</span>}
                    {entry.durationMs !== undefined && (
                      <span>
                        {entry.durationMs} {copy.milliseconds}
                      </span>
                    )}
                    {entry.errorCode && (
                      <span>
                        {copy.code} / {entry.errorCode}
                      </span>
                    )}
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
        )}
      </Card>
      {diagnosticsIncomplete && (
        <p role="status" className="mt-3 text-sm text-(--muted-foreground)">
          {copy.diagnosticsIncomplete}
        </p>
      )}
      <p className="mt-4 text-xs leading-5 text-(--muted-foreground)">{copy.logsPrivacy}</p>
      <ConfirmDialog
        open={confirmClear}
        title={copy.clearLogs}
        description={copy.confirmClearLogs}
        confirmLabel={copy.clearLogs}
        cancelLabel={copy.cancel}
        onOpenChange={setConfirmClear}
        onConfirm={() => {
          onClearLogs();
          setConfirmClear(false);
        }}
      />
    </div>
  );
}

export { LogsView };
