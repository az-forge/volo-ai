import { useState } from "react";
import { Check, CircleStop, Copy, Download, FileVideo, LoaderCircle, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ElapsedTime } from "@/components/ui/elapsed-time";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { SectionLabel } from "@/components/ui/section-label";
import { StatusBanner } from "@/components/ui/status-banner";
import { formatDuration } from "@/lib/app-helpers";
import { TRANSCRIBE_PHASES } from "@/lib/transcribe";
import type { UiCopy } from "@/lib/i18n";
import type { ProgressEvent, TranscribeVideoResult } from "@/lib/sidecar";
import { cn } from "@/lib/utils";

function TranscribeView({
  copy,
  url,
  progress,
  result,
  error,
  saved,
  isTranscribing,
  isCancelling,
  onUrlChange,
  onStart,
  onCancel,
  onSave,
}: {
  copy: UiCopy;
  url: string;
  progress: ProgressEvent | null;
  result: TranscribeVideoResult | null;
  error: string | null;
  saved: boolean;
  isTranscribing: boolean;
  isCancelling: boolean;
  onUrlChange: (value: string) => void;
  onStart: () => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const phaseLabel = progress ? (copy.transcribePhases[progress.phase] ?? progress.phase) : null;
  const percent =
    progress && typeof progress.progress === "number" ? Math.round(progress.progress * 100) : null;
  const activePhase = progress
    ? TRANSCRIBE_PHASES.indexOf(progress.phase as (typeof TRANSCRIBE_PHASES)[number])
    : -1;

  async function copyTranscript() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.transcript);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard failures stay silent; the transcript remains selectable.
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={copy.transcribeEyebrow}
        title={copy.transcribeTitle}
        description={copy.transcribeDescription}
        action={
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">
              {copy.transcribeSourceYouTube} · {copy.transcribeSourceYouTubeHint}
            </Badge>
            <Badge variant="secondary">
              {copy.transcribeSourceFacebook} · {copy.transcribeSourceFacebookHint}
            </Badge>
          </div>
        }
      />

      <div className="grid items-start gap-5 min-[1180px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-(--border) pb-4">
            <div>
              <SectionLabel>{copy.transcribeVideoLink}</SectionLabel>
              <CardTitle className="mt-1">{copy.transcribeStart}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 p-5">
            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={(event) => {
                event.preventDefault();
                if (!isTranscribing) onStart();
              }}
            >
              <Input
                className="flex-1"
                aria-label={copy.transcribeVideoLink}
                value={url}
                onChange={(event) => onUrlChange(event.target.value)}
                placeholder={copy.transcribeVideoLinkPlaceholder}
                disabled={isTranscribing}
                inputMode="url"
                spellCheck={false}
              />
              {url && !isTranscribing && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => onUrlChange("")}
                  aria-label={copy.transcribeClearVideoLink}
                  title={copy.transcribeClearVideoLink}
                >
                  <X />
                </Button>
              )}
              {isTranscribing && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={onCancel}
                  disabled={isCancelling}
                >
                  <CircleStop data-icon="inline-start" />
                  {isCancelling ? copy.transcribeCancelling : copy.transcribeCancel}
                </Button>
              )}
              <Button type="submit" disabled={isTranscribing}>
                {isTranscribing ? (
                  <LoaderCircle className="animate-spin" data-icon="inline-start" />
                ) : (
                  <FileVideo data-icon="inline-start" />
                )}
                {isTranscribing ? copy.transcribeTranscribing : copy.transcribeStart}
              </Button>
            </form>

            <p className="text-xs leading-5 text-(--muted-foreground)">
              {copy.transcribeAuthorizationNotice}
            </p>

            {error && <StatusBanner tone="error">{error}</StatusBanner>}

            {isTranscribing && (
              <div className="space-y-3 rounded-xl border border-(--border) bg-(--surface-muted) p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <SectionLabel>{phaseLabel ?? copy.transcribeTranscribing}</SectionLabel>
                  <span className="flex items-center gap-3 font-mono text-[10px] text-(--muted-foreground)">
                    {percent !== null && <span>{percent}%</span>}
                    <ElapsedTime />
                  </span>
                </div>
                <ol className="space-y-2">
                  {TRANSCRIBE_PHASES.map((phase, index) => {
                    const done = activePhase > index;
                    const active = activePhase === index;
                    return (
                      <li key={phase} className="flex items-center gap-2.5 text-xs">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "size-1.5 shrink-0 rounded-full",
                            done
                              ? "bg-(--success)"
                              : active
                                ? "animate-pulse bg-(--accent)"
                                : "bg-(--border-strong)",
                          )}
                        />
                        <span
                          className={cn(
                            done || active ? "text-(--foreground)" : "text-(--muted-foreground)",
                          )}
                        >
                          {copy.transcribePhases[phase] ?? phase}
                        </span>
                      </li>
                    );
                  })}
                </ol>
                <Progress value={percent} />
              </div>
            )}
          </CardContent>
        </Card>

        {result ? (
          <Card className="overflow-hidden">
            <CardHeader className="border-b border-(--border) pb-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <SectionLabel>{copy.transcribeResultTitle}</SectionLabel>
                  <CardTitle className="mt-1 truncate">
                    {result.title || copy.transcribeUntitledVideo}
                  </CardTitle>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary">
                    {copy.transcribePlatformLabel} ·{" "}
                    {result.platform === "youtube"
                      ? copy.transcribeSourceYouTube
                      : copy.transcribeSourceFacebook}
                  </Badge>
                  <Badge variant="secondary">
                    {copy.transcribeDurationLabel} · {formatDuration(result.duration_seconds)}
                  </Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 p-5">
              <div className="flex items-center justify-between gap-2">
                <SectionLabel>{copy.transcribeTranscriptLabel}</SectionLabel>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void copyTranscript()}
                  className="h-7 gap-1.5 px-2 text-xs"
                >
                  {copied ? (
                    <>
                      <Check className="size-3.5 text-(--success)" />
                      <span className="text-(--success)">{copy.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" />
                      <span>{copy.copyScript}</span>
                    </>
                  )}
                </Button>
              </div>
              <div className="max-h-56 overflow-auto rounded-xl border border-(--border) bg-(--surface-muted) p-4 text-sm leading-6 whitespace-pre-wrap">
                {result.transcript}
              </div>

              <SectionLabel>{copy.transcribeSrtLabel}</SectionLabel>
              <div className="max-h-56 overflow-auto rounded-xl border border-(--border) bg-(--surface-muted) p-4 font-mono text-xs leading-5 whitespace-pre-wrap">
                {result.srt}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button onClick={onSave}>
                  <Download data-icon="inline-start" />
                  {copy.transcribeSaveSrt}
                </Button>
                {saved && (
                  <span className="flex items-center gap-1.5 text-xs text-(--success)">
                    <Check className="size-3.5" />
                    {copy.transcribeSavedSrt}
                  </span>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="p-5">
              <EmptyState
                icon={FileVideo}
                title={copy.transcribeEmptyTitle}
                description={copy.transcribeEmptyDescription}
              />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

export { TranscribeView };
