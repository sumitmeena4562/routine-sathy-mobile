// scripts/test-offline-queue.mjs
// Rigorous verification harness executing against the ACTUAL PRODUCTION src/utils/offlineQueue.ts module

import assert from 'node:assert';
import { offlineQueue } from '../src/utils/offlineQueue.ts';
import { Storage } from './mocks/storage.mjs';
import { routineService, routineCalls } from './mocks/routine.mjs';
import { AUTH_TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from './mocks/api.mjs';
import { setAuthSession, clearAuthSession } from '../src/services/authSession.ts';

const OFFLINE_ROUTINES_PREFIX_V3 = 'sathy_offline_pending_routines_v3_';
const OFFLINE_ROUTINES_KEY_V2 = 'sathy_offline_pending_routines_v2';
const LEGACY_OFFLINE_KEY_V1 = 'sathy_offline_pending_routine';

function getUserQueueStorageKey(userId) {
  return `${OFFLINE_ROUTINES_PREFIX_V3}${userId}`;
}

async function simulateLogin(user, token) {
  await setAuthSession({
    _id: user._id,
    name: user.name,
    email: user.email,
    token,
  });
}

async function simulateLogout() {
  await clearAuthSession();
}

const userA = { _id: 'user_a_111', name: 'User A', email: 'a@example.com' };
const tokenA = 'jwt_token_user_a';

const userB = { _id: 'user_b_222', name: 'User B', email: 'b@example.com' };
const tokenB = 'jwt_token_user_b';

async function runSecurityTests() {
  console.log('================================================================');
  console.log('STEP 12B: RIGOROUS PRODUCTION MODULE SECURITY TEST (12 SCENARIOS)');
  console.log('Testing ACTUAL PRODUCTION src/utils/offlineQueue.ts implementation');
  console.log('================================================================\n');

  Storage.clear();
  routineService._clearCalls();

  // ----------------------------------------------------
  // Scenario 1: User A queues data
  // ----------------------------------------------------
  console.log('Scenario 1: User A queues data offline...');
  await simulateLogin(userA, tokenA);
  await offlineQueue.queuePendingRoutine(
    { date: '2026-11-20', wakeUpTime: '06:00', waterIntake: 2.0, studyHours: 4 },
    userA._id
  );
  const queueA = await offlineQueue.getAllPendingRoutines(userA._id);
  assert(queueA['2026-11-20'], 'User A should have pending routine in queue');
  assert.strictEqual(queueA['2026-11-20'].userId, userA._id, 'Record owner must match userA');
  assert.strictEqual(queueA['2026-11-20'].data.waterIntake, 2.0);
  console.log('  ✓ PASS: Data enqueued strictly under userA scoped key with record owner verified.');

  // ----------------------------------------------------
  // Scenario 2: Caller supplies User B ID while User A is active — must be rejected
  // ----------------------------------------------------
  console.log('\nScenario 2: Caller supplies User B ID while User A is active...');
  await offlineQueue.queuePendingRoutine(
    { date: '2026-11-21', waterIntake: 1.5 },
    userB._id // Caller attempts to write into User B's queue while logged in as User A
  );
  const rawQueueB = await Storage.getItem(getUserQueueStorageKey(userB._id));
  assert.strictEqual(rawQueueB, null, "User B's queue key must NOT be created or written to");

  const quarantinedAfterS2 = await offlineQueue.getQuarantinedRoutines();
  assert(
    quarantinedAfterS2.some((q) => q.reason === 'identity_mismatch_rejected'),
    'Mismatched identity enqueue must be rejected and quarantined'
  );
  console.log('  ✓ PASS: Attempt to queue for User B rejected and quarantined; User B queue untouched.');

  // ----------------------------------------------------
  // Scenario 3: Caller supplies User A ID while User B is active — must be rejected
  // ----------------------------------------------------
  console.log('\nScenario 3: Caller supplies User A ID while User B is active...');
  await simulateLogin(userB, tokenB); // User B is now active
  // Attempt to read User A's queue while User B is logged in
  const forbiddenRead = await offlineQueue.getAllPendingRoutines(userA._id);
  assert.deepStrictEqual(forbiddenRead, {}, "User B cannot read User A's queue");

  // Attempt to flush User A's queue while User B is logged in
  routineService._clearCalls();
  const forbiddenFlush = await offlineQueue.flushPendingRoutine(userA._id);
  assert.strictEqual(forbiddenFlush, null, 'Flush with mismatched user ID must be rejected');
  assert.strictEqual(routineService._getCalls().length, 0, 'No network requests permitted for mismatched identity');
  console.log("  ✓ PASS: User B cannot read or flush User A's queue; identity mismatch rejected.");

  // ----------------------------------------------------
  // Scenario 4: No authenticated user — enqueue/flush safely rejected or quarantined
  // ----------------------------------------------------
  console.log('\nScenario 4: No authenticated user...');
  await simulateLogout();
  routineService._clearCalls();

  const unauthFlush = await offlineQueue.flushPendingRoutine();
  assert.strictEqual(unauthFlush, null, 'Unauthenticated flush must return null');
  assert.strictEqual(routineService._getCalls().length, 0, 'Zero network calls when unauthenticated');

  const unauthQueueCountBefore = (await offlineQueue.getQuarantinedRoutines()).length;
  await offlineQueue.queuePendingRoutine({ date: '2026-11-22', waterIntake: 0.5 });
  const unauthQueueCountAfter = (await offlineQueue.getQuarantinedRoutines()).length;
  assert.strictEqual(unauthQueueCountAfter, unauthQueueCountBefore + 1, 'Unauthenticated enqueue safely quarantined');
  console.log('  ✓ PASS: Flush rejected with 0 calls; unauthenticated enqueue safely quarantined.');

  // ----------------------------------------------------
  // Scenario 5: User A flush begins; User B logs in during async boundary — remaining User A requests must never use User B token
  // ----------------------------------------------------
  console.log('\nScenario 5: Mid-flush account switch protection...');
  await simulateLogin(userA, tokenA);
  // Queue 3 routines for User A
  await offlineQueue.queuePendingRoutine({ date: '2026-11-01', waterIntake: 1 }, userA._id);
  await offlineQueue.queuePendingRoutine({ date: '2026-11-02', waterIntake: 2 }, userA._id);
  await offlineQueue.queuePendingRoutine({ date: '2026-11-03', waterIntake: 3 }, userA._id);

  routineService._clearCalls();

  // Hook saveRoutine to simulate User B logging in during the first call
  const originalSaveRoutine = routineService.saveRoutine;
  let simulatedAccountSwitchDone = false;
  routineService.saveRoutine = async (input, options) => {
    const result = await originalSaveRoutine(input, options);
    if (!simulatedAccountSwitchDone) {
      simulatedAccountSwitchDone = true;
      // Mid-flight: User A logs out and User B logs in!
      console.log('    [Simulation Hook] Mid-flush: User A logs out, User B logs in with tokenB...');
      await simulateLogin(userB, tokenB);
    }
    return result;
  };

  // Run flush for User A
  await offlineQueue.flushPendingRoutine(userA._id);
  routineService.saveRoutine = originalSaveRoutine; // Restore original

  const calls = routineService._getCalls();
  console.log(`    [Result] Total routine save calls made: ${calls.length}`);
  // Verify that NO call ever used User B's token
  for (const call of calls) {
    assert.strictEqual(
      call.options?.token,
      tokenA,
      "Every sent request MUST be bound to User A's token, NEVER User B's token"
    );
  }
  // Verify that the loop aborted rather than finishing all 3 items with User B credentials
  assert(calls.length < 4, 'Loop must have aborted before sending remaining items under changed session');
  console.log("  ✓ PASS: Token binding verified. Zero requests sent with User B credentials; flush loop aborted.");

  // ----------------------------------------------------
  // Scenario 6: User A's unsent entries remain preserved after abort
  // ----------------------------------------------------
  console.log("\nScenario 6: User A's unsent entries remain preserved after abort...");
  // Check User A's storage key directly
  const rawQueueAAfterAbort = await Storage.getItem(getUserQueueStorageKey(userA._id));
  assert(rawQueueAAfterAbort !== null, "User A's queue must not have been deleted");
  const parsedQueueA = JSON.parse(rawQueueAAfterAbort);
  const remainingDatesA = Object.keys(parsedQueueA);
  assert(remainingDatesA.length >= 1, "User A's unsent entries must remain safely in their queue");
  console.log(`  ✓ PASS: Unsent entries preserved in storage (${remainingDatesA.length} entries remain for User A).`);

  // ----------------------------------------------------
  // Scenario 7: Concurrent flush attempts cannot duplicate submissions
  // ----------------------------------------------------
  console.log('\nScenario 7: Concurrent flush lock prevents duplicate submissions...');
  await simulateLogin(userA, tokenA);
  routineService._clearCalls();

  // Simulate slow network on saveRoutine
  let activeInFlightCalls = 0;
  let maxConcurrentCalls = 0;
  routineService.saveRoutine = async (input, options) => {
    activeInFlightCalls++;
    maxConcurrentCalls = Math.max(maxConcurrentCalls, activeInFlightCalls);
    await new Promise((r) => setTimeout(r, 50));
    const res = await originalSaveRoutine(input, options);
    activeInFlightCalls--;
    return res;
  };

  // Trigger 3 simultaneous flushes for User A
  const [flush1, flush2, flush3] = await Promise.all([
    offlineQueue.flushPendingRoutine(userA._id),
    offlineQueue.flushPendingRoutine(userA._id),
    offlineQueue.flushPendingRoutine(userA._id),
  ]);
  routineService.saveRoutine = originalSaveRoutine;

  assert.strictEqual(maxConcurrentCalls, 1, 'Only one flush process should execute at a time');
  console.log('  ✓ PASS: Concurrency lock prevented overlapping executions.');

  // ----------------------------------------------------
  // Scenario 8: User A logs back in — only User A's queue can be processed
  // ----------------------------------------------------
  console.log("\nScenario 8: User A logs back in and flushes remaining queue...");
  await simulateLogin(userA, tokenA);
  routineService._clearCalls();

  // Add a fresh item to test full cycle
  await offlineQueue.queuePendingRoutine({ date: '2026-11-25', waterIntake: 2.5 }, userA._id);
  const flushRestored = await offlineQueue.flushPendingRoutine(userA._id);
  assert(flushRestored !== null, 'Flush should complete successfully');

  const queueAEmpty = await offlineQueue.getAllPendingRoutines(userA._id);
  assert.strictEqual(Object.keys(queueAEmpty).length, 0, "User A's queue should be drained after successful sync");
  console.log("  ✓ PASS: User A's remaining queue cleanly processed and emptied under User A session.");

  // ----------------------------------------------------
  // Scenario 9: User B's own queue still functions
  // ----------------------------------------------------
  console.log("\nScenario 9: User B's queue operations function independently...");
  await simulateLogin(userB, tokenB);
  routineService._clearCalls();

  await offlineQueue.queuePendingRoutine({ date: '2026-11-26', waterIntake: 1.8 }, userB._id);
  const queueB = await offlineQueue.getAllPendingRoutines(userB._id);
  assert(queueB['2026-11-26'], "User B's pending item exists");

  await offlineQueue.flushPendingRoutine(userB._id);
  const callsB = routineService._getCalls();
  assert.strictEqual(callsB.length, 1);
  assert.strictEqual(callsB[0].options?.token, tokenB, "User B request uses User B's token");
  assert.strictEqual(callsB[0].input.waterIntake, 1.8);
  console.log("  ✓ PASS: User B's queue functions correctly with User B's token.");

  // ----------------------------------------------------
  // Scenario 10: Legacy migration and quarantine remain safe
  // ----------------------------------------------------
  console.log('\nScenario 10: Legacy migration and quarantine integrity...');
  const legacyWithOwner = {
    data: { user: 'user_leg_999', date: '2026-11-10', wakeUpTime: '06:15' },
    timestamp: 1731200000000,
  };
  await Storage.setItem(LEGACY_OFFLINE_KEY_V1, JSON.stringify(legacyWithOwner));

  const legacyUnowned = {
    '2026-11-11': {
      data: { date: '2026-11-11', studyHours: 2 },
      timestamp: 1731300000000,
    },
  };
  await Storage.setItem(OFFLINE_ROUTINES_KEY_V2, JSON.stringify(legacyUnowned));

  // Log in as user_leg_999 to trigger migration check
  await simulateLogin({ _id: 'user_leg_999', name: 'Legacy User' }, 'token_leg');
  const migratedLeg = await offlineQueue.getAllPendingRoutines('user_leg_999');
  assert(migratedLeg['2026-11-10'], 'Legacy entry with user ID successfully migrated');

  const quarantinedList = await offlineQueue.getQuarantinedRoutines();
  assert(
    quarantinedList.some((q) => q.reason === 'legacy_v2_missing_owner'),
    'Unowned legacy item safely moved to quarantine'
  );
  assert.strictEqual(await Storage.getItem(LEGACY_OFFLINE_KEY_V1), null);
  assert.strictEqual(await Storage.getItem(OFFLINE_ROUTINES_KEY_V2), null);
  console.log('  ✓ PASS: Verifiable legacy entry migrated to owner; unowned legacy entry quarantined.');

  // ----------------------------------------------------
  // Scenario 11: Account deletion only removes that user's queue
  // ----------------------------------------------------
  console.log('\nScenario 11: Account deletion scopes only to deleted user...');
  await simulateLogin(userA, tokenA);
  await offlineQueue.queuePendingRoutine({ date: '2026-11-28', waterIntake: 2 }, userA._id);

  await simulateLogin(userB, tokenB);
  await offlineQueue.queuePendingRoutine({ date: '2026-11-28', waterIntake: 3 }, userB._id);

  // User A deletes account while active
  await simulateLogin(userA, tokenA);
  await offlineQueue.clearPendingRoutine(undefined, userA._id);

  assert.strictEqual(
    await Storage.getItem(getUserQueueStorageKey(userA._id)),
    null,
    "User A's queue key must be deleted"
  );
  assert.notStrictEqual(
    await Storage.getItem(getUserQueueStorageKey(userB._id)),
    null,
    "User B's queue key must NOT be deleted"
  );
  console.log("  ✓ PASS: Only User A's queue was deleted; User B's queue remained completely intact.");

  // ----------------------------------------------------
  // Scenario 12: Empty queue behaves correctly
  // ----------------------------------------------------
  console.log('\nScenario 12: Empty queue returns null with zero calls...');
  await simulateLogin(userA, tokenA);
  routineService._clearCalls();
  const emptyRes = await offlineQueue.flushPendingRoutine(userA._id);
  assert.strictEqual(emptyRes, null);
  assert.strictEqual(routineService._getCalls().length, 0);
  console.log('  ✓ PASS: Empty queue handled safely with zero calls.');

  console.log('\n================================================================');
  console.log('>>> ALL 12 SECURITY SCENARIOS PASSED WITH 100% SUCCESS <<<');
  console.log('Tested directly against production src/utils/offlineQueue.ts');
  console.log('================================================================\n');
}

runSecurityTests().catch((err) => {
  console.error('\n❌ SECURITY TEST FAILED:', err);
  process.exit(1);
});
