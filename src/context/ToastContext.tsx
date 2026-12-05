import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  type KeyboardEvent,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Toast } from '@/components/ui/Toast';
import { getFloatingTabBarMetrics } from '@/components/ui/FloatingTabBar';
import { ComponentTokens } from '@/theme/tokens.generated';
import type {
  ToastApi,
  ToastOptions,
  ToastRecord,
  ToastShowInput,
  ToastType,
} from '@/types/toast';
import {
  type ToastQueueState,
  completeToastExit,
  createInitialToastQueueState,
  dismissAllToasts,
  enqueueToast,
  requestDismissToast,
} from './toastQueue';

interface ToastOverlayContextValue {
  activeToast: ToastRecord | null;
  topBannerHeight: number;
  setTopBannerHeight: (height: number) => void;
}

const ToastApiContext = createContext<ToastApi | null>(null);
const ToastOverlayContext = createContext<ToastOverlayContextValue | null>(null);

const MIN_RESUME_TIMER_MS = 650;

export interface ToastProviderProps {
  children: React.ReactNode;
  /** Suppresses visual display and pauses auto-dismiss timers (e.g. during active alarm modal). */
  suppressed?: boolean;
}

export function ToastProvider({ children, suppressed = false }: ToastProviderProps) {
  const [queueState, setQueueState] = useState<ToastQueueState>(createInitialToastQueueState);
  const [topBannerHeight, setTopBannerHeightState] = useState(0);

  const stateRef = useRef<ToastQueueState>(queueState);
  const suppressedRef = useRef<boolean>(suppressed);

  useLayoutEffect(() => {
    suppressedRef.current = suppressed;
  }, [suppressed]);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deadlineRef = useRef<number>(0);
  const remainingMsRef = useRef<number>(0);
  const pausedByInteractionRef = useRef<boolean>(false);
  const activeTimedKeyRef = useRef<string | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const commitState = useCallback((next: ToastQueueState) => {
    stateRef.current = next;
    setQueueState(next);
  }, []);

  const dismiss = useCallback(
    (id?: string) => {
      const targetId = id ?? stateRef.current.active?.toast.id;
      const { state: next, startedExit } = requestDismissToast(stateRef.current, targetId);
      if (startedExit) {
        clearTimer();
        pausedByInteractionRef.current = false;
        remainingMsRef.current = 0;
        deadlineRef.current = 0;
      }
      if (next !== stateRef.current) {
        commitState(next);
      }
    },
    [clearTimer, commitState]
  );

  const scheduleTimerForActive = useCallback(
    (resetDuration: boolean) => {
      clearTimer();

      const active = stateRef.current.active;
      if (!active || active.phase !== 'visible') {
        activeTimedKeyRef.current = null;
        remainingMsRef.current = 0;
        deadlineRef.current = 0;
        return;
      }

      const toast = active.toast;
      if (toast.persistent || toast.duration <= 0) {
        activeTimedKeyRef.current = null;
        remainingMsRef.current = 0;
        deadlineRef.current = 0;
        return;
      }

      const timerKey = `${toast.id}:${toast.version}`;
      if (resetDuration || activeTimedKeyRef.current !== timerKey || remainingMsRef.current <= 0) {
        activeTimedKeyRef.current = timerKey;
        remainingMsRef.current = toast.duration;
      }

      if (pausedByInteractionRef.current || suppressedRef.current) {
        return;
      }

      const waitMs = Math.max(MIN_RESUME_TIMER_MS, remainingMsRef.current);
      deadlineRef.current = Date.now() + waitMs;
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        dismiss(toast.id);
      }, waitMs);
    },
    [clearTimer, dismiss]
  );

  const show = useCallback(
    (input: ToastShowInput): string => {
      const prevActive = stateRef.current.active;
      const { state: next, toastId, shouldRestartTimer } = enqueueToast(stateRef.current, input);
      commitState(next);

      if (shouldRestartTimer) {
        pausedByInteractionRef.current = false;
        scheduleTimerForActive(true);
      } else if (!prevActive && next.active) {
        pausedByInteractionRef.current = false;
        scheduleTimerForActive(true);
      }

      return toastId;
    },
    [commitState, scheduleTimerForActive]
  );

  const dismissAll = useCallback(() => {
    clearTimer();
    pausedByInteractionRef.current = false;
    remainingMsRef.current = 0;
    deadlineRef.current = 0;
    const next = dismissAllToasts(stateRef.current);
    if (next !== stateRef.current) {
      commitState(next);
    }
  }, [clearTimer, commitState]);

  const pause = useCallback(
    (id?: string) => {
      const active = stateRef.current.active;
      if (!active || active.phase !== 'visible') return;
      if (id && active.toast.id !== id) return;
      if (pausedByInteractionRef.current) return;

      pausedByInteractionRef.current = true;
      if (deadlineRef.current > 0) {
        remainingMsRef.current = Math.max(MIN_RESUME_TIMER_MS, deadlineRef.current - Date.now());
      }
      clearTimer();
    },
    [clearTimer]
  );

  const resume = useCallback(
    (id?: string) => {
      const active = stateRef.current.active;
      if (!pausedByInteractionRef.current) return;
      if (id && active?.toast.id !== id) return;

      pausedByInteractionRef.current = false;
      scheduleTimerForActive(false);
    },
    [scheduleTimerForActive]
  );

  const handleExitComplete = useCallback(
    (exitedId: string) => {
      const { state: next, dismissedToast, promotedToast } = completeToastExit(
        stateRef.current,
        exitedId
      );
      if (next !== stateRef.current) {
        commitState(next);
      }
      if (dismissedToast?.onDismiss) {
        try {
          dismissedToast.onDismiss();
        } catch {
          // Guard caller cleanup errors
        }
      }
      if (
        promotedToast &&
        stateRef.current.active?.toast.id === promotedToast.id &&
        stateRef.current.active.phase === 'visible' &&
        stateRef.current.active.toast.version === promotedToast.version
      ) {
        pausedByInteractionRef.current = false;
        scheduleTimerForActive(true);
      }
    },
    [commitState, scheduleTimerForActive]
  );

  // Pause/resume active toast timer cleanly when suppressed changes (e.g. AlarmRingingModal)
  useEffect(() => {
    const active = stateRef.current.active;
    if (!active || active.phase !== 'visible' || active.toast.persistent) return;

    if (suppressed) {
      if (deadlineRef.current > 0) {
        remainingMsRef.current = Math.max(MIN_RESUME_TIMER_MS, deadlineRef.current - Date.now());
      }
      clearTimer();
    } else if (!pausedByInteractionRef.current) {
      scheduleTimerForActive(false);
    }
  }, [suppressed, clearTimer, scheduleTimerForActive]);

  // Clear pending timer on provider unmount
  useEffect(() => clearTimer, [clearTimer]);

  const createShorthand = useCallback(
    (type: ToastType) =>
      (message: string, options?: Omit<ToastOptions, 'type'>): string =>
        show({
          ...options,
          type,
          message,
        }),
    [show]
  );

  const setTopBannerHeight = useCallback((height: number) => {
    setTopBannerHeightState((prev) => (prev === height ? prev : height));
  }, []);

  const success = useMemo(() => createShorthand('success'), [createShorthand]);
  const error = useMemo(() => createShorthand('error'), [createShorthand]);
  const warning = useMemo(() => createShorthand('warning'), [createShorthand]);
  const info = useMemo(() => createShorthand('info'), [createShorthand]);
  const plain = useMemo(() => createShorthand('plain'), [createShorthand]);
  const alarm = useMemo(() => createShorthand('alarm'), [createShorthand]);
  const milestone = useMemo(() => createShorthand('milestone'), [createShorthand]);
  const loading = useMemo(() => createShorthand('loading'), [createShorthand]);
  const reminder = useMemo(() => createShorthand('reminder'), [createShorthand]);

  const apiValue = useMemo<ToastApi>(
    () => ({
      show,
      success,
      error,
      warning,
      info,
      plain,
      alarm,
      milestone,
      loading,
      reminder,
      dismiss,
      dismissAll,
      pause,
      resume,
    }),
    [
      show,
      success,
      error,
      warning,
      info,
      plain,
      alarm,
      milestone,
      loading,
      reminder,
      dismiss,
      dismissAll,
      pause,
      resume,
    ]
  );

  const overlayValue = useMemo<ToastOverlayContextValue>(
    () => ({
      activeToast: queueState.active?.toast ?? null,
      topBannerHeight,
      setTopBannerHeight,
    }),
    [queueState.active?.toast, topBannerHeight, setTopBannerHeight]
  );

  return (
    <ToastApiContext.Provider value={apiValue}>
      <ToastOverlayContext.Provider value={overlayValue}>
        {children}
        <ToastViewport
          activeSlot={queueState.active}
          suppressed={suppressed}
          onDismiss={dismiss}
          onExitComplete={handleExitComplete}
          onPause={pause}
          onResume={resume}
        />
      </ToastOverlayContext.Provider>
    </ToastApiContext.Provider>
  );
}

interface ToastViewportProps {
  activeSlot: ToastQueueState['active'];
  suppressed: boolean;
  onDismiss: (id?: string) => void;
  onExitComplete: (id: string) => void;
  onPause: (id?: string) => void;
  onResume: (id?: string) => void;
}

function ToastViewport({
  activeSlot,
  suppressed,
  onDismiss,
  onExitComplete,
  onPause,
  onResume,
}: ToastViewportProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const segments = useSegments();

  const [keyboardOverlap, setKeyboardOverlap] = useState(0);
  const keyboardHeightRef = useRef(0);
  const windowSizeRef = useRef({ width: windowWidth, height: windowHeight });
  const restingWindowRef = useRef({ width: windowWidth, height: windowHeight });
  const recentHeightDropRef = useRef<{
    before: number;
    after: number;
    at: number;
  } | null>(null);

  const syncKeyboardOverlap = useCallback((kbHeight: number) => {
    if (kbHeight <= 0) {
      setKeyboardOverlap((prev) => (prev === 0 ? prev : 0));
      return;
    }

    if (Platform.OS === 'android') {
      const current = windowSizeRef.current;
      const resting = restingWindowRef.current;
      const shrunkByResize =
        resting.width === current.width && resting.height - current.height > kbHeight * 0.5;
      const nextOverlap = shrunkByResize ? 0 : kbHeight;
      setKeyboardOverlap((prev) => (prev === nextOverlap ? prev : nextOverlap));
    } else {
      setKeyboardOverlap((prev) => (prev === kbHeight ? prev : kbHeight));
    }
  }, []);

  useLayoutEffect(() => {
    windowSizeRef.current = { width: windowWidth, height: windowHeight };
    const prev = restingWindowRef.current;

    if (prev.width !== windowWidth) {
      restingWindowRef.current = { width: windowWidth, height: windowHeight };
      recentHeightDropRef.current = null;
    } else if (keyboardHeightRef.current === 0) {
      if (windowHeight < prev.height) {
        recentHeightDropRef.current = {
          before: prev.height,
          after: windowHeight,
          at: Date.now(),
        };
      } else {
        recentHeightDropRef.current = null;
      }
      restingWindowRef.current = { width: windowWidth, height: windowHeight };
    }

    syncKeyboardOverlap(keyboardHeightRef.current);
  }, [windowWidth, windowHeight, syncKeyboardOverlap]);

  useEffect(() => {
    const handleShow = (e: KeyboardEvent) => {
      const kbHeight = Math.max(0, e.endCoordinates?.height ?? 0);
      if (kbHeight <= 0) return;

      keyboardHeightRef.current = kbHeight;
      const recentDrop = recentHeightDropRef.current;
      if (
        Platform.OS === 'android' &&
        recentDrop &&
        recentDrop.after === windowSizeRef.current.height &&
        Date.now() - recentDrop.at <= 500 &&
        recentDrop.before - recentDrop.after > kbHeight * 0.5
      ) {
        restingWindowRef.current = {
          width: windowSizeRef.current.width,
          height: recentDrop.before,
        };
      }
      recentHeightDropRef.current = null;
      syncKeyboardOverlap(kbHeight);
    };

    const handleHide = () => {
      keyboardHeightRef.current = 0;
      recentHeightDropRef.current = null;
      restingWindowRef.current = windowSizeRef.current;
      syncKeyboardOverlap(0);
    };

    const subs =
      Platform.OS === 'ios'
        ? [
            Keyboard.addListener('keyboardWillShow', handleShow),
            Keyboard.addListener('keyboardWillChangeFrame', handleShow),
            Keyboard.addListener('keyboardWillHide', handleHide),
          ]
        : [
            Keyboard.addListener('keyboardDidShow', handleShow),
            Keyboard.addListener('keyboardDidHide', handleHide),
          ];

    return () => {
      subs.forEach((sub) => sub.remove());
    };
  }, [syncKeyboardOverlap]);

  const activeToastId = activeSlot?.toast.id;

  const handleDismissActive = useCallback(() => {
    if (activeToastId) onDismiss(activeToastId);
  }, [activeToastId, onDismiss]);

  const handlePauseActive = useCallback(() => {
    if (activeToastId) onPause(activeToastId);
  }, [activeToastId, onPause]);

  const handleResumeActive = useCallback(() => {
    if (activeToastId) onResume(activeToastId);
  }, [activeToastId, onResume]);

  if (!activeSlot || suppressed) {
    return null;
  }

  const isOnTabScreen = segments[0] === '(tabs)';
  const tabMetrics = isOnTabScreen ? getFloatingTabBarMetrics(windowWidth, insets) : null;

  const baseBottomOffset = tabMetrics
    ? tabMetrics.topEdgeFromBottom + ComponentTokens.toast.bottomClearance
    : Math.max(insets.bottom, ComponentTokens.toast.bottomClearance) +
      ComponentTokens.toast.bottomClearance;

  const effectiveBottomOffset =
    keyboardOverlap > 0
      ? Math.max(baseBottomOffset, keyboardOverlap + ComponentTokens.toast.bottomClearance)
      : baseBottomOffset;

  const { toast, phase } = activeSlot;

  return (
    <Toast
      id={toast.id}
      version={toast.version}
      visible={true}
      phase={phase}
      title={toast.title}
      message={toast.message}
      type={toast.type}
      icon={toast.icon}
      pointsBadge={toast.pointsBadge}
      repeatCount={toast.repeatCount}
      action={toast.action}
      duration={toast.duration}
      persistent={toast.persistent}
      dismissible={toast.dismissible}
      showCloseButton={toast.showCloseButton}
      dismissOnPress={toast.dismissOnPress}
      bottomOffset={effectiveBottomOffset}
      onDismiss={handleDismissActive}
      onExitComplete={onExitComplete}
      onInteractionStart={handlePauseActive}
      onInteractionEnd={handleResumeActive}
    />
  );
}

const noopApi: ToastApi = {
  show: () => '',
  success: () => '',
  error: () => '',
  warning: () => '',
  info: () => '',
  plain: () => '',
  alarm: () => '',
  milestone: () => '',
  loading: () => '',
  reminder: () => '',
  dismiss: () => {},
  dismissAll: () => {},
  pause: () => {},
  resume: () => {},
};

const noopOverlay: ToastOverlayContextValue = {
  activeToast: null,
  topBannerHeight: 0,
  setTopBannerHeight: () => {},
};

/**
 * Access global Toast notification controls anywhere inside ToastProvider.
 * Stable callback references never cause unnecessary consumer re-renders when toasts change.
 */
export function useToast(): ToastApi {
  const ctx = useContext(ToastApiContext);
  if (!ctx) {
    return noopApi;
  }
  return ctx;
}

/**
 * Optional coordination hook for root banners (e.g. AppUpdatePrompt) to share overlay state.
 */
export function useToastOverlayCoordination(): ToastOverlayContextValue {
  return useContext(ToastOverlayContext) ?? noopOverlay;
}
