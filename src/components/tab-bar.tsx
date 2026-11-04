import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Duration, Ease } from '@/constants/motion';
import { expandTabBar, TAB_BAR_HEIGHT, tabBarBottom, tabBarCompact } from '@/lib/tab-bar';
import { makeStyles, useTheme } from '@/providers/theme';

const PAD = 6;

/**
 * Stocky's floating tab bar: a rounded pill that hovers over the content, with a brand-tint
 * highlight that glides to the selected tab. While you scroll down it tucks into a compact,
 * icon-only pill; it steps aside entirely while the keyboard is up.
 */
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { Colors, scheme } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const count = state.routes.length;
  const tabWidth = width ? (width - PAD * 2) / count : 0;

  const position = useSharedValue(state.index);
  useEffect(() => {
    position.set(withTiming(state.index, { duration: Duration.move, easing: Ease.out }));
    expandTabBar();
  }, [state.index, position]);

  const { progress: keyboard } = useReanimatedKeyboardAnimation();

  const barStyle = useAnimatedStyle(() => {
    const c = tabBarCompact.get();
    const k = keyboard.get();
    return {
      opacity: 1 - k,
      transform: [{ translateY: interpolate(c, [0, 1], [0, 10]) + k * (TAB_BAR_HEIGHT + 40) }, { scale: interpolate(c, [0, 1], [1, 0.86]) }],
    };
  });
  const indicatorStyle = useAnimatedStyle(() => ({
    width: tabWidth,
    transform: [{ translateX: position.get() * tabWidth }],
  }));

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: tabBarBottom(insets.bottom) }]}>
      <Animated.View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={[styles.bar, { boxShadow: `0 10px 30px rgba(20,16,60,${scheme === 'dark' ? 0.55 : 0.16})` }, barStyle]}
        role="tablist">
        {tabWidth ? <Animated.View style={[styles.indicator, indicatorStyle]} /> : null}
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = index === state.index;
          const color = focused ? Colors.brandText : Colors.inkTertiary;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const badge = options.tabBarBadge;
          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            else if (focused) expandTabBar();
          };
          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={`${label}${badge ? `, ${badge} to buy` : ''}`}
              style={styles.item}>
              <TabContent color={color} focused={focused} label={label} badge={badge}>
                {options.tabBarIcon?.({ focused, color, size: 26 })}
              </TabContent>
            </Pressable>
          );
        })}
      </Animated.View>
    </View>
  );
}

function TabContent({ children, label, color, focused, badge }: { children: React.ReactNode; label: string; color: string; focused: boolean; badge?: string | number }) {
  const styles = useStyles();
  // Compact: the label fades away and the icon settles into the middle of the slimmer pill.
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(tabBarCompact.get(), [0, 1], [0, 8]) }] }));
  const labelStyle = useAnimatedStyle(() => {
    const c = tabBarCompact.get();
    return { opacity: interpolate(c, [0, 0.6], [1, 0], 'clamp'), transform: [{ translateY: interpolate(c, [0, 1], [0, 6]) }] };
  });
  return (
    <>
      <Animated.View style={iconStyle}>
        {children}
        {badge !== undefined ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ) : null}
      </Animated.View>
      <Animated.Text numberOfLines={1} style={[styles.label, { color }, focused && styles.labelOn, labelStyle]}>
        {label}
      </Animated.Text>
    </>
  );
}

const useStyles = makeStyles((Colors) => ({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 28 },
  bar: {
    width: '100%',
    maxWidth: 380,
    height: TAB_BAR_HEIGHT,
    borderRadius: TAB_BAR_HEIGHT / 2,
    padding: PAD,
    flexDirection: 'row',
    backgroundColor: Colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.hairline,
    transformOrigin: '50% 100%',
  },
  indicator: { position: 'absolute', top: PAD, bottom: PAD, left: PAD, borderRadius: (TAB_BAR_HEIGHT - PAD * 2) / 2, backgroundColor: Colors.brandTint },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 1 },
  label: { fontSize: 11, fontWeight: '600' },
  labelOn: { fontWeight: '700' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    backgroundColor: '#F2555A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.card,
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
}));
