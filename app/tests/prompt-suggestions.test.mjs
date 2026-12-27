import test from 'node:test';
import assert from 'node:assert/strict';
import { createPromptSuggestions } from '../electron/prompt-suggestions.mjs';

const flush = () => new Promise(resolve => setImmediate(resolve));
function fixture() {
  const calls = [], events = [];
  const { observe, clear } = createPromptSuggestions({
    eligible: id => id !== 'off',
    run: (prompt, options) => new Promise(resolve => calls.push({ prompt, options, resolve })),
    emit: event => events.push(event),
  });
  function send(method, threadId, turnId, item, status) {
    observe({ method, params: { threadId, turn: { id: turnId, status }, item } });
  }
  function reply(id, turn, status = 'completed') {
    send('turn/started', id, turn);
    send('item/completed', id, turn, { type: 'userMessage', content: [{ type: 'text', text: '<system-reminder>hidden</system-reminder>修好了吗' }] });
    send('item/completed', id, turn, { type: 'agentMessage', text: '已经修好，还没跑测试。' });
    send('turn/completed', id, turn, null, status);
  }
  return { calls, events, reply, clear, send };
}
test('completed turns predict once from visible text and target their own session', async () => {
  const { calls, events, reply, send } = fixture();
  reply('off', '1');
  reply('a', '2', 'interrupted');
  reply('a', '3', 'failed');
  reply('b', '4');
  send('turn/completed', 'b', '4', null, 'completed');
  assert.equal(calls.length, 1);
  assert.match(calls[0].prompt, /修好了吗.*还没跑测试/);
  assert.doesNotMatch(calls[0].prompt, /hidden/);
  calls[0].resolve('{"suggestion":"跑一下测试"}');
  await flush();
  assert.deepEqual(events, [{ kind: 'notification', method: 'codeDesktop/promptSuggestion', params: { threadId: 'b', turnId: '4', suggestion: '跑一下测试' } }]);
});
test('a new turn and disabling predictions abort pending work and discard late answers', async () => {
  const { calls, events, reply, clear } = fixture();
  reply('a','1');
  reply('a','2');
  assert.ok(calls[0].options.signal.aborted);
  clear();
  assert.ok(calls[1].options.signal.aborted);
  for (const call of calls) call.resolve('{"suggestion":"late"}');
  await flush();
  assert.deepEqual(events, []);
});
test('empty, malformed and multiline predictions stay invisible', async () => {
  const { calls, events, reply } = fixture();
  for (const answer of ['no', '{"suggestion":""}', JSON.stringify({suggestion:'a\nb'})]) {
    reply('a',answer);
    calls.at(-1).resolve(answer);
    await flush();
  }
  assert.deepEqual(events, []);
});
