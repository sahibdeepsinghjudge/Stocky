import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandBar } from '@/components/brand-bar';
import { useTabBarScroll, useTabBarSpace } from '@/lib/tab-bar';
import { makeStyles } from '@/providers/theme';

type Props = {
  children: ReactNode;
  /** Pinned to the bottom; rides on top of the keyboard when it opens. */
  footer?: ReactNode;
  back?: boolean | string;
  step?: { current: number; total: number };
  /** Hide the brand bar (e.g. the welcome screen shows a big logo instead). */
  bare?: boolean;
  /** Replaces the brand bar (sheets show their own title row). */
  header?: ReactNode;
  /** Inside a sheet: no top safe-area padding. */
  sheet?: boolean;
  /** Stretch content to the full height (for centred, input-free screens like Welcome). */
  fill?: boolean;
  /** A tab screen: leaves room for the floating tab bar and tucks it away while scrolling down. */
  tabs?: boolean;
};

/**
 * Every Stocky screen: brand bar, scrolling content that keeps the focused input
 * visible above the keyboard, and a primary action that sticks to the keyboard.
 */
export function Screen({ children, footer, back, step, bare, header, sheet, fill, tabs }: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [footerHeight, setFooterHeight] = useState(0);
  const tabSpace = useTabBarSpace();
  const tabScroll = useTabBarScroll();
  const barSpace = tabs ? tabSpace : 0;

  return (
    <View style={[styles.root, { paddingTop: sheet ? 0 : insets.top }]}>
      {header ?? (bare ? null : <BrandBar back={back} step={step} />)}
      <KeyboardAwareScrollView
        bottomOffset={footerHeight + 12}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        // Natural-height content: the screen only scrolls when it really doesn't fit,
        // instead of always scrolling by a keyboard's height into empty space.
        alwaysBounceVertical={false}
        overScrollMode="never"
        {...(tabs ? tabScroll : null)}
        contentContainerStyle={[styles.content, fill && styles.fill, { paddingBottom: footerHeight + barSpace + 24 }]}>
        {children}
      </KeyboardAwareScrollView>
      {footer ? (
        // On a tab screen the footer sits just above the floating bar (which hides with the keyboard).
        <KeyboardStickyView style={styles.footerWrap} offset={{ closed: -barSpace, opened: tabs ? 0 : Math.max(insets.bottom - 12, 0) }}>
          <View
            onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
            style={[styles.footer, tabs && styles.footerTabs, { paddingBottom: tabs ? 12 : Math.max(insets.bottom, 16) }]}>
            {footer}
          </View>
        </KeyboardStickyView>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  root: { flex: 1, backgroundColor: Colors.ground },
  content: { paddingHorizontal: 20, paddingTop: 12, gap: 20 },
  fill: { flexGrow: 1 },
  footerWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  footer: { paddingHorizontal: 20, paddingTop: 12, gap: 6, backgroundColor: Colors.ground },
  footerTabs: { backgroundColor: 'transparent' },
}));
