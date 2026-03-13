export const FOCUS_MODE_STORAGE_KEY = "focus_mode_enabled";
export const FOCUS_MODE_EVENT = "focus-mode-change";

export function readFocusMode(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(FOCUS_MODE_STORAGE_KEY) === "1";
}

export function writeFocusMode(enabled: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(FOCUS_MODE_STORAGE_KEY, enabled ? "1" : "0");
  window.dispatchEvent(
    new CustomEvent(FOCUS_MODE_EVENT, {
      detail: { enabled }
    })
  );
}
