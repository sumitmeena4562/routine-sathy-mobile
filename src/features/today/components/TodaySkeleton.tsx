import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { Skeleton, SkeletonCard, SkeletonGroup, SkeletonText } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';

const GOAL_CARD_TITLE_WIDTHS: [`${number}%`, `${number}%`][] = [
  ['52%', '42%'],
  ['64%', '46%'],
];

const HABIT_NAME_WIDTHS: `${number}%`[] = ['58%', '70%', '48%'];

/**
 * Full-responsive skeleton screen mirroring the Today dashboard layout
 * (HeroScoreCard, DailyGoalsSection with embedded alarm & progress cards, and HabitsSection)
 * to eliminate layout shift during initial hydration.
 */
export function TodaySkeleton() {
  const theme = useTheme();
  const { width } = useWindowDimensions();

  const isSmallPhone = width < 360;
  const isNarrowHero = width < 370;
  const isTablet = width >= 768;

  const ringSize = isTablet ? 136 : isNarrowHero ? 104 : 124;
  const ringStroke = isTablet ? 11 : isNarrowHero ? 9 : 10;
  const innerRingSize = ringSize - ringStroke * 2;
  const heroPadding = isTablet ? 20 : isSmallPhone ? 14 : 16;
  const heroGap = isSmallPhone ? 12 : 16;

  const goalIconSize = isSmallPhone ? 40 : 44;
  const cardPadding = isSmallPhone ? 14 : PrimitiveTokens.space[4];
  const rowGap = isSmallPhone ? 6 : 8;
  const topRowGap = isSmallPhone ? 10 : 12;
  const minusWidth = isSmallPhone ? 44 : 52;

  const heroGradient: [string, string] = theme.isDark
    ? [PrimitiveTokens.color.forest.heroStart, PrimitiveTokens.color.forest.card]
    : [PrimitiveTokens.color.fern[50], PrimitiveTokens.color.neutral[0]];

  const heroBorderColor = theme.isDark
    ? PrimitiveTokens.color.forest.heroBorder
    : theme.colors.border;

  const heroRingCutoutColor = theme.isDark
    ? PrimitiveTokens.color.forest.heroStart
    : PrimitiveTokens.color.fern[50];

  const chipBg = theme.isDark ? 'rgba(255, 255, 255, 0.06)' : theme.colors.surfaceAlt;

  return (
    <SkeletonGroup>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Loading today's rhythm"
        style={styles.root}>
        {/* Hero Score Card Skeleton */}
        <LinearGradient
          colors={heroGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroCard, { borderColor: heroBorderColor, padding: heroPadding }]}>
          <View style={[styles.heroTopRow, { gap: heroGap }]}>
            <View style={[styles.ringContainer, { width: ringSize, height: ringSize }]}>
              <Skeleton variant="circle" size={ringSize} />
              <View
                style={[
                  styles.ringInnerCutout,
                  {
                    width: innerRingSize,
                    height: innerRingSize,
                    borderRadius: innerRingSize / 2,
                    backgroundColor: heroRingCutoutColor,
                  },
                ]}>
                <Skeleton width={isSmallPhone ? 34 : 42} height={isSmallPhone ? 20 : 24} />
                <Skeleton width={28} height={10} style={{ marginTop: 6 }} />
              </View>
            </View>

            <View style={styles.flexCol}>
              <SkeletonText
                lines={2}
                lineHeight={isTablet ? 17 : 15}
                gap={8}
                widths={['78%', '94%']}
              />
            </View>
          </View>

          <View style={[styles.chipsRow, { gap: rowGap }]}>
            {[0, 1, 2].map((idx) => (
              <View key={idx} style={[styles.chip, { backgroundColor: chipBg }]}>
                <Skeleton width="58%" height={11} tone="subtle" />
                <Skeleton width="44%" height={14} style={{ marginTop: 6 }} tone="subtle" />
              </View>
            ))}
          </View>
        </LinearGradient>

        {/* Daily Goals Section Header */}
        <View style={styles.sectionHeadingRow}>
          <Skeleton width={92} height={12} />
          <Skeleton width={68} height={12} />
        </View>

        <View style={styles.anchorsGroup}>
          {/* Anchor A: Wake-up + Embedded Circadian Alarm */}
          <SkeletonCard padding={cardPadding}>
            <View style={[styles.anchorMainRow, { gap: topRowGap }]}>
              <View style={[styles.anchorLeft, { gap: topRowGap }]}>
                <Skeleton
                  width={goalIconSize}
                  height={goalIconSize}
                  borderRadius={14}
                  style={styles.noShrink}
                />
                <View style={styles.flexCol}>
                  <SkeletonText lines={2} lineHeight={15} gap={6} widths={['56%', '72%']} />
                </View>
              </View>

              <View style={styles.wakeActions}>
                <Skeleton variant="pill" width={isSmallPhone ? 74 : 92} height={34} />
                <Skeleton variant="circle" size={34} />
              </View>
            </View>

            <View style={[styles.anchorDivider, { backgroundColor: theme.colors.borderSubtle }]} />

            <View style={[styles.anchorMainRow, { gap: topRowGap }]}>
              <View style={[styles.anchorLeft, { gap: topRowGap }]}>
                <Skeleton
                  width={goalIconSize}
                  height={goalIconSize}
                  borderRadius={14}
                  style={styles.noShrink}
                />
                <View style={styles.flexCol}>
                  <SkeletonText lines={2} lineHeight={14} gap={6} widths={['68%', '50%']} />
                </View>
              </View>

              <Skeleton variant="pill" width={46} height={28} />
            </View>
          </SkeletonCard>

          {/* Anchors B & C: Water Intake and Study & Focus */}
          {GOAL_CARD_TITLE_WIDTHS.map((widths, idx) => (
            <SkeletonCard key={idx} padding={cardPadding}>
              <View style={[styles.anchorMainRow, { gap: topRowGap }]}>
                <View style={[styles.anchorLeft, { gap: topRowGap }]}>
                  <Skeleton
                    width={goalIconSize}
                    height={goalIconSize}
                    borderRadius={14}
                    style={styles.noShrink}
                  />
                  <View style={styles.flexCol}>
                    <SkeletonText lines={2} lineHeight={15} gap={6} widths={widths} />
                  </View>
                </View>

                <Skeleton variant="pill" width={60} height={24} />
              </View>

              <View style={styles.progressWrap}>
                <Skeleton variant="pill" width="100%" height={8} />
              </View>

              <View style={[styles.actionsRow, { gap: rowGap }]}>
                <Skeleton width={minusWidth} height={44} borderRadius={14} />
                <Skeleton flex={1} height={44} borderRadius={14} />
                <Skeleton flex={1} height={44} borderRadius={14} />
              </View>
            </SkeletonCard>
          ))}
        </View>

        {/* Habits (Bonus) Section Header */}
        <View style={styles.sectionHeadingRow}>
          <View style={styles.habitsHeadingLeft}>
            <Skeleton width={104} height={12} />
            <Skeleton variant="pill" width={64} height={22} />
          </View>
          <Skeleton width={88} height={12} />
        </View>

        {/* Habits List Card */}
        <SkeletonCard padding={0} style={styles.habitsCard}>
          {HABIT_NAME_WIDTHS.map((labelWidth, idx) => {
            const isLast = idx === HABIT_NAME_WIDTHS.length - 1;
            return (
              <React.Fragment key={idx}>
                <View style={styles.habitRow}>
                  <View style={styles.anchorLeft}>
                    <Skeleton width={44} height={44} borderRadius={14} style={styles.noShrink} />
                    <Skeleton width={labelWidth} height={16} variant="text" />
                  </View>
                  <Skeleton variant="circle" size={32} />
                </View>
                {!isLast && (
                  <View style={[styles.rowDivider, { backgroundColor: theme.colors.borderSubtle }]} />
                )}
              </React.Fragment>
            );
          })}
        </SkeletonCard>
      </View>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
  },
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ringContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  ringInnerCutout: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexCol: {
    flex: 1,
    minWidth: 0,
  },
  chipsRow: {
    flexDirection: 'row',
    marginTop: 14,
  },
  chip: {
    flex: 1,
    minWidth: 0,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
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
  anchorsGroup: {
    gap: PrimitiveTokens.space[3],
  },
  anchorMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  anchorLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[3],
  },
  noShrink: {
    flexShrink: 0,
  },
  wakeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[2],
    flexShrink: 0,
  },
  anchorDivider: {
    height: 1,
    marginVertical: PrimitiveTokens.space['3_5'],
  },
  progressWrap: {
    marginTop: 14,
  },
  actionsRow: {
    flexDirection: 'row',
    marginTop: 14,
  },
  habitsCard: {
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
  rowDivider: {
    height: 1,
  },
});
