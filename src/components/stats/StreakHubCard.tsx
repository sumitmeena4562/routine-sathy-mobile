import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { ScaledText as Text } from '@/components/ui/Text';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';
import { DayStreakItem } from '@/types/routine';
import { WEEKDAY_NAMES_SHORT } from '@/utils/dateTime';
import type { RangeType } from './progressUtils';

export type StreakDayItem = DayStreakItem;

export interface StreakHubCardProps {
  currentStreak: number;
  maxStreak: number;
  avgScore: number | null;
  totalDays: number;
  weekDays: StreakDayItem[];
  range?: RangeType;
  isEmpty?: boolean;
}

export function StreakHubCard({
  currentStreak,
  maxStreak,
  avgScore,
  totalDays,
  weekDays,
  range = 'week',
  isEmpty = false,
}: StreakHubCardProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isSmallPhone = width < 360;
  const isTablet = width >= 768;

  const dotSize = isSmallPhone ? 24 : 28;
  const sunSize = isSmallPhone ? 26 : 30;
  const streakGoalDiff = maxStreak > currentStreak ? maxStreak - currentStreak : 0;

  const streakSubtext = isEmpty
    ? 'Log your first day to start your sunrise path.'
    : currentStreak === 0
      ? 'Hit 60+ points today to start your sunrise streak.'
      : streakGoalDiff > 0
        ? `${streakGoalDiff} more ${streakGoalDiff === 1 ? 'day' : 'days'} to match your best (${maxStreak}).`
        : 'Matching your personal best! Keep the rhythm going.';

  const completedPathCount = isEmpty
    ? 0
    : weekDays.filter((item) => item.score >= 60).length;
  const todayPathItem = weekDays[weekDays.length - 1];
  const pathA11yLabel = isEmpty
    ? '7-day sunrise streak path: no days logged yet.'
    : `7-day sunrise streak path: ${completedPathCount} of 7 days reached 60 points. Today is at ${todayPathItem?.score ?? 0} points.`;

  const gradientColors: [string, string] = theme.isDark
    ? [PrimitiveTokens.color.forest.heroStart, PrimitiveTokens.color.forest.card]
    : [PrimitiveTokens.color.fern[50], PrimitiveTokens.color.neutral[0]];

  const borderColor = theme.isDark
    ? PrimitiveTokens.color.forest.heroBorder
    : theme.colors.border;

  const chipBg = theme.isDark ? 'rgba(255, 255, 255, 0.06)' : theme.colors.surfaceAlt;
  const avgTitle = range === 'month' ? 'Month avg' : 'Week avg';
  const avgDisplay = !isEmpty && avgScore !== null ? `${avgScore}` : '—';
  const avgA11y =
    !isEmpty && avgScore !== null
      ? `${range === 'month' ? 'Month' : 'Week'} average: ${avgScore} out of 100`
      : `${range === 'month' ? 'Month' : 'Week'} average: no data`;

  const isPersonalBest = !isEmpty && currentStreak > 0 && currentStreak >= maxStreak;
  const streakBadge = isPersonalBest
    ? {
        label: 'Personal best',
        icon: 'trophy' as const,
        bg: theme.isDark ? 'rgba(251, 191, 36, 0.16)' : PrimitiveTokens.color.amber[100],
        border: theme.isDark ? 'rgba(251, 191, 36, 0.32)' : PrimitiveTokens.color.amber[400],
        color: theme.isDark ? PrimitiveTokens.color.amber[400] : PrimitiveTokens.color.amber[700],
      }
    : !isEmpty && currentStreak > 0
      ? {
          label: 'Active streak',
          icon: 'flame' as const,
          bg: theme.isDark ? 'rgba(91, 219, 139, 0.14)' : PrimitiveTokens.color.fern[100],
          border: theme.isDark ? 'rgba(91, 219, 139, 0.28)' : PrimitiveTokens.color.fern[200],
          color: theme.isDark ? theme.colors.success : PrimitiveTokens.color.forest[600],
        }
      : {
          label: 'Goal 60+ pts',
          icon: 'sunny-outline' as const,
          bg: chipBg,
          border: theme.colors.borderSubtle,
          color: theme.colors.textSecondary,
        };

  const getWeekdayInitial = (item: StreakDayItem): string => {
    if (item.date) {
      const [y, m, d] = item.date.split('-').map(Number);
      if (y && m && d) {
        return WEEKDAY_NAMES_SHORT[new Date(y, m - 1, d).getDay()].charAt(0);
      }
    }
    return item.day.charAt(0).toUpperCase();
  };

  return (
    <LinearGradient
      colors={gradientColors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.card,
        {
          borderColor,
          padding: isTablet ? 20 : isSmallPhone ? 14 : PrimitiveTokens.space[4],
        },
      ]}>
      {/* Hero Streak Header */}
      <View style={styles.streakHeader}>
        <View style={styles.streakTopRow}>
          <View style={styles.streakNumberRow}>
            <Text
              style={[
                styles.bigNumber,
                styles.tabular,
                {
                  color: theme.colors.text,
                  fontSize: isTablet ? 42 : isSmallPhone ? 34 : 38,
                  lineHeight: isTablet ? 46 : isSmallPhone ? 38 : 42,
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit>
              {isEmpty ? 0 : currentStreak}
            </Text>
            <Text style={[styles.unitText, { color: theme.colors.textSecondary }]}>
              {currentStreak === 1 ? 'DAY STREAK' : 'DAYS STREAK'}
            </Text>
          </View>

          <View
            style={[
              styles.streakStatusPill,
              { backgroundColor: streakBadge.bg, borderColor: streakBadge.border },
            ]}>
            <Ionicons name={streakBadge.icon} size={12} color={streakBadge.color} />
            <Text style={[styles.streakStatusText, { color: streakBadge.color }]}>
              {streakBadge.label}
            </Text>
          </View>
        </View>
        <Text style={[styles.subtext, { color: theme.colors.textSecondary }]}>
          {streakSubtext}
        </Text>
      </View>

      {/* 7-Day Sunrise Streak Path */}
      <View
        style={styles.pathSection}
        accessible={true}
        accessibilityRole="text"
        accessibilityLabel={pathA11yLabel}>
        <View style={styles.pathRow}>
          {weekDays.map((item, index) => {
            const isDone = !isEmpty && item.score >= 60;
            const isNextDone = !isEmpty && (weekDays[index + 1]?.score ?? 0) >= 60;
            const dayInitial = getWeekdayInitial(item);

            return (
              <React.Fragment key={item.date ?? `${item.day}-${index}`}>
                <View style={styles.dotCol}>
                  <View
                    style={[
                      styles.dot,
                      {
                        width: dotSize,
                        height: dotSize,
                        borderRadius: dotSize / 2,
                        backgroundColor: isDone ? theme.colors.success : theme.colors.surface,
                        borderColor: item.isToday
                          ? theme.isDark
                            ? PrimitiveTokens.color.amber[400]
                            : PrimitiveTokens.color.amber[500]
                          : isDone
                            ? theme.colors.success
                            : theme.colors.borderSubtle,
                        borderWidth: item.isToday ? 2.5 : 1.5,
                      },
                      item.isToday && styles.todayGlow,
                    ]}>
                    {isDone && (
                      <Ionicons
                        name="checkmark"
                        size={isSmallPhone ? 13 : 14}
                        color={
                          theme.isDark
                            ? PrimitiveTokens.color.forest[950]
                            : PrimitiveTokens.color.neutral[0]
                        }
                      />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.dotDayLabel,
                      {
                        color: item.isToday
                          ? theme.isDark
                            ? PrimitiveTokens.color.amber[400]
                            : PrimitiveTokens.color.amber[700]
                          : theme.colors.textMuted,
                        fontFamily: item.isToday
                          ? PrimitiveTokens.font.family.extrabold
                          : PrimitiveTokens.font.family.semibold,
                      },
                    ]}>
                    {dayInitial}
                  </Text>
                </View>

                <View
                  style={[
                    styles.connectorLine,
                    {
                      backgroundColor:
                        (index < weekDays.length - 1 ? isDone && isNextDone : isDone)
                          ? theme.colors.success
                          : theme.colors.borderSubtle,
                    },
                  ]}
                />
              </React.Fragment>
            );
          })}

          <View style={styles.dotCol}>
            <View
              style={[
                styles.sunIconCircle,
                {
                  width: sunSize,
                  height: sunSize,
                  borderRadius: sunSize / 2,
                  backgroundColor: theme.isDark
                    ? PrimitiveTokens.color.amber[400]
                    : PrimitiveTokens.color.amber[500],
                },
              ]}>
              <Ionicons
                name="sunny"
                size={isSmallPhone ? 14 : 16}
                color={PrimitiveTokens.color.forest[950]}
              />
            </View>
            <Text style={[styles.dotDayLabel, { color: 'transparent' }]}> </Text>
          </View>
        </View>
      </View>

      <Text style={[styles.ruleCaption, { color: theme.colors.textMuted }]}>
        A streak day = daily score 60 or more
      </Text>

      {/* Three Summary Metric Chips (Matches Today Hero Breakdown Row) */}
      <View style={[styles.statsStrip, { gap: isSmallPhone ? 6 : 8 }]}>
        <View
          style={[styles.statTile, { backgroundColor: chipBg }]}
          accessible={true}
          accessibilityLabel={`Best streak: ${isEmpty ? 0 : maxStreak} days`}>
          <View style={styles.statLabelRow}>
            <Ionicons
              name="trophy"
              size={11}
              color={theme.isDark ? PrimitiveTokens.color.amber[400] : PrimitiveTokens.color.amber[700]}
            />
            <Text style={[styles.statHeader, { color: theme.colors.textSecondary }]} numberOfLines={1}>
              Best
            </Text>
          </View>
          <Text style={[styles.statValue, styles.tabular, { color: theme.colors.text }]}>
            {isEmpty ? '—' : `${maxStreak}d`}
          </Text>
        </View>

        <View
          style={[styles.statTile, { backgroundColor: chipBg }]}
          accessible={true}
          accessibilityLabel={avgA11y}>
          <View style={styles.statLabelRow}>
            <Ionicons
              name="stats-chart"
              size={11}
              color={theme.isDark ? theme.colors.success : PrimitiveTokens.color.fern[600]}
            />
            <Text style={[styles.statHeader, { color: theme.colors.textSecondary }]} numberOfLines={1}>
              {avgTitle}
            </Text>
          </View>
          <Text style={[styles.statValue, styles.tabular, { color: theme.colors.text }]}>
            {avgDisplay}
            {avgDisplay !== '—' ? (
              <Text style={[styles.statUnit, { color: theme.colors.textMuted }]}> /100</Text>
            ) : null}
          </Text>
        </View>

        <View
          style={[styles.statTile, { backgroundColor: chipBg }]}
          accessible={true}
          accessibilityLabel={`Days logged: ${isEmpty ? 0 : totalDays} days`}>
          <View style={styles.statLabelRow}>
            <Ionicons
              name="calendar"
              size={11}
              color={theme.isDark ? PrimitiveTokens.color.sky[400] : PrimitiveTokens.color.sky[700]}
            />
            <Text style={[styles.statHeader, { color: theme.colors.textSecondary }]} numberOfLines={1}>
              Logged
            </Text>
          </View>
          <Text style={[styles.statValue, styles.tabular, { color: theme.colors.text }]}>
            {isEmpty ? 0 : totalDays}d
          </Text>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
  },
  streakHeader: {
    marginBottom: PrimitiveTokens.space['2_5'],
  },
  streakTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PrimitiveTokens.space[2],
  },
  streakNumberRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: PrimitiveTokens.space[2],
  },
  streakStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: PrimitiveTokens.radius.full,
    borderWidth: 1,
  },
  streakStatusText: {
    fontSize: 11,
    fontFamily: PrimitiveTokens.font.family.bold,
    letterSpacing: 0.2,
  },
  bigNumber: {
    fontFamily: PrimitiveTokens.font.family.extrabold,
    letterSpacing: -1.2,
  },
  unitText: {
    fontSize: 11.5,
    fontFamily: PrimitiveTokens.font.family.extrabold,
    letterSpacing: 0.9,
  },
  subtext: {
    fontSize: 13,
    fontFamily: PrimitiveTokens.font.family.medium,
    lineHeight: 18,
    marginTop: 4,
  },
  pathSection: {
    marginTop: PrimitiveTokens.space[1],
    marginBottom: 4,
  },
  pathRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  dotCol: {
    alignItems: 'center',
    zIndex: 2,
  },
  dot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDayLabel: {
    fontSize: 10,
    lineHeight: 13,
    marginTop: 4,
  },
  todayGlow: {
    elevation: 3,
    shadowColor: PrimitiveTokens.color.amber[500],
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
  },
  connectorLine: {
    flex: 1,
    height: 3,
    marginHorizontal: -1,
    marginBottom: 17,
    zIndex: 1,
  },
  sunIconCircle: {
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -1,
    elevation: 4,
    shadowColor: PrimitiveTokens.color.amber[500],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  ruleCaption: {
    fontSize: 11,
    fontFamily: PrimitiveTokens.font.family.medium,
    marginTop: 2,
  },
  statsStrip: {
    flexDirection: 'row',
    marginTop: PrimitiveTokens.space[3],
  },
  statTile: {
    flex: 1,
    minWidth: 0,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statHeader: {
    fontSize: 11.5,
    fontFamily: PrimitiveTokens.font.family.semibold,
    lineHeight: 15,
  },
  statValue: {
    fontSize: 15.5,
    fontFamily: PrimitiveTokens.font.family.extrabold,
    lineHeight: 20,
    marginTop: 2,
  },
  statUnit: {
    fontSize: 11.5,
    fontFamily: PrimitiveTokens.font.family.semibold,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
