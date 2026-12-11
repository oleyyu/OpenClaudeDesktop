// v0.1 fix group A1 (F11): relay forwarders were evicted first-in-first-out, so the forwarder a running core was started
// with closed as soon as a fifth relay origin was saved (Settings › Models), and the core lost its connection until
// a restart. Ported from 0.3 code-bugcheck-settings-lifecycle-6; the upstream fetch is a local stub on 127.0.0.1 only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
const require = createRequire(import.meta.url);
const { createRelayProxy } = require('../electron/relay-proxy.cjs');
const { createModelSettings } = require('../electron/model-settings.cjs');

const stub = async (url) => new Response(JSON.stringify({ ok: true, url }), { status: 200, headers: { 'content-type': 'application/json' } });
const post = (base) => new Promise((resolve) => {
  const req = http.request(`${base}/messages`, { method: 'POST', headers: { 'content-type': 'application/json' }, agent: false }, (res) => {
    res.resume(); res.on('end', () => resolve(`HTTP ${res.statusCode}`));
  });
  req.on('error', (error) => resolve(`ERROR ${error.code}`));
  req.end('{}');
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

test('F11: a forwarder started again moves to the newest place (LRU): switching back to A, then saving E keeps A open', async (t) => {
  const proxy = createRelayProxy({ fetchImpl: stub });
  t.after(() => proxy.dispose());
  for (const host of ['a', 'b', 'c', 'd']) await proxy.start(`https://relay-${host}.example/v1`);
  const a = await proxy.start('https://relay-a.example/v1');
  assert.equal(await post(a), 'HTTP 200');
  await proxy.start('https://relay-e.example/v1');
  await settle();
  assert.equal(await post(a), 'HTTP 200', 'A was started last before E, so B (least recent) closes instead');
});

test('F11: the forwarder a running core spawned with stays open through four more relay saves, and closes after the core exits', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v01-a1-relay-pin-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const saved = { key: process.env.DEEPSEEK_API_KEY, url: process.env.DEEPSEEK_BASE_URL };
  delete process.env.DEEPSEEK_API_KEY; delete process.env.DEEPSEEK_BASE_URL;
  t.after(() => { if (saved.key !== undefined) process.env.DEEPSEEK_API_KEY = saved.key; if (saved.url !== undefined) process.env.DEEPSEEK_BASE_URL = saved.url; });
  const safeStorage = { isEncryptionAvailable: () => true, encryptString: text => Buffer.from(`enc:${Buffer.from(text).toString('base64')}`), decryptString: buffer => Buffer.from(String(buffer).slice(4), 'base64').toString() };
  const env = new Map();
  const profile = { setManagedRow: async () => {}, removeManagedRow: async () => {}, setCoreEnv: (key, value) => { if (value == null) env.delete(key); else env.set(key, value); } };
  const proxy = createRelayProxy({ fetchImpl: stub });
  let child = null;
  const client = { serverInfo: { engine: 'deepseek-harness' }, start: async () => {}, request: async () => ({}), get child() { return child; } };
  const settings = createModelSettings({ getConfig: () => ({}), getClient: () => client, getHarnessProfile: () => profile, safeStorage, dir, relayProxy: proxy });
  t.after(() => settings.dispose());
  const save = (host) => settings.run({ op: 'connection-save', connection: { mode: 'relay', relayBaseURL: `https://relay-${host}.example/v1` }, relayKey: `sk-${host}` });

  // No core yet: relay A is saved, then the core spawns with A's forwarder in its environment.
  await save('a');
  const a = env.get('DEEPSEEK_BASE_URL');
  child = Object.assign(new EventEmitter(), { exitCode: null, signalCode: null });
  assert.equal(await post(a), 'HTTP 200');
  // Four more relays saved without restarting the core ("Restart the core to apply").
  const bases = {};
  for (const host of ['b', 'c', 'd', 'e']) { await save(host); bases[host] = env.get('DEEPSEEK_BASE_URL'); }
  await settle();
  assert.notEqual(bases.e, a);
  assert.equal(await post(a), 'HTTP 200', 'the running core keeps the forwarder it spawned with');
  assert.match(await post(bases.b), /^ERROR ECONNREFUSED/, 'B, unused and least recently started, closes instead (still at most 4)');
  // The core exits (restart): nothing pins A any more, so the next new relay closes it.
  child.exitCode = 0;
  child.emit('exit', 0, null);
  child = null;
  await save('f');
  await settle();
  assert.match(await post(a), /^ERROR ECONNREFUSED/, 'A closes once no running core uses it');
  for (const host of ['c', 'd', 'e']) assert.equal(await post(bases[host]), 'HTTP 200');
  assert.equal(await post(env.get('DEEPSEEK_BASE_URL')), 'HTTP 200', 'the current relay is untouched');
});
