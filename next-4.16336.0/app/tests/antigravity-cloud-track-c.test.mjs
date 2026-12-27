import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import { withMemoCache } from './support/react-memo-cache.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const h = React.createElement;

// Official code-transcript stores read via useSyncExternalStore without getServerSnapshot (client-only app).
{
  const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  let dispatcher;
  renderToStaticMarkup(h(function Capture() { dispatcher = internals.H; return null; }));
  const useStore = dispatcher.useSyncExternalStore;
  dispatcher.useSyncExternalStore = (subscribe, getSnapshot, getServerSnapshot) =>
    useStore(subscribe, getSnapshot, getServerSnapshot ?? getSnapshot);
}

let server;
let CloudUi;
let StatusModel;
let StatusUi;
let LoadErrorAdapters;
let TranscriptStates;
let CodeTranscript;
let ChaptersUi;
let ChaptersModel;
let TerminalPane;
let PaneControls;
let Expansion;
let HostScope;
let LiveScope;
let CodeBlockRunner;
let MarkdownRepo;
let SsrI18n;
let WorkingLineAdapters;
let TranscriptRowsAdapters;
let CodeBlockActions;
let ForgeRef;

before(async () => {
  globalThis.desktop = {
    terminal: {
      call: async (op) => (op === 'hello' ? { backend: 'pty' } : []),
      write() {},
      onEvent() { return () => {}; },
    },
  };
  server = await createServer({
    configFile: false,
    root: ROOT,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  createRequire(path.join(ROOT, 'package.json'))('react-dom').createPortal = (children) => children;
  const gb = await server.ssrLoadModule('/src/host-growthbook.mjs');
  const nav = await server.ssrLoadModule('/src/frame-sidebar-nav-adapter.mjs');
  nav.installFrameSidebarNavHost({
    useFeatureIsOn: (key) => {
      const flag = gb.growthBookFlagKey(key);
      return Object.hasOwn(gb.HOST_GROWTHBOOK, flag) && gb.HOST_GROWTHBOOK[flag] === true;
    },
  });
  CloudUi = await server.ssrLoadModule('/src/source-antigravity-cloud.jsx');
  StatusModel = await server.ssrLoadModule('/src/transcript-status-model.mjs');
  StatusUi = await server.ssrLoadModule('/src/source-transcript-status.jsx');
  LoadErrorAdapters = await server.ssrLoadModule('/src/source-session-load-error-adapters.jsx');
  TranscriptStates = await server.ssrLoadModule('/src/source-transcript-states.jsx');
  CodeTranscript = await server.ssrLoadModule('/src/source-code-transcript.jsx');
  ChaptersUi = await server.ssrLoadModule('/src/source-chapters.jsx');
  ChaptersModel = await server.ssrLoadModule('/src/session-chapters-model.mjs');
  TerminalPane = await server.ssrLoadModule('/src/source-terminal-pane.jsx');
  PaneControls = await server.ssrLoadModule('/src/source-pane-controls.jsx');
  Expansion = await server.ssrLoadModule('/src/tool-group-expansion.mjs');
  ({ TranscriptHostScope: HostScope } = await server.ssrLoadModule('/src/transcript-host-scope.mjs'));
  ({ TranscriptLiveScopeContext: LiveScope } = await server.ssrLoadModule('/src/generated/transcript-rows/turn-mark.mjs'));
  CodeBlockRunner = await server.ssrLoadModule('/src/generated/transcript-rows/rows-c02b04696-DqOSbQOq.mjs');
  MarkdownRepo = await server.ssrLoadModule('/src/generated/code-transcript/cd535dee8-BJQrxxqK.mjs');
  WorkingLineAdapters = await server.ssrLoadModule('/src/source-working-line-adapters.jsx');
  TranscriptRowsAdapters = await server.ssrLoadModule('/src/source-transcript-rows-adapters.jsx');
  CodeBlockActions = await server.ssrLoadModule('/src/code-block-actions.mjs');
  ForgeRef = await server.ssrLoadModule('/src/source-forge-ref.jsx');
  SsrI18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
});

after(async () => {
  await server?.close();
  delete globalThis.desktop;
});

test('F053/F096: transcriptStatusPresentation & SourceTranscriptStatus honor active-session spawnLabel without showing Thinking', () => {
  const ready = { sessionKey: 'cloud:c1', ready: true, connected: true };
  const spawn = StatusModel.transcriptStatusPresentation({
    ...ready,
    running: true,
    spawnLabel: 'Connecting to Google Cloud…',
  });
  assert.equal(spawn.phase, 'running');
  assert.equal(spawn.kind, 'spawn');
  assert.equal(spawn.label, 'Connecting to Google Cloud…');
  assert.equal(spawn.busy, true);

  // Stopping, approval, disconnect, and retry still outrank spawnLabel.
  assert.equal(
    StatusModel.transcriptStatusPresentation({ ...ready, running: true, stopping: true, spawnLabel: 'Connecting…' }).phase,
    'stopping',
  );
  assert.equal(
    StatusModel.transcriptStatusPresentation({ ...ready, running: true, approvalVisible: true, spawnLabel: 'Connecting…' }).visible,
    false,
  );
  assert.equal(
    StatusModel.transcriptStatusPresentation({ ...ready, connected: false, running: true, spawnLabel: 'Connecting…' }).phase,
    'idle',
  );
  assert.equal(
    StatusModel.transcriptStatusPresentation({ ...ready, running: true, retrying: 'Rate limited', spawnLabel: 'Connecting…' }).kind,
    'retry',
  );

  // SourceTranscriptStatus with spawnLabel suppresses Thinking even when modelThinking=true in TranscriptHostScope.
  const statusHtml = renderToStaticMarkup(
    h(
      HostScope.Provider,
      { value: { sessionId: 'cloud:c1', modelThinking: true } },
      h(StatusUi.SourceTranscriptStatus, {
        sessionKey: 'cloud:c1',
        ready: true,
        connected: true,
        running: true,
        turnId: 'c1:boot',
        items: [],
        spawnLabel: 'Connecting to Google Cloud…',
      }),
    ),
  );
  assert.match(statusHtml, /data-testid="code-transcript-status"/);
  assert.match(statusHtml, /data-transcript-status="running"/);
  assert.match(statusHtml, /Connecting to Google Cloud…/);
  assert.doesNotMatch(statusHtml, />Thinking</);

  // resolveCloudSpawnLabel normalizes trailing ASCII '...' to '…' and returns null for active generation once items exist.
  assert.equal(CloudUi.resolveCloudSpawnLabel({ liveStatusText: 'Setting up environment...', itemsLength: 1 }), 'Setting up environment…');
  assert.equal(CloudUi.resolveCloudSpawnLabel({ liveStatusText: 'Generating...', itemsLength: 1 }), null);
  assert.equal(CloudUi.resolveCloudSpawnLabel({ liveStatusText: 'Working…', itemsLength: 1 }), null);
  assert.equal(CloudUi.resolveCloudSpawnLabel({ agentState: 'initializing', itemsLength: 0 }), 'Connecting to Google Cloud…');
  assert.equal(CloudUi.resolveCloudSpawnLabel({ agentState: 'authenticating', itemsLength: 0 }), 'Signing in…');
});

test('FX08: crash recovery scroll key & tool expansion adapters normalize cloud:<id> without breaking local <id>', () => {
  assert.equal(LoadErrorAdapters.codeTranscriptScrollKey('s1'), 'code:s1');
  assert.equal(LoadErrorAdapters.codeTranscriptScrollKey('cloud:c1'), 'cloud:c1');

  const gCloud = Expansion.groupExpansionKey('cloud:c1', 'g1');
  const gRaw = Expansion.groupExpansionKey('c1', 'g1');
  const gOther = Expansion.groupExpansionKey('c2', 'g1');
  const rCloud = Expansion.rowExpansionKey('cloud:c1', 'r1');
  const rRaw = Expansion.rowExpansionKey('c1', 'r1');
  const rOther = Expansion.rowExpansionKey('c2', 'r1');

  Expansion.toolGroupExpansion.set(gCloud, true);
  Expansion.toolGroupExpansion.set(gRaw, true);
  Expansion.toolGroupExpansion.set(gOther, true);
  Expansion.toolRowExpansion.set(rCloud, true);
  Expansion.toolRowExpansion.set(rRaw, true);
  Expansion.toolRowExpansion.set(rOther, true);

  LoadErrorAdapters.forgetRowExpansion('cloud:c1');

  assert.equal(Expansion.toolGroupExpansion.get(gCloud), undefined);
  assert.equal(Expansion.toolGroupExpansion.get(gRaw), undefined);
  assert.equal(Expansion.toolRowExpansion.get(rCloud), undefined);
  assert.equal(Expansion.toolRowExpansion.get(rRaw), undefined);
  assert.equal(Expansion.toolGroupExpansion.get(gOther), true);
  assert.equal(Expansion.toolRowExpansion.get(rOther), true);

  Expansion.toolGroupExpansion.forgetSession('c2');
  Expansion.toolRowExpansion.forgetSession('c2');
});

test('F061/F102/F138: SourceEmptyState forwards data-testid & className while keeping default markup unchanged', () => {
  const plain = renderToStaticMarkup(h(TranscriptStates.SourceEmptyState, { title: 'Nothing here' }));
  assert.match(plain, /^<div class="flex h-full flex-col items-center justify-center gap-md px-lg py-lg text-center source-empty-state">/);

  const custom = renderToStaticMarkup(
    h(TranscriptStates.SourceEmptyState, {
      icon: 'Cloud',
      title: 'Cloud session exited',
      body: 'Restart below.',
      'data-testid': 'antigravity-cloud-empty-exited',
      className: 'extra-cls',
    }),
  );
  assert.match(custom, /data-testid="antigravity-cloud-empty-exited"/);
  assert.match(custom, /source-empty-state extra-cls/);
  assert.match(custom, /Cloud session exited/);
});

test('F054/F061/FX03: SourceCodeTranscript normalizes prefixed scopes, bridges CodeBlockRunner & MarkdownRepo, and CodeTranscriptBoundary supports manual reset', () => {
  let observedTurnStart = null;
  let observedAwaits = null;
  let observedLiveSession = null;
  let observedRunner = null;
  let observedMarkdownRepo = null;

  function ScopeProbe() {
    observedTurnStart = WorkingLineAdapters.useTurnStartTime('c1');
    observedAwaits = TranscriptRowsAdapters.useSessionAwaitsRequest('c1');
    observedLiveSession = React.useContext(LiveScope)?.sessionId ?? null;
    observedRunner = CodeBlockRunner.r();
    observedMarkdownRepo = React.useContext(MarkdownRepo.MarkdownRepoContext);
    return h('div', { 'data-probe': 'ok' });
  }

  const fakeRunner = { run() {}, openInTerminal() {} };
  // R43: Explicit host.codeBlockActions bridges cleanly into CodeBlockRunnerContext (Cloud sessions).
  const html = renderToStaticMarkup(
    h(
      HostScope.Provider,
      { value: { sessionId: 'cloud:c1', turnStartedAt: 1700000000, awaiting: true } },
      h(
        LiveScope.Provider,
        { value: { sessionId: 'cloud:c1', liveRunningToolIds: new Set() } },
        h(
          ForgeRef.SourceForgeRepoContext.Provider,
          { value: 'Acme/WebApp' },
          h(CodeTranscript.SourceCodeTranscript, {
            sessionId: 'c1',
            items: [{ id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'hi' }] }],
            host: { codeBlockActions: fakeRunner },
            hostRow: () => true,
            renderHostRow: () => h(ScopeProbe),
          }),
        ),
      ),
    ),
  );

  assert.match(html, /data-probe="ok"/);
  assert.equal(observedTurnStart, 1700000000);
  assert.equal(observedAwaits, true);
  assert.equal(observedLiveSession, 'c1');
  assert.equal(observedRunner, fakeRunner);
  assert.deepEqual(observedMarkdownRepo, { host: 'github.com', repoSlug: 'acme/webapp' });

  // R43: Inherited Local Code CodeBlockActionsContext WITHOUT host.codeBlockActions must NOT leak into CodeBlockRunnerContext.
  let localRunner = 'unset';
  function LocalRunnerProbe() {
    localRunner = CodeBlockRunner.r();
    return null;
  }
  renderToStaticMarkup(
    h(
      CodeBlockActions.CodeBlockActionsContext.Provider,
      { value: fakeRunner },
      h(CodeTranscript.SourceCodeTranscript, {
        sessionId: 's42',
        items: [{ id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'hi' }] }],
        hostRow: () => true,
        renderHostRow: () => h(LocalRunnerProbe),
      }),
    ),
  );
  assert.equal(localRunner, null, 'Local Code transcripts must not inherit broken v4 CodeBlockRunnerContext from CodeBlockActionsContext');

  // Also verify code:<id> prefix normalization.
  let localTurnStart = null;
  function LocalProbe() {
    localTurnStart = WorkingLineAdapters.useTurnStartTime('s42');
    return null;
  }
  renderToStaticMarkup(
    h(
      HostScope.Provider,
      { value: { sessionId: 'code:s42', turnStartedAt: 1700000123 } },
      h(CodeTranscript.SourceCodeTranscript, {
        sessionId: 's42',
        items: [{ id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'hi' }] }],
        hostRow: () => true,
        renderHostRow: () => h(LocalProbe),
      }),
    ),
  );
  assert.equal(localTurnStart, 1700000123);

  // CodeTranscriptBoundary manual reset clears failure state cleanly.
  CodeTranscript.markCodeTranscriptFailed('reset-test-session', 1000);
  assert.equal(CodeTranscript.codeTranscriptRendererOn('reset-test-session', 1001), false);
  CodeTranscript.clearCodeTranscriptFailure('reset-test-session');
  assert.equal(CodeTranscript.codeTranscriptRendererOn('reset-test-session', 1001), true);

  let receivedReset = null;
  const boundary = new CodeTranscript.CodeTranscriptBoundary({
    sessionId: 'b1',
    fallback: (reset) => { receivedReset = reset; return h('div', null, 'fallback'); },
  });
  boundary.state = { sessionId: 'b1', failed: true, held: true };
  boundary.render();
  assert.equal(typeof receivedReset, 'function');
});

test('F064: resolveVirtualizedFirstEntryIndex preserves active chapter when headings scroll out of DOM', () => {
  const chapters = [
    { id: ChaptersModel.SESSION_START_ID, title: 'Session start', source: 'session', entryId: 'u0', entryIndex: 0 },
    { id: 'ch1', title: 'Setup', source: 'user', entryId: 'a2', entryIndex: 2 },
    { id: 'ch2', title: 'Tests', source: 'user', entryId: 'a10', entryIndex: 10 },
  ];

  // Unvirtualized or top-mounted: returns -1.
  assert.equal(ChaptersUi.resolveVirtualizedFirstEntryIndex(chapters, { firstDomIndex: -1 }), -1);
  assert.equal(ChaptersUi.resolveVirtualizedFirstEntryIndex(chapters, { firstDomIndex: 0 }), -1);

  // Scrolled past ch1 (unmounted) while ch2 is mounted below the reading line: ch1 stays active!
  const boundary1 = ChaptersUi.resolveVirtualizedFirstEntryIndex(chapters, {
    firstDomIndex: 5,
    mountedAnchorIds: new Set(['ch2']),
  });
  assert.equal(boundary1, 10);
  const active1 = ChaptersModel.activeChapterId(chapters, {
    canScroll: true,
    distanceToBottomPx: 500,
    viewportTopPx: 100,
    firstEntryIndex: boundary1,
    getAnchorTop: (ch) => (ch.id === 'ch2' ? 300 : null),
  });
  assert.equal(active1, 'ch1');

  // Scrolled between ch1 and ch2 with neither mounted, using cached DOM indices: ch1 stays active, ch2 does not prematurely activate.
  const known = new Map([['ch1', 2], ['ch2', 12]]);
  const boundary2 = ChaptersUi.resolveVirtualizedFirstEntryIndex(chapters, {
    firstDomIndex: 7,
    mountedAnchorIds: new Set(),
    mountedIds: new Set(['a6', 'a7']),
    knownDomIndex: known,
  });
  assert.equal(boundary2, 3);
  const active2 = ChaptersModel.activeChapterId(chapters, {
    canScroll: true,
    distanceToBottomPx: 500,
    viewportTopPx: 100,
    firstEntryIndex: boundary2,
    getAnchorTop: () => null,
  });
  assert.equal(active2, 'ch1');

  // Scrolled past all chapters into long tail (not within 8px of bottom): ch2 stays active!
  const boundary3 = ChaptersUi.resolveVirtualizedFirstEntryIndex(chapters, {
    firstDomIndex: 18,
    mountedAnchorIds: new Set(),
    mountedIds: new Set(['a18']),
    knownDomIndex: known,
  });
  assert.equal(boundary3, 11);
  const active3 = ChaptersModel.activeChapterId(chapters, {
    canScroll: true,
    distanceToBottomPx: 200,
    viewportTopPx: 100,
    firstEntryIndex: boundary3,
    getAnchorTop: () => null,
  });
  assert.equal(active3, 'ch2');
});

test('F066/F067/F070/F072/F073/F095: prompt classification, body parsing, localization & card variants', () => {
  assert.equal(CloudUi.stripOptionNumberPrefix('3. Deny'), 'Deny');
  assert.equal(CloudUi.stripOptionNumberPrefix('2) Yes, allow once'), 'Yes, allow once');

  // Real agy 1.6.1 option classification.
  const allowOnce = CloudUi.classifyCloudPromptOption({ index: 0, label: '1. Yes, allow once' }, 0);
  assert.equal(allowOnce.role, 'allow');
  assert.equal(allowOnce.isDeny, false);

  const alwaysAllow = CloudUi.classifyCloudPromptOption({
    index: 1,
    label: "2. Yes, and always allow for commands that start with 'npm test' (Persist to config)",
  }, 1);
  assert.equal(alwaysAllow.role, 'allow-persistent');
  assert.equal(alwaysAllow.persistent, true);
  assert.equal(alwaysAllow.label, 'Always allow');
  assert.match(alwaysAllow.tooltip, /npm test/);

  const noDeny = CloudUi.classifyCloudPromptOption({ index: 2, label: '3. No, deny tool call' }, 2);
  assert.equal(noDeny.role, 'deny');
  assert.equal(noDeny.isDeny, true);

  const feedback = CloudUi.classifyCloudPromptOption({
    index: 3,
    label: '4. No, and tell Antigravity what to do differently',
  }, 3);
  assert.equal(feedback.role, 'deny-feedback');
  assert.equal(feedback.isDenyFeedback, true);
  assert.equal(feedback.isDeny, true);

  const writeIn = CloudUi.classifyCloudPromptOption({ index: 2, label: 'Write-in...' }, 2);
  assert.equal(writeIn.role, 'write-in');
  assert.equal(writeIn.isWriteIn, true);

  // Body parsing separates prose, detail, reason, and warning.
  const parsed = CloudUi.parseCloudPromptBody({
    kind: 'approval',
    detail: 'git push --force',
    reason: 'Overwrite remote branch history',
    warning: 'Destructive git command',
    isDiff: false,
  });
  assert.equal(parsed.detailText, 'git push --force');
  assert.equal(parsed.reasonText, 'Overwrite remote branch history');
  assert.equal(parsed.warningText, 'Destructive git command');

  const trustParsed = CloudUi.parseCloudPromptBody({
    kind: 'trust',
    body: 'Accessing workspace:\n/workspace/acme\nDo you trust the contents of this project?',
  });
  assert.equal(trustParsed.proseLines.length, 2);
  assert.equal(trustParsed.detailText, '/workspace/acme');

  // Localization handles straight apostrophes and parameterized strings.
  SsrI18n.setLocale('zh-CN');
  try {
    assert.notEqual(CloudUi.localizePromptText('Cancel'), 'Cancel');
    assert.notEqual(CloudUi.localizePromptText("Don't allow"), "Don't allow");
  } finally {
    SsrI18n.setLocale('en-US');
  }

  // F066: optionsPending renders loading state + Open terminal with ZERO fabricated Allow/Deny buttons!
  const pendingHtml = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, {
      sessionId: 'c1',
      prompt: {
        kind: 'approval',
        title: 'Run this command?',
        detail: 'rm -rf build',
        optionsPending: true,
        options: [],
        escAllowed: false,
      },
      onOpenTerminal: () => {},
    }),
  );
  assert.match(pendingHtml, /data-testid="antigravity-cloud-prompt-card"/);
  assert.match(pendingHtml, /data-options-pending="true"/);
  assert.match(pendingHtml, /Loading options…/);
  assert.match(pendingHtml, /Open terminal/);
  assert.doesNotMatch(pendingHtml, /data-approval-allow|Allow once|>Allow<|>Deny</);

  // F067/F072/F130: Real agy 3-option approval card puts No, deny in deny slot (never primary, no duplicate Cancel),
  // condenses Always allow, shows Add feedback for tell-agent option, escapes bidi, and hides cmd+enter when inactive.
  const approvalPrompt = {
    kind: 'approval',
    title: 'Run this command?\u202E',
    detail: '+ added line\n- removed line',
    reason: 'Update deployment script',
    warning: 'Modifies production config',
    isDiff: true,
    selectedIndex: 2, // CLI cursor on Deny — Deny must STILL never be primary!
    denyOptionIndex: 2,
    feedbackOptionIndex: 3,
    escAllowed: true,
    options: [
      { index: 0, label: '1. Yes, allow once', selected: false },
      { index: 1, label: "2. Yes, and always allow for commands that start with 'deploy' (Persist to config)", selected: false },
      { index: 2, label: '3. No, deny', selected: true },
      { index: 3, label: '4. No, and tell Antigravity what to do differently', selected: false },
    ],
  };
  const approvalHtml = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, {
      sessionId: 'c1',
      prompt: approvalPrompt,
      isPanelActive: true,
      escapeBlocked: false,
      busy: true,
      busyAction: 'opt-0',
      onRespond: () => {},
      onOpenTerminal: () => {},
    }),
  );
  assert.match(approvalHtml, /role="group"/);
  assert.match(approvalHtml, /tabindex="0"/);
  assert.match(approvalHtml, /aria-busy="true"/);
  assert.match(approvalHtml, /\\u202e/);
  assert.match(approvalHtml, /data-line="1"/, 'diff uses ApprovalExactLines');
  assert.match(approvalHtml, /Update deployment script/);
  assert.match(approvalHtml, /Modifies production config/);
  assert.match(approvalHtml, /data-testid="antigravity-cloud-prompt-add-feedback"/);
  assert.match(approvalHtml, /data-testid="antigravity-cloud-prompt-opt-2"/);
  assert.doesNotMatch(approvalHtml, /data-testid="antigravity-cloud-prompt-cancel"/, 'real Deny option must not duplicate Cancel');
  assert.doesNotMatch(approvalHtml, /data-approval-deny=""[^>]*data-approval-primary=""|data-approval-primary=""[^>]*data-approval-deny=""/, 'Deny must never be marked primary');
  assert.match(approvalHtml, /data-approval-announcement=""/);

  // Inactive pane hides cmd+enter keycap.
  const inactiveApprovalHtml = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, {
      sessionId: 'c1',
      prompt: approvalPrompt,
      isPanelActive: false,
      escapeBlocked: false,
      onRespond: () => {},
    }),
  );
  assert.doesNotMatch(inactiveApprovalHtml, /data-cds="Shortcut"/);

  // F070/R20: Multi-select question card with checkboxes, 1-based progress pill (0-based questionIndex=0 -> 1/2), Write-in, and no LockShield.
  const questionHtml = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, {
      sessionId: 'c1',
      prompt: {
        kind: 'question',
        title: 'Which checks should run?',
        questionCount: 2,
        questionIndex: 0,
        multiSelect: true,
        writeInOptionIndex: 2,
        escAllowed: true,
        options: [
          { index: 0, label: 'Unit tests', selected: true, checked: true },
          { index: 1, label: 'Lint', selected: false, checked: false },
          { index: 2, label: 'Write-in...', selected: false },
        ],
      },
      onRespond: () => {},
      onOpenTerminal: () => {},
    }),
  );
  assert.match(questionHtml, /data-approval-kind="question"/);
  assert.match(questionHtml, />1\/2</);
  assert.match(questionHtml, /Unit tests/);
  assert.match(questionHtml, /Lint/);
  assert.match(questionHtml, /data-testid="antigravity-cloud-question-submit"/);
  assert.match(questionHtml, /epitaxy-answer-option/);

  // F070: Auth card with safe URL + code paste input.
  const authHtml = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, {
      sessionId: 'c1',
      prompt: {
        kind: 'auth',
        title: 'Sign in required',
        body: 'Then paste the authorization code from the page:',
        authUrl: 'https://accounts.google.com/o/oauth2/auth?foo=bar',
        expectsTextInput: true,
        escAllowed: true,
        options: [],
      },
      onRespond: () => {},
      onOpenTerminal: () => {},
      onOpenExternal: () => {},
    }),
  );
  assert.match(authHtml, /data-approval-kind="auth"/);
  assert.match(authHtml, /https:\/\/accounts\.google\.com\/o\/oauth2\/auth/);
  assert.match(authHtml, /data-testid="antigravity-cloud-auth-code-input"/);
  assert.match(authHtml, /data-testid="antigravity-cloud-auth-code-submit"/);
});

test('F068/F069: resolvePendingPromptKeyAction prevents digit hijacking, bare-Enter/repeat/IME firing, and Escape stealing', () => {
  const prompt = {
    kind: 'approval',
    title: 'Run this command?',
    selectedIndex: 0,
    denyOptionIndex: 2,
    escAllowed: true,
    options: [
      { index: 0, label: 'Yes, allow once', selected: true },
      { index: 1, label: 'Yes, and always allow git status (Persist to config)', selected: false },
      { index: 2, label: 'No, deny', selected: false },
    ],
  };

  const makeEl = ({ tagName = 'DIV', isContentEditable = false, value = undefined, textContent = '', matches = [], attrs = {} } = {}) => ({
    tagName,
    isContentEditable,
    value,
    textContent,
    closest(selector) {
      return matches.some((token) => selector.includes(token)) ? this : null;
    },
    getAttribute(name) {
      return attrs[name] ?? null;
    },
  });

  const emptyComposer = makeEl({ tagName: 'DIV', isContentEditable: true, textContent: '' });
  const typedComposer = makeEl({ tagName: 'DIV', isContentEditable: true, textContent: 'Wait' });
  const popupComposer = makeEl({ tagName: 'DIV', isContentEditable: true, textContent: '', attrs: { 'aria-expanded': 'true' } });
  const bodyEl = makeEl({ tagName: 'BODY' });

  // Repeat & IME keyCode 229 rejected.
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Escape', repeat: true }, bodyEl, prompt), null);
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', metaKey: true, keyCode: 229 }, bodyEl, prompt), null);

  // optionsPending rejected.
  assert.equal(
    CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', metaKey: true }, bodyEl, { ...prompt, optionsPending: true }),
    null,
  );

  // Bare Enter NEVER auto-approves from empty composer or unfocused page.
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Enter' }, emptyComposer, prompt), null);
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Enter' }, bodyEl, prompt), null);

  // Digits 1-9 NEVER hijack typing in empty composer (even with allowDigits: true!).
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: '1' }, emptyComposer, prompt, { allowDigits: true }), null);
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: '2' }, emptyComposer, prompt, { allowDigits: false }), null);

  // Digits work on non-editor focus ONLY when allowDigits: true, and skip persistent options!
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: '1' }, bodyEl, prompt, { allowDigits: true }),
    { optionIndex: 0, cancel: false },
  );
  assert.equal(
    CloudUi.resolvePendingPromptKeyAction({ key: '2' }, bodyEl, prompt, { allowDigits: true }),
    null,
    'persistent Always allow must not trigger from digit shortcut',
  );
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: '1' }, bodyEl, prompt, { allowDigits: false }), null);

  // Escape routes to resolved CLI Deny option index (index 2), never raw { cancel: true }, and yields to typed drafts / modifiers / popups.
  assert.deepEqual(CloudUi.resolvePendingPromptKeyAction({ key: 'Escape' }, emptyComposer, prompt), { optionIndex: 2, cancel: false });
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Escape' }, typedComposer, prompt), null);
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Escape', shiftKey: true }, emptyComposer, prompt), null);
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Escape' }, popupComposer, prompt), null);

  // When no deny option exists: escAllowed === false blocks Escape; escAllowed !== false returns { cancel: true }.
  const noDenyNoEsc = { kind: 'auth', title: 'Sign in', options: [], escAllowed: false };
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Escape' }, bodyEl, noDenyNoEsc), null);
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: 'Escape' }, bodyEl, { ...noDenyNoEsc, escAllowed: true }),
    { cancel: true },
  );

  // ⌘↵ triggers primary allow (never deny even when CLI selectedIndex points to deny!), ⇧⌘↵ triggers persistent allow.
  const cursorOnDenyPrompt = { ...prompt, selectedIndex: 2 };
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', metaKey: true }, emptyComposer, cursorOnDenyPrompt),
    { optionIndex: 0, cancel: false },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', metaKey: true, shiftKey: true }, emptyComposer, cursorOnDenyPrompt),
    { optionIndex: 1, cancel: false },
  );
  assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', metaKey: true }, typedComposer, prompt), null);

  // CARD_HOTKEY_OWNERS overlays block all keys.
  for (const owner of ['[role="alertdialog"]', 'dialog[open]', '[data-escape-owner]', '[inert]', 'canvas']) {
    const el = makeEl({ matches: [owner] });
    assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Escape' }, el, prompt), null, owner);
    assert.equal(CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', metaKey: true }, el, prompt), null, owner);
  }
});

test('F019–F027/F062/F138/FX05/FX09: Cloud Composer, RowFacts, EndedBanner, TurnErrors & Dock Bands', () => {
  // Permission inference from launch args.
  assert.equal(CloudUi.inferCloudPermissionFromArgs(['--remote-agent', '--mode', 'plan']), 'plan');
  assert.equal(CloudUi.inferCloudPermissionFromArgs(['--remote-agent', '--mode', 'accept-edits']), 'acceptEdits');
  assert.equal(CloudUi.inferCloudPermissionFromArgs(['--remote-agent', '--dangerously-skip-permissions']), 'bypass');
  assert.equal(CloudUi.inferCloudPermissionFromArgs(['--remote-agent']), null);

  // Active composer with pendingPrompt locks submit, sets commandScope, cloudCommandContext, fallback model,
  // real permission mode, usageFresh=false, and blocks chin model/effort/permission actions.
  const menuCalls = [];
  const sendCalls = [];
  const queueCalls = [];
  const liveTextarea = { current: { value: '  dictation flushed text  ' } };
  const baseComposerProps = {
    session: {
      id: 'agy-cloud-111122223333',
      environmentName: 'Prod Cloud',
      repos: [{ key: 'acme/api', branch: 'main' }],
      args: ['--remote-agent', '--mode', 'plan'],
      status: 'running',
      responding: false,
    },
    snapshot: {
      items: [],
      pendingPrompt: {
        kind: 'approval',
        title: 'Run this command?',
        options: [{ index: 0, label: 'Yes, allow once', selected: true }, { index: 1, label: 'No, deny', selected: false }],
      },
    },
    menuKind: 'add',
    draft: 'stale draft before dictation',
    setDraft: () => {},
    textarea: liveTextarea,
    onOpenMenu: (...args) => menuCalls.push(args),
    onSendPrompt: (...args) => sendCalls.push(args),
    onQueueMessage: (...args) => queueCalls.push(args),
    planUsage: { top: { used: 42, minutes: 300, resetsAt: Math.floor(Date.now() / 1000) + 3600 } },
  };
  const composerHtml = renderToStaticMarkup(h(CloudUi.SourceAntigravityCloudComposer, baseComposerProps));
  assert.match(composerHtml, /Default model/, 'running Cloud session keeps Model pill unlocked before telemetry');
  assert.match(composerHtml, /Plan/, 'reflects real launched plan permission mode');
  assert.doesNotMatch(composerHtml, /Context 0/, 'usageFresh=false shows plan ring instead of Context 0');

  // Inspect props handed to SourceComposer inside SourceAntigravityCloudComposer directly via functional render harness.
  let capturedComposerProps = null;
  function ProbeComposerTree({ props }) {
    const root = CloudUi.SourceAntigravityCloudComposer(props);
    capturedComposerProps = root.props.children.props.children.props;
    return null;
  }
  renderToStaticMarkup(h(ProbeComposerTree, { props: baseComposerProps }));
  assert.equal(capturedComposerProps.commandScope, 'cloud:agy-cloud-111122223333');
  assert.equal(capturedComposerProps.commandContext.cloudOnly, true);
  assert.ok(capturedComposerProps.commandContext.cloudCommands.some((c) => c.command === '/projects' && c.name === 'projects'));
  assert.ok(capturedComposerProps.commandContext.cloudCommands.some((c) => c.command === '/btw' && c.name === 'btw'));
  assert.ok(!capturedComposerProps.commandContext.cloudCommands.some((c) => c.command === '/compact'));
  assert.equal(capturedComposerProps.canSubmit, false, 'pendingPrompt locks submit');
  assert.equal(capturedComposerProps.permissionDisabled, true);
  assert.equal(capturedComposerProps.modelDisabled, true);
  assert.equal(capturedComposerProps.connectingHint, 'Respond to the prompt above first.');
  assert.equal(capturedComposerProps.usageFresh, false);
  assert.equal(capturedComposerProps.permission, 'plan');
  assert.equal(typeof capturedComposerProps.mentionActions?.onOpenLink, 'function');

  // Blocking prompt prevents chin model/effort/permission actions and submit.
  capturedComposerProps.onMenu('model', null);
  capturedComposerProps.onMenu('effort', null);
  capturedComposerProps.onMenu('permission', null);
  capturedComposerProps.onSubmit({ text: 'blocked during prompt' });
  assert.equal(menuCalls.length, 0);
  assert.equal(sendCalls.length, 0);

  // Add menu entries carry disabled Add files or photos, disabled Add folder, and CLOUD_SLASH_CATALOG Slash commands (no /compact).
  const addMenuEntries = capturedComposerProps.codeAddMenu.props.entries;
  assert.equal(addMenuEntries[0].label, 'Add files or photos');
  assert.equal(addMenuEntries[0].disabled, true);
  assert.equal(addMenuEntries[0].disabledReason, 'Only available in local sessions');
  assert.equal(addMenuEntries[1].label, 'Add folder');
  assert.equal(addMenuEntries[1].disabled, true);
  const slashSub = addMenuEntries.find((e) => e.type === 'submenu');
  assert.equal(slashSub.label, 'Slash commands');
  assert.equal(slashSub.disabled, true, 'R39: Slash commands submenu disabled while pendingPrompt is open');
  assert.equal(slashSub.tooltip, 'Respond to the prompt above first.');
  assert.ok(slashSub.items.every((i) => i.disabled === true && i.disabledReason === 'Respond to the prompt above first.'));
  assert.ok(slashSub.items.some((i) => i.label.startsWith('/projects')));
  assert.ok(slashSub.items.some((i) => i.label.startsWith('/btw')));
  assert.ok(!slashSub.items.some((i) => i.label.includes('/compact')));

  // Without pendingPrompt: live text / textarea.current.value wins over stale draft (F025),
  // mid-turn submits queue via onQueueMessage (F023), and model/effort/permission delegate to onOpenMenu (F022).
  renderToStaticMarkup(h(ProbeComposerTree, {
    props: {
      ...baseComposerProps,
      snapshot: { items: [{ id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'hi' }] }], responding: false },
    },
  }));
  assert.equal(capturedComposerProps.canSubmit, true);
  assert.equal(capturedComposerProps.queueEnabled, true);
  capturedComposerProps.onSubmit({ text: 'explicit stopForSend text' });
  capturedComposerProps.onSubmit({});
  assert.equal(sendCalls[0][1], 'explicit stopForSend text');
  assert.equal(sendCalls[1][1], 'dictation flushed text');
  capturedComposerProps.onMenu('model', 'anchor1');
  capturedComposerProps.onMenu('effort', 'anchor2', { from: 'chip' });
  capturedComposerProps.onMenu('permission', 'anchor3');
  assert.equal(menuCalls[0][0], 'model');
  assert.equal(menuCalls[1][0], 'model');
  assert.equal(menuCalls[1][2]?.effortOpen, true);
  assert.equal(menuCalls[2][0], 'permission');

  // Mid-turn submit routes into onQueueMessage instead of injecting directly into PTY.
  renderToStaticMarkup(h(ProbeComposerTree, {
    props: {
      ...baseComposerProps,
      snapshot: { items: [{ id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'hi' }] }], responding: true, agentState: 'working' },
    },
  }));
  capturedComposerProps.onSubmit({ priority: 'later', text: 'queued follow-up' });
  assert.equal(queueCalls.length, 1);
  assert.equal(queueCalls[0][1], 'queued follow-up');
  assert.equal(queueCalls[0][2]?.priority, 'later');

  // CloudComposerRowFacts drops hardcoded text-footnote and applies composerRowControlClass + ps-1.5.
  const factsHtml = renderToStaticMarkup(
    h(CloudUi.CloudComposerRowFacts, {
      session: { id: 'c1', environmentName: 'Prod Cloud', repos: [{ key: 'acme/api', branch: 'main' }] },
    }),
  );
  assert.match(factsHtml, /data-testid="composer-row-facts"/);
  assert.match(factsHtml, /ps-1\.5/);
  assert.doesNotMatch(factsHtml, /class="acv-row-facts[^"]*text-footnote/);

  // F062/F138/FX05: CloudSessionEndedBanner renders error, signal, CdsButton busy={restarting}, ghost Start a new session passing session.
  const errBanner = renderToStaticMarkup(
    h(CloudUi.CloudSessionEndedBanner, {
      session: { id: 'c1', status: 'exited', error: 'node-pty failed to spawn' },
      restarting: true,
      onRestart: () => {},
      onStartNew: () => {},
    }),
  );
  assert.match(errBanner, /This cloud session ended: node-pty failed to spawn/);
  assert.match(errBanner, /aria-busy="true"/);
  assert.match(errBanner, /Restarting…/);

  const sigBanner = renderToStaticMarkup(
    h(CloudUi.CloudSessionEndedBanner, {
      session: { id: 'c1', status: 'exited', signal: 'SIGKILL' },
      onRestart: () => {},
      onStartNew: () => {},
    }),
  );
  assert.match(sigBanner, /This cloud session has ended \(SIGKILL\)\./);

  // Verify onStartNew receives the ended session object.
  let receivedSession = null;
  const endedSession = { id: 'c-ended', environmentId: 'env-9', project: 'Alpha', repos: [{ key: 'acme/alpha' }] };
  const bannerTree = CloudUi.CloudSessionEndedBanner({
    session: endedSession,
    onStartNew: (s) => { receivedSession = s; },
  });
  const startNewBtn = bannerTree.props.children.props.action.props.children[1];
  startNewBtn.props.onClick();
  assert.equal(receivedSession, endedSession);

  // F052: normalizeCloudTurnErrors classifies 401/429/529(overloaded)/context_length cleanly.
  const normErrs = CloudUi.normalizeCloudTurnErrors({
    t1: { message: 'HTTP 401 Unauthorized: invalid credentials' },
    t2: { message: 'RESOURCE_EXHAUSTED: rate limit exceeded' },
    t3: { message: '503 Service Unavailable' },
    t4: { message: 'Prompt exceeds maximum context window length' },
  });
  assert.equal(normErrs.t1.status, 401);
  assert.equal(normErrs.t2.status, 429);
  assert.equal(normErrs.t3.status, 529);
  assert.equal(normErrs.t4.category, 'context_length');
  assert.match(normErrs.t1.message, /HTTP 401/);
  assert.match(normErrs.t2.message, /^API Error: 429 /);
  assert.match(normErrs.t3.message, /^API Error: 529 /);

  // F056/F060: Exited Cloud view gates codeBlockActions & onAttachText cleanly, and running turn uses per-turn token delta.
  const exitedViewHtml = renderToStaticMarkup(
    h(CloudUi.SourceAntigravityCloudView, {
      session: {
        id: 'agy-cloud-exited-1',
        environmentName: 'Prod Cloud',
        status: 'exited',
        exitCode: 0,
      },
      snapshot: {
        items: [],
        responding: false,
      },
      codeBlockActions: { run() {}, openInTerminal() {} },
      onAttachText: () => {},
      onRestart: () => {},
      onStartNew: () => {},
    }),
  );
  assert.match(exitedViewHtml, /data-testid="antigravity-cloud-empty-exited"/);
  assert.match(exitedViewHtml, /source-empty-state/);
  assert.match(exitedViewHtml, /data-testid="antigravity-cloud-exited-bar"/);

  // F053/F023/FX09: CloudView renders boot pending empty state, queued messages band, and inline usage notice band.
  const viewWithBandsHtml = renderToStaticMarkup(
    h(CloudUi.SourceAntigravityCloudView, {
      session: {
        id: 'agy-cloud-222233334444',
        environmentName: 'Prod Cloud',
        status: 'running',
        responding: true,
      },
      snapshot: {
        items: [],
        responding: true,
        pendingPrompt: {
          kind: 'trust',
          title: 'Trust workspace',
          body: 'Do you trust the contents of this project?',
          options: [
            { index: 0, label: 'Yes, trust this workspace', selected: true },
            { index: 1, label: 'No, exit', selected: false },
          ],
        },
      },
      queuedMessages: [{ id: 'q1', input: [{ type: 'text', text: 'Follow up task' }] }],
      usageNotice: { kind: 'usage', level: 'warning', summary: 'Approaching 5-hour usage limit' },
      composer: h('div', { 'data-testid': 'mock-composer' }),
    }),
  );
  assert.match(viewWithBandsHtml, /data-testid="antigravity-cloud-empty-pending"/);
  assert.match(viewWithBandsHtml, /data-testid="antigravity-cloud-dock-bands"/);
  assert.match(viewWithBandsHtml, /Approaching 5-hour usage limit/);
  assert.match(viewWithBandsHtml, /data-testid="antigravity-cloud-queued-band"/);
  assert.match(viewWithBandsHtml, /Follow up task/);
});

test('F074/F034/F075/F081/F082/F083/F088/F098/F100/F132: CloudTerminalPane parity & shared focus isolation', async () => {
  // F083: Structured { id, owner } and legacy scalar focus isolation.
  TerminalPane.resetTerminalFocusRequestForTests();
  assert.equal(TerminalPane.consumeTerminalFocusRequest({ id: 1, owner: 'local' }, 'cloud:c1'), false);
  assert.equal(TerminalPane.consumeTerminalFocusRequest({ id: 1, owner: 'local' }, 'local'), true);
  assert.equal(TerminalPane.consumeTerminalFocusRequest({ id: 1, owner: 'local' }, 'local'), false);

  assert.equal(TerminalPane.consumeTerminalFocusRequest({ id: 2, owner: 'cloud' }, 'local'), false);
  assert.equal(TerminalPane.consumeTerminalFocusRequest({ id: 2, owner: 'cloud' }, 'cloud:c1'), true);
  assert.equal(TerminalPane.consumeTerminalFocusRequest({ id: 2, owner: 'cloud' }, 'cloud:c2'), false);

  // Legacy scalar counter shared across Local and Cloud never re-steals focus.
  assert.equal(TerminalPane.consumeTerminalFocusRequest(10, 'local'), true);
  assert.equal(TerminalPane.consumeTerminalFocusRequest(10, 'cloud:c1'), false);
  TerminalPane.resetTerminalFocusRequestForTests();

  // Running limited CloudTerminalPane renders source-pane-title, limited stp-note, idle cursor, single-padded error, wrapped picker hint, and DotsVertical terminal settings menu on cloned controls.
  const controls = h(PaneControls.SourcePaneControls, {
    tileId: 'terminal',
    paneName: 'Terminal',
    layout: null,
    onToggleExpand() {},
    onClose() {},
  });
  const runningTermHtml = renderToStaticMarkup(
    h(CloudUi.CloudTerminalPane, {
      sessionId: 'agy-cloud-term1',
      status: 'running',
      limited: true,
      pickerHint: '/projects',
      error: 'Connection hiccup',
      onDismissError: () => {},
      onBackToChat: () => {},
      onDismissPickerHint: () => {},
      controls,
      cloudApi: null,
    }),
  );
  assert.match(runningTermHtml, /class="source-pane-title"/);
  assert.match(runningTermHtml, /data-testid="antigravity-cloud-terminal-limited"/);
  assert.match(runningTermHtml, /class="stp-note"/);
  assert.match(runningTermHtml, /data-testid="cloud-terminal-idle-cursor"/);
  assert.match(runningTermHtml, /acv-terminal-picker-hint-actions/);
  assert.doesNotMatch(runningTermHtml, /acv-terminal-error"><div class="composer-error"/, 'no double-padded composer-error wrapper');
  assert.match(runningTermHtml, /Connection hiccup/);
  assert.match(runningTermHtml, /Terminal settings|More options|aria-haspopup="menu"/, 'cloned controls carry terminalViewMenu');

  // Exited CloudTerminalPane renders official EmptyState overlay with Restart session CTA (busy={restarting}) and hides idle cursor.
  const exitedTermHtml = renderToStaticMarkup(
    h(CloudUi.CloudTerminalPane, {
      sessionId: 'agy-cloud-term1',
      status: 'exited',
      exitCode: 137,
      restarting: true,
      onRestart: () => {},
      cloudApi: null,
    }),
  );
  assert.match(exitedTermHtml, /data-testid="antigravity-cloud-terminal-exited"/);
  assert.match(exitedTermHtml, /Cloud session ended/);
  assert.match(exitedTermHtml, /code 137/);
  assert.match(exitedTermHtml, /data-testid="antigravity-cloud-terminal-restart"/);
  assert.match(exitedTermHtml, /aria-busy="true"/);
  assert.doesNotMatch(exitedTermHtml, /cloud-terminal-idle-cursor/);

  // Static CSS & source contracts for Track C.
  const cloudCss = await fs.readFile(path.join(ROOT, 'src/source-antigravity-cloud.css'), 'utf8');
  const cloudSrc = await fs.readFile(path.join(ROOT, 'src/source-antigravity-cloud.jsx'), 'utf8');

  assert.doesNotMatch(cloudCss, /\.acv-transcript-wrap \[data-transcript-row\]\.mt-xs/);
  assert.doesNotMatch(cloudCss, /\.source-transcript-status:first-child/);
  assert.doesNotMatch(cloudCss, /\.acv-empty-state|\.acv-error-fallback/);
  assert.match(cloudCss, /@container \(max-width: 640px\)/);
  assert.match(cloudCss, /@container \(max-width: 520px\)/);
  assert.match(cloudCss, /@container \(max-width: 420px\)/);
  assert.match(cloudCss, /@container \(max-width: 360px\)/);
  assert.match(cloudCss, /\.acv-dock-bands/);
  assert.match(cloudCss, /\.acv-xterm-mount textarea\s*\{\s*caret-color:\s*transparent;\s*\}/);
  assert.match(cloudCss, /\.acv-xterm-mount \.xterm\.xterm-cursor-pointer/);

  assert.match(cloudSrc, /import\('@xterm\/addon-search'\)/);
  assert.match(cloudSrc, /terminal-find-command/);
  assert.match(cloudSrc, /event\.kind === 'restarted'/);
  assert.match(cloudSrc, /installTerminalColorPolicy/);
  assert.match(cloudSrc, /installTerminalCopyOnSelect/);
  assert.match(cloudSrc, /LO as escapeBidi/);
  assert.match(cloudSrc, /navigator\.clipboard\?\.readText\?\.\(\)/);
  assert.match(cloudSrc, /term\.paste\(text\)/);
  assert.doesNotMatch(cloudSrc, /\/compact/);
});

test('Wave 2 fixes: Terminal Find click isolation, hotkey suppression, question digit alignment, auth Yes/No fallback, and CloudEnvironmentStatusLine variants', async () => {
  const cloudSrc = await fs.readFile(path.join(ROOT, 'src/source-antigravity-cloud.jsx'), 'utf8');

  // 1. CloudTerminalPane .acv-body must NOT attach a broad onClick handler that steals focus from SourceTerminalFind or TerminalSelectionAction.
  const acvBodyBlock = cloudSrc.match(/className="acv-body group\/terminal"[\s\S]*?>/);
  assert.ok(acvBodyBlock, '.acv-body JSX element found');
  assert.doesNotMatch(acvBodyBlock[0], /\bonClick=/, '.acv-body must not steal clicks from SourceTerminalFind / TerminalSelectionAction');

  // 2. resolvePendingPromptKeyIntent suppresses repeats and unarmed ⌘↵/⇧⌘↵ without submitting, while Escape denies cleanly without arming delay.
  const makeEl = ({ tagName = 'DIV', isContentEditable = false, value = undefined, textContent = '' } = {}) => ({
    tagName,
    isContentEditable,
    value,
    textContent,
    closest() { return null; },
    getAttribute() { return null; },
  });
  const emptyComposer = makeEl({ tagName: 'DIV', isContentEditable: true, textContent: '' });
  const typedComposer = makeEl({ tagName: 'DIV', isContentEditable: true, textContent: 'draft' });
  const bodyEl = makeEl({ tagName: 'BODY' });

  const approvalPrompt = {
    kind: 'approval',
    title: 'Run this command?',
    selectedIndex: 0,
    denyOptionIndex: 2,
    escAllowed: true,
    options: [
      { index: 0, label: 'Yes, allow once', selected: true },
      { index: 1, label: 'Yes, and always allow git status (Persist to config)', selected: false },
      { index: 2, label: 'No, deny', selected: false },
    ],
  };

  // Unarmed 400ms grace window: ⌘↵ and ⇧⌘↵ are suppressed (swallowed, not submitted), while Escape denies cleanly.
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyIntent({ key: 'Enter', metaKey: true }, emptyComposer, approvalPrompt, { armed: false }),
    { type: 'suppress' },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyIntent({ key: 'Enter', metaKey: true, shiftKey: true }, emptyComposer, approvalPrompt, { armed: false }),
    { type: 'suppress' },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyIntent({ key: 'Escape' }, emptyComposer, approvalPrompt, { armed: false }),
    { type: 'action', action: { optionIndex: 2, cancel: false } },
  );

  // Repeated Escape / ⌘↵ / ⇧⌘↵ are suppressed (swallowed, not leaked to composer).
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyIntent({ key: 'Escape', repeat: true }, emptyComposer, approvalPrompt, { armed: true }),
    { type: 'suppress' },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyIntent({ key: 'Enter', metaKey: true, repeat: true }, emptyComposer, approvalPrompt, { armed: true }),
    { type: 'suppress' },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyIntent({ key: 'Enter', ctrlKey: true, shiftKey: true, repeat: true }, bodyEl, approvalPrompt, { armed: true }),
    { type: 'suppress' },
  );

  // Repeated bare Enter / Space suppressed inside card, untouched outside card.
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyIntent({ key: 'Enter', repeat: true }, bodyEl, approvalPrompt, { armed: true, inCard: true }),
    { type: 'suppress' },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyIntent({ key: ' ', repeat: true }, bodyEl, approvalPrompt, { armed: true, inCard: true }),
    { type: 'suppress' },
  );
  assert.equal(
    CloudUi.resolvePendingPromptKeyIntent({ key: ' ', repeat: true }, emptyComposer, approvalPrompt, { armed: true, inCard: false }),
    null,
  );

  // Unsupported ⇧⌘↵ on prompt without persistent allow and disallowed Escape are suppressed rather than leaked.
  const twoOptionPrompt = {
    kind: 'trust',
    title: 'Trust workspace?',
    options: [
      { index: 0, label: 'Yes, trust', selected: true },
      { index: 1, label: 'No, exit', selected: false },
    ],
  };
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyIntent({ key: 'Enter', metaKey: true, shiftKey: true }, emptyComposer, twoOptionPrompt, { armed: true }),
    { type: 'suppress' },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyIntent({ key: 'Escape' }, emptyComposer, { kind: 'auth', title: 'Sign in', options: [], escAllowed: false }, { armed: true }),
    { type: 'suppress' },
  );

  // Non-empty composer still owns its keys (never suppressed or acted on).
  assert.equal(
    CloudUi.resolvePendingPromptKeyIntent({ key: 'Escape', repeat: true }, typedComposer, approvalPrompt, { armed: false }),
    null,
  );
  assert.equal(
    CloudUi.resolvePendingPromptKeyIntent({ key: 'Enter', metaKey: true }, typedComposer, approvalPrompt, { armed: false }),
    null,
  );

  // 3. Question digit shortcuts 1..9 index selectableItems so a leading deny/skip option never shifts row indices.
  const questionWithLeadingDeny = {
    kind: 'question',
    title: 'Pick an option',
    options: [
      { index: 0, label: 'Cancel', selected: false },
      { index: 1, label: 'Alpha', selected: true },
      { index: 2, label: 'Beta', selected: false },
      { index: 3, label: 'Write-in...', selected: false },
    ],
  };
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: '1' }, bodyEl, questionWithLeadingDeny, { allowDigits: true }),
    { optionIndex: 1, cancel: false },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: '2' }, bodyEl, questionWithLeadingDeny, { allowDigits: true }),
    { optionIndex: 2, cancel: false },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: '3' }, bodyEl, questionWithLeadingDeny, { allowDigits: true }),
    { optionIndex: 3, cancel: false },
  );
  assert.equal(
    CloudUi.resolvePendingPromptKeyAction({ key: '4' }, bodyEl, questionWithLeadingDeny, { allowDigits: true }),
    null,
  );

  const multiQuestionWithLeadingSkip = {
    kind: 'question',
    title: 'Select targets',
    multiSelect: true,
    options: [
      { index: 0, label: 'Skip', selected: false },
      { index: 1, label: 'Web', selected: true, checked: false },
      { index: 2, label: 'Desktop', selected: false, checked: false },
    ],
  };
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: '1' }, bodyEl, multiQuestionWithLeadingSkip, { allowDigits: true }),
    { toggleIndex: 1 },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: '2' }, bodyEl, multiQuestionWithLeadingSkip, { allowDigits: true }),
    { toggleIndex: 2 },
  );

  // 4. Auth prompt with expectsYesNo: true and empty options synthesizes localized Yes/No buttons instead of empty container;
  //    auth prompt with expectsYesNo: false and empty options renders Cancel / Open terminal fallback.
  const authYesNoEmpty = {
    kind: 'auth',
    title: 'Open browser to sign in?',
    expectsYesNo: true,
    options: [],
  };
  const authYesNoHtml = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, {
      sessionId: 'c1',
      prompt: authYesNoEmpty,
      onRespond: () => {},
      onOpenTerminal: () => {},
    }),
  );
  assert.match(authYesNoHtml, /data-testid="antigravity-cloud-prompt-opt-0"/);
  assert.match(authYesNoHtml, />Yes</);
  assert.match(authYesNoHtml, /data-testid="antigravity-cloud-prompt-opt-1"/);
  assert.match(authYesNoHtml, />No</);
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', metaKey: true }, bodyEl, authYesNoEmpty),
    { optionIndex: 0, cancel: false },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: 'Escape' }, bodyEl, authYesNoEmpty),
    { optionIndex: 1, cancel: false },
  );

  const authFallbackHtml = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, {
      sessionId: 'c1',
      prompt: {
        kind: 'auth',
        title: 'Finish sign-in in browser',
        expectsYesNo: false,
        expectsTextInput: false,
        escAllowed: true,
        options: [],
      },
      onRespond: () => {},
      onOpenTerminal: () => {},
    }),
  );
  assert.match(authFallbackHtml, />Cancel</);
  assert.match(authFallbackHtml, />Open terminal</);

  // 5. CloudEnvironmentStatusLine supports error, non-personal, signingIn, checking while preserving missing/signed-out defaults.
  const missingDefault = renderToStaticMarkup(
    h(CloudUi.CloudEnvironmentStatusLine, { kind: 'missing', onRefresh: () => {} }),
  );
  assert.match(missingDefault, /Antigravity CLI \(agy\) is not installed\./);
  assert.match(missingDefault, />Refresh</);
  assert.doesNotMatch(missingDefault, /Checking…|disabled=""/);

  const signedOutDefault = renderToStaticMarkup(
    h(CloudUi.CloudEnvironmentStatusLine, { kind: 'signed-out', onSignIn: () => {}, onRefresh: () => {} }),
  );
  assert.match(signedOutDefault, /Sign in with a personal Google account to use Antigravity Cloud\./);
  assert.match(signedOutDefault, />Sign in</);
  assert.match(signedOutDefault, />Refresh</);
  assert.doesNotMatch(signedOutDefault, /Signing in…|Checking…|disabled=""/);

  const signedOutBusy = renderToStaticMarkup(
    h(CloudUi.CloudEnvironmentStatusLine, {
      kind: 'signed-out',
      onSignIn: () => {},
      onRefresh: () => {},
      signingIn: true,
      checking: true,
    }),
  );
  assert.match(signedOutBusy, />Signing in…</);
  assert.match(signedOutBusy, />Checking…</);
  assert.match(signedOutBusy, /disabled=""/);

  const nonPersonalHtml = renderToStaticMarkup(
    h(CloudUi.CloudEnvironmentStatusLine, {
      kind: 'non-personal',
      onSignIn: () => {},
      onRefresh: () => {},
    }),
  );
  assert.match(nonPersonalHtml, /Personal Google account required to use Antigravity Cloud\./);
  assert.match(nonPersonalHtml, />Sign in</);
  assert.match(nonPersonalHtml, />Refresh</);

  const nonPersonalSigningIn = renderToStaticMarkup(
    h(CloudUi.CloudEnvironmentStatusLine, {
      kind: 'non-personal',
      onSignIn: () => {},
      onRefresh: () => {},
      signingIn: true,
    }),
  );
  assert.match(nonPersonalSigningIn, />Signing in…</);
  assert.match(nonPersonalSigningIn, />Refresh</);

  const errorCustomHtml = renderToStaticMarkup(
    h(CloudUi.CloudEnvironmentStatusLine, {
      kind: 'error',
      error: 'Timed out checking Antigravity sign-in status.',
      onRefresh: () => {},
    }),
  );
  assert.match(errorCustomHtml, /Timed out checking Antigravity sign-in status\./);
  assert.match(errorCustomHtml, />Refresh</);

  const errorDefaultCheckingHtml = renderToStaticMarkup(
    h(CloudUi.CloudEnvironmentStatusLine, {
      kind: 'error',
      checking: true,
      onRefresh: () => {},
    }),
  );
  assert.match(errorDefaultCheckingHtml, /Couldn’t check Antigravity sign-in status\./);
  assert.match(errorDefaultCheckingHtml, />Checking…</);
  assert.match(errorDefaultCheckingHtml, /disabled=""/);
});

// ── Phase 4 Regressions: R18, R19/R31, R20, R21, R26, R27, R28, R29, R32, R33, R39, R49, R50, R53 ───────────
function renderFixture(component, initialProps, { effects = false } = {}) {
  const cells = [];
  const pending = [];
  let cursor = 0;
  let tree;
  let dirty = false;
  let currentProps = initialProps;
  const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const dispatcher = {
    useContext(context) { return context._currentValue; },
    useState(initial) {
      const index = cursor++;
      if (!cells[index]) cells[index] = { value: typeof initial === 'function' ? initial() : initial };
      return [
        cells[index].value,
        (next) => {
          const val = typeof next === 'function' ? next(cells[index].value) : next;
          if (!Object.is(val, cells[index].value)) {
            cells[index].value = val;
            dirty = true;
          }
        },
      ];
    },
    useReducer(reducer, initial) {
      const [state, set] = dispatcher.useState(initial);
      return [state, (action) => set((prev) => reducer(prev, action))];
    },
    useRef(initial) {
      const index = cursor++;
      if (!cells[index]) cells[index] = { value: { current: initial } };
      return cells[index].value;
    },
    useMemo(fn, deps) {
      const index = cursor++;
      if (!cells[index] || !same(cells[index].deps, deps)) cells[index] = { value: fn(), deps };
      return cells[index].value;
    },
    useCallback(fn, deps) { return dispatcher.useMemo(() => fn, deps); },
    useId() {
      const index = cursor++;
      if (!cells[index]) cells[index] = { value: `tc-id-${index}` };
      return cells[index].value;
    },
    useEffect(fn, deps) {
      const index = cursor++;
      if (!cells[index] || !same(cells[index].deps, deps)) {
        const prev = cells[index];
        cells[index] = { deps };
        if (effects) {
          pending.push(() => {
            prev?.cleanup?.();
            cells[index].cleanup = fn();
          });
        }
      }
    },
    useLayoutEffect(fn, deps) { dispatcher.useEffect(fn, deps); },
    useInsertionEffect(fn, deps) { dispatcher.useEffect(fn, deps); },
    useSyncExternalStore(_sub, getSnap) { return getSnap(); },
    useEffectEvent(fn) {
      const cell = dispatcher.useRef(null);
      cell.current = fn;
      return dispatcher.useMemo(() => (...args) => cell.current(...args), []);
    },
  };
  function render(nextProps = currentProps) {
    currentProps = nextProps;
    for (let pass = 0; pass < 6; pass++) {
      cursor = 0;
      dirty = false;
      const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
      const prev = internals.H;
      internals.H = withMemoCache(dispatcher);
      try { tree = component(currentProps); } finally { internals.H = prev; }
      if (!dirty) break;
    }
    return tree;
  }
  render();
  return {
    render,
    get tree() { return tree; },
    async flush() {
      while (pending.length) {
        const batch = pending.splice(0);
        for (const fn of batch) fn();
      }
      await new Promise((r) => setImmediate(r));
      return render();
    },
    close() { for (const cell of cells) cell?.cleanup?.(); },
  };
}

function collectNodes(tree) {
  const out = [];
  for (const node of React.Children.toArray(tree)) {
    if (React.isValidElement(node)) {
      out.push(node);
      for (const slot of ['children', 'leading', 'trailing']) {
        if (node.props && slot in node.props) out.push(...collectNodes(node.props[slot]));
      }
    }
  }
  return out;
}

test('R18: CloudPendingPromptCard reconciles localChecked on deduped/failed toggle & respondBusy drop, and CloudView never deadlocks busy=true', async () => {
  const prompt = {
    kind: 'question',
    title: 'Choose checks',
    multiSelect: true,
    escAllowed: true,
    options: [
      { index: 0, label: 'Lint', selected: true, checked: false },
      { index: 1, label: 'Tests', selected: false, checked: false },
      { index: 2, label: 'Submit', selected: false },
    ],
  };

  // 1. Toggle returning { ok: true, deduped: true } immediately reverts optimistic localChecked[1] back to authoritative false.
  let toggleResult = { ok: true, deduped: true };
  const dispatched = [];
  const fCard = renderFixture(CloudUi.CloudPendingPromptCard, {
    sessionId: 'c1',
    prompt,
    respondBusy: false,
    onRespond: async (opts, actionKey) => {
      dispatched.push({ opts, actionKey });
      return toggleResult;
    },
    onOpenTerminal: () => {},
  }, { effects: true });

  const opt1Wrap = () => collectNodes(fCard.tree).find((n) => n.props?.['data-testid'] === 'antigravity-cloud-prompt-opt-1');
  const opt1Btn = () => opt1Wrap().props.children;
  assert.equal(opt1Btn().props.pressed, false);

  opt1Btn().props.onClick({ stopPropagation() {}, currentTarget: { ownerDocument: { getSelection: () => null } } });
  fCard.render();
  assert.equal(opt1Btn().props.pressed, true, 'optimistic toggle updates immediately');
  await new Promise((r) => setTimeout(r, 5));
  fCard.render();
  assert.equal(opt1Btn().props.pressed, false, 'deduped toggle reverts optimistic localChecked back to authoritative opt.checked');

  // 2. Successful toggle holds optimistic checked=true until respondBusy transitions true -> false without echo, then reconciles to authoritative checked.
  toggleResult = { ok: true };
  opt1Btn().props.onClick({ stopPropagation() {}, currentTarget: { ownerDocument: { getSelection: () => null } } });
  fCard.render();
  await new Promise((r) => setTimeout(r, 5));
  fCard.render();
  assert.equal(opt1Btn().props.pressed, true);
  fCard.render({ sessionId: 'c1', prompt, respondBusy: true, onRespond: async () => ({ ok: true }), onOpenTerminal: () => {} });
  await fCard.flush();
  fCard.render({ sessionId: 'c1', prompt, respondBusy: false, onRespond: async () => ({ ok: true }), onOpenTerminal: () => {} });
  await fCard.flush();
  assert.equal(opt1Btn().props.pressed, false, 'respondBusy true -> false reconciles un-echoed optimistic flip to authoritative state');
  fCard.close();

  // 3. Static + handler verification of SourceAntigravityCloudViewInner busy lock clearing on deduped, respondBusy drop, and safety timer.
  const cloudSrc = await fs.readFile(path.join(ROOT, 'src/source-antigravity-cloud.jsx'), 'utf8');
  assert.match(cloudSrc, /if \(!isToggle && res && \(res\.ok === false \|\| res\.deduped === true\)\)/, 'clears respondingPrompt when backend dedups a distinct action');
  assert.match(cloudSrc, /if \(wasBusy && !respondBusy\)\s*\{\s*setRespondingPrompt/, 'clears respondingPrompt when snapshot.respondBusy transitions true -> false');
  assert.match(cloudSrc, /setTimeout\(\(\) => \{\s*setRespondingPrompt/, 'safety timeout prevents permanent busy=true deadlock');
});

test('R19/R31/R33/R50: single Open terminal button, v4 Question surfaces without nested epitaxy-answer-option or border-border, and strict HTTPS authUrl', () => {
  // R19/R31: optionsPending renders Open terminal ONCE.
  const pendingHtml = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, {
      sessionId: 'c1',
      prompt: { kind: 'approval', title: 'Run this command?', optionsPending: true, options: [] },
      onOpenTerminal: () => {},
    }),
  );
  assert.equal([...pendingHtml.matchAll(/Open terminal/g)].length, 1, 'optionsPending has single Open terminal button');
  assert.equal([...pendingHtml.matchAll(/data-testid="antigravity-cloud-prompt-terminal"/g)].length, 1);

  // R19/R31: auth fallback (no text input, no options) renders Open terminal ONCE.
  const authFallbackHtml = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, {
      sessionId: 'c1',
      prompt: { kind: 'auth', title: 'Sign in required', expectsTextInput: false, expectsYesNo: false, options: [] },
      onOpenTerminal: () => {},
    }),
  );
  assert.equal([...authFallbackHtml.matchAll(/Open terminal/g)].length, 1, 'auth fallback has single Open terminal button');
  assert.equal([...authFallbackHtml.matchAll(/data-testid="antigravity-cloud-prompt-terminal"/g)].length, 1);

  // R33: no hardcoded bg-surface-2, no dead border-border, no inverted bg-surface-1, no nested .epitaxy-answer-option, and shortcut inside <button>.
  const qHtml = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, {
      sessionId: 'c1',
      prompt: {
        kind: 'question',
        title: 'Pick cache policy',
        options: [
          { index: 0, label: 'Yes, add cache', selected: true },
          { index: 1, label: 'No, keep stateless', selected: false },
          { index: 2, label: 'Skip for now', selected: false },
        ],
      },
      onRespond: () => {},
      onOpenTerminal: () => {},
    }),
  );
  assert.doesNotMatch(qHtml, /\bbg-surface-2\b/, 'omits hardcoded bg-surface-2 on card section');
  assert.doesNotMatch(qHtml, /\bborder-border\b/, 'omits nonexistent border-border utility');
  assert.doesNotMatch(qHtml, /\bbg-surface-1\b/, 'omits inverted bg-surface-1 container');
  assert.equal([...qHtml.matchAll(/epitaxy-answer-option/g)].length, 3, 'exactly one .epitaxy-answer-option class per option row (never nested)');
  assert.match(qHtml, /<button[^>]*>[\s\S]*?data-cds="Shortcut"[\s\S]*?<\/button>/, 'digit shortcut rendered inside full-width button');
  assert.doesNotMatch(pendingHtml, /\bbg-surface-2\b/);
  assert.doesNotMatch(authFallbackHtml, /\bbg-surface-2\b/);

  // R50: sanitizeSafeAuthUrl accepts HTTPS & loopback HTTP, strips trailing punctuation, and rejects plaintext non-loopback HTTP & userinfo.
  assert.equal(CloudUi.sanitizeSafeAuthUrl('https://accounts.google.com/o/oauth2/auth?foo=bar.'), 'https://accounts.google.com/o/oauth2/auth?foo=bar');
  assert.equal(CloudUi.sanitizeSafeAuthUrl('http://localhost:8080/callback'), 'http://localhost:8080/callback');
  assert.equal(CloudUi.sanitizeSafeAuthUrl('http://127.0.0.1:43123/cb'), 'http://127.0.0.1:43123/cb');
  assert.equal(CloudUi.sanitizeSafeAuthUrl('http://untrusted.example/x'), null);
  assert.equal(CloudUi.sanitizeSafeAuthUrl('http://accounts.google.com/oauth'), null);
  assert.equal(CloudUi.sanitizeSafeAuthUrl('http://localhost.evil.com/cb'), null);
  assert.equal(CloudUi.sanitizeSafeAuthUrl('https://accounts.google.com@evil.com/auth'), null);
  assert.equal(CloudUi.sanitizeSafeAuthUrl('javascript:alert(1)'), null);

  const plaintextAuthHtml = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, {
      sessionId: 'c1',
      prompt: {
        kind: 'auth',
        title: 'Sign in required',
        authUrl: 'http://untrusted.example/oauth',
        expectsTextInput: true,
        options: [],
      },
      onOpenExternal: () => {},
    }),
  );
  assert.doesNotMatch(plaintextAuthHtml, /http:\/\/untrusted\.example\/oauth/, 'plaintext http:// authUrl never renders as clickable link');
});

test('R20/R21/R27/R29/R32/R39/R49/R53: 1-based question progress, multi-select Submit separation, domain No/Skip options, hotkey guards, spawnLabel, warning dedup, queued gutter & localization', async () => {
  const bodyEl = { tagName: 'BODY', closest() { return null; }, getAttribute() { return null; } };

  // R20 (1): 0-based questionIndex renders 1-based progress pill (0 -> 1/3, 2 -> 3/3).
  const q1Html = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, {
      sessionId: 'c1',
      prompt: {
        kind: 'question',
        title: 'First question',
        questionIndex: 0,
        questionCount: 3,
        options: [{ index: 0, label: 'Option A', selected: true }],
      },
      onRespond: () => {},
    }),
  );
  assert.match(q1Html, />1\/3</);
  const q3Html = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, {
      sessionId: 'c1',
      prompt: {
        kind: 'question',
        title: 'Third question',
        questionIndex: 2,
        questionCount: 3,
        options: [{ index: 0, label: 'Option A', selected: true }],
      },
      onRespond: () => {},
    }),
  );
  assert.match(q3Html, />3\/3</);

  // R20 (2): Multi-select trailing Submit option is excluded from checkbox rows, and Submit click / ⌘↵ send `{ submitMultiSelect: true }`.
  const multiWithSubmit = {
    kind: 'question',
    title: 'Pick modules',
    multiSelect: true,
    submitOptionIndex: 2,
    options: [
      { index: 0, label: 'Auth', selected: true, checked: true },
      { index: 1, label: 'Billing', selected: false, checked: false },
      { index: 2, label: 'Submit', selected: false, isSubmitRow: true },
    ],
  };
  const multiHtml = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, { sessionId: 'c1', prompt: multiWithSubmit, onRespond: () => {} }),
  );
  assert.equal([...multiHtml.matchAll(/epitaxy-answer-option/g)].length, 2, 'Submit row excluded from checkbox list');
  assert.doesNotMatch(multiHtml, /data-testid="antigravity-cloud-prompt-opt-2"/, 'Submit not rendered as checkbox row');
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', metaKey: true }, bodyEl, multiWithSubmit),
    { submitMultiSelect: true },
    '⌘↵ sends submitMultiSelect:true even when explicit trailing Submit row is present so service queues behind toggle hold',
  );
  const submitClicks = [];
  const fMultiSubmit = renderFixture(CloudUi.CloudPendingPromptCard, {
    sessionId: 'c1',
    prompt: multiWithSubmit,
    onRespond: (opts) => submitClicks.push(opts),
  });
  const submitBtnEl = collectNodes(fMultiSubmit.tree).find((n) => n.props?.['data-testid'] === 'antigravity-cloud-question-submit');
  assert.ok(submitBtnEl, 'multi-select Submit button rendered');
  submitBtnEl.props.onClick();
  assert.deepEqual(submitClicks, [{ submitMultiSelect: true }], 'Submit button click sends submitMultiSelect:true even when submitRow exists');
  assert.equal(
    CloudUi.resolvePendingPromptKeyAction({ key: '3' }, bodyEl, multiWithSubmit, { allowDigits: true }),
    null,
    'digit 3 does not Space-toggle trailing Submit row',
  );

  // R20 (3): Domain choices starting with No / Skip stay selectable in Question cards (never silently dropped).
  const domainQuestion = {
    kind: 'question',
    title: 'Add Redis caching?',
    denyOptionIndex: 1,
    options: [
      { index: 0, label: 'Yes, add cache', selected: true },
      { index: 1, label: 'No, keep stateless', selected: false },
      { index: 2, label: 'Skip for now', selected: false },
    ],
  };
  const domainHtml = renderToStaticMarkup(
    h(CloudUi.CloudPendingPromptCard, { sessionId: 'c1', prompt: domainQuestion, onRespond: () => {} }),
  );
  assert.match(domainHtml, /Yes, add cache/);
  assert.match(domainHtml, /No, keep stateless/);
  assert.match(domainHtml, /Skip for now/);
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: '2' }, bodyEl, domainQuestion, { allowDigits: true }),
    { optionIndex: 1, cancel: false },
  );
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyAction({ key: '3' }, bodyEl, domainQuestion, { allowDigits: true }),
    { optionIndex: 2, cancel: false },
  );

  // R21: Empty-options non-auth card rejects Escape; SELECT / combobox / searchbox block hotkeys; feedbackText submits on Escape; feedback-only deny opens input.
  const emptyApproval = { kind: 'approval', title: 'Run this command?', options: [], optionsPending: false, escAllowed: true };
  assert.equal(CloudUi.resolvePendingPromptKeyIntent({ key: 'Escape' }, bodyEl, emptyApproval, { armed: true }), null);

  const selectEl = { tagName: 'SELECT', value: 'a', closest() { return null; }, getAttribute() { return null; } };
  const comboEl = { tagName: 'DIV', textContent: 'q', closest() { return null; }, getAttribute(k) { return k === 'role' ? 'combobox' : null; } };
  const searchEl = { tagName: 'DIV', textContent: 'q', closest() { return null; }, getAttribute(k) { return k === 'role' ? 'searchbox' : null; } };
  const approvalWithFeedback = {
    kind: 'approval',
    title: 'Run this command?',
    feedbackOptionIndex: 1,
    options: [
      { index: 0, label: 'Yes, allow once', selected: true },
      { index: 1, label: 'No, and tell Antigravity what to do differently', selected: false },
    ],
  };
  assert.equal(CloudUi.resolvePendingPromptKeyIntent({ key: 'Escape' }, selectEl, approvalWithFeedback), null);
  assert.equal(CloudUi.resolvePendingPromptKeyIntent({ key: 'Escape' }, comboEl, approvalWithFeedback), null);
  assert.equal(CloudUi.resolvePendingPromptKeyIntent({ key: 'Escape' }, searchEl, approvalWithFeedback), null);
  assert.deepEqual(
    CloudUi.resolvePendingPromptKeyIntent({ key: 'Escape' }, bodyEl, approvalWithFeedback, { feedbackText: 'Use bun instead' }),
    { type: 'action', action: { optionIndex: 1, text: 'Use bun instead', cancel: false } },
  );
  // Clicking feedback-only denyDecision while closed opens feedback input instead of sending empty text.
  const feedbackCalls = [];
  const fFeedback = renderFixture(CloudUi.CloudPendingPromptCard, {
    sessionId: 'c1',
    prompt: approvalWithFeedback,
    onRespond: (opts) => feedbackCalls.push(opts),
  });
  const approvalActionsEl = collectNodes(fFeedback.tree).find((n) => n.props && 'deny' in n.props && 'allows' in n.props);
  approvalActionsEl.props.deny.onClick();
  fFeedback.render();
  assert.equal(feedbackCalls.length, 0, 'clicking feedback-only deny while closed does not submit empty text');
  assert.ok(collectNodes(fFeedback.tree).some((n) => n.props?.['data-testid'] === 'antigravity-cloud-prompt-feedback-input'), 'opens feedback textarea');

  // R27: resolveCloudSpawnLabel yields to normal working line when tool rows exist (itemsLength > 0).
  assert.equal(CloudUi.resolveCloudSpawnLabel({ liveStatusText: 'Running tool…', itemsLength: 1 }), null);
  assert.equal(CloudUi.resolveCloudSpawnLabel({ liveStatusText: 'Reviewing…', itemsLength: 2 }), null);
  assert.equal(CloudUi.resolveCloudSpawnLabel({ liveStatusText: 'Running tool…', itemsLength: 0 }), 'Running tool…');
  assert.equal(CloudUi.resolveCloudSpawnLabel({ liveStatusText: 'Reviewing…', itemsLength: 0 }), 'Reviewing…');

  // R29: parseCloudPromptBody strips Warning: / ⚠ prefix so structured warnings never render twice.
  const parsedWarn = CloudUi.parseCloudPromptBody({
    kind: 'approval',
    body: 'git reset --hard\nWarning: Destructive git command\n⚠ Modifies tracked files',
    detail: 'git reset --hard',
    warning: 'Destructive git command Modifies tracked files',
  });
  assert.deepEqual(parsedWarn.proseLines, [], 'warning lines deduplicated out of proseLines');
  assert.equal(parsedWarn.warningText, 'Destructive git command Modifies tracked files');

  const parsedSingleWarn = CloudUi.parseCloudPromptBody({
    kind: 'approval',
    body: 'rm -rf dist\n⚠ Permanent deletion',
    detail: 'rm -rf dist',
    warning: 'Permanent deletion',
  });
  assert.deepEqual(parsedSingleWarn.proseLines, []);
  assert.equal(parsedSingleWarn.warningText, 'Permanent deletion');

  // R32: Queued messages band uses display:contents wrapper (NOT .acv-dock-bands) so .sqm-band owns the single horizontal gutter.
  const queuedHtml = renderToStaticMarkup(
    h(CloudUi.SourceAntigravityCloudView, {
      session: { id: 'agy-cloud-q1', environmentName: 'Prod Cloud', status: 'running', responding: true },
      snapshot: { items: [], responding: true },
      queuedMessages: [{ id: 'q1', input: [{ type: 'text', text: 'Next step' }] }],
      composer: h('div'),
    }),
  );
  assert.match(queuedHtml, /<div class="contents" data-testid="antigravity-cloud-queued-band"><div class="sqm-band"/);

  // R26: CloudTerminalPane Find Escape guard, in-place restart without startedAt teardown, 0x0 resize guard, and clipboard paste.
  const cloudSrc = await fs.readFile(path.join(ROOT, 'src/source-antigravity-cloud.jsx'), 'utf8');
  assert.match(cloudSrc, /if \(event\.key === 'Escape' && !isComposingEvent\(event\) && findOpenRef\.current\)/);
  assert.match(cloudSrc, /\}, \[sessionId, cloudApi, retryAttempt\]\);/, 'startedAt removed from xterm mount useEffect deps');
  assert.match(cloudSrc, /restartHandlerRef\.current\?\.\(startedAt\);/);
  assert.match(cloudSrc, /const isHostVisible = \(\) =>/);
  assert.match(cloudSrc, /if \(card\?\.closest|!card\?\.isConnected \|\| card\.closest\('\[inert\], \[data-split-inactive\]'\)/);

  // R28: Virtualized chapter tracking resolves raw items[] entryIndex instead of feedRows data-index and preserves knownDomIndex across chapter updates.
  const chapters = [
    { id: ChaptersModel.SESSION_START_ID, title: 'Session start', source: 'session', entryId: 'u0', entryIndex: 0 },
    { id: 'ch1', title: 'First', source: 'user', entryId: 'a5', entryIndex: 5 },
    { id: 'ch2', title: 'Second', source: 'user', entryId: 'a15', entryIndex: 15 },
  ];
  const rawItems = Array.from({ length: 20 }, (_, i) => ({ id: i === 0 ? 'u0' : `a${i}` }));
  ChaptersUi.registerChapterItemIndices('virt-sess-1', rawItems);
  assert.equal(ChaptersUi.lookupChapterItemIndex('virt-sess-1', 'a12'), 12);
  // Even when virtualized feedRows firstDomIndex is 2 (smaller than ch1.entryIndex=5!) and knownDomIndex is empty,
  // firstMountedEntryIndex=12 resolves accurately so ch1 (5 < 12) stays active instead of falling back to Session start!
  const boundary = ChaptersUi.resolveVirtualizedFirstEntryIndex(chapters, {
    firstDomIndex: 2,
    firstMountedEntryIndex: ChaptersUi.lookupChapterItemIndex('virt-sess-1', 'a12'),
    mountedAnchorIds: new Set(),
    knownDomIndex: new Map(),
  });
  assert.equal(boundary, 12);
  assert.equal(
    ChaptersModel.activeChapterId(chapters, {
      canScroll: true,
      distanceToBottomPx: 500,
      viewportTopPx: 100,
      firstEntryIndex: boundary,
      getAnchorTop: () => null,
    }),
    'ch1',
  );
  // Without any mapping (no mounted chapter, no firstMountedEntryIndex, empty knownDomIndex), never compare feedRows firstDomIndex against raw entryIndex.
  assert.equal(
    ChaptersUi.resolveVirtualizedFirstEntryIndex(chapters, { firstDomIndex: 2, mountedAnchorIds: new Set(), knownDomIndex: new Map() }),
    -1,
  );
  const chaptersSrc = await fs.readFile(path.join(ROOT, 'src/source-chapters.jsx'), 'utf8');
  assert.match(chaptersSrc, /const knownDomIndexRef = useRef\(\{ key: scrollKey, map: new Map\(\) \}\);/);

  // R49 & R53: localizePromptText handles Warning:, Allow shell command?, and localizeCloudErrorText translates Windows node-pty template in zh-CN.
  SsrI18n.setLocale('zh-CN');
  try {
    assert.match(CloudUi.localizePromptText('Warning: Destructive action'), /^警告:/);
    assert.match(CloudUi.localizePromptText('Reason: Need status'), /^原因：/);
    assert.match(
      CloudUi.localizeCloudErrorText('Interactive cloud terminal requires node-pty on Windows (EACCES).'),
      /Windows 上使用交互式云端终端需要 node-pty（EACCES）。/,
    );
    assert.equal(typeof CloudUi.localizePromptText('Allow shell command?'), 'string');
  } finally {
    SsrI18n.setLocale('en-US');
  }
});

test('Round 2 E2E: parser -> CloudPendingPromptCard & CloudAwaitingHoverCardBody questionIndex 0-based parity + rapid toggle -> Submit', async () => {
  const { createVtScreen, extractCloudTranscript } = await import('../electron/antigravity-cloud-parser.mjs');
  const AwaitingBody = await server.ssrLoadModule('/src/frame-sidebar-nav-awaiting-body.jsx');
  const { createAntigravityCloudService } = createRequire(import.meta.url)('../electron/antigravity-cloud-service.cjs');

  // 1) End-to-end parser -> CloudPendingPromptCard & CloudAwaitingHoverCardBody for Question 1..3 of 3.
  for (const [num, expectedIdx] of [[1, 0], [2, 1], [3, 2]]) {
    const vt = createVtScreen({ cols: 100, rows: 30 });
    vt.write(
      `Question ${num} of 3\r\n` +
      'Select linters to enable:\r\n' +
      '  > [ ] ESLint\r\n' +
      '    [ ] Prettier\r\n' +
      '    Submit\r\n' +
      '  ↑/↓ / tab · space toggle · enter submit · esc to cancel\r\n',
    );
    const snap = extractCloudTranscript(vt, { telemetry: { agent_state: 'working' }, running: true });
    assert.equal(snap.pendingPrompt?.questionIndex, expectedIdx, `Question ${num} of 3 must emit 0-based questionIndex ${expectedIdx}`);
    assert.equal(snap.pendingPrompt?.questionCount, 3);

    const cardHtml = renderToStaticMarkup(
      h(CloudUi.CloudPendingPromptCard, { sessionId: 'e2e-q', prompt: snap.pendingPrompt, onRespond: () => {} }),
    );
    const hoverHtml = renderToStaticMarkup(
      h(AwaitingBody.CloudAwaitingHoverCardBody, { cloudId: 'e2e-q', prompt: snap.pendingPrompt, onRespond: () => {}, onOpen: () => {} }),
    );
    const expectedLabel = `${num}/3`;
    assert.ok(cardHtml.includes(`>${expectedLabel}<`), `CloudPendingPromptCard must render ${expectedLabel}, got: ${cardHtml}`);
    assert.ok(hoverHtml.includes(`>${expectedLabel}<`), `CloudAwaitingHoverCardBody must render ${expectedLabel}, got: ${hoverHtml}`);
    assert.ok(!hoverHtml.includes('>4/3<'), 'CloudAwaitingHoverCardBody must never overflow to 4/3');
  }

  // Clamping guard on out-of-range questionIndex values in both UI surfaces.
  const overflowPrompt = { kind: 'question', title: 'Overflow check', questionIndex: 5, questionCount: 3, options: [{ index: 0, label: 'Yes', selected: true }] };
  const underflowPrompt = { kind: 'question', title: 'Underflow check', questionIndex: -2, questionCount: 3, options: [{ index: 0, label: 'Yes', selected: true }] };
  assert.match(renderToStaticMarkup(h(AwaitingBody.CloudAwaitingHoverCardBody, { cloudId: 'c', prompt: overflowPrompt, onRespond: () => {} })), />3\/3</);
  assert.match(renderToStaticMarkup(h(AwaitingBody.CloudAwaitingHoverCardBody, { cloudId: 'c', prompt: underflowPrompt, onRespond: () => {} })), />1\/3</);
  assert.match(renderToStaticMarkup(h(CloudUi.CloudPendingPromptCard, { sessionId: 'c', prompt: overflowPrompt, onRespond: () => {} })), />3\/3</);
  assert.match(renderToStaticMarkup(h(CloudUi.CloudPendingPromptCard, { sessionId: 'c', prompt: underflowPrompt, onRespond: () => {} })), />1\/3</);

  // 2) End-to-end UI card Submit click + ⌘↵ -> real antigravity-cloud-service during 400ms toggle hold!
  const fakeProcs = [];
  const svc = createAntigravityCloudService({
    findBinary: () => '/mock/agy',
    shellProxy: async () => ({}),
    baseEnv: { PATH: '/usr/bin' },
    enableBridge: false,
    loadPty: () => ({
      module: {
        spawn() {
          const dataListeners = [];
          const exitListeners = [];
          const proc = {
            pid: 55101,
            writes: [],
            write(d) { this.writes.push(d); },
            resize() {},
            kill() { exitListeners.forEach((fn) => fn({ exitCode: 0 })); },
            onData(fn) { dataListeners.push(fn); return { dispose() {} }; },
            onExit(fn) { exitListeners.push(fn); return { dispose() {} }; },
            emitData(s) { dataListeners.forEach((fn) => fn(s)); },
          };
          fakeProcs.push(proc);
          return proc;
        },
      },
    }),
  });
  try {
    const started = await svc.start({});
    const sid = started.session.id;
    const proc = fakeProcs[0];
    proc.emitData(
      '\x1b[2J\x1b[HQuestion 1 of 3\r\n' +
      'Select linters to enable:\r\n' +
      '  > [ ] ESLint\r\n' +
      '    [ ] Prettier\r\n' +
      '    Submit\r\n' +
      '  ↑/↓ / tab · space toggle · enter submit · esc to cancel\r\n',
    );
    const livePrompt = svc.snapshot({ id: sid }).snapshot.pendingPrompt;
    assert.equal(livePrompt?.questionIndex, 0);
    assert.equal(livePrompt?.submitOptionIndex, 2);

    // Toggle checkbox 0 then immediately click Submit button from CloudPendingPromptCard within 400ms hold.
    const results = [];
    const fixture = renderFixture(CloudUi.CloudPendingPromptCard, {
      sessionId: sid,
      prompt: livePrompt,
      onRespond: (opts) => {
        const res = svc.respond({ id: sid, ...opts });
        results.push({ opts, res });
        return res;
      },
    });
    const opt0Row = collectNodes(fixture.tree).find((n) => n.props?.['data-testid'] === 'antigravity-cloud-prompt-opt-0');
    const opt0Btn = collectNodes(opt0Row).find((n) => typeof n.props?.onClick === 'function');
    const submitBtn = collectNodes(fixture.tree).find((n) => n.props?.['data-testid'] === 'antigravity-cloud-question-submit');
    opt0Btn.props.onClick({ stopPropagation() {}, currentTarget: { ownerDocument: { getSelection: () => null } } });
    submitBtn.props.onClick();

    assert.deepEqual(results, [
      { opts: { toggleIndex: 0 }, res: { ok: true } },
      { opts: { submitMultiSelect: true }, res: { ok: true } },
    ]);
    await new Promise((r) => setTimeout(r, 180));
    assert.deepEqual(proc.writes, [' ', '\x1b[B\x1b[B', '\r']);

    // Delayed checkbox echo before prompt closes must NOT clear respondBusy.
    proc.emitData(
      '\x1b[2J\x1b[HQuestion 1 of 3\r\n' +
      'Select linters to enable:\r\n' +
      '  > [x] ESLint\r\n' +
      '    [ ] Prettier\r\n' +
      '    Submit\r\n' +
      '  ↑/↓ / tab · space toggle · enter submit · esc to cancel\r\n',
    );
    assert.equal(svc.snapshot({ id: sid }).snapshot.respondBusy, true);

    // Transition to Question 2 of 3 clears post-submit hold; verify ⌘↵ after toggle 0 also queues and succeeds.
    proc.writes.length = 0;
    proc.emitData(
      '\x1b[2J\x1b[HQuestion 2 of 3\r\n' +
      'Select test runners:\r\n' +
      '  > [ ] Vitest\r\n' +
      '    [ ] Playwright\r\n' +
      '    Submit\r\n' +
      '  ↑/↓ / tab · space toggle · enter submit · esc to cancel\r\n',
    );
    const livePrompt2 = svc.snapshot({ id: sid }).snapshot.pendingPrompt;
    assert.equal(svc.snapshot({ id: sid }).snapshot.respondBusy, false);
    assert.equal(livePrompt2?.questionIndex, 1);

    const bodyEl = { tagName: 'BODY', closest() { return null; }, getAttribute() { return null; } };
    assert.deepEqual(svc.respond({ id: sid, toggleIndex: 0 }), { ok: true });
    const modEnterAction = CloudUi.resolvePendingPromptKeyAction({ key: 'Enter', metaKey: true }, bodyEl, livePrompt2);
    assert.deepEqual(modEnterAction, { submitMultiSelect: true });
    assert.deepEqual(svc.respond({ id: sid, ...modEnterAction }), { ok: true });
    await new Promise((r) => setTimeout(r, 180));
    assert.deepEqual(proc.writes, [' ', '\x1b[B\x1b[B', '\r']);
  } finally {
    await svc.dispose();
  }
});

test('Cloud restart flushes queued xterm bytes before the next replay', async () => {
  const { Terminal } = (await import('@xterm/xterm')).default;
  const term = new Terminal({cols:80, rows:12, allowProposedApi:true});
  try {
    term.write('OLD_SESSION\r\n'.repeat(20) + '\x1b]0;unfinished');
    CloudUi.queueCloudTerminalReset(term);
    await new Promise(resolve => term.write('CURRENT',resolve));
    const b = term.buffer.active;
    assert.equal(Array.from({length:b.length},(_,i)=>b.getLine(i).translateToString(true)).join(''),'CURRENT');
  } finally { term.dispose(); }
});

test('Cloud sidebar approval sends the displayed card token, including after a repaint', async () => {
  const {CloudAwaitingHoverCardBody} = await server.ssrLoadModule('/src/frame-sidebar-nav-awaiting-body.jsx');
  const calls = [];
  const props = {cloudId:'c', promptToken:'old', prompt:{kind:'approval',title:'Run?',options:[{index:0,label:'Yes'}]},
    onRespond:(id,opts)=>calls.push([id,opts.expectedPrompt])};
  const fixture=renderFixture(CloudAwaitingHoverCardBody,props);
  const old=collectNodes(fixture.tree).find(n=>n.props['data-cloud-hover-option']==='0');
  fixture.render({...props,promptToken:'new'});
  old.props.onClick();
  assert.deepEqual(calls,[['c','old']]);
  fixture.close();
});

test('Cloud composer disables sending, model and permission while a terminal picker owns input', () => {
  for(const livePicker of [true,false]) {
    const fixture=renderFixture(CloudUi.SourceAntigravityCloudComposer,{
      session:{id:'c',status:'running'},snapshot:{livePicker},draft:'hello',onQueueMessage:()=>{},
    });
    const props=collectNodes(fixture.tree).find(n=>n.props.commandScope==='cloud:c').props;
    assert.equal(props.canSubmit,!livePicker);
    assert.equal(props.permissionDisabled,livePicker);
    assert.equal(props.modelDisabled,livePicker);
    assert.equal(props.queueEnabled,!livePicker);
    fixture.close();
  }
});

test('Cloud main card keeps the original approval identity across an uncommitted click', async () => {
  const sent=[];
  const props={
    session:{id:'c',status:'running'},snapshot:{promptToken:'visible',pendingPrompt:{
      kind:'approval',title:'Run?',detail:'printf first',options:[{index:0,label:'Yes'}],
    }},
    onRespondPrompt:(id,opts)=>{sent.push([id,opts.expectedPrompt]);return {ok:false,stale:true};},
  };
  const inner=CloudUi.SourceAntigravityCloudView(props).props.children.type;
  const f=renderFixture(inner,props);
  const card=collectNodes(f.tree).find(n=>n.type===CloudUi.CloudPendingPromptCard);
  assert.ok(card);
  f.render({...props,snapshot:{promptToken:'new',pendingPrompt:{...props.snapshot.pendingPrompt,detail:'printf second'}}});
  await card.props.onRespond({optionIndex:0});
  assert.deepEqual(sent,[['c','visible']]);
  f.close();
});
