import { useEffect, useState, type PropsWithChildren } from 'react';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

// iPhones with a home indicator need about this much room under tappable things.
const HOME_INDICATOR = 34;

/**
 * Installed on an iPhone home screen, Safari can report no bottom safe area, which leaves
 * the tab bar and sticky buttons under the home indicator. Measure what's really hidden
 * and give every screen (tab bar included) a corrected bottom inset.
 */
export function SafeAreaFix({ children }: PropsWithChildren) {
  const insets = useSafeAreaInsets();
  const [bottom, setBottom] = useState(insets.bottom);

  useEffect(() => {
    const measure = () => {
      const iPhone = /iPhone|iPod/.test(navigator.userAgent);
      const installed = ('standalone' in navigator && navigator.standalone === true) || matchMedia('(display-mode: standalone)').matches;
      // Notched iPhones (X and later) are at least 812pt tall in portrait.
      const hasHomeIndicator = iPhone && Math.max(screen.width, screen.height) >= 812;
      // Part of the page the system draws over (the page reaching past the visible area).
      // Skipped while typing: then the keyboard is what shrinks the visible area.
      const viewport = window.visualViewport;
      const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;
      const covered = viewport && !typing ? Math.max(0, document.documentElement.clientHeight - (viewport.height + viewport.offsetTop)) : 0;
      const floor = installed && hasHomeIndicator ? HOME_INDICATOR : 0;
      setBottom(Math.max(insets.bottom, floor) + covered);
    };
    measure();
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [insets.bottom]);

  // Always the same wrapper, so a changed inset never remounts the app.
  return <SafeAreaInsetsContext.Provider value={{ ...insets, bottom }}>{children}</SafeAreaInsetsContext.Provider>;
}
