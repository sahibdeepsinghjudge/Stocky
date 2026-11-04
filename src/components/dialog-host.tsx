import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Button } from '@/components/button';
import { Mascot, type MascotMood } from '@/components/mascot';
import { Duration, Ease } from '@/constants/motion';
import { Radius } from '@/constants/theme';
import { settleDialog, useCurrentDialog, type DialogTone } from '@/lib/confirm';
import { haptic } from '@/lib/haptics';
import { makeStyles, useTheme } from '@/providers/theme';

const MOOD: Record<DialogTone, { mood: MascotMood; fill: number }> = {
  default: { mood: 'happy', fill: 0.6 },
  destructive: { mood: 'sad', fill: 0.2 },
  info: { mood: 'thinking', fill: 0.45 },
};

/**
 * Shows the dialogs asked for with confirmDialog() / notify(). Mount once, at the root.
 * It uses a transparent Modal so it also sits above native sheets (Add, Unlock…).
 * Motion: the page dims and the card rises 16pt into place; on answer it drops away quicker.
 */
export function DialogHost() {
  const { Colors } = useTheme();
  const styles = useStyles();
  const current = useCurrentDialog();
  const [closing, setClosing] = useState<number | null>(null);
  // Keep the Modal up for a beat between back-to-back dialogs (e.g. "Delete account?" → "Are you sure?"),
  // so iOS doesn't try to present a new one while the old one is still dismissing.
  const [visible, setVisible] = useState(false);
  const [lastId, setLastId] = useState<number | null>(null);
  if (current && !visible) setVisible(true);

  const shown = useSharedValue(0);
  const id = current?.id ?? null;

  useEffect(() => {
    if (id === null) {
      const t = setTimeout(() => setVisible(false), 120);
      return () => clearTimeout(t);
    }
    shown.set(0);
    shown.set(withTiming(1, { duration: 280, easing: Ease.out }));
  }, [id, shown]);

  if (id !== lastId) {
    setLastId(id);
    if (id !== null && current?.tone === 'destructive') haptic.warning();
  }

  const answer = (ok: boolean) => {
    if (!current || closing === current.id) return;
    const answering = current.id;
    setClosing(answering);
    shown.set(withTiming(0, { duration: Duration.exit, easing: Ease.in }));
    setTimeout(() => {
      setClosing(null);
      settleDialog(answering, ok);
    }, Duration.exit);
  };

  const backdropStyle = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const cardStyle = useAnimatedStyle(() => {
    const t = shown.get();
    return { opacity: t, transform: [{ translateY: interpolate(t, [0, 1], [16, 0]) }, { scale: interpolate(t, [0, 1], [0.96, 1]) }] };
  });

  const mood = current ? MOOD[current.tone] : MOOD.default;

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => answer(false)}>
      {current ? (
        <View style={styles.root}>
          <Animated.View style={[styles.backdrop, backdropStyle]}>
            <Pressable style={{ flex: 1 }} onPress={() => answer(false)} accessibilityLabel={current.cancel ?? 'Close'} />
          </Animated.View>
          <Animated.View style={[styles.card, cardStyle]} accessibilityViewIsModal accessibilityRole="alert">
            <Mascot size={72} mood={mood.mood} fill={mood.fill} />
            <Text style={styles.title}>{current.title}</Text>
            {current.message ? <Text style={styles.message}>{current.message}</Text> : null}
            <View style={styles.actions}>
              <Button
                title={current.confirm}
                onPress={() => answer(true)}
                style={current.tone === 'destructive' ? { ...styles.button, backgroundColor: Colors.low } : styles.button}
              />
              {current.cancel ? <Button title={current.cancel} variant="plain" onPress={() => answer(false)} style={styles.cancel} /> : null}
            </View>
          </Animated.View>
        </View>
      ) : null}
    </Modal>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  backdrop: { position: 'absolute', inset: 0, backgroundColor: 'rgba(14, 11, 40, 0.48)' },
  card: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.card,
    borderRadius: Radius.sheet,
    paddingTop: 20,
    paddingHorizontal: 22,
    paddingBottom: 14,
    boxShadow: '0 20px 50px rgba(14, 11, 40, 0.28)',
  },
  title: { ...Type.title, textAlign: 'center', marginTop: 2 },
  message: { ...Type.callout, textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: 2, marginTop: 12 },
  button: { height: 52 },
  cancel: { height: 46 },
}));
