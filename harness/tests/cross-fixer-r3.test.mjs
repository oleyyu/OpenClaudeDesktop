// Cross-area fixes, round 3, on the bridges: ACP additionalDirectories, DeepSeek review restoring the mode it replaced,
// and OpenCode invalid tool handling.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { additionalDirectoriesFor } from '../packages/acp-bridge/src/server.js'

test('ACP additionalDirectories: the session’s added folders, only for an agent that declares the capability', () => {
  const thread = { cwd: '/w', permission: { writableRoots: ['/w', '/shared/lib', '/shared/lib', 'relative', '/x\0y'] } }
  const agent = { init: { agentCapabilities: { sessionCapabilities: { additionalDirectories: {} } } } }
  assert.deepEqual(additionalDirectoriesFor(agent, thread), { additionalDirectories: ['/shared/lib'] })
  assert.deepEqual(additionalDirectoriesFor({ init: { agentCapabilities: {} } }, thread), {})
  assert.deepEqual(additionalDirectoriesFor(agent, { cwd: '/w', permission: { writableRoots: [] } }), {})
  assert.deepEqual(additionalDirectoriesFor(agent, { cwd: '/w' }), {})
})

test('DeepSeek review: a review resumed with the review settings first restores the mode the app had set', () => {
  const source = fs.readFileSync(new URL('../packages/codex-app-server/src/index.js', import.meta.url), 'utf8')
  assert.match(source, /const previous = thread\.permission\.mode === 'review' \? thread\.beforeReview \?\? null :/)
  assert.match(source, /if \(typeof params\?\.codeDesktop\?\.permissionMode === 'string'\) thread\.appMode = true/)
  // Goal rounds use the current tool selection and instructions.
  assert.match(source, /case 'thread\/goal\/set': \{[\s\S]{0,600}thread\.gateTools\(params\)\n\s+applyCustomization\(thread\.custom, params\)/)
})

test('OpenCode: a call rerouted to the `invalid` tool is a failed call of the tool the model tried', async () => {
  const { toolItem } = await import('../packages/opencode-bridge/src/projection.js')
  const S = 'ses_x'
  const unknown = toolItem({ id: 'p1', sessionID: S, tool: 'invalid', callID: 'c', state: { status: 'completed', title: 'Invalid Tool', input: { tool: 'frobnicate', error: "Model tried to call unavailable tool 'frobnicate'." }, output: 'The arguments provided to the tool are invalid: …' } }, { threadId: S, cwd: '/w', mcpServers: [] })
  assert.equal(unknown.type, 'dynamicToolCall')
  assert.equal(unknown.tool, 'frobnicate')
  assert.equal(unknown.status, 'failed')
  assert.equal(unknown.success, false)
  assert.deepEqual(unknown.codeDesktop, { invalidTool: true })
  assert.match(unknown.contentItems[0].text, /unavailable tool 'frobnicate'/)
  const app = toolItem({ id: 'p2', sessionID: S, tool: 'invalid', callID: 'c', state: { status: 'completed', input: { tool: 'code_desktop_Workflow', error: 'not loaded' } } }, { threadId: S, cwd: '/w', mcpServers: ['code_desktop'] })
  assert.equal(app.type, 'mcpToolCall')
  assert.equal(app.server, 'code_desktop')
  assert.equal(app.tool, 'Workflow')
  assert.equal(app.status, 'failed')
  assert.deepEqual(app.error, { message: 'not loaded' })
})
