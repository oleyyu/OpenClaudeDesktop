// Run in background (codeDesktop/command/background): which registry job a running foreground shell call waits on.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BACKGROUND_MIN_AGE_MS, foregroundJobOf } from '../packages/codex-app-server/src/jobs.js'

const now = 1_000_000
const job = (over) => ({ id: 'bash-1', kind: 'bash', label: 'npm test', status: 'running', startedAt: now - 5000, ...over })
const call = { name: 'bash', args: { command: 'npm test' }, startedAtMs: now - 5000 }

test('finds the running job of the same kind and command', () => {
  assert.equal(foregroundJobOf([job()], call, new Map(), now)?.id, 'bash-1')
  assert.equal(foregroundJobOf([job({ kind: 'pwsh', id: 'pwsh-1' })], { ...call, name: 'pwsh' }, new Map(), now)?.id, 'pwsh-1')
})

test('refuses calls and jobs that cannot be handed over', () => {
  assert.equal(foregroundJobOf([job()], { ...call, args: { command: 'npm test', run_in_background: true } }, new Map(), now), null)
  assert.equal(foregroundJobOf([job()], { ...call, name: 'read' }, new Map(), now), null)
  assert.equal(foregroundJobOf([job()], undefined, new Map(), now), null)
  assert.equal(foregroundJobOf([job({ label: 'npm run build' })], call, new Map(), now), null)
  assert.equal(foregroundJobOf([job({ status: 'completed' })], call, new Map(), now), null)
  assert.equal(foregroundJobOf([job()], call, new Map([['bash-1', {}]]), now), null)
})

test('a job still preparing its process is left alone', () => {
  assert.equal(foregroundJobOf([job({ startedAt: now - BACKGROUND_MIN_AGE_MS + 1 })], call, new Map(), now), null)
  assert.equal(foregroundJobOf([job({ startedAt: now - BACKGROUND_MIN_AGE_MS })], call, new Map(), now)?.id, 'bash-1')
})

test('two identical commands: the one registered nearest the call start', () => {
  const views = [job({ id: 'bash-1', startedAt: now - 60_000 }), job({ id: 'bash-2', startedAt: now - 5000 })]
  assert.equal(foregroundJobOf(views, call, new Map(), now)?.id, 'bash-2')
  assert.equal(foregroundJobOf(views, { ...call, startedAtMs: now - 60_000 }, new Map(), now)?.id, 'bash-1')
})

// OpenCode 2.x: the shell call a user's Run in background (session.background) ended, and the one still in the foreground.
import { toolItem } from '../packages/opencode-bridge/src/projection.js'
import { capabilitiesFor } from '../packages/opencode-bridge/src/index.js'
import { FLAVORS, withApi } from '../packages/opencode-bridge/src/flavor.js'
const ocContext = { threadId: 'ses_1', cwd: '/w', api: 'v2', mcpServers: [] }
const ocShell = (state) => ({ id: 'msg_1:tool:shell', type: 'tool', tool: 'shell', callID: 'call_1', sessionID: 'ses_1', messageID: 'msg_1', state })

test('OpenCode: a running foreground shell is offered (no processId); the user-backgrounded one runs on as its shell', () => {
  const running = toolItem(ocShell({ status: 'running', input: { command: 'sleep 600' }, metadata: { shellID: 'shl_1' } }), ocContext)
  assert.equal(running.status, 'inProgress')
  assert.equal(running.processId, null)
  assert.equal(running.shell, 'bash')
  const moved = toolItem(ocShell({ status: 'completed', input: { command: 'sleep 600' }, output: 'Command moved to the background (shell ID: shl_1). Output is streaming to: /tmp/x',
    metadata: { status: 'running', shellID: 'shl_1', truncated: false } }), ocContext)
  assert.equal(moved.processId, 'shl_1')
})

test('OpenCode: backgroundCommands only on the 2.x OpenCode server', () => {
  assert.equal(capabilitiesFor(withApi(FLAVORS.opencode, 'v2')).backgroundCommands, true)
  assert.equal(capabilitiesFor(withApi(FLAVORS.opencode, 'v1')).backgroundCommands, false)
  if (FLAVORS.mimo) assert.equal(capabilitiesFor(withApi(FLAVORS.mimo, 'v2')).backgroundCommands, false)
})
