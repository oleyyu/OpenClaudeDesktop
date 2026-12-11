// ui-display-bugcheck 12-10, group g11: the Chat / Cowork start page "Project or folder" menu (D-11). In a 760x560
// window the host popup listed every project and folder unbounded (13 rows, 279px), so it did not fit under its trigger,
// flipped to the top and, at max-w-2xl (672px) from the long project names, covered the composer and the sidebar.
// The official popup (4.16336.0 c2b3e8506 ke) caps its body at six rows (maxVisibleItems: 6, stableWhileOpen) and keeps
// the browse action in its footer, so it stays under the trigger. GUI evidence (760x560 and 1324x900, Chat and Cowork):
// analysis/ui-display-bugcheck-20261210/fixes/g11/.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const APP = path.join(import.meta.dirname, '..');
const ROOT = path.join(APP, '..');
const src = (name) => fs.readFileSync(path.join(APP, 'src', name), 'utf8');
const OFFICIAL = path.join(ROOT, 'reference/snapshots/claude-4.16336.0-20261104/ion-dist/assets/v1/c2b3e8506-DDera_r-.js');

function popupTag() {
  const file = src('source-composer-folder-picker-adapters.jsx');
  const at = file.indexOf('<CdsDropdown.Popup');
  assert.ok(at >= 0, 'the folder picker popup is a CdsDropdown.Popup');
  return { file, tag: file.slice(at, file.indexOf('>\n', at) + 1) };
}

test('D-11: official ke popup props (pinned from the 4.16336.0 snapshot)', { skip: !fs.existsSync(OFFICIAL) && 'snapshot not on disk' }, () => {
  const official = fs.readFileSync(OFFICIAL, 'utf8');
  assert.match(official, /r\(h\.Popup,\{align:Ze,stableWhileOpen:!0,maxVisibleItems:6,className:\$n,onFocus:er,onMouseDown:tr,header:sr,footer:cr,/);
  assert.match(official, /Qn=Ze==="end"&&"w-96",\$n=[^;]*t\("min-w-\[var\(--anchor-width\)\] max-w-2xl",Qn\)/);
  // The browse action is a footer row, under cr's rule.
  assert.match(official, /\{kind:"action",key:"browse",optionId:e,icon:"FolderPlus",label:t,activate:r\}\):\$\[233\];v\.push\(a\)\}xn=\{bodyRows:e,footerRows:v,/);
  assert.match(official, /n\("div",\{"aria-hidden":!0,className:"mx-2\.5 my-1 h-px bg-border"\}\),Sn\.map\(Zn\)/);
});

test('D-11: the host popup caps its body at six rows and holds its side while open', () => {
  const { tag } = popupTag();
  assert.match(tag, /\bmaxVisibleItems=\{6\}/);
  assert.match(tag, /\bstableWhileOpen\b/);
  assert.match(tag, /className=\{popupAlign === "end" \? "max-w-2xl w-96" : "max-w-2xl"\}/);
});

test('D-11: the browse action is the popup footer, not a body row that scrolls away', () => {
  const { file, tag } = popupTag();
  assert.match(tag, /\bfooter=\{footer\}/);
  const footer = file.slice(file.indexOf('const footer = '), file.indexOf('return <CdsDropdown.Popup'));
  assert.match(footer, /<div aria-hidden className="mx-2\.5 my-1 h-px bg-border" \/>/);
  assert.match(footer, /icon="FolderPlus"[^\n]*browse\(\)/);
  const body = file.slice(file.indexOf('return <CdsDropdown.Popup'), file.indexOf('</CdsDropdown.Popup>'));
  assert.doesNotMatch(body, /FolderPlus/, 'no browse row left in the scrolling body');
});
