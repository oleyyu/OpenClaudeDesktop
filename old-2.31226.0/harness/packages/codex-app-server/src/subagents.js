import { defineTool } from '@deepseek-ai/dsh-tools'
import { settleRun } from '@deepseek-ai/dsh-subagent'

/**
 * Harness session lineage → Codex thread identity, and the thread/list
 * source filter.
 *
 *   sub-agent child   header.origin 'subagent': parentThreadId = parentSession,
 *                     source {subAgent: {thread_spawn: …}}, agentNickname =
 *                     the delegation label (the call's `description`)
 *   fork              a parentSession without that origin is a fork the user
 *                     made: forkedFromId, an ordinary interactive thread
 */

/**
 * The lineage fields of a Codex Thread for one Harness session header.
 * @param {{origin?: string, parentSession?: string, delegationDepth?: number} | undefined} header
 * @param {string | null | undefined} label - the child's delegation label
 */
export function threadLineage(header, label = null) {
  const parent = typeof header?.parentSession === 'string' && header.parentSession ? header.parentSession : null
  if (header?.origin !== 'subagent') {
    return { parentThreadId: null, forkedFromId: parent, source: 'appServer', agentNickname: null }
  }
  const nickname = typeof label === 'string' && label ? label : null
  const source = parent
    ? { subAgent: { thread_spawn: { parent_thread_id: parent, depth: Number.isInteger(header.delegationDepth) ? header.delegationDepth : 1, agent_path: null, agent_nickname: nickname, agent_role: null } } }
    : { subAgent: { other: 'dsh' } }
  return { parentThreadId: parent, forkedFromId: null, source, agentNickname: nickname }
}

/**
 * thread/list `sourceKinds` → which headers to list. Any `subAgent*` kind asks
 * for sub-agent children (all of them are thread spawns here); any other kind,
 * or none, asks for interactive threads.
 * @returns {(header: {origin?: string}) => boolean}
 */
export function sourceFilter(sourceKinds) {
  const kinds = Array.isArray(sourceKinds) && sourceKinds.length > 0 ? sourceKinds.map(String) : null
  const subAgents = kinds !== null && kinds.some((kind) => kind.startsWith('subAgent'))
  const interactive = kinds === null || kinds.some((kind) => !kind.startsWith('subAgent'))
  return (header) => (header?.origin === 'subagent' ? subAgents : interactive)
}

/**
 * Root-conversation `ccd_turn` tools denied on subagents (`index.js` `SUBAGENT_TURN_TOOLS`).
 */
export const SUBAGENT_TURN_TOOLS = new Set(['mcp__code_desktop__update_plan', 'mcp__code_desktop__wrap_up'])

/**
 * Raw `code_desktop` tool names that belong strictly to the root interactive conversation
 * (turn-plan `ccd_turn`, `mainOnly` orchestration, `load_tools` lazy-group mutator,
 * top-level `ReportFindings`, root user-facing widgets/deliverables, interactive consent/wakeup sheets,
 * monitors, cron, and window/routine management) and must NOT be exposed in subagent tool schemas.
 */
export const SUBAGENT_DENIED_APP_TOOL_NAMES = new Set([
  'update_plan',
  'wrap_up',
  'load_tools',
  'ReportFindings',
  'show_widget',
  'read_me',
  'SendUserFile',
  'Workflow',
  'WorkflowStop',
  'CronCreate',
  'CronList',
  'CronDelete',
  'mark_chapter',
  'set_session_title',
  'start_session',
  'hand_off_to_session',
  'list_start_targets',
  'send_message',
  'SendMessage',
  'AskUserQuestion',
  'EnterPlanMode',
  'ExitPlanMode',
  'RequestCredential',
  'ScheduleWakeup',
  'Monitor',
  'MonitorStop',
  'spawn_task',
  'dismiss_task',
  'get_window_layout',
  'open_session_in',
  'close_split',
  'set_sidebar_collapsed',
  'launch_code_session',
  'request_cowork_directory',
  'allow_cowork_file_delete',
  'save_skill',
  'propose_skills',
  'list_scheduled_tasks',
  'create_scheduled_task',
  'update_scheduled_task',
  'delete_scheduled_task',
  'run_scheduled_task',
  'list_task_runs',
  'request_access',
  'request_full_control',
  'release_full_control',
  'request_teach_access',
  'teach_step',
  'teach_batch',
])

/**
 * Whether a `mcp__<serverName>__<tool>` public name from OpenClaude Desktop's app-tools server
 * is eligible to be snapshotted onto a sub-agent's scope.
 */
export function isSubagentAllowedAppTool(publicName, serverName = 'code_desktop') {
  const prefix = `mcp__${serverName}__`
  if (typeof publicName !== 'string' || !publicName.startsWith(prefix)) return false
  if (SUBAGENT_TURN_TOOLS.has(publicName)) return false
  const rawName = publicName.slice(prefix.length)
  return Boolean(rawName) && !SUBAGENT_DENIED_APP_TOOL_NAMES.has(rawName)
}

/** Tool name for the zero-MCP lightweight worker subagent (Antigravity `EnableMCPTools: false` equivalent). */
export const SUBAGENT_WORKER_TOOL = 'subagent_worker'

/**
 * Built-in orchestration and root-deliverable tools excluded from `subagent_worker` children.
 * Exclusion of `subagent_worker`, `subagent`, and `subagent_fork` also acts as the durable scope
 * marker detected by `isLightweightSubagentScope` (surviving cold resume via `subagent/descriptor`).
 */
export const SUBAGENT_WORKER_EXCLUDED_TOOLS = Object.freeze([
  'subagent',
  'subagent_fork',
  SUBAGENT_WORKER_TOOL,
  'Workflow',
  'workflow',
  'present',
])

/**
 * Depth cap for a `subagent_worker` child: never deeper than one level, and never past Settings › Sub-agents
 * maxDepth (0 turns sub-agents off, as for the built-in `subagent` tool). A provider-managed or unreadable setting
 * keeps the one-level cap. Ported from v0.3 (P2-27).
 */
export function workerMaxDepth(subagents) {
  let configured
  try { configured = subagents?.resolveMaxDepth?.(undefined) } catch { configured = undefined }
  return Number.isInteger(configured) && configured >= 0 ? Math.min(1, configured) : 1
}

/** Concise persona for lightweight zero-MCP worker subagents. */
export const SUBAGENT_WORKER_PERSONA = [
  'You are a focused, lightweight coding and research worker subagent.',
  'You run without MCP or desktop UI/preview tools and cannot spawn nested subagents.',
  'Complete the scoped task using built-in file, search, and shell tools, skip main-conversation UI updates, and return concise, concrete findings or edits with exact file paths and line references.',
].join(' ')

const outputValueText = (values) => (Array.isArray(values) ? values : [])
  .filter((value) => typeof value === 'object' && value !== null && !Array.isArray(value) && value.type === 'text' && typeof value.text === 'string')
  .map((value) => value.text)
  .join('')

function stopReasonError(result) {
  switch (result?.stopReason) {
    case 'completed': return undefined
    case 'aborted': return 'subagent run was cancelled'
    case 'error': return 'subagent run failed'
    case 'max-tokens': return 'subagent run hit its token limit before finishing'
    case 'refusal': return 'subagent declined the task'
    default: return `subagent run ended abnormally (${result?.stopReason})`
  }
}

function withDiagnosticAndPartialText(error, result) {
  const diagnostic = result?.diagnostic === undefined ? '' : `\nDiagnostic: ${result.diagnostic}`
  const text = outputValueText(result?.output)
  return `${error}${diagnostic}${text.length === 0 ? '' : `\nPartial output before the run ended:\n${text}`}`
}

async function settleForegroundRun(run) {
  const [execution] = await Promise.allSettled([run.result.then((result) => {
    const error = stopReasonError(result)
    if (error !== undefined) throw new Error(withDiagnosticAndPartialText(error, result))
    return { kind: 'foreground', runId: run.id, output: result.output }
  })])
  const [disposal] = await Promise.allSettled([Promise.resolve().then(() => run.dispose())])
  if (execution.status === 'rejected') {
    if (disposal.status === 'rejected') throw new AggregateError([execution.reason, disposal.reason], `subagent run failed: ${String(execution.reason)}; dispose failed: ${String(disposal.reason)}`)
    throw execution.reason
  }
  if (disposal.status === 'rejected') throw disposal.reason
  return execution.value
}

async function settleBackgroundStart(start, signal) {
  try {
    return await settleRun(await start)
  } catch (error) {
    return signal?.aborted && !(error instanceof AggregateError) ? { status: 'killed' } : { status: 'failed', detail: String(error) }
  }
}

/**
 * Mounts the zero-MCP lightweight worker delegation tool (`subagent_worker`) onto `ctx`
 * whenever `tools` and `subagents` services and the configured `spawn` provider are active.
 * Children get a fresh context (no parent transcript), zero MCP tool schemas/instructions,
 * no nested delegation tools, and `maxDepth: 1`.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{ provider?: string, toolName?: string }} [options]
 * @returns {() => void}
 */
export function installSubagentWorker(ctx, { provider = 'spawn', toolName = SUBAGENT_WORKER_TOOL } = {}) {
  if (!ctx || typeof ctx !== 'object') return () => {}
  const attach = (runtimeCtx) => {
    const tools = typeof runtimeCtx.get === 'function' ? runtimeCtx.get('tools') : runtimeCtx.tools
    const subagents = typeof runtimeCtx.get === 'function' ? runtimeCtx.get('subagents') : runtimeCtx.subagents
    if (!tools || !subagents || typeof tools.register !== 'function' || typeof subagents.getProvider !== 'function') return () => {}

    let mounted = null
    const unmount = () => {
      if (!mounted) return
      const disposeTool = mounted.disposeTool
      mounted = null
      try { disposeTool?.() } catch {}
    }

    const mount = (subagentProvider) => {
      if (mounted) return
      const continuable = typeof subagentProvider?.prepareContinuable === 'function'
      const disposeTool = tools.register(defineTool({
        name: toolName,
        description: 'Delegate a self-contained coding, research, or test task to a lightweight zero-MCP worker subagent (fresh context, no MCP/preview/UI tool schemas, no nested subagents). Prefer this over `subagent` or `subagent_fork` whenever the task does not need OpenClaude Desktop preview/UI tools or the parent conversation transcript.'
          + (continuable
            ? ' It runs in the background by default and returns a subagent id you can continue with `send_message`; you are notified when the run settles.'
            : ' This call waits for the result by default.'),
        parameters: {
          description: {
            type: 'string',
            required: true,
            description: 'A short (3-5 word) description of the delegated task, for display.',
          },
          prompt: {
            type: 'string',
            required: true,
            description: 'The complete, self-contained task for the worker. It does not share this conversation\'s context or MCP tools, so include file paths, line anchors, and everything it needs.',
          },
          run_in_background: {
            type: 'boolean',
            description: continuable
              ? 'Defaults to true. Set false only when your next action depends directly on the result.'
              : 'Run as a background job and return its id (collect with job_output, stop with job_kill). Defaults to false.',
          },
        },
        output: {
          schema: {
            oneOf: [
              {
                type: 'object',
                additionalProperties: false,
                properties: {
                  kind: { type: 'string', required: true, const: 'background' },
                  jobId: { type: 'string', required: true },
                },
              },
              {
                type: 'object',
                additionalProperties: false,
                properties: {
                  kind: { type: 'string', required: true, const: 'continuable' },
                  subagentId: { type: 'string', required: true },
                },
              },
              {
                type: 'object',
                additionalProperties: false,
                properties: {
                  kind: { type: 'string', required: true, const: 'foreground' },
                  runId: { type: 'string', required: true },
                  output: { type: 'array', required: true, items: { type: 'json' } },
                },
              },
            ],
          },
          render: (_args, value) => [{
            type: 'text',
            text: value.kind === 'background'
              ? `started background subagent job ${value.jobId}`
              : value.kind === 'continuable'
                ? `started subagent ${value.subagentId}`
                : outputValueText(value.output),
          }],
        },
        isConcurrencySafe: () => true,
        async execute(args, exec) {
          const parent = exec.agent
          if (!parent) throw new Error(`${toolName} tool requires a calling agent (exec.agent was undefined)`)
          exec.signal?.throwIfAborted?.()
          const request = {
            label: args.description,
            prompt: [{ type: 'text', text: args.prompt }],
            parent,
            persona: SUBAGENT_WORKER_PERSONA,
            toolFilter: { exclude: [...SUBAGENT_WORKER_EXCLUDED_TOOLS] },
            // Never deeper than one level, and never past Settings › Sub-agents maxDepth (0 turns delegation off).
            maxDepth: workerMaxDepth(subagents),
          }
          const runInBackground = args.run_in_background ?? continuable
          if (runInBackground) {
            if (continuable) {
              const started = await subagents.startContinuable({ provider, label: args.description, request, signal: exec.signal })
              return { kind: 'continuable', subagentId: started.childId }
            }
            const jobs = typeof runtimeCtx.get === 'function' ? runtimeCtx.get('jobs') : runtimeCtx.jobs
            if (!jobs) throw new Error('background jobs unavailable: load @deepseek-ai/dsh-jobs and @deepseek-ai/dsh-tool-jobs')
            return {
              kind: 'background',
              jobId: jobs.start({
                kind: 'subagent',
                label: args.description,
                owner: parent.id,
                run: () => {
                  const controller = new AbortController()
                  return {
                    cancel: (reason) => controller.abort(reason ?? 'background subagent task killed'),
                    done: settleBackgroundStart(subagents.start(provider, { ...request, signal: controller.signal }), controller.signal),
                  }
                },
              }),
            }
          }
          return settleForegroundRun(await subagents.start(provider, { ...request, signal: exec.signal }))
        },
      }))
      mounted = { subagentProvider, disposeTool }
    }

    const stopAdded = typeof runtimeCtx.on === 'function'
      ? runtimeCtx.on('subagent/provider-added', (subagentProvider) => {
        if (subagentProvider?.name === provider && !mounted) mount(subagentProvider)
      })
      : undefined
    const stopRemoved = typeof runtimeCtx.on === 'function'
      ? runtimeCtx.on('subagent/provider-removed', (removedName) => {
        if (removedName === provider) unmount()
      })
      : undefined
    const present = subagents.getProvider(provider)
    if (present) mount(present)
    return () => {
      try { stopAdded?.() } catch {}
      try { stopRemoved?.() } catch {}
      unmount()
    }
  }

  if (typeof ctx.inject === 'function') {
    let cleanup = null
    const fiber = ctx.inject(['tools', 'subagents'], (runtimeCtx) => {
      cleanup = attach(runtimeCtx)
      runtimeCtx.on?.('dispose', () => {
        const fn = cleanup
        cleanup = null
        fn?.()
      })
    })
    return () => {
      const fn = cleanup
      cleanup = null
      fn?.()
      try { fiber?.dispose?.() } catch {}
    }
  }
  return attach(ctx)
}
