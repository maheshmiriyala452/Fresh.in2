import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { LIGHT_THEME, DARK_THEME } from '../constants/colors';
import { storage, STORAGE_KEYS } from '../utils/storage';

export const ThemeContext = createContext(null);

function resolveInitialTheme() {
  const saved = storage.getItem(STORAGE_KEYS.THEME_MODE);
  if (saved === 'dark' || saved === 'light') {
    return saved;
  }
  return 'light';
}

export function ThemeProvider({ children }) {
  const [themeMode, setThemeModeState] = useState(resolveInitialTheme);

  useEffect(() => {
    storage.setItem(STORAGE_KEYS.THEME_MODE, themeMode);
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.setAttribute('data-fresh-theme', themeMode);
      if (document.body) {
        document.body.style.backgroundColor =
          themeMode === 'dark' ? DARK_THEME.background : LIGHT_THEME.background;
      }
    }
  }, [themeMode]);

  const setThemeMode = useCallback((nextMode) => {
    const normalized = nextMode === 'dark' ? 'dark' : 'light';
    setThemeModeState(normalized);
    storage.setItem(STORAGE_KEYS.THEME_MODE, normalized);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeModeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      storage.setItem(STORAGE_KEYS.THEME_MODE, next);
      return next;
    });
  }, []);

  const colors = themeMode === 'dark' ? DARK_THEME : LIGHT_THEME;
  const isDark = themeMode === 'dark';

  const value = useMemo(
    () => ({
      themeMode,
      isDark,
      colors,
      setThemeMode,
      toggleTheme,
    }),
    [themeMode, isDark, colors, setThemeMode, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}

export default ThemeContext;
