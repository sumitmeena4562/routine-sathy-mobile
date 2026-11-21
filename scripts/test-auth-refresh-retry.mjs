// scripts/test-auth-refresh-retry.mjs
// Rigorous verification harness executing against the ACTUAL PRODUCTION
// src/services/api.ts and src/services/routine.ts implementations for Issue F-01.

import assert from 'node:assert';
import axios, { AxiosError } from 'axios';
import {
  api,
  authEvents,
  AUTH_SESSION_STORAGE_KEY,
  AUTH_TOKEN_STORAGE_KEY,
  REFRESH_TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
} from '../src/services/api.ts';
import { routineService } from '../src/services/routine.ts';
import { getAuthSession, setAuthSession, clearAuthSession } from '../src/services/authSession.ts';
import { Storage } from './mocks/storage.mjs';

async function runAuthRefreshRetryTests() {
  console.log('================================================================');
  console.log('STEP 12D: PRODUCTION API & ROUTINE AUTH REFRESH RETRY VERIFICATION (F-01)');
  console.log('Testing ACTUAL PRODUCTION src/services/api.ts & src/services/routine.ts');
  console.log('================================================================\n');

  // ----------------------------------------------------
  // Scenario 1: Offline request with Token A receives 401 -> Zero refresh, zero replay
  // ----------------------------------------------------
  console.log('Scenario 1: Offline request with token A receives 401...');
  Storage.clear();

  const userA = { _id: 'user_a_111', name: 'User A', email: 'a@example.com' };
  const tokenA = 'token_a_original';
  await setAuthSession({
    _id: userA._id,
    name: userA.name,
    email: userA.email,
    token: tokenA,
    refreshToken: 'refresh_a_original',
  });

  let refreshCallsS1 = 0;
  let routineCallsS1 = 0;
  const capturedRequestsS1 = [];

  const mockAdapterS1 = async (config) => {
    if (config.url?.includes('/auth/refresh')) {
      refreshCallsS1++;
      return {
        data: { success: true, token: 'new_refreshed_token' },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    }
    routineCallsS1++;
    capturedRequestsS1.push({
      url: config.url,
      authHeader: config.headers?.Authorization,
      skipRefresh: config._skipAuthRefresh,
    });

    const err = new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, {
      status: 401,
      statusText: 'Unauthorized',
      headers: {},
      config,
      data: { message: 'Token expired or invalid' },
    });
    throw err;
  };

  api.defaults.adapter = mockAdapterS1;
  axios.defaults.adapter = mockAdapterS1;

  let caughtErrorS1 = null;
  try {
    await routineService.saveRoutine(
      { date: '2026-11-20', wakeUpTime: '06:00', waterIntake: 2.0 },
      { token: tokenA }
    );
  } catch (err) {
    caughtErrorS1 = err;
  }

  assert(caughtErrorS1 !== null, 'Request must reject when 401 is received');
  assert.strictEqual(refreshCallsS1, 0, 'Zero refresh attempts permitted for token-bound request');
  assert.strictEqual(routineCallsS1, 1, 'Zero replays permitted for token-bound request');
  assert.strictEqual(capturedRequestsS1.length, 1);
  assert.strictEqual(
    capturedRequestsS1[0].authHeader,
    `Bearer ${tokenA}`,
    'Explicit token must be bound to Authorization header'
  );
  assert.strictEqual(
    capturedRequestsS1[0].skipRefresh,
    true,
    '_skipAuthRefresh flag must be set to true'
  );
  assert.strictEqual(
    (await getAuthSession())?.token,
    tokenA,
    'Session auth token must remain untouched'
  );
  console.log('  ✓ PASS: Token-bound offline request received 401 -> 0 refresh calls, 0 replays, error rejected safely.');

  // ----------------------------------------------------
  // Scenario 2: In-flight account switch: Token A request in-flight, User switches to B, receives 401
  // ----------------------------------------------------
  console.log('\nScenario 2: User switches to B while A\'s request is in-flight...');
  Storage.clear();

  await setAuthSession({
    _id: userA._id,
    name: userA.name,
    email: userA.email,
    token: tokenA,
    refreshToken: 'refresh_a',
  });

  const userB = { _id: 'user_b_222', name: 'User B', email: 'b@example.com' };
  const tokenB = 'token_b_session';
  const refreshB = 'refresh_b_session';

  let refreshCallsS2 = 0;
  let routineCallsS2 = 0;
  const capturedRequestsS2 = [];

  const mockAdapterS2 = async (config) => {
    if (config.url?.includes('/auth/refresh')) {
      refreshCallsS2++;
      return {
        data: { success: true, token: 'hijacked_token_user_b' },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    }
    routineCallsS2++;
    capturedRequestsS2.push({
      url: config.url,
      authHeader: config.headers?.Authorization,
      skipRefresh: config._skipAuthRefresh,
    });

    // SIMULATE IN-FLIGHT SESSION SWAP: User A logs out, User B logs in before response returns!
    await setAuthSession({
      _id: userB._id,
      name: userB.name,
      email: userB.email,
      token: tokenB,
      refreshToken: refreshB,
    });

    const err = new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, {
      status: 401,
      statusText: 'Unauthorized',
      headers: {},
      config,
      data: { message: 'Token expired' },
    });
    throw err;
  };

  api.defaults.adapter = mockAdapterS2;
  axios.defaults.adapter = mockAdapterS2;

  let caughtErrorS2 = null;
  try {
    await routineService.saveRoutine(
      { date: '2026-11-20', wakeUpTime: '06:00', waterIntake: 2.0 },
      { token: tokenA }
    );
  } catch (err) {
    caughtErrorS2 = err;
  }

  assert(caughtErrorS2 !== null, 'Request must reject on 401');
  assert.strictEqual(refreshCallsS2, 0, 'Zero refresh attempts permitted; User B refresh token NEVER accessed');
  assert.strictEqual(routineCallsS2, 1, 'Zero replay attempts permitted; User A request NEVER replayed');
  const sessionAfterS2 = await getAuthSession();
  assert.strictEqual(
    sessionAfterS2?.token,
    tokenB,
    'User B auth token in storage must remain untouched'
  );
  assert.strictEqual(
    sessionAfterS2?.refreshToken,
    refreshB,
    'User B refresh token in storage must remain untouched'
  );
  assert.strictEqual(sessionAfterS2?.user._id, userB._id, 'Active user session remains User B');
  console.log('  ✓ PASS: In-flight account switch prevented cross-account refresh and replay; User B session intact.');

  // ----------------------------------------------------
  // Scenario 3: Ordinary API request receives 401 -> Refresh succeeds and request replays
  // ----------------------------------------------------
  console.log('\nScenario 3: Ordinary API request receives 401 -> refresh and replay succeed...');
  Storage.clear();

  await setAuthSession({
    _id: userA._id,
    name: userA.name,
    email: userA.email,
    token: 'expired_access_token',
    refreshToken: 'valid_refresh_token',
  });

  let refreshCallsS3 = 0;
  let routineCallsS3 = 0;
  const capturedTokensS3 = [];

  const mockAdapterS3 = async (config) => {
    if (config.url?.includes('/auth/refresh')) {
      refreshCallsS3++;
      return {
        data: { success: true, token: 'freshly_refreshed_jwt', refreshToken: 'rotated_refresh_token' },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    }
    routineCallsS3++;
    capturedTokensS3.push(config.headers?.Authorization);

    if (routineCallsS3 === 1) {
      // First attempt fails with 401
      const err = new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, {
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config,
        data: { message: 'Token expired' },
      });
      throw err;
    }

    // Replayed attempt succeeds
    return {
      data: { data: { _id: 'routine_123', date: '2026-11-21' }, message: 'Success' },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    };
  };

  api.defaults.adapter = mockAdapterS3;
  axios.defaults.adapter = mockAdapterS3;

  // Normal request without _skipAuthRefresh
  const resultS3 = await api.get('/routines/today');
  assert.strictEqual(refreshCallsS3, 1, 'Refresh endpoint must be called exactly once');
  assert.strictEqual(routineCallsS3, 2, 'Original request must be replayed once after refresh');
  assert.strictEqual(
    capturedTokensS3[0],
    'Bearer expired_access_token',
    'First request used original token'
  );
  assert.strictEqual(
    capturedTokensS3[1],
    'Bearer freshly_refreshed_jwt',
    'Replayed request used refreshed token'
  );
  const sessionAfterS3 = await getAuthSession();
  assert.strictEqual(
    sessionAfterS3?.token,
    'freshly_refreshed_jwt',
    'New token saved to storage'
  );
  assert.strictEqual(
    sessionAfterS3?.refreshToken,
    'rotated_refresh_token',
    'Rotated refresh token saved to storage'
  );
  assert(resultS3.data !== null, 'Replayed request resolved successfully');
  console.log('  ✓ PASS: Ordinary request successfully refreshed token, updated storage, and replayed with new token.');

  // ----------------------------------------------------
  // Scenario 4: Ordinary API request refresh failure -> Session cleared and event emitted
  // ----------------------------------------------------
  console.log('\nScenario 4: Ordinary API request refresh failure cleans storage and emits event...');
  Storage.clear();

  await setAuthSession({
    _id: userA._id,
    name: userA.name,
    email: userA.email,
    token: 'stale_token',
    refreshToken: 'revoked_refresh_token',
  });

  let sessionExpiredEmitted = false;
  const unsubscribe = authEvents.onSessionExpired(() => {
    sessionExpiredEmitted = true;
  });

  const mockAdapterS4 = async (config) => {
    if (config.url?.includes('/auth/refresh')) {
      const err = new AxiosError('Refresh Revoked', 'ERR_BAD_REQUEST', config, null, {
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config,
        data: { message: 'Refresh token revoked' },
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

  api.defaults.adapter = mockAdapterS4;
  axios.defaults.adapter = mockAdapterS4;

  let caughtErrorS4 = null;
  try {
    await api.get('/routines/today');
  } catch (err) {
    caughtErrorS4 = err;
  }

  unsubscribe();
  assert(caughtErrorS4 !== null, 'Request must reject when refresh fails');
  assert.strictEqual(sessionExpiredEmitted, true, 'authEvents.onSessionExpired must be called');
  assert.strictEqual(
    await getAuthSession(),
    null,
    'Auth session must be cleared from storage'
  );
  console.log('  ✓ PASS: Failed refresh cleanly cleared storage and emitted session expiry.');

  // ----------------------------------------------------
  // Scenario 5: routineService.saveRoutine config option verification
  // ----------------------------------------------------
  console.log('\nScenario 5: routineService.saveRoutine config option and header binding verification...');
  let lastCapturedConfig = null;

  const mockAdapterS5 = async (config) => {
    lastCapturedConfig = config;
    return {
      data: { data: { _id: 'mock_routine', date: '2026-11-21' } },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    };
  };

  api.defaults.adapter = mockAdapterS5;

  // Case A: With token -> _skipAuthRefresh: true, Authorization header bound
  await routineService.saveRoutine(
    { date: '2026-11-21', waterIntake: 2 },
    { token: 'explicit_token_123' }
  );
  assert.strictEqual(lastCapturedConfig._skipAuthRefresh, true);
  assert.strictEqual(lastCapturedConfig.headers.Authorization, 'Bearer explicit_token_123');

  // Case B: Without options -> _skipAuthRefresh: undefined
  await routineService.saveRoutine({ date: '2026-11-21', waterIntake: 2 });
  assert.strictEqual(lastCapturedConfig._skipAuthRefresh, undefined);

  // Case C: Explicit skipAuthRefresh: true without token
  await routineService.saveRoutine(
    { date: '2026-11-21', waterIntake: 2 },
    { skipAuthRefresh: true }
  );
  assert.strictEqual(lastCapturedConfig._skipAuthRefresh, true);

  console.log('  ✓ PASS: routineService.saveRoutine config bindings and default parameters verified.');

  console.log('\n================================================================');
  console.log('>>> ALL F-01 REFRESH RETRY VERIFICATION SCENARIOS PASSED (100%) <<<');
  console.log('Tested directly against production src/services/api.ts & routine.ts');
  console.log('================================================================\n');
}

runAuthRefreshRetryTests().catch((err) => {
  console.error('\n❌ F-01 REFRESH RETRY TEST FAILED:', err);
  process.exit(1);
});
