// v0.1 fix F47 (ported from v0.3 audit-fix-deepseek P2-27): subagent_worker follows Settings › Sub-agents maxDepth.
// It is never deeper than one level, and 0 turns it off like the built-in `subagent` tool. The Settings copy says so.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { workerMaxDepth } from '../packages/codex-app-server/src/subagents.js'

test('F47: subagent_worker is never deeper than one level and follows Settings › Sub-agents maxDepth', () => {
  assert.equal(workerMaxDepth({ resolveMaxDepth: () => 0 }), 0)
  assert.equal(workerMaxDepth({ resolveMaxDepth: () => 1 }), 1)
  assert.equal(workerMaxDepth({ resolveMaxDepth: () => 8 }), 1)
  assert.equal(workerMaxDepth({ resolveMaxDepth: () => undefined }), 1, 'provider-managed depth keeps the one-level cap')
  assert.equal(workerMaxDepth({ resolveMaxDepth: () => { throw new Error('bad setting') } }), 1)
  assert.equal(workerMaxDepth({}), 1)
  assert.equal(workerMaxDepth(undefined), 1)
})

test('F47: the Settings copy describes 0 as sub-agents off, and zh-CN translates it', () => {
  const app = path.resolve(import.meta.dirname, '../../app')
  const copy = 'How deep sub-agents may nest. 0 turns sub-agents off; 1 lets the main agent start sub-agents that can’t start their own.'
  assert.ok(readFileSync(path.join(app, 'src/source-settings.jsx'), 'utf8').includes(`t('${copy}')`))
  assert.ok(readFileSync(path.join(app, 'electron/i18n/zh-CN/settings.mjs'), 'utf8').includes(`"${copy}": "子代理可嵌套的层数。`))
})
