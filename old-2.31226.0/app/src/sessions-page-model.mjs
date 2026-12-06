// Native 0.1 Sessions management page model (zero src/generated/ imports).
import { sessionArchived, sessionName } from './sidebar-model.js';
import { sessionTimestampMs } from './home-model.mjs';

export function isSessionArchived(session, metadata = {}) {
  return sessionArchived(session, metadata);
}

export function isListedSession(session) {
  return !!session && typeof session.id === 'string' && session.id.length > 0 && session.ephemeral !== true;
}

export function sortSessionPageRows(rows, sortBy = 'recent') {
  const list = Array.isArray(rows) ? [...rows] : [];
  return list.sort((a, b) => {
    if (sortBy === 'title') return String(a.title ?? '').localeCompare(String(b.title ?? ''));
    if (sortBy === 'created') return (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0);
    return (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0);
  });
}

export function buildSessionsPageRows({ sessions = [], metadata = {}, surface = 'code', query = '', sortBy = 'recent', activeIds = null } = {}) {
  const wantArchived = surface === 'archived';
  const needle = String(query ?? '').trim().toLocaleLowerCase();
  const rows = [];
  for (const session of Array.isArray(sessions) ? sessions : []) {
    if (!isListedSession(session)) continue;
    const archived = isSessionArchived(session, metadata);
    if (archived !== wantArchived) continue;
    const meta = metadata[session.id] ?? {};
    const title = sessionName(session, metadata);
    const cwd = session.cwd || meta.cwd || '';
    if (needle && !`${title} ${cwd}`.toLocaleLowerCase().includes(needle)) continue;
    const updatedAtMs = sessionTimestampMs(session, 'updated') ?? 0;
    const createdAtMs = sessionTimestampMs(session, 'created') ?? updatedAtMs;
    rows.push({
      id: session.id,
      session,
      title,
      cwd,
      archived,
      pinned: meta.pinned === true,
      unread: meta.unread === true,
      running: activeIds ? activeIds.has(session.id) : false,
      updatedAtMs,
      createdAtMs,
    });
  }
  return sortSessionPageRows(rows, sortBy);
}
