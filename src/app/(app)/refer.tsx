import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { MascotGuide } from '@/components/mascot-guide';
import { Screen } from '@/components/screen';
import { Radius } from '@/constants/theme';
import { referralLink, referralMessage } from '@/lib/invite';
import { freeLimitOf, planOf, REFERRAL_BONUS, REFERRAL_BONUS_CAP } from '@/lib/purchases';
import { copyText, shareOnWhatsApp, shareText } from '@/lib/share';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

/** "Give 5, get 5": tell friends about Stocky; each new home that starts with your link earns both homes 5 items. */
export default function ReferSheet() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { household } = useSession();
  const [friends, setFriends] = useState<number | null>(null);

  useEffect(() => {
    supabase.rpc('referral_count').then(({ data }) => setFriends(typeof data === 'number' ? data : 0));
  }, []);

  if (!household?.referral_code) return null;
  const bonus = household.bonus_items ?? 0;
  const capped = bonus >= REFERRAL_BONUS_CAP;
  const unlocked = planOf(household).unlocked;
  const link = referralLink(household.referral_code);
  const message = referralMessage(household.referral_code);

  const guide = unlocked
    ? "Your home has Stocky Pro already. Your friends still get 5 extra free items when they start with your link!"
    : capped
      ? `You've earned the most free items there are: ${freeLimitOf(household)} in all. Your friends still get 5 extra.`
      : `Every friend who starts their home with your link gets ${REFERRAL_BONUS} extra free items, and so do you.`;

  return (
    <Screen
      sheet
      header={<View style={{ height: 22 }} />}
      footer={
        <>
          <Button title="Share on WhatsApp" variant="whatsapp" onPress={() => shareOnWhatsApp(message)} />
          <Button title="More ways to share" variant="plain" onPress={() => shareText(message)} />
        </>
      }>
      <MascotGuide stacked mood="excited" fill={0.85} message={guide} />

      <View style={styles.hero}>
        <Text style={styles.big}>Give 5, get 5</Text>
        <Text style={[Type.callout, { textAlign: 'center' }]}>Know a family that keeps running out of things? Send them Stocky.</Text>
      </View>

      <View style={styles.stats}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{friends ?? '–'}</Text>
          <Text style={styles.statLabel}>{friends === 1 ? 'home joined' : 'homes joined'}</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.stat}>
          <Text style={styles.statValue}>+{bonus}</Text>
          <Text style={styles.statLabel}>free items earned</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={Type.headline}>How it works</Text>
        {[
          'Share your link with friends and relatives.',
          'They start their own home with it. It is free.',
          `Both homes get ${REFERRAL_BONUS} more free items, straight away. You can earn up to ${REFERRAL_BONUS_CAP}.`,
        ].map((line, i) => (
          <View key={line} style={styles.stepRow}>
            <View style={styles.stepNum}>
              <Text style={styles.stepNumText}>{i + 1}</Text>
            </View>
            <Text style={[Type.callout, { flex: 1, color: Colors.ink }]}>{line}</Text>
          </View>
        ))}
      </View>

      <Pressable onPress={() => copyText(link)} accessibilityRole="button" accessibilityLabel={`Your link, ${link}. Copy`} style={styles.link}>
        <Text style={styles.linkText} numberOfLines={1}>
          {link.replace(/^https:\/\//, '')}
        </Text>
        <Text style={styles.copy}>Copy</Text>
      </Pressable>
      <Text style={[Type.footnote, { textAlign: 'center' }]}>This link only says you sent them. It never shows your pantry: family joins with the invite in Settings.</Text>
    </Screen>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  hero: { alignItems: 'center', gap: 6 },
  big: { ...Type.largeTitle, fontSize: 32, lineHeight: 38, textAlign: 'center' },
  stats: { flexDirection: 'row', backgroundColor: Colors.brand, borderRadius: Radius.card, paddingVertical: 18 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 30, fontWeight: '800', color: '#FFFFFF' },
  statLabel: { fontSize: 13, fontWeight: '600', color: '#E4E1FF' },
  statDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.25)' },
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, padding: 18, gap: 12 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepNum: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontSize: 14, fontWeight: '800', color: Colors.brandText },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.card, borderRadius: Radius.field, paddingHorizontal: 14, height: 50 },
  linkText: { flex: 1, fontSize: 15, fontWeight: '600', color: Colors.ink, fontFamily: 'Menlo' },
  copy: { fontSize: 15, fontWeight: '700', color: Colors.brandText },
}));
