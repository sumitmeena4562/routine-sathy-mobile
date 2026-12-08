import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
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
  Switch,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import * as Updates from 'expo-updates';

import {
  AmbientAtmosphere,
  Button,
  Card,
  RoutineSathyEmblem,
  TextField,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useThemeContext } from '@/context/ThemeContext';
import { useTheme } from '@/hooks/use-theme';
import { authService } from '@/services/auth';
import { alarmScheduler } from '@/services/alarmScheduler';
import { routineService } from '@/services/routine';
import { applyOtaUpdate, checkAndFetchOtaUpdate } from '@/utils/appUpdates';
import {
  PrimitiveTokens,
  SemanticDarkTokens,
  SemanticLightTokens,
  TypographyScale,
} from '@/theme/tokens.generated';
import { UserGoals } from '@/types/routine';
import { Storage } from '@/utils/storage';
import { openLegalUrl, LEGAL_URLS } from '@/utils/legal';
import { getVerifiedSession } from '@/utils/offlineQueue';

const STORAGE_KEY_HAPTIC = 'routine_sathy_haptic_enabled';
const STORAGE_KEY_SOUND = 'routine_sathy_sound_enabled';

const DEFAULT_PROFILE_GOALS: UserGoals = {
  targetWakeUp: '06:00',
  targetWater: 3.0,
  targetStudy: 4.0,
};

export default function ProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { preference, setPreference } = useThemeContext();
  const { user, logout, refreshUser } = useAuth();
  const activeUserId = user?._id;
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();

  const isTablet = windowWidth >= 768;
  const containerMaxWidth = isTablet ? 540 : 460;
  const horizontalPadding = isTablet ? 32 : 20;

  // Circadian & Targets State (Initialized with standard defaults for instantaneous zero-flicker render)
  const [goals, setGoals] = useState<UserGoals>(DEFAULT_PROFILE_GOALS);
  const [hasGoalsChanged, setHasGoalsChanged] = useState(false);
  const [savingGoals, setSavingGoals] = useState(false);

  // Settings State
  const [morningReminder, setMorningReminder] = useState(
    user?.settings?.morningReminder ?? true
  );
  const [eveningReminder, setEveningReminder] = useState(
    user?.settings?.eveningReminder ?? true
  );
  const [hapticEnabled, setHapticEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);

  // Modals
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

  // Synchronous UI & pending-mutation reset when authenticated user changes
  if (activeUserId !== prevUserId) {
    setPrevUserId(activeUserId);
    setGoals(DEFAULT_PROFILE_GOALS);
    setHasGoalsChanged(false);
    setSavingGoals(false);
    setMorningReminder(user?.settings?.morningReminder ?? true);
    setEveningReminder(user?.settings?.eveningReminder ?? true);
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

  const isMountedRef = useRef<boolean>(true);
  const activeUserIdRef = useRef<string | undefined>(activeUserId);
  const authGenerationRef = useRef<number>(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useLayoutEffect(() => {
    if (activeUserIdRef.current !== activeUserId) {
      authGenerationRef.current += 1;
      toast.dismiss();
    }
    activeUserIdRef.current = activeUserId;
  }, [activeUserId, toast]);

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

  // Load user goals and persistent sensory preferences strictly for verified active user
  useEffect(() => {
    if (!activeUserId) {
      return;
    }

    let cancelled = false;
    const targetUserId = activeUserId;
    const expectedGen = authGenerationRef.current;

    async function initProfile() {
      try {
        const verified = await verifyActiveOwner(targetUserId, expectedGen);
        if (cancelled || !verified) {
          return;
        }

        const [goalsRes, storedHaptic, storedSound] = await Promise.all([
          routineService.getUserGoals({ token: verified.token, skipAuthRefresh: true }),
          Storage.getItem(STORAGE_KEY_HAPTIC),
          Storage.getItem(STORAGE_KEY_SOUND),
        ]);

        const postVerified = await verifyActiveOwner(targetUserId, expectedGen, verified.token);
        if (cancelled || !postVerified) {
          return;
        }

        if (goalsRes) {
          setGoals(goalsRes);
        }
        if (storedHaptic !== null) {
          setHapticEnabled(storedHaptic === 'true');
        }
        if (storedSound !== null) {
          setSoundEnabled(storedSound === 'true');
        }
      } catch {
        // Fallback default
      }
    }
    initProfile();

    return () => {
      cancelled = true;
    };
  }, [activeUserId, verifyActiveOwner]);

  const triggerHaptic = useCallback(
    (type: 'light' | 'success' | 'warning') => {
      if (Platform.OS !== 'web' && hapticEnabled) {
        if (type === 'warning') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        } else if (type === 'success') {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        } else {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        }
      }
    },
    [hapticEnabled]
  );

  // Silently revalidate user goals when screen gains focus (if user is not actively editing)
  useFocusEffect(
    useCallback(() => {
      const targetUserId = activeUserIdRef.current;
      const expectedGen = authGenerationRef.current;
      if (!targetUserId || hasGoalsChanged) {
        return;
      }

      let cancelled = false;
      (async () => {
        try {
          const verified = await verifyActiveOwner(targetUserId, expectedGen);
          if (cancelled || !verified) return;
          const res = await routineService.getUserGoals({ token: verified.token, skipAuthRefresh: true });
          const postVerified = await verifyActiveOwner(targetUserId, expectedGen, verified.token);
          if (cancelled || !postVerified || !res) return;
          setGoals(res);
        } catch {
          // Focus refresh fallback
        }
      })();

      return () => {
        cancelled = true;
      };
    }, [hasGoalsChanged, verifyActiveOwner])
  );

  // Adjust routine targets locally
  const adjustGoalWake = (deltaMin: number) => {
    if (!activeUserId || activeUserId !== activeUserIdRef.current) return;
    triggerHaptic('light');
    if (!goals) return;
    const [h, m] = (goals.targetWakeUp || '06:00').split(':').map(Number);
    let totalMins = (isNaN(h) ? 6 : h) * 60 + (isNaN(m) ? 0 : m) + deltaMin;
    totalMins = Math.max(240, Math.min(600, totalMins));
    const newH = String(Math.floor(totalMins / 60)).padStart(2, '0');
    const newM = String(totalMins % 60).padStart(2, '0');
    setGoals({ ...goals, targetWakeUp: `${newH}:${newM}` });
    setHasGoalsChanged(true);
  };

  const adjustGoalWater = (delta: number) => {
    if (!activeUserId || activeUserId !== activeUserIdRef.current) return;
    triggerHaptic('light');
    if (!goals) return;
    const cur = goals.targetWater || 3.0;
    const next = Math.max(1.0, Math.min(6.0, Math.round((cur + delta) * 10) / 10));
    setGoals({ ...goals, targetWater: next });
    setHasGoalsChanged(true);
  };

  const adjustGoalStudy = (delta: number) => {
    if (!activeUserId || activeUserId !== activeUserIdRef.current) return;
    triggerHaptic('light');
    if (!goals) return;
    const cur = goals.targetStudy || 4.0;
    const next = Math.max(0.5, Math.min(12.0, Math.round((cur + delta) * 10) / 10));
    setGoals({ ...goals, targetStudy: next });
    setHasGoalsChanged(true);
  };

  const handleSaveGoals = async () => {
    const ownerId = activeUserId?.trim();
    const expectedGen = authGenerationRef.current;
    if (!goals || !ownerId || !hasSameOwnerAndGeneration(ownerId, expectedGen)) return;

    const goalsSnapshot = { ...goals };
    setSavingGoals(true);
    triggerHaptic('light');
    try {
      const verified = await verifyActiveOwner(ownerId, expectedGen);
      if (!verified) return;

      await routineService.updateUserGoals(goalsSnapshot, { token: verified.token, skipAuthRefresh: true });
      const postVerified = await verifyActiveOwner(ownerId, expectedGen, verified.token);
      if (!postVerified) return;

      setHasGoalsChanged(false);
      triggerHaptic('success');
      toast.success('Daily targets saved', {
        replaceKey: 'profile-goals',
      });
    } catch {
      if (hasSameOwnerAndGeneration(ownerId, expectedGen)) {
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

  // Toggle Reminder & Sensory Settings
  const handleToggleSetting = async (
    key: 'morning' | 'evening' | 'haptic' | 'sound',
    val: boolean
  ) => {
    const targetOwnerId = activeUserId?.trim();
    const expectedGen = authGenerationRef.current;

    if (key === 'haptic') {
      if (!targetOwnerId || targetOwnerId !== activeUserIdRef.current?.trim()) return;
      triggerHaptic('light');
      setHapticEnabled(val);
      Storage.setItem(STORAGE_KEY_HAPTIC, String(val)).catch(() => {});
      return;
    }
    if (key === 'sound') {
      if (!targetOwnerId || targetOwnerId !== activeUserIdRef.current?.trim()) return;
      triggerHaptic('light');
      setSoundEnabled(val);
      Storage.setItem(STORAGE_KEY_SOUND, String(val)).catch(() => {});
      return;
    }

    if (!targetOwnerId || !hasSameOwnerAndGeneration(targetOwnerId, expectedGen)) {
      return;
    }

    triggerHaptic('light');

    const reminderEpoch = alarmScheduler.getNotificationEpoch();
    const nextMorning = key === 'morning' ? val : morningReminder;
    const nextEvening = key === 'evening' ? val : eveningReminder;

    const initialSession = await verifyActiveOwner(targetOwnerId, expectedGen);
    if (!initialSession) {
      return;
    }

    if (key === 'morning') {
      setMorningReminder(val);
      await alarmScheduler
        .scheduleDailyReminder('morning', val, {
          ownerId: targetOwnerId,
          epoch: reminderEpoch,
        })
        .catch(() => {});
    }
    if (key === 'evening') {
      setEveningReminder(val);
      await alarmScheduler
        .scheduleDailyReminder('evening', val, {
          ownerId: targetOwnerId,
          epoch: reminderEpoch,
        })
        .catch(() => {});
    }

    try {
      const preSyncSession = await verifyActiveOwner(
        targetOwnerId,
        expectedGen,
        initialSession.token
      );
      if (!preSyncSession) {
        return;
      }

      await authService.updateSettings(
        {
          morningReminder: nextMorning,
          eveningReminder: nextEvening,
        },
        {
          token: preSyncSession.token,
          skipAuthRefresh: true,
        }
      );
    } catch {
      const postFailOwnerOk = await verifyActiveOwner(
        targetOwnerId,
        expectedGen,
        initialSession.token
      );
      if (postFailOwnerOk) {
        toast.error('Could not sync reminder', {
          replaceKey: 'profile-reminder-sync',
        });
      }
    }
  };

  // Save updated profile name
  const handleSaveProfile = async () => {
    const ownerId = activeUserId?.trim();
    const expectedGen = authGenerationRef.current;
    if (!ownerId || !hasSameOwnerAndGeneration(ownerId, expectedGen)) return;

    const trimmedName = editName.trim();
    if (!trimmedName) {
      setProfileError('Name cannot be empty.');
      triggerHaptic('warning');
      return;
    }

    setProfileError('');
    setSavingProfile(true);
    triggerHaptic('light');
    try {
      const verified = await verifyActiveOwner(ownerId, expectedGen);
      if (!verified) return;

      await authService.updateProfile({ name: trimmedName });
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
    } catch {
      if (hasSameOwnerAndGeneration(ownerId, expectedGen)) {
        setProfileError('Could not update profile. Please try again.');
        triggerHaptic('warning');
      }
    } finally {
      if (hasSameOwnerAndGeneration(ownerId, expectedGen)) {
        setSavingProfile(false);
      }
    }
  };

  // Change password submit (8 characters minimum to match backend contract)
  const handleChangePassword = async () => {
    const ownerId = activeUserId?.trim();
    const expectedGen = authGenerationRef.current;
    if (!ownerId || !hasSameOwnerAndGeneration(ownerId, expectedGen)) return;

    setPasswordError('');
    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    const currentPwd = currentPassword;
    const nextPwd = newPassword;

    setSavingPassword(true);
    triggerHaptic('light');
    try {
      const verified = await verifyActiveOwner(ownerId, expectedGen);
      if (!verified) return;

      await authService.changePassword({ currentPassword: currentPwd, newPassword: nextPwd });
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
    try {
      const status = await checkAndFetchOtaUpdate();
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
    if (!ownerId || !hasSameOwnerAndGeneration(ownerId, expectedGen)) return;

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
      executeLogout();
    } else {
      Alert.alert('Log Out', 'Are you sure you want to log out of Routine Sathy?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Log Out', style: 'destructive', onPress: executeLogout },
      ]);
    }
  };

  const handleDeleteAccount = () => {
    const ownerId = activeUserId?.trim();
    const expectedGen = authGenerationRef.current;
    if (!ownerId || !hasSameOwnerAndGeneration(ownerId, expectedGen)) return;

    triggerHaptic('warning');

    const executeDelete = async () => {
      if (!hasSameOwnerAndGeneration(ownerId, expectedGen)) return;
      setIsDeletingAccount(true);
      try {
        const result = await authService.deleteAccount();
        if (!isMountedRef.current) return;
        const currentOwner = activeUserIdRef.current?.trim();
        if (currentOwner && currentOwner !== ownerId) {
          // Another account signed in concurrently; do not leak toast or redirect them.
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
      } catch (err: any) {
        if (hasSameOwnerAndGeneration(ownerId, expectedGen)) {
          const msg = err.response?.data?.message || 'Could not delete account';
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
      if (typeof window !== 'undefined' && window.confirm('Delete Account: This will permanently delete your account, routine history, and streaks. This cannot be undone.')) {
        executeDelete();
      }
    } else {
      Alert.alert(
        'Delete Account Permanently',
        'Are you absolutely sure? All your routines, streaks, and personal data will be erased forever. This action cannot be undone.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete Forever', style: 'destructive', onPress: executeDelete },
        ]
      );
    }
  };

  const getInitials = (name?: string) => {
    if (!name) return 'RS';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  // Dynamic Tile Backgrounds based on Theme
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

  const eyebrowColor = theme.isDark
    ? PrimitiveTokens.color.fern[300]
    : PrimitiveTokens.color.forest[600];
  const switchActiveTrack = theme.isDark
    ? PrimitiveTokens.color.fern[300]
    : PrimitiveTokens.color.forest[600];

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AmbientAtmosphere />

      {/* Top Header */}
      <View
        style={[
          styles.headerBar,
          {
            backgroundColor: theme.colors.background,
            paddingTop: insets.top + (Platform.OS === 'android' ? 14 : 10),
            paddingLeft: insets.left + horizontalPadding,
            paddingRight: insets.right + horizontalPadding,
            borderBottomColor: theme.colors.borderSubtle,
          },
        ]}>
        <View style={[styles.headerBarInner, { maxWidth: containerMaxWidth }]}>
          <Text style={[styles.eyebrow, { color: eyebrowColor }]}>ACCOUNT & SETTINGS</Text>
          <Text style={[styles.title, { color: theme.colors.text }]}>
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
            paddingBottom: Math.max(insets.bottom + 128, 144),
            paddingLeft: insets.left + horizontalPadding,
            paddingRight: insets.right + horizontalPadding,
          },
        ]}>
        {/* ========================================================
            1. USER PROFILE IDENTITY HERO CARD
            ======================================================== */}
        <Card style={styles.userCard}>
          <View style={styles.userRow}>
            {/* Avatar Circle with Online Dot */}
            <View style={styles.avatarWrapper}>
              <View style={[styles.avatarCircle, { backgroundColor: theme.colors.primary }]}>
                <Text style={[styles.avatarInitials, { color: theme.colors.primaryForeground }]}>
                  {getInitials(user?.name)}
                </Text>
              </View>
              <View
                style={[
                  styles.avatarOnlineDot,
                  {
                    backgroundColor: theme.colors.success,
                    borderColor: theme.colors.surface,
                  },
                ]}
              />
            </View>

            {/* Name, Email, and Role Badge */}
            <View style={styles.userInfoCol}>
              <Text style={[styles.userName, { color: theme.colors.text }]} numberOfLines={1}>
                {user?.name || 'Routine User'}
              </Text>
              <Text style={[styles.userEmail, { color: theme.colors.textSecondary }]} numberOfLines={2}>
                {user?.email || '—'}
              </Text>
              <View style={[styles.roleChip, { backgroundColor: amberTileBg }]}>
                <Ionicons
                  name="shield-checkmark"
                  size={12}
                  color={
                    theme.isDark
                      ? PrimitiveTokens.color.amber[400]
                      : PrimitiveTokens.color.amber[700]
                  }
                />
                <Text
                  style={[
                    styles.roleChipText,
                    {
                      color: theme.isDark
                        ? PrimitiveTokens.color.amber[400]
                        : PrimitiveTokens.color.amber[700],
                    },
                  ]}>
                  {user?.role === 'admin' ? 'Admin' : 'Member'}
                </Text>
              </View>
            </View>

            {/* Quick Edit Name Button */}
            <Pressable
              onPress={() => {
                triggerHaptic('light');
                setEditName(user?.name || '');
                setProfileError('');
                setEditProfileModal(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Edit Name"
              style={({ pressed }) => [
                styles.editPillBtn,
                {
                  backgroundColor: theme.colors.surfaceAlt,
                  borderColor: theme.colors.borderSubtle,
                },
                pressed && { opacity: 0.75 },
              ]}>
              <Ionicons name="pencil" size={13} color={theme.colors.text} />
              <Text style={[styles.editPillBtnText, { color: theme.colors.text }]}>Edit</Text>
            </Pressable>
          </View>
        </Card>

        {/* ========================================================
            2. DAILY RHYTHM TARGETS
            ======================================================== */}
        <Card style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconCircle, { backgroundColor: amberTileBg }]}>
              <Ionicons
                name="flag"
                size={16}
                color={
                  theme.isDark
                    ? PrimitiveTokens.color.amber[400]
                    : PrimitiveTokens.color.amber[600]
                }
              />
            </View>
            <View style={styles.sectionHeaderText}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
                Daily Benchmark Targets
              </Text>
              <Text style={[styles.sectionSubtitle, { color: theme.colors.textSecondary }]}>
                Set once. Your daily score is calculated against these targets.
              </Text>
            </View>
          </View>

          {/* Wake-up Time Stepper */}
          <View style={styles.targetRow}>
            <View style={styles.targetInfo}>
              <Ionicons
                name="sunny-outline"
                size={17}
                color={
                  theme.isDark
                    ? PrimitiveTokens.color.amber[400]
                    : PrimitiveTokens.color.amber[600]
                }
                style={styles.targetIcon}
              />
              <View>
                <Text style={[styles.targetLabel, { color: theme.colors.text }]}>Wake-up Target</Text>
                <Text style={[styles.targetSub, { color: theme.colors.textSecondary }]}>
                  Morning rise time aim
                </Text>
              </View>
            </View>
            <View style={styles.stepperContainer}>
              <Pressable
                onPress={() => adjustGoalWake(-15)}
                accessibilityRole="button"
                accessibilityLabel="Decrease wake-up time by 15 minutes"
                style={[styles.stepperBtn, { backgroundColor: theme.colors.surfaceAlt }]}>
                <Ionicons name="remove" size={14} color={theme.colors.text} />
              </Pressable>
              <Text style={[styles.stepperValText, { color: theme.colors.text }]}>
                {goals?.targetWakeUp || '06:00'}
              </Text>
              <Pressable
                onPress={() => adjustGoalWake(15)}
                accessibilityRole="button"
                accessibilityLabel="Increase wake-up time by 15 minutes"
                style={[styles.stepperBtn, { backgroundColor: theme.colors.surfaceAlt }]}>
                <Ionicons name="add" size={14} color={theme.colors.text} />
              </Pressable>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          {/* Water Goal Stepper */}
          <View style={styles.targetRow}>
            <View style={styles.targetInfo}>
              <Ionicons
                name="water-outline"
                size={17}
                color={
                  theme.isDark
                    ? PrimitiveTokens.color.sky[400]
                    : PrimitiveTokens.color.sky[600]
                }
                style={styles.targetIcon}
              />
              <View>
                <Text style={[styles.targetLabel, { color: theme.colors.text }]}>Water Target</Text>
                <Text style={[styles.targetSub, { color: theme.colors.textSecondary }]}>
                  Daily hydration aim
                </Text>
              </View>
            </View>
            <View style={styles.stepperContainer}>
              <Pressable
                onPress={() => adjustGoalWater(-0.5)}
                accessibilityRole="button"
                accessibilityLabel="Decrease water goal by 0.5 liters"
                style={[styles.stepperBtn, { backgroundColor: theme.colors.surfaceAlt }]}>
                <Ionicons name="remove" size={14} color={theme.colors.text} />
              </Pressable>
              <Text style={[styles.stepperValText, { color: theme.colors.text }]}>
                {(goals?.targetWater || 3.0).toFixed(1)} L
              </Text>
              <Pressable
                onPress={() => adjustGoalWater(0.5)}
                accessibilityRole="button"
                accessibilityLabel="Increase water goal by 0.5 liters"
                style={[styles.stepperBtn, { backgroundColor: theme.colors.surfaceAlt }]}>
                <Ionicons name="add" size={14} color={theme.colors.text} />
              </Pressable>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          {/* Deep Work / Study Stepper */}
          <View style={styles.targetRow}>
            <View style={styles.targetInfo}>
              <Ionicons
                name="book-outline"
                size={17}
                color={
                  theme.isDark
                    ? PrimitiveTokens.color.indigo[400]
                    : PrimitiveTokens.color.indigo[600]
                }
                style={styles.targetIcon}
              />
              <View>
                <Text style={[styles.targetLabel, { color: theme.colors.text }]}>Study & Focus Target</Text>
                <Text style={[styles.targetSub, { color: theme.colors.textSecondary }]}>
                  Daily deep focus aim
                </Text>
              </View>
            </View>
            <View style={styles.stepperContainer}>
              <Pressable
                onPress={() => adjustGoalStudy(-0.5)}
                accessibilityRole="button"
                accessibilityLabel="Decrease focus study goal by 30 minutes"
                style={[styles.stepperBtn, { backgroundColor: theme.colors.surfaceAlt }]}>
                <Ionicons name="remove" size={14} color={theme.colors.text} />
              </Pressable>
              <Text style={[styles.stepperValText, { color: theme.colors.text }]}>
                {(goals?.targetStudy || 4.0).toFixed(1)} h
              </Text>
              <Pressable
                onPress={() => adjustGoalStudy(0.5)}
                accessibilityRole="button"
                accessibilityLabel="Increase focus study goal by 30 minutes"
                style={[styles.stepperBtn, { backgroundColor: theme.colors.surfaceAlt }]}>
                <Ionicons name="add" size={14} color={theme.colors.text} />
              </Pressable>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          {/* Mindful Habits Navigation Shortcut */}
          <Pressable
            onPress={() => {
              triggerHaptic('light');
              router.push('/add-routine');
            }}
            accessibilityRole="button"
            accessibilityLabel="Manage Mindful Habits"
            style={({ pressed }) => [
              styles.habitsShortcutRow,
              {
                backgroundColor: theme.colors.surfaceAlt,
                borderColor: theme.colors.borderSubtle,
              },
              pressed && { opacity: 0.75 },
            ]}>
            <View style={styles.habitsShortcutLeft}>
              <View style={[styles.habitsShortcutIconCircle, { backgroundColor: mintTileBg }]}>
                <Ionicons
                  name="sparkles"
                  size={15}
                  color={
                    theme.isDark
                      ? PrimitiveTokens.color.fern[300]
                      : PrimitiveTokens.color.forest[600]
                  }
                />
              </View>
              <View style={styles.habitsShortcutTextCol}>
                <Text style={[styles.targetLabel, { color: theme.colors.text }]}>
                  Mindful Habits
                </Text>
                <Text style={[styles.targetSub, { color: theme.colors.textSecondary }]}>
                  Configure workout, meditation & custom habits
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={17} color={theme.colors.textMuted} />
          </Pressable>

          {/* Save Targets Button (Visible only when modified) */}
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
        <Card style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconCircle, { backgroundColor: mintTileBg }]}>
              <Ionicons
                name="notifications"
                size={16}
                color={
                  theme.isDark
                    ? PrimitiveTokens.color.fern[300]
                    : PrimitiveTokens.color.forest[600]
                }
              />
            </View>
            <View style={styles.sectionHeaderText}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
                Preferences
              </Text>
              <Text style={[styles.sectionSubtitle, { color: theme.colors.textSecondary }]}>
                Notifications and sensory feedback
              </Text>
            </View>
          </View>

          {/* Morning Reminder Toggle */}
          <View style={styles.toggleRow}>
            <View style={styles.toggleInfo}>
              <Text style={[styles.toggleTitle, { color: theme.colors.text }]}>
                Morning Wake Alarm
              </Text>
              <Text style={[styles.toggleSub, { color: theme.colors.textSecondary }]}>
                Prompt at your biological wake-up time
              </Text>
            </View>
            <Switch
              value={morningReminder}
              onValueChange={(val) => handleToggleSetting('morning', val)}
              trackColor={{ false: theme.colors.borderSubtle, true: switchActiveTrack }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          {/* Evening Review Toggle */}
          <View style={styles.toggleRow}>
            <View style={styles.toggleInfo}>
              <Text style={[styles.toggleTitle, { color: theme.colors.text }]}>
                Evening Habit Review
              </Text>
              <Text style={[styles.toggleSub, { color: theme.colors.textSecondary }]}>
                Gentle bedtime prompt to log routines
              </Text>
            </View>
            <Switch
              value={eveningReminder}
              onValueChange={(val) => handleToggleSetting('evening', val)}
              trackColor={{ false: theme.colors.borderSubtle, true: switchActiveTrack }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          {/* Haptic Vibration Toggle */}
          <View style={styles.toggleRow}>
            <View style={styles.toggleInfo}>
              <Text style={[styles.toggleTitle, { color: theme.colors.text }]}>
                Tactile Vibration
              </Text>
              <Text style={[styles.toggleSub, { color: theme.colors.textSecondary }]}>
                Crisp haptic feedback on toggles
              </Text>
            </View>
            <Switch
              value={hapticEnabled}
              onValueChange={(val) => handleToggleSetting('haptic', val)}
              trackColor={{ false: theme.colors.borderSubtle, true: switchActiveTrack }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          {/* Sound Effects Toggle */}
          <View style={styles.toggleRow}>
            <View style={styles.toggleInfo}>
              <Text style={[styles.toggleTitle, { color: theme.colors.text }]}>
                Completion Sounds
              </Text>
              <Text style={[styles.toggleSub, { color: theme.colors.textSecondary }]}>
                Gentle audio chime on task completion
              </Text>
            </View>
            <Switch
              value={soundEnabled}
              onValueChange={(val) => handleToggleSetting('sound', val)}
              trackColor={{ false: theme.colors.borderSubtle, true: switchActiveTrack }}
              thumbColor="#FFFFFF"
            />
          </View>
        </Card>

        {/* ========================================================
            4. APPEARANCE & THEME
            ======================================================== */}
        <Card style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconCircle, { backgroundColor: skyTileBg }]}>
              <Ionicons
                name="moon"
                size={16}
                color={
                  theme.isDark
                    ? PrimitiveTokens.color.sky[400]
                    : PrimitiveTokens.color.sky[600]
                }
              />
            </View>
            <View style={styles.sectionHeaderText}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
                Appearance
              </Text>
              <Text style={[styles.sectionSubtitle, { color: theme.colors.textSecondary }]}>
                Choose between system, light, or dark mode
              </Text>
            </View>
          </View>

          <View style={styles.themeOptionsRow}>
            {(['system', 'light', 'dark'] as const).map((mode) => {
              const active = preference === mode;
              const label = mode === 'system' ? 'System' : mode === 'light' ? 'Light' : 'Dark';
              const iconName =
                mode === 'system'
                  ? 'phone-portrait-outline'
                  : mode === 'light'
                  ? 'sunny'
                  : 'moon';

              return (
                <Pressable
                  key={mode}
                  onPress={() => {
                    triggerHaptic('light');
                    setPreference(mode);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Set theme to ${label}`}
                  style={({ pressed }) => [
                    styles.themeOption,
                    {
                      backgroundColor: active
                        ? theme.colors.primary
                        : theme.colors.surfaceAlt,
                      borderColor: active
                        ? theme.colors.primary
                        : theme.colors.borderSubtle,
                    },
                    pressed && { opacity: 0.8 },
                  ]}>
                  <Ionicons
                    name={iconName}
                    size={15}
                    color={active ? theme.colors.primaryForeground : theme.colors.text}
                  />
                  <Text
                    style={[
                      styles.themeOptionText,
                      { color: active ? theme.colors.primaryForeground : theme.colors.text },
                    ]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* ========================================================
            5. SECURITY & APP INFO
            ======================================================== */}
        <Card style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconCircle, { backgroundColor: indigoTileBg }]}>
              <Ionicons
                name="shield"
                size={16}
                color={
                  theme.isDark
                    ? PrimitiveTokens.color.indigo[400]
                    : PrimitiveTokens.color.indigo[600]
                }
              />
            </View>
            <View style={styles.sectionHeaderText}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
                Account & Security
              </Text>
              <Text style={[styles.sectionSubtitle, { color: theme.colors.textSecondary }]}>
                Credentials and system information
              </Text>
            </View>
          </View>

          {/* Change Password Row */}
          <Pressable
            onPress={() => {
              triggerHaptic('light');
              setPasswordError('');
              setCurrentPassword('');
              setNewPassword('');
              setConfirmPassword('');
              setPasswordModal(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Change Password"
            style={({ pressed }) => [
              styles.securityRow,
              {
                backgroundColor: theme.colors.surfaceAlt,
                borderColor: theme.colors.borderSubtle,
              },
              pressed && { opacity: 0.75 },
            ]}>
            <View style={styles.securityRowLeft}>
              <Ionicons name="lock-closed-outline" size={18} color={theme.colors.text} />
              <View>
                <Text style={[styles.securityRowTitle, { color: theme.colors.text }]}>
                  Change Password
                </Text>
                <Text style={[styles.securityRowSub, { color: theme.colors.textSecondary }]}>
                  Set a new account login password
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
          </Pressable>

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          {/* Privacy Policy Row */}
          <Pressable
            onPress={() => {
              triggerHaptic('light');
              openLegalUrl(LEGAL_URLS.privacyPolicy);
            }}
            accessibilityRole="link"
            accessibilityLabel="Privacy Policy"
            accessibilityHint="Opens Privacy Policy in browser"
            style={({ pressed }) => [
              styles.securityRow,
              {
                backgroundColor: theme.colors.surfaceAlt,
                borderColor: theme.colors.borderSubtle,
              },
              pressed && { opacity: 0.75 },
            ]}>
            <View style={styles.securityRowLeft}>
              <Ionicons name="shield-checkmark-outline" size={18} color={theme.colors.text} />
              <View>
                <Text style={[styles.securityRowTitle, { color: theme.colors.text }]}>
                  Privacy Policy
                </Text>
                <Text style={[styles.securityRowSub, { color: theme.colors.textSecondary }]}>
                  How we protect your personal and routine data
                </Text>
              </View>
            </View>
            <Ionicons name="open-outline" size={18} color={theme.colors.textMuted} />
          </Pressable>

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          {/* Terms of Service Row */}
          <Pressable
            onPress={() => {
              triggerHaptic('light');
              openLegalUrl(LEGAL_URLS.termsOfService);
            }}
            accessibilityRole="link"
            accessibilityLabel="Terms of Service"
            accessibilityHint="Opens Terms of Service in browser"
            style={({ pressed }) => [
              styles.securityRow,
              {
                backgroundColor: theme.colors.surfaceAlt,
                borderColor: theme.colors.borderSubtle,
              },
              pressed && { opacity: 0.75 },
            ]}>
            <View style={styles.securityRowLeft}>
              <Ionicons name="document-text-outline" size={18} color={theme.colors.text} />
              <View>
                <Text style={[styles.securityRowTitle, { color: theme.colors.text }]}>
                  Terms of Service
                </Text>
                <Text style={[styles.securityRowSub, { color: theme.colors.textSecondary }]}>
                  Usage guidelines and conditions
                </Text>
              </View>
            </View>
            <Ionicons name="open-outline" size={18} color={theme.colors.textMuted} />
          </Pressable>

          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          {/* About App Info */}
          <View style={styles.appInfoRow}>
            <RoutineSathyEmblem size={34} />
            <View style={styles.appInfoText}>
              <Text style={[styles.appName, { color: theme.colors.text }]}>
                Routine Sathy
              </Text>
              <Text style={[styles.appVersion, { color: theme.colors.textSecondary }]}>
                Version {appVersion} • Circadian Architecture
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
              style={{ height: 32, paddingHorizontal: 12 }}
              textStyle={{ fontSize: 12 }}
              accessibilityLabel={
                isUpdatePending ? 'Restart app to apply update' : 'Check for app updates'
              }
            />
          </View>
        </Card>

        {/* ========================================================
            6. LOG OUT & ACCOUNT ACTIONS
            ======================================================== */}
        <View style={styles.logoutWrapper}>
          <Button
            title="Log Out"
            onPress={handleLogout}
            loading={loggingOut}
            variant="danger"
            size="lg"
            pill
            fullWidth
            icon={
              <Ionicons
                name="log-out-outline"
                size={19}
                color="#FFFFFF"
                style={{ marginRight: 6 }}
              />
            }
          />

          <Pressable
            onPress={handleDeleteAccount}
            disabled={isDeletingAccount}
            style={styles.deleteAccountButton}
            accessibilityRole="button"
            accessibilityLabel="Delete Account Permanently">
            <Text style={[styles.deleteAccountText, { color: PrimitiveTokens.color.rose[500] }]}>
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
        animationType="fade"
        onRequestClose={() => setEditProfileModal(false)}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setEditProfileModal(false)}
          />
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.borderSubtle,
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
                      ? 'rgba(239, 68, 68, 0.15)'
                      : PrimitiveTokens.color.rose[50],
                    borderColor: theme.isDark
                      ? 'rgba(239, 68, 68, 0.35)'
                      : PrimitiveTokens.color.rose[200],
                  },
                ]}>
                <Ionicons
                  name="alert-circle"
                  size={15}
                  color={
                    theme.isDark
                      ? PrimitiveTokens.color.rose[400]
                      : PrimitiveTokens.color.rose[600]
                  }
                />
                <Text
                  style={[
                    styles.modalErrorText,
                    {
                      color: theme.isDark
                        ? PrimitiveTokens.color.rose[400]
                        : PrimitiveTokens.color.rose[600],
                    },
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
              autoFocus
              containerStyle={{ marginBottom: 20 }}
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
        </KeyboardAvoidingView>
      </Modal>

      {/* ========================================================
          MODAL 2: CHANGE PASSWORD
          ======================================================== */}
      <Modal
        visible={passwordModal}
        transparent
        animationType="fade"
        onRequestClose={() => setPasswordModal(false)}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setPasswordModal(false)}
          />
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.borderSubtle,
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
                style={[
                  styles.modalErrorBox,
                  {
                    backgroundColor: theme.isDark
                      ? 'rgba(239, 68, 68, 0.15)'
                      : PrimitiveTokens.color.rose[50],
                    borderColor: theme.isDark
                      ? 'rgba(239, 68, 68, 0.35)'
                      : PrimitiveTokens.color.rose[200],
                  },
                ]}>
                <Ionicons
                  name="alert-circle"
                  size={15}
                  color={
                    theme.isDark
                      ? PrimitiveTokens.color.rose[400]
                      : PrimitiveTokens.color.rose[600]
                  }
                />
                <Text
                  style={[
                    styles.modalErrorText,
                    {
                      color: theme.isDark
                        ? PrimitiveTokens.color.rose[400]
                        : PrimitiveTokens.color.rose[600],
                    },
                  ]}>
                  {passwordError}
                </Text>
              </View>
            ) : null}

            <TextField
              label="Current Password"
              value={currentPassword}
              onChangeText={setCurrentPassword}
              placeholder="••••••••"
              secureTextEntry
              containerStyle={{ marginBottom: 12 }}
            />

            <TextField
              label="New Password"
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="At least 8 characters"
              secureTextEntry
              containerStyle={{ marginBottom: 12 }}
            />

            <TextField
              label="Confirm New Password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Repeat new password"
              secureTextEntry
              containerStyle={{ marginBottom: 20 }}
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
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  headerBar: {
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerBarInner: {
    width: '100%',
    alignSelf: 'center',
  },
  eyebrow: {
    fontSize: 10,
    fontFamily: TypographyScale.captionSm.fontFamily,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  title: {
    fontSize: 24,
    fontFamily: TypographyScale.h2.fontFamily,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  scrollContent: {
    width: '100%',
    alignSelf: 'center',
    paddingTop: 16,
    gap: 16,
  },
  // User Hero Card
  userCard: {
    padding: 18,
    borderRadius: 22,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 20,
    fontFamily: TypographyScale.h3.fontFamily,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  avatarOnlineDot: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  userInfoCol: {
    flex: 1,
    justifyContent: 'center',
  },
  userName: {
    fontSize: 17,
    fontFamily: TypographyScale.h4.fontFamily,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  userEmail: {
    fontSize: 13,
    fontFamily: TypographyScale.bodySm.fontFamily,
    marginTop: 2,
  },
  roleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 5,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  roleChipText: {
    fontSize: 11,
    fontFamily: TypographyScale.captionSm.fontFamily,
    fontWeight: '700',
  },
  editPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  editPillBtnText: {
    fontSize: 12.5,
    fontFamily: TypographyScale.captionSm.fontFamily,
    fontWeight: '600',
  },
  // Grouped Section Cards
  sectionCard: {
    padding: 18,
    borderRadius: 22,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  sectionIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeaderText: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: TypographyScale.h4.fontFamily,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    fontSize: 12.5,
    fontFamily: TypographyScale.bodySm.fontFamily,
    marginTop: 1,
  },
  divider: {
    height: 1,
    marginVertical: 12,
  },
  // Targets Rows
  targetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  targetInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  targetIcon: {
    marginTop: 1,
  },
  targetLabel: {
    fontSize: 14.5,
    fontFamily: TypographyScale.bodyStrong.fontFamily,
    fontWeight: '600',
  },
  targetSub: {
    fontSize: 12,
    fontFamily: TypographyScale.bodySm.fontFamily,
    marginTop: 1,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValText: {
    fontSize: 14,
    fontFamily: TypographyScale.bodyStrong.fontFamily,
    fontWeight: '700',
    minWidth: 54,
    textAlign: 'center',
  },
  habitsShortcutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  habitsShortcutLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  habitsShortcutIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitsShortcutTextCol: {
    flex: 1,
  },
  saveGoalsWrapper: {
    marginTop: 16,
  },
  // Toggle Rows
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  toggleInfo: {
    flex: 1,
    paddingRight: 16,
  },
  toggleTitle: {
    fontSize: 14.5,
    fontFamily: TypographyScale.bodyStrong.fontFamily,
    fontWeight: '600',
  },
  toggleSub: {
    fontSize: 12,
    fontFamily: TypographyScale.bodySm.fontFamily,
    marginTop: 2,
  },
  // Theme Options
  themeOptionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  themeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  themeOptionText: {
    fontSize: 13,
    fontFamily: TypographyScale.captionSm.fontFamily,
    fontWeight: '600',
  },
  // Security Row
  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  securityRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  securityRowTitle: {
    fontSize: 14,
    fontFamily: TypographyScale.bodyStrong.fontFamily,
    fontWeight: '600',
  },
  securityRowSub: {
    fontSize: 12,
    fontFamily: TypographyScale.bodySm.fontFamily,
    marginTop: 1,
  },
  // App Info
  appInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 4,
  },
  appInfoText: {
    flex: 1,
  },
  appName: {
    fontSize: 14.5,
    fontFamily: TypographyScale.bodyStrong.fontFamily,
    fontWeight: '700',
  },
  appVersion: {
    fontSize: 12,
    fontFamily: TypographyScale.bodySm.fontFamily,
    marginTop: 2,
  },
  logoutWrapper: {
    marginTop: 8,
    marginBottom: 20,
    gap: 8,
  },
  deleteAccountButton: {
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteAccountText: {
    fontSize: 13,
    fontFamily: TypographyScale.bodySm.fontFamily,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  // Modals
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: TypographyScale.h3.fontFamily,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  modalSubtitle: {
    fontSize: 13.5,
    fontFamily: TypographyScale.bodySm.fontFamily,
    marginTop: 4,
    marginBottom: 20,
    lineHeight: 18,
  },
  modalErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    padding: 10,
    borderRadius: 12,
    marginBottom: 16,
  },
  modalErrorText: {
    fontSize: 12.5,
    fontFamily: TypographyScale.bodySm.fontFamily,
    fontWeight: '500',
    flex: 1,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 12,
  },
  modalBtnHalf: {
    flex: 1,
  },
});
