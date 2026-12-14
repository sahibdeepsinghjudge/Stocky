import { pendingInvite } from '@/lib/pending-invite';

// Remembers what someone tapped on the welcome screen ("I have an invite code")
// across the email → code → name steps, so we can take them straight to Join.
// If the app restarted in between, a family invite link they came with still means "join".
let intent: 'create' | 'join' | null = null;

export const onboardingIntent = {
  get: (): 'create' | 'join' => intent ?? (pendingInvite.get()?.kind === 'family' ? 'join' : 'create'),
  set: (next: 'create' | 'join') => {
    intent = next;
  },
};
