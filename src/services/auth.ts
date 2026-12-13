import type {
  AuthResponse,
  LoginCredentials,
  RegisterCredentials,
  User,
} from '@/types/auth';
import { offlineQueue } from '@/utils/offlineQueue';
import { clearUserSensoryPreferences } from '@/utils/sensory';
import { Storage } from '@/utils/storage';
import { alarmScheduler } from './alarmScheduler';
import { api } from './api';
import {
  AUTH_SESSION_STORAGE_KEY,
  AUTH_TOKEN_STORAGE_KEY,
  REFRESH_TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
  type StoredSession,
  getAuthSession,
  setAuthSession,
  clearAuthSession,
  updateAuthSessionUser,
} from './authSession';

export {
  AUTH_SESSION_STORAGE_KEY,
  AUTH_TOKEN_STORAGE_KEY,
  REFRESH_TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
  type StoredSession,
  getAuthSession,
  setAuthSession,
  clearAuthSession,
};

const isDev = typeof __DEV__ !== 'undefined' ? Boolean(__DEV__) : process.env.NODE_ENV !== 'production';

export interface AuthRequestOptions {
  token?: string;
  skipAuthRefresh?: boolean;
}

type AccountDeletedListener = (deletedUserId: string) => void;
const accountDeletedListeners = new Set<AccountDeletedListener>();

function buildAuthRequestConfig(options?: AuthRequestOptions) {
  if (options?.token !== undefined) {
    const trimmedToken = options.token.trim();
    if (!trimmedToken) {
      throw new Error('Explicit authentication token must be non-empty.');
    }
    return {
      headers: { Authorization: `Bearer ${trimmedToken}` },
      _skipAuthRefresh: options.skipAuthRefresh ?? true,
    };
  }

  if (options?.skipAuthRefresh) {
    return {
      headers: undefined,
      _skipAuthRefresh: true,
    };
  }

  return undefined;
}

export const authService = {
  /**
   * Register a new user with name, email and password.
   */
  async register(credentials: RegisterCredentials): Promise<AuthResponse> {
    if (isDev) console.log(`📝 [AUTH] Registering user ${credentials.email}...`);
    const response = await api.post<AuthResponse>('/auth/register', credentials);
    if (response.data.token) {
      await authService.saveSession(response.data);
    }
    return response.data;
  },

  /**
   * Login an existing user with email and password.
   */
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    if (isDev) console.log(`🔑 [AUTH] Logging in as ${credentials.email}...`);
    const response = await api.post<AuthResponse>('/auth/login', credentials);
    if (response.data.token) {
      await authService.saveSession(response.data);
    }
    return response.data;
  },

  /**
   * Fetch current authenticated user's profile.
   */
  async getCurrentUser(): Promise<User> {
    const response = await api.get<User>('/auth/me');
    if (response.data?._id) {
      await updateAuthSessionUser(() => response.data);
    }
    if (isDev) console.log('👤 [AUTH] Current User:', response.data.email);
    return response.data;
  },

  /**
   * Persist auth token and user profile atomically.
   */
  async saveSession(auth: AuthResponse): Promise<void> {
    await setAuthSession(auth);
  },

  /**
   * Clear session on logout.
   */
  async clearSession(): Promise<void> {
    await clearAuthSession();
  },

  /**
   * Retrieve saved JWT token from authoritative session.
   */
  async getSavedToken(): Promise<string | null> {
    const session = await getAuthSession();
    return session?.token || null;
  },

  /**
   * Retrieve saved refresh token from authoritative session.
   */
  async getSavedRefreshToken(): Promise<string | null> {
    const session = await getAuthSession();
    return session?.refreshToken || null;
  },

  /**
   * Retrieve saved user object from authoritative session.
   */
  async getSavedUser(): Promise<User | null> {
    const session = await getAuthSession();
    return session?.user || null;
  },

  /**
   * Retrieve the complete authoritative session record.
   */
  async getSession(): Promise<StoredSession | null> {
    return await getAuthSession();
  },

  /**
   * Request a 6-digit password reset OTP sent to the user's email.
   */
  async sendPasswordResetOtp(email: string): Promise<{ success: boolean; message: string; otp?: string }> {
    const response = await api.post<{ success: boolean; message: string; otp?: string }>(
      '/auth/forgot-password-otp',
      { email }
    );
    return response.data;
  },

  /**
   * Reset user password by verifying the 6-digit OTP code and saving the new password.
   */
  async resetPasswordWithOtp(params: {
    email: string;
    otp: string;
    password: string;
  }): Promise<{ success: boolean; message: string }> {
    const response = await api.post<{ success: boolean; message: string }>(
      '/auth/reset-password-otp',
      params
    );
    return response.data;
  },

  /**
   * Update user display name.
   */
  async updateProfile(
    params: { name: string },
    options?: AuthRequestOptions
  ): Promise<User> {
    const requestConfig = buildAuthRequestConfig(options);
    const response = await api.put<User>('/auth/profile', params, requestConfig);
    if (response.data?._id) {
      await updateAuthSessionUser((current) => {
        if (current._id !== response.data._id) {
          return current;
        }
        return {
          ...current,
          ...response.data,
        };
      });
    }
    return response.data;
  },

  /**
   * Change user password.
   */
  async changePassword(
    params: {
      currentPassword: string;
      newPassword: string;
    },
    options?: AuthRequestOptions
  ): Promise<{ success: boolean; message: string }> {
    const requestConfig = buildAuthRequestConfig(options);
    const response = await api.put<{ success: boolean; message: string }>(
      '/auth/change-password',
      params,
      requestConfig
    );
    return response.data;
  },

  /**
   * Update user settings (notifications, reminders).
   * Optional token/skipAuthRefresh binds the request to a verified session
   * and prevents 401 cross-account refresh/replay.
   */
  async updateSettings(
    settings: {
      morningReminder?: boolean;
      eveningReminder?: boolean;
    },
    options?: AuthRequestOptions
  ): Promise<{ success: boolean; settings: Record<string, unknown> }> {
    const initialSession = await getAuthSession();
    const expectedUserId =
      initialSession?.userId?.trim() || initialSession?.user?._id?.trim() || '';
    const requestConfig = buildAuthRequestConfig(options);
    const response = await api.put<{ success: boolean; settings: Record<string, unknown> }>(
      '/auth/settings',
      settings,
      requestConfig
    );
    if (response.data?.settings && typeof response.data.settings === 'object') {
      await updateAuthSessionUser((current) => {
        if (expectedUserId && current._id !== expectedUserId) {
          return current;
        }
        return {
          ...current,
          settings: {
            ...(current.settings ?? {}),
            ...(response.data.settings as NonNullable<User['settings']>),
          },
        };
      }).catch(() => null);
    }
    return response.data;
  },

  /**
   * Subscribe to owner-scoped account deletion notifications so AuthContext clears
   * in-memory state only if the deleted user is still active.
   */
  onAccountDeleted(listener: AccountDeletedListener): () => void {
    accountDeletedListeners.add(listener);
    return () => {
      accountDeletedListeners.delete(listener);
    };
  },

  /**
   * Permanently delete user account & all associated routine data (App Store / Play Store compliance).
   * Cancels only notifications belonging to the account being deleted and reports cleanup status explicitly.
   */
  async deleteAccount(options?: AuthRequestOptions): Promise<DeleteAccountResult> {
    const initialSession = await getAuthSession();
    const deletingUserId =
      initialSession?.userId?.trim() || initialSession?.user?._id?.trim() || '';

    const requestConfig = buildAuthRequestConfig(options);
    await api.delete('/auth/account', requestConfig);

    if (deletingUserId) {
      await Promise.all([
        offlineQueue.clearPendingRoutine(undefined, deletingUserId).catch(() => {}),
        clearUserSensoryPreferences(deletingUserId).catch(() => {}),
        Storage.removeItem(`cached_user_goals_${deletingUserId}`).catch(() => {}),
      ]);
    }

    let notificationCleanupComplete = true;
    let notificationCleanupError: string | undefined;

    if (deletingUserId) {
      try {
        await alarmScheduler.cancelScheduledAlarms({
          ownerId: deletingUserId,
          includeReminders: true,
          throwOnError: true,
        });
      } catch (cleanupErr: unknown) {
        notificationCleanupComplete = false;
        notificationCleanupError =
          cleanupErr instanceof Error ? cleanupErr.message : 'Failed to cancel scheduled notifications.';
        console.error(
          '❌ [AUTH] Account deleted, but notification cleanup failed:',
          cleanupErr
        );
      }
    }

    const latestSession = await getAuthSession();
    const sessionMatchesDeletedUser =
      !deletingUserId || !latestSession || latestSession.userId.trim() === deletingUserId;

    if (sessionMatchesDeletedUser) {
      await authService.clearSession();
      if (deletingUserId) {
        accountDeletedListeners.forEach((listener) => {
          try {
            listener(deletingUserId);
          } catch {
            // Ignore listener failure
          }
        });
      }
    }

    return {
      ...(deletingUserId ? { deletedUserId: deletingUserId } : {}),
      notificationCleanupComplete,
      ...(notificationCleanupError ? { notificationCleanupError } : {}),
    };
  },
};

export interface DeleteAccountResult {
  deletedUserId?: string;
  notificationCleanupComplete: boolean;
  notificationCleanupError?: string;
}
