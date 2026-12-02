import { Platform } from 'react-native';
import * as Updates from 'expo-updates';

export type OtaCheckStatus = 'downloaded' | 'up-to-date' | 'unsupported' | 'error';

/**
 * Returns true only in non-dev native builds where expo-updates is active.
 */
export function canCheckOtaUpdates(): boolean {
  return !__DEV__ && Platform.OS !== 'web' && Updates.isEnabled;
}

/**
 * Checks EAS Update for a newer JS bundle and downloads it in the background.
 */
export async function checkAndFetchOtaUpdate(): Promise<OtaCheckStatus> {
  if (!canCheckOtaUpdates()) {
    return 'unsupported';
  }

  try {
    const checkResult = await Updates.checkForUpdateAsync();
    if (!checkResult.isAvailable) {
      return 'up-to-date';
    }

    const fetchResult = await Updates.fetchUpdateAsync();
    return fetchResult.isNew ? 'downloaded' : 'up-to-date';
  } catch {
    return 'error';
  }
}

/**
 * Reloads the JS runtime to apply a downloaded OTA update.
 */
export async function applyOtaUpdate(): Promise<boolean> {
  if (!canCheckOtaUpdates()) {
    return false;
  }

  try {
    await Updates.reloadAsync();
    return true;
  } catch {
    return false;
  }
}
