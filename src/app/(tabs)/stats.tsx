import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';

import { AmbientAtmosphere, Button, getFloatingTabBarMetrics } from '@/components/ui';
import { ScaledText as Text } from '@/components/ui/Text';
import {
  buildChartWeekData,
  buildMonthData,
  buildPeriodInsight,
  type ChartDayItem,
  computeProgressFetchError,
  type DayDetailData,
  DayDetailModal,
  formatModalDate,
  MetricChartCard,
  type MetricType,
  MonthlyHeatmapCard,
  type RangeType,
  resolveDayMetrics,
  SathyInsightCard,
  StatsSkeleton,
  StreakBannerPill,
  StreakHubCard,
} from '@/components/stats';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/context/AuthContext';
import { routineService } from '@/services/routine';
import { Storage } from '@/utils/storage';
import { PrimitiveTokens } from '@/theme/tokens.generated';
import { formatLocalDate, formatTime12hr, WEEKDAY_NAMES_SHORT } from '@/utils/dateTime';
import { RoutineData, RoutineStats, UserGoals } from '@/types/routine';

export default function StatsScreen() {
  const theme = useTheme();
  const { user } = useAuth();
  const userId = user?._id;
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const isSmallPhone = windowWidth < 360;
  const isCompact = windowHeight < 720 || windowWidth < 380;
  const isLandscapeShort = windowWidth > windowHeight && windowHeight < 520;
  const isTablet = windowWidth >= 768;
  const isLargeTablet = windowWidth >= 1024;
  const containerMaxWidth = isLargeTablet ? 640 : isTablet ? 560 : 460;
  const horizontalPadding = isTablet ? 32 : isSmallPhone ? 12 : isCompact ? 16 : 20;
  const tabBarMetrics = getFloatingTabBarMetrics(windowWidth, insets);
  const scrollBottomPadding = Math.max(
    tabBarMetrics.topEdgeFromBottom + 32,
    insets.bottom + 128
  );

  // Data State
  const [prevUserId, setPrevUserId] = useState<string | undefined>(userId);
  const [stats, setStats] = useState<RoutineStats | null>(null);
  const [history, setHistory] = useState<RoutineData[]>([]);
  const [goals, setGoals] = useState<UserGoals | null>(null);
  const [loading, setLoading] = useState(Boolean(userId));
  const [refreshing, setRefreshing] = useState(false);
  const [hasError, setHasError] = useState(false);

  // Interactive UI Controls
  const [selectedMetric, setSelectedMetric] = useState<MetricType>('water');
  const [selectedRange, setSelectedRange] = useState<RangeType>('week');
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [monthOffset, setMonthOffset] = useState<number>(0);
  const [selectedDayDetail, setSelectedDayDetail] = useState<DayDetailData | null>(null);

  // Reset state synchronously during render when authenticated account changes
  if (prevUserId !== userId) {
    setPrevUserId(userId);
    setStats(null);
    setHistory([]);
    setGoals(null);
    setHasError(false);
    setWeekOffset(0);
    setMonthOffset(0);
    setSelectedDayDetail(null);
    setLoading(Boolean(userId));
  }

  // Stable references for SWR & account-isolation guards
  const statsRef = useRef<RoutineStats | null>(null);
  const historyRef = useRef<RoutineData[]>([]);
  const userIdRef = useRef<string | undefined>(userId);
  const fetchInFlightRef = useRef(false);

  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  // Offline-first instant hydration from user-scoped local cache
  useEffect(() => {
    if (!userId) {
      return;
    }

    let active = true;
    (async () => {
      try {
        const [cachedStats, cachedHistory, cachedGoals] = await Promise.all([
          Storage.getItem(`cached_stats_summary_${userId}`),
          Storage.getItem(`cached_stats_history_${userId}`),
          Storage.getItem(`cached_user_goals_${userId}`),
        ]);

        if (!active || userIdRef.current !== userId) return;

        if (cachedStats) {
          try {
            const parsed = JSON.parse(cachedStats);
            if (parsed) {
              setStats(parsed);
              setLoading(false);
            }
          } catch {}
        }
        if (cachedHistory) {
          try {
            const parsed = JSON.parse(cachedHistory);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setHistory(parsed);
              setLoading(false);
            }
          } catch {}
        }
        if (cachedGoals) {
          try {
            const parsed = JSON.parse(cachedGoals);
            if (parsed) setGoals(parsed);
          } catch {}
        }
      } catch {
        // Fall back cleanly to live network fetch
      }
    })();

    return () => {
      active = false;
    };
  }, [userId]);

  // Fetch Stats, Routine History & User Goals in parallel
  const fetchData = useCallback(
    async (isManualRefresh = false) => {
      const fetchUserId = userId;
      if (!fetchUserId) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (fetchInFlightRef.current && !isManualRefresh) {
        return;
      }

      fetchInFlightRef.current = true;
      try {
        const hasExistingData = Boolean(statsRef.current) || historyRef.current.length > 0;
        if (!hasExistingData && !isManualRefresh) {
          setLoading(true);
        }
        setHasError(false);

        const [statsRes, historyRes, goalsRes] = await Promise.allSettled([
          routineService.getRoutineStats(),
          routineService.getRoutineHistory(1, 95),
          routineService.getUserGoals(),
        ]);

        if (userIdRef.current !== fetchUserId) {
          return;
        }

        const statsOk = statsRes.status === 'fulfilled';
        const historyOk = historyRes.status === 'fulfilled';

        if (statsOk) {
          setStats(statsRes.value);
          Storage.setItem(
            `cached_stats_summary_${fetchUserId}`,
            JSON.stringify(statsRes.value)
          ).catch(() => {});
        } else if (__DEV__) {
          console.warn('⚠️ [STATS] Failed to load stats:', statsRes.reason);
        }

        if (historyOk) {
          const nextHistory = historyRes.value ?? [];
          setHistory(nextHistory);
          if (nextHistory.length > 0) {
            Storage.setItem(
              `cached_stats_history_${fetchUserId}`,
              JSON.stringify(nextHistory)
            ).catch(() => {});
          }
        } else if (__DEV__) {
          console.warn('⚠️ [STATS] Failed to load history:', historyRes.reason);
        }

        if (goalsRes.status === 'fulfilled' && goalsRes.value) {
          setGoals(goalsRes.value);
          Storage.setItem(
            `cached_user_goals_${fetchUserId}`,
            JSON.stringify(goalsRes.value)
          ).catch(() => {});
        }

        const hasCachedStatsOrHistory =
          Boolean(statsRef.current) || historyRef.current.length > 0;
        const showError = computeProgressFetchError({
          statsOk,
          historyOk,
          hasCachedStatsOrHistory,
        });
        setHasError(showError);
      } finally {
        fetchInFlightRef.current = false;
        if (userIdRef.current === fetchUserId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [userId]
  );

  // Refresh current local day anchor on focus/pull-to-refresh (handles midnight rollover cleanly)
  const [activeDateKey, setActiveDateKey] = useState(() => formatLocalDate(new Date()));

  useFocusEffect(
    useCallback(() => {
      const currentKey = formatLocalDate(new Date());
      setActiveDateKey((prev) => (prev === currentKey ? prev : currentKey));
      fetchData(false);
    }, [fetchData])
  );

  const onRefresh = useCallback(() => {
    const currentKey = formatLocalDate(new Date());
    setActiveDateKey((prev) => (prev === currentKey ? prev : currentKey));
    setRefreshing(true);
    fetchData(true);
  }, [fetchData]);

  const routinesByDate = useMemo(() => {
    const map = new Map<string, RoutineData>();
    for (const r of history) {
      if (r.date) map.set(r.date, r);
    }
    return map;
  }, [history]);

  const statsScoresMap = useMemo(() => {
    const map = new Map<string, number>();
    if (stats?.last7DaysScores) {
      for (const item of stats.last7DaysScores) {
        map.set(item.date, item.score);
      }
    }
    return map;
  }, [stats]);

  const today = useMemo(() => {
    const [y, m, d] = activeDateKey.split('-').map(Number);
    return y && m && d ? new Date(y, m - 1, d) : new Date();
  }, [activeDateKey]);
  const todayStr = activeDateKey;

  const todayScore = useMemo(
    () =>
      resolveDayMetrics(
        todayStr,
        routinesByDate.get(todayStr),
        statsScoresMap.get(todayStr),
        goals
      ).score,
    [todayStr, routinesByDate, statsScoresMap, goals]
  );

  const weekData = useMemo(
    () =>
      buildChartWeekData({
        today,
        weekOffset,
        routinesByDate,
        statsScoresMap,
        goals,
      }),
    [today, weekOffset, routinesByDate, statsScoresMap, goals]
  );

  const monthData = useMemo(
    () =>
      buildMonthData({
        today,
        monthOffset,
        routinesByDate,
        statsScoresMap,
        goals,
      }),
    [today, monthOffset, routinesByDate, statsScoresMap, goals]
  );

  const isEmpty = (stats?.totalDays || 0) === 0 && history.length === 0;
  const activeBestDay = selectedRange === 'month' ? monthData.bestDay : weekData.bestDay;

  const headerTitle =
    selectedRange === 'month'
      ? monthOffset === 0
        ? 'This month'
        : monthOffset === -1
          ? 'Last month'
          : monthData.monthName
      : weekOffset === 0
        ? 'This week'
        : weekOffset === -1
          ? 'Last week'
          : weekData.weekLabel;

  const prevDisabled = selectedRange === 'month' ? monthOffset <= -2 : weekOffset <= -2;
  const nextDisabled = selectedRange === 'month' ? monthOffset >= 0 : weekOffset >= 0;

  const periodCenterLabel =
    selectedRange === 'month'
      ? `${monthData.monthName} ${monthData.year}`
      : weekData.weekLabel;

  const insight = useMemo(
    () =>
      buildPeriodInsight({
        range: selectedRange,
        weekOffset,
        weekLabel: weekData.weekLabel,
        monthName: monthData.monthName,
        isEmpty,
        bestDay: activeBestDay,
      }),
    [selectedRange, weekOffset, weekData.weekLabel, monthData.monthName, isEmpty, activeBestDay]
  );

  const handleOpenDayModal = useCallback(
    (day: ChartDayItem) => {
      setSelectedDayDetail({
        dayName: day.dayName,
        dateStr: formatModalDate(day.dateStr, day.isToday, day.dayName, today),
        score: day.score,
        wakeUpTime: day.wakeUpTime ? formatTime12hr(day.wakeUpTime) : undefined,
        wakePts: day.wakePts,
        waterIntake: day.waterIntake,
        waterPts: day.waterPts,
        studyHours: day.studyHours,
        studyPts: day.studyPts,
      });
    },
    [today]
  );

  const handleOpenHeatmapDayModal = useCallback(
    (dayNumber: number) => {
      const d = new Date(monthData.year, monthData.month, dayNumber);
      const dStr = formatLocalDate(d);
      const isTodayDay = dStr === todayStr;
      const resolved = resolveDayMetrics(
        dStr,
        routinesByDate.get(dStr),
        statsScoresMap.get(dStr),
        goals
      );
      const dayName = isTodayDay ? 'Today' : WEEKDAY_NAMES_SHORT[d.getDay()];

      setSelectedDayDetail({
        dayName,
        dateStr: formatModalDate(dStr, isTodayDay, dayName, today),
        score: resolved.score,
        wakeUpTime: resolved.wakeUpTime ? formatTime12hr(resolved.wakeUpTime) : undefined,
        wakePts: resolved.wakePts,
        waterIntake: resolved.waterIntake,
        waterPts: resolved.waterPts,
        studyHours: resolved.studyHours,
        studyPts: resolved.studyPts,
      });
    },
    [monthData.year, monthData.month, todayStr, routinesByDate, statsScoresMap, goals, today]
  );

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AmbientAtmosphere />

      {/* Screen Header (Matches Mockup: Eyebrow + Period Title + Week/Month Toggle) */}
      <View
        style={[
          styles.headerBar,
          {
            backgroundColor: theme.colors.background,
            paddingTop: insets.top + (isLandscapeShort ? 4 : Platform.OS === 'android' ? 12 : 8),
            paddingLeft: insets.left + horizontalPadding,
            paddingRight: insets.right + horizontalPadding,
          },
        ]}>
        <View style={[styles.headerBarInner, { maxWidth: containerMaxWidth }]}>
          <View style={styles.headerTitleRow}>
            <View style={styles.headerTitleCol}>
              <Text
                style={[
                  styles.headerEyebrow,
                  {
                    color: theme.isDark
                      ? theme.colors.success
                      : PrimitiveTokens.color.forest[600],
                  },
                ]}>
                PROGRESS
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[
                  styles.title,
                  {
                    color: theme.colors.text,
                    fontSize: isTablet ? 28 : isSmallPhone ? 22 : 24,
                    lineHeight: isTablet ? 34 : isSmallPhone ? 28 : 30,
                  },
                ]}>
                {headerTitle}
              </Text>
            </View>

            <View
              style={[
                styles.rangeSegTrack,
                {
                  backgroundColor: theme.colors.surfaceAlt,
                  borderColor: theme.colors.border,
                },
              ]}>
              {(['week', 'month'] as RangeType[]).map((r) => {
                const isActive = selectedRange === r;
                const label = r === 'week' ? 'Week' : 'Month';
                return (
                  <Pressable
                    key={r}
                    onPress={() => setSelectedRange(r)}
                    hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isActive }}
                    accessibilityLabel={`${label} view`}
                    style={[
                      styles.rangeSegBtn,
                      { minWidth: isSmallPhone ? 58 : 68 },
                      isActive && [
                        styles.rangeSegBtnActive,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.borderSubtle,
                        },
                      ],
                    ]}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.rangeSegBtnText,
                        {
                          color: isActive ? theme.colors.text : theme.colors.textSecondary,
                          fontFamily: isActive
                            ? PrimitiveTokens.font.family.extrabold
                            : PrimitiveTokens.font.family.semibold,
                        },
                      ]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.colors.success}
            colors={[theme.colors.success]}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          {
            maxWidth: containerMaxWidth,
            paddingBottom: scrollBottomPadding,
            paddingLeft: insets.left + horizontalPadding,
            paddingRight: insets.right + horizontalPadding,
          },
        ]}>
        {loading && !stats && history.length === 0 ? (
          <StatsSkeleton />
        ) : hasError && !stats && history.length === 0 ? (
          <View
            style={[
              styles.errorContainer,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}>
            <View style={[styles.errorIconWrap, { backgroundColor: theme.colors.surfaceAlt }]}>
              <Ionicons
                name="cloud-offline-outline"
                size={26}
                color={theme.colors.textSecondary}
              />
            </View>
            <Text style={[styles.errorTitle, { color: theme.colors.text }]}>
              {"Couldn't load progress"}
            </Text>
            <Text style={[styles.errorSubtitle, { color: theme.colors.textSecondary }]}>
              Check your connection and tap retry to load your consistency history.
            </Text>
            <Button
              title="Retry"
              variant="secondary"
              size="md"
              onPress={() => fetchData(false)}
              accessibilityLabel="Retry loading progress"
              icon={<Ionicons name="refresh" size={16} color={theme.colors.text} />}
            />
          </View>
        ) : (
          <View style={styles.content}>
            {/* 1. Unified Period Selector & Avg Pill Bar */}
            <View
              style={[
                styles.periodBar,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}>
              <Pressable
                onPress={() =>
                  selectedRange === 'month'
                    ? setMonthOffset((prev) => Math.max(-2, prev - 1))
                    : setWeekOffset((prev) => Math.max(-2, prev - 1))
                }
                disabled={prevDisabled}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={selectedRange === 'month' ? 'Previous month' : 'Previous week'}
                accessibilityState={{ disabled: prevDisabled }}
                style={({ pressed }) => [
                  styles.periodArrowBtn,
                  { backgroundColor: theme.colors.surfaceAlt },
                  prevDisabled && { opacity: 0.35 },
                  pressed && !prevDisabled && { opacity: 0.78 },
                ]}>
                <Ionicons name="chevron-back" size={16} color={theme.colors.text} />
              </Pressable>

              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                style={[styles.periodCenterText, { color: theme.colors.text }]}>
                {periodCenterLabel}
              </Text>

              <Pressable
                onPress={() =>
                  selectedRange === 'month'
                    ? setMonthOffset((prev) => Math.min(0, prev + 1))
                    : setWeekOffset((prev) => Math.min(0, prev + 1))
                }
                disabled={nextDisabled}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={selectedRange === 'month' ? 'Next month' : 'Next week'}
                accessibilityState={{ disabled: nextDisabled }}
                style={({ pressed }) => [
                  styles.periodArrowBtn,
                  { backgroundColor: theme.colors.surfaceAlt },
                  nextDisabled && { opacity: 0.35 },
                  pressed && !nextDisabled && { opacity: 0.78 },
                ]}>
                <Ionicons name="chevron-forward" size={16} color={theme.colors.text} />
              </Pressable>
            </View>

            {/* 2. Separate Streak Summary Pill */}
            <View style={styles.streakPillWrap}>
              <StreakBannerPill
                currentStreak={stats?.currentStreak || 0}
                maxStreak={stats?.maxStreak || 0}
                avgScore={selectedRange === 'month' ? monthData.avgScore : weekData.avgScore}
                isEmpty={isEmpty}
              />
            </View>

            {/* 3. Main View: Week (Daily Score Rings + Breakdown) or Month Calendar */}
            {selectedRange === 'week' ? (
              <>
                <StreakHubCard
                  currentStreak={stats?.currentStreak || 0}
                  maxStreak={stats?.maxStreak || 0}
                  todayScore={todayScore}
                  weekDays={weekData.days}
                  weekOffset={weekOffset}
                  onSelectDay={handleOpenDayModal}
                  isEmpty={isEmpty}
                />

                <View style={styles.sectionHeadingRow}>
                  <Text style={[styles.sectionHeading, { color: theme.colors.textSecondary }]}>
                    WEEKLY TRENDS
                  </Text>
                  <Text style={[styles.sectionHint, { color: theme.colors.textMuted }]}>
                    {weekData.weekLabel}
                  </Text>
                </View>

                <MetricChartCard
                  days={weekData.days}
                  selectedMetric={selectedMetric}
                  onSelectMetric={setSelectedMetric}
                  onSelectDay={handleOpenDayModal}
                  userGoals={goals}
                  isEmpty={isEmpty}
                />
              </>
            ) : (
              <MonthlyHeatmapCard
                monthName={monthData.monthName}
                days={monthData.days}
                firstDayOffset={monthData.firstDayOffset}
                loggedDaysCount={monthData.loggedDaysCount}
                streakDaysCount={monthData.streakDaysCount}
                elapsedDaysCount={monthData.elapsedDaysCount}
                bestScore={monthData.bestDay?.score ?? 0}
                onSelectDay={handleOpenHeatmapDayModal}
              />
            )}

            {/* 3. Sathy Companion Insight Card */}
            <View style={styles.insightSection}>
              <SathyInsightCard periodTag={insight.periodTag} message={insight.message} />
            </View>
          </View>
        )}
      </ScrollView>

      {/* Day Breakdown Bottom Sheet Modal */}
      <DayDetailModal
        visible={Boolean(selectedDayDetail)}
        onClose={() => setSelectedDayDetail(null)}
        data={selectedDayDetail}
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
  },
  headerEyebrow: {
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.bold,
    lineHeight: 16,
    letterSpacing: 1.0,
    textTransform: 'uppercase',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PrimitiveTokens.space[2],
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
    paddingRight: PrimitiveTokens.space[2],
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
  content: {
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
  insightSection: {
    marginTop: PrimitiveTokens.space[5],
  },
  errorContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: PrimitiveTokens.space[8],
    paddingHorizontal: PrimitiveTokens.space[6],
    borderRadius: 20,
    borderWidth: 1,
    gap: PrimitiveTokens.space['2_5'],
    marginTop: PrimitiveTokens.space[2],
  },
  errorIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: PrimitiveTokens.space[1],
  },
  errorTitle: {
    fontSize: 17,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  errorSubtitle: {
    fontSize: 13.5,
    fontFamily: PrimitiveTokens.font.family.regular,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: PrimitiveTokens.space[2],
  },
  periodBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 16,
    borderWidth: 1,
    padding: 5,
    gap: PrimitiveTokens.space[2],
    marginBottom: PrimitiveTokens.space['2_5'],
  },
  streakPillWrap: {
    marginBottom: PrimitiveTokens.space[3],
  },
  periodArrowBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodCenterText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 13.5,
    fontFamily: PrimitiveTokens.font.family.semibold,
  },
  rangeSegTrack: {
    flexDirection: 'row',
    borderRadius: PrimitiveTokens.radius.lg,
    borderWidth: 1,
    padding: 3,
    gap: 3,
  },
  rangeSegBtn: {
    minHeight: 32,
    minWidth: 68,
    paddingHorizontal: PrimitiveTokens.space[3],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: PrimitiveTokens.radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  rangeSegBtnActive: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 2,
  },
  rangeSegBtnText: {
    fontSize: 12.5,
  },
});
