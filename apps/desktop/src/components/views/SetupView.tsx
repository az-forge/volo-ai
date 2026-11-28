import {
  AudioLines,
  Captions,
  CheckCircle2,
  CircleStop,
  Download,
  HardDrive,
  History,
  Library,
  LoaderCircle,
  Logs,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { SectionLabel } from "@/components/ui/section-label";
import { ErrorMessage } from "@/components/ui/status-banner";
import { providerIsReady } from "@/lib/app-helpers";
import type { UiCopy } from "@/lib/i18n";
import type { ProgressEvent, ProviderId, ProviderStatus } from "@/lib/sidecar";

function SetupScreen({
  copy,
  providers,
  progressEvents,
  providerErrors,
  preparingProviders,
  isPreparing,
  isCancelling,
  setupError,
  canPrepare,
  omniVoiceReady,
  engineFailed,
  onRetryEngine,
  onPrepareAll,
  onCancel,
  onOpenProfiles,
  onOpenHistory,
  onOpenSettings,
  onOpenLogs,
  onOpenTranscribe,
}: {
  copy: UiCopy;
  providers: Record<ProviderId, ProviderStatus> | null;
  progressEvents: Record<ProviderId, ProgressEvent | null>;
  providerErrors: Partial<Record<ProviderId, string>>;
  preparingProviders: ProviderId[];
  isPreparing: boolean;
  isCancelling: boolean;
  setupError: string | null;
  canPrepare: boolean;
  omniVoiceReady: boolean;
  engineFailed: boolean;
  onRetryEngine: () => void;
  onPrepareAll: () => void;
  onCancel: () => void;
  onOpenProfiles: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onOpenLogs: () => void;
  onOpenTranscribe: () => void;
}) {
  const providerChoices: Array<[ProviderId, string, string[], string]> = [
    [
      "omnivoice",
      copy.providerOmni,
      [copy.setupAssetOmniVoice, copy.setupAssetTokenizer, copy.setupAssetWhisper],
      copy.setupAssetsDescription,
    ],
    [
      "vieneu",
      copy.providerVieNeu,
      [copy.setupAssetVieNeuModel, copy.setupAssetVieNeuVoices, copy.setupAssetVieNeuEncoder],
      copy.setupAssetsVieNeuDescription,
    ],
  ];
  const hasErrors = Boolean(setupError || Object.values(providerErrors).some(Boolean));
  return (
    <main className="flex min-h-screen items-center justify-center overflow-auto bg-(--background) px-6 py-10 text-(--foreground)">
      <div className="w-full max-w-4xl">
        <div className="mb-9 flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-2xl bg-(--accent) text-primary-foreground shadow-(--shadow-raised)">
            <AudioLines className="size-5" />
          </div>
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-(--muted-foreground)">
              VOLO AI
            </p>
            <p className="text-sm font-semibold">{copy.localVoiceStudio}</p>
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <Card className="overflow-hidden">
            <CardHeader className="p-7 pb-0">
              <div>
                <SectionLabel>{copy.firstRun}</SectionLabel>
                <CardTitle className="mt-3 text-2xl tracking-[-0.04em]">
                  {copy.prepareEngine}
                </CardTitle>
                <CardDescription className="mt-3 max-w-xl">{copy.setupCopy}</CardDescription>
              </div>
              <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-(--accent-soft) text-(--accent)">
                <Download className="size-5" />
              </div>
            </CardHeader>
            <CardContent className="p-7">
              <section className="mb-5">
                <SectionLabel>{copy.requiredModels}</SectionLabel>
                <div className="mt-3 grid gap-3">
                  {providerChoices.map(([id, label]) => {
                    const status = providers?.[id];
                    const progressEvent = progressEvents[id];
                    const progress = status?.model_ready
                      ? 100
                      : progressEvent?.progress != null
                        ? Math.round(progressEvent.progress * 100)
                        : null;
                    const isReady = providerIsReady(status);
                    const isInstalling = preparingProviders.includes(id);
                    return (
                      <div
                        key={id}
                        className="rounded-2xl border border-(--border) bg-(--surface-muted) p-4"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm font-semibold">{label}</p>
                          <Badge variant={isReady ? "success" : "destructive"}>
                            {isReady ? copy.ready : copy.unavailable}
                          </Badge>
                        </div>
                        <Progress value={progress} className="mt-3" />
                        <p className="mt-2 text-xs leading-5 text-(--muted-foreground)">
                          {progressEvent?.message ??
                            (isReady
                              ? copy.ready
                              : (status?.unavailable_reason ??
                                (isInstalling
                                  ? copy.preparingModels
                                  : engineFailed
                                    ? copy.engineUnavailable
                                    : copy.waitingEngine)))}
                        </p>
                        {progressEvent?.asset && (
                          <p className="mt-1 font-mono text-[10px] uppercase text-(--muted-foreground)">
                            {progressEvent.asset}
                          </p>
                        )}
                        {providerErrors[id] && (
                          <div className="mt-3">
                            <ErrorMessage>{providerErrors[id]}</ErrorMessage>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
              {setupError && (
                <div className="mt-4">
                  <ErrorMessage>{setupError}</ErrorMessage>
                </div>
              )}
              <div className="mt-6 flex flex-wrap gap-3">
                {engineFailed ? (
                  // Without a running engine the model state is unknown, so retry the engine first.
                  <Button onClick={onRetryEngine}>
                    <RotateCcw className="size-4" />
                    {copy.retryProfiles}
                  </Button>
                ) : (
                  <Button
                    onClick={onPrepareAll}
                    disabled={isPreparing || isCancelling || !canPrepare}
                  >
                    {isPreparing ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : (
                      <Download className="size-4" />
                    )}
                    {isPreparing
                      ? copy.preparingModels
                      : hasErrors
                        ? copy.retryDownload
                        : copy.downloadModel}
                  </Button>
                )}
                {isPreparing && (
                  <Button variant="secondary" onClick={onCancel} disabled={isCancelling}>
                    <CircleStop className="size-4" />
                    {isCancelling ? copy.cancelling : copy.cancelDownload}
                  </Button>
                )}
                {omniVoiceReady && (
                  <Button variant="ghost" onClick={onOpenTranscribe}>
                    <Captions className="size-4" />
                    {copy.transcribe}
                  </Button>
                )}
                <Button variant="ghost" onClick={onOpenProfiles}>
                  <Library className="size-4" />
                  {copy.voiceProfiles}
                </Button>
                <Button variant="ghost" onClick={onOpenHistory}>
                  <History className="size-4" />
                  {copy.audioHistory}
                </Button>
                <Button variant="ghost" onClick={onOpenSettings}>
                  <Settings2 className="size-4" />
                  {copy.settings}
                </Button>
                <Button variant="ghost" onClick={onOpenLogs}>
                  <Logs className="size-4" />
                  {copy.logs}
                </Button>
              </div>
              <p className="mt-4 text-xs leading-5 text-(--muted-foreground)">
                {copy.resumeDownload}
              </p>
            </CardContent>
          </Card>
          <div className="grid gap-4">
            <Card>
              <CardHeader>
                <div>
                  <SectionLabel>{copy.setupDownloads}</SectionLabel>
                  <CardTitle className="mt-2">
                    {copy.providerOmni} + {copy.providerVieNeu}
                  </CardTitle>
                </div>
                <ShieldCheck className="size-5 text-(--success)" />
              </CardHeader>
              <CardContent className="space-y-5">
                {providerChoices.map(([id, label, assets, description]) => (
                  <div key={id}>
                    <p className="mb-2 text-sm font-semibold">{label}</p>
                    <div className="space-y-2">
                      {assets.map((asset) => (
                        <div
                          key={asset}
                          className="flex items-center gap-3 rounded-xl border border-(--border) bg-(--surface-muted) px-3.5 py-3 text-sm"
                        >
                          <CheckCircle2 className="size-4 text-(--success)" />
                          {asset}
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-xs leading-5 text-(--muted-foreground)">
                      {description}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <div>
                  <SectionLabel>{copy.setupAfter}</SectionLabel>
                  <CardTitle className="mt-2">{copy.setupAfterTitle}</CardTitle>
                </div>
                <Sparkles className="size-5 text-(--accent)" />
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-sm leading-6 text-(--muted-foreground)">
                  {copy.setupAfterDescription}
                </p>
                <div className="mt-5 flex items-center gap-2 text-xs font-semibold">
                  <HardDrive className="size-4 text-(--accent)" />
                  {copy.setupStorageValue}
                </div>
                <p className="mt-2 text-xs leading-5 text-(--muted-foreground)">
                  {copy.setupStorageDescription}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </main>
  );
}

export { SetupScreen };
