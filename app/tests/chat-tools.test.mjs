// Chat lane (0.3 → 0.2 port): a Chat conversation's Web search / Research / Extended thinking switches —
// electron/chat-tools-store.mjs (config.chatTools), electron/chat-tools.mjs (main.cjs's thread/start|resume hooks and
// the "chat-tools" request), src/chat-tools-model.mjs (the + menu rows) and their wiring.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  chatSettingsFor, chatToolRows, chatToolsMessages, codexWebSearchMode, EXTENDED_THINKING, forgetChatTools, normalizeChatSettings,
  normalizeChatTools, patchChatTools, RESEARCH_INSTRUCTIONS, RESEARCH_MODE, searchSupport, seedChatTools, thinkingEffort, toggleResearch,
  toggleThinking, toggleWebSearch, webSearchOn, withWebTools, hasWebLink, webSearchNudge, WEB_SEARCH_NUDGE,
} from '../src/chat-tools-model.mjs';
import { chatToolsAction, chatToolsCopied, chatToolsForgotten, chatToolsStarted, codexWebSearchFor, contextSurface, researchInstructionsFor } from '../electron/chat-tools.mjs';
import { isToolOff } from '../electron/prefs/tool-profiles.mjs';
import zh from '../electron/i18n/zh-CN/index.mjs';

const app = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(app, file), 'utf8');
const catalog = { tools: [{ name: 'read' }, { name: 'web_search' }, { name: 'web_fetch' }, { name: 'bash' }] };

test('settings keep the official keys only; the store keeps the New chat’s and each conversation’s', () => {
  assert.deepEqual(normalizeChatSettings({ enabled_web_search: true, compass_mode: 'advanced', paprika_mode: 'deep', other: 1 }),
    { enabled_web_search: true, compass_mode: 'advanced', paprika_mode: null });
  assert.deepEqual(normalizeChatSettings({ enabled_web_search: 'yes' }), {});
  assert.deepEqual(normalizeChatTools(null), { defaults: {}, threads: {} });
  let store = patchChatTools(undefined, null, { enabled_web_search: false });
  assert.deepEqual(store, { defaults: { enabled_web_search: false }, threads: {} });
  assert.deepEqual(chatSettingsFor(store, null), { enabled_web_search: false });
  assert.deepEqual(chatSettingsFor(store, 'old'), {}, 'a conversation without its own never takes the New chat’s');
  store = seedChatTools(store, 't1');
  assert.deepEqual(store.threads.t1, { enabled_web_search: false });
  store = patchChatTools(store, 't1', { compass_mode: 'advanced' });
  assert.deepEqual(store.threads.t1, { enabled_web_search: false, compass_mode: 'advanced' });
  assert.deepEqual(forgetChatTools(store, 't1').threads, {});
  assert.equal(RESEARCH_MODE, 'advanced');
  assert.equal(EXTENDED_THINKING, 'extended');
});

test('three kinds of core: Codex (thread web_search), a tool-selection core (its web tools), none (rows disabled with a reason)', () => {
  const codex = searchSupport({ codexNative: true });
  assert.deepEqual(codex, { kind: 'codex' });
  const rows = chatToolRows({ support: codex, settings: {}, levels: ['low', 'high'] });
  assert.deepEqual(rows.webSearch, { checked: true, disabled: false });
  assert.deepEqual(rows.research, { checked: false, disabled: false });
  assert.deepEqual(rows.thinking, { checked: false, disabled: false });
  assert.equal(webSearchOn({ support: codex, settings: {}, globalMode: 'disabled' }), false, 'unset follows Settings › Code › Web search');
  assert.equal(webSearchOn({ support: codex, settings: { enabled_web_search: true }, globalMode: 'disabled' }), true);
  assert.equal(codexWebSearchMode({}, 'cached'), null);
  assert.equal(codexWebSearchMode({ enabled_web_search: false }, 'live'), 'disabled');
  assert.equal(codexWebSearchMode({ compass_mode: 'advanced' }, null), 'live', 'Research searches');

  const tools = searchSupport({ toolSelection: true, catalog });
  assert.deepEqual(tools, { kind: 'tools', search: ['web_search'], fetch: ['web_fetch'] });
  const off = toggleWebSearch({ support: tools, settings: {}, selection: { disabled: ['bash'], disabledServers: [] }, on: false });
  assert.deepEqual(off, { settings: { enabled_web_search: false }, selection: { disabled: ['bash', 'web_search', 'web_fetch'], disabledServers: [] } });
  assert.ok(isToolOff('web_search', off.selection));
  assert.equal(chatToolRows({ support: tools, selection: off.selection }).webSearch.checked, false);
  assert.equal(withWebTools({ disabled: ['web_search', 'web_fetch'], disabledServers: [] }, tools, true), null);

  // No search: both search rows stay, disabled, each with its reason (0.2 shows them where 0.3 hides Web search).
  const none = chatToolRows({ support: searchSupport({}), coreName: 'Gemini', levels: [] });
  assert.equal(none.webSearch.disabled, true);
  assert.deepEqual(none.webSearch.reason, { message: chatToolsMessages.webSearchUnsupported, values: { core: 'Gemini' } });
  assert.deepEqual(none.research.reason, { message: chatToolsMessages.researchNeedsSearchIntegration });
  assert.deepEqual(none.thinking, { checked: false, disabled: true, reason: { message: chatToolsMessages.thinkingUnsupported } });
  const noTool = searchSupport({ toolSelection: true, catalog: { tools: [{ name: 'read' }] } });
  assert.deepEqual(noTool, { kind: 'none', reason: 'tool' });
  assert.equal(chatToolRows({ support: noTool, coreName: 'DeepSeek' }).webSearch.reason.message, chatToolsMessages.webSearchNoTool);
  const loading = chatToolRows({ support: searchSupport({ toolSelection: true, catalog: null }) });
  assert.equal(loading.webSearch.loading, true);
  assert.equal(loading.research.disabled, true);
});

test('Research: on turns web search on (and says so), off clears it; web search off while Research is on clears both', () => {
  const tools = searchSupport({ toolSelection: true, catalog });
  assert.deepEqual(toggleResearch({ support: tools, settings: {}, selection: { disabled: ['web_search', 'web_fetch'], disabledServers: [] }, on: true }),
    { settings: { enabled_web_search: true, compass_mode: 'advanced' }, selection: null, autoEnabledWebSearch: true });
  const codex = { kind: 'codex' };
  assert.deepEqual(toggleResearch({ support: codex, settings: { enabled_web_search: false }, on: true }),
    { settings: { enabled_web_search: true, compass_mode: 'advanced' }, autoEnabledWebSearch: true });
  assert.deepEqual(toggleWebSearch({ support: codex, settings: { compass_mode: 'advanced', enabled_web_search: true }, on: false }),
    { settings: { compass_mode: null, enabled_web_search: false } });
  assert.match(RESEARCH_INSTRUCTIONS, /^Research mode is on for this conversation\./);
});

test('Extended thinking as an effort of the model’s levels', () => {
  const levels = ['low', 'medium', 'high', 'xhigh'].map(reasoningEffort => ({ reasoningEffort }));
  assert.equal(thinkingEffort(levels, true), 'high');
  assert.equal(thinkingEffort(levels, false), 'low');
  assert.equal(thinkingEffort(['minimal', 'low', 'medium'], true), 'medium');
  assert.equal(thinkingEffort([], true), null);
  assert.deepEqual(toggleThinking({ levels, on: true }), { settings: { paprika_mode: 'extended' }, effort: 'high' });
  assert.deepEqual(toggleThinking({ levels: [], on: false }), { settings: { paprika_mode: null }, effort: null });
  assert.equal(chatToolRows({ support: { kind: 'codex' }, settings: { paprika_mode: 'extended' }, levels }).thinking.checked, true);
});

test('main side: thread/start|resume of a Chat conversation get its web_search and Research instructions; other surfaces never', () => {
  const config = { threadIds: ['c1', 'k1'], archivedThreadIds: [], sessionMetadata: { c1: { surface: 'chat' }, k1: { surface: 'code' } }, chatTools: undefined };
  assert.equal(contextSurface(config, 'thread/start', {}, 'chat'), 'chat');
  assert.equal(contextSurface(config, 'thread/resume', { threadId: 'c1' }), 'chat');
  // The New chat's switches (op set, threadId null) → the thread/start is decorated, and the conversation keeps them.
  chatToolsAction(config, { op: 'set', threadId: null, settings: { compass_mode: 'advanced' } });
  assert.equal(researchInstructionsFor(config, 'thread/start', {}, 'chat'), RESEARCH_INSTRUCTIONS);
  assert.equal(codexWebSearchFor(config, 'thread/start', {}, 'chat'), 'live');
  assert.equal(researchInstructionsFor(config, 'thread/start', {}, 'code'), null);
  assert.equal(codexWebSearchFor(config, 'turn/start', { threadId: 'c1' }), null);
  assert.equal(chatToolsStarted(config, 'c1'), true);
  assert.deepEqual(config.chatTools.threads.c1, { compass_mode: 'advanced' });
  assert.equal(researchInstructionsFor(config, 'thread/resume', { threadId: 'c1' }), RESEARCH_INSTRUCTIONS);
  assert.equal(researchInstructionsFor(config, 'thread/resume', { threadId: 'k1' }), null, 'a Code session never');
  chatToolsAction(config, { op: 'set', threadId: 'c1', settings: { compass_mode: null, enabled_web_search: false } });
  assert.equal(codexWebSearchFor(config, 'thread/resume', { threadId: 'c1' }), 'disabled');
  assert.equal(researchInstructionsFor(config, 'thread/resume', { threadId: 'c1' }), null);
  // A version keeps the switches; a deleted conversation's go with it.
  assert.equal(chatToolsCopied(config, 'c1', 'c2'), true);
  assert.deepEqual(config.chatTools.threads.c2, config.chatTools.threads.c1);
  assert.equal(chatToolsForgotten(config, 'c2'), true);
  assert.equal(chatToolsForgotten(config, 'c2'), false);
  assert.throws(() => chatToolsAction(config, { op: 'set', threadId: 'ghost', settings: { compass_mode: null } }), /Unknown session\./);
  assert.throws(() => chatToolsAction(config, { op: 'set', threadId: null, settings: { other: 1 } }), /Unsupported operation\./);
  assert.throws(() => chatToolsAction(config, { op: 'drop' }), /Unsupported operation\./);
  assert.deepEqual(chatToolsAction(config, { op: 'read' }), normalizeChatTools(config.chatTools));
});

test('wiring: main.cjs calls the Chat hooks; main.jsx only puts the rows in the + menu; every string has zh-CN', () => {
  const main = read('electron/main.cjs');
  assert.ok(main.includes('codexWebSearchFor(config, p.method, params, requestedSurface) ?? (["disabled", "cached", "live"].includes(config.codexWebSearch)'));
  assert.ok(main.includes('researchInstructionsFor(config, p.method, params, requestedSurface)'));
  assert.ok(main.includes('chatToolsStarted(config, result.thread.id)'));
  assert.ok(main.includes('chatToolsForgotten(config, id)'));
  assert.ok(main.includes('chatToolsCopied('));
  assert.ok(main.includes('case "chat-tools": {'));
  const jsx = read('src/main.jsx');
  assert.ok(jsx.includes('import { useChatTools } from "./use-chat-tools.jsx";'));
  assert.ok(jsx.includes('{chatTools.rows()}\n          </>'));
  assert.ok(jsx.includes('if ((menu?.kind !== "add" && mode !== "chat") || !toolSelection) return;'));
  const hook = read('src/use-chat-tools.jsx');
  for (const key of ['web-search', 'research', 'extended-thinking']) assert.ok(hook.includes(`row('${key}'`), key);
  assert.ok(hook.includes('disabledReason='), 'an unsupported switch shows its reason');
  assert.ok(hook.includes('trailing={<SourceSwitch decorative'), '0.2’s Add menu switch row');
  for (const message of Object.values(chatToolsMessages)) assert.equal(typeof zh[message], 'string', message);
  assert.equal(typeof zh['Web search'], 'string');
});

test('the web search nudge: a reply with a web link (outside code and images) while this conversation doesn’t search', () => {
  assert.equal(hasWebLink('See https://example.com/a for more.'), true);
  assert.equal(hasWebLink('Visit www.example.org today.'), true);
  assert.equal(hasWebLink('[docs](https://example.com)'), true);
  assert.equal(hasWebLink('[mail](mailto:a@b.c) and [top](#top)'), false);
  assert.equal(hasWebLink('Run `curl https://example.com` here.'), false, 'inline code');
  assert.equal(hasWebLink('```sh\ncurl https://example.com\n```\nDone.'), false, 'a fenced block');
  assert.equal(hasWebLink('![chart](https://example.com/c.png)'), false, 'an image');
  assert.equal(hasWebLink('No links here.'), false);
  const codex = { kind: 'codex' };
  const text = 'Source: https://example.com';
  assert.equal(webSearchNudge({ text, support: codex, settings: { enabled_web_search: false } }), true);
  assert.equal(webSearchNudge({ text, support: codex, settings: {} }), false, 'searching (the global default)');
  assert.equal(webSearchNudge({ text, support: { kind: 'none' }, settings: { enabled_web_search: false } }), false, 'nothing can search');
  assert.equal(typeof zh[WEB_SEARCH_NUDGE], 'string');
  const jsx = read('src/main.jsx');
  assert.ok(jsx.includes('notice={chatTools.nudge(footer.text, { streaming: footer.turnId === state.active[current] })'));
});
