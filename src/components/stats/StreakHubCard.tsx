import React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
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
  weekLabel: string;
  onSelectDay: (day: ChartDayItem) => void;
  onAddWaterPress?: () => void;
  onStartStudyPress?: () => void;
  isEmpty?: boolean;
}

export function StreakHubCard({
  currentStreak,
  maxStreak,
  todayScore,
  weekDays,
  weekOffset,
  weekLabel,
  onSelectDay,
  onAddWaterPress,
  onStartStudyPress,
  isEmpty = false,
}: StreakHubCardProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isSmallPhone = width < 360;
  const isTablet = width >= 768;

  const isCurrentWeek = weekOffset === 0;
  const ringSize = isTablet ? 46 : isSmallPhone ? 35 : 41;
  const strokeWidth = 3;
  const radius = (ringSize - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;

  const gradientColors: [string, string] = theme.isDark
    ? [PrimitiveTokens.color.forest.heroStart, PrimitiveTokens.color.forest.card]
    : [PrimitiveTokens.color.fern[50], PrimitiveTokens.color.neutral[0]];

  const borderColor = theme.isDark
    ? PrimitiveTokens.color.forest.heroBorder
    : theme.colors.border;

  const innerCardBg = theme.isDark ? 'rgba(7, 20, 15, 0.44)' : theme.colors.surfaceAlt;
  const innerBorder = theme.isDark ? 'rgba(91, 219, 139, 0.14)' : theme.colors.borderSubtle;
  const actionBtnBg = theme.isDark ? 'rgba(255, 255, 255, 0.05)' : theme.colors.surface;
  const actionBtnBorder = theme.isDark ? 'rgba(207, 227, 214, 0.16)' : theme.colors.border;

  const amberColor = theme.isDark
    ? PrimitiveTokens.color.amber[400]
    : PrimitiveTokens.color.amber[600];
  const amberTextColor = theme.isDark
    ? PrimitiveTokens.color.amber[400]
    : PrimitiveTokens.color.amber[700];
  const emeraldColor = theme.isDark
    ? theme.colors.success
    : PrimitiveTokens.color.fern[600];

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

  const streakUnit = currentStreak === 1 ? 'day streak' : 'days streak';
  const bestStreakCount = isEmpty ? 0 : maxStreak;
  const ptsRemaining = Math.max(0, 60 - todayScore);
  const streakDaysInWeek = weekDays.filter((d) => d.score >= 60).length;
  const progressRatio = !isCurrentWeek
    ? streakDaysInWeek / Math.max(weekDays.length, 1)
    : todayScore >= 60
      ? Math.min(1, todayScore / 100)
      : Math.max(0, Math.min(1, todayScore / 60));

  const calloutTitle = !isCurrentWeek
    ? `Viewing ${weekLabel}`
    : todayScore >= 100
      ? 'Perfect day complete!'
      : todayScore >= 60
        ? 'Streak safe for today'
        : currentStreak > 0
          ? `${ptsRemaining} pts to keep your streak`
          : `${ptsRemaining} pts to start a streak`;

  const calloutCounter = !isCurrentWeek
    ? `${streakDaysInWeek}/7 streak days`
    : todayScore >= 60
      ? `${todayScore} / 100`
      : `${todayScore} / 60`;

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
          <Ionicons
            name="flame"
            size={isSmallPhone ? 22 : 26}
            color={
              currentStreak > 0 || !isEmpty
                ? amberColor
                : theme.colors.textMuted
            }
          />
          <View style={styles.streakNumberRow}>
            <Text
              style={[
                styles.bigNumber,
                styles.tabular,
                {
                  color: theme.colors.text,
                  fontSize: isTablet ? 40 : isSmallPhone ? 32 : 36,
                  lineHeight: isTablet ? 44 : isSmallPhone ? 36 : 40,
                },
              ]}
              numberOfLines={1}>
              {isEmpty ? 0 : currentStreak}
            </Text>
            <Text style={[styles.unitText, { color: theme.colors.text }]}>
              {streakUnit}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.statusPill,
            { backgroundColor: statusBadge.bg, borderColor: statusBadge.border },
          ]}>
          <Text style={[styles.statusPillText, { color: statusBadge.color }]}>
            {statusBadge.label}
          </Text>
        </View>
      </View>

      <Text style={[styles.bestStreakText, { color: theme.colors.textSecondary }]}>
        Best streak: {bestStreakCount} {bestStreakCount === 1 ? 'day' : 'days'}
      </Text>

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
          const ringColor = isGoalMet
            ? theme.colors.success
            : amberColor;
          const trackColor = theme.isDark
            ? 'rgba(207, 227, 214, 0.16)'
            : PrimitiveTokens.color.neutral[300];
          const emptyDashColor = day.isToday
            ? amberColor
            : theme.isDark
              ? 'rgba(207, 227, 214, 0.28)'
              : PrimitiveTokens.color.neutral[400];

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
                    width: ringSize + 4,
                    height: ringSize + 4,
                    borderRadius: (ringSize + 4) / 2,
                    borderWidth: day.isToday ? 1.5 : 0,
                    borderColor: day.isToday
                      ? isGoalMet
                        ? theme.colors.success
                        : amberColor
                      : 'transparent',
                  },
                ]}>
                <Svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`}>
                  {hasScore ? (
                    <>
                      <Circle
                        cx={ringSize / 2}
                        cy={ringSize / 2}
                        r={radius}
                        fill="none"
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
                      fill="none"
                      stroke={emptyDashColor}
                      strokeWidth={1.5}
                      strokeDasharray="3 3"
                    />
                  )}
                </Svg>

                {hasScore ? (
                  <Text
                    style={[
                      styles.ringScoreText,
                      styles.tabular,
                      {
                        color: theme.colors.text,
                        fontSize: isSmallPhone ? 11 : 12.5,
                      },
                    ]}
                    numberOfLines={1}>
                    {day.score}
                  </Text>
                ) : null}
              </View>

              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[
                  styles.ringDayLabel,
                  {
                    fontSize: isSmallPhone ? 10.5 : 11.5,
                    color: day.isToday
                      ? isGoalMet
                        ? emeraldColor
                        : amberTextColor
                      : theme.colors.textSecondary,
                    fontFamily: day.isToday
                      ? PrimitiveTokens.font.family.extrabold
                      : PrimitiveTokens.font.family.medium,
                  },
                ]}>
                {day.dayName}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Actionable Streak Progress Callout */}
      <View
        style={[
          styles.calloutBox,
          { backgroundColor: innerCardBg, borderColor: innerBorder },
        ]}>
        <View style={styles.calloutTopRow}>
          <Text
            style={[styles.calloutTitle, { color: theme.colors.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}>
            {calloutTitle}
          </Text>
          <Text style={[styles.calloutCount, styles.tabular, { color: theme.colors.textSecondary }]}>
            {calloutCounter}
          </Text>
        </View>

        <View
          style={[
            styles.progressTrack,
            {
              backgroundColor: theme.isDark
                ? 'rgba(207, 227, 214, 0.14)'
                : PrimitiveTokens.color.neutral[200],
            },
          ]}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.round(progressRatio * 100)}%`,
                minWidth: (isCurrentWeek ? todayScore : streakDaysInWeek) > 0 ? 8 : 0,
                backgroundColor:
                  !isCurrentWeek || todayScore >= 60 ? theme.colors.success : amberColor,
              },
            ]}
          />
        </View>

        {isCurrentWeek && todayScore < 60 && onAddWaterPress && onStartStudyPress ? (
          <View style={styles.quickActionsRow}>
            <Pressable
              onPress={onAddWaterPress}
              accessibilityRole="button"
              accessibilityLabel="Add water on Today screen"
              style={({ pressed }) => [
                styles.quickActionBtn,
                { backgroundColor: actionBtnBg, borderColor: actionBtnBorder },
                pressed && { opacity: 0.78 },
              ]}>
              <Ionicons
                name="water"
                size={15}
                color={
                  theme.isDark
                    ? PrimitiveTokens.color.sky[400]
                    : PrimitiveTokens.color.sky[600]
                }
              />
              <Text style={[styles.quickActionText, { color: theme.colors.text }]}>
                Add water
              </Text>
            </Pressable>

            <Pressable
              onPress={onStartStudyPress}
              accessibilityRole="button"
              accessibilityLabel="Start study on Today screen"
              style={({ pressed }) => [
                styles.quickActionBtn,
                { backgroundColor: actionBtnBg, borderColor: actionBtnBorder },
                pressed && { opacity: 0.78 },
              ]}>
              <Ionicons name="book" size={15} color={theme.colors.success} />
              <Text style={[styles.quickActionText, { color: theme.colors.text }]}>
                Start study
              </Text>
            </Pressable>
          </View>
        ) : null}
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
    gap: PrimitiveTokens.space[2],
    flexShrink: 1,
  },
  streakNumberRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  bigNumber: {
    fontFamily: PrimitiveTokens.font.family.extrabold,
    letterSpacing: -1,
    includeFontPadding: false,
  },
  unitText: {
    fontSize: 16,
    fontFamily: PrimitiveTokens.font.family.semibold,
    letterSpacing: -0.2,
  },
  statusPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: PrimitiveTokens.radius.full,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 11.5,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  bestStreakText: {
    fontSize: 13.5,
    fontFamily: PrimitiveTokens.font.family.medium,
    marginTop: 6,
  },
  ringsCaption: {
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.medium,
    marginTop: PrimitiveTokens.space[4],
    marginBottom: PrimitiveTokens.space['2_5'],
  },
  ringsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: PrimitiveTokens.space[4],
  },
  ringCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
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
  calloutBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: PrimitiveTokens.space['3_5'],
  },
  calloutTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PrimitiveTokens.space[2],
    marginBottom: PrimitiveTokens.space['2_5'],
  },
  calloutTitle: {
    flex: 1,
    fontSize: 14,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  calloutCount: {
    fontSize: 13,
    fontFamily: PrimitiveTokens.font.family.semibold,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: PrimitiveTokens.space['2_5'],
    marginTop: PrimitiveTokens.space[3],
  },
  quickActionBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: PrimitiveTokens.space[2],
  },
  quickActionText: {
    fontSize: 13.5,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
