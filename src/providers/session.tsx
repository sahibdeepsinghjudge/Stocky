import type { Session } from '@supabase/supabase-js';
import { createContext, use, useCallback, useEffect, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';

import { supabase } from '@/lib/supabase';

export type Profile = {
  id: string;
  display_name: string | null;
  onboarded_at: string | null;
  mascot: string;
};

export type Household = {
  id: string;
  name: string;
  people_count: number;
  invite_code: string;
  owner_id: string;
  low_alert_days: number;
  unlocked_at: string | null;
  /** When paid access ends; null = lifetime (or never unlocked). */
  unlocked_until: string | null;
  unlocked_by: string | null;
  /** Set while usage is paused (away from home): stock doesn't go down. */
  paused_at: string | null;
  /** Shareable "a friend sent me" code; never lets anyone into the home (that's invite_code). '' until referrals are live. */
  referral_code: string;
  /** Extra free items earned through referrals (5 per side, see claim_referral). */
  bonus_items: number;
};

type Account = {
  profile: Profile | null;
  household: Household | null;
  role: 'owner' | 'member' | null;
};

type SessionState = Account & {
  /** True until we know whether someone is signed in and have loaded their account. */
  loading: boolean;
  session: Session | null;
  error: string | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionState | null>(null);

/** The onboarding screen to resume on, if someone quit halfway. */
export function onboardingStep(profile: Profile | null, household: Household | null, role: Account['role']) {
  if (household) return role === 'owner' ? 'invite' : 'ready';
  return profile?.display_name ? 'start' : 'name';
}

const EMPTY_ACCOUNT: Account ={ profile: null, household: null, role: null };

/**
 * Referral fields, read on their own so the app keeps working against a database that
 * doesn't have them yet (referrals simply stay hidden: referral_code '' and no bonus).
 */
async function fetchReferral(homeId: string): Promise<Pick<Household, 'referral_code' | 'bonus_items'>> {
  const { data, error } = await supabase.from('households').select('referral_code, bonus_items').eq('id', homeId).maybeSingle();
  if (error || !data) return { referral_code: '', bonus_items: 0 };
  return data as Pick<Household, 'referral_code' | 'bonus_items'>;
}

async function fetchAccount(userId: string): Promise<Account> {
  const [profileRes, memberRes] = await Promise.all([
    supabase.from('profiles').select('id, display_name, onboarded_at, mascot').eq('id', userId).single(),
    supabase
      .from('household_members')
      .select('role, households(id, name, people_count, invite_code, owner_id, low_alert_days, unlocked_at, unlocked_until, unlocked_by, paused_at)')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);
  if (profileRes.error) throw profileRes.error;
  if (memberRes.error) throw memberRes.error;

  const member = memberRes.data as { role: 'owner' | 'member'; households: Omit<Household, 'referral_code' | 'bonus_items'> | null } | null;
  const home = member?.households ?? null;
  return {
    profile: profileRes.data,
    household: home ? { ...home, ...(await fetchReferral(home.id)) } : null,
    role: member?.role ?? null,
  };
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [account, setAccount] = useState<Account>(EMPTY_ACCOUNT);
  const [accountUserId, setAccountUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setSessionReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;

  const load = useCallback(async (id: string) => {
    try {
      const next = await fetchAccount(id);
      setAccount(next);
      setAccountUserId(id);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load your account");
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    fetchAccount(userId).then(
      (next) => {
        if (cancelled) return;
        setAccount(next);
        setAccountUserId(userId);
        setError(null);
      },
      (e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Couldn't load your account");
      },
    );
    // Pick up changes made on other phones (renames, unlocks) when the app comes back.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') load(userId);
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [userId, load]);

  const refresh = useCallback(async () => {
    if (userId) await load(userId);
  }, [userId, load]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  // Wait for the account that belongs to the current session, so guards never flash the wrong screen.
  const loading = !sessionReady || (userId !== null && accountUserId !== userId && !error);
  // Never expose a previous user's account after signing out or switching.
  const current = userId !== null && accountUserId === userId ? account : EMPTY_ACCOUNT;

  return (
    <SessionContext value={{ ...current, session, loading, error: userId ? error : null, refresh, signOut }}>
      {children}
    </SessionContext>
  );
}

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession must be used inside <SessionProvider>');
  return value;
}
