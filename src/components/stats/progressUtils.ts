import { calcScoreBreakdown, distributeScorePoints } from '@/features/today/scoreFormula';
import type { DayStreakItem, RoutineData, UserGoals } from '@/types/routine';
import { formatLocalDate, formatTime12hr, WEEKDAY_NAMES_SHORT } from '@/utils/dateTime';

export type MetricType = 'score' | 'water' | 'study' | 'wake';
export type RangeType = 'week' | 'month';

export interface ChartDayItem {
  dayName: string;
  dayNumber: number;
  dateStr: string;
  isToday: boolean;
  score: number;
  waterIntake: number;
  studyHours: number;
  wakeUpTime?: string | null;
  wakePts: number;
  waterPts: number;
  studyPts: number;
  hasData: boolean;
}

export interface HeatmapDayItem {
  dayNumber: number;
  dateStr: string;
  score: number;
  isToday: boolean;
  isFuture: boolean;
  hasData: boolean;
}

export interface PeriodInsightResult {
  periodTag: string;
  message: string;
}

/** Ensures user goals always contain valid positive numeric targets. */
export function sanitizeGoals(goals?: UserGoals | null): UserGoals {
  return {
    targetWakeUp: goals?.targetWakeUp?.trim() ? goals.targetWakeUp.trim() : '06:00',
    targetWater:
      typeof goals?.targetWater === 'number' && Number.isFinite(goals.targetWater) && goals.targetWater > 0
        ? goals.targetWater
        : 3.0,
    targetStudy:
      typeof goals?.targetStudy === 'number' && Number.isFinite(goals.targetStudy) && goals.targetStudy > 0
        ? goals.targetStudy
        : 4.0,
  };
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Resolves a single calendar day's metrics and guarantees category points sum to totalScore
 * using the canonical Today formula and Largest Remainder distribution.
 */
export function resolveDayMetrics(
  dateStr: string,
  routine: RoutineData | undefined,
  fallbackScore: number | undefined,
  goals?: UserGoals | null
) {
  const safeGoals = sanitizeGoals(goals);
  const waterIntake = Math.max(0, routine?.waterIntake ?? 0);
  const studyHours = Math.max(0, routine?.studyHours ?? 0);
  const wakeUpTime = routine?.wakeUpTime ?? null;

  const computed = calcScoreBreakdown(wakeUpTime, waterIntake, studyHours, safeGoals);
  const hasRoutine = Boolean(routine);
  const hasFallbackScore = typeof fallbackScore === 'number' && Number.isFinite(fallbackScore);

  const score = hasRoutine
    ? typeof routine?.score === 'number'
      ? clampScore(routine.score)
      : computed.totalScore
    : hasFallbackScore
      ? clampScore(fallbackScore!)
      : 0;

  // Keep category breakdown strictly consistent with displayed totalScore
  let wakePts = 0;
  let waterPts = 0;
  let studyPts = 0;

  if (hasRoutine) {
    const rawSum = computed.rawWakePts + computed.rawWaterPts + computed.rawStudyPts;
    if (score === computed.totalScore) {
      wakePts = computed.wakePts;
      waterPts = computed.waterPts;
      studyPts = computed.studyPts;
    } else if (rawSum > 0) {
      const redistributed = distributeScorePoints(
        computed.rawWakePts,
        computed.rawWaterPts,
        computed.rawStudyPts,
        score
      );
      wakePts = redistributed.wake;
      waterPts = redistributed.water;
      studyPts = redistributed.study;
    }
  }

  return {
    dateStr,
    score,
    waterIntake,
    studyHours,
    wakeUpTime,
    wakePts,
    waterPts,
    studyPts,
    hasData: hasRoutine || hasFallbackScore,
  };
}

export function buildStreakWeekDays(
  today: Date,
  routinesByDate: Map<string, RoutineData>,
  statsScoresMap: Map<string, number>
): DayStreakItem[] {
  const days: DayStreakItem[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dStr = formatLocalDate(d);
    const r = routinesByDate.get(dStr);
    const score = r?.score ?? statsScoresMap.get(dStr) ?? 0;
    days.push({
      day: i === 0 ? 'Today' : WEEKDAY_NAMES_SHORT[d.getDay()],
      date: dStr,
      score: clampScore(score),
      isToday: i === 0,
    });
  }
  return days;
}

function buildChartDay(
  d: Date,
  todayStr: string,
  routinesByDate: Map<string, RoutineData>,
  statsScoresMap: Map<string, number>,
  safeGoals: UserGoals
): ChartDayItem {
  const dStr = formatLocalDate(d);
  const isToday = dStr === todayStr;
  const resolved = resolveDayMetrics(
    dStr,
    routinesByDate.get(dStr),
    statsScoresMap.get(dStr),
    safeGoals
  );

  return {
    dayName: isToday ? 'Today' : WEEKDAY_NAMES_SHORT[d.getDay()],
    dayNumber: d.getDate(),
    dateStr: dStr,
    isToday,
    score: resolved.score,
    waterIntake: resolved.waterIntake,
    studyHours: resolved.studyHours,
    wakeUpTime: resolved.wakeUpTime,
    wakePts: resolved.wakePts,
    waterPts: resolved.waterPts,
    studyPts: resolved.studyPts,
    hasData: resolved.hasData,
  };
}

function computeAvgAndBest(days: ChartDayItem[]): {
  avgScore: number | null;
  bestDay: ChartDayItem | null;
} {
  let sum = 0;
  let count = 0;
  let bestDay: ChartDayItem | null = null;

  for (const day of days) {
    if (day.score > 0) {
      sum += day.score;
      count += 1;
      if (!bestDay || day.score > bestDay.score) {
        bestDay = day;
      }
    }
  }

  return {
    avgScore: count > 0 ? Math.round(sum / count) : null,
    bestDay,
  };
}

export function buildChartWeekData(params: {
  today: Date;
  weekOffset: number;
  routinesByDate: Map<string, RoutineData>;
  statsScoresMap: Map<string, number>;
  goals?: UserGoals | null;
}) {
  const { today, weekOffset, routinesByDate, statsScoresMap, goals } = params;
  const safeGoals = sanitizeGoals(goals);
  const todayStr = formatLocalDate(today);
  const currentDayIndex = today.getDay();

  const startOfWeek = new Date(today);
  startOfWeek.setDate(today.getDate() - currentDayIndex + weekOffset * 7);

  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);

  const startMonth = startOfWeek.toLocaleString('en-US', { month: 'short' });
  const endMonth = endOfWeek.toLocaleString('en-US', { month: 'short' });
  const weekLabel =
    startMonth === endMonth
      ? `${startMonth} ${startOfWeek.getDate()} – ${endOfWeek.getDate()}`
      : `${startMonth} ${startOfWeek.getDate()} – ${endMonth} ${endOfWeek.getDate()}`;

  const days: ChartDayItem[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(startOfWeek);
    d.setDate(startOfWeek.getDate() + i);
    days.push(buildChartDay(d, todayStr, routinesByDate, statsScoresMap, safeGoals));
  }

  const { avgScore, bestDay } = computeAvgAndBest(days);
  return { days, weekLabel, avgScore, bestDay };
}

export function buildMonthData(params: {
  today: Date;
  monthOffset?: number;
  routinesByDate: Map<string, RoutineData>;
  statsScoresMap: Map<string, number>;
  goals?: UserGoals | null;
}) {
  const { today, monthOffset = 0, routinesByDate, statsScoresMap, goals } = params;
  const safeGoals = sanitizeGoals(goals);
  const todayStr = formatLocalDate(today);

  const monthAnchor = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
  const year = monthAnchor.getFullYear();
  const month = monthAnchor.getMonth();
  const monthName = monthAnchor.toLocaleString('en-US', { month: 'long' });
  const totalDaysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOffset = new Date(year, month, 1).getDay();

  const days: HeatmapDayItem[] = [];
  const resolvedDays: ChartDayItem[] = [];

  for (let dayNum = 1; dayNum <= totalDaysInMonth; dayNum++) {
    const d = new Date(year, month, dayNum);
    const dayItem = buildChartDay(d, todayStr, routinesByDate, statsScoresMap, safeGoals);
    resolvedDays.push(dayItem);
    days.push({
      dayNumber: dayNum,
      dateStr: dayItem.dateStr,
      score: dayItem.score,
      isToday: dayItem.isToday,
      isFuture: dayItem.dateStr > todayStr,
      hasData: dayItem.hasData,
    });
  }

  const { avgScore, bestDay } = computeAvgAndBest(resolvedDays);
  const loggedDaysCount = days.filter((d) => d.hasData && d.score > 0).length;
  const streakDaysCount = days.filter((d) => d.score >= 60).length;
  const perfectDaysCount = days.filter((d) => d.score >= 100).length;
  const elapsedDaysCount = days.filter((d) => !d.isFuture).length;

  return {
    year,
    month,
    monthName,
    totalDaysInMonth,
    firstDayOffset,
    days,
    resolvedDays,
    avgScore,
    bestDay,
    loggedDaysCount,
    streakDaysCount,
    perfectDaysCount,
    elapsedDaysCount,
  };
}

export function formatModalDate(dStr: string, isToday: boolean, dayName: string, today: Date): string {
  if (isToday) {
    return `TODAY, ${today.toLocaleString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()}`;
  }
  const [y, m, d] = dStr.split('-').map(Number);
  const dateObj = new Date(y, (m || 1) - 1, d || 1);
  const mName = dateObj.toLocaleString('en-US', { month: 'short' }).toUpperCase();
  return `${dayName.toUpperCase()}, ${mName} ${d}`;
}

export function buildPeriodInsight(params: {
  range: RangeType;
  weekOffset: number;
  weekLabel: string;
  monthName: string;
  isEmpty: boolean;
  bestDay: ChartDayItem | null;
}): PeriodInsightResult {
  const { range, weekOffset, weekLabel, monthName, isEmpty, bestDay } = params;

  const periodTag =
    range === 'month'
      ? monthName.toUpperCase()
      : weekOffset === 0
        ? 'THIS WEEK'
        : weekLabel.toUpperCase();

  if (isEmpty) {
    return {
      periodTag: 'GETTING STARTED',
      message:
        "I'll share personalized insights once you log 3 days. Start with one small step today.",
    };
  }

  const periodPhrase =
    range === 'month'
      ? `in ${monthName}`
      : weekOffset === 0
        ? 'this week'
        : `in ${weekLabel}`;

  if (bestDay && bestDay.score > 0) {
    const dayLabel = bestDay.isToday
      ? 'today'
      : range === 'month'
        ? `${bestDay.dayName}, ${monthName.slice(0, 3)} ${bestDay.dayNumber}`
        : bestDay.dayName;

    const realWakeTime = bestDay.wakeUpTime ? formatTime12hr(bestDay.wakeUpTime) : null;
    if (realWakeTime && realWakeTime !== '--:--') {
      return {
        periodTag,
        message: `Your best day ${periodPhrase} was ${dayLabel} (${bestDay.score} pts), when you woke at ${realWakeTime}. Early starts help lift your whole day.`,
      };
    }

    return {
      periodTag,
      message: `Your best day ${periodPhrase} was ${dayLabel} (${bestDay.score} pts). Log your wake-up time alongside water and study to unlock morning insights.`,
    };
  }

  return {
    periodTag,
    message: `No routines logged ${periodPhrase}. Switch periods or log today's steps to build momentum.`,
  };
}

export function computeProgressFetchError(params: {
  statsOk: boolean;
  historyOk: boolean;
  hasCachedStatsOrHistory: boolean;
}): boolean {
  return !params.statsOk && !params.historyOk && !params.hasCachedStatsOrHistory;
}
