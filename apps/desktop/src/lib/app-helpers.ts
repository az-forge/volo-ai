import type { McpClientId } from "@/lib/app-types";
import type { UiCopy } from "@/lib/i18n";
import type {
  HardwareStatus,
  Language,
  ProgressEvent,
  ProviderStatus,
  VoiceProfile,
} from "@/lib/sidecar";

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
  if (normalized === "mps" || normalized === "metal") return copy.backendMps;
  if (normalized === "cpu") return copy.backendCpu;
  return backend.toUpperCase();
}

export function formatMegabytes(bytes: number): string {
  return `${Math.round(bytes / 1048576).toLocaleString()} MB`;
}

/** "42%", plus "· 960 / 2,179 MB" when the download reports its size. */
export function formatDownloadProgress(event: ProgressEvent | null | undefined): string | null {
  if (event?.progress == null) return null;
  const percent = `${Math.round(Math.min(1, Math.max(0, event.progress)) * 100)}%`;
  if (event.downloaded_bytes == null || !event.total_bytes) return percent;
  const done = Math.round(event.downloaded_bytes / 1048576).toLocaleString();
  return `${percent} · ${done} / ${formatMegabytes(event.total_bytes)}`;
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
    (backend === "mps" || backend === "metal")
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

const EMOTION_CUE_TAGS: Readonly<Record<string, string>> = {
  "😂": "[cười]", // 😂
  "🤣": "[cười]", // 🤣
  "😆": "[cười]", // 😆
  "🤭": "[cười]", // 🤭
  "😮‍💨": "[thở dài]", // 😮 + ZWJ + 💨
  "🗣": "[hắng giọng]", // 🗣 (VS16 optional)
};
const EMOTION_CUE_KEYS = Object.keys(EMOTION_CUE_TAGS);

// A generated tag attaches to following Unicode punctuation like any word,
// except when the punctuation opens a recognized manual cue tag — the two
// tags still get their separating space (`😂[cười]` → `[cười] [cười]`).
const MANUAL_CUE_TAGS = [...new Set(Object.values(EMOTION_CUE_TAGS))];
const PUNCTUATION_RE = /\p{P}/u;

const VARIATION_SELECTOR_16 = 0xfe0f;
const ZERO_WIDTH_JOINER = 0x200d;
const TAG_CHAR_START = 0xe0020; // first flag-tag character U+E0020
const TAG_CHAR_END = 0xe007f; // U+E007F
const MARK_RE = /\p{M}/u; // combining marks, keycap, variation selectors
const EMOJI_MODIFIER_RE = /\p{Emoji_Modifier}/u; // skin-tone modifiers
const EXTENDED_PICTOGRAPHIC_RE = /\p{Extended_Pictographic}/u;
const SPACE_END_RE = /\s$/;
const SPACE_START_RE = /^\s/;

// UAX #29: a ZWJ joins the emoji into the previous cluster only when an
// Extended_Pictographic precedes it, optionally through cluster-extending
// characters (marks, variation selectors, flag-tag characters, modifiers).
function precededByJoiner(text: string, index: number): boolean {
  if (text.charCodeAt(index - 1) !== ZERO_WIDTH_JOINER) return false;
  for (let back = index - 2; back >= 0; back -= 1) {
    let cp = text.charCodeAt(back);
    if (cp >= 0xdc00 && cp <= 0xdfff && back > 0) {
      back -= 1; // landed on a trail surrogate — read the pair from its lead
      cp = text.codePointAt(back) as number;
    }
    const char = String.fromCodePoint(cp);
    if (
      MARK_RE.test(char) ||
      EMOJI_MODIFIER_RE.test(char) ||
      (cp >= TAG_CHAR_START && cp <= TAG_CHAR_END)
    ) {
      continue;
    }
    return EXTENDED_PICTOGRAPHIC_RE.test(char);
  }
  return false;
}

// Match a supported emoji only as a whole grapheme cluster: the scan avoids
// Intl.Segmenter (absent on older Tauri WebViews) but still rejects matches
// that continue into a ZWJ join, a combining mark (keycap, other variation
// selectors) or flag-tag characters — the pieces that extend a cluster.
// A trailing VS16 is part of the emoji and consumed with it.
function matchEmotionCue(text: string, index: number): { tag: string; length: number } | null {
  if (precededByJoiner(text, index)) return null;
  for (const emoji of EMOTION_CUE_KEYS) {
    if (!text.startsWith(emoji, index)) continue;
    let end = index + emoji.length;
    while (text.charCodeAt(end) === VARIATION_SELECTOR_16) end += 1;
    const next = text.codePointAt(end);
    if (next === undefined) return { tag: EMOTION_CUE_TAGS[emoji], length: end - index };
    const char = String.fromCodePoint(next);
    if (
      next === ZERO_WIDTH_JOINER ||
      (next >= TAG_CHAR_START && next <= TAG_CHAR_END) ||
      MARK_RE.test(char) ||
      EMOJI_MODIFIER_RE.test(char)
    ) {
      return null;
    }
    return { tag: EMOTION_CUE_TAGS[emoji], length: end - index };
  }
  return null;
}

/**
 * Convert supported inline emoji cues to VieNeu `[tag]` markers. Generated
 * tags are separated from adjacent words or tags by a single space, but
 * attach to following Unicode punctuation like ordinary words — except when
 * it opens a recognized manual cue tag. Existing whitespace, newlines and
 * other emoji pass through unchanged, which also makes the transform
 * idempotent.
 */
export function resolveEmotionCues(text: string): string {
  let out = "";
  let changed = false;
  let index = 0;
  while (index < text.length) {
    const cue = matchEmotionCue(text, index);
    if (!cue) {
      out += text[index];
      index += 1;
      continue;
    }
    changed = true;
    if (out && !SPACE_END_RE.test(out)) out += " ";
    out += cue.tag;
    index += cue.length;
    if (index < text.length) {
      const next = String.fromCodePoint(text.codePointAt(index) as number);
      const manualTagAhead = MANUAL_CUE_TAGS.some((tag) => text.startsWith(tag, index));
      if (!SPACE_START_RE.test(next) && (manualTagAhead || !PUNCTUATION_RE.test(next))) {
        out += " ";
      }
    }
  }
  return changed ? out : text;
}
