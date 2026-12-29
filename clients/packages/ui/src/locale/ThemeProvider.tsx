import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { prefersReducedMotion } from '../motion/gsap';
import { lastPress } from '../motion/pointer';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'yb-theme';
/** `--yb-canvas` of each look (tokens.css). */
const PAGE_COLOUR: Record<ThemeMode, string> = { light: '#F7F6F2', dark: '#0E1015' };

interface ThemeValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

/** The new look opens in a circle from the button that was pressed. Browsers without view transitions just switch. */
function openInCircle(next: ThemeMode, change: () => void) {
  if (typeof document.startViewTransition !== 'function' || prefersReducedMotion()) {
    change();
    return;
  }
  const root = document.documentElement;
  const { x, y } = lastPress();
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.classList.add('yb-theming');
  const transition = document.startViewTransition(() => {
    flushSync(change);
    root.classList.toggle('dark', next === 'dark');
  });
  transition.ready
    .then(() =>
      root.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 620, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' },
      ),
    )
    // The browser skips the picture when the tab is hidden. The look has changed all the same.
    .catch(() => undefined);
  void transition.finished.finally(() => root.classList.remove('yb-theming'));
}

const ThemeContext = createContext<ThemeValue | null>(null);

function initialTheme(): ThemeMode {
  if (typeof localStorage === 'undefined') return 'light';
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === 'dark' ? 'dark' : 'light';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(initialTheme);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    // The phone colours its status bar with this, so the bar belongs to the page.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAGE_COLOUR[theme]);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore private browsing storage limits.
    }
  }, [theme]);

  const setTheme = (next: ThemeMode) => {
    if (next !== theme) openInCircle(next, () => setThemeState(next));
  };
  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return { theme: 'light', setTheme: () => undefined, toggleTheme: () => undefined };
  }
  return ctx;
}
