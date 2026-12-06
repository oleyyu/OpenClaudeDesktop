// Regression tests for Bug 1 ("按下esc 后台Dynamic Workflow也停了") in Renderer & Electron Host:
// 1. Renderer Escape (`escapeAction` / `windowEscapeAction` + `state.js` reducer) NEVER fires `cancel` when a turn
//    already finished and left a background Dynamic Workflow running, and interrupting a subsequent foreground turn
//    leaves earlier background Dynamic Workflows `running`.
// 2. `agent-tools-host.cjs` `cancelThread(rootSessionId)` (called by `main.cjs` on `Esc` / `"interrupt"`) aborts the
//    root turn's pending MCP calls while preserving pending MCP calls made by background workflow agents / sub-agents.

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { escapeAction, windowEscapeAction } from '../src/composer-keys-model.mjs'
import { emptyState, reduce } from '../src/state.js'

const require = createRequire(import.meta.url)
const { createAgentToolsHost } = require('../electron/agent-tools-host.cjs')
const SERVER = new URL('../electron/agent-tools-server.mjs', import.meta.url).pathname

function mcp(env) {
  const child = spawn(process.execPath, [SERVER], { env: { PATH: process.env.PATH, ...env }, stdio: ['pipe', 'pipe', 'pipe'] })
  const lines = readline.createInterface({ input: child.stdout })
  const pending = new Map()
  let seq = 0
  lines.on('line', (line) => {
    const message = JSON.parse(line)
    if (message.id != null && pending.has(message.id)) {
      pending.get(message.id)(message)
      pending.delete(message.id)
    }
  })
  const request = (method, params) => {
    const id = ++seq
    return {
      id,
      done: new Promise((resolve) => {
        pending.set(id, resolve)
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
      }),
    }
  }
  return { child, request }
}

const until = async (check) => {
  for (let i = 0; i < 200 && !check(); i++) await new Promise((resolve) => setTimeout(resolve, 10))
}

test('Renderer state + Escape model: idle session with background Dynamic Workflow never triggers Escape cancel; interrupting Turn 2 preserves Turn 1 background workflow', () => {
  const threadId = 'thread-wf-1'
  let state = emptyState

  // Turn 1 starts a Dynamic Workflow that detaches to background (`background: true`), then Turn 1 completes.
  state = reduce(state, { type: 'event', event: { method: 'turn/started', params: { threadId, turn: { id: 'turn-1', status: 'inProgress', items: [] } } } })
  assert.equal(state.active[threadId], 'turn-1')

  const bgWorkflowItem = {
    type: 'dynamicToolCall',
    id: 'wf-item-1',
    tool: 'run_workflow',
    status: 'completed',
    workflowRun: {
      id: 'call-wf-item-1',
      runId: 'wf-item-1',
      source: 'model',
      name: 'Audit workflow',
      description: 'Audit workflow',
      status: 'running',
      background: true,
      startedAt: Date.now(),
      sequence: 2,
      workflowProgress: [{ type: 'workflow_phase', index: 0, title: 'Phase 1' }],
    },
  }
  state = reduce(state, { type: 'event', event: { method: 'item/completed', params: { threadId, turnId: 'turn-1', item: bgWorkflowItem } } })
  state = reduce(state, { type: 'event', event: { method: 'turn/completed', params: { threadId, turn: { id: 'turn-1', status: 'completed', items: [] } } } })

  // Foreground turn is now idle, while background workflow card remains `running`.
  assert.equal(state.active[threadId], null)
  const storedWfAfterTurn1 = state.items[threadId].find((it) => it.id === 'wf-item-1')
  assert.equal(storedWfAfterTurn1?.workflowRun?.status, 'running')

  const runningAfterTurn1 = Boolean(state.active[threadId])
  assert.equal(runningAfterTurn1, false)
  assert.equal(windowEscapeAction({ running: runningAfterTurn1 }), 'none')
  assert.equal(escapeAction({ event: { key: 'Escape' }, running: runningAfterTurn1 }), 'none')

  // Turn 2 starts while Turn 1's background workflow is still running, and user presses Escape to interrupt Turn 2.
  state = reduce(state, { type: 'event', event: { method: 'turn/started', params: { threadId, turn: { id: 'turn-2', status: 'inProgress', items: [] } } } })
  const runningDuringTurn2 = Boolean(state.active[threadId])
  assert.equal(runningDuringTurn2, true)
  assert.equal(windowEscapeAction({ running: runningDuringTurn2 }), 'stop')
  assert.equal(escapeAction({ event: { key: 'Escape' }, running: runningDuringTurn2 }), 'stop')

  // Turn 2 completes as `interrupted`: Turn 1's background workflow MUST still be `running`!
  state = reduce(state, { type: 'event', event: { method: 'turn/completed', params: { threadId, turn: { id: 'turn-2', status: 'interrupted', items: [] } } } })
  assert.equal(state.active[threadId], null)
  const storedWfAfterTurn2Esc = state.items[threadId].find((it) => it.id === 'wf-item-1')
  assert.equal(storedWfAfterTurn2Esc?.workflowRun?.status, 'running', 'Interrupting Turn 2 must not mark Turn 1 background workflow stopped')
})

test('agent-tools-host cancelThread aborts foreground root calls on Esc while keeping background workflow/sub-agent calls alive', async (t) => {
  const started = []
  const modules = [{
    group: 'demo',
    tools: [{
      name: 'wait_for_user',
      description: 'Waits for an approval',
      inputSchema: { type: 'object', properties: { tag: { type: 'string' } } },
      handler: (args, ctx) => new Promise((resolve) => {
        started.push({ tag: args.tag, ctx })
        ctx.signal.addEventListener('abort', () => resolve({ content: [{ type: 'text', text: 'Aborted' }], isError: true }), { once: true })
      }),
    }],
  }]
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-esc-tools-'))
  const host = createAgentToolsHost({
    modules,
    tmpRoot,
    logger: { warn() {}, log() {} },
    resolveSession: (id) => (id === 'thread-a' ? { id, cwd: '/work/thread-a' } : null),
  })
  await host.start()
  t.after(() => {
    host.stop()
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  })

  // Root MCP connection vs sub-agent / workflow-agent MCP connection (`CODE_DESKTOP_AGENT_SUBAGENT=1`, no separate threadId).
  const rootConn = mcp({ ...host.launchEnv(), CODE_DESKTOP_AGENT_SESSION: 'thread-a' })
  const wfAgentConn = mcp({ ...host.launchEnv(), CODE_DESKTOP_AGENT_SESSION: 'thread-a', CODE_DESKTOP_AGENT_SUBAGENT: '1' })
  t.after(() => {
    rootConn.child.kill()
    wfAgentConn.child.kill()
  })

  await rootConn.request('initialize', {}).done
  await wfAgentConn.request('initialize', {}).done

  const rootCall = rootConn.request('tools/call', { name: 'wait_for_user', arguments: { tag: 'root' } })
  const wfCall = wfAgentConn.request('tools/call', { name: 'wait_for_user', arguments: { tag: 'workflow-agent' } })
  const metaSubCall = rootConn.request('tools/call', { name: 'wait_for_user', arguments: { tag: 'meta-subagent' }, _meta: { subAgent: true } })

  await until(() => started.length === 3)

  // Pressing Esc calls `agentTools.cancelThread('thread-a')`: ONLY the foreground root call should abort!
  assert.equal(host.cancelThread('thread-a'), 1)
  const rootRes = await rootCall.done
  assert.equal(rootRes.result?.isError, true)

  const wfEntry = started.find((s) => s.tag === 'workflow-agent')
  const metaEntry = started.find((s) => s.tag === 'meta-subagent')
  assert.equal(wfEntry.ctx.signal.aborted, false, 'Background workflow agent connection call must survive cancelThread')
  assert.equal(metaEntry.ctx.signal.aborted, false, 'Sub-agent _meta call must survive cancelThread')

  // Session archive/delete calls `cancelSession('thread-a')`: cancels remaining background calls too.
  assert.equal(host.cancelSession('thread-a'), 2)
  await wfCall.done
  await metaSubCall.done
})
