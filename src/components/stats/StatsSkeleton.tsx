import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';

import { Skeleton, SkeletonCard, SkeletonGroup, SkeletonText } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';

/**
 * Mirrors the Progress dashboard cards (Streak Hero, Trends bar card, Sathy Insight card)
 * using shared SkeletonGroup + reduced-motion-aware shimmer tokens.
 */
export function StatsSkeleton() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const effectiveWidth = Math.max(260, width - insets.left - insets.right);
  const isVeryNarrow = effectiveWidth < 340;
  const isSmallPhone = effectiveWidth < 360;
  const isTablet = effectiveWidth >= 768;
  const cardPadding = isTablet ? 20 : isSmallPhone ? 14 : PrimitiveTokens.space[4];
  const ringSize = isTablet ? 46 : isVeryNarrow ? 31 : isSmallPhone ? 34 : 40;
  const barWidth = isTablet ? 34 : isVeryNarrow ? 18 : isSmallPhone ? 21 : 26;

  const heroGradient: [string, string] = theme.isDark
    ? [PrimitiveTokens.color.forest.heroStart, PrimitiveTokens.color.forest.card]
    : [PrimitiveTokens.color.fern[50], PrimitiveTokens.color.neutral[0]];

  const heroBorderColor = theme.isDark
    ? PrimitiveTokens.color.forest.heroBorder
    : theme.colors.border;

  return (
    <SkeletonGroup>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Loading progress consistency"
        style={styles.container}>
        {/* 1. Period Bar Skeleton */}
        <SkeletonCard padding={5} borderRadius={16}>
          <View style={styles.periodSkeletonRow}>
            <Skeleton variant="rounded" width={34} height={34} borderRadius={11} />
            <Skeleton variant="text" width={120} height={14} />
            <Skeleton variant="rounded" width={34} height={34} borderRadius={11} />
          </View>
        </SkeletonCard>

        {/* 2. Separate Streak Pill Skeleton */}
        <SkeletonCard padding={isSmallPhone ? 12 : 14} borderRadius={999}>
          <View style={styles.streakPillSkeletonRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Skeleton variant="circle" size={18} />
              <Skeleton variant="text" width={104} height={16} />
            </View>
            <Skeleton variant="text" width={92} height={13} />
          </View>
        </SkeletonCard>

        {/* 3. Daily Score Rings Card Skeleton */}
        <LinearGradient
          colors={heroGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroCard, { borderColor: heroBorderColor, padding: cardPadding }]}>
          <View style={styles.heroTopRow}>
            <View style={{ gap: 5 }}>
              <Skeleton variant="text" width={96} height={16} />
              <Skeleton variant="text" width={132} height={12} />
            </View>
            <Skeleton variant="rounded" width={88} height={22} borderRadius={999} />
          </View>

          <View style={styles.dotsRow}>
            {Array.from({ length: 7 }).map((_, idx) => (
              <View key={idx} style={styles.ringColSkeleton}>
                <Skeleton variant="circle" size={ringSize} />
                <Skeleton variant="text" width={24} height={10} style={{ marginTop: 6 }} />
              </View>
            ))}
          </View>
        </LinearGradient>

        {/* 3. Breakdown Chart Card Skeleton */}
        <SkeletonCard padding={cardPadding} borderRadius={20}>
          <Skeleton variant="text" width={110} height={15} style={{ marginBottom: 12 }} />
          <View style={styles.pillsSkeletonRow}>
            {[0, 1, 2, 3].map((idx) => (
              <Skeleton key={idx} variant="rounded" width="23%" height={34} borderRadius={999} />
            ))}
          </View>
          <View style={styles.barsRow}>
            {[56, 82, 44, 90, 68, 72, 60].map((barH, idx) => (
              <View key={idx} style={styles.barCol}>
                <Skeleton variant="rounded" width={barWidth} height={barH} borderRadius={8} />
                <Skeleton variant="text" width={24} height={10} style={{ marginTop: 8 }} />
              </View>
            ))}
          </View>
        </SkeletonCard>

        {/* 3. Sathy Insight Card Skeleton */}
        <SkeletonCard padding={cardPadding} borderRadius={20}>
          <View style={styles.insightRow}>
            <Skeleton
              variant="rounded"
              width={isSmallPhone ? 40 : 44}
              height={isSmallPhone ? 40 : 44}
              borderRadius={14}
            />
            <View style={{ flex: 1 }}>
              <SkeletonText lines={3} widths={['46%', '92%', '74%']} lineHeight={13} />
            </View>
          </View>
        </SkeletonCard>
      </View>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: PrimitiveTokens.space[3],
  },
  periodSkeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  streakPillSkeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: PrimitiveTokens.space['3_5'],
  },
  ringColSkeleton: {
    alignItems: 'center',
  },
  pillsSkeletonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: PrimitiveTokens.space[3],
  },
  barsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 118,
    paddingHorizontal: PrimitiveTokens.space[2],
  },
  barCol: {
    alignItems: 'center',
  },
  insightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: PrimitiveTokens.space[3],
  },
});
