// MiMo's own `workflow` tool (work/agents/sources/mimo/packages/opencode/src/tool/workflow.ts, id "workflow") is
// offered only when params.codeDesktop.dynamicWorkflows === true (Dynamic workflows on, MiMo's engine chosen).
// Otherwise the session ruleset ends with {permission:'workflow', pattern:'*', action:'deny'}, which MiMo's
// Permission.disabled() (permission/index.ts) turns into "tool not sent to the model". Plain OpenCode has no such tool.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { FLAVORS } from '../packages/opencode-bridge/src/flavor.js'
import { Bridge, LiveThread, capabilitiesFor } from '../packages/opencode-bridge/src/index.js'

const made = []
const tmp = () => { const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ocb-wfgate-'))); made.push(dir); return dir }
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }) })

// MiMo's Permission.disabled(): the last matching rule decides; only a `*` deny drops the tool.
const match = (value, pattern) => new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`).test(value)
const disabled = (tool, rules) => { const rule = rules.findLast((r) => match(tool, r.permission)); return rule?.pattern === '*' && rule.action === 'deny' }
const workflowDeny = (rules) => rules.filter((rule) => rule.permission === 'workflow' && rule.pattern === '*' && rule.action === 'deny')

function liveThread(flavor, home = tmp()) {
  const env = { HOME: home, XDG_DATA_HOME: path.join(home, 'data') }
  const bridge = new Bridge({ flavor, binary: '', stateDir: path.join(home, 'state'), env, input: new PassThrough(), output: new PassThrough() })
  const patches = []
  bridge.notify = () => {}
  bridge.api = async (method, route, options) => {
    if (method === 'GET' && route === '/config') return {}
    if (method === 'GET' && (route === '/skill' || route === '/command')) return []
    if (method === 'PATCH') patches.push(options.body.permission)
    return {}
  }
  const thread = new LiveThread(bridge, { info: { id: 'ses_wf', directory: path.join(home, 'project') } })
  thread.emit = () => {}
  bridge.threads.set(thread.id, thread)
  return { home, bridge, thread, patches }
}

const start = (dynamicWorkflows) => ({ approvalPolicy: 'on-request', sandboxPolicy: { type: 'workspaceWrite', writableRoots: [] }, codeDesktop: { permissionMode: 'acceptEdits', ...(dynamicWorkflows === undefined ? {} : { dynamicWorkflows }) } })

test('OpenCode (no native workflow tool) never gets the workflow deny rule', async () => {
  for (const flag of [false, undefined, true]) {
    const { thread, patches } = liveThread(FLAVORS.opencode)
    await thread.applyParams(start(flag), { initial: true })
    assert.deepEqual(workflowDeny(patches.at(-1)), [], `flag ${flag}`)
  }
})

test('capabilities stay as they were: OpenCode offers structured output and no native workflows', () => {
  const opencode = capabilitiesFor(FLAVORS.opencode)
  assert.deepEqual([opencode.modelWorkflows, opencode.structuredOutput], [false, true])
  assert.equal(Object.hasOwn(opencode, 'workflowsNeedBypass'), false)
})
