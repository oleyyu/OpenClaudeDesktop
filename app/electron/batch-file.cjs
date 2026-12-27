'use strict';
// Batch files (.cmd) this app writes on Windows (core-manager.cjs terminal shims, browser/install.cjs Chrome host).
//
// cmd.exe decodes a batch file line by line in the console's code page (936 on Chinese Windows, 437/850/1252…
// elsewhere), never as UTF-8 unless that code page is 65001. A path with a non-ASCII character written as UTF-8 text —
// C:\Users\张三\AppData\Roaming\…, a folder the portable app was unpacked into — is garbled, and cmd reports "The
// system cannot find the path specified" (docs/windows-bugs.md R10). Variables are Unicode, so:
//  - batchValue / batchPath: a non-ASCII path under standard Windows roots (%LOCALAPPDATA%, %APPDATA%, %USERPROFILE%,
//    %ProgramFiles%, %ProgramFiles(x86)%, %ProgramData%, %TEMP%, %TMP%) or caller-specified env vars is written as
//    %VAR% plus the rest (cmd expands those at run time). An ASCII path stays literal, as before.
//  - batchEnvLauncher: builds a guaranteed pure-ASCII `.cmd` wrapper using env-var indirection for any non-ASCII
//    command/arguments outside those standard roots (never depending on `chcp 65001` or a console handle).
//  - batchFile: whatever is still non-ASCII after that runs under `chcp 65001` (the file is UTF-8), the console's own
//    code page restored afterwards and the program's exit code kept. An all-ASCII file is unchanged.
// `%` in a literal segment is doubled so cmd doesn't expand it.

const PROFILE_VARIABLES = [
  'LOCALAPPDATA',
  'APPDATA',
  'USERPROFILE',
  'ProgramFiles',
  'ProgramFiles(x86)',
  'ProgramData',
  'TEMP',
  'TMP',
];
const ASCII = /^[\x00-\x7f]*$/;
const SAFE_ENV_VAR = /^[A-Za-z_][A-Za-z0-9_()]*$/;

function getWinEnvValue(env, name) {
  if (!env || typeof env !== 'object' || typeof name !== 'string' || !name) return '';
  const target = name.toUpperCase();
  const keys = Object.keys(env);
  for (let i = keys.length - 1; i >= 0; i--) {
    if (keys[i].toUpperCase() === target) {
      return typeof env[keys[i]] === 'string' ? env[keys[i]] : '';
    }
  }
  return '';
}

/** A path for a batch line, unquoted: literal when ASCII, else the best matching env variable it starts with + the rest. */
function batchValue(value, env = process.env, options = {}) {
  const text = String(value);
  if (ASCII.test(text)) return text.replace(/%/g, '%%');
  const candidates = [];
  const seen = new Set();
  const extraVars = Array.isArray(options?.vars) ? options.vars : [];
  for (const name of [...extraVars, ...PROFILE_VARIABLES]) {
    if (typeof name !== 'string' || !SAFE_ENV_VAR.test(name)) continue;
    const upper = name.toUpperCase();
    if (seen.has(upper)) continue;
    seen.add(upper);
    candidates.push(name);
  }
  const fold = (part) => part.replace(/\//g, '\\').toLowerCase();
  let best = null;
  for (const name of candidates) {
    const root = getWinEnvValue(env, name).replace(/[\\/]+$/, '');
    // A drive root alone ("C:") is no prefix worth naming; the next character must start a path component.
    // Windows paths: case-insensitive, "/" and "\\" alike.
    if (root.length < 3 || fold(text.slice(0, root.length)) !== fold(root)) continue;
    const next = text.charAt(root.length);
    if (next && next !== '\\' && next !== '/') continue;
    const rest = text.slice(root.length);
    const asciiRest = ASCII.test(rest);
    if (
      !best ||
      (asciiRest && !best.asciiRest) ||
      (asciiRest === best.asciiRest && root.length > best.root.length)
    ) {
      best = { name, root, rest, asciiRest };
    }
  }
  return best ? `%${best.name}%${best.rest.replace(/%/g, '%%')}` : text.replace(/%/g, '%%');
}

/** batchValue in double quotes (a path never contains `"`). */
const batchPath = (value, env = process.env, options) => `"${batchValue(value, env, options)}"`;

/**
 * The file's text (CRLF lines, a trailing CRLF). `lines` start with `@echo off`; the code page switch goes after their
 * `setlocal` (added when missing), so CODE_DESKTOP_CP/EXIT stay in the batch file.
 */
function batchFile(lines) {
  const text = lines.join('\r\n') + '\r\n';
  if (ASCII.test(text)) return text;
  const at = lines.findIndex((line) => /^setlocal\b/i.test(line));
  const head = at >= 0 ? lines.slice(0, at + 1) : [lines[0], 'setlocal'];
  const body = at >= 0 ? lines.slice(at + 1) : lines.slice(1);
  if (!head.every((line) => ASCII.test(line))) throw new Error('A batch file header must be ASCII.');
  return [
    ...head,
    // "Active code page: 936" / "Aktive Codepage: 850." — the number after the colon.
    'for /f "tokens=2 delims=:." %%c in (\'chcp\') do set "CODE_DESKTOP_CP=%%c"',
    'chcp 65001 >nul',
    ...body,
    'set "CODE_DESKTOP_EXIT=%ERRORLEVEL%"',
    'if defined CODE_DESKTOP_CP chcp %CODE_DESKTOP_CP% >nul',
    'exit /b %CODE_DESKTOP_EXIT%',
  ].join('\r\n') + '\r\n';
}

/**
 * Build a pure-ASCII `.cmd` wrapper that never relies on `chcp 65001`. Paths under standard Windows env roots (or
 * caller-supplied `vars`) use `%VAR%\...`; any remaining non-ASCII command/args/setEnv values are passed via
 * environment variables in the returned `env` map (Unicode via Win32 env block, safe under CREATE_NO_WINDOW and
 * DETACHED_PROCESS).
 */
function batchEnvLauncher({
  command,
  args = [],
  env: baseEnv = process.env,
  vars = [],
  setEnv = {},
  varPrefix = 'OPENCLAUDE_CMD',
  forwardArgs = true,
  alwaysIndirection = false,
} = {}) {
  if (typeof command !== 'string' || !command) throw new Error('batchEnvLauncher requires a command.');
  const safePrefix = String(varPrefix || 'OPENCLAUDE_CMD').replace(/[^A-Za-z0-9_]/g, '_') || 'OPENCLAUDE_CMD';
  const spawnEnv = {};
  const lines = ['@echo off', 'setlocal'];

  const bindValue = (raw, varName) => {
    const text = String(raw);
    if (!alwaysIndirection) {
      const sub = batchValue(text, baseEnv, { vars });
      if (ASCII.test(sub) && !/["\r\n]/.test(sub)) return sub;
    }
    spawnEnv[varName] = text;
    lines.push(`if not defined ${varName} (echo ${varName} is not set. 1>&2 & exit /b 1)`);
    return `%${varName}%`;
  };

  for (const [k, v] of Object.entries(setEnv || {})) {
    if (v === undefined) continue;
    const str = String(v);
    const sub = batchValue(str, baseEnv, { vars });
    if (ASCII.test(k) && ASCII.test(sub) && !/["\r\n]/.test(k) && !/["\r\n]/.test(sub)) {
      lines.push(`set "${k}=${sub}"`);
    } else {
      spawnEnv[k] = str;
    }
  }

  const cmdRef = bindValue(command, `${safePrefix}_PROGRAM`);
  const argRefs = (Array.isArray(args) ? args : []).map((arg, index) => `"${bindValue(arg, `${safePrefix}_ARG_${index}`)}"`);
  lines.push([`"${cmdRef}"`, ...argRefs, ...(forwardArgs ? ['%*'] : [])].join(' '));

  return { content: batchFile(lines), env: spawnEnv };
}

module.exports = { batchValue, batchPath, batchFile, batchEnvLauncher, PROFILE_VARIABLES };
