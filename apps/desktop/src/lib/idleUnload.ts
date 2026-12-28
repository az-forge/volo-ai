// How long the sidecar keeps models loaded while unused (seconds; 0 = never release).
export const IDLE_UNLOAD_KEY = "volo-ai.idle-unload-seconds";
export const IDLE_UNLOAD_DEFAULT = 300;
export const IDLE_UNLOAD_CHOICES = [60, 300, 900, 1800, 0] as const;

export function readIdleUnload(): number {
  if (typeof window === "undefined") return IDLE_UNLOAD_DEFAULT;
  const raw = localStorage.getItem(IDLE_UNLOAD_KEY);
  const value = raw === null ? IDLE_UNLOAD_DEFAULT : Number(raw);
  return (IDLE_UNLOAD_CHOICES as readonly number[]).includes(value) ? value : IDLE_UNLOAD_DEFAULT;
}

export function saveIdleUnload(value: number): void {
  localStorage.setItem(IDLE_UNLOAD_KEY, String(value));
}
