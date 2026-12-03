import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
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

function renderStatusGlyph(
  type: ToastType,
  customIcon: keyof typeof Ionicons.glyphMap | null | undefined,
  color: string
) {
  if (customIcon) {
    return <Ionicons name={customIcon} size={13} color={color} />;
  }

  switch (type) {
    case 'error':
      return <Ionicons name="close" size={13} color={color} />;
    case 'warning':
      return (
        <Text
          maxFontSizeMultiplier={1}
          style={[styles.glyphSymbol, { color }]}>
          !
        </Text>
      );
    case 'info':
      return (
        <Text
          maxFontSizeMultiplier={1}
          style={[styles.glyphSymbol, { color }]}>
          i
        </Text>
      );
    case 'reminder':
      return <Ionicons name="time" size={12.5} color={color} />;
    case 'success':
    default:
      return <Ionicons name="checkmark" size={13} color={color} />;
  }
}

/**
 * Apple-style Floating Capsule Toast
 * - Compact content-hugging pill centered cleanly at the bottom
 * - Solid circular status dot + crisp typography + hairline-separated inline CTA
 * - Minimal uncluttered chrome (swipe or tap to dismiss; close icon only when persistent)
 * - Safe-area, tab-bar, keyboard, reduced-motion, and accessibility compliant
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

  const effectiveShowClose = showCloseButton ?? (persistent && !action && dismissible);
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

  // Prevent duplicate Action callbacks on rapid double-tap
  const actionLockRef = useRef<string | null>(null);
  const exitCompletedForIdRef = useRef<string | null>(null);

  // Horizontal safe-area and adaptive capsule width
  const horizontalGutter = ComponentTokens.toast.horizontalGutter;
  const leftInset = Math.max(insets.left, horizontalGutter);
  const rightInset = Math.max(insets.right, horizontalGutter);
  const availableWidth = Math.max(220, windowWidth - leftInset - rightInset);
  const isSmallPhone = availableWidth < 330;
  const isTablet = windowWidth >= 768;
  const maxWidth = Math.min(
    availableWidth,
    isTablet ? ComponentTokens.toast.maxWidthTablet : ComponentTokens.toast.maxWidth
  );

  const resolvedBottomOffset =
    bottomOffset ?? Math.max(insets.bottom, 12) + ComponentTokens.toast.bottomClearance;

  const hasTitle = Boolean(title && title.trim().length > 0);
  const visuals = useMemo(
    () => resolveToastVisuals(type, theme, hasTitle),
    [type, theme, hasTitle]
  );

  // Keep CTA inline like Apple capsule ("Couldn't send message | Retry") unless message is very long on narrow phones
  const stackActionRow = Boolean(
    action &&
      (hasTitle ||
        (isSmallPhone && message.trim().length > 34) ||
        message.trim().length > 62)
  );

  const translateY = useSharedValue(reducedMotion ? 0 : 20);
  const dragY = useSharedValue(0);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(reducedMotion ? 1 : 0.96);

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

  // Swipe-down gesture to dismiss + automatic pause while holding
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

  // Standalone fallback auto-dismiss timer when rendered without ToastProvider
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

  // Enter / Exit animation lifecycle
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

  if (!visible) return null;

  const accessibilitySummary = hasTitle ? `${title}: ${message}` : message;

  const inlineAction = action ? (
    <View style={[styles.actionGroup, stackActionRow && styles.actionGroupStacked]}>
      {!stackActionRow ? (
        <View style={[styles.divider, { backgroundColor: visuals.dividerColor }]} />
      ) : null}
      <Pressable
        onPress={handleActionPress}
        onPressIn={handlePause}
        onPressOut={handleResume}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        accessibilityRole="button"
        accessibilityLabel={action.label}
        accessibilityHint={action.accessibilityHint || `Runs ${action.label} action`}
        style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}>
        <Text style={[styles.actionText, { color: visuals.actionTextColor }]}>
          {action.label}
        </Text>
      </Pressable>
    </View>
  ) : null;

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
        <Animated.View
          style={[
            styles.capsule,
            theme.shadows.lg,
            {
              maxWidth,
              minHeight: ComponentTokens.toast.minHeight,
              backgroundColor: visuals.surfaceBg,
              borderColor: visuals.borderColor,
            },
            animatedContainerStyle,
          ]}>
          <Pressable
            disabled={!effectiveDismissOnPress && !onInteractionStart}
            onPress={effectiveDismissOnPress ? handleManualDismiss : undefined}
            onPressIn={handlePause}
            onPressOut={handleResume}
            hitSlop={effectiveDismissOnPress ? { top: 4, bottom: 4, left: 4, right: 4 } : undefined}
            accessibilityRole="alert"
            accessibilityLiveRegion={visuals.liveRegion}
            accessibilityLabel={accessibilitySummary}
            accessibilityHint={
              dismissible && effectiveDismissOnPress
                ? 'Tap or swipe down to dismiss'
                : dismissible
                  ? 'Swipe down to dismiss'
                  : undefined
            }
            style={styles.pressableBody}>
            <View style={styles.mainRow}>
              {icon !== null ? (
                <View
                  style={[styles.statusCircle, { backgroundColor: visuals.badgeBg }]}
                  accessible={false}>
                  {renderStatusGlyph(type, icon, visuals.badgeFg)}
                </View>
              ) : null}

              <View style={styles.textCol}>
                {hasTitle ? (
                  <Text
                    style={[styles.titleText, { color: visuals.titleColor }]}
                    numberOfLines={1}>
                    {title}
                  </Text>
                ) : null}
                <Text
                  style={[
                    hasTitle ? styles.messageWithTitle : styles.messageSolo,
                    { color: visuals.messageColor },
                  ]}>
                  {message}
                </Text>
              </View>

              {!stackActionRow ? inlineAction : null}

              {effectiveShowClose ? (
                <Pressable
                  onPress={handleManualDismiss}
                  onPressIn={handlePause}
                  onPressOut={handleResume}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss notification"
                  accessibilityHint="Closes this notification"
                  style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}>
                  <Ionicons name="close" size={15} color={visuals.closeColor} />
                </Pressable>
              ) : null}
            </View>

            {stackActionRow ? inlineAction : null}
          </Pressable>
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
  capsule: {
    alignSelf: 'center',
    borderRadius: PrimitiveTokens.radius.xl,
    borderWidth: 1,
  },
  pressableBody: {
    paddingVertical: PrimitiveTokens.space['2_5'],
    paddingLeft: PrimitiveTokens.space[3],
    paddingRight: PrimitiveTokens.space[4],
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space['2_5'],
  },
  statusCircle: {
    width: 21,
    height: 21,
    borderRadius: PrimitiveTokens.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  glyphSymbol: {
    fontFamily: PrimitiveTokens.font.family.extrabold,
    fontSize: 12,
    lineHeight: 14,
    includeFontPadding: false,
    textAlign: 'center',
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
    includeFontPadding: false,
  },
  messageSolo: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 14,
    lineHeight: 19,
    letterSpacing: -0.2,
    includeFontPadding: false,
  },
  messageWithTitle: {
    fontFamily: PrimitiveTokens.font.family.medium,
    fontSize: 13,
    lineHeight: 17.5,
    letterSpacing: -0.1,
    includeFontPadding: false,
  },
  actionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: PrimitiveTokens.space[3],
    marginLeft: PrimitiveTokens.space['0_5'],
  },
  actionGroupStacked: {
    justifyContent: 'flex-end',
    marginTop: PrimitiveTokens.space['1_5'],
    marginLeft: 0,
  },
  divider: {
    width: 1,
    height: 16,
  },
  actionBtn: {
    paddingVertical: PrimitiveTokens.space['0_5'],
    paddingHorizontal: PrimitiveTokens.space['0_5'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 14,
    lineHeight: 18,
    letterSpacing: -0.2,
    includeFontPadding: false,
  },
  closeBtn: {
    width: 24,
    height: 24,
    borderRadius: PrimitiveTokens.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginLeft: PrimitiveTokens.space['0_5'],
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.97 }],
  },
});
