// Windows runtime mitigations for vendored/upstream @deepseek-ai/dsh-* and @modelcontextprotocol/client packages.
//
// Why this module exists:
//   - harness/node_modules is a symlink to a shared sibling checkout and harness/vendor-packages/*.tgz must not be
//     mutated in place. Instead, on Windows (process.platform === 'win32') we apply surgical, idempotent patches via:
//       1) Node's synchronous module.registerHooks({ load }) installed by bin/codex-app-server.mjs BEFORE any
//          @deepseek-ai/* or @modelcontextprotocol/* module is loaded;
//       2) An exported patchStagedHarnessNodeModules(nodeModulesDir) helper for Windows packaging scripts so staged
//          copies (including separate child/worker entrypoints like dsh-subprocess-local/lib/runner.js,
//          dsh-win32-process/lib/index.js, and dsh-app-boot/lib/worker/profile-resolution-bootstrap.js) are patched
//          directly on disk;
//       3) Lightweight runtime fallbacks (installWinDshRuntimePatches) for StdioClientTransport.prototype.close and
//          ctx.shell if codex-app-server is mounted outside bin/codex-app-server.mjs.
//
// Invariant: on macOS / Linux (process.platform !== 'win32'), every hook and runtime patch is a strict NO-OP.
//
// Covered Windows bugs:
//   - R2:02 & R2:18: dsh-pwsh-local ($LASTEXITCODE preservation, InputEncoding + PS 5.1 UTF-8 default encoding,
//                    temp .ps1 -File fallback past Win32 32,767-char CreateProcessW limit) + dsh-subprocess-local
//                    runner.js (map Win32 error 206 -> E2BIG).
//   - R1:D3-11, R2:16, R2:32: dsh-claude-code-config (claudeToolName('pwsh') -> 'Bash', win32 ancestor discovery in
//                    claudeDirectories, case-insensitive + backslash/drive-aware claudeReadAllowed, case/slash-
//                    insensitive projectPath in claudePluginSources).
//   - R2:03 & R2:04: dsh-subagent-spawn-in-process ('Bash' <-> 'pwsh' in matchesAgentTool / installWorkflowToolPolicy /
//                    bashCommandClamp; win32 path handling in loadAgentType, isAgentDirectoryTrusted,
//                    createAgentWorktree, preloadAgentSkills, readAgentMcpConfigs, resolveAgentMcpServers).
//   - R2:05: dsh-agent-instructions (case-insensitive ancestorChain / descendantDirsBetween so Windows path case
//                    mismatches never escape the workspace up to C:\).
//   - R2:06: @modelcontextprotocol/client StdioClientTransport.close() / _dispose() (taskkill /T /F tree termination +
//                    stdio stream destruction + guaranteed single onclose delivery on Windows).
//   - R2:13 & R2:19: dsh-fs-local (tolerate non-ACL GetFileSecurityW/SetFileSecurityW errors, CreateHardLinkW fallback
//                    to atomic open('wx') on FAT32/exFAT/WSL/SMB, ReplaceFileW IGNORE_MERGE|IGNORE_ACL flags, bounded
//                    backoff retry + rename fallback on transient Windows sharing violations).
//   - R3:07: dsh-app-boot ResolutionRouter & worker bootstrap (case-insensitive / realpathSync.native 8.3-normalized
//                    startsWithin / findInterceptionLayer / sameResolution / routeScoped + .\ and ..\ anchoring in
//                    anchorInsertedPluginNames).
//   - R3:08: dsh-http-proxy + dsh-subprocess + dsh-subprocess-local + dsh-win32-process (case-insensitive proxy & PEB
//                    environment variable deduplication on Windows).
//
// IMPORTANT: Keep top-level imports restricted to Node built-ins so bin/codex-app-server.mjs can import this file and
// register module hooks BEFORE any @deepseek-ai/* or @modelcontextprotocol/* module is resolved or loaded.
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import * as nodeModule from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const WIN_STDIO_CLOSE_PATCHED = '__openclaudeWinClosePatched'
const WIN_PWSH_PATCHED = '__openclaudeWinPwshPatched'
const WIN_MAX_CMDLINE_CHARS = 30000

export const WIN_PWSH_ENCODING_PREAMBLE =
  "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); try { [Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false) } catch {}; $OutputEncoding = [System.Text.UTF8Encoding]::new($false); $PSDefaultParameterValues['*:Encoding'] = 'utf8'; $global:LASTEXITCODE = 0; "
export const WIN_PWSH_EXIT_EPILOGUE =
  '\nif (-not $?) { if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { exit $LASTEXITCODE } else { exit 1 } }'

/** Replace the first exact occurrence without interpreting `$` replacement patterns. */
function replaceExact(source, target, replacement, label) {
  const index = source.indexOf(target)
  if (index < 0) throw new Error(`win-dsh-patches: anchor not found for ${label}`)
  return source.slice(0, index) + replacement + source.slice(index + target.length)
}

/** Replace exact occurrence if present; returns original source if absent (for shared index/worker files). */
function replaceOptional(source, target, replacement) {
  const index = source.indexOf(target)
  if (index < 0) return source
  return source.slice(0, index) + replacement + source.slice(index + target.length)
}

function normalizeMatchPath(filePathOrUrl) {
  if (typeof filePathOrUrl !== 'string' || !filePathOrUrl) return ''
  let raw = filePathOrUrl
  if (raw.startsWith('file:')) {
    try {
      raw = fileURLToPath(raw)
    } catch {
      raw = raw.slice('file://'.length)
      try { raw = decodeURIComponent(raw) } catch {}
    }
  }
  return raw.replaceAll('\\', '/')
}

// ---------------------------------------------------------------------------
// 1. R2:02 & R2:18 — @deepseek-ai/dsh-pwsh-local/lib/index.js
// ---------------------------------------------------------------------------
const MARKER_PWSH_LOCAL = '/* @openclaude-win-patch:dsh-pwsh-local:v1 */'

function patchPwshLocal(source) {
  if (source.includes(MARKER_PWSH_LOCAL)) return { source, alreadyPatched: true }
  let next = source
  next = replaceExact(
    next,
    'import { lstatSync } from "node:fs";',
    `${MARKER_PWSH_LOCAL}\nimport { lstatSync, rmSync, writeFileSync } from "node:fs";\nimport { tmpdir } from "node:os";\nimport { randomUUID } from "node:crypto";`,
    'dsh-pwsh-local:imports',
  )
  next = replaceExact(
    next,
    'const ENCODING_PREAMBLE = "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); $OutputEncoding = [System.Text.UTF8Encoding]::new($false); ";',
    [
      'const ENCODING_PREAMBLE = process.platform === "win32"',
      `\t? ${JSON.stringify(WIN_PWSH_ENCODING_PREAMBLE)}`,
      '\t: "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); $OutputEncoding = [System.Text.UTF8Encoding]::new($false); ";',
      `const __WIN_EXIT_EPILOGUE = ${JSON.stringify(WIN_PWSH_EXIT_EPILOGUE)};`,
      `const __WIN_MAX_CMDLINE_CHARS = ${WIN_MAX_CMDLINE_CHARS};`,
      'const __winSpecTempScripts = /* @__PURE__ */ new WeakMap();',
      'const __winActiveTempScripts = /* @__PURE__ */ new Set();',
      'let __winExitCleanupRegistered = false;',
      'function __winQuoteArgLen(argument) {',
      '\tif (argument.length > 0 && !/[\\s"]/.test(argument)) return argument.length;',
      '\tlet len = 2;',
      '\tfor (let i = 0; i < argument.length; i++) {',
      '\t\tlet bs = 0;',
      '\t\twhile (i < argument.length && argument.charAt(i) === "\\\\") { bs++; i++; }',
      '\t\tif (i === argument.length) len += bs * 2;',
      '\t\telse if (argument.charAt(i) === "\\"") len += bs * 2 + 2;',
      '\t\telse len += bs + 1;',
      '\t}',
      '\treturn len;',
      '}',
      'function __winCmdLineLength(argv) {',
      '\tlet total = 0;',
      '\tfor (let i = 0; i < argv.length; i++) total += (i > 0 ? 1 : 0) + __winQuoteArgLen(String(argv[i]));',
      '\treturn total;',
      '}',
      'function __winRegisterTempScript(spec, scriptPath) {',
      '\tif (spec && typeof spec === "object") {',
      '\t\tconst list = __winSpecTempScripts.get(spec) ?? [];',
      '\t\tlist.push(scriptPath);',
      '\t\t__winSpecTempScripts.set(spec, list);',
      '\t}',
      '\t__winActiveTempScripts.add(scriptPath);',
      '\tif (!__winExitCleanupRegistered) {',
      '\t\t__winExitCleanupRegistered = true;',
      '\t\tprocess.once("exit", () => {',
      '\t\t\tfor (const file of __winActiveTempScripts) { try { rmSync(file, { force: true }); } catch {} }',
      '\t\t\t__winActiveTempScripts.clear();',
      '\t\t});',
      '\t}',
      '}',
      'function __winCleanupTempScripts(spec) {',
      '\tif (!spec || typeof spec !== "object") return;',
      '\tconst list = __winSpecTempScripts.get(spec);',
      '\tif (!list || list.length === 0) return;',
      '\t__winSpecTempScripts.delete(spec);',
      '\tfor (const file of list) {',
      '\t\t__winActiveTempScripts.delete(file);',
      '\t\ttry { rmSync(file, { force: true }); } catch {}',
      '\t}',
      '}',
    ].join('\n'),
    'dsh-pwsh-local:preamble',
  )
  next = replaceExact(
    next,
    [
      '\targv(spec) {',
      '\t\treturn [',
      '\t\t\tthis.pwshPath,',
      '\t\t\t"-NoLogo",',
      '\t\t\t"-NoProfile",',
      '\t\t\t"-NonInteractive",',
      '\t\t\t"-Command",',
      '\t\t\t`${ENCODING_PREAMBLE}${spec.command}`',
      '\t\t];',
      '\t}',
    ].join('\n'),
    [
      '\targv(spec) {',
      '\t\tif (process.platform !== "win32") {',
      '\t\t\treturn [',
      '\t\t\t\tthis.pwshPath,',
      '\t\t\t\t"-NoLogo",',
      '\t\t\t\t"-NoProfile",',
      '\t\t\t\t"-NonInteractive",',
      '\t\t\t\t"-Command",',
      '\t\t\t\t`${ENCODING_PREAMBLE}${spec.command}`',
      '\t\t\t];',
      '\t\t}',
      '\t\tconst wrapped = `${ENCODING_PREAMBLE}${spec.command}${__WIN_EXIT_EPILOGUE}`;',
      '\t\tconst inlineArgv = [',
      '\t\t\tthis.pwshPath,',
      '\t\t\t"-NoLogo",',
      '\t\t\t"-NoProfile",',
      '\t\t\t"-NonInteractive",',
      '\t\t\t"-Command",',
      '\t\t\twrapped',
      '\t\t];',
      '\t\tif (__winCmdLineLength(inlineArgv) <= __WIN_MAX_CMDLINE_CHARS) return inlineArgv;',
      '\t\tconst scriptPath = join(tmpdir(), `dsh-pwsh-${process.pid}-${randomUUID()}.ps1`);',
      '\t\twriteFileSync(scriptPath, `\\uFEFF${wrapped}`, { encoding: "utf8", mode: 384 });',
      '\t\t__winRegisterTempScript(spec, scriptPath);',
      '\t\treturn [',
      '\t\t\tthis.pwshPath,',
      '\t\t\t"-NoLogo",',
      '\t\t\t"-NoProfile",',
      '\t\t\t"-NonInteractive",',
      '\t\t\t"-ExecutionPolicy",',
      '\t\t\t"Bypass",',
      '\t\t\t"-File",',
      '\t\t\tscriptPath',
      '\t\t];',
      '\t}',
    ].join('\n'),
    'dsh-pwsh-local:argv',
  )
  next = replaceExact(
    next,
    [
      '\t\t\tdisarm = () => {',
      '\t\t\t\td[Symbol.dispose]();',
      '\t\t\t};',
      '\t\t} else {',
      '\t\t\tspawnSignal = spec.signal;',
      '\t\t\tclassify = () => ({',
      '\t\t\t\ttimedOut: false,',
      '\t\t\t\taborted: spec.signal?.aborted === true',
      '\t\t\t});',
      '\t\t}',
    ].join('\n'),
    [
      '\t\t\tdisarm = () => {',
      '\t\t\t\td[Symbol.dispose]();',
      '\t\t\t\t__winCleanupTempScripts(spec);',
      '\t\t\t};',
      '\t\t} else {',
      '\t\t\tspawnSignal = spec.signal;',
      '\t\t\tclassify = () => ({',
      '\t\t\t\ttimedOut: false,',
      '\t\t\t\taborted: spec.signal?.aborted === true',
      '\t\t\t});',
      '\t\t\tdisarm = () => {',
      '\t\t\t\t__winCleanupTempScripts(spec);',
      '\t\t\t};',
      '\t\t}',
    ].join('\n'),
    'dsh-pwsh-local:disarm',
  )
  next = replaceExact(
    next,
    'export { ENCODING_PREAMBLE, ENV_OVERRIDES, PwshLocalExecutor, PwshLocalExecutor as default, assertServiceablePwshConfig, candidatePwshPaths, resolvePwshPath };',
    `PwshLocalExecutor.prototype.argv.${WIN_PWSH_PATCHED} = true;\nexport { ENCODING_PREAMBLE, ENV_OVERRIDES, PwshLocalExecutor, PwshLocalExecutor as default, assertServiceablePwshConfig, candidatePwshPaths, resolvePwshPath };`,
    'dsh-pwsh-local:export',
  )
  return { source: next, alreadyPatched: false }
}

// ---------------------------------------------------------------------------
// 2. R2:18 — @deepseek-ai/dsh-subprocess-local/lib/runner.js
// ---------------------------------------------------------------------------
const MARKER_SUBPROCESS_RUNNER = '/* @openclaude-win-patch:dsh-subprocess-local-runner:v1 */'

function patchSubprocessRunner(source) {
  if (source.includes(MARKER_SUBPROCESS_RUNNER)) return { source, alreadyPatched: true }
  const next = replaceExact(
    source,
    [
      'const WINDOWS_SPAWN_ERROR_CODES = new Map([',
      '\t[2, "ENOENT"],',
      '\t[3, "ENOENT"],',
      '\t[267, "ENOENT"],',
      '\t[5, "EPERM"],',
      '\t[193, "EFTYPE"],',
      '\t[740, "EACCES"]',
      ']);',
    ].join('\n'),
    [
      MARKER_SUBPROCESS_RUNNER,
      'const WINDOWS_SPAWN_ERROR_CODES = new Map([',
      '\t[2, "ENOENT"],',
      '\t[3, "ENOENT"],',
      '\t[267, "ENOENT"],',
      '\t[5, "EPERM"],',
      '\t[193, "EFTYPE"],',
      '\t[206, "E2BIG"],',
      '\t[740, "EACCES"]',
      ']);',
    ].join('\n'),
    'dsh-subprocess-local-runner:error-codes',
  )
  return { source: next, alreadyPatched: false }
}

// ---------------------------------------------------------------------------
// 3. R1:D3-11, R2:16, R2:32 — @deepseek-ai/dsh-claude-code-config/lib/index.js
// ---------------------------------------------------------------------------
const MARKER_CLAUDE_CODE_CONFIG = '/* @openclaude-win-patch:dsh-claude-code-config:v1 */'

function patchClaudeCodeConfig(source) {
  if (source.includes(MARKER_CLAUDE_CODE_CONFIG)) return { source, alreadyPatched: true }
  let next = source
  next = replaceExact(
    next,
    '\tconst path = /^[a-z]:[\\\\/]/iu.test(cwd) ? win32 : posix;',
    `\t${MARKER_CLAUDE_CODE_CONFIG}\n\tconst path = /^[a-z]:[\\\\/]/iu.test(cwd) || process.platform === "win32" && /^[\\\\/]{2}/.test(cwd) ? win32 : posix;`,
    'dsh-claude-code-config:readAllowed-path',
  )
  next = replaceExact(
    next,
    [
      '\t\t\tlet pattern = parsed.ruleContent;',
      '\t\t\tconst negative = pattern.startsWith("!") ? "!" : "";',
      '\t\t\tpattern = pattern.slice(negative.length);',
      '\t\t\tlet root = cwd;',
      '\t\t\tif (pattern.startsWith("//")) {',
      '\t\t\t\troot = path.parse(cwd).root;',
      '\t\t\t\tpattern = pattern.slice(1);',
      '\t\t\t} else if (pattern.startsWith("~/")) {',
      '\t\t\t\tif (!home) continue;',
      '\t\t\t\troot = home;',
      '\t\t\t\tpattern = pattern.slice(1);',
      '\t\t\t} else if (pattern.startsWith("/")) root = source.base;',
      '\t\t\telse if (pattern.startsWith("./")) pattern = pattern.slice(2);',
    ].join('\n'),
    [
      '\t\t\tlet pattern = parsed.ruleContent;',
      '\t\t\tconst negative = pattern.startsWith("!") ? "!" : "";',
      '\t\t\tpattern = pattern.slice(negative.length);',
      '\t\t\tif (path === win32) pattern = pattern.replaceAll("\\\\", "/");',
      '\t\t\tlet root = cwd;',
      '\t\t\tconst winDoubleSlashDrive = path === win32 ? /^\\/\\/([a-z]:)(\\/.*|$)/iu.exec(pattern) : null;',
      '\t\t\tconst winAbsDrive = path === win32 && !winDoubleSlashDrive ? /^([a-z]:)(\\/.*|$)/iu.exec(pattern) : null;',
      '\t\t\tif (winDoubleSlashDrive) {',
      '\t\t\t\troot = `${winDoubleSlashDrive[1]}\\\\`;',
      '\t\t\t\tpattern = winDoubleSlashDrive[2] || "/";',
      '\t\t\t} else if (winAbsDrive) {',
      '\t\t\t\troot = `${winAbsDrive[1]}\\\\`;',
      '\t\t\t\tpattern = winAbsDrive[2] || "/";',
      '\t\t\t} else if (pattern.startsWith("//")) {',
      '\t\t\t\troot = path.parse(cwd).root;',
      '\t\t\t\tpattern = pattern.slice(1);',
      '\t\t\t} else if (pattern.startsWith("~/")) {',
      '\t\t\t\tif (!home) continue;',
      '\t\t\t\troot = home;',
      '\t\t\t\tpattern = pattern.slice(1);',
      '\t\t\t} else if (pattern.startsWith("/")) root = source.base;',
      '\t\t\telse if (pattern.startsWith("./")) pattern = pattern.slice(2);',
    ].join('\n'),
    'dsh-claude-code-config:readAllowed-pattern',
  )
  next = replaceExact(
    next,
    [
      '\t\tfor (const [root, patterns] of groups) {',
      '\t\t\tconst relative = path.relative(root, candidate).split(path.sep).join("/");',
      '\t\t\tif (relative && ignore.isPathValid(relative) && ignore({ ignorecase: false }).add(patterns).ignores(relative)) return true;',
      '\t\t}',
    ].join('\n'),
    [
      '\t\tfor (const [root, patterns] of groups) {',
      '\t\t\tconst relRaw = path.relative(root, candidate);',
      '\t\t\tif (path.isAbsolute(relRaw)) continue;',
      '\t\t\tconst relative = relRaw.split(path.sep).join("/");',
      '\t\t\tif (relative && ignore.isPathValid(relative) && ignore({ ignorecase: path === win32 }).add(patterns).ignores(relative)) return true;',
      '\t\t}',
    ].join('\n'),
    'dsh-claude-code-config:readAllowed-ignorecase',
  )
  next = replaceExact(
    next,
    [
      '\t\tconst candidates = records.filter((record) => {',
      '\t\t\tif (record === null || typeof record !== "object") return false;',
      '\t\t\tconst fields = record;',
      '\t\t\treturn typeof fields.installPath === "string" && (fields.scope !== "project" && fields.scope !== "local" || fields.projectPath === cwd);',
      '\t\t});',
    ].join('\n'),
    [
      '\t\tconst sameProjectPath = (left, right) => {',
      '\t\t\tif (left === right) return true;',
      '\t\t\tif (typeof left !== "string" || typeof right !== "string") return false;',
      '\t\t\tif (process.platform === "win32" || /^[a-z]:[\\\\/]/iu.test(left) || /^[a-z]:[\\\\/]/iu.test(right)) {',
      '\t\t\t\tconst norm = (value) => {',
      '\t\t\t\t\tconst stripped = value.replace(/^[\\\\/]{2}\\?[\\\\/]UNC[\\\\/]/i, "\\\\\\\\").replace(/^[\\\\/]{2}\\?[\\\\/]([a-z]:)/i, "$1").replaceAll("/", "\\\\");',
      '\t\t\t\t\tconst resolved = win32.resolve(stripped);',
      '\t\t\t\t\tconst root = win32.parse(resolved).root;',
      '\t\t\t\t\treturn (resolved.length > root.length && resolved.endsWith("\\\\") ? resolved.slice(0, -1) : resolved).toLowerCase();',
      '\t\t\t\t};',
      '\t\t\t\treturn norm(left) === norm(right);',
      '\t\t\t}',
      '\t\t\treturn false;',
      '\t\t};',
      '\t\tconst candidates = records.filter((record) => {',
      '\t\t\tif (record === null || typeof record !== "object") return false;',
      '\t\t\tconst fields = record;',
      '\t\t\treturn typeof fields.installPath === "string" && (fields.scope !== "project" && fields.scope !== "local" || sameProjectPath(fields.projectPath, cwd));',
      '\t\t});',
    ].join('\n'),
    'dsh-claude-code-config:pluginSources-projectPath',
  )
  next = replaceExact(
    next,
    [
      'function claudeDirectories(fs, component, cwd) {',
      '\tconst directories = [];',
      '\tfor (let directory = cwd; directory; directory = posix.dirname(directory)) {',
      '\t\tdirectories.push(posix.join(directory, ".claude", component));',
      '\t\tif (posix.dirname(directory) === directory) break;',
      '\t}',
      '\tif (cwd === void 0) directories.push(`.claude/${component}`);',
      '\tconst user = fs.processPathFromHostPath(join(homedir(), ".claude", component));',
      '\tif (user !== void 0) directories.push(user);',
      '\treturn [...new Set(directories)];',
      '}',
    ].join('\n'),
    [
      'function claudeDirectories(fs, component, cwd) {',
      '\tconst pathApi = typeof cwd === "string" && (/^[a-z]:[\\\\/]/iu.test(cwd) || /^[\\\\/]{2}/.test(cwd) || process.platform === "win32" && cwd.includes("\\\\")) ? win32 : posix;',
      '\tconst directories = [];',
      '\tfor (let directory = cwd; directory; directory = pathApi.dirname(directory)) {',
      '\t\tdirectories.push(pathApi.join(directory, ".claude", component));',
      '\t\tif (pathApi.dirname(directory) === directory) break;',
      '\t}',
      '\tif (cwd === void 0) directories.push(process.platform === "win32" ? win32.join(".claude", component) : `.claude/${component}`);',
      '\tconst user = fs.processPathFromHostPath(join(homedir(), ".claude", component));',
      '\tif (user !== void 0) directories.push(user);',
      '\treturn [...new Set(directories)];',
      '}',
    ].join('\n'),
    'dsh-claude-code-config:claudeDirectories',
  )
  next = replaceExact(
    next,
    [
      'function claudeToolName(name) {',
      '\treturn Object.entries(toolAliases).find(([, value]) => value === harnessToolName(name))?.[0] ?? name;',
      '}',
    ].join('\n'),
    [
      'function claudeToolName(name) {',
      '\tif (process.platform === "win32" && name === "pwsh") return "Bash";',
      '\treturn Object.entries(toolAliases).find(([, value]) => value === harnessToolName(name))?.[0] ?? name;',
      '}',
    ].join('\n'),
    'dsh-claude-code-config:claudeToolName',
  )
  return { source: next, alreadyPatched: false }
}

// ---------------------------------------------------------------------------
// 4. R2:03 & R2:04 — @deepseek-ai/dsh-subagent-spawn-in-process/lib/index.js
// ---------------------------------------------------------------------------
const MARKER_SUBAGENT_SPAWN = '/* @openclaude-win-patch:dsh-subagent-spawn-in-process:v1 */'

function patchSubagentSpawnInProcess(source) {
  if (source.includes(MARKER_SUBAGENT_SPAWN)) return { source, alreadyPatched: true }
  let next = source
  next = replaceExact(
    next,
    'import { join, posix } from "node:path";',
    [
      MARKER_SUBAGENT_SPAWN,
      'import { join, posix, win32 } from "node:path";',
      'const __dshPathApi = (value) => typeof value === "string" && (/^[a-z]:[\\\\/]/iu.test(value) || /^[\\\\/]{2}/.test(value) || process.platform === "win32" && value.includes("\\\\")) ? win32 : posix;',
      'const __dshNormWin = (value) => {',
      '\tif (typeof value !== "string") return "";',
      '\tconst stripped = value.replace(/^[\\\\/]{2}\\?[\\\\/]UNC[\\\\/]/i, "\\\\\\\\").replace(/^[\\\\/]{2}\\?[\\\\/]([a-z]:)/i, "$1").replaceAll("/", "\\\\");',
      '\tconst resolved = win32.resolve(stripped);',
      '\tconst root = win32.parse(resolved).root;',
      '\treturn (resolved.length > root.length && resolved.endsWith("\\\\") ? resolved.slice(0, -1) : resolved).toLowerCase();',
      '};',
      'const __dshSamePath = (a, b) => a === b || typeof a === "string" && typeof b === "string" && (process.platform === "win32" || /^[a-z]:[\\\\/]/iu.test(a) || /^[a-z]:[\\\\/]/iu.test(b)) && __dshNormWin(a) === __dshNormWin(b);',
      'const __dshLookupProject = (projects, key) => {',
      '\tif (!projects || typeof projects !== "object") return void 0;',
      '\tconst direct = Reflect.get(projects, key);',
      '\tif (direct !== void 0) return direct;',
      '\tif (typeof key !== "string" || !(process.platform === "win32" || /^[a-z]:[\\\\/]/iu.test(key))) return void 0;',
      '\tconst target = __dshNormWin(key);',
      '\tfor (const [k, v] of Object.entries(projects)) if (__dshNormWin(k) === target) return v;',
      '\treturn void 0;',
      '};',
    ].join('\n'),
    'dsh-subagent-spawn-in-process:imports',
  )
  next = replaceExact(
    next,
    '\t\tconst record = Reflect.get(raw.projects, key);',
    '\t\tconst record = __dshLookupProject(raw.projects, key);',
    'dsh-subagent-spawn-in-process:trust-lookup',
  )
  next = replaceExact(
    next,
    '\t\t\t\t\tconst found = await walk(posix.join(resolved, entry.name), entry.type === "directory" ? [...namespaces, entry.name] : namespaces, depth + 1);',
    '\t\t\t\t\tconst found = await walk(__dshPathApi(resolved).join(resolved, entry.name), entry.type === "directory" ? [...namespaces, entry.name] : namespaces, depth + 1);',
    'dsh-subagent-spawn-in-process:walk-join',
  )
  next = replaceExact(
    next,
    '\t\t\tconst localName = typeof meta.name === "string" && meta.name ? meta.name : source.namespace ? posix.basename(path, ".md") : void 0;',
    '\t\t\tconst localName = typeof meta.name === "string" && meta.name ? meta.name : source.namespace ? __dshPathApi(path).basename(path, ".md") : void 0;',
    'dsh-subagent-spawn-in-process:plugin-basename',
  )
  next = replaceExact(
    next,
    [
      '\t\t\t\tif (meta.hooks) {',
      '\t\t\t\t\tvalidateClaudeAgentHooks(meta.hooks);',
      '\t\t\t\t\tconst userRoot = fs.processPathFromHostPath(posix.join(homedir(), ".claude", "agents"));',
      '\t\t\t\t\tconst project = posix.dirname(posix.dirname(source.path));',
      '\t\t\t\t\tif (source.path === userRoot || await isAgentDirectoryTrusted(ctx, project, signal)) hooks = meta.hooks;',
      '\t\t\t\t\telse ctx.logger.warn(`Skipping frontmatter hooks for agent \'${name}\': definition folder ${project} is not explicitly trusted in .claude.json`);',
      '\t\t\t\t}',
      '\t\t\t\tif (Array.isArray(meta.mcpServers)) {',
      '\t\t\t\t\tconst userRoot = fs.processPathFromHostPath(posix.join(homedir(), ".claude", "agents"));',
      '\t\t\t\t\tconst project = posix.dirname(posix.dirname(source.path));',
      '\t\t\t\t\tconst trusted = source.path === userRoot || await isAgentDirectoryTrusted(ctx, project, signal);',
    ].join('\n'),
    [
      '\t\t\t\tif (meta.hooks) {',
      '\t\t\t\t\tvalidateClaudeAgentHooks(meta.hooks);',
      '\t\t\t\t\tconst userRoot = fs.processPathFromHostPath(join(homedir(), ".claude", "agents"));',
      '\t\t\t\t\tconst srcApi = __dshPathApi(source.path);',
      '\t\t\t\t\tconst project = srcApi.dirname(srcApi.dirname(source.path));',
      '\t\t\t\t\tif (__dshSamePath(source.path, userRoot) || await isAgentDirectoryTrusted(ctx, project, signal)) hooks = meta.hooks;',
      '\t\t\t\t\telse ctx.logger.warn(`Skipping frontmatter hooks for agent \'${name}\': definition folder ${project} is not explicitly trusted in .claude.json`);',
      '\t\t\t\t}',
      '\t\t\t\tif (Array.isArray(meta.mcpServers)) {',
      '\t\t\t\t\tconst userRoot = fs.processPathFromHostPath(join(homedir(), ".claude", "agents"));',
      '\t\t\t\t\tconst srcApi = __dshPathApi(source.path);',
      '\t\t\t\t\tconst project = srcApi.dirname(srcApi.dirname(source.path));',
      '\t\t\t\t\tconst trusted = __dshSamePath(source.path, userRoot) || await isAgentDirectoryTrusted(ctx, project, signal);',
    ].join('\n'),
    'dsh-subagent-spawn-in-process:agent-trust-paths',
  )
  next = replaceExact(
    next,
    '\tconst directory = posix.join(root, ".claude", "worktrees", `workflow-${randomUUID()}`);',
    '\tconst directory = __dshPathApi(root).join(root, ".claude", "worktrees", `workflow-${randomUUID()}`);',
    'dsh-subagent-spawn-in-process:worktree-join',
  )
  next = replaceExact(
    next,
    [
      '\treturn {',
      '\t\tcwd: directory,',
      '\t\tcleanup',
      '\t};',
    ].join('\n'),
    [
      '\tconst worktreeCwd = ctx.get("fs")?.processPathFromHostPath?.(directory) ?? directory;',
      '\treturn {',
      '\t\tcwd: worktreeCwd,',
      '\t\tcleanup',
      '\t};',
    ].join('\n'),
    'dsh-subagent-spawn-in-process:worktree-return',
  )
  next = replaceExact(
    next,
    [
      '\t\t\t\tconst entries = stat.type === "directory" ? await fs.listDir(root, signal) : [{',
      '\t\t\t\t\tname: posix.basename(source.path),',
      '\t\t\t\t\ttype: stat.type,',
      '\t\t\t\t\ttarget: root',
      '\t\t\t\t}];',
      '\t\t\t\tfor (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {',
      '\t\t\t\t\tconst path = entry.type === "directory" ? posix.join(source.path, entry.name, "SKILL.md") : fs.processPath(entry.target);',
      '\t\t\t\t\tif (!path.endsWith(".md")) continue;',
      '\t\t\t\t\tconst target = await fs.resolve(path, {',
      '\t\t\t\t\t\tcwd,',
      '\t\t\t\t\t\tsignal',
      '\t\t\t\t\t});',
      '\t\t\t\t\tif ((await fs.stat(target, signal))?.type !== "file") continue;',
      '\t\t\t\t\ttry {',
      '\t\t\t\t\t\tconst { metadata, content } = parseClaudeMarkdown(new TextDecoder("utf-8", { fatal: true }).decode(await fs.readBytes(target, signal, 1048576)));',
      '\t\t\t\t\t\tconst fallback = posix.basename(path) === "SKILL.md" ? posix.basename(posix.dirname(path)) : posix.basename(path, ".md");',
      '\t\t\t\t\t\tconst localName = typeof metadata.name === "string" && metadata.name ? metadata.name : fallback;',
      '\t\t\t\t\t\tconst fullName = source.namespace ? `${source.namespace}:${localName}` : localName;',
      '\t\t\t\t\t\tif (fullName !== name && !fullName.endsWith(`:${name}`)) continue;',
      '\t\t\t\t\t\tcandidates.push({',
      '\t\t\t\t\t\t\tname: fullName,',
      '\t\t\t\t\t\t\tdescription: typeof metadata.description === "string" ? metadata.description : "",',
      '\t\t\t\t\t\t\tcontent: source.root ? content.replaceAll("${CLAUDE_PLUGIN_ROOT}", source.root) : content,',
      '\t\t\t\t\t\t\tmetadata,',
      '\t\t\t\t\t\t\tprovider: "claude-code",',
      '\t\t\t\t\t\t\tsource: source.namespace ? "plugin" : "claude",',
      '\t\t\t\t\t\t\tinvocation: {',
      '\t\t\t\t\t\t\t\tmodelInvocable: metadata["disable-model-invocation"] !== true,',
      '\t\t\t\t\t\t\t\tuserInvocable: metadata["user-invocable"] !== false',
      '\t\t\t\t\t\t\t},',
      '\t\t\t\t\t\t\tresourceBase: {',
      '\t\t\t\t\t\t\t\tkind: "directory",',
      '\t\t\t\t\t\t\t\tpath: posix.dirname(fs.processPath(target))',
      '\t\t\t\t\t\t\t}',
      '\t\t\t\t\t\t});',
    ].join('\n'),
    [
      '\t\t\t\tconst srcApi = __dshPathApi(source.path);',
      '\t\t\t\tconst entries = stat.type === "directory" ? await fs.listDir(root, signal) : [{',
      '\t\t\t\t\tname: srcApi.basename(source.path),',
      '\t\t\t\t\ttype: stat.type,',
      '\t\t\t\t\ttarget: root',
      '\t\t\t\t}];',
      '\t\t\t\tfor (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {',
      '\t\t\t\t\tconst path = entry.type === "directory" ? srcApi.join(source.path, entry.name, "SKILL.md") : fs.processPath(entry.target);',
      '\t\t\t\t\tif (!path.endsWith(".md")) continue;',
      '\t\t\t\t\tconst target = await fs.resolve(path, {',
      '\t\t\t\t\t\tcwd,',
      '\t\t\t\t\t\tsignal',
      '\t\t\t\t\t});',
      '\t\t\t\t\tif ((await fs.stat(target, signal))?.type !== "file") continue;',
      '\t\t\t\t\ttry {',
      '\t\t\t\t\t\tconst { metadata, content } = parseClaudeMarkdown(new TextDecoder("utf-8", { fatal: true }).decode(await fs.readBytes(target, signal, 1048576)));',
      '\t\t\t\t\t\tconst skillApi = __dshPathApi(path);',
      '\t\t\t\t\t\tconst fallback = skillApi.basename(path) === "SKILL.md" ? skillApi.basename(skillApi.dirname(path)) : skillApi.basename(path, ".md");',
      '\t\t\t\t\t\tconst localName = typeof metadata.name === "string" && metadata.name ? metadata.name : fallback;',
      '\t\t\t\t\t\tconst fullName = source.namespace ? `${source.namespace}:${localName}` : localName;',
      '\t\t\t\t\t\tif (fullName !== name && !fullName.endsWith(`:${name}`)) continue;',
      '\t\t\t\t\t\tconst targetPath = fs.processPath(target);',
      '\t\t\t\t\t\tcandidates.push({',
      '\t\t\t\t\t\t\tname: fullName,',
      '\t\t\t\t\t\t\tdescription: typeof metadata.description === "string" ? metadata.description : "",',
      '\t\t\t\t\t\t\tcontent: source.root ? content.replaceAll("${CLAUDE_PLUGIN_ROOT}", source.root) : content,',
      '\t\t\t\t\t\t\tmetadata,',
      '\t\t\t\t\t\t\tprovider: "claude-code",',
      '\t\t\t\t\t\t\tsource: source.namespace ? "plugin" : "claude",',
      '\t\t\t\t\t\t\tinvocation: {',
      '\t\t\t\t\t\t\t\tmodelInvocable: metadata["disable-model-invocation"] !== true,',
      '\t\t\t\t\t\t\t\tuserInvocable: metadata["user-invocable"] !== false',
      '\t\t\t\t\t\t\t},',
      '\t\t\t\t\t\t\tresourceBase: {',
      '\t\t\t\t\t\t\t\tkind: "directory",',
      '\t\t\t\t\t\t\t\tpath: __dshPathApi(targetPath).dirname(targetPath)',
      '\t\t\t\t\t\t\t}',
      '\t\t\t\t\t\t});',
    ].join('\n'),
    'dsh-subagent-spawn-in-process:preload-skills',
  )
  next = replaceExact(
    next,
    [
      'function matchesAgentTool(rule, name) {',
      '\tconst tool = parseToolSelector(rule).toolName;',
      '\treturn rule === "*" || harnessToolName(tool) === harnessToolName(name) || tool.startsWith("mcp__") && (tool.endsWith("*") ? name.startsWith(tool.slice(0, -1)) : !tool.slice(5).includes("__") && name.startsWith(`${tool}__`));',
      '}',
    ].join('\n'),
    [
      'function matchesAgentTool(rule, name) {',
      '\tconst tool = parseToolSelector(rule).toolName;',
      '\tconst hTool = harnessToolName(tool);',
      '\tconst hName = harnessToolName(name);',
      '\treturn rule === "*" || hTool === hName || process.platform === "win32" && hTool === "bash" && hName === "pwsh" || tool.startsWith("mcp__") && (tool.endsWith("*") ? name.startsWith(tool.slice(0, -1)) : !tool.slice(5).includes("__") && name.startsWith(`${tool}__`));',
      '}',
    ].join('\n'),
    'dsh-subagent-spawn-in-process:matchesAgentTool',
  )
  next = replaceExact(
    next,
    [
      '\t\tconst name = [...available].find((candidate) => matches(value, candidate)) ?? harnessToolName(toolName);',
      '\t\tif (!available.has(name)) {',
      '\t\t\tif (mcpServers.length > 0 && MCP_RESOURCE_TOOL_NAMES.some((tool) => tool === name)) return [];',
      '\t\t\tif (strict) throw new Error(`unknown global tool "${value}"`);',
      '\t\t\tctx.logger.warn(`Agent tool selector \'${value}\' is unavailable`);',
      '\t\t\treturn [];',
      '\t\t}',
      '\t\treturn [name];',
      '\t});',
      '\tconst selected = definition?.tools === void 0 ? void 0 : [...translate(definition.tools, false), ...[...available].filter(declaredMcp)];',
      '\tconst requested = filter?.allow && translate(filter.allow);',
      '\tconst allow = selected === void 0 ? requested : requested === void 0 ? selected : selected.filter((name) => requested.includes(name));',
      '\tconst deny = [...filter?.deny ? translate(filter.deny, true, false) : [], ...definition?.disallowedTools ? translate(definition.disallowedTools, false, false) : []];',
      '\tconst exclude = filter?.exclude;',
      '\tdeny.push(...[...available].filter((name) => exclude?.includes(name)));',
      '\tif (selected !== void 0 && available.size > 0 && !allow?.some((name) => !deny.includes(name)) && mcpServers.length === 0) throw new Error("agent tools list resolved to zero available tools");',
      '\tif (clamp) {',
      '\t\tif (!available.has("bash") || deny.includes("bash") || allow && !allow.includes("bash")) throw new Error("bashCommandClamp requires an available Bash tool");',
      '\t\tdeny.push(...[...available].filter((name) => name.startsWith("mcp__") || MCP_RESOURCE_TOOL_NAMES.some((tool) => tool === name) || /^(subagent|workflow|terminal_|pwsh|exec_)/.test(harnessToolName(name))));',
      '\t}',
      '\tif (readOnly) deny.push(...[...available].filter((name) => /^(write|edit|bash|pwsh|terminal_|subagent|workflow|mcp__)/.test(harnessToolName(name))));',
      '\tif (allow !== void 0 || deny.length || exclude !== void 0) ctx.tools.restrict({',
      '\t\t...allow === void 0 ? {} : { allow },',
      '\t\t...deny.length ? { deny: [...new Set(deny)] } : {},',
      '\t\t...exclude === void 0 ? {} : { exclude }',
      '\t});',
      '\tctx.tools.guard((exec) => {',
      '\t\tconst match = (rule) => matches(rule, exec.name);',
      '\t\tif (declaredMcp(exec.name) && !acceptsAgentMcpTool(exec.name, filter, definition)) return "This tool is outside the workflow agent’s allowed tools.";',
      '\t\tif (!available.has(exec.name) && !scoped.has(exec.name) && (filter?.deny?.some(match) || filter?.allow && !filter.allow.some((rule) => allowsAgentTool(rule, exec.name)) || definition?.disallowedTools?.some(match) || !declaredMcp(exec.name) && definition?.tools && !definition.tools.some((rule) => allowsAgentTool(rule, exec.name)))) return "This tool is outside the workflow agent’s allowed tools.";',
      '\t\tif (clamp && (exec.name.startsWith("mcp__") || MCP_RESOURCE_TOOL_NAMES.some((tool) => tool === exec.name) || /^(subagent|workflow|terminal_|pwsh|exec_)/.test(harnessToolName(exec.name)))) return "This tool is unavailable while a Bash clamp is active.";',
      '\t\tif (readOnly && /^(write|edit|bash|pwsh|terminal_|subagent|workflow|mcp__)/.test(harnessToolName(exec.name))) return "This agent definition permits reading only.";',
      '\t\tif (readOnly && exec.name === "str_replace_editor") {',
      '\t\t\tconst args = exec.arguments;',
      '\t\t\tif (!args || typeof args !== "object" || !("command" in args) || args.command !== "view") return "This agent definition permits reading only.";',
      '\t\t}',
      '\t\tif (!clamp || exec.name !== "bash") return;',
      '\t\tconst args = exec.arguments;',
      '\t\treturn clamp(args && typeof args === "object" && "command" in args && typeof args.command === "string" ? args.command : "");',
      '\t});',
    ].join('\n'),
    [
      '\t\tconst matched = [...available].filter((candidate) => matches(value, candidate));',
      '\t\tif (matched.length > 0) return matched;',
      '\t\tconst name = harnessToolName(toolName);',
      '\t\tif (!available.has(name)) {',
      '\t\t\tif (mcpServers.length > 0 && MCP_RESOURCE_TOOL_NAMES.some((tool) => tool === name)) return [];',
      '\t\t\tif (strict) throw new Error(`unknown global tool "${value}"`);',
      '\t\t\tctx.logger.warn(`Agent tool selector \'${value}\' is unavailable`);',
      '\t\t\treturn [];',
      '\t\t}',
      '\t\treturn [name];',
      '\t});',
      '\tconst selected = definition?.tools === void 0 ? void 0 : [...translate(definition.tools, false), ...[...available].filter(declaredMcp)];',
      '\tconst requested = filter?.allow && translate(filter.allow);',
      '\tconst allow = selected === void 0 ? requested : requested === void 0 ? selected : selected.filter((name) => requested.includes(name));',
      '\tconst deny = [...filter?.deny ? translate(filter.deny, true, false) : [], ...definition?.disallowedTools ? translate(definition.disallowedTools, false, false) : []];',
      '\tconst exclude = filter?.exclude;',
      '\tdeny.push(...[...available].filter((name) => exclude?.includes(name)));',
      '\tif (selected !== void 0 && available.size > 0 && !allow?.some((name) => !deny.includes(name)) && mcpServers.length === 0) throw new Error("agent tools list resolved to zero available tools");',
      '\tconst shellTool = process.platform === "win32" && !available.has("bash") && available.has("pwsh") ? "pwsh" : "bash";',
      '\tif (clamp) {',
      '\t\tif (!available.has(shellTool) || deny.includes(shellTool) || allow && !allow.includes(shellTool)) throw new Error("bashCommandClamp requires an available Bash tool");',
      '\t\tdeny.push(...[...available].filter((name) => name !== shellTool && (name.startsWith("mcp__") || MCP_RESOURCE_TOOL_NAMES.some((tool) => tool === name) || /^(subagent|workflow|terminal_|pwsh|exec_)/.test(harnessToolName(name)))));',
      '\t}',
      '\tif (readOnly) deny.push(...[...available].filter((name) => /^(write|edit|bash|pwsh|terminal_|subagent|workflow|mcp__)/.test(harnessToolName(name))));',
      '\tif (allow !== void 0 || deny.length || exclude !== void 0) ctx.tools.restrict({',
      '\t\t...allow === void 0 ? {} : { allow },',
      '\t\t...deny.length ? { deny: [...new Set(deny)] } : {},',
      '\t\t...exclude === void 0 ? {} : { exclude }',
      '\t});',
      '\tctx.tools.guard((exec) => {',
      '\t\tconst match = (rule) => matches(rule, exec.name);',
      '\t\tif (declaredMcp(exec.name) && !acceptsAgentMcpTool(exec.name, filter, definition)) return "This tool is outside the workflow agent’s allowed tools.";',
      '\t\tif (!available.has(exec.name) && !scoped.has(exec.name) && (filter?.deny?.some(match) || filter?.allow && !filter.allow.some((rule) => allowsAgentTool(rule, exec.name)) || definition?.disallowedTools?.some(match) || !declaredMcp(exec.name) && definition?.tools && !definition.tools.some((rule) => allowsAgentTool(rule, exec.name)))) return "This tool is outside the workflow agent’s allowed tools.";',
      '\t\tif (clamp && exec.name !== shellTool && (exec.name.startsWith("mcp__") || MCP_RESOURCE_TOOL_NAMES.some((tool) => tool === exec.name) || /^(subagent|workflow|terminal_|pwsh|exec_)/.test(harnessToolName(exec.name)))) return "This tool is unavailable while a Bash clamp is active.";',
      '\t\tif (readOnly && /^(write|edit|bash|pwsh|terminal_|subagent|workflow|mcp__)/.test(harnessToolName(exec.name))) return "This agent definition permits reading only.";',
      '\t\tif (readOnly && exec.name === "str_replace_editor") {',
      '\t\t\tconst args = exec.arguments;',
      '\t\t\tif (!args || typeof args !== "object" || !("command" in args) || args.command !== "view") return "This agent definition permits reading only.";',
      '\t\t}',
      '\t\tif (!clamp || exec.name !== shellTool) return;',
      '\t\tconst args = exec.arguments;',
      '\t\treturn clamp(args && typeof args === "object" && "command" in args && typeof args.command === "string" ? args.command : "");',
      '\t});',
    ].join('\n'),
    'dsh-subagent-spawn-in-process:tool-policy',
  )
  next = replaceExact(
    next,
    '\tif (!fs || fs.processPathFromHostPath(cwd) !== cwd) return () => [];',
    '\tif (!fs || !__dshSamePath(fs.processPathFromHostPath(cwd), cwd)) return () => [];',
    'dsh-subagent-spawn-in-process:readAgentMcpConfigs-local',
  )
  next = replaceExact(
    next,
    [
      '\tconst local = record$1(global.projects) && record$1(global.projects[projectKey]) ? global.projects[projectKey] : {};',
      '\tconst settings = [',
      '\t\tawait read(user === void 0 ? void 0 : posix.join(user, "settings.json")),',
      '\t\tawait read(posix.join(cwd, ".claude/settings.json")),',
      '\t\tawait read(posix.join(cwd, ".claude/settings.local.json"))',
      '\t];',
      '\tconst trusted = await isAgentDirectoryTrusted(ctx, cwd, signal);',
      '\tconst matches = (value, name) => Array.isArray(value) && value.some((entry) => typeof entry === "string" && entry.replace(/[^a-zA-Z0-9_-]/g, "_") === name);',
      '\tconst approved = (name) => !settings.some((value) => matches(value.disabledMcpjsonServers, name)) && settings.some((value, index) => (index === 0 || trusted) && (value.enableAllProjectMcpServers === true || matches(value.enabledMcpjsonServers, name)));',
      '\tconst servers = (value) => record$1(value.mcpServers) ? value.mcpServers : {};',
      '\tconst project = [];',
      '\tfor (let directory = cwd; posix.dirname(directory) !== directory; directory = posix.dirname(directory)) project.push(servers(await read(posix.join(directory, ".mcp.json"))));',
    ].join('\n'),
    [
      '\tconst localEntry = record$1(global.projects) ? __dshLookupProject(global.projects, projectKey) : void 0;',
      '\tconst local = record$1(localEntry) ? localEntry : {};',
      '\tconst cwdApi = __dshPathApi(cwd);',
      '\tconst settings = [',
      '\t\tawait read(user === void 0 ? void 0 : __dshPathApi(user).join(user, "settings.json")),',
      '\t\tawait read(cwdApi.join(cwd, ".claude", "settings.json")),',
      '\t\tawait read(cwdApi.join(cwd, ".claude", "settings.local.json"))',
      '\t];',
      '\tconst trusted = await isAgentDirectoryTrusted(ctx, cwd, signal);',
      '\tconst matches = (value, name) => Array.isArray(value) && value.some((entry) => typeof entry === "string" && entry.replace(/[^a-zA-Z0-9_-]/g, "_") === name);',
      '\tconst approved = (name) => !settings.some((value) => matches(value.disabledMcpjsonServers, name)) && settings.some((value, index) => (index === 0 || trusted) && (value.enableAllProjectMcpServers === true || matches(value.enabledMcpjsonServers, name)));',
      '\tconst servers = (value) => record$1(value.mcpServers) ? value.mcpServers : {};',
      '\tconst project = [];',
      '\tfor (let directory = cwd; cwdApi.dirname(directory) !== directory; directory = cwdApi.dirname(directory)) project.push(servers(await read(cwdApi.join(directory, ".mcp.json"))));',
    ].join('\n'),
    'dsh-subagent-spawn-in-process:readAgentMcpConfigs-ancestors',
  )
  next = replaceExact(
    next,
    '\t\tif (ctx.get("fs")?.processPathFromHostPath(executionCwd) !== executionCwd) {',
    '\t\tif (!__dshSamePath(ctx.get("fs")?.processPathFromHostPath(executionCwd), executionCwd)) {',
    'dsh-subagent-spawn-in-process:resolveAgentMcpServers-local',
  )
  return { source: next, alreadyPatched: false }
}

// ---------------------------------------------------------------------------
// 5. R2:05 — @deepseek-ai/dsh-agent-instructions/lib/index.js
// ---------------------------------------------------------------------------
const MARKER_AGENT_INSTRUCTIONS = '/* @openclaude-win-patch:dsh-agent-instructions:v1 */'

function patchAgentInstructions(source) {
  if (source.includes(MARKER_AGENT_INSTRUCTIONS)) return { source, alreadyPatched: true }
  const next = replaceExact(
    source,
    [
      'function ancestorChain(root, cwd) {',
      '\tconst chain = [];',
      '\tlet current = resolve(cwd);',
      '\tconst resolvedRoot = resolve(root);',
      '\twhile (current !== resolvedRoot) {',
      '\t\tchain.push(current);',
      '\t\tconst parent = dirname(current);',
      '\t\t/* v8 ignore next -- discovery always supplies cwd or an ancestor root. */',
      '\t\tif (parent === current) break;',
      '\t\tcurrent = parent;',
      '\t}',
      '\tchain.push(resolvedRoot);',
      '\treturn chain.reverse();',
      '}',
      '/**',
      '* Find descendant directories crossed between a cwd and a touched file.',
      '* @param root - session cwd that bounds nested discovery.',
      '* @param touchedPath - absolute path or path relative to `root`.',
      '* @returns descendant directories from shallowest through the touched file\'s parent.',
      '*/',
      'function descendantDirsBetween(root, touchedPath) {',
      '\tconst resolvedRoot = resolve(root);',
      '\tconst targetDir = dirname(isAbsolute(touchedPath) ? resolve(touchedPath) : resolve(resolvedRoot, touchedPath));',
      '\tconst rel = relative(resolvedRoot, targetDir);',
      '\tif (rel.length === 0 || rel.startsWith("..") || isAbsolute(rel)) return [];',
      '\treturn ancestorChain(resolvedRoot, targetDir).slice(1);',
      '}',
    ].join('\n'),
    [
      MARKER_AGENT_INSTRUCTIONS,
      'function ancestorChain(root, cwd) {',
      '\tconst chain = [];',
      '\tlet current = resolve(cwd);',
      '\tconst resolvedRoot = resolve(root);',
      '\tconst same = (a, b) => process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;',
      '\twhile (!same(current, resolvedRoot)) {',
      '\t\tchain.push(current);',
      '\t\tconst parent = dirname(current);',
      '\t\t/* v8 ignore next -- discovery always supplies cwd or an ancestor root. */',
      '\t\tif (same(parent, current)) break;',
      '\t\tcurrent = parent;',
      '\t}',
      '\tchain.push(resolvedRoot);',
      '\treturn chain.reverse();',
      '}',
      '/**',
      '* Find descendant directories crossed between a cwd and a touched file.',
      '* @param root - session cwd that bounds nested discovery.',
      '* @param touchedPath - absolute path or path relative to `root`.',
      '* @returns descendant directories from shallowest through the touched file\'s parent.',
      '*/',
      'function descendantDirsBetween(root, touchedPath) {',
      '\tconst resolvedRoot = resolve(root);',
      '\tconst targetDir = dirname(isAbsolute(touchedPath) ? resolve(touchedPath) : resolve(resolvedRoot, touchedPath));',
      '\tconst rel = relative(resolvedRoot, targetDir);',
      '\tif (rel.length === 0 || rel === ".." || rel.startsWith("../") || rel.startsWith("..\\\\") || isAbsolute(rel)) return [];',
      '\treturn ancestorChain(resolvedRoot, resolve(resolvedRoot, rel)).slice(1);',
      '}',
    ].join('\n'),
    'dsh-agent-instructions:ancestor-chain',
  )
  return { source: next, alreadyPatched: false }
}

// ---------------------------------------------------------------------------
// 6. R2:06 — @modelcontextprotocol/client/dist/stdio.mjs
// ---------------------------------------------------------------------------
const MARKER_MCP_STDIO = '/* @openclaude-win-patch:mcp-stdio-close:v1 */'

function patchMcpStdioTransport(source) {
  if (source.includes(MARKER_MCP_STDIO)) return { source, alreadyPatched: true }
  let next = source
  next = replaceExact(
    next,
    'import spawn from "cross-spawn";',
    [
      MARKER_MCP_STDIO,
      'import spawn from "cross-spawn";',
      'import { execFile as __winExecFile } from "node:child_process";',
      'function __winKillTree(pid, timeoutMs = 3e3) {',
      '\tif (!Number.isInteger(pid) || pid <= 0) return Promise.resolve(false);',
      '\treturn new Promise((resolve) => {',
      '\t\tlet settled = false;',
      '\t\tconst finish = (ok) => {',
      '\t\t\tif (settled) return;',
      '\t\t\tsettled = true;',
      '\t\t\tclearTimeout(timer);',
      '\t\t\tresolve(ok);',
      '\t\t};',
      '\t\tconst timer = setTimeout(() => finish(false), timeoutMs);',
      '\t\ttimer.unref?.();',
      '\t\ttry {',
      '\t\t\t__winExecFile("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true }, (error) => finish(!error));',
      '\t\t} catch {',
      '\t\t\tfinish(false);',
      '\t\t}',
      '\t});',
      '}',
    ].join('\n'),
    'mcp-stdio:import',
  )
  next = replaceExact(
    next,
    [
      '\tasync _dispose() {',
      '\t\tconst proc = this._process;',
      '\t\tthis._process = void 0;',
      '\t\tif (proc && proc.exitCode === null && proc.signalCode === null) {',
      '\t\t\tconst exited = new Promise((resolve) => proc.once("exit", () => resolve()));',
      '\t\t\ttry {',
      '\t\t\t\tproc.stdin?.end();',
      '\t\t\t} catch {}',
      '\t\t\ttry {',
      '\t\t\t\tproc.kill("SIGTERM");',
      '\t\t\t} catch {}',
      '\t\t\tawait Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 1e3).unref())]);',
      '\t\t\tif (proc.exitCode === null && proc.signalCode === null) try {',
      '\t\t\t\tproc.kill("SIGKILL");',
      '\t\t\t} catch {}',
      '\t\t\tawait exited;',
      '\t\t}',
      '\t\ttry {',
      '\t\t\tproc?.stdout?.destroy();',
      '\t\t} catch {}',
      '\t\ttry {',
      '\t\t\tproc?.stdin?.destroy();',
      '\t\t} catch {}',
      '\t\ttry {',
      '\t\t\tproc?.stderr?.destroy();',
      '\t\t} catch {}',
      '\t\tthis._readBuffer.clear();',
      '\t}',
      '\tasync close() {',
      '\t\tif (this._process) {',
      '\t\t\tconst processToClose = this._process;',
      '\t\t\tthis._process = void 0;',
      '\t\t\tconst closePromise = new Promise((resolve) => {',
      '\t\t\t\tprocessToClose.once("close", () => {',
      '\t\t\t\t\tresolve();',
      '\t\t\t\t});',
      '\t\t\t});',
      '\t\t\ttry {',
      '\t\t\t\tprocessToClose.stdin?.end();',
      '\t\t\t} catch {}',
      '\t\t\tawait Promise.race([closePromise, new Promise((resolve) => setTimeout(resolve, 2e3).unref())]);',
      '\t\t\tif (processToClose.exitCode === null) {',
      '\t\t\t\ttry {',
      '\t\t\t\t\tprocessToClose.kill("SIGTERM");',
      '\t\t\t\t} catch {}',
      '\t\t\t\tawait Promise.race([closePromise, new Promise((resolve) => setTimeout(resolve, 2e3).unref())]);',
      '\t\t\t}',
      '\t\t\tif (processToClose.exitCode === null) try {',
      '\t\t\t\tprocessToClose.kill("SIGKILL");',
      '\t\t\t} catch {}',
      '\t\t}',
      '\t\tthis._readBuffer.clear();',
      '\t}',
    ].join('\n'),
    [
      '\tasync _dispose() {',
      '\t\tconst proc = this._process;',
      '\t\tthis._process = void 0;',
      '\t\tif (proc && proc.exitCode === null && proc.signalCode === null) {',
      '\t\t\tconst exited = new Promise((resolve) => proc.once("exit", () => resolve()));',
      '\t\t\ttry {',
      '\t\t\t\tproc.stdin?.end();',
      '\t\t\t} catch {}',
      '\t\t\tif (process.platform === "win32") {',
      '\t\t\t\tawait __winKillTree(proc.pid);',
      '\t\t\t\tif (proc.exitCode === null && proc.signalCode === null) try { proc.kill("SIGKILL"); } catch {}',
      '\t\t\t\tawait Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 500).unref())]);',
      '\t\t\t} else {',
      '\t\t\t\ttry {',
      '\t\t\t\t\tproc.kill("SIGTERM");',
      '\t\t\t\t} catch {}',
      '\t\t\t\tawait Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 1e3).unref())]);',
      '\t\t\t\tif (proc.exitCode === null && proc.signalCode === null) try {',
      '\t\t\t\t\tproc.kill("SIGKILL");',
      '\t\t\t\t} catch {}',
      '\t\t\t\tawait exited;',
      '\t\t\t}',
      '\t\t}',
      '\t\ttry {',
      '\t\t\tproc?.stdout?.destroy();',
      '\t\t} catch {}',
      '\t\ttry {',
      '\t\t\tproc?.stdin?.destroy();',
      '\t\t} catch {}',
      '\t\ttry {',
      '\t\t\tproc?.stderr?.destroy();',
      '\t\t} catch {}',
      '\t\tthis._readBuffer.clear();',
      '\t}',
      '\tasync close() {',
      '\t\tif (this._process) {',
      '\t\t\tconst processToClose = this._process;',
      '\t\t\tthis._process = void 0;',
      '\t\t\tlet closed = false;',
      '\t\t\tconst closePromise = new Promise((resolve) => {',
      '\t\t\t\tprocessToClose.once("close", () => {',
      '\t\t\t\t\tclosed = true;',
      '\t\t\t\t\tresolve();',
      '\t\t\t\t});',
      '\t\t\t});',
      '\t\t\ttry {',
      '\t\t\t\tprocessToClose.stdin?.end();',
      '\t\t\t} catch {}',
      '\t\t\tif (process.platform === "win32") {',
      '\t\t\t\tawait Promise.race([closePromise, new Promise((resolve) => setTimeout(resolve, 1500).unref())]);',
      '\t\t\t\tif (!closed) {',
      '\t\t\t\t\tif (Number.isInteger(processToClose.pid) && processToClose.pid > 0) await __winKillTree(processToClose.pid);',
      '\t\t\t\t\tif (processToClose.exitCode === null && processToClose.signalCode === null) try { processToClose.kill("SIGKILL"); } catch {}',
      '\t\t\t\t\ttry { processToClose.stdin?.destroy(); } catch {}',
      '\t\t\t\t\ttry { processToClose.stdout?.destroy(); } catch {}',
      '\t\t\t\t\ttry { processToClose.stderr?.destroy(); } catch {}',
      '\t\t\t\t\tawait Promise.race([closePromise, new Promise((resolve) => setTimeout(resolve, 500).unref())]);',
      '\t\t\t\t\tif (!closed) {',
      '\t\t\t\t\t\tconst cb = this.onclose;',
      '\t\t\t\t\t\tthis.onclose = void 0;',
      '\t\t\t\t\t\tcb?.();',
      '\t\t\t\t\t}',
      '\t\t\t\t}',
      '\t\t\t} else {',
      '\t\t\t\tawait Promise.race([closePromise, new Promise((resolve) => setTimeout(resolve, 2e3).unref())]);',
      '\t\t\t\tif (processToClose.exitCode === null) {',
      '\t\t\t\t\ttry {',
      '\t\t\t\t\t\tprocessToClose.kill("SIGTERM");',
      '\t\t\t\t\t} catch {}',
      '\t\t\t\t\tawait Promise.race([closePromise, new Promise((resolve) => setTimeout(resolve, 2e3).unref())]);',
      '\t\t\t\t}',
      '\t\t\t\tif (processToClose.exitCode === null) try {',
      '\t\t\t\t\tprocessToClose.kill("SIGKILL");',
      '\t\t\t\t} catch {}',
      '\t\t\t}',
      '\t\t}',
      '\t\tthis._readBuffer.clear();',
      '\t}',
    ].join('\n'),
    'mcp-stdio:close-dispose',
  )
  next = replaceExact(
    next,
    'export { DEFAULT_INHERITED_ENV_VARS, StdioClientTransport, getDefaultEnvironment };',
    `StdioClientTransport.prototype.close.${WIN_STDIO_CLOSE_PATCHED} = true;\nexport { DEFAULT_INHERITED_ENV_VARS, StdioClientTransport, getDefaultEnvironment };`,
    'mcp-stdio:export',
  )
  return { source: next, alreadyPatched: false }
}

// ---------------------------------------------------------------------------
// 7. R2:13 & R2:19 — @deepseek-ai/dsh-fs-local/lib/index.js
// ---------------------------------------------------------------------------
const MARKER_FS_LOCAL = '/* @openclaude-win-patch:dsh-fs-local:v1 */'

function patchFsLocal(source) {
  if (source.includes(MARKER_FS_LOCAL)) return { source, alreadyPatched: true }
  let next = source
  next = replaceExact(
    next,
    [
      'function errnoCode(win32Code) {',
      '\tswitch (win32Code) {',
      '\t\tcase ERROR_FILE_NOT_FOUND:',
      '\t\tcase ERROR_PATH_NOT_FOUND: return "ENOENT";',
      '\t\tcase ERROR_ACCESS_DENIED: return "EACCES";',
      '\t\tdefault: return "EIO";',
      '\t}',
      '}',
    ].join('\n'),
    [
      MARKER_FS_LOCAL,
      'function errnoCode(win32Code) {',
      '\tswitch (win32Code) {',
      '\t\tcase ERROR_FILE_NOT_FOUND:',
      '\t\tcase ERROR_PATH_NOT_FOUND: return "ENOENT";',
      '\t\tcase ERROR_ACCESS_DENIED:',
      '\t\tcase 1314: return "EACCES";',
      '\t\tcase 1:',
      '\t\tcase 50:',
      '\t\tcase 120: return "ENOTSUP";',
      '\t\tcase 32:',
      '\t\tcase 33:',
      '\t\tcase 1175:',
      '\t\tcase 1176: return "EBUSY";',
      '\t\tdefault: return "EIO";',
      '\t}',
      '}',
    ].join('\n'),
    'dsh-fs-local:errnoCode',
  )
  next = replaceExact(
    next,
    [
      'async function replaceFileWin32(replaced, replacement) {',
      '\tconst api = await win32();',
      '\tif (api.replaceFileW(toNamespacedPath(replaced), toNamespacedPath(replacement), null, 0, null, null) === 0) throw win32Error("ReplaceFileW", api.getLastError(), replaced);',
      '}',
    ].join('\n'),
    [
      'async function replaceFileWin32(replaced, replacement) {',
      '\tconst api = await win32();',
      '\tif (api.replaceFileW(toNamespacedPath(replaced), toNamespacedPath(replacement), null, 6, null, null) === 0) throw win32Error("ReplaceFileW", api.getLastError(), replaced);',
      '}',
      'const __WIN_RETRY_DELAYS_MS = [20, 50, 100, 200, 400];',
      'const __WIN_TRANSIENT_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);',
      'const __WIN_TRANSIENT_WIN32 = new Set([5, 32, 33, 1175, 1176]);',
      'const __WIN_UNSUPPORTED_DACL_CODES = new Set(["ENOTSUP", "EINVAL", "EACCES", "EPERM", "ENOENT", "ENOSYS", "EIO"]);',
      'const __WIN_UNSUPPORTED_DACL_WIN32 = new Set([1, 2, 3, 5, 50, 87, 120, 1314]);',
      'const __WIN_UNSUPPORTED_LINK_CODES = new Set(["EINVAL", "ENOTSUP", "EPERM", "EACCES", "EIO", "EXDEV", "ENOSYS"]);',
      'const __WIN_UNSUPPORTED_LINK_WIN32 = new Set([1, 50, 87, 120]);',
      'const __WIN_REPLACE_FALLBACK_CODES = new Set(["ENOENT", "ENOTSUP", "EINVAL", "EACCES", "EPERM", "EBUSY", "EIO", "ENOSYS"]);',
      'const __WIN_REPLACE_FALLBACK_WIN32 = new Set([1, 2, 3, 5, 32, 33, 50, 87, 120, 1175, 1176, 1177, 1314]);',
      'function __isWinTransientLockError(error) {',
      '\tif (!error || typeof error !== "object") return false;',
      '\tif (typeof error.win32Code === "number" && __WIN_TRANSIENT_WIN32.has(error.win32Code)) return true;',
      '\treturn typeof error.code === "string" && (__WIN_TRANSIENT_CODES.has(error.code) || error.code === "EIO");',
      '}',
      'function __isWinTolerableDaclError(error) {',
      '\tif (!error || typeof error !== "object") return false;',
      '\tif (typeof error.win32Code === "number" && __WIN_UNSUPPORTED_DACL_WIN32.has(error.win32Code)) return true;',
      '\treturn typeof error.code === "string" && __WIN_UNSUPPORTED_DACL_CODES.has(error.code);',
      '}',
      'function __isWinUnsupportedLinkError(error) {',
      '\tif (!error || typeof error !== "object" || error.code === "EEXIST") return false;',
      '\tif (typeof error.win32Code === "number" && __WIN_UNSUPPORTED_LINK_WIN32.has(error.win32Code)) return true;',
      '\treturn typeof error.code === "string" && __WIN_UNSUPPORTED_LINK_CODES.has(error.code);',
      '}',
      'function __isWinReplaceFallbackError(error) {',
      '\tif (!error || typeof error !== "object") return false;',
      '\tif (typeof error.win32Code === "number" && __WIN_REPLACE_FALLBACK_WIN32.has(error.win32Code)) return true;',
      '\treturn typeof error.code === "string" && __WIN_REPLACE_FALLBACK_CODES.has(error.code);',
      '}',
      'async function __winSleep(ms, signal) {',
      '\tif (signal?.aborted) throwIfAborted(signal, "write");',
      '\tawait new Promise((resolvePromise, rejectPromise) => {',
      '\t\tconst onAbort = () => {',
      '\t\t\tclearTimeout(timer);',
      '\t\t\trejectPromise(signal.reason);',
      '\t\t};',
      '\t\tconst timer = setTimeout(() => {',
      '\t\t\tsignal?.removeEventListener("abort", onAbort);',
      '\t\t\tresolvePromise();',
      '\t\t}, ms);',
      '\t\tif (signal) signal.addEventListener("abort", onAbort, { once: true });',
      '\t});',
      '}',
      'async function __winRetryOp(op, signal, isRetryable, delays = __WIN_RETRY_DELAYS_MS) {',
      '\tfor (let attempt = 0; ; attempt++) {',
      '\t\tthrowIfAborted(signal, "write");',
      '\t\ttry {',
      '\t\t\treturn await op();',
      '\t\t} catch (error) {',
      '\t\t\tif (attempt >= delays.length || !isRetryable(error)) throw error;',
      '\t\t\tawait __winSleep(delays[attempt], signal);',
      '\t\t}',
      '\t}',
      '}',
    ].join('\n'),
    'dsh-fs-local:replaceFileWin32',
  )
  next = replaceExact(
    next,
    [
      '\t\tif (platform === "win32" && mode !== void 0) await copyFileDacl(absolutePath, tempPath);',
      '\t\tawait handle.writeFile(content, {',
      '\t\t\tencoding: "utf8",',
      '\t\t\t...signal ? { signal } : {}',
      '\t\t});',
      '\t\tawait handle.sync();',
      '\t\tawait internals.inspectTemp?.({',
      '\t\t\tstagingDir,',
      '\t\t\ttempPath',
      '\t\t});',
      '\t\tif (mode !== void 0) await handle.chmod(mode);',
      '\t\tawait handle.close();',
      '\t\thandle = void 0;',
      '\t\tthrowIfAborted(signal, "write");',
      '\t\tif (createIfAbsent !== void 0) try {',
      '\t\t\tawait linkFile(tempPath, absolutePath);',
      '\t\t} catch (error) {',
      '\t\t\tawait throwGuardedCreateFailure(error, absolutePath, createIfAbsent.displayPath, inspectPublicationTarget);',
      '\t\t}',
      '\t\telse if (platform === "win32" && mode !== void 0) try {',
      '\t\t\tawait replaceFile(absolutePath, tempPath);',
      '\t\t} catch (error) {',
      '\t\t\tif (!isENOENT(error)) throw error;',
      '\t\t\tawait rename(tempPath, absolutePath);',
      '\t\t}',
      '\t\telse await rename(tempPath, absolutePath);',
    ].join('\n'),
    [
      '\t\tconst winRetryDelays = internals.winRetryDelays ?? __WIN_RETRY_DELAYS_MS;',
      '\t\tconst renameFile = internals.renameFile ?? rename;',
      '\t\tif (platform === "win32" && mode !== void 0) try {',
      '\t\t\tawait copyFileDacl(absolutePath, tempPath);',
      '\t\t} catch (daclError) {',
      '\t\t\tif (!__isWinTolerableDaclError(daclError)) throw daclError;',
      '\t\t}',
      '\t\tawait handle.writeFile(content, {',
      '\t\t\tencoding: "utf8",',
      '\t\t\t...signal ? { signal } : {}',
      '\t\t});',
      '\t\tawait handle.sync();',
      '\t\tawait internals.inspectTemp?.({',
      '\t\t\tstagingDir,',
      '\t\t\ttempPath',
      '\t\t});',
      '\t\tif (mode !== void 0) await handle.chmod(mode);',
      '\t\tawait handle.close();',
      '\t\thandle = void 0;',
      '\t\tthrowIfAborted(signal, "write");',
      '\t\tif (createIfAbsent !== void 0) try {',
      '\t\t\tawait linkFile(tempPath, absolutePath);',
      '\t\t} catch (error) {',
      '\t\t\tif (platform === "win32" && __isWinUnsupportedLinkError(error)) {',
      '\t\t\t\tlet directHandle;',
      '\t\t\t\tlet createdDirect = false;',
      '\t\t\t\ttry {',
      '\t\t\t\t\tdirectHandle = await open(absolutePath, "wx");',
      '\t\t\t\t\tcreatedDirect = true;',
      '\t\t\t\t\tawait directHandle.writeFile(content, {',
      '\t\t\t\t\t\tencoding: "utf8",',
      '\t\t\t\t\t\t...signal ? { signal } : {}',
      '\t\t\t\t\t});',
      '\t\t\t\t\tawait directHandle.sync();',
      '\t\t\t\t\tawait directHandle.close();',
      '\t\t\t\t\tdirectHandle = void 0;',
      '\t\t\t\t} catch (directError) {',
      '\t\t\t\t\tif (directHandle) try { await directHandle.close(); } catch {}',
      '\t\t\t\t\tif (createdDirect) try { await rm(absolutePath, { force: true }); } catch {}',
      '\t\t\t\t\tawait throwGuardedCreateFailure(directError, absolutePath, createIfAbsent.displayPath, inspectPublicationTarget);',
      '\t\t\t\t}',
      '\t\t\t} else {',
      '\t\t\t\tawait throwGuardedCreateFailure(error, absolutePath, createIfAbsent.displayPath, inspectPublicationTarget);',
      '\t\t\t}',
      '\t\t}',
      '\t\telse if (platform === "win32" && mode !== void 0) try {',
      '\t\t\tawait __winRetryOp(() => replaceFile(absolutePath, tempPath), signal, __isWinTransientLockError, winRetryDelays);',
      '\t\t} catch (error) {',
      '\t\t\tif (!__isWinReplaceFallbackError(error)) throw error;',
      '\t\t\tawait __winRetryOp(() => renameFile(tempPath, absolutePath), signal, (e) => typeof e?.code === "string" && __WIN_TRANSIENT_CODES.has(e.code), winRetryDelays);',
      '\t\t}',
      '\t\telse if (platform === "win32") await __winRetryOp(() => renameFile(tempPath, absolutePath), signal, (e) => typeof e?.code === "string" && __WIN_TRANSIENT_CODES.has(e.code), winRetryDelays);',
      '\t\telse await renameFile(tempPath, absolutePath);',
    ].join('\n'),
    'dsh-fs-local:writeFileAtomic',
  )
  return { source: next, alreadyPatched: false }
}

// ---------------------------------------------------------------------------
// 8. R3:07 — @deepseek-ai/dsh-app-boot/lib/index.js & lib/worker/profile-resolution-bootstrap.js
// ---------------------------------------------------------------------------
const MARKER_APP_BOOT = '/* @openclaude-win-patch:dsh-app-boot:v1 */'

function patchAppBoot(source) {
  if (source.includes(MARKER_APP_BOOT)) return { source, alreadyPatched: true }
  let next = source
  next = replaceExact(
    next,
    [
      'function prefixes(path) {',
      '\tconst configured = resolve(path) + sep;',
      '\tconst canonical = canonicalPath(path) + sep;',
      '\treturn canonical === configured ? [configured] : [configured, canonical];',
      '}',
    ].join('\n'),
    [
      MARKER_APP_BOOT,
      'function __dshWinNorm(value) {',
      '\tif (typeof value !== "string") return "";',
      '\treturn value.replace(/^[\\\\/]{2}\\?[\\\\/]UNC[\\\\/]/i, "\\\\\\\\").replace(/^[\\\\/]{2}\\?[\\\\/]([a-z]:)/i, "$1").replaceAll("/", "\\\\");',
      '}',
      'function __dshWinFold(value) {',
      '\treturn __dshWinNorm(value).toLowerCase();',
      '}',
      'function __dshWinCanonical(value) {',
      '\ttry {',
      '\t\treturn realpathSync.native(value);',
      '\t} catch {',
      '\t\treturn canonicalPath(value);',
      '\t}',
      '}',
      'function __dshWinStartsWith(value, prefix) {',
      '\tif (value.startsWith(prefix)) return true;',
      '\tif (process.platform !== "win32") return false;',
      '\tconst foldedPrefix = __dshWinFold(prefix);',
      '\tif (__dshWinFold(value).startsWith(foldedPrefix)) return true;',
      '\treturn __dshWinFold(__dshWinCanonical(value)).startsWith(foldedPrefix);',
      '}',
      'function prefixes(path) {',
      '\tconst configured = resolve(path) + sep;',
      '\tconst canonical = canonicalPath(path) + sep;',
      '\tif (process.platform !== "win32") return canonical === configured ? [configured] : [configured, canonical];',
      '\tconst nativeCanonical = __dshWinCanonical(path) + sep;',
      '\treturn [...new Set([configured, canonical, nativeCanonical])];',
      '}',
    ].join('\n'),
    'dsh-app-boot:prefixes',
  )
  next = replaceExact(
    next,
    [
      'function findInterceptionLayer(path, resolution) {',
      '\tconst treeRoot = resolution.profilePaths.find((prefix) => path.startsWith(prefix));',
      '\tconst activeProfile = resolution.profile.find((prefix) => path.startsWith(prefix));',
      '\tconst dir = treeRoot !== void 0 ? profileChild(path, treeRoot) : activeProfile?.slice(0, -1);',
      '\tif (dir !== void 0) return computeProfileLayer(dir, activeProfile !== void 0);',
      '\tif (!startsWithin(path, resolution.linkedPaths)) return void 0;',
      '\tif (startsWithin(path, resolution.installationPaths)) return void 0;',
      '\treturn { kind: "linked" };',
      '}',
    ].join('\n'),
    [
      'function findInterceptionLayer(path, resolution) {',
      '\tconst treeRoot = resolution.profilePaths.find((prefix) => __dshWinStartsWith(path, prefix));',
      '\tconst activeProfile = resolution.profile.find((prefix) => __dshWinStartsWith(path, prefix));',
      '\tconst rawPath = process.platform === "win32" && treeRoot !== void 0 && !__dshWinFold(path).startsWith(__dshWinFold(treeRoot)) ? __dshWinCanonical(path) : path;',
      '\tconst effectivePath = process.platform === "win32" ? __dshWinNorm(rawPath) : rawPath;',
      '\tconst effectiveRoot = process.platform === "win32" && treeRoot !== void 0 ? __dshWinNorm(treeRoot) : treeRoot;',
      '\tconst effectiveActive = process.platform === "win32" && activeProfile !== void 0 ? __dshWinNorm(activeProfile) : activeProfile;',
      '\tconst dir = effectiveRoot !== void 0 ? profileChild(effectivePath, effectiveRoot) : effectiveActive?.slice(0, -1);',
      '\tif (dir !== void 0) return computeProfileLayer(dir, activeProfile !== void 0);',
      '\tif (!startsWithin(path, resolution.linkedPaths)) return void 0;',
      '\tif (startsWithin(path, resolution.installationPaths)) return void 0;',
      '\treturn { kind: "linked" };',
      '}',
    ].join('\n'),
    'dsh-app-boot:findInterceptionLayer',
  )
  next = replaceExact(
    next,
    [
      'function startsWithin(path, roots) {',
      '\tfor (const root of roots) if (path.startsWith(root)) return true;',
      '\treturn false;',
      '}',
    ].join('\n'),
    [
      'function startsWithin(path, roots) {',
      '\tfor (const root of roots) if (__dshWinStartsWith(path, root)) return true;',
      '\treturn false;',
      '}',
    ].join('\n'),
    'dsh-app-boot:startsWithin',
  )
  next = replaceExact(
    next,
    [
      'function sameResolution(left, right) {',
      '\tif (left === right) return true;',
      '\treturn canonicalPath(left) === canonicalPath(right);',
      '}',
    ].join('\n'),
    [
      'function sameResolution(left, right) {',
      '\tif (left === right) return true;',
      '\tif (process.platform === "win32") return __dshWinFold(__dshWinCanonical(left)) === __dshWinFold(__dshWinCanonical(right));',
      '\treturn canonicalPath(left) === canonicalPath(right);',
      '}',
    ].join('\n'),
    'dsh-app-boot:sameResolution',
  )
  next = replaceExact(
    next,
    '\t\t\tif (!searchPath.startsWith(layer.localPrefix)) break;',
    '\t\t\tif (!__dshWinStartsWith(searchPath, layer.localPrefix)) break;',
    'dsh-app-boot:routeScoped',
  )
  // Present in lib/index.js (absent in worker/profile-resolution-bootstrap.js):
  next = replaceOptional(
    next,
    '\t\tif (excludedTrees.some((prefix) => realPath + sep === prefix || realPath.startsWith(prefix)) || !statSync(realPath).isDirectory()) continue;',
    '\t\tif (excludedTrees.some((prefix) => __dshWinStartsWith(realPath + sep, prefix)) || !statSync(realPath).isDirectory()) continue;',
  )
  next = replaceOptional(
    next,
    '\t\tif (typeof entry.name === "string" && (isAbsolute(entry.name) || entry.name.startsWith("./") || entry.name.startsWith("../"))) entry.name = pathToFileURL(resolve(base, entry.name)).href;',
    '\t\tif (typeof entry.name === "string" && (isAbsolute(entry.name) || entry.name.startsWith("./") || entry.name.startsWith("../") || process.platform === "win32" && /^\\.{1,2}[\\\\/]/.test(entry.name))) entry.name = pathToFileURL(resolve(base, entry.name)).href;',
  )
  return { source: next, alreadyPatched: false }
}

// ---------------------------------------------------------------------------
// 9. R3:08 — @deepseek-ai/dsh-http-proxy, dsh-subprocess, dsh-subprocess-local, dsh-win32-process
// ---------------------------------------------------------------------------
const MARKER_HTTP_PROXY = '/* @openclaude-win-patch:dsh-http-proxy:v1 */'

function patchHttpProxy(source) {
  if (source.includes(MARKER_HTTP_PROXY)) return { source, alreadyPatched: true }
  const next = replaceExact(
    source,
    [
      'function proxyEnvironmentForChild() {',
      '\tconst policy = active;',
      '\tconst inherited = inheritedProxyEnv;',
      '\tif (policy === void 0 || policy.source === "none" || inherited === void 0) return {};',
      '\tconst overlay = { NODE_USE_ENV_PROXY: "1" };',
      '\tfor (const [field, names] of Object.entries(POLICY_ENV_NAMES)) {',
      '\t\tconst resolved = policy[field];',
      '\t\tconst named = field !== "noProxy" && names.some((name) => inherited[name] !== void 0);',
      '\t\tfor (const name of names) overlay[name] = named ? inherited[name] : resolved;',
      '\t}',
      '\tif ([...POLICY_ENV_NAMES.httpProxy, ...POLICY_ENV_NAMES.httpsProxy].some((name) => overlay[name] !== void 0 && !isSupportedProxyUrl(overlay[name]))) delete overlay.NODE_USE_ENV_PROXY;',
      '\treturn overlay;',
      '}',
    ].join('\n'),
    [
      MARKER_HTTP_PROXY,
      'function proxyEnvironmentForChild() {',
      '\tconst policy = active;',
      '\tconst inherited = inheritedProxyEnv;',
      '\tif (policy === void 0 || policy.source === "none" || inherited === void 0) return {};',
      '\tconst overlay = { NODE_USE_ENV_PROXY: "1" };',
      '\tfor (const [field, names] of Object.entries(POLICY_ENV_NAMES)) {',
      '\t\tconst resolved = policy[field];',
      '\t\tconst named = field !== "noProxy" && names.some((name) => inherited[name] !== void 0);',
      '\t\tif (process.platform === "win32") {',
      '\t\t\tconst canonical = names[names.length - 1];',
      '\t\t\tconst inheritedValue = names.map((name) => inherited[name]).find((value) => value !== void 0);',
      '\t\t\toverlay[canonical] = named ? inheritedValue : resolved;',
      '\t\t} else {',
      '\t\t\tfor (const name of names) overlay[name] = named ? inherited[name] : resolved;',
      '\t\t}',
      '\t}',
      '\tif ([...POLICY_ENV_NAMES.httpProxy, ...POLICY_ENV_NAMES.httpsProxy].some((name) => overlay[name] !== void 0 && !isSupportedProxyUrl(overlay[name]))) delete overlay.NODE_USE_ENV_PROXY;',
      '\treturn overlay;',
      '}',
    ].join('\n'),
    'dsh-http-proxy:proxyEnvironmentForChild',
  )
  return { source: next, alreadyPatched: false }
}

const MARKER_SUBPROCESS = '/* @openclaude-win-patch:dsh-subprocess:v1 */'

function patchSubprocess(source) {
  if (source.includes(MARKER_SUBPROCESS)) return { source, alreadyPatched: true }
  const next = replaceExact(
    source,
    [
      'function scrubbedParentEnv() {',
      '\tconst env = {};',
      '\tfor (const [key, value] of Object.entries(process.env)) if (value !== void 0 && !SENSITIVE_ENV_PATTERN.test(key) && !key.toUpperCase().startsWith("DSH_")) env[key] = value;',
      '\tfor (const [name, value] of Object.entries(proxyEnvironmentForChild())) if (value === void 0) Reflect.deleteProperty(env, name);',
      '\telse env[name] = value;',
      '\treturn env;',
      '}',
    ].join('\n'),
    [
      MARKER_SUBPROCESS,
      'function scrubbedParentEnv() {',
      '\tconst env = {};',
      '\tif (process.platform === "win32") {',
      '\t\tconst byUpper = /* @__PURE__ */ new Map();',
      '\t\tconst applyKey = (k, v) => {',
      '\t\t\tconst u = k.toUpperCase();',
      '\t\t\tconst prev = byUpper.get(u);',
      '\t\t\tif (prev !== void 0) Reflect.deleteProperty(env, prev);',
      '\t\t\tif (v === void 0) byUpper.delete(u);',
      '\t\t\telse {',
      '\t\t\t\tbyUpper.set(u, k);',
      '\t\t\t\tenv[k] = v;',
      '\t\t\t}',
      '\t\t};',
      '\t\tfor (const [key, value] of Object.entries(process.env)) if (value !== void 0 && !SENSITIVE_ENV_PATTERN.test(key) && !key.toUpperCase().startsWith("DSH_")) applyKey(key, value);',
      '\t\tfor (const [name, value] of Object.entries(proxyEnvironmentForChild())) applyKey(name, value);',
      '\t\treturn env;',
      '\t}',
      '\tfor (const [key, value] of Object.entries(process.env)) if (value !== void 0 && !SENSITIVE_ENV_PATTERN.test(key) && !key.toUpperCase().startsWith("DSH_")) env[key] = value;',
      '\tfor (const [name, value] of Object.entries(proxyEnvironmentForChild())) if (value === void 0) Reflect.deleteProperty(env, name);',
      '\telse env[name] = value;',
      '\treturn env;',
      '}',
    ].join('\n'),
    'dsh-subprocess:scrubbedParentEnv',
  )
  return { source: next, alreadyPatched: false }
}

const MARKER_SUBPROCESS_LOCAL_ENV = '/* @openclaude-win-patch:dsh-subprocess-local-env:v1 */'

function patchSubprocessLocalEnv(source) {
  if (source.includes(MARKER_SUBPROCESS_LOCAL_ENV)) return { source, alreadyPatched: true }
  const next = replaceExact(
    source,
    [
      'function childEnv(extra) {',
      '\tconst env = scrubbedParentEnv();',
      '\tif (process.platform !== "win32") return {',
      '\t\t...env,',
      '\t\t...extra',
      '\t};',
      '\tlet entries = Object.entries(env);',
      '\tfor (const [key, value] of Object.entries(extra ?? {})) {',
      '\t\tconst normalized = key.toUpperCase();',
      '\t\tentries = entries.filter(([inherited]) => inherited.toUpperCase() !== normalized);',
      '\t\tentries.push([key, value]);',
      '\t}',
      '\treturn Object.fromEntries(entries);',
      '}',
    ].join('\n'),
    [
      MARKER_SUBPROCESS_LOCAL_ENV,
      'function childEnv(extra) {',
      '\tconst env = scrubbedParentEnv();',
      '\tif (process.platform !== "win32") return {',
      '\t\t...env,',
      '\t\t...extra',
      '\t};',
      '\tconst deduped = /* @__PURE__ */ new Map();',
      '\tfor (const [key, value] of Object.entries(env)) deduped.set(key.toUpperCase(), [key, value]);',
      '\tfor (const [key, value] of Object.entries(extra ?? {})) deduped.set(key.toUpperCase(), [key, value]);',
      '\treturn Object.fromEntries(deduped.values());',
      '}',
    ].join('\n'),
    'dsh-subprocess-local:childEnv',
  )
  return { source: next, alreadyPatched: false }
}

const MARKER_WIN32_PROCESS = '/* @openclaude-win-patch:dsh-win32-process:v1 */'

function patchWin32Process(source) {
  if (source.includes(MARKER_WIN32_PROCESS)) return { source, alreadyPatched: true }
  const next = replaceExact(
    source,
    [
      'function encodeWindowsEnvironment(env) {',
      '\tconst strings = Object.entries(env).sort(compareWindowsEnvironmentKeys).map(([key, value]) => `${key}=${value}`);',
      '\treturn Buffer.from(`${strings.join("\\0")}\\0\\0`, "utf16le");',
      '}',
    ].join('\n'),
    [
      MARKER_WIN32_PROCESS,
      'function encodeWindowsEnvironment(env) {',
      '\tconst deduped = /* @__PURE__ */ new Map();',
      '\tfor (const [key, value] of Object.entries(env)) {',
      '\t\tif (value === void 0) deduped.delete(key.toUpperCase());',
      '\t\telse deduped.set(key.toUpperCase(), [key, value]);',
      '\t}',
      '\tconst strings = [...deduped.values()].sort(compareWindowsEnvironmentKeys).map(([key, value]) => `${key}=${value}`);',
      '\treturn Buffer.from(`${strings.join("\\0")}\\0\\0`, "utf16le");',
      '}',
    ].join('\n'),
    'dsh-win32-process:encodeWindowsEnvironment',
  )
  return { source: next, alreadyPatched: false }
}

// ---------------------------------------------------------------------------
// Patch registry & source-transform dispatcher
// ---------------------------------------------------------------------------
export const DSH_WIN_PATCH_TARGETS = Object.freeze([
  {
    id: 'dsh-pwsh-local',
    uids: ['R2:02', 'R2:18'],
    relPath: '@deepseek-ai/dsh-pwsh-local/lib/index.js',
    match: (p) => p.endsWith('/@deepseek-ai/dsh-pwsh-local/lib/index.js'),
    apply: patchPwshLocal,
  },
  {
    id: 'dsh-subprocess-local-runner',
    uids: ['R2:18'],
    relPath: '@deepseek-ai/dsh-subprocess-local/lib/runner.js',
    match: (p) => p.endsWith('/@deepseek-ai/dsh-subprocess-local/lib/runner.js'),
    apply: patchSubprocessRunner,
  },
  {
    id: 'dsh-claude-code-config',
    uids: ['R1:D3-11', 'R2:16', 'R2:32'],
    relPath: '@deepseek-ai/dsh-claude-code-config/lib/index.js',
    match: (p) => p.endsWith('/@deepseek-ai/dsh-claude-code-config/lib/index.js'),
    apply: patchClaudeCodeConfig,
  },
  {
    id: 'dsh-subagent-spawn-in-process',
    uids: ['R2:03', 'R2:04'],
    relPath: '@deepseek-ai/dsh-subagent-spawn-in-process/lib/index.js',
    match: (p) => p.endsWith('/@deepseek-ai/dsh-subagent-spawn-in-process/lib/index.js'),
    apply: patchSubagentSpawnInProcess,
  },
  {
    id: 'dsh-agent-instructions',
    uids: ['R2:05'],
    relPath: '@deepseek-ai/dsh-agent-instructions/lib/index.js',
    match: (p) => p.endsWith('/@deepseek-ai/dsh-agent-instructions/lib/index.js'),
    apply: patchAgentInstructions,
  },
  {
    id: 'mcp-stdio-close',
    uids: ['R2:06'],
    relPath: '@modelcontextprotocol/client/dist/stdio.mjs',
    match: (p) => p.endsWith('/@modelcontextprotocol/client/dist/stdio.mjs'),
    apply: patchMcpStdioTransport,
  },
  {
    id: 'dsh-fs-local',
    uids: ['R2:13', 'R2:19'],
    relPath: '@deepseek-ai/dsh-fs-local/lib/index.js',
    match: (p) => p.endsWith('/@deepseek-ai/dsh-fs-local/lib/index.js'),
    apply: patchFsLocal,
  },
  {
    id: 'dsh-app-boot',
    uids: ['R3:07'],
    relPath: '@deepseek-ai/dsh-app-boot/lib/index.js',
    match: (p) => p.endsWith('/@deepseek-ai/dsh-app-boot/lib/index.js'),
    apply: patchAppBoot,
  },
  {
    id: 'dsh-app-boot-worker',
    uids: ['R3:07'],
    relPath: '@deepseek-ai/dsh-app-boot/lib/worker/profile-resolution-bootstrap.js',
    match: (p) => p.endsWith('/@deepseek-ai/dsh-app-boot/lib/worker/profile-resolution-bootstrap.js'),
    apply: patchAppBoot,
  },
  {
    id: 'dsh-http-proxy',
    uids: ['R3:08'],
    relPath: '@deepseek-ai/dsh-http-proxy/lib/index.js',
    match: (p) => p.endsWith('/@deepseek-ai/dsh-http-proxy/lib/index.js'),
    apply: patchHttpProxy,
  },
  {
    id: 'dsh-subprocess',
    uids: ['R3:08'],
    relPath: '@deepseek-ai/dsh-subprocess/lib/index.js',
    match: (p) => p.endsWith('/@deepseek-ai/dsh-subprocess/lib/index.js'),
    apply: patchSubprocess,
  },
  {
    id: 'dsh-subprocess-local-env',
    uids: ['R3:08'],
    relDir: '@deepseek-ai/dsh-subprocess-local/lib',
    filePattern: /^runner-launch-[^/]+\.js$/,
    match: (p) => /\/@deepseek-ai\/dsh-subprocess-local\/lib\/runner-launch-[^/]+\.js$/.test(p),
    apply: patchSubprocessLocalEnv,
  },
  {
    id: 'dsh-win32-process',
    uids: ['R3:08'],
    relPath: '@deepseek-ai/dsh-win32-process/lib/index.js',
    match: (p) => p.endsWith('/@deepseek-ai/dsh-win32-process/lib/index.js'),
    apply: patchWin32Process,
  },
])

/**
 * Pure source transform for a single vendored module path/URL.
 * @returns {{ patched: boolean, alreadyPatched?: boolean, id: string | null, source: string }}
 */
export function transformDshModuleSource(filePathOrUrl, source) {
  if (typeof source !== 'string') return { patched: false, id: null, source }
  const normalized = normalizeMatchPath(filePathOrUrl)
  if (!normalized) return { patched: false, id: null, source }
  for (const target of DSH_WIN_PATCH_TARGETS) {
    if (!target.match(normalized)) continue
    const result = target.apply(source)
    return {
      patched: !result.alreadyPatched && result.source !== source,
      alreadyPatched: Boolean(result.alreadyPatched),
      id: target.id,
      source: result.source,
    }
  }
  return { patched: false, id: null, source }
}

let installedModuleHook = null

/**
 * Install synchronous Node `module.registerHooks({ load })` transforms for vendored `@deepseek-ai/dsh-*` and
 * `@modelcontextprotocol/client` modules on Windows. Must be invoked BEFORE those modules are imported.
 * Strict NO-OP on macOS / Linux (`platform !== 'win32'`).
 */
export function installWinDshModuleHooks({
  platform = process.platform,
  register = nodeModule.registerHooks,
  warn = (msg) => process.stderr.write(`${msg}\n`),
} = {}) {
  if (platform !== 'win32' || typeof register !== 'function') {
    return { installed: false, deregister() {} }
  }
  const usingDefault = register === nodeModule.registerHooks
  if (usingDefault && installedModuleHook) return installedModuleHook

  const warned = new Set()
  const handle = register({
    load(url, context, nextLoad) {
      const result = nextLoad(url, context)
      if (typeof url !== 'string' || !url.startsWith('file:')) return result
      if (!/\/(?:@|%40)(?:deepseek-ai|modelcontextprotocol)\//i.test(url)) return result
      if (result?.source == null) return result
      const text = typeof result.source === 'string'
        ? result.source
        : Buffer.from(result.source).toString('utf8')
      try {
        const transformed = transformDshModuleSource(url, text)
        if (!transformed.patched) return result
        return { ...result, source: transformed.source }
      } catch (error) {
        if (!warned.has(url)) {
          warned.add(url)
          warn(`code-desktop-core: win-dsh-patches skipped ${url}: ${error?.message || error}`)
        }
        return result
      }
    },
  })

  const wrapped = {
    installed: true,
    deregister() {
      if (usingDefault && installedModuleHook === wrapped) installedModuleHook = null
      try { handle?.deregister?.() } catch {}
    },
  }
  if (usingDefault) installedModuleHook = wrapped
  return wrapped
}

/**
 * Idempotently patch all target vendored files inside a staged Windows `resources/harness/node_modules` directory.
 * Intended for `app/scripts/package-win.mjs` (never run directly on a shared symlinked checkout `node_modules`).
 */
export function patchStagedHarnessNodeModules(nodeModulesDir, { fsModule = fs } = {}) {
  const summary = { patched: [], alreadyPatched: [], missing: [], errors: [] }
  if (typeof nodeModulesDir !== 'string' || !nodeModulesDir || !fsModule.existsSync(nodeModulesDir)) {
    return summary
  }
  const filesToPatch = []
  for (const target of DSH_WIN_PATCH_TARGETS) {
    if (target.relPath) {
      const fullPath = join(nodeModulesDir, target.relPath)
      if (!fsModule.existsSync(fullPath)) {
        summary.missing.push(target.relPath)
        continue
      }
      filesToPatch.push({ rel: target.relPath, fullPath, target })
    } else if (target.relDir && target.filePattern) {
      const dirPath = join(nodeModulesDir, target.relDir)
      if (!fsModule.existsSync(dirPath)) {
        summary.missing.push(`${target.relDir}/*`)
        continue
      }
      const matches = fsModule.readdirSync(dirPath).filter((entry) => target.filePattern.test(entry)).sort()
      if (matches.length === 0) {
        summary.missing.push(`${target.relDir}/${target.filePattern}`)
        continue
      }
      for (const name of matches) {
        filesToPatch.push({
          rel: `${target.relDir}/${name}`,
          fullPath: join(dirPath, name),
          target,
        })
      }
    }
  }
  for (const { rel, fullPath, target } of filesToPatch) {
    try {
      const original = fsModule.readFileSync(fullPath, 'utf8')
      const result = target.apply(original)
      if (result.alreadyPatched || result.source === original) {
        summary.alreadyPatched.push(rel)
      } else {
        fsModule.writeFileSync(fullPath, result.source, 'utf8')
        summary.patched.push(rel)
      }
    } catch (error) {
      summary.errors.push({ file: rel, error: String(error?.message || error) })
    }
  }
  return summary
}

// ---------------------------------------------------------------------------
// Runtime helpers & fallbacks (for StdioClientTransport & PwshLocalExecutor)
// ---------------------------------------------------------------------------

/** Terminate a Windows process tree via `taskkill /pid <pid> /T /F` with bounded timeout. */
export function killTreeWinAsync(pid, { execFileImpl = execFile, timeoutMs = 3000 } = {}) {
  if (!Number.isInteger(pid) || pid <= 0) return Promise.resolve(false)
  return new Promise((resolve) => {
    let settled = false
    const finish = (ok) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(ok)
    }
    const timer = setTimeout(() => finish(false), timeoutMs)
    timer.unref?.()
    try {
      execFileImpl('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true }, (error) => {
        finish(!error)
      })
    } catch {
      finish(false)
    }
  })
}

/**
 * Runtime fallback wrapper for `StdioClientTransport.prototype.close` / `_dispose` on Windows (R2:06).
 * No-op on non-Windows hosts or when `stdio.mjs` was already source-patched.
 */
export function wrapMcpStdioTransportClose(
  TransportClass,
  {
    platform = process.platform,
    execFileImpl = execFile,
    gracefulWaitMs = 1500,
    closeWaitMs = 500,
    taskkillTimeoutMs = 3000,
  } = {},
) {
  const proto = TransportClass?.prototype
  if (platform !== 'win32' || !proto || typeof proto.close !== 'function') return () => {}
  if (proto.close[WIN_STDIO_CLOSE_PATCHED]) return () => {}

  const origClose = proto.close
  const hadOwnClose = Object.hasOwn(proto, 'close')
  const origDispose = proto._dispose
  const hadOwnDispose = Object.hasOwn(proto, '_dispose')

  const patchedClose = async function () {
    if (this._process) {
      const processToClose = this._process
      this._process = void 0
      let closed = false
      const closePromise = new Promise((resolve) => {
        processToClose.once('close', () => {
          closed = true
          resolve()
        })
      })
      try { processToClose.stdin?.end() } catch {}
      await Promise.race([closePromise, new Promise((resolve) => setTimeout(resolve, gracefulWaitMs).unref?.())])
      if (!closed) {
        if (Number.isInteger(processToClose.pid) && processToClose.pid > 0) {
          await killTreeWinAsync(processToClose.pid, { execFileImpl, timeoutMs: taskkillTimeoutMs })
        }
        if (processToClose.exitCode === null && processToClose.signalCode === null) {
          try { processToClose.kill('SIGKILL') } catch {}
        }
        try { processToClose.stdin?.destroy() } catch {}
        try { processToClose.stdout?.destroy() } catch {}
        try { processToClose.stderr?.destroy() } catch {}
        await Promise.race([closePromise, new Promise((resolve) => setTimeout(resolve, closeWaitMs).unref?.())])
        if (!closed) {
          const cb = this.onclose
          this.onclose = void 0
          cb?.()
        }
      }
    }
    this._readBuffer?.clear?.()
  }
  patchedClose[WIN_STDIO_CLOSE_PATCHED] = true
  proto.close = patchedClose

  if (typeof origDispose === 'function') {
    proto._dispose = async function () {
      const proc = this._process
      this._process = void 0
      if (proc && proc.exitCode === null && proc.signalCode === null) {
        const exited = new Promise((resolve) => proc.once('exit', () => resolve()))
        try { proc.stdin?.end() } catch {}
        await killTreeWinAsync(proc.pid, { execFileImpl, timeoutMs: taskkillTimeoutMs })
        if (proc.exitCode === null && proc.signalCode === null) {
          try { proc.kill('SIGKILL') } catch {}
        }
        await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, closeWaitMs).unref?.())])
      }
      try { proc?.stdout?.destroy() } catch {}
      try { proc?.stdin?.destroy() } catch {}
      try { proc?.stderr?.destroy() } catch {}
      this._readBuffer?.clear?.()
    }
  }

  let undone = false
  return () => {
    if (undone) return
    undone = true
    if (hadOwnClose) proto.close = origClose
    else delete proto.close
    if (typeof origDispose === 'function') {
      if (hadOwnDispose) proto._dispose = origDispose
      else delete proto._dispose
    }
  }
}

function estimateWin32CmdLineLength(argv) {
  let total = 0
  for (let idx = 0; idx < argv.length; idx++) {
    const arg = String(argv[idx])
    if (idx > 0) total += 1
    if (arg.length > 0 && !/[\s"]/.test(arg)) {
      total += arg.length
      continue
    }
    let len = 2
    for (let i = 0; i < arg.length; i++) {
      let bs = 0
      while (i < arg.length && arg.charAt(i) === '\\') { bs++; i++ }
      if (i === arg.length) len += bs * 2
      else if (arg.charAt(i) === '"') len += bs * 2 + 2
      else len += bs + 1
    }
    total += len
  }
  return total
}

/**
 * Runtime fallback wrapper for a `PwshLocalExecutor` / `SandboxPwshExecutor` instance on Windows (R2:02 & R2:18).
 * No-op on non-Windows hosts or when `dsh-pwsh-local` was already source-patched.
 */
export function wrapPwshExecutorForWindows(
  executor,
  {
    platform = process.platform,
    maxCmdLineChars = WIN_MAX_CMDLINE_CHARS,
    tempDir = tmpdir(),
    fsModule = fs,
  } = {},
) {
  if (platform !== 'win32' || !executor || typeof executor.argv !== 'function') return () => {}
  if (executor.argv[WIN_PWSH_PATCHED]) return () => {}

  const origArgv = executor.argv
  const hadOwnArgv = Object.hasOwn(executor, 'argv')
  const origExecuteArgv = executor.executeArgv
  const hadOwnExecuteArgv = Object.hasOwn(executor, 'executeArgv')
  const specTempScripts = new WeakMap()

  const cleanupSpec = (spec) => {
    if (!spec || typeof spec !== 'object') return
    const files = specTempScripts.get(spec)
    if (!files) return
    specTempScripts.delete(spec)
    for (const file of files) {
      try { fsModule.rmSync(file, { force: true }) } catch {}
    }
  }

  const wrappedArgv = function (spec) {
    const wrapped = `${WIN_PWSH_ENCODING_PREAMBLE}${spec.command}${WIN_PWSH_EXIT_EPILOGUE}`
    const inlineArgv = [
      this.pwshPath,
      '-NoLogo',
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      wrapped,
    ]
    if (estimateWin32CmdLineLength(inlineArgv) <= maxCmdLineChars) return inlineArgv
    const scriptPath = join(tempDir, `dsh-pwsh-${process.pid}-${randomUUID()}.ps1`)
    fsModule.writeFileSync(scriptPath, `\uFEFF${wrapped}`, { encoding: 'utf8', mode: 0o600 })
    if (spec && typeof spec === 'object') {
      const list = specTempScripts.get(spec) ?? []
      list.push(scriptPath)
      specTempScripts.set(spec, list)
    }
    return [
      this.pwshPath,
      '-NoLogo',
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      scriptPath,
    ]
  }
  wrappedArgv[WIN_PWSH_PATCHED] = true
  executor.argv = wrappedArgv

  if (typeof origExecuteArgv === 'function') {
    executor.executeArgv = async function (spec, ...rest) {
      try {
        const proc = await origExecuteArgv.call(this, spec, ...rest)
        if (proc?.done && typeof proc.done.finally === 'function') {
          proc.done.finally(() => cleanupSpec(spec))
        } else {
          cleanupSpec(spec)
        }
        return proc
      } catch (error) {
        cleanupSpec(spec)
        throw error
      }
    }
  }

  let undone = false
  return () => {
    if (undone) return
    undone = true
    if (hadOwnArgv) executor.argv = origArgv
    else delete executor.argv
    if (typeof origExecuteArgv === 'function') {
      if (hadOwnExecuteArgv) executor.executeArgv = origExecuteArgv
      else delete executor.executeArgv
    }
  }
}

/**
 * Install defensive Windows runtime patches on a Cordis context (called from `codex-app-server/src/index.js`).
 * Strict NO-OP on macOS / Linux (`platform !== 'win32'`).
 */
export function installWinDshRuntimePatches(ctx, { platform = process.platform, TransportClass, originalSymbol = Symbol.for('cordis.original') } = {}) {
  if (platform !== 'win32') return () => {}
  const undos = []
  if (TransportClass) {
    undos.push(wrapMcpStdioTransportClose(TransportClass, { platform }))
  }
  if (typeof ctx?.inject === 'function') {
    ctx.inject(['shell'], (inner) => {
      const shell = inner.get('shell')
      const raw = shell?.[originalSymbol] ?? shell
      if (raw && typeof raw.pwshPath === 'string' && typeof raw.argv === 'function') {
        const undoShell = wrapPwshExecutorForWindows(raw, { platform })
        undos.push(undoShell)
        inner.effect?.(() => undoShell)
      }
    })
  }
  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    for (const undo of undos.splice(0).reverse()) {
      try { undo() } catch {}
    }
  }
}
