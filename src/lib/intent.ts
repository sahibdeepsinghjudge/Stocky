// Remembers what someone tapped on the welcome screen ("I have an invite code")
// across the email → code → name steps, so we can take them straight to Join.
let intent: 'create' | 'join' = 'create';

export const onboardingIntent = {
  get: () => intent,
  set: (next: 'create' | 'join') => {
    intent = next;
  },
};
