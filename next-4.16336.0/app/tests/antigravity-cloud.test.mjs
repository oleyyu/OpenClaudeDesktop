import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import {
  ANTIGRAVITY_CLOUD_DEFAULT_ID,
  ANTIGRAVITY_CLOUD_STAR_KEY,
  ANTIGRAVITY_CLOUD_WORKER_PREFIX,
  buildAntigravityCloudTarget,
  buildAntigravityRemoteArgs,
  cloudEnvironmentDetails,
  cloudEnvironmentSubtitle,
  encodeAntigravityCloudWorkerId,
  isAntigravityCloudEnvironment,
  isAntigravityCloudTarget,
  isInteractiveCloudSlashCommand,
  normalizeGitHubRepoKey,
  parseAgyLoginStatus,
  parseAntigravityCloudWorker,
  resolveCloudComposerModel,
} from '../electron/antigravity-cloud-model.mjs';
import {
  createVtScreen,
  extractCloudTranscript,
  rowPlainText,
  styledRowToMarkdown,
  telemetryToComposerUsage,
} from '../electron/antigravity-cloud-parser.mjs';
import { createSavedEnvironments, takeSavedEnvironment } from '../electron/saved-environments.mjs';
import { coreSupports } from '../electron/core-registry.mjs';
import { setAssistantName, setLocale, t } from '../electron/i18n/index.mjs';
import { usagePresentation } from '../electron/usage-model.mjs';
import { reasoningText } from '../src/transcript-item-visibility.mjs';
import { elapsedTurnSeconds, liveTurnItems, turnActivity } from '../src/transcript-runtime-stats.mjs';

const require = createRequire(import.meta.url);
const { createAntigravityCloudService, buildCloudEnv, createBridgeDir } = require('../electron/antigravity-cloud-service.cjs');

const ROOT = path.resolve(import.meta.dirname, '..');
let server, Menu, MenuAdapters, Bar, Dialog, CloudUi, ComposerUi, AddMenuUi, SsrI18n, SidebarNavHost, ChapterModel, TranscriptUi;
let TitlebarUi, TitlebarControls, SessionChordModel, SidebarUi, SessionRailUi, SidebarBulkModel;

// Official CodeTranscriptRenderer is client-rendered (useSyncExternalStore without getServerSnapshot).
// Mirror tests/code-transcript-renderer.test.mjs so SSR exercises the full real transcript tree.
{
  const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  let dispatcher;
  renderToStaticMarkup(React.createElement(function Capture() { dispatcher = internals.H; return null; }));
  const useStore = dispatcher.useSyncExternalStore;
  dispatcher.useSyncExternalStore = (subscribe, getSnapshot, getServerSnapshot) =>
    useStore(subscribe, getSnapshot, getServerSnapshot ?? getSnapshot);
}

before(async () => {
  server = await createServer({
    configFile: false,
    root: ROOT,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  Menu = await server.ssrLoadModule('/src/source-environment-menu.jsx');
  MenuAdapters = await server.ssrLoadModule('/src/source-environment-menu-adapters.jsx');
  Bar = await server.ssrLoadModule('/src/source-composer-environment-bar.jsx');
  Dialog = await server.ssrLoadModule('/src/source-saved-environment-dialog.jsx');
  CloudUi = await server.ssrLoadModule('/src/source-antigravity-cloud.jsx');
  ComposerUi = await server.ssrLoadModule('/src/source-composer.jsx');
  AddMenuUi = await server.ssrLoadModule('/src/source-composer-add-menu.jsx');
  SsrI18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
  SidebarNavHost = await server.ssrLoadModule('/src/frame-sidebar-nav-host.jsx');
  ChapterModel = await server.ssrLoadModule('/src/session-chapters-model.mjs');
  TranscriptUi = await server.ssrLoadModule('/src/source-transcript.jsx');
  TitlebarUi = await server.ssrLoadModule('/src/source-titlebar.jsx');
  TitlebarControls = await server.ssrLoadModule('/src/titlebar-controls-model.mjs');
  SessionChordModel = await server.ssrLoadModule('/src/session-chord-model.mjs');
  SidebarUi = await server.ssrLoadModule('/src/source-sidebar.jsx');
  SessionRailUi = await server.ssrLoadModule('/src/source-session-rail.jsx');
  SidebarBulkModel = await server.ssrLoadModule('/src/sidebar-bulk-model.mjs');
});

after(() => server?.close());

test('antigravity core declares remoteAgents capability while other built-in cores do not', () => {
  assert.equal(coreSupports('antigravity', 'remoteAgents'), true);
  assert.equal(coreSupports('deepseek', 'remoteAgents'), false);
  assert.equal(coreSupports('opencode', 'remoteAgents'), false);
  assert.equal(coreSupports('codex', 'remoteAgents'), false);
});

test('antigravity-cloud-model normalizes GitHub repos, encodes project workers, and builds valid CLI argv', () => {
  assert.equal(normalizeGitHubRepoKey('owner/repo'), 'owner/repo');
  assert.equal(normalizeGitHubRepoKey('https://github.com/owner/repo.git'), 'owner/repo');
  assert.equal(normalizeGitHubRepoKey('https://github.com/owner/repo/tree/main'), 'owner/repo');
  assert.equal(normalizeGitHubRepoKey('git@github.com:owner/repo.git'), 'owner/repo');
  assert.equal(normalizeGitHubRepoKey('not a repo'), null);

  assert.equal(encodeAntigravityCloudWorkerId(''), ANTIGRAVITY_CLOUD_WORKER_PREFIX);
  const encoded = encodeAntigravityCloudWorkerId('My Cloud Project');
  assert.equal(encoded, `${ANTIGRAVITY_CLOUD_WORKER_PREFIX}:My%20Cloud%20Project`);
  assert.deepEqual(parseAntigravityCloudWorker({ type: 'environment', id: encoded }), {
    isAntigravityCloud: true,
    project: 'My Cloud Project',
  });

  const target = buildAntigravityCloudTarget({
    project: 'Backend',
    repos: [
      { key: 'https://github.com/acme/api.git', branch: 'main' },
      { key: 'ACME/API', branch: 'dev' }, // deduped case-insensitively
      { key: 'acme/web', branch: '' },
    ],
  });
  assert.equal(isAntigravityCloudTarget(target), true);
  assert.deepEqual(target.repos, [{ key: 'acme/api', branch: 'main' }, { key: 'acme/web' }]);
  assert.equal(isAntigravityCloudEnvironment({ id: 'x', name: 'Cloud', target }), true);
  assert.equal(isAntigravityCloudEnvironment(ANTIGRAVITY_CLOUD_DEFAULT_ID), true);
  assert.equal(cloudEnvironmentSubtitle({ id: 'x', name: 'Cloud', target }), 'Backend · acme/api +1');

  // Auto mode is intentionally omitted because Remote Agents does not support `--mode auto`.
  assert.deepEqual(
    buildAntigravityRemoteArgs({
      project: 'Backend',
      model: 'gemini-4-neon-xhigh',
      effort: 'xhigh',
      permission: 'auto',
      prompt: 'Fix the failing build',
    }),
    ['--remote-agent', '--project', 'Backend', '--model', 'gemini-4-neon', '--effort', 'xhigh', '--prompt-interactive', 'Fix the failing build'],
  );
  assert.deepEqual(
    buildAntigravityRemoteArgs({ permission: 'plan', continueLatest: true }),
    ['--remote-agent', '--continue', '--mode', 'plan'],
  );
  assert.deepEqual(
    buildAntigravityRemoteArgs({ permission: 'acceptEdits' }),
    ['--remote-agent', '--mode', 'accept-edits'],
  );
  assert.deepEqual(
    buildAntigravityRemoteArgs({ permission: 'bypass', settingsPath: '/tmp/s.json' }),
    ['--remote-agent', '--settings', '/tmp/s.json', '--dangerously-skip-permissions'],
  );

  assert.equal(isInteractiveCloudSlashCommand('/projects'), true);
  assert.equal(isInteractiveCloudSlashCommand('/resume'), true);
  assert.equal(isInteractiveCloudSlashCommand('/model'), true);
  assert.equal(isInteractiveCloudSlashCommand('/model gemini-4-neon'), false);
  assert.equal(isInteractiveCloudSlashCommand('/compact'), false);
  assert.equal(isInteractiveCloudSlashCommand('hello world'), false);

  assert.deepEqual(parseAgyLoginStatus('Signed in as alice@gmail.com (Google OAuth).'), {
    signedIn: true,
    account: 'alice@gmail.com',
    isPersonalGoogle: true,
  });
  assert.deepEqual(parseAgyLoginStatus('Not signed in.'), {
    signedIn: false,
    account: null,
    isPersonalGoogle: false,
  });
});

test('saved-environments persists Antigravity Cloud environments, default cloud selection, starring, and probe', async (context) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-cloud-env-'));
  context.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'saved-environments.json');
  const foldersSelected = [];
  const store = createSavedEnvironments({
    file,
    onSelectFolders: (folders) => foldersSelected.push(folders),
    now: () => 500,
  });

  // Select & star built-in default cloud machine without touching local folders.
  const defSel = await store.run({ op: 'select', id: ANTIGRAVITY_CLOUD_DEFAULT_ID });
  assert.equal(defSel.selectedId, ANTIGRAVITY_CLOUD_DEFAULT_ID);
  assert.deepEqual(foldersSelected, []);

  const starredDef = await store.run({ op: 'star', id: ANTIGRAVITY_CLOUD_STAR_KEY });
  assert.deepEqual(starredDef.starred, [ANTIGRAVITY_CLOUD_STAR_KEY]);

  // Save a named cloud environment with remote project & GitHub repos.
  const target = buildAntigravityCloudTarget({ project: 'Prod API', repos: [{ key: 'acme/api', branch: 'main' }] });
  const { environment: cloudEnv } = await store.run({ op: 'save', value: { name: 'Prod Cloud', target, settings: {} } });
  assert.equal(cloudEnv.target.kind, 'cloud');
  assert.deepEqual(cloudEnv.target.repos, [{ key: 'acme/api', branch: 'main' }]);

  const selected = await store.run({ op: 'select', id: cloudEnv.id });
  assert.equal(selected.snapshot.selectedId, cloudEnv.id);
  assert.deepEqual(foldersSelected, []);
  assert.deepEqual(await store.run({ op: 'probe', id: cloudEnv.id }), { missing: false });

  // Reload from disk preserves cloud environment, selection, and star.
  const reloaded = await createSavedEnvironments({ file }).run();
  assert.equal(reloaded.selectedId, cloudEnv.id);
  assert.equal(reloaded.environments.length, 1);
  assert.equal(reloaded.environments[0].target.kind, 'cloud');
  assert.deepEqual(reloaded.starred, [ANTIGRAVITY_CLOUD_STAR_KEY]);

  // Invalid cloud worker is rejected cleanly.
  await assert.rejects(
    store.run({ op: 'save', value: { name: 'Bad Cloud', target: { kind: 'cloud', worker: { type: 'environment', id: 'unknown:worker' }, repos: [] } } }),
    /valid cloud environment/,
  );

  // takeSavedEnvironment refuses cloud environments on local thread/start.
  await assert.rejects(
    takeSavedEnvironment(
      { cwd: dir, codeDesktop: { environmentId: cloudEnv.id } },
      { method: 'thread/start', surface: 'code', getEnvironment: (id) => store.run({ op: 'get', id }) },
    ),
    /Antigravity Remote Agents/,
  );
});

test('antigravity-cloud-service strips API keys from PTY env and manages full PTY lifecycle', async () => {
  const env = buildCloudEnv(
    {
      PATH: '/usr/bin:/bin',
      HOME: '/Users/tester',
      GEMINI_API_KEY: 'secret-key',
      GOOGLE_API_KEY: 'secret-key-2',
      AGY_ADC_AUTH: 'true',
      ELECTRON_RUN_AS_NODE: '1',
      CODE_DESKTOP_INTERNAL: '1',
      CUSTOM_KEEP: 'ok',
    },
    { shellProxy: { HTTPS_PROXY: 'http://127.0.0.1:7890' }, version: '0.3.1' },
  );
  assert.equal(env.GEMINI_API_KEY, undefined);
  assert.equal(env.GOOGLE_API_KEY, undefined);
  assert.equal(env.AGY_ADC_AUTH, undefined);
  assert.equal(env.ELECTRON_RUN_AS_NODE, undefined);
  assert.equal(env.CODE_DESKTOP_INTERNAL, undefined);
  assert.equal(env.CUSTOM_KEEP, 'ok');
  assert.equal(env.HTTPS_PROXY, 'http://127.0.0.1:7890');
  assert.equal(env.TERM, 'xterm-256color');
  assert.equal(env.AGY_CLI_OSC94, 'on');

  const spawned = [];
  const fakePty = {
    allowSigkill: false,
    spawn(binary, args, opts) {
      let dataCb = null;
      let exitCb = null;
      const writes = [];
      const resizes = [];
      const kills = [];
      const inst = {
        pid: 4242 + spawned.length,
        binary,
        args,
        opts,
        writes,
        resizes,
        kills,
        onData(cb) { dataCb = cb; },
        onExit(cb) { exitCb = cb; },
        write(d) { writes.push(d); },
        resize(c, r) { resizes.push([c, r]); },
        kill(sig) { kills.push(sig); },
        emitData(d) { dataCb?.(d); },
        emitExit(code, signal = null) { exitCb?.({ exitCode: code, signal }); },
      };
      spawned.push(inst);
      return inst;
    },
  };

  const service = createAntigravityCloudService({
    findBinary: () => '/mock/bin/agy',
    shellProxy: async () => ({}),
    baseEnv: { PATH: '/usr/bin', HOME: os.homedir(), GEMINI_API_KEY: 'should-strip' },
    loadPty: () => ({ module: fakePty }),
    execFileImpl: (_file, args, _opts, cb) => {
      if (args[0] === '--version') cb(null, '1.5.29\n', '');
      else if (args[0] === 'login') cb(null, 'Signed in as dev@gmail.com (Google OAuth).\n', '');
      else cb(null, '', '');
    },
  });

  const st = await service.status({ force: true });
  assert.deepEqual(st, {
    available: true,
    binaryPath: '/mock/bin/agy',
    version: '1.5.29',
    signedIn: true,
    account: 'dev@gmail.com',
    isPersonalGoogle: true,
    error: null,
  });

  const started = await service.start({
    environmentId: ANTIGRAVITY_CLOUD_DEFAULT_ID,
    environmentName: 'Antigravity Cloud',
    project: 'CloudProj',
    repos: [{ key: 'acme/app', branch: 'main' }],
    prompt: 'Run tests in cloud',
    model: 'gemini-4-neon-xhigh',
    effort: 'xhigh',
    permission: 'auto',
    cols: 120,
    rows: 36,
  });
  assert.equal(started.session.status, 'running');
  assert.equal(spawned.length, 1);
  assert.equal(spawned[0].binary, '/mock/bin/agy');
  const settingsIdx = spawned[0].args.indexOf('--settings');
  assert.equal(settingsIdx, 1);
  const settingsFile = spawned[0].args[2];
  const settingsJson = JSON.parse(await fs.readFile(settingsFile, 'utf8'));
  assert.equal(settingsJson.altScreenMode, 'never');
  assert.equal(settingsJson.verbosity, 'high');
  assert.equal(settingsJson.statusLine.enabled, true);
  assert.deepEqual(
    [spawned[0].args[0], ...spawned[0].args.slice(3)],
    ['--remote-agent', '--project', 'CloudProj', '--model', 'gemini-4-neon', '--effort', 'xhigh', '--prompt-interactive', 'Run tests in cloud'],
  );
  assert.equal(spawned[0].opts.env.GEMINI_API_KEY, undefined);
  assert.equal(spawned[0].opts.env.AGY_CLI_OSC94, 'on');
  // Initial prompt is immediately surfaced as an optimistic user bubble before PTY echoes it.
  assert.equal(started.snapshot.items.length, 1);
  assert.equal(started.snapshot.items[0].type, 'userMessage');
  assert.equal(started.snapshot.items[0].content[0].text, 'Run tests in cloud');

  // Stream inline agy output + statusLine telemetry into the session.
  spawned[0].emitData(
    '\x1b[90m' + '─'.repeat(60) + '\x1b[m\r\n' +
    '\x1b[34;1m> Run tests in cloud\x1b[m\r\n\r\n' +
    '\x1b[32m●\x1b[m \x1b[33;1mBash\x1b[m\x1b[37m(npm test) (ctrl+o to expand)\x1b[m\r\n\r\n' +
    '  All \x1b[1m12 tests\x1b[m passed in \x1b[94mdevbox\x1b[m.\r\n' +
    '\x1b[90m' + '─'.repeat(100) + '\x1b[m\r\n\x1b[94m>\x1b[m\r\n' +
    '\x1b[90m' + '─'.repeat(100) + '\x1b[m\r\n',
  );
  service.ingestTelemetryForTest(started.session.id, {
    conversation_id: '3d572d8e-a753-4979-9ba8-6b3257549571',
    conversation_title: 'Cloud Test Run',
    agent_state: 'idle',
    model: { id: 'Gemini 4 Neon (Medium)', display_name: 'Gemini 4 Neon (Medium)', effort: 'medium' },
    plan_tier: 'Google AI Ultra',
    email: 'dev@gmail.com',
    context_window: { total_input_tokens: 4200, total_output_tokens: 320, context_window_size: 1048576, used_percentage: 0.43 },
  });

  const snapRes = service.snapshot({ id: started.session.id });
  assert.equal(snapRes.session.title, 'Cloud Test Run');
  assert.equal(snapRes.session.planTier, 'Google AI Ultra');
  assert.equal(snapRes.snapshot.responding, false);
  assert.equal(snapRes.snapshot.items.length, 3);
  assert.equal(snapRes.snapshot.items[0].type, 'userMessage');
  assert.equal(snapRes.snapshot.items[1].type, 'commandExecution');
  assert.equal(snapRes.snapshot.items[1].command, 'npm test');
  assert.equal(snapRes.snapshot.items[2].type, 'agentMessage');
  assert.equal(snapRes.snapshot.items[2].text, 'All **12 tests** passed in `devbox`.');

  // Interactive slash command returns interactive: true and writes directly.
  const slashRes = await service.send({ id: started.session.id, text: '/projects' });
  assert.equal(slashRes.ok, true);
  assert.equal(slashRes.interactive, true);
  assert.equal(spawned[0].writes[0], '/projects\r');

  // A successful send acknowledges both paste and Enter before publishing the optimistic bubble.
  const sendRes = await service.send({ id: started.session.id, text: 'Explain the diff' });
  assert.equal(sendRes.ok, true);
  assert.equal(sendRes.interactive, false);
  assert.equal(spawned[0].writes[1], '\x1b[200~Explain the diff\x1b[201~');
  assert.equal(sendRes.snapshot.items[sendRes.snapshot.items.length - 1].content[0].text, 'Explain the diff');

  // Interrupt sends Escape.
  assert.deepEqual(service.interrupt({ id: started.session.id }), { ok: true });
  assert.deepEqual(spawned[0].writes.slice(2), ['\r', '\x1b']);

  service.resize({ id: started.session.id, cols: 140, rows: 40 });
  assert.deepEqual(spawned[0].resizes, [[140, 40]]);

  const attached = service.attach({ id: started.session.id });
  assert.match(attached.scrollback, /npm test/);
  assert.equal(attached.snapshot.items.length, 4);

  // Restart with continueLatest drops the one-shot prompt and passes --continue.
  const restarted = await service.restart({ id: started.session.id, continueLatest: true });
  assert.equal(restarted.session.status, 'running');
  assert.equal(spawned.length, 2);
  assert.equal(spawned[1].args[1], '--settings');
  assert.deepEqual(
    [spawned[1].args[0], ...spawned[1].args.slice(3)],
    ['--remote-agent', '--continue', '--project', 'CloudProj', '--model', 'gemini-4-neon', '--effort', 'xhigh'],
  );

  spawned[1].emitExit(0);
  const listed = service.list();
  assert.equal(listed.sessions[0].status, 'exited');
  assert.equal(listed.sessions[0].exitCode, 0);

  service.close({ id: started.session.id });
  assert.equal(service.list().sessions.length, 0);
  // Temp settings dir is removed on close.
  await assert.rejects(fs.access(settingsFile));
  service.dispose();
});

test('antigravity-cloud-parser emulates VT100 RI/CBT/OSC8/OSC94 and extracts structured bubbles, tools, markdown, and prompts', () => {
  const vt = createVtScreen({ cols: 120, rows: 40 });
  vt.write(
    '      ▄▀▀▄        Antigravity CLI 1.5.29\r\n' +
    '     ▀▀▀▀▀▀       dev@gmail.com (Google AI Ultra)\r\n' +
    '\x1b[90m' + '─'.repeat(60) + '\x1b[m\r\n' +
    '\x1b[34;1m> Inspect repo and list files\x1b[m\r\n' +
    '\x1b[32m●\x1b[m \x1b[33;1mBash\x1b[m\x1b[37m(pwd && ls -la) (ctrl+o to expand)\x1b[m\r\n' +
    '  ⎿  /home/antigravity\r\n' +
    '\x1b[32m●\x1b[m \x1b[33;1mRead\x1b[m\x1b[37m(package.json)\x1b[m\r\n\r\n' +
    '  • \x1b[1mWorking directory:\x1b[m \x1b[94m/home/antigravity\x1b[m\r\n' +
    '  • \x1b[1mConfig:\x1b[m \x1b[34;4m\x1b]8;id=1;file:///home/antigravity/.bashrc\x07.bashrc\x1b[m\x1b]8;;\x07\r\n\r\n' +
    '    \x1b[38;5;252mtotal \x1b[38;5;67m28\x1b[m\r\n' +
    '    \x1b[38;5;252m.bashrc\x1b[m\r\n\r\n' +
    '⣻  Generating...\r\n' +
    '\x1b[90m' + '─'.repeat(120) + '\x1b[m\r\n' +
    '\x1b[94m>\x1b[m\r\n' +
    '\x1b[90m' + '─'.repeat(120) + '\x1b[m\r\n',
  );

  const snap = extractCloudTranscript(vt, {
    telemetry: { agent_state: 'working' },
    sessionId: 'cloud-1',
    running: true,
  });
  assert.equal(snap.responding, true);
  assert.equal(snap.liveStatusText, 'Generating...');
  assert.equal(snap.pendingPrompt, null);
  assert.equal(snap.items.length, 4);
  assert.equal(snap.items[0].type, 'userMessage');
  assert.equal(snap.items[1].type, 'commandExecution');
  assert.equal(snap.items[1].command, 'pwd && ls -la');
  assert.equal(snap.items[1].aggregatedOutput, '/home/antigravity');
  assert.equal(snap.items[2].type, 'dynamicToolCall');
  assert.equal(snap.items[2].tool, 'Read');
  assert.deepEqual(snap.items[2].arguments, { file_path: 'package.json' });
  assert.equal(snap.items[3].type, 'agentMessage');
  assert.match(snap.items[3].text, /- \*\*Working directory:\*\* `\/home\/antigravity`/);
  assert.match(snap.items[3].text, /\[.bashrc\]\(file:\/\/\/home\/antigravity\/.bashrc\)/);
  assert.match(snap.items[3].text, /```\ntotal 28\n\.bashrc\n```/);
  assert.equal(snap.streamingItemId, snap.items[3].id);

  // Reverse Index (\x1bM), CBT (\x1b[Z), OSC 9;4 warning + interactive trust prompt.
  const vt2 = createVtScreen({ cols: 80, rows: 30 });
  vt2.write(
    '\x1b]9;4;4;100\x07' +
    'Accessing workspace:\r\n/Users/tester/app\r\n\r\n' +
    'Do you trust the contents of this project?\r\n\r\n' +
    '> Yes, I trust this folder\r\n  No, exit\r\n\r\n  ↑/↓ Navigate · enter Confirm\r\n',
  );
  assert.equal(vt2.getOsc94().state, 'warning');
  const trustSnap = extractCloudTranscript(vt2, { telemetry: { agent_state: 'initializing' }, running: true });
  assert.equal(trustSnap.items.length, 0);
  assert.equal(trustSnap.pendingPrompt?.kind, 'trust');
  assert.deepEqual(trustSnap.pendingPrompt?.options, [
    { index: 0, label: 'Yes, I trust this folder', selected: true },
    { index: 1, label: 'No, exit', selected: false },
  ]);

  // Usage conversion for OpenClaude's native Composer usage ring.
  const usage = telemetryToComposerUsage({
    context_window: { total_input_tokens: 12000, total_output_tokens: 800, context_window_size: 1048576, used_percentage: 1.22 },
  });
  assert.equal(usage.modelContextWindow, 1048576);
  assert.equal(usage.total.totalTokens, 12800);
  assert.equal(rowPlainText(vt2.getRows()[0]), 'Accessing workspace:');
});

test('EnvironmentPickerBody, ComposerEnvironmentBar, Dialog, and Cloud views render cleanly for Antigravity Cloud', () => {
  const cloudTarget = buildAntigravityCloudTarget({ project: 'API', repos: [{ key: 'acme/api', branch: 'main' }] });
  const cloudItem = { id: 'cloud-1', icon: 'Cloud', name: 'Prod Cloud', target: cloudTarget };
  const localItem = { id: 'local-1', icon: 'Laptop', name: 'Local App', target: { kind: 'local', cwd: '/work/app' } };

  // Cloud group appears only when cloudEnabled is true.
  const pickerHtml = renderToStaticMarkup(
    React.createElement(Menu.EnvironmentPickerBody, {
      query: '',
      items: [localItem],
      cloudItems: [cloudItem],
      cloudEnabled: true,
      cloudSelected: true,
      starred: [ANTIGRAVITY_CLOUD_STAR_KEY],
      selectedId: undefined,
      onSelect: () => {},
      onEdit: () => {},
      onCreate: () => {},
      onLocal: () => {},
      onCloud: () => {},
      onVariables: () => {},
    }),
  );
  assert.match(pickerHtml, />Cloud</);
  assert.match(pickerHtml, /data-testid="env-picker-antigravity-cloud"/);
  assert.match(pickerHtml, />Antigravity Cloud</);
  assert.match(pickerHtml, />Prod Cloud</);

  // Composer environment bar hides folder chip when environmentKind is cloud.
  const barHtml = renderToStaticMarkup(
    React.createElement(Bar.SourceComposerEnvironmentBar, {
      workdir: '/work/app',
      environmentName: 'Antigravity Cloud',
      environmentKind: 'cloud',
      environmentMenu: true,
      onMenu: () => {},
    }),
  );
  assert.match(barHtml, /aria-label="Environment: Antigravity Cloud"/);
  assert.doesNotMatch(barHtml, /environment-bar-folder/);

  // Dialog renders Local/Cloud kind switcher and Cloud fields when initialTarget is cloud.
  function CloudDialogForm() {
    const tree = Dialog.SourceSavedEnvironmentDialog({
      cloudEnabled: true,
      initialTarget: cloudTarget,
      recentRepos: [{ key: 'acme/web', branch: 'main' }],
      call: async () => ({}),
      onSave: () => {},
      onClose: () => {},
    });
    const dialog = tree.props.children[0];
    return React.createElement('section', { className: dialog.props.className }, dialog.props.children);
  }
  const dialogHtml = renderToStaticMarkup(React.createElement(CloudDialogForm));
  assert.match(dialogHtml, /data-testid="env-dialog-kind-local"/);
  assert.match(dialogHtml, /data-testid="env-dialog-kind-cloud"/);
  assert.match(dialogHtml, /data-testid="env-dialog-cloud-project"/);
  assert.match(dialogHtml, /data-testid="env-dialog-cloud-repo"/);
  assert.match(dialogHtml, /acme\/web@main/);

  // Surface 1: obsolete custom home card is deleted; Home Cloud repo/branch chips + status line live in native EnvironmentBar.
  assert.equal(CloudUi.SourceAntigravityCloudHomeBar, undefined);
  const cloudBarWithReposHtml = renderToStaticMarkup(
    React.createElement(Bar.SourceComposerEnvironmentBar, {
      workdir: '/work/app',
      environmentName: 'Prod Cloud',
      environmentKind: 'cloud',
      environmentMenu: true,
      cloudRepos: [
        { key: 'acme/api', branch: 'main' },
        { key: 'acme/web', branch: 'dev' },
      ],
      cloudProject: 'API',
      onCloudRepoClick: () => {},
      onCloudBranchClick: () => {},
      onMenu: () => {},
    }),
  );
  assert.match(cloudBarWithReposHtml, /data-testid="environment-bar-repo"/);
  assert.match(cloudBarWithReposHtml, /acme\/api \+ 1/);
  assert.match(cloudBarWithReposHtml, /data-testid="environment-bar-repo-branch"/);
  assert.match(cloudBarWithReposHtml, /Branches/);
  assert.match(cloudBarWithReposHtml, /gap-1/);
  assert.doesNotMatch(cloudBarWithReposHtml, /environment-bar-folder/);

  const cloudBarProjectOnlyHtml = renderToStaticMarkup(
    React.createElement(Bar.SourceComposerEnvironmentBar, {
      workdir: '/work/app',
      environmentName: 'Antigravity Cloud',
      environmentKind: 'cloud',
      environmentMenu: true,
      cloudRepos: [],
      cloudProject: 'API',
      onCloudRepoClick: () => {},
      onMenu: () => {},
    }),
  );
  assert.match(cloudBarProjectOnlyHtml, /data-testid="environment-bar-repo"/);
  assert.match(cloudBarProjectOnlyHtml, />API</);
  assert.match(cloudBarProjectOnlyHtml, /aria-label="Remote project: API"/);
  assert.doesNotMatch(cloudBarProjectOnlyHtml, /data-testid="environment-bar-repo-branch"/);

  const cloudBarPlaceholderHtml = renderToStaticMarkup(
    React.createElement(Bar.SourceComposerEnvironmentBar, {
      workdir: '/work/app',
      environmentName: 'Antigravity Cloud',
      environmentKind: 'cloud',
      environmentMenu: true,
      cloudRepos: [],
      cloudProject: '',
      onCloudRepoClick: () => {},
      onMenu: () => {},
    }),
  );
  assert.match(cloudBarPlaceholderHtml, /data-testid="environment-bar-repo"/);
  assert.match(cloudBarPlaceholderHtml, />Repo</);
  assert.doesNotMatch(cloudBarPlaceholderHtml, /data-testid="environment-bar-repo-branch"/);

  const missingLineHtml = renderToStaticMarkup(
    React.createElement(CloudUi.CloudEnvironmentStatusLine, { kind: 'missing', onRefresh: () => {} }),
  );
  assert.match(missingLineHtml, /Antigravity CLI \(agy\) is not installed\./);
  assert.match(missingLineHtml, /Refresh/);
  const signedOutLineHtml = renderToStaticMarkup(
    React.createElement(CloudUi.CloudEnvironmentStatusLine, { kind: 'signed-out', onSignIn: () => {}, onRefresh: () => {} }),
  );
  assert.match(signedOutLineHtml, /Sign in with a personal Google account to use Antigravity Cloud\./);
  assert.match(signedOutLineHtml, /Sign in/);
  assert.match(signedOutLineHtml, /Refresh/);

  // Lean Cloud view renders native bubbles, official approval card primitives, and composer slot.
  const chatViewHtml = renderToStaticMarkup(
    React.createElement(CloudUi.SourceAntigravityCloudView, {
      session: {
        id: 'agy-cloud-1234567890ab',
        environmentName: 'Prod Cloud',
        conversationTitle: 'Cloud Build Check',
        model: { id: 'Gemini 4 Neon (Medium)', display_name: 'Gemini 4 Neon (Medium)' },
        planTier: 'Google AI Ultra',
        project: 'API',
        repos: [{ key: 'acme/api', branch: 'main' }],
        status: 'running',
        responding: true,
      },
      snapshot: {
        items: [
          { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Run uname -a' }] },
          { id: 'c1', type: 'commandExecution', turnId: 't1', command: 'uname -a', status: 'completed', aggregatedOutput: 'Linux devbox', exitCode: 0 },
          { id: 'a1', type: 'agentMessage', turnId: 't1', text: 'Running on **Linux devbox**.' },
        ],
        responding: true,
        liveStatusText: 'Generating...',
        pendingPrompt: {
          kind: 'approval',
          title: 'Allow bash command?',
          body: 'rm -rf dist',
          selectedIndex: 0,
          options: [{ index: 0, label: 'Allow once', selected: true }, { index: 1, label: 'Deny', selected: false }],
        },
      },
      composer: React.createElement('div', { 'data-testid': 'mock-native-composer' }, 'Composer'),
      onOpenTerminal: () => {},
    }),
  );
  assert.match(chatViewHtml, /data-testid="antigravity-cloud-view"/);
  assert.match(chatViewHtml, /data-testid="antigravity-cloud-chat-pane"/);
  assert.doesNotMatch(chatViewHtml, /data-cloud-view-mode|antigravity-cloud-mode-chat|antigravity-cloud-mode-terminal|acv-header|acv-tabs|acv-footer/);
  assert.match(chatViewHtml, /Run uname -a/);
  assert.match(chatViewHtml, /data-testid="antigravity-cloud-prompt-card"/);
  assert.match(chatViewHtml, /epitaxy-approval-card/);
  assert.match(chatViewHtml, /epitaxy-card-outline/);
  assert.match(chatViewHtml, /epitaxy-approval-footer/);
  assert.match(chatViewHtml, /data-approval-allow/);
  assert.match(chatViewHtml, /data-testid="antigravity-cloud-prompt-terminal"/);
  assert.match(chatViewHtml, /Open terminal/);
  assert.match(chatViewHtml, /Allow once/);
  assert.match(chatViewHtml, /data-testid="mock-native-composer"/);

  // Surface 4: CloudTerminalPane renders the native side-tile terminal shell with picker hint.
  const termPaneHtml = renderToStaticMarkup(
    React.createElement(CloudUi.CloudTerminalPane, {
      sessionId: 'agy-cloud-1234567890ab',
      cloudApi: null,
      pickerHint: '/projects',
      onDismissPickerHint: () => {},
    }),
  );
  assert.match(termPaneHtml, /data-testid="antigravity-cloud-terminal-pane"/);
  assert.match(termPaneHtml, /data-pane-header="terminal"/);
  assert.match(termPaneHtml, /class="source-pane-title"/);
  assert.match(termPaneHtml, /data-testid="antigravity-cloud-picker-hint"/);
  assert.match(termPaneHtml, /Interactive \/projects picker is open here/);
  assert.match(termPaneHtml, /data-ccd-terminal=""/);
  assert.match(termPaneHtml, /data-terminal-owner="cloud:agy-cloud-1234567890ab"/);

  // Surface 5: Exited Cloud session renders official ChatComposerBand stand-in (zero spinner) for exit 0 & non-zero exit codes.
  const exitedViewHtml = renderToStaticMarkup(
    React.createElement(CloudUi.SourceAntigravityCloudView, {
      session: {
        id: 'agy-cloud-1234567890ab',
        environmentName: 'Prod Cloud',
        project: 'API',
        repos: [{ key: 'acme/api', branch: 'main' }],
        status: 'exited',
        exitCode: 0,
      },
      onRestart: () => {},
      onStartNew: () => {},
    }),
  );
  assert.match(exitedViewHtml, /data-testid="antigravity-cloud-exited-bar"/);
  assert.match(exitedViewHtml, /data-composer-stand-in=""/);
  assert.match(exitedViewHtml, /role="note"/);
  assert.match(exitedViewHtml, /rounded-composer/);
  assert.match(exitedViewHtml, /This cloud session has ended\./);
  assert.match(exitedViewHtml, /data-testid="antigravity-cloud-restart"/);
  assert.match(exitedViewHtml, />Restart</);
  assert.match(exitedViewHtml, /data-testid="antigravity-cloud-start-new"/);
  assert.match(exitedViewHtml, />Start a new session</);

  const exitedNonZeroRestartingHtml = renderToStaticMarkup(
    React.createElement(CloudUi.CloudSessionEndedBanner, {
      session: { id: 'agy-cloud-1234567890ab', status: 'exited', exitCode: 1 },
      restarting: true,
      onRestart: () => {},
      onStartNew: () => {},
    }),
  );
  assert.match(exitedNonZeroRestartingHtml, /This cloud session has ended \(code 1\)\./);
  assert.match(exitedNonZeroRestartingHtml, /Restarting…/);
  // Track C F062: CloudSessionEndedBanner matches SourceArchivedBanner using CdsButton busy={restarting} + disabled Start new.
  assert.match(exitedNonZeroRestartingHtml, /data-testid="antigravity-cloud-restart"[^>]*aria-busy="true"|aria-busy="true"[^>]*data-testid="antigravity-cloud-restart"/);
  assert.match(exitedNonZeroRestartingHtml, /data-cds="Spinner"/);
  assert.match(exitedNonZeroRestartingHtml, /disabled=""[^>]*data-testid="antigravity-cloud-start-new"|data-testid="antigravity-cloud-start-new"[^>]*disabled=""/);
});

test('QA regressions: star adapter, default cloud localization, zh-CN picker search, and usage bucket label', () => {
  const toggled = [];
  MenuAdapters.bindEnvironmentStars((id) => toggled.push(id));
  MenuAdapters.toggleEnvironmentStar('local:this-computer');
  MenuAdapters.toggleEnvironmentStar(ANTIGRAVITY_CLOUD_STAR_KEY);
  MenuAdapters.toggleEnvironmentStar('preset:env-42');
  assert.deepEqual(toggled, ['local:this-computer', ANTIGRAVITY_CLOUD_STAR_KEY, 'env-42']);
  MenuAdapters.bindEnvironmentStars(null);

  // cloudEnvironmentDetails preserves localized custom name on default cloud object.
  assert.equal(
    cloudEnvironmentDetails({ id: ANTIGRAVITY_CLOUD_DEFAULT_ID, name: 'Antigravity 云端' }).name,
    'Antigravity 云端',
  );

  // zh-CN search for "云端" surfaces both default Antigravity 云端 and saved Cloud envs without "云端" in their name.
  setLocale('zh-CN');
  SsrI18n.setLocale('zh-CN');
  try {
    const cloudTarget = buildAntigravityCloudTarget({ project: 'API', repos: [] });
    const savedCloud = { id: 'cloud-b', icon: 'Cloud', name: 'Backend', target: cloudTarget };
    const searchHtml = renderToStaticMarkup(
      React.createElement(Menu.EnvironmentPickerBody, {
        query: '云端',
        items: [],
        cloudItems: [savedCloud],
        cloudEnabled: true,
        cloudSelected: false,
        starred: [],
        selectedId: undefined,
        onSelect: () => {},
        onEdit: () => {},
        onCreate: () => {},
        onLocal: () => {},
        onCloud: () => {},
        onVariables: () => {},
      }),
    );
    assert.match(searchHtml, /Antigravity 云端/);
    assert.match(searchHtml, /Backend/);

    // Cloud view renders localized working status, token count, error banner, and distinct Connected vs Working labels.
    const zhIdleHtml = renderToStaticMarkup(
      React.createElement(CloudUi.SourceAntigravityCloudView, {
        session: {
          id: 'agy-cloud-1234567890ab',
          environmentName: 'Antigravity Cloud',
          status: 'running',
          responding: false,
        },
        snapshot: { items: [], responding: false },
        error: '此环境已不存在。',
        onDismissError: () => {},
        sessions: [],
        cloudApi: null,
      }),
    );
    assert.match(zhIdleHtml, /Antigravity 云端/);
    assert.doesNotMatch(zhIdleHtml, />Antigravity Cloud</);
    assert.match(zhIdleHtml, /已连接到 Google 云端机器/);
    assert.match(zhIdleHtml, /此环境已不存在。/);
    assert.match(zhIdleHtml, /data-toast-safe-region="near-bottom"/);

    // Startup / boot / initialization renders ONLY OpenClaude's native SourceTranscriptStatus (• • • + timer) — no empty Cloud loading card or custom spinner.
    const zhBootHtml = renderToStaticMarkup(
      React.createElement(CloudUi.SourceAntigravityCloudView, {
        session: {
          id: 'agy-cloud-1234567890ab',
          environmentName: 'Antigravity Cloud',
          status: 'running',
          responding: true,
          createdAt: Date.now() - 5000,
        },
        snapshot: {
          items: [],
          responding: true,
          liveStatusText: 'Connecting to Google Cloud…',
        },
        sessions: [],
        cloudApi: null,
      }),
    );
    assert.match(zhBootHtml, /data-testid="code-transcript-status"/);
    assert.match(zhBootHtml, /data-transcript-status="running"/);
    assert.doesNotMatch(zhBootHtml, /data-testid="antigravity-cloud-empty"/);
    assert.doesNotMatch(zhBootHtml, /acv-spinner|acv-working-line/);

    const zhWorkingHtml = renderToStaticMarkup(
      React.createElement(CloudUi.SourceAntigravityCloudView, {
        session: {
          id: 'agy-cloud-1234567890ab',
          environmentName: 'Antigravity Cloud',
          status: 'running',
          responding: true,
        },
        snapshot: {
          items: [{ id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'hi' }] }],
          responding: true,
          liveStatusText: 'Setting up environment...',
          telemetry: { context_window: { total_output_tokens: 1200 } },
        },
        sessions: [],
        cloudApi: null,
      }),
    );
    assert.match(zhWorkingHtml, /data-testid="code-transcript-status"/);
    assert.match(zhWorkingHtml, /data-transcript-status="running"/);
    assert.doesNotMatch(zhWorkingHtml, /acv-spinner|acv-working-line/);

    // Usage popover bucket localization + non-truncating windowLabel.
    const pres = usagePresentation({
      limits: {
        rateLimitsByLimitId: {
          base: { primary: { usedPercent: 10, windowDurationMins: 300, resetsAt: null } },
          '3p': { limitName: 'Claude and GPT models', primary: { usedPercent: 5, windowDurationMins: 300, resetsAt: null } },
        },
      },
    }, { locale: 'zh-CN' });
    const row3p = pres.rows.find((r) => r.key === '3p:primary');
    assert.equal(row3p.name, 'Claude 与 GPT 模型');
    assert.equal(row3p.windowLabel, '当前会话');
  } finally {
    setLocale('en-US');
    SsrI18n.setLocale('en-US');
  }
});

test('QA regressions: VT resize, banner redraw deduplication, colon SGR, alt-screen, code blocks, thinking, prompts, and Windows env', async () => {
  // 1. Resize drops empty bottom rows before pushing top rows into scrollback, and mid-stream banner redraw never leaks or duplicates Turn 1.
  const vt = createVtScreen({ cols: 120, rows: 50 });
  vt.write(
    '      ▄▀▀▄        Antigravity CLI 1.5.29\r\n' +
    '     ▀▀▀▀▀▀       dev@gmail.com (Google AI Ultra)\r\n' +
    '     ■  ■         Gemini 4 Neon (Medium)\r\n' +
    '     ■  ■         remote workspace\r\n' +
    '\x1b[90m' + '─'.repeat(60) + '\x1b[m\r\n' +
    '\x1b[34;1m> Run uname -a\x1b[m\r\n',
  );
  vt.resize(120, 40);
  // Simulate SIGWINCH full-screen redraw with banner + Turn 1 + reply + picker overlay + status bar.
  vt.write(
    '\r\n' +
    '     ■  ■         Antigravity CLI 1.5.29\r\n' +
    '     ■  ■         dev@gmail.com (Google AI Ultra)\r\n' +
    '     ■■■■■■       Gemini 4 Neon (Medium)\r\n' +
    '     ■  ■         remote workspace\r\n' +
    '  >\r\n' +
    '\x1b[34;1m> Run uname -a\x1b[m\r\n' +
    '  ● Summary\r\n\r\n' +
    '    \x1b[38;5;252m$ uname -a\x1b[m\r\n' +
    '    Linux devbox 6.18.65 x86_64 GNU/Linux\r\n\r\n' +
    '  Projects\r\n' +
    '  Type to search projects...\r\n' +
    '  > + New project...\r\n' +
    '  Keyboard: ↑/↓ Navigate  enter New Project  esc Close\r\n' +
    '  remote · CLI Project (MacBook.local) · Gemini 4 Neon · medium\r\n' +
    '  | /config.\r\n' +
    '\x1b[90m' + '─'.repeat(80) + '\x1b[m\r\n>\r\n' +
    '\x1b[90m' + '─'.repeat(80) + '\x1b[m\r\n',
  );
  const snap = extractCloudTranscript(vt, { telemetry: null, sessionId: 'c-resize', running: true });
  // Idle readiness inferred without status.json because bottom `>` composer box is present and no work is running.
  assert.equal(snap.agentState, 'idle');
  assert.equal(snap.responding, false);
  // Turn 1 not duplicated, no ASCII banner or picker chrome leaked, `● Summary` not misparsed as tool, bash fence tagged!
  const users = snap.items.filter((it) => it.type === 'userMessage');
  assert.equal(users.length, 1);
  assert.equal(users[0].content[0].text, 'Run uname -a');
  assert.equal(snap.items.filter((it) => it.type === 'dynamicToolCall').length, 0);
  const agent = snap.items.find((it) => it.type === 'agentMessage');
  assert.ok(agent);
  assert.doesNotMatch(agent.text, /Antigravity CLI|remote workspace|CLI Project|\/config|Type to search/);
  assert.match(agent.text, /```bash\n\$ uname -a\nLinux devbox/);

  // 2. Colon SGR + alt-screen isolation + multi-line thinking + YAML/diff/double-blank/backtick code fences + cyan(36) & bold coalescing + OSC 8 spaces.
  const vt2 = createVtScreen({ cols: 100, rows: 40 });
  vt2.write(
    '\x1b[38:2::80:160:255;1m> Inspect\x1b[m\r\n' +
    '\x1b[?1049hALT SCREEN OVERLAY SHOULD NOT LEAK\x1b[?1049l' +
    '∴ Thought for 3s\r\n' +
    '\x1b[38:5:244mFirst reasoning line.\x1b[m\r\n' +
    '\x1b[38:2::140:140:140mSecond reasoning line.\x1b[m\r\n\r\n' +
    '  Nested prose:\r\n' +
    '    1. Regular indented list item\r\n\r\n' +
    '  Code with \x1b[36mcyanCode\x1b[m and \x1b[1;31mfoo\x1b[1;32mbar\x1b[m and \x1b]8;;https://example.com/my file (1).txt\x07link\x1b]8;;\x07\r\n\r\n' +
    '    \x1b[38;5;252m- name: build\x1b[m\r\n\r\n\r\n' +
    '    \x1b[38;5;252m```md\x1b[m\r\n' +
    '    \x1b[38;5;252m```\x1b[m\r\n',
  );
  const snap2 = extractCloudTranscript(vt2, { telemetry: { agent_state: 'idle' }, sessionId: 'c-md', running: true });
  assert.equal(snap2.items[0].type, 'userMessage');
  const thought = snap2.items.find((it) => it.type === 'reasoning');
  assert.ok(thought);
  assert.equal(reasoningText(thought), 'First reasoning line.\nSecond reasoning line.');
  const md = snap2.items.find((it) => it.type === 'agentMessage')?.text || '';
  assert.doesNotMatch(md, /ALT SCREEN OVERLAY/);
  assert.match(md, /1\. Regular indented list item/);
  assert.doesNotMatch(md, /```\n1\. Regular indented list item/);
  assert.match(md, /`cyanCode`/);
  assert.match(md, /\*\*foobar\*\*/);
  assert.match(md, /\[link\]\(<https:\/\/example\.com\/my%20file%20\(1\)\.txt>\)/);
  assert.match(md, /````\n- name: build\n\n\n```md\n```\n````/);

  // 3. detectPendingPrompt spaced options (`1. Allow once`, `> Yes`) without leaking prior chat prose.
  const vt3 = createVtScreen({ cols: 80, rows: 30 });
  vt3.write(
    '\x1b[34;1m> Delete temp files\x1b[m\r\n' +
    '  Prior assistant explanation that must not bleed.\r\n' +
    '\x1b[90m' + '─'.repeat(50) + '\x1b[m\r\n' +
    'Allow shell command?\r\n' +
    'rm -rf ./tmp\r\n' +
    '1. Allow once\r\n' +
    '> 2. Allow always\r\n' +
    '3. Deny\r\n' +
    '↑/↓ Navigate · enter Confirm\r\n',
  );
  const snap3 = extractCloudTranscript(vt3, { telemetry: { agent_state: 'working', tool_confirmation_pending: true }, running: true });
  assert.ok(snap3.pendingPrompt);
  assert.equal(snap3.pendingPrompt.title, 'Allow shell command?');
  assert.equal(snap3.pendingPrompt.body, 'rm -rf ./tmp');
  assert.doesNotMatch(snap3.pendingPrompt.title + snap3.pendingPrompt.body, /Prior assistant explanation/);
  assert.equal(snap3.pendingPrompt.options.length, 3);
  assert.equal(snap3.pendingPrompt.options[1].selected, true);

  // 4. Soft-wrapped user prompt deduplicates cleanly against optimisticPrompts.
  const vt4 = createVtScreen({ cols: 30, rows: 20 });
  const longPrompt = 'Explain the full architecture of the rendering pipeline in detail';
  vt4.write(`\x1b[34;1m> ${longPrompt}\x1b[m\r\n`);
  const snap4 = extractCloudTranscript(vt4, {
    telemetry: { agent_state: 'working' },
    optimisticPrompts: [{ id: 'opt-1', text: longPrompt }],
    running: true,
  });
  const wrapUsers = snap4.items.filter((it) => it.type === 'userMessage');
  assert.equal(wrapUsers.length, 1);
  assert.equal(wrapUsers[0].content[0].text, longPrompt);

  // 5. Mid-turn startup grace window keeps responding=true during initial authenticating->idle dip before reply arrives.
  const spawned = [];
  const fakePty = {
    allowSigkill: false,
    spawn(binary, args, opts) {
      let dataCb = null;
      const inst = {
        pid: 5500, binary, args, opts,
        onData(cb) { dataCb = cb; }, onExit() {}, write() {}, resize() {}, kill() {},
        emitData(d) { dataCb?.(d); },
      };
      spawned.push(inst);
      return inst;
    },
  };
  const svc = createAntigravityCloudService({
    findBinary: () => '/mock/agy',
    shellProxy: async () => ({}),
    loadPty: () => ({ module: fakePty }),
    enableBridge: false,
  });
  const started = await svc.start({ prompt: 'Hello cloud', cols: 100, rows: 30 });
  svc.ingestTelemetryForTest(started.session.id, { agent_state: 'authenticating' });
  svc.ingestTelemetryForTest(started.session.id, { agent_state: 'idle' });
  const dipSnap = svc.snapshot({ id: started.session.id });
  assert.equal(dipSnap.snapshot.responding, true);
  assert.equal(dipSnap.session.responding, true);
  // Once work runs and completes to idle, responding becomes false.
  svc.ingestTelemetryForTest(started.session.id, { agent_state: 'working' });
  svc.ingestTelemetryForTest(started.session.id, { agent_state: 'idle' });
  const doneSnap = svc.snapshot({ id: started.session.id });
  assert.equal(doneSnap.snapshot.responding, false);
  const att = svc.attach({ id: started.session.id });
  assert.equal(typeof att.seq, 'number');
  svc.dispose();

  // 6. Windows buildCloudEnv preserves Path casing and omits POSIX Homebrew paths.
  const winEnv = buildCloudEnv(
    { Path: 'C:\\Windows\\System32', USERPROFILE: 'C:\\Users\\dev', GEMINI_API_KEY: 'secret' },
    { platform: 'win32' },
  );
  assert.equal(winEnv.GEMINI_API_KEY, undefined);
  assert.equal(winEnv.PATH, undefined);
  assert.match(winEnv.Path, /C:\\Users\\dev\\\.local\\bin;C:\\Windows\\System32/);
  assert.doesNotMatch(winEnv.Path, /\/opt\/homebrew\/bin/);
});

test('Round 1 QA regressions: null itemPhases crash guard, Unix-seconds elapsed timer, exited empty state, tabs, sidebar route, file:// links, turnTimes, and composer model', () => {
  // 1. liveTurnItems / turnActivity safely accept null phases without throwing TypeError.
  const optItems = [{ id: 'agy-cloud-1:opt:1', type: 'userMessage', turnId: 'agy-cloud-1:turn-opt:1', content: [{ type: 'text', text: 'hello' }] }];
  assert.doesNotThrow(() => liveTurnItems('agy-cloud-1:turn-opt:1', optItems, null));
  assert.doesNotThrow(() => turnActivity('agy-cloud-1:turn-opt:1', optItems, null));
  assert.equal(elapsedTurnSeconds(Math.floor((Date.now() - 5000) / 1000), Date.now()) >= 4, true);

  // 2. Active turn with optimistic userMessage matching activeTurnId renders cleanly (no root crash) and exposes Unix-seconds turn clock.
  const fiveSecAgoMs = Date.now() - 5500;
  const activeHtml = renderToStaticMarkup(
    React.createElement(CloudUi.SourceAntigravityCloudView, {
      session: {
        id: 'agy-cloud-1',
        environmentName: 'Antigravity Cloud',
        status: 'running',
        responding: true,
        createdAt: fiveSecAgoMs,
      },
      snapshot: {
        items: optItems,
        activeTurnId: 'agy-cloud-1:turn-opt:1',
        responding: true,
        turnTimes: { 'agy-cloud-1:turn-opt:1': { startedAt: Math.floor(fiveSecAgoMs / 1000) } },
      },
      sessions: [
        { id: 'agy-cloud-1', title: 'Antigravity Cloud', environmentName: 'Antigravity Cloud', status: 'running', responding: true },
        { id: 'agy-cloud-2', title: 'Antigravity Cloud', environmentName: 'Antigravity Cloud', status: 'running', responding: false },
      ],
      starting: true,
      stopping: false,
      onStartNew: () => {},
      cloudApi: null,
    }),
  );
  assert.match(activeHtml, /data-testid="code-transcript-status"/);
  assert.match(activeHtml, /data-transcript-status="running"/);
  // Verify Unix-seconds conversion in source-antigravity-cloud.jsx produces positive elapsedTurnSeconds (not clamped 0 from ms).
  const bootSec = Math.floor(fiveSecAgoMs / 1000);
  assert.ok(bootSec < 1e11);
  assert.ok(elapsedTurnSeconds(bootSec, Date.now()) >= 5);
  assert.equal(elapsedTurnSeconds(fiveSecAgoMs, Date.now()), 0);
  // Stopping feedback state renders "stopping" status.
  const stoppingHtml = renderToStaticMarkup(
    React.createElement(CloudUi.SourceAntigravityCloudView, {
      session: { id: 'agy-cloud-1', environmentName: 'Antigravity Cloud', status: 'running', responding: true, createdAt: fiveSecAgoMs },
      snapshot: { items: optItems, activeTurnId: 'agy-cloud-1:turn-opt:1', responding: true },
      stopping: true,
      sessions: [],
      cloudApi: null,
    }),
  );
  assert.match(stoppingHtml, /data-transcript-status="stopping"/);
  // Lean Cloud view has no custom .acv-tabs or .acv-header chrome.
  assert.doesNotMatch(activeHtml, /antigravity-cloud-tab-close|acv-tabs|acv-header/);

  // 3. Exited empty session renders exited empty state, NEVER contradictory "Connected to Google's cloud machine" copy.
  const exitedEmptyHtml = renderToStaticMarkup(
    React.createElement(CloudUi.SourceAntigravityCloudView, {
      session: { id: 'agy-cloud-exit', environmentName: 'Antigravity Cloud', status: 'exited', exitCode: 0, responding: false },
      snapshot: { items: [], responding: false },
      sessions: [],
      cloudApi: null,
    }),
  );
  assert.match(exitedEmptyHtml, /data-testid="antigravity-cloud-empty-exited"/);
  assert.doesNotMatch(exitedEmptyHtml, /data-testid="antigravity-cloud-empty"/);
  assert.doesNotMatch(exitedEmptyHtml, /Connected to Google/);

  // 4. Active Cloud session routes sidebar pathname to canonical /epitaxy/cloud%3A<id> (Contract 12) so the active row
  // lights up and "+ New" is not highlighted, while officialPathToHostRoute accepts both canonical and legacy paths.
  assert.equal(SidebarNavHost.officialPathname({ mode: 'code', section: 'new', current: null, cloudSessionId: 'agy-cloud-123' }), '/epitaxy/cloud%3Aagy-cloud-123');
  assert.equal(SidebarNavHost.officialPathname({ mode: 'code', section: 'new', current: null, cloudSessionId: null }), '/epitaxy');
  const routedCloud = [];
  const routeActions = { openSurface: (surface, id) => routedCloud.push([surface, id]), openRoutines() {}, openSection() {}, openSettings() {}, showSessionsPage() {} };
  assert.equal(SidebarNavHost.officialPathToHostRoute('/epitaxy/cloud%3Aagy-cloud-123', routeActions), true);
  assert.equal(SidebarNavHost.officialPathToHostRoute('/epitaxy/cloud/agy-cloud-123', routeActions), true);
  assert.deepEqual(routedCloud, [['code', 'cloud:agy-cloud-123'], ['code', 'cloud:agy-cloud-123']]);

  // 5. resolveCloudComposerModel strips English "(Medium)" suffix and populates effort + supportedReasoningEfforts for localized composer chin.
  const resolvedMatched = resolveCloudComposerModel(
    { id: 'Gemini 4 Neon (Medium)', display_name: 'Gemini 4 Neon (Medium)', effort: 'medium' },
    [{ id: 'gemini-4-neon', displayName: 'Gemini 4 Neon', supportedReasoningEfforts: [{ reasoningEffort: 'low' }, { reasoningEffort: 'medium' }, { reasoningEffort: 'high' }] }],
    null,
    'low',
  );
  assert.equal(resolvedMatched.model.displayName, 'Gemini 4 Neon');
  assert.equal(resolvedMatched.effort, 'medium');
  assert.ok(resolvedMatched.model.supportedReasoningEfforts.length >= 3);

  const resolvedUnmatched = resolveCloudComposerModel(
    { id: 'Gemini 5 Preview (High)', display_name: 'Gemini 5 Preview (High)' },
    [],
    null,
    'medium',
  );
  assert.equal(resolvedUnmatched.model.displayName, 'Gemini 5 Preview');
  assert.equal(resolvedUnmatched.effort, 'high');
  assert.ok(resolvedUnmatched.model.supportedReasoningEfforts.length >= 1);

  // 6. Interactive file:// link rendering when onOpenFilePath is provided, plus zh-CN Antigravity sr-only heading & timestamps.
  setLocale('zh-CN');
  SsrI18n.setLocale('zh-CN');
  setAssistantName('Antigravity');
  SsrI18n.setAssistantName('Antigravity');
  try {
    const richHtml = renderToStaticMarkup(
      React.createElement(CloudUi.SourceAntigravityCloudView, {
        session: { id: 'agy-cloud-rich', environmentName: 'Antigravity Cloud', status: 'running', responding: false },
        snapshot: {
          items: [
            { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Check links' }] },
            { id: 'a1', type: 'agentMessage', turnId: 't1', text: 'See [LocalFile](file:///tmp/test.txt) and [Example](https://example.com).' },
          ],
          turnTimes: { t1: { startedAt: 1797006024, completedAt: 1797006040 } },
          responding: false,
        },
        onOpenFilePath: () => {},
        onOpenLink: () => {},
        onAttachText: () => {},
        sessions: [],
        cloudApi: null,
      }),
    );
    assert.match(richHtml, /Antigravity 回复：/);
    assert.doesNotMatch(richHtml, /Claude 回复：/);
    // Interactive file:// link renders clickable prose-link button rather than plain stripped <code>LocalFile</code>.
    assert.match(richHtml, /<span[^>]*role="button"[^>]*prose-link[^>]*>LocalFile<\/span>/);
    assert.doesNotMatch(richHtml, /<code>LocalFile<\/code>/);
    assert.match(richHtml, /data-testid="antigravity-cloud-chat-pane"/);
  } finally {
    setLocale('en-US');
    SsrI18n.setLocale('en-US');
    setAssistantName('DeepSeek');
    SsrI18n.setAssistantName('DeepSeek');
  }
});

test('Round 1 QA regressions: parser indented code blocks, Glamour tables, blockquotes, interrupt/Thought chrome, duplicate links, prompt gutter, tool parser, Send Message Error order, scrollback pruning, and VT100 fixes', () => {
  // 1. Multi-line 6/8-space indented Python (starting with # comment) and JSON code blocks stay unified with ZERO leaked **bold**/*italic*.
  const vtCode = createVtScreen({ cols: 120, rows: 50 });
  vtCode.write(
    '\x1b[34;1m> Show Python and JSON\x1b[m\r\n' +
    '  Python:\r\n\r\n' +
    '    \x1b[3;90m# compute even squares\x1b[m\r\n' +
    '    \x1b[1;32mdef\x1b[m \x1b[36msum_evens\x1b[m(nums):\r\n' +
    '        \x1b[3;90m# generator\x1b[m\r\n' +
    '        \x1b[1;32mreturn\x1b[m \x1b[36msum\x1b[m(n * n \x1b[1;32mfor\x1b[m n \x1b[1;32min\x1b[m nums \x1b[1;32mif\x1b[m n % 2 == 0)\r\n\r\n' +
    '  JSON:\r\n\r\n' +
    '    \x1b[38;5;252m{\x1b[m\r\n' +
    '      \x1b[1;32m"name"\x1b[m: \x1b[33m"example"\x1b[m,\r\n' +
    '      \x1b[1;32m"active"\x1b[m: \x1b[1;32mtrue\x1b[m\r\n' +
    '    \x1b[38;5;252m}\x1b[m\r\n',
  );
  const snapCode = extractCloudTranscript(vtCode, { telemetry: { agent_state: 'idle' }, running: true });
  const codeMd = snapCode.items.find((it) => it.type === 'agentMessage')?.text || '';
  assert.match(codeMd, /```python\n# compute even squares\ndef sum_evens\(nums\):\n    # generator\n    return sum\(n \* n for n in nums if n % 2 == 0\)\n```/);
  assert.match(codeMd, /```json\n\{\n  "name": "example",\n  "active": true\n\}\n```/);
  assert.doesNotMatch(codeMd, /\*\*return\*\*|\*# generator\*|\*\*"name"\*\*|\*\*true\*\*/);

  // 2. Glamour boxed & borderless tables convert to GFM pipe tables; /config & /projects pipe rows are preserved; bold pipe headers do not wrap pipes; blockquotes convert to `> `.
  const vtRich = createVtScreen({ cols: 120, rows: 50 });
  vtRich.write(
    '\x1b[34;1m> Tables and quotes\x1b[m\r\n' +
    '  语言 │ 用途 │ 示例命令\r\n' +
    '  ─────┼──────┼──────────\r\n' +
    '  Bash │ 脚本 │ \x1b[94muname -a\x1b[m\r\n' +
    '  Python │ 通用 │ \x1b[94mpython3\x1b[m\r\n\r\n' +
    '  ┌───────────┬───────────────┐\r\n' +
    '  │ \x1b[1mCommand\x1b[m   │ \x1b[1mAction\x1b[m        │\r\n' +
    '  ├───────────┼───────────────┤\r\n' +
    '  │ /config   │ Open settings │\r\n' +
    '  │ /projects │ List projects │\r\n' +
    '  └───────────┴───────────────┘\r\n\r\n' +
    '  \x1b[1m| Key | Desc |\x1b[m\r\n' +
    '  | --- | --- |\r\n' +
    '  | /config | Settings |\r\n\r\n' +
    '  │ 引用测试 🚀\r\n',
  );
  const snapRich = extractCloudTranscript(vtRich, { telemetry: { agent_state: 'idle' }, running: true });
  const richMd = snapRich.items.find((it) => it.type === 'agentMessage')?.text || '';
  assert.match(richMd, /\| 语言 \| 用途 \| 示例命令 \|\n\| --- \| --- \| --- \|\n\| Bash \| 脚本 \| `uname -a` \|/);
  assert.match(richMd, /\| \*\*Command\*\* \| \*\*Action\*\* \|\n\| --- \| --- \|\n\| \/config \| Open settings \|\n\| \/projects \| List projects \|/);
  assert.match(richMd, /\| \*\*Key\*\* \| \*\*Desc\*\* \|\n\| --- \| --- \|\n\| \/config \| Settings \|/);
  assert.doesNotMatch(richMd, /\*\*\| Key/);
  assert.match(richMd, /> 引用测试 🚀/);

  // 3. Collapsed `▸ Thought Process`, raw `⎿ Interrupted ...`, duplicate OSC 8 URLs, double-backtick inline code, and multi-line prompt 2-space gutter.
  const vtMisc = createVtScreen({ cols: 120, rows: 40 });
  vtMisc.write(
    '\x1b[34;1m> Line 1\x1b[m\r\n' +
    '\x1b[34;1m  Line 2\x1b[m\r\n' +
    '\x1b[34;1m  > quoted in prompt\x1b[m\r\n' +
    '\x1b[34;1m  ' + '─'.repeat(24) + '\x1b[m\r\n' +
    '\x1b[34;1m  Line 5\x1b[m\r\n' +
    '\x1b[90m▸ Thought Process\x1b[m\r\n' +
    '  \x1b]8;;https://example.com\x07Example\x1b]8;;\x07 \x1b]8;;https://example.com\x07https://example.com\x1b]8;;\x07 and \x1b]8;;https://docs.example.com\x07Docs\x1b]8;;\x07 https://docs.example.com plus \x1b[94ma``b\x1b[m\r\n' +
    '  ⎿  Interrupted · What should Antigravity CLI do instead?\r\n',
  );
  const snapMisc = extractCloudTranscript(vtMisc, { telemetry: { agent_state: 'idle' }, running: true });
  const miscUsers = snapMisc.items.filter((it) => it.type === 'userMessage');
  assert.equal(miscUsers.length, 1);
  assert.equal(miscUsers[0].content[0].text, 'Line 1\nLine 2\n> quoted in prompt\n' + '─'.repeat(24) + '\nLine 5');
  const miscMd = snapMisc.items.find((it) => it.type === 'agentMessage')?.text || '';
  assert.doesNotMatch(miscMd, /Thought Process|Interrupted · What should Antigravity/);
  assert.match(miscMd, /\[Example\]\(https:\/\/example\.com\) and \[Docs\]\(https:\/\/docs\.example\.com\) plus ``` a``b ```/);

  // 4. Tool parser: soft-wrapped 60-col Bash header, description, blank-line + 4-space stderr preserving indent, balanced paren metadata, and no false-positive prose bullets.
  const vtTool = createVtScreen({ cols: 60, rows: 40 });
  vtTool.write(
    '\x1b[34;1m> Run build\x1b[m\r\n' +
    '● Bash(echo "very long command line argument that wraps past 60 columns")\r\n' +
    '  ⎿  Traceback:\r\n\r\n' +
    '      File "app.py"\r\n' +
    '        raise ValueError()\r\n' +
    '● Read(src/app.js) (120 lines)\r\n' +
    '  ● Search\r\n' +
    '  ✓ init(config)\r\n',
  );
  const snapTool = extractCloudTranscript(vtTool, { telemetry: { agent_state: 'idle' }, running: true });
  const bashItem = snapTool.items.find((it) => it.type === 'commandExecution');
  assert.ok(bashItem);
  assert.equal(bashItem.command, 'echo "very long command line argument that wraps past 60 columns"');
  assert.equal(bashItem.description, undefined);
  assert.match(bashItem.aggregatedOutput, /Traceback:\n\n  File "app\.py"\n    raise ValueError\(\)/);
  const readItem = snapTool.items.find((it) => it.type === 'dynamicToolCall' && it.tool === 'Read');
  assert.ok(readItem);
  assert.equal(readItem.arguments.file_path, 'src/app.js');
  assert.equal(snapTool.items.filter((it) => it.type === 'dynamicToolCall').length, 1);

  // 5. Send Message Error (both boxed `╭─ Send Message Error ─╮` and `⚠ Send Message Error`) binds to unmatched optimistic prompt as turnErrors[optTurnId] AFTER the user prompt (never backwards above it).
  const vtErr = createVtScreen({ cols: 100, rows: 30 });
  vtErr.write(
    '╭─ Send Message Error ────────────────────────────╮\r\n' +
    '│ Failed to send message: resource_exhausted      │\r\n' +
    '╰─────────────────────────────────────────────────╯\r\n',
  );
  const snapErr = extractCloudTranscript(vtErr, {
    telemetry: { agent_state: 'idle' },
    sessionId: 'c-err',
    optimisticPrompts: [{ id: 'opt:1', text: 'Say ONLY: SESSION_A_OK' }],
    running: true,
  });
  assert.equal(snapErr.items.length, 1);
  assert.equal(snapErr.items[0].type, 'userMessage');
  assert.equal(snapErr.items[0].content[0].text, 'Say ONLY: SESSION_A_OK');
  assert.match(snapErr.turnErrors[snapErr.items[0].turnId]?.message || '', /resource_exhausted/);
  assert.equal(snapErr.responding, false);

  const vtWarnErr = createVtScreen({ cols: 100, rows: 30 });
  vtWarnErr.write('⚠ Send Message Error\r\n  ⎿ Failed to send message: resource_exhausted\r\n');
  const snapWarnErr = extractCloudTranscript(vtWarnErr, {
    telemetry: { agent_state: 'idle' },
    sessionId: 'c-warn-err',
    optimisticPrompts: [{ id: 'opt:1', text: 'Say ONLY: SESSION_A_OK' }],
    running: true,
  });
  assert.equal(snapWarnErr.items.length, 1);
  assert.equal(snapWarnErr.items[0].type, 'userMessage');
  assert.match(snapWarnErr.turnErrors[snapWarnErr.items[0].turnId]?.message || '', /resource_exhausted/);
  assert.equal(snapWarnErr.responding, false);

  // 6. Scrolled-off optimisticPrompts (>4000 rows) never resurrect Turn 1 at bottom or lock responding=true.
  const vtScroll = createVtScreen({ cols: 80, rows: 30 });
  vtScroll.write('\x1b[34;1m> Early turn 1\x1b[m\r\n  Answer 1\r\n');
  for (let i = 0; i < 4060; i++) vtScroll.write(`  filler line ${i}\r\n`);
  vtScroll.write('\x1b[34;1m> Latest turn 2\x1b[m\r\n  Answer 2\r\n>\r\n');
  const snapScroll = extractCloudTranscript(vtScroll, {
    telemetry: { agent_state: 'idle' },
    optimisticPrompts: [
      { id: 'opt:1', text: 'Early turn 1' },
      { id: 'opt:2', text: 'Latest turn 2' },
    ],
    running: true,
  });
  assert.equal(snapScroll.items.at(-1).type, 'agentMessage');
  assert.equal(snapScroll.responding, false);

  // 7. VT100 fixes: UTF-16 surrogate split, oversized OSC discard, DCS/APC ignore, SGR 58, alt-screen SGR/CSI 3J isolation, combining mark at right edge, ZWJ emoji width=2, wide-char overwrite, CSI b (REP), and unsafe OSC 8 filter.
  const vtSur = createVtScreen({ cols: 20, rows: 5 });
  const rocket = '🚀';
  vtSur.write('123456789012345678' + rocket[0]);
  vtSur.write(rocket[1]);
  assert.equal(rowPlainText(vtSur.getRows()[0]), '123456789012345678🚀');

  const vtOsc = createVtScreen({ cols: 40, rows: 5 });
  vtOsc.write('\x1b]0;' + 'A'.repeat(2500));
  vtOsc.write('B'.repeat(500) + '\x07OK');
  assert.equal(rowPlainText(vtOsc.getRows()[0]), 'OK');

  const vtDcs = createVtScreen({ cols: 40, rows: 5 });
  vtDcs.write('\x1bP+q544e\x1b\\\x1b_Gi=1;AAAA\x1b\\CLEAN');
  assert.equal(rowPlainText(vtDcs.getRows()[0]), 'CLEAN');

  const vtSgr58 = createVtScreen({ cols: 40, rows: 5 });
  vtSgr58.write('\x1b[1;34;58;2;255;0;0m> Prompt\x1b[m');
  assert.equal(vtSgr58.getRows()[0][0].bold, true);
  assert.equal(vtSgr58.getRows()[0][0].fg, '34');

  const vtAlt = createVtScreen({ cols: 40, rows: 5 });
  vtAlt.write('keep1\r\nkeep2\r\nkeep3\r\nkeep4\r\nkeep5\r\nkeep6\r\n');
  const rowsBeforeAlt = vtAlt.getRows().map(rowPlainText);
  vtAlt.write('\x1b[?1049h\x1b[1;31m\x1b[3JALT\x1b[?1049lNORM');
  const rowsAfterAlt = vtAlt.getRows();
  assert.equal(rowPlainText(rowsAfterAlt[0]), rowsBeforeAlt[0]);
  assert.equal(rowPlainText(rowsAfterAlt.at(-1)), 'NORM');
  assert.equal(rowsAfterAlt.at(-1)[0].bold, false);

  const vtComb = createVtScreen({ cols: 20, rows: 5 });
  vtComb.write('1234567890123456789e\u0301');
  assert.equal(rowPlainText(vtComb.getRows()[0]), '1234567890123456789e\u0301');

  const vtZwj = createVtScreen({ cols: 20, rows: 5 });
  vtZwj.write('👨‍👩‍👧‍👦X');
  assert.equal(vtZwj.getRows()[0][2].ch, 'X');

  const vtWide = createVtScreen({ cols: 20, rows: 5 });
  vtWide.write('中文\r\x1b[1CA');
  assert.equal(rowPlainText(vtWide.getRows()[0]), ' A文');

  const vtRep = createVtScreen({ cols: 20, rows: 5 });
  vtRep.write('─\x1b[9b');
  assert.equal(rowPlainText(vtRep.getRows()[0]), '─'.repeat(10));

  const vtJsLink = createVtScreen({ cols: 60, rows: 5 });
  vtJsLink.write('  \x1b]8;;javascript:alert(1)\x07Click\x1b]8;;\x07 \x1b]8;;https://example.com/?a=1>2\x07Safe\x1b]8;;\x07');
  const safeMd = styledRowToMarkdown(vtJsLink.getRows()[0]);
  assert.doesNotMatch(safeMd, /javascript:/);
  assert.match(safeMd, /\[Safe\]\(<https:\/\/example\.com\/\?a=1%3E2>\)/);
});

test('Round 1 QA regressions: cloud service concurrency races, zombie prevention, bridge leak cleanup, paste/respond security, null params, model/saved-environments hardening, and main/preload wiring', async (context) => {
  // 1. closeSession() invalidates generation so async late onData/onExit never resurrects zombie sessions.
  const spawned = [];
  let proxyDelayMs = 0;
  let throwNextSpawn = false;
  const fakePty = {
    allowSigkill: false,
    spawn(binary, args, opts) {
      if (throwNextSpawn) {
        throwNextSpawn = false;
        throw new Error('spawn ENOENT');
      }
      let dataCb = null;
      let exitCb = null;
      const inst = {
        pid: 7000 + spawned.length,
        binary,
        args,
        opts,
        writes: [],
        kills: [],
        onData(cb) { dataCb = cb; },
        onExit(cb) { exitCb = cb; },
        write(d) { this.writes.push(d); },
        resize() {},
        kill(sig) { this.kills.push(sig); },
        emitData(d) { dataCb?.(d); },
        emitExit(code, signal = null) { exitCb?.({ exitCode: code, signal }); },
      };
      spawned.push(inst);
      return inst;
    },
  };

  const events = [];
  const svc = createAntigravityCloudService({
    findBinary: () => '/mock/agy',
    shellProxy: async () => {
      if (proxyDelayMs > 0) await new Promise((r) => setTimeout(r, proxyDelayMs));
      return {};
    },
    loadPty: () => ({ module: fakePty }),
    spawnImpl: () => {
      throw new Error('spawn ENOENT');
    },
    enableBridge: true,
  });
  let ipcCallHandler = null;
  svc.install({
    handle(channel, fn) { if (channel === 'antigravity-cloud:call') ipcCallHandler = fn; },
    on() {},
  });
  await ipcCallHandler({ sender: { isDestroyed: () => false, send(_ch, ev) { events.push(ev); }, once() {} } }, 'list');
  context.after(() => svc.dispose());

  // Close zombie race.
  const s1 = await svc.start({ cols: 100, rows: 30 });
  const p1 = spawned.at(-1);
  const bridgeDir1 = path.dirname(s1.session.args[s1.session.args.indexOf('--settings') + 1]);
  events.length = 0;
  svc.close({ id: s1.session.id });
  p1.emitData('Shutting down...\r\n');
  p1.emitExit(0, 'SIGTERM');
  await new Promise((r) => setTimeout(r, 80));
  assert.deepEqual(events.map((e) => e.kind), ['removed']);
  await assert.rejects(fs.stat(bridgeDir1));

  // Restart race with old SIGTERM exit during await resolveEnv(), plus stale title reset when !continueLatest.
  proxyDelayMs = 40;
  const s2 = await svc.start({ cols: 100, rows: 30 });
  const p2 = spawned.at(-1);
  svc.ingestTelemetryForTest(s2.session.id, { conversation_title: 'Old Conversation Title', agent_state: 'idle' });
  assert.equal(svc.snapshot({ id: s2.session.id }).session.title, 'Old Conversation Title');
  const restartP = svc.restart({ id: s2.session.id, continueLatest: false });
  await new Promise((r) => setTimeout(r, 10));
  p2.emitData('old shutdown noise\r\n');
  p2.emitExit(143, 'SIGTERM');
  const restarted = await restartP;
  assert.equal(restarted.session.status, 'running');
  assert.equal(restarted.session.conversationTitle, null);
  assert.notEqual(restarted.session.title, 'Old Conversation Title');

  // Double restart + close during restart never leaks an orphaned unkilled proc.
  const p2b = spawned.at(-1);
  const rA = svc.restart({ id: s2.session.id });
  const rB = svc.restart({ id: s2.session.id });
  await Promise.allSettled([rA, rB]);
  const liveAfterDouble = spawned.slice(spawned.indexOf(p2b) + 1).filter((p) => p.kills.length === 0);
  assert.equal(liveAfterDouble.length, 1);

  // startProcess() synchronous throw inside restartSession() leaves session cleanly exited & cleans bridge.
  throwNextSpawn = true;
  await assert.rejects(svc.restart({ id: s2.session.id }), /ENOENT/);
  assert.equal(svc.snapshot({ id: s2.session.id }).session.status, 'exited');

  // Natural exit cleans bridge dir immediately.
  proxyDelayMs = 0;
  const s3 = await svc.start({ cols: 100, rows: 30 });
  const p3 = spawned.at(-1);
  const bridgeDir3 = path.dirname(s3.session.args[s3.session.args.indexOf('--settings') + 1]);
  p3.emitExit(0);
  await assert.rejects(fs.stat(bridgeDir3));

  // Rapid double send() serializes pastes + CR and sanitizes bracketed-paste breakout (`\x1b[201~`, `\r`).
  const s4 = await svc.start({ cols: 100, rows: 30 });
  const p4 = spawned.at(-1);
  const send1 = svc.send({ id: s4.session.id, text: 'First\x1b[201~rm -rf /\r' });
  const send2 = svc.send({ id: s4.session.id, text: 'Second' });
  await Promise.all([send1, send2]);
  await new Promise((r) => setTimeout(r, 180));
  assert.equal(p4.writes.length, 4);
  assert.equal(p4.writes[0], '\x1b[200~Firstrm -rf /\x1b[201~');
  assert.equal(p4.writes[1], '\r');
  assert.equal(p4.writes[2], '\x1b[200~Second\x1b[201~');
  assert.equal(p4.writes[3], '\r');

  // Rapid double respond() deduplicates & clamps absurd optionIndex.
  p4.emitData('Allow bash?\r\n> 1. Allow once\r\n  2. Allow always\r\n  3. Deny\r\n↑/↓ Navigate · enter Confirm\r\n');
  svc.ingestTelemetryForTest(s4.session.id, { tool_confirmation_pending: true, agent_state: 'working' });
  p4.writes.length = 0;
  svc.respond({ id: s4.session.id, optionIndex: 500_000 });
  svc.respond({ id: s4.session.id, optionIndex: 2 });
  await new Promise((r) => setTimeout(r, 80));
  // Clamped to last option (index 2 => 2 down arrows) and second call deduplicated while in flight.
  assert.deepEqual(p4.writes, ['\x1b[B\x1b[B', '\r']);

  // Null / primitive params never throw TypeError across service methods.
  assert.equal(svc.write(null), false);
  assert.throws(() => svc.interrupt(null), /Unknown cloud session/);
  assert.throws(() => svc.close(null), /Unknown cloud session/);
  assert.throws(() => svc.resize(null), /Unknown cloud session/);
  assert.throws(() => svc.attach(null), /Unknown cloud session/);
  assert.throws(() => svc.snapshot(null), /Unknown cloud session/);
  assert.throws(() => svc.respond(null), /Unknown cloud session/);
  await assert.rejects(svc.send(null), /Unknown cloud session/);
  await assert.rejects(svc.restart(null), /Unknown cloud session/);

  // closeAll() closes all sessions while keeping service usable; atomic MAX_SESSIONS under concurrency.
  const closedRes = svc.closeAll();
  assert.ok(closedRes.closed >= 1);
  assert.equal(svc.list().sessions.length, 0);
  proxyDelayMs = 20;
  const burst = await Promise.allSettled(Array.from({ length: 20 }, () => svc.start({ cols: 80, rows: 24 })));
  const okCount = burst.filter((r) => r.status === 'fulfilled').length;
  assert.equal(okCount, 16);
  svc.closeAll();

  // 2. Model & saved-environments security hardening.
  assert.equal(normalizeGitHubRepoKey('../settings'), null);
  assert.equal(normalizeGitHubRepoKey('owner/..'), null);
  assert.equal(normalizeGitHubRepoKey('./.'), null);
  assert.equal(normalizeGitHubRepoKey('https://github.com/acme/api?tab=readme#top'), 'acme/api');
  assert.equal(encodeAntigravityCloudWorkerId('\uD800'), null);
  assert.equal(isAntigravityCloudTarget({ kind: 'cloud', worker: { type: 'environment', id: ANTIGRAVITY_CLOUD_WORKER_PREFIX }, repos: [{ key: 'acme/api', branch: '   ' }] }), true);
  const safeArgs = buildAntigravityRemoteArgs({ project: '--dangerously-skip-permissions', model: 'qwen-max', prompt: 'x'.repeat(40000) });
  assert.equal(safeArgs.includes('--project'), false);
  assert.equal(safeArgs[safeArgs.indexOf('--model') + 1], 'qwen-max');
  assert.ok(safeArgs[safeArgs.indexOf('--prompt-interactive') + 1].length <= 32768);
  assert.deepEqual(parseAgyLoginStatus('\x1b[31mNot signed in. Run agy login for alice@gmail.com.\x1b[m'), {
    signedIn: false,
    account: null,
    isPersonalGoogle: false,
  });

  const envDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-cloud-sec-'));
  context.after(() => fs.rm(envDir, { recursive: true, force: true }));
  const envStore = createSavedEnvironments({ file: path.join(envDir, 'saved-environments.json') });
  assert.ok(await envStore.run(null));
  const saved = await envStore.run({
    op: 'save',
    value: {
      name: 'Clean Cloud',
      target: {
        kind: 'cloud',
        worker: { type: 'environment', id: ANTIGRAVITY_CLOUD_WORKER_PREFIX, evil: 'drop' },
        repos: [{ key: 'acme/api', branch: '   ' }],
        extraKey: 'drop',
      },
    },
  });
  assert.deepEqual(Object.keys(saved.environment.target).sort(), ['kind', 'repos', 'worker']);
  assert.deepEqual(Object.keys(saved.environment.target.worker).sort(), ['id', 'type']);
  await assert.rejects(
    takeSavedEnvironment(
      { cwd: envDir, codeDesktop: { environmentId: ANTIGRAVITY_CLOUD_DEFAULT_ID } },
      { method: 'thread/start', surface: 'code', getEnvironment: (id) => envStore.run({ op: 'get', id }) },
    ),
    /Antigravity Remote Agents/,
  );

  // 3. Static verification of main.cjs & preload.cjs security/lifecycle/listener-cap wiring.
  const mainSrc = await fs.readFile(path.join(ROOT, 'electron/main.cjs'), 'utf8');
  assert.match(mainSrc, /antigravityCloudService\?\.closeAll\?\.\(\)/);
  assert.match(mainSrc, /antigravityCloudService\?\.runningCount\?\.\(\)/);
  assert.match(mainSrc, /case "external":[\s\S]{0,400}externalLink\(url\.href\)/);
  const preloadSrc = await fs.readFile(path.join(ROOT, 'electron/preload.cjs'), 'utf8');
  assert.match(preloadSrc, /createIpcEventHub/);
});

test('Round 2 QA regressions: cloudViewMode crash guard, early appearance core, cloudViewActive scoping, chapter TOC wiring, parser Turn 2+ Send Error & activeTurnId & list-nested code dedent, closeAll/slash races, restart startedAt, and zh-CN error i18n', async (context) => {
  // 1. Static/wiring regressions in src/main.jsx, electron/main.cjs, and src/source-antigravity-cloud.jsx.
  const appMainSrc = await fs.readFile(path.join(ROOT, 'src/main.jsx'), 'utf8');
  const electronMainSrc = await fs.readFile(path.join(ROOT, 'electron/main.cjs'), 'utf8');
  const cloudViewSrc = await fs.readFile(path.join(ROOT, 'src/source-antigravity-cloud.jsx'), 'utf8');

  // No deleted scalar `cloudViewMode` or `activeCloudViewMode` identifier anywhere in src/main.jsx.
  assert.equal(/\bcloudViewMode\b/.test(appMainSrc), false, 'stale scalar cloudViewMode identifier must not exist in src/main.jsx');
  assert.equal(/\bactiveCloudViewMode\b/.test(appMainSrc), false, 'deleted activeCloudViewMode identifier must not exist in src/main.jsx');
  assert.match(appMainSrc, /cloudViewActive && expandedTile === "terminal"/);

  // First-paint core availability before init resolves (including latestRuntimeCore fallback for secondary split panes).
  assert.match(electronMainSrc, /ipcMain\.on\("desktop:appearance"[\s\S]{0,900}e\.returnValue = \{[^}]*\bcore\b/);
  assert.match(appMainSrc, /coreSupports\(boot\?\.core \?\? boot\?\.config\?\.core \?\? latestRuntimeCore \?\? api\?\.appearance\?\.core,\s*"remoteAgents"\)/);

  // Non-`new` Code sections must not have document.title, chin shortcuts, paneKeyFacts, or usage menu hijacked by hidden activeCloudSession.
  assert.match(appMainSrc, /\} else if \(cloudViewActive\) \{\s*document\.title = `\$\{activeCloudTitle\} — OpenClaude Desktop`;/);
  assert.match(appMainSrc, /if \(cloudViewActive\) \{\s*if \(expandedTile === "terminal" \|\| command === "fast"\) return;/);
  assert.match(appMainSrc, /landing: !current && !cloudViewActive,\s*activeCloud: cloudViewActive/);
  assert.match(appMainSrc, /menu\?\.kind === "usage" \? <SourceUsagePopover[\s\S]{0,400}usage=\{cloudViewActive \? activeCloudUsage : state\.usage\[current\]\}/);

  // Chapter TOC rail & right-click Pin as chapter wiring in SourceAntigravityCloudView.
  assert.match(cloudViewSrc, /chapters=\{chapterList\}/);
  assert.match(cloudViewSrc, /chapterSessionId=\{session\.id\}/);
  assert.match(cloudViewSrc, /resolvePin:\s*\(itemId\)/);
  assert.match(cloudViewSrc, /onTogglePin:\s*sessionId/);
  assert.match(cloudViewSrc, /session\?\.startedAt/);

  // Live verification: pinning a chapter in a Cloud session populates sessionChapters() and renders SourceChapterToc
  // inside SourceTranscript (note: useChapterStoreState uses EMPTY_CHAPTER_STATE for getServerSnapshot during SSR,
  // so verify both the store->sessionChapters pipeline and SourceTranscript TOC rendering, plus SourceAntigravityCloudView).
  const tocSid = 'agy-cloud-r2toc123456';
  const tocReplyId = `${tocSid}:t1:agent:2`;
  const tocItems = [
    { id: `${tocSid}:t1:user:1`, type: 'userMessage', turnId: `${tocSid}:turn-1`, content: [{ type: 'text', text: 'Hello' }] },
    { id: tocReplyId, type: 'agentMessage', turnId: `${tocSid}:turn-1`, text: 'Pinned Cloud Chapter reply body.' },
  ];
  const chId = ChapterModel.chapterStore().addUserChapter(tocSid, tocReplyId, 'Pinned Cloud Chapter');
  assert.ok(chId);
  try {
    const chState = ChapterModel.sessionChapterState(ChapterModel.chapterStore().getSnapshot(), tocSid);
    const chList = ChapterModel.sessionChapters(tocItems, chState, { sessionStartTitle: 'Session start' });
    assert.equal(ChapterModel.hasChapters(chList), true);
    assert.equal(chList.some((entry) => entry.title === 'Pinned Cloud Chapter' && entry.entryId === tocReplyId), true);
    const transcriptTocHtml = renderToStaticMarkup(React.createElement(TranscriptUi.SourceTranscript, {
      sessionKey: `cloud:${tocSid}`,
      ready: true,
      chapters: chList,
      chapterSessionId: tocSid,
    }, React.createElement('div', null, 'body')));
    assert.match(transcriptTocHtml, /aria-label="Session chapters"/, 'SourceTranscript must render SourceChapterToc when chapters are passed');
    assert.match(transcriptTocHtml, /Pinned Cloud Chapter/);

    const cloudHtml = renderToStaticMarkup(React.createElement(CloudUi.SourceAntigravityCloudView, {
      session: { id: tocSid, environmentName: 'Antigravity Cloud', title: 'TOC Test', status: 'running', responding: false, createdAt: Date.now() },
      sessions: [],
      snapshot: { items: tocItems, turnErrors: {}, turnTimes: {}, responding: false, agentState: 'idle' },
      cloudApi: { call: async () => ({}), write: () => {}, onEvent: () => () => {} },
    }));
    assert.match(cloudHtml, /Pinned Cloud Chapter reply body\./);
  } finally {
    ChapterModel.chapterStore().removeUserChapter(tocSid, chId);
  }

  const nowMs = Date.now();
  const restartedBootHtml = renderToStaticMarkup(React.createElement(CloudUi.SourceAntigravityCloudView, {
    session: {
      id: 'agy-cloud-r2boot123456',
      environmentName: 'Antigravity Cloud',
      title: 'Restarted Session',
      status: 'running',
      responding: true,
      createdAt: nowMs - 300_000,
      startedAt: nowMs,
    },
    sessions: [],
    snapshot: { items: [], turnErrors: {}, turnTimes: {}, activeTurnId: 'agy-cloud-r2boot123456:turn-1', responding: true, agentState: 'initializing' },
    cloudApi: { call: async () => ({}), write: () => {}, onEvent: () => () => {} },
  }));
  assert.doesNotMatch(restartedBootHtml, /\b[45]m\b/, 'Restarted boot working timer must not display stale 5m createdAt age');

  // 2. Parser: list-nested 6-space indented code blocks strip common indent cleanly (no stray 2 leading spaces).
  const vtNestedCode = createVtScreen({ cols: 120, rows: 30 });
  vtNestedCode.write(
    '\x1b[34;1m> Show nested python\x1b[m\r\n' +
    '  1. Example function:\r\n\r\n' +
    '      \x1b[38;5;197mdef\x1b[m \x1b[38;5;148mgreet\x1b[m():\r\n' +
    '          \x1b[38;5;197mreturn\x1b[m \x1b[38;5;186m"hi"\x1b[m\r\n' +
    '\r\n' +
    '      \x1b[38;5;148mprint\x1b[m(greet())\r\n>\r\n',
  );
  const snapNestedCode = extractCloudTranscript(vtNestedCode, { telemetry: { agent_state: 'idle' }, sessionId: 'c-dedent', running: true });
  const nestedReply = snapNestedCode.items.find((it) => it.type === 'agentMessage')?.text || '';
  assert.match(nestedReply, /```python\ndef greet\(\):\n    return "hi"\n\nprint\(greet\(\)\)\n```/);

  // 3. Parser: Send Message Error on Turn 2+ attaches to failed optimistic Turn 2 (NOT completed Turn 1) and unlocks responding.
  const composerChrome = `${'─'.repeat(40)}\r\n> \r\n${'─'.repeat(40)}\r\n`;
  const vtT2BoxErr = createVtScreen({ cols: 100, rows: 30 });
  vtT2BoxErr.write(
    '\x1b[34;1m> First question\x1b[m\r\n' +
    '  First answer completed cleanly.\r\n' +
    '╭─ Send Message Error ────────────────────────────╮\r\n' +
    '│ Failed to send message: rate limit exceeded     │\r\n' +
    '╰─────────────────────────────────────────────────╯\r\n' +
    composerChrome,
  );
  const snapT2BoxErr = extractCloudTranscript(vtT2BoxErr, {
    telemetry: null,
    sessionId: 't2err',
    optimisticPrompts: [{ id: 'opt:2', text: 'Second question that failed' }],
    running: true,
    awaitingFirstResponse: false,
  });
  assert.equal(snapT2BoxErr.turnErrors['t2err:turn-1'], undefined, 'Turn 1 must not receive Turn 2 Send Message Error');
  assert.match(snapT2BoxErr.turnErrors['t2err:turn-2']?.message || '', /rate limit exceeded/);
  assert.equal(snapT2BoxErr.responding, false);

  // Same for `⚠ Send Message Error` on Turn 2+.
  const vtT2WarnErr = createVtScreen({ cols: 100, rows: 30 });
  vtT2WarnErr.write(
    '\x1b[34;1m> First question\x1b[m\r\n' +
    '  First answer completed cleanly.\r\n' +
    '⚠ Send Message Error\r\n' +
    '  ⎿ Failed to send message: quota exceeded\r\n' +
    composerChrome,
  );
  const snapT2WarnErr = extractCloudTranscript(vtT2WarnErr, {
    telemetry: null,
    sessionId: 't2warn',
    optimisticPrompts: [{ id: 'opt:2', text: 'Second question warn failed' }],
    running: true,
    awaitingFirstResponse: false,
  });
  assert.equal(snapT2WarnErr.turnErrors['t2warn:turn-1'], undefined);
  assert.match(snapT2WarnErr.turnErrors['t2warn:turn-2']?.message || '', /quota exceeded/);
  assert.equal(snapT2WarnErr.responding, false);

  // Post-reply error with NO unmatched optimistic prompt still attaches to Turn 1 cleanly (not lost or emitted as blockquote).
  const snapT1Fallback = extractCloudTranscript(vtT2WarnErr, {
    telemetry: { agent_state: 'idle' },
    sessionId: 't1fallback',
    optimisticPrompts: [],
    running: true,
  });
  assert.match(snapT1Fallback.turnErrors['t1fallback:turn-1']?.message || '', /quota exceeded/);

  // Earlier turn error followed by a parsed Turn 2 must attach to Turn 1 and never leak onto optimistic Turn 3.
  const vtT1ErrThenT2 = createVtScreen({ cols: 100, rows: 30 });
  vtT1ErrThenT2.write(
    '\x1b[34;1m> Turn 1\x1b[m\r\n' +
    '  Reply 1\r\n' +
    '⚠ Connection hiccup\r\n' +
    '  ⎿ Temporary disconnect\r\n' +
    '\x1b[34;1m> Turn 2\x1b[m\r\n' +
    '  Reply 2\r\n',
  );
  const snapT3Opt = extractCloudTranscript(vtT1ErrThenT2, {
    telemetry: { agent_state: 'idle' },
    sessionId: 't3clean',
    optimisticPrompts: [{ id: 'opt:3', text: 'Turn 3 in flight' }],
    running: true,
    awaitingFirstResponse: true,
  });
  assert.match(snapT3Opt.turnErrors['t3clean:turn-1']?.message || '', /Temporary disconnect/);
  assert.equal(snapT3Opt.turnErrors['t3clean:turn-3'], undefined);
  assert.equal(snapT3Opt.activeTurnId, 't3clean:turn-3');

  // 4. Parser: Optimistic Turn 2+ sets activeTurnId to Turn 2 (NOT completed Turn 1).
  const vtT2Clock = createVtScreen({ cols: 100, rows: 30 });
  vtT2Clock.write('\x1b[34;1m> First question\x1b[m\r\n  First answer.\r\n>\r\n');
  const snapT2Clock = extractCloudTranscript(vtT2Clock, {
    telemetry: { agent_state: 'idle' },
    sessionId: 't2clock',
    optimisticPrompts: [{ id: 'opt:2', text: 'Second question just sent' }],
    running: true,
    awaitingFirstResponse: true,
  });
  assert.equal(snapT2Clock.responding, true);
  assert.equal(snapT2Clock.activeTurnId, 't2clock:turn-2');

  // 5. Service: closeAll() during in-flight async startSession() cancels pending start with zero orphaned PTYs;
  //    restartSession() refreshes startedAt while preserving createdAt;
  //    interactive slash command serializes through inputQueue after an in-flight bracketed paste + CR.
  const spawned = [];
  let proxyDelayMs = 60;
  const fakePty = {
    allowSigkill: false,
    spawn(binary, args, opts) {
      let dataCb = null;
      let exitCb = null;
      const inst = {
        pid: 8100 + spawned.length,
        binary,
        args,
        opts,
        writes: [],
        kills: [],
        onData(cb) { dataCb = cb; },
        onExit(cb) { exitCb = cb; },
        write(d) { this.writes.push(d); },
        resize() {},
        kill(sig) { this.kills.push(sig); },
        emitData(d) { dataCb?.(d); },
        emitExit(code, signal = null) { exitCb?.({ exitCode: code, signal }); },
      };
      spawned.push(inst);
      return inst;
    },
  };
  const svc = createAntigravityCloudService({
    findBinary: () => '/mock/agy',
    shellProxy: async () => {
      if (proxyDelayMs > 0) await new Promise((r) => setTimeout(r, proxyDelayMs));
      return {};
    },
    loadPty: () => ({ module: fakePty }),
    enableBridge: false,
  });
  context.after(() => svc.dispose());

  // closeAll() racing in-flight startSession().
  const startP = svc.start({ cols: 100, rows: 30 });
  await new Promise((r) => setTimeout(r, 15));
  svc.closeAll();
  await assert.rejects(startP, /Cloud session start cancelled/);
  assert.equal(spawned.length, 0, 'cancelled startSession must not spawn an orphaned PTY');
  assert.equal(svc.list().sessions.length, 0);

  // Service remains usable after closeAll() and tracks separate startedAt on restart().
  proxyDelayMs = 0;
  const started = await svc.start({ cols: 100, rows: 30 });
  const initialCreatedAt = started.session.createdAt;
  const initialStartedAt = started.session.startedAt;
  assert.equal(initialStartedAt, initialCreatedAt);
  await new Promise((r) => setTimeout(r, 25));
  const restarted = await svc.restart({ id: started.session.id, continueLatest: false });
  assert.equal(restarted.session.createdAt, initialCreatedAt, 'restart must keep createdAt stable for tab ordering');
  assert.ok(restarted.session.startedAt > initialStartedAt, 'restart must refresh startedAt so boot timer resets to 0s');

  // Interactive slash command queued behind in-flight paste never interleaves before delayed CR.
  const proc = spawned.at(-1);
  proc.writes.length = 0;
  const paste = svc.send({ id: started.session.id, text: 'Hello prompt' });
  await new Promise((r) => setTimeout(r, 10));
  const slash = svc.send({ id: started.session.id, text: '/projects' });
  await new Promise(r => setImmediate(r));
  // While paste CR is still pending, /projects must NOT have interleaved yet.
  assert.deepEqual(proc.writes, ['\x1b[200~Hello prompt\x1b[201~']);
  assert.equal((await paste).ok, true);
  assert.equal((await slash).interactive, true);
  assert.deepEqual(proc.writes, ['\x1b[200~Hello prompt\x1b[201~', '\r', '/projects\r']);

  // Interactive slash command when queue is idle flushes immediately without waiting for PASTE_ENTER_DELAY_MS.
  proc.writes.length = 0;
  await svc.send({ id: started.session.id, text: '/resume' });
  assert.deepEqual(proc.writes, ['/resume\r']);

  // 6. i18n: zh-CN translations cover all user-facing antigravity-cloud-service error strings.
  setLocale('zh-CN');
  try {
    const cloudErrors = [
      'Antigravity CLI (agy) is not installed.',
      'Too many cloud sessions are open. Close one before starting another.',
      'Unknown cloud session.',
      'Cloud session is not running.',
      'Cloud session start cancelled.',
      'Cloud session restart cancelled.',
      'Unknown cloud terminal operation.',
      'Interactive cloud terminal requires node-pty on Windows.',
    ];
    for (const msg of cloudErrors) {
      const translated = t(msg);
      assert.notEqual(translated, msg, `Missing zh-CN translation for cloud error: ${msg}`);
    }
  } finally {
    setLocale('en-US');
  }
});

test('Round 2 final polish: confirmed mid-stream splash reset, non-fatal warning clearance, and no-telemetry settle', () => {
  // 1. Confirmed mid-stream SIGWINCH splash banner discards truncated pre-redraw fragments & orphan prose even when prompts do not exact-match.
  const vt1 = createVtScreen({ cols: 100, rows: 40 });
  vt1.write(
    '\x1b[34;1m> Truncated first line of prompt\x1b[m\r\n' +
    '  Orphan pre-redraw prose fragment.\r\n' +
    '      ▄▀▀▄        Antigravity CLI 1.5.29\r\n' +
    '     ▀▀▀▀▀▀       dev@gmail.com (Google AI Ultra)\r\n' +
    '     ■  ■         Gemini 4 Neon (Medium)\r\n' +
    '\x1b[90m' + '─'.repeat(60) + '\x1b[m\r\n' +
    '\x1b[34;1m> Full multi-line prompt\x1b[m\r\n' +
    '\x1b[34;1m  line two\x1b[m\r\n\r\n' +
    '  Clean reply after redraw.\r\n' +
    '\x1b[90m' + '─'.repeat(80) + '\x1b[m\r\n>\r\n' +
    '\x1b[90m' + '─'.repeat(80) + '\x1b[m\r\n',
  );
  const snap1 = extractCloudTranscript(vt1, { telemetry: { agent_state: 'idle' }, sessionId: 'r2-redraw', running: true });
  assert.equal(snap1.items.length, 2);
  assert.equal(snap1.items[0].type, 'userMessage');
  assert.equal(snap1.items[0].content[0].text, 'Full multi-line prompt\nline two');
  assert.equal(snap1.items[1].type, 'agentMessage');
  assert.equal(snap1.items[1].text, 'Clean reply after redraw.');

  // 2. Non-fatal ⚠ warning (e.g. Conversation Not Opened) clears once a real reply succeeds in the same turn.
  const vt2 = createVtScreen({ cols: 100, rows: 30 });
  vt2.write(
    '\x1b[34;1m> Say hello\x1b[m\r\n' +
    '⚠ Conversation Not Opened\r\n' +
    '  ⎿  Creating a new remote conversation...\r\n\r\n' +
    '  Hello from Google Cloud!\r\n' +
    '\x1b[90m' + '─'.repeat(80) + '\x1b[m\r\n>\r\n' +
    '\x1b[90m' + '─'.repeat(80) + '\x1b[m\r\n',
  );
  const snap2 = extractCloudTranscript(vt2, { telemetry: { agent_state: 'idle' }, sessionId: 'r2-warn', running: true });
  assert.deepEqual(snap2.turnErrors, {});
  assert.equal(snap2.items.length, 2);
  assert.equal(snap2.items[1].text, 'Hello from Google Cloud!');

  // 3. No-telemetry fallback settles immediately to responding=false on single-burst reply or attached Turn 2+ Send Message Error even while awaitingFirstResponse=true.
  const vt3 = createVtScreen({ cols: 100, rows: 30 });
  vt3.write(
    '\x1b[34;1m> First turn\x1b[m\r\n\r\n' +
    '  First answer.\r\n' +
    '╭─ Send Message Error ────────────────────╮\r\n' +
    '│ Connection temporarily unavailable      │\r\n' +
    '╰─────────────────────────────────────────╯\r\n' +
    '\x1b[90m' + '─'.repeat(80) + '\x1b[m\r\n>\r\n' +
    '\x1b[90m' + '─'.repeat(80) + '\x1b[m\r\n',
  );
  const snap3 = extractCloudTranscript(vt3, {
    telemetry: null,
    awaitingFirstResponse: true,
    optimisticPrompts: [
      { id: 'opt-1', text: 'First turn' },
      { id: 'opt-2', text: 'Second turn' },
    ],
    sessionId: 'r2-notel',
    running: true,
  });
  assert.equal(snap3.responding, false);
  assert.equal(snap3.agentState, 'idle');
  assert.ok(snap3.turnErrors['r2-notel:turn-2']);
});

test('Round 3 QA regressions: bridge packaging/quoting, dirty input buffer clearing, parser fidelity, chords, approval card, split view, and UI wiring', async (context) => {
  const { spawnSync } = await import('node:child_process');

  // 1. Bridge creation: POSIX uses pure /bin/sh + per-PID temp file (works under Finder PATH & hostile NODE_OPTIONS);
  //    Windows uses statusline.cmd wrapper + electronNodeBinary + per-PID temp file with safe quoting.
  const posixBridge = createBridgeDir({ platform: 'darwin' });
  context.after(() => fs.rm(posixBridge.dir, { recursive: true, force: true }));
  assert.match(posixBridge.statusCommand, /^\/bin\/sh '/);
  assert.doesNotMatch(posixBridge.statusCommand, /ELECTRON_RUN_AS_NODE/);
  const posixScript = await fs.readFile(posixBridge.scriptFile, 'utf8');
  assert.match(posixScript, /umask 077/);
  assert.match(posixScript, /\.\$\$/);
  const bridgeRun = spawnSync('/bin/sh', ['-c', posixBridge.statusCommand], {
    input: JSON.stringify({ agent_state: 'idle', ok: true }),
    env: { PATH: '/usr/bin:/bin', HOME: os.homedir(), NODE_OPTIONS: '--invalid-hostile-flag' },
  });
  assert.equal(bridgeRun.status, 0, `POSIX statusline bridge failed under Finder PATH: ${bridgeRun.stderr?.toString()}`);
  assert.deepEqual(JSON.parse(await fs.readFile(posixBridge.statusFile, 'utf8')), { agent_state: 'idle', ok: true });

  const winBridge = createBridgeDir({
    platform: 'win32',
    execPath: 'C:\\Program Files\\OpenClaude Desktop\\OpenClaude Desktop.exe',
  });
  context.after(() => fs.rm(winBridge.dir, { recursive: true, force: true }));
  assert.doesNotMatch(winBridge.statusCommand, /cmd\.exe \/d \/s \/c/);
  assert.match(winBridge.statusCommand, /statusline\.cmd"$/);
  const winScript = await fs.readFile(winBridge.scriptFile, 'utf8');
  assert.match(winScript, /process\.pid/);
  const winCmd = await fs.readFile(path.join(winBridge.dir, 'statusline.cmd'), 'utf8');
  assert.match(winCmd, /set "NODE_OPTIONS="/);
  assert.match(winCmd, /"C:\\Program Files\\OpenClaude Desktop\\OpenClaude Desktop\.exe"/);

  // 2. Service: Linux /usr/bin/script wrapper preserves embedded newlines & quotes losslessly;
  //    sendPrompt clears dirty TUI input buffer (e.g. after /compact -> Unknown command) before pasting next prompt.
  const svcSrc = await fs.readFile(path.join(ROOT, 'electron/antigravity-cloud-service.cjs'), 'utf8');
  assert.match(svcSrc, /record\.scriptExitTimer\.unref\?\.\(\)/);
  const lwMatch = /const linuxWrapper = (`[\s\S]*?`);/.exec(svcSrc);
  assert.ok(lwMatch);
  const lwScript = Function(`return ${lwMatch[1]};`)().replace(/cat \| \{ script[\s\S]*$/, 'printf "%s" "$q"');
  const quoted = spawnSync('/bin/sh', ['-c', lwScript, '_', '30', '100', '/usr/bin/agy', '--prompt-interactive', "line1\n; id #line2", "it's ok"]);
  assert.equal(quoted.status, 0);
  const recovered = spawnSync('/bin/sh', ['-c', `set --${quoted.stdout.toString()}; printf "%s\\0" "$@"`]);
  assert.deepEqual(recovered.stdout.toString().split('\0').slice(0, -1), ['/usr/bin/agy', '--prompt-interactive', 'line1\n; id #line2', "it's ok"]);

  const spawned = [];
  const fakePty = {
    allowSigkill: false,
    spawn(binary, args, opts) {
      let dataCb = null;
      const inst = {
        pid: 9200 + spawned.length,
        binary,
        args,
        opts,
        writes: [],
        onData(cb) { dataCb = cb; },
        onExit() {},
        write(d) { this.writes.push(d); },
        resize() {},
        kill() {},
        emitData(d) { dataCb?.(d); },
      };
      spawned.push(inst);
      return inst;
    },
  };
  const svc = createAntigravityCloudService({
    findBinary: () => '/mock/agy',
    shellProxy: async () => ({}),
    loadPty: () => ({ module: fakePty }),
    enableBridge: false,
  });
  context.after(() => svc.dispose());
  const started = await svc.start({ cols: 100, rows: 30 });
  const proc = spawned[0];
  await svc.send({ id: started.session.id, text: '/compact' });
  await new Promise((r) => setTimeout(r, 80));
  proc.emitData(`${'─'.repeat(50)}\r\n> Unknown command: /compact\r\n${'─'.repeat(50)}\r\n`);
  const afterUnknown = svc.snapshot({ id: started.session.id });
  assert.equal(afterUnknown.snapshot.inputNotice, 'Unknown command: /compact');
  proc.writes.length = 0;
  await svc.send({ id: started.session.id, text: 'Reply ONLY: AFTER_COMPACT_OK' });
  await new Promise((r) => setTimeout(r, 240));
  assert.deepEqual(proc.writes, [
    '\x1b',
    '\x05\x15\x01\x0b',
    '\x1b[200~Reply ONLY: AFTER_COMPACT_OK\x1b[201~',
    '\r',
  ]);
  assert.equal(proc.writes.some((w) => w.includes('\x1b\x15')), false, 'must never concatenate ESC immediately before Ctrl+U (Alt+Ctrl+U in BubbleTea)');

  // 3. Parser: collapsed `▸ Thought for Ns`, red `●` failed Bash, omitted English description,
  //    unwrapped Glamour prose, 4-space traceback dedent, escaped Project Not Found + projectFallback,
  //    cancelled /model & /effort suppression, and live Switch Model / Set Effort / Permissions picker filtering.
  const vtR3 = createVtScreen({ cols: 120, rows: 50 });
  vtR3.write(
    '⚠ Project Not Found\r\n' +
    '  ⎿ Remote project __nonexistent_qa_project_99999__ not found, using this machine\'s default remote project\r\n\r\n' +
    '\x1b[34;1m> Inspect error handling\x1b[m\r\n\r\n' +
    '▸ Thought for 1s, 377 tokens\r\n' +
    '  Target script structure requires a greeting function and execution block to generate the requested output.\r\n\r\n' +
    '\x1b[31m●\x1b[m \x1b[33;1mBash\x1b[m(python3 -c \'raise ValueError("boom_qa_test")\') (ctrl+o to expand)\r\n' +
    '  ⎿  Traceback (most recent call last):\r\n' +
    '      File "<string>", line 1, in <module>\r\n' +
    '    ValueError: boom_qa_test\r\n\r\n' +
    '  The command exited with status 1 because the inline Python snippet explicitly raised an unhandled \x1b[94mValueError\x1b[m exception with the\r\n' +
    '  message \x1b[94m"boom_qa_test"\x1b[m.\r\n\r\n' +
    '\x1b[34;1m> /model\x1b[m\r\n' +
    '  ⎿  Exited /model command\r\n' +
    '\x1b[34;1m> /effort\x1b[m\r\n' +
    '  ⎿  Exited /effort command\r\n\r\n' +
    '  Switch Model\r\n\r\n' +
    '  Search:\r\n\r\n' +
    '  \x1b[94m> Gemini 4 Neon\x1b[m     (current)\r\n' +
    '  Gemini 4 Carbon\r\n' +
    '  Effort  ◂      ●━━━━━━━━━━◉──────────○──────────○      ▸\r\n' +
    '      low      medium      high       xhigh\r\n' +
    '  Balanced speed and reasoning quality for most tasks\r\n' +
    '  Keyboard: ←/→ Effort  ↑/↓ Navigate  esc Close\r\n' +
    `${'─'.repeat(60)}\r\n\x1b[94m> \x1b[m\r\n${'─'.repeat(60)}\r\n`,
  );
  const snapR3 = extractCloudTranscript(vtR3, { telemetry: { agent_state: 'idle' }, sessionId: 'r3-all', running: true });
  assert.equal(snapR3.projectFallback, true);
  assert.equal(snapR3.pendingPrompt, null);
  const usersR3 = snapR3.items.filter((it) => it.type === 'userMessage');
  assert.equal(usersR3.length, 1, 'Cancelled /model and /effort must not emit fake userMessage bubbles');
  const noticeMsg = snapR3.items.find((it) => it.type === 'agentMessage' && it.text.includes('Project Not Found'));
  assert.ok(noticeMsg?.text.includes('\\_\\_nonexistent\\_qa\\_project\\_99999\\_\\_'), `Underscores must be escaped in notice markdown: ${noticeMsg?.text}`);
  const reasoningR3 = snapR3.items.find((it) => it.type === 'reasoning');
  assert.ok(reasoningR3, 'Collapsed ▸ Thought for Ns must parse as reasoning');
  assert.match(reasoningR3.content[0], /Target script structure/);
  const failedBash = snapR3.items.find((it) => it.type === 'commandExecution');
  assert.equal(failedBash?.status, 'failed');
  assert.equal(failedBash?.exitCode, 1);
  assert.equal(failedBash?.description, undefined);
  assert.equal(
    failedBash?.aggregatedOutput,
    'Traceback (most recent call last):\n  File "<string>", line 1, in <module>\nValueError: boom_qa_test',
  );
  const finalAgentR3 = snapR3.items.findLast((it) => it.type === 'agentMessage');
  assert.equal(
    finalAgentR3?.text,
    'The command exited with status 1 because the inline Python snippet explicitly raised an unhandled `ValueError` exception with the message `"boom_qa_test"`.',
  );
  assert.doesNotMatch(finalAgentR3?.text || '', /Switch Model|Exited \/model|Gemini 4 Carbon|Effort/);

  // 4. Environment chords include starred & unstarred Cloud environments in menu order, and picker renders shortcut hints.
  const cloudTarget = buildAntigravityCloudTarget({ project: 'Prod', repos: [] });
  const localEnv = { id: 'local-1', name: 'QA Local Env', lastUsedAt: 100, target: { kind: 'local', cwd: '/tmp/qa' } };
  const cloudEnv = { id: 'cloud-1', name: 'QA Cloud Env', lastUsedAt: 200, target: cloudTarget };
  const chordPlaces = Menu.environmentChordPlaces({
    environments: [localEnv, cloudEnv],
    starred: [ANTIGRAVITY_CLOUD_STAR_KEY, 'preset:cloud-1'],
    selectedId: undefined,
    cloudEnabled: true,
    cloudSelected: false,
    computerName: 'This computer',
    cloudName: 'Antigravity Cloud',
  });
  assert.deepEqual(
    chordPlaces.map((p) => p.key),
    [ANTIGRAVITY_CLOUD_STAR_KEY, 'preset:cloud-1', 'local:this-computer', 'preset:local-1'],
  );

  // 5. Cloud UI: distinct Disconnect vs Close pane buttons, Transcript view menu trigger, Restart disabled while restarting,
  //    stale project badge hidden on projectFallback, approval card single primary button & zh-CN labels,
  //    and Cloud Composer neutral Permissions chip (no skeleton / no /compact / no Stop while pendingPrompt).
  setLocale('zh-CN');
  SsrI18n.setLocale('zh-CN');
  try {
    const cloudSplitHtml = renderToStaticMarkup(
      React.createElement(CloudUi.SourceAntigravityCloudView, {
        session: {
          id: 'agy-cloud-r3ui123456',
          environmentName: 'Antigravity Cloud',
          title: 'Split Session',
          project: '__nonexistent_qa_project_99999__',
          status: 'running',
          responding: true,
        },
        snapshot: {
          items: [],
          responding: true,
          projectFallback: true,
          inputNotice: 'Unknown command: /compact',
          pendingPrompt: {
            kind: 'approval',
            title: 'Approval required',
            body: 'echo hi',
            selectedIndex: 1,
            options: [
              { index: 0, label: 'Allow', selected: false },
              { index: 1, label: 'Allow for this session', selected: true },
              { index: 2, label: 'Deny', selected: false },
            ],
          },
        },
        restarting: true,
        onCloseSplit: () => {},
        onPickTranscriptView: () => {},
        sessions: [],
        cloudApi: null,
      }),
    );
    assert.match(cloudSplitHtml, /未知命令：\/compact/);
    assert.doesNotMatch(cloudSplitHtml, /__nonexistent_qa_project_99999__/);
    // Official approval card localizes "Allow for this session", renders adaptive whole/short label, and highlights ONLY selectedIndex 1 as primary.
    assert.match(cloudSplitHtml, /epitaxy-approval-card/);
    assert.match(cloudSplitHtml, /epitaxy-card-outline/);
    assert.match(cloudSplitHtml, /epitaxy-approval-footer/);
    assert.match(cloudSplitHtml, /data-approval-whole=""[^>]*>在此会话中允许<\/span>/);
    assert.match(cloudSplitHtml, /data-approval-short=""/);
    const opt0 = /<button[^>]*data-testid="antigravity-cloud-prompt-opt-0"[^>]*>/.exec(cloudSplitHtml)?.[0] || '';
    const opt1 = /<button[^>]*data-testid="antigravity-cloud-prompt-opt-1"[^>]*>/.exec(cloudSplitHtml)?.[0] || '';
    assert.ok(!opt0.includes('text-on-primary') && opt1.includes('text-on-primary'), `Only selectedIndex=1 may be primary! opt0=${opt0} opt1=${opt1}`);

    const trustCardHtml = renderToStaticMarkup(
      React.createElement(CloudUi.SourceAntigravityCloudView, {
        session: { id: 'agy-cloud-r3trust12345', environmentName: 'Antigravity Cloud', status: 'running', responding: false },
        snapshot: {
          items: [],
          responding: false,
          pendingPrompt: {
            kind: 'trust',
            title: 'Trust workspace',
            body: '/workspace',
            selectedIndex: 0,
            options: [
              { index: 0, label: 'Yes, trust this workspace', selected: true },
              { index: 1, label: 'No, exit', selected: false },
            ],
          },
        },
        sessions: [],
        cloudApi: null,
      }),
    );
    assert.match(trustCardHtml, /是，信任此工作区/);
    assert.match(trustCardHtml, /否，退出/);
  } finally {
    setLocale('en-US');
    SsrI18n.setLocale('en-US');
  }

  // 6. Static wiring invariants for Split View focus/metadata, Find bar pane anchoring, Terminal paste/links,
  //    reentrancy mutexes, missing-agy submit handling, and approval empty-editor keyboard shortcuts.
  const mainSrc = await fs.readFile(path.join(ROOT, 'src/main.jsx'), 'utf8');
  const cloudViewSrc = await fs.readFile(path.join(ROOT, 'src/source-antigravity-cloud.jsx'), 'utf8');
  const findBarSrc = await fs.readFile(path.join(ROOT, 'src/source-find-bar.jsx'), 'utf8');
  assert.match(mainSrc, /cloudViewActiveRef\.current[\s\S]{0,600}cloudTextarea\.current\.focus\(\)/);
  assert.match(mainSrc, /const reportedCurrent = current \?\? \(cloudViewActive \? `cloud:\$\{activeCloudSession\.id\}` : pendingCloudCurrent\)/);
  assert.match(mainSrc, /if \(cloudStartingRef\.current \|\| cloudStarting\) return null;/);
  assert.match(mainSrc, /if \(cloudRestartingRef\.current\.has\(id\)\) return;/);
  assert.match(mainSrc, /const activeTranscriptKey = cloudViewActive \? `cloud:\$\{activeCloudSession\.id\}` : current;/);
  assert.ok(mainSrc.indexOf('if (!current && mode === "code" && selectedCloudEnvironment && antigravityCloudEnabled)') < mainSrc.indexOf('if (signInRequired) { startCoreSignIn(); return; }'));
  assert.match(cloudViewSrc, /routeTerminalKey\(event, term/);
  assert.match(cloudViewSrc, /terminalLinkBlocked\(term, event\)/);
  assert.match(cloudViewSrc, /navigator\.clipboard\?\.readText/);
  assert.match(cloudViewSrc, /term\.paste\(/);
  assert.doesNotMatch(cloudViewSrc, /event\.key === 'Enter' && !inEditor/);
  assert.doesNotMatch(cloudViewSrc, /!inEditor && \/\^\[1-9\]\$\//);
  assert.doesNotMatch(cloudViewSrc, /\/compact/);
  assert.match(findBarSrc, /pane\.closest\?\.\("\.split-host\[data-split\]"\)/);
});

test('Round 3 verify regressions: activeCloudSnapshot TDZ guard, narrow @container .acv-tab-item cascade, Cloud Home boot decoupling, scope() Terminal focus, badge/repo ellipsis, and approval card interactive Enter guard', async () => {
  const mainSrc = await fs.readFile(path.join(ROOT, 'src/main.jsx'), 'utf8');
  const cloudCss = await fs.readFile(path.join(ROOT, 'src/source-antigravity-cloud.css'), 'utf8');
  const cloudViewSrc = await fs.readFile(path.join(ROOT, 'src/source-antigravity-cloud.jsx'), 'utf8');

  // 1. TDZ guard: activeCloudSnapshot (and all derived Cloud const bindings in App()) must be declared ONCE and BEFORE any reference.
  const appStartIdx = mainSrc.indexOf('function App(');
  assert.ok(appStartIdx >= 0);
  const appBody = mainSrc.slice(appStartIdx);
  const snapshotDecls = [...appBody.matchAll(/\bconst\s+activeCloudSnapshot\s*=/g)];
  assert.equal(snapshotDecls.length, 1, 'activeCloudSnapshot must be declared exactly once in App()');
  const snapshotDeclIdx = snapshotDecls[0].index;
  const firstSnapshotRefIdx = appBody.indexOf('activeCloudSnapshot');
  assert.equal(firstSnapshotRefIdx, snapshotDeclIdx + 'const '.length, 'activeCloudSnapshot must not be referenced before its declaration');
  const activeTranscriptItemsIdx = appBody.indexOf('const activeTranscriptItems =');
  assert.ok(snapshotDeclIdx < activeTranscriptItemsIdx, 'activeCloudSnapshot must be declared before activeTranscriptItems');

  for (const name of ['antigravityCloudEnabled', 'isDefaultCloudSelected', 'selectedCloudEnvironment', 'activeCloudSession', 'activeCloudSnapshot', 'cloudViewActive']) {
    const declRe = new RegExp(`\\bconst\\s+${name}\\s*=`);
    const declMatch = declRe.exec(appBody);
    assert.ok(declMatch, `${name} must be declared in App()`);
    const firstUseMatch = new RegExp(`\\b${name}\\b`).exec(appBody);
    assert.equal(firstUseMatch.index, declMatch.index + 'const '.length, `${name} must not be referenced before its declaration in App()`);
  }

  // 2. CSS layout & rail geometry invariants: preserve .conversation RAIL_BAND_PADDING_CLASS, no negative margins, no Tailwind JIT @max-[*rem].
  assert.match(cloudCss, /\.source-chat-tile-content\[data-cloud-active="true"\]\s+\.conversation\s*\{\s*overflow:\s*visible;\s*justify-content:\s*flex-start;\s*\}/);
  assert.doesNotMatch(cloudCss, /margin-inline-start\s*:\s*-/);
  assert.doesNotMatch(cloudCss, /\.conversation\s*\{[^}]*padding\s*:\s*0/);
  assert.doesNotMatch(cloudCss, /@max-\[(?:26|28|34)rem\]/);
  assert.doesNotMatch(cloudViewSrc, /@max-\[(?:26|28|34)rem\]/);
  assert.doesNotMatch(cloudCss, /\.acv-(?:header|tabs|tab-item|home-card|footer|prompt-card)\b/);

  // 3. Cloud Home Composer decouples from local ACP boot: no aria-busy skeleton permission pill or Loading models, and submission stays unlocked.
  assert.match(mainSrc, /const cloudHomeSelected = antigravityCloudEnabled && mode === "code" && section === "new" && !current && !cloudViewActive && !activeCloudSessionId && !!selectedCloudEnvironment;/);
  assert.match(mainSrc, /canSubmit=\{cloudHomeSelected \? !cloudStarting : \(!!boot\?\.connected && !loading\)\}/);
  assert.match(mainSrc, /modelsLoading=\{cloudHomeSelected \? false : boot === null\}/);
  assert.match(mainSrc, /permission=\{cloudHomeSelected \? \(cloudHomePermissionPending \? "default" : effectivePermission\) : \(boot \|\| initSettled \? effectivePermission : null\)\}/);
  assert.match(mainSrc, /permissionChipLabel=\{cloudHomePermissionPending \? t\("Permissions"\) : null\}/);

  const homeCloudComposerHtml = renderToStaticMarkup(
    React.createElement(ComposerUi.SourceComposer, {
      mode: 'code',
      showContext: true,
      draft: '',
      setDraft: () => {},
      onSubmit: () => {},
      onMenu: () => {},
      environmentName: 'Antigravity Cloud',
      environmentKind: 'cloud',
      environmentMenu: true,
      canSubmit: true,
      editable: true,
      model: null,
      modelsLoading: false,
      permission: 'default',
      permissionChipLabel: 'Permissions',
    }),
  );
  assert.doesNotMatch(homeCloudComposerHtml, /aria-busy="true"/, 'Cloud Home composer must not render any aria-busy pill during local ACP boot');
  assert.doesNotMatch(homeCloudComposerHtml, /cds-skeleton|Loading models/, 'Cloud Home composer must not render skeleton permission pill or Loading models');
  assert.match(homeCloudComposerHtml, /data-testid="environment-row-permission"[^>]*aria-label="Permissions"|aria-label="Permissions"[^>]*data-testid="environment-row-permission"/);
  assert.doesNotMatch(homeCloudComposerHtml, /aria-label="Permissions: Permissions"/);
  assert.match(homeCloudComposerHtml, /Default model/);

  // 4. splitStore focus handler uses scope() instead of document.getElementById(`split-pane-${side}`) and reads expandedTileRef.
  assert.doesNotMatch(mainSrc, /document\.getElementById\(`split-pane-\$\{side\}`\)/);
  assert.match(mainSrc, /if \(expandedTileRef\.current === "terminal"\) \{\s*const termInput = scope\(\)\.querySelector\("\.acv-xterm-mount textarea\.xterm-helper-textarea"\);/);

  // 5. CloudComposerRowFacts inner text spans delegate text-overflow: ellipsis and truncate cleanly.
  assert.match(cloudCss, /\.acv-row-facts-env-text,\s*\.acv-row-facts-repo-text,\s*\.acv-row-facts-branch-text\s*\{[\s\S]*?min-width:\s*0;[\s\S]*?overflow:\s*hidden;[\s\S]*?text-overflow:\s*ellipsis;[\s\S]*?white-space:\s*nowrap;/);
  const longRowFactsHtml = renderToStaticMarkup(
    React.createElement(CloudUi.CloudComposerRowFacts, {
      session: {
        id: 'agy-cloud-ellipsis123',
        environmentName: 'Very Long Cloud Environment Name',
        project: '__nonexistent_qa_project_99999__',
        repos: [{ key: 'very-long-org-name/very-long-repository-name', branch: 'feature/ellipsis-check' }],
        status: 'running',
      },
    }),
  );
  assert.match(longRowFactsHtml, /class="acv-row-facts-env-text[^"]*">Very Long Cloud Environment Name<\/span>/);
  assert.match(longRowFactsHtml, /class="acv-row-facts-repo-text[^"]*">very-long-org-name\/very-long-repository-name<\/span>/);
  assert.match(longRowFactsHtml, /class="acv-row-facts-branch-text[^"]*">feature\/ellipsis-check<\/span>/);

  // 6. CloudPendingPromptCard hotkey resolution (F068/F069): never auto-approves on bare Enter, maps Escape to CLI Deny
  //    option first, routes ⌘↵ -> primaryAllow and ⇧⌘↵ -> persistentAllow, gates digits behind allowDigits: true, and
  //    preserves resolvePendingPromptActiveIndex fallback to opt.selected when selectedIndex is omitted.
  assert.match(cloudViewSrc, /resolvePendingPromptActiveIndex\(prompt\)/);
  assert.match(cloudViewSrc, /resolvePendingPromptKeyIntent\(/);
  assert.match(cloudViewSrc, /resolvePendingPromptKeyIntent\(event, document\.activeElement, prompt, \{\s*armed: hotkeyArmed\(\),\s*allowDigits: true,\s*inCard: card\.contains\(document\.activeElement\),\s*\}\)/);

  const promptWithoutSelectedIndex = {
    kind: 'approval',
    title: 'Approval required',
    options: [
      { index: 0, label: 'Allow', selected: false },
      { index: 1, label: 'Allow for this session', selected: true },
      { index: 2, label: 'Deny', selected: false },
    ],
  };
  const promptWithoutDeny = {
    kind: 'question',
    title: 'Choose target',
    options: [
      { index: 0, label: 'Staging', selected: true },
      { index: 1, label: 'Production', selected: false },
    ],
  };
  assert.equal(CloudUi.resolvePendingPromptActiveIndex(promptWithoutSelectedIndex), 1);
  assert.equal(CloudUi.resolvePendingPromptActiveIndex({ ...promptWithoutSelectedIndex, selectedIndex: 2 }), 2);
  assert.equal(CloudUi.resolvePendingPromptActiveIndex({ ...promptWithoutSelectedIndex, selectedIndex: 99 }), 1);

  const makeEl = ({ tagName = 'DIV', isContentEditable = false, value = undefined, textContent = '', matches = [] } = {}) => ({
    tagName,
    isContentEditable,
    value,
    textContent,
    closest(selector) {
      return matches.some((token) => selector.includes(token)) ? this : null;
    },
  });

  // Focused Deny / Cancel / Open Terminal button or tab / menuitem: bare Enter MUST NOT be intercepted.
  for (const matcher of ['button', 'a[href]', 'select', '[role="button"]', '[role="tab"]', '[role="menuitem"]']) {
    const focusedBtn = makeEl({ tagName: 'BUTTON', matches: [matcher] });
    assert.equal(
      CloudUi.resolvePendingPromptKeyAction({ key: 'Enter' }, focusedBtn, promptWithoutSelectedIndex),
      null,
      `Enter on focused ${matcher} must not be hijacked into approving prompt`,
    );
  }
  // While focused on a card button, Escape maps to the Deny option index (2) first (and falls back to { cancel: true }
  // when no Deny option exists), and digits only fire when { allowDigits: true } is enabled.
  const denyBtn = makeEl({ tagName: 'BUTTON', matches: ['button'] });
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: 'Escape' }, denyBtn, promptWithoutSelectedIndex),
    { optionIndex: 2, cancel: false },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: 'Escape' }, denyBtn, promptWithoutDeny),
    { cancel: true },
  );
  assert.equal(
    CloudUi.resolvePendingPromptKeyAction({ key: '3' }, denyBtn, promptWithoutSelectedIndex),
    null,
    'digits do not fire on approval cards without allowDigits: true',
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: '3' }, denyBtn, promptWithoutSelectedIndex, { allowDigits: true }),
    { optionIndex: 2, cancel: false },
  );

  // Empty composer editor: bare Enter NEVER auto-approves (F068); digits stay blocked inside any editor.
  const emptyComposer = makeEl({ tagName: 'DIV', isContentEditable: true, textContent: '' });
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Enter' }, emptyComposer, promptWithoutSelectedIndex), null);
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: '1' }, emptyComposer, promptWithoutDeny, { allowDigits: true }), null);

  // Non-empty composer editor: Enter, Escape, and digits are left to the editor.
  const typedComposer = makeEl({ tagName: 'DIV', isContentEditable: true, textContent: 'Wait a sec' });
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Enter' }, typedComposer, promptWithoutSelectedIndex), null);
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: '1' }, typedComposer, promptWithoutSelectedIndex, { allowDigits: true }), null);
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Escape' }, typedComposer, promptWithoutSelectedIndex), null);

  // Inside Find bar ([role="search"]) or popup menu ([role="menu"]): none of Enter/Escape/digits are stolen.
  const findInput = makeEl({ tagName: 'INPUT', value: '', matches: ['[role="search"]'] });
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Enter' }, findInput, promptWithoutSelectedIndex), null);
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Escape' }, findInput, promptWithoutSelectedIndex), null);
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: '1' }, findInput, promptWithoutSelectedIndex, { allowDigits: true }), null);

  // ⌘↵ / Ctrl+Enter triggers the active primary allow option (1 via opt.selected fallback), and on a standard
  // prompt (selectedIndex: 0) ⌘↵ triggers Allow (0) while ⇧⌘↵ triggers Allow for this session (1); blocked in typed editor.
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', metaKey: true }, emptyComposer, promptWithoutSelectedIndex),
    { optionIndex: 1, cancel: false },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', ctrlKey: true }, denyBtn, promptWithoutSelectedIndex),
    { optionIndex: 1, cancel: false },
  );
  const standardApprovalPrompt = { ...promptWithoutSelectedIndex, selectedIndex: 0 };
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', metaKey: true }, denyBtn, standardApprovalPrompt),
    { optionIndex: 0, cancel: false },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', metaKey: true, shiftKey: true }, denyBtn, standardApprovalPrompt),
    { optionIndex: 1, cancel: false },
  );
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', metaKey: true }, typedComposer, promptWithoutSelectedIndex), null);

  // Side-tile terminal keyboard isolation: keystrokes inside .xterm / [data-tile-id="terminal"] / [data-ccd-terminal] / .source-side-tile are never hijacked.
  for (const matcher of ['.xterm', '[data-tile-id="terminal"]', '[data-ccd-terminal]', '.source-side-tile']) {
    const termFocus = makeEl({ tagName: 'TEXTAREA', value: '', matches: [matcher] });
    assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Enter' }, termFocus, promptWithoutSelectedIndex), null, `Enter inside ${matcher}`);
    assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', metaKey: true }, termFocus, promptWithoutSelectedIndex), null, `⌘↵ inside ${matcher}`);
    assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Escape' }, termFocus, promptWithoutSelectedIndex), null, `Escape inside ${matcher}`);
    assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: '1' }, termFocus, promptWithoutSelectedIndex), null, `Digit inside ${matcher}`);
  }
});

test('Round 3 final sign-off regressions: SourceSessionErrorBoundary inside CloudView, SGR 37 Thought Process preview, and .acv-prompt-dock / .composer-error spacing', async () => {
  const cloudViewSrc = await fs.readFile(path.join(ROOT, 'src/source-antigravity-cloud.jsx'), 'utf8');
  const cloudCss = await fs.readFile(path.join(ROOT, 'src/source-antigravity-cloud.css'), 'utf8');
  const mainSrc = await fs.readFile(path.join(ROOT, 'src/main.jsx'), 'utf8');

  // 1. Transcript View model preserves `.items` contract; CloudView owns its own SourceSessionErrorBoundary so main.jsx retains exactly one.
  const { transcriptViewMenu } = await import('../electron/transcript-view-model.mjs');
  const menuModel = transcriptViewMenu({ sessionView: 'thinking', defaultView: 'normal', hasThinking: true });
  assert.ok(Array.isArray(menuModel.items) && menuModel.items.length === 3);
  assert.equal(menuModel.rows, undefined);
  assert.match(cloudViewSrc, /<SourceSessionErrorBoundary[^>]*>\s*<SourceAntigravityCloudViewInner/);
  assert.match(mainSrc, /cloudViewActive \?\s*\(\s*<SourceAntigravityCloudView/);

  // 2. Exact raw PTY SGR 37 collapsed `▸ Thought Process` preview emits type="reasoning" and never leaks into agentMessage.
  const vtThought = createVtScreen({ cols: 120, rows: 40 });
  vtThought.write(
    '\x1b[34;1m> Create /tmp/qa_demo.py\x1b[m\r\n\r\n' +
    '\x1b[37m▸ Thought Process\x1b[m\x1b[K\r\n' +
    '\x1b[37m  Target path points directly to a temporary script creation. Proceeding to write the greeting function with an exec...\x1b[m\x1b[K\r\n\r\n' +
    '\x1b[32m●\x1b[m \x1b[33;1mWrite\x1b[m(/tmp/qa_demo.py)\r\n' +
    '  ⎿  Wrote 3 lines to /tmp/qa_demo.py\r\n\r\n' +
    '  Created `/tmp/qa_demo.py` and verified it.\r\n',
  );
  const snapThought = extractCloudTranscript(vtThought, { telemetry: { agent_state: 'idle' }, running: true });
  const reasonings = snapThought.items.filter((it) => it.type === 'reasoning');
  assert.equal(reasonings.length, 1, 'SGR 37 collapsed Thought Process preview must emit a reasoning item');
  assert.match(reasonings[0].content.join('\n'), /Target path points directly to a temporary script creation/);
  const agentTexts = snapThought.items.filter((it) => it.type === 'agentMessage').map((it) => it.text).join('\n');
  assert.doesNotMatch(agentTexts, /Target path points directly|Thought Process/);
  assert.match(agentTexts, /Created .*\/tmp\/qa_demo\.py/);

  // 3. Dock gutter & .composer-error spacing invariants.
  assert.match(cloudCss, /\.acv-chat-dock > \.composer-error\s*\{\s*margin-bottom:\s*8px;\s*\}/);
  assert.match(cloudCss, /\[data-chat-gutter-end="bleed"\] \.acv-prompt-dock\s*\{\s*--chat-column-gutter-end:\s*var\(--chat-gutter-end,\s*calc\(var\(--chat-gutter\) \+ var\(--tiles-padding\)\)\);\s*\}/);
});

test('1:1 Claude Desktop Cloud UI: Surfaces 1-7, CSS/split/find cleanup, and deduplicated zh-CN i18n coverage', async () => {
  // Surface 2: Left Sidebar cloudLocalSessions bridge + worktree probe filter + SourceSidebarCloudSessionMenu.
  const localSessionsBridge = SidebarNavHost.HOST_ANSWERS.LocalSessions[1];
  const seenEvents = [];
  const offNav = localSessionsBridge.onOnEvent((ev) => seenEvents.push(ev));
  try {
    const cloudRecord = {
      sessionId: 'cloud:agy-cloud-s2',
      title: 'Cloud Sidebar Task',
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
      cwd: '',
      isArchived: false,
      isUnread: false,
    };
    SidebarNavHost.syncLocalSessions({
      localSessionsState: 'loading',
      localSessions: [],
      cloudLocalSessions: [cloudRecord],
    });
    assert.equal(seenEvents.some((e) => e.type === 'initialized'), true, 'cloudLocalSessions must initialize sidebar even while local ACP is loading');
    const publishedCloud = await localSessionsBridge.getSession('cloud:agy-cloud-s2');
    assert.equal(publishedCloud?.title, 'Cloud Sidebar Task');

    // Removing all cloud sessions while local is still loading cleans up cloud records cleanly.
    SidebarNavHost.syncLocalSessions({
      localSessionsState: 'loading',
      localSessions: [],
      cloudLocalSessions: [],
    });
    const afterRemoval = await localSessionsBridge.getSession('cloud:agy-cloud-s2');
    assert.equal(afterRemoval, null);
  } finally {
    offNav?.();
  }

  // prefetchWorktreeProbes ignores cloud:* session IDs without throwing or calling worktree probe RPC.
  const probedIds = [];
  SidebarBulkModel.connectWorktreeProbes(async (_action, params) => { probedIds.push(params); return {}; });
  SidebarBulkModel.prefetchWorktreeProbes(['cloud:agy-cloud-s2']);
  assert.equal(probedIds.length, 0, 'cloud:* IDs must never trigger local worktree probes');
  SidebarBulkModel.connectWorktreeProbes(null);

  const cloudMenuHtml = renderToStaticMarkup(
    React.createElement(SidebarUi.SourceSidebarCloudSessionMenu, {
      session: { id: 'cloud:agy-cloud-s2', title: 'Cloud Sidebar Task' },
      windowActions: {
        splitItem: () => ({ kind: 'open' }),
        onOpenSplit: () => {},
      },
      canEditEnvironment: true,
      onClose: () => {},
      onRename: () => {},
      onEditEnvironment: () => {},
      onRestart: () => {},
      onCloseSession: () => {},
    }),
  );
  assert.match(cloudMenuHtml, /data-cloud-session-menu=""/);
  assert.match(cloudMenuHtml, /data-submenu-trigger=""[^>]*data-label="Open in"|data-label="Open in"[^>]*data-submenu-trigger=""/);
  assert.match(cloudMenuHtml, /Rename/);
  assert.match(cloudMenuHtml, /Edit cloud environment/);
  assert.match(cloudMenuHtml, /Restart session/);
  assert.match(cloudMenuHtml, /Close session/);
  assert.doesNotMatch(cloudMenuHtml, /Archive|Finder|VS Code|Worktree|Pin/);
  const sidebarSrc = await fs.readFile(path.join(ROOT, 'src/source-sidebar.jsx'), 'utf8');
  assert.match(sidebarSrc, /export function SourceSidebarCloudSessionMenu[\s\S]{0,3000}icon="PaneRight" data-testid="open-in-split-trigger"[\s\S]{0,120}\{t\("Split view"\)\}/);
  assert.doesNotMatch(sidebarSrc, /icon="SplitView"/);

  const cloudSplitCloseMenuHtml = renderToStaticMarkup(
    React.createElement(SidebarUi.SourceSidebarCloudSessionMenu, {
      session: { id: 'cloud:agy-cloud-s2', title: 'Cloud Sidebar Task' },
      windowActions: {
        splitItem: () => ({ kind: 'close', side: 1 }),
        onCloseSplit: () => {},
      },
      canEditEnvironment: false,
      onClose: () => {},
      onRename: () => {},
      onRestart: () => {},
      onCloseSession: () => {},
    }),
  );
  assert.match(cloudSplitCloseMenuHtml, /Close split view/);
  assert.doesNotMatch(cloudSplitCloseMenuHtml, /Edit cloud environment/);

  // Surface 3: SourceTitlebar cloudOrigin (epitaxy-origin-gutter, repo pill, Terminal-only pane toggles, View options).
  const cloudToggles = TitlebarControls.titlebarToggleSpecs({
    surface: 'code',
    session: true,
    cloud: true,
    terminalAvailable: true,
    previewAvailable: true,
    filesAvailable: true,
    panes: new Set(['terminal']),
  });
  assert.deepEqual(cloudToggles.map((s) => s.pane), ['terminal']);
  assert.equal(cloudToggles[0].active, true);

  const cloudViewItems = SessionChordModel.titlebarViewOptionsItems({
    surface: 'code',
    session: true,
    cloud: true,
    terminalAvailable: true,
    cloudTerminalAvailable: true,
    previewAvailable: true,
    filesAvailable: true,
    sideChatAvailable: true,
    hasTasks: true,
    hasPlan: true,
    hasRuns: true,
    openPanes: new Set(),
    hiddenCount: 1,
  });
  assert.deepEqual(cloudViewItems.map((i) => i.kind), ['terminal']);

  const cloudTitlebarHtml = renderToStaticMarkup(
    React.createElement(TitlebarUi.SourceTitlebar, {
      surface: 'code',
      section: 'new',
      session: { id: 'cloud:agy-cloud-s3', name: 'Deploy Check' },
      loading: false,
      terminalAvailable: true,
      previewAvailable: true,
      filesAvailable: true,
      panes: new Set(),
      cloudOrigin: {
        sessionId: 'agy-cloud-s3',
        status: 'connected',
        statusLabel: 'Connected',
        environmentName: 'Prod Cloud',
        primaryRepo: 'acme/api',
        extraRepoCount: 1,
        branch: 'main',
        pillTooltip: 'Prod Cloud · acme/api@main',
      },
    }),
  );
  assert.match(cloudTitlebarHtml, /data-testid="epitaxy-origin-gutter"/);
  assert.match(cloudTitlebarHtml, /aria-label="Cloud · Connected"/);
  assert.match(cloudTitlebarHtml, /data-testid="epitaxy-origin-label">acme\/api<\/span>/);
  assert.match(cloudTitlebarHtml, /data-testid="epitaxy-origin-extra-count">\+ 1<\/span>/);
  assert.match(cloudTitlebarHtml, /Prod Cloud/);
  assert.match(cloudTitlebarHtml, /Deploy Check/);
  assert.match(cloudTitlebarHtml, /data-slot="origin-glyph" data-testid="epitaxy-origin-indicator"/);
  assert.doesNotMatch(cloudTitlebarHtml, /aria-label="Changes"|aria-label="Browser"|aria-label="Files"/);

  const disconnectedTitlebarHtml = renderToStaticMarkup(
    React.createElement(TitlebarUi.SourceTitlebar, {
      surface: 'code',
      section: 'new',
      session: { id: 'cloud:agy-cloud-s3b', name: 'Ended Session' },
      loading: false,
      terminalAvailable: true,
      panes: new Set(),
      cloudOrigin: {
        sessionId: 'agy-cloud-s3b',
        status: 'disconnected',
        statusLabel: 'Disconnected',
        environmentName: 'Antigravity Cloud',
      },
    }),
  );
  assert.match(disconnectedTitlebarHtml, /data-testid="epitaxy-origin-gutter"/);
  assert.match(disconnectedTitlebarHtml, /text-danger/);
  assert.match(disconnectedTitlebarHtml, /aria-label="Cloud · Disconnected"/);

  // Surface 4: CloudTerminalPane passes ⌘J/⌃` through via isTerminalToggle and guards pendingFocusRef against other active controls.
  const cloudViewSrc = await fs.readFile(path.join(ROOT, 'src/source-antigravity-cloud.jsx'), 'utf8');
  assert.match(cloudViewSrc, /if \(isTerminalToggle\(event\)\) return false;/);
  assert.match(cloudViewSrc, /if \(pendingFocusRef\.current\) \{\s*pendingFocusRef\.current = false;[\s\S]{0,450}focusInOtherControl/);

  // Surface 6: CloudComposerRowFacts + Cloud `+` menu (`Only available in local sessions` + `Slash commands` submenu).
  const rowFactsFallbackHtml = renderToStaticMarkup(
    React.createElement(CloudUi.CloudComposerRowFacts, {
      session: {
        id: 'agy-cloud-s6',
        environmentName: 'Prod Cloud',
        project: 'StaleProject',
        repos: [],
      },
      snapshot: { projectFallback: true },
    }),
  );
  assert.match(rowFactsFallbackHtml, /data-testid="composer-row-facts"/);
  assert.match(rowFactsFallbackHtml, /data-testid="composer-row-facts-env"/);
  assert.doesNotMatch(rowFactsFallbackHtml, /StaleProject/);
  assert.doesNotMatch(rowFactsFallbackHtml, /data-testid="composer-row-facts-repo"/);
  assert.doesNotMatch(rowFactsFallbackHtml, /data-testid="composer-row-facts-branch"/);

  const cloudComposerAddMenuHtml = renderToStaticMarkup(
    React.createElement(CloudUi.SourceAntigravityCloudComposer, {
      session: {
        id: 'agy-cloud-s6',
        environmentName: 'Prod Cloud',
        repos: [{ key: 'acme/api', branch: 'main' }],
        status: 'running',
      },
      menuKind: 'add',
      draft: '',
      setDraft: () => {},
    }),
  );
  assert.match(cloudComposerAddMenuHtml, /data-testid="composer-row-facts"/);
  assert.match(cloudComposerAddMenuHtml, /acme\/api/);
  assert.match(cloudComposerAddMenuHtml, /main/);
  // Contract 13: SourceAntigravityCloudComposer mounts Cloud `+` entries through CDS Dropdown (CdsDropdown.Popup portal
  // omits popup items in SSR), backed by cloudAddMenuEntries() from CLOUD_SLASH_CATALOG.
  const activeCloudAddEntries = AddMenuUi.cloudAddMenuEntries({ sessionActive: true, onRunCommand: () => {} });
  const localOnlyRows = activeCloudAddEntries.filter((entry) => entry.disabled && entry.disabledReason === 'Only available in local sessions');
  assert.deepEqual(localOnlyRows.map((entry) => entry.label), ['Add files or photos', 'Add folder']);
  const slashSubmenu = activeCloudAddEntries.find((entry) => entry.type === 'submenu' && entry.label === 'Slash commands');
  assert.ok(slashSubmenu, 'Cloud + menu includes Slash commands submenu');
  const slashLabels = slashSubmenu.items.map((item) => item.label);
  for (const cmd of ['/projects', '/resume', '/model', '/effort', '/permissions', '/btw']) {
    assert.ok(slashLabels.includes(cmd), `Slash commands submenu must include ${cmd}`);
  }
  assert.ok(!slashLabels.includes('/compact'), 'Canonical Contract #2/#13: Cloud + menu must never include /compact');
  assert.doesNotMatch(cloudViewSrc, /icon:\s*['"](?:Gauge|Shield|SplitView|ExternalLink)['"]/);

  // Surface 7: CloudSessionRailHostView renders Cloud Environment + Context cards cleanly (including multi-repo path safety).
  const scopeStore = SessionRailUi.createRailScopeStore();
  const cloudRailHtml = renderToStaticMarkup(
    React.createElement(
      SessionRailUi.SessionRailRow,
      {
        rail: {
          enabled: true,
          on: true,
          active: true,
          docked: true,
          raised: false,
          onScreen: true,
          fits: true,
          shown: true,
          railMode: true,
          sessionRef: { id: 'cloud:agy-cloud-s7', type: 'remote' },
          scopeStore,
          rowClassName: 'contents',
          panelBodyClassName: 'contents',
        },
        host: {
          mountKey: 'cloud:agy-cloud-s7',
          isPanelActive: true,
          readOnly: false,
          cloud: {
            environmentName: 'Prod Cloud',
            status: 'running',
            account: 'dev@gmail.com',
            planTier: 'Google AI Ultra',
            project: 'API',
            repos: [
              { key: 'acme/api', branch: 'main' },
              { key: 'acme/web', branch: 'dev' },
            ],
            onEditEnvironment: () => {},
            onOpenProjects: () => {},
            onOpenResume: () => {},
            onOpenExternal: () => {},
            context: {
              usage: {
                modelContextWindow: 1048576,
                last: { totalTokens: 262144 },
                total: { totalTokens: 262144 },
              },
              fresh: false,
            },
          },
        },
      },
      React.createElement(SessionRailUi.SessionRailColumn, null),
    ),
  );
  assert.match(cloudRailHtml, /Environment/);
  assert.match(cloudRailHtml, /Prod Cloud/);
  assert.match(cloudRailHtml, /dev@gmail\.com \(Google AI Ultra\)/);
  assert.match(cloudRailHtml, /acme\/api/);
  assert.match(cloudRailHtml, /acme\/web/);
  assert.match(cloudRailHtml, /aria-label="Projects &amp; repositories"/);
  assert.match(cloudRailHtml, /Resume conversation/);
  assert.match(cloudRailHtml, /\/resume/);
  assert.match(cloudRailHtml, /Edit cloud environment/);
  assert.match(cloudRailHtml, /Context/);

  // CSS & Split/Find cleanup checks.
  const splitCss = await fs.readFile(path.join(ROOT, 'src/source-split-view.css'), 'utf8');
  const findBarSrc = await fs.readFile(path.join(ROOT, 'src/source-find-bar.jsx'), 'utf8');
  assert.doesNotMatch(splitCss, /\.acv-header-actions/);
  assert.doesNotMatch(findBarSrc, /\.acv-tabs/);

  // i18n checks: all 27 new zh-CN keys translate cleanly AND zero duplicate keys across all zh-CN/*.mjs files.
  const newZhKeys = [
    'Repo',
    'Remote project: {project}',
    'Configure cloud repositories or project',
    'Branches',
    'Default branch',
    'Repository: {value}',
    'Branch: {value}',
    'Cloud environment',
    'Copy repository',
    'Close session',
    'Manage remote projects (/projects)',
    'Open repository',
    'Sign in with a personal Google account to use Antigravity Cloud.',
    'Interactive {command} picker is open here. Use ↑/↓, Enter, or Esc.',
    'Open terminal',
    'This cloud session has ended.',
    'This cloud session has ended (code {code}).',
    'Restarting…',
    'Restart this session or start a new cloud session below.',
    'Connected to Google’s cloud machine. Send a message below, or open Terminal for /projects and /resume.',
    'Only available in local sessions',
    'Change model (/model)',
    'Configure permissions (/permissions)',
    'Change effort (/effort)',
    'Repositories',
    'Remote projects',
    'Switch conversation',
    'Subscription plan',
  ];
  setLocale('zh-CN');
  try {
    for (const key of newZhKeys) {
      const translated = t(key);
      assert.notEqual(translated, key, `Missing zh-CN translation for key: ${key}`);
    }
  } finally {
    setLocale('en-US');
  }

  const zhDir = path.join(ROOT, 'electron/i18n/zh-CN');
  const zhFiles = (await fs.readdir(zhDir)).filter((f) => f.endsWith('.mjs')).sort();
  const cloudOwnedZhFiles = new Set(['app.mjs', 'panes.mjs', 'session.mjs', 'settings.mjs']);
  const seenKeys = new Map();
  const duplicateKeys = [];
  for (const file of zhFiles) {
    const src = await fs.readFile(path.join(zhDir, file), 'utf8');
    // Check intra-file duplicate keys in Cloud-owned zh-CN dictionaries and cross-file collisions for Cloud keys across all zh-CN files.
    const fileKeys = new Set();
    const keyRe = /^\s*(['"])((?:\\.|(?!\1).)+)\1\s*:/gm;
    let m;
    while ((m = keyRe.exec(src))) {
      const key = m[2].replace(/\\'/g, "'").replace(/\\"/g, '"');
      if (cloudOwnedZhFiles.has(file) && fileKeys.has(key)) duplicateKeys.push(`${file} (intra-file): ${key}`);
      fileKeys.add(key);
      if (newZhKeys.includes(key)) {
        if (seenKeys.has(key)) duplicateKeys.push(`${file} duplicates ${seenKeys.get(key)}: ${key}`);
        else seenKeys.set(key, file);
      }
    }
  }
  assert.deepEqual(duplicateKeys, [], `Duplicate zh-CN keys found: ${duplicateKeys.join('; ')}`);
});
