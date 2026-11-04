import { Tabs } from 'expo-router/js-tabs';
import { Easing } from 'react-native';

import { FloatingTabBar } from '@/components/tab-bar';
import { ListIcon, PantryIcon, SettingsIcon, TabIconMotion } from '@/components/tab-icons';
import { haptic } from '@/lib/haptics';
import { usePantry } from '@/providers/pantry';
import { useTheme } from '@/providers/theme';

// Same curve as Ease.out in constants/motion (tab scenes animate with RN Animated, not Reanimated).
const SHIFT = { animation: 'timing', config: { duration: 260, easing: Easing.bezier(0.16, 1, 0.3, 1) } } as const;

export default function TabsLayout() {
  const { Colors } = useTheme();
  const { list } = usePantry();
  const toBuy = list.rows.filter((r) => !r.done).length;

  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenListeners={{ tabPress: () => haptic.select() }}
      screenOptions={{
        headerShown: false,
        // Neighbouring tabs glide a little sideways and cross-fade instead of snapping.
        animation: 'shift',
        transitionSpec: SHIFT,
        sceneStyle: { backgroundColor: Colors.ground },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Pantry',
          tabBarIcon: ({ color, focused }) => (
            <TabIconMotion focused={focused}>
              <PantryIcon color={String(color)} focused={focused} />
            </TabIconMotion>
          ),
        }}
      />
      <Tabs.Screen
        name="list"
        options={{
          title: 'Shopping List',
          tabBarIcon: ({ color, focused }) => (
            <TabIconMotion focused={focused}>
              <ListIcon color={String(color)} focused={focused} />
            </TabIconMotion>
          ),
          tabBarBadge: toBuy || undefined,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, focused }) => (
            <TabIconMotion focused={focused}>
              <SettingsIcon color={String(color)} focused={focused} />
            </TabIconMotion>
          ),
        }}
      />
    </Tabs>
  );
}
