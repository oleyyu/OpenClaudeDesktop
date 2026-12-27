// Settings › Dynamic workflows › Ask before running workflows on an agent's own engine (Antigravity's run_workflow):
// codeDesktop.askBeforeWorkflow makes the launch ask in every mode, Bypass included, with the app's workflow card;
// a decline reaches the agent. The fake agent asks the way agy 1.6.3 does (session/request_permission, kind "other").
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { PassThrough } from 'node:stream'
import antigravity from '../packages/acp-bridge/src/agents/antigravity.js'
import { serve } from '../packages/acp-bridge/src/server.js'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'

const FAKE = `#!/usr/bin/env node
import readline from 'node:readline'
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
let prompt = null
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: {} }, authMethods: [] } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 'root' } })
  const call = { toolCallId: 'wf' + msg.id, name: 'run_workflow', kind: 'other', title: 'Run run_workflow', rawInput: { Description: 'Color check', Script: 'phase("Draft")\\nphase("Review")\\nprint(1)' } }
  if (msg.method === 'session/prompt') {
    prompt = { id: msg.id, call }
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: 'root', update: { sessionUpdate: 'tool_call', status: 'in_progress', ...call } } })
    return send({ jsonrpc: '2.0', id: 'perm' + msg.id, method: 'session/request_permission', params: { sessionId: 'root', toolCall: { sessionUpdate: 'tool_call', status: 'pending', ...call }, options: [{ optionId: 'allow', name: 'Allow', kind: 'allow_once' }, { optionId: 'deny', name: 'Deny', kind: 'reject_once' }] } })
  }
  if (typeof msg.id === 'string' && msg.id.startsWith('perm')) {
    const answer = msg.result?.outcome?.optionId ?? 'none'
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: 'root', update: { sessionUpdate: 'tool_call_update', toolCallId: prompt.call.toolCallId, status: answer === 'allow' ? 'completed' : 'failed' } } })
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: 'root', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'ANSWER:' + answer } } } })
    return send({ jsonrpc: '2.0', id: prompt.id, result: { stopReason: 'end_turn' } })
  }
  if (msg.method && msg.id != null) send({ jsonrpc: '2.0', id: msg.id, result: {} })
})
`
const MODES = {
  bypass: { approvalPolicy: 'never', sandboxPolicy: { type: 'dangerFullAccess' }, codeDesktop: { permissionMode: 'bypass' } },
  auto: { approvalPolicy: 'on-request', sandboxPolicy: { type: 'workspaceWrite', writableRoots: [], networkAccess: false }, codeDesktop: { permissionMode: 'auto' } },
}

// Auto starts the agent under sandbox-exec, which macOS refuses inside another sandbox.
const canSandbox = process.platform !== 'darwin' || spawnSync('/usr/bin/sandbox-exec', ['-p', '(version 1)(allow default)', '/usr/bin/true']).status === 0

for (const mode of ['bypass', 'auto']) test(`a workflow launch asks in ${mode} while the setting is on, and a decline stops it`, { skip: mode === 'auto' && !canSandbox ? 'sandbox-exec is not available here' : false }, async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-consent-')))
  const bin = path.join(tmp, 'agy')
  fs.writeFileSync(bin, FAKE, { mode: 0o755 })
  const env = { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: bin, CODE_DESKTOP_AGENT_VERSION: '1.6.3', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') }
  const toServer = new PassThrough(), toClient = new PassThrough()
  const server = serve({ input: toServer, output: toClient, adapter: antigravity, log: () => {}, env })
  const notes = [], asked = []
  let decision = 'accept'
  const client = new LineTransport(toClient, toServer, { onRequest: async (method, params) => { asked.push({ method, params }); return { decision } }, onNotification: (method, params) => notes.push({ method, params }), log: () => {} })
  client.start()
  const call = (method, params) => client.call(method, params, 30000)
  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: tmp, sandbox: mode === 'bypass' ? 'danger-full-access' : 'workspace-write', approvalPolicy: MODES[mode].approvalPolicy, codeDesktop: MODES[mode].codeDesktop })
    const run = async (askBeforeWorkflow) => {
      asked.length = 0
      const base = MODES[mode]
      const { turn } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'go', text_elements: [] }], ...base, codeDesktop: { ...base.codeDesktop, dynamicWorkflows: true, askBeforeWorkflow } })
      const end = Date.now() + 20000
      const done = () => notes.find((note) => note.method === 'turn/completed' && note.params.turn.id === turn.id)
      while (!done()) { if (Date.now() > end) throw new Error('turn never completed'); await new Promise((resolve) => setTimeout(resolve, 20)) }
      return notes.filter((note) => note.method === 'item/completed' && note.params.turnId === turn.id && note.params.item.type === 'agentMessage').map((note) => note.params.item.text).join('')
    }
    assert.match(await run(true), /ANSWER:allow/)
    assert.equal(asked.length, 1, 'it asks')
    const [{ method, params }] = asked
    assert.equal(method, 'item/commandExecution/requestApproval')
    assert.equal(params.threadId, thread.id)
    assert.equal(params.sessionGrantable, false, 'each run is its own consent')
    assert.deepEqual(params.codeDesktop, { agentTool: { kind: 'workflow', name: 'Color check', always: false, phases: [{ title: 'Draft' }, { title: 'Review' }], script: 'phase("Draft")\nphase("Review")\nprint(1)' } })
    decision = 'decline'
    assert.match(await run(true), /ANSWER:deny/)
    assert.equal(asked.length, 1)
    assert.match(await run(false), /ANSWER:allow/)
    assert.equal(asked.length, 0, 'the setting off: it runs')
  } finally {
    await server.shutdown()
    toServer.end()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
