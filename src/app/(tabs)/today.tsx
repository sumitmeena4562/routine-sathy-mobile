import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { ScaledText as Text } from '@/components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';

import {
  AlarmCard,
  AlarmSetupModal,
  AmbientAtmosphere,
  Badge,
  CircadianCelebrationBurst,
  HabitCheckControl,
  IconButton,
  LoadingState,
  Toast,
} from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import {
  PrimitiveTokens,
  SemanticLightTokens,
  TypographyScale,
} from '@/theme/tokens.generated';
import { cleanHabitName, getHabitBrandMeta } from '@/constants/habits';
import { formatTime12hr as formatWakeTimeDisplay } from '@/utils/dateTime';
import { triggerHaptic } from '@/utils/haptics';
import { WakePickerModal } from '@/features/today/WakePickerModal';
import { HeroScoreCard } from '@/features/today/HeroScoreCard';
import { GoalProgressCard } from '@/features/today/GoalProgressCard';
import { useTodayRoutine } from '@/features/today/useTodayRoutine';

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatDisplayDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = y && m && d ? new Date(y, m - 1, d) : new Date();
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

export default function TodayScreen() {
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const isSmallPhone = windowWidth < 360;
  const isCompact = windowHeight < 720 || windowWidth < 380;
  const isTablet = windowWidth >= 768;
  const isLargeTablet = windowWidth >= 1024;
  const containerMaxWidth = isLargeTablet ? 640 : isTablet ? 560 : 460;
  const horizontalPadding = isTablet ? 32 : isSmallPhone ? 12 : isCompact ? 16 : 20;

  const {
    user,
    activeDate,
    routine,
    goals,
    loading,
    refreshing,
    toast,
    setToast,
    onRefresh,
    breakdown,
    sortedActivities,
    totalHabits,
    completedHabits,
    handleQuickAddWater,
    handleQuickAddStudy,
    handleLogWakeUp,
    handleResetWakeUp,
    handleToggleHabit,
  } = useTodayRoutine();

  const [showCelebration, setShowCelebration] = useState(false);
  const [showAlarmModal, setShowAlarmModal] = useState(false);
  const [wakeModalVisible, setWakeModalVisible] = useState(false);
  const prevScoreRef = useRef<number | null>(null);

  const openWakePicker = useCallback(() => {
    triggerHaptic('light');
    setWakeModalVisible(true);
  }, []);

  const formattedDate = formatDisplayDate(activeDate);
  const firstName = user?.name ? user.name.split(' ')[0] : 'there';
  const greeting = getTimeGreeting();

  const wakeGoalMet = Boolean(routine?.wakeUpTime && breakdown.wakePts >= 30);
  const waterGoalMet = (routine?.waterIntake ?? 0) >= breakdown.targetWater;
  const studyGoalMet = (routine?.studyHours ?? 0) >= breakdown.targetStudy;
  const completedGoalsCount =
    (wakeGoalMet ? 1 : 0) + (waterGoalMet ? 1 : 0) + (studyGoalMet ? 1 : 0);

  const score = breakdown.totalScore;
  const isScorePerfect = score >= 100;

  let wakeLateLabel: string | null = null;
  if (routine?.wakeUpTime && !wakeGoalMet) {
    const [wh, wm] = routine.wakeUpTime.split(':').map(Number);
    const [th, tm] = (breakdown.targetWakeUp || '06:00').split(':').map(Number);
    const diff = (wh || 0) * 60 + (wm || 0) - ((th || 0) * 60 + (tm || 0));
    if (diff > 0) {
      const h = Math.floor(diff / 60);
      const m = diff % 60;
      wakeLateLabel = `${h > 0 ? `${h}h ` : ''}${m > 0 || h === 0 ? `${m}m ` : ''}late`.trim();
    }
  }

  useEffect(() => {
    if (prevScoreRef.current !== null && prevScoreRef.current < 100 && score >= 100) {
      setShowCelebration(true);
    }
    if (!loading) {
      prevScoreRef.current = score;
    }
  }, [score, loading]);

  const handleReplayCelebration = useCallback(() => {
    if (!isScorePerfect) return;
    triggerHaptic('success');
    setShowCelebration(false);
    setTimeout(() => {
      setShowCelebration(true);
    }, 40);
  }, [isScorePerfect]);

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AmbientAtmosphere />

      <CircadianCelebrationBurst
        visible={showCelebration}
        onComplete={() => setShowCelebration(false)}
      />

      {toast && (
        <Toast
          visible={toast.visible}
          type={toast.type}
          message={toast.message}
          onDismiss={() => setToast(null)}
        />
      )}

      <WakePickerModal
        visible={wakeModalVisible}
        onClose={() => setWakeModalVisible(false)}
        onSave={(time) => handleLogWakeUp(time)}
        onReset={handleResetWakeUp}
        currentWakeUpTime={routine?.wakeUpTime}
        targetWakeUp={goals?.targetWakeUp || '06:00'}
      />

      {/* Screen Header */}
      <View
        style={[
          styles.headerBar,
          {
            backgroundColor: theme.colors.background,
            paddingTop: insets.top + (Platform.OS === 'android' ? 12 : 8),
            paddingLeft: insets.left + horizontalPadding,
            paddingRight: insets.right + horizontalPadding,
          },
        ]}>
        <View style={[styles.headerBarInner, { maxWidth: containerMaxWidth }]}>
          <View style={styles.headerTitleCol}>
            <Text
              style={[
                styles.dateSub,
                {
                  color: theme.isDark
                    ? theme.colors.success
                    : PrimitiveTokens.color.forest[600],
                },
              ]}>
              {formattedDate.toUpperCase()}
            </Text>
            <Text
              style={[
                styles.title,
                {
                  color: theme.colors.text,
                  fontSize: isTablet ? 28 : isSmallPhone ? 22 : 24,
                  lineHeight: isTablet ? 34 : isSmallPhone ? 28 : 30,
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit>
              {greeting}, {firstName}
            </Text>
          </View>

          <IconButton
            onPress={() => router.push('/(tabs)/profile')}
            variant="outline"
            size="md"
            shape="circle"
            accessibilityLabel="Settings"
            style={{
              width: 44,
              height: 44,
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            }}
            icon={<Ionicons name="settings-outline" size={20} color={theme.colors.text} />}
          />
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.colors.success}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          {
            maxWidth: containerMaxWidth,
            paddingBottom: Math.max(insets.bottom + 128, 144),
            paddingLeft: insets.left + horizontalPadding,
            paddingRight: insets.right + horizontalPadding,
          },
        ]}>
        {loading ? (
          <LoadingState message="Aligning today's rhythm..." />
        ) : (
          <View style={styles.dashboard}>
            {/* 1. Today's 100 Score Hero Card */}
            <HeroScoreCard
              score={score}
              wakePts={breakdown.wakePts}
              waterPts={breakdown.waterPts}
              studyPts={breakdown.studyPts}
              wakeMissed={Boolean(routine?.wakeUpTime && breakdown.wakePts === 0)}
              isScorePerfect={isScorePerfect}
              onReplayCelebration={handleReplayCelebration}
            />

            {/* 2. Interactive Daily Goals (Wake-up, Water, Study & Focus) */}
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
                          pressed && { opacity: 0.8 },
                        ]}>
                        <Ionicons
                          name="sunny"
                          size={13}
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
                            borderColor: theme.colors.borderSubtle,
                          },
                          pressed && { opacity: 0.75 },
                        ]}>
                        <Ionicons
                          name="time-outline"
                          size={14}
                          color={theme.colors.textSecondary}
                        />
                      </Pressable>
                    </View>
                  )}
                </View>

                <View style={[styles.anchorDivider, { backgroundColor: theme.colors.borderSubtle }]} />

                <AlarmCard onOpenSettings={() => setShowAlarmModal(true)} embedded />
              </View>

              {/* Anchor B: Water Intake */}
              <GoalProgressCard
                title="Water"
                valueLabel={`${Number((routine?.waterIntake ?? 0).toFixed(2))} L`}
                targetLabel={`Target ${breakdown.targetWater} L`}
                pts={breakdown.waterPts}
                maxPts={30}
                progress={
                  breakdown.targetWater > 0
                    ? (routine?.waterIntake ?? 0) / breakdown.targetWater
                    : 0
                }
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
                canDecrement={(routine?.waterIntake ?? 0) > 0}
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
                valueLabel={(() => {
                  const totalMins = Math.round((routine?.studyHours ?? 0) * 60);
                  const hrs = Math.floor(totalMins / 60);
                  const mins = totalMins % 60;
                  return `${hrs > 0 ? `${hrs}h ` : ''}${mins > 0 || hrs === 0 ? `${mins}m` : ''}`.trim();
                })()}
                targetLabel={`Target ${breakdown.targetStudy} h`}
                pts={breakdown.studyPts}
                maxPts={40}
                progress={
                  breakdown.targetStudy > 0
                    ? (routine?.studyHours ?? 0) / breakdown.targetStudy
                    : 0
                }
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
                canDecrement={(routine?.studyHours ?? 0) > 0}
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

            {/* 3. Habits (Bonus) Section */}
            <View style={styles.sectionHeadingRow}>
              <View style={styles.habitsHeadingLeft}>
                <Text style={[styles.sectionHeading, { color: theme.colors.textSecondary }]}>
                  HABITS (BONUS)
                </Text>
                <Pressable
                  onPress={() => router.push('/add-routine')}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Manage Habits"
                  style={({ pressed }) => [
                    styles.manageHabitsPill,
                    {
                      backgroundColor: theme.colors.surfaceAlt,
                      borderColor: theme.colors.borderSubtle,
                    },
                    pressed && { opacity: 0.7 },
                  ]}>
                  <Ionicons name="create-outline" size={11} color={theme.colors.textSecondary} />
                  <Text style={[styles.manageHabitsText, { color: theme.colors.textSecondary }]}>
                    Manage
                  </Text>
                </Pressable>
              </View>
              <Text
                style={[
                  styles.sectionCountText,
                  {
                    color: completedHabits > 0 ? theme.colors.success : theme.colors.textMuted,
                  },
                ]}>
                {completedHabits} of {totalHabits} completed
              </Text>
            </View>

            <View
              style={[
                styles.habitsGroupCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}>
              {sortedActivities.length > 0 ? (
                sortedActivities.map((act, index) => {
                  const isDone = Boolean(act.value);
                  const isLast = index === sortedActivities.length - 1;
                  const displayName = cleanHabitName(act.name);
                  const meta = getHabitBrandMeta(act.name, theme.isDark);

                  return (
                    <React.Fragment key={act.activityId}>
                      <Pressable
                        onPress={() => handleToggleHabit(act.activityId, isDone)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: isDone }}
                        accessibilityLabel={`${displayName}, ${isDone ? 'completed' : 'incomplete'}`}
                        style={({ pressed }) => [
                          styles.habitRow,
                          pressed && { opacity: 0.75 },
                        ]}>
                        <View style={styles.habitLeft}>
                          <View
                            style={[
                              styles.habitIconCircle,
                              { backgroundColor: meta.tileBg },
                            ]}>
                            <Ionicons name={meta.icon} size={18} color={meta.iconColor} />
                          </View>

                          <Text
                            style={[
                              styles.habitName,
                              {
                                color: isDone ? theme.colors.textSecondary : theme.colors.text,
                                textDecorationLine: isDone ? 'line-through' : 'none',
                              },
                            ]}
                            numberOfLines={1}>
                            {displayName}
                          </Text>
                        </View>

                        <View pointerEvents="none">
                          <HabitCheckControl
                            completed={isDone}
                            onToggle={() => {}}
                            size={32}
                          />
                        </View>
                      </Pressable>

                      {!isLast && (
                        <View
                          style={[
                            styles.divider,
                            { backgroundColor: theme.colors.borderSubtle },
                          ]}
                        />
                      )}
                    </React.Fragment>
                  );
                })
              ) : (
                <View style={styles.noHabitsBox}>
                  <Text style={[styles.noHabitsText, { color: theme.colors.textSecondary }]}>
                    No habits planned for today. Tap Manage to customize.
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}
      </ScrollView>

      <AlarmSetupModal
        visible={showAlarmModal}
        onClose={() => setShowAlarmModal(false)}
        targetWakeUp={goals?.targetWakeUp || '06:00'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  headerBar: {
    zIndex: 10,
    paddingBottom: PrimitiveTokens.space[2],
  },
  headerBarInner: {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitleCol: {
    flex: 1,
    paddingRight: PrimitiveTokens.space[3],
  },
  dateSub: {
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.bold,
    lineHeight: 16,
    letterSpacing: 1.0,
    textTransform: 'uppercase',
  },
  title: {
    fontFamily: PrimitiveTokens.font.family.extrabold,
    letterSpacing: -0.5,
    marginTop: PrimitiveTokens.space['0_5'],
  },
  scrollContent: {
    width: '100%',
    alignSelf: 'center',
    paddingTop: PrimitiveTokens.space[2],
  },
  dashboard: {
    width: '100%',
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: PrimitiveTokens.space[5],
    marginBottom: PrimitiveTokens.space['2_5'],
    paddingHorizontal: PrimitiveTokens.space[1],
  },
  habitsHeadingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[2],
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
  sectionCountText: {
    fontSize: 13,
    fontFamily: PrimitiveTokens.font.family.semibold,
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
    gap: PrimitiveTokens.space['1_5'],
  },
  wakeAwakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: PrimitiveTokens.space['2_5'],
    paddingVertical: PrimitiveTokens.space['1_5'],
    borderRadius: PrimitiveTokens.radius.full,
    gap: 4,
  },
  wakeAwakeBtnText: {
    fontSize: TypographyScale.captionSm.fontSize,
    fontFamily: TypographyScale.captionSm.fontFamily,
    fontWeight: '800',
  },
  wakeCustomBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manageHabitsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: PrimitiveTokens.space[2],
    paddingVertical: 3,
    borderRadius: PrimitiveTokens.radius.full,
    borderWidth: 1,
  },
  manageHabitsText: {
    fontSize: 11,
    fontWeight: '600',
  },
  habitsGroupCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: PrimitiveTokens.space[4],
    paddingVertical: PrimitiveTokens.space[1],
  },
  habitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 64,
    paddingVertical: PrimitiveTokens.space[2],
    gap: PrimitiveTokens.space[3],
  },
  habitLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[3],
  },
  habitIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  habitName: {
    fontSize: 16,
    fontFamily: PrimitiveTokens.font.family.semibold,
    lineHeight: 22,
    includeFontPadding: false,
  },
  divider: {
    height: 1,
  },
  noHabitsBox: {
    paddingVertical: PrimitiveTokens.space[5],
    alignItems: 'center',
  },
  noHabitsText: {
    fontSize: TypographyScale.bodySm.fontSize,
    textAlign: 'center',
  },
});
