const vscode = require('vscode');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const dir = path.join(os.tmpdir(), 'openclaude-vscode-' + process.getuid());
const file = path.join(dir, 'context-' + randomUUID() + '.json');
let enabled = false,
  timer,
  bar;

function selection() {
  const editor = vscode.window.activeTextEditor;
  const uri = editor?.document.uri;
  if (!vscode.workspace.isTrusted || uri?.scheme !== 'file' || vscode.env.remoteName) return null;
  const folder = vscode.workspace.getWorkspaceFolder(uri);
  if (!folder || folder.uri.scheme !== 'file') return null;
  const root = fs.realpathSync(folder.uri.fsPath);
  const relative = path.relative(root, fs.realpathSync(uri.fsPath));
  if (!relative || relative.split(path.sep)[0] === '..' || path.isAbsolute(relative)) return null;
  const { start, end } = editor.selection;
  return {
    root,
    relative,
    start: start.line + 1,
    end: Math.max(start.line + 1, end.line + (end.character ? 1 : 0)),
    at: Date.now(),
  };
}

function refresh() {
  if (!enabled) return;
  try {
    const entry = selection();
    if (!entry) {
      fs.rmSync(file, { force: true });
      return;
    }
    const tmp = file + '.' + randomUUID();
    fs.writeFileSync(tmp, JSON.stringify(entry), { flag: 'wx', mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch {
    try {
      fs.rmSync(file, { force: true });
    } catch {}
  }
}
function stop() {
  if (!enabled) return;
  enabled = false;
  clearInterval(timer);
  bar.hide();
  try {
    fs.rmSync(file, { force: true });
  } catch {}
}
function activate(context) {
  bar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  bar.text = '$(broadcast) OpenClaude';
  bar.tooltip = 'Stop sharing file paths and line numbers with OpenClaude';
  bar.command = 'openclaude.shareEditor';
  context.subscriptions.push(
    bar,
    vscode.commands.registerCommand(bar.command, () => {
      if (enabled) return stop();
      if (!vscode.workspace.isTrusted || vscode.env.remoteName) {
        void vscode.window.showWarningMessage('Open a trusted local project to share editor context.');
        return;
      }
      fs.mkdirSync(dir, { mode: 0o700, recursive: true });
      const stat = fs.lstatSync(dir);
      if (!stat.isDirectory() || stat.uid !== process.getuid() || stat.mode & 0o077)
        throw new Error('OpenClaude needs a private temporary directory.');
      enabled = true;
      bar.show();
      refresh();
      timer = setInterval(refresh, 5000);
    }),
    vscode.window.onDidChangeActiveTextEditor(refresh),
    vscode.window.onDidChangeTextEditorSelection((event) => {
      if (!enabled || event.textEditor !== vscode.window.activeTextEditor) return;
      clearTimeout(debounce);
      debounce = setTimeout(refresh, 120);
    }),
  );
  let debounce;
}
module.exports = { activate, deactivate: stop };
