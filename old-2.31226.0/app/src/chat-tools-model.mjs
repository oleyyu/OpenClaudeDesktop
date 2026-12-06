// Chat lane (0.3 → 0.2 port, 0.3 src/chat-tools-model.mjs): a Chat conversation's Web search, Research and Extended
// thinking switches, and what each local core gets for them. Pure: use-chat-tools.jsx (the + menu rows) reads it, the
// main process reads the stored part (electron/chat-tools-store.mjs, re-exported here) through electron/chat-tools.mjs.
//
// Official shape (claude.ai, as 0.3 records it): three conversation settings beside the request body —
//   enabled_web_search (boolean), compass_mode ("advanced" = Research, else null), paprika_mode ("extended" = Extended
//   thinking, else null) — switched by the composer's tool menu:
//     · Web search off while Research is on → Research off too (web search is the only local search tool);
//     · Research on without web search on → both on, and the toast "Web search enabled automatically for Research";
//     · Research disabled with "Enable a search integration to use research" when nothing can search.
// Local equivalents (no claude.ai): the three keys are kept per conversation in config.chatTools ({ defaults, threads });
// `defaults` is the New chat's, copied into the conversation when it starts. They reach the core as
//   · Codex (native) — its thread config `web_search` at thread/start|resume (the global Settings value is the fallback);
//   · a core with tool selection (capabilities.toolSelection) — its own web tools on or off in the session's tool
//     selection (config.threadTools, the Add › Tools mechanism), from the next message;
//   · any other core — no web search.
// Research: web search forced on plus research developer instructions (electron/chat-tools.mjs). Extended thinking: the
// model's effort (thinkingEffort).
//
// 0.2 difference: 0.3 hides the Web search row and puts Extended thinking in the model menu; 0.2's + menu shows all three
// rows, a row the running core (or model) can't honour disabled with the reason (chatToolRows).
import { isToolOff, normalizeSelection } from '../electron/prefs/tool-profiles.mjs';
export * from '../electron/chat-tools-store.mjs';
import { EXTENDED_THINKING, RESEARCH_MODE } from '../electron/chat-tools-store.mjs';

/** The rows' labels, the official toast and reason, and this host's reasons (translated by the caller's t()). */
export const chatToolsMessages = Object.freeze({
  webSearch: 'Web search',
  research: 'Research',
  extendedThinking: 'Extended thinking',
  webSearchAutoEnabled: 'Web search enabled automatically for Research',
  researchNeedsSearchIntegration: 'Enable a search integration to use research',
  webSearchUnsupported: '{core} can’t search the web.',
  webSearchNoTool: '{core} has no web search tool turned on in this setup.',
  thinkingUnsupported: 'This model has no thinking levels.',
  loading: 'Loading…',
});

/** The web tools a tool-selection core lists (harness web_search/web_fetch, ACP WebSearch/WebFetch, OpenCode websearch/webfetch). */
export const WEB_SEARCH_TOOLS = Object.freeze(['web_search', 'WebSearch', 'websearch']);
export const WEB_FETCH_TOOLS = Object.freeze(['web_fetch', 'WebFetch', 'webfetch']);

const toolNames = catalog => (Array.isArray(catalog?.tools) ? catalog.tools : []).map(tool => (typeof tool === 'string' ? tool : tool?.name)).filter(name => typeof name === 'string');

/**
 * How the running core can search the web.
 *   codexNative: Codex without permission hints (main.cjs's Codex decoration);
 *   toolSelection: capabilities.toolSelection; catalog: codeDesktop/tools/list ({ tools }), null while not read yet.
 * → { kind: 'codex' } | { kind: 'tools', search, fetch } | { kind: 'loading' } | { kind: 'none', reason: 'core' | 'tool' }
 */
export function searchSupport({ codexNative = false, toolSelection = false, catalog = null } = {}) {
  if (codexNative) return { kind: 'codex' };
  if (!toolSelection) return { kind: 'none', reason: 'core' };
  if (!catalog) return { kind: 'loading' };
  const names = toolNames(catalog);
  const search = WEB_SEARCH_TOOLS.filter(name => names.includes(name));
  return search.length ? { kind: 'tools', search, fetch: WEB_FETCH_TOOLS.filter(name => names.includes(name)) } : { kind: 'none', reason: 'tool' };
}

export const searchAvailable = support => support?.kind === 'codex' || support?.kind === 'tools';

/** Whether the conversation searches the web now (globalMode: config.codexWebSearch). */
export function webSearchOn({ support, settings = {}, selection = null, globalMode = null } = {}) {
  if (support?.kind === 'codex') return typeof settings.enabled_web_search === 'boolean' ? settings.enabled_web_search : globalMode !== 'disabled';
  if (support?.kind === 'tools') return support.search.some(name => !isToolOff(name, normalizeSelection(selection)));
  return false;
}

/** A tool selection with the core's web tools (search and fetch, as claude.ai's one switch) on or off. */
export function withWebTools(selection, support, on) {
  const clean = normalizeSelection(selection) ?? { disabled: [], disabledServers: [] };
  const names = [...(support?.search ?? []), ...(support?.fetch ?? [])];
  const disabled = on ? clean.disabled.filter(name => !names.includes(name)) : [...new Set([...clean.disabled, ...names])];
  return normalizeSelection({ ...clean, disabled });
}

const EFFORT_ORDER = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const effortOf = level => (typeof level === 'string' ? level : level?.reasoningEffort ?? level?.value ?? level?.id);

/**
 * Extended thinking as an effort of the model's levels (supportedReasoningEfforts): on → "high", else the highest
 * listed level under it; off → the lowest listed level. null when the model lists none.
 */
export function thinkingEffort(levels, on) {
  const listed = (Array.isArray(levels) ? levels : []).map(effortOf).filter(value => EFFORT_ORDER.includes(value))
    .sort((a, b) => EFFORT_ORDER.indexOf(a) - EFFORT_ORDER.indexOf(b));
  if (!listed.length) return null;
  if (!on) return listed[0];
  if (listed.includes('high')) return 'high';
  const below = listed.filter(value => EFFORT_ORDER.indexOf(value) < EFFORT_ORDER.indexOf('high'));
  return below.at(-1) ?? listed[0];
}

/**
 * The + menu's three rows for a Chat conversation (without handlers): { webSearch, research, thinking }, each
 * { checked, disabled, reason? } — reason a { message, values } for the caller's t(). While a tool-selection core's
 * list is being read, Web search and Research wait disabled ("loading": true) rather than jumping in later.
 * levels: the chosen model's reasoning efforts.
 */
export function chatToolRows(input = {}) {
  const { support, settings = {}, levels = [] } = input;
  const thinkingAvailable = thinkingEffort(levels, true) !== null;
  const thinking = thinkingAvailable
    ? { checked: settings.paprika_mode === EXTENDED_THINKING, disabled: false }
    : { checked: false, disabled: true, reason: { message: chatToolsMessages.thinkingUnsupported } };
  if (support?.kind === 'loading') {
    const waiting = { checked: false, disabled: true, loading: true, reason: { message: chatToolsMessages.loading } };
    return { webSearch: waiting, research: waiting, thinking };
  }
  if (!searchAvailable(support)) {
    const message = support?.reason === 'tool' ? chatToolsMessages.webSearchNoTool : chatToolsMessages.webSearchUnsupported;
    return {
      webSearch: { checked: false, disabled: true, reason: { message, values: { core: input.coreName || 'This core' } } },
      research: { checked: false, disabled: true, reason: { message: chatToolsMessages.researchNeedsSearchIntegration } },
      thinking,
    };
  }
  return {
    webSearch: { checked: webSearchOn(input), disabled: false },
    research: { checked: settings.compass_mode === RESEARCH_MODE, disabled: false },
    thinking,
  };
}

/**
 * Switch Web search. → { settings: patch, selection?: the tool selection to save }
 * Turning it off while Research is on clears Research too: web search is the only local search tool.
 */
export function toggleWebSearch({ support, settings = {}, selection = null, on }) {
  const patch = !on && settings.compass_mode === RESEARCH_MODE ? { compass_mode: null, enabled_web_search: false } : { enabled_web_search: !!on };
  return support?.kind === 'tools' ? { settings: patch, selection: withWebTools(selection, support, !!on) } : { settings: patch };
}

/**
 * Switch Research. → { settings: patch, selection?, autoEnabledWebSearch: boolean }
 * On without web search on (and web search available): both on, and the official toast.
 */
export function toggleResearch(input) {
  const { support, selection = null, on } = input;
  if (!on) return { settings: { compass_mode: null }, autoEnabledWebSearch: false };
  if (searchAvailable(support) && !webSearchOn(input)) {
    const settings = { enabled_web_search: true, compass_mode: RESEARCH_MODE };
    return support.kind === 'tools' ? { settings, selection: withWebTools(selection, support, true), autoEnabledWebSearch: true } : { settings, autoEnabledWebSearch: true };
  }
  return { settings: { compass_mode: RESEARCH_MODE }, autoEnabledWebSearch: false };
}

/** Switch Extended thinking: the conversation's paprika_mode and the model effort it means (null: leave the effort). */
export function toggleThinking({ levels, on }) {
  return { settings: { paprika_mode: on ? EXTENDED_THINKING : null }, effort: thinkingEffort(levels, !!on) };
}

// ── The web search nudge under a Chat reply (0.3 chat-tools-model webSearchNudge, cc1aae219 fP / rP as 0.3 records it) ──
// A reply whose text has a web link while this conversation doesn't search (and the core can) shows "Turn on web
// search…" before the reply's toolbar. The link test is the official one (shared-153 Gq / Kq, re-stated here: 0.2 carries
// no 4.16336.0 modules): fenced code blocks, inline code and images are left out, then a bare http(s) URL, a www. host
// or a markdown link (not mailto:, tel: or #) counts. The official copy names claude.ai's "Search and tools" menu; here
// the switch is in the + (Add) menu, so the sentence names that.
export const WEB_SEARCH_NUDGE = 'Turn on Web search in the Add menu. Otherwise, links provided may not be accurate or up to date.';
const FENCE_LINE = /^[ \t>]*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+)?(`{3,}|~{3,})([^\n]*)$/gm;
const INLINE_CODE = /``[^\n]*?``|`[^`\n]*`/g;
const IMAGE = /!\[[^[\]\n]*\]\((?:[^()[\]\n]|\([^()[\]\n]*\))*\)/g;
const BARE_LINK = /\bhttps?:\/\/[^\s<>()]+|(?<![\w@.-])www\.[^\s<>()]+\.[^\s<>()]+/i;
const MARKDOWN_LINK = /\[[^[\]\n]*\]\((?!mailto:|tel:|#)(?:[^()[\]\s]|\([^()[\]\s]*\))+\)/i;

/** Whether a reply's prose (outside code and images) has a web link. */
export function hasWebLink(text) {
  if (typeof text !== 'string' || !text) return false;
  let prose = '', run = null, at = 0;
  for (const match of text.matchAll(FENCE_LINE)) {
    const [line, fence, rest] = match;
    if (run === null) { prose += text.slice(at, match.index); run = fence; }
    else if (fence[0] === run[0] && fence.length >= run.length && rest.trim() === '') run = null;
    at = match.index + line.length;
  }
  if (run === null) prose += text.slice(at);
  prose = prose.replace(INLINE_CODE, '').replace(IMAGE, '');
  return BARE_LINK.test(prose) || MARKDOWN_LINK.test(prose);
}

/** Whether a Chat reply (its text) shows the nudge: it has a web link, the core can search, and this conversation doesn't. */
export function webSearchNudge({ text, support, settings = {}, selection = null, globalMode = null } = {}) {
  if (!searchAvailable(support) || webSearchOn({ support, settings, selection, globalMode })) return false;
  return hasWebLink(text);
}
