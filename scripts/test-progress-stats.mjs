// scripts/test-progress-stats.mjs
// Deterministic unit test suite against the ACTUAL Progress helpers, canonical score formula, and date utilities.

import assert from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const srcDirUrl = new URL('../src/', import.meta.url);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const subPath = specifier.slice(2);
      const candidates =
        subPath.endsWith('.ts') || subPath.endsWith('.tsx')
          ? [subPath]
          : [`${subPath}.ts`, `${subPath}.tsx`];
      for (const candidate of candidates) {
        const resolvedUrl = new URL(candidate, srcDirUrl);
        if (existsSync(resolvedUrl)) {
          return nextResolve(resolvedUrl.href, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith(srcDirUrl.href) && url.endsWith('.ts')) {
      const sourceText = readFileSync(fileURLToPath(url), 'utf8');
      const { outputText } = ts.transpileModule(sourceText, {
        fileName: fileURLToPath(url),
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          verbatimModuleSyntax: false,
        },
      });
      return {
        format: 'module',
        source: outputText,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

const {
  sanitizeGoals,
  resolveDayMetrics,
  buildStreakWeekDays,
  buildChartWeekData,
  buildMonthData,
  formatModalDate,
  buildPeriodInsight,
  computeProgressFetchError,
} = await import('../src/components/stats/progressUtils.ts');
const { calcScoreBreakdown } = await import('../src/features/today/scoreFormula.ts');
const { formatTime12hr, formatLocalDate } = await import('../src/utils/dateTime.ts');

function runProgressTests() {
  console.log('================================================================');
  console.log('PROGRESS SCREEN SCORING, AVERAGES, DATES & INSIGHT VERIFICATION');
  console.log('================================================================\n');

  // 1. Canonical scoring + category sum consistency + zero/missing target guards
  const zeroTargets = sanitizeGoals({ targetWakeUp: '', targetWater: 0, targetStudy: -2 });
  assert.strictEqual(zeroTargets.targetWakeUp, '06:00');
  assert.strictEqual(zeroTargets.targetWater, 3.0);
  assert.strictEqual(zeroTargets.targetStudy, 4.0);

  const sampleGoals = { targetWakeUp: '06:00', targetWater: 3.0, targetStudy: 4.0 };
  const sampleRoutine = {
    date: '2026-12-05',
    wakeUpTime: '07:47',
    waterIntake: 1.75,
    studyHours: 1.5,
    activities: [],
    score: 49,
  };
  const breakdown = calcScoreBreakdown(
    sampleRoutine.wakeUpTime,
    sampleRoutine.waterIntake,
    sampleRoutine.studyHours,
    sampleGoals
  );
  const resolved = resolveDayMetrics('2026-12-05', sampleRoutine, undefined, sampleGoals);
  assert.strictEqual(resolved.score, 49);
  assert.strictEqual(
    resolved.wakePts + resolved.waterPts + resolved.studyPts,
    resolved.score,
    'Category points must sum exactly to displayed score'
  );
  assert.strictEqual(resolved.wakePts, breakdown.wakePts);
  assert.strictEqual(resolved.waterPts, breakdown.waterPts);
  assert.strictEqual(resolved.studyPts, breakdown.studyPts);

  // Even if server routine score differs by 1 rounding point, redistribution preserves exact sum
  const roundedRoutine = { ...sampleRoutine, score: 50 };
  const redistributed = resolveDayMetrics('2026-12-05', roundedRoutine, undefined, sampleGoals);
  assert.strictEqual(redistributed.score, 50);
  assert.strictEqual(
    redistributed.wakePts + redistributed.waterPts + redistributed.studyPts,
    50
  );
  console.log('✓ PASS 1: Canonical score breakdown sums strictly to total score with safe target guards.');

  // 2. Consistent 12-hour AM/PM formatting
  assert.strictEqual(formatTime12hr('06:00'), '6:00 AM');
  assert.strictEqual(formatTime12hr('00:15'), '12:15 AM');
  assert.strictEqual(formatTime12hr('12:00'), '12:00 PM');
  assert.strictEqual(formatTime12hr('17:47'), '5:47 PM');
  assert.strictEqual(formatTime12hr(null), '--:--');
  console.log('✓ PASS 2: 12-hour AM/PM formatting validated across morning, noon, midnight, and null.');

  // 3. MONTH AVG uses actual selected-month data, NOT the active 7-day week
  const today = new Date(2026, 11, 18); // Dec 18, 2026 (Friday)
  const routinesByDate = new Map([
    // Earlier in December (Week 1)
    ['2026-12-02', { date: '2026-12-02', wakeUpTime: '06:00', waterIntake: 3, studyHours: 4, activities: [], score: 100 }],
    ['2026-12-03', { date: '2026-12-03', wakeUpTime: '06:00', waterIntake: 3, studyHours: 3, activities: [], score: 90 }],
    // Current week (Dec 13..Dec 19)
    ['2026-12-16', { date: '2026-12-16', wakeUpTime: null, waterIntake: 1.5, studyHours: 1, activities: [], score: 25 }],
  ]);
  const statsScoresMap = new Map([['2026-12-18', 65]]);

  const currentWeek = buildChartWeekData({
    today,
    weekOffset: 0,
    routinesByDate,
    statsScoresMap,
    goals: sampleGoals,
  });
  const monthData = buildMonthData({
    today,
    routinesByDate,
    statsScoresMap,
    goals: sampleGoals,
  });

  // Current week only sees Dec 16 (25) and Dec 18 fallback (65) -> avg = 45
  assert.strictEqual(currentWeek.avgScore, 45, 'Week avg must average current week scores');
  // Month sees Dec 2 (100), Dec 3 (90), Dec 16 (25), Dec 18 (65) -> (100+90+25+65)/4 = 70
  assert.strictEqual(monthData.avgScore, 70, 'Month avg must average actual month scores');
  assert.strictEqual(monthData.bestDay?.dateStr, '2026-12-02');
  assert.strictEqual(monthData.loggedDaysCount, 4);
  assert.strictEqual(monthData.streakDaysCount, 3);
  assert.strictEqual(monthData.perfectDaysCount, 1);
  assert.strictEqual(monthData.elapsedDaysCount, 18);

  // Previous month offset (-1) resolves November 2026 and handles Jan -> Dec year rollover
  const prevMonthData = buildMonthData({
    today,
    monthOffset: -1,
    routinesByDate,
    statsScoresMap,
    goals: sampleGoals,
  });
  assert.strictEqual(prevMonthData.monthName, 'November');
  assert.strictEqual(prevMonthData.year, 2026);
  assert.strictEqual(prevMonthData.totalDaysInMonth, 30);
  const janFirst = new Date(2027, 0, 5);
  const decRollover = buildMonthData({
    today: janFirst,
    monthOffset: -1,
    routinesByDate,
    statsScoresMap,
    goals: sampleGoals,
  });
  assert.strictEqual(decRollover.monthName, 'December');
  assert.strictEqual(decRollover.year, 2026);

  // Empty earlier week (weekOffset = -1: Dec 6..12) returns null avg (not overall avg fallback)
  const emptyWeek = buildChartWeekData({
    today,
    weekOffset: -1,
    routinesByDate,
    statsScoresMap,
    goals: sampleGoals,
  });
  assert.strictEqual(emptyWeek.avgScore, null);
  assert.strictEqual(emptyWeek.bestDay, null);
  console.log('✓ PASS 3: Week average, Month average, and empty earlier-week null average verified.');

  // 4. SathyInsightCard never invents 06:00 AM wake-up time and matches period labels
  const noWakeInsight = buildPeriodInsight({
    range: 'week',
    weekOffset: 0,
    weekLabel: currentWeek.weekLabel,
    monthName: monthData.monthName,
    isEmpty: false,
    bestDay: {
      dayName: 'Wed',
      dayNumber: 16,
      dateStr: '2026-12-16',
      isToday: false,
      score: 65,
      waterIntake: 3,
      studyHours: 3.5,
      wakeUpTime: null,
      wakePts: 0,
      waterPts: 30,
      studyPts: 35,
      hasData: true,
    },
  });
  assert(!noWakeInsight.message.includes('6:00 AM'), 'Insight must never fabricate a default wake-up time');
  assert(noWakeInsight.message.includes('this week'), 'Current week insight must reference this week');

  const monthInsight = buildPeriodInsight({
    range: 'month',
    weekOffset: 0,
    weekLabel: currentWeek.weekLabel,
    monthName: monthData.monthName,
    isEmpty: false,
    bestDay: monthData.bestDay,
  });
  assert(monthInsight.message.includes('December'), 'Month insight must reference selected month');
  assert(monthInsight.message.includes('6:00 AM'), 'Real logged wake time must be formatted in 12h AM/PM');

  const earlierEmptyInsight = buildPeriodInsight({
    range: 'week',
    weekOffset: -1,
    weekLabel: emptyWeek.weekLabel,
    monthName: monthData.monthName,
    isEmpty: false,
    bestDay: emptyWeek.bestDay,
  });
  assert(earlierEmptyInsight.message.includes(emptyWeek.weekLabel));
  assert(earlierEmptyInsight.message.includes('No routines logged'));
  console.log('✓ PASS 4: Period insights respect current week, earlier week, month, and missing wake times.');

  // 5. Offline/network error detection vs partial/empty responses
  assert.strictEqual(
    computeProgressFetchError({ statsOk: false, historyOk: false, hasCachedStatsOrHistory: false }),
    true,
    'Failure of stats + history without cache must show error state'
  );
  assert.strictEqual(
    computeProgressFetchError({ statsOk: false, historyOk: false, hasCachedStatsOrHistory: true }),
    false,
    'Failure with hydrated cache keeps showing cached content'
  );
  assert.strictEqual(
    computeProgressFetchError({ statsOk: true, historyOk: true, hasCachedStatsOrHistory: false }),
    false,
    'Empty 200 responses must show empty state, not error state'
  );
  console.log('✓ PASS 5: Offline/network error vs cache vs empty state discrimination verified.');

  // 6. Date formatting & 7-day sunrise path length/Today anchor
  const streakDays = buildStreakWeekDays(today, routinesByDate, statsScoresMap);
  assert.strictEqual(streakDays.length, 7);
  assert.strictEqual(streakDays[6].isToday, true);
  assert.strictEqual(streakDays[6].date, formatLocalDate(today));
  assert.strictEqual(formatModalDate('2026-12-18', true, 'Today', today), 'TODAY, DEC 18');
  assert.strictEqual(formatModalDate('2026-12-02', false, 'Wed', today), 'WED, DEC 2');
  console.log('✓ PASS 6: Streak week path & modal local date formatting verified.');

  console.log('\nALL PROGRESS SCREEN UNIT TESTS PASSED!');
}

runProgressTests();
