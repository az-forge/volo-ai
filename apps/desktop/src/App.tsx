import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getVersion } from "@tauri-apps/api/app";
import { appDataDir, homeDir, resolveResource } from "@tauri-apps/api/path";
import { open, save } from "@tauri-apps/plugin-dialog";
import { copyFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { open as shellOpen } from "@tauri-apps/plugin-shell";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AppShell } from "./components/shell/AppShell";
import { TransportBar } from "./components/shell/TransportBar";
import { UpdateBanner } from "./components/shell/UpdateBanner";
import { installSignedUpdate, type UpdateInstallPhase } from "./lib/app-updater";
import { ConfirmDialog } from "./components/ui/confirm-dialog";
import { AudioHistoryView } from "./components/views/AudioHistoryView";
import { LogsView } from "./components/views/LogsView";
import { SettingsView } from "./components/views/SettingsView";
import { SetupScreen } from "./components/views/SetupView";
import { TranscribeView } from "./components/views/TranscribeView";
import { VoiceProfilesView } from "./components/views/VoiceProfilesView";
import { WorkspaceView } from "./components/views/WorkspaceView";
import type { AppView } from "./lib/app-view";
import {
  fileName,
  formatDownloadProgress,
  formatDuration,
  preferredVoiceForLanguage,
  providerIsReady,
  resolveEmotionCues,
  toVoiceName,
  voiceNameFromFile,
  withErrorDetail,
} from "./lib/app-helpers";
import type { ImportStatus } from "./lib/app-types";
import {
  frontendDiagnosticsComplete,
  frontendDiagnosticsForExport,
  getFrontendDiagnostics,
  recordFrontendDiagnostic,
} from "./lib/diagnostics";
import { createUiCopy, setAppLanguage, type AppLanguage, type UiCopy } from "./lib/i18n";
import {
  SidecarClient,
  SidecarError,
  type AudioFormat,
  type AudioHistoryPage,
  type GenerationConfig,
  type InspectVideoResult,
  type Language,
  type ProgressEvent,
  type ProviderId,
  type RenameAudioHistoryResult,
  type RequestLog,
  type SeedVieNeuResult,
  type StatusResult,
  type SynthesisResult,
  type TranscribeSource,
  type TranscribeVideoResult,
  type VieNeuConfig,
  type VoiceKind,
  type VoiceMode,
  type VoiceProfile,
} from "./lib/sidecar";
import { applyTheme, readTheme, type ThemeMode } from "./lib/theme";
import { readIdleUnload, saveIdleUnload } from "./lib/idleUnload";
import { TRANSCRIBE_PHASE_SET, isSupportedVideoUrl } from "./lib/transcribe";
import {
  checkLatestRelease,
  clearDismissedTag,
  dismissUpdateTag,
  readDismissedTag,
  type UpdateCheckResult,
  UPDATE_CHECK_INTERVAL_MS,
} from "./lib/update-check";
import {
  DEFAULT_ADVANCED,
  DEFAULT_VIENEU,
  MAX_SESSION_TAKES,
  estimateSpeechSeconds,
  type AdvancedDraft,
  type TakeItem,
  type VieNeuDraft,
} from "./lib/workspace-model";

const client = new SidecarClient();
const STATUS_QUERY_KEY = ["sidecar", "status"] as const;
const VOICES_QUERY_KEY = ["sidecar", "voices"] as const;
const API_STATE_QUERY_KEY = ["sidecar", "local-api"] as const;
const AUDIO_HISTORY_QUERY_KEY = ["sidecar", "audio-history"] as const;

const BUNDLED_SEED_DIRECTORY = "resources/seed-voices";
// Set once VieNeu presets were seeded as profiles, so voices the user deletes stay deleted.
const VIENEU_SEEDED_KEY = "volo-ai.vieneu-presets-seeded";
type SeedImportResult = {
  imported: Array<{ id: string; name: string; language: string }>;
  skipped: Array<{ id: string; name: string; reason: string }>;
  errors: Array<{ id: string; message: string }>;
};

const DEFAULT_VIENEU_CONFIG: VieNeuConfig = {
  temperature: 0.8,
  top_k: 25,
  top_p: 0.95,
  repetition_penalty: 1.2,
  repetition_window: 64,
  do_sample: true,
};

function readAdvancedNumber(
  value: string,
  label: string,
  options: { integer?: boolean; positive?: boolean } = {},
): number | undefined {
  if (!value.trim()) return undefined;
  const number = Number(value);
  if (
    !Number.isFinite(number) ||
    (options.integer && !Number.isInteger(number)) ||
    (options.positive ? number <= 0 : number < 0)
  )
    throw new Error(`${label}: invalid value`);
  return number;
}

function readVieNeuConfig(draft: VieNeuDraft, invalidMessage: string): VieNeuConfig {
  const readRequired = (
    value: string,
    label: string,
    options: { integer?: boolean; positive?: boolean } = {},
  ) => {
    const number = readAdvancedNumber(value, label, options);
    if (number === undefined || (options.integer && !Number.isSafeInteger(number))) {
      throw new Error(invalidMessage);
    }
    return number;
  };
  const temperature = readRequired(draft.temperature, "temperature");
  const topK = readRequired(draft.top_k, "top_k", { integer: true, positive: true });
  const topP = readRequired(draft.top_p, "top_p", { positive: true });
  const repetitionPenalty = readRequired(draft.repetition_penalty, "repetition_penalty", {
    positive: true,
  });
  const repetitionWindow = readRequired(draft.repetition_window, "repetition_window", {
    integer: true,
  });
  const seed = draft.seed.trim() ? readRequired(draft.seed, "seed", { integer: true }) : undefined;
  if (topP > 1) throw new Error(invalidMessage);

  const config: VieNeuConfig = {};
  if (temperature !== DEFAULT_VIENEU_CONFIG.temperature) config.temperature = temperature;
  if (topK !== DEFAULT_VIENEU_CONFIG.top_k) config.top_k = topK;
  if (topP !== DEFAULT_VIENEU_CONFIG.top_p) config.top_p = topP;
  if (repetitionPenalty !== DEFAULT_VIENEU_CONFIG.repetition_penalty) {
    config.repetition_penalty = repetitionPenalty;
  }
  if (repetitionWindow !== DEFAULT_VIENEU_CONFIG.repetition_window) {
    config.repetition_window = repetitionWindow;
  }
  if (draft.do_sample !== DEFAULT_VIENEU_CONFIG.do_sample) config.do_sample = draft.do_sample;
  if (seed !== undefined) config.seed = seed;
  return config;
}

function readSynthesisLanguage(): Language {
  const saved =
    localStorage.getItem("volo-ai.synthesis-language") ?? localStorage.getItem("volo-ai.language");
  return saved === "vi" ? "vi" : "en";
}

function readProvider(): ProviderId {
  return typeof window !== "undefined" && localStorage.getItem("volo-ai.provider") === "omnivoice"
    ? "omnivoice"
    : "vieneu";
}

function srtFileName(title: string): string {
  const safe = title
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${(safe || "transcript").slice(0, 80)}.srt`;
}

function App() {
  const { t, i18n: translator } = useTranslation();
  const prefersReducedMotion = useReducedMotion();
  const [view, setView] = useState<AppView>("workspace");
  const [audioHistoryPage, setAudioHistoryPage] = useState(1);
  const [provider, setProvider] = useState<ProviderId>(readProvider);
  const [modelProgress, setModelProgress] = useState<Record<ProviderId, ProgressEvent | null>>({
    omnivoice: null,
    vieneu: null,
  });
  const [runtimeProgress, setRuntimeProgress] = useState<ProgressEvent | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [runtimeRestartRequired, setRuntimeRestartRequired] = useState(false);
  const [isExportingDiagnostics, setIsExportingDiagnostics] = useState(false);
  const [diagnosticsIncomplete, setDiagnosticsIncomplete] = useState(false);
  const [modelPreparationErrors, setModelPreparationErrors] = useState<
    Partial<Record<ProviderId, string>>
  >({});
  const [setupError, setSetupError] = useState<string | null>(null);
  const [language, setLanguage] = useState<Language>(readSynthesisLanguage);
  const [mode, setMode] = useState<VoiceMode>(() =>
    readProvider() === "vieneu" ? "preset" : "auto",
  );
  const [text, setText] = useState("The quietest tools often do the most important work.");
  const [speed, setSpeed] = useState(1);
  const [format, setFormat] = useState<AudioFormat>("wav");
  const [advanced, setAdvanced] = useState<AdvancedDraft>(DEFAULT_ADVANCED);
  const [advancedError, setAdvancedError] = useState<string | null>(null);
  const [vieneuAdvanced, setVieNeuAdvanced] = useState<VieNeuDraft>(DEFAULT_VIENEU);
  const [vieneuAdvancedError, setVieNeuAdvancedError] = useState<string | null>(null);
  const [refAudio, setRefAudio] = useState<string | null>(null);
  const [refText, setRefText] = useState("");
  const [deletingAudioFile, setDeletingAudioFile] = useState<string | null>(null);
  const [renamingAudioFile, setRenamingAudioFile] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isCancellingSeed, setIsCancellingSeed] = useState(false);
  const [seedProgress, setSeedProgress] = useState<ProgressEvent | null>(null);
  const [seedResult, setSeedResult] = useState<SeedVieNeuResult | null>(null);
  const [seedError, setSeedError] = useState<string | null>(null);
  const [voiceImportStatus, setVoiceImportStatus] = useState<ImportStatus | null>(null);
  const [seedImportStatus, setSeedImportStatus] = useState<ImportStatus | null>(null);
  const [deletingVoice, setDeletingVoice] = useState<string | null>(null);
  const [selectedVoice, setSelectedVoice] = useState(() =>
    readProvider() === "vieneu" ? "" : "auto",
  );
  const [profileName, setProfileName] = useState("");
  const [profileKind, setProfileKind] = useState<VoiceKind>("clone");
  const [profilePresetId, setProfilePresetId] = useState("");
  const [designInstruction, setDesignInstruction] = useState("");
  const [result, setResult] = useState<SynthesisResult | null>(null);
  const [transcribeUrl, setTranscribeUrl] = useState("");
  const [transcribePreview, setTranscribePreview] = useState<InspectVideoResult | null>(null);
  const [transcribeSource, setTranscribeSource] = useState<TranscribeSource>("whisper");
  const [transcribeSubtitleKey, setTranscribeSubtitleKey] = useState<string | null>(null);
  const [transcribeProgress, setTranscribeProgress] = useState<ProgressEvent | null>(null);
  const [transcribeResult, setTranscribeResult] = useState<TranscribeVideoResult | null>(null);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);
  const [transcribeSaved, setTranscribeSaved] = useState(false);
  const [isCancellingTranscribe, setIsCancellingTranscribe] = useState(false);
  const [preparingProviders, setPreparingProviders] = useState<ProviderId[]>([]);
  const [isCancelling, setIsCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<RequestLog[]>(() => client.getLogs());
  const [dataDir, setDataDir] = useState<string | null>(null);
  const [confirmDeleteName, setConfirmDeleteName] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(readTheme);
  const [takes, setTakes] = useState<TakeItem[]>([]);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(null);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [downloadStartedTag, setDownloadStartedTag] = useState<string | null>(null);
  const [installPhase, setInstallPhase] = useState<UpdateInstallPhase>({ kind: "idle" });
  const [dismissedUpdateTag, setDismissedUpdateTag] = useState<string | null>(() =>
    readDismissedTag(),
  );
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);
  const [manualUpdateFeedback, setManualUpdateFeedback] = useState<
    "none" | "current" | "unavailable"
  >("none");
  const bundledSeedImportStarted = useRef(false);
  const vieneuAutoSeedStarted = useRef(false);
  const providerDefaultApplied = useRef(false);
  const renderCancelled = useRef(false);
  const lastView = useRef<AppView>(view);
  const sidecarStopped = useRef(false);

  useEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => applyTheme("system");
    mediaQuery.addEventListener("change", listener);
    return () => mediaQuery.removeEventListener("change", listener);
  }, [theme]);

  const appLanguage: AppLanguage = translator.language === "vi" ? "vi" : "en";
  const copy: UiCopy = useMemo(() => createUiCopy(t), [t]);
  const queryClient = useQueryClient();
  const statusQuery = useQuery<StatusResult | null>({
    queryKey: STATUS_QUERY_KEY,
    queryFn: () => client.request<StatusResult>({ type: "status" }),
  });
  const engineStatus = statusQuery.data ?? null;
  const engineOnline = Boolean(engineStatus);
  const [idleUnloadSeconds, setIdleUnloadSeconds] = useState<number>(readIdleUnload);
  const sidecarIdleUnload = engineStatus?.idle_unload_seconds;
  useEffect(() => {
    // The sidecar starts with its default; send the saved choice whenever it differs,
    // including after a sidecar restart.
    if (!engineOnline || sidecarIdleUnload === idleUnloadSeconds) return;
    void client.setIdleUnload(idleUnloadSeconds).catch(() => undefined);
  }, [engineOnline, sidecarIdleUnload, idleUnloadSeconds]);
  const device = engineStatus?.device ?? "unknown";
  const voicesQuery = useQuery({
    queryKey: VOICES_QUERY_KEY,
    queryFn: () => client.request<{ voices: VoiceProfile[] }>({ type: "list_voices" }),
    enabled: engineOnline,
  });
  const voices = voicesQuery.data?.voices ?? [];
  const historyQuery = useQuery<AudioHistoryPage>({
    queryKey: [...AUDIO_HISTORY_QUERY_KEY, audioHistoryPage],
    queryFn: () =>
      client.request<AudioHistoryPage>({
        type: "list_audio_history",
        paginated: true,
        page: audioHistoryPage,
      }),
    enabled: view === "history",
  });
  const audioHistory = historyQuery.data?.items ?? [];
  const audioHistoryTotal = historyQuery.data?.total ?? 0;
  const audioHistoryPageCount = historyQuery.data?.page_count ?? 0;
  const isLoadingAudioHistory = historyQuery.isLoading || historyQuery.isRefetching;
  useEffect(() => {
    if (
      !historyQuery.isFetching &&
      historyQuery.data &&
      historyQuery.data.page !== audioHistoryPage
    ) {
      setAudioHistoryPage(historyQuery.data.page);
    }
  }, [audioHistoryPage, historyQuery.data, historyQuery.isFetching]);
  const isLoadingVoices = voicesQuery.isFetching;
  const voiceListError = voicesQuery.error
    ? voicesQuery.error instanceof Error
      ? voicesQuery.error.message
      : copy.couldNotLoadProfiles
    : null;
  const isRefreshingStatus = statusQuery.isFetching;
  const modelStatusError = statusQuery.error
    ? statusQuery.error instanceof Error
      ? statusQuery.error.message
      : translator.t("errors.engineUnavailable")
    : null;
  const prepareMutation = useMutation({
    mutationFn: (target: ProviderId) =>
      client.request<{ model_ready: boolean }>({ type: "prepare_model", provider: target }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: STATUS_QUERY_KEY }),
  });
  const seedImportMutation = useMutation({
    mutationFn: (seedDirectory: string) =>
      client.request<SeedImportResult>({ type: "import_seed_voices", seed_dir: seedDirectory }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: VOICES_QUERY_KEY }),
  });
  const seedVieNeuMutation = useMutation({
    mutationFn: () => client.request<SeedVieNeuResult>({ type: "seed_vieneu_voices" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: VOICES_QUERY_KEY }),
  });
  const runtimeInstallMutation = useMutation({
    mutationFn: () => client.request({ type: "install_nvidia_runtime" }),
    onSuccess: async () => {
      setRuntimeError(null);
      setRuntimeProgress(null);
      setRuntimeRestartRequired(true);
      await queryClient.invalidateQueries({ queryKey: STATUS_QUERY_KEY });
    },
    onError: (reason) => {
      setRuntimeProgress(null);
      if (!(reason instanceof Error && "code" in reason && reason.code === "cancelled")) {
        setRuntimeError(reason instanceof Error ? reason.message : copy.nvidiaInstallFailed);
      }
      void queryClient.invalidateQueries({ queryKey: STATUS_QUERY_KEY });
    },
  });
  const runtimeRemoveMutation = useMutation({
    mutationFn: () => client.request<{ removed: boolean }>({ type: "remove_nvidia_runtime" }),
    onSuccess: async () => {
      setRuntimeError(null);
      setRuntimeRestartRequired(true);
      await queryClient.invalidateQueries({ queryKey: STATUS_QUERY_KEY });
    },
    onError: (reason) =>
      setRuntimeError(reason instanceof Error ? reason.message : copy.nvidiaRemoveFailed),
  });
  const importVoiceMutation = useMutation({
    mutationFn: (request: { name: string; path: string; language: Language }) =>
      client.request({
        type: "save_voice",
        name: request.name,
        ref_audio: request.path,
        language: request.language,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: VOICES_QUERY_KEY }),
  });
  type SaveProfileRequest =
    | { kind: "vieneu_preset"; name: string; presetId: string }
    | { kind: "design"; name: string; instruction: string; language: Language }
    | { kind: "clone"; name: string; refAudio: string; refText?: string; language: Language };
  const saveProfileMutation = useMutation({
    mutationFn: (request: SaveProfileRequest) => {
      if (request.kind === "vieneu_preset") {
        return client.request({
          type: "save_vieneu_preset",
          name: request.name,
          preset_id: request.presetId,
        });
      }
      if (request.kind === "design") {
        return client.saveDesignVoice(request.name, request.instruction, request.language);
      }
      return client.request({
        type: "save_voice",
        name: request.name,
        ref_audio: request.refAudio,
        ref_text: request.refText,
        language: request.language,
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: VOICES_QUERY_KEY }),
  });
  const deleteProfileMutation = useMutation({
    mutationFn: async (name: string) => {
      const response = await client.request<{ deleted: boolean }>({ type: "delete_voice", name });
      if (!response.deleted) throw new Error(copy.couldNotDeleteVoice);
      return name;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: VOICES_QUERY_KEY }),
  });
  const apiStateQuery = useQuery({
    queryKey: API_STATE_QUERY_KEY,
    queryFn: () => client.apiStatus(),
    enabled: view === "settings" && engineOnline,
  });
  const localApi = apiStateQuery.data ?? null;
  const [localApiError, setLocalApiError] = useState<string | null>(null);
  const apiStartMutation = useMutation({
    mutationFn: () => client.startLocalApi(),
    onSuccess: (state) => {
      setLocalApiError(null);
      queryClient.setQueryData(API_STATE_QUERY_KEY, state);
    },
    onError: (reason) =>
      setLocalApiError(reason instanceof Error ? reason.message : copy.apiStartFailed),
  });
  const apiStopMutation = useMutation({
    mutationFn: () => client.stopLocalApi(),
    onSuccess: (state) => {
      setLocalApiError(null);
      queryClient.setQueryData(API_STATE_QUERY_KEY, state);
    },
    onError: (reason) =>
      setLocalApiError(reason instanceof Error ? reason.message : copy.apiStopFailed),
  });
  const synthesisMutation = useMutation({
    mutationFn: (request: { type: string; [key: string]: unknown }) =>
      client.request<SynthesisResult>(request),
    onSuccess: () => {
      setAudioHistoryPage(1);
      return queryClient.invalidateQueries({ queryKey: AUDIO_HISTORY_QUERY_KEY });
    },
  });
  const inspectMutation = useMutation({
    mutationFn: (url: string) => client.request<InspectVideoResult>({ type: "inspect_video", url }),
  });
  const transcribeMutation = useMutation({
    mutationFn: (input: { url: string; source: TranscribeSource; subtitleKey: string | null }) =>
      client.request<TranscribeVideoResult>({
        type: "transcribe_video",
        url: input.url,
        source: input.source,
        ...(input.source === "subtitles" ? { subtitle_key: input.subtitleKey } : {}),
      }),
  });
  const deleteHistoryMutation = useMutation({
    mutationFn: async (audioId: string) => {
      const response = await client.request<{ deleted: boolean }>({
        type: "delete_audio_history",
        file_name: audioId,
      });
      if (!response.deleted) throw new Error(copy.audioHistoryDeleteFailed);
      return audioId;
    },
    onSuccess: async (_, audioId) => {
      queryClient.setQueryData<AudioHistoryPage>(
        [...AUDIO_HISTORY_QUERY_KEY, audioHistoryPage],
        (current) => {
          if (!current?.items.some((item) => item.id === audioId)) return current;
          return {
            ...current,
            items: current.items.filter((item) => item.id !== audioId),
            total: Math.max(0, current.total - 1),
          };
        },
      );
      await queryClient.invalidateQueries({ queryKey: AUDIO_HISTORY_QUERY_KEY });
      setTakes((current) => current.filter((take) => fileName(take.audioPath) !== audioId));
      if (result && fileName(result.audio_path) === audioId) {
        setResult(null);
        setActiveTakeId(null);
      }
    },
  });
  const renameHistoryMutation = useMutation({
    mutationFn: (request: { fileName: string; newName: string }) =>
      client.request<RenameAudioHistoryResult>({
        type: "rename_audio_history",
        file_name: request.fileName,
        new_name: request.newName,
      }),
    onSuccess: async (response, request) => {
      await queryClient.resetQueries({ queryKey: AUDIO_HISTORY_QUERY_KEY });
      setTakes((current) =>
        current.map((take) =>
          fileName(take.audioPath) === request.fileName
            ? { ...take, audioPath: response.audio_path }
            : take,
        ),
      );
      setResult((current) =>
        current && fileName(current.audio_path) === request.fileName
          ? { ...current, audio_path: response.audio_path }
          : current,
      );
    },
  });
  const historyLoadError = historyQuery.error
    ? historyQuery.error instanceof Error
      ? `${copy.audioHistoryLoadFailed}: ${historyQuery.error.message}`
      : copy.audioHistoryLoadFailed
    : null;
  const audioHistoryError = renameHistoryMutation.error
    ? renameHistoryMutation.error instanceof Error
      ? `${copy.audioHistoryRenameFailed}: ${renameHistoryMutation.error.message}`
      : copy.audioHistoryRenameFailed
    : deleteHistoryMutation.error
      ? deleteHistoryMutation.error instanceof Error
        ? `${copy.audioHistoryDeleteFailed}: ${deleteHistoryMutation.error.message}`
        : copy.audioHistoryDeleteFailed
      : historyLoadError;
  const isPreparing = preparingProviders.length > 0;
  const isSavingProfile = saveProfileMutation.isPending;
  const isImportingVoice = importVoiceMutation.isPending;
  const isImportingSeed = seedImportMutation.isPending;
  const isSeedingVieNeu = seedVieNeuMutation.isPending;
  const isGenerating = synthesisMutation.isPending;
  const providerStatuses = engineStatus?.providers ?? null;
  const allProvidersReady = Boolean(
    providerStatuses &&
    providerIsReady(providerStatuses.omnivoice) &&
    providerIsReady(providerStatuses.vieneu),
  );
  const modelReady = providerStatuses
    ? providerIsReady(providerStatuses[provider])
    : provider === "omnivoice" && Boolean(engineStatus?.model_ready);
  const omniVoiceReady = providerStatuses
    ? providerIsReady(providerStatuses.omnivoice)
    : Boolean(engineStatus?.model_ready);
  // The first model download that is running, for the sidebar's engine card.
  const downloadingProvider = preparingProviders[0];
  const sidebarDownload = downloadingProvider
    ? {
        label: downloadingProvider === "vieneu" ? copy.providerVieNeu : copy.providerOmni,
        progress: modelProgress[downloadingProvider]?.progress ?? null,
        detail: formatDownloadProgress(modelProgress[downloadingProvider]),
      }
    : null;
  const presetVoices = engineStatus?.providers?.vieneu?.preset_voices ?? [];

  useEffect(() => {
    if (providerDefaultApplied.current || !engineStatus) return;
    providerDefaultApplied.current = true;
    if (localStorage.getItem("volo-ai.provider")) return;
    const next: ProviderId = providerStatuses?.omnivoice?.model_ready ? "omnivoice" : "vieneu";
    localStorage.setItem("volo-ai.provider", next);
    setProvider(next);
    if (next === "omnivoice") {
      setMode("auto");
      setSelectedVoice("auto");
    } else {
      setMode("preset");
      setSelectedVoice(engineStatus.providers?.vieneu?.default_voice ?? "");
    }
  }, [engineStatus, providerStatuses]);
  // The sidebar keeps showing an available update after its banner is dismissed.
  const availableUpdate = updateResult?.kind === "available" ? updateResult : null;
  const visibleUpdate =
    availableUpdate && availableUpdate.tag !== dismissedUpdateTag ? availableUpdate : null;

  async function importBundledSeedVoices() {
    if (bundledSeedImportStarted.current) return;
    bundledSeedImportStarted.current = true;
    try {
      const seedDirectory = await resolveResource(BUNDLED_SEED_DIRECTORY);
      const imported = await seedImportMutation.mutateAsync(seedDirectory);
      if (imported.errors.length) {
        console.warn("[volo-ai] Some bundled voice seeds could not be imported", imported.errors);
      }
    } catch (reason) {
      bundledSeedImportStarted.current = false;
      console.warn("[volo-ai] Could not import bundled voice seeds", reason);
    }
  }

  useEffect(() => {
    const unsubscribe = client.onProgress((event) => {
      if (event.phase === "seed_vieneu") setSeedProgress(event);
      else if (event.phase === "nvidia_runtime") setRuntimeProgress(event);
      else if (TRANSCRIBE_PHASE_SET.has(event.phase)) setTranscribeProgress(event);
      else if (event.provider) {
        const target = event.provider;
        setModelProgress((current) => ({ ...current, [target]: event }));
      }
    });
    const unsubscribeLogs = client.onLog((entry) => {
      setLogs(client.getLogs());
      if (entry.operation === "sidecar_exit" && entry.id.startsWith("sidecar-exit-")) {
        sidecarStopped.current = true;
        queryClient.setQueryData<StatusResult | null>(STATUS_QUERY_KEY, null);
      } else if (sidecarStopped.current && entry.status === "success" && /^\d+$/.test(entry.id)) {
        sidecarStopped.current = false;
        if (entry.operation !== "status") {
          void queryClient.invalidateQueries({ queryKey: STATUS_QUERY_KEY });
        }
      }
    });
    return () => {
      unsubscribe();
      unsubscribeLogs();
      void client.stop();
    };
  }, []);

  useEffect(() => {
    // Check at every launch and again on an interval, so a release published
    // while the app is open still shows up. A failed check keeps what is known.
    const check = () => {
      void getVersion()
        .catch(() => null)
        .then((version) => checkLatestRelease(version))
        .then((result) =>
          setUpdateResult((previous) =>
            result.kind === "unavailable" && previous ? previous : result,
          ),
        )
        .catch(() => {});
    };
    check();
    const timer = window.setInterval(check, UPDATE_CHECK_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      const name = event.error instanceof Error ? event.error.name : "Error";
      recordFrontendDiagnostic(
        "frontend_error",
        name,
        undefined,
        "An unhandled frontend error occurred.",
      );
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const name = event.reason instanceof Error ? event.reason.name : "UnhandledRejection";
      recordFrontendDiagnostic(
        "frontend_error",
        name,
        undefined,
        "An unhandled frontend promise rejection occurred.",
      );
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  useEffect(() => {
    if (!engineStatus) return;
    client.hydrateDiagnostics([...(engineStatus.diagnostics ?? []), ...getFrontendDiagnostics()]);
  }, [engineStatus]);

  // Bundled OmniVoice seeds import whichever provider is selected.
  useEffect(() => {
    if (omniVoiceReady) void importBundledSeedVoices();
  }, [omniVoiceReady]);

  useEffect(() => {
    const loadedVoices = voicesQuery.data?.voices;
    if (!loadedVoices) return;
    setSelectedVoice((current) => {
      if (mode !== "profile") return current;
      const selected = loadedVoices.find((voice) => voice.name === current);
      if (selected?.kind === "vieneu_preset") return current;
      return selected?.language === language
        ? current
        : preferredVoiceForLanguage(loadedVoices, language);
    });
  }, [voicesQuery.data, language, mode]);

  useEffect(() => {
    if (view !== "settings") return;
    void appDataDir()
      .then(setDataDir)
      .catch(() => setDataDir(copy.unavailable));
  }, [view]);

  useEffect(() => {
    const enteringProfiles = view === "profiles" && lastView.current !== "profiles";
    lastView.current = view;
    if (enteringProfiles && engineOnline && voicesQuery.data) void voicesQuery.refetch();
  }, [view, engineOnline, voicesQuery.data, voicesQuery.refetch]);

  useEffect(() => {
    if (provider !== "vieneu" || !engineStatus) return;
    const defaultVoice = engineStatus.providers?.vieneu?.default_voice;
    const manifestVoices = engineStatus.providers?.vieneu?.preset_voices ?? [];
    setMode((current) => (current === "profile" || current === "file" ? current : "preset"));
    setSelectedVoice((current) => {
      const savedPreset = voices.find((voice) => voice.name === current);
      return savedPreset?.kind === "vieneu_preset" ||
        manifestVoices.some((voice) => voice.id === current)
        ? current
        : (defaultVoice ?? "");
    });
  }, [provider, engineStatus, voices]);

  useEffect(() => {
    const manifestVoices = engineStatus?.providers?.vieneu?.preset_voices ?? [];
    if (manifestVoices.some((voice) => voice.id === profilePresetId)) return;
    const defaultVoice = engineStatus?.providers?.vieneu?.default_voice;
    setProfilePresetId(
      manifestVoices.some((voice) => voice.id === defaultVoice)
        ? defaultVoice!
        : (manifestVoices[0]?.id ?? ""),
    );
  }, [engineStatus, profilePresetId]);

  async function prepareModels(targets: ProviderId[]) {
    const requested = [...new Set(targets)];
    if (!requested.length) return;
    setSetupError(null);
    setModelPreparationErrors((current) => {
      const next = { ...current };
      requested.forEach((target) => delete next[target]);
      return next;
    });
    setModelProgress((current) => {
      const next = { ...current };
      requested.forEach((target) => {
        next[target] = null;
      });
      return next;
    });
    setPreparingProviders((current) => [...new Set([...current, ...requested])]);
    await Promise.all(
      requested.map(async (target) => {
        try {
          await prepareMutation.mutateAsync(target);
          if (target === "omnivoice") {
            await importBundledSeedVoices();
          } else if (target === provider) {
            await queryClient.invalidateQueries({ queryKey: VOICES_QUERY_KEY });
          }
        } catch (reason) {
          setModelPreparationErrors((current) => ({
            ...current,
            [target]:
              reason instanceof SidecarError && reason.code === "download_unavailable"
                ? translator.t("errors.modelDownloadUnavailable")
                : reason instanceof Error
                  ? reason.message
                  : translator.t("errors.modelSetupFailed"),
          }));
        } finally {
          setPreparingProviders((current) => current.filter((item) => item !== target));
        }
      }),
    );
  }

  async function prepareModel(target: ProviderId = provider) {
    await prepareModels([target]);
  }

  async function refreshModelStatus() {
    await statusQuery.refetch();
  }

  async function checkForUpdatesManually() {
    if (isCheckingUpdates) return;
    setIsCheckingUpdates(true);
    setManualUpdateFeedback("none");
    const installedVersion = await getVersion().catch(() => null);
    const result = await checkLatestRelease(installedVersion);
    setUpdateResult(result);
    setIsCheckingUpdates(false);
    if (result.kind === "unavailable") {
      setManualUpdateFeedback("unavailable");
    } else if (result.kind !== "available") {
      setManualUpdateFeedback("current");
    } else if (result.tag === dismissedUpdateTag) {
      clearDismissedTag();
      setDismissedUpdateTag(null);
    }
  }

  function dismissUpdateBanner() {
    if (!visibleUpdate) return;
    dismissUpdateTag(visibleUpdate.tag);
    setDismissedUpdateTag(visibleUpdate.tag);
  }

  async function openUpdateRelease() {
    if (!availableUpdate) return;
    try {
      await shellOpen(availableUpdate.url);
    } catch {
      recordFrontendDiagnostic(
        "frontend_error",
        "release_link_open_failed",
        undefined,
        "Could not open the release page.",
      );
    }
  }

  async function installUpdate() {
    if (!availableUpdate) return;
    if (installPhase.kind !== "idle" && installPhase.kind !== "manual") return;
    try {
      await installSignedUpdate(availableUpdate.tag, setInstallPhase, () => client.stop());
      setInstallPhase({ kind: "manual", reason: "unsupported" });
    } catch (reason) {
      recordFrontendDiagnostic(
        "frontend_error",
        "app_update_failed",
        undefined,
        reason instanceof Error ? reason.message : String(reason),
      );
      setInstallPhase({ kind: "manual", reason: "failed" });
      void queryClient.invalidateQueries({ queryKey: STATUS_QUERY_KEY });
    }
  }

  async function downloadUpdateInstaller() {
    if (!availableUpdate?.downloadUrl) return;
    try {
      await shellOpen(availableUpdate.downloadUrl);
      setDownloadStartedTag(availableUpdate.tag);
    } catch {
      recordFrontendDiagnostic(
        "frontend_error",
        "release_download_open_failed",
        undefined,
        "Could not open the installer download.",
      );
      await openUpdateRelease();
    }
  }

  async function openCommunityPage(page: "ideas" | "repository" | "kofi") {
    const url =
      page === "ideas"
        ? "https://github.com/az-forge/volo-ai/discussions/categories/ideas"
        : page === "kofi"
          ? "https://ko-fi.com/n2q1910"
          : "https://github.com/az-forge/volo-ai";
    try {
      await shellOpen(url);
    } catch {
      recordFrontendDiagnostic(
        "frontend_error",
        "community_link_open_failed",
        undefined,
        "Could not open the community page.",
      );
    }
  }

  async function cancelModelPreparation() {
    if (!isPreparing) return;
    setIsCancelling(true);
    try {
      await client.cancelPreparation();
    } catch (reason) {
      setSetupError(
        reason instanceof Error ? reason.message : translator.t("errors.modelSetupFailed"),
      );
    } finally {
      setIsCancelling(false);
    }
  }

  async function refreshVoices() {
    await voicesQuery.refetch();
  }

  async function refreshAudioHistory() {
    deleteHistoryMutation.reset();
    renameHistoryMutation.reset();
    await queryClient.resetQueries({ queryKey: AUDIO_HISTORY_QUERY_KEY });
  }

  function changeAudioHistoryPage(page: number) {
    if (page === audioHistoryPage || historyQuery.isFetching) return;
    deleteHistoryMutation.reset();
    renameHistoryMutation.reset();
    setAudioHistoryPage(page);
  }

  function navigateTo(nextView: AppView) {
    if (nextView === view) return;
    if (nextView === "history") {
      deleteHistoryMutation.reset();
      renameHistoryMutation.reset();
      setAudioHistoryPage(1);
      queryClient.removeQueries({ queryKey: AUDIO_HISTORY_QUERY_KEY });
    }
    setView(nextView);
  }

  function changeAppLanguage(next: AppLanguage) {
    setAppLanguage(next);
  }

  function changeProvider(next: ProviderId) {
    if (providerStatuses && !providerIsReady(providerStatuses[next])) return;
    setProvider(next);
    localStorage.setItem("volo-ai.provider", next);
    navigateTo("workspace");
    setSetupError(null);
    setError(null);
    setResult(null);
    setRefAudio(null);
    if (next === "omnivoice") {
      setMode("auto");
      setSelectedVoice("auto");
    } else {
      setMode("preset");
      setSelectedVoice(engineStatus?.providers?.vieneu?.default_voice ?? "");
    }
    void queryClient.invalidateQueries({ queryKey: VOICES_QUERY_KEY });
  }

  function changeSynthesisLanguage(next: Language) {
    setLanguage(next);
    localStorage.setItem("volo-ai.synthesis-language", next);
    if (mode === "profile") {
      setSelectedVoice((current) => {
        const selected = voices.find((voice) => voice.name === current);
        if (selected?.kind === "vieneu_preset") return current;
        return selected?.language === next ? current : preferredVoiceForLanguage(voices, next);
      });
    }
  }

  function changeVoiceSelection(value: string) {
    if (value === "auto") {
      setMode("auto");
      setSelectedVoice("auto");
      return;
    }
    if (value === "file") {
      setMode("file");
      return;
    }
    const separator = value.indexOf(":");
    const kind = separator >= 0 ? value.slice(0, separator) : "profile";
    const name = separator >= 0 ? value.slice(separator + 1) : value;
    setMode(kind === "preset" ? "preset" : "profile");
    setSelectedVoice(name);
  }

  async function chooseReference() {
    const selected = await open({
      multiple: false,
      directory: false,
      filters: [{ name: "Audio", extensions: ["wav", "mp3", "flac", "ogg"] }],
    });
    if (typeof selected === "string") setRefAudio(selected);
  }

  async function importVoiceFile() {
    if (!omniVoiceReady) {
      setVoiceImportStatus({ message: copy.omnivoiceProfileRequired, tone: "error" });
      return;
    }
    let selected: string | string[] | null;
    try {
      selected = await open({
        multiple: false,
        directory: false,
        filters: [{ name: "Audio", extensions: ["wav", "mp3", "flac", "ogg"] }],
      });
    } catch (reason) {
      setVoiceImportStatus({
        message: reason instanceof Error ? reason.message : copy.voiceImportFailed,
        tone: "error",
      });
      return;
    }
    if (typeof selected !== "string") return;
    const name = voiceNameFromFile(selected);
    if (voices.some((voice) => voice.name === name)) {
      setVoiceImportStatus({
        message: `${copy.voiceImportSkipped}: ${name}`,
        tone: "success",
      });
      return;
    }
    setVoiceImportStatus(null);
    setSeedImportStatus(null);
    setProfileError(null);
    try {
      await importVoiceMutation.mutateAsync({ name, path: selected, language });
      setRefAudio(selected);
      setVoiceImportStatus({
        message: `${copy.voiceImportCompleted}: ${name}`,
        tone: "success",
      });
    } catch (reason) {
      setVoiceImportStatus({
        message: reason instanceof Error ? reason.message : copy.voiceImportFailed,
        tone: "error",
      });
    }
  }

  async function importSeedFolder() {
    if (!omniVoiceReady) {
      setSeedImportStatus({ message: copy.omnivoiceProfileRequired, tone: "error" });
      return;
    }
    let selected: string | string[] | null;
    try {
      selected = await open({ multiple: false, directory: true });
    } catch (reason) {
      setSeedImportStatus({
        message: reason instanceof Error ? reason.message : copy.seedImportFailed,
        tone: "error",
      });
      return;
    }
    if (typeof selected !== "string") return;
    setSeedImportStatus(null);
    setVoiceImportStatus(null);
    try {
      const result = await seedImportMutation.mutateAsync(selected);
      if (!result.imported.length && !result.skipped.length && !result.errors.length) {
        setSeedImportStatus({ message: copy.noSeedVoicesFound, tone: "error" });
      } else {
        setSeedImportStatus({
          message: `${copy.seedImportCompleted}: ${result.imported.length} ${copy.seedImported}, ${result.skipped.length} ${copy.seedSkipped}, ${result.errors.length} ${copy.seedErrors}`,
          tone: result.errors.length ? "error" : "success",
        });
      }
    } catch (reason) {
      setSeedImportStatus({
        message: reason instanceof Error ? reason.message : copy.seedImportFailed,
        tone: "error",
      });
    }
  }

  async function seedVieNeuVoices(): Promise<SeedVieNeuResult | null> {
    setIsCancellingSeed(false);
    setSeedProgress(null);
    setSeedResult(null);
    setSeedError(null);
    setVoiceImportStatus(null);
    setSeedImportStatus(null);
    try {
      const result = await seedVieNeuMutation.mutateAsync();
      setSeedResult(result);
      return result;
    } catch (reason) {
      setSeedError(reason instanceof Error ? reason.message : copy.seedVieNeuFailed);
      return null;
    } finally {
      setIsCancellingSeed(false);
    }
  }

  // Once both models are ready, turn every VieNeu preset into a profile that
  // OmniVoice can also clone, so a fresh install starts with a voice library.
  useEffect(() => {
    if (!allProvidersReady || vieneuAutoSeedStarted.current) return;
    if (localStorage.getItem(VIENEU_SEEDED_KEY)) return;
    vieneuAutoSeedStarted.current = true;
    void seedVieNeuVoices().then((result) => {
      if (result && !result.cancelled && !result.failed.length && !result.unfinished.length) {
        localStorage.setItem(VIENEU_SEEDED_KEY, "1");
      }
    });
  }, [allProvidersReady]);

  async function cancelSeedVieNeuVoices() {
    setIsCancellingSeed(true);
    try {
      await client.cancelSeed();
    } catch (reason) {
      setSeedError(reason instanceof Error ? reason.message : copy.seedVieNeuFailed);
      setIsCancellingSeed(false);
    }
  }

  async function synthesize() {
    setError(null);
    if (!text.trim()) return setError(copy.enterText);
    if (mode === "profile" && !selectedVoice) return setError(copy.selectProfile);
    if (provider === "omnivoice" && mode !== "auto" && mode !== "profile") {
      return setError(copy.selectProfile);
    }
    if (provider === "vieneu" && mode === "preset" && !selectedVoice) {
      return setError(copy.selectProfile);
    }
    if (provider === "vieneu" && mode === "file" && !refAudio) {
      return setError(copy.chooseReferenceError);
    }
    if (provider === "vieneu" && mode === "auto") return setError(copy.selectProfile);
    let steps: number | undefined;
    let duration: number | undefined;
    let generationConfig: GenerationConfig = {};
    let vieneuConfig: VieNeuConfig = {};
    if (provider === "omnivoice") {
      try {
        steps = readAdvancedNumber(advanced.steps, copy.diffusionSteps, {
          integer: true,
          positive: true,
        });
        if (steps === undefined) throw new Error(copy.invalidSteps);
        duration = readAdvancedNumber(advanced.duration, copy.fixedDuration, { positive: true });
        generationConfig = {
          guidance_scale: readAdvancedNumber(advanced.guidance_scale, copy.guidanceScale),
          t_shift: readAdvancedNumber(advanced.t_shift, copy.tShift),
          position_temperature: readAdvancedNumber(
            advanced.position_temperature,
            copy.positionTemperature,
          ),
          class_temperature: readAdvancedNumber(advanced.class_temperature, copy.classTemperature),
          layer_penalty_factor: readAdvancedNumber(
            advanced.layer_penalty_factor,
            copy.layerPenaltyFactor,
          ),
          denoise: advanced.denoise,
          preprocess_prompt: advanced.preprocess_prompt,
          postprocess_output: advanced.postprocess_output,
          audio_chunk_duration: readAdvancedNumber(
            advanced.audio_chunk_duration,
            copy.chunkDuration,
            { positive: true },
          ),
          audio_chunk_threshold: readAdvancedNumber(
            advanced.audio_chunk_threshold,
            copy.chunkThreshold,
            { positive: true },
          ),
          pad_duration: readAdvancedNumber(advanced.pad_duration, copy.padDuration),
          fade_duration: readAdvancedNumber(advanced.fade_duration, copy.fadeDuration),
        };
      } catch (reason) {
        setAdvancedError(reason instanceof Error ? reason.message : copy.invalidAdvancedValue);
        return;
      }
    } else {
      try {
        vieneuConfig = readVieNeuConfig(vieneuAdvanced, copy.invalidVieNeuSettings);
      } catch {
        setVieNeuAdvancedError(copy.invalidVieNeuSettings);
        return;
      }
    }
    setAdvancedError(null);
    setVieNeuAdvancedError(null);
    try {
      const request: { type: string; [key: string]: unknown } = {
        type: "synthesize",
        provider,
        text: provider === "vieneu" ? resolveEmotionCues(text) : text,
        language,
        voice: mode,
        format,
      };
      if (provider === "omnivoice") {
        Object.assign(request, {
          voice_name: mode === "profile" ? selectedVoice : undefined,
          speed,
          steps,
          duration,
          normalize_text: advanced.normalize_text,
          generation_config: generationConfig,
        });
      } else {
        if (Object.keys(vieneuConfig).length) request.vieneu_config = vieneuConfig;
        if (mode === "preset") {
          request.preset_id = selectedVoice;
        } else if (mode === "profile") {
          request.voice_name = selectedVoice;
        } else {
          request.ref_audio = refAudio;
        }
      }
      renderCancelled.current = false;
      const response = await synthesisMutation.mutateAsync(request);
      setResult(response);
      const presetId =
        mode === "preset"
          ? selectedVoice
          : voices.find((voice) => voice.name === selectedVoice && voice.kind === "vieneu_preset")
              ?.preset_id;
      const activeVoiceLabel = presetId
        ? (presetVoices.find((p) => p.id === presetId)?.name ?? selectedVoice)
        : mode === "profile"
          ? selectedVoice
          : refAudio
            ? fileName(refAudio)
            : copy.autoVoice;
      const newTake: TakeItem = {
        id: String(Date.now()),
        timestamp: Date.now(),
        provider,
        voiceName: activeVoiceLabel,
        format: response.format,
        audioPath: response.audio_path,
        text,
      };
      setTakes((prev) => [newTake, ...prev.slice(0, MAX_SESSION_TAKES - 1)]);
      setActiveTakeId(newTake.id);
    } catch (reason) {
      if (renderCancelled.current) return;
      setError(reason instanceof Error ? reason.message : copy.synthesisFailed);
    }
  }

  async function cancelRender() {
    renderCancelled.current = true;
    if (await client.cancelSynthesis()) {
      // Restarting the engine also stops the local API server it hosts.
      void queryClient.invalidateQueries({ queryKey: API_STATE_QUERY_KEY });
      return;
    }
    renderCancelled.current = false;
    setError(copy.cancelRenderBusy);
  }

  function handleSelectTake(take: TakeItem) {
    setActiveTakeId(take.id);
    setResult({ audio_path: take.audioPath, format: take.format });
  }

  function handleClearLogs() {
    client.clearLogs();
    setLogs([]);
    setDiagnosticsIncomplete(false);
    void client
      .request<{ cleared: boolean; diagnostics_complete?: boolean }>({ type: "clear_diagnostics" })
      .then((result) => {
        client.clearLogs();
        setLogs([]);
        setDiagnosticsIncomplete(result.diagnostics_complete === false);
      })
      .catch(() => setDiagnosticsIncomplete(true));
  }

  async function handleExportDiagnostics() {
    setIsExportingDiagnostics(true);
    setDiagnosticsIncomplete(false);
    try {
      const homePath = await homeDir().catch(() => null);
      const frontendEvents = frontendDiagnosticsForExport(homePath);
      const frontendComplete = frontendDiagnosticsComplete() && homePath !== null;
      let report: unknown;
      try {
        report = await client.request({
          type: "get_diagnostics",
          frontend_events: frontendEvents,
          frontend_complete: frontendComplete,
        });
        if (
          typeof report === "object" &&
          report !== null &&
          "diagnostics_complete" in report &&
          report.diagnostics_complete === false
        ) {
          setDiagnosticsIncomplete(true);
        }
      } catch {
        report = {
          format: 1,
          created_at: new Date().toISOString(),
          app_version: await getVersion().catch(() => "unknown"),
          platform: { os: navigator.platform, architecture: "unknown" },
          runtime: { state: "unavailable" },
          diagnostics_complete: false,
          events: frontendEvents,
        };
        setDiagnosticsIncomplete(true);
      }
      const destination = await save({
        defaultPath: "volo-ai-diagnostics.json",
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (typeof destination === "string") {
        await writeTextFile(destination, JSON.stringify(report, null, 2));
      }
    } catch {
      setDiagnosticsIncomplete(true);
      setError(copy.exportFailed);
    } finally {
      setIsExportingDiagnostics(false);
    }
  }

  function cancelRuntimeInstall() {
    void client
      .cancelNvidiaRuntime()
      .catch((reason) =>
        setRuntimeError(reason instanceof Error ? reason.message : copy.nvidiaInstallFailed),
      );
  }

  function changeIdleUnload(next: number) {
    saveIdleUnload(next);
    setIdleUnloadSeconds(next);
  }

  function changeTheme(next: ThemeMode) {
    setTheme(next);
    applyTheme(next);
  }

  async function saveProfile() {
    if (profileKind !== "vieneu_preset" && !omniVoiceReady) {
      const message = copy.omnivoiceProfileRequired;
      setError(message);
      setProfileError(message);
      return;
    }
    if (!profileName.trim()) {
      const message = copy.profileNameRequired;
      setError(message);
      setProfileError(message);
      return;
    }
    if (profileKind === "clone" && !refAudio) {
      const message = copy.chooseReferenceError;
      setError(message);
      setProfileError(message);
      return;
    }
    if (profileKind === "design" && !designInstruction.trim()) {
      const message = copy.designProfileInstructionRequired;
      setError(message);
      setProfileError(message);
      return;
    }
    if (
      profileKind === "vieneu_preset" &&
      !presetVoices.some((voice) => voice.id === profilePresetId)
    ) {
      const message = copy.vieneuPresetCatalogUnavailable;
      setError(message);
      setProfileError(message);
      return;
    }
    setProfileError(null);
    const name = toVoiceName(profileName) || profileName.trim();
    try {
      let request: SaveProfileRequest;
      if (profileKind === "vieneu_preset") {
        request = {
          kind: "vieneu_preset",
          name,
          presetId: profilePresetId,
        };
      } else if (profileKind === "design") {
        request = {
          kind: "design",
          name,
          instruction: designInstruction.trim(),
          language,
        };
      } else {
        request = {
          kind: "clone",
          name,
          refAudio: refAudio!,
          refText: refText || undefined,
          language,
        };
      }
      await saveProfileMutation.mutateAsync(request);
      setProfileName("");
      setDesignInstruction("");
      setError(null);
      setProfileError(null);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : copy.couldNotSaveVoice;
      setError(message);
      setProfileError(message);
    }
  }

  async function deleteProfile(name = selectedVoice) {
    if (name === "auto") return;
    setDeletingVoice(name);
    setProfileError(null);
    try {
      await deleteProfileMutation.mutateAsync(name);
      if (selectedVoice === name) {
        setMode(provider === "vieneu" ? "preset" : "auto");
        setSelectedVoice(
          provider === "vieneu" ? (engineStatus?.providers?.vieneu?.default_voice ?? "") : "auto",
        );
      }
      setError(null);
      setProfileError(null);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : copy.couldNotDeleteVoice;
      setError(message);
      setProfileError(message);
    } finally {
      setDeletingVoice(null);
    }
  }

  async function deleteAudioHistory(audioId: string) {
    setDeletingAudioFile(audioId);
    try {
      await deleteHistoryMutation.mutateAsync(audioId);
    } catch {
      // The mutation error is rendered by the History view.
    } finally {
      setDeletingAudioFile(null);
    }
  }

  async function renameAudioHistory(fileName: string, newName: string) {
    setRenamingAudioFile(fileName);
    try {
      await renameHistoryMutation.mutateAsync({ fileName, newName });
    } finally {
      setRenamingAudioFile(null);
    }
  }

  function useProfile(name: string) {
    const profile = voices.find((voice) => voice.name === name);
    if (provider === "vieneu" && profile?.kind === "design") {
      setError(copy.vieneuDesignUnsupported);
      return;
    }
    const switchToVieNeu =
      profile?.kind === "vieneu_preset" && !profile.ref_audio && provider !== "vieneu";
    if (switchToVieNeu) {
      setProvider("vieneu");
      localStorage.setItem("volo-ai.provider", "vieneu");
      setError(null);
      setResult(null);
      setRefAudio(null);
      void queryClient.invalidateQueries({ queryKey: VOICES_QUERY_KEY });
    }
    if (
      profile?.kind === "vieneu_preset" &&
      profile.preset_id &&
      (switchToVieNeu || provider === "vieneu")
    ) {
      // VieNeu lists presets directly, so select the preset this profile stands for.
      setSelectedVoice(profile.preset_id);
      setMode("preset");
    } else {
      setSelectedVoice(name);
      setMode("profile");
    }
    navigateTo("workspace");
    setProfileError(null);
  }

  function transcribeErrorMessage(reason: unknown): string {
    if (reason instanceof SidecarError) {
      const localized = copy.transcribeErrors[reason.code];
      if (localized) return withErrorDetail(localized, reason.detail);
      return reason.message || copy.transcribeErrors.transcription_failed;
    }
    return reason instanceof Error ? reason.message : copy.transcribeErrors.transcription_failed;
  }

  async function checkTranscribeVideo() {
    const url = transcribeUrl.trim();
    if (!url) {
      setTranscribeError(copy.transcribeEnterUrl);
      return;
    }
    if (!isSupportedVideoUrl(url)) {
      setTranscribeError(copy.transcribeInvalidUrl);
      return;
    }
    setTranscribeError(null);
    setTranscribeSaved(false);
    try {
      const preview = await inspectMutation.mutateAsync(url);
      setTranscribePreview(preview);
      const manual = preview.subtitle_tracks.find((track) => track.kind === "manual");
      const auto = preview.subtitle_tracks.find((track) => track.kind === "auto");
      if (manual) {
        setTranscribeSource("subtitles");
        setTranscribeSubtitleKey(manual.key);
      } else if (omniVoiceReady) {
        setTranscribeSource("whisper");
        setTranscribeSubtitleKey(null);
      } else if (auto) {
        setTranscribeSource("subtitles");
        setTranscribeSubtitleKey(auto.key);
      } else {
        setTranscribeSource("whisper");
        setTranscribeSubtitleKey(null);
      }
    } catch (reason) {
      setTranscribePreview(null);
      setTranscribeError(transcribeErrorMessage(reason));
    }
  }

  async function startTranscription() {
    const url = transcribeUrl.trim();
    if (!url) {
      setTranscribeError(copy.transcribeEnterUrl);
      return;
    }
    if (!isSupportedVideoUrl(url)) {
      setTranscribeError(copy.transcribeInvalidUrl);
      return;
    }
    setTranscribeError(null);
    setTranscribeSaved(false);
    setTranscribeResult(null);
    setTranscribeProgress(null);
    try {
      const completed = await transcribeMutation.mutateAsync({
        url,
        source: transcribeSource,
        subtitleKey: transcribeSubtitleKey,
      });
      setTranscribeResult(completed);
      setTranscribeProgress(null);
    } catch (reason) {
      setTranscribeResult(null);
      setTranscribeProgress(null);
      setTranscribeError(transcribeErrorMessage(reason));
    }
  }

  async function cancelTranscription() {
    setIsCancellingTranscribe(true);
    try {
      await client.cancelTranscription().catch(() => undefined);
    } finally {
      setIsCancellingTranscribe(false);
    }
  }

  async function saveTranscriptSrt() {
    if (!transcribeResult) return;
    const destination = await save({
      defaultPath: srtFileName(transcribeResult.title),
      filters: [{ name: "SRT", extensions: ["srt"] }],
    });
    if (typeof destination !== "string") return;
    const path = destination.toLowerCase().endsWith(".srt") ? destination : `${destination}.srt`;
    try {
      await writeTextFile(path, transcribeResult.srt);
      setTranscribeSaved(true);
      setTranscribeError(null);
    } catch (reason) {
      setTranscribeError(reason instanceof Error ? reason.message : copy.exportFailed);
    }
  }

  async function exportAudio() {
    if (!result) return;
    const script = takes.find((take) => take.id === activeTakeId)?.text ?? "";
    const stem = toVoiceName(script.trim().split(/\s+/).slice(0, 6).join(" ")) || "volo-ai-output";
    const destination = await save({
      defaultPath: `${stem}.${result.format}`,
      filters: [{ name: result.format.toUpperCase(), extensions: [result.format] }],
    });
    if (typeof destination === "string") {
      try {
        await copyFile(result.audio_path, destination);
        setError(null);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : copy.exportFailed);
      }
    }
  }

  const setupBlocked = view === "workspace" && !modelReady;

  if (setupBlocked)
    return (
      <>
        {visibleUpdate && (
          <div className="bg-(--background) px-6 pt-6">
            <div className="mx-auto max-w-4xl">
              <UpdateBanner
                copy={copy}
                tag={visibleUpdate.tag}
                platform={visibleUpdate.platform}
                canDownload={visibleUpdate.downloadUrl !== null}
                downloadStarted={downloadStartedTag === visibleUpdate.tag}
                installPhase={installPhase}
                onInstall={() => void installUpdate()}
                onDownload={() => void downloadUpdateInstaller()}
                onOpenRelease={() => void openUpdateRelease()}
                onDismiss={dismissUpdateBanner}
              />
            </div>
          </div>
        )}
        <SetupScreen
          copy={copy}
          providers={providerStatuses}
          progressEvents={modelProgress}
          providerErrors={modelPreparationErrors}
          preparingProviders={preparingProviders}
          isCancelling={isCancelling}
          setupError={setupError ?? modelStatusError}
          neededProvider={provider}
          transcribeNeeded={false}
          hardware={engineStatus?.hardware}
          omniBackend={providerStatuses?.omnivoice?.backend}
          omniVoiceReady={omniVoiceReady}
          engineFailed={!engineStatus && statusQuery.isError}
          onRetryEngine={() => void refreshModelStatus()}
          onPrepareProvider={(target) => void prepareModel(target)}
          onSwitchProvider={changeProvider}
          onCancel={() => void cancelModelPreparation()}
          onOpenProfiles={() => navigateTo("profiles")}
          onOpenHistory={() => navigateTo("history")}
          onOpenSettings={() => navigateTo("settings")}
          onOpenLogs={() => navigateTo("logs")}
          onOpenTranscribe={() => navigateTo("transcribe")}
        />
      </>
    );

  const transition = { duration: prefersReducedMotion ? 0 : 0.22, ease: "easeOut" as const };
  const viewContent = (
    <>
      {visibleUpdate && (
        <UpdateBanner
          copy={copy}
          tag={visibleUpdate.tag}
          platform={visibleUpdate.platform}
          canDownload={visibleUpdate.downloadUrl !== null}
          downloadStarted={downloadStartedTag === visibleUpdate.tag}
          installPhase={installPhase}
          onInstall={() => void installUpdate()}
          onDownload={() => void downloadUpdateInstaller()}
          onOpenRelease={() => void openUpdateRelease()}
          onDismiss={dismissUpdateBanner}
        />
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={view}
          initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -5 }}
          transition={transition}
        >
          {view === "settings" ? (
            <SettingsView
              copy={copy}
              appLanguage={appLanguage}
              theme={theme}
              idleUnloadSeconds={idleUnloadSeconds}
              onChangeIdleUnload={changeIdleUnload}
              selectedProvider={provider}
              providers={providerStatuses}
              modelReady={omniVoiceReady}
              engineOnline={engineOnline}
              device={device}
              resources={engineStatus?.resources}
              dataDir={dataDir}
              modelId={engineStatus?.model ?? "OmniVoice"}
              tokenizerId={engineStatus?.tokenizer ?? "Audio tokenizer"}
              asrModelId={engineStatus?.asr_model ?? "Whisper ASR"}
              modelStatusError={modelStatusError}
              setupError={setupError}
              progressEvent={modelProgress[provider]}
              progressEvents={modelProgress}
              providerErrors={modelPreparationErrors}
              nvidiaRuntime={engineStatus?.nvidia_runtime}
              runtimeProgress={runtimeProgress}
              runtimeError={runtimeError}
              runtimeRestartRequired={runtimeRestartRequired}
              isInstallingRuntime={runtimeInstallMutation.isPending}
              isRemovingRuntime={runtimeRemoveMutation.isPending}
              isRefreshingStatus={isRefreshingStatus}
              isPreparing={isPreparing}
              preparingProviders={preparingProviders}
              localApi={localApi}
              localApiError={localApiError}
              isStartingLocalApi={apiStartMutation.isPending}
              isStoppingLocalApi={apiStopMutation.isPending}
              onStartLocalApi={() => apiStartMutation.mutate()}
              onStopLocalApi={() => apiStopMutation.mutate()}
              onSelectProvider={changeProvider}
              onPrepareProvider={(target) => void prepareModel(target)}
              onCancelPrepare={() => void cancelModelPreparation()}
              onChangeLanguage={changeAppLanguage}
              onChangeTheme={changeTheme}
              onRefreshStatus={() => void refreshModelStatus()}
              onInstallRuntime={() => {
                setRuntimeError(null);
                setRuntimeProgress(null);
                runtimeInstallMutation.mutate();
              }}
              onCancelRuntime={cancelRuntimeInstall}
              onRemoveRuntime={() => runtimeRemoveMutation.mutate()}
              isCheckingUpdates={isCheckingUpdates}
              manualUpdateFeedback={manualUpdateFeedback}
              onCheckForUpdates={() => void checkForUpdatesManually()}
              onOpenCommunityPage={(page) => void openCommunityPage(page)}
              onBack={() => navigateTo("workspace")}
            />
          ) : view === "logs" ? (
            <LogsView
              logs={logs}
              copy={copy}
              onClearLogs={handleClearLogs}
              onExportDiagnostics={() => void handleExportDiagnostics()}
              isExportingDiagnostics={isExportingDiagnostics}
              diagnosticsIncomplete={
                diagnosticsIncomplete || engineStatus?.diagnostics_complete === false
              }
            />
          ) : view === "transcribe" ? (
            <TranscribeView
              copy={copy}
              url={transcribeUrl}
              preview={transcribePreview}
              source={transcribeSource}
              subtitleKey={transcribeSubtitleKey}
              omniVoiceReady={omniVoiceReady}
              progress={transcribeProgress}
              result={transcribeResult}
              error={transcribeError}
              saved={transcribeSaved}
              isChecking={inspectMutation.isPending}
              isTranscribing={transcribeMutation.isPending}
              isCancelling={isCancellingTranscribe}
              onUrlChange={(value) => {
                setTranscribeUrl(value);
                setTranscribePreview(null);
                if (transcribeError) setTranscribeError(null);
              }}
              onCheck={() => void checkTranscribeVideo()}
              onSelectSource={(nextSource, trackKey) => {
                setTranscribeSource(nextSource);
                setTranscribeSubtitleKey(trackKey);
              }}
              onStart={() => void startTranscription()}
              onCancel={() => void cancelTranscription()}
              onSave={() => void saveTranscriptSrt()}
              onInstallOmniVoice={() => void prepareModel("omnivoice")}
            />
          ) : view === "history" ? (
            <AudioHistoryView
              copy={copy}
              appLanguage={appLanguage}
              items={audioHistory}
              total={audioHistoryTotal}
              page={audioHistoryPage}
              pageCount={audioHistoryPageCount}
              isLoading={isLoadingAudioHistory}
              error={audioHistoryError}
              deletingFileName={deletingAudioFile}
              renamingFileName={renamingAudioFile}
              onRetry={() => void refreshAudioHistory()}
              onPageChange={changeAudioHistoryPage}
              onDelete={(fileName) => void deleteAudioHistory(fileName)}
              onRename={renameAudioHistory}
            />
          ) : view === "profiles" ? (
            <VoiceProfilesView
              voices={voices}
              presetVoices={presetVoices}
              isLoading={isLoadingVoices}
              listError={voiceListError}
              formError={profileError}
              profileName={profileName}
              profileKind={profileKind}
              profilePresetId={profilePresetId}
              refAudio={refAudio}
              refText={refText}
              designInstruction={designInstruction}
              isSaving={isSavingProfile}
              isImporting={isImportingVoice}
              isImportingSeed={isImportingSeed}
              isSeedingVieNeu={isSeedingVieNeu}
              isCancellingSeed={isCancellingSeed}
              seedProgress={seedProgress}
              seedResult={seedResult}
              seedError={seedError}
              importStatus={voiceImportStatus}
              seedImportStatus={seedImportStatus}
              deletingVoice={deletingVoice}
              copy={copy}
              onChooseReference={() => void chooseReference()}
              onImportVoiceFile={() => void importVoiceFile()}
              onImportSeedFolder={() => void importSeedFolder()}
              onSeedVieNeuVoices={() => void seedVieNeuVoices()}
              onCancelSeed={() => void cancelSeedVieNeuVoices()}
              onProfileNameChange={setProfileName}
              onProfilePresetIdChange={setProfilePresetId}
              onRefTextChange={setRefText}
              onProfileKindChange={(kind) => {
                setProfileKind(kind);
                setError(null);
                setProfileError(null);
              }}
              onDesignInstructionChange={setDesignInstruction}
              onSave={saveProfile}
              onRetry={() => void refreshVoices()}
              onUse={useProfile}
              onDelete={setConfirmDeleteName}
            />
          ) : (
            <WorkspaceView
              copy={copy}
              provider={provider}
              providerStatuses={providerStatuses}
              onProviderChange={changeProvider}
              mode={mode}
              language={language}
              text={text}
              speed={speed}
              format={format}
              advanced={advanced}
              advancedError={advancedError}
              vieneuAdvanced={vieneuAdvanced}
              vieneuAdvancedError={vieneuAdvancedError}
              voices={voices}
              presetVoices={presetVoices}
              selectedVoice={selectedVoice}
              refAudio={refAudio}
              result={result}
              error={error}
              isGenerating={isGenerating}
              takes={takes}
              activeTakeId={activeTakeId}
              onSelectTake={handleSelectTake}
              onLanguageChange={changeSynthesisLanguage}
              onTextChange={setText}
              onSpeedChange={setSpeed}
              onFormatChange={setFormat}
              onAdvancedChange={(patch) => setAdvanced((current) => ({ ...current, ...patch }))}
              onVieNeuAdvancedChange={(patch) =>
                setVieNeuAdvanced((current) => ({ ...current, ...patch }))
              }
              onVoiceSelectionChange={changeVoiceSelection}
              onChooseReference={() => void chooseReference()}
              onSynthesize={() => void synthesize()}
              onCancelSynthesis={() => void cancelRender()}
              onExport={() => void exportAudio()}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </>
  );

  const workspaceWordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const workspaceEstimate = formatDuration(estimateSpeechSeconds(text, provider, speed));
  const workspaceBottomBar =
    view === "workspace" ? (
      <TransportBar
        estimate={workspaceEstimate}
        takeSummary={`${workspaceWordCount} ${copy.words} · ${language.toUpperCase()}`}
        chips={[
          provider === "vieneu" ? copy.providerVieNeu : copy.providerOmni,
          format.toUpperCase(),
          `${speed.toFixed(2)}×`,
        ]}
        busy={isGenerating || isImportingSeed}
        disabled={!modelReady}
        disabledReason={!modelReady ? copy.engineUnavailable : undefined}
        onRender={() => void synthesize()}
        copy={copy}
      />
    ) : null;

  return (
    <>
      <AppShell
        view={view}
        onNavigate={navigateTo}
        onRender={() => void synthesize()}
        onExport={() => void exportAudio()}
        onCheckUpdates={() => void checkForUpdatesManually()}
        copy={copy}
        theme={theme}
        onThemeChange={changeTheme}
        engine={{
          online: engineOnline,
          modelReady,
          providerReady: providerIsReady(providerStatuses?.[provider]),
          device,
          download: sidebarDownload,
        }}
        provider={provider}
        language={language}
        update={
          availableUpdate && {
            tag: availableUpdate.tag,
            installPhase,
            canDownload: availableUpdate.downloadUrl !== null,
            downloadStarted: downloadStartedTag === availableUpdate.tag,
          }
        }
        onInstallUpdate={() => void installUpdate()}
        onDownloadUpdate={() => void downloadUpdateInstaller()}
        onOpenUpdateRelease={() => void openUpdateRelease()}
        onSupport={() => void openCommunityPage("kofi")}
        shortcutsEnabled={!confirmDeleteName}
        bottomBar={workspaceBottomBar}
      >
        {viewContent}
      </AppShell>
      <ConfirmDialog
        open={Boolean(confirmDeleteName)}
        title={copy.deleteProfile}
        description={copy.confirmDeleteVoice}
        confirmLabel={copy.deleteProfile}
        cancelLabel={copy.cancel}
        onOpenChange={(open) => {
          if (!open) setConfirmDeleteName(null);
        }}
        onConfirm={() => {
          if (confirmDeleteName) void deleteProfile(confirmDeleteName);
          setConfirmDeleteName(null);
        }}
        busy={Boolean(deletingVoice)}
      />
    </>
  );
}

export default App;
