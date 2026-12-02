// OpenCode 2.x bridge, prompt budget: the per-session switches that make a model request smaller.
//   codeDesktop.skillCatalog = "compact"   the system prompt lists each skill by id with the first sentence of its
//                                          description (v2/plugin.js compactSkillCatalog), the same bytes every step
//   codeDesktop.tools.disabled             a tool v2 checks under another action than its own name (every browser_*
//                                          tool asks `browser`) leaves the request too: the plugin drops it from the
//                                          step's tool list, which the ruleset alone can't (v2/plugin.js dropDisabledTools)
//   codeDesktop.stablePrefix = "tools"     only the second half of the next entry: the step's tools keep the order the
//                                          session first saw them in; the system prompt and the messages are exactly a
//                                          session's without the hint
//   codeDesktop.stablePrefix = true        what only this session has (the date, the environment block with its
//                                          folder, the paragraphs of the bridge's instructions that name a path)
//                                          leaves the system prompt and opens the first user message in a
//                                          <system-reminder>: every session's system prompt and tool definitions are
//                                          then the same bytes, whatever order the provider lays them out in. The
//                                          step's tools keep the order the session first saw them in (new ones last),
//                                          kept in <state>/runtime/tools/<session>.json: a tool that appears mid-session
//                                          (load_tools, a server connecting late) no longer moves the ones before it
//   the browser skill                      a session whose selection turns off the whole browser tool group isn't
//                                          listed OpenCode's own browser skill either (a `skill browser deny` rule)
// All travel in the session's runtime file, written only when set: a session without them is as it was. OpenCode 2.x
// reports the last two as capabilities (skillCatalog, stablePrefix); 1.x and MiMo don't.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { pathToFileURL } from 'node:url'
import { FLAVORS, withApi } from '../packages/opencode-bridge/src/flavor.js'
import * as bridgeModule from '../packages/opencode-bridge/src/index.js'
import * as pluginModule from '../packages/opencode-bridge/src/v2/plugin.js'
import * as rulesModule from '../packages/opencode-bridge/src/v2/rules.js'
import { createV2Fake, noClaude } from './fixtures/v2-fake.mjs'

const { Bridge, capabilitiesFor } = bridgeModule
const { PLUGIN_ID, pluginSourceV2 } = pluginModule
const promptBudgetCapabilities = (...args) => bridgeModule.promptBudgetCapabilities(...args)
// Not there before this change: called through these so each test fails on its own assertion, not at import.
const shortSkillDescription = (...args) => pluginModule.shortSkillDescription(...args)
const compactSkillCatalog = (...args) => pluginModule.compactSkillCatalog(...args)
const dropDisabledTools = (...args) => pluginModule.dropDisabledTools(...args)
const splitSessionText = (...args) => pluginModule.splitSessionText(...args)
const stableToolOrder = (...args) => pluginModule.stableToolOrder(...args)
const browserGroupOffV2 = (...args) => rulesModule.browserGroupOffV2(...args)

const made = []
const tmp = () => { const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ocb-v2-budget-'))); made.push(dir); return dir }
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }) })
const OC2 = withApi(FLAVORS.opencode, 'v2')

// ---------------------------------------------------------------- the catalog, as OpenCode 2.x renders it (core/src/skill/instructions.ts)
const LEAD = [
  'Skills provide specialized instructions and workflows for specific tasks.',
  'Use the skill tool to load a skill when a task matches its description.',
  'The user may also invoke a skill directly. When that happens, its instructions appear in the conversation as a <skill_content> block, the same shape the skill tool returns. A skill that is already present this way does not need to be invoked again.',
]
const catalog = (skills) => [...LEAD, '<available_skills>', ...skills.flatMap((skill) => ['  <skill>', `    <id>${skill.id}</id>`, `    <name>${skill.name}</name>`, `    <description>${skill.description}</description>`, '  </skill>']), '</available_skills>'].join('\n')
const LONG = 'Read this skill before the first step that uses the built-in browser, the browser pane inside the desktop app (also called the in-app browser, the browser pane, or "your own browser"), whose tools are named in several ways. It covers sign-ins and tabs.'
const SKILLS = [
  { id: 'agents-sdk', name: 'agents-sdk', description: 'Build AI agents on Cloudflare Workers using the Agents SDK. Load when creating stateful agents, durable workflows, or MCP servers. Biases towards retrieval from the docs.' },
  { id: 'browser', name: 'Browser', description: 'Use the in-app browser: open and read pages, click and fill forms. Load it before your first browser tool call.' },
  { id: 'built-in-browser', name: 'built-in-browser', description: LONG },
  { id: 'docx', name: 'docx', description: 'Use this skill whenever the user wants to create, read, edit, or manipulate Word documents (.docx) or Word templates (.dotx). Triggers include: any mention of Word.' },
  { id: 'huashu-design', name: 'huashu-design', description: '花叔Design——用HTML做高保真原型、幻灯片、动画、可视化与专家评审，需求模糊时给设计方向。触发词：做原型、PPT、幻灯片。' },
  { id: 'two-lines', name: 'two-lines', description: 'A title line without a full stop\nSecond line with more detail. And more.' },
]

test('shortSkillDescription: the first sentence, at most about 160 characters, an ellipsis when cut', () => {
  assert.equal(shortSkillDescription(SKILLS[0].description), 'Build AI agents on Cloudflare Workers using the Agents SDK.')
  assert.equal(shortSkillDescription(SKILLS[3].description), 'Use this skill whenever the user wants to create, read, edit, or manipulate Word documents (.docx) or Word templates (.dotx).', 'a dot inside a word ends nothing')
  assert.equal(shortSkillDescription(SKILLS[4].description), '花叔Design——用HTML做高保真原型、幻灯片、动画、可视化与专家评审，需求模糊时给设计方向。', 'a CJK full stop ends the sentence')
  assert.equal(shortSkillDescription(SKILLS[5].description), 'A title line without a full stop', 'the first line, when it ends before a sentence does')
  assert.equal(shortSkillDescription('Charts (e.g. bar or pie) and tables, i.e. data views. More after.'), 'Charts (e.g. bar or pie) and tables, i.e. data views.', 'an abbreviation ends nothing')
  assert.equal(shortSkillDescription('Is it a deck? Then use this.'), 'Is it a deck?')
  assert.equal(shortSkillDescription('  Short one  '), 'Short one')
  assert.equal(shortSkillDescription(''), '')
  assert.equal(shortSkillDescription(undefined), '')
  // Cut at a word, never past the limit, marked with an ellipsis.
  const cut = shortSkillDescription(LONG)
  assert.ok(cut.length <= 160, `${cut.length} characters`)
  assert.ok(cut.length > 120, 'most of the room is used')
  assert.ok(cut.endsWith('…'))
  assert.ok(LONG.startsWith(cut.slice(0, -1)), 'a prefix of the description')
  assert.match(LONG.slice(cut.length - 1), /^[\s,]/, 'cut between words')
  // Text without spaces is cut by character; a surrogate pair is never split.
  const cjk = '字'.repeat(400)
  assert.equal(shortSkillDescription(cjk), `${'字'.repeat(159)}…`)
  const emoji = shortSkillDescription('\u{1F600}'.repeat(200))
  assert.ok(emoji.length <= 160)
  assert.doesNotMatch(emoji, /[\ud800-\udbff](?![\udc00-\udfff])/, 'no lone surrogate')
  assert.equal(shortSkillDescription('One two three four five.', 12), 'One two…')
  assert.equal(shortSkillDescription(LONG), shortSkillDescription(LONG), 'the same text every time')
})

test('compactSkillCatalog: every skill stays, by id (and name when it differs), with its short description; the rest of the text is untouched', () => {
  const full = catalog(SKILLS)
  const text = `<mcp_instructions>\n  <server name="x">\n    Hi.\n  </server>\n</mcp_instructions>\n\n${full}\n\nToday's date: Mon Nov 23 2026`
  const compact = compactSkillCatalog(text)
  assert.ok(compact.length < text.length)
  assert.ok(compact.startsWith('<mcp_instructions>\n  <server name="x">\n    Hi.\n  </server>\n</mcp_instructions>\n\n' + LEAD.join('\n') + '\n'), 'what comes before the list stays')
  assert.ok(compact.endsWith('</available_skills>\n\nToday\'s date: Mon Nov 23 2026'), 'what comes after it stays')
  const block = compact.slice(compact.indexOf('<available_skills>'), compact.indexOf('</available_skills>'))
  assert.deepEqual(block.split('\n').slice(1).filter(Boolean), [
    '  <skill id="agents-sdk">Build AI agents on Cloudflare Workers using the Agents SDK.</skill>',
    '  <skill id="browser" name="Browser">Use the in-app browser: open and read pages, click and fill forms.</skill>',
    `  <skill id="built-in-browser">${shortSkillDescription(LONG)}</skill>`,
    '  <skill id="docx">Use this skill whenever the user wants to create, read, edit, or manipulate Word documents (.docx) or Word templates (.dotx).</skill>',
    '  <skill id="huashu-design">花叔Design——用HTML做高保真原型、幻灯片、动画、可视化与专家评审，需求模糊时给设计方向。</skill>',
    '  <skill id="two-lines">A title line without a full stop</skill>',
  ])
  // The model is told the descriptions are shortened, once, before the list.
  const note = compact.slice(compact.indexOf(LEAD[2]) + LEAD[2].length, compact.indexOf('<available_skills>')).trim()
  assert.match(note, /shortened/)
  assert.equal(note.split('\n').length, 1)
  // The same bytes every time, and nothing more to shorten in its own output.
  assert.equal(compactSkillCatalog(text), compact)
  assert.equal(compactSkillCatalog(compact), compact)
  // Nothing to do, or a list that isn't OpenCode's shape: left exactly as it is.
  for (const other of ['', 'No list here.', [...LEAD, 'No skills are currently available.'].join('\n'), '<available_skills>\n  <skill>odd</skill>\n</available_skills>', '<available_skills>\n</available_skills>', full.replace('    <name>docx</name>\n', '')]) {
    assert.equal(compactSkillCatalog(other), other)
  }
  assert.equal(compactSkillCatalog(undefined), undefined)
  // An id or a name with a quote stays one attribute.
  assert.match(compactSkillCatalog(catalog([{ id: 'a', name: 'The "A" skill', description: 'Does A.' }])), / {2}<skill id="a" name="The &quot;A&quot; skill">Does A\.<\/skill>/)
})

test('dropDisabledTools: the named tools leave the list, the others keep their order', () => {
  const tools = { browser_back: { d: 1 }, browser_cpu_start: { d: 2 }, edit: { d: 3 }, opencode_worktree_remove: { d: 4 }, read: { d: 5 } }
  const kept = { ...tools }
  dropDisabledTools(kept, { disabled: ['browser_cpu_start', 'opencode_worktree_remove', 'not_there'], disabledServers: ['browser'] })
  assert.deepEqual(Object.keys(kept), ['browser_back', 'edit', 'read'], 'by exact name only: a server is the ruleset\'s to turn off')
  assert.equal(kept.edit, tools.edit)
  for (const selection of [null, undefined, {}, { disabled: 'browser_back' }, { disabled: [] }, 'browser_back']) {
    const same = { ...tools }
    dropDisabledTools(same, selection)
    assert.deepEqual(Object.keys(same), Object.keys(tools))
  }
  assert.doesNotThrow(() => dropDisabledTools(null, { disabled: ['x'] }))
})

// ---------------------------------------------------------------- the generated plugin
async function loadPlugin(state) {
  const dir = path.join(state, 'opencode-plugin', PLUGIN_ID)
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `index-${Math.random().toString(36).slice(2)}.js`)
  fs.writeFileSync(file, pluginSourceV2())
  return (await import(pathToFileURL(file).href)).default
}
function fakeCtx(state, { sessions = {} } = {}) {
  const hooks = {}
  const registration = { dispose: async () => {} }
  const domain = (name) => ({ hook: async (hook, callback) => { (hooks[`${name}.${hook}`] ??= []).push(callback); return registration } })
  return {
    hooks,
    ctx: {
      options: { state, wrapper: path.join(state, 'runtime', 'shell-v2', 'zsh') },
      location: { directory: '/work', project: {} },
      session: { ...domain('session'), get: async ({ sessionID }) => { if (!sessions[sessionID]) throw new Error('not found'); return sessions[sessionID] } },
      tool: domain('tool'), permission: domain('permission'), shell: domain('shell'),
      mcp: { transform: async () => registration },
    },
  }
}
const writeRuntime = (state, id, value) => { fs.mkdirSync(path.join(state, 'runtime', 'sessions'), { recursive: true }); fs.writeFileSync(path.join(state, 'runtime', 'sessions', `${id}.json`), JSON.stringify(value)) }
const fire = async (hooks, name, event) => { for (const callback of hooks[name] ?? []) await callback(event); return event }
const instructionPart = (sources) => ({ type: 'text', text: sources.map((source) => source.text).join('\n\n'), metadata: { experimental: { instructions: sources } } })
const SOURCES = () => [{ key: 'core/mcp-guidance', text: '<mcp_instructions>\n</mcp_instructions>' }, { key: 'core/skill-guidance', text: catalog(SKILLS) }, { key: 'core/environment', text: 'ENV' }]
const contextEvent = (sessionID, extra = {}) => ({
  sessionID, agent: 'build', model: { id: 'm', providerID: 'p' }, system: [{ type: 'text', text: 'OPENCODE PROMPT' }, instructionPart(SOURCES())], messages: [], options: {},
  tools: { browser_back: { description: 'b' }, browser_cpu_start: { description: 'c' }, read: { description: 'r' }, shell: { description: 's' } }, ...extra,
})
const promptFile = (state, id) => JSON.parse(fs.readFileSync(path.join(state, 'runtime', 'prompts', `${id}.json`), 'utf8'))

test('plugin context: skillCatalog "compact" shortens the session\'s catalog, the same bytes each step; any other session is untouched', async () => {
  const state = tmp()
  const plugin = await loadPlugin(state)
  const { ctx, hooks } = fakeCtx(state)
  await plugin.setup(ctx)
  const full = SOURCES().map((source) => source.text).join('\n\n')
  writeRuntime(state, 'ses_compact', { root: 'ses_compact', cwd: '/work', systemPrompt: null, instructions: 'Cowork rules.', skillCatalog: 'compact' })
  const first = await fire(hooks, 'session.context', contextEvent('ses_compact'))
  assert.deepEqual(first.system.map((part) => part.text), ['OPENCODE PROMPT', compactSkillCatalog(full), 'Cowork rules.'])
  assert.ok(first.system[1].text.includes('  <skill id="browser" name="Browser">'))
  assert.ok(!first.system[1].text.includes('Load when creating stateful agents'), 'the rest of a description is gone')
  assert.ok(first.system[1].text.startsWith('<mcp_instructions>\n</mcp_instructions>\n\n') && first.system[1].text.endsWith('\n\nENV'), 'the other sources stay')
  const second = await fire(hooks, 'session.context', contextEvent('ses_compact'))
  assert.equal(JSON.stringify(second.system), JSON.stringify(first.system), 'the same bytes on the next step (a prompt cache keeps its prefix)')
  // The preview records OpenCode's own prompt and what was sent.
  assert.deepEqual(promptFile(state, 'ses_compact').default, ['OPENCODE PROMPT', full])
  assert.deepEqual(promptFile(state, 'ses_compact').final, first.system.map((part) => part.text))

  // No hint, another value, no runtime file: the system parts are the very objects OpenCode made.
  writeRuntime(state, 'ses_plain', { root: 'ses_plain', cwd: '/work', systemPrompt: null, instructions: null })
  writeRuntime(state, 'ses_other', { root: 'ses_other', cwd: '/work', systemPrompt: null, instructions: null, skillCatalog: 'full' })
  for (const id of ['ses_plain', 'ses_other']) {
    const given = contextEvent(id)
    const parts = [...given.system]
    const tools = { ...given.tools }
    const event = await fire(hooks, 'session.context', given)
    assert.equal(event.system.length, 2)
    assert.ok(event.system.every((part, index) => part === parts[index]), `${id}: untouched`)
    assert.equal(event.system[1].text, full)
    assert.deepEqual(event.tools, tools)
  }
})

test('plugin context: a custom system prompt keeps the compact catalog; claude-agent\'s instructions are shortened too', async () => {
  const state = tmp()
  const plugin = await loadPlugin(state)
  const { ctx, hooks } = fakeCtx(state)
  await plugin.setup(ctx)
  writeRuntime(state, 'ses_custom', { root: 'ses_custom', cwd: '/work', systemPrompt: 'Be brief.', instructions: null, skillCatalog: 'compact' })
  const event = await fire(hooks, 'session.context', contextEvent('ses_custom'))
  assert.deepEqual(event.system.map((part) => part.text), ['Be brief.', ['<mcp_instructions>\n</mcp_instructions>', compactSkillCatalog(catalog(SKILLS))].join('\n\n')])

  writeRuntime(state, 'ses_claude', { root: 'ses_claude', cwd: '/work', systemPrompt: null, instructions: 'Rules.', skillCatalog: 'compact' })
  const text = `MCP\n\n${catalog(SKILLS)}`
  const claude = await fire(hooks, 'session.context', contextEvent('ses_claude', { model: { id: 'sonnet', providerID: 'claude-agent' }, options: { claudeCodeAgent: '', claudeCodeInstructions: text } }))
  assert.equal(claude.options.claudeCodeInstructions, `${compactSkillCatalog(text)}\n\nRules.`)
})

test('plugin context: a turned-off tool the ruleset can\'t remove leaves the step\'s tool list; a sub-agent follows its root', async () => {
  const state = tmp()
  const plugin = await loadPlugin(state)
  const { ctx, hooks } = fakeCtx(state, { sessions: { ses_child: { id: 'ses_child', parentID: 'ses_off' } } })
  await plugin.setup(ctx)
  writeRuntime(state, 'ses_off', { root: 'ses_off', cwd: '/work', systemPrompt: null, instructions: null, tools: { disabled: ['browser_cpu_start'], disabledServers: ['chrome-devtools'] }, skillCatalog: 'compact' })
  writeRuntime(state, 'ses_on', { root: 'ses_on', cwd: '/work', systemPrompt: null, instructions: null })
  const off = await fire(hooks, 'session.context', contextEvent('ses_off'))
  assert.deepEqual(Object.keys(off.tools), ['browser_back', 'read', 'shell'], 'gone from the request, the rest in order')
  assert.deepEqual(promptFile(state, 'ses_off').tools, ['browser_back', 'read', 'shell'])
  const on = await fire(hooks, 'session.context', contextEvent('ses_on'))
  assert.deepEqual(Object.keys(on.tools), ['browser_back', 'browser_cpu_start', 'read', 'shell'], 'another session keeps it')
  // A sub-agent without a file of its own runs on its root's: the same tools off, the same catalog.
  const child = await fire(hooks, 'session.context', contextEvent('ses_child', { agent: 'general' }))
  assert.deepEqual(Object.keys(child.tools), ['browser_back', 'read', 'shell'])
  assert.ok(child.system[1].text.includes('  <skill id="agents-sdk">'))
})

// ---------------------------------------------------------------- the bridge: where the hints live
function fakeChild() {
  const child = new EventEmitter()
  child.stdin = new PassThrough()
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  child.pid = 4321
  child.exitCode = null
  child.kill = (signal) => { setImmediate(() => { if (child.exitCode === null) { child.exitCode = -1; child.emit('exit', null, signal) } }); return true }
  child.stdin.on('finish', () => setImmediate(() => { if (child.exitCode === null) { child.exitCode = 0; child.emit('exit', 0, null) } }))
  setImmediate(() => child.stdout.write(JSON.stringify({ url: 'http://127.0.0.1:4096' }) + '\n'))
  return child
}
const until = async (condition, what = 'condition', ms = 3000) => {
  const end = Date.now() + ms
  while (!condition()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 2))
  }
}
async function v2Bridge() {
  const fake = createV2Fake({ cwd: '/home' })
  fake.state.models = [{ id: 'claude-x', providerID: 'anthropic', name: 'Claude X', capabilities: { tools: true, input: ['text', 'image'], output: ['text'] }, variants: [{ id: 'high' }], cost: [{ input: 3, output: 15 }], limit: { context: 200000, output: 32000 }, enabled: true }]
  fake.state.providers = [{ id: 'anthropic', name: 'Anthropic', activation: 'enabled', package: 'aisdk:@ai-sdk/anthropic' }]
  fake.state.defaultModel = fake.state.models[0]
  fake.state.agents = [{ id: 'build', name: 'Build', mode: 'primary', permissions: [] }, { id: 'plan', name: 'Plan', mode: 'primary', permissions: [] }]
  const home = tmp()
  const bridge = new Bridge({ flavor: OC2, binary: '/opt/opencode', stateDir: path.join(home, 'state'), env: { HOME: home, XDG_DATA_HOME: path.join(home, 'data'), XDG_CONFIG_HOME: path.join(home, 'xdg'), SHELL: '/bin/zsh', PATH: '/usr/bin:/bin' }, input: new PassThrough(), output: new PassThrough() })
  bridge.v2.fetch = fake.fetch
  bridge.v2.claude = noClaude()
  bridge.v2.spawn = (command, args, options) => { fake.serve(options.env); return fakeChild() }
  bridge.v2.claimMs = 60
  bridge.v2.resyncMs = 1
  bridge.v2.mcpReadyMs = 50
  bridge.v2.mcpSettleMs = 1
  bridge.notify = () => {}
  bridge.log = () => {}
  await bridge.ensureServer()
  await until(() => fake.openStreams > 0, 'the event stream')
  await new Promise((resolve) => setTimeout(resolve, 10))
  return { bridge, fake, home }
}
const runtimeOf = (bridge, id) => JSON.parse(fs.readFileSync(path.join(bridge.config.runtimeDir, 'sessions', `${id}.json`), 'utf8'))
const start = async (bridge, params = {}) => (await bridge.handle('thread/start', { cwd: '/w', model: 'anthropic/claude-x', ...params })).thread.id
const TURN = [{ type: 'text', text: 'hi' }]

test('codeDesktop.skillCatalog: set on thread/start, kept when absent, cleared by any other value, restored on resume, the thread\'s own', async () => {
  const { bridge, fake } = await v2Bridge()
  try {
    const compact = await start(bridge, { codeDesktop: { skillCatalog: 'compact' } })
    const plain = await start(bridge) // the same folder
    assert.equal(runtimeOf(bridge, compact).skillCatalog, 'compact')
    assert.equal(bridge.store.get(compact).skillCatalog, 'compact')
    assert.ok(!('skillCatalog' in runtimeOf(bridge, plain)), 'a session without the hint has no such key')
    assert.ok(!('skillCatalog' in bridge.store.get(plain)))

    // A turn that doesn't name it keeps it; the other thread still has none.
    const { turn } = await bridge.handle('turn/start', { threadId: compact, input: TURN })
    assert.equal(runtimeOf(bridge, compact).skillCatalog, 'compact')
    assert.ok(!('skillCatalog' in runtimeOf(bridge, plain)))
    fake.emit('session.execution.started', { sessionID: compact })
    fake.deliver(compact, turn.id)
    fake.emit('session.execution.succeeded', { sessionID: compact })
    await until(() => !bridge.threads.get(compact).activeTurn, 'the turn to end')

    // Closed and resumed: the stored hint comes back; a resume may also change it.
    bridge.unload(compact)
    await bridge.handle('thread/resume', { threadId: compact })
    assert.equal(runtimeOf(bridge, compact).skillCatalog, 'compact')
    await bridge.handle('thread/resume', { threadId: plain, codeDesktop: { skillCatalog: 'compact' } })
    assert.equal(runtimeOf(bridge, plain).skillCatalog, 'compact')

    // Any other value turns it off again (null, or a word the bridge doesn't know).
    await bridge.handle('codeDesktop/thread/permissions', { threadId: compact, codeDesktop: { skillCatalog: null } })
    assert.ok(!('skillCatalog' in runtimeOf(bridge, compact)))
    assert.ok(!('skillCatalog' in bridge.store.get(compact)))
    await bridge.handle('turn/start', { threadId: plain, input: TURN, codeDesktop: { skillCatalog: 'full' } })
    assert.ok(!('skillCatalog' in runtimeOf(bridge, plain)))
    // And back on with a turn.
    await bridge.handle('codeDesktop/thread/permissions', { threadId: compact, codeDesktop: { skillCatalog: 'compact' } })
    assert.equal(runtimeOf(bridge, compact).skillCatalog, 'compact')
    // The ruleset never changes with it: nothing was PATCHed for it.
    assert.equal(fake.state.requests.filter((request) => request.method === 'PATCH' && request.path === `/api/session/${compact}` && request.body?.permissions).length, 0)
  } finally { await bridge.stop() }
})

test('codeDesktop.tools: the selection is in the runtime file for the plugin, beside its deny rules; none when nothing is off', async () => {
  const { bridge, fake } = await v2Bridge()
  try {
    const from = fake.state.requests.length
    const selection = { disabled: ['browser_cpu_start', 'webfetch'], disabledServers: ['chrome-devtools'] }
    const off = await start(bridge, { codeDesktop: { tools: selection } })
    const on = await start(bridge)
    const [create] = fake.state.requests.slice(from).filter((request) => request.method === 'POST' && request.path === '/api/session')
    // The ruleset still carries the denies (they take out the tools v2 checks by their own name, and whole servers).
    for (const action of ['browser_cpu_start', 'webfetch', 'chrome-devtools_*']) assert.deepEqual(create.body.permissions.filter((rule) => rule.action === action).at(-1), { action, resource: '*', effect: 'deny' })
    assert.deepEqual(runtimeOf(bridge, off).tools, selection)
    assert.ok(!('tools' in runtimeOf(bridge, on)), 'a session with every tool on has no such key')
    // Cleared: the key goes again.
    await bridge.handle('codeDesktop/thread/permissions', { threadId: off, codeDesktop: { tools: null } })
    assert.ok(!('tools' in runtimeOf(bridge, off)))
    await bridge.handle('codeDesktop/thread/permissions', { threadId: on, codeDesktop: { tools: { disabled: ['browser_lighthouse'], disabledServers: [] } } })
    assert.deepEqual(runtimeOf(bridge, on).tools, { disabled: ['browser_lighthouse'], disabledServers: [] })
  } finally { await bridge.stop() }
})

test('a fork keeps its source\'s skill catalog hint, as it keeps its tool selection', async () => {
  const { bridge } = await v2Bridge()
  try {
    const source = await start(bridge, { codeDesktop: { skillCatalog: 'compact', tools: { disabled: ['browser_cpu_start'], disabledServers: [] } } })
    const fork = await bridge.handle('thread/fork', { threadId: source })
    assert.equal(runtimeOf(bridge, fork.thread.id).skillCatalog, 'compact')
    assert.deepEqual(runtimeOf(bridge, fork.thread.id).tools, { disabled: ['browser_cpu_start'], disabledServers: [] })
  } finally { await bridge.stop() }
})

// ---------------------------------------------------------------- stablePrefix
const COWORK_PROMPT = (id) => [
  'You are a task assistant in OpenClaude Desktop Cowork. Help the user with documents and files. No folder is connected to this task yet.',
  `Your outputs folder is /Users/me/Library/Application Support/App/cowork-sessions/${id}/outputs. Save the files you create for the user there.`,
  'Connected folders:\n- /Users/me/Documents/Taxes\n- /Users/me/Desktop',
  'Writing outside the connected folders and the outputs folder is blocked. If you need another folder, ask the user and/or use the request tool; see https://example.com/help for more.',
].join('\n\n')

test('splitSessionText: the paragraphs that name an absolute path are the session\'s own, the others are every session\'s', () => {
  const paragraphs = COWORK_PROMPT('abc').split('\n\n')
  assert.deepEqual(splitSessionText(COWORK_PROMPT('abc')), { fixed: [paragraphs[0], paragraphs[3]].join('\n\n'), own: [paragraphs[1], paragraphs[2]].join('\n\n') })
  assert.deepEqual(splitSessionText('Be brief.\n\nAnswer in French.'), { fixed: 'Be brief.\n\nAnswer in French.', own: '' })
  assert.deepEqual(splitSessionText('Work in ~/Projects/site only.'), { fixed: '', own: 'Work in ~/Projects/site only.' })
  assert.deepEqual(splitSessionText('Keep notes in C:\\Users\\me\\notes.\n\n\n\nBe kind.'), { fixed: 'Be kind.', own: 'Keep notes in C:\\Users\\me\\notes.' })
  // A URL, "and/or", a fraction and a date are no folders.
  assert.deepEqual(splitSessionText('See https://example.com/a/b, and/or 1/2 of 2026/11/23.'), { fixed: 'See https://example.com/a/b, and/or 1/2 of 2026/11/23.', own: '' })
  for (const none of [null, undefined, '', 7]) assert.deepEqual(splitSessionText(none), { fixed: '', own: '' })
})

const DATE = 'Today\'s date: Mon Nov 23 2026'
const ENV = (dir) => `Here is some useful information about the environment you are running in:\n<env>\n  Working directory: ${dir}\n  Platform: darwin\n</env>`
const stableSources = (dir) => [{ key: 'core/mcp-guidance', text: '<mcp_instructions>\n</mcp_instructions>' }, { key: 'core/skill-guidance', text: catalog(SKILLS) }, { key: 'core/date', text: DATE }, { key: 'core/environment', text: ENV(dir) }]
const NOTE = { type: 'text', text: 'When you create a worktree, consider moving the session.' }
const stableEvent = (sessionID, dir, extra = {}) => ({
  sessionID, agent: 'build', model: { id: 'm', providerID: 'p' }, options: {}, tools: { read: { description: 'r' } },
  system: [{ type: 'text', text: 'OPENCODE PROMPT' }, { type: 'text', text: '# Your Model' }, instructionPart(stableSources(dir)), NOTE],
  messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }], ...extra,
})
const reminder = (...texts) => `<system-reminder>\n${texts.join('\n\n')}\n</system-reminder>\n`

test('plugin context: stablePrefix moves the date, the environment and the path paragraphs behind everything shared; two sessions then send the same system prompt', async () => {
  const state = tmp()
  const plugin = await loadPlugin(state)
  const { ctx, hooks } = fakeCtx(state)
  await plugin.setup(ctx)
  const paragraphs = (id) => COWORK_PROMPT(id).split('\n\n')
  writeRuntime(state, 'ses_a', { root: 'ses_a', cwd: '/data/a/host-cwd', systemPrompt: null, instructions: COWORK_PROMPT('a'), stablePrefix: true })
  writeRuntime(state, 'ses_b', { root: 'ses_b', cwd: '/data/b/host-cwd', systemPrompt: null, instructions: COWORK_PROMPT('b'), stablePrefix: true })
  const given = stableEvent('ses_a', '/data/a/host-cwd')
  const original = given.messages[0]
  const a = await fire(hooks, 'session.context', given)
  // The system prompt: OpenCode's parts without the date and environment, then the paragraphs every session has.
  assert.deepEqual(a.system.map((part) => part.text), [
    'OPENCODE PROMPT', '# Your Model', ['<mcp_instructions>\n</mcp_instructions>', catalog(SKILLS)].join('\n\n'), NOTE.text, [paragraphs('a')[0], paragraphs('a')[3]].join('\n\n'),
  ])
  assert.deepEqual(a.system[2].metadata.experimental.instructions.map((source) => source.key), ['core/mcp-guidance', 'core/skill-guidance'], 'the part\'s sources follow its text')
  // The first user message opens with what is this session's alone, in OpenCode's order, then the user's own text.
  assert.equal(a.messages.length, 1)
  assert.equal(a.messages[0].role, 'user')
  assert.deepEqual(a.messages[0].content, [{ type: 'text', text: reminder(DATE, ENV('/data/a/host-cwd'), paragraphs('a')[1], paragraphs('a')[2]) }, { type: 'text', text: 'hi' }])
  assert.deepEqual(original, { role: 'user', content: [{ type: 'text', text: 'hi' }] }, 'OpenCode\'s own message object is not written to')
  // Another session in another folder: the same system prompt byte for byte, only the reminder differs.
  const b = await fire(hooks, 'session.context', stableEvent('ses_b', '/data/b/host-cwd'))
  assert.equal(JSON.stringify(b.system.map((part) => part.text)), JSON.stringify(a.system.map((part) => part.text)))
  assert.notEqual(b.messages[0].content[0].text, a.messages[0].content[0].text)
  // The next step of the same session, with more conversation: the same system prompt and first message.
  const later = { role: 'assistant', content: [{ type: 'text', text: 'Hello.' }] }
  const again = await fire(hooks, 'session.context', stableEvent('ses_a', '/data/a/host-cwd', { messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }, later, { role: 'user', content: [{ type: 'text', text: 'more' }] }] }))
  assert.equal(JSON.stringify(again.system), JSON.stringify(a.system))
  assert.equal(JSON.stringify(again.messages[0]), JSON.stringify(a.messages[0]))
  assert.equal(again.messages[1], later, 'the other messages are the very objects')
  assert.deepEqual(again.messages[2], { role: 'user', content: [{ type: 'text', text: 'more' }] }, 'only the first user message carries it')
  // The preview: the system prompt as sent, and the moved text beside it.
  assert.deepEqual(promptFile(state, 'ses_a').final, a.system.map((part) => part.text))
  assert.equal(promptFile(state, 'ses_a').tail, a.messages[0].content[0].text)

  // With the compact catalog: both apply.
  writeRuntime(state, 'ses_both', { root: 'ses_both', cwd: '/data/c/host-cwd', systemPrompt: null, instructions: null, stablePrefix: true, skillCatalog: 'compact' })
  const both = await fire(hooks, 'session.context', stableEvent('ses_both', '/data/c/host-cwd'))
  assert.deepEqual(both.system.map((part) => part.text), ['OPENCODE PROMPT', '# Your Model', compactSkillCatalog(['<mcp_instructions>\n</mcp_instructions>', catalog(SKILLS)].join('\n\n')), NOTE.text])
  assert.equal(both.messages[0].content[0].text, reminder(DATE, ENV('/data/c/host-cwd')))
})

test('plugin context: stablePrefix keeps every word when it can\'t move it, follows a root, and leaves claude-agent and sessions without the hint alone', async () => {
  const state = tmp()
  const plugin = await loadPlugin(state)
  const { ctx, hooks } = fakeCtx(state, { sessions: { ses_kid: { id: 'ses_kid', parentID: 'ses_s' } } })
  await plugin.setup(ctx)
  const paragraphs = COWORK_PROMPT('s').split('\n\n')
  writeRuntime(state, 'ses_s', { root: 'ses_s', cwd: '/data/s/host-cwd', systemPrompt: null, instructions: COWORK_PROMPT('s'), stablePrefix: true })
  // No user message to open (a history that starts otherwise): the session's text stays in the system prompt, last.
  const none = await fire(hooks, 'session.context', stableEvent('ses_s', '/data/s/host-cwd', { messages: [{ role: 'assistant', content: [{ type: 'text', text: 'summary' }] }] }))
  assert.deepEqual(none.system.map((part) => part.text), [
    'OPENCODE PROMPT', '# Your Model', ['<mcp_instructions>\n</mcp_instructions>', catalog(SKILLS)].join('\n\n'), NOTE.text, [paragraphs[0], paragraphs[3]].join('\n\n'),
    [DATE, ENV('/data/s/host-cwd'), paragraphs[1], paragraphs[2]].join('\n\n'),
  ])
  assert.deepEqual(none.messages, [{ role: 'assistant', content: [{ type: 'text', text: 'summary' }] }])
  // An instruction part someone rewrote (its text is no longer its sources): left as it is; the instructions still split.
  const edited = stableEvent('ses_s', '/data/s/host-cwd')
  edited.system[2] = { ...edited.system[2], text: `${edited.system[2].text}\n\nEDITED` }
  const kept = await fire(hooks, 'session.context', edited)
  assert.equal(kept.system[2].text, edited.system[2].text)
  assert.equal(kept.messages[0].content[0].text, reminder(paragraphs[1], paragraphs[2]))
  // A sub-agent without a file of its own follows its root; it has no instructions of the bridge's.
  const kid = await fire(hooks, 'session.context', stableEvent('ses_kid', '/data/s/host-cwd', { agent: 'general' }))
  assert.deepEqual(kid.system.map((part) => part.text), ['OPENCODE PROMPT', '# Your Model', ['<mcp_instructions>\n</mcp_instructions>', catalog(SKILLS)].join('\n\n'), NOTE.text])
  assert.equal(kid.messages[0].content[0].text, reminder(DATE, ENV('/data/s/host-cwd')))
  // A custom system prompt keeps no date or environment anyway: only the path paragraphs move.
  writeRuntime(state, 'ses_custom', { root: 'ses_custom', cwd: '/w', systemPrompt: 'Be brief.', instructions: COWORK_PROMPT('s'), stablePrefix: true })
  const custom = await fire(hooks, 'session.context', stableEvent('ses_custom', '/w'))
  assert.deepEqual(custom.system.map((part) => part.text), ['Be brief.', ['<mcp_instructions>\n</mcp_instructions>', catalog(SKILLS)].join('\n\n'), [paragraphs[0], paragraphs[3]].join('\n\n')])
  assert.equal(custom.messages[0].content[0].text, reminder(paragraphs[1], paragraphs[2]))
  // claude-agent runs Claude Code's own prompt: nothing moves there.
  writeRuntime(state, 'ses_claude', { root: 'ses_claude', cwd: '/w', systemPrompt: null, instructions: COWORK_PROMPT('s'), stablePrefix: true })
  const claudeGiven = stableEvent('ses_claude', '/w', { model: { id: 'sonnet', providerID: 'claude-agent' }, options: { claudeCodeAgent: '', claudeCodeInstructions: 'MCP' } })
  const claudeMessages = claudeGiven.messages
  const claude = await fire(hooks, 'session.context', claudeGiven)
  assert.equal(claude.options.claudeCodeInstructions, `MCP\n\n${COWORK_PROMPT('s')}`)
  assert.equal(claude.messages, claudeMessages)
  assert.deepEqual(claude.messages, [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }])
  // No hint, or any other value: the system prompt and the messages are as they always were.
  for (const [id, value] of [['ses_off', undefined], ['ses_false', false], ['ses_word', 'yes']]) {
    writeRuntime(state, id, { root: id, cwd: '/w', systemPrompt: null, instructions: COWORK_PROMPT('s'), ...(value === undefined ? {} : { stablePrefix: value }) })
    const given = stableEvent(id, '/w')
    const parts = [...given.system], messages = given.messages, first = given.messages[0]
    const event = await fire(hooks, 'session.context', given)
    assert.equal(event.system.length, 5)
    assert.ok(parts.every((part, index) => event.system[index] === part), `${id}: OpenCode's parts untouched`)
    assert.equal(event.system[4].text, COWORK_PROMPT('s'), `${id}: the instructions whole, last`)
    assert.equal(event.messages, messages)
    assert.equal(event.messages[0], first)
    assert.ok(!('tail' in promptFile(state, id)))
  }
})

test('codeDesktop.stablePrefix: the same life as skillCatalog (set, kept when absent, off for any other value, resumed, forked), the thread\'s own', async () => {
  const { bridge, fake } = await v2Bridge()
  try {
    const stable = await start(bridge, { codeDesktop: { stablePrefix: true } })
    const plain = await start(bridge)
    assert.equal(runtimeOf(bridge, stable).stablePrefix, true)
    assert.equal(bridge.store.get(stable).stablePrefix, true)
    assert.ok(!('stablePrefix' in runtimeOf(bridge, plain)), 'a session without the hint has no such key')
    assert.ok(!('stablePrefix' in bridge.store.get(plain)))
    const { turn } = await bridge.handle('turn/start', { threadId: stable, input: TURN })
    assert.equal(runtimeOf(bridge, stable).stablePrefix, true, 'a turn that doesn\'t name it keeps it')
    fake.emit('session.execution.started', { sessionID: stable })
    fake.deliver(stable, turn.id)
    fake.emit('session.execution.succeeded', { sessionID: stable })
    await until(() => !bridge.threads.get(stable).activeTurn, 'the turn to end')
    const fork = await bridge.handle('thread/fork', { threadId: stable })
    assert.equal(runtimeOf(bridge, fork.thread.id).stablePrefix, true)
    bridge.unload(stable)
    await bridge.handle('thread/resume', { threadId: stable })
    assert.equal(runtimeOf(bridge, stable).stablePrefix, true)
    await bridge.handle('thread/resume', { threadId: plain, codeDesktop: { stablePrefix: true } })
    assert.equal(runtimeOf(bridge, plain).stablePrefix, true)
    for (const other of [false, null, 'true', 1]) {
      await bridge.handle('codeDesktop/thread/permissions', { threadId: stable, codeDesktop: { stablePrefix: true } })
      assert.equal(runtimeOf(bridge, stable).stablePrefix, true)
      await bridge.handle('codeDesktop/thread/permissions', { threadId: stable, codeDesktop: { stablePrefix: other } })
      assert.ok(!('stablePrefix' in runtimeOf(bridge, stable)), `${JSON.stringify(other)} turns it off`)
      assert.ok(!('stablePrefix' in bridge.store.get(stable)))
    }
    await bridge.handle('turn/start', { threadId: plain, input: TURN, codeDesktop: { stablePrefix: false } })
    assert.ok(!('stablePrefix' in runtimeOf(bridge, plain)))
    assert.equal(fake.state.requests.filter((request) => request.method === 'PATCH' && request.path === `/api/session/${stable}` && request.body?.permissions).length, 0, 'no rule changes with it')
  } finally { await bridge.stop() }
})

test('capabilities: OpenCode 2.x reports skillCatalog and stablePrefix in initialize; 1.x and MiMo report neither', async () => {
  assert.deepEqual(promptBudgetCapabilities(OC2), { skillCatalog: true, stablePrefix: true })
  assert.deepEqual(promptBudgetCapabilities(FLAVORS.opencode, 'v2'), { skillCatalog: true, stablePrefix: true })
  for (const flavor of [FLAVORS.opencode, FLAVORS.mimo]) assert.deepEqual(promptBudgetCapabilities(flavor), {}, 'a 1.x agent: nothing')
  assert.deepEqual(promptBudgetCapabilities(OC2, 'v1'), {})
  // The capability set both generations share stays as it was (opencode-bridge-v2-wrapup.test.mjs compares them).
  for (const flavor of [OC2, FLAVORS.opencode, FLAVORS.mimo]) {
    assert.ok(!('skillCatalog' in capabilitiesFor(flavor)))
    assert.ok(!('stablePrefix' in capabilitiesFor(flavor)))
  }
  // As a 2.x bridge's initialize answers them.
  const { bridge } = await v2Bridge()
  try {
    const init = await bridge.handle('initialize', { clientInfo: { name: 't', title: 't', version: '0' }, capabilities: {} })
    assert.equal(init.capabilities.skillCatalog, true)
    assert.equal(init.capabilities.stablePrefix, true)
  } finally { await bridge.stop() }
})

// ---------------------------------------------------------------- stablePrefix: the tools' order
test('stableToolOrder: the order first seen stays, new tools go last, a tool that comes back takes its old place', () => {
  const defs = Object.fromEntries(['alpha', 'beta', 'gamma', 'load', 'zeta'].map((name) => [name, { description: name }]))
  const pick = (...names) => Object.fromEntries(names.map((name) => [name, defs[name]]))
  // Nothing seen yet: OpenCode's own order.
  const first = stableToolOrder(pick('alpha', 'load', 'zeta'), undefined)
  assert.deepEqual(Object.keys(first.tools), ['alpha', 'load', 'zeta'])
  assert.deepEqual(first.order, ['alpha', 'load', 'zeta'])
  assert.equal(first.changed, true)
  assert.equal(first.tools.alpha, defs.alpha, 'the definitions are the very objects')
  // Two new tools OpenCode sorted into the middle: behind the ones already seen, in OpenCode's order among themselves.
  const second = stableToolOrder(pick('alpha', 'beta', 'gamma', 'load', 'zeta'), first.order)
  assert.deepEqual(Object.keys(second.tools), ['alpha', 'load', 'zeta', 'beta', 'gamma'])
  assert.deepEqual(second.order, ['alpha', 'load', 'zeta', 'beta', 'gamma'])
  assert.equal(second.changed, true)
  // The same list again: nothing to save.
  const third = stableToolOrder(pick('alpha', 'beta', 'gamma', 'load', 'zeta'), second.order)
  assert.deepEqual(Object.keys(third.tools), ['alpha', 'load', 'zeta', 'beta', 'gamma'])
  assert.equal(third.changed, false)
  // A tool gone for a step (turned off) keeps its place for when it is back.
  const without = stableToolOrder(pick('alpha', 'beta', 'gamma', 'zeta'), second.order)
  assert.deepEqual(Object.keys(without.tools), ['alpha', 'zeta', 'beta', 'gamma'])
  assert.deepEqual(without.order, second.order)
  assert.equal(without.changed, false)
  assert.deepEqual(Object.keys(stableToolOrder(pick('alpha', 'beta', 'gamma', 'load', 'zeta'), without.order).tools), ['alpha', 'load', 'zeta', 'beta', 'gamma'])
  // A name JavaScript would sort first whatever the insertion order: the list is left as OpenCode made it.
  const numeric = { 10: { description: 'n' }, alpha: defs.alpha, beta: defs.beta }
  const odd = stableToolOrder(numeric, ['beta'])
  assert.equal(odd.tools, numeric)
  assert.equal(odd.changed, false)
  for (const bad of [null, undefined, 'x']) assert.deepEqual(stableToolOrder(bad, ['a']), { tools: bad, order: ['a'], changed: false })
})

const toolsEvent = (sessionID, names, extra = {}) => ({ ...stableEvent(sessionID, '/w'), tools: Object.fromEntries(names.map((name) => [name, { description: name }])), ...extra })
const orderFile = (state, id) => JSON.parse(fs.readFileSync(path.join(state, 'runtime', 'tools', `${id}.json`), 'utf8'))

test('plugin context: a stablePrefix session\'s tools keep their first order across steps and a new agent server; no hint, no change', async () => {
  const state = tmp()
  const plugin = await loadPlugin(state)
  const { ctx, hooks } = fakeCtx(state, { sessions: { ses_kid: { id: 'ses_kid', parentID: 'ses_t' } } })
  await plugin.setup(ctx)
  writeRuntime(state, 'ses_t', { root: 'ses_t', cwd: '/w', systemPrompt: null, instructions: null, stablePrefix: true })
  const first = await fire(hooks, 'session.context', toolsEvent('ses_t', ['alpha', 'code_desktop_load_tools', 'zeta']))
  assert.deepEqual(Object.keys(first.tools), ['alpha', 'code_desktop_load_tools', 'zeta'], 'the first request is in OpenCode\'s order')
  assert.deepEqual(orderFile(state, 'ses_t'), { order: ['alpha', 'code_desktop_load_tools', 'zeta'] })
  // load_tools brought two tools, which OpenCode sorts in by name: they go behind the three already sent.
  const loaded = ['alpha', 'code_desktop_click', 'code_desktop_load_tools', 'code_desktop_navigate', 'zeta']
  const second = await fire(hooks, 'session.context', toolsEvent('ses_t', loaded))
  assert.deepEqual(Object.keys(second.tools), ['alpha', 'code_desktop_load_tools', 'zeta', 'code_desktop_click', 'code_desktop_navigate'])
  assert.deepEqual(promptFile(state, 'ses_t').tools, Object.keys(second.tools), 'the preview lists them as sent')
  // A new agent server (the plugin loaded again on the same state folder): the order is the session's, from its file.
  const again = await loadPlugin(state)
  const fresh = fakeCtx(state, { sessions: { ses_kid: { id: 'ses_kid', parentID: 'ses_t' } } })
  await again.setup(fresh.ctx)
  const third = await fire(fresh.hooks, 'session.context', toolsEvent('ses_t', loaded))
  assert.deepEqual(Object.keys(third.tools), Object.keys(second.tools))
  // A turned-off tool leaves the request and comes back to its place.
  writeRuntime(state, 'ses_t', { root: 'ses_t', cwd: '/w', systemPrompt: null, instructions: null, stablePrefix: true, tools: { disabled: ['zeta'], disabledServers: [] } })
  assert.deepEqual(Object.keys((await fire(fresh.hooks, 'session.context', toolsEvent('ses_t', loaded))).tools), ['alpha', 'code_desktop_load_tools', 'code_desktop_click', 'code_desktop_navigate'])
  writeRuntime(state, 'ses_t', { root: 'ses_t', cwd: '/w', systemPrompt: null, instructions: null, stablePrefix: true })
  assert.deepEqual(Object.keys((await fire(fresh.hooks, 'session.context', toolsEvent('ses_t', loaded))).tools), Object.keys(second.tools))
  // A sub-agent has its own list (its agent's tools are not the root's): OpenCode's order the first time, kept under its id.
  const kid = await fire(fresh.hooks, 'session.context', toolsEvent('ses_kid', ['beta', 'code_desktop_click', 'read'], { agent: 'general' }))
  assert.deepEqual(Object.keys(kid.tools), ['beta', 'code_desktop_click', 'read'])
  assert.deepEqual(orderFile(state, 'ses_kid'), { order: ['beta', 'code_desktop_click', 'read'] })
  assert.deepEqual(orderFile(state, 'ses_t').order, Object.keys(second.tools))

  // Without the hint (and under claude-agent): OpenCode's object, in OpenCode's order, and no file.
  writeRuntime(state, 'ses_plain', { root: 'ses_plain', cwd: '/w', systemPrompt: null, instructions: null })
  writeRuntime(state, 'ses_claude', { root: 'ses_claude', cwd: '/w', systemPrompt: null, instructions: null, stablePrefix: true })
  for (const [id, model] of [['ses_plain', { id: 'm', providerID: 'p' }], ['ses_claude', { id: 'sonnet', providerID: 'claude-agent' }]]) {
    await fire(fresh.hooks, 'session.context', toolsEvent(id, ['alpha', 'zeta'], { model }))
    const given = toolsEvent(id, loaded, { model })
    const tools = given.tools
    const event = await fire(fresh.hooks, 'session.context', given)
    assert.equal(event.tools, tools, `${id}: the same object`)
    assert.deepEqual(Object.keys(event.tools), loaded)
    assert.ok(!fs.existsSync(path.join(state, 'runtime', 'tools', `${id}.json`)))
  }
})

test('a fork starts with its source\'s tool order', async () => {
  const { bridge } = await v2Bridge()
  try {
    const source = await start(bridge, { codeDesktop: { stablePrefix: true } })
    const dir = path.join(bridge.config.runtimeDir, 'tools')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, `${source}.json`), JSON.stringify({ order: ['read', 'shell', 'code_desktop_click'] }))
    const fork = await bridge.handle('thread/fork', { threadId: source })
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, `${fork.thread.id}.json`), 'utf8')), { order: ['read', 'shell', 'code_desktop_click'] })
    // A source without one: none for the fork.
    const plain = await start(bridge)
    const other = await bridge.handle('thread/fork', { threadId: plain })
    assert.ok(!fs.existsSync(path.join(dir, `${other.thread.id}.json`)))
  } finally { await bridge.stop() }
})

// ---------------------------------------------------------------- the browser skill goes with the browser tools
const BROWSER_TOOLS = ['browser_back', 'browser_check', 'browser_click', 'browser_console', 'browser_cpu_analyze', 'browser_cpu_start', 'browser_cpu_stop', 'browser_dialog', 'browser_drag', 'browser_evaluate', 'browser_files_drop', 'browser_files_get', 'browser_files_list', 'browser_files_upload', 'browser_fill', 'browser_fill_form', 'browser_find', 'browser_forward', 'browser_frames', 'browser_heap_compare', 'browser_heap_object', 'browser_heap_query', 'browser_heap_snapshot', 'browser_heap_summary', 'browser_hover', 'browser_lighthouse', 'browser_navigate', 'browser_network_get', 'browser_network_list', 'browser_press', 'browser_preview', 'browser_reload', 'browser_screenshot', 'browser_scroll', 'browser_select', 'browser_snapshot', 'browser_stop', 'browser_tabs_close', 'browser_tabs_focus', 'browser_tabs_list', 'browser_tabs_open', 'browser_trace_analyze', 'browser_trace_start', 'browser_trace_stop', 'browser_wait']

test('browserGroupOffV2: the `browser` action, or every browser tool of the pinned release by name', () => {
  assert.equal(BROWSER_TOOLS.length, 45)
  assert.deepEqual([...rulesModule.BROWSER_TOOLS_V2].sort(), BROWSER_TOOLS, 'the 45 tools OpenCode 2.2.5 sends')
  assert.equal(browserGroupOffV2({ disabled: ['browser'], disabledServers: [] }), true)
  assert.equal(browserGroupOffV2({ disabled: ['webfetch', ...BROWSER_TOOLS], disabledServers: [] }), true)
  assert.equal(browserGroupOffV2({ disabled: BROWSER_TOOLS.slice(1), disabledServers: [] }), false, 'one left on')
  assert.equal(browserGroupOffV2({ disabled: [], disabledServers: ['browser'] }), false, 'a server of that name is not the tool group')
  for (const none of [null, undefined, {}, { disabled: 'browser' }]) assert.equal(browserGroupOffV2(none), false)
})

test('a session with the browser tool group off isn\'t listed OpenCode\'s own browser skill; anything less sure is left alone', async () => {
  const { bridge, fake } = await v2Bridge()
  try {
    const kernel = { id: 'browser', name: 'Browser', description: 'Use the in-app browser.', path: '/builtin/browser.md' }
    fake.state.skills = [kernel, { id: 'pdf', name: 'pdf', description: 'PDFs.', path: '/home/.claude/skills/pdf/SKILL.md' }]
    const created = async (cwd, codeDesktop) => {
      const from = fake.state.requests.length
      const id = await start(bridge, { cwd, ...(codeDesktop ? { codeDesktop } : {}) })
      const [create] = fake.state.requests.slice(from).filter((request) => request.method === 'POST' && request.path === '/api/session')
      return { id, rules: create.body.permissions }
    }
    const skillRule = (rules) => rules.filter((rule) => rule.action === 'skill' && rule.resource === 'browser')
    const DENY = [{ action: 'skill', resource: 'browser', effect: 'deny' }]
    const off = await created('/w1', { tools: { disabled: ['browser'], disabledServers: [] } })
    assert.deepEqual(skillRule(off.rules), DENY)
    assert.ok(off.rules.findIndex((rule) => rule.action === 'skill' && rule.resource === 'browser') > off.rules.findIndex((rule) => rule.action === 'skill' && rule.resource === '*' && rule.effect === 'allow'), 'after the allow it narrows: the last match wins')
    assert.deepEqual(skillRule((await created('/w2', { tools: { disabled: BROWSER_TOOLS, disabledServers: [] } })).rules), DENY, 'every browser tool by name')
    assert.deepEqual(skillRule((await created('/w3')).rules), [], 'no selection: as it was')
    assert.deepEqual(skillRule((await created('/w4', { tools: { disabled: BROWSER_TOOLS.slice(0, 16), disabledServers: ['chrome-devtools'] } })).rules), [], 'some browser tools left: the skill stays')
    // The selection cleared: the rule goes with it (the thread's next ruleset).
    await bridge.handle('codeDesktop/thread/permissions', { threadId: off.id, codeDesktop: { tools: null } })
    const patched = fake.state.requests.filter((request) => request.method === 'PATCH' && request.path === `/api/session/${off.id}` && request.body?.permissions).at(-1)
    assert.deepEqual(skillRule(patched.body.permissions), [])
    // A skill of the user's own under that id (a real file), or none listed: not OpenCode's, so nothing is denied.
    fake.state.skills = [{ id: 'browser', name: 'browser', description: 'My Playwright notes.', path: '/home/.claude/skills/browser/SKILL.md' }]
    assert.deepEqual(skillRule((await created('/w5', { tools: { disabled: ['browser'], disabledServers: [] } })).rules), [])
    fake.state.skills = []
    assert.deepEqual(skillRule((await created('/w6', { tools: { disabled: ['browser'], disabledServers: [] } })).rules), [])
  } finally { await bridge.stop() }
})

// ---------------------------------------------------------------- stablePrefix "tools": the order only
test('plugin context: stablePrefix "tools" orders the tools as true does and leaves the system prompt and the messages as a session without the hint has them', async () => {
  const state = tmp()
  const plugin = await loadPlugin(state)
  const { ctx, hooks } = fakeCtx(state)
  await plugin.setup(ctx)
  const runtime = (id, extra = {}) => writeRuntime(state, id, { root: id, cwd: '/data/x/host-cwd', systemPrompt: null, instructions: COWORK_PROMPT('x'), ...extra })
  runtime('ses_tools', { stablePrefix: 'tools' })
  runtime('ses_true', { stablePrefix: true })
  runtime('ses_none')
  const loaded = ['alpha', 'code_desktop_click', 'code_desktop_load_tools', 'code_desktop_navigate', 'zeta']
  const step = (id, names) => { const given = { ...stableEvent(id, '/data/x/host-cwd'), tools: Object.fromEntries(names.map((name) => [name, { description: name }])) }; return { given, parts: [...given.system], messages: given.messages, first: given.messages[0] } }
  // Step 1 and, with two tools loaded, step 2: the same tool order under "tools" as under true.
  for (const id of ['ses_tools', 'ses_true', 'ses_none']) await fire(hooks, 'session.context', step(id, ['alpha', 'code_desktop_load_tools', 'zeta']).given)
  const tools = step('ses_tools', loaded), full = step('ses_true', loaded), none = step('ses_none', loaded)
  const a = await fire(hooks, 'session.context', tools.given)
  const b = await fire(hooks, 'session.context', full.given)
  const c = await fire(hooks, 'session.context', none.given)
  const appended = ['alpha', 'code_desktop_load_tools', 'zeta', 'code_desktop_click', 'code_desktop_navigate']
  assert.deepEqual(Object.keys(a.tools), appended)
  assert.deepEqual(Object.keys(b.tools), appended)
  assert.deepEqual(Object.keys(c.tools), loaded, 'no hint: OpenCode\'s order')
  assert.deepEqual(orderFile(state, 'ses_tools'), { order: appended })
  assert.deepEqual(orderFile(state, 'ses_tools'), orderFile(state, 'ses_true'))
  // The system prompt and the messages: nothing moved. OpenCode's own parts and message objects, the instructions whole
  // and last, byte for byte what the session without the hint sends.
  assert.ok(tools.parts.every((part, index) => a.system[index] === part), 'OpenCode\'s parts untouched')
  assert.equal(a.system.length, 5)
  assert.equal(a.system[4].text, COWORK_PROMPT('x'))
  assert.equal(a.messages, tools.messages)
  assert.equal(a.messages[0], tools.first)
  assert.equal(JSON.stringify(a.system), JSON.stringify(c.system))
  assert.equal(JSON.stringify(a.messages), JSON.stringify(c.messages))
  assert.ok(!('tail' in promptFile(state, 'ses_tools')))
  assert.deepEqual(promptFile(state, 'ses_tools').final, promptFile(state, 'ses_none').final)
  // true still moves the session's own text (the full form is unchanged).
  assert.equal(b.system.length, 5)
  assert.notEqual(JSON.stringify(b.system), JSON.stringify(a.system))
  assert.ok(b.messages[0].content[0].text.startsWith('<system-reminder>\n'))
  // A sub-agent of a "tools" root: its own order file, nothing moved.
  const sub = fakeCtx(state, { sessions: { ses_sub: { id: 'ses_sub', parentID: 'ses_tools' } } })
  await plugin.setup(sub.ctx)
  const kid = step('ses_sub', ['beta', 'read'])
  const k = await fire(sub.hooks, 'session.context', { ...kid.given, agent: 'general' })
  assert.deepEqual(orderFile(state, 'ses_sub'), { order: ['beta', 'read'] })
  assert.ok(kid.parts.every((part, index) => k.system[index] === part))
  assert.equal(k.messages, kid.messages)
})

test('plugin context: switching between "tools" and true mid-session keeps the tool order file; turning the hint off leaves it for later', async () => {
  const state = tmp()
  const plugin = await loadPlugin(state)
  const { ctx, hooks } = fakeCtx(state)
  await plugin.setup(ctx)
  const runtime = (value) => writeRuntime(state, 'ses_sw', { root: 'ses_sw', cwd: '/w', systemPrompt: null, instructions: null, ...(value === undefined ? {} : { stablePrefix: value }) })
  const order = async (names) => Object.keys((await fire(hooks, 'session.context', toolsEvent('ses_sw', names))).tools)
  runtime('tools')
  assert.deepEqual(await order(['alpha', 'load', 'zeta']), ['alpha', 'load', 'zeta'])
  runtime(true)
  assert.deepEqual(await order(['alpha', 'beta', 'load', 'zeta']), ['alpha', 'load', 'zeta', 'beta'], 'true goes on from the order "tools" kept')
  assert.deepEqual(orderFile(state, 'ses_sw'), { order: ['alpha', 'load', 'zeta', 'beta'] })
  runtime('tools')
  assert.deepEqual(await order(['alpha', 'beta', 'gamma', 'load', 'zeta']), ['alpha', 'load', 'zeta', 'beta', 'gamma'], 'and "tools" from true\'s')
  assert.deepEqual(orderFile(state, 'ses_sw'), { order: ['alpha', 'load', 'zeta', 'beta', 'gamma'] })
  // Off: OpenCode's order again, the file neither read nor written; on again: the session's order as it was.
  runtime(undefined)
  assert.deepEqual(await order(['alpha', 'beta', 'delta', 'gamma', 'load', 'zeta']), ['alpha', 'beta', 'delta', 'gamma', 'load', 'zeta'])
  assert.deepEqual(orderFile(state, 'ses_sw'), { order: ['alpha', 'load', 'zeta', 'beta', 'gamma'] })
  runtime('tools')
  assert.deepEqual(await order(['alpha', 'beta', 'delta', 'gamma', 'load', 'zeta']), ['alpha', 'load', 'zeta', 'beta', 'gamma', 'delta'])
  // A word the plugin doesn't know is no hint.
  runtime('order')
  assert.deepEqual(await order(['alpha', 'beta', 'load']), ['alpha', 'beta', 'load'])
})

test('codeDesktop.stablePrefix "tools": stored, resumed and forked as it is; true and "tools" replace each other; anything else is off', async () => {
  const { bridge, fake } = await v2Bridge()
  try {
    const id = await start(bridge, { codeDesktop: { stablePrefix: 'tools' } })
    assert.equal(runtimeOf(bridge, id).stablePrefix, 'tools')
    assert.equal(bridge.store.get(id).stablePrefix, 'tools')
    const { turn } = await bridge.handle('turn/start', { threadId: id, input: TURN })
    assert.equal(runtimeOf(bridge, id).stablePrefix, 'tools', 'a turn that doesn\'t name it keeps it')
    fake.emit('session.execution.started', { sessionID: id })
    fake.deliver(id, turn.id)
    fake.emit('session.execution.succeeded', { sessionID: id })
    await until(() => !bridge.threads.get(id).activeTurn, 'the turn to end')
    const fork = await bridge.handle('thread/fork', { threadId: id })
    assert.equal(runtimeOf(bridge, fork.thread.id).stablePrefix, 'tools')
    bridge.unload(id)
    await bridge.handle('thread/resume', { threadId: id })
    assert.equal(runtimeOf(bridge, id).stablePrefix, 'tools')
    // One replaces the other, in either direction.
    await bridge.handle('codeDesktop/thread/permissions', { threadId: id, codeDesktop: { stablePrefix: true } })
    assert.equal(runtimeOf(bridge, id).stablePrefix, true)
    assert.equal(bridge.store.get(id).stablePrefix, true)
    await bridge.handle('thread/resume', { threadId: id, codeDesktop: { stablePrefix: 'tools' } })
    assert.equal(runtimeOf(bridge, id).stablePrefix, 'tools')
    for (const other of ['Tools', 'system', '', 0, false, null, ['tools']]) {
      await bridge.handle('codeDesktop/thread/permissions', { threadId: id, codeDesktop: { stablePrefix: 'tools' } })
      assert.equal(runtimeOf(bridge, id).stablePrefix, 'tools')
      await bridge.handle('codeDesktop/thread/permissions', { threadId: id, codeDesktop: { stablePrefix: other } })
      assert.ok(!('stablePrefix' in runtimeOf(bridge, id)), `${JSON.stringify(other)} turns it off`)
      assert.ok(!('stablePrefix' in bridge.store.get(id)))
    }
    // Still one capability: the bridge knows the hint (both forms).
    const init = await bridge.handle('initialize', { clientInfo: { name: 't', title: 't', version: '0' }, capabilities: {} })
    assert.equal(init.capabilities.stablePrefix, true)
  } finally { await bridge.stop() }
})
