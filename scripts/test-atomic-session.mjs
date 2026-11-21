// scripts/test-atomic-session.mjs
// Rigorous verification harness executing against the ACTUAL PRODUCTION
// src/services/authSession.ts, src/services/auth.ts, src/services/api.ts,
// and src/utils/offlineQueue.ts modules for Issue F-02 (Atomic Session Storage).

import assert from 'node:assert';
import axios, { AxiosError } from 'axios';
import {
  AUTH_SESSION_STORAGE_KEY,
  AUTH_TOKEN_STORAGE_KEY,
  REFRESH_TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
  getAuthSession,
  setAuthSession,
  clearAuthSession,
  updateAuthSessionTokens,
} from '../src/services/authSession.ts';
import { authService } from '../src/services/auth.ts';
import { api, authEvents } from '../src/services/api.ts';
import { routineService } from '../src/services/routine.ts';
import { offlineQueue, getVerifiedSession } from '../src/utils/offlineQueue.ts';
import { Storage } from './mocks/storage.mjs';

const userA = {
  _id: 'user_a_111',
  name: 'User A',
  email: 'a@example.com',
  role: 'user',
};
const tokenA = 'jwt_token_user_a';
const refreshA = 'refresh_token_user_a';

const userB = {
  _id: 'user_b_222',
  name: 'User B',
  email: 'b@example.com',
  role: 'user',
};
const tokenB = 'jwt_token_user_b';
const refreshB = 'refresh_token_user_b';

async function runAtomicSessionTests() {
  console.log('================================================================');
  console.log('STEP 12F: ATOMIC AUTH SESSION STORAGE VERIFICATION (F-02)');
  console.log('Testing ACTUAL PRODUCTION src/services/authSession.ts, auth.ts, api.ts, offlineQueue.ts');
  console.log('================================================================\n');

  // ----------------------------------------------------
  // Scenario 1: Login User A saves a consistent session atomically
  // ----------------------------------------------------
  console.log('Scenario 1: Login User A saves a consistent session atomically...');
  Storage.clear();

  await authService.saveSession({
    _id: userA._id,
    name: userA.name,
    email: userA.email,
    role: userA.role,
    token: tokenA,
    refreshToken: refreshA,
  });

  const rawSession = await Storage.getItem(AUTH_SESSION_STORAGE_KEY);
  assert(rawSession !== null, 'Authoritative session key must be created');
  const sessionA = JSON.parse(rawSession);
  assert.strictEqual(sessionA.version, 1);
  assert.strictEqual(sessionA.userId, userA._id);
  assert.strictEqual(sessionA.token, tokenA);
  assert.strictEqual(sessionA.refreshToken, refreshA);
  assert.strictEqual(sessionA.user._id, userA._id);
  assert.strictEqual(sessionA.user.email, userA.email);

  // Legacy keys must be purged upon atomic save
  assert.strictEqual(await Storage.getItem(AUTH_TOKEN_STORAGE_KEY), null);
  assert.strictEqual(await Storage.getItem(REFRESH_TOKEN_STORAGE_KEY), null);
  assert.strictEqual(await Storage.getItem(USER_STORAGE_KEY), null);

  // Consumers reading through authService return consistent values
  assert.strictEqual(await authService.getSavedToken(), tokenA);
  assert.strictEqual(await authService.getSavedRefreshToken(), refreshA);
  assert.strictEqual((await authService.getSavedUser())?._id, userA._id);
  console.log('  ✓ PASS: Single authoritative session saved atomically; legacy separate keys purged.');

  // ----------------------------------------------------
  // Scenario 2: Account switch from User A to User B
  // ----------------------------------------------------
  console.log('\nScenario 2: Account switch from User A to User B...');
  await authService.saveSession({
    _id: userB._id,
    name: userB.name,
    email: userB.email,
    role: userB.role,
    token: tokenB,
    refreshToken: refreshB,
  });

  const sessionB = await getAuthSession();
  assert.strictEqual(sessionB.userId, userB._id);
  assert.strictEqual(sessionB.token, tokenB);
  assert.strictEqual(sessionB.refreshToken, refreshB);
  assert.strictEqual(sessionB.user._id, userB._id);
  assert.strictEqual(sessionB.user.email, userB.email);
  console.log('  ✓ PASS: Account switch transitioned all session state atomically to User B.');

  // ----------------------------------------------------
  // Scenario 3: Simulate concurrent read during session transition — No mismatched user/token pair
  // ----------------------------------------------------
  console.log('\nScenario 3: Concurrent read during session transition guarantees consistency...');
  const readers = [];
  const readResults = [];

  // Launch 20 concurrent readers while session is toggling between User A and User B
  for (let i = 0; i < 20; i++) {
    readers.push(
      (async () => {
        const s = await getAuthSession();
        if (s) {
          readResults.push({ userId: s.userId, token: s.token, profileId: s.user._id });
        }
      })()
    );
    if (i === 10) {
      await authService.saveSession({
        _id: userA._id,
        name: userA.name,
        email: userA.email,
        token: tokenA,
      });
    }
  }
  await Promise.all(readers);

  for (const r of readResults) {
    if (r.userId === userA._id) {
      assert.strictEqual(r.token, tokenA, 'User A identity must always pair with Token A');
      assert.strictEqual(r.profileId, userA._id, 'User A profile ID must match userId');
    } else if (r.userId === userB._id) {
      assert.strictEqual(r.token, tokenB, 'User B identity must always pair with Token B');
      assert.strictEqual(r.profileId, userB._id, 'User B profile ID must match userId');
    } else {
      assert.fail(`Unknown user ID observed: ${r.userId}`);
    }
  }
  console.log('  ✓ PASS: Zero mismatched user/token pairs observed across concurrent reads.');

  // ----------------------------------------------------
  // Scenario 4: Concurrent session writes
  // ----------------------------------------------------
  console.log('\nScenario 4: Concurrent session writes maintain schema integrity...');
  await Promise.all([
    authService.saveSession({ _id: userA._id, name: userA.name, email: userA.email, token: tokenA }),
    authService.saveSession({ _id: userB._id, name: userB.name, email: userB.email, token: tokenB }),
  ]);

  const finalSession = await getAuthSession();
  assert(finalSession !== null);
  assert(finalSession.userId === finalSession.user._id);
  if (finalSession.userId === userA._id) {
    assert.strictEqual(finalSession.token, tokenA);
  } else {
    assert.strictEqual(finalSession.token, tokenB);
  }
  console.log('  ✓ PASS: Concurrent writes produce a completely valid, uncorrupted session.');

  // ----------------------------------------------------
  // Scenario 5: Logout during concurrent operation
  // ----------------------------------------------------
  console.log('\nScenario 5: Logout clears authoritative session cleanly...');
  await authService.clearSession();
  assert.strictEqual(await getAuthSession(), null);
  assert.strictEqual(await authService.getSavedToken(), null);
  assert.strictEqual(await authService.getSavedUser(), null);
  assert.strictEqual(await Storage.getItem(AUTH_SESSION_STORAGE_KEY), null);
  console.log('  ✓ PASS: Logout cleanly wiped authoritative session and returned null across all readers.');

  // ----------------------------------------------------
  // Scenario 6: Token refresh account-switch protection (User A refresh completes after User B logs in)
  // ----------------------------------------------------
  console.log('\nScenario 6: User A refresh completes after User B logs in — aborts safely...');
  // User A logs in
  await authService.saveSession({
    _id: userA._id,
    name: userA.name,
    email: userA.email,
    token: tokenA,
    refreshToken: refreshA,
  });
  const initiatingSessionA = await getAuthSession();

  // User B logs in while A's refresh is hypothetically in flight
  await authService.saveSession({
    _id: userB._id,
    name: userB.name,
    email: userB.email,
    token: tokenB,
    refreshToken: refreshB,
  });

  // User A's async refresh completes and attempts to commit
  const updateResult = await updateAuthSessionTokens(
    initiatingSessionA.userId,
    initiatingSessionA.updatedAt,
    'new_token_for_user_a',
    'new_refresh_for_user_a'
  );

  assert.strictEqual(updateResult, false, 'updateAuthSessionTokens must return false on session swap');

  // Verify User B's session was completely protected
  const activeSessionAfterS6 = await getAuthSession();
  assert.strictEqual(activeSessionAfterS6.userId, userB._id);
  assert.strictEqual(activeSessionAfterS6.token, tokenB);
  assert.strictEqual(activeSessionAfterS6.refreshToken, refreshB);
  console.log('  ✓ PASS: Stale refresh for User A rejected; User B session completely untouched.');

  // ----------------------------------------------------
  // Scenario 7: Refresh failure for User A does not log out User B
  // ----------------------------------------------------
  console.log('\nScenario 7: User A refresh failure does not destroy User B session...');
  let sessionExpiredCount = 0;
  const unsubS7 = authEvents.onSessionExpired(() => {
    sessionExpiredCount++;
  });

  // User A is active and initiates request
  await authService.saveSession({
    _id: userA._id,
    name: userA.name,
    email: userA.email,
    token: 'expired_a',
    refreshToken: 'refresh_a',
  });

  const mockAdapterS7 = async (config) => {
    if (config.url?.includes('/auth/refresh')) {
      // Simulate User B logging in while refresh call is in flight!
      await authService.saveSession({
        _id: userB._id,
        name: userB.name,
        email: userB.email,
        token: tokenB,
        refreshToken: refreshB,
      });

      // Backend returns 401: User A's refresh token expired
      const err = new AxiosError('Refresh Expired', 'ERR_BAD_REQUEST', config, null, {
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config,
        data: { message: 'Refresh token expired' },
      });
      throw err;
    }

    const err = new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, {
      status: 401,
      statusText: 'Unauthorized',
      headers: {},
      config,
      data: { message: 'Access token expired' },
    });
    throw err;
  };

  api.defaults.adapter = mockAdapterS7;
  axios.defaults.adapter = mockAdapterS7;

  try {
    await api.get('/routines/today');
  } catch {
    // Expected rejection
  }

  unsubS7();

  // User B's session MUST still be intact!
  const sessionAfterS7 = await getAuthSession();
  assert.strictEqual(sessionAfterS7.userId, userB._id, 'User B must remain logged in');
  assert.strictEqual(sessionAfterS7.token, tokenB);
  assert.strictEqual(sessionExpiredCount, 0, 'emitSessionExpired must NOT fire when session belongs to User B');
  console.log('  ✓ PASS: User A refresh failure did not clear User B session or fire logout event.');

  // ----------------------------------------------------
  // Scenario 8: Offline queue identity verification with atomic session
  // ----------------------------------------------------
  console.log('\nScenario 8: Offline queue getVerifiedSession works with atomic session...');
  await authService.saveSession({
    _id: userA._id,
    name: userA.name,
    email: userA.email,
    token: tokenA,
  });

  const verifiedA = await getVerifiedSession(userA._id);
  assert(verifiedA !== null);
  assert.strictEqual(verifiedA.userId, userA._id);
  assert.strictEqual(verifiedA.token, tokenA);

  // Mismatch expectedUserId
  const verifiedMismatch = await getVerifiedSession(userB._id);
  assert.strictEqual(verifiedMismatch, null, 'Identity mismatch must be rejected');

  console.log('  ✓ PASS: getVerifiedSession correctly verifies identity from atomic session.');

  // ----------------------------------------------------
  // Scenario 9: F-01 token-bound 401 still cannot refresh or replay
  // ----------------------------------------------------
  console.log('\nScenario 9: F-01 token-bound _skipAuthRefresh remains intact with atomic session...');
  let refreshCallsS9 = 0;
  let routineCallsS9 = 0;

  const mockAdapterS9 = async (config) => {
    if (config.url?.includes('/auth/refresh')) {
      refreshCallsS9++;
      return { data: { success: true, token: 'new_token' }, status: 200, statusText: 'OK', headers: {}, config };
    }
    routineCallsS9++;
    const err = new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, {
      status: 401,
      statusText: 'Unauthorized',
      headers: {},
      config,
      data: { message: 'Token invalid' },
    });
    throw err;
  };

  api.defaults.adapter = mockAdapterS9;
  axios.defaults.adapter = mockAdapterS9;

  let caughtErrorS9 = null;
  try {
    await routineService.saveRoutine(
      { date: '2026-11-20', waterIntake: 2 },
      { token: 'explicit_token_user_a' }
    );
  } catch (err) {
    caughtErrorS9 = err;
  }

  assert(caughtErrorS9 !== null);
  assert.strictEqual(refreshCallsS9, 0, 'Zero refresh calls permitted');
  assert.strictEqual(routineCallsS9, 1, 'Zero replays permitted');
  console.log('  ✓ PASS: F-01 token-bound 401 protection intact.');

  // ----------------------------------------------------
  // Scenario 10: Legacy migration with matching credentials
  // ----------------------------------------------------
  console.log('\nScenario 10: Legacy migration with matching credentials succeeds...');
  Storage.clear();

  // Populate legacy separate keys
  const legacyUser = { _id: 'legacy_user_777', name: 'Legacy User', email: 'leg@example.com' };
  await Storage.setItem(AUTH_TOKEN_STORAGE_KEY, 'legacy_jwt_777');
  await Storage.setItem(REFRESH_TOKEN_STORAGE_KEY, 'legacy_refresh_777');
  await Storage.setItem(USER_STORAGE_KEY, JSON.stringify(legacyUser));

  // Verify authoritative key is initially empty
  assert.strictEqual(await Storage.getItem(AUTH_SESSION_STORAGE_KEY), null);

  // Trigger read
  const migratedSession = await getAuthSession();
  assert(migratedSession !== null);
  assert.strictEqual(migratedSession.userId, 'legacy_user_777');
  assert.strictEqual(migratedSession.token, 'legacy_jwt_777');
  assert.strictEqual(migratedSession.refreshToken, 'legacy_refresh_777');
  assert.strictEqual(migratedSession.user._id, 'legacy_user_777');

  // Verify authoritative key is now populated and legacy keys purged
  assert(await Storage.getItem(AUTH_SESSION_STORAGE_KEY) !== null);
  assert.strictEqual(await Storage.getItem(AUTH_TOKEN_STORAGE_KEY), null);
  assert.strictEqual(await Storage.getItem(REFRESH_TOKEN_STORAGE_KEY), null);
  assert.strictEqual(await Storage.getItem(USER_STORAGE_KEY), null);
  console.log('  ✓ PASS: Matching legacy keys migrated cleanly to atomic session and purged.');

  // ----------------------------------------------------
  // Scenario 11: Legacy migration with mismatched/corrupt credentials fails safely
  // ----------------------------------------------------
  console.log('\nScenario 11: Legacy migration fails closed on partial or corrupt keys...');

  // Sub-case A: Token exists, but user is missing
  Storage.clear();
  await Storage.setItem(AUTH_TOKEN_STORAGE_KEY, 'orphan_token');
  assert.strictEqual(await getAuthSession(), null, 'Orphan token must fail closed');
  assert.strictEqual(await Storage.getItem(AUTH_TOKEN_STORAGE_KEY), null, 'Inconsistent key purged');

  // Sub-case B: User exists, but token is missing
  Storage.clear();
  await Storage.setItem(USER_STORAGE_KEY, JSON.stringify(userA));
  assert.strictEqual(await getAuthSession(), null, 'Orphan user must fail closed');
  assert.strictEqual(await Storage.getItem(USER_STORAGE_KEY), null, 'Inconsistent key purged');

  // Sub-case C: Corrupt JSON in user storage
  Storage.clear();
  await Storage.setItem(AUTH_TOKEN_STORAGE_KEY, 'valid_token');
  await Storage.setItem(USER_STORAGE_KEY, '{corrupt_json:;');
  assert.strictEqual(await getAuthSession(), null, 'Corrupt JSON must fail closed');
  assert.strictEqual(await Storage.getItem(AUTH_TOKEN_STORAGE_KEY), null);
  assert.strictEqual(await Storage.getItem(USER_STORAGE_KEY), null);

  // Sub-case D: User missing _id field
  Storage.clear();
  await Storage.setItem(AUTH_TOKEN_STORAGE_KEY, 'valid_token');
  await Storage.setItem(USER_STORAGE_KEY, JSON.stringify({ name: 'No ID' }));
  assert.strictEqual(await getAuthSession(), null, 'User missing _id must fail closed');

  console.log('  ✓ PASS: All corrupt or partial legacy states fail closed safely.');

  // ----------------------------------------------------
  // Scenario 12: Account deletion behavior remains correct
  // ----------------------------------------------------
  console.log('\nScenario 12: Account deletion clears only the deleted user data...');
  Storage.clear();

  // Queue routines for User A and User B
  await authService.saveSession({ _id: userA._id, name: userA.name, email: userA.email, token: tokenA });
  await offlineQueue.queuePendingRoutine({ date: '2026-11-20', waterIntake: 2 }, userA._id);

  await authService.saveSession({ _id: userB._id, name: userB.name, email: userB.email, token: tokenB });
  await offlineQueue.queuePendingRoutine({ date: '2026-11-20', waterIntake: 3 }, userB._id);

  // Log in as User A and delete account
  await authService.saveSession({ _id: userA._id, name: userA.name, email: userA.email, token: tokenA });

  const mockAdapterS12 = async (config) => {
    if (config.url?.includes('/auth/account') && config.method?.toLowerCase() === 'delete') {
      return { data: { success: true }, status: 200, statusText: 'OK', headers: {}, config };
    }
    return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
  };
  api.defaults.adapter = mockAdapterS12;

  await authService.deleteAccount();

  // User A session and queue must be deleted
  assert.strictEqual(await getAuthSession(), null, 'Session must be deleted');
  const queueA = await Storage.getItem(`sathy_offline_pending_routines_v3_${userA._id}`);
  assert.strictEqual(queueA, null, "User A's queue must be deleted");

  // User B queue must remain completely untouched
  const queueB = await Storage.getItem(`sathy_offline_pending_routines_v3_${userB._id}`);
  assert(queueB !== null, "User B's queue must remain intact");

  console.log('  ✓ PASS: Account deletion cleared only deleted user session and offline queue.');

  console.log('\n================================================================');
  console.log('>>> ALL 12 ATOMIC SESSION SCENARIOS PASSED WITH 100% SUCCESS <<<');
  console.log('================================================================\n');
}

runAtomicSessionTests().catch((err) => {
  console.error('\n❌ ATOMIC SESSION TEST FAILED:', err);
  process.exit(1);
});
