export const BACKGROUND_THEME_STORAGE_KEY = "background_theme_enabled";
export const BACKGROUND_THEME_EVENT = "background-theme-change";

export function readBackgroundThemeEnabled(): boolean {
  if (typeof window === "undefined") return true;
  const value = window.localStorage.getItem(BACKGROUND_THEME_STORAGE_KEY);
  if (value === null) return true;
  return value === "1";
}

export function writeBackgroundThemeEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(BACKGROUND_THEME_STORAGE_KEY, enabled ? "1" : "0");
  window.dispatchEvent(
    new CustomEvent(BACKGROUND_THEME_EVENT, {
      detail: { enabled }
    })
  );
}
