const platform = typeof navigator !== "undefined" ? navigator.platform : "";

const isMac = /Mac|iPhone|iPad/i.test(platform);

export function shortcutLabel(key: string): string {
  return isMac ? `⌘${key}` : `Ctrl+${key}`;
}
