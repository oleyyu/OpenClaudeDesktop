// A folder holding a no-op `open` (and `xdg-open`), for agent CLI commands that open the default browser on their own
// (`kimi login` opens the device page; `mcode logout` opens MiniMax's sign-out page): put first on PATH, it keeps
// OpenClaude Desktop the only opener, so the user sees one tab or none instead of a surprise window. Made once per process;
// null if it can't be made (the command then opens the browser as it would anyway).
// On Windows, POSIX `#!/bin/sh` shims don't intercept ShellExecute/rundll32 and would leak %TEMP% directories, so we skip
// creating a shim directory and set `BROWSER=none` without introducing a duplicate uppercase `PATH` key.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { normalizeWinEnv, setEnvKey } from './win-process.js'

let shim
export function noBrowserShim({ platform = process.platform } = {}) {
  if (platform === 'win32') return null
  if (shim !== undefined) return shim
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'code-desktop-no-browser-'))
    for (const name of ['open', 'xdg-open']) fs.writeFileSync(path.join(dir, name), '#!/bin/sh\nexit 0\n', { mode: 0o755 })
    shim = dir
    process.once('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }) } catch {} })
  } catch { shim = null }
  return shim
}

/** env with the no-op opener first on PATH on POSIX, or BROWSER=none (preserving Path casing) on Windows. */
export function withoutBrowser(env = {}, { platform = process.platform } = {}) {
  if (platform === 'win32') {
    const out = normalizeWinEnv({ ...env }, 'win32')
    setEnvKey(out, 'BROWSER', 'none', 'win32')
    return out
  }
  const dir = noBrowserShim({ platform })
  return dir ? { ...env, PATH: [dir, env.PATH || process.env.PATH || ''].filter(Boolean).join(path.delimiter) } : env
}
