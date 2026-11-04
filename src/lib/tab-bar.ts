import { useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { makeMutable, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ease } from '@/constants/motion';

// The floating tab bar shrinks to a compact pill while you scroll down a list (more room for
// the pantry) and comes back as soon as you scroll up, reach the top, or switch tabs.

/** 0 = full bar, 1 = compact. Read on the UI thread by the tab bar. */
export const tabBarCompact = makeMutable(0);
let compactTarget = 0;

function setCompact(next: 0 | 1) {
  if (compactTarget === next) return;
  compactTarget = next;
  tabBarCompact.set(withTiming(next, { duration: next ? 280 : 240, easing: Ease.out }));
}

export const expandTabBar = () => setCompact(0);

/** Height of the floating bar itself (full size). */
export const TAB_BAR_HEIGHT = 64;

/** Gap between the bar and the bottom of the screen. */
export function tabBarBottom(bottomInset: number) {
  return Math.max(bottomInset - 10, 12);
}

/** How much room to leave under scrolling content (and above sticky footers) for the floating bar. */
export function useTabBarSpace() {
  const { bottom } = useSafeAreaInsets();
  return tabBarBottom(bottom) + TAB_BAR_HEIGHT + 12;
}

/** Scroll props for a tab screen's main list: hides the labels on the way down, back on the way up. */
export function useTabBarScroll() {
  const last = useRef(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const y = contentOffset.y;
    const dy = y - last.current;
    last.current = y;
    const atEnd = y + layoutMeasurement.height >= contentSize.height - 24;
    if (y < 48) setCompact(0);
    else if (dy > 4 && !atEnd) setCompact(1);
    else if (dy < -6) setCompact(0);
  };
  return { onScroll, scrollEventThrottle: 16 } as const;
}
