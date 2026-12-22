import { Cairo_700Bold } from '@expo-google-fonts/cairo/700Bold';
import { IBMPlexSansArabic_500Medium } from '@expo-google-fonts/ibm-plex-sans-arabic/500Medium';
import { IBMPlexSansArabic_700Bold } from '@expo-google-fonts/ibm-plex-sans-arabic/700Bold';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { FreshQueryClient } from '../session/FreshQueryClient';
import { LocaleProvider } from '../session/locale';
import { SessionProvider, useSession } from '../session/session';
import { useFreshData } from '../session/useFreshData';
import { usePushLinks } from '../session/usePushLinks';
import { colors } from '../ui/theme';

function Navigation() {
  const { ready, signedIn } = useSession();
  usePushLinks(ready && signedIn);
  useFreshData();
  if (!ready) return null;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="plans" />
      <Stack.Screen name="p/[projectId]" />
      <Stack.Screen name="help" />
      <Stack.Screen name="about" />
      <Stack.Screen name="contact" />
      <Stack.Screen name="policy/[id]" />
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="brokerage/profile" />
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="crm/register-lead" />
        <Stack.Screen name="crm/lead/[id]" />
        <Stack.Screen name="crm/deal/[id]" />
        <Stack.Screen name="commissions/index" />
        <Stack.Screen name="commissions/[id]" />
        <Stack.Screen name="knowledge/index" />
        <Stack.Screen name="knowledge/[id]" />
        <Stack.Screen name="reports/index" />
        <Stack.Screen name="marketplace/project/[id]" />
        <Stack.Screen name="marketplace/developer/[id]" />
        <Stack.Screen name="company/[id]" />
        <Stack.Screen name="member/[id]" />
        <Stack.Screen name="project/[id]" />
        <Stack.Screen name="unit/[id]" />
        <Stack.Screen name="import/[projectId]" />
        <Stack.Screen name="project-form" />
        <Stack.Screen name="unit-form" />
        <Stack.Screen name="partners" />
        <Stack.Screen name="posts" />
        <Stack.Screen name="offers" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="invite" options={{ presentation: 'modal' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="apply" />
        <Stack.Screen name="forgot-password" />
      </Stack.Protected>
      {/* Design screens with sample data: a release build cannot open them. */}
      <Stack.Protected guard={__DEV__}>
        <Stack.Screen name="preview" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(() => new FreshQueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }));
  const [fontsLoaded, fontsFailed] = useFonts({
    Cairo_700Bold,
    IBMPlexSansArabic_500Medium,
    IBMPlexSansArabic_700Bold,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  // System fonts are better than no app.
  if (!fontsLoaded && !fontsFailed) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <SessionProvider>
          <StatusBar style="dark" />
          <Navigation />
        </SessionProvider>
      </LocaleProvider>
    </QueryClientProvider>
  );
}
