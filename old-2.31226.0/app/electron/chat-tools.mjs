// Chat lane (0.3 → 0.2 port, 0.3 electron/chat-context/tools.mjs): a Chat conversation's Web search / Research
// switches where the core gets them. 0.2 has no chat-context contributor framework, so main.cjs calls these directly:
//   · Codex (native) gets the conversation's web_search as its thread config on thread/start|resume (codexWebSearchFor,
//     ahead of the global Settings › Code › Web search);
//   · a tool-selection core's web tools are in the session's tool selection (config.threadTools, the renderer's Add ›
//     Tools mechanism), sent by main with every message;
//   · Research adds the research developer instructions on thread/start|resume (researchInstructionsFor).
// chatToolsAction is main.cjs's "chat-tools" request: the + menu's switches, saved in config.chatTools.
import { sessionSurface } from './surface-policy.mjs';
import { chatSettingsFor, codexWebSearchMode, forgetChatTools, normalizeChatSettings, normalizeChatTools, patchChatTools,
  RESEARCH_INSTRUCTIONS, RESEARCH_MODE, seedChatTools } from './chat-tools-store.mjs';

const CONTEXT_METHODS = new Set(['thread/start', 'thread/resume']);
const resumedThread = (method, params) => (method === 'thread/resume' && typeof params?.threadId === 'string' && params.threadId ? params.threadId : null);

/** The surface a thread/start|resume is for: thread/start names it (takeSurface), thread/resume's is the session's. */
export function contextSurface(config, method, params, requestedSurface = null) {
  if (method === 'thread/start') return requestedSurface ?? null;
  const id = resumedThread(method, params);
  return id ? sessionSurface(id, config?.sessionMetadata ?? {}) : null;
}

/** The research developer instructions for a Chat thread/start|resume with Research on, else null. */
export function researchInstructionsFor(config, method, params, requestedSurface = null) {
  if (!CONTEXT_METHODS.has(method) || contextSurface(config, method, params, requestedSurface) !== 'chat') return null;
  return chatSettingsFor(config?.chatTools, resumedThread(method, params)).compass_mode === RESEARCH_MODE ? RESEARCH_INSTRUCTIONS : null;
}

/**
 * Codex's web_search for a Chat thread/start|resume: the conversation's choice (thread/start: the New chat's), or null to
 * keep the global setting. Any other surface or method: null.
 */
export function codexWebSearchFor(config, method, params, requestedSurface = null) {
  if (!CONTEXT_METHODS.has(method) || contextSurface(config, method, params, requestedSurface) !== 'chat') return null;
  const globalMode = ['disabled', 'cached', 'live'].includes(config?.codexWebSearch) ? config.codexWebSearch : null;
  return codexWebSearchMode(chatSettingsFor(config?.chatTools, resumedThread(method, params)), globalMode);
}

/**
 * thread/start of a Chat conversation: the New chat's switches become the conversation's own (config.chatTools in place;
 * the caller saves). → whether it stored anything (the caller then tells the windows).
 */
export function chatToolsStarted(config, threadId) {
  if (!config?.chatTools || typeof threadId !== 'string' || !threadId) return false;
  const store = seedChatTools(config.chatTools, threadId);
  const seeded = !Object.hasOwn(normalizeChatTools(config.chatTools).threads, threadId) && Object.hasOwn(store.threads, threadId);
  config.chatTools = store;
  return seeded;
}

/** A Chat version (Retry's fork) keeps its conversation's switches. → whether it stored anything. */
export function chatToolsCopied(config, fromId, toId) {
  const clean = normalizeChatTools(config?.chatTools);
  if (typeof fromId !== 'string' || typeof toId !== 'string' || !Object.hasOwn(clean.threads, fromId) || Object.hasOwn(clean.threads, toId)) return false;
  config.chatTools = patchChatTools(clean, toId, clean.threads[fromId]);
  return true;
}

/** A deleted conversation's switches go with it. → whether it had any. */
export function chatToolsForgotten(config, threadId) {
  const clean = normalizeChatTools(config?.chatTools);
  if (!Object.hasOwn(clean.threads, threadId)) return false;
  config.chatTools = forgetChatTools(clean, threadId);
  return true;
}

/**
 * main.cjs "chat-tools": { op: "set", threadId: string|null, settings } patches one conversation's (null: the New chat's)
 * switches; { op: "read" }. Changes config.chatTools in place (the caller saves) and answers the clean store.
 */
export function chatToolsAction(config, p = {}) {
  const store = normalizeChatTools(config.chatTools);
  const threadId = typeof p.threadId === 'string' && p.threadId ? p.threadId : null;
  if (p.op === 'read') return store;
  if (p.op !== 'set') throw new Error('Unsupported operation.');
  if (threadId && ![...(config.threadIds ?? []), ...(config.archivedThreadIds ?? [])].includes(threadId)) throw new Error('Unknown session.');
  const patch = normalizeChatSettings(p.settings);
  if (!Object.keys(patch).length) throw new Error('Unsupported operation.');
  config.chatTools = patchChatTools(store, threadId, patch);
  return config.chatTools;
}
