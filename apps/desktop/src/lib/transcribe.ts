export const TRANSCRIBE_PHASES = ["metadata", "fetch", "audio", "transcribe", "subtitles"] as const;

export const TRANSCRIBE_PHASE_SET = new Set<string>(TRANSCRIBE_PHASES);

const SUPPORTED_VIDEO_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "facebook.com",
  "www.facebook.com",
  "m.facebook.com",
  "web.facebook.com",
  "fb.watch",
]);

export function isSupportedVideoUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      SUPPORTED_VIDEO_HOSTS.has(url.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}
