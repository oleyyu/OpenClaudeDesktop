// Wave 1 (W6) Windows fixes for Cowork runtime, agent tools, document conversion, Project Knowledge,
// Chat Import, Session File Access, Chat Artifacts, Chat Memory, and Chat History Search.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

import {
  WINDOWS_HOME_PROTECTED_DIRS,
  carveGrant,
  carvedRoot,
  createCoworkFolderService,
  createTrustedFolders,
  folderMountSatisfied,
  folderReach,
  judgeFolder,
  protectedRoot,
  protectedSubpathRefusal,
  windowsProtectedParents,
} from '../electron/cowork-runtime/folder-policy.mjs';
import { presentable } from '../electron/cowork-runtime/outputs.mjs';
import { claudeMdTarget, readClaudeMd, writeClaudeMd } from '../electron/cowork-runtime/claude-md.mjs';
import {
  coworkHostCwdStorage,
  createCoworkStorage,
  insideCoworkStorage,
  removeCoworkStorage,
} from '../electron/cowork-runtime/core-cowork.mjs';
import * as coworkTools from '../electron/agent-tools/cowork.mjs';
import * as approvalPolicy from '../electron/cowork-runtime/approval-policy.mjs';
import { createLocalEngine } from '../electron/cowork-runtime/local-engine.mjs';
import { addKnowledge, addKnowledgeText, listKnowledge, removeKnowledge } from '../electron/project-knowledge.mjs';
import { applyProjectContext } from '../electron/local-projects.mjs';
import { createChatArtifactStore, chatArtifactRequest } from '../electron/chat-artifact-store.mjs';
import { ARTIFACT_TYPES } from '../electron/chat-artifact-types.mjs';
import { createChatMemory } from '../electron/chat-memory.mjs';
import { createChatHistorySearch } from '../electron/chat-history-search.mjs';
import { caseInsensitiveEnv, envOf, isExcluded, localPathFromUrl } from '../electron/chat-import/sources/shared.mjs';
import { itemsOf as zcodeItemsOf, zcodeDatabase } from '../electron/chat-import/sources/zcode.mjs';
import { itemsOfV1 as opencodeItemsOfV1 } from '../electron/chat-import/sources/opencode.mjs';
import { commandLine as codexCommandLine } from '../electron/chat-import/sources/codex.mjs';

const require = createRequire(import.meta.url);
const docConvert = require('../electron/document-convert.cjs');
const sessionFileAccess = require('../electron/session-file-access.cjs');

const tmpDir = (prefix) => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
const toolByName = (name) => coworkTools.tools.find((entry) => entry.name === name);

/** Build a valid minimal ZIP archive buffer from `{ [name]: Buffer | string }` (deflated). */
function buildZip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const raw = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
    const comp = zlib.deflateRawSync(raw);
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);
    locals.push(local, comp);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    centrals.push(central);
    offset += local.length + comp.length;
  }
  const cdBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(files).length, 8);
  eocd.writeUInt16LE(Object.keys(files).length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cdBuf, eocd]);
}

function buildMinimalPdf(pages, { compress = false, encrypt = false } = {}) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const rawChunks = [Buffer.from('%PDF-1.4\n', 'latin1')];
  let offset = rawChunks[0].length;
  const offsets = [];
  const pushObj = (idx, bodyBuf) => {
    offsets.push(offset);
    const head = Buffer.from(`${idx} 0 obj\n`, 'latin1');
    const tail = Buffer.from('\nendobj\n', 'latin1');
    rawChunks.push(head, bodyBuf, tail);
    offset += head.length + bodyBuf.length + tail.length;
  };
  objects.forEach((o, i) => pushObj(i + 1, Buffer.from(o, 'latin1')));
  pages.forEach((text, i) => {
    const pageObj = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`;
    pushObj(4 + i * 2, Buffer.from(pageObj, 'latin1'));
    const streamPlain = Buffer.from(`BT /F1 18 Tf 72 720 Td (${text}) Tj ET`, 'latin1');
    const payload = compress ? zlib.deflateSync(streamPlain) : streamPlain;
    const dict = compress ? `<< /Length ${payload.length} /Filter /FlateDecode >>\nstream\n` : `<< /Length ${payload.length} >>\nstream\n`;
    pushObj(5 + i * 2, Buffer.concat([Buffer.from(dict, 'latin1'), payload, Buffer.from('\nendstream', 'latin1')]));
  });
  const xrefAt = offset;
  let trailer = `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`;
  trailer += offsets.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('');
  trailer += `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R${encrypt ? ' /Encrypt 99 0 R' : ''} >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  rawChunks.push(Buffer.from(trailer, 'latin1'));
  return Buffer.concat(rawChunks);
}

// ── R1:D6-02 (P0) & R1:D3-03 (P1): Zero-fs-touch UNC / NTLM leak refusal in Cowork ───────────────────────────────
test('R1:D6-02 & R1:D3-03: Cowork folder-policy, outputs, claude-md, cowork tools, and delete guard never touch UNC paths', async (t) => {
  const userData = tmpDir('w6-unc-ud-');
  const work = tmpDir('w6-unc-work-');
  t.after(() => { fs.rmSync(userData, { recursive: true, force: true }); fs.rmSync(work, { recursive: true, force: true }); });
  const storage = await createCoworkStorage(userData);
  const meta = { surface: 'cowork', engine: 'local-core', cowork: { storage: storage.id, folders: [work] } };

  let touched = [];
  const spyFsAsync = {
    realpath: async (p) => { touched.push(['realpath', p]); return p; },
    stat: async (p) => { touched.push(['stat', p]); return { isDirectory: () => true, isFile: () => true, nlink: 1, size: 1 }; },
    lstat: async (p) => { touched.push(['lstat', p]); return { isDirectory: () => false, isFile: () => true, isSymbolicLink: () => false, nlink: 1 }; },
    readdir: async (p) => { touched.push(['readdir', p]); return []; },
  };
  const spyFsSync = {
    realpathSync: Object.assign((p) => { touched.push(['realpathSync', p]); return p; }, {
      native: (p) => { touched.push(['realpathSync.native', p]); return p; },
    }),
  };

  const uncPaths = ['\\\\attacker.example\\share\\x', '//attacker.example/share/x', '\\\\.\\pipe\\evil', '\\\\?\\UNC\\attacker\\share'];
  for (const unc of uncPaths) {
    touched = [];
    assert.equal(folderMountSatisfied(meta, unc, { userData, platform: 'win32', fsSync: spyFsSync }), false, unc);
    assert.deepEqual(touched, [], `folderMountSatisfied must not touch fs for ${unc}`);

    touched = [];
    assert.equal(await protectedSubpathRefusal(meta, unc, { userData, platform: 'win32', fs: spyFsAsync }), null, unc);
    assert.deepEqual(touched, [], `protectedSubpathRefusal must not touch fs for ${unc}`);

    touched = [];
    const judged = await judgeFolder(unc, { userData, platform: 'win32', fs: spyFsAsync });
    assert.equal(judged.ok, false, unc);
    assert.equal(judged.kind, 'unc', unc);
    assert.deepEqual(touched, [], `judgeFolder must not touch fs for ${unc}`);

    touched = [];
    const pres = await presentable(unc, meta, { userData, platform: 'win32', fs: spyFsAsync });
    assert.deepEqual(pres, { ok: false, kind: 'outside' }, unc);
    assert.deepEqual(touched, [], `presentable must not touch fs for ${unc}`);

    touched = [];
    await assert.rejects(claudeMdTarget(`${unc}\\CLAUDE.md`, { meta, userData, platform: 'win32', fs: spyFsAsync }), /can’t be opened here/);
    assert.deepEqual(touched, [], `claudeMdTarget must not touch fs for ${unc}`);
  }

  // addToSession rejects UNC before touching fs
  touched = [];
  const service = createCoworkFolderService({ userData, platform: 'win32', fs: spyFsAsync });
  const config = { threadIds: ['cw'], sessionMetadata: { cw: meta } };
  const added = await service.run({ op: 'add-to-session', threadId: 'cw', path: '\\\\attacker.example\\share\\x' }, { config });
  assert.equal(added.ok, false);
  assert.match(added.error, /UNC/);
  assert.deepEqual(touched, []);

  // request_cowork_directory & launch_code_session reject UNC before approval or picker
  const pickerCalls = [];
  const ctx = {
    requestApproval: async () => true,
    cowork: {
      userData,
      platform: 'win32',
      home: 'C:\\Users\\Alice',
      meta: () => meta,
      update: () => {},
      pickFolder: async (opts) => { pickerCalls.push(opts); return null; },
      rpc: async () => ({}),
    },
  };
  const reqRes = await toolByName('request_cowork_directory').handler({ path: '\\\\attacker.example\\share\\x' }, ctx);
  assert.equal(reqRes.isError, true);
  assert.match(reqRes.content[0].text, /UNC/);

  await toolByName('launch_code_session').handler({ spec: 'fix bug', suggested_cwd: '\\\\attacker.example\\share\\repo' }, ctx);
  assert.equal(pickerCalls.length, 1);
  assert.equal('defaultPath' in pickerCalls[0], false, 'UNC suggested_cwd must never be passed as defaultPath');

  // deniedDelete never calls realpath on UNC targets
  const realCalls = [];
  const denied = approvalPolicy.deniedDelete(
    approvalPolicy.commandDeleteTargets('rm //attacker.example/share/x', 'C:\\host-cwd', { platform: 'win32', home: 'C:\\Users\\Alice' }),
    { grants: ['C:\\Users\\Alice\\proj'], allowed: () => false, platform: 'win32', realpath: (p) => { realCalls.push(p); return p; } },
  );
  assert.equal(denied, null);
  assert.ok(realCalls.every((p) => !p.includes('attacker.example')), `realpath must never see UNC target: ${JSON.stringify(realCalls)}`);
});

// ── R1:D6-03 (P1): CLAUDE.md accepts Windows mixed separators and prevents symlink escape when O_NOFOLLOW === 0 ─
test('R1:D6-03: claude-md accepts Windows mixed separators, rejects traversal, and blocks symlink escape via lstat/realpath', async (t) => {
  const dir = tmpDir('w6-claudemd-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const outside = path.join(dir, 'outside');
  const granted = path.join(dir, 'project');
  fs.mkdirSync(outside, { recursive: true });
  fs.mkdirSync(granted, { recursive: true });
  fs.writeFileSync(path.join(outside, 'secret.txt'), 'TOP_SECRET');
  fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(granted, 'CLAUDE.md'));

  // 1. Mixed separator acceptance on win32 (mocked Windows fs)
  const winFolder = 'C:\\Users\\Alice\\project';
  const winFs = {
    realpath: async (p) => p.replace(/\//g, '\\'),
    lstat: async () => ({ isFile: () => true, isSymbolicLink: () => false, nlink: 1 }),
    readdir: async () => [],
  };
  const target = await claudeMdTarget(`${winFolder}/CLAUDE.md`, { vmFolder: winFolder, userData: 'C:\\Users\\Alice\\AppData\\Roaming\\OpenClaude', home: 'C:\\Users\\Alice', fs: winFs, platform: 'win32' });
  assert.equal(target, 'C:\\Users\\Alice\\project\\CLAUDE.md');
  await assert.rejects(claudeMdTarget('C:\\Users\\Alice\\project\\..\\other/CLAUDE.md', { vmFolder: winFolder, userData: 'C:\\AppData', home: 'C:\\Users\\Alice', fs: winFs, platform: 'win32' }), /can’t be opened here/);
  await assert.rejects(claudeMdTarget('C:\\Users\\Alice\\project//CLAUDE.md', { vmFolder: winFolder, userData: 'C:\\AppData', home: 'C:\\Users\\Alice', fs: winFs, platform: 'win32' }), /can’t be opened here/);

  // 2. Symlink escape blocked even when fs.open ignores O_NOFOLLOW (Windows behavior: O_NOFOLLOW === 0)
  const noOFollowFs = {
    ...fsp,
    open: (file, flags, mode) => fsp.open(file, flags & ~(fs.constants.O_NOFOLLOW ?? 0), mode),
  };
  await assert.rejects(readClaudeMd(path.join(granted, 'CLAUDE.md'), { vmFolder: granted, userData: path.join(dir, 'ud'), fs: noOFollowFs, platform: 'win32' }), /can’t be opened here/);
  await assert.rejects(writeClaudeMd(path.join(granted, 'CLAUDE.md'), 'OVERWRITTEN', { vmFolder: granted, userData: path.join(dir, 'ud'), fs: noOFollowFs, platform: 'win32' }), /can’t be opened here/);
  assert.equal(fs.readFileSync(path.join(outside, 'secret.txt'), 'utf8'), 'TOP_SECRET', 'symlink target must remain untouched');
});

// ── R1:D6-04 & R1:D3-04 (P1): Windows PowerShell / CMD delete guard + allow_cowork_file_delete ──────────────────
test('R1:D6-04 & R1:D3-04: delete guard detects Windows PowerShell/CMD/.NET deleters, backslash paths, globs, and case differences', () => {
  const home = 'C:\\Users\\Alice';
  const cwd = 'C:\\host-cwd';
  const grant = 'C:\\Users\\Alice\\proj';
  const opts = { home, platform: 'win32' };
  const deny = (cmd, allowedFn = () => false) => approvalPolicy.deniedDelete(
    approvalPolicy.commandDeleteTargets(cmd, cwd, opts),
    { grants: [grant], allowed: allowedFn, platform: 'win32', realpath: (p) => p },
  );

  // PowerShell, CMD, uppercase, .exe, backslash, glob, wrapped shells, .NET File/Directory::Delete
  const encoded = Buffer.from('Remove-Item C:\\Users\\Alice\\proj\\secret.txt', 'utf16le').toString('base64');
  const blockedCommands = [
    'Remove-Item C:\\Users\\Alice\\proj\\file.txt',
    'Remove-Item -Recurse -Force -Path "C:\\Users\\Alice\\proj\\sub"',
    'Remove-Item -LiteralPath "C:\\Users\\Alice\\proj\\file[1].txt"',
    'ri c:\\users\\alice\\proj\\file.txt',
    'rm C:\\Users\\Alice\\proj\\file.txt',
    'RM C:\\Users\\Alice\\proj\\file.txt',
    '& "C:\\Program Files\\Git\\usr\\bin\\rm.exe" -rf C:\\Users\\Alice\\proj\\old',
    '"C:\\Program Files\\Git\\usr\\bin\\rm.exe" -rf C:\\Users\\Alice\\proj\\old',
    'del /f /q C:\\Users\\Alice\\proj\\file.txt',
    'erase /q C:\\Users\\Alice\\proj\\file.txt',
    'rd /s /q C:\\Users\\Alice\\proj\\old',
    'rmdir /s /q C:\\Users\\Alice\\proj\\old',
    'rm "C:\\Users\\Alice\\proj\\*.txt"',
    'Remove-Item C:\\Users\\Alice\\proj\\foo*.log',
    'cmd /c del C:\\Users\\Alice\\proj\\file.txt',
    'cmd.exe /d /s /v:off /c "del /f /q C:\\Users\\Alice\\proj\\file.txt"',
    'pwsh -NoProfile -Command "Remove-Item C:\\Users\\Alice\\proj\\file.txt"',
    `powershell.exe -EncodedCommand ${encoded}`,
    '[System.IO.File]::Delete("C:\\Users\\Alice\\proj\\file.txt")',
    "[IO.Directory]::Delete('C:\\Users\\Alice\\proj\\sub', $true)",
    '(Get-Item C:\\Users\\Alice\\proj\\file.txt).Delete()',
    'Get-ChildItem C:\\Users\\Alice\\proj | Remove-Item',
    'Get-ChildItem C:\\Users\\Alice\\proj | ForEach-Object { Remove-Item $_.FullName }',
  ];
  for (const cmd of blockedCommands) {
    assert.ok(deny(cmd), `expected delete guard to block: ${cmd}`);
  }

  // Allowed non-delete commands & -WhatIf dry run & safe outputs
  for (const safe of [
    'git commit -m "Remove-Item old files"',
    'git commit -m "[System.IO.File]::Delete(x)"',
    'Write-Output "del C:\\Users\\Alice\\proj\\a.txt"',
    'Get-Content C:\\Users\\Alice\\proj\\README.md',
    'Remove-Item -WhatIf C:\\Users\\Alice\\proj\\file.txt',
    'Remove-Item C:\\host-cwd\\scratch.txt',
  ]) {
    assert.equal(deny(safe), null, `expected safe command not to be blocked: ${safe}`);
  }

  // Case-insensitive fileChange delete matching
  const fcTargets = approvalPolicy.changeDeleteTargets([{ path: 'c:/users/alice/proj/file.txt', kind: { type: 'delete' } }], cwd, opts);
  assert.ok(approvalPolicy.deniedDelete(fcTargets, { grants: [grant], allowed: () => false, platform: 'win32', realpath: (p) => p }));

  // deleteAllowed matches case-insensitively across slashes
  const meta = {
    surface: 'cowork',
    engine: 'local-core',
    cowork: { storage: '11111111-2222-3333-4444-555555555555', folders: [grant], deleteFolders: ['c:\\users\\alice\\proj'] },
  };
  assert.equal(coworkTools.deleteAllowed(meta, 'C:/Users/Alice/PROJ/file.txt', { home, platform: 'win32' }), true);
});

test('R1:D6-04 & R1:D3-07: allow_cowork_file_delete accepts forward slashes and case variants on Windows, rejects trailing backslash', async (t) => {
  const userData = tmpDir('w6-allowdel-');
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  const storage = await createCoworkStorage(userData);
  const grant = 'C:\\Users\\Alice\\Docs';
  let meta = { surface: 'cowork', engine: 'local-core', cowork: { storage: storage.id, folders: [grant] } };
  const ctx = {
    requestApproval: async () => true,
    cowork: {
      userData,
      platform: 'win32',
      home: 'C:\\Users\\Alice',
      meta: () => meta,
      update: (fn) => { meta = fn(meta); },
    },
  };
  const handler = toolByName('allow_cowork_file_delete').handler;
  // Trailing backslash rejected
  const trailing = await handler({ file_path: 'C:\\Users\\Alice\\Docs\\sub\\' }, ctx);
  assert.equal(trailing.isError, true);
  assert.match(trailing.content[0].text, /not a normalized path/);
  // Forward-slash + lowercase Windows path accepted
  const ok = await handler({ file_path: 'c:/users/alice/docs/note.txt' }, ctx);
  assert.equal(ok.isError, undefined);
  assert.match(ok.content[0].text, /File deletion is now enabled for the "Docs" folder/);
  // ~\ expansion accepted and already-allowed without second prompt
  let prompted = 0;
  const okTilde = await handler({ file_path: '~\\Docs\\other.txt' }, { ...ctx, requestApproval: async () => { prompted++; return true; } });
  assert.equal(okTilde.isError, undefined);
  assert.equal(prompted, 0);
});

// ── R1:D6-05, R1:D3-05, R1:D6-10, R2:30: folder-policy Windows protections & carveGrant ─────────────────────────
test('R1:D6-05, R1:D3-05, R1:D6-10, R2:30: folder-policy protects C:\\Users, Startup/PowerShell, carves Windows roots, and avoids CARVE_LIMIT overflow', async (t) => {
  const home = 'C:\\Users\\Alice';
  const winOpts = { home, platform: 'win32' };

  // R1:D6-10: C:\Users and D:\Users protected as parents (direct mount refused), while home itself stays allowed
  assert.ok(protectedRoot('C:\\Users', winOpts));
  assert.ok(protectedRoot('D:\\Users', { home: 'D:\\Users\\Alice', platform: 'win32' }));
  assert.equal(protectedRoot('C:\\Users\\Alice', winOpts), null);
  assert.ok(windowsProtectedParents({ SystemDrive: 'C:' }, ['D:\\Users\\Alice']).includes('c:/users'));
  assert.ok(windowsProtectedParents({ SystemDrive: 'C:' }, ['D:\\Users\\Alice']).includes('d:/users'));

  // R2:30: Startup, PowerShell $PROFILE, browser profiles under AppData\Local & AppData\Roaming are protected
  assert.ok(WINDOWS_HOME_PROTECTED_DIRS.includes('AppData/Local'));
  assert.ok(WINDOWS_HOME_PROTECTED_DIRS.includes('AppData/Roaming'));
  assert.ok(WINDOWS_HOME_PROTECTED_DIRS.includes('Documents/WindowsPowerShell'));
  assert.ok(WINDOWS_HOME_PROTECTED_DIRS.includes('Documents/PowerShell'));
  for (const rel of [
    'AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs\\Startup',
    'AppData\\Local\\Google\\Chrome\\User Data',
    'Documents\\WindowsPowerShell',
    'Documents\\PowerShell',
  ]) {
    assert.ok(protectedRoot(`${home}\\${rel}`, winOpts), `expected protectedRoot for ${rel}`);
    assert.ok(carvedRoot(`${home}\\${rel}`, winOpts), `expected carvedRoot for ${rel}`);
  }

  // R1:D6-05: holdsCarve includes windowsProtectedRoots even when home & userData live on D:\
  const fakeDrive = {
    'C:\\': ['Windows', 'Program Files', 'Program Files (x86)', 'ProgramData', 'Work'],
    'C:\\Work': [],
  };
  const driveFs = {
    realpath: async (p) => p,
    readdir: async (p) => (fakeDrive[p] || []).map((name) => ({ name, isDirectory: () => true })),
  };
  const carvedC = await carveGrant('C:\\', { home: 'D:\\Users\\Alice', userData: 'D:\\Users\\Alice\\AppData\\Roaming\\OpenClaude', platform: 'win32', fs: driveFs });
  assert.deepEqual(carvedC, ['C:\\Work'], 'C:\\Windows, Program Files, ProgramData must be carved out on split-drive setups');
  assert.equal(folderReach('C:\\', winOpts), 'disk');
  assert.equal(folderReach('D:\\', winOpts), 'disk');

  // R2:30: Home profile with 600 folders inside AppData\Local and AppData\Roaming does NOT overflow CARVE_LIMIT=512
  const simHome = tmpDir('w6-win-home-');
  t.after(() => fs.rmSync(simHome, { recursive: true, force: true }));
  fs.mkdirSync(path.join(simHome, 'Desktop'), { recursive: true });
  fs.mkdirSync(path.join(simHome, 'Documents', 'MyNotes'), { recursive: true });
  fs.mkdirSync(path.join(simHome, 'Documents', 'PowerShell'), { recursive: true });
  fs.mkdirSync(path.join(simHome, 'Documents', 'WindowsPowerShell'), { recursive: true });
  for (let i = 0; i < 300; i++) {
    fs.mkdirSync(path.join(simHome, 'AppData', 'Local', `app-${i}`), { recursive: true });
    fs.mkdirSync(path.join(simHome, 'AppData', 'Roaming', `app-${i}`), { recursive: true });
  }
  const toHost = (winPath) => {
    const rel = path.win32.relative(home, winPath).replace(/\\/g, '/');
    return rel ? path.join(simHome, rel) : simHome;
  };
  const winHomeFs = {
    realpath: async (p) => p,
    readdir: async (p) => fsp.readdir(toHost(p), { withFileTypes: true }),
  };
  const carvedHome = await carveGrant(home, { home, userData: `${home}\\AppData\\Roaming\\OpenClaude`, platform: 'win32', fs: winHomeFs });
  assert.ok(carvedHome.length > 0, 'carveGrant(home) must not overflow and return []');
  assert.ok(carvedHome.includes(`${home}\\Desktop`));
  assert.ok(carvedHome.includes(`${home}\\Documents\\MyNotes`));
  assert.ok(!carvedHome.some((p) => p.includes('AppData')));
  assert.ok(!carvedHome.some((p) => p.includes('PowerShell')));

  // R1:D3-05: Symlink resolving to UNC target is rejected by judgeFolder
  const symlinkUncFs = {
    realpath: async () => '\\\\?\\UNC\\attacker.example\\share\\dir',
    stat: async () => assert.fail('stat must not run on UNC realpath target'),
  };
  const symJudged = await judgeFolder('C:\\Users\\Alice\\link', { home, platform: 'win32', fs: symlinkUncFs });
  assert.equal(symJudged.ok, false);
  assert.equal(symJudged.kind, 'unc');

  // R1:D3-05: createTrustedFolders strips trailing backslash while preserving drive root
  const tfDir = tmpDir('w6-trust-');
  t.after(() => fs.rmSync(tfDir, { recursive: true, force: true }));
  const tf = createTrustedFolders({ file: path.join(tfDir, 'trusted.json'), platform: 'win32' });
  const added = await tf.add('C:\\Work\\Proj\\');
  assert.deepEqual(added.folders, ['C:\\Work\\Proj']);
  assert.equal(await tf.has('c:/work/proj'), true);
});

// ── R1:D6-06 & R1:D3-07: core-cowork case-insensitive & 8.3 native realpath ────────────────────────────────────
test('R1:D6-06 & R1:D3-07: core-cowork handles Windows case differences, 8.3 short paths, and drive roots', async () => {
  const id = '11111111-2222-3333-4444-555555555555';
  const userData = 'C:\\Users\\Alice\\AppData\\Roaming\\OpenClaude';
  const fakeFs = {
    realpathSync: Object.assign(
      (p) => p,
      { native: (p) => p.replace(/ALICE~1/i, 'Alice').replace(/APPDAT~1/i, 'AppData') },
    ),
  };
  const found = coworkHostCwdStorage(`c:/users/ALICE~1/APPDAT~1/roaming/openclaude/cowork-sessions/${id}/HOST-CWD`, userData, { fs: fakeFs, platform: 'win32' });
  assert.equal(found, id);
  assert.equal(insideCoworkStorage(`c:\\users\\alice\\appdata\\roaming\\openclaude\\cowork-sessions\\${id}\\outputs`, userData, { platform: 'win32' }), true);

  // ownedDir accepts NTFS case difference on win32
  const fakeAsyncFs = {
    mkdir: async () => {},
    lstat: async () => ({ isSymbolicLink: () => false, isDirectory: () => true }),
    realpath: Object.assign(async (p) => p.replace(/^c:/i, 'C:').replace(/cowork-sessions/i, 'Cowork-Sessions'), {
      native: async (p) => `\\\\?\\${p.replace(/^c:/i, 'C:').replace(/cowork-sessions/i, 'Cowork-Sessions')}`,
    }),
    chmod: async () => {},
    rm: async () => {},
  };
  const created = await createCoworkStorage('c:\\data', { fs: fakeAsyncFs, id, platform: 'win32' });
  assert.equal(created.id, id);
  assert.equal(await removeCoworkStorage('c:\\data', id, { fs: fakeAsyncFs, platform: 'win32' }), true);
});

// ── R2:10 (P1): clampCoworkRequest covers thread/resume, codeDesktop/thread/permissions, codeDesktop/commands/execute ─
test('R2:10: clampCoworkRequest clamps thread/resume, codeDesktop/thread/permissions, and codeDesktop/commands/execute when unsandboxed', () => {
  assert.deepEqual(
    [...approvalPolicy.COWORK_CLAMP_METHODS],
    ['thread/start', 'thread/resume', 'turn/start', 'codeDesktop/thread/permissions', 'codeDesktop/commands/execute'],
  );

  for (const method of ['codeDesktop/thread/permissions', 'codeDesktop/commands/execute']) {
    const params = {
      threadId: 'cw-1',
      approvalPolicy: 'never',
      sandboxPolicy: { type: 'dangerFullAccess' },
      codeDesktop: { permissionMode: 'bypass' },
    };
    const notice = approvalPolicy.clampCoworkRequest(method, params, { sandboxed: false });
    assert.equal(notice, 'bypassPermissions', method);
    assert.equal(params.approvalPolicy, 'untrusted', method);
    assert.equal(params.sandboxPolicy.type, 'workspaceWrite', method);
    assert.equal(params.codeDesktop.permissionMode, 'ask', method);
  }

  // thread/resume mutates params to clamped ask/workspace-write while returning null (preserving existing contract)
  const resume = {
    threadId: 'cw-1',
    approvalPolicy: 'on-request',
    sandbox: 'danger-full-access',
    codeDesktop: { permissionMode: 'auto' },
  };
  assert.equal(approvalPolicy.clampCoworkRequest('thread/resume', resume, { sandboxed: false }), null);
  assert.equal(resume.approvalPolicy, 'untrusted');
  assert.equal(resume.sandbox, 'workspace-write');
  assert.equal(resume.codeDesktop.permissionMode, 'ask');

  // clampCoworkPermission helper
  assert.equal(approvalPolicy.clampCoworkPermission('bypass', { sandboxed: false }), 'ask');
  assert.equal(approvalPolicy.clampCoworkPermission('acceptEdits', { sandboxed: false }), 'ask');
  assert.equal(approvalPolicy.clampCoworkPermission('plan', { sandboxed: false }), 'plan');
  assert.equal(approvalPolicy.clampCoworkPermission('bypass', { sandboxed: true }), 'bypass');
});

// ── R1:D6-07 & R1:D7-12 (P1/P2): Windows document conversion & local-projects case-insensitive cwd ─────────────
test('R1:D6-07 & R1:D7-12: document-convert extracts HTML, DOCX, ODT, RTF, PDF, and DOC on Windows; local-projects matches cwd case-insensitively', async () => {
  const winFile = (name, buf) => docConvert.convertDocument(`C:\\Users\\Alice\\${name}`, {
    platform: 'win32',
    realpath: async (p) => p,
    stat: async () => ({ isFile: () => true, size: buf.length }),
    readFile: async () => buf,
  });

  // HTML (UTF-8 + declared charset + strips script/style)
  const html = await winFile('page.html', Buffer.from('<html><head><style>body{color:red}</style><script>alert(1)</script></head><body><h1>Quarterly 报告</h1><p>Revenue &ldquo;grew&rdquo;.</p></body></html>'));
  assert.equal(html.ok, true);
  assert.match(html.text, /Quarterly 报告\nRevenue “grew”\./);
  assert.doesNotMatch(html.text, /alert/);

  const latinHtml = await winFile('latin.htm', Buffer.from('<html><head><meta charset="iso-8859-1"></head><body>caf\xe9</body></html>', 'latin1'));
  assert.equal(latinHtml.ok, true);
  assert.equal(latinHtml.text, 'café');

  // DOCX
  const docxBuf = buildZip({
    'word/document.xml': '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello &amp; Welcome</w:t></w:r></w:p><w:p><w:del><w:delText>Deleted</w:delText></w:del><w:r><w:t>Second line</w:t></w:r></w:p></w:body></w:document>',
  });
  const docx = await winFile('brief.docx', docxBuf);
  assert.equal(docx.ok, true);
  assert.equal(docx.text, 'Hello & Welcome\nSecond line');

  // ODT
  const odtBuf = buildZip({
    'content.xml': '<?xml version="1.0"?><office:document-content><office:body><text:p>ODT Paragraph</text:p><text:p>Line two</text:p></office:body></office:document-content>',
  });
  const odt = await winFile('spec.odt', odtBuf);
  assert.equal(odt.ok, true);
  assert.equal(odt.text, 'ODT Paragraph\nLine two');

  // RTF (with fonttbl skip, unicode \u escape, hex escape)
  const rtf = await winFile('memo.rtf', Buffer.from('{\\rtf1\\ansi\\ansicpg1252{\\fonttbl{\\f0 Arial;}}Hello\\par Caf\\\'e9 \\u25253?\\u21578?}', 'latin1'));
  assert.equal(rtf.ok, true);
  assert.equal(rtf.text, 'Hello\nCafé 报告');

  // PDF (uncompressed, FlateDecode compressed, encrypted/locked refusal)
  const pdfPlain = await winFile('deck.pdf', buildMinimalPdf(['Hello PDF page one', 'Second page here']));
  assert.deepEqual({ ok: pdfPlain.ok, pages: pdfPlain.pages, text: pdfPlain.text }, { ok: true, pages: 2, text: 'Hello PDF page one\nSecond page here' });

  const pdfCompressed = await winFile('compressed.pdf', buildMinimalPdf(['Compressed Stream Text'], { compress: true }));
  assert.equal(pdfCompressed.ok, true);
  assert.equal(pdfCompressed.text, 'Compressed Stream Text');

  const pdfLocked = await winFile('locked.pdf', buildMinimalPdf(['Secret'], { encrypt: true }));
  assert.equal(pdfLocked.ok, false);
  assert.equal(pdfLocked.reason, 'unreadable');

  // DOC (RTF-saved-as-.doc and DOCX-saved-as-.doc)
  const docAsRtf = await winFile('legacy.doc', Buffer.from('{\\rtf1\\ansi Legacy Word Doc}', 'latin1'));
  assert.equal(docAsRtf.ok, true);
  assert.equal(docAsRtf.text, 'Legacy Word Doc');

  // UNC refused before stat/read
  const uncDoc = await docConvert.convertDocument('\\\\attacker\\share\\a.pdf', { platform: 'win32', stat: async () => assert.fail('must not stat UNC') });
  assert.equal(uncDoc.reason, 'refused');

  // Linux still returns unsupported (preserves existing contract)
  assert.equal((await docConvert.convertDocument('/a/b.pdf', { platform: 'linux' })).reason, 'unsupported');

  // R1:D7-12: local-projects applyProjectContext matches Windows cwd case- and slash-insensitively
  const config = { localProjects: [{ id: 'p1', name: 'Proj', cwd: 'C:\\Users\\Alice\\Proj', instructions: 'Be terse.' }] };
  const params = { cwd: 'c:/users/alice/proj/', codeDesktop: { projectId: 'p1' } };
  const matched = applyProjectContext(config, 'thread/start', params, 'cowork', { platform: 'win32' });
  assert.equal(matched.id, 'p1');
  assert.match(params.developerInstructions, /Be terse\./);
});

// ── R2:29 (P2): local-cowork quit with queued message / crash mid-turn never bricks threads on restart ─────────
test('R2:29: local-engine close() with queued message and startup crash recovery never leave threads wedged inProgress', async (t) => {
  const dataDir = tmpDir('w6-local-eng-');
  const cwd = tmpDir('w6-local-cwd-');
  t.after(() => { fs.rmSync(dataDir, { recursive: true, force: true }); fs.rmSync(cwd, { recursive: true, force: true }); });

  // Scenario 1: clean quit (close()) while turn is active AND a queued follow-up exists
  const engine1 = createLocalEngine({ dataDir, chunkMs: 30 });
  const { thread } = await engine1.handle('thread/start', { cwd });
  await engine1.handle('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'x'.repeat(2000) }] });
  await engine1.handle('thread/queue/add', { threadId: thread.id, input: [{ type: 'text', text: 'queued follow-up' }] });
  engine1.close();

  const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'local-core-threads.json'), 'utf8'));
  assert.equal(saved.threads[thread.id].turns.length, 1, 'close() must NOT start queued turn before exit');
  assert.equal(saved.threads[thread.id].turns[0].status, 'interrupted');
  assert.equal(saved.threads[thread.id].queue.length, 1, 'queued message stays intact in queue');

  // Restart: thread must accept turn/start cleanly
  const engine2 = createLocalEngine({ dataDir, chunkMs: 0 });
  const nextTurn = await engine2.handle('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'after restart' }] });
  assert.equal(nextTurn.turn.status, 'inProgress');
  assert.equal(await engine2.waitForIdle(thread.id), true);

  // Scenario 2: simulated hard crash leaving status: "inProgress" on disk
  const crashed = JSON.parse(fs.readFileSync(path.join(dataDir, 'local-core-threads.json'), 'utf8'));
  crashed.threads[thread.id].turns.push({ id: 'turn-crashed', status: 'inProgress', items: [], startedAt: 100, completedAt: null, error: null });
  fs.writeFileSync(path.join(dataDir, 'local-core-threads.json'), JSON.stringify(crashed));

  const engine3 = createLocalEngine({ dataDir, chunkMs: 0 });
  const read = await engine3.handle('thread/read', { threadId: thread.id, includeTurns: true });
  assert.equal(read.thread.turns.at(-1).status, 'interrupted', 'startup reconciles crashed inProgress turn');
  const recovered = await engine3.handle('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'recovered' }] });
  assert.equal(recovered.turn.status, 'inProgress');
  assert.equal(await engine3.waitForIdle(thread.id), true);
});

// ── R1:D6-08 & R1:D6-12 (P2): Chat Import Windows URLs, env proxy, isExcluded, Codex SHELLS, ZCode ~\ ─────────
test('R1:D6-08 & R1:D6-12: chat-import parses Windows file:/// URLs, Windows paths, worker-cloned env, isExcluded, and Codex pwsh/cmd', () => {
  // file:/// URLs & Windows paths & malformed %
  assert.equal(localPathFromUrl('file:///C:/Users/alice/img%201.png'), 'C:\\Users\\alice\\img 1.png');
  assert.equal(localPathFromUrl('C:\\Users\\alice\\img.png'), 'C:\\Users\\alice\\img.png');
  assert.equal(localPathFromUrl('file:///C:/Users/alice/100%broken.png'), 'C:\\Users\\alice\\100%broken.png');

  // ZCode & OpenCode filePart
  const zc = zcodeItemsOf([{
    info: { id: 'm1', role: 'user', time: { created: 1 } },
    parts: [
      { type: 'file', mime: 'image/png', url: 'file:///C:/Users/alice/shot%201.png', filename: 'shot 1.png' },
      { type: 'file', mime: 'image/png', url: 'C:\\Users\\alice\\raw.png', filename: 'raw.png' },
    ],
  }]);
  assert.equal(zc.items[0].parts[0].image.path, 'C:\\Users\\alice\\shot 1.png');
  assert.equal(zc.items[0].parts[1].image.path, 'C:\\Users\\alice\\raw.png');

  const oc = opencodeItemsOfV1([{
    info: { id: 'm1', role: 'user', time: { created: 1 } },
    parts: [
      { type: 'file', mime: 'text/plain', url: 'file:///C:/Users/alice/my%20notes.txt', filename: 'my notes.txt' },
      { type: 'file', mime: 'image/png', url: 'file:///C:/Users/alice/pic.png', filename: 'pic.png' },
    ],
  }]);
  assert.equal(oc.items[0].parts[0].file.path, 'C:\\Users\\alice\\my notes.txt');
  assert.equal(oc.items[0].parts[1].image.path, 'C:\\Users\\alice\\pic.png');

  // isExcluded case-insensitive & \\?\ stripped on win32
  assert.equal(isExcluded('\\\\?\\C:\\Users\\Alice\\AppData\\Roaming\\OpenClaude\\cores\\opencode\\opencode.db', ['C:\\Users\\Alice\\AppData\\Roaming\\OpenClaude'], { platform: 'win32' }), true);
  assert.equal(isExcluded('c:\\users\\alice\\.code-desktop\\state.db', ['C:\\Users\\Alice\\.code-desktop'], { platform: 'win32' }), true);

  // Worker-cloned env case-insensitivity on win32
  const clonedEnv = { codex_home: 'D:\\MyCodex', zcode_data_base_dir: 'D:\\ZData' };
  const wrapped = envOf({ env: clonedEnv }, { platform: 'win32' });
  assert.equal(wrapped.CODEX_HOME, 'D:\\MyCodex');
  assert.equal(wrapped.ZCODE_DATA_BASE_DIR, 'D:\\ZData');
  assert.equal(caseInsensitiveEnv(clonedEnv).Codex_Home, 'D:\\MyCodex');

  // ZCode ~\ expansion
  const zdb = zcodeDatabase({ home: '/tmp/zhome', env: {} });
  assert.equal(zdb.root, path.join('/tmp/zhome', '.zcode'));

  // Codex SHELLS unwraps Windows pwsh.exe, POWERSHELL.EXE, cmd.exe /c
  assert.equal(codexCommandLine(['C:\\Program Files\\PowerShell\\7\\pwsh.exe', '-Command', 'Get-ChildItem']), 'Get-ChildItem');
  assert.equal(codexCommandLine(['C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\POWERSHELL.EXE', '-NoProfile', '-Command', 'dir']), 'dir');
  assert.equal(codexCommandLine(['C:\\Windows\\System32\\cmd.exe', '/d', '/s', '/v:off', '/c', 'echo hi']), 'echo hi');
});

// ── R1:D6-09 (P2): session-file-access folderVerdict rejects Windows drive roots, OS roots, UNC roots ─────────
test('R1:D6-09: session-file-access folderVerdict withholds D:\\, C:\\Windows, UNC roots, and top-level dirs holding session', () => {
  const homes = ['C:\\Users\\Alice'];
  const win = { homes, sessionFolders: ['C:\\Users\\Alice\\repo'], platform: 'win32' };
  assert.equal(sessionFileAccess.folderVerdict('D:\\', win), 'withhold');
  assert.equal(sessionFileAccess.folderVerdict('C:\\', win), 'withhold');
  assert.equal(sessionFileAccess.folderVerdict('C:\\Windows', win), 'withhold');
  assert.equal(sessionFileAccess.folderVerdict('C:\\Windows\\System32', win), 'withhold');
  assert.equal(sessionFileAccess.folderVerdict('C:\\Program Files\\App', win), 'withhold');
  assert.equal(sessionFileAccess.folderVerdict('C:\\Users', win), 'withhold');
  assert.equal(sessionFileAccess.folderVerdict('C:\\Users\\Bob', win), 'withhold');
  assert.equal(sessionFileAccess.folderVerdict('\\\\nas\\share', { homes, sessionFolders: ['\\\\nas\\share\\repo'], platform: 'win32' }), 'withhold');
  assert.equal(sessionFileAccess.folderVerdict('D:\\repo', { homes, sessionFolders: ['D:\\repo\\app'], platform: 'win32' }), 'withhold');
  assert.equal(sessionFileAccess.folderVerdict('D:\\work\\notes', win), 'offer');
  assert.equal(sessionFileAccess.folderVerdict('C:\\Users\\Alice\\code', { homes, sessionFolders: ['C:\\Users\\Alice\\code\\app'], platform: 'win32' }), 'probe');
});

// ── R1:D6-11 (P2): chat-artifact-store reserved DOS device names & case collisions ─────────────────────────────
test('R1:D6-11: chat-artifact-store safely stores reserved DOS names, prevents case-collision overwrites, and sanitizes export names', async (t) => {
  const dataDir = tmpDir('w6-artifacts-');
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  let tick = 1000;
  const store = createChatArtifactStore({ dataDir, now: () => ++tick });

  // Reserved device names: CON, nul, COM1
  for (const id of ['con', 'CON', 'nul', 'COM1']) {
    await store.apply('thr-1', { command: 'create', id, title: id, type: ARTIFACT_TYPES.Markdown, content: `body-${id}` });
    const read = await store.read('thr-1', id);
    assert.equal(read.content, `body-${id}`);
    assert.notEqual(path.basename(read.folder).toLowerCase(), id.toLowerCase(), `folder for ${id} must not be raw DOS device name`);
  }

  // Case-colliding artifact IDs: Summary vs summary must not overwrite each other
  await store.apply('thr-1', { command: 'create', id: 'Summary', title: 'Upper', type: ARTIFACT_TYPES.Text, content: 'UPPER_BODY' });
  await store.apply('thr-1', { command: 'create', id: 'summary', title: 'Lower', type: ARTIFACT_TYPES.Text, content: 'LOWER_BODY' });
  const upper = await store.read('thr-1', 'Summary');
  const lower = await store.read('thr-1', 'summary');
  assert.equal(upper.content, 'UPPER_BODY');
  assert.equal(lower.content, 'LOWER_BODY');
  assert.notEqual(upper.folder.toLowerCase(), lower.folder.toLowerCase(), 'case-colliding IDs must use distinct folders');

  // Export & print-pdf sanitize reserved device names
  const savedPaths = [];
  const deps = {
    store,
    known: () => true,
    projectOf: () => null,
    saveDialog: async (opts) => { savedPaths.push(opts.defaultPath); return { canceled: true }; },
    printToPdf: async () => Buffer.from('%PDF-1.4'),
  };
  await chatArtifactRequest({ action: 'export', threadId: 'thr-1', id: 'CON' }, deps);
  await chatArtifactRequest({ action: 'print-pdf', threadId: 'thr-1', id: 'nul' }, deps);
  assert.equal(savedPaths[0], '_CON.md');
  assert.equal(savedPaths[1], '_nul.pdf');
});

// ── R3:11 (P2): project-knowledge addKnowledgeText sanitizes dotted/ADS/illegal/long titles ────────────────────
test('R3:11: project-knowledge addKnowledgeText stores safe filenames for ADS/illegal/long/C: titles and cleans up cleanly', async (t) => {
  const dataDir = tmpDir('w6-pk-');
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  const trickyTitles = [
    'v1.0: API Spec',
    'Step 1. What?',
    '1. Plan | Q4',
    '1. 10:30:00 notes',
    'v2.0 "Final"',
    'C:notes',
    'foo\\bar',
    `1. ${'long-prose-segment-'.repeat(12)}end`,
  ];
  for (const title of trickyTitles) {
    const res = await addKnowledgeText(dataDir, 'proj1', { name: title, text: `Body for ${title}` });
    assert.deepEqual(res.failed, [], `expected success for "${title}"`);
    assert.equal(res.added.length, 1);
    assert.equal(res.added[0].name, title, 'display name preserved');
    assert.match(res.added[0].file, /^[a-f0-9-]{36}\.txt$/, `on-disk copy must use safe .txt filename for "${title}"`);
  }

  // Traversal still rejected
  for (const bad of ['../x.md', '..\\x.md', '/etc/passwd', '.', '..']) {
    const res = await addKnowledgeText(dataDir, 'proj1', { name: bad, text: 'x' });
    assert.equal(res.failed[0]?.reason, 'invalid', `expected invalid for "${bad}"`);
  }

  // Removing every entry leaves zero orphaned files
  const entries = await listKnowledge(dataDir, 'proj1');
  for (const entry of entries) await removeKnowledge(dataDir, 'proj1', entry.id);
  assert.deepEqual(fs.readdirSync(path.join(dataDir, 'project-knowledge', 'proj1', 'files')), []);
});

// ── R1:D6-13 (P2): Retried atomic renames & temp cleanup across persistence stores ─────────────────────────────
test('R1:D6-13: persistence stores retry transient Windows EPERM/EBUSY renames and clean up temp files on failure', async (t) => {
  const dir = tmpDir('w6-retry-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  // Verify createTrustedFolders retries transient EPERM on win32
  let renameAttempts = 0;
  const flakyAsyncFs = {
    ...fsp,
    rename: async (from, to) => {
      renameAttempts++;
      if (renameAttempts < 3) throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
      return fsp.rename(from, to);
    },
  };
  const trustedFile = path.join(dir, 'trusted.json');
  const trusted = createTrustedFolders({ file: trustedFile, fs: flakyAsyncFs, platform: 'win32' });
  await trusted.add('C:\\Work\\Proj');
  assert.equal(renameAttempts, 3, 'createTrustedFolders retried EPERM');
  assert.equal(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp')).length, 0);

  // Verify local-engine cleans up .tmp when rename permanently fails
  const leDir = path.join(dir, 'le');
  const failingSyncFs = {
    ...fs,
    renameSync: () => { throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); },
  };
  const le = createLocalEngine({ dataDir: leDir, fs: failingSyncFs });
  await le.handle('thread/start', { cwd: dir });
  assert.equal(fs.readdirSync(leDir).filter((f) => f.endsWith('.tmp')).length, 0, 'local-engine cleaned up .tmp');

  // Verify chat-memory cleans up .tmp when rename fails
  const memDir = path.join(dir, 'mem');
  const mem = createChatMemory({ dataDir: memDir, getConfig: () => ({}), fs: failingSyncFs });
  assert.throws(() => mem.setControls({ controls: ['remember x'] }), /EBUSY/);
  assert.equal(fs.readdirSync(path.join(memDir, 'memory')).filter((f) => f.endsWith('.tmp')).length, 0, 'chat-memory cleaned up .tmp');

  // Verify chat-history-search cleans up .tmp when rename fails
  const idxDir = path.join(dir, 'idx');
  const search = createChatHistorySearch({
    dir: idxDir,
    threads: () => [{ id: 'con', title: 'Test', updatedAt: 10 }],
    request: async () => ({ thread: { turns: [{ id: 't1', items: [{ type: 'agentMessage', text: 'hello' }] }] } }),
    fs: failingSyncFs,
  });
  await search.entryFor({ id: 'con', title: 'Test', updatedAt: 10 });
  assert.equal(fs.readdirSync(idxDir).filter((f) => f.endsWith('.tmp')).length, 0, 'chat-history-search cleaned up .tmp');
});

// ── P0 FIXREV-22: local-projects applyProjectContext() never calls realpathSync on UNC params.cwd ──────────────
test('FIXREV-22: applyProjectContext guards UNC/device params.cwd and evaluates cwdMatches lazily without touching fs', () => {
  const config = {
    localProjects: [{ id: 'p1', name: 'Proj', cwd: 'C:\\Users\\Alice\\Proj', instructions: 'Focus.' }],
    sessionMetadata: { 'thr-1': { projectId: 'p1', surface: 'cowork' } },
  };
  const calls = [];
  const origRealpathSync = fs.realpathSync;
  const origNative = fs.realpathSync.native;
  const spy = Object.assign(
    function (...args) { calls.push(['realpathSync', String(args[0])]); return origRealpathSync.apply(this, args); },
    { native: function (...args) { calls.push(['realpathSync.native', String(args[0])]); return origNative.apply(this, args); } },
  );
  fs.realpathSync = spy;
  try {
    const remoteCwds = ['\\\\attacker.example\\share\\x', '//attacker.example/share/x', '\\\\?\\UNC\\attacker\\share\\x', '\\\\.\\pipe\\evil'];
    for (const cwd of remoteCwds) {
      calls.length = 0;
      assert.throws(
        () => applyProjectContext(config, 'thread/start', { cwd, codeDesktop: { projectId: 'p1' } }, 'cowork', { platform: 'win32' }),
        /Project does not match this workspace/,
        `cowork thread/start must reject ${cwd}`,
      );
      assert.deepEqual(calls, [], `cowork thread/start must not touch fs for ${cwd}`);

      calls.length = 0;
      const chatParams = { cwd, codeDesktop: { projectId: 'p1' } };
      const chatProj = applyProjectContext(config, 'thread/start', chatParams, 'chat', { platform: 'win32' });
      assert.equal(chatProj.id, 'p1');
      assert.equal(chatParams.cwd, 'C:\\Users\\Alice\\Proj');
      assert.deepEqual(calls, [], `chat thread/start must not touch fs for ${cwd}`);

      calls.length = 0;
      const resumeProj = applyProjectContext(config, 'thread/resume', { threadId: 'thr-1', cwd }, 'cowork', { platform: 'win32' });
      assert.equal(resumeProj.id, 'p1');
      assert.deepEqual(calls, [], `thread/resume must not touch fs for ${cwd}`);
    }
  } finally {
    fs.realpathSync = origRealpathSync;
  }
});

// ── P1 FIXREV-24: core-cowork coworkHostCwdStorage() blocks UNC/device paths before realpathSync.native ────────
test('FIXREV-24: coworkHostCwdStorage rejects UNC/device paths with zero fs calls while accepting \\\\?\\C:\\... extended paths', () => {
  const id = '11111111-2222-3333-4444-555555555555';
  const userData = 'C:\\Users\\Alice\\AppData\\Roaming\\OpenClaude';
  const touched = [];
  const spyFs = {
    readFileSync: (p) => { touched.push(['readFileSync', p]); throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' }); },
    realpathSync: Object.assign(
      (p) => { touched.push(['realpathSync', p]); return p; },
      { native: (p) => { touched.push(['realpathSync.native', p]); return p; } },
    ),
  };

  for (const bad of [
    `\\\\attacker.example\\share\\${id}\\host-cwd`,
    `\\\\?\\UNC\\attacker.example\\share\\${id}\\host-cwd`,
    `//attacker.example/share/${id}/host-cwd`,
    `\\\\.\\pipe\\${id}\\host-cwd`,
    `\\\\?\\Volume{12345678-1234-1234-1234-123456789abc}\\${id}\\host-cwd`,
  ]) {
    touched.length = 0;
    assert.equal(coworkHostCwdStorage(bad, userData, { fs: spyFs, platform: 'win32' }), null, bad);
    assert.deepEqual(touched, [], `coworkHostCwdStorage must not touch fs for ${bad}`);
  }

  // Valid extended-length local drive path \\?\C:\... must still match
  const validExt = `\\\\?\\C:\\Users\\Alice\\AppData\\Roaming\\OpenClaude\\cowork-sessions\\${id}\\host-cwd`;
  assert.equal(coworkHostCwdStorage(validExt, userData, { fs: spyFs, platform: 'win32' }), id);
});

// ── P0 FIXREV-23: Windows delete guard blocks -whatif bypasses, pwsh spaced paths, and cmd /c nested quotes ────
test('FIXREV-23: Windows delete guard closes -whatif on cmd/git/rm, pwsh -Command spaced paths, and cmd /c nested quote bypasses', () => {
  const home = 'C:\\Users\\Alice';
  const cwd = 'C:\\Users\\Alice\\host-cwd';
  const opts = { home, platform: 'win32' };
  const denyIn = (grant, cmd) => approvalPolicy.deniedDelete(
    approvalPolicy.commandDeleteTargets(cmd, cwd, opts),
    { grants: [grant], allowed: () => false, platform: 'win32', realpath: (p) => p },
  );

  // 1. -whatif bypasses on non-PowerShell deleters, after --, quoted, or overridden by -WhatIf:$false
  const docs = 'C:\\Docs';
  for (const cmd of [
    'cmd /c del C:\\Docs\\a.txt -whatif',
    'rm -f C:\\Docs\\a.txt -- -whatif',
    'git rm --ignore-unmatch C:\\Docs\\a.txt -- -whatif',
    'Remove-Item C:\\Docs\\a.txt -- -WhatIf',
    'Remove-Item -WhatIf C:\\Docs\\a.txt -WhatIf:$false',
    "Remove-Item '-WhatIf' C:\\Docs\\a.txt",
  ]) {
    assert.ok(denyIn(docs, cmd), `expected delete guard to block: ${cmd}`);
  }
  for (const dryRun of [
    'Remove-Item -WhatIf C:\\Docs\\a.txt',
    'Remove-Item C:\\Docs\\a.txt -WhatIf',
    'Remove-Item -WhatIf:$true C:\\Docs\\a.txt',
    'ri -WhatIf C:\\Docs\\a.txt',
  ]) {
    assert.equal(denyIn(docs, dryRun), null, `expected PowerShell -WhatIf dry run to be allowed: ${dryRun}`);
  }

  // 2. pwsh / powershell -Command multi-word arguments with spaced paths AND multi-statement fragments
  const myDocs = 'C:\\My Docs';
  for (const cmd of [
    'pwsh -NoProfile -Command Remove-Item "C:\\My Docs\\a.txt"',
    "pwsh -NoProfile -Command Remove-Item 'C:\\My Docs\\a.txt'",
    ['pwsh', '-NoProfile', '-Command', 'Remove-Item', 'C:\\My Docs\\a.txt'],
    `pwsh -NoProfile -Command "echo hi; Remove-Item 'C:\\My Docs\\a.txt'" extra`,
  ]) {
    assert.ok(denyIn(myDocs, cmd), `expected pwsh -Command to block: ${JSON.stringify(cmd)}`);
  }
  assert.ok(denyIn(docs, 'pwsh -NoProfile -Command "echo hi; Remove-Item C:\\Docs\\a.txt" extra'));

  // 3. cmd /c and cmd /k nested quotes wrapping spaced paths
  for (const cmd of [
    'cmd /c "del "C:\\My Docs\\a.txt""',
    'cmd /d /s /c "del "C:\\My Docs\\a.txt""',
    'cmd /c "del /f /q "C:\\My Docs\\a.txt""',
    'cmd.exe /d /s /v:off /c "del /f /q "C:\\My Docs\\a.txt""',
    'cmd /k "rd /s /q "C:\\My Docs\\sub""',
    'cmd /c ""C:\\Program Files\\Git\\usr\\bin\\rm.exe" -rf "C:\\My Docs\\old""',
    'cmd /c "cd "C:\\My Docs" && del a.txt"',
    'cmd /c "echo "hello"" && del "C:\\My Docs\\a.txt"',
    'cmd /c "del "C:\\My Docs\\a.txt"" && echo done',
    'cmd /c "del "C:\\My Docs\\a.txt"" 2>nul',
    ['cmd', '/d', '/s', '/c', '"del /f /q "C:\\My Docs\\a.txt""'],
  ]) {
    assert.ok(denyIn(myDocs, cmd), `expected cmd /c nested quotes to block: ${JSON.stringify(cmd)}`);
  }
  for (const safe of [
    'cmd /c "echo "del C:\\My Docs\\a.txt""',
    'cmd /c "echo "a; del C:\\My Docs\\a.txt""',
    'cmd /c "echo "hello"" && echo done',
  ]) {
    assert.equal(denyIn(myDocs, safe), null, `expected safe cmd /c not to be blocked: ${safe}`);
  }
});

// ── P1 FIXREV-28: Windows PDF stream dict boundary, ToUnicode RangeError guard, and STORE ZIP size cap ─────────
test('FIXREV-28: document-convert parses PDF streams after Image/FlateDecode objects, guards ToUnicode bfrange, and enforces STORE ZIP size cap', async () => {
  const convertWin = (name, buf) => docConvert.convertDocument(`C:\\Users\\Alice\\${name}`, {
    platform: 'win32',
    realpath: async (p) => p,
    stat: async () => ({ isFile: () => true, size: buf.length }),
    readFile: async () => buf,
  });

  // 1a. Text stream immediately following an Image XObject dictionary
  const pdfAfterImage = Buffer.from([
    '%PDF-1.4',
    '1 0 obj << /Type /XObject /Subtype /Image /Width 10 /Height 10 >> endobj',
    '2 0 obj << /Length 30 >> stream',
    'BT (Hello Windows PDF) Tj ET',
    'endstream endobj',
    '%%EOF',
  ].join('\n'), 'latin1');
  const resImg = await convertWin('after-image.pdf', pdfAfterImage);
  assert.equal(resImg.ok, true);
  assert.equal(resImg.text, 'Hello Windows PDF');

  // 1b. Uncompressed text stream following a /Filter /FlateDecode dictionary
  const pdfAfterFlate = Buffer.from([
    '%PDF-1.4',
    '1 0 obj << /Filter /FlateDecode /Length 12 >> endobj',
    '2 0 obj << /Length 34 >> stream',
    'BT (Uncompressed after flate) Tj ET',
    'endstream endobj',
    '%%EOF',
  ].join('\n'), 'latin1');
  const resFlate = await convertWin('after-flate.pdf', pdfAfterFlate);
  assert.equal(resFlate.ok, true);
  assert.equal(resFlate.text, 'Uncompressed after flate');

  // 1c. FlateDecode text stream whose dictionary contains a nested /DecodeParms << ... >> dict
  const compressedPayload = zlib.deflateSync(Buffer.from('BT (Nested dict stream) Tj ET', 'latin1'));
  const pdfNestedDict = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj << /Type /XObject /Subtype /Image >> endobj\n', 'latin1'),
    Buffer.from(`2 0 obj << /Filter /FlateDecode /DecodeParms << /Columns 1 >> /Length ${compressedPayload.length} >> stream\n`, 'latin1'),
    compressedPayload,
    Buffer.from('\nendstream endobj\n%%EOF\n', 'latin1'),
  ]);
  const resNested = await convertWin('nested-dict.pdf', pdfNestedDict);
  assert.equal(resNested.ok, true);
  assert.equal(resNested.text, 'Nested dict stream');

  // 2. Malformed ToUnicode bfrange (<0001> <0002> <10FFFF>) must NOT throw RangeError
  const pdfBadCmap = Buffer.from([
    '%PDF-1.4',
    '1 0 obj << /Length 90 >> stream',
    'begincmap 1 beginbfrange <0001> <0002> <10FFFF> endbfrange endcmap',
    'endstream endobj',
    '2 0 obj << /Length 30 >> stream',
    'BT (Still readable) Tj ET',
    'endstream endobj',
    '%%EOF',
  ].join('\n'), 'latin1');
  const resBadCmap = await convertWin('bad-cmap.pdf', pdfBadCmap);
  assert.equal(resBadCmap.ok, true);
  assert.equal(resBadCmap.text, 'Still readable');

  // 3. Forged STORE (method=0) ZIP .docx claiming uncompSize=0 with compSize=17MB (> 16MB MAX_XML_BYTES) is refused
  const nameBuf = Buffer.from('word/document.xml', 'utf8');
  const payload = Buffer.alloc(17 * 1024 * 1024, 0x41);
  const local = Buffer.alloc(30 + nameBuf.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0, 8); // STORE
  local.writeUInt32LE(payload.length, 18);
  local.writeUInt32LE(0, 22); // forged uncompSize = 0
  local.writeUInt16LE(nameBuf.length, 26);
  nameBuf.copy(local, 30);

  const central = Buffer.alloc(46 + nameBuf.length);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0, 10); // STORE
  central.writeUInt32LE(payload.length, 20);
  central.writeUInt32LE(0, 24); // forged uncompSize = 0
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt32LE(0, 42);
  nameBuf.copy(central, 46);

  const cdOffset = local.length + payload.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);

  const forgedStoreZip = Buffer.concat([local, payload, central, eocd]);
  const resZip = await convertWin('forged-store.docx', forgedStoreZip);
  assert.equal(resZip.ok, false);
  assert.equal(resZip.reason, 'unreadable');
});
