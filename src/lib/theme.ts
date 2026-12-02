import React from 'react';

// 'system' follows the device's light/dark setting (and changes with it, e.g. at sunset)
export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'theme';
const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

const loadPreference = (): ThemePreference => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // storage unavailable
  }
  return 'system';
};

const apply = (pref: ThemePreference) => {
  const dark = pref === 'dark' || (pref === 'system' && darkQuery().matches);
  document.documentElement.classList.toggle('dark', dark);
  // Charts read colors from CSS variables, so they listen for this to redraw
  window.dispatchEvent(new Event('themechange'));
};

// index.html applies the saved theme before first paint; this keeps React in sync with it
export function useTheme() {
  const [preference, setPreference] = React.useState<ThemePreference>(loadPreference);

  React.useEffect(() => {
    apply(preference);
    if (preference !== 'system') return;
    const mq = darkQuery();
    const onChange = () => apply('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [preference]);

  const setTheme = (next: ThemePreference) => {
    try {
      if (next === 'system') localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // storage unavailable; the choice still applies for this session
    }
    setPreference(next);
  };

  return { preference, setTheme };
}

// Re-render when the theme flips, for code that reads CSS variables (d3 charts)
export function useThemeVersion() {
  const [version, setVersion] = React.useState(0);
  React.useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener('themechange', bump);
    return () => window.removeEventListener('themechange', bump);
  }, []);
  return version;
}
