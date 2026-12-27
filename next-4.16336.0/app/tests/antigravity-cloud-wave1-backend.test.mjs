import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

import {
  ANTIGRAVITY_CLOUD_DEFAULT_ID,
  ANTIGRAVITY_CLOUD_WORKER_PREFIX,
  CLOUD_SLASH_CATALOG,
  INTERACTIVE_CLOUD_SLASH_COMMANDS,
  PERSISTED_CLOUD_SESSIONS_VERSION,
  buildAntigravityRemoteArgs,
  encodeAntigravityCloudWorkerId,
  isInteractiveCloudSlashCommand,
  normalizeCloudLiveStatusKey,
  normalizePersistedCloudSession,
  parseAgyLoginStatus,
  parseAgyUsageJson,
  parseAntigravityCloudWorker,
} from '../electron/antigravity-cloud-model.mjs';
import {
  classifyCloudTurnError,
  createCloudIdState,
  createVtScreen,
  extractCloudTranscript,
  sanitizeSafeAuthUrl,
  telemetryToComposerUsage,
} from '../electron/antigravity-cloud-parser.mjs';
import { setLocale } from '../electron/i18n/index.mjs';
import { usagePresentation } from '../electron/usage-model.mjs';
import { parseCloudRepoInfo } from '../src/sessions-page-model.mjs';
import { sdkToolName, sdkTools } from '../src/transcript-sdk-tools.mjs';
import { apiErrorStatusOf, describeTurnError, turnErrorCategory } from '../src/turn-error-model.mjs';

const require = createRequire(import.meta.url);
const { createAntigravityCloudService } = require('../electron/antigravity-cloud-service.cjs');
const { createDesktopSettings } = require('../electron/desktop-settings.cjs');
const { createQuitResume } = require('../electron/quit-resume.cjs');
const { createQuitGuard } = require('../electron/quit-guard.cjs');

const ROOT = path.resolve(import.meta.dirname, '..');

function makeFakePty() {
  const spawned = [];
  const module = {
    allowSigkill: false,
    spawn(binary, args, opts) {
      let dataCb = null;
      let exitCb = null;
      const inst = {
        pid: 6000 + spawned.length,
        binary,
        args,
        opts,
        writes: [],
        resizes: [],
        kills: [],
        onData(cb) { dataCb = cb; },
        onExit(cb) { exitCb = cb; },
        write(d) { this.writes.push(d); },
        resize(c, r) { this.resizes.push([c, r]); },
        kill(sig) { this.kills.push(sig); },
        emitData(d) { dataCb?.(d); },
        emitExit(code, signal = null) { exitCb?.({ exitCode: code, signal }); },
      };
      spawned.push(inst);
      return inst;
    },
  };
  return { module, spawned };
}

test('Wave 1 model: CLOUD_SLASH_CATALOG, leading-dash worker rejection, F006 login status, F096 status key, F115 persistence, F118 usage JSON', async () => {
  // Contract 13: CLOUD_SLASH_CATALOG covers all INTERACTIVE_CLOUD_SLASH_COMMANDS + /model, /effort, /btw; NEVER /compact.
  const icons = JSON.parse(await fs.readFile(path.join(ROOT, 'src/generated/icons.json'), 'utf8'));
  const cmds = CLOUD_SLASH_CATALOG.map((c) => c.command);
  assert.equal(cmds.length, 25);
  for (const interactiveCmd of INTERACTIVE_CLOUD_SLASH_COMMANDS) {
    assert.ok(cmds.includes(interactiveCmd), `Missing interactive command ${interactiveCmd}`);
  }
  assert.ok(cmds.includes('/model'));
  assert.ok(cmds.includes('/effort'));
  assert.ok(cmds.includes('/btw'));
  assert.equal(cmds.includes('/compact'), false, '/compact must never be in CLOUD_SLASH_CATALOG');
  for (const entry of CLOUD_SLASH_CATALOG) {
    assert.ok(Object.hasOwn(icons, entry.icon), `Invalid CDS icon "${entry.icon}" on ${entry.command}`);
    assert.equal(typeof entry.description, 'string');
    assert.equal(typeof entry.interactive, 'boolean');
  }
  const btwEntry = CLOUD_SLASH_CATALOG.find((c) => c.id === 'btw');
  assert.equal(btwEntry?.interactive, false);
  assert.equal(isInteractiveCloudSlashCommand('/btw what is this file?'), false);
  assert.equal(isInteractiveCloudSlashCommand('/btw'), false);

  // Leading `-` rejection on project worker encoding/parsing.
  assert.equal(encodeAntigravityCloudWorkerId('--dangerously-skip-permissions'), null);
  assert.equal(encodeAntigravityCloudWorkerId('-bad'), null);
  assert.deepEqual(
    parseAntigravityCloudWorker({ type: 'environment', id: `${ANTIGRAVITY_CLOUD_WORKER_PREFIX}:-bad` }),
    { isAntigravityCloud: false, project: '' },
  );
  assert.deepEqual(
    parseAntigravityCloudWorker({ type: 'environment', id: `${ANTIGRAVITY_CLOUD_WORKER_PREFIX}:%2D-flag` }),
    { isAntigravityCloud: false, project: '' },
  );

  // Accurate permission modes (never `--mode auto`).
  assert.deepEqual(buildAntigravityRemoteArgs({ permission: 'default' }), ['--remote-agent']);
  assert.deepEqual(buildAntigravityRemoteArgs({ permission: 'auto' }), ['--remote-agent']);
  assert.deepEqual(buildAntigravityRemoteArgs({ permission: 'plan' }), ['--remote-agent', '--mode', 'plan']);
  assert.deepEqual(buildAntigravityRemoteArgs({ permission: 'acceptEdits' }), ['--remote-agent', '--mode', 'accept-edits']);
  assert.deepEqual(buildAntigravityRemoteArgs({ permission: 'accept-edits' }), ['--remote-agent', '--mode', 'accept-edits']);
  assert.deepEqual(buildAntigravityRemoteArgs({ permission: 'bypass' }), ['--remote-agent', '--dangerously-skip-permissions']);

  // F006: non-personal auth detection.
  for (const line of [
    'Signed in as user@corp.com (API key).',
    'Signed in as user@corp.com (Application Default Credentials).',
    'Signed in as user@corp.com (ADC).',
    'Signed in as user@corp.com (Enterprise).',
    'Signed in as user@corp.com (Vertex AI).',
    'Signed in as bot@proj.iam.gserviceaccount.com (Service Account).',
    'Signed in as user@corp.com (Google Workspace).',
  ]) {
    const parsed = parseAgyLoginStatus(line);
    assert.equal(parsed.signedIn, true, line);
    assert.equal(parsed.isPersonalGoogle, false, `Expected non-personal for: ${line}`);
  }
  assert.deepEqual(parseAgyLoginStatus('Signed in as me@gmail.com (Google OAuth).'), {
    signedIn: true,
    account: 'me@gmail.com',
    isPersonalGoogle: true,
  });

  // F096: normalizeCloudLiveStatusKey.
  assert.equal(normalizeCloudLiveStatusKey('Generating...'), 'Generating…');
  assert.equal(normalizeCloudLiveStatusKey('Setting up environment...'), 'Setting up environment…');
  assert.equal(normalizeCloudLiveStatusKey('Thinking...'), 'Thinking…');
  assert.equal(normalizeCloudLiveStatusKey('Working…'), 'Working…');
  assert.equal(normalizeCloudLiveStatusKey('   '), '');

  // F115: normalizePersistedCloudSession.
  assert.equal(PERSISTED_CLOUD_SESSIONS_VERSION, 1);
  assert.equal(normalizePersistedCloudSession({ id: 'bad-id' }), null);
  const norm = normalizePersistedCloudSession({
    id: 'agy-cloud-0123456789abcdef',
    conversationId: '3d572d8e-a753-4979-9ba8-6b3257549571',
    title: 'Fix auth\nbug',
    customTitle: true,
    project: '--evil',
    repos: [{ key: 'https://github.com/acme/api.git', branch: 'main' }],
    effort: 'high',
    permission: 'plan',
    planTier: 'Google AI Ultra',
  });
  assert.equal(norm.id, 'agy-cloud-0123456789abcdef');
  assert.equal(norm.conversationId, '3d572d8e-a753-4979-9ba8-6b3257549571');
  assert.equal(norm.title, 'Fix auth bug');
  assert.equal(norm.customTitle, true);
  assert.equal(norm.project, '');
  assert.deepEqual(norm.repos, [{ key: 'acme/api', branch: 'main' }]);
  assert.equal(norm.effort, 'high');
  assert.equal(norm.permission, 'plan');
  assert.equal(norm.planTier, 'Google AI Ultra');

  // F118: parseAgyUsageJson -> compatible with usagePresentation.
  const usageJson = JSON.stringify({
    command: {
      data: {
        groups: [
          {
            name: 'Claude and GPT models',
            buckets: [
              { window: '5h', remaining_fraction: 0.75, reset_time: '2026-12-21T10:00:00Z' },
              { window: 'weekly', remaining_fraction: 0.9, reset_time: '2026-12-28T00:00:00Z' },
            ],
          },
          {
            name: 'Gemini Models',
            buckets: [
              { window: '5h', remaining_fraction: 0.6, reset_time: '2026-12-21T08:00:00Z', description: 'Gemini quota' },
              { window: 'weekly', remaining_fraction: 1.0, reset_time: '1970-01-01T00:00:00Z' },
            ],
          },
        ],
      },
    },
  });
  const parsedLimits = parseAgyUsageJson(usageJson);
  assert.ok(parsedLimits);
  assert.equal(parsedLimits.rateLimits.limitId, 'antigravity-gemini-models');
  assert.equal(parsedLimits.rateLimits.primary.usedPercent, 40);
  assert.equal(parsedLimits.rateLimits.primary.windowDurationMins, 300);
  assert.equal(parsedLimits.rateLimits.secondary.usedPercent, 0);
  assert.equal(parsedLimits.rateLimits.secondary.resetsAt, null);
  assert.equal(parsedLimits.rateLimitsByLimitId['antigravity-claude-and-gpt-models'].primary.usedPercent, 25);
  const pres = usagePresentation({ limits: parsedLimits }, { locale: 'en-US', core: 'Antigravity' });
  assert.ok(pres.rows.length >= 4);
});

test('Wave 1 parser F048/F051/F057: TodoWrite, ExitPlanMode, native fileChange diffs, Antigravity 1.6.1 tools, trailing metadata, and MCP', () => {
  const vt = createVtScreen({ cols: 120, rows: 80 });
  vt.write(
    '\x1b[34;1m> Build feature and plan\x1b[m\r\n' +
    '● update_steps(3 steps)\r\n' +
    '  ⎿  [x] Inspect schema\r\n' +
    '     [~] Implement parser\r\n' +
    '     [ ] Run tests\r\n' +
    '● update_steps(summary)\r\n' +
    '  ⎿  Updated step tracker cleanly\r\n' +
    '● ExitPlanMode(Refactor Plan)\r\n' +
    '  ⎿  1. Update parser\r\n' +
    '     2. Add unit tests\r\n' +
    '● Edit(src/app.js) +4 -2\r\n' +
    '  ⎿  10   const a = 1;\r\n' +
    '     11 - const b = 2;\r\n' +
    '     11 + const b = 3;\r\n' +
    '     12   export { a, b };\r\n' +
    '● write_to_file(src/new.js) · 120ms\r\n' +
    '  ⎿  @@ -0,0 +1,2 @@\r\n' +
    '     +export const x = 1;\r\n' +
    '     +export const y = 2;\r\n' +
    '● Write(src/existing.js)\r\n' +
    '  ⎿  Updated 3 lines in src/existing.js\r\n' +
    '● Run command(npm test) · 1.2s\r\n' +
    '  ⎿  ok\r\n' +
    '● view_file_outline(src/app.js) (3 lines)\r\n' +
    '  ⎿  fn main()\r\n' +
    '● invoke_subagent(Audit security)\r\n' +
    '  ⎿  clean\r\n' +
    '● Skill(/commit)\r\n' +
    '  ⎿  loaded\r\n' +
    '● ask_question(Which database?)\r\n' +
    '  ⎿  PostgreSQL\r\n' +
    '● mcp_github_list_issues({"repo":"acme/app"})\r\n' +
    '  ⎿  #42 Fix crash\r\n' +
    '● run_workflow(nightly-ci)\r\n' +
    '  ⎿  started\r\n',
  );

  const snap = extractCloudTranscript(vt, { telemetry: { agent_state: 'idle' }, running: true });
  const items = snap.items;
  assert.equal(items.filter((i) => i.type === 'agentMessage').length, 0, 'No tool header with trailing metadata should leak into agentMessage');

  // F048: TodoWrite checklist -> structured todos[]
  const todoItem = items.find((i) => i.type === 'dynamicToolCall' && i.tool === 'TodoWrite');
  assert.ok(todoItem);
  assert.deepEqual(todoItem.arguments.todos, [
    { id: '1', content: 'Inspect schema', status: 'completed' },
    { id: '2', content: 'Implement parser', status: 'in_progress', activeForm: 'Implement parser' },
    { id: '3', content: 'Run tests', status: 'pending' },
  ]);
  const [todoSdk] = sdkTools(todoItem);
  assert.equal(todoSdk.name, 'TodoWrite');
  assert.equal(todoSdk.input.todos.length, 3);

  // F048: Unparseable update_steps falls back to generic `Steps` (not swallowed by TodoWrite row).
  const stepsFallback = items.find((i) => i.type === 'dynamicToolCall' && i.tool === 'Steps');
  assert.ok(stepsFallback);
  assert.equal(sdkToolName(stepsFallback), 'Steps');
  assert.match(stepsFallback.contentItems[0].text, /Updated step tracker cleanly/);

  // F048: ExitPlanMode populates input.plan
  const planItem = items.find((i) => i.type === 'dynamicToolCall' && i.tool === 'ExitPlanMode');
  assert.ok(planItem);
  assert.match(planItem.arguments.plan, /Refactor Plan/);
  assert.match(planItem.arguments.plan, /1\. Update parser/);
  assert.equal(sdkTools(planItem)[0].input.plan, planItem.arguments.plan);

  // F051: Edit with line-numbered diff emits native fileChange + structuredPatch hunks
  const editChange = items.find((i) => i.type === 'fileChange' && i.changes[0].path === 'src/app.js');
  assert.ok(editChange);
  assert.equal(editChange.changes[0].kind.type, 'update');
  const [editSdk] = sdkTools(editChange);
  assert.equal(editSdk.name, 'Edit');
  assert.ok(editSdk.toolUseResult.structuredPatch.length >= 1);
  assert.equal(editSdk.input.old_string.includes('const b = 2;'), true);
  assert.equal(editSdk.input.new_string.includes('const b = 3;'), true);

  // F051: write_to_file with add diff emits native fileChange kind=add
  const addChange = items.find((i) => i.type === 'fileChange' && i.changes[0].path === 'src/new.js');
  assert.ok(addChange);
  assert.equal(addChange.changes[0].kind.type, 'add');
  const [addSdk] = sdkTools(addChange);
  assert.equal(addSdk.name, 'Write');
  assert.match(addSdk.input.content, /export const x = 1;/);

  // F051: receipt-only Write with "Updated ..." does not mislabel as Created (Write)
  const receiptUpdate = items.find((i) => i.type === 'dynamicToolCall' && i.arguments?.file_path === 'src/existing.js');
  assert.ok(receiptUpdate);
  assert.equal(receiptUpdate.tool, 'Edit');

  // F057: multi-word Run command + trailing duration
  const bash = items.find((i) => i.type === 'commandExecution' && i.command === 'npm test');
  assert.ok(bash);

  // F057: view_file_outline -> Read
  const outline = items.find((i) => i.type === 'dynamicToolCall' && i.tool === 'Read' && i.arguments?.file_path === 'src/app.js');
  assert.ok(outline);

  // F057/F048: invoke_subagent -> Task with description; Skill strips leading /; AskUserQuestion populates questions[]
  const subagent = items.find((i) => i.type === 'dynamicToolCall' && i.tool === 'Task');
  assert.equal(subagent?.arguments?.description, 'Audit security');
  const skill = items.find((i) => i.type === 'dynamicToolCall' && i.tool === 'Skill');
  assert.equal(skill?.arguments?.skill, 'commit');
  const askQ = items.find((i) => i.type === 'dynamicToolCall' && i.tool === 'AskUserQuestion');
  assert.equal(askQ?.arguments?.questions?.[0]?.question, 'Which database?');

  // F057: Single-underscore MCP -> mcpToolCall -> sdkToolName mcp__github__list_issues
  const mcp = items.find((i) => i.type === 'mcpToolCall');
  assert.ok(mcp);
  assert.equal(mcp.server, 'github');
  assert.equal(mcp.tool, 'list_issues');
  assert.deepEqual(mcp.arguments, { repo: 'acme/app' });
  assert.equal(sdkToolName(mcp), 'mcp__github__list_issues');

  // F057: run_workflow -> Workflow
  const wf = items.find((i) => i.type === 'dynamicToolCall' && i.tool === 'Workflow');
  assert.equal(wf?.arguments?.name, 'nightly-ci');
});

test('Wave 1 parser F049/F064: Expanded Thought Process multi-paragraph/bullets stay in reasoning, Thinking... dropped, streaming reasoning flagged', () => {
  // Multi-paragraph + bulleted + bold subheading expanded Thought Process in SGR 37 followed by unmuted answer.
  const vt = createVtScreen({ cols: 120, rows: 40 });
  vt.write(
    '\x1b[34;1m> Design the cache\x1b[m\r\n' +
    'Thinking...\r\n' +
    '\x1b[37m▾ Thought for 3s\x1b[m\r\n' +
    '\x1b[37m  First paragraph analyzing requirements.\x1b[m\r\n\r\n' +
    '\x1b[37m  Second paragraph comparing tradeoffs:\x1b[m\r\n' +
    '\x1b[37m  - Option A: LRU\x1b[m\r\n' +
    '\x1b[37m  - Option B: TTL\x1b[m\r\n' +
    '\x1b[37;1m  Key decision:\x1b[m\r\n' +
    '\x1b[37m  Choose LRU with bounded memory.\x1b[m\r\n\r\n' +
    '  Here is the final cache design.\r\n',
  );
  const snap = extractCloudTranscript(vt, { telemetry: { agent_state: 'idle' }, running: true });
  const reasonings = snap.items.filter((i) => i.type === 'reasoning');
  assert.equal(reasonings.length, 1, 'Standalone Thinking... must not emit a separate reasoning item');
  assert.equal(reasonings[0].durationMs, 3000);
  const thoughtBody = reasonings[0].content.join('\n');
  assert.match(thoughtBody, /First paragraph analyzing requirements/);
  assert.match(thoughtBody, /Second paragraph comparing tradeoffs/);
  assert.match(thoughtBody, /Option A: LRU/);
  assert.match(thoughtBody, /Choose LRU with bounded memory/);
  const agents = snap.items.filter((i) => i.type === 'agentMessage');
  assert.equal(agents.length, 1);
  assert.equal(agents[0].text, 'Here is the final cache design.');

  // F064: Active streaming reasoning sets streamingItemId, streamingReasoningId, and itemPhases.
  const vtStream = createVtScreen({ cols: 100, rows: 30 });
  vtStream.write(
    '\x1b[34;1m> Solve puzzle\x1b[m\r\n' +
    '\x1b[37m▾ Thought Process\x1b[m\r\n' +
    '\x1b[37m  Checking constraint 1...\x1b[m\r\n',
  );
  const streamSnap = extractCloudTranscript(vtStream, { telemetry: { agent_state: 'working' }, running: true });
  const last = streamSnap.items.at(-1);
  assert.equal(last.type, 'reasoning');
  assert.equal(streamSnap.streamingItemId, last.id);
  assert.equal(streamSnap.streamingReasoningId, last.id);
  assert.equal(streamSnap.itemPhases[last.id], 'streaming');

  // Standalone Thinking... while working sets liveStatusText/liveStatusKey without emitting reasoning.
  const vtThinking = createVtScreen({ cols: 100, rows: 20 });
  vtThinking.write('\x1b[34;1m> Hi\x1b[m\r\nThinking...\r\n');
  const thinkSnap = extractCloudTranscript(vtThinking, { telemetry: { agent_state: 'working' }, running: true });
  assert.equal(thinkSnap.items.filter((i) => i.type === 'reasoning').length, 0);
  assert.equal(thinkSnap.liveStatusText, 'Thinking…');
  assert.equal(thinkSnap.liveStatusKey, 'Thinking…');
});

test('Wave 1 parser F058: Bold headings/bullets, 4-space list continuations, truecolor inline code, and wrapped tables', () => {
  const vt = createVtScreen({ cols: 120, rows: 60 });
  vt.write(
    '\x1b[34;1m> Format report\x1b[m\r\n' +
    '  \x1b[1m## Section Title\x1b[0m\r\n' +
    '  \x1b[1m• First item\x1b[0m\r\n' +
    '    note: continuation line\r\n' +
    '    helper(arg)\r\n' +
    '  \x1b[1m1. Ordered item\x1b[0m\r\n' +
    '  Run \x1b[38;2;125;211;252mnpm run build\x1b[0m and \x1b[38;5;75mgit status\x1b[0m now.\r\n\r\n' +
    '  ┌──────┬──────────────┐\r\n' +
    '  │ Key  │ Description  │\r\n' +
    '  ├──────┼──────────────┤\r\n' +
    '  │ foo  │ line one     │\r\n' +
    '  │      │ line two     │\r\n' +
    '  ├──────┼──────────────┤\r\n' +
    '  │ bar  │ second row   │\r\n' +
    '  │ baz  │ wrapped col0 │\r\n' +
    '  └──────┴──────────────┘\r\n\r\n' +
    '  Col A │ Col B\r\n' +
    '  ──────┼──────\r\n' +
    '  alpha │ part 1\r\n' +
    '        │ part 2\r\n',
  );
  const snap = extractCloudTranscript(vt, { telemetry: { agent_state: 'idle' }, running: true });
  const md = snap.items.find((i) => i.type === 'agentMessage')?.text || '';
  assert.match(md, /^## Section Title$/m);
  assert.doesNotMatch(md, /\*\*## Section Title\*\*/);
  assert.match(md, /^- \*\*First item\*\*$/m);
  assert.doesNotMatch(md, /\*\*• First item\*\*/);
  assert.match(md, /^1\. \*\*Ordered item\*\*$/m);
  assert.doesNotMatch(md, /```[\s\S]*note: continuation line/);
  assert.doesNotMatch(md, /```[\s\S]*helper\(arg\)/);
  assert.match(md, /Run `npm run build` and `git status` now\./);
  assert.match(md, /\| foo \| line one line two \|/);
  assert.match(md, /\| bar baz \| second row wrapped col0 \|/);
  assert.match(md, /\| alpha \| part 1 part 2 \|/);
});

test('Wave 1 parser F052/F059/F118: Error classification, TUI panels, /btw asides, red X errors, inputNotice reset, /clear & CSI 2J', () => {
  // Error classifier + rendererTurnErrors round-trip.
  const c401 = classifyCloudTurnError('401 Unauthorized: login required', { title: 'Authentication Error' });
  assert.equal(c401.category, 'auth');
  assert.equal(c401.status, 401);
  assert.equal(c401.codexErrorInfo, 'unauthorized');

  const cQuota = classifyCloudTurnError('Third-party quota reached', { title: 'Quota Exceeded' });
  assert.equal(cQuota.category, 'rate_limit');
  assert.equal(cQuota.codexErrorInfo, 'usageLimitExceeded');
  assert.equal(cQuota.status, undefined, 'Quota limit must remain statusless per turn-error-model.mjs');

  const c429 = classifyCloudTurnError('429 RESOURCE_EXHAUSTED');
  assert.equal(c429.category, 'server_rate_limit');
  assert.equal(c429.status, 429);
  assert.equal(c429.codexErrorInfo, 'rateLimitExceeded');

  const cCtx = classifyCloudTurnError('Maximum context window exceeded');
  assert.equal(cCtx.category, 'context_length');
  assert.equal(cCtx.codexErrorInfo, 'contextWindowExceeded');

  const c503 = classifyCloudTurnError('503 Service Unavailable');
  assert.equal(c503.category, 'server_error');
  assert.equal(c503.status, 503);

  // Verify turn-error-model.mjs integration (apiErrorStatusOf, turnErrorCategory, describeTurnError).
  assert.equal(apiErrorStatusOf(c429), 429);
  assert.equal(turnErrorCategory(c429), 'server_rate_limit');
  assert.equal(describeTurnError(c429).retryHelps, true);
  assert.equal(turnErrorCategory(cCtx), 'context_length');
  assert.equal(apiErrorStatusOf(cQuota), undefined);
  assert.equal(turnErrorCategory(cQuota), 'rate_limit');
  assert.equal(apiErrorStatusOf(c401), 401);
  assert.equal(turnErrorCategory(c401), 'auth');

  // Panels: Rate Limit, /btw, red ✗ error, and inputNotice clearing on subsequent turn.
  const vt = createVtScreen({ cols: 100, rows: 50 });
  vt.write(
    '> Unknown command: /compact\r\n' +
    '\x1b[34;1m> Run query\x1b[m\r\n' +
    '╭─ /btw ─────────────────────────╮\r\n' +
    '│ Quick answer about auth.ts     │\r\n' +
    '╰────────────────────────────────╯\r\n' +
    '╭─ Rate Limit ───────────────────╮\r\n' +
    '│ Third-party quota reached      │\r\n' +
    '╰────────────────────────────────╯\r\n' +
    '\x1b[34;1m> Second query\x1b[m\r\n' +
    '\x1b[31m✗ 429 RESOURCE_EXHAUSTED\x1b[m\r\n',
  );
  const snap = extractCloudTranscript(vt, { telemetry: { agent_state: 'idle' }, sessionId: 'p1', running: true });
  assert.equal(snap.inputNotice, '', 'inputNotice must clear after subsequent turns');
  assert.equal(snap.asides.length, 1);
  assert.equal(snap.asides[0].title, '/btw');
  assert.equal(snap.asides[0].text, 'Quick answer about auth.ts');
  const allAgentText = snap.items.filter((i) => i.type === 'agentMessage').map((i) => i.text).join('\n');
  assert.doesNotMatch(allAgentText, /[╭╮╰╯│]/, 'Box borders must not leak into prose');
  assert.match(allAgentText, /> \*\*\/btw\*\*/);
  assert.equal(snap.turnErrors['p1:turn-1']?.codexErrorInfo, 'usageLimitExceeded');
  assert.equal(snap.turnErrors['p1:turn-2']?.codexErrorInfo, 'rateLimitExceeded');
  assert.equal(snap.turnErrors['p1:turn-2']?.status, 429);

  // `/clear` echo + receipt resets prior transcript.
  const vtClear = createVtScreen({ cols: 80, rows: 30 });
  vtClear.write(
    '\x1b[34;1m> Old prompt\x1b[m\r\n  Old reply.\r\n' +
    '\x1b[34;1m> /clear\x1b[m\r\n  ⎿ Cleared conversation\r\n' +
    '\x1b[34;1m> Fresh prompt\x1b[m\r\n  Fresh reply.\r\n',
  );
  const clearSnap = extractCloudTranscript(vtClear, { telemetry: { agent_state: 'idle' }, running: true });
  assert.equal(clearSnap.transcriptReset, true);
  assert.equal(clearSnap.items.length, 2);
  assert.equal(clearSnap.items[0].content[0].text, 'Fresh prompt');

  // `CSI 2J` empty viewport above bottom composer clears prior scrollback turns.
  const vt2j = createVtScreen({ cols: 80, rows: 10 });
  vt2j.write('\x1b[34;1m> Old turn\x1b[m\r\n  Old reply.\r\n');
  for (let n = 0; n < 15; n++) vt2j.write(`  line ${n}\r\n`);
  vt2j.write(`\x1b[2J\x1b[H${'─'.repeat(60)}\r\n> \r\n${'─'.repeat(60)}\r\n`);
  const eraseSnap = extractCloudTranscript(vt2j, { telemetry: { agent_state: 'idle' }, running: true });
  assert.equal(eraseSnap.transcriptReset, true);
  assert.equal(eraseSnap.items.length, 0);
});

test('Wave 1 parser F055/F114: Content-stable IDs across scrollback eviction & accurate context window usage', () => {
  // F055: idState anchors turns across optimistic -> PTY echo and >4000-row scrollback eviction.
  const idState = createCloudIdState('s1');
  const opt1 = idState.allocateOptimisticTurn('First turn');
  const vt = createVtScreen({ cols: 80, rows: 20, maxScrollback: 40 });
  vt.write('\x1b[34;1m> First turn\x1b[m\r\n● Read(a.js)\r\n  Reply 1\r\n');
  const snap1 = extractCloudTranscript(vt, {
    telemetry: { agent_state: 'idle' },
    sessionId: 's1',
    idState,
    optimisticPrompts: [{ id: opt1.itemId, turnId: opt1.turnId, text: 'First turn' }],
  });
  assert.equal(snap1.items[0].turnId, opt1.turnId);
  assert.equal(snap1.items[0].id, opt1.itemId);
  const readId1 = snap1.items[1].id;

  const opt2 = idState.allocateOptimisticTurn('Second turn');
  vt.write('\x1b[34;1m> Second turn\x1b[m\r\n● Read(b.js)\r\n  Reply 2\r\n');
  const snap2 = extractCloudTranscript(vt, { telemetry: { agent_state: 'idle' }, sessionId: 's1', idState });
  const t2UserId = snap2.items.find((i) => i.type === 'userMessage' && i.content[0].text === 'Second turn').id;
  const t2ReadId = snap2.items.find((i) => i.type === 'dynamicToolCall' && i.arguments?.file_path === 'b.js').id;
  assert.equal(t2UserId, opt2.itemId);
  assert.equal(snap2.items[1].id, readId1);

  // Evict Turn 1 from scrollback completely (>40 rows).
  for (let n = 0; n < 50; n++) vt.write(`  filler ${n}\r\n`);
  const snap3 = extractCloudTranscript(vt, { telemetry: { agent_state: 'idle' }, sessionId: 's1', idState });
  const t2UserAfterEvict = snap3.items.find((i) => i.type === 'userMessage' && i.content[0].text === 'Second turn');
  const t2ReadAfterEvict = snap3.items.find((i) => i.type === 'dynamicToolCall' && i.arguments?.file_path === 'b.js');
  assert.equal(t2UserAfterEvict?.turnId, opt2.turnId);
  assert.equal(t2UserAfterEvict?.id, t2UserId);
  assert.equal(t2ReadAfterEvict?.id, t2ReadId);

  // F114: telemetryToComposerUsage never overflows context window with cumulative totals when used_percentage exists.
  const usagePct = telemetryToComposerUsage({
    context_window: {
      total_input_tokens: 2_500_000,
      total_output_tokens: 400_000,
      context_window_size: 1_000_000,
      used_percentage: 35,
    },
  });
  assert.equal(usagePct.last.totalTokens, 350_000);
  assert.equal(usagePct.total.totalTokens, 2_900_000);
  assert.equal(usagePct.usedPercentage, 35);

  // F114: Preserves cached token breakdown separately when current_usage is present.
  const usageCur = telemetryToComposerUsage({
    context_window: {
      total_input_tokens: 50_000,
      total_output_tokens: 4_000,
      context_window_size: 1_048_576,
      used_percentage: 1.5,
      current_usage: {
        input_tokens: 2000,
        cache_read_input_tokens: 12000,
        cache_creation_input_tokens: 1500,
        output_tokens: 300,
      },
    },
  });
  assert.equal(usageCur.last.inputTokens, 2000);
  assert.equal(usageCur.last.cachedInputTokens, 12000);
  assert.equal(usageCur.last.cacheWriteInputTokens, 1500);
  assert.equal(usageCur.last.outputTokens, 300);
  assert.equal(usageCur.last.totalTokens, 15500);
});

test('Wave 1 parser F065/F066/F067/F070 (Contract 8): detectPendingPrompt accuracy, no fake options, >90-char options, multi-select, auth', () => {
  // F065 & F067: Indented command + Reason + >90-char persistent allow + real agy deny/feedback labels.
  const longAllow = "Yes, and always allow for commands that start with 'rm -rf ./dist' (Persist to ~/.agy/settings.json)";
  assert.ok(longAllow.length > 90);
  const vtCmd = createVtScreen({ cols: 160, rows: 40 });
  vtCmd.write(
    'Run this command?\r\n' +
    '  rm -rf ./dist\r\n' +
    '  Reason: destructive command\r\n' +
    `  > 1. Yes, allow once\r\n` +
    `    2. ${longAllow}\r\n` +
    '    3. No, deny\r\n' +
    '    4. No, and tell Antigravity what to do differently\r\n' +
    '  ↑/↓ Navigate · enter Confirm · esc to cancel\r\n',
  );
  const cmdSnap = extractCloudTranscript(vtCmd, { telemetry: { tool_confirmation_pending: true, agent_state: 'working' }, running: true });
  const p1 = cmdSnap.pendingPrompt;
  assert.ok(p1);
  assert.equal(p1.kind, 'approval');
  assert.equal(p1.title, 'Run this command?');
  assert.equal(p1.detail, 'rm -rf ./dist');
  assert.equal(p1.reason, 'destructive command');
  assert.equal(p1.optionsPending, false);
  assert.equal(p1.selectedIndex, 0);
  assert.equal(p1.options.length, 4);
  assert.equal(p1.options[0].label, 'Yes, allow once');
  assert.equal(p1.options[1].label, longAllow);
  assert.equal(p1.options[2].label, 'No, deny');
  assert.equal(p1.denyOptionIndex, 2);
  assert.equal(p1.feedbackOptionIndex, 3);
  assert.equal(p1.escAllowed, true);

  // F065: 24-line file edit diff never truncated or turned into fake options.
  const vtDiff = createVtScreen({ cols: 120, rows: 60 });
  const diffLines = Array.from({ length: 24 }, (_, idx) => `  ${idx + 1} ${idx % 2 === 0 ? '-' : '+'} const line${idx} = ${idx};`).join('\r\n');
  vtDiff.write(
    'Accept this file edit?\r\n' +
    '  src/big.js\r\n' +
    `${diffLines}\r\n` +
    '  > 1. Yes, accept this change\r\n' +
    '    2. No, reject this change\r\n' +
    '  y/enter confirm · n/esc cancel\r\n',
  );
  const diffSnap = extractCloudTranscript(vtDiff, { telemetry: { agent_state: 'working' }, running: true });
  assert.equal(diffSnap.pendingPrompt?.kind, 'approval');
  assert.equal(diffSnap.pendingPrompt?.title, 'Accept this file edit?');
  assert.equal(diffSnap.pendingPrompt?.isDiff, true);
  assert.equal(diffSnap.pendingPrompt?.options.length, 2);
  assert.equal(diffSnap.pendingPrompt?.denyOptionIndex, 1);

  // F066: tool_confirmation_pending before TUI options render NEVER fabricates Allow/Deny.
  const vtPending = createVtScreen({ cols: 100, rows: 20 });
  vtPending.write('\x1b[34;1m> Run script\x1b[m\r\n  Waiting...\r\n');
  const pendingSnap = extractCloudTranscript(vtPending, { telemetry: { tool_confirmation_pending: true, agent_state: 'working' }, running: true });
  assert.equal(pendingSnap.pendingPrompt?.optionsPending, true);
  assert.deepEqual(pendingSnap.pendingPrompt?.options, []);
  assert.equal(pendingSnap.pendingPrompt?.selectedIndex, -1);
  assert.equal(pendingSnap.pendingPrompt?.escAllowed, false);

  // F070: Multi-select ask_question with checkboxes, Write-in, questionCount.
  const vtQ = createVtScreen({ cols: 100, rows: 30 });
  vtQ.write(
    'The agent has 2 questions.\r\n' +
    'Which linters should we enable?\r\n' +
    '  > [x] ESLint\r\n' +
    '    [ ] Prettier\r\n' +
    '    Write-in...\r\n' +
    '  ↑/↓ / tab · space toggle · enter submit · esc to cancel\r\n',
  );
  const qSnap = extractCloudTranscript(vtQ, { telemetry: { agent_state: 'working' }, running: true });
  assert.equal(qSnap.pendingPrompt?.kind, 'question');
  assert.equal(qSnap.pendingPrompt?.multiSelect, true);
  assert.equal(qSnap.pendingPrompt?.questionCount, 2);
  assert.equal(qSnap.pendingPrompt?.options[0].checked, true);
  assert.equal(qSnap.pendingPrompt?.options[1].checked, false);
  assert.equal(qSnap.pendingPrompt?.writeInOptionIndex, 2);

  // F070: OAuth auth-code paste prompt.
  const vtAuth = createVtScreen({ cols: 120, rows: 20 });
  vtAuth.write(
    'Open this URL to sign in: https://accounts.google.com/o/oauth2/auth?client=agy\r\n' +
    'Then paste the authorization code from the page:\r\n',
  );
  const authSnap = extractCloudTranscript(vtAuth, { telemetry: { agent_state: 'authenticating' }, running: true });
  assert.equal(authSnap.pendingPrompt?.kind, 'auth');
  assert.equal(authSnap.pendingPrompt?.expectsTextInput, true);
  assert.equal(authSnap.pendingPrompt?.authUrl, 'https://accounts.google.com/o/oauth2/auth?client=agy');

  // F070: `[y/N]:` confirmation prompt.
  const vtYn = createVtScreen({ cols: 100, rows: 20 });
  vtYn.write('Continue with SSO login? [y/N]: \r\n');
  const ynSnap = extractCloudTranscript(vtYn, { telemetry: { agent_state: 'authenticating' }, running: true });
  assert.equal(ynSnap.pendingPrompt?.kind, 'auth');
  assert.equal(ynSnap.pendingPrompt?.expectsYesNo, true);
  assert.equal(ynSnap.pendingPrompt?.options.length, 2);

  // Regression: an earlier turn's `──── / > / ────` composer chrome above a newly rendered prompt must not clip it.
  const vtAfterComposer = createVtScreen({ cols: 100, rows: 30 });
  vtAfterComposer.write(
    '\x1b[34;1m> First turn\x1b[m\r\n' +
    '  First reply\r\n' +
    '─'.repeat(60) + '\r\n> \r\n' + '─'.repeat(60) + '\r\n' +
    'Run this command?\r\n' +
    '  npm test\r\n' +
    '  > 1. Allow once\r\n' +
    '    2. No, deny\r\n' +
    '  ↑/↓ Navigate · y/enter Confirm · esc to cancel\r\n',
  );
  const afterComposerSnap = extractCloudTranscript(vtAfterComposer, {
    telemetry: { tool_confirmation_pending: true, agent_state: 'working' },
    running: true,
  });
  assert.equal(afterComposerSnap.pendingPrompt?.kind, 'approval');
  assert.equal(afterComposerSnap.pendingPrompt?.optionsPending, false);
  assert.equal(afterComposerSnap.pendingPrompt?.options.length, 2);
  assert.equal(afterComposerSnap.pendingPrompt?.detail, 'npm test');
});

test('Wave 1 service: login/status/usage/rename/dismissNotice, respondPrompt guards, restarted event, persistence, startOutputTokens, and lifecycle', async (context) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-wave1-svc-'));
  context.after(() => fs.rm(dir, { recursive: true, force: true }));
  const stateFile = path.join(dir, 'antigravity-cloud-sessions.json');

  const { module: fakePty, spawned } = makeFakePty();
  let loginExitCb = null;
  let loginMode = 'timeout';
  let usageCalls = 0;
  const fakeLoginChild = new EventEmitter();
  fakeLoginChild.kill = () => {};

  const lifecycleEvents = [];
  const ipcEvents = [];

  const svc = createAntigravityCloudService({
    findBinary: () => '/mock/agy',
    shellProxy: async () => ({}),
    baseEnv: { PATH: '/usr/bin', HOME: os.homedir(), GEMINI_API_KEY: 'must-strip' },
    loadPty: () => ({ module: fakePty }),
    stateFile,
    enableBridge: false,
    onLifecycle: (ev) => lifecycleEvents.push(ev),
    execFileImpl: (_file, args, _opts, cb) => {
      if (args[0] === '--version') return cb(null, '1.6.1\n', '');
      if (args[0] === 'login') {
        if (loginMode === 'timeout') {
          const err = new Error('timed out');
          err.killed = true;
          err.signal = 'SIGTERM';
          return cb(err, '', '');
        }
        return cb(null, 'Signed in as dev@gmail.com (Google OAuth).\n', '');
      }
      if (args[0] === 'usage') {
        usageCalls += 1;
        return cb(null, JSON.stringify({
          command: {
            data: {
              groups: [{
                name: 'Gemini Models',
                buckets: [{ window: '5h', remaining_fraction: 0.8, reset_time: '2026-12-21T12:00:00Z' }],
              }],
            },
          },
        }), '');
      }
      cb(null, '', '');
    },
    spawnImpl: (_bin, args, opts) => {
      if (args[0] === 'login') {
        assert.equal(opts.env.GEMINI_API_KEY, undefined, 'agy login must strip API keys');
        fakeLoginChild.once('triggerExit', () => fakeLoginChild.emit('exit', 0, null));
        loginExitCb = () => fakeLoginChild.emit('triggerExit');
        return fakeLoginChild;
      }
      throw new Error('unexpected spawn');
    },
  });
  context.after(() => svc.dispose());

  let ipcHandler = null;
  svc.install({
    handle(ch, fn) { if (ch === 'antigravity-cloud:call') ipcHandler = fn; },
    on() {},
  });
  await ipcHandler({ sender: { isDestroyed: () => false, send(_ch, ev) { ipcEvents.push(ev); }, once() {} } }, 'list');

  // F006: Timeout in status() produces signedIn: false + non-null error; planTier omitted until observed.
  const stTimeout = await svc.status({ force: true });
  assert.equal(stTimeout.signedIn, false);
  assert.match(stTimeout.error || '', /Timed out/);
  assert.equal('planTier' in stTimeout, false);

  // F006 / Contract 9: op="login" resolves immediately, deduplicates concurrent calls, broadcasts status on exit.
  loginMode = 'ok';
  const loginRes1 = await ipcHandler({ sender: { isDestroyed: () => false, send() {}, once() {} } }, 'login');
  assert.deepEqual(loginRes1, { started: true });
  const loginRes2 = await svc.login();
  assert.deepEqual(loginRes2, { started: true, alreadyRunning: true });
  ipcEvents.length = 0;
  loginExitCb();
  await new Promise((r) => setTimeout(r, 40));
  const statusEvent = ipcEvents.find((e) => e.kind === 'status');
  assert.equal(statusEvent?.status?.signedIn, true);
  assert.equal(statusEvent?.status?.account, 'dev@gmail.com');

  // F118: usage() parses & caches `agy usage --json`.
  const u1 = await svc.usage();
  const u2 = await svc.usage();
  assert.equal(u1.ok, true);
  assert.equal(u1.limits.rateLimits.primary.usedPercent, 20);
  assert.equal(usageCalls, 1, 'Second usage() call should hit 60s cache');
  assert.equal(u2.ok, true);

  // Start session & verify activeTurnCount/workingCount vs runningCount + startOutputTokens + planTier observation.
  const started = await svc.start({ prompt: 'Hello', cols: 100, rows: 30 });
  const sid = started.session.id;
  assert.equal(svc.hasSession(sid), true);
  assert.equal(svc.getTitle(sid), 'Hello');
  assert.equal(svc.runningCount(), 1);
  assert.equal(svc.activeTurnCount(), 1);
  assert.equal(svc.workingCount(), 1);

  const proc1 = spawned[0];
  svc.ingestTelemetryForTest(sid, {
    conversation_id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    conversation_title: 'Remote Greeting',
    plan_tier: 'Google AI Ultra',
    agent_state: 'idle',
    context_window: { total_input_tokens: 1000, total_output_tokens: 250, context_window_size: 1048576, used_percentage: 0.12 },
  });
  proc1.emitData('\x1b[34;1m> Hello\x1b[m\r\n  Hi there!\r\n' + '─'.repeat(60) + '\r\n> \r\n' + '─'.repeat(60) + '\r\n');
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(svc.lastObservedPlanTier, 'Google AI Ultra');
  const stWithTier = await svc.status({ force: true });
  assert.equal(stWithTier.planTier, 'Google AI Ultra');
  // Idle Cloud session: runningCount === 1, activeTurnCount === 0!
  assert.equal(svc.runningCount(), 1);
  assert.equal(svc.activeTurnCount(), 0);
  assert.ok(lifecycleEvents.some((e) => e.kind === 'turn-completed' && e.id === sid));

  // F056: Next live turn records startOutputTokens = 250.
  await svc.send({ id: sid, text: 'Second prompt' });
  await new Promise((r) => setTimeout(r, 150));
  const snapAfterSend = svc.snapshot({ id: sid }).snapshot;
  const t2TurnId = snapAfterSend.items.at(-1).turnId;
  assert.equal(snapAfterSend.turnTimes[t2TurnId]?.startOutputTokens, 250);

  // F066/F070: respondPrompt guards stale/null, pending, escDisallowed, toggleIndex, submitMultiSelect, authCode.
  assert.deepEqual(svc.respond({ id: sid, optionIndex: 0 }), { ok: false, stale: true });
  svc.ingestTelemetryForTest(sid, { tool_confirmation_pending: true, agent_state: 'working' });
  assert.deepEqual(svc.respond({ id: sid, optionIndex: 0 }), { ok: false, pending: true });
  assert.deepEqual(svc.respond({ id: sid, cancel: true }), { ok: false, escDisallowed: true });

  // Multi-select toggle + submit.
  proc1.writes.length = 0;
  proc1.emitData(
    'Which tools?\r\n' +
    '  > [ ] Lint\r\n' +
    '    [ ] Format\r\n' +
    '  ↑/↓ / tab · space toggle · enter submit · esc to cancel\r\n',
  );
  const toggleRes = svc.respond({ id: sid, toggleIndex: 1 });
  assert.deepEqual(toggleRes, { ok: true });
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(proc1.writes, ['\x1b[B', ' ']);

  // Simulate checkbox updated -> releases respondInFlight hold -> submitMultiSelect writes \r.
  proc1.writes.length = 0;
  proc1.emitData('\x1b[3A    [ ] Lint\r\n  > [x] Format\r\n');
  svc.snapshot({ id: sid });
  assert.deepEqual(svc.respond({ id: sid, submitMultiSelect: true }), { ok: true });
  assert.deepEqual(proc1.writes, ['\r']);

  // F070: OAuth authCode paste and Write-in text response in respondPrompt.
  proc1.writes.length = 0;
  proc1.emitData('\x1b[2J\x1b[HOpen this URL to sign in: https://accounts.google.com/auth\r\nThen paste the authorization code from the page:\r\n');
  svc.ingestTelemetryForTest(sid, { tool_confirmation_pending: false, agent_state: 'authenticating' });
  svc.snapshot({ id: sid });
  assert.deepEqual(svc.respond({ id: sid, authCode: '4/0AcvDMr-test-code' }), { ok: true });
  assert.deepEqual(proc1.writes, ['4/0AcvDMr-test-code\r']);

  // F070: Write-in text submission sends option Enter + delayed bracketed paste + CR.
  proc1.writes.length = 0;
  proc1.emitData(
    '\x1b[2J\x1b[HWhich framework?\r\n' +
    '  > 1. React\r\n' +
    '    2. Write-in...\r\n' +
    '  ↑/↓ Navigate · enter Confirm · esc to cancel\r\n',
  );
  svc.snapshot({ id: sid });
  assert.deepEqual(svc.respond({ id: sid, optionIndex: 1, text: 'Svelte' }), { ok: true });
  await new Promise((r) => setTimeout(r, 240));
  assert.deepEqual(proc1.writes, ['\x1b[B', '\r', '\x1b[200~Svelte\x1b[201~', '\r']);

  // F055/F064: Resumed historical turns are NOT stamped with synthetic `nowSec`, while live reasoning gets startedAtMs/completedAtMs.
  const resumedSvc = createAntigravityCloudService({
    findBinary: () => '/mock/agy',
    shellProxy: async () => ({}),
    loadPty: () => ({ module: fakePty }),
    enableBridge: false,
  });
  context.after(() => resumedSvc.dispose());
  const resumedStart = await resumedSvc.start({ conversationId: '12345678-1234-4123-8123-1234567890ab', cols: 100, rows: 30 });
  const rProc = spawned.at(-1);
  rProc.emitData(
    '\x1b[34;1m> Historical prompt\x1b[m\r\n' +
    '  Historical answer.\r\n' +
    '─'.repeat(60) + '\r\n> \r\n' + '─'.repeat(60) + '\r\n',
  );
  resumedSvc.ingestTelemetryForTest(resumedStart.session.id, {
    conversation_id: '12345678-1234-4123-8123-1234567890ab',
    agent_state: 'idle',
  });
  const histSnap = resumedSvc.snapshot({ id: resumedStart.session.id }).snapshot;
  assert.equal(histSnap.items.length, 2);
  assert.deepEqual(histSnap.turnTimes, {}, 'Historical /resume turns must not be stamped with synthetic nowSec');

  // Live streaming reasoning after settling gets startedAtMs, then completedAtMs when finished.
  rProc.emitData('\x1b[34;1m> Live turn\x1b[m\r\n\x1b[37m▾ Thought Process\x1b[m\r\n\x1b[37m  Analyzing...\x1b[m\r\n');
  resumedSvc.ingestTelemetryForTest(resumedStart.session.id, {
    conversation_id: '12345678-1234-4123-8123-1234567890ab',
    agent_state: 'working',
  });
  const liveReasonSnap = resumedSvc.snapshot({ id: resumedStart.session.id }).snapshot;
  const reasonItem = liveReasonSnap.items.find((i) => i.type === 'reasoning');
  assert.ok(Number.isFinite(reasonItem?.startedAtMs));
  assert.equal(reasonItem?.completedAtMs, undefined);
  assert.equal(liveReasonSnap.streamingReasoningId, reasonItem.id);
  rProc.emitData('\r\n  Done!\r\n' + '─'.repeat(60) + '\r\n> \r\n' + '─'.repeat(60) + '\r\n');
  resumedSvc.ingestTelemetryForTest(resumedStart.session.id, {
    conversation_id: '12345678-1234-4123-8123-1234567890ab',
    agent_state: 'idle',
  });
  const doneReasonSnap = resumedSvc.snapshot({ id: resumedStart.session.id }).snapshot;
  const doneReason = doneReasonSnap.items.find((i) => i.type === 'reasoning');
  assert.ok(Number.isFinite(doneReason?.startedAtMs));
  assert.ok(Number.isFinite(doneReason?.completedAtMs));

  // F113/F115: rename & dismissNotice ops.
  const renRes = await svc.rename({ id: sid, title: 'My Renamed Cloud Task' });
  assert.equal(renRes.session.title, 'My Renamed Cloud Task');
  assert.equal(renRes.session.customTitle, true);
  assert.equal(svc.getTitle(sid), 'My Renamed Cloud Task');

  proc1.emitData('\r\n> Unknown command: /bogus\r\n');
  assert.equal(svc.snapshot({ id: sid }).snapshot.inputNotice, 'Unknown command: /bogus');
  await svc.dismissNotice({ id: sid, notice: 'Unknown command: /bogus' });
  assert.equal(svc.snapshot({ id: sid }).snapshot.inputNotice, '');

  // F075 & F115: restart() broadcasts `restarted` event with matching generation AND preserves conversationId & customTitle.
  ipcEvents.length = 0;
  const restarted = await svc.restart({ id: sid, continueLatest: false });
  const restartedEvent = ipcEvents.find((e) => e.kind === 'restarted' && e.id === sid);
  assert.ok(restartedEvent);
  assert.equal(restarted.session.title, 'My Renamed Cloud Task');
  const proc2 = spawned.at(-1);
  assert.ok(proc2.args.includes('--conversation'));
  assert.equal(proc2.args[proc2.args.indexOf('--conversation') + 1], 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
  proc2.emitData('new output');
  await new Promise((r) => setTimeout(r, 30));
  const outEvent = ipcEvents.find((e) => e.kind === 'output' && e.id === sid);
  assert.equal(outEvent?.generation, restartedEvent.generation);

  // F115: closeAll() defaults to persist=true; new service instance hydrates persisted sessions cleanly!
  svc.closeAll();
  assert.equal(svc.list().sessions.length, 0);

  const svc2 = createAntigravityCloudService({
    findBinary: () => '/mock/agy',
    shellProxy: async () => ({}),
    loadPty: () => ({ module: fakePty }),
    stateFile,
    enableBridge: false,
  });
  context.after(() => svc2.dispose());
  const loadedCount = svc2.loadPersisted();
  assert.equal(loadedCount, 1);
  const hydrated = svc2.list().sessions[0];
  assert.equal(hydrated.id, sid);
  assert.equal(hydrated.status, 'exited');
  assert.equal(hydrated.resumable, true);
  assert.equal(hydrated.title, 'My Renamed Cloud Task');
  assert.equal(hydrated.conversationId, 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
  assert.equal(svc2.lastObservedPlanTier, 'Google AI Ultra');

  // Restarting a hydrated persisted session lazily initializes parser/VT and passes `--conversation <uuid>`.
  const resumedFromDisk = await svc2.restart({ id: sid });
  assert.equal(resumedFromDisk.session.status, 'running');
  assert.ok(spawned.at(-1).args.includes('--conversation'));

  // Explicit close() removes the session from stateFile.
  svc2.close({ id: sid });
  const diskAfterClose = JSON.parse(await fs.readFile(stateFile, 'utf8'));
  assert.equal(diskAfterClose.sessions.length, 0);
});

test('Wave 1 desktop-settings, quit-resume, quit-guard, and main.cjs wiring for Cloud sessions', async (context) => {
  // 1. desktop-settings.cjs (Correction 1): preserves cloud:* active turns across local ACP disconnect,
  //    accepts cloud:* in noteKeptAwake, and sends notifyCloud notifications/Dock badge.
  const powerMonitor = new EventEmitter();
  powerMonitor.isOnBatteryPower = () => false;
  powerMonitor.getCurrentThermalState = () => 'nominal';
  let blockerId = 0;
  const activeBlockers = new Set();
  const powerSaveBlocker = {
    start() { const id = ++blockerId; activeBlockers.add(id); return id; },
    stop(id) { activeBlockers.delete(id); },
  };
  const shownNotifications = [];
  class FakeNotification extends EventEmitter {
    constructor(opts) { super(); this.opts = opts; this.closed = false; }
    show() { shownNotifications.push(this); }
    close() { this.closed = true; this.emit('close'); }
    static isSupported() { return true; }
  }
  const badges = [];
  const emitted = [];
  const cfg = { threadIds: ['local-1'], sessionMetadata: {}, threadMetadata: {} };
  const ds = createDesktopSettings({
    app: { dock: { setBadge: (b) => badges.push(b), bounce: () => {} }, getLoginItemSettings: () => ({ openAtLogin: false }) },
    powerSaveBlocker,
    powerMonitor,
    Notification: FakeNotification,
    getConfig: () => cfg,
    getClient: () => null,
    sessionOperations: { isActive: () => false },
    save: () => {},
    emit: (ev) => emitted.push(ev),
    getWindow: () => ({ isFocused: () => false, show() {}, focus() {}, on() {}, removeListener() {} }),
    gitStatus: async () => ({ isRepo: false }),
    isViewingSession: () => false,
    isAppFocused: () => false,
    isKnownSession: (id) => id === 'cloud:agy-cloud-111122223333',
  });
  ds.start();
  context.after(() => ds.dispose());

  // Start both a local turn and a Cloud turn.
  ds.observe({ method: 'turn/started', params: { threadId: 'local-1', turn: { id: 'lt1' } } });
  ds.observe({ method: 'turn/started', params: { threadId: 'cloud:agy-cloud-111122223333', turn: { id: 'ct1' } } });
  assert.equal(activeBlockers.size, 1);

  // Local ACP disconnect MUST clear local-1 but KEEP cloud:* powerSaveBlocker & sleep tracking intact!
  ds.observe({ kind: 'connection', connected: false });
  assert.equal(activeBlockers.size, 1, 'Cloud turn must keep powerSaveBlocker active across local ACP disconnect');

  // Sleep/resume interrupts active Cloud turn cleanly.
  powerMonitor.emit('suspend');
  powerMonitor.emit('resume');
  ds.observe({ method: 'turn/completed', params: { threadId: 'cloud:agy-cloud-111122223333', turn: { id: 'ct1', status: 'failed' } } });
  assert.equal(activeBlockers.size, 0);

  // noteKeptAwake accepts known Cloud session when not failed/active.
  ds.observe({ method: 'turn/started', params: { threadId: 'cloud:agy-cloud-111122223333', turn: { id: 'ct2' } } });
  ds.observe({ method: 'turn/completed', params: { threadId: 'cloud:agy-cloud-111122223333', turn: { id: 'ct2', status: 'completed' } } });
  assert.equal(ds.noteKeptAwake('cloud:agy-cloud-111122223333', 60_000), true);
  assert.ok(emitted.some((e) => e.kind === 'desktop-kept-awake' && e.threadId === 'cloud:agy-cloud-111122223333'));

  // notifyCloud sets Dock badge, shows banner, navigates on click, and clears on clearNotices().
  assert.equal(ds.notifyCloud('complete', { id: 'cloud:agy-cloud-111122223333', title: 'Cloud Build', subtitle: 'Antigravity Cloud' }), true);
  assert.equal(badges.at(-1), '•');
  assert.equal(shownNotifications.length, 1);
  assert.equal(shownNotifications[0].opts.title, 'Cloud Build');
  shownNotifications[0].emit('click');
  assert.ok(emitted.some((e) => e.kind === 'desktop-navigate' && e.threadId === 'cloud:agy-cloud-111122223333'));
  ds.clearNotices();
  assert.equal(shownNotifications[0].closed, true);

  // 2. quit-resume.cjs (F115): independentConnection Cloud turns survive local ACP disconnect and freeze cleanly.
  const qrDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-wave1-qr-'));
  context.after(() => fs.rm(qrDir, { recursive: true, force: true }));
  const qrFile = path.join(qrDir, 'quit-resume.json');
  const qr = createQuitResume({
    stateFile: qrFile,
    getKnownSessionIds: () => ['local-1', 'cloud:agy-cloud-111122223333'],
    isSessionActive: () => true,
  });
  qr.recordTurnStart('local-1', { cwd: '/tmp' }, { coreId: 'antigravity' });
  qr.recordTurnStart('cloud:agy-cloud-111122223333', { codeDesktop: { conversationId: '11111111-2222-4333-8444-555555555555' } }, { coreId: 'antigravity-cloud', independentConnection: true });
  qr.observe({ kind: 'connection', connected: false });
  assert.deepEqual(qr.liveIds(), ['cloud:agy-cloud-111122223333'], 'Local ACP disconnect must only drop non-independent entries');
  qr.freezeForQuit();
  qr.dispose();

  const qr2 = createQuitResume({
    stateFile: qrFile,
    getKnownSessionIds: () => ['cloud:agy-cloud-111122223333'],
    isSessionActive: () => true,
  });
  qr2.load();
  const resumedCalls = [];
  const res = await qr2.runLaunchPass({
    coreId: 'antigravity-cloud',
    resumeSession: async (id, entry, prompt) => { resumedCalls.push({ id, entry, prompt }); },
  });
  assert.deepEqual(res.resumed, ['cloud:agy-cloud-111122223333']);
  assert.equal(resumedCalls[0].entry.turnOptions.codeDesktop.conversationId, '11111111-2222-4333-8444-555555555555');
  qr2.dispose();

  // 3. quit-guard.cjs (F116): idle Cloud session quits with zero prompt; active Cloud turn uses agent-working Wait path.
  const prompts = [];
  let cloudActive = 0;
  let quitCalls = 0;
  const fakeApp = { quit() { quitCalls += 1; } };
  const qg = createQuitGuard({
    app: fakeApp,
    dialog: {
      async showMessageBox(...args) { prompts.push(args.at(-1)); return { response: 2 }; },
    },
    getWindow: () => null,
    t: (s, v) => String(s).replace(/\{(\w+)\}/g, (_m, k) => v?.[k] ?? _m),
    countNow: () => cloudActive,
    terminalsNow: () => 0,
    mayFindMore: () => false,
    count: async () => ({ working: cloudActive, withShells: 0 }),
    onChange: () => () => {},
  });
  let prevented = false;
  assert.equal(qg.handle({ preventDefault() { prevented = true; } }), false, 'Idle Cloud session must NOT block quit');
  assert.equal(prevented, false);

  cloudActive = 1;
  assert.equal(qg.handle({ preventDefault() { prevented = true; } }), true, 'Working Cloud turn MUST prompt Wait/Quit');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(prompts.length, 1);
  assert.equal(prompts[0].buttons.length, 3, 'Working Cloud turn must offer [Quit anyway, Wait for ..., Cancel]');
  assert.equal(quitCalls, 0);

  // 4. main.cjs canonical static wiring checks (Correction 2, Contracts 5, 6, F115, F116, F118).
  const mainSrc = await fs.readFile(path.join(ROOT, 'electron/main.cjs'), 'utf8');
  assert.match(mainSrc, /antigravityCloudService\?\.closeAll\?\.\(\)/, 'Must preserve closeAll?.() verbatim at cleanupCoreSwitch');
  assert.match(mainSrc, /antigravity-cloud-sessions\.json/);
  assert.match(mainSrc, /isKnownCloudSessionId/);
  assert.match(mainSrc, /case "slash-export":[\s\S]{0,450}isKnownCloudSessionId\(p\.threadId\)/);
  assert.match(mainSrc, /case "sidebar-state":[\s\S]{0,900}isKnownCloudSessionId\(p\.id\)/);
  assert.match(mainSrc, /countNow: \(\) => liveWork\.sessions\(\)\.size \+ \(antigravityCloudService\?\.activeTurnCount\?\.\(\) \?\? 0\)/);
  assert.match(mainSrc, /terminalsNow: \(\) => terminalService\.runningCommands\(\)\.length,/);
});

test('Wave 1 verified fixes: monotonic resetKey, CSI 2J latching, optionsPending prose preservation, non-auth [y/N] cancel, and snake_case usage windows', async (context) => {
  // Fix 5: parseAgyUsageJson maps snake_case window labels (`five_hour`, `5_h`, `7_day`, `7_d`) to 300 / 10080 mins.
  const snakeUsage = parseAgyUsageJson(JSON.stringify({
    groups: [
      {
        name: 'Gemini Models',
        buckets: [
          { window: 'five_hour', remaining_fraction: 0.7, reset_time: '2026-12-21T10:00:00Z' },
          { window: '7_day', remaining_fraction: 0.85, reset_time: '2026-12-28T00:00:00Z' },
        ],
      },
      {
        name: 'Claude Models',
        buckets: [
          { window: '5_h', remaining_fraction: 0.5, reset_time: '2026-12-21T10:00:00Z' },
          { window: '7_d', remaining_fraction: 0.9, reset_time: '2026-12-28T00:00:00Z' },
        ],
      },
    ],
  }));
  assert.equal(snakeUsage?.rateLimits?.primary?.windowDurationMins, 300);
  assert.equal(snakeUsage?.rateLimits?.secondary?.windowDurationMins, 10080);
  assert.equal(snakeUsage?.rateLimitsByLimitId?.['antigravity-claude-models']?.primary?.windowDurationMins, 300);
  assert.equal(snakeUsage?.rateLimitsByLimitId?.['antigravity-claude-models']?.secondary?.windowDurationMins, 10080);

  // Fix 3: detectPendingPrompt with optionsPending === true must NOT swallow prior assistant prose into title/cutoff.
  const vtProse = createVtScreen({ cols: 100, rows: 20 });
  vtProse.write(
    '\x1b[34;1m> Run build\x1b[m\r\n' +
    '  I will run the build script to verify everything compiles cleanly.\r\n',
  );
  const prosePendingSnap = extractCloudTranscript(vtProse, {
    telemetry: { tool_confirmation_pending: true, agent_state: 'working' },
    running: true,
  });
  assert.equal(prosePendingSnap.pendingPrompt?.optionsPending, true);
  assert.deepEqual(prosePendingSnap.pendingPrompt?.options, []);
  assert.equal(prosePendingSnap.pendingPrompt?.title, 'Approval required');
  assert.equal(
    prosePendingSnap.items.find((i) => i.type === 'agentMessage')?.text,
    'I will run the build script to verify everything compiles cleanly.',
  );

  // Fix 3b: When a recognized approval header HAS rendered below assistant prose (before options render),
  // anchor at the header so prose stays intact and header/detail populate pendingPrompt.
  vtProse.write('Run this command?\r\n  npm run build\r\n  Reason: verify compilation\r\n');
  const proseHeaderSnap = extractCloudTranscript(vtProse, {
    telemetry: { tool_confirmation_pending: true, agent_state: 'working' },
    running: true,
  });
  assert.equal(proseHeaderSnap.pendingPrompt?.optionsPending, true);
  assert.equal(proseHeaderSnap.pendingPrompt?.title, 'Run this command?');
  assert.equal(proseHeaderSnap.pendingPrompt?.detail, 'npm run build');
  assert.equal(proseHeaderSnap.pendingPrompt?.reason, 'verify compilation');
  assert.equal(
    proseHeaderSnap.items.find((i) => i.type === 'agentMessage')?.text,
    'I will run the build script to verify everything compiles cleanly.',
  );

  // Fix 3c: Trust prompt before options render anchors on Accessing workspace / TRUST_PROMPT_RE without leaking prose.
  const vtTrustPending = createVtScreen({ cols: 100, rows: 20 });
  vtTrustPending.write('Accessing workspace:\r\n/Users/tester/app\r\n\r\nDo you trust the contents of this project?\r\n');
  const trustPendingSnap = extractCloudTranscript(vtTrustPending, { telemetry: { agent_state: 'initializing' }, running: true });
  assert.equal(trustPendingSnap.pendingPrompt?.kind, 'trust');
  assert.equal(trustPendingSnap.pendingPrompt?.title, 'Trust workspace');
  assert.equal(trustPendingSnap.pendingPrompt?.optionsPending, true);
  assert.equal(trustPendingSnap.items.length, 0);

  // Fix 2: CSI 2J clear boundary latches so subsequent post-clear turns NEVER resurrect pre-clear scrollback turns.
  const vt2j = createVtScreen({ cols: 80, rows: 10 });
  vt2j.write('\x1b[34;1m> Old turn\x1b[m\r\n  Old reply.\r\n');
  for (let n = 0; n < 15; n++) vt2j.write(`  line ${n}\r\n`);
  vt2j.write(`\x1b[2J\x1b[H${'─'.repeat(60)}\r\n> \r\n${'─'.repeat(60)}\r\n`);
  const eraseSnap1 = extractCloudTranscript(vt2j, { telemetry: { agent_state: 'idle' }, running: true });
  assert.equal(eraseSnap1.transcriptReset, true);
  assert.match(eraseSnap1.resetKey || '', /^erase:1:\d+$/);
  assert.equal(eraseSnap1.items.length, 0);

  vt2j.write(`\x1b[H\x1b[0J\x1b[34;1m> Brand new turn\x1b[m\r\n  Brand new reply.\r\n${'─'.repeat(60)}\r\n> \r\n${'─'.repeat(60)}\r\n`);
  const eraseSnap2 = extractCloudTranscript(vt2j, { telemetry: { agent_state: 'idle' }, running: true });
  assert.deepEqual(
    eraseSnap2.items.filter((i) => i.type === 'userMessage').map((i) => i.content[0].text),
    ['Brand new turn'],
    'Pre-CSI 2J turns must never resurrect after a new turn is written',
  );
  assert.equal(eraseSnap2.items.find((i) => i.type === 'agentMessage')?.text, 'Brand new reply.');
  assert.equal(eraseSnap2.resetKey, eraseSnap1.resetKey, 'resetKey must remain monotonic and unchanged across post-CSI 2J frames');

  // Adding a second post-CSI 2J turn (appended below without CSI 2J) also stays sliced from the latched boundary.
  vt2j.write('\x1b[34;1m> Second post-clear turn\x1b[m\r\n  Second reply.\r\n');
  const eraseSnap3 = extractCloudTranscript(vt2j, { telemetry: { agent_state: 'idle' }, running: true });
  assert.deepEqual(
    eraseSnap3.items.filter((i) => i.type === 'userMessage').map((i) => i.content[0].text),
    ['Brand new turn', 'Second post-clear turn'],
  );
  assert.equal(eraseSnap3.resetKey, eraseSnap1.resetKey);

  // Fix 2b: CSI 2J followed immediately by a brand new turn before snapshot ran still slices cleanly.
  const vt2jImmediate = createVtScreen({ cols: 80, rows: 10 });
  vt2jImmediate.write('\x1b[34;1m> Earlier turn\x1b[m\r\n  Earlier reply.\r\n');
  for (let n = 0; n < 15; n++) vt2jImmediate.write(`  filler ${n}\r\n`);
  vt2jImmediate.write('\x1b[2J\x1b[H\x1b[34;1m> Fresh immediate turn\x1b[m\r\n  Fresh immediate reply.\r\n');
  const immSnap = extractCloudTranscript(vt2jImmediate, { telemetry: { agent_state: 'idle' }, running: true });
  assert.deepEqual(
    immSnap.items.filter((i) => i.type === 'userMessage').map((i) => i.content[0].text),
    ['Fresh immediate turn'],
  );

  // Fix 2c: Non-clear mid-turn CSI 2J redraw (orphan continuation prose) preserves pre-redraw scrollback.
  const vtMidRedraw = createVtScreen({ cols: 80, rows: 10 });
  vtMidRedraw.write('\x1b[34;1m> Existing turn\x1b[m\r\n  Part 1.\r\n');
  for (let n = 0; n < 15; n++) vtMidRedraw.write(`  detail ${n}\r\n`);
  vtMidRedraw.write('\x1b[2J\x1b[H  Continued mid-turn prose.\r\n');
  const midSnap = extractCloudTranscript(vtMidRedraw, { telemetry: { agent_state: 'working' }, running: true });
  assert.deepEqual(
    midSnap.items.filter((i) => i.type === 'userMessage').map((i) => i.content[0].text),
    ['Existing turn'],
  );
  assert.equal(midSnap.resetKey, null);

  // Fix 2d: CSI 2J with trailing blank row in scrollback and empty grid still hides pre-clear turns.
  const vt2jBlank = createVtScreen({ cols: 80, rows: 10 });
  vt2jBlank.write('\x1b[34;1m> Blank tail turn\x1b[m\r\n  Reply.\r\n');
  for (let n = 0; n < 14; n++) vt2jBlank.write('\r\n');
  vt2jBlank.write('\x1b[2J\x1b[H');
  const blankEraseSnap = extractCloudTranscript(vt2jBlank, { telemetry: { agent_state: 'idle' }, running: true });
  assert.equal(blankEraseSnap.items.length, 0);
  assert.equal(blankEraseSnap.transcriptReset, true);

  // Fix 1 & Fix 4: Service-level live probes for post-/clear ID/token/reasoning stability, optimistic prompt cleanup,
  // convChanged cleanup, restart resetKey reset, and non-auth `[y/N]:` cancel.
  const { module: fakePty, spawned } = makeFakePty();
  const svc = createAntigravityCloudService({
    findBinary: () => '/mock/agy',
    shellProxy: async () => ({}),
    loadPty: () => ({ module: fakePty }),
    enableBridge: false,
  });
  context.after(() => svc.dispose());

  const started = await svc.start({ prompt: 'Pre-clear turn', cols: 100, rows: 20 });
  const sid = started.session.id;
  const proc = spawned[0];
  proc.emitData('\x1b[34;1m> Pre-clear turn\x1b[m\r\n  Pre-clear reply.\r\n' + '─'.repeat(60) + '\r\n> \r\n' + '─'.repeat(60) + '\r\n');
  svc.ingestTelemetryForTest(sid, {
    conversation_id: '11111111-1111-4111-8111-111111111111',
    agent_state: 'idle',
    context_window: { total_input_tokens: 100, total_output_tokens: 50, context_window_size: 1048576, used_percentage: 0.1 },
  });
  svc.snapshot({ id: sid });

  // Queue an unconfirmed optimistic prompt that PTY never echoes before `/clear`.
  await svc.send({ id: sid, text: 'Ghost pre-clear prompt' });
  await new Promise((r) => setTimeout(r, 120));

  // Emit `/clear` + receipt + a live post-`/clear` turn with active streaming reasoning.
  proc.emitData(
    '\x1b[34;1m> /clear\x1b[m\r\n' +
    '  ⎿ Cleared conversation\r\n' +
    '\x1b[34;1m> Post clear turn\x1b[m\r\n' +
    '\x1b[37m▾ Thought Process\x1b[m\r\n' +
    '\x1b[37m  Reasoning step 1...\x1b[m\r\n',
  );
  svc.ingestTelemetryForTest(sid, {
    conversation_id: '11111111-1111-4111-8111-111111111111',
    agent_state: 'working',
    context_window: { total_input_tokens: 200, total_output_tokens: 100, context_window_size: 1048576, used_percentage: 0.2 },
  });
  const postClear1 = svc.snapshot({ id: sid }).snapshot;
  assert.match(postClear1.resetKey || '', /^clear:\d+$/);
  assert.deepEqual(
    postClear1.items.filter((i) => i.type === 'userMessage').map((i) => i.content[0].text),
    ['Post clear turn'],
    'Unconfirmed pre-clear optimistic prompt must be cleared and never resurrect after /clear',
  );
  const turnId1 = postClear1.items[0].turnId;
  assert.equal(turnId1, `${sid}:turn-1`, 'Very first post-/clear snapshot must already have freshly reset stable turnId');
  assert.equal(postClear1.turnTimes[turnId1]?.startOutputTokens, 100);
  const reasoning1 = postClear1.items.find((i) => i.type === 'reasoning');
  assert.ok(Number.isFinite(reasoning1?.startedAtMs));

  // 35ms later with increased output tokens: turnId, startOutputTokens, and reasoning.startedAtMs MUST remain stable!
  await new Promise((r) => setTimeout(r, 35));
  svc.ingestTelemetryForTest(sid, {
    conversation_id: '11111111-1111-4111-8111-111111111111',
    agent_state: 'working',
    context_window: { total_input_tokens: 250, total_output_tokens: 200, context_window_size: 1048576, used_percentage: 0.25 },
  });
  const postClear2 = svc.snapshot({ id: sid }).snapshot;
  assert.equal(postClear2.resetKey, postClear1.resetKey);
  assert.equal(postClear2.items[0].turnId, turnId1, 'turnId must NOT mutate on consecutive post-/clear snapshots');
  assert.equal(postClear2.turnTimes[turnId1]?.startOutputTokens, 100, 'startOutputTokens must NOT be overwritten');
  const reasoning2 = postClear2.items.find((i) => i.type === 'reasoning');
  assert.equal(reasoning2?.startedAtMs, reasoning1.startedAtMs, 'reasoning.startedAtMs must NOT reset on consecutive frames');

  // A second `/clear` later in the same session produces a new monotonic resetKey and resets ONCE.
  proc.emitData(
    '\x1b[34;1m> /clear\x1b[m\r\n' +
    '  ⎿ Cleared conversation\r\n' +
    '\x1b[34;1m> After second clear\x1b[m\r\n' +
    '  Working...\r\n',
  );
  svc.ingestTelemetryForTest(sid, {
    conversation_id: '11111111-1111-4111-8111-111111111111',
    agent_state: 'working',
    context_window: { total_input_tokens: 300, total_output_tokens: 300, context_window_size: 1048576, used_percentage: 0.3 },
  });
  const secondClearSnap = svc.snapshot({ id: sid }).snapshot;
  assert.notEqual(secondClearSnap.resetKey, postClear1.resetKey);
  assert.equal(secondClearSnap.items[0].turnId, `${sid}:turn-1`);
  assert.equal(secondClearSnap.turnTimes[`${sid}:turn-1`]?.startOutputTokens, 300);

  // convChanged also clears unconfirmed optimisticPrompts so they never resurrect in the switched conversation.
  await svc.send({ id: sid, text: 'Unconfirmed before resume' });
  await new Promise((r) => setTimeout(r, 120));
  svc.ingestTelemetryForTest(sid, {
    conversation_id: '22222222-2222-4222-8222-222222222222',
    agent_state: 'idle',
  });
  const convChangedSnap = svc.snapshot({ id: sid }).snapshot;
  assert.equal(
    convChangedSnap.items.some((i) => i.type === 'userMessage' && i.content?.[0]?.text === 'Unconfirmed before resume'),
    false,
    'Unconfirmed optimistic prompts must clear on convChanged',
  );

  // Fix 4: Cancelling a non-auth `[y/N]:` prompt (`kind: "approval"`, `expectsYesNo: true`) writes `n\r`, NOT `\x1b`.
  proc.writes.length = 0;
  proc.emitData('\x1b[2J\x1b[HDelete temporary build cache? [y/N]: \r\n');
  svc.ingestTelemetryForTest(sid, {
    conversation_id: '22222222-2222-4222-8222-222222222222',
    agent_state: 'working',
    tool_confirmation_pending: false,
  });
  const ynApprovalSnap = svc.snapshot({ id: sid }).snapshot;
  assert.equal(ynApprovalSnap.pendingPrompt?.kind, 'approval');
  assert.equal(ynApprovalSnap.pendingPrompt?.expectsYesNo, true);
  assert.deepEqual(svc.respond({ id: sid, cancel: true }), { ok: true });
  assert.deepEqual(proc.writes, ['n\r']);

  // Verify restartSession clears lastHandledResetKey so a post-restart `/clear` at the same row index still triggers reset.
  await svc.restart({ id: sid, fresh: true });
  const procRestarted = spawned.at(-1);
  procRestarted.emitData('\x1b[34;1m> Turn before restart clear\x1b[m\r\n  Reply.\r\n');
  svc.ingestTelemetryForTest(sid, {
    agent_state: 'working',
    context_window: { total_output_tokens: 10 },
  });
  svc.snapshot({ id: sid });
  procRestarted.emitData('\x1b[34;1m> /clear\x1b[m\r\n  ⎿ Cleared conversation\r\n\x1b[34;1m> Fresh after restart clear\x1b[m\r\n  Ok.\r\n');
  svc.ingestTelemetryForTest(sid, {
    agent_state: 'working',
    context_window: { total_output_tokens: 77 },
  });
  const afterRestartClear = svc.snapshot({ id: sid }).snapshot;
  assert.equal(afterRestartClear.items[0].turnId, `${sid}:turn-1`);
  assert.equal(afterRestartClear.turnTimes[`${sid}:turn-1`]?.startOutputTokens, 77);

  // Verify CSI 2J clear in service buildSnapshot latches across subsequent turns and keeps IDs/tokens stable.
  for (let n = 0; n < 25; n++) procRestarted.emitData(`  scroll line ${n}\r\n`);
  procRestarted.emitData(`\x1b[2J\x1b[H${'─'.repeat(60)}\r\n> \r\n${'─'.repeat(60)}\r\n`);
  const after2jEmpty = svc.snapshot({ id: sid }).snapshot;
  assert.equal(after2jEmpty.items.length, 0);
  assert.match(after2jEmpty.resetKey || '', /^erase:1:\d+$/);

  procRestarted.emitData(`\x1b[H\x1b[0J\x1b[34;1m> Post 2J turn\x1b[m\r\n\x1b[37m▾ Thought Process\x1b[m\r\n\x1b[37m  Thinking after 2J...\x1b[m\r\n`);
  svc.ingestTelemetryForTest(sid, { agent_state: 'working', context_window: { total_output_tokens: 120 } });
  const after2jTurn1 = svc.snapshot({ id: sid }).snapshot;
  assert.deepEqual(
    after2jTurn1.items.filter((i) => i.type === 'userMessage').map((i) => i.content[0].text),
    ['Post 2J turn'],
  );
  assert.equal(after2jTurn1.items[0].turnId, `${sid}:turn-1`);
  assert.equal(after2jTurn1.turnTimes[`${sid}:turn-1`]?.startOutputTokens, 120);
  const r2jStart = after2jTurn1.items.find((i) => i.type === 'reasoning')?.startedAtMs;
  assert.ok(Number.isFinite(r2jStart));

  await new Promise((r) => setTimeout(r, 35));
  svc.ingestTelemetryForTest(sid, { agent_state: 'working', context_window: { total_output_tokens: 240 } });
  const after2jTurn2 = svc.snapshot({ id: sid }).snapshot;
  assert.equal(after2jTurn2.items[0].turnId, `${sid}:turn-1`);
  assert.equal(after2jTurn2.turnTimes[`${sid}:turn-1`]?.startOutputTokens, 120);
  assert.equal(after2jTurn2.items.find((i) => i.type === 'reasoning')?.startedAtMs, r2jStart);
});

test('Phase 4 parser repairs: R16 boxed prompts, R17 bounded selectedIdx, R20 questionIndex/Submit/deny, R22 thoughts, R23 Write/diff indent, R24 lists/tool-warning/panel footers, R25 split CSI 2J, R27 liveStatusText, R50 auth URL sanitization', () => {
  // R16: Unicode box-bordered approval prompt parses cleanly without leaking borders or turning into a 1-column table.
  const vtBox = createVtScreen({ cols: 100, rows: 30 });
  vtBox.write(
    '\x1b[34;1m> Run build\x1b[m\r\n' +
    '  Starting build check.\r\n' +
    '╭──────────────────────────────────────────╮\r\n' +
    '│ Run this command?                        │\r\n' +
    '│   npm run build                          │\r\n' +
    '│ ❯ 1. Allow once                          │\r\n' +
    '│   2. Allow for this session              │\r\n' +
    '│   3. No, deny                            │\r\n' +
    '│ ↑/↓ Navigate · Enter Confirm · Esc Deny  │\r\n' +
    '╰──────────────────────────────────────────╯\r\n',
  );
  const boxSnapNoFlag = extractCloudTranscript(vtBox, { telemetry: { agent_state: 'working' }, running: true });
  assert.equal(boxSnapNoFlag.pendingPrompt?.kind, 'approval');
  assert.equal(boxSnapNoFlag.pendingPrompt?.title, 'Run this command?');
  assert.equal(boxSnapNoFlag.pendingPrompt?.detail, 'npm run build');
  assert.equal(boxSnapNoFlag.pendingPrompt?.optionsPending, false);
  assert.equal(boxSnapNoFlag.pendingPrompt?.options.length, 3);
  assert.equal(boxSnapNoFlag.pendingPrompt?.selectedIndex, 0);
  const boxAgentText = boxSnapNoFlag.items.filter((i) => i.type === 'agentMessage').map((i) => i.text).join('\n');
  assert.equal(boxAgentText, 'Starting build check.');
  assert.doesNotMatch(boxAgentText, /[╭╮╰╯│]|Allow once|\| --- \|/);

  const boxSnapWithFlag = extractCloudTranscript(vtBox, {
    telemetry: { agent_state: 'working', tool_confirmation_pending: true },
    running: true,
  });
  assert.equal(boxSnapWithFlag.pendingPrompt?.optionsPending, false);
  assert.equal(boxSnapWithFlag.pendingPrompt?.options.length, 3);

  // R17a: Earlier `> ` blockquote before `● Bash(...)` with `tool_confirmation_pending: true` NEVER hijacks approval.
  const vtHijack = createVtScreen({ cols: 100, rows: 30 });
  vtHijack.write(
    '\x1b[34;1m> Clean tmp\x1b[m\r\n' +
    '  Here is what I found:\r\n' +
    '  > Always verify backups before deleting.\r\n' +
    '● Bash(rm -rf ./tmp)\r\n',
  );
  const hijackSnap = extractCloudTranscript(vtHijack, {
    telemetry: { agent_state: 'working', tool_confirmation_pending: true },
    running: true,
  });
  assert.equal(hijackSnap.pendingPrompt?.optionsPending, true);
  assert.deepEqual(hijackSnap.pendingPrompt?.options, []);
  assert.ok(hijackSnap.items.some((i) => i.type === 'commandExecution' && i.command === 'rm -rf ./tmp'));
  assert.ok(hijackSnap.items.some((i) => i.type === 'agentMessage' && i.text.includes('Always verify backups')));

  // R17b: OAuth prompt with BubbleTea textinput `> Paste code here` AND `[y/N]` prompt preceded by `> ` quote.
  const vtOauthInput = createVtScreen({ cols: 120, rows: 25 });
  vtOauthInput.write(
    '\x1b[34;1m> Sign in\x1b[m\r\n' +
    '  > Prior quote line\r\n' +
    'Open this URL to sign in: https://accounts.google.com/o/oauth2/auth?client=agy.\r\n' +
    'Then paste the authorization code from the page:\r\n' +
    '> Paste code here\r\n',
  );
  const oauthInputSnap = extractCloudTranscript(vtOauthInput, { telemetry: { agent_state: 'authenticating' }, running: true });
  assert.equal(oauthInputSnap.pendingPrompt?.kind, 'auth');
  assert.equal(oauthInputSnap.pendingPrompt?.expectsTextInput, true);
  assert.equal(oauthInputSnap.pendingPrompt?.authUrl, 'https://accounts.google.com/o/oauth2/auth?client=agy');

  const vtYnAfterQuote = createVtScreen({ cols: 100, rows: 20 });
  vtYnAfterQuote.write(
    '\x1b[34;1m> Remove cache\x1b[m\r\n' +
    '  > Keep logs intact.\r\n' +
    'Delete build cache? [y/N]: \r\n',
  );
  const ynAfterQuoteSnap = extractCloudTranscript(vtYnAfterQuote, { telemetry: { agent_state: 'working' }, running: true });
  assert.equal(ynAfterQuoteSnap.pendingPrompt?.kind, 'approval');
  assert.equal(ynAfterQuoteSnap.pendingPrompt?.expectsYesNo, true);
  assert.equal(ynAfterQuoteSnap.pendingPrompt?.options.length, 2);

  // R50: Standalone `[y/N]` tool approval mentioning an http:// URL is NOT classified as `auth` and has `authUrl: null`;
  // `sanitizeSafeAuthUrl` strips trailing punctuation and rejects userinfo / non-loopback plaintext http://.
  const vtUrlApproval = createVtScreen({ cols: 120, rows: 20 });
  vtUrlApproval.write('Allow access to this URL? http://untrusted.example/x [y/N]: \r\n');
  const urlApprovalSnap = extractCloudTranscript(vtUrlApproval, { telemetry: { agent_state: 'working' }, running: true });
  assert.equal(urlApprovalSnap.pendingPrompt?.kind, 'approval');
  assert.equal(urlApprovalSnap.pendingPrompt?.authUrl, null);
  assert.equal(sanitizeSafeAuthUrl('https://accounts.google.com/auth.'), 'https://accounts.google.com/auth');
  assert.equal(sanitizeSafeAuthUrl('https://accounts.google.com@evil.com/auth'), null);
  assert.equal(sanitizeSafeAuthUrl('http://untrusted.example/auth'), null);
  assert.equal(sanitizeSafeAuthUrl('http://127.0.0.1:8080/callback'), 'http://127.0.0.1:8080/callback');
  assert.equal(sanitizeSafeAuthUrl('http://localhost:3000/oauth'), 'http://localhost:3000/oauth');

  // R20: 0-based questionIndex (`0` for `Question 1 of 3`, `1` for `Question 2 of 3`, `2` for `Question 3 of 3`),
  // multi-select trailing `Submit` row flagged `isSubmitRow`,
  // and domain `question` preserves `"No, keep stateless"` as selectable while marking `"Skip for now"` as terminal deny.
  const vtQ1 = createVtScreen({ cols: 100, rows: 30 });
  vtQ1.write(
    'Question 1 of 3\r\n' +
    'Select linters to enable:\r\n' +
    '  > [x] ESLint\r\n' +
    '    [ ] Prettier\r\n' +
    '    Submit\r\n' +
    '  ↑/↓ / tab · space toggle · enter submit · esc to cancel\r\n',
  );
  const q1Snap = extractCloudTranscript(vtQ1, { telemetry: { agent_state: 'working' }, running: true });
  assert.equal(q1Snap.pendingPrompt?.kind, 'question');
  assert.equal(q1Snap.pendingPrompt?.questionIndex, 0);
  assert.equal(q1Snap.pendingPrompt?.questionCount, 3);
  assert.equal(q1Snap.pendingPrompt?.submitOptionIndex, 2);
  assert.equal(q1Snap.pendingPrompt?.options[2]?.isSubmitRow, true);
  assert.equal(q1Snap.pendingPrompt?.options[0]?.isSubmitRow, undefined);

  const vtDomainQ = createVtScreen({ cols: 100, rows: 25 });
  vtDomainQ.write(
    'Question 2 of 3\r\n' +
    'Should we add a Redis cache layer?\r\n' +
    '  > 1. Yes, add cache\r\n' +
    '    2. No, keep stateless\r\n' +
    '    3. Skip for now\r\n' +
    '  ↑/↓ Navigate · enter Confirm · esc to cancel\r\n',
  );
  const domainQSnap = extractCloudTranscript(vtDomainQ, { telemetry: { agent_state: 'working' }, running: true });
  assert.equal(domainQSnap.pendingPrompt?.kind, 'question');
  assert.equal(domainQSnap.pendingPrompt?.questionIndex, 1);
  assert.equal(domainQSnap.pendingPrompt?.questionCount, 3);
  assert.equal(domainQSnap.pendingPrompt?.denyOptionIndex, 2, 'Only terminal Skip/Cancel should take deny slot, not "No, keep stateless"');

  const vtQ3 = createVtScreen({ cols: 100, rows: 25 });
  vtQ3.write(
    'Question 3 of 3\r\n' +
    'Confirm deployment target?\r\n' +
    '  > 1. Staging\r\n' +
    '    2. Production\r\n' +
    '  ↑/↓ Navigate · enter Confirm · esc to cancel\r\n',
  );
  const q3Snap = extractCloudTranscript(vtQ3, { telemetry: { agent_state: 'working' }, running: true });
  assert.equal(q3Snap.pendingPrompt?.kind, 'question');
  assert.equal(q3Snap.pendingPrompt?.questionIndex, 2);
  assert.equal(q3Snap.pendingPrompt?.questionCount, 3);

  // R22: Thought Process — muted inline code stays in reasoning, `· (ctrl+o to expand)` parses,
  // unstyled expanded thought stops across blank line before 2-space prose, bare `Thought Process` suppressed,
  // and prose `  Thought for a moment...` is NOT misclassified as reasoning.
  const vtThought = createVtScreen({ cols: 120, rows: 45 });
  vtThought.write(
    '\x1b[34;1m> Inspect thoughts\x1b[m\r\n' +
    '\x1b[90m▾ Thought Process\x1b[0m\r\n' +
    '\x1b[90m  Checking \x1b[36mparser.mjs\x1b[90m for edge cases.\x1b[0m\r\n\r\n' +
    '  First visible reply.\r\n' +
    '\x1b[34;1m> Second turn\x1b[m\r\n' +
    '▸ Thought for 3.2s · (ctrl+o to expand)\r\n\r\n' +
    '  Second visible reply.\r\n' +
    '\x1b[34;1m> Third turn\x1b[m\r\n' +
    '▾ Thought Process\r\n' +
    '  Unstyled reasoning step.\r\n\r\n' +
    '  Unstyled assistant reply after blank line.\r\n' +
    '\x1b[34;1m> Fourth turn\x1b[m\r\n' +
    'Thought Process\r\n' +
    '  Thought for a moment about this and decided yes.\r\n',
  );
  const thoughtSnap = extractCloudTranscript(vtThought, { telemetry: { agent_state: 'idle' }, running: true });
  const rItems = thoughtSnap.items.filter((i) => i.type === 'reasoning');
  const aItems = thoughtSnap.items.filter((i) => i.type === 'agentMessage');
  assert.equal(rItems.length, 3);
  assert.match(rItems[0].content[0], /Checking parser\.mjs for edge cases\./);
  assert.equal(rItems[1].durationMs, 3200);
  assert.equal(rItems[1].content[0], 'Thought for 3.2s');
  assert.equal(rItems[2].content[0], 'Unstyled reasoning step.');
  assert.deepEqual(
    aItems.map((i) => i.text),
    [
      'First visible reply.',
      'Second visible reply.',
      'Unstyled assistant reply after blank line.',
      'Thought for a moment about this and decided yes.',
    ],
  );

  // R23: Write unified diff (`--- /dev/null`) and created file containing "Updated" emit `fileChange` `add`;
  // line-numbered diffs preserve relative leading indentation on context lines.
  const vtDiff = createVtScreen({ cols: 120, rows: 45 });
  vtDiff.write(
    '\x1b[34;1m> Write files\x1b[m\r\n' +
    '● Write(src/new-file.js)\r\n' +
    '  ⎿  --- /dev/null\r\n' +
    '     +++ b/src/new-file.js\r\n' +
    '     @@ -0,0 +1,2 @@\r\n' +
    '     +export const a = 1;\r\n' +
    '     +export const b = 2;\r\n' +
    '● Write(CHANGELOG.md)\r\n' +
    '  ⎿  # Changelog\r\n' +
    '     Updated dependencies to v2.\r\n' +
    '     Added release notes.\r\n' +
    '● Edit(src/check.js)\r\n' +
    '  ⎿  10       if (ok) {\r\n' +
    '     11 -       return 1;\r\n' +
    '     11 +       return 2;\r\n' +
    '     12       }\r\n',
  );
  const diffSnap = extractCloudTranscript(vtDiff, { telemetry: { agent_state: 'idle' }, running: true });
  const newFileItem = diffSnap.items.find((i) => i.type === 'fileChange' && i.changes[0].path === 'src/new-file.js');
  assert.equal(newFileItem?.changes[0]?.kind?.type, 'add');
  const changelogItem = diffSnap.items.find((i) => i.type === 'fileChange' && i.changes[0].path === 'CHANGELOG.md');
  assert.equal(changelogItem?.changes[0]?.kind?.type, 'add');
  const checkEdit = diffSnap.items.find((i) => i.type === 'fileChange' && i.changes[0].path === 'src/check.js');
  assert.ok(checkEdit);
  const diffLines = checkEdit.changes[0].diff.split('\n');
  assert.equal(diffLines[1], '     if (ok) {', 'Context line must keep its 4-space indentation');
  assert.equal(diffLines[2], '-      return 1;');
  assert.equal(diffLines[3], '+      return 2;');
  assert.equal(diffLines[4], '     }');

  // R24: Nested dash lists with inline code stay prose (no code fence), `⚠`/spinner in Bash output stays inside tool,
  // and `/btw` + `Rate Limit` panels with footer hints / internal dividers parse cleanly.
  const vtR24 = createVtScreen({ cols: 120, rows: 50 });
  vtR24.write(
    '\x1b[34;1m> Run checks\x1b[m\r\n' +
    '● Bash(npm test)\r\n' +
    '  ⎿  Running suite...\r\n' +
    '     ⚠ Deprecated API used in foo.js\r\n' +
    '     ⠋ Running integration checks\r\n' +
    '     All 12 tests passed\r\n' +
    '  Steps:\r\n' +
    '    - Run \x1b[36mnpm test\x1b[0m now\r\n' +
    '    • Then inspect \x1b[36mcoverage\x1b[0m report\r\n' +
    '╭─ /btw ─────────────────────────╮\r\n' +
    '│ First note                     │\r\n' +
    '├────────────────────────────────┤\r\n' +
    '│ Second note                    │\r\n' +
    '╰─────── esc to dismiss ─────────╯\r\n' +
    '╭─ Rate Limit ───────────────────╮\r\n' +
    '│ 429 Too Many Requests          │\r\n' +
    '╰─────── esc to dismiss ─────────╯\r\n',
  );
  const r24Snap = extractCloudTranscript(vtR24, { telemetry: { agent_state: 'idle' }, sessionId: 'r24', running: true });
  const bashR24 = r24Snap.items.find((i) => i.type === 'commandExecution');
  assert.match(bashR24?.aggregatedOutput || '', /⚠ Deprecated API used in foo\.js/);
  assert.match(bashR24?.aggregatedOutput || '', /All 12 tests passed/);
  const proseR24 = r24Snap.items.filter((i) => i.type === 'agentMessage').map((i) => i.text).join('\n');
  assert.doesNotMatch(proseR24, /```/, 'Nested list with inline code must never open a code fence');
  assert.match(proseR24, /- Run `npm test` now/);
  assert.match(proseR24, /- Then inspect `coverage` report/);
  assert.doesNotMatch(proseR24, /[╭╮╰╯├┤│]/, 'Panel footers/dividers must not leak into prose');
  assert.equal(r24Snap.asides.length, 1);
  assert.match(r24Snap.asides[0].text, /First note\nSecond note/);
  assert.equal(r24Snap.turnErrors['r24:turn-1']?.status, 429);

  // R25: Split-chunk CSI 2J during SIGWINCH redraw does NOT permanently latch clear boundary.
  const vtSplit = createVtScreen({ cols: 80, rows: 10 });
  vtSplit.write('\x1b[34;1m> Turn 1\x1b[m\r\n  Reply 1.\r\n');
  for (let n = 0; n < 12; n++) vtSplit.write(`  pad ${n}\r\n`);
  vtSplit.write('\x1b[34;1m> Turn 2\x1b[m\r\n  Reply 2.\r\n');
  // Chunk 1: bare CSI 2J + CSI H arrives and snapshot runs before repaint chunk 2.
  vtSplit.write('\x1b[2J\x1b[H');
  const midSplitSnap = extractCloudTranscript(vtSplit, { telemetry: { agent_state: 'idle' }, running: true });
  assert.equal(midSplitSnap.resetKey, null, 'Mid-split bare CSI 2J must not emit a latching resetKey');
  // Chunk 2: SIGWINCH repaints Turn 2 (which already existed before CSI 2J).
  vtSplit.write('\x1b[34;1m> Turn 2\x1b[m\r\n  Reply 2.\r\n');
  const afterSplitSnap = extractCloudTranscript(vtSplit, { telemetry: { agent_state: 'idle' }, running: true });
  assert.deepEqual(
    afterSplitSnap.items.filter((i) => i.type === 'userMessage').map((i) => i.content[0].text),
    ['Turn 1', 'Turn 2'],
    'Turn 1 must NOT be permanently erased by split-chunk SIGWINCH CSI 2J redraw',
  );
  assert.equal(afterSplitSnap.resetKey, null);

  // R27: When tool rows already exist (`items.length > 0`), parser does NOT synthesize `Running tool…` / `Reviewing…`.
  const vtToolStatus = createVtScreen({ cols: 100, rows: 20 });
  vtToolStatus.write('\x1b[34;1m> Run tool\x1b[m\r\n⠋ Bash(npm test)\r\n');
  const snapWithTool = extractCloudTranscript(vtToolStatus, { telemetry: { agent_state: 'tool_use' }, running: true });
  assert.equal(snapWithTool.liveStatusText, 'Working…');
  const vtEmptyTool = createVtScreen({ cols: 100, rows: 20 });
  const snapEmptyTool = extractCloudTranscript(vtEmptyTool, { telemetry: { agent_state: 'tool_use' }, running: true });
  assert.equal(snapEmptyTool.liveStatusText, 'Running tool…');
});

test('Phase 4 service, model, quit-resume, desktop-settings & main.cjs repairs (R01, R03-R07, R12-R13, R18, R20, R30, R36, R42, R51-R55)', async (context) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-phase4-svc-'));
  context.after(() => fs.rm(dir, { recursive: true, force: true }));
  const stateFile = path.join(dir, 'antigravity-cloud-sessions.json');

  // R52: buildAntigravityRemoteArgs rejects oversized (>256 chars) or control-char models.
  assert.deepEqual(buildAntigravityRemoteArgs({ model: 'a'.repeat(300) }), ['--remote-agent']);
  assert.deepEqual(buildAntigravityRemoteArgs({ model: 'gemini-4\x07-neon' }), ['--remote-agent']);
  assert.deepEqual(buildAntigravityRemoteArgs({ permission: 'ask' }), ['--remote-agent']);

  // R13 & R52: Seed 20 persisted exited sessions (> MAX_SESSIONS = 16) on disk, verify startSession loops eviction
  // and emits `session-closed` for each evicted session without throwing "Too many cloud sessions are open".
  const seededSessions = Array.from({ length: 20 }, (_, i) => ({
    id: `agy-cloud-${String(i + 1).padStart(16, '0')}`,
    title: `Old Session ${i + 1}`,
    environmentId: ANTIGRAVITY_CLOUD_DEFAULT_ID,
    environmentName: 'Antigravity Cloud',
    createdAt: 1_700_000_000_000 + i * 1000,
    lastActivityAt: 1_700_000_000_000 + i * 1000,
  }));
  await fs.writeFile(stateFile, JSON.stringify({ version: PERSISTED_CLOUD_SESSIONS_VERSION, sessions: seededSessions }), 'utf8');

  const { module: fakePty, spawned } = makeFakePty();
  const lifecycleEvents = [];
  const ipcEvents = [];
  let failResolveEnv = false;
  const loginChildren = [];
  let execCalls = 0;
  const dynamicEnv = { PATH: '/usr/bin', HOME: os.homedir() };
  Object.defineProperty(dynamicEnv, 'FAIL_TRIGGER', {
    enumerable: true,
    get() {
      if (failResolveEnv) throw new Error('env resolve failed');
      return 'ok';
    },
  });

  const svc = createAntigravityCloudService({
    findBinary: () => '/mock/agy',
    shellProxy: async () => ({}),
    baseEnv: dynamicEnv,
    loadPty: () => ({ module: fakePty }),
    stateFile,
    enableBridge: false,
    onLifecycle: (ev) => lifecycleEvents.push(ev),
    execFileImpl: (_file, args, _opts, cb) => {
      execCalls += 1;
      if (args[0] === '--version') return cb(null, '1.6.2\n', '');
      if (args[0] === 'login') return cb(Object.assign(new Error('raw cli crash stderr'), { code: 2 }), '', 'FATAL: raw English stderr');
      if (args[0] === 'usage') return cb(Object.assign(new Error('raw usage crash'), { code: 2 }), '', 'FATAL: raw usage stderr');
      cb(null, '', '');
    },
    spawnImpl: (_bin, args) => {
      if (args[0] === 'login') {
        const child = new EventEmitter();
        child.pid = 999999; // non-existent PID
        child.kills = [];
        child.kill = (sig) => { child.kills.push(sig); };
        loginChildren.push(child);
        return child;
      }
      throw new Error('unexpected spawn');
    },
  });
  context.after(async () => { await svc.dispose(); });

  let ipcHandler = null;
  svc.install({
    handle(ch, fn) { if (ch === 'antigravity-cloud:call') ipcHandler = fn; },
    on() {},
  });
  await ipcHandler({ sender: { isDestroyed: () => false, send(_ch, ev) { ipcEvents.push(ev); }, once() {} } }, 'list');

  assert.equal(svc.loadPersisted(), 20);
  // Start a new session with invalid IPC fields (R52) — must evict 5 oldest exited sessions (20 -> 15 + 1 = 16).
  const startedWithBadFields = await svc.start({
    conversationId: 'not-a-uuid',
    model: '--dangerously-evil',
    effort: 'bogus',
    permission: 'plan',
    repos: [{ key: 'acme/api', branch: 'main' }],
  });
  const sid1 = startedWithBadFields.session.id;
  assert.equal(svc.list().sessions.length, 16);
  const evictedCloses = lifecycleEvents.filter((e) => e.kind === 'session-closed');
  assert.equal(evictedCloses.length, 5, 'Every evicted exited session must emit session-closed to clean up metadata/quitResume');
  assert.equal(startedWithBadFields.session.conversationId, null);
  // R30 & R36: sessionInfo exposes `isCloud: true` and normalized `permission`, and `parseCloudRepoInfo` works directly on raw sessionInfo!
  assert.equal(startedWithBadFields.session.isCloud, true);
  assert.equal(startedWithBadFields.session.permission, 'plan');
  assert.deepEqual(parseCloudRepoInfo(startedWithBadFields.session), { owner: 'acme', name: 'api', branch: 'main' });

  // R52: dismissNotice caps stored length at 1024 chars, and savePersistedState leaves zero orphan `.tmp.*` files.
  await svc.dismissNotice({ id: sid1, notice: 'x'.repeat(3000) });
  const filesInDir = await fs.readdir(dir);
  assert.equal(filesInDir.some((f) => f.includes('.tmp.')), false, 'savePersistedState must not leave temp files behind');

  // R06: Prompt-less start (`sid1` had no prompt!) must NOT emit `turn-started` or `turn-completed` when connecting and becoming idle,
  // and `activeTurnCount()` / `isWorking()` must be 0 / false during prompt-less `initializing` handshake!
  assert.equal(svc.activeTurnCount(), 0, 'Prompt-less initializing Cloud session must not count as active turn');
  assert.equal(svc.isWorking(sid1), false);
  assert.equal(lifecycleEvents.some((e) => e.id === sid1 && e.kind === 'turn-started'), false);
  const proc1 = spawned[0];
  proc1.emitData('─'.repeat(60) + '\r\n> \r\n' + '─'.repeat(60) + '\r\n');
  svc.ingestTelemetryForTest(sid1, { agent_state: 'idle' });
  svc.snapshot({ id: sid1 });
  assert.equal(lifecycleEvents.some((e) => e.id === sid1 && e.kind === 'turn-completed'), false, 'Prompt-less handshake settling to idle must not emit spurious turn-completed');

  // R53: status() and usage() keep canonical translatable error copy and place raw stderr in `errorDetail`.
  const stErr = await svc.status({ force: true });
  assert.equal(stErr.error, 'Couldn’t check Antigravity sign-in status.');
  assert.match(stErr.errorDetail || '', /FATAL: raw English stderr/);
  const usErr = await svc.usage({ force: true });
  assert.equal(usErr.error, 'Couldn’t read Antigravity usage.');
  assert.match(usErr.errorDetail || '', /FATAL: raw usage stderr/);

  // R12: `respondPrompt` with `followUpText` keeps `respondInFlight === true` while `respondTextTimer` is still pending,
  // even when TUI transitions off the option screen after the 35ms `\r`!
  proc1.writes.length = 0;
  proc1.emitData(
    'Which framework?\r\n' +
    '  > 1. React\r\n' +
    '    2. Write-in...\r\n' +
    '  ↑/↓ Navigate · enter Confirm · esc to cancel\r\n',
  );
  svc.ingestTelemetryForTest(sid1, { agent_state: 'working' });
  svc.snapshot({ id: sid1 });
  assert.deepEqual(svc.respond({ id: sid1, optionIndex: 1, text: 'Svelte' }), { ok: true });
  // Wait 50ms so 35ms `\r` fired and armed 80ms `respondTextTimer`, then transition screen off the option list!
  await new Promise((r) => setTimeout(r, 50));
  proc1.emitData('\x1b[2J\x1b[HType your custom answer:\r\n');
  const midTextSnap = svc.snapshot({ id: sid1 }).snapshot;
  assert.equal(midTextSnap.pendingPrompt, null, 'plain write-in field, not a replacement question');
  assert.equal(midTextSnap.respondBusy, true, 'respondInFlight must stay held while respondTextTimer is pending');
  // A distinct respondPrompt during respondTextTimer must be rejected (`ok: false, deduped: false`), not interleave keystrokes!
  assert.equal(svc.respond({ id: sid1, optionIndex: 0 }).ok, false);
  await new Promise((r) => setTimeout(r, 180));
  assert.deepEqual(proc1.writes, ['\x1b[B', '\r', '\x1b[200~Svelte\x1b[201~', '\r']);

  // R18 & R20: Rapid multi-select toggles + Submit within 400ms (before PTY echoes `[x]`) queue sequentially
  // and navigate to explicit trailing `Submit` row before sending `\r`, AND keep post-submit hold across
  // delayed prior-toggle `[x]` echoes until `promptReplaced`!
  proc1.writes.length = 0;
  proc1.emitData(
    '\x1b[2J\x1b[HQuestion 1 of 2\r\n' +
    'Pick tools:\r\n' +
    '  > [ ] Lint\r\n' +
    '    [ ] Format\r\n' +
    '    Submit\r\n' +
    '  ↑/↓ / tab · space toggle · enter submit · esc to cancel\r\n',
  );
  // Clear prior respond hold via fresh prompt snapshot after timers finished.
  svc.snapshot({ id: sid1 });
  assert.deepEqual(svc.respond({ id: sid1, toggleIndex: 0 }), { ok: true });
  assert.deepEqual(svc.respond({ id: sid1, toggleIndex: 1 }), { ok: true });
  assert.deepEqual(svc.respond({ id: sid1, submitMultiSelect: true }), { ok: true });
  // Duplicate submit while queued deduplicates cleanly rather than failing with busy:true.
  assert.deepEqual(svc.respond({ id: sid1, submitMultiSelect: true }), { ok: true, deduped: true });
  await new Promise((r) => setTimeout(r, 240));
  // Cursor started at 0: toggle 0 -> ' ', move down 1 ('\x1b[B') -> ' ', move down 1 to Submit ('\x1b[B') -> '\r'!
  assert.deepEqual(proc1.writes, [' ', '\x1b[B', ' ', '\x1b[B', '\r']);

  // Delayed `[x]` checkbox echo from an earlier toggle on the SAME prompt must NOT clear respondInFlight after submit!
  proc1.emitData(
    '\x1b[2J\x1b[HQuestion 1 of 2\r\n' +
    'Pick tools:\r\n' +
    '  > [x] Lint\r\n' +
    '    [ ] Format\r\n' +
    '    Submit\r\n' +
    '  ↑/↓ / tab · space toggle · enter submit · esc to cancel\r\n',
  );
  assert.equal(svc.snapshot({ id: sid1 }).snapshot.respondBusy, true, 'post-submit hold must survive prior toggle [x] echo until promptReplaced');

  // Once the prompt transitions to Question 2 of 2 (`promptReplaced`), the post-submit hold releases immediately.
  proc1.writes.length = 0;
  proc1.emitData(
    '\x1b[2J\x1b[HQuestion 2 of 2\r\n' +
    'Pick checks:\r\n' +
    '  > [ ] Unit\r\n' +
    '    [ ] Integration\r\n' +
    '    Submit\r\n' +
    '  ↑/↓ / tab · space toggle · enter submit · esc to cancel\r\n',
  );
  assert.equal(svc.snapshot({ id: sid1 }).snapshot.respondBusy, false, 'promptReplaced must clear post-submit hold');

  // Defensive backend guard: sending explicit Submit row `{ optionIndex: 2, cancel: false }` within the 400ms
  // toggle hold (both while toggle timer is pending AND after toggle timer fires before echo) queues/executes as submit!
  assert.deepEqual(svc.respond({ id: sid1, toggleIndex: 0 }), { ok: true });
  await new Promise((r) => setTimeout(r, 50)); // past 35ms toggle timer, still inside 400ms PROMPT_TOGGLE_HOLD_MS
  assert.deepEqual(svc.respond({ id: sid1, optionIndex: 2, cancel: false }), { ok: true });
  await new Promise((r) => setTimeout(r, 120));
  assert.deepEqual(proc1.writes, [' ', '\x1b[B\x1b[B', '\r']);
  // Delayed `[x]` echo on Question 2 must still keep post-submit hold armed until prompt clears.
  proc1.emitData(
    '\x1b[2J\x1b[HQuestion 2 of 2\r\n' +
    'Pick checks:\r\n' +
    '  > [x] Unit\r\n' +
    '    [ ] Integration\r\n' +
    '    Submit\r\n' +
    '  ↑/↓ / tab · space toggle · enter submit · esc to cancel\r\n',
  );
  assert.equal(svc.snapshot({ id: sid1 }).snapshot.respondBusy, true);
  proc1.emitData('\x1b[2J\x1b[H  Applying selections...\r\n');
  assert.equal(svc.snapshot({ id: sid1 }).snapshot.respondBusy, false);

  // R07 & R05: Restarting a working session emits `turn-completed` (interrupted), resets `lifecycleState` (allowing
  // fresh `turn-started` with `isAutoResume: true` and matching `prompt-pending`), AND pre-spawn rejection transitions to `exited`.
  lifecycleEvents.length = 0;
  await svc.restart({ id: sid1, prompt: 'Continue task', isAutoResume: true });
  assert.ok(lifecycleEvents.some((e) => e.id === sid1 && e.kind === 'turn-completed' && e.status === 'interrupted'));
  assert.ok(lifecycleEvents.some((e) => e.id === sid1 && e.kind === 'turn-started' && e.isAutoResume === true));

  // Verify pre-spawn rejection in restartSession does not strand `status = "running"` with `proc = null`.
  failResolveEnv = true;
  await assert.rejects(() => svc.restart({ id: sid1, fresh: true }), /env resolve failed/);
  failResolveEnv = false;
  const afterFailInfo = svc.list().sessions.find((s) => s.id === sid1);
  assert.equal(afterFailInfo?.status, 'exited');

  // R53 item 4: `/usr/bin/script` fallback keeps user-facing `session.error === null` and places raw node-pty error in `errorDetail`.
  if (process.platform !== 'win32') {
    const fakeScriptChild = Object.assign(new EventEmitter(), {
      pid: 999998,
      stdin: Object.assign(new EventEmitter(), { write() {} }),
      stdout: Object.assign(new EventEmitter(), { setEncoding() {} }),
      stderr: Object.assign(new EventEmitter(), { setEncoding() {} }),
      stdio: [null, null, null, new EventEmitter()],
      kill() {},
    });
    const scriptSvc = createAntigravityCloudService({
      findBinary: () => '/mock/agy',
      shellProxy: async () => ({}),
      baseEnv: { PATH: '/usr/bin', HOME: os.homedir() },
      loadPty: () => ({ error: 'Cannot find module node-pty' }),
      spawnImpl: () => fakeScriptChild,
      enableBridge: false,
    });
    const scriptStarted = await scriptSvc.start({});
    assert.equal(scriptStarted.session.backend, 'script');
    assert.equal(scriptStarted.session.error, null, 'Working script fallback must not leak raw node-pty load error into session.error');
    assert.match(scriptStarted.session.errorDetail || '', /Cannot find module node-pty/);
    fakeScriptChild.emit('exit', 0, null);
    await scriptSvc.dispose();
  }

  // R04 & R51: `login()` started before `closeAll({ persist: true })` is terminated with suppressed status broadcast,
  // and `closeAll({ persist: true })` includes `persisted: true` on `removed` broadcast!
  await svc.login();
  assert.equal(loginChildren.length, 1);
  ipcEvents.length = 0;
  svc.closeAll({ persist: true });
  assert.ok(loginChildren[0].kills.includes('SIGTERM'), 'closeAll() must terminate active loginProc');
  const removedEvent = ipcEvents.find((e) => e.kind === 'removed' && e.id === sid1);
  assert.equal(removedEvent?.persisted, true, 'closeAll({ persist: true }) must broadcast persisted: true on removed');
  loginChildren[0].emit('exit', 0, null);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(ipcEvents.some((e) => e.kind === 'status'), false, 'Stopped loginProc after closeAll must not broadcast stale status');

  // R51: Post-dispose guards on status() and usage() prevent spawning new child processes during shutdown.
  const callsBeforeDispose = execCalls;
  await svc.dispose();
  const stAfterDispose = await svc.status({ force: true });
  const usAfterDispose = await svc.usage({ force: true });
  assert.equal(stAfterDispose.available, false);
  assert.equal(usAfterDispose.ok, false);
  assert.equal(execCalls, callsBeforeDispose, 'status()/usage() must not spawn agy after dispose()');

  // R03 & R05: quit-resume `endLiveTurn` clears killed Cloud turn on core switch without wiping `pending`/`resumeHistory`,
  // `isLiveTurnRunning` prevents freezing dead/exited turns, and `isLiveAutoResume` preserves crash-loop counter!
  const qrFile = path.join(dir, 'quit-resume.json');
  let clock = 1_700_000_000_000;
  let cloudWorking = true;
  const qr1 = createQuitResume({
    stateFile: qrFile,
    now: () => clock,
    getKnownSessionIds: () => ['cloud:agy-cloud-111122223333'],
    isSessionActive: () => true,
    isLiveTurnRunning: () => cloudWorking,
  });
  qr1.recordTurnStart('cloud:agy-cloud-111122223333', { codeDesktop: { conversationId: null } }, { coreId: 'antigravity-cloud', independentConnection: true });
  assert.deepEqual(qr1.liveIds(), ['cloud:agy-cloud-111122223333']);
  // Simulate core switch calling endLiveTurn:
  assert.equal(qr1.endLiveTurn('cloud:agy-cloud-111122223333'), true);
  assert.deepEqual(qr1.liveIds(), []);
  // Also test defense-in-depth `isLiveTurnRunning === false` during freezeForQuit:
  qr1.recordTurnStart('cloud:agy-cloud-111122223333', { codeDesktop: { conversationId: null } }, { coreId: 'antigravity-cloud', independentConnection: true });
  cloudWorking = false;
  qr1.freezeForQuit();
  qr1.dispose();
  const qrCheck = createQuitResume({ stateFile: qrFile, now: () => clock + 1000, getKnownSessionIds: () => ['cloud:agy-cloud-111122223333'] });
  qrCheck.load();
  assert.deepEqual(qrCheck.pendingIds(), [], 'Exited/non-working Cloud turn must not freeze into quit-resume.json');
  qrCheck.dispose();

  // R05 crash-loop breaker with Cloud auto-resume preserving resumeHistory across `turn-started`:
  const qrLoopFile = path.join(dir, 'quit-resume-loop.json');
  const qrInit = createQuitResume({ stateFile: qrLoopFile, now: () => clock, getKnownSessionIds: () => ['cloud:loop-1'], isSessionActive: () => true });
  qrInit.recordTurnStart('cloud:loop-1', { codeDesktop: { conversationId: null } }, { coreId: 'antigravity-cloud', independentConnection: true });
  qrInit.freezeForQuit();
  qrInit.dispose();

  let resumedTimes = 0;
  for (let round = 0; round < 5; round++) {
    clock += 1000;
    const qrRound = createQuitResume({ stateFile: qrLoopFile, now: () => clock, getKnownSessionIds: () => ['cloud:loop-1'], isSessionActive: () => true });
    qrRound.load();
    const pass = await qrRound.runLaunchPass({
      coreId: 'antigravity-cloud',
      resumeSession: async (id) => {
        resumedTimes += 1;
        qrRound.recordTurnStart(id, { codeDesktop: { conversationId: null } }, { coreId: 'antigravity-cloud', isAutoResume: true, independentConnection: true });
        assert.equal(qrRound.isLiveAutoResume(id), true);
        // Simulate onLifecycle `turn-started` checking `isLiveAutoResume`:
        const isAuto = qrRound.isLiveAutoResume(id);
        qrRound.recordTurnStart(id, { codeDesktop: { conversationId: null } }, { coreId: 'antigravity-cloud', isAutoResume: isAuto, independentConnection: true });
        qrRound.observe({ method: 'turn/started', params: { threadId: id, turn: { id: `t-${round}` } } });
        return { resumed: true };
      },
    });
    if (pass.resumed.length) {
      clock += 1000;
      qrRound.freezeForQuit();
    }
    qrRound.dispose();
  }
  assert.equal(resumedTimes, 3, 'Cloud auto-resume crash-loop breaker must stop after MAX_RAPID_RESUMES (3)');

  // R54: desktop-settings.cjs `notifyCloud` localizes default `'Antigravity Cloud'` fallback in zh-CN.
  const shown = [];
  class ZhFakeNotification extends EventEmitter {
    constructor(opts) { super(); this.opts = opts; }
    show() { shown.push(this.opts); }
    close() {}
    static isSupported() { return true; }
  }
  setLocale('zh-CN');
  try {
    const ds = createDesktopSettings({
      app: { dock: { setBadge() {}, bounce() {} }, getLoginItemSettings: () => ({ openAtLogin: false }) },
      powerSaveBlocker: { start: () => 1, stop() {} },
      powerMonitor: Object.assign(new EventEmitter(), { isOnBatteryPower: () => false, getCurrentThermalState: () => 'nominal' }),
      Notification: ZhFakeNotification,
      getConfig: () => ({ threadIds: [], sessionMetadata: {}, threadMetadata: {} }),
      getClient: () => null,
      sessionOperations: { isActive: () => false },
      save: () => {},
      emit: () => {},
      getWindow: () => ({ isFocused: () => false, show() {}, focus() {}, on() {}, removeListener() {} }),
      gitStatus: async () => ({ isRepo: false }),
      isViewingSession: () => false,
      isAppFocused: () => false,
    });
    ds.notifyCloud('complete', { id: 'cloud:agy-cloud-111122223333', title: '', subtitle: 'Antigravity Cloud' });
    assert.equal(shown[0]?.title, 'Antigravity 云端');
    assert.equal(shown[0]?.subtitle, undefined, 'Subtitle matching localized title must be deduplicated');
    ds.dispose();
  } finally {
    setLocale('en-US');
  }

  // R01, R03, R05, R42, R51, R55: main.cjs critical wiring verification.
  const mainSrc = await fs.readFile(path.join(ROOT, 'electron/main.cjs'), 'utf8');
  assert.match(mainSrc, /catch \(error\) \{\s*const senderWin =[\s\S]{0,600}connected: false,[\s\S]{0,600}windowLayout: windowRegistry\.launchLayoutOf/, 'R01: offline init must return windowLayout');
  assert.match(mainSrc, /if \(ev\.persisted === true\) \{[\s\S]{0,300}quitResume\?\.endLiveTurn\?\.\(ev\.cloudKey\)/, 'R03: persisted session-closed must clear live turn');
  assert.match(mainSrc, /async function autoResumeCloudSession[\s\S]{0,1200}isAutoResume: true, independentConnection: true[\s\S]{0,400}antigravityCloudService\.restart\([\s\S]{0,200}isAutoResume: true/, 'R05: autoResumeCloudSession must record isAutoResume before restart');
  const autoResumeCodeBody = mainSrc.slice(
    mainSrc.indexOf('async function autoResumeCodeSession'),
    mainSrc.indexOf('async function autoResumeCoworkSession'),
  );
  for (const snippet of [
    'applyProjectContext(config, "thread/resume"',
    'applyChatContext(config, "thread/resume"',
    'modelSettings.decorate("thread/resume"',
    'decorateAgentTools("thread/resume"',
    'decorateCoworkResume(resumeParams',
    'instructionsService.decorate("thread/resume"',
    'keepCoworkResume(resumeParams',
    'enforceChatReadOnly("thread/resume"',
    'clampCoworkRequest("turn/start"',
    'decorateCoworkTurn(next',
    'enforceChatReadOnly("turn/start"',
  ]) {
    assert.ok(autoResumeCodeBody.includes(snippet), `R42: autoResumeCodeSession missing ${snippet}`);
  }
  assert.match(mainSrc, /async function autoResumeCoworkSession[\s\S]{0,400}vmRequestRefusal\("turn\/start", COWORK\)/, 'R42: autoResumeCoworkSession must guard vmRequestRefusal');
  assert.match(mainSrc, /const cloudStopped = Promise\.resolve\(antigravityCloudService\?\.dispose\(\)\)\.catch\(\(\) => \{\}\);[\s\S]{0,1600}await cloudStopped;/, 'R51: shutdown must await antigravityCloudService.dispose()');
  assert.match(mainSrc, /await ensureLidSleepSudoPermission\(\);[\s\S]{0,350}if \(!isKnownCloudSessionId\(p\.id\)\) throw new Error\("Unknown session\."\);/, 'R55: sidebar-state must re-check session existence after sudo prompt');
});

test('Round 2 regression: multi-select & radio prompts stay intact when cursor lands on > Submit / > Write-in / > Cancel (unboxed, boxed, and service E2E)', async () => {
  // 1. Unboxed checkbox group with cursor on > Submit
  const vtSubmit = createVtScreen({ cols: 100, rows: 30 });
  vtSubmit.write(
    'Question 1 of 2\r\n' +
    'Pick checks to run:\r\n' +
    '    [x] Lint\r\n' +
    '    [ ] Typecheck\r\n' +
    '  > Submit\r\n' +
    '    Cancel\r\n' +
    '  ↑/↓ / tab · space toggle · enter submit · esc to cancel\r\n',
  );
  const snapSubmit = extractCloudTranscript(vtSubmit, { telemetry: { agent_state: 'working' }, running: true });
  assert.equal(snapSubmit.pendingPrompt?.kind, 'question');
  assert.equal(snapSubmit.pendingPrompt?.multiSelect, true);
  assert.equal(snapSubmit.pendingPrompt?.selectedIndex, 2);
  assert.equal(snapSubmit.pendingPrompt?.submitOptionIndex, 2);
  assert.equal(snapSubmit.pendingPrompt?.options.length, 4);
  assert.equal(snapSubmit.pendingPrompt?.options[0]?.checked, true);
  assert.equal(snapSubmit.pendingPrompt?.options[1]?.checked, false);
  assert.equal(snapSubmit.pendingPrompt?.options[2]?.isSubmitRow, true);
  assert.equal(snapSubmit.items.filter((i) => i.type === 'agentMessage').length, 0);

  // 2. Boxed checkbox group with cursor on > Cancel below Submit & Write-in...
  const vtBoxCancel = createVtScreen({ cols: 100, rows: 30 });
  vtBoxCancel.write(
    '╭─ Select features ────────────────────────╮\r\n' +
    '│   [x] Dark mode                          │\r\n' +
    '│   [ ] Compact density                    │\r\n' +
    '│   Write-in...                            │\r\n' +
    '│   Submit                                 │\r\n' +
    '│ > Cancel                                 │\r\n' +
    '│ ↑/↓ · space toggle · enter · esc         │\r\n' +
    '╰──────────────────────────────────────────╯\r\n',
  );
  const snapBoxCancel = extractCloudTranscript(vtBoxCancel, { telemetry: { agent_state: 'working' }, running: true });
  assert.equal(snapBoxCancel.pendingPrompt?.multiSelect, true);
  assert.equal(snapBoxCancel.pendingPrompt?.options.length, 5);
  assert.equal(snapBoxCancel.pendingPrompt?.selectedIndex, 4);
  assert.equal(snapBoxCancel.pendingPrompt?.submitOptionIndex, 3);
  assert.equal(snapBoxCancel.pendingPrompt?.writeInOptionIndex, 2);
  assert.equal(snapBoxCancel.pendingPrompt?.options[0]?.label, 'Dark mode');
  assert.equal(snapBoxCancel.items.filter((i) => i.type === 'agentMessage').length, 0);

  // 3. Radio group with cursor on > Write-in...
  const vtRadioWriteIn = createVtScreen({ cols: 100, rows: 30 });
  vtRadioWriteIn.write(
    'Choose target environment:\r\n' +
    '    ○ Staging\r\n' +
    '    ○ Production\r\n' +
    '  > Write-in...\r\n' +
    '    Cancel\r\n' +
    '  ↑/↓ Navigate · enter Confirm · esc to cancel\r\n',
  );
  const snapRadio = extractCloudTranscript(vtRadioWriteIn, { telemetry: { agent_state: 'working' }, running: true });
  assert.equal(snapRadio.pendingPrompt?.multiSelect, false);
  assert.equal(snapRadio.pendingPrompt?.options.length, 4);
  assert.equal(snapRadio.pendingPrompt?.selectedIndex, 2);
  assert.equal(snapRadio.pendingPrompt?.writeInOptionIndex, 2);
  assert.equal(snapRadio.items.filter((i) => i.type === 'agentMessage').length, 0);

  // 4. Service E2E: moving PTY cursor onto > Submit during submitMultiSelect keeps pendingPrompt intact
  //    (never drops to null or leaks prompt rows into agentMessage before '\r' lands).
  let fakeProc = null;
  const writes = [];
  const ptyMod = {
    allowSigkill: false,
    spawn() {
      const dataListeners = [];
      const exitListeners = [];
      fakeProc = {
        pid: 424242,
        write(d) {
          writes.push(d);
          if (d === '\x1b[B\x1b[B') {
            // Simulate BubbleTea redrawing cursor on > Submit before '\r' arrives.
            const redraw =
              '\x1b[2J\x1b[H' +
              'Question 1 of 1\r\n' +
              'Select packages:\r\n' +
              '    [x] core\r\n' +
              '    [ ] ui\r\n' +
              '  > Submit\r\n' +
              '  ↑/↓ · space toggle · enter submit · esc to cancel\r\n';
            for (const fn of dataListeners) fn(redraw);
          }
        },
        resize() {},
        kill() { for (const fn of exitListeners) fn({ exitCode: 0, signal: null }); },
        onData(fn) { dataListeners.push(fn); },
        onExit(fn) { exitListeners.push(fn); },
        emitData(d) { for (const fn of dataListeners) fn(d); },
      };
      return fakeProc;
    },
  };
  const svc = createAntigravityCloudService({
    findBinary: () => '/usr/local/bin/agy',
    loadPty: () => ({ module: ptyMod }),
    enableBridge: false,
  });
  try {
    const started = await svc.start({ prompt: 'Run multi-select' });
    const id = started.session.id;
    fakeProc.emitData(
      'Question 1 of 1\r\n' +
      'Select packages:\r\n' +
      '  > [x] core\r\n' +
      '    [ ] ui\r\n' +
      '    Submit\r\n' +
      '  ↑/↓ · space toggle · enter submit · esc to cancel\r\n',
    );
    const beforeSnap = svc.snapshot({ id }).snapshot;
    assert.equal(beforeSnap.pendingPrompt?.multiSelect, true);
    assert.equal(beforeSnap.pendingPrompt?.selectedIndex, 0);
    assert.equal(beforeSnap.pendingPrompt?.submitOptionIndex, 2);

    const res = svc.respond({ id, submitMultiSelect: true });
    assert.equal(res.ok, true);
    // Immediately after '\x1b[B\x1b[B' redraw puts cursor on > Submit (before 35ms '\r' fires):
    const midSnap = svc.snapshot({ id }).snapshot;
    assert.equal(midSnap.pendingPrompt?.multiSelect, true, 'pendingPrompt must remain multiSelect when cursor moves onto > Submit');
    assert.equal(midSnap.pendingPrompt?.selectedIndex, 2);
    assert.equal(midSnap.pendingPrompt?.options.length, 3);
    assert.equal(midSnap.items.filter((i) => i.type === 'agentMessage').length, 0);
    await new Promise((r) => setTimeout(r, 60));
    assert.ok(writes.includes('\x1b[B\x1b[B'));
    assert.ok(writes.includes('\r'));
  } finally {
    await svc.dispose();
  }
});

test('Live agy 1.6.1 visual fixes: strip esc-to-cancel remote status bar & unwrap CJK/mixed paragraphs without stray spaces', () => {
  // 1. Screenshot 1: `esc to cancel  remote  · Gemini Helium · high` (with colored bg on `remote`) must never leak into agentMessage.
  const vtStatus = createVtScreen({ cols: 120, rows: 30 });
  vtStatus.write(
    '\x1b[34;1m> 你是cloud session吗\x1b[m\r\n\r\n' +
    '  \x1b[2mesc to cancel\x1b[0m \x1b[48;5;238m remote \x1b[0m \x1b[2m· Gemini Helium · high\x1b[0m\r\n',
  );
  const statusSnap = extractCloudTranscript(vtStatus, {
    telemetry: { agent_state: 'working' },
    running: true,
  });
  assert.equal(statusSnap.items.filter((i) => i.type === 'userMessage').length, 1);
  assert.equal(statusSnap.items.filter((i) => i.type === 'agentMessage').length, 0, 'esc to cancel remote status bar must be stripped');

  // Also strip when left behind in scrollback above a completed reply.
  const vtStatusScrollback = createVtScreen({ cols: 120, rows: 30 });
  vtStatusScrollback.write(
    '\x1b[34;1m> 你是cloud session吗\x1b[m\r\n\r\n' +
    '  esc to cancel \x1b[48;5;238m remote \x1b[0m · Gemini Helium · high\r\n\r\n' +
    '  是的，这是一个云端（远程）会话。\r\n',
  );
  const scrollbackSnap = extractCloudTranscript(vtStatusScrollback, {
    telemetry: { agent_state: 'idle' },
    running: true,
  });
  const scrollbackAgent = scrollbackSnap.items.filter((i) => i.type === 'agentMessage').map((i) => i.text).join('\n');
  assert.equal(scrollbackAgent, '是的，这是一个云端（远程）会话。');
  assert.doesNotMatch(scrollbackAgent, /esc to cancel|Gemini Helium/);

  // 2. Screenshot 2: Glamour narrow-column CJK + mixed Latin/ASCII hard wraps must reflow into clean paragraphs
  //    with zero spurious newlines and zero spaces inserted between CJK characters or before Chinese punctuation.
  const vtCjk = createVtScreen({ cols: 120, rows: 35 });
  vtCjk.write(
    '\x1b[34;1m> 你是cloud session吗\x1b[m\r\n\r\n' +
    '  是的，这是一个云端（远程）会话。我的工具和代码\r\n' +
    '  执行环境运行在为本次对话分配的独立远程 Linux\r\n' +
    '  虚拟机（Ubuntu\r\n' +
    '  24.04）上，而不是在你的本地电脑上。\r\n\r\n' +
    '  对话暂停时，虚拟机里的文件和运行中的进程会保留\r\n' +
    '  ，恢复后可以继续使用；它与其他对话之间是相互隔\r\n' +
    '  离的。有什么需要我帮忙的吗？\r\n\r\n' +
    '  - 这是一个在窄终端列宽下被拆成两行的中文列表\r\n' +
    '    项内容，应该平滑拼接。\r\n',
  );
  const cjkSnap = extractCloudTranscript(vtCjk, {
    telemetry: { agent_state: 'idle' },
    running: true,
  });
  const cjkText = cjkSnap.items.filter((i) => i.type === 'agentMessage').map((i) => i.text).join('\n');
  assert.equal(
    cjkText,
    '是的，这是一个云端（远程）会话。我的工具和代码执行环境运行在为本次对话分配的独立远程 Linux 虚拟机（Ubuntu 24.04）上，而不是在你的本地电脑上。\n\n' +
    '对话暂停时，虚拟机里的文件和运行中的进程会保留，恢复后可以继续使用；它与其他对话之间是相互隔离的。有什么需要我帮忙的吗？\n\n' +
    '- 这是一个在窄终端列宽下被拆成两行的中文列表项内容，应该平滑拼接。',
  );

  // 3. Short intentional key-value lines stay on separate lines (not over-joined).
  const vtKv = createVtScreen({ cols: 120, rows: 20 });
  vtKv.write(
    '\x1b[34;1m> Show config\x1b[m\r\n\r\n' +
    '  Host: api.example.com\r\n' +
    '  Port: 8080\r\n',
  );
  const kvSnap = extractCloudTranscript(vtKv, { telemetry: { agent_state: 'idle' }, running: true });
  const kvText = kvSnap.items.filter((i) => i.type === 'agentMessage').map((i) => i.text).join('\n');
  assert.equal(kvText, 'Host: api.example.com\nPort: 8080');

  // 4. Truncated tool call with unclosed quote/paren (`grep -E "Model name|Architecture|CPU(s):|Thr...)`)
  //    and standalone `(ctrl+o to expand)` on the next line (with `●` or `⏺` glyph) must parse as a native
  //    commandExecution tool item and never leak into agentMessage prose.
  const vtTruncTool = createVtScreen({ cols: 120, rows: 30 });
  vtTruncTool.write(
    '\x1b[34;1m> 你的机器配置是啥\x1b[m\r\n\r\n' +
    '\x1b[32m⏺\x1b[m \x1b[1mBash\x1b[m(uname -a; echo "---CPU---"; nproc; lscpu | grep -E "Model name|Architecture|CPU(s):|Thr...)\r\n' +
    '(ctrl+o to expand)\r\n\r\n' +
    '  这台远程虚拟机的当前配置如下：\r\n' +
    '  - 操作系统：Ubuntu 24.04.5 LTS\r\n',
  );
  const truncSnap = extractCloudTranscript(vtTruncTool, { telemetry: { agent_state: 'idle' }, running: true });
  const cmdItems = truncSnap.items.filter((i) => i.type === 'commandExecution');
  assert.equal(cmdItems.length, 1, 'Truncated Bash(...) with unclosed quote must parse as commandExecution');
  assert.match(cmdItems[0].command, /^uname -a; echo "---CPU---"; nproc; lscpu \| grep -E "Model name\|Architecture\|CPU\(s\):\|Thr\.\.\.$/);
  const truncAgent = truncSnap.items.filter((i) => i.type === 'agentMessage').map((i) => i.text).join('\n');
  assert.doesNotMatch(truncAgent, /Bash\(|ctrl\+o to expand|⏺|●/);
  assert.match(truncAgent, /这台远程虚拟机的当前配置如下：/);

  // 5. Shift+Tab mode-cycle status bars (`? for shortcutsremote · ...`), mode-cycle hints, and `┃ ... esc to dismiss` toasts (both mid-stream and trailing above composer) never leak into prose.
  const vtCycleChrome = createVtScreen({ cols: 120, rows: 30 });
  vtCycleChrome.write(
    '┃ \x1b[1mIntroducing Gemini Helium\x1b[m\r\n' +
    '┃ The next evolution of Gemini models for efficient, fast tasks.\r\n' +
    '┃ esc to dismiss\r\n\r\n' +
    '\x1b[34;1m> Hello\x1b[m\r\n\r\n' +
    '  Hi there!\r\n' +
    'Accept-edits mode: file edits auto-approved (shift+tab to cycle)\r\n' +
    'Plan mode: research & plan only (shift+tab to cycle)\r\n' +
    '┃ \x1b[1mTrailing Announcement\x1b[m\r\n' +
    '┃ Dismissible toast right above composer.\r\n' +
    '┃ esc to dismiss\r\n' +
    '? for shortcutsremote · CLI Project (Oleys-MacBook-Air.local) · plan · Gemini Helium · medium\r\n',
  );
  const cycleSnap = extractCloudTranscript(vtCycleChrome, { telemetry: { agent_state: 'idle' }, running: true });
  const cycleAgent = cycleSnap.items.filter((i) => i.type === 'agentMessage').map((i) => i.text).join('\n');
  assert.equal(cycleAgent, 'Hi there!');
});

test('Active Cloud session setPermission: live Shift+Tab cycling, cycle_mode telemetry sync, bypass reconnect, and turn/prompt guards', async () => {
  const spawned = [];
  const fakePty = {
    allowSigkill: false,
    spawn(binary, args) {
      const writes = [];
      let onDataCb = null;
      let onExitCb = null;
      const entry = {
        binary,
        args: [...args],
        writes,
        killed: false,
        emitData(chunk) { onDataCb?.(chunk); },
        emitExit(exitCode = 0, signal = null) { onExitCb?.({ exitCode, signal }); },
      };
      spawned.push(entry);
      return {
        pid: 41000 + spawned.length,
        write(data) { writes.push(data); },
        resize() {},
        kill() { entry.killed = true; },
        onData(cb) { onDataCb = cb; },
        onExit(cb) { onExitCb = cb; },
      };
    },
  };

  const svc = createAntigravityCloudService({
    findBinary: () => '/usr/local/bin/agy',
    shellProxy: async () => ({}),
    loadPty: () => ({ module: fakePty }),
    enableBridge: false,
  });

  try {
    const convUuid = '12345678-1234-4123-8123-123456789abc';
    const started = await svc.start({ permission: 'ask', project: 'demo-proj' });
    const id = started.session.id;
    assert.equal(started.session.permission, 'ask');
    assert.equal(spawned.length, 1);

    // 1. Live Shift+Tab cycling: ask -> acceptEdits (1 Shift+Tab), acceptEdits -> plan (1), plan -> ask (1), ask -> plan (2).
    const r1 = await svc.setPermission({ id, permission: 'acceptEdits' });
    assert.equal(r1.ok, true);
    assert.equal(r1.mode, 'cycled');
    assert.equal(r1.restarted, false);
    assert.equal(r1.steps, 1);
    assert.equal(r1.session.permission, 'acceptEdits');
    assert.deepEqual(spawned[0].writes, ['\x1b[Z']);

    const r2 = await svc.setPermission({ id, permission: 'plan' });
    assert.equal(r2.steps, 1);
    assert.equal(r2.session.permission, 'plan');
    assert.deepEqual(spawned[0].writes, ['\x1b[Z', '\x1b[Z']);

    const r3 = await svc.setPermission({ id, permission: 'ask' });
    assert.equal(r3.steps, 1);
    assert.equal(r3.session.permission, 'ask');

    spawned[0].writes.length = 0;
    const r4 = await svc.setPermission({ id, permission: 'plan' });
    assert.equal(r4.steps, 2);
    assert.equal(r4.session.permission, 'plan');
    assert.deepEqual(spawned[0].writes, ['\x1b[Z', '\x1b[Z']);
    assert.equal(spawned.length, 1, 'non-bypass switches must never restart PTY');

    // 2. Telemetry `cycle_mode` sync updates live permission (and omitting after prior cycle_mode returns to ask).
    svc.ingestTelemetryForTest(id, { agent_state: 'idle', conversation_id: convUuid, cycle_mode: 'accept-edits' });
    assert.equal(svc.list().sessions[0].permission, 'acceptEdits');
    svc.ingestTelemetryForTest(id, { agent_state: 'idle', conversation_id: convUuid });
    assert.equal(svc.list().sessions[0].permission, 'ask');

    // 3. Guard: reject unsupported `auto` mode and reject bypass switch while a turn is actively running.
    await assert.rejects(() => svc.setPermission({ id, permission: 'auto' }), /Unsupported cloud permission mode/);
    svc.ingestTelemetryForTest(id, { agent_state: 'working', conversation_id: convUuid });
    await assert.rejects(() => svc.setPermission({ id, permission: 'bypass' }), /Wait for the current response to finish/);

    // 4. Guard: reject any switch while a blocking approval prompt is pending.
    svc.ingestTelemetryForTest(id, { agent_state: 'idle', conversation_id: convUuid, tool_confirmation_pending: true });
    spawned[0].emitData('Run this command?\r\n  ls -la\r\n> 1. Yes, allow\r\n  2. No, deny\r\n↑/↓ Navigate · enter Confirm\r\n');
    await assert.rejects(() => svc.setPermission({ id, permission: 'plan' }), /Respond to the prompt above first/);

    // Clear pending prompt and switch INTO bypass -> seamlessly reconnects same conversationId with --dangerously-skip-permissions.
    svc.ingestTelemetryForTest(id, { agent_state: 'idle', conversation_id: convUuid, tool_confirmation_pending: false });
    spawned[0].emitData('\x1b[2J\x1b[H\x1b[34;1m> hi\x1b[m\r\n  ok\r\n');
    const rBypass = await svc.setPermission({ id, permission: 'bypass' });
    assert.equal(rBypass.ok, true);
    assert.equal(rBypass.mode, 'restarted');
    assert.equal(rBypass.restarted, true);
    assert.equal(rBypass.session.permission, 'bypass');
    assert.equal(spawned.length, 2);
    assert.ok(spawned[1].args.includes('--dangerously-skip-permissions'));
    assert.ok(spawned[1].args.includes('--conversation'));
    assert.ok(spawned[1].args.includes(convUuid));

    // 5. Switch OUT OF bypass -> reconnects same conversationId with --mode plan and without --dangerously-skip-permissions.
    svc.ingestTelemetryForTest(id, { agent_state: 'idle', conversation_id: convUuid });
    const rLeaveBypass = await svc.setPermission({ id, permission: 'plan' });
    assert.equal(rLeaveBypass.ok, true);
    assert.equal(rLeaveBypass.mode, 'restarted');
    assert.equal(rLeaveBypass.restarted, true);
    assert.equal(rLeaveBypass.session.permission, 'plan');
    assert.equal(spawned.length, 3);
    assert.equal(spawned[2].args.includes('--dangerously-skip-permissions'), false);
    assert.ok(spawned[2].args.includes('--mode'));
    assert.equal(spawned[2].args[spawned[2].args.indexOf('--mode') + 1], 'plan');
    assert.ok(spawned[2].args.includes(convUuid));

    // 6. Exited session: updates persisted launch permission without spawning a new process.
    spawned[2].emitExit(0, null);
    const rExited = await svc.setPermission({ id, permission: 'acceptEdits' });
    assert.equal(rExited.ok, true);
    assert.equal(rExited.mode, 'updated');
    assert.equal(rExited.restarted, false);
    assert.equal(rExited.session.permission, 'acceptEdits');
    assert.equal(spawned.length, 3);
  } finally {
    await svc.dispose({ timeoutMs: 200 });
  }
});

test('Cloud snapshots wait for adjacent PTY chunks at the 45ms boundary', async context => {
  const { module, spawned } = makeFakePty();
  const svc = createAntigravityCloudService({
    findBinary: () => '/mock/agy', loadPty: () => ({ module }), enableBridge: false, shellProxy: async () => ({}),
  });
  context.after(() => svc.dispose());
  const snapshots = [];
  let handle;
  svc.install({ handle(_ch, fn) { handle = fn; }, on() {} });
  await handle({ sender: { isDestroyed: () => false, send(_ch, ev) {
    if (ev.kind === 'snapshot') snapshots.push(ev.snapshot);
  }, once() {} } }, 'list');
  await svc.start({ cols: 60, rows: 30 });
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  snapshots.length = 0;
  spawned[0].emitData('  OK\r\n');
  context.mock.timers.tick(44);
  spawned[0].emitData('● \x1b[1;33mBash\x1b[m\x1b[37m');
  context.mock.timers.tick(2);
  spawned[0].emitData('(printf ok)\x1b[m\r\n  ⎿  ok');
  context.mock.timers.tick(60);
  assert.ok(snapshots.at(-1)?.items.some(x => x.command === 'printf ok'));
  assert.ok(!snapshots.some(s => s.items.some(x => x.type === 'agentMessage' && x.text.includes('Bash'))));
});

test('SIGWINCH banner repaint preserves existing live turn token clocks and repeated prompts', async (context) => {
  const { module: fakePty, spawned } = makeFakePty();
  const svc = createAntigravityCloudService({ findBinary: () => '/mock/agy', shellProxy: async () => ({}),
    loadPty: () => ({ module: fakePty }), enableBridge: false });
  context.after(() => svc.dispose());
  const { session: { id } } = await svc.start({ cols: 120, rows: 40, prompt: 'repeat' });
  const telemetry = n => svc.ingestTelemetryForTest(id, { agent_state: 'idle', context_window: {total_output_tokens: n} });
  const transcript = ('\x1b[1;34m> repeat\x1b[m\r\n\r\n  response\r\n').repeat(2) + '─'.repeat(50)+'\r\n>\r\n'+'─'.repeat(50)+'\r\n? for shortcuts      remote · Gemini Helium · medium';
  spawned[0].emitData(transcript);
  telemetry(10);
  const before = svc.snapshot({id}).snapshot;
  assert.ok(Object.keys(before.turnTimes).length);
  svc.resize({id,cols:60,rows:22});
  telemetry(50);
  spawned[0].emitData('\x1b[2J\x1b[H      ▄▀▀▄        Antigravity CLI 1.6.1\r\n\r\n'+transcript);
  const after = svc.snapshot({id}).snapshot;
  assert.deepEqual(after.turnTimes,before.turnTimes);
  assert.deepEqual(after.items,before.items);
});

test('identical question pages release response lock when only the page number changes', async context => {
  const { module: fakePty, spawned } = makeFakePty();
  const svc = createAntigravityCloudService({ findBinary: () => '/mock/agy', shellProxy: async () => ({}),
    loadPty: () => ({ module: fakePty }), enableBridge: false });
  context.after(() => svc.dispose());
  const { session: { id } } = await svc.start({cols:74,rows:24});
  const page = n => spawned[0].emitData(['\x1b[2J\x1b[HQuestion','─'.repeat(60),'','Question '+n+'/2: Continue?', '', '> 1. Yes','  2. No','', '  ↑/↓ Navigate · enter Submit All · esc Skip','esc to cancel                   ⚑ 1 needs you · alt+[ agents'].join('\r\n'));
  page(1);
  assert.equal(svc.snapshot({id}).snapshot.pendingPrompt.questionIndex,0);
  assert.equal(svc.respond({id,optionIndex:0}).ok,true);
  page(2);
  const next = svc.snapshot({id}).snapshot;
  assert.equal(next.pendingPrompt.questionIndex,1);
  assert.equal(next.respondBusy,false);
  await new Promise(r => setTimeout(r,80));
  assert.equal(spawned[0].writes.includes('\r'),false,'do not inject Enter into a different question');
  assert.equal(svc.respond({id,optionIndex:9}).stale,true);
  assert.equal(svc.respond({id,optionIndex:1}).ok,true);
});

test('a numbered question page can change before the next scheduled renderer snapshot', async context => {
  const { module: fakePty, spawned } = makeFakePty();
  const svc = createAntigravityCloudService({ findBinary: () => '/mock/agy', shellProxy: async () => ({}),
    loadPty: () => ({ module: fakePty }), enableBridge: false });
  context.after(() => svc.dispose());
  const { session: { id } } = await svc.start({cols:74,rows:24});
  const page = n => spawned[0].emitData(['\x1b[2J\x1b[HQuestion','─'.repeat(60),'','Question '+n+'/2: Continue?', '', '> 1. Yes','  2. No','', '  ↑/↓ Navigate · enter Submit All · esc Skip','esc to cancel                   ⚑ 1 needs you · alt+[ agents'].join('\r\n'));
  page(1);
  assert.ok(svc.respond({id,optionIndex:0}).ok);
  page(2);
  await new Promise(r=>setTimeout(r,80));
  assert.ok(!spawned[0].writes.includes('\r'));
});

test('resize keeps an open question mounted through agy’s two repaint passes', async context => {
  const { module, spawned } = makeFakePty();
  const svc = createAntigravityCloudService({
    findBinary: () => '/mock/agy', loadPty: () => ({ module }), enableBridge: false, shellProxy: async () => ({}),
  });
  context.after(() => svc.dispose());
  const snapshots = [];
  let handle;
  svc.install({ handle(_ch, fn) { handle = fn; }, on() {} });
  await handle({ sender: { isDestroyed: () => false, send(_ch, ev) {
    if (ev.kind === 'snapshot') snapshots.push(ev.snapshot);
  }, once() {} } }, 'list');
  const { session: { id } } = await svc.start({ cols: 80, rows: 28 });
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const form = ['\x1b[2J\x1b[HQuestion','─'.repeat(60),'','Question 1/1: Continue?', '', '> 1. Yes','  2. No','', '  ↑/↓ Navigate · enter Submit · esc Skip','esc to cancel                   ⚑ 1 needs you · alt+[ agents'].join('\r\n');
  spawned[0].emitData(form);
  context.mock.timers.tick(60);
  assert.equal(snapshots.at(-1).pendingPrompt.title,'Continue?');
  snapshots.length = 0;
  svc.resize({id,cols:60,rows:20});
  spawned[0].emitData('\x1b[2J\x1b[H');
  context.mock.timers.tick(170);
  spawned[0].emitData(form);
  context.mock.timers.tick(100);
  assert.ok(snapshots.length > 0);
  assert.ok(snapshots.every(s=>s.pendingPrompt?.title === 'Continue?'));
});
async function approvalFixture(context) {
  const {module: fakePty, spawned} = makeFakePty();
  const svc = createAntigravityCloudService({ findBinary: () => '/mock/agy', shellProxy: async () => ({}),
    loadPty: () => ({module:fakePty}), enableBridge: false });
  context.after(() => svc.dispose());
  const {session:{id}} = await svc.start({cols:114, rows:32});
  const proc = spawned[0];
  const show = (command, second = false) => proc.emitData([
    '\x1b[2J\x1b[HRun this command?', '  '+command, '  Reason: verify UI',
    second ? '    1. Yes, allow once' : '  > 1. Yes, allow once',
    second ? '  > 2. No, deny' : '    2. No, deny',
    '  ↑/↓ Navigate · enter Confirm · esc to cancel', ''
  ].join('\r\n'));
  show('printf first');
  const snapshot = () => svc.snapshot({id}).snapshot;
  assert.equal(snapshot().pendingPrompt?.detail,'printf first');
  proc.writes.length = 0;
  return {svc,id,show,proc,snapshot};
}

test('a click on a replaced command approval cannot answer the newer prompt', async context => {
  const {svc,id,show,proc,snapshot}=await approvalFixture(context);
  const displayed=snapshot();
  show('printf second');
  assert.equal(snapshot().pendingPrompt.detail,'printf second');
  assert.deepEqual(svc.respond({id,optionIndex:0,expectedPrompt:displayed.promptToken}),{ok:false,stale:true});
  await new Promise(r=>setTimeout(r,85));
  assert.deepEqual(proc.writes,[]);
});

test('a command change between option navigation and Enter cancels the pending keystroke', async context => {
  const {svc,id,show,proc,snapshot}=await approvalFixture(context);
  assert.equal(svc.respond({id,optionIndex:1,expectedPrompt:snapshot().promptToken}).ok,true);
  assert.deepEqual(proc.writes,['\x1b[B']);
  show('printf second');
  await new Promise(r=>setTimeout(r,95));
  assert.deepEqual(proc.writes,['\x1b[B']);
  assert.equal(snapshot().respondBusy,false);
});

test('a cursor-only repaint on the same approval still accepts the requested option', async context => {
  const {svc,id,show,proc,snapshot}=await approvalFixture(context);
  const token=snapshot().promptToken;
  assert.equal(svc.respond({id,optionIndex:1,expectedPrompt:token}).ok,true);
  show('printf first',true);
  await new Promise(r=>setTimeout(r,95));
  assert.deepEqual(proc.writes,['\x1b[B','\r']);
  assert.ok(token);
  assert.equal(snapshot().promptToken,token);
});

test('write-in text is not pasted into a replacement command after the first Enter', async context => {
  const {svc,id,show,proc,snapshot}=await approvalFixture(context);
  proc.emitData('\x1b[2J\x1b[HWhich framework?\r\n  > 1. React\r\n    2. Write-in...\r\n  ↑/↓ Navigate · enter Confirm · esc to cancel\r\n');
  const old=snapshot();
  assert.equal(old.pendingPrompt.writeInOptionIndex,1);
  const send=proc.write.bind(proc);
  proc.write=d=>{send(d);if(d==='\r')show('printf next');};
  assert.equal(svc.respond({id,optionIndex:1,text:'Example answer',expectedPrompt:old.promptToken}).ok,true);
  await new Promise(r=>setTimeout(r,255));
  assert.deepEqual(proc.writes,['\x1b[B','\r']);
});

test('approval IPC rejects a response missing the displayed card token',async context=>{
  const {svc,id,proc}=await approvalFixture(context);
  let handle;
  svc.install({handle(_name,fn){handle=fn;},on(){}});
  const wc=new EventEmitter();
  wc.isDestroyed=()=>false;
  wc.send=()=>{};
  assert.deepEqual(await handle({sender:wc},'respond',{id,optionIndex:1}),{ok:false,stale:true});
  assert.deepEqual(proc.writes,[]);
});

for (const delayed of [false, true]) {
  test('Cloud usage cannot cross an account change (' + (delayed ? 'in flight' : 'cached') + ')', async t => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-quota-'));
    let account = 'first', calls = 0, finish;
    const started = Promise.withResolvers();
    const svc = createAntigravityCloudService({
      findBinary: () => '/mock/agy', shellProxy: async () => ({}),
      baseEnv: { HOME: dir }, stateFile: path.join(dir, 'sessions.json'), enableBridge: false,
      execFileImpl: (_file, args, _opts, cb) => {
        if (args[0] === '--version') return cb(null, '1.6.1', '');
        if (args[0] === 'login') return cb(null, 'Signed in as ' + account + '@gmail.com (Google OAuth).', '');
        assert.equal(args[0], 'usage');
        calls++;
        const data = { groups: [{name:'Gemini Models', buckets:[{
          window:'5h', remaining_fraction:account === 'first' ? 0.8 : 0.3, reset_time:'2026-12-21T12:00:00Z'
        }]}]};
        const done = () => cb(null, JSON.stringify({command:{data}}), '');
        if (delayed && calls === 1) { finish = done; started.resolve(); }
        else done();
      },
    });
    t.after(async () => { await svc.dispose(); await fs.rm(dir, {recursive:true, force:true}); });
    assert.equal((await svc.status()).account, 'first@gmail.com');
    const first = svc.usage();
    if (delayed) await started.promise;
    else assert.equal((await first).limits.rateLimits.primary.usedPercent, 20);
    account = 'second';
    assert.equal((await svc.status({force:true})).account, 'second@gmail.com');
    const second = svc.usage();
    finish?.();
    if (delayed) assert.equal((await first).limits,null,'stale caller must not render old limits');
    assert.equal((await second).limits.rateLimits.primary.usedPercent, 70);
    assert.equal((await svc.usage()).limits.rateLimits.primary.usedPercent, 70);
    assert.equal(calls, 2);
  });
}

test('returning from terminal exits a live model selector without touching a replacement approval',async t=>{
  const {svc,id,proc,snapshot,show}=await approvalFixture(t);
  const rule='─'.repeat(90);
  const menu=()=>proc.emitData(['\x1b[2J\x1b[H'+rule,'>',rule,'Switch Model','','  Search:',
    '> Gemini Helium     (current)','','Keyboard: ↑/↓ Navigate  ←/→ Effort  enter Select','  esc Go Back'].join('\r\n'));
  menu();
  assert.equal(snapshot().livePicker,true);
  assert.equal((await svc.send({id,text:'do not type in the picker'})).ok,false);
  assert.deepEqual(proc.writes,[]);
  assert.equal(svc.dismissPicker({id}).ok,true);
  assert.deepEqual(proc.writes,['\x1b']);
  proc.writes.length=0;
  menu();
  assert.equal(snapshot().livePicker,true);
  show('printf replacement');
  assert.equal(svc.dismissPicker({id}).ok,false);
  assert.equal(snapshot().pendingPrompt?.detail,'printf replacement');
  assert.deepEqual(proc.writes,[]);
});

const idleFrame = '\x1b[2J\x1b[H' + ['─'.repeat(70),'>','─'.repeat(70),'? for shortcuts        remote · Gemini Helium · medium'].join('\r\n');

test('a stale composer send must not type into a live approval',async t=>{
  const {svc,id,proc}=await approvalFixture(t);
  const r=await svc.send({id,text:'stale draft'});
  assert.equal(r.ok,false);
  assert.deepEqual(proc.writes,[]);
});

test('a new approval between paste and Enter aborts the queue and retains the unsent draft',async t=>{
  const {svc,id,proc,show,snapshot}=await approvalFixture(t);
  proc.emitData(idleFrame);
  assert.equal(snapshot().pendingPrompt,null);
  const original=proc.write.bind(proc);
  proc.write=data=>{
    original(data);
    if(data.includes('first draft'))setTimeout(()=>show('printf pending'),10);
  };
  const sends=await Promise.all(['first draft','second draft'].map(text=>svc.send({id,text})));
  await new Promise(done=>setTimeout(done,155));
  assert.deepEqual(proc.writes,['\x1b[200~first draft\x1b[201~']);
  assert.deepEqual(sends.map(r=>r.ok),[false,false]);
  assert.equal(snapshot().pendingPrompt?.detail,'printf pending');
  assert.equal(snapshot().items.some(i=>i.type==='userMessage'),false);
});
test('a failed PTY write cannot acknowledge a message or leave a ghost user turn',async t=>{
  const {svc,id,proc,snapshot}=await approvalFixture(t);
  proc.emitData(idleFrame);
  assert.equal(snapshot().pendingPrompt,null);
  proc.write=()=>{throw Error('closed PTY')};
  assert.equal((await svc.send({id,text:'unsent'})).ok,false);
  assert.equal(snapshot().items.some(i=>i.type==='userMessage'),false);
});
test('closing during a queued paste releases the pending send without Enter',async t=>{
  const {svc,id,proc,snapshot}=await approvalFixture(t);
  proc.emitData(idleFrame);
  assert.equal(snapshot().pendingPrompt,null);
  const original=proc.write.bind(proc);
  proc.write=d=>{original(d);setImmediate(()=>svc.close({id}));};
  const r=await svc.send({id,text:'closed draft'});
  assert.equal(r.ok,false);
  assert.deepEqual(proc.writes,['\x1b[200~closed draft\x1b[201~']);
});

test('concurrent ordinary sends finish in PTY order with one Enter and optimistic turn each',async t=>{
  const {svc,id,proc,snapshot}=await approvalFixture(t);
  proc.emitData(idleFrame);
  assert.equal(snapshot().pendingPrompt,null);
  const submitted=['中文 first','second 🙂'];
  const results=await Promise.all(submitted.map(text=>svc.send({id,text})));
  assert.deepEqual(results.map(r=>r.ok),[true,true]);
  assert.deepEqual(proc.writes,submitted.flatMap(s=>['\x1b[200~'+s+'\x1b[201~','\r']));
  assert.deepEqual(snapshot().items.filter(i=>i.type==='userMessage').map(i=>i.content[0].text),submitted);
});

for (const order of ['old finishes last', 'focus during refresh']) {
  test('Cloud sign-in cache keeps the latest account on overlapping checks: ' + order, async t => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-status-order-'));
    const pending = Promise.withResolvers();
    let checks = 0;
    const svc = createAntigravityCloudService({
      findBinary: () => '/mock/agy', shellProxy: async () => ({}),
      baseEnv: { HOME: dir }, stateFile: path.join(dir, 'sessions.json'), enableBridge: false,
      execFileImpl: (_file, args, _opts, cb) => {
        if (args[0] === '--version') return cb(null, '1.6.1', '');
        assert.equal(args[0], 'login');
        const n = ++checks;
        const done = () => cb(null, 'Signed in as user' + n + '@gmail.com (Google OAuth).', '');
        if (n === (order === 'old finishes last' ? 1 : 2)) pending.resolve(done);
        else done();
      }
    });
    t.after(async () => { await svc.dispose(); await fs.rm(dir, { recursive: true, force: true }); });
    const first = svc.status();
    if (order === 'focus during refresh') await first;
    else await pending.promise;
    const refresh = svc.status({ force: true });
    const release = await pending.promise;
    if (order === 'old finishes last') await refresh;
    const focus = svc.status();
    release();
    const original = await first;
    const expected = 'user2@gmail.com';
    assert.equal((await refresh).account, expected);
    assert.equal((await svc.status()).account, expected, 'cache on next window focus');
    assert.equal((await focus).account, expected, 'focus during refresh');
    if (order === 'old finishes last') assert.equal(original.account, expected);
    assert.equal(checks, 2);
  });
}

for (const cancellation of ['failed Enter', 'intervening approval']) {
  test('the next send clears a partially written paste after ' + cancellation, async t => {
    const {svc,id,proc,show,snapshot} = await approvalFixture(t);
    proc.emitData(idleFrame);
    const write = proc.write.bind(proc);
    let input = '', submitted;
    proc.write = data => {
      if (data === '\r' && cancellation === 'failed Enter' && input === 'discard this draft') {
        throw Error('write failed');
      }
      write(data);
      if (data.includes('\x15')) input = '';
      if (data.startsWith('\x1b[200~')) {
        input += data.slice(6,-6);
        if (cancellation === 'intervening approval' && input === 'discard this draft') show('printf new');
      }
      if (data === '\r') submitted = input;
    };
    assert.equal((await svc.send({id,text:'discard this draft'})).ok,false);
    assert.equal(input,'discard this draft');
    assert.equal(submitted,undefined);
    if (cancellation === 'intervening approval') {
      assert.equal(snapshot().pendingPrompt.detail,'printf new');
      assert.equal((await svc.send({id,text:'still blocked'})).ok,false);
      assert.deepEqual(proc.writes,['\x1b[200~discard this draft\x1b[201~']);
      proc.emitData(idleFrame);
    }
    assert.equal((await svc.send({id,text:'replacement'})).ok,true);
    assert.equal(submitted,'replacement');
  });
}

test('a framed private terminal panel blocks chat until dismissed, but slash suggestions do not', async t => {
  const {svc,id,proc,snapshot}=await approvalFixture(t);
  const rule='─'.repeat(55);
  const frame=(...lines)=>proc.emitData(['\x1b[2J\x1b[H'+rule,'>',rule,...lines,'remote · Gemini Helium · medium'].join('\r\n'));
  const panels=[
    ['Settings','  TUI    Remote Agent   (tab to cycle)','  Search:', '> Agent View on Start          off','Keyboard: ↑/↓ Navigate  tab Switch Tab'],
    ['└ Models & Quota','  Account: test@example.org','','  ↑/↓ Scroll · pgup/pgdown Page · esc Close'],
    ['Cloud Plugins (updating...)','  Loading cloud plugins...', '', 'Keyboard: ↑/↓ Navigate  ←/→ Page  tab Cycle Tabs  esc Exit'],
    ['Tasks','  background task','Keyboard: ↑/↓ Navigate  ←/→ Switch View  esc Close'],
  ];
  for (const panel of panels) {
    frame(...panel);
    assert.equal(snapshot().livePicker,true,panel[0]);
    assert.equal((await svc.send({id,text:'do not submit'})).ok,false);
    assert.deepEqual(proc.writes,[]);
    assert.equal(svc.dismissPicker({id}).ok,true);
    assert.deepEqual(proc.writes,['\x1b']);
    proc.writes.length=0;
  }
  frame('   No matches','  ↑/↓ Navigate · enter Select · tab Complete');
  assert.equal(snapshot().livePicker,false);
  assert.equal(svc.dismissPicker({id}).ok,false);
  assert.deepEqual(proc.writes,[]);
});

test('returning to chat cannot automatically dismiss or type into an artifact review', async t => {
  const {svc,id,proc,snapshot}=await approvalFixture(t);
  const rule='─'.repeat(55);
  proc.emitData(['\x1b[2J\x1b[H'+rule,'>',rule,'Action required (1 left)','› □ new plan.md   open  approve reject','',
    'Keyboard: ↑/↓ Navigate  y/n Approve/reject','remote · Gemini Helium · medium'].join('\r\n'));
  assert.equal(svc.dismissPicker({id}).ok,false);
  assert.equal((await svc.send({id,text:'yes'})).ok,false);
  assert.deepEqual(proc.writes,[]);
  assert.equal(snapshot().livePicker,true);
});

test('live picker blocks Shift+Tab permission changes and delayed write-in continuation', async t => {
  const {svc,id,proc,snapshot}=await approvalFixture(t);
  const rule='─'.repeat(55);
  const menu=()=>proc.emitData(['\x1b[2J\x1b[H'+rule,'>',rule,'Tasks','  background task','Keyboard: ↑/↓ Navigate  ←/→ Switch View  esc Close','remote · Gemini Helium · medium'].join('\r\n'));
  proc.emitData('\x1b[2J\x1b[HWhich framework?\r\n  > 1. React\r\n    2. Write-in...\r\n  ↑/↓ Navigate · enter Confirm · esc to cancel\r\n');
  const token=snapshot().promptToken;
  const write=proc.write.bind(proc);
  proc.write=d=>{write(d);if(d==='\r')menu();};
  assert.ok(svc.respond({id,optionIndex:1,text:'Private response',expectedPrompt:token}).ok);
  await new Promise(r=>setTimeout(r,255));
  assert.equal(snapshot().livePicker,true);
  assert.deepEqual(proc.writes,['\x1b[B','\r']);
  await assert.rejects(svc.setPermission({id,permission:'plan'}), /terminal/i);
  assert.deepEqual(proc.writes,['\x1b[B','\r']);
});

for (const failedKey of ['Enter','paste']) {
  test('write-in stops on a failed '+failedKey+' instead of sending the rest to the wrong field', async t=>{
    const {svc,id,proc,snapshot}=await approvalFixture(t);
    proc.emitData('\x1b[2J\x1b[HWhich framework?\r\n  > 1. React\r\n    2. Write-in...\r\n  ↑/↓ Navigate · enter Confirm · esc to cancel\r\n');
    const write=proc.write.bind(proc);
    let failed=false;
    proc.write=d=>{
      if(!failed && (failedKey==='Enter'?d==='\r':d.startsWith('\x1b[200~'))){
        failed=true;
        throw Error('simulated PTY error');
      }
      write(d);
    };
    assert.ok(svc.respond({id,optionIndex:1,text:'Private response',expectedPrompt:snapshot().promptToken}).ok);
    await new Promise(r=>setTimeout(r,255));
    assert.equal(failed,true);
    assert.deepEqual(proc.writes,failedKey==='Enter'?['\x1b[B']:['\x1b[B','\r']);
    assert.equal(snapshot().respondBusy,false);
  });
}

test('Escape during a pasted draft cancels its delayed Enter and queued sends',async t=>{
  const {svc,id,proc,snapshot}=await approvalFixture(t);
  proc.emitData(idleFrame);
  const pasted=Promise.withResolvers();
  const write=proc.write.bind(proc);
  proc.write=d=>{write(d);if(d.startsWith('\x1b[200~'))pasted.resolve();};
  const first=svc.send({id,text:'first draft'});
  const second=svc.send({id,text:'second draft'});
  await pasted.promise;
  await new Promise(r=>setImmediate(r));
  assert.equal(svc.interrupt({id}).ok,true);
  const results=await Promise.all([first,second]);
  await new Promise(r=>setTimeout(r,90));
  assert.deepEqual(proc.writes,['\x1b[200~first draft\x1b[201~','\x1b']);
  assert.deepEqual(results.map(r=>r.ok),[false,false]);
  assert.equal(snapshot().items.some(i=>i.type==='userMessage'),false);
});

test('Escape after approval navigation suppresses the delayed selection',async t=>{
  const {svc,id,proc,snapshot}=await approvalFixture(t);
  assert.ok(svc.respond({id,optionIndex:1,expectedPrompt:snapshot().promptToken}).ok);
  assert.ok(svc.interrupt({id}).ok);
  await new Promise(r=>setTimeout(r,80));
  assert.deepEqual(proc.writes,['\x1b[B','\x1b']);
  assert.equal(snapshot().respondBusy,false);
});

test('Escape typed in xterm also cancels a scheduled approval key',async t=>{
  const {svc,id,proc,snapshot}=await approvalFixture(t);
  assert.ok(svc.respond({id,optionIndex:1,expectedPrompt:snapshot().promptToken}).ok);
  assert.ok(svc.write(id,'\x1b'));
  await new Promise(r=>setTimeout(r,80));
  assert.deepEqual(proc.writes,['\x1b[B','\x1b']);
  assert.equal(snapshot().respondBusy,false);
});
