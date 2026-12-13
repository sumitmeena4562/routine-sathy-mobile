import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { useAlarmContext } from '@/context/AlarmContext';
import { useToast } from '@/context/ToastContext';
import { getRoutineMutationSeq, getTodayDateString, routineService } from '@/services/routine';
import { Storage } from '@/utils/storage';
import {
  HabitItem,
  RoutineData,
  UserGoals,
} from '@/types/routine';
import { formatTime12hr as formatWakeTimeDisplay } from '@/utils/dateTime';
import { triggerHaptic } from '@/utils/haptics';
import { type CompletionSoundVariant, playCompletionSound } from '@/utils/sensory';
import { calcScoreBreakdown, computeDisplayActivities } from './scoreFormula';
import { getVerifiedSession, offlineQueue } from '@/utils/offlineQueue';
import type { ToastShowInput } from '@/types/toast';

function getRoutineCacheKey(userId: string, date: string): string {
  return `cached_routine_${userId}_${date}`;
}

function getGoalsCacheKey(userId: string): string {
  return `cached_user_goals_${userId}`;
}

function getHabitsCacheKey(userId: string): string {
  return `cached_user_habits_${userId}`;
}

function parseJsonSafely<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

const FOCUS_REFRESH_THROTTLE_MS = 20_000;

export function useTodayRoutine() {
  const { user } = useAuth();
  const activeUserId = user?._id;
  const { isRinging: isAlarmRinging } = useAlarmContext();
  const toast = useToast();

  const [activeDate, setActiveDate] = useState<string>(() => getTodayDateString());
  const [routine, setRoutine] = useState<RoutineData | null>(null);
  const [goals, setGoals] = useState<UserGoals | null>(null);
  const [userHabits, setUserHabits] = useState<HabitItem[]>([]);
  const [loading, setLoading] = useState<boolean>(() => Boolean(activeUserId));
  const [refreshing, setRefreshing] = useState(false);
  const [prevUserId, setPrevUserId] = useState<string | undefined>(activeUserId);

  // Synchronous React-safe state isolation on user switch / logout
  if (activeUserId !== prevUserId) {
    setPrevUserId(activeUserId);
    setRoutine(null);
    setGoals(null);
    setUserHabits([]);
    setLoading(Boolean(activeUserId));
  }

  const prevAlarmRingingRef = useRef(isAlarmRinging);
  const lastLoadedDateRef = useRef<string>(activeDate);

  // Synchronized state tracker & debounced save queue for rapid taps
  const pendingRoutineRef = useRef<RoutineData | null>(null);
  const pendingSyncOwnerRef = useRef<string | null>(null);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingToastMsgRef = useRef<ToastShowInput | null>(null);
  const flushSyncRoutineRef = useRef<() => Promise<void>>(async () => {});
  const latestGoalsRef = useRef<UserGoals | null>(goals);
  const userIdRef = useRef<string | undefined>(user?._id);

  // Active sync operation ownership tracker: user, operation token & generation
  const activeSyncOpRef = useRef<{ userId: string; opId: string } | null>(null);
  const syncGenerationRef = useRef<number>(0);
  const hasQueuedSyncRef = useRef<boolean>(false);

  // Operation generation tokens for background flush concurrency & ownership
  const activeFlushIdRef = useRef<string | null>(null);
  const flushGenerationRef = useRef<number>(0);

  // Focus refresh throttle & in-flight request deduplication
  const lastSuccessfulFetchRef = useRef<{
    userId: string;
    date: string;
    timestamp: number;
    mutationSeq: number;
  } | null>(null);
  const activeFetchRef = useRef<{
    key: string;
    seq: number;
    promise: Promise<void>;
  } | null>(null);
  const fetchSeqRef = useRef<number>(0);
  const hydratedServerUserRef = useRef<string | null>(null);

  useEffect(() => {
    latestGoalsRef.current = goals;
  }, [goals]);

  // Synchronously align refs, cancel debounce timers, and teardown previous user sync state
  useLayoutEffect(() => {
    if (userIdRef.current !== activeUserId) {
      if (userIdRef.current) {
        if (syncTimerRef.current) {
          clearTimeout(syncTimerRef.current);
          syncTimerRef.current = null;
        }
        pendingRoutineRef.current = null;
        pendingSyncOwnerRef.current = null;
        pendingToastMsgRef.current = null;
        hasQueuedSyncRef.current = false;
        syncGenerationRef.current += 1;
        activeSyncOpRef.current = null;
        flushGenerationRef.current += 1;
        activeFlushIdRef.current = null;
      }
      lastSuccessfulFetchRef.current = null;
      activeFetchRef.current = null;
      hydratedServerUserRef.current = null;
      fetchSeqRef.current += 1;
      toast.dismiss();
    }
    userIdRef.current = activeUserId;
  }, [activeUserId, toast]);

  // Secondary effect cleanup on user change
  useEffect(() => {
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    pendingRoutineRef.current = null;
    pendingSyncOwnerRef.current = null;
  }, [activeUserId]);

  // Offline-first instant hydration from user-scoped local cache
  useEffect(() => {
    const currentUserId = activeUserId;
    if (!currentUserId) return;

    let active = true;

    const hydrateFromCache = async () => {
      try {
        const todayDate = getTodayDateString();
        const [routineRes, goalsRes, habitsRes] = await Promise.allSettled([
          Storage.getItem(getRoutineCacheKey(currentUserId, todayDate)),
          Storage.getItem(getGoalsCacheKey(currentUserId)),
          Storage.getItem(getHabitsCacheKey(currentUserId)),
        ]);

        if (!active || userIdRef.current !== currentUserId) return;
        // Never overwrite fresher network state if fetchData already settled for this user
        if (hydratedServerUserRef.current === currentUserId) return;

        const parsedRoutine =
          routineRes.status === 'fulfilled'
            ? parseJsonSafely<RoutineData>(routineRes.value)
            : null;
        const hasValidRoutine = Boolean(
          parsedRoutine &&
            typeof parsedRoutine === 'object' &&
            (!parsedRoutine.date || parsedRoutine.date === todayDate) &&
            (!parsedRoutine.user || parsedRoutine.user === currentUserId)
        );
        if (hasValidRoutine && parsedRoutine) {
          setRoutine(parsedRoutine);
          pendingRoutineRef.current = parsedRoutine;
        }

        const parsedGoals =
          goalsRes.status === 'fulfilled'
            ? parseJsonSafely<UserGoals>(goalsRes.value)
            : null;
        const hasValidGoals = Boolean(parsedGoals && typeof parsedGoals === 'object');
        if (hasValidGoals && parsedGoals) {
          setGoals(parsedGoals);
        }

        const parsedHabits =
          habitsRes.status === 'fulfilled'
            ? parseJsonSafely<HabitItem[]>(habitsRes.value)
            : null;
        const hasValidHabits = Array.isArray(parsedHabits);
        if (hasValidHabits) {
          setUserHabits(parsedHabits);
        }

        // Dismiss initial loading immediately only when complete Today dependencies
        // (routine for todayDate + goals + habits) exist in cache; on partial or empty cache,
        // keep TodaySkeleton active until the initial fetch completes or fails.
        if (hasValidRoutine && hasValidGoals && hasValidHabits) {
          setLoading(false);
        }
      } catch {
        // Fall back cleanly to live network fetch
      }
    };

    hydrateFromCache();

    return () => {
      active = false;
    };
  }, [activeUserId]);

  // Trigger non-blocking background synchronization of any pending offline mutations
  const triggerBackgroundOfflineFlush = useCallback(() => {
    const flushOwnerId = activeUserId;
    if (!flushOwnerId) return;

    if (activeFlushIdRef.current !== null) return;

    const currentGeneration = ++flushGenerationRef.current;
    const operationId = `${flushOwnerId}_${currentGeneration}`;
    activeFlushIdRef.current = operationId;

    offlineQueue
      .flushPendingRoutine(flushOwnerId)
      .then((lastSaved) => {
        if (
          lastSaved &&
          lastSaved.date === getTodayDateString() &&
          activeFlushIdRef.current === operationId &&
          flushGenerationRef.current === currentGeneration &&
          userIdRef.current === flushOwnerId &&
          !syncTimerRef.current &&
          !activeSyncOpRef.current &&
          !hasQueuedSyncRef.current
        ) {
          pendingRoutineRef.current = lastSaved;
          setRoutine(lastSaved);
          if (
            lastSuccessfulFetchRef.current &&
            lastSuccessfulFetchRef.current.userId === flushOwnerId
          ) {
            lastSuccessfulFetchRef.current.mutationSeq = getRoutineMutationSeq();
          }
          Storage.setItem(
            getRoutineCacheKey(flushOwnerId, getTodayDateString()),
            JSON.stringify(lastSaved)
          ).catch(() => {});
        }
      })
      .catch(() => {})
      .finally(() => {
        if (activeFlushIdRef.current === operationId) {
          activeFlushIdRef.current = null;
        }
      });
  }, [activeUserId]);

  const fetchData = useCallback(
    async (options?: { force?: boolean }) => {
      const fetchUserId = activeUserId;
      if (!fetchUserId) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const todayDate = getTodayDateString();
      const force = Boolean(options?.force);
      const fetchKey = `${fetchUserId}_${todayDate}`;

      // Coalesce overlapping non-forced fetches for the same user and date
      if (!force && activeFetchRef.current && activeFetchRef.current.key === fetchKey) {
        return activeFetchRef.current.promise;
      }

      // Skip redundant focus fetches within throttle window unless mutations or date/user changed
      if (!force) {
        const lastFetch = lastSuccessfulFetchRef.current;
        if (
          lastFetch &&
          lastFetch.userId === fetchUserId &&
          lastFetch.date === todayDate &&
          getRoutineMutationSeq() === lastFetch.mutationSeq &&
          Date.now() - lastFetch.timestamp < FOCUS_REFRESH_THROTTLE_MS
        ) {
          triggerBackgroundOfflineFlush();
          return;
        }
      }

      triggerBackgroundOfflineFlush();

      lastLoadedDateRef.current = todayDate;
      setActiveDate(todayDate);

      const requestSeq = ++fetchSeqRef.current;
      const mutationSeqAtStart = getRoutineMutationSeq();

      const runFetch = (async () => {
        try {
          const primaryPromise = Promise.allSettled([
            routineService.getTodayRoutine(todayDate),
            routineService.getUserHabits(),
          ]).then(([routineRes, habitsRes]) => {
            if (userIdRef.current !== fetchUserId || fetchSeqRef.current !== requestSeq) {
              return;
            }

            if (routineRes.status === 'fulfilled' && routineRes.value) {
              hydratedServerUserRef.current = fetchUserId;
              setRoutine(routineRes.value);
              if (!syncTimerRef.current && !activeSyncOpRef.current) {
                pendingRoutineRef.current = routineRes.value;
              }
              Storage.setItem(
                getRoutineCacheKey(fetchUserId, todayDate),
                JSON.stringify(routineRes.value)
              ).catch(() => {});
            }

            if (habitsRes.status === 'fulfilled' && habitsRes.value) {
              hydratedServerUserRef.current = fetchUserId;
              setUserHabits(habitsRes.value);
              Storage.setItem(
                getHabitsCacheKey(fetchUserId),
                JSON.stringify(habitsRes.value)
              ).catch(() => {});
            }

            if (routineRes.status === 'fulfilled' && habitsRes.status === 'fulfilled') {
              hydratedServerUserRef.current = fetchUserId;
              lastSuccessfulFetchRef.current = {
                userId: fetchUserId,
                date: todayDate,
                timestamp: Date.now(),
                mutationSeq: mutationSeqAtStart,
              };
            }
          });

          const secondaryPromise = routineService
            .getUserGoals()
            .then((goalsData) => {
              if (userIdRef.current !== fetchUserId || fetchSeqRef.current !== requestSeq) {
                return;
              }

              if (goalsData) {
                hydratedServerUserRef.current = fetchUserId;
                setGoals(goalsData);
                Storage.setItem(getGoalsCacheKey(fetchUserId), JSON.stringify(goalsData)).catch(
                  () => {}
                );
              }
            })
            .catch(() => {});

          await Promise.allSettled([primaryPromise, secondaryPromise]);
        } catch {
          // Handled by settled branches
        } finally {
          if (activeFetchRef.current?.seq === requestSeq) {
            activeFetchRef.current = null;
          }
          if (userIdRef.current === fetchUserId && fetchSeqRef.current === requestSeq) {
            setLoading(false);
            setRefreshing(false);
          }
        }
      })();

      activeFetchRef.current = {
        key: fetchKey,
        seq: requestSeq,
        promise: runFetch,
      };

      return runFetch;
    },
    [activeUserId, triggerBackgroundOfflineFlush]
  );

  useFocusEffect(
    useCallback(() => {
      void fetchData();
    }, [fetchData])
  );

  // Midnight rollover: refresh cleanly when app returns to foreground on a new calendar day
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      const currentDate = getTodayDateString();
      if (currentDate !== lastLoadedDateRef.current) {
        lastLoadedDateRef.current = currentDate;
        setActiveDate(currentDate);
        if (!syncTimerRef.current && !activeSyncOpRef.current) {
          pendingRoutineRef.current = null;
          setRoutine(null);
        }
        void fetchData({ force: true });
      }
    });
    return () => subscription.remove();
  }, [fetchData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void fetchData({ force: true });
  }, [fetchData]);

  // If alarm is dismissed, auto-refresh Today screen
  useEffect(() => {
    if (prevAlarmRingingRef.current && !isAlarmRinging) {
      void fetchData({ force: true });
    }
    prevAlarmRingingRef.current = isAlarmRinging;
  }, [isAlarmRinging, fetchData]);

  const displayActivities = computeDisplayActivities(userHabits, routine);
  const totalHabits = displayActivities.length;
  const completedHabits = displayActivities.filter((a) => Boolean(a.value)).length;

  const sortedActivities = useMemo(() => {
    return [...displayActivities].sort((a, b) => {
      const aDone = Boolean(a.value);
      const bDone = Boolean(b.value);
      if (aDone === bDone) return 0;
      return aDone ? 1 : -1;
    });
  }, [displayActivities]);

  const breakdown = calcScoreBreakdown(
    routine?.wakeUpTime,
    routine?.waterIntake ?? 0,
    routine?.studyHours ?? 0,
    goals
  );

  // Unmount cleanup: safely preserve pending debounced routine under verified owner identity
  useEffect(() => {
    return () => {
      const activeTimer = syncTimerRef.current;
      if (activeTimer) {
        clearTimeout(activeTimer);
        syncTimerRef.current = null;

        const pendingPayload = pendingRoutineRef.current;
        const capturedOwnerId = pendingSyncOwnerRef.current;
        const activeUserId = userIdRef.current;

        pendingRoutineRef.current = null;
        pendingSyncOwnerRef.current = null;
        pendingToastMsgRef.current = null;

        if (
          pendingPayload &&
          capturedOwnerId &&
          activeUserId &&
          pendingPayload.user === capturedOwnerId &&
          capturedOwnerId === activeUserId
        ) {
          offlineQueue
            .queuePendingRoutine(pendingPayload, capturedOwnerId)
            .catch(async () => {
              try {
                const verifiedSession = await getVerifiedSession(capturedOwnerId);
                if (verifiedSession && verifiedSession.userId === capturedOwnerId) {
                  const dateKey = pendingPayload.date || getTodayDateString();
                  await Storage.setItem(
                    getRoutineCacheKey(capturedOwnerId, dateKey),
                    JSON.stringify(pendingPayload)
                  );
                }
              } catch {
                // Best-effort preservation
              }
            });
        }
      }
    };
  }, []);

  // Flushes the accumulated pending routine state to backend safely
  const flushSyncRoutine = useCallback(async () => {
    const syncUserId = activeUserId;
    if (!syncUserId) return;

    if (activeSyncOpRef.current && activeSyncOpRef.current.userId === syncUserId) {
      hasQueuedSyncRef.current = true;
      return;
    }

    const currentGeneration = ++syncGenerationRef.current;
    const opId = `${syncUserId}_${currentGeneration}`;
    activeSyncOpRef.current = { userId: syncUserId, opId };

    try {
      while (true) {
        if (
          userIdRef.current !== syncUserId ||
          activeSyncOpRef.current?.opId !== opId ||
          syncGenerationRef.current !== currentGeneration
        ) {
          break;
        }

        hasQueuedSyncRef.current = false;
        const dataToSave = pendingRoutineRef.current;
        if (!dataToSave) break;

        if (dataToSave.user && dataToSave.user !== syncUserId) {
          break;
        }

        const verifiedSession = await getVerifiedSession(syncUserId);
        if (
          !verifiedSession ||
          verifiedSession.userId !== syncUserId ||
          userIdRef.current !== syncUserId ||
          activeSyncOpRef.current?.opId !== opId ||
          syncGenerationRef.current !== currentGeneration
        ) {
          if (!verifiedSession) {
            pendingToastMsgRef.current = null;
            let preserveStatus: 'queued' | 'quarantined' | 'failed' = 'failed';
            try {
              const res = await offlineQueue.queuePendingRoutine(dataToSave, syncUserId);
              preserveStatus = res ? res.status : 'queued';
            } catch {
              preserveStatus = 'failed';
            }

            if (
              userIdRef.current === syncUserId &&
              syncGenerationRef.current === currentGeneration &&
              preserveStatus === 'failed'
            ) {
              toast.error('Session unavailable and device storage failed. Changes may not be saved.', {
                replaceKey: 'today-routine-error',
              });
            }
          }
          break;
        }

        let saved: RoutineData;
        try {
          saved = await routineService.saveRoutine(
            {
              date: dataToSave.date || getTodayDateString(),
              wakeUpTime: dataToSave.wakeUpTime,
              waterIntake: dataToSave.waterIntake,
              studyHours: dataToSave.studyHours,
              activities: dataToSave.activities,
            },
            {
              token: verifiedSession.token,
              skipAuthRefresh: true,
            }
          );
        } catch {
          pendingToastMsgRef.current = null;
          let queueStatus: 'queued' | 'quarantined' | 'failed' = 'failed';
          try {
            const res = await offlineQueue.queuePendingRoutine(dataToSave, syncUserId);
            queueStatus = res ? res.status : 'queued';
          } catch {
            queueStatus = 'failed';
          }

          if (
            userIdRef.current === syncUserId &&
            syncGenerationRef.current === currentGeneration
          ) {
            if (queueStatus === 'failed') {
              toast.error("Check your connection. We'll keep trying", {
                title: "Couldn't save",
                replaceKey: 'today-routine-error',
                action: {
                  label: 'Retry',
                  variant: 'text',
                  onPress: () => {
                    void flushSyncRoutineRef.current();
                  },
                },
              });
            } else if (queueStatus === 'quarantined') {
              toast.warning('Session changed · update isolated', {
                replaceKey: 'today-routine-offline',
              });
            } else {
              toast.warning('Offline. Changes will sync later', {
                replaceKey: 'today-routine-offline',
              });
            }
          }
          break;
        }

        if (
          userIdRef.current !== syncUserId ||
          activeSyncOpRef.current?.opId !== opId ||
          syncGenerationRef.current !== currentGeneration
        ) {
          break;
        }

        if (!hasQueuedSyncRef.current && !syncTimerRef.current) {
          pendingRoutineRef.current = saved;
          setRoutine(saved);
          if (
            lastSuccessfulFetchRef.current &&
            lastSuccessfulFetchRef.current.userId === syncUserId
          ) {
            lastSuccessfulFetchRef.current.mutationSeq = getRoutineMutationSeq();
          }
        }

        Storage.setItem(
          getRoutineCacheKey(syncUserId, saved.date || getTodayDateString()),
          JSON.stringify(saved)
        ).catch(() => {});

        if (pendingToastMsgRef.current && userIdRef.current === syncUserId) {
          toast.show(pendingToastMsgRef.current);
          pendingToastMsgRef.current = null;
        }

        if (!hasQueuedSyncRef.current) {
          break;
        }
      }
    } finally {
      if (activeSyncOpRef.current?.opId === opId) {
        activeSyncOpRef.current = null;
      }
    }
  }, [activeUserId, toast]);

  useLayoutEffect(() => {
    flushSyncRoutineRef.current = flushSyncRoutine;
  }, [flushSyncRoutine]);

  const queueRoutineMutation = useCallback(
    (
      mutate: (current: RoutineData) => {
        next: RoutineData;
        toastMsg?: ToastShowInput;
        soundVariant?: CompletionSoundVariant;
      },
      debounceMs: number = 350
    ) => {
      const currentUserId = user?._id;
      const todayDate = getTodayDateString();
      const pendingCandidate =
        pendingRoutineRef.current && pendingRoutineRef.current.date === todayDate
          ? pendingRoutineRef.current
          : null;
      const routineCandidate =
        routine && routine.date === todayDate ? { ...routine } : null;

      const base: RoutineData =
        pendingCandidate ||
        routineCandidate || {
          _id: '',
          user: currentUserId ?? '',
          date: todayDate,
          wakeUpTime: undefined,
          waterIntake: 0,
          studyHours: 0,
          activities: displayActivities,
          score: 0,
        };

      const { next, toastMsg, soundVariant } = mutate({ ...base });
      next.user = currentUserId ?? '';
      pendingRoutineRef.current = next;
      setRoutine(next);

      if (soundVariant) {
        void playCompletionSound(soundVariant);
      }

      if (toastMsg) {
        pendingToastMsgRef.current = toastMsg;
      }

      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
        pendingSyncOwnerRef.current = null;
      }

      if (!currentUserId) return;

      if (debounceMs <= 0) {
        void flushSyncRoutine();
      } else {
        pendingSyncOwnerRef.current = currentUserId;
        syncTimerRef.current = setTimeout(() => {
          syncTimerRef.current = null;
          pendingSyncOwnerRef.current = null;
          void flushSyncRoutine();
        }, debounceMs);
      }
    },
    [routine, user?._id, displayActivities, flushSyncRoutine]
  );

  const handleQuickAddWater = useCallback(
    (deltaLiters: number) => {
      triggerHaptic('medium');

      queueRoutineMutation((prev) => {
        const currentWater = prev.waterIntake ?? 0;
        const nextWater = Math.max(0, Math.min(8.0, Math.round((currentWater + deltaLiters) * 100) / 100));
        const nextBreakdown = calcScoreBreakdown(
          prev.wakeUpTime,
          nextWater,
          prev.studyHours ?? 0,
          latestGoalsRef.current
        );

        let toastMsg: ToastShowInput | undefined;
        let soundVariant: CompletionSoundVariant | undefined;
        if (deltaLiters > 0) {
          const hitWaterGoal =
            currentWater < nextBreakdown.targetWater && nextWater >= nextBreakdown.targetWater;
          soundVariant = hitWaterGoal ? 'milestone' : 'chime';
          toastMsg = hitWaterGoal
            ? {
                type: 'milestone',
                message: 'Water goal reached',
                pointsBadge: `+${nextBreakdown.waterPts} pts`,
                replaceKey: 'today-water',
              }
            : {
                type: 'success',
                message: `${Math.round(deltaLiters * 1000)} ml added`,
                replaceKey: 'today-water',
                incrementRepeat: true,
              };
        } else if (deltaLiters < 0 && currentWater > 0) {
          toastMsg = {
            type: 'plain',
            message: `${Math.round(Math.abs(deltaLiters) * 1000)} ml removed`,
            replaceKey: 'today-water',
          };
        }

        return {
          next: {
            ...prev,
            waterIntake: nextWater,
            score: nextBreakdown.totalScore,
          },
          toastMsg,
          soundVariant,
        };
      }, 350);
    },
    [queueRoutineMutation]
  );

  const handleQuickAddStudy = useCallback(
    (deltaHours: number) => {
      triggerHaptic('medium');

      queueRoutineMutation((prev) => {
        const currentStudy = prev.studyHours ?? 0;
        const nextStudy = Math.max(0, Math.min(14.0, Math.round((currentStudy + deltaHours) * 10) / 10));
        const nextBreakdown = calcScoreBreakdown(
          prev.wakeUpTime,
          prev.waterIntake ?? 0,
          nextStudy,
          latestGoalsRef.current
        );

        let toastMsg: ToastShowInput | undefined;
        let soundVariant: CompletionSoundVariant | undefined;
        if (deltaHours > 0) {
          const hitStudyGoal =
            currentStudy < nextBreakdown.targetStudy && nextStudy >= nextBreakdown.targetStudy;
          soundVariant = hitStudyGoal ? 'milestone' : 'chime';
          const amountLabel =
            deltaHours >= 1 ? `${deltaHours}h` : `${Math.round(deltaHours * 60)} min`;
          toastMsg = hitStudyGoal
            ? {
                type: 'milestone',
                message: 'Study goal done',
                pointsBadge: `+${nextBreakdown.studyPts} pts`,
                replaceKey: 'today-study',
              }
            : {
                type: 'success',
                message: `${amountLabel} study saved`,
                replaceKey: `today-study-${amountLabel}`,
                incrementRepeat: true,
              };
        }

        return {
          next: {
            ...prev,
            studyHours: nextStudy,
            score: nextBreakdown.totalScore,
          },
          toastMsg,
          soundVariant,
        };
      }, 350);
    },
    [queueRoutineMutation]
  );

  const handleLogWakeUp = useCallback(
    (timeStr?: string) => {
      triggerHaptic('medium');

      let wakeTime = timeStr;
      if (!wakeTime) {
        const now = new Date();
        const h = String(now.getHours()).padStart(2, '0');
        const m = String(now.getMinutes()).padStart(2, '0');
        wakeTime = `${h}:${m}`;
      }

      queueRoutineMutation((prev) => {
        const nextBreakdown = calcScoreBreakdown(
          wakeTime,
          prev.waterIntake ?? 0,
          prev.studyHours ?? 0,
          latestGoalsRef.current
        );

        const isOnTime = nextBreakdown.wakePts >= 30;
        const ptsBadge = nextBreakdown.wakePts > 0 ? `+${nextBreakdown.wakePts} pts` : undefined;

        return {
          next: {
            ...prev,
            wakeUpTime: wakeTime,
            score: nextBreakdown.totalScore,
          },
          soundVariant: isOnTime ? 'milestone' : 'chime',
          toastMsg: isOnTime
            ? {
                type: 'success',
                message: `Marked awake at ${formatWakeTimeDisplay(wakeTime)}`,
                pointsBadge: ptsBadge,
                replaceKey: 'today-wake',
              }
            : {
                type: 'info',
                message: 'Woke up late',
                pointsBadge: ptsBadge,
                replaceKey: 'today-wake',
              },
        };
      }, 0);
    },
    [queueRoutineMutation]
  );

  const handleResetWakeUp = useCallback(() => {
    triggerHaptic('medium');

    queueRoutineMutation((prev) => {
      const nextBreakdown = calcScoreBreakdown(
        undefined,
        prev.waterIntake ?? 0,
        prev.studyHours ?? 0,
        latestGoalsRef.current
      );

      return {
        next: {
          ...prev,
          wakeUpTime: null,
          score: nextBreakdown.totalScore,
        },
        toastMsg: {
          type: 'plain',
          message: 'Wake-up undone',
          replaceKey: 'today-wake',
        },
      };
    }, 0);
  }, [queueRoutineMutation]);

  const handleToggleHabit = useCallback(
    (activityId: string, currentVal: boolean) => {
      triggerHaptic(!currentVal ? 'medium' : 'light');

      queueRoutineMutation((prev) => {
        const baseActs =
          prev.activities && prev.activities.length > 0 ? prev.activities : displayActivities;
        const updatedActivities = baseActs.map((act) =>
          act.activityId === activityId ? { ...act, value: !currentVal } : act
        );

        const nextBreakdown = calcScoreBreakdown(
          prev.wakeUpTime,
          prev.waterIntake ?? 0,
          prev.studyHours ?? 0,
          latestGoalsRef.current
        );

        return {
          next: {
            ...prev,
            activities: updatedActivities,
            score: nextBreakdown.totalScore,
          },
          soundVariant: !currentVal ? 'chime' : undefined,
        };
      }, 350);
    },
    [queueRoutineMutation, displayActivities]
  );

  return {
    user,
    activeDate,
    routine,
    goals,
    loading,
    refreshing,
    onRefresh,
    breakdown,
    sortedActivities,
    totalHabits,
    completedHabits,
    handleQuickAddWater,
    handleQuickAddStudy,
    handleLogWakeUp,
    handleResetWakeUp,
    handleToggleHabit,
  };
}
