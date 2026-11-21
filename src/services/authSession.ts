import { Storage } from '@/utils/storage';
import type { User, AuthResponse } from '@/types/auth';

export const AUTH_SESSION_STORAGE_KEY = 'routine_sathy_session_v1';
export const AUTH_TOKEN_STORAGE_KEY = 'routine_sathy_auth_token_v1';
export const REFRESH_TOKEN_STORAGE_KEY = 'routine_sathy_refresh_token_v1';
export const USER_STORAGE_KEY = 'routine_sathy_auth_user_v1';

const isDev = typeof __DEV__ !== 'undefined' ? Boolean(__DEV__) : process.env.NODE_ENV !== 'production';

export interface StoredSession {
  version: 1;
  userId: string;
  token: string;
  refreshToken?: string;
  user: User;
  updatedAt: number;
}

/**
 * Validates whether an object conforms to the StoredSession schema.
 */
function isValidSession(obj: any): obj is StoredSession {
  return (
    obj !== null &&
    typeof obj === 'object' &&
    obj.version === 1 &&
    typeof obj.userId === 'string' &&
    obj.userId.trim().length > 0 &&
    typeof obj.token === 'string' &&
    obj.token.trim().length > 0 &&
    obj.user !== null &&
    typeof obj.user === 'object' &&
    typeof obj.user._id === 'string' &&
    obj.user._id.trim() === obj.userId.trim() &&
    typeof obj.updatedAt === 'number'
  );
}

/**
 * Attempts to safely migrate legacy separate keys to the authoritative session record.
 * Fails closed if keys are missing, mismatched, or corrupt.
 */
async function migrateLegacySession(): Promise<StoredSession | null> {
  try {
    const [token, refreshToken, rawUser] = await Promise.all([
      Storage.getItem(AUTH_TOKEN_STORAGE_KEY),
      Storage.getItem(REFRESH_TOKEN_STORAGE_KEY),
      Storage.getItem(USER_STORAGE_KEY),
    ]);

    if (!token && !rawUser) {
      return null;
    }

    // If one exists without the other, the legacy state is inconsistent / partial -> fail closed
    if (!token || !rawUser) {
      if (isDev) {
        console.warn('⚠️ [AUTH MIGRATION] Inconsistent partial legacy keys found. Failing closed.');
      }
      await Promise.all([
        Storage.removeItem(AUTH_TOKEN_STORAGE_KEY),
        Storage.removeItem(REFRESH_TOKEN_STORAGE_KEY),
        Storage.removeItem(USER_STORAGE_KEY),
      ]);
      return null;
    }

    let parsedUser: any;
    try {
      parsedUser = JSON.parse(rawUser);
    } catch {
      if (isDev) {
        console.warn('⚠️ [AUTH MIGRATION] Corrupt legacy user JSON. Failing closed.');
      }
      await Promise.all([
        Storage.removeItem(AUTH_TOKEN_STORAGE_KEY),
        Storage.removeItem(REFRESH_TOKEN_STORAGE_KEY),
        Storage.removeItem(USER_STORAGE_KEY),
      ]);
      return null;
    }

    const userId = parsedUser?._id;
    if (!userId || typeof userId !== 'string' || !userId.trim()) {
      if (isDev) {
        console.warn('⚠️ [AUTH MIGRATION] Legacy user missing valid _id. Failing closed.');
      }
      await Promise.all([
        Storage.removeItem(AUTH_TOKEN_STORAGE_KEY),
        Storage.removeItem(REFRESH_TOKEN_STORAGE_KEY),
        Storage.removeItem(USER_STORAGE_KEY),
      ]);
      return null;
    }

    const session: StoredSession = {
      version: 1,
      userId: userId.trim(),
      token: token.trim(),
      refreshToken: refreshToken?.trim() || undefined,
      user: {
        _id: userId.trim(),
        name: parsedUser.name || '',
        email: parsedUser.email || '',
        role: parsedUser.role,
      },
      updatedAt: Date.now(),
    };

    // Atomically write migrated session to the authoritative session key
    await Storage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));

    // Purge legacy separate keys to eliminate competing sources of truth
    await Promise.all([
      Storage.removeItem(AUTH_TOKEN_STORAGE_KEY),
      Storage.removeItem(REFRESH_TOKEN_STORAGE_KEY),
      Storage.removeItem(USER_STORAGE_KEY),
    ]);

    if (isDev) {
      console.log(`✅ [AUTH MIGRATION] Successfully migrated legacy session for user [${session.userId}]`);
    }

    return session;
  } catch (err) {
    if (isDev) {
      console.error('❌ [AUTH MIGRATION] Error migrating legacy session:', err);
    }
    return null;
  }
}

/**
 * Retrieves the current authoritative authenticated session atomically.
 */
export async function getAuthSession(): Promise<StoredSession | null> {
  try {
    const raw = await Storage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (isValidSession(parsed)) {
          return parsed;
        }
        if (isDev) {
          console.warn('⚠️ [AUTH SESSION] Authoritative session record failed validation. Failing closed.');
        }
        await Storage.removeItem(AUTH_SESSION_STORAGE_KEY);
        return null;
      } catch {
        if (isDev) {
          console.warn('⚠️ [AUTH SESSION] Unparseable session JSON. Failing closed.');
        }
        await Storage.removeItem(AUTH_SESSION_STORAGE_KEY);
        return null;
      }
    }

    // Fall back to legacy migration if authoritative key does not exist yet
    return await migrateLegacySession();
  } catch (err) {
    if (isDev) {
      console.error('❌ [AUTH SESSION] Error reading auth session:', err);
    }
    return null;
  }
}

/**
 * Atomically writes a new authenticated session.
 */
export async function setAuthSession(auth: AuthResponse): Promise<StoredSession> {
  if (!auth._id || !auth.token) {
    throw new Error('Cannot save session without user ID and access token');
  }

  const session: StoredSession = {
    version: 1,
    userId: auth._id.trim(),
    token: auth.token.trim(),
    refreshToken: auth.refreshToken?.trim() || undefined,
    user: {
      _id: auth._id.trim(),
      name: auth.name || '',
      email: auth.email || '',
      role: auth.role,
    },
    updatedAt: Date.now(),
  };

  // Atomically write single session record
  await Storage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));

  // Purge legacy keys to prevent competing sources of truth
  await Promise.all([
    Storage.removeItem(AUTH_TOKEN_STORAGE_KEY),
    Storage.removeItem(REFRESH_TOKEN_STORAGE_KEY),
    Storage.removeItem(USER_STORAGE_KEY),
  ]);

  if (isDev) {
    console.log(`💾 [AUTH SESSION] Authoritative session saved for user [${session.userId}] (${session.user.email})`);
  }

  return session;
}

/**
 * Atomically clears the authenticated session and cached user data.
 */
export async function clearAuthSession(): Promise<void> {
  await Promise.all([
    Storage.removeItem(AUTH_SESSION_STORAGE_KEY),
    Storage.removeItem(AUTH_TOKEN_STORAGE_KEY),
    Storage.removeItem(REFRESH_TOKEN_STORAGE_KEY),
    Storage.removeItem(USER_STORAGE_KEY),
    Storage.removeItem('cached_user_goals'),
    Storage.removeItem('cached_user_stats'),
    Storage.removeItem('cached_user_habits'),
    Storage.removeItem('cached_stats_summary'),
    Storage.removeItem('cached_stats_history'),
  ]);

  if (isDev) {
    console.log('🚪 [AUTH SESSION] Session cleared and caches purged');
  }
}

/**
 * Updates the user profile inside the active session atomically.
 */
export async function updateAuthSessionUser(
  updater: (currentUser: User) => User | Promise<User>
): Promise<StoredSession | null> {
  const session = await getAuthSession();
  if (!session) return null;

  const updatedUser = await updater(session.user);
  if (!updatedUser || updatedUser._id !== session.userId) {
    throw new Error('User identity cannot change during profile update');
  }

  session.user = updatedUser;
  session.updatedAt = Date.now();

  await Storage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
  return session;
}

/**
 * Updates access token and optional refresh token for an active session.
 * Bound to expectedUserId and expectedUpdatedAt to prevent overwriting switched sessions.
 */
export async function updateAuthSessionTokens(
  expectedUserId: string,
  expectedUpdatedAt: number,
  newToken: string,
  newRefreshToken?: string
): Promise<boolean> {
  const currentSession = await getAuthSession();
  if (!currentSession) {
    return false;
  }

  // Session swap / account switch guard
  if (
    currentSession.userId !== expectedUserId ||
    currentSession.updatedAt !== expectedUpdatedAt
  ) {
    return false;
  }

  currentSession.token = newToken.trim();
  if (newRefreshToken) {
    currentSession.refreshToken = newRefreshToken.trim();
  }
  currentSession.updatedAt = Date.now();

  await Storage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(currentSession));
  return true;
}
