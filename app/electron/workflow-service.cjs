const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{fork}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const i18n=require('./i18n/index.mjs');
const {coreSupports}=require('./core-registry.mjs');
const {electronNodeBinary}=require('./electron-node.cjs');
const {killTree,windowsSpawn,getEnvValue,setEnvKey,deleteEnvKey,normalizeWinEnv}=require('./process-tree.cjs');
const {expandHomePath,remotePathRefused,renameSyncRetry}=require('./fs-paths.cjs');
// The runner's own default core arguments (appServerClient.js connect), spelled out when Windows rewrites the command.
const RUNNER_DEFAULT_ARGS=['app-server','--listen','stdio://'];
// Thrown copy reaches the renderer as is: translate it here (the coreError pattern, codex.cjs).
const fail=source=>new Error(i18n.t(source));
// A stop first lets the runner cancel (core stop + release, interrupted turns, worktree cleanup):
// SIGKILL after STOP_KILL_MS, or STOP_GRACE_MS once the runner says a cancel is under way.
const STOP_KILL_MS=1500,STOP_GRACE_MS=8000;
// A model-started run that OpenClaude Desktop's quit (or a crash) ended: <run>/orphaned.json {delivered} until its
// orphaned-workflow <task-notification> reached the model (workflow-tool-service.cjs turnStart; Claude Code 2.1.280
// reports background workflows orphaned by the previous process exit on resume). Written once per run.
const ORPHAN_FILE='orphaned.json';
const noticeFilePattern=/^completion-(w[a-z0-9]{8})\.json$/;
// Run ids: Claude Code's wf_<12 characters of a UUID> (workflow-tool-model.mjs newRunId); older runs kept a UUID.
const idPattern=/^(?:[a-f0-9-]{36}|wf_[a-z0-9-]{6,})$/;
// Never handed to the runner's own core: one nesting level, so workflow agents never get OpenClaude Desktop's Workflow tool.
const AGENT_TOOLS_ENV=['CODE_DESKTOP_AGENT_TOOLS_SOCKET','CODE_DESKTOP_AGENT_TOOLS_TOKEN','CODE_DESKTOP_AGENT_TOOLS_SERVER','CODE_DESKTOP_AGENT_SESSION'];
// Loaded only for a saved-workflow lookup or a save (it parses scripts), never on the way to starting a run.
let toolModelLoad=null;const toolModel=()=>toolModelLoad??=import(pathToFileURL(path.join(__dirname,'workflow-tool-model.mjs')).href);
// The app-server the workflow runner spawns, from codex.cjs resolveCore(): the
// DeepSeek bridge is a Node script that takes `app-server --stdio` (it drops
// both); a Codex binary keeps the runner's default arguments unless Settings ›
// Models gave it `-c` overrides (then `app-server --stdio` plus those). env: the
// core's own environment (a custom endpoint's key; undefined drops a variable).
// An explicit override binary (CODE_DESKTOP_WORKFLOW_BINARY) wins.
// workflowScripts: whether the core's engine runs launcher scripts (core-registry capability;
// workflow-harness.mjs probes codeDesktop/diagnostics only then). Unknown (an override binary): undefined, probed.
function workflowCoreCommand(core,override){
 if(override)return {command:override};
 const scripts=core?.kind&&core.kind!=='override'?{workflowScripts:coreSupports(core.kind,'workflowScripts')}:{};
 const launch=workflowLaunch(core);return {...launch,...scripts};
}
function workflowLaunch(core){
 // serverArgs: a native Extension Pack agent's own server arguments (codex.cjs nativeCore), else `app-server --stdio`.
 const server=Array.isArray(core?.serverArgs)?core.serverArgs:['app-server','--stdio'];
 if(core?.prefix?.length)return {command:core.command,args:[...core.prefix,...server],...(core.env?{env:core.env}:{})};
 if(core?.args?.length||core?.env||core?.serverArgs)return {command:core.command,args:[...server,...(core.args||[])],...(core.env?{env:core.env}:{})};
 return {command:core?.command};
}
// args: the app-server's own arguments (commandArgs in the child message;
// `args` there are the workflow script's arguments). env: merged into the
// runner child's environment, which its app-server inherits. core: a getter for
// {command,args,env} read at each start, so a core switch or provider change applies.
// enabled(): Dynamic workflows on (prefs/workflow-settings.mjs resolveWorkflowSettings; default: unless turned off).
// runnerEnv(): the variables the runner child reads (workflowRunnerEnv: concurrency, retries, stagger, provenance,
// workflow agents' model). onSettled(run): a run finished (the Workflow tool's notification). home: for saved workflows.
// workflowFolders(): the running core's own saved-workflow folders (descriptor workflowFolders, Qwen's .qwen/workflows),
// read and written beside .claude/workflows.
// Windows (platform 'win32'): no process groups or POSIX signals. The runner is not detached (a detached process has no
// console, so every program it starts would open a console window of its own) and runs hidden (windowsHide); a stop
// closes its IPC channel, which it treats as SIGTERM (workflow-child.mjs 'disconnect': cancel, stop its core, exit),
// and what is left after the grace ends as a tree (taskkill /T /F). The runner can't say "stopping" over a closed
// channel, so the longer grace applies from the start.
function createWorkflowService({root,getConfig,emit,command:fixedCommand,args:fixedArgs,env:fixedEnv,core:currentCore,version,spawn=fork,enabled,runnerEnv=()=>({}),onSettled=()=>{},home=require('node:os').homedir(),workflowFolders=()=>[],platform=process.platform,killProcessTree=killTree,execPath=process.execPath,spawnCommand=windowsSpawn}){
 const windows=platform==='win32';
 // This app's own executable as the core's Node (codex.cjs bundledNode: Windows without an installed Node).
 // It must run as Node (codex.cjs sets ELECTRON_RUN_AS_NODE for the same launch), or it starts a second OpenClaude Desktop
 // that the single-instance lock ends at once. Windows only; paths compare case-insensitively there.
 const appExecutable=command=>{if(!windows||typeof command!=='string'||!command||typeof execPath!=='string'||!execPath)return false;
  return path.win32.normalize(command).toLowerCase()===path.win32.normalize(execPath).toLowerCase();};
 const folders=()=>{try{const value=workflowFolders();return Array.isArray(value)?value:[];}catch{return [];}};
 const running=new Map(),runs=new Map(),recoveredNotices=new Map();let disposed=false;
 const workflowsOn=()=>typeof enabled==='function'?enabled():getConfig().dynamicWorkflows!==false;
 fs.mkdirSync(root,{recursive:true});
 const model=import(pathToFileURL(path.join(__dirname,'../src/workflow-progress-model.mjs')).href);
 const markOrphan=id=>{try{fs.writeFileSync(path.join(root,id,ORPHAN_FILE),JSON.stringify({delivered:false}),{flag:'wx',mode:0o600});}catch{}};
 const persist=run=>{const dest=path.join(root,run.id,'meta.json'),tmp=`${dest}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;try{fs.writeFileSync(tmp,JSON.stringify(run));renameSyncRetry(tmp,dest,{platform});}catch(error){try{fs.rmSync(tmp,{force:true});}catch{}throw error;}};
 const ready=(async()=>{const {workflowEvent}=await model;for(const id of fs.readdirSync(root)){if(!idPattern.test(id))continue;try{
   const directory=path.join(root,id),origin=path.join(directory,'origin.json');let run=JSON.parse(fs.readFileSync(fs.existsSync(origin)?origin:path.join(directory,'meta.json'),'utf8'));
   if(run.id!==id||typeof run.threadId!=='string')continue;
   if(fs.existsSync(origin)){try{for(const line of fs.readFileSync(path.join(directory,'events.jsonl'),'utf8').split('\n')){if(!line)continue;let entry;try{entry=JSON.parse(line);}catch{break;}if(entry.sequence!==run.sequence+1||!Number.isFinite(entry.at))break;run=workflowEvent(run,entry.event,entry.at);}}catch{}}
   if(run.status==='running'){run=workflowEvent(run,{type:'settled',status:'failed',recovered:true,error:'The workflow runner is no longer connected. Its exit time is unknown.'},Date.now());persist(run);if(run.origin==='tool')markOrphan(id);}
   runs.set(id,run);
   for(const name of fs.readdirSync(directory)){
    if(!noticeFilePattern.test(name))continue;
    const file=path.join(directory,name);
    try{
     const text=JSON.parse(fs.readFileSync(file,'utf8'));
     if(typeof text==='string')recoveredNotices.set(file,{threadId:run.threadId,text});
    }catch{}
   }
  }catch{}}})();
 async function list(threadId){await ready;return [...runs.values()].filter(r=>r.threadId===threadId).sort((a,b)=>a.startedAt-b.startedAt);}
 function trusted(id){if(!idPattern.test(id)||!runs.has(id))throw fail('Unknown workflow.');const run=runs.get(id);if(!getConfig().threadIds.includes(run.threadId))throw fail('Unknown session.');return run;}
 // source: an inline script (the Workflow tool), persisted at `file` by the caller; else `file` is read. origin 'tool': the
 // model started it (its notification goes back to the model); taskId/toolUseId/scriptPath: what the tool reported.
 // No per-app limit on concurrent runs (as in Claude Code). structuredOutput false: the core has no outputSchema/dynamic tools.
 async function startRun({threadId,file,source:inline,args,plan=false,access='read-only',resumeId,model:chosenModel,effort,cwd:requestedCwd,after,runId,origin='user',taskId,toolUseId,scriptPath,persistScript,structuredOutput,engine,userRequest,budgetTotal,budgetSpent,budgetPool}){
  await ready;if(disposed)throw fail('Application is closing.');const config=getConfig();
  if(!workflowsOn())throw fail('Dynamic workflows are disabled.');
  if(!config.threadIds.includes(threadId))throw fail('Choose a session before starting a workflow.');
  // args: the script's global, verbatim — undefined when none were given (Claude Code: `args ?? default` works).
  if(args!==undefined&&JSON.stringify(args)===undefined)throw fail('Workflow arguments must be JSON.');
  if(!['read-only','workspace-write','danger-full-access'].includes(access))throw fail('Choose a valid workflow access.');
  if(requestedCwd&&remotePathRefused(requestedCwd,{base:config.cwd,roots:[config.cwd,home].filter(Boolean),platform}))throw fail('Select a workflow file on this computer.');
  const cwd=fs.realpathSync(requestedCwd||config.cwd);
  if(typeof file!== 'string'||!file.trim())throw fail('Choose a workflow file.');
  // A bare name is a saved workflow: its meta.name in ~/.claude/workflows or a project .claude/workflows (nearest
  // wins, Claude Code's lookup), else a file of that name there (older launchers).
  // CLAUDE_WORKFLOW_NAME_ONLY: no saved workflow counts as named (only bundled ones would, and there are none).
  if(typeof inline!=='string'&&!/[\\/]/.test(file)&&! /\.(?:m?js|cjs)$/.test(file)){const {findSavedWorkflow}=await toolModel();const nameOnly=(()=>{try{return runnerEnv()?.CLAUDE_WORKFLOW_NAME_ONLY==='1';}catch{return false;}})();const saved=findSavedWorkflow({cwd,home,name:file,nameOnly,folders:folders()});
   if(saved.workflow)file=saved.workflow.filePath;
   else if(nameOnly)throw new Error(saved.error);
   else{const dirs=[path.join(cwd,'.claude/workflows'),path.join(home,'.claude/workflows')];const match=dirs.flatMap(dir=>[file+'.js',file+'.workflow.js',file+'.mjs'].map(name=>path.join(dir,name))).find(f=>fs.existsSync(f));if(!match)throw new Error(saved.error);file=match;}}
  // Windows: the model names this file; a UNC/device path is refused before realpath/write contacts that host.
  const expandedFile=typeof inline==='string'?file:expandHomePath(file,{home,platform});
  if(remotePathRefused(expandedFile,{base:cwd,roots:[cwd,home,root,path.dirname(root)].filter(Boolean),platform}))throw fail('Select a workflow file on this computer.');
  const script=typeof inline==='string'?path.resolve(cwd,expandedFile):fs.realpathSync(path.resolve(cwd,expandedFile));
  const [{workflowEvent},{MAX_SCRIPT_BYTES}]=await Promise.all([model,toolModel()]);
  if(disposed)throw fail('Application is closing.');
  const stat=typeof inline==='string'?null:fs.statSync(script);
  if(stat&&(!stat.isFile()||!/\.(?:m?js|cjs)$/.test(script)||stat.size>MAX_SCRIPT_BYTES))
   throw fail('Select a JavaScript workflow no larger than 512 KB.');
  const source=typeof inline==='string'?inline:fs.readFileSync(script,'utf8');
  if(Buffer.byteLength(source,'utf8')>MAX_SCRIPT_BYTES)throw fail('Select a JavaScript workflow no larger than 512 KB.');
  // A resume continues the same run (Claude Code: resumeFromRunId is the run id and its transcript folder): its journal
  // replays unchanged authored agent() calls even when the host model, effort, Mode or folder has changed. Refused only for another session's run, a run still running, or one with no journal — before anything
  // is written.
  const launch=typeof currentCore==='function'?currentCore({threadId,access,cwd})||{}:{command:fixedCommand,args:fixedArgs,env:fixedEnv};
  const scripts=engine==='codeDesktop'?{workflowScripts:false}:typeof launch.workflowScripts==='boolean'?{workflowScripts:launch.workflowScripts}:{};
  let previous, requiresHostedResume=false;
  if(resumeId){previous=trusted(resumeId);if(previous.threadId!==threadId)throw fail('Unknown workflow.');
   if(previous.status==='running'||running.has(resumeId))throw new Error(i18n.t('Workflow {id} is still running. Stop it first in the Tasks pane before resuming.',{id:resumeId}));
   const files=path.join(root,resumeId);
   requiresHostedResume=!fs.existsSync(path.join(files,'journal.jsonl'));
   if(requiresHostedResume&&
      (origin==='tool'||scripts.workflowScripts===false||plan||!fs.existsSync(path.join(files,'engine.json'))))throw new Error(i18n.t('No journal found for workflow run {id}, so there is nothing to resume. To run the workflow from the start, call Workflow again without resumeFromRunId.',{id:resumeId}));}
  if(args===undefined)args=previous?.args;
  const hash=crypto.createHash('sha256').update(source).update(args===undefined?'':JSON.stringify(args)).update(cwd).update(chosenModel||'').update(effort||'').update(access==='read-only'?'':access).digest('hex');
  if(persistScript&&origin==='tool'&&typeof inline==='string'){
   fs.mkdirSync(path.dirname(script),{recursive:true,mode:0o700});
   fs.writeFileSync(script,source,{encoding:'utf8',mode:0o600});
  }
  const id=resumeId?resumeId:typeof runId==='string'&&idPattern.test(runId)&&!runs.has(runId)?runId:`wf_${crypto.randomUUID().slice(0,12)}`,directory=path.join(root,id);fs.mkdirSync(directory,{recursive:!!resumeId});
  // The resumed run's event log starts over (its journal, engine state and agent transcripts stay).
  if(resumeId){fs.writeFileSync(path.join(directory,'events.jsonl'),'');fs.rmSync(path.join(directory,ORPHAN_FILE),{force:true});}
  fs.writeFileSync(path.join(directory,'source.workflow.js'),source);
  fs.writeFileSync(path.join(directory,'result.json'),'',{flag:resumeId?'w':'wx',mode:0o600,flush:true});
  let run={id,threadId,after:typeof after==='string'?after:undefined,identity:hash,file:script,cwd,...(args!==undefined?{args}:{}),model:chosenModel,effort,plan:!!plan,access,description:path.basename(script),status:'running',startedAt:Date.now(),sequence:previous ? (previous.sequence??0)+1 : 0,workflowProgress:[],
   origin:origin==='tool'?'tool':'user',transcriptDir:directory,...(typeof taskId==='string'?{taskId}:{}),...(typeof toolUseId==='string'?{toolUseId}:{}),...(typeof scriptPath==='string'?{scriptPath}:{}),...(resumeId?{resumedFrom:resumeId}:{})};
  fs.writeFileSync(path.join(directory,'origin.json'),JSON.stringify(run));persist(run);runs.set(id,run);emit({kind:'workflow',run});
  // The run's state in memory comes first: a run folder that can't be written (a full disk, a removed data folder)
  // must not throw out of the runner's message / close handlers in the main process, nor keep a finished run from
  // settling (its notification to the model, Stop's answer).
  function record(event,at=Date.now()) {run=workflowEvent(run,event,at);runs.set(id,run);try{fs.appendFileSync(path.join(directory,'events.jsonl'),JSON.stringify({sequence:run.sequence,at,event})+'\n');if(event?.type==='settled'||event?.type==='error'||event?.recovered===true||run.status!=='running')persist(run);}catch(error){console.warn('Workflow run not saved:',error?.message??error);}emit({kind:'workflow',run});}
  if(disposed){record({type:'settled',status:'failed',error:'Application is closing.'});return run;}
  // The core getter learns the run's session and access (a Codex core adds that session's sandbox settings).
  let command=launch.command,commandArgs=launch.args,commandOptions;
  // The Settings values reach the runner as Claude's variables. They are the resolved values (a valid variable in the
  // app's environment already decided them; an invalid one was ignored), so they replace the inherited ones: Settings
  // and the run always agree, and a stray MAX_STRUCTURED_OUTPUT_RETRIES=abc never fails every schema agent.
  // CODE_DESKTOP_WORKFLOW_RUNNER: the runner's own bridge core shares the app bridge's state folder; it keeps its threads,
  // usage and generated config apart (the bridges' runner role), so neither process overwrites the other's files and
  // workflow agents never become the user's sessions.
  const coreRunAsNode=getEnvValue(launch.env,'ELECTRON_RUN_AS_NODE',platform)||appExecutable(command)?{CODE_DESKTOP_CORE_RUN_AS_NODE:'1'}:{};
  const env=(()=>{
   const layers=[launch.env,runnerEnv(),{ELECTRON_RUN_AS_NODE:'1',CODE_DESKTOP_WORKFLOW_RUNNER:'1',...coreRunAsNode}];
   if(!windows)return Object.assign({},process.env,...layers);
   const out=normalizeWinEnv(process.env,platform);
   for(const layer of layers){if(!layer||typeof layer!=='object')continue;for(const [k,v] of Object.entries(layer))setEnvKey(out,k,v,platform);}
   return out;
  })();
  for(const key of AGENT_TOOLS_ENV)deleteEnvKey(env,key,platform);
  // Windows: match codex.cjs withPowerShellBypass so workflow agents can run npm/npx/pnpm/yarn/.ps1 under Restricted policy.
  if(windows&&getEnvValue(env,'PSExecutionPolicyPreference',platform)===undefined)setEnvKey(env,'PSExecutionPolicyPreference','Bypass',platform);
  // Windows: the runner spawns its core with a plain spawn(), which refuses a .cmd (npm's codex.cmd: EINVAL) and finds
  // only .exe on PATH. The core is resolved here as codex.cjs resolves a session's (process-tree.cjs windowsSpawn: PATH ×
  // PATHEXT, a .cmd through cmd.exe /d /s /c), with the environment and folder the runner starts it in; commandOptions
  // (windowsVerbatimArguments, windowsHide) reach its spawn. A name that resolves to nothing is left to report ENOENT.
  if(windows&&typeof command==='string'&&command){const resolved=spawnCommand(command,commandArgs??RUNNER_DEFAULT_ARGS,{env,cwd},{platform});
   if(resolved&&typeof resolved.command==='string'){command=resolved.command;commandArgs=resolved.args;
    const {windowsHide,windowsVerbatimArguments}=resolved.options||{};commandOptions={windowsHide:windowsHide!==false,...(windowsVerbatimArguments?{windowsVerbatimArguments:true}:{})};}}
  const execPath=electronNodeBinary();
  let child;try{child=spawn(path.join(__dirname,'workflow-child.mjs'),[],windows?{cwd,detached:false,windowsHide:true,stdio:['ignore','ignore','pipe','ipc'],env}:{cwd,detached:true,stdio:['ignore','ignore','pipe','ipc'],env,...(execPath!==process.execPath?{execPath}:{})});}catch(error){record({type:'settled',status:'failed',error:error.message});settle();return run;}
  let stderr='',outcome=null,stopRequested=false,quitStop=false,killTimer=null;
  const completion=new Promise(resolve=>{
   child.stderr?.on('data',data=>{stderr=(stderr+data).slice(-8000);});
   child.on('message',message=>{if(message?.stopping){grace();return;}if(!message||!message.event)return;const event=message.event;if(event.type==='result'||event.type==='failure')outcome=event;else{try{record(event,Number.isFinite(message.at)?message.at:Date.now());}catch(error){console.warn('Workflow event not recorded:',error?.message??error);}}});
   // on, not once: a second 'error' (a failed send after a failed spawn) with no listener would throw in the main process.
   child.on('error',error=>{if(outcome?.type!=='result')outcome={type:'failure',error:error.message};});
   // Windows' stop disconnects the IPC channel, after which Node never emits 'close' for the runner: its 'exit' (and the
   // end of stderr, briefly waited for) settles the run there.
   let closed=false;const finished=(code,signal)=>{if(closed)return;closed=true;clearTimeout(killTimer);if(child.pid&&!windows){try{process.kill(-child.pid,'SIGKILL');}catch{}}running.delete(id);const status=stopRequested?'stopped':code===0&&outcome?.type==='result'?'completed':'failed';if(quitStop&&run.origin==='tool')markOrphan(id);
    // Whatever happens while recording it, the run settles: its notification goes out and Stop / quit stop waiting.
    try{record({type:'settled',status,result:outcome?.result,error:status==='stopped'?'Stopped':outcome?.error|| (status==='failed'?`Runner exited (${signal||code}). ${stderr}`:undefined)});}catch(error){console.warn('Workflow settlement not recorded:',error?.message??error);}settle();resolve(run);};
   child.once('close',finished);
   if(windows)child.once('exit',(code,signal)=>{const end=()=>finished(code,signal);if(!child.stderr||child.stderr.destroyed||child.stderr.readableEnded)return end();child.stderr.once('close',end);setTimeout(end,500).unref?.();});
  });
  // SIGTERM the runner only, not its group: its core must stay up to answer the cancel
  // (codeDesktop/workflow/stop, releaseScript, turn/interrupt). The group goes on close or at the deadline.
  const kill=()=>{if(windows){killProcessTree(child.pid,'SIGKILL',{platform});return;}try{process.kill(-child.pid,'SIGKILL');}catch{}};
  let graced=false;const grace=()=>{if(!stopRequested||graced)return;graced=true;clearTimeout(killTimer);killTimer=setTimeout(kill,STOP_GRACE_MS);};
  const stop=()=>{if(stopRequested)return completion;stopRequested=true;
   if(windows){try{if(child.connected)child.disconnect();else kill();}catch{kill();}graced=true;killTimer=setTimeout(kill,STOP_GRACE_MS);return completion;}
   try{process.kill(child.pid,'SIGTERM');}catch{}killTimer=setTimeout(kill,STOP_KILL_MS);return completion;};
  // quit: the app is closing (dispose) — unlike the user's Stop, the model hears about it on the next launch.
  const quit=()=>{if(!stopRequested)quitStop=true;return stop();};
  running.set(id,{stop,quit,completion,pid:child.pid});
  // engine 'codeDesktop': Settings chose OpenClaude Desktop's engine for a core that has its own, so the launcher script is
  // never handed to the core's engine (workflow-harness.mjs); structuredOutput false: schema agents ask for JSON.

  child.send({directory,source,cwd,...(requiresHostedResume?{requiresHostedResume}:{}),...(args!==undefined?{args}:{}),plan:!!plan,access,resume:!!resumeId,model:chosenModel,effort,command,commandArgs,version,runId:id,...scripts,...(commandOptions?{commandOptions}:{}),...(structuredOutput===false||structuredOutput==='outputSchema'?{structuredOutput}:{}),...(typeof userRequest==='string'&&userRequest.trim()?{userRequest}:{}),...(Number.isSafeInteger(budgetTotal)&&budgetTotal>0?{budgetTotal,...(Number.isSafeInteger(budgetSpent)&&budgetSpent>0?{budgetSpent}:{})}:{}),...(budgetPool?{budgetPool}:{}),...(folders().length?{workflowFolders:folders()}:{})});return run;
  function settle(){try{onSettled(run);}catch(error){console.warn('Workflow settle hook failed:',error);}}
 }
 async function start(params){return startRun(params);}
 async function stop(id){await ready;trusted(id);const entry=running.get(id);if(!entry)return {status:'alreadyFinished'};return entry.stop();}
 async function stopSession(threadId){await ready;if(typeof threadId!=='string'||!threadId)return 0;const targets=[];for(const [id,entry] of running)if(runs.get(id)?.threadId===threadId)targets.push(entry.stop());if(!targets.length)return 0;await Promise.allSettled(targets);return targets.length;}
 async function dispose(){disposed=true;await Promise.all([...running.values()].map(r=>r.quit()));}
 // Model-started runs of a session that a quit or crash ended and whose notification the model hasn't had yet.
 async function orphans(threadId){await ready;return [...runs.values()].filter(run=>run.threadId===threadId&&run.origin==='tool'&&run.status!=='running'&&!running.has(run.id)&&(()=>{
   try{return JSON.parse(fs.readFileSync(path.join(root,run.id,ORPHAN_FILE),'utf8'))?.delivered===false;}catch{return false;}})()).sort((a,b)=>a.startedAt-b.startedAt);}
 function orphanDelivered(id){if(!idPattern.test(id)||!runs.has(id))return;try{fs.writeFileSync(path.join(root,id,ORPHAN_FILE),JSON.stringify({delivered:true}),{mode:0o600});}catch{}}
 // W14-code r5 cleanup R5DC-03 (E95): the host run card's member Retry / Skip, Pause / Resume and Save controls are gone
 // (R4T-08b: the Tasks pane is the official cccc2cf0a wN → ds detailed card, onStop only), and their member / pause /
 // save entry points with them. Stop stays.
 const get=id=>runs.get(id)??null;
 // The core threads every run's agents ran in (the journal's and result.json's agentId): never the user's sessions
 // ('Resume a session'). A settled run's set is read once.
 const agentCache=new Map();
 const runAgentIds=run=>{const cached=agentCache.get(run.id);if(cached?.run===run&&run.status!=='running')return cached.ids;const ids=new Set();
  const take=value=>{if(typeof value==='string'&&value&&value.length<=200)ids.add(value);};
  try{for(const line of fs.readFileSync(path.join(root,run.id,'journal.jsonl'),'utf8').split('\n')){if(!line)continue;try{take(JSON.parse(line)?.agentId);}catch{}}}catch{}
  try{const text=fs.readFileSync(path.join(root,run.id,'result.json'),'utf8');if(text){const value=JSON.parse(text);for(const entry of Array.isArray(value?.workflowProgress)?value.workflowProgress:[])if(entry?.type==='workflow_agent')take(entry.agentId);}}catch{}
  for(const entry of run.workflowProgress||[])if(entry?.type==='workflow_agent')take(entry.agentId);
  agentCache.set(run.id,{run,ids});return ids;};
 const agentIds=()=>{const out=new Set();for(const run of runs.values())for(const id of runAgentIds(run))out.add(id);return out;};
 function storeCompletionNotice(run,text){
  const name=`completion-${run.taskId}.json`;
  if(!idPattern.test(run.id)||!noticeFilePattern.test(name))return null;
  const file=path.join(root,run.id,name),tmp=`${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try{
   fs.writeFileSync(tmp,JSON.stringify(text),{mode:0o600,flush:true});
   renameSyncRetry(tmp,file,{platform});
   return file;
  }catch(error){try{fs.rmSync(tmp,{force:true});}catch{}console.warn('Workflow completion notification not saved:',error.message);return null;}
 }
 async function completionNotices(threadId){
  await ready;
  return [...recoveredNotices].filter(([,entry])=>entry.threadId===threadId)
   .map(([file,entry])=>({file,text:entry.text}));
 }
 // A saved notification the Workflow tool service could not deliver in this run (its session left the running core): the
 // session's next turn/start carries it, as after a relaunch.
 function requeueCompletionNotice(file,threadId,text){
  if(typeof file!=='string'||typeof threadId!=='string'||typeof text!=='string'||!fs.existsSync(file))return;
  recoveredNotices.set(file,{threadId,text});
 }
 function completionNoticeDelivered(file){
  recoveredNotices.delete(file);
  try{fs.rmSync(file,{force:true});}catch(error){console.warn('Workflow completion notification not cleared:',error.message);}
 }
 return {list,start,stop,stopSession,get,dispose,ready,agentIds,orphans,orphanDelivered,storeCompletionNotice,completionNotices,completionNoticeDelivered,requeueCompletionNotice};
}
module.exports={createWorkflowService,workflowCoreCommand};
