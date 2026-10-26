import { createContext, use, useEffect, useMemo, useSyncExternalStore, type PropsWithChildren } from 'react';
import { Platform, StyleSheet, useColorScheme } from 'react-native';

import { makeType, palettes, type Palette, type TypeSet } from '@/constants/theme';

export type Appearance = 'system' | 'light' | 'dark';

// The person's choice lives on this phone; "system" follows the phone's light/dark setting.
const KEY = 'stocky.appearance';
let appearance: Appearance = (() => {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
})();
const listeners = new Set<() => void>();

export function setAppearance(next: Appearance) {
  appearance = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {}
  listeners.forEach((l) => l());
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => appearance,
  );
}

type Theme = { scheme: 'light' | 'dark'; Colors: Palette; Type: TypeSet };

const themes: Record<'light' | 'dark', Theme> = {
  light: { scheme: 'light', Colors: palettes.light, Type: makeType(palettes.light) },
  dark: { scheme: 'dark', Colors: palettes.dark, Type: makeType(palettes.dark) },
};

const ThemeContext = createContext<Theme>(themes.light);

export function ThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const choice = useAppearance();
  const scheme = choice === 'system' ? (system === 'dark' ? 'dark' : 'light') : choice;
  const theme = useMemo(() => themes[scheme], [scheme]);
  // Web: the page background and status-bar strip (public/index.html) follow the app's choice too.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.documentElement.style.setProperty('--ground', theme.Colors.ground);
    document.documentElement.style.colorScheme = scheme;
  }, [theme, scheme]);
  return <ThemeContext value={theme}>{children}</ThemeContext>;
}

export function useTheme(): Theme {
  return use(ThemeContext);
}

/**
 * Styles that follow light/dark. Write them like StyleSheet.create, but as a function of the
 * palette and type; the returned hook gives the right set (built once per scheme).
 */
// Same typing trick as StyleSheet.create: intersecting with its input type keeps literals like 'row'.
type StyleInput = Parameters<typeof StyleSheet.create>[0];

export function makeStyles<T extends StyleInput>(build: (Colors: Palette, Type: TypeSet) => T & StyleInput) {
  const cache: Partial<Record<'light' | 'dark', Readonly<T>>> = {};
  return function useStyles(): Readonly<T> {
    const { scheme, Colors, Type } = useTheme();
    return (cache[scheme] ??= StyleSheet.create(build(Colors, Type)));
  };
}
