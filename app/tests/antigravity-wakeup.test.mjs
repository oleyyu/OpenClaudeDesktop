import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const wakeup = require('../electron/antigravity-wakeup.cjs');
const desktop = require('../electron/desktop-settings.cjs');
import zhSettings from '../electron/i18n/zh-CN/settings.mjs';

test('parseAntigravityGeminiQuota parses TSV active and refreshed windows and ignores Claude bucket', () => {
  const activeTsv = [
    'Gemini Models\tWeekly Limit Remaining\t80%\t2026-12-13T00:43:43Z',
    'Gemini Models\tFive Hour Limit Remaining\t98%\t2026-12-08T16:39:02Z',
    'Claude and GPT models\tWeekly Limit Remaining\t95%\t2026-12-08T23:58:36Z',
    'Claude and GPT models\tFive Hour Limit Remaining\t100%\t1970-01-01T00:00:00Z',
  ].join('\n');

  const active = wakeup.parseAntigravityGeminiQuota(activeTsv);
  assert.equal(active.groupName, 'Gemini Models');
  assert.equal(active.fiveHour.remainingPercent, 98);
  assert.equal(active.fiveHour.usedPercent, 2);
  assert.equal(active.fiveHour.resetsAt, Math.floor(Date.parse('2026-12-08T16:39:02Z') / 1000));
  assert.equal(active.weekly.remainingPercent, 80);

  const refreshedTsv = [
    'Gemini Models\tWeekly Limit Remaining\t79%\t2026-12-13T00:43:43Z',
    'Gemini Models\tFive Hour Limit Remaining\t100%\t1970-01-01T00:00:00Z',
  ].join('\n');
  const refreshed = wakeup.parseAntigravityGeminiQuota(refreshedTsv);
  assert.equal(refreshed.fiveHour.remainingPercent, 100);
  assert.equal(refreshed.fiveHour.usedPercent, 0);
  assert.equal(refreshed.fiveHour.resetsAt, null);

  const ttyOutput = [
    'Quota:',
    'Gemini Models          Weekly Limit Remaining     80%   2026-12-13 08:43 CST',
    'Gemini Models          Five Hour Limit Remaining  100%  1970-01-01 08:00 CST',
  ].join('\n');
  const ttyParsed = wakeup.parseAntigravityGeminiQuota(ttyOutput);
  assert.equal(ttyParsed.fiveHour.remainingPercent, 100);
  assert.equal(ttyParsed.fiveHour.resetsAt, null);

  const claudeOnly = 'Claude and GPT models\tFive Hour Limit Remaining\t100%\t1970-01-01T00:00:00Z\n';
  assert.equal(wakeup.parseAntigravityGeminiQuota(claudeOnly), null);
});

test('evaluateWakeUpQuota distinguishes refreshed, active countdown, expired reset, and exhausted weekly quota', () => {
  const nowMs = Date.parse('2026-12-08T12:00:00Z');
  const nowSec = Math.floor(nowMs / 1000);

  assert.equal(
    wakeup.evaluateWakeUpQuota({ fiveHour: { remainingPercent: 100, usedPercent: 0, resetsAt: null }, weekly: { remainingPercent: 80, usedPercent: 20, resetsAt: nowSec + 86400 } }, nowMs).action,
    'wakeup',
  );

  const active = wakeup.evaluateWakeUpQuota({ fiveHour: { remainingPercent: 95, usedPercent: 5, resetsAt: nowSec + 3600 }, weekly: { remainingPercent: 80, usedPercent: 20, resetsAt: nowSec + 86400 } }, nowMs);
  assert.equal(active.action, 'wait');
  assert.equal(active.nextCheckAt, (nowSec + 3600) * 1000 + wakeup.RESET_GRACE_MS);

  const expired = wakeup.evaluateWakeUpQuota({ fiveHour: { remainingPercent: 100, usedPercent: 0, resetsAt: nowSec - 5 }, weekly: { remainingPercent: 80, usedPercent: 20, resetsAt: nowSec + 86400 } }, nowMs);
  assert.equal(expired.action, 'wakeup');

  const weeklyOut = wakeup.evaluateWakeUpQuota({ fiveHour: { remainingPercent: 100, usedPercent: 0, resetsAt: null }, weekly: { remainingPercent: 0, usedPercent: 100, resetsAt: nowSec + 7200 } }, nowMs);
  assert.equal(weeklyOut.action, 'skip');
  assert.equal(weeklyOut.reason, 'weekly_exhausted');
});

test('formatPmsetDateTime, buildPmsetWakeSudoersRule, and extractConversationId format safely', () => {
  const localDate = new Date(2026, 11, 8, 23, 5, 9); // Dec 8, 2026 23:05:09 local
  assert.equal(wakeup.formatPmsetDateTime(localDate.getTime()), '12/08/26 23:05:09');

  const rule = wakeup.buildPmsetWakeSudoersRule('oleyyu');
  assert.match(rule, /^oleyyu ALL=\(root\) NOPASSWD: \/usr\/bin\/pmset schedule wake /);
  assert.match(rule, /\/usr\/bin\/pmset schedule cancel wake /);
  assert.match(rule, /OpenClaudeDesktop/);
  assert.throws(() => wakeup.buildPmsetWakeSudoersRule('bad user; rm -rf /'));

  const id = '831d52cb-d751-4322-a0ca-63c297a53d72';
  assert.equal(wakeup.extractConversationId(`log line\n{"conversation_id":"${id}","ok":true}\n`), id);
  assert.equal(wakeup.extractConversationId('plain ok'), null);
});

test('hasNopasswdWakeSchedulePermission requires real NOPASSWD root rules and rejects password-gated admin rules', async () => {
  const adminOnlyWithLidSleep = [
    'Matching Defaults entries for oleyyu on Oleys-MacBook-Air:',
    '    env_reset, !log_allowed',
    '',
    'User oleyyu may run the following commands on Oleys-MacBook-Air:',
    '    (ALL) ALL',
    '    (root) NOPASSWD: /usr/bin/pmset -a disablesleep 0, /usr/bin/pmset -a',
    '        disablesleep 1',
  ].join('\n');
  assert.equal(wakeup.hasNopasswdWakeSchedulePermission(adminOnlyWithLidSleep), false);

  const wrappedOpenClaudeWake = [
    'User oleyyu may run the following commands on Oleys-MacBook-Air:',
    '    (ALL) ALL',
    '    (root) NOPASSWD: /usr/bin/pmset schedule wake',
    '        [0-9][0-9]/[0-9][0-9]/[0-9][0-9]',
    '        [0-9][0-9]\\:[0-9][0-9]\\:[0-9][0-9] OpenClaudeDesktop,',
    '        /usr/bin/pmset schedule cancel wake',
    '        [0-9][0-9]/[0-9][0-9]/[0-9][0-9]',
    '        [0-9][0-9]\\:[0-9][0-9]\\:[0-9][0-9] OpenClaudeDesktop',
  ].join('\n');
  assert.equal(wakeup.hasNopasswdWakeSchedulePermission(wrappedOpenClaudeWake), true);

  assert.equal(
    wakeup.hasNopasswdWakeSchedulePermission('User u may run the following commands on h:\n    (root) NOPASSWD: ALL'),
    true,
  );
  assert.equal(
    wakeup.hasNopasswdWakeSchedulePermission('User u may run the following commands on h:\n    (ALL : ALL) NOPASSWD: /usr/bin/pmset'),
    true,
  );
  assert.equal(
    wakeup.hasNopasswdWakeSchedulePermission('User u may run the following commands on h:\n    (nobody) NOPASSWD: ALL'),
    false,
  );
  assert.equal(
    wakeup.hasNopasswdWakeSchedulePermission(
      'User u may run the following commands on h:\n' +
      '    (root) NOPASSWD: /usr/bin/pmset schedule wake [0-9][0-9]/[0-9][0-9]/[0-9][0-9] [0-9][0-9]\\:[0-9][0-9]\\:[0-9][0-9] OpenClaudeDesktop, ' +
      'PASSWD: /usr/bin/pmset schedule cancel wake [0-9][0-9]/[0-9][0-9]/[0-9][0-9] [0-9][0-9]\\:[0-9][0-9]\\:[0-9][0-9] OpenClaudeDesktop',
    ),
    false,
  );

  // ensureWakeScheduleSudoPermission must prompt via osascript when only (ALL) ALL is present, then re-verify.
  let installed = false;
  const calls = [];
  const fakeRun = async (file, args) => {
    calls.push([file, args]);
    if (file === '/usr/bin/sudo') {
      assert.deepEqual(args, ['-n', '-l']);
      return { stdout: installed ? wrappedOpenClaudeWake : adminOnlyWithLidSleep, stderr: '' };
    }
    if (file === '/usr/bin/osascript') {
      installed = true;
      return { stdout: '', stderr: '' };
    }
    throw new Error(`unexpected call: ${file}`);
  };
  assert.equal(await wakeup.checkWakeScheduleSudoPermission({ run: fakeRun, platform: 'darwin' }), false);
  assert.equal(await wakeup.ensureWakeScheduleSudoPermission({ run: fakeRun, platform: 'darwin', user: 'oleyyu' }), true);
  assert.equal(calls.filter(([f]) => f === '/usr/bin/osascript').length, 1);
  assert.equal(calls.filter(([f]) => f === '/usr/bin/sudo').length, 3);

  // If sudo -n -l still lacks NOPASSWD after osascript, ensureWakeScheduleSudoPermission must fail loudly.
  const brokenRun = async (file) => {
    if (file === '/usr/bin/sudo') return { stdout: adminOnlyWithLidSleep, stderr: '' };
    if (file === '/usr/bin/osascript') return { stdout: '', stderr: '' };
    throw new Error(`unexpected call: ${file}`);
  };
  await assert.rejects(
    () => wakeup.ensureWakeScheduleSudoPermission({ run: brokenRun, platform: 'darwin', user: 'oleyyu' }),
    /Unable to configure macOS wake schedule permissions\./,
  );
});

function createFakePower() {
  let nextId = 1;
  const active = new Map();
  const powerSaveBlocker = {
    start(type) {
      const id = nextId++;
      active.set(id, type);
      return id;
    },
    stop(id) {
      active.delete(id);
    },
    isStarted(id) {
      return active.has(id);
    },
    activeCount: () => active.size,
  };
  const powerMonitor = new EventEmitter();
  powerMonitor.isOnBatteryPower = () => true;
  return { powerSaveBlocker, powerMonitor };
}

test('createAntigravityWakeUp waits without holding idle blocker when countdown is active and schedules pmset wake', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-wakeup-'));
  const stateFile = path.join(dir, 'state.json');
  const nowMs = Date.parse('2026-12-08T12:00:00Z');
  const resetsAt = Math.floor(Date.parse('2026-12-08T17:00:00Z') / 1000);
  const { powerSaveBlocker, powerMonitor } = createFakePower();
  const scheduled = [];
  const cancelled = [];
  let wakeCalls = 0;

  const config = { antigravityWakeUp: true, antigravityWakeUpSystemSleep: true };
  const svc = wakeup.createAntigravityWakeUp({
    getConfig: () => config,
    powerSaveBlocker,
    powerMonitor,
    stateFile,
    platform: 'darwin',
    now: () => nowMs,
    runner: {
      isAvailable: () => true,
      readQuota: async () => ({ fiveHour: { remainingPercent: 92, usedPercent: 8, resetsAt }, weekly: { remainingPercent: 80, usedPercent: 20, resetsAt: resetsAt + 86400 } }),
      sendWakeUp: async () => { wakeCalls++; return { conversationId: null }; },
    },
    wakeScheduler: {
      checkPermission: async () => true,
      schedule: async (label) => { scheduled.push(label); return true; },
      cancel: async (label) => { cancelled.push(label); },
    },
  });

  const snap = await svc.sync();
  assert.equal(wakeCalls, 0);
  assert.equal(snap.state, 'waiting');
  assert.equal(snap.resetsAt, resetsAt);
  assert.equal(scheduled.length, 1);
  assert.equal(scheduled[0], wakeup.formatPmsetDateTime(resetsAt * 1000 - wakeup.WAKE_LEAD_MS));
  // Crucially, no powerSaveBlocker remains held while waiting 5 hours (near-zero battery drain).
  assert.equal(powerSaveBlocker.activeCount(), 0);

  // Turning off cancels the scheduled pmset wake.
  config.antigravityWakeUp = false;
  const offSnap = await svc.sync();
  assert.equal(offSnap.state, 'disabled');
  assert.equal(cancelled.length, 1);
  assert.equal(cancelled[0], scheduled[0]);
  svc.dispose();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('createAntigravityWakeUp sends minimal wake-up on refreshed quota, schedules next pmset wake, and respects cooldown', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-wakeup-'));
  const stateFile = path.join(dir, 'state.json');
  let nowMs = Date.parse('2026-12-08T17:00:10Z');
  const nextResetsAt = Math.floor(Date.parse('2026-12-08T22:00:12Z') / 1000);
  const { powerSaveBlocker, powerMonitor } = createFakePower();
  const events = [];
  const scheduled = [];
  let readCount = 0;
  let wakeCalls = 0;

  const config = { antigravityWakeUp: true, antigravityWakeUpSystemSleep: true };
  const svc = wakeup.createAntigravityWakeUp({
    getConfig: () => config,
    powerSaveBlocker,
    powerMonitor,
    emit: (e) => events.push(e),
    stateFile,
    platform: 'darwin',
    now: () => nowMs,
    runner: {
      isAvailable: () => true,
      readQuota: async () => {
        readCount++;
        if (readCount === 1) {
          return { fiveHour: { remainingPercent: 100, usedPercent: 0, resetsAt: null }, weekly: { remainingPercent: 80, usedPercent: 20, resetsAt: nextResetsAt + 86400 } };
        }
        return { fiveHour: { remainingPercent: 99, usedPercent: 1, resetsAt: nextResetsAt }, weekly: { remainingPercent: 80, usedPercent: 20, resetsAt: nextResetsAt + 86400 } };
      },
      sendWakeUp: async () => {
        wakeCalls++;
        // While sending wake-up prompt, prevent-app-suspension MUST be held.
        assert.equal(powerSaveBlocker.activeCount(), 1);
        return { conversationId: '831d52cb-d751-4322-a0ca-63c297a53d72' };
      },
    },
    wakeScheduler: {
      checkPermission: async () => true,
      schedule: async (label) => { scheduled.push(label); return true; },
      cancel: async () => {},
    },
  });

  const snap = await svc.checkNow({ reason: 'timer' });
  assert.equal(wakeCalls, 1);
  assert.equal(snap.resetsAt, nextResetsAt);
  assert.equal(snap.lastWakeUpAt, nowMs);
  assert.equal(scheduled.length, 1);
  assert.equal(powerSaveBlocker.activeCount(), 0, 'temp blocker must be released after wake-up finishes');
  assert.ok(events.some((e) => e.kind === 'antigravity-wakeup-triggered'));

  // Even if quota still appeared 100% 1 minute later, cooldown prevents double-sending.
  nowMs += 60_000;
  readCount = 0;
  await svc.checkNow({ reason: 'manual' });
  assert.equal(wakeCalls, 1);

  svc.dispose();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('createAntigravityWakeUp holds temporary blocker on Dark Wake resume and sends wake-up once network settles', async () => {
  let nowMs = Date.parse('2026-12-08T16:59:45Z');
  const nextResetsAt = Math.floor(Date.parse('2026-12-08T22:00:10Z') / 1000);
  const { powerSaveBlocker, powerMonitor } = createFakePower();
  const timers = [];
  let wakeCalls = 0;
  let readAttempt = 0;

  const config = { antigravityWakeUp: true, antigravityWakeUpSystemSleep: true };
  const svc = wakeup.createAntigravityWakeUp({
    getConfig: () => config,
    powerSaveBlocker,
    powerMonitor,
    platform: 'darwin',
    now: () => nowMs,
    setTimer: (fn, ms) => {
      const handle = { fn, ms, cleared: false };
      timers.push(handle);
      return handle;
    },
    clearTimer: (handle) => { if (handle) handle.cleared = true; },
    runner: {
      isAvailable: () => true,
      readQuota: async () => {
        readAttempt++;
        if (readAttempt === 1) throw new Error('network still reconnecting');
        if (readAttempt === 2) return { fiveHour: { remainingPercent: 100, usedPercent: 0, resetsAt: null }, weekly: { remainingPercent: 75, usedPercent: 25, resetsAt: nextResetsAt + 86400 } };
        return { fiveHour: { remainingPercent: 99, usedPercent: 1, resetsAt: nextResetsAt }, weekly: { remainingPercent: 75, usedPercent: 25, resetsAt: nextResetsAt + 86400 } };
      },
      sendWakeUp: async () => { wakeCalls++; return { conversationId: null }; },
    },
    wakeScheduler: {
      checkPermission: async () => true,
      schedule: async () => true,
      cancel: async () => {},
    },
  });

  svc.start();
  // Simulate macOS Dark Wake resume right before reset.
  powerMonitor.emit('resume');
  assert.equal(powerSaveBlocker.activeCount(), 1, 'resume must immediately hold prevent-app-suspension');

  // Fire the resume settle timer and then the transient retry timer.
  nowMs += 25_000;
  const resumeTimer = timers.find((t) => !t.cleared && t.ms >= 4000 && t.ms < 90_000);
  assert.ok(resumeTimer);
  resumeTimer.fn();
  await new Promise((r) => setTimeout(r, 20));
  const retryTimer = timers.find((t) => !t.cleared && t.ms === 10_000);
  assert.ok(retryTimer, 'should schedule transient retry after post-wake network error');
  retryTimer.fn();
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(wakeCalls, 1);
  assert.equal(powerSaveBlocker.activeCount(), 0);
  svc.dispose();
});

test('desktopPatch validates antigravityWakeUp settings and main/UI/i18n wiring is intact', () => {
  assert.deepEqual(
    desktop.desktopPatch({ antigravityWakeUp: true, antigravityWakeUpSystemSleep: false }),
    { antigravityWakeUp: true, antigravityWakeUpSystemSleep: false },
  );
  assert.throws(() => desktop.desktopPatch({ antigravityWakeUp: 'yes' }));
  assert.throws(() => desktop.desktopPatch({ antigravityWakeUpSystemSleep: 1 }));

  const mainSrc = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
  assert.match(mainSrc, /antigravity-wakeup\.cjs/);
  assert.match(mainSrc, /case "antigravity-wakeup-read":/);
  assert.match(mainSrc, /case "antigravity-wakeup-check":/);
  assert.match(mainSrc, /ensureWakeScheduleSudoPermission/);
  assert.match(mainSrc, /antigravityWakeUp\?\.dispose\(\)/);

  const settingsSrc = fs.readFileSync(new URL('../src/source-settings.jsx', import.meta.url), 'utf8');
  assert.match(settingsSrc, /antigravityWakeUpGroup/);
  assert.match(settingsSrc, /useAntigravityWakeUpStatus/);

  assert.ok(zhSettings['Antigravity Gemini 5-hour token wake-up']);
  assert.ok(zhSettings['Wake Mac from system sleep']);
});
