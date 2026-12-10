import { useSyncExternalStore } from 'react';

export type TextSize = 'standard' | 'large' | 'xlarge';
export type ThemeChoice = 'system' | 'light' | 'dark';

export interface Preferences {
  textSize: TextSize;
  theme: ThemeChoice;
}

// Root font size in px. Tailwind sizes are in rem, so the whole app scales with this.
export const TEXT_SIZES: Record<TextSize, { label: string; px: number }> = {
  standard: { label: 'Standard', px: 16 },
  large: { label: 'Large', px: 18 },
  xlarge: { label: 'Extra large', px: 20 },
};

const STORAGE_KEY = 'tckrpckr:preferences';
const DEFAULTS: Preferences = { textSize: 'large', theme: 'system' };

function load(): Preferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        textSize: parsed.textSize in TEXT_SIZES ? parsed.textSize : DEFAULTS.textSize,
        theme: ['system', 'light', 'dark'].includes(parsed.theme) ? parsed.theme : DEFAULTS.theme,
      };
    }
  } catch {
    // Storage unavailable (private mode etc.): fall back to defaults
  }
  return DEFAULTS;
}

let current = load();
const listeners = new Set<() => void>();

const darkQuery = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
darkQuery?.addEventListener('change', () => listeners.forEach((l) => l()));

export function setPreferences(update: Partial<Preferences>) {
  current = { ...current, ...update };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore: preference just won't persist
  }
  applyTextSize();
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, () => current);
}

/** The theme actually in effect ('system' resolved against the OS setting). */
export function useResolvedTheme(): 'light' | 'dark' {
  const { theme } = usePreferences();
  const systemDark = useSyncExternalStore(subscribe, () => !!darkQuery?.matches);
  if (theme === 'system') return systemDark ? 'dark' : 'light';
  return theme;
}

export function applyTextSize() {
  document.documentElement.style.fontSize = `${TEXT_SIZES[current.textSize].px}px`;
}
