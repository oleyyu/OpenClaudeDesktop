// Shell lane (OpenClaude 0.3 → Claude Desktop 6.28899.6 1:1, 2026-12-01): official 6.28899.6 changes ported onto the 4.16336.0
// slices of the window frame / sidebar / titlebar, as runSlicer `rewrites` built by scripts/official-6-ports.mjs ports6():
// each `from` is an exact substring of the 4.16336.0 minified declaration (applied once, recorded in the area's manifest
// `rewrites`), and every `evidence` fragment must occur in the raw text of the cited 6.28899.6 declaration.
//
// Why ported instead of regenerated: cds-core stays 4.16336.0 (analysis/claude-6.28899.6-1to1-20261130/plan/
// foundation-handoff.json cdsCore.decision, F3 fallback), so a 6.28899.6 closure of these roots (index-BGZ9T-YP.js #vin,
// shared-22-DOmtXs8Z.js #ds, shared-18-D9aEQHpt.js #BA / #Cj …) cannot link to the published cds-core names. The areas stay
// sliced from 4.16336.0 (their provenance says so) and only the differences below are reproduced. Read statically from
// reference/snapshots/claude-6.28899.6-20261130 (never run).
import { ports6 } from './official-6-ports.mjs';

const S22 = 'shared-22-BACJUrcb.js', S18 = 'shared-18-Cfqwgjc5.js', S57 = 'shared-57-grpFrBWt.js';
const IDX = 'index-BGZ9T-YP.js', DS = 'shared-22-DOmtXs8Z.js#ds', BA = 'shared-18-D9aEQHpt.js#BA', CJ = 'shared-18-D9aEQHpt.js#Cj';
const FOCUS_416 = 'focus-visible:shadow-[inset_0_0_0_1px_var(--cds-fill-accent),0_0_6px_0_color-mix(in_srgb,var(--cds-fill-accent)_20%,transparent)]';
const FOCUS_6 = 'focus-visible:shadow-[inset_0_0_0_var(--cds-ring-focus-width,1px)_var(--cds-fill-accent),0_0_6px_0_color-mix(in_srgb,var(--cds-fill-accent)_20%,transparent)]';
// fix2 (shell-27/28/12) shared fragments, each checked against the cited 6.28899.6 declaration by ports6().
const WA = 'shared-18-D9aEQHpt.js#WA';
const RING_6 = `hide-focus-ring focus-visible:outline-hidden ${FOCUS_6}`;
const CTL_INSET = 'calc(var(--df-row-ctl-inset,calc((var(--df-row-h)-var(--df-row-ctl))/2))';
const TOUCH_PE = '"touch:group-data-[touch-menu]:pe-[calc(var(--df-row-px)+var(--df-row-ctl)+4px)]"';
const REST_PE = '"group-data-[action-at-rest]:pe-[calc(var(--df-row-px)+var(--df-row-ctl)+var(--spacing))]"';
const DECO_REST_6 = 'group-hover:opacity-0 group-has-[:focus-visible]:opacity-0 not-touch:group-has-[[data-cds=Button]_[data-cds=Spinner]]:opacity-0 not-touch:group-data-[menu-at-rest]:opacity-0';
const CONTROLS_416 = 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-has-[:focus-visible]:opacity-100 group-has-[:focus-visible]:pointer-events-auto touch:group-data-[touch-menu]:opacity-100 touch:group-data-[touch-menu]:pointer-events-auto group-data-[action-at-rest]:opacity-100 group-data-[action-at-rest]:[pointer-events:inherit]';
const CONTROLS_6 = 'opacity-0 pointer-events-none has-[[data-cds=Spinner]]:opacity-100 motion-safe:has-[[data-cds=Spinner]]:transition-opacity motion-safe:has-[[data-cds=Spinner]]:delay-150 motion-safe:has-[[data-cds=Spinner]]:duration-0 group-hover:opacity-100 group-hover:pointer-events-auto group-has-[:focus-visible]:opacity-100 group-has-[:focus-visible]:pointer-events-auto touch:group-data-[touch-menu]:opacity-100 touch:group-data-[touch-menu]:pointer-events-auto group-data-[action-at-rest]:opacity-100 group-data-[action-at-rest]:[pointer-events:inherit] not-touch:group-data-[menu-at-rest]:opacity-100 not-touch:group-data-[menu-at-rest]:[pointer-events:inherit]';
const VIEW_ALL_HEAD = 'flex h-[var(--df-row-h)] w-full shrink-0 items-center gap-[var(--df-row-gap)] rounded-[var(--df-radius-pill)] text-start text-[length:var(--df-row-font)]';
// 6 shared-18-D9aEQHpt.js#vj with its WeakMap #_j renamed rFNoRowSections.
const VJ_BODY = 'if(e===null)return;let t=[];for(let n=e.parentElement;n?.parentElement;n=n.parentElement){let e=n.parentElement;e.firstElementChild===n&&e.classList.contains("group/section")&&(rFNoRowSections.set(e,(rFNoRowSections.get(e)??0)+1),e.setAttribute("data-no-row-section",""),t.push(e))}return()=>{for(let e of t){let t=(rFNoRowSections.get(e)??1)-1;rFNoRowSections.set(e,t),t===0&&e.removeAttribute("data-no-row-section")}}';

/** frame-sidebar (scripts/extract-frame-sidebar-v4.mjs): DesktopSidebar KR → 6 index#vin, DesktopFrame vB → 6 shared-22#ds. */
export const frameSidebarPortList = Object.freeze([
  { item: 'shell-01', official: `${IDX}#vin`, binding: `${S22}#KR`,
    from: '"data-density":"comfortable","data-code-list":at,"data-titlebar-level":ot,"data-flat-look":"","data-hub-rail":st,',
    to: '"data-code-list":at,"data-titlebar-level":ot,',
    evidence: ['b("aside",{ref:i,className:Ne,"data-code-list":Pe,"data-titlebar-level":Fe,"aria-label":Ie,'],
    why: 'the aside drops data-density, data-flat-look and data-hub-rail' },
  { item: 'shell-01', official: `${IDX}#vin`, binding: `${S22}#KR`,
    from: 'c(k,{density:"comfortable",platform:We,className:"contents",',
    to: 'c(k,{platform:We,className:"contents",',
    evidence: ['b(lt,{platform:Oe,render:ke,className:"contents",'],
    why: 'the sidebar CdsRoot wrapper no longer passes density' },
  { item: 'shell-02', official: `${IDX}#vin`, binding: `${S22}#KR`,
    from: 'className:"df-titlebar draggable h-11 shrink-0 flex items-center px-2"',
    to: 'className:"df-titlebar draggable h-11 shrink-0 items-center px-2 flex"',
    evidence: ['P("df-titlebar draggable h-11 shrink-0 items-center px-2",a?"hidden":"flex")'],
    why: 'title row class; 4.16 renders this row only while expanded, where 6 resolves it to "… px-2 flex"' },
  { item: 'shell-02', official: `${IDX}#vin`, binding: `${S22}#KR`,
    from: '"flex items-center"),children:o(Nv,{})',
    to: '"flex items-center gap-1"),children:o(Nv,{})',
    evidence: ['"flex items-center gap-1"),children:[se,R&&k(s4,{})]'],
    why: 'the mode-switch cluster is "flex items-center gap-1" (its search child se is searchAtRowEnd only: off here)' },
  { item: 'shell-02', official: `${IDX}#vin`, binding: `${S22}#KR`,
    from: 'o(Ue,{href:"/new",onClick:',
    to: 'o(Ue,{href:"/new","data-sidebar-home-link":"",onClick:',
    evidence: ['href:"/new","data-sidebar-home-link":"",onClick:'],
    why: 'the wordmark home link carries data-sidebar-home-link' },
  { item: 'shell-02', official: `${IDX}#vin`, binding: `${S22}#KR`,
    from: 'className:"df-peek-mode-switch mb-2 flex shrink-0",',
    to: 'className:"df-peek-mode-switch mb-2 flex shrink-0 gap-1",',
    evidence: ['className:"df-peek-mode-switch mb-2 flex shrink-0 gap-1",'],
    why: 'the peek mode-switch row gains gap-1' },
  { item: 'shell-11', official: DS, binding: `${S22}#vB`,
    from: '"data-variant":"web","data-lights-follow":z,"data-sidebar-density":"comfortable",style:te',
    to: '"data-variant":"web",style:te',
    evidence: ['"data-variant":"web",style:oe'],
    why: 'the frame root drops data-lights-follow and data-sidebar-density; 6 data-wco-opaque (ue({platform:"linux"})) is absent on macOS and data-keep-idle-overlays / data-loose-scroll-tiles read __gb__3464745131 / __gb__2361392428, not in the 6 default table: off, absent' },
  { item: 'shell-11', official: DS, binding: `${S22}#vB`,
    from: '!v&&i&&!C&&o(uv,{})',
    to: 'o("div",{className:"contents",children:!v&&i&&!C&&o(uv,{})})',
    evidence: ['u("div",{className:"contents",children:me})'],
    why: 'the collapsed-edge slot is wrapped in div.contents' },
  { item: 'shell-11', official: DS, binding: `${S22}#vB`,
    from: 'className:"dframe-content",...G,children:[de,fe]',
    to: 'className:"dframe-content",...G,children:[de,fe,o("div",{className:"pointer-events-none absolute start-0 top-0 size-px","aria-hidden":!0})]',
    evidence: ['u("div",{className:"pointer-events-none absolute start-0 top-0 size-px","aria-hidden":!0})', 'className:"dframe-content",...ve,children:[we,Te,De]'],
    why: 'main.dframe-content ends with the pointer-events-none size-px sentinel' },
  // shell-04: account trigger (4.16 shared-19 QF → 6 shared-19-CxubpVir.js#zR). Ported: the fixed avatar size, the caret,
  // words and name classes. Not ported: 6 draws the trigger as NR, a cds ghost Button with the caret as its end icon; QF's
  // module has no cds Button in its closure (JF is a plain button), so that swap needs a regenerated cut (see notes.md).
  { item: 'shell-04', official: 'shared-19-CxubpVir.js#zR', binding: 'shared-19-UalAfDtn.js#QF',
    from: 's=H()==="comfortable"?"xs":"sm",', to: 's=(H(),"xs"),',
    evidence: ['T(EI,{size:"xs",placement:"trigger"})'],
    why: 'the trigger avatar is size "xs" (no density switch)' },
  { item: 'shell-04', official: 'shared-19-CxubpVir.js#zR', binding: 'shared-19-UalAfDtn.js#QF',
    from: 'className:"df-user-menu-trailing shrink-0 text-[color:var(--muted-as-secondary,var(--cds-text-muted))]"',
    to: 'className:"df-user-menu-caret shrink-0 text-[color:var(--muted-as-secondary,var(--cds-text-muted))]"',
    evidence: ['className:"df-user-menu-caret shrink-0 text-[color:var(--muted-as-secondary,var(--cds-text-muted))]"'],
    why: 'the CaretDown is df-user-menu-caret' },
  { item: 'shell-04', official: 'shared-19-CxubpVir.js#zR', binding: 'shared-19-UalAfDtn.js#QF',
    from: 'h("df-user-menu-trailing flex min-w-0 gap-1 overflow-hidden text-[length:var(--df-row-font)]",A)',
    to: 'h("df-user-menu-words flex min-w-0 gap-1 overflow-hidden text-start text-[length:var(--df-row-font)]",A)',
    evidence: ['className:"df-user-menu-words flex min-w-0 gap-1 overflow-hidden text-start text-[length:var(--df-row-font)] df-footer-suffix items-baseline"'],
    why: 'the name + suffix span is df-user-menu-words … text-start (A is "df-footer-suffix items-baseline" in the footer)' },
  { item: 'shell-04', official: 'shared-19-CxubpVir.js#zR', binding: 'shared-19-UalAfDtn.js#QF',
    from: 'h("df-footer-name whitespace-nowrap text-secondary",F)', to: 'h("df-footer-name whitespace-nowrap text-secondary [.dframe-sidebar_&]:text-primary",F)',
    evidence: ['className:"df-footer-name whitespace-nowrap text-secondary [.dframe-sidebar_&]:text-primary max-w-full shrink-0"'],
    why: 'the name is text-primary inside the sidebar (F is "max-w-full shrink-0" in the footer)' },
  // shell-29 (fix2): the sidebar width floor (4.16 shared-140 za → 6 index#fqt). 6 has no density table: search 58 / 30,
  // desktop nav 64, switcher 70, no title-row-sm trim and no account-row floor. 4.16 tr / Wn are the same helpers as 6
  // FVe / Iy (sidebar MIN + 32, clamp to {MIN:200, MAX:420}).
  { item: 'shell-29', official: `${IDX}#fqt`, binding: 'shared-140-DfG6VwpK.js#za',
    from: '{trafficLightSpacerPx:e,density:t,hasTitlebarSwitcher:n,hasTitlebarSearch:r=!0,hasWordmarkRowCollapse:i=!1,hasAccountRowControls:a=!1,hasDesktopNav:o=!1,hasChromeBarSwitcher:s=!1,titleRowSm:c=!1,iconShiftPx:l=0}){let u=(e>0?0:l)+16+e+(r?ja[t]:Fa[t])-(c?(r?2:1)*Pa:0)+(o?c?Na:Ma[t]:0)+(n?Ia:0),d=i?tr():0,f=a?Ra[t]+l:0;return Wn(Math.max(u,d,f,s?La:0))}',
    to: '{trafficLightSpacerPx:e,hasTitlebarSwitcher:t,hasTitlebarSearch:n=!0,hasWordmarkRowCollapse:r=!1,hasDesktopNav:i=!1,hasChromeBarSwitcher:a=!1,iconShiftPx:o=0}){let s=(e>0?0:o)+16+e+(n?58:30)+(i?64:0)+(t?70:0),c=r?tr():0;return Wn(Math.max(s,c,a?216:0))}',
    evidence: ['{trafficLightSpacerPx:e,hasTitlebarSwitcher:t,hasTitlebarSearch:n=!0,hasWordmarkRowCollapse:r=!1,hasDesktopNav:i=!1,hasChromeBarSwitcher:a=!1,iconShiftPx:o=0}){let s=(e>0?0:o)+16+e+(n?58:30)+(i?64:0)+(t?70:0),c=r?FVe():0;return Iy(Math.max(s,c,a?216:0))}'],
    why: 'the title-row floor without the density table (search 58, nav 64, switcher 70, chrome bar 216)' },
  { item: 'shell-29', official: `${IDX}#vin`, binding: `${S22}#KR`,
    from: 'np({trafficLightSpacerPx:we,density:"comfortable",hasTitlebarSwitcher:Te,hasTitlebarSearch:q,hasWordmarkRowCollapse:Ee,hasAccountRowControls:!1,hasDesktopNav:J,hasChromeBarSwitcher:G,titleRowSm:Se,iconShiftPx:2})',
    to: 'np({trafficLightSpacerPx:we,hasTitlebarSwitcher:Te,hasTitlebarSearch:q,hasWordmarkRowCollapse:Ee,hasDesktopNav:J,hasChromeBarSwitcher:G,iconShiftPx:2})',
    evidence: ['fqt({trafficLightSpacerPx:w?y:0,hasTitlebarSwitcher:R||z,hasTitlebarSearch:K||ce,hasWordmarkRowCollapse:L||O&&!d,hasDesktopNav:W,hasChromeBarSwitcher:B,iconShiftPx:2})'],
    why: 'the floor call passes no density, titleRowSm or hasAccountRowControls' },
  // shell-31 (fix2): vin structure pieces that reproduce on KR without 6-only closures.
  { item: 'shell-31', official: `${IDX}#vin`, binding: `${S22}#KR`,
    from: 'children:[ut,Ve,dt,ft,pt,Gt,Kt]})', to: 'children:[o("div",{hidden:!0}),ut,Ve,dt,ft,pt,Gt,Kt]})',
    evidence: ['Re=J0($,135)?K0($,135,k("div",{hidden:!0})):$[135]', 'children:[Re,ze,Se,we,Be,Ve,He,Ue,dt,ft]'],
    why: 'the aside starts with an empty <div hidden>' },
  { item: 'shell-31', official: `${IDX}#vin`, binding: `${S22}#KR`,
    from: 'children:[yt,bt,xt,wt,Tt,Et,Wt]})', to: 'children:[yt,bt,xt,wt,o("div",{className:"contents",children:[Tt,Et]}),Wt]})',
    evidence: ['et=J2($,169,Qe,$e)?K2($,169,Qe,$e,b("div",{className:"contents",children:[Qe,$e]})):$[171]', 'children:[Ye,Xe,Ze,et,tt,nt,ut]'],
    why: 'the peek wordmark and peek mode switch sit in one div.contents' },
  { item: 'shell-31', official: `${IDX}#vin`, binding: `${S22}#KR`,
    from: 'o("div",{"data-wordmark-size":ie,className:e,children:r})', to: 'o("div",{className:e,children:r})',
    evidence: ['be=J2($,77,e,r)?K2($,77,e,r,k("div",{className:e,children:r})):$[79]'],
    why: 'the titlebar brand column has no data-wordmark-size' },
  { item: 'shell-31', official: `${IDX}#vin`, binding: `${S22}#KR`,
    from: 'ref:R?W:ke?Ae:void 0,', to: 'ref:ke?Ae:void 0,',
    evidence: ['ref:fe?Q:void 0,'],
    why: 'titlebar uses _qt (4.16 hy -> Ae) measurement only, no longer ref W' },
  // shell-07 (r2 + r3-waveA): the collapsed "Show sidebar" trigger (4.16 shared-21 fO → 6 index-BGZ9T-YP.js#kGt/#DGt/#IWt).
  // Ported: no Escape keydown listener; size "sm"; direction-aware icon name string xd(); DGt attention state
  // ("newItems" | { tabStatus }) drives CdsPulse indicator and IWt dynamic aria-label ("{label}, new items available" /
  // "{label}, {tabStatus}"), while tooltip content stays the base label. Shortcut stays "cmd+b" (p_() remap default).
  { item: 'shell-07', official: `${IDX}#kGt`, binding: 'shared-21-CuohtEoj.js#fO',
    from: 'let S=J3($,9,o,r,a)?K3($,9,o,r,a,e=>{if(e.key!=="Escape"||e.defaultPrevented||!r||a)return;e.preventDefault();let t=gt(p.current);t&&Rd(t),zd("escape"),o(),p.current?.focus()}):$[12],C=Se(S);Ll("keydown",C);let w=',
    to: 'let _c=r?void 0:u===!0?"newItems":u||void 0,_al=_c===void 0||b?x:_c==="newItems"?n.formatMessage({defaultMessage:"{label}, new items available",id:"e0M/lRKLXb"},{label:y}):n.formatMessage({defaultMessage:"{label}, {tabStatus}",id:"ZFJOxl6r4b"},{label:y,tabStatus:_c.tabStatus}),w=',
    evidence: ['let y=v;Yg(d);let b=g?"sm":void 0,', 'v=c===void 0||n?_:IWt(r,e,c)'],
    why: 'drop Escape keydown listener and compute DGt/IWt attention aria-label for collapsed trigger' },
  { item: 'shell-07', official: `${IDX}#P2`, binding: 'shared-21-CuohtEoj.js#fO',
    from: 'D=J3($,14,u,r,b)?K3($,14,u,r,b,b||u&&!r?l(A,{animate:!1}):void 0):$[17]',
    to: 'D=J3($,14,_c,r,b)?K3($,14,_c,r,b,b||_c!==void 0?l(A,{animate:!1}):void 0):$[17]',
    evidence: ['defaultMessage:"{label}, new items available",id:"e0M/lRKLXb"', 'defaultMessage:"{label}, {tabStatus}",id:"ZFJOxl6r4b"'],
    why: 'indicator pulse renders whenever DGt attention value is defined while collapsed (aria-label messages from P2/IWt)' },
  { item: 'shell-07', official: `${IDX}#kGt`, binding: 'shared-21-CuohtEoj.js#fO',
    from: 'j=J5($,22,x,r,t,k,w,D,O)?K5($,22,x,r,t,k,w,D,O,l(F,{ref:p,iconOnly:!0,tooltip:!1,variant:"ghost",size:w,icon:T,indicator:D,"data-testid":"sidebar-compact-trigger",onPointerDown:pO,onClick:O,onKeyDown:Vu,onPointerEnter:t,"aria-expanded":r,"aria-controls":np,"aria-label":x,shortcut:"cmd+b",className:k})):$[29]',
    to: 'j=J5($,22,_al,r,t,k,w,D,O)?K5($,22,_al,r,t,k,w,D,O,l(F,{ref:p,iconOnly:!0,tooltip:!1,variant:"ghost",size:w,icon:T,indicator:D,"data-testid":"sidebar-compact-trigger",onPointerDown:pO,onClick:O,onKeyDown:Vu,onPointerEnter:t,"aria-expanded":r,"aria-controls":np,"aria-label":_al,shortcut:"cmd+b",className:k})):$[29]',
    evidence: ['"aria-label":y,shortcut:m,className:C'],
    why: 'button aria-label carries the IWt attention suffix while tooltip content keeps base label' },
  { item: 'shell-07', official: `${IDX}#kGt`, binding: 'shared-21-CuohtEoj.js#fO',
    from: 'w=m==="compact"?"lg":v?"sm":g?"xs":void 0', to: 'w="sm"',
    evidence: ['g=f||!o||h', 'b=g?"sm":void 0', 'f=Ll()'], why: 'the trigger size is "sm" (g holds in the desktop app: Ll = shared-25 jK)' },
  { item: 'shell-07', official: `${IDX}#kGt`, binding: 'shared-21-CuohtEoj.js#fO',
    from: 'T=J0($,13)?K0($,13,l(dO,{})):$[13]', to: 'T=Yn()',
    evidence: ['p=xd()', 'size:b,icon:p,indicator:x'], why: 'the icon is the direction-aware name string (xd = shared-1 jy), drawn by the Button' },
]);

// Shared 4.16 shared-18 row body ports (dP / hP / RP -> 6 shared-18-D9aEQHpt.js#BA / #WA / #oj), applied identically
// to frame-sidebar-nav (shell-13 / shell-27) and code-current-v4/sidebar-row-view.mjs (shell-16).
const SHARED18_ROW_PORTS_416 = Object.freeze([
  { item: 'shell-13', official: BA, binding: `${S18}#dP`,
    from: 'text-[length:var(--df-row-font)] text-secondary",{variants:{variant:{nav:"flex items-center gap-[var(--df-row-gap)] h-[var(--df-row-h)] px-[var(--df-row-px)] [&_.df-leading-slot]:text-secondary data-[selected=focused]',
    to: 'text-[length:var(--df-row-font)] text-primary",{variants:{variant:{nav:"flex items-center gap-[var(--df-row-gap)] h-[var(--df-row-h)] px-[var(--df-row-px)] [&_.df-leading-slot]:text-secondary [.km-list_&]:[&_.df-leading-slot]:text-primary data-[selected=focused]',
    why: 'row base text-secondary → text-primary; the nav variant adds [.km-list_&]:[&_.df-leading-slot]:text-primary' },
  // shell-27 / shell-16: the sidebar row body (4.16 shared-18 hP → 6 shared-18-D9aEQHpt.js#WA).
  { item: 'shell-27', official: WA, binding: `${S18}#hP`,
    from: '_e?re?g(x,{children:[s&&m("span",{className:"df-leading-slot text-secondary",children:s}),',
    to: '_e?re?g(x,{children:[s&&m("span",{className:"df-leading-slot text-secondary [.km-list_&]:text-primary",children:s}),',
    evidence: ['Ce?le?_(g,{children:[s&&T("span",{className:"df-leading-slot text-secondary [.km-list_&]:text-primary","data-hangs":ne||void 0,children:s}),'],
    why: 'the editing row leading slot gains [.km-list_&]:text-primary' },
  { item: 'shell-27', official: WA, binding: `${S18}#hP`,
    from: ':re?g(x,{children:[s&&m("span",{className:"df-leading-slot text-secondary",children:s}),m("span",{"data-row-label"',
    to: ':re?g(x,{children:[m("span",{"data-row-label"',
    evidence: [':le?_(g,{children:[T("span",{"data-row-label":s?"":"iconless",'],
    why: 'the row label is the first child; the leading slot moves after it (next rewrite)' },
  { item: 'shell-27', official: WA, binding: `${S18}#hP`,
    from: 'children:Me})}),z!==void 0&&m("span",{className:p("shrink-0 flex items-center gap-1.5',
    to: 'children:Me})}),s&&m("span",{className:"df-leading-slot order-first text-secondary [.km-list_&]:text-primary",children:s}),z!==void 0&&m("span",{className:p("shrink-0 flex items-center gap-1.5',
    evidence: ['children:ze})}),s&&T("span",{className:"df-leading-slot order-first text-secondary [.km-list_&]:text-primary","data-hangs":ne||void 0,children:s}),V!==void 0&&T("span",{className:k("shrink-0 flex items-center gap-1.5'],
    why: 'the leading slot follows the label in DOM order and is drawn first with order-first' },
  { item: 'shell-27', official: WA, binding: `${S18}#hP`,
    from: `oe?se?"me-[${CTL_INSET}-var(--df-row-pad-end,var(--df-row-px)))]":"me-[${CTL_INSET}+var(--df-row-ctl)+var(--df-deco-extra,0px)-var(--df-row-pad-end,var(--df-row-px)))]":"pe-[calc((var(--df-leading-slot)-var(--df-icon-size))/2)]"`,
    to: `oe?["me-[${CTL_INSET}+var(--df-row-ctl)+var(--df-deco-extra,0px)-var(--df-row-pad-end,var(--df-row-px)))]","pe-[var(--df-shown-before-menu,0px)]"]:"pe-[calc((var(--df-leading-slot)-var(--df-icon-size))/2)]"`,
    evidence: [`de?["me-[${CTL_INSET}+var(--df-row-ctl)+var(--df-deco-extra,0px)-var(--df-row-pad-end,var(--df-row-px)))]","pe-[var(--df-shown-before-menu,0px)]"]:"pe-[calc((var(--df-leading-slot)-var(--df-icon-size))/2)]"`],
    why: 'the tail beside the controls always clears the control column and adds pe-[var(--df-shown-before-menu,0px)] (6 drops the shorter "solid tail" margin)' },
  { item: 'shell-27', official: WA, binding: `${S18}#hP`, from: 'ce=!oe||se,', to: 'ce=!oe,', evidence: ['fe=!de,'],
    why: 'the name suffix keeps df-name-suffix only when the tail is not beside the controls' },
  { item: 'shell-27', official: WA, binding: `${S18}#hP`,
    from: 'i!==void 0&&l!==void 0?i(je,se):je', to: 'i!==void 0&&l!==void 0?i(je):je', evidence: ['i!==void 0&&l!==void 0?i(Re):Re'],
    why: 'coveredCell receives the menu only (the 4.16 host callback, code-current-v4 cN, reads one argument)' },
  { item: 'shell-27', official: WA, binding: `${S18}#hP`,
    from: 'Y,cP,"hit-row-main",aP,"group",n)', to: `Y,cP,"hit-row-main","${RING_6}","group",n)`,
    evidence: [`ce,RA,"hit-row-main","${RING_6}","group",n)`],
    why: 'a row without controls: the focus shadow uses --cds-ring-focus-width (4.16 aP was inset 1px)' },
  { item: 'shell-27', official: WA, binding: `${S18}#hP`,
    from: `Y,aP,"hit-row-main rounded-[var(--df-radius-pill)] data-[selected=focused]:text-primary",${TOUCH_PE},${REST_PE})`,
    to: `Y,"${RING_6}","hit-row-main rounded-[var(--df-radius-pill)]",${TOUCH_PE},${REST_PE},"data-[beside-menu]:pe-[calc(var(--df-row-px)+var(--df-row-ctl)+var(--spacing))]")`,
    evidence: [`ce,"${RING_6}","hit-row-main rounded-[var(--df-radius-pill)]",${TOUCH_PE},${REST_PE},"data-[beside-menu]:pe-[calc(var(--df-row-px)+var(--df-row-ctl)+var(--spacing))]")`],
    why: 'a row with controls: ring-focus-width shadow, no data-[selected=focused]:text-primary on the main button, data-[beside-menu] pe rule' },
  { item: 'shell-27', official: WA, binding: `${S18}#hP`,
    from: 'nt=J4($,147,u,C,Ue,le)?K4($,147,u,C,Ue,le,C!==void 0&&(le?m(RP,{menuOpen:u,topClass:Ue,children:C}):m("span",{"data-size":"xs","data-row-decoration":"","aria-hidden":u||void 0,className:p(IP,Ue,"w-[var(--df-row-ctl)]",LP,u?"opacity-0":"group-hover:opacity-0 group-has-[:focus-visible]:opacity-0"),children:C}))):$[151]',
    to: `nt=C!==void 0&&(le?m(RP,{menuOpen:u,topClass:Ue,children:C}):m("span",{"data-size":"xs","data-row-decoration":"","aria-hidden":u&&!(B===null&&l===void 0)||void 0,className:p(IP,Ue,"w-[var(--df-row-ctl)]",!(B===null&&l===void 0)&&p(LP,u?"opacity-0":"${DECO_REST_6}")),children:C}))`,
    evidence: ['_e=te===null&&l===void 0', '"data-beside-menu":me||void 0,"aria-hidden":u&&!me&&!_e||void 0,className:k(aj,Xe,"w-[var(--df-row-ctl)]",!_e&&oj(me,u)),children:x}'],
    why: 'the decoration: aria-hidden and the hide-on-hover classes are skipped when trailingAction is null without a menu; oj adds the Spinner / menu-at-rest hide (strings in 6 shared-18#oj)' },
  { item: 'shell-27', official: WA, binding: `${S18}#hP`,
    from: `rt=u?"opacity-100":"${CONTROLS_416}"`, to: `rt=u?"opacity-100":"${CONTROLS_6}"`, evidence: [`ft=u?"opacity-100":"${CONTROLS_6}"`],
    why: 'the controls stay shown while a Spinner runs and, off touch, on a selected row with a menu (data-menu-at-rest)' },
  { item: 'shell-27', official: WA, binding: `${S18}#hP`,
    from: 'g("div",{className:it,children:[B,at]})', to: 'g("div",{"data-row-controls":"",className:it,children:[B,at]})',
    evidence: ['_("div",{"data-row-controls":"",className:pt,children:[te,mt]})'], why: 'the controls box carries data-row-controls' },
  { item: 'shell-27', official: WA, binding: `${S18}#hP`,
    from: '"data-action-at-rest":Xe,children:[tt,nt,ot]})',
    to: '"data-action-at-rest":Xe,"data-menu-at-rest":de!==void 0&&!H&&l!=null&&B===void 0||void 0,children:[tt,nt,ot]})',
    evidence: ['be=he!==void 0&&!U&&l!=null&&te===void 0', '"data-action-at-rest":rt,"data-menu-at-rest":it,children:[ut,dt,ht]'],
    why: 'a selected (not multi-selected) row with a menu and no trailing action is data-menu-at-rest' },
  { item: 'shell-27', official: 'shared-18-D9aEQHpt.js#oj', binding: `${S18}#RP`,
    from: 'c=t?"opacity-0":"group-hover:opacity-0 group-has-[:focus-visible]:opacity-0"', to: `c=t?"opacity-0":"${DECO_REST_6}"`,
    evidence: [`t?"opacity-0":"${DECO_REST_6}"`],
    why: 'the wide decoration (6 sj → oj(besideMenu false)) also hides while a Spinner runs or the menu is at rest' },
]);

/** frame-sidebar-nav (scripts/extract-frame-sidebar-nav.mjs): row base dP → 6 shared-18#BA, nav row Ek → 6 index#r$t,
 *  group label rF → 6 shared-18#Cj (+ DisclosureCaret shared-frame#hO). */
export const frameSidebarNavPortList = Object.freeze([
  ...SHARED18_ROW_PORTS_416,
  { item: 'shell-13', official: `${IDX}#r$t`, binding: `${S57}#Ek`,
    from: 'text-[length:var(--df-row-font)] text-secondary group-data-[selected=focused]:text-primary ${Ca}`',
    to: `text-[length:var(--df-row-font)] text-primary hide-focus-ring focus-visible:outline-hidden ${FOCUS_6}\``,
    evidence: [`text-[length:var(--df-row-font)] text-primary hide-focus-ring focus-visible:outline-hidden ${FOCUS_6}"`],
    why: 'the New / destination nav row main link is text-primary with the --cds-ring-focus-width focus shadow' },
  { item: 'shell-12', official: CJ, binding: `${S18}#rF`,
    from: 'pe-[calc((var(--df-row-h)-24px)/2)] pb-1 text-[length:var(--df-group-font)] leading-4 font-normal font-header text-muted",qP)',
    to: 'pe-[calc((var(--df-row-h)-1.5rem*var(--cds-rem-scale,1))/2)] pb-1 text-[length:var(--df-group-font)] leading-4 font-normal font-header text-muted [:where(.dframe-sidebar)_&]:text-primary",qP)',
    evidence: ['pe-[calc((var(--df-row-h)-1.5rem*var(--cds-rem-scale,1))/2)] pb-1 text-[length:var(--df-group-font)] leading-4 font-normal font-header text-muted [:where(.dframe-sidebar)_&]:text-primary","min-h-[calc(var(--df-own-pt,var(--df-group-pt))+var(--df-row-h)-4px)]")'],
    why: 'label row pe in rem-scale and [:where(.dframe-sidebar)_&]:text-primary (4.16 qP is the same min-h class 6 inlines)' },
  { item: 'shell-12', official: CJ, binding: `${S18}#rF`,
    from: `className:p("hide-focus-ring focus-visible:outline-hidden ${FOCUS_416}",rP,"group/label -my-1 -ms-1 flex min-w-0 flex-1 items-center rounded-[var(--df-radius-pill)] py-1 ps-1 text-start hover:text-secondary","gap-1.25")`,
    to: `className:p("hide-focus-ring focus-visible:outline-hidden ${FOCUS_6}",rP,"group/label -my-1 -ms-1 flex min-w-0 flex-1 items-center rounded-[var(--df-radius-pill)] py-1 ps-1 text-start hover:text-primary","gap-1.25")`,
    evidence: [`"hide-focus-ring focus-visible:outline-hidden ${FOCUS_6}",PA,"group/label -my-1 -ms-1 flex min-w-0 flex-1 items-center rounded-[var(--df-radius-pill)] py-1 ps-1 text-start hover:text-primary","gap-1.25"`],
    why: 'the toggle focus shadow uses --cds-ring-focus-width; hover text-secondary → text-primary (4.16 rP = 6 PA, "hit-row [--cds-hit-gap-y:7px] hit-row-main")' },
  { item: 'shell-12', official: CJ, binding: `${S18}#rF`,
    from: 'm("span",{"data-group-mark":"",className:"flex shrink-0',
    to: 'm("span",{className:"flex shrink-0',
    evidence: ['T("span",{className:"flex shrink-0 text-[color:var(--muted-as-secondary,var(--cds-text-muted))]",children:a})'],
    why: 'the name mark span no longer carries data-group-mark' },
  // DisclosureCaret (6 shared-frame-DeSSgTpM.js#hO) with Cj's {open:!t, besideText:!0, customSize:14}: 14 ≤ xo.sm.px (16) →
  // size "md", width/height 14 / xo.md.px (20) = 0.7em, name "CaretDownSmall", data-open while open, "-rotate-90
  // page-rtl:rotate-90" while collapsed, translate 0 0.5px (besideText), contain layout paint, pointer-events none. Drawn
  // with the 4.16 cds Icon (X), which reads the 6.28899.6 icon table (src/generated/icons.json, Foundation step).
  { item: 'shell-12', official: CJ, binding: `${S18}#rF`,
    from: 'm(X,{customSize:14,name:"CaretRightFilled","data-group-caret":"stays",style:w,rotate:t?0:90,className:p("shrink-0 transition-transform duration-fast motion-reduce:transition-none group-data-[hover-within]/section:opacity-100 group-focus-visible/label:opacity-100","opacity-100")})',
    to: 'm(X,{"data-open":t?void 0:"","data-group-caret":"stays",name:"CaretDownSmall",size:"md",className:p("transition-transform duration-fast motion-reduce:transition-none",t&&"-rotate-90 page-rtl:rotate-90",p("group-data-[hover-within]/section:opacity-100 group-focus-visible/label:opacity-100","opacity-100")),style:{width:"0.7em",height:"0.7em",contain:"layout paint",pointerEvents:"none",translate:"0 0.5px"}})',
    evidence: ['T(ge,{open:!t,besideText:!0,customSize:14,"data-group-caret":"stays",className:k("group-data-[hover-within]/section:opacity-100 group-focus-visible/label:opacity-100","opacity-100")})'],
    why: 'CaretRightFilled → cds DisclosureCaret (shared-frame-DeSSgTpM.js#hO: CaretDownSmall, md, 0.7em, -rotate-90 page-rtl:rotate-90 when collapsed, translate 0 0.5px)' },
  // shell-15: nav body (4.16 shared-57 Ok → 6 index#Crn): the 12px end spacer is gone (6 Crn ends `children:[be,xe,Se,Ce,
  // we,Te,Ee,De]` with De = M3t part "lists", no "h-3 shrink-0" data-nav-end-spacer div).
  { item: 'shell-15', official: `${IDX}#Crn`, binding: `${S57}#Ok`,
    from: 'ut=J0($,130)?K0($,130,i("div",{className:"h-3 shrink-0","data-nav-end-spacer":!0,"aria-hidden":!0})):$[130]',
    to: 'ut=null',
    evidence: ['b(wM,{sectionTabStops:_e,pinHeader:ce,shadeEnd:ve,header:ye,scrollResetKey:o,children:[be,xe,Se,Ce,we,Te,Ee,De]})', 'k(M3t,{part:"lists",children:ge})'],
    why: 'the nav body no longer ends its top section with the h-3 data-nav-end-spacer div' },
  // shell-15: the Search row label grows with flex-auto (6 index#LGt `className:"flex min-w-0 flex-auto items-center"`).
  { item: 'shell-15', official: `${IDX}#LGt`, binding: 'shared-21-CuohtEoj.js#rj',
    from: 'className:"flex min-w-0 flex-1 items-center",children:l("span",{className:"df-fade-truncate whitespace-nowrap"',
    to: 'className:"flex min-w-0 flex-auto items-center",children:l("span",{className:"df-fade-truncate whitespace-nowrap"',
    evidence: ['className:"flex min-w-0 flex-auto items-center",children:k("span",{className:"df-fade-truncate whitespace-nowrap"'],
    why: 'the Search row label span is flex-auto (was flex-1)' },
  // shell-28 (fix2): the sidebar "View all" row (4.16 shared-57 cv → 6 shared-21-C1Ap1glX.js#_m; 4.16 Da = rP, 6 Cc = PA,
  // both "hit-row [--cds-hit-gap-y:7px] hit-row-main").
  { item: 'shell-28', official: 'shared-21-C1Ap1glX.js#_m', binding: `${S57}#cv`,
    from: `Ca+" "+Da+" ${VIEW_ALL_HEAD} text-muted hover:bg-[var(--df-hover)] hover:text-secondary aria-disabled:pointer-events-none aria-disabled:opacity-70"`,
    to: `"${RING_6} "+Da+" ${VIEW_ALL_HEAD} text-secondary hover:bg-[var(--df-hover)] hover:text-primary aria-disabled:pointer-events-none aria-disabled:opacity-70"`,
    evidence: [`"${RING_6} "+Cc+" ${VIEW_ALL_HEAD} text-secondary hover:bg-[var(--df-hover)] hover:text-primary aria-disabled:pointer-events-none aria-disabled:opacity-70"`],
    why: 'View all: text-secondary / hover:text-primary and the ring-focus-width focus shadow' },
  // shell-32 (fix2): the New row's quick-task button (4.16 shared-57 Ek → 6 index#r$t) drops text-secondary hover:text-primary.
  { item: 'shell-32', official: `${IDX}#r$t`, binding: `${S57}#Ek`,
    from: 'size-[var(--df-row-ctl)] text-secondary hover:text-primary opacity-0 pointer-events-none transition-[box-shadow]',
    to: 'size-[var(--df-row-ctl)] opacity-0 pointer-events-none transition-[box-shadow]',
    why: 'the quick-task ghost button keeps the cds ghost colours (no text-secondary hover:text-primary)' },
  // shell-12 (fix2): Cj puts ref vj on the label row when noRow is passed: vj marks each ancestor group/section whose first
  // child holds the label with data-no-row-section (counted in a WeakMap), which the 6 shared-styles rules read
  // (`.group\/section[data-no-row-section] + …{--df-own-pt:0px…}`). Reproduced as two module-level helpers (same body).
  { item: 'shell-12', official: CJ, binding: `${S18}#rF`, from: 'function rF({className:e,',
    to: `var rFNoRowSections=new WeakMap;function rFNoRowRef(e){${VJ_BODY}}function rF({className:e,`,
    evidence: ['S=p===void 0?void 0:vj'], why: 'the noRow ref helper (6 shared-18#vj / #_j)' },
  { item: 'shell-12', official: CJ, binding: `${S18}#rF`,
    from: 'if(!n)return g("div",{"data-sidebar-group-label":""', to: 'if(!n)return g("div",{ref:h===void 0?void 0:rFNoRowRef,"data-sidebar-group-label":""',
    evidence: ['_("div",{ref:S,"data-sidebar-group-label":""'], why: 'the plain label row takes the noRow ref' },
  { item: 'shell-12', official: CJ, binding: `${S18}#rF`,
    from: 'let w=tP;return g("div",{"data-sidebar-group-label":""', to: 'let w=tP;return g("div",{ref:h===void 0?void 0:rFNoRowRef,"data-sidebar-group-label":""',
    evidence: ['_("div",{ref:S,"data-sidebar-group-label":""'], why: 'the toggle label row takes the noRow ref' },
  // shell-34 (r2): the nested session row (4.16 shared-22 $w → 6 index-BGZ9T-YP.js#rfn). 6 inlines the row colours (no eM
  // constant): text-primary, no data-[selected=focused]:text-primary; the expand button is text-primary without
  // hover:text-primary and its focus shadow reads --cds-ring-focus-width. (Not ported: rfn's Ig(…,{keepUnread:!0}) badge
  // option, 6-only.)
  { item: 'shell-34', official: `${IDX}#rfn`, binding: 'shared-22-BACJUrcb.js#$w', from: 'K0($,22,a(Pu,Du,Bs)',
    to: 'K0($,22,a(Pu,"text-primary hover:bg-[var(--df-hover)] data-[selected=focused]:bg-[var(--df-selected)] data-[selected=open]:bg-[var(--df-selected)]",Bs)',
    evidence: ['"text-primary hover:bg-[var(--df-hover)] data-[selected=focused]:bg-[var(--df-selected)] data-[selected=open]:bg-[var(--df-selected)]","hit-row [--cds-hit-gap-y:7px]"'],
    why: 'the nested row container is text-primary and drops data-[selected=focused]:text-primary' },
  { item: 'shell-34', official: `${IDX}#rfn`, binding: 'shared-22-BACJUrcb.js#$w', from: FOCUS_416, to: FOCUS_6,
    evidence: [`"hide-focus-ring focus-visible:outline-hidden ${FOCUS_6}","absolute top-1/2`], why: 'the expand button focus shadow reads --cds-ring-focus-width' },
  { item: 'shell-34', official: `${IDX}#rfn`, binding: 'shared-22-BACJUrcb.js#$w',
    from: '"text-secondary opacity-0 pointer-events-none hover:bg-[var(--df-hover)] hover:text-primary focus-visible:opacity-100 focus-visible:pointer-events-auto"',
    to: '"text-primary opacity-0 pointer-events-none hover:bg-[var(--df-hover)] focus-visible:opacity-100 focus-visible:pointer-events-auto"',
    why: 'the expand button is text-primary (no hover:text-primary)' },
  // shell-35 (r2): the row action control (4.16 shared-18 KP → 6 shared-18-D9aEQHpt.js#mj): text-primary, no
  // hover:text-primary, ring-focus-width shadow written inline (aP stays 1px for the 18px checkbox, as 6 Uj keeps it).
  { item: 'shell-35', official: 'shared-18-D9aEQHpt.js#mj', binding: `${S18}#KP`,
    from: 'p("df-row-control size-6 flex items-center justify-center rounded-md text-secondary hover:text-primary hover:bg-[var(--df-hover)]",aP)',
    to: `p("df-row-control size-6 flex items-center justify-center rounded-md text-primary hover:bg-[var(--df-hover)]","${RING_6}")`,
    evidence: [`"df-row-control size-6 flex items-center justify-center rounded-md text-primary hover:bg-[var(--df-hover)]","${RING_6}"`],
    why: 'the row control is text-primary with the ring-focus-width focus shadow' },
  // shell-35 (r2): the section toggle (4.16 shared-57 fS → 6 shared-21-C1Ap1glX.js#Sg) default class reads
  // --cds-ring-focus-width. (Not ported: Sg's onPress / groupToggle props, which no 4.16 caller passes.)
  { item: 'shell-35', official: 'shared-21-C1Ap1glX.js#Sg', binding: `${S57}#fS`,
    from: 'r??`hide-focus-ring focus-visible:outline-hidden focus-visible:shadow-[inset_0_0_0_1px_var(--cds-fill-accent),',
    to: 'r??`hide-focus-ring focus-visible:outline-hidden focus-visible:shadow-[inset_0_0_0_var(--cds-ring-focus-width,1px)_var(--cds-fill-accent),',
    evidence: ['r??`hide-focus-ring focus-visible:outline-hidden focus-visible:shadow-[inset_0_0_0_var(--cds-ring-focus-width,1px)_var(--cds-fill-accent),'],
    why: 'the section toggle focus shadow reads --cds-ring-focus-width' },
]);

/** titlebar (scripts/extract-titlebar-v4.mjs): PANE_ICONS M → 6 cc44b66a7#e, TitlebarPaneToggle SY → 6 cc43287c9#dEe. */
export const titlebarPortList = Object.freeze([
  { item: 'shell-09', official: 'cc44b66a7-BqwO_Xn6.js#e', binding: 'cc44b66a7-CBE7MOEW.js#M',
    from: 'preview:"Play"', to: 'preview:"Globe"', why: 'the preview pane icon is Globe' },
  { item: 'shell-10', official: 'cc43287c9-BsXlqBzT.js#dEe', binding: 'cc43287c9-dzfX-J5i.js#SY',
    from: '"aria-label":i,shortcut:t.shortcut})', to: '"aria-label":i,shortcut:t.shortcut,tooltip:!1})',
    evidence: ['"aria-label":i,shortcut:o,tooltip:!1})'],
    why: 'the toggle button passes tooltip:!1 (the CdsTooltip around it is the only tooltip)' },
  { item: 'shell-10', official: 'cc43287c9-BsXlqBzT.js#dEe', binding: 'cc43287c9-dzfX-J5i.js#SY',
    from: 'Qne(n,a,e.currentTarget),t.toggle()}', to: 'Qne(n,a,e.currentTarget);let{currentTarget:r,metaKey:i,ctrlKey:o,altKey:s,shiftKey:c}=e;t.toggle({currentTarget:r,metaKey:i,ctrlKey:o,altKey:s,shiftKey:c})}',
    evidence: ['let{currentTarget:r,metaKey:i,ctrlKey:o,altKey:s,shiftKey:c}=e;MO(e,()=>t.toggle({currentTarget:r,metaKey:i,ctrlKey:o,altKey:s,shiftKey:c}))'],
    why: 'toggle receives the click target and modifier keys (6 also defers it through MO, a 6-only scheduler not ported: called directly)' },
]);

export const frameSidebarPorts = await ports6(frameSidebarPortList);
export const frameSidebarNavPorts = await ports6(frameSidebarNavPortList);
export const titlebarPorts = await ports6(titlebarPortList);

// sidebar-resize (scripts/extract-sidebar-resize.mjs, 3.6556.2 prettier-formatted text): the sidebar handle Sz → 6
// index-BGZ9T-YP.js#cqt. 6 drops the "Hide sidebar" tooltip content (the handle tooltip keeps the shortcut and the
// "Drag to resize" detail). (6 reads the shortcut from p_(), a keybinding hook not ported: "cmd+b" stays.)
export const sidebarResizePorts = await ports6([
  { item: 'shell-26', official: 'index-BGZ9T-YP.js#cqt', binding: 'shared-21-R7LldJ05.js#Sz',
    from: 'content: C,', to: 'content: void 0,',
    evidence: ['hoverable:!1,content:void 0,shortcut:_,detail:y'],
    why: 'the sidebar resize handle tooltip has no content (no "Hide sidebar"), only the shortcut and the "Drag to resize" detail' },
  // shell-26 (r2): the shared resize handle Ir (3.6556.2 c44d00c7f → 6 c165e649d-lqVKtekY.js#Oo): its tooltip content is
  // always void 0 (3.6 showed actionLabel unless resizing or the panels tooltip gate). The default className Fr is the
  // same clip-path string 6 inlines. Not ported: onBorder (passed through to the 6 handle vt; the 3.6 handle `it` has no
  // such prop and no caller passes it).
  { item: 'shell-26', official: 'c165e649d-lqVKtekY.js#Oo', binding: 'c44d00c7f-Cr1FDL2F.js#Ir',
    from: 'd = o || (Be("panels") && nt()) ? void 0 : i,', to: 'd = void 0,',
    evidence: ['hoverable:!1,content:void 0,shortcut:f,detail:p,children:g',
      'm=c??"[clip-path:inset(0_0_0_37.5%)] [&:where(:root[dir=rtl]_:dir(rtl))]:[clip-path:inset(0_37.5%_0_0)] focus-visible:[clip-path:none]"'],
    why: 'the resize handle tooltip has no content (only the shortcut and the "Drag to resize" detail)' },
]);

// sidebar-hover-card (scripts/extract-sidebar-hover-card.mjs, 3.6556.2 runSlicer): shell-21 ports from 6.28899.6
// ca0409d7c-lVj0MrHT.js (#He / #Ue / #We / #Ge / #Z). Remote-only 6 auth/hub error kinds (elsewhere /
// pending_gate_polled_answer / hub_workspace / modal) live in remote session mutation error handling (E59: no claude.ai
// remote sessions here) and index#e8 codeRowCard wraps 6 sidebar rows; all local hover card states, copy, styling and
// draftKey Map are ported here.
export const sidebarHoverCardPorts = await ports6([
  { item: 'shell-21', official: 'ca0409d7c-lVj0MrHT.js#He', binding: 'ca0409d7c-D6PQXChO.js#_e',
    from: 'if(!s)return t.sessionStatus==="requires_action"?J0($,15)?K0($,15,r(U,{})):$[15]:J2($,16,o,i)?K2($,16,o,i,r(ve,{sessionRef:o,summaryText:i})):$[18];switch(s.kind){case"ask_user_question":return J2($,19,s,d)?K2($,19,s,d,r(ye,{gate:s,send:d})):$[21];',
    to: 'if(!s)return t.sessionStatus==="requires_action"||t.messageWaitsForPerson===!0?J0($,15)?K0($,15,r(U,{})):$[15]:r(ve,{sessionRef:o,summaryText:i,tasksStopped:t.tasksStopped===!0&&t.sessionStatus!=="requires_action"});switch(s.kind){case"ask_user_question":return r(ye,{sessionId:t.id,gate:s,send:d});',
    evidence: ['i.sessionStatus==="requires_action"||i.messageWaitsForPerson===!0', 't(Ue,{sessionRef:s,summaryText:a,tasksStopped:e})', 't(We,{sessionId:i.id,gate:f,send:_})'],
    why: 'pass tasksStopped to Ue (ve) and sessionId to We (ye), and treat messageWaitsForPerson as awaiting fallback' },
  { item: 'shell-21', official: 'ca0409d7c-lVj0MrHT.js#Ue', binding: 'ca0409d7c-D6PQXChO.js#ve',
    from: '{sessionRef:n,summaryText:o}=e,',
    to: '{sessionRef:n,summaryText:o,tasksStopped:_ts}=e,',
    evidence: ['{sessionRef:r,summaryText:i,tasksStopped:o}=n'],
    why: 've accepts tasksStopped flag' },
  { item: 'shell-21', official: 'ca0409d7c-lVj0MrHT.js#Ue', binding: 'ca0409d7c-D6PQXChO.js#ve',
    from: 'f=J0($,4)?K0($,4,r(O,{defaultMessage:"Claude asked",id:"py0WKACDyF"})):$[4],m=J1($,5,u)?K1($,5,u,u===void 0?r(O,{defaultMessage:"Awaiting input",id:"tM90hqjWj0"}):r(t,{fallback:u,children:r(de,{links:!1,children:u})})):$[6],h=J2($,7,d,m)?K2($,7,d,m,r(Q,{bodyId:d,eyebrow:f,children:m})):$[9]',
    to: 'f=_ts?r(O,{defaultMessage:"Scheduled tasks stopped",id:"CCW/IPUAiI"}):r(O,{defaultMessage:"Claude asked",id:"py0WKACDyF"}),m=_ts?r(O,{defaultMessage:"Send a message to start them again.",id:"wbK7NxJ1qS"}):u===void 0?r(O,{defaultMessage:"Awaiting input",id:"tM90hqjWj0"}):r(t,{fallback:u,children:r(de,{links:!1,children:u})}),h=r(Q,{bodyId:d,eyebrow:f,children:m})',
    evidence: ['defaultMessage:"Scheduled tasks stopped",id:"CCW/IPUAiI"', 'defaultMessage:"Send a message to start them again.",id:"wbK7NxJ1qS"'],
    why: 'tasksStopped shows "Scheduled tasks stopped" eyebrow and "Send a message to start them again." prompt' },
  { item: 'shell-21', official: 'ca0409d7c-lVj0MrHT.js#We', binding: 'ca0409d7c-D6PQXChO.js#ye',
    from: '{gate:t,send:n}=e,',
    to: '{sessionId:_sid,gate:t,send:n}=e,_intl=ne(),',
    evidence: ['{sessionId:r,gate:i,send:o}=n,s=F()'],
    why: 'ye accepts sessionId for draftKey and reads intl for Question fallback' },
  { item: 'shell-21', official: 'ca0409d7c-lVj0MrHT.js#We', binding: 'ca0409d7c-D6PQXChO.js#ye',
    from: 'l=c.join(`\n`)||B(t.headline),',
    to: 'l=c.join(`\n`)||B(t.headline)||_intl.formatMessage({defaultMessage:"Question",id:"kgOBETYqoW"}),',
    evidence: ['defaultMessage:"Question",id:"kgOBETYqoW"'],
    why: 'question card falls back to "Question" label when headline is empty' },
  { item: 'shell-21', official: 'ca0409d7c-lVj0MrHT.js#We', binding: 'ca0409d7c-D6PQXChO.js#ye',
    from: 'r(u,{size:"sm",variant:"secondary",onClick:()=>y(e.label,"question_option"),children:B(e.label)},e.label)',
    to: 'r(u,{size:"sm",variant:"secondary",className:"h-auto min-h-control max-w-full whitespace-normal text-start",onClick:()=>y(e.label,"question_option"),children:r("span",{className:"py-0.75 wrap-anywhere",children:B(e.label)})},e.label)',
    evidence: ['className:"h-auto min-h-control max-w-full whitespace-normal text-start"', 'py-0.75 wrap-anywhere'],
    why: 'question option buttons wrap long labels cleanly with wrap-anywhere' },
  { item: 'shell-21', official: 'ca0409d7c-lVj0MrHT.js#We', binding: 'ca0409d7c-D6PQXChO.js#ye',
    from: 'r(Z,{onSubmit:b,describedById:x})',
    to: 'r(Z,{onSubmit:b,draftKey:[_sid,t.tool?.id,...c].join(`\n`),describedById:x})',
    evidence: ['draftKey:[r,i.tool.id,...d].join(`'],
    why: 'question free-text reply keys its draft by sessionId, tool id and questions' },
  { item: 'shell-21', official: 'ca0409d7c-lVj0MrHT.js#Ge', binding: 'ca0409d7c-D6PQXChO.js#q',
    from: 's=J1($,3,t.headline)?I1($,3,k(C(T(t.headline))),t.headline):$[4]',
    to: 's=J1($,3,t.headline)?I1($,3,t.headline?k(C(T(t.headline))):r(O,{defaultMessage:"Ready to start?",id:"GiPi33+IQr"}),t.headline):$[4]',
    evidence: ['defaultMessage:"Ready to start?",id:"GiPi33+IQr"'],
    why: 'plan ready card defaults empty headline to "Ready to start?"' },
  { item: 'shell-21', official: 'ca0409d7c-lVj0MrHT.js#Z', binding: 'ca0409d7c-D6PQXChO.js#Z',
    from: '{onSubmit:t,unsentKey:n,describedById:a}=e,o=ne(),s=J1($,0,n)?K1($,0,n,()=>Y(n)??""):$[1],[c,p]=l(s),m=J0($,2)?K0($,2,()=>p("")):$[2];L(m);let h=J3($,3,t,c,n)?K3($,3,t,c,n,()=>{let e=c.trim();if(!e)return;n&&J.delete(n);let r=Symbol("submit");n&&X.set(n,r);let i=f(),a=t(e);p(""),Promise.resolve(a).catch(()=>{n&&X.get(n)!==r||f()===i&&(n&&J.set(n,{text:e,at:Date.now(),sweepEpoch:i}),p(t=>t===""?e:t))}).finally(()=>{n&&X.get(n)===r&&X.delete(n)})}):$[6],g=J1($,7,h)?K1($,7,h,e=>{(e.key!=="Escape"||e.nativeEvent.isComposing)&&e.stopPropagation(),e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing&&(e.preventDefault(),h())}):$[8],_=J1($,9,n)?K1($,9,n,e=>{n&&J.delete(n),p(e.target.value)}):$[10]',
    to: '{onSubmit:t,draftKey:_dk,unsentKey:_uk,describedById:a}=e,_d=_dk===void 0?"":_dk,n=_uk===void 0?_d:_uk,o=ne(),s=J2($,0,_d,n)?K2($,0,_d,n,()=>new Map([[_d,Y(n)??""]])):$[2],[_dm,_sdm]=l(s),c=_dm.get(_d)??"",m=()=>_sdm(new Map);L(m);let h=()=>{let e=c.trim();if(!e)return;n&&J.delete(n);let r=Symbol("submit");n&&X.set(n,r);let i=f(),a=t(e);_sdm(e=>new Map(e).set(_d,"")),n&&!a&&J.set(n,{text:e,at:Date.now(),sweepEpoch:i,sent:!0}),Promise.resolve(a).catch(()=>{n&&X.get(n)!==r||f()===i&&(n&&J.set(n,{text:e,at:Date.now(),sweepEpoch:i}),_sdm(t=>t.get(_d)?t:new Map(t).set(_d,e)))}).finally(()=>{n&&X.get(n)===r&&X.delete(n)})},g=e=>{(e.key!=="Escape"||e.nativeEvent.isComposing)&&e.stopPropagation(),e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing&&(e.preventDefault(),h())},_=e=>{n&&J.delete(n),_sdm(t=>new Map(t).set(_d,e.target.value))}',
    evidence: ['{onSubmit:r,draftKey:i,unsentKey:a,describedById:s}=n', 'new Map([[d,Y(m)??""]])', 'sent:!0'],
    why: 'Z stores drafts in a Map keyed by draftKey and marks synchronous sends with sent:!0' },
  { item: 'shell-21', official: 'ca0409d7c-lVj0MrHT.js#Z', binding: 'ca0409d7c-D6PQXChO.js#Z',
    from: 'autosize:!0,bare:!0,placeholder:v,"aria-label":y,className:"block text-body"',
    to: 'autosize:!0,bare:!0,placeholder:v,"aria-label":y,className:"block"',
    evidence: ['autosize:!0,bare:!0,placeholder:E,"aria-label":D,className:"block",style:O'],
    why: 'the quick-reply textarea class is "block" (text-body dropped)' },
]);

// sidebar-sections (scripts/extract-sidebar-sections.mjs, 3.6556.2 prettier-formatted text): the group / section label row
// lA (3.6556.2 shared-18-D3y8YMFN.js; used by the routines section and the host section lists) → 6 shared-18-D9aEQHpt.js
// #Cj (shell-30). 3.6 lA differs from Cj in most lines (no h3 wrappers, CaretRightFilled behind ig("CaretRightFilled") and
// Qc("panels"), older pt / pe / min-h, text-muted-as-secondary mark, no noRow ref), so this port replaces the whole
// declaration: `from` pins the 3.6556.2 declaration by sha256 (the generator refuses any other text) and `to` is Cj
// written with this module's 3.6 helper names (f clsx, m / y jsx / jsxs, $k fade label, vk hit-row class = 6 PA,
// _e cds Icon drawing the DisclosureCaret like the frame-sidebar-nav rF port above). The 3.6 caller oA passes no
// pageRtl (6 hj does), so `dir` / the match-parent alignment stay off as they are in 3.6.
const LA_RING = `hide-focus-ring focus-visible:outline-hidden ${FOCUS_6}`;
const LA_CARET = 'm(_e,{"data-open":t?void 0:"","data-group-caret":"stays",name:"CaretDownSmall",size:"md",className:f("transition-transform duration-fast motion-reduce:transition-none",t&&"-rotate-90 page-rtl:rotate-90",f("group-data-[hover-within]/section:opacity-100 group-focus-visible/label:opacity-100","opacity-100")),style:{width:"0.7em",height:"0.7em",contain:"layout paint",pointerEvents:"none",translate:"0 0.5px"}})';
const LA_VJ = VJ_BODY.replaceAll('rFNoRowSections', 'lANoRowSections');
export const sidebarSectionsPorts = await ports6([
  { item: 'shell-30', official: CJ, binding: 'shared-18-D3y8YMFN.js#lA',
    from: 'sha256:1831ec4e10d7425cdb27741803232d66a0d92d997ed107a9ac670073aa9acf0e',
    to: `var lANoRowSections=new WeakMap;function lANoRowRef(e){${LA_VJ}}function lA({className:e,collapsed:t,onToggle:n,trailing:r,badge:i,nameMark:a,kind:o,leading:s,fadeLabel:c=!1,rowless:l=!1},{label:u,renameField:d,toggleRef:p,noRow:h,pageRtl:w}){let E=w&&typeof u=="string",T=E?"auto":void 0,k=E?"[text-align:-webkit-match-parent] supports-[text-align:match-parent]:[text-align:match-parent]":void 0,g=f("group/labelrow df-label-inset flex w-full items-center gap-[var(--df-row-gap)] pt-[var(--df-own-pt,var(--df-group-pt))] pe-[calc((var(--df-row-h)-1.5rem*var(--cds-rem-scale,1))/2)] pb-1 text-[length:var(--df-group-font)] leading-4 font-normal font-header text-muted [:where(.dframe-sidebar)_&]:text-primary","min-h-[calc(var(--df-own-pt,var(--df-group-pt))+var(--df-row-h)-4px)]"),_=o==="group"?"group":void 0,v=l?"":void 0,S=h===void 0?void 0:lANoRowRef;return n?y("div",{ref:S,"data-sidebar-group-label":"","data-kind":_,"data-rowless":v,"data-no-row":h,className:f(g,e),children:[s,d??m("h3",{className:"flex min-w-0 flex-1",children:y("button",{ref:p,type:"button","data-group-toggle":"",onClick:n,"aria-expanded":!t,className:f("${LA_RING}",vk,"group/label -my-1 -ms-1 flex min-w-0 flex-1 items-center rounded-[var(--df-radius-pill)] py-1 ps-1 text-start hover:text-primary","gap-1.25"),children:[c?m("span",{"data-group-name":"",className:"min-w-0",children:m($k,{cleared:!0,children:u})}):m("span",{"data-group-name":"",dir:T,className:f("min-w-0 truncate",k),children:u}),a!=null&&m("span",{className:"flex shrink-0 text-[color:var(--muted-as-secondary,var(--cds-text-muted))]",children:a}),${LA_CARET},i!=null&&m("span",{"data-group-badge":"",className:"-my-1 ms-auto flex size-6 shrink-0 items-center justify-center",children:i})]})}),r]}):y("div",{ref:S,"data-sidebar-group-label":"","data-kind":_,"data-rowless":v,"data-no-row":h,className:f(g,e),children:[s,d??(c?m("h3",{"data-group-name":"",className:"min-w-0 flex-1",children:m($k,{cleared:!0,children:u})}):m("h3",{"data-group-name":"",dir:T,className:f("flex-1 truncate",k),children:u})),r]})}`,
    evidence: [
      'v=h?"[text-align:-webkit-match-parent] supports-[text-align:match-parent]:[text-align:match-parent]":void 0',
      'y=k("group/labelrow df-label-inset flex w-full items-center gap-[var(--df-row-gap)] pt-[var(--df-own-pt,var(--df-group-pt))] pe-[calc((var(--df-row-h)-1.5rem*var(--cds-rem-scale,1))/2)] pb-1 text-[length:var(--df-group-font)] leading-4 font-normal font-header text-muted [:where(.dframe-sidebar)_&]:text-primary","min-h-[calc(var(--df-own-pt,var(--df-group-pt))+var(--df-row-h)-4px)]")',
      'S=p===void 0?void 0:vj;return n?_("div",{ref:S,"data-sidebar-group-label":"","data-kind":b,"data-rowless":x,"data-no-row":p,className:k(y,e),children:[s,d??T("h3",{className:"flex min-w-0 flex-1",children:_("button",{ref:f,type:"button","data-group-toggle":"",onClick:n,"aria-expanded":!t,',
      `className:k("${LA_RING}",PA,"group/label -my-1 -ms-1 flex min-w-0 flex-1 items-center rounded-[var(--df-radius-pill)] py-1 ps-1 text-start hover:text-primary","gap-1.25")`,
      'c?T("span",{"data-group-name":"",className:"min-w-0",children:T(fj,{cleared:!0,children:u})}):T("span",{"data-group-name":"",dir:g,className:k("min-w-0 truncate",v),children:u}),a!=null&&T("span",{className:"flex shrink-0 text-[color:var(--muted-as-secondary,var(--cds-text-muted))]",children:a}),T(ge,{open:!t,besideText:!0,customSize:14,"data-group-caret":"stays",className:k("group-data-[hover-within]/section:opacity-100 group-focus-visible/label:opacity-100","opacity-100")}),i!=null&&T("span",{"data-group-badge":"",className:"-my-1 ms-auto flex size-6 shrink-0 items-center justify-center",children:i})]})}),r]})',
      ':_("div",{ref:S,"data-sidebar-group-label":"","data-kind":b,"data-rowless":x,"data-no-row":p,className:k(y,e),children:[s,d??(c?T("h3",{"data-group-name":"",className:"min-w-0 flex-1",children:T(fj,{cleared:!0,children:u})}):T("h3",{"data-group-name":"",dir:g,className:k("flex-1 truncate",v),children:u})),r]})',
    ],
    why: 'the label row is Cj: h3 wrappers, own-pt / rem-scale pe / Cj min-h, [:where(.dframe-sidebar)_&]:text-primary, ring-focus-width toggle, hover:text-primary, plain mark span, DisclosureCaret (CaretDownSmall md 0.7em, -rotate-90 collapsed), noRow ref (vj / _j as lANoRowRef / lANoRowSections)' },
]);

// code-current-v4 (scripts/extract-code-current-v4.mjs contract.rewrites, shell r2): the sidebar fade label (4.16 shared-18
// VP / BP and its class constants → 6 shared-18-D9aEQHpt.js #fj / #uj / #lj / #nj / #ij / #$A / #QA / #tj, shell-33).
// code-current-v4 holds the SidebarFadeLabel every frame-sidebar-nav row (6 WA) draws, so the port lands on this cut, not
// on a second copy (its SidebarLabelMenuOpen context is shared module state). 6 changes:
//   - the hover-mask trigger list nj gains Spinner, menu-at-rest (overflowing / near-end label) and the hub-rail jump hint;
//   - the observer uj / lj marks a label that only overflows once the decoration is reserved with data-near-end (its own
//     per-window WeakMap cj, here VPObservers), read by the new menu-at-rest mask;
//   - the wide masks and RTL start padding read --df-deco-clear / --df-buttons-clear; the decoration end band is GA
//     (24 + --df-deco-clear, 44 when unset) instead of the fixed 44;
//   - besideMenu: the tooltip anchors to the row (dj; the group label row for a label inside data-sidebar-group-label)
//     whenever the label is cleared or sits beside the menu.
// fj's tooltip call drops `lazy:!0`: the 6 Tooltip (shared-frame Qo) has no lazy prop and always defers its content; the
// 4.16 cds Tooltip this cut draws needs lazy:!0 for the same behaviour, so it stays.
const FJ = 'shared-18-D9aEQHpt.js#fj';
const WIDE_MASK_6 = '[mask-image:linear-gradient(var(--df-fade-to,to_right),black_calc(100%_-_24px_-_var(--df-deco-clear,20px)_-_var(--df-deco-extra,12px)),transparent_calc(100%_-_var(--df-deco-clear,20px)_-_var(--df-deco-extra,12px)))]';
const NJ_ADDED = '"not-touch:group-has-[[data-cds=Button]_[data-cds=Spinner]]:[mask-image:var(--df-hover-mask)]","not-touch:group-data-[menu-at-rest]:[&:where([data-overflowing],[data-near-end])]:[mask-image:var(--df-hover-mask)]","[.df-hub-rail_[data-jump-hint-row]:has(>kbd)_&:where(:not(.df-session-list_*,[data-jump-hint-row]_.df-accordion-guide_*))]:[mask-image:var(--df-hover-mask)]"';
const BUTTONS_PS = (clear) => `"[:root:not([dir=rtl])_&:dir(rtl)]:ps-[calc(24px_+_var(--df-buttons-clear,var(${clear},20px))${clear === '--df-deco-clear' ? '_+_var(--df-deco-extra,12px)' : ''})]","[:root[dir=rtl]_&:dir(ltr)]:ps-[calc(24px_+_var(--df-buttons-clear,var(${clear},20px))${clear === '--df-deco-clear' ? '_+_var(--df-deco-extra,12px)' : ''})]"`;
// 6 fj with this module's names (4.16 shared-18): b→F useDirection, Zk→PN, A→P useRef, ne→ue, F(NA)→A(SP), O→I
// useLayoutEffect, k→p clsx, T→m jsx, _→g jsxs, g→x Fragment, wm→Zg, ie→ve Tooltip, JA→CP, YA→wP, ef→Mg, gf→jg, uj→BP,
// ZA→EP, QA→kP, $A→AP, ej→jP, tj→MP, ij→FP, rj→PP, the wide mask→OP, XA / GA / dj → VPOverflows / VPDecoEnd / VPAnchor
// (below); fj's locals p / m / x / P / I renamed pe / me / xe / Pe / Ie (they would shadow the module's p / m / x / P / I).
const VP_6 = 'function VP(e){let $=J9(43),{children:t,cleared:n,decorated:r,endControls:i,wide:a,besideMenu:o,hint:s}=e,c=a!==void 0&&a,l=o!==void 0&&o,u=F(),d=!!r&&!n,f=d||!!i&&!n,pe=PN(),me=P(null),h=P(null),v=ue(),y=A(SP),xe=J3($,0,f,d,c)?K3($,0,f,d,c,(e,t)=>{if(!e||!t||e.offsetWidth===0)return null;let n=c?CP(e):0,r=f?wP(e):0;return r>0?t.scrollWidth-(e.offsetWidth-r)>0:VPOverflows(e,t,d,n)}):$[3],S=J4($,4,n,f,xe,c)?K4($,4,n,f,xe,c,()=>{let e=me.current,t=h.current;if(!e||!t)return;let r=BP(e,t,()=>xe(e,t),()=>f&&VPOverflows(e,t,!0),()=>Mg(t)),i=jg({box:e,text:t,endBandPx:()=>xe(e,t)?n||wP(e)>0?24:VPDecoEnd(e)+(c?CP(e):0):0});return()=>{r?.(),i()}}):$[8],C=J5($,9,n,f,pe,xe,c)?K5($,9,n,f,pe,xe,c,[xe,f,n,c,pe]):$[14];I(S,C);let w=!d&&EP,E=d&&(c?OP:DP),D=d&&(c?AP:kP),j=d&&jP,M=f&&!d&&MP,N=!n&&(c?FP:PP),Pe=J5($,15,M,N,w,E,D,j)?K5($,15,M,N,w,E,D,j,p("dframe-fade-label block w-full min-w-0 whitespace-nowrap overflow-hidden","[text-align:-webkit-match-parent] [text-align:match-parent]",w,E,D,j,M,N)):$[21],Ie=J1($,22,t)?K1($,22,t,m("span",{ref:h,className:"inline-block whitespace-nowrap align-top",children:t})):$[23],L=J2($,24,Pe,Ie)?K2($,24,Pe,Ie,m("span",{ref:me,dir:"auto",className:Pe,children:Ie})):$[26];if(!pe)return L;let R=J5($,27,t,s,v,xe,y)?K5($,27,t,s,v,xe,y,v||y?void 0:()=>{let e=xe(me.current,h.current)===!0;if(!(!e&&s===void 0))return g(x,{children:[e&&m("span",{dir:"auto",className:"block",children:t}),s!==void 0&&m("span",{className:p("block",e&&"text-muted-as-secondary"),children:s})]})}):$[32],z=J1($,33,u)?K1($,33,u,Zg("inline-end",u)):$[34],B=J2($,35,l,n)?K2($,35,l,n,n||l?()=>VPAnchor(me.current):void 0):$[37];return J4($,38,L,R,z,B)?K4($,38,L,R,z,B,m(ve,{content:R,side:z,anchor:B,hoverable:!1,lazy:!0,children:L})):$[42]}';
export const codeCurrentV4Ports = await ports6([
  { item: 'shell-33', official: FJ, binding: `${S18}#VP`,
    from: 'sha256:c21e4b3f12a85f6b530ae29e7e8b095594dbbeff1639400989907233226d006b', to: VP_6,
    evidence: ['{children:t,cleared:n,decorated:r,endControls:i,wide:a,besideMenu:o,hint:s}=e,c=a!==void 0&&a,l=o!==void 0&&o,', 'J9(43)',
      '()=>f&&XA(e,t,!0)', 'endBandPx:()=>x(e,t)?n||YA(e)>0?24:GA(e)+(c?JA(e):0):0', 'C=J5($,9,n,f,p,x,c)?K5($,9,n,f,p,x,c,[x,f,n,c,p]):$[14]',
      `E=d&&(c?"${WIDE_MASK_6}"`, 'D=d&&(c?$A:QA),j=d&&ej,M=f&&!d&&tj,N=!n&&(c?ij:rj)', 'B=J2($,35,l,n)?K2($,35,l,n,n||l?()=>dj(m.current):void 0):$[37]',
      'T(ie,{content:R,side:z,anchor:B,hoverable:!1,children:L})'],
    why: 'SidebarFadeLabel is fj: besideMenu, the near-end read handed to the observer, GA end band, deco-clear wide mask, buttons-clear start padding, row / group-label tooltip anchor (dj) when cleared or beside the menu; same memo slots (43)' },
  { item: 'shell-33', official: 'shared-18-D9aEQHpt.js#XA', binding: `${S18}#VP`, from: 'function VP(e){',
    to: 'function VPOverflows(e,t,n,r=0){let i=n?VPDecoEnd(e)+r:0;return t.scrollWidth-(e.offsetWidth-i)>0}function VP(e){',
    evidence: ['let i=n?GA(e)+r:0;return t.scrollWidth-(e.offsetWidth-i)>0'], why: 'the overflow test XA (element based, reserves GA + deco-extra when decorated)' },
  { item: 'shell-33', official: 'shared-18-D9aEQHpt.js#GA', binding: `${S18}#VP`, from: 'function VP(e){',
    to: 'function VPDecoEnd(e){let t=parseFloat($n(e).getComputedStyle(e).getPropertyValue("--df-deco-clear"));return Number.isNaN(t)?44:24+t}function VP(e){',
    evidence: ['let t=parseFloat($n(e).getComputedStyle(e).getPropertyValue("--df-deco-clear"));return Number.isNaN(t)?44:24+t'], why: 'the decoration end band GA: 24 + --df-deco-clear, 44 when unset' },
  { item: 'shell-33', official: 'shared-18-D9aEQHpt.js#dj', binding: `${S18}#VP`, from: 'function VP(e){',
    to: 'function VPAnchor(e){let t=e?.closest(".df-described-title, [data-row]"),n=e?.closest("[data-sidebar-group-label]");return t||!e||!n?t??e:{contextElement:n,getBoundingClientRect:()=>{let t=n.getBoundingClientRect(),r=e.getBoundingClientRect();return new DOMRect(t.x,r.y,t.width,r.height)}}}function VP(e){',
    evidence: ['let t=e?.closest(".df-described-title, [data-row]"),n=e?.closest("[data-sidebar-group-label]");return t||!e||!n?t??e:{contextElement:n,getBoundingClientRect:()=>{let t=n.getBoundingClientRect(),r=e.getBoundingClientRect();return new DOMRect(t.x,r.y,t.width,r.height)}}'],
    why: 'the tooltip anchor dj: the described title or row, else a rect spanning the group label row' },
  { item: 'shell-33', official: 'shared-18-D9aEQHpt.js#uj', binding: `${S18}#BP`,
    from: 'sha256:4486e65b4dde3cf67e3247d15cefb71d3404ce8cfb9f7f18cec4bcfc1b7d4b11',
    to: 'function BP(e,t,n,r,i){let a=jn(e);if(!a)return;let o=VPObservers.get(a);if(!o){let e=new Map;o={observer:new a.ResizeObserver(VPObserved.bind(void 0,e)),watches:e},VPObservers.set(a,o)}let{observer:s,watches:c}=o,l={label:e,readCutOff:n,readNearEnd:r,afterRead:i};for(let n of[e,t])c.set(n,l),s.observe(n);return()=>{for(let n of[e,t])c.delete(n),s.unobserve(n);e.removeAttribute("data-overflowing"),e.removeAttribute("data-near-end")}}',
    evidence: ['l={label:e,readCutOff:n,readNearEnd:r,afterRead:i};for(let n of[e,t])c.set(n,l),s.observe(n);return()=>{for(let n of[e,t])c.delete(n),s.unobserve(n);e.removeAttribute("data-overflowing"),e.removeAttribute("data-near-end")}',
      'new a.ResizeObserver(lj.bind(void 0,e)),watches:e}'],
    why: 'the label observer uj takes readNearEnd and clears data-near-end (tn → jn ownerWindow, its WeakMap cj → VPObservers)' },
  { item: 'shell-33', official: 'shared-18-D9aEQHpt.js#lj', binding: `${S18}#BP`, from: 'function BP(e,t,n,r,i){',
    to: 'var VPObservers=new WeakMap;function VPObserved(e,t){let n=new Map,r=new Set;for(let i of t){let t=e.get(i.target);if(t&&!n.has(t.label)){let e=t.readCutOff();n.set(t.label,e),e===!1&&t.readNearEnd()&&r.add(t.label)}}for(let n of new Set(t.map(t=>e.get(t.target))))n?.afterRead();for(let[e,t]of n)t!==null&&(e.toggleAttribute("data-overflowing",t),e.toggleAttribute("data-near-end",r.has(e)))}function BP(e,t,n,r,i){',
    evidence: ['let n=new Map,r=new Set;for(let i of t){let t=e.get(i.target);if(t&&!n.has(t.label)){let e=t.readCutOff();n.set(t.label,e),e===!1&&t.readNearEnd()&&r.add(t.label)}}for(let n of new Set(t.map(t=>e.get(t.target))))n?.afterRead();for(let[e,t]of n)t!==null&&(e.toggleAttribute("data-overflowing",t),e.toggleAttribute("data-near-end",r.has(e)))'],
    why: 'the observer callback lj sets data-near-end on a label that fits only while the decoration is not reserved (its registry is 6 cj = new WeakMap, VPObservers)' },
  { item: 'shell-33', official: 'shared-18-D9aEQHpt.js#nj', binding: `${S18}#NP`,
    from: '"group-data-[menu-open=true]:[mask-image:var(--df-hover-mask)]")', to: `"group-data-[menu-open=true]:[mask-image:var(--df-hover-mask)]",${NJ_ADDED})`,
    evidence: [`"group-data-[menu-open=true]:[mask-image:var(--df-hover-mask)]",${NJ_ADDED})`],
    why: 'the hover-mask triggers add a running Spinner button, a menu-at-rest row with an overflowing / near-end label, and the hub-rail jump hint row' },
  { item: 'shell-33', official: 'shared-18-D9aEQHpt.js#ij', binding: `${S18}#FP`,
    from: 'black_calc(100%_-_44px_-_var(--df-deco-extra,12px)),transparent_calc(100%_-_20px_-_var(--df-deco-extra,12px))',
    to: 'black_calc(100%_-_24px_-_var(--df-deco-clear,20px)_-_var(--df-deco-extra,12px)),transparent_calc(100%_-_var(--df-deco-clear,20px)_-_var(--df-deco-extra,12px))',
    evidence: ['[--df-hover-mask:linear-gradient(var(--df-fade-to,to_right),black_calc(100%_-_24px_-_var(--df-deco-clear,20px)_-_var(--df-deco-extra,12px)),transparent_calc(100%_-_var(--df-deco-clear,20px)_-_var(--df-deco-extra,12px)))]'],
    why: 'the wide hover mask reads --df-deco-clear (24px + clear + extra)' },
  { item: 'shell-33', official: FJ, binding: `${S18}#OP`,
    from: '"[mask-image:linear-gradient(var(--df-fade-to,to_right),black_calc(100%_-_44px_-_var(--df-deco-extra,12px)),transparent_calc(100%_-_20px_-_var(--df-deco-extra,12px)))]"',
    to: `"${WIDE_MASK_6}"`, evidence: [`"${WIDE_MASK_6}"`], why: 'the wide decorated mask (fj E) reads --df-deco-clear' },
  { item: 'shell-33', official: 'shared-18-D9aEQHpt.js#$A', binding: `${S18}#AP`,
    from: '"[:root:not([dir=rtl])_&:dir(rtl)]:ps-[calc(44px_+_var(--df-deco-extra,12px))]","[:root[dir=rtl]_&:dir(ltr)]:ps-[calc(44px_+_var(--df-deco-extra,12px))]"',
    to: BUTTONS_PS('--df-deco-clear'), evidence: [BUTTONS_PS('--df-deco-clear')], why: 'the wide RTL start padding is 24px + buttons-clear (else deco-clear) + deco-extra' },
  { item: 'shell-33', official: 'shared-18-D9aEQHpt.js#QA', binding: `${S18}#kP`,
    from: '"[:root:not([dir=rtl])_&:dir(rtl)]:ps-[calc(24px_+_var(--df-fade-clear,20px))]","[:root[dir=rtl]_&:dir(ltr)]:ps-[calc(24px_+_var(--df-fade-clear,20px))]"',
    to: BUTTONS_PS('--df-fade-clear'), evidence: [BUTTONS_PS('--df-fade-clear')], why: 'the RTL start padding reads --df-buttons-clear before --df-fade-clear' },
  { item: 'shell-33', official: 'shared-18-D9aEQHpt.js#tj', binding: `${S18}#MP`,
    from: '"[:root:not([dir=rtl])_&:dir(rtl)]:ps-[calc(24px_+_var(--df-fade-clear,20px))]","[:root[dir=rtl]_&:dir(ltr)]:ps-[calc(24px_+_var(--df-fade-clear,20px))]"',
    to: BUTTONS_PS('--df-fade-clear'), evidence: [`${BUTTONS_PS('--df-fade-clear')},"touch:`], why: 'the end-controls RTL start padding reads --df-buttons-clear before --df-fade-clear' },
  // shell-36 (r3-waveA): sidebar menu group order (4.16 shared-55 rM -> 6 shared-140 BE: adds machine & report, drops removeGroup).
  { item: 'shell-36', official: 'shared-140-Bovgbp0D.js#BE', binding: 'shared-55-BRv2XBP7.js#rM',
    from: '["new","open","edit","share","organize","settings","view","staff","panes","remove","removeGroup"]',
    to: '["new","open","edit","share","organize","settings","machine","view","staff","panes","report","remove"]',
    evidence: ['BE=["new","open","edit","share","organize","settings","machine","view","staff","panes","report","remove"]'],
    why: 'sidebar menu group order matches 6 shared-140#BE (adds machine after settings and report before remove, drops removeGroup)' },
  // shell-16 (r3-waveA): code-current-v4/sidebar-row-view.mjs (4.16 shared-18 dP/hP/RP -> 6 shared-18#BA/#WA/#oj).
  ...SHARED18_ROW_PORTS_416,
]);

// code-current (3.6556.2 scripts/extract-code-ui-current.mjs, prettier-formatted text): shell-36 menu group order
// (shared-46 EO -> 6 shared-140 BE) and shell-16 sidebar row body (shared-18 Ek/Ak/Xk -> 6 shared-18 BA/WA/oj).
const S18_V3 = 'shared-18-D3y8YMFN.js';
const CONTROLS_V3 = 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-has-[:focus-visible]:opacity-100 group-has-[:focus-visible]:pointer-events-auto touch:group-data-[touch-menu]:opacity-100 touch:group-data-[touch-menu]:pointer-events-auto';
export const codeCurrentV3Ports = await ports6([
  { item: 'shell-36', official: 'shared-140-Bovgbp0D.js#BE', binding: 'shared-46-BIbZBGFq.js#EO',
    from: '"settings",\n    "view",\n    "staff",\n    "panes",\n    "remove"',
    to: '"settings",\n    "machine",\n    "view",\n    "staff",\n    "panes",\n    "report",\n    "remove"',
    evidence: ['BE=["new","open","edit","share","organize","settings","machine","view","staff","panes","report","remove"]'],
    why: '3.6 sidebar menu group order matches 6 shared-140#BE (adds machine and report)' },
  { item: 'shell-16', official: BA, binding: `${S18_V3}#Ek`,
    from: '"w-full shrink-0 border-none text-start text-[length:var(--df-row-font)] text-secondary"',
    to: '"w-full shrink-0 border-none text-start text-[length:var(--df-row-font)] text-primary"',
    evidence: ['text-[length:var(--df-row-font)] text-primary'],
    why: '3.6 row base text-secondary -> text-primary' },
  { item: 'shell-16', official: BA, binding: `${S18_V3}#Ek`,
    from: '[&_.df-leading-slot]:text-secondary data-[selected=focused]',
    to: '[&_.df-leading-slot]:text-secondary [.km-list_&]:[&_.df-leading-slot]:text-primary data-[selected=focused]',
    evidence: ['[.km-list_&]:[&_.df-leading-slot]:text-primary'],
    why: '3.6 nav variant adds [.km-list_&]:[&_.df-leading-slot]:text-primary' },
  { item: 'shell-16', official: WA, binding: `${S18_V3}#Ak`,
    from: 'className: "df-leading-slot text-secondary",\n                        children: s,\n                      }),\n                    s\n                      ? Fe',
    to: 'className: "df-leading-slot text-secondary [.km-list_&]:text-primary",\n                        children: s,\n                      }),\n                    s\n                      ? Fe',
    evidence: ['className:"df-leading-slot text-secondary [.km-list_&]:text-primary"'],
    why: '3.6 editing row leading slot gains [.km-list_&]:text-primary' },
  { item: 'shell-16', official: WA, binding: `${S18_V3}#Ak`,
    from: 's &&\n                      m("span", {\n                        className: "df-leading-slot text-secondary",\n                        children: s,\n                      }),\n                    m("span", {\n                      "data-row-label": s ? "" : "iconless",',
    to: 'm("span", {\n                      "data-row-label": s ? "" : "iconless",',
    evidence: [':le?_(g,{children:[T("span",{"data-row-label":s?"":"iconless",'],
    why: '3.6 row label is first child; leading slot moves after it with order-first' },
  { item: 'shell-16', official: WA, binding: `${S18_V3}#Ak`,
    from: 'R !== void 0 &&\n                      m("span", {\n                        className: f(\n                          "shrink-0 flex items-center gap-1.5',
    to: 's &&\n                      m("span", {\n                        className: "df-leading-slot order-first text-secondary [.km-list_&]:text-primary",\n                        children: s,\n                      }),\n                    R !== void 0 &&\n                      m("span", {\n                        className: f(\n                          "shrink-0 flex items-center gap-1.5',
    evidence: ['className:"df-leading-slot order-first text-secondary [.km-list_&]:text-primary"'],
    why: '3.6 leading slot follows label in DOM order with order-first' },
  { item: 'shell-16', official: WA, binding: `${S18_V3}#Ak`,
    from: '        "hit-row-main",\n        bk,\n        "group",',
    to: `        "hit-row-main",\n        "${RING_6}",\n        "group",`,
    evidence: [`ce,RA,"hit-row-main","${RING_6}","group",n)`],
    why: '3.6 row without controls uses --cds-ring-focus-width focus shadow' },
  { item: 'shell-16', official: WA, binding: `${S18_V3}#Ak`,
    from: '      bk,\n      "hit-row-main rounded-[var(--df-radius-pill)] data-[selected=focused]:text-primary",\n      "touch:group-data-[touch-menu]:pe-[calc(var(--df-row-px)+var(--df-row-ctl)+4px)]",',
    to: `      "${RING_6}",\n      "hit-row-main rounded-[var(--df-radius-pill)]",\n      "touch:group-data-[touch-menu]:pe-[calc(var(--df-row-px)+var(--df-row-ctl)+4px)]",\n      "data-[beside-menu]:pe-[calc(var(--df-row-px)+var(--df-row-ctl)+var(--spacing))]",`,
    evidence: [`ce,"${RING_6}","hit-row-main rounded-[var(--df-radius-pill)]",${TOUCH_PE},${REST_PE},"data-[beside-menu]:pe-[calc(var(--df-row-px)+var(--df-row-ctl)+var(--spacing))]")`],
    why: '3.6 row with controls uses ring-focus-width, drops data-[selected=focused]:text-primary, adds data-[beside-menu] pe' },
  { item: 'shell-16', official: WA, binding: `${S18_V3}#Ak`,
    from: '"group-hover:opacity-0 group-has-[:focus-visible]:opacity-0"',
    to: `"${DECO_REST_6}"`,
    evidence: ['_e=te===null&&l===void 0'],
    why: '3.6 row decoration hides on Spinner and menu-at-rest' },
  { item: 'shell-16', official: WA, binding: `${S18_V3}#Ak`,
    from: `"${CONTROLS_V3}"`,
    to: `"${CONTROLS_6}"`,
    evidence: [`ft=u?"opacity-100":"${CONTROLS_6}"`],
    why: '3.6 controls stay visible on Spinner and data-menu-at-rest' },
  { item: 'shell-16', official: WA, binding: `${S18_V3}#Ak`,
    from: 'y("div", { className: $e, children: [z, et] })',
    to: 'y("div", { "data-row-controls": "", className: $e, children: [z, et] })',
    evidence: ['_("div",{"data-row-controls":"",className:pt,children:[te,mt]})'],
    why: '3.6 controls box carries data-row-controls' },
  { item: 'shell-16', official: WA, binding: `${S18_V3}#Ak`,
    from: '"data-touch-menu": We,\n          children: [c, Xe, Ze, tt],',
    to: '"data-touch-menu": We,\n          "data-menu-at-rest": (ce !== void 0 && !V && l != null && z === void 0) || void 0,\n          children: [c, Xe, Ze, tt],',
    evidence: ['be=he!==void 0&&!U&&l!=null&&te===void 0', '"data-action-at-rest":rt,"data-menu-at-rest":it,children:[ut,dt,ht]'],
    why: '3.6 selected non-multi-selected row with menu and no trailing action carries data-menu-at-rest' },
  { item: 'shell-16', official: 'shared-18-D9aEQHpt.js#oj', binding: `${S18_V3}#Xk`,
    from: '"group-hover:opacity-0 group-has-[:focus-visible]:opacity-0"',
    to: `"${DECO_REST_6}"`,
    evidence: [`t?"opacity-0":"${DECO_REST_6}"`],
    why: '3.6 wide decoration hides on Spinner and menu-at-rest' },
]);

// sessions-page-v4 (scripts/extract-sessions-page-v4.mjs, 4.16336.0 runSlicer): shell-22 (6 cbd6c85c8-DhJmjDyn.js#fh)
// and shell-23 (6 shared-1-uKWXuHc9.js#Op & c39a247c4-ZsTHCFoK.js#Wn).
export const sessionsPageV4Ports = await ports6([
  { item: 'shell-22', official: 'cbd6c85c8-DhJmjDyn.js#fh', binding: 'cbd6c85c8-CxDdK_2w.js#hm',
    from: 'dr.length===0?null:ii<dr.length?a(O,{ref:gr,variant:"secondary",className:$i,onClick:Y.selectAll,children:a(Z,{defaultMessage:"Select all",id:"94Fg25VD0N"})}):a(O,{ref:gr,variant:"secondary",className:$i,onClick:Y.clear,children:a(Z,{defaultMessage:"Deselect all",id:"Spd88Hdc8Z"})})',
    to: 'dr.length>0&&a(O,{ref:gr,variant:"secondary",className:$i,onClick:ii>=dr.length?Y.clear:Y.selectAll,children:o("span",{className:"grid justify-items-center",children:[a("span",{className:"[grid-area:1/1]",children:ii>=dr.length?a(Z,{defaultMessage:"Deselect all",id:"Spd88Hdc8Z"}):a(Z,{defaultMessage:"Select all",id:"94Fg25VD0N"})}),a("span",{"aria-hidden":!0,className:"invisible [grid-area:1/1]",children:ii>=dr.length?a(Z,{defaultMessage:"Select all",id:"94Fg25VD0N"}):a(Z,{defaultMessage:"Deselect all",id:"Spd88Hdc8Z"})})]})})',
    evidence: ['className:"grid justify-items-center"', 'className:"[grid-area:1/1]"', 'className:"invisible [grid-area:1/1]"'],
    why: 'Select all / Deselect all button stacks both labels in grid-area:1/1 so width never jumps' },
  { item: 'shell-22', official: 'cbd6c85c8-DhJmjDyn.js#fh', binding: 'cbd6c85c8-CxDdK_2w.js#hm',
    from: 'ha&&ya&&B!=="code"&&!p?a(O,{variant:"secondary",disabled:!0,"aria-hidden":!0,className:"invisible",children:a(Z,{defaultMessage:"Select",id:"kQAf2d9u+x"})}):null',
    to: 'ha&&ya&&B!=="code"&&!p?a(O,{variant:"secondary",disabled:!0,"aria-hidden":!0,className:"invisible",children:a(Z,{defaultMessage:"Select",id:"kQAf2d9u+x"})},"select-place"):null',
    evidence: ['className:"invisible",children:c(J,{defaultMessage:"Select",id:"kQAf2d9u+x"})},"select-place")'],
    why: 'key invisible loading Select placeholder as "select-place"' },
  { item: 'shell-22', official: 'cbd6c85c8-DhJmjDyn.js#fh', binding: 'cbd6c85c8-CxDdK_2w.js#hm',
    from: 'cs=Sa?"opacity-60 transition-opacity duration-fast delay-(--placeholder-reveal-delay)":void 0',
    to: 'cs=i("@container [&_tbody_tr]:scroll-mt-(--cds-page-header-scroll-offset)",Sa&&"opacity-60 transition-opacity duration-fast delay-(--placeholder-reveal-delay)")',
    evidence: ['d("@container [&_tbody_tr]:scroll-mt-(--cds-page-header-scroll-offset)",qs)'],
    why: 'list outer wrapper carries @container and tbody row scroll-mt offset' },
  { item: 'shell-22', official: 'cbd6c85c8-DhJmjDyn.js#fh', binding: 'cbd6c85c8-CxDdK_2w.js#hm',
    from: 'vo(ko.current,yo)',
    to: 'vo(ko.current,"focus-visible:outline-hidden focus-visible:shadow-focus")',
    evidence: ['nt(ds.current,"focus-visible:outline-hidden focus-visible:shadow-focus")'],
    why: 'focus fallback class uses focus-visible:outline-hidden focus-visible:shadow-focus' },
  { item: 'shell-22', official: 'cbd6c85c8-DhJmjDyn.js#fh', binding: 'cbd6c85c8-CxDdK_2w.js#hm',
    from: 'ba=dr.length>0;!ha&&(!va||ga?.stood!==ba)&&_a({on:B,stood:ba});',
    to: 'ba=dr.length>0;!ha&&(!va||ga?.stood!==ba)&&_a({on:B,stood:ba});let _nearest=va&&ha&&Xn.length===0&&K.length>0;d(()=>{_nearest&&ko.current?.scrollIntoView?.({block:"nearest"})},[_nearest]);',
    evidence: ['vr.current?.scrollIntoView({block:"nearest"})'],
    why: 'nearest scrollIntoView when settled empty view is loading' },
  { item: 'shell-22', official: 'cbd6c85c8-DhJmjDyn.js#fh', binding: 'cbd6c85c8-CxDdK_2w.js#hm',
    from: 'Na=tm(J4($,366,Oa,K,B,ja)?K4($,366,Oa,K,B,ja,{saysSearching:Oa,view:B,searchQuery:K,ended:ja}):$[370]),',
    to: 'Na=tm(J4($,366,Oa,K,B,ja)?K4($,366,Oa,K,B,ja,{saysSearching:Oa,view:B,searchQuery:K,ended:ja,searchStatus:ue.trim()===K?Ca?"failed":Ea&&!xa&&!ha?"answered":null:null}):$[370]),',
    evidence: ['wo=So?mo?"failed":go&&!fo&&!eo?"answered":null:null'],
    why: 'track failed / answered search result state' },
  { item: 'shell-23', official: 'shared-1-uKWXuHc9.js#Op', binding: 'shared-123-1Hc1RTKl.js#Ch',
    from: 'newChat:{defaultMessage:"New chat",id:"knhVwvlQOb"},',
    to: 'newChat:{defaultMessage:"New chat",id:"knhVwvlQOb"},includesDocument:{defaultMessage:"Includes a document",id:"AkF9xmR4uH"},',
    evidence: ['includesDocument:{defaultMessage:"Includes a document",id:"AkF9xmR4uH"}'],
    why: 'add includesDocument message to sidebarListMessages' },
  { item: 'shell-23', official: 'shared-1-uKWXuHc9.js#Op', binding: 'shared-123-1Hc1RTKl.js#Ch',
    from: 'bulkDeleteFailed:{defaultMessage:"{count, plural, one {# session} other {# sessions}} couldn\\u2019t be deleted. Try again.",id:"cdKrSLjePJ"},',
    to: 'bulkDeleteFailed:{defaultMessage:"{count, plural, one {# session} other {# sessions}} couldn\\u2019t be deleted. Try again.",id:"cdKrSLjePJ"},bulkNothingLeft:{defaultMessage:"Nothing was {kind, select, archive {archived} other {deleted}}: those sessions moved or changed after you opened the menu.",id:"u7JcXASb2l"},',
    evidence: ['bulkNothingLeft:{defaultMessage:"Nothing was {kind, select, archive {archived} other {deleted}}: those sessions moved or changed after you opened the menu.",id:"u7JcXASb2l"}'],
    why: 'add bulkNothingLeft message to sidebarListMessages' },
  { item: 'shell-23', official: 'shared-1-uKWXuHc9.js#Op', binding: 'shared-123-1Hc1RTKl.js#Ch',
    from: 'undo:{defaultMessage:"Undo",id:"JkS37H8PlA"}})',
    to: 'undo:{defaultMessage:"Undo",id:"JkS37H8PlA"},hiddenSection:{defaultMessage:"Hidden",id:"VvJ4nU1dhF"}})',
    evidence: ['hiddenSection:{defaultMessage:"Hidden",id:"VvJ4nU1dhF"}'],
    why: 'add hiddenSection ("Hidden") message to sidebarListMessages' },
  { item: 'shell-23', official: 'c39a247c4-ZsTHCFoK.js#Wn', binding: 'c39a247c4-BgnGWMne.js#$t',
    from: 'id:"72nFwMY5yl"}})',
    to: 'id:"72nFwMY5yl"},archiveTitle:{defaultMessage:"Archive {count, plural, one {# session} other {# sessions}}?",id:"3v72ZHbsZt"},archiveConfirm:{defaultMessage:"Archive {count, plural, one {# session} other {# sessions}}",id:"ujYofhlyjl"}})',
    evidence: ['archiveTitle:{defaultMessage:"Archive {count, plural, one {# session} other {# sessions}}?",id:"3v72ZHbsZt"}', 'archiveConfirm:{defaultMessage:"Archive {count, plural, one {# session} other {# sessions}}",id:"ujYofhlyjl"}'],
    why: 'add plural archiveTitle and archiveConfirm messages to sidebarBulkModelMessages' },
]);
