// Audit 2026-12-08, batch A: the generated OpenCode 2.x plugin (src/v2/plugin.js) and the 2.x side question
// (src/v2/session.js). The plugin runs against a fake ctx here; the real opencode-2.2.5 runs are scripts
// (scratchpad fix/A/a1.mjs, a3.mjs): a fake ctx doesn't run OpenCode's own ToolInputRepair before our hooks, so every
// shell call below reaches tool.execute.before the way the real one does, WITHOUT its description.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { PLUGIN_ID, pluginSourceV2 } from '../packages/opencode-bridge/src/v2/plugin.js'
import { BRIDGE_V2 } from '../packages/opencode-bridge/src/v2/session.js'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'audit-fix-plugin-'))
const MODEL = { id: 'fake-model', providerID: 'fake', variant: 'default' }
const APP = { name: 'code_desktop', command: ['x'] }

async function setup({ sessions = {}, stored = null, appTools = null } = {}) {
  const state = tmp()
  const dir = path.join(state, 'opencode-plugin', PLUGIN_ID)
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `index-${Math.random().toString(36).slice(2)}.mjs`)
  fs.writeFileSync(file, pluginSourceV2())
  const plugin = (await import(pathToFileURL(file).href)).default
  const hooks = {}
  const domain = (name) => ({ hook: async (hook, callback) => { hooks[`${name}.${hook}`] = callback; return { dispose: async () => {} } } })
  const ctx = {
    options: { state, wrapper: null, appTools },
    location: { directory: '/work', project: {} },
    session: {
      ...domain('session'),
      get: async ({ sessionID }) => { if (!sessions[sessionID]) throw new Error('not found'); return sessions[sessionID] },
      ...(stored ? { context: async ({ sessionID }) => stored[sessionID] ?? [] } : {}),
    },
    tool: domain('tool'), permission: domain('permission'), shell: domain('shell'),
    mcp: { transform: async () => ({ dispose: async () => {} }) },
  }
  await plugin.setup(ctx)
  const runtime = (id, value) => {
    fs.mkdirSync(path.join(state, 'runtime', 'sessions'), { recursive: true })
    fs.writeFileSync(path.join(state, 'runtime', 'sessions', `${id}.json`), JSON.stringify(value))
  }
  const fire = async (name, event) => { await hooks[name](event); return event }
  return { state, hooks, fire, runtime }
}

const shellTools = () => ({
  read: { description: 'Read a file', input: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } },
  shell: { description: 'Run a shell command', input: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'], additionalProperties: false } },
  webfetch: { description: 'Fetch a page', input: { type: 'object', properties: { url: { type: 'string' } } } },
})
const user = (id = 'msg_u') => ({ id, role: 'user', content: [{ type: 'text', text: 'go' }], metadata: {} })
const call = (id, name, input, text) => [
  { id, role: 'assistant', content: [...(text ? [{ type: 'text', text }] : []), { type: 'tool-call', id: `call_${id}`, name, input, providerExecuted: false }] },
  { role: 'tool', content: [{ type: 'tool-result', id: `call_${id}`, name, result: { type: 'content', value: [{ type: 'text', text: 'out' }] } }] },
]
const DESCRIPTION_REMINDER = "<system-reminder>Next time you call 'shell', always include the required 'description' parameter (a brief 3-8 word imperative summary like 'Build app' or 'Verify TUI layout').</system-reminder>"
const PROGRESS_REMINDER = "<system-reminder>You have run several tool steps with no visible status text; before your next milestone tool call, write one brief sentence (10-20 words) in the user's language summarizing progress.</system-reminder>"

test('P0-1: the description reminder follows the call’s original input, not what tool.execute.before sees', async () => {
  const { fire, runtime } = await setup()
  runtime('ses_a', { root: 'ses_a', cwd: '/work' })
  let n = 0
  // One step: the context hook sees the history, then a tool runs (its input already without the description).
  const step = async (messages, tool = 'shell') => {
    await fire('session.context', { sessionID: 'ses_a', agent: 'build', model: MODEL, system: [], messages, options: {}, tools: shellTools() })
    const event = { id: `call_x${++n}`, sessionID: 'ses_a', messageID: 'msg_now', tool, input: { command: 'echo' }, status: 'completed', result: { content: [{ type: 'text', text: 'out' }] } }
    await fire('tool.execute.before', event)
    await fire('tool.execute.after', event)
    return event.result.content.map((part) => part.text)
  }
  const history = [user()]
  assert.deepEqual(await step(history), ['out'], 'first step: nothing to tell yet')
  history.push(...call('msg_1', 'shell', { description: 'Print marker', command: 'echo one' }))
  assert.deepEqual(await step(history), ['out'], 'the model passed a description: no reminder, though execute.before never saw it')
  history.push(...call('msg_2', 'shell', { command: 'echo two' }))
  assert.deepEqual(await step(history, 'read'), ['out', DESCRIPTION_REMINDER], 'it did not: the next tool result carries the reminder')
  history.push(...call('msg_3', 'read', { path: 'a' }))
  assert.deepEqual(await step(history), ['out'], 'once per offending message')
  history.push(...call('msg_4', 'shell', { description: '  ', command: 'echo four' }), { id: 'msg_5', role: 'assistant', content: [{ type: 'text', text: 'Done.' }] }, user('msg_u2'))
  assert.deepEqual(await step(history), ['out', DESCRIPTION_REMINDER], 'a blank description counts as none, and the reminder waits across the turn’s end')
  history.push(...call('msg_6', 'shell', { description: 'Print six', command: 'echo six' }))
  assert.deepEqual(await step(history), ['out'])
})

test('P0-1: a failed tool keeps the reminder for the next result; claude-agent gets none', async () => {
  const { fire, runtime } = await setup()
  runtime('ses_b', { root: 'ses_b', cwd: '/work' })
  const history = [user(), ...call('msg_1', 'shell', { command: 'echo one' })]
  await fire('session.context', { sessionID: 'ses_b', agent: 'build', model: MODEL, system: [], messages: history, options: {}, tools: shellTools() })
  await fire('tool.execute.after', { id: 'c1', sessionID: 'ses_b', tool: 'read', input: {}, status: 'error', error: {} })
  const ok = await fire('tool.execute.after', { id: 'c2', sessionID: 'ses_b', tool: 'read', input: {}, status: 'completed', result: { content: [] } })
  assert.deepEqual(ok.result.content.map((part) => part.text), [DESCRIPTION_REMINDER])

  runtime('ses_c', { root: 'ses_c', cwd: '/work' })
  await fire('session.context', { sessionID: 'ses_c', agent: 'build', model: { id: 'sonnet', providerID: 'claude-agent' }, system: [], messages: history, options: {}, tools: shellTools() })
  const claude = await fire('tool.execute.after', { id: 'c3', sessionID: 'ses_c', tool: 'shell', input: {}, status: 'completed', result: { content: [] } })
  assert.deepEqual(claude.result.content, [], 'no description is asked of claude-agent')
})

test('P1-2: generate and compaction requests get the step’s system prompt and tools, byte for byte', async () => {
  const { fire, runtime, state } = await setup()
  runtime('ses_g', {
    root: 'ses_g', cwd: '/work', systemPrompt: 'Custom prompt for {{model}}.', instructions: 'SESSION NOTE.', stablePrefix: 'tools',
    tools: { disabled: ['webfetch'], disabledServers: [] }, modelParams: { 'fake/fake-model': { temperature: 0.3, maxTokens: 999 } },
  })
  const request = () => ({ sessionID: 'ses_g', agent: 'build', model: MODEL, system: [{ type: 'text', text: 'OpenCode default.' }], messages: [user()], options: {}, tools: shellTools() })
  const primary = await fire('session.context', request())
  assert.deepEqual(Object.keys(primary.tools), ['read', 'shell'], 'the turned-off tool is gone')
  assert.ok(primary.tools.shell.input.properties.description)
  assert.deepEqual(primary.system.map((part) => part.text), ['Custom prompt for fake-model.', 'SESSION NOTE.'])
  assert.equal(primary.options.temperature, 0.3)
  const preview = fs.readFileSync(path.join(state, 'runtime', 'prompts', 'ses_g.json'), 'utf8')

  const side = await fire('session.generate', request())
  assert.equal(JSON.stringify(side.system), JSON.stringify(primary.system))
  assert.equal(JSON.stringify(side.tools), JSON.stringify(primary.tools))
  assert.deepEqual(side.options, {}, 'the per-model parameters stay the step’s')

  const compaction = await fire('session.compaction', request())
  assert.equal(JSON.stringify(compaction.system), JSON.stringify(primary.system))
  assert.equal(JSON.stringify(compaction.tools), JSON.stringify(primary.tools))
  assert.equal(fs.readFileSync(path.join(state, 'runtime', 'prompts', 'ses_g.json'), 'utf8'), preview, 'only a step records the prompt preview')

  // /compact <instructions>: appended after the shared prefix.
  runtime('ses_g', { root: 'ses_g', cwd: '/work', systemPrompt: 'Custom prompt for {{model}}.', instructions: 'SESSION NOTE.', tools: { disabled: ['webfetch'], disabledServers: [] }, compactInstructions: 'Keep the file list.' })
  const guided = await fire('session.compaction', request())
  assert.deepEqual(guided.system.map((part) => part.text), ['Custom prompt for fake-model.', 'SESSION NOTE.', 'Additional compaction instructions from the user:\nKeep the file list.'])
  assert.doesNotMatch(pluginSourceV2(), /sideQuestion/, 'the unreachable side-question branch is gone')
})

test('P1-2: a side question or a compaction leaves the step’s reminder state alone', async () => {
  const { fire, runtime } = await setup({ appTools: APP })
  runtime('ses_s', { root: 'ses_s', cwd: '/work', appTools: { session: 'app' } })
  const silent = (count) => Array.from({ length: count }, (_, i) => call(`msg_s${i}`, 'read', { path: 'a' })).flat()
  const event = (messages) => ({ sessionID: 'ses_s', agent: 'build', model: MODEL, system: [], messages, options: {}, tools: shellTools() })
  await fire('session.generate', event([user(), ...silent(8), ...call('msg_n', 'shell', { command: 'echo' })]))
  await fire('session.compaction', event([user(), ...silent(8), ...call('msg_n', 'shell', { command: 'echo' })]))
  const after = await fire('tool.execute.after', { id: 'c1', sessionID: 'ses_s', tool: 'read', input: {}, status: 'completed', result: { content: [] } })
  assert.deepEqual(after.result.content, [])
})

test('P1-3: a sub-agent’s prompt waits briefly for its own runtime file, then falls back to its root’s', async () => {
  const sessions = { ses_child: { id: 'ses_child', parentID: 'ses_root', metadata: { codeDesktop: { root: 'ses_root' } } }, ses_late: { id: 'ses_late', parentID: 'ses_root', metadata: { codeDesktop: { root: 'ses_root' } } } }
  const { fire, runtime, state } = await setup({ sessions })
  runtime('ses_root', { root: 'ses_root', cwd: '/work' })
  // The bridge writes the child's file ~200 ms after session.created (rules PATCHed first).
  setTimeout(() => runtime('ses_child', { root: 'ses_root', cwd: '/work', tools: { disabled: ['webfetch'], disabledServers: [] } }), 200)
  let started = Date.now()
  await fire('session.prompt', { sessionID: 'ses_child' })
  const waited = Date.now() - started
  assert.ok(waited >= 150 && waited < 1200, `returned when the file arrived (${waited} ms)`)
  assert.equal(fs.readFileSync(path.join(state, 'runtime', 'sandbox', 'ses_child.root'), 'utf8'), 'ses_root')
  const first = await fire('session.context', { sessionID: 'ses_child', agent: 'general', model: MODEL, system: [], messages: [user()], options: {}, tools: shellTools() })
  assert.deepEqual(Object.keys(first.tools), ['read', 'shell'], 'the first step already runs on the child’s own file')

  started = Date.now()
  await fire('session.prompt', { sessionID: 'ses_late' })
  const gaveUp = Date.now() - started
  assert.ok(gaveUp >= 1400 && gaveUp < 4000, `no file: about 1.5 s, not the root session's 10 s (${gaveUp} ms)`)
  const inherited = await fire('session.context', { sessionID: 'ses_late', agent: 'general', model: MODEL, system: [], messages: [user()], options: {}, tools: shellTools() })
  assert.ok(inherited.tools.webfetch, 'then the root’s configuration')
})

test('P2-7: the progress reminder works again after a compaction, and is dropped when the step wrote text', async () => {
  const stored = {}
  const { fire, runtime } = await setup({ appTools: APP, stored })
  runtime('ses_n', { root: 'ses_n', cwd: '/work', appTools: { session: 'app' } })
  const silent = (count) => Array.from({ length: count }, (_, i) => call(`msg_s${i}`, 'read', { path: 'a' })).flat()
  let n = 0
  const step = async (messages, content = [{ type: 'tool', id: 'x', name: 'read' }]) => {
    const messageID = `msg_now${++n}`
    stored.ses_n = [{ id: 'msg_u', type: 'user' }, { id: messageID, type: 'assistant', content }]
    await fire('session.context', { sessionID: 'ses_n', agent: 'build', model: MODEL, system: [], messages, options: {}, tools: { code_desktop_update_plan: { description: '', input: {} } } })
    const event = await fire('tool.execute.after', { id: `c${n}`, sessionID: 'ses_n', messageID, tool: 'read', input: {}, status: 'completed', result: { content: [{ type: 'text', text: 'out' }] } })
    return event.result.content.map((part) => part.text)
  }
  assert.deepEqual(await step([user(), ...silent(150)]), ['out', PROGRESS_REMINDER], '301 messages')
  assert.deepEqual(await step([user(), ...silent(152)]), ['out'], 'not again four messages later')
  assert.deepEqual(await step([user(), ...silent(6)]), ['out', PROGRESS_REMINDER], 'compacted to 13 messages: the old count is forgotten')
  assert.deepEqual(await step([user(), ...silent(7)]), ['out'])
  assert.deepEqual(await step([user(), ...silent(12)], [{ type: 'text', text: 'Reading the next file.' }, { type: 'tool', id: 'x', name: 'read' }]), ['out'], 'the step itself wrote visible text')
  assert.deepEqual(await step([user(), ...silent(13)], [{ type: 'text', text: '  ' }, { type: 'tool', id: 'x', name: 'read' }]), ['out', PROGRESS_REMINDER], 'blank text is not')
})

test('P2-16: autoCompactThreshold comes from the session’s runtime file, never from event.model', async () => {
  const { fire, runtime, state } = await setup()
  const breakdown = async (id, model = MODEL) => {
    await fire('session.context', { sessionID: id, agent: 'build', model, system: [{ type: 'text', text: 'System prompt.' }], messages: [user()], options: {}, tools: shellTools() })
    return JSON.parse(fs.readFileSync(path.join(state, 'runtime', 'prompts', `${id}.json`), 'utf8')).contextBreakdown
  }
  runtime('ses_t', { root: 'ses_t', cwd: '/work', autoCompactThreshold: 340124 })
  const withThreshold = await breakdown('ses_t')
  assert.equal(withThreshold.autoCompactThreshold, 340124)
  assert.equal(withThreshold.autocompactSource, 'core')
  runtime('ses_o', { root: 'ses_o', cwd: '/work' })
  const without = await breakdown('ses_o', { ...MODEL, limit: { context: 200000, output: 8000 } })
  assert.equal('autoCompactThreshold' in without, false, 'not written by the bridge: not sent, whatever the model says')
  assert.equal('autocompactSource' in without, false)
  for (const bad of [0, -5, '340124', null]) {
    runtime('ses_o', { root: 'ses_o', cwd: '/work', autoCompactThreshold: bad })
    assert.equal('autoCompactThreshold' in await breakdown('ses_o'), false, `ignored: ${JSON.stringify(bad)}`)
  }
})

test('P1-2: a side question the model answers without text is an error to retry, not a blank answer', async () => {
  const notes = []
  const bridge = (text) => ({
    sideQuestions: new Map(), notify: (method, params) => notes.push({ method, params }),
    v2Api: async () => ({ post: async () => ({ text }) }),
  })
  const args = { id: 'thr', source: { sessionID: 'ses_q', projector: { ordered: () => [1, 2] } }, model: { modelID: 'fake-model' }, promptText: 'What now?', requestId: 'req', instructions: 'Side.' }
  const answered = await BRIDGE_V2.sideQuestionV2.call(bridge('Two things.'), args)
  assert.deepEqual({ text: answered.text, finish: answered.finish }, { text: 'Two things.', finish: 'stop' })
  assert.equal(notes.length, 1)
  for (const empty of ['', '  \n', undefined]) {
    const host = bridge(empty)
    await assert.rejects(BRIDGE_V2.sideQuestionV2.call(host, args), /returned no text/)
    assert.equal(host.sideQuestions.size, 0)
  }
  assert.equal(notes.length, 1, 'no delta for an empty answer')
})
