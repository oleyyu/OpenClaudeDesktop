// Desktop product surfaces are independent of a core's permission modes.
// Old sessions without a surface belong to Code; never reclassify their history.
export const SURFACES = Object.freeze(['chat', 'cowork', 'code']);
export const validSurface = value => SURFACES.includes(value);
export const sessionSurface = (id, metadata = {}) => validSurface(metadata?.[id]?.surface) ? metadata[id].surface : 'code';
export const surfaceDraftKey = (surface = 'code', side = 0) => `${surface === 'code' ? 'epitaxy' : surface}-draft${side ? '-split' : ''}`;
export const surfaceSessions = (sessions, surface, metadata) => sessions.filter(session => surface === 'code' ? sessionSurface(session.id, metadata) === 'code' : sessionSurface(session.id, metadata) !== 'code');
export const surfaceInstructions = surface => surface === 'chat'
  ? 'You are a conversational assistant in OpenClaude Desktop. Answer the user directly in their language. Help with writing, explanation, analysis and brainstorming. Do not inspect the working directory unless the user asks about files. Do not edit files or execute commands. Use attached files only as context when requested.'
  : surface === 'cowork'
    ? 'You are a task assistant in OpenClaude Desktop Cowork. Help the user complete work with documents, research, data and files. For multi-step work, maintain a concise plan using the plan tool. Work in the selected working directory. Preserve source files unless asked to change them. Create useful deliverables and link to their actual file paths in the final answer. Follow the user language; do not claim work finished without checking the result.'
    : '';

// UI-only request metadata must not leak into native core protocols.
export function takeSurface(params) {
  const value = params.codeDesktop?.surface;
  if (value === undefined) return null;
  if (!validSurface(value)) throw new Error('Choose a valid workspace.');
  const { surface, ...rest } = params.codeDesktop;
  if (Object.keys(rest).length) params.codeDesktop = rest;
  else delete params.codeDesktop;
  return surface;
}

// bugcheck-1206 #1-#3/#38 (ported from 0.3 enforceChatReadOnly): a Chat session is read-only (permission-policy.mjs
// threadPermissionParams mode 'chat'), and main holds it there whatever the renderer sent: a renderer that took a Chat
// session for Code (a fork, a reload, a session window) asked with Code's permissions. The surface is the request's own
// for thread/start, else the thread's recorded one (sessionMetadata), so a resume or a turn can't leave it by naming
// another surface. thread/start|resume get the read-only sandbox, turn/start and codeDesktop/thread/permissions a
// readOnly sandboxPolicy without network. A permission hint (codeDesktop.permissionMode, which hinted bridges read
// before the sandbox) is held to 'chat'. On a core without hints (Codex) the approval policy is `never`, as the
// renderer's Chat asks: on-request would let the core ask to leave the read-only sandbox.
// Returns true when the request is a Chat session's.
export const CHAT_READ_ONLY_METHODS = Object.freeze(['thread/start', 'thread/resume', 'turn/start', 'codeDesktop/thread/permissions']);
export function enforceChatReadOnly(method, params, { surface = null, metadata = {}, hints = false } = {}) {
  if (!CHAT_READ_ONLY_METHODS.includes(method) || !params || typeof params !== 'object') return false;
  const chat = method === 'thread/start' ? surface === 'chat'
    : surface === 'chat' || (typeof params.threadId === 'string' && sessionSurface(params.threadId, metadata) === 'chat');
  if (!chat) return false;
  if (params.codeDesktop && typeof params.codeDesktop === 'object' && params.codeDesktop.permissionMode !== undefined && params.codeDesktop.permissionMode !== 'chat')
    params.codeDesktop = { ...params.codeDesktop, permissionMode: 'chat' };
  if (hints !== true && method !== 'codeDesktop/thread/permissions' && params.approvalPolicy !== undefined) params.approvalPolicy = 'never';
  if (params.collaborationMode?.mode === 'plan') params.collaborationMode = { ...params.collaborationMode, mode: 'default' };
  if (method === 'turn/start' || method === 'codeDesktop/thread/permissions') {
    if (params.sandboxPolicy !== undefined && params.sandboxPolicy?.type !== 'readOnly') params.sandboxPolicy = { type: 'readOnly', networkAccess: false };
    if (params.permissions !== undefined) { delete params.permissions; params.sandboxPolicy = { type: 'readOnly', networkAccess: false }; }
    return true;
  }
  if (params.permissions !== undefined) delete params.permissions;
  if (hints !== true && params.approvalPolicy === undefined) params.approvalPolicy = 'never';
  params.sandbox = 'read-only';
  return true;
}
