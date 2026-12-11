// v01-fix A2 F8: desktop:call "branch-switch-check" ran `git status --porcelain -z` (and the numstat) with execFile's
// default 1 MiB maxBuffer, so a tree whose status passes 1 MiB rejected, the renderer took the missing answer as dirty
// and every branch pick opened the resolve dialog with no counts. Both runs now get git-status.cjs's 16 MiB.
// The case's own text from main.cjs runs over a fake `run` that enforces maxBuffer the way execFile does.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { porcelainEntries, wouldBranchSwitchConflict } = require('../electron/branch-switch.cjs');
const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');

const MiB = 1024 * 1024;
const head = 'case "branch-switch-check": {';
const start = main.indexOf(head);
const end = main.indexOf('\n      }\n', start);
assert.ok(start > 0 && end > start, 'the branch-switch-check case');
const body = main.slice(start + head.length, end);
const AsyncFunction = (async () => {}).constructor;
const check = new AsyncFunction('p', 'run', 'workspaceQueryRoot', 'porcelainEntries', 'wouldBranchSwitchConflict', body);

function fakeGit(count) {
  const name = (i) => `src/generated/${'x'.repeat(80)}-${i}.js`;
  const calls = [];
  const run = async (file, args, options = {}) => {
    calls.push({ args, options });
    let stdout = '';
    if (args.includes('status')) stdout = Array.from({ length: count }, (_, i) => ` M ${name(i)}\0`).join('');
    else if (args.includes('--show-current')) stdout = 'main\n';
    else if (args.includes('--numstat')) stdout = Array.from({ length: count }, (_, i) => `3\t1\t${name(i)}\n`).join('');
    else if (args.includes('rev-parse')) stdout = args.some((arg) => arg.startsWith('refs/heads/feature')) ? 'a'.repeat(40) + '\n' : '';
    else if (args.includes('--name-only')) stdout = 'docs/readme.md\0';
    // execFile: past maxBuffer (default 1 MiB) the child is killed and the call rejects.
    if (stdout.length > (options.maxBuffer ?? MiB)) throw Object.assign(new Error('stdout maxBuffer length exceeded'), { code: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' });
    return { stdout, stderr: '' };
  };
  return { run, calls };
}

test('a dirty tree whose porcelain status passes 1 MiB still gets counts and the real conflict answer', async () => {
  const { run } = fakeGit(12000);
  const result = await check({ cwd: '/repo', target: 'feature' }, run, (cwd) => cwd, porcelainEntries, wouldBranchSwitchConflict);
  assert.deepEqual(result, { dirty: false, branch: 'main', files: 12000, additions: 36000, deletions: 12000 });
});

test('a small tree answers as before', async () => {
  const { run, calls } = fakeGit(3);
  const result = await check({ cwd: '/repo', target: 'feature' }, run, (cwd) => cwd, porcelainEntries, wouldBranchSwitchConflict);
  assert.deepEqual(result, { dirty: false, branch: 'main', files: 3, additions: 9, deletions: 3 });
  assert.equal(calls.find((call) => call.args.includes('status')).options.maxBuffer, 16 * MiB);
});
