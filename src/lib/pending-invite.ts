import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { cleanInviteCode } from '@/lib/invite';
import { supabase } from '@/lib/supabase';

// An invite someone arrived with (a /i/CODE or /r/CODE link, or the Play install referrer),
// kept until they've signed in and used it. Stored so it survives the email-code round trip.
//   family   → join that home
//   referral → start a new home; both homes get 5 extra free items

export type PendingInvite = { kind: 'family' | 'referral'; code: string };

const KEY = 'stocky.pendingInvite';
const REFERRER_CHECKED = 'stocky.installReferrerChecked';
const listeners = new Set<() => void>();

function read(): PendingInvite | null {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingInvite;
    return parsed.code?.length === 6 && (parsed.kind === 'family' || parsed.kind === 'referral') ? parsed : null;
  } catch {
    return null;
  }
}

let current: PendingInvite | null = read();

function write(next: PendingInvite | null) {
  current = next;
  try {
    if (next) globalThis.localStorage?.setItem(KEY, JSON.stringify(next));
    else globalThis.localStorage?.removeItem(KEY);
  } catch {
    // Storage is a convenience; the in-memory value still works for this session.
  }
  listeners.forEach((l) => l());
}

export const pendingInvite = {
  get: () => current,
  set: (kind: PendingInvite['kind'], code: string) => {
    const clean = cleanInviteCode(code);
    if (clean.length === 6) write({ kind, code: clean });
  },
  clear: () => write(null),
};

export function usePendingInvite() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

export type InvitePreview = { kind: 'family' | 'referral'; homeName: string; members: number };

/** The home behind a code, for "Join Aman's Home" before anyone signs in. Null while loading or unknown. */
export function useInvitePreview(invite: PendingInvite | null): InvitePreview | null {
  const [preview, setPreview] = useState<{ code: string; value: InvitePreview } | null>(null);
  const code = invite?.code ?? null;
  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    supabase.rpc('invite_preview', { p_code: code }).then(({ data }) => {
      const row = (data as { kind: 'family' | 'referral'; home_name: string; members: number }[] | null)?.[0];
      if (!cancelled && row) setPreview({ code, value: { kind: row.kind, homeName: row.home_name, members: row.members } });
    });
    return () => {
      cancelled = true;
    };
  }, [code]);
  return preview && preview.code === code ? preview.value : null;
}

/**
 * Android: someone who tapped an invite link and installed from Google Play arrives with
 * the code in the install referrer ("invite=KX492P" or "ref=KX492P"). Checked once per install.
 */
export async function checkInstallReferrer() {
  if (Platform.OS !== 'android' || current) return;
  try {
    if (globalThis.localStorage?.getItem(REFERRER_CHECKED)) return;
    globalThis.localStorage?.setItem(REFERRER_CHECKED, '1');
    const Application = await import('expo-application');
    const referrer = decodeURIComponent(await Application.getInstallReferrerAsync());
    const family = referrer.match(/(?:^|&)invite=([A-Za-z0-9-]{6,7})/);
    const referral = referrer.match(/(?:^|&)ref=([A-Za-z0-9-]{6,7})/);
    if (family) pendingInvite.set('family', family[1]);
    else if (referral) pendingInvite.set('referral', referral[1]);
  } catch {
    // No referrer (sideloaded, old Play Store): nothing to do.
  }
}

/** Play Store link that carries an invite through the install (read back by checkInstallReferrer). */
export function playLinkWith(invite: PendingInvite, base: string) {
  const referrer = `${invite.kind === 'family' ? 'invite' : 'ref'}=${invite.code}&utm_source=stocky_invite`;
  return `${base}&referrer=${encodeURIComponent(referrer)}`;
}
