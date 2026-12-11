import React, { useMemo, useState } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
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

const BAR_HEADROOM = 22;
const X_AXIS_LABEL_HEIGHT = 40;

export function MetricChartCard({
  days,
  selectedMetric,
  onSelectMetric,
  onSelectDay,
  userGoals,
  isEmpty = false,
}: MetricChartCardProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const effectiveWidth = Math.max(260, width - insets.left - insets.right);
  const isVeryNarrow = effectiveWidth < 340;
  const isSmallPhone = effectiveWidth < 360;
  const isTablet = effectiveWidth >= 768;
  const isLandscapeShort = height < 500;
  const plotHeight = isTablet ? 140 : isLandscapeShort ? 96 : isSmallPhone ? 104 : 118;

  const [plotWidth, setPlotWidth] = useState(0);

  const safeGoals = sanitizeGoals(userGoals);
  const targetWater = safeGoals.targetWater;
  const targetStudy = safeGoals.targetStudy;
  const targetWakeFormatted = formatTime12hr(safeGoals.targetWakeUp);

  const metricConfigs = useMemo(() => {
    const maxWaterInDays = days.reduce((m, d) => Math.max(m, d.waterIntake), 0);
    const waterMax = Math.max(4.0, Math.ceil(Math.max(targetWater + 0.5, maxWaterInDays) * 2) / 2);

    const maxStudyInDays = days.reduce((m, d) => Math.max(m, d.studyHours), 0);
    const studyMax = Math.max(5.0, Math.ceil(Math.max(targetStudy + 1.0, maxStudyInDays)));

    const loggedWater = days.filter((d) => d.waterIntake > 0);
    const waterAvg =
      loggedWater.length > 0
        ? (
            loggedWater.reduce((sum, d) => sum + d.waterIntake, 0) / loggedWater.length
          ).toFixed(1)
        : null;

    const loggedStudy = days.filter((d) => d.studyHours > 0);
    const studyAvg =
      loggedStudy.length > 0
        ? (
            loggedStudy.reduce((sum, d) => sum + d.studyHours, 0) / loggedStudy.length
          ).toFixed(1)
        : null;

    const loggedWake = days.filter((d) => Boolean(d.wakeUpTime));
    const wakeOnTime = loggedWake.filter((d) => d.wakePts >= 30).length;

    const loggedScores = days.filter((d) => d.score > 0);
    const scoreAvg =
      loggedScores.length > 0
        ? Math.round(
            loggedScores.reduce((sum, d) => sum + d.score, 0) / loggedScores.length
          )
        : null;

    return {
      water: {
        color: theme.isDark ? PrimitiveTokens.color.sky[400] : PrimitiveTokens.color.sky[600],
        gradient: (theme.isDark
          ? [PrimitiveTokens.color.sky[400], 'rgba(56, 189, 248, 0.52)']
          : [PrimitiveTokens.color.sky[600], PrimitiveTokens.color.sky[500]]) as [string, string],
        labelColor: theme.isDark ? PrimitiveTokens.color.sky[400] : PrimitiveTokens.color.sky[700],
        pillBg: theme.isDark ? 'rgba(56, 189, 248, 0.14)' : PrimitiveTokens.color.neutral[0],
        pillBorder: theme.isDark ? 'rgba(56, 189, 248, 0.34)' : PrimitiveTokens.color.sky[200],
        max: waterMax,
        goal: targetWater,
        topAxisLabel: `${waterMax.toFixed(1)}L`,
        midAxisLabel: `${(waterMax / 2).toFixed(1)}L`,
        goalAxisLabel: `${targetWater.toFixed(1)}L`,
        bottomAxisLabel: '0L',
        showTopAxisLabel: targetWater / waterMax <= 0.86,
        goalLabel: `Goal: ${targetWater.toFixed(1)}L`,
        summaryPill: waterAvg ? `${waterAvg}L avg · ${loggedWater.length}d` : 'No logs',
        title: 'Water intake',
        getValue: (d: ChartDayItem) => d.waterIntake,
        getLabel: (d: ChartDayItem) => (d.waterIntake > 0 ? `${d.waterIntake.toFixed(1)}L` : ''),
        getA11yValue: (d: ChartDayItem) =>
          d.waterIntake > 0 ? `${d.waterIntake.toFixed(1)} litres` : 'no water logged',
      },
      study: {
        color: theme.isDark
          ? PrimitiveTokens.color.indigo[400]
          : PrimitiveTokens.color.indigo[600],
        gradient: (theme.isDark
          ? [PrimitiveTokens.color.indigo[400], 'rgba(129, 140, 248, 0.52)']
          : [PrimitiveTokens.color.indigo[600], PrimitiveTokens.color.indigo[500]]) as [
          string,
          string,
        ],
        labelColor: theme.isDark
          ? PrimitiveTokens.color.indigo[400]
          : PrimitiveTokens.color.indigo[600],
        pillBg: theme.isDark ? 'rgba(129, 140, 248, 0.14)' : PrimitiveTokens.color.neutral[0],
        pillBorder: theme.isDark
          ? 'rgba(129, 140, 248, 0.34)'
          : PrimitiveTokens.color.indigo[200],
        max: studyMax,
        goal: targetStudy,
        topAxisLabel: `${studyMax.toFixed(0)}h`,
        midAxisLabel: `${(studyMax / 2).toFixed(1)}h`,
        goalAxisLabel: `${targetStudy.toFixed(1)}h`,
        bottomAxisLabel: '0h',
        showTopAxisLabel: targetStudy / studyMax <= 0.86,
        goalLabel: `Goal: ${targetStudy.toFixed(1)}h`,
        summaryPill: studyAvg ? `${studyAvg}h avg · ${loggedStudy.length}d` : 'No logs',
        title: 'Study hours',
        getValue: (d: ChartDayItem) => d.studyHours,
        getLabel: (d: ChartDayItem) => (d.studyHours > 0 ? `${d.studyHours.toFixed(1)}h` : ''),
        getA11yValue: (d: ChartDayItem) =>
          d.studyHours > 0 ? `${d.studyHours.toFixed(1)} hours` : 'no study logged',
      },
      wake: {
        color: theme.isDark ? PrimitiveTokens.color.amber[400] : PrimitiveTokens.color.amber[600],
        gradient: (theme.isDark
          ? [PrimitiveTokens.color.amber[400], 'rgba(251, 191, 36, 0.52)']
          : [PrimitiveTokens.color.amber[600], PrimitiveTokens.color.amber[500]]) as [string, string],
        labelColor: theme.isDark
          ? PrimitiveTokens.color.amber[400]
          : PrimitiveTokens.color.amber[700],
        pillBg: theme.isDark ? 'rgba(251, 191, 36, 0.14)' : PrimitiveTokens.color.neutral[0],
        pillBorder: theme.isDark
          ? 'rgba(251, 191, 36, 0.34)'
          : PrimitiveTokens.color.amber[200],
        max: 35,
        goal: 30,
        topAxisLabel: '',
        midAxisLabel: '',
        goalAxisLabel: 'Goal',
        bottomAxisLabel: '0',
        showTopAxisLabel: false,
        goalLabel: `Goal: ${targetWakeFormatted} (30 pts)`,
        summaryPill:
          loggedWake.length > 0 ? `${wakeOnTime}/${loggedWake.length} on time` : 'No logs',
        title: 'Wake-up time',
        getValue: (d: ChartDayItem) => d.wakePts,
        getLabel: (d: ChartDayItem) => {
          if (!d.wakeUpTime) return '';
          const formatted = formatTime12hr(d.wakeUpTime);
          return isSmallPhone
            ? formatted.replace(' AM', 'a').replace(' PM', 'p')
            : formatted;
        },
        getA11yValue: (d: ChartDayItem) =>
          d.wakeUpTime
            ? `${formatTime12hr(d.wakeUpTime)}, ${d.wakePts} points`
            : 'no wake-up logged',
      },
      score: {
        color: theme.colors.success,
        gradient: (theme.isDark
          ? [theme.colors.success, 'rgba(91, 219, 139, 0.52)']
          : [PrimitiveTokens.color.fern[600], PrimitiveTokens.color.fern[500]]) as [
          string,
          string,
        ],
        labelColor: theme.isDark ? theme.colors.success : PrimitiveTokens.color.fern[600],
        pillBg: theme.isDark ? 'rgba(91, 219, 139, 0.14)' : PrimitiveTokens.color.neutral[0],
        pillBorder: theme.isDark ? 'rgba(91, 219, 139, 0.34)' : PrimitiveTokens.color.fern[200],
        max: 100,
        goal: 60,
        topAxisLabel: '100',
        midAxisLabel: '50',
        goalAxisLabel: '60',
        bottomAxisLabel: '0',
        showTopAxisLabel: true,
        goalLabel: 'Streak line: score 60',
        summaryPill:
          scoreAvg !== null ? `${scoreAvg} avg · ${loggedScores.length}d` : 'No logs',
        title: 'Daily score',
        getValue: (d: ChartDayItem) => d.score,
        getLabel: (d: ChartDayItem) => (d.score > 0 ? `${d.score}` : ''),
        getA11yValue: (d: ChartDayItem) =>
          d.score > 0 ? `${d.score} out of 100` : 'no score logged',
      },
    };
  }, [days, isSmallPhone, targetWater, targetStudy, targetWakeFormatted, theme]);

  const currentConfig = metricConfigs[selectedMetric];
  const goalRatio = Math.max(0, Math.min(1, currentConfig.goal / currentConfig.max));
  const goalTopY = Math.round(plotHeight * (1 - goalRatio));
  const midGridY = Math.round(plotHeight / 2);
  const clampedGoalLabelTop = Math.max(
    currentConfig.showTopAxisLabel ? 14 : 0,
    Math.min(plotHeight - 16, goalTopY - 6)
  );
  const showMidAxisLabel =
    Boolean(currentConfig.midAxisLabel) &&
    Math.abs(clampedGoalLabelTop - (midGridY - 6)) >= 16;

  const gridLineColor = theme.isDark
    ? 'rgba(207, 227, 214, 0.10)'
    : 'rgba(11, 61, 46, 0.08)';
  const baselineColor = theme.isDark
    ? 'rgba(207, 227, 214, 0.22)'
    : 'rgba(11, 61, 46, 0.18)';
  const goalStrokeColor = theme.isDark
    ? 'rgba(207, 227, 214, 0.42)'
    : 'rgba(11, 61, 46, 0.28)';

  const barWidth = isTablet ? 34 : isVeryNarrow ? 18 : isSmallPhone ? 21 : 26;
  const yAxisWidth = isTablet ? 42 : isSmallPhone ? 32 : 36;

  const handlePlotLayout = (e: LayoutChangeEvent) => {
    const nextWidth = Math.round(e.nativeEvent.layout.width);
    if (nextWidth > 0 && nextWidth !== plotWidth) {
      setPlotWidth(nextWidth);
    }
  };

  return (
    <Card
      shadow="none"
      padding={isTablet ? 20 : isSmallPhone ? 14 : PrimitiveTokens.space[4]}
      radius={20}
      style={[styles.card, { borderColor: theme.colors.border }]}>
      {/* Section Header + Real Period Summary */}
      <View style={styles.chartHeaderRow}>
        <Text
          style={[styles.metricHeading, { color: theme.colors.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}>
          {currentConfig.title}
        </Text>
        <View
          style={[
            styles.summaryBadge,
            {
              backgroundColor: theme.isDark
                ? 'rgba(255, 255, 255, 0.05)'
                : theme.colors.surfaceAlt,
            },
          ]}>
          <Text style={[styles.summaryBadgeText, styles.tabular, { color: theme.colors.textSecondary }]}>
            {currentConfig.summaryPill}
          </Text>
        </View>
      </View>

      {/* Unified Segmented Metric Track */}
      <View
        style={[
          styles.metricSegTrack,
          {
            backgroundColor: theme.isDark
              ? 'rgba(255, 255, 255, 0.04)'
              : theme.colors.surfaceAlt,
            borderColor: theme.colors.borderSubtle,
          },
        ]}>
        {(['water', 'study', 'wake', 'score'] as MetricType[]).map((m) => {
          const isActive = selectedMetric === m;
          const cfg = metricConfigs[m];
          return (
            <Pressable
              key={m}
              onPress={() => onSelectMetric(m)}
              hitSlop={{ top: 8, bottom: 8, left: 2, right: 2 }}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`${METRIC_LABELS[m]} metric`}
              style={({ pressed }) => [
                styles.metricPill,
                {
                  backgroundColor: isActive ? cfg.pillBg : 'transparent',
                  borderColor: isActive ? cfg.pillBorder : 'transparent',
                },
                pressed && { opacity: 0.78 },
              ]}>
              <View style={styles.metricPillInner}>
                {isActive && !isSmallPhone ? (
                  <View style={[styles.segDot, { backgroundColor: cfg.color }]} />
                ) : null}
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.72}
                  maxFontSizeMultiplier={1.15}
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

      {/* Proper Bar Graph with Y-Axis, Gridlines, Goal Line & Anchored Gradient Bars */}
      <View style={styles.graphRow}>
        {/* Y-Axis Scale Column aligned strictly to plotHeight */}
        <View style={[styles.yAxisCol, { width: yAxisWidth, height: plotHeight }]}>
          {currentConfig.showTopAxisLabel ? (
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.15}
              style={[styles.yAxisLabel, styles.tabular, { color: theme.colors.textMuted, top: -6 }]}>
              {currentConfig.topAxisLabel}
            </Text>
          ) : null}

          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            maxFontSizeMultiplier={1.15}
            style={[
              styles.yAxisGoalLabel,
              styles.tabular,
              { color: currentConfig.labelColor, top: clampedGoalLabelTop },
            ]}>
            {currentConfig.goalAxisLabel}
          </Text>

          {showMidAxisLabel ? (
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.15}
              style={[
                styles.yAxisLabel,
                styles.tabular,
                { color: theme.colors.textMuted, top: midGridY - 6 },
              ]}>
              {currentConfig.midAxisLabel}
            </Text>
          ) : null}

          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.15}
            style={[styles.yAxisLabel, styles.tabular, { color: theme.colors.textMuted, bottom: -6 }]}>
            {currentConfig.bottomAxisLabel}
          </Text>
        </View>

        {/* Plot Canvas + Touchable Day Bar Columns */}
        <View
          style={[
            styles.plotAreaWrap,
            { height: BAR_HEADROOM + plotHeight + X_AXIS_LABEL_HEIGHT },
          ]}
          onLayout={handlePlotLayout}>
          {/* Background Gridlines, Goal Threshold Line & X-Axis Baseline */}
          <View pointerEvents="none" style={[styles.gridOverlay, { height: plotHeight }]}>
            <View style={[styles.gridHairline, { top: 0, backgroundColor: gridLineColor }]} />
            <View style={[styles.gridHairline, { top: midGridY, backgroundColor: gridLineColor }]} />
            {plotWidth > 0 ? (
              <View style={[styles.goalLineRow, { top: goalTopY - 1 }]}>
                <Svg width={plotWidth} height={2}>
                  <Line
                    x1="0"
                    y1="1"
                    x2={plotWidth}
                    y2="1"
                    stroke={goalStrokeColor}
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />
                </Svg>
              </View>
            ) : null}
            <View style={[styles.baselineRule, { bottom: 0, backgroundColor: baselineColor }]} />
          </View>

          {/* 7 Interactive Day Columns */}
          {days.map((d) => {
            const val = currentConfig.getValue(d);
            const hasValue = selectedMetric === 'wake' ? Boolean(d.wakeUpTime) : val > 0;
            const metGoal = selectedMetric === 'wake' ? Boolean(d.wakeUpTime) && val >= currentConfig.goal : val >= currentConfig.goal;
            const ratio = Math.max(0, Math.min(1, val / currentConfig.max));
            const barHeight = hasValue ? Math.max(10, Math.round(ratio * plotHeight)) : 0;

            return (
              <Pressable
                key={d.dateStr}
                onPress={() => onSelectDay(d)}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                accessibilityRole="button"
                accessibilityLabel={`${d.dayName} ${d.dayNumber}: ${currentConfig.getA11yValue(d)}`}
                accessibilityHint="Opens day breakdown details"
                style={({ pressed }) => [styles.colBtn, pressed && { opacity: 0.78 }]}>
                {/* Plot Stack: Headroom Value + Bar */}
                <View style={[styles.barStage, { height: BAR_HEADROOM + plotHeight }]}>
                  {hasValue ? (
                    <View
                      style={[
                        styles.valueChip,
                        {
                          backgroundColor: theme.colors.surface,
                          paddingHorizontal: isSmallPhone ? 2 : 4,
                        },
                      ]}>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.58}
                        maxFontSizeMultiplier={1.15}
                        style={[
                          styles.floatingValueLabel,
                          styles.tabular,
                          {
                            color: d.isToday
                              ? currentConfig.labelColor
                              : theme.colors.textSecondary,
                            fontFamily: d.isToday
                              ? PrimitiveTokens.font.family.extrabold
                              : PrimitiveTokens.font.family.bold,
                          },
                        ]}>
                        {currentConfig.getLabel(d)}
                      </Text>
                    </View>
                  ) : null}

                  {hasValue ? (
                    <View
                      style={[
                        styles.barContainer,
                        {
                          width: barWidth,
                          height: barHeight,
                          opacity: metGoal ? 1 : 0.85,
                        },
                      ]}>
                      <LinearGradient
                        colors={currentConfig.gradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 0, y: 1 }}
                        style={styles.barGradient}
                      />
                      {metGoal ? (
                        <View
                          style={[
                            styles.goalCapLine,
                            { backgroundColor: currentConfig.color },
                          ]}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </View>

                {/* X-Axis Day + Date Labels */}
                <View style={styles.colDayRow}>
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.15}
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
                    maxFontSizeMultiplier={1.15}
                    style={[
                      styles.colDateNumber,
                      styles.tabular,
                      {
                        color: d.isToday
                          ? currentConfig.labelColor
                          : theme.colors.textMuted,
                      },
                    ]}>
                    {d.dayNumber}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Footer Legend */}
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PrimitiveTokens.space[2],
    marginBottom: PrimitiveTokens.space['2_5'],
    paddingHorizontal: 2,
  },
  metricHeading: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  summaryBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: PrimitiveTokens.radius.full,
  },
  summaryBadgeText: {
    fontSize: 11.5,
    fontFamily: PrimitiveTokens.font.family.semibold,
  },
  metricSegTrack: {
    flexDirection: 'row',
    gap: 4,
    padding: 3,
    borderRadius: PrimitiveTokens.radius.full,
    borderWidth: 1,
    marginBottom: PrimitiveTokens.space[3],
  },
  metricPill: {
    flex: 1,
    minHeight: 34,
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
  graphRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 2,
  },
  yAxisCol: {
    position: 'relative',
    marginTop: BAR_HEADROOM,
    marginBottom: X_AXIS_LABEL_HEIGHT,
    paddingRight: 6,
    alignItems: 'flex-end',
  },
  yAxisLabel: {
    position: 'absolute',
    right: 6,
    fontSize: 10,
    lineHeight: 12,
    fontFamily: PrimitiveTokens.font.family.medium,
  },
  yAxisGoalLabel: {
    position: 'absolute',
    right: 6,
    fontSize: 10,
    lineHeight: 12,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  plotAreaWrap: {
    flex: 1,
    position: 'relative',
    flexDirection: 'row',
  },
  gridOverlay: {
    position: 'absolute',
    top: BAR_HEADROOM,
    left: 0,
    right: 0,
    zIndex: 1,
  },
  gridHairline: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  goalLineRow: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  baselineRule: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
  },
  colBtn: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
    zIndex: 2,
    paddingHorizontal: 1,
  },
  barStage: {
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 3,
  },
  valueChip: {
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 5,
  },
  floatingValueLabel: {
    fontSize: 10,
    lineHeight: 13,
    textAlign: 'center',
    includeFontPadding: false,
  },
  barContainer: {
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    overflow: 'hidden',
    position: 'relative',
  },
  barGradient: {
    flex: 1,
  },
  goalCapLine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2.5,
  },
  colDayRow: {
    height: X_AXIS_LABEL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
  },
  colDayText: {
    fontSize: 11,
    lineHeight: 14,
  },
  colDateNumber: {
    fontSize: 10,
    lineHeight: 13,
    fontFamily: PrimitiveTokens.font.family.medium,
    marginTop: 1,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PrimitiveTokens.space[2],
    marginTop: PrimitiveTokens.space[3],
    paddingTop: PrimitiveTokens.space['2_5'],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(152, 176, 163, 0.18)',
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
    marginTop: PrimitiveTokens.space[2],
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
