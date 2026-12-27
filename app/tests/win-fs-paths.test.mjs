import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

import {
  filePathToUrl,
  toFileUrl,
  urlToFilePath,
  editorFileUri,
  isWindowsPath,
  isAbsHostPath,
  normalizePath,
  samePath,
  sameHostPath,
  relativeTo,
  isInsideHostRoot,
  stripTrailingHostSep,
  splitHostPath,
  joinHostPath,
  hostBasename,
  hostDirname,
} from '../src/host-path-model.mjs';

const require = createRequire(import.meta.url);
const fsPaths = require('../electron/fs-paths.cjs');

const win = { platform: 'win32' };
const mac = { platform: 'darwin' };

test('fs-paths: stripWinExtendedPrefix strips \\\\?\\ drive and \\\\?\\UNC\\ prefixes without mangling device paths', () => {
  assert.equal(fsPaths.stripWinExtendedPrefix('\\\\?\\C:\\Users\\me\\file.txt'), 'C:\\Users\\me\\file.txt');
  assert.equal(fsPaths.stripWinExtendedPrefix('//?/C:/Users/me/file.txt'), 'C:/Users/me/file.txt');
  assert.equal(fsPaths.stripWinExtendedPrefix('\\\\?\\D:\\'), 'D:\\');
  assert.equal(fsPaths.stripWinExtendedPrefix('\\\\?\\D:'), 'D:');
  assert.equal(fsPaths.stripWinExtendedPrefix('\\\\?\\UNC\\nas\\team\\ws'), '\\\\nas\\team\\ws');
  assert.equal(fsPaths.stripWinExtendedPrefix('\\\\?\\unc\\nas\\team\\ws'), '\\\\nas\\team\\ws');
  assert.equal(fsPaths.stripWinExtendedPrefix('//?/UNC/nas/team/ws'), '\\\\nas/team/ws');
  // Device paths must remain untouched so they never turn into relative paths.
  assert.equal(fsPaths.stripWinExtendedPrefix('\\\\.\\pipe\\foo'), '\\\\.\\pipe\\foo');
  assert.equal(fsPaths.stripWinExtendedPrefix('\\\\.\\PhysicalDrive0'), '\\\\.\\PhysicalDrive0');
  assert.equal(fsPaths.stripWinExtendedPrefix('\\\\?\\Volume{abc}\\x'), '\\\\?\\Volume{abc}\\x');
  assert.equal(fsPaths.stripWinExtendedPrefix('\\\\?\\GLOBALROOT\\Device\\HarddiskVolume1'), '\\\\?\\GLOBALROOT\\Device\\HarddiskVolume1');
  assert.equal(fsPaths.stripWinExtendedPrefix('\\\\?\\pipe\\foo'), '\\\\?\\pipe\\foo');
  // Normal paths unchanged.
  assert.equal(fsPaths.stripWinExtendedPrefix('C:\\Users\\me'), 'C:\\Users\\me');
  assert.equal(fsPaths.stripWinExtendedPrefix('/Users/me'), '/Users/me');
  assert.equal(fsPaths.stripWinExtendedPrefix(''), '');
  assert.equal(fsPaths.stripWinExtendedPrefix(null), '');
});

test('fs-paths: isReservedWindowsName detects DOS device names with extensions, ADS colons, and trailing dots/spaces', () => {
  for (const reserved of [
    'CON', 'con', 'Con', 'PRN', 'AUX', 'NUL',
    'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9',
    'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9',
    'con.txt', 'NUL.tar.gz', 'aux.json', 'com1.log', 'LPT9.a.b',
    'CON.', 'CON...', 'CON   ', 'NUL. . ', 'PRN .txt', 'COM2:stream', 'CON.txt   ',
  ]) {
    assert.equal(fsPaths.isReservedWindowsName(reserved), true, reserved);
  }
  for (const ok of [
    'COM0', 'COM10', 'LPT0', 'LPT10', 'CONSOLE', 'NULL', 'PRNT', 'a.CON', 'file.nul',
    'normal.txt', '.gitignore', '.', '..', '', '   ', ' CON', null, undefined, 123,
  ]) {
    assert.equal(fsPaths.isReservedWindowsName(ok), false, String(ok));
  }
});

test('fs-paths: sanitizeWindowsFilename strips illegal chars, control chars, ADS colons, trailing dots/spaces, and renames reserved names', () => {
  assert.equal(fsPaths.sanitizeWindowsFilename('a<b>c:d"e/f\\g|h?i*j\x00\x01\x1f.txt'), 'abcdefghij.txt');
  assert.equal(fsPaths.sanitizeWindowsFilename('notes.txt:Zone.Identifier'), 'notes.txtZone.Identifier');
  assert.equal(fsPaths.sanitizeWindowsFilename('report.pdf...   '), 'report.pdf');
  assert.equal(fsPaths.sanitizeWindowsFilename('CON'), '_CON');
  assert.equal(fsPaths.sanitizeWindowsFilename('con.txt'), '_con.txt');
  assert.equal(fsPaths.sanitizeWindowsFilename('NUL...  '), '_NUL');
  assert.equal(fsPaths.sanitizeWindowsFilename('CON:.txt'), '_CON.txt');
  assert.equal(fsPaths.sanitizeWindowsFilename('COM9.log '), '_COM9.log');
  assert.equal(fsPaths.sanitizeWindowsFilename('.gitignore'), '.gitignore');
  assert.equal(fsPaths.sanitizeWindowsFilename('.env. '), '.env');
  assert.equal(fsPaths.sanitizeWindowsFilename('...'), 'file');
  assert.equal(fsPaths.sanitizeWindowsFilename('..'), 'file');
  assert.equal(fsPaths.sanitizeWindowsFilename('.'), 'file');
  assert.equal(fsPaths.sanitizeWindowsFilename('<>:"/\\|?*'), 'file');
  assert.equal(fsPaths.sanitizeWindowsFilename('', 'untitled'), 'untitled');
  assert.equal(fsPaths.sanitizeWindowsFilename(null, 'CON'), '_CON');
  assert.equal(fsPaths.sanitizeWindowsFilename('   ', '???'), 'file');
});

test('fs-paths: expandHomePath expands ~, ~/, and (on Windows only) ~\\', () => {
  assert.equal(fsPaths.expandHomePath('~', { home: 'C:\\Users\\me', ...win }), 'C:\\Users\\me');
  assert.equal(fsPaths.expandHomePath('~/docs/a.txt', { home: 'C:\\Users\\me', ...win }), 'C:\\Users\\me\\docs\\a.txt');
  assert.equal(fsPaths.expandHomePath('~\\docs\\a.txt', { home: 'C:\\Users\\me', ...win }), 'C:\\Users\\me\\docs\\a.txt');
  assert.equal(fsPaths.expandHomePath('~/', { home: 'C:\\Users\\me', ...win }), 'C:\\Users\\me');
  assert.equal(fsPaths.expandHomePath('~\\', { home: 'C:\\Users\\me', ...win }), 'C:\\Users\\me');
  assert.equal(fsPaths.expandHomePath('~other/docs', { home: 'C:\\Users\\me', ...win }), '~other/docs');
  assert.equal(fsPaths.expandHomePath('C:\\work\\a.txt', { home: 'C:\\Users\\me', ...win }), 'C:\\work\\a.txt');
  // macOS: ~/ expands, ~\ is preserved literally as a relative filename.
  assert.equal(fsPaths.expandHomePath('~', { home: '/Users/me', ...mac }), '/Users/me');
  assert.equal(fsPaths.expandHomePath('~/docs/a.txt', { home: '/Users/me', ...mac }), '/Users/me/docs/a.txt');
  assert.equal(fsPaths.expandHomePath('~\\docs', { home: '/Users/me', ...mac }), '~\\docs');
  assert.equal(fsPaths.expandHomePath('', { home: '/Users/me', ...mac }), '');
});

test('fs-paths: winPathKey, sameHostPath, and isInsideRoot handle drive roots, UNC roots, \\\\?\\, mixed separators, and case', () => {
  assert.equal(fsPaths.winPathKey('\\\\?\\C:/Users/Me/Proj/', win), 'c:\\users\\me\\proj');
  assert.equal(fsPaths.winPathKey('D:\\', win), 'd:\\');
  assert.equal(fsPaths.winPathKey('d:/', win), 'd:\\');
  assert.equal(fsPaths.winPathKey('\\\\Server\\Share', win), '\\\\server\\share\\');
  assert.equal(fsPaths.winPathKey('\\\\?\\UNC\\Server\\Share\\', win), '\\\\server\\share\\');
  assert.equal(fsPaths.winPathKey('\\\\Server\\Share\\Dir\\', win), '\\\\server\\share\\dir');
  assert.equal(fsPaths.winPathKey('/Users/Me/Proj/', mac), '/Users/Me/Proj');
  assert.equal(fsPaths.winPathKey('/', mac), '/');

  assert.equal(fsPaths.sameHostPath('C:\\Users\\Me\\Proj\\', 'c:/users/me/proj', win), true);
  assert.equal(fsPaths.sameHostPath('\\\\?\\C:\\Users\\Me', 'c:\\users\\me\\', win), true);
  assert.equal(fsPaths.sameHostPath('D:\\', 'd:/', win), true);
  assert.equal(fsPaths.sameHostPath('\\\\?\\UNC\\NAS\\Share', '//nas/share/', win), true);
  assert.equal(fsPaths.sameHostPath('/Users/Me', '/Users/me', mac), false);
  assert.equal(fsPaths.sameHostPath('/Users/Me/', '/Users/Me', mac), true);
  assert.equal(fsPaths.sameHostPath('', '', win), false);

  // isInsideRoot(target, root, opts) — target first, root second!
  assert.equal(fsPaths.isInsideRoot('D:\\proj\\a.txt', 'D:\\', win), true);
  assert.equal(fsPaths.isInsideRoot('d:/proj/a.txt', 'D:\\', win), true);
  assert.equal(fsPaths.isInsideRoot('D:\\', 'D:\\', win), true);
  assert.equal(fsPaths.isInsideRoot('C:\\proj\\a.txt', 'D:\\', win), false);
  assert.equal(fsPaths.isInsideRoot('\\\\?\\C:\\Repo\\src\\a.ts', 'c:/repo/', win), true);
  assert.equal(fsPaths.isInsideRoot('C:\\Repository\\a.ts', 'C:\\Repo', win), false);
  assert.equal(fsPaths.isInsideRoot('C:\\Repo\\..\\Other\\a.ts', 'C:\\Repo', win), false);
  assert.equal(fsPaths.isInsideRoot('\\\\NAS\\Share\\sub\\a.ts', '\\\\nas\\share', win), true);
  assert.equal(fsPaths.isInsideRoot('\\\\NAS\\Share2\\a.ts', '\\\\nas\\share', win), false);
  assert.equal(fsPaths.isInsideRoot('relative\\a.ts', 'C:\\Repo', win), false);
  // macOS exact
  assert.equal(fsPaths.isInsideRoot('/etc/hosts', '/', mac), true);
  assert.equal(fsPaths.isInsideRoot('/', '/', mac), true);
  assert.equal(fsPaths.isInsideRoot('/a/b', '/a', mac), true);
  assert.equal(fsPaths.isInsideRoot('/A/b', '/a', mac), false);
  assert.equal(fsPaths.isInsideRoot('/ab/c', '/a', mac), false);
});

test('fs-paths: realFormSync and realForm prefer realpathSync.native on Windows, strip \\\\?\\, and resolve nonexistent leaves via ancestor', async () => {
  // Mocked Windows: 8.3 short name + \\?\ prefix + missing nested leaf.
  let usedNative = false;
  const resolveMock = (p) => {
    if (p === 'C:\\Users\\RUNNER~1\\proj') return '\\\\?\\C:\\Users\\runneradmin\\proj';
    if (p === 'C:\\Users\\RUNNER~1') return '\\\\?\\C:\\Users\\runneradmin';
    throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
  };
  const realpathSync = (p) => resolveMock(p);
  realpathSync.native = (p) => { usedNative = true; return resolveMock(p); };
  const fsModule = { realpathSync };

  assert.equal(
    fsPaths.realFormSync('C:\\Users\\RUNNER~1\\proj\\new-dir\\file.txt', { ...win, fsModule }),
    'C:\\Users\\runneradmin\\proj\\new-dir\\file.txt',
  );
  assert.equal(usedNative, true, 'prefers realpathSync.native on win32');

  // Fallback when .native is absent.
  assert.equal(
    fsPaths.realFormSync('\\\\?\\C:\\Users\\RUNNER~1\\proj\\sub.txt', { ...win, fsModule: { realpathSync: resolveMock } }),
    'C:\\Users\\runneradmin\\proj\\sub.txt',
  );

  // Async realForm with mocked fsPromises.
  const fsPromises = { realpath: async (p) => resolveMock(p) };
  assert.equal(
    await fsPaths.realForm('C:\\Users\\RUNNER~1\\proj\\nested\\leaf.txt', { ...win, fsPromises }),
    'C:\\Users\\runneradmin\\proj\\nested\\leaf.txt',
  );

  // Unresolvable drive terminates cleanly without looping.
  assert.equal(
    fsPaths.realFormSync('Z:\\missing\\a.txt', { ...win, fsModule }),
    'Z:\\missing\\a.txt',
  );
  assert.equal(
    await fsPaths.realForm('Z:\\missing\\a.txt', { ...win, fsPromises }),
    'Z:\\missing\\a.txt',
  );

  // Real filesystem test on host (symlinks + missing leaf).
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'realform-'));
  try {
    const targetDir = path.join(root, 'target');
    const linkDir = path.join(root, 'link');
    await fsp.mkdir(targetDir);
    await fsp.symlink(targetDir, linkDir);
    const realTarget = await fsp.realpath(targetDir);
    assert.equal(fsPaths.realFormSync(path.join(linkDir, 'a', 'b.txt')), path.join(realTarget, 'a', 'b.txt'));
    assert.equal(await fsPaths.realForm(path.join(linkDir, 'a', 'b.txt')), path.join(realTarget, 'a', 'b.txt'));
  } finally {
    await fsp.rm(root, { recursive: true, force: true });
  }
});

test('fs-paths: stripBom and decodeTextWithBom handle UTF-8, UTF-16 LE, and UTF-16 BE BOMs', () => {
  assert.equal(fsPaths.stripBom('\uFEFFhello'), 'hello');
  assert.equal(fsPaths.stripBom('hello'), 'hello');
  assert.equal(fsPaths.stripBom('\uFEFF'), '');
  assert.equal(fsPaths.stripBom('a\uFEFFb'), 'a\uFEFFb');
  assert.equal(fsPaths.stripBom(null), '');

  const sample = 'Hello 世界 😀';
  const utf8Plain = Buffer.from(sample, 'utf8');
  const utf8Bom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), utf8Plain]);
  const utf16LeBom = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(sample, 'utf16le')]);
  const utf16BeBody = Buffer.from(sample, 'utf16le');
  utf16BeBody.swap16();
  const utf16BeBom = Buffer.concat([Buffer.from([0xfe, 0xff]), utf16BeBody]);

  assert.equal(fsPaths.decodeTextWithBom(utf8Plain), sample);
  assert.equal(fsPaths.decodeTextWithBom(utf8Bom), sample);
  assert.equal(fsPaths.decodeTextWithBom(utf16LeBom), sample);
  assert.equal(fsPaths.decodeTextWithBom(utf16BeBom), sample);
  assert.equal(fsPaths.decodeTextWithBom(Buffer.from([0xef, 0xbb, 0xbf])), '');
  assert.equal(fsPaths.decodeTextWithBom(Buffer.from([0xff, 0xfe])), '');
  assert.equal(fsPaths.decodeTextWithBom(Buffer.from([0xfe, 0xff])), '');
  assert.equal(fsPaths.decodeTextWithBom(Buffer.alloc(0)), '');
  assert.equal(fsPaths.decodeTextWithBom('\uFEFFplain'), 'plain');
  assert.equal(fsPaths.decodeTextWithBom(null), '');
  // Subarray with non-zero byteOffset into larger ArrayBuffer.
  const padded = Buffer.concat([Buffer.from([0x00, 0x00]), utf8Bom, Buffer.from([0x00])]);
  const slice = new Uint8Array(padded.buffer, padded.byteOffset + 2, utf8Bom.length);
  assert.equal(fsPaths.decodeTextWithBom(slice), sample);
});

test('host-path-model: filePathToUrl and urlToFilePath round-trip Windows drive, UNC, and POSIX paths with special chars', () => {
  const cases = [
    ['C:\\Users\\me\\100% #1?a 中文.png', 'file:///C:/Users/me/100%25%20%231%3Fa%20%E4%B8%AD%E6%96%87.png'],
    ['C:\\', 'file:///C:/'],
    ['\\\\server\\share\\my dir\\a #1?.txt', 'file://server/share/my%20dir/a%20%231%3F.txt'],
    ['/Users/me/100% #1?a 中文.png', 'file:///Users/me/100%25%20%231%3Fa%20%E4%B8%AD%E6%96%87.png'],
    ['/Users/me/simple.txt', 'file:///Users/me/simple.txt'],
  ];
  for (const [nativePath, expectedUrl] of cases) {
    assert.equal(filePathToUrl(nativePath), expectedUrl, nativePath);
    assert.equal(urlToFilePath(expectedUrl), nativePath, expectedUrl);
  }
  assert.equal(filePathToUrl('\\\\?\\C:\\Users\\me\\a b.txt'), 'file:///C:/Users/me/a%20b.txt');
  assert.equal(filePathToUrl('\\\\?\\UNC\\srv\\sh\\a b.txt'), 'file://srv/sh/a%20b.txt');
  assert.equal(toFileUrl('c:/Users/me/100%.txt'), 'file:///C:/Users/me/100%25.txt');

  // urlToFilePath edge cases.
  assert.equal(urlToFilePath('file:///C:/foo%20bar'), 'C:\\foo bar');
  assert.equal(urlToFilePath('file://localhost/C:/foo%20bar'), 'C:\\foo bar');
  assert.equal(urlToFilePath('file:///C%3A/foo%20bar'), 'C:\\foo bar');
  assert.equal(urlToFilePath('file:///Users/me/foo%20bar'), '/Users/me/foo bar');
  assert.equal(urlToFilePath('file://localhost/Users/me/foo%20bar'), '/Users/me/foo bar');
  assert.equal(urlToFilePath('file:///'), '/');
  assert.equal(urlToFilePath('file:///C:/a%2Fb.txt'), null);
  assert.equal(urlToFilePath('file:///C:/a%5Cb.txt'), null);
  assert.equal(urlToFilePath('file:///Users/me/a%5Cb.txt'), '/Users/me/a\\b.txt');
  assert.equal(urlToFilePath('https://example.com/a'), null);
  assert.equal(urlToFilePath('file:///C:/%ZZ'), null);
  assert.equal(urlToFilePath(''), null);
});

test('host-path-model: editorFileUri builds valid Windows and POSIX editor URIs', () => {
  assert.equal(editorFileUri('vscode', 'C:\\path\\to\\file.js', 10, 2), 'vscode://file/C:/path/to/file.js:10:2');
  assert.equal(editorFileUri('vscode://', 'C:\\path\\to\\file.js', 10, 2), 'vscode://file/C:/path/to/file.js:10:2');
  assert.equal(editorFileUri('cursor', 'C:\\my dir\\a #1?%.js', 10), 'cursor://file/C:/my%20dir/a%20%231%3F%25.js:10');
  assert.equal(editorFileUri('vscode', 'C:\\path\\to\\file.js'), 'vscode://file/C:/path/to/file.js');
  assert.equal(editorFileUri('vscode', '\\\\?\\C:\\path\\to\\file.js', 4, 1), 'vscode://file/C:/path/to/file.js:4:1');
  assert.equal(editorFileUri('vscode', '\\\\srv\\share\\a b.js', 3, 2), 'vscode://file//srv/share/a%20b.js:3:2');
  // macOS POSIX preserved.
  assert.equal(editorFileUri('vscode', '/Users/me/path/to/file.js', 10, 2), 'vscode://file/Users/me/path/to/file.js:10:2');
  assert.equal(editorFileUri('vscode://', '/Users/me/my file #1?.js', 10), 'vscode://file/Users/me/my%20file%20%231%3F.js:10');
  assert.equal(editorFileUri('vscode', '/Users/me/file.js', 0, 2), 'vscode://file/Users/me/file.js');
  assert.equal(editorFileUri('vscode', '/Users/me/file.js', null, 5), 'vscode://file/Users/me/file.js');
});

test('host-path-model: isWindowsPath, isAbsHostPath, sameHostPath, isInsideHostRoot, stripTrailingHostSep, splitHostPath, joinHostPath, hostBasename, hostDirname', () => {
  // isWindowsPath
  assert.equal(isWindowsPath('C:\\Users\\me'), true);
  assert.equal(isWindowsPath('c:/Users/me'), true);
  assert.equal(isWindowsPath('\\\\srv\\share\\a'), true);
  assert.equal(isWindowsPath('\\\\?\\C:\\a'), true);
  assert.equal(isWindowsPath('/Users/me/a'), false);
  assert.equal(isWindowsPath('/Users/me/a\\b', false), false);
  assert.equal(isWindowsPath('src\\a.ts', true), true);
  assert.equal(isWindowsPath('src\\a.ts', false), false);

  // isAbsHostPath
  assert.equal(isAbsHostPath('C:\\a'), true);
  assert.equal(isAbsHostPath('c:/a'), true);
  assert.equal(isAbsHostPath('\\\\srv\\share'), true);
  assert.equal(isAbsHostPath('/Users/me'), true);
  assert.equal(isAbsHostPath('\\Windows', true), true);
  assert.equal(isAbsHostPath('\\Windows', false), false);
  assert.equal(isAbsHostPath('C:rel'), false);
  assert.equal(isAbsHostPath('rel/path'), false);

  // sameHostPath (accepts boolean, { windows }, { platform }, or auto)
  assert.equal(sameHostPath('C:\\Users\\Me\\Proj\\', 'c:/users/me/proj', true), true);
  assert.equal(sameHostPath('C:\\Users\\Me\\Proj', 'c:/users/me/proj'), true);
  assert.equal(sameHostPath('\\\\?\\C:\\Repo\\', 'C:\\repo', { platform: 'win32' }), true);
  assert.equal(sameHostPath('D:\\', 'd:/'), true);
  assert.equal(sameHostPath('/Users/Me', '/Users/me', false), false);
  assert.equal(sameHostPath('/Users/Me/', '/Users/Me', false), true);

  // isInsideHostRoot(target, root, win) — target first, root second!
  assert.equal(isInsideHostRoot('D:\\proj\\a.ts', 'D:\\', true), true);
  assert.equal(isInsideHostRoot('d:/proj/a.ts', 'D:\\'), true);
  assert.equal(isInsideHostRoot('D:\\', 'D:\\'), true);
  assert.equal(isInsideHostRoot('C:\\Repository\\a.ts', 'C:\\Repo'), false);
  assert.equal(isInsideHostRoot('\\\\?\\C:\\Repo\\src\\a.ts', 'c:/repo/'), true);
  assert.equal(isInsideHostRoot('\\\\srv\\share\\sub\\a.ts', '\\\\SRV\\Share'), true);
  assert.equal(isInsideHostRoot('/etc/hosts', '/', false), true);
  assert.equal(isInsideHostRoot('/', '/', false), true);
  assert.equal(isInsideHostRoot('/A/b', '/a', false), false);
  assert.equal(isInsideHostRoot('C:\\a', '/a', false), false);

  // stripTrailingHostSep
  assert.equal(stripTrailingHostSep('C:\\Users\\me\\'), 'C:\\Users\\me');
  assert.equal(stripTrailingHostSep('C:\\'), 'C:\\');
  assert.equal(stripTrailingHostSep('C:/'), 'C:/');
  assert.equal(stripTrailingHostSep('C:\\\\\\'), 'C:\\');
  assert.equal(stripTrailingHostSep('\\\\srv\\share\\sub\\'), '\\\\srv\\share\\sub');
  assert.equal(stripTrailingHostSep('/Users/me//', false), '/Users/me');
  assert.equal(stripTrailingHostSep('/', false), '/');
  assert.equal(stripTrailingHostSep('/a/b\\', false), '/a/b\\');

  // splitHostPath
  assert.deepEqual(splitHostPath('C:\\Users\\me\\a.ts'), ['C:', 'Users', 'me', 'a.ts']);
  assert.deepEqual(splitHostPath('\\\\?\\C:/Users/me/a.ts'), ['C:', 'Users', 'me', 'a.ts']);
  assert.deepEqual(splitHostPath('/Users/me/a.ts', false), ['Users', 'me', 'a.ts']);
  assert.deepEqual(splitHostPath('a\\b/c', false), ['a\\b', 'c']);
  assert.deepEqual(splitHostPath('a\\b/c', true), ['a', 'b', 'c']);
  assert.deepEqual(splitHostPath(''), []);

  // joinHostPath
  assert.equal(joinHostPath('C:\\Users\\me', 'proj/src/../a.ts'), 'C:\\Users\\me\\proj\\a.ts');
  assert.equal(joinHostPath('C:\\', 'a.ts'), 'C:\\a.ts');
  assert.equal(joinHostPath('C:\\Users\\me', 'D:\\other\\a.ts'), 'D:\\other\\a.ts');
  assert.equal(joinHostPath('\\\\srv\\share', 'sub\\a.ts'), '\\\\srv\\share\\sub\\a.ts');
  assert.equal(joinHostPath('/Users/me', 'src/../a.ts', false), '/Users/me/a.ts');
  assert.equal(joinHostPath('src', 'a\\b.ts', true), 'src\\a\\b.ts');

  // hostBasename & hostDirname
  assert.equal(hostBasename('C:\\Users\\me\\a.ts'), 'a.ts');
  assert.equal(hostBasename('C:\\Users\\me\\'), 'me');
  assert.equal(hostBasename('C:\\'), '');
  assert.equal(hostBasename('\\\\?\\C:\\Users\\me\\a.ts'), 'a.ts');
  assert.equal(hostBasename('\\\\srv\\share\\a.ts'), 'a.ts');
  assert.equal(hostBasename('/Users/me/a.ts', false), 'a.ts');
  assert.equal(hostBasename('/', false), '');
  assert.equal(hostBasename('a\\b', false), 'a\\b');

  assert.equal(hostDirname('C:\\Users\\me\\a.ts'), 'C:\\Users\\me');
  assert.equal(hostDirname('C:\\a.ts'), 'C:\\');
  assert.equal(hostDirname('C:\\'), '');
  assert.equal(hostDirname('\\\\?\\C:\\Users\\me\\a.ts'), 'C:\\Users\\me');
  assert.equal(hostDirname('\\\\srv\\share\\dir\\a.ts'), '\\\\srv\\share\\dir');
  assert.equal(hostDirname('\\\\srv\\share\\a.ts'), '\\\\srv\\share');
  assert.equal(hostDirname('\\\\srv\\share'), '');
  assert.equal(hostDirname('/Users/me/a.ts', false), '/Users/me');
  assert.equal(hostDirname('/a.ts', false), '/');
  assert.equal(hostDirname('/', false), '');
  assert.equal(hostDirname('a\\b', false), '');
  assert.equal(hostDirname('a\\b', true), 'a');
});

test('host-path-model: FIXREV-05 UNC .. and . collapsing to share root strip trailing backslash consistently', () => {
  assert.equal(normalizePath('\\\\server\\share\\a\\..', true), '\\\\server\\share');
  assert.equal(normalizePath('\\\\server\\share\\.', true), '\\\\server\\share');
  assert.equal(normalizePath('\\\\server\\share\\a\\b\\..\\..', true), '\\\\server\\share');
  assert.equal(normalizePath('\\\\server\\share\\a\\..\\b', true), '\\\\server\\share\\b');
  assert.equal(sameHostPath('\\\\server\\share', '\\\\server\\share\\a\\..', true), true);
  assert.equal(samePath('\\\\server\\share', '\\\\server\\share\\a\\..', true), true);
  assert.equal(isInsideHostRoot('\\\\server\\share', '\\\\server\\share\\a\\..', true), true);
  assert.equal(isInsideHostRoot('\\\\server\\share\\a\\..', '\\\\server\\share', true), true);
  assert.equal(relativeTo('\\\\server\\share\\a\\..', '\\\\server\\share', true), '');
  assert.equal(joinHostPath('\\\\server\\share\\a', '..', true), '\\\\server\\share');
});

test('host-path-model: FIXREV-38 sameHostPath respects explicit { windows: false } / { platform: darwin } on Win32 hosts', () => {
  const savedNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    value: { platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
    configurable: true,
  });
  try {
    assert.equal(sameHostPath('/tmp/a\\b', '/tmp/A/b', { windows: false }), false);
    assert.equal(sameHostPath('/tmp/a\\b', '/tmp/A/b', { platform: 'darwin' }), false);
    assert.equal(sameHostPath('/tmp/a\\b', '/tmp/a\\b', { windows: false }), true);
    assert.equal(sameHostPath('/a/b', '\\a\\b', { windows: false }), false);
    assert.equal(sameHostPath('//server/share/a', '//SERVER/SHARE/A', { windows: false }), false);
    // Drive-letter paths still compare as Windows paths, and omitted options still use Win32 host default.
    assert.equal(sameHostPath('C:\\Users\\Me', 'c:/users/me', { windows: false }), true);
    assert.equal(sameHostPath('//server/share/a', '//SERVER/SHARE/A'), true);
  } finally {
    if (savedNav) Object.defineProperty(globalThis, 'navigator', savedNav);
    else delete globalThis.navigator;
  }
});
