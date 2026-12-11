// Native 0.1 MCP App / Visualize (`show_widget`) card & JSON-RPC sandbox bridge.
// Uses 0.1's native CSS tokens and components; zero 0.2 generated slice imports.
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Icon } from './icons';
import {
  findMcpAppTool,
  groupAroundMcpAppRows,
  mcpAppRowKind,
  mcpCallOf,
  officialToolName,
  sessionMcpAppServers,
  toMcpAppTool,
  MCP_APP_ROW,
} from './mcp-app-model.mjs';
import { t } from '../electron/i18n/index.mjs';
import './source-mcp-app.css';

// ---- Session server store (desktop:call "mcp-app:servers") ----
export const MCP_APP_REPOLL_MS = Object.freeze([2e3, 5e3, 15e3, 3e4, 6e4]);
export const MCP_APP_WARM_REPOLL_MS = 5e3;
const EMPTY_SERVERS = Object.freeze([]);
const sessionServers = new Map(); // sessionId → server[]
const serverListeners = new Set();
const listings = new Map(); // sessionId → {pending, segments, settled, attempt, timer, lastAt}
const modelContextBySession = new Map(); // sessionId → Map(toolId → {toolName, content?, structuredContent?})
const prefillers = new Map(); // sessionId → {current: fn}
const nestedOwners = new Map(); // child thread id → owning session id
const MAX_NESTED_OWNERS = 512;

const now = () => Date.now();
const notifyServers = () => { for (const fn of serverListeners) fn(); };
const subscribeServers = fn => { serverListeners.add(fn); return () => serverListeners.delete(fn); };

function desktopCall() {
  const call = globalThis.window?.desktop?.call;
  return typeof call === 'function' ? call : null;
}

const unsettled = reply => reply === null || reply?.core?.unavailable === 'read_failed' || reply?.core?.pending === true
  || (reply?.core?.unavailable === 'not_connected' && reply?.core?.reason === undefined);

function scheduleRepoll(sessionId, entry) {
  if (entry.timer !== null) return;
  const delay = MCP_APP_REPOLL_MS[entry.attempt];
  if (delay === undefined) return;
  entry.timer = setTimeout(() => {
    entry.timer = null;
    entry.attempt += 1;
    if (listings.get(sessionId) === entry) listServers(sessionId);
  }, delay);
}

function listServers(sessionId) {
  const call = desktopCall();
  if (!call || !sessionId) return null;
  let entry = listings.get(sessionId);
  if (!entry) listings.set(sessionId, entry = { pending: null, segments: new Set(), settled: false, attempt: 0, timer: null, lastAt: 0 });
  if (entry.pending) return entry.pending;
  entry.lastAt = now();
  entry.pending = Promise.resolve().then(() => call('mcp-app:servers', { sessionId }))
    .then(reply => {
      sessionServers.set(sessionId, sessionMcpAppServers(reply));
      notifyServers();
      return reply;
    })
    .catch(error => { console.warn('[MCP App] server listing failed', error?.message ?? error); return null; })
    .then(reply => {
      if (listings.get(sessionId) !== entry) return reply;
      entry.settled = !unsettled(reply);
      if (entry.settled) { entry.attempt = 0; if (entry.timer !== null) { clearTimeout(entry.timer); entry.timer = null; } }
      else scheduleRepoll(sessionId, entry);
      return reply;
    })
    .finally(() => { entry.pending = null; });
  return entry.pending;
}

export function ensureMcpAppServers(sessionId, toolName) {
  if (!sessionId) return null;
  const segment = typeof toolName === 'string' ? /^mcp__(.+?)__/.exec(toolName)?.[1] ?? null : null;
  const entry = listings.get(sessionId);
  const stale = entry && !entry.settled && !entry.pending && entry.timer === null && now() - entry.lastAt > MCP_APP_WARM_REPOLL_MS;
  if (entry && !stale && (!segment || entry.segments.has(segment))) return entry.pending;
  if (stale) entry.attempt = 0;
  const pending = listServers(sessionId);
  if (segment) listings.get(sessionId)?.segments.add(segment);
  return pending;
}

function noteNestedOwner(childId, ownerId) {
  if (typeof childId !== 'string' || !childId || typeof ownerId !== 'string' || !ownerId || childId === ownerId) return;
  if (nestedOwners.get(childId) === ownerId) return;
  nestedOwners.delete(childId);
  nestedOwners.set(childId, ownerId);
  while (nestedOwners.size > MAX_NESTED_OWNERS) nestedOwners.delete(nestedOwners.keys().next().value);
}

export function mcpAppSessionOf(sessionId) {
  let id = sessionId ?? null;
  for (let hops = 0; id && nestedOwners.has(id) && hops < 16; hops += 1) id = nestedOwners.get(id);
  return id;
}

export async function noteMcpAppSendContext(sessionId) {
  const call = desktopCall();
  if (!call || !sessionId) return null;
  const map = modelContextBySession.get(sessionId);
  if (!map || map.size === 0) return null;
  const states = [...map.values()];
  try {
    return await call('mcp-app:tool-states', { sessionId, toolStates: states });
  } catch (error) {
    console.warn('[MCP App] model context not sent', error?.message ?? error);
    return null;
  }
}

function useSessionServers(sessionId) {
  return useSyncExternalStore(
    subscribeServers,
    () => (sessionId ? sessionServers.get(sessionId) ?? EMPTY_SERVERS : EMPTY_SERVERS),
    () => EMPTY_SERVERS,
  );
}

function useMcpAppToolMatcher(sessionId) {
  const servers = useSessionServers(sessionId);
  return useMemo(() => name => !!findMcpAppTool(name, servers), [servers]);
}

export function useMcpAppTranscript({ sessionId, onPrefillComposer }) {
  const isMcpAppTool = useMcpAppToolMatcher(sessionId);
  const prefill = useRef(onPrefillComposer);
  prefill.current = onPrefillComposer;
  useEffect(() => {
    if (!sessionId) return;
    prefillers.set(sessionId, prefill);
    return () => { if (prefillers.get(sessionId) === prefill) prefillers.delete(sessionId); };
  }, [sessionId]);
  return useMemo(() => {
    const isMcpAppItem = item => mcpAppRowKind(item, isMcpAppTool) === MCP_APP_ROW;
    return { isMcpAppTool, isMcpAppItem, group: (groupFn, items, ...args) => groupAroundMcpAppRows(groupFn, items, isMcpAppItem, ...args) };
  }, [isMcpAppTool]);
}

export function useMcpAppRowGrouping(sessionId, ownerId = null) {
  noteNestedOwner(sessionId, ownerId);
  const isMcpAppTool = useMcpAppToolMatcher(mcpAppSessionOf(sessionId));
  return useMemo(() => {
    const isMcpAppItem = item => mcpAppRowKind(item, isMcpAppTool) === MCP_APP_ROW;
    return (groupFn, items, ...args) => groupAroundMcpAppRows(groupFn, items, isMcpAppItem, ...args);
  }, [isMcpAppTool]);
}

// Build sandbox proxy URL with validated CSP query params from resource _meta.ui.csp.
function buildSandboxProxyUrl(baseProxyUrl, csp) {
  if (!baseProxyUrl) return null;
  try {
    const url = new URL(baseProxyUrl);
    const addList = (param, list) => {
      if (!Array.isArray(list) || !list.length) return;
      const cleaned = list.filter(s => typeof s === 'string' && s.trim()).map(s => s.trim());
      if (cleaned.length) url.searchParams.set(param, cleaned.join(' '));
    };
    if (csp && typeof csp === 'object') {
      addList('connect-src', csp.connectDomains);
      addList('resource-src', csp.resourceDomains);
      addList('frame-src', csp.frameDomains);
    }
    return url.toString();
  } catch {
    return baseProxyUrl;
  }
}

function currentThemeMode() {
  try {
    const mode = document.documentElement.dataset.mode || document.documentElement.dataset.colorMode;
    if (mode === 'dark' || mode === 'light') return mode;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function widgetTitle(tool, server) {
  const inputTitle = typeof tool?.input?.title === 'string' ? tool.input.title.trim() : '';
  if (inputTitle) return inputTitle;
  const raw = typeof tool?.name === 'string' ? tool.name.split('__').at(-1) : '';
  return raw ? raw.replace(/_/g, ' ') : server?.name || t('Interactive view');
}

/** Native 0.1 sandboxed MCP App / Visualize iframe card. */
function NativeMcpAppCard({ tool, match, sessionId, onPrefillComposer, fallback }) {
  const [resource, setResource] = useState(null); // { proxyUrl, origin, html, csp, permissions }
  const [loadFailed, setLoadFailed] = useState(false);
  const [height, setHeight] = useState(320);
  const [expanded, setExpanded] = useState(false);
  const iframeRef = useRef(null);
  const readyRef = useRef(false);
  const initializedRef = useRef(false);
  const toolRef = useRef(tool);
  toolRef.current = tool;
  // Expand/Collapse only restyles the card: the iframe stays mounted, so the bridge below must not restart its
  // handshake on it (the widget never sends ui/initialize again). The initialize reply reads the mode from here.
  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;

  const serverKey = match.server.isBuiltIn ? match.server.uuid : match.server.name;
  const resourceUri = match.resourceUri;
  const title = widgetTitle(tool, match.server);

  // Load sandbox origin + ui:// resource HTML once ready (wait while awaiting approval).
  useEffect(() => {
    if (!sessionId || !serverKey || !resourceUri || tool.status === 'awaiting_approval') return undefined;
    const call = desktopCall();
    if (!call) { setLoadFailed(true); return undefined; }
    let live = true;
    setLoadFailed(false);
    Promise.all([
      call('mcp-app:sandbox-origin', { sessionId, server: serverKey }),
      call('mcp-app:read-resource', { sessionId, server: serverKey, uri: resourceUri, originCallId: tool.id || undefined }),
    ]).then(([sandbox, res]) => {
      if (!live) return;
      const entry = Array.isArray(res?.contents) ? res.contents.find(c => typeof c?.text === 'string' && c.text.length > 0) : null;
      if (!sandbox?.proxyUrl || !entry?.text) { setLoadFailed(true); return; }
      const uiMeta = entry._meta?.ui && typeof entry._meta.ui === 'object' ? entry._meta.ui : {};
      const csp = uiMeta.csp && typeof uiMeta.csp === 'object' ? uiMeta.csp : undefined;
      const permissions = uiMeta.permissions && typeof uiMeta.permissions === 'object' ? uiMeta.permissions : undefined;
      const proxyUrl = buildSandboxProxyUrl(sandbox.proxyUrl, csp);
      setResource({ proxyUrl, origin: sandbox.origin, html: entry.text, csp, permissions });
    }).catch(() => { if (live) setLoadFailed(true); });
    return () => { live = false; };
  }, [sessionId, serverKey, resourceUri, tool.id, tool.status === 'awaiting_approval']);

  // Helper to post JSON-RPC to the sandbox iframe.
  const postToFrame = useMemo(() => (message) => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !resource?.origin) return;
    try { win.postMessage(message, resource.origin); } catch {}
  }, [resource?.origin]);

  // Push tool-input / tool-result updates to the initialized widget.
  const pushToolState = useMemo(() => (currentTool) => {
    if (!initializedRef.current || !currentTool) return;
    const args = currentTool.input && typeof currentTool.input === 'object' ? currentTool.input : {};
    if (currentTool.status === 'running') {
      postToFrame({ jsonrpc: '2.0', method: 'ui/notifications/tool-input-partial', params: { arguments: args } });
    } else {
      postToFrame({ jsonrpc: '2.0', method: 'ui/notifications/tool-input', params: { arguments: args } });
      if (currentTool.toolUseResult !== undefined || currentTool.status === 'completed' || currentTool.status === 'error') {
        const result = currentTool.toolUseResult && typeof currentTool.toolUseResult === 'object' && !Array.isArray(currentTool.toolUseResult)
          ? currentTool.toolUseResult
          : { content: Array.isArray(currentTool.toolUseResult) ? currentTool.toolUseResult : [], isError: currentTool.isError === true };
        postToFrame({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: result });
      }
    }
  }, [postToFrame]);

  useEffect(() => { pushToolState(tool); }, [tool, pushToolState]);

  // JSON-RPC 2.0 message bridge with the sandbox proxy iframe.
  useEffect(() => {
    if (!resource) return undefined;
    readyRef.current = false;
    initializedRef.current = false;
    const call = desktopCall();

    const onMessage = (event) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      if (resource.origin && event.origin !== resource.origin) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') return;
      const reply = (result) => { if (msg.id !== undefined) postToFrame({ jsonrpc: '2.0', id: msg.id, result }); };
      const replyError = (code, message) => { if (msg.id !== undefined) postToFrame({ jsonrpc: '2.0', id: msg.id, error: { code, message } }); };

      switch (msg.method) {
        case 'ui/notifications/sandbox-proxy-ready':
          if (readyRef.current) return;
          readyRef.current = true;
          postToFrame({
            jsonrpc: '2.0',
            method: 'ui/notifications/sandbox-resource-ready',
            params: { html: resource.html, ...(resource.csp ? { csp: resource.csp } : {}), ...(resource.permissions ? { permissions: resource.permissions } : {}) },
          });
          return;
        case 'ui/initialize':
          initializedRef.current = true;
          reply({
            protocolVersion: msg.params?.protocolVersion || '2026-01-26',
            hostInfo: { name: 'OpenClaude Desktop', version: '0.1' },
            hostCapabilities: { openLinks: {}, serverTools: {}, serverResources: {}, updateModelContext: { text: {} } },
            hostContext: { theme: currentThemeMode(), displayMode: expandedRef.current ? 'fullscreen' : 'inline' },
          });
          pushToolState(toolRef.current);
          return;
        case 'ui/notifications/initialized':
          initializedRef.current = true;
          pushToolState(toolRef.current);
          return;
        case 'ui/notifications/size-changed': {
          const nextHeight = Number(msg.params?.height);
          if (Number.isFinite(nextHeight) && nextHeight >= 48) {
            setHeight(Math.min(Math.max(Math.ceil(nextHeight), 80), 1600));
          }
          return;
        }
        case 'tools/call':
          if (!call) { replyError(-32000, 'Bridge unavailable'); return; }
          call('mcp-app:call-tool', { sessionId, server: serverKey, name: msg.params?.name, arguments: msg.params?.arguments ?? {} })
            .then(result => reply(result ?? { content: [] }), err => replyError(-32000, String(err?.message ?? err)));
          return;
        case 'resources/read':
          if (!call) { replyError(-32000, 'Bridge unavailable'); return; }
          call('mcp-app:read-resource', { sessionId, server: serverKey, uri: msg.params?.uri })
            .then(result => reply(result ?? { contents: [] }), err => replyError(-32000, String(err?.message ?? err)));
          return;
        case 'resources/list':
          if (!call) { replyError(-32000, 'Bridge unavailable'); return; }
          call('mcp-app:list-resources', { sessionId, server: serverKey })
            .then(resources => reply({ resources: Array.isArray(resources) ? resources : [] }), err => replyError(-32000, String(err?.message ?? err)));
          return;
        case 'ui/message': {
          const parts = Array.isArray(msg.params?.content) ? msg.params.content : [];
          const text = parts.filter(p => p?.type === 'text' && typeof p.text === 'string').map(p => p.text).join('\n').trim();
          const sent = text ? onPrefillComposer?.(text) === true : false;
          reply({ isError: !sent });
          return;
        }
        case 'ui/update-model-context': {
          let map = modelContextBySession.get(sessionId);
          if (!map) modelContextBySession.set(sessionId, map = new Map());
          map.set(toolRef.current.id || toolRef.current.name, {
            toolName: toolRef.current.name,
            ...(Array.isArray(msg.params?.content) ? { content: msg.params.content } : {}),
            ...(msg.params?.structuredContent !== undefined ? { structuredContent: msg.params.structuredContent } : {}),
          });
          reply({});
          return;
        }
        case 'ui/open-link': {
          const url = typeof msg.params?.url === 'string' ? msg.params.url : '';
          if (call && /^https?:\/\//i.test(url)) {
            call('open-external', { url }).then(() => reply({}), () => reply({ isError: true }));
          } else reply({ isError: true });
          return;
        }
        default:
          if (msg.id !== undefined) replyError(-32601, `Unsupported method: ${msg.method}`);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [resource, sessionId, serverKey, postToFrame, pushToolState, onPrefillComposer]);

  // Tell an initialized widget its display mode changed instead of resetting the bridge.
  useEffect(() => {
    if (!initializedRef.current) return;
    postToFrame({ jsonrpc: '2.0', method: 'ui/notifications/host-context-changed', params: { displayMode: expanded ? 'fullscreen' : 'inline' } });
  }, [expanded, postToFrame]);

  if (tool.status === 'awaiting_approval' || loadFailed) return fallback;

  return (
    <div className={`smca-card${expanded ? ' smca-card-expanded' : ''}`} data-mcp-app-card="" data-tool-name={tool.name}>
      <div className="smca-header">
        <span className="smca-title-group">
          <Icon name="SquaresFour" size={14} className="smca-icon" />
          <span className="smca-title">{title}</span>
          {tool.status === 'running' && <span className="smca-status">{t('Rendering…')}</span>}
        </span>
        <button type="button" className="smca-toggle" aria-label={expanded ? t('Collapse') : t('Expand')}
          onClick={() => setExpanded(v => !v)}>
          <Icon name={expanded ? 'X' : 'ArrowsOutSimple'} size={14} />
        </button>
      </div>
      <div className="smca-body" style={expanded ? undefined : { height: `${height}px` }}>
        {resource ? (
          <iframe
            ref={iframeRef}
            className="smca-frame"
            src={resource.proxyUrl}
            sandbox="allow-scripts allow-same-origin allow-forms"
            allow="fullscreen *"
            title={title}
          />
        ) : (
          <div className="smca-loading">{t('Loading interactive view…')}</div>
        )}
      </div>
    </div>
  );
}

/** One MCP call row of the transcript: renders the native 0.1 MCP App card when matched, else fallback. */
export function SourceMcpAppRow({ item, sessionKey: rowSession = null, awaitingApproval = false, turnStart = false, fallback = null }) {
  const sessionKey = mcpAppSessionOf(rowSession);
  const name = officialToolName(item);
  const servers = useSessionServers(sessionKey);
  const match = useMemo(() => (sessionKey && name ? findMcpAppTool(name, servers) : null), [sessionKey, name, servers]);
  useEffect(() => { if (sessionKey && name) ensureMcpAppServers(sessionKey, name); }, [sessionKey, name]);

  const onPrefillComposer = useMemo(() => text => {
    const fill = prefillers.get(sessionKey)?.current;
    return typeof fill === 'function' ? fill(text) === true : false;
  }, [sessionKey]);

  const tool = useMemo(() => (match ? toMcpAppTool(item, { awaitingApproval }) : null), [match, item, awaitingApproval]);
  if (!match || !tool) return fallback;

  return (
    <div className="source-message source-mcp-app-row" data-transcript-item-id={item.id} data-mcp-app-row="" data-turn-start={turnStart || undefined}>
      <NativeMcpAppCard tool={tool} match={match} sessionId={sessionKey} onPrefillComposer={onPrefillComposer} fallback={fallback} />
    </div>
  );
}

export function isMcpCallItem(item) { return mcpCallOf(item) !== null; }

export const mcpAppTranscriptHost = Object.freeze({
  setSessionServers(sessionId, servers) {
    sessionServers.set(sessionId, Array.isArray(servers) ? servers : EMPTY_SERVERS);
    notifyServers();
  },
  reset() {
    for (const entry of listings.values()) if (entry.timer !== null) clearTimeout(entry.timer);
    listings.clear();
    sessionServers.clear();
    modelContextBySession.clear();
    prefillers.clear();
    nestedOwners.clear();
    notifyServers();
  },
});
