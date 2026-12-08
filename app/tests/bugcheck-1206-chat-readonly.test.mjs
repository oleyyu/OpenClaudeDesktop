// bugcheck-1206 (0.1 port, lane A): a Chat session stays read-only in main whatever the renderer sent (#1-#3, #38);
// the renderer reads a session's surface from a ref (#1-#3); reconnect keeps init's facts (#6); removing the open
// session over a page keeps the page (#24).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { enforceChatReadOnly, CHAT_READ_ONLY_METHODS } from '../electron/surface-policy.mjs';
import { threadPermissionParams, turnPermissionParams } from '../electron/permission-policy.mjs';

const meta = { chat1: { surface: 'chat' }, cowork1: { surface: 'cowork' }, code1: { surface: 'code' }, old: {} };

test('Code permissions on a Chat thread become read-only (native core: never, no escalation)', () => {
  const resume = { threadId: 'chat1', ...threadPermissionParams({ permission: 'auto', mode: 'code' }) };
  assert.equal(enforceChatReadOnly('thread/resume', resume, { metadata: meta }), true);
  assert.equal(resume.sandbox, 'read-only');
  assert.equal(resume.approvalPolicy, 'never');
  const turn = { threadId: 'chat1', ...turnPermissionParams({ permission: 'bypass', mode: 'code', cwd: '/w' }) };
  enforceChatReadOnly('turn/start', turn, { metadata: meta });
  assert.deepEqual(turn.sandboxPolicy, { type: 'readOnly', networkAccess: false });
  assert.equal(turn.approvalPolicy, 'never');
  const plan = { threadId: 'chat1', ...turnPermissionParams({ permission: 'plan', mode: 'code', cwd: '/w' }) };
  enforceChatReadOnly('turn/start', plan, { metadata: meta });
  assert.equal(plan.collaborationMode.mode, 'default');
});

test('a hinted core gets the chat hint; its approval policy is the renderer\'s', () => {
  const turn = { threadId: 'chat1', ...turnPermissionParams({ permission: 'bypass', mode: 'code', cwd: '/w', hints: true }) };
  enforceChatReadOnly('turn/start', turn, { metadata: meta, hints: true });
  assert.equal(turn.codeDesktop.permissionMode, 'chat');
  assert.deepEqual(turn.sandboxPolicy, { type: 'readOnly', networkAccess: false });
  const live = { threadId: 'chat1', ...turnPermissionParams({ permission: 'acceptEdits', mode: 'code', cwd: '/w', hints: true }) };
  const policy = live.approvalPolicy;
  enforceChatReadOnly('codeDesktop/thread/permissions', live, { metadata: meta, hints: true });
  assert.equal(live.codeDesktop.permissionMode, 'chat');
  assert.equal(live.sandboxPolicy.type, 'readOnly');
  assert.equal(live.approvalPolicy, policy);
});

test('thread/start follows the request surface; a Codex permission profile is dropped', () => {
  const start = { sandbox: 'danger-full-access', approvalPolicy: 'never', permissions: 'custom' };
  assert.equal(enforceChatReadOnly('thread/start', start, { surface: 'chat', metadata: meta }), true);
  assert.equal(start.sandbox, 'read-only');
  assert.equal('permissions' in start, false);
  const bare = {};
  enforceChatReadOnly('thread/start', bare, { surface: 'chat', metadata: meta });
  assert.equal(bare.approvalPolicy, 'never', 'main would otherwise default it to on-request');
  const hinted = {};
  enforceChatReadOnly('thread/start', hinted, { surface: 'chat', metadata: meta, hints: true });
  assert.equal(hinted.approvalPolicy, undefined);
});

test('Code, Cowork, unknown threads and other methods are untouched', () => {
  for (const [method, params, options] of [
    ['thread/resume', { threadId: 'code1', sandbox: 'workspace-write', approvalPolicy: 'on-request' }, {}],
    ['thread/resume', { threadId: 'cowork1', sandbox: 'workspace-write', approvalPolicy: 'on-request' }, {}],
    ['turn/start', { threadId: 'old', sandboxPolicy: { type: 'workspaceWrite' } }, {}],
    ['thread/start', { sandbox: 'workspace-write' }, { surface: 'code' }],
    ['thread/start', { sandbox: 'workspace-write' }, { surface: null }],
    ['thread/fork', { threadId: 'chat1', sandbox: 'workspace-write' }, {}],
  ]) {
    const before = structuredClone(params);
    assert.equal(enforceChatReadOnly(method, params, { metadata: meta, ...options }), false, method);
    assert.deepEqual(params, before);
  }
  assert.deepEqual([...CHAT_READ_ONLY_METHODS], ['thread/start', 'thread/resume', 'turn/start', 'codeDesktop/thread/permissions']);
});

const mainCjs = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
const mainJsx = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');

test('main.cjs runs the guard in requestRpc, after the decorators and before approvals', () => {
  const guard = mainCjs.indexOf('.enforceChatReadOnly(p.method, params, { surface: requestedSurface, metadata: config.sessionMetadata, hints: client.serverInfo?.capabilities?.permissionHints === true })');
  assert.ok(guard > 0);
  assert.ok(guard > mainCjs.indexOf('instructionsService.decorate(p.method, params);'));
  assert.ok(guard < mainCjs.indexOf('params.approvalPolicy = params.approvalPolicy || "on-request";'));
});

test('reconnect answers init\'s facts and the renderer merges them (#6)', () => {
  const reconnect = mainCjs.slice(mainCjs.indexOf('case "reconnect": {'), mainCjs.indexOf('case "bypass-carry-clear"'));
  for (const key of ['coworkEnabled: COWORK_ENABLED', 'auth: accountOperations.snapshot()', 'sessionOperations: sessionOperations.snapshot()', 'workflowEnv: workflowEnvFacts()', 'threadUsage:'])
    assert.ok(reconnect.includes(key), key);
  assert.match(mainJsx, /const b = await call\("reconnect"[\s\S]{0,600}setBoot\(\(value\) => \(\{ \.\.\.value, \.\.\.b \}\)\);/);
});

test('openSession and ensureResumed read the surface from the metadata ref (#1-#3)', () => {
  assert.match(mainJsx, /\[sessionMetadata, setSessionMetadataState\] = useState\(\{\}\)/);
  assert.match(mainJsx, /sessionMetadataRef\.current = typeof next === "function" \? next\(sessionMetadataRef\.current\) : next;/);
  assert.ok(mainJsx.includes('const targetSurface = id ? sessionSurface(id, sessionMetadataRef.current) : surface ?? previousSurface;'));
  assert.ok(mainJsx.includes('mode: sessionSurface(id, sessionMetadataRef.current), ...permissionHints()'));
  assert.ok(!/sessionSurface\(id, sessionMetadata\)/.test(mainJsx));
});

test('removing the open session over a page keeps the page (#24)', () => {
  assert.match(mainJsx, /function leaveRemovedSession\(\) \{\s*if \(sectionRef\.current !== "new"\) void \(openSessionRef\.current \?\? openSession\)\(null\);\s*else \(navigateRef\.current \?\? navigate\)\(null\);/);
  assert.ok(mainJsx.includes('if (action === "archive" && currentRef.current === target.id && !payload.keepView) leaveRemovedSession();'));
  assert.ok(mainJsx.includes('if (currentRef.current === target.id) leaveRemovedSession();'));
  assert.ok(mainJsx.includes('if (currentRef.current === id) leaveRemovedSession();'));
});
