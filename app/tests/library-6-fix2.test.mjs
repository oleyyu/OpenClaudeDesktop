// claude-6.28899.6-1to1-20261130 library lane, fix pass 2: the verifier's findings (archived header menu, knowledge
// thumbnail at-once wrapper, row-menu focus rescue, knowledge failed-load retry). Source / generated-text checks against
// the official 6.28899.6 chunks they port.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const local = file => fs.readFileSync(path.join(app, file), 'utf8');
const official = file => fs.readFileSync(path.join(app, '../reference/snapshots/claude-6.28899.6-20261130/ion-dist/assets/v1', file), 'utf8');

test('library-15: an archived project header menu opens with Unarchive, no separator before it (6.28899.6 shared-18 VG)', () => {
  assert.ok(official('shared-18-D9aEQHpt.js').includes('(!!l||n||a!==null)&&T(W.Separator'));
  const adapters = local('src/source-chat-projects-v4-adapters.jsx');
  // web-live-482626c0a9 shared-27-DL5ZeG7Y.js#Cg: Unarchive carries data-testid="unarchive-project-trigger" (was: without data-testid)
  assert.ok(adapters.includes('? <CdsDropdown.Item data-testid="unarchive-project-trigger" onClick={() => host.unarchive()}>{t(\'Unarchive\')}</CdsDropdown.Item>'));
  assert.ok(!adapters.includes('<CdsDropdown.Separator /><CdsDropdown.Item data-testid="unarchive-project-trigger" onClick={() => host.unarchive()}'));
});

test('library-18: the knowledge thumbnail wrapper is p("relative",(A||R)&&"file-thumbnail-at-once") (6.28899.6 shared-31 wg)', () => {
  assert.ok(official('shared-31-BVA5hc9B.js').includes('W=(A||R)&&"file-thumbnail-at-once",G=J1($,6,W)?K1($,6,W,p("relative",W))'));
  const gen = local('src/generated/chat-knowledge-v4/shared-36.mjs');
  assert.match(gen, /showsAtOnce: __A,/);
  assert.match(gen, /__W = \(__A \|\| __R\) && "file-thumbnail-at-once",/);
  assert.match(gen, /__G = J1\(\$, 69, __W\) \? K1\(\$, 69, __W, d\("relative", __W\)\) : \$\[70\],/);
  assert.match(gen, /f\("div", \{ "data-find-omitted": "", className: __G, children: __ae \}\)/);
  assert.match(gen, /let \$ = J9\(74\),/);
  // the loaded 6.28899.6 stylesheet carries the rule the class switches on
  assert.ok(local('public/assets/v1/shared-styles-DyIGYKNa.css').includes('.file-thumbnail-at-once .file-thumbnail-fade-in{animation:none}'));
});

test('library-04: the row-menu focus rescue is a layout effect and calls shared-frame Co after moving focus (6.28899.6 c81b81a95 a)', () => {
  const c81 = official('c81b81a95-DPMuLUkJ.js');
  assert.ok(c81.includes('import{_o as e,bo as t}from"./vendor-frame-Dy-urf5a.js"') && c81.includes('n(t);return}') && c81.includes('e(d,f),u}'));
  const src = local('src/source-row-menu-6.jsx');
  const rescue = src.slice(src.indexOf('function useRowMenuFocusRescue('), src.indexOf('export function RowMenuFocusRescue('));
  assert.match(rescue, /useLayoutEffect\(\(\) => \{/);
  assert.ok(!/\buseEffect\(/.test(rescue));
  assert.match(rescue, /swallowHeldEnter\(doc\); return; \}/);
  assert.match(src, /let until = performance\.now\(\) \+ 500;/);
});

test('library-25: the failed-load card uses the ported Le / Ut / Ie retry pieces (6.28899.6 c52b32660 Ge, c2f8a30d3)', () => {
  const c52 = official('c52b32660-CdTHYhl8.js');
  assert.ok(c52.includes('focusAfter:C'));
  assert.ok(official('c2f8a30d3-BVrZOruG.js').includes('m=n(!c&&!u,p)||l>d,h=m?l:"quiet",g=m?"alert":void 0'));
  const src = local('src/source-project-knowledge.jsx');
  assert.ok(src.includes('<KnowledgeLoadAlert pressed={pressed}>{t(KNOWLEDGE_COPY.loadFailed)}</KnowledgeLoadAlert>'));
  assert.ok(src.includes('<KnowledgeRetryButton pressed={pressed} focusAfter={addFilesButtonRef} />'));
  assert.ok(src.includes("busyLabel: phase === 'running' ? t(KNOWLEDGE_COPY.retrying) : undefined"));
  assert.ok(src.includes("<span key={loud ? failedRetries : 'quiet'} role={loud ? 'alert' : undefined}"));
  assert.ok(!src.includes("role={retrying ? undefined : 'alert'}"));
});
