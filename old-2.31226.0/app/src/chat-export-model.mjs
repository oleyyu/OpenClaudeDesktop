// Chat lane (0.3 → 0.2 port, 0.3 src/source-settings-privacy.jsx runChatExport / localDay / defaultRangeStart): the
// renderer half of exporting Chat conversations from a date range (electron/chat-export.mjs writes the folder). Pure
// apart from the two calls it is handed.
import { historyRoute, loadThreadHistory, readParams } from './thread-history-model.mjs';
import { shownThread, shownTurns } from './composer-attachments-model.mjs';
import { transcriptMarkdown } from './slash-actions-model.mjs';

/** The official dialog's copy (cf400e6a4 uL / lYe, as 0.3 records it) and this host's lines. */
export const CHAT_EXPORT_COPY = Object.freeze({
  title: 'Export chats',
  iconLabel: 'Export chats',
  conversationsFrom: 'Conversations from',
  conversationsPeriod: 'Conversations period',
  startDate: 'Start date',
  endDate: 'End date',
  willInclude: 'Export will include',
  yourConversations: 'Your conversations',
  notIncognito: 'Incognito chats aren’t included.',
  countNone: 'No chats in this range',
  countOne: '{count} chat in this range',
  countOther: '{count} chats in this range',
  invalidRange: 'Choose a valid date range.',
  cancel: 'Cancel',
  export: 'Export',
  started: 'Export started',
  doneOne: 'Exported {count} chat.',
  doneOther: 'Exported {count} chats.',
  failedOne: '{count} chat couldn’t be read.',
  failedOther: '{count} chats couldn’t be read.',
  incomplete: 'Conversation history is incomplete.',
});

/** lYe's segments: All / 30 days / 90 days / Custom. */
export const EXPORT_PERIOD_SEGMENTS = Object.freeze([
  Object.freeze({ value: 'all', label: 'All' }),
  Object.freeze({ value: '30d', label: '30 days' }),
  Object.freeze({ value: '90d', label: '90 days' }),
  Object.freeze({ value: 'custom', label: 'Custom' }),
]);

const LOCAL_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** shared-78 FD: a date as the local day "YYYY-MM-DD". */
export function localDay(date) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** cYe: the custom range starts 180 days before today. */
export function defaultRangeStart(today) {
  const date = new Date(`${today}T00:00:00`);
  date.setDate(date.getDate() - 180);
  return localDay(date);
}

/** SIe: both days set, from ≤ to, neither after today. */
export function isValidRange({ from, to, today }) {
  return LOCAL_DAY.test(from ?? '') && LOCAL_DAY.test(to ?? '') && from <= to && (!today || to <= today);
}

/**
 * One export: main asks for the folder and lists the chats ("begin"); each chat's full history is read the way Export
 * reads one (thread/read, loadThreadHistory, shownThread / shownTurns, transcriptMarkdown) and handed over; "finish"
 * writes conversations.json and shows the folder. null when the folder picker was canceled.
 * desktopCall(action, params): the host call; rpc(method, params): the core request (its result).
 */
export async function runChatExport(desktopCall, rpc, { period = 'all', range = null, onStarted } = {}) {
  const begun = await desktopCall('chat-export', { op: 'begin', period, ...(period === 'custom' && range ? { from: range.from, to: range.to } : {}) });
  if (!begun?.exportId) return null;
  onStarted?.(begun);
  for (const thread of begun.threads ?? []) {
    try {
      const read = await rpc('thread/read', readParams(thread.id, thread));
      const history = await loadThreadHistory(rpc, { threadId: thread.id, thread: read.thread, route: historyRoute(thread) });
      if (history.truncated || history.unavailable) throw new Error(CHAT_EXPORT_COPY.incomplete);
      const turns = shownTurns(history.turns);
      await desktopCall('chat-export', { op: 'conversation', exportId: begun.exportId, threadId: thread.id, markdown: transcriptMarkdown(shownThread(read.thread), turns), turns });
    } catch (error) {
      await desktopCall('chat-export', { op: 'fail', exportId: begun.exportId, threadId: thread.id, reason: error?.message || String(error) });
    }
  }
  return desktopCall('chat-export', { op: 'finish', exportId: begun.exportId });
}
