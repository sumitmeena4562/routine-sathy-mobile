import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View, Pressable, Platform } from 'react-native';
import { ScaledText as Text } from '@/components/ui/Text';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/hooks/use-theme';
import { useAlarmContext } from '@/context/AlarmContext';
import { PrimitiveTokens, TypographyScale } from '@/theme/tokens.generated';
import { formatAlarmTime12hr } from '@/utils/circadianAlarm';

interface AlarmCardProps {
  onOpenSettings: () => void;
  embedded?: boolean;
}

export function AlarmCard({ onOpenSettings, embedded = false }: AlarmCardProps) {
  const theme = useTheme();
  const { config, toggleAlarm, countdownText } = useAlarmContext();
  const [thumbAnim] = useState(() => new Animated.Value(config.enabled ? 1 : 0));

  useEffect(() => {
    Animated.timing(thumbAnim, {
      toValue: config.enabled ? 1 : 0,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [config.enabled, thumbAnim]);

  const handleToggle = (val: boolean) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    toggleAlarm(val);
  };

  const handleCardPress = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onOpenSettings();
  };

  const formattedTime = formatAlarmTime12hr(config.time);

  const amberBg = theme.isDark ? 'rgba(245, 158, 11, 0.15)' : PrimitiveTokens.color.amber[100];
  const amberBorder = theme.isDark ? 'rgba(245, 158, 11, 0.3)' : PrimitiveTokens.color.amber[300];
  const amberText = theme.isDark ? PrimitiveTokens.color.amber[400] : PrimitiveTokens.color.amber[800];

  return (
    <View
      style={[
        embedded ? styles.embeddedContainer : styles.standaloneCard,
        !embedded && {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
        },
      ]}
    >
      <Pressable
        onPress={handleCardPress}
        accessibilityRole="button"
        accessibilityLabel="Customize Circadian Wake Alarm"
        style={({ pressed }) => [
          styles.anchorLeft,
          embedded && styles.embeddedAnchorLeft,
          pressed && { opacity: 0.75 },
        ]}
      >
        <View
          style={[
            styles.miniIconTile,
            {
              width: embedded ? 44 : 36,
              height: embedded ? 44 : 36,
              borderRadius: embedded ? 14 : 11,
              borderWidth: embedded ? 0 : 1,
              backgroundColor: embedded
                ? theme.colors.surfaceAlt
                : config.enabled
                  ? amberBg
                  : theme.colors.surfaceAlt,
              borderColor: config.enabled ? amberBorder : theme.colors.borderSubtle,
            },
          ]}
        >
          <Ionicons
            name={config.enabled ? 'alarm' : 'alarm-outline'}
            size={embedded ? 20 : 16}
            color={
              embedded
                ? config.enabled
                  ? theme.colors.error
                  : theme.colors.textMuted
                : config.enabled
                  ? amberText
                  : theme.colors.textMuted
            }
          />
        </View>

        <View style={styles.anchorDetails}>
          <View style={styles.anchorTitleRow}>
            <Text
              style={[
                embedded ? styles.embeddedAlarmTitle : styles.alarmTitle,
                { color: theme.colors.text },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {embedded ? `Alarm · ${formattedTime}` : 'Circadian Alarm'}
            </Text>
            {!embedded && (
              <>
                <View
                  style={[
                    styles.timeBadge,
                    {
                      backgroundColor: config.enabled ? amberBg : theme.colors.surfaceAlt,
                      borderColor: config.enabled ? amberBorder : theme.colors.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.timeBadgeText,
                      { color: config.enabled ? amberText : theme.colors.textMuted },
                    ]}
                  >
                    {formattedTime}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={14} color={theme.colors.textMuted} style={{ marginLeft: 2 }} />
              </>
            )}
          </View>

          <Text
            style={[
              embedded ? styles.embeddedAnchorMeta : styles.anchorMeta,
              { color: theme.colors.textSecondary },
            ]}
          >
            {config.enabled ? countdownText : 'Alarm off'}
          </Text>
        </View>
      </Pressable>

      {/* Right toggle */}
      <View style={styles.rightControls}>
        <Pressable
          onPress={() => handleToggle(!config.enabled)}
          hitSlop={8}
          accessibilityRole="switch"
          accessibilityLabel="Toggle alarm"
          accessibilityState={{ checked: config.enabled }}
          style={[
            styles.customSwitchTrack,
            {
              backgroundColor: config.enabled
                ? theme.colors.success
                : theme.colors.border,
            },
          ]}
        >
          <Animated.View
            style={[
              styles.customSwitchThumb,
              {
                transform: [
                  {
                    translateX: thumbAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, 22],
                    }),
                  },
                ],
              },
            ]}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  embeddedContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  standaloneCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: PrimitiveTokens.radius.xl,
    borderWidth: 1,
    padding: PrimitiveTokens.space[3],
    marginVertical: 4,
  },
  anchorLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingRight: 8,
  },
  embeddedAnchorLeft: {
    gap: PrimitiveTokens.space[3],
    paddingRight: PrimitiveTokens.space[3],
  },
  miniIconTile: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  anchorDetails: {
    flex: 1,
  },
  anchorTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  alarmTitle: {
    fontSize: TypographyScale.caption.fontSize,
    lineHeight: TypographyScale.caption.lineHeight,
    fontWeight: '700',
  },
  embeddedAlarmTitle: {
    fontSize: 16,
    fontFamily: PrimitiveTokens.font.family.bold,
    lineHeight: 22,
    includeFontPadding: false,
  },
  timeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: PrimitiveTokens.radius.sm,
    borderWidth: 1,
  },
  timeBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  anchorMeta: {
    fontSize: 11,
    lineHeight: 14,
    marginTop: 1,
    fontWeight: '500',
  },
  embeddedAnchorMeta: {
    fontSize: 13,
    fontFamily: PrimitiveTokens.font.family.medium,
    lineHeight: 18,
    marginTop: 2,
  },
  rightControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  customSwitchTrack: {
    width: 52,
    height: 30,
    borderRadius: 15,
    padding: 3,
    justifyContent: 'center',
  },
  customSwitchThumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: PrimitiveTokens.color.neutral[0],
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.18,
    shadowRadius: 2,
    elevation: 2,
  },
});
