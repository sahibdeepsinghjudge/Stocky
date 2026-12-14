// Phones run the real app: nothing to install. See install-app.web.ts for the browser.
export function useInstallOffer(): { kind: 'prompt' | 'ios' | null; install: () => Promise<void>; dismiss: () => void } {
  return { kind: null, install: async () => {}, dismiss: () => {} };
}
