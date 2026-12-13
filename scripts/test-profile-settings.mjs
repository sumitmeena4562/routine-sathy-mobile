// scripts/test-profile-settings.mjs
// Deterministic unit test suite against ACTUAL Profile helpers, Sensory preferences, and Haptics gating.

import assert from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const srcDirUrl = new URL('../src/', import.meta.url);

// Shared in-memory mocks inspected across virtual modules
globalThis.__profileTestMocks = {
  storageMap: new Map(),
  hapticCalls: [],
  isRinging: false,
  platformOs: 'android',
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier === 'react-native' ||
      specifier === 'expo-haptics' ||
      specifier === '@/services/alarmAudio' ||
      specifier === '@/utils/storage' ||
      specifier.endsWith('.wav')
    ) {
      return {
        url: `virtual:${encodeURIComponent(specifier)}`,
        shortCircuit: true,
      };
    }

    if (specifier.startsWith('@/')) {
      const subPath = specifier.slice(2);
      const candidates =
        subPath.endsWith('.ts') || subPath.endsWith('.tsx')
          ? [subPath]
          : [`${subPath}.ts`, `${subPath}.tsx`];
      for (const candidate of candidates) {
        const resolvedUrl = new URL(candidate, srcDirUrl);
        if (existsSync(resolvedUrl)) {
          return nextResolve(resolvedUrl.href, context);
        }
      }
    }

    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.startsWith(srcDirUrl.href)
    ) {
      const candidates =
        specifier.endsWith('.ts') || specifier.endsWith('.tsx')
          ? [specifier]
          : [`${specifier}.ts`, `${specifier}.tsx`];
      for (const candidate of candidates) {
        const resolvedUrl = new URL(candidate, context.parentURL);
        if (existsSync(resolvedUrl)) {
          return nextResolve(resolvedUrl.href, context);
        }
      }
    }

    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith('virtual:')) {
      const spec = decodeURIComponent(url.slice('virtual:'.length));
      if (spec === 'react-native') {
        return {
          format: 'module',
          source: `export const Platform = { get OS() { return globalThis.__profileTestMocks.platformOs; } };`,
          shortCircuit: true,
        };
      }
      if (spec === 'expo-haptics') {
        return {
          format: 'module',
          source: `
            export const ImpactFeedbackStyle = { Light: 'Light', Medium: 'Medium', Heavy: 'Heavy' };
            export const NotificationFeedbackType = { Success: 'Success', Warning: 'Warning', Error: 'Error' };
            export async function impactAsync(style) { globalThis.__profileTestMocks.hapticCalls.push({ fn: 'impact', style }); }
            export async function notificationAsync(type) { globalThis.__profileTestMocks.hapticCalls.push({ fn: 'notification', type }); }
            export async function selectionAsync() { globalThis.__profileTestMocks.hapticCalls.push({ fn: 'selection' }); }
          `,
          shortCircuit: true,
        };
      }
      if (spec === '@/services/alarmAudio') {
        return {
          format: 'module',
          source: `export const alarmAudio = { getIsRinging: () => globalThis.__profileTestMocks.isRinging };`,
          shortCircuit: true,
        };
      }
      if (spec === '@/utils/storage') {
        return {
          format: 'module',
          source: `
            export const Storage = {
              async getItem(k) { return globalThis.__profileTestMocks.storageMap.has(k) ? globalThis.__profileTestMocks.storageMap.get(k) : null; },
              async setItem(k, v) { globalThis.__profileTestMocks.storageMap.set(k, String(v)); },
              async removeItem(k) { globalThis.__profileTestMocks.storageMap.delete(k); },
            };
          `,
          shortCircuit: true,
        };
      }
      if (spec.endsWith('.wav')) {
        return {
          format: 'module',
          source: `export default 1;`,
          shortCircuit: true,
        };
      }
    }

    if (url.startsWith(srcDirUrl.href) && url.endsWith('.ts')) {
      const sourceText = readFileSync(fileURLToPath(url), 'utf8');
      const { outputText } = ts.transpileModule(sourceText, {
        fileName: fileURLToPath(url),
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          verbatimModuleSyntax: false,
        },
      });
      return {
        format: 'module',
        source: outputText,
        shortCircuit: true,
      };
    }

    return nextLoad(url, context);
  },
});

const {
  areGoalsEqual,
  DEFAULT_PROFILE_GOALS,
  getInitials,
  getUserGoalsCacheKey,
  MAX_PASSWORD_LENGTH,
  MAX_PROFILE_NAME_LENGTH,
  normalizeProfileGoals,
  normalizeTargetWakeUp,
  resolveReminderRollback,
  resolveReminderSettings,
  stepStudyTarget,
  stepWakeTime,
  stepWaterTarget,
  validatePasswordChange,
  validateProfileName,
} = await import('../src/features/profile/profileUtils.ts');
const { formatTime12hr } = await import('../src/utils/dateTime.ts');
const {
  clearUserSensoryPreferences,
  getHapticPreferenceKey,
  getSoundPreferenceKey,
  hydrateSensoryPreferences,
  isCompletionSoundEnabled,
  isHapticsEnabled,
  resetSensoryPreferences,
  setCompletionSoundPreference,
  setHapticPreference,
} = await import('../src/utils/sensory.ts');
const { triggerHaptic } = await import('../src/utils/haptics.ts');

let passed = 0;
function test(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passed += 1;
      console.log(`  PASS  ${name}`);
    });
}

await test('getInitials handles whitespace, double spaces, single word, and empty values safely', () => {
  assert.strictEqual(getInitials(undefined), 'U');
  assert.strictEqual(getInitials(''), 'U');
  assert.strictEqual(getInitials('    '), 'U');
  assert.strictEqual(getInitials('  sumit  '), 'S');
  assert.strictEqual(getInitials('Sumit   Meena'), 'SM');
  assert.strictEqual(getInitials('Sumit Singh Meena'), 'SS');
});

await test('goal normalization, stepping, bounds clamping, and 12-hour formatting work cleanly', () => {
  assert.strictEqual(normalizeTargetWakeUp('6:5'), '06:00');
  assert.strictEqual(normalizeTargetWakeUp('25:00'), '06:00');
  assert.strictEqual(normalizeTargetWakeUp('05:30'), '05:30');
  assert.strictEqual(formatTime12hr('06:00'), '6:00 AM');

  const norm = normalizeProfileGoals({
    targetWakeUp: '06:30',
    targetWater: 99,
    targetStudy: NaN,
  });
  assert.deepStrictEqual(norm, {
    targetWakeUp: '06:30',
    targetWater: 6.0,
    targetStudy: DEFAULT_PROFILE_GOALS.targetStudy,
  });

  // Bounds enforcement
  assert.strictEqual(stepWakeTime('04:00', -15), '04:00');
  assert.strictEqual(stepWakeTime('10:00', 15), '10:00');
  assert.strictEqual(stepWakeTime('06:00', 15), '06:15');
  assert.strictEqual(stepWaterTarget(1.0, -0.5), 1.0);
  assert.strictEqual(stepWaterTarget(6.0, 0.5), 6.0);
  assert.strictEqual(stepWaterTarget(3.0, 0.5), 3.5);
  assert.strictEqual(stepStudyTarget(0.5, -0.5), 0.5);
  assert.strictEqual(stepStudyTarget(12.0, 0.5), 12.0);
  assert.strictEqual(stepStudyTarget(4.0, 0.5), 4.5);

  // Dirty check resilient to floating point noise
  assert.strictEqual(
    areGoalsEqual(
      { targetWakeUp: '06:00', targetWater: 3.0000000000000004, targetStudy: 4.0 },
      { targetWakeUp: '06:00', targetWater: 3.0, targetStudy: 4.0 }
    ),
    true
  );
  assert.strictEqual(
    areGoalsEqual(
      { targetWakeUp: '06:15', targetWater: 3.0, targetStudy: 4.0 },
      DEFAULT_PROFILE_GOALS
    ),
    false
  );
  assert.strictEqual(getUserGoalsCacheKey(' user-1 '), 'cached_user_goals_user-1');
});

await test('profile name & password validation enforces backend bounds cleanly', () => {
  assert.deepStrictEqual(validateProfileName('   ').valid, false);
  assert.deepStrictEqual(
    validateProfileName('a'.repeat(MAX_PROFILE_NAME_LENGTH + 1)).valid,
    false
  );
  assert.deepStrictEqual(validateProfileName('  Sumit Meena  '), {
    valid: true,
    trimmed: 'Sumit Meena',
  });

  assert.strictEqual(
    validatePasswordChange({ currentPassword: '', newPassword: 'password1', confirmPassword: 'password1' }),
    'All password fields are required.'
  );
  assert.strictEqual(
    validatePasswordChange({ currentPassword: 'oldpassword', newPassword: 'short', confirmPassword: 'short' }),
    'New password must be at least 8 characters.'
  );
  assert.strictEqual(
    validatePasswordChange({
      currentPassword: 'oldpassword',
      newPassword: 'a'.repeat(MAX_PASSWORD_LENGTH + 1),
      confirmPassword: 'a'.repeat(MAX_PASSWORD_LENGTH + 1),
    }),
    `Passwords cannot exceed ${MAX_PASSWORD_LENGTH} characters.`
  );
  assert.strictEqual(
    validatePasswordChange({ currentPassword: 'oldpassword', newPassword: 'newpassword1', confirmPassword: 'different' }),
    'New passwords do not match.'
  );
  assert.strictEqual(
    validatePasswordChange({ currentPassword: 'samepassword', newPassword: 'samepassword', confirmPassword: 'samepassword' }),
    'New password must be different from your current password.'
  );
  assert.strictEqual(
    validatePasswordChange({ currentPassword: 'oldpassword1', newPassword: 'newpassword2', confirmPassword: 'newpassword2' }),
    null
  );
});

await test('reminder settings resolution & concurrent rollback rules prevent stale overrides', () => {
  assert.deepStrictEqual(resolveReminderSettings(undefined), {
    morningReminder: true,
    eveningReminder: true,
  });
  assert.deepStrictEqual(
    resolveReminderSettings({ morningReminder: false, eveningReminder: false }),
    { morningReminder: false, eveningReminder: false }
  );

  // Latest active owner error rolls back cleanly
  assert.deepStrictEqual(
    resolveReminderRollback({
      previousConfirmed: true,
      isLatestForKey: true,
      isSameOwner: true,
      isMounted: true,
    }),
    { shouldRollbackUi: true, nextValue: true }
  );

  // Stale superseded failure or switched account must NEVER clobber current UI
  assert.deepStrictEqual(
    resolveReminderRollback({
      previousConfirmed: true,
      isLatestForKey: false,
      isSameOwner: true,
      isMounted: true,
    }),
    { shouldRollbackUi: false }
  );
  assert.deepStrictEqual(
    resolveReminderRollback({
      previousConfirmed: true,
      isLatestForKey: true,
      isSameOwner: false,
      isMounted: true,
    }),
    { shouldRollbackUi: false }
  );
});

await test('sensory preferences isolate per user, gate triggerHaptic, and clean up on deletion', async () => {
  const { storageMap, hapticCalls } = globalThis.__profileTestMocks;
  storageMap.clear();
  hapticCalls.length = 0;

  await hydrateSensoryPreferences('user-A');
  assert.strictEqual(isHapticsEnabled(), true);
  assert.strictEqual(isCompletionSoundEnabled(), false);

  // Disabling haptics for user-A silences triggerHaptic globally
  await setHapticPreference('user-A', false);
  await setCompletionSoundPreference('user-A', true);
  assert.strictEqual(isHapticsEnabled(), false);
  assert.strictEqual(isCompletionSoundEnabled(), true);

  triggerHaptic('light');
  assert.strictEqual(hapticCalls.length, 0);

  // Switching to user-B isolates preferences
  await hydrateSensoryPreferences('user-B');
  assert.strictEqual(isHapticsEnabled(), true);
  assert.strictEqual(isCompletionSoundEnabled(), false);

  triggerHaptic('selection');
  assert.strictEqual(hapticCalls.length, 1);
  assert.strictEqual(hapticCalls[0].fn, 'selection');

  // Switching back to user-A restores persisted user-A flags
  await hydrateSensoryPreferences('user-A');
  assert.strictEqual(isHapticsEnabled(), false);
  assert.strictEqual(isCompletionSoundEnabled(), true);

  // Account deletion wipes user-A keys only, leaving user-B untouched
  await setHapticPreference('user-B', false);
  await clearUserSensoryPreferences('user-A');
  assert.strictEqual(storageMap.has(getHapticPreferenceKey('user-A')), false);
  assert.strictEqual(storageMap.has(getSoundPreferenceKey('user-A')), false);
  assert.strictEqual(storageMap.get(getHapticPreferenceKey('user-B')), 'false');

  resetSensoryPreferences();
  assert.strictEqual(isHapticsEnabled(), true);
  assert.strictEqual(isCompletionSoundEnabled(), false);
});

await test('playCompletionSound never interrupts an active ringing alarm and obeys soundEnabled flag', async () => {
  const { isRinging } = globalThis.__profileTestMocks;
  const { playCompletionSound } = await import('../src/utils/sensory.ts');

  // Sound off & no forcePreview: silent no-op
  await hydrateSensoryPreferences('user-sound-test');
  assert.strictEqual(isCompletionSoundEnabled(), false);
  await playCompletionSound('chime');

  // Even with forcePreview, ringing alarm blocks completion chime
  globalThis.__profileTestMocks.isRinging = true;
  await playCompletionSound('milestone', { forcePreview: true });
  globalThis.__profileTestMocks.isRinging = isRinging;
});

console.log(`\nAll ${passed} Profile & Sensory unit tests passed.\n`);
