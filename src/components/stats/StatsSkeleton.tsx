import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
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
  const { width } = useWindowDimensions();
  const isSmallPhone = width < 360;
  const cardPadding = isSmallPhone ? 14 : PrimitiveTokens.space[4];

  const heroGradient: [string, string] = theme.isDark
    ? [PrimitiveTokens.color.forest.heroStart, PrimitiveTokens.color.forest.card]
    : [PrimitiveTokens.color.fern[50], PrimitiveTokens.color.neutral[0]];

  const heroBorderColor = theme.isDark
    ? PrimitiveTokens.color.forest.heroBorder
    : theme.colors.border;

  const chipBg = theme.isDark ? 'rgba(255, 255, 255, 0.06)' : theme.colors.surfaceAlt;

  return (
    <SkeletonGroup>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Loading progress consistency"
        style={styles.container}>
        {/* 1. Period Bar Skeleton */}
        <SkeletonCard padding={6} borderRadius={999}>
          <View style={styles.periodSkeletonRow}>
            <Skeleton variant="circle" size={36} />
            <Skeleton variant="text" width={160} height={14} />
            <Skeleton variant="circle" size={36} />
          </View>
        </SkeletonCard>

        {/* 2. Unified Streak + Score Rings Hero Skeleton */}
        <LinearGradient
          colors={heroGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroCard, { borderColor: heroBorderColor, padding: cardPadding }]}>
          <View style={styles.heroTopRow}>
            <Skeleton variant="rounded" width={148} height={36} />
            <Skeleton variant="rounded" width={88} height={26} borderRadius={999} />
          </View>
          <Skeleton variant="text" width={120} height={13} style={{ marginTop: 8 }} />
          <Skeleton variant="text" width={132} height={12} style={{ marginTop: 18 }} />

          <View style={styles.dotsRow}>
            {Array.from({ length: 7 }).map((_, idx) => (
              <View key={idx} style={styles.ringColSkeleton}>
                <Skeleton variant="circle" size={isSmallPhone ? 35 : 41} />
                <Skeleton variant="text" width={24} height={10} style={{ marginTop: 6 }} />
              </View>
            ))}
          </View>

          <View style={[styles.calloutSkeleton, { backgroundColor: chipBg }]}>
            <View style={styles.calloutTopSkeleton}>
              <Skeleton variant="text" width={150} height={14} />
              <Skeleton variant="text" width={48} height={13} />
            </View>
            <Skeleton variant="pill" width="100%" height={8} style={{ marginTop: 10 }} />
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
                <Skeleton variant="pill" width={14} height={barH} />
                <Skeleton variant="text" width={22} height={10} style={{ marginTop: 8 }} />
              </View>
            ))}
          </View>
        </SkeletonCard>

        {/* 3. Sathy Insight Card Skeleton */}
        <SkeletonCard padding={cardPadding} borderRadius={20}>
          <View style={styles.insightRow}>
            <Skeleton variant="rounded" width={40} height={40} borderRadius={14} />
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
  heroCard: {
    borderRadius: 22,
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
    marginTop: PrimitiveTokens.space['2_5'],
    marginBottom: PrimitiveTokens.space[4],
  },
  ringColSkeleton: {
    alignItems: 'center',
  },
  calloutSkeleton: {
    borderRadius: 16,
    padding: PrimitiveTokens.space['3_5'],
  },
  calloutTopSkeleton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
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
