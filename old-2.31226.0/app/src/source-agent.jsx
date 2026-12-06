import React, {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Icon} from './icons.jsx';
import {SourceSpark} from './source-spark.jsx';
import {agentTargets,agentView,agentOperationLabel,agentPromptNeeded,agentRowLabel,agentConclusionStats,agentConclusionText} from './agent-model.mjs';
import {commandRowState} from './command-row-model.mjs';
import {markSupersededTodoItems} from './generic-tool-model.mjs';
import {groupFileTools} from './file-tool-model.mjs';
import {reasoningPlacement} from './reasoning-model.mjs';
import './source-agent.css';
import {SourceSettingsButton} from './source-settings-button.jsx';
import {t} from '../electron/i18n/index.mjs';
import {createStickToBottom} from './task-output-follow.mjs';
import {SourceClearFinishedTasks} from './source-background-tasks.jsx';

const UP_KEYS=new Set(['ArrowUp','PageUp','Home']);
// Ow (cccc2cf0a :12810-12840): a running sub-agent opened with entries jumps to the bottom once and follows new
// output (qa stick-to-bottom, c7f8992b4) until the reader scrolls up.
function useSubagentFollow(start) {
  const scroller=useRef(null),content=useRef(null),follow=useRef(null),started=useRef(false);
  follow.current??=createStickToBottom();
  useLayoutEffect(()=>{if(start&&!started.current){started.current=true;follow.current.snap(scroller.current);}},[start]);
  useLayoutEffect(()=>{follow.current.follow(scroller.current);});
  useEffect(()=>{
    const element=content.current,View=element?.ownerDocument?.defaultView?.ResizeObserver;
    if(!element||typeof View!=='function')return undefined;
    const observer=new View(()=>follow.current.follow(scroller.current));observer.observe(element);
    return()=>observer.disconnect();
  },[]);
  return {scroller,content,handlers:{
    onScroll:event=>{if(event.target===event.currentTarget)follow.current.scrolled(event.currentTarget);},
    onWheel:event=>{if(!event.ctrlKey&&event.deltaY<0&&Math.abs(event.deltaY)>Math.abs(event.deltaX))follow.current.release();},
    // Ka (c7f8992b4 C): with a modifier only ArrowUp/Home still read as "up" (Cmd+ArrowUp jumps to the top); Shift+Tab too.
    onKeyDown:event=>{if((!(event.metaKey||event.ctrlKey||event.altKey)||event.key==='ArrowUp'||event.key==='Home')&&(UP_KEYS.has(event.key)||(event.shiftKey&&(event.key===' '||event.key==='Tab')))&&!event.target.closest?.('input,textarea,select,[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"]'))follow.current.release();},
  }};
}

export function SourceAgentTool({item,context,inGroup,Step,defaultOpen,forcedOpen,sessionKey,pendingApprovalItemIds}) {
  const targets=agentTargets(item);
  if (item.tool !== 'spawnAgent' || !targets.length || !context) {
    const names=targets.map(id=>context ? agentView(context.state,item,id).name : id).join(', ');
    // K (approval-current.js:16848): a spawn waiting on its Ask-mode card is 'blocked'.
    const state=commandRowState(item,!!pendingApprovalItemIds?.has(item.id));
    // An unstarted spawn (awaiting approval, denied, failed to start) takes the same
    // tensed description label as the agent row below.
    const spawn=item.tool==='spawnAgent' && agentRowLabel(item,names||null,{busy:'running',blocked:'awaiting',done:'completed'}[state] ?? state);
    return <Step item={item} classic caretSize={14} defaultOpen={defaultOpen} forcedOpen={forcedOpen} sessionKey={sessionKey} state={state}
      label={spawn ? spawn.label : agentOperationLabel(item)} meta={(spawn ? spawn.name : names) || undefined}>
      <div role="group" aria-label={t("Tool call details")} className="source-tool-output">
        {item.prompt && <p>{item.prompt}</p>}
        {targets.map(id=><div key={id}>{context && <button className="sag-link" onClick={event=>context.onOpen(item,id,event.currentTarget)}>{agentView(context.state,item,id).name}</button>}
          {item.agentsStates?.[id]?.message && <pre>{item.agentsStates[id].message}</pre>}</div>)}
      </div>
    </Step>;
  }
  return targets.map(id=>{
    const agent=agentView(context.state,item,id),running=agent.status==='running';
    const card=running && !agent.toolCallCount && !inGroup, row=agentRowLabel(item,agent.name,agent.status);
    const open=event=>context.onOpen(item,id,event.currentTarget);
    return <div key={id} className={`source-message sag ${card?'sag-card-wrap':''}`} data-transcript-item-id={item.id} data-agent-thread-id={id} data-agent-state={agent.status}>
      <div role="button" tabIndex={0} data-transcript-keeps-pin="" className={`sag-trigger ${card?'sag-card':''}`} onClick={open}
        onKeyDown={event=>{if(event.target===event.currentTarget && ['Enter',' '].includes(event.key)){event.preventDefault();open(event);}}}>
        {card ? <><span className="sag-surface"/><Icon name="AgentsSimple" size={16}/><span className="sag-description source-shimmer">{agent.name}</span></> : <>
          {/* :17112-17126: label = Ie ?? verb (Ie truncates in a min-w-0 slot); the meta
              only when !Ie. :17127-17131 he: the model whenever known, muted once settled. */}
          <span className={`sag-verb ${running?'source-shimmer':''}`} data-described={row.described ? "" : undefined}>{row.label}</span>
          {row.name && <span className="sag-name" title={row.name}>{row.name}</span>}
          {agent.model && <span className="sag-model">{agent.model}</span>}
          {running && agent.toolCallCount>0 && <span className="sag-activity">{agent.model?'· ':''}{agent.latestToolName} · {agent.toolCallCount}</span>}
          {agent.status==='stopped' && <span className="sag-outcome">{t("Stopped")}</span>}
          {agent.status==='denied' && <span className="sag-outcome">{t("Denied")}</span>}
          {agent.status==='unknown' && <span className="sag-outcome">{t("Status unavailable")}</span>}
        </>}
        {running && <span className="source-sr-only">{t("running")}</span>}
        <Icon name="CaretRight" size={16} className="sag-caret"/>
      </div>
    </div>;
  });
}

function AgentTranscript({agent,item,state,renderItem,loading,error,transcriptView,stats}) {
  const [now,setNow]=useState(Date.now());
  const until=agent.status==='completed' && !agent.items.length && !agent.result && agent.completedObservedAt ? agent.completedObservedAt+2500 : 0;
  useEffect(()=>{setNow(Date.now());if(until>Date.now()){const timer=setTimeout(()=>setNow(Date.now()),until-Date.now());return()=>clearTimeout(timer);}},[until]);
  const running=agent.status==='running' || until>now;
  const visible=markSupersededTodoItems(agent.items.filter(entry=>entry.type!=='subAgentActivity'),{
    responding:agent.status==='running',
    activeTurnId:state?.active?.[agent.id]??null,
    interruptedTurns:state?.interruptedTurns?.[agent.id],
  });
  const resultNeeded=agent.result && !visible.some(entry=>entry.type==='agentMessage' && entry.text===agent.result);
  const {scroller,content,handlers}=useSubagentFollow(agent.status==='running' && visible.length>0);
  return <div ref={scroller} className="sag-transcript" data-child-thread={agent.id} aria-busy={loading || undefined} {...handlers}><div ref={content} className="sag-entries">
    {agent.model && <p className="sag-model-note">{t("Model")} <span>{agent.model}</span></p>}
    {agentPromptNeeded(visible,agent.prompt) && renderItem({id:`${item.id}-prompt`,type:'userMessage',content:[{type:'text',text:agent.prompt}]},agent.id)}
    {groupFileTools(visible,transcriptView).map((entry,index,rows)=><React.Fragment key={entry.id}>{renderItem(entry,agent.id,entry.type==='reasoning'?reasoningPlacement(rows,index,transcriptView):undefined)}</React.Fragment>)}
    {resultNeeded && renderItem({id:`${item.id}-result`,type:'agentMessage',text:agent.result},agent.id)}
    {stats && !running && !loading && <p className="sag-stats" data-subagent-stats="">{agentConclusionText(stats)}</p>}
    {error && <p role="alert" className="source-tool-error">{error}</p>}
    {running || loading ? <div role="status" className="sag-thinking"><SourceSpark size={18} state="thinking"/><span className="source-sr-only">{t("Thinking…")}</span></div> : !visible.length && !agent.result && <p className="sag-empty">{agent.status==='unknown'?t('No activity yet'):t(agent.status==='failed'?'No result — task failed':agent.status==='stopped'?'No result — task stopped':'No result — task ended')}</p>}
  </div></div>;
}
// A continuable sub-agent's follow-up box (the DeepSeek app's continuable conversations take follow-up prompts in
// submission order while they run): sent as turn/start on the child's id; Stop stays where it is.
function AgentComposer({name,onSend}) {
  const [text,setText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const label=t('Message {name}…',{name:name||t('sub-agent')});
  const send=async()=>{const value=text.trim();if(!value||busy)return;setBusy(true);setError('');
    try{await onSend(value);setText('');}catch(failure){setError(failure?.message||String(failure));}finally{setBusy(false);}};
  return <form className="sag-composer" onSubmit={event=>{event.preventDefault();void send();}}>
    <div className="sag-composer-box">
      <textarea aria-label={label} placeholder={label} rows={1} value={text} disabled={busy} onChange={event=>setText(event.target.value)}
        onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();void send();}}}/>
      <SourceSettingsButton type="submit" size="sm" variant="primary" icon="ArrowUp" iconOnly aria-label={t('Send')} busy={busy} disabled={!text.trim()||busy}/>
    </div>
    {error&&<p role="alert" className="source-tool-error">{error}</p>}
  </form>;
}
export function SourceTasksPane({transcriptView="normal",state,sessionId,views=[],onBack,onClose,onOpen,onLoad,onMessage,canMessage,renderItem,headerCenter,controls,background}) {
  const rawCurrent=views.at(-1),pane=useRef(null),load=useRef(onLoad);load.current=onLoad;
  const [loadState,setLoadState]=useState({id:null,pending:false,error:null});
  const item=rawCurrent && (state.items[rawCurrent.ownerId || sessionId] || []).find(item=>item.id===rawCurrent.toolId);
  const agent=rawCurrent && agentView(state,item||{},rawCurrent.threadId);
  useEffect(()=>{
    if(!rawCurrent?.threadId)return;
    let live=true;setLoadState({id:rawCurrent.threadId,pending:true,error:null});
    load.current(rawCurrent.threadId).then(()=>{if(live)setLoadState({id:rawCurrent.threadId,pending:false,error:null});},error=>{if(live)setLoadState({id:rawCurrent.threadId,pending:false,error:error.message});});
    return()=>{live=false;};
  },[rawCurrent?.threadId,state.approvalConnectionEpoch]);
  const prevStatusRef=useRef({id:null,status:null});
  useEffect(()=>{
    const tid=rawCurrent?.threadId ?? null, nextStatus=agent?.status ?? null;
    const prev=prevStatusRef.current;
    prevStatusRef.current={id:tid,status:nextStatus};
    if(!tid || prev.id !== tid)return;
    const wasLive=prev.status==='running' || prev.status==='unknown';
    const isTerminal=nextStatus==='completed' || nextStatus==='failed' || nextStatus==='stopped' || nextStatus==='denied';
    if(!wasLive || !isTerminal)return;
    let live=true;
    Promise.resolve(load.current(tid)).catch(error=>{if(live)setLoadState(cur=>cur.id===tid?{...cur,error:error?.message||String(error)}:cur);});
    return()=>{live=false;};
  },[rawCurrent?.threadId,agent?.status]);
  useLayoutEffect(()=>{pane.current?.querySelector('.source-pane-header button')?.focus({preventScroll:true});},[rawCurrent?.threadId]);
  const current=rawCurrent && agent?.name && agent.name !== t('Agent') && agent.name !== rawCurrent.description ? { ...rawCurrent, description: agent.name } : rawCurrent;
  const spawns=(state.items[sessionId] || []).filter(item=>item.type==='collabAgentToolCall' && item.tool==='spawnAgent');
  // rw (cccc2cf0a :12505-12522, mounted :13790): "Clear finished tasks" leads the header's trailing controls while
  // the task list shows (not under a sub-agent view), disabled rather than hidden when nothing has finished.
  const clear=views.length===0 && background && sessionId ? <SourceClearFinishedTasks sessionId={sessionId}/> : null;
  const trailing=node=>!clear ? node : React.isValidElement(node) && typeof node.type!=='string' ? React.cloneElement(node,{leading:<>{clear}{node.props.leading}</>}) : <>{clear}{node}</>;
  return <aside ref={pane} className="source-file-panel detail-panel sag-pane" aria-label={t("Background tasks")} onKeyDown={event=>{
    if(event.key==='Escape' && !event.defaultPrevented && !event.target.closest('[role="menu"]')){event.preventDefault();event.stopPropagation();onClose();}
  }}>
    <header className="source-pane-header" data-pane-header="tasks">
      {views.length>0 && <button className="source-icon-button" aria-label={t("Back")} onClick={onBack}><Icon name="CaretLeft" size={16}/></button>}
      <span className="sag-pane-title">{current?.description || t('Background tasks')}</span>{/* ka [H, t, o] then pe (panes-toggle-current.js:1627-1632): handle after the title */}{headerCenter}{trailing(controls)}
    </header>
    {agent ? <AgentTranscript transcriptView={transcriptView} key={current.threadId} agent={agent} state={state} stats={agentConclusionStats(state,agent)} item={item||{}} renderItem={renderItem} loading={loadState.id===current.threadId && loadState.pending} error={loadState.id===current.threadId && loadState.error}/> : !current&&background ? background : <div className="sag-transcript">
      {current ? <p className="sag-empty">{t("No activity yet")}</p> : spawns.map(item=><React.Fragment key={item.id}>{renderItem(item,sessionId)}</React.Fragment>)}
      {!current && !spawns.length && <p className="sag-empty">{t("No activity yet")}</p>}
    </div>}
    {agent && onMessage && canMessage?.(current.threadId) && <AgentComposer key={`composer-${current.threadId}`} name={agent.name} onSend={text=>onMessage(current.threadId,text)}/>}
  </aside>;
}
