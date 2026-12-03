import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import {
  AlarmSetupModal,
  AmbientAtmosphere,
  CircadianCelebrationBurst,
  Toast,
} from '@/components/ui';
import { TodayHeader } from '@/features/today/components/TodayHeader';
import { TodaySkeleton } from '@/features/today/components/TodaySkeleton';
import { DailyGoalsSection } from '@/features/today/components/DailyGoalsSection';
import { HabitsSection } from '@/features/today/components/HabitsSection';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';
import { triggerHaptic } from '@/utils/haptics';
import { WakePickerModal } from '@/features/today/WakePickerModal';
import { HeroScoreCard } from '@/features/today/HeroScoreCard';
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

      <TodayHeader
        formattedDate={formattedDate}
        greeting={greeting}
        firstName={firstName}
        isTablet={isTablet}
        isSmallPhone={isSmallPhone}
        containerMaxWidth={containerMaxWidth}
        horizontalPadding={horizontalPadding}
        insets={insets}
        onProfilePress={() => router.push('/(tabs)/profile')}
      />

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
          <TodaySkeleton />
        ) : (
          <View style={styles.dashboard}>
            <HeroScoreCard
              score={score}
              wakePts={breakdown.wakePts}
              waterPts={breakdown.waterPts}
              studyPts={breakdown.studyPts}
              wakeMissed={Boolean(routine?.wakeUpTime && breakdown.wakePts === 0)}
              isScorePerfect={isScorePerfect}
              onReplayCelebration={handleReplayCelebration}
            />

            <DailyGoalsSection
              theme={theme}
              routine={routine}
              breakdown={breakdown}
              completedGoalsCount={completedGoalsCount}
              wakeGoalMet={wakeGoalMet}
              wakeLateLabel={wakeLateLabel}
              openWakePicker={openWakePicker}
              handleLogWakeUp={handleLogWakeUp}
              handleQuickAddWater={handleQuickAddWater}
              handleQuickAddStudy={handleQuickAddStudy}
              onAlarmSettings={() => setShowAlarmModal(true)}
            />

            <HabitsSection
              theme={theme}
              sortedActivities={sortedActivities}
              totalHabits={totalHabits}
              completedHabits={completedHabits}
              handleToggleHabit={handleToggleHabit}
            />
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
  scrollContent: {
    width: '100%',
    alignSelf: 'center',
    paddingTop: PrimitiveTokens.space[2],
  },
  dashboard: {
    width: '100%',
  },
});
