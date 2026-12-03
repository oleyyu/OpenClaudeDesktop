// OpenCode 2.x bridge: a folder whose location lost the ChatGPT sign-in (src/v2/chatgpt-location.js) is reloaded
// before an openai turn, only when the home location has it, only when idle, and not again right after.
import test from 'node:test'
import assert from 'node:assert/strict'
import { CHATGPT_LOCATION_V2 } from '../packages/opencode-bridge/src/v2/chatgpt-location.js'

const HOME = '/home/u'
const DIR = '/work/p'
const chatgptModel = { providerID: 'openai', id: 'gpt-6.1-terra-fast', compatibility: { supportsEffortUpdates: false } }
const plainModel = { providerID: 'openai', id: 'gpt-6.1-terra-fast' }

function bridge({ home = [chatgptModel], here = [plainModel], reload = true } = {}) {
  const calls = { get: [], reload: [] }
  const lists = { [HOME]: home, [DIR]: here }
  return {
    calls,
    v2: true,
    homeDir: () => HOME,
    log() {},
    v2Api: async () => ({ get: async (route, { location }) => { calls.get.push(location); return lists[location] } }),
    reloadDirectoryV2: async (directory) => { calls.reload.push(directory); if (reload) lists[DIR] = [chatgptModel]; return reload },
    ...CHATGPT_LOCATION_V2,
  }
}
const model = { providerID: 'openai', modelID: 'gpt-6.1-terra-fast' }

test('a stale folder is reloaded once when home has the ChatGPT sign-in', async () => {
  const b = bridge()
  assert.equal(await b.chatgptLocationV2(DIR, model), true)
  assert.deepEqual(b.calls.reload, [DIR])
  assert.equal(await b.chatgptLocationV2(DIR, model), false)
  assert.deepEqual(b.calls.reload, [DIR])
})

test('no reload when the folder is fine, home has no ChatGPT sign-in, or the model is not openai', async () => {
  const fine = bridge({ here: [chatgptModel] })
  assert.equal(await fine.chatgptLocationV2(DIR, model), false)
  const keyOnly = bridge({ home: [plainModel] })
  assert.equal(await keyOnly.chatgptLocationV2(DIR, model), false)
  const other = bridge()
  assert.equal(await other.chatgptLocationV2(DIR, { providerID: 'anthropic', modelID: 'x' }), false)
  assert.equal(await other.chatgptLocationV2(HOME, model), false)
  for (const b of [fine, keyOnly, other]) assert.deepEqual(b.calls.reload, [])
  assert.deepEqual(other.calls.get, [])
})

test('a folder still stale after its reload is not reloaded again within the retry window', async () => {
  const b = bridge({ reload: false })
  await b.chatgptLocationV2(DIR, model)
  await b.chatgptLocationV2(DIR, model)
  assert.deepEqual(b.calls.reload, [DIR])
})
