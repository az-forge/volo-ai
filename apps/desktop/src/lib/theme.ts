export type ThemeMode = "light" | "dark" | "system";

export function readTheme(): ThemeMode {
  return (localStorage.getItem("volo-ai.theme") as ThemeMode) || "system";
}

export function applyTheme(theme: ThemeMode) {
  localStorage.setItem("volo-ai.theme", theme);
  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  if (isDark) {
    document.documentElement.classList.add("dark");
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.classList.remove("dark");
    document.documentElement.setAttribute("data-theme", "light");
  }
}
