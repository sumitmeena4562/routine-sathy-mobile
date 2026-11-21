import { Platform } from 'react-native';
import { Storage } from '@/utils/storage';
import { CircadianAlarmConfig, DEFAULT_ALARM_CONFIG } from '../types/alarm';
import { getNextAlarmDate, calculateSleepCycles } from '../utils/circadianAlarm';

const STORAGE_KEY = 'sathy_circadian_alarm_config';
const ALARM_NOTIFICATION_TAG = 'sathy-alarm-notification';
const BEDTIME_NOTIFICATION_TAG = 'sathy-bedtime-notification';
const MORNING_REMINDER_TAG = 'sathy-morning-reminder';
const EVENING_REMINDER_TAG = 'sathy-evening-reminder';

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

  async loadConfig(): Promise<CircadianAlarmConfig> {
    try {
      const raw = await Storage.getItem(STORAGE_KEY);
      if (raw) {
        return { ...DEFAULT_ALARM_CONFIG, ...JSON.parse(raw) };
      }
    } catch {
      // Storage load fallback
    }
    return DEFAULT_ALARM_CONFIG;
  }

  async saveConfig(config: CircadianAlarmConfig): Promise<void> {
    try {
      const str = JSON.stringify(config);
      await Storage.setItem(STORAGE_KEY, str);
    } catch {
      // Storage save fallback
    }
  }

  /**
   * Cancel any previously scheduled alarm & bedtime notifications
   */
  async cancelScheduledAlarms(): Promise<void> {
    try {
      const notif = getNotifications();
      if (!notif?.getAllScheduledNotificationsAsync) return;

      const scheduled = await notif.getAllScheduledNotificationsAsync();
      for (const item of scheduled) {
        const data = item.content?.data;
        if (data?.type === ALARM_NOTIFICATION_TAG || data?.type === BEDTIME_NOTIFICATION_TAG) {
          await notif.cancelScheduledNotificationAsync(item.identifier);
        }
      }
    } catch {
      // Cancel fallback
    }
  }

  /**
   * Reschedules the next alarm and bedtime notifications based on current config
   */
  async syncScheduledAlarms(config: CircadianAlarmConfig): Promise<{ nextAlarm: Date | null; nextBedtime: Date | null }> {
    await this.initChannels();
    await this.cancelScheduledAlarms();

    if (!config.enabled) {
      return { nextAlarm: null, nextBedtime: null };
    }

    const hasPermission = await this.requestPermissions();
    if (!hasPermission) {
      return { nextAlarm: null, nextBedtime: null };
    }

    const nextAlarmDate = getNextAlarmDate(config);
    let nextBedtimeDate: Date | null = null;

    if (nextAlarmDate) {
      const notif = getNotifications();
      if (notif?.scheduleNotificationAsync) {
        try {
          // Schedule Morning Anchor Alarm
          await notif.scheduleNotificationAsync({
            content: {
              title: '🌅 Morning Anchor Alarm',
              body: config.mission === 'water'
                ? 'Good morning! Drink 1 glass of water to silence the alarm & log 250ml.'
                : 'Good morning! Time to anchor your circadian rhythm.',
              sound: true,
              priority: notif.AndroidNotificationPriority?.MAX,
              data: {
                type: ALARM_NOTIFICATION_TAG,
                time: config.time,
                sound: config.sound,
                mission: config.mission,
                gradualRamp: config.gradualRampMinutes,
              },
            },
            trigger: {
              type: notif.SchedulableTriggerInputTypes?.DATE ?? 'date',
              date: nextAlarmDate,
              channelId: 'circadian-alarm',
              delivery: 'alarmClock',
            },
          });
        } catch {
          // Schedule fallback
        }

        // Schedule Bedtime Wind-Down Reverse Alarm if enabled
        if (config.bedtimeReminderEnabled) {
          const recommendations = calculateSleepCycles(config.time);
          const optimal = recommendations.find((r) => r.isRecommended) || recommendations[0];

          if (optimal) {
            const [bHourStr, bMinStr] = optimal.bedtime.split(':');
            const bHour = parseInt(bHourStr, 10);
            const bMin = parseInt(bMinStr, 10);

            const bedtimeDate = new Date(nextAlarmDate);
            bedtimeDate.setDate(nextAlarmDate.getDate() - 1);
            bedtimeDate.setHours(bHour, bMin, 0, 0);

            const now = new Date();
            if (bedtimeDate.getTime() > now.getTime()) {
              nextBedtimeDate = bedtimeDate;
              try {
                await notif.scheduleNotificationAsync({
                  content: {
                    title: '🌙 Circadian Bedtime Wind-Down',
                    body: `Sleep by ${optimal.bedtime} to catch 5 full REM sleep cycles before your ${config.time} AM anchor.`,
                    sound: true,
                    data: {
                      type: BEDTIME_NOTIFICATION_TAG,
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
            }
          }
        }
      }
    }

    return { nextAlarm: nextAlarmDate, nextBedtime: nextBedtimeDate };
  }

  /**
   * Schedule a snooze notification
   */
  async scheduleSnooze(minutes: number, config: CircadianAlarmConfig): Promise<void> {
    const notif = getNotifications();
    if (!notif?.scheduleNotificationAsync) return;

    const snoozeDate = new Date(Date.now() + minutes * 60 * 1000);
    try {
      await notif.scheduleNotificationAsync({
        content: {
          title: '⏰ Alarm Snooze',
          body: `Your ${minutes}-minute circadian snooze is up! Time to get moving.`,
          sound: true,
          priority: notif.AndroidNotificationPriority?.MAX,
          data: {
            type: ALARM_NOTIFICATION_TAG,
            sound: config.sound,
            mission: config.mission,
          },
        },
        trigger: {
          type: notif.SchedulableTriggerInputTypes?.DATE ?? 'date',
          date: snoozeDate,
          channelId: 'circadian-alarm',
          delivery: 'alarmClock',
        },
      });
    } catch {
      // Snooze fallback
    }
  }

  /**
   * Schedule or cancel daily morning/evening reminder notifications
   */
  async scheduleDailyReminder(type: 'morning' | 'evening', enabled: boolean): Promise<void> {
    const notif = getNotifications();
    if (!notif?.scheduleNotificationAsync) return;

    const tag = type === 'morning' ? MORNING_REMINDER_TAG : EVENING_REMINDER_TAG;

    // Cancel existing reminder of this type
    try {
      const scheduled = await notif.getAllScheduledNotificationsAsync?.();
      if (Array.isArray(scheduled)) {
        for (const item of scheduled) {
          if (item.content?.data?.type === tag) {
            await notif.cancelScheduledNotificationAsync?.(item.identifier);
          }
        }
      }
    } catch {
      // Fallback
    }

    if (!enabled) return;

    const hasPermission = await this.requestPermissions();
    if (!hasPermission) return;

    await this.initChannels();

    try {
      const targetHour = type === 'morning' ? 7 : 21;
      const targetMinute = 0;

      await notif.scheduleNotificationAsync({
        content: {
          title: type === 'morning' ? '🌅 Morning Mindset Check' : '🌙 Evening Routine Review',
          body: type === 'morning'
            ? 'Start your day with purpose! Log your wake time and morning habits.'
            : "Protect your streak! Take 1 minute to reflect and log today's achievements.",
          sound: true,
          data: { type: tag },
        },
        trigger: {
          type: notif.SchedulableTriggerInputTypes?.DAILY ?? 'daily',
          hour: targetHour,
          minute: targetMinute,
          channelId: 'routine-reminders',
        },
      });
    } catch {
      // Reminder schedule fallback
    }
  }

  /**
   * Listen for incoming notifications when app is foregrounded or clicked
   */
  registerListeners(onAlarmFired: (data: any) => void): () => void {
    const notif = getNotifications();
    if (!notif) return () => {};

    const handleNotification = (identifier?: string, data?: any) => {
      if (!data || data.type !== ALARM_NOTIFICATION_TAG) return;
      if (identifier) {
        if (this.handledNotificationIds.has(identifier)) return;
        this.handledNotificationIds.add(identifier);
      }
      onAlarmFired(data);
    };

    try {
      const sub1 = notif.addNotificationReceivedListener?.((notification: any) => {
        handleNotification(notification?.request?.identifier, notification?.request?.content?.data);
      });

      const sub2 = notif.addNotificationResponseReceivedListener?.((response: any) => {
        handleNotification(response?.notification?.request?.identifier, response?.notification?.request?.content?.data);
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
   * Check if app was cold-launched by tapping an alarm notification when app was killed
   */
  async checkLaunchNotification(onAlarmFired: (data: any) => void): Promise<void> {
    const notif = getNotifications();
    if (!notif?.getLastNotificationResponseAsync) return;

    try {
      const lastResponse = await notif.getLastNotificationResponseAsync();
      const identifier = lastResponse?.notification?.request?.identifier;
      const data = lastResponse?.notification?.request?.content?.data;

      if (data && data.type === ALARM_NOTIFICATION_TAG) {
        if (identifier) {
          if (this.handledNotificationIds.has(identifier)) return;
          this.handledNotificationIds.add(identifier);
        }
        onAlarmFired(data);
      }
    } catch {
      // Fallback
    }
  }
}

export const alarmScheduler = new AlarmSchedulerService();
export default alarmScheduler;
