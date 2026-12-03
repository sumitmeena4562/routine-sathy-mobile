import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  type AppStateStatus,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import * as Updates from 'expo-updates';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAlarmContext } from '@/context/AlarmContext';
import { useToast, useToastOverlayCoordination } from '@/context/ToastContext';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';
import {
  applyOtaUpdate,
  canCheckOtaUpdates,
  checkAndFetchOtaUpdate,
} from '@/utils/appUpdates';
import { Button } from './Button';
import { ScaledText as Text } from './Text';

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const STARTUP_CHECK_DELAY_MS = 2500;

/**
 * Silently checks for OTA updates on startup and foreground resume, then offers
 * a non-intrusive Restart prompt once a new bundle is downloaded and ready.
 */
export function AppUpdatePrompt() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { isRinging } = useAlarmContext();
  const toast = useToast();
  const { setTopBannerHeight } = useToastOverlayCoordination();
  const { isUpdatePending, downloadedUpdate } = Updates.useUpdates();

  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const [restarting, setRestarting] = useState(false);

  const inFlightRef = useRef(false);
  const lastCheckAtRef = useRef(0);

  const runSilentUpdateCheck = useCallback(async () => {
    if (!canCheckOtaUpdates() || inFlightRef.current) return;
    const now = Date.now();
    if (now - lastCheckAtRef.current < CHECK_INTERVAL_MS) return;

    inFlightRef.current = true;
    lastCheckAtRef.current = now;
    try {
      await checkAndFetchOtaUpdate();
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!canCheckOtaUpdates()) return;

    const timer = setTimeout(() => {
      void runSilentUpdateCheck();
    }, STARTUP_CHECK_DELAY_MS);

    const subscription = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') {
        void runSilentUpdateCheck();
      }
    });

    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [runSilentUpdateCheck]);

  const currentPendingKey = downloadedUpdate?.updateId ?? 'pending';
  const visible = isUpdatePending && !isRinging && dismissedId !== currentPendingKey;

  useEffect(() => {
    if (!visible) {
      setTopBannerHeight(0);
    }
    return () => setTopBannerHeight(0);
  }, [visible, setTopBannerHeight]);

  if (!visible) return null;

  const isTablet = screenWidth >= 768;
  const maxWidth = isTablet ? 520 : 440;
  const horizontalPad = screenWidth < 360 ? 12 : 16;

  const handleRestart = async () => {
    if (restarting) return;
    setRestarting(true);
    const reloaded = await applyOtaUpdate();
    if (!reloaded) {
      setRestarting(false);
      toast.error('Reopen app to apply update', {
        replaceKey: 'ota-restart-failed',
      });
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          top: Math.max(insets.top + 8, 16),
          paddingLeft: Math.max(insets.left, horizontalPad),
          paddingRight: Math.max(insets.right, horizontalPad),
        },
      ]}>
      <View
        onLayout={(e) => setTopBannerHeight(e.nativeEvent.layout.height)}
        style={[
          styles.card,
          theme.shadows.md,
          {
            maxWidth,
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          },
        ]}>
        <View
          style={[
            styles.iconTile,
            {
              backgroundColor: theme.isDark
                ? 'rgba(251, 191, 36, 0.16)'
                : PrimitiveTokens.color.amber[100],
            },
          ]}>
          <Ionicons
            name="sparkles"
            size={18}
            color={
              theme.isDark
                ? PrimitiveTokens.color.amber[400]
                : PrimitiveTokens.color.amber[700]
            }
          />
        </View>

        <View style={styles.textCol}>
          <Text style={[styles.title, { color: theme.colors.text }]} numberOfLines={1}>
            Update ready
          </Text>
          <Text
            style={[styles.subtitle, { color: theme.colors.textSecondary }]}
            numberOfLines={1}>
            Restart to apply the latest version
          </Text>
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={() => setDismissedId(currentPendingKey)}
            disabled={restarting}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Update later"
            style={({ pressed }) => [styles.laterBtn, pressed && { opacity: 0.65 }]}>
            <Text style={[styles.laterText, { color: theme.colors.textMuted }]}>Later</Text>
          </Pressable>

          <Button
            title="Restart"
            onPress={handleRestart}
            loading={restarting}
            variant="primary"
            size="sm"
            pill
            haptic={false}
            style={styles.restartBtn}
            accessibilityLabel="Restart app to apply update"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 950,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[3],
    borderRadius: PrimitiveTokens.radius.xl,
    borderWidth: 1,
    paddingVertical: PrimitiveTokens.space['2_5'],
    paddingHorizontal: PrimitiveTokens.space[3],
  },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 14,
    lineHeight: 18,
    includeFontPadding: false,
  },
  subtitle: {
    fontFamily: PrimitiveTokens.font.family.medium,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[2],
    flexShrink: 0,
  },
  laterBtn: {
    paddingHorizontal: PrimitiveTokens.space['1_5'],
    paddingVertical: PrimitiveTokens.space[1],
  },
  laterText: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 12.5,
  },
  restartBtn: {
    height: 32,
    paddingHorizontal: 14,
  },
});
