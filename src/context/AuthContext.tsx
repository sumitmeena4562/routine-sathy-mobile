import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { router } from 'expo-router';
import { authService } from '@/services/auth';
import { authEvents } from '@/services/api';
import { alarmScheduler } from '@/services/alarmScheduler';
import { hydrateSensoryPreferences, resetSensoryPreferences } from '@/utils/sensory';
import {
  AuthResponse,
  LoginCredentials,
  RegisterCredentials,
  User,
  UserSettings,
} from '@/types/auth';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: LoginCredentials) => Promise<AuthResponse>;
  register: (credentials: RegisterCredentials) => Promise<AuthResponse>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
  mergeLocalUserSettings: (settings: Partial<UserSettings>) => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

function areUsersEqual(a: User | null, b: User | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (
    a._id !== b._id ||
    a.name !== b.name ||
    a.email !== b.email ||
    a.role !== b.role
  ) {
    return false;
  }
  try {
    return JSON.stringify(a.settings ?? null) === JSON.stringify(b.settings ?? null);
  } catch {
    return false;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Active session snapshot tracker to prevent background validation from overwriting newer logins or account switches
  const activeSessionRef = useRef<{ userId: string; token: string } | null>(null);
  const userRef = useRef<User | null>(user);

  useLayoutEffect(() => {
    userRef.current = user;
  }, [user]);

  // Initialize session on app startup
  useEffect(() => {
    let isCancelled = false;

    async function initAuth() {
      try {
        const savedSession = await authService.getSession();
        const savedToken = savedSession?.token;
        const savedUser = savedSession?.user;

        if (savedSession && savedToken && savedUser && savedUser._id) {
          const initialUserId = savedUser._id;
          const initialToken = savedToken;

          // 1. Immediately restore local session so UI unblocks in ~15ms without network waiting
          activeSessionRef.current = { userId: initialUserId, token: initialToken };
          void hydrateSensoryPreferences(initialUserId);
          setToken(savedToken);
          setUser(savedUser);
          setIsLoading(false);

          // 2. Asynchronously verify token validity in the background (non-blocking)
          authService
            .getCurrentUser()
            .then((freshUser) => {
              if (isCancelled) return;
              // Guard: Only apply fresh user if the active session still matches the one being verified
              if (
                activeSessionRef.current &&
                activeSessionRef.current.userId === initialUserId &&
                activeSessionRef.current.token === initialToken
              ) {
                setUser((prev) => (areUsersEqual(prev, freshUser) ? prev : freshUser));
              }
            })
            .catch(async (err: any) => {
              if (isCancelled) return;
              // Only handle 401 if the active session still matches the one being verified
              if (
                err?.response?.status === 401 &&
                activeSessionRef.current &&
                activeSessionRef.current.userId === initialUserId &&
                activeSessionRef.current.token === initialToken
              ) {
                activeSessionRef.current = null;
                resetSensoryPreferences();
                await authService.clearSession().catch(() => {});
                setToken(null);
                setUser(null);
                try {
                  router.replace('/welcome');
                } catch {
                  // If router not ready yet, state transition handles it
                }
              }
            });
          return;
        }
      } catch {
        // Storage/session retrieval error -> remain unauthenticated cleanly
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    initAuth();

    return () => {
      isCancelled = true;
    };
  }, []);

  // Listen for session expiration events from API interceptor
  useEffect(() => {
    const unsub = authEvents.onSessionExpired(() => {
      activeSessionRef.current = null;
      resetSensoryPreferences();
      setToken(null);
      setUser(null);
      try {
        router.replace('/welcome');
      } catch {
        // Fallback
      }
    });
    return unsub;
  }, []);

  // Clear in-memory auth state after remote account deletion only if active session still owns deleted ID
  useEffect(() => {
    return authService.onAccountDeleted((deletedUserId) => {
      if (activeSessionRef.current?.userId === deletedUserId) {
        activeSessionRef.current = null;
        resetSensoryPreferences();
        setToken(null);
        setUser(null);
      }
    });
  }, []);

  const login = useCallback(async (credentials: LoginCredentials): Promise<AuthResponse> => {
    const data = await authService.login(credentials);
    activeSessionRef.current = { userId: data._id, token: data.token };
    void hydrateSensoryPreferences(data._id);
    setToken(data.token);
    setUser({
      _id: data._id,
      name: data.name,
      email: data.email,
      role: data.role,
    });
    // Hydrate full profile settings (/auth/me) in background so toggles reflect server state immediately
    authService
      .getCurrentUser()
      .then((freshUser) => {
        if (
          activeSessionRef.current &&
          activeSessionRef.current.userId === data._id &&
          activeSessionRef.current.token === data.token
        ) {
          setUser((prev) => (areUsersEqual(prev, freshUser) ? prev : freshUser));
        }
      })
      .catch(() => {});
    return data;
  }, []);

  const register = useCallback(async (credentials: RegisterCredentials): Promise<AuthResponse> => {
    const data = await authService.register(credentials);
    activeSessionRef.current = { userId: data._id, token: data.token };
    void hydrateSensoryPreferences(data._id);
    setToken(data.token);
    setUser({
      _id: data._id,
      name: data.name,
      email: data.email,
      role: data.role,
    });
    authService
      .getCurrentUser()
      .then((freshUser) => {
        if (
          activeSessionRef.current &&
          activeSessionRef.current.userId === data._id &&
          activeSessionRef.current.token === data.token
        ) {
          setUser((prev) => (areUsersEqual(prev, freshUser) ? prev : freshUser));
        }
      })
      .catch(() => {});
    return data;
  }, []);

  const logout = useCallback(async () => {
    activeSessionRef.current = null;
    resetSensoryPreferences();
    await authService.clearSession();
    await alarmScheduler.cancelScheduledAlarms().catch(() => {});
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async (): Promise<User | null> => {
    try {
      const freshUser = await authService.getCurrentUser();
      setUser((prev) => (areUsersEqual(prev, freshUser) ? prev : freshUser));
      return freshUser;
    } catch (err: any) {
      if (err?.response?.status === 401) {
        await logout();
        return null;
      }
      return userRef.current;
    }
  }, [logout]);

  const mergeLocalUserSettings = useCallback((settings: Partial<UserSettings>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const activeId = activeSessionRef.current?.userId;
      if (activeId && prev._id !== activeId) return prev;
      return {
        ...prev,
        settings: {
          ...(prev.settings ?? {}),
          ...settings,
        },
      };
    });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token && !!user,
        isLoading,
        login,
        register,
        logout,
        refreshUser,
        mergeLocalUserSettings,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
