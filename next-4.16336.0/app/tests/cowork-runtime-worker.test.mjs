import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';

// The runtime (runtime-worker.mjs) against a fixture VM: nothing here provisions an image, loads the native addon or
// starts a VM. Should the fixture ever be bypassed, provisioning has nothing to find.
process.env.OPENCLAUDE_COWORK_REF = path.join(os.tmpdir(), 'cowork-runtime-test-no-reference');
process.env.OPENCLAUDE_COWORK_SDK_DIR = path.join(os.tmpdir(), 'cowork-runtime-test-no-sdk');
const { createCoworkRuntime } = await import('../electron/cowork-runtime/runtime-worker.mjs');
const { CoworkMainHost } = await import('../electron/cowork-runtime/main-host.mjs');

const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise(resolve => setImmediate(resolve));
async function until(condition, label) {
  for (let i = 0; i < 400; i++) { if (condition()) return; await new Promise(resolve => setTimeout(resolve, 5)); }
  assert.fail(`never happened: ${label}`);
}
const within = (promise, ms) => { let timer; return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`still waiting after ${ms} ms`)), ms); })]).finally(() => clearTimeout(timer)); };

function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cowork-runtime-')));
  const dataDir = path.join(root, 'data'), work = path.join(root, 'work');
  fs.mkdirSync(dataDir); fs.mkdirSync(work);
  const native = new EventEmitter(), calls = [], guests = new Map(), events = [];
  let callbacks, connected = false;
  const f = { root, dataDir, work, calls, events, guests,
    answers: true, // the guest CLI answers the SDK's initialize request
    credential: null, // a deferred the credential approval waits on, and the promise of its being asked
    credentialAsked: deferred(),
    count: name => calls.filter(call => call[0] === name).length,
    last: name => calls.findLast(call => call[0] === name),
    /** The guest process writes a stream-json record. */
    say: (id, record) => callbacks[0](id, JSON.stringify(record) + '\n'),
    /** The VM stops by itself. stale: the native probe still answers "connected" afterwards. */
    stopVm({ stale = false } = {}) { connected = stale; guests.clear(); native.emit('vmStopped', { error: 'fixture stop' }); },
    disconnect() { connected = false; guests.clear(); native.emit('guestConnectionChanged', false); },
    reconnect() { connected = true; native.emit('guestConnectionChanged', true); },
    launch: (sessionId, turnId, extra = {}) => ({ runtime: { dataDir }, sessionId, turnId, sdkSessionId: randomUUID(), resume: false, cwd: work,
      provider: { model: 'fixture-model', env: {} }, permissionMode: 'default', instructions: 'Work.', ...extra }),
  };
  const vm = {
    async setEventCallbacks(...values) { callbacks = values; },
    async startVM(bundle) { calls.push(['startVM', bundle]); connected = true; },
    async stopVM(force) { calls.push(['stopVM', force]); connected = false; guests.clear(); },
    async isGuestConnected() { return connected; },
    async installSdk(...values) { calls.push(['installSdk', ...values]); },
    async addApprovedOauthToken() { calls.push(['credential']); f.credentialAsked.resolve(); await f.credential?.promise; },
    async spawn(id, processName) { calls.push(['spawn', id, processName]); guests.set(id, processName); return {}; },
    async writeStdin(id, text) {
      for (const line of text.split('\n').filter(Boolean)) {
        const record = JSON.parse(line);
        if (f.answers && record.type === 'control_request' && record.request.subtype === 'initialize')
          f.say(id, { type: 'control_response', response: { subtype: 'success', request_id: record.request_id, response: { commands: [] } } });
      }
    },
    async kill(id, signal) { calls.push(['kill', id, signal]); if (guests.delete(id)) setImmediate(() => callbacks[2](id, null, signal)); },
  };
  f.options = {
    provisionVm: async settings => { calls.push(['provision', settings.dataDir]); return { bundle: '/fixture/claudevm.bundle', sdkStorageSubpath: 'fixture/sdk', sdkVersion: '1.0.0', referenceRoot: '/fixture/reference' }; },
    loadNative: async () => ({ vm, events: native }),
  };
  f.runtime = createCoworkRuntime(event => events.push(event), f.options);
  t.after(async () => { await f.runtime.dispatch('stop', {}).catch(() => {}); fs.rmSync(root, { recursive: true, force: true }); });
  return f;
}
const statuses = f => f.events.filter(event => event.event === 'status' && event.status).map(event => event.status);

test('the fixture VM runs a launch end to end: one start, the guest initialized, its records delivered as the turn\'s', async t => {
  const f = fixture(t);
  assert.deepEqual(await f.runtime.dispatch('open', f.launch('cw-a', 'turn-1')), { commands: [] });
  assert.deepEqual([f.count('provision'), f.count('startVM'), f.count('installSdk'), f.count('spawn')], [1, 1, 1, 1]);
  assert.deepEqual(statuses(f), ['preparing', 'booting', 'ready']);
  f.say(f.last('spawn')[1], { type: 'assistant', uuid: 'u1', message: { id: 'm1', content: [] } }); await tick();
  assert.deepEqual(f.events.at(-1), { event: 'message', sessionId: 'cw-a', turnId: 'turn-1', record: { type: 'assistant', uuid: 'u1', message: { id: 'm1', content: [] } } });
});

for (const stale of [false, true]) test(`a VM that stopped is started again by the next launch${stale ? ' (even while the native probe still answers "connected")' : ''}`, async t => {
  const f = fixture(t);
  await f.runtime.dispatch('open', f.launch('cw-a', 'turn-1'));
  f.stopVm({ stale });
  // The running turn ends on the cause, as before.
  await until(() => f.events.some(event => event.event === 'exit' && event.turnId === 'turn-1'), 'the guest process of the stopped VM ends');
  assert.deepEqual(f.events.find(event => event.event === 'failure'), { event: 'failure', sessionId: 'cw-a', turnId: 'turn-1', error: 'Cowork VM stopped.' });
  // The next launch boots a VM again instead of failing on the one that is gone.
  assert.deepEqual(await within(f.runtime.dispatch('open', f.launch('cw-a', 'turn-2')), 3000), { commands: [] });
  assert.deepEqual([f.count('provision'), f.count('startVM'), f.count('installSdk'), f.count('spawn')], [2, 2, 2, 2]);
  assert.deepEqual(statuses(f), ['preparing', 'booting', 'ready', 'preparing', 'booting', 'ready']);
  assert.ok(f.calls.findLastIndex(call => call[0] === 'stopVM') < f.calls.findLastIndex(call => call[0] === 'startVM'), 'the old VM is taken down before the new one starts');
  f.say(f.last('spawn')[1], { type: 'assistant', uuid: 'u2', message: { id: 'm2', content: [] } }); await tick();
  assert.equal(f.events.at(-1).turnId, 'turn-2');
});

test('a guest that went away without the VM stopping: the next launch reuses the VM if the guest is back, and starts a new one if not', async t => {
  const f = fixture(t);
  await f.runtime.dispatch('open', f.launch('cw-a', 'turn-1'));
  f.disconnect();
  await until(() => f.events.some(event => event.event === 'exit' && event.turnId === 'turn-1'), 'the guest process ends');
  assert.equal(f.events.find(event => event.event === 'failure').error, 'Cowork VM disconnected.');
  f.reconnect();
  await f.runtime.dispatch('open', f.launch('cw-a', 'turn-2'));
  assert.equal(f.count('startVM'), 1, 'the guest came back: the same VM');
  f.disconnect();
  await until(() => f.events.some(event => event.event === 'exit' && event.turnId === 'turn-2'), 'the guest process ends');
  assert.deepEqual(await within(f.runtime.dispatch('open', f.launch('cw-a', 'turn-3')), 3000), { commands: [] });
  assert.deepEqual([f.count('startVM'), f.count('installSdk')], [2, 2]);
  assert.ok(f.calls.findLastIndex(call => call[0] === 'stopVM') < f.calls.findLastIndex(call => call[0] === 'startVM'), 'the VM without a guest is taken down first');
});

test('a launch caught mid-way by the stop fails on the cause; launches after it share one new start; nothing starts once the runtime stopped', async t => {
  const f = fixture(t);
  await f.runtime.dispatch('open', f.launch('cw-a', 'turn-1'));
  // cw-b's launch is past the boot and waits on its credential approval when the VM stops.
  f.credential = deferred();
  const caught = f.runtime.dispatch('open', f.launch('cw-b', 'turn-1', { provider: { model: 'fixture-model', env: { ANTHROPIC_API_KEY: 'fixture-key' } } }));
  const failed = assert.rejects(caught, /^Error: Cowork VM stopped\.$/);
  await f.credentialAsked.promise;
  f.stopVm();
  f.credential.resolve(); f.credential = null;
  await failed;
  assert.equal(f.count('spawn'), 1, 'no guest process is asked of a VM that is gone');
  await Promise.all([f.runtime.dispatch('open', f.launch('cw-a', 'turn-2')), f.runtime.dispatch('open', f.launch('cw-b', 'turn-2'))]);
  assert.deepEqual([f.count('startVM'), f.count('spawn')], [2, 3]);
  await f.runtime.dispatch('stop', {});
  const stops = f.count('stopVM');
  f.stopVm(); await tick();
  await assert.rejects(f.runtime.dispatch('open', f.launch('cw-a', 'turn-3')), /Cowork runtime stopped\./);
  assert.deepEqual([f.count('startVM'), f.count('stopVM')], [2, stops]);
});

// main-host.mjs request: the deadline of a launch, against the real runtime.
test('a launch that outlives the host deadline is cancelled: its guest process is retired and nothing reaches the ended turn', async t => {
  const f = fixture(t), seen = [];
  const host = new CoworkMainHost({ load: async () => ({ createCoworkRuntime: send => { f.runtime = createCoworkRuntime(send, f.options); return f.runtime; } }) });
  host.on('event', event => seen.push(event));
  f.answers = false; // The guest CLI never answers initialize: the launch hangs.
  await assert.rejects(within(host.request('open', f.launch('cw-a', 'turn-1'), 80), 3000), /^Error: Cowork open timed out\.$/);
  const guest = f.last('spawn')[1];
  await until(() => f.calls.some(call => call[0] === 'kill' && call[1] === guest), 'the guest process of the timed-out launch is stopped');
  await until(() => !f.guests.has(guest), 'the guest process ends');
  f.say(guest, { type: 'assistant', uuid: 'late', message: { id: 'm', content: [] } }); await tick();
  assert.deepEqual(seen.filter(event => event.event === 'message'), []);
  // The session launches again on the same VM.
  f.answers = true;
  assert.deepEqual(await host.request('open', f.launch('cw-a', 'turn-2'), 3000), { commands: [] });
  assert.deepEqual([f.count('startVM'), f.count('spawn')], [1, 2]);
  f.say(f.last('spawn')[1], { type: 'assistant', uuid: 'u', message: { id: 'm', content: [] } }); await tick();
  assert.deepEqual(seen.filter(event => event.event === 'message').map(event => event.turnId), ['turn-2']);
  await host.stop();
});

test('a launch whose deadline passes while the VM boots never starts a guest process', async t => {
  const f = fixture(t), boot = deferred();
  const host = new CoworkMainHost({ load: async () => ({ createCoworkRuntime: send => { f.runtime = createCoworkRuntime(send, { ...f.options,
    provisionVm: async settings => { await boot.promise; return f.options.provisionVm(settings); } }); return f.runtime; } }) });
  await assert.rejects(within(host.request('open', f.launch('cw-a', 'turn-1'), 40), 3000), /Cowork open timed out\./);
  boot.resolve();
  await until(() => f.count('installSdk') === 1, 'the VM finishes booting');
  await tick(); await tick();
  assert.equal(f.count('spawn'), 0);
  // The boot was not wasted: the next launch uses it.
  assert.deepEqual(await host.request('open', f.launch('cw-a', 'turn-2'), 3000), { commands: [] });
  assert.deepEqual([f.count('startVM'), f.count('spawn')], [1, 1]);
  await host.stop();
});
