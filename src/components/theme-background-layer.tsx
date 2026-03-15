"use client";

import { useEffect, useState } from "react";
import {
  BACKGROUND_THEME_EVENT,
  BACKGROUND_THEME_STORAGE_KEY,
  readBackgroundThemeEnabled
} from "@/lib/background-theme";

export function ThemeBackgroundLayer() {
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    setEnabled(readBackgroundThemeEnabled());

    function handleStorage(event: StorageEvent) {
      if (event.key === BACKGROUND_THEME_STORAGE_KEY) {
        setEnabled(event.newValue !== "0");
      }
    }

    function handleThemeEvent(event: Event) {
      const custom = event as CustomEvent<{ enabled?: boolean }>;
      setEnabled(custom.detail?.enabled !== false);
    }

    window.addEventListener("storage", handleStorage);
    window.addEventListener(BACKGROUND_THEME_EVENT, handleThemeEvent as EventListener);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(BACKGROUND_THEME_EVENT, handleThemeEvent as EventListener);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 transition-opacity duration-500 ease-out ${
        enabled ? "opacity-50" : "opacity-0"
      }`}
    >
      <div className="home-seamless-pattern absolute inset-0" />
      <div className="home-seamless-softener absolute inset-0" />
    </div>
  );
}
