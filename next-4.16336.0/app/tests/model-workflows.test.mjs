import test from 'node:test';
import assert from 'node:assert/strict';
import {isModelWorkflow,modelWorkflowRuns,withModelWorkflowRows,workflowTask,workflowKey} from '../src/model-workflow-model.mjs';
import {workflowPhases} from '../src/workflow-progress-model.mjs';
import {emptyState,reduce} from '../src/state.js';

// A workflow tool item as the DeepSeek core sends it (harness workflows.js).
const run={id:'r1',source:'model',callId:'w1',runId:'r1',name:'audit',description:'Audit files',status:'running',startedAt:1000,sequence:4,
  workflowProgress:[{type:'workflow_phase',index:0,title:'Scan'},{type:'workflow_agent',index:0,id:'1',label:'scan a',state:'progress',phaseIndex:0,phaseTitle:'Scan',startedAt:1100,lastProgressAt:1100}],usage:{totalTokens:0}};
const items=[{id:'u1',type:'userMessage',turnId:'t1'},{id:'w1',type:'dynamicToolCall',tool:'workflow',status:'inProgress',turnId:'t1',workflowRun:run},{id:'x',type:'dynamicToolCall',tool:'set_goal',turnId:'t1'}];

test('model-started runs become Tasks pane workflow tasks of their session',()=>{
  const runs=modelWorkflowRuns(items,'thread-1');
  assert.equal(runs.length,1);
  assert.equal(runs[0].threadId,'thread-1');
  assert.equal(runs[0].itemId,'w1');
  assert.ok(isModelWorkflow(runs[0]));
  assert.ok(!isModelWorkflow({id:'local',status:'running'}));
  assert.deepEqual(workflowTask(runs[0]),{id:'workflow:item:w1',kind:'workflow',status:'running',description:'Audit files',startedAt:1000,completedAt:undefined,run:runs[0]});
  // The core's run shape is the one the shared progress model reads.
  assert.deepEqual(workflowPhases(runs[0],1200).map(p=>[p.title,p.status,p.agents.length]),[['Scan','running',1]]);
});

test('a workflow tool item renders as its run row, keeping its turn',()=>{
  const rows=withModelWorkflowRows(items);
  assert.deepEqual(rows[1],{id:'w1',turnId:'t1',workflowRun:run});
  assert.equal(rows[0],items[0]);
  assert.equal(rows[2],items[2]);
  assert.deepEqual(withModelWorkflowRows(undefined),[]);
  // A run the core has not named yet is still addressable by its call id.
  assert.equal(modelWorkflowRuns([{id:'w2',workflowRun:{...run,id:'call-w2'}}],'t')[0].id,'call-w2');
});

test('/workflow agents take the access of the session Mode they were launched in',async()=>{
  const {workflowAccess}=await import('../electron/permission-policy.mjs');
  assert.equal(workflowAccess({permission:'auto'}),'workspace-write');
  assert.equal(workflowAccess({permission:'acceptEdits'}),'workspace-write');
  assert.equal(workflowAccess({permission:'bypass'}),'danger-full-access');
  assert.equal(workflowAccess({permission:'plan'}),'read-only');
  assert.equal(workflowAccess({permission:'ask'}),'read-only','Ask has no approval card for workflow agents');
  assert.equal(workflowAccess({permission:'bypass',mode:'chat'}),'read-only');
  assert.equal(workflowAccess({permission:'root'}),'read-only');
  assert.equal(workflowAccess(),'workspace-write','the default Mode (Auto) edits files');
});

test('a model run keeps its Tasks pane identity when the core renames it (call id → run/attempt id)',()=>{
  const before=modelWorkflowRuns([{id:'w9',workflowRun:{...run,id:'call-w9',runId:null}}],'t')[0];
  const after=modelWorkflowRuns([{id:'w9',workflowRun:{...run,id:'attempt-7',runId:'r9',attemptId:'attempt-7'}}],'t')[0];
  assert.equal(workflowTask(before).id,workflowTask(after).id);
  // The transcript row focuses the same task the card renders.
  assert.equal('workflow:'+workflowKey({...run,id:'call-w9',itemId:'w9'}),workflowTask(after).id);
  // Local /workflow runs keep their own run id.
  assert.equal(workflowTask({id:'local-1',status:'running'}).id,'workflow:local-1');
});

// W14-code r4 ct-feed R4T-08b (E95): the Tasks pane's run is the desktop's N$ card, which has no member Retry / Skip.
test('the member Retry / Skip gate went with the host card',async()=>{
  assert.equal('workflowMemberControls' in await import('../src/model-workflow-model.mjs'),false);
});

// BUG-02 (R-02): turn/completed and disconnect settle non-background item.workflowRun; modelWorkflowRuns never leaves ghost Running on disconnected or settled items.
test('BUG-02: turn/completed settles non-background workflowRun and leaves background runs untouched',()=>{
  const fg={id:'w-fg',type:'dynamicToolCall',tool:'workflow',status:'inProgress',turnId:'t1',workflowRun:{...run,id:'r-fg',background:false}};
  const bg={id:'w-bg',type:'dynamicToolCall',tool:'workflow',status:'inProgress',turnId:'t1',workflowRun:{...run,id:'r-bg',background:true}};
  let s={...emptyState,active:{P:'t1'},items:{P:[fg,bg]}};
  s=reduce(s,{event:{kind:'notification',method:'turn/completed',params:{threadId:'P',turn:{id:'t1',status:'interrupted'}}}});
  const settledFg=s.items.P.find(i=>i.id==='w-fg').workflowRun;
  const untouchedBg=s.items.P.find(i=>i.id==='w-bg').workflowRun;
  assert.equal(settledFg.status,'stopped');
  assert.equal(Number.isFinite(settledFg.completedAt),true);
  assert.equal(Number.isFinite(settledFg.durationMs),true);
  assert.equal(settledFg.workflowProgress.find(e=>e.type==='workflow_agent').state,'error');
  assert.equal(untouchedBg.status,'running','background workflow survives turn/completed');

  // Clean completion settles progress agents to done.
  let clean={...emptyState,active:{P:'t2'},items:{P:[{...fg,turnId:'t2'}]}};
  clean=reduce(clean,{event:{kind:'notification',method:'turn/completed',params:{threadId:'P',turn:{id:'t2',status:'completed'}}}});
  const doneRun=clean.items.P[0].workflowRun;
  assert.equal(doneRun.status,'completed');
  assert.equal(doneRun.workflowProgress.find(e=>e.type==='workflow_agent').state,'done');
});

test('BUG-02 / RAIL-04: disconnect and settled item statuses converge modelWorkflowRuns and withModelWorkflowRows without ghost Running',()=>{
  const fg={id:'w-fg',type:'dynamicToolCall',tool:'workflow',status:'completed',turnId:'t1',workflowRun:{...run,id:'r-fg'}};
  const bg={id:'w-bg',type:'dynamicToolCall',tool:'workflow',status:'inProgress',turnId:'t1',workflowRun:{...run,id:'r-bg',background:true}};
  // On disconnect, state.js marks both foreground and in-process background running workflow items with connectionInterrupted.
  let s={...emptyState,active:{P:'t1'},items:{P:[{...fg,status:'inProgress'},bg]}};
  s=reduce(s,{event:{kind:'connection',connected:false}});
  const afterDisconnect=modelWorkflowRuns(s.items.P,'P',{connected:true});
  const rowsAfterDisconnect=withModelWorkflowRows(s.items.P,{connected:true});
  assert.equal(afterDisconnect.find(r=>r.id==='r-fg').status,'stopped','connectionInterrupted stops non-background workflow even after reconnect');
  assert.equal(afterDisconnect.find(r=>r.id==='r-bg').status,'stopped','in-process background workflow is also stopped by disconnect');
  assert.equal(rowsAfterDisconnect.find(r=>r.id==='w-fg').workflowRun.status,'stopped','transcript card matches Tasks/Rail after disconnect');
  assert.equal(rowsAfterDisconnect.find(r=>r.id==='w-bg').workflowRun.status,'stopped','transcript card stops background workflow after disconnect');

  // Settled parent item statuses (completed / failed / interrupted) converge stale running foreground workflowRun, while background survives root turn completion.
  assert.equal(modelWorkflowRuns([fg],'P')[0].status,'completed');
  assert.equal(modelWorkflowRuns([{...fg,status:'failed'}],'P')[0].status,'failed');
  assert.equal(modelWorkflowRuns([{...fg,status:'interrupted'}],'P')[0].status,'stopped');
  assert.equal(modelWorkflowRuns([{...bg,status:'completed'}],'P')[0].status,'running','background workflow survives root turn completion while connected');
  // Disconnected view converges both foreground and background running workflowRun to stopped across both views.
  assert.equal(modelWorkflowRuns([{...fg,status:'inProgress'}],'P',{connected:false})[0].status,'stopped');
  assert.equal(modelWorkflowRuns([bg],'P',{connected:false})[0].status,'stopped');
  assert.equal(withModelWorkflowRows([bg],{connected:false})[0].workflowRun.status,'stopped');
});
