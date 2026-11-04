import { Stack } from 'expo-router';
import { useTheme } from '@/providers/theme';


export default function AuthLayout() {
  const { Colors } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'ios_from_right', contentStyle: { backgroundColor: Colors.ground } }}>
      <Stack.Screen name="welcome" />
      <Stack.Screen name="email" />
      <Stack.Screen name="verify" />
    </Stack>
  );
}
