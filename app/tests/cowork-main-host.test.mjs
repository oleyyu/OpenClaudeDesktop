import test from 'node:test';
import assert from 'node:assert/strict';
import { CoworkMainHost } from '../electron/cowork-runtime/main-host.mjs';

test('native host is lazy, shares one runtime for concurrent calls, and forwards status', async () => {
 let loads=0, stops=0, emit; const calls=[];
 const host=new CoworkMainHost({load:async()=>{loads++;return {createCoworkRuntime(send){emit=send;return {async dispatch(method,params){calls.push([method,params]);if(method==='stop')stops++;return method;}}}}}});
 await assert.rejects(host.request('send'), /not running/); assert.equal(loads,0);
 const events=[];host.on('event',event=>events.push(event));
 assert.deepEqual(await Promise.all([host.request('boot'),host.request('open')]),['boot','open']);
 assert.equal(loads,1);emit({event:'status',status:'ready'});assert.deepEqual(events,[{event:'status',status:'ready'}]);
 await Promise.all([host.stop(),host.stop()]);assert.equal(stops,1);
 await assert.rejects(host.request('open'),/stopped/);
});
test('native string rejections become actionable errors', async () => {
 const host=new CoworkMainHost({load:async()=>({createCoworkRuntime:()=>({dispatch:async()=>{throw 'Virtualization entitlement is missing';}})})});
 await assert.rejects(host.request('boot'),/Virtualization entitlement is missing/);
});

// A stalled native call: the worker host kills its child at the deadline (worker-host.mjs request, 30 s by default);
// the main-process host has no child to kill, so the request itself has to end.
const stalled = () => { const calls = []; return { calls, host: new CoworkMainHost({ load: async () => ({ createCoworkRuntime: () => ({ dispatch(method, params) { calls.push([method, params]); return new Promise(() => {}); } }) }) }) }; };
const within = (promise, ms) => { let timer; return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`still waiting after ${ms} ms`)), ms); })]).finally(() => clearTimeout(timer)); };
test('a request ends at the deadline its caller gave, whatever the native call does', async () => {
 const { host } = stalled();
 await assert.rejects(within(host.request('boot', {}, 20), 500), /^Error: Cowork boot timed out\.$/);
 await assert.rejects(within(host.request('send', { sessionId: 's' }, 20), 500), /^Error: Cowork send timed out\.$/);
 await assert.rejects(within(host.request('close', { sessionId: 's', turnId: 't' }, 20), 500), /^Error: Cowork close timed out\.$/);
});
test('a call without a deadline gets the worker host default; a launch gets room to provision and boot the VM', async () => {
 const { coworkRequestTimeout } = await import('../electron/cowork-runtime/main-host.mjs');
 assert.equal(coworkRequestTimeout('send'), 30_000);
 assert.equal(coworkRequestTimeout('close', 5000), 5000);
 assert.equal(coworkRequestTimeout('open', 180_000), 180_000);
 // runtime-worker.mjs boot: 60 s VM start + 60 s guest connection + 30 s SDK install, after the image is copied.
 for (const method of ['open', 'boot']) assert.ok(coworkRequestTimeout(method) > 180_000, method);
 for (const invalid of [0, -5, NaN, Infinity, '50', null]) assert.equal(coworkRequestTimeout('send', invalid), 30_000);
});
test('a launch that passed its deadline is cancelled in the runtime; other calls are left to finish', async () => {
 const { host, calls } = stalled();
 await assert.rejects(within(host.request('open', { sessionId: 'cw-1', turnId: 'turn-1', cwd: '/work' }, 20), 500), /Cowork open timed out\./);
 await new Promise(resolve => setTimeout(resolve, 5));
 assert.deepEqual(calls, [['open', { sessionId: 'cw-1', turnId: 'turn-1', cwd: '/work' }], ['close', { sessionId: 'cw-1', turnId: 'turn-1' }]]);
 await assert.rejects(within(host.request('send', { sessionId: 'cw-1' }, 20), 500), /Cowork send timed out\./);
 assert.deepEqual(calls.map(call => call[0]), ['open', 'close', 'send']);
});
test('what a timed-out call answers later is dropped, and a call that answers in time keeps its result and error', async () => {
 let late;
 const host = new CoworkMainHost({ load: async () => ({ createCoworkRuntime: () => ({ dispatch: method => method === 'boot' ? Promise.resolve('booted')
   : method === 'send' ? Promise.reject('guest refused') : new Promise((_, reject) => { late = reject; }) }) }) });
 assert.equal(await host.request('boot', {}, 1000), 'booted');
 await assert.rejects(host.request('send', {}, 1000), /^Error: guest refused$/);
 await assert.rejects(within(host.request('interrupt', {}, 20), 500), /Cowork interrupt timed out\./);
 late(new Error('Cowork launch cancelled.')); await new Promise(resolve => setTimeout(resolve, 5));
});
