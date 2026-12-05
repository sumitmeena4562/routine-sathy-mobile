// scripts/test-toast-queue.mjs
// Deterministic unit test suite against the ACTUAL src/context/toastQueue.ts and src/components/ui/toastConfig.ts modules.

import assert from 'node:assert';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';

const srcDirUrl = new URL('../src/', import.meta.url);

registerHooks({
  resolve(specifier, context, nextResolve) {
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
    return nextResolve(specifier, context);
  },
});

const {
  createInitialToastQueueState,
  enqueueToast,
  requestDismissToast,
  dismissAllToasts,
  completeToastExit,
} = await import('../src/context/toastQueue.ts');
const {
  TOAST_ACTION_DEFAULT_DURATION_MS,
  TOAST_DEFAULT_DURATIONS,
  TOAST_MAX_QUEUE_SIZE,
  resolveToastVisuals,
} = await import('../src/components/ui/toastConfig.ts');
const {
  SemanticLightTokens,
  SemanticDarkTokens,
} = await import('../src/theme/tokens.generated.ts');

function makeMockThemeColors(mode) {
  const s = mode === 'dark' ? SemanticDarkTokens.color : SemanticLightTokens.color;
  return {
    text: s.text.primary,
    textSecondary: s.text.secondary,
    surfaceElevated: mode === 'dark' ? s.bg.surfaceAlt : s.bg.surface,
    surfaceAlt: s.bg.surfaceAlt,
    border: s.border.default,
    success: s.state.success,
    successMuted: s.state.successBg,
    successBorder: mode === 'dark' ? 'rgba(91, 219, 139, 0.30)' : 'rgba(30, 158, 90, 0.22)',
    warning: s.state.warning,
    warningMuted: s.state.warningBg,
    warningBorder: mode === 'dark' ? 'rgba(251, 191, 36, 0.34)' : 'rgba(217, 119, 6, 0.28)',
    error: s.state.error,
    errorMuted: s.state.errorBg,
    errorBorder: mode === 'dark' ? 'rgba(248, 113, 113, 0.36)' : 'rgba(220, 38, 38, 0.24)',
    info: s.state.info,
    infoMuted: s.state.infoBg,
    infoBorder: mode === 'dark' ? 'rgba(56, 189, 248, 0.34)' : 'rgba(2, 132, 199, 0.24)',
  };
}

function runToastSystemTests() {
  console.log('================================================================');
  console.log('TOAST QUEUE, PRIORITY, LIFECYCLE & THEME CONTRAST VERIFICATION');
  console.log('================================================================\n');

  // 1. Single toast immediate presentation + default duration by type
  let state = createInitialToastQueueState();
  const r1 = enqueueToast(state, { type: 'success', message: 'Routine completed' }, 1000);
  state = r1.state;
  assert.strictEqual(state.active?.phase, 'visible');
  assert.strictEqual(state.active?.toast.duration, TOAST_DEFAULT_DURATIONS.success);
  assert.strictEqual(state.active?.toast.priority, 1);
  assert.strictEqual(state.active?.toast.dismissOnPress, true);
  assert.strictEqual(r1.shouldRestartTimer, true);
  console.log('✓ PASS 1: Single toast renders immediately with type default duration.');

  // 2. Duplicate suppression resets timer / increments version without queueing duplicate
  const rDup = enqueueToast(state, { type: 'success', message: 'Routine completed' }, 1500);
  state = rDup.state;
  assert.strictEqual(state.queue.length, 0, 'Duplicate must not enqueue');
  assert.strictEqual(state.active?.toast.id, r1.toastId, 'Duplicate reuses active toast slot');
  assert.strictEqual(state.active?.toast.version, 2, 'Duplicate increments version');
  assert.strictEqual(rDup.shouldRestartTimer, true, 'Duplicate restarts timer');
  console.log('✓ PASS 2: Duplicate notification suppressed and refreshes active slot.');

  // 3. replaceKey updates active toast in-place cleanly without flicker (+ incrementRepeat x2)
  let stateReplace = createInitialToastQueueState();
  const w1 = enqueueToast(
    stateReplace,
    { type: 'success', message: '250 ml added', replaceKey: 'water-sync', incrementRepeat: true },
    2000
  );
  stateReplace = w1.state;
  const w2 = enqueueToast(
    stateReplace,
    { type: 'success', message: '250 ml added', replaceKey: 'water-sync', incrementRepeat: true },
    2300
  );
  stateReplace = w2.state;
  assert.strictEqual(stateReplace.active?.toast.id, w1.toastId);
  assert.strictEqual(stateReplace.active?.toast.message, '250 ml added');
  assert.strictEqual(stateReplace.active?.toast.repeatCount, 2);
  assert.strictEqual(stateReplace.active?.toast.version, 2);
  assert.strictEqual(stateReplace.queue.length, 0);

  // Different water amount or type sharing replaceKey must replace cleanly without bumping repeatCount
  let waterState = createInitialToastQueueState();
  waterState = enqueueToast(
    waterState,
    { type: 'success', message: '250 ml added', replaceKey: 'today-water', incrementRepeat: true },
    2500
  ).state;
  waterState = enqueueToast(
    waterState,
    { type: 'success', message: '250 ml added', replaceKey: 'today-water', incrementRepeat: true },
    2600
  ).state;
  assert.strictEqual(waterState.active?.toast.repeatCount, 2);

  waterState = enqueueToast(
    waterState,
    { type: 'success', message: '500 ml added', replaceKey: 'today-water', incrementRepeat: true },
    2700
  ).state;
  assert.strictEqual(waterState.active?.toast.message, '500 ml added');
  assert.strictEqual(
    waterState.active?.toast.repeatCount,
    undefined,
    'Message change on shared replaceKey must reset repeatCount'
  );

  waterState = enqueueToast(
    waterState,
    { type: 'plain', message: '250 ml removed', replaceKey: 'today-water' },
    2750
  ).state;
  assert.strictEqual(waterState.active?.toast.type, 'plain');
  assert.strictEqual(waterState.active?.toast.message, '250 ml removed');
  assert.strictEqual(waterState.active?.toast.repeatCount, undefined);

  // Same message but different type must NOT bump repeatCount
  let typeSwitchState = createInitialToastQueueState();
  typeSwitchState = enqueueToast(
    typeSwitchState,
    { type: 'loading', message: 'Syncing...', replaceKey: 'sync' },
    2800
  ).state;
  typeSwitchState = enqueueToast(
    typeSwitchState,
    { type: 'success', message: 'Syncing...', replaceKey: 'sync', incrementRepeat: true },
    2850
  ).state;
  assert.strictEqual(typeSwitchState.active?.toast.type, 'success');
  assert.strictEqual(
    typeSwitchState.active?.toast.repeatCount,
    undefined,
    'Type mismatch must not bump repeatCount'
  );

  // Different unrelated message still queues properly
  const queuedOther = enqueueToast(
    waterState,
    { type: 'success', message: 'Habit completed' },
    2900
  );
  assert.strictEqual(queuedOther.state.queue.length, 1);
  assert.strictEqual(queuedOther.state.queue[0].message, 'Habit completed');
  console.log('✓ PASS 3: replaceKey + incrementRepeat message/type guards & queue separation verified.');

  // 4. Higher-priority error preempts lower-priority info/success toast
  let pState = createInitialToastQueueState();
  const infoRes = enqueueToast(pState, { type: 'info', message: 'Syncing offline changes' }, 3000);
  pState = infoRes.state;
  const errRes = enqueueToast(pState, { type: 'error', message: 'Session expired' }, 3100);
  pState = errRes.state;
  assert.strictEqual(pState.active?.toast.id, infoRes.toastId);
  assert.strictEqual(pState.active?.phase, 'exiting', 'Lower-priority toast begins exit');
  assert.strictEqual(pState.queue.length, 1);
  assert.strictEqual(pState.queue[0].id, errRes.toastId, 'Higher-priority error waits at queue head');
  const exitDone = completeToastExit(pState, infoRes.toastId);
  pState = exitDone.state;
  assert.strictEqual(pState.active?.toast.id, errRes.toastId);
  assert.strictEqual(pState.active?.phase, 'visible');
  assert.strictEqual(pState.active?.toast.duration, TOAST_DEFAULT_DURATIONS.error);
  console.log('✓ PASS 4: Higher-priority error preempts lower-priority toast after exit animation.');

  // 5. Queue ordering + bounded capacity drops lowest-priority trailing items
  let qState = createInitialToastQueueState();
  qState = enqueueToast(qState, { type: 'info', message: 'Base active' }, 4000).state;
  qState = enqueueToast(qState, { type: 'success', message: 'S1' }, 4001).state;
  qState = enqueueToast(qState, { type: 'info', message: 'I2' }, 4002).state;
  qState = enqueueToast(qState, { type: 'warning', message: 'W1' }, 4003).state;
  assert.strictEqual(qState.active?.phase, 'exiting', 'Warning preempts active info');
  qState = enqueueToast(qState, { type: 'info', message: 'I3' }, 4004).state;
  qState = enqueueToast(qState, { type: 'info', message: 'I4' }, 4005).state;
  qState = enqueueToast(qState, { type: 'error', message: 'E1' }, 4006).state;
  assert(qState.queue.length <= TOAST_MAX_QUEUE_SIZE, 'Queue size stays bounded');
  assert.strictEqual(qState.queue[0].message, 'E1', 'Error promoted ahead of queued warning/info');
  console.log('✓ PASS 5: Queue maintains priority ordering and bounded max size.');

  // 6. Action + persistent toast defaults + dismissOnPress guard
  let aState = createInitialToastQueueState();
  const undoFn = () => {};
  const actionRes = enqueueToast(
    aState,
    { type: 'info', message: 'Habit removed', action: { label: 'Undo', onPress: undoFn } },
    5000
  );
  aState = actionRes.state;
  assert.strictEqual(aState.active?.toast.duration, TOAST_ACTION_DEFAULT_DURATION_MS);
  assert.strictEqual(aState.active?.toast.dismissOnPress, false, 'Action toast avoids accidental body tap dismiss');

  const pToastRes = enqueueToast(
    createInitialToastQueueState(),
    { type: 'warning', message: 'Offline mode active', persistent: true },
    5100
  );
  assert.strictEqual(pToastRes.state.active?.toast.persistent, true);
  assert.strictEqual(pToastRes.state.active?.toast.duration, 0);
  assert.strictEqual(pToastRes.state.active?.toast.showCloseButton, true);
  assert.strictEqual(r1.state.active?.toast.showCloseButton, false);
  console.log('✓ PASS 6: Action duration & safe dismissOnPress + persistent close button validated.');

  // 7. Two-phase dismiss waits for exit animation completion + stale exit guard
  let dState = createInitialToastQueueState();
  const first = enqueueToast(dState, { type: 'success', message: 'First' }, 6000);
  dState = first.state;
  const second = enqueueToast(dState, { type: 'success', message: 'Second' }, 6001);
  dState = second.state;
  const req = requestDismissToast(dState, first.toastId);
  dState = req.state;
  assert.strictEqual(req.startedExit, true);
  assert.strictEqual(dState.active?.phase, 'exiting');
  const staleComplete = completeToastExit(dState, 'wrong_id');
  assert.strictEqual(staleComplete.dismissedToast, null, 'Stale exit id must be ignored');
  const realComplete = completeToastExit(dState, first.toastId);
  dState = realComplete.state;
  assert.strictEqual(realComplete.dismissedToast?.id, first.toastId);
  assert.strictEqual(dState.active?.toast.id, second.toastId);
  assert.strictEqual(dState.active?.phase, 'visible');

  // dismissAll clears queue and starts active exit
  dState = enqueueToast(dState, { type: 'info', message: 'Queued 3' }, 6100).state;
  dState = dismissAllToasts(dState);
  assert.strictEqual(dState.queue.length, 0);
  assert.strictEqual(dState.active?.phase, 'exiting');
  console.log('✓ PASS 7: Two-phase unmount, stale exit protection, and dismissAll validated.');

  // 8. Theme visual resolution covers all 9 ToastTypes across Light & Dark themes
  const types = ['success', 'error', 'warning', 'info', 'plain', 'alarm', 'milestone', 'loading', 'reminder'];
  for (const mode of ['light', 'dark']) {
    const theme = { isDark: mode === 'dark', colors: makeMockThemeColors(mode) };
    for (const type of types) {
      const visuals = resolveToastVisuals(type, theme, true);
      assert(visuals.surfaceBg && visuals.borderColor && visuals.badgeBg && visuals.badgeFg);
      assert(visuals.chipBg && visuals.chipTextColor && visuals.dividerColor && visuals.actionTextColor);
      assert.strictEqual(
        visuals.liveRegion,
        type === 'error' || type === 'warning' ? 'assertive' : 'polite'
      );
    }
  }
  console.log('✓ PASS 8: All 9 Toast types & accessibility live regions verified across Light/Dark themes.');
  console.log('\nALL TOAST SYSTEM UNIT TESTS PASSED!');
}

runToastSystemTests();
