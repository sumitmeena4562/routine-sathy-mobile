import { toHHMM } from '@/utils/dateTime';
import type { UserGoals } from '@/types/routine';
import type { UserSettings } from '@/types/auth';

export const MAX_PROFILE_NAME_LENGTH = 100;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

export const WATER_STEP_LITERS = 0.5;
export const MIN_WATER_TARGET = 1.0;
export const MAX_WATER_TARGET = 6.0;

export const STUDY_STEP_HOURS = 0.5;
export const MIN_STUDY_TARGET = 0.5;
export const MAX_STUDY_TARGET = 12.0;

export const WAKE_STEP_MINUTES = 15;
export const MIN_WAKE_MINUTES = 240; // 4:00 AM
export const MAX_WAKE_MINUTES = 600; // 10:00 AM

export const DEFAULT_PROFILE_GOALS: UserGoals = {
  targetWakeUp: '06:00',
  targetWater: 3.0,
  targetStudy: 4.0,
};

export type ReminderSettingKey = 'morningReminder' | 'eveningReminder';

const TIME_24H_REGEX = /^(\d{1,2}):(\d{2})$/;

function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

function clampAndRoundTarget(
  value: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return roundToTenth(Math.min(max, Math.max(min, num)));
}

/**
 * Normalizes a 24h HH:MM wake-up time string, falling back cleanly if malformed.
 */
export function normalizeTargetWakeUp(raw?: string | null): string {
  if (typeof raw !== 'string') return DEFAULT_PROFILE_GOALS.targetWakeUp;
  const match = TIME_24H_REGEX.exec(raw.trim());
  if (!match) return DEFAULT_PROFILE_GOALS.targetWakeUp;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return DEFAULT_PROFILE_GOALS.targetWakeUp;
  }
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Normalizes goal targets from API/cache while preserving valid limits and precision.
 */
export function normalizeProfileGoals(
  raw?: Partial<UserGoals> | null
): UserGoals {
  return {
    targetWakeUp: normalizeTargetWakeUp(raw?.targetWakeUp),
    targetWater: clampAndRoundTarget(
      raw?.targetWater,
      DEFAULT_PROFILE_GOALS.targetWater,
      MIN_WATER_TARGET,
      MAX_WATER_TARGET
    ),
    targetStudy: clampAndRoundTarget(
      raw?.targetStudy,
      DEFAULT_PROFILE_GOALS.targetStudy,
      MIN_STUDY_TARGET,
      MAX_STUDY_TARGET
    ),
  };
}

/**
 * Compares two goal snapshots safely without floating-point drift false positives.
 */
export function areGoalsEqual(a: UserGoals, b: UserGoals): boolean {
  const na = normalizeProfileGoals(a);
  const nb = normalizeProfileGoals(b);
  return (
    na.targetWakeUp === nb.targetWakeUp &&
    Math.round(na.targetWater * 10) === Math.round(nb.targetWater * 10) &&
    Math.round(na.targetStudy * 10) === Math.round(nb.targetStudy * 10)
  );
}

/**
 * Adjusts target wake-up time by deltaMinutes within allowed circadian bounds (4:00 AM - 10:00 AM).
 */
export function stepWakeTime(current: string, deltaMinutes: number): string {
  const normalized = normalizeTargetWakeUp(current);
  const [hh, mm] = normalized.split(':').map(Number);
  const totalMinutes = Math.min(
    MAX_WAKE_MINUTES,
    Math.max(MIN_WAKE_MINUTES, hh * 60 + mm + deltaMinutes)
  );
  return toHHMM(totalMinutes);
}

/**
 * Adjusts target daily water intake (L) within allowed bounds.
 */
export function stepWaterTarget(current: number, delta: number): number {
  const safeCurrent = clampAndRoundTarget(
    current,
    DEFAULT_PROFILE_GOALS.targetWater,
    MIN_WATER_TARGET,
    MAX_WATER_TARGET
  );
  return clampAndRoundTarget(
    safeCurrent + delta,
    safeCurrent,
    MIN_WATER_TARGET,
    MAX_WATER_TARGET
  );
}

/**
 * Adjusts target daily study hours within allowed bounds.
 */
export function stepStudyTarget(current: number, delta: number): number {
  const safeCurrent = clampAndRoundTarget(
    current,
    DEFAULT_PROFILE_GOALS.targetStudy,
    MIN_STUDY_TARGET,
    MAX_STUDY_TARGET
  );
  return clampAndRoundTarget(
    safeCurrent + delta,
    safeCurrent,
    MIN_STUDY_TARGET,
    MAX_STUDY_TARGET
  );
}

/**
 * Returns crisp 1-2 letter uppercase avatar initials without throwing on edge spacing.
 */
export function getInitials(name?: string | null): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) {
    return parts[0].charAt(0).toUpperCase() || 'U';
  }
  const first = parts[0].charAt(0);
  const second = parts[1].charAt(0);
  return `${first}${second}`.toUpperCase() || 'U';
}

/**
 * Resolves the Profile goals cache key scoped strictly to the signed-in user.
 */
export function getUserGoalsCacheKey(userId: string): string {
  return `cached_user_goals_${userId.trim()}`;
}

/**
 * Validates profile display name against non-empty & backend length constraints.
 */
export function validateProfileName(raw: string): {
  valid: boolean;
  trimmed: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, trimmed, error: 'Name cannot be empty.' };
  }
  if (trimmed.length > MAX_PROFILE_NAME_LENGTH) {
    return {
      valid: false,
      trimmed,
      error: `Name cannot exceed ${MAX_PROFILE_NAME_LENGTH} characters.`,
    };
  }
  return { valid: true, trimmed };
}

/**
 * Validates Change Password modal fields against backend constraints.
 */
export function validatePasswordChange(params: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): string | null {
  const { currentPassword, newPassword, confirmPassword } = params;
  if (!currentPassword || !newPassword || !confirmPassword) {
    return 'All password fields are required.';
  }
  if (
    currentPassword.length > MAX_PASSWORD_LENGTH ||
    newPassword.length > MAX_PASSWORD_LENGTH ||
    confirmPassword.length > MAX_PASSWORD_LENGTH
  ) {
    return `Passwords cannot exceed ${MAX_PASSWORD_LENGTH} characters.`;
  }
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (newPassword !== confirmPassword) {
    return 'New passwords do not match.';
  }
  if (currentPassword === newPassword) {
    return 'New password must be different from your current password.';
  }
  return null;
}

/**
 * Extracts confirmed morning/evening reminder booleans with honest defaults.
 */
export function resolveReminderSettings(settings?: UserSettings | null): {
  morningReminder: boolean;
  eveningReminder: boolean;
} {
  return {
    morningReminder: settings?.morningReminder ?? true,
    eveningReminder: settings?.eveningReminder ?? true,
  };
}

/**
 * Determines whether a failed reminder sync should revert UI state.
 */
export function resolveReminderRollback(params: {
  previousConfirmed: boolean;
  isLatestForKey: boolean;
  isSameOwner: boolean;
  isMounted: boolean;
}): { shouldRollbackUi: boolean; nextValue?: boolean } {
  const { previousConfirmed, isLatestForKey, isSameOwner, isMounted } = params;
  if (!isMounted || !isSameOwner || !isLatestForKey) {
    return { shouldRollbackUi: false };
  }
  return {
    shouldRollbackUi: true,
    nextValue: previousConfirmed,
  };
}
