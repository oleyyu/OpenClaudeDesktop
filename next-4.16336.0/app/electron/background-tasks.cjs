const {connectionMatches}=require('./session-operations.cjs');
const {coreError}=require('./codex.cjs');
const parentId=thread=>thread?.parentThreadId||thread?.source?.subAgent?.thread_spawn?.parent_thread_id;
// modelProviders: [] lists Codex children recorded under any provider (OpenAI or a saved custom endpoint); bridges ignore it.
const DEFAULT_TIMEOUT_MS=10000;
function createBackgroundTasks({getClient,getConfig,timeoutMs=DEFAULT_TIMEOUT_MS}){
 const known=new Map(),reads=new Map(),inFlight=new Map();
 function prune(owner=getClient(),connection=owner?.connection,threadIds=getConfig()?.threadIds){
  const active=Array.isArray(threadIds)?new Set(threadIds):null;
  const connected=!!owner&&!!connection&&!connection.closed;
  for(const [id,entry] of known){
   if(!connected||entry.owner!==owner||entry.connection!==connection||(active&&!active.has(id)))known.delete(id);
  }
  for(const [id,entry] of inFlight){
   if(!connected||entry.owner!==owner||entry.connection!==connection||(active&&!active.has(id))){
    inFlight.delete(id);
    if(reads.get(id)===entry.request)reads.delete(id);
   }
  }
  if(!connected){reads.clear();return;}
  if(active){for(const id of reads.keys())if(!active.has(id))reads.delete(id);}
 }
 function read({threadId},{fresh=false}={}){
  const threadIds=getConfig()?.threadIds;
  const owner=getClient(),connection=owner?.connection;
  prune(owner,connection,threadIds);
  if(!Array.isArray(threadIds)||!threadIds.includes(threadId))return Promise.reject(Error('Unknown session.'));
  const stale=()=>!connection||connection.closed||owner!==getClient()||owner.connection!==connection;
  if(stale())return Promise.reject(coreError(owner,'{core} is not connected.'));
  if(fresh)inFlight.delete(threadId);
  else{const active=inFlight.get(threadId);if(active&&active.owner===owner&&active.connection===connection)return active.promise;}
  const request=Symbol('read');
  reads.set(threadId,request);
  let slot=null;
  const promise=(async()=>{
   try{
    const result={children:[],terminals:[],errors:[]};
    let childrenError=null,terminalsError=null;
    const isBridgeCore=Boolean(owner?.serverInfo?.engine&&owner.serverInfo.engine!=='codex');
    // Codex hides spawned threads from unscoped lists. Bridges use their own parent hint.
    const childrenParams={sourceKinds:['subAgentThreadSpawn'],limit:100,modelProviders:[],...(isBridgeCore?{codeDesktop:{parentThreadId:threadId}}:{parentThreadId:threadId})};
    for(const [key,method,params] of [['children','thread/list',childrenParams],['terminals','thread/backgroundTerminals/list',{threadId,limit:100}]]){
     try{let cursor=null;const seen=new Set();do{const page=await owner.request(method,{...params,...(cursor?{cursor}:{})},timeoutMs,connection);if(stale())throw Error('Connection changed.');if(!Array.isArray(page.data))throw Error('Background task list is unavailable.');result[key].push(...page.data);cursor=page.nextCursor;if(cursor&&seen.has(cursor))throw Error('Background task pagination did not advance.');if(cursor)seen.add(cursor);if(seen.size>=100)throw Error('Background task list is incomplete.');}while(cursor);
     }catch(error){if(stale())throw error;result.errors.push(`${key}: ${error.message}`);if(key==='children')childrenError=error;else terminalsError=error;}}
    result.children=result.children.filter(t=>parentId(t)===threadId);
    if(stale())throw Error('Connection changed.');
    if(reads.get(threadId)===request&&!terminalsError){
     const liveIds=getConfig()?.threadIds;
     if(Array.isArray(liveIds)&&liveIds.includes(threadId))known.set(threadId,{owner,connection,terminals:[...result.terminals]});
    }
    if(childrenError)result.childrenError=childrenError.message;
    if(terminalsError)result.terminalsError=terminalsError.message;
    return result;
   }finally{
    if(slot&&inFlight.get(threadId)===slot)inFlight.delete(threadId);
    if(reads.get(threadId)===request)reads.delete(threadId);
   }
  })();
  if(!fresh){slot={owner,connection,request,promise};inFlight.set(threadId,slot);}
  return promise;
 }
 function terminate({threadId,processId,expected}){
  const threadIds=getConfig()?.threadIds;
  const owner=getClient(),connection=owner?.connection;
  prune(owner,connection,threadIds);
  if(!connectionMatches(owner,expected))throw coreError(owner,'The {core} connection changed. The stop request was not sent.');
  if(!Array.isArray(threadIds)||!threadIds.includes(threadId))throw Error('This background process is no longer available.');
  const snapshot=known.get(threadId);
  // A live item can precede the next inventory poll. Confirm actual process
  // membership before stopping it; never act on the item ID alone.
  const send=terminals=>{
   if(owner!==getClient()||connection!==owner?.connection||!connectionMatches(owner,expected))throw coreError(owner,'The {core} connection changed. The stop request was not sent.');
   const currentIds=getConfig()?.threadIds;
   if(!Array.isArray(currentIds)||!currentIds.includes(threadId)||!terminals.some(t=>t.processId===processId))throw Error('This background process is no longer available.');
   return owner.request('thread/backgroundTerminals/terminate',{threadId,processId},120000,connection).then(result=>{
    if(owner===getClient()&&connection===owner?.connection){
     const current=known.get(threadId);
     if(current&&current.owner===owner&&current.connection===connection){
      const remaining=current.terminals.filter(t=>t.processId!==processId);
      if(remaining.length)known.set(threadId,{owner,connection,terminals:remaining});
      else known.delete(threadId);
     }
     const active=inFlight.get(threadId);
     if(active&&active.owner===owner&&active.connection===connection)inFlight.delete(threadId);
     reads.delete(threadId);
    }else prune();
    return result;
   });
  };
  if(snapshot?.owner===owner&&snapshot.connection===connection&&snapshot.terminals.some(t=>t.processId===processId))return send(snapshot.terminals);
  return read({threadId},{fresh:true}).then(result=>{if(result.terminalsError)throw Error(result.terminalsError);return send(result.terminals);});
 }
 function observe(event){
  if(event?.kind==='connection'&&!event.connected){known.clear();reads.clear();inFlight.clear();}
 }
 return {read,terminate,observe};
}
module.exports={createBackgroundTasks};
