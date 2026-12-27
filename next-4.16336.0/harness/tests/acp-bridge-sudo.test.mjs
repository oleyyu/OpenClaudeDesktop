import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import { isSudoCommand, parseSudoReviewDecision, latestUserText } from '../packages/acp-bridge/src/sudo-policy.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const bridgeBin = path.resolve(here, '../packages/acp-bridge/bin/app-server.mjs')

function makeFakeAgy(tmp) {
  const bin = path.join(tmp, 'agy')
  const script = `#!/usr/bin/env node
const readline = require('node:readline')
const fs = require('node:fs')
const logFile = process.env.FAKE_AGY_LOG
const log = (entry) => { if (logFile) fs.appendFileSync(logFile, JSON.stringify(entry) + '\\n') }
const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\\n')

let isReviewer = false
let sessionId = null
let currentModel = 'gemini-4-neon'
let nextPerm = 1
const pendingPerms = new Map()

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') {
    return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: {} }, authMethods: [] } })
  }
  if (msg.method === 'session/new') {
    const append = msg.params?._meta?.antigravity?.systemPrompt?.append || ''
    isReviewer = append.includes('security and compliance reviewer') || append.includes('security assistant explaining')
    sessionId = isReviewer ? 'review-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) : 'main-session-1'
    log({ event: 'session/new', isReviewer, sessionId, mcpServers: msg.params?.mcpServers })
    return send({
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        sessionId,
        configOptions: [{ id: 'model', name: 'Model', category: 'model', type: 'select', currentValue: currentModel, options: [{ value: 'gemini-4-neon', name: 'Neon' }, { value: 'gemini-4-hydrogen', name: 'Hydrogen' }] }],
      },
    })
  }
  if (msg.method === 'session/set_config_option') {
    if (msg.params?.configId === 'model') currentModel = msg.params.value
    log({ event: 'set_model', isReviewer, model: currentModel })
    return send({ jsonrpc: '2.0', id: msg.id, result: { configOptions: [{ id: 'model', name: 'Model', category: 'model', type: 'select', currentValue: currentModel, options: [{ value: 'gemini-4-neon', name: 'Neon' }, { value: 'gemini-4-hydrogen', name: 'Hydrogen' }] }] } })
  }
  if (msg.method === 'session/set_mode') return send({ jsonrpc: '2.0', id: msg.id, result: {} })
  if (msg.method === 'session/prompt') {
    const text = (msg.params?.prompt || []).map((b) => b.text || '').join('')
    if (isReviewer) {
      log({ event: 'review_prompt', model: currentModel, text })
      let reply = '{"approved": false, "reason": "default reject"}'
      if (text.includes('Explain what the following sudo command')) reply = '{"summary":"Reads power management settings.","effects":["Prints active assertions"],"risk":"low"}'
      else if (text.includes('pmset -g')) reply = '{"approved": true, "reason": "Read-only pmset query"}'
      else if (text.includes('MALFORMED')) reply = 'looks fine maybe'
      else if (text.includes('rm -rf /')) reply = '{"approved": false, "reason": "Destructive root wipe"}'
      send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: reply } } } })
      return send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
    }
    const cmdMatch = /^RUN:(.+)$/.exec(text.trim())
    if (cmdMatch) {
      const cmd = cmdMatch[1]
      const permId = 'perm-' + (nextPerm++)
      pendingPerms.set(permId, { msgId: msg.id, cmd })
      send({
        jsonrpc: '2.0',
        id: permId,
        method: 'session/request_permission',
        params: {
          sessionId,
          toolCall: { toolCallId: 'call-' + permId, name: 'run_command', kind: 'execute', title: cmd, rawInput: { CommandLine: cmd } },
          options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'reject', kind: 'reject_once', name: 'Reject' }],
        },
      })
      return
    }
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'ok' } } } })
    return send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
  }
  if (msg.id != null && pendingPerms.has(msg.id)) {
    const info = pendingPerms.get(msg.id)
    pendingPerms.delete(msg.id)
    log({ event: 'perm_answer', cmd: info.cmd, outcome: msg.result?.outcome })
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'perm:' + (msg.result?.outcome?.optionId || msg.result?.outcome?.outcome) } } } })
    return send({ jsonrpc: '2.0', id: info.msgId, result: { stopReason: 'end_turn' } })
  }
  if (msg.id != null) send({ jsonrpc: '2.0', id: msg.id, result: {} })
})
`
  fs.writeFileSync(bin, script, { mode: 0o755 })
  return bin
}

test('acp-bridge sudo-policy helpers', () => {
  assert.equal(isSudoCommand('sudo pmset -g'), true)
  assert.equal(isSudoCommand('echo sudo'), false)
  assert.equal(parseSudoReviewDecision('{"approved": true, "reason": "ok"}').approved, true)
  assert.equal(parseSudoReviewDecision('invalid').approved, false)
  assert.equal(latestUserText([{ items: [{ type: 'userMessage', content: [{ type: 'text', text: 'please inspect pmset' }] }] }]), 'please inspect pmset')
})

test('acp-bridge antigravity: sudo asks in Auto, runs automated security review with current model in Bypass', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-sudo-')))
  const cwd = path.join(tmp, 'work')
  const stateDir = path.join(tmp, 'state')
  const logFile = path.join(tmp, 'agy.jsonl')
  fs.mkdirSync(cwd, { recursive: true })
  fs.mkdirSync(stateDir, { recursive: true })
  const bin = makeFakeAgy(tmp)

  const child = spawn(process.execPath, [bridgeBin, 'app-server', '--stdio'], {
    env: {
      ...process.env,
      HOME: tmp,
      GEMINI_API_KEY: 'test-key',
      CODE_DESKTOP_ACP_AGENT: 'antigravity',
      CODE_DESKTOP_AGENT_BINARY: bin,
      CODE_DESKTOP_ACP_STATE: stateDir,
      CODE_DESKTOP_ACP_NO_SANDBOX: '1',
      FAKE_AGY_LOG: logFile,
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  })

  const approvals = []
  const notes = []
  const transport = new LineTransport(child.stdout, child.stdin, {
    onRequest: async (method, params) => {
      if (method === 'item/commandExecution/requestApproval') {
        approvals.push(params)
        return { decision: 'accept' }
      }
      return {}
    },
    onNotification: (method, params) => notes.push({ method, params }),
    log: () => {},
  })
  transport.start()
  const call = (method, params) => transport.call(method, params, 30000)

  const waitTurn = async (threadId, text, model = 'gemini-4-hydrogen', permission = 'auto') => {
    const startIdx = notes.length
    const sandboxPolicy = permission === 'bypass' ? { type: 'dangerFullAccess' } : { type: 'workspaceWrite', writableRoots: [cwd] }
    const approvalPolicy = permission === 'bypass' ? 'never' : 'on-request'
    const { turn: started } = await call('turn/start', {
      threadId,
      model,
      input: [{ type: 'text', text }],
      approvalPolicy,
      sandboxPolicy,
      codeDesktop: { permissionMode: permission },
    })
    const end = Date.now() + 15000
    for (;;) {
      const found = notes.slice(startIdx).find((note) => note.method === 'turn/completed' && note.params.threadId === threadId && note.params.turn?.id === started.id)
      if (found) return found.params
      if (Date.now() > end) throw new Error('timed out waiting for turn/completed')
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
  }

  try {
    const init = await call('initialize', { clientInfo: { name: 'test', version: '1' } })
    assert.equal(init.capabilities.sudoReview, true)

    const started = await call('thread/start', {
      cwd,
      model: 'gemini-4-hydrogen',
      approvalPolicy: 'on-request',
      sandboxPolicy: { type: 'workspaceWrite', writableRoots: [cwd] },
      codeDesktop: { permissionMode: 'auto' },
    })
    const threadId = started.thread.id

    // 1. Auto mode: sudo ALWAYS asks user (never sessionGrantable).
    await waitTurn(threadId, 'RUN:sudo pmset -g', 'gemini-4-hydrogen', 'auto')
    assert.equal(approvals.length, 1)
    assert.equal(approvals[0].sessionGrantable, false)
    assert.equal(approvals[0].codeDesktop?.sudoCommand, true)
    assert.match(approvals[0].reason, /sudo/i)

    // 2. Bypass mode + approved by automated security review: NO approval card shown.
    await waitTurn(threadId, 'RUN:sudo pmset -g', 'gemini-4-hydrogen', 'bypass')
    assert.equal(approvals.length, 1)

    // 3. Bypass mode + rejected by automated security review: escalates to approval card with warning.
    await waitTurn(threadId, 'RUN:sudo rm -rf /', 'gemini-4-hydrogen', 'bypass')
    assert.equal(approvals.length, 2)
    assert.equal(approvals[1].sessionGrantable, false)
    assert.equal(approvals[1].codeDesktop?.sudoCommand, true)
    assert.deepEqual(approvals[1].codeDesktop?.sudoReview, { rejected: true, reason: 'Destructive root wipe' })
    assert.match(approvals[1].reason, /Destructive root wipe/)

    // 4. Bypass mode + malformed reviewer output: fail-closed, escalates to approval card.
    await waitTurn(threadId, 'RUN:sudo echo MALFORMED', 'gemini-4-hydrogen', 'bypass')
    assert.equal(approvals.length, 3)
    assert.match(approvals[2].reason, /invalid response/i)

    // 5. Direct codeDesktop/sudo/review RPC uses current model, empty mcpServers, returns decision.
    const reviewOk = await call('codeDesktop/sudo/review', { threadId, command: 'pmset -g', cwd, reason: 'check' })
    assert.deepEqual(reviewOk, { approved: true, reason: 'Read-only pmset query', model: 'gemini-4-hydrogen' })

    // 6. Direct codeDesktop/sudo/explain RPC returns structured summary, effects, risk and current model.
    const explained = await call('codeDesktop/sudo/explain', { threadId, command: 'pmset -g', cwd, reason: 'check', locale: 'en-US' })
    assert.deepEqual(explained, { ok: true, summary: 'Reads power management settings.', effects: ['Prints active assertions'], risk: 'low', model: 'gemini-4-hydrogen' })

    const logs = fs.readFileSync(logFile, 'utf8').trim().split('\n').map((line) => JSON.parse(line))
    const reviewerSessions = logs.filter((entry) => entry.event === 'session/new' && entry.isReviewer)
    assert.ok(reviewerSessions.length >= 4)
    for (const entry of reviewerSessions) assert.deepEqual(entry.mcpServers, [])
    assert.ok(logs.some((entry) => entry.event === 'review_prompt' && entry.model === 'gemini-4-hydrogen'))
  } finally {
    transport.close()
    const exited = new Promise((resolve) => child.once('exit', resolve))
    child.kill('SIGTERM')
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 2000))])
    try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }) } catch {}
  }
})
