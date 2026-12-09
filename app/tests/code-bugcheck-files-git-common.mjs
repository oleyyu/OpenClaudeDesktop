// Shared fixture helpers for the code-bugcheck-20261208 files-git regression tests (temporary repositories, real Git).
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execute = promisify(execFile);
export const git = (cwd, args) => execute('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', ...args], {
  cwd, encoding: 'utf8', timeout: 20000, env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' } });
export async function repo(t) {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'cb-files-git-'));
  t.after(() => fs.rm(cwd, { recursive: true, force: true }));
  await git(cwd, ['init', '-q', '-b', 'main']);
  return cwd;
}
export async function write(cwd, name, text) {
  await fs.mkdir(path.dirname(path.join(cwd, name)), { recursive: true });
  await fs.writeFile(path.join(cwd, name), text);
}
export async function commit(cwd, message = 'base') { await git(cwd, ['add', '--all']); await git(cwd, ['commit', '-qm', message]); }
