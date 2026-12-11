// v0.1 fix group A1 (F13): a shell-mode run's "wait" is bound to the run it started on. Its process ending wakes the
// wait at once, and a Restart of the run tab (a new generation, the output cleared) ends the wait with the waited run's
// exit code and output, never the restarted run's. A stand-in pty module drives the process (no real shell).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createTerminalService } = require('../electron/terminal-service.cjs');

function fakePty() {
  const procs = [];
  const module = {
    spawn() {
      const proc = { pid: undefined, process: '', killed: null, data: null, exit: null, write() {}, resize() {},
        kill(signal) { proc.killed = signal; }, onData(fn) { proc.data = fn; }, onExit(fn) { proc.exit = fn; } };
      procs.push(proc);
      return proc;
    },
  };
  return { procs, load: () => ({ module }) };
}
function fakeSender() {
  const events = [];
  return { events, send: (channel, event) => events.push(event), isDestroyed: () => false, once() {} };
}
function setup(t) {
  const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'v01-a1-terminal-')));
  const pty = fakePty();
  const terminals = createTerminalService({ resolveOwner: ({ sessionId }) => { if (sessionId !== 's1') throw new Error('Unknown session.'); return folder; },
    shell: '/bin/sh', shellProxy: null, baseEnv: { PATH: '/usr/bin:/bin', HOME: folder }, loadPty: pty.load });
  t.after(() => { terminals.dispose(); fs.rmSync(folder, { recursive: true, force: true }); });
  return { terminals, pty, sender: fakeSender() };
}
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

test('F13: the run ending wakes its wait at once, not a poll later', async (t) => {
  const { terminals, pty, sender } = setup(t);
  const info = await terminals.call('run', { sessionId: 's1', command: 'npm test' }, sender);
  const waiting = terminals.call('wait', { sessionId: 's1', id: info.id, timeoutMs: 10000 }, sender);
  await tick(20);
  pty.procs[0].data('tests failed\r\n');
  // The output woke the wait, which looks again and sleeps until its next poll.
  await tick(100);
  const exitedAt = Date.now();
  pty.procs[0].exit({ exitCode: 1, signal: 0 });
  const result = await waiting;
  assert.ok(Date.now() - exitedAt < 300, `woken ${Date.now() - exitedAt} ms after the exit`);
  assert.deepEqual([result.running, result.exitCode], [false, 1]);
  assert.match(result.output, /tests failed/);
});

test('F13: a Restart right after the run exited hands the wait the exited run\'s result, not the new run\'s', async (t) => {
  const { terminals, pty, sender } = setup(t);
  const info = await terminals.call('run', { sessionId: 's1', command: 'npm test' }, sender);
  const waiting = terminals.call('wait', { sessionId: 's1', id: info.id, timeoutMs: 10000 }, sender);
  await tick(20);
  pty.procs[0].data('first run: 3 failing\r\n');
  pty.procs[0].exit({ exitCode: 3, signal: 0 });
  // The user's click on the overlay's Restart, before the wait has looked again.
  const restarted = terminals.call('restart', { sessionId: 's1', id: info.id }, sender);
  assert.equal(pty.procs.length, 2, 'the run started again');
  setTimeout(() => { pty.procs[1].data('second run: all passing\r\n'); pty.procs[1].exit({ exitCode: 0, signal: 0 }); }, 1500);
  const result = await waiting;
  await restarted;
  assert.deepEqual([result.running, result.exitCode], [false, 3]);
  assert.match(result.output, /first run: 3 failing/);
  assert.doesNotMatch(result.output, /second run/);
});

test('F13: a Restart while the run is still going ends the wait with that run, stopped, instead of following the new one', async (t) => {
  const { terminals, pty, sender } = setup(t);
  const info = await terminals.call('run', { sessionId: 's1', command: 'sleep 100' }, sender);
  const waiting = terminals.call('wait', { sessionId: 's1', id: info.id, timeoutMs: 3000 }, sender);
  await tick(20);
  pty.procs[0].data('still going\r\n');
  await terminals.call('restart', { sessionId: 's1', id: info.id }, sender);
  assert.equal(pty.procs[0].killed, 'SIGHUP');
  const startedAt = Date.now();
  const result = await waiting;
  assert.ok(Date.now() - startedAt < 500, 'the wait ends with the restart, not at its deadline');
  assert.equal(result.running, false);
  assert.equal(result.exitCode, null);
  assert.match(result.output, /still going/);
});
