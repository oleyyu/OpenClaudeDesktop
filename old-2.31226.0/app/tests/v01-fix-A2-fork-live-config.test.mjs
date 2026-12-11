// v01-fix A2 F12: run() read getConfig() once, before the fork's RPCs. main.cjs's "settings" handler (and the
// workflow tool's updateConfig) replace the global config with a shallow copy, so a Settings save during thread/read …
// thread/fork left the fork's id on the discarded object: the live threadIds (what main checks and save() writes)
// never got it. The fork is now registered in the config that is live once the RPCs answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { createSessionOperations } = createRequire(import.meta.url)('../electron/session-operations.cjs');

function setup(onRequest = () => {}) {
  const world = { config: { threadIds: ['a'], archivedThreadIds: [], threadMetadata: {}, sessionMetadata: { a: { additionalFolders: ['/extra'] } } }, saved: [] };
  const expected = { connectionId: 'connection', connectionEpoch: 1 };
  const client = {
    connection: { approvalConnectionId: 'connection', approvalConnectionEpoch: 1, closed: false }, approvalSnapshot: () => ({ closed: false }),
    request: async (method, params) => {
      await onRequest(method, params, world);
      if (method === 'thread/read') return { thread: { id: 'a', cwd: '/repo', name: 'Original', status: { type: 'idle' }, historyMode: 'paginated', turns: [] } };
      if (method === 'thread/turns/list') return { data: [{ id: 'last', status: 'completed', items: [] }], nextCursor: null };
      if (method === 'thread/fork') return { thread: { id: 'b', cwd: '/repo', historyMode: 'paginated', turns: [] } };
      return {};
    },
  };
  // main.cjs: save() writes the global config, whatever object it is now.
  const controller = createSessionOperations({ getClient: () => client, getConfig: () => world.config, save: () => world.saved.push(JSON.parse(JSON.stringify(world.config))), emit: () => {} });
  return { world, controller, payload: { threadId: 'a', expected, permission: 'plan', mode: 'code', operation: 'fork', name: 'Branch copy' } };
}
// main.cjs "settings": config = {...settingsPatch(config, p), ...desktopPatch(p)} (preferences.mjs: { ...config }).
const settingsSave = (world) => { world.config = { ...world.config, sidebarWidth: 300 }; };

for (const during of ['thread/read', 'thread/turns/list', 'thread/fork']) {
  test(`a Settings save during ${during} still registers the fork in the live config`, async () => {
    const s = setup((method, _params, world) => { if (method === during) settingsSave(world); });
    const result = await s.controller.run(s.payload);
    assert.equal(result.thread.id, 'b');
    assert.equal(result.warning, undefined);
    assert.deepEqual(s.world.config.threadIds, ['b', 'a']);
    assert.equal(s.world.config.sidebarWidth, 300, 'the Settings change is kept');
    assert.equal(s.world.config.threadMetadata.b.name, 'Branch copy');
    assert.equal(s.world.config.sessionMetadata.b.forkedFrom, 'a');
    assert.deepEqual(result.sessionMetadata, s.world.config.sessionMetadata.b);
    assert.ok(s.world.saved.at(-1).threadIds.includes('b'), 'the saved config lists the fork');
  });
}

test('a Settings save during thread/name/set keeps the fork and its title', async () => {
  const s = setup((method, _params, world) => { if (method === 'thread/name/set') settingsSave(world); });
  const result = await s.controller.run(s.payload);
  assert.equal(result.warning, undefined);
  assert.deepEqual(s.world.saved.at(-1).threadIds, ['b', 'a']);
  assert.equal(s.world.saved.at(-1).threadMetadata.b.name, 'Branch copy');
});

test('a session archived in the live config while the fork reads is no longer active for compact', async () => {
  const s = setup((method, _params, world) => {
    if (method !== 'thread/read') return;
    settingsSave(world);
    world.config.threadIds = []; world.config.archivedThreadIds = ['a'];
  });
  await assert.rejects(s.controller.run({ ...s.payload, operation: 'compact' }), /no longer active/);
});
