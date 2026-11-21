import type { RoutineData } from '@/types/routine';
import { Storage } from '@/utils/storage';
import { routineService } from '@/services/routine';
import { getAuthSession } from '@/services/authSession';

const OFFLINE_ROUTINES_PREFIX_V3 = 'sathy_offline_pending_routines_v3_';
const OFFLINE_ROUTINES_KEY_V2 = 'sathy_offline_pending_routines_v2';
const LEGACY_OFFLINE_KEY_V1 = 'sathy_offline_pending_routine';
const OFFLINE_QUARANTINE_KEY = 'sathy_offline_quarantined_routines_v1';

const isDev = typeof __DEV__ !== 'undefined' ? Boolean(__DEV__) : process.env.NODE_ENV !== 'production';

export interface OfflinePendingRoutine {
  userId: string;
  data: Partial<RoutineData>;
  timestamp: number;
}

export interface QuarantinedOfflineRoutine {
  originalDateKey: string;
  data: Partial<RoutineData>;
  timestamp: number;
  reason: string;
  quarantinedAt: number;
}

export function getUserQueueStorageKey(userId: string): string {
  return `${OFFLINE_ROUTINES_PREFIX_V3}${userId}`;
}

export interface VerifiedSession {
  userId: string;
  token: string;
}

/**
 * Authoritatively reads and validates the current authenticated session atomically from storage.
 * The atomic session record (routine_sathy_session_v1) is the SOLE source of truth.
 *
 * If expectedUserId is supplied:
 * - It MUST strictly match the authenticated user in storage.
 * - Any mismatch, missing session, or unparseable profile returns null.
 *
 * Caller-supplied user IDs are NEVER trusted as identity.
 */
export async function getVerifiedSession(expectedUserId?: string): Promise<VerifiedSession | null> {
  try {
    const session = await getAuthSession();
    if (!session || !session.userId || !session.token) {
      return null;
    }

    const authId = session.userId.trim();
    if (!authId) return null;

    // Verify internal consistency: session.userId must strictly match session.user._id
    if (!session.user || session.user._id?.trim() !== authId) {
      return null;
    }

    // STRICT IDENTITY VERIFICATION: If caller passed an expectedUserId, enforce exact match
    if (expectedUserId && typeof expectedUserId === 'string' && expectedUserId.trim()) {
      if (expectedUserId.trim() !== authId) {
        if (isDev) {
          console.warn(
            `🚨 [OFFLINE QUEUE SECURITY ALERT] Caller-supplied userId [${expectedUserId.trim()}] does NOT match active session user [${authId}]. Action rejected.`
          );
        }
        return null; // MISMATCH -> REJECT
      }
    }

    return {
      userId: authId,
      token: session.token.trim(),
    };
  } catch {
    return null;
  }
}

/**
 * Appends an item to a specific user's scoped queue.
 */
async function appendToUserQueue(
  ownerId: string,
  dateKey: string,
  routine: Partial<RoutineData>,
  timestamp: number
): Promise<void> {
  const key = getUserQueueStorageKey(ownerId);
  let existingMap: Record<string, OfflinePendingRoutine> = {};
  try {
    const raw = await Storage.getItem(key);
    if (raw) {
      existingMap = JSON.parse(raw) as Record<string, OfflinePendingRoutine>;
    }
  } catch {
    existingMap = {};
  }

  const existingData = existingMap[dateKey]?.data || {};
  existingMap[dateKey] = {
    userId: ownerId,
    data: {
      ...existingData,
      ...routine,
      user: ownerId, // Overwrite any caller-supplied routine.user with verified ownerId
      activities: routine.activities || existingData.activities,
    },
    timestamp,
  };

  await Storage.setItem(key, JSON.stringify(existingMap));
}

/**
 * Quarantines an unverified legacy, unauthenticated, or rejected routine.
 * Prevents data loss while guaranteeing data can NEVER sync without verified ownership.
 */
async function appendToQuarantine(
  dateKey: string,
  routine: Partial<RoutineData>,
  timestamp: number,
  reason: string
): Promise<void> {
  try {
    let quarantineList: QuarantinedOfflineRoutine[] = [];
    const raw = await Storage.getItem(OFFLINE_QUARANTINE_KEY);
    if (raw) {
      quarantineList = JSON.parse(raw) as QuarantinedOfflineRoutine[];
    }
    quarantineList.push({
      originalDateKey: dateKey,
      data: routine,
      timestamp,
      reason,
      quarantinedAt: Date.now(),
    });
    await Storage.setItem(OFFLINE_QUARANTINE_KEY, JSON.stringify(quarantineList));
  } catch {
    // Storage fallback
  }
}

/**
 * Migrates legacy un-scoped v1/v2 offline queues safely:
 * - If owner is verified via data.user, migrates to that user's v3 scoped queue.
 * - If owner cannot be safely determined, moves to quarantine rather than assigning to active user.
 */
async function migrateLegacyQueues(): Promise<void> {
  try {
    // 1. Migrate legacy single-item key (v1)
    const legacyV1Raw = await Storage.getItem(LEGACY_OFFLINE_KEY_V1);
    if (legacyV1Raw) {
      try {
        const parsed = JSON.parse(legacyV1Raw) as { data?: Partial<RoutineData>; timestamp?: number };
        if (parsed && parsed.data) {
          const ownerId = parsed.data.user?.trim();
          const dateKey = parsed.data.date || new Date().toISOString().split('T')[0];
          if (ownerId) {
            await appendToUserQueue(ownerId, dateKey, parsed.data, parsed.timestamp || Date.now());
          } else {
            await appendToQuarantine(
              dateKey,
              parsed.data,
              parsed.timestamp || Date.now(),
              'legacy_v1_missing_owner'
            );
          }
        }
      } catch {
        // Corrupted legacy data
      }
      await Storage.removeItem(LEGACY_OFFLINE_KEY_V1).catch(() => {});
    }

    // 2. Migrate legacy multi-date key (v2)
    const legacyV2Raw = await Storage.getItem(OFFLINE_ROUTINES_KEY_V2);
    if (legacyV2Raw) {
      try {
        const parsedMap = JSON.parse(legacyV2Raw) as Record<
          string,
          { data?: Partial<RoutineData>; timestamp?: number }
        >;
        for (const [dateKey, item] of Object.entries(parsedMap)) {
          if (!item || !item.data) continue;
          const ownerId = item.data.user?.trim();
          if (ownerId) {
            await appendToUserQueue(ownerId, dateKey, item.data, item.timestamp || Date.now());
          } else {
            await appendToQuarantine(
              dateKey,
              item.data,
              item.timestamp || Date.now(),
              'legacy_v2_missing_owner'
            );
          }
        }
      } catch {
        // Corrupted legacy data
      }
      await Storage.removeItem(OFFLINE_ROUTINES_KEY_V2).catch(() => {});
    }
  } catch {
    // Ignore migration errors
  }
}

// Active flushes map: userId -> lock timestamp
// Scoped per-user: User A's flush never blocks User B.
// Auto-expires after 30 seconds to prevent stale lock states.
const activeFlushLocks = new Map<string, number>();
const LOCK_TIMEOUT_MS = 30000;

function isFlushLocked(userId: string): boolean {
  const lockedAt = activeFlushLocks.get(userId);
  if (!lockedAt) return false;
  if (Date.now() - lockedAt > LOCK_TIMEOUT_MS) {
    activeFlushLocks.delete(userId);
    return false;
  }
  return true;
}

function acquireFlushLock(userId: string): boolean {
  if (isFlushLocked(userId)) {
    return false;
  }
  activeFlushLocks.set(userId, Date.now());
  return true;
}

function releaseFlushLock(userId: string): void {
  activeFlushLocks.delete(userId);
}

export const offlineQueue = {
  /**
   * Retrieve all pending routines grouped by date for a specific user.
   */
  async getAllPendingRoutines(userId?: string): Promise<Record<string, OfflinePendingRoutine>> {
    try {
      const session = await getVerifiedSession(userId);
      if (!session) {
        return {};
      }

      // Ensure any legacy queues are migrated or quarantined
      await migrateLegacyQueues();

      const key = getUserQueueStorageKey(session.userId);
      const raw = await Storage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, OfflinePendingRoutine>;
        // Strict runtime validation: only return entries belonging to session.userId
        const validated: Record<string, OfflinePendingRoutine> = {};
        for (const [date, item] of Object.entries(parsed)) {
          if (item && item.userId === session.userId) {
            validated[date] = item;
          }
        }
        return validated;
      }
      return {};
    } catch {
      return {};
    }
  },

  /**
   * Save or merge a failed mutation into the user-scoped multi-date offline queue.
   */
  async queuePendingRoutine(routine: Partial<RoutineData>, targetUserId?: string): Promise<void> {
    try {
      const session = await getVerifiedSession(targetUserId);
      const dateKey = routine.date || new Date().toISOString().split('T')[0];

      if (!session) {
        // If caller passed an explicit targetUserId that mismatched the active session, reject it
        if (targetUserId && targetUserId.trim()) {
          if (isDev) {
            console.warn(
              `🚨 [OFFLINE QUEUE] Rejected enqueue: caller targetUserId [${targetUserId.trim()}] mismatched active session.`
            );
          }
          await appendToQuarantine(dateKey, routine, Date.now(), 'identity_mismatch_rejected');
          return;
        }

        // If no user is authenticated at all, quarantine unauthenticated data to prevent data loss
        if (isDev) {
          console.warn('⚠️ [OFFLINE QUEUE] No authenticated session detected while queuing. Quarantining data.');
        }
        await appendToQuarantine(dateKey, routine, Date.now(), 'unauthenticated_enqueue');
        return;
      }

      // Enqueue strictly under the verified session's userId
      // Overwrite any routine.user with the verified session.userId
      await appendToUserQueue(session.userId, dateKey, routine, Date.now());
      if (isDev) {
        console.log(`💾 [OFFLINE QUEUE] Routine saved to offline queue for user [${session.userId}] date [${dateKey}]`);
      }
    } catch {
      // Storage fallback
    }
  },

  /**
   * Clear offline queue for a specific date or all dates for a user.
   */
  async clearPendingRoutine(dateKey?: string, targetUserId?: string): Promise<void> {
    try {
      const session = await getVerifiedSession(targetUserId);
      if (!session) {
        return;
      }

      const key = getUserQueueStorageKey(session.userId);
      if (!dateKey) {
        await Storage.removeItem(key);
        return;
      }

      const all = await this.getAllPendingRoutines(session.userId);
      delete all[dateKey];
      if (Object.keys(all).length === 0) {
        await Storage.removeItem(key);
      } else {
        await Storage.setItem(key, JSON.stringify(all));
      }
    } catch {
      // Storage fallback
    }
  },

  /**
   * Attempt to sync queued offline routines to the backend in sequence.
   * STRICT SECURITY:
   * 1. Only flushes routines belonging to the verified authenticated user session.
   * 2. Binds outgoing authorization headers immutably to the verified session token.
   * 3. Re-verifies stored session before EACH item to abort immediately on mid-flush session switch.
   * 4. Enforces per-user concurrency lock to prevent duplicate concurrent flushes.
   * Returns last saved RoutineData or null.
   */
  async flushPendingRoutine(expectedUserId?: string): Promise<RoutineData | null> {
    const session = await getVerifiedSession(expectedUserId);
    if (!session) {
      if (isDev) {
        console.log('🔒 [OFFLINE QUEUE] Flush skipped: No verified authenticated session or identity mismatch.');
      }
      return null;
    }

    if (!acquireFlushLock(session.userId)) {
      if (isDev) {
        console.log(`🔒 [OFFLINE QUEUE] Flush skipped: Flush already in-progress for user [${session.userId}].`);
      }
      return null;
    }

    try {
      const all = await this.getAllPendingRoutines(session.userId);
      const dates = Object.keys(all);
      if (dates.length === 0) return null;

      let lastSaved: RoutineData | null = null;
      for (const dateKey of dates) {
        const pending = all[dateKey];
        if (!pending || !pending.data) continue;

        // OWNER VERIFICATION: Double-check that this item belongs to the authenticated user
        if (pending.userId !== session.userId) {
          if (isDev) {
            console.error(
              `🚨 [OFFLINE QUEUE SECURITY ALERT] Blocked flush of item belonging to user [${pending.userId}] under active user [${session.userId}]`
            );
          }
          continue;
        }

        // MID-FLUSH SESSION CHANGE CHECK:
        // Before each asynchronous saveRoutine call, re-verify that the active session in storage
        // has NOT changed, expired, or been replaced by another user!
        const currentSession = await getVerifiedSession(session.userId);
        if (
          !currentSession ||
          currentSession.userId !== session.userId ||
          currentSession.token !== session.token
        ) {
          if (isDev) {
            console.warn(
              `🚨 [OFFLINE QUEUE SECURITY] Mid-flush session change detected for user [${session.userId}]. Aborting flush immediately to protect cross-account data. Remaining entries preserved.`
            );
          }
          break; // ABORT LOOP IMMEDIATELY. Remaining items remain in session.userId's queue!
        }

        const dataToSave = pending.data;
        // Bind outgoing authorization strictly to the verified session token
        const saved = await routineService.saveRoutine(
          {
            date: dateKey,
            wakeUpTime: dataToSave.wakeUpTime,
            waterIntake: dataToSave.waterIntake,
            studyHours: dataToSave.studyHours,
            activities: dataToSave.activities,
          },
          { token: session.token }
        );

        // Clear only after verified save
        await this.clearPendingRoutine(dateKey, session.userId);
        lastSaved = saved;
        if (isDev) {
          console.log(`✅ [OFFLINE QUEUE] Synced queued routine for user [${session.userId}] on [${dateKey}]`);
        }
      }
      return lastSaved;
    } catch (err) {
      if (isDev) {
        console.log('⏳ [OFFLINE QUEUE] Cloud sync attempt failed, keeping in offline queue:', err);
      }
      return null;
    } finally {
      releaseFlushLock(session.userId);
    }
  },

  /**
   * Retrieve quarantined entries for auditing or recovery.
   */
  async getQuarantinedRoutines(): Promise<QuarantinedOfflineRoutine[]> {
    try {
      const raw = await Storage.getItem(OFFLINE_QUARANTINE_KEY);
      return raw ? (JSON.parse(raw) as QuarantinedOfflineRoutine[]) : [];
    } catch {
      return [];
    }
  },

  /**
   * Clear quarantined entries.
   */
  async clearQuarantinedRoutines(): Promise<void> {
    try {
      await Storage.removeItem(OFFLINE_QUARANTINE_KEY);
    } catch {
      // Storage fallback
    }
  },
};

