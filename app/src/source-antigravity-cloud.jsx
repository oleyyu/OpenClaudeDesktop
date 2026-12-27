import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  CdsButton,
  CdsCheckboxIndicator,
  CdsIcon,
  CdsRoot as CdsCoreRoot,
  CdsShortcut,
  CdsTextArea,
  CdsTextInput,
  CdsTextLink,
  CdsTooltip,
  cdsCheckboxTopAlignClass,
  cdsClassNames,
} from './cds-core.mjs';
import { ApprovalActions } from './generated/cowork-approval-v4/index.mjs';
import { QuestionCardHeader as ApprovalTitle } from './generated/question-card-v4/card-header.mjs';
import {
  QuestionOptionButton,
  QuestionRadioMark,
  endsAnswerSelection,
  preventAnswerMouseDown,
  stopAnswerClick,
} from './generated/question-card-v4/answer-option.mjs';
import { selectedRowClass } from './generated/question-card-v4/option-row.mjs';
import { bidiPlaintext } from './generated/question-card-v4/bidi.mjs';
import { LO as escapeBidi } from './generated/approval-titles/shared-9-CM21XrJw.mjs';
import { useApprovalCardLanding } from './generated/approval-landing-v4/card-landing.mjs';
import { revealClickGuard, useRevealSettled } from './generated/approval-landing-v4/reveal-guard.mjs';
import {
  APPROVAL_CARD_BODY,
  APPROVAL_CARD_OUTLINE,
  APPROVAL_CARD_SHELL,
  ApprovalAdaptiveLabel,
  ApprovalDetailValue,
  ApprovalExactLines,
  ApprovalNotice,
  BusyAnnouncement,
  CARD_FOCUS_OUTLINE,
  approvalShortLabel,
  currentlyVisible,
  useHotkeyArming,
} from './source-approval-card.jsx';
import { approvalActionIndex, detailsOverflow, scrollRegionProps } from './approval-card-model.mjs';
import { CardComposerContext, useCardHotkeys } from './use-card-hotkeys.js';
import { CARD_HOTKEY_EDITORS, CARD_HOTKEY_OWNERS, sameApprovalPane } from './card-hotkeys-model.mjs';
import { isComposingEvent } from './composer-keys-model.mjs';
import { composerRowControlClass } from './generated/code-composer-v4/composer-tokens.mjs';
import { ChatComposerBand } from './generated/composer-notices-v4/index.mjs';
import { BAND_ENTER_CLASS } from './generated/session-rail-changes/band-enter.mjs';
import { PaneWindowDragStrip, usePaneWindowHeaderProps } from './pane-window-header.jsx';
import { SessionRailChatBody } from './source-session-rail.jsx';
import { SourceSessionErrorBoundary } from './source-session-error-boundary.jsx';
import { SourceEmptyState } from './source-transcript-states.jsx';
import { PanePlaceholder as EmptyState } from './source-pane-placeholder-v6.jsx';
import { SourceQueuedMessages } from './source-queued-messages.jsx';
import { SourceInlineUsageBand } from './source-session-notices.jsx';
import { SourceSessionBands, useSessionBandsScopeStore } from './source-sleep-notice.jsx';
import { useSourceToasts } from './source-toast.jsx';
import { useReducedMotion } from './use-reduced-motion.js';
import { useCodeThemes } from './code-theme-store.mjs';
import { hostGrowthBookFlag } from './host-growthbook.mjs';
import {
  KEY_SEQUENCES,
  MINIMUM_CONTRAST_RATIO,
  isTerminalToggle,
  terminalFont,
  terminalFontSize,
  terminalKeyAction,
  terminalLinkBlocked,
  terminalTheme,
} from './terminal-pane-model.mjs';
import { installTerminalCopyEvent, routeTerminalKey } from './terminal-event-routing.mjs';
import { SourceTerminalFind } from './source-terminal-find.jsx';
import { TerminalSelectionAction } from './source-terminal-selection.jsx';
import { observeTerminalSelection } from './terminal-selection-controller.mjs';
import { installTerminalCopyOnSelect, terminalSelectionText } from './terminal-copy-selection.mjs';
import { terminalViewMenu, terminalViewOptions, terminalViewSettings } from './terminal-view-settings.mjs';
import { consumeTerminalFocusRequest } from './source-terminal-pane.jsx';
import { installTerminalColorPolicy } from './generated/code-current/terminal-colors.mjs';
import { TerminalIdleCursor } from './generated/code-current/terminal-idle-cursor.mjs';
import { terminalAttachmentText } from './generated/code-current/terminal-selection.mjs';
import { attachVisibleTerminalOutput } from './generated/code-current/terminal-output.mjs';
import { terminalOwnsContextMenu } from './generated/code-current/terminal-mouse.mjs';
import { RowContextMenu } from './generated/session-rail-changes/row-context-menu.mjs';
import { commandShortcut } from './generated/session-rail-changes/command-shortcut.mjs';
import { CdsContextMenu } from './generated/view-tabs/index.js';
import {
  ANTIGRAVITY_CLOUD_DEFAULT_LABEL,
  normalizeCloudLiveStatusKey,
  resolveCloudComposerModel,
} from '../electron/antigravity-cloud-model.mjs';
import { cloudAddMenuEntries, cloudSlashCommandItems } from './source-composer-add-menu.jsx';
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
import { SourceComposerError, rendererTurnErrors } from './source-turn-error.jsx';
import { getLocale, t } from '../electron/i18n/index.mjs';
import './source-antigravity-cloud.css';

const EMPTY_ITEM_PHASES = Object.freeze({});

// Local copies of official approval prose classes (unexported inside source-approval-card.jsx).
const BODY_CLAMPED = 'text-body text-secondary select-text break-words max-h-[calc(3*var(--cds-leading-body))] overflow-y-auto [unicode-bidi:plaintext]';
const BODY_WHOLE = 'text-body text-secondary select-text break-words [unicode-bidi:plaintext]';

function isSafeExternalHttpUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.username === '' && parsed.password === '';
  } catch {
    return false;
  }
}

/**
 * Strict OAuth / sign-in URL sanitizer for `CloudPendingPromptCard` (R50):
 * trims trailing sentence punctuation, parses via `new URL`, rejects userinfo credentials,
 * and requires `https:` (or loopback `http://localhost` / `http://127.0.0.1` / `http://[::1]` only).
 */
export function sanitizeSafeAuthUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  let candidate = raw.trim().replace(/[.,;:!?'"`>]+$/, '');
  while (candidate.endsWith(')') && (candidate.split('(').length - 1) < (candidate.split(')').length - 1)) {
    candidate = candidate.slice(0, -1);
  }
  while (candidate.endsWith(']') && (candidate.split('[').length - 1) < (candidate.split(']').length - 1)) {
    candidate = candidate.slice(0, -1);
  }
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.username !== '' || parsed.password !== '') return null;
    if (parsed.protocol === 'https:') return parsed.href;
    if (
      parsed.protocol === 'http:'
      && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]')
    ) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

const xtermModules = { promise: null };
function loadXterm() {
  if (!xtermModules.promise) {
    xtermModules.promise = Promise.all([
      import('@xterm/xterm'),
      import('@xterm/addon-fit'),
      import('@xterm/addon-search'),
      import('@xterm/addon-unicode11'),
      import('@xterm/addon-web-links'),
      import('@xterm/xterm/css/xterm.css'),
    ]).then(([xterm, fit, search, unicode, links]) => {
      try {
        xterm.Terminal.strings.promptLabel = t('Terminal input');
        xterm.Terminal.strings.tooMuchOutput = t('Too much output to announce, navigate to rows manually to read');
      } catch { /* xterm version without localizable strings */ }
      return {
        Terminal: xterm.Terminal,
        FitAddon: fit.FitAddon,
        SearchAddon: search.SearchAddon,
        Unicode11Addon: unicode.Unicode11Addon,
        WebLinksAddon: links.WebLinksAddon,
      };
    });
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

function clipboardChord(key) {
  const platform = typeof navigator === 'undefined' ? '' : (navigator.platform ?? '');
  return /Mac|Win/.test(platform) ? `cmd+${key}` : `ctrl+shift+${key}`;
}

function isMacPlatform() {
  return typeof navigator !== 'undefined' && /Mac/.test(navigator.platform ?? '');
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

/**
 * Strip leading numeric option indices (`1. `, `2) `, etc.) emitted by CLI prompts so
 * classification and localization match cleanly (F067, F073).
 */
export function stripOptionNumberPrefix(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^\d+[.)]\s+/, '').trim();
}

const KNOWN_PROMPT_LABELS = new Set([
  // Titles
  'Trust workspace',
  'Trust this workspace',
  'Trust this folder',
  'Do you trust the contents of this project?',
  'Approval required',
  'Input required',
  'Sign in required',
  'Run this command?',
  'Allow calling this tool?',
  'Allow access to this URL?',
  'Allow access to this file?',
  'Allow creation of this file?',
  'Accept this file edit?',
  'Allow administrator elevation?',
  'Allow sandbox bypass for command execution?',
  'Do you want to proceed?',
  'Allow bash command?',
  'Allow shell command?',
  // Option labels
  'Allow',
  'Allow once',
  'Allow for this session',
  'Allow for this turn',
  'Always allow',
  'Always deny',
  'Allow edits',
  'Yes',
  'No',
  'Cancel',
  'Skip',
  'Deny',
  'Reject',
  'Approve',
  'Confirm',
  'Submit',
  'Other',
  'Write-in…',
  'Don’t allow',
  'Yes, trust this workspace',
  'Yes, I trust this folder',
  'No, exit',
  'Yes, allow once',
  'Yes, allow access',
  'Yes, allow creation',
  'Yes, allow tool call',
  'Yes, allow for this conversation',
  'Yes, allow for this task',
  'Yes, accept this change',
  'Yes, grant permission',
  'Yes, elevate',
  'Yes, proceed',
  'Yes, approve',
  'No, deny',
  'No, deny access',
  'No, deny creation',
  'No, deny permission',
  'No, deny tool call',
  'No, reject this change',
  'No, cancel',
  'No, decline',
  // Body / auth prose
  'Accessing workspace:',
  'Then paste the authorization code from the page:',
  'Sign in with SSO',
]);

export function localizePromptText(raw) {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (!clean) return '';
  const curly = clean.replace(/'/g, '’');
  if (KNOWN_PROMPT_LABELS.has(curly)) return t(curly);
  if (KNOWN_PROMPT_LABELS.has(clean)) return t(clean);

  const writeInMatch = /^Write-in(?:\.{3}|…)$/i.exec(clean);
  if (writeInMatch) return t('Write-in…');

  const questionsMatch = /^The agent has (\d+) questions\.?$/i.exec(clean);
  if (questionsMatch) {
    return t('The agent has {count} questions.', { count: Number.parseInt(questionsMatch[1], 10) });
  }

  const tellMatch = /^No,\s*(?:and\s+)?tell\s+(.+?)\s+what to do differently$/i.exec(clean);
  if (tellMatch) {
    return t('Tell {agent} what to do differently', { agent: tellMatch[1].trim() });
  }

  const alwaysAllowPersist = /^Yes,\s*(?:and\s+)?always allow\s+(.+?)\s*\(Persist to ([^)]+)\)$/i.exec(clean);
  if (alwaysAllowPersist) {
    return t('Always allow {scope} (Persist to {target})', {
      scope: alwaysAllowPersist[1].trim(),
      target: alwaysAllowPersist[2].trim(),
    });
  }
  const alwaysAllowPlain = /^Yes,\s*(?:and\s+)?always allow\s+(.+)$/i.exec(clean);
  if (alwaysAllowPlain) {
    return t('Always allow {scope}', { scope: alwaysAllowPlain[1].trim() });
  }

  const alwaysDenyPersist = /^No,\s*(?:and\s+)?always deny\s+(.+?)\s*\(Persist to ([^)]+)\)$/i.exec(clean);
  if (alwaysDenyPersist) {
    return t('Always deny {scope} (Persist to {target})', {
      scope: alwaysDenyPersist[1].trim(),
      target: alwaysDenyPersist[2].trim(),
    });
  }
  const alwaysDenyPlain = /^No,\s*(?:and\s+)?always deny\s+(.+)$/i.exec(clean);
  if (alwaysDenyPlain) {
    return t('Always deny {scope}', { scope: alwaysDenyPlain[1].trim() });
  }

  const reasonMatch = /^Reason:\s*(.+)$/i.exec(clean);
  if (reasonMatch) {
    return t('Reason: {reason}', { reason: localizePromptText(reasonMatch[1].trim()) });
  }

  const warningMatch = /^(?:⚠\s*|Warning:\s*)(.+)$/i.exec(clean);
  if (warningMatch) {
    const inner = localizePromptText(warningMatch[1].trim());
    if (/^Warning:/i.test(clean)) {
      const prefix = t('Warning');
      return prefix && prefix !== 'Warning' ? `${prefix}: ${inner}` : `Warning: ${inner}`;
    }
    return `⚠ ${inner}`;
  }

  const accessingMatch = /^Accessing workspace:\s*(.*)$/i.exec(clean);
  if (accessingMatch) {
    const rest = accessingMatch[1].trim();
    return rest ? t('Accessing workspace: {path}', { path: rest }) : t('Accessing workspace:');
  }

  return clean;
}

/**
 * Localize Antigravity Cloud CLI / service error templates cleanly (R53), including parameterized
 * Windows `node-pty` and unknown-command messages.
 */
export function localizeCloudErrorText(raw) {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (!clean) return '';
  const winPtyMatch = /^Interactive cloud terminal requires node-pty on Windows \((.+)\)\.?$/i.exec(clean);
  if (winPtyMatch) {
    return t('Interactive cloud terminal requires node-pty on Windows ({error}).', { error: winPtyMatch[1].trim() });
  }
  const unknownCmdMatch = /^Unknown command:\s*(.+)$/i.exec(clean);
  if (unknownCmdMatch) {
    return t('Unknown command: {command}', { command: unknownCmdMatch[1].trim() });
  }
  return t(clean);
}

export function localizePromptBody(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  return raw
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      return localizePromptText(trimmed);
    })
    .join('\n')
    .trim();
}

const DENY_PREFIX_RE = /^(?:no\b|deny\b|reject\b|decline\b|cancel\b|skip\b|don['’]t allow\b)/i;
const DENY_FEEDBACK_RE = /^no,?\s*(?:and\s+)?tell\b.+what to do differently$/i;
const DENY_PERSISTENT_RE = /^no,?\s*(?:and\s+)?always\s+deny\b/i;
const ALLOW_PERSISTENT_RE = /^(?:yes,?\s*(?:and\s+)?)?always\s+allow\b|\(persist to\b/i;
const ALLOW_SESSION_RE = /\b(?:for this (?:session|conversation|task|turn)|all tasks)\b/i;
const ALLOW_PREFIX_RE = /^(?:yes\b|allow\b|accept\b|approve\b|confirm\b|grant\b|trust\b|elevate\b|proceed\b)/i;
const WRITE_IN_RE = /^(?:write[- ]?in(?:\.{3}|…)?|other(?:\.{3}|…)?|type something(?:\.{3}|…)?)$/i;
const QUESTION_TERMINAL_DISMISS_RE = /^(?:cancel|skip|back|dismiss)$/i;
const SUBMIT_ROW_RE = /^submit$/i;
const SUBMIT_ALT_RE = /^(?:done|confirm(?:\s+selections?)?|finish)$/i;

/**
 * Classify a Cloud CLI prompt option cleanly into role + adaptive label + tooltip (F067, F070, F072, F073, F095, R20).
 */
export function classifyCloudPromptOption(opt, idx = -1, prompt = null) {
  const rawLabel = typeof opt?.label === 'string' ? opt.label : '';
  const stripped = stripOptionNumberPrefix(rawLabel);
  const localizedFull = localizePromptText(stripped);

  const isSubmitRow = Boolean(
    prompt?.multiSelect === true && (
      opt?.isSubmitRow === true
      || opt?.isSubmit === true
      || (idx >= 0 && prompt?.submitOptionIndex === idx)
      || SUBMIT_ROW_RE.test(stripped)
      || (typeof opt?.checked !== 'boolean' && SUBMIT_ALT_RE.test(stripped))
    ),
  );
  const isQuestionDismiss = Boolean(
    prompt?.kind === 'question'
    && !isSubmitRow
    && typeof opt?.checked !== 'boolean'
    && QUESTION_TERMINAL_DISMISS_RE.test(stripped),
  );
  const isWriteIn = !isSubmitRow && ((idx >= 0 && prompt?.writeInOptionIndex === idx) || WRITE_IN_RE.test(stripped));
  const isDenyFeedback = !isSubmitRow && ((idx >= 0 && prompt?.feedbackOptionIndex === idx) || DENY_FEEDBACK_RE.test(stripped));
  const isDenyPersistent = !isSubmitRow && ((idx >= 0 && prompt?.alwaysDenyOptionIndex === idx) || DENY_PERSISTENT_RE.test(stripped));
  const isDeny = !isSubmitRow && (
    isDenyFeedback
    || isDenyPersistent
    || (idx >= 0 && prompt?.denyOptionIndex === idx)
    || DENY_PREFIX_RE.test(stripped)
  );
  const isAllowPersistent = !isSubmitRow && !isDeny && !isWriteIn && ALLOW_PERSISTENT_RE.test(stripped);
  const isAllowSession = !isSubmitRow && !isDeny && !isWriteIn && !isAllowPersistent && ALLOW_SESSION_RE.test(stripped);
  const isAllow = !isSubmitRow && !isDeny && !isWriteIn && (isAllowPersistent || isAllowSession || ALLOW_PREFIX_RE.test(stripped));

  let role = 'choice';
  if (isSubmitRow) role = 'submit';
  else if (isWriteIn) role = 'write-in';
  else if (isDenyFeedback) role = 'deny-feedback';
  else if (isDenyPersistent) role = 'deny-persistent';
  else if (isDeny) role = 'deny';
  else if (isAllowPersistent) role = 'allow-persistent';
  else if (isAllowSession) role = 'allow-session';
  else if (isAllow) role = 'allow';

  let label = localizedFull || stripped || rawLabel;
  let shortLabel = approvalShortLabel({ label });
  let tooltip;
  const persistent = isAllowPersistent || isDenyPersistent;

  if (isAllowPersistent && label.length > 24) {
    tooltip = label;
    label = t('Always allow');
    shortLabel = t('Always allow');
  } else if (isDenyPersistent && label.length > 24) {
    tooltip = label;
    label = t('Always deny');
    shortLabel = t('Always deny');
  } else if (isAllowSession) {
    if (label.length > 26) tooltip = label;
    shortLabel = shortLabel ?? t('Allow session');
  } else if (isDenyFeedback) {
    tooltip = label;
    shortLabel = t('Deny with feedback');
  } else if (label.length > 36) {
    tooltip = label;
  }

  return {
    role,
    rawLabel,
    stripped,
    label,
    shortLabel,
    tooltip,
    persistent,
    isDeny,
    isDenyFeedback,
    isDenyPersistent,
    isAllowPersistent,
    isAllowSession,
    isWriteIn,
    isSubmitRow,
    isQuestionDismiss,
  };
}

const PROSE_LINE_RE = /^(?:do you trust|accessing workspace:|the agent has \d+ questions|then paste the authorization|sign in|open this url|please confirm|choose |select )/i;
const DIFF_OR_CODE_RE = /^(?:diff --git|@@\s+[+-]\d|\+\+\+\s|---\s|[+-]\s|\d+\s+[+-]\s|https?:\/\/|\/[^\s]+|\.\.?\/[^\s]+|\$\s)/m;

/**
 * Split structured Track A prompt fields (`detail`, `reason`, `warning`, `isDiff`, `body`) into prose,
 * reason, warning, and monospace detail/diff blocks (F072, F095).
 */
export function parseCloudPromptBody(prompt) {
  if (!prompt || typeof prompt !== 'object') {
    return { proseLines: [], reasonText: '', warningText: '', detailText: '', isDiffOrCode: false };
  }
  const hasStructured = Boolean(
    (typeof prompt.detail === 'string' && prompt.detail.trim())
    || (typeof prompt.reason === 'string' && prompt.reason.trim())
    || (typeof prompt.warning === 'string' && prompt.warning.trim()),
  );
  const rawBody = typeof prompt.body === 'string' ? prompt.body.trim() : '';

  if (hasStructured) {
    const detailText = typeof prompt.detail === 'string' ? prompt.detail.trim() : '';
    const reasonText = typeof prompt.reason === 'string' ? prompt.reason.trim() : '';
    const warningText = typeof prompt.warning === 'string' ? prompt.warning.trim() : '';
    const proseLines = [];
    if (rawBody && rawBody !== detailText) {
      for (const line of rawBody.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (detailText && detailText.includes(trimmed)) continue;
        if (reasonText) {
          const strippedReason = trimmed.replace(/^Reason:\s*/i, '').trim();
          if (trimmed === reasonText || strippedReason === reasonText || (strippedReason && reasonText.includes(strippedReason) && /^Reason:/i.test(trimmed))) {
            continue;
          }
        }
        if (warningText) {
          const strippedWarning = trimmed.replace(/^(?:⚠|Warning:)\s*/i, '').trim();
          if (trimmed === warningText || strippedWarning === warningText || (strippedWarning && warningText.includes(strippedWarning) && /^(?:⚠|Warning:)/i.test(trimmed))) {
            continue;
          }
        }
        proseLines.push(localizePromptText(trimmed));
      }
    }
    return {
      proseLines,
      reasonText,
      warningText,
      detailText,
      isDiffOrCode: Boolean(prompt.isDiff || (detailText && (prompt.kind === 'approval' || DIFF_OR_CODE_RE.test(detailText)))),
    };
  }

  if (!rawBody) {
    return { proseLines: [], reasonText: '', warningText: '', detailText: '', isDiffOrCode: false };
  }

  const proseLines = [];
  const detailLines = [];
  let reasonText = '';
  const isTrustOrQuestion = prompt.kind === 'trust' || prompt.kind === 'question' || prompt.kind === 'auth';

  for (const line of rawBody.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const reasonMatch = /^Reason:\s*(.+)$/i.exec(trimmed);
    if (reasonMatch) {
      reasonText = reasonText ? `${reasonText}\n${reasonMatch[1].trim()}` : reasonMatch[1].trim();
      continue;
    }
    if (PROSE_LINE_RE.test(trimmed)) {
      proseLines.push(localizePromptText(trimmed));
      continue;
    }
    if (isTrustOrQuestion && !DIFF_OR_CODE_RE.test(trimmed) && !/^[^\s]+\/[^\s]+$/.test(trimmed)) {
      proseLines.push(localizePromptText(trimmed));
      continue;
    }
    detailLines.push(line);
  }

  const detailText = detailLines.join('\n').trim();
  return {
    proseLines,
    reasonText,
    warningText: '',
    detailText,
    isDiffOrCode: Boolean(prompt.isDiff || detailText),
  };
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

const CLOUD_NAMED_STATUS_PHASES = new Set([
  'Connecting to Google Cloud…',
  'Setting up environment…',
  'Initializing…',
  'Signing in…',
  'Authenticating…',
  'Reconnecting…',
  'Resuming conversation…',
  'Loading conversation…',
]);

/**
 * Resolve a localized named lifecycle `spawnLabel` for `SourceTranscriptStatus` from Cloud snapshot
 * status text / key / agentState (F053, F096). Returns `null` during active model generation so the
 * official working line shows elapsed time + per-turn token stats + Thinking naturally.
 */
export function resolveCloudSpawnLabel({ agentState = '', liveStatusText = '', liveStatusKey = '', itemsLength = 0 } = {}) {
  const normalized = normalizeCloudLiveStatusKey(liveStatusKey || liveStatusText);
  if (normalized) {
    if (normalized === 'Working…' || normalized === 'Thinking…' || normalized === 'Generating…') {
      return itemsLength === 0 ? t('Connecting to Google Cloud…') : null;
    }
    if (CLOUD_NAMED_STATUS_PHASES.has(normalized)) {
      return t(normalized);
    }
    if (itemsLength === 0) {
      return t(normalized);
    }
  }
  if (agentState === 'initializing' && itemsLength === 0) return t('Connecting to Google Cloud…');
  if (agentState === 'authenticating') return t('Signing in…');
  if (agentState === 'tool_use' && itemsLength === 0) return t('Running tool…');
  if (agentState === 'reviewing' && itemsLength === 0) return t('Reviewing…');
  return null;
}

/**
 * Classify raw Cloud `turnErrors` into official Codex error categories/statuses and run them through
 * `rendererTurnErrors` so `SourceCodeTranscript` displays specific 401/429/5xx/context guidance (F052).
 */
export function normalizeCloudTurnErrors(turnErrors) {
  if (!turnErrors || typeof turnErrors !== 'object') return null;
  const classified = {};
  let count = 0;
  for (const [turnId, raw] of Object.entries(turnErrors)) {
    if (!raw) continue;
    const entry = typeof raw === 'string' ? { message: raw } : { ...raw };
    const msg = typeof entry.message === 'string' ? entry.message : '';
    if (!entry.codexErrorInfo) {
      if (/\b(?:401|403)\b|unauthoriz|unauthenticat|invalid.?credentials|login.?required|sign.?in/i.test(msg)) {
        entry.codexErrorInfo = 'unauthorized';
      } else if (/context[\s_-]*(?:length|window)|too\s+many\s+tokens|maximum\s+context|prompt\s+is\s+too\s+long/i.test(msg)) {
        entry.codexErrorInfo = 'contextWindowExceeded';
        entry.category = 'context_length';
      } else if (/\b429\b|resource_exhausted|quota|rate[\s_-]*limit|too\s+many\s+requests/i.test(msg)) {
        entry.codexErrorInfo = /quota|limit\s+reached|usage\s+limit/i.test(msg) ? 'usageLimitExceeded' : 'rateLimitExceeded';
      } else if (/\b50[0234]\b|overloaded|service\s+unavailable|bad\s+gateway|temporarily\s+unavailable/i.test(msg)) {
        entry.codexErrorInfo = 'serverOverloaded';
      }
    }
    classified[turnId] = entry;
    count += 1;
  }
  if (!count) return null;
  return rendererTurnErrors(classified);
}

/**
 * Infer permission mode from `agy --remote-agent` launch argv when `session.permission` isn't explicitly set (F022).
 */
export function inferCloudPermissionFromArgs(args) {
  if (!Array.isArray(args)) return null;
  if (args.includes('--dangerously-skip-permissions')) return 'bypass';
  const modeIdx = args.indexOf('--mode');
  if (modeIdx >= 0 && typeof args[modeIdx + 1] === 'string') {
    const mode = args[modeIdx + 1].trim().toLowerCase();
    if (mode === 'plan') return 'plan';
    if (mode === 'accept-edits' || mode === 'acceptedits') return 'acceptEdits';
    if (mode === 'default') return 'default';
  }
  return null;
}

/**
 * Inline Home EnvironmentBar `line` notice when `agy` is missing, sign-in check failed,
 * non-personal Google account is active, or user is signed out.
 */
export function CloudEnvironmentStatusLine({
  kind,
  onSignIn = null,
  onRefresh = null,
  signingIn = false,
  checking = false,
  error = '',
}) {
  const renderRefresh = () => {
    if (!onRefresh && !checking) return null;
    if (checking) {
      return (
        <>
          {' '}
          {onRefresh
            ? <CdsTextLink inheritColor disabled onClick={onRefresh}>{t('Checking…')}</CdsTextLink>
            : <span role="status">{t('Checking…')}</span>}
        </>
      );
    }
    return (
      <>
        {' '}
        <CdsTextLink inheritColor onClick={onRefresh}>{t('Refresh')}</CdsTextLink>
      </>
    );
  };

  const renderSignIn = () => {
    if (!onSignIn && !signingIn) return null;
    if (signingIn) {
      return (
        <>
          {' '}
          {onSignIn
            ? <CdsTextLink inheritColor disabled onClick={onSignIn}>{t('Signing in…')}</CdsTextLink>
            : <span role="status">{t('Signing in…')}</span>}
        </>
      );
    }
    return (
      <>
        {' '}
        <CdsTextLink inheritColor onClick={onSignIn}>{t('Sign in')}</CdsTextLink>
      </>
    );
  };

  if (kind === 'missing') {
    return (
      <>
        <span>{t('Antigravity CLI (agy) is not installed.')}</span>
        {renderRefresh()}
      </>
    );
  }
  if (kind === 'signed-out') {
    return (
      <>
        <span>{t('Sign in with a personal Google account to use Antigravity Cloud.')}</span>
        {renderSignIn()}
        {renderRefresh()}
      </>
    );
  }
  if (kind === 'non-personal') {
    return (
      <>
        <span>{t('Personal Google account required to use Antigravity Cloud.')}</span>
        {renderSignIn()}
        {renderRefresh()}
      </>
    );
  }
  if (kind === 'error') {
    const cleanError = typeof error === 'string' ? error.trim() : '';
    const message = cleanError ? localizeCloudErrorText(cleanError) : t('Couldn’t check Antigravity sign-in status.');
    return (
      <>
        <span>{message}</span>
        {renderRefresh()}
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
    <div
      data-testid="composer-row-facts"
      className={cdsClassNames('acv-row-facts flex min-w-0 items-center gap-2 ps-1.5 text-secondary select-none', composerRowControlClass)}
    >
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

const OVERLAY_INPUT_SELECTOR = [
  CARD_HOTKEY_OWNERS,
  '[role="search"]',
  '[data-tile-id="terminal"]',
  '[data-ccd-terminal]',
  '.xterm',
  '.source-side-tile',
  '[data-side-session-pane]',
  '[inert]',
].join(', ');

function resolvePromptOptions(prompt) {
  const options = Array.isArray(prompt?.options) ? prompt.options : [];
  if (options.length > 0) return options;
  if (prompt?.kind === 'auth' && prompt?.expectsYesNo) {
    return [
      { index: 0, label: 'Yes', selected: true },
      { index: 1, label: 'No', selected: false },
    ];
  }
  return options;
}

export function resolvePendingPromptActiveIndex(prompt) {
  const options = resolvePromptOptions(prompt);
  if (options.length === 0) return -1;
  if (Number.isInteger(prompt.selectedIndex) && prompt.selectedIndex >= 0 && prompt.selectedIndex < options.length) {
    return prompt.selectedIndex;
  }
  const selected = options.findIndex((opt) => opt?.selected);
  return selected >= 0 ? selected : 0;
}

function isPromptOptionsPending(prompt) {
  if (!prompt) return false;
  const options = resolvePromptOptions(prompt);
  return Boolean(prompt.optionsPending || (options.length === 0 && prompt.kind !== 'auth'));
}

function resolvePromptOptionRoles(prompt) {
  const options = resolvePromptOptions(prompt);
  const classified = options.map((opt, idx) => ({ opt, idx, info: classifyCloudPromptOption(opt, idx, prompt) }));
  const submitRow = classified.find((item) => item.info.isSubmitRow) ?? null;
  const denyFeedback = classified.find((item) => item.info.isDenyFeedback) ?? null;
  const isQuestion = prompt?.kind === 'question';
  let primaryDeny = null;
  if (isQuestion) {
    // R20: On question cards, only move a single exact terminal Cancel/Skip/Back/Dismiss action into the footer deny
    // slot — never strip domain choices starting with No/Skip/Cancel/Reject out of selectableItems.
    primaryDeny = classified.find((item) => item.info.isQuestionDismiss && !item.info.isSubmitRow) ?? null;
  } else {
    if (Number.isInteger(prompt?.denyOptionIndex) && prompt.denyOptionIndex >= 0 && prompt.denyOptionIndex < classified.length) {
      const candidate = classified[prompt.denyOptionIndex];
      if (!candidate.info.isDenyFeedback && !candidate.info.isSubmitRow) primaryDeny = candidate;
    }
    if (!primaryDeny) {
      primaryDeny = classified.find((item) => item.info.role === 'deny')
        ?? classified.find((item) => item.info.isDeny && !item.info.isDenyFeedback && !item.info.isDenyPersistent)
        ?? classified.find((item) => item.info.isDeny && !item.info.isDenyFeedback)
        ?? null;
    }
  }
  const selectableItems = isQuestion
    ? classified.filter((item) => item !== primaryDeny && !item.info.isSubmitRow)
    : classified.filter((item) => (!item.info.isDeny || item.info.isWriteIn) && !item.info.isSubmitRow);
  const activeIndex = resolvePendingPromptActiveIndex(prompt);
  let primaryAllow = null;
  if (activeIndex >= 0 && activeIndex < classified.length) {
    const activeItem = classified[activeIndex];
    if (!activeItem.info.isDeny && !activeItem.info.isWriteIn && !activeItem.info.isSubmitRow) {
      primaryAllow = activeItem;
    }
  }
  if (!primaryAllow) {
    primaryAllow = classified.find((item) => !item.info.isDeny && !item.info.isWriteIn && !item.info.isSubmitRow && !item.info.persistent)
      ?? classified.find((item) => !item.info.isDeny && !item.info.isWriteIn && !item.info.isSubmitRow)
      ?? null;
  }
  const persistentAllow = classified.find((item) => item.info.isAllowPersistent)
    ?? classified.find((item) => item.info.isAllowSession && item !== primaryAllow)
    ?? null;
  const writeIn = classified.find((item) => item.info.isWriteIn) ?? null;
  return { classified, selectableItems, primaryDeny, denyFeedback, primaryAllow, persistentAllow, writeIn, submitRow };
}

/**
 * Official-parity hotkey intent resolution for pending Cloud prompts (mirrors `approvalKeyIntent`):
 * - Swallows (`{ type: 'suppress' }`) repeated `Escape`/`Enter` (and `' '` inside the card),
 *   `⌘↵`/`⇧⌘↵` during the 400ms `!armed` grace window, and unsupported `⌘↵`/`⇧⌘↵` chords so stray
 *   keystrokes never leak through to `SourceComposer`.
 * - Allows `Escape` to deny/cancel immediately without waiting for the 400ms allow-arming window
 *   (or suppresses when `escAllowed === false` and no deny option exists).
 * - Indexes question digit shortcuts `1..9` against `selectableItems` to match rendered `<CdsShortcut>` labels.
 */
export function resolvePendingPromptKeyIntent(
  event,
  activeElement,
  pendingPrompt,
  { armed = true, allowDigits = false, inCard = false, feedbackText = '' } = {},
) {
  if (!pendingPrompt || isPromptOptionsPending(pendingPrompt) || !event || event.defaultPrevented || isComposingEvent(event) || event.altKey) {
    return null;
  }
  const focusEl = activeElement && activeElement.tagName !== 'BODY' ? activeElement : (event.target ?? null);
  if (focusEl?.closest?.(OVERLAY_INPUT_SELECTOR)) return null;
  if (focusEl?.getAttribute?.('aria-expanded') === 'true') return null;

  const editorAncestor = focusEl?.closest?.(CARD_HOTKEY_EDITORS) ?? null;
  const inEditor = Boolean(
    editorAncestor
    || (focusEl && (
      focusEl.tagName === 'TEXTAREA'
      || focusEl.tagName === 'INPUT'
      || focusEl.tagName === 'SELECT'
      || focusEl.isContentEditable
      || focusEl.getAttribute?.('role') === 'textbox'
      || focusEl.getAttribute?.('role') === 'combobox'
      || focusEl.getAttribute?.('role') === 'searchbox'
    )),
  );
  const editorHost = editorAncestor ?? (inEditor ? focusEl : null);
  const editorEmpty = !inEditor
    ? true
    : (editorHost?.tagName === 'SELECT'
        ? false
        : ((editorHost?.value ?? editorHost?.textContent ?? '').trim().length === 0));
  if (inEditor && !editorEmpty) return null;

  const isEscape = event.key === 'Escape' && !event.metaKey && !event.ctrlKey && !event.shiftKey;
  const isModEnter = event.key === 'Enter' && (event.metaKey || event.ctrlKey);

  if (event.repeat) {
    if (inCard && ['Enter', ' ', 'Escape'].includes(event.key)) return { type: 'suppress' };
    if (isEscape || isModEnter) return { type: 'suppress' };
    return null;
  }

  const { classified, selectableItems, primaryDeny, denyFeedback, primaryAllow, persistentAllow } = resolvePromptOptionRoles(pendingPrompt);
  const trimmedFeedback = typeof feedbackText === 'string' ? feedbackText.trim() : '';

  if (isEscape) {
    if (denyFeedback && trimmedFeedback) {
      return { type: 'action', action: { optionIndex: denyFeedback.opt.index, text: trimmedFeedback, cancel: false } };
    }
    if (primaryDeny) return { type: 'action', action: { optionIndex: primaryDeny.opt.index, cancel: false } };
    if (pendingPrompt.escAllowed !== false) return { type: 'action', action: { cancel: true } };
    return { type: 'suppress' };
  }

  if (isModEnter) {
    if (!armed) return { type: 'suppress' };
    if (event.shiftKey) {
      if (persistentAllow) return { type: 'action', action: { optionIndex: persistentAllow.opt.index, cancel: false } };
      return { type: 'suppress' };
    }
    if (pendingPrompt.multiSelect) {
      return { type: 'action', action: { submitMultiSelect: true } };
    }
    if (primaryAllow) {
      return { type: 'action', action: { optionIndex: primaryAllow.opt.index, cancel: false } };
    }
    return { type: 'suppress' };
  }

  if (event.metaKey || event.ctrlKey || event.shiftKey) return null;

  if (allowDigits && /^[1-9]$/.test(event.key) && !inEditor) {
    if (!armed) return { type: 'suppress' };
    const idx = Number.parseInt(event.key, 10) - 1;
    const digitItems = pendingPrompt.kind === 'question' ? selectableItems : classified;
    const target = digitItems[idx];
    if (target && !target.info.persistent && !target.info.isSubmitRow) {
      if (pendingPrompt.multiSelect && !target.info.isWriteIn && target !== primaryDeny) {
        return { type: 'action', action: { toggleIndex: target.opt.index } };
      }
      return { type: 'action', action: { optionIndex: target.opt.index, cancel: false } };
    }
  }

  return null;
}

/**
 * Safe hotkey resolution for pending Cloud prompts (F068, F069, R21):
 * - Rejects `optionsPending` (including non-auth empty-options cards), `event.repeat`, IME (`isComposingEvent` / keyCode 229), overlays, and open popups.
 * - Never auto-approves on bare `Enter` from an empty composer or unfocused page.
 * - Never intercepts digits `1-9` while focus is inside any editor/input/select/combobox/searchbox (even when empty).
 * - Maps `Escape` to active feedback submission or the resolved CLI Deny option index first,
 *   falling back to `{ cancel: true }` only when no deny option exists and `escAllowed !== false`.
 */
export function resolvePendingPromptKeyAction(event, activeElement, pendingPrompt, { allowDigits = false, feedbackText = '' } = {}) {
  const intent = resolvePendingPromptKeyIntent(event, activeElement, pendingPrompt, {
    armed: true,
    allowDigits,
    inCard: false,
    feedbackText,
  });
  return intent?.type === 'action' ? intent.action : null;
}

function useCloudOverflowFocus(ref, contentKey) {
  const [overflow, setOverflow] = useState(false);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    let live = true;
    const measure = () => { if (live) setOverflow(detailsOverflow(element)); };
    const win = element.ownerDocument?.defaultView;
    const resize = win?.ResizeObserver ? new win.ResizeObserver(measure) : null;
    const observeChildren = () => {
      resize?.disconnect();
      resize?.observe(element);
      for (const child of element.children) resize?.observe(child);
      measure();
    };
    const mutation = win?.MutationObserver ? new win.MutationObserver(observeChildren) : null;
    mutation?.observe(element, { childList: true, subtree: true, characterData: true });
    element.ownerDocument?.fonts?.ready?.then(measure);
    observeChildren();
    return () => {
      live = false;
      resize?.disconnect();
      mutation?.disconnect();
    };
  }, [ref, contentKey]);
  return overflow;
}

function useCloudShortViewport(identity) {
  const [short, setShort] = useState(() => (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-height: 420px)').matches
      : false
  ));
  const [latched, setLatched] = useState(null);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(max-height: 420px)');
    const update = () => setShort(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);
  if (short && latched !== identity) setLatched(identity);
  return short || latched === identity;
}

function CloudApprovalAnnouncement({ identity, text }) {
  const ref = useRef(null);
  const announced = useRef({});
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const last = announced.current;
    if (!text || (last.identity === identity && last.text === text)) {
      if (last.identity !== identity) {
        element.textContent = '';
        announced.current = {};
      }
      return undefined;
    }
    element.textContent = '';
    const win = element.ownerDocument?.defaultView ?? globalThis;
    const timer = win.setTimeout(() => {
      element.textContent = text;
      announced.current = { identity, text };
    }, 50);
    return () => win.clearTimeout(timer);
  }, [identity, text]);
  return <span ref={ref} className="sr-only select-none" role="status" data-approval-announcement="" />;
}

function buildPromptArmKey(sessionId, prompt) {
  if (!prompt) return '';
  const options = Array.isArray(prompt.options) ? prompt.options : [];
  return [
    sessionId || '',
    prompt.kind || '',
    prompt.questionIndex ?? '',
    prompt.questionCount ?? '',
    prompt.title || '',
    prompt.body || '',
    prompt.detail || '',
    prompt.optionsPending ? 'pending' : 'ready',
    options.map((o) => `${o.index}:${o.label}`).join('|'),
  ].join(':');
}

function renderCloudPromptBodyContent(parsed, prompt) {
  const { proseLines, reasonText, warningText, detailText } = parsed;
  if (!proseLines.length && !reasonText && !warningText && !detailText) return null;
  return (
    <>
      {proseLines.map((line, idx) => (
        <p key={`p-${idx}`} className={BODY_WHOLE}>{escapeBidi(line)}</p>
      ))}
      {detailText && (
        prompt?.isDiff
          ? <div className="overflow-hidden rounded-[5px] bg-alpha-1"><ApprovalExactLines script={detailText} /></div>
          : <ApprovalDetailValue text={detailText} />
      )}
      {reasonText && (
        <p className={BODY_CLAMPED}>{escapeBidi(localizePromptText(reasonText))}</p>
      )}
      {warningText && (
        <ApprovalNotice>{escapeBidi(localizePromptText(warningText))}</ApprovalNotice>
      )}
    </>
  );
}

/**
 * Interactive confirmation / workspace trust / question / auth card rendered above the native Composer
 * using Claude Desktop v4 official approval & question card primitives (F066–F073, F095, F130).
 */
export function CloudPendingPromptCard({
  sessionId = '',
  prompt,
  isPanelActive = true,
  escapeBlocked = false,
  busy = false,
  busyAction = null,
  respondBusy = false,
  hasDraft = () => false,
  onFocusComposer = null,
  onRespond,
  onOpenTerminal,
  onOpenExternal = null,
}) {
  const cardRef = useRef(null);
  const bodyRef = useRef(null);
  const actionsRef = useRef(null);
  const feedbackInputRef = useRef(null);
  const titleId = useId();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackText, setFeedbackText] = useState('');
  const [writeInOpen, setWriteInOpen] = useState(false);
  const [writeInText, setWriteInText] = useState('');
  const [authCode, setAuthCode] = useState('');
  const [localChecked, setLocalChecked] = useState({});

  const options = Array.isArray(prompt?.options) ? prompt.options : [];
  const armKey = buildPromptArmKey(sessionId, prompt);
  const isOptionsPending = isPromptOptionsPending(prompt);

  useEffect(() => {
    setFeedbackOpen(false);
    setFeedbackText('');
    setWriteInOpen(false);
    setWriteInText('');
    setAuthCode('');
    setLocalChecked({});
  }, [armKey]);

  useEffect(() => {
    if (feedbackOpen) {
      feedbackInputRef.current?.focus?.();
    }
  }, [feedbackOpen]);

  // R18: Reconcile optimistic `localChecked` against authoritative `prompt.options[i].checked` whenever the
  // backend echoes checked states or finishes a `respondBusy` cycle.
  const checkedSignature = options.map((o) => `${o.index}:${o.checked ? '1' : '0'}`).join('|');
  useEffect(() => {
    setLocalChecked((prev) => {
      const keys = Object.keys(prev);
      if (!keys.length) return prev;
      let changed = false;
      const next = { ...prev };
      for (const k of keys) {
        const idx = Number(k);
        const opt = options.find((o) => o.index === idx);
        if (!opt || Boolean(opt.checked) === prev[k]) {
          delete next[k];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [checkedSignature]); // eslint-disable-line react-hooks/exhaustive-deps -- reconcile optimistic checkbox flips with snapshot

  const prevRespondBusyRef = useRef(Boolean(respondBusy));
  useEffect(() => {
    const wasBusy = prevRespondBusyRef.current;
    prevRespondBusyRef.current = Boolean(respondBusy);
    if (wasBusy && !respondBusy) {
      setLocalChecked((prev) => (Object.keys(prev).length ? {} : prev));
    }
  }, [respondBusy]);

  const revealed = useRevealSettled(prompt ? armKey : null, true);
  const landingEnabled = hostGrowthBookFlag('__gb__1616707004') && !!onFocusComposer;
  const { setSlot, watch } = useApprovalCardLanding({
    card: landingEnabled && prompt ? armKey : undefined,
    takesFocus: prompt?.kind === 'question',
    hasDraft,
    toComposer: onFocusComposer ?? undefined,
  });

  const shortcutEnabled = Boolean(prompt && isPanelActive && !escapeBlocked && !busy && !isOptionsPending);
  const hotkeyArmed = useHotkeyArming(cardRef, armKey, shortcutEnabled);
  const bodyOverflow = useCloudOverflowFocus(bodyRef, armKey);
  const shortViewport = useCloudShortViewport(armKey);

  const submitAction = useCallback((opts, actionKey, source = 'pointer') => {
    if (busy || !prompt) return undefined;
    return onRespond?.(opts, actionKey, source);
  }, [busy, prompt, onRespond]);

  const toggleMultiOption = useCallback((optIndex, source = 'pointer') => {
    if (busy || !prompt) return;
    setLocalChecked((prev) => {
      const opt = options.find((o) => o.index === optIndex);
      const cur = Object.prototype.hasOwnProperty.call(prev, optIndex) ? prev[optIndex] : Boolean(opt?.checked);
      return { ...prev, [optIndex]: !cur };
    });
    const revert = () => {
      setLocalChecked((prev) => {
        if (!Object.prototype.hasOwnProperty.call(prev, optIndex)) return prev;
        const next = { ...prev };
        delete next[optIndex];
        return next;
      });
    };
    Promise.resolve(submitAction({ toggleIndex: optIndex }, `toggle-${optIndex}`, source))
      .then((res) => {
        if (res && (res.ok === false || res.deduped === true)) revert();
      })
      .catch(revert);
  }, [busy, prompt, options, submitAction]);

  const resolveIntentActionKey = useCallback((action) => {
    if (action.cancel) return 'cancel';
    if (action.submitMultiSelect) return 'multi-submit';
    if (action.text && feedbackOpen) return 'deny-feedback';
    return `opt-${action.optionIndex}`;
  }, [feedbackOpen]);

  useCardHotkeys(cardRef, shortcutEnabled, (_key, event) => {
    if (!prompt) return;
    const intent = resolvePendingPromptKeyIntent(event, document.activeElement, prompt, {
      armed: hotkeyArmed(),
      allowDigits: false,
      inCard: false,
      feedbackText: feedbackOpen ? feedbackText : '',
    });
    if (!intent) return;
    event.preventDefault();
    event.stopPropagation();
    if (intent.type === 'action' && currentlyVisible(cardRef.current)) {
      const { action } = intent;
      submitAction(action, resolveIntentActionKey(action), 'keyboard');
    }
  }, currentlyVisible);

  // Document-level digit shortcuts ONLY on `question` cards when non-editor focus & armed (F068, F070, R21).
  useEffect(() => {
    if (!shortcutEnabled || prompt?.kind !== 'question' || typeof document === 'undefined') return undefined;
    const onDigitKey = (event) => {
      if (event.defaultPrevented || !/^[1-9]$/.test(event.key)) return;
      const card = cardRef.current;
      if (!card?.isConnected || card.closest('[inert], [data-split-inactive]')) return;
      if (!sameApprovalPane(document.activeElement, card)) return;
      if (!currentlyVisible(card)) return;
      const intent = resolvePendingPromptKeyIntent(event, document.activeElement, prompt, {
        armed: hotkeyArmed(),
        allowDigits: true,
        inCard: card.contains(document.activeElement),
      });
      if (!intent) return;
      event.preventDefault();
      event.stopPropagation();
      if (intent.type !== 'action') return;
      const { action } = intent;
      const { writeIn: writeInOption } = resolvePromptOptionRoles(prompt);
      if (writeInOption && action.optionIndex === writeInOption.opt.index && !action.text) {
        setWriteInOpen(true);
        return;
      }
      if (Number.isInteger(action.toggleIndex)) {
        toggleMultiOption(action.toggleIndex, 'keyboard');
      } else {
        submitAction(action, `opt-${action.optionIndex}`, 'keyboard');
      }
    };
    document.addEventListener('keydown', onDigitKey, true);
    return () => document.removeEventListener('keydown', onDigitKey, true);
  }, [shortcutEnabled, prompt, hotkeyArmed, submitAction, toggleMultiOption]);

  if (!prompt) return null;

  const titleRaw = localizePromptText(prompt.title || (prompt.kind === 'auth' ? 'Sign in required' : prompt.kind === 'trust' ? 'Trust workspace' : 'Approval required'));
  const titleText = escapeBidi(titleRaw);
  const parsedBody = parseCloudPromptBody(prompt);
  const bodyContent = renderCloudPromptBodyContent(parsedBody, prompt);
  const { classified, selectableItems, primaryDeny, denyFeedback, primaryAllow, persistentAllow, writeIn } = resolvePromptOptionRoles(prompt);

  const handleCardKeyDown = (event) => {
    if (!prompt || event.defaultPrevented || isComposingEvent(event)) return;
    const target = event.target;
    const inCardEditor = Boolean(target?.closest?.(`${CARD_HOTKEY_EDITORS}, [role="menu"], [role="listbox"]`));
    if (inCardEditor) return;

    if (shortcutEnabled && event.repeat && !event.altKey && (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape')) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      const buttons = [...(actionsRef.current?.querySelectorAll('button:not(:disabled):not([aria-disabled="true"])') ?? [])];
      if (buttons.length > 0) {
        event.preventDefault();
        event.stopPropagation();
        const curIndex = buttons.indexOf(event.currentTarget.ownerDocument?.activeElement);
        buttons[approvalActionIndex(event.key, curIndex, buttons.length)]?.focus();
      }
      return;
    }

    // Bare Enter on the card root focuses primary action without auto-approving (matches SourceApprovalCard).
    if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey && target === event.currentTarget) {
      event.preventDefault();
      event.stopPropagation();
      const buttons = [...(actionsRef.current?.querySelectorAll('button:not(:disabled):not([aria-disabled="true"])') ?? [])];
      (buttons.find((btn) => btn.hasAttribute('data-approval-primary')) ?? buttons.at(-1))?.focus();
      return;
    }

    if (shortcutEnabled && (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey)))) {
      const intent = resolvePendingPromptKeyIntent(event, target, prompt, {
        armed: hotkeyArmed(),
        allowDigits: false,
        inCard: true,
        feedbackText: feedbackOpen ? feedbackText : '',
      });
      if (!intent) return;
      event.preventDefault();
      event.stopPropagation();
      if (intent.type === 'action' && currentlyVisible(cardRef.current)) {
        const { action } = intent;
        submitAction(action, resolveIntentActionKey(action), 'keyboard');
      }
    }
  };

  const terminalTrailing = onOpenTerminal ? (
    <CdsButton
      size="xs"
      variant="ghost"
      onClick={onOpenTerminal}
      data-testid="antigravity-cloud-prompt-terminal"
    >
      {t('Open terminal')}
    </CdsButton>
  ) : undefined;

  // F066, R19/R31, R33: Pending options guard — never fabricate speculative Allow/Deny buttons before TUI options settle,
  // and render a single `Open terminal` CTA in the footer (omitting the header duplicate).
  if (isOptionsPending) {
    return (
      <div className="acv-prompt-dock" data-testid="antigravity-cloud-prompt-card" {...revealClickGuard(revealed)}>
        {watch}
        <div ref={landingEnabled ? setSlot : undefined} style={{ display: 'contents' }}>
          <section
            ref={cardRef}
            data-approval-presentation="card"
            data-approval-card-root=""
            data-approval-kind={prompt.kind || 'approval'}
            data-options-pending="true"
            role="group"
            aria-labelledby={titleId}
            aria-busy="true"
            tabIndex={0}
            className={cdsClassNames(APPROVAL_CARD_SHELL, APPROVAL_CARD_OUTLINE, CARD_FOCUS_OUTLINE, 'gap-[16px] w-full')}
            onClick={(e) => e.stopPropagation()}
          >
            <ApprovalTitle
              leading={<CdsIcon name={prompt.kind === 'trust' ? 'Lock' : 'LockShield'} size="sm" className="mt-0.5 shrink-0 text-secondary" />}
            >
              <span id={titleId} data-approval-value="">{titleText}</span>
            </ApprovalTitle>
            {bodyContent && (
              <div ref={bodyRef} className={APPROVAL_CARD_BODY} {...scrollRegionProps(t('Request details'), bodyOverflow)}>
                {bodyContent}
              </div>
            )}
            <div className="flex items-center justify-between gap-sm">
              <span className="text-footnote text-muted-as-secondary" role="status">{t('Loading options…')}</span>
              {onOpenTerminal && (
                <CdsButton size="sm" variant="secondary" onClick={onOpenTerminal} data-testid="antigravity-cloud-prompt-terminal">
                  {t('Open terminal')}
                </CdsButton>
              )}
            </div>
            <CloudApprovalAnnouncement identity={armKey} text={t('Permission request: {action}', { action: titleRaw })} />
          </section>
        </div>
      </div>
    );
  }

  // F070, R19/R31, R33, R50: Dedicated Auth / OAuth prompt card (strict HTTPS/loopback authUrl link, code paste input, or y/N confirm).
  if (prompt.kind === 'auth') {
    const safeAuthUrl = sanitizeSafeAuthUrl(prompt.authUrl);
    const authOptions = resolvePromptOptions(prompt);
    const hasFooterOpenTerminal = !prompt.expectsTextInput && authOptions.length === 0;
    const submitAuthCode = (e) => {
      e.preventDefault();
      const trimmed = authCode.trim();
      if (!trimmed || busy) return;
      submitAction({ authCode: trimmed }, 'auth-code', 'keyboard');
    };
    return (
      <div className="acv-prompt-dock" data-testid="antigravity-cloud-prompt-card" {...revealClickGuard(revealed)}>
        {watch}
        <div ref={landingEnabled ? setSlot : undefined} style={{ display: 'contents' }}>
          <section
            ref={cardRef}
            data-approval-presentation="card"
            data-approval-card-root=""
            data-approval-kind="auth"
            role="group"
            aria-labelledby={titleId}
            aria-busy={busy || undefined}
            tabIndex={0}
            className={cdsClassNames(APPROVAL_CARD_SHELL, APPROVAL_CARD_OUTLINE, CARD_FOCUS_OUTLINE, 'gap-[16px] w-full')}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleCardKeyDown}
          >
            <ApprovalTitle
              leading={<CdsIcon name="Lock" size="sm" className="mt-0.5 shrink-0 text-secondary" />}
              trailing={hasFooterOpenTerminal ? undefined : terminalTrailing}
            >
              <span id={titleId} data-approval-value="">{titleText}</span>
            </ApprovalTitle>
            {(bodyContent || safeAuthUrl) && (
              <div ref={bodyRef} className={APPROVAL_CARD_BODY} {...scrollRegionProps(t('Request details'), bodyOverflow)}>
                {bodyContent}
                {safeAuthUrl && (
                  <p className={BODY_WHOLE}>
                    <CdsTextLink
                      href={safeAuthUrl}
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenExternal?.(safeAuthUrl);
                      }}
                    >
                      {safeAuthUrl}
                    </CdsTextLink>
                  </p>
                )}
              </div>
            )}
            {prompt.expectsTextInput ? (
              <form className="flex flex-wrap items-center gap-sm" onSubmit={submitAuthCode}>
                <CdsTextInput
                  className="min-w-0 flex-1"
                  value={authCode}
                  onChange={(e) => setAuthCode(e.target.value)}
                  disabled={busy}
                  aria-label={t('Authorization code')}
                  placeholder={t('Paste authorization code…')}
                  autoComplete="off"
                  spellCheck={false}
                  data-testid="antigravity-cloud-auth-code-input"
                />
                {prompt.escAllowed !== false && (
                  <CdsButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    busy={busy && busyAction === 'cancel'}
                    disabled={busy && busyAction !== 'cancel'}
                    onClick={() => submitAction({ cancel: true }, 'cancel', 'pointer')}
                  >
                    {t('Cancel')}
                  </CdsButton>
                )}
                <CdsButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  busy={busy && busyAction === 'auth-code'}
                  disabled={busy || !authCode.trim()}
                  data-testid="antigravity-cloud-auth-code-submit"
                >
                  {t('Submit')}
                </CdsButton>
              </form>
            ) : authOptions.length > 0 ? (
              <div ref={actionsRef} className="flex flex-wrap items-center justify-end gap-sm">
                {authOptions.map((opt, idx) => {
                  const info = classifyCloudPromptOption(opt, idx, prompt);
                  const isPrimary = !info.isDeny && (idx === resolvePendingPromptActiveIndex(prompt) || idx === 0);
                  const key = `opt-${opt.index}`;
                  return (
                    <CdsButton
                      key={key}
                      size="sm"
                      variant={isPrimary ? 'primary' : 'secondary'}
                      busy={busy && busyAction === key}
                      disabled={busy && busyAction !== key}
                      data-approval-primary={isPrimary ? '' : undefined}
                      data-testid={`antigravity-cloud-prompt-opt-${opt.index}`}
                      onClick={() => submitAction({ optionIndex: opt.index, cancel: false }, key, 'pointer')}
                    >
                      {escapeBidi(info.label)}
                    </CdsButton>
                  );
                })}
              </div>
            ) : (
              <div ref={actionsRef} className="flex items-center justify-end gap-sm">
                {prompt.escAllowed !== false && (
                  <CdsButton
                    size="sm"
                    variant="secondary"
                    busy={busy && busyAction === 'cancel'}
                    disabled={busy && busyAction !== 'cancel'}
                    onClick={() => submitAction({ cancel: true }, 'cancel', 'pointer')}
                  >
                    {t('Cancel')}
                  </CdsButton>
                )}
                {onOpenTerminal && (
                  <CdsButton
                    size="sm"
                    variant="primary"
                    data-approval-primary=""
                    data-testid="antigravity-cloud-prompt-terminal"
                    onClick={onOpenTerminal}
                  >
                    {t('Open terminal')}
                  </CdsButton>
                )}
              </div>
            )}
            {busy && <BusyAnnouncement />}
            <CloudApprovalAnnouncement identity={armKey} text={t('Sign in required: {action}', { action: titleRaw })} />
          </section>
        </div>
      </div>
    );
  }

  // F070, F072, R20, R33: Dedicated Question card (`ask_question`: single-select, multi-select checkboxes, Write-in textarea).
  if (prompt.kind === 'question') {
    const isMulti = prompt.multiSelect === true;
    const showDigits = isPanelActive && !escapeBlocked && !busy;
    const currentQuestionNum = Number.isInteger(prompt.questionCount) && prompt.questionCount > 1
      ? (Number.isInteger(prompt.questionIndex)
          ? Math.min(prompt.questionCount, Math.max(1, prompt.questionIndex + 1))
          : 1)
      : null;
    const progressPill = currentQuestionNum !== null
      ? (
        <span
          className="grid shrink-0 place-items-center rounded-full bg-warning px-sm text-caption tabular-nums text-warning"
          style={{ height: 'var(--cds-leading-body)' }}
        >
          {`${currentQuestionNum}/${prompt.questionCount}`}
        </span>
      )
      : null;

    const handleWriteInSubmit = () => {
      const trimmed = writeInText.trim();
      if (!trimmed || !writeIn || busy) return;
      submitAction({ optionIndex: writeIn.opt.index, text: trimmed, cancel: false }, 'write-in', 'keyboard');
    };

    const handleMultiSubmit = () => {
      submitAction({ submitMultiSelect: true }, 'multi-submit', 'pointer');
    };

    return (
      <div className="acv-prompt-dock" data-testid="antigravity-cloud-prompt-card" {...revealClickGuard(revealed)}>
        {watch}
        <div ref={landingEnabled ? setSlot : undefined} style={{ display: 'contents' }}>
          <section
            ref={cardRef}
            data-approval-presentation="card"
            data-approval-card-root=""
            data-approval-kind="question"
            role="group"
            aria-labelledby={titleId}
            aria-busy={busy || undefined}
            tabIndex={0}
            className={cdsClassNames(APPROVAL_CARD_SHELL, APPROVAL_CARD_OUTLINE, CARD_FOCUS_OUTLINE, 'gap-[12px] w-full')}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleCardKeyDown}
          >
            <ApprovalTitle
              leading={progressPill}
              trailing={terminalTrailing}
            >
              <span id={titleId} className={bidiPlaintext} data-approval-value="">{titleText}</span>
            </ApprovalTitle>
            {bodyContent && (
              <div ref={bodyRef} className={APPROVAL_CARD_BODY} {...scrollRegionProps(t('Request details'), bodyOverflow)}>
                {bodyContent}
              </div>
            )}
            <div className="flex flex-col overflow-hidden rounded-lg epitaxy-card-outline">
              {selectableItems.map((item, visualIdx) => {
                const opt = item.opt;
                const isSelected = isMulti
                  ? (Object.prototype.hasOwnProperty.call(localChecked, opt.index) ? localChecked[opt.index] : Boolean(opt.checked))
                  : (item.info.isWriteIn ? writeInOpen : Boolean(opt.selected));
                const optionLabel = escapeBidi(item.info.label);
                return (
                  <div
                    key={`${opt.index}-${opt.label}`}
                    data-testid={`antigravity-cloud-prompt-opt-${opt.index}`}
                    className="epitaxy-answer-option"
                  >
                    <QuestionOptionButton
                      option={{ label: optionLabel, description: opt.description ? escapeBidi(opt.description) : undefined }}
                      disabled={busy}
                      pressed={isSelected}
                      className={cdsClassNames(
                        'flex w-full items-start gap-md px-lg py-lg text-start',
                        isSelected ? selectedRowClass : 'hover:bg-fill-ghost-hover',
                      )}
                      textClassName="gap-xs"
                      descriptionClassName="text-body text-secondary"
                      lead={isMulti && !item.info.isWriteIn
                        ? <CdsCheckboxIndicator checked={isSelected} className={cdsCheckboxTopAlignClass} />
                        : <QuestionRadioMark checked={isSelected} className={cdsCheckboxTopAlignClass} />}
                      onMouseDown={preventAnswerMouseDown}
                      onClick={(e) => {
                        stopAnswerClick(e);
                        if (endsAnswerSelection(e) || busy) return;
                        if (item.info.isWriteIn) {
                          setWriteInOpen(true);
                          return;
                        }
                        if (isMulti) {
                          toggleMultiOption(opt.index, 'pointer');
                          return;
                        }
                        submitAction({ optionIndex: opt.index, cancel: false }, `opt-${opt.index}`, 'pointer');
                      }}
                    >
                      {showDigits && visualIdx < 9 && !item.info.persistent ? (
                        <span className="pointer-events-none flex shrink-0 self-center pointer-coarse:hidden">
                          <CdsShortcut keys={String(visualIdx + 1)} />
                        </span>
                      ) : null}
                    </QuestionOptionButton>
                  </div>
                );
              })}
            </div>
            {writeInOpen && writeIn && (
              <div className="flex flex-col gap-sm">
                <CdsTextArea
                  value={writeInText}
                  onChange={(e) => setWriteInText(e.target.value)}
                  disabled={busy}
                  rows={2}
                  aria-label={t('Write-in…')}
                  placeholder={t('Type your answer…')}
                  data-testid="antigravity-cloud-question-writein"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !isComposingEvent(e)) {
                      e.preventDefault();
                      handleWriteInSubmit();
                    }
                  }}
                />
              </div>
            )}
            <div ref={actionsRef} className="flex flex-wrap items-center justify-between gap-sm">
              <div>
                {(primaryDeny || prompt.escAllowed !== false) && (
                  <CdsButton
                    size="sm"
                    variant="secondary"
                    busy={busy && busyAction === (primaryDeny ? `opt-${primaryDeny.opt.index}` : 'cancel')}
                    disabled={busy && busyAction !== (primaryDeny ? `opt-${primaryDeny.opt.index}` : 'cancel')}
                    data-testid={primaryDeny ? `antigravity-cloud-prompt-opt-${primaryDeny.opt.index}` : 'antigravity-cloud-prompt-cancel'}
                    onClick={() => {
                      if (primaryDeny) submitAction({ optionIndex: primaryDeny.opt.index, cancel: false }, `opt-${primaryDeny.opt.index}`, 'pointer');
                      else submitAction({ cancel: true }, 'cancel', 'pointer');
                    }}
                  >
                    {primaryDeny ? escapeBidi(primaryDeny.info.label) : t('Cancel')}
                  </CdsButton>
                )}
              </div>
              <div className="flex items-center gap-sm">
                {writeInOpen && writeIn && (
                  <CdsButton
                    size="sm"
                    variant="primary"
                    data-approval-primary=""
                    busy={busy && busyAction === 'write-in'}
                    disabled={busy || !writeInText.trim()}
                    data-testid="antigravity-cloud-question-writein-submit"
                    onClick={handleWriteInSubmit}
                  >
                    {t('Submit')}
                  </CdsButton>
                )}
                {isMulti && !writeInOpen && (
                  <CdsButton
                    size="sm"
                    variant="primary"
                    data-approval-primary=""
                    busy={busy && busyAction === 'multi-submit'}
                    disabled={busy && busyAction !== 'multi-submit'}
                    data-testid="antigravity-cloud-question-submit"
                    onClick={handleMultiSubmit}
                  >
                    {t('Submit')}
                  </CdsButton>
                )}
              </div>
            </div>
            {busy && <BusyAnnouncement />}
            <CloudApprovalAnnouncement identity={armKey} text={t('Question: {action}', { action: titleRaw })} />
          </section>
        </div>
      </div>
    );
  }

  // Standard Approval / Trust card using official Claude Desktop v4 ApprovalActions + ApprovalTitle.
  const primaryKeycap = isPanelActive && !escapeBlocked ? 'cmd+enter' : undefined;

  const makeDecision = (item, { isDenySlot = false, isPrimary = false, isShifted = false } = {}) => {
    const key = `opt-${item.opt.index}`;
    const whole = escapeBidi(item.info.label);
    const short = item.info.shortLabel ? escapeBidi(item.info.shortLabel) : undefined;
    const label = short !== undefined && short !== whole
      ? <ApprovalAdaptiveLabel whole={whole} short={short} />
      : whole;
    return {
      key,
      label,
      variant: isPrimary && !isDenySlot ? 'primary' : 'secondary',
      ...(busy && busyAction === key ? { busy: true } : busy ? { held: true } : null),
      ...(isPrimary && !isDenySlot && primaryKeycap
        ? { shortcut: primaryKeycap, chordHintHidden: false }
        : isDenySlot && shortcutEnabled
          ? { shortcut: 'esc', chordHintHidden: true }
          : isShifted && shortcutEnabled
            ? { shortcut: 'cmd+shift+enter', chordHintHidden: true }
            : null),
      ...(item.info.persistent ? { persistent: true } : null),
      ...(item.info.tooltip ? { tooltip: escapeBidi(item.info.tooltip) } : null),
      onClick: () => submitAction({ optionIndex: item.opt.index, cancel: false }, key, 'pointer'),
      testId: `antigravity-cloud-prompt-opt-${item.opt.index}`,
    };
  };

  let denyDecision;
  if (denyFeedback && feedbackOpen && feedbackText.trim()) {
    denyDecision = {
      key: 'deny-feedback',
      label: t('Deny with feedback'),
      variant: 'secondary',
      ...(busy && busyAction === 'deny-feedback' ? { busy: true } : busy ? { held: true } : null),
      ...(shortcutEnabled ? { shortcut: 'esc', chordHintHidden: true } : null),
      onClick: () => submitAction({ optionIndex: denyFeedback.opt.index, text: feedbackText.trim(), cancel: false }, 'deny-feedback', 'pointer'),
      testId: `antigravity-cloud-prompt-opt-${denyFeedback.opt.index}`,
    };
  } else if (primaryDeny) {
    denyDecision = makeDecision(primaryDeny, { isDenySlot: true, isPrimary: false });
  } else if (denyFeedback) {
    // R21: When only a feedback deny option exists and feedback input is closed/empty, clicking opens/focuses
    // the feedback field instead of stranding the CLI on an empty text prompt.
    denyDecision = {
      key: `opt-${denyFeedback.opt.index}`,
      label: t('Deny with feedback'),
      variant: 'secondary',
      ...(busy ? { held: true } : null),
      ...(denyFeedback.info.tooltip ? { tooltip: escapeBidi(denyFeedback.info.tooltip) } : null),
      onClick: () => {
        if (!feedbackOpen) setFeedbackOpen(true);
        else feedbackInputRef.current?.focus?.();
      },
      testId: `antigravity-cloud-prompt-opt-${denyFeedback.opt.index}`,
    };
  } else {
    denyDecision = {
      key: 'cancel',
      label: t('Cancel'),
      variant: 'secondary',
      ...(busy && busyAction === 'cancel' ? { busy: true } : busy ? { held: true } : null),
      ...(shortcutEnabled && prompt.escAllowed !== false ? { shortcut: 'esc', chordHintHidden: true } : null),
      disabled: prompt.escAllowed === false,
      onClick: () => submitAction({ cancel: true }, 'cancel', 'pointer'),
      testId: 'antigravity-cloud-prompt-cancel',
    };
  }

  const excludedFromAllows = new Set([primaryDeny, denyFeedback].filter(Boolean));
  const allowItems = classified.filter((item) => !excludedFromAllows.has(item));
  const allowDecisions = allowItems.map((item) => makeDecision(item, {
    isDenySlot: false,
    isPrimary: item === primaryAllow,
    isShifted: item === persistentAllow && item !== primaryAllow,
  }));

  const locale = String(getLocale() || '').toLowerCase();
  const hasLongUnshortenedAllow = allowItems.some((item) => !item.info.shortLabel && item.info.label.length > 34);
  const stackNarrow = allowDecisions.length > 3 || hasLongUnshortenedAllow;
  const tightClass = allowDecisions.length >= 3 || !locale.startsWith('en')
    ? 'epitaxy-approval-tight-lg'
    : allowItems.some((item) => item.info.isAllowSession || item.info.isAllowPersistent)
      ? 'epitaxy-approval-tight-md'
      : 'epitaxy-approval-tight-sm';

  const feedbackLead = primaryDeny && denyFeedback && !feedbackOpen
    ? (
      <button
        type="button"
        className="sac-feedback-toggle"
        disabled={busy}
        data-testid="antigravity-cloud-prompt-add-feedback"
        onClick={() => setFeedbackOpen(true)}
      >
        {t('Add feedback')}
      </button>
    )
    : null;

  const titleElement = (
    <ApprovalTitle
      leading={<CdsIcon name={prompt.kind === 'trust' ? 'Lock' : 'LockShield'} size="sm" className="mt-0.5 shrink-0 text-secondary" />}
      trailing={terminalTrailing}
    >
      <span id={titleId} data-approval-value="">{titleText}</span>
    </ApprovalTitle>
  );

  return (
    <div className="acv-prompt-dock" data-testid="antigravity-cloud-prompt-card" {...revealClickGuard(revealed)}>
      {watch}
      <div ref={landingEnabled ? setSlot : undefined} style={{ display: 'contents' }}>
        <section
          ref={cardRef}
          data-approval-presentation="card"
          data-approval-card-root=""
          data-approval-kind={prompt.kind || 'approval'}
          role="group"
          aria-labelledby={titleId}
          aria-busy={busy || undefined}
          tabIndex={0}
          className={cdsClassNames(APPROVAL_CARD_SHELL, APPROVAL_CARD_OUTLINE, CARD_FOCUS_OUTLINE, 'gap-[16px] w-full')}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={handleCardKeyDown}
        >
          {!shortViewport && titleElement}
          {(bodyContent || shortViewport) && (
            <div ref={bodyRef} className={APPROVAL_CARD_BODY} {...scrollRegionProps(t('Request details'), bodyOverflow)}>
              {shortViewport && titleElement}
              {bodyContent}
            </div>
          )}
          {feedbackOpen && denyFeedback && (
            <div className="sac-feedback">
              <textarea
                ref={feedbackInputRef}
                rows={2}
                value={feedbackText}
                disabled={busy}
                placeholder={t('Tell the agent what to do differently…')}
                aria-label={t('Feedback')}
                data-testid="antigravity-cloud-prompt-feedback-input"
                onChange={(e) => setFeedbackText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !isComposingEvent(e)) {
                    e.preventDefault();
                    e.stopPropagation();
                    if (feedbackText.trim()) {
                      submitAction({ optionIndex: denyFeedback.opt.index, text: feedbackText.trim(), cancel: false }, 'deny-feedback', 'keyboard');
                    }
                  } else if (e.key === 'Escape' && !isComposingEvent(e)) {
                    e.preventDefault();
                    e.stopPropagation();
                    setFeedbackOpen(false);
                  }
                }}
              />
            </div>
          )}
          <ApprovalActions
            actionsRef={actionsRef}
            className={cdsClassNames('epitaxy-approval-footer', stackNarrow && 'epitaxy-approval-actions', tightClass)}
            armKey={armKey}
            deny={denyDecision}
            allows={allowDecisions}
            hideHintsAfterFrameFocus
            endDecisions={feedbackLead ? { lead: feedbackLead } : undefined}
          />
          {busy && <BusyAnnouncement />}
          <CloudApprovalAnnouncement identity={armKey} text={t('Permission request: {action}', { action: titleRaw })} />
        </section>
      </div>
    </div>
  );
}

/**
 * Composer stand-in band rendered in place of the composer when a Cloud session has ended.
 * Matches Claude Desktop's `SourceArchivedBanner` (`ChatComposerBand icon={null}`, `CdsButton busy={restarting}`,
 * secondary + ghost actions, surfacing `session.error` and `session.signal`, and passing `session` to `onStartNew`).
 */
export function CloudSessionEndedBanner({ session, restarting = false, onRestart = null, onStartNew = null }) {
  const endedCopy = session?.error
    ? t('This cloud session ended: {error}', { error: localizeCloudErrorText(session.error) })
    : session?.signal
      ? t('This cloud session has ended ({signal}).', { signal: session.signal })
      : Number.isInteger(session?.exitCode) && session.exitCode !== 0
        ? t('This cloud session has ended (code {code}).', { code: session.exitCode })
        : t('This cloud session has ended.');

  const action = (
    <>
      {onRestart && (
        <CdsButton
          variant="secondary"
          busy={restarting}
          aria-label={restarting ? t('Restarting…') : undefined}
          onClick={() => onRestart(session?.id, { continueLatest: false })}
          data-testid="antigravity-cloud-restart"
        >
          {t('Restart')}
        </CdsButton>
      )}
      {onStartNew && (
        <CdsButton
          variant="ghost"
          disabled={restarting}
          onClick={() => onStartNew(session)}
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
        <span aria-atomic="true">{endedCopy}</span>
        {restarting && <span role="status" className="sr-only">{t('Restarting…')}</span>}
      </ChatComposerBand>
    </div>
  );
}

/**
 * Native right-side `TileLayout` PTY terminal pane for live `agy --remote-agent` interaction
 * with full `SourceTerminalPane` parity: Find (`⌘F`), view settings menu, reduced-motion,
 * color policy, copy-on-select, right-click context menu, selection Attach action,
 * restart reset/re-attach, limited-PTY note, idle cursor, and exited/error EmptyState covers.
 */
// xterm buffers writes asynchronously. Queue CAN + RIS behind any old
// output and before the new replay, including a restart with empty output.
export function queueCloudTerminalReset(term) {
  term.write('\x18\x1bc');
}

export function CloudTerminalPane({
  sessionId,
  startedAt = null,
  status = 'running',
  exitCode = null,
  signal = null,
  sessionError = null,
  limited = false,
  restarting = false,
  cloudApi,
  title = null,
  pickerHint = null,
  onDismissPickerHint = null,
  error = '',
  onDismissError,
  onOpenExternal,
  onError,
  onRestart = null,
  onAttachSelection = null,
  focusRequest = null,
  headerCenter = null,
  controls = null,
  onBackToChat = null,
}) {
  const paneWindowHeader = usePaneWindowHeaderProps();
  const paneTitle = title || t('Terminal');
  const appearance = useAppearance();
  const codeThemes = useCodeThemes();
  const reducedMotion = useReducedMotion();
  const viewSettingsStore = terminalViewSettings();
  const viewSettings = useSyncExternalStore(
    viewSettingsStore.subscribe,
    viewSettingsStore.getSnapshot,
    viewSettingsStore.getSnapshot,
  );
  const viewOptions = useMemo(
    () => terminalViewOptions(viewSettings, reducedMotion),
    [viewSettings, reducedMotion],
  );
  const viewOptionsRef = useRef(viewOptions);
  viewOptionsRef.current = viewOptions;

  const [themeColors, setThemeColors] = useState(null);
  const [surface, setSurface] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [xtermReady, setXtermReady] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [selectionAnchor, setSelectionAnchor] = useState(null);
  const [bodySelection, setBodySelection] = useState('');
  const [attachedAnnouncement, setAttachedAnnouncement] = useState(0);

  const paneRef = useRef(null);
  const bodyRef = useRef(null);
  const hostRef = useRef(null);
  const termRef = useRef(null);
  const fitRef = useRef(null);
  const viewRef = useRef(null);
  const findRef = useRef(null);
  const coverButtonRef = useRef(null);
  const searchSelectingRef = useRef(false);
  const pendingFocusRef = useRef(false);
  const findOpenRef = useRef(findOpen);
  findOpenRef.current = findOpen;
  const exited = status === 'exited';
  const exitedRef = useRef(exited);
  exitedRef.current = exited;
  const loadErrorRef = useRef(loadError);
  loadErrorRef.current = loadError;
  const startedAtRef = useRef(startedAt);
  startedAtRef.current = startedAt;
  const restartHandlerRef = useRef(null);
  const lastSentSizeRef = useRef({ cols: 0, rows: 0 });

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

  const focusTerminal = useCallback(() => {
    if (coverButtonRef.current?.isConnected) {
      coverButtonRef.current.focus({ preventScroll: true });
    } else {
      termRef.current?.focus();
    }
  }, []);

  const handlersRef = useRef({});
  handlersRef.current = {
    openExternal: onOpenExternal,
    onError,
    findKey: (action) => {
      if (exited || loadError) return;
      if (action === 'find') {
        setFindOpen(true);
        findRef.current?.focus();
      } else {
        findRef.current?.step(action === 'find-next');
      }
    },
    attach: (text) => {
      if (!onAttachSelection || typeof text !== 'string' || !text.trim()) return false;
      onAttachSelection(terminalAttachmentText(terminalSelectionText(text)), { label: paneTitle });
      termRef.current?.clearSelection();
      setSelectionAnchor(null);
      setAttachedAnnouncement(Date.now());
      return true;
    },
    attachVisible: (term) => {
      if (!attachVisibleTerminalOutput(term, onAttachSelection ? handlersRef.current.attach : null) && term.hasSelection()) {
        setSelectionAnchor(null);
      }
    },
  };

  useEffect(() => {
    if (!consumeTerminalFocusRequest(focusRequest, sessionId ? `cloud:${sessionId}` : 'cloud')) return;
    if (termRef.current || coverButtonRef.current?.isConnected) {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(focusTerminal);
      else focusTerminal();
    } else {
      pendingFocusRef.current = true;
    }
  }, [focusRequest, sessionId, focusTerminal]);

  useEffect(() => {
    setFindOpen(false);
  }, [sessionId, startedAt]);

  useEffect(() => {
    if (exited || loadError) setFindOpen(false);
  }, [exited, loadError]);

  useEffect(() => {
    const node = paneRef.current;
    if (!node) return undefined;
    const onFindCommand = (event) => {
      if (!viewRef.current || viewRef.current.closed || exited || loadError) return;
      event.preventDefault();
      handlersRef.current.findKey(
        event.detail?.kind === 'find-open'
          ? 'find'
          : event.detail?.forward
            ? 'find-next'
            : 'find-previous',
      );
    };
    node.addEventListener('terminal-find-command', onFindCommand);
    return () => node.removeEventListener('terminal-find-command', onFindCommand);
  }, [exited, loadError]);

  useEffect(() => {
    const container = hostRef.current;
    if (!sessionId || !container || !cloudApi) return undefined;

    let disposed = false;
    let term = null;
    let fitAddon = null;
    let searchAddon = null;
    let webglAddon = null;
    let resizeObserver = null;
    let rafId = 0;
    let unsubEvent = null;
    let dataSub = null;
    let disposeCopyEvent = null;
    let disposeCopyOnSelect = null;
    let disposeColorPolicy = null;
    let stopSelection = null;
    let activeGeneration = null;
    let activeStartedAt = Number.isFinite(startedAtRef.current) ? startedAtRef.current : null;
    let attachToken = 0;
    lastSentSizeRef.current = { cols: 0, rows: 0 };

    setXtermReady(false);

    const isHostVisible = () => {
      const el = hostRef.current;
      return Boolean(el && el.isConnected && !el.hidden && el.clientWidth > 0 && el.clientHeight > 0);
    };

    const syncResize = () => {
      if (disposed || !fitAddon || !term || !isHostVisible()) return;
      try {
        fitAddon.fit();
        if (
          term.cols > 0
          && term.rows > 0
          && (term.cols !== lastSentSizeRef.current.cols || term.rows !== lastSentSizeRef.current.rows)
        ) {
          lastSentSizeRef.current = { cols: term.cols, rows: term.rows };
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
          minimumContrastRatio: MINIMUM_CONTRAST_RATIO,
          fontFamily: terminalFont(appearance.codeFont),
          fontSize: terminalFontSize(appearance.rootFontPx),
          theme: resolvedThemeRef.current,
          ...viewOptionsRef.current,
        });

        disposeColorPolicy = installTerminalColorPolicy(term);
        fitAddon = new mods.FitAddon();
        searchAddon = new mods.SearchAddon({ highlightLimit: 1000 });
        const unicodeAddon = new mods.Unicode11Addon();
        const linksAddon = new mods.WebLinksAddon((event, uri) => {
          if (terminalLinkBlocked(term, event)) return;
          event.preventDefault?.();
          if (isSafeExternalHttpUrl(uri)) handlersRef.current.openExternal?.(uri);
        });

        term.loadAddon(fitAddon);
        term.loadAddon(searchAddon);
        term.loadAddon(unicodeAddon);
        term.loadAddon(linksAddon);
        try { term.unicode.activeVersion = '11'; } catch {}

        // Pass ⌘J / ⌃` through to the window terminal toggle handler; close Find on Escape without
        // forwarding `\x1b` to the PTY (R26), while leaving Escape alone for BubbleTea pickers when Find is closed.
        term.attachCustomKeyEventHandler((event) => {
          if (event.key === 'Escape' && !isComposingEvent(event) && findOpenRef.current) {
            if (event.type === 'keydown') {
              event.preventDefault();
              event.stopPropagation();
              setFindOpen(false);
              focusTerminal();
            }
            return false;
          }
          if (isTerminalToggle(event)) return false;
          if (routeTerminalKey(event, term, (text) => navigator.clipboard?.writeText(text).catch(() => {}))) {
            return false;
          }
          const action = terminalKeyAction(event, { bufferType: term.buffer.active.type, mac: isMacPlatform() });
          if (!action) return true;
          if (action === 'toggle') return false;
          event.preventDefault();
          event.stopPropagation();
          if (action === 'clear') {
            term.clearSelection();
            term.clear();
          } else if (action === 'select-all') {
            term.selectAll();
          } else if (action === 'attach-selection') {
            if (!event.repeat) handlersRef.current.attachVisible?.(term);
          } else if (action === 'find') {
            handlersRef.current.findKey?.('find');
          } else if (action === 'find-next' || action === 'find-previous') {
            handlersRef.current.findKey?.(action);
          } else if (KEY_SEQUENCES[action]) {
            cloudApi.write(sessionId, KEY_SEQUENCES[action]);
          }
          return false;
        });

        hostRef.current.replaceChildren();
        term.open(hostRef.current);
        disposeCopyEvent = installTerminalCopyEvent(term, hostRef.current);
        disposeCopyOnSelect = installTerminalCopyOnSelect(term, hostRef.current, {
          enabled: () => viewSettingsStore.getSnapshot().copyOnSelect,
          writeText: (text) => navigator.clipboard?.writeText?.(text).catch(() => {}),
          mac: isMacPlatform(),
        });
        if (bodyRef.current) {
          stopSelection = observeTerminalSelection(term, bodyRef.current, {
            onChange: setSelectionAnchor,
            suppressed: () => searchSelectingRef.current,
          });
        }
        termRef.current = term;
        fitRef.current = fitAddon;
        viewRef.current = { term, search: searchAddon, fit: fitAddon, closed: false };
        setXtermReady(true);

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
        if (isHostVisible()) {
          try { fitAddon.fit(); } catch {}
        }

        dataSub = term.onData((data) => {
          if (!disposed) cloudApi.write(sessionId, data);
        });

        let attached = false;
        const buffered = [];

        const attachStream = async () => {
          const myToken = ++attachToken;
          attached = false;
          buffered.length = 0;
          const visible = isHostVisible();
          if (visible) {
            try { fitAddon?.fit(); } catch {}
          }
          const attachParams = visible && term.cols > 0 && term.rows > 0
            ? { id: sessionId, cols: term.cols, rows: term.rows }
            : { id: sessionId };
          if (visible && term.cols > 0 && term.rows > 0) {
            lastSentSizeRef.current = { cols: term.cols, rows: term.rows };
          }
          const res = await cloudApi.call('attach', attachParams);
          if (disposed || myToken !== attachToken) return;
          const attachedSeq = Number.isFinite(res?.seq) ? res.seq : 0;
          if (Number.isFinite(res?.generation)) activeGeneration = res.generation;
          if (Number.isFinite(res?.startedAt)) {
            activeStartedAt = activeStartedAt === null ? res.startedAt : Math.max(activeStartedAt, res.startedAt);
          }
          if (res?.scrollback) term.write(res.scrollback);
          attached = true;
          for (const chunk of buffered.splice(0)) {
            if (activeGeneration !== null && Number.isFinite(chunk.generation) && chunk.generation < activeGeneration) continue;
            if (chunk.seq === null || chunk.seq > attachedSeq) {
              term.write(chunk.data);
            }
          }
          if (pendingFocusRef.current) {
            pendingFocusRef.current = false;
            const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
            const focusInOtherControl = Boolean(
              activeEl
              && activeEl !== document.body
              && activeEl !== document.documentElement
              && !paneRef.current?.contains?.(activeEl)
              && activeEl.closest?.(`${CARD_HOTKEY_EDITORS}, ${CARD_HOTKEY_OWNERS}`),
            );
            if (!exitedRef.current && !loadErrorRef.current && !findOpenRef.current && !focusInOtherControl) {
              term.focus();
            }
          }
        };

        restartHandlerRef.current = (nextStartedAt) => {
          if (disposed || !term) return;
          if (Number.isFinite(nextStartedAt) && activeStartedAt !== null && nextStartedAt <= activeStartedAt) {
            return;
          }
          if (Number.isFinite(nextStartedAt)) activeStartedAt = nextStartedAt;
          queueCloudTerminalReset(term);
          void attachStream().catch(() => {});
        };

        unsubEvent = cloudApi.onEvent((event) => {
          if (disposed || !event || event.id !== sessionId) return;
          // F075, R26: Re-attach & reset xterm cleanly in place (preserving WebGL context) on PTY restart.
          const eventStartedAt = Number.isFinite(event.session?.startedAt)
            ? event.session.startedAt
            : (Number.isFinite(event.startedAt) ? event.startedAt : null);
          const sessionRestarted = event.kind === 'session'
            && eventStartedAt !== null
            && activeStartedAt !== null
            && eventStartedAt > activeStartedAt;
          if (event.kind === 'session' && activeStartedAt === null && eventStartedAt !== null) {
            activeStartedAt = eventStartedAt;
          }
          if (Number.isFinite(event.generation) && activeGeneration !== null && event.generation < activeGeneration) return;
          if (event.kind === 'restarted' || sessionRestarted) {
            if (Number.isFinite(event.generation)) activeGeneration = event.generation;
            if (eventStartedAt !== null) activeStartedAt = eventStartedAt;
            queueCloudTerminalReset(term);
            void attachStream().catch(() => {});
            return;
          }
          if (event.kind === 'output' && typeof event.data === 'string') {
            if (attached) {
              term.write(event.data);
            } else {
              buffered.push({
                data: event.data,
                seq: Number.isFinite(event.seq) ? event.seq : null,
                generation: Number.isFinite(event.generation) ? event.generation : null,
              });
            }
          }
        });

        await attachStream();
        if (disposed) return;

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
          handlersRef.current.onError?.(msg);
        }
      }
    })();

    return () => {
      disposed = true;
      restartHandlerRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      stopSelection?.();
      unsubEvent?.();
      dataSub?.dispose?.();
      disposeCopyEvent?.();
      disposeCopyOnSelect?.();
      disposeColorPolicy?.dispose?.();
      try { webglAddon?.dispose(); } catch {}
      try { term?.dispose(); } catch {}
      if (viewRef.current?.term === term) {
        viewRef.current.closed = true;
        viewRef.current = null;
      }
      if (termRef.current === term) termRef.current = null;
      if (fitRef.current === fitAddon) fitRef.current = null;
      setXtermReady(false);
    };
  }, [sessionId, cloudApi, retryAttempt]);

  // R26: Handle prop-driven `startedAt` changes in place without tearing down xterm/WebGL or double-attaching.
  useEffect(() => {
    if (Number.isFinite(startedAt)) {
      restartHandlerRef.current?.(startedAt);
    }
  }, [startedAt]);

  // F088, F100, R26: Propagate theme, font, and view settings reactively AND notify PTY only when visible & size changed.
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    term.options.theme = resolvedTheme;
    term.options.fontFamily = terminalFont(appearance.codeFont);
    term.options.fontSize = terminalFontSize(appearance.rootFontPx);
    term.options.cursorStyle = viewOptions.cursorStyle;
    term.options.cursorBlink = viewOptions.cursorBlink;
    term.options.scrollback = viewOptions.scrollback;
    const hostEl = hostRef.current;
    if (!hostEl || !hostEl.isConnected || hostEl.hidden || hostEl.clientWidth <= 0 || hostEl.clientHeight <= 0) {
      return;
    }
    try {
      fitRef.current?.fit();
      if (
        cloudApi
        && sessionId
        && term.cols > 0
        && term.rows > 0
        && (term.cols !== lastSentSizeRef.current.cols || term.rows !== lastSentSizeRef.current.rows)
      ) {
        lastSentSizeRef.current = { cols: term.cols, rows: term.rows };
        void cloudApi.call('resize', { id: sessionId, cols: term.cols, rows: term.rows }).catch(() => {});
      }
    } catch {}
  }, [resolvedTheme, appearance.codeFont, appearance.rootFontPx, viewOptions, cloudApi, sessionId]);

  const exitedBody = sessionError
    ? localizeCloudErrorText(sessionError)
    : signal
      ? t('This cloud session has ended ({signal}).', { signal })
      : Number.isInteger(exitCode) && exitCode !== 0
        ? t('This cloud session has ended (code {code}).', { code: exitCode })
        : t('This cloud session has ended.');

  const headerControls = React.isValidElement(controls)
    ? React.cloneElement(controls, {
        menuSections: terminalViewMenu(viewSettings, viewSettingsStore.set, reducedMotion),
      })
    : controls;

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
        {headerControls}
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
          {(onBackToChat || onDismissPickerHint) && (
            <span className="acv-terminal-picker-hint-actions">
              {onBackToChat && (
                <CdsButton size="xs" variant="secondary" onClick={onBackToChat}>
                  {t('Back to Chat')}
                </CdsButton>
              )}
              {onDismissPickerHint && (
                <CdsButton size="xs" variant="ghost" iconOnly icon="X" aria-label={t('Dismiss')} onClick={onDismissPickerHint} />
              )}
            </span>
          )}
        </div>
      )}
      {error && (
        <div className="acv-terminal-error">
          <SourceComposerError message={error} onDismiss={onDismissError} />
        </div>
      )}
      <div
        ref={bodyRef}
        className="acv-body group/terminal"
        data-exited={exited || undefined}
        style={resolvedTheme?.background ? { backgroundColor: resolvedTheme.background } : undefined}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !isComposingEvent(event) && findOpen) {
            event.preventDefault();
            event.stopPropagation();
            setFindOpen(false);
            focusTerminal();
          }
        }}
      >
        {limited && !exited && (
          <p className="stp-note" role="note" data-testid="antigravity-cloud-terminal-limited">
            {t('Limited terminal: the terminal module couldn’t load, so the window size can’t change while a program runs.')}
          </p>
        )}
        <RowContextMenu
          onContextMenu={(event) => {
            const term = termRef.current;
            if (!term || exited || loadError) {
              event.preventDefault();
              return;
            }
            setBodySelection(term.getSelection() || '');
          }}
          trigger={(
            <div
              ref={hostRef}
              className="acv-xterm-mount"
              data-ccd-terminal=""
              hidden={exited || !!loadError || undefined}
              onContextMenu={(event) => {
                const term = termRef.current;
                if (term && terminalOwnsContextMenu(term, event.nativeEvent)) event.preventDefault();
              }}
            />
          )}
        >
          {onAttachSelection && bodySelection.trim() && (
            <>
              <CdsContextMenu.Item
                shortcut={commandShortcut('attachTerminalOutput', true)}
                onClick={() => handlersRef.current.attach(bodySelection)}
              >
                {t('Attach selection as context')}
              </CdsContextMenu.Item>
              <CdsContextMenu.Separator />
            </>
          )}
          <CdsContextMenu.Item
            shortcut={clipboardChord('c')}
            disabled={!bodySelection}
            onClick={() => {
              const text = terminalSelectionText(bodySelection);
              void navigator.clipboard?.writeText?.(text).catch(() => {});
            }}
          >
            {t('Copy')}
          </CdsContextMenu.Item>
          <CdsContextMenu.Item
            shortcut={clipboardChord('v')}
            onClick={() => {
              const term = termRef.current;
              if (!term) return;
              term.focus();
              Promise.resolve(navigator.clipboard?.readText?.()).then(
                (text) => { if (typeof text === 'string' && text) term.paste(text); },
                () => { try { document.execCommand('paste'); } catch {} },
              );
            }}
          >
            {t('Paste')}
          </CdsContextMenu.Item>
          <CdsContextMenu.Separator />
          <CdsContextMenu.Item
            shortcut={isMacPlatform() ? 'cmd+a' : undefined}
            onClick={() => termRef.current?.selectAll()}
          >
            {t('Select all')}
          </CdsContextMenu.Item>
          <CdsContextMenu.Separator />
          <CdsContextMenu.Item
            onClick={() => {
              const term = termRef.current;
              if (!term) return;
              term.clearSelection();
              term.clear();
            }}
          >
            {t('Clear terminal')}
          </CdsContextMenu.Item>
        </RowContextMenu>
        {selectionAnchor && !selectionAnchor.offscreen && onAttachSelection && !exited && !loadError && (
          <TerminalSelectionAction
            anchor={selectionAnchor}
            onAttach={() => handlersRef.current.attach(termRef.current?.getSelection() || '')}
          />
        )}
        <span className="sr-only" role="status" aria-live="polite">
          {attachedAnnouncement ? t('Terminal output attached to chat') : ''}
        </span>
        {findOpen && !exited && !loadError && (
          <SourceTerminalFind
            ref={findRef}
            selectionSuppressed={searchSelectingRef}
            view={viewRef}
            onClose={() => {
              setFindOpen(false);
              focusTerminal();
            }}
          />
        )}
        {!xtermReady && !exited && !loadError && (
          <TerminalIdleCursor
            color={resolvedTheme?.cursor ?? resolvedTheme?.foreground}
            fontFamily={terminalFont(appearance.codeFont)}
            fontSize={terminalFontSize(appearance.rootFontPx)}
            className="absolute"
            style={{ top: 'var(--cds-pad-md)', left: 'var(--cds-pad-md)' }}
            data-testid="cloud-terminal-idle-cursor"
          />
        )}
        {exited && !loadError && (
          <div className="stp-overlay" data-terminal-exited="" data-testid="antigravity-cloud-terminal-exited">
            <EmptyState
              icon="CloudSlash"
              title={t('Cloud session ended')}
              body={exitedBody}
              actions={onRestart ? (
                <CdsButton
                  ref={coverButtonRef}
                  size="sm"
                  variant="secondary"
                  busy={restarting}
                  aria-label={restarting ? t('Restarting…') : undefined}
                  onClick={() => onRestart(sessionId, { continueLatest: false })}
                  data-testid="antigravity-cloud-terminal-restart"
                >
                  {t('Restart session')}
                </CdsButton>
              ) : undefined}
            />
          </div>
        )}
        {loadError && (
          <div className="stp-overlay" data-testid="antigravity-cloud-terminal-error">
            <EmptyState
              role="alert"
              icon="Warning"
              title={t('Couldn’t load the terminal')}
              body={localizeCloudErrorText(loadError)}
              actions={(
                <CdsButton
                  ref={coverButtonRef}
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setLoadError(null);
                    setRetryAttempt((n) => n + 1);
                  }}
                  data-testid="antigravity-cloud-terminal-retry"
                >
                  {t('Retry')}
                </CdsButton>
              )}
            />
          </div>
        )}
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
  permission = null,
  draft = '',
  setDraft,
  textarea,
  sending = false,
  stopping = false,
  isPanelActive = true,
  escapeClaimed = false,
  menuKind = null,
  queuedCount = 0, // eslint-disable-line no-unused-vars -- exposed for caller parity
  onQueueMessage = null,
  onEmptyArrowUp = null,
  onOpenExternal = null,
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
  const toasts = useSourceToasts();
  const latestDraftRef = useRef(draft);
  latestDraftRef.current = draft;

  const hasPendingPrompt = Boolean(snapshot?.pendingPrompt || snapshot?.livePicker);
  const isRunning = session?.status === 'running';
  const sessionId = session?.id ?? null;
  const locale = getLocale();

  const mentionActions = useMemo(
    () => ({
      onOpenLink: (url) => {
        if (isSafeExternalHttpUrl(url)) onOpenExternal?.(url);
      },
    }),
    [onOpenExternal],
  );

  // F021, F136 + Frozen Contract #13: Inline `/` menu backed by Track B's `cloudSlashCommandItems` / `CLOUD_SLASH_CATALOG`.
  const cloudCommandContext = useMemo(
    () => ({
      cloudOnly: true,
      cloudCommands: cloudSlashCommandItems({ includeInteractive: true }),
    }),
    [locale], // eslint-disable-line react-hooks/exhaustive-deps -- re-localize command copy on locale change
  );

  const handleCloudCommand = useCallback((cmd) => {
    if (!sessionId || !isRunning || hasPendingPrompt) return;
    const raw = typeof cmd === 'string'
      ? cmd
      : typeof cmd?.command === 'string'
        ? cmd.command
        : typeof cmd?.name === 'string'
          ? `/${cmd.name.replace(/^\//, '')}`
          : '';
    const clean = raw.trim();
    if (!clean) return;
    onSendPrompt?.(sessionId, clean, { clearDraft: true });
  }, [sessionId, isRunning, hasPendingPrompt, onSendPrompt]);

  const handleAttachmentBlocked = useCallback(() => {
    toasts?.add?.(t('Attachments are only available in local sessions.'), { variant: 'neutral' });
  }, [toasts]);

  const handlePasteCapture = useCallback((event) => {
    const files = event.clipboardData?.files;
    if (files && files.length > 0) {
      const hasPlainText = Boolean(event.clipboardData?.getData?.('text/plain'));
      if (!hasPlainText) {
        event.preventDefault();
        event.stopPropagation();
        handleAttachmentBlocked();
      }
    }
  }, [handleAttachmentBlocked]);

  const handleDragOverCapture = useCallback((event) => {
    if (event.dataTransfer?.types?.includes?.('Files')) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'none';
    }
  }, []);

  const handleDropCapture = useCallback((event) => {
    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      event.preventDefault();
      event.stopPropagation();
      handleAttachmentBlocked();
    }
  }, [handleAttachmentBlocked]);

  if (!session) return null;

  const cloudResponding = isRunning && (snapshot?.responding ?? session.responding ?? false);
  const cloudAgentState = snapshot?.agentState ?? session.agentState ?? 'initializing';
  const cloudHasTurn = (snapshot?.items?.length ?? 0) > 0;
  // Only show Stop interrupt button for active turns, never during initial connection boot or while blocked on approval.
  const cloudRunning =
    cloudResponding &&
    !hasPendingPrompt &&
    (cloudHasTurn || ['working', 'tool_use', 'reviewing'].includes(cloudAgentState));

  const resolvedCloudModel = resolveCloudComposerModel(session.model, models, fallbackModel, fallbackEffort);
  // F022: Provide non-null fallback model object while running so Model pill stays clickable before telemetry arrives.
  const cloudModel = resolvedCloudModel.model ?? (isRunning
    ? { model: '', displayName: t('Default model'), supportedReasoningEfforts: [] }
    : null);
  const cloudEffort = resolvedCloudModel.effort;

  // F022, R30: Reflect real launched/active permission mode (never leaking unsupported `auto`).
  const rawCloudPermission = permission ?? session.permission ?? inferCloudPermissionFromArgs(session.args) ?? 'default';
  const effectiveCloudPermission = rawCloudPermission === 'auto' ? 'default' : rawCloudPermission;

  const blockedHint = snapshot?.livePicker ? t('Finish the selection in the terminal first.') : t('Respond to the prompt above first.');
  const cloudAddMenu = menuKind === 'add' ? (
    <ChatAddMenuItems
      entries={cloudAddMenuEntries({
        sessionActive: true,
        slashDisabled: hasPendingPrompt,
        slashDisabledReason: hasPendingPrompt ? blockedHint : undefined,
        onClose: onCloseMenu,
        onRunCommand: (cmd) => {
          if (!session || hasPendingPrompt) return;
          onSendPrompt?.(session.id, cmd, { clearDraft: false });
        },
      })}
    />
  ) : null;

  const canQueue = isRunning && !hasPendingPrompt && typeof onQueueMessage === 'function';
  const connectingHint = hasPendingPrompt
    ? blockedHint
    : (cloudRunning && !canQueue ? t('Wait for Cloud to finish, or press Esc to stop.') : undefined);

  return (
    <CdsCoreRoot font={cdsCoreFont} platform="desktop" experimental={codePaneExperimental} className="contents">
      <div
        className="contents"
        onPasteCapture={handlePasteCapture}
        onDragOverCapture={handleDragOverCapture}
        onDropCapture={handleDropCapture}
      >
        <SourceComposer
          showContext={false}
          showPet={false}
          commandScope={`cloud:${session.id}`}
          commandContext={cloudCommandContext}
          onCommand={handleCloudCommand}
          mentionActions={mentionActions}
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
          onSubmit={({ priority, text } = {}) => {
            // Canonical Contract #16 & F025: resolve live committed text so dictation stopForSend() never drops final words.
            const raw = typeof text === 'string'
              ? text
              : (typeof textarea?.current?.value === 'string' ? textarea.current.value : latestDraftRef.current);
            const clean = raw.trim();
            if (!clean || !session || !isRunning || hasPendingPrompt) return undefined;
            if ((cloudRunning || sending) && canQueue) {
              return onQueueMessage(session.id, clean, { priority });
            }
            return onSendPrompt?.(session.id, clean, { clearDraft: true, priority });
          }}
          onStop={() => { if (session) onInterrupt?.(session.id); }}
          running={cloudRunning}
          sending={sending}
          stopping={stopping}
          editable={isRunning}
          canSubmit={isRunning && !hasPendingPrompt}
          permissionDisabled={hasPendingPrompt}
          modelDisabled={hasPendingPrompt}
          connectingHint={connectingHint}
          queueEnabled={canQueue}
          holdWhileSending={sending && canQueue}
          onEmptyArrowUp={onEmptyArrowUp}
          isPanelActive={isPanelActive}
          escapeClaimed={escapeClaimed || hasPendingPrompt}
          menuKind={menuKind}
          modelOpen={menuKind === 'model'}
          permissionOpen={menuKind === 'permission'}
          codeAddMenu={cloudAddMenu}
          rowFacts={<CloudComposerRowFacts session={session} snapshot={snapshot} />}
          environmentName={session.environmentName}
          environmentKind="cloud"
          environmentMenu={false}
          model={cloudModel}
          effort={cloudEffort}
          permission={effectiveCloudPermission}
          permissionChipLabel={effectiveCloudPermission === 'default' ? t('Permissions') : null}
          onMenu={(kind, anchor, data, entry) => {
            if (!session) return;
            if (kind === 'usage' || kind === 'add') {
              onOpenMenu?.(kind, anchor, data, entry);
              return;
            }
            // F019: Never trigger chin model/effort/permission actions while a blocking prompt is open.
            if (hasPendingPrompt) return;
            if (kind === 'model' || kind === 'permission') {
              if (onOpenMenu) {
                onOpenMenu(kind, anchor, data, entry);
              } else {
                onCloseMenu?.();
                onSendPrompt?.(session.id, kind === 'model' ? '/model' : '/permissions', { clearDraft: false });
              }
              return;
            }
            if (kind === 'effort') {
              if (onOpenMenu) {
                onOpenMenu('model', anchor, { ...(data && typeof data === 'object' ? data : {}), effortOpen: true }, entry);
              } else {
                onCloseMenu?.();
                onSendPrompt?.(session.id, '/effort', { clearDraft: false });
              }
            }
          }}
          usage={usage}
          usageFresh={false}
          planUsage={planUsage}
          mode="code"
        />
      </div>
    </CdsCoreRoot>
  );
}

function SourceAntigravityCloudViewInner({
  session,
  snapshot = null,
  transcriptView = 'thinking',
  composer = null,
  composerTextareaRef = null,
  composerHasDraft = false,
  sending = false,
  findBar = undefined,
  findBarRef = null,
  transcriptRef = null,
  isPanelActive = true,
  escapeBlocked = false,
  restarting = false,
  stopping = false,
  error = '',
  queuedMessages = [],
  onCancelQueued = null,
  onEditQueued = null,
  onReorderQueued = null,
  onClearQueued = null,
  usageNotice = null,
  usageNoticeActions = [],
  sleepBandsConfig = null,
  onSaveBandSettings = null,
  onDismissError,
  onFocusComposer,
  onAttachText,
  onCopyPath = null,
  onOpenFilePath,
  onRetryLastTurn = null,
  onSendPrompt = null,
  onInterrupt = null,
  codeBlockActions = null,
  onRespondPrompt,
  onOpenTerminal,
  onRestart,
  onStartNew,
  onOpenExternal,
}) {
  const toasts = useSourceToasts();
  const bandsScope = useSessionBandsScopeStore();

  const sessionId = session?.id ?? null;
  const items = Array.isArray(snapshot?.items) ? snapshot.items : [];
  const isRunning = session?.status === 'running';
  const isWorking = isRunning && (snapshot?.responding ?? session?.responding ?? false);
  const pendingPrompt = isRunning ? (snapshot?.pendingPrompt ?? null) : null;
  const rawOutputTokens = snapshot?.telemetry?.context_window?.total_output_tokens ?? session?.contextWindow?.total_output_tokens ?? 0;
  const cumulativeOutputTokens = Number.isFinite(rawOutputTokens) && rawOutputTokens >= 0 ? rawOutputTokens : 0;
  const activeTurnId = isWorking ? (snapshot?.activeTurnId || (sessionId ? `${sessionId}:boot` : 'cloud:boot')) : null;
  const streamingItemId = snapshot?.streamingItemId ?? null;
  const streamingReasoningId = snapshot?.streamingReasoningId ?? null;

  // F064: Feed only `agentMessage` into SourceCodeTranscript's text stream, while marking both
  // streaming agentMessage and streaming reasoning in `itemPhases` for Thinking elapsed/hold status.
  const streamingAgentItemId = useMemo(() => {
    if (!streamingItemId) return null;
    const found = items.find((entry) => entry?.id === streamingItemId);
    return found?.type === 'agentMessage' ? streamingItemId : null;
  }, [streamingItemId, items]);

  const itemPhases = useMemo(() => {
    if (!streamingItemId && !streamingReasoningId) return EMPTY_ITEM_PHASES;
    const phases = {};
    if (streamingItemId) phases[streamingItemId] = 'streaming';
    if (streamingReasoningId) phases[streamingReasoningId] = 'streaming';
    return phases;
  }, [streamingItemId, streamingReasoningId]);

  // F056: Compute per-turn output token delta from Track A's `turnTimes[turnId].startOutputTokens` (or live turn transition baseline).
  const turnClockRef = useRef({ key: null, startedAt: null, baseOutputTokens: 0 });
  if (isWorking && activeTurnId) {
    const key = `${sessionId ?? ''}:${session?.startedAt ?? ''}:${activeTurnId}`;
    const snapTurn = snapshot?.turnTimes?.[activeTurnId];
    const snapStartedAt = snapTurn?.startedAt;
    const hasStartTokens = Number.isFinite(snapTurn?.startOutputTokens) && snapTurn.startOutputTokens >= 0;
    const isNewTurn = turnClockRef.current.key !== key;

    let startedAt = turnClockRef.current.startedAt;
    if (Number.isFinite(snapStartedAt) && snapStartedAt > 0) {
      startedAt = snapStartedAt > 1e11 ? Math.floor(snapStartedAt / 1000) : Math.floor(snapStartedAt);
    } else if (isNewTurn || startedAt === null) {
      // elapsedTurnSeconds / subscribeTurnClock expect Unix SECONDS, whereas startedAt / createdAt / Date.now() are milliseconds.
      const sessionStartMs = Number.isFinite(session?.startedAt) ? session.startedAt : session?.createdAt;
      const bootAtMs = items.length === 0 && Number.isFinite(sessionStartMs) ? sessionStartMs : Date.now();
      startedAt = bootAtMs > 1e11 ? Math.floor(bootAtMs / 1000) : Math.floor(bootAtMs);
    }

    let baseOutputTokens = turnClockRef.current.baseOutputTokens;
    if (hasStartTokens) {
      baseOutputTokens = snapTurn.startOutputTokens;
    } else if (isNewTurn) {
      baseOutputTokens = turnClockRef.current.key !== null ? cumulativeOutputTokens : 0;
    }

    turnClockRef.current = { key, startedAt, baseOutputTokens };
  } else if (turnClockRef.current.key !== null) {
    turnClockRef.current = { key: null, startedAt: null, baseOutputTokens: 0 };
  }

  const isBootTurn = !activeTurnId || items.length === 0 || activeTurnId.endsWith(':boot');
  const turnOutputTokens = isBootTurn ? 0 : Math.max(0, cumulativeOutputTokens - (turnClockRef.current.baseOutputTokens ?? 0));
  const turnStartedAt = turnClockRef.current.startedAt;
  const turnStats = useMemo(
    () => (activeTurnId && turnStartedAt != null
      ? { turnId: activeTurnId, startedAt: turnStartedAt, outputTokens: turnOutputTokens }
      : null),
    [activeTurnId, turnStartedAt, turnOutputTokens],
  );

  // F053, F096: Forward named lifecycle phase label (`Connecting to Google Cloud…`, `Setting up environment…`, etc.)
  // to SourceTranscriptStatus as `spawnLabel` so boot/auth/setup never render generic "Thinking".
  const cloudSpawnLabel = useMemo(
    () => resolveCloudSpawnLabel({
      agentState: snapshot?.agentState ?? session?.agentState ?? '',
      liveStatusText: snapshot?.liveStatusText ?? '',
      liveStatusKey: snapshot?.liveStatusKey ?? '',
      itemsLength: items.length,
    }),
    [snapshot?.agentState, session?.agentState, snapshot?.liveStatusText, snapshot?.liveStatusKey, items.length],
  );

  // F052: Normalize raw cloud turnErrors through `rendererTurnErrors`.
  const normalizedTurnErrors = useMemo(
    () => normalizeCloudTurnErrors(snapshot?.turnErrors ?? null),
    [snapshot?.turnErrors],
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

  // F071, F130, R18: Busy/held locking, backend respondBusy sync + safety unlock, and smart focus handback for CloudPendingPromptCard.
  const promptToken = pendingPrompt ? snapshot?.promptToken : null;
  const promptArmKey = promptToken || buildPromptArmKey(sessionId, pendingPrompt);
  const respondBusy = Boolean(snapshot?.respondBusy);
  const [respondingPrompt, setRespondingPrompt] = useState(null);
  const lastRespondSourceRef = useRef('pointer');
  const prevPromptArmKeyRef = useRef(promptArmKey);
  const prevRespondBusyRef = useRef(respondBusy);
  const cardHadFocusRef = useRef(false);

  useEffect(() => {
    if (!pendingPrompt || respondingPrompt?.armKey !== promptArmKey) {
      setRespondingPrompt(null);
    }
  }, [pendingPrompt, promptArmKey, respondingPrompt?.armKey]);

  // R18: Clear busy lock whenever backend `snapshot.respondBusy` transitions from true -> false (e.g. expired hold).
  useEffect(() => {
    const wasBusy = prevRespondBusyRef.current;
    prevRespondBusyRef.current = respondBusy;
    if (wasBusy && !respondBusy) {
      setRespondingPrompt((cur) => (cur?.armKey === promptArmKey ? null : cur));
    }
  }, [respondBusy, promptArmKey]);

  // R18: Safety unlock ceiling (2200ms > 1500ms backend PROMPT_RESPOND_HOLD_MS) so a dropped response or missed
  // respondBusy transition can never permanently deadlock the card in `busy = true`.
  useEffect(() => {
    if (!respondingPrompt) return undefined;
    const arm = respondingPrompt.armKey;
    const timer = setTimeout(() => {
      setRespondingPrompt((cur) => (cur?.armKey === arm ? null : cur));
    }, 2200);
    return () => clearTimeout(timer);
  }, [respondingPrompt]);

  useEffect(() => {
    const prevKey = prevPromptArmKeyRef.current;
    prevPromptArmKeyRef.current = promptArmKey;
    if (prevKey && !promptArmKey) {
      // Prompt resolved cleanly (not chained into a new prompt): restore composer focus only on keyboard decisions
      // or when focus was sitting inside the unmounted card (preventing focus drop to document.body).
      if (lastRespondSourceRef.current === 'keyboard' || cardHadFocusRef.current) {
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => onFocusComposerRef.current?.());
        else onFocusComposerRef.current?.();
      }
      lastRespondSourceRef.current = 'pointer';
      cardHadFocusRef.current = false;
    }
  }, [promptArmKey]);

  const handleRespondPrompt = useCallback((opts, actionKey = null, source = 'pointer') => {
    if (!sessionId || !promptArmKey) return undefined;
    if (respondingPrompt?.armKey === promptArmKey) return undefined;
    const isToggle = Number.isInteger(opts?.toggleIndex);
    lastRespondSourceRef.current = source;
    if (typeof document !== 'undefined') {
      cardHadFocusRef.current = Boolean(document.activeElement?.closest?.('[data-testid="antigravity-cloud-prompt-card"]'));
    }
    if (!isToggle) {
      setRespondingPrompt({ armKey: promptArmKey, actionKey: actionKey ?? 'action' });
    }
    return Promise.resolve(onRespondPrompt?.(sessionId, { ...opts, expectedPrompt: promptToken }))
      .then((res) => {
        if (!isToggle && res && (res.ok === false || res.deduped === true)) {
          setRespondingPrompt((cur) => (cur?.armKey === promptArmKey ? null : cur));
        }
        return res;
      })
      .catch(() => {
        if (!isToggle) {
          setRespondingPrompt((cur) => (cur?.armKey === promptArmKey ? null : cur));
        }
        return { ok: false };
      });
  }, [sessionId, promptArmKey, promptToken, respondingPrompt?.armKey, onRespondPrompt]);

  const composerHasDraftRef = useRef(Boolean(composerHasDraft));
  composerHasDraftRef.current = Boolean(composerHasDraft);
  const cloudCardComposer = useMemo(
    () => ({ composerRef: composerTextareaRef, draftRef: composerHasDraftRef }),
    [composerTextareaRef],
  );
  const hasDraftFn = useCallback(() => composerHasDraftRef.current, []);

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

  // F060: Gate attach/reply & code block runner actions when session has exited.
  const effectiveAttachText = isRunning ? onAttachText : undefined;
  const effectiveCodeBlockActions = isRunning ? codeBlockActions : null;

  // F050: Wire onCopyPath and onOpenFile (with line range) into messageActions.
  const handleCopyPath = useCallback((text) => {
    if (!text) return;
    if (onCopyPath) {
      onCopyPath(text);
      return;
    }
    void navigator.clipboard?.writeText?.(text)
      .then(() => toasts?.add?.(t('Copied to clipboard.'), { variant: 'neutral' }))
      .catch(() => {});
  }, [onCopyPath, toasts]);

  const messageActions = useMemo(() => ({
    onOpenLink: (url) => { if (isSafeExternalHttpUrl(url)) onOpenExternal?.(url); },
    onCopyPath: handleCopyPath,
    ...(onOpenFilePath ? {
      onOpenFile: (ref) => {
        if (typeof ref === 'string') onOpenFilePath(ref, {});
        else if (ref?.path) onOpenFilePath(ref.path, { line: ref.line, endLine: ref.endLine });
      },
    } : {}),
    resolveMessage: (id) => resolveCloudMessageText(items, id),
    ...(effectiveAttachText ? { onAttachText: effectiveAttachText } : {}),
    resolvePin: (itemId) => {
      const row = sessionId ? items.find((entry) => entry.id === itemId) : null;
      if (row?.type !== 'agentMessage' && row?.type !== 'plan') return null;
      return { pinned: chapterSession.userChapters.some((chapter) => chapter.afterId === itemId) };
    },
    onTogglePin: sessionId ? (itemId, text) => toggleChapterPin(itemId, text) : null,
  }), [items, onOpenExternal, handleCopyPath, onOpenFilePath, effectiveAttachText, sessionId, chapterSession.userChapters, toggleChapterPin]);

  // FX03: Normalize primaryRepoSlug (lowercased, '' default) and bridge codeBlockActions + repoSlug via host & providers.
  const primaryRepoSlug = session?.repos?.[0]?.key ? session.repos[0].key.trim().toLowerCase() : '';

  const transcriptHost = useMemo(() => ({
    cwd: null,
    transcriptView,
    codeBlockActions: effectiveCodeBlockActions,
    repoSlug: primaryRepoSlug,
    openFilePath: onOpenFilePath ? (path, range) => onOpenFilePath(path, range) : null,
    openDiff: null,
    recovery: {
      readOnly: !isRunning || !!pendingPrompt,
      ...(onRetryLastTurn ? { onRetry: onRetryLastTurn } : {}),
      onCompact: undefined,
    },
    actions: {
      rewindServed: false,
      pins: true,
      ...(effectiveAttachText ? { onAttachAsContext: effectiveAttachText } : {}),
    },
  }), [transcriptView, effectiveCodeBlockActions, primaryRepoSlug, onOpenFilePath, isRunning, pendingPrompt, onRetryLastTurn, effectiveAttachText]);

  const turnScope = useMemo(
    () => ({ turnId: activeTurnId, turnStats, items, itemPhases }),
    [activeTurnId, turnStats, items, itemPhases],
  );

  if (!session) return null;

  const localizedEnvName = localizeCloudEnvName(session.environmentName);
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

  const promptBusy = respondingPrompt?.armKey === promptArmKey;
  const promptBusyAction = promptBusy ? respondingPrompt.actionKey : null;
  const hasQueued = Array.isArray(queuedMessages) && queuedMessages.length > 0;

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
                <CodeBlockActionsContext.Provider value={effectiveCodeBlockActions}>
                  <SourceForgeRepoContext.Provider value={primaryRepoSlug}>
                    <CodeTranscriptBoundary
                      sessionId={session.id}
                      fallback={(retry) => (
                        <SourceEmptyState
                          role="alert"
                          icon="Warning"
                          title={t('Could not render chat transcript.')}
                          data-testid="antigravity-cloud-transcript-fallback"
                          actions={(
                            <>
                              <CdsButton
                                size="sm"
                                variant="primary"
                                onClick={retry}
                                data-testid="antigravity-cloud-transcript-retry"
                              >
                                {t('Retry')}
                              </CdsButton>
                              {onOpenTerminal && (
                                <CdsButton size="sm" variant="secondary" onClick={() => onOpenTerminal()}>
                                  {t('Open terminal')}
                                </CdsButton>
                              )}
                            </>
                          )}
                        />
                      )}
                    >
                      <SourceCodeTranscript
                        sessionId={session.id}
                        items={items}
                        responding={isWorking}
                        activeTurnId={activeTurnId}
                        streamingItemId={streamingAgentItemId}
                        turnErrors={normalizedTurnErrors}
                        turnTimes={snapshot?.turnTimes ?? null}
                        isPanelActive={isPanelActive}
                        ownedSession={true}
                        host={transcriptHost}
                      />
                    </CodeTranscriptBoundary>
                  </SourceForgeRepoContext.Provider>
                </CodeBlockActionsContext.Provider>
              ) : !isRunning ? (
                <SourceEmptyState
                  icon="Cloud"
                  title={t('Cloud session exited')}
                  body={t('Restart this session or start a new cloud session below.')}
                  data-testid="antigravity-cloud-empty-exited"
                />
              ) : pendingPrompt ? (
                <SourceEmptyState
                  icon={pendingPrompt.kind === 'auth' ? 'Lock' : 'LockShield'}
                  title={localizedEnvName}
                  body={t('Respond to the prompt below to continue.')}
                  data-testid="antigravity-cloud-empty-pending"
                />
              ) : !isWorking ? (
                <SourceEmptyState
                  icon="Cloud"
                  title={localizedEnvName}
                  body={t('Connected to Google’s cloud machine. Send a message below, or open Terminal for /projects and /resume.')}
                  data-testid="antigravity-cloud-empty"
                />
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
                  sending={sending && !isWorking}
                  spawnLabel={cloudSpawnLabel}
                  waiting={!!pendingPrompt}
                  approvalVisible={!!pendingPrompt}
                />
              </CodeTranscriptBoundary>
            </SourceTranscript>
          </div>
        </SessionRailChatBody>

        <div className="code-dock-column flex min-w-0 shrink-0 flex-col acv-chat-dock" data-toast-safe-region="near-bottom">
          {isRunning && (usageNotice || sleepBandsConfig) && (
            <div className="acv-dock-bands" data-testid="antigravity-cloud-dock-bands">
              {usageNotice && <SourceInlineUsageBand notice={usageNotice} actions={usageNoticeActions} />}
              {sleepBandsConfig && (
                <SourceSessionBands
                  key={`cloud:${session.id}:bands`}
                  sessionId={`cloud:${session.id}`}
                  scopeStore={bandsScope}
                  inTranscript={false}
                  running={isWorking}
                  inputWaiting={hasQueued}
                  config={sleepBandsConfig}
                  saveSettings={onSaveBandSettings}
                  sendContinue={(text) => onSendPrompt?.(session.id, text, { clearDraft: false })}
                  stopSession={() => onInterrupt?.(session.id)}
                  focusComposer={onFocusComposer}
                />
              )}
            </div>
          )}
          {isRunning && hasQueued && (
            <div className="contents" data-testid="antigravity-cloud-queued-band">
              <SourceQueuedMessages
                entries={queuedMessages}
                onCancel={onCancelQueued}
                onEdit={onEditQueued}
                onReorder={onReorderQueued}
                onClearAll={onClearQueued}
              />
            </div>
          )}
          {displayedError && (
            <div className="composer-error">
              <SourceComposerError message={displayedError} onDismiss={handleDismissDisplayedError} />
            </div>
          )}
          {pendingPrompt && (
            <CardComposerContext.Provider value={cloudCardComposer}>
              <CloudPendingPromptCard
                key={promptArmKey}
                sessionId={session.id}
                prompt={pendingPrompt}
                isPanelActive={isPanelActive}
                escapeBlocked={escapeBlocked}
                busy={promptBusy}
                busyAction={promptBusyAction}
                respondBusy={respondBusy}
                hasDraft={hasDraftFn}
                onFocusComposer={onFocusComposer}
                onRespond={handleRespondPrompt}
                onOpenTerminal={onOpenTerminal}
                onOpenExternal={onOpenExternal}
              />
            </CardComposerContext.Provider>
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
