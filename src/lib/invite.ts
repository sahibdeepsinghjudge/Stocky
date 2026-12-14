import { LINKS } from '@/constants/links';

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

/** Opens Stocky (web app, or the app once Android links are verified) straight at "join this home". */
export const familyInviteLink = (code: string) => `${LINKS.webApp}/i/${cleanInviteCode(code)}`;

/** Safe to share anywhere: it never lets anyone into your pantry, it only says who sent them. */
export const referralLink = (code: string) => `${LINKS.webApp}/r/${cleanInviteCode(code)}`;

export function inviteMessage(homeName: string, code: string): string {
  return [
    `Join ${homeName} on Stocky so we all see what's at home and what to buy 🛒`,
    '',
    `Tap to join: ${familyInviteLink(code)}`,
    '',
    `Or open Stocky, tap "I have an invite code" and enter ${formatInviteCode(code)}`,
  ].join('\n');
}

export function referralMessage(code: string): string {
  return [
    `I use Stocky to keep track of our kitchen. It tells me before the atta, milk or dal runs out, and the whole family shares one shopping list.`,
    '',
    `It's free. Start with my link and we both get 5 extra items: ${referralLink(code)}`,
  ].join('\n');
}

/** The line under a shared shopping list: a friendly "sent from" that brings new homes in. */
export const listFooter = (code: string) => `Made with Stocky, our family pantry app:\n${referralLink(code)}`;
