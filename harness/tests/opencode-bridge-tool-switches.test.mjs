// Settings › Profiles tool switches for file-changing tools, per agent. OpenCode's Permission.disabled checks
// edit, write and apply_patch against one `edit` permission (one switch); MiMo Code's matches a tool by its own
// name or the `edit` alias (work/agents/sources/mimo/packages/opencode/src/permission/index.ts disabled()), so
// each tool has its own switch. Both disabled() functions are emulated below and run against the bridge's rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import { FLAVORS } from '../packages/opencode-bridge/src/flavor.js'
import { denyRules, isToolDenied, normalizeToolSelection, toolsListResponse } from '../packages/opencode-bridge/src/tools.js'

const match = (value, pattern) => new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`).test(value)
const opencodeDisabled = (tools, rules) => new Set(tools.filter((tool) => {
  const permission = ['edit', 'write', 'apply_patch'].includes(tool) ? 'edit' : tool
  const rule = rules.findLast((r) => match(permission, r.permission))
  return rule?.pattern === '*' && rule.action === 'deny'
}))
// What precedes the selection in a session ruleset (Accept edits, a plan file).
const base = [{ permission: '*', pattern: '*', action: 'ask' }, { permission: 'edit', pattern: '*', action: 'allow' }, { permission: 'edit', pattern: '/plans/*', action: 'allow' }]

test('OpenCode lists one edit switch that names OpenCode', () => {
  for (const flavor of [FLAVORS.opencode, undefined]) {
    const list = toolsListResponse([{ id: 'edit' }, { id: 'write' }, { id: 'apply_patch' }, { id: 'bash' }], [], [], flavor)
    assert.deepEqual(list.tools.map((tool) => tool.name), ['bash', 'edit'])
    const edit = list.tools.find((tool) => tool.name === 'edit')
    assert.match(edit.description, /OpenCode turns edit, write and apply_patch on and off together/)
    assert.equal(edit.requires, undefined)
  }
  const selection = normalizeToolSelection({ disabled: ['edit'] })
  const off = opencodeDisabled(['edit', 'write', 'apply_patch', 'bash'], [...base, ...denyRules(selection, FLAVORS.opencode)])
  assert.deepEqual([...off].sort(), ['apply_patch', 'edit', 'write'])
  assert.ok(isToolDenied('write', selection, [], FLAVORS.opencode))
})
