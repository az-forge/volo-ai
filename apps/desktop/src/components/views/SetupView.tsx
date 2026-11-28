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
import { hardwareFit, providerIsReady } from "@/lib/app-helpers";
import type { UiCopy } from "@/lib/i18n";
import type { HardwareStatus, ProgressEvent, ProviderId, ProviderStatus } from "@/lib/sidecar";

type ProviderChoice = {
  id: ProviderId;
  label: string;
  size: string;
  assets: string[];
  description: string;
};

function SetupScreen({
  copy,
  providers,
  progressEvents,
  providerErrors,
  preparingProviders,
  isCancelling,
  setupError,
  neededProvider,
  transcribeNeeded,
  hardware,
  omniBackend,
  omniVoiceReady,
  engineFailed,
  onRetryEngine,
  onPrepareProvider,
  onSwitchProvider,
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
  isCancelling: boolean;
  setupError: string | null;
  neededProvider: ProviderId;
  transcribeNeeded: boolean;
  hardware: HardwareStatus | undefined;
  omniBackend: string | undefined;
  omniVoiceReady: boolean;
  engineFailed: boolean;
  onRetryEngine: () => void;
  onPrepareProvider: (provider: ProviderId) => void;
  onSwitchProvider: (provider: ProviderId) => void;
  onCancel: () => void;
  onOpenProfiles: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onOpenLogs: () => void;
  onOpenTranscribe: () => void;
}) {
  const choices: ProviderChoice[] = [
    {
      id: "omnivoice",
      label: copy.providerOmni,
      size: copy.setupSizeOmniVoice,
      assets: [copy.setupAssetOmniVoice, copy.setupAssetTokenizer, copy.setupAssetWhisper],
      description: copy.setupAssetsDescription,
    },
    {
      id: "vieneu",
      label: copy.providerVieNeu,
      size: copy.setupSizeVieNeu,
      assets: [
        copy.setupAssetVieNeuModel,
        copy.setupAssetVieNeuVoices,
        copy.setupAssetVieNeuEncoder,
      ],
      description: copy.setupAssetsVieNeuDescription,
    },
  ];
  const ordered = [...choices].sort(
    (left, right) => Number(right.id === neededProvider) - Number(left.id === neededProvider),
  );
  const otherProvider: ProviderId = neededProvider === "omnivoice" ? "vieneu" : "omnivoice";
  const otherReady = providerIsReady(providers?.[otherProvider]);
  const fit = hardwareFit(hardware);
  const nvidiaRuntimeNote =
    fit === "strong" &&
    hardware?.gpu?.vendor?.toLowerCase() === "nvidia" &&
    omniBackend?.toLowerCase() !== "cuda";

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
                {transcribeNeeded && (
                  <p className="mt-2 text-xs leading-5 text-(--muted-foreground)">
                    {copy.transcribeNeedsOmniVoice}
                  </p>
                )}
                <div className="mt-3 grid gap-3">
                  {ordered.map(({ id, label, size }) => {
                    const status = providers?.[id];
                    const progressEvent = progressEvents[id];
                    const progress = status?.model_ready
                      ? 100
                      : progressEvent?.progress != null
                        ? Math.round(progressEvent.progress * 100)
                        : null;
                    const isReady = providerIsReady(status);
                    const isInstalling = preparingProviders.includes(id);
                    const isNeeded = id === neededProvider;
                    const fitLabel =
                      id === "omnivoice" && fit !== "unknown"
                        ? fit === "strong"
                          ? copy.omniFitRecommended
                          : copy.omniFitNotRecommended
                        : null;
                    return (
                      <div
                        key={id}
                        className="rounded-2xl border border-(--border) bg-(--surface-muted) p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold">{label}</p>
                            <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-(--muted-foreground)">
                              {size}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isReady ? (
                              <Badge variant="success">{copy.ready}</Badge>
                            ) : isNeeded ? (
                              <Badge>{copy.neededToContinue}</Badge>
                            ) : (
                              <Badge variant="outline">{copy.optionalProvider}</Badge>
                            )}
                            {fitLabel && (
                              <Badge variant={fit === "strong" ? "success" : "outline"}>
                                {fitLabel}
                              </Badge>
                            )}
                          </div>
                        </div>

                        {id === "omnivoice" && nvidiaRuntimeNote && (
                          <p className="mt-2 text-xs leading-5 text-(--muted-foreground)">
                            {copy.omniNvidiaRuntimeNote}
                          </p>
                        )}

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

                        {!isReady && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              onClick={() => onPrepareProvider(id)}
                              disabled={isInstalling || isCancelling}
                            >
                              {isInstalling ? (
                                <LoaderCircle className="size-3.5 animate-spin" />
                              ) : (
                                <Download className="size-3.5" />
                              )}
                              {isInstalling ? copy.preparingModels : copy.downloadProvider}
                            </Button>
                            {isInstalling && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={onCancel}
                                disabled={isCancelling}
                              >
                                <CircleStop className="size-3.5" />
                                {isCancelling ? copy.cancelling : copy.cancelDownload}
                              </Button>
                            )}
                            {isNeeded && otherReady && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => onSwitchProvider(otherProvider)}
                              >
                                {copy.switchToReadyProvider}
                              </Button>
                            )}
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
                {engineFailed && (
                  <Button onClick={onRetryEngine}>
                    <RotateCcw className="size-4" />
                    {copy.retryProfiles}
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
                {choices.map(({ id, label, size, assets, description }) => (
                  <div key={id}>
                    <p className="text-sm font-semibold">{label}</p>
                    <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-(--muted-foreground)">
                      {size}
                    </p>
                    <div className="mt-2 space-y-2">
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
