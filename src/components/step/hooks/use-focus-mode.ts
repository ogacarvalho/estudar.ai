"use client";

import { useEffect, useState } from "react";
import { FOCUS_MODE_EVENT, FOCUS_MODE_STORAGE_KEY, readFocusMode } from "@/lib/focus-mode";

export function useFocusMode() {
  const [focusMode, setFocusMode] = useState(false);

  useEffect(() => {
    setFocusMode(readFocusMode());

    function handleStorage(event: StorageEvent) {
      if (event.key === FOCUS_MODE_STORAGE_KEY) {
        setFocusMode(event.newValue === "1");
      }
    }

    function handleFocusModeEvent(event: Event) {
      const custom = event as CustomEvent<{ enabled?: boolean }>;
      setFocusMode(Boolean(custom.detail?.enabled));
    }

    window.addEventListener("storage", handleStorage);
    window.addEventListener(FOCUS_MODE_EVENT, handleFocusModeEvent as EventListener);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(FOCUS_MODE_EVENT, handleFocusModeEvent as EventListener);
    };
  }, []);

  return focusMode;
}

