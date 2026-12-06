import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

import {
  START_RESULT,
  startOutcome,
  parseDemonstration,
  demonstrationLead,
  demonstrationRows,
  demonstrationTitle,
  demonstrationOf,
} from '../src/watch-record-model.mjs';
import {
  computerUseAction,
  computerUseLabel,
  computerUseIcon,
  computerUseToolName,
  computerUseAccessRequest,
  computerUseAccessRows,
  computerUseAccessTitle,
  computerUseTakeoverRequest,
  computerUseTeachRequest,
  screenshotMarker,
  activeComputerUse,
} from '../src/computer-use-model.mjs';
import { appToolLabel, appToolCall } from '../src/agent-tool-titles.mjs';
import { approvalCardModel, ELICITATION } from '../src/approval-card-model.mjs';
import {
  mcpCallOf,
  officialToolName,
  findMcpAppTool,
  toMcpAppTool,
  groupAroundMcpAppRows,
  sessionMcpAppServers,
  coreServesMcpApps,
  VISUALIZE_SERVER_UUID,
} from '../src/mcp-app-model.mjs';
import {
  createBtwPaneController,
  btwChildren,
  btwPaneTabs,
  nextBtwTab,
  ownBtwItems,
} from '../src/btw-pane-controller.mjs';
import { btwTabMenuState, sideSessionDetachable } from '../src/btw-tab-menu-model.mjs';
import { btwSessionNotice, sendFailureToasts } from '../src/btw-session-notice-model.mjs';
import { popoutsAfterDocked } from '../src/popout-docked.mjs';
import { btwPopoutView, btwPopoutRequest, btwPopoutHolds, btwDockTarget } from '../src/popout-restore-btw.mjs';
import { turnToolOf, codeTurnTail, settledWrapUps, withTurnBoxRows } from '../src/turn-plan-model.mjs';
import { localSessionsBridge } from '../src/turn-plan-bridge.mjs';
import { proposalToolRecord, proposalTaskId, turnProposals, proposalOutcomes } from '../src/proposal-group-model.mjs';
import { proposalStartedRequest, proposalOutcomeRequest } from '../src/proposal-launch.mjs';
import { artifactRenderer, artifactActions, artifactToolCall, withArtifactChips } from '../src/chat-artifact-model.mjs';
import { buildContextUsageReport, estimateTokens } from '../src/context-breakdown-model.mjs';
import { localSessionRecord, railFolders, railMetaFromRecord } from '../src/session-rail-meta-model.mjs';
import { sessionMcpCounts, sdkStatus } from '../src/session-rail-connectors-model.mjs';
import { environmentDefaultBranch, environmentGitInfo, environmentWorkspace } from '../src/saved-environment-model.mjs';
import { startBranchMissing, startBranchCheck, heldStartKey, heldStartStep, branchMissingValues } from '../src/branch-picker-model.mjs';
import { sidebarSectionsList, buildSidebarSections, sessionsViewPatch } from '../src/sidebar-sections-layout.mjs';
import { coworkReadState, readStateUnread, readStateMarkedRead } from '../src/frame-sidebar-read-state.mjs';
import { buildSessionsPageRows } from '../src/sessions-page-model.mjs';
import { sessionsPageRoute, isSessionsPageRoute, replaceSessionsPageSurface } from '../src/sessions-page-navigation.mjs';
import { readSessionsPageSearch, rememberSessionsPageSearch, clearSessionsPageSearches } from '../src/sessions-page-search-state.mjs';
import { runsPaneTaskId, runsPaneModel, runStatus, runsTaskIdName } from '../src/runs-pane-model.mjs';
import { keptAwakeDuration, keptAwakeShownFor, keptAwakeNotice, createKeptAwakeStore } from '../src/kept-awake-model.mjs';
import { diffPayload } from '../src/diff-context-model.mjs';
import { isLargeDiff, withComparisonFiles, withRawFiles, createPatchFetchQueue, lazyDiffScope } from '../src/diff-file-list-model.mjs';
import { isAbsolutePath, normalizePath, pathBasename, relativeTo, toFileUrl } from '../src/host-path-model.mjs';
import { revealInFileManagerLabel, fileManagerName } from '../src/file-manager-labels.mjs';

test('1. Computer Use, Watch & Record, and Chrome Bridge models', () => {
  assert.deepEqual(startOutcome(START_RESULT.Started), { kind: 'started' });
  assert.deepEqual(startOutcome(START_RESULT.NeedsMacPermissions), { kind: 'permissions' });
  assert.deepEqual(startOutcome('needs-cu-opt-in'), { kind: 'notice', message: 'needsCuOptIn' });

  const demoMsg = {
    type: 'userMessage',
    content: [{
      type: 'text',
      text: '<watch-record-demonstration durationMs="4200" steps="2" images="1">\nI recorded a demonstration of a desktop workflow for you to learn from.\n[0.5s] clicked in "Safari"\n[1.0s] full screen (100x100):\n</watch-record-demonstration>',
    }, {
      type: 'image',
      url: 'data:image/png;base64,AAAA',
    }],
  };
  const parsed = demonstrationOf(demoMsg);
  assert.ok(parsed);
  assert.equal(parsed.durationMs, 4200);
  assert.equal(demonstrationTitle(parsed.durationMs), 'Recorded demonstration (4.2s)');
  const lead = demonstrationLead(parsed);
  assert.ok(lead?.includes('recorded a demonstration'));
  const rows = demonstrationRows(parsed, lead);
  assert.ok(rows.some(r => r.kind === 'action' && r.action.app === 'Safari'));
  assert.ok(rows.some(r => r.kind === 'image'));

  // Computer use action + 0.1 screenshotMarker & activeComputerUse compatibility
  const clickItem = { type: 'computerUse', id: 'cu1', status: 'inProgress', action: { kind: 'click', x: 50, y: 25 } };
  const action = computerUseAction(clickItem);
  assert.equal(action.kind, 'click');
  assert.equal(computerUseToolName(action), 'left_click');
  assert.equal(computerUseIcon(action).name, 'Cursor');
  assert.equal(computerUseLabel(action, 'done').label, 'Clicked');
  assert.deepEqual(screenshotMarker(action, 100, 100), { kind: 'click', x: 0.5, y: 0.25 });
  assert.equal(activeComputerUse([clickItem])?.item.id, 'cu1');

  // Computer use access, takeover, and teach approval cards
  const accessParams = {
    mode: 'form',
    requestedSchema: { type: 'object', properties: {} },
    _meta: {
      codex_approval_kind: 'mcp_tool_call',
      persist: ['session'],
      computer_use_access: {
        reason: 'Open Terminal',
        apps: [{ bundleId: 'com.apple.Terminal', displayName: 'Terminal', tier: 'full', installed: true }],
        flags: { clipboardRead: true },
      },
    },
  };
  const accessReq = computerUseAccessRequest(accessParams);
  assert.ok(accessReq);
  const accessRows = computerUseAccessRows(accessReq);
  assert.equal(accessRows.flags.length, 1);
  assert.equal(accessRows.apps[0].risk, 'shell');
  assert.equal(computerUseAccessTitle(accessRows, 'DeepSeek').kind, 'capabilities');
  const accessCard = approvalCardModel({ method: ELICITATION, params: accessParams });
  assert.ok(accessCard.access);

  const takeoverCard = approvalCardModel({
    method: ELICITATION,
    params: {
      mode: 'form',
      requestedSchema: { type: 'object', properties: {} },
      _meta: { codex_approval_kind: 'mcp_tool_call', computer_use_takeover: { appName: 'Safari', becausePreferredBackground: false } },
    },
  });
  assert.ok(takeoverCard.takeover);

  const teachCard = approvalCardModel({
    method: ELICITATION,
    params: {
      mode: 'form',
      requestedSchema: { type: 'object', properties: {} },
      _meta: { codex_approval_kind: 'mcp_tool_call', computer_use_teach: { reason: 'Guide me', apps: [{ bundleId: 'com.apple.finder', displayName: 'Finder', tier: 'read' }] } },
    },
  });
  assert.ok(teachCard.teach);

  // Chrome bridge tool titles + approvals + preserved 0.1 side-session titles
  const nav = appToolLabel({ type: 'mcpToolCall', server: 'code_desktop', tool: 'chrome_navigate', arguments: { url: 'https://example.com' } }, 'done');
  assert.equal(nav.label, 'Opened a page');
  assert.equal(nav.meta, 'example.com');
  assert.ok(appToolCall({ type: 'mcpToolCall', server: 'code_desktop', tool: 'start_session', arguments: { title: 'Helper' } }));
  assert.ok(appToolCall({ type: 'mcpToolCall', server: 'code_desktop', tool: 'show_widget', arguments: { title: 'Chart' } }));

  const chromeSite = approvalCardModel({
    method: 'item/commandExecution/requestApproval',
    params: { codeDesktop: { agentTool: { kind: 'chrome-site', host: 'example.com', url: 'https://example.com' } } },
  });
  assert.match(chromeSite.title, /example\.com/);
  const chromeScript = approvalCardModel({
    method: 'item/commandExecution/requestApproval',
    params: { codeDesktop: { agentTool: { kind: 'chrome-script', host: 'example.com', url: 'https://example.com', code: 'document.title = "x"' } } },
  });
  assert.equal(chromeScript.detail?.text, 'document.title = "x"');
  assert.equal(chromeScript.allows.length, 2);
});

test('2. MCP Apps & Visualize model', () => {
  const widgetItem = { type: 'mcpToolCall', id: 'm1', server: 'code_desktop', tool: 'show_widget', status: 'completed', arguments: { title: 'Sales' } };
  assert.deepEqual(mcpCallOf(widgetItem), { server: 'code_desktop', tool: 'show_widget' });
  assert.equal(officialToolName(widgetItem), 'mcp__visualize__show_widget');

  const servers = sessionMcpAppServers({
    servers: [{
      name: 'visualize',
      uuid: VISUALIZE_SERVER_UUID,
      isBuiltIn: true,
      tools: [{ name: 'show_widget', _meta: { ui: { resourceUri: 'ui://visualize/widget.html' } } }],
    }],
    core: { supported: true },
  });
  assert.equal(servers.length, 1);
  assert.equal(coreServesMcpApps({ core: { supported: true } }), true);
  const found = findMcpAppTool('mcp__visualize__show_widget', servers);
  assert.equal(found?.resourceUri, 'ui://visualize/widget.html');
  assert.equal(toMcpAppTool(widgetItem)?.status, 'completed');

  const grouped = groupAroundMcpAppRows(list => [{ grouped: list.length }], [{ id: 'a' }, widgetItem, { id: 'b' }], item => item === widgetItem);
  assert.equal(grouped.length, 3);
  assert.equal(grouped[1], widgetItem);
});

test('3. /btw side chat & popout models', () => {
  const sessions = [
    { id: 'p1', name: 'Parent' },
    { id: 'c1', name: 'btw: First' },
    { id: 'c2', name: 'btw: Second' },
  ];
  const metadata = {
    c1: { spawnedFrom: { btw: true, sideSession: true, userFork: true, sessionId: 'p1' }, btw: { createdAt: 100, ownTurnIds: ['t1'] }, pinned: true },
    c2: { spawnedFrom: { btw: true, sideSession: true, userFork: true, sessionId: 'p1' }, btw: { createdAt: 200, ownTurnIds: ['t2'] } },
  };
  assert.deepEqual(btwChildren(sessions, metadata, 'p1').map(c => c.id), ['c1', 'c2']);
  const tabs = btwPaneTabs(sessions, metadata, 'p1', 'c1');
  assert.equal(nextBtwTab(tabs, 'c1')?.id, 'c2');
  assert.equal(ownBtwItems([{ id: 'i1', turnId: 't1' }, { id: 'i2', turnId: 'other' }], metadata.c1).length, 1);

  assert.equal(sideSessionDetachable(sessions, metadata, 'c1'), true);
  const menu = btwTabMenuState({ sessions, metadata, tabs, supported: true });
  assert.deepEqual(menu.get('c1'), { pinned: true, detachable: true });

  const notice = btwSessionNotice({ threadError: { message: 'boom' } });
  assert.ok(notice?.key.startsWith('thread:'));
  assert.equal(sendFailureToasts({ before: null, after: notice.key }), false);

  const view = btwPopoutView({ childId: 'c1', title: 'First', meta: metadata.c1 });
  const req = btwPopoutRequest({ parentId: 'p1', view });
  assert.equal(req.pane, 'session');
  assert.equal(btwPopoutHolds([req], 'c1'), true);
  assert.deepEqual(btwDockTarget({ kind: 'popout-docked', sessionId: 'p1', pane: 'session', sessionView: view }), { parentId: 'p1', childId: 'c1' });
  assert.equal(popoutsAfterDocked([req], { kind: 'popout-docked', sessionId: 'p1', pane: 'session' }).length, 0);

  const ctrl = createBtwPaneController({
    start: async () => ({ status: 'started', sessionId: 'c3' }),
    close: async () => ({ status: 'archived' }),
    send: async () => {},
    show: () => {},
    hide: () => {},
    currentView: () => null,
    listChildren: () => [],
    isParentVisible: () => true,
    epoch: () => 'e1',
    fallback: () => {},
    restoreDraft: () => {},
  });
  assert.equal(typeof ctrl.open, 'function');
});

test('4. Turn Plan, Task Proposals & Chat Artifacts models', () => {
  const planItem = {
    type: 'mcpToolCall', id: 'u1', turnId: 't1', server: 'code_desktop', tool: 'update_plan', status: 'completed',
    arguments: { items: [{ id: '1', content: 'Inspect', status: 'completed' }, { id: '2', content: 'Fix', status: 'in_progress' }] },
  };
  const wrapItem = {
    type: 'mcpToolCall', id: 'w1', turnId: 't1', server: 'code_desktop', tool: 'wrap_up', status: 'completed',
    arguments: { summary: 'All done', next_actions: [{ id: 'test', label: 'Run tests' }] },
  };
  const items = [
    { type: 'userMessage', id: 'p1', turnId: 't1', content: [{ type: 'text', text: 'Go' }] },
    planItem,
    wrapItem,
    { type: 'userMessage', id: 'p2', turnId: 't2', content: [{ type: 'text', text: 'Next' }] },
  ];
  assert.equal(turnToolOf(planItem), 'update_plan');
  const tail = codeTurnTail({ items: items.slice(0, 3) });
  assert.equal(tail.plan.items.every(s => s.status === 'completed'), true);
  assert.equal(tail.wrapUp.summary, 'All done');
  const settled = settledWrapUps(items);
  assert.equal(settled.get('p2')?.summary, 'All done');
  const rows = withTurnBoxRows(items, settled);
  assert.ok(rows.some(r => r.settledTurnBox?.wrapUp?.summary === 'All done'));
  assert.equal(typeof localSessionsBridge.setAvailableNextActions, 'function');

  // Task proposals
  const spawnItem = {
    type: 'mcpToolCall', id: 'sp1', turnId: 't1', server: 'code_desktop', tool: 'spawn_task', status: 'completed',
    arguments: { title: 'Add tests', tldr: 'Cover edge cases', prompt: 'Write unit tests' },
    result: { content: [{ type: 'text', text: 'task_id: task_1234abcd' }] },
  };
  const rec = proposalToolRecord(spawnItem);
  assert.equal(proposalTaskId(rec), 'task_1234abcd');
  assert.equal(turnProposals([spawnItem]).get('t1')?.tools.length, 1);
  assert.deepEqual(proposalOutcomes({ task_1234abcd: 'sent_here', bad: 'dismissed' }), { task_1234abcd: 'sent_here' });
  assert.deepEqual(proposalStartedRequest({ parentId: 'p1', childId: 'c1', taskId: 'task_1234abcd' }), { operation: 'started', parentId: 'p1', childId: 'c1', taskId: 'task_1234abcd' });
  assert.deepEqual(proposalOutcomeRequest({ parentId: 'p1', taskId: 'task_1234abcd', outcome: 'dismissed' }), { operation: 'outcome', parentId: 'p1', taskId: 'task_1234abcd', outcome: 'dismissed' });

  // Chat artifacts
  assert.equal(artifactRenderer({ type: 'text/html' }).kind, 'html');
  assert.ok(artifactActions({ type: 'image/svg+xml', content: '<svg></svg>' }, { inProject: true }).some(a => a.id === 'copyAsImage'));
  const artItem = { type: 'mcpToolCall', id: 'a1', server: 'code_desktop', tool: 'artifacts', status: 'completed', arguments: { id: 'my-doc', command: 'create', title: 'Doc' } };
  assert.equal(artifactToolCall(artItem)?.id, 'my-doc');
  const split = withArtifactChips([{ type: 'fileToolGroup', toolGroup: [{ id: 'x' }, artItem, { id: 'y' }] }]);
  assert.equal(split.length, 3);
});

test('5. Context Usage & Session Rail models', () => {
  assert.equal(estimateTokens('12345678'), 2);
  const report = buildContextUsageReport({
    window: 100000,
    totalTokens: 25000,
    autoCompactThreshold: 90000,
    categories: { systemPrompt: { tokens: 2000 }, mcpTools: { tokens: 3000 } },
  });
  assert.equal(report.percentage, 25);
  assert.ok(report.categories.some(c => c.name === 'Messages' && c.tokens === 20000));
  assert.ok(report.categories.some(c => c.name === 'Autocompact buffer' && c.tokens === 10000));

  const rec = localSessionRecord({ cwd: '/tmp/repo', worktreePath: '/tmp/wt', branch: 'feat/x', startedWithWorktree: true });
  assert.deepEqual(railFolders(rec), { originCwd: '/tmp/repo', workingDir: '/tmp/wt' });
  assert.equal(railMetaFromRecord(rec)?.hasDesktopWorktree, true);

  assert.equal(sdkStatus({ kind: 'signIn' }), 'needs-auth');
  const mcp = sessionMcpCounts({ threadId: 's1', status: 'ready', rows: [{ name: 'fs', kind: 'connected' }, { name: 'gh', kind: 'signIn' }] }, 's1');
  assert.equal(mcp.count, 2);
  assert.equal(mcp.needReconnect, 1);
});

test('6. Saved Environments & Branch on Origin models', async () => {
  const repo = { isRepo: true, cwd: '/tmp/repo', branch: 'main', originHead: 'origin/main', branches: ['main', 'feat'] };
  const gitInfo = environmentGitInfo(repo);
  assert.equal(environmentDefaultBranch(gitInfo, repo.branches), 'main');
  const applied = environmentWorkspace(repo, { settings: { branch: 'feat', worktree: false } });
  assert.deepEqual(applied.startBranchCheck, { branch: 'feat' });

  const missing = await startBranchMissing('/tmp/repo', 'gone', async () => ['main'], async () => false);
  assert.equal(missing, true);
  const check = await startBranchCheck({
    cwd: '/tmp/repo',
    target: 'gone',
    conflict: async () => ({ dirty: true }),
    branches: async () => ['main'],
    missing: async () => true,
  });
  assert.equal(check.missing, true);
  const key = heldStartKey({ folder: '/tmp/repo', worktree: false, branch: 'feat' });
  assert.equal(heldStartStep({ held: { key }, pending: false, key }), 'release');
  assert.equal(branchMissingValues({ branch: 'gone', fallback: 'main', savedBranch: 'gone' }).values.saved, 'yes');
});

test('7. Sidebar Sections, Read State, Sessions Page, Runs, Keep Awake, Diff Lazy & Host Path', async () => {
  const sections = sidebarSectionsList({ customGroups: [{ id: 'g1', name: 'Work' }] });
  assert.ok(sections.some(s => s.kind === 'manual' && s.id === 'g1'));
  const built = buildSidebarSections({
    sections,
    sessions: [{ id: 's1', name: 'Task 1', updatedAt: 1000 }],
    metadata: { s1: { customGroupId: 'g1' } },
    customGroups: [{ id: 'g1', name: 'Work' }],
  });
  assert.ok(built.layout.some(entry => entry.kind === 'manual' && entry.section.id === 'g1'));
  assert.deepEqual(sessionsViewPatch({ groupBy: 'none', sortBy: 'updated', ascending: false, showMetadata: true, showEmptyGroups: false }, { groupBy: 'date', sortBy: 'updated', ascending: false, showMetadata: true, showEmptyGroups: false }), { groupBy: 'date' });

  const rs1 = coworkReadState({ s1: { unread: true } }, null, 1000);
  assert.equal(readStateUnread(rs1, 's1'), true);
  const rs2 = coworkReadState({ s1: { unread: false } }, rs1, 2000);
  assert.deepEqual(readStateMarkedRead(rs1, rs2), ['s1']);

  const route = sessionsPageRoute('code');
  assert.equal(isSessionsPageRoute(route), true);
  assert.equal(replaceSessionsPageSurface([route], 0, 'archived')[0].surface, 'archived');
  clearSessionsPageSearches();
  rememberSessionsPageSearch('k1', 'auth', 'recent', 'local');
  assert.equal(readSessionsPageSearch('k1', 'local')?.input, 'auth');

  const spRows = buildSessionsPageRows({
    sessions: [{ id: 's1', name: 'Auth fix', updatedAt: 500 }, { id: 's2', name: 'Old', archived: true, updatedAt: 100 }],
    surface: 'code',
    query: 'auth',
  });
  assert.equal(spRows.length, 1);
  assert.equal(spRows[0].id, 's1');

  assert.equal(runsPaneTaskId('r1', { metadata: { r1: { scheduledTaskId: 'daily-check' } } }), 'daily-check');
  assert.equal(runsTaskIdName('daily-check'), 'Daily check');
  assert.equal(runStatus({ isRunning: true }), 'running');
  assert.equal(runsPaneModel('r1', { rows: [{ id: 'daily-check', name: 'Daily', runs: [{ threadId: 'r1' }] }], sessions: [{ id: 'r1' }], metadata: { r1: { scheduledTaskId: 'daily-check' } } }).scheduledTaskId, 'daily-check');

  assert.match(keptAwakeDuration(75 * 60 * 1000, 'en-US'), /1.*15/);
  assert.equal(keptAwakeShownFor({ keptAwake: { heldMs: 120000, endedAt: 999 } }), 999);
  const kaNotice = keptAwakeNotice({ keptAwake: { heldMs: 120000, endedAt: 999 }, shownFor: 999, onTurnOff: () => {} });
  assert.equal(kaNotice?.kind, 'keptAwake');
  const kaStore = createKeptAwakeStore();
  kaStore.observe({ kind: 'desktop-kept-awake', threadId: 's1', keptAwake: { heldMs: 60000, endedAt: 500 } });
  assert.equal(kaStore.get('s1')?.endedAt, 500);

  // Diff lazy patches
  assert.equal(diffPayload({ patch: 'a', completeContext: true, patches_withheld: true }).patchesWithheld, true);
  assert.equal(lazyDiffScope('branch'), true);
  assert.equal(lazyDiffScope('commit:abc1234'), false);
  const enriched = withComparisonFiles([{ type: 'file', path: 'a.js', hunks: [], binary: false }], [{ filename: 'a.js', status: 'modified', additions: 10, deletions: 2, changes: 12 }]);
  assert.ok(enriched[0].lazyPatch);
  assert.equal(isLargeDiff(withRawFiles([{ filePath: 'a.js', additions: 10, deletions: 2 }], enriched), { withheld: true, lazyPatches: true }), true);
  const queue = createPatchFetchQueue(2);
  assert.equal(await queue(() => 'ok'), 'ok');

  // Host paths & file manager labels
  assert.equal(isAbsolutePath('C:\\Users\\me\\a.txt', { windows: true }), true);
  assert.equal(normalizePath('c:/Users/me/../you/a.txt', { windows: true }), 'C:\\Users\\you\\a.txt');
  assert.equal(pathBasename('C:\\Users\\me\\file.js', { windows: true }), 'file.js');
  assert.equal(relativeTo('C:\\Users\\me', 'C:\\Users\\me\\sub\\a.js', { windows: true }), 'sub/a.js');
  assert.equal(toFileUrl('C:\\Users\\me\\a b.txt', { windows: true }), 'file:///C:/Users/me/a%20b.txt');
  assert.equal(revealInFileManagerLabel('win32'), 'Show in Explorer');
  assert.equal(fileManagerName('darwin'), 'Finder');
});

test('8. Native 0.1 styling rule: zero 0.2 generated slice imports in app/src/', async () => {
  const srcDir = path.join(import.meta.dirname, '../src');
  const files = await fs.readdir(srcDir);
  const allowed = new Set(['chat', 'current-chat', 'code-editor']);
  const offenders = [];
  for (const name of files) {
    if (!/\.(mjs|js|jsx|css)$/.test(name)) continue;
    const content = await fs.readFile(path.join(srcDir, name), 'utf8');
    const matches = content.matchAll(/['"]\.\/generated\/([^/'"]+)/g);
    for (const m of matches) {
      if (!allowed.has(m[1]) && !m[1].endsWith('.json')) offenders.push(`${name}: ./generated/${m[1]}`);
    }
  }
  assert.deepEqual(offenders, [], 'No 0.2 generated slices may be imported in 0.1 app/src/');
});
