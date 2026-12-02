import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AlarmCard, Badge } from '@/components/ui';
import { ScaledText as Text } from '@/components/ui/Text';
import { GoalProgressCard } from '@/features/today/GoalProgressCard';
import type { calcScoreBreakdown } from '@/features/today/scoreFormula';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens, SemanticLightTokens } from '@/theme/tokens.generated';
import type { RoutineData } from '@/types/routine';
import { formatTime12hr as formatWakeTimeDisplay } from '@/utils/dateTime';

export interface DailyGoalsSectionProps {
  theme: ReturnType<typeof useTheme>;
  routine: RoutineData | null;
  breakdown: ReturnType<typeof calcScoreBreakdown>;
  completedGoalsCount: number;
  wakeGoalMet: boolean;
  wakeLateLabel: string | null;
  openWakePicker: () => void;
  handleLogWakeUp: (time?: string) => void;
  handleQuickAddWater: (delta: number) => void;
  handleQuickAddStudy: (delta: number) => void;
  onAlarmSettings: () => void;
}

function formatStudyValueLabel(studyHours: number): string {
  const totalMins = Math.round(studyHours * 60);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hrs > 0 ? `${hrs}h ` : ''}${mins > 0 || hrs === 0 ? `${mins}m` : ''}`.trim();
}

export function DailyGoalsSection({
  theme,
  routine,
  breakdown,
  completedGoalsCount,
  wakeGoalMet,
  wakeLateLabel,
  openWakePicker,
  handleLogWakeUp,
  handleQuickAddWater,
  handleQuickAddStudy,
  onAlarmSettings,
}: DailyGoalsSectionProps) {
  const waterIntake = routine?.waterIntake ?? 0;
  const studyHours = routine?.studyHours ?? 0;

  return (
    <>
      <View style={styles.sectionHeadingRow}>
        <Text style={[styles.sectionHeading, { color: theme.colors.textSecondary }]}>
          DAILY GOALS
        </Text>
        <Text style={[styles.sectionHint, { color: theme.colors.textMuted }]}>
          {completedGoalsCount} of 3 done
        </Text>
      </View>

      <View style={styles.anchorsGroup}>
        {/* Anchor A: Wake-up with Integrated Circadian Alarm */}
        <View
          style={[
            styles.anchorCardCol,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}>
          <View style={styles.anchorMainRow}>
            <Pressable
              onPress={openWakePicker}
              accessibilityRole="button"
              accessibilityLabel="Tap to set or edit wake-up time"
              style={({ pressed }) => [styles.anchorLeft, pressed && { opacity: 0.8 }]}>
              <View
                style={[
                  styles.anchorIconTile,
                  {
                    backgroundColor: theme.isDark
                      ? theme.colors.surfaceAlt
                      : SemanticLightTokens.color.bg.tileAmber,
                  },
                ]}>
                <Ionicons
                  name="sunny"
                  size={20}
                  color={
                    theme.isDark
                      ? PrimitiveTokens.color.amber[400]
                      : PrimitiveTokens.color.amber[700]
                  }
                />
              </View>
              <View style={styles.anchorDetails}>
                <Text
                  style={[styles.anchorTitle, { color: theme.colors.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}>
                  Wake-up
                  {routine?.wakeUpTime ? (
                    <Text style={[styles.anchorValueText, { color: theme.colors.text }]}>
                      {'  '}
                      {formatWakeTimeDisplay(routine.wakeUpTime)}
                    </Text>
                  ) : null}
                </Text>
                <Text style={[styles.anchorMeta, { color: theme.colors.textSecondary }]}>
                  Target {formatWakeTimeDisplay(breakdown.targetWakeUp)}
                </Text>
              </View>
            </Pressable>

            {routine?.wakeUpTime ? (
              <Pressable
                onPress={openWakePicker}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Wake-up logged at ${formatWakeTimeDisplay(routine.wakeUpTime)}, tap to change`}
                style={({ pressed }) => [pressed && { opacity: 0.75 }]}>
                <Badge
                  label={wakeGoalMet ? 'On time ✓' : wakeLateLabel || 'Edit'}
                  variant={wakeGoalMet ? 'success' : 'error'}
                  size="sm"
                />
              </Pressable>
            ) : (
              <View style={styles.wakeActionRow}>
                <Pressable
                  onPress={() => handleLogWakeUp()}
                  accessibilityRole="button"
                  accessibilityLabel="Log awake now"
                  style={({ pressed }) => [
                    styles.wakeAwakeBtn,
                    {
                      backgroundColor: theme.isDark
                        ? PrimitiveTokens.color.amber[400]
                        : PrimitiveTokens.color.amber[500],
                    },
                    pressed && { opacity: 0.85 },
                  ]}>
                  <Ionicons
                    name="sunny"
                    size={15}
                    color={PrimitiveTokens.color.neutral[950]}
                  />
                  <Text
                    style={[
                      styles.wakeAwakeBtnText,
                      { color: PrimitiveTokens.color.neutral[950] },
                    ]}>
                    {"I'm Awake"}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={openWakePicker}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Set custom wake-up time"
                  style={({ pressed }) => [
                    styles.wakeCustomBtn,
                    {
                      backgroundColor: theme.colors.surfaceAlt,
                      borderColor: theme.colors.border,
                    },
                    pressed && { opacity: 0.75 },
                  ]}>
                  <Ionicons name="time-outline" size={17} color={theme.colors.text} />
                </Pressable>
              </View>
            )}
          </View>

          <View style={[styles.anchorDivider, { backgroundColor: theme.colors.borderSubtle }]} />

          <AlarmCard onOpenSettings={onAlarmSettings} embedded />
        </View>

        {/* Anchor B: Water Intake */}
        <GoalProgressCard
          title="Water"
          valueLabel={`${Number(waterIntake.toFixed(2))} L`}
          targetLabel={`Target ${breakdown.targetWater} L`}
          pts={breakdown.waterPts}
          maxPts={30}
          progress={breakdown.targetWater > 0 ? waterIntake / breakdown.targetWater : 0}
          iconName="water"
          iconColor={
            theme.isDark ? PrimitiveTokens.color.sky[400] : PrimitiveTokens.color.sky[600]
          }
          iconBg={
            theme.isDark
              ? theme.colors.surfaceAlt
              : SemanticLightTokens.color.bg.tileSky
          }
          barColor={
            theme.isDark ? PrimitiveTokens.color.sky[400] : PrimitiveTokens.color.sky[500]
          }
          canDecrement={waterIntake > 0}
          onDecrement={() => handleQuickAddWater(-0.25)}
          decrementLabel="Decrease 250ml water"
          actions={[
            {
              label: '+250 ml',
              accessibilityLabel: 'Add 250ml water',
              onPress: () => handleQuickAddWater(0.25),
            },
            {
              label: '+500 ml',
              accessibilityLabel: 'Add 500ml water',
              onPress: () => handleQuickAddWater(0.5),
            },
          ]}
        />

        {/* Anchor C: Study & Focus */}
        <GoalProgressCard
          title="Study & Focus"
          valueLabel={formatStudyValueLabel(studyHours)}
          targetLabel={`Target ${breakdown.targetStudy} h`}
          pts={breakdown.studyPts}
          maxPts={40}
          progress={breakdown.targetStudy > 0 ? studyHours / breakdown.targetStudy : 0}
          iconName="book"
          iconColor={
            theme.isDark
              ? PrimitiveTokens.color.fern[300]
              : PrimitiveTokens.color.indigo[600]
          }
          iconBg={
            theme.isDark
              ? theme.colors.surfaceAlt
              : SemanticLightTokens.color.bg.tileIndigo
          }
          barColor={theme.colors.success}
          canDecrement={studyHours > 0}
          onDecrement={() => handleQuickAddStudy(-0.5)}
          decrementLabel="Decrease 30 minutes study"
          actions={[
            {
              label: '+30 min',
              accessibilityLabel: 'Add 30 minutes study',
              onPress: () => handleQuickAddStudy(0.5),
            },
            {
              label: '+1 hr',
              accessibilityLabel: 'Add 1 hour study',
              onPress: () => handleQuickAddStudy(1.0),
            },
          ]}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: PrimitiveTokens.space[5],
    marginBottom: PrimitiveTokens.space['2_5'],
    paddingHorizontal: PrimitiveTokens.space[1],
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
  anchorsGroup: {
    gap: PrimitiveTokens.space[3],
  },
  anchorCardCol: {
    borderRadius: 20,
    borderWidth: 1,
    padding: PrimitiveTokens.space[4],
  },
  anchorMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PrimitiveTokens.space[3],
  },
  anchorLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[3],
  },
  anchorIconTile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  anchorDetails: {
    flex: 1,
    minWidth: 0,
  },
  anchorTitle: {
    fontSize: 16,
    fontFamily: PrimitiveTokens.font.family.bold,
    lineHeight: 22,
    includeFontPadding: false,
  },
  anchorValueText: {
    fontSize: 16,
    fontFamily: PrimitiveTokens.font.family.extrabold,
    lineHeight: 22,
    letterSpacing: -0.2,
    includeFontPadding: false,
  },
  anchorMeta: {
    fontSize: 13,
    fontFamily: PrimitiveTokens.font.family.medium,
    lineHeight: 18,
    marginTop: 2,
  },
  anchorDivider: {
    height: 1,
    marginVertical: PrimitiveTokens.space['3_5'],
  },
  wakeActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[2],
    flexShrink: 0,
  },
  wakeAwakeBtn: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: PrimitiveTokens.space[3],
    borderRadius: PrimitiveTokens.radius.full,
    gap: 5,
  },
  wakeAwakeBtnText: {
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.bold,
    includeFontPadding: false,
  },
  wakeCustomBtn: {
    width: 34,
    height: 34,
    borderRadius: PrimitiveTokens.radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
