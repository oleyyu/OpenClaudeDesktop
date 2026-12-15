import { t } from '../electron/i18n/index.mjs';
import {connectionInterrupted,connectionInterruptedAt} from "./item-observation.mjs";
import {agentTaskDescription} from './agent-tool-titles.mjs';
import {agentTargets,agentTokenCount,agentView,withAgentSpawns} from './agent-model.mjs';
import {commandRowState} from './command-row-model.mjs';
import {commandText} from './shell-command-model.mjs';
import {carriesCredentials,commandDescription,summarizeCommand,touchesSensitivePath} from './command-summary.mjs';
import {mergeKnownTerminals} from './state.js';
// Keep the command intact in the expanded card. Terminal-only snapshots
// can lack the source and shell wrapper supplied by the transcript item.
export function commandTaskTitle(command, item = {}){
 const description=commandDescription({command,source:item?.source??'agent',shell:item?.shell});
 if(description)return description;
 const text=commandText(command);
 if(!text)return '';
 const summary=summarizeCommand(text);
 if(summary)return summary;
 if(carriesCredentials(text)||touchesSensitivePath(text))return '';
 const lines=text.trim().split(/\r?\n/);
 return lines.length>1?lines[0].trimEnd()+'\u2026':lines[0];
}
export function backgroundTasks(state,sessionId,{connected=true}={}) {
 const items=state.items?.[sessionId]||[],snapshot=state.background?.[sessionId]?.connectionId===state.approvalConnectionId?state.background?.[sessionId]:undefined,terminals=snapshot?.terminals||[],tasks=[];
 const spawns=withAgentSpawns(items,sessionId).filter(item=>item.type==='collabAgentToolCall'&&item.tool==='spawnAgent');
 const children=new Set([...spawns.flatMap(agentTargets),...(state.childThreads?.[sessionId]||[]).filter(id=>state.threads?.[id]?.source?.subAgent?.thread_spawn)]);
 for(const id of children){const item=spawns.find(item=>agentTargets(item).includes(id));const agent=agentView(state,item||{},id),facts=state.taskTurnFacts?.[id],stats=state.threads?.[id]?.codeDesktop?.agentStats;
  const fallbackTurn=facts?.id?state.turnTimes?.[id]?.[facts.id]??null:facts?null:Object.values(state.turnTimes?.[id]||{}).at(-1);
  const startedAt=Number.isFinite(facts?.startedAt)?facts.startedAt*1000:Number.isFinite(fallbackTurn?.startedAt)?fallbackTurn.startedAt*1000:Number.isFinite(stats?.startedAtMs)?stats.startedAtMs:null;
  const completedAt=Number.isFinite(facts?.completedAt)?facts.completedAt*1000:Number.isFinite(fallbackTurn?.completedAt)?fallbackTurn.completedAt*1000:Number.isFinite(stats?.completedAtMs)?stats.completedAtMs:null;
  const durationMs=Number.isFinite(facts?.durationMs)?facts.durationMs:Number.isFinite(fallbackTurn?.durationMs)?fallbackTurn.durationMs:Number.isFinite(stats?.durationMs)?stats.durationMs:Number.isFinite(startedAt)&&Number.isFinite(completedAt)?Math.max(0,completedAt-startedAt):undefined;
  const statsTokens=Number.isFinite(stats?.tokens)?stats.tokens:Number.isFinite(stats?.tokens?.totalTokens)?stats.tokens.totalTokens:undefined;
  const tokens=agentTokenCount(state.usage?.[id],statsTokens);
  const toolUses=Object.hasOwn(state.items||{},id)?(agent.toolCallCount>0?agent.toolCallCount:(Number.isFinite(stats?.toolUses)?stats.toolUses:agent.toolCallCount)):(Number.isFinite(stats?.toolUses)?stats.toolUses:null);
  const stoppableFlag=state.threads?.[id]?.codeDesktop?.stoppable;
  const normalizedAgentStatus=agent.status==='denied'?'stopped':agent.status;
  const status=!connected&&normalizedAgentStatus==='running'?'unknown':normalizedAgentStatus;
  const disconnected=status==='unknown'&&(!connected||state.connected===false||state.agentLifecycle?.[id]?.status==='unknown');
  const taskLabel=agentTaskDescription(item);
  const description=taskLabel&&taskLabel!==agent.name?agent.name+' · '+taskLabel:agent.name;
  tasks.push({id:'agent:'+id,kind:'agent',threadId:id,sourceItem:item,...(!item?{toolUseId:id}:{}),description,status,...(disconnected?{disconnected:true}:{}),
   // codeDesktop.stoppable false on the sub-agent's thread: the core can't stop that one alone (MiMo's actors share
   // their parent's session), so no Stop is offered; true allows stopping by threadId even without a live turnId.
   ...(stoppableFlag===false?{stoppable:false}:stoppableFlag===true?{stoppable:true}:{}),
   turnId:state.active?.[id],model:agent.model||stats?.model||null,tokens,toolUses,lastTool:agent.latestToolVerb??agent.latestToolName,summary:agent.result,
   startedAt,completedAt,durationMs});}
 const commands=new Map(items.filter(item=>item.type==='commandExecution'&&item.processId).map(item=>[item.id,item]));
 const itemsById=new Map(items.filter(item=>item?.id).map(item=>[item.id,item]));
 // P1-4: a listed process whose itemId names no command row here joins the row that carries its processId (one task,
 // not two). listedAs: that row's id -> the id the list uses, for the list's own records (knownTerminals).
 const listedAs=new Map();
 const rowOfProcess=terminal=>terminal.processId?items.findLast(item=>item.type==='commandExecution'&&item.processId===terminal.processId):undefined;
 for(const terminal of [...Object.values(snapshot?.knownTerminals||{}),...terminals])if(!commands.has(terminal.itemId)){const match=itemsById.get(terminal.itemId);const row=match?.type==='commandExecution'?null:rowOfProcess(terminal);if(row){if(!listedAs.has(row.id))listedAs.set(row.id,terminal.itemId);continue;}commands.set(terminal.itemId,match?.type==='commandExecution'?match:null);}
 const knownRecord=id=>snapshot?.knownTerminals?.[id]??(listedAs.has(id)?snapshot?.knownTerminals?.[listedAs.get(id)]:undefined);
 for(const [id,item] of commands){const terminal=terminals.find(t=>(t.itemId===id||(listedAs.has(id)&&t.itemId===listedAs.get(id)))&&(!item||!item.processId||t.processId===item.processId));const record=terminal||knownRecord(id);const phase=item&&item.processId&&!item[connectionInterrupted]?commandRowState(item):null;
  const terminalStatus={done:'completed',failed:'failed',stopped:'stopped',denied:'failed'}[phase];
  const stoppedRecord=knownRecord(id);
  const userStopped=Number.isFinite(stoppedRecord?.stoppedAt)&&(!item?.processId||!stoppedRecord?.processId||item.processId===stoppedRecord.processId);
  // P1-4: a command the agent sent to the background ends its row at once ("completed") while its process runs on.
  // Such a row ends with no exit code (a command that exited has one: there completion wins over a lagging list). A full
  // answer that began after the row had this processId, and came after the row ended, still lists it: running.
  const outlivesRow=Boolean(terminal&&terminalStatus==='completed'&&item.exitCode==null&&!userStopped&&connected&&item?.processId&&terminal.processId===item.processId&&snapshot?.coveredProcesses?.[id]===item.processId&&(!Number.isFinite(item.completedAtMs)||!Number.isFinite(snapshot.polledAt)||snapshot.polledAt>=item.completedAtMs));
  const resolvedTerminalStatus=outlivesRow?undefined:terminalStatus&&userStopped&&(terminalStatus==='completed'||terminalStatus==='failed')?'stopped':terminalStatus;
  const start=state.backgroundStarts?.[sessionId]?.[id];
  const newerStart=phase==='busy'&&start?.connectionId===state.approvalConnectionId&&start?.processId===item.processId&&snapshot?.coveredProcesses&&snapshot.coveredProcesses[id]!==item.processId;
  // Listed before, no longer listed by a full answer, and no command row to say how it ended: it ended (Finished), not
  // a task of unknown state left under Running.
  const gone=!terminal&&!resolvedTerminalStatus&&!newerStart&&connected&&snapshot&&Number.isFinite(record?.goneAt)&&(!item||phase!=='busy');
  const terminalsFailed=Boolean(snapshot?.terminalsError||(snapshot?.error&&!snapshot?.childrenError));
  const disconnectSettled=!terminal&&!resolvedTerminalStatus&&!newerStart&&connected&&snapshot&&!terminalsFailed&&item?.[connectionInterrupted]===true&&item.status==='interrupted';
  const status=resolvedTerminalStatus||(gone?(Number.isFinite(record?.stoppedAt)?'stopped':'completed'):disconnectSettled?'stopped':!connected||terminalsFailed?'unknown':terminal||newerStart?'running':snapshot?'unknown':phase==='busy'?'running':'unknown');
  // Its start: the command row's, else the core's (codeDesktop.startedAtMs), else when it was first listed.
  const startedAt=Number.isFinite(item?.startedAtMs)?item.startedAtMs:Number.isFinite(record?.codeDesktop?.startedAtMs)?record.codeDesktop.startedAtMs:Number.isFinite(knownRecord(id)?.seenAt)?knownRecord(id).seenAt:null;
  const completedAt=outlivesRow?null:item?.processId&&Number.isFinite(item?.completedAtMs)?item.completedAtMs:gone?record.goneAt:disconnectSettled&&Number.isFinite(item?.[connectionInterruptedAt])?item[connectionInterruptedAt]:null;
  const durationMs=outlivesRow?undefined:item?.processId&&Number.isFinite(item?.durationMs)&&!gone?item.durationMs:Number.isFinite(completedAt)&&Number.isFinite(startedAt)?Math.max(0,completedAt-startedAt):item?.processId?item?.durationMs:undefined;
  // codeDesktop.stoppable false: the core can't stop it (Kimi's background sub-agents), so no Stop is offered.
  const stoppable=record?.codeDesktop?.stoppable!==false;
  // codeDesktop.kind: what the core says the process is (a Monitor, a sub-agent…; Claude's taskType names work too).
  const taskType=typeof record?.codeDesktop?.kind==='string'?record.codeDesktop.kind:typeof item?.codeDesktop?.taskKind==='string'?item.codeDesktop.taskKind:null;
  const explicitDescription=[item?.description,record?.description,record?.codeDesktop?.description].find(value=>typeof value==='string'&&value.trim())?.replace(/\s+/g,' ').trim();
  const command=item?.command||record?.command;
  tasks.push({id:'bash:'+id,kind:'bash',...(taskType?{taskType}:{}),threadId:sessionId,itemId:id,processId:item?.processId||record?.processId,description:explicitDescription||commandTaskTitle(command,item||record)||t('Command'),command,output:item?.aggregatedOutput||'',status,...(stoppable?{}:{stoppable:false}),
   startedAt,completedAt,durationMs});
 }
 return tasks;
}
// W14-code r5pa-05: 3.6556.2 cccc2cf0a lists Running (IM) and Finished (LM) only (RM: running/completed/stopped/failed);
// a task whose state is unknown (e.g. a Monitor before its feed answers, a disconnected core) stays under Running.
export function taskSections(tasks){const order=new Map(tasks.map((task,index)=>[task,index]));return {running:tasks.filter(t=>t.status==='running'||t.status==='unknown').sort((a,b)=>(a.startedAt??Infinity)-(b.startedAt??Infinity)),finished:tasks.filter(t=>['completed','failed','stopped','denied'].includes(t.status)).sort((a,b)=>(b.completedAt??-Infinity)-(a.completedAt??-Infinity)||order.get(b)-order.get(a))};}
export const TERMINAL_TASK_STATUSES=new Set(['completed','failed','stopped','denied']);
export function settledStoppingTaskIds(stoppingIds,tasks,{connected=true,backgroundSettled=true,workflowsLoaded=true,monitorsLoaded=true,sessionLoaded=true}={}){
 const list=Array.isArray(tasks)?tasks:[];
 return [...(stoppingIds||[])].filter(id=>{
  const task=list.find(entry=>(entry?.id??entry?.taskId)===id);
  if(task)return TERMINAL_TASK_STATUSES.has(task.status);
  if(id.startsWith('monitor:'))return monitorsLoaded!==false;
  if(id.startsWith('workflow:'))return workflowsLoaded!==false;
  if(id.startsWith('bash:'))return connected!==false&&backgroundSettled!==false;
  if(id.startsWith('agent:'))return connected!==false&&sessionLoaded!==false;
  return connected!==false&&sessionLoaded!==false;
 });
}
export function restorableRunningTaskIds(tasks,{snapshot=null,starts=null,sharedKnown=null,backgroundFresh=true}={}){
 const fresh=backgroundFresh!==false&&snapshot?.fresh!==false;
 return (Array.isArray(tasks)?tasks:[]).filter(task=>{
  if(task?.status!=='running')return false;
  const id=task.id??task.taskId;
  if(typeof id!=='string'||!id)return false;
  const isCoreBash=(task.kind==='bash'&&!task.monitorId)||id.startsWith('bash:');
  if(!isCoreBash)return true;
  const itemId=task.itemId||id.slice('bash:'.length);
  const start=starts?.[itemId];
  const hasLiveStart=Boolean(start&&(!task.processId||!start.processId||start.processId===task.processId));
  const shared=sharedKnown?.[itemId];
  if(shared&&Number.isFinite(shared.goneAt)){
   const sameProc=!task.processId||!shared.processId||task.processId===shared.processId;
   const localKnown=snapshot?.knownTerminals?.[itemId];
   const newerSeen=Number.isFinite(localKnown?.seenAt)&&localKnown.seenAt>shared.goneAt;
   if(sameProc&&!newerSeen&&!hasLiveStart)return false;
  }
  if(!fresh&&!hasLiveStart)return false;
  return true;
 }).map(task=>task.id??task.taskId);
}
// sC / lC (cccc2cf0a :11080-11129): past 8000 characters only the tail shows, cut at the first line break inside it
// so it never starts mid-line, under "(Earlier output not shown)".
export function earlierOutputCut(text){const newline=text.indexOf('\n');return newline>=0&&newline<text.length-1?text.slice(newline+1):text;}
export function taskOutput(text){return text.length>8000?`${t('(Earlier output not shown)')}\n${earlierOutputCut(text.slice(-8000))}`:text;}
export function dismissedTasks(map,sessionId,ids,running=[]){const entries=Object.entries(map||{}).filter(([id,value])=>id!==sessionId&&Array.isArray(value)).slice(-99);const restored=new Set(running);return {...Object.fromEntries(entries),[sessionId]:[...new Set([...(map?.[sessionId]||[]),...ids])].filter(id=>typeof id==='string'&&!restored.has(id)).slice(-1000)};}
export const DISMISSED_TASKS_KEY='codeDesktop.dismissedTasks';
const NONE=Object.freeze([]);
function parseDismissedMap(raw){try{const value=JSON.parse(raw);return value&&typeof value==='object'&&!Array.isArray(value)?value:{};}catch{return {};}}
function readDismissedMap(storage){try{return parseDismissedMap(storage?.getItem(DISMISSED_TASKS_KEY));}catch{return {};}}
/** ES / wS / TS (cccc2cf0a :10501-10583): the per-session dismissed-task store shared by the pane header's
 * "Clear finished tasks" (rw) and the task list, persisted to `storage`. `finished` is the list's clearable ids,
 * published by the mounted list so the header can disable its button when nothing has finished. */
export function createDismissedTasksStore(storage,eventTarget=globalThis){
 let map=readDismissedMap(storage);
 const finished=new Map(),listeners=new Set();
 const emit=()=>{for(const listener of [...listeners])listener();};
 const save=next=>{map=next;try{storage?.setItem(DISMISSED_TASKS_KEY,JSON.stringify(map));}catch{}emit();};
 const same=(a,b)=>a.length===b.length&&a.every((id,index)=>id===b[index]);
 const pruneFinished=nextMap=>{
  let changed=false;
  for(const [sid,list] of [...finished.entries()]){
   const dismissed=new Set(Array.isArray(nextMap[sid])?nextMap[sid]:[]);
   if(!dismissed.size)continue;
   const remaining=list.filter(id=>!dismissed.has(id));
   if(remaining.length!==list.length){
    changed=true;
    if(remaining.length)finished.set(sid,remaining);else finished.delete(sid);
   }
  }
  return changed;
 };
 const onStorage=event=>{
  if(event?.key!=null&&event.key!==DISMISSED_TASKS_KEY)return;
  const raw=event&&typeof event.newValue==='string'?event.newValue:(()=>{try{return storage?.getItem(DISMISSED_TASKS_KEY);}catch{return null;}})();
  const next=parseDismissedMap(raw);
  const mapChanged=JSON.stringify(next)!==JSON.stringify(map);
  const finishedChanged=pruneFinished(next);
  if(!mapChanged&&!finishedChanged)return;
  map=next;
  emit();
 };
 if(storage&&typeof eventTarget?.addEventListener==='function'){try{eventTarget.addEventListener('storage',onStorage);}catch{}}
 const latestMap=()=>{
  if(!storage)return map;
  try{const raw=storage.getItem(DISMISSED_TASKS_KEY);return typeof raw==='string'?parseDismissedMap(raw):map;}catch{return map;}
 };
 const store={
  subscribe(listener){listeners.add(listener);return()=>{listeners.delete(listener);};},
  dismissed(sessionId){return Array.isArray(map[sessionId])?map[sessionId]:NONE;},
  /** wS: nothing to dismiss is a no-op. */
  dismiss(sessionId,ids){if(!sessionId)return false;const base=latestMap(),current=Array.isArray(base[sessionId])?base[sessionId]:NONE,added=ids.filter(id=>typeof id==='string'&&!current.includes(id));if(!added.length){if(base!==map)map=base;return false;}save(dismissedTasks(base,sessionId,added));return true;},
  /** TS: ids running again come back. */
  restore(sessionId,ids){if(!sessionId)return false;const base=latestMap(),current=Array.isArray(base[sessionId])?base[sessionId]:NONE;if(!ids.some(id=>current.includes(id))){if(base!==map)map=base;return false;}save(dismissedTasks(base,sessionId,[],ids));return true;},
  finished(sessionId){return finished.get(sessionId)??NONE;},
  setFinished(sessionId,ids){const next=Array.isArray(ids)?ids.filter(id=>typeof id==='string'):[];if(same(store.finished(sessionId),next))return;if(next.length)finished.set(sessionId,next);else finished.delete(sessionId);emit();},
  clear(sessionId){if(!sessionId)return false;const ids=store.finished(sessionId),hadFinished=finished.has(sessionId),base=latestMap(),current=Array.isArray(base[sessionId])?base[sessionId]:NONE,added=ids.filter(id=>typeof id==='string'&&!current.includes(id));if(!added.length&&!hadFinished){if(base!==map)map=base;return false;}finished.delete(sessionId);if(added.length)save(dismissedTasks(base,sessionId,added));else{if(base!==map)map=base;emit();}return true;},
  forget(sessionId){if(!sessionId)return false;const hadFinished=finished.delete(sessionId),base=latestMap(),hadStored=Object.hasOwn(base,sessionId);if(!hadFinished&&!hadStored)return false;if(hadStored){const next={...base};delete next[sessionId];save(next);}else emit();return true;},
  dispose(){if(typeof eventTarget?.removeEventListener==='function'){try{eventTarget.removeEventListener('storage',onStorage);}catch{}}},
 };
 return store;
}
export const BACKGROUND_TERMINALS_KEY='codeDesktop.backgroundTerminals';
const MAX_SHARED_TERMINAL_SESSIONS=20;
const MAX_SHARED_TERMINALS_PER_SESSION=100;
function compactTerminalEntry(id,entry){
 if(!entry||typeof entry!=='object')return null;
 const out={itemId:typeof entry.itemId==='string'&&entry.itemId?entry.itemId:id};
 if(typeof entry.processId==='string'&&entry.processId)out.processId=entry.processId;
 if(typeof entry.command==='string'&&entry.command)out.command=entry.command;
 if(typeof entry.cwd==='string'&&entry.cwd)out.cwd=entry.cwd;
 if(entry.codeDesktop&&typeof entry.codeDesktop==='object'&&!Array.isArray(entry.codeDesktop))out.codeDesktop=entry.codeDesktop;
 if(Number.isFinite(entry.seenAt))out.seenAt=entry.seenAt;
 if(Number.isFinite(entry.goneAt))out.goneAt=entry.goneAt;
 if(Number.isFinite(entry.stoppedAt))out.stoppedAt=entry.stoppedAt;
 return out;
}
function compactSessionTerminals(map){
 if(!map||typeof map!=='object')return {};
 const entries=Object.entries(map).map(([id,value])=>[id,compactTerminalEntry(id,value)]).filter(([,v])=>v);
 return Object.fromEntries(entries.slice(-MAX_SHARED_TERMINALS_PER_SESSION));
}
function parseBackgroundTerminals(raw){
 try{
  const parsed=JSON.parse(raw);
  if(!parsed||typeof parsed!=='object'||typeof parsed.connectionId!=='string'||!parsed.sessions||typeof parsed.sessions!=='object')return null;
  return parsed;
 }catch{return null;}
}
/** Cross-window sync for per-session knownTerminals (finished background commands and stoppedAt marks) keyed by connectionId. */
export function createBackgroundTerminalsSync(storage,eventTarget=globalThis){
 const listeners=new Set();
 const load=()=>{try{return parseBackgroundTerminals(storage?.getItem(BACKGROUND_TERMINALS_KEY));}catch{return null;}};
 const save=payload=>{
  const serialized=JSON.stringify(payload);
  try{
   if(storage?.getItem(BACKGROUND_TERMINALS_KEY)===serialized)return false;
   storage?.setItem(BACKGROUND_TERMINALS_KEY,serialized);
   return true;
  }catch{return false;}
 };
 const trimSessions=sessions=>{
  const entries=Object.entries(sessions||{}).filter(([,v])=>v&&typeof v==='object'&&Object.keys(v).length>0);
  return Object.fromEntries(entries.slice(-MAX_SHARED_TERMINAL_SESSIONS));
 };
 const onStorage=event=>{
  if(event?.key!=null&&event.key!==BACKGROUND_TERMINALS_KEY)return;
  const payload=event&&typeof event.newValue==='string'?parseBackgroundTerminals(event.newValue):load();
  if(!payload)return;
  for(const listener of [...listeners])listener(payload);
 };
 if(storage&&typeof eventTarget?.addEventListener==='function'){try{eventTarget.addEventListener('storage',onStorage);}catch{}}
 return {
  read(connectionId,threadId){
   if(!connectionId||!threadId)return null;
   const data=load();
   return data?.connectionId===connectionId&&data.sessions?.[threadId]?data.sessions[threadId]:null;
  },
  write(connectionId,threadId,knownTerminals,{liveIds=null}={}){
   if(!storage||!connectionId||!threadId||!knownTerminals||typeof knownTerminals!=='object')return false;
   const compact=compactSessionTerminals(knownTerminals);
   if(!Object.keys(compact).length)return false;
   const liveSet=liveIds instanceof Set?liveIds:Array.isArray(liveIds)?new Set(liveIds):null;
   const current=load();
   const sessions=current?.connectionId===connectionId?{...current.sessions}:{};
   const merged=compactSessionTerminals(mergeKnownTerminals(compact,sessions[threadId]||{},liveSet?{liveIds:liveSet}:undefined));
   delete sessions[threadId];
   sessions[threadId]=merged;
   return save({connectionId,sessions:trimSessions(sessions)});
  },
  markStopped(connectionId,threadId,{itemId,processId,at}={}){
   if(!storage||!connectionId||!threadId)return false;
   const stoppedAt=Number.isFinite(at)?at:Date.now();
   const current=load();
   const sessions=current?.connectionId===connectionId?{...current.sessions}:{};
   const sessionMap={...(sessions[threadId]||{})};
   const key=itemId||Object.entries(sessionMap).find(([,t])=>t?.processId===processId)?.[0];
   if(!key)return false;
   const prev=sessionMap[key]||{itemId:key,...(processId?{processId}:{})};
   sessionMap[key]=compactTerminalEntry(key,{...prev,...(processId&&!prev.processId?{processId}:{}),stoppedAt:Number.isFinite(prev.stoppedAt)?Math.min(prev.stoppedAt,stoppedAt):stoppedAt});
   delete sessions[threadId];
   sessions[threadId]=compactSessionTerminals(sessionMap);
   return save({connectionId,sessions:trimSessions(sessions)});
  },
  forget(threadId){
   if(!storage||!threadId)return false;
   const current=load();
   if(!current?.sessions||!Object.hasOwn(current.sessions,threadId))return false;
   const sessions={...current.sessions};
   delete sessions[threadId];
   return save({connectionId:current.connectionId,sessions:trimSessions(sessions)});
  },
  subscribe(listener){listeners.add(listener);return()=>{listeners.delete(listener);};},
  dispose(){if(typeof eventTarget?.removeEventListener==='function'){try{eventTarget.removeEventListener('storage',onStorage);}catch{}}},
 };
}
/** QS (cccc2cf0a :11030-11059): a countdown in whole units, narrow — "45s", "4m 30s" under five minutes, "12m",
 * "2h 15m", "1d 3h". */
export function stopsInDuration(ms,locale){
 if(!(ms>0))return t('now');
 const seconds=Math.round(ms/1000);let parts;
 if(seconds<60)parts={seconds};
 else{const minutes=Math.floor(seconds/60);if(minutes<60){const rest=seconds%60;parts=rest>0&&minutes<5?{minutes,seconds:rest}:{minutes};}
  else{const hours=Math.floor(minutes/60);if(hours<24){const rest=minutes%60;parts=rest>0?{hours,minutes:rest}:{hours};}
   else{const days=Math.floor(hours/24),rest=hours%24;parts=rest>0?{days,hours:rest}:{days};}}}
 try{if(typeof Intl.DurationFormat==='function')return new Intl.DurationFormat(locale,{style:'narrow'}).format(parts);}catch{}
 const unit={days:'d',hours:'h',minutes:'m',seconds:'s'};return Object.entries(parts).map(([key,value])=>`${value}${unit[key]}`).join(' ');
}
/** OC: "Stops in {duration}" while at least a second remains, else nothing. */
export function stopsInLabel(stopsAt,now,locale){return Number.isFinite(stopsAt)&&stopsAt-now>=1000?t('Stops in {duration}',{duration:stopsInDuration(stopsAt-now,locale)}):null;}

// Sb / xb (panes-tile-current.js:14494-14520): the kind a task row names. Claude's taskType values map onto the
// seven labels; anything else is a plain "Task".
const TASK_TYPES={local_agent:'agent',in_process_teammate:'agent',remote_agent:'remote_agent',local_bash:'bash',local_workflow:'workflow',monitor_mcp:'monitor',monitor_ws:'monitor',dream:'dream'};
const TASK_KINDS=['agent','remote_agent','bash','workflow','monitor','dream','task'];
export function taskKind(task){const raw=task?.taskType??task?.kind;return TASK_KINDS.includes(raw)?raw:TASK_TYPES[raw]??'task';}
export function taskKindLabel(task){return ({agent:t('Agent'),remote_agent:t('Remote agent'),bash:t('Bash'),workflow:t('Workflow'),monitor:t('Monitor'),dream:t('Dream'),task:t('Task')})[taskKind(task)];}
/** Finite background work still in progress (bash commands, sub-agents, workflows); persistent monitors stay excluded. */
export function runningBackgroundWorkTasks(tasks){return (Array.isArray(tasks)?tasks:[]).filter(task=>task?.status==='running'&&taskKind(task)!=='monitor');}
export function hasRunningBackgroundWork(tasks){return runningBackgroundWorkTasks(tasks).length>0;}
/** Turn IDs that must not be treated as finished yet: the live turn plus any turn spanning active background work. */
export function pendingBackgroundTurnIds(items,tasks,{activeTurnId=null}={}){
 const pending=new Set();
 if(typeof activeTurnId==='string'&&activeTurnId)pending.add(activeTurnId);
 const running=runningBackgroundWorkTasks(tasks);
 if(!running.length)return pending;
 const turnOrder=[],turnIndex=new Map(),itemTurn=new Map();
 for(const item of Array.isArray(items)?items:[]){
  if(!item||typeof item!=='object')continue;
  if(typeof item.turnId==='string'&&item.turnId){
   if(!turnIndex.has(item.turnId)){turnIndex.set(item.turnId,turnOrder.length);turnOrder.push(item.turnId);}
   if(typeof item.id==='string'&&item.id)itemTurn.set(item.id,item.turnId);
  }
 }
 if(!turnOrder.length)return pending;
 let earliest=Infinity;
 for(const task of running){
  const source=task.kind==='bash'?itemTurn.get(task.itemId)
   :task.kind==='agent'?(task.sourceItem?.turnId??itemTurn.get(task.sourceItem?.id))
   :task.kind==='workflow'?(task.run?.turnId??itemTurn.get(task.run?.itemId))
   :itemTurn.get(task.itemId);
  const idx=source?turnIndex.get(source):undefined;
  if(idx!==undefined&&idx<earliest)earliest=idx;
 }
 const start=Number.isFinite(earliest)?earliest:turnOrder.length-1;
 for(let i=start;i<turnOrder.length;i+=1)pending.add(turnOrder[i]);
 return pending;
}
/** Authoritative active turn ID for transcript/tail rendering: live turn, else the latest turn while background work runs. */
export function effectiveActiveTurnId(items,tasks,activeTurnId=null){
 if(typeof activeTurnId==='string'&&activeTurnId)return activeTurnId;
 if(!hasRunningBackgroundWork(tasks))return null;
 let latest=null;
 for(const item of Array.isArray(items)?items:[])if(typeof item?.turnId==='string'&&item.turnId)latest=item.turnId;
 return latest;
}
/** qb (panes-tile-current.js:15192-15265): the session's preview servers that are up, starting or failed, for the
 * Running section. Stopped servers are not tasks. */
export function previewServerTasks(state){return (state?.servers??[]).filter(server=>['running','starting','stopping','failed'].includes(server?.status)).map(server=>({id:'preview:'+server.name,name:server.name,port:server.port??null,status:server.status==='failed'?'error':server.status,startedAt:Number.isFinite(server.startedAt)?server.startedAt:null}));}

// OpenClaude Desktop's own background sources (electron/monitor-service.cjs, schedule-service.cjs), pushed by main.
/** A session's Monitor commands as Background tasks rows: Claude's monitor_mcp tasks (kind "Monitor", expandable output, Stop). */
export function monitorTasks(list){return (Array.isArray(list)?list:[]).filter(entry=>entry&&typeof entry.id==='string').map(entry=>({id:'monitor:'+entry.id,monitorId:entry.id,kind:'bash',taskType:'monitor_mcp',description:entry.description||commandTaskTitle(entry.command)||t('Monitor'),command:entry.command,output:entry.output||'',
 status:['running','completed','failed','stopped'].includes(entry.status)?entry.status:'unknown',...(entry.status==='running'&&Number.isFinite(entry.stopsAt)?{stopsAt:entry.stopsAt}:{}),startedAt:Number.isFinite(entry.startedAt)?entry.startedAt:null,completedAt:Number.isFinite(entry.startedAt)&&Number.isFinite(entry.durationMs)?entry.startedAt+entry.durationMs:null,durationMs:Number.isFinite(entry.durationMs)?entry.durationMs:undefined}));}
/** Kb (panes-tile-current.js:15081-15190): a session's scheduled prompts as Loop / Once rows of the Running section. */
export function scheduledLoops(list){return (Array.isArray(list)?list:[]).filter(entry=>entry&&typeof entry.id==='string').map(entry=>({id:entry.id,prompt:typeof entry.prompt==='string'&&entry.prompt?entry.prompt:null,recurring:entry.recurring!==false,cron:entry.cron??null,humanSchedule:entry.humanSchedule??null,
 nextFireAt:Number.isFinite(entry.nextFireAt)?entry.nextFireAt:null,expiresAt:Number.isFinite(entry.expiresAt)?entry.expiresAt:null}));}
/** 'Ends {days}d': whole days left before a recurring loop expires, at least 1. */
export function loopDaysLeft(loop,now=Date.now()){return Number.isFinite(loop?.expiresAt)?Math.max(1,Math.round((loop.expiresAt-now)/864e5)):null;}
/** c03935b01 openTaskRowsBySession / stoppingIdsBySession (setTaskRowsOpen, markStopping, releaseStopping): the
 * task list's open rows and in-flight stops, kept per session in memory (not persisted), so closing and reopening
 * the pane or switching sessions keeps a bash/monitor row open and a pending Stop busy. Kinds: 'task' (a core task
 * or Monitor), 'loop' (a scheduled prompt) and 'server' (a preview server). */
export const NO_TASK_SESSION='__no-session__';
const NO_ROWS=new Map(),NO_IDS=Object.freeze(new Set());
export function createTaskRowsStore(){
 const open=new Map(),stopping=new Map(),listeners=new Set();
 const emit=()=>{for(const listener of [...listeners])listener();};
 const key=sessionId=>sessionId||NO_TASK_SESSION;
 const store={
  subscribe(listener){listeners.add(listener);return()=>{listeners.delete(listener);};},
  openRows(sessionId){return open.get(key(sessionId))??NO_ROWS;},
  isOpen(sessionId,id){return store.openRows(sessionId).get(id)===true;},
  setRowsOpen(sessionId,ids,value){const current=store.openRows(sessionId);if(ids.every(id=>current.get(id)===value))return;const next=new Map(current);for(const id of ids)next.set(id,value);open.set(key(sessionId),next);emit();},
  stopping(sessionId,kind){return stopping.get(key(sessionId))?.[kind]??NO_IDS;},
  markStopping(sessionId,kind,id){const current=stopping.get(key(sessionId))??{};if(current[kind]?.has(id))return false;stopping.set(key(sessionId),{...current,[kind]:new Set([...(current[kind]??[]),id])});emit();return true;},
  releaseStopping(sessionId,kind,ids){const current=stopping.get(key(sessionId));const list=(Array.isArray(ids)?ids:[ids]).filter(id=>current?.[kind]?.has(id));if(!list.length)return;const left=new Set(current[kind]);for(const id of list)left.delete(id);const next={...current,[kind]:left};if(!left.size)delete next[kind];if(Object.keys(next).length)stopping.set(key(sessionId),next);else stopping.delete(key(sessionId));emit();},
  /** A deleted session's rows. */
  forget(sessionId){const hadRows=open.delete(key(sessionId)),hadStops=stopping.delete(key(sessionId));if(hadRows||hadStops)emit();},
 };
 return store;
}
export const sharedTaskRowsStore=createTaskRowsStore();
