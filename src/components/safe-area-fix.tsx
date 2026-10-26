import type { PropsWithChildren } from 'react';

/** Phones report safe areas correctly; only the web build needs a fix (see safe-area-fix.web.tsx). */
export function SafeAreaFix({ children }: PropsWithChildren) {
  return children;
}
