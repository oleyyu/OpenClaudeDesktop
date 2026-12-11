// v0.1 fix group D2 (OpenCode 2.x bridge, v2/asks.js), ported from v0.3's audit-fix-v2.test.mjs:
//   F53 (v0.3 P0-2) websearch's provider form is answered `allow` while '{core} settings' › Web search is on (else a
//       question card), not cancelled
//   F52 (v0.3 P1-9) an MCP elicitation (sessionID "global") is owned apart from its thread: no session's reload, turn
//       end or interrupt withdraws it; a card the bridge itself takes away is cancelled in OpenCode with a message
import test from 'node:test'
import assert from 'node:assert/strict'
import { FLAVORS, withApi } from '../packages/opencode-bridge/src/flavor.js'
import { ASKS_V2, DISMISSED_V2, globalAskV2 } from '../packages/opencode-bridge/src/v2/asks.js'

const OC2 = withApi(FLAVORS.opencode, 'v2')
const tick = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms))

/** ASKS_V2 on a stub thread: `calls` are the requests to OpenCode, `client` the cards and their withdrawals. */
function asksHarness({ settings } = {}) {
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
  const thread = Object.assign(Object.create(ASKS_V2), {
    id: 'ses_A', sessionID: 'ses_A', cwd: '/work/a', closed: false, busy: true, activeTurn: { id: 'turn1' }, lastActivity: 1, root: null,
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
  })
  thread.rootThread = thread
  bridge.threads.set(thread.id, thread)
  return { thread, bridge, calls, client }
}

const WEBSEARCH_FORM = { id: 'frm_ws1', sessionID: 'ses_A', title: 'Web Search', metadata: { kind: 'websearch.provider' }, fields: [{ key: 'choice', description: 'Allow OpenCode to search the web for up-to-date information?', type: 'string', required: true, custom: false,
  options: [{ value: 'allow', label: 'Allow search via Exa' }, { value: 'choose', label: 'Choose another provider' }, { value: 'disable', label: 'Disable web search' }] }] }
const formCreated = (form, sessionID = form.sessionID) => ({ kind: 'ask', type: 'form.created', sessionID, data: { form }, durable: null })

test('F53: Web search on (the default, or set): the websearch.provider form is answered {choice: "allow"}, no card, no cancel', async () => {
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

test('F53: Web search off, the switch unreadable, or another websearch form (choose a provider): a question card, answered as chosen', async () => {
  // Turned off: OpenCode has no websearch tool (v2/config.js writes websearch: false); a form anyway is the user's to answer.
  const off = asksHarness({ settings: { coreSettings: { 'websearch.enabled': false } } })
  off.thread.onAskV2(formCreated(WEBSEARCH_FORM)); await tick()
  assert.equal(off.client.length, 1)
  assert.deepEqual(off.calls, [])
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

test('F52: an MCP elicitation card survives its thread\'s reload, the end of its turn and a Stop; v2 settling it withdraws it', async () => {
  const { thread, bridge, calls, client } = asksHarness()
  await globalAskV2(bridge, globalCreated(ELICITATION)); await tick()
  assert.equal(client.length, 1)
  assert.deepEqual([...thread.asksV2], [['frm_url1', 'global']], 'owned by no session')
  // A reload (turns.js reloadedV2: the session's own form list never has a "global" form), the turn's end, a Stop.
  thread.withdrawAsksV2('ses_A', 'Answered.', new Set([]))
  thread.withdrawAsksV2('ses_A', 'Turn finished.')
  thread.withdrawAsksV2('ses_A', 'Turn interrupted.')
  await tick()
  assert.equal(client.length, 1, 'still shown')
  assert.equal(thread.settledV2?.has('frm_url1') ?? false, false)
  assert.deepEqual(calls, [])
  // Announced again meanwhile (a resync): one card.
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

test('F52: a card the bridge itself takes away (its thread closes) is cancelled in OpenCode with a message', async () => {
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
