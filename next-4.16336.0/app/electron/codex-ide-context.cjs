// Read only metadata from the opt-in VS Code companion. The renderer supplies
// a known workspace root, never the temporary directory or a snapshot path.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

async function editorContext(cwd, tmp = os.tmpdir(), now = Date.now()) {
  const uid = process.getuid();
  const dir = path.join(tmp, 'openclaude-vscode-' + uid);
  const parent = await fs.lstat(dir).catch(() => null);
  if (!parent?.isDirectory() || parent.uid !== uid || parent.mode & 0o077) return null;
  const root = await fs.realpath(cwd).catch(() => null);
  if (!root) return null;
  const names = (await fs.readdir(dir)).filter((n) => /^context-[0-9a-f-]{36}\.json$/.test(n));
  let latest = null;
  for (const name of names) {
    try {
      const file = path.join(dir, name);
      const stat = await fs.lstat(file);
      if (!stat.isFile() || stat.uid !== uid || stat.size > 8192 || stat.mode & 0o077) continue;
      const { root: base, relative, start, end, at } = JSON.parse(await fs.readFile(file, 'utf8'));
      if (
        base !== root ||
        typeof relative !== 'string' ||
        !relative ||
        /[\x00-\x1f]/.test(relative) ||
        path.isAbsolute(relative) ||
        relative.split(path.sep).includes('..') ||
        !Number.isSafeInteger(at) ||
        now < at ||
        now - at >= 15000 ||
        at <= (latest?.at ?? 0) ||
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        start < 1 ||
        end < start
      )
        continue;
      const target = await fs.realpath(path.join(root, relative));
      if (path.relative(root, target) !== relative || !(await fs.stat(target)).isFile()) continue;
      latest = { relative, start, end, at };
    } catch {
      /* A window may have closed since readdir. */
    }
  }
  return latest;
}
module.exports = { editorContext };
