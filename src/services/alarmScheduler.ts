import { Platform } from 'react-native';
import { Storage } from '@/utils/storage';
import { type CircadianAlarmConfig, DEFAULT_ALARM_CONFIG } from '../types/alarm';
import { getAuthSession } from './authSession';

const USER_ALARM_STORAGE_PREFIX = 'sathy_circadian_alarm_config_v2_';
const LEGACY_ALARM_STORAGE_KEY = 'sathy_circadian_alarm_config';
const LEGACY_ALARM_QUARANTINE_KEY = 'sathy_circadian_alarm_config_quarantine_v1';
const LEGACY_NOTIF_CLEANUP_KEY = 'sathy_legacy_notif_cleanup_v1';
const ALARM_NOTIFICATION_TAG = 'sathy-alarm-notification';
const BEDTIME_NOTIFICATION_TAG = 'sathy-bedtime-notification';
const MORNING_REMINDER_TAG = 'sathy-morning-reminder';
const EVENING_REMINDER_TAG = 'sathy-evening-reminder';

export interface QuarantinedLegacyAlarmConfig {
  rawData: unknown;
  reason: 'missing_owner' | 'owner_mismatch' | 'corrupt_legacy';
  explicitOwnerId?: string;
  quarantinedAt: number;
}

export interface AlarmNotificationData {
  type?: string;
  ownerId?: string;
  [key: string]: unknown;
}

export interface AlarmNotificationOptions {
  ownerId?: string;
  includeReminders?: boolean;
  epoch?: number;
  throwOnError?: boolean;
}

export function getUserAlarmStorageKey(userId: string): string {
  return `${USER_ALARM_STORAGE_PREFIX}${userId}`;
}

export function getLegacyAlarmQuarantineKey(): string {
  return LEGACY_ALARM_QUARANTINE_KEY;
}

export function getLegacyNotifCleanupKey(): string {
  return LEGACY_NOTIF_CLEANUP_KEY;
}

function getIosAlarmSound(sound?: CircadianAlarmConfig['sound']): string | true {
  const soundFileMap: Record<string, string> = {
    'sunrise-forest': 'sunrise_forest.wav',
    'ocean-waves': 'ocean_waves.wav',
    'zen-bowl': 'zen_bowl.wav',
    'energetic-dawn': 'energetic_dawn.wav',
  };
  return (sound && soundFileMap[sound]) || true;
}

function getValidOwnerIdFromData(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const raw = (data as Record<string, unknown>).ownerId;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isKnownAppNotificationTag(tagType: unknown): boolean {
  return (
    tagType === ALARM_NOTIFICATION_TAG ||
    tagType === BEDTIME_NOTIFICATION_TAG ||
    tagType === MORNING_REMINDER_TAG ||
    tagType === EVENING_REMINDER_TAG
  );
}

async function resolveVerifiedAlarmOwnerId(expectedUserId?: string): Promise<string | null> {
  try {
    const session = await getAuthSession();
    if (!session || !session.userId || !session.token) {
      return null;
    }
    const activeId = session.userId.trim();
    if (!activeId || session.user?._id?.trim() !== activeId) {
      return null;
    }
    if (expectedUserId !== undefined) {
      const targetId = typeof expectedUserId === 'string' ? expectedUserId.trim() : '';
      if (!targetId || targetId !== activeId) {
        return null;
      }
    }
    return activeId;
  } catch {
    return null;
  }
}

function extractSanitizedAlarmConfig(parsed: Record<string, unknown>): CircadianAlarmConfig {
  const { ownerId: _ignoredOwnerId, userId: _ignoredUserId, ...configFields } = parsed;
  return {
    ...DEFAULT_ALARM_CONFIG,
    ...(configFields as Partial<CircadianAlarmConfig>),
  };
}

// Safe lazy accessor for expo-notifications
function getNotifications(): any {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications');
  } catch {
    return null;
  }
}

// Set notification behavior if module is present
try {
  const notif = getNotifications();
  if (notif?.setNotificationHandler) {
    notif.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  }
} catch {
  // Notification handler fallback
}

class AlarmSchedulerService {
  private hasInitializedChannels = false;
  private handledNotificationIds: Set<string> = new Set();
  private configOpQueue: Promise<void> = Promise.resolve();
  private notificationQueue: Promise<void> = Promise.resolve();
  private notificationEpoch = 0;

  private enqueueConfigOp<T>(op: () => Promise<T>): Promise<T> {
    const next = this.configOpQueue.then(op, op);
    this.configOpQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private enqueueNotificationOp<T>(op: () => Promise<T>): Promise<T> {
    const next = this.notificationQueue.then(op, op);
    this.notificationQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  /**
   * Synchronously invalidates any in-flight or queued notification scheduling operations.
   * Called on logout or account switch before new user state settles.
   */
  invalidatePendingNotifications(): number {
    this.notificationEpoch += 1;
    return this.notificationEpoch;
  }

  getNotificationEpoch(): number {
    return this.notificationEpoch;
  }

  async initChannels() {
    if (this.hasInitializedChannels || Platform.OS !== 'android') return;
    try {
      const notif = getNotifications();
      if (!notif?.setNotificationChannelAsync) return;

      await notif.setNotificationChannelAsync('circadian-alarm', {
        name: 'Circadian Wake Alarm',
        importance: notif.AndroidImportance?.MAX ?? 7,
        vibrationPattern: [0, 500, 250, 500],
        enableVibrate: true,
        enableLights: true,
        lightColor: '#F59E0B',
        lockscreenVisibility: notif.AndroidNotificationVisibility?.PUBLIC ?? 1,
        bypassDnd: true,
        sound: 'default',
        audioAttributes: {
          usage: notif.AndroidAudioUsage?.ALARM ?? 4,
          contentType: notif.AndroidAudioContentType?.SONIFICATION ?? 4,
        },
      });

      await notif.setNotificationChannelAsync('circadian-bedtime', {
        name: 'Circadian Bedtime Wind-Down',
        importance: notif.AndroidImportance?.HIGH ?? 4,
        lightColor: '#6366F1',
      });

      await notif.setNotificationChannelAsync('routine-reminders', {
        name: 'Daily Routine Reminders',
        importance: notif.AndroidImportance?.DEFAULT ?? 3,
        lightColor: '#1E9E5A',
      });

      this.hasInitializedChannels = true;
    } catch {
      // Channel initialization fallback
    }
  }

  async requestPermissions(): Promise<boolean> {
    try {
      const notif = getNotifications();
      if (!notif?.getPermissionsAsync) return false;

      const { status: existingStatus } = await notif.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted' && notif.requestPermissionsAsync) {
        const { status } = await notif.requestPermissionsAsync();
        finalStatus = status;
      }
      return finalStatus === 'granted';
    } catch {
      return false;
    }
  }

  async hasExactAlarmPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') return true;
    try {
      const notif = getNotifications();
      if (!notif?.getExactAlarmPermissionsAsync) return true;
      const res = await notif.getExactAlarmPermissionsAsync();
      return res?.status === 'granted' || Boolean(res?.granted);
    } catch {
      return true;
    }
  }

  async requestExactAlarmPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') return true;
    try {
      const notif = getNotifications();
      if (!notif?.requestExactAlarmPermissionsAsync) return true;
      const res = await notif.requestExactAlarmPermissionsAsync();
      return res?.status === 'granted' || Boolean(res?.granted);
    } catch {
      return false;
    }
  }

  private async quarantineLegacyConfigUnlocked(
    expectedOwnerId: string,
    rawLegacy: string,
    parsedLegacy: Record<string, unknown> | null,
    reason: QuarantinedLegacyAlarmConfig['reason'],
    explicitOwnerId?: string
  ): Promise<boolean> {
    let quarantineList: QuarantinedLegacyAlarmConfig[] = [];
    const existingRaw = await Storage.getItem(LEGACY_ALARM_QUARANTINE_KEY);
    if (existingRaw) {
      try {
        const parsed = JSON.parse(existingRaw);
        if (Array.isArray(parsed)) {
          quarantineList = parsed as QuarantinedLegacyAlarmConfig[];
        }
      } catch {
        quarantineList = [];
      }
    }

    // Reverify expected owner after storage read before quarantining or deleting legacy key
    const verifiedBeforeWrite = await resolveVerifiedAlarmOwnerId(expectedOwnerId);
    if (!verifiedBeforeWrite) {
      return false;
    }

    const serializedIncoming = JSON.stringify(parsedLegacy ?? rawLegacy);
    const alreadyQuarantined = quarantineList.some(
      (entry) =>
        entry &&
        entry.reason === reason &&
        (entry.explicitOwnerId || '') === (explicitOwnerId || '') &&
        JSON.stringify(entry.rawData) === serializedIncoming
    );

    if (!alreadyQuarantined) {
      quarantineList.push({
        rawData: parsedLegacy ?? rawLegacy,
        reason,
        ...(explicitOwnerId ? { explicitOwnerId } : {}),
        quarantinedAt: Date.now(),
      });
      await Storage.setItem(LEGACY_ALARM_QUARANTINE_KEY, JSON.stringify(quarantineList));
    }

    const verifiedBeforeRemove = await resolveVerifiedAlarmOwnerId(expectedOwnerId);
    if (!verifiedBeforeRemove) {
      return false;
    }

    // Only remove legacy key after quarantine persistence and owner recheck succeeded
    await Storage.removeItem(LEGACY_ALARM_STORAGE_KEY);
    return true;
  }

  /**
   * Retrieve quarantined legacy alarm configurations (diagnostics / recovery inspection).
   */
  async getQuarantinedLegacyConfigs(): Promise<QuarantinedLegacyAlarmConfig[]> {
    return this.enqueueConfigOp(async () => {
      try {
        const raw = await Storage.getItem(LEGACY_ALARM_QUARANTINE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as QuarantinedLegacyAlarmConfig[]) : [];
      } catch {
        return [];
      }
    });
  }

  /**
   * Load persisted alarm config strictly for a verified authenticated owner.
   * Serialized to prevent concurrent migration races or save overwrites.
   * Re-verifies authenticated session after storage awaits and before writes/deletes.
   */
  async loadConfig(userId?: string): Promise<CircadianAlarmConfig> {
    return this.enqueueConfigOp(async () => {
      let ownerId: string | null = null;
      try {
        ownerId = await resolveVerifiedAlarmOwnerId(userId);
        if (!ownerId) {
          return { ...DEFAULT_ALARM_CONFIG, enabled: false };
        }

        const userKey = getUserAlarmStorageKey(ownerId);
        const raw = await Storage.getItem(userKey);
        if (raw) {
          const verifiedAfterScopedRead = await resolveVerifiedAlarmOwnerId(ownerId);
          if (!verifiedAfterScopedRead) {
            return { ...DEFAULT_ALARM_CONFIG, enabled: false };
          }
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          return extractSanitizedAlarmConfig(parsed);
        }

        const rawLegacy = await Storage.getItem(LEGACY_ALARM_STORAGE_KEY);
        if (rawLegacy) {
          const verifiedAfterLegacyRead = await resolveVerifiedAlarmOwnerId(ownerId);
          if (!verifiedAfterLegacyRead) {
            return { ...DEFAULT_ALARM_CONFIG, enabled: false };
          }

          let parsedLegacy: Record<string, unknown> | null = null;
          try {
            const candidate = JSON.parse(rawLegacy);
            if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
              parsedLegacy = candidate as Record<string, unknown>;
            }
          } catch {
            parsedLegacy = null;
          }

          if (!parsedLegacy) {
            const quarantined = await this.quarantineLegacyConfigUnlocked(
              ownerId,
              rawLegacy,
              null,
              'corrupt_legacy'
            );
            return quarantined
              ? { ...DEFAULT_ALARM_CONFIG }
              : { ...DEFAULT_ALARM_CONFIG, enabled: false };
          }

          const explicitOwner =
            typeof parsedLegacy.ownerId === 'string' && parsedLegacy.ownerId.trim()
              ? parsedLegacy.ownerId.trim()
              : typeof parsedLegacy.userId === 'string' && parsedLegacy.userId.trim()
                ? parsedLegacy.userId.trim()
                : '';

          if (explicitOwner && explicitOwner === ownerId) {
            const verifiedBeforeMigrate = await resolveVerifiedAlarmOwnerId(ownerId);
            if (!verifiedBeforeMigrate) {
              return { ...DEFAULT_ALARM_CONFIG, enabled: false };
            }
            const migrated = extractSanitizedAlarmConfig(parsedLegacy);
            await Storage.setItem(userKey, JSON.stringify(migrated));

            const verifiedBeforeRemove = await resolveVerifiedAlarmOwnerId(ownerId);
            if (!verifiedBeforeRemove) {
              return { ...DEFAULT_ALARM_CONFIG, enabled: false };
            }
            await Storage.removeItem(LEGACY_ALARM_STORAGE_KEY);
            return migrated;
          }

          // Unowned or mismatched legacy config: quarantine safely without deleting until persisted
          const quarantined = await this.quarantineLegacyConfigUnlocked(
            ownerId,
            rawLegacy,
            parsedLegacy,
            explicitOwner ? 'owner_mismatch' : 'missing_owner',
            explicitOwner || undefined
          );
          return quarantined
            ? { ...DEFAULT_ALARM_CONFIG }
            : { ...DEFAULT_ALARM_CONFIG, enabled: false };
        }
      } catch {
        // Storage read/write failure preserves original legacy payload untouched
        if (!ownerId) {
          return { ...DEFAULT_ALARM_CONFIG, enabled: false };
        }
      }
      return { ...DEFAULT_ALARM_CONFIG };
    });
  }

  /**
   * Persist alarm config strictly under the verified authenticated owner.
   * Serialized alongside loadConfig/migration so newer saves are never overwritten.
   */
  async saveConfig(config: CircadianAlarmConfig, userId?: string): Promise<void> {
    return this.enqueueConfigOp(async () => {
      try {
        const ownerId = await resolveVerifiedAlarmOwnerId(userId);
        if (!ownerId) return;
        const str = JSON.stringify(config);
        await Storage.setItem(getUserAlarmStorageKey(ownerId), str);
      } catch {
        // Storage save fallback
      }
    });
  }

  private async cleanupLegacyNotificationsUnlocked(): Promise<boolean> {
    try {
      const marker = await Storage.getItem(LEGACY_NOTIF_CLEANUP_KEY);
      if (marker === 'true') {
        return true;
      }

      const notif = getNotifications();
      if (!notif?.getAllScheduledNotificationsAsync || !notif?.cancelScheduledNotificationAsync) {
        return true;
      }

      const scheduled = await notif.getAllScheduledNotificationsAsync();
      if (Array.isArray(scheduled)) {
        for (const item of scheduled) {
          const data = item.content?.data;
          if (!isKnownAppNotificationTag(data?.type)) {
            continue;
          }
          // Cancel ONLY legacy app notifications lacking valid ownerId metadata
          if (!getValidOwnerIdFromData(data)) {
            await notif.cancelScheduledNotificationAsync(item.identifier);
          }
        }
      }

      await Storage.setItem(LEGACY_NOTIF_CLEANUP_KEY, 'true');
      return true;
    } catch {
      // Never mark cleanup complete when any cancellation or marker write fails
      return false;
    }
  }

  /**
   * Runs one-time serialized cleanup of legacy untagged sathy-* notifications.
   * Returns true if cleanup completed or was already complete, false if an error occurred.
   */
  async cleanupLegacyUntaggedNotifications(): Promise<boolean> {
    return this.enqueueNotificationOp(async () => {
      return this.cleanupLegacyNotificationsUnlocked();
    });
  }

  private async cancelScheduledNotificationsUnlocked(options?: {
    ownerId?: string;
    includeReminders?: boolean;
    capturedEpoch?: number;
    throwOnError?: boolean;
  }): Promise<void> {
    try {
      const targetOwnerId = options?.ownerId?.trim();
      if (
        !targetOwnerId &&
        options?.capturedEpoch !== undefined &&
        options.capturedEpoch !== this.notificationEpoch
      ) {
        return;
      }

      const notif = getNotifications();
      if (!notif?.getAllScheduledNotificationsAsync) return;

      const scheduled = await notif.getAllScheduledNotificationsAsync();
      if (
        !targetOwnerId &&
        options?.capturedEpoch !== undefined &&
        options.capturedEpoch !== this.notificationEpoch
      ) {
        return;
      }

      const activeOwner = await resolveVerifiedAlarmOwnerId();
      const includeReminders = options?.includeReminders ?? true;

      for (const item of scheduled) {
        const data = item.content?.data;
        const tagType = data?.type;
        const isAlarmTag =
          tagType === ALARM_NOTIFICATION_TAG || tagType === BEDTIME_NOTIFICATION_TAG;
        const isReminderTag =
          tagType === MORNING_REMINDER_TAG || tagType === EVENING_REMINDER_TAG;

        if (!isAlarmTag && !(includeReminders && isReminderTag)) {
          continue;
        }

        const itemOwner = getValidOwnerIdFromData(data) ?? '';

        if (targetOwnerId) {
          // Owner-targeted cleanup: cancel notifications belonging to targetOwnerId or legacy untagged;
          // NEVER cancel notifications owned by another active account.
          if (itemOwner && itemOwner !== targetOwnerId) {
            continue;
          }
        } else if (activeOwner && itemOwner && itemOwner === activeOwner) {
          // Unscoped cleanup must never delete notifications owned by the active signed-in user
          continue;
        }

        await notif.cancelScheduledNotificationAsync(item.identifier);
      }
    } catch (err) {
      if (options?.throwOnError) {
        throw err;
      }
      // Cancel fallback
    }
  }

  /**
   * Cancel previously scheduled notifications safely with FIFO serialization and owner filtering.
   * Does not increment notificationEpoch, preventing cancellation calls from aborting newer syncs.
   * Defaults includeReminders=true for logout/account-switch teardown.
   */
  async cancelScheduledAlarms(options?: AlarmNotificationOptions): Promise<void> {
    const targetOwnerId = options?.ownerId?.trim() || undefined;
    const includeReminders = options?.includeReminders ?? true;
    const throwOnError = options?.throwOnError ?? false;
    const capturedEpoch = options?.epoch;

    return this.enqueueNotificationOp(async () => {
      if (
        !targetOwnerId &&
        capturedEpoch !== undefined &&
        capturedEpoch !== this.notificationEpoch
      ) {
        return;
      }

      await this.cleanupLegacyNotificationsUnlocked();

      await this.cancelScheduledNotificationsUnlocked({
        ownerId: targetOwnerId,
        includeReminders,
        capturedEpoch: targetOwnerId ? undefined : capturedEpoch,
        throwOnError,
      });
    });
  }

  /**
   * Reschedules the next alarm and bedtime notifications strictly for the verified owner.
   */
  async syncScheduledAlarms(
    config: CircadianAlarmConfig,
    options?: { ownerId?: string; epoch?: number }
  ): Promise<{
    nextAlarm: Date | null;
    nextBedtime: Date | null;
    permissionDenied?: boolean;
    exactAlarmDenied?: boolean;
    error?: string | null;
  }> {
    const capturedEpoch = options?.epoch ?? this.notificationEpoch;
    return this.enqueueNotificationOp(async () => {
      await this.cleanupLegacyNotificationsUnlocked();

      if (capturedEpoch !== this.notificationEpoch) {
        return { nextAlarm: null, nextBedtime: null };
      }

      const ownerId = await resolveVerifiedAlarmOwnerId(options?.ownerId);
      if (!ownerId || capturedEpoch !== this.notificationEpoch) {
        return { nextAlarm: null, nextBedtime: null };
      }

      await this.initChannels();
      if (capturedEpoch !== this.notificationEpoch) {
        return { nextAlarm: null, nextBedtime: null };
      }

      // Preserve active user's daily morning/evening reminders while refreshing wake & bedtime alarms
      await this.cancelScheduledNotificationsUnlocked({
        ownerId,
        includeReminders: false,
      });

      if (!config.enabled || capturedEpoch !== this.notificationEpoch) {
        return { nextAlarm: null, nextBedtime: null };
      }

      const hasPermission = await this.requestPermissions();
      if (!hasPermission || capturedEpoch !== this.notificationEpoch) {
        return {
          nextAlarm: null,
          nextBedtime: null,
          permissionDenied: !hasPermission,
        };
      }

      const hasExactAlarm = await this.hasExactAlarmPermission();
      const { getNextAlarmDate, calculateSleepCycles, formatAlarmTime12hr } = await import(
        '../utils/circadianAlarm'
      );
      const postPermOwner = await resolveVerifiedAlarmOwnerId(ownerId);
      if (!postPermOwner || capturedEpoch !== this.notificationEpoch) {
        return { nextAlarm: null, nextBedtime: null };
      }

      const nextAlarmDate = getNextAlarmDate(config);
      let nextBedtimeDate: Date | null = null;
      let scheduleError: string | null = null;

      if (nextAlarmDate) {
        const notif = getNotifications();
        if (notif?.scheduleNotificationAsync) {
          const [hStr, mStr] = (config.time || '06:00').split(':');
          const targetHour = Math.max(0, Math.min(23, parseInt(hStr, 10) || 6));
          const targetMinute = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0));
          const iosSound = getIosAlarmSound(config.sound);

          const activeDays = Array.isArray(config.days) && config.days.length > 0 ? config.days : [];
          for (const day of activeDays) {
            try {
              await notif.scheduleNotificationAsync({
                content: {
                  title: '🌅 Morning Anchor Alarm',
                  body:
                    config.mission === 'water'
                      ? 'Good morning! Drink 1 glass of water to start your day.'
                      : 'Good morning! Time to anchor your circadian rhythm.',
                  sound: Platform.OS === 'ios' ? iosSound : true,
                  interruptionLevel: 'timeSensitive',
                  priority: notif.AndroidNotificationPriority?.MAX,
                  data: {
                    type: ALARM_NOTIFICATION_TAG,
                    ownerId: postPermOwner,
                    time: config.time,
                    sound: config.sound,
                    mission: config.mission,
                    gradualRamp: config.gradualRampMinutes,
                  },
                },
                trigger: {
                  type: notif.SchedulableTriggerInputTypes?.WEEKLY ?? 'weekly',
                  weekday: day + 1, // 1=Sun .. 7=Sat
                  hour: targetHour,
                  minute: targetMinute,
                  channelId: 'circadian-alarm',
                  delivery: 'alarmClock',
                },
              });
            } catch (err: unknown) {
              scheduleError =
                err instanceof Error ? err.message : 'Failed to schedule alarm notification';
            }
          }

          const postMorningOwner = await resolveVerifiedAlarmOwnerId(postPermOwner);
          if (!postMorningOwner || capturedEpoch !== this.notificationEpoch) {
            await this.cancelScheduledNotificationsUnlocked({
              ownerId: postPermOwner,
              includeReminders: false,
            });
            return { nextAlarm: null, nextBedtime: null };
          }

          // Schedule Bedtime Wind-Down Reverse Alarm if enabled
          if (config.bedtimeReminderEnabled) {
            const recommendations = calculateSleepCycles(config.time);
            const optimal = recommendations.find((r) => r.isRecommended) || recommendations[0];

            if (optimal) {
              const offsetMinutes = 15 + optimal.cycles * 90;
              const bedtimeDate = new Date(nextAlarmDate.getTime() - offsetMinutes * 60 * 1000);

              const now = new Date();
              if (bedtimeDate.getTime() > now.getTime()) {
                const postAlarmOwner = await resolveVerifiedAlarmOwnerId(postMorningOwner);
                if (!postAlarmOwner || capturedEpoch !== this.notificationEpoch) {
                  await this.cancelScheduledNotificationsUnlocked({
                    ownerId: postPermOwner,
                    includeReminders: false,
                  });
                  return { nextAlarm: null, nextBedtime: null };
                }
                nextBedtimeDate = bedtimeDate;
                try {
                  await notif.scheduleNotificationAsync({
                    content: {
                      title: '🌙 Circadian Bedtime Wind-Down',
                      body: `Sleep by ${formatAlarmTime12hr(optimal.bedtime)} to catch 5 full REM sleep cycles before your ${formatAlarmTime12hr(config.time)} anchor.`,
                      sound: true,
                      data: {
                        type: BEDTIME_NOTIFICATION_TAG,
                        ownerId: postAlarmOwner,
                        bedtime: optimal.bedtime,
                      },
                    },
                    trigger: {
                      type: notif.SchedulableTriggerInputTypes?.DATE ?? 'date',
                      date: bedtimeDate,
                      channelId: 'circadian-bedtime',
                    },
                  });
                } catch {
                  // Bedtime schedule fallback
                }

                const postBedtimeOwner = await resolveVerifiedAlarmOwnerId(postAlarmOwner);
                if (!postBedtimeOwner || capturedEpoch !== this.notificationEpoch) {
                  await this.cancelScheduledNotificationsUnlocked({
                    ownerId: postAlarmOwner,
                    includeReminders: false,
                  });
                  return { nextAlarm: null, nextBedtime: null };
                }
              }
            }
          }
        }
      }

      return {
        nextAlarm: nextAlarmDate,
        nextBedtime: nextBedtimeDate,
        exactAlarmDenied: !hasExactAlarm,
        error: scheduleError,
      };
    });
  }

  /**
   * Schedule a snooze notification strictly for the verified active owner.
   */
  async scheduleSnooze(
    minutes: number,
    config: CircadianAlarmConfig,
    options?: { ownerId?: string; epoch?: number }
  ): Promise<boolean> {
    const capturedEpoch = options?.epoch ?? this.notificationEpoch;
    return this.enqueueNotificationOp(async () => {
      await this.cleanupLegacyNotificationsUnlocked();

      if (capturedEpoch !== this.notificationEpoch) return false;

      const ownerId = await resolveVerifiedAlarmOwnerId(options?.ownerId);
      if (!ownerId || capturedEpoch !== this.notificationEpoch) return false;

      const notif = getNotifications();
      if (!notif?.scheduleNotificationAsync) return false;

      const snoozeDate = new Date(Date.now() + minutes * 60 * 1000);
      try {
        const scheduledId = await notif.scheduleNotificationAsync({
          content: {
            title: '⏰ Alarm Snooze',
            body: `Your ${minutes}-minute circadian snooze is up! Time to get moving.`,
            sound: Platform.OS === 'ios' ? getIosAlarmSound(config.sound) : true,
            priority: notif.AndroidNotificationPriority?.MAX,
            data: {
              type: ALARM_NOTIFICATION_TAG,
              ownerId,
              sound: config.sound,
              mission: config.mission,
              isSnooze: true,
            },
          },
          trigger: {
            type: notif.SchedulableTriggerInputTypes?.DATE ?? 'date',
            date: snoozeDate,
            channelId: 'circadian-alarm',
            delivery: 'alarmClock',
          },
        });

        const postScheduleOwner = await resolveVerifiedAlarmOwnerId(ownerId);
        if (!postScheduleOwner || capturedEpoch !== this.notificationEpoch) {
          if (typeof scheduledId === 'string') {
            await notif.cancelScheduledNotificationAsync?.(scheduledId).catch(() => {});
          }
          await this.cancelScheduledNotificationsUnlocked({
            ownerId,
            includeReminders: false,
          });
          return false;
        }
        return true;
      } catch {
        // Snooze fallback
        return false;
      }
    });
  }

  private async cancelReminderByTagUnlocked(
    notif: any,
    tag: string,
    ownerId: string,
    scheduledId?: unknown
  ): Promise<void> {
    try {
      if (typeof scheduledId === 'string') {
        await notif.cancelScheduledNotificationAsync?.(scheduledId).catch(() => {});
      }
      const scheduled = await notif.getAllScheduledNotificationsAsync?.();
      if (Array.isArray(scheduled)) {
        for (const item of scheduled) {
          const data = item.content?.data;
          const itemOwner = getValidOwnerIdFromData(data) ?? '';
          if (data?.type === tag && (!itemOwner || itemOwner === ownerId)) {
            await notif.cancelScheduledNotificationAsync?.(item.identifier);
          }
        }
      }
    } catch {
      // Fallback
    }
  }

  /**
   * Schedule or cancel daily morning/evening reminder notifications for the verified owner.
   */
  async scheduleDailyReminder(
    type: 'morning' | 'evening',
    enabled: boolean,
    options?: { ownerId?: string; epoch?: number }
  ): Promise<void> {
    const capturedEpoch = options?.epoch ?? this.notificationEpoch;
    return this.enqueueNotificationOp(async () => {
      await this.cleanupLegacyNotificationsUnlocked();

      if (capturedEpoch !== this.notificationEpoch) return;

      const ownerId = await resolveVerifiedAlarmOwnerId(options?.ownerId);
      if (!ownerId || capturedEpoch !== this.notificationEpoch) return;

      const notif = getNotifications();
      if (!notif?.scheduleNotificationAsync) return;

      const tag = type === 'morning' ? MORNING_REMINDER_TAG : EVENING_REMINDER_TAG;
      await this.cancelReminderByTagUnlocked(notif, tag, ownerId);

      const postCancelOwner = await resolveVerifiedAlarmOwnerId(ownerId);
      if (!postCancelOwner || !enabled || capturedEpoch !== this.notificationEpoch) return;

      const hasPermission = await this.requestPermissions();
      if (!hasPermission || capturedEpoch !== this.notificationEpoch) return;

      await this.initChannels();
      if (capturedEpoch !== this.notificationEpoch) return;

      const postPermOwner = await resolveVerifiedAlarmOwnerId(postCancelOwner);
      if (!postPermOwner || capturedEpoch !== this.notificationEpoch) return;

      try {
        const targetHour = type === 'morning' ? 7 : 21;
        const targetMinute = 0;

        const scheduledId = await notif.scheduleNotificationAsync({
          content: {
            title: type === 'morning' ? '🌅 Morning Mindset Check' : '🌙 Evening Routine Review',
            body: type === 'morning'
              ? 'Start your day with purpose! Log your wake time and morning habits.'
              : "Protect your streak! Take 1 minute to reflect and log today's achievements.",
            sound: true,
            data: { type: tag, ownerId: postPermOwner },
          },
          trigger: {
            type: notif.SchedulableTriggerInputTypes?.DAILY ?? 'daily',
            hour: targetHour,
            minute: targetMinute,
            channelId: 'routine-reminders',
          },
        });

        const postScheduleOwner = await resolveVerifiedAlarmOwnerId(postPermOwner);
        if (!postScheduleOwner || capturedEpoch !== this.notificationEpoch) {
          await this.cancelReminderByTagUnlocked(notif, tag, postPermOwner, scheduledId);
        }
      } catch {
        // Reminder schedule fallback
      }
    });
  }

  /**
   * Listen for incoming notifications when app is foregrounded or clicked.
   * Rejects malformed or ownerless notifications and forwards verified payload data to handler.
   */
  registerListeners(onAlarmFired: (data: AlarmNotificationData) => void): () => void {
    const notif = getNotifications();
    if (!notif) return () => {};

    const handleNotification = async (identifier?: string, data?: unknown) => {
      if (!data || typeof data !== 'object') return;
      const payload = data as AlarmNotificationData;
      if (payload.type !== ALARM_NOTIFICATION_TAG) return;
      const payloadOwnerId = getValidOwnerIdFromData(payload);
      if (!payloadOwnerId) return;

      const verifiedOwner = await resolveVerifiedAlarmOwnerId(payloadOwnerId);
      if (!verifiedOwner || verifiedOwner !== payloadOwnerId) return;

      if (identifier) {
        if (this.handledNotificationIds.has(identifier)) return;
        this.handledNotificationIds.add(identifier);
      }
      onAlarmFired(payload);
    };

    try {
      const sub1 = notif.addNotificationReceivedListener?.((notification: any) => {
        void handleNotification(notification?.request?.identifier, notification?.request?.content?.data);
      });

      const sub2 = notif.addNotificationResponseReceivedListener?.((response: any) => {
        void handleNotification(
          response?.notification?.request?.identifier,
          response?.notification?.request?.content?.data
        );
      });

      return () => {
        sub1?.remove?.();
        sub2?.remove?.();
      };
    } catch {
      return () => {};
    }
  }

  /**
   * Check if app was cold-launched by tapping an alarm notification when app was killed.
   * Requires valid owner metadata matching the stored authenticated session.
   */
  async checkLaunchNotification(onAlarmFired: (data: AlarmNotificationData) => void): Promise<void> {
    const notif = getNotifications();
    if (!notif?.getLastNotificationResponseAsync) return;

    try {
      const lastResponse = await notif.getLastNotificationResponseAsync();
      const identifier = lastResponse?.notification?.request?.identifier;
      const rawData = lastResponse?.notification?.request?.content?.data;
      if (!rawData || typeof rawData !== 'object') return;

      const payload = rawData as AlarmNotificationData;
      if (payload.type !== ALARM_NOTIFICATION_TAG) return;

      const payloadOwnerId = getValidOwnerIdFromData(payload);
      if (!payloadOwnerId) return;

      const verifiedOwner = await resolveVerifiedAlarmOwnerId(payloadOwnerId);
      if (!verifiedOwner || verifiedOwner !== payloadOwnerId) return;

      if (identifier) {
        if (this.handledNotificationIds.has(identifier)) return;
        this.handledNotificationIds.add(identifier);
      }
      onAlarmFired(payload);
    } catch {
      // Fallback
    }
  }
}

export const alarmScheduler = new AlarmSchedulerService();
export default alarmScheduler;
