import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { coreInstructionFiles } = createRequire(import.meta.url)('../electron/instructions-service.cjs');

test('DeepSeek instruction files: the harness home AGENTS.md, then AGENTS/CLAUDE(.local).md from the repo root to the folder', () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'core-ins-')));
  const repo = path.join(base, 'repo'), sub = path.join(repo, 'pkg', 'app');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true }); fs.mkdirSync(sub, { recursive: true });
  fs.writeFileSync(path.join(repo, 'CLAUDE.md'), 'never run migrations');
  fs.writeFileSync(path.join(sub, 'AGENTS.local.md'), 'local');
  const files = coreInstructionFiles(sub, { home: base, env: { DSH_HOME: path.join(base, 'harness-home') } });
  assert.deepEqual(files.map((file) => [file.scope, path.relative(base, file.path), file.exists]), [
    ['global', 'harness-home/AGENTS.md', false], ['project', 'repo/CLAUDE.md', true], ['project', 'repo/pkg/app/AGENTS.local.md', true]]);
  fs.rmSync(base, { recursive: true, force: true });
});

test('OpenCode instruction files: the first existing global, every AGENTS.md up to the repo root', () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'core-ins-oc-')));
  const repo = path.join(base, 'repo'), sub = path.join(repo, 'pkg');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true }); fs.mkdirSync(sub, { recursive: true });
  const names = (engine, env = {}) => coreInstructionFiles(sub, { home: base, env, engine }).map((file) => `${file.scope}:${path.relative(base, file.path)}${file.exists ? '' : '?'}`);
  assert.deepEqual(names('opencode'), ['global:.config/opencode/AGENTS.md?']);
  // ~/.claude/CLAUDE.md is read when the core's own global file is missing.
  fs.mkdirSync(path.join(base, '.claude')); fs.writeFileSync(path.join(base, '.claude', 'CLAUDE.md'), 'personal');
  assert.deepEqual(names('opencode'), ['global:.claude/CLAUDE.md']);
  assert.deepEqual(names('opencode', { OPENCODE_DISABLE_CLAUDE_CODE_PROMPT: '1' }), ['global:.config/opencode/AGENTS.md?']);
  // No AGENTS.md: every CLAUDE.md up to the repo root (the session folder first).
  fs.writeFileSync(path.join(repo, 'CLAUDE.md'), 'repo claude'); fs.writeFileSync(path.join(sub, 'CONTEXT.md'), 'old');
  assert.deepEqual(names('opencode'), ['global:.claude/CLAUDE.md', 'project:repo/CLAUDE.md']);
  fs.writeFileSync(path.join(sub, 'AGENTS.md'), 'short');
  assert.deepEqual(names('opencode'), ['global:.claude/CLAUDE.md', 'project:repo/pkg/AGENTS.md']);
  fs.rmSync(base, { recursive: true, force: true });
});

test('Antigravity instruction files: ~/.gemini/GEMINI.md and GEMINI/AGENTS/CLAUDE.md from repo root to folder', () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'core-ins-agy-')));
  const repo = path.join(base, 'repo'), sub = path.join(repo, 'pkg');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true }); fs.mkdirSync(sub, { recursive: true });
  fs.writeFileSync(path.join(repo, 'GEMINI.md'), 'root');
  fs.writeFileSync(path.join(sub, 'AGENTS.md'), 'sub');
  const names = coreInstructionFiles(sub, { home: base, env: {}, engine: 'antigravity' }).map((file) => `${file.scope}:${path.relative(base, file.path)}${file.exists ? '' : '?'}`);
  assert.deepEqual(names, ['global:.gemini/GEMINI.md?', 'project:repo/GEMINI.md', 'project:repo/pkg/AGENTS.md']);
  fs.rmSync(base, { recursive: true, force: true });
});
