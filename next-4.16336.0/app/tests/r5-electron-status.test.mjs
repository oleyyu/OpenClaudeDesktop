import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createBackgroundTasks } = require('../electron/background-tasks.cjs');
const {
  createAccountOperations,
  perTokenAccount,
  perTokenBillingPatch,
  markPerTokenRateLimits,
} = require('../electron/account-operations.cjs');
const { createCustomizeOperations } = require('../electron/customize-operations.cjs');
const { coreForEngine, coreSupports } = await import('../electron/core-registry.mjs');
const { usageEmptyText } = await import('../electron/usage-model.mjs');
const { serve } = await import('../../harness/packages/acp-bridge/src/server.js');
const { LineTransport } = await import('../../harness/packages/acp-bridge/src/transport.js');

const mainSource = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');

function deferred() {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

function mkTmp(prefix) {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

function makeCoreInfo(info, account) {
  const descriptor = coreForEngine(info?.engine);
  const capabilities = {
    ...(info?.capabilities ?? {}),
    ...(perTokenAccount(account) ? { perTokenBilling: true } : {}),
    ...perTokenBillingPatch(info, account),
  };
  return { id: descriptor.id, name: descriptor.name, engine: info?.engine ?? 'codex', capabilities };
}

// ============================================================================
// LONG-06: background-tasks.cjs null client safety, cache invalidation & leak pruning
// ============================================================================

test('LONG-06: terminate() with null or disconnected client throws formatted connection error instead of TypeError', () => {
  let owner = null;
  const bg = createBackgroundTasks({ getClient: () => owner, getConfig: () => ({ threadIds: ['S'] }) });

  assert.throws(
    () => bg.terminate({ threadId: 'S', processId: 'p1', expected: { connectionId: 'c1', connectionEpoch: 1 } }),
    (err) => !(err instanceof TypeError) && /connection changed/i.test(err.message),
    'null client must hit connectionMatches and throw formatted error',
  );

  owner = { connection: null, approvalSnapshot: () => ({ closed: true }), serverInfo: { engine: 'antigravity' } };
  assert.throws(
    () => bg.terminate({ threadId: 'S', processId: 'p1', expected: { connectionId: 'c1', connectionEpoch: 1 } }),
    (err) => !(err instanceof TypeError) && /Antigravity connection changed/i.test(err.message),
  );
});

test('LONG-06: concurrent slow read + terminate(fresh:true) invalidates inFlight slot, evicts terminated process from known, and blocks stale resurrection', async () => {
  const conn = { approvalConnectionId: 'c1', approvalConnectionEpoch: 1, closed: false };
  const expected = { connectionId: 'c1', connectionEpoch: 1 };
  const slowGate = deferred();
  let liveTerminals = [{ itemId: 'i1', processId: 'p1' }, { itemId: 'i2', processId: 'p2' }];
  let listCalls = 0;
  const termCalls = [];
  const owner = {
    connection: conn,
    approvalSnapshot: () => ({ closed: false }),
    serverInfo: { engine: 'antigravity' },
    request: async (method, params) => {
      if (method === 'thread/list') {
        const call = ++listCalls;
        if (call === 1) await slowGate.promise;
        return { data: [], nextCursor: null };
      }
      if (method === 'thread/backgroundTerminals/list') {
        return { data: liveTerminals.map((entry) => ({ ...entry })), nextCursor: null };
      }
      if (method === 'thread/backgroundTerminals/terminate') {
        termCalls.push(params);
        liveTerminals = liveTerminals.filter((entry) => entry.processId !== params.processId);
        return { terminated: true };
      }
      return {};
    },
  };
  const bg = createBackgroundTasks({ getClient: () => owner, getConfig: () => ({ threadIds: ['S'] }) });

  // 1) Start a slow non-fresh read (populates inFlight['S']).
  const slowRead = bg.read({ threadId: 'S' });
  assert.equal(listCalls, 1);

  // 2) Concurrently terminate p1 (cold known cache -> triggers fresh:true read which clears stale inFlight slot).
  const term1 = await bg.terminate({ threadId: 'S', processId: 'p1', expected });
  assert.deepEqual(term1, { terminated: true });
  assert.deepEqual(termCalls, [{ threadId: 'S', processId: 'p1' }]);

  // 3) While slowRead is STILL pending, a 3rd bg.read() MUST NOT reuse slowRead.
  const thirdRead = bg.read({ threadId: 'S' });
  assert.notEqual(thirdRead, slowRead, 'post-fresh read must not reuse pre-fresh slowRead Promise');
  const thirdResult = await thirdRead;
  assert.deepEqual(thirdResult.terminals.map((t) => t.processId), ['p2']);

  // 4) Immediately retrying terminate(p1) must NOT hit a stale known snapshot or resend terminate RPC.
  await assert.rejects(
    bg.terminate({ threadId: 'S', processId: 'p1', expected }),
    /no longer available/,
  );
  assert.equal(termCalls.length, 1, 'must not send duplicate terminate RPC for already-terminated process');

  // 5) Resolving the stale slowRead afterward must NOT resurrect p1 into known.
  slowGate.resolve();
  await slowRead;
  await assert.rejects(
    bg.terminate({ threadId: 'S', processId: 'p1', expected }),
    /no longer available/,
  );
  assert.equal(termCalls.length, 1, 'late slowRead must not resurrect p1 in known');

  // 6) Non-terminated sibling p2 is still stoppable, and stopping it cleans up the last snapshot entry.
  const term2 = await bg.terminate({ threadId: 'S', processId: 'p2', expected });
  assert.deepEqual(term2, { terminated: true });
  assert.equal(termCalls.length, 2);
  await assert.rejects(
    bg.terminate({ threadId: 'S', processId: 'p2', expected }),
    /no longer available/,
  );
  assert.equal(termCalls.length, 2);
});

test('LONG-06: cache-hit terminate() invalidates concurrent inFlight/reads so pre-terminate read cannot resurrect killed process', async () => {
  const conn = { approvalConnectionId: 'c1', approvalConnectionEpoch: 1, closed: false };
  const expected = { connectionId: 'c1', connectionEpoch: 1 };
  const slowGate = deferred();
  let liveTerminals = [{ itemId: 'i1', processId: 'p1' }];
  let listCount = 0;
  const termCalls = [];
  const owner = {
    connection: conn,
    approvalSnapshot: () => ({ closed: false }),
    request: async (method, params) => {
      if (method === 'thread/list') {
        listCount += 1;
        if (listCount === 2) await slowGate.promise;
        return { data: [], nextCursor: null };
      }
      if (method === 'thread/backgroundTerminals/list') return { data: [...liveTerminals], nextCursor: null };
      if (method === 'thread/backgroundTerminals/terminate') {
        termCalls.push(params);
        liveTerminals = [];
        return { terminated: true };
      }
      return {};
    },
  };
  const bg = createBackgroundTasks({ getClient: () => owner, getConfig: () => ({ threadIds: ['S'] }) });

  // Warm known cache with p1.
  await bg.read({ threadId: 'S' });
  // Start a slow read that will see pre-terminate state or finish after terminate.
  const slowRead = bg.read({ threadId: 'S' });
  // Terminate p1 via cache hit while slowRead is still in flight.
  await bg.terminate({ threadId: 'S', processId: 'p1', expected });
  assert.equal(termCalls.length, 1);

  // Subsequent read must NOT reuse slowRead.
  const afterRead = bg.read({ threadId: 'S' });
  assert.notEqual(afterRead, slowRead);
  assert.deepEqual((await afterRead).terminals, []);

  // Even if slowRead resolves later, it must not restore p1 to known.
  slowGate.resolve();
  await slowRead;
  await assert.rejects(bg.terminate({ threadId: 'S', processId: 'p1', expected }), /no longer available/);
  assert.equal(termCalls.length, 1);
});

test('LONG-06: known/reads/inFlight prune stale owners, closed connections, removed threads, and clear on disconnect', async () => {
  let threadIds = ['S1', 'S2'];
  const makeOwner = (id) => {
    const conn = { approvalConnectionId: id, approvalConnectionEpoch: 1, closed: false };
    const calls = [];
    return {
      connection: conn,
      calls,
      approvalSnapshot: () => ({ closed: conn.closed }),
      request: async (method, params) => {
        calls.push({ method, params });
        if (method === 'thread/list') return { data: [], nextCursor: null };
        if (method === 'thread/backgroundTerminals/list') return { data: [{ itemId: 'i1', processId: 'p1' }], nextCursor: null };
        return { terminated: true };
      },
    };
  };

  const owner1 = makeOwner('c1');
  const owner2 = makeOwner('c2');
  let activeOwner = owner1;
  const bg = createBackgroundTasks({ getClient: () => activeOwner, getConfig: () => ({ threadIds }) });

  // 1) Populate known for S1 and S2 on owner1.
  await bg.read({ threadId: 'S1' });
  await bg.read({ threadId: 'S2' });

  // 2) Switch to owner2 and poll only S2: S1's old (owner1, conn1) entry must be pruned immediately.
  activeOwner = owner2;
  await bg.read({ threadId: 'S2' });

  // Prove S1 is no longer cached for owner1 (even if owner1 is still open): terminate must issue a fresh list RPC.
  owner1.calls.length = 0;
  activeOwner = owner1;
  await bg.terminate({ threadId: 'S1', processId: 'p1', expected: { connectionId: 'c1', connectionEpoch: 1 } });
  assert.ok(
    owner1.calls.some((c) => c.method === 'thread/backgroundTerminals/list'),
    'S1 entry for owner1 was pruned when client switched to owner2',
  );

  // 3) Archive/remove S1 from config.threadIds and poll S2 -> S1 is pruned from known.
  await bg.read({ threadId: 'S1' });
  threadIds = ['S2'];
  await bg.read({ threadId: 'S2' });
  threadIds = ['S1', 'S2'];
  owner1.calls.length = 0;
  await bg.terminate({ threadId: 'S1', processId: 'p1', expected: { connectionId: 'c1', connectionEpoch: 1 } });
  assert.ok(
    owner1.calls.some((c) => c.method === 'thread/backgroundTerminals/list'),
    'removed threadId S1 was pruned from known',
  );

  // 4) observe({ kind: 'connection', connected: false }) clears known even with no follow-up reads.
  await bg.read({ threadId: 'S1' });
  bg.observe({ kind: 'connection', connected: false });
  owner1.calls.length = 0;
  await bg.terminate({ threadId: 'S1', processId: 'p1', expected: { connectionId: 'c1', connectionEpoch: 1 } });
  assert.ok(
    owner1.calls.some((c) => c.method === 'thread/backgroundTerminals/list'),
    'disconnect observe() cleared known entries immediately',
  );

  // Verify main.cjs forwards events to backgroundOperations.observe(e).
  assert.ok(mainSource.includes('backgroundOperations.observe(e);'));
});

// ============================================================================
// XCONTRACT-04: bidirectional live perTokenBilling sync (API key <-> Google OAuth)
// ============================================================================

test('XCONTRACT-04: perTokenBillingPatch updates perTokenBilling in both directions for Antigravity without breaking other cores', () => {
  const oauthAccount = { account: { type: 'chatgpt', email: 'user@example.com', planType: null }, requiresOpenaiAuth: false };
  const apiKeyAccount = { account: { type: 'apiKey' }, requiresOpenaiAuth: false };
  const signedOutAccount = { account: null, requiresOpenaiAuth: true };

  for (const [engine, label] of [['antigravity', 'Antigravity']]) {
    // Direction A: booted with API key (perTokenBilling: true), switched live to Google OAuth.
    const apiBootInfo = { engine, capabilities: { perTokenBilling: true, sideQuestion: true } };
    const afterOauth = makeCoreInfo(apiBootInfo, oauthAccount);
    assert.equal(coreSupports(afterOauth, 'perTokenBilling'), false, `${engine}: API key -> OAuth clears perTokenBilling`);
    assert.equal(usageEmptyText(afterOauth), 'Usage limits are unavailable for this account or connection.');

    // Logging out of API key also clears boot-time perTokenBilling: true on OAuth-capable cores.
    const afterSignOut = makeCoreInfo(apiBootInfo, signedOutAccount);
    assert.equal(coreSupports(afterSignOut, 'perTokenBilling'), false, `${engine}: API key -> signed out clears perTokenBilling`);

    // Direction B: booted with Google OAuth (perTokenBilling: false), switched live to API key.
    const oauthBootInfo = { engine, capabilities: { perTokenBilling: false, sideQuestion: true } };
    const afterApiKey = makeCoreInfo(oauthBootInfo, apiKeyAccount);
    assert.equal(coreSupports(afterApiKey, 'perTokenBilling'), true, `${engine}: OAuth -> API key sets perTokenBilling`);
    assert.equal(usageEmptyText(afterApiKey), `Usage on ${label} is billed per token by your provider; there are no plan usage limits.`);

    // Null account (not read yet / transient logout invalidation) keeps reported capability unchanged.
    assert.deepEqual(perTokenBillingPatch(apiBootInfo, null), {});
    assert.deepEqual(perTokenBillingPatch(oauthBootInfo, null), {});
  }

  // Always-per-token cores (implies.perTokenBilling: true) are never cleared even with a chatgpt account.
  for (const engine of ['deepseek-harness', 'opencode']) {
    const core = makeCoreInfo({ engine, capabilities: { perTokenBilling: true } }, oauthAccount);
    assert.equal(coreSupports(core, 'perTokenBilling'), true, `${engine} stays perTokenBilling:true`);
  }
});

test('XCONTRACT-04: markPerTokenRateLimits tags empty bridge responses for per-token accounts and preserves real buckets or OAuth responses', () => {
  const emptyShell = {
    ordinaryUsageAllowed: null,
    rateLimits: { limitId: null, limitName: null, normalModelSlug: null, primary: null, secondary: null, credits: null, individualLimit: null, spendControlReached: null, planType: null, rateLimitReachedType: null },
    rateLimitsByLimitId: null,
    rateLimitResetCredits: null,
    accountId: null,
    rateLimitUpsell: null,
  };
  const apiKeyAccount = { account: { type: 'apiKey' }, requiresOpenaiAuth: false };
  const oauthAccount = { account: { type: 'chatgpt', email: 'u@example.com' }, requiresOpenaiAuth: false };

  // Empty bridge response + API key -> tagged with codeDesktop.perTokenBilling: true.
  const tagged = markPerTokenRateLimits(emptyShell, apiKeyAccount);
  assert.equal(tagged.codeDesktop?.perTokenBilling, true);
  assert.equal(markPerTokenRateLimits(tagged, apiKeyAccount), tagged, 'idempotent');

  // Empty bridge response + OAuth -> untouched (not per-token).
  const oauthEmpty = markPerTokenRateLimits(emptyShell, oauthAccount);
  assert.equal(oauthEmpty.codeDesktop, undefined);

  // Real quota bucket (e.g. ZCode Coding Plan API key) -> untouched even if account.type === 'apiKey'.
  const realBucket = {
    ...emptyShell,
    rateLimits: { ...emptyShell.rateLimits, limitId: 'zcode', primary: { usedPercent: 25, windowDurationMins: 300, resetsAt: 1_900_000_000 } },
    rateLimitsByLimitId: { zcode: { limitId: 'zcode', primary: { usedPercent: 25, windowDurationMins: 300, resetsAt: 1_900_000_000 } } },
  };
  assert.equal(markPerTokenRateLimits(realBucket, apiKeyAccount), realBucket);
});

test('XCONTRACT-04: account-operations + main.cjs onAccount wiring emits core capability update on perTokenBilling flips without flashing on logout null', async () => {
  // Verify exact wiring in main.cjs.
  assert.ok(mainSource.includes('...perTokenBillingPatch(info, account)'));
  assert.ok(mainSource.includes('if (requester === client) result = markPerTokenRateLimits(result, accountOperations.accountSnapshot());'));
  assert.ok(mainSource.includes("if(nextCore&&prevPerToken!==null&&coreSupports(nextCore,'perTokenBilling')!==prevPerToken)"));
  assert.ok(mainSource.includes("emit({kind:'connection',connected:true,core:nextCore})"));

  // Drive the same onAccount handler shape through real createAccountOperations transitions.
  let currentAccount = { account: { type: 'chatgpt', email: 'u@example.com', planType: null }, requiresOpenaiAuth: false };
  const owner = {
    connection: { closed: false },
    serverInfo: { engine: 'antigravity', capabilities: { perTokenBilling: false } },
    start: async () => {},
    request: async (method) => {
      if (method === 'account/read') return currentAccount;
      if (method === 'account/login/start') {
        currentAccount = { account: { type: 'apiKey' }, requiresOpenaiAuth: false };
        return { type: 'apiKey' };
      }
      if (method === 'account/logout') {
        currentAccount = { account: { type: 'chatgpt', email: 'u@example.com', planType: null }, requiresOpenaiAuth: false };
        return {};
      }
      return {};
    },
  };
  const emitted = [];
  let initial = { connected: true, core: makeCoreInfo(owner.serverInfo, currentAccount), account: currentAccount };
  const ops = createAccountOperations({
    getClient: () => owner,
    openExternal: async () => {},
    onAccount: (account) => {
      const prevPerToken = initial?.core ? coreSupports(initial.core, 'perTokenBilling') : null;
      const nextCore = account && initial && owner.connection && !owner.connection.closed ? makeCoreInfo(owner.serverInfo, account) : null;
      if (initial) initial = { ...initial, account, ...(nextCore ? { core: nextCore } : {}) };
      emitted.push({ kind: 'account-snapshot', account });
      if (nextCore && prevPerToken !== null && coreSupports(nextCore, 'perTokenBilling') !== prevPerToken) {
        emitted.push({ kind: 'connection', connected: true, core: nextCore });
      }
    },
  });

  // 1) Initial refresh with same OAuth state -> no spurious connection event.
  await ops.refresh();
  assert.equal(emitted.filter((e) => e.kind === 'connection').length, 0);

  // 2) Live save API key -> flips perTokenBilling false -> true and pushes updated core.
  await ops.start('apiKey', { apiKey: 'AIzaSyTestKeyForUnitTest12345', codeDesktop: { template: 'gemini-api-key' } });
  const connAfterKey = emitted.filter((e) => e.kind === 'connection');
  assert.equal(connAfterKey.length, 1);
  assert.equal(connAfterKey[0].core.capabilities.perTokenBilling, true);
  assert.equal(initial.core.capabilities.perTokenBilling, true);

  // 3) Logout back to Google OAuth -> transient account=null must NOT flash a connection event; final OAuth flips true -> false once.
  await ops.logout(true);
  const connAfterLogout = emitted.filter((e) => e.kind === 'connection');
  assert.equal(connAfterLogout.length, 2, 'only one flip event on logout, none for transient null');
  assert.equal(connAfterLogout[1].core.capabilities.perTokenBilling, false);
  assert.equal(initial.core.capabilities.perTokenBilling, false);
});

// ============================================================================
// XCONTRACT-07: customize-operations.cjs forwards cwd on bridge mcp / mcp-login / mcp-logout / mcp-remove
// ============================================================================

test('XCONTRACT-07: non-native cores forward validated cwd on mcp, mcp-login, mcp-logout and mcp-remove (explicit or from last threadless mcp list); native Codex never gets cwd on those RPCs', async () => {
  const requests = [];
  let engine = 'antigravity';
  let capabilities = { mcpLogout: true, mcpConfigWrite: true };
  const makeClient = () => ({
    start: async () => {},
    get serverInfo() { return { engine, capabilities }; },
    request: async (method, params) => {
      requests.push({ method, params });
      if (method === 'mcpServerStatus/list') return { data: [{ name: 'projSrv', runtimeStatus: 'connected' }], nextCursor: null };
      if (method === 'mcpServer/oauth/login') return { authorizationUrl: 'https://auth.example.test/mcp' };
      return {};
    },
  });
  let owner = makeClient();
  const allowed = new Set(['/trusted', '/untrusted']);
  const ops = createCustomizeOperations({
    getClient: () => owner,
    getConfig: () => ({ threadIds: ['t1'], archivedThreadIds: [] }),
    knownCwd: (cwd) => { if (!allowed.has(cwd)) throw new Error('Unknown workspace directory.'); return cwd; },
  });

  // 1) Bridge core (Gemini) with threadId: null forwards scopeCwd to mcpServerStatus/list.
  await ops.run({ operation: 'mcp', threadId: null, cwd: '/untrusted' });
  assert.deepEqual(requests.at(-1), {
    method: 'mcpServerStatus/list',
    params: { detail: 'toolsAndAuthOnly', cwd: '/untrusted' },
  });

  await ops.run({ operation: 'mcp', threadId: null, cwd: '/trusted' });
  assert.deepEqual(requests.at(-1), {
    method: 'mcpServerStatus/list',
    params: { detail: 'toolsAndAuthOnly', cwd: '/trusted' },
  });

  // 2) Follow-up mcp-login / mcp-logout / mcp-remove without explicit cwd inherit last threadless listing's cwd
  //    even if a threadful rail mcp list interleaves in between.
  await ops.run({ operation: 'mcp', threadId: 't1', cwd: '/untrusted' });
  await ops.run({ operation: 'mcp-login', name: 'projSrv', threadId: null });
  assert.deepEqual(requests.at(-1), {
    method: 'mcpServer/oauth/login',
    params: { name: 'projSrv', cwd: '/trusted' },
  });

  await ops.run({ operation: 'mcp-logout', name: 'projSrv', threadId: null });
  assert.deepEqual(requests.at(-1), {
    method: 'codeDesktop/mcpServer/logout',
    params: { name: 'projSrv', cwd: '/trusted' },
  });

  await ops.run({ operation: 'mcp-remove', name: 'projSrv', threadId: null });
  assert.deepEqual(requests.at(-2), {
    method: 'config/batchWrite',
    params: {
      edits: [{ keyPath: 'mcp_servers.projSrv', value: null, mergeStrategy: 'replace' }],
      reloadUserConfig: true,
      cwd: '/trusted',
    },
  });

  // 3) Explicit cwd works even without a prior listing, and unknown explicit cwd is rejected.
  await ops.run({ operation: 'mcp-remove', name: 'projSrv', threadId: null, cwd: '/trusted' });
  assert.equal(requests.at(-2).params.cwd, '/trusted');
  await assert.rejects(
    ops.run({ operation: 'mcp-remove', name: 'projSrv', threadId: null, cwd: '/etc' }),
    /Unknown workspace/,
  );

  // Unknown cwd on operation: 'mcp' is dropped (never leaked to bridge).
  await ops.run({ operation: 'mcp', threadId: null, cwd: '/etc' });
  assert.equal('cwd' in requests.at(-1).params, false);

  // 4) Switching client/owner does not leak previous owner's lastMcpCwd.
  await ops.run({ operation: 'mcp', threadId: null, cwd: '/trusted' });
  owner = makeClient();
  await ops.run({ operation: 'mcp-remove', name: 'projSrv', threadId: null });
  assert.equal('cwd' in requests.at(-2).params, false);

  // 5) Native Codex keeps config/read cwd but never sends cwd on mcpServerStatus/list, mcp-login, or config/batchWrite.
  engine = 'codex';
  requests.length = 0;
  await ops.run({ operation: 'mcp', threadId: null, cwd: '/trusted' });
  assert.deepEqual(requests[0], { method: 'config/read', params: { cwd: '/trusted' } });
  assert.deepEqual(requests[1], { method: 'mcpServerStatus/list', params: { detail: 'toolsAndAuthOnly' } });

  await ops.run({ operation: 'mcp-login', name: 'projSrv', threadId: null, cwd: '/trusted' });
  assert.deepEqual(requests.at(-1), { method: 'mcpServer/oauth/login', params: { name: 'projSrv' } });

  await ops.run({ operation: 'mcp-remove', name: 'projSrv', threadId: null, cwd: '/trusted' });
  assert.equal('cwd' in requests.at(-2).params, false);
  assert.equal('threadId' in requests.at(-2).params, false);
});

test('XCONTRACT-05 cross-layer alignment: skill-toggle forwards validated cwd on bridge cores and omits it on native Codex', async () => {
  const requests = [];
  let engine = 'antigravity';
  const owner = {
    start: async () => {},
    get serverInfo() { return { engine, capabilities: { skillToggle: true } }; },
    request: async (method, params) => {
      requests.push({ method, params });
      if (method === 'skills/list') return { data: [{ cwd: '/trusted', skills: [{ name: 'proj', path: '/trusted/.gemini/skills/proj/SKILL.md', scope: 'repo', enabled: true }], errors: [] }] };
      return { effectiveEnabled: params.enabled };
    },
  };
  const ops = createCustomizeOperations({
    getClient: () => owner,
    getConfig: () => ({ threadIds: [], archivedThreadIds: [] }),
    knownCwd: (cwd) => { if (cwd !== '/trusted') throw new Error('Unknown workspace directory.'); return cwd; },
    stat: async () => { throw new Error('ENOENT'); },
  });
  await ops.run({ operation: 'skills', cwd: '/trusted' });
  await ops.run({ operation: 'skill-toggle', path: '/trusted/.gemini/skills/proj/SKILL.md', enabled: false, cwd: '/trusted' });
  assert.deepEqual(requests.at(-1), {
    method: 'skills/config/write',
    params: { path: '/trusted/.gemini/skills/proj/SKILL.md', enabled: false, cwd: '/trusted' },
  });
  await assert.rejects(
    ops.run({ operation: 'skill-toggle', path: '/trusted/.gemini/skills/proj/SKILL.md', enabled: false, cwd: '/etc' }),
    /Unknown workspace/,
  );
  engine = 'codex';
  await ops.run({ operation: 'skill-toggle', path: '/trusted/.gemini/skills/proj/SKILL.md', enabled: true, cwd: '/trusted' });
  assert.deepEqual(requests.at(-1), {
    method: 'skills/config/write',
    params: { path: '/trusted/.gemini/skills/proj/SKILL.md', enabled: true },
  });
});
