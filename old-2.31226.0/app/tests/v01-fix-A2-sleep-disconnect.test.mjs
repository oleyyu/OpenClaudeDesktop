// v01-fix A2 F4 (port of next-4.16336.0 code-bugcheck-settings-lifecycle-4): a turn cut off by a core disconnect (or
// approval-invalidated) stayed in flight in the sleep record, so a later suspend/resume showed the sleep-interruption
// band for a session that had long stopped. The disconnect now ends those turns in the sleep record as a failed result.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import desktop from '../electron/desktop-settings.cjs';
import sleepModule from '../electron/sleep-interruption.cjs';

const { createDesktopSettings } = desktop;
const { GRACE_MS } = sleepModule;

function fixture() {
  const powerMonitor = Object.assign(new EventEmitter(), { isOnBatteryPower: () => false, getSystemIdleTime: () => 0 });
  const events = [];
  const config = { threadIds: ['s1'], archivedThreadIds: [], threadMetadata: {}, sessionMetadata: {} };
  class N extends EventEmitter { static isSupported() { return false; } show() {} close() {} }
  const service = createDesktopSettings({
    app: { dock: null, getLoginItemSettings: () => ({ openAtLogin: false }) },
    powerSaveBlocker: { start: () => 1, stop() {} }, powerMonitor, Notification: N,
    getConfig: () => config, getClient: () => null, sessionOperations: { isActive: () => undefined },
    save() {}, emit: (e) => events.push(e), getWindow: () => null, gitStatus: async () => ({}),
    lidBlocker: { isActive: () => false, start() {}, stop() {} },
    keepAwakeTimers: { setInterval: () => null, clearInterval() {} },
  });
  service.start();
  const bands = () => events.filter((e) => e.kind === 'desktop-sleep-interruption');
  return { service, powerMonitor, bands };
}

for (const [name, lost] of [
  ['connection lost', { kind: 'connection', connected: false }],
  ['approval-invalidated', { kind: 'approval-invalidated' }],
]) {
  test(`${name}: a later sleep does not flag the turn the disconnect already ended`, (t) => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
    t.after(() => mock.timers.reset());
    const { service, powerMonitor, bands } = fixture();
    t.after(() => service.dispose());
    service.observe({ method: 'turn/started', params: { threadId: 's1', turn: { id: 't1' } } });
    service.observe(lost);
    mock.timers.tick(3_600_000);
    powerMonitor.emit('suspend');
    mock.timers.tick(60_000);
    powerMonitor.emit('resume');
    mock.timers.tick(GRACE_MS + 500);
    assert.deepEqual(bands(), []);
    assert.equal(service.sleepInterruption('s1'), null);
    // Reconnected and the session runs again: a turn the sleep really interrupts still gets the band.
    service.observe({ kind: 'connection', connected: true });
    service.observe({ method: 'turn/started', params: { threadId: 's1', turn: { id: 't2' } } });
    powerMonitor.emit('suspend');
    mock.timers.tick(60_000);
    powerMonitor.emit('resume');
    service.observe({ method: 'turn/completed', params: { threadId: 's1', turn: { id: 't2', status: 'failed' } } });
    assert.equal(bands().length, 1);
    assert.ok(service.sleepInterruption('s1'));
  });
}

test('a turn suspended mid-flight whose core drops right after the wake still shows the band', (t) => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  t.after(() => mock.timers.reset());
  const { service, powerMonitor, bands } = fixture();
  t.after(() => service.dispose());
  service.observe({ method: 'turn/started', params: { threadId: 's1', turn: { id: 't1' } } });
  powerMonitor.emit('suspend');
  mock.timers.tick(60_000);
  powerMonitor.emit('resume');
  mock.timers.tick(1_000);
  service.observe({ kind: 'connection', connected: false });
  assert.equal(bands().length, 1);
  assert.ok(service.sleepInterruption('s1'));
  mock.timers.tick(GRACE_MS);
  assert.equal(bands().length, 1, 'shown once');
});
