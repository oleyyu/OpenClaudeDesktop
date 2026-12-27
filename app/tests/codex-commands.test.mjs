import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  commandsFor,
  matchCommands,
  parseSessionCommand,
  commandUnavailable,
  commandArgumentHint,
} from '../src/session-command-model.mjs';
import {
  codexModelChoice,
  codexGoalRoute,
  codexSkillToken,
  codexSkillMatches,
  expandCodexPrompt,
  codexShortcut,
} from '../src/codex-commands.mjs';
import { listCodexFeatures } from '../electron/codex-features.cjs';

const ctx = {
  codex: true,
  connected: true,
  current: 'abc',
  hasHistory: true,
  canApprove: true,
  claudeImport: true,
};
test('Codex action names round trip between the menu and composer, including aliases', () => {
  const entries = commandsFor(ctx);
  assert.equal(new Set(entries.map((row) => row.id)).size, entries.length);
  for (const entry of entries) {
    for (const name of [entry.id, ...(entry.aliases ?? [])]) {
      const active = entry.homeOnly ? { ...ctx, current: null } : ctx;
      const parsed = parseSessionCommand('/' + name, active);
      assert.equal(parsed.error, null, name);
      assert.equal(parsed.id, entry.id, name);
      if (!commandUnavailable(entry, active)) assert.equal(matchCommands(name, active)[0].id, entry.id, name);
    }
  }
  assert.equal(parseSessionCommand('/new', ctx).id, 'new');
  assert.equal(parseSessionCommand('/new', {}).id, 'clear');
  assert.equal(parseSessionCommand('/cwd', ctx).id, 'pwd');
  assert.equal(parseSessionCommand('/clean', ctx).id, 'stop');
  assert.equal(parseSessionCommand('/plan one\ntwo', ctx).args, 'one\ntwo');
  assert.equal(parseSessionCommand('/side one\ntwo', ctx).error, null);
  assert.ok(parseSessionCommand('/pwd extra', ctx).error);
  assert.match(commandArgumentHint('/model ', ctx), /--reasoning/);
  assert.equal(parseSessionCommand('/Users/alex/project', ctx), null);
});
test('Codex-only names stay available to other cores and never appear twice', () => {
  const extras = { skills: [{ name: 'side', path: '/tmp/s' }], customCommands: [{ name: 'pin', body: 'x' }] };
  const context = { ...ctx, ...extras };
  assert.ok(parseSessionCommand('/pin', extras).custom);
  assert.ok(parseSessionCommand('/side', extras).skill);
  assert.equal(parseSessionCommand('/side', context).skill, undefined);
  for (const id of ['pin', 'side'])
    assert.equal(matchCommands('', context).filter((row) => row.id === id).length, 1);
  assert.equal(matchCommands('approve', { ...ctx, canApprove: false }).length, 0);
  assert.equal(
    matchCommands('stop', { ...ctx, unsupportedMethods: ['thread/backgroundTerminals/clean'] }).length,
    0,
  );
  assert.equal(matchCommands('archive', { ...ctx, running: true }).length, 0);
  assert.equal(matchCommands('status', { ...ctx, running: true })[0].id, 'status');
  assert.equal(matchCommands('side', { ...ctx, sideQuestions: false }).length, 0);
  assert.equal(matchCommands('worktree', { ...ctx, current: null, worktreeAvailable: false }).length, 0);
  assert.equal(matchCommands('worktree', { ...ctx, current: null, worktreeAvailable: true })[0].id, 'worktree');
});
test('inline model selection validates effort and tier on the requested model before applying', () => {
  const models = [
    {
      model: 'a',
      defaultReasoningEffort: 'low',
      supportedReasoningEfforts: [{ reasoningEffort: 'low' }, { reasoningEffort: 'medium' }],
    },
    {
      model: 'b 2',
      defaultReasoningEffort: 'high',
      supportedReasoningEfforts: [{ reasoningEffort: 'high' }, { reasoningEffort: 'xhigh' }],
      serviceTiers: [{ id: 'priority', name: 'Fast' }],
    },
  ];
  const pick = (input) => codexModelChoice(input, models, 'a', 'medium');
  assert.deepEqual(pick('"b 2" --speed fast --reasoning=xhigh'), { model: 'b 2', effort: 'xhigh', speed: 'fast' });
  assert.deepEqual(pick("--speed=priority 'b 2'"), { model: 'b 2', effort: 'high', speed: 'fast' });
  assert.deepEqual(pick('--reasoning low'), { model: 'a', effort: 'low' });
  assert.deepEqual(pick('--speed standard'), { model: 'a', effort: 'medium', speed: 'standard' });
  for (const bad of [
    'a b',
    '--reasoning=high',
    '--reasoning low --reasoning low',
    '--foo',
    '--speed',
    '--speed Fast',
    'unknown',
    '"a',
    '--',
    'a --reasoning=',
  ])
    assert.throws(() => pick(bad));
});
test('feature discovery follows all pages on the original connection and rejects cursor loops', async () => {
  const original = {};
  let count = 0;
  const owner = {
    connection: original,
    async request(method, params, timeout, connection) {
      assert.equal(method, 'experimentalFeature/list');
      assert.equal(connection, original);
      assert.equal(timeout, 10000);
      count++;
      if (!params.cursor) {
        this.connection = {};
        return { data: [{ name: 'memories' }], nextCursor: '200' };
      }
      assert.equal(params.cursor, '200');
      return { data: [{ name: 'goals', enabled: true }], nextCursor: null };
    },
  };
  assert.deepEqual(
    (await listCodexFeatures(owner, 10000)).data.map((f) => f.name),
    ['memories', 'goals'],
  );
  assert.equal(count, 2);
  await assert.rejects(listCodexFeatures({ request: async () => ({ data: [], nextCursor: 'x' }) }), /cursor/);
});
test('goal control commands never turn into persistent prompts', () => {
  const route = (args, extra = {}) => codexGoalRoute({ name: 'goal', args, persistentAvailable: true, ...extra });
  for (const value of ['pause', 'resume', 'edit', 'edit A\nB', 'clear']) assert.equal(route(value), 'manage');
  assert.equal(route('build'), 'persistent');
  assert.equal(route('build', { currentGoal: { status: 'paused' } }), 'manage');
  assert.equal(route('build', { current: 'id', persistentAvailable: false }), 'manage');
  assert.equal(route('build', { persistentAvailable: false }), 'create');
  assert.equal(route('', { persistentAvailable: false }), 'manage');
  assert.equal(route('build', { name: 'persistent', persistentAvailable: false }), 'unavailable');
  assert.equal(route('build', { name: 'plan' }), null);
});
test('native dollar completions respect the caret and the separate skill namespace', () => {
  const find = (text) => codexSkillToken(text, text.length);
  assert.deepEqual(find('使用 $pl'), { start: 3, end: 6, query: 'pl', dollar: true });
  assert.equal(codexSkillToken('a $s', 4, 2), null);
  assert.equal(codexSkillToken('$skill', 3), null);
  for (const text of ['a$b', '$(command)', '\u005c\u005c$name', '/tmp/$id', '$foo bar'])
    assert.equal(find(text), null);
  const rows = codexSkillMatches(
    [{ name: 'apply', path: 'a' }, { name: 'plan', path: 'b' }, { name: 'plan', path: 'c' }, { name: 'pl' }],
    'PL',
  );
  assert.deepEqual(
    rows.map((x) => x.id),
    ['$plan', '$apply'],
  );
});
test('Codex prompt templates use a separate namespace and interpolate literal arguments once', async (t) => {
  const fs = await import('node:fs/promises'),
    os = await import('node:os'),
    path = await import('node:path');
  const { readCodexPrompts } = await import('../electron/custom-commands.cjs');
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-prompts-'));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  const dir = path.join(home, 'prompts');
  assert.deepEqual(await readCodexPrompts(home), []);
  await fs.mkdir(dir);
  const body = 'check $FILE for $TOPIC $$FOO';
  await fs.writeFile(path.join(dir, 'review.md'), body);
  await fs.symlink(path.join(dir, 'review.md'), path.join(dir, 'other.md'));
  assert.deepEqual(await readCodexPrompts(home), [{ name: 'review', text: body }]);
  const customCommands = [{ name: 'prompts:review', body }];
  const cmd = '/prompts:review FILE="file name" TOPIC=$FILE';
  assert.equal(parseSessionCommand(cmd, { customCommands }).custom, undefined);
  const parsed = parseSessionCommand(cmd, { ...ctx, customCommands });
  assert.equal(parsed.custom.name, 'prompts:review');
  assert.equal(expandCodexPrompt(parsed.custom.body, parsed.args), 'check file name for $FILE $FOO');
  assert.equal(expandCodexPrompt('$2 $1 | $ARGUMENTS | $9', 'a "b c"'), 'b c a | a b c | ');
  assert.throws(() => expandCodexPrompt(body, 'FILE=x'), /TOPIC/);
  assert.throws(() => expandCodexPrompt(body, 'FILE="x'));
});
test('Codex shortcuts require exact modifiers, no IME composition or handled event', () => {
  const event = { code: 'KeyA', metaKey: true, shiftKey: true };
  assert.equal(codexShortcut(event), 'archive');
  for (const extra of [
    { altKey: true },
    { ctrlKey: true },
    { isComposing: true },
    { keyCode: 229 },
    { defaultPrevented: true },
    { metaKey: false },
  ]) {
    assert.equal(codexShortcut({ ...event, ...extra }), null);
  }
  assert.equal(codexShortcut({ code: 'KeyS', metaKey: true, altKey: true }), 'side');
  assert.equal(codexShortcut({ code: 'KeyM', ctrlKey: true, shiftKey: true }), 'reasoning');
});
test('native File accelerators follow the focused Code view and emit one action', async () => {
  const { appMenuTemplate, menuState, sameMenuState } = await import('../electron/app-menu.cjs');
  const base = menuState({ goMenuAreas: [{ id: 'code', label: 'Code', selected: true, items: 'sessions' }] });
  const codex = menuState({ ...base, codex: true });
  assert.equal(sameMenuState(codex, base), false);
  const events = [];
  for (const state of [codex, base]) {
    const items = appMenuTemplate({ sidebarOpen: true, menuState: state, emit: (e) => events.push(e.kind) }).find(
      (i) => i.label === 'File',
    ).submenu;
    for (const accelerator of ['CmdOrCtrl+O', 'CmdOrCtrl+Shift+O']) {
      const rows = items.filter((x) => x.accelerator === accelerator);
      assert.equal(rows.length, 1);
      rows[0].click();
    }
  }
  assert.deepEqual(events, ['open-folder', 'new-session-current', 'open-file', 'open-folder']);
});
test('only remove obsolete host flags on newer native Codex thread requests', async () => {
  const { registerCodexPack } = await import('./codex-pack.mjs');
  registerCodexPack();
  const { CodexClient } = await import('../electron/codex.cjs');
  const client = new CodexClient();
  client.connection = {};
  client.send = ({ id, params }) => client.receive({ id, result: params });
  const config = Object.freeze({
    include_apps_usage_instructions: false,
    include_plugin_usage_instructions: true,
    include_skills_usage_instructions: false,
    model_reasoning_effort: 'high',
  });
  const params = Object.freeze({ config });
  client.serverInfo = { engine: 'codex', userAgent: 'codex/0.177.3' };
  for (const method of ['thread/start', 'thread/resume', 'thread/fork']) {
    const sent = await client.request(method, params);
    assert.deepEqual(sent.config, { include_plugin_usage_instructions: true, model_reasoning_effort: 'high' });
  }
  assert.deepEqual(await client.request('turn/start', params), params);
  client.serverInfo = { engine: 'codex', userAgent: 'codex/0.162.1' };
  assert.deepEqual(await client.request('thread/start', params), params);
  client.serverInfo = { engine: 'deepseek', userAgent: 'bridge/1.0.0' };
  assert.deepEqual(await client.request('thread/start', params), params);
});
test('default-enabled flags do not mute a separate user feature warning', async () => {
  const { defaultModeQuestions, FLAG } = await import('../electron/codex-default-questions.cjs');
  const stages = new Map([
    [FLAG, { stage: 'underDevelopment', enabled: false }],
    ['default', { stage: 'underDevelopment', enabled: true, defaultEnabled: true }],
  ]);
  const config = () => defaultModeQuestions('thread/start', {}, { native: true, stages }).config;
  assert.equal(config().suppress_unstable_features_warning, true);
  stages.set('mine', { stage: 'underDevelopment', enabled: true, defaultEnabled: false });
  assert.equal(config().suppress_unstable_features_warning, undefined);
});

test('desktop command inventory is explicit about unavailable cloud execution', () => {
  const official =
    'approve archive chat cloud cloud-environment compact fast feedback fork goal ide-context init local mcp memories model new persistent pet pin plan project reasoning rename review side status usage worktree'.split(
      ' ',
    );
  const context = { ...ctx, coreCommands: [{ name: 'goal' }, { name: 'init' }] };
  for (const id of official) {
    const parsed = parseSessionCommand('/' + id, context);
    if (['cloud', 'cloud-environment'].includes(id)) {
      assert.match(parsed.error, /cloud execution/);
      assert.deepEqual(matchCommands(id, context), []);
    } else {
      assert.equal(parsed.id, id);
      assert.equal(parsed.error, null, id);
    }
  }
});
