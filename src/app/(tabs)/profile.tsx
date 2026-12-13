import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

import {
  AmbientAtmosphere,
  Button,
  Card,
  RoutineSathyEmblem,
  ScaledText as Text,
  TextField,
  ToggleSwitch,
  getFloatingTabBarMetrics,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useThemeContext, type UserThemePreference } from '@/context/ThemeContext';
import {
  areGoalsEqual,
  DEFAULT_PROFILE_GOALS,
  getInitials,
  getUserGoalsCacheKey,
  MAX_PASSWORD_LENGTH,
  MAX_PROFILE_NAME_LENGTH,
  MAX_STUDY_TARGET,
  MAX_WAKE_MINUTES,
  MAX_WATER_TARGET,
  MIN_STUDY_TARGET,
  MIN_WAKE_MINUTES,
  MIN_WATER_TARGET,
  normalizeProfileGoals,
  type ReminderSettingKey,
  resolveReminderRollback,
  resolveReminderSettings,
  stepStudyTarget,
  stepWakeTime,
  stepWaterTarget,
  STUDY_STEP_HOURS,
  validatePasswordChange,
  validateProfileName,
  WAKE_STEP_MINUTES,
  WATER_STEP_LITERS,
} from '@/features/profile/profileUtils';
import { useTheme } from '@/hooks/use-theme';
import { alarmScheduler } from '@/services/alarmScheduler';
import { authService } from '@/services/auth';
import { routineService } from '@/services/routine';
import {
  PrimitiveTokens,
  SemanticDarkTokens,
  SemanticLightTokens,
} from '@/theme/tokens.generated';
import type { UserSettings } from '@/types/auth';
import type { UserGoals } from '@/types/routine';
import { applyOtaUpdate, checkAndFetchOtaUpdate } from '@/utils/appUpdates';
import { formatTime12hr, parseMinutesFromHHMM } from '@/utils/dateTime';
import { triggerHaptic } from '@/utils/haptics';
import { LEGAL_URLS, openLegalUrl } from '@/utils/legal';
import { getVerifiedSession } from '@/utils/offlineQueue';
import {
  hydrateSensoryPreferences,
  playCompletionSound,
  setCompletionSoundPreference,
  setHapticPreference,
} from '@/utils/sensory';
import { Storage } from '@/utils/storage';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

interface TargetStepperRowProps {
  icon: IoniconName;
  iconColor: string;
  tileBg: string;
  tileSize: number;
  label: string;
  sublabel: string;
  valueText: string;
  onDecrement: () => void;
  onIncrement: () => void;
  decrementDisabled?: boolean;
  incrementDisabled?: boolean;
  decrementA11yLabel: string;
  incrementA11yLabel: string;
  isNarrowPhone: boolean;
  theme: ReturnType<typeof useTheme>;
}

function TargetStepperRow({
  icon,
  iconColor,
  tileBg,
  tileSize,
  label,
  sublabel,
  valueText,
  onDecrement,
  onIncrement,
  decrementDisabled = false,
  incrementDisabled = false,
  decrementA11yLabel,
  incrementA11yLabel,
  isNarrowPhone,
  theme,
}: TargetStepperRowProps) {
  return (
    <View style={[styles.targetRow, isNarrowPhone && styles.targetRowStacked]}>
      <View style={styles.rowLeft}>
        <View
          style={[
            styles.iconTile,
            {
              width: tileSize,
              height: tileSize,
              backgroundColor: tileBg,
            },
          ]}>
          <Ionicons name={icon} size={20} color={iconColor} />
        </View>
        <View style={styles.rowTextCol}>
          <Text
            style={[styles.rowTitle, { color: theme.colors.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}>
            {label}
          </Text>
          <Text style={[styles.rowSub, { color: theme.colors.textSecondary }]}>
            {sublabel}
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.stepperContainer,
          {
            backgroundColor: theme.colors.surfaceAlt,
            borderColor: theme.colors.borderSubtle,
          },
          isNarrowPhone && styles.stepperContainerStacked,
        ]}>
        <Pressable
          onPress={onDecrement}
          disabled={decrementDisabled}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 4 }}
          accessibilityRole="button"
          accessibilityLabel={decrementA11yLabel}
          accessibilityState={{ disabled: decrementDisabled }}
          style={({ pressed }) => [
            styles.stepperBtn,
            { backgroundColor: theme.colors.surface },
            decrementDisabled && styles.stepperBtnDisabled,
            pressed && !decrementDisabled && styles.pressedFade,
          ]}>
          <Ionicons name="remove" size={16} color={theme.colors.text} />
        </Pressable>

        <Text
          style={[styles.stepperValText, { color: theme.colors.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.82}
          accessibilityLabel={`${label}: ${valueText}`}>
          {valueText}
        </Text>

        <Pressable
          onPress={onIncrement}
          disabled={incrementDisabled}
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={incrementA11yLabel}
          accessibilityState={{ disabled: incrementDisabled }}
          style={({ pressed }) => [
            styles.stepperBtn,
            { backgroundColor: theme.colors.surface },
            incrementDisabled && styles.stepperBtnDisabled,
            pressed && !incrementDisabled && styles.pressedFade,
          ]}>
          <Ionicons name="add" size={16} color={theme.colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

interface PreferenceToggleRowProps {
  icon: IoniconName;
  iconColor: string;
  tileBg: string;
  tileSize: number;
  title: string;
  subtitle: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
  accessibilityLabel: string;
  theme: ReturnType<typeof useTheme>;
}

function PreferenceToggleRow({
  icon,
  iconColor,
  tileBg,
  tileSize,
  title,
  subtitle,
  value,
  onValueChange,
  accessibilityLabel,
  theme,
}: PreferenceToggleRowProps) {
  return (
    <View style={styles.toggleRow}>
      <View style={styles.rowLeft}>
        <View
          style={[
            styles.iconTile,
            {
              width: tileSize,
              height: tileSize,
              backgroundColor: tileBg,
            },
          ]}>
          <Ionicons name={icon} size={20} color={iconColor} />
        </View>
        <View style={styles.rowTextCol}>
          <Text style={[styles.rowTitle, { color: theme.colors.text }]}>
            {title}
          </Text>
          <Text style={[styles.rowSub, { color: theme.colors.textSecondary }]}>
            {subtitle}
          </Text>
        </View>
      </View>

      <ToggleSwitch
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={accessibilityLabel}
      />
    </View>
  );
}

interface AccountActionRowProps {
  icon: IoniconName;
  iconColor: string;
  tileBg: string;
  tileSize: number;
  title: string;
  subtitle: string;
  trailingIcon: IoniconName;
  onPress: () => void;
  accessibilityRole?: 'button' | 'link';
  accessibilityLabel: string;
  accessibilityHint?: string;
  theme: ReturnType<typeof useTheme>;
}

function AccountActionRow({
  icon,
  iconColor,
  tileBg,
  tileSize,
  title,
  subtitle,
  trailingIcon,
  onPress,
  accessibilityRole = 'button',
  accessibilityLabel,
  accessibilityHint,
  theme,
}: AccountActionRowProps) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.actionRow,
        pressed && styles.pressedRowFade,
      ]}>
      <View style={styles.rowLeft}>
        <View
          style={[
            styles.iconTile,
            {
              width: tileSize,
              height: tileSize,
              backgroundColor: tileBg,
            },
          ]}>
          <Ionicons name={icon} size={20} color={iconColor} />
        </View>
        <View style={styles.rowTextCol}>
          <Text style={[styles.rowTitle, { color: theme.colors.text }]}>
            {title}
          </Text>
          <Text style={[styles.rowSub, { color: theme.colors.textSecondary }]}>
            {subtitle}
          </Text>
        </View>
      </View>
      <Ionicons name={trailingIcon} size={18} color={theme.colors.textMuted} />
    </Pressable>
  );
}

const THEME_MODES: readonly {
  mode: UserThemePreference;
  label: string;
  icon: IoniconName;
}[] = [
  { mode: 'system', label: 'System', icon: 'phone-portrait-outline' },
  { mode: 'light', label: 'Light', icon: 'sunny' },
  { mode: 'dark', label: 'Dark', icon: 'moon' },
];

export default function ProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { preference, setPreference } = useThemeContext();
  const { user, logout, refreshUser, mergeLocalUserSettings } = useAuth();
  const activeUserId = user?._id;
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  // Responsive metrics matching Today & Progress screens
  const isVeryNarrow = windowWidth < 330;
  const isSmallPhone = windowWidth < 360;
  const isCompact = windowHeight < 720 || windowWidth < 380;
  const isLandscapeShort = windowWidth > windowHeight && windowHeight < 520;
  const isTablet = windowWidth >= 768;
  const isLargeTablet = windowWidth >= 1024;
  const containerMaxWidth = isLargeTablet ? 640 : isTablet ? 560 : 460;
  const horizontalPadding = isTablet ? 32 : isSmallPhone ? 12 : isCompact ? 16 : 20;
  const cardPadding = isTablet ? 20 : isSmallPhone ? 14 : 16;
  const tileSize = isTablet ? 44 : 40;
  const tabBarMetrics = getFloatingTabBarMetrics(windowWidth, insets);
  const scrollBottomPadding = Math.max(
    tabBarMetrics.topEdgeFromBottom + 32,
    insets.bottom + 128
  );

  // Daily Benchmark Targets state (dirty status derived accurately from savedGoals baseline)
  const [goals, setGoals] = useState<UserGoals>(DEFAULT_PROFILE_GOALS);
  const [savedGoals, setSavedGoals] = useState<UserGoals>(DEFAULT_PROFILE_GOALS);
  const [savingGoals, setSavingGoals] = useState(false);
  const hasGoalsChanged = useMemo(
    () => !areGoalsEqual(goals, savedGoals),
    [goals, savedGoals]
  );

  // Reminders & Sensory Preferences state
  const initialReminders = resolveReminderSettings(user?.settings);
  const [morningReminder, setMorningReminder] = useState(initialReminders.morningReminder);
  const [eveningReminder, setEveningReminder] = useState(initialReminders.eveningReminder);
  const [hapticEnabled, setHapticEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);

  // Modals state
  const [editProfileModal, setEditProfileModal] = useState(false);
  const [editName, setEditName] = useState(user?.name || '');
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwordModal, setPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [loggingOut, setLoggingOut] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const { isUpdatePending } = Updates.useUpdates();
  const appVersion = Constants.expoConfig?.version || '1.0.4';

  const [prevUserId, setPrevUserId] = useState<string | undefined>(activeUserId);

  // Lifecycle & Concurrency Refs
  const isMountedRef = useRef<boolean>(true);
  const activeUserIdRef = useRef<string | undefined>(activeUserId);
  const authGenerationRef = useRef<number>(0);
  const toastRef = useRef(toast);
  const otaToastIdRef = useRef<string | null>(null);
  const hasGoalsChangedRef = useRef<boolean>(hasGoalsChanged);
  const lastGoalsSyncRef = useRef<{ userId: string; at: number } | null>(null);
  const goalsFetchInFlightRef = useRef<{ userId: string; gen: number } | null>(null);

  const confirmedRemindersRef = useRef(resolveReminderSettings(user?.settings));
  const reminderSeqRef = useRef<{ morningReminder: number; eveningReminder: number }>({
    morningReminder: 0,
    eveningReminder: 0,
  });
  const reminderInFlightRef = useRef<{ morningReminder: number; eveningReminder: number }>({
    morningReminder: 0,
    eveningReminder: 0,
  });
  const reminderQueueRef = useRef<Promise<void>>(Promise.resolve());

  // Synchronous UI & pending-mutation reset when authenticated user switches
  if (activeUserId !== prevUserId) {
    setPrevUserId(activeUserId);
    setGoals(DEFAULT_PROFILE_GOALS);
    setSavedGoals(DEFAULT_PROFILE_GOALS);
    setSavingGoals(false);
    const resetReminders = resolveReminderSettings(user?.settings);
    setMorningReminder(resetReminders.morningReminder);
    setEveningReminder(resetReminders.eveningReminder);
    setHapticEnabled(true);
    setSoundEnabled(false);
    setEditProfileModal(false);
    setEditName(user?.name || '');
    setProfileError('');
    setSavingProfile(false);
    setPasswordModal(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError('');
    setSavingPassword(false);
    setLoggingOut(false);
    setIsDeletingAccount(false);
  }

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (otaToastIdRef.current) {
        toastRef.current.dismiss(otaToastIdRef.current);
        otaToastIdRef.current = null;
      }
    };
  }, []);

  useLayoutEffect(() => {
    toastRef.current = toast;
    if (activeUserIdRef.current !== activeUserId) {
      authGenerationRef.current += 1;
      toast.dismiss();
      otaToastIdRef.current = null;
      confirmedRemindersRef.current = resolveReminderSettings(user?.settings);
      reminderSeqRef.current = { morningReminder: 0, eveningReminder: 0 };
      reminderInFlightRef.current = { morningReminder: 0, eveningReminder: 0 };
      reminderQueueRef.current = Promise.resolve();
      lastGoalsSyncRef.current = null;
      goalsFetchInFlightRef.current = null;
      hasGoalsChangedRef.current = false;
    } else {
      hasGoalsChangedRef.current = hasGoalsChanged;
    }
    activeUserIdRef.current = activeUserId;
  }, [activeUserId, hasGoalsChanged, toast, user?.settings]);

  // Sync confirmed reminder booleans when cold-start / post-login /auth/me finishes hydrating
  useEffect(() => {
    if (!activeUserId || activeUserId !== activeUserIdRef.current) return;
    const settings = user?.settings;
    if (!settings) return;

    if (
      typeof settings.morningReminder === 'boolean' &&
      reminderInFlightRef.current.morningReminder === 0
    ) {
      confirmedRemindersRef.current.morningReminder = settings.morningReminder;
      setMorningReminder(settings.morningReminder);
    }
    if (
      typeof settings.eveningReminder === 'boolean' &&
      reminderInFlightRef.current.eveningReminder === 0
    ) {
      confirmedRemindersRef.current.eveningReminder = settings.eveningReminder;
      setEveningReminder(settings.eveningReminder);
    }
  }, [activeUserId, user?.settings, user?.settings?.morningReminder, user?.settings?.eveningReminder]);

  const hasSameOwnerAndGeneration = useCallback(
    (ownerId: string, expectedGen: number): boolean => {
      return (
        isMountedRef.current &&
        activeUserIdRef.current === ownerId &&
        authGenerationRef.current === expectedGen
      );
    },
    []
  );

  const verifyActiveOwner = useCallback(
    async (ownerId: string, expectedGen: number, expectedToken?: string) => {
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

  // Hydrate sensory preferences + offline goals cache immediately, then refresh from backend
  useEffect(() => {
    if (!activeUserId) {
      return;
    }

    let cancelled = false;
    const targetUserId = activeUserId;
    const expectedGen = authGenerationRef.current;
    goalsFetchInFlightRef.current = { userId: targetUserId, gen: expectedGen };

    async function initProfile() {
      try {
        const cacheKey = getUserGoalsCacheKey(targetUserId);
        const [verified, sensoryPrefs, cachedGoalsRaw] = await Promise.all([
          verifyActiveOwner(targetUserId, expectedGen),
          hydrateSensoryPreferences(targetUserId),
          Storage.getItem(cacheKey).catch(() => null),
        ]);

        if (cancelled || !verified || !hasSameOwnerAndGeneration(targetUserId, expectedGen)) {
          return;
        }

        setHapticEnabled(sensoryPrefs.hapticEnabled);
        setSoundEnabled(sensoryPrefs.soundEnabled);

        if (cachedGoalsRaw && !hasGoalsChangedRef.current) {
          try {
            const parsed = JSON.parse(cachedGoalsRaw) as Partial<UserGoals>;
            const cachedGoals = normalizeProfileGoals(parsed);
            setSavedGoals(cachedGoals);
            setGoals(cachedGoals);
          } catch {
            // Ignore malformed offline cache payload
          }
        }

        const goalsRes = await routineService.getUserGoals({
          token: verified.token,
          skipAuthRefresh: true,
        });

        const postVerified = await verifyActiveOwner(targetUserId, expectedGen, verified.token);
        if (cancelled || !postVerified || !goalsRes) {
          return;
        }

        const liveGoals = normalizeProfileGoals(goalsRes);
        lastGoalsSyncRef.current = { userId: targetUserId, at: Date.now() };
        Storage.setItem(cacheKey, JSON.stringify(liveGoals)).catch(() => {});

        if (!hasGoalsChangedRef.current) {
          setSavedGoals(liveGoals);
          setGoals(liveGoals);
        }
      } catch {
        // Offline / fetch fallback already served by cached_user_goals_${userId}; allow retry on focus
      } finally {
        if (
          goalsFetchInFlightRef.current?.userId === targetUserId &&
          goalsFetchInFlightRef.current?.gen === expectedGen
        ) {
          goalsFetchInFlightRef.current = null;
        }
      }
    }

    void initProfile();

    return () => {
      cancelled = true;
      if (
        goalsFetchInFlightRef.current?.userId === targetUserId &&
        goalsFetchInFlightRef.current?.gen === expectedGen
      ) {
        goalsFetchInFlightRef.current = null;
      }
    };
  }, [activeUserId, hasSameOwnerAndGeneration, verifyActiveOwner]);

  // Revalidate goals when returning to tab (owner-aware in-flight guard avoids duplicate mount GET)
  useFocusEffect(
    useCallback(() => {
      const targetUserId = activeUserIdRef.current;
      const expectedGen = authGenerationRef.current;
      if (!targetUserId || hasGoalsChangedRef.current) {
        return;
      }

      const inFlight = goalsFetchInFlightRef.current;
      if (inFlight && inFlight.userId === targetUserId && inFlight.gen === expectedGen) {
        return;
      }

      const lastSync = lastGoalsSyncRef.current;
      if (lastSync && lastSync.userId === targetUserId && Date.now() - lastSync.at < 2500) {
        return;
      }

      let cancelled = false;
      goalsFetchInFlightRef.current = { userId: targetUserId, gen: expectedGen };

      (async () => {
        try {
          const verified = await verifyActiveOwner(targetUserId, expectedGen);
          if (cancelled || !verified) return;

          const res = await routineService.getUserGoals({
            token: verified.token,
            skipAuthRefresh: true,
          });
          const postVerified = await verifyActiveOwner(targetUserId, expectedGen, verified.token);
          if (cancelled || !postVerified || !res) return;

          const liveGoals = normalizeProfileGoals(res);
          lastGoalsSyncRef.current = { userId: targetUserId, at: Date.now() };
          Storage.setItem(getUserGoalsCacheKey(targetUserId), JSON.stringify(liveGoals)).catch(
            () => {}
          );

          if (!hasGoalsChangedRef.current) {
            setSavedGoals(liveGoals);
            setGoals(liveGoals);
          }
        } catch {
          // Focus refresh fallback; allow subsequent focus retries
        } finally {
          if (
            goalsFetchInFlightRef.current?.userId === targetUserId &&
            goalsFetchInFlightRef.current?.gen === expectedGen
          ) {
            goalsFetchInFlightRef.current = null;
          }
        }
      })();

      return () => {
        cancelled = true;
        if (
          goalsFetchInFlightRef.current?.userId === targetUserId &&
          goalsFetchInFlightRef.current?.gen === expectedGen
        ) {
          goalsFetchInFlightRef.current = null;
        }
      };
    }, [verifyActiveOwner])
  );

  // Target Steppers (pure functional updates; dirty status computed against savedGoals)
  const adjustGoalWake = useCallback(
    (deltaMin: number) => {
      const ownerId = activeUserId?.trim();
      if (!ownerId || ownerId !== activeUserIdRef.current?.trim()) return;
      triggerHaptic('selection');
      setGoals((prev) => ({
        ...prev,
        targetWakeUp: stepWakeTime(prev.targetWakeUp, deltaMin),
      }));
    },
    [activeUserId]
  );

  const adjustGoalWater = useCallback(
    (delta: number) => {
      const ownerId = activeUserId?.trim();
      if (!ownerId || ownerId !== activeUserIdRef.current?.trim()) return;
      triggerHaptic('selection');
      setGoals((prev) => ({
        ...prev,
        targetWater: stepWaterTarget(prev.targetWater, delta),
      }));
    },
    [activeUserId]
  );

  const adjustGoalStudy = useCallback(
    (delta: number) => {
      const ownerId = activeUserId?.trim();
      if (!ownerId || ownerId !== activeUserIdRef.current?.trim()) return;
      triggerHaptic('selection');
      setGoals((prev) => ({
        ...prev,
        targetStudy: stepStudyTarget(prev.targetStudy, delta),
      }));
    },
    [activeUserId]
  );

  const handleDiscardGoals = useCallback(() => {
    triggerHaptic('light');
    setGoals(savedGoals);
  }, [savedGoals]);

  const handleSaveGoals = async () => {
    const ownerId = activeUserId?.trim();
    const expectedGen = authGenerationRef.current;
    if (!ownerId || !hasSameOwnerAndGeneration(ownerId, expectedGen)) return;

    const goalsSnapshot = normalizeProfileGoals(goals);
    setSavingGoals(true);
    triggerHaptic('light');
    try {
      const verified = await verifyActiveOwner(ownerId, expectedGen);
      if (!verified) return;

      await routineService.updateUserGoals(goalsSnapshot, {
        token: verified.token,
        skipAuthRefresh: true,
      });
      const postVerified = await verifyActiveOwner(ownerId, expectedGen, verified.token);
      if (!postVerified) return;

      lastGoalsSyncRef.current = { userId: ownerId, at: Date.now() };
      Storage.setItem(getUserGoalsCacheKey(ownerId), JSON.stringify(goalsSnapshot)).catch(
        () => {}
      );
      setSavedGoals(goalsSnapshot);
      setGoals(goalsSnapshot);

      triggerHaptic('success');
      void playCompletionSound('chime');
      toast.success('Daily targets saved', {
        replaceKey: 'profile-goals',
      });
    } catch {
      if (hasSameOwnerAndGeneration(ownerId, expectedGen)) {
        triggerHaptic('warning');
        toast.error('Could not save targets', {
          replaceKey: 'profile-goals',
        });
      }
    } finally {
      if (hasSameOwnerAndGeneration(ownerId, expectedGen)) {
        setSavingGoals(false);
      }
    }
  };

  // Toggle sensory feedback settings strictly for active user
  const handleToggleHaptic = async (val: boolean) => {
    const targetOwnerId = activeUserId?.trim();
    const expectedGen = authGenerationRef.current;
    if (!targetOwnerId || !hasSameOwnerAndGeneration(targetOwnerId, expectedGen)) return;

    setHapticEnabled(val);
    await setHapticPreference(targetOwnerId, val);
    if (val) {
      triggerHaptic('selection');
    }
  };

  const handleToggleSound = async (val: boolean) => {
    const targetOwnerId = activeUserId?.trim();
    const expectedGen = authGenerationRef.current;
    if (!targetOwnerId || !hasSameOwnerAndGeneration(targetOwnerId, expectedGen)) return;

    triggerHaptic('selection');
    setSoundEnabled(val);
    await setCompletionSoundPreference(targetOwnerId, val);
    if (val) {
      void playCompletionSound('chime', { forcePreview: true });
    }
  };

  // Serialized queue for Morning & Evening reminder synchronization with deterministic rollback
  const handleToggleReminder = (key: ReminderSettingKey, val: boolean) => {
    const targetOwnerId = activeUserId?.trim();
    const expectedGen = authGenerationRef.current;
    if (!targetOwnerId || !hasSameOwnerAndGeneration(targetOwnerId, expectedGen)) {
      return;
    }

    triggerHaptic('selection');
    if (key === 'morningReminder') {
      setMorningReminder(val);
    } else {
      setEveningReminder(val);
    }

    const seq = ++reminderSeqRef.current[key];
    reminderInFlightRef.current[key] += 1;

    reminderQueueRef.current = reminderQueueRef.current
      .then(async () => {
        if (!hasSameOwnerAndGeneration(targetOwnerId, expectedGen)) {
          return;
        }

        const prevConfirmed = confirmedRemindersRef.current[key];
        const initialSession = await verifyActiveOwner(targetOwnerId, expectedGen);
        if (!initialSession) {
          return;
        }

        const rollbackUiState = () => {
          const decision = resolveReminderRollback({
            previousConfirmed: prevConfirmed,
            isLatestForKey: seq === reminderSeqRef.current[key],
            isSameOwner: hasSameOwnerAndGeneration(targetOwnerId, expectedGen),
            isMounted: isMountedRef.current,
          });
          if (decision.shouldRollbackUi && decision.nextValue !== undefined) {
            if (key === 'morningReminder') {
              setMorningReminder(decision.nextValue);
            } else {
              setEveningReminder(decision.nextValue);
            }
          }
        };

        try {
          if (val && Platform.OS !== 'web') {
            const granted = await alarmScheduler.requestPermissions();
            if (!granted) {
              rollbackUiState();
              if (hasSameOwnerAndGeneration(targetOwnerId, expectedGen)) {
                triggerHaptic('warning');
                toast.warning('Enable notification permission to receive reminders.', {
                  replaceKey: 'profile-reminder-sync',
                });
              }
              return;
            }
          }

          const preSyncSession = await verifyActiveOwner(
            targetOwnerId,
            expectedGen,
            initialSession.token
          );
          if (!preSyncSession) {
            return;
          }

          const apiRes = await authService.updateSettings(
            { [key]: val },
            {
              token: preSyncSession.token,
              skipAuthRefresh: true,
            }
          );

          const postSyncSession = await verifyActiveOwner(
            targetOwnerId,
            expectedGen,
            preSyncSession.token
          );
          if (!postSyncSession) {
            return;
          }

          confirmedRemindersRef.current[key] = val;
          const serverSettings =
            apiRes?.settings && typeof apiRes.settings === 'object'
              ? (apiRes.settings as Partial<UserSettings>)
              : { [key]: val };
          mergeLocalUserSettings(serverSettings);

          const notifType = key === 'morningReminder' ? 'morning' : 'evening';
          const reminderEpoch = alarmScheduler.getNotificationEpoch();
          await alarmScheduler.scheduleDailyReminder(notifType, val, {
            ownerId: targetOwnerId,
            epoch: reminderEpoch,
          });
        } catch {
          rollbackUiState();
          if (
            hasSameOwnerAndGeneration(targetOwnerId, expectedGen) &&
            seq === reminderSeqRef.current[key]
          ) {
            triggerHaptic('warning');
            toast.error('Could not sync reminder setting', {
              replaceKey: 'profile-reminder-sync',
            });
          }
        }
      })
      .finally(() => {
        if (activeUserIdRef.current === targetOwnerId) {
          reminderInFlightRef.current[key] = Math.max(
            0,
            reminderInFlightRef.current[key] - 1
          );
        }
      });
  };

  // Save updated profile name
  const handleSaveProfile = async () => {
    const ownerId = activeUserId?.trim();
    const expectedGen = authGenerationRef.current;
    if (!ownerId || !hasSameOwnerAndGeneration(ownerId, expectedGen)) return;

    const validation = validateProfileName(editName);
    if (!validation.valid) {
      setProfileError(validation.error || 'Name cannot be empty.');
      triggerHaptic('warning');
      return;
    }

    setProfileError('');
    setSavingProfile(true);
    triggerHaptic('light');
    try {
      const verified = await verifyActiveOwner(ownerId, expectedGen);
      if (!verified) return;

      await authService.updateProfile(
        { name: validation.trimmed },
        { token: verified.token, skipAuthRefresh: true }
      );
      const postVerified = await verifyActiveOwner(ownerId, expectedGen, verified.token);
      if (!postVerified) return;

      await refreshUser();
      if (!hasSameOwnerAndGeneration(ownerId, expectedGen)) return;

      setEditProfileModal(false);
      setProfileError('');
      triggerHaptic('success');
      toast.success('Name updated', {
        replaceKey: 'profile-update',
      });
    } catch (err: unknown) {
      if (hasSameOwnerAndGeneration(ownerId, expectedGen)) {
        const msg =
          err instanceof Error ? err.message : 'Could not update profile. Please try again.';
        setProfileError(msg);
        triggerHaptic('warning');
      }
    } finally {
      if (hasSameOwnerAndGeneration(ownerId, expectedGen)) {
        setSavingProfile(false);
      }
    }
  };

  // Change password submit (8..128 characters to match backend contract)
  const handleChangePassword = async () => {
    const ownerId = activeUserId?.trim();
    const expectedGen = authGenerationRef.current;
    if (!ownerId || !hasSameOwnerAndGeneration(ownerId, expectedGen)) return;

    const validationError = validatePasswordChange({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (validationError) {
      setPasswordError(validationError);
      triggerHaptic('warning');
      return;
    }

    setPasswordError('');
    const currentPwd = currentPassword;
    const nextPwd = newPassword;

    setSavingPassword(true);
    triggerHaptic('light');
    try {
      const verified = await verifyActiveOwner(ownerId, expectedGen);
      if (!verified) return;

      await authService.changePassword(
        { currentPassword: currentPwd, newPassword: nextPwd },
        { token: verified.token, skipAuthRefresh: true }
      );
      const postVerified = await verifyActiveOwner(ownerId, expectedGen, verified.token);
      if (!postVerified) return;

      setPasswordModal(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      triggerHaptic('success');
      toast.success('Password updated', {
        replaceKey: 'profile-password',
      });
    } catch (err: unknown) {
      if (hasSameOwnerAndGeneration(ownerId, expectedGen)) {
        const msg = err instanceof Error ? err.message : 'Current password incorrect.';
        setPasswordError(msg);
        triggerHaptic('warning');
      }
    } finally {
      if (hasSameOwnerAndGeneration(ownerId, expectedGen)) {
        setSavingPassword(false);
      }
    }
  };

  // Manual OTA update check/restart preserving loading -> result toast morph and unmount cleanup
  const handleAppUpdateAction = async () => {
    triggerHaptic('light');
    if (isUpdatePending) {
      const restarted = await applyOtaUpdate();
      if (!restarted && isMountedRef.current) {
        toast.error('Reopen app to apply update', {
          replaceKey: 'ota-restart-failed',
        });
      }
      return;
    }

    setCheckingUpdate(true);
    const loadingToastId = toast.loading('Checking for updates...', {
      replaceKey: 'profile-ota-status',
    });
    otaToastIdRef.current = loadingToastId;
    try {
      const status = await checkAndFetchOtaUpdate();
      otaToastIdRef.current = null;
      if (!isMountedRef.current) {
        toast.dismiss(loadingToastId);
        return;
      }
      if (status === 'downloaded') {
        toast.success('Restart to apply update', {
          replaceKey: 'profile-ota-status',
        });
      } else if (status === 'up-to-date') {
        toast.info(`Up to date · v${appVersion}`, {
          replaceKey: 'profile-ota-status',
        });
      } else if (status === 'unsupported') {
        toast.info('Updates disabled in dev mode', {
          replaceKey: 'profile-ota-status',
        });
      } else {
        toast.error('Could not check updates', {
          replaceKey: 'profile-ota-status',
        });
      }
    } catch {
      otaToastIdRef.current = null;
      if (isMountedRef.current) {
        toast.error('Could not check updates', {
          replaceKey: 'profile-ota-status',
        });
      } else {
        toast.dismiss(loadingToastId);
      }
    } finally {
      if (isMountedRef.current) {
        setCheckingUpdate(false);
      }
    }
  };

  const handleLogout = () => {
    const ownerId = activeUserId?.trim();
    const expectedGen = authGenerationRef.current;
    if (!ownerId || loggingOut || !hasSameOwnerAndGeneration(ownerId, expectedGen)) return;

    triggerHaptic('warning');

    const executeLogout = async () => {
      if (!hasSameOwnerAndGeneration(ownerId, expectedGen)) return;
      setLoggingOut(true);
      try {
        await logout();
        if (!isMountedRef.current) return;
        const currentOwner = activeUserIdRef.current?.trim();
        if (!currentOwner || currentOwner === ownerId) {
          router.replace('/welcome');
        }
      } catch {
        if (hasSameOwnerAndGeneration(ownerId, expectedGen)) {
          toast.error('Could not log out', {
            replaceKey: 'profile-logout',
          });
        }
      } finally {
        if (
          isMountedRef.current &&
          (!activeUserIdRef.current || activeUserIdRef.current === ownerId)
        ) {
          setLoggingOut(false);
        }
      }
    };

    if (Platform.OS === 'web') {
      void executeLogout();
    } else {
      Alert.alert('Log Out', 'Are you sure you want to log out of Routine Sathy?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Log Out', style: 'destructive', onPress: () => void executeLogout() },
      ]);
    }
  };

  const handleDeleteAccount = () => {
    const ownerId = activeUserId?.trim();
    const expectedGen = authGenerationRef.current;
    if (!ownerId || isDeletingAccount || !hasSameOwnerAndGeneration(ownerId, expectedGen)) return;

    triggerHaptic('warning');

    const executeDelete = async () => {
      const verified = await verifyActiveOwner(ownerId, expectedGen);
      if (!verified) return;

      setIsDeletingAccount(true);
      try {
        const result = await authService.deleteAccount({
          token: verified.token,
          skipAuthRefresh: true,
        });
        if (!isMountedRef.current) return;

        const currentOwner = activeUserIdRef.current?.trim();
        if (currentOwner && currentOwner !== ownerId) {
          return;
        }

        if (result.notificationCleanupComplete) {
          toast.success('Account deleted', {
            replaceKey: 'profile-delete-account',
          });
        } else {
          toast.error(
            `Account deleted · notification cleanup failed (${result.notificationCleanupError || 'error'})`,
            {
              replaceKey: 'profile-delete-account',
            }
          );
        }

        setTimeout(() => {
          if (!isMountedRef.current) return;
          const delayedOwner = activeUserIdRef.current?.trim();
          if (!delayedOwner || delayedOwner === ownerId) {
            router.replace('/welcome');
          }
        }, result.notificationCleanupComplete ? 500 : 1200);
      } catch (err: unknown) {
        if (hasSameOwnerAndGeneration(ownerId, expectedGen)) {
          const msg = err instanceof Error ? err.message : 'Could not delete account';
          toast.error(msg, {
            replaceKey: 'profile-delete-account',
          });
        }
      } finally {
        if (
          isMountedRef.current &&
          (!activeUserIdRef.current || activeUserIdRef.current === ownerId)
        ) {
          setIsDeletingAccount(false);
        }
      }
    };

    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        window.confirm(
          'Delete Account: This will permanently delete your account, routine history, and streaks. This cannot be undone.'
        )
      ) {
        void executeDelete();
      }
    } else {
      Alert.alert(
        'Delete Account Permanently',
        'Are you absolutely sure? All your routines, streaks, and personal data will be erased forever. This action cannot be undone.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete Forever',
            style: 'destructive',
            onPress: () => void executeDelete(),
          },
        ]
      );
    }
  };

  // Design-system tile & accessible foreground colors
  const cardSurfaceBg = theme.isDark
    ? PrimitiveTokens.color.forest.card
    : theme.colors.surface;

  const amberTileBg = theme.isDark
    ? SemanticDarkTokens.color.bg.tileAmber
    : SemanticLightTokens.color.bg.tileAmber;
  const mintTileBg = theme.isDark
    ? SemanticDarkTokens.color.bg.tileMint
    : SemanticLightTokens.color.bg.tileMint;
  const skyTileBg = theme.isDark
    ? SemanticDarkTokens.color.bg.tileSky
    : SemanticLightTokens.color.bg.tileSky;
  const indigoTileBg = theme.isDark
    ? SemanticDarkTokens.color.bg.tileIndigo
    : SemanticLightTokens.color.bg.tileIndigo;

  const amberIconColor = theme.isDark
    ? PrimitiveTokens.color.amber[400]
    : PrimitiveTokens.color.amber[700];
  const skyIconColor = theme.isDark
    ? PrimitiveTokens.color.sky[400]
    : PrimitiveTokens.color.sky[700];
  const indigoIconColor = theme.isDark
    ? PrimitiveTokens.color.indigo[400]
    : PrimitiveTokens.color.indigo[600];
  const studyIconColor = theme.isDark
    ? PrimitiveTokens.color.fern[300]
    : PrimitiveTokens.color.indigo[600];
  const mintIconColor = theme.isDark
    ? PrimitiveTokens.color.fern[300]
    : PrimitiveTokens.color.forest[600];

  const eyebrowColor = theme.isDark
    ? theme.colors.success
    : PrimitiveTokens.color.forest[600];

  const deleteAccountColor = theme.isDark
    ? PrimitiveTokens.color.rose[400]
    : PrimitiveTokens.color.rose[700];

  const heroGradientColors: [string, string] = theme.isDark
    ? [PrimitiveTokens.color.forest.heroStart, PrimitiveTokens.color.forest.card]
    : [PrimitiveTokens.color.fern[50], PrimitiveTokens.color.neutral[0]];

  const heroBorderColor = theme.isDark
    ? PrimitiveTokens.color.forest.heroBorder
    : theme.colors.border;

  const currentWakeMinutes = parseMinutesFromHHMM(goals.targetWakeUp, '06:00');
  const isWakeMin = currentWakeMinutes <= MIN_WAKE_MINUTES;
  const isWakeMax = currentWakeMinutes >= MAX_WAKE_MINUTES;
  const isWaterMin = goals.targetWater <= MIN_WATER_TARGET;
  const isWaterMax = goals.targetWater >= MAX_WATER_TARGET;
  const isStudyMin = goals.targetStudy <= MIN_STUDY_TARGET;
  const isStudyMax = goals.targetStudy >= MAX_STUDY_TARGET;

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AmbientAtmosphere />

      {/* Screen Header — matches Today & Progress borderless hierarchy */}
      <View
        style={[
          styles.headerBar,
          {
            backgroundColor: theme.colors.background,
            paddingTop:
              insets.top + (isLandscapeShort ? 4 : Platform.OS === 'android' ? 12 : 8),
            paddingLeft: insets.left + horizontalPadding,
            paddingRight: insets.right + horizontalPadding,
          },
        ]}>
        <View style={[styles.headerBarInner, { maxWidth: containerMaxWidth }]}>
          <Text style={[styles.headerEyebrow, { color: eyebrowColor }]}>
            ACCOUNT & SETTINGS
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
            style={[
              styles.title,
              {
                color: theme.colors.text,
                fontSize: isTablet ? 28 : isSmallPhone ? 22 : 24,
                lineHeight: isTablet ? 34 : isSmallPhone ? 28 : 30,
              },
            ]}>
            Profile
          </Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            maxWidth: containerMaxWidth,
            paddingBottom: scrollBottomPadding,
            paddingLeft: insets.left + horizontalPadding,
            paddingRight: insets.right + horizontalPadding,
          },
        ]}>
        {/* ========================================================
            1. HERO IDENTITY CARD
            ======================================================== */}
        <LinearGradient
          colors={heroGradientColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.heroCard,
            {
              borderColor: heroBorderColor,
              padding: cardPadding,
            },
          ]}>
          <View style={styles.heroRow}>
            <View style={styles.avatarWrapper}>
              <View
                style={[
                  styles.avatarCircle,
                  {
                    width: isTablet ? 58 : isSmallPhone ? 48 : 54,
                    height: isTablet ? 58 : isSmallPhone ? 48 : 54,
                    borderRadius: isTablet ? 20 : 18,
                    backgroundColor: theme.colors.primary,
                  },
                ]}>
                <Text
                  style={[
                    styles.avatarInitials,
                    {
                      color: theme.colors.primaryForeground,
                      fontSize: isTablet ? 20 : isSmallPhone ? 17 : 19,
                    },
                  ]}>
                  {getInitials(user?.name)}
                </Text>
              </View>
              <View
                style={[
                  styles.avatarOnlineDot,
                  {
                    backgroundColor: theme.colors.success,
                    borderColor: cardSurfaceBg,
                  },
                ]}
              />
            </View>

            <View style={styles.userInfoCol}>
              <Text
                style={[
                  styles.userName,
                  {
                    color: theme.colors.text,
                    fontSize: isTablet ? 20 : isSmallPhone ? 17 : 18,
                  },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}>
                {user?.name || 'Routine User'}
              </Text>
              <Text
                style={[styles.userEmail, { color: theme.colors.textSecondary }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
                ellipsizeMode="middle">
                {user?.email || '—'}
              </Text>
              <View style={styles.heroBadgeRow}>
                <View style={[styles.roleChip, { backgroundColor: amberTileBg }]}>
                  <Ionicons
                    name="shield-checkmark"
                    size={12}
                    color={amberIconColor}
                  />
                  <Text style={[styles.roleChipText, { color: amberIconColor }]}>
                    {user?.role === 'admin' ? 'Admin' : 'Member'}
                  </Text>
                </View>
              </View>
            </View>

            <Pressable
              onPress={() => {
                triggerHaptic('light');
                setEditName(user?.name || '');
                setProfileError('');
                setEditProfileModal(true);
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Edit display name"
              style={({ pressed }) => [
                styles.editPillBtn,
                {
                  backgroundColor: theme.colors.surfaceAlt,
                  borderColor: theme.colors.border,
                },
                pressed && styles.pressedFade,
              ]}>
              <Ionicons name="pencil" size={14} color={theme.colors.text} />
              {!isVeryNarrow && (
                <Text style={[styles.editPillBtnText, { color: theme.colors.text }]}>
                  Edit
                </Text>
              )}
            </Pressable>
          </View>
        </LinearGradient>

        {/* ========================================================
            2. DAILY BENCHMARK TARGETS
            ======================================================== */}
        <View style={styles.sectionHeadingRow}>
          <Text style={[styles.sectionHeading, { color: theme.colors.textSecondary }]}>
            DAILY TARGETS
          </Text>
          {hasGoalsChanged ? (
            <Pressable
              onPress={handleDiscardGoals}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Discard unsaved target changes"
              style={({ pressed }) => [pressed && styles.pressedFade]}>
              <Text style={[styles.sectionHintAction, { color: amberIconColor }]}>
                Discard changes
              </Text>
            </Pressable>
          ) : (
            <Text style={[styles.sectionHint, { color: theme.colors.textMuted }]}>
              Score baseline
            </Text>
          )}
        </View>

        <Card
          radius={20}
          padding={cardPadding}
          style={{
            backgroundColor: cardSurfaceBg,
            borderColor: theme.colors.border,
          }}>
          <TargetStepperRow
            icon="sunny"
            iconColor={amberIconColor}
            tileBg={amberTileBg}
            tileSize={tileSize}
            label="Wake-up Target"
            sublabel="On-time morning threshold"
            valueText={formatTime12hr(goals.targetWakeUp)}
            onDecrement={() => adjustGoalWake(-WAKE_STEP_MINUTES)}
            onIncrement={() => adjustGoalWake(WAKE_STEP_MINUTES)}
            decrementDisabled={isWakeMin}
            incrementDisabled={isWakeMax}
            decrementA11yLabel="Move wake-up target 15 minutes earlier"
            incrementA11yLabel="Move wake-up target 15 minutes later"
            isNarrowPhone={isVeryNarrow}
            theme={theme}
          />

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          <TargetStepperRow
            icon="water"
            iconColor={skyIconColor}
            tileBg={skyTileBg}
            tileSize={tileSize}
            label="Water Target"
            sublabel="Daily hydration goal"
            valueText={`${goals.targetWater.toFixed(1)} L`}
            onDecrement={() => adjustGoalWater(-WATER_STEP_LITERS)}
            onIncrement={() => adjustGoalWater(WATER_STEP_LITERS)}
            decrementDisabled={isWaterMin}
            incrementDisabled={isWaterMax}
            decrementA11yLabel="Decrease water goal by 0.5 liters"
            incrementA11yLabel="Increase water goal by 0.5 liters"
            isNarrowPhone={isVeryNarrow}
            theme={theme}
          />

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          <TargetStepperRow
            icon="book"
            iconColor={studyIconColor}
            tileBg={indigoTileBg}
            tileSize={tileSize}
            label="Study & Focus Target"
            sublabel="Daily deep work aim"
            valueText={`${goals.targetStudy.toFixed(1)} h`}
            onDecrement={() => adjustGoalStudy(-STUDY_STEP_HOURS)}
            onIncrement={() => adjustGoalStudy(STUDY_STEP_HOURS)}
            decrementDisabled={isStudyMin}
            incrementDisabled={isStudyMax}
            decrementA11yLabel="Decrease study target by 30 minutes"
            incrementA11yLabel="Increase study target by 30 minutes"
            isNarrowPhone={isVeryNarrow}
            theme={theme}
          />

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          <AccountActionRow
            icon="sparkles"
            iconColor={mintIconColor}
            tileBg={mintTileBg}
            tileSize={tileSize}
            title="Mindful Habits"
            subtitle="Customize workout, meditation & daily habits"
            trailingIcon="chevron-forward"
            onPress={() => {
              triggerHaptic('light');
              router.push('/add-routine');
            }}
            accessibilityLabel="Manage Mindful Habits"
            theme={theme}
          />

          {hasGoalsChanged && (
            <View style={styles.saveGoalsWrapper}>
              <Button
                title="Save Target Changes"
                onPress={handleSaveGoals}
                loading={savingGoals}
                variant="primary"
                size="md"
                pill
                fullWidth
              />
            </View>
          )}
        </Card>

        {/* ========================================================
            3. PREFERENCES & REMINDERS
            ======================================================== */}
        <View style={styles.sectionHeadingRow}>
          <Text style={[styles.sectionHeading, { color: theme.colors.textSecondary }]}>
            PREFERENCES
          </Text>
          <Text style={[styles.sectionHint, { color: theme.colors.textMuted }]}>
            Alerts & sensory
          </Text>
        </View>

        <Card
          radius={20}
          padding={cardPadding}
          style={{
            backgroundColor: cardSurfaceBg,
            borderColor: theme.colors.border,
          }}>
          <PreferenceToggleRow
            icon="sunny-outline"
            iconColor={amberIconColor}
            tileBg={amberTileBg}
            tileSize={tileSize}
            title="Morning Check-in"
            subtitle="Daily prompt at 7:00 AM"
            value={morningReminder}
            onValueChange={(val) => handleToggleReminder('morningReminder', val)}
            accessibilityLabel="Morning Check-in reminder at 7:00 AM"
            theme={theme}
          />

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          <PreferenceToggleRow
            icon="moon-outline"
            iconColor={indigoIconColor}
            tileBg={indigoTileBg}
            tileSize={tileSize}
            title="Evening Routine Review"
            subtitle="Daily reminder at 9:00 PM"
            value={eveningReminder}
            onValueChange={(val) => handleToggleReminder('eveningReminder', val)}
            accessibilityLabel="Evening Routine Review reminder at 9:00 PM"
            theme={theme}
          />

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          <PreferenceToggleRow
            icon="phone-portrait-outline"
            iconColor={mintIconColor}
            tileBg={mintTileBg}
            tileSize={tileSize}
            title="Tactile Vibration"
            subtitle="Haptic feedback across taps & toggles"
            value={hapticEnabled}
            onValueChange={(val) => void handleToggleHaptic(val)}
            accessibilityLabel="Tactile Vibration haptic feedback"
            theme={theme}
          />

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          <PreferenceToggleRow
            icon="volume-high-outline"
            iconColor={skyIconColor}
            tileBg={skyTileBg}
            tileSize={tileSize}
            title="Completion Sounds"
            subtitle="Gentle chime on task & goal completion"
            value={soundEnabled}
            onValueChange={(val) => void handleToggleSound(val)}
            accessibilityLabel="Completion Sounds audio chime"
            theme={theme}
          />
        </Card>

        {/* ========================================================
            4. APPEARANCE
            ======================================================== */}
        <View style={styles.sectionHeadingRow}>
          <Text style={[styles.sectionHeading, { color: theme.colors.textSecondary }]}>
            APPEARANCE
          </Text>
          <Text style={[styles.sectionHint, { color: theme.colors.textMuted }]}>
            {preference === 'system'
              ? 'Follows device'
              : preference === 'light'
              ? 'Light theme'
              : 'Dark theme'}
          </Text>
        </View>

        <Card
          radius={20}
          padding={cardPadding}
          style={{
            backgroundColor: cardSurfaceBg,
            borderColor: theme.colors.border,
          }}>
          <View style={styles.appearanceHeader}>
            <View
              style={[
                styles.iconTile,
                {
                  width: tileSize,
                  height: tileSize,
                  backgroundColor: skyTileBg,
                },
              ]}>
              <Ionicons name="contrast-outline" size={20} color={skyIconColor} />
            </View>
            <View style={styles.rowTextCol}>
              <Text style={[styles.rowTitle, { color: theme.colors.text }]}>
                Theme Mode
              </Text>
              <Text style={[styles.rowSub, { color: theme.colors.textSecondary }]}>
                Choose System, Light, or Dark appearance
              </Text>
            </View>
          </View>

          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="App theme preference"
            style={[
              styles.themeSegTrack,
              isVeryNarrow && styles.themeSegTrackWrap,
              {
                backgroundColor: theme.colors.surfaceAlt,
                borderColor: theme.colors.border,
              },
            ]}>
            {THEME_MODES.map(({ mode, label, icon }) => {
              const active = preference === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => {
                    triggerHaptic('selection');
                    setPreference(mode);
                  }}
                  hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active, selected: active }}
                  accessibilityLabel={`Set theme to ${label}`}
                  style={({ pressed }) => [
                    styles.themeOption,
                    isVeryNarrow && styles.themeOptionNarrow,
                    active && [
                      styles.themeOptionActive,
                      { backgroundColor: theme.colors.primary },
                    ],
                    pressed && styles.pressedFade,
                  ]}>
                  <Ionicons
                    name={icon}
                    size={15}
                    color={active ? theme.colors.primaryForeground : theme.colors.text}
                  />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    style={[
                      styles.themeOptionText,
                      {
                        color: active
                          ? theme.colors.primaryForeground
                          : theme.colors.text,
                      },
                    ]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* ========================================================
            5. ACCOUNT & APP
            ======================================================== */}
        <View style={styles.sectionHeadingRow}>
          <Text style={[styles.sectionHeading, { color: theme.colors.textSecondary }]}>
            ACCOUNT & APP
          </Text>
          <Text style={[styles.sectionHint, { color: theme.colors.textMuted }]}>
            Security & legal
          </Text>
        </View>

        <Card
          radius={20}
          padding={cardPadding}
          style={{
            backgroundColor: cardSurfaceBg,
            borderColor: theme.colors.border,
          }}>
          <AccountActionRow
            icon="lock-closed-outline"
            iconColor={indigoIconColor}
            tileBg={indigoTileBg}
            tileSize={tileSize}
            title="Change Password"
            subtitle="Update your account login password"
            trailingIcon="chevron-forward"
            onPress={() => {
              triggerHaptic('light');
              setPasswordError('');
              setCurrentPassword('');
              setNewPassword('');
              setConfirmPassword('');
              setPasswordModal(true);
            }}
            accessibilityLabel="Change Password"
            theme={theme}
          />

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          <AccountActionRow
            icon="shield-checkmark-outline"
            iconColor={mintIconColor}
            tileBg={mintTileBg}
            tileSize={tileSize}
            title="Privacy Policy"
            subtitle="How we safeguard your routine data"
            trailingIcon="open-outline"
            accessibilityRole="link"
            accessibilityLabel="Privacy Policy"
            accessibilityHint="Opens Privacy Policy in browser"
            onPress={() => {
              triggerHaptic('light');
              openLegalUrl(LEGAL_URLS.privacyPolicy);
            }}
            theme={theme}
          />

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          <AccountActionRow
            icon="document-text-outline"
            iconColor={amberIconColor}
            tileBg={amberTileBg}
            tileSize={tileSize}
            title="Terms of Service"
            subtitle="Usage guidelines and conditions"
            trailingIcon="open-outline"
            accessibilityRole="link"
            accessibilityLabel="Terms of Service"
            accessibilityHint="Opens Terms of Service in browser"
            onPress={() => {
              triggerHaptic('light');
              openLegalUrl(LEGAL_URLS.termsOfService);
            }}
            theme={theme}
          />

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          {/* App Info & Manual OTA Updates */}
          <View style={styles.appInfoRow}>
            <View
              style={[
                styles.iconTile,
                {
                  width: tileSize,
                  height: tileSize,
                  backgroundColor: theme.colors.surfaceAlt,
                },
              ]}>
              <RoutineSathyEmblem size={28} />
            </View>
            <View style={styles.rowTextCol}>
              <Text style={[styles.rowTitle, { color: theme.colors.text }]}>
                Routine Sathy
              </Text>
              <Text style={[styles.rowSub, { color: theme.colors.textSecondary }]}>
                Version {appVersion} · Circadian Architecture
              </Text>
            </View>
            <Button
              title={isUpdatePending ? 'Restart' : 'Check update'}
              onPress={handleAppUpdateAction}
              loading={checkingUpdate}
              variant={isUpdatePending ? 'primary' : 'outline'}
              size="sm"
              pill
              haptic={false}
              style={styles.otaButton}
              textStyle={styles.otaButtonText}
              accessibilityLabel={
                isUpdatePending
                  ? 'Restart app to apply update'
                  : 'Check for app updates'
              }
            />
          </View>
        </Card>

        {/* ========================================================
            6. SESSION & ACCOUNT REMOVAL
            ======================================================== */}
        <View style={styles.logoutWrapper}>
          <Button
            title="Log Out"
            onPress={handleLogout}
            loading={loggingOut}
            disabled={isDeletingAccount}
            variant="danger"
            size="lg"
            pill
            fullWidth
            icon={
              <Ionicons
                name="log-out-outline"
                size={19}
                color={theme.isDark ? theme.colors.error : theme.colors.errorForeground}
              />
            }
          />

          <Pressable
            onPress={handleDeleteAccount}
            disabled={isDeletingAccount || loggingOut}
            hitSlop={{ top: 4, bottom: 4, left: 12, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel="Delete Account Permanently"
            accessibilityState={{ disabled: isDeletingAccount || loggingOut }}
            style={({ pressed }) => [
              styles.deleteAccountButton,
              pressed && styles.pressedFade,
            ]}>
            <Text style={[styles.deleteAccountText, { color: deleteAccountColor }]}>
              {isDeletingAccount ? 'Deleting account...' : 'Delete Account Permanently'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* ========================================================
          MODAL 1: EDIT PROFILE NAME
          ======================================================== */}
      <Modal
        visible={editProfileModal}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setEditProfileModal(false)}>
        <View style={styles.modalOverlayRoot}>
          <KeyboardAvoidingView
            style={styles.modalKeyboardWrap}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={[
              styles.modalScrollContent,
              {
                paddingTop: insets.top + 16,
                paddingBottom: insets.bottom + 16,
                paddingHorizontal: horizontalPadding,
              },
            ]}
            keyboardShouldPersistTaps="handled"
            bounces={false}
            showsVerticalScrollIndicator={false}>
            <Pressable
              style={styles.modalBackdrop}
              accessibilityLabel="Close edit name dialog"
              onPress={() => setEditProfileModal(false)}
            />
            <View
              style={[
                styles.modalCard,
                {
                  maxWidth: isTablet ? 460 : 400,
                  backgroundColor: cardSurfaceBg,
                  borderColor: theme.colors.border,
                },
              ]}>
              <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
                Edit Name
              </Text>
              <Text style={[styles.modalSubtitle, { color: theme.colors.textSecondary }]}>
                Update your display name across Routine Sathy.
              </Text>

              {profileError ? (
                <View
                  accessibilityRole="alert"
                  accessibilityLiveRegion="assertive"
                  style={[
                    styles.modalErrorBox,
                    {
                      backgroundColor: theme.isDark
                        ? theme.colors.errorMuted
                        : PrimitiveTokens.color.rose[50],
                      borderColor: theme.isDark
                        ? theme.colors.errorBorder
                        : PrimitiveTokens.color.rose[200],
                    },
                  ]}>
                  <Ionicons
                    name="alert-circle"
                    size={16}
                    color={deleteAccountColor}
                  />
                  <Text
                    style={[
                      styles.modalErrorText,
                      { color: deleteAccountColor },
                    ]}>
                    {profileError}
                  </Text>
                </View>
              ) : null}

              <TextField
                label="Your Full Name"
                value={editName}
                onChangeText={(text) => {
                  setEditName(text);
                  if (profileError) setProfileError('');
                }}
                placeholder="e.g. Sumit Meena"
                maxLength={MAX_PROFILE_NAME_LENGTH}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={() => void handleSaveProfile()}
                containerStyle={styles.modalLastField}
              />

              <View style={styles.modalBtnRow}>
                <Button
                  title="Cancel"
                  variant="ghost"
                  onPress={() => setEditProfileModal(false)}
                  style={styles.modalBtnHalf}
                />
                <Button
                  title="Save Name"
                  variant="primary"
                  onPress={handleSaveProfile}
                  loading={savingProfile}
                  style={styles.modalBtnHalf}
                />
              </View>
            </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* ========================================================
          MODAL 2: CHANGE PASSWORD
          ======================================================== */}
      <Modal
        visible={passwordModal}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setPasswordModal(false)}>
        <View style={styles.modalOverlayRoot}>
          <KeyboardAvoidingView
            style={styles.modalKeyboardWrap}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={[
              styles.modalScrollContent,
              {
                paddingTop: insets.top + 16,
                paddingBottom: insets.bottom + 16,
                paddingHorizontal: horizontalPadding,
              },
            ]}
            keyboardShouldPersistTaps="handled"
            bounces={false}
            showsVerticalScrollIndicator={false}>
            <Pressable
              style={styles.modalBackdrop}
              accessibilityLabel="Close change password dialog"
              onPress={() => setPasswordModal(false)}
            />
            <View
              style={[
                styles.modalCard,
                {
                  maxWidth: isTablet ? 460 : 400,
                  backgroundColor: cardSurfaceBg,
                  borderColor: theme.colors.border,
                },
              ]}>
              <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
                Change Password
              </Text>
              <Text style={[styles.modalSubtitle, { color: theme.colors.textSecondary }]}>
                Enter your current password and pick a new password (min. 8 characters).
              </Text>

              {passwordError ? (
                <View
                  accessibilityRole="alert"
                  accessibilityLiveRegion="assertive"
                  style={[
                    styles.modalErrorBox,
                    {
                      backgroundColor: theme.isDark
                        ? theme.colors.errorMuted
                        : PrimitiveTokens.color.rose[50],
                      borderColor: theme.isDark
                        ? theme.colors.errorBorder
                        : PrimitiveTokens.color.rose[200],
                    },
                  ]}>
                  <Ionicons
                    name="alert-circle"
                    size={16}
                    color={deleteAccountColor}
                  />
                  <Text
                    style={[
                      styles.modalErrorText,
                      { color: deleteAccountColor },
                    ]}>
                    {passwordError}
                  </Text>
                </View>
              ) : null}

              <TextField
                label="Current Password"
                value={currentPassword}
                onChangeText={(text) => {
                  setCurrentPassword(text);
                  if (passwordError) setPasswordError('');
                }}
                placeholder="Enter current password"
                isPassword
                maxLength={MAX_PASSWORD_LENGTH}
                autoCapitalize="none"
                autoCorrect={false}
                containerStyle={styles.modalFieldGap}
              />

              <TextField
                label="New Password"
                value={newPassword}
                onChangeText={(text) => {
                  setNewPassword(text);
                  if (passwordError) setPasswordError('');
                }}
                placeholder="At least 8 characters"
                isPassword
                maxLength={MAX_PASSWORD_LENGTH}
                autoCapitalize="none"
                autoCorrect={false}
                containerStyle={styles.modalFieldGap}
              />

              <TextField
                label="Confirm New Password"
                value={confirmPassword}
                onChangeText={(text) => {
                  setConfirmPassword(text);
                  if (passwordError) setPasswordError('');
                }}
                placeholder="Repeat new password"
                isPassword
                maxLength={MAX_PASSWORD_LENGTH}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={() => void handleChangePassword()}
                containerStyle={styles.modalLastField}
              />

              <View style={styles.modalBtnRow}>
                <Button
                  title="Cancel"
                  variant="ghost"
                  onPress={() => setPasswordModal(false)}
                  style={styles.modalBtnHalf}
                />
                <Button
                  title="Update"
                  variant="primary"
                  onPress={handleChangePassword}
                  loading={savingPassword}
                  style={styles.modalBtnHalf}
                />
              </View>
            </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  headerBar: {
    zIndex: 10,
    paddingBottom: PrimitiveTokens.space[2],
  },
  headerBarInner: {
    width: '100%',
    alignSelf: 'center',
  },
  headerEyebrow: {
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.bold,
    lineHeight: 16,
    letterSpacing: 1.0,
    textTransform: 'uppercase',
  },
  title: {
    fontFamily: PrimitiveTokens.font.family.extrabold,
    letterSpacing: -0.5,
    marginTop: PrimitiveTokens.space['0_5'],
  },
  scrollContent: {
    width: '100%',
    alignSelf: 'center',
    paddingTop: PrimitiveTokens.space[2],
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: PrimitiveTokens.space[5],
    marginBottom: PrimitiveTokens.space['2_5'],
    paddingHorizontal: PrimitiveTokens.space[1],
    gap: PrimitiveTokens.space[2],
  },
  sectionHeading: {
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.bold,
    lineHeight: 16,
    letterSpacing: 1.0,
  },
  sectionHint: {
    fontSize: 13,
    fontFamily: PrimitiveTokens.font.family.medium,
    lineHeight: 18,
  },
  sectionHintAction: {
    fontSize: 13,
    fontFamily: PrimitiveTokens.font.family.bold,
    lineHeight: 18,
  },
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[3],
  },
  avatarWrapper: {
    position: 'relative',
    flexShrink: 0,
  },
  avatarCircle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontFamily: PrimitiveTokens.font.family.extrabold,
    letterSpacing: -0.3,
  },
  avatarOnlineDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
  },
  userInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  userName: {
    fontFamily: PrimitiveTokens.font.family.bold,
    letterSpacing: -0.3,
  },
  userEmail: {
    fontSize: 13,
    fontFamily: PrimitiveTokens.font.family.regular,
    lineHeight: 18,
    marginTop: 2,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  roleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  roleChipText: {
    fontSize: 11.5,
    fontFamily: PrimitiveTokens.font.family.semibold,
  },
  editPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 36,
    minWidth: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
  },
  editPillBtnText: {
    fontSize: 13,
    fontFamily: PrimitiveTokens.font.family.semibold,
  },
  iconTile: {
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[3],
  },
  rowTextCol: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 15,
    fontFamily: PrimitiveTokens.font.family.semibold,
    lineHeight: 20,
  },
  rowSub: {
    fontSize: 12.5,
    fontFamily: PrimitiveTokens.font.family.regular,
    lineHeight: 17,
    marginTop: 2,
  },
  divider: {
    height: 1,
    marginVertical: PrimitiveTokens.space[3],
  },
  targetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PrimitiveTokens.space[3],
    minHeight: 48,
  },
  targetRowStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 3,
    gap: 4,
    flexShrink: 0,
  },
  stepperContainerStacked: {
    alignSelf: 'flex-end',
  },
  stepperBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnDisabled: {
    opacity: 0.35,
  },
  stepperValText: {
    minWidth: 74,
    textAlign: 'center',
    fontSize: 13.5,
    fontFamily: PrimitiveTokens.font.family.bold,
    paddingHorizontal: 4,
  },
  saveGoalsWrapper: {
    marginTop: PrimitiveTokens.space[4],
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PrimitiveTokens.space[3],
    minHeight: 48,
  },
  appearanceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[3],
    marginBottom: PrimitiveTokens.space[3],
  },
  themeSegTrack: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  themeSegTrackWrap: {
    flexWrap: 'wrap',
  },
  themeOption: {
    flex: 1,
    minWidth: 0,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 8,
  },
  themeOptionNarrow: {
    minWidth: '45%',
  },
  themeOptionActive: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.14,
    shadowRadius: 3,
    elevation: 2,
  },
  themeOptionText: {
    fontSize: 13,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PrimitiveTokens.space[3],
    minHeight: 48,
    borderRadius: 12,
  },
  appInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PrimitiveTokens.space[3],
    minHeight: 48,
  },
  otaButton: {
    height: 40,
    paddingHorizontal: 14,
    flexShrink: 0,
  },
  otaButtonText: {
    fontSize: 12.5,
  },
  logoutWrapper: {
    marginTop: PrimitiveTokens.space[6],
    gap: PrimitiveTokens.space[2],
  },
  deleteAccountButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: PrimitiveTokens.space[4],
  },
  deleteAccountText: {
    fontSize: 13.5,
    fontFamily: PrimitiveTokens.font.family.semibold,
  },
  pressedFade: {
    opacity: 0.72,
  },
  pressedRowFade: {
    opacity: 0.78,
  },
  modalOverlayRoot: {
    flex: 1,
    backgroundColor: 'rgba(2, 12, 8, 0.62)',
  },
  modalKeyboardWrap: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  modalScroll: {
    flex: 1,
    width: '100%',
  },
  modalScrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  modalCard: {
    width: '100%',
    borderRadius: 22,
    borderWidth: 1,
    padding: PrimitiveTokens.space[5],
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 14,
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: PrimitiveTokens.font.family.extrabold,
    letterSpacing: -0.3,
  },
  modalSubtitle: {
    fontSize: 13.5,
    fontFamily: PrimitiveTokens.font.family.regular,
    lineHeight: 19,
    marginTop: 4,
    marginBottom: PrimitiveTokens.space[4],
  },
  modalErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: PrimitiveTokens.space[3],
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: PrimitiveTokens.space[3],
  },
  modalErrorText: {
    flex: 1,
    fontSize: 13,
    fontFamily: PrimitiveTokens.font.family.medium,
    lineHeight: 18,
  },
  modalFieldGap: {
    marginBottom: 12,
  },
  modalLastField: {
    marginBottom: 20,
  },
  modalBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[3],
  },
  modalBtnHalf: {
    flex: 1,
  },
});
