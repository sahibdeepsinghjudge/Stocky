import { router } from 'expo-router';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { Wordmark } from '@/components/brand-bar';
import { Button } from '@/components/button';
import { ItemIcon } from '@/components/item-icon';
import { Mascot } from '@/components/mascot';
import { Screen } from '@/components/screen';
import { feedback } from '@/lib/feedback';
import { onboardingIntent } from '@/lib/intent';
import { usePendingInvite, useInvitePreview } from '@/lib/pending-invite';
import { makeStyles, useTheme } from '@/providers/theme';

// Groceries scattered around the jar, as in the design. Positions are relative to the 300×300 hero box.
const FLOATING = [
  { emoji: '🥛', name: 'Milk', category: 'dairy', size: 60, left: 6, top: 18, rotate: -12 },
  { emoji: '🍅', name: 'Tomatoes', category: 'veggies', size: 54, left: 236, top: 8, rotate: 10 },
  { emoji: '🥚', name: 'Eggs', category: 'dairy', size: 52, left: 0, top: 182, rotate: 8 },
  { emoji: '🌾', name: 'Atta', category: 'staples', size: 62, left: 232, top: 174, rotate: -8 },
  { emoji: '🧅', name: 'Onions', category: 'veggies', size: 46, left: 127, top: 252, rotate: 4 },
];

const TILE = { left: 75, top: 70, size: 150 };
const CENTER = { x: TILE.left + TILE.size / 2, y: TILE.top + TILE.size / 2 };

// The intro, in ms: the jar blinks at you, hops into its purple box, and the groceries burst out of it.
const T = { hop: 1300, land: 1720, burst: 1760, burstLength: 760, copy: 2200 };

export default function WelcomeScreen() {
  const { Type } = useTheme();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  // Arrived through an invite link: say whose, and make joining the obvious button.
  const invite = usePendingInvite();
  const preview = useInvitePreview(invite);
  const familyInvite = invite?.kind === 'family';
  const homeName = preview?.homeName;
  const jarY = useSharedValue(reduceMotion ? 0 : -34);
  const jarScale = useSharedValue(reduceMotion ? 1 : 1.12);
  const tile = useSharedValue(reduceMotion ? 1 : 0);
  const burst = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    const smooth = Easing.inOut(Easing.cubic);
    tile.set(withDelay(T.hop, withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) })));
    jarY.set(withDelay(T.hop, withTiming(0, { duration: T.land - T.hop, easing: smooth })));
    jarScale.set(
      withDelay(
        T.hop,
        withSequence(
          withTiming(1, { duration: T.land - T.hop, easing: smooth }),
          withTiming(0.94, { duration: 70 }), // a tiny squash as it lands
          withTiming(1, { duration: 110 }),
        ),
      ),
    );
    burst.set(withDelay(T.burst, withTiming(1, { duration: T.burstLength, easing: Easing.linear })));
    const landed = setTimeout(feedback.chirp, T.land);
    const popped = setTimeout(feedback.pop, T.burst + 80);
    return () => {
      clearTimeout(landed);
      clearTimeout(popped);
    };
  }, [reduceMotion, tile, jarY, jarScale, burst]);

  const tileStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, tile.value * 2), transform: [{ scale: interpolate(tile.value, [0, 1], [0.4, 1]) }] }));
  const jarStyle = useAnimatedStyle(() => ({ transform: [{ translateY: jarY.value }, { scale: jarScale.value }] }));

  return (
    <Screen
      bare
      fill
      footer={
        <>
          <Button
            title={familyInvite ? (homeName ? `Join ${homeName}` : 'Join my family') : 'Get started'}
            onPress={() => {
              onboardingIntent.set(familyInvite ? 'join' : 'create');
              router.push('/email');
            }}
          />
          <Button
            title={familyInvite ? 'Start my own home instead' : 'I have an invite code'}
            variant="plain"
            onPress={() => {
              onboardingIntent.set(familyInvite ? 'create' : 'join');
              router.push('/email');
            }}
          />
        </>
      }>
      <View style={styles.hero}>
        <View style={styles.cluster} accessible accessibilityRole="image" accessibilityLabel="Stocky the jar, surrounded by groceries">
          {FLOATING.map((f, i) => (
            <BurstIcon key={f.name} item={f} index={i} burst={burst} />
          ))}
          <Animated.View style={[styles.tile, tileStyle]} />
          <Animated.View style={[styles.jar, jarStyle]}>
            <Mascot size={TILE.size} mood="happy" fill={0.6} animated blinkDelay={500} noShadow />
          </Animated.View>
        </View>
        <Animated.View entering={reduceMotion ? undefined : FadeIn.delay(T.copy).duration(400)} style={styles.copy}>
          <Wordmark size={42} />
          <Text style={styles.headline}>Never forget what's at home.</Text>
          <Text style={[Type.body, styles.body]}>See what's running low before it runs out, and shop only for what you need.</Text>
          {invite ? (
            <View style={styles.invite} accessibilityLiveRegion="polite">
              <Text style={styles.inviteText}>
                {familyInvite
                  ? homeName
                    ? `You're invited to ${homeName}${preview && preview.members > 1 ? ` (${preview.members} people)` : ''}. Joining is free.`
                    : "You're invited to join your family's home. Joining is free."
                  : homeName
                    ? `${homeName} sent you Stocky. Start your home and you both get 5 extra free items.`
                    : 'A friend sent you Stocky. Setting up your home is free.'}
              </Text>
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Screen>
  );
}

/** A grocery that flies out of the box to its spot, each one a beat after the last. */
function BurstIcon({ item, index, burst }: { item: (typeof FLOATING)[number]; index: number; burst: SharedValue<number> }) {
  const fromX = CENTER.x - (item.left + item.size / 2);
  const fromY = CENTER.y - (item.top + item.size / 2);
  const style = useAnimatedStyle(() => {
    const start = (index * 55) / T.burstLength;
    const local = Math.min(1, Math.max(0, (burst.value - start) / (1 - start)));
    const p = Easing.out(Easing.cubic)(local);
    return {
      opacity: Math.min(1, local * 3),
      transform: [
        { translateX: fromX * (1 - p) },
        { translateY: fromY * (1 - p) },
        { scale: 0.3 + 0.7 * p },
        { rotate: `${item.rotate * p}deg` },
      ],
    };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: item.left, top: item.top }, style]}>
      <ItemIcon emoji={item.emoji} name={item.name} category={item.category} size={item.size} />
    </Animated.View>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24, paddingTop: 12 },
  cluster: { width: 300, height: 300 },
  tile: {
    position: 'absolute',
    left: TILE.left,
    top: TILE.top,
    width: TILE.size,
    height: TILE.size,
    borderRadius: TILE.size * 0.225,
    backgroundColor: Colors.brand,
    boxShadow: '0 8px 22px rgba(30,27,75,0.22)',
  },
  jar: { position: 'absolute', left: TILE.left, top: TILE.top },
  copy: { alignItems: 'center', gap: 10 },
  headline: { ...Type.largeTitle, fontSize: 30, lineHeight: 36, textAlign: 'center' },
  body: { color: Colors.inkSecondary, textAlign: 'center', maxWidth: 320 },
  invite: { backgroundColor: Colors.brandTint, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, maxWidth: 340, marginTop: 4 },
  inviteText: { fontSize: 15, fontWeight: '700', color: Colors.brandText, textAlign: 'center', lineHeight: 21 },
}));
