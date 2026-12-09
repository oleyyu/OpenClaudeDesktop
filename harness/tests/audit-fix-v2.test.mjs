// Audit 2026-12-08, batch D (OpenCode 2.x bridge: asks, turns, live, rules, the app's reminder):
//   P0-2  websearch's provider form is answered `allow` while '{core} settings' › Web search is on (else a question card)
//   P1-9  an MCP elicitation (sessionID "global") is owned apart from its thread: no session's reload or end withdraws it
//   P2-19 a sub-agent's file-change approval names its thread (childThreadId), as its command approval does
//   P2-8  only the app's own leading reminder item has its tool names rewritten, never a block the user pasted
//   P2-9  that reminder is no argument of a slash command: it goes in as a synthetic input before the command
//   P2-14 a failed compaction's item ends `failed` with its error
//   P2-15 the live post-compaction estimate counts what v2 kept verbatim (metadata.keepID); none without it
//   P2-20 a shell or plan call is announced when its input starts, in the reload's order, and again with its arguments
//   P2-22 after a reconnection, what began or ended in the open turn meanwhile is announced
//   P2-23 a Stop that crosses the end of the run leaves the turn's outcome to that end
//   S-4   a sub-agent's agent allows never bring back what the root's ruleset denies
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { FLAVORS, withApi } from '../packages/opencode-bridge/src/flavor.js'
import { Bridge } from '../packages/opencode-bridge/src/index.js'
import { isAppReminderText, rewriteAppToolReminder } from '../packages/opencode-bridge/src/app-tools.js'
import { wildcardMatch } from '../packages/opencode-bridge/src/policy.js'
import { ASKS_V2, DISMISSED_V2, globalAskV2 } from '../packages/opencode-bridge/src/v2/asks.js'
import { promptBodyV2, promptInputV2 } from '../packages/opencode-bridge/src/v2/live.js'
import { childRulesV2, sessionRulesV2 } from '../packages/opencode-bridge/src/v2/rules.js'
import { createV2Fake, noClaude } from './fixtures/v2-fake.mjs'
import { assistant, text, tool, user } from './fixtures/v2-history.mjs'

const made = []
const tmp = () => { const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ocb-v2-audit-'))); made.push(dir); return dir }
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }) })
const OC2 = withApi(FLAVORS.opencode, 'v2')
const MODEL = { id: 'claude-x', providerID: 'anthropic' }
const TOKENS = { input: 100, output: 20, reasoning: 5, cache: { read: 50, write: 0 } }
const tick = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms))
const until = async (condition, what = 'condition', ms = 3000) => {
  const end = Date.now() + ms
  while (!condition()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 2))
  }
}

const REMINDER = '<system-reminder>\nThe conversation was compacted. Call mcp__code_desktop__update_plan {"advance": true}, then mcp__code_desktop__wrap_up.\n</system-reminder>'
const APP = { name: 'code_desktop' }

// ---------------------------------------------------------------------------------------------- P2-8 / P2-9 (pure)

test('P2-8: only a whole-item reminder is the app\'s; a block inside the user\'s text is left as written', () => {
  assert.equal(isAppReminderText(REMINDER), true)
  assert.equal(isAppReminderText(`log:\n${REMINDER}`), false)
  assert.equal(isAppReminderText(`${REMINDER}\n${REMINDER}`), false, 'two blocks are not the one item the app prepends')
  assert.equal(isAppReminderText('<system-reminder>x</system-reminder>'), false)
  const rewritten = rewriteAppToolReminder(REMINDER, APP)
  assert.ok(rewritten.includes('code_desktop_update_plan') && rewritten.includes('code_desktop_wrap_up') && !rewritten.includes('mcp__code_desktop__'))
  assert.ok(rewriteAppToolReminder(REMINDER, { name: 'app x' }).includes('app_x_update_plan'))
  const pasted = 'log:\n<system-reminder>call mcp__code_desktop__update_plan</system-reminder>'
  assert.equal(rewriteAppToolReminder(pasted, APP), pasted)
  assert.equal(rewriteAppToolReminder('why does mcp__code_desktop__update_plan fail?', APP), 'why does mcp__code_desktop__update_plan fail?')
  assert.equal(rewriteAppToolReminder(REMINDER, null), REMINDER)
})

test('P2-8: a prompt body rewrites the leading reminder alone; the text after it, a pasted block included, is the user\'s', () => {
  const pasted = 'look at this:\n<system-reminder>\ncall mcp__code_desktop__update_plan\n</system-reminder>'
  const prompt = promptInputV2([{ type: 'text', text: REMINDER }, { type: 'text', text: pasted }])
  assert.equal(prompt.reminder, REMINDER)
  assert.equal(prompt.body, pasted)
  assert.equal(prompt.text, `${REMINDER}\n\n${pasted}`, 'the joined text is what it was')
  assert.equal(promptBodyV2(prompt, { appTools: APP }).text, `${rewriteAppToolReminder(REMINDER, APP)}\n\n${pasted}`)
  assert.equal(promptBodyV2(prompt).text, prompt.text, 'no app tools: nothing renamed')
  // The user's own message that is one reminder block, alone or not first: not the app's.
  const alone = promptInputV2([{ type: 'text', text: REMINDER }])
  assert.equal(alone.reminder, undefined)
  assert.equal(promptBodyV2(alone, { appTools: APP }).text, REMINDER)
  const later = promptInputV2([{ type: 'text', text: 'hi' }, { type: 'text', text: REMINDER }])
  assert.equal(later.reminder, undefined)
  assert.equal(promptBodyV2(later, { appTools: APP }).text, `hi\n\n${REMINDER}`)
  // A reminder with only an attachment after it.
  const withFile = promptInputV2([{ type: 'text', text: REMINDER }, { type: 'localImage', path: '/w/a.png' }])
  assert.equal(promptBodyV2(withFile, { appTools: APP }).text, rewriteAppToolReminder(REMINDER, APP))
})

// ---------------------------------------------------------------------------------------------- S-4 (pure)

test('S-4: an agent\'s allow never lifts the root\'s denies (a tool turned off, the user\'s config deny); its carve-outs stay', () => {
  const base = { home: '/Users/me', dataDir: '/Users/me/.local/share/opencode', flavor: FLAVORS.opencode }
  const disabled = (rules, action) => { const last = rules.findLast((rule) => wildcardMatch(action, rule.action)); return last?.resource === '*' && last.effect === 'deny' }
  const evaluate = (rules, action, resource) => rules.findLast((rule) => wildcardMatch(action, rule.action) && wildcardMatch(resource, rule.resource))?.effect ?? 'ask'
  const defaults = [{ action: '*', resource: '*', effect: 'allow' }, { action: 'read', resource: '*.env', effect: 'ask' }, { action: 'read', resource: '*.env.*', effect: 'ask' }, { action: 'read', resource: '*.env.example', effect: 'allow' }]
  // core/src/plugin/agent.ts explore.
  const explore = [...defaults, { action: '*', resource: '*', effect: 'deny' }, { action: 'shell', resource: '*', effect: 'allow' }, { action: 'grep', resource: '*', effect: 'allow' }, { action: 'glob', resource: '*', effect: 'allow' },
    { action: 'webfetch', resource: '*', effect: 'allow' }, { action: 'websearch', resource: '*', effect: 'allow' }, { action: 'read', resource: '*', effect: 'allow' }, { action: 'read', resource: '*.env', effect: 'ask' },
    { action: 'read', resource: '*.env.*', effect: 'ask' }, { action: 'read', resource: '*.env.example', effect: 'allow' }, { action: 'subagent', resource: '*', effect: 'deny' }, { action: 'external_directory', resource: '*', effect: 'allow' }]
  const userRules = [{ action: 'read', resource: '/secret/*', effect: 'deny' }, { action: 'websearch', resource: '*', effect: 'deny' }, { action: 'websearch', resource: 'docs *', effect: 'allow' }]
  const root = sessionRulesV2({ ...base, tools: { disabled: ['webfetch'], disabledServers: [] }, userRules })
  assert.equal(disabled(root, 'webfetch'), true)
  const child = childRulesV2(root, explore)
  assert.deepEqual(child.slice(0, root.length), root)
  assert.equal(disabled(child, 'webfetch'), true, 'the tool the user turned off stays off for explore')
  assert.equal(evaluate(child, 'read', '/secret/key'), 'deny', 'the user\'s config deny holds')
  assert.equal(evaluate(child, 'websearch', 'anything'), 'deny')
  assert.equal(evaluate(child, 'websearch', 'docs opencode'), 'allow', 'the exception carved out of it stays (explore allows websearch itself)')
  assert.equal(evaluate(child, 'read', '/w/a.ts'), 'allow')
  assert.equal(evaluate(child, 'read', '/w/.env'), 'ask')
  assert.equal(disabled(child, 'edit'), true, 'explore stays read-only')
  assert.equal(evaluate(child, 'shell', 'ls'), 'ask')
  assert.equal(disabled(child, 'question'), true)
  // An agent that denies the tool itself: the root's carve-out does not bring it back.
  const strict = childRulesV2(root, [...defaults, { action: 'websearch', resource: '*', effect: 'deny' }, { action: 'read', resource: '*', effect: 'allow' }])
  assert.equal(evaluate(strict, 'websearch', 'docs opencode'), 'deny')
  // An agent with no allow of its own (general): nothing is repeated.
  const general = childRulesV2(root, [...defaults, { action: 'question', resource: '*', effect: 'deny' }, { action: 'subagent', resource: '*', effect: 'deny' }])
  assert.equal(general.length, root.length + 3)
})

// ---------------------------------------------------------------------------------------------- asks (a stub thread)

/** ASKS_V2 on a stub thread: `calls` are the requests to OpenCode, `client` the cards and their withdrawals. */
function asksHarness({ settings, child = false } = {}) {
  const calls = []
  const api = {
    post: async (route, body, opts) => { calls.push(['POST', route, body, opts ?? {}]) },
    delete: async (route, opts) => { calls.push(['DELETE', route, opts ?? {}]) },
    get: async () => [],
  }
  const client = []
  const bridge = {
    log: () => {}, v2Api: async () => api, threads: new Map(), children: new Map(), appTools: null, flavor: OC2,
    readOnlyMcpTool: async () => false, planDirs: () => [], agentList: async () => [],
    ...(settings === undefined ? {} : { settings: () => settings }),
  }
  const make = (id, extra = {}) => Object.assign(Object.create(ASKS_V2), {
    id, sessionID: id, cwd: '/work/a', closed: false, busy: true, activeTurn: { id: 'turn1' }, lastActivity: 1, root: null,
    pending: new Map(), bridge, projector: { messages: new Map(), itemOf: () => null }, turnOf: new Map(), askDiffs: new Map(), sessionGrants: [], grantEpoch: 0,
    permission: { mode: 'default', approvalPolicy: 'on-request' }, noUser: () => false, toolPartFor: () => null,
    pendingFor(requestID) { for (const entry of this.pending.values()) if (entry.agentRequest === requestID) return entry },
    async clientRequest(method, params, flag, agentRequest) {
      const key = client.length + 1
      let done
      const promise = new Promise((resolve) => { done = resolve })
      this.pending.set(key, { flag, agentRequest, abort: (why) => { client.push(['withdrawn', agentRequest, why]); done(undefined) }, answer: (value) => done(value) })
      client.push(['card', agentRequest, method, params])
      const result = await promise
      this.pending.delete(key)
      return result
    },
    ...extra,
  })
  const thread = make('ses_A')
  thread.rootThread = thread
  bridge.threads.set(thread.id, thread)
  let sub = null
  if (child) {
    sub = make('ses_child', { root: thread, activeTurn: null })
    sub.rootThread = thread
    bridge.children.set(sub.id, sub)
  }
  return { thread, sub, bridge, calls, client }
}

const WEBSEARCH_FORM = { id: 'frm_ws1', sessionID: 'ses_A', title: 'Web Search', metadata: { kind: 'websearch.provider' }, fields: [{ key: 'choice', description: 'Allow OpenCode to search the web for up-to-date information?', type: 'string', required: true, custom: false,
  options: [{ value: 'allow', label: 'Allow search via Exa' }, { value: 'choose', label: 'Choose another provider' }, { value: 'disable', label: 'Disable web search' }] }] }
const formCreated = (form, sessionID = form.sessionID) => ({ kind: 'ask', type: 'form.created', sessionID, data: { form }, durable: null })

test('P0-2: Web search on (the default, or set): the websearch.provider form is answered {choice: "allow"}, no card, no cancel', async () => {
  for (const settings of [{}, { coreSettings: { 'websearch.enabled': true } }]) {
    const { thread, calls, client } = asksHarness({ settings })
    thread.onAskV2(formCreated(WEBSEARCH_FORM)); await tick()
    assert.deepEqual(client, [])
    assert.deepEqual(calls, [['POST', '/api/session/ses_A/form/frm_ws1/reply', { answer: { choice: 'allow' } }, {}]])
  }
  // Nobody to ask changes nothing: the switch is the consent.
  const unattended = asksHarness({ settings: {} })
  unattended.thread.noUser = () => true
  unattended.thread.onAskV2(formCreated(WEBSEARCH_FORM)); await tick()
  assert.deepEqual(unattended.calls.map(([method, route]) => [method, route]), [['POST', '/api/session/ses_A/form/frm_ws1/reply']])
})

test('P0-2: the switch unreadable, or another websearch form (choose a provider): a question card, answered as chosen', async () => {
  // No settings on the bridge: a card with the three choices; the label maps back to its value.
  const { thread, calls, client } = asksHarness()
  thread.onAskV2(formCreated(WEBSEARCH_FORM)); await tick()
  assert.equal(client.length, 1)
  assert.equal(client[0][2], 'item/tool/requestUserInput')
  assert.deepEqual(client[0][3].questions[0].options.map((option) => option.label), ['Allow search via Exa', 'Choose another provider', 'Disable web search'])
  assert.deepEqual(calls, [])
  thread.pendingFor('frm_ws1').answer({ answers: { choice: { answers: ['Allow search via Exa'] } } }); await tick()
  assert.deepEqual(calls, [['POST', '/api/session/ses_A/form/frm_ws1/reply', { answer: { choice: 'allow' } }, {}]])
  // The follow-up form (after "choose"): never auto-answered, the switch on or not.
  const second = asksHarness({ settings: {} })
  const choose = { id: 'frm_ws2', sessionID: 'ses_A', title: 'Choose a web search provider', metadata: { kind: 'websearch.provider' }, fields: [{ key: 'provider', description: 'Choose a provider for web search.', type: 'string', required: true, custom: false, options: [{ value: 'exa', label: 'Exa' }, { value: 'parallel', label: 'Parallel' }] }] }
  second.thread.onAskV2(formCreated(choose)); await tick()
  assert.equal(second.client.length, 1)
  assert.deepEqual(second.calls, [])
  second.thread.pendingFor('frm_ws2').answer({ answers: { provider: { answers: ['Parallel'] } } }); await tick()
  assert.deepEqual(second.calls, [['POST', '/api/session/ses_A/form/frm_ws2/reply', { answer: { provider: 'parallel' } }, {}]])
  // Any other kind of form is still cancelled with a message.
  const other = asksHarness({ settings: {} })
  other.thread.onAskV2(formCreated({ id: 'frm_x', sessionID: 'ses_A', title: 'X', metadata: { kind: 'something.else' }, fields: [] })); await tick()
  assert.deepEqual(other.client, [])
  assert.equal(other.calls[0][0], 'DELETE')
  assert.match(other.calls[0][2].query.message, /can’t show this form/)
})

const ELICITATION = { id: 'frm_url1', sessionID: 'global', title: 'srv is requesting input', metadata: { kind: 'mcp-elicitation', server: 'srv', message: 'm', elicitationID: 'e1' }, fields: [{ key: 'elicitation', type: 'external', url: 'https://example.invalid/auth' }] }
const globalCreated = (form) => ({ kind: 'ask', type: 'form.created', sessionID: null, directory: '/work/a', data: { form }, durable: null })

test('P1-9: an MCP elicitation card survives its thread\'s reload and the end of its turn; v2 settling it withdraws it', async () => {
  const { thread, bridge, calls, client } = asksHarness()
  await globalAskV2(bridge, globalCreated(ELICITATION)); await tick()
  assert.equal(client.length, 1)
  assert.deepEqual([...thread.asksV2], [['frm_url1', 'global']], 'owned by no session')
  // A reload: the session's own form list never has a "global" form. Then the turn ends, and a Stop.
  thread.withdrawAsksV2('ses_A', 'Answered.', new Set([]))
  thread.withdrawAsksV2('ses_A', 'Turn finished.')
  thread.withdrawAsksV2('ses_A', 'Turn interrupted.')
  await tick()
  assert.equal(client.length, 1, 'still shown')
  assert.equal(thread.settledV2?.has('frm_url1') ?? false, false)
  assert.deepEqual(calls, [])
  // Announced again meanwhile: one card.
  await globalAskV2(bridge, globalCreated(ELICITATION)); await tick()
  assert.equal(client.length, 1)
  // It can still be answered.
  thread.pendingFor('frm_url1').answer({ action: 'accept' }); await tick()
  assert.deepEqual(calls, [['POST', '/api/session/global/form/frm_url1/reply', { answer: { elicitation: true } }, { location: '/work/a' }]])

  // v2 cancels one (its MCP call was interrupted): the card goes, nothing is sent back.
  const second = asksHarness()
  await globalAskV2(second.bridge, globalCreated(ELICITATION)); await tick()
  await globalAskV2(second.bridge, { kind: 'ask', type: 'form.cancelled', sessionID: null, data: { id: 'frm_url1' } }); await tick()
  assert.deepEqual(second.client.at(-1), ['withdrawn', 'frm_url1', 'Answered.'])
  assert.deepEqual(second.calls, [])
})

test('P1-9: a card the bridge itself takes away (its thread closes) is cancelled in OpenCode with a message', async () => {
  const { thread, bridge, calls, client } = asksHarness()
  await globalAskV2(bridge, globalCreated(ELICITATION)); await tick()
  for (const entry of [...thread.pending.values()]) entry.abort('Thread closed.')
  await tick()
  assert.deepEqual(client.at(-1), ['withdrawn', 'frm_url1', 'Thread closed.'])
  assert.deepEqual(calls, [['DELETE', '/api/session/global/form/frm_url1', { query: { message: DISMISSED_V2 }, location: '/work/a' }]])
  // A session's own form is still withdrawn by its reload (no longer in its list), as before.
  const own = asksHarness()
  own.thread.onAskV2(formCreated({ id: 'frm_q', sessionID: 'ses_A', title: 'Q', metadata: { kind: 'question' }, fields: [{ key: 'q0', title: 'Pick', description: 'Which?', type: 'string', options: [{ label: 'a' }] }] })); await tick()
  own.thread.withdrawAsksV2('ses_A', 'Answered.', new Set([]))
  await tick()
  assert.deepEqual(own.client.at(-1), ['withdrawn', 'frm_q', 'Answered.'])
  assert.deepEqual(own.calls, [])
})

test('P2-19: a sub-agent\'s approvals name its thread, the file-change card too', async () => {
  const { thread, sub, client } = asksHarness({ child: true })
  const edit = { id: 'per_1', sessionID: 'ses_child', action: 'edit', resources: ['/work/a/x.js'], save: ['*'], metadata: { files: [{ file: 'x.js', status: 'modified', patch: '@@ -1 +1 @@\n-a\n+b\n' }] } }
  sub.onAskV2({ kind: 'ask', type: 'permission.asked', sessionID: 'ses_child', data: edit }); await tick()
  const shell = { id: 'per_2', sessionID: 'ses_child', action: 'shell', resources: ['rm -rf build'], save: ['rm *'] }
  sub.onAskV2({ kind: 'ask', type: 'permission.asked', sessionID: 'ses_child', data: shell }); await tick()
  assert.deepEqual(client.map(([, id, method, params]) => [id, method, params.threadId, params.childThreadId]), [
    ['per_1', 'item/fileChange/requestApproval', 'ses_A', 'ses_child'],
    ['per_2', 'item/commandExecution/requestApproval', 'ses_A', 'ses_child'],
  ])
  // The root's own: no childThreadId.
  const root = asksHarness()
  root.thread.onAskV2({ kind: 'ask', type: 'permission.asked', sessionID: 'ses_A', data: { ...edit, sessionID: 'ses_A' } }); await tick()
  assert.equal(root.client[0][2], 'item/fileChange/requestApproval')
  assert.equal('childThreadId' in root.client[0][3], false)
  for (const entry of [...thread.pending.values(), ...root.thread.pending.values()]) entry.answer({ decision: 'accept' })
})

// ---------------------------------------------------------------------------------------------- turns (the v2 fake)

function fakeChild() {
  const child = new EventEmitter()
  child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough()
  child.pid = 4321; child.exitCode = null
  child.kill = (signal) => { setImmediate(() => { if (child.exitCode === null) { child.exitCode = -1; child.emit('exit', null, signal) } }); return true }
  child.stdin.on('finish', () => setImmediate(() => { if (child.exitCode === null) { child.exitCode = 0; child.emit('exit', 0, null) } }))
  setImmediate(() => child.stdout.write(JSON.stringify({ url: 'http://127.0.0.1:4096' }) + '\n'))
  return child
}

/** A started v2 Bridge on the fake. `synthetic`: POST …/synthetic requests (the fake has no such route: answered here). */
async function v2Bridge({ env = {} } = {}) {
  const fake = createV2Fake({ cwd: '/home' })
  fake.state.models = [{ id: 'claude-x', providerID: 'anthropic', name: 'Claude X', capabilities: { tools: true, input: ['text', 'image'], output: ['text'] }, variants: [{ id: 'high' }], cost: [{ input: 3, output: 15 }], limit: { context: 200000, output: 32000 }, enabled: true }]
  fake.state.providers = [{ id: 'anthropic', name: 'Anthropic', activation: 'enabled', package: 'aisdk:@ai-sdk/anthropic' }]
  fake.state.defaultModel = fake.state.models[0]
  fake.state.agents = [{ id: 'build', name: 'Build', mode: 'primary', permissions: [] }, { id: 'plan', name: 'Plan', mode: 'primary', permissions: [] }]
  const home = tmp()
  const bridge = new Bridge({ flavor: OC2, binary: '/opt/opencode', stateDir: path.join(home, 'state'), env: { HOME: home, XDG_DATA_HOME: path.join(home, 'data'), XDG_CONFIG_HOME: path.join(home, 'xdg'), SHELL: '/bin/zsh', PATH: '/usr/bin:/bin', ...env }, input: new PassThrough(), output: new PassThrough() })
  const synthetic = []
  bridge.v2.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
    if ((init.method ?? input.method) === 'POST' && url.pathname.endsWith('/synthetic')) {
      synthetic.push({ path: url.pathname, body: JSON.parse(init.body ?? await input.clone().text()), at: fake.state.requests.length })
      return new Response(JSON.stringify({ data: { id: 'msg_synthetic', type: 'synthetic' } }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    return fake.fetch(input, init)
  }
  bridge.v2.claude = noClaude()
  bridge.v2.spawn = (command, args, options) => { fake.serve(options.env); return fakeChild() }
  bridge.v2.claimMs = 60
  bridge.v2.resyncMs = 1
  bridge.v2.stopSettleMs = 80
  const notes = []
  bridge.notify = (method, params) => notes.push({ method, params })
  const logs = []
  bridge.log = (line) => logs.push(line)
  await bridge.ensureServer()
  await until(() => fake.openStreams > 0, 'the event stream')
  await tick(10)
  return { bridge, fake, home, notes, logs, synthetic }
}

const requests = (fake, method, pathname, from = 0) => fake.state.requests.slice(from).filter((request) => request.method === method && request.path === pathname)
const itemNotes = (notes, threadId, from = 0) => notes.slice(from).filter((note) => note.params?.threadId === threadId && (note.method === 'item/started' || note.method === 'item/completed'))
async function startThread(bridge, params = {}) {
  const { thread } = await bridge.handle('thread/start', { cwd: '/w', ...params })
  return bridge.threads.get(thread.id)
}
/** A turn started and its prompt delivered; `e` emits this session's events. */
async function runningTurn({ bridge, fake }, live, textInput = 'go') {
  const sid = live.id
  const { turn } = await bridge.handle('turn/start', { threadId: sid, input: [{ type: 'text', text: textInput }] })
  fake.state.active.add(sid)
  const e = (type, data = {}) => fake.emit(type, { sessionID: sid, ...data })
  e('session.execution.started')
  fake.deliver(sid, turn.id)
  await until(() => live.busy, 'busy')
  return { turn, e }
}

test('P2-9: a slash command\'s arguments leave the app\'s reminder out; it goes first as a synthetic input, its tool names OpenCode\'s', async () => {
  const context = await v2Bridge()
  const { bridge, fake, notes, synthetic } = context
  fake.state.commands.deploy = 'prompt'
  try {
    const live = await startThread(bridge)
    const sid = live.id
    bridge.appTools = APP
    // Arguments apart from the name (the composer's shape), the reminder in front.
    let from = notes.length
    const first = await bridge.handle('turn/start', { threadId: sid, input: [{ type: 'text', text: REMINDER }, { type: 'text', text: '123 --fast' }, { type: 'skill', name: 'deploy', path: 'command:deploy', commandArgumentsSeparated: true }] })
    const command = requests(fake, 'POST', `/api/session/${sid}/command`).at(-1)
    assert.deepEqual(command.body, { name: 'deploy', text: '123 --fast', delivery: 'steer' })
    assert.equal(synthetic.length, 1)
    assert.equal(synthetic[0].path, `/api/session/${sid}/synthetic`)
    assert.deepEqual(synthetic[0].body, { text: rewriteAppToolReminder(REMINDER, APP), delivery: 'steer', resume: false })
    assert.ok(synthetic[0].at <= fake.state.requests.indexOf(command), 'before the command')
    fake.emit('session.execution.started', { sessionID: sid })
    fake.deliver(sid, first.turn.id)
    fake.emit('session.execution.succeeded', { sessionID: sid })
    await until(() => notes.slice(from).some((note) => note.method === 'turn/completed'), 'the command turn')
    // "/name args" in one text: the name is still stripped once the reminder is out of the way.
    from = notes.length
    const second = await bridge.handle('turn/start', { threadId: sid, input: [{ type: 'text', text: REMINDER }, { type: 'text', text: '/deploy staging' }, { type: 'skill', name: 'deploy', path: 'command:deploy' }] })
    assert.deepEqual(requests(fake, 'POST', `/api/session/${sid}/command`).at(-1).body, { name: 'deploy', text: 'staging', delivery: 'steer' })
    assert.equal(synthetic.length, 2)
    fake.emit('session.execution.started', { sessionID: sid })
    fake.deliver(sid, second.turn.id)
    fake.emit('session.execution.succeeded', { sessionID: sid })
    await until(() => notes.slice(from).some((note) => note.method === 'turn/completed'), 'the second command turn')
    // No reminder: nothing synthetic, the arguments as before.
    await bridge.handle('turn/start', { threadId: sid, input: [{ type: 'text', text: '/deploy prod' }, { type: 'skill', name: 'deploy', path: 'command:deploy' }] })
    assert.deepEqual(requests(fake, 'POST', `/api/session/${sid}/command`).at(-1).body, { name: 'deploy', text: 'prod', delivery: 'steer' })
    assert.equal(synthetic.length, 2)
    assert.deepEqual(fake.state.violations, [])
  } finally { await bridge.stop() }
})

test('P2-20: a shell (or plan tool) call before another tool is announced first, as a reload lists them, and again with its arguments', async () => {
  for (const [name, input, field] of [['shell', { command: 'ls', description: 'List files' }, 'command'], ['todowrite', { todos: [{ content: 'one', status: 'in_progress' }] }, null]]) {
    const context = await v2Bridge()
    const { bridge, notes } = context
    try {
      const live = await startThread(bridge)
      const sid = live.id
      const from = notes.length
      const { e } = await runningTurn(context, live)
      const A = 'msg_a1'
      e('session.step.started', { assistantMessageID: A, agent: 'build', model: MODEL, started: 1 })
      e('session.tool.input.started', { assistantMessageID: A, id: 'call_0', name })
      e('session.tool.input.started', { assistantMessageID: A, id: 'call_1', name: 'read' })
      e('session.tool.input.ended', { assistantMessageID: A, id: 'call_0', text: '{}' })
      e('session.tool.called', { assistantMessageID: A, id: 'call_0', input, executed: false })
      e('session.tool.input.ended', { assistantMessageID: A, id: 'call_1', text: '{}' })
      e('session.tool.called', { assistantMessageID: A, id: 'call_1', input: { path: '/w/a.txt' }, executed: false })
      await until(() => itemNotes(notes, sid, from).filter((note) => note.params.item.id === `${A}:tool:call_0`).length >= 2, `${name} announced again`)
      const tools = itemNotes(notes, sid, from).filter((note) => note.params.item.id.includes(':tool:'))
      assert.equal(tools[0].params.item.id, `${A}:tool:call_0`, `${name} first`)
      assert.equal(tools[1].params.item.id, `${A}:tool:call_1`)
      const again = tools.filter((note) => note.params.item.id === `${A}:tool:call_0` && note.method === 'item/started')
      assert.ok(again.length >= 2, 'item/started again once the arguments are in')
      if (field) {
        assert.ok(!again[0].params.item[field], 'no command while the input streams')
        assert.ok(String(again.at(-1).params.item[field]).includes('ls'))
        assert.equal(again.at(-1).params.item.status, 'inProgress')
      }
      e('session.tool.success', { assistantMessageID: A, id: 'call_0', content: [{ type: 'text', text: 'ok' }], metadata: { status: 'completed', exit: 0 }, executed: false })
      e('session.tool.success', { assistantMessageID: A, id: 'call_1', content: [{ type: 'text', text: 'hello' }], executed: false })
      await until(() => itemNotes(notes, sid, from).filter((note) => note.method === 'item/completed' && note.params.item.id.includes(':tool:')).length === 2, 'both completed')
      // The same order as the thread reads back.
      const read = await bridge.handle('thread/read', { threadId: sid, includeTurns: true })
      const stored = read.thread.turns.at(-1).items.filter((item) => item.id.includes(':tool:')).map((item) => item.id)
      const announced = [...new Set(tools.map((note) => note.params.item.id))]
      assert.deepEqual(announced, stored)
    } finally { await bridge.stop() }
  }
})

test('P2-14: a compaction that failed ends its item failed, with the error; one that completed is unchanged', async () => {
  const context = await v2Bridge()
  const { bridge, fake, notes } = context
  try {
    const live = await startThread(bridge)
    const sid = live.id
    const from = notes.length
    await bridge.handle('thread/compact/start', { threadId: sid })
    const { id } = requests(fake, 'POST', `/api/session/${sid}/compact`).at(-1).body
    fake.emit('session.execution.started', { sessionID: sid })
    fake.emit('session.compaction.started', { sessionID: sid, reason: 'manual', inputID: id })
    fake.emit('session.compaction.failed', { sessionID: sid, reason: 'manual', inputID: id, error: { type: 'provider.free-limit', message: 'Free limit reached', status: 429 } })
    fake.emit('session.execution.failed', { sessionID: sid, error: { type: 'provider.free-limit', message: 'Free limit reached', status: 429 } })
    await until(() => notes.slice(from).some((note) => note.method === 'turn/completed'), 'the compaction turn')
    const done = itemNotes(notes, sid, from).find((note) => note.method === 'item/completed' && note.params.item.type === 'contextCompaction')
    assert.equal(done.params.item.status, 'failed')
    assert.equal(done.params.item.error.message, 'Free limit reached')
    assert.equal('postTokens' in done.params.item, false)
    assert.equal(done.params.item.codeDesktop?.summary, undefined)
  } finally { await bridge.stop() }
})

test('P2-15: the live post-compaction estimate adds what v2 kept verbatim (metadata.keepID); without it no estimate is given', async () => {
  const context = await v2Bridge()
  const { bridge, fake, notes } = context
  try {
    const live = await startThread(bridge)
    const sid = live.id
    // A turn whose step read a large file: 40,000 characters kept beside the summary.
    const { e } = await runningTurn(context, live, 'read it')
    e('session.step.started', { assistantMessageID: 'msg_a1', agent: 'build', model: MODEL, started: 1 })
    e('session.tool.input.started', { assistantMessageID: 'msg_a1', id: 'call_0', name: 'read' })
    e('session.tool.called', { assistantMessageID: 'msg_a1', id: 'call_0', input: { path: '/w/big.txt' }, executed: false })
    e('session.tool.success', { assistantMessageID: 'msg_a1', id: 'call_0', content: [{ type: 'text', text: 'x'.repeat(40000) }], executed: false })
    e('session.step.ended', { assistantMessageID: 'msg_a1', finish: 'stop', cost: 0, tokens: { input: 90000, output: 20, reasoning: 0, cache: { read: 0, write: 0 } } })
    fake.state.active.delete(sid)
    e('session.execution.succeeded')
    await until(() => !live.activeTurn, 'the turn to end')
    const compact = async (metadata) => {
      const from = notes.length
      await bridge.handle('thread/compact/start', { threadId: sid })
      const { id } = requests(fake, 'POST', `/api/session/${sid}/compact`).at(-1).body
      fake.emit('session.execution.started', { sessionID: sid })
      fake.emit('session.compaction.started', { sessionID: sid, reason: 'manual', inputID: id })
      fake.emit('session.compaction.ended', { sessionID: sid, reason: 'manual', text: 's'.repeat(400), model: MODEL, cost: 0, tokens: TOKENS }, metadata ? { metadata } : {})
      fake.emit('session.execution.succeeded', { sessionID: sid })
      await until(() => notes.slice(from).some((note) => note.method === 'turn/completed'), 'the compaction turn')
      return { item: itemNotes(notes, sid, from).find((note) => note.method === 'item/completed' && note.params.item.type === 'contextCompaction').params.item, usage: notes.slice(from).filter((note) => note.method === 'thread/tokenUsage/updated') }
    }
    const kept = await compact({ keepID: 'msg_a1' })
    assert.equal(kept.item.preTokens, 90020)
    // 400 / 4 for the summary, plus the read's input and its 40,000 characters of result.
    assert.ok(kept.item.postTokens >= 100 + 10000 && kept.item.postTokens < 100 + 10000 + 50, `postTokens ${kept.item.postTokens}`)
    assert.equal(kept.usage.at(-1).params.tokenUsage.last.totalTokens, kept.item.postTokens)
    const unknown = await compact(null)
    assert.equal('postTokens' in unknown.item, false, 'nothing to estimate the kept tail from')
    assert.equal(unknown.item.codeDesktop.summary, 's'.repeat(400))
    assert.deepEqual(unknown.usage, [], 'the context ring waits for the next step')
  } finally { await bridge.stop() }
})

test('P2-22: after a reconnection, a call that ended, one that ran whole and a text written while the stream was down are announced', async () => {
  const { bridge, fake, notes } = await v2Bridge()
  try {
    const info = fake.makeSession({ title: 'Busy', location: { directory: '/w' }, agent: 'build', model: MODEL })
    const running = tool('call_0', 'read', { path: '/w/a.txt' }, { status: 'running' })
    fake.addMessages(info.id, [user('msg_u1', 10, 'go'), assistant('msg_a1', 11, [running], { completed: null })])
    fake.state.active.add(info.id)
    await bridge.handle('thread/resume', { threadId: info.id })
    const live = bridge.threads.get(info.id)
    assert.equal(live.activeTurn.id, 'msg_u1')
    const from = notes.length
    // The stream drops. Meanwhile call_0 ends, call_1 runs whole, the step ends; the next writes a note and starts call_2.
    fake.drop()
    const done = (id, file, out) => tool(id, 'read', { path: file }, { output: out })
    fake.state.messages.set(info.id, [
      user('msg_u1', 10, 'go'),
      assistant('msg_a1', 11, [done('call_0', '/w/a.txt', 'x'), done('call_1', '/w/b.txt', 'y')], { completed: 20, tokens: TOKENS }),
      assistant('msg_a2', 21, [text('Midway note.'), tool('call_2', 'read', { path: '/w/c.txt' }, { status: 'running' })], { completed: null }),
    ])
    const sent = fake.state.requests.length
    await until(() => requests(fake, 'GET', `/api/session/${info.id}/message`, sent).length > 0, 'the resync')
    await until(() => !live.resyncBufferV2, 'the resync to end')
    await tick(30)
    const seen = itemNotes(notes, info.id, from).map((note) => [note.method, note.params.item.id, note.params.turnId])
    assert.deepEqual(seen, [
      ['item/completed', 'msg_a1:tool:call_0', 'msg_u1'],
      ['item/started', 'msg_a1:tool:call_1', 'msg_u1'],
      ['item/completed', 'msg_a1:tool:call_1', 'msg_u1'],
      ['item/started', 'msg_a2:text:0', 'msg_u1'],
      ['item/completed', 'msg_a2:text:0', 'msg_u1'],
      ['item/started', 'msg_a2:tool:call_2', 'msg_u1'],
    ])
    assert.equal(notes.slice(from).find((note) => note.method === 'item/agentMessage/delta')?.params.delta, 'Midway note.')
    // The turn goes on: nothing is announced twice.
    const after = notes.length
    fake.emit('session.tool.success', { sessionID: info.id, assistantMessageID: 'msg_a2', id: 'call_2', content: [{ type: 'text', text: 'z' }], executed: false })
    fake.emit('session.step.ended', { sessionID: info.id, assistantMessageID: 'msg_a2', finish: 'stop', cost: 0, tokens: TOKENS })
    fake.state.active.delete(info.id)
    fake.emit('session.execution.succeeded', { sessionID: info.id })
    await until(() => notes.slice(after).some((note) => note.method === 'turn/completed'), 'turn/completed')
    assert.deepEqual(itemNotes(notes, info.id, after).map((note) => [note.method, note.params.item.id]), [['item/completed', 'msg_a2:tool:call_2']])
  } finally { await bridge.stop() }
})

test('P2-23: a Stop that crosses the end of the run: the turn closes with the outcome v2 recorded, not interrupted', async () => {
  const context = await v2Bridge()
  const { bridge, fake, notes } = context
  try {
    const live = await startThread(bridge)
    const sid = live.id
    const from = notes.length
    const { turn, e } = await runningTurn(context, live)
    e('session.step.started', { assistantMessageID: 'msg_a1', agent: 'build', model: MODEL, started: 1 })
    e('session.text.started', { assistantMessageID: 'msg_a1', ordinal: 0 })
    e('session.text.ended', { assistantMessageID: 'msg_a1', ordinal: 0, text: 'Done.' })
    e('session.step.ended', { assistantMessageID: 'msg_a1', finish: 'stop', cost: 0, tokens: TOKENS })
    await tick()
    // The run is over in v2 (nothing left to interrupt); its end has not been read yet.
    fake.state.active.delete(sid)
    await bridge.handle('turn/interrupt', { threadId: sid, turnId: turn.id })
    assert.ok(live.activeTurn, 'left to the end of the run')
    e('session.execution.succeeded')
    await until(() => notes.slice(from).some((note) => note.method === 'turn/completed'), 'turn/completed')
    assert.equal(notes.slice(from).find((note) => note.method === 'turn/completed').params.turn.status, 'completed')
    await tick(150)
    assert.equal(notes.slice(from).filter((note) => note.method === 'turn/completed').length, 1)

    // The end never comes (the stream lost it): the session is read again and the turn closes anyway.
    const again = notes.length
    const second = await runningTurn(context, live, 'more')
    second.e('session.step.started', { assistantMessageID: 'msg_b1', agent: 'build', model: MODEL, started: 2 })
    second.e('session.text.started', { assistantMessageID: 'msg_b1', ordinal: 0 })
    second.e('session.text.ended', { assistantMessageID: 'msg_b1', ordinal: 0, text: 'More.' })
    await tick()
    fake.state.active.delete(sid)
    await bridge.handle('turn/interrupt', { threadId: sid, turnId: second.turn.id })
    await until(() => notes.slice(again).some((note) => note.method === 'turn/completed'), 'the turn closed without its end event')
    assert.equal(live.activeTurn, null)
  } finally { await bridge.stop() }
})
