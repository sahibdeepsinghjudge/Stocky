// Invite codes are 6 characters from an alphabet without look-alikes (see generate_invite_code in SQL).
const INVITE_ALPHABET = /[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g;

/** Keeps only valid code characters, uppercased, max 6. */
export function cleanInviteCode(input: string): string {
  return input.toUpperCase().replace(INVITE_ALPHABET, '').slice(0, 6);
}

/** "KX492P" → "KX4-92P" */
export function formatInviteCode(code: string): string {
  const clean = cleanInviteCode(code);
  return clean.length > 3 ? `${clean.slice(0, 3)}-${clean.slice(3)}` : clean;
}

export function inviteMessage(homeName: string, code: string): string {
  return `Join ${homeName} on Stocky so we can see what's at home and what to buy.\n\nOpen Stocky, tap "Join my family" and enter: ${formatInviteCode(code)}`;
}
