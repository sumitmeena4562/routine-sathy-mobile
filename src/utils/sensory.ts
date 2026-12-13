import { Platform } from 'react-native';

import { alarmAudio } from '@/services/alarmAudio';
import { Storage } from '@/utils/storage';

const HAPTIC_KEY_PREFIX = 'routine_sathy_haptic_enabled_';
const SOUND_KEY_PREFIX = 'routine_sathy_sound_enabled_';

export interface SensoryPreferences {
  hapticEnabled: boolean;
  soundEnabled: boolean;
}

export type CompletionSoundVariant = 'chime' | 'milestone';

let activeSensoryOwnerId: string | null = null;
let hydrationEpoch = 0;
let hapticEnabledState = true;
let soundEnabledState = false;

let activeChimePlayer: { pause?: () => void; remove?: () => void } | null = null;
let activeWebAudio: HTMLAudioElement | null = null;
let chimeStopTimer: ReturnType<typeof setTimeout> | null = null;
let lastChimeTimestamp = 0;
let chimeSeq = 0;

const CHIME_COOLDOWN_MS = 320;

export function getHapticPreferenceKey(userId: string): string {
  return `${HAPTIC_KEY_PREFIX}${userId.trim()}`;
}

export function getSoundPreferenceKey(userId: string): string {
  return `${SOUND_KEY_PREFIX}${userId.trim()}`;
}

export function isHapticsEnabled(): boolean {
  return hapticEnabledState;
}

export function isCompletionSoundEnabled(): boolean {
  return soundEnabledState;
}

export function getSensoryPreferencesSnapshot(): SensoryPreferences {
  return {
    hapticEnabled: hapticEnabledState,
    soundEnabled: soundEnabledState,
  };
}

/**
 * Resets in-memory sensory flags cleanly when signing out or before another user hydrates.
 */
export function resetSensoryPreferences(): void {
  hydrationEpoch += 1;
  activeSensoryOwnerId = null;
  hapticEnabledState = true;
  soundEnabledState = false;
  void stopCompletionSound();
}

/**
 * Loads user-scoped haptic and completion sound preferences into fast synchronous memory.
 * Rejects stale async completions if the active account changes mid-read.
 */
export async function hydrateSensoryPreferences(
  userId?: string | null
): Promise<SensoryPreferences> {
  const normalizedId = userId?.trim() || '';
  const seq = ++hydrationEpoch;

  if (!normalizedId) {
    activeSensoryOwnerId = null;
    hapticEnabledState = true;
    soundEnabledState = false;
    return getSensoryPreferencesSnapshot();
  }

  // Avoid cross-account flicker by resetting to defaults when switching owner
  if (activeSensoryOwnerId !== normalizedId) {
    activeSensoryOwnerId = normalizedId;
    hapticEnabledState = true;
    soundEnabledState = false;
  }

  try {
    const [storedHaptic, storedSound] = await Promise.all([
      Storage.getItem(getHapticPreferenceKey(normalizedId)),
      Storage.getItem(getSoundPreferenceKey(normalizedId)),
    ]);

    if (seq !== hydrationEpoch || activeSensoryOwnerId !== normalizedId) {
      return getSensoryPreferencesSnapshot();
    }

    hapticEnabledState = storedHaptic === null ? true : storedHaptic === 'true';
    soundEnabledState = storedSound === null ? false : storedSound === 'true';
  } catch {
    // Keep safe defaults on storage read failure
  }

  return getSensoryPreferencesSnapshot();
}

/**
 * Persists haptic preference strictly for the specified owner.
 */
export async function setHapticPreference(
  userId: string,
  enabled: boolean
): Promise<void> {
  const normalizedId = userId.trim();
  if (!normalizedId) return;

  if (activeSensoryOwnerId === normalizedId || activeSensoryOwnerId === null) {
    activeSensoryOwnerId = normalizedId;
    hapticEnabledState = enabled;
  }

  await Storage.setItem(getHapticPreferenceKey(normalizedId), String(enabled)).catch(
    () => {}
  );
}

/**
 * Persists completion sound preference strictly for the specified owner.
 */
export async function setCompletionSoundPreference(
  userId: string,
  enabled: boolean
): Promise<void> {
  const normalizedId = userId.trim();
  if (!normalizedId) return;

  if (activeSensoryOwnerId === normalizedId || activeSensoryOwnerId === null) {
    activeSensoryOwnerId = normalizedId;
    soundEnabledState = enabled;
  }

  if (!enabled) {
    await stopCompletionSound();
  }

  await Storage.setItem(getSoundPreferenceKey(normalizedId), String(enabled)).catch(
    () => {}
  );
}

/**
 * Deletes persisted sensory preferences for a deleted account.
 */
export async function clearUserSensoryPreferences(userId: string): Promise<void> {
  const normalizedId = userId.trim();
  if (!normalizedId) return;

  if (activeSensoryOwnerId === normalizedId) {
    resetSensoryPreferences();
  }

  await Promise.all([
    Storage.removeItem(getHapticPreferenceKey(normalizedId)).catch(() => {}),
    Storage.removeItem(getSoundPreferenceKey(normalizedId)).catch(() => {}),
  ]);
}

function getAudioModule(): any {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-audio');
  } catch {
    return null;
  }
}

function getChimeAssetModule(): any {
  try {
    return require('../../assets/sounds/zen_bowl.wav');
  } catch {
    return null;
  }
}

async function resolveChimeSource(): Promise<string | any> {
  const chimeModule = getChimeAssetModule();
  if (!chimeModule) return null;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Asset } = require('expo-asset');
    const asset = Asset.fromModule(chimeModule);
    if (!asset.downloaded) {
      await asset.downloadAsync();
    }
    return asset.localUri || asset.uri || chimeModule;
  } catch {
    return chimeModule;
  }
}

export async function stopCompletionSound(): Promise<void> {
  chimeSeq += 1;

  if (chimeStopTimer) {
    clearTimeout(chimeStopTimer);
    chimeStopTimer = null;
  }

  if (activeChimePlayer) {
    try {
      activeChimePlayer.pause?.();
      activeChimePlayer.remove?.();
    } catch {
      // Cleanup fallback
    } finally {
      activeChimePlayer = null;
    }
  }

  if (activeWebAudio) {
    try {
      activeWebAudio.pause();
      activeWebAudio.currentTime = 0;
    } catch {
      // Web audio fallback
    } finally {
      activeWebAudio = null;
    }
  }
}

/**
 * Plays a gentle short completion chime when the user enables Completion Sounds.
 * Never interrupts a ringing circadian wake alarm and honors silent/mix rules.
 */
export async function playCompletionSound(
  variant: CompletionSoundVariant = 'chime',
  options?: { forcePreview?: boolean }
): Promise<void> {
  if (!options?.forcePreview && !soundEnabledState) {
    return;
  }
  if (alarmAudio.getIsRinging()) {
    return;
  }

  const now = Date.now();
  if (!options?.forcePreview && now - lastChimeTimestamp < CHIME_COOLDOWN_MS) {
    return;
  }
  lastChimeTimestamp = now;

  await stopCompletionSound();
  const seq = chimeSeq;

  try {
    const resolvedSource = await resolveChimeSource();
    if (!resolvedSource || seq !== chimeSeq || alarmAudio.getIsRinging()) {
      return;
    }

    const durationMs = variant === 'milestone' ? 1450 : 1000;
    const volume = variant === 'milestone' ? 0.38 : 0.25;
    let played = false;

    const audioMod = getAudioModule();
    if (audioMod?.setAudioModeAsync) {
      await audioMod
        .setAudioModeAsync({
          playsInSilentMode: false,
          shouldPlayInBackground: false,
          interruptionMode: 'mixWithOthers',
        })
        .catch(() => {});
    }

    if (seq !== chimeSeq || alarmAudio.getIsRinging()) {
      return;
    }

    if (audioMod?.createAudioPlayer) {
      try {
        const player = audioMod.createAudioPlayer(
          typeof resolvedSource === 'string' ? { uri: resolvedSource } : resolvedSource
        );
        if (player) {
          player.volume = volume;
          player.loop = false;
          player.play();
          activeChimePlayer = player;
          played = true;
        }
      } catch {
        // Fallback to web/noop
      }
    }

    if (!played && Platform.OS === 'web' && typeof Audio !== 'undefined') {
      try {
        const uri = typeof resolvedSource === 'string' ? resolvedSource : resolvedSource?.uri || '';
        if (uri) {
          const webAudio = new Audio(uri);
          webAudio.volume = volume;
          webAudio.play().catch(() => {});
          activeWebAudio = webAudio;
        }
      } catch {
        // Web audio fallback
      }
    }

    chimeStopTimer = setTimeout(() => {
      if (seq === chimeSeq) {
        void stopCompletionSound();
      }
    }, durationMs);
  } catch {
    // Graceful silent fallback
  }
}
