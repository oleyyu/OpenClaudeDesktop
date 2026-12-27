// Cowork activity panel — Runs and Upcoming sections, 4.16336.0 source contract (claude-4.16336.0-migrate-20261104,
// account2 batch 6, region cowork-runs): the same semantic roots extract-cowork-runs.mjs cuts from 3.6556.2 into
// src/generated/cowork-runs, cut from the frozen 4.16336.0 snapshot into the isolated graph src/generated/cowork-runs-v4.
// The 3.6556.2 output is untouched (staged double output; no production switch: the host keeps reading
// src/generated/cowork-runs).
//
//   c21f11e6d-Cyj5xu_D  gT  CoworkRunsSection     (3.6556.2 Ew; chunk-internal: the Runs section of a session a
//                                                   scheduled task started, its task's sessions newest first, at most
//                                                   hT = 50; renders xT, the section with the "Run - {time}" rows, the
//                                                   "Unread completed run" dot and the task chip). New in 4.16336.0: the
//                                                   onListedChange prop (the panel learns whether the section lists runs)
//                                                   and the row origin badge (Ga / M_).
//                       WT  CoworkUpcomingSection (3.6556.2 eT; chunk-internal: the session's send_later triggers still in
//                                                   the future, "Upcoming"; flat layout rows through the panel's row
//                                                   classes). New in 4.16336.0: the panel layout context (flat / card).
//
// Machinery: the shared runSlicer engine (scripts/extract-working-line.mjs, not changed here):
//   - sourceContract scripts/official-4.16336.0.mjs (vendor-frame React aliases checked against their declarators);
//   - sharedGraph 'cds-core' (CdsIcon / CdsTooltip / CdsBadge / CdsSkeleton / clsx / useDirection are cds-core
//     publicNames; cds-core module state without a publicName stops generation, D46); the reviewed cds-core manifest
//     sha256 is pinned (CDS_CORE_MANIFEST_SHA256);
//   - linkedAreas (D1, account2/plan.json cowork-runs `linked`): cowork-progress-v4 (the panel section, layout / merged
//     contexts and row classes of cc5a62f6f), cowork-scheduled-v4 (c1dd841c3 the run origin badge, shared-140 the
//     "open entity" messages), routines-shared-v4 (shared-2 XH the unread rule and $T the relative time, shared-183 _J the
//     "now" ticker, shared-62 "/scheduled-task", the React Compiler helpers) — every binding one of them holds and exports
//     is imported from it, never cut again (cowork-progress-v4 exports the cc5a62f6f card-surface class string ie under
//     its local via linkExports, so this graph cuts nothing of cc5a62f6f and has no linkedCopies);
//   - host boundaries as localAdapters (file#local): the same official services the 3.6556.2 graph adapts (now in their
//     4.16336.0 chunks/locals) plus the intl / link / desktop-frame hooks routines-shared-v4, cowork-scheduled-v4 and
//     cowork-progress-v4 adapt for the same bindings. src/source-cowork-runs-v4-adapters.jsx only re-exports those
//     existing host adapters. Each original is pinned by features and by its raw declaration sha256 (ADAPTER_PINS).
// Roots are located on the official AST: each root is the only top-level declaration of its chunk whose raw text has
// the probe and whose prettier form carries every feature, under the reviewed local, with its raw declaration sha256
// pinned (ROOT_PINS). No pin is ever refreshed by a script.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import * as official from './official-4.16336.0.mjs';
import { runSlicer, readSource, featureText, assertFeatures } from './extract-working-line.mjs';
import { ports6 } from './official-6-ports.mjs';
import { portsLive, mergeRewrites } from './official-live-ports.mjs';

// ── claude-6.28899.6-1to1-20261130 lane cowork, item cowork-04 (FIDELITY POLICY 3; scripts/official-6-ports.mjs) ──
// cds-core stays 4.16336.0, so this area keeps its 4.16336.0 cut and provenance; the reviewed 6.28899.6 changes to the
// Runs section's card arm (6 ce5658dc8#um) and row (#cm) are reproduced as exact rewrites of the 4.16 minified text.
// 4.16 locals: xT a = onToggle, i = isExpanded, l = desktop frame (6 Ln(), `m`), f = clsx. The 6 toggle button (cc5a62f6f
// #ce, imported by ce5658dc8 as Yo), row ring (#oe, Lo) and row click (#se, jo) are inlined as elements / expressions.
// Not ported (no 4.16 counterpart to link): the toolbar roving focus of #sm (hook c94fdb0fe#o) and the h-9 skeleton rows
// (#dm inside shared-frame ko); both are recorded in the lane notes.
const RUNS_PANEL_4 = 'c21f11e6d-Cyj5xu_D.js', RUNS_6 = 'ce5658dc8-Bq4Y0bZt.js', COL_6 = 'cc5a62f6f-BAf5rUAx.js', ROVING_6 = 'c94fdb0fe-CPKBQ8AZ.js';
export const PORTS_6 = [
  { item: 'cowork-04', official: `${RUNS_6}#cm`, binding: `${RUNS_PANEL_4}#bT`,
    from: 'c=i?"bg-surface-0 text-primary":"text-secondary hover:bg-surface-0"',
    to: 'c=i?"current-nav-row bg-fill-ghost-selected text-primary forced-colors:relative":"text-secondary hover:bg-fill-ghost-hover"',
    evidence: ['"current-nav-row bg-fill-ghost-selected text-primary forced-colors:relative":"text-secondary hover:bg-fill-ghost-hover"'],
    why: 'the current run row takes the ghost-selected fill (current-nav-row); others hover with the ghost fill' },
  { item: 'cowork-04', official: `${RUNS_6}#cm`, binding: `${RUNS_PANEL_4}#bT`,
    from: '"flex items-center justify-between py-2 px-2 -mx-2 rounded-lg transition-colors text-sm df-link-card"',
    to: '"flex items-center justify-between py-2 px-2 -mx-2 rounded-lg text-sm df-link-card focus-visible:-outline-offset-2"',
    why: 'the row has no colour transition and an inset focus outline' },
  { item: 'cowork-04', official: `${RUNS_6}#cm`, binding: `${RUNS_PANEL_4}#bT`,
    from: '"size-2 rounded-full bg-fill-accent flex-shrink-0"', to: '"size-2 rounded-full bg-fill-accent forced-colors:bg-[color:CanvasText] flex-shrink-0"',
    why: 'the unread dot stays visible in forced colours' },
  { item: 'cowork-04', official: `${RUNS_6}#cm`, binding: `${RUNS_PANEL_4}#bT`,
    from: 'h(_t,{href:s,className:l,children:[d,m]})', to: 'h(_t,{href:s,"aria-current":i?"page":void 0,className:l,children:[d,m]})',
    evidence: ['c=a?"page":void 0', '{href:t,"aria-current":c,className:d,children:[m,h]}'], why: 'the current run row is aria-current=page' },
  { item: 'cowork-04', official: `${RUNS_6}#um`, binding: `${RUNS_PANEL_4}#xT`,
    from: 'M=J2($,49,j,y)?K2($,49,j,y,h("span",{className:"font-medium text-sm text-primary flex items-center gap-1 min-w-0",children:[y,j]})):$[51]',
    to: 'M=h("button",{type:"button","aria-expanded":i,"data-section-toggle":"","data-testid":"activity-section-toggle",className:"hide-focus-ring flex items-center gap-1 min-w-0 scroll-my-3 text-start outline-none font-medium text-sm text-primary",children:[y,j]})',
    evidence: ['Yo,{isExpanded:a,ringOnRow:!0,className:"font-medium text-sm text-primary",children:[C,ee]}'],
    why: 'the section title is the toggle button (Yo = cc5a62f6f#ce with ringOnRow, unmemoised here because it reads isExpanded)' },
  { item: 'cowork-04', official: `${COL_6}#ce`, binding: `${RUNS_PANEL_4}#xT`,
    from: '"hide-focus-ring flex items-center gap-1 min-w-0 scroll-my-3 text-start outline-none font-medium text-sm text-primary"',
    to: '"hide-focus-ring flex items-center gap-1 min-w-0 scroll-my-3 text-start outline-none font-medium text-sm text-primary"',
    evidence: ['i("button",{type:"button",id:t,"aria-expanded":n,"data-section-toggle":"","data-testid":"activity-section-toggle",className:l,children:s})', 'c=r?"outline-none":', 'a("hide-focus-ring flex items-center gap-1 min-w-0 scroll-my-3 text-start",c,o)'],
    why: 'citation of the inlined toggle button: element, attributes and class order (base, ringOnRow "outline-none", caller class)' },
  { item: 'cowork-04', official: `${RUNS_6}#um`, binding: `${RUNS_PANEL_4}#xT`,
    from: 'h("div",{role:"button",tabIndex:0,onClick:a,onKeyDown:A,"aria-expanded":i,className:"can-focus w-full flex items-center justify-between p-3 text-start select-none draggable-none",children:[M,P]})',
    to: 'h("div",{role:"presentation",onClick:ev=>{ev.currentTarget.contains(ev.target?.nodeType===1?ev.target:null)&&(ev.currentTarget.querySelector("[data-section-toggle]")?.focus({preventScroll:!0}),a())},className:f("w-full flex items-center justify-between p-3 cursor-interactive select-none draggable-none",f("has-[[data-section-toggle]:focus-visible]:outline-2 has-[[data-section-toggle]:focus-visible]:-outline-offset-2 forced-colors:outline-[color:Highlight]",l?"has-[[data-section-toggle]:focus-visible]:rounded-lg":"has-[[data-section-toggle]:focus-visible]:rounded-card")),children:[M,P]})',
    evidence: ['f("w-full flex items-center justify-between p-3 cursor-interactive select-none draggable-none",Lo(m))', 'i("div",{role:"presentation",onClick:I,className:L,children:[R,te]})', '(e)=>jo(e,o)'.replace('(e)', 'e')],
    why: 'the header row is role=presentation; a click focuses the toggle and toggles (jo = cc5a62f6f#se); the ring is drawn on the row (Lo = #oe)' },
  { item: 'cowork-04', official: `${COL_6}#oe`, binding: `${RUNS_PANEL_4}#xT`,
    from: 'f("has-[[data-section-toggle]:focus-visible]:outline-2', to: 'f("has-[[data-section-toggle]:focus-visible]:outline-2',
    evidence: ['a("has-[[data-section-toggle]:focus-visible]:outline-2 has-[[data-section-toggle]:focus-visible]:-outline-offset-2 forced-colors:outline-[color:Highlight]",e?"has-[[data-section-toggle]:focus-visible]:rounded-lg":"has-[[data-section-toggle]:focus-visible]:rounded-card")'],
    why: 'citation of the inlined row focus ring' },
  { item: 'cowork-04', official: `${COL_6}#se`, binding: `${RUNS_PANEL_4}#xT`,
    from: 'ev.currentTarget.contains(ev.target?.nodeType===1?ev.target:null)', to: 'ev.currentTarget.contains(ev.target?.nodeType===1?ev.target:null)',
    evidence: ['e.currentTarget.contains(l(e.target))&&(j(e.currentTarget)?.focus({preventScroll:!0}),t())'],
    why: 'citation of the inlined row click (l = shared-frame Ze, j = querySelector("[data-section-toggle]"))' },
  { item: 'cowork-r2-01', official: `${RUNS_6}#dm`, binding: `${RUNS_PANEL_4}#ST`,
    from: 'p("li",{className:"py-2",children:p(H,{height:"0.875rem",width:"55%"})},t)',
    to: 'p("li",{children:p("div",{className:"flex h-9 items-center",children:p(H,{height:"0.875rem",width:"55%"})})},t)',
    evidence: ['u("div",{className:"flex h-9 items-center",children:u(C,{height:"0.875rem",width:"55%"})},t)'],
    why: 'loading skeleton row uses h-9 flex container (6 ce5658dc8#dm)' },
  { item: 'cowork-r2-01', official: `${RUNS_6}#nm`, binding: `${RUNS_PANEL_4}#gT`,
    from: 'p(xT,{scheduledTaskId:t,taskDisplayName:s,runs:y,isExpanded:r,onToggle:i})',
    to: 'p(xT,{scheduledTaskId:t,taskDisplayName:s,runs:y,isExpanded:r,onToggle:i,heldPx:e.heldPx,listRef:e.listRef})',
    evidence: ['u(um,{scheduledTaskId:t,taskDisplayName:s,runs:ne,isExpanded:r,onToggle:i,heldPx:re,listRef:V})'],
    why: 'forward heldPx and listRef into the runs list component (6 ce5658dc8)' },
  { item: 'cowork-r2-01', official: `${RUNS_6}#um`, binding: `${RUNS_PANEL_4}#xT`,
    from: '{scheduledTaskId:t,taskDisplayName:n,runs:r,isExpanded:i,onToggle:a}=e,',
    to: '{scheduledTaskId:t,taskDisplayName:n,runs:r,isExpanded:i,onToggle:a,heldPx:hpx,listRef:lref}=e,',
    evidence: ['{scheduledTaskId:t,taskDisplayName:n,runs:r,isExpanded:a,onToggle:o,heldPx:s,listRef:c}=e'],
    why: 'destructure heldPx and listRef on runs list view (6 ce5658dc8#um)' },
  { item: 'cowork-r2-01', official: `${RUNS_6}#um`, binding: `${RUNS_PANEL_4}#xT`,
    from: 'let n=J2($,37,e,t)?K2($,37,e,t,h("ul",{role:"list",className:"-my-1 flex flex-col",children:[e,t]})):$[39];',
    to: 'let n=p(sm6,{count:r.length,className:"-my-1 flex flex-col",heldPx:hpx,listRef:lref,children:[e,t]});',
    evidence: ['i(sm,{count:e,className:"-my-1 flex flex-col",heldPx:s,listRef:c,children:[n,f]})'],
    why: 'flat arm wraps ul in multi-run roving toolbar with heldPx minHeight (6 ce5658dc8#sm)' },
  { item: 'cowork-r2-01', official: `${RUNS_6}#um`, binding: `${RUNS_PANEL_4}#xT`,
    from: 'let H=J2($,71,B,V)?K2($,71,B,V,p("div",{className:"overflow-hidden",children:p("div",{className:"px-3 pb-3 overflow-y-auto",style:z,children:h("ul",{role:"list",className:"flex flex-col gap-px",children:[B,V]})})})):$[73],',
    to: 'let H=p("div",{className:"overflow-hidden",children:p("div",{className:"px-3 pb-3 overflow-y-auto",style:z,children:p(sm6,{count:r.length,className:"flex flex-col gap-px",heldPx:hpx,listRef:lref,children:[B,V]})})}),',
    evidence: ['i(sm,{count:oe,className:"flex flex-col gap-px",heldPx:s,listRef:c,children:[se,ce]})'],
    why: 'card arm wraps ul in multi-run roving toolbar with heldPx minHeight (6 ce5658dc8#sm)' },
  { item: 'cowork-r2-01', official: `${RUNS_6}#sm`, binding: `${RUNS_PANEL_4}#ST`,
    from: 'function ST(e,t){return p("li",{children:p("div",{className:"flex h-9 items-center",children:p(H,{height:"0.875rem",width:"55%"})})},t)}',
    to: 'function ST(e,t){return p("li",{children:p("div",{className:"flex h-9 items-center",children:p(H,{height:"0.875rem",width:"55%"})})},t)}function sm6(e){let $=J9(4),{count:t,className:n,heldPx:r,listRef:i,children:a}=e,o=su(),st=J0($,0)?K0($,0,{node:null,active:null,current:void 0,mo:null,ro:null}):$[0],items=el=>Array.from(el.querySelectorAll("a[href], button:not([disabled])")),isCur=el=>el.matches(\'[aria-current]:not([aria-current="false"])\'),setAct=(ls,tg)=>{st.active=tg;for(let it of ls){let v=it===tg?0:-1;it.tabIndex!==v&&(it.tabIndex=v)}},sync=lv=>{let nd=st.node;if(nd===null)return;let ls=items(nd);if(ls.length===0&&nd.scrollHeight>nd.clientHeight+1?nd.tabIndex=0:nd.hasAttribute("tabindex")&&(lv||nd.ownerDocument.activeElement!==nd)&&nd.removeAttribute("tabindex"),ls.length===0){st.active=null;return}let cur=ls.find(isCur);cur!==void 0&&cur!==st.current&&!nd.contains(nd.ownerDocument.activeElement)&&(st.active=null),st.current=cur,setAct(ls,st.active!==null&&ls.includes(st.active)?st.active:cur??ls[0])},ref=J0($,1)?K0($,1,nd=>{if(st.mo?.disconnect(),st.mo=null,st.ro?.disconnect(),st.ro=null,st.node=nd,nd===null){st.active=null,st.current=void 0;return}sync();let wv=nd.ownerDocument?.defaultView;wv?.MutationObserver&&(st.mo=new wv.MutationObserver(()=>sync()),st.mo.observe(nd,{childList:!0,subtree:!0,attributeFilter:["aria-current"]})),wv?.ResizeObserver&&(st.ro=new wv.ResizeObserver(()=>sync()),st.ro.observe(nd))}):$[1];S(()=>()=>{st.mo?.disconnect(),st.ro?.disconnect()},[]);let onFocus=ev=>{let nd=st.node,tg=ev.target;if(nd===null||tg===st.active)return;let ls=items(nd);ls.includes(tg)&&setAct(ls,tg)},onBlur=ev=>{let nd=st.node,keep=ev.relatedTarget===null&&nd?.ownerDocument.activeElement===nd;ev.target===nd&&!keep&&sync(!0)},onKeyDown=ev=>{let nd=st.node;if(nd===null||ev.defaultPrevented||ev.altKey||ev.ctrlKey||ev.metaKey)return;let tg=ev.target?.nodeType===1?ev.target:ev.target?.parentElement??null;if(!tg||!nd.contains(tg))return;let ls=items(nd),ix=ls.indexOf(nd.ownerDocument.activeElement);if(ls.length===0||ix===-1)return;let nx;switch(ev.key){case"ArrowDown":nx=Math.min(ix+1,ls.length-1);break;case"ArrowUp":nx=Math.max(ix-1,0);break;case"Home":nx=0;break;case"End":nx=ls.length-1;break;default:return}nx===ix&&ev.key.startsWith("Arrow")||(ev.preventDefault(),setAct(ls,ls[nx]),ls[nx].focus())},f=t>1,ul=h("ul",{ref:i,role:"list",className:n,style:r!==void 0?{minHeight:r}:void 0,children:a});return p("div",{ref,role:f?"toolbar":void 0,"aria-orientation":f?"vertical":void 0,"aria-label":f?o.formatMessage({defaultMessage:"Runs",id:"pYmrK6Njpr"}):void 0,onKeyDown:f?onKeyDown:void 0,onFocus,onBlur,children:ul})}',
    evidence: ['u("div",{ref:s,role:p,"aria-orientation":m,"aria-label":h,onKeyDown:g,onFocus:l,onBlur:d,children:v})', 'u("ul",{ref:i,role:"list",className:n,style:_,children:a})'],
    why: 'multi-run toolbar wrapper (role=toolbar, aria-orientation=vertical, aria-label=Runs), heldPx minHeight on ul, and ArrowUp/ArrowDown/Home/End roving focus (6 ce5658dc8#sm + c94fdb0fe#o)' },
  { item: 'cowork-r2-01', official: `${ROVING_6}#o`, binding: `${RUNS_PANEL_4}#ST`,
    from: 'case"ArrowDown":nx=Math.min(ix+1,ls.length-1);break;case"ArrowUp":nx=Math.max(ix-1,0);break;case"Home":nx=0;break;case"End":nx=ls.length-1;break;',
    to: 'case"ArrowDown":nx=Math.min(ix+1,ls.length-1);break;case"ArrowUp":nx=Math.max(ix-1,0);break;case"Home":nx=0;break;case"End":nx=ls.length-1;break;',
    evidence: ['case"ArrowDown":s=Math.min(r+1,n.length-1);break', 'case"ArrowUp":s=Math.max(r-1,0);break', 'case"Home":s=0;break', 'case"End":s=n.length-1;break'],
    why: 'citation of roving toolbar hook key handling (6 c94fdb0fe-CPKBQ8AZ.js#o)' },
];

// ── web-live-482626c0a9 ports (chat-cowork-live-482626-20261219 cowork-home lane; scripts/official-live-ports.mjs) ───
const RUNS_LIVE = 'c78a6fb39-C2kdf7MW.js', UPCOMING_LIVE = 'c21f11e6d-RzrwxPHq.js';
export const PORTS_LIVE = [
  // cw-runs-01: live c78a6fb39#jl drops legacy non-flat card arm and always renders CoworkPanelSection (t_).
  { item: 'cw-runs-01', official: `${RUNS_LIVE}#jl`, binding: `${RUNS_PANEL_4}#xT`,
    from: 'if(d){',
    to: 'if(!0){',
    evidence: ['F(Mo,{title:d,titleAccessory:e,isExpanded:i,onToggle:a,maxContentHeight:"16rem",children:t})'],
    why: 'web-live-482626c0a9 c78a6fb39#jl drops legacy non-flat card arm and always renders CoworkPanelSection' },
  // cw-runs-02: task chip uses group/control, xs badge, overflow-x-clip text-ellipsis bdi.
  { item: 'cw-runs-02', official: `${RUNS_LIVE}#jl`, binding: `${RUNS_PANEL_4}#xT`,
    from: 'className:"group/task-chip df-link-card inline-flex min-w-0 rounded-chip outline-none focus-visible:shadow-focus",children:h(U,{variant:"neutral",size:"xxs",className:"min-w-0 shrink group-hover/task-chip:text-primary",children:[p("bdi",{className:"-my-[0.125em] truncate py-[0.125em] leading-3",children:n}),p(Y,{name:"ArrowOutSquare",size:"xs"})]})',
    to: 'className:"group/control df-link-card inline-flex min-w-0 rounded-chip outline-none focus-visible:shadow-focus",children:h(U,{variant:"neutral",size:"xs",className:"min-w-0 shrink group-hover/control:text-primary",children:[p("bdi",{className:"min-w-0 overflow-x-clip text-ellipsis",children:n}),p(Y,{name:"ArrowOutSquare",size:"xs"})]})',
    evidence: ['className:"group/control df-link-card inline-flex min-w-0 rounded-chip outline-none focus-visible:shadow-focus"', 'variant:"neutral",size:"xs",className:"min-w-0 shrink group-hover/control:text-primary"', 'G("bdi","min-w-0 overflow-x-clip text-ellipsis",n)'],
    why: 'web-live-482626c0a9 c78a6fb39#jl updates task chip to group/control, size xs, and overflow-x-clip text-ellipsis bdi' },
  // cw-runs-03: unified run row DOM matching c78a6fb39#Al + #_l (data-sidebar-row, reveal-root, current-nav-row, Counter dot).
  { item: 'cw-runs-03', official: `${RUNS_LIVE}#Al`, binding: `${RUNS_PANEL_4}#xT`,
    from: 'p("li",{children:h(_t,{href:`${Ei}/${e.sessionId}`,"aria-current":e.isCurrent?"page":void 0,className:f("-mx-2 flex items-center gap-2.5 rounded px-2 py-1.5 df-link-card",e.isCurrent?"bg-neutral-30":"hover:bg-fill-ghost-hover"),children:[p("span",{className:qg.glyph,children:p(Y,{name:"History",size:"sm"})}),h("span",{className:f("min-w-0 flex-1 truncate text-body first-letter:uppercase",e.isCurrent?"text-primary":"text-secondary"),children:[p("span",{"aria-hidden":"true",children:e.createdAt?Bc(new Date(e.createdAt),s,o,"past"):""}),p("span",{className:"sr-only",children:D(e.createdAt)}),p(M_,{origin:e.origin})]}),e.isCompletedUnread&&p("span",{"aria-label":o.formatMessage(yT.unreadCompletedRun),className:"size-2 shrink-0 rounded-full bg-fill-accent"})]})},e.sessionId)',
    to: 'p("li",{children:p("div",{"data-sidebar-row":"",className:f("reveal-root -mx-2 flex items-center rounded group/row",e.isCurrent?"current-nav-row bg-neutral-30 in-data-activity-panel-menu:bg-fill-ghost-hover forced-colors:relative":"hover:bg-fill-ghost-hover data-[pressed]:bg-fill-ghost-hover"),children:h(_t,{href:`${Ei}/${e.sessionId}`,"aria-current":e.isCurrent?"page":void 0,className:"flex min-w-0 flex-1 items-center gap-2.5 rounded px-2 py-1.5 text-start df-link-card",children:[p("span",{"aria-hidden":!0,className:qg.glyph,children:p(Y,{name:"History",size:"sm"})}),p("span",{className:f(qg.name,"group-hover/row:text-primary"),children:h("span",{className:f("block truncate first-letter:uppercase",e.isCurrent&&"text-primary"),children:[p("span",{"aria-hidden":"true",children:e.createdAt?Bc(new Date(e.createdAt),s,o,"past"):""}),p("span",{className:"sr-only",children:D(e.createdAt)}),p(M_,{origin:e.origin})]})}),e.isCompletedUnread&&p("span",{role:"img","aria-label":o.formatMessage(yT.unreadCompletedRun),className:"flex shrink-0",children:p("span",{"data-cds":"Counter","aria-hidden":"true",className:"inline-block size-2 shrink-0 rounded-full align-middle bg-fill-accent forced-colors:bg-[color:CanvasText]"})})]})})},e.sessionId)',
    evidence: ['"block truncate first-letter:uppercase"', 'role:"img","aria-label":e.formatMessage(Ol.unreadCompletedRun),className:"flex shrink-0"'],
    why: 'web-live-482626c0a9 c78a6fb39#Al + #_l renders unified sidebar-row run item with Counter unread dot' },
  { item: 'cw-runs-03', official: `${RUNS_LIVE}#_l`, binding: `${RUNS_PANEL_4}#xT`,
    from: '"reveal-root -mx-2 flex items-center rounded group/row"',
    to: '"reveal-root -mx-2 flex items-center rounded group/row"',
    evidence: ['"reveal-root -mx-2 flex items-center rounded"', '"current-nav-row bg-neutral-30 in-data-activity-panel-menu:bg-fill-ghost-hover forced-colors:relative"', '"hover:bg-fill-ghost-hover data-[pressed]:bg-fill-ghost-hover"', '"flex min-w-0 flex-1 items-center gap-2.5 rounded px-2 py-1.5 text-start"', '"group-hover/row:text-primary"', '"data-sidebar-row":""'],
    why: 'citation of live c78a6fb39#_l unified activity panel row structure' },
  // cw-runs-04: dynamic skeleton count from heldPx and run-placeholder alternating widths.
  { item: 'cw-runs-04', official: `${RUNS_LIVE}#jl`, binding: `${RUNS_PANEL_4}#xT`,
    from: 'r.length===0&&Array.from({length:2},CT)',
    to: 'r.length===0&&p("li",{children:p("div",{className:"flex flex-col",children:Array.from({length:hpx===void 0?2:Math.max(1,Math.floor((hpx+1)/32))},CT)})})',
    evidence: ['u=o===void 0?2:ys(1,Math.floor((o+1)/Sl.a))', 'r.length===0&&W("li",G(Rn,"flex flex-col",Array.from({length:u},Ml),t))'],
    why: 'web-live-482626c0a9 c78a6fb39#jl scales placeholder count from heldPx and wraps in li > div.flex.flex-col' },
  { item: 'cw-runs-04', official: `${RUNS_LIVE}#Ml`, binding: `${RUNS_PANEL_4}#CT`,
    from: 'h("li",{className:"flex items-center gap-2.5 py-1.5",children:[p("span",{className:qg.glyph,"aria-hidden":"true",children:p(H,{className:"size-4 rounded-full"})}),p("span",{className:"min-w-0 flex-1",children:p(H,{height:"0.875rem",width:t===0?"55%":"40%"})})]},t)',
    to: 'h("div",{"data-testid":"run-placeholder",className:"flex items-center gap-2.5 py-1.5",children:[p("div",{className:qg.glyph,children:p(H,{className:"size-4 rounded-full"})}),p("div",{className:"min-w-0 flex-1",children:p(H,{height:"0.875rem",width:t%2===0?"55%":"40%"})})]},t)',
    evidence: ['"data-testid":"run-placeholder",className:"flex items-center gap-2.5 py-1.5"', 'height:"0.875rem",width:t%2==0?"55%":"40%"'],
    why: 'web-live-482626c0a9 c78a6fb39#Ml adds data-testid="run-placeholder" and alternates 55%/40% widths' },
  // cw-runs-05: Upcoming unified to CoworkPanelSection + _l row, drop count badge & legacy card arm, add whenEmpty.
  { item: 'cw-runs-05', official: `${UPCOMING_LIVE}#tE`, binding: `${RUNS_PANEL_4}#WT`,
    from: '{triggers:t,isExpanded:n,onToggle:r,now:i}=e,',
    to: '{triggers:t,isExpanded:n,onToggle:r,now:i,whenEmpty:we=null}=e,',
    evidence: ['whenEmpty:a=null'],
    why: 'web-live-482626c0a9 c21f11e6d#tE accepts whenEmpty=null prop' },
  { item: 'cw-runs-05', official: `${UPCOMING_LIVE}#tE`, binding: `${RUNS_PANEL_4}#WT`,
    from: 'if(x!==Symbol.for("react.early_return_sentinel"))return x;',
    to: 'if(x!==Symbol.for("react.early_return_sentinel"))return x===null?we:x;',
    evidence: ['if(i.length===0){e=a;break bb0}'],
    why: 'web-live-482626c0a9 c21f11e6d#tE returns whenEmpty when no future triggers exist' },
  { item: 'cw-runs-05', official: `${UPCOMING_LIVE}#tE`, binding: `${RUNS_PANEL_4}#WT`,
    from: ',S=!o&&p("span",{className:"text-muted-as-secondary",children:i.length});J1($,22,S)?(_=h("span",{className:"inline-flex items-center gap-1.5",children:[c,S]}),K1($,22,S,_)):_=$[23]',
    to: ';_=c',
    evidence: ['d=V(J,"Upcoming","6/aEFZ")'],
    why: 'web-live-482626c0a9 c21f11e6d#tE removes legacy count badge next to Upcoming title' },
  { item: 'cw-runs-05', official: `${UPCOMING_LIVE}#tE`, binding: `${RUNS_PANEL_4}#WT`,
    from: 'let C=o&&"-my-1";J1($,24,C)?(m=f("flex flex-col",C),K1($,24,C,m)):m=$[25]',
    to: 'm="flex flex-col -my-1"',
    evidence: ['u="flex flex-col -my-1"'],
    why: 'web-live-482626c0a9 c21f11e6d#tE always uses flex flex-col -my-1 on Upcoming list' },
  { item: 'cw-runs-05', official: `${UPCOMING_LIVE}#tE`, binding: `${RUNS_PANEL_4}#WT`,
    from: 'e=>o?h("li",{className:"flex items-center gap-2.5 py-1.5",title:e.message,children:[p("div",{className:qg.glyph,children:p(Y,{name:"Clock",size:"sm"})}),p("span",{className:f(qg.name,s(UT(e.message))&&"[text-align:-webkit-match-parent] supports-[text-align:match-parent]:[text-align:match-parent]"),dir:s(UT(e.message)),children:UT(e.message)}),p("span",{className:qg.kind,children:Bc(e.fireAt,l,a,"future")})]},e.triggerId):h("li",{className:"flex items-center gap-2.5 py-1.5 px-1 -mx-1 rounded",children:[p("div",{className:"flex-shrink-0 w-7 h-7 flex items-center justify-center bg-alpha-1 rounded-md text-muted-as-secondary",children:p(Y,{name:"Clock",size:"sm"})}),h("div",{className:"flex-1 min-w-0 flex flex-col",children:[p("span",{className:"text-body text-secondary truncate first-letter:uppercase",children:Bc(e.fireAt,l,a,"future")}),p("span",{className:f("text-caption text-muted-as-secondary truncate",s(UT(e.message))&&"[text-align:-webkit-match-parent] supports-[text-align:match-parent]:[text-align:match-parent]"),title:e.message,dir:s(UT(e.message)),children:UT(e.message)})]})]},e.triggerId)',
    to: 'e=>p("li",{title:e.message,children:p("div",{"data-sidebar-row":"",className:"reveal-root -mx-2 flex items-center rounded",children:h("div",{className:"flex min-w-0 flex-1 items-center gap-2.5 rounded px-2 py-1.5 text-start cursor-default",children:[p("span",{"aria-hidden":!0,className:qg.glyph,children:p(Y,{name:"Clock",size:"sm"})}),p("span",{className:f(qg.name,s(UT(e.message))&&"[text-align:-webkit-match-parent] supports-[text-align:match-parent]:[text-align:match-parent]"),dir:s(UT(e.message)),children:UT(e.message)}),p("span",{className:qg.kind,children:Bc(e.fireAt,l,a,"future")})]})})},e.triggerId)',
    evidence: ['N("li",{title:e.message,children:N(av,{glyph:"Clock"'],
    why: 'web-live-482626c0a9 c21f11e6d#tE + c78a6fb39#_l renders unified data-sidebar-row Upcoming item' },
  { item: 'cw-runs-05', official: `${RUNS_LIVE}#_l`, binding: `${RUNS_PANEL_4}#WT`,
    from: '"flex min-w-0 flex-1 items-center gap-2.5 rounded px-2 py-1.5 text-start cursor-default"',
    to: '"flex min-w-0 flex-1 items-center gap-2.5 rounded px-2 py-1.5 text-start cursor-default"',
    evidence: ['"reveal-root -mx-2 flex items-center rounded"', '"flex min-w-0 flex-1 items-center gap-2.5 rounded px-2 py-1.5 text-start"', '"cursor-default"', '"data-sidebar-row":""'],
    why: 'citation of live c78a6fb39#_l non-interactive cursor-default Upcoming row' },
];

const root = path.resolve(import.meta.dirname, '..');
const generatedRoot = path.join(root, 'src/generated');
export const COWORK_RUNS_V4_OUTPUT = 'src/generated/cowork-runs-v4';
const ADAPTER_FILE = 'src/source-cowork-runs-v4-adapters.jsx';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// The cds-core graph this area was reviewed against (cds-core wave 6, same pin as cowork-progress-v4).
export const CDS_CORE_MANIFEST_SHA256 = '07bebd7b6e8a871a2404f11e616d3fcd51ab01ccc18bdbb5cd3fa755d1bd66e9';

export const PANEL = 'c21f11e6d-Cyj5xu_D.js';
export const TRIGGERS = 'cb1e253a0-Ct0IcfPp.js';

// ── Roots: file -> local -> { name, export (the chunk's own alias, null: chunk-internal), probe (raw), features } ──────
export const ROOTS = {
  [PANEL]: {
    gT: { name: 'CoworkRunsSection', export: null, probe: 'onListedChange:a}=e',
      features: ['onListedChange: a,', 'c = n === void 0 ? void 0 : ve(n) ? "remote" : "local",', '{ sessions: l, isLoading: u } = ts(t, c, o.enabled),',
        'let t = e.pendingToolPermissions?.length ?? 0,', 'n = !e.isRunning && t === 0 && e.lastActivityAt !== void 0;', 'origin: Ga(e),',
        'isCurrent: oi(e.sessionId) === f,', 'isCompletedUnread: n && nc(e, d),', '((v = m.slice(0, hT).map(e)), K3($, 11, f, d, m, v));'] },
    WT: { name: 'CoworkUpcomingSection', export: null, probe: 'id:"6/aEFZbs2i"',
      features: ['{ triggers: t, isExpanded: n, onToggle: r, now: i } = e,', '{ flat: o } = w(e_),', 'p(Q, { defaultMessage: "Upcoming", id: "6/aEFZbs2i" })',
        '? K1($, 19, l, (e) => e.fireAt.getTime() > l)', '(b = "12rem"),', 'children: Bc(e.fireAt, l, a, "future"),'] },
  },
};
// Reviewed pins: raw declaration sha256 (official bytes) of every root (`--locate` prints them; never refreshed by a script).
export const ROOT_PINS = {
  'c21f11e6d-Cyj5xu_D.js#gT': '4130ba3c940cc3a181c14baca7e28ef0aa6234a13fd10ffaa177400b5b0181d9',
  'c21f11e6d-Cyj5xu_D.js#WT': '5056743457e41f46e0efd90d400dd32bdfdc261036e74f77e6301cfc9b722bc1',
};

// ── Host boundaries: file#local -> { name (export of the adapter module), from, features } ─────────────────────────
// `from` names the existing host adapter the v4 adapter module re-exports (its semantics are documented there).
const V3 = 'src/source-cowork-runs-adapters.jsx', CP = 'src/source-cowork-progress-v3-adapters.jsx', RS = 'src/source-routines-shared-adapters.jsx';
export const HOST_ADAPTERS = {
  // 3.6556.2 shared-78 yE: whether scheduled tasks are on ({ loading, enabled, statusUnknown }); gT passes `enabled` to ts.
  'shared-123-1Hc1RTKl.js#By': { name: 'useCoworkScheduledTasksStatus', from: V3,
    features: ['{ yukonSilver: e, verdict: t, sessionHost: n } = Ry(),', 'Iy("coworkScheduledTasksEnabled", t);', '{ loading: !1, enabled: !0, statusUnknown: !1 }'] },
  // 3.6556.2 shared-4 l_: the scheduled task's display name.
  'shared-31-C9BqSSuD.js#Yp': { name: 'useScheduledTaskDisplayName', from: V3,
    features: ['{ scheduledTasks: t, didResolve: n } = Up(!!e),', 't.find((t) => t.id === e)?.displayName'] },
  // 3.6556.2 shared-4 R_: the sessions a scheduled task started ({ sessions, isLoading }; remote / local / neither).
  'shared-31-C9BqSSuD.js#Tm': { name: 'useScheduledTaskSessions', from: V3,
    features: ['s = a === "remote" && n === !0 && i,', '{ sessions: Xp, isLoading: !0 }', '{ sessions: Xp, isLoading: !1 }'] },
  // 3.6556.2 shared-2 OG: the zustand store of the session read state; gT reads it with the selector vT (e => e.readState).
  'shared-2-CsjIBQD8.js#wH': { name: 'useCoworkRunsReadState', from: V3, features: ['var wH = Ep()(() => ({ readState: null, viewingChats: CH, tracking: !1 }));'] },
  // 3.6556.2 shared-78 gK: whether the panel sits in the desktop frame (cowork-progress-v4 adapts the same binding).
  'shared-123-1Hc1RTKl.js#_L': { name: 'useDesktopFrame', from: CP, features: ['t = cL(),', 'i = J4($, 0, r, t, e, n) ? K4($, 0, r, t, e, n, (e) => !0) : $[4];', 'return gn(i);'] },
  // The router link of the run rows and the task chip (cowork-scheduled-v4 adapts the same binding).
  'shared-25-D-aF0gt9.js#Ky': { name: 'RouterLink', from: RS, features: ['href: t,', 'replace: a,', 'prefetch: r,'] },
  // Intl (routines-shared-v4 adapts the same bindings).
  'vendor-intl-BJgYK7RA.js#q': { name: 'useIntl', from: RS, features: ['return (Mt(e), e);'] },
  'vendor-intl-BJgYK7RA.js#Gt': { name: 'FormattedMessage', from: RS, features: ['var Gt = a(Wt, Ut);'] },
};
// Reviewed pins: raw declaration sha256 of every adapted original.
export const ADAPTER_PINS = {
  'shared-123-1Hc1RTKl.js#By': '4c89d9f4b89324048ca65aeae5cb23f0bbcc135e73fe215f5992b50da5e60131',
  'shared-31-C9BqSSuD.js#Yp': '30c88729979ea4279a0e1c724f05cb81b5f4c254bd39664f42dfda574c4604eb',
  'shared-31-C9BqSSuD.js#Tm': 'dc2c5196e227585b8d1f484fa3cee31069e7c9bd9cf5c539dc2fb14f9d0a8398',
  'shared-2-CsjIBQD8.js#wH': '5e501cfc80b27348e53b250409849de7b0401278881c707c388a438674a8630d',
  'shared-123-1Hc1RTKl.js#_L': '0783ed367cf5de2bfa80c4046f05108112d45505b9ebbd4d876a10e482a4fb2a',
  'shared-25-D-aF0gt9.js#Ky': '4884879fdd5f05cd45263c786ab487acc75ba4998798ae34e579b75402024130',
  'vendor-intl-BJgYK7RA.js#q': 'edf793bc7b87ae9a38cea39d25d752a5bcfef1d492e06a2219e120311feaaec0',
  'vendor-intl-BJgYK7RA.js#Gt': 'bde2ec1630e0a679fa4135cf75389568e77fa98fdcb08519af8104d5306ff5b5',
};
for (const key of Object.keys(HOST_ADAPTERS)) if (ADAPTER_PINS[key] === undefined) throw Error(`adapter ${key}: no reviewed pin`);

// No linkedCopies: the one cc5a62f6f binding the Runs card reads (ie, the card-surface class string) is linked from
// cowork-progress-v4 (its linkExports), so no other 4.16336.0 graph holds cc5a62f6f bindings.
const linkedCopies = {};

const LINKED_AREAS = ['cowork-progress-v4', 'cowork-scheduled-v4', 'routines-shared-v4'];
const target = file => `${/^(shared-\d+|shared-frame|vendor-[a-z]+|c[0-9a-f]+)-/.exec(file)[1]}.mjs`;
const modules = [
  ...Object.entries(ROOTS).map(([file, roots]) => ({
    source: file, target: target(file), internal: Object.values(roots).some(r => r.export === null),
    exports: Object.fromEntries(Object.entries(roots).map(([local, r]) => [local, r.name])),
    features: Object.fromEntries(Object.entries(roots).map(([local, r]) => [local, r.features])),
  })),
  // The originals the roots read, one module per chunk (listing a chunk the closure never enters, or entering one not
  // listed, stops generation): shared-0 qc / Kc (remote session id), shared-62 Fd (cse_ -> session_) and ql ("/cowork"),
  // shared-92 xW (a row's origin), shared-120 Ze (the dir="auto" chooser).
  ...['shared-0-CnnWnVrT.js', 'shared-120-DCdTP1_5.js', 'shared-62-DoCqVpIq.js', 'shared-92-BOgyxePb.js']
    .map(source => ({ source, target: target(source) })),
];

// Pinned on the minified bytes (each exactly once): how the activity panel mounts both sections, the messages the run
// rows carry, and where the Upcoming triggers come from.
const rawCallSites = [
  { source: PANEL, role: 'The activity panel mounts Runs only for a session a scheduled task started (de), with the listed-change callback',
    features: ['de&&p(gT,{scheduledTaskId:de,currentSessionId:fe??q,isExpanded:fr,onToggle:()=>pr(!fr),onListedChange:Na})'] },
  { source: PANEL, role: 'The activity panel always mounts Upcoming with the session triggers (no `now`: WT ticks through _J)',
    features: ['p(WT,{triggers:H,isExpanded:mr,onToggle:Ls})'] },
  { source: PANEL, role: 'The run rows: "Run - {time}", the "Unread completed run" dot, the "Runs" title',
    features: ['{defaultMessage:"Run - {time}",id:"28KG348KqB"}', 'unreadCompletedRun:{defaultMessage:"Unread completed run",id:"gN5ix3ELxz"}',
      '{defaultMessage:"Runs",id:"pYmrK6Njpr"}'] },
  { source: TRIGGERS, role: 'Upcoming triggers are the successful send_later tool results not deleted or fired since',
    features: ['if(pi(r.name,"delete_trigger")||pi(r.name,"fire_trigger"))', 'if(!pi(r.name,"send_later"))continue;'] },
];

const declarations = src => [...new Set([...src.top.values()].filter(entry => entry.kind !== 'import'))];
const rawText = (src, entry) => src.code.slice(entry.node.start, entry.node.end);
async function carries(src, entry, features) {
  try { assertFeatures('', await featureText(src, entry), features); return true; } catch { return false; }
}

// AST location of every root (unique declaration carrying its features, under the reviewed local, export alias as
// reviewed, raw declaration sha256 as pinned).
export async function locateRoots(cache = new Map()) {
  const found = [];
  for (const [file, roots] of Object.entries(ROOTS)) {
    const src = await readSource(file, cache, official.ionSource);
    for (const [local, spec] of Object.entries(roots)) {
      const hits = [];
      for (const entry of declarations(src)) if (rawText(src, entry).includes(spec.probe) && await carries(src, entry, spec.features)) hits.push(entry);
      if (hits.length !== 1) throw Error(`${file} ${local} (${spec.name}): ${hits.length} top-level declarations carry its features, expected 1`);
      const names = [...src.top].filter(([, entry]) => entry === hits[0]).map(([name]) => name);
      if (!names.includes(local)) throw Error(`${file}: the declaration carrying ${spec.name}'s features is ${names.join(', ')}, not ${local}`);
      const alias = [...src.exported].find(([, l]) => l === local)?.[0] ?? null;
      if (alias !== spec.export) throw Error(`${file}#${local}: export alias ${alias}, reviewed ${spec.export}`);
      const declarationSha256 = sha(rawText(src, hits[0]));
      const pin = ROOT_PINS[`${file}#${local}`];
      if (pin === undefined) throw Error(`${file}#${local}: no reviewed pin`);
      if (pin !== null && pin !== declarationSha256) throw Error(`${file}#${local}: declaration ${declarationSha256} differs from the reviewed pin ${pin}`);
      found.push({ file, local, name: spec.name, export: alias, declarationSha256, pinned: pin !== null });
    }
  }
  return found;
}

// Every adapted original: a declaration of its chunk carrying its features, its raw sha256 as pinned.
export async function pinAdapters(cache = new Map()) {
  const out = [];
  for (const [key, spec] of Object.entries(HOST_ADAPTERS)) {
    const [file, local] = key.split('#');
    const src = await readSource(file, cache, official.ionSource);
    const entry = src.top.get(local);
    if (!entry || entry.kind === 'import') throw Error(`adapter ${key} is not a declaration`);
    assertFeatures(`adapter ${key}`, await featureText(src, entry), spec.features);
    const declarationSha256 = sha(rawText(src, entry));
    const pin = ADAPTER_PINS[key];
    if (pin !== null && pin !== declarationSha256) throw Error(`adapter ${key}: declaration ${declarationSha256} differs from the reviewed pin ${pin}`);
    out.push({ original: key, name: spec.name, hostAdapter: spec.from, declarationSha256, pinned: pin !== null });
  }
  return out;
}

// The host adapter module re-exports exactly the adapted names, each from the host adapter that documents it.
async function assertAdapterModule() {
  const text = await fs.readFile(path.join(root, ADAPTER_FILE), 'utf8');
  const exported = new Map();
  for (const m of text.matchAll(/export \{([^}]*)\} from "\.\/([\w.-]+)";/g))
    for (const name of m[1].split(',').map(s => s.trim()).filter(Boolean)) exported.set(name, `src/${m[2]}`);
  const body = text.replace(/\/\/[^\n]*/g, '').replace(/export \{[^}]*\} from "[^"]+";/g, '').trim();
  if (body) throw Error(`${ADAPTER_FILE}: only re-exports are allowed, found: ${body.slice(0, 120)}`);
  const wanted = new Map(Object.values(HOST_ADAPTERS).map(a => [a.name, a.from]));
  for (const [name, from] of wanted) if (exported.get(name) !== from) throw Error(`${ADAPTER_FILE}: ${name} is not re-exported from ${from}`);
  for (const name of exported.keys()) if (!wanted.has(name)) throw Error(`${ADAPTER_FILE}: ${name} is not an adapter of this graph`);
  for (const [name, from] of wanted) {
    const host = await fs.readFile(path.join(root, from), 'utf8');
    if (!new RegExp(`export (?:const|function|async function) ${name}\\b|export \\{[^}]*\\b${name}\\b[^}]*\\}`).test(host)) throw Error(`${from} does not export ${name}`);
  }
}

async function cdsCorePin() {
  const now = sha(await fs.readFile(path.join(generatedRoot, 'cds-core/manifest.json')));
  if (now !== CDS_CORE_MANIFEST_SHA256)
    throw Error(`cds-core manifest is ${now}, not the reviewed ${CDS_CORE_MANIFEST_SHA256}: re-run, review the cowork-runs-v4 closure and update CDS_CORE_MANIFEST_SHA256`);
  return now;
}

export function coworkRunsV4Config() {
  return {
    name: 'cowork runs (4.16336.0)', generator: 'extract-cowork-runs-v4.mjs', output: path.join(root, COWORK_RUNS_V4_OUTPUT),
    adapterModule: '../../source-cowork-runs-v4-adapters.jsx', adapterFile: ADAPTER_FILE, adapters: {},
    localAdapters: Object.fromEntries(Object.entries(HOST_ADAPTERS).map(([key, a]) => [key, { name: a.name, features: a.features }])),
    modules, rawCallSites, linkedCopies, sharedGraph: 'cds-core', generatedRoot, sourceContract: official, linkedAreas: LINKED_AREAS,
    referenceVersion: official.referenceVersion, referenceSnapshot: official.referenceSnapshot, source: official.ionSource,
    vendor: { [official.vendorFrame]: official.reactAliases },
  };
}
// The probe (account2/cowork-runs/prestage/tools/probe.mjs) explores the same configuration.
export const probeConfig = coworkRunsV4Config;

export async function extractCoworkRunsV4({ check = false, dryRun = false } = {}) {
  const cdsCore = await cdsCorePin();
  const cache = new Map();
  const roots = await locateRoots(cache);
  const adapters = await pinAdapters(cache);
  for (const r of roots) if (!r.pinned) throw Error(`root ${r.file}#${r.local}: unpinned (review it with --locate)`);
  for (const a of adapters) if (!a.pinned) throw Error(`adapter ${a.original}: unpinned (review it with --locate)`);
  await assertAdapterModule();
  const linked = {};
  for (const area of LINKED_AREAS) linked[area] = sha(await fs.readFile(path.join(generatedRoot, area, 'manifest.json')));
  const cfg = {
    ...coworkRunsV4Config(),
    async artifacts(m) {
      return {
        'index.mjs': `// Semantic names for the cowork-runs roots (${official.referenceVersion}); generated by extract-cowork-runs-v4.mjs.\n`
          + Object.entries(ROOTS).map(([file, rs]) => `export { ${Object.keys(rs).map(l => `${rs[l].name}`).join(', ')} } from "./${target(file)}";`).join('\n') + '\n',
        'provenance.json': JSON.stringify({
          referenceVersion: official.referenceVersion, referenceSnapshot: official.referenceSnapshot, generator: 'scripts/extract-cowork-runs-v4.mjs',
          previous: { generator: 'scripts/extract-cowork-runs.mjs', output: 'src/generated/cowork-runs', referenceVersion: official.previousVersion },
          sharedGraph: { area: 'cds-core', manifestSha256: cdsCore }, linkedAreas: linked,
          roots, removedRoots: [], adapters, linkedCopies,
          imports: m.modules.flatMap(mod => mod.imports.filter(i => i.kind !== 'generated').map(i => ({ module: mod.target, local: i.local, kind: i.kind, from: i.from, name: i.name, via: i.via }))),
        }, null, 2) + '\n',
      };
    },
  };
  return runSlicer({ ...cfg, rewrites: mergeRewrites(await ports6(PORTS_6), await portsLive(PORTS_LIVE)) }, { check, dryRun });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--locate')) {
    for (const f of await locateRoots()) console.log('root', `${f.file}#${f.local}`, f.declarationSha256, f.pinned ? 'pinned' : 'UNPINNED');
    for (const a of await pinAdapters()) console.log('adapter', a.original, a.declarationSha256, a.pinned ? 'pinned' : 'UNPINNED');
  } else await extractCoworkRunsV4({ check: process.argv.includes('--check'), dryRun: process.argv.includes('--dry-run') });
}
