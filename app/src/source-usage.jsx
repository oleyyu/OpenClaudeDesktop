import React,{useEffect,useId,useRef,useState} from 'react';
import {SourceSettingsButton} from './source-settings-button.jsx';
import {localUsagePresentation,resetIneligibleText,usageEmptyText,usagePresentation,usageResetCountdown,usageResetLabel,usageTimePassed,usageWeekLine} from './usage-model.mjs';
import {CdsIcon} from './cds-core.mjs';
// W12b: the minute clock the desktop's usage meters read (shared-156 fK, exported Rr; session-rail-sections slices it).
import {useMinuteNow} from './generated/session-rail-sections/minute-clock.mjs';
import {SourceTimestamp} from './source-timestamp.jsx';
import {formatDayKey,localDayKey} from './home-model.mjs';
import {COST_FOOTNOTE,CUSTOM_COST_FOOTNOTE,USAGE_RANGE_DAYS,compactTokens,formatMoney,formatTokenCount,formatUsageModelName,usageCostPresentation,usageFallbackBreakdownPresentation,usageSpendPresentation} from './usage-cost-model.mjs';
import {SourceSegments} from './source-segments.jsx';
import {coreForEngine,coreName} from '../electron/core-registry.mjs';
import './source-usage.css';
import {t,tn,getLocale} from '../electron/i18n/index.mjs';

// Keep the server reason, omitting only Electron's known transport wrapper.
const usageErrorText = value => String(value).replace(/^Error invoking remote method 'desktop:call': (?:Error: )?/gm, '');

// The 'now' mark over a plan meter (19.39161.7 c54f6d7ff Li): a 2px bar on a 4px page-coloured gap, standing 4px past the
// track on both sides, with its caption centred under it. The two flex spacers let the caption slide along the bar and
// stop at its ends.
function TimeMark({passed}) {
 const at=`${passed.percent}%`;
 return <><span className="su-now" aria-hidden="true" style={{insetInlineStart:at}}><i/></span>
  <span className="su-now-line"><span style={{flex:`0 ${Math.max(1,100-passed.percent)} ${at}`}}/><span className="su-now-label">{passed.text}</span><span style={{flex:`0 ${passed.percent} ${100-passed.percent}%`}}/></span></>;
}
// claude.ai Settings › Usage meter row (Claude 19.39161.7 c54f6d7ff dl, in the page's `wigglyLyre` layout): the label over
// its reset line in a w-52 column (gap-1), then an 8px track with the 'now' mark and the bare percent at the end.
// The reset line is hp (usageResetLabel): 'Resets at 4:50 AM' today, else the weekday, in full on a weekly row.
// subRows: separate limits that share this window (usage-model row.parent). As claude.ai's 'This week ›', the whole row is
// the disclosure (KW + vI: a hover fill 8px past the row, the caret turning down as it opens) over a panel of rows named
// for their model alone, whose value reads '8% of Fable limit'. wide: that longer value needs min-w-44, on every row.
// thin: the credit limit's row further down the page, which keeps the 4px track, '1% used' (or value) and lU's countdown.
export function UsageRow({row,value:shown,subRows=[],folded=false,wide=subRows.length>0,thin=false}) {
 const title=useId(),description=useId(),panel=useId();
 const [open,setOpen]=useState(false);
 const now=useMinuteNow(),locale=getLocale();
 const reset=thin?usageResetCountdown(row.resetsAt,row.minutes,{now,locale,weekday:'long'}):usageResetLabel(row.resetsAt,row.minutes,locale,now,row.minutes===300?'short':'long');
 const lines=[folded?null:row.description,reset].filter(Boolean),passed=thin?null:usageTimePassed(row,now);
 const percent=Math.round(row.used),used=t('{percent}% used',{percent:percent.toLocaleString(locale)});
 const text=shown??(thin?used:folded?t('{percent}% of {model} limit',{percent:percent.toLocaleString(locale),model:row.name}):(percent/100).toLocaleString(locale,{style:'percent'}));
 const label=<span id={title} className="su-row-label">{folded?row.name:row.label}</span>;
 const main=<div className="su-row" data-variant={row.variant} data-thin={thin||undefined} data-wide={wide||undefined} data-marked={passed?true:undefined}>
  <div className="su-row-copy">
   {subRows.length?<button type="button" className="su-row-toggle" aria-expanded={open} aria-controls={panel} onClick={()=>setOpen(was=>!was)}>{label}<CdsIcon name="CaretDown" size="sm"/></button>:label}
   {lines.length>0&&<span id={description} className="su-row-detail">{lines.map((line,index)=><span key={index}>{line}</span>)}</span>}
  </div>
  <div className="su-row-value">
   <div className="su-bar-box"><div className="su-meter" role="meter" aria-labelledby={title} aria-describedby={lines.length?description:undefined}
    aria-valuemin={0} aria-valuemax={100} aria-valuenow={row.used} aria-valuetext={used} data-empty={row.used===0||undefined}>
    {row.used>0&&<div className="su-indicator" style={{'--usage-percent':`${row.used.toFixed(1)}%`}}/>}
   </div>{passed&&<TimeMark passed={passed}/>}</div><span className="su-percent" aria-hidden="true">{text}</span>
  </div>
 </div>;
 if(!subRows.length)return main;
 return <div className="su-row-block"><div className="su-row-hit">{main}</div>
  <div id={panel} className="su-row-panel" data-open={open||undefined}><div className="su-row-panel-clip"><div className="su-row-panel-rows">
   {subRows.map(sub=><UsageRow key={sub.key} row={sub} folded wide={wide}/>)}
  </div></div></div>
 </div>;
}
// Daily table cells: a harness day key as "Sep 30" / "9月30日" in the app's locale (home-model formatDayKey, UTC so the key's day is kept;
// any other text stays as data) and grouped token counts.
const dayCell=key=>/^\d{4}-\d{2}-\d{2}$/.test(key)?formatDayKey(key,getLocale()):key;
const TokenCell=({value})=>{const exact=t('{count} tokens',{count:formatTokenCount(value,getLocale())});return <td title={exact} aria-label={exact}>{compactTokens(value)}</td>;};
// A core's token breakdown (account/usage/read `deepseek` or the core-neutral `breakdown`, usage-cost-model.mjs) in
// the home stats tiles' language (source-home.css .sh-tile: alpha-2 surface, muted label, tabular value). Costs are
// estimates in the source's currency; a source without prices (cost.priced false) shows tokens only.
function CostTile({tile,cost}) {
 const money=formatMoney(tile.cost,cost.currency,getLocale());
 return <div className="su-tile" data-key={tile.key}>
  <span className="su-tile-label">{tile.label}</span>
  <span className="su-tile-value text-title-semibold" title={t('{count} tokens',{count:formatTokenCount(tile.tokens,getLocale())})}>{compactTokens(tile.tokens)}<span className="su-tile-unit"> {t('tokens')}</span></span>
  {cost.priced&&<span className="su-tile-cost">{tile.cost===null?money:`≈ ${money}`}{tile.partial&&<span title={t('Includes models without a published price')}>+</span>}</span>}
 </div>;
}
function CostBreakdown({cost,modelNames}) {
 const money=value=>cost.priced&&<span className="su-legend-cost">{formatMoney(value,cost.currency,getLocale())}</span>;
 // Split by cost only when the source prices each category (categoryBasis); else by tokens, with each share in place of a cost.
 const byCost=cost.priced&&cost.categoryBasis==='cost';
 const percent=share=>`${Math.round(share*100).toLocaleString(getLocale())}%`;
 const hasCategories=cost.categories.length>0,hasModels=cost.models.length>0;
 if(!hasCategories&&!hasModels)return null;
 return <div className="su-cost-panels" data-single={(hasCategories!==hasModels)||undefined}>
  {hasCategories&&<section className="su-panel" aria-label={byCost?t('Where the cost goes'):t('Where the tokens go')}>
   <div className="su-panel-heading"><h4 className="text-body-semibold">{byCost?t('Where the cost goes'):t('Where the tokens go')}</h4><span>{t('All time')}</span></div>
   <div className="su-stack" aria-hidden="true">{cost.categories.filter(entry=>entry.share>0).map(entry=><i key={entry.key} data-key={entry.key} style={{flexGrow:entry.share}}/>)}</div>
   <ul className="su-legend">{cost.categories.map(entry=><li key={entry.key} data-key={entry.key}>
    <span className="su-swatch" aria-hidden="true"/><span className="su-legend-name">{entry.label}</span>
    <span className="su-legend-tokens" title={t('{count} tokens',{count:formatTokenCount(entry.tokens,getLocale())})}>{compactTokens(entry.tokens)}</span>{byCost?money(entry.cost):<span className="su-legend-share">{percent(entry.share)}</span>}
   </li>)}</ul>
  </section>}
  {hasModels&&<section className="su-panel" aria-label={t('By model')}>
   <div className="su-panel-heading"><h4 className="text-body-semibold">{t('By model')}</h4><span>{t('All time')}</span></div>
   <ul className="su-models su-cost-models" data-priced={cost.priced||undefined}>{cost.models.map(entry=><li key={entry.key}>
    <span className="su-legend-name" title={entry.key}>{formatUsageModelName(entry.key,entry.name&&entry.name!==entry.key?entry.name:modelNames?.get(entry.key))}</span>
    <span className="su-bar" aria-hidden="true"><i style={{width:`${(entry.share*100).toFixed(1)}%`}}/></span>
    <span className="su-legend-tokens" title={t('{count} tokens',{count:formatTokenCount(entry.tokens,getLocale())})}>{compactTokens(entry.tokens)}</span>{money(entry.cost)}
   </li>)}</ul>
  </section>}
 </div>;
}
// The footnote: DeepSeek's own estimate wording (official or custom prices) with its Platform link for the `deepseek`
// source; a neutral estimate note for another priced source; the client-counted note for localStats fallback; else none.
function CostFootnote({cost,onOpenLink}) {
 if(cost.source==='deepseek')return <p className="su-footnote">{t(cost.customPrices?CUSTOM_COST_FOOTNOTE:COST_FOOTNOTE)}{' '}{cost.partial&&t('Models without a published price count tokens but no cost.')+' '}
  {onOpenLink&&cost.usageUrl&&<button type="button" className="su-link" onClick={()=>onOpenLink(cost.usageUrl)}>{t('DeepSeek Platform usage')}</button>}</p>;
 if(cost.source==='local'||cost.localBreakdown)return <p className="su-footnote">{t('Counted by OpenClaude Desktop from your sessions on this Mac. Your provider’s bill may differ.')}</p>;
 if(!cost.priced)return null;
 return <p className="su-footnote">{t('Costs are estimates from the prices the core records; your provider’s bill is authoritative.')}{cost.partial&&' '+t('Models without a published price count tokens but no cost.')}</p>;
}
// c71860c77-29nOu6oI W: 'Time range' (7d / 30d / 90d, B) over the core's per-day history, and on a priced source the
// 'Chart metric' Tokens / Cost (M), Cost disabled while no day in the range has an estimate. The metric sets what the
// per-day bars measure; both columns stay. onRange/onMetric absent: the 30-day table alone (as before).
export function CostUsage({cost,modelNames,onOpenLink,onRange,metric='tokens',onMetric}) {
 const used=cost.tiles[0].tokens>0,range=cost.range??30;
 const shown=cost.dailyPriced&&metric==='cost'?'cost':'tokens';
 const empty=range===30?(cost.source==='deepseek'?t('No DeepSeek usage in the last 30 days.'):t('No usage in the last 30 days.'))
  :(cost.source==='deepseek'?t('No DeepSeek usage in the last {days} days.',{days:range}):t('No usage in the last {days} days.',{days:range}));
 return <>
  <div className="su-tiles">{cost.tiles.map(tile=><CostTile key={tile.key} tile={tile} cost={cost}/>)}</div>
  {used&&<CostBreakdown cost={cost} modelNames={modelNames}/>}
  <section className="su-section su-days-section" aria-label={t('Daily token usage')} data-metric={shown}>
   <div className="su-panel-heading"><h3 className="text-heading-semibold">{range===30?t('Last 30 days'):t('Last {days} days',{days:range})}</h3><span>{cost.priced?t('Tokens · est. cost'):t('Tokens')}</span></div>
   {(onRange||(cost.priced&&onMetric))&&<div className="su-days-controls">
    {cost.priced&&onMetric&&<SourceSegments label={t('Chart metric')} value={shown} onChange={onMetric}
     options={[{value:'tokens',label:t('Tokens')},{value:'cost',label:t('Cost'),disabled:!cost.dailyPriced}]}/>}
    {onRange&&<SourceSegments className="su-range" label={t('Time range')} value={range} onChange={value=>onRange(Number(value))}
     options={USAGE_RANGE_DAYS.map(days=>({value:days,label:t('{days}d',{days})}))}/>}
   </div>}
   {cost.daily.length?<table className="su-days"><thead className="su-days-head"><tr><th scope="col">{t('Date')}</th><th scope="col">{t('Share')}</th><th scope="col">{t('Tokens')}</th>{cost.priced&&<th scope="col">{t('Estimated cost')}</th>}</tr></thead>
    <tbody>{cost.daily.map(day=><tr key={day.date}><td className="su-day-date">{day.label}</td><td className="su-day-bar" aria-hidden="true"><span className="su-bar"><i style={{width:`${((shown==='cost'?day.costShare??0:day.share)*100).toFixed(1)}%`}}/></span></td>
     <td className="su-day-tokens" title={t('{count} tokens',{count:formatTokenCount(day.tokens,getLocale())})}>{compactTokens(day.tokens)}</td>{cost.priced&&<td className="su-day-cost">{formatMoney(day.cost,cost.currency,getLocale())}</td>}</tr>)}</tbody></table>
    :<p className="su-empty">{empty}</p>}
  </section>
  <CostFootnote cost={cost} onOpenLink={onOpenLink}/>
 </>;
}
// A bare all-time spend a core reports without a breakdown (usageSpendPresentation), in the limits layout.
export function SpendSection({spend,engine}) {
 const value=`≈ ${formatMoney(spend.allTime,spend.currency,getLocale())}`;
 return <section className="su-section" aria-label={t('Estimated spend')}>
  <div className="su-section-heading"><h3 className="text-heading-semibold">{t('Estimated spend')}</h3><strong>{value}</strong></div>
  <p>{t('All time, from the prices {core} records. Your provider’s bill is authoritative.',{core:coreName(engine)})}</p>
 </section>;
}
// A limit-reached or credits notice (usage-model usageLimitNotice) as the plan group's first row, where claude.ai's
// Usage page puts its own ('Heads up. …' / limit hit: `flex flex-col items-start gap-md` with a text-heading-semibold
// line and size lg buttons), with Codex's remedies as buttons: use an earned reset, or (a workspace member) ask the
// owner for credits or a higher limit.
const NUDGE_RESULTS={credits:{sent:'Workspace owner notified.',cooldown_active:'Workspace owner was already notified recently.',error:'Couldn’t notify your workspace owner. Try again.'},
 usage_limit:{sent:'Limit increase requested.',cooldown_active:'A limit increase was already requested recently.',error:'Couldn’t request a limit increase. Try again.'}};
export function UsageNotice({notice,canReset,onReset,onNudge}) {
 // done: the owner has the request (sent, or already within Codex's cooldown), so the button is spent; an error can retry.
 const [nudge,setNudge]=useState({busy:false,message:'',done:false});
 const send=async()=>{setNudge({busy:true,message:'',done:false});let result='error';try{const value=await onNudge(notice.nudge);if(['sent','cooldown_active'].includes(value?.status))result=value.status;}catch{}setNudge({busy:false,message:t(NUDGE_RESULTS[notice.nudge][result]),done:result!=='error'});};
 return <div className="su-notice" role="status" data-tone={notice.tone} data-kind={notice.kind}>
  <div className="su-notice-copy"><h3 className="text-heading-semibold">{notice.title}</h3><p>{notice.body}</p>{nudge.message&&<p className="su-notice-result">{nudge.message}</p>}</div>
  {((notice.reset&&canReset)||(notice.nudge&&onNudge))&&<div className="su-notice-actions">
   {notice.reset&&canReset&&<SourceSettingsButton className="su-button-lg" onClick={onReset}>{t('Use a reset…')}</SourceSettingsButton>}
   {notice.nudge&&onNudge&&<SourceSettingsButton className="su-button-lg" busy={nudge.busy} disabled={nudge.done} onClick={()=>{if(!nudge.busy&&!nudge.done)void send();}}>{notice.nudge==='credits'?t('Notify owner'):t('Request increase')}</SourceSettingsButton>}
  </div>}
 </div>;
}
// Codex credits (CreditsSnapshot + SpendControlLimitSnapshot) as claude.ai's 'Usage credits' section: the title with
// its caption ('Current balance', text-footnote muted) and the balance at the end in the heading's type, then the
// monthly credit limit as a meter row whose value is the amount ('{used} of {limit} credits used', as the site's
// '$487.40 left of $500').
export function CreditsSection({entry}) {
 const {credit,spend}=entry,name=credit?.name??spend?.name??null;
 const now=useMinuteNow(),spendReset=spend?usageResetCountdown(spend.resetsAt,null,{now,locale:getLocale(),weekday:'long'}):null;
 const title=name?t('{name} usage credits',{name}):t('Usage credits');
 const caption=credit?.state==='unlimited'?t('Your plan includes unlimited credits.'):credit?.state==='none'?t('No credits are available for this account.'):credit?t('Current balance'):null;
 return <section className="su-block su-credits" aria-label={title}>
  <div className="su-block-heading"><div className="su-block-title"><h3 className="text-heading-semibold">{title}</h3>{caption&&<p>{caption}</p>}</div>{credit&&<strong data-state={credit.state}>{credit.balance}</strong>}</div>
  {spend&&<div className="su-group">{spend.percent===null
   ?<p className="su-credit-limit">{t('Monthly credit limit')}: {spend.detail}{spendReset?` · ${spendReset}`:''}</p>
   :<div className="su-limits su-credit-limit"><UsageRow row={{key:spend.key,label:t('Monthly credit limit'),used:spend.percent,minutes:null,resetsAt:spend.resetsAt,variant:spend.variant,description:null}} value={spend.detail} thin/></div>}</div>}
 </section>;
}
// Earned usage-limit resets (codex-rs tui chatwidget/usage.rs: Usage › Redeem usage limit reset → pick → 'Use this
// reset?' → account/rateLimitResetCredit/consume with one idempotency key per attempt, reused on Try again). The
// confirmation is inline (the Usage page is itself a dialog); Cancel takes focus first, as Codex selects 'No, go back'.
const newKey=()=>globalThis.crypto?.randomUUID?.()??`${Date.now().toString(16)}-${Math.random().toString(16).slice(2,10)}`;
// claude.ai Settings › Usage 'Limit resets' (live page 2026-11-27): the heading with '{count} available' at its end,
// then one settings row per kind of reset — 'Weekly reset · 2' (font-medium, a caret listing each expiry when there are
// several), its expiry in text-primary over the description in text-muted-as-secondary, and a 'Reset for free' button
// that uses that kind's soonest-expiring reset — closed by the text-caption note. openKey: the kind being confirmed.
export function ResetCreditsSection({summary,eligible,engine,openKey=null,onOpen,onClose,onConsume,onConsumed,refreshing}) {
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState(null),[expanded,setExpanded]=useState(()=>new Set());
 const attempt=useRef(null),cancelRef=useRef(null),startRefs=useRef(new Map()),headingId=useId(),lastOpen=useRef(null);
 const groups=summary.groups??[],group=groups.find(entry=>entry.key===openKey)??null,picked=group?(group.options.find(option=>option.claimable!==false)??group.options[0]??null):null;
 useEffect(()=>{if(openKey){setError('');attempt.current=null;cancelRef.current?.focus();}else if(lastOpen.current)startRefs.current.get(lastOpen.current)?.focus();lastOpen.current=openKey;},[openKey]);
 const toggle=key=>setExpanded(previous=>{const next=new Set(previous);if(next.has(key))next.delete(key);else next.add(key);return next;});
 const confirm=async()=>{
  if(busy||!picked)return;
  attempt.current??={key:newKey(),creditId:picked.creditId};setBusy(true);setError('');
  try{
   const value=await onConsume({idempotencyKey:attempt.current.key,...(attempt.current.creditId?{creditId:attempt.current.creditId}:{})});
   const outcome=value?.outcome,named=!!attempt.current.creditId;attempt.current=null;
   if(outcome==='reset'||outcome==='alreadyRedeemed'){setResult('reset');onClose();onConsumed();}
   else if(outcome==='nothingToReset'){setResult('nothing');onClose();onConsumed();}
   else if(outcome==='noCredit'){setResult(named?'gone':'none');onClose();onConsumed();}
   else throw Error('unexpected outcome');
  }catch(caught){
   const raw=caught instanceof Error?usageErrorText(caught.message).trim():'';
   if(/family plan manager/i.test(raw))setError(t('Only your Google One family plan manager can redeem banked resets.'));
   else if(/Sign in with Google/i.test(raw))setError(t('Sign in with Google to use a reset.'));
   else setError(t('Couldn’t reset usage. Try again.'));
  }
  finally{setBusy(false);}
 };
 const message=result==='reset'?(refreshing?t('Usage reset. Checking your remaining resets…'):tn(summary.available,'Usage reset. You have {count} usage limit reset left.','Usage reset. You have {count} usage limit resets left.'))
  :result==='nothing'?t('Your usage doesn’t need a reset right now.'):result==='gone'?t('That reset is no longer available. Your current resets are shown above.'):result==='none'?t('No usage limit resets are available.'):'';
 const count=value=>value.toLocaleString(getLocale());
 const signInHint=coreForEngine(engine).id==='antigravity'?t('Sign in with Google to use a reset.'):t('Sign in with ChatGPT to use a reset.');
 return <section className="su-block su-resets" aria-label={t('Limit resets')}>
  <div className="su-block-heading"><h3 className="text-heading-semibold">{t('Limit resets')}</h3><span>{t('{count} available',{count:count(summary.available)})}</span></div>
  <div className="su-group">
   {summary.available>0&&groups.length?groups.map(entry=>{
    const open=entry.key===openKey,more=entry.expiries.length>1,shown=more&&expanded.has(entry.key);
    const groupClaimable=entry.claimable!==false,canUse=eligible&&groupClaimable;
    return <div className="su-reset-row" key={entry.key} data-open={open||undefined} data-ineligible={!groupClaimable||undefined}>
     <div className="su-reset-main">
      <div className="su-reset-copy">
       <div className="su-reset-title"><span className="su-reset-name">{`${entry.title} · ${count(entry.count)}`}</span>
        {more&&<button type="button" className="su-reset-toggle" aria-expanded={shown} aria-label={shown?t('Hide expiry dates'):t('Show expiry dates')} onClick={()=>toggle(entry.key)}><CdsIcon name="CaretDown" size="sm"/></button>}</div>
       <div className="su-reset-detail"><span className="su-reset-expiry">{entry.expiry}</span>{entry.description&&<span className="su-reset-description">{entry.description}</span>}
        {!groupClaimable&&<span className="su-reset-ineligible">{resetIneligibleText(entry.ineligibleReason)}</span>}
        {shown&&<ul className="su-reset-dates">{entry.expiries.map((detail,index)=><li key={index}>{detail}</li>)}</ul>}</div>
      </div>
      {!open&&<SourceSettingsButton ref={node=>{if(node)startRefs.current.set(entry.key,node);else startRefs.current.delete(entry.key);}} disabled={!canUse} onClick={()=>{setResult(null);onOpen(entry.key);}}>{t('Reset for free')}</SourceSettingsButton>}
     </div>
     {open&&picked&&<div className="su-reset-confirm" role="group" aria-labelledby={headingId} onKeyDown={event=>{if(event.key==='Escape'&&!busy){event.preventDefault();event.stopPropagation();onClose();}}}>
      <h4 id={headingId} className="text-body-semibold">{t('Use this reset?')}</h4>
      <div className="su-reset-option" data-single=""><span className="su-reset-option-copy"><span className="su-reset-option-title">{picked.title}</span>{picked.detail&&<span className="su-reset-option-detail">{picked.detail}</span>}<span className="su-reset-option-detail">{picked.description}</span></span></div>
      <p className="su-reset-note">{t('This uses one earned reset and can’t be undone.')}</p>
      {error&&<p className="su-reset-error" role="alert">{error}</p>}
      <div className="su-reset-actions"><SourceSettingsButton ref={cancelRef} disabled={busy} onClick={onClose}>{t('Cancel')}</SourceSettingsButton><SourceSettingsButton variant="primary" busy={busy} onClick={()=>void confirm()}>{error?t('Try again'):t('Use reset')}</SourceSettingsButton></div>
     </div>}
    </div>;
   }):<p className="su-reset-empty">{t('No usage limit resets available.')}</p>}
   {summary.available>0&&groups.length>0&&<p className="su-reset-footnote">{t('Each button uses the reset that expires first.')}{!eligible&&<span className="su-reset-hint"> {signInHint}</span>}</p>}
  </div>
  {message&&<p className="su-reset-result" role="status">{message}</p>}
 </section>;
}
// Tokens OpenClaude Desktop counted on this Mac (usage-model localUsagePresentation), for a core that reports no usage of its
// own: by model, then per day, with the total. Its provider's bill may differ, and the note says so.
// modelNames: the core's model/list ids → displayName, so a row reads as the model menu does (the id stays in the tooltip).
export function LocalUsage({local,modelNames}) {
 return <section className="su-section" aria-label={t('Tokens counted on this Mac')} data-local-usage="">
  <h3 className="text-heading-semibold">{t('Tokens counted on this Mac')}</h3>
  <p className="su-note">{t('Counted by OpenClaude Desktop from your sessions on this Mac. Your provider’s bill may differ.')}</p>
  <ul className="su-models su-local-models">{local.models.map(entry=><li key={entry.model}>
   <span className="su-legend-name" title={entry.model}>{formatUsageModelName(entry.model,modelNames?.get(entry.model))}</span>
   <span className="su-meter" aria-hidden="true"><span className="su-indicator" style={{'--usage-percent':`${(entry.share*100).toFixed(1)}%`}}/></span>
   <span className="su-legend-tokens" title={t('{count} tokens',{count:formatTokenCount(entry.tokens,getLocale())})}>{compactTokens(entry.tokens)}</span>
  </li>)}</ul>
  {local.daily.length>0&&<table className="su-daily"><caption className="su-local-caption">{t(local.dailyLabel)}</caption><thead><tr><th scope="col">{t('Date')}</th><th scope="col">{t('Tokens')}</th></tr></thead>
   <tbody>{local.daily.map(bucket=><tr key={bucket.startDate}><td>{dayCell(bucket.startDate)}</td><TokenCell value={bucket.tokens}/></tr>)}</tbody>
   <tfoot><tr><th scope="row">{t('All time')}</th><TokenCell value={local.total}/></tr></tfoot></table>}
 </section>;
}
// Tokens reported by live Antigravity Cloud sessions during this app run (summarizeCloudSessionUsage).
export function CloudUsageSection({cloudUsage,modelNames}) {
 if(!cloudUsage||!(cloudUsage.totalTokens>0))return null;
 const sessionCount=Math.max(1,Number(cloudUsage.sessionCount)||1);
 const models=Array.isArray(cloudUsage.models)?cloudUsage.models:[];
 const locale=getLocale();
 return <section className="su-section" aria-label={t('Cloud sessions')} data-cloud-usage="">
  <div className="su-panel-heading">
   <h3 className="text-heading-semibold">{t('Cloud sessions')}</h3>
   <span>{tn(sessionCount,'{count} session','{count} sessions')}</span>
  </div>
  <p className="su-note">{t('Tokens reported by live Antigravity Cloud sessions during this app run.')}</p>
  {models.length>0&&<ul className="su-models su-local-models" data-cloud-usage-models="">{models.map(entry=>{
   const isDefaultCloudModel=entry.key==='antigravity-cloud'||entry.name==='Antigravity Cloud'||entry.name==='Antigravity 云端';
   const displayName=isDefaultCloudModel?t('Antigravity Cloud'):(entry.name&&entry.name!==entry.key?entry.name:modelNames?.get(entry.key));
   return <li key={entry.key}>
    <span className="su-legend-name" title={isDefaultCloudModel?t('Antigravity Cloud'):entry.key}>{formatUsageModelName(entry.key,displayName)}</span>
    <span className="su-meter" aria-hidden="true"><span className="su-indicator" style={{'--usage-percent':`${(entry.share*100).toFixed(1)}%`}}/></span>
    <span className="su-legend-tokens" title={t('{count} tokens',{count:formatTokenCount(entry.tokens,locale)})}>{compactTokens(entry.tokens)}</span>
   </li>;
  })}</ul>}
  <p className="su-note" data-cloud-usage-totals="">
   {`${t('Input')}: ${compactTokens(cloudUsage.inputTokens||0)} · ${t('Output')}: ${compactTokens(cloudUsage.outputTokens||0)} · ${t('Total tokens')}: ${compactTokens(cloudUsage.totalTokens)}`}
  </p>
 </section>;
}
// A core's daily token usage that failed to load. One state per section (Claude's usage page never shows raw backend
// text): nothing when a daily view is drawn anyway (the core's buckets, the cost view or the counted-on-this-Mac
// fallback), else a translated line naming the core, with its own reason in the tooltip.
export function TokenUsageNote({error,shown,engine}) {
 if(!error||shown)return null;
 return <p className="su-note" title={usageErrorText(error)}>{t('Couldn’t load daily usage from {core}.',{core:coreName(engine)})}</p>;
}
// The parent keys this component by account/connection; each request also has
// The core the usage copy describes: engine, plus perTokenBilling when this answer says so. main marks a per-token
// account's refused limits (or usage) with codeDesktop.perTokenBilling (account-operations perTokenRefusal); main.jsx
// copies it into boot.core too, but that lands a render later, so the page reads it from the answer itself.
export function usageCore(engine,data) {
 const marked=[data?.limits,data?.tokenUsage].some(part=>part?.codeDesktop?.perTokenBilling===true);
 if(!marked)return engine;
 const core=engine&&typeof engine==='object'?engine:{engine:typeof engine==='string'&&engine?engine:'codex'};
 return {...core,capabilities:{...(core.capabilities??{}),perTokenBilling:true}};
}
// an unmount fence. An inline callback changing identity must not refetch forever. engine: the running core (boot.core,
// whose reported capabilities win, or its id) for the empty-limits copy and the spend note.
// Model ids a core's model/list names (displayName, else the id), for the local usage rows.
export function usageModelNames(models) {
 const names=new Map();
 for(const entry of Array.isArray(models)?models:[]){
  const name=typeof entry?.displayName==='string'&&entry.displayName.trim()?entry.displayName.trim():null;
  if(!name)continue;
  for(const id of [entry.model,entry.id])if(typeof id==='string'&&id&&!names.has(id))names.set(id,name);
 }
 return names;
}
export function SourceUsage({readUsage,initialData=null,initialUpdatedAt=null,engine:runningCore,onOpenLink,consumeResetCredit,sendCreditsNudge,models,cloudUsage=null}) {
 const [data,setData]=useState(initialData),[busy,setBusy]=useState(true),[revision,setRevision]=useState(0),[failure,setFailure]=useState(''),[updatedAt,setUpdatedAt]=useState(initialUpdatedAt);
 const reader=useRef(readUsage);reader.current=readUsage;
 useEffect(()=>{
  let alive=true;setBusy(true);setFailure('');
  Promise.resolve().then(()=>{if(typeof reader.current!=='function')throw Error(t('Reconnect to load account usage limits.'));return reader.current({force:revision>0});})
   .then(value=>{if(alive){setData(value);setUpdatedAt(Date.now());}})
   .catch(error=>{if(alive)setFailure(error instanceof Error?error.message:String(error));})
   .finally(()=>{if(alive)setBusy(false);});
  return()=>{alive=false;};
 },[revision]);
 // The kind of reset being confirmed (ResetCreditsSection openKey); the notice's 'Use a reset…' opens the soonest kind.
 const [resetOpen,setResetOpen]=useState(null);
 const now=useMinuteNow();
 // W r / y: the time range (30 days first) and the chart metric, kept while the page is open.
 const [range,setRange]=useState(30),[metric,setMetric]=useState('tokens');
 const todayKey=localDayKey(new Date());
 const engine=usageCore(runningCore,data);
 const modelNames=usageModelNames(models);
 const {rows,credits,spending,resetCredits,notice,plan,daily,dailyLabel,lifetimeTokens}=usagePresentation(data,{todayKey,core:coreName(engine),locale:getLocale()});
 const cost=usageCostPresentation(data,{todayKey,locale:getLocale(),days:range}),spend=cost?null:usageSpendPresentation(data);
 // Unify every core on the same Antigravity/CostUsage layout (tiles, category/model breakdown, 7d/30d/90d daily bars)
 // when account/usage/read carries dailyUsageBuckets or client-counted localStats instead of deepseek/breakdown.
 const fallbackCost=!cost?usageFallbackBreakdownPresentation(data,{todayKey,locale:getLocale(),days:range}):null;
 const viewCost=cost??fallbackCost;
 // No buckets and no unified breakdown view: keep legacy local fallback for empty/non-date fixtures.
 const local=!viewCost&&!daily.length?localUsagePresentation(data?.localStats,{todayKey}):null;
 const effectiveCloudUsage=data?.cloudUsage??cloudUsage??null;
 const hasCloudUsage=!!(effectiveCloudUsage&&effectiveCloudUsage.totalTokens>0);
 // One credits group per bucket: its balance and its monthly credit limit together.
 const creditGroups=[];for(const credit of credits)creditGroups.push({key:credit.key,credit,spend:spending.find(entry=>entry.key===credit.key)??null});
 for(const entry of spending)if(!credits.some(credit=>credit.key===entry.key))creditGroups.push({key:entry.key,credit:null,spend:entry});
 // Codex offers a reset only to a ChatGPT sign-in (usage_menu_params reset_eligible = has_chatgpt_account).
 const resetEligible=data?.account?.account?.type==='chatgpt'&&typeof consumeResetCredit==='function';
 // claude.ai's line on the week ('Fresh week. 8% of your weekly limit used.') when no limit notice speaks first.
 const weekLine=!notice&&data?usageWeekLine(data.limits,{now,locale:getLocale()}):null;
 const firstClaimableReset=resetCredits?.groups?.find(entry=>entry.claimable!==false)??null;
 const lead=notice&&data?<UsageNotice notice={notice} canReset={resetEligible&&!!firstClaimableReset} onReset={()=>setResetOpen(firstClaimableReset?.key??null)} onNudge={typeof sendCreditsNudge==='function'?sendCreditsNudge:undefined}/>
  :weekLine?<div className="su-lead" data-state={weekLine.state}><h3 className="text-heading-semibold">{weekLine.text}</h3></div>:null;
 const limitRows=<div className="su-limits">{rows.filter(row=>!row.parent).map(row=><UsageRow key={row.key} row={row} subRows={rows.filter(sub=>sub.parent===row.key)} wide={rows.some(sub=>sub.parent)}/>)}{!viewCost&&!rows.length&&<p className="su-empty">{usageEmptyText(engine)}</p>}</div>;
 // claude.ai Settings › Usage order: the plan group (lead line, then the meters), Limit resets, then credits.
 return <section className="source-usage" aria-label={t('Your usage')} aria-busy={busy} data-cost={viewCost?true:undefined}>
  <div className="su-heading"><h3 className="text-heading-semibold">{t('Your usage')}</h3>{plan&&<span>{plan}</span>}</div>
  {busy&&!data?<><div className="su-loading" role="status"><span>{t('Loading usage limits')}</span>{[0,1,2].map(i=><div className="su-skeleton" aria-hidden="true" key={i}><i/><i/></div>)}</div>{hasCloudUsage&&<CloudUsageSection cloudUsage={effectiveCloudUsage} modelNames={modelNames}/>}</>:<>
   {(lead||!viewCost||rows.length>0)&&<section className="su-block su-plan" aria-label={t('Plan usage limits')}><div className="su-group">{lead}{(!viewCost||rows.length>0)&&limitRows}</div></section>}
   {viewCost&&<CostUsage cost={viewCost} modelNames={modelNames} onOpenLink={onOpenLink} onRange={setRange} metric={metric} onMetric={setMetric}/>}
   {spend&&<SpendSection spend={spend} engine={engine}/>}
   {resetCredits&&<ResetCreditsSection summary={resetCredits} eligible={resetEligible} engine={engine} openKey={resetOpen} onOpen={key=>setResetOpen(key)} onClose={()=>setResetOpen(null)}
    onConsume={consumeResetCredit} refreshing={busy} onConsumed={()=>{setBusy(true);setFailure('');setRevision(r=>r+1);}}/>}
   {creditGroups.map(entry=><CreditsSection key={entry.key} entry={entry}/>)}
   {/* The bridge's daily buckets, newest first over the last 30 days (catalog Rfvi9/BMNS), with the all-time total. */}
   {!viewCost&&daily.length>0&&<section className="su-section" aria-label={t('Daily token usage')}><h3 className="text-heading-semibold">{t(dailyLabel)}</h3><table className="su-daily"><thead><tr><th scope="col">{t('Date')}</th><th scope="col">{t('Tokens')}</th></tr></thead><tbody>{daily.map((bucket,index)=><tr key={`${bucket.startDate}:${index}`}><td>{dayCell(bucket.startDate)}</td><TokenCell value={bucket.tokens}/></tr>)}</tbody>
    {lifetimeTokens!==null&&<tfoot><tr><th scope="row">{t('All time')}</th><TokenCell value={lifetimeTokens}/></tr></tfoot>}</table></section>}
   {local&&<LocalUsage local={local} modelNames={modelNames}/>}
   {hasCloudUsage&&<CloudUsageSection cloudUsage={effectiveCloudUsage} modelNames={modelNames}/>}
  </>}
  {(failure||data?.error)&&<p className="su-error" role="alert">{usageErrorText(failure||data.error)}{failure&&data?' '+t('Showing the previous usage snapshot.'):''}</p>}
  <TokenUsageNote error={data?.tokenUsageError} shown={!!viewCost||daily.length>0||!!local||hasCloudUsage} engine={engine}/>
  {/* Muted 'Last updated: {when}' / 'Last updated: just now' (catalog IZL4XAsgrO / ncXJ+kb4mp) beside Refresh. */}
  <footer className="su-footer">{busy&&data?<span role="status">{t('Refreshing usage…')}</span>:updatedAt!==null&&<span className="su-updated">{t('Last updated:')} <SourceTimestamp dateMs={updatedAt}/></span>}<SourceSettingsButton disabled={busy} onClick={()=>{setBusy(true);setFailure('');setRevision(r=>r+1);}}>{t('Refresh usage')}</SourceSettingsButton></footer>
 </section>;
}
