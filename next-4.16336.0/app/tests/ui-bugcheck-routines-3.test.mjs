// ui-bugcheck-20261209 routines-3: a schedule change re-enables the task (official updateScheduledTask: a new
// cronExpression / fireAt sets enabled = !0, a cleared one !1). The edit forms never send enabled, so a completed one-time
// task or a paused task saved with a new schedule used to stay disabled and never ran again.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createLocalRoutines } from '../electron/local-routines.mjs';
import { captureRoutineOptions } from '../electron/routine-runner.mjs';

async function fixture(t) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ui-bugcheck-routines-3-'));
  let state = [], clock = new Date(2026, 11, 9, 9, 0).getTime(), launches = 0;
  const config = { coreId: 'fixture', model: 'fixture-model', effort: 'low', permission: 'ask', networkAccess: false };
  const service = createLocalRoutines({ getState: () => state, commit: value => { state = structuredClone(value); }, dataDir,
    approveFolder: value => value,
    captureOptions: async (execution, previous) => captureRoutineOptions({ config, coreId: 'fixture', models: [{ model: 'fixture-model' }], execution, previous }),
    launch: async (task, { attach }) => {
      launches++; const threadId = `thread-${launches}`; attach(threadId);
      service.observe({ method: 'turn/completed', params: { threadId, turn: { id: `turn-${launches}`, status: 'completed' } } });
      return { turnId: `turn-${launches}` };
    },
    now: () => clock, setTimer: () => 1, clearTimer: () => {} });
  service.start();
  t.after(async () => { service.dispose(); await fs.rm(dataDir, { recursive: true, force: true }); });
  const row = id => structuredClone(state.find(task => task.id === id));
  // What the Cowork / Code edit forms send (scheduledTaskRequest / codeScheduledTaskRequest): no enabled.
  const edit = (task, patch) => service.request({ action: 'update', id: task.id, name: task.name, prompt: task.prompt,
    cron: task.cron ?? '', fireAt: task.fireAt ?? null, ...patch });
  return { service, row, edit, now: () => clock, setTime: value => { clock = value; }, launches: () => launches };
}

test('routines-3: a completed one-time task given a new time or a daily schedule runs again', async t => {
  const f = await fixture(t);
  const once = await f.service.request({ action: 'create', kind: 'cowork', name: 'Remind me', prompt: 'Say hi', cron: '', fireAt: f.now() + 3600e3 });
  f.setTime(once.fireAt); await f.service.tick();
  assert.equal(f.launches(), 1);
  assert.equal(f.row(once.id).enabled, false);
  assert.equal(f.row(once.id).runs[0].status, 'completed');
  // An edit that keeps the past time keeps it completed.
  const renamed = await f.edit(f.row(once.id), { name: 'Renamed' });
  assert.equal(renamed.enabled, false);
  assert.equal(renamed.nextRunAt, null);
  // A new time re-enables it and it fires then.
  const tomorrow = f.now() + 24 * 3600e3;
  const moved = await f.edit(f.row(once.id), { fireAt: tomorrow });
  assert.equal(moved.enabled, true);
  assert.equal(moved.nextRunAt, tomorrow);
  f.setTime(tomorrow); await f.service.tick();
  assert.equal(f.launches(), 2);
  assert.equal(f.row(once.id).enabled, false);
  // Completed again, then switched to a daily schedule: active, and the next day's occurrence runs.
  const daily = await f.edit(f.row(once.id), { cron: '0 10 * * *', fireAt: null });
  assert.equal(daily.enabled, true);
  assert.equal(daily.fireAt, null);
  assert.ok(Number.isFinite(f.row(once.id).nextRunAt));
  f.setTime(f.row(once.id).nextRunAt + 5 * 60e3); await f.service.tick();
  assert.equal(f.launches(), 3);
  assert.equal(f.row(once.id).enabled, true);
});

test('routines-3: a paused task resumes when its schedule changes, stays paused on other edits', async t => {
  const f = await fixture(t);
  const task = await f.service.request({ action: 'create', kind: 'cowork', name: 'Daily', prompt: 'p', cron: '0 9 * * *' });
  await f.service.request({ action: 'toggle', id: task.id, enabled: false });
  const renamed = await f.edit(f.row(task.id), { name: 'Daily notes' });
  assert.equal(renamed.enabled, false);
  assert.equal(renamed.nextRunAt, null);
  const evening = await f.edit(f.row(task.id), { cron: '0 18 * * *' });
  assert.equal(evening.enabled, true);
  assert.equal(f.row(task.id).nextRunAt, new Date(2026, 11, 9, 18, 0).getTime());
  // An explicit enabled still wins over the schedule change.
  await f.service.request({ action: 'toggle', id: task.id, enabled: false });
  const explicit = await f.edit(f.row(task.id), { cron: '0 20 * * *', enabled: false });
  assert.equal(explicit.enabled, false);
  assert.equal(explicit.nextRunAt, null);
  // A cleared schedule disables the task (official: cronExpression cleared sets enabled = !1).
  await f.service.request({ action: 'toggle', id: task.id, enabled: true });
  const cleared = await f.edit(f.row(task.id), { cron: '' });
  assert.equal(cleared.enabled, false);
  assert.equal(cleared.nextRunAt, null);
});
