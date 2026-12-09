// code-bugcheck-20261208 codex-approvals-2: on native Codex a message queued during a turn (thread/queue/add) is started
// by Codex itself with the thread's sticky turn settings, so a Mode change made while the turn ran never reached it. The
// composer now sends the new Mode as the thread's settings for its next turns (thread/settings/update, Codex 0.166
// ThreadSettingsUpdateParams; verified against the real Codex binary in
// analysis/code-bugcheck-20261208/fixes/g4-sidebar/probes/codex-approvals-2), and main only forwards a rebuilt,
// checked permission-only request for a session it owns.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const jsx = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');

function modeEffect() {
  const start = jsx.indexOf('const key = `${current}\\u0000${effectivePermission}\\u0000${mode}`');
  assert.ok(start > 0, 'Mode effect found');
  return jsx.slice(start, jsx.indexOf('}, [current, effectivePermission, mode]);', start));
}

test('a Mode change during a running native Codex turn updates the thread settings', () => {
  const body = modeEffect();
  const update = body.indexOf('rpc("thread/settings/update"');
  assert.ok(update > 0, 'thread/settings/update is sent');
  const guard = body.slice(body.indexOf('if (!livePermissions)'), update);
  assert.match(guard, /coreForEngine\(boot\?\.core\?\.engine\)\.id !== "codex"/);
  assert.match(guard, /coreSupports\(boot\?\.core, "permissionHints"\)/);
  assert.match(body.slice(update, update + 220), /approvalPolicy: params\.approvalPolicy, approvalsReviewer: params\.approvalsReviewer, sandboxPolicy: params\.sandboxPolicy/);
  // The live-permissions cores keep their own request.
  assert.match(body, /rpc\("codeDesktop\/thread\/permissions", \{ threadId: current, \.\.\.params \}\)/);
  // And main hears about the session's Mode (codex-approvals-3).
  assert.match(body, /call\("session-permission", \{ threadId: current, permission: effectivePermission, mode \}\)/);
});

test('main forwards thread/settings/update only rebuilt and checked', () => {
  assert.match(main, /\n  "thread\/settings\/update",\n/);
  const start = main.indexOf('if (p.method === "thread/settings/update") {');
  assert.ok(start > 0);
  const block = main.slice(start, main.indexOf('return owner.request(p.method, next);', start));
  assert.match(block, /coreForEngine\(client\?\.serverInfo\?\.engine\)\.id !== "codex"/);
  assert.match(block, /config\.threadIds\.includes\(params\.threadId\)/);
  assert.match(block, /await validateBypassRequest\(next,/);
  assert.match(block, /applyCodexPermissions\("turn\/start", next,/);
  assert.match(block, /enforceChatReadOnly\("turn\/start", next,/);
  // Only the permission fields reach Codex (no model, cwd or other sticky settings from the renderer).
  assert.match(block, /const next = \{ threadId: params\.threadId, approvalPolicy: params\.approvalPolicy, approvalsReviewer: params\.approvalsReviewer,/);
});
