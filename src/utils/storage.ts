import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Keys that must be encrypted securely in Keychain / KeyStore
const SECURE_KEYS = new Set([
  'routine_sathy_session_v1',
  'routine_sathy_auth_token_v1',
  'routine_sathy_refresh_token_v1',
]);

// Explicit allowlist of legacy non-token keys that older builds may have stored in SecureStore.
// Ordinary and dynamic AsyncStorage keys (e.g. cached_routine_*, *_v3_<uid>) must never probe SecureStore.
const LEGACY_SECURESTORE_KEYS = new Set([
  'routine_sathy_auth_user_v1',
  'circadian_alarm_config_v2',
  'sathy_offline_pending_routine',
  'sathy_offline_pending_routines_v2',
  'cached_user_goals',
  'cached_user_stats',
  'cached_user_habits',
  'cached_stats_summary',
  'cached_stats_history',
  'routine_sathy_onboarding_v1',
  'routine_sathy_theme_preference_v1',
]);

function isSecureKey(key: string): boolean {
  return SECURE_KEYS.has(key);
}

function isLegacySecureKey(key: string): boolean {
  return LEGACY_SECURESTORE_KEYS.has(key);
}

async function getWebItem(key: string): Promise<string | null> {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage.getItem(key);
  }
  return await AsyncStorage.getItem(key);
}

async function setWebItem(key: string, value: string): Promise<void> {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(key, value);
    return;
  }
  await AsyncStorage.setItem(key, value);
}

async function removeWebItem(key: string): Promise<void> {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(key);
    return;
  }
  await AsyncStorage.removeItem(key);
}

async function getGeneralNativeItem(key: string): Promise<string | null> {
  // Check AsyncStorage first for general data
  const value = await AsyncStorage.getItem(key);
  if (value !== null) {
    return value;
  }

  // Backward compatibility: Only probe SecureStore for explicitly known legacy keys
  if (isLegacySecureKey(key)) {
    try {
      const legacyVal = await SecureStore.getItemAsync(key);
      if (legacyVal !== null) {
        await AsyncStorage.setItem(key, legacyVal);
        await SecureStore.deleteItemAsync(key).catch(() => {});
        return legacyVal;
      }
    } catch {
      // Ignore fallback
    }
  }

  return null;
}

async function removeGeneralNativeItem(key: string): Promise<void> {
  await AsyncStorage.removeItem(key);
  // Clean legacy key from SecureStore only for known legacy keys
  if (isLegacySecureKey(key)) {
    await SecureStore.deleteItemAsync(key).catch(() => {});
  }
}

/**
 * Strict storage wrapper for authoritative auth/session keys.
 * Errors propagate so KeyStore/Keychain failures are never mistaken for missing auth or silent writes.
 */
export const StrictSecureStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      return await getWebItem(key);
    }

    if (!isSecureKey(key)) {
      throw new Error(`StrictSecureStorage.getItem called with non-secure key: ${key}`);
    }

    return await SecureStore.getItemAsync(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      await setWebItem(key, value);
      return;
    }

    if (!isSecureKey(key)) {
      throw new Error(`StrictSecureStorage.setItem called with non-secure key: ${key}`);
    }

    await SecureStore.setItemAsync(key, value);
  },

  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      await removeWebItem(key);
      return;
    }

    if (!isSecureKey(key)) {
      throw new Error(`StrictSecureStorage.removeItem called with non-secure key: ${key}`);
    }

    await SecureStore.deleteItemAsync(key);
  },
};

/**
 * Strict AsyncStorage wrapper for critical non-token persistence (e.g. offline queues and migrations)
 * where storage failures must propagate instead of being masked as empty or completed.
 */
export const StrictGeneralStorage = {
  async getItem(key: string): Promise<string | null> {
    if (isSecureKey(key)) {
      throw new Error(`StrictGeneralStorage.getItem called with secure key: ${key}`);
    }
    if (Platform.OS === 'web') {
      return await getWebItem(key);
    }
    return await getGeneralNativeItem(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    if (isSecureKey(key)) {
      throw new Error(`StrictGeneralStorage.setItem called with secure key: ${key}`);
    }
    if (Platform.OS === 'web') {
      await setWebItem(key, value);
      return;
    }
    await AsyncStorage.setItem(key, value);
  },

  async removeItem(key: string): Promise<void> {
    if (isSecureKey(key)) {
      throw new Error(`StrictGeneralStorage.removeItem called with secure key: ${key}`);
    }
    if (Platform.OS === 'web') {
      await removeWebItem(key);
      return;
    }
    await removeGeneralNativeItem(key);
  },
};

/**
 * Cross-platform persistent storage utility.
 * - Sensitive auth tokens use expo-secure-store (Keychain on iOS, EncryptedSharedPreferences on Android).
 * - General data (routines, stats history, preferences, habits) uses AsyncStorage to avoid
 *   SecureStore's 2048-byte limit.
 * - Web falls back to localStorage / AsyncStorage.
 */
export const Storage = {
  async getItem(key: string): Promise<string | null> {
    try {
      if (Platform.OS === 'web') {
        return await getWebItem(key);
      }

      if (isSecureKey(key)) {
        return await SecureStore.getItemAsync(key);
      }

      return await getGeneralNativeItem(key);
    } catch {
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    try {
      if (Platform.OS === 'web') {
        await setWebItem(key, value);
        return;
      }

      if (isSecureKey(key)) {
        await SecureStore.setItemAsync(key, value);
        return;
      }

      await AsyncStorage.setItem(key, value);
    } catch {
      // Graceful fallback if storage fails
    }
  },

  async removeItem(key: string): Promise<void> {
    try {
      if (Platform.OS === 'web') {
        await removeWebItem(key);
        return;
      }

      if (isSecureKey(key)) {
        await SecureStore.deleteItemAsync(key);
        return;
      }

      await removeGeneralNativeItem(key);
    } catch {
      // Graceful fallback
    }
  },
};
