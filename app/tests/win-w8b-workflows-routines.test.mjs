// W8B Windows bug fixes: workflows, routines, environments, /btw, session rail meta, and session operations.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const workflowService = require('../electron/workflow-service.cjs');
const { createWorkflowToolService } = require('../electron/workflow-tool-service.cjs');
const { createLocalEnvironment } = require('../electron/local-environment.cjs');
const { createBtwSessions, parentRefusal } = require('../electron/btw-sessions.cjs');
const railMeta = require('../electron/session-rail-meta.cjs');
const { createSessionOperations, forkFolder } = require('../electron/session-operations.cjs');
const processTree = require('../electron/process-tree.cjs');

const { projectWorkflowDirs, CLAUDE_WORKFLOW_FOLDER } = await import('../electron/workflow-tool-model.mjs');
const { createLocalRoutines, isScratchCwd, routineFolders } = await import('../electron/local-routines.mjs');
const { COMMAND_APPROVAL, createRoutineApprovals, routineApprovalRule, sameRule, storedRule } = await import('../electron/routine-approvals.mjs');
const { createSavedEnvironments } = await import('../electron/saved-environments.mjs');
const { runWorkflowSource } = await import('../third-party/codex-workflows-runner/src/runWorkflow.js');
const { createSharedBudget, joinSharedBudget } = await import('../third-party/codex-workflows-runner/src/shared-budget.js');
const { projectAgentDirs } = await import('../third-party/codex-workflows-runner/src/agentTypes.js');
const { AppServerClient } = await import('../third-party/codex-workflows-runner/src/appServerClient.js');

const REMOTE = [
  '\\\\attacker.example\\share\\wf.js',
  '//attacker.example/share/wf.js',
  '\\\\?\\UNC\\attacker.example\\share\\wf.js',
  '\\\\.\\pipe\\evil',
  '\\\\?\\C:\\temp\\wf.js',
];

async function spyFs(run) {
  const names = ['realpath', 'stat', 'lstat', 'readFile', 'readdir'];
  const calls = [];
  const saved = [];
  for (const name of names) {
    for (const [owner, key] of [[fsp, name], [fs, `${name}Sync`]]) {
      const original = owner[key];
      if (typeof original !== 'function') continue;
      saved.push([owner, key, original]);
      const spy = function (...args) { calls.push([key, String(args[0])]); return original.apply(this, args); };
      if (original.native) spy.native = function (...args) { calls.push([`${key}.native`, String(args[0])]); return original.native.apply(this, args); };
      owner[key] = spy;
    }
  }
  try { await run(); } finally { for (const [owner, key, original] of saved) owner[key] = original; }
  return calls;
}

function makeTempDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function fakeFork(seen) {
  return (file, args, options) => {
    const child = new EventEmitter();
    child.pid = 4242;
    child.connected = true;
    child.send = (message) => {
      seen.message = message;
      setTimeout(() => child.emit('exit', 1, null), 5);
      setTimeout(() => child.emit('close', 1, null), 6);
      return true;
    };
    child.disconnect = () => { child.connected = false; };
    seen.options = options;
    return child;
  };
}

// ---------------------------------------------------------------------------
// R1:D9-01 (P0): Pre-approval Windows UNC/device path refusal & ~\ expansion
// ---------------------------------------------------------------------------
test('R1:D9-01: workflow-tool-service.launch refuses Windows UNC/device scriptPath before fs syscalls and before approval', async (t) => {
  const root = makeTempDir(t, 'w8b-d901-tool-');
  let approvalCalls = 0;
  let startCalls = 0;
  const service = createWorkflowToolService({
    workflowService: { start: async () => { startCalls++; return { id: 'wf_1', transcriptDir: root }; } },
    getConfig: () => ({ threadIds: ['s1'], cwd: root, model: 'fixture' }),
    updateConfig: () => {},
    settings: () => ({ enabled: true, rules: [] }),
    dataRoot: path.join(root, 'sessions'),
    home: root,
    requestApproval: async () => { approvalCalls++; return true; },
    startTurn: async () => {},
    platform: 'win32',
  });

  for (const remote of REMOTE) {
    const calls = await spyFs(async () => {
      await assert.rejects(
        () => service.launch({ scriptPath: remote }, { sessionId: 's1', cwd: root }),
        /network or device path/,
        remote,
      );
    });
    assert.deepEqual(calls, [], `${remote}: must not touch fs`);
  }
  assert.equal(approvalCalls, 0, 'must never prompt approval for refused UNC/device paths');
  assert.equal(startCalls, 0);

  // ~\ expansion on Windows resolves under home, not <cwd>\~\...
  const winHome = 'C:\\Users\\Alice';
  const winCwd = 'C:\\Work\\Repo';
  const seenStat = [];
  const origStatSync = fs.statSync;
  fs.statSync = function (target, ...rest) {
    seenStat.push(String(target));
    const err = new Error('ENOENT');
    err.code = 'ENOENT';
    throw err;
  };
  try {
    const winService = createWorkflowToolService({
      workflowService: { start: async () => ({ id: 'wf_1', transcriptDir: root }) },
      getConfig: () => ({ threadIds: ['s1'], cwd: winCwd, model: 'fixture' }),
      updateConfig: () => {},
      settings: () => ({ enabled: true, rules: [] }),
      dataRoot: 'C:\\Users\\Alice\\AppData\\sessions',
      home: winHome,
      requestApproval: async () => true,
      startTurn: async () => {},
      platform: 'win32',
    });
    await assert.rejects(() => winService.launch({ scriptPath: '~\\scripts\\demo.js' }, { sessionId: 's1', cwd: winCwd }), /not found/);
    assert.equal(seenStat[0], 'C:\\Users\\Alice\\scripts\\demo.js');
  } finally {
    fs.statSync = origStatSync;
  }
});

test('R1:D9-01: workflow-service.start refuses Windows UNC/device file even with inline source and refuses UNC cwd', async (t) => {
  const root = makeTempDir(t, 'w8b-d901-svc-');
  const seen = {};
  const runner = workflowService.createWorkflowService({
    root: path.join(root, 'runs'),
    getConfig: () => ({ threadIds: ['t'], cwd: root, dynamicWorkflows: true }),
    emit() {},
    version: 'test',
    platform: 'win32',
    spawn: fakeFork(seen),
    killProcessTree: () => true,
  });
  t.after(() => runner.dispose());

  for (const remote of REMOTE) {
    await assert.rejects(
      () => runner.start({ threadId: 't', file: remote, source: 'export const meta={name:"a",description:"b"}; return 1', persistScript: true, origin: 'tool' }),
      /Select a workflow file on this computer/,
      `inline file=${remote}`,
    );
    await assert.rejects(
      () => runner.start({ threadId: 't', file: 'local.js', cwd: remote, source: 'export const meta={name:"a",description:"b"}; return 1' }),
      /Select a workflow file on this computer/,
      `cwd=${remote}`,
    );
  }
});

test('R1:D9-01: nested workflow({ scriptPath }) in runtime.js refuses Windows UNC/device paths before readFile', async (t) => {
  const root = makeTempDir(t, 'w8b-d901-nested-');
  for (const remote of REMOTE) {
    const calls = await spyFs(async () => {
      await assert.rejects(
        () => runWorkflowSource(
          `export const meta = { name: "outer", description: "Outer" }; return await workflow({ scriptPath: ${JSON.stringify(remote)} });`,
          { defaults: { cwd: root }, platform: 'win32' },
        ),
        /network or device path/,
        remote,
      );
    });
    assert.deepEqual(calls.filter(([, arg]) => /attacker|pipe|\\\?\\/.test(arg)), [], `${remote}: no fs call`);
  }

  // Local nested scriptPath still works.
  const nestedFile = path.join(root, 'inner.js');
  await fsp.writeFile(nestedFile, 'export const meta = { name: "inner", description: "Inner" }; return 42;');
  const result = await runWorkflowSource(
    `export const meta = { name: "outer", description: "Outer" }; return await workflow({ scriptPath: ${JSON.stringify(nestedFile)} });`,
    { defaults: { cwd: root }, platform: 'win32' },
  );
  assert.equal(result, 42);
});

// ---------------------------------------------------------------------------
// R1:D9-02 & R1:D1-03 (P1): workflow-child.mjs processTree import & AppServerClient terminate
// ---------------------------------------------------------------------------
test('R1:D9-02 / R1:D1-03: workflow-child.mjs imports processTree and AppServerClient logs/falls back on terminate failure', async (t) => {
  const childSource = await fsp.readFile(new URL('../electron/workflow-child.mjs', import.meta.url), 'utf8');
  assert.match(childSource, /import\s+processTree\s+from\s+['"]\.\/process-tree\.cjs['"]/);
  // Verify ESM default import of process-tree.cjs resolves killTree and invokes taskkill /T /F on win32 without ReferenceError.
  const { default: processTreeEsm } = await import('../electron/process-tree.cjs');
  assert.equal(typeof processTreeEsm.killTree, 'function');
  const killed = [];
  assert.equal(
    processTreeEsm.killTree(43210, 'SIGKILL', { platform: 'win32', run: (cmd, args, opts) => killed.push({ cmd, args, opts }) }),
    true,
  );
  assert.deepEqual(killed, [{ cmd: 'taskkill', args: ['/pid', '43210', '/T', '/F'], opts: { windowsHide: true } }]);

  // Verify real workflow-child.mjs boots cleanly in ESM with its new processTree + fsPaths imports and runs a nested workflow.
  const childRoot = makeTempDir(t, 'w8b-d902-child-');
  const innerFile = path.join(childRoot, 'inner.js');
  await fsp.writeFile(innerFile, 'export const meta = { name: "inner", description: "Inner" }; return "ok-nested";');
  const runner = workflowService.createWorkflowService({
    root: path.join(childRoot, 'runs'),
    getConfig: () => ({ threadIds: ['t'], cwd: childRoot, dynamicWorkflows: true }),
    emit() {},
    command: '/does/not/exist',
    version: 'test',
  });
  t.after(() => runner.dispose());
  const outerFile = path.join(childRoot, 'outer.js');
  await fsp.writeFile(outerFile, `export const meta = { name: "outer", description: "Outer" }; return await workflow({ scriptPath: ${JSON.stringify(innerFile)} });`);
  const run = await runner.start({ threadId: 't', file: outerFile, plan: true });
  let settled;
  for (let i = 0; i < 400; i++) {
    settled = (await runner.list('t')).find((r) => r.id === run.id);
    if (settled?.status !== 'running') break;
    await new Promise((r) => setTimeout(r, 15));
  }
  assert.equal(settled?.status, 'completed', settled?.summary);
  assert.equal(settled?.result, 'ok-nested');

  // Verify AppServerClient.shutdown() logs unexpected terminate errors instead of silently swallowing, and falls back to child.kill.
  const data = makeTempDir(t, 'w8b-d902-client-');
  const saved = process.env.CODE_DESKTOP_DATA;
  process.env.CODE_DESKTOP_DATA = data;
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  let called = 0;
  const client = new AppServerClient({
    command: path.join(import.meta.dirname, 'fixtures/codex-server.cjs'),
    args: [],
    cwd: data,
    clientInfo: { name: 'test', version: '0' },
    terminate: () => {
      called++;
      throw new ReferenceError('simulated terminate failure');
    },
  });
  try {
    await client.connect();
    await client.shutdown();
    assert.ok(called >= 1);
    assert.ok(warnings.some((w) => /simulated terminate failure/.test(w)), 'unexpected terminate error must be logged');

    // Verify returning false from terminate (e.g. killTree failure) falls back to child.kill cleanly.
    const client2 = new AppServerClient({
      command: path.join(import.meta.dirname, 'fixtures/codex-server.cjs'),
      args: [],
      cwd: data,
      clientInfo: { name: 'test', version: '0' },
      terminate: () => false,
    });
    await client2.connect();
    await client2.shutdown();
    assert.equal(client2.readyState, 'disconnected');
  } finally {
    console.warn = origWarn;
    if (saved === undefined) delete process.env.CODE_DESKTOP_DATA; else process.env.CODE_DESKTOP_DATA = saved;
  }
});

// ---------------------------------------------------------------------------
// R1:D9-03 (P1): PSExecutionPolicyPreference=Bypass & normalized Windows env in workflow-service
// ---------------------------------------------------------------------------
test('R1:D9-03: workflow-service sets PSExecutionPolicyPreference=Bypass and normalizes env on Windows; macOS unchanged', async (t) => {
  const root = makeTempDir(t, 'w8b-d903-');
  const file = path.join(root, 'demo.workflow.js');
  await fsp.writeFile(file, 'export const meta={name:"demo",description:"Demo"}; return 1;');

  const launchOnce = async ({ platform, coreEnv = {}, runnerExtraEnv = {} }) => {
    const seen = {};
    const spawnCalls = [];
    const runner = workflowService.createWorkflowService({
      root: path.join(root, `runs-${Math.random().toString(36).slice(2)}`),
      getConfig: () => ({ threadIds: ['t'], cwd: root, dynamicWorkflows: true }),
      emit() {},
      core: () => ({ command: 'C:\\bin\\node.exe', args: ['bridge.mjs'], env: coreEnv }),
      runnerEnv: () => runnerExtraEnv,
      version: 'test',
      platform,
      spawn: fakeFork(seen),
      killProcessTree: () => true,
      spawnCommand: (cmd, args, opts) => { spawnCalls.push(opts); return { command: cmd, args, options: { windowsHide: true, ...opts } }; },
    });
    try {
      const run = await runner.start({ threadId: 't', file });
      for (let i = 0; i < 200 && (await runner.list('t')).find((r) => r.id === run.id)?.status === 'running'; i++) {
        await new Promise((r) => setTimeout(r, 5));
      }
      return { seen, spawnCalls };
    } finally {
      await runner.dispose();
    }
  };

  // Windows: sets PSExecutionPolicyPreference=Bypass, normalizes Path/PATH collision, strips AGENT_TOOLS_ENV case-insensitively.
  const win = await launchOnce({
    platform: 'win32',
    coreEnv: { Path: 'C:\\Old', PATH: 'C:\\New', code_desktop_agent_tools_token: 'secret' },
  });
  assert.equal(win.seen.options.env.PSExecutionPolicyPreference, 'Bypass');
  const pathKeys = Object.keys(win.seen.options.env).filter((k) => k.toUpperCase() === 'PATH');
  assert.equal(pathKeys.length, 1);
  assert.equal(win.seen.options.env[pathKeys[0]], 'C:\\New');
  assert.equal(Object.keys(win.seen.options.env).some((k) => k.toUpperCase() === 'CODE_DESKTOP_AGENT_TOOLS_TOKEN'), false);
  assert.equal(win.spawnCalls[0].env, win.seen.options.env);

  // Windows: preserves explicit user PSExecutionPolicyPreference regardless of key casing.
  const custom = await launchOnce({
    platform: 'win32',
    coreEnv: { psexecutionpolicypreference: 'RemoteSigned' },
  });
  const psKeys = Object.keys(custom.seen.options.env).filter((k) => k.toUpperCase() === 'PSEXECUTIONPOLICYPREFERENCE');
  assert.equal(psKeys.length, 1);
  assert.equal(custom.seen.options.env[psKeys[0]], 'RemoteSigned');

  // macOS: does NOT inject PSExecutionPolicyPreference.
  const mac = await launchOnce({ platform: 'darwin' });
  assert.equal('PSExecutionPolicyPreference' in mac.seen.options.env, false);
});

// ---------------------------------------------------------------------------
// R1:D9-04 (P1): shared-budget.js Windows retry + failure recovery + workflow-tool-service guards
// ---------------------------------------------------------------------------
test('R1:D9-04: shared-budget retries transient Windows EPERM/EBUSY/EACCES/ENOENT and clears failure on later record()', (t) => {
  const root = makeTempDir(t, 'w8b-d904-budget-');
  let renameFails = 2;
  let readFails = 2;
  const waits = [];
  const io = {
    platform: 'win32',
    delays: [1, 2, 3],
    wait: (ms) => waits.push(ms),
    renameSync: (from, to) => {
      if (renameFails > 0) {
        renameFails--;
        const err = new Error('locked');
        err.code = renameFails === 1 ? 'EPERM' : 'EBUSY';
        throw err;
      }
      return fs.renameSync(from, to);
    },
    readFileSync: (file, enc) => {
      if (readFails > 0) {
        readFails--;
        const err = new Error('transient read');
        err.code = readFails === 1 ? 'EACCES' : 'ENOENT';
        throw err;
      }
      return fs.readFileSync(file, enc);
    },
  };

  const pool = createSharedBudget(root, 10, io);
  assert.equal(renameFails, 0);
  const child = joinSharedBudget(pool.descriptor, io);
  assert.equal(readFails, 0);
  assert.ok(waits.length >= 4);

  child.record(5);
  assert.equal(child.spent(), 15);
});

test('R1:D9-04: joinSharedBudget clears latched write failure once a subsequent record() succeeds and cleans up .tmp', (t) => {
  const root = makeTempDir(t, 'w8b-d904-latch-');
  const pool = createSharedBudget(root, 4, { platform: 'win32' });
  let shouldFail = false;
  const child = joinSharedBudget(pool.descriptor, {
    platform: 'win32',
    delays: [1],
    wait: () => {},
    renameSync: (from, to) => {
      if (shouldFail) {
        const err = new Error('busy');
        err.code = 'EPERM';
        throw err;
      }
      return fs.renameSync(from, to);
    },
  });

  shouldFail = true;
  child.record(9);
  assert.throws(() => child.spent(), /busy/);
  // Ensure failed .tmp files were cleaned up.
  assert.equal(fs.readdirSync(pool.descriptor.directory).some((n) => n.endsWith('.tmp')), false);

  shouldFail = false;
  child.record(12);
  assert.equal(child.spent(), 16, 'subsequent successful record() clears latched failure');
});

test('R1:D9-04: workflow-tool-service observe() and turnStart() survive transient shared-budget disk failures', async (t) => {
  const root = makeTempDir(t, 'w8b-d904-tool-');
  const scriptFile = path.join(root, 'ok.js');
  await fsp.writeFile(scriptFile, 'export const meta={name:"ok",description:"Ok"}; return 1;');
  const service = createWorkflowToolService({
    workflowService: { start: async () => ({ id: 'wf_1', transcriptDir: root }) },
    getConfig: () => ({ threadIds: ['s1'], cwd: root, model: 'fixture' }),
    updateConfig: () => {},
    settings: () => ({ enabled: true, rules: [] }),
    dataRoot: path.join(root, 'sessions'),
    home: root,
    requestApproval: async () => true,
    startTurn: async () => {},
    platform: 'win32',
  });

  await service.turnStart({ threadId: 's1', input: [{ type: 'text', text: 'run workflow +50k' }], cwd: root, model: 'fixture' }, { permission: 'plan', mode: 'code' });
  await service.launch({ scriptPath: scriptFile }, { sessionId: 's1', cwd: root });

  // Remove the shared budget directory to force EPERM/ENOENT on recordMain() and spent()
  await fsp.rm(path.join(root, 'sessions', 's1', 'workflows', 'budgets'), { recursive: true, force: true });

  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    // Must not throw out of observe() or turnStart()
    assert.doesNotThrow(() => service.observe({
      method: 'thread/tokenUsage/updated',
      params: { threadId: 's1', tokenUsage: { total: { outputTokens: 120 }, last: { outputTokens: 20 } } },
    }));
    await assert.doesNotReject(() => service.turnStart(
      { threadId: 's1', input: [{ type: 'text', text: 'next prompt' }], cwd: root, model: 'fixture' },
      { permission: 'plan', mode: 'code' },
    ));
    assert.ok(warnings.length >= 2);
  } finally {
    console.warn = origWarn;
  }
});

// ---------------------------------------------------------------------------
// R1:D9-06 (P2): renameSyncRetry / renameRetry in workflow-service, local-environment, saved-environments
// ---------------------------------------------------------------------------
test('R1:D9-06: workflow-service retries transient EPERM on persist/storeCompletionNotice and rolls back pre-fork persist failure', async (t) => {
  const root = makeTempDir(t, 'w8b-d906-wf-');
  const file = path.join(root, 'demo.js');
  await fsp.writeFile(file, 'export const meta={name:"demo",description:"Demo"}; return 1;');

  const origRename = fs.renameSync;
  let transientFails = 2;
  fs.renameSync = function (from, to) {
    if (transientFails > 0 && (to.endsWith('meta.json') || to.includes('completion-'))) {
      transientFails--;
      const err = new Error('transient lock');
      err.code = 'EPERM';
      throw err;
    }
    return origRename.call(this, from, to);
  };
  const seen = {};
  const runner = workflowService.createWorkflowService({
    root: path.join(root, 'runs'),
    getConfig: () => ({ threadIds: ['t'], cwd: root, dynamicWorkflows: true }),
    emit() {},
    version: 'test',
    platform: 'win32',
    spawn: fakeFork(seen),
    killProcessTree: () => true,
  });
  try {
    const run = await runner.start({ threadId: 't', file, taskId: 'w12345678' });
    assert.equal(transientFails, 0);
    for (let i = 0; i < 200 && (await runner.list('t')).find((r) => r.id === run.id)?.status === 'running'; i++) {
      await new Promise((r) => setTimeout(r, 5));
    }

    transientFails = 1;
    const noticePath = runner.storeCompletionNotice(run, 'done');
    assert.ok(noticePath && fs.existsSync(noticePath));
    assert.equal(transientFails, 0);

    // Permanent persist failure before fork must NOT leave a phantom running entry in runs.
    fs.renameSync = function (from, to) {
      if (to.endsWith('meta.json')) {
        const err = new Error('permanent lock');
        err.code = 'EIO';
        throw err;
      }
      return origRename.call(this, from, to);
    };
    await assert.rejects(() => runner.start({ threadId: 't', file }), /permanent lock/);
    const allRuns = await runner.list('t');
    assert.equal(allRuns.length, 1, 'failed persist must not insert phantom running run');
    assert.notEqual(allRuns[0].status, 'running');
  } finally {
    fs.renameSync = origRename;
    await runner.dispose();
  }
});

test('R1:D9-06: local-environment retries transient EPERM on save and cleans up .tmp on failure', async (t) => {
  const root = makeTempDir(t, 'w8b-d906-env-');
  const file = path.join(root, 'local-environment.bin');
  const safeStorage = {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from(s, 'utf8'),
    decryptString: (b) => b.toString('utf8'),
  };
  const envSvc = createLocalEnvironment({ file, safeStorage, platform: 'win32' });
  await envSvc.ready();

  const origRename = fs.renameSync;
  let fails = 2;
  fs.renameSync = function (from, to) {
    if (fails > 0 && to === file) {
      fails--;
      const err = new Error('locked');
      err.code = 'EBUSY';
      throw err;
    }
    return origRename.call(this, from, to);
  };
  try {
    const res = await envSvc.run({ op: 'save', variables: { FOO: 'bar' } });
    assert.equal(fails, 0);
    assert.deepEqual(res.variables, { FOO: 'bar' });

    // Permanent failure cleans up encrypted .tmp file.
    fs.renameSync = function (from, to) {
      if (to === file) { const err = new Error('perm fail'); err.code = 'EIO'; throw err; }
      return origRename.call(this, from, to);
    };
    await assert.rejects(() => envSvc.run({ op: 'save', variables: { FOO: 'baz' } }), /perm fail/);
    assert.equal(fs.readdirSync(root).some((n) => n.endsWith('.tmp')), false, 'encrypted .tmp must be removed');
  } finally {
    fs.renameSync = origRename;
  }
});

test('R1:D9-06: saved-environments retries transient EPERM on fs.promises.rename', async (t) => {
  const root = makeTempDir(t, 'w8b-d906-saved-');
  const file = path.join(root, 'saved-environments.json');
  const folder = path.join(root, 'ws');
  await fsp.mkdir(folder);
  const svc = createSavedEnvironments({ file, platform: 'win32' });

  const origRename = fsp.rename;
  let fails = 2;
  fsp.rename = async function (from, to) {
    if (fails > 0 && to === file) {
      fails--;
      const err = new Error('locked');
      err.code = 'EPERM';
      throw err;
    }
    return origRename.call(this, from, to);
  };
  try {
    const saved = await svc.run({ op: 'save', value: { name: 'Dev', target: { kind: 'local', cwd: folder } } });
    assert.equal(fails, 0);
    assert.equal(saved.environment.name, 'Dev');
    assert.equal(fs.existsSync(file), true);
  } finally {
    fsp.rename = origRename;
  }
});

// ---------------------------------------------------------------------------
// R1:D9-07 (P2): worktree.js git spawns pass windowsHide: true
// ---------------------------------------------------------------------------
test('R1:D9-07: workflows-runner worktree.js and codexVersion.js pass windowsHide: true', async () => {
  const wtSource = await fsp.readFile(new URL('../third-party/codex-workflows-runner/src/worktree.js', import.meta.url), 'utf8');
  assert.match(wtSource, /exec\("git",\s*args,\s*\{[^}]*windowsHide:\s*true[^}]*\}\)/);
  const verSource = await fsp.readFile(new URL('../third-party/codex-workflows-runner/src/codexVersion.js', import.meta.url), 'utf8');
  assert.match(verSource, /exec\("codex",\s*\["--version"\],\s*\{[^}]*windowsHide:\s*true[^}]*\}\)/);
});

// ---------------------------------------------------------------------------
// R1:D9-08 (P2): local-routines.mjs & routine-approvals.mjs Windows canonical path comparisons
// ---------------------------------------------------------------------------
test('R1:D9-08: local-routines handles case/slash/8.3 paths in isScratchCwd, revokeFolder, and update', async (t) => {
  const dataDir = makeTempDir(t, 'w8b-d908-routines-');
  const realMap = new Map([
    ['C:\\Users\\RUNNER~1\\Docs', 'C:\\Users\\runneradmin\\Docs'],
    ['C:\\Users\\RUNNER~1\\Repo', 'C:\\Users\\runneradmin\\Repo'],
  ]);
  const fakeRealpath = (p) => realMap.get(p) ?? p;

  // isScratchCwd matches case & separator variants on win32
  assert.equal(
    isScratchCwd({ kind: 'cowork', cwd: 'c:/users/alice/data/scheduled-tasks/t1' }, 'C:\\Users\\Alice\\Data', { platform: 'win32' }),
    true,
  );
  assert.deepEqual(
    routineFolders({ kind: 'cowork', cwd: 'c:/users/alice/data/scheduled-tasks/t1', folders: ['C:\\Docs', 'c:/docs/'] }, 'C:\\Users\\Alice\\Data', { platform: 'win32' }),
    ['C:\\Docs'],
  );

  // revokeFolder removes folder across case, slash, trailing sep, and 8.3 short alias
  let state = [{
    id: 'task-1',
    kind: 'cowork',
    name: 'Check',
    prompt: 'Do work',
    cwd: dataDir,
    folders: ['C:\\Users\\runneradmin\\Docs', 'C:\\Users\\runneradmin\\Keep'],
    cron: '0 9 * * *',
    fireAt: null,
    enabled: true,
    nextRunAt: Date.now() + 3600_000,
    approvedPermissions: [{ toolName: 'Bash', ruleContent: 'npm test', cwd: 'Src' }],
    runs: [],
    missedRuns: [],
  }];
  let approvedCalls = 0;
  const svc = createLocalRoutines({
    getState: () => state,
    commit: (next) => { state = structuredClone(next); },
    launch: async () => ({}),
    dataDir,
    approveFolder: (dir) => { approvedCalls++; return dir; },
    captureOptions: async () => ({ coreId: 'fixture', model: 'm', effort: null }),
    platform: 'win32',
    realpath: fakeRealpath,
  });
  t.after(() => svc.dispose());

  // Revoke via 8.3 short path
  svc.revokeFolder('task-1', 'C:\\Users\\RUNNER~1\\Docs');
  assert.deepEqual(svc.folderGrant('task-1'), ['C:\\Users\\runneradmin\\Keep']);
  // Revoke remaining via lowercase forward slashes
  svc.revokeFolder('task-1', 'c:/users/runneradmin/keep/');
  assert.deepEqual(svc.folderGrant('task-1'), []);

  // Updating routine with case-variant of its real existing cwd keeps approvedPermissions and skips approveFolder
  const folderUpper = dataDir.toUpperCase();
  // On case-sensitive POSIX FS we mock fs.stat for synthetic path or use realpath mapping on real dataDir:
  const aliasMap = new Map([[path.resolve(dataDir).toLowerCase(), dataDir]]);
  const svc2 = createLocalRoutines({
    getState: () => state,
    commit: (next) => { state = structuredClone(next); },
    launch: async () => ({}),
    dataDir,
    approveFolder: (dir) => { approvedCalls++; return dir; },
    captureOptions: async () => ({ coreId: 'fixture', model: 'm', effort: null }),
    platform: 'win32',
    realpath: (p) => aliasMap.get(String(p).toLowerCase()) ?? p,
  });
  t.after(() => svc2.dispose());
  state[0].cwd = dataDir;
  await svc2.request({ action: 'update', id: 'task-1', name: 'Check2', prompt: 'Do work', cron: '0 9 * * *', folder: folderUpper });
  assert.equal(approvedCalls, 0, 'case-variant of existing cwd must not re-call approveFolder');
  assert.equal(state[0].approvedPermissions.length, 1, 'approvedPermissions must not be wiped on case-only cwd spelling');

  // rememberApproval deduplicates case-variant relative cwd on win32
  assert.equal(svc2.rememberApproval('task-1', { toolName: 'Bash', ruleContent: 'npm test', cwd: 'src' }), false);
});

test('R1:D9-08: routine-approvals handles Windows case-insensitive rule cwd, 8.3 realpath, and rejects \\/drive storedRule', () => {
  // sameRule case-insensitive on win32, case-sensitive on darwin
  const rA = { toolName: 'Bash', ruleContent: 'npm test', cwd: 'Src/App' };
  const rB = { toolName: 'Bash', ruleContent: 'npm test', cwd: 'src/app' };
  assert.equal(sameRule(rA, rB, { platform: 'win32' }), true);
  assert.equal(sameRule(rA, rB, { platform: 'darwin' }), false);

  // storedRule rejects backslashes and Windows drive prefixes
  assert.equal(storedRule({ toolName: 'Bash', ruleContent: 'npm test', cwd: '..\\outside' }), null);
  assert.equal(storedRule({ toolName: 'Bash', ruleContent: 'npm test', cwd: 'a\\b' }), null);
  assert.equal(storedRule({ toolName: 'Bash', ruleContent: 'npm test', cwd: 'C:/repo' }), null);
  assert.equal(storedRule({ toolName: 'Bash', ruleContent: 'npm test', cwd: 'D:sub' }), null);
  assert.deepEqual(storedRule({ toolName: 'Bash', ruleContent: 'npm test', cwd: 'pkg/a' }), { toolName: 'Bash', ruleContent: 'npm test', cwd: 'pkg/a' });

  // routineApprovalRule resolves 8.3 short paths and refuses UNC cwds on Windows
  const shortMap = new Map([
    ['C:\\Users\\RUNNER~1\\Repo', 'C:\\Users\\runneradmin\\Repo'],
    ['C:\\Users\\runneradmin\\Repo\\Src', 'C:\\Users\\runneradmin\\Repo\\Src'],
  ]);
  const req = {
    kind: 'request',
    id: 1,
    method: COMMAND_APPROVAL,
    bridgeApproval: { connectionId: 'c', instanceId: 'i1' },
    params: { kind: 'command', threadId: 't1', turnId: 'turn1', command: 'npm test', cwd: 'c:/users/runneradmin/repo/Src', sessionGrantable: true },
  };
  const rule = routineApprovalRule(req, 'C:\\Users\\RUNNER~1\\Repo', {
    path: path.win32,
    platform: 'win32',
    realpath: (p) => shortMap.get(p) ?? p,
  });
  assert.deepEqual(rule, { toolName: 'Bash', ruleContent: 'npm test', cwd: 'Src' });

  // UNC cwd is refused
  const uncReq = { ...req, params: { ...req.params, cwd: '\\\\attacker\\share\\Src' } };
  assert.equal(routineApprovalRule(uncReq, 'C:\\Users\\runneradmin\\Repo', { path: path.win32, platform: 'win32' }), null);

  // createRoutineApprovals auto-approves across Src vs src on win32
  const tasks = [{
    id: 'r1',
    kind: 'code',
    runs: [{ threadId: 't1', turnId: 'turn1', status: 'running' }],
    approvedPermissions: [{ toolName: 'Bash', ruleContent: 'npm test', cwd: 'src' }],
  }];
  let responded = null;
  const approvals = createRoutineApprovals({
    routines: { list: () => tasks, rememberApproval: () => true },
    metadata: () => ({ scheduledTaskId: 'r1' }),
    root: () => 'C:\\Users\\RUNNER~1\\Repo',
    path: path.win32,
    platform: 'win32',
    realpath: (p) => shortMap.get(p) ?? p,
  });
  const ok = approvals.receive(req, {}, (_owner, payload) => { responded = payload; return { ok: true }; });
  assert.equal(ok, true);
  assert.equal(responded.decision, 'accept');
});

// ---------------------------------------------------------------------------
// R1:D9-09 (P2): btw-sessions.cjs case/slash/8.3-insensitive worktreeOrigins & originCwd
// ---------------------------------------------------------------------------
test('R1:D9-09: btw-sessions matches worktreeOrigins and originCwd case/slash/8.3-insensitively on Windows', async () => {
  const realMap = new Map([
    ['C:\\Users\\RUNNER~1\\wt\\w1', 'C:\\Users\\runneradmin\\wt\\w1'],
    ['C:\\Users\\runneradmin\\wt\\w1', 'C:\\Users\\runneradmin\\wt\\w1'],
  ]);
  const opts = { platform: 'win32', realpath: (p) => realMap.get(p) ?? p };

  // Worktree lookup succeeds across lowercase drive, forward slashes, and 8.3 alias -> no origin_folder_differs refusal
  const wtConfig = { worktreeOrigins: { 'C:\\Users\\runneradmin\\wt\\w1': 'C:\\Users\\runneradmin\\repo' } };
  assert.equal(
    parentRefusal({ id: 'p1', cwd: 'c:/users/runneradmin/wt/w1/' }, { originCwd: 'C:\\Users\\runneradmin\\repo' }, wtConfig, opts),
    null,
  );
  assert.equal(
    parentRefusal({ id: 'p1', cwd: 'C:\\Users\\RUNNER~1\\wt\\w1' }, { originCwd: 'C:\\Users\\runneradmin\\repo' }, wtConfig, opts),
    null,
  );

  // Non-worktree session whose originCwd differs only in case/slashes is allowed; genuinely different folder still refused
  assert.equal(
    parentRefusal({ id: 'p1', cwd: 'c:/Users/Alice/Repo/' }, { originCwd: 'C:\\Users\\Alice\\Repo' }, {}, opts),
    null,
  );
  assert.equal(
    parentRefusal({ id: 'p1', cwd: 'C:\\Users\\Alice\\Other' }, { originCwd: 'C:\\Users\\Alice\\Repo' }, {}, opts),
    'origin_folder_differs',
  );

  // create() sets sharedCheckout: true when parent.cwd matches worktreeOrigins case/slash-insensitively
  const config = {
    threadIds: ['parent-1'],
    archivedThreadIds: [],
    threadMetadata: { 'parent-1': { id: 'parent-1', cwd: 'c:/users/runneradmin/wt/w1' } },
    sessionMetadata: { 'parent-1': { surface: 'code', originCwd: 'C:\\Users\\runneradmin\\repo' } },
    worktreeOrigins: { 'C:\\Users\\runneradmin\\wt\\w1': 'C:\\Users\\runneradmin\\repo' },
  };
  const owner = {
    serverInfo: { engine: 'deepseek', capabilities: { btwChildSessions: true } },
    connection: { closed: false, approvalConnectionId: 'c1', approvalConnectionEpoch: 1 },
    approvalSnapshot: () => ({ closed: false, pending: [] }),
    async request(method) {
      if (method === 'thread/read') return { thread: { id: 'parent-1', cwd: 'c:/users/runneradmin/wt/w1' } };
      if (method === 'thread/fork') return { thread: { id: 'child-1', cwd: 'c:/users/runneradmin/wt/w1' } };
      return {};
    },
  };
  const btw = createBtwSessions({
    getClient: () => owner,
    getConfig: () => config,
    save: () => {},
    platform: 'win32',
    realpath: opts.realpath,
  });
  const res = await btw.start({
    parentId: 'parent-1',
    requestId: 'req-12345678',
    permission: 'ask',
    expected: { connectionId: 'c1', connectionEpoch: 1 },
  });
  assert.equal(res.status, 'started');
  assert.equal(res.sessionMetadata.spawnedFrom.sharedCheckout, true);
});

// ---------------------------------------------------------------------------
// R1:D9-11 (P2): session-rail-meta.cjs Windows path matching & CRLF worktreeHeadBranch
// ---------------------------------------------------------------------------
test('R1:D9-11: session-rail-meta matches Windows paths case/slash/8.3-insensitively and reads CRLF git files', async (t) => {
  const realMap = new Map([
    ['C:\\Users\\RUNNER~1\\wt\\w1', 'C:\\Users\\runneradmin\\wt\\w1'],
    ['C:\\Users\\runneradmin\\wt\\w1', 'C:\\Users\\runneradmin\\wt\\w1'],
  ]);
  const config = {
    threadIds: ['s-wt', 's-plain', 's-scratch', 's-obs'],
    archivedThreadIds: [],
    threadMetadata: {
      's-wt': { cwd: 'c:/users/runneradmin/wt/w1/' },
      's-plain': { cwd: 'c:/users/alice/repo' },
      's-scratch': { cwd: 'c:/users/alice/appdata/workspaces/s-scratch' },
    },
    sessionMetadata: {
      's-plain': { originCwd: 'C:\\Users\\Alice\\Repo', additionalFolders: ['C:\\Docs', 'c:/docs/'] },
    },
    worktreeDirectories: ['C:\\Users\\RUNNER~1\\wt\\w1'],
    worktreeOrigins: { 'C:\\Users\\runneradmin\\wt\\w1': 'C:\\Users\\runneradmin\\Repo' },
    worktreeBranches: { 'C:\\Users\\runneradmin\\wt\\w1': 'feat/win' },
  };
  const host = {
    config,
    observedCwds: new Set(['C:\\Users\\Alice\\Observed']),
    scratchRoot: 'C:\\Users\\Alice\\AppData\\workspaces',
    platform: 'win32',
    realpath: (p) => realMap.get(p) ?? p,
  };

  // Worktree session matches across case/slash/8.3 spelling
  const wt = await railMeta.sessionRailRecord({ sessionId: 's-wt' }, host);
  assert.equal(wt.startedWithWorktree, true);
  assert.equal(wt.originCwd, 'C:\\Users\\runneradmin\\Repo');
  assert.equal(wt.branch, 'feat/win');

  // Non-worktree session with case/slash-differing originCwd is NOT falsely flagged as startedWithWorktree
  const plain = await railMeta.sessionRailRecord({ sessionId: 's-plain' }, host);
  assert.equal(plain.startedWithWorktree, false);
  assert.deepEqual(plain.additionalDirectories, ['C:\\Docs']);

  // Scratch workspace matches case/slash-insensitively
  const scratch = await railMeta.sessionRailRecord({ sessionId: 's-scratch' }, host);
  assert.equal(scratch.isScratchWorkspace, true);

  // observedCwds matches case/slash-insensitively
  const obs = await railMeta.sessionRailRecord({ sessionId: 's-obs', cwd: 'c:/users/alice/observed' }, host);
  assert.equal(obs.cwd, 'c:/users/alice/observed');

  // CRLF .git pointer and HEAD files return clean branch without trailing \r
  const dir = makeTempDir(t, 'w8b-d911-crlf-');
  const admin = path.join(dir, 'git-admin');
  const wtDir = path.join(dir, 'wt');
  await fsp.mkdir(admin, { recursive: true });
  await fsp.mkdir(wtDir, { recursive: true });
  await fsp.writeFile(path.join(wtDir, '.git'), `gitdir: ${admin}\r\n`);
  await fsp.writeFile(path.join(admin, 'HEAD'), 'ref: refs/heads/feat/crlf-branch\r\n');
  assert.equal(await railMeta.worktreeHeadBranch(wtDir), 'feat/crlf-branch');
});

// ---------------------------------------------------------------------------
// R1:D9-12 (P2): workflow-tool-model.mjs & agentTypes.js Windows gitRoot and home boundaries
// ---------------------------------------------------------------------------
test('R1:D9-12: projectWorkflowDirs and projectAgentDirs normalize gitRoot and stop at home case-insensitively on Windows', async () => {
  const gitMarkers = new Set(['C:\\Users\\Alice\\work\\repo\\.git'.toLowerCase()]);
  const hasGit = (p) => gitMarkers.has(String(p).toLowerCase());

  // Forward slashes and trailing separator must still stop at git root (never escape into work or Alice)
  const dirsSlash = projectWorkflowDirs(
    'C:/Users/Alice/work/repo/sub/',
    'C:\\Users\\Alice',
    [CLAUDE_WORKFLOW_FOLDER],
    { platform: 'win32', exists: hasGit },
  );
  assert.deepEqual(dirsSlash, [
    'C:\\Users\\Alice\\work\\repo\\sub\\.claude\\workflows',
    'C:\\Users\\Alice\\work\\repo\\.claude\\workflows',
  ]);

  const dirsAtRoot = projectWorkflowDirs(
    'C:\\Users\\Alice\\work\\repo\\',
    'C:\\Users\\Alice',
    [CLAUDE_WORKFLOW_FOLDER],
    { platform: 'win32', exists: hasGit },
  );
  assert.deepEqual(dirsAtRoot, ['C:\\Users\\Alice\\work\\repo\\.claude\\workflows']);

  // Lowercase drive letter stops at home case-insensitively (never scans home as project scope or escapes to c:\Users)
  const dirsHome = projectWorkflowDirs(
    'c:\\users\\alice\\proj',
    'C:\\Users\\Alice',
    [CLAUDE_WORKFLOW_FOLDER],
    { platform: 'win32', exists: () => false },
  );
  assert.deepEqual(dirsHome, ['c:\\users\\alice\\proj\\.claude\\workflows']);

  // agentTypes.js projectAgentDirs
  const agentDirsHome = await projectAgentDirs('c:/users/alice/proj/', {
    home: 'C:\\Users\\Alice',
    platform: 'win32',
    exists: async () => false,
  });
  assert.deepEqual(agentDirsHome, ['c:\\users\\alice\\proj\\.claude\\agents']);

  const agentDirsGit = await projectAgentDirs('C:/Users/Alice/work/repo/sub/', {
    home: 'C:\\Users\\Alice',
    platform: 'win32',
    exists: async (p) => hasGit(p),
  });
  assert.deepEqual(agentDirsGit, [
    'C:\\Users\\Alice\\work\\repo\\sub\\.claude\\agents',
    'C:\\Users\\Alice\\work\\repo\\.claude\\agents',
  ]);
});

// ---------------------------------------------------------------------------
// R3:03 (P1) & R2:38 (P2): session-operations.cjs (/cd UNC refusal, ~\ expansion, same-folder, verifyGit windowsHide)
// ---------------------------------------------------------------------------
test('R3:03 / R2:38: forkFolder refuses Windows UNC/device paths before fs calls, expands ~\\, and compares same folder canonically', async () => {
  const owner = { async request() { return { data: [] }; } };
  const thread = { id: 't1', cwd: 'c:/Users/Alice/Repo/' };

  // 1. Refuse UNC/device paths BEFORE realpath or stat
  for (const remote of REMOTE) {
    let fsTouched = 0;
    await assert.rejects(
      () => forkFolder(owner, thread, 't1', remote, {
        platform: 'win32',
        home: 'C:\\Users\\Alice',
        realpath: async () => { fsTouched++; return remote; },
        stat: async () => { fsTouched++; return { isDirectory: () => true }; },
      }),
      /network or device path/,
      remote,
    );
    assert.equal(fsTouched, 0, `${remote}: must not touch fs`);
  }

  // 2. Expand ~\projects on Windows
  const seenTargets = [];
  const expandedResult = await forkFolder(owner, thread, 't1', '~\\projects', {
    platform: 'win32',
    home: 'C:\\Users\\Alice',
    realpath: async (p) => { seenTargets.push(p); return p; },
    stat: async () => ({ isDirectory: () => true }),
  });
  assert.equal(expandedResult, 'C:\\Users\\Alice\\projects');
  assert.equal(seenTargets[0], 'C:\\Users\\Alice\\projects');

  // 3. Same-folder guard catches case/slash/8.3 variants
  const realMap = new Map([
    ['C:\\Users\\RUNNER~1\\Repo', 'C:\\Users\\runneradmin\\Repo'],
    ['c:\\Users\\runneradmin\\Repo', 'C:\\Users\\runneradmin\\Repo'],
    ['C:\\Users\\runneradmin\\Repo', 'C:\\Users\\runneradmin\\Repo'],
  ]);
  await assert.rejects(
    () => forkFolder(owner, { id: 't1', cwd: 'C:\\Users\\RUNNER~1\\Repo' }, 't1', '.', {
      platform: 'win32',
      home: 'C:\\Users\\runneradmin',
      realpath: async (p) => realMap.get(p) ?? p,
      stat: async () => ({ isDirectory: () => true }),
    }),
    /already in that folder/,
  );

  await assert.rejects(
    () => forkFolder(owner, { id: 't1', cwd: 'c:/Users/Alice/Repo/' }, 't1', 'C:\\Users\\Alice\\Repo', {
      platform: 'win32',
      home: 'C:\\Users\\Alice',
      realpath: async (p) => p,
      stat: async () => ({ isDirectory: () => true }),
    }),
    /already in that folder/,
  );
});

test('R2:38: session-operations fork avoids false cwd mismatch warning on Windows case/slash variants, survives inaccessible returned cwd, and hides /review git', async () => {
  const opsSource = await fsp.readFile(new URL('../electron/session-operations.cjs', import.meta.url), 'utf8');
  const gitCalls = opsSource.match(/git\('git',[^\n]+\)/g) ?? [];
  assert.equal(gitCalls.length, 2);
  for (const call of gitCalls) assert.match(call, /windowsHide:\s*true/);

  const runFork = async (returnedCwd) => {
    const config = {
      threadIds: ['t1'],
      archivedThreadIds: [],
      threadMetadata: { t1: { id: 't1', cwd: 'C:\\Users\\Alice\\Old' } },
      sessionMetadata: { t1: { surface: 'code' } },
    };
    const owner = {
      serverInfo: { engine: 'deepseek' },
      connection: { closed: false, approvalConnectionId: 'c1', approvalConnectionEpoch: 1 },
      approvalSnapshot: () => ({ closed: false, pending: [] }),
      async request(method) {
        if (method === 'thread/read') return { thread: { id: 't1', cwd: 'C:\\Users\\Alice\\Old', name: 'Work' } };
        if (method === 'thread/turns/list') return { data: [{ id: 'turn-1', status: 'completed' }] };
        if (method === 'thread/backgroundTerminals/list') return { data: [] };
        if (method === 'thread/fork') return { thread: { id: 't2', cwd: returnedCwd } };
        if (method === 'thread/name/set') return {};
        return {};
      },
    };
    let saved = 0;
    const ops = createSessionOperations({
      getClient: () => owner,
      getConfig: () => config,
      save: () => { saved++; },
      emit: () => {},
      platform: 'win32',
      home: 'C:\\Users\\Alice',
      realpath: async (p) => {
        if (String(p).includes('inaccessible')) { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e; }
        return p;
      },
      stat: async () => ({ isDirectory: () => true }),
    });
    const result = await ops.run({
      operation: 'fork',
      threadId: 't1',
      cwd: 'C:\\Users\\Alice\\New',
      permission: 'ask',
      mode: 'code',
      expected: { connectionId: 'c1', connectionEpoch: 1 },
    });
    return { result, config, saved };
  };

  // Case/slash variant returned by core must NOT emit a false "kept its folder" warning
  const sameVariant = await runFork('c:/users/alice/new/');
  assert.equal(sameVariant.result.warning, undefined);
  assert.ok(sameVariant.config.threadIds.includes('t2'));

  // Inaccessible returned cwd must NOT throw before persisting the fork
  const badCwd = await runFork('Z:\\inaccessible\\missing');
  assert.ok(badCwd.config.threadIds.includes('t2'), 'fork must still be persisted');
  assert.ok(badCwd.saved >= 1);
  assert.match(badCwd.result.warning, /kept its folder/);
});
