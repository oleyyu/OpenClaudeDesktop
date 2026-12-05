// Cross-area fixes (round 2): OpenCode's /move (codeDesktop/thread/move), its background sub-agents switch, and
// code_desktop server instructions.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { FLAVORS } from '../packages/opencode-bridge/src/flavor.js'
import { Bridge, capabilitiesFor } from '../packages/opencode-bridge/src/index.js'
import { coreSettingDefs, coreSettingsEnv } from '../packages/opencode-bridge/src/core-settings.js'

const made = []
const tmp = (prefix = 'xfix-') => { const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix))); made.push(dir); return dir }
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }) })

function bridgeFor(flavor = 'opencode', api = async () => { throw new Error('no server') }) {
  const home = tmp('xfix-ocb-')
  const bridge = new Bridge({ flavor: FLAVORS[flavor], binary: '', stateDir: path.join(home, 'state'), env: { HOME: home, XDG_DATA_HOME: path.join(home, 'data') }, input: new PassThrough(), output: new PassThrough() })
  bridge.notify = () => {}
  const calls = []
  bridge.api = async (method, route, options = {}) => { calls.push({ method, route, ...options }); return api(method, route, options) }
  return { bridge, calls, home }
}

test('OpenCode /move: capability, check counts the folder\'s changes, a move posts move-session and the reminder', async () => {
  assert.equal(capabilitiesFor(FLAVORS.opencode).moveCwd, true)
  const from = tmp('xfix-from-'), to = tmp('xfix-to-')
  const { bridge, calls } = bridgeFor('opencode', async (method, route) => {
    if (route === '/vcs/status') return [{ path: 'a.txt' }, { path: 'b.txt' }]
    if (route.startsWith('/experimental/control-plane/move-session')) return null
    if (route.endsWith('/prompt_async')) return null
    throw new Error(`unexpected ${method} ${route}`)
  })
  bridge.store.update('ses_1', { cwd: from })
  assert.deepEqual(await bridge.handle('codeDesktop/thread/move', { threadId: 'ses_1', check: true }), { changes: 2 })
  bridge.openThread = async (id) => ({ threadObject: () => ({ id, cwd: bridge.store.get(id).cwd }) })
  const moved = await bridge.handle('codeDesktop/thread/move', { threadId: 'ses_1', cwd: to, moveChanges: true })
  assert.deepEqual(moved, { thread: { id: 'ses_1', cwd: to }, moved: true })
  const move = calls.find((call) => call.route === '/experimental/control-plane/move-session')
  assert.deepEqual(move.body, { sessionID: 'ses_1', destination: { directory: to }, moveChanges: true })
  assert.equal(move.directory, from)
  const reminder = calls.find((call) => call.route === '/session/ses_1/prompt_async')
  assert.equal(reminder.body.noReply, true)
  assert.match(reminder.body.parts[0].text, /changed the current working directory to/)
  assert.equal(bridge.store.get('ses_1').cwd, to)
  // OpenCode's project mismatch becomes a plain sentence.
  const other = bridgeFor('opencode', async (method, route) => { if (route.includes('move-session')) throw new Error('OpenCode: Destination directory belongs to another project'); return null })
  other.bridge.store.update('ses_2', { cwd: from })
  await assert.rejects(other.bridge.handle('codeDesktop/thread/move', { threadId: 'ses_2', cwd: to }), /belongs to another project\. OpenCode can move a session only/)
})

test('OpenCode background sub-agents: an opt-in core setting turns on OpenCode\'s experimental flag', () => {
  assert.ok(coreSettingDefs(FLAVORS.opencode).some((def) => def.key === 'subagents.background' && def.default === false && def.kind === 'env'))
  assert.equal(coreSettingsEnv({ coreSettings: { 'subagents.background': true } }, FLAVORS.opencode).OPENCODE_EXPERIMENTAL_BACKGROUND_SUBAGENTS, 'true')
  assert.equal(coreSettingsEnv({}, FLAVORS.opencode).OPENCODE_EXPERIMENTAL_BACKGROUND_SUBAGENTS, undefined)
})

test('OpenCode: the code_desktop server\'s instructions are read from its definition', async () => {
  const { appToolsServer } = await import('../packages/opencode-bridge/src/app-tools.js')
  const env = { CODE_DESKTOP_AGENT_TOOLS_SERVER: JSON.stringify({ name: 'code_desktop', command: 'node', args: ['s.mjs'], instructions: '  Verifying changes in the preview  ' }), CODE_DESKTOP_AGENT_TOOLS_SOCKET: '/tmp/s', CODE_DESKTOP_AGENT_TOOLS_TOKEN: 't' }
  assert.equal(appToolsServer(env).instructions, 'Verifying changes in the preview')
  assert.equal(appToolsServer({ ...env, CODE_DESKTOP_AGENT_TOOLS_SERVER: JSON.stringify({ name: 'code_desktop', command: 'node' }) }).instructions, null)
})
