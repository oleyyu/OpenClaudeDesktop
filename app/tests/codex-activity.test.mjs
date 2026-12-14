import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, ownerThreadId, reduce } from '../src/state.js';
import { agentAggregateView, withAgentSpawns } from '../src/agent-model.mjs';
import { backgroundTasks } from '../src/background-tasks-model.mjs';
import { codeSubagents } from '../src/code-transcript-entries.mjs';
import { groupFileTools } from '../src/file-tool-model.mjs';

const activity = (kind, agentThreadId = 'child') => ({
  type: 'subAgentActivity', id: kind + '-' + agentThreadId, kind, agentThreadId,
  agentPath: '/root/' + agentThreadId, model: kind === 'started' ? 'probe-model' : null,
});
const deliver = (state, method, params) => reduce(state, { event: { method, params } });
const emit = (state, item, threadId = 'parent') => deliver(state, 'item/completed', { threadId, item });
const hydrate = (state, items) => reduce(state, {type:'hydrate', id:'parent',
  thread:{id:'parent', turns:[{id:'p', status:'completed', items}]}});

test('Codex v2 activity alone opens one Task and keeps child work out of the parent turn', () => {
  let state = emit(emptyState, activity('started'));
  assert.equal(ownerThreadId(state, 'child'), 'parent');
  assert.equal(backgroundTasks(state, 'parent')[0].status, 'running');
  state = deliver(state, 'turn/started', {threadId:'child', turn:{id:'c'}});
  state = emit(state, {id:'cmd', type:'commandExecution', command:'ls', status:'completed'}, 'child');
  state = emit(state, activity('interacted', 'parent'), 'child');
  assert.equal(state.active.parent, undefined);
  assert.deepEqual(backgroundTasks(state, 'child'), []);
  const [task] = backgroundTasks(state, 'parent');
  assert.equal(task.description, 'child');
  assert.equal(task.model, 'probe-model');
  assert.equal(task.turnId, 'c');
  assert.equal(task.toolUses, 1);
  assert.deepEqual(state.items.parent.map(i => i.type), ['subAgentActivity']);
  const rows = withAgentSpawns(state.items.parent, 'parent');
  assert.equal(groupFileTools(rows).length, 1);
  assert.equal(codeSubagents(rows, item => agentAggregateView(state, item)).get(task.sourceItem.id).status, 'running');
  state = deliver(state, 'turn/completed', {threadId:'child', turn:{id:'c', status:'completed'}});
  state = emit(state, activity('completed'));
  assert.equal(backgroundTasks(state, 'parent')[0].status, 'completed');
});

test('Codex v2 reopens parallel tasks, drops interaction-only targets and respects a newer live turn', () => {
  const items = [activity('started'), activity('started','other'), activity('interacted','peer'),
    activity('completed'), activity('interrupted','other')];
  let state = hydrate(emptyState, items);
  assert.deepEqual(backgroundTasks(state, 'parent').map(t => [t.threadId,t.status]), [['child','completed'], ['other','stopped']]);
  assert.equal(groupFileTools(withAgentSpawns(state.items.parent, 'parent'))[0].toolGroup.length, 2);
  state = deliver(state, 'turn/started', {threadId:'child', turn:{id:'new'}});
  state = hydrate(state, items);
  assert.equal(backgroundTasks(state, 'parent')[0].status, 'running');
});

test('a native spawn and activity for the same thread share one card and one background task', () => {
  const spawn = {type:'collabAgentToolCall', tool:'spawnAgent', id:'real', receiverThreadIds:['child'], status:'completed'};
  const state = hydrate(emptyState, [activity('started'), spawn, activity('completed')]);
  const tasks = backgroundTasks(state, 'parent');
  assert.deepEqual(tasks.map(t => t.sourceItem.id), ['real']);
  assert.equal(withAgentSpawns(state.items.parent, 'parent').filter(i => i.tool === 'spawnAgent').length, 1);
});
