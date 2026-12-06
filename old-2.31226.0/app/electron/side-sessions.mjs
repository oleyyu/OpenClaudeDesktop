// Side sessions for the 0.1 interface (Claude Desktop 2.31226.0, GrowthBook 2371478310): the host's stand-in for the
// official claudeCodeSessionManager methods the ccd_session server calls (electron/generated/side-sessions/ccd-session.mjs,
// bx), and the turn-end notes, parent wake and "Linked sessions now" roster that go with them. The tool layer
// (descriptions, schemas, argument checks, result texts) is the original 2.31226.0 server; this file follows that
// version's session manager (index.chunk-D5UeOeQn.js uq / iF / wF / WP: startSideSession, proposeSideSession,
// startProposedSideSession, handOffToSideSession, offerAnswer, acceptSideSessionOffer, notifyParentOfSideSessionTurn,
// maybeWakeParentAfterSideSessions, linkedRosterLineFor), ported from the 0.2 host's (claude-ui-lab-wt/side-sessions,
// written against 2.42304.0) with 2.31226.0's own texts: one wake event (CF), the turn note "finished a turn" (DAC_J-Sw
// u) for every turn a started session ends, and the roster heading UP. The host's sessions:
//
// - A session is a core thread. The ids the model sees are the official `local_<id>` (t.U2 + the thread id), so the
//   renderer's session_id pattern and the prompts' [title](#local_<id>) links read them; tools take either form.
// - A fresh session is thread/start + thread/name/set + turn/start through main's own rpc pipeline (the composer's, as a
//   routine's start), its first message the original brief. A fork is thread/fork of the running parent (as /btw does)
//   then the same turn/start. Its lineage is sessionMetadata.spawnedFrom {sessionId, taskId, title, sideSession, name,
//   wakeParent?, handOff?, sharedCheckout?, sharedFolder?}, plus forkedFrom for a fork (the sidebar nests by it).
// - The official system prompt append (iy / oy for a started session, $v for any session that may start one) becomes the
//   first turn's hidden <system-reminder> (the started session) and the app tools' instructions (hy, main.cjs).
// - "Is the user at the keyboard" (cH: turnInput.open && person) is a turn the renderer's composer sent (requestRpc with
//   a sender) or steered; turns main starts (a side session's brief, a wake, a routine, a Monitor event) are not.
// - Turn-end notes and the roster are system reminders queued for the parent's next turn; the wake is the original
//   <side-sessions-event> sent as a background turn (workflow-tool-service notice) once the parent is idle and none of the
//   sessions it started is working.
// Not here: cloud and SSH targets, other folders, presets and repositories (the place arguments are refused), the
// start-count approval card, picks and retries of a failed start from the session's row.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  enqueueProposal, proposalTldr, sideSessionBrief, sideSessionChildNote, sharedNotesLine, sideSessionTitle, stripReservedTags,
  childModel, childEffort, isEffort, TASK_ID_PATTERN,
} from './generated/side-sessions/ccd-session.mjs';
import { reportQuote, sideSessionTurnNote } from './generated/side-sessions/side-notes.mjs';
import { SIDE_SESSIONS_EVENT, LINKED_ROSTER } from './generated/side-sessions/wake.mjs';

export const LOCAL_PREFIX = 'local_';
export const external = (id) => (typeof id === 'string' && id && !id.startsWith(LOCAL_PREFIX) ? `${LOCAL_PREFIX}${id}` : id);
export const internal = (id) => (typeof id === 'string' && id.startsWith(LOCAL_PREFIX) ? id.slice(LOCAL_PREFIX.length) : id);
// The official tool names in a reminder, as this host serves them (agent-tools/turn-plan.mjs hostNames).
export const hostNames = (text) => String(text).replace(/mcp__ccd_(?:session_mgmt|session|turn)__/g, 'mcp__code_desktop__');

const PROPOSAL_TTL = 6048e5; // rb: 7 days
const BRIEF_LIMIT = 32e3; // ob
const RESOLVED_LIMIT = 100;
const NOTE_LIMIT = 32;
const STARTS_BEFORE_ASK = 10; // Gd / sideSessionOfferCanAsk
const WAKES_BEFORE_PERSON = 10; // wakeWaitsForPerson
const ROSTER = LINKED_ROSTER; // UP
const RESERVED_NAMES = ['parent', 'top', 'self']; // EX
const HAND_OFF_PREAMBLE = "Continue the task you were in the middle of in this conversation - it was handed to you so the user could keep talking in the original session. Pick up exactly where the work stopped and finish it. If this session runs in its own fresh worktree it was normally cut from the original session's branch tip (check `git log -1` if unsure); anything the original session left uncommitted is not there — re-create it from the remaining plan. Remaining plan:\n\n";
const FRESH_BACKGROUND = 'context "fresh" needs a background of at least 80 characters (the overall goal, decisions and constraints so far, how this piece fits) — the new session knows nothing else about this conversation. Add it, or use context "fork".';
const PLACES_REFUSED = 'This app can start a session only in this session\'s own project here: host, cwd, environment, repository and preset are not available. Drop them, or tell the user they can start it themselves from the New session page.';
const CLOUD_REFUSED = 'Cloud sessions are not available in this app; start it with target "local", or tell the user.';
// DX: the short name a linked session is reached by.
const slug = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-+$/, '');
// Official permission modes the tool takes (t.pp) → the host's, least to most permissive (fD: never above the parent).
const MODE_OF = { default: 'ask', acceptEdits: 'acceptEdits', plan: 'plan', auto: 'auto', bypassPermissions: 'bypass' };
const RANK = { plan: 0, ask: 1, acceptEdits: 2, auto: 3, bypass: 4 };

/**
 * createSideSessions(deps): the manager. deps (main.cjs):
 *   getConfig(), save(), sidebarChanged()                     config, persistence, the sidebar snapshot
 *   rpc(method, params)                                       main's validated core pipeline (requestRpc without a sender)
 *   request(method, params), decorateThread(method, params), onThreadCreated(params, thread)   thread/fork as /btw does
 *   emitSessionList(op, thread)                               the session list of every window
 *   prepareWorktree({cwd, branch, skipWithoutCommits})        worktree-prepare.mjs
 *   gitBranch(cwd)                                            the folder's checked-out branch, or ''
 *   turnContext()                                             {hints, autoReview, customization, networkAccess}
 *   threadPermission(p) / turnPermission(p)                   permission-policy.mjs threadPermissionParams / turnPermissionParams
 *   turnOptions(id), permissionOf(id), idle(id), notice(id, {prompt})   workflow-tool-service (a session's last turn, its wake)
 *   isRunning(id), needsUser(id)                              liveWork, a pending approval or question
 *   notesRoot                                                 <userData>/side-session-notes
 *   instructions                                              the Code start's developer instructions (no customization)
 *   emit(event)                                               renderer events ({kind:'side-sessions', sessionId})
 *   notify({sessionId, taskId, title})                        the offer's system notification
 */
export function createSideSessions(deps) {
  const { getConfig, save, sidebarChanged = () => {}, rpc, request, decorateThread = (_m, p) => p, onThreadCreated = () => {},
    emitSessionList = () => {}, prepareWorktree, gitBranch = async () => '', turnContext = async () => ({}),
    threadPermission, turnPermission, turnOptions = () => null, permissionOf = () => null, idle = () => false,
    notice = async () => false, isRunning = () => false, needsUser = () => false, notesRoot, instructions = '',
    emit = () => {}, notify = () => {}, now = Date.now, log = console } = deps;

  const offerWaiters = new Map(); // taskId → {parentId, resolve}
  const offerBriefs = new Map(); // taskId → {parentId, title, child: Promise<id|undefined>}
  const pendingPerson = new Map(); // thread → the next turn/started is the user's
  const turnInput = new Map(); // thread → {person, open}
  const turnText = new Map(); // child → {text, report}
  const startsInFlight = new Map(); // parent → count
  const claims = new Map(); // parent → Set(taskId) being started (pendingPopSpawnsInFlight)

  const config = () => getConfig();
  const meta = (id) => config().sessionMetadata?.[id];
  const known = (id) => typeof id === 'string' && (config().threadIds?.includes(id) || config().archivedThreadIds?.includes(id));
  const archived = (id) => !!config().archivedThreadIds?.includes(id);
  const thread = (id) => config().threadMetadata?.[id];
  const titleOf = (id) => thread(id)?.name || meta(id)?.spawnedFrom?.title || 'session';
  function session(id) {
    const key = internal(id);
    if (!known(key)) throw new Error('Session not found.');
    return key;
  }
  // The official per-session fields (backgroundTaskSuggestions, resolvedBackgroundTaskSuggestions,
  // sideSessionStartsSinceUserMessage, …), persisted in the session's metadata.
  function state(id) {
    const cfg = config();
    cfg.sessionMetadata ??= {};
    const record = cfg.sessionMetadata[id] ??= {};
    const value = record.sideSessionState && typeof record.sideSessionState === 'object' ? record.sideSessionState : {};
    record.sideSessionState = value;
    value.proposals = Array.isArray(value.proposals) ? value.proposals : [];
    value.resolved = value.resolved && typeof value.resolved === 'object' ? value.resolved : {};
    value.notes = Array.isArray(value.notes) ? value.notes : [];
    return value;
  }
  const changed = (id) => { try { save(); } catch (error) { log.warn?.('Side sessions not saved:', error?.message ?? error); } emit({ kind: 'side-sessions', sessionId: id }); };
  const resolvedMark = (st, id, value) => {
    st.resolved[id] = value;
    const keys = Object.keys(st.resolved);
    for (const key of keys.slice(0, Math.max(0, keys.length - RESOLVED_LIMIT))) delete st.resolved[key];
  };

  // ---- the lineage
  const isSide = (m) => m?.spawnedFrom?.sideSession === true && typeof m.spawnedFrom.sessionId === 'string' && !m.lineageDetached;
  const isClaudeSide = (m) => isSide(m) && m.spawnedFrom.userFork !== true && m.spawnedFrom.btw !== true;
  const parentOf = (id) => (isSide(meta(id)) ? meta(id).spawnedFrom.sessionId : undefined);
  function liveSideSessionsOf(id) {
    const cfg = config(), off = new Set(cfg.archivedThreadIds ?? []);
    return (cfg.threadIds ?? []).filter((child) => child !== id && !off.has(child) && isClaudeSide(cfg.sessionMetadata?.[child]) && cfg.sessionMetadata[child].spawnedFrom.sessionId === id);
  }
  function rootOf(id) {
    let at = id;
    for (let depth = 0; depth < 32; depth++) { const up = parentOf(at); if (!up || !known(up)) break; at = up; }
    return at;
  }
  function family(id, { includeArchived = false } = {}) {
    const cfg = config(), all = [...(cfg.threadIds ?? []), ...(includeArchived ? cfg.archivedThreadIds ?? [] : [])];
    const root = rootOf(id), out = [root], seen = new Set(out);
    for (let i = 0; i < out.length && out.length < 256; i++)
      for (const child of all) if (!seen.has(child) && isClaudeSide(cfg.sessionMetadata?.[child]) && cfg.sessionMetadata[child].spawnedFrom.sessionId === out[i]) { seen.add(child); out.push(child); }
    return out;
  }
  function linkedSessionName(parentId, title, requested, self) {
    const base = slug(requested) || slug(title) || 'session';
    const taken = new Set([...RESERVED_NAMES, ...family(parentId, { includeArchived: true }).flatMap((id) => (id !== self && meta(id)?.spawnedFrom?.name ? [meta(id).spawnedFrom.name] : []))]);
    if (!taken.has(base)) return base;
    for (let n = 2; n < 100; n++) { const name = `${base.slice(0, 21)}-${n}`; if (!taken.has(name)) return name; }
    return `${base.slice(0, 19)}-${crypto.randomUUID().slice(0, 4)}`;
  }

  // ---- who is at the keyboard (cz / lz)
  /** requestRpc saw a turn/start (person: the composer sent it). */
  function noteTurnStart(params, { person }) {
    const id = params?.threadId;
    if (typeof id !== 'string') return;
    pendingPerson.set(id, person === true);
    if (person === true) noteHumanMessage(id);
  }
  /** The user typed into a running turn (turn/steer, or a queued message): typed past any offer. */
  function noteSteer(id, { asCommand = false } = {}) {
    if (typeof id !== 'string' || !known(id)) return;
    const input = turnInput.get(id);
    if (input?.open) turnInput.set(id, { ...input, person: true });
    noteHumanMessage(id);
    keepPendingOffers(id, asCommand ? 'as_command' : true);
  }
  function noteHumanMessage(id) {
    if (!known(id)) return;
    const st = state(id);
    if (st.startsSinceUserMessage || st.wakesSinceUserMessage) { st.startsSinceUserMessage = 0; st.wakesSinceUserMessage = 0; changed(id); }
  }
  const atKeyboard = (id) => { const input = turnInput.get(id); return input?.open === true && input.person === true; };
  const unattended = (id) => !!(meta(id)?.scheduledTaskId || meta(id)?.agentDispatched);

  // assertCanStartSideSession
  function assertCanStart(id, mode = 'start', { owedTaskId, named = false } = {}) {
    if (meta(id)?.surface && meta(id).surface !== 'code') throw new Error('Starting sessions is not supported for this session.');
    if (thread(id)?.remoteTarget || thread(id)?.sshConfig || thread(id)?.wslConfig) throw new Error('Starting sessions is not supported for this session.');
    if (unattended(id)) throw new Error('Starting sessions requires a user at the keyboard; this session runs unattended (scheduled or remotely dispatched).');
    if (mode === 'start' && !atKeyboard(id))
      throw new Error(owedTaskId === undefined
        ? `Start sessions only on the user's own words to you here; this turn runs an automated event, another session's message, or the task another session gave you. ${named ? 'Start the session' : 'Propose the session instead (initiation "own_initiative"), or start it'} once the user asks you here.`
        : `This call sent nothing: the brief for ${owedTaskId}, the offer the user accepted, is sent only on a turn the user typed to you here, and the app does not count this turn as one. Do not propose, start or do that task on this turn. In one line, tell the user that the task they chose a new session for has not started. Then carry on with whatever else this turn needs, or end it. If they write to you here while you are still working, make this call again then, unless they say otherwise, with the brief written only from what they asked for. Once you stop, treat the offer as lapsed: start that task only if they ask again.`);
  }
  function noteStartGranted(id) {
    const st = state(id);
    st.startsSinceUserMessage = (st.startsSinceUserMessage ?? 0) + 1;
    changed(id);
  }

  // ---- the parent's place and settings
  const worktreeOf = (id) => { const cwd = thread(id)?.cwd; return typeof cwd === 'string' && config().worktreeOrigins?.[cwd] ? cwd : undefined; };
  const originOf = (id) => { const cwd = thread(id)?.cwd; return config().worktreeOrigins?.[cwd] || meta(id)?.originCwd || cwd; };
  function parentSettings(id) {
    const options = turnOptions(id) ?? {};
    const permission = permissionOf(id) ?? config().permission ?? 'auto';
    return { model: options.model ?? meta(id)?.model ?? config().model, effort: options.effort ?? meta(id)?.effort ?? config().effort, permission };
  }
  function childPermission(parent, requested) {
    const asked = MODE_OF[requested] ?? (RANK[requested] !== undefined ? requested : undefined);
    return asked !== undefined && RANK[asked] <= (RANK[parent] ?? 0) ? asked : parent;
  }
  async function notesFolder(parentId) {
    if (!notesRoot) return undefined;
    const folder = path.join(notesRoot, parentId);
    try { await fs.promises.mkdir(folder, { recursive: true, mode: 0o700 }); return folder; } catch { return undefined; }
  }

  // ---- proposals (backgroundTaskSuggestions)
  function findPending(id, taskId) {
    const st = state(id), item = st.proposals.find((entry) => entry.id === taskId);
    if (item && claims.get(id)?.has(taskId)) return 'spawn_in_flight';
    if (item && item.expiresAt !== undefined && item.expiresAt <= now()) { resolveProposal(id, item, false, { expired: true }); return 'expired'; }
    if (item) return { pending: item };
    const done = st.resolved[taskId];
    return done === 'started' || done === 'started_notified' ? 'already_started' : done === 'dismissed' ? 'already_dismissed' : done === 'expired' ? 'expired' : 'not_found';
  }
  function claimableProposal(id, taskId) {
    const found = findPending(id, taskId);
    if (typeof found !== 'string') return found.pending;
    throw new Error({
      already_started: `Proposal ${taskId} was already started; nothing to start. If the user wants another session for it, call start_session with initiation "user_asked".`,
      already_dismissed: `Proposal ${taskId} was dismissed; don't start it unless the user asks again (then call start_session with initiation "user_asked").`,
      expired: `Proposal ${taskId} expired unstarted; if the user still wants it, call start_session with initiation "user_asked".`,
      spawn_in_flight: `Proposal ${taskId} is being started right now; nothing to do.`,
      not_found: `No pending proposal with id ${taskId} in this session (never proposed here, cleared with the conversation, or aged out). Call start_session with initiation "user_asked" if the user wants it.`,
    }[found]);
  }
  // resolveBackgroundTaskSuggestion: the proposal leaves the queue; a waiting offer gets its answer.
  function resolveProposal(id, item, launched, how = {}) {
    const st = state(id);
    st.proposals = st.proposals.filter((entry) => entry.id !== item.id);
    resolvedMark(st, item.id, launched ? 'started' : how.expired ? 'expired' : 'dismissed');
    changed(id);
    if (item.offer) answerOffer(id, item.id, launched ? { kind: 'started', sessionId: how.childSessionId ? external(how.childSessionId) : undefined }
      : how.abandoned ? { kind: 'abandoned' } : { kind: 'kept', ...(how.typedPast ? { typedPast: true, ...(how.typedPast === 'as_command' ? { asCommand: true } : {}) } : {}) });
  }
  function answerOffer(id, taskId, answer) {
    const waiter = offerWaiters.get(taskId);
    if (!waiter || waiter.parentId !== id) return;
    offerWaiters.delete(taskId);
    waiter.resolve(answer);
  }
  function keepPendingOffers(id, typedPast) {
    for (const item of [...state(id).proposals])
      if (item.offer && item.accepted !== true && !claims.get(id)?.has(item.id)) resolveProposal(id, item, false, typedPast ? { typedPast } : undefined);
  }
  function proposeSideSession(id, request) {
    const parentId = session(id);
    assertCanStart(parentId, 'propose');
    const st = state(parentId);
    const open = request.offer ? st.proposals.find((entry) => entry.offer === true && entry.briefFilled !== true) : undefined;
    if (open && offerWaiters.has(open.id))
      throw new Error(`An offer is already on its card (${open.id}); carry on here — the user answers that one, or dismiss_task it first if this request replaced it.`);
    if (open) resolveProposal(parentId, open, false, { abandoned: true });
    const title = sideSessionTitle(request.title), prompt = String(request.prompt ?? '').trim();
    if (!prompt && !request.offer) throw new Error('prompt is required.');
    const background = String(request.background ?? '').trim();
    if (!request.offer && request.context === 'fresh' && background.length < 80) throw new Error(FRESH_BACKGROUND);
    if (request.context === 'fork' && request.useWorktree !== undefined)
      throw new Error('use_worktree only applies to context "fresh"; a fork\'s checkout follows this session (its own worktree from a worktree session, else the same folder).');
    if (request.target === 'cloud') throw new Error(CLOUD_REFUSED);
    const brief = prompt ? sideSessionBrief(request.context, prompt, background) : '';
    if (brief.length > BRIEF_LIMIT) throw new Error(`The brief plus background is too long (${brief.length} > ${BRIEF_LIMIT} characters); shorten it — the session can read files itself.`);
    const parent = parentSettings(parentId), fresh = request.context === 'fresh';
    const useWorktree = request.useWorktree ?? (worktreeOf(parentId) ? true : undefined);
    const model = request.model ? childModel(parent.model, request.model) : undefined;
    const effort = isEffort(request.effort) ? (parent.effort === undefined ? request.effort : childEffort(parent.effort, request.effort)) : undefined;
    const permissionMode = request.permissionMode === undefined ? undefined : childPermission(parent.permission, request.permissionMode);
    const taskId = `task_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`, expiresAt = now() + PROPOSAL_TTL;
    const item = { id: taskId, title, prompt: brief, ...(prompt ? { tldr: proposalTldr(prompt) } : {}), context: request.offer ? 'fresh' : request.context,
      ...(fresh && useWorktree !== undefined ? { useWorktree } : {}), ...(fresh && !request.offer && model && model !== parent.model ? { model } : {}),
      ...(fresh && !request.offer && effort && effort !== parent.effort ? { effort } : {}), ...(!request.offer && permissionMode ? { permissionMode } : {}),
      expiresAt, createdAt: now(), ...(request.offer ? { offer: true } : {}), ...(request.offer && request.toolUseId ? { toolUseId: request.toolUseId } : {}),
      ...(request.offer && st.lastPersonPrompt ? { asked: st.lastPersonPrompt } : {}) };
    const protectedIds = new Set([...(claims.get(parentId) ?? []), ...offerWaiters.keys()]);
    const { queue, evicted } = enqueueProposal(st.proposals, item, protectedIds);
    st.proposals = queue;
    for (const gone of evicted) resolvedMark(st, gone.id, 'dismissed');
    changed(parentId);
    log.info?.(`[side-sessions] ${request.offer ? 'offered' : 'proposed'} ${taskId} <- ${parentId}`);
    const named = (entry) => ({ id: entry.id, title: entry.title });
    return { taskId, title, expiresAt, others: queue.filter((entry) => entry.id !== taskId).map(named), evicted: evicted.map(named) };
  }
  function dismissBackgroundTaskSuggestionById(id, taskId) {
    const parentId = internal(id);
    if (!known(parentId)) return 'session_not_found';
    const found = findPending(parentId, taskId);
    if (typeof found === 'string') return found;
    resolveProposal(parentId, found.pending, false, { abandoned: true });
    return 'dismissed';
  }
  /** The renderer's card: Start (launched) or Do it here / dismiss (not launched). */
  function popBackgroundTaskSuggestionById(id, taskId, launched) {
    const parentId = internal(id);
    if (!known(parentId)) return false;
    const item = state(parentId).proposals.find((entry) => entry.id === taskId);
    if (!item) return false;
    resolveProposal(parentId, item, launched === true);
    return true;
  }

  // ---- offers
  function sideSessionOfferCanAsk(id) {
    const parentId = internal(id);
    if (!known(parentId) || !atKeyboard(parentId)) return 'nobody';
    const st = state(parentId);
    if (st.offersMuted) return 'muted';
    const preference = config().ccNewTaskPrompt;
    if (preference === 'here') return 'always_here';
    if (preference === 'new_session') return (st.startsSinceUserMessage ?? 0) >= STARTS_BEFORE_ASK ? 'yes' : 'always_new_session';
    return 'yes';
  }
  function awaitSideSessionOffer(id, taskId, signal, { notify: show = true } = {}) {
    const parentId = internal(id);
    const item = known(parentId) ? state(parentId).proposals.find((entry) => entry.id === taskId) : undefined;
    if (!item) return Promise.resolve({ kind: 'abandoned' });
    return new Promise((resolve) => {
      const abandon = () => {
        const pending = state(parentId).proposals.find((entry) => entry.id === taskId);
        if (pending && !claims.get(parentId)?.has(taskId)) resolveProposal(parentId, pending, false, { abandoned: true });
        else answerOffer(parentId, taskId, { kind: 'abandoned' });
      };
      offerWaiters.set(taskId, { parentId, resolve: (answer) => { signal?.removeEventListener?.('abort', abandon); resolve(answer); } });
      emit({ kind: 'side-sessions', sessionId: parentId });
      if (show) { try { notify({ sessionId: parentId, taskId, title: item.title, sessionTitle: titleOf(parentId) }); } catch {} }
      if (signal?.aborted) abandon(); else signal?.addEventListener?.('abort', abandon, { once: true });
    });
  }
  function acceptSideSessionOffer(id, taskId, accept = {}) {
    const parentId = internal(id);
    if (!known(parentId)) return false;
    const st = state(parentId), item = st.proposals.find((entry) => entry.id === taskId && entry.offer === true);
    if (!item || !offerWaiters.has(taskId)) return false;
    if (accept.target === 'cloud') return false;
    if (accept.auto && (st.startsSinceUserMessage ?? 0) >= STARTS_BEFORE_ASK) return false;
    item.accepted = true;
    if (typeof accept.useWorktree === 'boolean') item.useWorktree = accept.useWorktree;
    changed(parentId);
    answerOffer(parentId, taskId, { kind: 'accepted', ...(accept.auto ? { auto: true } : {}) });
    // prepareAcceptedOffer: the session opens now and waits for its brief.
    const child = startProposedSideSession(parentId, taskId, 'model', { prepareOffer: true }).then((result) => internal(result.sessionId), (error) => {
      log.warn?.(`[side-sessions] offer ${taskId} prepare failed: ${error?.message ?? error}`);
      if (offerBriefs.get(taskId)?.child === child) offerBriefs.delete(taskId);
      return undefined;
    });
    offerBriefs.set(taskId, { parentId, title: item.title ?? 'New task', child });
    return true;
  }
  function muteSideSessionOffers(id) {
    const parentId = internal(id);
    if (!known(parentId)) return;
    const st = state(parentId);
    if (st.offersMuted) return;
    keepPendingOffers(parentId);
    st.offersMuted = true;
    changed(parentId);
  }
  function isAcceptedOfferFill(id, taskId) {
    if (offerBriefs.get(taskId)?.parentId === id) return true;
    const item = state(id).proposals.find((entry) => entry.id === taskId);
    return item?.offer === true && item.accepted === true && item.briefFilled !== true;
  }
  async function sendOfferBrief(parentId, taskId, pending, brief, wakeParent) {
    const prompt = stripReservedTags(String(brief?.prompt ?? '').trim()), background = stripReservedTags(String(brief?.background ?? '').trim());
    if (!prompt || background.length < 80)
      throw new Error(`The user chose New session for ${taskId} and it is already open: call start_session with proposal_id "${taskId}", prompt, and a background of at least 80 characters — nothing else.`);
    if (brief?.context === 'fork') throw new Error(`That session already started fresh; send prompt and background for ${taskId} instead of context "fork".`);
    const text = sideSessionBrief('fresh', prompt, background);
    if (text.length > BRIEF_LIMIT) throw new Error(`The brief plus background is too long (${text.length} > ${BRIEF_LIMIT} characters); shorten it — the session can read files itself.`);
    const child = await pending.child;
    if (!child || !known(child)) { offerBriefs.delete(taskId); throw new Error(`The session for ${taskId} could not be started (the user saw why). Do the task in this session as usual.`); }
    offerBriefs.delete(taskId);
    if (meta(child)?.sideSessionChild) meta(child).sideSessionChild = { ...meta(child).sideSessionChild, awaitingBrief: false };
    const folder = await notesFolder(parentId);
    if (wakeParent && !meta(child).spawnedFrom.wakeParent) { meta(child).spawnedFrom = { ...meta(child).spawnedFrom, wakeParent: true }; changed(child); }
    try { await firstTurn(child, `Task (from the session that started this one):\n${text}${folder ? `\n\n${sharedNotesLine(folder)}` : ''}`); }
    catch (error) {
      throw new Error(`The session "${pending.title}" (${external(child)}) is open but its brief could not be delivered (${String(error?.message ?? error)}). Re-send it with SendMessage (\`to\`: ${external(child)}), or do the task here.`);
    }
    return { sessionId: external(child), title: pending.title, target: 'local' };
  }
  /** markNotRunning → dropUnbriefedOffers: a turn that ended with an accepted offer and no brief. */
  function dropUnbriefedOffers(id) {
    for (const [taskId, pending] of offerBriefs) if (pending.parentId === id) offerBriefs.delete(taskId);
    for (const item of [...state(id).proposals])
      if (item.offer && item.accepted && !claims.get(id)?.has(item.id)) resolveProposal(id, item, false, { abandoned: true });
  }

  // ---- starting
  async function startProposedSideSession(id, taskId, how, options = {}) {
    const parentId = session(id);
    if (how === 'model' && !options.prepareOffer && isAcceptedOfferFill(parentId, taskId)) assertCanStart(parentId, 'start', { owedTaskId: taskId });
    const pending = offerBriefs.get(taskId);
    if (pending && pending.parentId === parentId && !options.prepareOffer) return sendOfferBrief(parentId, taskId, pending, options.brief, options.wakeParent);
    const item = claimableProposal(parentId, taskId);
    if (item.offer) {
      if (!item.accepted) throw new Error(`Offer ${taskId} is still on its card: nothing starts until the user presses New session there. Carry on with whatever else the turn needs, or end it.`);
    } else if (options.brief) throw new Error('proposal_id starts the proposal exactly as proposed — drop prompt, background and context. To run it differently, dismiss_task the proposal and call start_session with the new details.');
    // The card's picks (Options: worktree, model, effort, mode) apply to a click.
    if (how === 'click' && options.picks && typeof options.picks === 'object') {
      const parent = parentSettings(parentId), picks = options.picks;
      if (typeof picks.useWorktree === 'boolean') item.useWorktree = picks.useWorktree;
      if (typeof picks.model === 'string' && picks.model) item.model = picks.model;
      if (isEffort(picks.effort) || typeof picks.effort === 'string') item.effort = picks.effort;
      if (typeof picks.permissionMode === 'string') item.permissionMode = childPermission(parent.permission, picks.permissionMode);
    }
    const context = item.context === 'fork' ? 'fork' : 'fresh';
    return { ...(await startSideSession(parentId, {
      title: item.title ?? (item.prompt.split('\n')[0] || 'Proposed task'), prompt: item.prompt, context,
      ...(context === 'fresh' ? { useWorktree: item.useWorktree, model: item.model, effort: item.effort } : {}),
      ...(item.permissionMode !== undefined ? { permissionMode: item.permissionMode } : {}),
      target: 'local', wakeParent: options.wakeParent, proposalId: taskId, toolUseId: options.toolUseId, signal: options.signal,
      ...(options.prepareOffer ? { awaitingBrief: true } : {}),
    }, how === 'click' ? 'click' : 'proposal')), target: 'local' };
  }

  async function startSideSession(id, request, how = 'call') {
    const parentId = session(id);
    assertCanStart(parentId, how === 'click' ? 'click' : 'start', { named: request.place?.repository !== undefined });
    if (request.target === 'cloud' || request.place?.target === 'cloud') throw new Error(CLOUD_REFUSED);
    if (request.place) throw new Error(PLACES_REFUSED);
    if (how !== 'click') noteStartGranted(parentId);
    const title = sideSessionTitle(request.title), prompt = stripReservedTags(String(request.prompt ?? '').trim());
    const awaitingBrief = request.awaitingBrief === true && how === 'proposal';
    if (!prompt && !awaitingBrief) throw new Error('prompt is required.');
    const background = stripReservedTags(String(request.background ?? '').trim());
    if (request.context === 'fresh' && how === 'call' && background.length < 80) throw new Error(FRESH_BACKGROUND);
    const parentWorktree = worktreeOf(parentId);
    if (request.context === 'fork') {
      if (request.useWorktree === true && !parentWorktree)
        throw new Error('use_worktree is not supported with context: "fork" from a plain checkout — the fork continues in the same folder. Start a "fresh" session for isolated parallel edits instead.');
      if (request.useWorktree === false)
        throw new Error('use_worktree: false only applies to context "fresh". A "fork" gets its own worktree when this session has or had a worktree of its own, or is set up to make one with EnterWorktree (commit first — uncommitted edits stay here); otherwise it stays in this folder. To share this session\'s folder, use context "fresh" with use_worktree: false if this session allows it.');
    }
    if (request.signal?.aborted) throw new Error('This start was cancelled; nothing started.');
    const brief = sideSessionBrief(request.context, prompt, background);
    const parent = parentSettings(parentId);
    const permission = childPermission(parent.permission, request.permissionMode);
    const sharesFolder = request.context === 'fresh' && request.useWorktree === false;
    const spawnedFrom = { sessionId: parentId, taskId: request.proposalId ?? `task_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`, title, sideSession: true,
      ...(request.wakeParent ? { wakeParent: true } : {}), ...(sharesFolder && parentWorktree ? { sharedCheckout: true } : {}) };
    const claim = request.proposalId === undefined ? undefined : claimProposal(parentId, request.proposalId, how !== 'click');
    startsInFlight.set(parentId, (startsInFlight.get(parentId) ?? 0) + 1);
    let child, failure;
    try {
      const folder = await notesFolder(parentId);
      const task = brief + (folder ? `\n\n${sharedNotesLine(folder)}` : '');
      if (request.context === 'fork') {
        child = await forkInto(parentId, { title, spawnedFrom, handOff: request.startedBy === 'hand_off', requestedName: request.name, permission });
      } else {
        const useWorktree = sharesFolder ? false : (!!parentWorktree || request.useWorktree === true);
        const cwd = sharesFolder && parentWorktree ? parentWorktree : originOf(parentId);
        child = await freshInto(parentId, { title, spawnedFrom, cwd, useWorktree, requestedName: request.name, permission,
          model: (how === 'click' ? request.model : childModel(parent.model, request.model)) ?? parent.model,
          effort: how === 'click' && typeof request.effort === 'string' ? request.effort : isEffort(request.effort) ? childEffort(parent.effort, request.effort) : parent.effort });
      }
      claim?.settle(child);
      if (!awaitingBrief) {
        const message = request.context === 'fork' ? `Task (from the session that started this one):\n${brief}` : task;
        firstTurn(child, message).catch((error) => failedToStart(parentId, child, title, error)).finally(() => { releaseSlot(parentId); maybeWake(parentId); });
      } else { meta(child).sideSessionChild = { ...meta(child).sideSessionChild, awaitingBrief: true }; save(); releaseSlot(parentId); }
      refreshRoster(child);
      log.info?.(`[side-sessions] side session (${request.context}) ${child} <- ${parentId}`);
      return { sessionId: external(child), title, name: meta(child)?.spawnedFrom?.name };
    } catch (error) {
      failure = error;
      releaseSlot(parentId);
      throw error;
    } finally { if (!child) claim?.release(failure); }
  }
  const releaseSlot = (id) => { const left = (startsInFlight.get(id) ?? 1) - 1; if (left > 0) startsInFlight.set(id, left); else startsInFlight.delete(id); };
  function claimProposal(parentId, taskId, byModel) {
    claimableProposal(parentId, taskId);
    const set = claims.get(parentId) ?? new Set();
    claims.set(parentId, set.add(taskId));
    emit({ kind: 'side-sessions', sessionId: parentId });
    const done = () => !!claims.get(parentId)?.delete(taskId);
    return {
      settle: (child) => {
        if (!done()) return;
        const st = state(parentId), item = st.proposals.find((entry) => entry.id === taskId);
        if (item) resolveProposal(parentId, item, true, { startedByModel: byModel, childSessionId: child });
        if (!byModel) queueNote(parentId, `side-start:${taskId}`, `The user started your proposal ${taskId} ("${sideSessionTitle(item?.title ?? taskId)}") as session ${external(child)}. It runs on its own; a note reaches you when it ends a turn.`);
        resolvedMark(st, taskId, 'started_notified');
        changed(parentId);
      },
      release: () => { if (done()) emit({ kind: 'side-sessions', sessionId: parentId }); },
    };
  }
  function inherit(parentId) {
    const source = meta(parentId) ?? {}, out = {};
    for (const key of ['surface', 'projectId', 'environmentId', 'serviceTier', 'originCwd', 'baseBranch']) if (Object.hasOwn(source, key)) out[key] = source[key];
    return out;
  }
  function record(child, parentId, spawnedFrom, { requestedName, title, forked = false, extra = {} }) {
    const cfg = config();
    cfg.sessionMetadata ??= {};
    const name = linkedSessionName(parentId, title, requestedName, child);
    cfg.sessionMetadata[child] = { ...inherit(parentId), ...(cfg.sessionMetadata[child] ?? {}), ...extra,
      ...(forked ? { forkedFrom: parentId } : {}), spawnedFrom: { ...spawnedFrom, name }, sideSessionChild: { boundaryPending: true } };
    if (cfg.threadTools?.[parentId] && !cfg.threadTools[child]) cfg.threadTools[child] = structuredClone(cfg.threadTools[parentId]);
    save();
    sidebarChanged();
  }
  async function freshInto(parentId, { title, spawnedFrom, cwd, useWorktree, requestedName, permission, model, effort }) {
    let folder = cwd;
    if (useWorktree && prepareWorktree) {
      const branch = meta(parentId)?.baseBranch || await gitBranch(worktreeOf(parentId) ?? cwd).catch(() => '') || '';
      const prepared = await prepareWorktree({ cwd, branch, skipWithoutCommits: true });
      if (typeof prepared === 'string' && prepared) folder = prepared;
    }
    const context = await turnContext();
    const permissionParams = { mode: 'code', permission, hints: context.hints, autoReview: context.autoReview };
    const start = unwrap(await rpc('thread/start', { cwd: folder, model, ...threadPermission(permissionParams),
      ...(context.customization === true || !instructions ? {} : { developerInstructions: instructions }),
      codeDesktop: { ...threadPermission(permissionParams).codeDesktop, surface: 'code' } }));
    const child = start?.thread?.id;
    if (typeof child !== 'string' || !child) throw new Error('The core did not create a session.');
    record(child, parentId, { ...spawnedFrom, ...(!useWorktree && !spawnedFrom.sharedCheckout ? { sharedFolder: true } : {}) },
      { requestedName, title, extra: { model, ...(effort !== undefined ? { effort } : {}), sideSessionTurn: { cwd: folder, permission, model, effort } } });
    try { unwrap(await rpc('thread/name/set', { threadId: child, name: title })); } catch (error) { log.warn?.('[side-sessions] title not set:', error?.message ?? error); }
    return child;
  }
  async function forkInto(parentId, { title, spawnedFrom, handOff, requestedName, permission }) {
    const parentWorktree = worktreeOf(parentId);
    let cwd;
    if (parentWorktree && prepareWorktree) {
      const branch = await gitBranch(parentWorktree).catch(() => '') || meta(parentId)?.baseBranch || '';
      const prepared = await prepareWorktree({ cwd: originOf(parentId), branch, skipWithoutCommits: true });
      if (typeof prepared === 'string' && prepared) cwd = prepared;
    }
    const context = await turnContext();
    const params = decorateThread('thread/fork', { threadId: parentId, ...threadPermission({ mode: 'code', permission, hints: context.hints, autoReview: context.autoReview }),
      ...(cwd ? { cwd } : {}), ...(thread(parentId)?.historyMode === 'legacy' ? {} : { excludeTurns: true }) });
    const result = await request('thread/fork', params);
    const forked = result?.thread;
    const child = forked?.id;
    if (typeof child !== 'string' || !child || child === parentId || known(child)) throw new Error('Fork did not register.');
    const cfg = config();
    const { turns, ...metadata } = forked;
    void turns;
    metadata.name = title;
    cfg.threadIds = [child, ...(cfg.threadIds ?? [])];
    cfg.threadMetadata ??= {};
    cfg.threadMetadata[child] = metadata;
    cfg.stats ??= {};
    cfg.stats[child] ??= { messages: 0, tokens: 0, observedTokens: 0, observedUsage: { input: 0, output: 0, cached: 0, cacheWrite: 0 }, ids: [] };
    const parent = parentSettings(parentId);
    record(child, parentId, { ...spawnedFrom, ...(handOff ? { handOff: true } : {}), ...(!cwd && !parentWorktree ? { sharedFolder: true } : {}),
      ...(!cwd && parentWorktree ? { sharedCheckout: true } : {}) }, { requestedName, title, forked: true,
      extra: { model: typeof result.model === 'string' ? result.model : parent.model, sideSessionTurn: { cwd: metadata.cwd ?? cwd ?? thread(parentId)?.cwd, permission, model: typeof result.model === 'string' ? result.model : parent.model, effort: parent.effort } } });
    try { onThreadCreated(params, forked); } catch (error) { log.warn?.('[side-sessions] app tools not attached:', error?.message ?? error); }
    try { await request('thread/name/set', { threadId: child, name: title }); } catch {}
    emitSessionList('added', { ...forked, name: title });
    return child;
  }
  const unwrap = (result) => { if (result?.__codeDesktopRpcError) throw new Error(result.__codeDesktopRpcError.message); return result; };
  /** The session's first message: its task (an auto-continuation, not the user's), its note in front of it (prepareTurn). */
  async function firstTurn(child, text) {
    const settings = meta(child)?.sideSessionTurn ?? {};
    const context = await turnContext();
    const permissionParams = { mode: 'code', permission: settings.permission ?? 'auto', hints: context.hints, autoReview: context.autoReview,
      cwd: settings.cwd ?? thread(child)?.cwd, networkAccess: context.networkAccess };
    const permissions = turnPermission(permissionParams);
    unwrap(await rpc('turn/start', { threadId: child, cwd: permissionParams.cwd, ...(settings.model ? { model: settings.model } : {}),
      ...(settings.effort !== undefined ? { effort: settings.effort } : {}), input: [{ type: 'text', text, text_elements: [] }], ...permissions,
      codeDesktop: { ...permissions.codeDesktop, workflowTurn: { mode: 'code', permission: permissionParams.permission } } }));
  }
  async function handOffToSideSession(id, { title, remainingPlan, toolUseId, signal }) {
    const plan = String(remainingPlan ?? '').trim();
    if (!plan) throw new Error('remaining_plan is required.');
    return startSideSession(id, { title, context: 'fork', signal, startedBy: 'hand_off', toolUseId, prompt: HAND_OFF_PREAMBLE + plan });
  }
  function failedToStart(parentId, child, title, error) {
    const why = String(error?.message ?? error).replace(/\s+/g, ' ').slice(0, 300);
    log.warn?.(`[side-sessions] ${child} did not start: ${why}`);
    queueNote(parentId, `side-failed:${child}`, `The session "${title}" you started (${external(child)}) failed to start (${why}), so it never received the task and nothing is running for it. Tell the user in a line or two, with the reason, and say they can try again from that session. Unless the user asks, do not do the task here, start it again or send it a message.`, { wakes: true });
  }

  async function listSideSessionStartTargets(id) {
    const parentId = session(id);
    assertCanStart(parentId, 'propose');
    const cfg = config(), off = new Set(cfg.archivedThreadIds ?? []), recent = [];
    const rows = (cfg.threadIds ?? []).filter((t) => !off.has(t)).sort((a, b) => (thread(b)?.updatedAt ?? 0) - (thread(a)?.updatedAt ?? 0));
    for (const t of rows) { const folder = originOf(t); if (folder && !recent.includes(folder) && recent.length < 8) recent.push(folder); }
    return { thisComputer: { projectFolder: originOf(parentId), recentFolders: recent, repositories: {} }, ssh: [], cloud: { available: false, reason: 'not_available_here' }, presets: [] };
  }

  // ---- reports, notes and the wake
  function queueNote(parentId, key, body, { wakes = false } = {}) {
    if (!known(parentId) || archived(parentId)) return;
    const st = state(parentId);
    st.notes = [...st.notes.filter((note) => note.key !== key), { key, body: hostNames(body), at: now(), ...(wakes ? { wakes: true } : {}) }].slice(-NOTE_LIMIT);
    changed(parentId);
    if (wakes) maybeWake(parentId);
  }
  function stateWord(id) {
    if (needsUser(id)) return 'needs the user';
    if (isRunning(id) || (startsInFlight.get(id) ?? 0) > 0) return 'working';
    if (meta(id)?.sideSessionError) return 'failed';
    const pr = thread(id)?.codeDesktop?.pr ?? config().threadMetadata?.[id]?.codeDesktop?.pr;
    return Number.isSafeInteger(pr?.number) ? `done, PR #${pr.number}` : 'idle';
  }
  function rosterFor(id) {
    if (!isClaudeSide(meta(id)) && !liveSideSessionsOf(id).length) return null;
    const members = family(id), root = members[0], up = parentOf(id);
    const items = members.filter((m) => m !== id && m !== up && meta(m)?.spawnedFrom?.btw !== true).map((m) => {
      const by = parentOf(m);
      return `${m === root ? 'top' : meta(m)?.spawnedFrom?.name ?? external(m)} = ${external(m)} (${stateWord(m)}${by && by !== root && by !== id ? `, started by ${meta(by)?.spawnedFrom?.name ?? external(by)}` : ''})`;
    });
    if (!items.length) return null;
    return `${ROSTER} ${items.join('; ')}. To message one, SendMessage with \`to\` set to its id; list_sessions {"linked": true} has titles, folders and branches.`;
  }
  /** refreshLinkedFamilyRoster: each member's next turn carries the family's current state. */
  function refreshRoster(id) {
    for (const member of family(id)) {
      if (archived(member)) continue;
      const text = rosterFor(member);
      const st = state(member);
      if (text !== (st.roster ?? null)) { st.roster = text ?? undefined; changed(member); }
    }
  }
  const remindersOf = (id) => {
    const st = state(id);
    return [...st.notes.map((note) => note.body), ...(st.roster ? [st.roster] : [])];
  };
  const reminderItems = (texts) => texts.map((text) => ({ type: 'text', text: `<system-reminder>\n${text}\n</system-reminder>`, text_elements: [] }));

  /** A core notification (main.cjs receive). */
  function observe(event) {
    const id = event?.params?.threadId;
    if (typeof id !== 'string' || !known(id)) return;
    if (event.method === 'turn/started') {
      turnInput.set(id, { person: pendingPerson.get(id) === true, open: true });
      pendingPerson.delete(id);
      if (isClaudeSide(meta(id))) turnText.set(id, { text: '', report: '' });
      return;
    }
    if (event.method === 'item/completed' && isClaudeSide(meta(id))) {
      const item = event.params.item, entry = turnText.get(id) ?? { text: '', report: '' };
      if (item?.type === 'agentMessage' && typeof item.text === 'string' && item.text.trim()) entry.text = item.text.trim();
      const tool = typeof item?.tool === 'string' ? item.tool : '';
      if ((item?.type === 'mcpToolCall' || item?.type === 'dynamicToolCall') && /(^|__)wrap_up$/.test(tool)) {
        const args = typeof item.arguments === 'string' ? (() => { try { return JSON.parse(item.arguments); } catch { return {}; } })() : item.arguments ?? {};
        const recap = typeof args.recap === 'string' ? args.recap.trim() : '', ask = typeof args.ask === 'string' && args.blocked === true ? args.ask.trim() : '';
        entry.report = [recap, ask].filter(Boolean).join(' ');
      }
      turnText.set(id, entry);
      return;
    }
    if (event.method !== 'turn/completed') return;
    const person = turnInput.get(id)?.person === true;
    turnInput.set(id, { person, open: false });
    const status = event.params.turn?.status;
    const st = state(id);
    st.lastTurnCutShort = status === 'interrupted' || status === 'failed';
    if (person) st.lastTurnByPerson = true; else delete st.lastTurnByPerson;
    dropUnbriefedOffers(id);
    if (isClaudeSide(meta(id))) {
      const entry = turnText.get(id) ?? { text: '', report: '' };
      turnText.delete(id);
      // wF.notifyParentOfSideSessionTurn: the turn's final result (sideSessionLastResult), whatever way it ended.
      notifyParent(id, { report: entry.report || entry.text });
    }
    // A session that finished its turn may be the last one its parent waited for; a parent's own turn may unblock a wake.
    const up = parentOf(id);
    if (up) maybeWake(up);
    maybeWake(id);
  }
  /** notifyParentOfSideSessionTurn (2.31226.0 wF: the note is DAC_J-Sw u, "… finished a turn.") */
  function notifyParent(child, { report }) {
    const m = meta(child), parentId = m.spawnedFrom.sessionId;
    if (!known(parentId)) return;
    const quote = report && report.trim() ? reportQuote(report) : undefined;
    const body = sideSessionTurnNote({ sessionId: external(child), title: sideSessionTitle(titleOf(child)), ...(quote ? { report: quote } : {}),
      ...(archived(parentId) ? { viaArchived: true } : {}) });
    if (archived(parentId)) return;
    const st = state(child);
    st.reportOwed = undefined;
    st.lastTurnByPerson = turnInput.get(child)?.person === true || undefined;
    changed(child);
    queueNote(parentId, `side-turn:${child}`, body);
    refreshRoster(child);
    maybeWake(parentId);
  }
  /** maybeWakeParentAfterSideSessions */
  function maybeWake(parentId) {
    if (!known(parentId) || archived(parentId)) return false;
    const st = state(parentId);
    const children = liveSideSessionsOf(parentId);
    const noted = new Set(st.notes.map((note) => note.key));
    const candidates = children.filter((child) => {
      const cs = state(child);
      return noted.has(`side-turn:${child}`) && !isRunning(child) && cs.lastTurnByPerson !== true && !(cs.lastTurnCutShort && !noted.has(`side-turn:${child}`));
    });
    const failures = st.notes.filter((note) => note.wakes === true);
    if (!candidates.length && !failures.length) return false;
    if (isRunning(parentId) || !idle(parentId) || needsUser(parentId)) return false;
    if ((startsInFlight.get(parentId) ?? 0) > 0 || children.some((child) => isRunning(child))) return false;
    if ((st.wakesSinceUserMessage ?? 0) >= WAKES_BEFORE_PERSON || st.lastTurnCutShort === true) return false;
    const reminders = remindersOf(parentId);
    st.notes = [];
    st.roster = undefined;
    st.wakesSinceUserMessage = (st.wakesSinceUserMessage ?? 0) + 1;
    changed(parentId);
    const prompt = [...reminders.map((text) => `<system-reminder>\n${text}\n</system-reminder>`), hostNames(SIDE_SESSIONS_EVENT)].join('\n');
    Promise.resolve(notice(parentId, { prompt })).then((sent) => {
      if (sent) for (const child of candidates) if (meta(child)?.spawnedFrom?.wakeParent) { meta(child).spawnedFrom = { ...meta(child).spawnedFrom, wakeParent: false }; changed(child); }
    }, (error) => log.warn?.('[side-sessions] wake not sent:', error?.message ?? error));
    return true;
  }

  /**
   * turn/start params as main is about to send them (requestRpc): a started session's note goes in front of its first
   * message; any session's queued notes and roster go with its next turn. Returns a confirm(result) for after the core
   * accepted the turn.
   */
  function prepareTurn(params) {
    const id = params?.threadId;
    if (typeof id !== 'string' || !known(id) || !Array.isArray(params.input) || !params.input.length) return () => {};
    const m = meta(id), texts = [];
    const boundary = isClaudeSide(m) && m.sideSessionChild?.boundaryPending === true;
    if (boundary) {
      const parentId = m.spawnedFrom.sessionId;
      const folder = notesRoot ? path.join(notesRoot, parentId) : undefined;
      texts.push(sideSessionChildNote(external(parentId), folder && fs.existsSync(folder) ? folder : undefined,
        { canStartSessions: true, sharesCheckout: m.spawnedFrom.sharedCheckout === true || m.spawnedFrom.sharedFolder === true, canListSessions: true }));
    }
    const st = state(id), notes = st.notes.map((note) => note.key), reminders = remindersOf(id);
    texts.push(...reminders);
    if (texts.length) params.input = [...reminderItems(texts.map(hostNames)), ...params.input];
    // The shared notes folder is writable from a workspace-write sandbox (official addDirectories).
    const familyRoot = isClaudeSide(m) ? m.spawnedFrom.sessionId : liveSideSessionsOf(id).length ? id : undefined;
    const notes_ = familyRoot && notesRoot ? path.join(notesRoot, familyRoot) : undefined;
    if (notes_ && params.sandboxPolicy?.type === 'workspaceWrite' && Array.isArray(params.sandboxPolicy.writableRoots) && fs.existsSync(notes_) && !params.sandboxPolicy.writableRoots.includes(notes_))
      params.sandboxPolicy = { ...params.sandboxPolicy, writableRoots: [...params.sandboxPolicy.writableRoots, notes_] };
    return (result) => {
      if (typeof result?.turn?.id !== 'string') return;
      const current = state(id);
      current.notes = current.notes.filter((note) => !notes.includes(note.key));
      if (reminders.length) current.roster = undefined;
      if (boundary && meta(id)?.sideSessionChild) meta(id).sideSessionChild = { ...meta(id).sideSessionChild, boundaryPending: false };
      changed(id);
    };
  }

  /** What the renderer reads for a session (its queue and lineage): the official session store fields. */
  function snapshot(id) {
    const key = internal(id);
    if (!known(key)) return null;
    const st = state(key);
    return {
      // In the official field names (permissionMode: default / acceptEdits / plan / auto / bypassPermissions); sideSession
      // marks an entry of this queue for the renderer's spawner (its Start goes back to main).
      backgroundTaskSuggestions: st.proposals.filter((item) => item.expiresAt === undefined || item.expiresAt > now()).map(({ permissionMode, ...item }) => ({ ...item, sideSession: true,
        ...(permissionMode ? { permissionMode: Object.keys(MODE_OF).find((name) => MODE_OF[name] === permissionMode) ?? permissionMode } : {}),
        ...(offerWaiters.has(item.id) ? { waiting: true } : {}), ...(claims.get(key)?.has(item.id) ? { starting: true } : {}) })),
      resolvedBackgroundTaskSuggestions: { ...st.resolved },
      sideSessionOffersMuted: st.offersMuted === true,
      liveSideSessions: liveSideSessionsOf(key),
    };
  }

  // ---- messages between linked sessions (ccd_session_mgmt send_message / SendMessage)
  const attr = (value) => String(value ?? '').replace(/[\r\n]+/g, ' ').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;').slice(0, 200);
  /**
   * sendPeerMessage: {delivery: delivered | queued | undelivered, reason?, sessionId}. Only within the sender's linked
   * family (this host keeps messaging any other session with the user).
   */
  async function sendLinkedMessage(from, ref, body) {
    const result = await deliverLinkedMessage(from, ref, body);
    return { ...result, ...(result.target ? { sessionId: external(result.target) } : {}) };
  }
  async function deliverLinkedMessage(from, ref, body) {
    const self = internal(from);
    const raw = String(ref ?? '').trim(), text = String(body ?? '').trim();
    if (!raw || !text) return { delivery: 'undelivered', reason: 'session_id and message are required.' };
    const target = raw.startsWith(LOCAL_PREFIX) || known(raw) ? internal(raw) : resolveRef(self, raw) ?? raw;
    if (target === self) return { delivery: 'undelivered', reason: 'refusing to send a message to the current session.' };
    if (!known(target)) return { delivery: 'undelivered', reason: `session ${external(target)} not found.` };
    if (!family(self, { includeArchived: true }).includes(target))
      return { delivery: 'undelivered', reason: `session ${external(target)} is not one of this session's linked sessions; in this app only the user messages other sessions.` };
    if (archived(target)) {
      const up = parentOf(self);
      return { delivery: 'undelivered', reason: up === target ? `session ${external(target)}, the session that started this one, is archived, so nothing there will read it. Put what you were going to send in your own reply instead; the user reads it here.` : `session ${external(target)} is archived; unarchive it first.` };
    }
    if ((startsInFlight.get(target) ?? 0) > 0 || meta(target)?.sideSessionChild?.awaitingBrief === true)
      return { delivery: 'undelivered', reason: `session ${external(target)} is still starting; its brief is delivered when it is ready. Message it after it reports back.` };
    if (unattended(target)) return { delivery: 'undelivered', reason: `session ${external(target)} cannot receive messages (a remote orchestrator runs it, or nobody opened it); messages can't be delivered there.` };
    const name = attr(titleOf(self));
    const wrapped = `<cross-session-message from="${attr(external(self))}"${name ? ` name="${name}"` : ''}>\n${text.replace(/<\/?cross-session-message/gi, (tag) => tag.replace('<', '<\\'))}\n</cross-session-message>`;
    if (isRunning(target) || (!idle(target) && turnOptions(target))) {
      await notice(target, { prompt: wrapped });
      return { target, delivery: 'queued', reason: 'that session is working; your message runs when its current turn finishes' };
    }
    if (idle(target)) { if (await notice(target, { prompt: wrapped })) return { target, delivery: 'delivered' }; }
    try { await firstTurn(target, wrapped); return { target, delivery: 'delivered' }; }
    catch (error) { return { delivery: 'undelivered', reason: String(error?.message ?? error) }; }
  }
  function resolveRef(from, ref) {
    const key = internal(ref);
    if (known(key)) return key;
    const self = internal(from);
    if (ref === 'parent') return parentOf(self);
    if (ref === 'top') return rootOf(self);
    if (ref === 'self') return self;
    return family(self, { includeArchived: true }).find((m) => meta(m)?.spawnedFrom?.name === ref);
  }
  /** list_sessions row fields of a linked session (name, startedBy, permissionMode for one this session started). */
  function linkedFields(viewer, id) {
    const m = meta(id), side = isSide(m);
    return { ...(side && m.spawnedFrom.name ? { name: m.spawnedFrom.name } : {}), ...(side ? { startedBy: external(m.spawnedFrom.sessionId) } : {}),
      ...(side && m.spawnedFrom.sessionId === internal(viewer) ? { permissionMode: Object.keys(MODE_OF).find((key) => MODE_OF[key] === (permissionOf(id) ?? m.sideSessionTurn?.permission)) } : {}) };
  }

  return {
    // the official manager surface the ccd_session server calls
    listSideSessionStartTargets, startSideSession, startProposedSideSession, proposeSideSession, handOffToSideSession,
    sideSessionOfferCanAsk, awaitSideSessionOffer, acceptSideSessionOffer, muteSideSessionOffers, dismissBackgroundTaskSuggestionById,
    popBackgroundTaskSuggestionById,
    getWidgetToolStates: () => [],
    // host wiring
    noteTurnStart, noteSteer, observe, prepareTurn, snapshot, family, liveSideSessionsOf, rosterFor, maybeWake,
    linkedFamilyIds: (id) => new Set(family(internal(id), { includeArchived: true })),
    resolveLinkedSessionRef: resolveRef, linkedFields, sendLinkedMessage,
  };
}
export { TASK_ID_PATTERN };
