import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Keys that must be encrypted securely in Keychain / KeyStore
const SECURE_KEYS = new Set([
  'routine_sathy_session_v1',
  'routine_sathy_auth_token_v1',
  'routine_sathy_refresh_token_v1',
]);

function isSecureKey(key: string): boolean {
  return SECURE_KEYS.has(key);
}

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
        if (typeof window !== 'undefined' && window.localStorage) {
          return window.localStorage.getItem(key);
        }
        return await AsyncStorage.getItem(key);
      }

      if (isSecureKey(key)) {
        return await SecureStore.getItemAsync(key);
      }

      // Check AsyncStorage first for general data
      const value = await AsyncStorage.getItem(key);
      if (value !== null) {
        return value;
      }

      // Backward compatibility: If previously written to SecureStore, read and migrate to AsyncStorage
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

      return null;
    } catch {
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    try {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(key, value);
          return;
        }
        await AsyncStorage.setItem(key, value);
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
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(key);
          return;
        }
        await AsyncStorage.removeItem(key);
        return;
      }

      if (isSecureKey(key)) {
        await SecureStore.deleteItemAsync(key);
        return;
      }

      await AsyncStorage.removeItem(key);
      // Clean legacy key from SecureStore if it existed
      await SecureStore.deleteItemAsync(key).catch(() => {});
    } catch {
      // Graceful fallback
    }
  },
};
