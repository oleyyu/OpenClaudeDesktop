// A session ledger shared by the main model and independently forked runners.
// Each turn captures a baseline; older agents finishing later still count.
// Each producer owns one counter, atomically replaced. Reading at admission
// avoids IPC-delivery races and lost read/modify/write increments. Running
// agents can exceed the target, as with Claude's admission-only budget.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

// Windows: cross-process atomic replace (MoveFileExW) and concurrent reads transiently hit EPERM/EBUSY/EACCES
// (or ENOENT during replacement on reads) while another process or Defender holds the file open.
const WIN_WRITE_RETRY = new Set(['EPERM', 'EBUSY', 'EACCES']);
const WIN_READ_RETRY = new Set(['EPERM', 'EBUSY', 'EACCES', 'ENOENT']);
const RETRY_DELAYS = [10, 25, 50, 100, 200];
const sleepSync = (ms) => {
  try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch {}
};

function count(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid workflow budget counter');
  return value;
}
function retryWinSync(fn, codes, { platform = process.platform, wait = sleepSync, delays = RETRY_DELAYS } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try { return fn(); }
    catch (error) {
      if (platform !== 'win32' || !codes.has(error?.code) || attempt >= delays.length) throw error;
      wait(delays[attempt]);
    }
  }
}
function writeCounter(file, value, io = {}) {
  const write = io.writeFileSync ?? writeFileSync;
  const rename = io.renameSync ?? renameSync;
  const remove = io.rmSync ?? rmSync;
  const temp = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
  const payload = String(count(value));
  try {
    write(temp, payload, { mode: 0o600 });
    retryWinSync(() => rename(temp, file), WIN_WRITE_RETRY, io);
  } catch (error) {
    try { remove(temp, { force: true }); } catch {}
    throw error;
  }
}
function readCounter(file, io = {}) {
  const read = io.readFileSync ?? readFileSync;
  const text = retryWinSync(() => read(file, 'utf8'), WIN_READ_RETRY, io);
  if (!/^\d+$/.test(text)) throw new Error('Invalid workflow budget counter');
  return count(Number(text));
}
function totalSpent(directory, io = {}) {
  const readdir = io.readdirSync ?? readdirSync;
  let total = 0;
  for (const name of readdir(directory)) {
    if (name !== 'main.tokens' && !/^run-[0-9a-f-]+\.tokens$/.test(name)) continue;
    total += readCounter(join(directory, name), io);
  }
  return count(total);
}
export function createSharedBudget(parent, initialSpent = 0, options = {}) {
  mkdirSync(parent, { recursive: true, mode: 0o700 });
  const directory = mkdtempSync(join(parent, 'session-'));
  const main = join(directory, 'main.tokens');
  writeCounter(main, initialSpent, options);
  return {
    descriptor: { directory },
    spent: () => totalSpent(directory, options),
    recordMain: value => writeCounter(main, value, options),
  };
}
export function joinSharedBudget(descriptor, options = {}) {
  if (!descriptor || typeof descriptor.directory !== 'string' || resolve(descriptor.directory) !== descriptor.directory)
    throw new Error('Invalid shared workflow budget');
  const directory = descriptor.directory;
  const baseline = count(descriptor.baseline ?? 0);
  // Children may join an existing pool only; they never silently start over.
  readCounter(join(directory, 'main.tokens'), options);
  const own = join(directory, `run-${randomUUID()}.tokens`);
  writeCounter(own, 0, options);
  let failure;
  return {
    record(value) {
      try { writeCounter(own, value, options); failure = undefined; } catch (error) { failure = error; }
    },
    spent() {
      if (failure) throw failure;
      return Math.max(0, totalSpent(directory, options) - baseline);
    },
  };
}
