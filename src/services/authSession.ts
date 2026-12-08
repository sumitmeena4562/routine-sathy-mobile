import { Platform } from 'react-native';
import { Storage, StrictSecureStorage } from '@/utils/storage';
import type { User, AuthResponse } from '@/types/auth';

export const AUTH_SESSION_STORAGE_KEY = 'routine_sathy_session_v1';
export const AUTH_TOKEN_STORAGE_KEY = 'routine_sathy_auth_token_v1';
export const REFRESH_TOKEN_STORAGE_KEY = 'routine_sathy_refresh_token_v1';
export const USER_STORAGE_KEY = 'routine_sathy_auth_user_v1';

const isDev = typeof __DEV__ !== 'undefined' ? Boolean(__DEV__) : process.env.NODE_ENV !== 'production';
const useMemoryCache = Platform.OS !== 'web';

export interface StoredSession {
  version: 1;
  userId: string;
  token: string;
  refreshToken?: string;
  user: User;
  updatedAt: number;
}

// Authoritative in-memory session state (native only; web reads browser storage directly):
// - undefined: cache uninitialized or write currently pending
// - null: confirmed unauthenticated or synchronously cleared on logout
// - StoredSession: validated session snapshot
let cachedSession: StoredSession | null | undefined = undefined;
let inFlightLoad: Promise<StoredSession | null> | null = null;
let writeQueue: Promise<void> = Promise.resolve();
let pendingWriteCount = 0;
let sessionEpoch = 0;
let lastIssuedTimestamp = 0;

function nextSessionTimestamp(): number {
  const now = Date.now();
  lastIssuedTimestamp = now > lastIssuedTimestamp ? now : lastIssuedTimestamp + 1;
  return lastIssuedTimestamp;
}

function cloneUser(user: User): User {
  if (!user.settings) {
    return { ...user };
  }
  return {
    ...user,
    settings: { ...user.settings },
  };
}

function cloneSession(session: StoredSession | null): StoredSession | null {
  if (!session) return null;
  return {
    ...session,
    user: cloneUser(session.user),
  };
}

function areSettingsEqual(a?: User['settings'], b?: User['settings']): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const keysA = Object.keys(a) as (keyof NonNullable<User['settings']>)[];
  const keysB = Object.keys(b) as (keyof NonNullable<User['settings']>)[];
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => a[key] === b[key]);
}

function areUsersEqual(a: User, b: User): boolean {
  if (a === b) return true;
  return (
    a._id === b._id &&
    (a.name || '') === (b.name || '') &&
    (a.email || '') === (b.email || '') &&
    a.role === b.role &&
    a.createdAt === b.createdAt &&
    a.updatedAt === b.updatedAt &&
    areSettingsEqual(a.settings, b.settings)
  );
}

/**
 * Serializes all session storage mutations so concurrent token refreshes,
 * user profile updates, logins, and logouts never interleave or clobber writes.
 * A failed operation settles the queue cleanly so later operations continue.
 */
function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
  pendingWriteCount += 1;
  const run = writeQueue.then(task, task);
  writeQueue = run.then(
    () => {
      pendingWriteCount -= 1;
    },
    () => {
      pendingWriteCount -= 1;
    }
  );
  return run;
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
 * Propagates transient SecureStore read/write errors so callers never mistake I/O failure for missing auth.
 */
async function migrateLegacySession(): Promise<StoredSession | null> {
  const [token, refreshToken, rawUser] = await Promise.all([
    StrictSecureStorage.getItem(AUTH_TOKEN_STORAGE_KEY),
    StrictSecureStorage.getItem(REFRESH_TOKEN_STORAGE_KEY),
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
      StrictSecureStorage.removeItem(AUTH_TOKEN_STORAGE_KEY).catch(() => {}),
      StrictSecureStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY).catch(() => {}),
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
      StrictSecureStorage.removeItem(AUTH_TOKEN_STORAGE_KEY).catch(() => {}),
      StrictSecureStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY).catch(() => {}),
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
      StrictSecureStorage.removeItem(AUTH_TOKEN_STORAGE_KEY).catch(() => {}),
      StrictSecureStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY).catch(() => {}),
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
    updatedAt: nextSessionTimestamp(),
  };

  // Atomically write migrated session to the authoritative session key
  await StrictSecureStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));

  // Purge legacy separate keys to eliminate competing sources of truth
  await Promise.all([
    StrictSecureStorage.removeItem(AUTH_TOKEN_STORAGE_KEY).catch(() => {}),
    StrictSecureStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY).catch(() => {}),
    Storage.removeItem(USER_STORAGE_KEY),
  ]);

  if (isDev) {
    console.log(`✅ [AUTH MIGRATION] Successfully migrated legacy session for user [${session.userId}]`);
  }

  return session;
}

async function readAndValidateSessionFromStorage(): Promise<StoredSession | null> {
  const raw = await StrictSecureStorage.getItem(AUTH_SESSION_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (isValidSession(parsed)) {
        return cloneSession(parsed);
      }
      if (isDev) {
        console.warn('⚠️ [AUTH SESSION] Authoritative session record failed validation. Failing closed.');
      }
      await StrictSecureStorage.removeItem(AUTH_SESSION_STORAGE_KEY).catch(() => {});
      return null;
    } catch {
      if (isDev) {
        console.warn('⚠️ [AUTH SESSION] Unparseable session JSON. Failing closed.');
      }
      await StrictSecureStorage.removeItem(AUTH_SESSION_STORAGE_KEY).catch(() => {});
      return null;
    }
  }

  // Fall back to legacy migration if authoritative key does not exist yet
  return await migrateLegacySession();
}

/**
 * Reads the committed session inside an already-serialized `enqueueWrite` task.
 * Must NEVER await `writeQueue` or `getAuthSession()` to avoid re-entrant deadlock.
 */
async function readCommittedSessionLocked(): Promise<StoredSession | null> {
  if (useMemoryCache && cachedSession !== undefined) {
    return cloneSession(cachedSession);
  }
  const loaded = await readAndValidateSessionFromStorage();
  if (useMemoryCache) {
    cachedSession = cloneSession(loaded);
  }
  return cloneSession(loaded);
}

/**
 * Retrieves the current authoritative authenticated session atomically.
 * Uses single-flight initialization and safe in-memory caching on native platforms
 * so concurrent startup checks and API requests avoid redundant SecureStore reads.
 */
export async function getAuthSession(): Promise<StoredSession | null> {
  if (!useMemoryCache) {
    try {
      if (pendingWriteCount > 0) {
        await writeQueue;
      }
      return await readAndValidateSessionFromStorage();
    } catch (err) {
      if (isDev) {
        console.error('❌ [AUTH SESSION] Error reading auth session:', err);
      }
      return null;
    }
  }

  // Synchronous fail-closed fast path for confirmed/pending logout
  if (cachedSession === null) {
    return null;
  }

  // Fast memory hit when initialized and no session write is in flight
  if (cachedSession !== undefined && pendingWriteCount === 0) {
    return cloneSession(cachedSession);
  }

  // Coalesce concurrent initial loads / post-write refreshes into one storage read
  if (!inFlightLoad) {
    const loadEpoch = sessionEpoch;
    let loadPromise: Promise<StoredSession | null> | null = null;
    loadPromise = (async (): Promise<StoredSession | null> => {
      try {
        if (pendingWriteCount > 0) {
          await writeQueue;
        }

        if (loadEpoch !== sessionEpoch) {
          return await getAuthSession();
        }

        if (cachedSession !== undefined) {
          return cloneSession(cachedSession);
        }

        const loaded = await readAndValidateSessionFromStorage();

        if (loadEpoch !== sessionEpoch) {
          return await getAuthSession();
        }

        cachedSession = cloneSession(loaded);
        return cloneSession(loaded);
      } catch (err) {
        if (isDev) {
          console.error('❌ [AUTH SESSION] Error reading auth session:', err);
        }
        // Preserve `cachedSession` as undefined on transient KeyStore failure so later reads retry
        return null;
      } finally {
        if (inFlightLoad === loadPromise) {
          inFlightLoad = null;
        }
      }
    })();
    inFlightLoad = loadPromise;
  }

  const session = await inFlightLoad;
  return cloneSession(session);
}

/**
 * Atomically writes a new authenticated session.
 */
export async function setAuthSession(auth: AuthResponse): Promise<StoredSession> {
  if (!auth._id || !auth.token) {
    throw new Error('Cannot save session without user ID and access token');
  }

  const opEpoch = ++sessionEpoch;
  inFlightLoad = null;
  if (useMemoryCache) {
    cachedSession = undefined;
  }

  return enqueueWrite(async () => {
    if (opEpoch !== sessionEpoch) {
      throw new Error('Session write superseded by a newer authentication update');
    }

    const trimmedId = auth._id.trim();
    const session: StoredSession = {
      version: 1,
      userId: trimmedId,
      token: auth.token.trim(),
      refreshToken: auth.refreshToken?.trim() || undefined,
      user: {
        _id: trimmedId,
        name: auth.name || '',
        email: auth.email || '',
        role: auth.role,
      },
      updatedAt: nextSessionTimestamp(),
    };

    // Atomically write single session record (throws on KeyStore persistence error)
    await StrictSecureStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));

    if (useMemoryCache && opEpoch === sessionEpoch) {
      cachedSession = cloneSession(session);
    }

    // Purge legacy keys to prevent competing sources of truth
    await Promise.all([
      StrictSecureStorage.removeItem(AUTH_TOKEN_STORAGE_KEY).catch(() => {}),
      StrictSecureStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY).catch(() => {}),
      Storage.removeItem(USER_STORAGE_KEY),
    ]);

    if (isDev) {
      console.log(`💾 [AUTH SESSION] Authoritative session saved for user [${session.userId}] (${session.user.email})`);
    }

    return cloneSession(session)!;
  });
}

/**
 * Atomically clears the authenticated session and cached user data.
 */
export async function clearAuthSession(): Promise<void> {
  // Synchronously fail closed in memory so concurrent callers cannot reuse the cleared session
  const opEpoch = ++sessionEpoch;
  inFlightLoad = null;
  if (useMemoryCache) {
    cachedSession = null;
  }

  return enqueueWrite(async () => {
    // Delete authoritative/legacy token keys strictly so KeyStore delete failures are never silent
    await Promise.all([
      StrictSecureStorage.removeItem(AUTH_SESSION_STORAGE_KEY),
      StrictSecureStorage.removeItem(AUTH_TOKEN_STORAGE_KEY),
      StrictSecureStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY),
    ]);

    await Promise.all([
      Storage.removeItem(USER_STORAGE_KEY),
      Storage.removeItem('cached_user_goals'),
      Storage.removeItem('cached_user_stats'),
      Storage.removeItem('cached_user_habits'),
      Storage.removeItem('cached_stats_summary'),
      Storage.removeItem('cached_stats_history'),
    ]);

    if (useMemoryCache && opEpoch === sessionEpoch) {
      cachedSession = null;
    }

    if (isDev) {
      console.log('🚪 [AUTH SESSION] Session cleared and caches purged');
    }
  });
}

/**
 * Updates the user profile inside the active session atomically.
 * Skips redundant SecureStore writes and preserves session token revision (`updatedAt`)
 * so background `/auth/me` or profile updates never cause false conflicts with concurrent 401 refreshes.
 */
export async function updateAuthSessionUser(
  updater: (currentUser: User) => User | Promise<User>
): Promise<StoredSession | null> {
  return enqueueWrite(async () => {
    const startEpoch = sessionEpoch;
    const session = await readCommittedSessionLocked();
    if (!session) return null;

    const updatedUser = await updater(cloneUser(session.user));
    if (!updatedUser || updatedUser._id !== session.userId) {
      throw new Error('User identity cannot change during profile update');
    }

    if (startEpoch !== sessionEpoch) {
      return null;
    }

    if (areUsersEqual(session.user, updatedUser)) {
      if (useMemoryCache) {
        cachedSession = cloneSession(session);
      }
      return cloneSession(session);
    }

    const nextSession: StoredSession = {
      ...session,
      user: cloneUser(updatedUser),
    };

    await StrictSecureStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(nextSession));

    if (useMemoryCache && startEpoch === sessionEpoch) {
      cachedSession = cloneSession(nextSession);
    }

    return cloneSession(nextSession);
  });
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
  return enqueueWrite(async () => {
    const startEpoch = sessionEpoch;
    const currentSession = await readCommittedSessionLocked();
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

    const nextSession: StoredSession = {
      ...currentSession,
      token: newToken.trim(),
      refreshToken: newRefreshToken ? newRefreshToken.trim() : currentSession.refreshToken,
      updatedAt: nextSessionTimestamp(),
    };

    await StrictSecureStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(nextSession));

    if (useMemoryCache && startEpoch === sessionEpoch) {
      cachedSession = cloneSession(nextSession);
    }

    return true;
  });
}
