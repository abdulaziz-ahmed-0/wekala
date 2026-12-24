import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const ThemeContext = createContext(null);
const STORAGE_KEY = 'wekala.theme';
const THEME_COLOR = { light: '#17150f', dark: '#12110e' };

function systemTheme() {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // private mode, fall through to the system preference
  }
  return systemTheme();
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(readTheme);
  const [followsSystem, setFollowsSystem] = useState(() => {
    try {
      return !localStorage.getItem(STORAGE_KEY);
    } catch {
      return true;
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_COLOR[theme] || THEME_COLOR.light);
  }, [theme]);

  // Until the visitor picks a side, follow the system if it changes under them.
  useEffect(() => {
    if (!followsSystem || !window.matchMedia) return undefined;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event) => setTheme(event.matches ? 'dark' : 'light');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [followsSystem]);

  const choose = useCallback((next) => {
    setTheme(next);
    setFollowsSystem(false);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // storage is optional, the choice still applies to this visit
    }
  }, []);

  const value = useMemo(
    () => ({ theme, isDark: theme === 'dark', setTheme: choose, toggle: () => choose(theme === 'dark' ? 'light' : 'dark') }),
    [theme, choose]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside ThemeProvider');
  return context;
}
