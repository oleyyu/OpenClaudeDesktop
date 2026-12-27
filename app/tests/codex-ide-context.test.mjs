import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { editorContext } from '../electron/codex-ide-context.cjs';

test('shared editor metadata is scoped, private, current and revocable', async (t) => {
  const tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'oc-context-')));
  t.after(() => fs.rm(tmp, { recursive: true, force: true }));
  const root = path.join(tmp, 'project'),
    dir = path.join(tmp, 'openclaude-vscode-' + process.getuid());
  await fs.mkdir(root);
  await fs.mkdir(dir, { mode: 0o700 });
  const file = path.join(dir, 'context-' + randomUUID() + '.json');
  await fs.writeFile(path.join(root, 'code.ts'), 'PRIVATE_FILE_BODY');
  await fs.writeFile(path.join(tmp, 'outside'), 'PRIVATE_FILE_BODY');
  await fs.symlink(path.join(tmp, 'outside'), path.join(root, 'link'));
  const meta = { relative: 'code.ts', start: 2, end: 3, at: Date.now() };
  const read = async (override = {}, now = meta.at) => {
    await fs.writeFile(file, JSON.stringify({ ...meta, root, text: 'untrusted', ...override }), { mode: 0o600 });
    return editorContext(root, tmp, now);
  };
  assert.equal(await editorContext(root, tmp), null);
  assert.deepEqual(await read(), meta);
  for (const changes of [
    { root: tmp },
    { relative: '../outside' },
    { relative: 'link' },
    { relative: '/etc/hosts' },
    { end: 1 },
    { start: 0 },
    { at: meta.at + 1 },
  ])
    assert.equal(await read(changes), null);
  assert.equal(await read({}, meta.at + 15000), null);
  await fs.chmod(file, 0o644);
  assert.equal(await read(), null);
  await fs.unlink(file);
  assert.equal(await editorContext(root, tmp), null);
});
