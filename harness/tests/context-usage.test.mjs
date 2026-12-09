// codeDesktop/contextUsage/read (packages/codex-app-server/src/context-usage.js): the session rail Context card's
// per-category counts, measured with the Harness meter on a fake session (no runtime, no model, no network).
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { contextUsageCounts, instructionFiles, mcpToolParts, toolTokens } from '../packages/codex-app-server/src/context-usage.js'

const events = new Map([
  [1, { type: 'system/message', data: { content: [{ type: 'text', text: 'old system' }] } }],
  [2, { type: 'user/message', data: { content: [{ type: 'text', text: '<system-reminder>\nInstructions from: ~/.dsh/AGENTS.md\n\nglobal rules\n\nInstructions from: AGENTS.md\n\nproject rules, a bit longer than the global ones\n</system-reminder>' }], source: { kind: 'agent-instructions', form: 'instructions', changes: [] } } }],
  [3, { type: 'user/message', data: { content: [{ type: 'text', text: '<available_skills>…</available_skills>' }], source: { kind: 'skill-catalog' } } }],
  [4, { type: 'user/message', data: { content: [{ type: 'text', text: 'hello' }] } }],
  [5, { type: 'system/message', data: { content: [{ type: 'text', text: 'current system' }] } }],
])
const tools = [
  { name: 'read', description: 'Read a file', parameters: { type: 'object', properties: { path: { type: 'string' } } } },
  { name: 'mcp__code_desktop__update_plan', description: 'Plan', parameters: { type: 'object' } },
  { name: 'mcp__github__search', description: 'Search', parameters: { type: 'object' } },
]
const session = { eventAt: (seq) => events.get(seq), requestHeader: () => ({ tools }) }
const meter = { measure: () => ({ nodes: [{ seq: 1, heuristicTokens: 30 }, { seq: 2, heuristicTokens: 400 }, { seq: 3, heuristicTokens: 120 }, { seq: 4, heuristicTokens: 9 }, { seq: 5, heuristicTokens: 2500 }, { seq: 6, heuristicTokens: 0 }] }) }

test('counts: system prompt (every system node still sent), memory files, skills, system / MCP tools from the request header', () => {
  const counts = contextUsageCounts({ session, meter })
  assert.equal(counts.measure, 'dsh-token-meter')
  assert.deepEqual(counts.categories.systemPrompt, { tokens: 2530 })
  assert.deepEqual(counts.categories.memoryFiles, { tokens: 400 })
  assert.deepEqual(counts.categories.skills, { tokens: 120 })
  assert.equal(counts.categories.systemTools.tokens, toolTokens(tools[0]))
  assert.equal(counts.categories.mcpTools.tokens, toolTokens(tools[1]) + toolTokens(tools[2]))
  assert.deepEqual(counts.mcpTools.map((t) => [t.serverName, t.name, t.isLoaded]), [['code_desktop', 'update_plan', true], ['github', 'search', true]])
  assert.deepEqual(counts.memoryFiles.map((f) => [f.path, f.type]), [['~/.dsh/AGENTS.md', 'User'], ['AGENTS.md', 'Project']])
  assert.equal(counts.memoryFiles.reduce((sum, f) => sum + f.tokens, 0), 400)
  assert.ok(counts.memoryFiles[1].tokens > counts.memoryFiles[0].tokens)
  assert.deepEqual(counts.agents, [])
})

test('missing data: no meter, no header, nothing sent — categories absent, no throw', () => {
  assert.deepEqual(contextUsageCounts({ session: { eventAt: () => undefined } }).categories, {})
  assert.deepEqual(contextUsageCounts({ session: { eventAt: () => { throw new Error('gone') }, requestHeader: () => { throw new Error('gone') } }, meter: { measure: () => { throw new Error('x') } } }).categories, {})
  assert.deepEqual(instructionFiles('no headings', 10), [])
  assert.equal(mcpToolParts('read'), null)
  assert.equal(mcpToolParts('mcp__bad'), null)
})

test('the bridge serves it and declares the capability', () => {
  const index = fs.readFileSync(path.resolve(import.meta.dirname, '../packages/codex-app-server/src/index.js'), 'utf8')
  assert.equal(index.split("case 'codeDesktop/contextUsage/read':").length - 1, 1)
  assert.ok(index.includes('systemPromptPreview: true, contextUsage: true,'))
})

test('MCP server instructions (CLI 2.1.299): DSH mcp:<server> sections leave System prompt', async () => {
  const text = '### MCP server: code_desktop\n\n' + 'i'.repeat(392)
  const counts = contextUsageCounts({ session, meter, sections: [{ name: 'harness:identity', text: 'x'.repeat(4000) }, { name: 'mcp:code_desktop', text }, { name: 'mcp:empty', text: '' }] })
  assert.deepEqual(counts.categories.mcpServerInstructions, { tokens: Math.ceil(text.length / 4) })
  assert.deepEqual(counts.categories.systemPrompt, { tokens: 2530 - Math.ceil(text.length / 4) })
  // never more than the measured system nodes
  const capped = contextUsageCounts({ session, meter, sections: [{ name: 'mcp:big', text: 'y'.repeat(40000) }] })
  assert.deepEqual(capped.categories.mcpServerInstructions, { tokens: 2530 })
  assert.equal(capped.categories.systemPrompt, undefined)
  const index = fs.readFileSync(path.resolve(import.meta.dirname, '../packages/codex-app-server/src/index.js'), 'utf8')
  assert.ok(index.includes("sections = (await systemPrompt.assemble(assembleContextFor(thread.agent)))?.sections ?? []"))
})
