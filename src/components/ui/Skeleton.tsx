import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  LayoutChangeEvent,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
  type DimensionValue,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';

const SHIMMER_DURATION_MS = 1350;

const SkeletonProgressContext = createContext<SharedValue<number> | null>(null);

function useSkeletonClock(active: boolean): SharedValue<number> {
  const sharedClock = useContext(SkeletonProgressContext);
  const localClock = useSharedValue(0);
  const reducedMotion = useReducedMotion();
  const isDrivingLocally = sharedClock === null && active && !reducedMotion;

  useEffect(() => {
    if (!isDrivingLocally) {
      cancelAnimation(localClock);
      localClock.value = 0;
      return;
    }

    localClock.value = 0;
    localClock.value = withRepeat(
      withTiming(1, {
        duration: SHIMMER_DURATION_MS,
        easing: Easing.inOut(Easing.ease),
      }),
      -1,
      false
    );

    return () => {
      cancelAnimation(localClock);
    };
  }, [isDrivingLocally, localClock]);

  return sharedClock ?? localClock;
}

export interface SkeletonGroupProps {
  children: React.ReactNode;
  active?: boolean;
}

/**
 * Synchronizes shimmer and pulse timing across all nested `<Skeleton />` elements
 * using a single shared Reanimated animation driver.
 */
export function SkeletonGroup({ children, active = true }: SkeletonGroupProps) {
  const progress = useSharedValue(0);
  const reducedMotion = useReducedMotion();
  const shouldAnimate = active && !reducedMotion;

  useEffect(() => {
    if (!shouldAnimate) {
      cancelAnimation(progress);
      progress.value = 0;
      return;
    }

    progress.value = 0;
    progress.value = withRepeat(
      withTiming(1, {
        duration: SHIMMER_DURATION_MS,
        easing: Easing.inOut(Easing.ease),
      }),
      -1,
      false
    );

    return () => {
      cancelAnimation(progress);
    };
  }, [shouldAnimate, progress]);

  return (
    <SkeletonProgressContext.Provider value={progress}>
      {children}
    </SkeletonProgressContext.Provider>
  );
}

export type SkeletonVariant = 'rect' | 'rounded' | 'pill' | 'circle' | 'text';

export interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  size?: number;
  flex?: number;
  borderRadius?: number;
  variant?: SkeletonVariant;
  shimmer?: boolean;
  active?: boolean;
  tone?: 'surface' | 'subtle';
  style?: StyleProp<ViewStyle>;
}

interface ShimmerSweepProps {
  width: number;
  highlightColor: string;
  clock: SharedValue<number>;
}

function ShimmerSweep({ width, highlightColor, clock }: ShimmerSweepProps) {
  const sweepWidth = Math.max(width * 0.65, 56);

  const animatedSweepStyle = useAnimatedStyle(() => {
    const translateX = interpolate(clock.value, [0, 1], [-sweepWidth, width]);
    return {
      transform: [{ translateX }],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.sweepWrap, { width: sweepWidth }, animatedSweepStyle]}>
      <LinearGradient
        colors={['transparent', highlightColor, 'transparent']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.sweepGradient}
      />
    </Animated.View>
  );
}

/**
 * Reusable, theme-aware animated skeleton placeholder primitive.
 * Supports responsive percentage/numeric/flex sizing, circular/pill/text presets,
 * native-thread LinearGradient shimmer, and reduced-motion accessibility.
 */
export function Skeleton({
  width,
  height = 16,
  size,
  flex,
  borderRadius,
  variant = 'rounded',
  shimmer = true,
  active = true,
  tone = 'surface',
  style,
}: SkeletonProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const clock = useSkeletonClock(active);
  const [measuredWidth, setMeasuredWidth] = useState(0);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const nextWidth = Math.round(event.nativeEvent.layout.width);
    if (nextWidth > 0) {
      setMeasuredWidth((prev) => (prev === nextWidth ? prev : nextWidth));
    }
  }, []);

  const isCircle = variant === 'circle' || size !== undefined;
  const resolvedWidth: DimensionValue | undefined = isCircle
    ? (size ?? height)
    : width !== undefined
      ? width
      : flex !== undefined
        ? undefined
        : '100%';
  const resolvedHeight = isCircle ? (size ?? height) : height;

  const resolvedRadius =
    borderRadius !== undefined
      ? borderRadius
      : variant === 'circle' || variant === 'pill'
        ? PrimitiveTokens.radius.full
        : variant === 'text'
          ? PrimitiveTokens.radius.sm
          : variant === 'rect'
            ? 0
            : PrimitiveTokens.radius.md;

  const baseColor = theme.isDark
    ? tone === 'subtle'
      ? 'rgba(255, 255, 255, 0.06)'
      : PrimitiveTokens.color.forest.cardAlt
    : tone === 'subtle'
      ? PrimitiveTokens.color.neutral[200]
      : '#E9EFEA';

  const highlightColor = theme.isDark
    ? 'rgba(91, 219, 139, 0.14)'
    : 'rgba(255, 255, 255, 0.72)';

  const animatedBaseStyle = useAnimatedStyle(() => {
    if (!active || reducedMotion) {
      return { opacity: 0.85 };
    }
    const wave = Math.sin(clock.value * Math.PI);
    return {
      opacity: interpolate(wave, [0, 1], [0.76, 1]),
    };
  });

  return (
    <Animated.View
      onLayout={shimmer ? handleLayout : undefined}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.bone,
        animatedBaseStyle,
        {
          ...(flex !== undefined ? { flex, minWidth: 0 } : null),
          ...(resolvedWidth !== undefined ? { width: resolvedWidth } : null),
          height: resolvedHeight,
          borderRadius: resolvedRadius,
          backgroundColor: baseColor,
        },
        style,
      ]}>
      {shimmer && active && !reducedMotion && measuredWidth > 0 ? (
        <ShimmerSweep
          width={measuredWidth}
          highlightColor={highlightColor}
          clock={clock}
        />
      ) : null}
    </Animated.View>
  );
}

export interface SkeletonTextProps {
  lines?: number;
  lineHeight?: number;
  gap?: number;
  lastLineWidth?: DimensionValue;
  widths?: DimensionValue[];
  shimmer?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Multi-line text placeholder built from `<Skeleton variant="text" />`.
 */
export function SkeletonText({
  lines = 2,
  lineHeight = 14,
  gap = PrimitiveTokens.space[2],
  lastLineWidth = '68%',
  widths,
  shimmer = true,
  style,
}: SkeletonTextProps) {
  return (
    <View style={[styles.textStack, { gap }, style]}>
      {Array.from({ length: lines }).map((_, idx) => {
        const isLast = idx === lines - 1 && lines > 1;
        const lineWidth = widths?.[idx] ?? (isLast ? lastLineWidth : '100%');
        return (
          <Skeleton
            key={idx}
            variant="text"
            width={lineWidth}
            height={lineHeight}
            shimmer={shimmer}
          />
        );
      })}
    </View>
  );
}

export interface SkeletonCardProps {
  children: React.ReactNode;
  padding?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Responsive themed surface container matching Routine Sathy cards for custom skeleton layouts.
 */
export function SkeletonCard({
  children,
  padding = PrimitiveTokens.space[4],
  borderRadius = 20,
  style,
}: SkeletonCardProps) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderRadius,
          padding,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bone: {
    overflow: 'hidden',
    position: 'relative',
  },
  sweepWrap: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
  sweepGradient: {
    flex: 1,
  },
  textStack: {
    width: '100%',
  },
  card: {
    width: '100%',
    borderWidth: 1,
  },
});
