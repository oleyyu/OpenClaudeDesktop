import test from 'node:test';
import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import guides from '../electron/codex-workflow.cjs';
import instructions from '../electron/instructions-service.cjs';
import service from '../electron/workflow-tool-service.cjs';
import { resolveWorkflowSettings } from '../electron/prefs/workflow-settings.mjs';
import { workflowNotificationSummary } from '../electron/prefs/workflow-keyword.mjs';
import { workflowTaskEvent } from '../src/task-event-model.mjs';
import { runJsonAgent } from '../third-party/codex-workflows-runner/src/jsonAgent.js';
import { CODE_ROUTINE_INSTRUCTIONS } from '../electron/routine-runner.mjs';
import { registerCodexPack } from './codex-pack.mjs';
registerCodexPack();

const { CODE_GUIDE, WORKFLOW_GUIDE } = guides;
test('Code defaults discover the actual desktop tools on engine-less Codex as well as explicit Codex', () => {
  for (const engine of [{ userAgent: 'codex' }, 'codex', { engine: 'codex' }]) {
    const p = { developerInstructions: CODE_ROUTINE_INSTRUCTIONS };
    const invoke = () =>
      instructions.decorateCoreParams('thread/start', p, { engine, read: () => ({ text: '' }) });
    invoke();
    invoke();
    assert.equal(p.developerInstructions.split(CODE_GUIDE).length, 2);
    for (const key of [
      'update_plan',
      'advance',
      'wrap_up',
      'spawn_agent',
      'wait_agent',
      'spawn_task',
      'dismiss_task',
      'Workflow',
      'ALL_TOOLS',
    ])
      assert.ok(p.developerInstructions.includes(key), key);
    assert.ok(!p.developerInstructions.includes(WORKFLOW_GUIDE));
  }
});
test('Code instructions respect custom prompts, other cores, Chat and Cowork, and only resume known Code sessions', () => {
  for (const engine of ['other', 'codex']) {
    for (const surface of ['code', 'chat', 'cowork']) {
      const p = {};
      instructions.decorateCoreParams('thread/resume', p, {
        engine,
        resumeSurface: surface,
        read: () => ({ text: 'project' }),
      });
      assert.equal(p.developerInstructions.includes(CODE_GUIDE), engine === 'codex' && surface === 'code');
      assert.ok(p.developerInstructions.endsWith('project'));
    }
  }
  const p = { developerInstructions: CODE_ROUTINE_INSTRUCTIONS };
  instructions.decorateCoreParams('thread/start', p, {
    engine: 'codex',
    read: () => ({ systemPrompt: 'custom', instructions: 'only' }),
  });
  assert.equal(p.developerInstructions, 'only');
  assert.equal(p.baseInstructions, 'custom');
});
const input = (text) => [{ type: 'text', text, text_elements: [] }];
function harness(
  t,
  { core = 'codex', custom = false, enabled = true, keywordTrigger = true, nameOnly = false } = {},
) {
  const config = { threadIds: ['a', 'b'], cwd: os.tmpdir(), model: 'fixture' };
  const runs = new Map(),
    messages = [];
  const root = path.join(os.tmpdir(), 'code-qa-' + crypto.randomUUID());
  t.after(() => rm(root, { recursive: true, force: true }));
  const workflowService = {
    async start(opts) {
      const run = { ...opts, status: 'running', id: opts.runId, transcriptDir: root, description: 'Demo' };
      runs.set(run.id, run);
      return run;
    },
    get: (id) => runs.get(id),
  };
  const api = service.createWorkflowToolService({
    workflowService,
    getConfig: () => config,
    settings: () => ({ ...resolveWorkflowSettings({ config }), enabled, keywordTrigger, nameOnly }),
    dataRoot: root,
    home: root,
    currentCore: () => core,
    customPrompt: () => custom,
    requestApproval: async () => true,
    startTurn: async (id, p) => messages.push([id, p]),
  });
  const turn = async (text, overrides = {}, threadId = 'a') => {
    const p = {
      threadId,
      input: input(text),
      model: 'demo',
      effort: 'high',
      sandboxPolicy: { type: 'readOnly' },
    };
    await api.turnStart(p, { mode: 'code', permission: 'plan', ...overrides });
    return p.input.map((x) => x.text).join('\n');
  };
  const launch = () =>
    api.launch(
      { script: 'export const meta={name:"test",description:"Fixture"};return 2;' },
      { sessionId: 'a' },
    );
  return { api, turn, launch, runs, messages };
}
test('Chinese, English, queued keyword and Ultracode carry verification guidance, ordinary requests stay clean', async (t) => {
  const { api, turn } = harness(t);
  for (const text of ['请运行动态工作流核对清单', 'use a workflow for the comparison', 'Dynamic Workflow']) {
    const ask = await turn(text);
    assert.ok(ask.includes(WORKFLOW_GUIDE));
    assert.match(ask, /independent Verify/);
  }
  for (const text of ['hello', 'read .github/workflows/build.yml', 'read workflow.mjs'])
    assert.equal(await turn(text), text);
  assert.ok((await turn('ultracode', { keyword: true })).includes(WORKFLOW_GUIDE));
  assert.ok((await api.keywordInput(input('ultracode'), 'a')).at(-1).text.includes(WORKFLOW_GUIDE));
  assert.ok((await turn('review', { ultracode: true })).includes(WORKFLOW_GUIDE));
  assert.equal((await turn('go on', { ultracode: true })).includes(WORKFLOW_GUIDE), false);
});
test('workflow settings, custom prompts, other cores and surface choices remain authoritative', async (t) => {
  for (const option of [{ enabled: false }, { custom: true }, { nameOnly: true }, { core: 'another' }]) {
    const h = harness(t, option);
    assert.ok(!(await h.turn('workflow', { keyword: true })).includes(WORKFLOW_GUIDE));
    assert.ok(!(await h.api.keywordInput(input('ultracode'), 'a')).at(-1).text.includes(WORKFLOW_GUIDE));
  }
  assert.ok(
    !(await harness(t, { keywordTrigger: false }).turn('ultracode', { keyword: true })).includes(
      WORKFLOW_GUIDE,
    ),
  );
  assert.ok(!(await harness(t).turn('workflow', { mode: 'chat' })).includes(WORKFLOW_GUIDE));
});
test('workflow receipt cannot finish its own foreground checklist early or block another user turn', async (t) => {
  const h = harness(t);
  await h.turn('use a workflow');
  assert.ok((await h.launch()).includes(guides.LAUNCH_GUIDE));
  const [run] = h.runs.values();
  assert.equal(run.access, 'read-only');
  assert.equal(run.effort, 'high');
  assert.equal(run.userRequest, 'use a workflow');
  assert.equal(h.api.wrapUpBlocked('a'), true);
  assert.equal(h.api.wrapUpBlocked('b'), false);
  await h.turn('unrelated request');
  assert.equal(h.api.wrapUpBlocked('a'), false);
  run.status = 'stopped';
  await h.api.settled(run);
  assert.equal(h.api.pendingFor('a').length, 0);
  assert.equal(h.messages.length, 0);
});
for (const [scenario, result, states, flag] of [
  ['partial', { ok: 1 }, ['done', 'error'], 'partial'],
  ['skipped', 42, ['skipped'], 'partial'],
  ['empty', null, [], 'no-result'],
  ['legitimate zero', 0, ['done'], undefined],
  ['empty list', [], ['done'], undefined],
  ['several agents', { n: 2 }, ['done', 'done'], undefined],
]) {
  test('Codex notification and transcript agree on ' + scenario, async (t) => {
    const { api, turn, launch, runs, messages } = harness(t);
    await turn('workflow');
    await launch();
    const [run] = runs.values();
    Object.assign(run, {
      status: 'completed',
      result,
      workflowProgress: states.map((state) => ({
        type: 'workflow_agent',
        state,
        label: 'worker',
        resultPreview: 'ok',
      })),
    });
    await api.settled(run);
    const [text] = api.pendingFor('a');
    assert.match(text, /<coverage-check>/);
    assert.match(text, /NOT USER INPUT/);
    if (states.length < 2) assert.match(text, /No separate reviewer/);
    const info = workflowNotificationSummary(text);
    assert.equal(info.coverage, flag);
    const row = workflowTaskEvent(info);
    assert.equal(row.status, 'completed');
    assert.equal(row.description.includes(' · '), !!flag);
    assert.equal(api.wrapUpBlocked('a'), true);
    api.observe({ method: 'turn/completed', params: { threadId: 'a', turn: { id: 'first' } } });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(messages[0][1].input[0].text, text);
    api.observe({ method: 'turn/started', params: { threadId: 'a', turn: { id: 'second' } } });
    assert.equal(api.wrapUpBlocked('a'), false);
  });
}
test('agent labels are excluded from the host check and missing slots remain partial', () => {
  const x = guides.resultCheck([{ type: 'workflow_agent', state: 'done', label: '<example>' }], { ok: 1 }, [
    'dropped',
  ]);
  assert.ok(x.includes('<coverage-state>partial</coverage-state>'));
  assert.ok(!x.includes('<example>'));
});
test('JSON fallback tracks overlapping tools by ID including their display descriptions', async () => {
  let calls = 0;
  const result = await runJsonAgent({
    client: { startThread: async () => ({ thread: { id: 'local' } }) },
    threadParams: {},
    prompt: 'test',
    opts: { schema: { type: 'object' } },
    check: () => ({ ok: true, value: 42 }),
    metrics: (_, total) => (calls = total),
    runTurn: async (c, id, p, o, state) => {
      state.activeTools.set('a', 'read');
      state.activeTools.set('b', 'compare');
      state.activeTools.delete('a');
      assert.deepEqual([...state.activeTools.values()], ['compare']);
      state.toolCalls = 2;
      return { turn: { status: 'completed' }, text: '{}' };
    },
  });
  assert.equal(result, 42);
  assert.equal(calls, 2);
});
