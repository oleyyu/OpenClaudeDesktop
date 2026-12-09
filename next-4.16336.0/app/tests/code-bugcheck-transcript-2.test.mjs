// code-bugcheck-20261208 transcript-2：被 steer 过的回合（同一 turnId 下的第二条 userMessage，Codex turn/steer、
// acp-bridge drainSteer），这一轮的结尾条目（turn_error / task_event / hook_notice）要落在这一轮最后的回复里，
// 不能被提前画到 steer 消息前面。
import test from 'node:test';
import assert from 'node:assert/strict';
import { codeTranscriptEntries } from '../src/code-transcript-entries.mjs';

const user = (id, turnId, text) => ({ id, type: 'userMessage', turnId, content: [{ type: 'text', text }] });
const label = (item) => item.kind === 'text' ? `text:${item.text}` : item.kind === 'tools' ? `tools:${item.tools.map((tool) => tool.name)}` : item.kind;
const shape = (entries) => entries.map((entry) => [entry.author, entry.items.map(label)]);

const steered = [
  user('u1', 't1', 'refactor the parser'),
  { id: 'c1', type: 'commandExecution', turnId: 't1', status: 'completed', command: 'npm test', aggregatedOutput: 'ok' },
  user('u1-steer', 't1', 'also update the docs'),
  { id: 'a1', type: 'agentMessage', turnId: 't1', text: 'Updated the docs and the parser.' },
];
const tail = {
  turnErrors: { t1: { message: 'stream disconnected', at: Date.UTC(2026, 11, 8) } },
  taskEvents: new Map([['t1', [{ taskKey: 'bash:c9', taskType: 'local_bash', status: 'completed', description: 'npm run watch' }]]]),
  hookNotices: [{ id: 'h1', turnId: 't1', message: 'Stop hook failed', level: 'warning' }],
};

test('transcript-2: a steered turn keeps its turn_error / task_event / hook_notice at the end of the turn', () => {
  assert.deepEqual(shape(codeTranscriptEntries(steered, tail)), [
    ['user', ['text:refactor the parser']],
    ['assistant', ['tools:Bash']],
    ['user', ['text:also update the docs']],
    ['assistant', ['text:Updated the docs and the parser.', 'hook_notice', 'task_event', 'turn_error']],
  ]);
});

test('transcript-2: a steer while the turn is still responding does not pin the turn\'s hook notice before the steer', () => {
  const entries = codeTranscriptEntries(steered, { hookNotices: tail.hookNotices, responding: true, activeTurnId: 't1' });
  const steerAt = entries.findIndex((entry) => entry.author === 'user' && entry.items.some((item) => item.text === 'also update the docs'));
  const noticeAt = entries.findIndex((entry) => entry.items.some((item) => item.kind === 'hook_notice'));
  assert.ok(steerAt >= 0 && noticeAt > steerAt, JSON.stringify(shape(entries)));
});

test('transcript-2: a new turn\'s prompt still closes the previous turn with its end-of-turn items', () => {
  const items = [...steered, user('u2', 't2', 'next'), { id: 'a2', type: 'agentMessage', turnId: 't2', text: 'Next done.' }];
  assert.deepEqual(shape(codeTranscriptEntries(items, tail)), [
    ['user', ['text:refactor the parser']],
    ['assistant', ['tools:Bash']],
    ['user', ['text:also update the docs']],
    ['assistant', ['text:Updated the docs and the parser.', 'hook_notice', 'task_event', 'turn_error']],
    ['user', ['text:next']],
    ['assistant', ['text:Next done.']],
  ]);
});
