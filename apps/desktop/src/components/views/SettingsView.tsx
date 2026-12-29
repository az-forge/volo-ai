import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleStop,
  Coffee,
  Copy,
  Download,
  Globe,
  HardDrive,
  Languages,
  LoaderCircle,
  MemoryStick,
  Monitor,
  Moon,
  Play,
  RefreshCw,
  RotateCcw,
  Settings2,
  Star,
  Sun,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Metric } from "@/components/ui/metric";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { SectionLabel } from "@/components/ui/section-label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ErrorMessage } from "@/components/ui/status-banner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  backendLabel,
  buildMcpConfig,
  formatDownloadProgress,
  formatMegabytes,
  providerIsReady,
  providerUnavailableText,
} from "@/lib/app-helpers";
import type { McpClientId, SettingsTab } from "@/lib/app-types";
import { IDLE_UNLOAD_CHOICES } from "@/lib/idleUnload";
import type { AppLanguage, UiCopy } from "@/lib/i18n";
import type {
  LocalApiState,
  NvidiaRuntimeStatus,
  ProgressEvent,
  ProviderId,
  ProviderStatus,
  StatusResult,
} from "@/lib/sidecar";
import type { ThemeMode } from "@/lib/theme";

function SettingsView({
  copy,
  appLanguage,
  theme,
  idleUnloadSeconds,
  onChangeIdleUnload,
  selectedProvider,
  providers,
  modelReady,
  engineOnline,
  device,
  resources,
  dataDir,
  modelId,
  tokenizerId,
  asrModelId,
  modelStatusError,
  setupError,
  progressEvent,
  progressEvents,
  providerErrors,
  nvidiaRuntime,
  runtimeProgress,
  runtimeError,
  runtimeRestartRequired,
  isInstallingRuntime,
  isRemovingRuntime,
  isRefreshingStatus,
  isPreparing,
  preparingProviders,
  localApi,
  localApiError,
  isStartingLocalApi,
  isStoppingLocalApi,
  onStartLocalApi,
  onStopLocalApi,
  isCheckingUpdates,
  manualUpdateFeedback,
  onChangeLanguage,
  onChangeTheme,
  onSelectProvider,
  onPrepareProvider,
  onCancelPrepare,
  onRefreshStatus,
  onInstallRuntime,
  onCancelRuntime,
  onRemoveRuntime,
  onCheckForUpdates,
  onOpenCommunityPage,
  onBack,
}: {
  copy: UiCopy;
  appLanguage: AppLanguage;
  theme: ThemeMode;
  idleUnloadSeconds: number;
  onChangeIdleUnload: (seconds: number) => void;
  selectedProvider: ProviderId;
  providers: Record<ProviderId, ProviderStatus> | null;
  modelReady: boolean;
  engineOnline: boolean;
  device: string;
  resources: StatusResult["resources"];
  dataDir: string | null;
  modelId: string;
  tokenizerId: string;
  asrModelId: string;
  modelStatusError: string | null;
  setupError: string | null;
  progressEvent: ProgressEvent | null;
  progressEvents: Record<ProviderId, ProgressEvent | null>;
  providerErrors: Partial<Record<ProviderId, string>>;
  nvidiaRuntime?: NvidiaRuntimeStatus;
  runtimeProgress: ProgressEvent | null;
  runtimeError: string | null;
  runtimeRestartRequired: boolean;
  isInstallingRuntime: boolean;
  isRemovingRuntime: boolean;
  isRefreshingStatus: boolean;
  isPreparing: boolean;
  preparingProviders: ProviderId[];
  localApi: LocalApiState | null;
  localApiError: string | null;
  isStartingLocalApi: boolean;
  isStoppingLocalApi: boolean;
  onStartLocalApi: () => void;
  onStopLocalApi: () => void;
  isCheckingUpdates: boolean;
  manualUpdateFeedback: "none" | "current" | "unavailable";
  onChangeLanguage: (language: AppLanguage) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onSelectProvider: (provider: ProviderId) => void;
  onPrepareProvider: (provider: ProviderId) => void;
  onCancelPrepare: () => void;
  onRefreshStatus: () => void;
  onInstallRuntime: () => void;
  onCancelRuntime: () => void;
  onRemoveRuntime: () => void;
  onCheckForUpdates: () => void;
  onOpenCommunityPage: (page: "ideas" | "repository" | "kofi") => void;
  onBack: () => void;
}) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("model");
  const modelProgress = modelReady
    ? 100
    : progressEvent?.progress != null
      ? Math.round(progressEvent.progress * 100)
      : null;
  const [copiedDataDir, setCopiedDataDir] = useState(false);
  const [copiedMcpConfig, setCopiedMcpConfig] = useState(false);
  const [copiedApiUrl, setCopiedApiUrl] = useState(false);
  const [mcpClient, setMcpClient] = useState<McpClientId>("codex");
  const mcpSetupConfig = dataDir ? buildMcpConfig(mcpClient, dataDir) : copy.loadingDataPath;
  const localApiUrl = localApi?.url ?? "http://127.0.0.1:8765";

  const handleCopyDataDir = async () => {
    if (!dataDir) return;
    try {
      await navigator.clipboard.writeText(dataDir);
      setCopiedDataDir(true);
      setTimeout(() => setCopiedDataDir(false), 2000);
    } catch {}
  };

  const handleCopyMcpConfig = async () => {
    if (!dataDir) return;
    try {
      await navigator.clipboard.writeText(mcpSetupConfig);
      setCopiedMcpConfig(true);
      setTimeout(() => setCopiedMcpConfig(false), 2000);
    } catch {}
  };

  const handleCopyApiUrl = async () => {
    try {
      await navigator.clipboard.writeText(localApiUrl);
      setCopiedApiUrl(true);
      setTimeout(() => setCopiedApiUrl(false), 2000);
    } catch {}
  };

  const mcpClients: Array<[McpClientId, string]> = [
    ["codex", copy.mcpClientCodex],
    ["claude-code", copy.mcpClientClaudeCode],
    ["claude-desktop", copy.mcpClientClaudeDesktop],
    ["cursor", copy.mcpClientCursor],
    ["vscode", copy.mcpClientVSCode],
    ["zed", copy.mcpClientZed],
  ];

  const tabs: Array<[SettingsTab, string]> = [
    ["model", copy.modelTab],
    ["general", copy.generalTab],
    ["storage", copy.storageTab],
    ["mcp", copy.mcpTab],
  ];
  const assets = [copy.setupAssetOmniVoice, copy.setupAssetTokenizer, copy.setupAssetWhisper];
  // The summary and the "Model details" badge describe the provider in use; OmniVoice's own
  // files are reported separately below (modelReady is OmniVoice-only).
  const selectedProviderReady = providerIsReady(providers?.[selectedProvider]);
  const providerChoices: Array<[ProviderId, string]> = [
    ["omnivoice", copy.providerOmni],
    ["vieneu", copy.providerVieNeu],
  ];
  return (
    <div>
      <PageHeader
        eyebrow={copy.settingsEyebrow}
        title={copy.studioSettings}
        description={copy.settingsCopy}
        action={
          <Button variant="secondary" size="sm" onClick={onBack}>
            <ChevronRight className="size-4 rotate-180" />
            {copy.backToSynthesize}
          </Button>
        }
      />
      <Card className="mb-5 rounded-xl">
        <CardContent className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,0.7fr)_minmax(0,1.3fr)]">
          <Metric
            label={copy.engine}
            value={engineOnline ? copy.engineReady : copy.engineUnavailable}
            tone={engineOnline ? "success" : "destructive"}
          />
          <Metric
            label={copy.currentProvider}
            value={`${selectedProvider === "vieneu" ? copy.providerVieNeu : copy.providerOmni} · ${selectedProviderReady ? copy.ready : copy.unavailable}`}
            tone={selectedProviderReady ? "success" : "destructive"}
          />
          <Metric label={copy.device} value={device.toUpperCase()} />
          <Metric
            label={copy.localStorage}
            value={dataDir ? (dataDir.split(/[\\/]/).pop() ?? dataDir) : copy.unavailable}
          />
        </CardContent>
      </Card>

      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          if (value) setActiveTab(value as SettingsTab);
        }}
        className="gap-5"
      >
        <TabsList className="mb-0 max-w-full overflow-x-auto" aria-label={copy.studioSettings}>
          {tabs.map(([value, label]) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="general" className="grid gap-5 lg:grid-cols-2">
          {activeTab === "general" && (
            <>
              <Card>
                <CardHeader>
                  <div>
                    <SectionLabel>{copy.appLanguage}</SectionLabel>
                    <CardTitle className="mt-2">{copy.interfaceLanguage}</CardTitle>
                  </div>
                  <Languages className="size-5 text-(--accent)" />
                </CardHeader>
                <CardContent>
                  <CardDescription>{copy.appLanguageDescription}</CardDescription>
                  <div className="mt-5 rounded-xl bg-(--surface-muted) p-1.5">
                    <ToggleGroup
                      multiple={false}
                      value={[appLanguage]}
                      onValueChange={(value) => {
                        if (value[0]) onChangeLanguage(value[0] as AppLanguage);
                      }}
                      spacing={0}
                      className="grid w-full grid-cols-2"
                      aria-label={copy.appLanguage}
                    >
                      {(["en", "vi"] as AppLanguage[]).map((item) => (
                        <ToggleGroupItem key={item} value={item} size="lg">
                          {item === "en" ? copy.english : copy.vietnamese}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div>
                    <SectionLabel>{copy.theme}</SectionLabel>
                    <CardTitle className="mt-2">{copy.themeTitle}</CardTitle>
                  </div>
                  <Sun className="size-5 text-(--accent)" />
                </CardHeader>
                <CardContent>
                  <CardDescription>{copy.themeDescription}</CardDescription>
                  <div className="mt-5 rounded-xl bg-(--surface-muted) p-1.5">
                    <ToggleGroup
                      multiple={false}
                      value={[theme]}
                      onValueChange={(value) => {
                        if (value[0]) onChangeTheme(value[0] as ThemeMode);
                      }}
                      spacing={0}
                      className="grid w-full grid-cols-3"
                      aria-label={copy.theme}
                    >
                      {(
                        [
                          ["light", copy.themeLight, Sun],
                          ["dark", copy.themeDark, Moon],
                          ["system", copy.themeSystem, Monitor],
                        ] as const
                      ).map(([item, label, Icon]) => (
                        <ToggleGroupItem key={item} value={item} size="lg">
                          <Icon />
                          <span>{label}</span>
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>
                </CardContent>
              </Card>

              <Card className="lg:col-span-2">
                <CardHeader>
                  <div>
                    <SectionLabel>{copy.idleUnloadSection}</SectionLabel>
                    <CardTitle className="mt-2">{copy.idleUnloadTitle}</CardTitle>
                  </div>
                  <MemoryStick className="size-5 text-(--accent)" />
                </CardHeader>
                <CardContent>
                  <CardDescription>{copy.idleUnloadDescription}</CardDescription>
                  <div className="mt-5">
                    <Select
                      value={String(idleUnloadSeconds)}
                      items={IDLE_UNLOAD_CHOICES.map((seconds) => ({
                        value: String(seconds),
                        label: idleUnloadLabel(copy, seconds),
                      }))}
                      onValueChange={(value) => {
                        if (typeof value === "string") onChangeIdleUnload(Number(value));
                      }}
                    >
                      <SelectTrigger aria-label={copy.idleUnloadTitle} className="max-w-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {IDLE_UNLOAD_CHOICES.map((seconds) => (
                          <SelectItem key={seconds} value={String(seconds)}>
                            {idleUnloadLabel(copy, seconds)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>

              <Card className="lg:col-span-2">
                <CardHeader>
                  <div>
                    <SectionLabel>{copy.updateSection}</SectionLabel>
                    <CardTitle className="mt-2">{copy.updateTitle}</CardTitle>
                  </div>
                  <ArrowUpRight className="size-5 text-(--accent)" />
                </CardHeader>
                <CardContent>
                  <CardDescription>{copy.updateDescription}</CardDescription>
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <Button
                      variant="secondary"
                      onClick={onCheckForUpdates}
                      disabled={isCheckingUpdates}
                    >
                      {isCheckingUpdates ? (
                        <LoaderCircle className="size-4 animate-spin" />
                      ) : (
                        <RefreshCw className="size-4" />
                      )}
                      {isCheckingUpdates ? copy.updateChecking : copy.updateCheckNow}
                    </Button>
                    {manualUpdateFeedback === "current" && (
                      <p className="text-sm text-(--muted-foreground)">{copy.updateCurrent}</p>
                    )}
                    {manualUpdateFeedback === "unavailable" && (
                      <p className="text-sm text-(--destructive)">{copy.updateUnavailable}</p>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card className="lg:col-span-2">
                <CardHeader>
                  <div>
                    <SectionLabel>{copy.communitySection}</SectionLabel>
                    <CardTitle className="mt-2">{copy.communityTitle}</CardTitle>
                  </div>
                  <ArrowUpRight className="size-5 text-(--accent)" />
                </CardHeader>
                <CardContent>
                  <CardDescription>{copy.communityDescription}</CardDescription>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <Button variant="secondary" onClick={() => onOpenCommunityPage("ideas")}>
                      {copy.suggestFeature}
                      <ArrowUpRight data-icon="inline-end" />
                    </Button>
                    <Button variant="secondary" onClick={() => onOpenCommunityPage("repository")}>
                      <Star data-icon="inline-start" />
                      {copy.starProject}
                    </Button>
                    <Button variant="secondary" onClick={() => onOpenCommunityPage("kofi")}>
                      <Coffee data-icon="inline-start" />
                      {copy.supportOnKofi}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>
        <TabsContent value="model" className="grid gap-5 lg:grid-cols-2">
          {activeTab === "model" && (
            <Card className="lg:col-span-2">
              <CardHeader>
                <div>
                  <SectionLabel>{copy.localEngine}</SectionLabel>
                  <CardTitle className="mt-2">{copy.modelDetails}</CardTitle>
                  <CardDescription className="mt-2">{copy.modelDescription}</CardDescription>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Badge variant={selectedProviderReady ? "success" : "destructive"}>
                    {selectedProviderReady ? copy.ready : copy.unavailable}
                  </Badge>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={onRefreshStatus}
                    disabled={isRefreshingStatus}
                  >
                    {isRefreshingStatus ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="size-3.5" />
                    )}
                    {isRefreshingStatus ? copy.refreshingStatus : copy.refreshStatus}
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="mb-6">
                  <SectionLabel>{copy.providerStatus}</SectionLabel>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {providerChoices.map(([id, label]) => {
                      const status = providers?.[id];
                      const isActive = selectedProvider === id;
                      const isReady = providerIsReady(status);
                      const isInstalling = preparingProviders.includes(id);
                      // Each card shows its own download, not the selected provider's.
                      const cardProgress = progressEvents[id];
                      const cardError = providerErrors[id];
                      return (
                        <div
                          key={id}
                          className="rounded-2xl border border-(--border) bg-(--surface-muted) p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold">{label}</p>
                              <p className="mt-1 text-xs leading-5 text-(--muted-foreground)">
                                {providerUnavailableText(status, copy.modelNotDownloaded) ??
                                  copy.providerRuntimeReady}
                              </p>
                            </div>
                            <Badge variant={providerIsReady(status) ? "success" : "destructive"}>
                              {providerIsReady(status) ? copy.ready : copy.unavailable}
                            </Badge>
                          </div>
                          <div className="mt-4 flex flex-wrap items-center gap-2">
                            {isActive ? (
                              <span className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-(--success-border) bg-(--success-surface) px-3 text-xs font-semibold text-(--success)">
                                <Check className="size-3.5" />
                                {copy.activeProvider}
                              </span>
                            ) : (
                              isReady && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => onSelectProvider(id)}
                                >
                                  {copy.selectProvider}
                                </Button>
                              )
                            )}
                            {!status?.model_ready && !isInstalling && (
                              <Button
                                size="sm"
                                onClick={() => onPrepareProvider(id)}
                                disabled={isPreparing}
                              >
                                {copy.downloadProvider}
                              </Button>
                            )}
                            {isInstalling && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={onCancelPrepare}
                                disabled={!isPreparing}
                              >
                                {copy.cancelDownload}
                              </Button>
                            )}
                          </div>
                          {isInstalling && (
                            <div className="mt-4">
                              <Progress value={Math.round((cardProgress?.progress ?? 0) * 100)} />
                              <div className="mt-2 flex items-baseline justify-between gap-3 text-xs text-(--muted-foreground)">
                                <p className="min-w-0 truncate">
                                  {cardProgress?.message ?? cardProgress?.asset ?? copy.verifyAssets}
                                </p>
                                {formatDownloadProgress(cardProgress) && (
                                  <p className="shrink-0 font-mono tabular-nums">
                                    {formatDownloadProgress(cardProgress)}
                                  </p>
                                )}
                              </div>
                            </div>
                          )}
                          {!isInstalling && cardError && (
                            <div className="mt-4">
                              <ErrorMessage>{cardError}</ErrorMessage>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
                {nvidiaRuntime?.supported && (
                  <div className="mb-6 rounded-2xl border border-(--border) bg-(--surface-muted) p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="max-w-2xl">
                        <SectionLabel>{copy.nvidiaRuntime}</SectionLabel>
                        <h3 className="mt-2 text-base font-semibold">
                          {copy.optionalNvidiaSupport}
                        </h3>
                        {!/^cuda(?::\d+)?$/i.test(providers?.omnivoice?.backend ?? "") && (
                          <p className="mt-2 text-sm leading-6 text-(--muted-foreground)">
                            {copy.nvidiaRuntimeDescription}
                          </p>
                        )}
                      </div>
                      <Badge variant={nvidiaRuntime.active ? "success" : "secondary"}>
                        {nvidiaRuntime.active
                          ? copy.nvidiaActive
                          : nvidiaRuntime.needs_update
                            ? copy.nvidiaUpdateAvailable
                            : nvidiaRuntime.installed
                              ? copy.nvidiaInstalled
                              : copy.cpuDefault}
                      </Badge>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {(!nvidiaRuntime.installed || nvidiaRuntime.needs_update) &&
                        !isInstallingRuntime && (
                          <Button size="sm" onClick={onInstallRuntime}>
                            <Download className="size-3.5" />
                            {nvidiaRuntime.needs_update ? copy.updateNvidia : copy.installNvidia}
                          </Button>
                        )}
                      {isInstallingRuntime && (
                        <Button size="sm" variant="secondary" onClick={onCancelRuntime}>
                          <CircleStop className="size-3.5" />
                          {copy.cancelDownload}
                        </Button>
                      )}
                      {nvidiaRuntime.installed && !isInstallingRuntime && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={onRemoveRuntime}
                          disabled={isRemovingRuntime}
                        >
                          {isRemovingRuntime ? (
                            <LoaderCircle className="size-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="size-3.5" />
                          )}
                          {isRemovingRuntime ? copy.removingNvidia : copy.removeNvidia}
                        </Button>
                      )}
                    </div>
                    {isInstallingRuntime && runtimeProgress && (
                      <div className="mt-4">
                        <Progress value={Math.round((runtimeProgress.progress ?? 0) * 100)} />
                        <p className="mt-2 text-xs text-(--muted-foreground)">
                          {Math.round((runtimeProgress.progress ?? 0) * 100)}% ·{" "}
                          {copy.cpuRemainsAvailable}
                        </p>
                      </div>
                    )}
                    {(runtimeError ||
                      runtimeRestartRequired ||
                      (nvidiaRuntime.installed && !nvidiaRuntime.active)) && (
                      <p role="status" className="mt-3 text-sm text-(--muted-foreground)">
                        {runtimeError ??
                          (runtimeRestartRequired
                            ? copy.restartToApplyNvidia
                            : copy.nvidiaNotActive)}
                      </p>
                    )}
                  </div>
                )}
                <div className="rounded-2xl border border-(--border) bg-(--surface-muted) p-5">
                  <div className="flex items-end justify-between gap-4">
                    <Metric
                      label={copy.omniVoiceFiles}
                      value={modelReady ? copy.verifiedAssets : copy.unverifiedAssets}
                    />
                    {modelProgress !== null && (
                      <span className="font-mono text-lg font-semibold text-(--accent)">
                        {`${modelProgress}%`}
                      </span>
                    )}
                  </div>
                  <Progress value={modelProgress} className="mt-5" />
                  {!modelReady && (
                    <p className="mt-3 text-xs text-(--muted-foreground)">
                      {copy.modelNotDownloaded}
                    </p>
                  )}
                </div>
                <div className="mt-5 grid gap-3 md:grid-cols-3">
                  {assets.map((asset) => (
                    <div
                      key={asset}
                      className="flex items-center gap-3 rounded-xl border border-(--border) bg-(--surface-muted) px-4 py-3"
                    >
                      <CheckCircle2
                        className={`size-4 ${modelReady ? "text-(--success)" : "text-(--muted-foreground)"}`}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{asset}</p>
                        <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-(--muted-foreground)">
                          {modelReady ? copy.assetReady : copy.unavailable}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-6 grid gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                  <Metric size="sm" label={copy.modelId} value={modelId} />
                  <Metric size="sm" label={copy.tokenizerId} value={tokenizerId} />
                  <Metric size="sm" label={copy.asrModelId} value={asrModelId} />
                  <Metric
                    size="sm"
                    label={copy.connection}
                    value={engineOnline ? copy.offlineEngine : copy.unavailable}
                  />
                  <Metric
                    size="sm"
                    label={copy.device}
                    value={backendLabel(providers?.[selectedProvider]?.backend ?? device, copy)}
                  />
                  {resources?.peak_rss_bytes != null && (
                    <Metric
                      size="sm"
                      label={copy.peakMemory}
                      value={formatMegabytes(resources.peak_rss_bytes)}
                    />
                  )}
                  {resources?.gpu_memory_bytes != null && (
                    <Metric
                      size="sm"
                      label={copy.gpuMemory}
                      value={formatMegabytes(resources.gpu_memory_bytes)}
                    />
                  )}
                  <Metric size="sm" label={copy.languages} value="EN · VI" />
                  <Metric size="sm" label={copy.sampleRate} value="24 KHZ" />
                </div>
                {(setupError || modelStatusError) && (
                  <div className="mt-5">
                    <ErrorMessage>{setupError ?? modelStatusError}</ErrorMessage>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>
        <TabsContent value="storage" className="grid gap-5 lg:grid-cols-2">
          {activeTab === "storage" && (
            <Card className="lg:col-span-2">
              <CardHeader>
                <div>
                  <SectionLabel>{copy.localStorage}</SectionLabel>
                  <CardTitle className="mt-2">{copy.appDataDirectory}</CardTitle>
                </div>
                <HardDrive className="size-5 text-(--accent)" />
              </CardHeader>
              <CardContent>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <code className="block flex-1 overflow-x-auto rounded-xl border border-(--border) bg-(--surface-muted) p-3.5 font-mono text-xs text-(--foreground)">
                    {dataDir ?? copy.loadingDataPath}
                  </code>
                  {dataDir && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleCopyDataDir}
                      className="shrink-0 gap-1.5"
                    >
                      {copiedDataDir ? (
                        <>
                          <Check className="size-3.5 text-(--success)" />
                          <span className="text-(--success)">{copy.appDataCopied}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" />
                          <span>{copy.copyAppData}</span>
                        </>
                      )}
                    </Button>
                  )}
                </div>
                <p className="mt-3 text-sm leading-6 text-(--muted-foreground)">
                  {copy.storageDescription}
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
        <TabsContent value="mcp" className="grid gap-5 lg:grid-cols-2">
          {activeTab === "mcp" && (
            <Card className="lg:col-span-2">
              <CardHeader>
                <div>
                  <SectionLabel>{copy.mcpSection}</SectionLabel>
                  <CardTitle className="mt-2">{copy.mcpTitle}</CardTitle>
                  <CardDescription className="mt-2">{copy.mcpDescription}</CardDescription>
                </div>
                <Settings2 className="size-5 text-(--accent)" />
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <SectionLabel>{copy.mcpClientLabel}</SectionLabel>
                  <Select
                    value={mcpClient}
                    items={mcpClients.map(([value, label]) => ({ value, label }))}
                    onValueChange={(value) => {
                      if (typeof value === "string") setMcpClient(value as McpClientId);
                    }}
                  >
                    <SelectTrigger aria-label={copy.mcpClientLabel} className="max-w-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {mcpClients.map(([id, name]) => (
                        <SelectItem key={id} value={id}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <SectionLabel>{copy.mcpConfigurationLabel}</SectionLabel>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleCopyMcpConfig}
                    disabled={!dataDir}
                    className="gap-1.5"
                  >
                    {copiedMcpConfig ? (
                      <>
                        <Check className="size-3.5 text-(--success)" />
                        <span className="text-(--success)">{copy.mcpConfigCopied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" />
                        <span>{copy.copyMcpConfig}</span>
                      </>
                    )}
                  </Button>
                </div>
                <pre className="mt-3 overflow-x-auto rounded-xl border border-(--border) bg-(--surface-muted) p-4 font-mono text-xs leading-6 text-(--foreground)">
                  <code>{mcpSetupConfig}</code>
                </pre>
                <p className="mt-3 text-sm leading-6 text-(--muted-foreground)">
                  {copy.mcpExecutableHelp}
                </p>
                <p className="mt-2 text-sm leading-6 text-(--muted-foreground)">
                  {copy.mcpClientHelp[mcpClient]}
                </p>
                <div className="mt-4 rounded-xl border border-(--border) bg-(--surface-muted) p-4">
                  <p className="text-sm leading-6 text-(--muted-foreground)">
                    {copy.mcpVieNeuHelp}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
          {activeTab === "mcp" && (
            <Card className="lg:col-span-2">
              <CardHeader>
                <div>
                  <SectionLabel>{copy.apiSection}</SectionLabel>
                  <CardTitle className="mt-2">{copy.apiTitle}</CardTitle>
                  <CardDescription className="mt-2">{copy.apiDescription}</CardDescription>
                </div>
                <Globe className="size-5 text-(--accent)" />
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <SectionLabel>{copy.apiStatusLabel}</SectionLabel>
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <span
                      className={`size-2 rounded-full ${localApi?.running ? "bg-(--success)" : "bg-(--muted-foreground)"}`}
                    />
                    {localApi?.running ? copy.apiStatusRunning : copy.apiStatusStopped}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <SectionLabel>{copy.apiBaseUrlLabel}</SectionLabel>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleCopyApiUrl}
                      className="gap-1.5"
                    >
                      {copiedApiUrl ? (
                        <>
                          <Check className="size-3.5 text-(--success)" />
                          <span className="text-(--success)">{copy.apiUrlCopied}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" />
                          <span>{copy.copyApiUrl}</span>
                        </>
                      )}
                    </Button>
                    <Button
                      variant={localApi?.running ? "secondary" : "default"}
                      size="sm"
                      onClick={localApi?.running ? onStopLocalApi : onStartLocalApi}
                      disabled={!localApi || isStartingLocalApi || isStoppingLocalApi}
                      className="gap-1.5"
                    >
                      {isStartingLocalApi || isStoppingLocalApi ? (
                        <>
                          <LoaderCircle className="size-3.5 animate-spin" />
                          <span>{isStartingLocalApi ? copy.apiStarting : copy.apiStopping}</span>
                        </>
                      ) : localApi?.running ? (
                        <>
                          <CircleStop className="size-3.5" />
                          <span>{copy.apiStop}</span>
                        </>
                      ) : (
                        <>
                          <Play className="size-3.5" />
                          <span>{copy.apiStart}</span>
                        </>
                      )}
                    </Button>
                  </div>
                </div>
                <code className="mt-3 block overflow-x-auto rounded-xl border border-(--border) bg-(--surface-muted) p-3.5 font-mono text-xs text-(--foreground)">
                  {localApiUrl}
                </code>
                {localApiError && (
                  <p className="mt-3 rounded-xl border border-(--destructive-border) bg-(--destructive-surface) px-3.5 py-3 text-sm leading-5 text-(--destructive)">
                    {localApiError}
                  </p>
                )}
                <p className="mt-3 text-sm leading-6 text-(--muted-foreground)">{copy.apiHelp}</p>
                <div className="mt-4 rounded-xl border border-(--border) bg-(--surface-muted) p-4">
                  <p className="text-sm leading-6 text-(--muted-foreground)">
                    {copy.apiTrustWarning}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

export { SettingsView };

function idleUnloadLabel(copy: UiCopy, seconds: number): string {
  if (seconds === 0) return copy.idleUnloadNever;
  return copy.idleUnloadMinutes.replace("{minutes}", String(seconds / 60));
}
