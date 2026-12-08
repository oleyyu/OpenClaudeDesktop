// Chat & Cowork bug check 2026-12-06, fix lane H (nav / generators / misc): regression tests for #5, #25, #26, #29, #38,
// #41, #42 (analysis/chat-cowork-bugcheck-20261206/REPORT.md). GUI evidence lives under
// analysis/chat-cowork-bugcheck-20261206/fix/H-nav-generators-misc/.
import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { enforceChatReadOnly } from '../electron/surface-policy.mjs';
import { threadPermissionParams } from '../electron/permission-policy.mjs';
import { permissionOf, decide } from '../../harness/packages/acp-bridge/src/permissions.js';
import { coworkOutputEvents } from '../src/cowork-outputs-model.mjs';
import { createLocalRoutines, routineFolders } from '../electron/local-routines.mjs';

const app = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(app, file), 'utf8');
let server;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
});
after(async () => { await server?.close(); });

test('#5: the Cowork approval card Escape guard does not call the shadowed `ee` (TDZ) and still yields to an open popup', () => {
  const src = read('src/generated/cowork-approval-v4/ccbc7e432.mjs');
  assert.doesNotMatch(src, /ee\(t\.activeElement\)/);
  assert.match(src, /!!t\.activeElement\?\.closest\?\.\("\[data-popup-open\]"\)/);
  // In the keydown handler the guard comes before `let ee = …`: no `ee(` call may sit between the guard block start and it.
  const guard = src.indexOf('t.activeElement?.closest?.("[data-popup-open]")');
  const decl = src.indexOf('let ee = ', guard);
  assert.ok(guard > 0 && decl > guard);
  const block = src.slice(src.lastIndexOf('if (', guard), decl);
  assert.doesNotMatch(block, /\bee\(/);
  assert.doesNotMatch(read('scripts/extract-cowork-approval-v4.mjs'), /ee\(t\.activeElement\)/);
});

test('#29: the Retry action draws an icon the CdsIcon table has (ArrowClockwise)', () => {
  const line = read('src/generated/working-line-v4/shared-2.mjs');
  assert.doesNotMatch(line, /"ArrowsClockwise"/);
  assert.match(line, /icon: "ArrowClockwise"/);
  assert.match(read('src/generated/cds-core/shared-frame.mjs'), /\bArrowClockwise: \d+,/);
  assert.doesNotMatch(read('src/generated/cds-core/shared-frame.mjs'), /\bArrowsClockwise: \d+,/);
});

test('#25: the merged rail New stays in Cowork; Chat New stays in Chat', async () => {
  const NavHost = await server.ssrLoadModule('/src/frame-sidebar-nav-host.jsx');
  const calls = [];
  const actions = Object.fromEntries(['openSurface', 'openRoutines', 'openSection', 'openSettings', 'showSessionsPage'].map((k) => [k, (...a) => calls.push([k, ...a])]));
  assert.equal(NavHost.officialPathToHostRoute('/new', actions, { mode: 'cowork' }), true);
  assert.equal(NavHost.officialPathToHostRoute('/new', actions, { mode: 'chat' }), true);
  assert.deepEqual(calls, [['openSurface', 'cowork', null], ['openSurface', 'chat', null]]);
});

test('#26: a tombstoned (archived / removed) session that is listed again unarchived is re-read with "initialized"', async () => {
  const NavHost = await server.ssrLoadModule('/src/frame-sidebar-nav-host.jsx');
  const [, bridge] = NavHost.HOST_ANSWERS.LocalAgentModeSessions;
  const events = [];
  const off = bridge.onOnEvent((event) => events.push(event));
  const record = (id, extra = {}) => NavHost.officialAgentSession({ id, cwd: '/fixture', name: id, createdAt: 1700000000, updatedAt: 1700000100, ...extra }, extra.meta);
  const value = (agentSessions) => ({ mode: 'cowork', localSessionsState: 'loaded', agentSessions });
  NavHost.syncAgentSessions(value([record('a'), record('b')]));
  events.length = 0;
  // archive by flag (the host's 'archived' event: the official store tombstones it, Db)
  NavHost.syncAgentSessions(value([record('a', { meta: { archived: true } }), record('b')]));
  assert.deepEqual(events, [{ type: 'archived', sessionId: 'a' }]);
  events.length = 0;
  NavHost.syncAgentSessions(value([record('a'), record('b')]));
  assert.deepEqual(events, [{ type: 'initialized', sessionId: '' }], 'unarchived: the store would drop a session_updated (yb)');
  // archive by removal, then the row comes back
  events.length = 0;
  NavHost.syncAgentSessions(value([record('b')]));
  assert.deepEqual(events, [{ type: 'initialized', sessionId: '' }]);
  events.length = 0;
  NavHost.syncAgentSessions(value([record('a'), record('b')]));
  assert.deepEqual(events, [{ type: 'initialized', sessionId: '' }]);
  // an untouched revived row does not keep reloading; an ordinary row still gets session_updated
  events.length = 0;
  NavHost.syncAgentSessions(value([record('a'), record('b', { name: 'b renamed' })]));
  assert.deepEqual(events, [{ type: 'session_updated', sessionId: 'b' }]);
  off();
});

test('#44: the imperative mode clamp (IV = FV(JB())) reads the enabled modes the frame last rendered', async () => {
  const shared123 = read('src/generated/frame-sidebar/shared-123.mjs');
  assert.match(shared123, /import \{ enabledModesNow \} from "\.\.\/\.\.\/frame-sidebar-adapter\.mjs";/);
  assert.match(shared123, /function JB\(\) \{\n {2}return enabledModesNow\(\) \?\? qB;\n\}/);
  const adapter = read('src/frame-sidebar-adapter.mjs');
  assert.match(adapter, /export function useEnabledModes\(\.\.\.args\) \{ const answer = cap\("useEnabledModes"\)\(\.\.\.args\); React\.useEffect\(\(\) => \{ enabledModesNowValue = answer; \}, \[answer\]\); return answer; \}/);
  const Adapter = await server.ssrLoadModule('/src/frame-sidebar-adapter.mjs');
  assert.equal(Adapter.enabledModesNow(), null, 'nothing rendered yet: JB falls back to the official empty list');
  const PV = (e, t) => (t.includes(e) ? e : (t[0] ?? e)); // shared-123 PV
  assert.equal(PV('chat', ['cowork', 'code']), 'cowork', 'with the host list a Chat row\'s group is written under the drawn "cowork" list');
});

test('#38: Chat stays read-only on a hinted (ACP) bridge whatever permission hint the request carries', () => {
  const start = threadPermissionParams({ permission: 'bypass', mode: 'code', hints: true });
  assert.equal(enforceChatReadOnly('thread/start', start, { surface: 'chat' }), true);
  assert.equal(start.sandbox, 'read-only');
  assert.equal(start.codeDesktop.permissionMode, 'chat');
  assert.equal(permissionOf(start).mode, 'chat');
  const turn = { threadId: 'T1', approvalPolicy: 'on-request', sandboxPolicy: { type: 'workspaceWrite', writableRoots: ['/tmp'] }, codeDesktop: { permissionMode: 'bypass', afterPlan: 'auto' } };
  assert.equal(enforceChatReadOnly('turn/start', turn, { metadata: { T1: { surface: 'chat' } } }), true);
  assert.deepEqual([turn.sandboxPolicy.type, turn.codeDesktop.permissionMode], ['readOnly', 'chat']);
  const live = { threadId: 'T1', approvalPolicy: 'never', sandboxPolicy: { type: 'dangerFullAccess' }, codeDesktop: { permissionMode: 'bypass' } };
  assert.equal(enforceChatReadOnly('codeDesktop/thread/permissions', live, { metadata: { T1: { surface: 'chat' } } }), true);
  assert.deepEqual([live.sandboxPolicy.type, live.codeDesktop.permissionMode], ['readOnly', 'chat']);
  // Code and Cowork requests are untouched
  const code = { threadId: 'K', sandboxPolicy: { type: 'dangerFullAccess' }, codeDesktop: { permissionMode: 'bypass' } };
  assert.equal(enforceChatReadOnly('codeDesktop/thread/permissions', code, { metadata: { K: { surface: 'code' } } }), false);
  assert.equal(code.codeDesktop.permissionMode, 'bypass');
  // the bridge never trusts a hint over a read-only sandbox (its own or the thread's)
  assert.equal(permissionOf({ sandbox: 'read-only', codeDesktop: { permissionMode: 'bypass' } }).mode, 'chat');
  assert.equal(permissionOf({ codeDesktop: { permissionMode: 'acceptEdits' } }, { mode: 'chat', sandbox: 'read-only' }).mode, 'chat');
  assert.equal(decide({ mode: permissionOf({ sandbox: 'read-only', codeDesktop: { permissionMode: 'bypass' } }).mode, kind: 'edit', paths: ['/tmp/x'], roots: [], sandboxed: false }), 'deny');
  // Code Plan (read-only, hint plan) and a Code switch to Auto (workspace-write) keep their modes
  assert.equal(permissionOf({ sandbox: 'read-only', codeDesktop: { permissionMode: 'plan' } }).mode, 'plan');
  assert.equal(permissionOf({ sandboxPolicy: { type: 'workspaceWrite', writableRoots: ['/w'] }, codeDesktop: { permissionMode: 'auto' } }, { mode: 'plan', sandbox: 'read-only' }).mode, 'auto');
});

test('#42: a renamed file is listed under its new path in Cowork Outputs; string kinds are read', () => {
  const fc = (id, changes) => ({ id, type: 'fileChange', status: 'completed', changes });
  const list = (items) => coworkOutputEvents(items, { cwd: '/w' }).map((e) => `${e.operation} ${e.filePath}`);
  const create = fc('i1', [{ path: '/w/draft.md', kind: { type: 'add' } }]);
  const move = fc('i2', [{ path: '/w/draft.md', kind: { type: 'update', move_path: '/w/final.md' } }]);
  assert.deepEqual(list([create, move]), ['edit /w/final.md']);
  assert.deepEqual(list([create, move, fc('i3', [{ path: '/w/final.md', kind: { type: 'delete' } }])]), []);
  assert.deepEqual(list([fc('i4', [{ path: '/w/new.md', kind: 'add' }])]), ['create /w/new.md']);
  assert.deepEqual(list([create, fc('i5', [{ path: '/w/draft.md', kind: 'delete' }])]), []);
});

test('#41: a Cowork task without a folder shows no folder, and removing a folder brings the task back to none', async () => {
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'lane-h-routines-'));
  try {
    const dataDir = path.join(tmp, 'userData'); await fsp.mkdir(dataDir);
    const folder = path.join(tmp, 'project'); await fsp.mkdir(folder);
    let state = [];
    const svc = createLocalRoutines({ getState: () => state, commit: (rows) => { state = rows; }, dataDir, approveFolder: (dir) => dir,
      captureOptions: async (execution) => ({ model: execution?.model ?? 'fixture', permission: execution?.permission ?? 'ask' }),
      launch: async () => { throw new Error('no launch'); }, setTimer: () => 0, clearTimer: () => {} });
    const Page = await server.ssrLoadModule('/src/source-routine-cowork-page-adapters.jsx');
    const scratch = await svc.request(Page.scheduledTaskRequest({ displayName: 'nofolder', prompt: 'x', cronExpression: '0 9 * * *', permissionMode: 'default' }, undefined, {}));
    assert.equal(scratch.scratchFolder, true);
    assert.ok(scratch.cwd.startsWith(path.join(dataDir, 'scheduled-tasks')), 'the run still has its scratch cwd');
    const withFolder = await svc.request(Page.scheduledTaskRequest({ displayName: 'withfolder', prompt: 'x', cronExpression: '0 9 * * *', userSelectedFolders: [folder] }, undefined, {}));
    assert.equal(withFolder.cwd, folder); assert.equal(withFolder.scratchFolder, undefined);
    assert.deepEqual(routineFolders(state.find((t) => t.id === withFolder.id), dataDir), [folder]);
    // an unchanged edit resends the folder; an edit with it removed sends folder: null
    const keep = Page.scheduledTaskRequest({ scheduledTaskId: withFolder.id, displayName: 'withfolder', userSelectedFolders: [folder] }, withFolder, {});
    assert.equal(keep.folder, folder);
    const clear = Page.scheduledTaskRequest({ scheduledTaskId: withFolder.id, displayName: 'withfolder' }, withFolder, {});
    assert.equal(clear.folder, null);
    const cleared = await svc.request(clear);
    assert.equal(cleared.scratchFolder, true);
    assert.equal(cleared.cwd, path.join(dataDir, 'scheduled-tasks', withFolder.id));
    assert.deepEqual(routineFolders(state.find((t) => t.id === withFolder.id), dataDir), []);
    // create requests never send folder: null
    assert.equal(Object.hasOwn(Page.scheduledTaskRequest({ displayName: 'n', prompt: 'x' }, undefined, {}), 'folder'), false);
  } finally { await fsp.rm(tmp, { recursive: true, force: true }); }
  const page = read('src/source-routines.jsx');
  assert.match(page, /\.\.\.\(selected\.scratchFolder && \{ cwd: undefined \}\)/);
  assert.match(page, /userSelectedFolders: editing\.cwd && !editing\.scratchFolder \? \[editing\.cwd\] : \[\]/);
});
