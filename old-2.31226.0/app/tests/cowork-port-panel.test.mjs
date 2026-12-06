import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { coworkRunSessions, coworkRunsData, coworkRunsReadState, coworkScheduledTaskFor, coworkUpcomingTriggers } from '../src/cowork-runs-model.mjs';
import { coworkOutputsData, coworkOutputEvents, coworkFolderExpanded, toggleCoworkFolder } from '../src/cowork-outputs-model.mjs';
import { coworkContextData, coworkContextGroups, isMemoryPath } from '../src/cowork-context-model.mjs';
import { coworkEndedNoticeCopy, coworkSessionEndedReason } from '../src/cowork-session-states-model.mjs';
import { coworkLiveActivity, coworkToolRunning, progressExpansion, progressMaxHeight, TOOL_RUNNING_LINGER_MS } from '../src/cowork-live-model.mjs';

// Cowork port (0.3 -> 0.1): the pure models behind the activity panel's Runs / Upcoming / Outputs / Context / Computer use
// sections and the ended-task notice. The section copy and structure follow 2.31226.0 c21f11e6d (the 0.1 generation's own panel).
const v1 = path.resolve(import.meta.dirname, '../../reference/installed-2.31226.0-20261012/ion-dist/assets/v1');
const official = fs.existsSync(v1) ? fs.readFileSync(path.join(v1, 'c21f11e6d-CxD82rYo.js'), 'utf8') : null;

const tasks = [
  { id: 'a', name: 'Digest', runs: [{ id: 'r1', threadId: 'thr-1', startedAt: 1000, finishedAt: 2000, status: 'completed', trigger: 'scheduled' }] },
  { id: 'b', name: 'Cleanup', runs: [
    { id: 'r4', threadId: 'thr-3', startedAt: '2026-10-28T08:00:00.000Z', finishedAt: '2026-10-28T08:05:00.000Z', status: 'completed', trigger: 'scheduled' },
    { id: 'r3', startedAt: 4000, status: 'failed', error: 'boom', trigger: 'scheduled' },
    { id: 'r2', threadId: 'thr-2', startedAt: 5000, status: 'running', trigger: 'manual' }] },
];

test('2.31226.0 draws the same sections 0.1 now lists (Runs, Upcoming, Context, Outputs, Computer use) in its own panel', { skip: !official }, () => {
  for (const copy of ['defaultMessage:"Runs"', 'defaultMessage:"Run - {time}"', 'defaultMessage:"Upcoming"', 'defaultMessage:"Context"',
    'defaultMessage:"Track tools and referenced files used in this task."', 'defaultMessage:"Sites read"', 'defaultMessage:"Unread completed run"',
    'defaultMessage:"This task is archived"', 'defaultMessage:"Unarchive task"', 'data-testid":"cowork-session-ended-notice"',
    'defaultMessage:"Computer use"', 'defaultMessage:"Open computer use activity"'])
    assert.ok(official.includes(copy), copy);
  assert.ok(fs.existsSync(path.resolve(import.meta.dirname, '../public/images/illustrations/session-context.svg')));
  assert.ok(fs.existsSync(path.resolve(import.meta.dirname, '../public/images/illustrations/session-context-dark.svg')));
});

test('Runs: the task whose run started this session, one row per run with a thread, newest first', () => {
  assert.equal(coworkScheduledTaskFor(tasks, 'thr-2')?.id, 'b');
  assert.equal(coworkScheduledTaskFor(tasks, 'nope'), undefined);
  const none = coworkRunsData({ tasks, sessionId: 'nope' });
  assert.equal(none.scheduledTaskId, undefined);
  assert.deepEqual(none.host.sessions, []);
  const live = [{ sessionId: 'thr-3', isRunning: false, lastActivityAt: 9999, pendingToolPermissions: [{ id: 'p' }] }];
  const rows = coworkRunSessions(tasks[1], live);
  assert.deepEqual(rows.map(row => row.sessionId), ['thr-3', 'thr-2']); // 2026 run first, the 1970 one after; no thread-less run
  assert.equal(rows[0].lastActivityAt, 9999);
  assert.equal(rows[1].origin, 'force_run_trigger');
  assert.equal(rows[1].isRunning, true);
  const data = coworkRunsData({ tasks, sessionId: 'thr-1', metadata: { 'thr-1': { unread: true } } });
  assert.equal(data.scheduledTaskId, 'a');
  assert.deepEqual(data.host.scheduledTasks, [{ id: 'a', displayName: 'Digest' }]);
  assert.equal(data.host.readState.sessions['thr-1'], 0);
  assert.deepEqual(coworkRunsReadState([{ sessionId: 's', lastActivityAt: 5 }]), { initializedAt: 0, sessions: { s: 5 } });
});

test('Upcoming: successful send_later results minus delete_trigger / fire_trigger, sorted by fire time', () => {
  const call = (id, tool, args, payload, extra = {}) => ({ id, type: 'mcpToolCall', tool, arguments: args, status: 'completed',
    result: { content: [{ type: 'text', text: JSON.stringify(payload) }] }, ...extra });
  const items = [
    call('1', 'send_later', { message: 'second\nmore' }, { trigger_id: 't2', fire_at: '2030-01-02T00:00:00Z' }),
    call('2', 'send_later', { message: '<cc-memory>first</cc-memory>' }, { trigger_id: 't1', fire_at: '2030-01-01T00:00:00Z' }),
    call('3', 'send_later', { message: 'gone' }, { trigger_id: 't3', fire_at: '2030-01-03T00:00:00Z' }),
    call('4', 'delete_trigger', { trigger_id: 't3' }, {}),
    call('5', 'send_later', { message: 'failed' }, { trigger_id: 't4', fire_at: '2030-01-04T00:00:00Z' }, { status: 'failed' }),
  ];
  const triggers = coworkUpcomingTriggers(items);
  assert.deepEqual(triggers.map(trigger => trigger.triggerId), ['t1', 't2']);
  assert.equal(triggers[0].message, 'first');
  assert.ok(triggers[0].fireAt instanceof Date);
  assert.deepEqual(coworkUpcomingTriggers([{ type: 'dynamicToolCall', tool: 'Write', status: 'completed' }]), []);
});

test('Outputs: file events newest first, grouped under the working folder; files elsewhere stay listed ungrouped', () => {
  const items = [
    { id: 'a', type: 'fileChange', status: 'completed', changes: [{ path: 'report.md', kind: { type: 'add' } }, { path: '/w/notes.md', kind: { type: 'update' } }] },
    { id: 'b', type: 'fileChange', status: 'completed', changes: [{ path: '/tmp/out.csv', kind: { type: 'add' } }] },
    { id: 'c', type: 'fileChange', status: 'completed', changes: [{ path: '/w/notes.md', kind: { type: 'delete' } }] },
    { id: 'd', type: 'fileChange', status: 'failed', changes: [{ path: '/w/never.md', kind: { type: 'add' } }] },
    { id: 'e', type: 'dynamicToolCall', tool: 'present' },
  ];
  const deliverables = item => (item.id === 'e' ? [{ path: '/w/deck.pdf' }] : []);
  const events = coworkOutputEvents(items, { cwd: '/w', deliverables });
  assert.deepEqual(events.map(event => [event.filePath, event.operation]), [['/w/report.md', 'create'], ['/tmp/out.csv', 'create'], ['/w/deck.pdf', 'create']]);
  const data = coworkOutputsData({ items, cwd: '/w', deliverables });
  assert.equal(data.hasSelectedFolders, true);
  assert.deepEqual(data.outputsByFolder.groups.map(group => [group.folder, group.activities.map(event => event.fileName)]), [['/w', ['deck.pdf', 'report.md']]]);
  assert.deepEqual(data.outputsByFolder.ungrouped.map(event => event.filePath), ['/tmp/out.csv']);
  assert.equal(data.count, 3);
  // Without a folder every file is ungrouped.
  assert.deepEqual(coworkOutputsData({ items, deliverables }).outputsByFolder.ungrouped.map(event => event.fileName), ['deck.pdf', 'out.csv', 'report.md']);
  // Ox's fold: only the first folder open until toggled.
  assert.equal(coworkFolderExpanded({}, '/w', 0), true);
  assert.equal(coworkFolderExpanded(toggleCoworkFolder({}, '/w', 0), '/w', 0), false);
});

test('Context: connectors, skills, searches, sites and memory, folded into one row per kind and name', () => {
  const items = [
    { id: 'a', type: 'dynamicToolCall', tool: 'mcp__linear__list_issues', arguments: {}, status: 'completed' },
    { id: 'b', type: 'dynamicToolCall', tool: 'WebSearch', arguments: { query: 'node 22' }, status: 'completed' },
    { id: 'c', type: 'dynamicToolCall', tool: 'WebFetch', arguments: { url: 'https://nodejs.org/en/blog' }, status: 'completed' },
    { id: 'd', type: 'dynamicToolCall', tool: 'Skill', arguments: { skill: 'docs:pdf' }, status: 'completed' },
    { id: 'e', type: 'mcpToolCall', server: 'linear', tool: 'get_issue', arguments: {}, status: 'completed' },
    { id: 'f', type: 'mcpToolCall', server: 'code_desktop', tool: 'reveal_path', arguments: {}, status: 'completed' },
    { id: 'g', type: 'webSearch', query: 'electron 33', action: { type: 'search', query: 'electron 33' } },
    { id: 'h', type: 'fileChange', status: 'completed', changes: [{ path: '/Users/me/.claude/agent-memory/notes.md', kind: { type: 'add' } }] },
    { id: 'i', type: 'fileChange', status: 'completed', changes: [{ path: '/w/plain.md', kind: { type: 'add' } }] },
    { id: 'j', type: 'commandExecution', commandActions: [{ type: 'read', path: '/w/plain.md' }] },
  ];
  const data = coworkContextData({ items, cwd: '/w', sessionId: 's' });
  assert.equal(data.hasContextActivity, true);
  const groups = coworkContextGroups(data.contextResourceActivity);
  assert.deepEqual(groups.map(group => group.kind), ['connector', 'skill', 'search', 'site', 'memory']);
  const [connectors, skills, searches, sites, memory] = groups.map(group => group.rows);
  assert.deepEqual(connectors.map(row => [row.name, row.count, row.details, row.itemId, row.lastItemId]), [['linear', 2, ['list_issues', 'get_issue'], 'a', 'e']]);
  assert.deepEqual(skills.map(row => [row.name, row.details]), [['pdf', ['docs']]]);
  assert.deepEqual(searches.map(row => [row.count, row.details]), [[2, ['node 22', 'electron 33']]]);
  assert.deepEqual(sites.map(row => [row.name, row.count]), [['nodejs.org', 1]]);
  assert.deepEqual(memory.map(row => [row.name, row.details, row.itemId]), [['notes.md', ['write'], 'h']]);
  // Plain files are Outputs, not Context; the index files of a memory folder are not memory.
  assert.equal(isMemoryPath('/Users/me/.claude/agent-memory/MEMORY.md'), false);
  assert.deepEqual(coworkContextGroups(coworkContextData({ items: items.slice(8), cwd: '/w' }).contextResourceActivity), []);
});

test('ended notice: archived (with Unarchive) and failed sessions; a live session keeps its composer', () => {
  assert.equal(coworkSessionEndedReason(undefined), undefined);
  assert.equal(coworkSessionEndedReason({ id: 's', status: { type: 'idle' } }), undefined);
  assert.equal(coworkSessionEndedReason({ id: 's', archived: true }), 'archived');
  assert.equal(coworkSessionEndedReason({ id: 's', status: { type: 'idle' } }, { type: 'systemError' }), 'failed');
  assert.equal(coworkSessionEndedReason({ id: 's', status: 'systemError' }), 'failed');
  assert.deepEqual(coworkEndedNoticeCopy('archived', { canRestore: true }), { title: 'This task is archived',
    body: 'It can’t take new messages while archived. Unarchive it to keep working here, or start a new task.', restore: true });
  assert.equal(coworkEndedNoticeCopy('archived').restore, false);
  assert.equal(coworkEndedNoticeCopy('failed').title, 'This task has ended');
  assert.equal(coworkEndedNoticeCopy(undefined), null);
  if (official) {
    assert.ok(official.includes('defaultMessage:"It can\\u2019t take new messages while archived. Unarchive it to keep working here, or start a new task."'));
    assert.ok(official.includes('className:"flex flex-col gap-4 rounded-t-xl border-0.5 bg-surface-1 p-6 font-sans text-secondary sm:flex-row sm:items-center sm:justify-between"'));
  }
});

test('live status: computer use steps, the newest screenshot and label, the 2.5 s running window', () => {
  const shot = 'data:image/png;base64,AAAA';
  const items = [
    { id: 'm', type: 'agentMessage', text: 'hi' },
    { id: 'r', type: 'mcpToolCall', server: 'computer-use', tool: 'request_access', arguments: {}, status: 'completed' },
    { id: 'c1', type: 'computerUse', status: 'completed', action: { kind: 'click', x: 10, y: 20 }, screenshot: shot },
    { id: 'c2', type: 'computerUse', status: 'inProgress', action: { kind: 'type', text: 'hello' } },
  ];
  const live = coworkLiveActivity(items);
  assert.equal(live.hasComputerUseActivity, true);
  assert.equal(live.isComputerUseToolPending, true);
  assert.equal(live.newestComputerUseActivityId, 'c2');
  assert.equal(live.computerUseScreenshotSrc, shot, 'an earlier step\'s screenshot until the newest has one');
  assert.equal(live.latestAction.label, 'Typing');
  assert.equal(live.hasBrowserActivity, false, '0.1 has no Chrome bridge');
  assert.equal(coworkLiveActivity(items.slice(0, 2)).hasComputerUseActivity, false, 'request_access alone is not a step');
  assert.equal(coworkToolRunning({ pending: true, isSessionActive: false }), false);
  assert.equal(coworkToolRunning({ pending: false, isSessionActive: true, lastPendingAt: 1000, now: 1000 + TOOL_RUNNING_LINGER_MS - 1 }), true);
  assert.equal(coworkToolRunning({ pending: false, isSessionActive: true, lastPendingAt: 1000, now: 1000 + TOOL_RUNNING_LINGER_MS }), false);
  if (official) assert.ok(official.includes('fb=2500') || /[A-Za-z_$]{1,3}=2500/.test(official));
});

test('Progress: closed until the first todo, open while work remains, closed when all done, a toggle holds', () => {
  let state = progressExpansion(null, { count: 0, allDone: false });
  assert.equal(state.open, false);
  state = progressExpansion(state, { count: 2, allDone: false });
  assert.equal(state.open, true);
  const manual = { ...state, open: false };
  assert.equal(progressExpansion(manual, { count: 2, allDone: false }), manual, 'the user\'s fold stays');
  state = progressExpansion(state, { count: 2, allDone: true });
  assert.equal(state.open, false);
  state = progressExpansion(state, { count: 3, allDone: false });
  assert.equal(state.open, true);
  assert.equal(progressExpansion(null, { count: 1, allDone: true }).open, false, 'a plan already done arrives closed');
  assert.deepEqual([progressMaxHeight(0), progressMaxHeight(3)], ['12rem', '24rem']);
});
