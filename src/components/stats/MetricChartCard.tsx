import React, { useState } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { Card } from '@/components/ui';
import { ScaledText as Text } from '@/components/ui/Text';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';
import type { UserGoals } from '@/types/routine';
import { formatTime12hr } from '@/utils/dateTime';
import { type ChartDayItem, type MetricType, sanitizeGoals } from './progressUtils';

export interface MetricChartCardProps {
  days: ChartDayItem[];
  selectedMetric: MetricType;
  onSelectMetric: (m: MetricType) => void;
  onSelectDay: (day: ChartDayItem) => void;
  userGoals?: UserGoals | null;
  isEmpty?: boolean;
}

const METRIC_LABELS: Record<MetricType, string> = {
  water: 'Water',
  study: 'Study',
  wake: 'Wake-up',
  score: 'Score',
};

export function MetricChartCard({
  days,
  selectedMetric,
  onSelectMetric,
  onSelectDay,
  userGoals,
  isEmpty = false,
}: MetricChartCardProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isSmallPhone = width < 360;

  const [chartWidth, setChartWidth] = useState(0);
  const [trackLayout, setTrackLayout] = useState<{ y: number; height: number } | null>(null);

  const safeGoals = sanitizeGoals(userGoals);
  const targetWater = safeGoals.targetWater;
  const targetStudy = safeGoals.targetStudy;
  const targetWakeFormatted = formatTime12hr(safeGoals.targetWakeUp);

  const metricConfigs = {
    score: {
      color: theme.colors.success,
      labelColor: theme.isDark ? theme.colors.success : PrimitiveTokens.color.fern[600],
      max: 100,
      goal: 60,
      goalLabel: 'Streak line: score 60',
      title: 'Daily score',
      getValue: (d: ChartDayItem) => d.score,
      getLabel: (d: ChartDayItem) => (d.score > 0 ? `${d.score}` : '—'),
      getA11yValue: (d: ChartDayItem) => (d.score > 0 ? `${d.score} out of 100` : 'no score logged'),
    },
    water: {
      color: theme.isDark ? PrimitiveTokens.color.sky[400] : PrimitiveTokens.color.sky[600],
      labelColor: theme.isDark ? PrimitiveTokens.color.sky[400] : PrimitiveTokens.color.sky[700],
      max: Math.max(3.5, targetWater + 0.5),
      goal: targetWater,
      goalLabel: `Goal: ${targetWater.toFixed(1)}L`,
      title: 'Water intake',
      getValue: (d: ChartDayItem) => d.waterIntake,
      getLabel: (d: ChartDayItem) => (d.waterIntake > 0 ? `${d.waterIntake.toFixed(1)}L` : '—'),
      getA11yValue: (d: ChartDayItem) =>
        d.waterIntake > 0 ? `${d.waterIntake.toFixed(1)} litres` : 'no water logged',
    },
    study: {
      color: theme.isDark ? PrimitiveTokens.color.indigo[400] : PrimitiveTokens.color.indigo[600],
      labelColor: theme.isDark ? PrimitiveTokens.color.indigo[400] : PrimitiveTokens.color.indigo[600],
      max: Math.max(5.5, targetStudy + 1.5),
      goal: targetStudy,
      goalLabel: `Goal: ${targetStudy.toFixed(1)}h`,
      title: 'Study hours',
      getValue: (d: ChartDayItem) => d.studyHours,
      getLabel: (d: ChartDayItem) => (d.studyHours > 0 ? `${d.studyHours.toFixed(1)}h` : '—'),
      getA11yValue: (d: ChartDayItem) =>
        d.studyHours > 0 ? `${d.studyHours.toFixed(1)} hours` : 'no study logged',
    },
    wake: {
      color: theme.isDark ? PrimitiveTokens.color.amber[400] : PrimitiveTokens.color.amber[500],
      labelColor: theme.isDark ? PrimitiveTokens.color.amber[400] : PrimitiveTokens.color.amber[700],
      max: 34,
      goal: 30,
      goalLabel: `Goal: ${targetWakeFormatted} (30 pts)`,
      title: 'Wake-up time',
      getValue: (d: ChartDayItem) => d.wakePts,
      getLabel: (d: ChartDayItem) => (d.wakeUpTime ? formatTime12hr(d.wakeUpTime) : '—'),
      getA11yValue: (d: ChartDayItem) =>
        d.wakeUpTime ? `${formatTime12hr(d.wakeUpTime)}, ${d.wakePts} points` : 'no wake-up logged',
    },
  };

  const currentConfig = metricConfigs[selectedMetric];
  const goalRatio = Math.max(0, Math.min(1, currentConfig.goal / currentConfig.max));
  const goalStrokeColor = theme.isDark ? 'rgba(207, 227, 214, 0.38)' : 'rgba(11, 61, 46, 0.25)';

  const handleChartAreaLayout = (e: LayoutChangeEvent) => {
    const nextWidth = Math.round(e.nativeEvent.layout.width);
    if (nextWidth > 0 && nextWidth !== chartWidth) {
      setChartWidth(nextWidth);
    }
  };

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    if (
      height > 0 &&
      (!trackLayout || Math.abs(trackLayout.y - y) > 0.5 || Math.abs(trackLayout.height - height) > 0.5)
    ) {
      setTrackLayout({ y, height });
    }
  };

  return (
    <Card
      shadow="none"
      padding={isSmallPhone ? 12 : PrimitiveTokens.space[4]}
      radius={20}
      style={styles.card}>
      {/* Section Header + Filter Pills */}
      <View style={styles.chartHeaderRow}>
        <Text
          style={[styles.metricHeading, { color: theme.colors.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}>
          {currentConfig.title}
        </Text>
      </View>

      <View style={styles.metricPillsRow}>
        {(['water', 'study', 'wake', 'score'] as MetricType[]).map((m) => {
          const isActive = selectedMetric === m;
          const accentColor = metricConfigs[m].color;
          return (
            <Pressable
              key={m}
              onPress={() => onSelectMetric(m)}
              hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`${METRIC_LABELS[m]} metric`}
              style={({ pressed }) => [
                styles.metricPill,
                {
                  backgroundColor: isActive ? theme.colors.surfaceAlt : 'transparent',
                  borderColor: isActive ? theme.colors.border : 'transparent',
                },
                pressed && { opacity: 0.78 },
              ]}>
              <View style={styles.metricPillInner}>
                {isActive && !isSmallPhone ? (
                  <View style={[styles.segDot, { backgroundColor: accentColor }]} />
                ) : null}
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.82}
                  style={[
                    styles.segBtnText,
                    {
                      color: isActive ? theme.colors.text : theme.colors.textSecondary,
                      fontFamily: isActive
                        ? PrimitiveTokens.font.family.extrabold
                        : PrimitiveTokens.font.family.semibold,
                    },
                  ]}>
                  {METRIC_LABELS[m]}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.chartArea} onLayout={handleChartAreaLayout}>
            {/* Pixel-measured SVG dashed threshold aligned to pillTrack bounds */}
            {trackLayout && chartWidth > 0 ? (
              <View
                pointerEvents="none"
                style={[
                  styles.goalLineOverlay,
                  { top: trackLayout.y + trackLayout.height * (1 - goalRatio) - 1 },
                ]}>
                <Svg width={chartWidth} height={2}>
                  <Line
                    x1="0"
                    y1="1"
                    x2={chartWidth}
                    y2="1"
                    stroke={goalStrokeColor}
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />
                </Svg>
              </View>
            ) : null}

            {days.map((d, idx) => {
              const val = currentConfig.getValue(d);
              const fillPercent = Math.max(
                0,
                Math.min(100, Math.round((val / currentConfig.max) * 100))
              );

              return (
                <Pressable
                  key={d.dateStr}
                  onPress={() => onSelectDay(d)}
                  accessibilityRole="button"
                  accessibilityLabel={`${d.dayName} ${d.dayNumber}: ${currentConfig.getA11yValue(d)}`}
                  accessibilityHint="Opens day breakdown details"
                  style={({ pressed }) => [styles.colBtn, pressed && { opacity: 0.75 }]}>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.68}
                    style={[
                      styles.colScoreLabel,
                      styles.tabular,
                      {
                        color:
                          val > 0
                            ? d.isToday
                              ? currentConfig.labelColor
                              : theme.colors.textSecondary
                            : 'transparent',
                        fontFamily: d.isToday
                          ? PrimitiveTokens.font.family.extrabold
                          : PrimitiveTokens.font.family.semibold,
                      },
                    ]}>
                    {val > 0 ? currentConfig.getLabel(d) : ''}
                  </Text>

                  <View
                    onLayout={idx === 0 ? handleTrackLayout : undefined}
                    style={[
                      styles.pillTrack,
                      {
                        width: isSmallPhone ? 12 : 14,
                        borderRadius: isSmallPhone ? 6 : 7,
                        backgroundColor: theme.colors.surfaceAlt,
                        borderColor: d.isToday ? currentConfig.color : 'transparent',
                        borderWidth: d.isToday && val === 0 ? 1 : 0,
                      },
                    ]}>
                    <View
                      style={[
                        styles.pillFill,
                        {
                          height: `${fillPercent}%`,
                          minHeight: val > 0 ? 6 : 0,
                          backgroundColor: currentConfig.color,
                          opacity: val >= currentConfig.goal ? 1 : 0.65,
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.colDayRow}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.colDayText,
                        {
                          color: d.isToday ? theme.colors.text : theme.colors.textSecondary,
                          fontFamily: d.isToday
                            ? PrimitiveTokens.font.family.extrabold
                            : PrimitiveTokens.font.family.semibold,
                        },
                      ]}>
                      {d.dayName}
                    </Text>
                    <Text
                      style={[
                        styles.colDateNumber,
                        styles.tabular,
                        { color: theme.colors.textMuted },
                      ]}>
                      {d.dayNumber}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.legendRow}>
            <View style={styles.legendLeft}>
              <Svg width={18} height={2}>
                <Line
                  x1="0"
                  y1="1"
                  x2="18"
                  y2="1"
                  stroke={goalStrokeColor}
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                />
              </Svg>
              <Text style={[styles.legendText, { color: theme.colors.textMuted }]}>
                {currentConfig.goalLabel}
              </Text>
            </View>
            {!isEmpty ? (
              <Text style={[styles.tapHintText, { color: theme.colors.textMuted }]}>
                Tap a bar
              </Text>
            ) : null}
          </View>

          {isEmpty ? (
            <Text style={[styles.emptyHint, { color: theme.colors.textMuted }]}>
              No data yet. Log your first day and your chart starts here.
            </Text>
          ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  chartHeaderRow: {
    marginBottom: PrimitiveTokens.space['2_5'],
    paddingHorizontal: 2,
  },
  metricHeading: {
    fontSize: 15,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  metricPillsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: PrimitiveTokens.space[3],
  },
  metricPill: {
    flex: 1,
    minHeight: 36,
    borderRadius: PrimitiveTokens.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderWidth: 1,
  },
  metricPillInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  segDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  segBtnText: {
    fontSize: 12,
  },
  chartArea: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 144,
    marginTop: 2,
    paddingHorizontal: 2,
  },
  goalLineOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 1,
  },
  colBtn: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
    gap: 5,
    zIndex: 2,
    paddingHorizontal: 1,
  },
  colScoreLabel: {
    fontSize: 10.5,
    height: 16,
    lineHeight: 15,
    textAlign: 'center',
  },
  pillTrack: {
    height: 86,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  pillFill: {
    width: '100%',
    borderRadius: 7,
  },
  colDayRow: {
    alignItems: 'center',
    minHeight: 30,
  },
  colDayText: {
    fontSize: 11,
  },
  colDateNumber: {
    fontSize: 10,
    fontFamily: PrimitiveTokens.font.family.medium,
    marginTop: 1,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PrimitiveTokens.space[2],
    marginTop: PrimitiveTokens.space[2],
    paddingHorizontal: PrimitiveTokens.space[1],
  },
  legendLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: PrimitiveTokens.space[2],
  },
  legendText: {
    fontSize: 11,
    fontFamily: PrimitiveTokens.font.family.semibold,
  },
  tapHintText: {
    fontSize: 11,
    fontFamily: PrimitiveTokens.font.family.medium,
  },
  emptyHint: {
    fontSize: 12.5,
    fontFamily: PrimitiveTokens.font.family.medium,
    textAlign: 'center',
    marginTop: PrimitiveTokens.space[3],
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
