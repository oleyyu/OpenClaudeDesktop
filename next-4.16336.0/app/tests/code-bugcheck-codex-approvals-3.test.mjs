// code-bugcheck-20261208 codex-approvals-3: a session's recorded Bypass auto-approves the app's own tools (sessionAccess)
// and its background turns keep danger-full-access only while Bypass is that session's Mode — not the Settings default
// Mode. A session the user put in Bypass while the default is Auto stays Bypass; a session switched from Bypass to Ask
// (session-permission → setPermission) loses it at once, whatever the default.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createWorkflowToolService } = require('../electron/workflow-tool-service.cjs');
const { backgroundTurnPermission, turnPermissionParams } = await import('../electron/permission-policy.mjs');
const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');

const expr = /bypassAllowed:\(threadId\)=>([^,\n]+),/.exec(main)?.[1];
const bgExpr = /backgroundTurnPermission\(params,\{bypassAllowed:([^,]+),networkAccess\}\)/.exec(main)?.[1];
const allowed = new Function('config', 'workflowToolService', 'threadId', `return ${expr}`);
const background = new Function('config', 'workflowToolService', 'threadId', `return ${bgExpr}`);

async function session(defaultMode, permission) {
  const config = { allowBypassPermissions: true, permission: defaultMode, threadIds: ['t1'] };
  let svc;
  svc = createWorkflowToolService({ workflowService: { orphans: async () => [] }, getConfig: () => config, updateConfig() {}, settings: () => ({ enabled: false }),
    dataRoot: os.tmpdir(), home: os.tmpdir(), requestApproval: async () => false, startTurn: async () => {}, bypassAllowed: (id) => allowed(config, svc, id) });
  const params = { threadId: 't1', cwd: '/w', input: [{ type: 'text', text: 'x', text_elements: [] }], ...turnPermissionParams({ permission, mode: 'code', cwd: '/w' }) };
  await svc.turnStart(params, { permission, mode: 'code' });
  return { config, svc, bg: () => backgroundTurnPermission(svc.turnOptions('t1'), { bypassAllowed: background(config, svc, 't1') }) };
}

test('main.cjs reads Bypass per session, not from the Settings default Mode', () => {
  assert.ok(expr && bgExpr, 'both bypassAllowed expressions found');
  for (const e of [expr, bgExpr]) {
    assert.doesNotMatch(e, /config\?\.permission/);
    assert.match(e, /permissionOf\(threadId\)==="bypass"/);
  }
  assert.match(main, /case "session-permission": \{[\s\S]{0,600}workflowToolService\?\.setPermission\(p\.threadId,/);
});

test('a Bypass session keeps Bypass while the default Mode is Auto', async () => {
  const { svc, bg } = await session('auto', 'bypass');
  assert.equal(await svc.sessionAccess('t1'), 'danger-full-access');
  assert.equal(bg().sandboxPolicy?.type, 'dangerFullAccess');
});

test('switching a session from Bypass to Ask drops Bypass at once, even with Bypass as the default', async () => {
  const { svc, bg } = await session('bypass', 'bypass');
  svc.setPermission('t1', { permission: 'ask', mode: 'code' });
  assert.equal(svc.permissionOf('t1'), 'ask');
  assert.notEqual(await svc.sessionAccess('t1'), 'danger-full-access');
  assert.notEqual(bg().sandboxPolicy?.type, 'dangerFullAccess');
});

test('the opt-in still gates a Bypass session', async () => {
  const { config, svc } = await session('bypass', 'bypass');
  config.allowBypassPermissions = false;
  assert.equal(await svc.sessionAccess('t1'), 'workspace-write');
});
