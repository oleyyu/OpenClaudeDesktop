// Native 0.1 MCP App / Visualize widget card model (zero 0.2 generated slice imports).
// Turns transcript items into MCP App tool shapes and normalizes mcp-app:servers listings.

export const MCP_APP_ROW = 'mcp_app';
export const OWN_SERVER = 'code_desktop';
export const VISUALIZE_SERVER_NAME = 'visualize';
export const VISUALIZE_SERVER_UUID = '6f616b42-0ed8-571e-823f-ee4aca6b7ce9';
export const VISUALIZE_TOOLS = Object.freeze(['show_widget', 'read_me']);

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const str = value => (typeof value === 'string' ? value : '');
const RUNNING = new Set(['inProgress', 'running']);
const STOPPED = new Set(['interrupted', 'cancelled', 'canceled', 'stopped']);
const REFUSED = new Set(['declined', 'denied']);

/** Normalize an MCP server name segment as in mcp__<segment>__<tool>. */
export function mcpServerSegmentOf(server) {
  return String(server ?? '').replace(/[^a-zA-Z0-9_-]/g, '_');
}

/** Whether a tool name refers to the built-in visualize server. */
export function isVisualizeToolName(name) {
  if (typeof name !== 'string') return false;
  return (
    name.startsWith('visualize:') ||
    name.startsWith('mcp__visualize__') ||
    name.startsWith(`mcp__${VISUALIZE_SERVER_UUID}__`) ||
    name.startsWith(`mcp_${VISUALIZE_SERVER_UUID}_`) ||
    name.startsWith('mcp__local_visualize__') ||
    name.startsWith('mcp__internal_visualize__')
  );
}

/** {server, tool} of an MCP call item (the server as the core named it), or null for anything else. */
export function mcpCallOf(item) {
  if (!item || (item.type !== 'mcpToolCall' && item.type !== 'dynamicToolCall')) return null;
  const server = str(item.server) || str(item.namespace);
  const tool = str(item.tool) || str(item.name);
  if (!tool) return null;
  if (server) {
    const name = server.startsWith('mcp__') ? server.slice(5) : server;
    if (item.type === 'dynamicToolCall' && name !== OWN_SERVER) return null;
    return name ? { server: name, tool } : null;
  }
  if (tool.startsWith(`${OWN_SERVER}_`)) return { server: OWN_SERVER, tool: tool.slice(OWN_SERVER.length + 1) };
  const named = /^mcp__(.+?)__(.+)$/.exec(tool);
  return named ? { server: named[1], tool: named[2] } : null;
}

/** The official tool name of an MCP call item (mcp__<segment>__<tool>; built-in visualize under its own name), or null. */
export function officialToolName(item) {
  const call = mcpCallOf(item);
  if (!call) return null;
  if (call.server === OWN_SERVER && VISUALIZE_TOOLS.includes(call.tool)) return `mcp__${VISUALIZE_SERVER_NAME}__${call.tool}`;
  return `mcp__${mcpServerSegmentOf(call.server)}__${call.tool}`;
}

/** Extract ui:// resource URI from a tool's _meta object, or null. */
export function toolResourceUri(toolDef) {
  const meta = record(toolDef?._meta) ? toolDef._meta : null;
  if (!meta) return null;
  const uri = typeof meta.ui?.resourceUri === 'string' ? meta.ui.resourceUri
    : typeof meta['ui/resourceUri'] === 'string' ? meta['ui/resourceUri'] : null;
  return uri && uri.startsWith('ui://') ? uri : null;
}

/** Find the MCP App server & tool definition matching an official tool name (mcp__<segment>__<tool>). */
export function findMcpAppTool(toolName, servers = []) {
  if (typeof toolName !== 'string' || !toolName.startsWith('mcp__')) return null;
  const parsed = /^mcp__(.+?)__(.+)$/.exec(toolName);
  if (!parsed) return null;
  const [, segment, tool] = parsed;
  for (const server of Array.isArray(servers) ? servers : []) {
    const matchesServer = server.name === segment || mcpServerSegmentOf(server.name) === segment
      || (server.isBuiltIn && isVisualizeToolName(toolName));
    if (!matchesServer) continue;
    const def = (Array.isArray(server.tools) ? server.tools : []).find(entry => entry?.name === tool);
    if (!def) continue;
    const resourceUri = toolResourceUri(def);
    if (resourceUri) return { server, tool: def, resourceUri };
  }
  return null;
}

/** "mcp_app" when the call's tool is an MCP App tool of the session, else null. */
export function mcpAppRowKind(item, isMcpAppTool) {
  if (typeof isMcpAppTool !== 'function') return null;
  const name = officialToolName(item);
  return name !== null && isMcpAppTool(name) === true ? MCP_APP_ROW : null;
}

/** Run transcript tool grouping around MCP App rows so each widget call stands alone. */
export function groupAroundMcpAppRows(group, items, isMcpAppItem, ...groupArgs) {
  if (!Array.isArray(items) || typeof isMcpAppItem !== 'function' || !items.some(item => isMcpAppItem(item))) return group(items, ...groupArgs);
  const rows = [];
  let run = [];
  for (const item of items) {
    if (!isMcpAppItem(item)) { run.push(item); continue; }
    if (run.length) rows.push(...group(run, ...groupArgs));
    run = [];
    rows.push(item);
  }
  if (run.length) rows.push(...group(run, ...groupArgs));
  return rows;
}

function parsedArguments(value) {
  if (record(value)) return value;
  if (typeof value === 'string' && value.trim()) { try { const parsed = JSON.parse(value); if (record(parsed)) return parsed; } catch {} }
  return {};
}

function dynamicContent(items) {
  return items.flatMap(entry => {
    if (entry?.type === 'inputText' && typeof entry.text === 'string') return [{ type: 'text', text: entry.text }];
    const url = str(entry?.imageUrl);
    const data = /^data:([^;,]+);base64,(.*)$/s.exec(url);
    return entry?.type === 'inputImage' && data ? [{ type: 'image', mimeType: data[1], data: data[2] }] : [];
  });
}

function errorText(item) {
  if (typeof item.error === 'string') return item.error;
  if (record(item.error) && typeof item.error.message === 'string') return item.error.message;
  return undefined;
}

const shapes = new WeakMap();
/** Normalize a host MCP call item into the widget tool shape. */
export function toMcpAppTool(item, { awaitingApproval = false } = {}) {
  const name = officialToolName(item);
  if (name === null) return null;
  const key = awaitingApproval ? 'awaiting' : 'settled';
  const cached = shapes.get(item)?.[key];
  if (cached) return cached;
  const status = str(item.status);
  const running = RUNNING.has(status), failed = status === 'failed' || item.success === false;
  const stopped = STOPPED.has(status), refused = REFUSED.has(status);
  const output = errorText(item);
  let toolUseResult;
  if (record(item.result) && (Array.isArray(item.result.content) || typeof item.result.content === 'string')) toolUseResult = item.result;
  else if (Array.isArray(item.result)) toolUseResult = item.result;
  else if (Array.isArray(item.contentItems)) toolUseResult = { content: dynamicContent(item.contentItems) };
  const tool = Object.freeze({
    id: str(item.id),
    name,
    status: running ? (awaitingApproval ? 'awaiting_approval' : 'running') : failed || stopped || refused ? 'error' : 'completed',
    input: parsedArguments(item.arguments),
    ...(toolUseResult !== undefined ? { toolUseResult } : {}),
    isError: failed || refused,
    ...(output !== undefined ? { output } : {}),
    ...(stopped ? { interrupted: true } : {}),
    ...(refused ? { rejected: true } : {}),
  });
  shapes.set(item, { ...shapes.get(item), [key]: tool });
  return tool;
}

/** Normalize mcp-app:servers reply into session server descriptors. */
export function sessionMcpAppServers(reply) {
  const list = Array.isArray(reply?.servers) ? reply.servers : [];
  const seen = new Set();
  return list.flatMap(server => {
    const name = str(server?.name);
    if (!name || seen.has(name)) return [];
    seen.add(name);
    const tools = Array.isArray(server.tools) ? server.tools.filter(tool => record(tool) && typeof tool.name === 'string') : [];
    if (server.isBuiltIn === true)
      return [Object.freeze({ uuid: str(server.uuid) || VISUALIZE_SERVER_UUID, name, type: 'local', isBuiltIn: true, sessionOwned: false, tools })];
    return [Object.freeze({ uuid: name, name, type: 'local', isBuiltIn: false, sessionOwned: true, tools, ...(typeof server.status === 'string' ? { status: server.status } : {}) })];
  });
}

/** Whether the running core can serve third-party MCP Apps. */
export function coreServesMcpApps(reply) {
  return reply?.core?.supported === true && reply.core.unavailable === undefined;
}

/** Pending tool permission requests keyed by item id. */
export function pendingMcpAppRequests(items, pendingItemIds) {
  const requests = {};
  if (!Array.isArray(items) || !pendingItemIds?.size) return requests;
  for (const item of items) {
    if (!pendingItemIds.has(item?.id)) continue;
    const name = officialToolName(item);
    if (name !== null) requests[item.id] = { status: 'pending', toolName: name };
  }
  return requests;
}
