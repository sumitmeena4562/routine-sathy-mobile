import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { Card } from '@/components/ui';
import { ScaledText as Text } from '@/components/ui/Text';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';
import type { HeatmapDayItem } from './progressUtils';

export interface MonthlyHeatmapCardProps {
  monthName: string;
  days: HeatmapDayItem[];
  firstDayOffset: number; // 0 for Sun, 1 for Mon, etc.
  loggedDaysCount?: number;
  streakDaysCount?: number;
  elapsedDaysCount?: number;
  bestScore?: number;
  onSelectDay: (dayNumber: number) => void;
}

interface TileAppearance {
  bg: string;
  border: string;
  borderWidth: number;
  dayColor: string;
  scoreColor: string;
}

export function MonthlyHeatmapCard({
  monthName,
  days,
  firstDayOffset,
  loggedDaysCount: loggedProp,
  streakDaysCount: streakProp,
  elapsedDaysCount: elapsedProp,
  bestScore: bestProp,
  onSelectDay,
}: MonthlyHeatmapCardProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const effectiveWidth = Math.max(260, width - insets.left - insets.right);
  const isSmallPhone = effectiveWidth < 360;
  const isVeryNarrow = effectiveWidth < 330;
  const isTablet = effectiveWidth >= 768;
  const isLandscapeShort = height < 500;

  const weekdays = isVeryNarrow
    ? ['S', 'M', 'T', 'W', 'T', 'F', 'S']
    : isSmallPhone
      ? ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const summary = useMemo(() => {
    const logged =
      loggedProp ?? days.filter((d) => d.hasData && d.score > 0).length;
    const streakDays =
      streakProp ?? days.filter((d) => d.score >= 60).length;
    const elapsed =
      elapsedProp ?? days.filter((d) => !d.isFuture).length;
    const best =
      bestProp ??
      days.reduce((max, d) => (d.hasData && d.score > max ? d.score : max), 0);
    return { logged, streakDays, elapsed, best };
  }, [days, loggedProp, streakProp, elapsedProp, bestProp]);

  const cardPadding = isTablet
    ? 20
    : isSmallPhone
      ? 14
      : PrimitiveTokens.space[4];

  const amberColor = theme.isDark
    ? PrimitiveTokens.color.amber[400]
    : PrimitiveTokens.color.amber[600];
  const amberTextColor = theme.isDark
    ? PrimitiveTokens.color.amber[300]
    : PrimitiveTokens.color.amber[700];
  const emeraldColor = theme.isDark
    ? theme.colors.success
    : PrimitiveTokens.color.fern[600];
  const skyColor = theme.isDark
    ? PrimitiveTokens.color.sky[400]
    : PrimitiveTokens.color.sky[700];

  const missedTileBg = theme.isDark
    ? 'rgba(255, 255, 255, 0.05)'
    : theme.colors.surfaceAlt;

  const getTileAppearance = (item: HeatmapDayItem): TileAppearance => {
    const isFutureEmpty = item.isFuture && !item.hasData;
    const isLogged = item.hasData && item.score > 0;
    const todayBorderColor =
      item.score >= 60
        ? theme.isDark
          ? PrimitiveTokens.color.fern[300]
          : PrimitiveTokens.color.forest[800]
        : theme.isDark
          ? PrimitiveTokens.color.amber[400]
          : PrimitiveTokens.color.amber[600];

    if (isFutureEmpty) {
      return {
        bg: 'transparent',
        border: 'transparent',
        borderWidth: 0,
        dayColor: theme.colors.textMuted,
        scoreColor: theme.colors.textMuted,
      };
    }

    if (!isLogged) {
      return {
        bg: missedTileBg,
        border: item.isToday ? todayBorderColor : 'transparent',
        borderWidth: item.isToday ? 1.75 : 0,
        dayColor: theme.colors.textSecondary,
        scoreColor: theme.colors.textMuted,
      };
    }

    // 90–100 pts (Great / Perfect day)
    if (item.score >= 90) {
      return {
        bg: theme.isDark
          ? theme.colors.success
          : PrimitiveTokens.color.fern[600],
        border: item.isToday ? todayBorderColor : 'transparent',
        borderWidth: item.isToday ? 1.75 : 0,
        dayColor: theme.isDark
          ? PrimitiveTokens.color.forest[950]
          : PrimitiveTokens.color.neutral[0],
        scoreColor: theme.isDark
          ? PrimitiveTokens.color.forest[900]
          : PrimitiveTokens.color.neutral[0],
      };
    }

    // 60–89 pts (Streak goal met)
    if (item.score >= 60) {
      return {
        bg: theme.isDark
          ? 'rgba(91, 219, 139, 0.26)'
          : PrimitiveTokens.color.fern[200],
        border: item.isToday ? todayBorderColor : 'transparent',
        borderWidth: item.isToday ? 1.75 : 0,
        dayColor: theme.isDark
          ? PrimitiveTokens.color.neutral[0]
          : PrimitiveTokens.color.forest[900],
        scoreColor: theme.isDark
          ? PrimitiveTokens.color.fern[200]
          : PrimitiveTokens.color.forest[700],
      };
    }

    // 1–59 pts (Started / partial day)
    return {
      bg: theme.isDark
        ? 'rgba(251, 191, 36, 0.16)'
        : PrimitiveTokens.color.amber[100],
      border: item.isToday ? todayBorderColor : 'transparent',
      borderWidth: item.isToday ? 1.75 : 0,
      dayColor: theme.isDark
        ? PrimitiveTokens.color.neutral[0]
        : PrimitiveTokens.color.amber[900],
      scoreColor: theme.isDark
        ? PrimitiveTokens.color.amber[400]
        : PrimitiveTokens.color.amber[800],
    };
  };

  const summaryBarBg = theme.isDark
    ? 'rgba(255, 255, 255, 0.04)'
    : theme.colors.surfaceAlt;
  const summaryDividerColor = theme.isDark
    ? 'rgba(207, 227, 214, 0.12)'
    : theme.colors.borderSubtle;

  const legendSwatches = [
    {
      label: 'Missed',
      bg: theme.isDark ? 'rgba(255, 255, 255, 0.12)' : PrimitiveTokens.color.neutral[300],
    },
    {
      label: '1–59',
      bg: theme.isDark
        ? 'rgba(251, 191, 36, 0.48)'
        : PrimitiveTokens.color.amber[300],
    },
    {
      label: '60+',
      bg: theme.isDark
        ? 'rgba(91, 219, 139, 0.45)'
        : PrimitiveTokens.color.fern[200],
    },
    {
      label: '90+',
      bg: theme.isDark
        ? theme.colors.success
        : PrimitiveTokens.color.fern[600],
    },
  ];

  return (
    <Card
      shadow="none"
      padding={cardPadding}
      radius={20}
      style={[styles.card, { borderColor: theme.colors.border }]}>
      {/* Header */}
      <View style={styles.headerRow}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          style={[styles.title, { color: theme.colors.text }]}>
          Consistency calendar
        </Text>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.15}
          style={[styles.tapHintText, { color: theme.colors.textMuted }]}>
          Tap a day
        </Text>
      </View>

      {/* Unified 3-Metric Monthly Summary Bar */}
      <View style={[styles.summaryBar, { backgroundColor: summaryBarBg }]}>
        <View
          style={styles.summarySegment}
          accessible={true}
          accessibilityLabel={`Logged days: ${summary.logged} of ${summary.elapsed}`}>
          <View style={styles.summaryTopRow}>
            {!isVeryNarrow ? <Ionicons name="calendar-outline" size={12} color={skyColor} /> : null}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={1.15}
              style={[styles.summaryLabel, { color: theme.colors.textSecondary }]}>
              Logged
            </Text>
          </View>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
            maxFontSizeMultiplier={1.15}
            style={[styles.summaryValue, styles.tabular, { color: theme.colors.text }]}>
            {summary.logged}
            <Text style={[styles.summaryDenom, { color: theme.colors.textMuted }]}>
              {summary.elapsed > 0 ? `/${summary.elapsed}` : ''}
            </Text>
          </Text>
        </View>

        <View style={[styles.summaryDivider, { backgroundColor: summaryDividerColor }]} />

        <View
          style={styles.summarySegment}
          accessible={true}
          accessibilityLabel={`Streak goal days 60 plus: ${summary.streakDays}`}>
          <View style={styles.summaryTopRow}>
            {!isVeryNarrow ? <Ionicons name="flame" size={12} color={emeraldColor} /> : null}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={1.15}
              style={[styles.summaryLabel, { color: theme.colors.textSecondary }]}>
              Goal 60+
            </Text>
          </View>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
            maxFontSizeMultiplier={1.15}
            style={[styles.summaryValue, styles.tabular, { color: emeraldColor }]}>
            {summary.streakDays} {summary.streakDays === 1 ? 'day' : 'days'}
          </Text>
        </View>

        <View style={[styles.summaryDivider, { backgroundColor: summaryDividerColor }]} />

        <View
          style={styles.summarySegment}
          accessible={true}
          accessibilityLabel={
            summary.best > 0 ? `Best score in month: ${summary.best} points` : 'No best score yet'
          }>
          <View style={styles.summaryTopRow}>
            {!isVeryNarrow ? <Ionicons name="trophy-outline" size={12} color={amberColor} /> : null}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={1.15}
              style={[styles.summaryLabel, { color: theme.colors.textSecondary }]}>
              Best
            </Text>
          </View>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
            maxFontSizeMultiplier={1.15}
            style={[
              styles.summaryValue,
              styles.tabular,
              { color: summary.best > 0 ? amberTextColor : theme.colors.textMuted },
            ]}>
            {summary.best > 0 ? `${summary.best} pts` : '--'}
          </Text>
        </View>
      </View>

      {/* Weekday Column Headers */}
      <View style={styles.gridRow}>
        {weekdays.map((w, idx) => (
          <View key={`wd-${idx}`} style={styles.weekdayBox}>
            <Text
              maxFontSizeMultiplier={1.15}
              style={[styles.weekdayText, { color: theme.colors.textMuted }]}>
              {w}
            </Text>
          </View>
        ))}
      </View>

      {/* Days Grid */}
      <View style={styles.gridContainer}>
        {Array.from({ length: firstDayOffset }).map((_, idx) => (
          <View
            key={`pad-${idx}`}
            style={[
              styles.cellBox,
              isTablet && styles.cellBoxTablet,
              isLandscapeShort && styles.cellBoxLandscape,
              isSmallPhone && styles.cellBoxCompact,
            ]}
          />
        ))}

        {days.map((item) => {
          const isFutureEmpty = item.isFuture && !item.hasData;
          const isLogged = item.hasData && item.score > 0;
          const isPerfect = item.score >= 100;
          const tile = getTileAppearance(item);

          const scoreLabel = isFutureEmpty
            ? 'upcoming day'
            : isLogged
              ? `score ${item.score} out of 100`
              : 'not logged';

          return (
            <Pressable
              key={item.dateStr}
              onPress={() => onSelectDay(item.dayNumber)}
              disabled={isFutureEmpty}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityState={{ disabled: isFutureEmpty }}
              accessibilityLabel={`${monthName} ${item.dayNumber}: ${scoreLabel}`}
              accessibilityHint={isFutureEmpty ? undefined : 'Opens day breakdown details'}
              style={({ pressed }) => [
                styles.cellBox,
                isTablet && styles.cellBoxTablet,
                isLandscapeShort && styles.cellBoxLandscape,
                isSmallPhone && styles.cellBoxCompact,
                isFutureEmpty && styles.futureCell,
                pressed && !isFutureEmpty && { opacity: 0.78 },
              ]}>
              <View
                style={[
                  styles.dayTile,
                  {
                    backgroundColor: tile.bg,
                    borderColor: tile.border,
                    borderWidth: tile.borderWidth,
                  },
                ]}>
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.15}
                  style={[
                    styles.dayTileNumber,
                    styles.tabular,
                    {
                      color: tile.dayColor,
                      fontSize: isSmallPhone ? 11.5 : 12.5,
                    },
                  ]}>
                  {item.dayNumber}
                </Text>

                {isLogged ? (
                  <View style={styles.scoreSubRow}>
                    {isPerfect ? (
                      <Ionicons
                        name="star"
                        size={isSmallPhone ? 7.5 : 8.5}
                        color={tile.scoreColor}
                      />
                    ) : null}
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.72}
                      maxFontSizeMultiplier={1.15}
                      style={[
                        styles.dayTileScore,
                        styles.tabular,
                        {
                          color: tile.scoreColor,
                          fontSize: isSmallPhone ? 8.5 : 9.5,
                        },
                      ]}>
                      {item.score}
                    </Text>
                  </View>
                ) : item.isToday ? (
                  <View
                    style={[
                      styles.todayMicroDot,
                      { backgroundColor: amberColor },
                    ]}
                  />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Clean Semantic Legend Row */}
      <View
        style={[styles.legendRow, { borderTopColor: summaryDividerColor }]}
        accessible={true}
        accessibilityLabel="Score legend: Missed, 1 to 59, 60 plus streak, 90 plus strong, star 100 perfect">
        {legendSwatches.map((swatch) => (
          <View key={swatch.label} style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: swatch.bg }]} />
            <Text style={[styles.legendLabel, { color: theme.colors.textMuted }]}>
              {swatch.label}
            </Text>
          </View>
        ))}

        <View style={styles.legendItem}>
          <Ionicons name="star" size={11} color={amberColor} />
          <Text style={[styles.legendLabel, { color: theme.colors.textMuted }]}>
            100
          </Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: PrimitiveTokens.space[3],
    gap: PrimitiveTokens.space[2],
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    lineHeight: 22,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  tapHintText: {
    flexShrink: 0,
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.medium,
  },
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingVertical: PrimitiveTokens.space['2_5'],
    paddingHorizontal: PrimitiveTokens.space[2],
    marginBottom: PrimitiveTokens.space['3_5'],
  },
  summarySegment: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  summaryDivider: {
    width: 1,
    height: 26,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  summaryLabel: {
    fontSize: 11,
    fontFamily: PrimitiveTokens.font.family.medium,
  },
  summaryValue: {
    fontSize: 14,
    fontFamily: PrimitiveTokens.font.family.extrabold,
  },
  summaryDenom: {
    fontSize: 11.5,
    fontFamily: PrimitiveTokens.font.family.medium,
  },
  gridRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  weekdayBox: {
    width: '14.285%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: PrimitiveTokens.space[1],
  },
  weekdayText: {
    fontSize: 11,
    fontFamily: PrimitiveTokens.font.family.bold,
    letterSpacing: 0.2,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cellBox: {
    width: '14.285%',
    aspectRatio: 0.96,
    minHeight: 44,
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellBoxTablet: {
    aspectRatio: 1.25,
    minHeight: 50,
    padding: 4,
  },
  cellBoxLandscape: {
    aspectRatio: 1.35,
    minHeight: 38,
    padding: 2,
  },
  cellBoxCompact: {
    minHeight: 38,
    padding: 2,
  },
  futureCell: {
    opacity: 0.42,
  },
  dayTile: {
    width: '100%',
    height: '100%',
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dayTileNumber: {
    fontFamily: PrimitiveTokens.font.family.extrabold,
    lineHeight: 15,
    includeFontPadding: false,
  },
  scoreSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1.5,
  },
  dayTileScore: {
    fontFamily: PrimitiveTokens.font.family.bold,
    lineHeight: 11,
    includeFontPadding: false,
  },
  todayMicroDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 1,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: PrimitiveTokens.space[3],
    marginTop: PrimitiveTokens.space[3],
    paddingTop: PrimitiveTokens.space['2_5'],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendLabel: {
    fontSize: 11,
    fontFamily: PrimitiveTokens.font.family.medium,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
