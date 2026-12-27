/**
 * OpenClaude Desktop's five permission modes on an ACP agent.
 *
 * The app sends approvalPolicy + sandbox / sandboxPolicy and, with
 * capabilities.permissionHints, codeDesktop.permissionMode / afterPlan
 * (app/electron/permission-policy.mjs). The bridge keeps the agent in its own
 * asking mode (or its plan mode) and answers every session/request_permission
 * itself by this policy, asking the user only where the mode says so:
 *
 *   mode         agent mode  edit (in roots / outside)  execute            read/search/fetch  other (MCP…)
 *   bypass       default     allow / allow              allow              allow              allow
 *   auto         default     allow / ask                allow if sandboxed allow              allow
 *                                                       (else ask)
 *   acceptEdits  default     allow / ask                ask                allow              ask
 *   ask          default     ask / ask                  ask                allow              ask
 *   plan         plan        deny / deny                allow if sandboxed allow              ask
 *   chat, review plan        deny / deny                (else ask)         allow              ask
 *   readOnly     default     deny / deny                allow if sandboxed allow              deny
 *                                                       (else deny)
 *
 * readOnly: a thread nobody can answer (approvalPolicy 'never' in a read-only sandbox, without a mode hint: the
 * /workflow runner's read-only agents). It runs in the agent's ordinary mode, not its plan mode, whose prompt tells
 * the agent to write a plan and end with a plan review or a question nobody can answer; what would ask is refused, as
 * Codex refuses an escalation under approvalPolicy 'never'.
 *
 * "sandboxed": the agent process (and so every command it runs) is inside the
 * bridge's macOS sandbox (sandbox.js): writes only to the writable roots in
 * auto, none in read-only modes. Questions and plan exits always reach the user.
 * Nothing is ever weaker than the mode: unknown kinds ask. "Allow for this session" is a bridge-side grant scoped
 * by sessionGrant (never past what the card showed, nor past the roots), never offered nor honoured in a read-only
 * mode, and dropped whenever the mode changes.
 */

import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'

/** Strip Windows extended-length path prefixes (`\\?\C:\...` -> `C:\...`, `\\?\UNC\server\share` -> `\\server\share`). */
export function stripWinExtendedPrefix(value) {
  if (typeof value !== 'string' || !value) return ''
  const unc = /^[\\/]{2}\?[\\/]UNC[\\/](.*)$/i.exec(value)
  if (unc) return '\\\\' + unc[1]
  const drive = /^[\\/]{2}\?[\\/]([A-Za-z]:(?:[\\/].*)?)$/.exec(value)
  if (drive) return drive[1]
  return value
}

/** Windows: a Win32 device namespace path (`\\.\...`, `//./...`, `\\?\pipe\...`, `\\?\Volume{...}`, etc.). Always false off win32. */
export function isDevicePath(value, platform = process.platform) {
  if (platform !== 'win32' || typeof value !== 'string') return false
  if (/^[\\/]{2}\.(?:[\\/]|$)/.test(value)) return true
  if (/^[\\/]{2}\?(?:[\\/]|$)/.test(value)) {
    if (/^[\\/]{2}\?[\\/]UNC(?:[\\/]|$)/i.test(value)) return false
    if (/^[\\/]{2}\?[\\/][A-Za-z]:(?:[\\/]|$)/.test(value)) return false
    return true
  }
  return false
}

/** Windows: any UNC or device path (`\\server\share`, `//server/share`, `\\?\...`, `\\.\...`). Always false off win32. */
export function isUncPath(value, platform = process.platform) {
  return platform === 'win32' && typeof value === 'string' && /^[\\/]{2}/.test(value)
}

/**
 * Canonical path comparison key:
 * - On win32: strips `\\?\` / `\\?\UNC\`, normalizes `/` -> `\`, strips trailing `\` except roots (`C:\`, `\\server\share\`, `\`), and lowercases.
 * - Off win32: `path.posix.normalize` with trailing `/` stripped except `/`, case-preserved.
 */
export function pathKey(value, platform = process.platform) {
  if (typeof value !== 'string' || !value) return ''
  if (platform !== 'win32') {
    const norm = path.posix.normalize(value)
    return norm.length > 1 && norm.endsWith('/') ? norm.replace(/\/+$/, '') : norm
  }
  const stripped = stripWinExtendedPrefix(value).replace(/\//g, '\\')
  const norm = path.win32.normalize(stripped)
  const root = path.win32.parse(norm).root
  const trimmed = norm.length > root.length && norm.endsWith('\\') ? norm.slice(0, -1) : norm
  return trimmed.toLowerCase()
}

function lexicalInsideRoot(target, root, platform = process.platform) {
  if (typeof target !== 'string' || typeof root !== 'string' || !target || !root) return false
  const pApi = platform === 'win32' ? path.win32 : path.posix
  const rawTarget = platform === 'win32' ? stripWinExtendedPrefix(target) : target
  const rawRoot = platform === 'win32' ? stripWinExtendedPrefix(root) : root
  if (!pApi.isAbsolute(rawTarget) || !pApi.isAbsolute(rawRoot)) return false
  const rootKey = pathKey(rawRoot, platform)
  const targetKey = pathKey(rawTarget, platform)
  if (!rootKey || !targetKey) return false
  if (targetKey === rootKey) return true
  const sep = pApi.sep
  const prefix = rootKey.endsWith(sep) ? rootKey : rootKey + sep
  return targetKey.startsWith(prefix)
}

/**
 * True when `value` is a Windows UNC/device/raw-extended path that must be refused BEFORE any fs call
 * (realpath, stat, readFile, writeFile) to prevent Net-NTLMv2 credential leaks over SMB/WebDAV.
 * Allows a UNC target strictly inside a trusted root (`base` or `roots`) that is itself on that share.
 * Always false off Windows.
 */
export function remotePathRefused(value, { base, roots = [], platform = process.platform } = {}) {
  if (platform !== 'win32' || typeof value !== 'string' || !value) return false
  if (isDevicePath(value, platform)) return true
  if (/^[\\/]{2}\?(?:[\\/]|$)/.test(value)) return true
  const cleanBase = typeof base === 'string' && base && !isDevicePath(base, platform)
    ? stripWinExtendedPrefix(base)
    : (typeof base === 'string' ? base : '')
  const resolved = cleanBase ? path.win32.resolve(cleanBase, value) : value
  if (isDevicePath(resolved, platform)) return true
  if (!isUncPath(value, platform) && !isUncPath(resolved, platform)) return false
  return ![base, ...roots].some((root) => {
    if (typeof root !== 'string' || !root || isDevicePath(root, platform)) return false
    const cleanRoot = stripWinExtendedPrefix(root)
    return isUncPath(cleanRoot, platform) && !isDevicePath(cleanRoot, platform) && lexicalInsideRoot(resolved, cleanRoot, platform)
  })
}

/** The real path of a file that may not exist yet (its nearest existing ancestor resolved). */
export function realPath(file, { platform = process.platform, allowRemote = false, fsModule = fs } = {}) {
  if (typeof file !== 'string' || !file) return ''
  const isWin = platform === 'win32'
  const pApi = isWin ? path.win32 : path.posix
  // Never touch Windows UNC/device paths via fs.realpathSync unless caller explicitly verified a trusted UNC root.
  if (isWin && !allowRemote && (isDevicePath(file, 'win32') || isUncPath(file, 'win32'))) {
    return pApi.normalize(file)
  }
  const raw = isWin ? stripWinExtendedPrefix(file) : file
  let current = pApi.resolve(raw)
  const realFn = isWin
    ? (fsModule?.realpathSync?.native ?? fsModule?.realpathSync)
    : (fsModule?.realpathSync ?? fsModule?.realpathSync?.native)
  const strip = (s) => (isWin ? stripWinExtendedPrefix(s) : s)
  const rest = []
  for (let i = 0; i < 64; i++) {
    try { return pApi.join(strip(realFn(current)), ...rest.reverse()) } catch {}
    const parent = pApi.dirname(current)
    if (parent === current) break
    rest.push(pApi.basename(current))
    current = parent
  }
  return pApi.resolve(raw)
}

export const PERMISSION_MODES = ['auto', 'ask', 'acceptEdits', 'plan', 'bypass', 'chat', 'review']
const AFTER_PLAN = ['auto', 'ask', 'acceptEdits', 'bypass']
const READ_KINDS = new Set(['read', 'search', 'fetch', 'think'])
const EDIT_KINDS = new Set(['edit', 'delete', 'move'])

/** The mode from request params (hint first, then the Codex policy pair), or undefined to keep the thread's. */
export function permissionOf(params, previous = {}) {
  const hint = params?.codeDesktop
  const policy = params?.approvalPolicy
  const sandbox = params?.sandboxPolicy?.type === 'dangerFullAccess' ? 'danger-full-access'
    : params?.sandboxPolicy?.type === 'readOnly' ? 'read-only'
      : params?.sandboxPolicy?.type === 'workspaceWrite' ? 'workspace-write'
        : params?.sandbox
  const rawRoots = Array.isArray(params?.sandboxPolicy?.writableRoots) ? params.sandboxPolicy.writableRoots
    : Array.isArray(hint?.writableRoots) ? hint.writableRoots : undefined
  const roots = rawRoots ? rawRoots.filter((root) => typeof root === 'string' && root) : undefined
  let mode
  if (hint && typeof hint === 'object' && PERMISSION_MODES.includes(hint.permissionMode)) mode = hint.permissionMode
  else if (policy || sandbox) {
    if (sandbox === 'read-only') mode = policy === 'never' ? 'readOnly' : 'plan'
    else if (policy === 'never' && sandbox === 'danger-full-access') mode = 'bypass'
    else if (policy === 'untrusted') mode = 'ask'
    else mode = 'auto'
  }
  if (!mode && !roots) return undefined
  // Never weaker than the sandbox asked for (as opencode-bridge policy.js): a read-only sandbox is read-only whatever the hint.
  if (mode && (sandbox ?? previous.sandbox) === 'read-only' && !isReadOnlyMode(mode)) mode = 'chat'
  return {
    mode: mode ?? previous.mode ?? 'auto',
    afterPlan: AFTER_PLAN.includes(hint?.afterPlan) ? hint.afterPlan : previous.afterPlan ?? 'auto',
    approvalPolicy: policy ?? previous.approvalPolicy ?? 'on-request',
    sandbox: sandbox ?? previous.sandbox ?? 'workspace-write',
    writableRoots: roots ?? previous.writableRoots ?? [],
  }
}

export const isReadOnlyMode = (mode) => mode === 'plan' || mode === 'chat' || mode === 'review' || mode === 'readOnly'
/** Whether the agent runs in its own plan mode: the read-only modes a user is there for (not readOnly, which nobody answers). */
export const usesAgentPlanMode = (mode) => mode === 'plan' || mode === 'chat' || mode === 'review'

/** The sandbox profile the agent process runs in for a mode: 'none' | 'workspace-write' | 'read-only'. */
export function sandboxFor(mode) {
  if (mode === 'bypass') return 'none'
  return isReadOnlyMode(mode) ? 'read-only' : 'workspace-write'
}

/** Whether every path lies inside one of the roots. */
export function insideRoots(paths, roots, { platform = process.platform, fsModule = fs } = {}) {
  if (!Array.isArray(paths) || paths.length === 0) return false
  const validRoots = (Array.isArray(roots) ? roots : []).filter((r) => typeof r === 'string' && r && !isDevicePath(r, platform))
  if (!validRoots.length) return false
  // Refuse Windows UNC/device targets BEFORE touching fs.realpathSync (prevents SMB/WebDAV NTLM auth leaks).
  if (platform === 'win32' && paths.some((file) => remotePathRefused(file, { roots: validRoots, platform }))) return false
  const sep = platform === 'win32' ? '\\' : path.sep
  const clean = validRoots.map((root) => pathKey(realPath(root, { platform, allowRemote: true, fsModule }), platform)).filter(Boolean)
  if (!clean.length) return false
  return paths.every((file) => {
    const target = pathKey(realPath(file, { platform, allowRemote: true, fsModule }), platform)
    if (!target) return false
    return clean.some((root) => target === root || target.startsWith(root.endsWith(sep) ? root : root + sep))
  })
}

/** The paths an ACP tool call touches (locations, diff paths, raw input paths). */
export function pathsOf(toolCall, cwd, { platform = process.platform } = {}) {
  const out = new Set()
  const pApi = platform === 'win32' ? path.win32 : path
  const add = (value) => {
    if (typeof value !== 'string' || !value) return
    if (platform === 'win32' && (isUncPath(value, platform) || isDevicePath(value, platform))) {
      out.add(value)
      return
    }
    out.add(pApi.isAbsolute(value) ? value : pApi.resolve(cwd ?? (platform === 'win32' ? 'C:\\' : '/'), value))
  }
  for (const location of toolCall?.locations ?? []) add(location?.path)
  for (const block of toolCall?.content ?? []) if (block?.type === 'diff') add(block.path)
  const raw = toolCall?.rawInput
  if (raw && typeof raw === 'object') for (const key of ['file_path', 'path', 'Path', 'absolute_path', 'filePath', 'target_file', 'destination', 'notebook_path']) add(raw[key])
  return [...out]
}

/**
 * The bridge's answer for one tool permission: 'allow' | 'ask' | 'deny'.
 * A session grant never applies in a read-only mode, nor to an edit outside the roots (the roots are checked first).
 * @param {{ mode: string, kind: string, paths: string[], roots: string[], sandboxed: boolean, granted?: boolean, platform?: string }} input
 */
export function decide({ mode, kind, paths, roots, sandboxed, granted = false, platform = process.platform }) {
  // Refuse Windows UNC/device paths BEFORE any bypass, readOnly, READ_KINDS auto-allow, or insideRoots fs call.
  if (platform === 'win32' && Array.isArray(paths) && paths.some((file) => remotePathRefused(file, { roots, platform }))) {
    return 'deny'
  }
  const edit = EDIT_KINDS.has(kind)
  if (mode === 'bypass') return 'allow'
  if (isReadOnlyMode(mode)) {
    if (edit) return 'deny'
    if (READ_KINDS.has(kind)) return 'allow'
    // readOnly: nobody can answer a card, so what would ask is refused.
    const ask = mode === 'readOnly' ? 'deny' : 'ask'
    if (kind === 'execute') return sandboxed ? 'allow' : ask
    return ask
  }
  if (READ_KINDS.has(kind)) return 'allow'
  const inRoots = edit && insideRoots(paths, roots, { platform })
  if (granted && (!edit || inRoots)) return 'allow'
  if (mode === 'auto') {
    if (edit) return inRoots || (sandboxed && paths.length === 0) ? 'allow' : 'ask'
    if (kind === 'execute') return sandboxed ? 'allow' : 'ask'
    return 'allow'
  }
  if (mode === 'acceptEdits') return inRoots ? 'allow' : 'ask'
  return 'ask'
}

/** The ACP option for an outcome kind ('allow_once' | 'allow_always' | 'reject_once' | 'reject_always'). */
export function optionFor(options, ...kinds) {
  for (const kind of kinds) {
    const found = (options ?? []).find((option) => option?.kind === kind)
    if (found) return found
  }
  return null
}

export const selected = (option) => (option ? { outcome: { outcome: 'selected', optionId: option.optionId } } : { outcome: { outcome: 'cancelled' } })

/**
 * A Codex approval decision → the ACP permission outcome. "Allow for this session" answers the agent allow_once too:
 * the bridge keeps that grant itself (SessionGrants), because an agent's own allow_always (Gemini / Qwen: every
 * command with the same first word, Kimi: the whole tool) reaches past the card and outlives the mode.
 */
export function outcomeForDecision(decision, options) {
  const value = typeof decision === 'string' ? decision : decision && typeof decision === 'object' ? Object.keys(decision)[0] : null
  if (value === 'accept' || value === 'approved' || value === 'acceptWithExecpolicyAmendment') return { outcome: selected(optionFor(options, 'allow_once', 'allow_always')), grant: false, allowed: true }
  if (value === 'acceptForSession' || value === 'approved_for_session') return { outcome: selected(optionFor(options, 'allow_once', 'allow_always')), grant: true, allowed: true }
  if (value === 'cancel' || value === 'abort') return { outcome: selected(optionFor(options, 'reject_once', 'reject_always')), interrupt: true, allowed: false }
  return { outcome: selected(optionFor(options, 'reject_once', 'reject_always')), allowed: false }
}

/**
 * The permission an approved plan continues with. Bypass only when the plan card chose it explicitly
 * (planTargetOf; the app validated it); a remembered Bypass falls back to Auto.
 */
export const planTargetOf = (chosen, remembered) =>
  chosen === 'auto' || chosen === 'ask' || chosen === 'acceptEdits' || chosen === 'bypass' ? chosen : remembered === 'bypass' ? 'auto' : remembered
export function afterPlanPermission(afterPlan, current) {
  if (afterPlan === 'bypass') return { ...current, mode: 'bypass', approvalPolicy: 'never', sandbox: 'danger-full-access' }
  const mode = afterPlan === 'ask' || afterPlan === 'acceptEdits' ? afterPlan : 'auto'
  return { ...current, mode, approvalPolicy: mode === 'auto' ? 'on-request' : 'untrusted', sandbox: 'workspace-write' }
}

/** Codex SandboxPolicy for a thread response. */
export function sandboxPolicyOf(permission, cwd) {
  if (permission.mode === 'bypass') return { type: 'dangerFullAccess' }
  if (isReadOnlyMode(permission.mode)) return { type: 'readOnly', networkAccess: false }
  return { type: 'workspaceWrite', writableRoots: [cwd, ...(permission.writableRoots ?? [])].filter((value, index, all) => value && all.indexOf(value) === index), networkAccess: true, excludeTmpdirEnvVar: false, excludeSlashTmp: false }
}

// A file larger than this is not fingerprinted (a standing grant is then not offered for a call naming it).
const MAX_FINGERPRINT_BYTES = 16 * 1024 * 1024
// The input fields an execute call runs in (part of the command a grant covers).
export const COMMAND_DIRS = ['cwd', 'Cwd', 'directory', 'dir_path', 'workdir', 'working_directory']

/** JSON with object keys sorted at every level, so equal inputs give equal grant keys whatever their key order. */
function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map((entry) => stableJson(entry === undefined ? null : entry)).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().filter((key) => value[key] !== undefined).map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`
  return JSON.stringify(value) ?? 'null'
}

/** What a file holds right now ("absent" when nothing is there yet), or null when it cannot be pinned down. */
function fileFingerprint(file, { base, roots = [], platform = process.platform, fsModule = fs } = {}) {
  if (remotePathRefused(file, { base, roots, platform })) return null
  try {
    const stat = fsModule.statSync(file)
    if (!stat.isFile() || stat.size > MAX_FINGERPRINT_BYTES) return null
    return createHash('sha256').update(fsModule.readFileSync(file)).digest('hex')
  } catch (error) {
    return error?.code === 'ENOENT' ? 'absent' : null
  }
}

const toolNameOf = (toolCall) => String(toolCall?._meta?.toolName ?? toolCall?.name ?? '')

/**
 * What "Allow for this session" covers, and whether it is offered at all (never past what the card showed):
 *   execute             that exact command (trimmed), in the same folder
 *   edit/delete/move    that tool for paths inside the session roots (realpath, so a symlink out does not count);
 *                       outside them (or with no known path) no standing grant: every such call asks
 *   anything else       that exact tool + input, which is what its card shows; a file it names counts by what it
 *                       holds now, so the same input over a changed file asks again
 * @returns {{ key: string|null, grantable: boolean }}
 */
export function sessionGrant(toolCall, { cwd, roots = [], platform = process.platform, fsModule = fs } = {}) {
  const kind = toolCall?.kind ?? 'other'
  const raw = toolCall?.rawInput && typeof toolCall.rawInput === 'object' && !Array.isArray(toolCall.rawInput) ? toolCall.rawInput : null
  const clean = [cwd, ...roots].filter(Boolean)
  const pApi = platform === 'win32' ? path.win32 : path
  if (kind === 'execute') {
    const command = String(raw?.command ?? raw?.CommandLine ?? raw?.cmd ?? toolCall?.title ?? '').trim()
    if (!command) return { key: null, grantable: false }
    const dir = COMMAND_DIRS.map((key) => raw?.[key]).find((value) => typeof value === 'string' && value) ?? ''
    if (dir && remotePathRefused(dir, { base: cwd, roots: clean, platform })) return { key: null, grantable: false }
    const resolvedDir = dir
      ? pathKey(realPath(pApi.resolve(cwd ?? (platform === 'win32' ? 'C:\\' : '/'), dir), { platform, allowRemote: true, fsModule }), platform)
      : (cwd ? pathKey(cwd, platform) : '')
    return { key: `execute\u0000${resolvedDir}\u0000${command}`, grantable: true }
  }
  if (EDIT_KINDS.has(kind)) {
    const callPaths = pathsOf(toolCall, cwd, { platform })
    if (!clean.length || !insideRoots(callPaths, clean, { platform, fsModule })) return { key: null, grantable: false }
    const scope = [...new Set(clean.map((root) => pathKey(realPath(root, { platform, allowRemote: true, fsModule }), platform)))].join('\u0001')
    return { key: `${kind}\u0000${toolNameOf(toolCall)}\u0000workspace:${scope}`, grantable: true }
  }
  const files = []
  for (const file of pathsOf(toolCall, cwd, { platform })) {
    if (remotePathRefused(file, { base: cwd, roots: clean, platform })) return { key: null, grantable: false }
    const real = realPath(file, { platform, allowRemote: true, fsModule })
    const fingerprint = fileFingerprint(real, { base: cwd, roots: clean, platform, fsModule })
    if (!fingerprint) return { key: null, grantable: false }
    files.push(`${pathKey(real, platform)}=${fingerprint}`)
  }
  const shown = `${toolNameOf(toolCall)}\u0000${String(toolCall?.title ?? '')}\u0000input:${stableJson(raw)}`
  return { key: `${kind}\u0000${shown}${files.length ? `\u0000files:${files.sort().join(',')}` : ''}`, grantable: true }
}

/** Session grants ("Allow for this session"), keyed by sessionGrant; cleared whenever the permission mode changes. */
export class SessionGrants {
  constructor() { this.keys = new Set() }
  /** @returns {{ key: string|null, grantable: boolean }} */
  offer(toolCall, scope) { return sessionGrant(toolCall, scope) }
  has(toolCall, scope) {
    const { key } = sessionGrant(toolCall, scope)
    return key !== null && this.keys.has(key)
  }
  /** Records a grant where one may be offered; returns whether it was recorded. */
  add(toolCall, scope) {
    const { key, grantable } = sessionGrant(toolCall, scope)
    if (!grantable || key === null) return false
    this.keys.add(key)
    return true
  }
  clear() { this.keys.clear() }
}
