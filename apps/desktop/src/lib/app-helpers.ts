import type { McpClientId } from "@/lib/app-types";
import type { UiCopy } from "@/lib/i18n";
import type { HardwareStatus, Language, ProviderStatus, VoiceProfile } from "@/lib/sidecar";

export function providerIsReady(status: ProviderStatus | undefined): boolean {
  return Boolean(status?.model_ready && status.runtime_available && status.preprocessing_available);
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${minutes}:${String(secs).padStart(2, "0")}`;
}

export function fileName(path: string | undefined): string {
  return path?.split(/[\\/]/).pop() || "Reference audio";
}

export function backendLabel(backend: string, copy: UiCopy): string {
  const normalized = backend.toLowerCase();
  if (normalized.startsWith("cuda")) return copy.backendCuda;
  if (normalized === "mps") return copy.backendMps;
  if (normalized === "cpu") return copy.backendCpu;
  return backend.toUpperCase();
}

export function formatMegabytes(bytes: number): string {
  return `${Math.round(bytes / 1048576).toLocaleString()} MB`;
}

export function formatLogTime(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(timestamp);
}

export function shellQuote(value: string) {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

export function buildMcpConfig(clientId: McpClientId, dataDir: string): string {
  const command = "/absolute/path/to/tts";
  const args = ["mcp"];
  const env = { TTS_MCP_DATA_DIR: dataDir };

  if (clientId === "codex") {
    return `codex mcp add volo-tts --env ${shellQuote(`TTS_MCP_DATA_DIR=${dataDir}`)} -- ${shellQuote(command)} mcp`;
  }
  if (clientId === "claude-code") {
    return `claude mcp add --scope user --env ${shellQuote(`TTS_MCP_DATA_DIR=${dataDir}`)} volo-tts -- ${shellQuote(command)} mcp`;
  }

  const server = { command, args, env };
  const config =
    clientId === "zed"
      ? { context_servers: { "volo-tts": server } }
      : { mcpServers: { "volo-tts": server } };
  return JSON.stringify(config, null, 2);
}

export function toVoiceName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^[^A-Za-z0-9]+/, "")
    .replace(/-+$/, "")
    .slice(0, 64);
}

export function voiceNameFromFile(path: string): string {
  return toVoiceName(fileName(path).replace(/\.[^.]+$/, "")) || "imported-voice";
}

export function preferredVoiceForLanguage(voices: VoiceProfile[], language: Language): string {
  return (
    voices.find(
      (voice) => voice.kind !== "vieneu_preset" && voice.language === language && voice.is_default,
    )?.name ??
    voices.find((voice) => voice.kind !== "vieneu_preset" && voice.language === language)?.name ??
    "auto"
  );
}

export const APPLE_SILICON_MIN_RAM_GB = 16;
export const NVIDIA_MIN_VRAM_GB = 8;

export type HardwareFit = "strong" | "weak" | "unknown";

export function hardwareFit(
  hardware: HardwareStatus | undefined,
  omniBackend: string | undefined,
): HardwareFit {
  if (!hardware || !hardware.probe_ok) return "unknown";
  const vendor = hardware.gpu?.vendor?.toLowerCase() ?? null;
  const backend = omniBackend?.toLowerCase() ?? "";
  if (
    vendor === "apple" &&
    (hardware.ram_gb ?? 0) >= APPLE_SILICON_MIN_RAM_GB &&
    backend === "mps"
  ) {
    return "strong";
  }
  if (
    vendor === "nvidia" &&
    (hardware.gpu?.vram_gb ?? 0) >= NVIDIA_MIN_VRAM_GB &&
    /^cuda(?::\d+)?$/.test(backend)
  ) {
    return "strong";
  }
  return "weak";
}

/**
 * Text for a provider that is not ready. A provider whose runtime works but whose
 * model files are missing gets the friendly copy instead of the engine's
 * developer-facing reason, which names an MCP call.
 */
export function providerUnavailableText(
  status: ProviderStatus | undefined,
  modelNotDownloaded: string,
): string | null {
  if (!status) return null;
  if (status.runtime_available && status.preprocessing_available && !status.model_ready) {
    return modelNotDownloaded;
  }
  return status.unavailable_reason;
}

/** Append the engine's one-line error detail to a localized message, if any. */
export function withErrorDetail(message: string, detail: string | undefined): string {
  const trimmed = detail?.trim();
  return trimmed ? `${message} (${trimmed})` : message;
}
