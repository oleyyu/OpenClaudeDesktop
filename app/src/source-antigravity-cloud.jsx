import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { CdsButton, CdsIcon, CdsRoot as CdsCoreRoot, CdsTextLink, CdsTooltip, cdsClassNames } from './cds-core.mjs';
import { ApprovalActions } from './generated/cowork-approval-v4/index.mjs';
import { QuestionCardHeader as ApprovalTitle } from './generated/question-card-v4/card-header.mjs';
import { APPROVAL_CARD_BODY, APPROVAL_CARD_OUTLINE, APPROVAL_CARD_SHELL, ApprovalAdaptiveLabel, ApprovalDetailValue, approvalShortLabel } from './source-approval-card.jsx';
import { ChatComposerBand } from './generated/composer-notices-v4/index.mjs';
import { BAND_ENTER_CLASS } from './generated/session-rail-changes/band-enter.mjs';
import { PaneWindowDragStrip, usePaneWindowHeaderProps } from './pane-window-header.jsx';
import { SessionRailChatBody } from './source-session-rail.jsx';
import { SourceSessionErrorBoundary } from './source-session-error-boundary.jsx';
import { useCodeThemes } from './code-theme-store.mjs';
import { MINIMUM_CONTRAST_RATIO, isTerminalToggle, terminalFont, terminalFontSize, terminalLinkBlocked, terminalTheme } from './terminal-pane-model.mjs';
import { installTerminalCopyEvent, routeTerminalKey } from './terminal-event-routing.mjs';
import { isWindowsHost } from './host-path-model.mjs';
import { ANTIGRAVITY_CLOUD_DEFAULT_LABEL, resolveCloudComposerModel } from '../electron/antigravity-cloud-model.mjs';
import { SourceFindBar } from './source-find-bar.jsx';
import { SourceComposer } from './source-composer.jsx';
import { ChatAddMenuItems } from './source-chat-tools-menu.jsx';
import { SourceTranscript } from './source-transcript.jsx';
import { SourceTranscriptStatus } from './source-transcript-status.jsx';
import { CodeTranscriptBoundary, SourceCodeTranscript } from './source-code-transcript.jsx';
import { officialFeedScrollerOn } from './source-code-feed.jsx';
import { useChapterStoreState } from './source-chapters.jsx';
import { chapterStore, reuseChapters, seedChapterTitle, sessionChapterState, sessionChapters } from './session-chapters-model.mjs';
import { SourceForgeRepoContext } from './source-forge-ref.jsx';
import { CodeBlockActionsContext } from './code-block-actions.mjs';
import { SourceComposerError } from './source-turn-error.jsx';
import { getLocale, t } from '../electron/i18n/index.mjs';
import './source-antigravity-cloud.css';

const EMPTY_ITEM_PHASES = Object.freeze({});

// Last focus request consumed by any mounted CloudTerminalPane instance so a session switch
// or Split View remount never re-steals focus from an old request.
let handledCloudFocusRequest = null;

function isSafeExternalHttpUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.username === '' && parsed.password === '';
  } catch {
    return false;
  }
}

const xtermModules = { promise: null };
function loadXterm() {
  if (!xtermModules.promise) {
    xtermModules.promise = Promise.all([
      import('@xterm/xterm'),
      import('@xterm/addon-fit'),
      import('@xterm/addon-unicode11'),
      import('@xterm/addon-web-links'),
      import('@xterm/xterm/css/xterm.css'),
    ]).then(([xterm, fit, unicode, links]) => ({
      Terminal: xterm.Terminal,
      FitAddon: fit.FitAddon,
      Unicode11Addon: unicode.Unicode11Addon,
      WebLinksAddon: links.WebLinksAddon,
    }));
    xtermModules.promise.catch(() => { xtermModules.promise = null; });
  }
  return xtermModules.promise;
}

let webglModule = null;
function loadWebgl() {
  if (!webglModule) {
    webglModule = import('@xterm/addon-webgl').then((mod) => mod.WebglAddon).catch(() => null);
  }
  return webglModule;
}

const themeColorCache = new Map();
function loadThemeColors(id) {
  if (!themeColorCache.has(id)) {
    themeColorCache.set(id, import('./highlight-theme-loaders.mjs').then((mod) => mod.themeColors(id)).catch(() => null));
  }
  return themeColorCache.get(id);
}

function readAppearance() {
  if (typeof document === 'undefined') return 'light||16';
  const root = document.documentElement;
  const style = getComputedStyle(root);
  return `${root.dataset.mode === 'dark' ? 'dark' : 'light'}|${style.getPropertyValue('--cds-font-code').trim()}|${parseFloat(style.fontSize) || 16}`;
}

function subscribeAppearance(listener) {
  if (typeof MutationObserver === 'undefined') return () => {};
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', 'style', 'class', 'data-font'] });
  return () => observer.disconnect();
}

function useAppearance() {
  const raw = useSyncExternalStore(subscribeAppearance, readAppearance, () => 'light||16');
  const [mode, codeFont, rootPx] = raw.split('|');
  return { mode: mode === 'dark' ? 'dark' : 'light', codeFont, rootFontPx: Number(rootPx) || 16 };
}

function resolveCloudMessageText(items, itemId) {
  if (!Array.isArray(items) || !itemId) return null;
  const found = items.find((entry) => entry?.id === itemId);
  if (!found) return null;
  if (found.type === 'agentMessage' && typeof found.text === 'string') return found.text;
  if (found.type === 'userMessage' && Array.isArray(found.content)) {
    return found.content.filter((part) => part?.type === 'text').map((part) => part.text || '').join('\n').trim();
  }
  return null;
}

function localizeCloudEnvName(name) {
  const clean = typeof name === 'string' ? name.trim() : '';
  if (!clean || clean === ANTIGRAVITY_CLOUD_DEFAULT_LABEL) {
    return t(ANTIGRAVITY_CLOUD_DEFAULT_LABEL);
  }
  return clean;
}

const KNOWN_PROMPT_LABELS = new Set([
  'Trust workspace',
  'Trust this workspace',
  'Trust this folder',
  'Approval required',
  'Input required',
  'Allow',
  'Allow once',
  'Allow for this session',
  'Allow for this turn',
  'Always allow',
  'Allow edits',
  'Yes, trust this workspace',
  'Yes, I trust this folder',
  'No, exit',
  'Deny',
  'Reject',
  'Approve',
  'Confirm',
  'Skip',
]);

function localizePromptText(raw) {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (!clean) return '';
  return KNOWN_PROMPT_LABELS.has(clean) ? t(clean) : clean;
}

function localizeCloudInputNotice(raw) {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (!clean) return '';
  const m = /^Unknown command:\s*(.+)$/i.exec(clean);
  if (m) return t('Unknown command: {command}', { command: m[1].trim() });
  return t(clean);
}

function renderNonBreakingCmd(text) {
  if (typeof text !== 'string' || !text.includes('agy --remote-agent')) return text;
  return text.split(/(agy --remote-agent)/g).map((part, idx) => (
    part === 'agy --remote-agent'
      ? <span key={idx} className="acv-nowrap-cmd">{part}</span>
      : part
  ));
}

/**
 * Inline Home EnvironmentBar `line` notice when `agy` is missing or not signed into a Google account.
 */
export function CloudEnvironmentStatusLine({ kind, onSignIn = null, onRefresh = null }) {
  if (kind === 'missing') {
    return (
      <>
        <span>{t('Antigravity CLI (agy) is not installed.')}</span>
        {onRefresh ? (
          <>
            {' '}
            <CdsTextLink inheritColor onClick={onRefresh}>{t('Refresh')}</CdsTextLink>
          </>
        ) : null}
      </>
    );
  }
  if (kind === 'signed-out') {
    return (
      <>
        <span>{t('Sign in with a personal Google account to use Antigravity Cloud.')}</span>
        {onSignIn ? (
          <>
            {' '}
            <CdsTextLink inheritColor onClick={onSignIn}>{t('Sign in')}</CdsTextLink>
          </>
        ) : null}
        {onRefresh ? (
          <>
            {' '}
            <CdsTextLink inheritColor onClick={onRefresh}>{t('Refresh')}</CdsTextLink>
          </>
        ) : null}
      </>
    );
  }
  return null;
}

/**
 * Leading `rowFacts` slot rendered inside `ComposerShellParts.Chin` for active Cloud sessions:
 * environment name, optional primary repo (or remote project), and optional branch.
 */
export function CloudComposerRowFacts({ session, snapshot = null }) {
  if (!session) return null;
  const envName = localizeCloudEnvName(session.environmentName);
  const repos = Array.isArray(session.repos)
    ? session.repos.filter((repo) => repo && typeof repo.key === 'string' && repo.key.trim())
    : [];
  const shownProject = snapshot?.projectFallback ? '' : (typeof session.project === 'string' ? session.project.trim() : '');
  const primaryRepo = repos[0] ?? null;
  const extraRepoCount = repos.length > 1 ? repos.length - 1 : 0;
  const repoTooltip = repos.length > 0
    ? repos.map((repo) => (repo.branch ? `${repo.key}@${repo.branch}` : repo.key)).join(', ')
    : shownProject
      ? t('Remote project: {project}', { project: shownProject })
      : '';
  const hasBranch = repos.length > 0 && (repos.length === 1 ? Boolean(primaryRepo?.branch) : repos.some((repo) => Boolean(repo.branch)));
  const branchLabel = repos.length > 1 ? t('Branches') : (primaryRepo?.branch || '');
  const branchTooltip = repos.length > 1
    ? repos.filter((repo) => repo.branch).map((repo) => `${repo.key}: ${repo.branch}`).join(', ')
    : primaryRepo?.branch
      ? t('Branch: {value}', { value: primaryRepo.branch })
      : '';

  return (
    <div data-testid="composer-row-facts" className="acv-row-facts flex min-w-0 items-center gap-2 text-footnote text-secondary select-none">
      <CdsTooltip content={envName} side="top">
        <span data-testid="composer-row-facts-env" className="acv-row-facts-env inline-flex h-control min-w-0 items-center gap-1 cursor-default">
          <CdsIcon name="Cloud" size="xs" className="shrink-0 text-muted" />
          <span className="acv-row-facts-env-text truncate max-w-[10rem]">{envName}</span>
        </span>
      </CdsTooltip>
      {(repos.length > 0 || shownProject) && (
        <CdsTooltip content={repoTooltip} side="top">
          <span data-testid="composer-row-facts-repo" className="acv-row-facts-repo inline-flex h-control min-w-0 items-center gap-1 cursor-default">
            <CdsIcon name="BookClosed" size="xs" className="shrink-0 text-muted" />
            <span className="acv-row-facts-repo-text truncate max-w-[12rem]">{primaryRepo ? primaryRepo.key : shownProject}</span>
            {extraRepoCount > 0 && <span className="shrink-0 text-muted">+{extraRepoCount}</span>}
          </span>
        </CdsTooltip>
      )}
      {hasBranch && (
        <CdsTooltip content={branchTooltip || branchLabel} side="top">
          <span data-testid="composer-row-facts-branch" className="acv-row-facts-branch inline-flex h-control min-w-0 items-center gap-1 cursor-default">
            <CdsIcon name="GitBranch" size="xs" className="shrink-0 text-muted" />
            <span className="acv-row-facts-branch-text truncate max-w-[10rem]">{branchLabel}</span>
          </span>
        </CdsTooltip>
      )}
    </div>
  );
}

const INTERACTIVE_ENTER_SELECTOR = 'button, a[href], select, summary, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="option"]';
const OVERLAY_INPUT_SELECTOR = '[role="search"], [role="menu"], [role="listbox"], [role="dialog"], [data-tile-id="terminal"], [data-ccd-terminal], .xterm, .source-side-tile';

export function resolvePendingPromptActiveIndex(prompt) {
  const options = Array.isArray(prompt?.options) ? prompt.options : [];
  if (options.length === 0) return -1;
  if (Number.isInteger(prompt.selectedIndex) && prompt.selectedIndex >= 0 && prompt.selectedIndex < options.length) {
    return prompt.selectedIndex;
  }
  const selected = options.findIndex((opt) => opt?.selected);
  return selected >= 0 ? selected : 0;
}

export function resolvePendingPromptKeyAction(event, activeElement, pendingPrompt) {
  if (!pendingPrompt || !event || event.defaultPrevented || event.isComposing) return null;
  const focusEl = activeElement && activeElement.tagName !== 'BODY' ? activeElement : (event.target ?? null);
  if (focusEl?.closest?.(OVERLAY_INPUT_SELECTOR)) return null;
  if (event.key === 'Escape') {
    return { cancel: true };
  }
  const inEditor = Boolean(focusEl && (focusEl.tagName === 'TEXTAREA' || focusEl.tagName === 'INPUT' || focusEl.isContentEditable));
  const editorEmpty = inEditor
    ? ((focusEl.value ?? focusEl.textContent ?? '').trim().length === 0)
    : true;
  const options = Array.isArray(pendingPrompt.options) ? pendingPrompt.options : [];
  const isModEnter = event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey;
  if (isModEnter) {
    if (inEditor && !editorEmpty) return null;
    if (options.length > 0) {
      const activeIndex = resolvePendingPromptActiveIndex(pendingPrompt);
      const chosen = options[activeIndex >= 0 ? activeIndex : 0] ?? options[0];
      if (chosen) return { optionIndex: chosen.index, cancel: false };
    }
    return null;
  }
  if (event.metaKey || event.ctrlKey || event.altKey) return null;
  if (inEditor && !editorEmpty) return null;

  const onInteractiveControl = Boolean(focusEl?.closest?.(INTERACTIVE_ENTER_SELECTOR));
  if (event.key === 'Enter' && !event.shiftKey && !onInteractiveControl && options.length > 0) {
    const activeIndex = resolvePendingPromptActiveIndex(pendingPrompt);
    const chosen = options[activeIndex >= 0 ? activeIndex : 0] ?? options[0];
    if (chosen) return { optionIndex: chosen.index, cancel: false };
    return null;
  }
  if (/^[1-9]$/.test(event.key)) {
    const idx = Number.parseInt(event.key, 10) - 1;
    if (idx >= 0 && idx < options.length) {
      return { optionIndex: options[idx].index, cancel: false };
    }
  }
  return null;
}

const CLOUD_DENY_LABELS = new Set(['Deny', 'Reject', 'No, exit', 'Cancel', 'Skip']);

/**
 * Interactive confirmation / workspace trust / question card rendered above the native Composer
 * using Claude Desktop's official approval card primitives (`QuestionCardHeader` + `ApprovalActions`).
 */
function CloudPendingPromptCard({ sessionId = '', prompt, onRespond, onOpenTerminal }) {
  if (!prompt) return null;
  const options = Array.isArray(prompt.options) ? prompt.options : [];
  const activeIndex = resolvePendingPromptActiveIndex(prompt);
  const titleText = localizePromptText(prompt.title);
  const denyIdx = options.findIndex((opt) => CLOUD_DENY_LABELS.has(String(opt?.label || '').trim()));

  const toDecision = (opt, idx, { isDenySlot = false } = {}) => {
    const localizedLabel = localizePromptText(opt.label);
    const short = approvalShortLabel({ label: localizedLabel });
    const label = short !== undefined
      ? <ApprovalAdaptiveLabel whole={localizedLabel} short={short} />
      : localizedLabel;
    const isPrimary = idx === activeIndex;
    return {
      key: `${opt.index}-${opt.label}`,
      label,
      variant: isPrimary ? 'primary' : 'secondary',
      ...(isPrimary
        ? { shortcut: 'cmd+enter', chordHintHidden: false }
        : isDenySlot
          ? { shortcut: 'esc', chordHintHidden: false }
          : null),
      onClick: () => onRespond?.({ optionIndex: opt.index, cancel: false }),
      testId: `antigravity-cloud-prompt-opt-${opt.index}`,
    };
  };

  const denyDecision = denyIdx >= 0
    ? toDecision(options[denyIdx], denyIdx, { isDenySlot: true })
    : {
        key: 'cancel',
        label: t('Cancel'),
        variant: 'secondary',
        shortcut: 'esc',
        chordHintHidden: false,
        onClick: () => onRespond?.({ cancel: true }),
        testId: 'antigravity-cloud-prompt-cancel',
      };

  const allowDecisions = options
    .map((opt, idx) => (idx === denyIdx ? null : toDecision(opt, idx)))
    .filter(Boolean);

  const locale = String(getLocale() || '').toLowerCase();
  const tightClass = allowDecisions.length >= 3 || !locale.startsWith('en')
    ? 'epitaxy-approval-tight-lg'
    : options.some((opt, idx) => idx !== denyIdx && (String(opt?.label || '').trim() === 'Allow for this session' || String(opt?.label || '').trim() === 'Always allow'))
      ? 'epitaxy-approval-tight-md'
      : 'epitaxy-approval-tight-sm';

  const armKey = `${sessionId}:${prompt.kind || ''}:${prompt.title || ''}:${prompt.body || ''}:${options.map((o) => o.label).join('|')}`;

  return (
    <div className="acv-prompt-dock" data-testid="antigravity-cloud-prompt-card">
      <section
        data-approval-presentation="card"
        data-approval-card-root=""
        data-approval-kind={prompt.kind || 'approval'}
        role="region"
        aria-label={titleText}
        className={cdsClassNames(APPROVAL_CARD_SHELL, APPROVAL_CARD_OUTLINE, 'bg-surface-2 gap-[16px] w-full')}
      >
        <ApprovalTitle
          titleNamesCard
          leading={<CdsIcon name={prompt.kind === 'trust' ? 'Lock' : 'LockShield'} size="sm" className="mt-0.5 shrink-0 text-secondary" />}
          trailing={onOpenTerminal ? (
            <CdsButton
              size="xs"
              variant="ghost"
              onClick={onOpenTerminal}
              data-testid="antigravity-cloud-prompt-terminal"
            >
              {t('Open terminal')}
            </CdsButton>
          ) : undefined}
        >
          <span data-approval-value="">{titleText}</span>
        </ApprovalTitle>
        {prompt.body && (
          <div className={APPROVAL_CARD_BODY}>
            <ApprovalDetailValue text={prompt.body} />
          </div>
        )}
        <ApprovalActions
          className={cdsClassNames('epitaxy-approval-footer', tightClass)}
          armKey={armKey}
          deny={denyDecision}
          allows={allowDecisions}
          hideHintsAfterFrameFocus
        />
      </section>
    </div>
  );
}

/**
 * Composer stand-in band rendered in place of the composer when a Cloud session has ended.
 * Matches Claude Desktop's `SourceArchivedBanner` (`ChatComposerBand icon={null}` inside `data-composer-stand-in`).
 */
export function CloudSessionEndedBanner({ session, restarting = false, onRestart = null, onStartNew = null }) {
  const action = (
    <>
      {onRestart && (
        <CdsButton
          variant="secondary"
          disabled={restarting}
          onClick={() => onRestart(session?.id, { continueLatest: false })}
          data-testid="antigravity-cloud-restart"
        >
          {restarting ? t('Restarting…') : t('Restart')}
        </CdsButton>
      )}
      {onStartNew && (
        <CdsButton
          variant="secondary"
          disabled={restarting}
          onClick={() => onStartNew()}
          data-testid="antigravity-cloud-start-new"
        >
          {t('Start a new session')}
        </CdsButton>
      )}
    </>
  );
  return (
    <div data-composer-stand-in="" role="note" className={cdsClassNames('w-full', BAND_ENTER_CLASS, 'rounded-composer')}>
      <ChatComposerBand icon={null} action={action}>
        <span aria-atomic="true">
          {Number.isInteger(session?.exitCode) && session.exitCode !== 0
            ? t('This cloud session has ended (code {code}).', { code: session.exitCode })
            : t('This cloud session has ended.')}
        </span>
        {restarting && <span role="status" className="sr-only">{t('Restarting…')}</span>}
      </ChatComposerBand>
    </div>
  );
}

/**
 * Native right-side `TileLayout` PTY terminal pane for live `agy --remote-agent` interaction
 * (`/projects`, `/resume`, `/model`, `/effort`, `/permissions`).
 */
export function CloudTerminalPane({
  sessionId,
  cloudApi,
  title = null,
  pickerHint = null,
  onDismissPickerHint = null,
  error = '',
  onDismissError,
  onOpenExternal,
  onError,
  focusRequest = null,
  headerCenter = null,
  controls = null,
  onBackToChat = null,
}) {
  const paneWindowHeader = usePaneWindowHeaderProps();
  const paneTitle = title || t('Terminal');
  const appearance = useAppearance();
  const codeThemes = useCodeThemes();
  const [themeColors, setThemeColors] = useState(null);
  const [surface, setSurface] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const paneRef = useRef(null);
  const bodyRef = useRef(null);
  const hostRef = useRef(null);
  const termRef = useRef(null);
  const fitRef = useRef(null);
  const pendingFocusRef = useRef(false);

  const themeId = appearance.mode === 'dark' ? codeThemes.dark : codeThemes.light;
  useEffect(() => {
    let live = true;
    setThemeColors(null);
    if (themeId && !themeId.startsWith('claude-')) {
      loadThemeColors(themeId).then((colors) => { if (live) setThemeColors(colors); });
    }
    return () => { live = false; };
  }, [themeId]);

  useLayoutEffect(() => {
    const el = paneRef.current || bodyRef.current;
    if (el && typeof getComputedStyle === 'function') {
      setSurface(getComputedStyle(el).backgroundColor || null);
    }
  }, [appearance.mode]);

  const resolvedTheme = useMemo(
    () => terminalTheme({ themeId, mode: appearance.mode, colors: themeColors, surface }),
    [themeId, appearance.mode, themeColors, surface],
  );
  const resolvedThemeRef = useRef(resolvedTheme);
  resolvedThemeRef.current = resolvedTheme;

  useEffect(() => {
    if (focusRequest === null || focusRequest === undefined || focusRequest === handledCloudFocusRequest) return;
    handledCloudFocusRequest = focusRequest;
    if (termRef.current) {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => termRef.current?.focus());
      else termRef.current.focus();
    } else {
      pendingFocusRef.current = true;
    }
  }, [focusRequest]);

  useEffect(() => {
    const container = hostRef.current;
    if (!sessionId || !container || !cloudApi) return undefined;

    let disposed = false;
    let term = null;
    let fitAddon = null;
    let webglAddon = null;
    let resizeObserver = null;
    let rafId = 0;
    let unsubEvent = null;
    let dataSub = null;
    let disposeCopyEvent = null;

    const syncResize = () => {
      if (disposed || !fitAddon || !term) return;
      try {
        fitAddon.fit();
        if (term.cols > 0 && term.rows > 0) {
          void cloudApi.call('resize', { id: sessionId, cols: term.cols, rows: term.rows }).catch(() => {});
        }
      } catch {}
    };

    (async () => {
      try {
        const mods = await loadXterm();
        if (disposed || !hostRef.current) return;

        term = new mods.Terminal({
          allowProposedApi: true,
          convertEol: false,
          cursorBlink: true,
          scrollback: 10000,
          minimumContrastRatio: MINIMUM_CONTRAST_RATIO,
          fontFamily: terminalFont(appearance.codeFont),
          fontSize: terminalFontSize(appearance.rootFontPx),
          theme: resolvedThemeRef.current,
          ...(isWindowsHost() ? { windowsPty: { backend: 'conpty' } } : {}),
        });

        fitAddon = new mods.FitAddon();
        const unicodeAddon = new mods.Unicode11Addon();
        const linksAddon = new mods.WebLinksAddon((event, uri) => {
          if (terminalLinkBlocked(term, event)) return;
          event.preventDefault?.();
          if (isSafeExternalHttpUrl(uri)) onOpenExternal?.(uri);
        });

        term.loadAddon(fitAddon);
        term.loadAddon(unicodeAddon);
        term.loadAddon(linksAddon);
        term.unicode.activeVersion = '11';

        // Pass ⌘J / ⌃` through to the window terminal toggle handler; never hijack Escape
        // (BubbleTea pickers like /projects and /resume consume Escape). Handle Cmd/Ctrl+Shift+C copy cleanly.
        term.attachCustomKeyEventHandler((event) => {
          if (isTerminalToggle(event)) return false;
          if (routeTerminalKey(event, term, (text) => navigator.clipboard?.writeText(text).catch(() => {}))) {
            return false;
          }
          return true;
        });

        term.open(hostRef.current);
        disposeCopyEvent = installTerminalCopyEvent(term, hostRef.current);
        termRef.current = term;
        fitRef.current = fitAddon;

        const WebglAddon = await loadWebgl();
        if (!disposed && WebglAddon && term) {
          try {
            webglAddon = new WebglAddon();
            webglAddon.onContextLoss?.(() => {
              try { webglAddon?.dispose(); } catch {}
              webglAddon = null;
            });
            term.loadAddon(webglAddon);
          } catch {
            webglAddon = null;
          }
        }

        if (disposed) return;
        try { fitAddon.fit(); } catch {}

        dataSub = term.onData((data) => {
          if (!disposed) cloudApi.write(sessionId, data);
        });

        let attached = false;
        const buffered = [];
        unsubEvent = cloudApi.onEvent((event) => {
          if (disposed || !event || event.id !== sessionId) return;
          if (event.kind === 'output' && typeof event.data === 'string') {
            if (attached) term.write(event.data);
            else buffered.push({ data: event.data, seq: Number.isFinite(event.seq) ? event.seq : null });
          }
        });

        const res = await cloudApi.call('attach', { id: sessionId, cols: term.cols || 120, rows: term.rows || 40 });
        if (disposed) return;
        const attachedSeq = Number.isFinite(res?.seq) ? res.seq : 0;
        if (res?.scrollback) term.write(res.scrollback);
        attached = true;
        for (const chunk of buffered.splice(0)) {
          if (chunk.seq === null || chunk.seq > attachedSeq) {
            term.write(chunk.data);
          }
        }
        if (pendingFocusRef.current) {
          pendingFocusRef.current = false;
          term.focus();
        }

        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(() => {
            if (rafId) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
              rafId = 0;
              syncResize();
            });
          });
          resizeObserver.observe(hostRef.current);
        }
        setLoadError(null);
      } catch (err) {
        if (!disposed) {
          const msg = err?.message || String(err);
          setLoadError(msg);
          onError?.(msg);
        }
      }
    })();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      unsubEvent?.();
      dataSub?.dispose?.();
      disposeCopyEvent?.();
      try { webglAddon?.dispose(); } catch {}
      try { term?.dispose(); } catch {}
      if (termRef.current === term) termRef.current = null;
      if (fitRef.current === fitAddon) fitRef.current = null;
    };
  }, [sessionId, cloudApi]);

  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    term.options.theme = resolvedTheme;
    term.options.fontFamily = terminalFont(appearance.codeFont);
    term.options.fontSize = terminalFontSize(appearance.rootFontPx);
    try { fitRef.current?.fit(); } catch {}
  }, [resolvedTheme, appearance.codeFont, appearance.rootFontPx]);

  return (
    <aside
      ref={paneRef}
      className="source-file-panel detail-panel stp-pane acv-terminal-pane"
      data-pane-kind="terminal"
      data-testid="antigravity-cloud-terminal-pane"
      data-terminal-owner={sessionId ? `cloud:${sessionId}` : undefined}
      aria-label={paneTitle}
    >
      <header className="source-pane-header" data-pane-header="terminal" {...paneWindowHeader}>
        <PaneWindowDragStrip />
        <span className="source-pane-title">{paneTitle}</span>
        {headerCenter}
        {controls}
      </header>
      {pickerHint && (
        <div className="acv-terminal-picker-hint" role="status" data-testid="antigravity-cloud-picker-hint">
          <span className="acv-terminal-picker-hint-text">
            {typeof pickerHint === 'string' && pickerHint.startsWith('/')
              ? t('Interactive {command} picker is open here. Use ↑/↓, Enter, or Esc.', { command: pickerHint })
              : typeof pickerHint === 'string'
                ? pickerHint
                : renderNonBreakingCmd(t('Live agy --remote-agent terminal. Full-screen pickers like /projects and /resume run here.'))}
          </span>
          {onBackToChat && (
            <CdsButton size="xs" variant="secondary" onClick={onBackToChat}>
              {t('Back to Chat')}
            </CdsButton>
          )}
          {onDismissPickerHint && (
            <CdsButton size="xs" variant="ghost" iconOnly icon="X" aria-label={t('Dismiss')} onClick={onDismissPickerHint} />
          )}
        </div>
      )}
      {error && (
        <div className="acv-terminal-error">
          <div className="composer-error"><SourceComposerError message={error} onDismiss={onDismissError} /></div>
        </div>
      )}
      <div
        ref={bodyRef}
        className="acv-body"
        style={resolvedTheme?.background ? { backgroundColor: resolvedTheme.background } : undefined}
        onClick={() => termRef.current?.focus()}
      >
        {loadError && (
          <div className="text-footnote text-danger p-md" role="alert">{t(loadError)}</div>
        )}
        <div ref={hostRef} className="acv-xterm-mount" data-ccd-terminal="" />
      </div>
    </aside>
  );
}

export function SourceAntigravityCloudComposer({
  session,
  snapshot = null,
  usage = null,
  planUsage = null,
  models = [],
  fallbackModel = null,
  fallbackEffort = '',
  draft = '',
  setDraft,
  textarea,
  sending = false,
  stopping = false,
  isPanelActive = true,
  escapeClaimed = false,
  menuKind = null,
  windowDensity, // eslint-disable-line no-unused-vars -- legacy prop kept optional while main.jsx owns outer CdsRoot
  cdsFont, // eslint-disable-line no-unused-vars -- legacy prop kept optional while main.jsx owns outer CdsRoot
  cdsCoreFont,
  codePaneExperimental,
  onOpenMenu,
  onCloseMenu,
  onSendPrompt,
  onInterrupt,
  onSwitchTerminal, // eslint-disable-line no-unused-vars -- kept optional for caller compatibility
}) {
  if (!session) return null;
  const cloudResponding = session.status === 'running' && (snapshot?.responding ?? session.responding ?? false);
  const cloudAgentState = snapshot?.agentState ?? session.agentState ?? 'initializing';
  const cloudHasTurn = (snapshot?.items?.length ?? 0) > 0;
  // Only show Stop interrupt button for active turns, never during initial connection boot or while blocked on approval.
  const cloudRunning =
    cloudResponding &&
    !snapshot?.pendingPrompt &&
    (cloudHasTurn || ['working', 'tool_use', 'reviewing'].includes(cloudAgentState));
  const resolvedCloudModel = resolveCloudComposerModel(session.model, models, fallbackModel, fallbackEffort);
  const cloudModel = resolvedCloudModel.model;
  const cloudEffort = resolvedCloudModel.effort;
  const cloudAddMenu = menuKind === 'add' ? (
    <ChatAddMenuItems
      entries={[
        {
          type: 'button',
          icon: 'Folder',
          label: t('Add folder'),
          disabled: true,
          disabledReason: t('Only available in local sessions'),
        },
        {
          type: 'submenu',
          icon: 'SlashShortcutCommand',
          label: t('Slash commands'),
          items: [
            {
              type: 'button',
              icon: 'Folder',
              label: `/projects — ${t('Projects & repositories')}`,
              onAction: () => { onCloseMenu?.(); onSendPrompt?.(session.id, '/projects', { clearDraft: false }); },
            },
            {
              type: 'button',
              icon: 'History',
              label: `/resume — ${t('Resume conversation')}`,
              onAction: () => { onCloseMenu?.(); onSendPrompt?.(session.id, '/resume', { clearDraft: false }); },
            },
            {
              type: 'button',
              icon: 'Lightning',
              label: `/model — ${t('Switch model')}`,
              onAction: () => { onCloseMenu?.(); onSendPrompt?.(session.id, '/model', { clearDraft: false }); },
            },
            {
              type: 'button',
              icon: 'Sliders',
              label: `/effort — ${t('Reasoning effort')}`,
              onAction: () => { onCloseMenu?.(); onSendPrompt?.(session.id, '/effort', { clearDraft: false }); },
            },
            {
              type: 'button',
              icon: 'LockShield',
              label: `/permissions — ${t('Permissions')}`,
              onAction: () => { onCloseMenu?.(); onSendPrompt?.(session.id, '/permissions', { clearDraft: false }); },
            },
          ],
        },
      ]}
    />
  ) : null;
  return (
    <CdsCoreRoot font={cdsCoreFont} platform="desktop" experimental={codePaneExperimental} className="contents">
      <SourceComposer
        showContext={false}
        showPet={false}
        commandContext={null}
        placeholder={t('Message Antigravity Cloud…')}
        compactPlaceholder={t('Message Cloud…')}
        draft={draft}
        setDraft={setDraft}
        textarea={textarea}
        attachments={[]}
        mentions={[]}
        historyResetKey={`cloud:${session.id}`}
        getHumanPrompts={() => (snapshot?.items ?? [])
          .filter((item) => item?.type === 'userMessage')
          .map((item) => (Array.isArray(item.content) ? item.content.filter((p) => p?.type === 'text').map((p) => p.text || '').join('\n').trim() : ''))
          .filter(Boolean)}
        onSubmit={() => {
          const text = draft.trim();
          if (!text || !session) return;
          return onSendPrompt?.(session.id, text, { clearDraft: true });
        }}
        onStop={() => { if (session) onInterrupt?.(session.id); }}
        running={cloudRunning}
        sending={sending}
        stopping={stopping}
        editable={session.status === 'running'}
        canSubmit={session.status === 'running'}
        isPanelActive={isPanelActive}
        escapeClaimed={escapeClaimed || !!snapshot?.pendingPrompt}
        menuKind={menuKind}
        codeAddMenu={cloudAddMenu}
        rowFacts={<CloudComposerRowFacts session={session} snapshot={snapshot} />}
        environmentName={session.environmentName}
        environmentKind="cloud"
        environmentMenu={false}
        model={cloudModel}
        effort={cloudEffort}
        permission="default"
        permissionChipLabel={t('Permissions')}
        onMenu={(kind, anchor, data, entry) => {
          if (!session) return;
          if (kind === 'usage' || kind === 'add') onOpenMenu?.(kind, anchor, data, entry);
          else if (kind === 'model') onSendPrompt?.(session.id, '/model', { clearDraft: false });
          else if (kind === 'effort') onSendPrompt?.(session.id, '/effort', { clearDraft: false });
          else if (kind === 'permission') onSendPrompt?.(session.id, '/permissions', { clearDraft: false });
        }}
        usage={usage}
        usageFresh={!usage}
        planUsage={planUsage}
        mode="code"
      />
    </CdsCoreRoot>
  );
}

function SourceAntigravityCloudViewInner({
  session,
  snapshot = null,
  transcriptView = 'thinking',
  composer = null,
  findBar = undefined,
  findBarRef = null,
  transcriptRef = null,
  isPanelActive = true,
  escapeBlocked = false,
  restarting = false,
  stopping = false,
  error = '',
  onDismissError,
  onFocusComposer,
  onAttachText,
  onOpenFilePath,
  codeBlockActions = null,
  onRespondPrompt,
  onOpenTerminal,
  onRestart,
  onStartNew,
  onOpenExternal,
}) {
  const sessionId = session?.id ?? null;
  const items = Array.isArray(snapshot?.items) ? snapshot.items : [];
  const isRunning = session?.status === 'running';
  const isWorking = isRunning && (snapshot?.responding ?? session?.responding ?? false);
  const pendingPrompt = isRunning ? (snapshot?.pendingPrompt ?? null) : null;
  const outputTokens = snapshot?.telemetry?.context_window?.total_output_tokens ?? session?.contextWindow?.total_output_tokens ?? 0;
  const activeTurnId = isWorking ? (snapshot?.activeTurnId || (sessionId ? `${sessionId}:boot` : 'cloud:boot')) : null;
  const streamingItemId = snapshot?.streamingItemId ?? null;
  const itemPhases = useMemo(
    () => (streamingItemId ? { [streamingItemId]: 'streaming' } : EMPTY_ITEM_PHASES),
    [streamingItemId],
  );
  const turnClockRef = useRef({ key: null, startedAt: null });
  if (isWorking && activeTurnId) {
    const key = `${sessionId ?? ''}:${session?.startedAt ?? ''}:${activeTurnId}`;
    const snapStartedAt = snapshot?.turnTimes?.[activeTurnId]?.startedAt;
    if (Number.isFinite(snapStartedAt) && snapStartedAt > 0) {
      const snapSec = snapStartedAt > 1e11 ? Math.floor(snapStartedAt / 1000) : Math.floor(snapStartedAt);
      turnClockRef.current = { key, startedAt: snapSec };
    } else if (turnClockRef.current.key !== key) {
      // elapsedTurnSeconds / subscribeTurnClock expect Unix SECONDS, whereas startedAt / createdAt / Date.now() are milliseconds.
      const sessionStartMs = Number.isFinite(session?.startedAt) ? session.startedAt : session?.createdAt;
      const bootAtMs = items.length === 0 && Number.isFinite(sessionStartMs) ? sessionStartMs : Date.now();
      const bootAtSec = bootAtMs > 1e11 ? Math.floor(bootAtMs / 1000) : Math.floor(bootAtMs);
      turnClockRef.current = { key, startedAt: bootAtSec };
    }
  } else if (turnClockRef.current.key !== null) {
    turnClockRef.current = { key: null, startedAt: null };
  }
  const turnStartedAt = turnClockRef.current.startedAt;
  const turnStats = useMemo(
    () => (activeTurnId && turnStartedAt != null
      ? { turnId: activeTurnId, startedAt: turnStartedAt, outputTokens }
      : null),
    [activeTurnId, turnStartedAt, outputTokens],
  );

  // Refocus the chat composer only on actual cloud session switches
  // (never on ordinary App re-renders, and never while a menu/popover/dialog is open).
  const onFocusComposerRef = useRef(onFocusComposer);
  onFocusComposerRef.current = onFocusComposer;
  const prevSessionIdRef = useRef(sessionId);
  useEffect(() => {
    const prevSession = prevSessionIdRef.current;
    prevSessionIdRef.current = sessionId;
    const switchedSession = !!sessionId && prevSession !== sessionId;
    if (switchedSession && isPanelActive && !escapeBlocked) {
      const id = typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame(() => onFocusComposerRef.current?.())
        : 0;
      if (!id) onFocusComposerRef.current?.();
      return () => { if (id && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id); };
    }
    return undefined;
  }, [sessionId, isPanelActive, escapeBlocked]);

  const handleRespondPrompt = useCallback((opts) => {
    if (!sessionId) return;
    onRespondPrompt?.(sessionId, opts);
    onFocusComposer?.();
  }, [sessionId, onRespondPrompt, onFocusComposer]);

  const [dismissedNotice, setDismissedNotice] = useState('');
  const rawInputNotice = typeof snapshot?.inputNotice === 'string' ? snapshot.inputNotice.trim() : '';
  useEffect(() => {
    if (!rawInputNotice) setDismissedNotice('');
  }, [rawInputNotice, sessionId]);
  const shownInputNotice = rawInputNotice && rawInputNotice !== dismissedNotice ? localizeCloudInputNotice(rawInputNotice) : '';
  const displayedError = error || shownInputNotice;
  const handleDismissDisplayedError = useCallback(() => {
    if (error) onDismissError?.();
    if (rawInputNotice) setDismissedNotice(rawInputNotice);
  }, [error, rawInputNotice, onDismissError]);

  const localTranscriptRef = useRef(null);
  const effectiveTranscriptRef = transcriptRef ?? localTranscriptRef;

  // Scoped keyboard shortcuts while an interactive approval/trust card is visible.
  useEffect(() => {
    if (!pendingPrompt || !isPanelActive || escapeBlocked || typeof window === 'undefined') {
      return undefined;
    }
    const onKeyDown = (event) => {
      const action = resolvePendingPromptKeyAction(event, document.activeElement, pendingPrompt);
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      handleRespondPrompt(action);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [pendingPrompt, isPanelActive, escapeBlocked, handleRespondPrompt]);

  const chapterState = useChapterStoreState();
  const chapterListRef = useRef(null);
  const chapterSession = sessionChapterState(chapterState, sessionId);
  const chapterList = sessionId
    ? reuseChapters(
        chapterListRef.current?.id === sessionId ? chapterListRef.current.list : null,
        sessionChapters(items, chapterSession, { sessionStartTitle: t('Session start') }),
      )
    : null;
  chapterListRef.current = sessionId ? { id: sessionId, list: chapterList } : null;
  const toggleChapterPin = useCallback((anchorId, seed) => {
    if (!sessionId || !anchorId) return;
    if (chapterSession.userChapters.some((chapter) => chapter.afterId === anchorId)) chapterStore().unpinAt(sessionId, anchorId);
    else chapterStore().addUserChapter(sessionId, anchorId, seedChapterTitle(seed));
  }, [sessionId, chapterSession.userChapters]);

  const messageActions = useMemo(() => ({
    onOpenLink: (url) => { if (isSafeExternalHttpUrl(url)) onOpenExternal?.(url); },
    resolveMessage: (id) => resolveCloudMessageText(items, id),
    ...(onAttachText ? { onAttachText } : {}),
    resolvePin: (itemId) => {
      const row = sessionId ? items.find((entry) => entry.id === itemId) : null;
      if (row?.type !== 'agentMessage' && row?.type !== 'plan') return null;
      return { pinned: chapterSession.userChapters.some((chapter) => chapter.afterId === itemId) };
    },
    onTogglePin: sessionId ? (itemId, text) => toggleChapterPin(itemId, text) : null,
  }), [items, onOpenExternal, onAttachText, sessionId, chapterSession.userChapters, toggleChapterPin]);

  const transcriptHost = useMemo(() => ({
    cwd: null,
    transcriptView,
    openFilePath: onOpenFilePath ? (path, range) => onOpenFilePath(path, range) : null,
    openDiff: null,
    actions: {
      rewindServed: false,
      pins: true,
      ...(onAttachText ? { onAttachAsContext: onAttachText } : {}),
    },
  }), [transcriptView, onOpenFilePath, onAttachText]);

  const turnScope = useMemo(
    () => ({ turnId: activeTurnId, turnStats, items, itemPhases }),
    [activeTurnId, turnStats, items, itemPhases],
  );

  if (!session) return null;

  const localizedEnvName = localizeCloudEnvName(session.environmentName);
  const primaryRepoSlug = session.repos?.[0]?.key ?? null;
  const resolvedFindBar = findBar !== undefined
    ? findBar
    : findBarRef
      ? (
        <SourceFindBar
          ref={findBarRef}
          shortcuts={isPanelActive}
          sessionKey={`cloud:${session.id}`}
          getScope={() => {
            const isOpen = typeof document !== 'undefined' && !!document.querySelector('[role="search"][data-find-provider-scope]');
            if (isOpen) effectiveTranscriptRef.current?.holdAllRows?.();
            else effectiveTranscriptRef.current?.releaseRows?.();
            return effectiveTranscriptRef.current?.getContent?.();
          }}
          scroll={{ reveal: (rect) => effectiveTranscriptRef.current?.reveal?.(rect) ?? false }}
        />
      )
      : null;

  return (
    <div
      className="acv-root"
      data-testid="antigravity-cloud-view"
      data-cloud-status={session.status}
    >
      <div className="acv-chat-shell" data-testid="antigravity-cloud-chat-pane">
        {resolvedFindBar}
        <SessionRailChatBody>
          <div className="acv-transcript-wrap">
            <SourceTranscript
              key={session.id}
              ref={effectiveTranscriptRef}
              findBarRef={findBarRef}
              sessionKey={`cloud:${session.id}`}
              ready={true}
              pendingInput={!!pendingPrompt}
              messageActions={messageActions}
              responding={isWorking}
              landsFocus={true}
              statusRows={true}
              officialScroller={officialFeedScrollerOn()}
              turnScope={turnScope}
              onFeedEscape={onFocusComposer}
              chapters={chapterList}
              chapterSessionId={session.id}
            >
              {items.length > 0 ? (
                <CodeBlockActionsContext.Provider value={codeBlockActions}>
                  <SourceForgeRepoContext.Provider value={primaryRepoSlug}>
                    <CodeTranscriptBoundary
                      sessionId={session.id}
                      fallback={() => (
                        <div className="acv-error-fallback" role="alert" data-testid="antigravity-cloud-transcript-fallback">
                          <div className="acv-empty-title">{t('Could not render chat transcript.')}</div>
                          {onOpenTerminal && (
                            <CdsButton size="sm" variant="secondary" onClick={() => onOpenTerminal()}>
                              {t('Open terminal')}
                            </CdsButton>
                          )}
                        </div>
                      )}
                    >
                      <SourceCodeTranscript
                        sessionId={session.id}
                        items={items}
                        responding={isWorking}
                        activeTurnId={activeTurnId}
                        streamingItemId={streamingItemId}
                        turnErrors={snapshot?.turnErrors ?? null}
                        turnTimes={snapshot?.turnTimes ?? null}
                        isPanelActive={isPanelActive}
                        ownedSession={true}
                        host={transcriptHost}
                      />
                    </CodeTranscriptBoundary>
                  </SourceForgeRepoContext.Provider>
                </CodeBlockActionsContext.Provider>
              ) : !isRunning ? (
                <div className="acv-empty-state is-exited" data-testid="antigravity-cloud-empty-exited">
                  <div className="acv-empty-icon" aria-hidden="true">
                    <CdsIcon name="Cloud" size="md" />
                  </div>
                  <div className="acv-empty-title">{t('Cloud session exited')}</div>
                  <div className="acv-empty-subtitle">
                    {t('Restart this session or start a new cloud session below.')}
                  </div>
                </div>
              ) : !isWorking && !pendingPrompt ? (
                <div className="acv-empty-state" data-testid="antigravity-cloud-empty">
                  <div className="acv-empty-icon" aria-hidden="true">
                    <CdsIcon name="Cloud" size="md" />
                  </div>
                  <div className="acv-empty-title">{localizedEnvName}</div>
                  <div className="acv-empty-subtitle">
                    {t('Connected to Google’s cloud machine. Send a message below, or open Terminal for /projects and /resume.')}
                  </div>
                </div>
              ) : null}
              <CodeTranscriptBoundary sessionId={`${session.id}:status`} fallback={() => null}>
                <SourceTranscriptStatus
                  sessionKey={`cloud:${session.id}`}
                  ready={true}
                  turnId={activeTurnId}
                  turnStats={turnStats}
                  items={items}
                  itemPhases={itemPhases}
                  connected={isRunning}
                  running={isWorking}
                  stopping={stopping}
                  sending={false}
                  waiting={!!pendingPrompt}
                  approvalVisible={!!pendingPrompt}
                />
              </CodeTranscriptBoundary>
            </SourceTranscript>
          </div>
        </SessionRailChatBody>

        <div className="code-dock-column flex min-w-0 shrink-0 flex-col acv-chat-dock" data-toast-safe-region="near-bottom">
          {displayedError && (
            <div className="composer-error">
              <SourceComposerError message={displayedError} onDismiss={handleDismissDisplayedError} />
            </div>
          )}
          {pendingPrompt && (
            <CloudPendingPromptCard
              sessionId={session.id}
              prompt={pendingPrompt}
              onRespond={handleRespondPrompt}
              onOpenTerminal={onOpenTerminal}
            />
          )}
          {isRunning ? (
            composer ? <div className="acv-composer-slot">{composer}</div> : null
          ) : (
            <div className="composer-zone sc-zone" data-epitaxy-chat-column="" data-testid="antigravity-cloud-exited-bar">
              <CloudSessionEndedBanner
                session={session}
                restarting={restarting}
                onRestart={onRestart}
                onStartNew={onStartNew}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Lean Antigravity Cloud (`agy --remote-agent`) session body mounted beneath Claude Desktop's
 * unified `SourceTitlebar` and beside `SessionRailColumn` / native `TileLayout` Terminal tile.
 * Owns its own `SourceSessionErrorBoundary` so `main.jsx` retains a single boundary element.
 */
export function SourceAntigravityCloudView(props) {
  if (!props?.session) return null;
  const boundaryId = props.session.id ? `cloud:${props.session.id}` : 'cloud';
  return (
    <SourceSessionErrorBoundary sessionId={boundaryId} mountKey={boundaryId} pane={props.pane}>
      <SourceAntigravityCloudViewInner {...props} />
    </SourceSessionErrorBoundary>
  );
}
