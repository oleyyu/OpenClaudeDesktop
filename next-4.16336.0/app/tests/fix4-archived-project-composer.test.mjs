// fix4/archived-project: an archived project's page must never carry a composer bound to another project.
// Official 4.16336.0 c71dee58b (the project page): `T=_?.archived_at!==null`; the composer block is `!T&&…` (no composer
// at all), `T&&c(je,{})` (shared-1 Mv: renders null, signals "composer_absent"), and the conversations' empty state is
// `n?fu:…` (fu: shared-123 archivedNoNew "This project is archived. No new chats can be created.").
import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { ionSource as ionSource4 } from '../scripts/official-4.16336.0.mjs';
import { localProjects, applyProjectContext } from '../electron/local-projects.mjs';
import zh from '../electron/i18n/zh-CN/index.mjs';

const app = path.resolve(import.meta.dirname, '..');
const h = React.createElement;
const read4 = prefix => fs.readFileSync(path.join(ionSource4, fs.readdirSync(ionSource4).find(file => file.startsWith(prefix + '-') && file.endsWith('.js'))), 'utf8');
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const ARCHIVED_NO_NEW = 'This project is archived. No new chats can be created.';

globalThis.document ??= { cookie: '', body: { nodeType: 1 }, head: { appendChild() {} }, createElement: () => ({ relList: { supports: () => false }, setAttribute() {}, style: {} }),
  querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {}, style: {}, getAttribute: () => null, hasAttribute: () => false } };
globalThis.window ??= { document: globalThis.document, navigator: { userAgent: 'Mozilla/5.0 (Macintosh)' }, location: { pathname: '/projects', search: '', hash: '', href: 'app://local/projects' },
  addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };

let server, page, i18n;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  i18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
  i18n.setLocale('en-US');
  page = await server.ssrLoadModule('/src/source-projects.jsx');
});
after(() => server?.close());

const never = () => new Promise(() => {});
const project = patch => ({ id: 'p1', name: 'Project 1', description: '', cwd: '/tmp/p1', createdAt: 1, updatedAt: 2, ...patch });
const detail = props => renderToStaticMarkup(h(page.ProjectDetail, { project: project(), call: never, composer: h('div', { 'data-test-composer': '' }), sessions: [], sessionMetadata: {},
  onSession() {}, onBack() {}, onUpdated() {}, onComposerMode() {}, composerMode: 'chat', initialKnowledge: { files: [], stats: null }, ...props }));

test('official 4.16336.0: the archived project page draws no composer and says no new chats can be created', () => {
  const c71 = read4('c71dee58b'), s123 = read4('shared-123'), s1 = read4('shared-1');
  assert.ok(c71.includes('T=_?.archived_at!==null;Iu(_!==void 0&&T,t)'));
  assert.ok(c71.includes('xe=J1($,40,T)?K1($,40,T,T&&c(je,{})):$[41]'));
  assert.ok(c71.includes('Z3($,42,!T&&l(d,{children:[l("div",{children:[r&&c(Ii,{placement:"bottom",onRetry:Y}),c(vr,{kind:"composer"}),c(Zp,{uuid:t,isCowork:r})'));
  assert.ok(c71.includes('emptyState:n?fu:a?.projectNoChatsMessage??pu') && c71.includes('var fu=c(du,{})'));
  assert.ok(/Mv as je[,}]/.test(c71.slice(0, 6000)) && s1.includes('function U_(){let $=J9(1),e=J0($,0)?K0($,0,[]):$[0];return w(W_,e),null}function W_(){B_("composer_absent")}'));
  assert.ok(s123.includes(`archivedNoNew:{defaultMessage:"${ARCHIVED_NO_NEW}",id:"gqWeljy/TP"}`));
  assert.equal(zh[ARCHIVED_NO_NEW], '此项目已归档，无法创建新聊天。');
});

test('SSR: an archived project page renders no composer and no Composer mode, even when one is passed in', () => {
  const html = detail({ project: project({ archivedAt: '2026-11-26T00:00:00.000Z' }), composerProjectId: 'p0' });
  assert.ok(!html.includes('data-test-composer'));
  assert.ok(text(html).includes(ARCHIVED_NO_NEW));
  // Also when the composer happens to be bound to this very project.
  assert.ok(!detail({ project: project({ archivedAt: 'T' }), composerProjectId: 'p1' }).includes('data-test-composer'));
});

test('SSR: an active project page renders the composer only while it is bound to this project', () => {
  assert.ok(detail({ composerProjectId: 'p1' }).includes('data-test-composer'));
  assert.ok(!detail({ composerProjectId: 'p0' }).includes('data-test-composer'), 'a composer bound to Project 0 must not show on Project 1');
  assert.ok(!detail({ composerProjectId: null }).includes('data-test-composer'), 'a composer bound to no project must not show on a project page');
  assert.ok(text(detail({ composerProjectId: 'p1' })).includes('Claude references the same knowledge every time you talk to it in this project.'));
});

test('main.jsx hands the project page the project its composer is bound to (a new draft only)', () => {
  const main = fs.readFileSync(path.join(app, 'src/main.jsx'), 'utf8');
  assert.equal((main.match(/<SourceProjects [^\n]*composerProjectId=\{current \? null : projectDraftId\}/g) ?? []).length, 1);
});

test('main refuses to start a session in, or open, an archived project', async (t) => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ocd-archived-')); t.after(() => fsp.rm(dir, { recursive: true, force: true }));
  const cwd = path.join(dir, 'p1'); await fsp.mkdir(cwd);
  const config = { threadIds: [], archivedThreadIds: [], localProjects: [{ id: 'p1', name: 'Project 1', cwd, createdAt: 'T', updatedAt: 'T', archivedAt: 'T' }] };
  for (const surface of ['chat', 'cowork'])
    assert.throws(() => applyProjectContext(config, 'thread/start', { cwd, codeDesktop: { surface, projectId: 'p1' } }, surface), /archived/);
  await assert.rejects(localProjects(config, { action: 'open', id: 'p1' }, { dataDir: dir }), /archived/);
  assert.equal(config.surfaceFolders, undefined, 'a refused open leaves the Cowork folder alone');
  // Unarchived, both work again.
  await localProjects(config, { action: 'unarchive', id: 'p1' }, { dataDir: dir, now: () => 'U' });
  assert.equal((await localProjects(config, { action: 'open', id: 'p1' }, { dataDir: dir, now: () => 'U' })).id, 'p1');
  assert.equal(applyProjectContext(config, 'thread/start', { cwd, codeDesktop: { projectId: 'p1' } }, 'cowork').id, 'p1');
});
