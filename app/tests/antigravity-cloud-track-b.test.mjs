import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { withMemoCache } from './support/react-memo-cache.mjs';
import {
  ANTIGRAVITY_CLOUD_DEFAULT_LABEL,
  ANTIGRAVITY_CLOUD_STAR_KEY,
  ANTIGRAVITY_CLOUD_WORKER_PREFIX,
  CLOUD_SLASH_CATALOG,
  buildAntigravityCloudTarget,
} from '../electron/antigravity-cloud-model.mjs';
import { createEnvironmentDelete, environmentDeleteTargets } from '../src/environment-delete-model.mjs';

const APP = path.resolve(import.meta.dirname, '..');
const h = React.createElement;
const noop = () => {};
const tick = () => new Promise((resolve) => setImmediate(resolve));

let server, Composer, AddMenu, Bar, EnvBarV4, Menu, FolderAdapters, Dialog, CodeStart, ChatTools, Core, I18n, Icons, PermMenu;

before(async () => {
  Icons = JSON.parse(await fs.readFile(path.join(APP, 'src/generated/icons.json'), 'utf8'));
  server = await createServer({
    configFile: false,
    root: APP,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  Composer = await server.ssrLoadModule('/src/source-composer.jsx');
  AddMenu = await server.ssrLoadModule('/src/source-composer-add-menu.jsx');
  Bar = await server.ssrLoadModule('/src/source-composer-environment-bar.jsx');
  EnvBarV4 = await server.ssrLoadModule('/src/generated/code-composer-v4/environment-bar.mjs');
  Menu = await server.ssrLoadModule('/src/source-environment-menu.jsx');
  FolderAdapters = await server.ssrLoadModule('/src/source-environment-folder-adapters.jsx');
  Dialog = await server.ssrLoadModule('/src/source-saved-environment-dialog.jsx');
  CodeStart = await server.ssrLoadModule('/src/source-code-start.jsx');
  ChatTools = await server.ssrLoadModule('/src/source-chat-tools-menu.jsx');
  Core = await server.ssrLoadModule('/src/cds-core.mjs');
  I18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
  PermMenu = await server.ssrLoadModule('/src/source-permission-menu.jsx');
});

after(async () => {
  I18n?.setLocale('en-US');
  await server?.close();
});

function elements(tree) {
  const result = [];
  for (const node of React.Children.toArray(tree)) {
    if (React.isValidElement(node)) {
      result.push(node);
      for (const slot of ['children', 'add', 'end', 'footer', 'trailing', 'trigger', 'leading', 'send', 'place', 'second', 'lastChip', 'mode', 'model', 'star']) {
        if (node.props && slot in node.props) result.push(...elements(node.props[slot]));
      }
      if (node.props?.editor?.node) result.push(...elements(node.props.editor.node));
    }
  }
  return result;
}
const find = (tree, predicate, label = 'element') => {
  const found = elements(tree).find(predicate);
  assert.ok(found, `Expected ${label}`);
  return found;
};

function fixture(component, initialProps, { effects = false, contexts = new Map() } = {}) {
  const cells = [];
  const pending = [];
  let cursor = 0;
  let tree;
  let dirty = false;
  let currentProps = initialProps;
  const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const dispatcher = {
    useContext(context) {
      return contexts.has(context) ? contexts.get(context) : context._currentValue;
    },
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
    useCallback(fn, deps) {
      return dispatcher.useMemo(() => fn, deps);
    },
    useId() {
      const index = cursor++;
      if (!cells[index]) cells[index] = { value: `tb-id-${index}` };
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
    useLayoutEffect(fn, deps) {
      dispatcher.useEffect(fn, deps);
    },
    useInsertionEffect(fn, deps) {
      dispatcher.useEffect(fn, deps);
    },
    useSyncExternalStore(_subscribe, getSnapshot) {
      return getSnapshot();
    },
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
      try {
        tree = component(currentProps);
      } finally {
        internals.H = prev;
      }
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
      await tick();
      return render();
    },
    close() {
      for (const cell of cells) cell?.cleanup?.();
    },
  };
}

const sampleModel = {
  model: 'gemini-4-neon',
  displayName: 'Gemini 4 Neon',
  supportedReasoningEfforts: [{ reasoningEffort: 'low' }, { reasoningEffort: 'medium' }, { reasoningEffort: 'high' }],
};

// ── F001 / F092: environmentLineEl placement & --bar-line-height measurement ─────────────────────────────────
test('F001/F092: environmentLineEl portal anchor sits above CardRoot (never overlapping EnvironmentBar) and measures --bar-line-height', async () => {
  const prevMatchMedia = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  let html;
  try {
    html = renderToStaticMarkup(h(Composer.SourceComposer, {
      draft: '',
      setDraft: noop,
      onSubmit: noop,
      onMenu: noop,
      onStop: noop,
      running: false,
      sending: false,
      permission: 'auto',
      model: sampleModel,
      effort: 'medium',
      workdir: '/work/app',
      environmentKind: 'cloud',
      environmentName: 'Antigravity Cloud',
      showContext: true,
      quietStart: true,
      environmentMenu: true,
    }));
  } finally {
    if (prevMatchMedia === undefined) delete globalThis.matchMedia;
    else globalThis.matchMedia = prevMatchMedia;
  }
  const anchorNeedle = '<div class="relative h-0 -mb-1.5 compact:-mb-1.5 comfortable:-mb-2"></div>';
  const anchorAt = html.indexOf(anchorNeedle);
  const cardAt = html.indexOf('epitaxy-prompt');
  const barAt = html.indexOf('data-testid="epitaxy-environment-bar"');
  assert.ok(anchorAt >= 0, 'environmentLineEl anchor rendered');
  assert.ok(anchorAt < cardAt, `anchor (${anchorAt}) must appear BEFORE CardRoot (${cardAt})`);
  assert.ok(cardAt < barAt, `CardRoot (${cardAt}) must appear BEFORE EnvironmentBar (${barAt})`);

  // Drive useLayoutEffect with fake ResizeObserver & MutationObserver to verify Clawd clearance + --bar-line-height.
  const resizeObservers = [];
  const mutationObservers = [];
  class FakeResizeObserver {
    constructor(cb) { this.cb = cb; this.nodes = []; this.disconnected = false; resizeObservers.push(this); }
    observe(node) { this.nodes.push(node); }
    disconnect() { this.disconnected = true; }
  }
  class FakeMutationObserver {
    constructor(cb) { this.cb = cb; this.disconnected = false; mutationObservers.push(this); }
    observe(node, opts) { this.node = node; this.opts = opts; }
    disconnect() { this.disconnected = true; }
  }
  const hostVars = new Map();
  const host = {
    style: {
      setProperty(k, v) { hostVars.set(k, v); },
      removeProperty(k) { hostVars.delete(k); },
    },
  };
  let lineNode = { offsetHeight: 20 };
  const lineStyle = {
    marginInlineEnd: '',
    removeProperty(k) { if (k === 'margin-inline-end') this.marginInlineEnd = ''; },
  };
  const fakeAnchor = {
    style: lineStyle,
    ownerDocument: { defaultView: { ResizeObserver: FakeResizeObserver, MutationObserver: FakeMutationObserver } },
    closest(sel) { return sel === '.source-chat-tile-content' ? host : null; },
    querySelector(sel) { return sel === '[data-testid="environment-bar-line"]' ? lineNode : null; },
  };

  const prevWindow = globalThis.window;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  const baseProps = {
    draft: '', setDraft: noop, onSubmit: noop, onMenu: noop, onStop: noop,
    running: false, sending: false, permission: 'auto', model: sampleModel, effort: 'medium',
    workdir: '/work/app', showContext: true, quietStart: true, environmentMenu: true,
  };
  const f = fixture(Composer.SourceComposer, baseProps, { effects: true });
  try {
    const anchorEl = find(f.tree, (n) => n.type === 'div' && n.props.className === 'relative h-0 -mb-1.5 compact:-mb-1.5 comfortable:-mb-2', 'environmentLineEl');
    anchorEl.props.ref(fakeAnchor);
    f.render();
    await f.flush();
    assert.equal(lineStyle.marginInlineEnd, '4rem', 'clears Clawd sprite via RTL-safe margin-inline-end');
    assert.equal(hostVars.get('--bar-line-height'), '20px');
    assert.equal(resizeObservers.length, 1);
    assert.equal(mutationObservers.length, 1);

    // Wrapped 2-line status grows height via ResizeObserver.
    lineNode.offsetHeight = 38;
    resizeObservers[0].cb();
    assert.equal(hostVars.get('--bar-line-height'), '38px');

    // Unmounting the line clears --bar-line-height via MutationObserver.
    lineNode = null;
    mutationObservers[0].cb();
    assert.equal(hostVars.has('--bar-line-height'), false);

    // Unmounting composer cleans up observers and inline styles.
    f.close();
    assert.equal(mutationObservers[0].disconnected, true);
    assert.equal(lineStyle.marginInlineEnd, '');
    assert.equal(hostVars.has('--bar-line-height'), false);
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

// ── F017 / F018: Frozen source-composer-add-menu.jsx contracts & single Base UI ownership ────────────────────
test('F017: ComposerAddTrigger with dropdownTrigger delegates ARIA and click exclusively to Base UI (zero double-toggle)', () => {
  // Inside ComposerAddMenu (Base UI CdsDropdown.Trigger), pre-effect SSR renders clean non-contradictory ARIA
  // (never the old broken `aria-expanded="false" data-popup-open=""` from conflicting menuTriggerProps).
  const openHtml = renderToStaticMarkup(h(Composer.SourceComposer, {
    draft: '', setDraft: noop, onSubmit: noop, onMenu: noop, onStop: noop,
    running: false, sending: false, permission: 'auto', model: sampleModel,
    workdir: '/work/app', menuKind: 'add',
    codeAddMenu: h(ChatTools.ChatAddMenuItems, { entries: AddMenu.cloudAddMenuEntries({ sessionActive: true }) }),
  }));
  const addBtn = /<button[^>]*aria-label="Add"[^>]*>/.exec(openHtml)?.[0] ?? '';
  assert.match(addBtn, /aria-haspopup="menu"/);
  assert.doesNotMatch(addBtn, /aria-expanded="false"[^>]*data-popup-open|data-popup-open[^>]*aria-expanded="false"/, 'no contradictory ARIA state');

  // Closed state: aria-expanded="false" and no data-popup-open.
  const closedHtml = renderToStaticMarkup(h(Composer.SourceComposer, {
    draft: '', setDraft: noop, onSubmit: noop, onMenu: noop, onStop: noop,
    running: false, sending: false, permission: 'auto', model: sampleModel,
    workdir: '/work/app', menuKind: null, codeAddMenu: null,
  }));
  const closedBtn = /<button[^>]*aria-label="Add"[^>]*>/.exec(closedHtml)?.[0] ?? '';
  assert.match(closedBtn, /aria-expanded="false"/);
  assert.doesNotMatch(closedBtn, /data-popup-open/);

  // Controlled unit check: dropdownTrigger=true does NOT spread menuTriggerProps or call standalone onOpen on click.
  const calls = [];
  const tooltip = AddMenu.ComposerAddTrigger({
    ...AddMenu.CARD_ADD_TRIGGER,
    dropdownTrigger: true,
    open: true,
    onOpen: () => calls.push('standalone-onOpen'),
    onClick: () => calls.push('baseui-onClick'),
  });
  const btn = tooltip.props.children;
  assert.equal(btn.props['aria-haspopup'], undefined, 'no standalone menuTriggerProps');
  assert.equal(btn.props['aria-expanded'], undefined, 'no standalone menuTriggerProps');
  assert.equal(btn.props['data-popup-open'], undefined, 'no standalone data-popup-open');
  btn.props.onClick({});
  assert.deepEqual(calls, ['baseui-onClick']);
});

test('F018/Contract #13: cloudSlashCommandItems & cloudAddMenuEntries honor frozen cross-track contract and verified CDS icons', () => {
  const allItems = AddMenu.cloudSlashCommandItems();
  assert.equal(allItems.length, CLOUD_SLASH_CATALOG.length);
  assert.equal(allItems.some((item) => item.name === 'compact' || item.command === '/compact'), false, 'never includes /compact');
  for (const item of allItems) {
    assert.equal(item.command, `/${item.name}`);
    assert.equal(item.id, item.name);
    assert.equal(item.label, item.command);
    assert.equal(typeof item.description, 'string');
    assert.ok(item.description.length > 0);
    assert.equal(typeof item.interactive, 'boolean');
    assert.ok(Object.prototype.hasOwnProperty.call(Icons, item.icon), `icon ${item.icon} exists in icons.json`);
  }
  const modelItem = allItems.find((item) => item.name === 'model');
  assert.equal(modelItem.usage, '/model [model-id]');
  const nonInteractive = AddMenu.cloudSlashCommandItems({ includeInteractive: false });
  assert.deepEqual(nonInteractive.map((item) => item.command), ['/btw']);

  // Cloud Home (!sessionActive) with launch callbacks.
  const events = [];
  const homeEntries = AddMenu.cloudAddMenuEntries({
    sessionActive: false,
    onClose: () => events.push('close'),
    onContinueLatest: () => events.push('continue'),
    onNewProject: () => events.push('new-project'),
    onRunCommand: (cmd) => events.push(`run:${cmd}`),
  });
  const filesRow = homeEntries.find((e) => e.label === 'Add files or photos');
  const folderRow = homeEntries.find((e) => e.label === 'Add folder');
  assert.ok(filesRow && filesRow.disabled === true && filesRow.disabledReason === 'Only available in local sessions');
  assert.ok(Object.prototype.hasOwnProperty.call(Icons, filesRow.icon), `filesRow icon ${filesRow.icon} exists in icons.json`);
  assert.ok(folderRow && folderRow.disabled === true && folderRow.disabledReason === 'Only available in local sessions');
  assert.equal(folderRow.icon, 'Folder');

  const continueRow = homeEntries.find((e) => e.label === 'Continue latest conversation');
  const newProjectRow = homeEntries.find((e) => e.label === 'New remote project');
  assert.ok(continueRow && newProjectRow);
  continueRow.onAction();
  newProjectRow.onAction();
  assert.deepEqual(events.splice(0), ['close', 'continue', 'close', 'new-project']);

  const slashSubmenu = homeEntries.find((e) => e.type === 'submenu' && e.icon === 'SlashShortcutCommand');
  assert.ok(slashSubmenu && slashSubmenu.label === 'Slash commands');
  assert.equal(slashSubmenu.items.length, CLOUD_SLASH_CATALOG.length);
  assert.equal(slashSubmenu.items.some((e) => e.label === '/compact'), false);
  const projectsItem = slashSubmenu.items.find((e) => e.label === '/projects');
  assert.ok(projectsItem);
  projectsItem.onAction();
  assert.deepEqual(events.splice(0), ['close', 'run:/projects']);

  // Active Cloud session omits Cloud Home launch actions.
  const activeEntries = AddMenu.cloudAddMenuEntries({
    sessionActive: true,
    onContinueLatest: () => events.push('should-not-appear'),
    onNewProject: () => events.push('should-not-appear'),
    onRunCommand: (cmd) => events.push(`active:${cmd}`),
  });
  assert.equal(activeEntries.some((e) => e.label === 'Continue latest conversation' || e.label === 'New remote project'), false);

  // SSR inside CdsDropdown.Root renders top-level button/separator rows and submenu slash items cleanly (F018 pattern).
  const topLevelHtml = renderToStaticMarkup(
    h(Core.CdsDropdown.Root, { open: true }, h(ChatTools.ChatAddMenuItems, { entries: homeEntries.filter((e) => e.type !== 'submenu') })),
  );
  assert.match(topLevelHtml, /Add files or photos/);
  assert.match(topLevelHtml, /Add folder/);
  assert.match(topLevelHtml, /Only available in local sessions/);
  assert.match(topLevelHtml, /Continue latest conversation/);
  assert.match(topLevelHtml, /New remote project/);

  const slashItemsHtml = renderToStaticMarkup(
    h(Core.CdsDropdown.Root, { open: true }, h(ChatTools.ChatAddMenuItems, { entries: slashSubmenu.items })),
  );
  assert.match(slashItemsHtml, /\/projects/);
  assert.match(slashItemsHtml, /\/resume/);
  assert.match(slashItemsHtml, /\/btw/);
  assert.doesNotMatch(slashItemsHtml, /\/compact/);
});

// ── F120 / F025: dictation stopForSend() reads live flushed text through latest onSubmitRef ──────────────────
test('F120/F025: dictation stopForSend() waits for flush and calls latest onSubmit with live editor text', async () => {
  const src = await fs.readFile(path.join(APP, 'src/source-composer.jsx'), 'utf8');
  assert.match(src, /const onSubmitRef = useRef\(onSubmit\);/);
  assert.match(src, /dictation\.stopForSend\(\)\s*\.then\(\(\) => new Promise\(\(resolve\) => setTimeout\(resolve, 0\)\)\)/);
  assert.match(src, /onSubmitRef\.current\?\.\(\{ priority, \.\.\.\(text !== undefined \? \{ text \} : \{\}\) \}\)/);

  // Drive live dictation flush via a Vite SSR server with a stubbed use-composer-dictation hook.
  let resolveStop;
  let editorValue = 'initial';
  const dictationMock = {
    status: 'recording',
    shown: true,
    stopForSend: () => new Promise((resolve) => { resolveStop = resolve; }),
  };
  const mockServer = await createServer({
    configFile: false,
    root: APP,
    plugins: [
      {
        name: 'mock-dictation',
        enforce: 'pre',
        resolveId(id) {
          if (id === './use-composer-dictation.js') return '\0mock-dictation';
          return null;
        },
        load(id) {
          if (id === '\0mock-dictation') return 'export function useComposerDictation() { return globalThis.__TB_MOCK_DICTATION__; }';
          return null;
        },
      },
      react(),
    ],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  globalThis.__TB_MOCK_DICTATION__ = dictationMock;
  const prevWindow = globalThis.window;
  try {
    const MockComposer = await mockServer.ssrLoadModule('/src/source-composer.jsx');
    globalThis.window = { location: { pathname: '/' }, addEventListener() {}, removeEventListener() {} };
    const submitted = [];
    const base = {
      draft: 'initial',
      setDraft: noop,
      onMenu: noop,
      onStop: noop,
      running: false,
      sending: false,
      permission: 'auto',
      model: sampleModel,
      workdir: '/work/app',
      environmentKind: 'cloud',
      onSubmit: (payload) => submitted.push({ stale: true, payload }),
    };
    const f = fixture(MockComposer.SourceComposer, base, { effects: true });
    const editorEl = find(f.tree, (n) => n.props && typeof n.props.inputRef === 'function', 'SourceComposerEditor');
    const fakeInput = {
      get value() { return editorValue; },
      selectionStart: 7,
      selectionEnd: 7,
      style: {},
      addEventListener() {},
      removeEventListener() {},
    };
    editorEl.props.inputRef(fakeInput);
    await f.flush();

    const sendCell = find(f.tree, (n) => n.props && typeof n.props.handleSubmit === 'function', 'ComposerSendCell');
    sendCell.props.handleSubmit({ priority: 'stay' });
    assert.equal(submitted.length, 0, 'waits for stopForSend() to resolve');

    // Simulate dictation finish() flushing final words into editor + React re-rendering with fresh onSubmit closure.
    editorValue = 'initial flushed final words';
    f.render({
      ...base,
      draft: editorValue,
      onSubmit: (payload) => submitted.push({ stale: false, payload }),
    });
    resolveStop();
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert.deepEqual(submitted, [{ stale: false, payload: { priority: 'stay', text: 'initial flushed final words' } }]);

    // Unmount before stopForSend resolves: callback must NOT fire.
    let resolveUnmounted;
    dictationMock.stopForSend = () => new Promise((resolve) => { resolveUnmounted = resolve; });
    sendCell.props.handleSubmit({ priority: undefined });
    f.close();
    resolveUnmounted();
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert.equal(submitted.length, 1, 'no submit after unmount');
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    delete globalThis.__TB_MOCK_DICTATION__;
    await mockServer.close();
  }
});

// ── F021 / F136 / F009: Cloud slash matching, chipCatalog, and strict submit gates ───────────────────────────
test('F021/F136/F009: matchCloudCommands & SourceComposer cloudOnly autocomplete never let /... bypass submit gates', () => {
  const cloudCmds = AddMenu.cloudSlashCommandItems();
  assert.equal(Composer.matchCloudCommands('projects', cloudCmds)[0].id, 'projects');
  assert.equal(Composer.matchCloudCommands('/proj', cloudCmds)[0].id, 'projects');
  assert.deepEqual(Composer.matchCloudCommands('projects extra', cloudCmds), []);
  assert.deepEqual(Composer.matchCloudCommands('compact', cloudCmds), []);
  assert.deepEqual(Composer.matchCloudCommands('x'.repeat(51), cloudCmds), []);
  // Also accepts minimal `{ command, name, description }` items.
  assert.equal(Composer.matchCloudCommands('btw', [{ name: 'btw', command: '/btw', description: 'Side' }])[0].id, 'btw');

  const sendTag = (html) => /<button[^>]*aria-label="Send"[^>]*>/.exec(html)?.[0] ?? '';
  const cloudCtx = { current: null, cloudOnly: true, cloudCommands: cloudCmds };
  const renderCloud = (extra = {}) => renderToStaticMarkup(h(Composer.SourceComposer, {
    draft: '/projects',
    setDraft: noop,
    onSubmit: noop,
    onMenu: noop,
    onStop: noop,
    running: false,
    sending: false,
    editable: true,
    canSubmit: true,
    permission: 'default',
    permissionChipLabel: 'Permissions',
    model: sampleModel,
    workdir: '/work/app',
    environmentKind: 'cloud',
    commandContext: cloudCtx,
    ...extra,
  }));

  // Cloud slash commands MUST respect editable, canSubmit, sending, and running gates.
  assert.doesNotMatch(sendTag(renderCloud()), / disabled=""/, 'enabled when idle + editable + canSubmit');
  assert.match(sendTag(renderCloud({ canSubmit: false })), / disabled=""/, 'blocked when canSubmit=false');
  assert.match(sendTag(renderCloud({ editable: false })), / disabled=""/, 'blocked when editable=false');
  assert.match(sendTag(renderCloud({ sending: true })), /aria-busy="true"|disabled=""/, 'busy/blocked when sending=true');
  const runningHtml = renderCloud({ running: true, queueEnabled: false });
  assert.equal(sendTag(runningHtml), '', 'running without queue yields to Stop rather than enabling Send');
  assert.match(runningHtml, /data-testid="code-prompt-stop"/);
  assert.match(sendTag(renderCloud({ draft: '/clear', commandContext: null, canSubmit: false })), / disabled=""/, '/clear in Cloud never bypasses canSubmit');

  // Focused Cloud composer with `/proj` opens SourceSlashMenu WITHOUT local preSession header and populates chipCatalog.
  const f = fixture(Composer.SourceComposer, {
    draft: '/proj',
    setDraft: noop,
    onSubmit: noop,
    onMenu: noop,
    onStop: noop,
    running: false,
    sending: false,
    permission: 'default',
    model: sampleModel,
    workdir: '/work/app',
    environmentKind: 'cloud',
    commandContext: cloudCtx,
  });
  const editorNode = find(f.tree, (n) => n.props && Array.isArray(n.props.chips), 'SourceComposerEditor');
  assert.ok(editorNode.props.chips.some((c) => c.id === 'projects'), 'cloudCommands included in chipCatalog');
  assert.equal(editorNode.props.chips.some((c) => c.id === 'compact'), false, '/compact excluded from cloud chipCatalog');
  editorNode.props.onFocus();
  f.render();
  const slashMenu = find(f.tree, (n) => n.props && Array.isArray(n.props.commands) && 'preSession' in n.props, 'SourceSlashMenu');
  assert.equal(slashMenu.props.preSession, false, 'Cloud Home omits local preSession header');
  assert.equal(slashMenu.props.commands[0].id, 'projects');
});

// ── F002 / F093 / F104 / F127 / F011: Cloud Environment Bar slots, aria-label, project label, tooltips ───────
test('F002/F093/F104/F127/F011: Cloud Quiet Start EnvironmentBar puts Cloud in place, Repo in second, Branch in lastChip with truthful aria-label and tooltips', () => {
  const cloudCopy = Bar.environmentBarChips({
    workdir: '/work/local-app',
    environmentName: 'Prod Cloud',
    environmentKind: 'cloud',
    quietStart: true,
  });
  assert.equal(cloudCopy.place.label, 'Prod Cloud');
  assert.equal(cloudCopy.place.ariaLabel, 'Environment: Prod Cloud');

  const defaultCloudCopy = Bar.environmentBarChips({
    workdir: '/work/local-app',
    environmentName: null,
    environmentKind: 'cloud',
    quietStart: true,
  });
  assert.equal(defaultCloudCopy.place.label, ANTIGRAVITY_CLOUD_DEFAULT_LABEL);
  assert.equal(defaultCloudCopy.place.ariaLabel, `Environment: ${ANTIGRAVITY_CLOUD_DEFAULT_LABEL}`);

  const html = renderToStaticMarkup(h(Bar.SourceComposerEnvironmentBar, {
    workdir: '/work/local-app',
    environmentName: 'Prod Cloud',
    environmentKind: 'cloud',
    environmentMenu: true,
    quietStart: true,
    cloudRepos: [
      { key: 'acme/api', branch: 'main' },
      { key: 'acme/web', branch: 'dev' },
    ],
    cloudProject: 'API',
    onCloudRepoClick: noop,
    onCloudBranchClick: noop,
    onMenu: noop,
  }));

  const placeAt = html.indexOf('data-testid="environment-bar-place"');
  const secondAt = html.indexOf('data-testid="environment-bar-second"');
  const lastAt = html.indexOf('data-testid="environment-bar-last-chip"');
  assert.ok(placeAt > 0 && secondAt > placeAt && lastAt > secondAt, 'slot order: place < second < lastChip');

  const placeSlice = html.slice(placeAt, secondAt);
  assert.match(placeSlice, /aria-label="Environment: Prod Cloud"/);
  assert.doesNotMatch(placeSlice, /Environment: Local/);
  assert.match(placeSlice, />Prod Cloud<\/span>/);

  const secondSlice = html.slice(secondAt, lastAt);
  assert.match(secondSlice, /data-testid="environment-bar-repo"/);
  assert.match(secondSlice, />acme\/api \+ 1<\/span>/, 'live-482626 inline "{repo} + {count}" format');
  assert.match(secondSlice, /title="Remote project: API · acme\/api@main, acme\/web@dev"/);

  const lastSlice = html.slice(lastAt);
  assert.match(lastSlice, /data-testid="environment-bar-repo-branch"/);
  assert.match(lastSlice, />Branches<\/span>/);
  assert.match(lastSlice, /title="acme\/api: main\nacme\/web: dev"/);

  // Configured cloudProject without repos renders project label without placeholder styling, and no branch slot.
  const projectOnlyHtml = renderToStaticMarkup(h(Bar.SourceComposerEnvironmentBar, {
    workdir: '/work/local-app',
    environmentName: 'Prod Cloud',
    environmentKind: 'cloud',
    environmentMenu: true,
    quietStart: true,
    cloudRepos: [],
    cloudProject: 'API',
    onCloudRepoClick: noop,
    onMenu: noop,
  }));
  assert.match(projectOnlyHtml, /data-testid="environment-bar-repo"/);
  assert.match(projectOnlyHtml, />API<\/span>/);
  assert.match(projectOnlyHtml, /title="Remote project: API"/);
  assert.match(projectOnlyHtml, /aria-label="Remote project: API"/);
  assert.doesNotMatch(projectOnlyHtml, /data-placeholder=/);
  assert.doesNotMatch(projectOnlyHtml, /data-testid="environment-bar-last-chip"/);

  // Empty repos AND empty project renders placeholder "Repo".
  const emptyCloudHtml = renderToStaticMarkup(h(Bar.SourceComposerEnvironmentBar, {
    workdir: '/work/local-app',
    environmentName: 'Antigravity Cloud',
    environmentKind: 'cloud',
    environmentMenu: true,
    quietStart: true,
    cloudRepos: [],
    cloudProject: '',
    onCloudRepoClick: noop,
    onMenu: noop,
  }));
  assert.match(emptyCloudHtml, /data-placeholder=""/);
  assert.match(emptyCloudHtml, />Repo<\/span>/);
  assert.match(emptyCloudHtml, /title="Configure cloud repositories or project"/);

  // Icon-only mode still passes tooltip to EnvironmentChip for both Repo and Branch.
  const iconOnlyHtml = renderToStaticMarkup(
    h(EnvBarV4.EnvironmentIconOnlyContext.Provider, { value: true },
      h(Bar.EnvironmentCloudRepoChip, { repos: [{ key: 'acme/api', branch: 'main' }], project: 'API', onRepoClick: noop }),
    ),
  );
  assert.match(iconOnlyHtml, /data-icon-only=""/);
  assert.doesNotMatch(iconOnlyHtml, /title=/, 'title yields to CdsTooltip in iconOnly mode');

  // Local Quiet Start preserves folder-first slot order.
  const localQuietHtml = renderToStaticMarkup(h(Bar.SourceComposerEnvironmentBar, {
    workdir: '/work/local-app',
    environmentKind: 'local',
    environmentMenu: true,
    quietStart: true,
    onMenu: noop,
  }));
  const localPlace = localQuietHtml.slice(localQuietHtml.indexOf('environment-bar-place'), localQuietHtml.indexOf('environment-bar-second'));
  assert.match(localPlace, /data-testid="environment-bar-folder"/);
  assert.doesNotMatch(localQuietHtml, /environment-bar-last-chip/);
});

// ── F003 / F004 / F013 / F014 / F099 / F137 / F015 / F094: Saved Cloud Environment Dialog & CSS ──────────────
test('F003/F004/F013/F014/F099/F137/F015/F094: Saved Cloud Environment Dialog uses CdsTabs/CdsButton, preserves Space in project, validates hyphen/branch/reserved name, edits branch inline, and localizes errors', async () => {
  const cloudTarget = buildAntigravityCloudTarget({ project: 'API', repos: [{ key: 'acme/api', branch: 'main' }] });

  // SSR: CdsTabs, valid CDS sizes (zero data-size="md"), optional label, zero hand-rolled sed-kind-tab/sed-cloud-suggestion/sed-cloud-repo-branch-tag.
  function CloudDialogBody() {
    const tree = Dialog.SourceSavedEnvironmentDialog({
      cloudEnabled: true,
      initialTarget: cloudTarget,
      recentRepos: [{ key: 'acme/web', branch: 'dev' }],
      call: async () => ({}),
      onSave: noop,
      onClose: noop,
    });
    const dialog = tree.props.children[0];
    return h('section', { className: dialog.props.className }, dialog.props.children);
  }
  const ssrHtml = renderToStaticMarkup(h(CloudDialogBody));
  assert.match(ssrHtml, /data-cds="Tabs"/);
  assert.match(ssrHtml, /data-testid="env-dialog-kind-local"/);
  assert.match(ssrHtml, /data-testid="env-dialog-kind-cloud"/);
  assert.match(ssrHtml, /data-testid="env-dialog-cloud-repo-branch-edit"/);
  assert.match(ssrHtml, /acme\/web@dev/);
  assert.doesNotMatch(ssrHtml, /data-size="md"/, 'no invalid CDS size="md"');
  assert.doesNotMatch(ssrHtml, /sed-kind-tab|sed-cloud-suggestion|sed-cloud-repo-branch-tag/);

  // CSS: preserves bridge rules, wraps .sed-cloud-repo-form, deletes hand-rolled button overrides.
  const css = await fs.readFile(path.join(APP, 'src/source-saved-environment-dialog.css'), 'utf8');
  assert.match(css, /\.saved-environment-dialog \.sdlg-footer\.mt-0 \{ margin-top: 0; \}/);
  assert.match(css, /\.smenu-popup\.saved-environment-branch-popup \{ min-width: revert-layer; max-width: revert-layer; \}/);
  assert.match(css, /flex-wrap:\s*wrap/);
  assert.doesNotMatch(css, /\.sed-kind-tab|\.sed-cloud-suggestion|\.sed-cloud-repo-branch-tag|cursor:\s*pointer/);

  // F004 fallback: initialTarget with legacy top-level `project` pre-fills env-dialog-cloud-project.
  const fFallback = fixture(Dialog.SourceSavedEnvironmentDialog, {
    cloudEnabled: true,
    initialTarget: { kind: 'cloud', worker: { type: 'environment', id: ANTIGRAVITY_CLOUD_WORKER_PREFIX }, project: 'LegacyProj', repos: [] },
    call: async () => ({}),
    onSave: noop,
    onClose: noop,
  });
  assert.equal(find(fFallback.tree, (n) => n.props?.['data-testid'] === 'env-dialog-cloud-project').props.value, 'LegacyProj');

  // Interactive Cloud flow: Space keystrokes, hyphen rejection, reserved name guard, inline branch edit, IME & empty Enter, uncommitted repo save, tab switch dirty check.
  const saved = [];
  let closed = 0;
  const f = fixture(Dialog.SourceSavedEnvironmentDialog, {
    cloudEnabled: true,
    initialTarget: { kind: 'local', cwd: '' },
    environments: [],
    call: async () => ({}),
    onSave: async (value) => saved.push(value),
    onClose: () => closed++,
  });

  // Switch Local -> Cloud -> Local without edits: dirty stays false (closes immediately without discard prompt).
  const tabs = find(f.tree, (n) => n.type === Core.CdsTabs.Root, 'CdsTabs.Root');
  tabs.props.onValueChange('cloud');
  f.render();
  find(f.tree, (n) => n.props?.title === 'New environment').props.onClose();
  f.render();
  assert.equal(closed, 1, 'browsing Cloud tab without edits is not dirty');
  assert.equal(elements(f.tree).some((n) => n.props?.title === 'Discard unsaved changes?' || n.props?.title === 'Create this environment?'), false);

  // Switch Cloud -> Local -> Cloud: still clean.
  find(f.tree, (n) => n.type === Core.CdsTabs.Root).props.onValueChange('local');
  f.render();
  find(f.tree, (n) => n.props?.title === 'New environment').props.onClose();
  f.render();
  assert.equal(closed, 2, 'switching Local -> Cloud -> Local leaves dirty false');

  // Blank Cloud environment auto-names "My cloud project", NEVER "Antigravity Cloud".
  find(f.tree, (n) => n.type === Core.CdsTabs.Root).props.onValueChange('cloud');
  f.render();
  const nameInput = () => find(f.tree, (n) => n.props?.placeholder === 'My cloud project', 'name input');
  assert.equal(nameInput().props.value, 'My cloud project');

  // Typing reserved name "Antigravity Cloud" shows inline FieldError "This name is reserved." and blocks save.
  nameInput().props.onChange({ target: { value: 'Antigravity Cloud' } });
  f.render();
  assert.ok(elements(f.tree).some((n) => n.props?.role === 'alert' && n.props.children === 'This name is reserved.'));
  assert.equal(find(f.tree, (n) => n.props?.type === 'submit').props.disabled, true);

  // Clear reserved name -> valid name.
  nameInput().props.onChange({ target: { value: 'Prod Cloud' } });
  f.render();

  // F003: Space keystrokes in Remote project input are preserved verbatim!
  const projectInput = () => find(f.tree, (n) => n.props?.['data-testid'] === 'env-dialog-cloud-project', 'project input');
  projectInput().props.onChange({ target: { value: 'My ' } });
  f.render();
  assert.equal(projectInput().props.value, 'My ', 'trailing space preserved while typing');
  projectInput().props.onChange({ target: { value: 'My Cloud Project' } });
  f.render();
  assert.equal(projectInput().props.value, 'My Cloud Project');

  // Leading "-" rejected with inline FieldError and disables submit.
  projectInput().props.onChange({ target: { value: '-staging' } });
  f.render();
  assert.ok(elements(f.tree).some((n) => n.props?.role === 'alert' && n.props.children === 'Remote project name cannot start with “-”.'));
  assert.equal(find(f.tree, (n) => n.props?.type === 'submit').props.disabled, true);

  // Restore valid multi-word project with trailing space and trim on blur.
  projectInput().props.onChange({ target: { value: 'My Cloud Project  ' } });
  f.render();
  projectInput().props.onBlur();
  f.render();
  assert.equal(projectInput().props.value, 'My Cloud Project');

  // Empty Enter & IME composing Enter on repo input do NOT trigger bogus repoError.
  const repoInput = () => find(f.tree, (n) => n.props?.['data-testid'] === 'env-dialog-cloud-repo', 'repo input');
  const branchInput = () => find(f.tree, (n) => n.props?.['data-testid'] === 'env-dialog-cloud-branch', 'branch input');
  let prevented = false;
  repoInput().props.onKeyDown({ key: 'Enter', nativeEvent: { isComposing: false }, preventDefault() { prevented = true; } });
  f.render();
  assert.equal(prevented, false, 'empty Enter bubbles to form submit');
  repoInput().props.onChange({ target: { value: 'acme/api' } });
  f.render();
  repoInput().props.onKeyDown({ key: 'Enter', nativeEvent: { isComposing: true }, preventDefault() { prevented = true; } });
  f.render();
  assert.equal(prevented, false, 'IME composing Enter is ignored');

  // Invalid branch with spaces rejected with inline error (not silently dropped).
  branchInput().props.onChange({ target: { value: 'bad branch' } });
  f.render();
  find(f.tree, (n) => n.props?.['data-testid'] === 'env-dialog-cloud-repo-add').props.onClick();
  f.render();
  assert.ok(elements(f.tree).some((n) => n.props?.role === 'alert' && n.props.children === 'Branch name cannot contain spaces or exceed 200 characters.'));

  // Valid add & inline branch edit.
  branchInput().props.onChange({ target: { value: 'main' } });
  f.render();
  find(f.tree, (n) => n.props?.['data-testid'] === 'env-dialog-cloud-repo-add').props.onClick();
  f.render();
  find(f.tree, (n) => n.props?.['data-testid'] === 'env-dialog-cloud-repo-branch-edit').props.onClick();
  f.render();
  const inlineBranch = () => find(f.tree, (n) => n.props?.['data-testid'] === 'env-dialog-cloud-repo-branch-input', 'inline branch input');
  assert.equal(inlineBranch().props.value, 'main');
  inlineBranch().props.onChange({ target: { value: 'release/v2' } });
  f.render();
  inlineBranch().props.onKeyDown({ key: 'Enter', nativeEvent: { isComposing: false }, preventDefault() {}, stopPropagation() {} });
  f.render();
  assert.equal(elements(f.tree).some((n) => n.props?.['data-testid'] === 'env-dialog-cloud-repo-branch-input'), false, 'closed inline editor');

  // Escape cancels inline branch edit without losing prior value.
  find(f.tree, (n) => n.props?.['data-testid'] === 'env-dialog-cloud-repo-branch-edit').props.onClick();
  f.render();
  inlineBranch().props.onChange({ target: { value: 'abandoned' } });
  f.render();
  inlineBranch().props.onKeyDown({ key: 'Escape', nativeEvent: { isComposing: false }, preventDefault() {}, stopPropagation() {} });
  f.render();
  assert.equal(elements(f.tree).some((n) => n.props?.['data-testid'] === 'env-dialog-cloud-repo-branch-input'), false);

  // Uncommitted repoInput is folded atomically into saved target.repos on Save!
  repoInput().props.onChange({ target: { value: 'acme/web' } });
  branchInput().props.onChange({ target: { value: 'dev' } });
  f.render();
  await find(f.tree, (n) => n.type === 'form').props.onSubmit({ preventDefault() {} });
  await tick();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].name, 'Prod Cloud');
  assert.deepEqual(saved[0].target, buildAntigravityCloudTarget({
    project: 'My Cloud Project',
    repos: [
      { key: 'acme/api', branch: 'release/v2' },
      { key: 'acme/web', branch: 'dev' },
    ],
  }));

  // F015/F094: Dialog localizes known errors via t(...) in zh-CN.
  I18n.setLocale('zh-CN');
  try {
    const fErr = fixture(Dialog.SourceSavedEnvironmentDialog, {
      editing: { id: 'e1', name: 'Prod Cloud', target: cloudTarget, settings: {} },
      cloudEnabled: true,
      call: async () => ({}),
      onSave: async () => { throw new Error('This environment no longer exists.'); },
      onClose: noop,
    });
    await find(fErr.tree, (n) => n.type === 'form').props.onSubmit({ preventDefault() {} });
    await tick();
    fErr.render();
    const alert = find(fErr.tree, (n) => n.props?.role === 'alert', 'localized error alert');
    assert.notEqual(alert.props.children, 'This environment no longer exists.', 'error translated in zh-CN');
  } finally {
    I18n.setLocale('en-US');
  }
});

// ── F012 / F094: Environment Picker Cloud alignment, subtitles, status, More overflow, Enter search ──────────
test('F012/F094: EnvironmentPickerBody & SourceSavedEnvironmentMenu align Cloud stars, show subtitles/status, dedupe starred Cloud, overflow to More, and submit search on Enter', () => {
  const c1 = { id: 'c1', icon: 'Cloud', name: 'Prod Cloud', lastUsedAt: 30, target: buildAntigravityCloudTarget({ project: 'API', repos: [{ key: 'acme/api', branch: 'main' }] }) };
  const c2 = { id: 'c2', icon: 'Cloud', name: 'Staging Cloud', lastUsedAt: 20, target: buildAntigravityCloudTarget({ project: 'Stage', repos: [{ key: 'acme/stage', branch: 'dev' }] }) };
  const c3 = { id: 'c3', icon: 'Cloud', name: 'QA Cloud', lastUsedAt: 10, target: buildAntigravityCloudTarget({ project: 'QA', repos: [] }) };
  const l1 = { id: 'l1', icon: 'Laptop', name: 'Local App', lastUsedAt: 50, target: { kind: 'local', cwd: '/work/app' } };

  // Unchecked Antigravity Cloud uses environmentSelectedProps(false) (no empty .smenu-check) + size-icon trailing spacer + cloudStatus description + saved Cloud subtitle.
  const html = renderToStaticMarkup(h(Menu.EnvironmentPickerBody, {
    query: '',
    items: [l1],
    cloudItems: [c1, c2, c3],
    cloudEnabled: true,
    cloudSelected: false,
    cloudStatus: { available: true, signedIn: true, isPersonalGoogle: true, account: 'dev@gmail.com' },
    starred: [ANTIGRAVITY_CLOUD_STAR_KEY, 'preset:c2'],
    selectedId: undefined,
    onSelect: noop,
    onEdit: noop,
    onCreate: noop,
    onLocal: noop,
    onCloud: noop,
    onVariables: noop,
  }));

  // Antigravity Cloud testid appears ONCE (in Starred, not duplicated in Cloud group).
  assert.equal([...html.matchAll(/data-testid="env-picker-antigravity-cloud"/g)].length, 1);
  const cloudRowTag = /<div[^>]*data-testid="env-picker-antigravity-cloud"[^>]*>/.exec(html)?.[0] ?? '';
  assert.match(cloudRowTag, /role="menuitemradio"/);
  assert.match(cloudRowTag, /aria-checked="false"/);
  const cloudRowHtml = html.slice(html.indexOf('data-testid="env-picker-antigravity-cloud"'), html.indexOf('Staging Cloud'));
  assert.doesNotMatch(cloudRowHtml, /smenu-check/, 'unchecked Antigravity Cloud emits no empty .smenu-check');
  assert.match(html, /<span aria-hidden="true" class="size-icon shrink-0"><\/span><button[^>]*data-testid="env-picker-unstar"/);
  assert.match(html, /dev@gmail\.com/, 'shows signed-in Google account on Antigravity Cloud row');
  assert.match(html, /API · acme\/api@main/, 'shows cloudEnvironmentSubtitle on saved Cloud row');
  assert.match(html, /Stage · acme\/stage@dev/, 'shows subtitle on starred saved Cloud row');
  // c1 is first unstarred inline in Cloud; c2 (starred) and c3 sit in env-picker-cloud-more (count 2).
  assert.match(html, /data-testid="env-picker-cloud-more"[^>]*>.*?<span class="smenu-hint" data-numeric="">2<\/span>/);

  // Cloud status variants.
  for (const [cloudStatus, expected] of [
    [{ available: false }, 'agy not installed'],
    [{ available: true, error: 'timeout' }, 'Couldn’t check sign-in status'],
    [{ available: true, signedIn: false }, 'Not signed in'],
    [{ available: true, signedIn: true, isPersonalGoogle: false, account: 'corp@acme.com' }, 'Personal Google account required'],
  ]) {
    const statusHtml = renderToStaticMarkup(h(Menu.EnvironmentPickerBody, {
      query: '', items: [], cloudItems: [], cloudEnabled: true, cloudSelected: false, cloudStatus,
      starred: [], selectedId: undefined, onSelect: noop, onEdit: noop, onCreate: noop, onLocal: noop, onCloud: noop, onVariables: noop,
    }));
    assert.ok(statusHtml.includes(expected), `expected "${expected}"`);
  }

  // Chords only cover Starred + Local first + Cloud default + first unstarred Cloud item (c1), NOT c3 in More.
  const places = Menu.environmentChordPlaces({
    environments: [l1, c1, c2, c3],
    starred: ['preset:c2'],
    cloudEnabled: true,
    computerName: 'This computer',
  });
  assert.deepEqual(places.map((p) => p.key), ['preset:c2', 'local:this-computer', 'preset:l1', ANTIGRAVITY_CLOUD_STAR_KEY, 'preset:c1']);

  // Stable Cloud order while open + Enter on search selects top match via onSubmitQuery.
  const picked = [];
  const popupProps = { anchor: null, side: 'bottom', align: 'start', label: 'Choose environment', onClose: noop };
  const f = fixture(Menu.SourceSavedEnvironmentMenu, {
    popup: popupProps,
    environments: [l1, c1, c2, c3],
    starred: [],
    selectedId: null,
    cloudEnabled: true,
    cloudSelected: false,
    onSelect: (id) => picked.push(`select:${id}`),
    onStar: noop,
    onEdit: noop,
    onCreate: noop,
    onLocal: () => picked.push('local'),
    onCloud: () => picked.push('cloud'),
  });
  const searchable = find(f.tree, (n) => n.type === FolderAdapters.EnvironmentSearchablePopup, 'searchable popup');
  assert.deepEqual(searchable.props.children('').props.cloudItems.map((i) => i.id), ['c1', 'c2', 'c3']);
  // Mutating lastUsedAt while open keeps order stable.
  f.render({
    popup: popupProps,
    environments: [l1, c1, c2, { ...c3, lastUsedAt: 999 }],
    starred: [],
    selectedId: null,
    cloudEnabled: true,
    cloudSelected: false,
    onSelect: (id) => picked.push(`select:${id}`),
    onStar: noop,
    onEdit: noop,
    onCreate: noop,
    onLocal: () => picked.push('local'),
    onCloud: () => picked.push('cloud'),
  });
  const searchableAfter = find(f.tree, (n) => n.type === FolderAdapters.EnvironmentSearchablePopup);
  assert.deepEqual(searchableAfter.props.children('').props.cloudItems.map((i) => i.id), ['c1', 'c2', 'c3']);

  // Enter-to-select via onSubmitQuery.
  searchableAfter.props.onSubmitQuery('staging');
  searchableAfter.props.onSubmitQuery('antigravity');
  assert.deepEqual(picked, ['select:c2', 'cloud']);

  // Search view suppresses chord badges on This computer and Antigravity Cloud.
  const searchHtml = renderToStaticMarkup(h(Menu.EnvironmentPickerBody, {
    query: 'cloud',
    items: [l1],
    cloudItems: [c1],
    cloudEnabled: true,
    cloudSelected: false,
    starred: [],
    selectedId: undefined,
    chords: { shortcutFor: () => 'cmd+alt+1', newShortcut: 'cmd+alt+0' },
    onSelect: noop, onEdit: noop, onCreate: noop, onLocal: noop, onCloud: noop, onVariables: noop,
  }));
  assert.doesNotMatch(searchHtml, /smenu-shortcut/, 'no chord badges during search');
});

// ── F008 / F133 / F009 / F007 / F014: Quiet Start Cloud rows suppress local backlog & git polling ────────────
test('F008/F133/F009/F007/F014: SourceCodeQuietRows suppresses local tasks/git on Cloud, shows waiting Cloud sessions and native Cloud launch rows', async () => {
  const calls = [];
  const actions = [];
  const waitingCloud = {
    id: 'cloud:agy-cloud-abcdef123456',
    type: 'remote',
    title: 'Cloud Build Check',
    awaiting: true,
    ask: 'permission',
    stamp: '100',
    at: 100,
    running: false,
    failed: false,
    scheduled: false,
  };
  const props = {
    ready: true,
    folder: '/work/local-repo',
    call: async (op, params) => {
      calls.push([op, params]);
      if (op === 'tasks:list') return [{ id: 't1', title: 'Local leaking task', prompt: 'do local' }];
      return {};
    },
    onError: noop,
    sessions: [waitingCloud],
    workspace: { isRepo: true },
    worktree: false,
    starting: false,
    cloudSelected: true,
    cloudReady: true,
    onContinueCloud: () => actions.push('continue'),
    onNewCloudProject: () => actions.push('new-project'),
    onManageCloudProjects: () => actions.push('projects'),
    onOpenSession: (id) => actions.push(`open:${id}`),
    showTasks: true,
  };
  const f = fixture(CodeStart.SourceCodeQuietRows, props, { effects: true });
  await f.flush();

  // Never polled local git status or local task backlog when cloudSelected=true!
  assert.equal(calls.some(([op]) => op === 'workspace-git-status'), false, 'no local git polling on Cloud Home');
  assert.equal(calls.some(([op]) => /task/i.test(op)), false, 'no local task backlog fetch on Cloud Home');

  const html = renderToStaticMarkup(h(CodeStart.SourceCodeQuietRows, props));
  assert.match(html, /Cloud Build Check/);
  assert.match(html, /Needs permission/);
  assert.match(html, /data-testid="start-card-cloud-continue"/);
  assert.match(html, /Continue latest cloud session/);
  assert.match(html, /data-testid="start-card-cloud-new-project"/);
  assert.match(html, /New remote project/);
  assert.match(html, /data-testid="start-card-cloud-projects"/);
  assert.match(html, /Manage remote projects \(\/projects\)/);
  assert.doesNotMatch(html, /Local leaking task/);

  // Clicking Cloud quick-start rows invokes their callbacks.
  find(f.tree, (n) => n.props?.['data-testid'] === 'start-card-waiting-session').props.onClick();
  find(f.tree, (n) => n.props?.['data-testid'] === 'start-card-cloud-continue').props.onClick();
  find(f.tree, (n) => n.props?.['data-testid'] === 'start-card-cloud-new-project').props.onClick();
  find(f.tree, (n) => n.props?.['data-testid'] === 'start-card-cloud-projects').props.onClick();
  assert.deepEqual(actions, ['open:cloud:agy-cloud-abcdef123456', 'continue', 'new-project', 'projects']);

  // When cloudReady=false, Cloud quick-start rows are hidden while waiting sessions stay visible.
  const notReadyHtml = renderToStaticMarkup(h(CodeStart.SourceCodeQuietRows, { ...props, cloudReady: false }));
  assert.match(notReadyHtml, /Cloud Build Check/);
  assert.doesNotMatch(notReadyHtml, /start-card-cloud-continue|start-card-cloud-new-project|start-card-cloud-projects/);

  // When starting=true (e.g. cloudStarting), all Quiet Start rows hide immediately.
  assert.equal(renderToStaticMarkup(h(CodeStart.SourceCodeQuietRows, { ...props, starting: true })), '');

  f.close();

  // F014: composer-mode-chip uses dark-mode-safe var(--cds-alpha-1), not non-existent --cds-bg-alpha-1.
  const startCss = await fs.readFile(path.join(APP, 'src/source-code-start.css'), 'utf8');
  assert.match(startCss, /\[data-testid="composer-mode-chip"\][^}]*background:\s*var\(--cds-alpha-1\)/);
  assert.doesNotMatch(startCss, /--cds-bg-alpha-1/);
});

// ── F010 / F016: permissionDisabled & deleting saved Cloud environments with active/running Cloud sessions ───
test('F010/F016: SourceComposer permissionDisabled and environmentDeleteTargets / createEnvironmentDelete for Cloud sessions', async () => {
  const permBtn = (html) => /<button[^>]*class="[^"]*sc-permission[^"]*"[^>]*>.*?<\/button>/.exec(html)?.[0] ?? '';

  // Cloud Home while cloudHomePermissionPending: permission="default", permissionChipLabel="Permissions", permissionDisabled=true.
  const pendingHtml = renderToStaticMarkup(h(Composer.SourceComposer, {
    draft: '', setDraft: noop, onSubmit: noop, onMenu: noop, onStop: noop,
    running: false, sending: false,
    permission: 'default', permissionChipLabel: 'Permissions', permissionDisabled: true,
    model: sampleModel, workdir: '/work/app', showContext: true, environmentKind: 'cloud',
  }));
  const pendingBtn = permBtn(pendingHtml);
  assert.match(pendingBtn, / disabled=""/);
  assert.doesNotMatch(pendingBtn, /aria-busy="true"/, 'no skeleton flicker');
  assert.doesNotMatch(pendingBtn, /Permissions: Permissions/, 'no tautological aria-label');

  // Active Cloud session: permissionDisabled defaults false -> stays clickable.
  const activeHtml = renderToStaticMarkup(h(Composer.SourceComposer, {
    draft: '', setDraft: noop, onSubmit: noop, onMenu: noop, onStop: noop,
    running: false, sending: false,
    permission: 'default', permissionChipLabel: 'Permissions',
    model: sampleModel, workdir: '/work/app', showContext: false, environmentKind: 'cloud',
  }));
  assert.doesNotMatch(permBtn(activeHtml), / disabled=""/);

  // F016: environmentDeleteTargets finds matching Cloud sessions (running + pinned) and skips other envs / archived.
  const cloudSessions = [
    { id: 'agy-cloud-111111111111', environmentId: 'env-cloud-1', status: 'running', responding: true },
    { id: 'cloud:agy-cloud-222222222222', environmentId: 'env-cloud-1', status: 'exited', responding: false },
    { id: 'agy-cloud-333333333333', environmentId: 'env-cloud-2', status: 'running', responding: true },
    { id: 'agy-cloud-444444444444', environmentId: 'env-cloud-1', archived: true },
  ];
  const targets = environmentDeleteTargets('env-cloud-1', {
    sessions: [],
    cloudSessions,
    pinnedIds: ['cloud:agy-cloud-222222222222'],
    isCloudRunning: (cloudId, cs) => cs.status === 'running' && !!cs.responding && cloudId === 'agy-cloud-111111111111',
  });
  assert.equal(targets.size, 2);
  const t1 = targets.get('cloud:agy-cloud-111111111111');
  const t2 = targets.get('cloud:agy-cloud-222222222222');
  assert.deepEqual({ id: t1.target.id, cloudId: t1.target.cloudId, isCloud: t1.target.isCloud, running: t1.running, pinned: t1.pinned },
    { id: 'cloud:agy-cloud-111111111111', cloudId: 'agy-cloud-111111111111', isCloud: true, running: true, pinned: false });
  assert.deepEqual({ id: t2.target.id, cloudId: t2.target.cloudId, isCloud: t2.target.isCloud, running: t2.running, pinned: t2.pinned },
    { id: 'cloud:agy-cloud-222222222222', cloudId: 'agy-cloud-222222222222', isCloud: true, running: false, pinned: true });

  // End-to-end createEnvironmentDelete asks with accurate runningCount/pinnedCount and deletes cloud targets.
  const asked = [];
  const deletedTargets = [];
  const removed = [];
  const runner = createEnvironmentDelete({
    readTargets: (id) => environmentDeleteTargets(id, {
      sessions: [],
      cloudSessions,
      pinnedIds: ['cloud:agy-cloud-222222222222'],
      isCloudRunning: (_cid, cs) => cs.status === 'running' && !!cs.responding,
    }),
    ask: async (q) => { asked.push(q); return 'withSessions'; },
    deleteSession: async (target) => { deletedTargets.push(target); return true; },
    removeEnvironment: async (env, res) => { removed.push([env.id, res]); },
    environmentExists: () => true,
    format: (m) => m.defaultMessage,
    toast: noop,
  });
  const handled = await runner({ environment: { id: 'env-cloud-1', name: 'Prod Cloud' } });
  assert.equal(handled, true);
  assert.deepEqual(asked, [{ name: 'Prod Cloud', count: 2, pinnedCount: 1, runningCount: 1, someRanElsewhere: false }]);
  assert.deepEqual(deletedTargets.map((d) => [d.id, d.cloudId, d.isCloud]), [
    ['cloud:agy-cloud-111111111111', 'agy-cloud-111111111111', true],
    ['cloud:agy-cloud-222222222222', 'agy-cloud-222222222222', true],
  ]);
  assert.deepEqual(removed, [['env-cloud-1', { deleteChoice: 'with_sessions', deletedSessionCount: 2 }]]);
});

// ── Phase 4 Regressions: R30, R39, R41, R47 ─────────────────────────────────────────────────────────────────
test('R30: Cloud Home and active Cloud Permission menu omit unsupported Auto, suppress Manual warning, and replace fake radios on active sessions', () => {
  // cloudPermissionOptions excludes Auto and respects bypassEnabled.
  assert.deepEqual(PermMenu.cloudPermissionOptions({ bypassEnabled: false }).map((o) => o.value), ['ask', 'acceptEdits', 'plan']);
  assert.deepEqual(PermMenu.cloudPermissionOptions({ bypassEnabled: true }).map((o) => o.value), ['ask', 'acceptEdits', 'plan', 'bypass']);

  // Cloud Home SourcePermissionMenu omits Auto & Recommended badge, normalizes auto -> ask (Manual checked).
  const homeChanges = [];
  const fHome = fixture(PermMenu.SourcePermissionMenu, {
    anchor: null,
    value: 'auto',
    defaultValue: 'auto',
    cloudMode: true,
    bypassEnabled: true,
    onChange: (v) => homeChanges.push(v),
    onClose: noop,
  });
  const homeItems = elements(fHome.tree).filter((n) => n.props && 'data-permission-value' in n.props);
  assert.deepEqual(homeItems.map((n) => n.props['data-permission-value']), ['ask', 'acceptEdits', 'plan', 'bypass']);
  assert.equal(homeItems.find((n) => n.props['data-permission-value'] === 'ask').props.checked, true);
  assert.equal(elements(fHome.tree).some((n) => n.props?.kind === 'recommended' || n.props?.['data-permission-badge'] === 'recommended'), false);
  homeItems.find((n) => n.props['data-permission-value'] === 'plan').props.onClick();
  assert.deepEqual(homeChanges, ['plan']);

  // Active Cloud session SourcePermissionMenu allows live radio switching (ask/acceptEdits/plan/bypass, zero Auto)
  // while keeping Configure permissions (/permissions) below the separator, and disables bypass-reconnect transitions mid-turn.
  const activeChanges = [];
  const fActive = fixture(PermMenu.SourcePermissionMenu, {
    anchor: null,
    value: 'plan',
    cloudMode: true,
    cloudActive: true,
    bypassEnabled: true,
    cloudRunning: false,
    onChange: (v) => activeChanges.push(v),
    onClose: noop,
  });
  const activeRadios = elements(fActive.tree).filter((n) => n.props?.checkedRole === 'radio');
  assert.deepEqual(activeRadios.map((n) => n.props['data-permission-value']), ['ask', 'acceptEdits', 'plan', 'bypass']);
  assert.equal(activeRadios.find((n) => n.props['data-permission-value'] === 'plan').props.checked, true);
  assert.equal(activeRadios.every((n) => !n.props.disabled), true, 'all modes enabled while Cloud session is idle');
  activeRadios.find((n) => n.props['data-permission-value'] === 'acceptEdits').props.onClick();
  activeRadios.find((n) => n.props['data-permission-value'] === 'bypass').props.onClick();
  const configureRow = find(fActive.tree, (n) => n.props?.['data-permission-action'] === 'cloud-permissions-terminal', 'configure terminal row');
  assert.equal(configureRow.props.label, 'Configure permissions (/permissions)');
  configureRow.props.onClick();
  assert.deepEqual(activeChanges, ['acceptEdits', 'bypass', '/permissions']);

  // While a Cloud turn is actively running, live Shift+Tab modes stay clickable while bypass-reconnect is disabled.
  const fActiveRunning = fixture(PermMenu.SourcePermissionMenu, {
    anchor: null,
    value: 'ask',
    cloudMode: true,
    cloudActive: true,
    bypassEnabled: true,
    cloudRunning: true,
    onChange: noop,
    onClose: noop,
  });
  const runningRadios = elements(fActiveRunning.tree).filter((n) => n.props?.checkedRole === 'radio');
  assert.equal(runningRadios.find((n) => n.props['data-permission-value'] === 'plan').props.disabled, false);
  assert.equal(runningRadios.find((n) => n.props['data-permission-value'] === 'bypass').props.disabled, true);

  // Explicit cloudReadOnly=true retains the disabled status + Configure permissions (/permissions) view.
  const fReadOnly = fixture(PermMenu.SourcePermissionMenu, {
    anchor: null,
    value: 'plan',
    cloudMode: true,
    cloudReadOnly: true,
    onChange: noop,
    onClose: noop,
  });
  assert.equal(elements(fReadOnly.tree).some((n) => n.props?.checkedRole === 'radio'), false);
  const statusRow = find(fReadOnly.tree, (n) => n.props?.['data-cloud-permission-status'] === 'plan', 'cloud status row');
  assert.equal(statusRow.props.disabled, true);
  assert.equal(statusRow.props.checked, true);

  // Local SourcePermissionMenu (cloudMode=false) preserves 100% existing Auto + Recommended behavior.
  const fLocal = fixture(PermMenu.SourcePermissionMenu, {
    anchor: null,
    value: 'ask',
    defaultValue: 'ask',
    bypassEnabled: false,
    onChange: noop,
    onClose: noop,
  });
  const localValues = elements(fLocal.tree).filter((n) => n.props && 'data-permission-value' in n.props).map((n) => n.props['data-permission-value']);
  assert.deepEqual(localValues, ['auto', 'ask', 'acceptEdits', 'plan']);
  assert.equal(elements(fLocal.tree).some((n) => n.props?.kind === 'recommended' || n.props?.['data-permission-badge'] === 'recommended'), true);

  // SourceComposer on Cloud Home suppresses Manual orange warning and maps unsupported auto -> Manual.
  const permBtn = (html) => /<button[^>]*class="[^"]*sc-permission[^"]*"[^>]*>[\s\S]*?<\/button>/.exec(html)?.[0] ?? '';
  const cloudAskBtn = permBtn(renderToStaticMarkup(h(Composer.SourceComposer, {
    draft: '', setDraft: noop, onSubmit: noop, onMenu: noop, onStop: noop,
    running: false, sending: false, permission: 'ask', model: sampleModel,
    workdir: '/work/app', showContext: true, environmentKind: 'cloud',
  })));
  assert.match(cloudAskBtn, />Manual</);
  assert.doesNotMatch(cloudAskBtn, /text-warning|Auto is recommended/);

  const cloudAutoBtn = permBtn(renderToStaticMarkup(h(Composer.SourceComposer, {
    draft: '', setDraft: noop, onSubmit: noop, onMenu: noop, onStop: noop,
    running: false, sending: false, permission: 'auto', model: sampleModel,
    workdir: '/work/app', showContext: true, environmentKind: 'cloud',
  })));
  assert.match(cloudAutoBtn, />Manual</);
  assert.doesNotMatch(cloudAutoBtn, />Auto<|text-warning|Auto is recommended/);
  assert.equal(Composer.modeTooltip({ permission: 'ask', menuKind: null, cloudMode: true }).content, 'Mode');
  assert.equal(Composer.modeTooltip({ permission: 'bypass', cloudMode: true }).content, 'Antigravity can modify or delete remote files without asking');
  assert.match(Composer.modeTooltip({ permission: 'ask', menuKind: null, cloudMode: false }).content, /Auto is recommended/);
});

test('R39: cloudAddMenuEntries disables Slash commands submenu and rows with reason when slashDisabled is true', () => {
  const ran = [];
  const entries = AddMenu.cloudAddMenuEntries({
    sessionActive: true,
    slashDisabled: true,
    slashDisabledReason: 'Respond to the prompt above first.',
    onRunCommand: (cmd) => ran.push(cmd),
  });
  const slashSub = entries.find((e) => e.type === 'submenu');
  assert.equal(slashSub.disabled, true);
  assert.equal(slashSub.tooltip, 'Respond to the prompt above first.');
  assert.ok(slashSub.items.length > 0);
  for (const item of slashSub.items) {
    assert.equal(item.disabled, true);
    assert.equal(item.disabledReason, 'Respond to the prompt above first.');
    assert.equal(item.onAction, undefined);
  }
  assert.deepEqual(ran, []);
});

test('R41: Local Code ! bash mode omits stripped editor text on normal submit and preserves ! on dictation submit', async () => {
  const prevWindow = globalThis.window;
  globalThis.window = { location: { pathname: '/' }, addEventListener() {}, removeEventListener() {} };
  try {
    const submitted = [];
    const f = fixture(Composer.SourceComposer, {
      draft: '!ls -la',
      setDraft: noop,
      onSubmit: (payload) => submitted.push(payload),
      onMenu: noop,
      onStop: noop,
      running: false,
      sending: false,
      permission: 'auto',
      model: sampleModel,
      workdir: '/work/app',
      shellMode: 'core',
    }, { effects: true });
    const editorEl = find(f.tree, (n) => n.props && typeof n.props.inputRef === 'function', 'SourceComposerEditor');
    // SourceComposer strips leading "!" in editorText, so editor.value returns "ls -la".
    assert.equal(editorEl.props.value, 'ls -la');
    editorEl.props.inputRef({
      value: 'ls -la',
      selectionStart: 6,
      selectionEnd: 6,
      style: {},
      querySelector() { return null; },
      addEventListener() {},
      removeEventListener() {},
    });
    await f.flush();

    const sendCell = find(f.tree, (n) => n.props && typeof n.props.handleSubmit === 'function', 'ComposerSendCell');
    sendCell.props.handleSubmit({});
    assert.deepEqual(submitted, [{ priority: undefined }], 'normal bash submit must NOT pass stripped { text: "ls -la" }');
    assert.equal('text' in submitted[0], false);
    f.close();
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }

  // Dictation stopForSend() during ! bash mode restores leading "!" on flushed text.
  let resolveStop;
  let editorValue = 'ls';
  const mockServer = await createServer({
    configFile: false,
    root: APP,
    plugins: [
      {
        name: 'mock-dictation-bash',
        enforce: 'pre',
        resolveId(id) { return id === './use-composer-dictation.js' ? '\0mock-dictation-bash' : null; },
        load(id) { return id === '\0mock-dictation-bash' ? 'export function useComposerDictation() { return globalThis.__TB_MOCK_BASH_DICTATION__; }' : null; },
      },
      react(),
    ],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  globalThis.__TB_MOCK_BASH_DICTATION__ = {
    status: 'recording',
    shown: true,
    stopForSend: () => new Promise((resolve) => { resolveStop = resolve; }),
  };
  const prevWin2 = globalThis.window;
  try {
    const MockComposer = await mockServer.ssrLoadModule('/src/source-composer.jsx');
    globalThis.window = { location: { pathname: '/' }, addEventListener() {}, removeEventListener() {} };
    const submitted = [];
    const f = fixture(MockComposer.SourceComposer, {
      draft: '!ls',
      setDraft: noop,
      onSubmit: (payload) => submitted.push(payload),
      onMenu: noop,
      onStop: noop,
      running: false,
      sending: false,
      permission: 'auto',
      model: sampleModel,
      workdir: '/work/app',
      shellMode: 'core',
    }, { effects: true });
    const editorEl = find(f.tree, (n) => n.props && typeof n.props.inputRef === 'function', 'SourceComposerEditor');
    editorEl.props.inputRef({
      get value() { return editorValue; },
      selectionStart: 2,
      selectionEnd: 2,
      style: {},
      querySelector() { return null; },
      addEventListener() {},
      removeEventListener() {},
    });
    await f.flush();

    const sendCell = find(f.tree, (n) => n.props && typeof n.props.handleSubmit === 'function', 'ComposerSendCell');
    sendCell.props.handleSubmit({});
    editorValue = 'ls -la';
    resolveStop();
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert.deepEqual(submitted, [{ priority: undefined, text: '!ls -la' }]);
    f.close();
  } finally {
    if (prevWin2 === undefined) delete globalThis.window;
    else globalThis.window = prevWin2;
    delete globalThis.__TB_MOCK_BASH_DICTATION__;
    await mockServer.close();
  }
});

test('R47: Quiet Start saved Local environments display +N additional folders count on the folder chip', () => {
  const copy = Bar.environmentBarChips({
    workdir: '/work/app',
    environmentName: 'My Saved Local',
    environmentKind: 'local',
    additionalFolders: ['/work/lib-a', '/work/lib-b'],
    quietStart: true,
  });
  assert.equal(copy.folder.label, 'My Saved Local + 2');
  assert.equal(copy.folder.tail, undefined);
  assert.equal(copy.folder.title, '/work/app, /work/lib-a, /work/lib-b');

  const html = renderToStaticMarkup(h(Bar.SourceComposerEnvironmentBar, {
    workdir: '/work/app',
    environmentName: 'My Saved Local',
    environmentKind: 'local',
    additionalFolders: ['/work/lib-a', '/work/lib-b'],
    environmentMenu: true,
    quietStart: true,
    onMenu: noop,
  }));
  assert.match(html, />My Saved Local \+ 2<\/span>/);
});
