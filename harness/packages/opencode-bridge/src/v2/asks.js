/**
 * OpenCode 2.x's approvals, questions and the plan card, as LiveThread methods (installed on its prototype by index.js;
 * every name ends in V2 and runs only where `bridge.v2` is set). v2 keeps permission requests and forms in memory and
 * never replays them: a resync lists them again (turns.js reloadedV2), so every ask is taken once per request id.
 *
 *   permission.asked   {id, sessionID, action, resources, save?, metadata?, source?:{messageID, id}}: decided from the root
 *                      thread's current mode (policy.js decide, over 1.x's names: decideV2); allow → `once`, else a
 *                      Codex approval card on the root thread, answered at
 *                      POST /api/session/<request.sessionID>/permission/<id>/reply {decision, message?}
 *     policy denials   in-process, by the plugin's permission.evaluate (v2/plugin.js, from the runtime file's `policy`):
 *                      v2's reject fails every other open ask of the session with it. The bridge's own reject is the
 *                      fallback for a plugin that did not load
 *     Deny + feedback  reject with the message: the model reads it and goes on (and v2 rejects the session's other open
 *                      asks with it: their permission.replied withdraws those cards)
 *     plain Deny       never a reject without a message (v2 ends the execution as a shutdown: no idle, the claim kept):
 *                      the session is interrupted instead, and the call shown declined (its part id in the thread's
 *                      `declined`, read by projection.js). An interrupt that failed: a reject with DECLINED_V2
 *     this session     "Allow for this session" is kept by the bridge (sessionGrantV2, v2's names) and written to the
 *                      runtime policy, so the plugin allows the next such call in-process; the agent only hears `once`
 *                      (v2's saved `always` is per project and outranks every session ruleset)
 *   form.created       a question (metadata.kind 'question', fields q0…) → item/tool/requestUserInput; the answer is
 *                      {q<i>: label or text} (single choice a string), {q<i>: [labels]} for several. Dismissed, unattended
 *                      or any other kind of form: DELETE …/form/:id?message= (a message always: without one the
 *                      question tool ends the execution like a plain Deny). websearch's provider form (metadata.kind
 *                      'websearch.provider') is answered {choice: 'allow'} while '{core} settings' › Web search is on,
 *                      else shown as a question. An MCP elicitation (sessionID "global") is owned by no session: only
 *                      v2 settling it (form.replied / form.cancelled) or its thread closing takes its card away
 *   withdrawn          permission.replied / form.replied / form.cancelled settle a card; an execution's end or its
 *                      interrupt settles its session's cards (v2 publishes nothing for the asks an interrupt drops),
 *                      never another session's (a background sub-agent's). A failed Stop leaves those cards available
 *   plan card          no plan_exit in 2.x: a root turn the plan agent ran in Plan mode that succeeded shows its plan (a
 *                      plan file it wrote this turn, else its last answer) as a plan item, then the card, after
 *                      turn/completed. Approve: the mode after the plan (writeRuntime: the plugin's policy), the
 *                      ruleset if it changed, POST …/agent {primary}, then the execution prompt (delivery 'queue');
 *                      Keep planning with feedback queues the feedback. A new turn withdraws the card
 */
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { afterPlanState, allowedExternalDirs, decide, isReadOnlyMode, isSessionDecision, neverAsks, replyFor, sessionGrant, withinRoots } from '../policy.js'
import { appToolsPrefix } from '../app-tools.js'
import { storedCoreSettings } from '../core-settings.js'
import { toolPartId } from './history.js'
import { newMessageId } from './live.js'
import { READ_TOOLS_V2 } from './rules.js'
import { sameRealHostPath } from '../win-paths.js'

const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value)
const strings = (list) => (Array.isArray(list) ? list.filter((value) => typeof value === 'string' && value) : [])
const sessionRoute = (sessionID, tail = '') => `/api/session/${encodeURIComponent(sessionID)}${tail}`
const SETTLED_MAX = 500
const DECLINED_MAX = 200
// An MCP elicitation belongs to no session (v2: sessionID "global"): its card is never in a session's form list, so it
// is owned apart from the thread it is shown on and no session's reload or end withdraws it.
const GLOBAL_OWNER_V2 = 'global'

export const UNATTENDED_V2 = 'No one can answer this: the agent runs unattended. Decide yourself and continue.'
export const DISMISSED_V2 = 'The user dismissed this question.'
export const OTHER_FORM_V2 = 'OpenClaude Desktop can’t show this form. Continue without it.'
export const CANCELLED_V2 = 'The approval was cancelled.'
export const DECLINED_V2 = 'The user declined this tool call.'
export const PLAN_APPROVED_V2 = 'The plan is approved. Implement it now.'

// policy.js decides over 1.x's names: v2's shell is bash, subagent is task (patch is apply_patch, an edit either way).
const V1_ACTION = { shell: 'bash', subagent: 'task' }
const V1_TOOL = { shell: 'bash', subagent: 'task', patch: 'apply_patch' }
const READ_TOOLS_AS_V1 = Object.freeze(READ_TOOLS_V2.map((tool) => V1_ACTION[tool] ?? tool))

/** A v2 permission request as policy.js reads one (1.x's {permission, patterns, always}). */
export function v1Request(request) {
  // External folders are the resources (`<dir>/*`); patch's metadata.filepath joins several paths with ', '.
  return { permission: V1_ACTION[request?.action] ?? String(request?.action ?? ''), patterns: strings(request?.resources), always: strings(request?.save), metadata: {} }
}

/**
 * How the bridge answers one v2 permission.asked under the root thread's mode (policy.js decide). `tool` is the asking
 * call's v2 tool (its part); grants are sessionGrantV2's. In a read-only mode an external folder the read tools may not
 * use is answered `once`: the edit asked next is refused in-process by the plugin (a reject here would also reject the
 * session's other open asks).
 */
export function decideV2(permission, request, { tool, cwd, grants = [], planDirs = [], agentDirs = [], readOnlyTool = false, noUser = false, platform = process.platform }) {
  const v1Grants = grants.map((grant) => ({ ...grant, permission: V1_ACTION[grant?.permission] ?? grant?.permission }))
  const decision = decide(permission, v1Request(request), { tool: V1_TOOL[tool] ?? tool, readTools: READ_TOOLS_AS_V1, cwd, grants: v1Grants, planDirs, agentDirs, readOnlyTool, noUser, platform })
  // Never turn a Windows UNC/device-path rejection back into allow!
  if (decision.action === 'reject' && !decision.remotePath && request?.action === 'external_directory' && isReadOnlyMode(permission?.mode) && !neverAsks(permission) && !noUser) return { action: 'allow' }
  return decision
}

/** The grant "Allow for this session" records, in v2's names (the plugin matches it against event.action / resources). */
export const sessionGrantV2 = (request) => sessionGrant({ permission: request?.action, always: request?.save, patterns: request?.resources })

/** A question form's fields as Codex questions (question.ts: key q<i>, title = header, description = question). */
export function questionsOfFormV2(fields) {
  return fields.map((field) => ({
    id: field.key, header: typeof field.title === 'string' ? field.title : '', question: typeof field.description === 'string' ? field.description : '',
    isOther: field.custom !== false, isSecret: false, multiSelect: field.type === 'multiselect',
    options: (Array.isArray(field.options) ? field.options : []).map((option) => ({ label: String(option?.label ?? option?.value ?? ''), description: typeof option?.description === 'string' ? option.description : '' })),
  }))
}

/**
 * Codex answers → v2's Form.Answer: a single choice is a string (a list fails FormInvalidAnswerError), several a list;
 * a chosen option's value (its label, for the question tool), typed text as it is; an unanswered field is left out.
 */
export function formAnswerV2(fields, answers) {
  const answer = {}
  for (const field of fields) {
    const options = Array.isArray(field.options) ? field.options : []
    const valueOf = (text) => { const option = options.find((candidate) => String(candidate?.label ?? candidate?.value) === text); return option && option.value !== undefined ? String(option.value) : text }
    const given = (Array.isArray(answers?.[field.key]?.answers) ? answers[field.key].answers : []).map(String).filter((text) => text !== '')
    if (!given.length) continue
    answer[field.key] = field.type === 'multiselect' ? given.map(valueOf) : valueOf(given[0])
  }
  return answer
}

/** v2 MCP elicitation Form.Field[] → JSON Schema object for Codex mcpServer/elicitation/request (mode: 'form'). */
export function elicitationSchemaOfFormV2(fields) {
  const properties = {}
  const required = []
  for (const field of Array.isArray(fields) ? fields : []) {
    if (!isRecord(field) || typeof field.key !== 'string' || !field.key || field.hidden === true || field.type === 'external') continue
    if (field.required === true) required.push(field.key)
    const base = {
      ...(typeof field.title === 'string' && field.title ? { title: field.title } : {}),
      ...(typeof field.description === 'string' && field.description ? { description: field.description } : {}),
      ...(field.default !== undefined ? { default: field.default } : {}),
    }
    if (field.type === 'boolean') {
      properties[field.key] = { ...base, type: 'boolean' }
    } else if (field.type === 'number' || field.type === 'integer') {
      properties[field.key] = {
        ...base,
        type: field.type,
        ...(Number.isFinite(field.minimum) ? { minimum: field.minimum } : {}),
        ...(Number.isFinite(field.maximum) ? { maximum: field.maximum } : {}),
      }
    } else if (field.type === 'multiselect') {
      const options = Array.isArray(field.options) ? field.options : []
      const hasLabels = options.some((option) => typeof option?.label === 'string' && option.label && option.label !== option.value)
      properties[field.key] = {
        ...base,
        type: 'array',
        items: hasLabels
          ? { anyOf: options.map((option) => ({ const: String(option?.value ?? ''), title: String(option?.label ?? option?.value ?? '') })) }
          : { type: 'string', enum: options.map((option) => String(option?.value ?? '')) },
        ...(Number.isInteger(field.minItems) ? { minItems: field.minItems } : {}),
        ...(Number.isInteger(field.maxItems) ? { maxItems: field.maxItems } : {}),
      }
    } else {
      const options = Array.isArray(field.options) && field.options.length ? field.options : null
      const hasLabels = options ? options.some((option) => typeof option?.label === 'string' && option.label && option.label !== option.value) : false
      properties[field.key] = {
        ...base,
        type: 'string',
        ...(typeof field.format === 'string' && field.format ? { format: field.format } : {}),
        ...(Number.isInteger(field.minLength) ? { minLength: field.minLength } : {}),
        ...(Number.isInteger(field.maxLength) ? { maxLength: field.maxLength } : {}),
        ...(typeof field.pattern === 'string' && field.pattern ? { pattern: field.pattern } : {}),
        ...(options
          ? hasLabels
            ? { oneOf: options.map((option) => ({ const: String(option?.value ?? ''), title: String(option?.label ?? option?.value ?? '') })) }
            : { enum: options.map((option) => String(option?.value ?? '')) }
          : {}),
      }
    }
  }
  return { type: 'object', properties, ...(required.length ? { required } : {}) }
}

/** Codex mcpServer/elicitation/request content → v2 Form.Answer, filtered & typed against the form's fields. */
export function elicitationAnswerV2(fields, content) {
  const answer = {}
  if (!isRecord(content)) return answer
  for (const field of Array.isArray(fields) ? fields : []) {
    if (!isRecord(field) || typeof field.key !== 'string' || field.type === 'external') continue
    if (!Object.prototype.hasOwnProperty.call(content, field.key)) continue
    const raw = content[field.key]
    if (raw === undefined || raw === null) continue
    if (field.type === 'boolean') {
      if (typeof raw === 'boolean') answer[field.key] = raw
    } else if (field.type === 'number' || field.type === 'integer') {
      const num = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN
      if (Number.isFinite(num)) answer[field.key] = field.type === 'integer' ? Math.trunc(num) : num
    } else if (field.type === 'multiselect') {
      if (Array.isArray(raw)) answer[field.key] = raw.map(String)
    } else {
      const text = String(raw)
      if (text !== '' || field.required !== true) answer[field.key] = text
    }
  }
  return answer
}

export const ASKS_V2 = {
  /** permission.* / form.* of this session (handleEventV2; reloadedV2 hands the open ones in again). */
  onAskV2(event) {
    const data = event.data ?? {}
    const root = this.rootThread
    switch (event.type) {
      case 'permission.asked': return void this.askOnceV2(data.id, () => this.permissionV2(data))
      case 'form.created': return void this.askOnceV2(data.form?.id, () => this.formV2(data.form), data.form?.sessionID === GLOBAL_OWNER_V2 ? GLOBAL_OWNER_V2 : undefined)
      case 'permission.replied': return void root.settleAskV2(data.requestID, 'Answered.')
      case 'form.replied':
      case 'form.cancelled': return void root.settleAskV2(data.id, 'Answered.')
      default:
    }
  },

  /** One ask, taken once: not while it is being answered, nor once settled (a resync's list may predate the answer). */
  askOnceV2(id, run, owner = this.sessionID) {
    if (typeof id !== 'string' || !id) return
    const root = this.rootThread
    root.asksV2 ??= new Map()
    if (root.asksV2.has(id) || root.settledV2?.has(id)) return
    root.asksV2.set(id, owner)
    void run().then(() => root.noteSettledV2(id), (error) => this.bridge.log(`ask ${id}: ${error?.stack || error}`)).finally(() => {
      root.asksV2.delete(id)
    })
  },

  noteSettledV2(id) {
    this.settledV2 ??= new Set()
    this.settledV2.add(id)
    if (this.settledV2.size > SETTLED_MAX) this.settledV2.delete(this.settledV2.values().next().value)
  },

  /** (root) An ask v2 settled or dropped: its card is withdrawn and nothing is replied to it. */
  settleAskV2(id, why) {
    if (typeof id !== 'string' || !id) return
    this.noteSettledV2(id)
    this.pendingFor(id)?.abort(why)
  },

  /** (root) The open asks of one session settle (its execution ended or was interrupted); `keep`: still open in v2. */
  withdrawAsksV2(sessionID, why, keep = null) {
    for (const [id, owner] of [...(this.asksV2 ?? [])]) if (owner === sessionID && !keep?.has(id)) this.settleAskV2(id, why)
  },

  /** The tool part a request names (source {messageID, id}: the synthetic id v2/history.js gives it). */
  toolPartForV2(source) {
    if (!isRecord(source) || typeof source.id !== 'string' || !source.id) return null
    const id = toolPartId(source.messageID, source.id)
    return this.projector.messages.get(source.messageID)?.parts.find((part) => part.id === id) ?? this.toolPartFor(source.id)
  },

  /** (root) The folders the thread's agent allows outside the workspace (its external_directory allow rules), for decide. */
  async agentDirsOfV2() {
    const agents = await this.bridge.agentList(this.cwd).catch(() => [])
    const rules = (agents.find((agent) => agent?.id === this.agentName())?.permissions ?? []).map((rule) => ({ permission: rule?.action, pattern: rule?.resource, action: rule?.effect }))
    this.agentDirsV2 = allowedExternalDirs(rules)
    return this.agentDirsV2
  },

  /** The root thread and its sub-agents rewrite their runtime files (the plugin reads mode and grants from them). */
  writeRuntimeTreeV2() {
    const root = this.rootThread
    root.writeRuntime()
    for (const child of this.bridge.children.values()) if (child.root === root) { child.permission = root.permission; child.writeRuntime() }
  },

  async permissionV2(request) {
    const root = this.rootThread
    const api = await this.bridge.v2Api()
    const reply = (decision, message) => this.answerAskV2(request.id, () => api.post(sessionRoute(request.sessionID ?? this.sessionID, `/permission/${encodeURIComponent(request.id)}/reply`), { decision, ...(message ? { message } : {}) }))
    const action = typeof request.action === 'string' ? request.action : ''
    // OpenClaude Desktop's own tools need no card here: the app asks the user itself where it matters (as for Codex).
    if (this.bridge.appTools && action.startsWith(appToolsPrefix(this.bridge.appTools))) return reply('once')
    const part = this.toolPartForV2(request.source)
    const tool = part?.tool
    const files = Array.isArray(request.metadata?.files) ? request.metadata.files.filter((file) => typeof file?.file === 'string') : []
    // write's success carries no diff (write.ts): the one it asked with stands in.
    if (part && tool === 'write' && files.length === 1 && typeof files[0].patch === 'string') this.askDiffs.set(part.callID, files[0].patch)
    const agentDirs = action === 'external_directory' ? await root.agentDirsOfV2() : []
    // A connector tool its server marks read-only needs no card (as for Codex).
    const readOnlyTool = await this.bridge.readOnlyMcpTool(this.cwd, action).catch(() => false)
    const context = () => ({ tool, cwd: root.cwd, grants: root.sessionGrants, planDirs: this.bridge.planDirs(root.cwd), agentDirs, readOnlyTool, noUser: root.noUser() })
    const decision = decideV2(root.permission, request, context())
    if (decision.action === 'allow') return reply('once')
    if (decision.action === 'reject') {
      this.bridge.log(`permission ${request.id}: ${action} refused by the bridge (the plugin did not)`)
      return reply('reject', decision.reason)
    }
    if (root.settledV2?.has(request.id)) return
    const message = part ? this.projector.messages.get(part.messageID) : null
    const item = part && message ? this.projector.itemOf(part, message) : null
    const turnId = root.activeTurn?.id ?? this.turnOf.get(part?.messageID) ?? ''
    const itemId = part?.id ?? request.source?.id ?? request.id
    // No standing grant in Plan / chat / review: the card offers none (and decide never honours one there).
    const grantable = !isReadOnlyMode(root.permission.mode)
    const save = strings(request.save)
    let method, params
    if (item?.type === 'fileChange' || action === 'edit') {
      const changes = files.length ? changesOfFilesV2(files, this.cwd) : item?.changes ?? []
      method = 'item/fileChange/requestApproval'
      params = { threadId: root.id, turnId, itemId, startedAtMs: Date.now(), reason: decision.reason ?? null, grantRoot: null, changes, sessionGrantable: grantable, ...(this.root ? { childThreadId: this.id } : {}), codeDesktop: { declineFeedback: true } }
    } else {
      const resources = strings(request.resources)
      const input = part?.state?.input
      // v2 asks after the call's input is out (session.tool.called comes first): the command is the call's.
      const command = (tool === 'shell' && typeof input?.command === 'string' && input.command) || (item?.type === 'commandExecution' && item.command)
        || (action === 'shell' && resources.length ? resources.join(' | ') : `${tool ?? action} ${JSON.stringify(input && Object.keys(input).length ? input : resources)}`)
      method = 'item/commandExecution/requestApproval'
      params = {
        kind: 'command', threadId: root.id, turnId, itemId, startedAtMs: Date.now(), approvalId: request.id, environmentId: null, reason: decision.reason ?? null,
        command, cwd: item?.cwd ?? this.cwd, commandActions: item?.commandActions ?? [{ type: 'unknown', command }], sessionGrantable: grantable && save.length > 0,
        ...(this.root ? { childThreadId: this.id } : {}),
        codeDesktop: { declineFeedback: true },
      }
    }
    // A card another card's "Allow for this session" covers is settled by that grant (resolveCoveredApprovals).
    let granted = false
    const active = this.activeTurn
    const epoch = root.grantEpoch
    const covered = () => decideV2(root.permission, request, context()).action === 'allow'
    const result = await root.clientRequest(method, params, 'waitingOnApproval', request.id, { covered, granted: () => { granted = true } })
    if (granted) return reply('once')
    // Withdrawn: settled in v2 (answered elsewhere, rejected with another card's feedback, its execution over), or
    // cancelled here (the turn interrupted, the thread closed), answered with a message so nothing ends as a shutdown.
    if (result === undefined) return root.settledV2?.has(request.id) ? undefined : reply('reject', CANCELLED_V2)
    const value = result?.decision
    if (isSessionDecision(value) && params.sessionGrantable && root.grantEpoch === epoch && !isReadOnlyMode(root.permission.mode)) {
      root.sessionGrants.push(sessionGrantV2(request))
      this.writeRuntimeTreeV2()
      root.resolveCoveredApprovals()
    }
    if (replyFor(value) === 'once') return reply('once')
    const feedback = value === 'decline' && typeof result?.codeDesktop?.feedback === 'string' ? result.codeDesktop.feedback.trim().slice(0, 4000) : ''
    if (feedback) return reply('reject', feedback)
    // A plain Deny (or Cancel) stops the turn, as on 1.x: an interrupt, which drops the session's open asks (this one
    // included: settled by it), and the call shows declined. An interrupt that failed left the ask open: rejected with
    // a message instead (v2 gives it to the session's other asks too), so the execution does not wait on it.
    this.markDeclinedV2(part)
    if (this.activeTurn !== active) return reply('reject', DECLINED_V2)
    await this.interruptV2({ failed: () => reply('reject', DECLINED_V2) })
  },

  /** A call the user turned down with nothing to say: interrupted in v2, shown declined (projection.js reads `declined`). */
  markDeclinedV2(part) {
    if (!part?.id) return
    const declined = [...(this.store.get(this.id).declined ?? []).filter((id) => id !== part.id), part.id].slice(-DECLINED_MAX)
    this.store.update(this.id, { declined })
    this.projector.meta = this.store.get(this.id)
  },

  async formV2(form) {
    if (!isRecord(form) || typeof form.id !== 'string') return
    if (form.metadata?.kind === 'mcp-elicitation') return this.elicitationV2(form)
    const root = this.rootThread
    const api = await this.bridge.v2Api()
    const base = sessionRoute(form.sessionID ?? this.sessionID, `/form/${encodeURIComponent(form.id)}`)
    const cancel = (message) => this.answerAskV2(form.id, () => api.delete(base, { query: { message } }))
    // websearch's first use asks which provider may search (tool/plugin/websearch.ts: only `allow` saves a selection;
    // a cancel fails the call, again on every later one). '{core} settings' › Web search on is that consent: answered
    // here. Its other forms (choose a provider), or a switch that cannot be read, are shown as a question.
    const websearch = form.metadata?.kind === 'websearch.provider'
    if (websearch && webSearchOnV2(this.bridge) && allowsWebSearchV2(form.fields)) return this.answerAskV2(form.id, () => api.post(`${base}/reply`, { answer: { choice: 'allow' } }))
    // Only question, websearch and MCP elicitation forms have cards (other form kinds are cancelled).
    if (form.metadata?.kind !== 'question' && !websearch) return cancel(OTHER_FORM_V2)
    if (root.noUser()) return cancel(UNATTENDED_V2)
    const fields = (Array.isArray(form.fields) ? form.fields : []).filter((field) => isRecord(field) && typeof field.key === 'string' && field.hidden !== true)
    const tool = isRecord(form.metadata.tool) ? form.metadata.tool : null
    const part = this.toolPartForV2(tool)
    const turnId = root.activeTurn?.id ?? this.turnOf.get(part?.messageID) ?? ''
    const itemId = part?.id ?? tool?.id ?? form.id
    while (!this.closed && !root.settledV2?.has(form.id)) {
      const response = await root.clientRequest('item/tool/requestUserInput', {
        threadId: root.id, turnId, itemId, questions: questionsOfFormV2(fields), isBlocking: true, autoResolutionMs: null,
      }, 'waitingOnUserInput', form.id)
      if (!response?.answers) return root.settledV2?.has(form.id) ? undefined : cancel(DISMISSED_V2)
      try {
        await this.answerAskV2(form.id, () => api.post(`${base}/reply`, { answer: formAnswerV2(fields, response.answers) }))
        return
      } catch (error) {
        this.bridge.log(`form reply ${form.id}: ${error?.message}`)
        const stillOpen = await api.get(sessionRoute(form.sessionID ?? this.sessionID, '/form'))
        if (!Array.isArray(stillOpen)) throw error
        if (!stillOpen.some((entry) => entry?.id === form.id)) return
      }
    }
  },

  /** An MCP elicitation form (metadata.kind 'mcp-elicitation', form or url mode) → Codex mcpServer/elicitation/request. */
  async elicitationV2(form, { location = null } = {}) {
    if (!isRecord(form) || typeof form.id !== 'string') return
    const root = this.rootThread
    const api = await this.bridge.v2Api()
    const sessionID = typeof form.sessionID === 'string' && form.sessionID ? form.sessionID : this.sessionID
    const base = sessionRoute(sessionID, `/form/${encodeURIComponent(form.id)}`)
    const opts = location ? { location } : {}
    const cancel = (message) => this.answerAskV2(form.id, () => api.delete(base, { query: { message }, ...opts }))
    if (root.noUser()) return cancel(UNATTENDED_V2)
    const fields = (Array.isArray(form.fields) ? form.fields : []).filter((field) => isRecord(field) && typeof field.key === 'string')
    const externalField = fields.find((field) => field.type === 'external' && typeof field.url === 'string' && field.url)
    const isUrl = Boolean(externalField)
    const serverName = typeof form.metadata?.server === 'string' && form.metadata.server ? form.metadata.server : 'MCP Server'
    const message = typeof form.metadata?.message === 'string' && form.metadata.message
      ? form.metadata.message
      : (typeof form.title === 'string' ? form.title : '')
    const tool = isRecord(form.metadata?.tool) ? form.metadata.tool : null
    const part = this.toolPartForV2(tool)
    const turnId = root.activeTurn?.id ?? this.turnOf.get(part?.messageID) ?? ''
    const itemId = part?.id ?? tool?.id ?? null
    const reqParams = {
      threadId: root.id,
      turnId,
      ...(itemId ? { itemId } : {}),
      serverName,
      mode: isUrl ? 'url' : 'form',
      message,
      ...(isUrl
        ? {
            url: externalField.url,
            ...(typeof form.metadata?.elicitationID === 'string' && form.metadata.elicitationID ? { elicitationId: form.metadata.elicitationID } : {}),
          }
        : { requestedSchema: elicitationSchemaOfFormV2(fields) }),
    }
    while (!this.closed && !root.settledV2?.has(form.id)) {
      const response = await root.clientRequest('mcpServer/elicitation/request', reqParams, 'waitingOnUserInput', form.id)
      if (!response || response.action !== 'accept') {
        if (root.settledV2?.has(form.id)) return
        return cancel(response?.action === 'decline' ? DECLINED_V2 : DISMISSED_V2)
      }
      const answer = isUrl ? { [externalField.key]: true } : elicitationAnswerV2(fields, response.content)
      try {
        await this.answerAskV2(form.id, () => api.post(`${base}/reply`, { answer }, opts))
        return
      } catch (error) {
        this.bridge.log(`elicitation reply ${form.id}: ${error?.message}`)
        const stillOpen = await api.get(sessionRoute(sessionID, '/form'), opts).catch(() => null)
        if (!Array.isArray(stillOpen)) throw error
        if (!stillOpen.some((entry) => entry?.id === form.id)) return
      }
    }
  },

  /** Keep a submitted answer across transient errors. A still-open ask can be presented again on resync. */
  async answerAskV2(id, send) {
    for (const retry of [true, false]) {
      if ((!retry && this.closed) || this.rootThread.settledV2?.has(id)) return
      try { await send(); return } catch (error) {
        if (error?.status === 404 || error?.status === 409) return
        if (!retry || (error?.status && error.status < 500 && error.status !== 429)) throw error
        await sleep(100)
      }
    }
  },

  // ---------------------------------------------------------------- plan card

  /**
   * The plan a root turn ended with (executionEndedV2, before turn/completed): a turn the plan agent ran in Plan mode
   * that succeeded, with somebody to ask. Its text: the plan file it wrote this turn, else its last answer.
   */
  planOfTurnV2(event) {
    const active = this.activeTurn
    if (this.root || this.actor || !active || event.type !== 'session.execution.succeeded' || this.interrupted || this.turnError) return null
    if (!['turn', 'external', 'command'].includes(active.kind) || this.info.agent !== 'plan' || this.permission?.mode !== 'plan' || this.noUser()) return null
    const items = this.turns().find((turn) => turn.id === active.id)?.items ?? []
    const dirs = this.bridge.planDirs(this.cwd)
    let text = ''
    for (const item of [...items].reverse()) {
      if (text || item.type !== 'fileChange' || item.status !== 'completed') continue
      for (const change of item.changes ?? []) {
        if (!withinRoots(change.path, dirs)) continue
        try { text = fs.readFileSync(change.path, 'utf8') } catch {}
        if (text) break
      }
    }
    if (!text.trim()) text = [...items].reverse().find((item) => item.type === 'agentMessage' && item.text?.trim())?.text ?? ''
    return text.trim() ? { turnId: active.id, itemId: `${active.id}-plan`, text } : null
  },

  /** The plan card, after the turn completed (it does not hold the turn): Approve, or Keep planning (feedback queued). */
  async planReviewV2({ turnId, itemId }) {
    this.planCardV2?.abort('Replaced.')
    const request = this.clientRequest('item/tool/requestUserInput', {
      threadId: this.id, turnId, itemId,
      questions: [{ id: 'plan-review', header: 'Plan', question: 'Implement this plan?', isOther: true, isSecret: false, multiSelect: false, options: [{ label: 'Approve', description: 'Leave Plan mode and implement the plan' }, { label: 'Keep planning', description: 'Stay in Plan mode' }] }],
      isBlocking: true, autoResolutionMs: null,
    }, 'waitingOnUserInput', `plan:${turnId}`)
    const card = this.pendingFor(`plan:${turnId}`)
    this.planCardV2 = card
    const response = await request
    if (this.planCardV2 === card) this.planCardV2 = null
    if (!response || this.closed) return
    const answers = response.answers?.['plan-review']?.answers ?? []
    if (answers.length === 1 && answers[0] === 'Approve') return this.planApprovedV2(response.codeDesktop?.afterPlan)
    const feedback = answers.filter((answer) => answer !== 'Keep planning').join('\n').trim().slice(0, 8000)
    if (!feedback) return
    this.queue.unshift({ id: randomUUID(), input: [{ type: 'text', text: feedback, text_elements: [] }], clientUserMessageId: null })
    this.queueChanged()
    this.startNext()
  },

  /**
   * Approve: the mode after the plan (the plugin's policy and the sandbox follow the runtime file), the ruleset if it
   * changed (it does not depend on the mode in 2.x), the primary agent (POST …/agent), then the execution prompt.
   */
  async planApprovedV2(afterPlan) {
    this.setPermission(afterPlanState(this.permission, afterPlan))
    this.store.update(this.id, { permission: this.permission })
    this.writeRuntimeTreeV2()
    await this.refreshRules()
    const input = [{ type: 'text', text: PLAN_APPROVED_V2, text_elements: [] }]
    if (this.busy || this.activeTurn || this.startingTurn) {
      this.queue.unshift({ id: randomUUID(), input, clientUserMessageId: null })
      this.queueChanged()
      return
    }
    this.startingTurn = true
    try {
      this.primaryAgent = await this.bridge.primaryAgent(this.cwd, this.agentChoice).catch(() => 'build')
      // The plan agent's own model (agentRun) is not the execution's: resolved again for the primary agent.
      await this.resolveAgentModelV2().catch((error) => this.bridge.log(`agent model ${this.id}: ${error?.message}`))
      await this.selectV2()
      await this.postTurnV2(newMessageId(), 'turn', input, { text: PLAN_APPROVED_V2 }, { delivery: 'queue' })
    } catch (error) { this.bridge.log(`plan approved ${this.id}: ${error?.message ?? error}`) } finally { this.startingTurn = false }
  },
}

/** '{core} settings' › Web search as the bridge stores it (core-settings.js: on unless turned off); false when unreadable. */
function webSearchOnV2(bridge) {
  try {
    if (typeof bridge?.settings !== 'function' || bridge.flavor?.api !== 'v2') return false
    return storedCoreSettings(bridge.settings(), bridge.flavor)['websearch.enabled'] !== false
  } catch { return false }
}

/** websearch's first form: one required `choice` field that offers `allow`. */
const allowsWebSearchV2 = (fields) => Array.isArray(fields) && fields.length === 1 && fields[0]?.key === 'choice'
  && Array.isArray(fields[0].options) && fields[0].options.some((option) => option?.value === 'allow')

/** An ask's metadata.files (FileDiff: file relative to the location or absolute) as Codex file changes. */
function changesOfFilesV2(files, cwd) {
  return files.map((file) => ({
    path: path.isAbsolute(file.file) ? (process.platform === 'win32' ? path.resolve(file.file) : file.file) : (!cwd ? file.file : path.resolve(cwd, file.file)),
    kind: file.status === 'added' ? { type: 'add' } : file.status === 'deleted' ? { type: 'delete' } : { type: 'update', move_path: null },
    diff: typeof file.patch === 'string' ? file.patch : '',
  }))
}

export function matchGlobalElicitationThreadV2(bridge, directory, serverName, { platform = process.platform } = {}) {
  const sameDir = (cwd) => {
    if (!directory) return true
    if (typeof cwd !== 'string' || !cwd) return false
    return sameRealHostPath(cwd, directory, { platform })
  }
  const all = [...(bridge.threads?.values() ?? []), ...(bridge.children?.values() ?? [])].filter((thread) => thread && !thread.closed && sameDir(thread.cwd))
  if (!all.length) return null
  const active = all.filter((thread) => thread.busy || thread.activeTurn)
  if (active.length) {
    if (typeof serverName === 'string' && serverName) {
      const prefix = `${serverName.replace(/[^a-zA-Z0-9_-]/g, '_')}_`
      const calling = active.find((thread) => {
        for (const entry of [...(thread.projector?.messages?.values() ?? [])].reverse()) {
          if (entry?.parts?.some((part) => part?.type === 'tool' && part.state?.status === 'running' && typeof part.tool === 'string' && part.tool.startsWith(prefix))) return true
        }
        return false
      })
      if (calling) return calling
    }
    return active.sort((a, b) => (b.lastActivity ?? 0) - (a.lastActivity ?? 0))[0]
  }
  if (!directory) return null
  const roots = all.filter((thread) => !thread.root)
  return roots.sort((a, b) => (b.lastActivity ?? 0) - (a.lastActivity ?? 0))[0] ?? null
}

/**
 * (Bridge) An ask of no session ("global"): MCP elicitations are matched to an active thread in the form's location and
 * presented via Codex mcpServer/elicitation/request; unmatched or other global forms are cancelled with a message.
 */
export async function globalAskV2(bridge, event) {
  if (event.type === 'form.replied' || event.type === 'form.cancelled') {
    const id = event.data?.id
    if (typeof id !== 'string' || !id) return
    for (const thread of bridge.threads?.values() ?? []) {
      if (thread.asksV2?.has(id) || thread.pendingFor?.(id)) thread.settleAskV2?.(id, 'Answered.')
    }
    return
  }
  if (event.type !== 'form.created') return
  const form = event.data?.form
  if (!isRecord(form) || typeof form.id !== 'string') return
  if (form.metadata?.kind === 'mcp-elicitation') {
    const thread = matchGlobalElicitationThreadV2(bridge, event.directory ?? null, form.metadata?.server)
    if (thread) {
      thread.askOnceV2(form.id, () => thread.elicitationV2(form, { location: event.directory ?? null }), GLOBAL_OWNER_V2)
      return
    }
  }
  const api = await bridge.v2Api()
  await api.delete(sessionRoute('global', `/form/${encodeURIComponent(form.id)}`), { query: { message: OTHER_FORM_V2 }, ...(event.directory ? { location: event.directory } : {}) })
    .catch((error) => { if (error?.status !== 404 && error?.status !== 409) bridge.log(`form ${form.id}: ${error?.message}`) })
}
