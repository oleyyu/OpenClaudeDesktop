import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { setImmediate } from 'node:timers/promises';
import { guestWorkdir } from '../electron/cowork-runtime/session-paths.mjs';
import { CoworkSessions } from '../electron/cowork-runtime/session-service.mjs';

async function fixture(t, extra = {}) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cowork-session-'));
  t.after(() => fs.rm(dataDir, { recursive: true, force: true }));
  const host = new EventEmitter(), calls = [], events = [];
  host.request = async (method, params) => { calls.push({ method, params }); return {}; };
  host.stop = async () => {};
  const settings = { dataDir, host, provider: async model => ({ model: model || 'test', env: { ANTHROPIC_API_KEY: 'fixture-secret' } }),
    approveFolder: async cwd => { if (cwd !== dataDir) throw new Error('Unknown folder.'); return cwd; },
    // cwd = dataDir is a fixture shortcut (the real app's dataDir is userData, which folder policy refuses: bugcheck #39).
    approval: async () => ({ decision: 'decline' }), emit: event => events.push(event), mountRefusal: async () => null, ...extra };
  const service = new CoworkSessions(settings);
  const started = await service.request('thread/start', { cwd: dataDir, model: 'test' });
  const id = started.thread.id;
  const turn = () => service.request('turn/start', { threadId: id, input: [{ type: 'text', text: 'Do work' }] });
  const message = record => host.emit('event', { event: 'message', sessionId: id, record });
  return { service, settings, dataDir, host, calls, events, id, turn, message };
}

test('Cowork starts lazily, persists ownership and never writes provider credentials to session records', async t => {
  const f = await fixture(t);
  assert.equal(f.calls.length, 0);
  const result = await f.turn(); await setImmediate();
  assert.equal(result.turn.status, 'inProgress');
  assert.equal(f.calls[0].method, 'open'); assert.equal(f.calls[0].params.resume, false);
  assert.equal(f.calls[1].method, 'send');
  const stored = await fs.readFile(f.service.file(f.id), 'utf8');
  assert.equal(stored.includes('fixture-secret'), false); assert.equal(JSON.parse(stored).engine, 'cowork-vm');
  f.message({ type: 'system', subtype: 'init', session_id: f.calls[0].params.sdkSessionId });
  f.message({ type: 'result', subtype: 'success', is_error: false, result: 'Done' });
  assert.equal(f.events.at(-1).method, 'turn/completed');
  assert.equal(f.events.at(-1).params.turn.status, 'completed');
  await f.turn(); await setImmediate();
  assert.equal(f.calls.filter(call => call.method === 'open').at(-1).params.resume, true);
  await f.service.stop();
});

test('streamed and final text reconcile into one item and guest deliverable links map to the host folder', async t => {
  const f = await fixture(t); await f.turn(); await setImmediate();
  f.message({ type: 'stream_event', event: { type: 'message_start', message: { id: 'm' } } });
  f.message({ type: 'stream_event', event: { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } } });
  f.message({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '你好' } } });
  f.message({ type: 'assistant', message: { id: 'm', content: [{ type: 'text', text: `你好 [report](${guestWorkdir(f.id)}/outputs/report.md)` }] } });
  f.message({ type: 'result', subtype: 'success', is_error: false, result: 'duplicate final' });
  const { thread } = await f.service.request('thread/read', { threadId: f.id });
  const replies = thread.turns[0].items.filter(item => item.type === 'agentMessage');
  assert.equal(replies.length, 1); assert.equal(replies[0].phase, 'final_answer');
  assert.ok(replies[0].text.includes(`${f.dataDir}/outputs/report.md`));
  assert.equal(f.events.filter(event => event.method === 'item/agentMessage/delta').length, 1);
});

test('tool inputs, approvals and results reach the existing app protocol', async t => {
  const approvals = [];
  const f = await fixture(t, { approval: async (...args) => { approvals.push(args); return { decision: 'accept' }; } });
  await f.turn(); await setImmediate();
  f.message({ type: 'assistant', message: { id: 'm', content: [{ type: 'tool_use', id: 't', name: 'Write', input: { file_path: 'report.md' } }] } });
  f.host.emit('event', { event: 'approval', sessionId: f.id, id: `${f.id}:p`, request: { tool_name: 'Write', tool_use_id: 't', input: { file_path: 'report.md' } } });
  await setImmediate();
  assert.equal(approvals[0][0], 'item/commandExecution/requestApproval');
  assert.equal(f.calls.at(-1).params.response.behavior, 'allow');
  f.message({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't', content: 'saved' }] } });
  const tool = f.events.findLast(event => event.method === 'item/completed').params.item;
  assert.equal(tool.success, true); assert.equal(tool.contentItems[0].text, 'saved');
  f.message({ type: 'result', subtype: 'success', is_error: false });
});

test('stop targets the exact turn, revokes pending approval, and late prior-turn events cannot finish a new turn', async t => {
  let approvalSignal;
  const f = await fixture(t, { approval: async (_method, _params, { signal }) => { approvalSignal = signal; return new Promise(resolve => signal.addEventListener('abort', () => resolve(null), { once: true })); } });
  const first = await f.turn(); await setImmediate();
  f.host.emit('event', { event: 'approval', sessionId: f.id, id: `${f.id}:p`, request: { tool_name: 'Write', tool_use_id: 't', input: {} } });
  await assert.rejects(f.service.request('turn/interrupt', { threadId: f.id, turnId: 'old' }), /changed/);
  await f.service.request('turn/interrupt', { threadId: f.id, turnId: first.turn.id });
  assert.equal(approvalSignal.aborted, true);
  const second = await f.turn(); await setImmediate();
  f.host.emit('event', { event: 'message', sessionId: f.id, turnId: first.turn.id, record: { type: 'result', subtype: 'success' } });
  assert.equal(f.service.live.get(f.id).turn.id, second.turn.id);
  await f.service.stop();
});

test('interrupted process state recovers from disk without booting and never resumes under a different SDK identity', async t => {
  const f = await fixture(t); await f.turn(); await setImmediate();
  const reopened = new CoworkSessions({ ...f.settings, host: new EventEmitter() });
  const restored = await reopened.request('thread/resume', { threadId: f.id });
  assert.equal(restored.thread.turns[0].status, 'interrupted');
  f.message({ type: 'system', subtype: 'init', session_id: 'foreign-session' });
  assert.equal(f.service.live.has(f.id), false);
  assert.match(f.events.at(-1).params.turn.error.message, /identity/);
});

test('task failure, duplicate sends and unsupported attachments are explicit', async t => {
  const f = await fixture(t); await f.turn(); await setImmediate();
  await assert.rejects(f.turn(), /already running/);
  await assert.rejects(f.service.request('thread/delete', { threadId: f.id }), /Stop/);
  f.message({ type: 'result', subtype: 'error_during_execution', is_error: true, errors: ['failed to write'] });
  assert.equal(f.events.at(-1).params.turn.status, 'failed');
  await assert.rejects(f.service.request('turn/start', { threadId: f.id, input: [{ type: 'localImage', path: '/other/image.png' }] }), /selected folder/);
  await f.service.request('thread/archive', { threadId: f.id });
  await f.service.request('thread/unarchive', { threadId: f.id });
  await f.service.request('thread/delete', { threadId: f.id });
  await assert.rejects(f.service.request('thread/read', { threadId: f.id }), /could not be read/);
});

test('Cowork questions, plan steps and actual output files populate the existing UI contracts', async t => {
  const f = await fixture(t, { approval: async (method, params) => {
    assert.equal(method, 'item/tool/requestUserInput'); assert.equal(params.questions[0].question, 'Which format?');
    return { answers: { '0': { answers: ['Markdown'] } } };
  } });
  await f.turn(); await setImmediate();
  f.host.emit('event', { event: 'approval', sessionId: f.id, id: `${f.id}:q`, request: { tool_name: 'AskUserQuestion', tool_use_id: 'question',
    input: { questions: [{ question: 'Which format?', header: 'Format', options: [{ label: 'Markdown', description: 'Text document' }] }] } } });
  await setImmediate(); assert.deepEqual(f.calls.at(-1).params.response.updatedInput.answers, { 'Which format?': 'Markdown' });
  f.message({ type: 'assistant', message: { id: 'm', content: [{ type: 'tool_use', id: 'plan', name: 'TodoWrite', input: { todos: [{ content: 'Write report', status: 'in_progress' }] } }] } });
  assert.deepEqual(f.events.findLast(event => event.method === 'turn/plan/updated').params.plan, [{ step: 'Write report', status: 'inProgress' }]);
  await fs.mkdir(path.join(f.dataDir, 'outputs')); await fs.writeFile(path.join(f.dataDir, 'outputs/report.md'), 'Report');
  f.message({ type: 'result', subtype: 'success', is_error: false });
  const item = f.events.find(event => event.method === 'item/completed' && event.params.item.tool === 'present').params.item;
  assert.equal(item.codeDesktop.deliverables[0].path, path.join(f.dataDir, 'outputs/report.md'));
  const restored = await f.service.request('thread/read', { threadId: f.id }); assert.equal(restored.thread.historyMode, 'legacy');
});

// R4i-cowork CW2 (X2 CW-2): the host rewindSessionV2 — fixture transcripts and the injected host only.
import { sessionConfigDir, REWIND_SEND_RACE, REWIND_FORK_REFUSED } from '../electron/cowork-runtime/rewind-chain.mjs';

async function conversation(f, texts) {
  for (const text of texts) {
    await f.service.request('turn/start', { threadId: f.id, input: [{ type: 'text', text }] }); await setImmediate();
    const open = f.calls.filter(call => call.method === 'open').at(-1).params;
    f.message({ type: 'system', subtype: 'init', session_id: open.sdkSessionId });
    f.message({ type: 'assistant', uuid: `a-${text}`, message: { id: `m-${text}`, stop_reason: 'end_turn', content: [{ type: 'text', text: `Reply ${text}` }] } });
    f.message({ type: 'result', subtype: 'success', is_error: false });
  }
  const { thread } = await f.service.request('thread/read', { threadId: f.id });
  return thread.turns.map(turn => turn.items[0].id);
}
async function transcript(f, uuids, texts, sdkSessionId = f.service.rows.get(f.id).sdkSessionId) {
  const dir = path.join(sessionConfigDir(f.dataDir, f.id), 'projects', '-sessions-cw-x-mnt-work');
  await fs.mkdir(dir, { recursive: true });
  const lines = uuids.flatMap((uuid, index) => [
    { type: 'user', uuid, parentUuid: index ? `a-${texts[index - 1]}` : null, message: { role: 'user', content: [{ type: 'text', text: texts[index] }] } },
    { type: 'assistant', uuid: `a-${texts[index]}`, parentUuid: uuid, message: { content: [{ type: 'text', text: `Reply ${texts[index]}` }] } }]);
  await fs.writeFile(path.join(dir, `${sdkSessionId}.jsonl`), lines.map(line => JSON.stringify(line)).join('\n') + '\n');
}

test('cowork/rewind: the fork point is the assistant before the target, turns are cut and the next turn forks the CLI session', async t => {
  const f = await fixture(t);
  const uuids = await conversation(f, ['One', 'Two', 'Three']);
  const old = f.service.rows.get(f.id).sdkSessionId;
  await transcript(f, uuids, ['One', 'Two', 'Three']);
  assert.deepEqual(await f.service.request('cowork/rewind', { threadId: f.id, targetMessageUuid: uuids[1] }), { prefill: 'Two' });
  const row = JSON.parse(await fs.readFile(f.service.file(f.id), 'utf8'));
  assert.equal(row.pendingRewindTo, 'a-One');
  assert.equal(row.thread.turns.length, 1);
  assert.deepEqual(Object.keys(row.cliRecords), [row.thread.turns[0].id], 'the cut turns lose their buffer records');
  assert.equal('cliRecords' in (await f.service.request('thread/read', { threadId: f.id })).thread, false, 'the buffer never reaches the renderer');
  await f.service.request('turn/start', { threadId: f.id, input: [{ type: 'text', text: 'Two, again' }] }); await setImmediate();
  const open = f.calls.filter(call => call.method === 'open').at(-1).params;
  assert.deepEqual(open.fork, { from: old, at: 'a-One' }); assert.equal(open.resume, false); assert.notEqual(open.sdkSessionId, old);
  assert.equal(f.calls.at(-1).params.sdkSessionId, open.sdkSessionId, 'the send names the forked session');
  f.message({ type: 'system', subtype: 'init', session_id: open.sdkSessionId });
  const forked = f.service.rows.get(f.id);
  assert.equal(forked.sdkSessionId, open.sdkSessionId); assert.equal(forked.sdkStarted, true); assert.equal('pendingRewindTo' in forked, false);
  f.message({ type: 'result', subtype: 'success', is_error: false });
  await f.service.request('turn/start', { threadId: f.id, input: [{ type: 'text', text: 'Next' }] }); await setImmediate();
  const after = f.calls.filter(call => call.method === 'open').at(-1).params;
  assert.equal(after.resume, true); assert.equal(after.fork, undefined); assert.equal(after.sdkSessionId, open.sdkSessionId);
});

test('cowork/rewind: a first-message rewind starts a fresh CLI session; a target that never reached the CLI is dropped', async t => {
  const f = await fixture(t);
  const uuids = await conversation(f, ['One']);
  const old = f.service.rows.get(f.id).sdkSessionId;
  await transcript(f, uuids, ['One']);
  assert.deepEqual(await f.service.request('cowork/rewind', { threadId: f.id, targetMessageUuid: uuids[0] }), { prefill: 'One' });
  assert.equal(f.service.rows.get(f.id).pendingRewindTo, '');
  await f.service.request('turn/start', { threadId: f.id, input: [{ type: 'text', text: 'Fresh' }] }); await setImmediate();
  const open = f.calls.filter(call => call.method === 'open').at(-1).params;
  assert.equal(open.resume, false); assert.equal(open.fork, undefined); assert.notEqual(open.sdkSessionId, old);
  f.message({ type: 'system', subtype: 'init', session_id: old });
  assert.match(f.events.at(-1).params.turn.error.message, /identity/, 'the old session cannot answer for the fresh one');

  const g = await fixture(t);
  await g.service.request('turn/start', { threadId: g.id, input: [{ type: 'text', text: 'Never sent' }] }); await setImmediate();
  g.host.emit('event', { event: 'failure', sessionId: g.id, error: 'boot failed' });
  const target = (await g.service.request('thread/read', { threadId: g.id })).thread.turns[0].items[0].id;
  assert.deepEqual(await g.service.request('cowork/rewind', { threadId: g.id, targetMessageUuid: target }), { prefill: 'Never sent' });
  assert.equal('pendingRewindTo' in g.service.rows.get(g.id), false, 'no fork when the CLI never started');
  assert.equal(g.service.rows.get(g.id).thread.turns.length, 0);
});

test('cowork/rewind refusals leave the session untouched: dead branch, unknown target, empty transcript', async t => {
  const f = await fixture(t);
  const uuids = await conversation(f, ['One', 'Two']);
  await transcript(f, uuids, ['One', 'Two']);
  const file = path.join(sessionConfigDir(f.dataDir, f.id), 'projects', '-sessions-cw-x-mnt-work', `${f.service.rows.get(f.id).sdkSessionId}.jsonl`);
  await fs.appendFile(file, JSON.stringify({ type: 'user', uuid: 'side', parentUuid: null }) + '\n' + JSON.stringify({ type: 'assistant', uuid: 'side-a', parentUuid: 'side' }) + '\n');
  const before = await fs.readFile(f.service.file(f.id), 'utf8');
  assert.deepEqual(await f.service.request('cowork/rewind', { threadId: f.id, targetMessageUuid: uuids[1] }), { refusal: 'dead' });
  assert.deepEqual(await f.service.request('cowork/rewind', { threadId: f.id, targetMessageUuid: 'nope' }), { refusal: 'unknown' });
  await fs.writeFile(file, '');
  assert.deepEqual(await f.service.request('cowork/rewind', { threadId: f.id, targetMessageUuid: uuids[1] }), { refusal: 'unknown' });
  assert.equal(await fs.readFile(f.service.file(f.id), 'utf8'), before);
  await assert.rejects(f.service.request('cowork/rewind', { threadId: f.id }), /Unknown Cowork message/);
});

test('cowork/rewind stops a running task first, and a send that lands during the rewind aborts it with the original copy', async t => {
  const f = await fixture(t);
  const uuids = await conversation(f, ['One', 'Two']);
  await transcript(f, uuids, ['One', 'Two']);
  await f.service.request('turn/start', { threadId: f.id, input: [{ type: 'text', text: 'Three' }] }); await setImmediate();
  assert.equal(f.service.live.has(f.id), true);
  assert.deepEqual(await f.service.request('cowork/rewind', { threadId: f.id, targetMessageUuid: uuids[1] }), { prefill: 'Two' });
  assert.equal(f.service.live.has(f.id), false);
  const stopped = f.calls.findLastIndex(call => call.method === 'close' && call.params.turnId);
  assert.ok(stopped >= 0 && f.calls.findLastIndex(call => call.method === 'close' && !call.params.turnId) > stopped, 'interrupt, then wait for the CLI to exit');
  assert.equal(f.service.rows.get(f.id).thread.turns.length, 1);

  const g = await fixture(t);
  const ids = await conversation(g, ['One', 'Two']);
  await transcript(g, ids, ['One', 'Two']);
  const request = g.host.request;
  g.host.request = async (method, params) => {
    if (method === 'close' && !params.turnId) await g.service.request('turn/start', { threadId: g.id, input: [{ type: 'text', text: 'Sneaked in' }] });
    return request(method, params);
  };
  await assert.rejects(g.service.request('cowork/rewind', { threadId: g.id, targetMessageUuid: ids[1] }), error => error.message === REWIND_SEND_RACE);
  assert.equal('pendingRewindTo' in g.service.rows.get(g.id), false);
  assert.equal(g.service.rows.get(g.id).thread.turns.length, 3, 'nothing was cut');
});

test('a fork the CLI refuses is dropped; a fork init under a new CLI id is adopted, never under the forked id', async t => {
  const f = await fixture(t);
  const uuids = await conversation(f, ['One', 'Two']);
  const old = f.service.rows.get(f.id).sdkSessionId;
  await transcript(f, uuids, ['One', 'Two']);
  await f.service.request('cowork/rewind', { threadId: f.id, targetMessageUuid: uuids[1] });
  await f.service.request('turn/start', { threadId: f.id, input: [{ type: 'text', text: 'Again' }] }); await setImmediate();
  f.host.emit('event', { event: 'failure', sessionId: f.id, error: REWIND_FORK_REFUSED });
  assert.equal('pendingRewindTo' in f.service.rows.get(f.id), false);
  assert.equal(f.service.rows.get(f.id).sdkSessionId, old, 'the next turn resumes the session as it was');

  const g = await fixture(t);
  const ids = await conversation(g, ['One', 'Two']);
  const before = g.service.rows.get(g.id).sdkSessionId;
  await transcript(g, ids, ['One', 'Two']);
  await g.service.request('cowork/rewind', { threadId: g.id, targetMessageUuid: ids[1] });
  await g.service.request('turn/start', { threadId: g.id, input: [{ type: 'text', text: 'Again' }] }); await setImmediate();
  g.message({ type: 'system', subtype: 'init', session_id: before });
  assert.match(g.events.at(-1).params.turn.error.message, /identity/);
  assert.equal(g.service.rows.get(g.id).pendingRewindTo, 'a-One', 'the fork is still pending');
  await g.service.request('turn/start', { threadId: g.id, input: [{ type: 'text', text: 'Again' }] }); await setImmediate();
  g.message({ type: 'system', subtype: 'init', session_id: 'cli-chosen-id' });
  assert.equal(g.service.rows.get(g.id).sdkSessionId, 'cli-chosen-id');
  g.message({ type: 'system', subtype: 'init', session_id: 'yet-another' });
  assert.match(g.events.at(-1).params.turn.error.message, /identity/, 'a second init must keep the adopted id');
});

// w13-coworkfn-approvals (cwf-31, O-38, cowork-runtime/approval-policy.mjs): the Cowork VM's card offers once / always /
// deny (+ what to do instead), as the connected core's does.
test('approvals: always keeps the CLI’s rules or the tool for the task; deny says the official sentence or the feedback', async t => {
  const answers = [], asked = [];
  const f = await fixture(t, { approval: async (method, params) => { asked.push(params); return answers.shift(); } });
  await f.turn(); await setImmediate();
  const ask = async (id, request) => { f.host.emit('event', { event: 'approval', sessionId: f.id, id: `${f.id}:${id}`, request }); await setImmediate(); await setImmediate(); return f.calls.at(-1).params.response; };
  answers.push({ decision: 'accept' });
  assert.deepEqual(await ask('a', { tool_name: 'Write', tool_use_id: 'w1', input: { file_path: 'a.md' } }), { behavior: 'allow', updatedInput: { file_path: 'a.md' } });
  assert.deepEqual(asked[0].availableDecisions, ['accept', 'acceptForSession', 'decline']);
  assert.deepEqual(asked[0].codeDesktop, { declineFeedback: true });
  // Always with the CLI's suggestions: the CLI keeps them; the host remembers nothing.
  const suggestions = [{ type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'npm test:*' }], behavior: 'allow', destination: 'session' }];
  answers.push({ decision: 'acceptForSession' });
  assert.deepEqual(await ask('b', { tool_name: 'Bash', tool_use_id: 'b1', input: { command: 'npm test' }, permission_suggestions: suggestions }),
    { behavior: 'allow', updatedInput: { command: 'npm test' }, updatedPermissions: suggestions });
  // w13-close-main-process (approvals review low 4, Dl8 persistAlwaysAllowDecision `t.oO(e.suggestions)`): always without
  // suggestions keeps nothing lasting — the next call asks again; with a suggestion that allows a tool whole (no
  // ruleContent), that tool runs without another card for the rest of the task.
  answers.push({ decision: 'acceptForSession' }, { decision: 'accept' });
  await ask('c', { tool_name: 'WebFetch', tool_use_id: 'f1', input: { url: 'https://example.com' } });
  let cards = asked.length;
  await ask('c2', { tool_name: 'WebFetch', tool_use_id: 'f1b', input: { url: 'https://example.net' } });
  assert.equal(asked.length, cards + 1, 'asked again');
  assert.equal(JSON.parse(await fs.readFile(f.service.file(f.id), 'utf8')).approvedToolNames, undefined);
  const whole = [{ type: 'addRules', rules: [{ toolName: 'WebFetch' }], behavior: 'allow', destination: 'session' }];
  answers.push({ decision: 'acceptForSession' });
  await ask('c3', { tool_name: 'WebFetch', tool_use_id: 'f1c', input: { url: 'https://example.com/a' }, permission_suggestions: whole });
  cards = asked.length;
  assert.deepEqual(await ask('d', { tool_name: 'WebFetch', tool_use_id: 'f2', input: { url: 'https://example.org' } }), { behavior: 'allow', updatedInput: { url: 'https://example.org' } });
  assert.equal(asked.length, cards, 'no card');
  assert.deepEqual(JSON.parse(await fs.readFile(f.service.file(f.id), 'utf8')).approvedToolNames, ['WebFetch']);
  // A tool that always asks (jPK G9t) is never remembered and never given rules.
  answers.push({ decision: 'acceptForSession' }, { decision: 'accept' });
  assert.deepEqual(await ask('e', { tool_name: 'mcp__cowork__allow_cowork_file_delete', tool_use_id: 'x1', input: { file_path: '/w/a' }, permission_suggestions: suggestions }),
    { behavior: 'allow', updatedInput: { file_path: '/w/a' } });
  await ask('e2', { tool_name: 'mcp__cowork__allow_cowork_file_delete', tool_use_id: 'x2', input: { file_path: '/w/b' } });
  assert.equal(asked.length, cards + 2, 'asked both times');
  // Deny: Dl8's sentence, or the user's words after the C5 prefix.
  answers.push({ decision: 'decline' });
  assert.deepEqual(await ask('g', { tool_name: 'Write', tool_use_id: 'w2', input: { file_path: 'b.md' } }),
    { behavior: 'deny', message: 'User rejected writing to file: b.md. Please acknowledge this and suggest alternative approaches.' });
  answers.push({ decision: 'decline', codeDesktop: { feedback: 'Put it in drafts/' } });
  assert.deepEqual(await ask('h', { tool_name: 'Write', tool_use_id: 'w3', input: { file_path: 'c.md' } }),
    { behavior: 'deny', message: "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). To tell you how to proceed, the user said:\nPut it in drafts/" });
  // A card that closed without an answer still denies.
  answers.push(null);
  assert.equal((await ask('i', { tool_name: 'Write', tool_use_id: 'w4', input: {} })).behavior, 'deny');
  f.message({ type: 'result', subtype: 'success', is_error: false });
});

// w13-coworkfn-approvals (复核修复, Dl8 handleToolPermission): the same browser: / computer: / webfetch: request asked again
// while its card waits dismisses the older card, which answers "Superseded by new permission request"; other tools never.
test('approvals: a repeated browser: / computer: / webfetch: request supersedes the waiting one', async t => {
  const signals = [];
  const f = await fixture(t, { approval: async (_method, _params, { signal }) => { signals.push(signal);
    return new Promise(resolve => { if (signals.length === 2) setTimeout(() => resolve({ decision: 'accept' }), 5); signal.addEventListener('abort', () => resolve(null), { once: true }); }); } });
  await f.turn(); await setImmediate();
  const responses = () => f.calls.filter(call => call.method === 'approval').map(call => [call.params.id, call.params.response]);
  const ask = (id, request) => f.host.emit('event', { event: 'approval', sessionId: f.id, id: `${f.id}:${id}`, request });
  const fetch = { tool_name: 'webfetch:example.com', tool_use_id: 'f', input: { domain: 'example.com', url: 'https://example.com/a' } };
  ask('1', fetch); await setImmediate();
  ask('2', fetch); await setImmediate(); await setImmediate();
  assert.equal(signals[0].aborted, true, 'the older card is dismissed');
  assert.deepEqual(responses()[0], [`${f.id}:1`, { behavior: 'deny', message: 'Superseded by new permission request' }]);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(responses()[1], [`${f.id}:2`, { behavior: 'allow', updatedInput: fetch.input }]);
  assert.equal(f.service.supersede.size, 0, 'answered requests are forgotten');
  // Another input, or a tool outside the three prefixes: both cards stay.
  ask('3', { ...fetch, input: { domain: 'example.com', url: 'https://example.com/b' } }); await setImmediate();
  ask('4', { tool_name: 'Write', tool_use_id: 'w', input: { file_path: 'a.md' } }); await setImmediate();
  ask('5', { tool_name: 'Write', tool_use_id: 'w2', input: { file_path: 'a.md' } }); await setImmediate();
  assert.deepEqual(signals.slice(2).map(signal => signal.aborted), [false, false, false]);
  await f.service.stop();
});

// VM session service fixes (2026-11-23). The CLI's stream-json carries ONE content block per `assistant` record: the
// blocks of one API message arrive as several records that share message.id, each before its content_block_stop.
test('a message split into one record per block keeps its thinking and one reply under the streamed item id', async t => {
  const f = await fixture(t); await f.turn(); await setImmediate();
  const stream = event => f.message({ type: 'stream_event', event });
  const record = (uuid, id, block) => f.message({ type: 'assistant', uuid, message: { id, content: [block] } });
  stream({ type: 'message_start', message: { id: 'msg_1' } });
  stream({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } });
  record('u1', 'msg_1', { type: 'thinking', thinking: 'Let me think' });
  stream({ type: 'content_block_stop', index: 0 });
  stream({ type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 't1', name: 'Read', input: {} } });
  record('u2', 'msg_1', { type: 'tool_use', id: 't1', name: 'Read', input: { file_path: 'a.md' } });
  stream({ type: 'content_block_stop', index: 1 });
  stream({ type: 'content_block_start', index: 2, content_block: { type: 'text', text: '' } });
  stream({ type: 'content_block_delta', index: 2, delta: { type: 'text_delta', text: 'The answer ' } });
  stream({ type: 'content_block_delta', index: 2, delta: { type: 'text_delta', text: 'is 42' } });
  record('u3', 'msg_1', { type: 'text', text: `The answer is 42, see ${guestWorkdir(f.id)}/outputs/a.md` });
  stream({ type: 'content_block_stop', index: 2 });
  f.message({ type: 'user', uuid: 'u4', message: { content: [{ type: 'tool_result', tool_use_id: 't1', content: 'read' }] } });
  // The next API message starts its block numbers again; a CLI without partial messages sends the records alone.
  record('u5', 'msg_2', { type: 'thinking', thinking: 'Wrap up' });
  record('u6', 'msg_2', { type: 'text', text: 'Done' });
  f.message({ type: 'result', subtype: 'success', is_error: false, result: 'Done' });
  const { thread } = await f.service.request('thread/read', { threadId: f.id });
  assert.deepEqual(thread.turns[0].items.slice(1).map(item => [item.id, item.type, item.text ?? item.content ?? item.tool]), [
    ['msg_1:0', 'reasoning', ['Let me think']], ['t1', 'dynamicToolCall', 'Read'],
    ['msg_1:2', 'agentMessage', `The answer is 42, see ${f.dataDir}/outputs/a.md`],
    ['msg_2:0', 'reasoning', ['Wrap up']], ['msg_2:1', 'agentMessage', 'Done']]);
  assert.deepEqual(f.events.filter(event => event.method === 'item/agentMessage/delta').map(event => event.params.itemId), ['msg_1:2', 'msg_1:2']);
  assert.equal(f.events.filter(event => event.method === 'item/completed' && event.params.item.id === 'msg_1:2').length, 1, 'the streamed item is the one completed');
  assert.deepEqual(thread.turns[0].items.filter(item => item.type === 'agentMessage').map(item => item.phase), ['commentary', 'final_answer']);

  // One record carrying every block (the other shape) numbers them the same way.
  const g = await fixture(t); await g.turn(); await setImmediate();
  g.message({ type: 'stream_event', event: { type: 'message_start', message: { id: 'm' } } });
  g.message({ type: 'stream_event', event: { type: 'content_block_start', index: 2, content_block: { type: 'text', text: '' } } });
  g.message({ type: 'stream_event', event: { type: 'content_block_delta', index: 2, delta: { type: 'text_delta', text: 'Hi' } } });
  g.message({ type: 'assistant', message: { id: 'm', content: [{ type: 'thinking', thinking: 'Hm' },
    { type: 'tool_use', id: 't', name: 'Read', input: {} }, { type: 'text', text: 'Hi' }] } });
  g.message({ type: 'result', subtype: 'success', is_error: false });
  const whole = (await g.service.request('thread/read', { threadId: g.id })).thread.turns[0].items.slice(1);
  assert.deepEqual(whole.map(item => [item.id, item.type]), [['m:2', 'agentMessage'], ['m:0', 'reasoning'], ['t', 'dynamicToolCall']]);
});

test('turn/interrupt ends only the turn it stopped, and a close that fails or times out is not the user’s error', async t => {
  const f = await fixture(t), request = f.host.request;
  let release, held = 0;
  f.host.request = async (method, params) => {
    if (method === 'close' && params.turnId && !held++) await new Promise(resolve => { release = resolve; });
    return request(method, params);
  };
  const read = async () => (await f.service.request('thread/read', { threadId: f.id })).thread;
  const first = await f.turn(); await setImmediate();
  const stopping = f.service.request('turn/interrupt', { threadId: f.id, turnId: first.turn.id });
  await setImmediate();
  // While that close is pending the first turn ends by itself and the user sends the next message.
  f.host.emit('event', { event: 'message', sessionId: f.id, turnId: first.turn.id, record: { type: 'result', subtype: 'success', is_error: false, result: 'Done' } });
  const second = await f.turn(); await setImmediate();
  release(); assert.deepEqual(await stopping, {});
  assert.deepEqual((await read()).turns.map(turn => turn.status), ['completed', 'inProgress'], 'the turn nobody stopped keeps running');
  assert.equal(f.service.live.get(f.id)?.turn.id, second.turn.id);
  // main-host.mjs honours the close timeout by rejecting: the turn still stops and the stop itself succeeds.
  f.host.request = async (method, params) => { if (method === 'close') throw new Error('Cowork close timed out.'); return request(method, params); };
  assert.deepEqual(await f.service.request('turn/interrupt', { threadId: f.id, turnId: second.turn.id }), {});
  assert.equal(f.service.live.has(f.id), false);
  assert.equal((await read()).turns[1].status, 'interrupted');

  // cowork/rewind stops a running task through the same path: a close that times out does not fail the rewind.
  const g = await fixture(t);
  const uuids = await conversation(g, ['One', 'Two']);
  await transcript(g, uuids, ['One', 'Two']);
  await g.service.request('turn/start', { threadId: g.id, input: [{ type: 'text', text: 'Three' }] }); await setImmediate();
  const pass = g.host.request;
  g.host.request = async (method, params) => { if (method === 'close') throw new Error('Cowork close timed out.'); return pass(method, params); };
  assert.deepEqual(await g.service.request('cowork/rewind', { threadId: g.id, targetMessageUuid: uuids[1] }), { prefill: 'Two' });
  assert.equal(g.service.live.has(g.id), false);
  assert.equal(g.service.rows.get(g.id).thread.turns.length, 1);
});

test('concurrent turn/start: one turn runs, the other is refused and no orphan turn is left', async t => {
  let wait = Promise.resolve(), fail = false;
  const f = await fixture(t, { provider: async model => { await wait; if (fail) throw new Error('No provider.'); return { model: model || 'test', env: {} }; } });
  let ready; wait = new Promise(resolve => { ready = resolve; });
  const both = Promise.allSettled([f.turn(), f.turn()]);
  // A turn that is being started counts as running for archive / delete too.
  await assert.rejects(f.service.request('thread/delete', { threadId: f.id }), /Stop the Cowork task/);
  ready();
  const [one, two] = await both; await setImmediate();
  assert.equal(one.status, 'fulfilled'); assert.equal(two.status, 'rejected');
  assert.match(two.reason.message, /already running/);
  const read = async () => (await f.service.request('thread/read', { threadId: f.id })).thread;
  assert.deepEqual((await read()).turns.map(turn => turn.id), [one.value.turn.id]);
  assert.equal(f.service.live.get(f.id).turn.id, one.value.turn.id);
  assert.equal(f.calls.filter(call => call.method === 'open').length, 1);
  f.message({ type: 'result', subtype: 'success', is_error: false });
  assert.deepEqual((await read()).turns.map(turn => turn.status), ['completed']);
  // A start that fails on the provider frees the session for the next send.
  fail = true; await assert.rejects(f.turn(), /No provider/);
  fail = false; assert.equal((await f.turn()).turn.status, 'inProgress');
  assert.equal((await read()).turns.length, 2);
  await f.service.stop();
});

test('thread/delete removes the session’s CLI config folder with the thread, and only an app-owned one', async t => {
  const sessionsOf = dataDir => path.join(dataDir, 'cowork-runtime', 'sessions');
  const f = await fixture(t);
  const uuids = await conversation(f, ['One']);
  await transcript(f, uuids, ['One']);
  const state = path.join(sessionsOf(f.dataDir), f.id), other = path.join(sessionsOf(f.dataDir), 'cw-00000000-0000-4000-8000-000000000000', '.claude');
  await fs.mkdir(other, { recursive: true });
  assert.equal((await fs.readdir(path.join(state, '.claude', 'projects', '-sessions-cw-x-mnt-work'))).length, 1, 'the transcript is on disk');
  assert.equal(f.service.sendGen.has(f.id), true);
  assert.deepEqual(await f.service.request('thread/delete', { threadId: f.id }), {});
  assert.deepEqual(f.calls.at(-1), { method: 'close', params: { sessionId: f.id } }, 'the CLI process is awaited before its folder goes');
  await assert.rejects(fs.lstat(state), { code: 'ENOENT' }, 'the transcript goes with the session');
  assert.equal((await fs.lstat(other)).isDirectory(), true, 'another session keeps its folder');
  assert.equal(f.service.sendGen.has(f.id), false);
  await assert.rejects(f.service.request('thread/read', { threadId: f.id }), /could not be read/);

  // The thread file is already gone: the delete still succeeds (and still clears the folder). A runtime that is not
  // running (main-host.mjs rejects close then) and a session that never opened the CLI are both fine.
  const g = await fixture(t);
  g.host.request = async () => { throw new Error('Cowork runtime is not running.'); };
  await fs.mkdir(path.join(sessionsOf(g.dataDir), g.id, '.claude'), { recursive: true });
  await fs.rm(g.service.file(g.id));
  assert.deepEqual(await g.service.request('thread/delete', { threadId: g.id }), {});
  await assert.rejects(fs.lstat(path.join(sessionsOf(g.dataDir), g.id)), { code: 'ENOENT' });
  const never = await fixture(t);
  assert.deepEqual(await never.service.request('thread/delete', { threadId: never.id }), {});
  assert.equal(never.calls.length, 0, 'no folder, nothing asked of the runtime');
  const threads = path.join(never.dataDir, 'cowork-runtime', 'threads');
  assert.equal(await never.service.dropState('../threads'), false, 'only a session id of this engine');
  assert.equal((await fs.lstat(threads)).isDirectory(), true);

  // Never through a link, and only a folder: the session folder or the sessions folder itself pointing elsewhere, or a
  // file in the folder's place, is left alone — and the failed cleanup does not fail the delete.
  const warn = t.mock.method(console, 'warn', () => {});
  for (const shape of ['linked session', 'linked sessions', 'file']) {
    const h = await fixture(t), outside = await fs.mkdtemp(path.join(os.tmpdir(), 'cowork-outside-'));
    t.after(() => fs.rm(outside, { recursive: true, force: true }));
    const own = path.join(sessionsOf(h.dataDir), h.id);
    const kept = shape === 'linked session' ? path.join(outside, 'keep.txt') : shape === 'linked sessions' ? path.join(outside, h.id, '.claude', 'keep.txt') : own;
    if (shape === 'linked sessions') { await fs.mkdir(path.dirname(sessionsOf(h.dataDir)), { recursive: true }); await fs.symlink(outside, sessionsOf(h.dataDir)); }
    else await fs.mkdir(sessionsOf(h.dataDir), { recursive: true });
    await fs.mkdir(path.dirname(kept), { recursive: true }); await fs.writeFile(kept, 'keep');
    if (shape === 'linked session') await fs.symlink(outside, own);
    const before = warn.mock.callCount();
    assert.deepEqual(await h.service.request('thread/delete', { threadId: h.id }), {}, shape);
    assert.equal(await fs.readFile(kept, 'utf8'), 'keep', shape);
    assert.equal(warn.mock.callCount(), before + 1, shape);
    assert.match(String(warn.mock.calls.at(-1).arguments.at(-1)), /app-owned/, shape);
    await assert.rejects(h.service.request('thread/read', { threadId: h.id }), /could not be read/, shape);
  }
});
