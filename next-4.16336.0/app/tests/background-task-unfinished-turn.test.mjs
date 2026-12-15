import test from 'node:test';
import assert from 'node:assert/strict';
import {
  effectiveActiveTurnId,
  hasRunningBackgroundWork,
  pendingBackgroundTurnIds,
  runningBackgroundWorkTasks,
} from '../src/background-tasks-model.mjs';
import { turnEdits } from '../src/turn-edits-model.mjs';
import { buildTurnCopyFooters } from '../src/turn-copy-model.mjs';
import { codeTranscriptEntries } from '../src/code-transcript-entries.mjs';
import { turnMessages } from '../src/turn-plan-model.mjs';
import { transcriptStatusPresentation } from '../src/transcript-status-model.mjs';
import { workingLineProps } from '../src/working-line-model.mjs';

const change = (path, diff, kind = 'update') => ({ path, kind: { type: kind }, diff });

test('running background tasks keep the turn unfinished until all finish, while preserving earlier finished turns', () => {
  const items = [
    { id: 'u0', type: 'userMessage', turnId: 't0', content: [{ type: 'text', text: 'First task' }] },
    { id: 'f0', type: 'fileChange', turnId: 't0', status: 'completed', changes: [change('/w/old.js', '@@ -1 +1 @@\n-a\n+b\n')] },
    { id: 'a0', type: 'agentMessage', turnId: 't0', text: 'Done with first task.' },
    { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Edit files and run checks' }] },
    { id: 'f1', type: 'fileChange', turnId: 't1', status: 'completed', changes: [change('/w/App.tsx', '@@ -1 +1,2 @@\n-x\n+y\n+z\n')] },
    { id: 'f2', type: 'fileChange', turnId: 't1', status: 'completed', changes: [change('/w/Banner.tsx', '@@ -1 +1 @@\n-old\n+new\n')] },
    { id: 'cmd-build', type: 'commandExecution', turnId: 't1', processId: 'p-build', status: 'completed', exitCode: null },
    { id: 'cmd-check', type: 'commandExecution', turnId: 't1', processId: 'p-check', status: 'completed', exitCode: null },
    { id: 'a1', type: 'agentMessage', turnId: 't1', text: '正在等待测试结果，稍后补回漏掉的一行并复验。' },
  ];
  const fileChanges = items.filter((item) => item.type === 'fileChange' && item.status === 'completed');
  const turnTimes = {
    t0: { startedAt: 1000, completedAt: 1010 },
    t1: { startedAt: 2000, completedAt: 2020 },
  };

  // Phase 1: Both background tasks (build + check) are still running after turn/completed (state.active = null).
  const bothRunning = [
    { id: 'bash:cmd-build', kind: 'bash', itemId: 'cmd-build', status: 'running' },
    { id: 'bash:cmd-check', kind: 'bash', itemId: 'cmd-check', status: 'running' },
  ];
  assert.equal(hasRunningBackgroundWork(bothRunning), true);
  assert.equal(runningBackgroundWorkTasks(bothRunning).length, 2);
  const pending1 = pendingBackgroundTurnIds(items, bothRunning, { activeTurnId: null });
  assert.deepEqual([...pending1], ['t1']);
  const active1 = effectiveActiveTurnId(items, bothRunning, null);
  assert.equal(active1, 't1');

  const edits1 = turnEdits(fileChanges, { activeTurnId: active1, activeTurnIds: pending1 });
  assert.deepEqual([...edits1.keys()], ['t0'], 't0 keeps its edits card; t1 is hidden while background tasks run');

  const footers1 = buildTurnCopyFooters(items, { activeTurnId: active1, activeTurnIds: pending1, isResponding: true });
  assert.deepEqual(footers1.map((f) => f.turnId), ['t0'], 't1 footer is hidden while background tasks run');

  const entries1 = codeTranscriptEntries(items, { responding: true, activeTurnId: active1, activeTurnIds: pending1, turnTimes });
  const a1Entry1 = entries1.find((e) => e.author === 'assistant' && e.turnId === 't1');
  assert.ok(a1Entry1?.provisionalMessageId, 't1 assistant reply stays provisional while background tasks run');
  assert.equal(a1Entry1?.timestamp, undefined, 't1 completion timestamp is withheld while background tasks run');

  const msgs1 = turnMessages(items, { activeTurnId: active1, activeTurnIds: pending1 }).messages;
  assert.deepEqual(msgs1.filter((m) => m.type === 'result').map((m) => m.uuid), ['result:t0']);

  // Phase 2: Build finishes, check is STILL running — turn must STILL not be finished.
  const oneRunning = [
    { id: 'bash:cmd-build', kind: 'bash', itemId: 'cmd-build', status: 'completed' },
    { id: 'bash:cmd-check', kind: 'bash', itemId: 'cmd-check', status: 'running' },
  ];
  assert.equal(hasRunningBackgroundWork(oneRunning), true);
  const pending2 = pendingBackgroundTurnIds(items, oneRunning, { activeTurnId: null });
  assert.deepEqual([...pending2], ['t1']);
  const edits2 = turnEdits(fileChanges, { activeTurnId: effectiveActiveTurnId(items, oneRunning, null), activeTurnIds: pending2 });
  assert.deepEqual([...edits2.keys()], ['t0'], 'still hidden until ALL background tasks finish');

  // Phase 3: Check also finishes — now all background tasks are done and t1 reveals its edits card & completion state.
  const allDone = [
    { id: 'bash:cmd-build', kind: 'bash', itemId: 'cmd-build', status: 'completed' },
    { id: 'bash:cmd-check', kind: 'bash', itemId: 'cmd-check', status: 'completed' },
  ];
  assert.equal(hasRunningBackgroundWork(allDone), false);
  const pending3 = pendingBackgroundTurnIds(items, allDone, { activeTurnId: null });
  assert.deepEqual([...pending3], []);
  const active3 = effectiveActiveTurnId(items, allDone, null);
  assert.equal(active3, null);

  const edits3 = turnEdits(fileChanges, { activeTurnId: active3, activeTurnIds: pending3 });
  assert.deepEqual([...edits3.keys()], ['t0', 't1'], 't1 edits card appears once all background tasks finish');
  assert.equal(edits3.get('t1').files.length, 2);

  const footers3 = buildTurnCopyFooters(items, { activeTurnId: active3, activeTurnIds: pending3, isResponding: false });
  assert.deepEqual(footers3.map((f) => f.turnId), ['t0', 't1']);

  const entries3 = codeTranscriptEntries(items, { responding: false, activeTurnId: active3, activeTurnIds: pending3, turnTimes });
  const a1Entry3 = entries3.find((e) => e.author === 'assistant' && e.turnId === 't1');
  assert.equal(a1Entry3?.provisionalMessageId, undefined);
  assert.ok(a1Entry3?.timestamp, 't1 completion timestamp appears once all background tasks finish');

  const msgs3 = turnMessages(items, { activeTurnId: active3, activeTurnIds: pending3 }).messages;
  assert.deepEqual(msgs3.filter((m) => m.type === 'result').map((m) => m.uuid), ['result:t0', 'result:t1']);
});

test('multi-turn span while an earlier background task still runs hides every turn from its origin through latest', () => {
  const items = [
    { id: 'u0', type: 'userMessage', turnId: 't0' },
    { id: 'f0', type: 'fileChange', turnId: 't0', status: 'completed', changes: [change('/w/a.js', '@@ -1 +1 @@\n-1\n+2\n')] },
    { id: 'u1', type: 'userMessage', turnId: 't1' },
    { id: 'f1', type: 'fileChange', turnId: 't1', status: 'completed', changes: [change('/w/b.js', '@@ -1 +1 @@\n-1\n+2\n')] },
    { id: 'cmd-1', type: 'commandExecution', turnId: 't1', processId: 'p1', status: 'completed', exitCode: null },
    { id: 'f2', type: 'fileChange', turnId: 't2', status: 'completed', changes: [change('/w/c.js', '@@ -1 +1 @@\n-1\n+2\n')] },
    { id: 'a2', type: 'agentMessage', turnId: 't2', text: 'Still waiting for cmd-1…' },
  ];
  const tasks = [{ id: 'bash:cmd-1', kind: 'bash', itemId: 'cmd-1', status: 'running' }];
  const pending = pendingBackgroundTurnIds(items, tasks, { activeTurnId: null });
  assert.deepEqual([...pending], ['t1', 't2']);
  const edits = turnEdits(items, { activeTurnId: effectiveActiveTurnId(items, tasks, null), activeTurnIds: pending });
  assert.deepEqual([...edits.keys()], ['t0']);
});

test('running sub-agents and workflows hold completion; persistent monitor tasks do not', () => {
  const items = [
    { id: 'u1', type: 'userMessage', turnId: 't1' },
    { id: 'sp1', type: 'collabAgentToolCall', tool: 'spawnAgent', turnId: 't1' },
    { id: 'wf1', type: 'workflowRun', turnId: 't1' },
    { id: 'mon1', type: 'commandExecution', turnId: 't1', processId: 'pm' },
  ];
  const agentTasks = [{ id: 'agent:c1', kind: 'agent', sourceItem: { id: 'sp1', turnId: 't1' }, status: 'running' }];
  assert.equal(hasRunningBackgroundWork(agentTasks), true);
  assert.deepEqual([...pendingBackgroundTurnIds(items, agentTasks)], ['t1']);

  const workflowTasks = [{ id: 'workflow:w1', kind: 'workflow', run: { id: 'w1', itemId: 'wf1', turnId: 't1' }, status: 'running' }];
  assert.equal(hasRunningBackgroundWork(workflowTasks), true);
  assert.deepEqual([...pendingBackgroundTurnIds(items, workflowTasks)], ['t1']);

  const monitorOnly = [{ id: 'bash:mon1', kind: 'bash', taskType: 'monitor_mcp', itemId: 'mon1', status: 'running' }];
  assert.equal(hasRunningBackgroundWork(monitorOnly), false);
  assert.deepEqual([...pendingBackgroundTurnIds(items, monitorOnly)], []);
  assert.equal(effectiveActiveTurnId(items, monitorOnly, null), null);
});

test('transcript status presentation stays idle (no busy spinner) when only background work runs', () => {
  const view = transcriptStatusPresentation({
    sessionKey: 's1',
    ready: true,
    connected: true,
    running: false,
    stopping: false,
    waiting: false,
    approvalVisible: false,
    sending: false,
  });
  assert.equal(view.phase, 'idle');
  assert.equal(view.busy, false);

  const line = workingLineProps(view, {
    runningTaskCount: 2,
    onToggleTasksPane: () => {},
  });
  assert.equal(line.isActuallyWorking, false);
  assert.equal(line.waiting, null);
  assert.equal(line.runningTaskCount, 2);
});
