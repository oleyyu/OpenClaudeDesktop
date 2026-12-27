import path from 'node:path';
import { itemDeliverables } from '../src/deliverable-records.mjs';
import { sessionSurface } from './surface-policy.mjs';
import fsPaths from './fs-paths.cjs';

const { isAbsoluteHostPath, sameHostPath } = fsPaths;

// Fallback for present_files text blocks carrying Windows drive paths (C:\...) when structuredContent.deliverables
// was dropped by a bridge core (and before renderer deliverable-records.mjs also handles Windows drive prefixes).
function windowsPresentedFallback(item) {
  if (item?.type !== 'mcpToolCall' && item?.type !== 'dynamicToolCall') return null;
  const toolName = item?.tool || item?.name || '';
  if (toolName !== 'present_files' && !toolName.endsWith('__present_files')) return null;
  if (Array.isArray(item.result?.structuredContent?.deliverables)) return null;
  const paths = (Array.isArray(item.result?.content) ? item.result.content : [])
    .filter((part) => part?.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text.trim())
    .filter((text) => /^[A-Za-z]:[\\/]/.test(text) && !text.includes('\n'));
  if (!paths.length) return null;
  return [...new Set(paths)].map((file) => ({ path: file, title: file.split(/[\\/]/).pop() || file }));
}

export function recordArtifactItem(config, threadId, item, now = Date.now(), { platform = process.platform } = {}) {
  if (!item || item.status !== 'completed' || item.error || item.result?.isError || !['chat', 'cowork'].includes(sessionSurface(threadId, config.sessionMetadata))) return false;
  const cwd = config.threadMetadata?.[threadId]?.cwd;
  if (!cwd || !isAbsoluteHostPath(cwd, { platform })) return false;
  const winStyle = platform === 'win32' && (process.platform === 'win32' || /^[A-Za-z]:/.test(cwd) || /^[\\/]{2}/.test(cwd));
  const pApi = winStyle ? path.win32 : path;
  const records = { ...config.localArtifacts };
  let changed = false;
  const deliverables = itemDeliverables(item) ?? windowsPresentedFallback(item) ?? [];
  const files = [...deliverables, ...(Array.isArray(item.codeDesktop?.artifacts) ? item.codeDesktop.artifacts : [])];
  if (item.type === 'fileChange') for (const entry of item.changes ?? []) files.push({ path: entry.path, deleted: entry.kind?.type === 'delete' });
  for (const file of files) {
    if (typeof file?.path !== 'string' || !file.path.trim() || file.path.includes('\0')) continue;
    const absolute = pApi.resolve(cwd, file.path);
    let key = JSON.stringify([threadId, absolute]);
    let previous = records[key];
    if (!previous && platform === 'win32') {
      const existingKey = Object.keys(records).find((candidate) => records[candidate]?.threadId === threadId && sameHostPath(records[candidate]?.path, absolute, { platform }));
      if (existingKey) { key = existingKey; previous = records[existingKey]; }
    }
    if (previous && previous.updatedAtMs > now) continue;
    if (file.deleted) { records[key] = { ...previous, key, threadId, path: absolute, itemId: item.id, deleted: true, updatedAtMs: now }; changed = true; continue; }
    if (previous?.itemId === item.id && previous.description === (file.description ?? '')) continue;
    records[key] = { ...previous, key, threadId, deleted: false, path: absolute, title: previous?.title || file.title || pApi.basename(absolute), description: file.description ?? '', itemId: item.id,
      createdAtMs: previous?.createdAtMs ?? now, updatedAtMs: now };
    changed = true;
  }
  if (changed) config.localArtifacts = records;
  return changed;
}
export function artifactRows(config) {
  const known = new Set([...(config.threadIds ?? []), ...(config.archivedThreadIds ?? [])]);
  return Object.values(config.localArtifacts ?? {}).filter(entry => !entry.deleted && known.has(entry.threadId) && sessionSurface(entry.threadId, config.sessionMetadata) !== 'code')
    .sort((a, b) => Number(!!b.starred) - Number(!!a.starred) || b.updatedAtMs - a.updatedAtMs);
}
export function updateArtifact(config, request) {
  const entry = artifactRows(config).find(entry => entry.key === request.key);
  if (!entry) throw new Error('Artifact not found.');
  if (typeof request.starred !== 'boolean') throw new Error('Invalid artifact pin.');
  entry.starred = request.starred;
  return entry;
}

export async function backfillArtifacts(config, request, indexed = new Set()) {
  const { historyRoute, readParams, loadThreadHistory } = await import('../src/thread-history-model.mjs');
  const failed = [];
  for (const threadId of new Set([...(config.threadIds ?? []), ...(config.archivedThreadIds ?? [])])) {
    if (indexed.has(threadId) || sessionSurface(threadId, config.sessionMetadata) === 'code') continue;
    try {
      const known = config.threadMetadata?.[threadId];
      const route = historyRoute(known);
      const read = await request('thread/read', readParams(threadId, known));
      const history = await loadThreadHistory(request, { threadId, thread: read.thread, route });
      if (history.unavailable || history.truncated) { failed.push(threadId); continue; }
      if (read.thread?.cwd) config.threadMetadata[threadId] = { ...known, ...read.thread, turns: undefined };
      for (const turn of history.turns) for (const item of turn.items ?? [])
        recordArtifactItem(config, threadId, item, (turn.completedAt ?? turn.startedAt ?? read.thread?.updatedAt ?? Date.now() / 1000) * 1000);
      indexed.add(threadId);
    } catch { failed.push(threadId); }
  }
  return { records: artifactRows(config), incomplete: failed.length > 0 };
}

export async function readArtifact(config, key, readFile, { force = false, platform = process.platform } = {}) {
  const record = artifactRows(config).find(record => record.key === key);
  if (!record) throw new Error('Artifact not found.');
  const root = config.threadMetadata?.[record.threadId]?.cwd;
  if (typeof root !== 'string' || !isAbsoluteHostPath(root, { platform })) throw new Error('The session working directory is not available yet.');
  const winStyle = platform === 'win32' && (process.platform === 'win32' || /^[A-Za-z]:/.test(root) || /^[\\/]{2}/.test(root));
  const pApi = winStyle ? path.win32 : path;
  const file = await readFile(root, pApi.relative(root, record.path), { force: force === true });
  return { file, root, fullPath: record.path, displayPath: pApi.relative(root, record.path), title: record.title };
}
