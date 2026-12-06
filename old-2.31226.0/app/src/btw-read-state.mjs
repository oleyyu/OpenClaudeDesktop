// Native 0.1 /btw read state & shown side-session reporter (zero 0.2 generated slice imports).
import { useEffect } from 'react';

const hosts = [];
const shown = [];
const reported = [];
const deferred = new WeakMap();
const sent = new WeakMap();
let flushQueued = false;

const live = () => hosts[hosts.length - 1] ?? null;
const has = (metadata, id) => Object.prototype.hasOwnProperty.call(metadata, id);

function flushShown() {
  flushQueued = false;
  const host = live();
  if (typeof host?.reportShown !== 'function') return;
  const ids = [...new Set(reported)];
  const key = ids.join('\n');
  if (sent.get(host) === key) return;
  sent.set(host, key);
  host.reportShown(ids);
}

function queueFlush() {
  if (flushQueued) return;
  flushQueued = true;
  queueMicrotask(flushShown);
}

export function useReportShownSession(id) {
  useEffect(() => {
    if (id === undefined) return undefined;
    reported.push(id);
    shown.push(id);
    const host = live();
    const metadata = host?.metadata?.() ?? {};
    if (metadata[id]?.unread === true) host?.markRead?.(id);
    else if (host && !has(metadata, id)) deferred.get(host)?.add(id);
    queueFlush();
    return () => {
      const index = reported.lastIndexOf(id);
      if (index !== -1) reported.splice(index, 1);
      const shownIndex = shown.lastIndexOf(id);
      if (shownIndex !== -1) shown.splice(shownIndex, 1);
      queueFlush();
    };
  }, [id]);
}

export function shownSideSessions() {
  return [...new Set(reported)];
}

export function isShownSideSession(id) {
  return typeof id === 'string' && shown.includes(id);
}

export function markUnreadUnlessShown(id) {
  const host = live();
  if (!host || !id) return false;
  if (isShownSideSession(id) || host.paneShows?.(id) === true) return false;
  host.markUnread?.(id);
  return true;
}

export function bindBtwReadState(host) {
  hosts.push(host);
  if (!deferred.has(host)) deferred.set(host, new Set());
  queueFlush();
  return () => {
    const index = hosts.lastIndexOf(host);
    if (index !== -1) hosts.splice(index, 1);
    queueFlush();
  };
}

export function settleDeferredReads(host) {
  const waiting = deferred.get(host);
  if (!waiting?.size || live() !== host) return;
  const metadata = host.metadata?.() ?? {};
  for (const id of [...waiting]) {
    if (!has(metadata, id)) continue;
    waiting.delete(id);
    if (metadata[id]?.unread === true && isShownSideSession(id)) host.markRead?.(id);
  }
}
