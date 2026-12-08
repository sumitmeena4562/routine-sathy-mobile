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
        {/* 1. Streak Hero Skeleton */}
        <LinearGradient
          colors={heroGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroCard, { borderColor: heroBorderColor, padding: cardPadding }]}>
          <Skeleton variant="rounded" width={132} height={42} />
          <Skeleton variant="text" width="76%" height={14} style={{ marginTop: 10 }} />

          <View style={styles.dotsRow}>
            {Array.from({ length: 8 }).map((_, idx) => (
              <Skeleton key={idx} variant="circle" size={isSmallPhone ? 24 : 28} />
            ))}
          </View>
          <Skeleton variant="text" width={190} height={12} />

          <View style={styles.chipsRow}>
            {[0, 1, 2].map((idx) => (
              <View key={idx} style={[styles.chipTile, { backgroundColor: chipBg }]}>
                <Skeleton variant="text" width="70%" height={10} />
                <Skeleton variant="text" width="48%" height={16} style={{ marginTop: 6 }} />
              </View>
            ))}
          </View>
        </LinearGradient>

        {/* 2. Trends Inline Toggle & Metric Chart Card Skeleton */}
        <View style={styles.sectionHeaderRow}>
          <Skeleton variant="text" width={68} height={12} />
          <Skeleton variant="rounded" width={136} height={32} borderRadius={10} />
        </View>

        <SkeletonCard padding={cardPadding} borderRadius={20}>
          <Skeleton variant="rounded" width="100%" height={40} borderRadius={12} />
          <View style={styles.navSkeletonRow}>
            <Skeleton variant="circle" size={40} />
            <Skeleton variant="text" width={120} height={16} />
            <Skeleton variant="circle" size={40} />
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
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: PrimitiveTokens.space[4],
    marginBottom: PrimitiveTokens.space[2],
  },
  chipsRow: {
    flexDirection: 'row',
    gap: PrimitiveTokens.space[2],
    marginTop: PrimitiveTokens.space[4],
  },
  chipTile: {
    flex: 1,
    borderRadius: PrimitiveTokens.radius.lg,
    paddingVertical: PrimitiveTokens.space['2_5'],
    paddingHorizontal: PrimitiveTokens.space[2],
    alignItems: 'center',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: PrimitiveTokens.space[1],
    marginTop: PrimitiveTokens.space[1],
  },
  navSkeletonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: PrimitiveTokens.space[4],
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
