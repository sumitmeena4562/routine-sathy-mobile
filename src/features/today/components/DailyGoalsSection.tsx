import React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { ScaledText as Text } from '@/components/ui/Text';
import { Ionicons } from '@expo/vector-icons';
import { Badge } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';
import { formatTime12hr as formatWakeTimeDisplay } from '@/utils/dateTime';

export interface DailyGoalsSectionProps {
  theme: ReturnType<typeof useTheme>;
  routine: any;
  breakdown: any;
  completedGoalsCount: number;
  wakeGoalMet: boolean;
  wakeLateLabel: string | null;
  isSmallPhone: boolean;
  openWakePicker: () => void;
  handleLogWakeUp: () => void;
  onAlarmSettings: () => void;
  children?: React.ReactNode;
}

export function DailyGoalsSection({
  theme,
  routine,
  breakdown,
  completedGoalsCount,
  wakeGoalMet,
  wakeLateLabel,
  isSmallPhone,
  openWakePicker,
  handleLogWakeUp,
  onAlarmSettings,
  children,
}: DailyGoalsSectionProps) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  return (
    <View style={styles.anchorsGroup}>
      <View style={styles.sectionHeadingRow}>
        <Text style={[styles.sectionHeading, { color: theme.colors.textSecondary }]}>
          DAILY GOALS
        </Text>
        <Text style={[styles.sectionHint, { color: theme.colors.textMuted }]}>
          {completedGoalsCount} of 3 done
        </Text>
      </View>

      <View style={styles.anchorsGroupCard}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  anchorsGroup: {
    gap: 12,
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 20,
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  sectionHeading: {
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.bold,
    lineHeight: 16,
    letterSpacing: 1.0,
  },
  sectionHint: {
    fontSize: 13,
    fontFamily: PrimitiveTokens.font.family.medium,
    lineHeight: 18,
  },
  anchorsGroupCard: {
    gap: 12,
  },
});
