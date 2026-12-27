// OpenClaude Desktop's file boundary. The shared DSH Purge runtime stays untouched;
// this profile owns the enforcement promised by thread/start's sandbox value.
import SandboxedFileSystem from '@deepseek-ai/dsh-fs-sandbox'
import { FsError } from '@deepseek-ai/dsh-fs'
import { writableRoots } from '@deepseek-ai/dsh-sandbox'
import { REMOTE_PATH_REFUSAL, withinRoots } from './approval.js'
import { isRemotePathRefused } from './win-fs.js'

function assertLocalPath(fsInstance, path, opts) {
  const platform = fsInstance.platform
  if (platform !== 'win32') return
  let workspaceRoot
  try { workspaceRoot = fsInstance.ctx?.sandboxPolicy?.resolve?.()?.workspaceRoot } catch {}
  const cwd = opts?.cwd ?? fsInstance.config?.cwd
  if (isRemotePathRefused(path, { cwd, roots: workspaceRoot ? [workspaceRoot] : [], platform })) {
    throw new FsError(REMOTE_PATH_REFUSAL, 'FS_SANDBOX_DENIED')
  }
}

export default class CodeDesktopFileSystem extends SandboxedFileSystem {
  /** The host platform for path semantics (tests may set internals.platform). */
  get platform() { return this.internals?.platform ?? process.platform }

  async resolve(path, opts) {
    assertLocalPath(this, path, opts)
    return super.resolve(path, opts)
  }

  async lstat(path, opts, signal) {
    assertLocalPath(this, path, opts)
    return super.lstat(path, opts, signal)
  }

  async checkedTarget(target, sandboxPolicy) {
    const policy = sandboxPolicy ?? this.ctx.sandboxPolicy.resolve()
    if (policy.mode === 'danger-full-access') return target
    if (policy.mode === 'workspace-write') {
      // Resolve again at the mutation boundary; an old read or a symlink is
      // not permission to write the path it used to name.
      const fresh = await this.resolve(target.displayPath)
      if (withinRoots(fresh.targetKey, writableRoots(policy), { platform: this.platform })) return fresh
    }
    throw new FsError(`cannot write "${target.displayPath}": file access denied under ${policy.mode} mode`, 'FS_SANDBOX_DENIED')
  }
}
