import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { mergeCommands, parseCommandFile, serializeCommandFile } from '../src/custom-commands-model.mjs';

// settings-pages-3: Settings › Customize › Commands › Edit → Save rewrote the whole file from the three
// form fields, silently dropping allowed-tools / model / … from Claude Code style commands.

const require = createRequire(import.meta.url);
const { createCustomCommands } = require('../electron/custom-commands.cjs');

const CLAUDE_STYLE = [
  '---',
  'allowed-tools: Bash(git add:*), Bash(git commit:*)',
  '# keep this comment',
  'description: Create a git commit',
  'argument-hint: [message]',
  'model: claude-3-5-haiku-20241022',
  'disable-model-invocation: true',
  '---',
  '',
  'Current status: !`git status`',
  '',
  'Create a commit. $ARGUMENTS',
  '',
].join('\n');

// The editor's own steps: form from parseCommandFile(initial.text), text from serializeCommandFile(form, initial.text).
const formOf = text => ({ ...parseCommandFile(text) });
const save = (form, original) => serializeCommandFile(form, original);

test('editing only the description keeps every other frontmatter key and the comment', () => {
  const form = { ...formOf(CLAUDE_STYLE), description: 'Create a commit: edited' };
  const text = save(form, CLAUDE_STYLE);
  for (const line of ['allowed-tools: Bash(git add:*), Bash(git commit:*)', '# keep this comment', 'argument-hint: [message]',
    'model: claude-3-5-haiku-20241022', 'disable-model-invocation: true']) assert.ok(text.includes(line), `${line}\n---\n${text}`);
  assert.deepEqual(parseCommandFile(text), { description: 'Create a commit: edited', argumentHint: '[message]', body: formOf(CLAUDE_STYLE).body });
});

test('saving without changes leaves the frontmatter as written', () => {
  assert.equal(save(formOf(CLAUDE_STYLE), CLAUDE_STYLE), CLAUDE_STYLE);
});

test('clearing a field removes only that key; an alias key is replaced by argument-hint', () => {
  const cleared = save({ ...formOf(CLAUDE_STYLE), description: '' }, CLAUDE_STYLE);
  assert.ok(!/^description:/m.test(cleared));
  assert.ok(cleared.includes('model: claude-3-5-haiku-20241022'));
  const alias = '---\nargumentHint: "[n]"\nmodel: x\n---\nBody\n';
  const out = save({ ...formOf(alias), argumentHint: '[pr]' }, alias);
  assert.ok(!/argumentHint/.test(out));
  assert.equal(parseCommandFile(out).argumentHint, '[pr]');
  assert.ok(out.includes('model: x'));
});

test('a header that is not valid YAML still keeps its other lines', () => {
  const loose = '---\ndescription: Fix: the bug\nallowed-tools: Read\nmodel: m1\n---\nFix {{args}}\n';
  const out = save({ ...formOf(loose), description: 'Fix: the other bug', argumentHint: '[file]' }, loose);
  assert.ok(out.includes('allowed-tools: Read') && out.includes('model: m1'), out);
  assert.deepEqual(parseCommandFile(out), { description: 'Fix: the other bug', argumentHint: '[file]', body: 'Fix {{args}}' });
});

test('new commands and files without frontmatter serialize as before', () => {
  assert.equal(serializeCommandFile({ description: 'Deploy: staging', argumentHint: '[env]', body: 'Go' }),
    '---\ndescription: "Deploy: staging"\nargument-hint: "[env]"\n---\n\nGo\n');
  assert.equal(save({ description: 'D', argumentHint: '', body: 'Plain' }, 'Plain\n'), '---\ndescription: D\n---\n\nPlain\n');
});

test('list → edit → save through the real main-process module keeps allowed-tools and model', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-bugcheck-sp3-'));
  try {
    fs.writeFileSync(path.join(dir, 'commit.md'), CLAUDE_STYLE);
    const app = { getPath: () => dir };
    const cc = createCustomCommands({ app, shell: {}, dialog: {}, getConfig: () => ({ customCommands: { globalDir: dir } }), watch: () => ({ close() {}, on() {} }) });
    const listed = await cc.run({ op: 'list', scope: 'global' });
    const row = mergeCommands({ global: listed.global }).find(entry => entry.name === 'commit');
    assert.ok(row, JSON.stringify(listed));
    const form = { ...formOf(row.text), description: 'Create a git commit (edited)' };
    await cc.run({ op: 'save', scope: 'global', name: 'commit', previousName: 'commit', text: save(form, row.text) });
    const after = fs.readFileSync(path.join(dir, 'commit.md'), 'utf8');
    assert.ok(after.includes('allowed-tools: Bash(git add:*), Bash(git commit:*)'), after);
    assert.ok(after.includes('model: claude-3-5-haiku-20241022'), after);
    assert.ok(after.includes('description: Create a git commit (edited)'), after);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('CommandEditor passes the edited file text to serializeCommandFile', () => {
  const source = fs.readFileSync(new URL('../src/source-settings-commands.jsx', import.meta.url), 'utf8');
  assert.match(source, /serializeCommandFile\(form,\s*editing \? initial\.text : undefined\)/);
});
