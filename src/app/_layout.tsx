import React, { useEffect } from 'react';
import { LogBox, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { NavigationBar } from 'expo-navigation-bar';
import { enableFreeze } from 'react-native-screens';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';

import { RoutineThemeProvider } from '@/context/ThemeContext';
import { OnboardingProvider } from '@/context/OnboardingContext';
import { AuthProvider } from '@/context/AuthContext';
import { AlarmProvider, useAlarmContext } from '@/context/AlarmContext';
import { AlarmRingingModal } from '@/components/ui/AlarmRingingModal';
import { AppUpdatePrompt } from '@/components/ui/AppUpdatePrompt';
import { AppErrorBoundary, ExpoRouterErrorBoundary, ToastProvider } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';

// Route-level Expo Router error boundary export
export { ExpoRouterErrorBoundary as ErrorBoundary };

// Freeze inactive background screens to prevent stutter/jank during transitions
enableFreeze(true);
LogBox.ignoreLogs(['Cannot connect to Expo CLI', 'Expo CLI']);

// Lock native Android substrate window background to Dark Forest (#052418)
SystemUI.setBackgroundColorAsync(PrimitiveTokens.color.forest[950]).catch(() => {});

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const theme = useTheme();
  const { isRinging } = useAlarmContext();

  // Map centralized tokens to React Navigation Theme
  const navigationTheme = {
    dark: theme.isDark,
    colors: {
      primary: theme.colors.primary,
      background: theme.colors.background,
      card: theme.colors.surface,
      text: theme.colors.text,
      border: theme.colors.border,
      notification: theme.colors.primary,
    },
    fonts: theme.isDark ? DarkTheme.fonts : DefaultTheme.fonts,
  };

  return (
    <ThemeProvider value={navigationTheme}>
      <ToastProvider suppressed={isRinging}>
        <StatusBar style={theme.isDark ? 'light' : 'dark'} />
        {Platform.OS === 'android' && <NavigationBar hidden={true} style="dark" />}
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'fade',
            animationDuration: 150,
            animationTypeForReplace: 'push',
            freezeOnBlur: true,
            navigationBarHidden: true,
            navigationBarColor: PrimitiveTokens.color.forest[950],
          }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
          <Stack.Screen name="signup" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="forgot-password" options={{ headerShown: false }} />
          <Stack.Screen name="reset-password-otp" options={{ headerShown: false }} />
          <Stack.Screen name="check-email" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="add-routine" options={{ headerShown: false }} />
          <Stack.Screen name="+not-found" options={{ headerShown: false }} />
        </Stack>
        <AppUpdatePrompt />
      </ToastProvider>
      <AlarmRingingModal />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    PlusJakartaSans: PlusJakartaSans_400Regular,
    'PlusJakartaSans-Regular': PlusJakartaSans_400Regular,
    'PlusJakartaSans-Medium': PlusJakartaSans_500Medium,
    'PlusJakartaSans-SemiBold': PlusJakartaSans_600SemiBold,
    'PlusJakartaSans-Bold': PlusJakartaSans_700Bold,
    'PlusJakartaSans-ExtraBold': PlusJakartaSans_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppErrorBoundary>
        <RoutineThemeProvider>
          <OnboardingProvider>
            <AuthProvider>
              <AlarmProvider>
                <RootNavigator />
              </AlarmProvider>
            </AuthProvider>
          </OnboardingProvider>
        </RoutineThemeProvider>
      </AppErrorBoundary>
    </GestureHandlerRootView>
  );
}
