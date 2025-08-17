import { create } from 'zustand';

export type ThemeMode = 'dark' | 'light';

interface ThemeState {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
}

const applyThemeToDom = (mode: ThemeMode) => {
  const root = document.documentElement;
  root.classList.remove('dark', 'light');
  root.classList.add(mode);
};

export const useThemeStore = create<ThemeState>((set, get) => ({
  mode: (() => {
    try {
      const stored = localStorage.getItem('kyc_admin_theme');
      if (stored === 'dark' || stored === 'light') {
        applyThemeToDom(stored);
        return stored;
      }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (error) {
      // Silently handle any storage access errors
    }
    // Default to dark
    applyThemeToDom('dark');
    return 'dark';
  })(),
  setMode: (mode) => {
    applyThemeToDom(mode);
    try { 
      localStorage.setItem('kyc_admin_theme', mode); 
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (error) {
      // Silently handle storage errors
    }
    set({ mode });
  },
  toggle: () => {
    const next: ThemeMode = get().mode === 'dark' ? 'light' : 'dark';
    get().setMode(next);
  }
}));
