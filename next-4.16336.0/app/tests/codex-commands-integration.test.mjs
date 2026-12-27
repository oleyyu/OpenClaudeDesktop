// CODEX_INTEGRATION=1 node --test tests/codex-commands-integration.test.mjs
// No account or model: materialize the isolated transcript with a shell turn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { CodexClient } from '../electron/codex.cjs';
import { listCodexFeatures } from '../electron/codex-features.cjs';
import { registerCodexPack } from './codex-pack.mjs';
import { goalCommandRequest } from '../src/goal-model.mjs';
registerCodexPack();

const binary = process.env.CODEX_INTEGRATION_BINARY || path.join(os.homedir(), '.local/bin/codex');
const skip = process.env.CODEX_INTEGRATION !== '1' || !fs.existsSync(binary);
test(
  'real Codex command lifecycle, saved history, goal edits and terminal cleanup',
  { skip, timeout: 60000 },
  async (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-lifecycle-'));
    const cwd = fs.realpathSync(root);
    const env = {
      CODEX_HOME: path.join(cwd, 'home'),
      OPENAI_API_KEY: '',
      OPENAI_BASE_URL: 'http://127.0.0.1:1/v1',
    };
    fs.mkdirSync(env.CODEX_HOME);
    const create = () => new CodexClient({ binary, serverCwd: cwd, env });
    let c = create();
    t.after(async () => {
      await c.stopAndWait();
      fs.rmSync(root, { recursive: true, force: true });
    });
    const request = (method, params) => c.request(method, params, 10000);
    await c.start();
    const { data } = await listCodexFeatures(c);
    assert.ok(data.some((flag) => flag.name === 'goals' && flag.enabled));
    const { thread } = await request('thread/start', { cwd, approvalPolicy: 'never', sandbox: 'read-only' });
    const threadId = thread.id;
    const shell = async (text) => {
      const done = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Missing shell completion')), 8000);
        const listener = (e) => {
          if (e.method !== 'turn/completed' || e.params.threadId !== threadId) return;
          c.off('event', listener);
          clearTimeout(timer);
          resolve(e.params.turn);
        };
        c.on('event', listener);
      });
      const [, turn] = await Promise.all([
        request('thread/shellCommand', { threadId, command: 'printf ' + text }),
        done,
      ]);
      assert.equal(turn.status, 'completed');
    };
    await shell('first');
    const catalog = (await request('model/list', { limit: 100 })).data;
    const model = catalog.find((entry) => entry.isDefault) ?? catalog[0];
    assert.ok(model?.model);
    await request('thread/settings/update', { threadId, model: model.model, serviceTier: null });
    await shell('second');
    await request('thread/name/set', { threadId, name: 'Codex lifecycle' });
    const history = async () => (await request('thread/read', { threadId, includeTurns: true })).thread;
    const before = await history();
    assert.equal(before.turns.length, 2);
    assert.equal(before.turns[0].items[0].type, 'commandExecution');
    assert.match(before.turns[0].items[0].aggregatedOutput, /first/);
    await request('thread/backgroundTerminals/clean', { threadId });
    assert.deepEqual((await request('thread/backgroundTerminals/list', { threadId })).data, []);
    const goal = async (args, current) => {
      const { method, params } = goalCommandRequest(args, threadId, current);
      return (await request(method, { ...params, origin: 'user' })).goal;
    };
    await request('thread/goal/set', { threadId, objective: 'Stay paused', status: 'paused', origin: 'user' });
    assert.equal((await goal('')).status, 'paused');
    assert.equal((await goal('edit Still paused', { status: 'paused' })).objective, 'Still paused');
    await goal('clear');
    assert.equal(await goal(''), null);
    const fork = await request('thread/fork', { threadId, cwd, sandbox: 'read-only', approvalPolicy: 'never' });
    assert.notEqual(fork.thread.id, threadId);
    await request('thread/revert', { threadId, beforeTurnId: before.turns[1].id });
    assert.equal((await history()).turns.length, 1);
    await c.stopAndWait();
    c = create();
    await c.start();
    const resumed = await request('thread/resume', { threadId, excludeTurns: true });
    assert.equal(resumed.thread.id, threadId);
    assert.equal(resumed.thread.name, 'Codex lifecycle');
    assert.equal((await history()).turns.length, 1);
    await request('thread/archive', { threadId });
    const archived = await request('thread/list', { archived: true, limit: 20, modelProviders: [] });
    assert.ok(archived.data.some((entry) => entry.id === threadId));
    await request('thread/unarchive', { threadId });
    assert.equal((await history()).id, threadId);
  },
);
