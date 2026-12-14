import { useSyncExternalStore } from 'react';

// "Add Stocky to your home screen" for people using the web app: it then opens full screen
// like an app, which brings them back far more often than a bookmark in a browser tab.
//   prompt → Chrome/Edge/Android gave us an install prompt to show
//   ios    → Safari on iPhone: there's no prompt, so we explain Share → Add to Home Screen

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const DISMISSED_KEY = 'stocky.installOfferDismissedAt';
const SNOOZE = 7 * 86_400_000;

let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const standalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

const isIOSSafari = () =>
  typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent) && /Safari/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);

const snoozed = () => {
  try {
    return Date.now() - Number(localStorage.getItem(DISMISSED_KEY) ?? 0) < SNOOZE;
  } catch {
    return false;
  }
};

let dismissed = snoozed();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // We show our own card instead of the browser's mini-bar.
    deferred = e as InstallEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    emit();
  });
}

function kindNow(): 'prompt' | 'ios' | null {
  if (dismissed || standalone()) return null;
  if (deferred) return 'prompt';
  return isIOSSafari() ? 'ios' : null;
}

export function useInstallOffer() {
  const kind = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    kindNow,
  );
  return {
    kind,
    install: async () => {
      if (!deferred) return;
      await deferred.prompt();
      await deferred.userChoice.catch(() => null);
      deferred = null;
      emit();
    },
    dismiss: () => {
      dismissed = true;
      try {
        localStorage.setItem(DISMISSED_KEY, String(Date.now()));
      } catch {}
      emit();
    },
  };
}
