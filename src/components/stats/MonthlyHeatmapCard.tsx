import React from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { Card } from '@/components/ui';
import { ScaledText as Text } from '@/components/ui/Text';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';
import type { HeatmapDayItem } from './progressUtils';

export interface MonthlyHeatmapCardProps {
  monthName: string;
  days: HeatmapDayItem[];
  firstDayOffset: number; // 0 for Sun, 1 for Mon, etc.
  onSelectDay: (dayNumber: number) => void;
}

export function MonthlyHeatmapCard({
  monthName,
  days,
  firstDayOffset,
  onSelectDay,
}: MonthlyHeatmapCardProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isSmallPhone = width < 360;

  const weekdays = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const loggedDaysCount = days.filter((d) => d.hasData && d.score > 0).length;

  const getCellBgColor = (item: HeatmapDayItem) => {
    if (item.isFuture && !item.hasData) {
      return 'transparent';
    }
    if (!item.hasData || item.score <= 0) {
      return theme.colors.surfaceAlt;
    }
    if (item.score >= 90) {
      return theme.colors.success;
    }
    if (item.score >= 60) {
      return theme.isDark ? 'rgba(91, 219, 139, 0.62)' : 'rgba(30, 158, 90, 0.62)';
    }
    return theme.isDark ? 'rgba(91, 219, 139, 0.30)' : 'rgba(30, 158, 90, 0.30)';
  };

  const getCellTextColor = (item: HeatmapDayItem) => {
    if (!item.hasData || item.score <= 0) {
      return theme.colors.textMuted;
    }
    if (item.score >= 60) {
      return PrimitiveTokens.color.forest[950];
    }
    return theme.colors.text;
  };

  return (
    <Card
      shadow="none"
      padding={isSmallPhone ? PrimitiveTokens.space[3] : PrimitiveTokens.space[4]}
      radius={20}
      style={styles.card}>
      {/* Header */}
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: theme.colors.text }]}>{monthName}</Text>
        <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>
          {loggedDaysCount > 0 ? `${loggedDaysCount} logged · Tap a day` : 'Tap any day for details'}
        </Text>
      </View>

      {/* Weekday Column Headers */}
      <View style={styles.gridRow}>
        {weekdays.map((w, idx) => (
          <View key={`wd-${idx}`} style={styles.weekdayBox}>
            <Text style={[styles.weekdayText, { color: theme.colors.textMuted }]}>{w}</Text>
          </View>
        ))}
      </View>

      {/* Days Grid */}
      <View style={styles.gridContainer}>
        {Array.from({ length: firstDayOffset }).map((_, idx) => (
          <View key={`pad-${idx}`} style={[styles.cellBox, isSmallPhone && styles.cellBoxCompact]} />
        ))}

        {days.map((item) => {
          const bg = getCellBgColor(item);
          const textColor = getCellTextColor(item);
          const scoreLabel = item.isFuture
            ? 'upcoming day'
            : item.hasData
              ? `score ${item.score}`
              : 'not logged';

          return (
            <Pressable
              key={item.dateStr}
              onPress={() => onSelectDay(item.dayNumber)}
              hitSlop={3}
              accessibilityRole="button"
              accessibilityLabel={`${monthName} ${item.dayNumber}: ${scoreLabel}`}
              accessibilityHint="Opens day breakdown details"
              style={({ pressed }) => [
                styles.cellBox,
                isSmallPhone && styles.cellBoxCompact,
                item.isFuture && !item.hasData && styles.futureCell,
                pressed && { opacity: 0.78 },
              ]}>
              <View
                style={[
                  styles.dayTile,
                  {
                    backgroundColor: bg,
                    borderColor: item.isToday
                      ? theme.isDark
                        ? PrimitiveTokens.color.amber[400]
                        : PrimitiveTokens.color.amber[500]
                      : item.isFuture && !item.hasData
                        ? theme.isDark
                          ? 'rgba(255, 255, 255, 0.06)'
                          : 'rgba(15, 43, 31, 0.07)'
                        : 'transparent',
                    borderWidth: item.isToday ? 2 : item.isFuture && !item.hasData ? 1 : 0,
                  },
                ]}>
                <Text
                  style={[
                    styles.dayTileNumber,
                    styles.tabular,
                    { color: textColor, fontSize: isSmallPhone ? 10.5 : 11.5 },
                  ]}>
                  {item.dayNumber}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Legend Row */}
      <View style={styles.legendRow} accessible={true} accessibilityLabel="Intensity scale from less to more">
        <Text style={[styles.legendLabel, { color: theme.colors.textMuted }]}>Less</Text>
        <View style={[styles.legendSwatch, { backgroundColor: theme.colors.surfaceAlt }]} />
        <View
          style={[
            styles.legendSwatch,
            {
              backgroundColor: theme.isDark
                ? 'rgba(91, 219, 139, 0.30)'
                : 'rgba(30, 158, 90, 0.30)',
            },
          ]}
        />
        <View
          style={[
            styles.legendSwatch,
            {
              backgroundColor: theme.isDark
                ? 'rgba(91, 219, 139, 0.62)'
                : 'rgba(30, 158, 90, 0.62)',
            },
          ]}
        />
        <View style={[styles.legendSwatch, { backgroundColor: theme.colors.success }]} />
        <Text style={[styles.legendLabel, { color: theme.colors.textMuted }]}>More</Text>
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
    marginBottom: PrimitiveTokens.space[2],
    paddingHorizontal: PrimitiveTokens.space[1],
    gap: PrimitiveTokens.space[2],
  },
  title: {
    fontSize: 16,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  subtitle: {
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.medium,
  },
  gridRow: {
    flexDirection: 'row',
    marginBottom: 2,
  },
  weekdayBox: {
    width: '14.285%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: PrimitiveTokens.space[1],
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cellBox: {
    width: '14.285%',
    aspectRatio: 1.06,
    minHeight: 40,
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellBoxCompact: {
    minHeight: 36,
    padding: 2,
  },
  futureCell: {
    opacity: 0.65,
  },
  weekdayText: {
    fontSize: 11,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  dayTile: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayTileNumber: {
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 5,
    marginTop: PrimitiveTokens.space[3],
    paddingHorizontal: PrimitiveTokens.space[1],
  },
  legendLabel: {
    fontSize: 11,
    fontFamily: PrimitiveTokens.font.family.medium,
  },
  legendSwatch: {
    width: 13,
    height: 13,
    borderRadius: 4,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
