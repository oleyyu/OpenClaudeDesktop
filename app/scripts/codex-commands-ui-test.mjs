// Build the renderer, then run with Node on macOS. Uses a real 0.177.3
// app-server and a deterministic, loopback-only Responses fixture.
import { _electron as electron } from '../../tools/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { fillComposer } from './composer-test-helpers.mjs';
import { execFileSync } from 'node:child_process';
const root = path.join(import.meta.dirname, '..'),
  profile = await fs.mkdtemp(path.join(os.tmpdir(), 'oc-ui-')),
  workspace = path.join(profile, 'project'),
  home = path.join(profile, 'codex');
import { workflowFixture } from './codex-workflow-ui-fixture.mjs';
const fixture = workflowFixture(process.argv.find((x) => x.startsWith('--flow='))?.slice(7));
const requests = [];
const server = http.createServer(async (req, res) => {
  if (req.method !== 'POST' || !req.url.startsWith('/v1/responses')) {
    res.writeHead(404);
    res.end('{}');
    return;
  }
  let body = '';
  for await (const ch of req) body += ch;
  const data = JSON.parse(body),
    input = JSON.stringify(data.input ?? []);
  const n = requests.push({
    model: data.model,
    effort: data.reasoning?.effort,
    tier: data.service_tier,
    plan: input.includes('# Plan Mode'),
    input,
  });
  if (n > 50) {
    res.writeHead(400);
    res.end('{}');
    return;
  }
  console.log('POST', n, data.model, data.reasoning?.effort, data.service_tier, 'plan', requests.at(-1).plan);
  const scripted = await fixture?.next(data, input, n);
  const answer = scripted?.answer ?? 'Verified response ' + n;
  requests.at(-1).answer = answer;
  const item = scripted?.item ?? {
    id: 'msg_' + n,
    type: 'message',
    role: 'assistant',
    status: 'completed',
    content: [{ type: 'output_text', text: answer, annotations: [] }],
  };
  const response = {
    id: 'resp_' + n,
    object: 'response',
    status: 'completed',
    output: [item],
    usage: {
      input_tokens: 1234,
      output_tokens: 23,
      total_tokens: 1257,
      input_tokens_details: { cached_tokens: 0 },
      output_tokens_details: { reasoning_tokens: 0 },
    },
  };
  if (!data.stream) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(response));
    return;
  }
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const emit = (type, fields) =>
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...fields }) + '\n\n');
  emit('response.created', { response: { ...response, output: [], status: 'in_progress' } });
  emit('response.output_item.added', {
    output_index: 0,
    item: { ...item, status: 'in_progress', content: [] },
  });
  if (item.type !== 'message') {
    emit('response.output_item.done', { output_index: 0, item });
    emit('response.completed', { response });
    res.end();
    return;
  }
  emit('response.content_part.added', {
    output_index: 0,
    content_index: 0,
    item_id: item.id,
    part: { type: 'output_text', text: '', annotations: [] },
  });
  for (const delta of [answer.slice(0, 4), answer.slice(4)].filter(Boolean)) {
    emit('response.output_text.delta', { output_index: 0, content_index: 0, item_id: item.id, delta });
    await new Promise((r) => setTimeout(r, 90));
  }
  emit('response.output_item.done', { output_index: 0, item });
  emit('response.completed', { response });
  res.end();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
let app;
const evidence = process.env.CODEX_UI_EVIDENCE;
try {
  if (evidence) await fs.mkdir(evidence, { recursive: true });
  await fs.mkdir(path.join(profile, 'test-user'));
  await fs.mkdir(path.join(profile, 'desktop'));
  await fs.mkdir(workspace);
  await fs.mkdir(home);
  await fs.mkdir(path.join(home, 'prompts'));
  await fs.writeFile(
    path.join(home, 'prompts', 'focus.md'),
    '---\ndescription: Focus the review\nargument-hint: AREA="topic"\n---\nFOCUS_MARKER_7107 $AREA.',
  );
  const skillDir = path.join(home, 'skills', 'qa-check');
  await fs.mkdir(skillDir, { recursive: true });
  await fs.writeFile(
    path.join(skillDir, 'SKILL.md'),
    '---\nname: qa-check\ndescription: Inspect the demo project\n---\nQA_SKILL_MARKER_8675',
  );
  const git = (...args) =>
    execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
      cwd: workspace,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, HOME: path.join(profile, 'test-user'), GIT_CONFIG_NOSYSTEM: '1' },
    });
  git('init', '-q');
  git(
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=fixture@example.invalid',
    'commit',
    '--allow-empty',
    '-qm',
    'initial',
  );
  const trees = path.join(profile, 'qa-trees');
  await fs.mkdir(trees);
  const write = (n, v) => fs.writeFile(path.join(profile, 'desktop', n + '.json'), JSON.stringify(v));
  const binary = process.env.CODEX_INTEGRATION_BINARY || path.join(process.env.HOME, '.local/bin/codex');
  const env = {
    ...process.env,
    HOME: path.join(profile, 'test-user'),
    TMPDIR: profile,
    CODE_DESKTOP_DATA: path.join(profile, 'desktop'),
    CODEX_HOME: home,
    CODE_DESKTOP_CORE_SYSTEM_PATHS: binary,
    CODE_DESKTOP_CORE: 'codex',
  };
  for (const k of [
    'CODEX_BINARY',
    'ELECTRON_RUN_AS_NODE',
    'CODE_DESKTOP_DEV_URL',
    'OPENAI_API_KEY',
    'OPENAI_BASE_URL',
    'CODEX_API_KEY',
  ])
    delete env[k];
  env.OPENAI_BASE_URL = 'http://127.0.0.1:1/v1';
  await fs.writeFile(
    path.join(home, 'config.toml'),
    `model_provider = "local_qa"
model = "gpt-6.3-astra"
web_search = "disabled"
[model_providers.local_qa]
name = "Local QA"
base_url = "http://127.0.0.1:${server.address().port}/v1"
wire_api = "responses"
[projects.${JSON.stringify(workspace)}]
trust_level = "trusted"
`,
  );
  await write('preferences', {
    cwd: workspace,
    worktreeLocation: 'custom',
    worktreeDirectory: trees,
    locale: process.env.UI_LANG || 'zh-CN',
    core: 'codex',
    theme: process.env.UI_THEME || 'light',
    mode: 'code',
    model: 'gpt-6.3-astra',
    permission: 'ask',
    ...(fixture ? { workflowRules: { allow: ['*'] } } : {}),
    threadIds: [],
    sidebarWidth: 270,
    onboarded: true,
  });
  app = await electron.launch({
    executablePath: path.join(root, 'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'),
    args: [root],
    env,
    cwd: root,
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('PAGE ERROR', e.message);
  });
  const snap = async (name) => {
    if (evidence) await page.screenshot({ path: path.join(evidence, name + '.png'), scale: 'css' });
  };
  const editor = page.locator('[contenteditable=true]:visible').first();
  const fill = (text) => fillComposer(page, editor, text);
  const value = async (expected) =>
    page.waitForFunction(([node, value]) => node.value === value, [await editor.elementHandle(), expected]);
  const send = async (text) => {
    console.log('send', text);
    await fill(text);
    await editor.press('Enter');
    await value('');
  };
  const shown = (text) => page.getByText(text).first().waitFor({ state: 'visible' });
  const reply = async (text, check) => {
    const before = requests.length;
    await send(text);
    const start = Date.now();
    while (!requests.slice(before).some(check) && Date.now() - start < 9000) await page.waitForTimeout(50);
    const request = requests.slice(before).find(check);
    assert.ok(request, 'Expected request for ' + text);
    await shown(request.answer);
    // Wait for the last delta to commit and the turn controls to settle.
    await page.waitForTimeout(350);
  };
  try {
    await editor.waitFor();
    const pet = page.locator('[data-quiet-clawd]');
    await pet.waitFor({ state: 'attached' });
    await send('/pet');
    await pet.waitFor({ state: 'detached' });
    await send('/pet');
    await pet.waitFor({ state: 'attached' });
    await fill('/rea');
    await shown('reasoning');
    await snap('01-commands');
    await editor.press('Escape');
    await send('/worktree');
    if (fixture) await fixture.verify({ send, shown, snap, page });
    else if (process.argv.includes('--speed')) {
      await send('/local');
      await send('/model gpt-6.2-sol --reasoning medium');
      await reply(
        'BASE_505',
        (r) =>
          r.effort === 'medium' &&
          r.input.includes('BASE_505') &&
          r.model === 'gpt-6.2-sol' &&
          r.tier !== 'priority',
      );
      await send('/rename SPEED_505');
      await shown('SPEED_505');
      await send('/model gpt-6.3-astra --speed fast --reasoning high');
      await reply(
        'FAST_505',
        (r) => r.input.includes('FAST_505') && r.model === 'gpt-6.3-astra' && r.tier === 'priority',
      );
      const prefs = async () =>
        JSON.parse(await fs.readFile(path.join(profile, 'desktop', 'preferences.json'), 'utf8'));
      const current = await prefs();
      console.log('defaults', current.model, current.speed, current.fastMode);
      await send('/new');
      await reply('OTHER_505', (r) => r.effort === 'high' && r.input.includes('OTHER_505'));
      const other = requests.find((r) => r.effort === 'high' && r.input.includes('OTHER_505'));
      console.log('new session tier', other.tier);
      assert.notEqual(other.tier, 'priority');
      assert.equal(current.model, 'gpt-6.2-sol');
      await send('/resume SPEED_505');
      await shown('FAST_505');
      await reply('BACK_505', (r) => r.input.includes('BACK_505') && r.tier === 'priority');
      await send('/fast off');
      await reply('NORMAL_505', (r) => r.input.includes('NORMAL_505') && r.tier !== 'priority');
      await send('/fast on');
      await reply('FAST_AGAIN_505', (r) => r.input.includes('FAST_AGAIN_505') && r.tier === 'priority');
      assert.notEqual((await prefs()).speed, 'fast');
      console.log('PASS session speed isolation');
    } else if (process.argv.includes('--worktree')) {
      await send('/model gpt-6.3-astra --reasoning high');
      await reply('TREE_PROBE', (r) => r.input.includes('TREE_PROBE') && r.effort === 'high');
      const paths = git('worktree', 'list', '--porcelain')
        .split('\n')
        .filter((line) => line.startsWith('worktree '))
        .map((line) => line.slice(9));
      assert.equal(paths.length, 2);
      assert.ok(paths[1].startsWith((await fs.realpath(profile)) + '/'));
      assert.ok(
        requests.some((r) => r.input.includes('TREE_PROBE') && r.input.includes(path.basename(paths[1]))),
      );
      await send('/status');
      await shown(/1,257/);
      await snap('08-worktree');
      console.log('PASS isolated Git worktree');
    } else {
      await send('/local');
      await send('/model gpt-6.3-astra --reasoning high');
      const contextDir = path.join(profile, 'openclaude-vscode-' + process.getuid());
      await fs.mkdir(contextDir, { mode: 0o700 });
      const snapshot = path.join(contextDir, 'context-' + crypto.randomUUID() + '.json');
      await fs.writeFile(path.join(workspace, 'sample.ts'), 'SECRET_EDITOR_CONTENT');
      await fs.writeFile(
        snapshot,
        JSON.stringify({
          root: await fs.realpath(workspace),
          relative: 'sample.ts',
          start: 2,
          end: 3,
          at: Date.now(),
        }),
        { mode: 0o600 },
      );
      await send('/ide-context');
      await shown('sample.ts:2–3');
      assert.ok(
        await page
          .locator('.codex-ide-preview')
          .evaluate((node) => parseFloat(getComputedStyle(node).marginBottom) >= 38),
      );
      await snap('01c-ide');
      await fill('Check $qa');
      const skill = page.getByRole('menuitem', { name: /\$qa-check/ });
      await skill.waitFor();
      await editor.press('Tab');
      await value('Check $qa-check ');
      await reply(
        'Check $qa-check UI_SMOKE_TEST',
        (r) =>
          r.input.includes('UI_SMOKE_TEST') &&
          r.effort === 'high' &&
          r.input.includes('QA_SKILL_MARKER_8675') &&
          r.input.includes('sample.ts') &&
          r.input.includes('startLine') &&
          !r.input.includes('SECRET_EDITOR_CONTENT'),
      );
      assert.doesNotMatch(await page.locator('body').innerText(), /DeepSeek (回复|responded)/);
      await fs.unlink(snapshot);
      await page.locator('.codex-ide-preview').waitFor({ state: 'detached' });
      await editor.press('Control+Shift+M');
      await page.locator('.sm-effort-description').first().waitFor();
      await snap('01b-effort');
      await page.keyboard.press('Escape');
      await send('/pin');
      await send('/pin');
      await send('/status');
      await shown(/1,257/);
      await shown(/0\.177\.3/);
      await snap('02-status');
      await reply('/plan UI_PLAN_TEST', (r) => r.plan && r.input.includes('UI_PLAN_TEST'));
      await send('/plan');
      await editor.focus();
      await page.keyboard.insertText('!printf UI_SHELL_OK');
      await value('printf UI_SHELL_OK');
      await editor.press('Enter');
      await value('');
      await shown('UI_SHELL_OK');
      await snap('03-shell');
      await reply(
        '/prompts:focus AREA="edge cases"',
        (r) => r.input.includes('FOCUS_MARKER_7107 edge cases.') && !r.input.includes('/prompts:focus'),
      );
      await reply('/side SIDE_PROBE_832', (r) => r.input.includes('SIDE_PROBE_832'));
      await snap('03b-side');
      assert.equal(await page.getByText(/btw: SIDE_PROBE_832/).count(), 0);
      await page.getByRole('button', { name: /关闭侧聊|Close side chat/ }).click();
      await send('/rename Codex QA');
      await shown('Codex QA');
      await send('/fork');
      await shown(/(分叉：|Fork of )Codex QA/);
      await send('/new');
      await send('/resume Codex QA');
      await shown('UI_SHELL_OK');
      await reply(
        '/persistent LONG_TASK_SAMPLE',
        (r) =>
          r.input.includes('LONG_TASK_SAMPLE') &&
          !r.input.includes('SIDE_PROBE_832') &&
          r.effort === 'disabled',
      );
      await send('/new');
      await send('/model gpt-6.2-sol --reasoning medium');
      await send('/goal TRACK_SAMPLE');
      const bar = page.locator('.codex-goal'),
        active = page.locator('.codex-goal[data-state=active]'),
        paused = page.locator('.codex-goal[data-state=paused]');
      await active.waitFor();
      await active.getByText('TRACK_SAMPLE').waitFor();
      await active.getByRole('button', { name: /^(Pause|暂停)$/ }).click();
      await paused.waitFor();
      assert.ok(await paused.evaluate((node) => parseFloat(getComputedStyle(node).marginBottom) >= 38));
      await snap('04-goal');
      await send('/goal edit EDITED_SAMPLE');
      await paused.getByText('EDITED_SAMPLE').waitFor();
      await send('/reasoning high');
      const beforeResume = requests.length;
      await send('/goal resume');
      await active.waitFor();
      const started = Date.now();
      while (
        !requests.slice(beforeResume).some((r) => r.effort === 'high' && r.input.includes('EDITED_SAMPLE')) &&
        Date.now() - started < 5000
      )
        await page.waitForTimeout(60);
      await send('/goal pause');
      assert.ok(
        requests.slice(beforeResume).some((r) => r.effort === 'high' && r.input.includes('EDITED_SAMPLE')),
      );
      await paused.waitFor();
      await fill('UNSENT_DRAFT');
      await paused.getByRole('button', { name: /^(Clear|清除)$/ }).click();
      await paused.getByRole('button', { name: /^(Clear goal|清除目标)$/ }).click();
      await bar.waitFor({ state: 'detached' });
      await value('UNSENT_DRAFT');
      assert.ok(
        requests.some(
          (r) => r.model === 'gpt-6.2-sol' && r.effort === 'medium' && r.input.includes('TRACK_SAMPLE'),
        ),
      );
      await send('/new');
      await send('/chat');
      await shown(/chat-[A-Za-z0-9]{6}/);
      await snap('05-standalone');
      await reply(
        'STANDALONE_514',
        (r) => r.input.includes('STANDALONE_514') && r.input.includes('standalone-chats'),
      );
      await send('/status');
      await shown(/standalone-chats/);
      await send('/reasoning high');
      await send('/fast on');
      await reply(
        'AFTER_CHANGE_730',
        (r) =>
          r.input.includes('AFTER_CHANGE_730') &&
          r.effort === 'high' &&
          r.tier === 'priority' &&
          !r.input.includes('SIDE_PROBE_832'),
      );
      await send('/fast off');
      await reply(
        '/review REVIEW_TARGET_641',
        (r) => r.input.includes('REVIEW_TARGET_641') && r.tier !== 'priority',
      );
      await snap('06-review');
      assert.ok(requests.some((r) => r.input.includes('REVIEW_TARGET_641')));
      const count = requests.length;
      await send('/compact');
      await shown(/Compacted session|已压缩会话/);
      await snap('07-compact');
      assert.ok(requests.length > count, 'Expected a compaction request');
      await send('/archive');
      await shown(/(新建会话|New session)/);
      // The title helper sees the same user prompt and returns no chat bubble.
      await send('/reasoning medium');
      await reply('/init', (r) => r.effort === 'medium' && r.input.includes('Create a file named AGENTS.md'));
    }
    assert.deepEqual(errors, []);
    console.log('PASS Electron / Codex');
  } catch (error) {
    await snap('failure');
    console.error((await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(-950));
    throw error;
  }
} finally {
  try {
    await app?.close();
  } finally {
    server.close();
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}
