import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  LinearTransition,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/hooks/use-theme';
import { ComponentTokens, PrimitiveTokens } from '@/theme/tokens.generated';
import type { ToastAction, ToastType } from '@/types/toast';
import { triggerHaptic } from '@/utils/haptics';
import { ScaledText as Text } from './Text';
import { TOAST_EXIT_DURATION_MS, resolveToastVisuals } from './toastConfig';

export type { ToastAction, ToastType } from '@/types/toast';

export interface ToastProps {
  id?: string;
  version?: number;
  visible: boolean;
  phase?: 'visible' | 'exiting';
  title?: string;
  message: string;
  type?: ToastType;
  icon?: keyof typeof Ionicons.glyphMap | null;
  pointsBadge?: string;
  repeatCount?: number;
  action?: ToastAction;
  duration?: number;
  persistent?: boolean;
  dismissible?: boolean;
  showCloseButton?: boolean;
  dismissOnPress?: boolean;
  bottomOffset?: number;
  onDismiss: () => void;
  onExitComplete?: (id: string) => void;
  onInteractionStart?: () => void;
  onInteractionEnd?: () => void;
}

const SWIPE_DISMISS_DISTANCE = 22;
const SWIPE_DISMISS_VELOCITY = 340;

function renderLeadingIndicator(
  type: ToastType,
  customIcon: keyof typeof Ionicons.glyphMap | null | undefined,
  badgeBg: string,
  badgeFg: string,
  dotSize: number
) {
  if (customIcon === null || (type === 'plain' && !customIcon)) {
    return null;
  }

  if (type === 'loading' && !customIcon) {
    return (
      <View
        style={[styles.loadingSlot, { width: dotSize, height: dotSize }]}
        accessible={false}>
        <ActivityIndicator size="small" color={badgeFg} />
      </View>
    );
  }

  const iconPx = Math.max(11, Math.round(dotSize * 0.62));
  let glyph: React.ReactNode;
  if (customIcon) {
    glyph = <Ionicons name={customIcon} size={iconPx} color={badgeFg} />;
  } else {
    switch (type) {
      case 'error':
        glyph = <Ionicons name="close" size={iconPx} color={badgeFg} />;
        break;
      case 'warning':
        glyph = (
          <Text maxFontSizeMultiplier={1} style={[styles.glyphSymbol, { color: badgeFg }]}>
            !
          </Text>
        );
        break;
      case 'info':
        glyph = (
          <Text maxFontSizeMultiplier={1} style={[styles.glyphSymbol, { color: badgeFg }]}>
            i
          </Text>
        );
        break;
      case 'alarm':
      case 'reminder':
        glyph = <Ionicons name="alarm" size={Math.max(10.5, iconPx - 1)} color={badgeFg} />;
        break;
      case 'milestone':
        glyph = <Ionicons name="star" size={Math.max(10, iconPx - 1.5)} color={badgeFg} />;
        break;
      case 'success':
      default:
        glyph = <Ionicons name="checkmark" size={iconPx} color={badgeFg} />;
        break;
    }
  }

  return (
    <View
      style={[
        styles.statusCircle,
        {
          width: dotSize,
          height: dotSize,
          borderRadius: dotSize / 2,
          backgroundColor: badgeBg,
        },
      ]}
      accessible={false}>
      {glyph}
    </View>
  );
}

/**
 * Routine Sathy Floating Capsule Toast
 * Supports all 8 feedback archetypes (Done, Info, Plain, Alarm, Milestone, Warning, In-Progress, Error)
 * with optional points chips (+20 pts), tap multiplier counters (×2), pill/divider CTAs (Undo/Retry),
 * swipe-down dismissal, reduced motion, and accessible announcements.
 */
export function Toast({
  id = 'standalone',
  version = 1,
  visible,
  phase = 'visible',
  title,
  message,
  type = 'success',
  icon,
  pointsBadge,
  repeatCount,
  action,
  duration = 2800,
  persistent = false,
  dismissible = true,
  showCloseButton,
  dismissOnPress,
  bottomOffset,
  onDismiss,
  onExitComplete,
  onInteractionStart,
  onInteractionEnd,
}: ToastProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const reducedMotion = useReducedMotion();

  const effectiveShowClose =
    showCloseButton ?? (persistent && !action && dismissible && type !== 'loading');
  const effectiveDismissOnPress = dismissOnPress ?? (!action && dismissible);

  const onDismissRef = useRef(onDismiss);
  const onExitCompleteRef = useRef(onExitComplete);
  const latestTitleRef = useRef(title);
  const latestMessageRef = useRef(message);

  useLayoutEffect(() => {
    onDismissRef.current = onDismiss;
    onExitCompleteRef.current = onExitComplete;
    latestTitleRef.current = title;
    latestMessageRef.current = message;
  }, [onDismiss, onExitComplete, title, message]);

  const actionLockRef = useRef<string | null>(null);
  const exitCompletedForIdRef = useRef<string | null>(null);

  const horizontalGutter = ComponentTokens.toast.horizontalGutter;
  const leftInset = Math.max(insets.left, horizontalGutter);
  const rightInset = Math.max(insets.right, horizontalGutter);
  const availableWidth = Math.max(220, windowWidth - leftInset - rightInset);
  const isSmallPhone = availableWidth < 360;
  const isLargePhone = availableWidth >= 430 && windowWidth < 768;
  const isTablet = windowWidth >= 768;
  const maxWidth = Math.min(
    availableWidth,
    isTablet
      ? ComponentTokens.toast.maxWidthTablet
      : isLargePhone
        ? 440
        : ComponentTokens.toast.maxWidth
  );

  const dotSize = isSmallPhone ? 18 : isTablet ? 22 : 20;
  const rowGap = isSmallPhone ? PrimitiveTokens.space[2] : isTablet ? PrimitiveTokens.space[3] : PrimitiveTokens.space['2_5'];
  const soloFontSize = isSmallPhone ? 12.5 : isTablet ? 14.5 : 13.5;
  const soloLineHeight = isSmallPhone ? 16 : isTablet ? 19 : 17;
  const titleFontSize = isSmallPhone ? 13 : isTablet ? 14.5 : 13.5;
  const titleLineHeight = isSmallPhone ? 16 : isTablet ? 18 : 17;
  const subtitleFontSize = isSmallPhone ? 12 : isTablet ? 13 : 12.5;
  const subtitleLineHeight = isSmallPhone ? 15.5 : isTablet ? 17 : 16;
  const minPillHeight = isSmallPhone ? 38 : isTablet ? 46 : ComponentTokens.toast.minHeight;

  const resolvedBottomOffset =
    bottomOffset ?? Math.max(insets.bottom, 12) + ComponentTokens.toast.bottomClearance;

  const hasTitle = Boolean(title && title.trim().length > 0);
  const visuals = useMemo(
    () => resolveToastVisuals(type, theme, hasTitle),
    [type, theme, hasTitle]
  );

  const actionVariant = action?.variant ?? (type === 'error' || hasTitle ? 'text' : 'pill');
  const showRepeatChip = typeof repeatCount === 'number' && repeatCount > 1;
  const stackActionFooter = Boolean(
    action && isSmallPhone && (hasTitle || message.trim().length > 32)
  );
  const isRichCard =
    hasTitle ||
    stackActionFooter ||
    message.trim().length > (isSmallPhone ? 36 : 48);

  const translateY = useSharedValue(reducedMotion ? 0 : 20);
  const dragY = useSharedValue(0);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(reducedMotion ? 1 : 0.96);
  const indicatorScale = useSharedValue(1);
  const repeatScale = useSharedValue(1);

  const prevIndicatorKeyRef = useRef<string | null>(null);
  const prevRepeatKeyRef = useRef<string | null>(null);

  const notifyExitDone = useCallback((exitedId: string) => {
    if (exitCompletedForIdRef.current === exitedId) return;
    exitCompletedForIdRef.current = exitedId;
    onExitCompleteRef.current?.(exitedId);
  }, []);

  const handleManualDismiss = useCallback(() => {
    if (!dismissible) return;
    triggerHaptic('light');
    onDismiss();
  }, [dismissible, onDismiss]);

  const handleActionPress = useCallback(() => {
    if (!action) return;
    const lockKey = `${id}:${version}`;
    if (actionLockRef.current === lockKey) return;
    actionLockRef.current = lockKey;

    triggerHaptic('selection');
    try {
      void action.onPress();
    } finally {
      if (!action.keepOpen) {
        onDismiss();
      }
    }
  }, [action, id, version, onDismiss]);

  const handlePause = useCallback(() => {
    onInteractionStart?.();
  }, [onInteractionStart]);

  const handleResume = useCallback(() => {
    onInteractionEnd?.();
  }, [onInteractionEnd]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(visible && phase === 'visible' && dismissible)
        .onBegin(() => {
          runOnJS(handlePause)();
        })
        .onUpdate((e) => {
          if (e.translationY >= 0) {
            dragY.set(e.translationY);
          } else {
            dragY.set(Math.max(-8, e.translationY * 0.18));
          }
        })
        .onEnd((e) => {
          if (e.translationY > SWIPE_DISMISS_DISTANCE || e.velocityY > SWIPE_DISMISS_VELOCITY) {
            runOnJS(handleManualDismiss)();
          } else {
            dragY.set(reducedMotion ? 0 : withSpring(0, { damping: 22, stiffness: 280 }));
            runOnJS(handleResume)();
          }
        })
        .onFinalize((_e, success) => {
          if (!success && phase === 'visible') {
            dragY.set(reducedMotion ? 0 : withSpring(0, { damping: 22, stiffness: 280 }));
            runOnJS(handleResume)();
          }
        }),
    [
      visible,
      phase,
      dismissible,
      handlePause,
      handleManualDismiss,
      handleResume,
      reducedMotion,
      dragY,
    ]
  );

  // Standalone fallback auto-dismiss timer when mounted outside ToastProvider
  useEffect(() => {
    if (onExitCompleteRef.current) return;
    if (!visible || phase === 'exiting' || persistent || duration <= 0) return;

    const timer = setTimeout(() => {
      onDismissRef.current();
    }, duration);

    return () => clearTimeout(timer);
  }, [visible, phase, persistent, duration, id, version, message, title, type]);

  // iOS VoiceOver announcement (Android handles dynamic announcements via accessibilityLiveRegion)
  useEffect(() => {
    if (!visible || phase !== 'visible' || Platform.OS !== 'ios') return;
    const t = latestTitleRef.current?.trim();
    const announcement = t ? `${t}. ${latestMessageRef.current}` : latestMessageRef.current;
    AccessibilityInfo.announceForAccessibility(announcement);
  }, [visible, phase, id, version]);

  useEffect(() => {
    if (!visible) return;

    if (phase === 'visible') {
      exitCompletedForIdRef.current = null;
      dragY.set(0);
      if (reducedMotion) {
        translateY.set(0);
        scale.set(1);
        opacity.set(withTiming(1, { duration: 100 }));
      } else {
        translateY.set(20);
        scale.set(0.95);
        opacity.set(0);
        translateY.set(withSpring(0, { damping: 22, stiffness: 280, mass: 0.8 }));
        scale.set(withSpring(1, { damping: 22, stiffness: 280 }));
        opacity.set(withTiming(1, { duration: 150 }));
      }
      return;
    }

    const exitingId = id;
    const exitMs = reducedMotion ? 80 : TOAST_EXIT_DURATION_MS;
    const fallbackTimer = setTimeout(() => {
      notifyExitDone(exitingId);
    }, exitMs + 60);

    if (reducedMotion) {
      opacity.set(
        withTiming(0, { duration: exitMs }, (finished) => {
          if (finished) runOnJS(notifyExitDone)(exitingId);
        })
      );
    } else {
      opacity.set(withTiming(0, { duration: exitMs }));
      scale.set(withTiming(0.95, { duration: exitMs }));
      translateY.set(
        withTiming(16, { duration: exitMs }, (finished) => {
          if (finished) runOnJS(notifyExitDone)(exitingId);
        })
      );
    }

    return () => clearTimeout(fallbackTimer);
  }, [visible, phase, id, reducedMotion, translateY, dragY, scale, opacity, notifyExitDone]);

  const animatedContainerStyle = useAnimatedStyle(() => {
    const dragFade = dragY.value > 0 ? Math.max(0.35, 1 - dragY.value / 88) : 1;
    return {
      opacity: opacity.value * dragFade,
      transform: [{ translateY: translateY.value + dragY.value }, { scale: scale.value }],
    };
  });

  const animatedIndicatorStyle = useAnimatedStyle(() => ({
    transform: [{ scale: indicatorScale.value }],
  }));

  const animatedRepeatStyle = useAnimatedStyle(() => ({
    transform: [{ scale: repeatScale.value }],
  }));

  // Pop leading indicator when transitioning in-place (e.g. loading spinner -> checkmark/error)
  useEffect(() => {
    if (!visible || phase !== 'visible') {
      prevIndicatorKeyRef.current = null;
      return;
    }
    const indicatorKey = `${id}:${type}:${String(icon ?? '')}`;
    const prev = prevIndicatorKeyRef.current;
    prevIndicatorKeyRef.current = indicatorKey;

    if (prev && prev !== indicatorKey && prev.startsWith(`${id}:`) && !reducedMotion) {
      indicatorScale.set(0.68);
      indicatorScale.set(
        withSequence(
          withSpring(1.16, { damping: 13, stiffness: 360 }),
          withSpring(1, { damping: 18, stiffness: 280 })
        )
      );
    } else {
      indicatorScale.set(1);
    }
  }, [visible, phase, id, type, icon, reducedMotion, indicatorScale]);

  // Tactile micro-pop when ×N repeat counter increments
  useEffect(() => {
    if (!visible || phase !== 'visible' || typeof repeatCount !== 'number' || repeatCount <= 1) {
      prevRepeatKeyRef.current = null;
      return;
    }
    const repeatKey = `${id}:${repeatCount}`;
    const prev = prevRepeatKeyRef.current;
    prevRepeatKeyRef.current = repeatKey;

    if (prev !== repeatKey && !reducedMotion) {
      repeatScale.set(0.75);
      repeatScale.set(
        withSequence(
          withSpring(1.14, { damping: 14, stiffness: 360 }),
          withSpring(1, { damping: 18, stiffness: 280 })
        )
      );
    } else {
      repeatScale.set(1);
    }
  }, [visible, phase, id, repeatCount, reducedMotion, repeatScale]);

  const capsuleLayoutTransition = useMemo(
    () =>
      reducedMotion
        ? undefined
        : LinearTransition.springify().damping(22).stiffness(280).mass(0.85),
    [reducedMotion]
  );

  if (!visible) return null;

  const accessibilitySummary = [title, message, pointsBadge].filter(Boolean).join('. ');
  const leadingIndicator = renderLeadingIndicator(
    type,
    icon,
    visuals.badgeBg,
    visuals.badgeFg,
    dotSize
  );
  const hasLeading = Boolean(leadingIndicator);
  const padLeft = hasLeading
    ? isSmallPhone
      ? PrimitiveTokens.space['2_5']
      : isTablet
        ? PrimitiveTokens.space['3_5']
        : PrimitiveTokens.space[3]
    : isSmallPhone
      ? PrimitiveTokens.space['3_5']
      : PrimitiveTokens.space[4];
  const padRight = isSmallPhone
    ? PrimitiveTokens.space['3_5']
    : isTablet
      ? PrimitiveTokens.space[4]
      : PrimitiveTokens.space[4];
  const padVertical = isRichCard
    ? isSmallPhone
      ? PrimitiveTokens.space[2]
      : isTablet
        ? PrimitiveTokens.space[3]
        : PrimitiveTokens.space['2_5']
    : isSmallPhone
      ? PrimitiveTokens.space[2]
      : isTablet
        ? PrimitiveTokens.space['2_5']
        : PrimitiveTokens.space[2];

  const actionControl = action ? (
    actionVariant === 'pill' ? (
      <Pressable
        onPress={handleActionPress}
        onPressIn={handlePause}
        onPressOut={handleResume}
        hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel={action.label}
        accessibilityHint={action.accessibilityHint || `Runs ${action.label} action`}
        style={({ pressed }) => [
          styles.actionPill,
          {
            backgroundColor: visuals.chipBg,
            borderColor: visuals.chipBorderColor,
          },
          pressed && styles.pressed,
        ]}>
        <Text style={[styles.actionPillText, { color: visuals.chipTextColor }]}>
          {action.label}
        </Text>
      </Pressable>
    ) : (
      <View style={[styles.textActionGroup, stackActionFooter && styles.textActionGroupStacked]}>
        {!stackActionFooter ? (
          <View style={[styles.divider, { backgroundColor: visuals.dividerColor }]} />
        ) : null}
        <Pressable
          onPress={handleActionPress}
          onPressIn={handlePause}
          onPressOut={handleResume}
          hitSlop={{ top: 14, bottom: 14, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          accessibilityHint={action.accessibilityHint || `Runs ${action.label} action`}
          style={({ pressed }) => [styles.actionTextBtn, pressed && styles.pressed]}>
          <Text style={[styles.actionLinkText, { color: visuals.actionTextColor }]}>
            {action.label}
          </Text>
        </Pressable>
      </View>
    )
  ) : null;

  const hasInteractiveChildren = Boolean(actionControl || effectiveShowClose);
  const alertAccessibilityHint =
    dismissible && effectiveDismissOnPress
      ? 'Tap or swipe down to dismiss'
      : dismissible
        ? 'Swipe down to dismiss'
        : undefined;
  const bodyStyle = [
    styles.pressableBody,
    {
      minHeight: minPillHeight,
      paddingLeft: padLeft,
      paddingRight: padRight,
      paddingVertical: padVertical,
    },
  ];
  const alertBodyNodes = (
    <>
      {leadingIndicator ? (
        <Animated.View style={[styles.indicatorWrap, animatedIndicatorStyle]}>
          {leadingIndicator}
        </Animated.View>
      ) : null}

      <View style={styles.textCol}>
        {hasTitle ? (
          <Text
            style={[
              styles.titleText,
              {
                color: visuals.titleColor,
                fontSize: titleFontSize,
                lineHeight: titleLineHeight,
              },
            ]}
            numberOfLines={1}>
            {title}
          </Text>
        ) : null}
        <Text
          style={[
            hasTitle
              ? [
                  styles.messageWithTitle,
                  { fontSize: subtitleFontSize, lineHeight: subtitleLineHeight },
                ]
              : [styles.messageSolo, { fontSize: soloFontSize, lineHeight: soloLineHeight }],
            { color: visuals.messageColor },
          ]}>
          {message}
        </Text>
      </View>

      {pointsBadge ? (
        <View
          style={[
            styles.pointsChip,
            {
              backgroundColor: visuals.chipBg,
              borderColor: visuals.chipBorderColor,
            },
          ]}>
          <Text style={[styles.pointsText, { color: visuals.chipTextColor }]}>
            {pointsBadge}
          </Text>
        </View>
      ) : null}

      {showRepeatChip ? (
        <Animated.View
          style={[
            styles.repeatChip,
            { backgroundColor: visuals.repeatBg },
            animatedRepeatStyle,
          ]}>
          <Text style={[styles.repeatText, { color: visuals.repeatTextColor }]}>
            ×{repeatCount}
          </Text>
        </Animated.View>
      ) : null}
    </>
  );

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.overlay,
        {
          bottom: resolvedBottomOffset,
          paddingLeft: leftInset,
          paddingRight: rightInset,
        },
      ]}>
      <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.gestureOuter, { maxWidth }, animatedContainerStyle]}>
          <Animated.View
            layout={capsuleLayoutTransition}
            style={[
              styles.capsuleShadow,
              {
                borderRadius: isRichCard ? PrimitiveTokens.radius.xl : PrimitiveTokens.radius.full,
                backgroundColor: visuals.surfaceBg,
                shadowColor: '#000000',
                shadowOffset: { width: 0, height: 8 },
                shadowOpacity: theme.isDark ? 0.42 : 0.14,
                shadowRadius: 16,
                elevation: 16,
              },
            ]}>
            <View
              style={[
                styles.capsule,
                {
                  borderRadius: isRichCard ? PrimitiveTokens.radius.xl : PrimitiveTokens.radius.full,
                  borderColor: visuals.borderColor,
                },
              ]}>
              {hasInteractiveChildren ? (
              <View
                accessible={false}
                onTouchStart={onInteractionStart ? handlePause : undefined}
                onTouchEnd={onInteractionEnd ? handleResume : undefined}
                onTouchCancel={onInteractionEnd ? handleResume : undefined}
                style={bodyStyle}>
                <View style={[styles.mainRow, { gap: rowGap }]}>
                  {effectiveDismissOnPress ? (
                    <Pressable
                      accessible={true}
                      onPress={handleManualDismiss}
                      onPressIn={handlePause}
                      onPressOut={handleResume}
                      hitSlop={{ top: 5, bottom: 5, left: 4, right: 4 }}
                      accessibilityRole="alert"
                      accessibilityLiveRegion={visuals.liveRegion}
                      accessibilityLabel={accessibilitySummary}
                      accessibilityHint={alertAccessibilityHint}
                      style={[styles.alertContentRow, { gap: rowGap }]}>
                      {alertBodyNodes}
                    </Pressable>
                  ) : (
                    <View
                      accessible={true}
                      accessibilityRole="alert"
                      accessibilityLiveRegion={visuals.liveRegion}
                      accessibilityLabel={accessibilitySummary}
                      accessibilityHint={alertAccessibilityHint}
                      style={[styles.alertContentRow, { gap: rowGap }]}>
                      {alertBodyNodes}
                    </View>
                  )}

                  {!stackActionFooter ? actionControl : null}

                  {effectiveShowClose ? (
                    <Pressable
                      onPress={handleManualDismiss}
                      onPressIn={handlePause}
                      onPressOut={handleResume}
                      hitSlop={{ top: 13, bottom: 13, left: 13, right: 13 }}
                      accessibilityRole="button"
                      accessibilityLabel="Dismiss notification"
                      accessibilityHint="Closes this notification"
                      style={({ pressed }) => [
                        styles.closeBtn,
                        { borderColor: visuals.dividerColor },
                        pressed && styles.pressed,
                      ]}>
                      <Ionicons name="close" size={14} color={visuals.closeColor} />
                    </Pressable>
                  ) : null}
                </View>

                {stackActionFooter && actionControl ? (
                  <View style={styles.stackedActionFooter}>{actionControl}</View>
                ) : null}
              </View>
            ) : effectiveDismissOnPress ? (
              <Pressable
                accessible={true}
                onPress={handleManualDismiss}
                onPressIn={handlePause}
                onPressOut={handleResume}
                hitSlop={{ top: 5, bottom: 5, left: 4, right: 4 }}
                accessibilityRole="alert"
                accessibilityLiveRegion={visuals.liveRegion}
                accessibilityLabel={accessibilitySummary}
                accessibilityHint={alertAccessibilityHint}
                style={bodyStyle}>
                <View style={[styles.mainRow, { gap: rowGap }]}>{alertBodyNodes}</View>
              </Pressable>
            ) : (
              <View
                accessible={true}
                onTouchStart={onInteractionStart ? handlePause : undefined}
                onTouchEnd={onInteractionEnd ? handleResume : undefined}
                onTouchCancel={onInteractionEnd ? handleResume : undefined}
                accessibilityRole="alert"
                accessibilityLiveRegion={visuals.liveRegion}
                accessibilityLabel={accessibilitySummary}
                accessibilityHint={alertAccessibilityHint}
                style={bodyStyle}>
                <View style={[styles.mainRow, { gap: rowGap }]}>{alertBodyNodes}</View>
              </View>
            )}
            </View>
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 990,
  },
  gestureOuter: {
    alignSelf: 'center',
  },
  capsuleShadow: {
    alignSelf: 'center',
    maxWidth: '100%',
  },
  capsule: {
    alignSelf: 'center',
    maxWidth: '100%',
    borderWidth: 1,
    overflow: 'hidden',
  },
  pressableBody: {
    justifyContent: 'center',
    minWidth: 0,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minWidth: 0,
  },
  alertContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minWidth: 0,
  },
  indicatorWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stackedActionFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: PrimitiveTokens.space['1_5'],
  },
  statusCircle: {
    width: 20,
    height: 20,
    borderRadius: PrimitiveTokens.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  loadingSlot: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  glyphSymbol: {
    fontFamily: PrimitiveTokens.font.family.extrabold,
    fontSize: 11.5,
    lineHeight: 13.5,
    includeFontPadding: false,
    textAlign: 'center',
    textAlignVertical: 'center',
  },
  textCol: {
    flexShrink: 1,
    minWidth: 0,
    justifyContent: 'center',
    gap: PrimitiveTokens.space['0_5'],
  },
  titleText: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 13.5,
    lineHeight: 17,
    letterSpacing: -0.2,
    textAlign: 'left',
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  messageSolo: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 13.5,
    lineHeight: 17,
    letterSpacing: -0.15,
    textAlign: 'left',
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  messageWithTitle: {
    fontFamily: PrimitiveTokens.font.family.regular,
    fontSize: 12.5,
    lineHeight: 16,
    letterSpacing: -0.1,
    textAlign: 'left',
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  pointsChip: {
    paddingHorizontal: PrimitiveTokens.space[2],
    paddingVertical: 3,
    borderRadius: PrimitiveTokens.radius.full,
    borderWidth: 1,
    flexShrink: 0,
  },
  pointsText: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 11.5,
    lineHeight: 14,
    letterSpacing: -0.1,
    includeFontPadding: false,
  },
  repeatChip: {
    paddingHorizontal: PrimitiveTokens.space['1_5'],
    paddingVertical: 3,
    borderRadius: PrimitiveTokens.radius.full,
    flexShrink: 0,
  },
  repeatText: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 11.5,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  actionPill: {
    paddingHorizontal: PrimitiveTokens.space['2_5'],
    paddingVertical: PrimitiveTokens.space[1],
    borderRadius: PrimitiveTokens.radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  actionPillText: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: -0.1,
    includeFontPadding: false,
  },
  textActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: PrimitiveTokens.space['2_5'],
    marginLeft: PrimitiveTokens.space['0_5'],
  },
  textActionGroupStacked: {
    gap: 0,
    marginLeft: 0,
  },
  divider: {
    width: 1,
    height: 18,
  },
  actionTextBtn: {
    paddingVertical: PrimitiveTokens.space['0_5'],
    paddingHorizontal: PrimitiveTokens.space['0_5'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLinkText: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 13,
    lineHeight: 17,
    letterSpacing: -0.15,
    includeFontPadding: false,
  },
  closeBtn: {
    width: 22,
    height: 22,
    borderRadius: PrimitiveTokens.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    borderWidth: 1,
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.97 }],
  },
});
