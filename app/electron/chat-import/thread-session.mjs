// Moving a session to another core (multi-core sidebar: drag a row onto a core, src/core-move-model.mjs): the session
// as the core that owns it shows it — its thread/read turns (Codex Thread items, the shape every core answers with), after
// the display prefix an earlier import left (index.cjs "prefix") — as an ImportedSession (model.mjs), so the import
// strategies (targets.mjs prepareImport / importInto) bring it into the target core like any other agent's history.
// Pure: no I/O. index.cjs "capture" reads the thread while its core runs; ops.mjs prepareThread converts it in the worker.
//
// Item mapping (Codex app-server v2 ThreadItem → model.mjs Item):
//   userMessage {content: [text | image | localImage | mention | skill]}  → user (text and image parts)
//   agentMessage {text}, plan {text}                                     → assistant
//   reasoning {summary, content}                                         → reasoning (plain text only)
//   commandExecution {command, cwd, aggregatedOutput, exitCode, status}  → tool_call shell + tool_result
//   fileChange {changes: [{path, kind, diff}], status}                   → tool_call edit (args.changes) + tool_result
//   mcpToolCall {server, tool, arguments, result, error}                 → tool_call mcp + tool_result
//   webSearch {query, action}                                            → tool_call web + tool_result
//   dynamicToolCall {tool, arguments, contentItems, success}             → tool_call other + tool_result
//   collabAgentToolCall {tool, prompt?, …}                               → tool_call other (its result text when any)
//   contextCompaction {codeDesktop: {summary}}                           → compaction
// Anything else (review mode markers, image views, unknown kinds) is left out: it is not conversation.
import { MAX_RESULT_CHARS, NO_RESULT_TEXT, clip, isRecord, oneLine, sessionKey, toMs } from './model.mjs';

// The chat-import source each core's sessions belong to (model.mjs SOURCES; its label names where the conversation came
// from). A core without one (an Extension Pack of another agent) keeps its own id.
export const CORE_SOURCES = Object.freeze({
  codex: 'codex', deepseek: 'dsh', gemini: 'gemini', kimi: 'kimi', qwen: 'qwen', opencode: 'opencode', mimo: 'mimo', minimax: 'minimax', zcode: 'zcode',
});
export const coreSource = core => (typeof core === 'string' && core ? CORE_SOURCES[core] ?? core : '');

const text = value => (typeof value === 'string' ? value : '');
const firstText = (...values) => values.find(value => typeof value === 'string' && value.trim()) ?? '';

function userParts(content) {
  const parts = [];
  for (const part of Array.isArray(content) ? content : []) {
    if (!isRecord(part)) continue;
    if (part.type === 'text' && text(part.text)) parts.push({ text: part.text });
    else if (part.type === 'localImage' && text(part.path)) parts.push({ image: { mime: null, path: part.path } });
    else if (part.type === 'image' && text(part.url)) parts.push({ image: { mime: null, ...(part.url.startsWith('data:') ? { data: part.url } : { url: part.url }) } });
    // A mention or a skill the user attached: the text a model reads for it, not the file.
    else if ((part.type === 'mention' || part.type === 'skill') && (text(part.name) || text(part.path))) parts.push({ text: `[${part.type}: ${firstText(part.path, part.name)}]` });
  }
  return parts;
}

/** The text a tool item's result shows (MCP content blocks, a dynamic tool's content items, an error). */
function contentText(blocks) {
  return (Array.isArray(blocks) ? blocks : []).map(block => (isRecord(block) ? firstText(block.text, block.content) : '')).filter(Boolean).join('\n');
}

/** One Codex Thread item → the model's items (a tool is its call and its result). */
export function itemsOf(item, { seq, ts = null } = {}) {
  if (!isRecord(item)) return [];
  const id = firstText(item.id) || `item-${seq}`;
  const at = (kind, rest) => ({ seq: 0, kind, ts, parts: [], ...rest });
  const call = (tool, result) => {
    const callId = `move-${id}`;
    const out = [at('tool_call', { tool: { callId, ...tool } })];
    if (result) out.push(at('tool_result', { result: { callId, text: clip(text(result.text), MAX_RESULT_CHARS), isError: result.isError === true, ...(Number.isSafeInteger(result.exitCode) ? { exitCode: result.exitCode } : {}), ...(result.patch ? { patch: result.patch } : {}) } }));
    return out;
  };
  const running = status => status === 'inProgress' || status === 'in_progress' || status === 'pending';
  switch (item.type) {
    case 'userMessage': { const parts = userParts(item.content); return parts.length ? [at('user', { parts })] : []; }
    case 'agentMessage': return text(item.text).trim() ? [at('assistant', { parts: [{ text: item.text }] })] : [];
    case 'plan': return text(item.text).trim() ? [at('assistant', { parts: [{ text: item.text }] })] : [];
    case 'reasoning': {
      const value = [...(Array.isArray(item.summary) ? item.summary : []), ...(Array.isArray(item.content) ? item.content : [])].filter(entry => typeof entry === 'string' && entry.trim()).join('\n\n');
      return value ? [at('reasoning', { reasoning: { text: value } })] : [];
    }
    case 'commandExecution': {
      const command = Array.isArray(item.command) ? item.command.join(' ') : text(item.command);
      if (!command) return [];
      const exitCode = Number.isSafeInteger(item.exitCode) ? item.exitCode : undefined;
      return call({ name: 'shell', rawArgs: command, args: { command, ...(text(item.cwd) ? { cwd: item.cwd } : {}) }, category: 'shell' },
        running(item.status) ? null : { text: text(item.aggregatedOutput), isError: item.status === 'failed' || item.status === 'declined' || (exitCode !== undefined && exitCode !== 0), exitCode });
    }
    case 'fileChange': {
      const changes = (Array.isArray(item.changes) ? item.changes : []).filter(change => isRecord(change) && text(change.path))
        .map(change => ({ path: change.path, kind: isRecord(change.kind) ? change.kind : { type: firstText(change.kind) || 'update' }, diff: text(change.diff) }));
      if (!changes.length) return [];
      const summary = changes.map(change => `${change.kind?.type ?? 'update'} ${change.path}`).join('\n');
      return call({ name: 'apply_patch', rawArgs: summary, args: { changes }, category: 'edit' },
        running(item.status) ? null : { text: item.status === 'failed' || item.status === 'declined' ? `The change was not applied (${item.status}).` : `Applied:\n${summary}`, isError: item.status === 'failed' || item.status === 'declined', patch: changes });
    }
    case 'mcpToolCall': {
      const server = text(item.server), tool = text(item.tool);
      if (!tool) return [];
      const args = isRecord(item.arguments) ? item.arguments : {};
      const failed = !!item.error || item.status === 'failed';
      return call({ name: tool, rawArgs: JSON.stringify(args), args, category: 'mcp', mcp: { server, tool } },
        running(item.status) ? null : { text: failed ? firstText(item.error?.message) || 'The tool failed.' : contentText(item.result?.content) || (item.result?.structuredContent ? JSON.stringify(item.result.structuredContent) : ''), isError: failed });
    }
    case 'webSearch': {
      const url = item.action?.type === 'openPage' ? text(item.action.url) : '';
      const query = firstText(item.query, item.action?.query);
      if (!query && !url) return [];
      return call({ name: 'web_search', rawArgs: url || query, args: url ? { url } : { query }, category: 'web' }, running(item.status) ? null : { text: contentText(item.results) || (url ? `Opened ${url}` : `Searched: ${query}`), isError: item.status === 'failed' });
    }
    case 'dynamicToolCall': case 'collabAgentToolCall': {
      const name = firstText(item.tool, item.type === 'collabAgentToolCall' ? 'agent' : '');
      if (!name) return [];
      const args = isRecord(item.arguments) ? item.arguments : item.type === 'collabAgentToolCall' && text(item.prompt) ? { prompt: item.prompt } : {};
      const failed = item.success === false || item.status === 'failed';
      return call({ name, rawArgs: JSON.stringify(args), args, category: 'other' }, running(item.status) ? null : { text: contentText(item.contentItems) || NO_RESULT_TEXT, isError: failed });
    }
    case 'contextCompaction': return [at('compaction', { compaction: { summary: firstText(item.codeDesktop?.summary, item.summary) || null } })];
    default: return [];
  }
}

/** The model's items of Codex turns, numbered in order. */
export function itemsOfTurns(turns) {
  const out = [];
  for (const turn of Array.isArray(turns) ? turns : []) {
    const ts = toMs(turn?.startedAt ?? turn?.createdAt);
    for (const item of Array.isArray(turn?.items) ? turn.items : []) for (const entry of itemsOf(item, { seq: out.length, ts })) out.push({ ...entry, seq: out.length });
  }
  return out;
}

const firstUserText = turns => {
  for (const turn of Array.isArray(turns) ? turns : []) for (const item of Array.isArray(turn?.items) ? turn.items : [])
    if (item?.type === 'userMessage') { const value = userParts(item.content).map(part => part.text ?? '').join('\n').trim(); if (value) return value; }
  return '';
};

/**
 * The turns a moved session carries: its display prefix (an inject / handoff import's history, which the core itself does
 * not answer with) before its own turns — unless the core's own turns already begin with that history (a core that shows
 * injected items itself), which would show it twice.
 */
export function movedTurns(turns, prefixTurns) {
  const own = Array.isArray(turns) ? turns : [];
  const prefix = Array.isArray(prefixTurns) ? prefixTurns : [];
  if (!prefix.length) return own;
  const first = firstUserText(prefix);
  if (first && firstUserText(own.slice(0, 1)) === first) return own;
  return [...prefix, ...own];
}

/**
 * A session of `core` as an ImportedSession.
 * @param {object} thread thread/read's thread (with turns)
 * @param {{core: string, coreName?: string, prefixTurns?: object[], title?: string}} options
 */
export function sessionFromThread(thread, { core, coreName = null, prefixTurns = null, title = null } = {}) {
  if (!isRecord(thread) || !text(thread.id)) throw new Error('The session couldn’t be read.');
  const source = coreSource(core);
  if (!source) throw new Error('The session’s core is unknown.');
  const turns = movedTurns(thread.turns, prefixTurns);
  const items = itemsOfTurns(turns);
  const name = oneLine(firstText(title, thread.name, thread.title), 300);
  return {
    key: sessionKey(source, thread.id), source, sourceId: thread.id, sourcePath: text(thread.path) || null,
    title: name || null, firstPrompt: oneLine(firstUserText(turns) || text(thread.preview)) || null,
    cwd: text(thread.cwd) || null, gitBranch: text(thread.gitInfo?.branch) || null, model: text(thread.model) || null,
    createdAt: toMs(thread.createdAt), updatedAt: toMs(thread.updatedAt), archived: false, parentId: null, isSubagent: false,
    messageCount: items.filter(item => item.kind === 'user' || item.kind === 'assistant').length,
    fidelity: 'full', experimental: false, warnings: [], ...(coreName ? { coreName } : {}), items,
  };
}
