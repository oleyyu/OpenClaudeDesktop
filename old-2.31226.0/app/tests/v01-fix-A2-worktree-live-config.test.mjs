// v01-fix A2 F16: main.cjs passed its config object into prepareWorktree, which registered the new worktree
// (worktreeDirectories, worktreeBases, worktreeBranches, worktreeOrigins) on that object after the fetch and
// `git worktree add`. main's "settings" handler replaces config with a shallow copy, so a Settings save during those
// awaits left the registration on a discarded object and save() wrote the live one without it. main now passes a
// getter, and the registration reads the live config after the awaits.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prepareWorktree } from '../electron/worktree-prepare.mjs';

const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');

function folder() {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'wtp-live-')));
  const repo = path.join(base, 'repo');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
  return { base, repo };
}
const execError = ({ code = 128, stderr = '' } = {}) => Object.assign(new Error(`Command failed: git\n${stderr}`), { code, stderr, stdout: '' });

// A git stub (worktree-prepare.test.mjs's): no origin, nothing resolves; onCall runs before each answer.
function gitStub(repo, onCall) {
  return async (file, args) => {
    const sub = args.slice(2);
    await onCall(sub);
    if (sub[0] === 'remote' && sub[1] === 'get-url') throw execError({ code: 2, stderr: "error: No such remote 'origin'" });
    if (sub[0] === 'symbolic-ref' || (sub[0] === 'rev-parse' && sub[1] === '--verify')) throw execError({ code: 1 });
    if (sub[0] === 'rev-parse' && sub[1] === '--show-toplevel') return { stdout: `${repo}\n`, stderr: '' };
    if (sub[0] === 'rev-parse' && sub[1] === '--git-common-dir') return { stdout: '.git\n', stderr: '' };
    return { stdout: '', stderr: '' };
  };
}

test('main.cjs hands prepareWorktree a getter for its config, not the object', () => {
  const start = main.indexOf('async function prepareWorktreeInMain(p) {');
  const text = main.slice(start, main.indexOf('\n}\n', start));
  assert.match(text, /prepareWorktree\(p, \{ run, getConfig: \(\) => config, save,/);
});

for (const during of [['remote', 'get-url'], ['worktree', 'add'], ['rev-parse', '--show-toplevel']]) {
  test(`a Settings save during git ${during.join(' ')} keeps the worktree registered in the live config`, async (t) => {
    const { base, repo } = folder();
    t.after(() => fs.rmSync(base, { recursive: true, force: true }));
    const world = { config: { cwd: repo, worktreeBases: {}, worktreeDirectories: ['/old/one'], worktreeOrigins: { '/old/one': '/old' } }, saved: [] };
    let replaced = false;
    const run = gitStub(repo, (sub) => {
      // main.cjs "settings": config = {...settingsPatch(config, p), ...desktopPatch(p)} (a shallow copy).
      if (!replaced && sub[0] === during[0] && sub[1] === during[1]) { replaced = true; world.config = { ...world.config, sidebarWidth: 300 }; }
    });
    const dest = await prepareWorktree({ cwd: repo, branch: 'main' }, {
      run, getConfig: () => world.config, save: () => world.saved.push(JSON.parse(JSON.stringify(world.config))), emit: () => {},
      approvedWorkspaceRoots: new Set(), prefix: 'deepseek/', now: (() => { let value = 1_700_000_000_000; return () => value++; })(),
    });
    assert.ok(replaced, 'the Settings save happened');
    const live = world.config, saved = world.saved.at(-1);
    for (const config of [live, saved]) {
      assert.deepEqual(config.worktreeDirectories, ['/old/one', dest]);
      assert.deepEqual(config.worktreeBases, { [dest]: 'main' });
      assert.deepEqual(config.worktreeOrigins, { '/old/one': '/old', [dest]: repo });
      assert.equal(config.worktreeBranches?.[dest], `deepseek/${(1_700_000_000_000).toString(36)}`);
      assert.equal(config.sidebarWidth, 300, 'the Settings change is kept');
    }
  });
}

test('a plain config object still works (tests and older callers)', async (t) => {
  const { base, repo } = folder();
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const config = { cwd: repo, worktreeBases: {}, worktreeDirectories: [] };
  const dest = await prepareWorktree({ branch: '' }, { run: gitStub(repo, () => {}), config, save: () => {}, approvedWorkspaceRoots: new Set(), prefix: 'deepseek/' });
  assert.deepEqual(config.worktreeDirectories, [dest]);
  assert.deepEqual(config.worktreeOrigins, { [dest]: repo });
});
