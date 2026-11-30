import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useRef,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { CircadianAlarmConfig, DEFAULT_ALARM_CONFIG } from '../types/alarm';
import { RoutineActivity, RoutineData, SaveRoutineInput } from '../types/routine';
import { alarmScheduler, type AlarmNotificationData } from '../services/alarmScheduler';
import { alarmAudio } from '../services/alarmAudio';
import { getAlarmCountdown, getNextAlarmDate } from '../utils/circadianAlarm';
import { routineService, getTodayDateString } from '@/services/routine';
import { getVerifiedSession, offlineQueue } from '@/utils/offlineQueue';
import { Storage } from '@/utils/storage';
import { useAuth } from '@/context/AuthContext';

export type AlarmRoutineSyncStatus =
  | 'idle'
  | 'synced'
  | 'offline_queued'
  | 'offline_quarantined'
  | 'save_failed';

export type AlarmSyncIssue =
  | 'permission_denied'
  | 'exact_alarm_denied'
  | 'schedule_failed'
  | null;

interface AlarmContextType {
  config: CircadianAlarmConfig;
  updateConfig: (updates: Partial<CircadianAlarmConfig>) => Promise<void>;
  toggleAlarm: (enabled: boolean) => Promise<void>;
  isRinging: boolean;
  dismissAlarm: (opts?: { waterLogged?: number }) => Promise<void>;
  snoozeAlarm: (minutes?: number) => Promise<boolean>;
  triggerTestAlarm: () => Promise<void>;
  countdownText: string;
  snoozeCount: number;
  maxSnoozes: number;
  alarmSyncIssue: AlarmSyncIssue;
  lastRoutineSyncStatus: AlarmRoutineSyncStatus;
  lastRoutineSyncError: string | null;
}

const AlarmContext = createContext<AlarmContextType | null>(null);

const MAX_SNOOZES = 3;

interface LocalRoutineFallback {
  pending: Partial<RoutineData> | null;
  cached: RoutineData | null;
}

function getRoutineCacheKey(userId: string, dateKey: string): string {
  return `cached_routine_${userId}_${dateKey}`;
}

export function getDisabledDefaultAlarmConfig(): CircadianAlarmConfig {
  return { ...DEFAULT_ALARM_CONFIG, enabled: false };
}

export async function readOwnerRoutineFallback(
  ownerUserId: string,
  dateKey: string
): Promise<LocalRoutineFallback> {
  let pending: Partial<RoutineData> | null = null;
  let cached: RoutineData | null = null;

  try {
    const pendingMap = await offlineQueue.getAllPendingRoutines(ownerUserId);
    const entry = pendingMap[dateKey];
    if (entry && entry.userId === ownerUserId && entry.data) {
      pending = entry.data;
    }
  } catch {
    pending = null;
  }

  try {
    const rawCache = await Storage.getItem(getRoutineCacheKey(ownerUserId, dateKey));
    if (rawCache) {
      const parsed = JSON.parse(rawCache) as RoutineData;
      if (parsed && (!parsed.user || parsed.user === ownerUserId)) {
        cached = parsed;
      }
    }
  } catch {
    cached = null;
  }

  return { pending, cached };
}

export function mergeAlarmRoutineBase(
  serverRoutine: RoutineData | null,
  fetchSucceeded: boolean,
  fallback: LocalRoutineFallback
): Partial<RoutineData> | null {
  if (fetchSucceeded && serverRoutine) {
    if (!fallback.pending) return serverRoutine;
    return {
      ...serverRoutine,
      ...fallback.pending,
      activities: fallback.pending.activities || serverRoutine.activities,
    };
  }

  if (fallback.cached && fallback.pending) {
    return {
      ...fallback.cached,
      ...fallback.pending,
      activities: fallback.pending.activities || fallback.cached.activities,
    };
  }

  return fallback.pending || fallback.cached || null;
}

export function buildAlarmRoutinePayload(params: {
  date: string;
  baseRoutine: Partial<RoutineData> | null;
  additionalWater: number;
  alarmTime: string;
}): SaveRoutineInput {
  const { date, baseRoutine, additionalWater, alarmTime } = params;
  const wakeUpTime = baseRoutine?.wakeUpTime || alarmTime;

  const hasBaseWater = typeof baseRoutine?.waterIntake === 'number';
  const computedWater = hasBaseWater
    ? Math.round(((baseRoutine!.waterIntake as number) + additionalWater) * 100) / 100
    : additionalWater > 0
      ? Math.round(additionalWater * 100) / 100
      : undefined;

  const studyHours =
    typeof baseRoutine?.studyHours === 'number' ? baseRoutine.studyHours : undefined;
  const activities: RoutineActivity[] | undefined = Array.isArray(baseRoutine?.activities)
    ? baseRoutine.activities
    : undefined;

  return {
    date,
    wakeUpTime,
    ...(typeof computedWater === 'number' ? { waterIntake: computedWater } : {}),
    ...(typeof studyHours === 'number' ? { studyHours } : {}),
    ...(activities ? { activities } : {}),
  };
}

export function AlarmProvider({ children }: { children: ReactNode }) {
  const { user, isLoading: isAuthLoading } = useAuth();
  const activeUserId = user?._id;

  const [prevUserId, setPrevUserId] = useState<string | undefined>(activeUserId);
  const [config, setConfig] = useState<CircadianAlarmConfig>(() => getDisabledDefaultAlarmConfig());
  const [configOwnerId, setConfigOwnerId] = useState<string | undefined>(undefined);
  const [isRinging, setIsRinging] = useState(false);
  const [countdownText, setCountdownText] = useState('Alarm Off');
  const [snoozeCount, setSnoozeCount] = useState(0);
  const [alarmSyncIssue, setAlarmSyncIssue] = useState<AlarmSyncIssue>(null);
  const [lastRoutineSyncStatus, setLastRoutineSyncStatus] =
    useState<AlarmRoutineSyncStatus>('idle');
  const [lastRoutineSyncError, setLastRoutineSyncError] = useState<string | null>(null);

  // Synchronously reset visible alarm state before child render when user changes/logs out
  if (activeUserId !== prevUserId) {
    setPrevUserId(activeUserId);
    setConfig(getDisabledDefaultAlarmConfig());
    setConfigOwnerId(undefined);
    setIsRinging(false);
    setCountdownText('Alarm Off');
    setSnoozeCount(0);
    setLastRoutineSyncStatus('idle');
    setLastRoutineSyncError(null);
  }

  // Synchronous ownership, generation, timer, and dedup refs
  const isMountedRef = useRef<boolean>(true);
  const activeUserIdRef = useRef<string | undefined>(activeUserId);
  const prevLayoutUserIdRef = useRef<string | undefined>(activeUserId);
  const isAuthLoadingRef = useRef<boolean>(isAuthLoading);
  const activeConfigOwnerRef = useRef<string | undefined>(undefined);
  const authGenerationRef = useRef<number>(0);
  const configRef = useRef<CircadianAlarmConfig>(getDisabledDefaultAlarmConfig());
  const isRingingRef = useRef<boolean>(false);
  const lastDismissedRef = useRef<{ date: string; time: string } | null>(null);
  const snoozedUntilRef = useRef<number | null>(null);
  const snoozeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeDismissOpRef = useRef<string | null>(null);
  const dismissSeqRef = useRef<number>(0);
  const pendingNotificationOwnerRef = useRef<string | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (snoozeTimerRef.current) {
        clearTimeout(snoozeTimerRef.current);
        snoozeTimerRef.current = null;
      }
      alarmAudio.stop().catch(() => {});
    };
  }, []);

  // Synchronously align ownership refs and stop/reset previous user's active alarm state on switch/logout
  useLayoutEffect(() => {
    isAuthLoadingRef.current = isAuthLoading;
    if (prevLayoutUserIdRef.current !== activeUserId) {
      const previousUserId = prevLayoutUserIdRef.current;
      const hadPreviousUser = previousUserId !== undefined;
      prevLayoutUserIdRef.current = activeUserId;
      activeUserIdRef.current = activeUserId;
      activeConfigOwnerRef.current = undefined;
      authGenerationRef.current += 1;
      alarmScheduler.invalidatePendingNotifications();
      configRef.current = getDisabledDefaultAlarmConfig();
      isRingingRef.current = false;
      lastDismissedRef.current = null;
      snoozedUntilRef.current = null;
      activeDismissOpRef.current = null;
      if (hadPreviousUser) {
        pendingNotificationOwnerRef.current = null;
      }

      if (snoozeTimerRef.current) {
        clearTimeout(snoozeTimerRef.current);
        snoozeTimerRef.current = null;
      }
      alarmAudio.stop().catch(() => {});
      if (previousUserId) {
        alarmScheduler
          .cancelScheduledAlarms({ ownerId: previousUserId, includeReminders: true })
          .catch(() => {});
      }
    } else {
      activeUserIdRef.current = activeUserId;
    }
  }, [activeUserId, isAuthLoading]);

  const hasSameOwnerAndGeneration = useCallback((ownerId: string, expectedGen: number): boolean => {
    return (
      isMountedRef.current &&
      activeUserIdRef.current === ownerId &&
      authGenerationRef.current === expectedGen
    );
  }, []);

  // Central trigger function: starts ringing modal and audio only for verified owner
  const triggerAlarm = useCallback(async () => {
    const ownerId = activeUserIdRef.current;
    if (!ownerId || activeConfigOwnerRef.current !== ownerId) return;
    if (isRingingRef.current) return;

    const expectedGen = authGenerationRef.current;
    isRingingRef.current = true;
    setIsRinging(true);
    try {
      await alarmAudio.startRinging(
        configRef.current.sound || 'sunrise-forest',
        configRef.current.gradualRampMinutes ?? 0
      );
    } catch {
      // Audio playback fallback
    }
    if (!hasSameOwnerAndGeneration(ownerId, expectedGen)) {
      alarmAudio.stop().catch(() => {});
    }
  }, [hasSameOwnerAndGeneration]);

  const verifyActiveOwnerSession = useCallback(
    async (
      ownerId: string,
      expectedGen: number,
      expectedToken?: string
    ) => {
      if (!hasSameOwnerAndGeneration(ownerId, expectedGen)) {
        return null;
      }
      const session = await getVerifiedSession(ownerId);
      if (
        !session ||
        session.userId !== ownerId ||
        (expectedToken && session.token !== expectedToken) ||
        !hasSameOwnerAndGeneration(ownerId, expectedGen)
      ) {
        return null;
      }
      return session;
    },
    [hasSameOwnerAndGeneration]
  );

  // Load saved user-scoped alarm config when authenticated user changes (or cancel on logout/expiry)
  useEffect(() => {
    if (isAuthLoading) return;

    if (!activeUserId) {
      activeConfigOwnerRef.current = undefined;
      pendingNotificationOwnerRef.current = null;
      configRef.current = getDisabledDefaultAlarmConfig();
      alarmScheduler.cancelScheduledAlarms({ includeReminders: true }).catch(() => {});
      return;
    }

    let cancelled = false;
    const targetUserId = activeUserId;
    const expectedGen = authGenerationRef.current;
    const notifEpoch = alarmScheduler.getNotificationEpoch();

    (async () => {
      const verified = await verifyActiveOwnerSession(targetUserId, expectedGen);
      if (cancelled || !verified) {
        return;
      }

      const loaded = await alarmScheduler.loadConfig(targetUserId);
      if (cancelled || !hasSameOwnerAndGeneration(targetUserId, expectedGen)) {
        return;
      }

      const reVerified = await verifyActiveOwnerSession(targetUserId, expectedGen);
      if (cancelled || !reVerified) {
        return;
      }

      activeConfigOwnerRef.current = targetUserId;
      configRef.current = loaded;
      setConfigOwnerId(targetUserId);
      setConfig(loaded);
      setCountdownText(getAlarmCountdown(loaded));
      await alarmScheduler
        .syncScheduledAlarms(loaded, { ownerId: targetUserId, epoch: notifEpoch })
        .catch(() => {});

      const pendingOwner = pendingNotificationOwnerRef.current;
      pendingNotificationOwnerRef.current = null;
      if (
        pendingOwner === targetUserId &&
        hasSameOwnerAndGeneration(targetUserId, expectedGen)
      ) {
        triggerAlarm();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    activeUserId,
    isAuthLoading,
    hasSameOwnerAndGeneration,
    verifyActiveOwnerSession,
    triggerAlarm,
  ]);

  // Update countdown string periodically strictly for verified active user
  useEffect(() => {
    if (!activeUserId || configOwnerId !== activeUserId) {
      return;
    }
    const timer = setInterval(() => {
      if (activeUserIdRef.current !== activeUserId || activeConfigOwnerRef.current !== activeUserId) {
        return;
      }
      setCountdownText(getAlarmCountdown(config));
    }, 15000);
    return () => clearInterval(timer);
  }, [config, activeUserId, configOwnerId]);

  // Precision in-app scheduling: fires at the exact millisecond of next alarm
  useEffect(() => {
    if (!activeUserId || configOwnerId !== activeUserId || !config.enabled || isRinging) {
      return;
    }

    const nextDate = getNextAlarmDate(config);
    if (!nextDate) return;

    const msUntilAlarm = nextDate.getTime() - Date.now();
    // Only schedule timer if alarm is within the next 24 hours
    if (msUntilAlarm > 0 && msUntilAlarm <= 24 * 60 * 60 * 1000) {
      const targetTimestamp = nextDate.getTime();
      const expectedGen = authGenerationRef.current;
      const exactTimer = setTimeout(() => {
        if (!hasSameOwnerAndGeneration(activeUserId, expectedGen)) {
          return;
        }
        // Guard against OS waking suspended JS hours late
        const now = Date.now();
        if (Math.abs(now - targetTimestamp) > 60 * 1000 && now > targetTimestamp) {
          return;
        }

        const todayStr = getTodayDateString();
        if (
          (config.lastDismissedDate === todayStr && config.lastDismissedTime === config.time) ||
          (lastDismissedRef.current?.date === todayStr && lastDismissedRef.current?.time === config.time)
        ) {
          return;
        }
        triggerAlarm();
      }, msUntilAlarm);

      return () => clearTimeout(exactTimer);
    }
  }, [config, isRinging, activeUserId, configOwnerId, hasSameOwnerAndGeneration, triggerAlarm]);

  // AppState listener: If user re-opens app right when alarm is due
  useEffect(() => {
    if (!activeUserId || configOwnerId !== activeUserId || !config.enabled || isRinging) {
      return;
    }

    const expectedGen = authGenerationRef.current;
    const handleAppState = (state: AppStateStatus) => {
      if (state !== 'active' || !hasSameOwnerAndGeneration(activeUserId, expectedGen)) return;
      const todayStr = getTodayDateString();
      if (
        (config.lastDismissedDate === todayStr && config.lastDismissedTime === config.time) ||
        (lastDismissedRef.current?.date === todayStr && lastDismissedRef.current?.time === config.time)
      ) {
        return;
      }
      const activeDays = config.days || [];
      if (!activeDays.includes(new Date().getDay())) {
        return;
      }
      const [hourStr, minStr] = config.time.split(':');
      const target = new Date();
      target.setHours(parseInt(hourStr, 10), parseInt(minStr, 10), 0, 0);
      const diffMs = Date.now() - target.getTime();
      // Ring if alarm time passed within last 60 seconds and was not dismissed
      if (diffMs >= 0 && diffMs < 60 * 1000) {
        triggerAlarm();
      }
    };

    const sub = AppState.addEventListener('change', handleAppState);
    return () => sub.remove();
  }, [config, isRinging, activeUserId, configOwnerId, hasSameOwnerAndGeneration, triggerAlarm]);

  // Listen for alarm notifications received from OS while app is running (or cold-launched)
  useEffect(() => {
    const handleNotificationTrigger = (data?: AlarmNotificationData) => {
      const payloadOwnerId =
        typeof data?.ownerId === 'string' ? data.ownerId.trim() : '';
      if (!payloadOwnerId) {
        return;
      }

      const ownerId = activeUserIdRef.current;
      if (ownerId && ownerId !== payloadOwnerId) {
        return;
      }

      if (ownerId && activeConfigOwnerRef.current === ownerId) {
        const expectedGen = authGenerationRef.current;
        verifyActiveOwnerSession(ownerId, expectedGen)
          .then((verified) => {
            if (
              verified &&
              verified.userId === payloadOwnerId &&
              activeConfigOwnerRef.current === payloadOwnerId &&
              hasSameOwnerAndGeneration(payloadOwnerId, expectedGen)
            ) {
              triggerAlarm();
            }
          })
          .catch(() => {});
      } else if (isAuthLoadingRef.current || ownerId === payloadOwnerId) {
        // Cold-launch or auth/config load in progress: defer strictly for matching verified owner
        pendingNotificationOwnerRef.current = payloadOwnerId;
      }
    };

    // Check if app was opened by tapping an alarm notification from killed state
    alarmScheduler.checkLaunchNotification(handleNotificationTrigger);
    const unsubscribe = alarmScheduler.registerListeners(handleNotificationTrigger);

    return unsubscribe;
  }, [hasSameOwnerAndGeneration, verifyActiveOwnerSession, triggerAlarm]);

  const updateConfig = useCallback(async (updates: Partial<CircadianAlarmConfig>) => {
    const ownerId = activeUserIdRef.current;
    const expectedGen = authGenerationRef.current;
    if (!ownerId || activeConfigOwnerRef.current !== ownerId) return;

    const notifEpoch = alarmScheduler.getNotificationEpoch();
    const verified = await verifyActiveOwnerSession(ownerId, expectedGen);
    if (!verified || activeConfigOwnerRef.current !== ownerId) return;

    const baseConfig = configRef.current;
    if (updates.time && updates.time !== baseConfig.time) {
      lastDismissedRef.current = null;
      snoozedUntilRef.current = null;
    }
    const updated = { ...baseConfig, ...updates };
    configRef.current = updated;
    setConfig(updated);
    setCountdownText(getAlarmCountdown(updated));

    await alarmScheduler.saveConfig(updated, ownerId);
    const postSaveVerified = await verifyActiveOwnerSession(
      ownerId,
      expectedGen,
      verified.token
    );
    if (!postSaveVerified || activeConfigOwnerRef.current !== ownerId) return;
    const syncResult = await alarmScheduler.syncScheduledAlarms(updated, {
      ownerId,
      epoch: notifEpoch,
    });
    if (syncResult.permissionDenied) {
      setAlarmSyncIssue('permission_denied');
    } else if (syncResult.exactAlarmDenied) {
      setAlarmSyncIssue('exact_alarm_denied');
    } else if (syncResult.error) {
      setAlarmSyncIssue('schedule_failed');
    } else {
      setAlarmSyncIssue(null);
    }
  }, [verifyActiveOwnerSession]);

  const toggleAlarm = useCallback(async (enabled: boolean) => {
    lastDismissedRef.current = null;
    snoozedUntilRef.current = null;
    // When re-enabling alarm, clear dismissal flags so it can trigger today if time is future
    await updateConfig({
      enabled,
      ...(enabled ? { lastDismissedDate: undefined, lastDismissedTime: undefined } : {}),
    });
  }, [updateConfig]);

  const dismissAlarm = useCallback(async (opts?: { waterLogged?: number }) => {
    const ownerUserId = activeUserIdRef.current;
    const configOwnerId = activeConfigOwnerRef.current;
    const expectedGen = authGenerationRef.current;
    const capturedConfig = configRef.current;

    // Deduplicate rapid/concurrent dismiss calls while allowing subsequent sequential alarms
    if (activeDismissOpRef.current !== null) {
      return;
    }
    const dismissOpId = `${ownerUserId || 'anon'}_${expectedGen}_${++dismissSeqRef.current}`;
    activeDismissOpRef.current = dismissOpId;

    try {
      // Always stop ringing modal & audio so UI never freezes mid-ring
      isRingingRef.current = false;
      setIsRinging(false);
      setSnoozeCount(0);
      if (snoozeTimerRef.current) {
        clearTimeout(snoozeTimerRef.current);
        snoozeTimerRef.current = null;
      }
      await alarmAudio.stop().catch(() => {});

      if (
        !ownerUserId ||
        configOwnerId !== ownerUserId ||
        !hasSameOwnerAndGeneration(ownerUserId, expectedGen)
      ) {
        return;
      }

      // Synchronously set dismissal ref so checkDueAlarm does not re-ring
      const todayStr = getTodayDateString();
      lastDismissedRef.current = { date: todayStr, time: capturedConfig.time };
      snoozedUntilRef.current = null;

      const notifEpoch = alarmScheduler.getNotificationEpoch();
      const initialSession = await verifyActiveOwnerSession(ownerUserId, expectedGen);
      if (!initialSession) return;

      const updated: CircadianAlarmConfig = {
        ...capturedConfig,
        lastDismissedDate: todayStr,
        lastDismissedTime: capturedConfig.time,
      };
      configRef.current = updated;
      setConfig(updated);
      setCountdownText(getAlarmCountdown(updated));

      await alarmScheduler.saveConfig(updated, ownerUserId);
      const postConfigSession = await verifyActiveOwnerSession(
        ownerUserId,
        expectedGen,
        initialSession.token
      );
      if (!postConfigSession) return;

      await alarmScheduler.syncScheduledAlarms(updated, {
        ownerId: ownerUserId,
        epoch: notifEpoch,
      });
      const postSyncSession = await verifyActiveOwnerSession(
        ownerUserId,
        expectedGen,
        initialSession.token
      );
      if (!postSyncSession) return;

      // Auto-log wake-up time and water intake with strictly owner-bound credentials
      let existing: RoutineData | null = null;
      let fetchSucceeded = false;
      try {
        existing = await routineService.getTodayRoutine(todayStr, {
          token: initialSession.token,
          skipAuthRefresh: true,
        });
        fetchSucceeded = true;
      } catch {
        existing = null;
        fetchSucceeded = false;
      }

      const postGetSession = await verifyActiveOwnerSession(
        ownerUserId,
        expectedGen,
        initialSession.token
      );
      if (!postGetSession) return;

      const localFallback = await readOwnerRoutineFallback(ownerUserId, todayStr);
      const preSaveSession = await verifyActiveOwnerSession(
        ownerUserId,
        expectedGen,
        initialSession.token
      );
      if (!preSaveSession) return;

      const baseRoutine = mergeAlarmRoutineBase(existing, fetchSucceeded, localFallback);
      const savePayload = buildAlarmRoutinePayload({
        date: todayStr,
        baseRoutine,
        additionalWater: opts?.waterLogged || 0,
        alarmTime: capturedConfig.time,
      });

      try {
        const saved = await routineService.saveRoutine(savePayload, {
          token: preSaveSession.token,
          skipAuthRefresh: true,
        });

        const postRoutineSaveSession = await verifyActiveOwnerSession(
          ownerUserId,
          expectedGen,
          initialSession.token
        );
        if (postRoutineSaveSession) {
          setLastRoutineSyncStatus('synced');
          setLastRoutineSyncError(null);
          await Storage.setItem(
            getRoutineCacheKey(ownerUserId, todayStr),
            JSON.stringify(saved)
          ).catch(() => {});
        }
      } catch (saveErr: unknown) {
        // Re-verify active owner identity before offline queuing; never queue for logged-out/switched user
        const postFailSession = await verifyActiveOwnerSession(
          ownerUserId,
          expectedGen,
          initialSession.token
        );
        if (!postFailSession) {
          return;
        }

        try {
          const queueResult = await offlineQueue.queuePendingRoutine(
            { ...savePayload, user: ownerUserId },
            ownerUserId
          );

          if (!hasSameOwnerAndGeneration(ownerUserId, expectedGen)) {
            return;
          }

          if (queueResult.status === 'queued') {
            setLastRoutineSyncStatus('offline_queued');
            setLastRoutineSyncError(null);
          } else {
            const reasonMsg = `Offline routine quarantined (${queueResult.reason || 'unverified'}).`;
            console.error('❌ [ALARM] Dismissed routine quarantined instead of queued:', reasonMsg);
            setLastRoutineSyncStatus('offline_quarantined');
            setLastRoutineSyncError(reasonMsg);
          }
        } catch (queueErr: unknown) {
          const errMessage =
            queueErr instanceof Error
              ? queueErr.message
              : saveErr instanceof Error
                ? saveErr.message
                : 'Offline queue storage write failed.';
          console.error('❌ [ALARM] Failed to preserve dismissed routine in offline queue:', queueErr);
          if (hasSameOwnerAndGeneration(ownerUserId, expectedGen)) {
            setLastRoutineSyncStatus('save_failed');
            setLastRoutineSyncError(errMessage);
          }
        }
      }
    } finally {
      if (activeDismissOpRef.current === dismissOpId) {
        activeDismissOpRef.current = null;
      }
    }
  }, [hasSameOwnerAndGeneration, verifyActiveOwnerSession]);

  const snoozeAlarm = useCallback(async (minutes?: number): Promise<boolean> => {
    const ownerId = activeUserIdRef.current;
    const expectedGen = authGenerationRef.current;
    if (!ownerId || activeConfigOwnerRef.current !== ownerId) {
      return false;
    }
    if (snoozeCount >= MAX_SNOOZES) {
      return false;
    }

    const notifEpoch = alarmScheduler.getNotificationEpoch();
    const currentConfig = configRef.current;
    isRingingRef.current = false;
    setIsRinging(false);
    await alarmAudio.stop().catch(() => {});

    const verified = await verifyActiveOwnerSession(ownerId, expectedGen);
    if (!verified || activeConfigOwnerRef.current !== ownerId) {
      return false;
    }

    const snoozeDuration = minutes ?? currentConfig.snoozeMinutes ?? 5;
    if (snoozeDuration <= 0) {
      return false;
    }
    snoozedUntilRef.current = Date.now() + snoozeDuration * 60 * 1000;
    await alarmScheduler.scheduleSnooze(snoozeDuration, currentConfig, {
      ownerId,
      epoch: notifEpoch,
    });

    const postScheduleVerified = await verifyActiveOwnerSession(
      ownerId,
      expectedGen,
      verified.token
    );
    if (!postScheduleVerified) {
      snoozedUntilRef.current = null;
      await alarmScheduler
        .cancelScheduledAlarms({ ownerId, includeReminders: false })
        .catch(() => {});
      return false;
    }

    setSnoozeCount((prev) => prev + 1);

    // Foreground in-app snooze timer
    if (snoozeTimerRef.current) clearTimeout(snoozeTimerRef.current);
    snoozeTimerRef.current = setTimeout(() => {
      snoozeTimerRef.current = null;
      if (hasSameOwnerAndGeneration(ownerId, expectedGen)) {
        triggerAlarm();
      }
    }, snoozeDuration * 60 * 1000);

    return true;
  }, [snoozeCount, hasSameOwnerAndGeneration, verifyActiveOwnerSession, triggerAlarm]);

  // For developer/user test trigger
  const triggerTestAlarm = useCallback(async () => {
    const ownerId = activeUserIdRef.current;
    if (!ownerId || activeConfigOwnerRef.current !== ownerId) return;
    const expectedGen = authGenerationRef.current;
    isRingingRef.current = true;
    setIsRinging(true);
    try {
      await alarmAudio.startRinging(
        configRef.current.sound,
        configRef.current.gradualRampMinutes ?? 0
      );
    } catch {
      // Audio playback fallback
    }
    if (!hasSameOwnerAndGeneration(ownerId, expectedGen)) {
      alarmAudio.stop().catch(() => {});
    }
  }, [hasSameOwnerAndGeneration]);

  return (
    <AlarmContext.Provider
      value={{
        config,
        updateConfig,
        toggleAlarm,
        isRinging,
        dismissAlarm,
        snoozeAlarm,
        triggerTestAlarm,
        countdownText,
        snoozeCount,
        maxSnoozes: MAX_SNOOZES,
        alarmSyncIssue,
        lastRoutineSyncStatus,
        lastRoutineSyncError,
      }}
    >
      {children}
    </AlarmContext.Provider>
  );
}

export function useAlarmContext() {
  const context = useContext(AlarmContext);
  if (!context) {
    throw new Error('useAlarmContext must be used within an AlarmProvider');
  }
  return context;
}

