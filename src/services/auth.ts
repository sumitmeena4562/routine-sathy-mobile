import type {
  AuthResponse,
  LoginCredentials,
  RegisterCredentials,
  User,
} from '@/types/auth';
import { offlineQueue } from '@/utils/offlineQueue';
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
  async updateProfile(params: { name: string }): Promise<User> {
    const response = await api.put<User>('/auth/profile', params);
    if (response.data?._id) {
      await updateAuthSessionUser((current) => ({
        ...current,
        ...response.data,
      }));
    }
    return response.data;
  },

  /**
   * Change user password.
   */
  async changePassword(params: {
    currentPassword: string;
    newPassword: string;
  }): Promise<{ success: boolean; message: string }> {
    const response = await api.put<{ success: boolean; message: string }>(
      '/auth/change-password',
      params
    );
    return response.data;
  },

  /**
   * Update user settings (notifications, reminders).
   */
  async updateSettings(settings: {
    morningReminder?: boolean;
    eveningReminder?: boolean;
  }): Promise<{ success: boolean; settings: Record<string, unknown> }> {
    const response = await api.put<{ success: boolean; settings: Record<string, unknown> }>(
      '/auth/settings',
      settings
    );
    return response.data;
  },

  /**
   * Permanently delete user account & all associated routine data (App Store / Play Store compliance).
   */
  async deleteAccount(): Promise<void> {
    const savedUser = await authService.getSavedUser();
    await api.delete('/auth/account');
    if (savedUser?._id) {
      await offlineQueue.clearPendingRoutine(undefined, savedUser._id).catch(() => {});
    }
    await authService.clearSession();
  },
};
