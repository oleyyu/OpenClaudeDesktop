import React,{useEffect,useRef,useState} from 'react';
import {SourceSettingsButton as Button} from './source-settings-button.jsx';
import {accountSettingsPlan,signInOptions,bridgeSignIns,removableSignIn,relayProvider,RELAY_TEMPLATE} from './account-settings-model.mjs';
import {PROVIDER_PROTOCOLS,validateProvider} from '../electron/prefs/model-settings.mjs';
import {signOutConfirmText,engineMajor} from './settings-core-copy.mjs';
import {SourceSelect} from './source-select.jsx';
import {t} from '../electron/i18n/index.mjs';
import {planLabel} from './usage-model.mjs';
import {coreForEngine,coreSupports} from '../electron/core-registry.mjs';
import {signInBrand,keyBrand} from './account-brand-model.mjs';
import {SourceBrandLogo} from './source-brand-logo.jsx';
import {Icon} from './icons';
import {CLAUDE_PROVIDER,claudeAccountEntry,claudeDateText,claudeExpiry,claudeSignInNeed,claudeSignInText} from './claude-signin-model.mjs';
import './source-account-settings.css';

const PENDING_PHASES=['starting','waiting','cancelling'];
// A row's leading mark (SettingRow row.leading): the vendor's logo, or a glyph on the same tile where there is none
// (an API key type brand-logos.mjs has no logo for).
const Mark=({brand,glyph='Key'})=>brand?<SourceBrandLogo brand={brand} size={32}/>:<span className="sbl ss-account-glyph" style={{'--sbl-size':'32px'}} aria-hidden="true"><Icon name={glyph} size={16}/></span>;
// The key type select is as wide as its longest label, within 24–46ch: its menu is as wide as the select, so a
// narrower one cut Qwen Code's "Alibaba Cloud Model Studio key (Hong Kong)" short. A letter is about 0.8ch in the
// interface font and a CJK character 1.7ch; 9ch more for the padding, the caret and the chosen option's check mark.
const keyTypeWidth=labels=>`${Math.min(46,Math.max(24,Math.ceil(9+Math.max(0,...labels.map(label=>[...String(label)].reduce((n,c)=>n+(c.codePointAt(0)>0x2e7f?1.7:.8),0))))))}ch`;
// A row of the same group without a mark keeps the slot, so its copy lines up with the rows that have one.
const NO_MARK=<span aria-hidden="true"/>;

// What a pending sign-in (account-operations login) asks of the user, for Settings › Account and setup's Sign in step:
// a device code to enter; nothing (connecting: the core reuses a sign-in already on this Mac, so there is no page to
// reopen); the tab the agent opened itself (openedByAgent: reopen shows the manual page); else the browser.
export function pendingSignIn(login,core){
  const reopen=login?.connecting?null:login?.openedByAgent?t('Open sign-in page'):t('Open browser');
  const text=login?.userCode?t('Enter this code on the sign-in page.'):login?.connecting?t('Connecting with the sign-in already on this Mac. This can take a minute.')
    :login?.openedByAgent?t('Finish signing in in the browser tab {core} opened.',{core}):t('Finish signing in in your browser.');
  return {text,reopen};
}
// The Claude row's state (claude-signin-model.mjs): signed in as whom and until when, or why it needs a sign-in again
// (attention: shown under the row, and its Sign in becomes the accent 'Sign in again'). Null before Claude is connected.
export function claudeRow(snapshot,now=Date.now()){
  const entry=claudeAccountEntry(snapshot);
  if(!entry)return null;
  const need=claudeSignInNeed(entry,now),expiry=claudeExpiry(entry,now);
  const ends=expiry?claudeDateText(expiry.at):'';
  if(need){
    const again=need.reason!=='missing'&&need.reason!=='tooOld';
    return {state:need.reason,again,description:!again?t('Claude Code isn’t ready.'):need.reason==='signedOut'?t('Claude Code is signed out.'):t('Claude Code’s sign-in has ended.'),attention:claudeSignInText(need.reason,{expiresAt:expiry?.at??null})};
  }
  if(entry.checking)return {state:'checking',description:t('Checking Claude Code’s sign-in…')};
  const who=typeof entry.email==='string'&&entry.email?entry.email:'';
  // Claude Code's subscriptionType ('max', 'pro', 'team'…) as the plan's name.
  const plan=typeof entry.plan==='string'&&entry.plan?entry.plan.charAt(0).toUpperCase()+entry.plan.slice(1):'';
  const signed=who?(plan?t('Signed in as {email} ({plan})',{email:who,plan}):t('Signed in as {email}',{email:who})):t('Signed in with Claude Code');
  if(expiry?.soon)return {state:'soon',again:true,description:signed,attention:claudeSignInText('soon',{expiresAt:expiry.at})};
  return {state:'signedIn',description:ends?t('{account} · sign-in ends {date}',{account:signed,date:ends}):signed};
}
// A browser sign-in's device code (deviceCode: true), unless the running core's version is past deviceCodeBefore
// (OpenCode 2.x signs in to ChatGPT in the browser only).
const offersDeviceCode=(option,engine)=>{
  if(option.deviceCode!==true)return false;
  const before=option.deviceCodeBefore,major=engineMajor(engine);
  return !(Number.isFinite(before)&&major!==null&&major>=before);
};

// A third-party relay's protocol, as Settings › Models names it.
const RELAY_PROTOCOL_LABELS={'openai-completions':'OpenAI Chat Completions','openai-responses':'OpenAI Responses','anthropic-messages':'Anthropic Messages'};
const RELAY_OPTION=Object.freeze({template:RELAY_TEMPLATE,label:'Third-party relay'});

// onModelSettings: main's model-settings ops (providers-read / provider-save / provider-remove), for a core that reads
// Settings › Models' custom providers (capabilities.customProviders: OpenCode, MiMo): its key type select then offers
// "Third-party relay", saved as such a provider; onReconnect restarts the core so its models load.
export function useAccountSettings({snapshot,auth,connected,busy,engine,onLogin,onAccountAction,onRefreshAccount,onOpenExternal,onModelSettings,onReconnect,cloudStatus=null,onRefreshCloudStatus=null}) {
  const [working,setWorking]=useState(null),[error,setError]=useState(''),[confirm,setConfirm]=useState(false);
  // An API key form (descriptor login.apiKey): the chosen key type and the typed key.
  const [keyTemplate,setKeyTemplate]=useState(null),[keyValue,setKeyValue]=useState('');
  // Which sign-in row started the pending sign-in (account-operations' login state names no provider), so only that
  // row turns into Open browser / Cancel and says what to do next.
  const [pendingRow,setPendingRow]=useState(null);
  // A sign-in page that ends on a one-time code to paste back (login.acceptsCode: MiMo's manual sign-in).
  const [codeValue,setCodeValue]=useState('');
  // The relay form (key type "Third-party relay"): protocol, endpoint, model ids; the key is keyValue. relayNote: what
  // was saved or removed, until the core restarts ({text}); relayGone: relays removed here that account/read still lists.
  const [relayApi,setRelayApi]=useState(PROVIDER_PROTOCOLS[0]),[relayURL,setRelayURL]=useState(''),[relayModels,setRelayModels]=useState('');
  const [relayNote,setRelayNote]=useState(null),[relayGone,setRelayGone]=useState([]);
  const locked=useRef(false),alive=useRef(true),cancelRef=useRef(null),signoutRef=useRef(null),wasConfirm=useRef(false),opener=useRef(null);
  const scope=useRef(null);scope.current={connected,auth,snapshot};
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  // Who is signed in, by content: every account/read is a new object, and one that says the same must not close an open
  // confirmation under the pointer.
  const accountKey=JSON.stringify(snapshot?.account??null);
  useEffect(()=>setConfirm(false),[accountKey]);
  useEffect(()=>{if(!connected){setConfirm(false);setError('');}},[connected]);
  // confirm: true asks before signing out of everything (the account row), a provider id before signing out of that one
  // sign-in or saved key (its own row); focus returns to the button that asked, when it is still there.
  useEffect(()=>{if(confirm)cancelRef.current?.focus();else if(wasConfirm.current)(opener.current?.isConnected?opener.current:signoutRef.current)?.focus();wasConfirm.current=!!confirm;},[confirm]);
  const ask=(which,event)=>{opener.current=event?.currentTarget??null;setConfirm(which);};
  const phase=auth?.phase||'idle',login=auth?.login,account=snapshot?.account;
  useEffect(()=>{if(phase==='idle'){setPendingRow(null);setCodeValue('');}},[phase]);
  const waiting=phase==='waiting',active=phase!=='idle';
  async function run(fn,operation){
    if(locked.current)return;locked.current=true;setWorking(operation);setError('');const owner=scope.current;
    try{await fn();return true;}catch(e){if(alive.current&&scope.current.connected&&owner.snapshot===scope.current.snapshot)setError(e.message);return false;}
    finally{locked.current=false;if(alive.current)setWorking(null);}
  }
  const action=operation=>run(()=>onAccountAction({operation}),operation);
  const disabled=!connected||working||active;
  // ks busy owns the active action without replacing its label or disabling
  // the focused native button. Other actions remain genuinely unavailable.
  const refreshing=working==='refresh'||phase==='refreshing';
  const signingOut=working==='logout'||(phase==='signingOut'&&!String(working??'').startsWith('logout:'));
  const cancelling=working==='cancel'||phase==='cancelling';
  const signInBusy=working==='chatgpt',deviceBusy=working==='chatgptDeviceCode';
  const message=auth?.error||error;
  const alert=message?<p role="alert" className="ss-account-error">{message}</p>:null;
  // What a sign-out left signed in (account-operations notice, e.g. OpenCode 2.x's Claude Code): shown until the next operation.
  const notice=!message&&auth?.notice?<p role="status" className="ss-account-notice">{auth.notice}</p>:null;
  const refreshButton=<Button size="sm" busy={refreshing} disabled={!connected||!onRefreshAccount||!!((working||active)&&!refreshing)} onClick={()=>run(onRefreshAccount,'refresh')}>{t('Refresh')}</Button>;
  // DeepSeek core: one key row (Refresh, Manage keys); no ChatGPT sign-in, sign-out or device code.
  const plan=accountSettingsPlan(snapshot,{engine});
  if(plan.kind==='deepseek')return [{id:'account',label:plan.label,description:plan.description,searchText:`DeepSeek account API key ${plan.description} Manage keys Refresh`,control:<div className="ss-account-controls">
    {refreshButton}
    <Button size="sm" busy={working==='manage'} disabled={!onOpenExternal||!!(working&&working!=='manage')} onClick={()=>run(()=>onOpenExternal(plan.manageUrl),'manage')}>{t('Manage keys')}</Button>
  </div>,below:alert}];
  const options=plan.kind==='bridge'?plan:signInOptions(engine), name=options.name;
  // Who is signed in, Refresh, and a two-step Sign out: account-operations refuses a logout without confirmed:true, and
  // the confirmation says the core's own sign-in on this Mac goes too (signOutConfirmText).
  // A bridge that says its sign-out can't remove this account (ACP codeDesktop.canSignOut false: a Kimi or MiniMax key in the
  // agent's own config, Gemini's GEMINI_API_KEY) gets no Sign out, unless the core's sign-out removes keys (signOutRemovesKeys: Qwen).
  const signOutRemovesKeys=coreForEngine(typeof engine==='string'?engine:engine?.engine).login?.signOutRemovesKeys===true;
  const keptKey=!!account&&account.type==='apiKey'&&snapshot?.codeDesktop?.canSignOut===false&&!signOutRemovesKeys;
  // A bridge core's own sign-ins (account/read <flavor>.providers, e.g. OpenCode's): which rows are signed in, and
  // whether anything is left to sign out of. Settings › Models providers keep the account (chats need no sign-in) but
  // can't be signed out of here: no Sign out then, and the account row says it isn't signed in.
  const signIns=plan.kind==='bridge'?bridgeSignIns(snapshot):null;
  const nothingToSignOut=!!account&&signIns?.canSignOut===false;
  // A running response doesn't lock sign-out (the sidebar's account menu never did, and the response may use another
  // provider, or hang): the confirmation says what it can do to that response instead.
  const runningNote=busy?<p>{t('A response is running. If it uses this account, it may stop with an error.')}</p>:null;
  const accountRow=(description,searchText,showAlert=true,leading=null)=>({id:'account',label:t('Account'),description,searchText,...(leading?{leading}:{}),control:<div className="ss-account-controls">
    {refreshButton}
    {account&&onAccountAction&&!keptKey&&!nothingToSignOut&&<Button ref={signoutRef} size="sm" disabled={disabled||!!confirm} onClick={event=>ask(true,event)}>{t('Sign out')}</Button>}
  </div>,below:<>{notice}{keptKey&&<p role="status" className="ss-account-notice">{t('Signing out here can’t remove this key. Remove it where it is set to sign out of {core}.',{core:name})}</p>}{account&&confirm===true&&!keptKey&&!nothingToSignOut&&<div className="ss-account-confirm"><p>{signOutConfirmText(engine)}</p>{runningNote}<div className="ss-account-controls"><Button ref={cancelRef} size="sm" disabled={!!working||signingOut} onClick={()=>setConfirm(false)}>{t('Cancel')}</Button><Button size="sm" variant="primary" busy={signingOut} disabled={!!(working&&!signingOut)||!connected} onClick={async()=>{if(await run(()=>onAccountAction({operation:'logout',confirmed:true}),'logout'))setConfirm(false);}}>{t('Confirm sign out')}</Button></div></div>}{showAlert&&alert}</>});
  // An API key (descriptor login.apiKey): Get a key beside the label; below it one line with the key type (when there
  // are several), the write-only field and Save key. marked: the row leads with the chosen key type's logo.
  const keyId=(entry,index)=>entry.template??String(index);
  const relays=typeof onModelSettings==='function'&&coreSupports(engine,'customProviders');
  const restartNote=relayNote?<div className="ss-account-relay-note"><p role="status" className="ss-account-notice">{relayNote.text}</p>{onReconnect&&<Button size="sm" variant="primary" busy={working==='restart'} disabled={!!(working&&working!=='restart')} onClick={async()=>{if(await run(()=>onReconnect(),'restart')){setRelayNote(null);setRelayGone([]);}}}>{t('Restart core')}</Button>}</div>:null;
  const apiKeyRow=(baseKeys,marked=false)=>{
    const keys=relays&&baseKeys.length?[...baseKeys,RELAY_OPTION]:baseKeys;
    const index=Math.max(0,keys.findIndex((entry,i)=>keyId(entry,i)===keyTemplate)), template=keys[index];
    if(!template)return null;
    if(template.template===RELAY_TEMPLATE){
      // A relay: the same custom provider Settings › Models adds (provider-save), its id taken from the endpoint's host.
      const canSaveRelay=!!onModelSettings&&!!relayURL.trim()&&!!relayModels.trim()&&!!keyValue.trim()&&!(working||active);
      const saveRelay=async()=>{
        let saved=null;
        const ok=await run(async()=>{
          const read=await onModelSettings({op:'providers-read'});
          const routes=Array.isArray(read?.providers)?read.providers.map(entry=>entry?.route).filter(Boolean):[];
          const provider=validateProvider(relayProvider({api:relayApi,baseURL:relayURL,models:relayModels},routes));
          await onModelSettings({op:'provider-save',provider,apiKey:keyValue});
          saved=provider;
        },'relay');
        if(ok&&saved&&alive.current){setKeyValue('');setRelayURL('');setRelayModels('');setRelayNote({text:t('Saved {name}. Restart the core to use its models.',{name:saved.displayName||saved.route})});}
      };
      return {id:'apikey',label:t('API key'),searchText:`${name} API key third-party relay endpoint ${keys.map(entry=>entry.label).join(' ')}`,...(marked?{leading:<Mark brand={null} glyph="Key"/>}:{}),
        below:<><form className="ss-account-key ss-account-relay" style={{'--ss-key-type-width':keyTypeWidth(keys.map(entry=>t(entry.label)))}} onSubmit={event=>{event.preventDefault();if(canSaveRelay)void saveRelay();}}>
          <SourceSelect label={t('Key type')} value={RELAY_TEMPLATE} items={keys.map((entry,i)=>({value:keyId(entry,i),label:t(entry.label)}))} onChange={setKeyTemplate}/>
          <SourceSelect label={t('Protocol')} value={relayApi} items={PROVIDER_PROTOCOLS.map(value=>({value,label:RELAY_PROTOCOL_LABELS[value]||value}))} onChange={setRelayApi}/>
          <input data-cds="TextInput" className="cds-input cds-reset ss-account-key-input ss-account-relay-wide" aria-label={t('Endpoint URL')} placeholder="https://api.example.com/v1" value={relayURL} maxLength={512} autoComplete="off" spellCheck={false} autoCapitalize="off"
            onChange={event=>setRelayURL(event.target.value)}/>
          <input data-cds="TextInput" className="cds-input cds-reset ss-account-key-input ss-account-relay-wide" aria-label={t('Model ids')} placeholder={t('Model ids, separated by commas')} value={relayModels} maxLength={4000} autoComplete="off" spellCheck={false} autoCapitalize="off"
            onChange={event=>setRelayModels(event.target.value)}/>
          <input type="password" data-cds="TextInput" className="cds-input cds-reset ss-account-key-input" aria-label={t('API key')} placeholder={t('The relay’s API key')} value={keyValue} autoComplete="off" spellCheck={false}
            onChange={event=>setKeyValue(event.target.value)}/>
          <Button size="sm" variant="primary" busy={working==='relay'} disabled={!canSaveRelay} onClick={saveRelay}>{t('Save relay')}</Button>
        </form>{restartNote}</>};
    }
    const save=async()=>{if(await run(()=>onLogin('apiKey',{apiKey:keyValue,...(template.template?{codeDesktop:{template:template.template}}:{})}),'apikey'))setKeyValue('');};
    const canSave=!!connected&&!!onLogin&&!!keyValue.trim()&&!(working||active);
    // The field's hint: the descriptor's own, else the key's name; beside a key type select, which already names it,
    // how such a key starts (keyPrefix, "sk-ant-…") or just "API key".
    const keyPlaceholder=template.keyPlaceholder||(keys.length>1?(template.keyPrefix?`${template.keyPrefix}…`:t('API key')):t(template.label));
    return {id:'apikey',label:t('API key'),searchText:`${name} API key ${keys.map(entry=>entry.label).join(' ')}`,...(marked?{leading:<Mark brand={keyBrand(template)}/>}:{}),
      control:template.keyUrl&&onOpenExternal?<button type="button" className="ss-account-link" onClick={()=>onOpenExternal(template.keyUrl)}>{t('Get a key')} ↗</button>:null,
      below:<><form className="ss-account-key" style={{'--ss-key-type-width':keyTypeWidth(keys.map(entry=>t(entry.label)))}} onSubmit={event=>{event.preventDefault();if(canSave)void save();}}>
        {keys.length>1&&<SourceSelect label={t('Key type')} value={keyId(template,index)} items={keys.map((entry,i)=>({value:keyId(entry,i),label:t(entry.label)}))} onChange={setKeyTemplate}/>}
        <input type="password" data-cds="TextInput" className="cds-input cds-reset ss-account-key-input" aria-label={t('API key')} placeholder={keyPlaceholder} value={keyValue} autoComplete="off" spellCheck={false}
          onChange={event=>setKeyValue(event.target.value)}/>
        <Button size="sm" variant="primary" busy={working==='apikey'} disabled={!canSave} onClick={save}>{t('Save key')}</Button>
      </form>{restartNote}</>};
  };
  if(plan.kind==='bridge'){
    // Bridge core (e.g. ZCode, OpenCode, the ACP agents): who is signed in, its plan, browser sign-ins, device codes and API keys.
    // A key's detail (ACP codeDesktop.detail: "From GEMINI_API_KEY") says where it is set.
    const supportsCloud=coreSupports(engine,'remoteAgents');
    const detail=account?.type==='apiKey'&&typeof snapshot?.codeDesktop?.detail==='string'&&snapshot.codeDesktop.detail.trim()?snapshot.codeDesktop.detail.trim():null;
    const cloudEmail=supportsCloud&&cloudStatus?.signedIn===true&&typeof cloudStatus.account==='string'&&cloudStatus.account.trim()?cloudStatus.account.trim():null;
    // Nothing to sign out of: only providers set elsewhere (Settings › Models, a config file, an environment variable).
    const using=nothingToSignOut?[...new Set(signIns.providers.filter(entry=>entry.removable!==true&&entry.needsAuth!==true).map(entry=>entry.name||entry.id))]:[];
    const who=nothingToSignOut?(using.length?t('Not signed in · using {providers}',{providers:using.join(', ')}):t('Not signed in'))
      :account?.email||(account?.type==='apiKey'?(detail?t('Signed in with an API key ({detail})',{detail}):t('Signed in with an API key')):(cloudEmail&&account?cloudEmail:account?t('Signed in'):cloudEmail?cloudEmail:snapshot==null?t('Account unavailable'):t('Not signed in')));
    // Every row leads with a logo: the core's own on the account row, each sign-in's vendor on its row.
    const coreBrand=coreForEngine(typeof engine==='string'?engine:engine?.engine).brand??null;
    const rows=[accountRow(who,`${name} account Sign out Refresh`,true,<Mark brand={coreBrand} glyph="User"/>)];
    // The core's own next step while nothing is signed in (account/read codeDesktop.hint, e.g. how Qwen Code takes a provider).
    if(!account&&typeof snapshot?.codeDesktop?.hint==='string'&&snapshot.codeDesktop.hint.trim())rows.push({id:'hint',leading:NO_MARK,label:t('How to sign in'),description:t(snapshot.codeDesktop.hint.trim())});
    // planLabel: a Codex PlanType id reads as its product name, 'unknown' (an ACP sign-in without a plan) is no row; a
    // bridge's list of sign-in providers (OpenCode: 'OpenAI, GitHub Copilot') isn't a plan.
    if(planLabel(account?.planType))rows.push({id:'plan',leading:NO_MARK,label:/,\s/.test(account.planType)?t('Signed in with'):t('Subscription plan'),description:planLabel(account.planType)});
    else if(supportsCloud&&typeof cloudStatus?.planTier==='string'&&cloudStatus.planTier.trim())rows.push({id:'plan',leading:NO_MARK,label:t('Subscription plan'),description:cloudStatus.planTier.trim()});
    // While a sign-in is pending, the row that started it shows its next step: the one clicked here, else the one
    // account-operations names (login.provider, e.g. a sign-in started from setup); with neither, every row does.
    const startedRow=pendingRow||(login?.provider?`${login.type==='chatgptDeviceCode'?'device':'browser'}-${login.provider}`:null);
    const mine=row=>waiting&&(!startedRow||startedRow===row);
    const start=(row,type,provider)=>{setPendingRow(row);return run(()=>onLogin(type,provider?{codeDesktop:{provider}}:{}),row);};
    if(supportsCloud){
      const isApiKey=account?.type==='apiKey';
      const personalReady=cloudStatus?.signedIn===true&&cloudStatus?.isPersonalGoogle===true;
      const cloudDescription=!cloudStatus
        ? t('Checking Antigravity Cloud status…')
        : cloudStatus.available===false
          ? t('Install Antigravity CLI (agy) to use Remote Agents cloud sessions.')
          : personalReady&&isApiKey
            ? t('Ready · signed in as {email} (Google OAuth). Local sessions use your API key; cloud sessions use your Google account.',{email:cloudEmail||t('Google account')})
            : personalReady
              ? (cloudEmail?t('Ready · signed in as {email}',{email:cloudEmail}):t('Ready · signed in with a personal Google account'))
              : cloudStatus.signedIn&&!cloudStatus.isPersonalGoogle
                ? t('Signed in as {email}, which isn’t a personal Google account. Remote Agents requires a personal Google account.',{email:cloudEmail||t('Google account')})
                : isApiKey
                  ? t('Remote Agents requires a personal Google account sign-in. Your Gemini API key is only used for local sessions.')
                  : t('Sign in with a personal Google account to use Antigravity Cloud.');
      const googleOption=options.browser[0]??null;
      const cloudRefreshBusy=working==='cloud-refresh';
      rows.push({
        id:'antigravity-cloud',
        leading:<Mark brand={null} glyph="Cloud"/>,
        label:t('Antigravity Cloud'),
        searchText:'Antigravity Cloud remote agent Google OAuth email eligibility sign in API key',
        description:cloudDescription,
        control:<div className="ss-account-controls">
          {typeof onRefreshCloudStatus==='function'&&<Button size="sm" busy={cloudRefreshBusy} disabled={!!((working||active)&&!cloudRefreshBusy)} onClick={()=>run(onRefreshCloudStatus,'cloud-refresh')}>{t('Refresh')}</Button>}
          {!personalReady&&cloudStatus?.available!==false&&googleOption&&onLogin&&<Button size="sm" variant="secondary" busy={working==='browser-google'} disabled={!connected||!!(working||active)} onClick={()=>start('browser-google',googleOption.type||'chatgpt',googleOption.provider)}>{t('Sign in with Google')}</Button>}
        </div>,
      });
    }
    const next=pendingSignIn(login,name);
    const waitingControls=<>{next.reopen&&<Button size="sm" disabled={!connected||!login?.url} onClick={()=>action('open')}>{next.reopen}</Button>}<Button size="sm" busy={cancelling} onClick={()=>action('cancel')}>{t('Cancel sign-in')}</Button></>;
    const pasteCode=login?.acceptsCode?<form className="ss-account-key ss-account-paste" onSubmit={async event=>{event.preventDefault();if(codeValue.trim()&&await run(()=>onAccountAction({operation:'code',code:codeValue.trim()}),'code'))setCodeValue('');}}>
      <input data-cds="TextInput" className="cds-input cds-reset ss-account-key-input" aria-label={t('Code from the browser')} placeholder={t('If the page shows a code, paste it here')} value={codeValue} autoComplete="off" spellCheck={false}
        onChange={event=>setCodeValue(event.target.value)}/>
      <Button type="submit" size="sm" busy={working==='code'} disabled={!connected||!onAccountAction||!codeValue.trim()||!!(working&&working!=='code')}>{t('Submit code')}</Button>
    </form>:null;
    // One accent button at most: with several ways in, none is the obvious one, and a column of accent buttons shouts.
    const signInVariant=!account&&options.browser.length+options.deviceCode.length===1?'primary':'secondary';
    const codeBelow=row=>mine(row)&&login?.userCode?<code className="ss-account-code" aria-label={t('Sign-in code')}>{login.userCode}</code>:null;
    // One sign-in or saved key signed out on its own row (account/logout codeDesktop.provider), after a confirmation there.
    // A key (auth api) is never the browser or device-code row's sign-in, even under the same provider id (an OpenAI or
    // xAI key): it gets a row of its own below.
    const signedInEntry=provider=>{const entry=removableSignIn(signIns,provider);return entry&&entry.auth!=='api'?entry:null;};
    const rowSignOut=(entry,label,removeKey=false)=>{
      const busyHere=working===`logout:${entry.id}`;
      return <Button size="sm" busy={busyHere} disabled={!connected||!onAccountAction||!!confirm||!!((working||active)&&!busyHere)} onClick={event=>ask(entry.id,event)}>{removeKey?t('Remove key'):t('Sign out')}</Button>;
    };
    const rowConfirm=(entry,text,removeKey=false)=>confirm===entry.id?<div className="ss-account-confirm"><p>{text}</p>{runningNote}<div className="ss-account-controls"><Button ref={cancelRef} size="sm" disabled={!!working} onClick={()=>setConfirm(false)}>{t('Cancel')}</Button><Button size="sm" variant="primary" busy={working===`logout:${entry.id}`} disabled={!!(working&&working!==`logout:${entry.id}`)||!connected} onClick={async()=>{if(await run(()=>onAccountAction({operation:'logout',confirmed:true,provider:entry.id}),`logout:${entry.id}`))setConfirm(false);}}>{removeKey?t('Remove key'):t('Confirm sign out')}</Button></div></div>:null;
    const signOutText=(entry,label)=>entry.id===CLAUDE_PROVIDER?t('Stop using Claude Code’s sign-in in {core}? Claude Code itself stays signed in on this Mac.',{core:name}):t('Sign out of {name}? You can sign in again here any time.',{name:label});
    const signedDescription=entry=>entry.needsAuth?t('Needs a new sign-in.'):typeof entry.email==='string'&&entry.email?t('Signed in as {email}',{email:entry.email}):t('Signed in');
    for(const option of options.browser){
      const key=option.provider||option.type||'browser', row=`browser-${key}`, deviceRow=`device-${key}`;
      const deviceCode=offersDeviceCode(option,engine), pendingHere=mine(row)||(deviceCode&&mine(deviceRow));
      // Claude (OpenCode's claude-agent, the user's own Claude Code): what its sign-in is now, from account/read.
      const claude=key===CLAUDE_PROVIDER?claudeRow(snapshot):null;
      // Signed in here (a removable sign-in of this provider): it says so and offers Sign out; Sign in stays only while
      // the sign-in needs renewing (Claude Code's Sign in again, a needs_auth status).
      const entry=signedInEntry(option.provider), label=t(option.label);
      const offerSignIn=!entry||!!claude?.again||entry.needsAuth===true;
      const attention=claude?.attention&&!pendingHere?<p role="status" className="ss-account-notice" data-claude-signin={claude.state}>{claude.attention}</p>:null;
      rows.push({id:`signin-${key}`,leading:<Mark brand={signInBrand(option,coreBrand)} glyph="User"/>,label,searchText:`${option.label} sign in${deviceCode?' device code':''}${entry?' sign out':''}`,
        description:pendingHere?next.text:claude?.description||(entry?signedDescription(entry):t('Opens your browser to sign in.')),control:<div className="ss-account-controls">
        {/* Sign in comes last, so every row's Sign in sits in one column at the right edge. */}
        {pendingHere?waitingControls:<>
          {entry&&rowSignOut(entry,label)}
          {offerSignIn&&deviceCode&&<Button size="sm" variant="ghost" busy={working===deviceRow} disabled={!connected||!onLogin||!!(working||active)} onClick={()=>start(deviceRow,'chatgptDeviceCode',option.provider)}>{t('Use device code')}</Button>}
          {offerSignIn&&<Button size="sm" variant={claude?.attention?'primary':signInVariant} busy={working===row} disabled={!connected||!onLogin||!!(working||active)} onClick={()=>start(row,option.type||'chatgpt',option.provider)}>{claude?.again?t('Sign in again'):t('Sign in')}</Button>}
        </>}
      </div>,below:<>{attention}{codeBelow(deviceRow)}{mine(row)&&pasteCode}{entry&&rowConfirm(entry,signOutText(entry,label))}</>});
    }
    options.deviceCode.forEach((option,index)=>{
      const row=`device-${option.provider||index}`, pendingHere=mine(row);
      const entry=option.provider?signedInEntry(option.provider):null, label=t(option.label);
      rows.push({id:`device-${option.provider||index}`,leading:<Mark brand={signInBrand(option,coreBrand)} glyph="User"/>,label,searchText:`${option.label} sign in device code${entry?' sign out':''}`,
        description:pendingHere?(login?.userCode?t('Enter this code on the sign-in page.'):t('Finish signing in in your browser.')):entry?signedDescription(entry):t('Shows a code to enter on the sign-in page.'),control:<div className="ss-account-controls">
        {pendingHere?waitingControls:<>{entry&&rowSignOut(entry,label)}{(!entry||entry.needsAuth===true)&&<Button size="sm" variant={signInVariant} busy={working===row} disabled={!connected||!onLogin||!!(working||active)}
          onClick={()=>start(row,option.type||'chatgptDeviceCode',option.provider)}>{t('Sign in')}</Button>}</>}
      </div>,below:<>{codeBelow(row)}{entry&&rowConfirm(entry,signOutText(entry,label))}</>});
    });
    // Saved API keys (auth api) and sign-ins no row above offers (one made in OpenCode's own TUI): a row each, to remove.
    const offered=new Set([...options.browser,...options.deviceCode].map(option=>option.provider).filter(Boolean));
    for(const entry of signIns?.providers??[]){
      if(entry.removable!==true||(entry.auth!=='api'&&offered.has(entry.id)))continue;
      const isKey=entry.auth==='api', template=isKey?options.apiKey.find(option=>option.template===entry.id):null;
      const label=isKey?(template?t(template.label):t('{name} API key',{name:entry.name||entry.id})):(entry.name||entry.id);
      rows.push({id:`${isKey?'savedkey':'signedin'}-${entry.id}`,leading:isKey?<Mark brand={keyBrand(template??{template:entry.id})}/>:<Mark brand={null} glyph="User"/>,label,
        searchText:`${label} ${isKey?'API key remove key':'sign out'}`,description:isKey?t('Saved in {core}',{core:name}):signedDescription(entry),
        control:<div className="ss-account-controls">{rowSignOut(entry,label,isKey)}</div>,
        below:rowConfirm(entry,isKey?t('Remove this key from {core}? Chats that use it stop working until you add a key again.',{core:name}):signOutText(entry,label),isKey)});
    }
    // Third-party relays (Settings › Models custom providers: auth settings): a row each, removable here too.
    if(relays)for(const entry of signIns?.providers??[]){
      if(entry.auth!=='settings'||relayGone.includes(entry.id))continue;
      const which=`relay:${entry.id}`, label=entry.name||entry.id;
      const remove=async()=>{if(await run(async()=>{await onModelSettings({op:'provider-remove',route:entry.id});},which)&&alive.current){setConfirm(false);setRelayGone(list=>[...list,entry.id]);setRelayNote({text:t('Removed {name}. Restart the core to apply.',{name:label})});}};
      rows.push({id:`relay-${entry.id}`,leading:<Mark brand={null} glyph="Key"/>,label,searchText:`${label} third-party relay remove`,description:t('Third-party relay · also in Settings › Models'),
        control:<div className="ss-account-controls"><Button size="sm" busy={working===which} disabled={!connected||busy||!!confirm||!!(working&&working!==which)} onClick={event=>ask(which,event)}>{t('Remove')}</Button></div>,
        below:confirm===which?<div className="ss-account-confirm"><p>{t('Remove {name}? Its endpoint, model list and saved API key are deleted from this Mac.',{name:label})}</p><div className="ss-account-controls"><Button ref={cancelRef} size="sm" disabled={!!working} onClick={()=>setConfirm(false)}>{t('Cancel')}</Button><Button size="sm" variant="primary" busy={working===which} disabled={!!(working&&working!==which)} onClick={remove}>{t('Remove')}</Button></div></div>:null});
    }
    const keyRow=apiKeyRow(options.apiKey,true);
    if(keyRow)rows.push(keyRow);
    return rows;
  }
  // Codex on a custom endpoint (Settings › Models): no ChatGPT account applies, so no Sign in rows (unless one is under way).
  if(plan.customEndpoint&&!PENDING_PHASES.includes(phase))return [{id:'account',label:t('Account'),description:t('Using a custom endpoint (Settings › Models)'),searchText:`${name} account custom endpoint relay Refresh`,control:<div className="ss-account-controls">
    {refreshButton}
  </div>,below:alert}];
  const accountLabel=account?.email || ({chatgpt:t('Connected with ChatGPT'),chatgptAuthTokens:t('Connected with ChatGPT'),apiKey:t('API key authentication'),amazonBedrock:'Amazon Bedrock'})[account?.type] || (account?t('Connected'):snapshot==null?t('Account unavailable'):t('Not signed in'));
  const rows=[accountRow(accountLabel,`${name} account Sign out Refresh`,!!account)];
  if(planLabel(account?.planType))rows.push({id:'plan',label:t('Subscription plan'),description:planLabel(account.planType)});
  if(!account||PENDING_PHASES.includes(phase))rows.push({id:'signin',label:t('Sign in with ChatGPT'),searchText:'Sign in with ChatGPT device code Cancel login',description:phase==='starting'?t('Starting sign-in…'):phase==='cancelling'?t('Cancelling sign-in…'):phase==='refreshing'?t('Checking account…'):waiting?(login?.userCode?t('Enter this code on the sign-in page.'):t('Complete sign-in in your browser.')):t('Sign in through your browser, or use a device code.'),control:<div className="ss-account-controls">
    {waiting||phase==='cancelling'?<><Button size="sm" busy={working==='open'} disabled={!connected||!!(working&&working!=='open')||!waiting||!onAccountAction||!login?.url} onClick={()=>action('open')}>{t('Open browser')}</Button><Button size="sm" busy={cancelling} disabled={!connected||!!(working&&!cancelling)||(!waiting&&!cancelling)||!onAccountAction} onClick={()=>action('cancel')}>{t('Cancel sign-in')}</Button></>:<><Button size="sm" variant="primary" busy={signInBusy} disabled={!connected||!onLogin||!!((working||active)&&!signInBusy)} onClick={()=>run(()=>onLogin('chatgpt'),'chatgpt')}>{t('Sign in')}</Button><Button size="sm" busy={deviceBusy} disabled={!connected||!onLogin||!!((working||active)&&!deviceBusy)} onClick={()=>run(()=>onLogin('chatgptDeviceCode'),'chatgptDeviceCode')}>{t('Use device code')}</Button></>}
  </div>,below:<>{login?.userCode&&<code className="ss-account-code" aria-label={t('Sign-in code')}>{login.userCode}</code>}{!account&&alert}</>});
  // The core's API key sign-in (descriptor login.apiKey, e.g. Codex's OpenAI API key), offered while signed out.
  const keyRow=!account&&!PENDING_PHASES.includes(phase)?apiKeyRow(options.apiKey):null;
  if(keyRow)rows.push(keyRow);
  return rows;
}
