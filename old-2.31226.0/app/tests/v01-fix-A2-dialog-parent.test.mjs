// v01-fix A2 F9: desktop:call's file and folder pickers (Add files or photos, Open File…, the session folder, Export
// conversation, Workflow pick, worktree folder, extension pack import, Cowork folders and Cowork files) were parented
// to `win`, the last focused main window, so a picker asked for from a pane popout (side chat, /btw) opened on the main
// window, which may be hidden or on another display. They now open on the window that asked, else on the main window.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
const start = main.indexOf('ipcMain.handle("desktop:call", async (e, action, p = {}) => {');
const end = main.indexOf('\n  });\n', start);
const handler = main.slice(start, end);

test('no desktop:call dialog is parented to the bare main window', () => {
  assert.ok(start > 0 && end > start, 'the desktop:call handler');
  assert.doesNotMatch(handler, /dialog\.show(?:Open|Save)Dialog\(win\b/);
  assert.doesNotMatch(handler, /window: \(\) => win\b/);
  for (const action of ['attachments', 'open-file-dialog', 'folder', 'slash-export', 'workflow-pick', 'desktop-worktree-folder', 'extensions', 'cowork-folders', 'cowork-settings']) {
    const at = handler.indexOf(`case "${action}":`);
    assert.ok(at > 0, action);
    const next = handler.indexOf('\n      case ', at + 1);
    assert.match(handler.slice(at, next), /senderWindow/, `${action} opens on the window that asked`);
  }
});

test('senderWindow is the requesting window, else the main window', () => {
  const text = /\n    const senderWindow = (\(\) => \{[^\n]*\});\n/.exec(handler)?.[1];
  assert.ok(text, 'senderWindow');
  const pane = { isDestroyed: () => false }, gone = { isDestroyed: () => true }, mainWindow = { isDestroyed: () => false };
  const owners = new Map([['pane-contents', pane], ['gone-contents', gone]]);
  const BrowserWindow = { fromWebContents: (contents) => owners.get(contents) ?? null };
  const make = (sender) => new Function('BrowserWindow', 'e', 'win', `return ${text};`)(BrowserWindow, { sender }, mainWindow);
  assert.equal(make('pane-contents')(), pane);
  assert.equal(make('gone-contents')(), mainWindow);
  assert.equal(make('unknown-contents')(), mainWindow);
});
