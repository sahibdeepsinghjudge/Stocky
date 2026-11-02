import { Tabs } from 'expo-router';
import { StyleSheet } from 'react-native';

import { ListIcon, PantryIcon, SettingsIcon, TabIconMotion } from '@/components/tab-icons';
import { haptic } from '@/lib/haptics';
import { usePantry } from '@/providers/pantry';
import { makeStyles, useTheme } from '@/providers/theme';

export default function TabsLayout() {
  const { Colors } = useTheme();
  const styles = useStyles();
  const { list } = usePantry();
  const toBuy = list.rows.filter((r) => !r.done).length;

  return (
    <Tabs
      screenListeners={{ tabPress: () => haptic.select() }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.brand,
        tabBarInactiveTintColor: Colors.inkTertiary,
        tabBarStyle: styles.bar,
        tabBarLabelStyle: styles.label,
        tabBarBadgeStyle: styles.badge,
        sceneStyle: { backgroundColor: Colors.ground },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Pantry', tabBarIcon: ({ color, focused }) => (
            <TabIconMotion focused={focused}>
              <PantryIcon color={String(color)} focused={focused} />
            </TabIconMotion>
          ) }} />
      <Tabs.Screen
        name="list"
        options={{ title: 'Shopping List', tabBarIcon: ({ color, focused }) => (
            <TabIconMotion focused={focused}>
              <ListIcon color={String(color)} focused={focused} />
            </TabIconMotion>
          ), tabBarBadge: toBuy || undefined }}
      />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: ({ color, focused }) => (
            <TabIconMotion focused={focused}>
              <SettingsIcon color={String(color)} focused={focused} />
            </TabIconMotion>
          ) }} />
    </Tabs>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  bar: { backgroundColor: Colors.card, borderTopColor: Colors.hairline, borderTopWidth: StyleSheet.hairlineWidth, elevation: 0 },
  label: { fontSize: 11, fontWeight: '600' },
  badge: { backgroundColor: '#F2555A', color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
}));
