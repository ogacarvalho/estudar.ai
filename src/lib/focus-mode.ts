export const FOCUS_MODE_STORAGE_KEY = "focus_mode_enabled";
export const FOCUS_MODE_EVENT = "focus-mode-change";

export function readFocusMode(): boolean {
  return true;
}

export function writeFocusMode(_enabled: boolean): void {
  // Focus mode is now always-on; this setter is intentionally a no-op.
}
