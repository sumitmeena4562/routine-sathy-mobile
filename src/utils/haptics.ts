import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

import { isHapticsEnabled } from './sensory';

export type HapticFeedbackType =
  | 'light'
  | 'medium'
  | 'heavy'
  | 'selection'
  | 'success'
  | 'warning'
  | 'error';

let lastHapticTimestamp = 0;
// Minimum spacing between successive haptic pulses to prevent motor conflict/stutter
const HAPTIC_COOLDOWN_MS = 180;
const SELECTION_COOLDOWN_MS = 50;

/**
 * Safe, centralized, preference-aware haptic feedback dispatcher.
 * Respects the active user's Tactile Vibration preference across all screens and UI controls.
 */
export function triggerHaptic(type: HapticFeedbackType = 'light'): void {
  if (Platform.OS === 'web' || !isHapticsEnabled()) return;

  const now = Date.now();
  const cooldown = type === 'selection' ? SELECTION_COOLDOWN_MS : HAPTIC_COOLDOWN_MS;
  if (now - lastHapticTimestamp < cooldown) {
    // Drop overlapping vibration call to prevent motor collision
    return;
  }
  lastHapticTimestamp = now;

  try {
    switch (type) {
      case 'warning':
      case 'error':
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        break;
      case 'success':
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        break;
      case 'medium':
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        break;
      case 'heavy':
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
        break;
      case 'selection':
        Haptics.selectionAsync().catch(() => {});
        break;
      case 'light':
      default:
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        break;
    }
  } catch {
    // Fail silently if device does not support haptics
  }
}
