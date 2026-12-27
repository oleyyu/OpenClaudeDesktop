import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import * as model from '../electron/chat-incognito-model.mjs';
import { enforceChatReadOnly, surfaceSessions } from '../electron/surface-policy.mjs';
import zhSidebar from '../electron/i18n/zh-CN/sidebar.mjs';

const app = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(app, file), 'utf8');

let server, Shell, Frame, Cds, I18n, CodeStart, Titlebar;
before(async () => {
  server = await createServer({
    configFile: false,
    root: app,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  Shell = await server.ssrLoadModule('/src/source-incognito-shell.jsx');
  Frame = await server.ssrLoadModule('/src/frame-sidebar-host.jsx');
  Cds = await server.ssrLoadModule('/src/cds-core.mjs');
  I18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
  CodeStart = await server.ssrLoadModule('/src/source-code-start.jsx');
  Titlebar = await server.ssrLoadModule('/src/source-titlebar.jsx');
});
after(() => server?.close());

test('incognito model supports Code alongside Chat and Cowork', () => {
  assert.equal(model.isIncognitoSurface('chat'), true);
  assert.equal(model.isIncognitoSurface('cowork'), true);
  assert.equal(model.isIncognitoSurface('code'), true);
  assert.equal(model.isIncognitoSurface('other'), false);

  assert.equal(model.incognitoStart({ incognito: true }, 'code'), true);
  assert.equal(model.incognitoStart({}, 'code'), false);

  assert.deepEqual(
    model.withIncognito({ surface: 'code', environmentId: 'env-1' }, { surface: 'code', incognito: true }),
    { surface: 'code', environmentId: 'env-1', incognito: true },
  );
  assert.deepEqual(
    model.withIncognito({ surface: 'code', incognito: true }, { surface: 'code', incognito: false }),
    { surface: 'code' },
  );

  const metadata = {
    c1: { surface: 'code', incognito: true },
    c2: { surface: 'code' },
    ch1: { surface: 'chat', incognito: true },
  };
  assert.equal(model.isIncognitoSession('c1', metadata), true);
  assert.equal(model.incognitoLeft('c1', null, metadata), 'c1');
  assert.equal(model.incognitoLeft('c1', 'c2', metadata), 'c1');
  assert.equal(model.incognitoLeft('c1', 'c1', metadata), null);
  assert.deepEqual(
    model.incognitoLeftovers({ threadIds: ['c1', 'c2', 'ch1'], archivedThreadIds: [], sessionMetadata: metadata }, new Set(['ch1'])),
    ['c1'],
  );
});

test('surfaceSessions excludes incognito Code sessions without making Code read-only', () => {
  const sessions = [{ id: 'code-incog' }, { id: 'code-normal' }, { id: 'chat-incog' }, { id: 'chat-normal' }];
  const metadata = {
    'code-incog': { surface: 'code', incognito: true },
    'code-normal': { surface: 'code' },
    'chat-incog': { surface: 'chat', incognito: true },
    'chat-normal': { surface: 'chat' },
  };
  assert.deepEqual(surfaceSessions(sessions, 'code', metadata).map((s) => s.id), ['code-normal']);
  assert.deepEqual(surfaceSessions(sessions, 'chat', metadata).map((s) => s.id), ['chat-normal']);

  // Code incognito must keep full Code write/exec permissions (never forced read-only like Chat).
  const startParams = { sandbox: 'workspace-write', codeDesktop: { permissionMode: 'default' } };
  assert.equal(enforceChatReadOnly('thread/start', startParams, { surface: 'code', metadata }), false);
  assert.equal(startParams.sandbox, 'workspace-write');
  assert.equal(startParams.codeDesktop.permissionMode, 'default');
});

test('backend fork and /btw side-sessions inherit incognito and track live ownership', () => {
  const sessionOps = read('electron/session-operations.cjs');
  assert.match(sessionOps, /const parentIncognito = config\.sessionMetadata\[threadId\]\?\.incognito === true;/);
  assert.match(sessionOps, /\.\.\.\(parentIncognito \? \{ incognito: true \} : \{\}\)/);

  const btw = read('electron/btw-sessions.cjs');
  assert.match(btw, /for \(const key of \['surface', 'projectId', 'environmentId', 'model', 'effort', 'serviceTier', 'originCwd', 'baseBranch', 'incognito'\]\)/);

  const mainCjs = read('electron/main.cjs');
  assert.match(mainCjs, /if \(result\?\.sessionMetadata\?\.incognito === true\) chatHistory\.noteLive\(result\.thread\.id, windowRegistry\.windowForSender\(e\.sender\)\);/);
  assert.match(mainCjs, /if \(started\?\.thread\?\.id && config\.sessionMetadata\?\.\[started\.thread\.id\]\?\.incognito === true\) chatHistory\.noteLive\(started\.thread\.id, windowRegistry\.windowForSender\(e\.sender\)\);/);
});

test('SourceIncognitoShell renders Code top bar, clip layout, zh-CN label, and landing notice', () => {
  const h = React.createElement;
  const renderShell = (surface) => renderToStaticMarkup(
    h(Cds.CdsRoot, { mode: 'light' },
      h(Frame.FrameSidebarHost, {
        value: {
          mode: surface,
          platform: 'mac',
          sidebarless: true,
          fullScreen: false,
          zoomFactor: 1,
          trafficLightSpacer: 70,
          toggleSidebar() {},
          peekEnter() {},
          peekLeave() {},
          history: { at: 0, length: 1, travel() {} },
          account: { name: 'User', plan: '', avatarName: 'U', menuOpen: false, openMenu() {}, setMenuOpen() {}, menuItems: null },
          homeMode: surface,
          switchMode() {},
          openSettings() {},
        },
      },
        h(Shell.SourceIncognitoShell, { active: true, surface, onExit() {}, pathname: '/new' },
          h('main', { className: 'workspace' }),
        ),
      ),
    ),
  );

  const enCode = renderShell('code');
  assert.match(enCode, /data-incognito-surface="code"/);
  assert.match(enCode, /overflow-y-clip/);
  assert.match(enCode, />Incognito code<\/span>/);
  assert.match(enCode, /aria-label="Exit incognito"/);
  assert.match(enCode, /padding:2px 8px 8px/);

  // Chat shell stays unchanged.
  const enChat = renderShell('chat');
  assert.doesNotMatch(enChat, /data-incognito-surface="code"/);
  assert.match(enChat, />Incognito chat<\/span>/);

  // Code landing notice uses session copy.
  const noticeEn = renderToStaticMarkup(h(Shell.SourceIncognitoLandingNotice, { surface: 'code' }));
  assert.match(noticeEn, /Incognito sessions stay out of your history, memory, and search/);

  assert.equal(zhSidebar['Incognito code'], '无痕代码');
  I18n.setLocale('zh-CN');
  try {
    const zhCode = renderShell('code');
    assert.match(zhCode, />无痕代码<\/span>/);
    assert.match(zhCode, /aria-label="退出无痕模式"/);

    const zhNotice = renderToStaticMarkup(h(Shell.SourceIncognitoLandingNotice, { surface: 'code' }));
    assert.match(zhNotice, /无痕会话不会出现在你的历史记录、记忆和搜索中/);
  } finally {
    I18n.setLocale('en-US');
  }
});

test('Code quiet greeting & titlebar render cleanly in Incognito Code', () => {
  const h = React.createElement;
  const greetingEn = renderToStaticMarkup(h(Cds.CdsRoot, { mode: 'light' }, h(CodeStart.SourceCodeQuietGreeting, { name: 'Alice', incognito: true })));
  assert.match(greetingEn, /You’re incognito/);

  const normalGreeting = renderToStaticMarkup(h(Cds.CdsRoot, { mode: 'light' }, h(CodeStart.SourceCodeQuietGreeting, { name: 'Alice', incognito: false })));
  assert.match(normalGreeting, /What’s up next, Alice\?/);

  // Normal Code New page titlebar shows Ghost "Use incognito" toggle + "New session" + pane toggles.
  const normalBar = renderToStaticMarkup(h(Cds.CdsRoot, { mode: 'light' },
    h(Titlebar.SourceTitlebar, {
      surface: 'code', section: 'new', session: null, onRename() {},
      onStartIncognito() {}, terminalAvailable: true, filesAvailable: true, previewAvailable: true,
    }),
  ));
  assert.match(normalBar, /aria-label="Use incognito"/);
  assert.match(normalBar, /New session/);
  assert.match(normalBar, /aria-label="Terminal"/);
  assert.match(normalBar, /aria-label="Files"/);

  // Incognito Code New page titlebar hides redundant "New session" while preserving Code pane toggles.
  const incogBar = renderToStaticMarkup(h(Cds.CdsRoot, { mode: 'light' },
    h(Titlebar.SourceTitlebar, {
      surface: 'code', section: 'new', session: null, incognito: true, onRename() {},
      terminalAvailable: true, filesAvailable: true, previewAvailable: true,
    }),
  ));
  assert.doesNotMatch(incogBar, /New session/);
  assert.match(incogBar, /aria-label="Terminal"/);
  assert.match(incogBar, /aria-label="Files"/);
  assert.match(incogBar, /aria-label="(?:Preview|Browser)"/);

  // Active Incognito Code session titlebar preserves full Code session UI (title, folder, pane toggles, View options).
  const activeIncogBar = renderToStaticMarkup(h(Cds.CdsRoot, { mode: 'light' },
    h(Titlebar.SourceTitlebar, {
      surface: 'code', section: 'new', incognito: true, onRename() {},
      session: { id: 'incog-1', name: 'Debug API', cwd: '/tmp/demo-repo' },
      terminalAvailable: true, filesAvailable: true, previewAvailable: true,
    }),
  ));
  assert.match(activeIncogBar, /Debug API/);
  assert.match(activeIncogBar, /demo-repo/);
  assert.match(activeIncogBar, /aria-label="Terminal"/);
  assert.match(activeIncogBar, /aria-label="Files"/);
  assert.match(activeIncogBar, /aria-label="View options"/);

  I18n.setLocale('zh-CN');
  try {
    const greetingZh = renderToStaticMarkup(h(Cds.CdsRoot, { mode: 'light' }, h(CodeStart.SourceCodeQuietGreeting, { name: 'Alice', incognito: true })));
    assert.match(greetingZh, /你正处于无痕模式/);
  } finally {
    I18n.setLocale('en-US');
  }
});

test('Code UI wiring: composer variant and main.jsx hooks', () => {
  const composer = read('src/source-composer.jsx');
  assert.match(composer, /<SourceComposerShell variant=\{incognito \? "incognito" : "default"\}/);

  const mainJsx = read('src/main.jsx');
  assert.match(mainJsx, /<SourceIncognitoShell active=\{incognitoShell\} surface=\{mode\}/);
  assert.match(mainJsx, /\{!artifactPreviewOpen && !\(incognitoShell && !current && mode !== "code"\) && <SourceTitlebar surface=\{mode\} incognito=\{incognitoActive\}/);
  assert.match(mainJsx, /onStartIncognito=\{isIncognitoSurface\(mode\) && !current && section === "new" && !incognitoActive && !cloudViewActive && !cloudHomeSelected \? startIncognito : undefined\}/);
  assert.match(mainJsx, /collapsed=\{effectiveCollapsed && !SESSION_POPOUT && !incognitoShell\}/);
  assert.match(mainJsx, /topLeft=\{side === 0 && !SESSION_POPOUT && !incognitoShell\}/);
  assert.match(mainJsx, /stayOnDraft=\{!current && !incognitoDraft\}/);
  assert.match(mainJsx, /<SourceCodeQuietGreeting name=\{displayName \|\| accountButton\.name\} incognito=\{incognitoDraft\} \/>/);
  assert.match(mainJsx, /<SourceIncognitoLandingNotice surface="code"/);
});
