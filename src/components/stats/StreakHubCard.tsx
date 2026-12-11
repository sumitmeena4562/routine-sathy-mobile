import React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';

import { ScaledText as Text } from '@/components/ui/Text';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';
import type { DayStreakItem } from '@/types/routine';
import type { ChartDayItem } from './progressUtils';

export type StreakDayItem = DayStreakItem;

export interface StreakHubCardProps {
  currentStreak: number;
  maxStreak: number;
  todayScore: number;
  weekDays: ChartDayItem[];
  weekOffset: number;
  onSelectDay: (day: ChartDayItem) => void;
  isEmpty?: boolean;
}

export function StreakHubCard({
  currentStreak,
  maxStreak,
  todayScore,
  weekDays,
  weekOffset,
  onSelectDay,
  isEmpty = false,
}: StreakHubCardProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const effectiveWidth = Math.max(260, width - insets.left - insets.right);
  const isVeryNarrow = effectiveWidth < 340;
  const isSmallPhone = effectiveWidth < 360;
  const isTablet = effectiveWidth >= 768;

  const isCurrentWeek = weekOffset === 0;
  const ringSize = isTablet ? 46 : isVeryNarrow ? 31 : isSmallPhone ? 34 : 40;
  const strokeWidth = 3;
  const radius = (ringSize - strokeWidth - 1) / 2;
  const circumference = 2 * Math.PI * radius;

  const gradientColors: [string, string] = theme.isDark
    ? [PrimitiveTokens.color.forest.heroStart, PrimitiveTokens.color.forest.card]
    : [PrimitiveTokens.color.fern[50], PrimitiveTokens.color.neutral[0]];

  const borderColor = theme.isDark
    ? PrimitiveTokens.color.forest.heroBorder
    : theme.colors.border;

  const amberColor = theme.isDark
    ? PrimitiveTokens.color.amber[400]
    : PrimitiveTokens.color.amber[600];
  const amberTextColor = theme.isDark
    ? PrimitiveTokens.color.amber[400]
    : PrimitiveTokens.color.amber[700];
  const emeraldColor = theme.isDark
    ? theme.colors.success
    : PrimitiveTokens.color.fern[600];
  const dividerColor = theme.isDark
    ? 'rgba(91, 219, 139, 0.14)'
    : theme.colors.borderSubtle;

  const isAtRisk = isCurrentWeek && !isEmpty && currentStreak > 0 && todayScore < 60;
  const isStreakSafe = isCurrentWeek && !isEmpty && todayScore >= 60;
  const isPersonalBest =
    isStreakSafe && currentStreak > 0 && maxStreak > 0 && currentStreak >= maxStreak;

  const statusBadge = isAtRisk
    ? {
        label: 'At risk today',
        color: amberTextColor,
        bg: theme.isDark ? 'rgba(251, 191, 36, 0.14)' : PrimitiveTokens.color.amber[100],
        border: theme.isDark ? 'rgba(251, 191, 36, 0.28)' : PrimitiveTokens.color.amber[300],
      }
    : isPersonalBest
      ? {
          label: 'Personal best',
          color: amberTextColor,
          bg: theme.isDark ? 'rgba(251, 191, 36, 0.14)' : PrimitiveTokens.color.amber[100],
          border: theme.isDark ? 'rgba(251, 191, 36, 0.28)' : PrimitiveTokens.color.amber[300],
        }
      : isStreakSafe
        ? {
            label: 'Streak safe',
            color: emeraldColor,
            bg: theme.isDark ? 'rgba(91, 219, 139, 0.14)' : PrimitiveTokens.color.fern[100],
            border: theme.isDark ? 'rgba(91, 219, 139, 0.28)' : PrimitiveTokens.color.fern[200],
          }
        : {
            label: 'Goal 60+ pts',
            color: theme.colors.textSecondary,
            bg: theme.isDark ? 'rgba(255, 255, 255, 0.06)' : theme.colors.surfaceAlt,
            border: theme.colors.borderSubtle,
          };

  const displayedStreak = isEmpty ? 0 : currentStreak;
  const streakUnit = displayedStreak === 1 ? 'day streak' : 'days streak';
  const bestStreakCount = isEmpty ? 0 : maxStreak;
  const hasFlameGlow = displayedStreak > 0 || !isEmpty;
  const flameBadgeBg = hasFlameGlow
    ? theme.isDark
      ? 'rgba(251, 191, 36, 0.14)'
      : PrimitiveTokens.color.amber[100]
    : theme.isDark
      ? 'rgba(255, 255, 255, 0.06)'
      : theme.colors.surfaceAlt;
  const flameBadgeBorder = hasFlameGlow
    ? theme.isDark
      ? 'rgba(251, 191, 36, 0.28)'
      : PrimitiveTokens.color.amber[300]
    : theme.colors.borderSubtle;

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
      <View style={styles.streakTopRow}>
        <View style={styles.streakLeftRow}>
          <View
            style={[
              styles.flameBadge,
              {
                width: isSmallPhone ? 38 : 42,
                height: isSmallPhone ? 38 : 42,
                borderRadius: isSmallPhone ? 12 : 14,
                backgroundColor: flameBadgeBg,
                borderColor: flameBadgeBorder,
              },
            ]}>
            <Ionicons
              name="flame"
              size={isSmallPhone ? 18 : 20}
              color={hasFlameGlow ? amberColor : theme.colors.textMuted}
            />
          </View>

          <View style={styles.streakTextCol}>
            <Text
              style={[
                styles.unitText,
                {
                  color: theme.colors.text,
                  fontSize: isTablet ? 20 : isSmallPhone ? 16 : 18,
                  lineHeight: isTablet ? 28 : isSmallPhone ? 24 : 26,
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}>
              <Text
                style={[
                  styles.bigNumber,
                  {
                    color: theme.colors.text,
                    fontSize: isTablet ? 26 : isSmallPhone ? 21 : 23,
                  },
                ]}>
                {displayedStreak}
              </Text>
              {` ${streakUnit}`}
            </Text>
            <Text
              style={[styles.bestStreakText, { color: theme.colors.textSecondary }]}
              numberOfLines={1}>
              Best streak: {bestStreakCount} {bestStreakCount === 1 ? 'day' : 'days'}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.statusPill,
            { backgroundColor: statusBadge.bg, borderColor: statusBadge.border },
          ]}>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
            style={[styles.statusPillText, { color: statusBadge.color }]}>
            {statusBadge.label}
          </Text>
        </View>
      </View>

      <View style={[styles.divider, { backgroundColor: dividerColor }]} />

      {/* 7-Day Daily Score Rings */}
      <Text style={[styles.ringsCaption, { color: theme.colors.textSecondary }]}>
        Daily score · tap a day
      </Text>

      <View style={styles.ringsRow}>
        {weekDays.map((day) => {
          const hasScore = day.score > 0;
          const isGoalMet = day.score >= 60;
          const fillRatio = Math.max(0, Math.min(1, day.score / 100));
          const strokeDashoffset = circumference * (1 - fillRatio);
          const ringColor = isGoalMet ? theme.colors.success : amberColor;
          const trackColor = theme.isDark
            ? 'rgba(207, 227, 214, 0.18)'
            : PrimitiveTokens.color.neutral[300];
          const emptyDashColor = day.isToday
            ? amberColor
            : theme.isDark
              ? 'rgba(207, 227, 214, 0.28)'
              : PrimitiveTokens.color.neutral[400];
          const todayInnerFill = day.isToday
            ? isGoalMet
              ? theme.isDark
                ? 'rgba(91, 219, 139, 0.12)'
                : 'rgba(22, 163, 74, 0.08)'
              : theme.isDark
                ? 'rgba(251, 191, 36, 0.12)'
                : 'rgba(217, 119, 6, 0.08)'
            : 'none';
          const todayAccentColor = isGoalMet ? emeraldColor : amberTextColor;

          return (
            <Pressable
              key={day.dateStr}
              onPress={() => onSelectDay(day)}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={`${day.dayName} ${day.dayNumber}: ${
                hasScore ? `score ${day.score} out of 100` : 'no entry logged'
              }`}
              accessibilityHint="Opens day breakdown details"
              style={({ pressed }) => [styles.ringCol, pressed && { opacity: 0.75 }]}>
              <View
                style={[
                  styles.ringWrap,
                  {
                    width: ringSize,
                    height: ringSize,
                  },
                ]}>
                <Svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`}>
                  {hasScore ? (
                    <>
                      <Circle
                        cx={ringSize / 2}
                        cy={ringSize / 2}
                        r={radius}
                        fill={todayInnerFill}
                        stroke={trackColor}
                        strokeWidth={strokeWidth}
                      />
                      <Circle
                        cx={ringSize / 2}
                        cy={ringSize / 2}
                        r={radius}
                        fill="none"
                        stroke={ringColor}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        rotation="-90"
                        origin={`${ringSize / 2}, ${ringSize / 2}`}
                      />
                    </>
                  ) : (
                    <Circle
                      cx={ringSize / 2}
                      cy={ringSize / 2}
                      r={radius}
                      fill={todayInnerFill}
                      stroke={emptyDashColor}
                      strokeWidth={1.5}
                      strokeDasharray="3 3"
                    />
                  )}
                </Svg>

                {hasScore ? (
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.72}
                    maxFontSizeMultiplier={1.1}
                    style={[
                      styles.ringScoreText,
                      styles.tabular,
                      {
                        color: theme.colors.text,
                        fontSize: isVeryNarrow ? 9.5 : isSmallPhone ? 10.5 : 12,
                      },
                    ]}>
                    {day.score}
                  </Text>
                ) : null}
              </View>

              <View style={styles.dayLabelWrap}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  maxFontSizeMultiplier={1.15}
                  style={[
                    styles.ringDayLabel,
                    {
                      fontSize: isVeryNarrow ? 10 : isSmallPhone ? 10.5 : 11.5,
                      color: day.isToday
                        ? todayAccentColor
                        : theme.colors.textSecondary,
                      fontFamily: day.isToday
                        ? PrimitiveTokens.font.family.extrabold
                        : PrimitiveTokens.font.family.medium,
                    },
                  ]}>
                  {day.dayName}
                </Text>
                <View
                  style={[
                    styles.todayDot,
                    {
                      backgroundColor: day.isToday
                        ? todayAccentColor
                        : 'transparent',
                    },
                  ]}
                />
              </View>
            </Pressable>
          );
        })}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: 1,
  },
  streakTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PrimitiveTokens.space[2],
  },
  streakLeftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[3],
    flex: 1,
    minWidth: 0,
  },
  flameBadge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    flexShrink: 0,
  },
  streakTextCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  bigNumber: {
    fontFamily: PrimitiveTokens.font.family.extrabold,
    letterSpacing: -0.4,
    includeFontPadding: false,
  },
  unitText: {
    fontFamily: PrimitiveTokens.font.family.bold,
    letterSpacing: -0.3,
  },
  statusPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: PrimitiveTokens.radius.full,
    borderWidth: 1,
    flexShrink: 0,
  },
  statusPillText: {
    fontSize: 11.5,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  bestStreakText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontFamily: PrimitiveTokens.font.family.medium,
    marginTop: 2,
  },
  divider: {
    height: 1,
    marginTop: PrimitiveTokens.space['3_5'],
    marginBottom: PrimitiveTokens.space[3],
  },
  ringsCaption: {
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.medium,
    marginBottom: PrimitiveTokens.space['2_5'],
  },
  ringsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  ringCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingTop: 2,
  },
  dayLabelWrap: {
    alignItems: 'center',
    gap: 3,
  },
  todayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  ringWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringScoreText: {
    position: 'absolute',
    fontFamily: PrimitiveTokens.font.family.extrabold,
    includeFontPadding: false,
  },
  ringDayLabel: {
    fontSize: 11.5,
    lineHeight: 15,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
