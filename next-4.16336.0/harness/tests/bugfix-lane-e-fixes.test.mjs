// Lane E fixes (analysis/bugcheck-20261115): custom provider metadata in the OpenCode overlay, held restart on idle ask,
// DeepSeek duplicate ids.
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { providerOverlay, providerModelInfo } from '../packages/opencode-bridge/src/config.js'
import { LiveThread } from '../packages/opencode-bridge/src/index.js'
import { ModelCatalog } from '../packages/codex-app-server/src/models.js'

const root = path.resolve(import.meta.dirname, '..', '..')
const { validateProvider } = await import(path.join(root, 'app/electron/prefs/model-settings.mjs'))

// ------------------------------------------------------------------ opencode-custom-provider-metadata-dropped

test('1.x overlay: the image marks and context windows Settings › Models saves reach the model entries', () => {
  // What Add provider writes (validateProvider), not a hand-made modelInfo.
  const saved = validateProvider({ route: 'glm', api: 'openai-completions', baseURL: 'https://open.bigmodel.cn/api/paas/v4', models: 'glm-5.3\nglm-5v', imageModels: ['glm-5v'], contextWindows: { 'glm-5v': '128000', 'glm-5.3': '64000' } })
  assert.equal(saved.modelInfo, undefined)
  const { models } = providerOverlay([saved], {}).glm
  assert.deepEqual(models['glm-5v'], { name: 'glm-5v', tool_call: true, temperature: true, attachment: true, modalities: { input: ['text', 'image'], output: ['text'] }, limit: { context: 128000, output: 0 } })
  // Left unmarked by the user: text only, said outright.
  assert.deepEqual(models['glm-5.3'], { name: 'glm-5.3', tool_call: true, temperature: true, attachment: false, modalities: { input: ['text'], output: ['text'] }, limit: { context: 64000, output: 0 } })
  // Never marked (no imageModels): nothing said about images, nor a limit nobody gave.
  const plain = validateProvider({ route: 'x', api: 'openai-completions', baseURL: 'https://x.example/v1', models: 'm1' })
  assert.deepEqual(providerOverlay([plain], {}).x.models.m1, { name: 'm1', tool_call: true, temperature: true })
})

test('1.x overlay: modelInfo still describes a model; the user’s marks win over it', () => {
  const provider = { route: 'fake', api: 'anthropic-messages', baseURL: 'http://127.0.0.1:9', models: ['a', 'b'], imageModels: ['b'], contextWindows: { a: 50000 },
    modelInfo: { a: { name: 'Model A', reasoning: true, attachment: true, limit: { context: 200000, output: 8000 } }, b: { reasoning: false } } }
  assert.deepEqual(providerModelInfo(provider, 'a'), { name: 'Model A', reasoning: true, attachment: false, limit: { context: 50000, output: 8000 } })
  const { models } = providerOverlay([provider], {}).fake
  assert.equal(models.a.reasoning, true)
  assert.equal(models.a.attachment, false)
  assert.deepEqual(models.a.limit, { context: 50000, output: 8000 })
  assert.equal(models.b.attachment, true)
  assert.equal(models.b.reasoning, undefined)
  // Without imageModels the modelInfo flag decides, as before.
  assert.equal(providerOverlay([{ ...provider, imageModels: undefined, contextWindows: undefined }], {}).fake.models.a.attachment, true)
  assert.deepEqual(providerOverlay([{ ...provider, imageModels: undefined, contextWindows: undefined }], {}).fake.models.a.limit, { context: 200000, output: 8000 })
})

test('the last ask of an idle thread answered: a held restart runs', async () => {
  let resolve
  const thread = Object.create(LiveThread.prototype)
  let reloads = 0
  Object.assign(thread, { id: 't', closed: false, busy: false, activeTurn: null, pending: new Map(), publishStatus() {}, emit() {},
    bridge: { transport: { request: () => ({ id: 1, promise: new Promise((r) => { resolve = r }) }), abandon() {} }, maybePendingReload: () => { reloads++ } } })
  const asked = thread.clientRequest('item/tool/requestUserInput', {}, 'question', null)
  assert.equal(thread.pending.size, 1)
  resolve({ answers: {} })
  await asked
  assert.equal(reloads, 1)
  // During a turn the turn's end does it instead.
  thread.activeTurn = { id: 'turn' }
  const again = thread.clientRequest('item/tool/requestUserInput', {}, 'question', null)
  resolve({})
  await again
  assert.equal(reloads, 1)
})

// ------------------------------------------------------------------ deepseek-duplicate-model-ids

function catalogOf(providers, fallback = { provider: 'deepseek-official', model: 'deepseek-flash' }) {
  const llm = {
    listProviders: () => providers.map(({ id, name }) => ({ id, name })),
    listModels: async (id) => providers.find((provider) => provider.id === id).models,
    resolveModelInfo: async (provider, id) => providers.find((entry) => entry.id === provider).models.find((model) => model.id === id),
  }
  return new ModelCatalog(llm, fallback)
}
const OFFICIAL = { id: 'deepseek-official', name: 'DeepSeek', models: [{ id: 'deepseek-v4-pro', name: 'DeepSeek-V4-Pro' }, { id: 'deepseek-flash', name: 'DeepSeek-V41-Flash' }] }

test('DeepSeek: a model id two providers serve keeps the built-in bare id; the other row names its provider', async () => {
  const catalog = catalogOf([OFFICIAL, { id: 'openrouter', name: 'OpenRouter', models: [{ id: 'deepseek-flash', name: 'DeepSeek Flash' }] }])
  const models = await catalog.codexModels()
  assert.deepEqual(models.map((model) => [model.id, model.displayName, model.isDefault]), [
    ['deepseek-v4-pro', '4 Pro', false], ['deepseek-flash', '4.1 Flash', true], ['openrouter/deepseek-flash', '4.1 Flash (OpenRouter)', false]])
  assert.deepEqual(await catalog.selection('deepseek-flash'), { provider: 'deepseek-official', model: 'deepseek-flash' })
  assert.deepEqual(await catalog.selection('openrouter/deepseek-flash'), { provider: 'openrouter', model: 'deepseek-flash' })
  // A `provider/model` id saved before still resolves.
  assert.deepEqual(await catalog.selection('deepseek-official/deepseek-flash'), { provider: 'deepseek-official', model: 'deepseek-flash' })
  assert.equal(catalog.wireId('deepseek-official', 'deepseek-flash'), 'deepseek-flash')

  // Two custom providers: the first keeps the id its saved settings are under; the menu rows differ.
  const two = await catalogOf([OFFICIAL, { id: 'qwen', name: 'Qwen', models: [{ id: 'qwen3.8-max', name: 'Qwen 3.8 Max' }] }, { id: 'qwen-coding', name: 'Qwen Coding Plan', models: [{ id: 'qwen3.8-max', name: 'Qwen 3.8 Max' }] }]).codexModels()
  assert.deepEqual(two.slice(2).map((model) => [model.id, model.displayName]), [['qwen3.8-max', 'Qwen 3.8 Max'], ['qwen-coding/qwen3.8-max', 'Qwen 3.8 Max (Qwen Coding Plan)']])
  // Unique ids are unchanged.
  assert.deepEqual((await catalogOf([OFFICIAL]).codexModels()).map((model) => model.id), ['deepseek-v4-pro', 'deepseek-flash'])
})
