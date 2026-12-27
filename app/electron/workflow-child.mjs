// A dedicated Node process owns the vendor runtime and its Codex connection.
import fs from 'node:fs/promises';
import {commandDescription} from '../src/command-summary.mjs';
import {runHarnessWorkflow} from './workflow-harness.mjs';
import path from 'node:path';
import os from 'node:os';
import {runWorkflowSource,parseClaudeWorkflowScript} from '../third-party/codex-workflows-runner/src/runWorkflow.js';
import {Journal} from '../third-party/codex-workflows-runner/src/journal.js';
import {codexAgent,getClient,shutdownClient,antiStallEnabled} from '../third-party/codex-workflows-runner/src/codexAgent.js';
import {startCodexSession} from '../third-party/codex-workflows-runner/src/codexSession.js';
import {joinSharedBudget} from '../third-party/codex-workflows-runner/src/shared-budget.js';
import {outputSpent,subscribeMeter} from '../third-party/codex-workflows-runner/src/meter.js';
let finishing=false,runtime,scriptFailure,outputText,activeClient=null,started=false,heartbeatTimer=null,lastTickAt=Date.now(),lastWakeHandledAt=0,lastEventAt=Date.now();
const HEARTBEAT_INTERVAL_MS=10_000,CLOCK_JUMP_THRESHOLD_MS=25_000,WAKE_DEBOUNCE_MS=5_000;
// W14-code r5 cleanup R5DC-03 (E95): no pause / member control messages any more; the service's member / pause entry
// points left with the host run card's controls (the official Tasks card has Stop only, which ends the process).
const send=event=>{lastEventAt=Date.now();if(process.connected)process.send({event,at:lastEventAt});};
// Wake / anti-stall handler: notifies active runtime & app-server client so half-open sockets after lid-close / sleep
// fail fast and retry instead of hanging forever, and probes the app-server stdio pipe for liveness.
function handleWake(source,sleptMs=0){
 if(finishing||!antiStallEnabled())return;
 const now=Date.now();
 if(now-lastWakeHandledAt<WAKE_DEBOUNCE_MS)return;
 lastWakeHandledAt=now;
 send({type:'log',message:`System woke from sleep (${source}${sleptMs>0?`, ~${Math.round(sleptMs/1000)}s`:''}) — checking workflow agents and connection health.`});
 const info={source,sleptMs,at:now};
 try{runtime?.notifyWake?.(info);}catch{}
 try{activeClient?.notifyWake?.(info);}catch{}
 if(activeClient&&typeof activeClient.probeHealth==='function'){
  void activeClient.probeHealth(15_000).catch(()=>{});
 }
}
function startHeartbeat(){
 if(heartbeatTimer)return;
 lastTickAt=Date.now();
 heartbeatTimer=setInterval(()=>{
  const now=Date.now(),gap=now-lastTickAt;
  lastTickAt=now;
  if(gap>=CLOCK_JUMP_THRESHOLD_MS)handleWake('clock-jump',gap);
  if(process.connected)try{process.send({heartbeat:true,at:now,lastEventAt});}catch{}
 },HEARTBEAT_INTERVAL_MS);
 heartbeatTimer.unref?.();
}
// A stop cancels the run first (interrupts turns, removes clean worktrees, closes sessions), then the app-server goes.
// It tells the service a cancel is under way, so the force-kill waits (bounded) for it to finish.
// The run's last messages (its result or failure, the events before it) may still be queued on the IPC pipe: exiting
// then drops them, and a finished run is recorded as failed ("Runner exited (0)"). One more message with a callback
// waits for everything sent before it (bounded; nothing to wait for once the app is gone).
const flushed=()=>new Promise(resolve=>{if(!process.connected){resolve();return;}const timer=setTimeout(resolve,2000);try{process.send({flushed:true},()=>{clearTimeout(timer);resolve();});}catch{clearTimeout(timer);resolve();}});
async function close(code){if(finishing)return;finishing=true;if(heartbeatTimer){clearInterval(heartbeatTimer);heartbeatTimer=null;}try{if(code!==0&&runtime?.cancel){if(process.connected)process.send({stopping:true});await runtime.cancel();}}catch{}try{await shutdownClient();}catch{}try{await flushed();}finally{process.exit(code);}}
async function publishResult(directory,result,outputFile){
 const encoded=JSON.stringify(result);
 if(outputFile)await fs.copyFile(outputFile,path.join(directory,'result.json'));
 // A hosted engine's outputFile is optional: without one, record the value itself ('' for undefined).
 else await fs.writeFile(path.join(directory,'result.json'),outputText??encoded??'',{mode:0o600,flush:true});
 send({type:'result',...(encoded===undefined?{}:{result:encoded.length<65536?result:null})});
}
process.once('SIGTERM',()=>void close(143));process.once('disconnect',()=>void close(143));
process.on('message',async msg=>{
 if(msg&&msg.type==='power'){
  if(msg.event==='resume'||msg.event==='unlock-screen')handleWake(msg.event,Number.isFinite(msg.sleptMs)?msg.sleptMs:0);
  return;
 }
 if(started)return;
 started=true;
 const options=msg;
 startHeartbeat();
 try{
  process.chdir(options.cwd);
  // Refuse malformed scripts before starting either provider connection.
  const {meta}=parseClaudeWorkflowScript(options.source);send({type:'metadata',name:meta.name,title:meta.title,description:meta.description});
  await fs.writeFile(path.join(options.directory,'result.json'),'',{mode:0o600,flush:true});
  const journal=new Journal(path.join(options.directory,'journal.jsonl'),{reuse:options.resume});await journal.load();
  const sharedBudget=options.budgetPool?joinSharedBudget(options.budgetPool):undefined;
  if(sharedBudget){const baseline=outputSpent();subscribeMeter(()=>sharedBudget.record(Math.max(0,outputSpent()-baseline)));}
  // commandArgs: the core's arguments (the DeepSeek bridge script + app-server --stdio); absent = the runner's Codex default.
  const clientOptions={command:options.command,...(Array.isArray(options.commandArgs)?{args:options.commandArgs}:{}),clientInfo:{name:'code-desktop-workflows',title:'OpenClaude Desktop',version:options.version}};
  if(!options.plan){
   const client=await getClient(clientOptions);activeClient=client;send({type:'connection',pid:client.pid});
   // W14-code r5 gen-final-5 (R5DC-03 residue): no pause / member control reaches a run any more, so no 'pausable' event.
   const hosted=await runHarnessWorkflow(client,options,send,value=>{runtime=value;});
   if(hosted.supported){await publishResult(options.directory,hosted.value,hosted.outputFile);await close(0);return;}
   if(options.requiresHostedResume)throw new Error('The selected core cannot resume this core-hosted workflow.');
  }
  // The access comes from the session's Mode at launch (permission-policy.mjs workflowAccess);
  // script options cannot raise it. Agents never ask (approvalPolicy never): the Mode chose already.
  const sandbox=['workspace-write','danger-full-access'].includes(options.access)?options.access:'read-only';
  // The launch model is the default; a per-call opts.model wins (as in Claude Code).
  // Workflow agents' model (Claude Code 2.1.280): opts.model, else CLAUDE_CODE_SUBAGENT_MODEL (unless "inherit"), else
  // the session's. CLAUDE_CODE_SUBAGENT_MODEL_FORCE (on its own too) ignores opts.model: every agent runs on
  // CLAUDE_CODE_SUBAGENT_MODEL when it is set, else on the session's model.
  const subagentModel=typeof process.env.CLAUDE_CODE_SUBAGENT_MODEL==='string'&&process.env.CLAUDE_CODE_SUBAGENT_MODEL.trim()&&process.env.CLAUDE_CODE_SUBAGENT_MODEL.trim()!=='inherit'?process.env.CLAUDE_CODE_SUBAGENT_MODEL.trim():null;
  const forced=['1','true','yes','on'].includes(String(process.env.CLAUDE_CODE_SUBAGENT_MODEL_FORCE??'').trim().toLowerCase());
  const nameOnly=['1','true','yes','on'].includes(String(process.env.CLAUDE_WORKFLOW_NAME_ONLY??'').trim().toLowerCase());
  const {NAME_ONLY_SCRIPT_PATH}=nameOnly?await import('./workflow-tool-model.mjs'):{};
  const pinned=forced?subagentModel??(typeof options.model==='string'&&options.model?options.model:null):null;
  if(forced)send({type:'log',message:`CLAUDE_CODE_SUBAGENT_MODEL_FORCE is set: workflow agents run on ${pinned??'the session’s model'}, whatever model a script names.`});
  // A forced run with no model to pin to drops a script's opts.model, so the agent runs on the core's default.
  // userRelay: the user request that triggered a model-started run (Claude's provenance relay), the host's only: a
  // script's own opts never set it.
  const controlled=opts=>{const out={...opts,cwd:options.cwd,sandbox,clientOptions};if(forced&&!pinned)delete out.model;delete out.userRelay;if(typeof options.userRequest==='string'&&options.userRequest.trim())out.userRelay=options.userRequest;return out;};
  const result=await runWorkflowSource(options.source,{
   onRuntime:value=>{runtime=value;},onOutput:text=>{outputText=text;},
   args:options.args,plan:options.plan,journal,defaultModel:subagentModel??options.model,ignoreRequestedModel:forced,...(pinned?{pinnedModel:pinned}:{}),
   // budget.total: the token target of the user's "+500k" directive in the turn that started the run (model runs only).
   ...(Number.isSafeInteger(options.budgetTotal)&&options.budgetTotal>0?{budgetTotal:options.budgetTotal}:{}),
   // What that turn's main model already spent (Claude's budget.spent() is the turn's output tokens, not only the run's).
   ...(Number.isSafeInteger(options.budgetSpent)&&options.budgetSpent>0?{budgetSpentBefore:options.budgetSpent}:{}),
   ...(sharedBudget?{sharedBudget}:{}),
   // structuredOutput false (a core without outputSchema / dynamic tools): schema agents ask for JSON (runner jsonAgent.js).
   defaults:{cwd:options.cwd,sandbox,effort:options.effort,clientOptions,...(options.structuredOutput===false||options.structuredOutput==='outputSchema'?{structuredOutput:options.structuredOutput}:{}),...(typeof options.runId==='string'?{runId:options.runId}:{})},
   runAgent:Object.assign((prompt,opts)=>codexAgent(prompt,{...controlled(opts),commandDescription}),{preflight:opts=>codexAgent.preflight(controlled(opts))}),
   startSession:opts=>startCodexSession(controlled(opts)),
   onPhase:(title,phase)=>send({type:'phase',title,...phase}),onEvent:send,
   onProgress:(label,text,id)=>send({type:'progress',id,label}),
   onLog:message=>send({type:'log',message:String(message)}),
   onFailure:message=>{scriptFailure=message;},
   // A parallel/pipeline slot or nested workflow that failed: the run's <failures> (Claude getFailures()).
   onSlotFailure:message=>send({type:'slot-failure',message:String(message).slice(0,2000)}),
   onAgentPlan:agent=>send({type:'plan-agent',...agent}),
   // workflow('name') resolves like the Workflow tool's name (Claude Code): a saved workflow's meta.name in the project's
   // .claude/workflows (up to the git root, nearest wins) or ~/.claude/workflows, with Claude's "Available: …" error.
   // CLAUDE_WORKFLOW_NAME_ONLY: only bundled workflows (none in OpenClaude Desktop) and no workflow({scriptPath}).
   ...(nameOnly?{allowScriptPath:false,scriptPathRefusal:NAME_ONLY_SCRIPT_PATH}:{}),
   resolveWorkflow:async name=>{const {findSavedWorkflow}=await import('./workflow-tool-model.mjs');const found=findSavedWorkflow({cwd:options.cwd,home:os.homedir(),name,nameOnly,folders:Array.isArray(options.workflowFolders)?options.workflowFolders:[]});if(!found.workflow)throw new Error(`workflow('${name}'): no workflow with that name. ${found.error.replace(/^Workflow "[^"]*" not found\. /,'')}`);return found.workflow.filePath;},
  });
  await publishResult(options.directory,result);await close(0);
 }catch(error){send({type:'failure',error:scriptFailure??String(error?.message??error)});await close(1);}
});
