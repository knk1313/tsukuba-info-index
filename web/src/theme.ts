export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export function getTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

export function initTheme(): void {
  if (document.documentElement.dataset.theme) return;
  const dark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  setTheme(dark ? "dark" : "light");
}
