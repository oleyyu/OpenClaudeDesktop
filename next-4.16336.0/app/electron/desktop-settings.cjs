const fs=require('node:fs/promises'),fsSync=require('node:fs'),path=require('node:path');
const {execFile,execFileSync,spawn}=require('node:child_process');
const {t,getAssistantName}=require('./i18n/index.mjs');
const {sessionCore,coreForEngine}=require('./core-registry.mjs');
const {createKeepAwakeNotice}=require('./keep-awake-notice.cjs');
const { createSleepInterruptions } = require('./sleep-interruption.cjs');
const { VALID_HOLD_KEYS, VALID_CLEANUP, validQuickEntryShortcut, validQuickEntryDictationShortcut, validDictationShortcut } = require('./voice-hotkeys.cjs');
// Fidelity F14: the original's first-run defaults. index.chunk-ChZ67Jhw.js preferences start with
// notificationLevels {} and rH reads an unset level as banner (c71860c77-yvGrrWO9.js:2270 `A?.[e] ?? "banner"`);
// ccKeepAwakeWhileWorking defaults to true; ccKeepAwakeOnBattery defaults to false (plugged-in sessions always stay
// awake while working; battery auto keep-awake is opt-in in Settings).
const defaults={permissionNotifications:'banner',questionNotifications:'banner',completeNotifications:'banner',notificationSound:'system',drawAttention:false,keepAwake:true,keepAwakeOnBattery:false,keepAwakeEnabled:false,keepAwakeLidClosed:false,workflowAntiStall:true,workflowKeepAwakeLidClosed:false,antigravityWakeUp:false,antigravityWakeUpSystemSleep:true,menuBarEnabled:true,autoUpdateNotifications:true,skippedUpdateVersion:'',archiveInactiveDays:0,worktreeLocation:'project',quickEntryShortcut:'double-tap-option',quickEntryDictationShortcut:'off',dictationShortcut:'default',sableOtterEnabled:false,sableOtterTalkHold:'right-command+right-option',sableOtterDictateHold:'right-command',sableOtterShowLiveWords:true,sableOtterMuteAudio:true,sableOtterCleanUpDictation:'default',sableOtterTerms:[]};
// w13-close-cowork-ui (coworkui-scheduled-02): keepAwakeEnabled is the desktop's other keep-awake, the Scheduled page
// banner's "Keep awake" switch (c6ad19bb9 / c1e3f823e: shared-78 MC _b("keepAwakeEnabled", !1)); asar
// index.chunk-jPKPzV-P.js holds the computer awake while it is on (Yjr `Hy("keepAwakeEnabled")===!0?mU(Jjr):hU(Jjr)`, Kjr
// `powerSaveBlocker.start("prevent-app-suspension")`), with or without work and on battery too. Default off (main
// default `keepAwakeEnabled:!1`). keepAwake / keepAwakeOnBattery stay ccKeepAwakeWhileWorking / ccKeepAwakeOnBattery.
// c71860c77:2004-2029 D: permission and question offer Off/Badge only/Banners; Task complete (idle) only Off/Banners.
const NOTIFICATION_LEVELS={permissionNotifications:['off','badge','banner'],questionNotifications:['off','badge','banner'],completeNotifications:['off','banner']};
// A Task complete level saved as 'badge' by an older build reads as Banners, the nearest level the original offers.
function desktopPreferences(config){const result={...defaults,...config};if(result.completeNotifications==='badge')result.completeNotifications='banner';return result;}
function desktopPatch(patch){const result={};for(const [key,levels] of Object.entries(NOTIFICATION_LEVELS))if(key in patch){if(!levels.includes(patch[key]))throw Error('Invalid notification level.');result[key]=patch[key];}
 for(const key of ['drawAttention','keepAwake','keepAwakeOnBattery','keepAwakeEnabled','keepAwakeLidClosed','workflowAntiStall','workflowKeepAwakeLidClosed','antigravityWakeUp','antigravityWakeUpSystemSleep','menuBarEnabled','autoUpdateNotifications','sableOtterEnabled','sableOtterShowLiveWords','sableOtterMuteAudio'])if(key in patch){if(typeof patch[key]!=='boolean')throw Error('Invalid desktop setting.');result[key]=patch[key];}
 if('skippedUpdateVersion' in patch){if(typeof patch.skippedUpdateVersion!=='string'||(patch.skippedUpdateVersion!==''&&!/^\d+\.\d+\.\d+$/.test(patch.skippedUpdateVersion)))throw Error('Invalid skipped update version.');result.skippedUpdateVersion=patch.skippedUpdateVersion;}
 if('quickEntryShortcut' in patch){if(!validQuickEntryShortcut(patch.quickEntryShortcut))throw Error('Invalid Quick Entry shortcut.');result.quickEntryShortcut=patch.quickEntryShortcut;}
 if('quickEntryDictationShortcut' in patch){if(!validQuickEntryDictationShortcut(patch.quickEntryDictationShortcut))throw Error('Invalid Quick Entry dictation shortcut.');result.quickEntryDictationShortcut=patch.quickEntryDictationShortcut;}
 if('dictationShortcut' in patch){if(!validDictationShortcut(patch.dictationShortcut))throw Error('Invalid dictation shortcut.');result.dictationShortcut=patch.dictationShortcut;}
 for(const key of ['sableOtterTalkHold','sableOtterDictateHold'])if(key in patch){if(!VALID_HOLD_KEYS.has(patch[key]))throw Error('Invalid hold-to-talk key.');result[key]=patch[key];}
 if('sableOtterCleanUpDictation' in patch){if(!VALID_CLEANUP.has(patch.sableOtterCleanUpDictation))throw Error('Invalid dictation cleanup setting.');result.sableOtterCleanUpDictation=patch.sableOtterCleanUpDictation;}
 if('sableOtterTerms' in patch){if(!Array.isArray(patch.sableOtterTerms)||patch.sableOtterTerms.length>200||!patch.sableOtterTerms.every(v=>typeof v==='string'&&v.length<=60))throw Error('Invalid dictation vocabulary.');result.sableOtterTerms=patch.sableOtterTerms.map(v=>v.trim()).filter(Boolean);}
 if('notificationSound' in patch){if(!['system','none'].includes(patch.notificationSound))throw Error('Invalid notification sound.');result.notificationSound=patch.notificationSound;}
 if('archiveInactiveDays' in patch){if(![0,1,2,7,14,30].includes(patch.archiveInactiveDays))throw Error('Invalid archive interval.');result.archiveInactiveDays=patch.archiveInactiveDays;}
 if('worktreeLocation' in patch){if(!['project','custom'].includes(patch.worktreeLocation))throw Error('Invalid worktree location.');result.worktreeLocation=patch.worktreeLocation;}
 return result;
}
// NotificationService (2.31226.0 index.chunk-CiiI592G.js showIdleNotification / TV): a banner is titled with the
// session's title (its name, else its first prompt) — controls and whitespace runs folded to one space, at most 100
// characters then '…' — so several sessions' banners say which one finished; the app name stands in for an untitled one.
const NOTIFICATION_TITLE_MAX=100;
function notificationTitle(metadata,fallback='OpenClaude Desktop'){
 const raw=[metadata?.name,metadata?.preview].find(value=>typeof value==='string'&&value.trim());
 if(!raw)return fallback;
 const text=raw.replace(/[\s\p{Cc}]+/gu,' ').replace(/\p{Cs}/gu,'').trim(),chars=Array.from(text);
 return !chars.length?fallback:chars.length>NOTIFICATION_TITLE_MAX?`${chars.slice(0,NOTIFICATION_TITLE_MAX).join('')}\u2026`:text;
}
async function directoryUsage(root){let bytes=0,files=0,incomplete=false;const todo=[root];while(todo.length){const dir=todo.pop();let entries;try{entries=await fs.readdir(dir,{withFileTypes:true});}catch{incomplete=true;continue;}for(const entry of entries){if(++files>100000)return {path:root,bytes,incomplete:true};const target=path.join(dir,entry.name);if(entry.isSymbolicLink())continue;if(entry.isDirectory())todo.push(target);else if(entry.isFile())try{bytes+=(await fs.stat(target)).size;}catch{incomplete=true;}}}return {path:root,bytes,incomplete};}
// isViewingSession(id): a focused, visible window shows the session (main.cjs: windowRegistry.windowsShowing), when
// its banner is skipped as the reference's isUserViewingSession does; isAppFocused: any app window has the focus (no
// Dock badge then). Without them the first window's focus stands in for both.
// R4i-small SM1 (cov0-05): systemIdleMs (ms without keyboard or mouse input) defaults to powerMonitor.getSystemIdleTime;
// keepAwakeClock / keepAwakeTimers / keepAwakeLog are injected by tests (keep-awake-notice.cjs).
// pmset disablesleep is system-wide and outlives the process (caffeinate -w does not): markerPath (userData) records
// that this app turned it on, so a launch after a crash / force quit that skipped dispose() can turn it back off (recover).
function createDarwinLidBlocker({markerPath=null,exec={execFile,execFileSync,spawn}}={}){
 const {execFile,execFileSync,spawn}=exec;
 let active=false,generation=0,inFlight=false,applied='0',caffeinate=null,lastCaffeinateStart=0,caffeinateFailures=0;
 const stopCaffeinate=()=>{if(!caffeinate)return;const child=caffeinate;caffeinate=null;try{child.kill('SIGTERM');}catch{}};
 const spawnCaffeinate=()=>{
  if(caffeinate||!active)return;
  const now=Date.now();
  if(caffeinateFailures>=3&&now-lastCaffeinateStart<5000)return;
  lastCaffeinateStart=now;
  try{
   const child=spawn('/usr/bin/caffeinate',['-dimsu','-w',String(process.pid)],{stdio:'ignore'});
   caffeinate=child;
   const startedAt=now;
   child.on('exit',()=>{if(caffeinate===child){caffeinate=null;if(active&&Date.now()-startedAt<5000)caffeinateFailures++;else caffeinateFailures=0;}});
   child.unref();
  }catch{caffeinateFailures++;caffeinate=null;}
 };
 const mark=()=>{if(markerPath)try{fsSync.writeFileSync(markerPath,String(process.pid));}catch{}};
 const unmark=()=>{if(markerPath)try{fsSync.rmSync(markerPath,{force:true});}catch{}};
 // Serialize async `pmset -a disablesleep` transitions so a delayed stop/cleanup never overwrites a newer start.
 const flushPmset=()=>{
  if(inFlight)return;
  const want=active?'1':'0';
  if(want===applied)return;
  const mine=generation;
  inFlight=true;
  execFile('/usr/bin/sudo',['-n','/usr/bin/pmset','-a','disablesleep',want],(error)=>{
   inFlight=false;
   if(error){
    if(want==='1'&&applied==='0'&&(!active||mine===generation))unmark();
    if((active?'1':'0')!==want||(active&&mine!==generation))flushPmset();
    return;
   }
   applied=want;
   if(want==='0'&&!active&&mine===generation)unmark();
   if((active?'1':'0')!==want)flushPmset();
  });
 };
 return {
  isActive:()=>active,
  recover(){
   if(active||!markerPath||!fsSync.existsSync(markerPath))return false;
   try{execFileSync('/usr/bin/sudo',['-n','/usr/bin/pmset','-a','disablesleep','0'],{stdio:'ignore',timeout:5000});}catch{return false;}
   applied='0';
   unmark();return true;
  },
  ensure(){if(active&&!caffeinate)spawnCaffeinate();},
  start(){
   if(active){if(!caffeinate)spawnCaffeinate();return;}
   active=true;
   generation++;
   caffeinateFailures=0;
   mark();
   flushPmset();
   spawnCaffeinate();
  },
  stop({sync=false}={}){
   if(!active)return;
   active=false;
   generation++;
   stopCaffeinate();
   if(sync){try{execFileSync('/usr/bin/sudo',['-n','/usr/bin/pmset','-a','disablesleep','0'],{stdio:'ignore'});applied='0';unmark();}catch{}}
   else flushPmset();
  },
 };
}
const NOOP_LID_BLOCKER={isActive:()=>false,recover(){return false;},start(){},stop(){}};
const lidMarkerPath=(app)=>{try{const dir=app?.getPath?.('userData');return typeof dir==='string'&&dir?path.join(dir,'lid-sleep-disabled'):null;}catch{return null;}};
const parentOfThread=(thread)=>thread?.parentThreadId||thread?.source?.subAgent?.thread_spawn?.parent_thread_id||null;
const RUNNING_SUBAGENT_STATUS=new Set(['running','inProgress','active','pendingInit']);
function createDesktopSettings({app,powerSaveBlocker,powerMonitor,Notification,getConfig,getClient,sessionOperations,save,emit,getWindow,gitStatus,isViewingSession,isAppFocused,isSessionBusy,isKnownSession,onArchive,systemIdleMs,keepAwakeClock,keepAwakeTimers,keepAwakeLog,lidBlocker,sweepTimers}){
 const active=new Map(),workflowThreads=new Map(),modelWorkflows=new Map(),activeSubagents=new Map(),parents=new Map(),notices=new Map();let eventRevision=0;let blocker=null,blockerMode=null,timer=null,started=false,disposed=false,archiving=false,thermalNotified=false;
 const isKnown=(id)=>{const c=getConfig();return Boolean(Array.isArray(c?.threadIds)&&c.threadIds.includes(id))||(typeof isKnownSession==='function'&&isKnownSession(id)===true);};
 const setSweepInterval=sweepTimers?.setInterval??setInterval,clearSweepInterval=sweepTimers?.clearInterval??clearInterval;
 const lid=lidBlocker??(process.platform==='darwin'&&!process.env.NODE_TEST_CONTEXT?createDarwinLidBlocker({markerPath:lidMarkerPath(app)}):NOOP_LID_BLOCKER);
 const prefs=()=>desktopPreferences(getConfig());
 const thermalState=()=>typeof powerMonitor.getCurrentThermalState==='function'?powerMonitor.getCurrentThermalState():'nominal';
 const isOverheated=()=>{const s=thermalState();return s==='serious'||s==='critical';};
 const hasKeepAwakeFor=(id,metadata)=>{for(let cur=id,depth=0;cur&&depth<8;cur=parents.get(cur),depth++)if(metadata[cur]?.keepAwake===true||metadata[cur]?.keepAwakeLidClosed===true)return true;return false;};
 const hasLidClosedAwakeFor=(id,metadata)=>{for(let cur=id,depth=0;cur&&depth<8;cur=parents.get(cur),depth++)if(metadata[cur]?.keepAwakeLidClosed===true)return true;return false;};
 const belongsTo=(id,sessionId)=>{for(let cur=id,depth=0;cur&&depth<8;cur=parents.get(cur),depth++)if(cur===sessionId)return true;return false;};
 const anyWorkflowLive=()=>workflowThreads.size>0||modelWorkflows.size>0;
 const anyLiveWork=()=>active.size>0||workflowThreads.size>0||modelWorkflows.size>0||activeSubagents.size>0;
 const sessionLiveWork=(id)=>active.has(id)||[...workflowThreads.values()].includes(id)||[...modelWorkflows.values()].some(entry=>belongsTo(entry.threadId,id))||[...activeSubagents.entries()].some(([cid,pid])=>belongsTo(cid,id)||belongsTo(pid,id));
 const anySessionMatching=(metadata,matches)=>{
  for(const id of active.keys())if(matches(id,metadata))return true;
  for(const id of workflowThreads.values())if(matches(id,metadata))return true;
  for(const entry of modelWorkflows.values())if(matches(entry.threadId,metadata))return true;
  for(const [cid,pid] of activeSubagents.entries())if(matches(cid,metadata)||matches(pid,metadata))return true;
  return false;
 };
 const anySessionAwake=(metadata)=>anySessionMatching(metadata,hasKeepAwakeFor);
 const anySessionLidAwake=(metadata)=>anySessionMatching(metadata,hasLidClosedAwakeFor);
 // cov0-05: index.chunk-CFJssAFf.js noteKeptAwake(e,t): only a session that still exists, is not archived, has no error
 // and is not running gets keptAwake={heldMs,endedAt:Date.now()} (here: a desktop-kept-awake event for the windows).
 // A new turn drops it (LG/Un clear e.keptAwake); turnFailed: the session's last turn failed (n.error).
 const keptAwakeSessions=new Map(),turnFailed=new Set();
 function noteKeptAwake(id,heldMs){if(disposed||!isKnown(id)||active.has(id)||turnFailed.has(id))return false;const keptAwake={heldMs,endedAt:Date.now()};keptAwakeSessions.set(id,keptAwake);emit({kind:'desktop-kept-awake',threadId:id,keptAwake});return true;}
 function clearKeptAwake(id){if(keptAwakeSessions.delete(id))emit({kind:'desktop-kept-awake',threadId:id,keptAwake:null});}
 // W14-code fr2-12: DNPOm2Zc's sleepInterruption per session (sleep-interruption.cjs: qr on suspend, Yr on resume, Xr per
 // message), sent to the windows as desktop-sleep-interruption (the session view's CO field); n() = the same turn still runs.
 const sleep=createSleepInterruptions({onChange:(id,sleepInterruption)=>emit({kind:'desktop-sleep-interruption',threadId:id,sleepInterruption}),stillRunning:(id,turnId)=>active.get(id)===turnId});
 const sleepSuspended=()=>sleep.suspend(),sleepResumed=()=>sleep.resume();
 const keepAwake=createKeepAwakeNotice({onNotice:noteKeptAwake,
  systemIdleMs:typeof systemIdleMs==='function'?systemIdleMs:()=>typeof powerMonitor.getSystemIdleTime==='function'?powerMonitor.getSystemIdleTime()*1000:undefined,
  ...(keepAwakeClock?{now:keepAwakeClock}:{}),...(keepAwakeTimers?{setInterval:keepAwakeTimers.setInterval,clearInterval:keepAwakeTimers.clearInterval}:{}),...(keepAwakeLog?{log:keepAwakeLog}:{})});
 const keepAwakeSuspended=()=>keepAwake.suspended();
 // 1. On AC power (!onBattery): always keep awake while any session/workflow/subagent runs, even when Settings keepAwake is off.
 // 2. On battery: auto keep-awake for all running sessions when enabled in Settings (keepAwake && keepAwakeOnBattery),
 //    or when a running session explicitly enables per-session keepAwake / keepAwakeLidClosed.
 // 3. Closed-lid wake (lidBlocker) is per-session (sessionMetadata[id].keepAwakeLidClosed === true), OR workflow-scoped
 //    when Settings › Code › Dynamic workflows › workflowKeepAwakeLidClosed === true (with workflowAntiStall !== false)
 //    and at least one dynamic workflow (host runner or native core workflow) is running.
 function syncSweepTimer(p=prefs()){if(!disposed&&started&&p.archiveInactiveDays>0){if(!timer){timer=setSweepInterval(sweep,60000);timer?.unref?.();}}else if(timer!==null){clearSweepInterval(timer);timer=null;}}
 function power(){if(disposed)return;const p=prefs();syncSweepTimer(p);const metadata=getConfig()?.sessionMetadata||{},live=anyLiveWork(),workflowLive=anyWorkflowLive(),onBattery=powerMonitor.isOnBatteryPower(),sessionAwake=anySessionAwake(metadata),sessionLidAwake=anySessionLidAwake(metadata),workflowLidAwake=p.workflowAntiStall!==false&&p.workflowKeepAwakeLidClosed===true&&workflowLive,liveAwake=live&&(!onBattery||(p.keepAwake&&p.keepAwakeOnBattery)),needed=liveAwake||sessionAwake||workflowLidAwake||p.keepAwakeEnabled===true,desiredMode=needed?((sessionAwake||workflowLidAwake)?'prevent-display-sleep':'prevent-app-suspension'):null;if(desiredMode!==blockerMode){if(desiredMode!==null){const next=powerSaveBlocker.start(desiredMode);if(blocker!==null)powerSaveBlocker.stop(blocker);blocker=next;blockerMode=desiredMode;}else{if(blocker!==null)powerSaveBlocker.stop(blocker);blocker=null;blockerMode=null;}}
  const overheated=isOverheated();
  if(!overheated)thermalNotified=false;
  const lidRequested=sessionLidAwake||workflowLidAwake;
  const lidNeeded=lidRequested&&!overheated;
  if(lidNeeded){if(!lid.isActive())lid.start();else lid.ensure?.();}
  else if(lid.isActive()){
   lid.stop();
   if(overheated&&lidRequested&&!thermalNotified&&Notification.isSupported()){
    thermalNotified=true;
    const n=new Notification({title:'OpenClaude Desktop',body:t('System temperature is high; closed-lid wake has been turned off automatically.'),silent:p.notificationSound==='none'});
    const key=Symbol();notices.set(key,n);n.on('close',()=>notices.delete(key));n.show();
   }
  }
  // cov0-05: the working hold (official Fvr "code_turn": ccKeepAwakeWhileWorking and the battery rule) is what the
  // stayed-awake notice measures; another hold (plugged-in default or per-session awake) suppresses it when the setting is off.
  const working=p.keepAwake&&live,batteryOk=()=>p.keepAwakeOnBattery||!onBattery;
  if(working&&batteryOk())keepAwake.held();else if(keepAwake.isHeld())keepAwake.released(!p.keepAwake?'setting_off':!batteryOk()?'battery':'idle',{otherHold:needed});}
 function clearNotices(){for(const n of notices.values())n.close();notices.clear();app.dock?.setBadge('');}
 // {who}: the persona name, else the running core's assistant (i18n getAssistantName, set by main from the chosen
 // core). An interpolated value is never rewritten by t(), so the fallback must already be the core's name.
 const viewing=id=>typeof isViewingSession==='function'?isViewingSession(id)===true:!!getWindow()?.isFocused();
 const appFocused=()=>typeof isAppFocused==='function'?isAppFocused()===true:!!getWindow()?.isFocused();
 const titleFor=id=>notificationTitle(getConfig()?.threadMetadata?.[id]);
 // showPermissionNotification titles a Code permission banner with the project (git repo, else folder name) and puts
 // the session title in the subtitle (macOS); idle and question banners carry the session title.
 const permissionTitle=id=>{const cwd=getConfig()?.threadMetadata?.[id]?.cwd;return notificationTitle({name:typeof cwd==='string'&&cwd?path.basename(cwd):''});};
 const permissionSubtitle=id=>{const title=notificationTitle(getConfig()?.threadMetadata?.[id],'');return title?{subtitle:title}:{};};
 function notify(type,id){const p=prefs(),level=p[type+'Notifications'];if(!getConfig().threadIds.includes(id)||level==='off'||viewing(id))return;if(!appFocused()){app.dock?.setBadge('•');if(p.drawAttention)app.dock?.bounce('informational');}if(level!=='banner'||!Notification.isSupported())return;
 const n=new Notification({...(type==='permission'?{title:permissionTitle(id),...permissionSubtitle(id)}:{title:titleFor(id)}),body:((who)=>t(type==='complete'?'{who} has finished your instructions.':'{who} is waiting for your response.',{who}))((n=>typeof n==='string'&&n.length<=40&&!/[\x00-\x1f<>]/.test(n)?n:'')(getConfig().persona?.assistantName?.trim())||getAssistantName()),silent:p.notificationSound==='none'});const key=Symbol();notices.set(key,n);n.on('close',()=>notices.delete(key));n.on('click',()=>{getWindow()?.show();getWindow()?.focus();if(id)emit({kind:'desktop-navigate',threadId:id});});n.show();}
 // Cloud session completion / approval / question / auth OS notifications + Dock badge/bounce.
 function notifyCloud(type,{id,title,subtitle}={}){
  if(disposed||typeof id!=='string'||!id)return false;
  const p=prefs();
  const levelKey=type==='complete'?'completeNotifications':type==='question'?'questionNotifications':'permissionNotifications';
  const level=p[levelKey];
  if(level==='off'||viewing(id))return false;
  if(!appFocused()){app.dock?.setBadge('•');if(p.drawAttention)app.dock?.bounce('informational');}
  if(level!=='banner'||!Notification.isSupported())return true;
  const localizedTitle=typeof title==='string'&&title.trim()==='Antigravity Cloud'?t('Antigravity Cloud'):title;
  const cleanTitle=notificationTitle({name:localizedTitle},t('Antigravity Cloud'));
  const localizedSub=typeof subtitle==='string'&&subtitle.trim()==='Antigravity Cloud'?t('Antigravity Cloud'):subtitle;
  const cleanSub=typeof localizedSub==='string'&&localizedSub.trim()?notificationTitle({name:localizedSub},''):'';
  const who=(n=>typeof n==='string'&&n.length<=40&&!/[\x00-\x1f<>]/.test(n)?n:'')(getConfig()?.persona?.assistantName?.trim())||getAssistantName();
  const body=t(type==='complete'?'{who} has finished your instructions.':'{who} is waiting for your response.',{who});
  const n=new Notification({title:cleanTitle,...(cleanSub&&cleanSub!==cleanTitle?{subtitle:cleanSub}:{}),body,silent:p.notificationSound==='none'});
  const key=Symbol();notices.set(key,n);n.on('close',()=>notices.delete(key));
  n.on('click',()=>{getWindow()?.show();getWindow()?.focus();emit({kind:'desktop-navigate',threadId:id});});
  n.show();
  return true;
 }
 // A dynamic workflow the model started finished (workflow-tool-service.cjs): the Task complete level decides, as for turns.
 function notifyWorkflow(run){const p=prefs(),level=p.completeNotifications,id=run?.threadId;if(!id||!getConfig().threadIds.includes(id)||level==='off'||viewing(id)||!Notification.isSupported())return;
  const name=String(run.title||run.name||run.description||'').slice(0,80);const body=run.status==='completed'?t('Dynamic workflow “{name}” completed',{name}):run.status==='stopped'?t('Dynamic workflow “{name}” was stopped',{name}):t('Dynamic workflow “{name}” failed',{name});
  const n=new Notification({title:titleFor(id),body,silent:p.notificationSound==='none'});const key=Symbol();notices.set(key,n);n.on('close',()=>notices.delete(key));n.on('click',()=>{getWindow()?.show();getWindow()?.focus();emit({kind:'desktop-navigate',threadId:id});});n.show();}
 // The agent's own notification (PushNotification, agent-tools/notify.mjs): the Task complete level and the sound decide,
 // as for a finished turn; nothing while the app is in front (the user is looking). Clicking it opens the session.
 // Returns what happened: 'sent', or why not ('focused', 'off', 'unsupported', 'unknown').
 function notifyAgent(id,{title,message}={}){const p=prefs(),level=p.completeNotifications;if(typeof id!=='string'||!getConfig().threadIds.includes(id))return 'unknown';if(level==='off')return 'off';if(getWindow()?.isFocused())return 'focused';
  app.dock?.setBadge('•');if(p.drawAttention)app.dock?.bounce('informational');if(!Notification.isSupported())return 'unsupported';
  const clean=(value,max)=>String(value??'').replace(/[\x00-\x08\x0b-\x1f\x7f]/g,'').trim().slice(0,max);
  const n=new Notification({title:clean(title,80)||'OpenClaude Desktop',body:clean(message,200),silent:p.notificationSound==='none'});const key=Symbol();notices.set(key,n);n.on('close',()=>notices.delete(key));n.on('click',()=>{getWindow()?.show();getWindow()?.focus();emit({kind:'desktop-navigate',threadId:id});});n.show();return 'sent';}
 function observe(e){
  eventRevision++;
  let powerDirty=false;
  const setMap=(map,key,value)=>{if(!map.has(key)||map.get(key)!==value){map.set(key,value);powerDirty=true;}};
  const delMap=(map,key)=>{if(map.delete(key))powerDirty=true;};
  if(e.kind==='workflow'){if(e.run.status==='running')setMap(workflowThreads,e.run.id,e.run.threadId);else delMap(workflowThreads,e.run.id);if(powerDirty)power();return;}
  const p=e.params||{};
  if((e.method==='thread/started'||e.method==='codeDesktop/thread/updated')&&typeof p.thread?.id==='string'){const parent=parentOfThread(p.thread);if(typeof parent==='string'&&parent)setMap(parents,p.thread.id,parent);if(parent&&(p.thread.status?.type==='active'||p.thread.status==='active'))setMap(activeSubagents,p.thread.id,parent);else if(p.thread.status?.type==='idle'||p.thread.status==='idle')delMap(activeSubagents,p.thread.id);}
  if(e.method==='thread/status/changed'&&typeof p.threadId==='string'){const st=typeof p.status==='string'?p.status:p.status?.type;if(st==='active'&&parents.has(p.threadId))setMap(activeSubagents,p.threadId,parents.get(p.threadId));else if(st==='idle'||st==='notLoaded')delMap(activeSubagents,p.threadId);}
  if(e.method==='turn/started'){setMap(active,p.threadId,p.turn?.id);turnFailed.delete(p.threadId);keepAwake.turnStarted(p.threadId);clearKeptAwake(p.threadId);sleep.turnStarted(p.threadId,p.turn?.id);sleep.message(p.threadId,'progress');}
  if(typeof e.method==='string'&&e.method.startsWith('item/')&&typeof p.threadId==='string'){
   sleep.message(p.threadId,'progress');
   const item=p.item;
   if((e.method==='item/started'||e.method==='item/completed')&&item&&typeof item==='object'){
    const run=item.workflowRun;
    if(run&&typeof run==='object'&&typeof run.id==='string'&&run.id){
     const key=`model:${p.threadId}:${typeof item.id==='string'&&item.id?item.id:run.id}`;
     const settledByItem=e.method==='item/completed'&&!run.background&&['interrupted','failed','completed'].includes(item.status);
     if(run.status==='running'&&!settledByItem){
      const prev=modelWorkflows.get(key);
      const turnId=(typeof p.turnId==='string'&&p.turnId)||(typeof item.turnId==='string'&&item.turnId)||(typeof active.get(p.threadId)==='string'?active.get(p.threadId):null);
      const next={threadId:p.threadId,background:run.background===true,survivesDisconnect:run.survivesDisconnect===true,turnId:turnId??prev?.turnId??null};
      if(!prev||prev.threadId!==next.threadId||prev.background!==next.background||prev.survivesDisconnect!==next.survivesDisconnect||prev.turnId!==next.turnId){modelWorkflows.set(key,next);powerDirty=true;}
     }else delMap(modelWorkflows,key);
    }
    if(item.type==='collabAgentToolCall'&&item.agentsStates&&typeof item.agentsStates==='object'){
     const owner=typeof item.senderThreadId==='string'&&item.senderThreadId?item.senderThreadId:p.threadId;
     for(const [cid,info] of Object.entries(item.agentsStates)){
      if(!cid)continue;
      if(!parents.has(cid)&&owner)setMap(parents,cid,owner);
      if(RUNNING_SUBAGENT_STATUS.has(info?.status))setMap(activeSubagents,cid,owner);
      else if(info?.status)delMap(activeSubagents,cid);
     }
    }
    if(item.type==='subAgentActivity'&&typeof item.agentThreadId==='string'&&item.agentThreadId){
     if(item.kind==='started'&&!parents.has(item.agentThreadId))setMap(parents,item.agentThreadId,p.threadId);
     if(item.kind==='started')setMap(activeSubagents,item.agentThreadId,p.threadId);
     else if(item.kind==='completed'||item.kind==='interrupted')delMap(activeSubagents,item.agentThreadId);
    }
   }
  }
  if(e.method==='turn/completed'&&typeof p.threadId==='string'){
   sleep.message(p.threadId,'result',{isError:p.turn?.status==='failed'});
   const completedTurnId=typeof p.turn?.id==='string'&&p.turn.id?p.turn.id:null;
   for(const [key,entry] of modelWorkflows)if(entry.threadId===p.threadId&&!entry.background&&(!entry.turnId||!completedTurnId||entry.turnId===completedTurnId))delMap(modelWorkflows,key);
   if(activeSubagents.has(p.threadId))delMap(activeSubagents,p.threadId);
  }
  if(e.method==='turn/completed'&&active.has(p.threadId)&&(active.get(p.threadId)===p.turn?.id||sessionOperations.isActive?.(p.threadId)===false||(typeof p.threadId==='string'&&p.threadId.startsWith('cloud:')&&(!p.turn?.id||p.turn?.status==='interrupted')))){delMap(active,p.threadId);if(p.turn?.status==='failed')turnFailed.add(p.threadId);else turnFailed.delete(p.threadId);keepAwake.turnEnded(p.threadId,p.turn?.status==='interrupted'?'ended':'completed');if(p.turn?.status==='completed')notify('complete',p.threadId);}
  if(e.kind==='request')notify(e.method==='item/tool/requestUserInput'?'question':'permission',p.threadId);
  // A lost local ACP connection ends every local running turn (as a failed result) in the sleep record too,
  // while preserving independent Cloud (`cloud:*`) PTY sessions across local ACP disconnects.
  if((e.kind==='connection'&&!e.connected)||e.kind==='approval-invalidated'){powerDirty=true;for(const id of [...active.keys()]){if(typeof id==='string'&&id.startsWith('cloud:'))continue;active.delete(id);keepAwake.turnEnded(id,'ended');sleep.message(id,'result',{isError:true});}activeSubagents.clear();for(const [key,entry] of modelWorkflows)if(!entry.survivesDisconnect)modelWorkflows.delete(key);}
  if(powerDirty)power();
 }
 // P1-6: a session recorded by another core is not this core's to read (main.cjs sessionBelongsToCore's rule):
 // asking for it only earns an error per session per minute. Unattributed sessions and an unknown core still sweep.
 function foreignSession(id,owner){const mine=owner?.serverInfo?coreForEngine(owner.serverInfo.engine)?.id:(typeof owner?.spawnedCore==='string'&&owner.spawnedCore)||null;const theirs=sessionCore(getConfig().threadMetadata?.[id]);return Boolean(mine&&theirs&&mine!==theirs);}
 async function sweep(){if(archiving||disposed||!prefs().archiveInactiveDays)return;archiving=true;const owner=getClient();try{for(const id of [...getConfig().threadIds]){if(disposed||getClient()!==owner)return;if(foreignSession(id,owner))continue;if(sessionLiveWork(id)||isSessionBusy?.(id)===true)continue;try{sessionOperations.assertAvailable(id);const revision=eventRevision;const {thread}=await owner.request('thread/read',{threadId:id,includeTurns:false});const restoredAt=getConfig().restoredAt?.[id],lastActivity=Math.max(thread?.updatedAt*1000,Number.isFinite(restoredAt)?restoredAt:0);if(!thread||!['idle','notLoaded'].includes(thread.status?.type)||!Number.isFinite(thread.updatedAt)||Date.now()-lastActivity<prefs().archiveInactiveDays*86400000)continue;
 // Unknown terminal state fails closed. Never archive a session with live background work.
 // modelProviders: [] counts Codex children recorded under any provider (OpenAI or a custom endpoint); bridges ignore it.
 // notLoaded: not loaded by this core, so nothing of it runs here; the checks below still apply.
 const background=await owner.request('thread/backgroundTerminals/list',{threadId:id});if(!Array.isArray(background.data)||background.data.length||background.nextCursor)continue;
 const children=await owner.request('thread/list',{sourceKinds:['subAgent'],limit:100,modelProviders:[]});if(!Array.isArray(children.data)||children.nextCursor)continue;if(children.data.some(child=>(child.parentThreadId===id||child.source?.subAgent?.thread_spawn?.parent_thread_id===id)&&child.status?.type!=='idle'))continue;
 if(thread.cwd&&(getConfig().worktreeBases?.[thread.cwd]||(getConfig().worktreeDirectories||[]).includes(thread.cwd))){const status=await gitStatus(thread.cwd);if(!status.isRepo||(status.workingTreeDirty??status.hasChanges))continue;}/* F12: hasChanges now spans the branch's commits; the sweep keeps its dirty-tree gate. */
 if(disposed||owner!==getClient())return;if(revision!==eventRevision||!prefs().archiveInactiveDays||isSessionBusy?.(id)===true)continue;const release=sessionOperations.reserveMessage(id);try{await owner.request('thread/archive',{threadId:id});try{onArchive?.(id);}catch{}const c=getConfig();c.threadIds=c.threadIds.filter(x=>x!==id);c.archivedThreadIds=[...new Set([...c.archivedThreadIds,id])];save();keepAwake.turnEnded(id,'gone');keptAwakeSessions.delete(id);emit({kind:'desktop-archived',threadId:id});}finally{release();}
 }catch{/* A failed state query is not permission to archive. */}}}finally{archiving=false;}}
 function start(){started=true;powerMonitor.on('on-ac',power);powerMonitor.on('on-battery',power);powerMonitor.on?.('thermal-state-change',power);powerMonitor.on('suspend',keepAwakeSuspended);powerMonitor.on('suspend',sleepSuspended);powerMonitor.on('resume',sleepResumed);getWindow()?.on('focus',clearNotices);syncSweepTimer();lid.recover?.();power();} // power(): a saved keepAwakeEnabled holds from launch
 function dispose(){disposed=true;started=false;if(timer!==null){clearSweepInterval(timer);timer=null;}keepAwake.dispose();powerMonitor.removeListener('on-ac',power);powerMonitor.removeListener('on-battery',power);powerMonitor.removeListener?.('thermal-state-change',power);powerMonitor.removeListener('suspend',keepAwakeSuspended);powerMonitor.removeListener('suspend',sleepSuspended);powerMonitor.removeListener('resume',sleepResumed);sleep.dispose();getWindow()?.removeListener('focus',clearNotices);clearNotices();if(blocker!==null)powerSaveBlocker.stop(blocker);blocker=null;blockerMode=null;lid.stop({sync:true});}
 // clearNotices: main.cjs also calls it when any other main window takes the focus (start() binds only the first).
 return {observe,notifyCloud,notifyWorkflow,notifyAgent,power,start,dispose,sweep,clearNotices,noteKeptAwake,keptAwake:id=>keptAwakeSessions.get(id)??null,sleepInterruption:id=>sleep.get(id),snapshot:()=>({notifications:Notification.isSupported(),runOnStartup:app.getLoginItemSettings().openAtLogin,powerActive:blocker!==null,powerMode:blockerMode,lidActive:lid.isActive()}),setStartup(value){if(typeof value!=='boolean')throw Error('Invalid startup setting.');app.setLoginItemSettings({openAtLogin:value});return app.getLoginItemSettings().openAtLogin;}};
}
module.exports={defaults,NOTIFICATION_LEVELS,notificationTitle,desktopPreferences,desktopPatch,directoryUsage,createDesktopSettings,createDarwinLidBlocker};
