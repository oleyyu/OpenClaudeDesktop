// port-v02 (0.3 → 0.2 Code page, notices lane): the sleep notice (main-process sleep interruption record → renderer
// store → notice entry), the usage notice's live reset countdown, the archived note's kept-worktree Discard changes, the
// session-action failure toast that replaces Code's strip, and the /status session meta rows.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => fs.readFileSync(`${root}${file}`, 'utf8');
const { createSleepInterruptions, GRACE_MS } = require('../electron/sleep-interruption.cjs');
const { createDesktopSettings } = require('../electron/desktop-settings.cjs');
const sleepModel = await import('../src/sleep-notice-model.mjs');
const { keptAwakeShownFor } = await import('../src/kept-awake-model.mjs');
const usage = await import('../electron/usage-model.mjs');
const archived = await import('../src/archived-banner-model.mjs');
const ops = await import('../src/session-operation-toast.mjs');
const { sessionInfoMeta, sessionInfoRows } = await import('../src/session-info-rows-model.mjs');
const zh = (await import('../electron/i18n/zh-CN/code-port-notices.mjs')).default;
const zhAll = (await import('../electron/i18n/zh-CN/index.mjs')).default;

// ---------------------------------------------------------------- sleep interruption (main process)
function harness({ running = () => false } = {}) {
  let clock = 1000;
  const timers = new Map(); let next = 1;
  const changes = [];
  const model = createSleepInterruptions({
    now: () => clock, setTimer: (fn, ms) => { const id = next++; timers.set(id, { fn, at: clock + ms }); return id; },
    clearTimer: (id) => timers.delete(id), onChange: (id, value) => changes.push([id, value]), stillRunning: running,
  });
  const advance = (ms) => { clock += ms; for (const [id, timer] of [...timers]) if (timer.at <= clock) { timers.delete(id); timer.fn(); } };
  return { model, changes, advance, at: () => clock };
}

test('sleep: a turn cut off by sleep and gone after the 10s grace becomes {suspendedAt, wakeAt}', () => {
  const h = harness();
  h.model.turnStarted('t1', 'turn-1');
  h.model.suspend(1000);
  h.advance(30_000);
  const wakeAt = h.at();
  h.model.resume(wakeAt);
  assert.equal(h.model.get('t1'), null, 'held for the grace period');
  h.advance(GRACE_MS);
  assert.deepEqual(h.model.get('t1'), { suspendedAt: 1000, wakeAt });
  assert.deepEqual(h.changes, [['t1', { suspendedAt: 1000, wakeAt }]]);
});

test('sleep: a turn that finishes fine in the grace drops the record; progress >2s after the wake clears a shown one', () => {
  const ok = harness();
  ok.model.turnStarted('t1', 'turn-1'); ok.model.suspend(1000); ok.advance(5000); ok.model.resume(ok.at());
  assert.equal(ok.model.message('t1', 'result', { isError: false, at: ok.at() }), 'none');
  ok.advance(GRACE_MS);
  assert.deepEqual(ok.changes, []);
  const h = harness({ running: () => true });
  h.model.turnStarted('t1', 'turn-1'); h.model.suspend(1000); h.advance(5000);
  const wakeAt = h.at(); h.model.resume(wakeAt); h.advance(GRACE_MS);
  assert.equal(h.model.get('t1'), null, 'still running at the grace: keeps waiting');
  assert.equal(h.model.message('t1', 'result', { isError: true, at: h.at() }), 'promoted');
  h.model.turnStarted('t1', 'turn-2');
  assert.equal(h.model.message('t1', 'progress', { at: h.at() + 1 }), 'cleared');
  assert.deepEqual(h.changes.at(-1), ['t1', null]);
});

test('sleep: desktop-settings listens to powerMonitor suspend / resume and sends desktop-sleep-interruption', (t) => {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_000_000 });
  t.after(() => mock.timers.reset());
  const events = [], pm = new EventEmitter(), window = new EventEmitter();
  pm.isOnBatteryPower = () => false; window.isFocused = () => true;
  class Notice extends EventEmitter { static isSupported() { return false; } }
  const config = { threadIds: ['t'], archivedThreadIds: [], keepAwake: false, completeNotifications: 'off', notificationSound: 'none' };
  const service = createDesktopSettings({ app: { dock: { setBadge() {}, bounce() {} }, getLoginItemSettings: () => ({ openAtLogin: false }) }, powerMonitor: pm,
    powerSaveBlocker: { start: () => 1, stop() {} }, Notification: Notice, getConfig: () => config, getClient: () => null,
    sessionOperations: { assertAvailable() {}, reserveMessage: () => () => {}, isActive: () => false }, save() {}, emit: (event) => events.push(event), getWindow: () => window,
    gitStatus: async () => ({}), systemIdleMs: () => 0, keepAwakeTimers: { setInterval: () => 1, clearInterval() {} }, keepAwakeLog() {} });
  service.start();
  service.observe({ method: 'turn/started', params: { threadId: 't', turn: { id: 'a' } } });
  pm.emit('suspend');
  mock.timers.tick(60_000);
  pm.emit('resume');
  // The core reports the turn failed after the wake (the connection dropped while asleep): shown at once.
  service.observe({ method: 'turn/completed', params: { threadId: 't', turn: { id: 'a', status: 'failed' } } });
  const sleepEvents = events.filter((event) => event.kind === 'desktop-sleep-interruption');
  assert.equal(sleepEvents.length, 1);
  assert.deepEqual(sleepEvents[0].sleepInterruption, { suspendedAt: 1_000_000, wakeAt: 1_060_000 });
  assert.deepEqual(service.sleepInterruption('t'), { suspendedAt: 1_000_000, wakeAt: 1_060_000 });
  // The person's next turn is progress after the wake: cleared for the windows.
  mock.timers.tick(5000);
  service.observe({ method: 'turn/started', params: { threadId: 't', turn: { id: 'b' } } });
  assert.deepEqual(events.filter((event) => event.kind === 'desktop-sleep-interruption').at(-1), { kind: 'desktop-sleep-interruption', threadId: 't', sleepInterruption: null });
  service.dispose();
  assert.equal(pm.listenerCount('resume'), 0);
});

// ---------------------------------------------------------------- sleep notice (renderer)
test('sleep notice: the store follows the main process; shown until dismissed or archived; copy and Continue', async () => {
  const value = { suspendedAt: Date.UTC(2026, 0, 1, 9, 30), wakeAt: Date.UTC(2026, 0, 1, 10, 0) };
  const store = sleepModel.createSleepInterruptionStore();
  let notified = 0; store.subscribe(() => notified++);
  store.observe({ kind: 'desktop-sleep-interruption', threadId: 't', sleepInterruption: value });
  assert.deepEqual(store.get('t'), value);
  store.observe({ kind: 'desktop-sleep-interruption', threadId: 't', sleepInterruption: null });
  store.observe({ kind: 'desktop-sleep-interruption', threadId: 't', sleepInterruption: null });
  assert.equal(store.get('t'), null); assert.equal(notified, 2, 'a clear of nothing does not notify');
  assert.equal(sleepModel.sleepNoticeShownFor({ sleepInterruption: value }), value.suspendedAt);
  assert.equal(sleepModel.sleepNoticeShownFor({ sleepInterruption: value, dismissedSuspendedAt: value.suspendedAt }), null);
  assert.equal(sleepModel.sleepNoticeShownFor({ sleepInterruption: value, archived: true }), null);
  const runs = [];
  const notice = sleepModel.sleepNotice({ shownFor: value.suspendedAt, formatTime: () => '9:30 AM', onContinue: () => runs.push('continue') });
  assert.equal(notice.kind, 'sleep');
  assert.equal(notice.summary, 'DeepSeek was interrupted when your computer went to sleep.');
  assert.equal(notice.details, 'DeepSeek was working on this when your computer went to sleep at 9:30 AM and hasn’t made progress since it woke up.');
  assert.deepEqual(notice.actions.map((action) => action.label), ['Continue']);
  assert.equal(sleepModel.sleepNotice({ shownFor: 1, continuing: true, onContinue() {} }).actions[0].label, 'Continuing…');
  assert.equal(sleepModel.sleepNotice({ shownFor: null }), null);
  // The kept-awake band stays away while the sleep record exists (tw: no sleepInterruption).
  assert.equal(keptAwakeShownFor({ keptAwake: { heldMs: 6e5, endedAt: 5 }, sleepInterruption: true }), null);
  // SO: a running session is stopped first; a failed stop sends nothing.
  const sent = [];
  assert.equal(await sleepModel.continueAfterSleep({ running: true, stop: async () => sent.push('stop'), send: async (text) => sent.push(text) }), 'sent');
  assert.deepEqual(sent, ['stop', 'My computer went to sleep while you were working. Please continue from where you left off.']);
  assert.equal(await sleepModel.continueAfterSleep({ running: true, stop: async () => { throw Error('no'); }, send: async () => assert.fail('sent') }), 'stop-failed');
});

test('sleep notice: main.jsx observes the event and lists the notice before the kept-awake one', () => {
  const main = read('src/main.jsx');
  assert.match(main, /keptAwakeStore\.observe\(e\);\n\s*sleepInterruptionStore\.observe\(e\);/);
  assert.match(main, /\.\.\.\(sleepNoticeEntry \? \[sleepNoticeEntry\] : \[\]\), \.\.\.\(keptAwakeNotice \? \[keptAwakeNotice\] : \[\]\)/);
});

// ---------------------------------------------------------------- usage countdown
test('usage countdown: QF / $F — the 0.2 label an hour or more out, minutes inside the hour, m:ss under ten minutes', () => {
  const now = Date.UTC(2026, 9, 5, 10, 0, 0), at = (s) => now / 1000 + s;
  assert.equal(usage.usageResetLiveText(at(90 * 60), 300, { now, locale: 'en-US' }), 'Resets in 1 hr 30 min');
  assert.equal(usage.usageResetLiveText(at(59 * 60 + 30), 300, { now, locale: 'en-US' }), 'Resets in 59 min');
  assert.equal(usage.usageResetLiveText(at(599), 300, { now, locale: 'en-US' }), 'Resets in 9:59');
  assert.equal(usage.usageResetLiveText(at(65.2), 300, { now, locale: 'en-US' }), 'Resets in 1:06');
  assert.equal(usage.usageResetLiveText(at(0), 300, { now, locale: 'en-US' }), 'Resetting…');
  assert.equal(usage.usageResetLiveText(at(-30), 300, { now, locale: 'en-US' }), 'Resetting…');
  assert.equal(usage.usageResetLiveText(null, 300, { now }), null);
  // The next change: the next whole second inside the hour, the next minute further out, none once reset.
  assert.equal(usage.usageResetLiveDelay(at(65.25), { now }), 250);
  assert.equal(usage.usageResetLiveDelay(at(2 * 3600 + 10), { now }), 10_000);
  assert.equal(usage.usageResetLiveDelay(at(0), { now }), null);
});

test('usage countdown: composerUsageNotice carries the countdown; the notice stack renders it live', () => {
  const now = Date.UTC(2026, 9, 5, 10, 0, 0), soon = now / 1000 + 30 * 60;
  const limits = (primary, extra = {}) => ({ rateLimits: null, rateLimitsByLimitId: { codex: { limitId: 'codex', primary, secondary: null, credits: null, ...extra } } });
  const near = usage.composerUsageNotice(limits({ usedPercent: 85, windowDurationMins: 300, resetsAt: soon }), { now });
  assert.equal(near.details, 'Resets in 30 min', 'the plain text stays');
  assert.deepEqual(near.countdown, { resetsAtSeconds: soon, windowDurationMins: 300, lead: null });
  const reached = usage.composerUsageNotice(limits({ usedPercent: 100, windowDurationMins: 300, resetsAt: soon }, { rateLimitReachedType: 'rate_limit_reached' }), { now });
  assert.equal(reached.countdown.resetsAtSeconds, soon);
  assert.ok(reached.details.endsWith('Resets in 30 min'));
  assert.equal(reached.details, [reached.countdown.lead, 'Resets in 30 min'].filter(Boolean).join(' '));
  const notices = read('src/source-session-notices.jsx');
  assert.match(notices, /notice\.countdown && <p className="ssn-details">/);
  assert.match(notices, /!notice\.countdown && notice\.details/);
});

// ---------------------------------------------------------------- archived note
test('archived note: the kept-worktree sentence, the discard copy and the toast copy', () => {
  assert.equal(archived.keptWorktreeSentence([]), null);
  assert.equal(archived.keptWorktreeSentence(['/w/repo-a']), 'Its worktree still has uncommitted changes on disk.');
  assert.equal(archived.keptWorktreeSentence(['/w/a', '/w/b'], 'en-US'), 'Worktrees for a and b still have uncommitted changes on disk.');
  assert.deepEqual(archived.keptWorktreeFolders({ worktree: '/w/a', changes: 2, files: [' M x'] }), ['/w/a']);
  assert.deepEqual(archived.keptWorktreeFolders({ worktree: '/w/a', changes: 0 }), []);
  assert.deepEqual(archived.keptWorktreeFolders({ worktree: '/w/a', changes: 3, shared: true }), [], 'another session works there');
  const dirty = archived.discardConfirmCopy({ worktree: '/w/a', changes: 2, files: [' M a', '?? b'] });
  assert.deepEqual([dirty.title, dirty.confirmLabel, dirty.body, dirty.changes],
    ['Discard uncommitted changes?', 'Discard', 'Discarding permanently deletes 2 uncommitted changes in this session’s worktree. The session stays archived.', [' M a', '?? b']]);
  assert.match(archived.discardConfirmCopy({ worktree: '/w/a', unknown: true }).body, /has uncommitted changes\. Discarding permanently deletes them/);
  assert.equal(archived.discardOutcomeMessage({ removed: true }), null);
  assert.equal(archived.discardOutcomeMessage({ removed: false }), 'Couldn’t discard changes. Try again.');
  assert.equal(archived.discardOutcomeMessage({ inUse: true }), 'Couldn’t discard changes because the worktree is in use. Try again shortly.');
});

test('archived note: Discard changes re-reads, confirms, then removes the worktree', async () => {
  const calls = [];
  const call = (status, removal) => async (name, payload) => { calls.push([name, payload]); return name === 'worktree-status' ? status : removal; };
  const dirty = { worktree: '/w/a', changes: 1, files: [' M a'] };
  // clean by now: nothing asked, nothing removed
  assert.equal(await archived.discardKeptWorktree({ sessionId: 's', call: call({ worktree: '/w/a', changes: 0 }), confirmDiscard: () => assert.fail('asked') }), 'kept');
  // declined
  assert.equal(await archived.discardKeptWorktree({ sessionId: 's', call: call(dirty), confirmDiscard: async () => false }), 'cancelled');
  // accepted and removed
  calls.length = 0; const steps = [];
  assert.equal(await archived.discardKeptWorktree({ sessionId: 's', call: call(dirty, { removed: true }), confirmDiscard: async (status) => (steps.push(status), true), onConfirmed: () => steps.push('confirmed') }), 'discarded');
  assert.deepEqual(calls, [['worktree-status', { threadId: 's' }], ['worktree-remove', { worktree: '/w/a' }]]);
  assert.deepEqual(steps, [dirty, 'confirmed']);
  // refused (a live session works there): the toast
  const errors = [];
  assert.equal(await archived.discardKeptWorktree({ sessionId: 's', call: call(dirty, { removed: false }), confirmDiscard: async () => true, onError: (message) => errors.push(message) }), 'failed');
  assert.deepEqual(errors, ['Couldn’t discard changes. Try again.']);
  const main = read('src/main.jsx');
  assert.match(main, /session\?\.archived && (?:!\(session && sessionSurface\(current, sessionMetadata\) === 'cowork'\) && )?<SourceArchivedBanner key=\{session\.id\} sessionId=\{session\.id\} call=\{call\}/);
  assert.doesNotMatch(main, /<div className="archive-notice">/, 'the plain one-line note is replaced');
});

// ---------------------------------------------------------------- session action toast
test('operation toast: failures toast with the official copy, a Stop is silent, an unconfirmed one warns and stays', () => {
  const tr = (text) => `«${text}»`;
  assert.equal(ops.operationFailureToast({ phase: 'completed', operation: 'fork' }, 'x'), null);
  assert.deepEqual(ops.operationFailureToast({ phase: 'failed', operation: 'compact', error: 'Task stopped.' }, 'x'), { message: null, variant: null, dismiss: true });
  assert.deepEqual(ops.operationFailureToast({ phase: 'failed', operation: 'fork', error: 'Error invoking remote method \'desktop:call\': Error: boom' }, 'x', tr),
    { message: '«Couldn’t fork this session.»', variant: 'danger', dismiss: true, log: 'boom' });
  assert.equal(ops.operationFailureToast({ phase: 'failed', operation: 'compact', error: 'e' }, 'x', tr).message, '«Couldn’t start compacting.»');
  assert.deepEqual(ops.operationFailureToast({ phase: 'failed', operation: 'review', error: '' }, 'Session action failed.'), { message: 'Session action failed.', variant: 'danger', dismiss: true });
  assert.deepEqual(ops.operationFailureToast({ phase: 'unknown', operation: 'review', error: 'No answer yet' }, 'x'), { message: 'No answer yet', variant: 'warning', dismiss: false });
  assert.equal(ops.operationFailureReported({ error: 'boom' }, 'boom'), true);
  assert.equal(ops.operationFailureReported({ error: 'boom' }, undefined), false);
});

test('operation toast: the fork info toast after 400ms, closed when the fork settles; Code draws no strip', () => {
  const added = [], closed = [], timers = [];
  const toasts = { add: (message, options) => (added.push([message, options]), 7), close: (id) => closed.push(id) };
  const schedule = (fn, ms) => (timers.push([fn, ms]), timers.length), cancel = () => {};
  const quick = ops.startForkingToast(toasts, 'Forking session…', { schedule, cancel });
  quick();
  assert.deepEqual([added, closed], [[], []], 'a fork faster than 400ms shows nothing');
  const slow = ops.startForkingToast(toasts, 'Forking session…', { schedule, cancel });
  assert.equal(timers.at(-1)[1], ops.FORK_TOAST_DELAY_MS);
  timers.at(-1)[0]();
  slow();
  assert.deepEqual(added, [['Forking session…', { variant: 'neutral', timeout: Infinity, dedupe: false }]]);
  assert.deepEqual(closed, [7]);
  const main = read('src/main.jsx');
  assert.match(main, /\{mode !== "code" && operation && (?:!\(operation\.operation === "fork" && chatLane\.hidesForkStatus\(current\)\) && )?<div className="session-operation-status"/);
  assert.match(main, /finally \{ actionLock\.current\.delete\(id\); stopForkToast\(\); settleOperationCall\(id, thrown\); \}/);
  assert.match(main, /finally \{ actionLock\.current\.delete\(target\.id\); stopForkToast\(\); settleOperationCall\(target\.id, thrown\); \}/);
});

// ---------------------------------------------------------------- /status session meta rows
test('/status rows: started, worktree origin, additional folders, fork parent and scheduled task', () => {
  const session = { id: 's2', createdAt: 1_790_000_000, forkedFromId: 's1', cwd: '/w/repo-wt' };
  const metadata = { originCwd: '/code/repo', scheduledTaskId: 'task-9' };
  assert.deepEqual(sessionInfoMeta({ session, metadata, cwd: '/w/repo-wt', additionalFolders: ['/w/repo-wt', '/extra', '/extra'] }), {
    originCwd: '/code/repo', hasDesktopWorktree: true, additionalDirectories: ['/extra'], createdAt: 1_790_000_000_000,
    forkedFromSessionId: 's1', scheduledTaskId: 'task-9' });
  const rows = sessionInfoRows({ session, metadata, cwd: '/w/repo-wt', additionalFolders: ['/extra'] }, { titleOf: (id) => (id === 's1' ? 'Parent work' : null), locale: 'en-US' });
  assert.deepEqual(rows.map((row) => row.key), ['started', 'folder', 'additional', 'forked', 'scheduled']);
  assert.deepEqual(rows.slice(1).map((row) => [row.label, row.value, row.detail]), [
    ['Folder', '/code/repo', 'The workspace is a worktree of this folder.'],
    ['Additional folders', '/extra', undefined],
    ['Forked from', 'Parent work', 's1'],
    ['Scheduled task', 'Started by a scheduled task', 'task-9'],
  ]);
  assert.equal(rows[0].label, 'Started on');
  // A plain session in its own folder adds only when it started.
  assert.deepEqual(sessionInfoRows({ session: { id: 'p', createdAt: 1_790_000_000, cwd: '/a' }, metadata: {}, cwd: '/a' }).map((row) => row.key), ['started']);
  assert.deepEqual(sessionInfoRows({}), []);
  assert.match(read('src/source-session-actions.jsx'), /infoRows=\[\] \}\) \{/);
  assert.match(read('src/main.jsx'), /infoRows:sessionInfoRows\(\{session,metadata:sessionMetadata\[current\]\?\?null,cwd:workdir,additionalFolders\}/);
});

// ---------------------------------------------------------------- copy
test('every string this lane shows has a zh-CN translation that the merged catalog keeps', () => {
  for (const [key, value] of Object.entries(zh)) {
    assert.ok(typeof value === 'string' && value, key);
    assert.equal(zhAll[key], value, `merged catalog keeps ${key}`);
  }
  for (const key of ['Discard uncommitted changes?', 'Discard', 'Discard changes', 'Unarchiving…', 'Restore session', 'Folder', 'Scheduled task', 'Continue', 'Forking session…', 'Couldn’t fork this session.'])
    assert.ok(zhAll[key], `existing translation: ${key}`);
});
