import React,{useCallback,useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {sharedTaskRowsStore} from './background-tasks-model.mjs';
import {Icon} from './icons.jsx';
import {SourceTooltip} from './source-tooltip.jsx';
import {ActionDialog} from './source-session-actions.jsx';
import {workflowPhases,workflowCells,workflowSummary} from './workflow-progress-model.mjs';
import {StartMessage} from './source-code-start-adapters.jsx';
// prestage-btgap: the desktop's 4.16336.0 workflow card (c96d752d0 jU, scripts/extract-workflow-card-v4.mjs), its task
// record and a 4.16336.0 QueryClient (TanStack Query of generated/files-changes-v4, the one instance the slice links).
import {WorkflowTaskCard} from './generated/workflow-card-v4/index.mjs';
import {workflowTask,workflowAgentLabel} from './source-code-feed-adapters.jsx';
import {QueryClient,QueryClientProvider} from './generated/files-changes-v4/file-browser-query.mjs';
import './source-workflow.css';
import {t} from '../electron/i18n/index.mjs';
import {useSourceToasts} from './source-toast.jsx';
const label={completed:t('Completed'),running:t('Running'),stopped:t('Stopped'),failed:t('Failed')};
// The access the session's Mode gives /workflow agents (permission-policy.mjs workflowAccess); they never ask.
const accessCopy={'read-only':t('Agents run with read-only access in this mode.'),'workspace-write':t('Agents can create and edit files in the working directory without asking.'),'danger-full-access':t('Bypass permissions: agents can edit files and run commands anywhere without asking.')};
const duration=ms=>{const seconds=Math.max(0,Math.round(ms/1000));return seconds>=3600?t('{hours}h {minutes}m {seconds}s',{hours:Math.floor(seconds/3600),minutes:Math.floor(seconds/60)%60,seconds:seconds%60}):seconds>=60?t('{minutes}m {seconds}s',{minutes:Math.floor(seconds/60),seconds:seconds%60}):t('{seconds}s',{seconds:seconds%60});};
// Claude Code 2.1.280's large-workflow warning: more scheduled agents than the cap (Settings or
// CLAUDE_CODE_WORKFLOW_SIZE_WARNING_AGENTS, else an explicit size guideline's count, else 25), or tokens (actual or
// projected from the per-agent average, 70k before any started) above 50M; never in ultracode. Each App side passes
// its own session's limits (warningLimits prop): split view renders two sides, one may be in ultracode and one not.
export const DEFAULT_WORKFLOW_WARNING_LIMITS=Object.freeze({agents:25,tokens:50000000,suppressed:false});
export function largeWorkflow(run,limits){
 limits={...DEFAULT_WORKFLOW_WARNING_LIMITS,...limits};
 if(!run||run.status!=='running'||limits.suppressed)return false;
 const agents=(run.workflowProgress||[]).filter(p=>p.type==='workflow_agent'),started=agents.filter(a=>a.state!=='start'),total=run.usage?.totalTokens||0;
 const projected=Math.max(total,Math.round((started.length?total/started.length:70000)*agents.length));
 return agents.length>limits.agents||total>limits.tokens||projected>limits.tokens;
}
const LargeWarning=()=><span className="swf-large" data-large-workflow=""><Icon name="Warning" size={12}/> {t('Large workflow · /workflows to stop')}</span>;
export const WORKFLOW_STALL_MS=90001;
export function nextWorkflowStallDelayMs(run,agents,now){
 if(!run||run.status!=='running'||!Array.isArray(agents)||!Number.isFinite(now))return null;
 let earliest=Infinity;
 for(const agent of agents){
  if(agent?.displayState==='running'&&agent.progressSupported!==false&&!(agent.activeTools>0)&&Number.isFinite(agent.lastProgressAt)){
   const deadline=agent.lastProgressAt+WORKFLOW_STALL_MS;
   if(deadline<earliest)earliest=deadline;
  }
 }
 return Number.isFinite(earliest)?Math.max(1,earliest-now):null;
}
export function WorkflowDuration({startedAt,active=true}){
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{
  if(!active||!Number.isFinite(startedAt))return undefined;
  const tick=()=>{if(globalThis.document?.visibilityState==='hidden')return;setNow(Date.now());};
  const onVis=()=>{if(globalThis.document?.visibilityState==='visible')setNow(Date.now());};
  const timer=setInterval(tick,1000);
  globalThis.document?.addEventListener?.('visibilitychange',onVis);
  return()=>{clearInterval(timer);globalThis.document?.removeEventListener?.('visibilitychange',onVis);};
 },[active,startedAt]);
 return <span>{Number.isFinite(startedAt)?duration(now-startedAt):null}</span>;
}
// Claude Desktop 2.19675.0: p0/c0, 6px cells, 2px gaps, 280 compact cells plus an anticipation cell.
export const Cells=React.memo(function Cells({agents,compact=false,anticipate=false}) {
 const counts=agents.reduce((v,a)=>{v[a.displayState]=(v[a.displayState]||0)+1;return v;},{});
 const cells=workflowCells(agents,compact?280:Infinity),[hover,setHover]=useState(null),hoverBounds=useRef(null);
 const aria=agents.length?t('{done} of {total} agents done, {running} running, {stalled} stalled, {failed} failed',{done:counts.done||0,total:agents.length,running:counts.running||0,stalled:counts.stalled||0,failed:counts.error||0}):t('Waiting for agents to start');
 const state=typeof hover==='number'?cells[hover]?.displayState:undefined;
 const content=hover==='ghost'&&anticipate?t('More agents may appear'):({error:t('Failed'),done:t('Done'),running:t('Running'),stalled:t('Stalled'),skipped:t('Skipped'),pending:t('Queued')})[state]||aria;
 function move(event){const cell=event.target.closest('[data-cell]');if(cell){hoverBounds.current=cell.getBoundingClientRect();setHover(cell.dataset.cell==='ghost'?'ghost':Number(cell.dataset.cell));return;}const r=hoverBounds.current;if(r&&event.clientX>=r.left-3&&event.clientX<=r.right+3&&event.clientY>=r.top-3&&event.clientY<=r.bottom+3)return;hoverBounds.current=null;setHover(null);}
 return <SourceTooltip delay={150} content={content} detail={typeof hover==='number'&&cells.length===agents.length?workflowAgentLabel(agents[hover]):undefined} hoverable={false} closeOnClick={false} trackCursorAxis="both"><span className={'swf-cells'+(compact?' swf-cells-compact':'')} role="img" aria-label={aria} onPointerMove={move} onPointerLeave={()=>{hoverBounds.current=null;}} onPointerCancel={()=>{hoverBounds.current=null;}}>
  {cells.map((a,i)=><span key={i} className="swf-cell" data-cell={i} data-state={a.displayState} style={{'--pulse-duration':`${(2.4+((i*.7548776662)%1)*1.4).toFixed(2)}s`,'--pulse-delay':`${(-((i*.61803398875)%1)*(2.4+((i*.7548776662)%1)*1.4)).toFixed(2)}s`}}/>)}
  {anticipate&&<span className="swf-cell" data-cell="ghost" data-state="ghost" aria-hidden="true"/>}
 </span></SourceTooltip>;
});

// c96d752d0 $Q (59iDR2YzIC): the run's agent count, one ICU plural with the number in C$e's text-secondary span.
const agentValue=chunks=><span className="swf-value">{chunks}</span>;
const AgentCount=({n})=><span className="whitespace-nowrap"><StartMessage defaultMessage="{n, plural, one {<v>#</v> agent} other {<v>#</v> agents}}" id="59iDR2YzIC" values={{n,v:agentValue}}/></span>;
export function WorkflowRow({run,onOpen,warningLimits}){
 const active=run.status==='running',title=run.title||run.name||run.description;
 const [stallTick,setStallTick]=useState(0);
 const {at:phaseAt,agents}=useMemo(()=>{const at=Date.now();return {at,agents:workflowPhases(run,at).flatMap(p=>p.agents)};},[run,stallTick]);
 useEffect(()=>{
  if(!active)return undefined;
  let timer=null;
  const arm=()=>{
   if(timer!==null){clearTimeout(timer);timer=null;}
   if(globalThis.document?.visibilityState==='hidden')return;
   const now=Date.now();
   const currentAgents=now===phaseAt?agents:workflowPhases(run,now).flatMap(p=>p.agents);
   if(currentAgents.length===agents.length&&currentAgents.some((a,i)=>a.displayState!==agents[i]?.displayState)){setStallTick(n=>n+1);return;}
   const delay=nextWorkflowStallDelayMs(run,currentAgents,now);
   if(delay===null)return;
   timer=setTimeout(()=>{timer=null;setStallTick(n=>n+1);},delay);
  };
  const onVis=()=>{if(globalThis.document?.visibilityState==='hidden'){if(timer!==null){clearTimeout(timer);timer=null;}}else arm();};
  arm();
  globalThis.document?.addEventListener?.('visibilitychange',onVis);
  return()=>{if(timer!==null)clearTimeout(timer);globalThis.document?.removeEventListener?.('visibilitychange',onVis);};
 },[active,run,phaseAt,agents]);
 if(!active)return <div className="swf-terminal" data-status={run.status} data-workflow-id={run.id}><span>{t('Ran workflow')}</span><span className="swf-terminal-title">{title}</span>{run.plan&&<span>{t('Plan · {count} agents estimated',{count:run.plannedAgents||0})}</span>}{['failed','stopped'].includes(run.status)&&(workflowSummary(run.summary,run.description)?<SourceTooltip content={workflowSummary(run.summary,run.description)}><span tabIndex={0} data-status={run.status}>{label[run.status]}</span></SourceTooltip>:<span data-status={run.status}>{label[run.status]}</span>)}</div>;
 return <button className="swf-compact" aria-label={t('View workflow: {title}',{title})} data-workflow-id={run.id} onClick={onOpen}><span className="swf-surface" aria-hidden="true"/><span className="swf-compact-content"><span className="swf-title source-shimmer">{title}</span><span className="swf-meta"><span>{run.plan?t('Workflow plan'):run.source==='model'&&!run.runId?t('Starting workflow'):t('Workflow')}</span>{agents.length>0&&<AgentCount n={agents.length}/>}<WorkflowDuration startedAt={run.startedAt} active={active}/>{largeWorkflow(run,warningLimits)&&<LargeWarning/>}</span><span className="swf-grid-wrap"><Cells compact anticipate agents={agents}/></span></span><span className="swf-caret-slot"><Icon name="CaretRight" size={16} style={{fontSize:"calc(1rem * var(--cds-rem-scale,1))"}}/></span></button>;
}
// prestage-btgap (4.16336.0): a workflow run in the Background tasks pane is the desktop's workflow card, as the pane's
// row (c9bd7af9c RI) draws a local_workflow task: `u(ds, {task: r, variant: "detailed", sessionRef: i, onStop: a,
// stopping: o?.has(r.taskId), inRunning: t.inRunning, depth: t.depth, tasksFollow: t.tasksFollow})` (ds = c96d752d0 jU).
// The pane has no nested rows (depth 0, nothing follows the card) and a workflow sits in Running while it runs (jU's
// inRunning default). Inside the pane frame's panels context (session-panels-v4 PaneFrame = c4db265df Tn) a running run
// is CQe: the title with Stop (QH StopFilled), the description, the counts, one collapsible row per started phase and
// "Up next: {phases}" for the announced phases no agent has reached (workflow_phase entries, c62da1b56 ct). The run is
// the desktop's task record (source-code-feed-adapters.jsx workflowTask); DQe's output-file read is a react-query.
// `data-task-id` is the pane's focus anchor (source-background-tasks.jsx focusTask).
const workflowQueryClient=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}});
export function SourceWorkflowTask({task,sessionId=null,onStop,rowsStore=sharedTaskRowsStore}){
 const run=task.run;
 const toasts=useSourceToasts();
 const stoppingIds=useSyncExternalStore(rowsStore.subscribe,()=>rowsStore.stopping(sessionId,'task'),()=>rowsStore.stopping(sessionId,'task'));
 const stopping=stoppingIds.has(task.id);
 const shown=useMemo(()=>workflowTask(run,typeof run?.itemId==='string'?run.itemId:run?.id),[run]);
 useEffect(()=>{if(shown?.status!=='running')rowsStore.releaseStopping(sessionId,'task',task.id);},[shown?.status,rowsStore,sessionId,task.id]);
 const sessionRef=useMemo(()=>(sessionId?{type:'local',id:sessionId}:null),[sessionId]);
 const stop=useCallback(async()=>{if(!rowsStore.markStopping(sessionId,'task',task.id))return;try{const res=await onStop?.();if(res?.status==='alreadyFinished')rowsStore.releaseStopping(sessionId,'task',task.id);}catch(e){rowsStore.releaseStopping(sessionId,'task',task.id);console.warn('workflow stop failed',e);toasts?.add?.(t('Couldn’t stop the task. Check your connection and try again.'),{variant:'danger'});}},[onStop,rowsStore,sessionId,task.id,toasts]);
 if(!shown)return null;
 return <div data-task-id={task.id} data-workflow-status={shown.status}><QueryClientProvider client={workflowQueryClient}>
  <WorkflowTaskCard task={shown} variant="detailed" sessionRef={sessionRef} onStop={onStop&&shown.status==='running'?stop:undefined} stopping={stopping}/>
 </QueryClientProvider></div>;
}
// Local launcher reuses the host dialog. The source has no Codex script picker.
export function WorkflowLaunch({initial={},onClose,onStart,onPick}){const [file,setFile]=useState(initial.file||''),[args,setArgs]=useState(initial.args===undefined?'':JSON.stringify(initial.args,null,2)),[plan,setPlan]=useState(!!initial.plan),[busy,setBusy]=useState(false),[error,setError]=useState('');return <ActionDialog title={t("Run workflow")} onClose={onClose}><form className="swf-launch" onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);setError('');try{await onStart({file,args:args.trim()?JSON.parse(args):undefined,plan,resumeId:initial.resumeId});onClose();}catch(error){setError(error.message);setBusy(false);}}}><label>{t("Workflow file")}<input aria-label={t("Workflow file")} value={file} onChange={e=>setFile(e.target.value)}/></label><button type="button" onClick={async()=>{try{const selected=await onPick();if(selected)setFile(selected);}catch(error){setError(error.message);}}}>{t("Choose file…")}</button><label>{t("Arguments (JSON)")}<textarea aria-label={t("Workflow arguments")} value={args} onChange={e=>setArgs(e.target.value)}/></label><label><input type="checkbox" checked={plan} onChange={e=>setPlan(e.target.checked)}/>{t("Plan only")}</label><p>{accessCopy[initial.access]||accessCopy['read-only']} {t('A plan estimates calls without using a model.')}</p>{error&&<p role="alert">{error}</p>}<button type="submit" disabled={busy||!file}>{busy?t('Starting…'):plan?t('Plan workflow'):t('Run workflow')}</button></form></ActionDialog>;}
