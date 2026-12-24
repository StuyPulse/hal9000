"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

type Theme = "system" | "light" | "dark";
const KEY = "hal9000:theme";
const NEXT: Record<Theme, Theme> = { system: "light", light: "dark", dark: "system" };
const LABEL: Record<Theme, string> = { system: "Match device", light: "Light", dark: "Dark" };
const listeners = new Set<() => void>();

function readTheme(): Theme {
  const current = document.documentElement.dataset.theme;
  return current === "light" || current === "dark" ? current : "system";
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Cycles the colour theme. "Match device" follows the phone or computer setting. */
export function ThemeToggle() {
  // The layout's inline script already put the saved choice on <html>, so read it from there.
  const theme = useSyncExternalStore(subscribe, readTheme, () => "system" as Theme);
  function choose(next: Theme) {
    const root = document.documentElement;
    if (next === "system") delete root.dataset.theme;
    else root.dataset.theme = next;
    try {
      if (next === "system") window.localStorage.removeItem(KEY);
      else window.localStorage.setItem(KEY, next);
    } catch {}
    listeners.forEach((listener) => listener());
  }
  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  return (
    <button
      type="button"
      className="nav-item theme-toggle"
      onClick={() => choose(NEXT[theme])}
      aria-label={`Theme: ${LABEL[theme]}. Change theme`}
    >
      <Icon size={18} />
      <span>{LABEL[theme]}</span>
    </button>
  );
}
