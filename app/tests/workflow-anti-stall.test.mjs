import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BASE = fs.existsSync('/private/tmp/claude-501') ? '/private/tmp/claude-501' : os.tmpdir();
const SANDBOX = fs.realpathSync(fs.mkdtempSync(path.join(BASE, 'wf-antistall-')));
test.after(() => fs.rmSync(SANDBOX, { recursive: true, force: true }));
const dir = (name) => fs.mkdtempSync(path.join(SANDBOX, name + '-'));

const R = '../third-party/codex-workflows-runner/src/';
const { AppServerClient } = await import(R + 'appServerClient.js');
const { codexAgent, isRetryable, toolStallTimeoutMs, wakeGraceTimeoutMs, antiStallEnabled } = await import(R + 'codexAgent.js');
const { toolStallWindowMs, wakeGraceWindowMs, createRuntime } = await import(R + 'runtime.js');
const { runHarnessWorkflow } = await import('../electron/workflow-harness.mjs');
const { resolveWorkflowSettings, applyWorkflowPatch, workflowRunnerEnv, WORKFLOW_DEFAULTS } = await import('../electron/prefs/workflow-settings.mjs');
const { workflowEvent, workflowAgentState } = await import('../src/workflow-progress-model.mjs');
const { dictionary } = await import('../electron/i18n/index.mjs');
const { createWorkflowService } = require('../electron/workflow-service.cjs');
const desktop = require('../electron/desktop-settings.cjs');

test('workflow anti-stall settings validate, resolve env overrides, keep default env minimal, and have zh-CN translations', () => {
  const def = resolveWorkflowSettings({});
  assert.equal(def.antiStall.value, true);
  assert.equal(def.keepAwakeLidClosed, false);
  assert.equal(def.agentStallTimeoutSec.value, WORKFLOW_DEFAULTS.agentStallTimeoutSec);
  assert.equal(def.wakeGraceSec.value, WORKFLOW_DEFAULTS.wakeGraceSec);
  // Default settings do not inject extra env vars (preserves baseline workflowRunnerEnv contract).
  const baseEnv = workflowRunnerEnv(def);
  assert.equal('CODE_DESKTOP_WORKFLOW_ANTI_STALL' in baseEnv, false);
  assert.equal('CODE_DESKTOP_WORKFLOW_STALL_MS' in baseEnv, false);
  assert.equal('CODE_DESKTOP_WORKFLOW_WAKE_GRACE_MS' in baseEnv, false);

  const next = applyWorkflowPatch({}, { workflowAntiStall: false, workflowKeepAwakeLidClosed: true, workflowAgentStallTimeoutSec: 300, workflowWakeGraceSec: 45 });
  assert.deepEqual(next, { workflowAntiStall: false, workflowKeepAwakeLidClosed: true, workflowAgentStallTimeoutSec: 300, workflowWakeGraceSec: 45 });
  assert.throws(() => applyWorkflowPatch({}, { workflowAntiStall: 'yes' }), /Invalid workflowAntiStall/);
  assert.throws(() => applyWorkflowPatch({}, { workflowAgentStallTimeoutSec: 10 }), /from 60 to 3600/);
  assert.throws(() => applyWorkflowPatch({}, { workflowWakeGraceSec: 5 }), /from 15 to 600/);

  const customEnv = workflowRunnerEnv(resolveWorkflowSettings({ config: next }));
  assert.equal(customEnv.CODE_DESKTOP_WORKFLOW_ANTI_STALL, '0');
  assert.equal(customEnv.CODE_DESKTOP_WORKFLOW_STALL_MS, '300000');
  assert.equal(customEnv.CODE_DESKTOP_WORKFLOW_WAKE_GRACE_MS, '45000');

  // Env wins over saved config
  const fromEnv = resolveWorkflowSettings({ config: next, env: { CODE_DESKTOP_WORKFLOW_ANTI_STALL: '1', CODE_DESKTOP_WORKFLOW_STALL_MS: '120000', CODE_DESKTOP_WORKFLOW_WAKE_GRACE_MS: '30000' } });
  assert.equal(fromEnv.antiStall.value, true);
  assert.equal(fromEnv.antiStall.source, 'env');
  assert.equal(fromEnv.agentStallTimeoutSec.value, 120);
  assert.equal(fromEnv.wakeGraceSec.value, 30);

  // Runner helper env parsing
  assert.equal(antiStallEnabled({ CODE_DESKTOP_WORKFLOW_ANTI_STALL: '0' }), false);
  assert.equal(toolStallTimeoutMs({ CODE_DESKTOP_WORKFLOW_ANTI_STALL: '0' }), 0);
  assert.equal(wakeGraceTimeoutMs({ CODE_DESKTOP_WORKFLOW_ANTI_STALL: '0' }), 0);
  assert.equal(toolStallWindowMs({ CODE_DESKTOP_WORKFLOW_TOOL_STALL_MS: '12345' }), 12345);
  assert.equal(wakeGraceWindowMs({ CODE_DESKTOP_WORKFLOW_WAKE_GRACE_MS: '25000' }), 25000);

  // zh-CN completeness for all new strings
  const zh = dictionary('zh-CN');
  for (const key of [
    'Workflow stall protection',
    'Keep Mac awake with lid closed during workflows',
    'Agent stall timeout (s)',
    'Post-wake grace period (s)',
  ]) {
    assert.ok(zh[key] && zh[key] !== key, `Missing zh-CN translation for: ${key}`);
  }
});

test('desktop-settings: workflowKeepAwakeLidClosed protects running workflows (both host runner & native model workflows) with thermal shutoff', () => {
  const config = {
    threadIds: ['t'],
    archivedThreadIds: [],
    keepAwake: false,
    keepAwakeOnBattery: false,
    keepAwakeLidClosed: false,
    workflowAntiStall: true,
    workflowKeepAwakeLidClosed: true,
    completeNotifications: 'off',
    notificationSound: 'none',
  };
  let battery = true, thermal = 'nominal', blockerId = 0, lidActive = false;
  const blockerStarts = [], lidEvents = [], notices = [];
  const pm = new EventEmitter();
  pm.isOnBatteryPower = () => battery;
  pm.getCurrentThermalState = () => thermal;
  class Notice extends EventEmitter {
    static isSupported() { return true; }
    constructor(o) { super(); notices.push(o); }
    show() {}
    close() {}
  }
  const svc = desktop.createDesktopSettings({
    app: { dock: { setBadge() {}, bounce() {} }, getLoginItemSettings: () => ({ openAtLogin: false }) },
    powerMonitor: pm,
    powerSaveBlocker: { start: (mode) => { const id = ++blockerId; blockerStarts.push(mode); return id; }, stop() {} },
    Notification: Notice,
    getConfig: () => config,
    getClient: () => null,
    sessionOperations: { assertAvailable() {}, reserveMessage: () => () => {} },
    save() {},
    emit() {},
    getWindow: () => null,
    gitStatus: async () => ({}),
    lidBlocker: {
      isActive: () => lidActive,
      start() { lidActive = true; lidEvents.push('start'); },
      stop(o = {}) { if (!lidActive) return; lidActive = false; lidEvents.push(o.sync ? 'stop-sync' : 'stop'); },
    },
  });
  svc.start();

  // Ordinary non-workflow turn on battery does NOT engage workflow lid blocker
  svc.observe({ method: 'turn/started', params: { threadId: 't', turn: { id: 'u1' } } });
  assert.equal(svc.snapshot().lidActive, false);
  assert.equal(svc.snapshot().powerActive, false);
  svc.observe({ method: 'turn/completed', params: { threadId: 't', turn: { id: 'u1', status: 'completed' } } });

  // Host dynamic workflow running engages display-sleep blocker + lidBlocker even on battery
  svc.observe({ kind: 'workflow', run: { id: 'wf_1', threadId: 't', status: 'running' } });
  assert.equal(svc.snapshot().powerActive, true);
  assert.equal(svc.snapshot().powerMode, 'prevent-display-sleep');
  assert.equal(svc.snapshot().lidActive, true);

  // Thermal serious disables lid wake and notifies user
  thermal = 'serious';
  pm.emit('thermal-state-change', { state: 'serious' });
  assert.equal(svc.snapshot().lidActive, false);
  assert.equal(notices.length, 1);

  thermal = 'nominal';
  pm.emit('thermal-state-change', { state: 'nominal' });
  assert.equal(svc.snapshot().lidActive, true);

  // Settling the workflow releases lidBlocker cleanly
  svc.observe({ kind: 'workflow', run: { id: 'wf_1', threadId: 't', status: 'completed' } });
  assert.equal(svc.snapshot().lidActive, false);
  assert.equal(svc.snapshot().powerActive, false);

  // Native core workflow (e.g. Antigravity run_workflow) also engages workflowKeepAwakeLidClosed
  svc.observe({
    method: 'item/started',
    params: { threadId: 't', turnId: 'u2', item: { id: 'wf-call', type: 'dynamicToolCall', status: 'inProgress', workflowRun: { id: 'wf-native', status: 'running', background: true } } },
  });
  assert.equal(svc.snapshot().lidActive, true);
  // Turning workflowAntiStall off releases workflow lid wake
  config.workflowAntiStall = false;
  svc.power();
  assert.equal(svc.snapshot().lidActive, false);
  svc.dispose();
});

test('AppServerClient.probeHealth detects a wedged app-server after wake and shuts down transport so waiters unblock', async () => {
  const server = path.join(dir('wedge'), 'wedged.mjs');
  fs.writeFileSync(server, `import readline from 'node:readline';
readline.createInterface({ input: process.stdin }).on('line', line => {
  const m = JSON.parse(line);
  if (m.method === 'initialize') process.stdout.write(JSON.stringify({ id: m.id, result: { userAgent: 'fixture' } }) + '\\n');
  // Intentionally ignore model/list to simulate a wedged post-sleep stdio pipe
});\n`);
  const client = new AppServerClient({ command: process.execPath, args: [server] });
  await client.connect();
  const waitErr = client.waitForNotification(() => false, 0).then(() => null, (e) => e);
  const wakes = [];
  client.on('wake', (info) => wakes.push(info));
  client.notifyWake({ source: 'resume', sleptMs: 60_000 });
  assert.equal(wakes.length, 1);
  assert.equal(wakes[0].source, 'resume');

  const ok = await client.probeHealth(120);
  assert.equal(ok, false);
  assert.equal(client.readyState, 'disconnected');
  const err = await waitErr;
  assert.ok(err instanceof Error);
  assert.match(err.message, /app-server disconnected/);
  assert.equal(isRetryable(err), true, 'health-probe disconnect must be retryable by codexAgent');
});

test('codexAgent retries cleanly on post-wake stall and bounded tool-stall errors', async () => {
  assert.equal(isRetryable(new Error('Agent turn stalled after system wake (no progress within 90000ms)')), true);
  assert.equal(isRetryable(new Error('Agent tool execution stalled after 900000ms without progress')), true);
});

test('runtime.notifyWake restarts only a silent in-flight agent after wakeGraceMs and preserves progress', async () => {
  let attempt = 0;
  const rt = createRuntime({
    runAgent: async (prompt, opts) => {
      attempt++;
      if (attempt === 1) {
        // Simulate a hung tool call that never emits another notification after system wake
        opts.onActivity?.({ activeTools: 1, toolCalls: 1, lastToolName: 'commandExecution' });
        await new Promise((_, reject) => {
          opts.signal.addEventListener('abort', () => reject(new Error(String(opts.signal.reason || 'aborted'))), { once: true });
        });
      }
      opts.onProgress?.('recovered output');
      return 'RECOVERED_OK';
    },
    defaults: {},
  });
  const pending = rt.agent('do work', { label: 'stuck-worker', stallMs: 60_000, toolStallMs: 60_000, wakeGraceMs: 60 });
  await new Promise((r) => setTimeout(r, 25));
  rt.notifyWake({ source: 'resume', sleptMs: 30_000 });
  const result = await pending;
  assert.equal(result, 'RECOVERED_OK');
  assert.equal(attempt, 2, 'stalled agent was restarted once after wake grace elapsed');
  await rt.finalize();
});

test('workflow-harness aborts a silent hosted workflow after system wake instead of hanging for 24.8 days', async () => {
  const workDir = dir('hosted-wake');
  const client = new EventEmitter();
  client.request = async (method) => {
    if (method === 'codeDesktop/diagnostics') return { workflowExecute: true };
    if (method === 'thread/start') return { thread: { id: 'th-1' } };
    if (method === 'codeDesktop/workflow/startScript') return { runId: 'r-1', attemptId: 'a-1' };
    if (method === 'codeDesktop/workflow/releaseScript') return {};
    if (method === 'codeDesktop/workflow/scriptResult') return new Promise(() => {}); // hangs forever
    return {};
  };
  client.startThread = (p) => client.request('thread/start', p);
  client.probeHealth = async () => false;

  const p = runHarnessWorkflow(client, { directory: workDir, cwd: workDir, source: 'return 1;', access: 'read-only', wakeGraceMs: 50 }, () => {}, () => {});
  await new Promise((r) => setTimeout(r, 25));
  client.emit('wake', { source: 'resume' });
  await assert.rejects(p, /Hosted workflow stalled after system wake/);
});

test('workflow-service watchdog forwards power events, ignores sleep duration, and auto-resumes a frozen child from journal', async () => {
  const root = dir('wf-svc'), cwd = fs.realpathSync(dir('cwd')), script = path.join(cwd, 'recover.workflow.js');
  fs.writeFileSync(script, 'export const meta = { name: "rec", description: "auto recover" };\nreturn "ok";\n');

  let clock = 1_000_000;
  let tickFn = null;
  const children = [];
  const spawn = () => {
    const child = new EventEmitter();
    child.pid = 0; // avoid killing real PIDs in unit test
    child.stderr = new EventEmitter();
    child.sent = [];
    child.send = (msg) => child.sent.push(msg);
    children.push(child);
    return child;
  };

  const settled = [];
  const events = [];
  const service = createWorkflowService({
    root,
    getConfig: () => ({ threadIds: ['t1'], cwd, workflowAntiStall: true }),
    emit: (e) => events.push(e),
    command: 'unused',
    version: '0',
    spawn,
    enabled: () => true,
    antiStall: () => true,
    onSettled: (run) => settled.push(run.status),
    watchdog: {
      now: () => clock,
      setInterval: (fn) => { tickFn = fn; return { unref() {} }; },
      clearInterval: () => { tickFn = null; },
      heartbeatTimeoutMs: 90_000,
      postWakeStallMs: 120_000,
      watchdogIntervalMs: 15_000,
      maxAutoRecoveries: 2,
    },
  });

  const run = await service.start({ threadId: 't1', file: script });
  assert.equal(children.length, 1);
  // Seed a journal so the run is resumable (as real runs create on startup)
  fs.writeFileSync(path.join(root, run.id, 'journal.jsonl'), '');

  // Child sends initial heartbeat
  children[0].emit('message', { heartbeat: true, at: clock });

  // Simulate 1-hour lid-closed OS sleep: suspend -> +3600s -> resume
  service.notifyPower('suspend', clock);
  clock += 3_600_000;
  tickFn?.(); // suspended -> MUST NOT trigger false stall
  assert.equal(children.length, 1);

  service.notifyPower('resume', clock);
  assert.ok(children[0].sent.some((m) => m?.type === 'power' && m.event === 'resume' && m.sleptMs === 3_600_000));

  // Immediately after wake: heartbeat baseline was refreshed -> still NOT stalled
  clock += 30_000;
  tickFn?.();
  assert.equal(children.length, 1);

  // Now child freezes (stops sending heartbeats) past heartbeatTimeoutMs (90s)
  clock += 100_000;
  tickFn?.();
  // Simulate wedged child exiting after watchdog SIGTERM
  children[0].emit('close', null, 'SIGTERM');
  await new Promise((r) => setTimeout(r, 30));

  assert.equal(children.length, 2, 'watchdog automatically spawned a resumed child');
  assert.equal(children[1].sent[0].resume, true, 'resumed child runs with resume=true to replay journal');
  assert.equal(settled.length, 0, 'intermediate recovery exit did not falsely settle the workflow as failed');

  // Resumed child finishes cleanly
  children[1].emit('message', { event: { type: 'result', result: 'ok' }, at: clock });
  children[1].emit('close', 0, null);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(settled, ['completed']);
  assert.equal(service.get(run.id).status, 'completed');
  await service.dispose();
});

test('workflow-progress-model surfaces wake/recovery logs in compatibilityNotes and marks long-silent tools as stalled after 10m', () => {
  let run = { id: 'w1', startedAt: 0, workflowProgress: [] };
  run = workflowEvent(run, { type: 'log', message: 'System woke from sleep (resume, ~120s) — checking workflow agents and connection health.' }, 10);
  run = workflowEvent(run, { type: 'log', message: 'Workflow stalled (runner heartbeat lost) — automatically resuming from saved progress (1/2)…' }, 20);
  assert.equal(run.compatibilityNotes.length, 2);
  assert.match(run.compatibilityNotes[0], /System woke from sleep/);
  assert.match(run.compatibilityNotes[1], /automatically resuming from saved progress/);

  const toolAgent = { state: 'progress', activeTools: 1, lastProgressAt: 1000, progressSupported: true };
  assert.equal(workflowAgentState(toolAgent, 101_000), 'running', 'normal 100s tool stays running');
  assert.equal(workflowAgentState(toolAgent, 602_000), 'stalled', 'tool silent >10m surfaces as stalled');
});

test('antigravityWorkflowRun reads static phases from ScriptPath and preserves upcoming phases across dynamic f-string phases', async () => {
  const { antigravityWorkflowRun, antigravityWorkflowFromProgress } = await import('../../harness/packages/acp-bridge/src/agents/antigravity.js');
  const tmp = dir('agy-wf-phases');
  const scriptPath = path.join(tmp, 'verify_flow.py');
  fs.writeFileSync(
    scriptPath,
    [
      'phase("0. Resume Checkpoints")',
      'phase(f"1. Dynamic Verify ({count} items)")',
      'phase("2. Full Unit Test Suite")',
      'phase("3A. Standalone Post-Fix Sweep")',
      'phase("4. Final Report")',
    ].join('\n'),
  );

  const initial = antigravityWorkflowRun({
    toolCallId: 'call-1',
    rawInput: { ScriptPath: scriptPath, Description: 'Resumed Final Verify' },
  }, null, { time: 1000 });

  assert.deepEqual(
    initial.workflowProgress.filter((p) => p.type === 'workflow_phase').map((p) => p.title),
    ['0. Resume Checkpoints', '2. Full Unit Test Suite', '3A. Standalone Post-Fix Sweep', '4. Final Report'],
  );

  // Runtime reaches Phase 0, dynamic Phase 1 (done), and Phase 2 (1 done agent) while still running npm test:
  const updated = antigravityWorkflowFromProgress(
    initial,
    {
      status: 2, // STEP_STATUS_RUNNING
      groups: [
        { title: '0. Resume Checkpoints', agents: [] },
        { title: '1. Dynamic Verify (12 items)', agents: [{ id: 'a1', label: 'Verify-1' }] },
        { title: '2. Full Unit Test Suite', agents: [{ id: 'a2', label: 'Stabilize Tests' }] },
      ],
    },
    (id) => ({ state: 'completed', tokens: 1000, toolCalls: 2, startedAt: 2000, lastAt: 5000 }),
    { time: 6000 },
  );

  const phases = updated.workflowProgress.filter((p) => p.type === 'workflow_phase').sort((a, b) => a.index - b.index);
  assert.deepEqual(
    phases.map((p) => [p.index, p.title]),
    [
      [0, '0. Resume Checkpoints'],
      [1, '1. Dynamic Verify (12 items)'],
      [2, '2. Full Unit Test Suite'],
      [3, '3A. Standalone Post-Fix Sweep'],
      [4, '4. Final Report'],
    ],
    'dynamic f-string Phase 1 sits ahead of upcoming static phases 3A and 4 so Up next stays visible',
  );
  const a1 = updated.workflowProgress.find((p) => p.id === 'a1');
  const a2 = updated.workflowProgress.find((p) => p.id === 'a2');
  assert.equal(a1.phaseIndex, 1);
  assert.equal(a2.phaseIndex, 2);

  // Phase 3A begins with a newly spawned running agent whose child DB has not flushed yet (!fact):
  const phase3 = antigravityWorkflowFromProgress(
    updated,
    {
      status: 2,
      groups: [
        { title: '0. Resume Checkpoints', agents: [] },
        { title: '1. Dynamic Verify (12 items)', agents: [{ id: 'a1', label: 'Verify-1' }] },
        { title: '2. Full Unit Test Suite', agents: [{ id: 'a2', label: 'Stabilize Tests' }] },
        { title: '3A. Standalone Post-Fix Sweep', agents: [{ id: 'a3', label: 'PostFix-01', runnerState: 'running' }] },
      ],
    },
    (id) => (id === 'a3' ? null : { state: 'completed', tokens: 1000, toolCalls: 2, startedAt: 2000, lastAt: 5000 }),
    { time: 9000 },
  );
  const a3 = phase3.workflowProgress.find((p) => p.id === 'a3');
  assert.equal(a3.phaseIndex, 3);
  assert.equal(a3.state, 'progress', 'newly started runnerState=running agent shows running immediately before child DB flushes');
  assert.equal(a3.startedAt, 9000);
});
