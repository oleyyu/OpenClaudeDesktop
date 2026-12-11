// ui-bugcheck account-usage-3: a sign-out notice from one core (OpenCode: "Claude Code itself stays signed in…")
// must not survive a cold core switch (connection lost → new client → refresh) or an explicit Refresh on the new core.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {createAccountOperations}=createRequire(import.meta.url)('../electron/account-operations.cjs');
const NOTICE='Claude Code itself stays signed in: run `claude auth logout` in a terminal to sign out of your Claude account.';
test('a cold core switch clears the previous core\'s sign-out notice',async()=>{
  const states=[];
  const opencode={start:async()=>{},request:async method=>method==='account/logout'?{codeDesktop:{notice:NOTICE}}:{account:null,requiresOpenaiAuth:true}};
  const codex={start:async()=>{},request:async()=>({account:{type:'chatgpt',email:'a@example.test'},requiresOpenaiAuth:true})};
  let client=opencode;
  const ops=createAccountOperations({getClient:()=>client,openExternal:async()=>{},onState:s=>states.push(s),onAccount:()=>{}});
  await ops.run({operation:'logout',confirmed:true,provider:'claude-agent'});
  assert.equal(ops.snapshot().notice,NOTICE);
  // main.cjs cold switch: disconnect event, new client, connect() → refresh(owner).
  ops.observe({kind:'connection',connected:false});
  assert.equal(ops.snapshot().notice,'');
  assert.equal(states.at(-1).notice,'');
  client=codex;await ops.refresh(codex);
  await ops.run({operation:'refresh'});
  assert.equal(ops.snapshot().notice,'');
  assert.equal(ops.snapshot().phase,'idle');
  assert.equal(ops.accountSnapshot().account.type,'chatgpt');
});
