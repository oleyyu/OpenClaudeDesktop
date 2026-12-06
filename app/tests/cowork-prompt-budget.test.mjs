// A Cowork session on the connected core (engine "local-core") carries fewer tool definitions and a shorter skill
// catalog than a Code session (cowork-runtime/prompt-budget.mjs): one "hi" in a real OpenCode 2.x Cowork session went
// out with 141 tools and a 43K-character system prompt. What changes, for Cowork sessions only:
//   · the chrome-devtools MCP server is off, and the core's own browser tools (OpenCode's 45 browser_*: no desktop
//     browser is ever attached to an app session, so every call fails), through codeDesktop.tools — joined with
//     whatever the session already has off, never replacing it, and never saved as the user's own choice;
//   · codeDesktop.skillCatalog "compact" on thread/start, thread/resume and turn/start, and codeDesktop.stablePrefix
//     "tools" on the same requests for a core that reports the capability;
//   · the app's Code-only tool groups (preview, terminal, sessions, …) wait behind load_tools;
//   · the code_desktop server's instructions leave out the preview verification workflow;
//   · load_tools' own definition never changes with what was loaded (a core caches a request by its prefix: a tool
//     definition that changes rewrites everything after it).
// Code and Chat sessions, and a core that doesn't know these hints, get exactly what they got before.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { sessionSurfaceResolver } from '../electron/chat-context.mjs';
import * as coreCowork from '../electron/cowork-runtime/core-cowork.mjs';
import {
  CHAT_DISABLED_SERVERS, COWORK_DEFERRED_GROUPS, COWORK_DISABLED_CORE_TOOLS, COWORK_DISABLED_SERVERS, COWORK_SKILL_CATALOG, COWORK_STABLE_PREFIX,
  DISABLED_CORE_TOOLS, STABLE_PREFIX, applyCoworkPromptBudget, applyPromptBudget, applySurfacePromptBudget,
  coreTakesSkillCatalog, coreTakesStablePrefix, coworkBudgetFor, coworkCoreSession, deferredGroupsFor, promptBudgetFor, stableLoadTool,
} from '../electron/cowork-runtime/prompt-budget.mjs';

const require = createRequire(import.meta.url);
const { createAgentToolsHost } = require('../electron/agent-tools-host.cjs');
const { INSTRUCTIONS, COWORK_INSTRUCTIONS, instructionsFor } = require('../electron/agent-tools-instructions.cjs');
const SERVER = new URL('../electron/agent-tools-server.mjs', import.meta.url).pathname;
const MAIN = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
const quiet = { warn() {}, log() {} };
const clone = (value) => structuredClone(value);

// serverInfo as each core reports it in initialize (main.cjs client.serverInfo).
const OPENCODE_2 = { engine: 'opencode', engineVersion: '2.2.5', capabilities: { toolSelection: true, permissionHints: true, customization: true, deferAppTools: true } };
const OPENCODE_1 = { engine: 'opencode', engineVersion: '1.18.34', capabilities: { toolSelection: true, permissionHints: true, customization: true, deferAppTools: true } };
const DEEPSEEK = { engine: 'deepseek-harness', engineVersion: '0.2.0', capabilities: { toolSelection: true, permissionHints: true, deferAppTools: true } };
const CODEX = { userAgent: 'codex/0.155.1 (Mac OS)', capabilities: {} };
const STORAGE = '8e7f9945-6751-457b-bcd7-565f770c8b91';
const METADATA = {
  'thread-cowork': { surface: 'cowork', engine: 'local-core', cowork: { storage: STORAGE, folders: [] } },
  'thread-cowork-vm': { surface: 'cowork', engine: 'vm', cowork: { storage: STORAGE, folders: [] } },
  'thread-chat': { surface: 'chat' },
  'thread-code': { surface: 'code' },
};
const BUDGET_TOOLS = { disabled: ['browser'], disabledServers: ['chrome-devtools'] };
// A core that also reports the session-level stable-prefix hint.
const OPENCODE_STABLE = { ...OPENCODE_2, capabilities: { ...OPENCODE_2.capabilities, skillCatalog: true, stablePrefix: true } };

test('the three lists', () => {
  assert.deepEqual([...COWORK_DISABLED_SERVERS], ['chrome-devtools']);
  assert.equal(CHAT_DISABLED_SERVERS, COWORK_DISABLED_SERVERS);
  // OpenCode's own tools, by the one name its bridge turns all 45 browser_* tools off with; only that core is sent it.
  assert.deepEqual(COWORK_DISABLED_CORE_TOOLS, { opencode: ['browser'] });
  assert.equal(DISABLED_CORE_TOOLS, COWORK_DISABLED_CORE_TOOLS);
  assert.deepEqual([...COWORK_DEFERRED_GROUPS], ['preview', 'browser', 'terminal', 'window', 'notebook', 'monitor', 'sessions']);
  assert.equal(COWORK_SKILL_CATALOG, 'compact');
  // The tool-order level only: the level that also moves prompt text into the first message (true) is not the default.
  assert.equal(COWORK_STABLE_PREFIX, 'tools');
  assert.equal(STABLE_PREFIX, 'tools');
  for (const list of [COWORK_DISABLED_SERVERS, COWORK_DEFERRED_GROUPS, COWORK_DISABLED_CORE_TOOLS, COWORK_DISABLED_CORE_TOOLS.opencode]) assert.ok(Object.isFrozen(list));
});

test('which sessions: a Cowork session on the connected core, by the thread’s metadata (thread/start: the one main made storage for)', () => {
  assert.equal(coworkCoreSession('thread/start', { cwd: '/work' }, { started: true, metadata: METADATA }), true);
  assert.equal(coworkCoreSession('thread/start', { cwd: '/work' }, { started: false, metadata: METADATA }), false);
  // A thread/start never takes its surface from a thread id it names.
  assert.equal(coworkCoreSession('thread/start', { threadId: 'thread-cowork' }, { metadata: METADATA }), false);
  for (const method of ['thread/resume', 'turn/start', 'thread/goal/set', 'codeDesktop/commands/execute']) {
    assert.equal(coworkCoreSession(method, { threadId: 'thread-cowork' }, { metadata: METADATA }), true, method);
    for (const threadId of ['thread-cowork-vm', 'thread-chat', 'thread-code', 'thread-unknown', '', null, undefined, 7])
      assert.equal(coworkCoreSession(method, { threadId }, { metadata: METADATA }), false, `${method} ${threadId}`);
    assert.equal(coworkCoreSession(method, { threadId: 'thread-cowork' }, {}), false);
    // `started` is thread/start's alone.
    assert.equal(coworkCoreSession(method, { threadId: 'thread-code' }, { started: true, metadata: METADATA }), false);
  }
  assert.equal(coworkCoreSession('turn/start', null, { metadata: METADATA }), false);
});

test('what a core takes: codeDesktop.tools by capabilities.toolSelection; skillCatalog by its capability, else OpenCode 2.x; stablePrefix only by its capability', () => {
  assert.deepEqual(coworkBudgetFor(OPENCODE_2), { tools: BUDGET_TOOLS, skillCatalog: 'compact', stablePrefix: null });
  assert.deepEqual(coworkBudgetFor(OPENCODE_STABLE), { tools: BUDGET_TOOLS, skillCatalog: 'compact', stablePrefix: 'tools' });
  // OpenCode 1.x: the tool selection, no compact catalog.
  assert.deepEqual(coworkBudgetFor(OPENCODE_1), { tools: BUDGET_TOOLS, skillCatalog: null, stablePrefix: null });
  // Another core with tool selection: the server only (the browser name is OpenCode's).
  assert.deepEqual(coworkBudgetFor(DEEPSEEK), { tools: { disabled: [], disabledServers: ['chrome-devtools'] }, skillCatalog: null, stablePrefix: null });
  for (const core of [CODEX, null, undefined, {}, { engine: 'opencode', engineVersion: '2.2.5' }, { engine: 'opencode', engineVersion: '2.2.5', capabilities: { toolSelection: false } }])
    assert.equal(coworkBudgetFor(core).tools, null, JSON.stringify(core));
  assert.equal(coreTakesSkillCatalog(OPENCODE_2), true);
  assert.equal(coreTakesSkillCatalog({ engine: 'opencode', engineVersion: '3.0.0-beta.1', capabilities: {} }), true);
  for (const core of [OPENCODE_1, DEEPSEEK, CODEX, null, { engine: 'opencode' }, { engine: 'opencode', engineVersion: 'dev' }, { engine: 'mimo', engineVersion: '2.2.5', capabilities: { toolSelection: true } }])
    assert.equal(coreTakesSkillCatalog(core), false, JSON.stringify(core));
  // A capability the bridge reports wins either way.
  assert.equal(coreTakesSkillCatalog({ ...OPENCODE_2, capabilities: { ...OPENCODE_2.capabilities, skillCatalog: false } }), false);
  assert.equal(coreTakesSkillCatalog({ ...DEEPSEEK, capabilities: { ...DEEPSEEK.capabilities, skillCatalog: true } }), true);
  assert.equal(coreTakesSkillCatalog({ engine: 'opencode', engineVersion: '1.18.34', capabilities: { skillCatalog: true } }), true);
  // stablePrefix is never guessed from a version: only a core that reports it.
  assert.equal(coreTakesStablePrefix(OPENCODE_STABLE), true);
  assert.equal(coreTakesStablePrefix({ engine: 'kimi', capabilities: { stablePrefix: true } }), true);
  for (const core of [OPENCODE_2, OPENCODE_1, DEEPSEEK, CODEX, null, undefined, {}, { engine: 'opencode', engineVersion: '3.0.0', capabilities: {} },
    { ...OPENCODE_2, capabilities: { ...OPENCODE_2.capabilities, stablePrefix: false } }, { ...OPENCODE_2, capabilities: { ...OPENCODE_2.capabilities, stablePrefix: 'yes' } }])
    assert.equal(coreTakesStablePrefix(core), false, JSON.stringify(core));

  // Surface-level prompt budget:
  assert.deepEqual(promptBudgetFor(OPENCODE_STABLE, 'cowork'), { tools: BUDGET_TOOLS, skillCatalog: 'compact', stablePrefix: 'tools' });
  assert.deepEqual(promptBudgetFor(OPENCODE_STABLE, 'chat'), { tools: BUDGET_TOOLS, skillCatalog: null, stablePrefix: 'tools' });
  assert.deepEqual(promptBudgetFor(OPENCODE_STABLE, 'code'), { tools: { disabled: ['browser'], disabledServers: [] }, skillCatalog: null, stablePrefix: 'tools' });
  assert.deepEqual(promptBudgetFor(DEEPSEEK, 'chat'), { tools: { disabled: [], disabledServers: ['chrome-devtools'] }, skillCatalog: null, stablePrefix: null });
  assert.deepEqual(promptBudgetFor(DEEPSEEK, 'code'), { tools: null, skillCatalog: null, stablePrefix: null });
  assert.deepEqual(promptBudgetFor(CODEX, 'code'), { tools: null, skillCatalog: null, stablePrefix: null });
});

test('a Cowork thread/start, thread/resume and turn/start carry the three hints, joined with the tools already off', () => {
  // Nothing off yet (main stamps tools: null for a toolSelection core).
  const start = { cwd: '/host-cwd', codeDesktop: { permissionMode: 'auto', tools: null, dynamicWorkflows: false } };
  const applied = applyCoworkPromptBudget('thread/start', start, { started: true, metadata: METADATA, core: OPENCODE_2 });
  assert.deepEqual(start.codeDesktop, { permissionMode: 'auto', tools: BUDGET_TOOLS, dynamicWorkflows: false, skillCatalog: 'compact' });
  assert.deepEqual(applied, { userTools: null, tools: BUDGET_TOOLS, skillCatalog: 'compact', stablePrefix: null });

  // The user's own choices stay (first), the budget joins them, nothing twice.
  const own = { disabled: ['websearch', 'browser_console', 'code_desktop_PushNotification'], disabledServers: ['github', 'chrome-devtools'] };
  const whole = { threadId: 'thread-cowork', codeDesktop: { tools: { disabled: ['browser', 'websearch'], disabledServers: [] } } };
  applyCoworkPromptBudget('turn/start', whole, { metadata: METADATA, core: OPENCODE_2 });
  assert.deepEqual(whole.codeDesktop.tools, { disabled: ['browser', 'websearch'], disabledServers: ['chrome-devtools'] });
  for (const method of ['thread/resume', 'turn/start']) {
    const params = { threadId: 'thread-cowork', codeDesktop: { permissionMode: 'ask', tools: clone(own) } };
    const result = applyCoworkPromptBudget(method, params, { metadata: METADATA, core: OPENCODE_2 });
    assert.deepEqual(params.codeDesktop.tools, {
      disabled: ['websearch', 'browser_console', 'code_desktop_PushNotification', 'browser'],
      disabledServers: ['github', 'chrome-devtools'],
    }, method);
    assert.equal(params.codeDesktop.skillCatalog, 'compact', method);
    assert.equal(params.codeDesktop.permissionMode, 'ask');
    assert.deepEqual(result.userTools, own, 'what the user turned off, for main to save');
    // The same request decorated again (a background turn replays the last turn's options): the same hints.
    const again = clone(params);
    applyCoworkPromptBudget(method, again, { metadata: METADATA, core: OPENCODE_2 });
    assert.deepEqual(again, params, method);
  }

  // No codeDesktop at all on the request: it gets one.
  const bare = { threadId: 'thread-cowork', input: [] };
  applyCoworkPromptBudget('turn/start', bare, { metadata: METADATA, core: OPENCODE_2 });
  assert.deepEqual(bare, { threadId: 'thread-cowork', input: [], codeDesktop: { tools: BUDGET_TOOLS, skillCatalog: 'compact' } });

  // Every turn sends the same selection: the core's tool list doesn't move between turns.
  const turns = [1, 2, 3].map(() => { const params = { threadId: 'thread-cowork', codeDesktop: { tools: null } }; applyCoworkPromptBudget('turn/start', params, { metadata: METADATA, core: OPENCODE_2 }); return JSON.stringify(params); });
  assert.equal(new Set(turns).size, 1);
});

test('a goal round and a core command keep tools, skillCatalog and stablePrefix aligned with start, resume and turn', () => {
  for (const method of ['thread/goal/set', 'codeDesktop/commands/execute']) {
    const params = { threadId: 'thread-cowork', codeDesktop: { tools: { disabled: ['websearch'], disabledServers: [] } } };
    const applied = applyCoworkPromptBudget(method, params, { metadata: METADATA, core: OPENCODE_2 });
    assert.deepEqual(params.codeDesktop, { tools: { disabled: ['websearch', 'browser'], disabledServers: ['chrome-devtools'] }, skillCatalog: 'compact' }, method);
    assert.equal(applied.skillCatalog, 'compact');
    const stable = { threadId: 'thread-cowork', codeDesktop: { tools: null } };
    assert.equal(applyCoworkPromptBudget(method, stable, { metadata: METADATA, core: OPENCODE_STABLE }).stablePrefix, 'tools');
    assert.deepEqual(stable.codeDesktop, { tools: BUDGET_TOOLS, skillCatalog: 'compact', stablePrefix: 'tools' }, method);
  }
  // Any other request of a Cowork session is left alone.
  for (const method of ['thread/read', 'turn/interrupt', 'thread/name/set', 'codeDesktop/thread/permissions', 'thread/fork', 'thread/archive']) {
    const params = { threadId: 'thread-cowork', codeDesktop: { permissionMode: 'auto' } }, before = clone(params);
    assert.equal(applyCoworkPromptBudget(method, params, { metadata: METADATA, core: OPENCODE_2 }), null, method);
    assert.deepEqual(params, before, method);
  }
});

test('codeDesktop.stablePrefix: sent with the skill catalog to a core that reports the capability, to no other', () => {
  for (const [method, params, options] of [
    ['thread/start', { cwd: '/host-cwd', codeDesktop: { permissionMode: 'auto', tools: null } }, { started: true }],
    ['thread/resume', { threadId: 'thread-cowork', codeDesktop: { tools: null } }, {}],
    ['turn/start', { threadId: 'thread-cowork', input: [], codeDesktop: { tools: null } }, {}],
  ]) {
    const reported = clone(params);
    const applied = applyCoworkPromptBudget(method, reported, { metadata: METADATA, core: OPENCODE_STABLE, ...options });
    assert.deepEqual(reported.codeDesktop, { ...params.codeDesktop, tools: BUDGET_TOOLS, skillCatalog: 'compact', stablePrefix: 'tools' }, method);
    assert.equal(applied.stablePrefix, 'tools', method);
    assert.equal(reported.codeDesktop.stablePrefix, COWORK_STABLE_PREFIX, 'the exported level, whatever it is set to');
    // The same core without the report (whatever its version): the field is absent, not false.
    const silent = clone(params);
    assert.equal(applyCoworkPromptBudget(method, silent, { metadata: METADATA, core: OPENCODE_2, ...options }).stablePrefix, null, method);
    assert.ok(!Object.hasOwn(silent.codeDesktop, 'stablePrefix'), method);
    // A core that reports false, and a native core.
    for (const core of [{ ...OPENCODE_STABLE, capabilities: { ...OPENCODE_STABLE.capabilities, stablePrefix: false } }, CODEX]) {
      const other = clone(params);
      applyCoworkPromptBudget(method, other, { metadata: METADATA, core, ...options });
      assert.ok(!Object.hasOwn(other.codeDesktop ?? {}, 'stablePrefix'), method);
    }
  }
  // A core that reports nothing else: the stable prefix alone.
  const alone = { threadId: 'thread-cowork', codeDesktop: { permissionMode: 'auto' } };
  assert.deepEqual(applyCoworkPromptBudget('turn/start', alone, { metadata: METADATA, core: { engine: 'kimi', capabilities: { stablePrefix: true } } }), { userTools: null, tools: null, skillCatalog: null, stablePrefix: 'tools' });
  assert.deepEqual(alone.codeDesktop, { permissionMode: 'auto', stablePrefix: 'tools' });
  // applyCoworkPromptBudget itself stays scoped to Cowork sessions.
  for (const threadId of ['thread-code', 'thread-chat', 'thread-cowork-vm']) {
    const params = { threadId, codeDesktop: { tools: null } };
    assert.equal(applyCoworkPromptBudget('turn/start', params, { metadata: METADATA, core: OPENCODE_STABLE }), null, threadId);
    assert.deepEqual(params, { threadId, codeDesktop: { tools: null } });
  }
  assert.equal(applyCoworkPromptBudget('thread/start', { cwd: '/work', codeDesktop: { tools: null } }, { started: false, metadata: METADATA, core: OPENCODE_STABLE }), null);
});

test('applySurfacePromptBudget and applyPromptBudget: dead browser_* tools off everywhere, chrome-devtools off on Chat, stablePrefix across Code and Chat, userTools preserved, native cores untouched', () => {
  const methods = ['thread/resume', 'turn/start', 'thread/goal/set', 'codeDesktop/commands/execute'];
  const own = { disabled: ['websearch'], disabledServers: ['github'] };

  // Code sessions: OpenCode's dead browser tools off, chrome-devtools kept on, full skill catalog, stablePrefix where supported.
  const codeStart = { cwd: '/work', codeDesktop: { permissionMode: 'auto', tools: clone(own) } };
  const codeStartRes = applyPromptBudget('thread/start', codeStart, { surface: 'code', metadata: METADATA, core: OPENCODE_STABLE });
  assert.deepEqual(codeStart.codeDesktop, { permissionMode: 'auto', tools: { disabled: ['websearch', 'browser'], disabledServers: ['github'] }, stablePrefix: 'tools' });
  assert.deepEqual(codeStartRes, { userTools: own, tools: { disabled: ['websearch', 'browser'], disabledServers: ['github'] }, skillCatalog: null, stablePrefix: 'tools' });
  assert.ok(!Object.hasOwn(codeStart.codeDesktop, 'skillCatalog'));

  for (const method of methods) {
    for (const threadId of ['thread-code', 'thread-legacy-unclassified']) {
      const params = { threadId, codeDesktop: { tools: null } };
      const res = applyPromptBudget(method, params, { metadata: METADATA, core: OPENCODE_STABLE });
      assert.deepEqual(params.codeDesktop, { tools: { disabled: ['browser'], disabledServers: [] }, stablePrefix: 'tools' }, `${method} ${threadId}`);
      assert.equal(res.userTools, null);
      assert.equal(res.skillCatalog, null);
    }
  }

  // Chat sessions: both dead browser tools AND chrome-devtools server off, full skill catalog, stablePrefix where supported.
  const chatStart = { cwd: '/work', codeDesktop: { permissionMode: 'ask', tools: clone(own) } };
  const chatStartRes = applyPromptBudget('thread/start', chatStart, { surface: 'chat', metadata: METADATA, core: OPENCODE_STABLE });
  assert.deepEqual(chatStart.codeDesktop, {
    permissionMode: 'ask',
    tools: { disabled: ['websearch', 'browser'], disabledServers: ['github', 'chrome-devtools'] },
    stablePrefix: 'tools',
  });
  assert.deepEqual(chatStartRes.userTools, own, 'user selection stays clean without automatic budget entries');

  for (const method of methods) {
    const params = { threadId: 'thread-chat', codeDesktop: { tools: null } };
    const res = applySurfacePromptBudget(method, params, { metadata: METADATA, core: OPENCODE_2 });
    assert.deepEqual(params.codeDesktop, { tools: BUDGET_TOOLS }, method);
    assert.equal(res.userTools, null);
    assert.equal(res.skillCatalog, null);
    assert.equal(res.stablePrefix, null);

    // DeepSeek on Chat: chrome-devtools disabled, no OpenCode browser tool name.
    const dsChat = { threadId: 'thread-chat', codeDesktop: { tools: { disabled: ['web_search'], disabledServers: [] } } };
    const dsRes = applySurfacePromptBudget(method, dsChat, { metadata: METADATA, core: DEEPSEEK });
    assert.deepEqual(dsChat.codeDesktop, { tools: { disabled: ['web_search'], disabledServers: ['chrome-devtools'] } }, method);
    assert.deepEqual(dsRes.userTools, { disabled: ['web_search'], disabledServers: [] });

    // DeepSeek on Code without stablePrefix: nothing to add, request left untouched.
    const dsCode = { threadId: 'thread-code', codeDesktop: { tools: null } }, dsBefore = clone(dsCode);
    assert.equal(applySurfacePromptBudget(method, dsCode, { metadata: METADATA, core: DEEPSEEK }), null, method);
    assert.deepEqual(dsCode, dsBefore);
  }

  // Cowork VM sessions and unstarted Cowork thread/start are untouched by both helpers.
  for (const method of methods) {
    const vm = { threadId: 'thread-cowork-vm', codeDesktop: { tools: null } }, vmBefore = clone(vm);
    assert.equal(applyPromptBudget(method, vm, { metadata: METADATA, core: OPENCODE_STABLE }), null, method);
    assert.deepEqual(vm, vmBefore);
  }
  const unstartedCowork = { cwd: '/work', codeDesktop: { tools: null } };
  assert.equal(applyPromptBudget('thread/start', unstartedCowork, { surface: 'cowork', started: false, metadata: METADATA, core: OPENCODE_STABLE }), null);

  // Native cores (Codex): zero codeDesktop metadata leaked across any surface or method.
  for (const [method, params, opts] of [
    ['thread/start', { cwd: '/work', sandbox: 'workspace-write' }, { surface: 'code' }],
    ['thread/start', { cwd: '/work', sandbox: 'read-only' }, { surface: 'chat' }],
    ['thread/start', { cwd: '/host-cwd', sandbox: 'workspace-write' }, { surface: 'cowork', started: true }],
    ...methods.flatMap((method) => ['thread-code', 'thread-chat', 'thread-cowork'].map((threadId) => [method, { threadId }, {}])),
  ]) {
    const before = clone(params);
    assert.equal(applyPromptBudget(method, params, { metadata: METADATA, core: CODEX, ...opts }), null, `${method} ${params.threadId ?? opts.surface}`);
    assert.deepEqual(params, before);
    assert.ok(!Object.hasOwn(params, 'codeDesktop'));
  }
});

test('Code and Chat sessions, and a Cowork VM session: every field of the request exactly as it was', () => {
  const requests = [
    ['thread/start', { cwd: '/work', model: 'm', codeDesktop: { permissionMode: 'auto', tools: null, dynamicWorkflows: true }, config: { a: 1 } }, { started: false }],
    ['thread/start', { cwd: '/work', codeDesktop: { tools: { disabled: ['websearch'], disabledServers: ['github'] } } }, {}],
    ['thread/start', { cwd: '/work' }, {}],
    ...['thread-code', 'thread-chat', 'thread-cowork-vm', 'thread-unknown'].flatMap((threadId) => ['thread/resume', 'turn/start', 'thread/goal/set', 'codeDesktop/commands/execute'].flatMap((method) => [
      [method, { threadId, input: [{ type: 'text', text: 'hi' }], codeDesktop: { permissionMode: 'auto', tools: null } }, {}],
      [method, { threadId, codeDesktop: { tools: { disabled: ['browser_console'], disabledServers: ['chrome-devtools'] } } }, {}],
      [method, { threadId }, {}],
    ])),
  ];
  for (const [method, params, options] of requests) {
    const before = clone(params), hint = params.codeDesktop;
    assert.equal(applyCoworkPromptBudget(method, params, { metadata: METADATA, core: OPENCODE_2, ...options }), null, `${method} ${params.threadId ?? ''}`);
    assert.deepEqual(params, before, `${method} ${params.threadId ?? ''}`);
    assert.equal(params.codeDesktop, hint, 'not even a copy');
    assert.deepEqual(Object.keys(params), Object.keys(before));
  }
});

test('a core that doesn’t know the hints never receives them', () => {
  // Codex (native): no codeDesktop at all, whatever the session.
  for (const [method, params, options] of [
    ['thread/start', { cwd: '/host-cwd', sandbox: 'workspace-write' }, { started: true }],
    ['thread/resume', { threadId: 'thread-cowork' }, {}],
    ['turn/start', { threadId: 'thread-cowork', input: [] }, {}],
  ]) {
    const before = clone(params);
    assert.equal(applyCoworkPromptBudget(method, params, { metadata: METADATA, core: CODEX, ...options }), null, method);
    assert.deepEqual(params, before, method);
    assert.ok(!Object.hasOwn(params, 'codeDesktop'));
  }
  // No core report at all.
  const unknown = { threadId: 'thread-cowork', codeDesktop: { permissionMode: 'auto' } };
  assert.equal(applyCoworkPromptBudget('turn/start', unknown, { metadata: METADATA, core: null }), null);
  assert.deepEqual(unknown, { threadId: 'thread-cowork', codeDesktop: { permissionMode: 'auto' } });
  // A bridge with tool selection that isn't OpenCode: the chrome-devtools server off, no OpenCode tool name, no skill catalog.
  const deepseek = { threadId: 'thread-cowork', codeDesktop: { tools: { disabled: ['web_search'], disabledServers: [] } } };
  applyCoworkPromptBudget('turn/start', deepseek, { metadata: METADATA, core: DEEPSEEK });
  assert.deepEqual(deepseek.codeDesktop, { tools: { disabled: ['web_search'], disabledServers: ['chrome-devtools'] } });
  // OpenCode 1.x: no skillCatalog field.
  const v1 = { threadId: 'thread-cowork', codeDesktop: { tools: null } };
  applyCoworkPromptBudget('turn/start', v1, { metadata: METADATA, core: OPENCODE_1 });
  assert.deepEqual(v1.codeDesktop, { tools: BUDGET_TOOLS });
  // A core that takes the catalog but has no tool selection: the catalog alone, tools untouched (absent stays absent).
  const catalogOnly = { threadId: 'thread-cowork', codeDesktop: { permissionMode: 'auto' } };
  applyCoworkPromptBudget('turn/start', catalogOnly, { metadata: METADATA, core: { engine: 'kimi', capabilities: { skillCatalog: true } } });
  assert.deepEqual(catalogOnly.codeDesktop, { permissionMode: 'auto', skillCatalog: 'compact' });
});

test('deferredGroupsFor: a Cowork connection waits for the Code-only groups too; any other surface for the core’s own', () => {
  const base = ['workflow', 'monitor', 'schedule', 'findings', 'notebook', 'window', 'browser'];
  assert.deepEqual(deferredGroupsFor(base, 'cowork'), ['workflow', 'monitor', 'schedule', 'findings', 'notebook', 'window', 'browser', 'preview', 'terminal', 'sessions']);
  for (const surface of ['code', 'chat', null, undefined, 'Cowork']) assert.deepEqual(deferredGroupsFor(base, surface), base, String(surface));
  assert.equal(deferredGroupsFor(base, 'code'), base, 'the very list for a Code connection');
  // A core that can't defer (no load_tools: it never reads the list again) defers nothing in Cowork either.
  assert.deepEqual(deferredGroupsFor([], 'cowork'), []);
  assert.deepEqual(deferredGroupsFor(null, 'cowork'), []);
});

// ---- the tool host: what a connection is listed -----------------------------------------------------------------

function mcp(env, cwd) {
  const child = spawn(process.execPath, [SERVER], { cwd, env: { PATH: process.env.PATH, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  const lines = readline.createInterface({ input: child.stdout });
  const pending = new Map();
  let seq = 0;
  lines.on('line', (line) => { const message = JSON.parse(line); if (message.id != null && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); } });
  const request = (method, params) => new Promise((resolve) => { const id = ++seq; pending.set(id, resolve); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  return { child, request, close: () => new Promise((resolve) => { child.once('exit', resolve); child.stdin.end(); }) };
}
const names = (list) => list.map((entry) => entry.name);
async function served(host, t, { cwd, session = '' }) {
  const server = mcp({ ...host.launchEnv(), ...(session ? { CODE_DESKTOP_AGENT_SESSION: session } : {}) }, cwd);
  t.after(() => server.child.kill());
  const initialize = (await server.request('initialize', {})).result;
  return { ...server, initialize, list: async () => (await server.request('tools/list', {})).result.tools };
}
async function fixture(t) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'cowork-budget-'));
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'cowork-budget-project-'));
  t.after(() => { for (const dir of [userData, project]) fs.rmSync(dir, { recursive: true, force: true }); });
  const storage = await coreCowork.createCoworkStorage(userData);
  return { userData, project, storage };
}

// main.cjs agentToolsDeferred for a core with capabilities.deferAppTools (OpenCode, DeepSeek, MiMo).
const CORE_DEFERRED = ['workflow', 'monitor', 'schedule', 'findings', 'notebook', 'window', 'browser'];
// The real tool modules, wired as main.cjs wires them for OpenCode: its own question / webfetch stand in for
// AskUserQuestion / WebFetch (nativeTools), computer use is off unless the user turned it on.
async function realHost(t, dirs, { deferredGroups, config = { sessionMetadata: {} }, ...extra }) {
  const host = createAgentToolsHost({
    resolveSession: () => null, tmpRoot: fs.mkdtempSync(path.join(os.tmpdir(), 'cowork-budget-host-')), logger: quiet,
    isGroupEnabled: (group) => group !== 'computer-use', isToolListed: (tool) => !['AskUserQuestion', 'WebFetch'].includes(tool.native), deferredGroups, ...extra,
  });
  host.provide('sessionSurface', sessionSurfaceResolver(() => config, { userData: dirs.userData }));
  await host.start();
  t.after(() => host.stop());
  return host;
}

const CODE_ONLY = {
  preview: ['preview_start', 'preview_stop', 'preview_list', 'preview_logs', 'navigate', 'screenshot', 'read_page', 'get_page_text', 'click', 'type', 'press', 'preview_inspect', 'preview_fill', 'preview_eval',
    'read_console_messages', 'read_network_requests', 'resize_window', 'scroll', 'hover', 'find', 'preview_batch'],
  terminal: ['list_terminal_tabs', 'read_terminal', 'run_in_terminal', 'open_terminal_tab', 'stop_terminal_tab'],
  sessions: ['list_sessions', 'get_session', 'list_events', 'set_session_title'],
  window: ['get_window_layout', 'open_session_in', 'close_split', 'set_sidebar_collapsed'],
  notebook: ['NotebookEdit'],
  monitor: ['Monitor', 'MonitorStop'],
  browser: ['chrome_navigate', 'chrome_read_page', 'chrome_tabs_context_mcp', 'chrome_browser_batch'],
};
// What a Cowork prompt uses directly: Cowork's own tools, the plan, the transcript tools, widgets, notifications, files.
const COWORK_DIRECT = ['request_cowork_directory', 'allow_cowork_file_delete', 'present_files', 'launch_code_session', 'save_skill', 'propose_skills',
  'list_scheduled_tasks', 'create_scheduled_task', 'update_scheduled_task', 'delete_scheduled_task', 'run_scheduled_task', 'list_task_runs',
  'update_plan', 'wrap_up', 'mark_chapter', 'spawn_task', 'dismiss_task', 'show_widget', 'read_me', 'PushNotification', 'reveal_path', 'open_in_editor', 'project_knowledge_search'];

test('the real tools: a Cowork session’s server lists none of the Code-only groups, load_tools names them, and loads them', async (t) => {
  const dirs = await fixture(t);
  const config = { sessionMetadata: {} };
  const asked = [];
  const host = await realHost(t, dirs, { config, deferredGroups: (server) => { asked.push(server); return deferredGroupsFor(CORE_DEFERRED, server?.surface); } });

  const cowork = await served(host, t, { cwd: dirs.storage.hostCwd });
  const first = await cowork.list();
  const list = names(first);
  for (const [group, tools] of Object.entries(CODE_ONLY)) for (const name of tools) assert.ok(!list.includes(name), `${name} (${group}) waits behind load_tools`);
  for (const name of COWORK_DIRECT) assert.ok(list.includes(name), `${name} is listed directly`);
  assert.deepEqual(list.toSorted(), [...COWORK_DIRECT, 'load_tools'].toSorted(), 'and nothing else');
  // The host says whose list it is.
  assert.ok(asked.length > 0);
  for (const server of asked) assert.deepEqual(server, { session: null, surface: 'cowork', folder: fs.realpathSync(dirs.storage.hostCwd) });

  // load_tools: the groups are offered by name, each with what it gives.
  const load = first.at(-1);
  assert.equal(load.name, 'load_tools');
  const offered = load.inputSchema.properties.groups.items.enum;
  for (const group of COWORK_DEFERRED_GROUPS) assert.ok(offered.includes(group), `${group} can be loaded`);
  for (const group of offered) assert.match(load.description, new RegExp(`^- ${group}: (?!more OpenClaude Desktop tools)`, 'm'), `${group} is described`);
  assert.match(load.description, /^- preview: .*preview_start.*Preview pane/m);
  assert.match(load.description, /^- terminal: .*run_in_terminal/m);
  assert.match(load.description, /^- sessions: .*list_sessions/m);

  // Every list is the same until the model loads something: also once main recorded the session.
  assert.deepEqual(await cowork.list(), first);
  config.sessionMetadata['thread-cowork'] = { surface: 'cowork', engine: 'local-core', cowork: { storage: dirs.storage.id, folders: [] } };
  assert.deepEqual(await cowork.list(), first);
  assert.deepEqual(names(host.sessionToolLists('thread-cowork').tools), list, 'the Context card reads the same list');
  assert.ok(names(host.sessionToolLists('thread-cowork').deferred).includes('preview_start'));

  // Loading two groups: their tools join the list (the result waits for the core's next list).
  const loading = cowork.request('tools/call', { name: 'load_tools', arguments: { groups: ['preview', 'terminal'] } });
  const after = await cowork.list();
  const loaded = names(after);
  for (const name of [...CODE_ONLY.preview, ...CODE_ONLY.terminal]) assert.ok(loaded.includes(name), `${name} after load_tools`);
  for (const name of [...CODE_ONLY.sessions, ...CODE_ONLY.window]) assert.ok(!loaded.includes(name), `${name} still waits`);
  for (const name of COWORK_DIRECT) assert.ok(loaded.includes(name), name);
  const answer = (await loading).result;
  assert.ok(!answer.isError);
  assert.match(answer.content[0].text, /^Loaded preview, terminal: .*preview_start.*run_in_terminal/);
  assert.equal(JSON.stringify(after.slice(0, first.length)), JSON.stringify(first), 'prefix [...eagerTools, load_tools] stays byte-identical');
  assert.deepEqual(after[first.length - 1], load);
  assert.deepEqual(await cowork.list(), after, 'and stays that way');
  await cowork.close();

  // A server the core restarts in that folder keeps what the model loaded.
  const restarted = await served(host, t, { cwd: dirs.storage.hostCwd });
  assert.deepEqual(await restarted.list(), after);
  await restarted.close();
});

test('the real tools: a Code session’s list is exactly what it was (the core’s own deferred groups only)', async (t) => {
  const dirs = await fixture(t);
  const config = { sessionMetadata: { 'thread-code': { surface: 'code' }, 'thread-cowork': { surface: 'cowork', engine: 'local-core', cowork: { storage: dirs.storage.id, folders: [] } } } };
  // before: the host as main wired it until now (one list for every connection).
  const before = await realHost(t, dirs, { config, deferredGroups: () => CORE_DEFERRED });
  const now = await realHost(t, dirs, { config, deferredGroups: (server) => deferredGroupsFor(CORE_DEFERRED, server?.surface) });
  for (const [label, options] of [['a shared server in a project folder', { cwd: dirs.project }], ['a server naming a Code thread', { cwd: dirs.project, session: 'thread-code' }],
    ['a Code thread’s server that runs in a Cowork folder', { cwd: dirs.storage.hostCwd, session: 'thread-code' }]]) {
    const old = await served(before, t, options), current = await served(now, t, options);
    const expected = await old.list(), listed = await current.list();
    assert.deepEqual(listed, expected, label);
    assert.ok(names(listed).includes('preview_start') && names(listed).includes('run_in_terminal') && names(listed).includes('list_sessions'), label);
    assert.deepEqual(listed.at(-1).inputSchema.properties.groups.items.enum.toSorted(), CORE_DEFERRED.toSorted(), label);
    assert.deepEqual(current.initialize, old.initialize, `${label}: initialize`);
    await old.close(); await current.close();
  }
  assert.deepEqual(now.sessionToolLists('thread-code'), before.sessionToolLists('thread-code'));
  // A Cowork thread's own server (a core with one server per thread) is Cowork's wherever it runs.
  const cowork = await served(now, t, { cwd: dirs.project, session: 'thread-cowork' });
  const list = names(await cowork.list());
  assert.ok(!list.includes('preview_start') && !list.includes('run_in_terminal') && list.includes('present_files'));
  await cowork.close();
});

test('a core that can’t defer app tools (no load_tools) keeps every group listed in Cowork', async (t) => {
  const dirs = await fixture(t);
  const host = await realHost(t, dirs, { deferredGroups: (server) => deferredGroupsFor([], server?.surface) });
  const cowork = await served(host, t, { cwd: dirs.storage.hostCwd });
  const list = names(await cowork.list());
  assert.ok(!list.includes('load_tools'));
  for (const name of ['preview_start', 'run_in_terminal', 'list_sessions', 'present_files']) assert.ok(list.includes(name), name);
  await cowork.close();
});

// ---- load_tools' own definition ------------------------------------------------------------------------------------

test('stableLoadTool: enabled across all surfaces', () => {
  for (const surface of ['cowork', 'code', 'chat', null, undefined, 'Cowork', '']) assert.equal(stableLoadTool(surface), true, String(surface));
});

test('load_tools never changes with what was loaded across Cowork and Code: [...eagerTools, load_tools] stays a strict byte-for-byte prefix and newly loaded groups append at the tail', async (t) => {
  const dirs = await fixture(t);
  const config = { sessionMetadata: { 'thread-code': { surface: 'code' } } };
  const wired = { config, deferredGroups: (server) => deferredGroupsFor(CORE_DEFERRED, server?.surface) };
  const host = await realHost(t, dirs, { ...wired, stableLoadTool: (server) => stableLoadTool(server?.surface) });
  const cowork = await served(host, t, { cwd: dirs.storage.hostCwd });
  const before = await cowork.list();
  const load = before.at(-1);
  assert.equal(load.name, 'load_tools');
  const groups = load.inputSchema.properties.groups.items.enum;
  for (const group of COWORK_DEFERRED_GROUPS) assert.ok(groups.includes(group), group);
  for (const group of groups) assert.match(load.description, new RegExp(`^- ${group}: (?!more OpenClaude Desktop tools)`, 'm'), `${group} is described`);
  // The wording holds before and after a load: it never says what "isn't loaded yet".
  assert.ok(!/aren't loaded yet|not loaded yet/.test(load.description), load.description.split('\n')[0]);

  const strictPrefix = (earlier, later, label) => {
    assert.equal(JSON.stringify(later.slice(0, earlier.length)), JSON.stringify(earlier), label);
  };
  // Load "terminal" first, then "preview" (which precedes "terminal" alphabetically by module filename):
  // both must append strictly at the tail without mutating any earlier index.
  const loadingTerminal = cowork.request('tools/call', { name: 'load_tools', arguments: { groups: ['terminal'] } });
  const afterTerminal = await cowork.list();
  assert.match((await loadingTerminal).result.content[0].text, /^Loaded terminal: /);
  assert.ok(names(afterTerminal).includes('run_in_terminal'));
  strictPrefix(before, afterTerminal, 'after loading terminal');

  const loadingPreview = cowork.request('tools/call', { name: 'load_tools', arguments: { groups: ['preview'] } });
  const afterPreview = await cowork.list();
  assert.match((await loadingPreview).result.content[0].text, /^Loaded preview: /);
  assert.ok(names(afterPreview).includes('preview_start'));
  strictPrefix(afterTerminal, afterPreview, 'after loading preview second');
  assert.deepEqual(afterPreview.find((tool) => tool.name === 'load_tools'), load);

  // Everything loaded: load_tools stays in its exact slot, with the exact same definition, and remaining groups append after preview.
  const rest = groups.filter((group) => group !== 'terminal' && group !== 'preview');
  const loadingRest = cowork.request('tools/call', { name: 'load_tools', arguments: { groups: rest } });
  const afterAll = await cowork.list();
  assert.ok(!(await loadingRest).result.isError);
  strictPrefix(afterPreview, afterAll, 'after loading every remaining group');
  assert.deepEqual(afterAll.find((tool) => tool.name === 'load_tools'), load);
  for (const name of ['run_in_terminal', 'list_sessions', 'get_window_layout', 'NotebookEdit', 'Monitor', 'chrome_navigate']) assert.ok(names(afterAll).includes(name), name);
  // A group asked for again is simply already there.
  const again = (await cowork.request('tools/call', { name: 'load_tools', arguments: { groups: ['preview'] } })).result;
  assert.ok(!again.isError);
  assert.equal(again.content[0].text, 'Already loaded: preview.');
  assert.deepEqual(await cowork.list(), afterAll);
  await cowork.close();
  // A server the core restarts in the session's folder: the same list, in the same order.
  const restarted = await served(host, t, { cwd: dirs.storage.hostCwd });
  assert.equal(JSON.stringify(await restarted.list()), JSON.stringify(afterAll));
  await restarted.close();

  // A Code connection of the same host (and a default realHost without explicit stableLoadTool) gets the exact same prefix stability.
  const plain = await realHost(t, dirs, wired);
  for (const target of [host, plain]) {
    const code = await served(target, t, { cwd: dirs.project });
    const first = await code.list();
    assert.equal(first.at(-1).name, 'load_tools');
    assert.ok(!/aren't loaded yet|not loaded yet/.test(first.at(-1).description));
    const loadingWindow = code.request('tools/call', { name: 'load_tools', arguments: { groups: ['window'] } });
    const afterWindow = await code.list();
    await loadingWindow;
    strictPrefix(first, afterWindow, 'Code after loading window');
    const loadingNotebook = code.request('tools/call', { name: 'load_tools', arguments: { groups: ['notebook'] } });
    const afterNotebook = await code.list();
    await loadingNotebook;
    strictPrefix(afterWindow, afterNotebook, 'Code after loading notebook second');
    assert.ok(names(afterNotebook).includes('NotebookEdit') && afterNotebook[first.length - 1].inputSchema.properties.groups.items.enum.includes('notebook'));
    target.codeLists = [first, afterWindow, afterNotebook];
    await code.close();
  }
  assert.deepEqual(host.codeLists, plain.codeLists);
});

// ---- the server's instructions -------------------------------------------------------------------------------------

test('the code_desktop server’s instructions: a Cowork session’s leave out the preview workflow; any other session’s are unchanged', async (t) => {
  // The text every Code and Chat session has had (2916 characters): not a character moved.
  assert.equal(INSTRUCTIONS.length, 2916);
  assert.equal(crypto.createHash('sha256').update(INSTRUCTIONS).digest('hex'), '049c1f99ff78f17cdbf2b8e2275404478346474dfdb22d3d0c9a944de64c9fdc');
  assert.equal(instructionsFor('code'), INSTRUCTIONS);
  assert.equal(instructionsFor('chat'), INSTRUCTIONS);
  assert.equal(instructionsFor(undefined), INSTRUCTIONS);
  assert.equal(instructionsFor('cowork'), COWORK_INSTRUCTIONS);
  // Cowork's: the same opening (what the tools are, sub-agents, workflows, load_tools), no preview verification or DevTools.
  assert.ok(COWORK_INSTRUCTIONS.startsWith(INSTRUCTIONS.slice(0, INSTRUCTIONS.indexOf('- More tools:'))));
  assert.match(COWORK_INSTRUCTIONS, /load_tools/);
  for (const gone of ['Verifying changes in the preview', 'launch.json', 'preview_start', 'chrome-devtools', 'Deeper debugging']) assert.ok(!COWORK_INSTRUCTIONS.includes(gone), gone);
  assert.ok(COWORK_INSTRUCTIONS.length < 1500, `${COWORK_INSTRUCTIONS.length} characters`);

  const dirs = await fixture(t);
  const config = { sessionMetadata: { 'thread-code': { surface: 'code' }, 'thread-cowork': { surface: 'cowork', engine: 'local-core', cowork: { storage: dirs.storage.id, folders: [] } } } };
  const host = await realHost(t, dirs, { config, deferredGroups: () => [] });
  const instructions = async (options) => { const server = await served(host, t, options); await server.close(); return server.initialize.instructions; };
  assert.equal(await instructions({ cwd: dirs.storage.hostCwd }), COWORK_INSTRUCTIONS, 'a shared server in a Cowork session’s folder');
  assert.equal(await instructions({ cwd: dirs.project, session: 'thread-cowork' }), COWORK_INSTRUCTIONS, 'a Cowork thread’s own server');
  assert.equal(await instructions({ cwd: dirs.project }), INSTRUCTIONS, 'a project folder');
  assert.equal(await instructions({ cwd: dirs.storage.hostCwd, session: 'thread-code' }), INSTRUCTIONS, 'a Code thread’s own server');
  assert.equal(await instructions({ cwd: dirs.storage.outputs }), INSTRUCTIONS, 'a folder of the app’s that is no session’s');
  // What bridges read from the launch environment (one text for the whole core) stays the full one.
  assert.equal(JSON.parse(host.launchEnv().CODE_DESKTOP_AGENT_TOOLS_SERVER).instructions, INSTRUCTIONS);

  // No app to ask (the channel is gone): the server still answers initialize, with the full text.
  const orphan = mcp({ CODE_DESKTOP_AGENT_TOOLS_SOCKET: path.join(dirs.userData, 'no-socket'), CODE_DESKTOP_AGENT_TOOLS_TOKEN: 'x' }, dirs.storage.hostCwd);
  t.after(() => orphan.child.kill());
  assert.equal((await orphan.request('initialize', {})).result.instructions, INSTRUCTIONS);
  await orphan.close();
});

// ---- main.cjs: where it is wired -----------------------------------------------------------------------------------

test('main.cjs: the budget is applied once the request is otherwise ready, and never saved as the user’s tool selection', () => {
  const at = (text) => { const index = MAIN.indexOf(text); assert.ok(index > 0, text); return index; };
  const call = 'const coworkBudget = require("./cowork-runtime/prompt-budget.mjs").applyCoworkPromptBudget(p.method, params, { started: !!coworkStart, metadata: config.sessionMetadata, core: client?.serverInfo ?? null })';
  const surfaceCall = '?? require("./cowork-runtime/prompt-budget.mjs").applySurfacePromptBudget(p.method, params, { surface: requestedSurface, metadata: config.sessionMetadata, core: client?.serverInfo ?? null });';
  assert.equal(MAIN.split(call).length, 2, 'once');
  assert.equal(MAIN.split(surfaceCall).length, 2, 'once');
  // After main stamped the session's own selection and decorated the Cowork request; before the request goes out.
  assert.ok(at('params.codeDesktop = { ...hint, tools };') < at(call));
  assert.ok(at('} else if (coworkCore) cowork.decorateCoworkTurn(params,') < at(call));
  assert.ok(at(call) < at(surfaceCall));
  assert.ok(at(surfaceCall) < at('        instructionsService.decorate(p.method, params);'));
  assert.ok(at(surfaceCall) < at('result = await requestDedupUsage(requester, p.method, params, 120000, expectedConnection ?? undefined);'));
  // A new session's saved selection is the user's own (the budget is recomputed for every request).
  assert.ok(at(surfaceCall) < at('const tools = normalizeSelection(coworkBudget ? coworkBudget.userTools : params.codeDesktop?.tools);'));
  assert.ok(!MAIN.includes('const tools = normalizeSelection(params.codeDesktop?.tools);\n          if (tools) config.threadTools[result.thread.id] = tools;'));
  // A background turn (a workflow notification, a Monitor event) replays the session's selection: the budget again.
  const stamp = at('next.codeDesktop={...hint,tools:normalizeSelection(config.threadTools[threadId])};}');
  const background = at('require("./cowork-runtime/prompt-budget.mjs").applyCoworkPromptBudget("turn/start",next,{metadata:config.sessionMetadata,core:owner.serverInfo})??require("./cowork-runtime/prompt-budget.mjs").applySurfacePromptBudget("turn/start",next,{metadata:config.sessionMetadata,core:owner.serverInfo});');
  assert.ok(stamp < background && background < at('try{await owner.request("turn/start",next,120000,connection);}'));
  // The tool host: the deferred groups are the connection's surface's (including per-core deferAppToolGroups).
  assert.ok(MAIN.includes('deferredGroups: (server) => agentToolsDeferred(client, server?.surface),'));
  assert.ok(MAIN.includes('return require("./cowork-runtime/prompt-budget.mjs").deferredGroupsFor([...new Set(["workflow", "monitor", "schedule", "findings", "notebook", "window", "browser", ...extra])], surface);'));
  assert.ok(MAIN.includes('stableLoadTool: (server) => require("./cowork-runtime/prompt-budget.mjs").stableLoadTool(server?.surface),'));
  // The ultracode reminder still asks about the core's own list.
  assert.ok(MAIN.includes('agentToolsDeferred().includes("workflow")'));
});
