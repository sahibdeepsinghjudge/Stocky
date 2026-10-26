import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type Member = { user_id: string; role: 'owner' | 'member'; name: string; mascot: string };

/** `version` changes (e.g. your own name or Stocky) make it fetch again. */
export function useMembers(householdId: string | undefined, version?: string) {
  const [members, setMembers] = useState<Member[]>([]);

  useEffect(() => {
    if (!householdId) return;
    let cancelled = false;
    supabase
      .from('household_members')
      .select('user_id, role, joined_at, profiles(display_name, mascot)')
      .eq('household_id', householdId)
      .order('joined_at')
      .then(({ data }) => {
        if (cancelled || !data) return;
        setMembers(
          (data as unknown as { user_id: string; role: Member['role']; profiles: { display_name: string | null; mascot: string | null } | null }[]).map((m) => ({
            user_id: m.user_id,
            role: m.role,
            name: m.profiles?.display_name ?? 'Someone',
            mascot: m.profiles?.mascot ?? 'classic',
          })),
        );
      });
    return () => {
      cancelled = true;
    };
  }, [householdId, version]);

  return members;
}
