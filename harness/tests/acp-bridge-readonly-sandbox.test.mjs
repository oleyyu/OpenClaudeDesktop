// bugcheck-1206 #38 (0.1 port): the ACP bridge never runs weaker than the sandbox it was asked for — a read-only
// sandbox with a non-read-only permission hint is Chat (as opencode-bridge policy.js), not the hint's mode.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { permissionOf, sandboxFor } from '../packages/acp-bridge/src/permissions.js'

test('a read-only sandbox outranks a write hint', () => {
  for (const hint of ['bypass', 'auto', 'acceptEdits', 'ask']) {
    const thread = permissionOf({ sandbox: 'read-only', approvalPolicy: 'never', codeDesktop: { permissionMode: hint } })
    assert.equal(thread.mode, 'chat', hint)
    assert.equal(sandboxFor(thread.mode), 'read-only')
    const turn = permissionOf({ sandboxPolicy: { type: 'readOnly', networkAccess: false }, codeDesktop: { permissionMode: hint } })
    assert.equal(turn.mode, 'chat', hint)
  }
})

test('read-only hints and write sandboxes keep their mode', () => {
  for (const hint of ['plan', 'chat', 'review'])
    assert.equal(permissionOf({ sandbox: 'read-only', codeDesktop: { permissionMode: hint } }).mode, hint)
  assert.equal(permissionOf({ sandbox: 'danger-full-access', approvalPolicy: 'never', codeDesktop: { permissionMode: 'bypass' } }).mode, 'bypass')
  assert.equal(permissionOf({ sandboxPolicy: { type: 'workspaceWrite', writableRoots: ['/w'] }, codeDesktop: { permissionMode: 'acceptEdits' } }).mode, 'acceptEdits')
  assert.equal(permissionOf({ sandbox: 'read-only', approvalPolicy: 'never' }).mode, 'readOnly')
})
