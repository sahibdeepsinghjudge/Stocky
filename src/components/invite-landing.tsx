import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { notify } from '@/lib/confirm';
import { pendingInvite, type PendingInvite } from '@/lib/pending-invite';
import { useSession } from '@/providers/session';

/**
 * What /i/CODE (family invite) and /r/CODE (friend referral) do: remember the code, then
 * carry on to wherever this person belongs. Welcome, Join and Create pick the code up from there.
 */
export function InviteLanding({ kind }: { kind: PendingInvite['kind'] }) {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { household } = useSession();

  // Saved before the first render finishes, so Welcome / Join already see it when we redirect.
  // Someone already in a home keeps theirs: a referral means nothing now, and a family code
  // can't be used without leaving first.
  useState(() => {
    if (code && !household) pendingInvite.set(kind, code);
    return true;
  });

  const otherHome = kind === 'family' && !!code && !!household && household.invite_code !== code.toUpperCase();
  const homeName = household?.name;
  useEffect(() => {
    if (otherHome) notify('You already have a home', `You're in ${homeName}. To join a different home, leave yours first in Settings → Leave home.`);
  }, [otherHome, homeName]);

  return <Redirect href="/" />;
}
