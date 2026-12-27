// Shell lane (OpenClaude 0.3 → claude.ai web-live build 482626c0a9, 2026-12-19): cited live changes ported onto the
// 4.16336.0 / 3.6556.2 slices of the frame, sidebar, titlebar, chat-header, and chat/cowork home via portsLive() /
// liveText() (scripts/official-live-ports.mjs). Each port names the live declaration (`official`: '<live chunk>#<local>'),
// checks verbatim `evidence` substrings against that raw minified declaration, and is merged after shell-6-ports.mjs
// (mergeRewrites) so existing 6.28899.6 provenance remains intact while cds-core stays on 4.16336.0.
//
// CSS safety rule: OpenClaude loads precompiled 4.16 stylesheets (no Tailwind build step; verified by
// tests/style-compatibility-zero.test.mjs). Every Tailwind utility class emitted here has been verified to exist in
// app/public/assets/v1/*.css; live-only utilities not yet in 4.16 CSS are recorded in
// analysis/chat-cowork-live-482626-20261219/shell/shared-edits.md instead of emitting unresolved classes.
// Nothing here executes official code; it only reads the frozen live snapshot.
import { portsLive, liveText } from './official-live-ports.mjs';

const S22 = 'shared-22-BACJUrcb.js';
const S19 = 'shared-19-UalAfDtn.js';
const S21 = 'shared-21-CuohtEoj.js';
const S140 = 'shared-140-DfG6VwpK.js';
const S20 = 'shared-20-DUEo90UF.js';
const S18 = 'shared-18-Cfqwgjc5.js';
const S57 = 'shared-57-grpFrBWt.js';
const S23 = 'shared-23-BRmsPtuN.js';
const S55 = 'shared-55-BRv2XBP7.js';
const CE26 = 'ce266b9be-DwMu7QWG.js';

// 1. frame-sidebar (scripts/extract-frame-sidebar-v4.mjs)
// Note: SH-02 (AccountTray Code settings gear qL) is intentionally kept per coordinator ruling (Code-only footer control).
export const frameSidebarLivePorts = await portsLive([
  {
    item: 'SH-01',
    official: 'shared-1-BMaGObLZ.js#k0',
    binding: `${S22}#vB`,
    from: 'className:"pointer-events-none absolute start-0 top-0 size-px","aria-hidden":!0',
    to: 'className:"pointer-events-none absolute start-0 top-0 -z-1 size-px","aria-hidden":!0',
    evidence: ['"pointer-events-none absolute start-0 top-0 -z-1 size-px"'],
    why: 'main.dframe-content trailing sentinel adds -z-1',
  },
  {
    item: 'SH-03',
    official: 'shared-62-CUnRpVYC.js#lev',
    binding: `${S19}#QF`,
    from: 'className:"df-user-menu-caret shrink-0 text-[color:var(--muted-as-secondary,var(--cds-text-muted))]"',
    to: 'className:"df-user-menu-caret shrink-0 text-secondary"',
    evidence: ['"df-user-menu-caret shrink-0 text-secondary"'],
    why: 'AccountTrigger caret uses text-secondary token',
  },
  {
    item: 'SH-03',
    official: 'shared-62-CUnRpVYC.js#lev',
    binding: `${S19}#QF`,
    from: 'className:"df-footer-suffix-text text-[color:var(--muted-as-secondary,var(--cds-text-muted))]"',
    to: 'className:"df-footer-suffix-text text-secondary"',
    evidence: ['"df-footer-suffix-text text-secondary"'],
    why: 'AccountTrigger separator dot uses text-secondary token',
  },
  {
    item: 'SH-03',
    official: 'shared-62-CUnRpVYC.js#lev',
    binding: `${S19}#QF`,
    from: 'className:"df-footer-suffix-text min-w-0 whitespace-nowrap text-[color:var(--muted-as-secondary,var(--cds-text-muted))]"',
    to: 'className:"df-footer-suffix-text min-w-0 whitespace-nowrap text-secondary"',
    evidence: ['"df-footer-suffix-text min-w-0 whitespace-nowrap text-secondary"'],
    why: 'AccountTrigger plan suffix uses text-secondary token',
  },
  {
    item: 'SH-03',
    official: 'shared-62-CUnRpVYC.js#lev',
    binding: `${S19}#QF`,
    from: 'bg-[var(--df-web-sidebar-bg,var(--df-sidebar-bg))] p-0.5 forced-color-adjust-none forced-colors:bg-[Canvas]',
    to: 'bg-[var(--df-web-sidebar-bg,var(--df-sidebar-bg))] p-0.5',
    evidence: ['bg-[var(--df-web-sidebar-bg,var(--df-sidebar-bg))] p-0.5"'],
    why: 'AccountTrigger pending-invite avatar badge drops forced-color-adjust-none forced-colors:bg-[Canvas]',
  },
  {
    item: 'SH-04',
    official: 'shared-62-CUnRpVYC.js#gk',
    binding: `${S21}#x_`,
    from: '"data-compact-mode-switcher":!0,"data-chorus-callout":"pills",className:"flex"',
    to: '"data-compact-mode-switcher":!0,className:"flex"',
    evidence: ['"data-compact-mode-switcher":!0,className:"flex"'],
    why: 'ModeSwitcher drops retired data-chorus-callout="pills"',
  },
  {
    item: 'SH-04',
    official: 'shared-62-CUnRpVYC.js#xi',
    binding: `${S21}#v_`,
    from: 'l(ce,{segments:_,value:o,onChange:a,size:s,tooltipSide:"bottom","aria-label":y})',
    to: 'l(ce,{segments:_,value:o,onChange:a,size:s,fullWidth:!0,tooltipSide:"bottom","aria-label":y})',
    evidence: ['fullWidth:!0,thumbPosition:a,tooltipSide:"bottom"'],
    why: 'ModeSwitcher SegmentedControl passes fullWidth: true (activateOnFocus blocked by cds-core 4.16)',
  },
  {
    item: 'SH-05',
    official: 'shared-497-CuSEJJDm.js#ln',
    binding: `${S140}#za`,
    from: '+(n?58:30)+',
    to: '+30+',
    evidence: ['16+t+30+64+(n?70:0)'],
    why: 'sidebarTitleRowMinWidth drops obsolete hasTitlebarSearch 58px branch',
  },
]);

// 2. titlebar (scripts/extract-titlebar-v4.mjs)
export const titlebarLivePorts = await portsLive([
  {
    item: 'SH-13',
    official: 'shared-950-Cj1Cn6mz.js#Bg',
    binding: `${S20}#uv`,
    from: 'o("div",{className:x,children:[E,M]})',
    to: 'o("div",{"data-history-buttons":"",className:x,children:[E,M]})',
    evidence: ['"data-history-buttons":""'],
    why: 'HistoryNavButtons wrapper carries data-history-buttons attribute',
  },
]);

// 3. titlebar-frame (scripts/extract-titlebar-frame-v4.mjs)
export const titlebarFrameLivePorts = await portsLive([
  {
    item: 'SH-14',
    official: 'shared-62-CUnRpVYC.js#Le8',
    binding: `${S20}#s_`,
    from: 'i("div",{className:v?"flex min-w-0 items-center ps-md":"contents",children:f})',
    to: 'i("div",{"data-static-title":"",className:v?"flex min-w-0 items-center ps-md":"contents",children:f})',
    evidence: ['"data-static-title":""'],
    why: 'TitlebarRow staticTitle wrapper carries data-static-title attribute',
  },
]);

// 4. chat-header (scripts/extract-chat-header-v4.mjs)
export const chatHeaderLivePorts = await portsLive([
  {
    item: 'SH-15',
    official: 'shared-950-Cj1Cn6mz.js#sg',
    binding: `${S20}#Xw`,
    from: 'className:"flex items-center gap-2 text-bg-000"',
    to: 'className:"flex items-center gap-2 text-on-primary"',
    evidence: ['"flex items-center gap-2 text-on-primary"'],
    why: 'DesktopTopBarRow incognito label uses text-on-primary token',
  },
  {
    item: 'SH-16',
    official: 'shared-62-CUnRpVYC.js#b6',
    binding: `${S20}#Ix`,
    from: 'tooltip:!1,className:_,"aria-label":f,disabled:p,onClick:n',
    to: 'tooltip:!1,className:_,"aria-label":f,"data-incognito-ghost":t?void 0:"",disabled:p,onClick:n',
    evidence: ['"data-incognito-ghost":p'],
    why: 'IncognitoToggle button directly carries data-incognito-ghost when disabled',
  },
  {
    item: 'SH-16',
    official: 'shared-950-Cj1Cn6mz.js#kg',
    binding: `${S20}#Zw`,
    from: 'if(n||!(s||r)||!r)return null;',
    to: 'if(n||!(s||r))return null;',
    evidence: ['if(r||!(u||s))return null;'],
    why: 'TopBarIncognitoToggle drops the !r guard so it can render Use incognito on /new as well as Exit incognito',
  },
]);

// 5. home-chat-cowork (scripts/extract-home-v4.mjs) — combines SH-17..SH-20 and cowork-home §5.1 handoff.
export const homeLivePortImports = Object.freeze({
  [S23]: {
    _CdsBtn: {
      file: 'shared-frame-CJdE5Ria.js',
      alias: 'Id',
      why: 'web-live-482626c0a9 shared-790-CFWbgdtS.js#gg: Clear active and Show more/less use CdsButton',
    },
  },
});

export const homeLivePorts = await portsLive([
  {
    item: 'SH-17',
    official: 'shared-790-CFWbgdtS.js#dy',
    binding: `${S23}#dw`,
    from: 'emptyFallback:y?null:d(cw,{standalone:!0})',
    to: 'emptyFallback:y?null:d(cw,{})',
    evidence: ['emptyFallback:r?null:K(di,{})'],
    why: 'CoworkHome passes emptyFallback ChorusCoworkSuggestions without standalone: true',
  },
  {
    item: 'SH-17',
    official: 'shared-790-CFWbgdtS.js#gg',
    binding: `${S23}#QC`,
    from: 'ye("w-full max-w-2xl mt-4 space-y-8",n)',
    to: 'ye("flex w-full max-w-2xl flex-col gap-8 mt-4",n)',
    evidence: ['"flex w-full max-w-2xl flex-col gap-8 mt-4"'],
    why: 'CoworkTaskList outer wrapper switches from space-y-8 to flex-col gap-8',
  },
  {
    item: 'SH-17',
    official: 'shared-790-CFWbgdtS.js#gg',
    binding: `${S23}#QC`,
    from: 'className:"flex items-center justify-between mb-2 px-2"',
    to: 'className:"flex min-h-6 items-center justify-between mb-1 px-2"',
    evidence: ['"flex min-h-6 items-center justify-between mb-1 px-2"'],
    why: 'CoworkTaskList active header row uses min-h-6 and mb-1',
  },
  {
    item: 'SH-17',
    official: 'shared-790-CFWbgdtS.js#hu',
    binding: `${S23}#QC`,
    from: 'className:"text-caption-regular text-muted-as-secondary"',
    to: 'className:"text-caption-regular text-secondary"',
    evidence: ['"text-caption-regular text-secondary"'],
    why: 'CoworkTaskList active section heading uses text-secondary',
  },
  {
    item: 'SH-17',
    official: 'shared-790-CFWbgdtS.js#gg',
    binding: `${S23}#QC`,
    from: 'd("button",{onClick:F,className:"text-xs text-muted-control hover:text-secondary-control transition-colors",children:d(Y,{defaultMessage:"Clear active",id:"0QF5AZ1ArL"})})',
    to: 'd(_CdsBtn,{variant:"ghost",size:"xs",flush:"end",onClick:F,children:d(Y,{defaultMessage:"Clear active",id:"0QF5AZ1ArL"})})',
    evidence: ['K(tw,{variant:"ghost",size:"xs",flush:"end",onClick:D,children:I(C,"Clear active","0QF5AZ")})'],
    why: 'CoworkTaskList Clear active button uses ghost xs CdsButton with flush="end"',
  },
  {
    item: 'SH-17',
    official: 'shared-790-CFWbgdtS.js#gg',
    binding: `${S23}#QC`,
    from: 't<R.length-1&&d("hr",{className:"border-t-0.5 mx-2 transition-opacity"})',
    to: 't<R.length-1&&d("hr",{className:"border-t mx-2 transition-opacity"})',
    evidence: ['className:"border-t mx-2 transition-opacity"'],
    why: 'CoworkTaskList active task divider uses border-t',
  },
  {
    item: 'SH-17',
    official: 'shared-790-CFWbgdtS.js#gg',
    binding: `${S23}#QC`,
    from: 'd("button",{onClick:N,className:"px-2 pt-2 pb-4 text-xs text-text-500/80 hover:text-primary transition",children:f?d(Y,{defaultMessage:"Show less",id:"qyJtWyZ0yt"}):d(Y,{defaultMessage:"Show more",id:"aWpBzjCXKS"})})',
    to: 'd(_CdsBtn,{variant:"ghost",size:"xs",className:"mt-1 mb-3 text-secondary",onClick:N,children:f?d(Y,{defaultMessage:"Show less",id:"qyJtWyZ0yt"}):d(Y,{defaultMessage:"Show more",id:"aWpBzjCXKS"})})',
    evidence: ['variant:"ghost",size:"xs",className:"mt-1 mb-3 text-secondary"'],
    why: 'CoworkTaskList active Show more/less uses ghost xs CdsButton with mt-1 mb-3 text-secondary',
  },
  {
    item: 'SH-17',
    official: 'shared-790-CFWbgdtS.js#gg',
    binding: `${S23}#QC`,
    from: 'x?d(Y,{defaultMessage:"Scheduled tasks",id:"sy7vzf+1SO"}):d(Y,{defaultMessage:"Scheduled",id:"cc+3C6KB4m"})',
    to: 'd(Y,{defaultMessage:"Scheduled tasks",id:"sy7vzf+1SO"})',
    evidence: ['Se("h3","text-caption-regular text-secondary",I(C,"Scheduled tasks","sy7vzf+1SO"))'],
    why: 'CoworkTaskList scheduled heading unconditionally reads "Scheduled tasks"',
  },
  {
    item: 'SH-17',
    official: 'shared-790-CFWbgdtS.js#gg',
    binding: `${S23}#QC`,
    from: 'e.enabled?d(pe,{name:"Clock",size:"md",className:"text-muted-as-secondary"}):d(pe,{name:"Pause",size:"md",className:"text-muted-as-secondary"})',
    to: 'e.enabled?d(pe,{name:"Clock",size:"md",className:"text-secondary"}):d(pe,{name:"Pause",size:"md",className:"text-secondary"})',
    evidence: ['e.enabled?K(tO,{name:"Clock",size:"md",className:"text-secondary"}):K(tO,{name:"Pause",size:"md",className:"text-secondary"})'],
    why: 'CoworkTaskList scheduled row Clock/Pause icons use text-secondary',
  },
  {
    item: 'SH-17',
    official: 'shared-790-CFWbgdtS.js#gg',
    binding: `${S23}#QC`,
    from: 'className:"text-caption text-muted-as-secondary"',
    to: 'className:"text-caption text-secondary"',
    evidence: ['Se("span","text-caption text-secondary"'],
    why: 'CoworkTaskList scheduled row subtitle uses text-secondary',
  },
  {
    item: 'SH-17',
    official: 'shared-790-CFWbgdtS.js#gg',
    binding: `${S23}#QC`,
    from: 'd(pe,{name:"CaretRight",size:"md",className:"invisible text-muted-as-secondary group-hover:visible"})',
    to: 'd(pe,{name:"CaretRight",size:"md",className:"invisible text-secondary group-hover:visible"})',
    evidence: ['K(tO,{name:"CaretRight",size:"md",className:"invisible text-secondary group-hover:visible"})'],
    why: 'CoworkTaskList scheduled row CaretRight icon uses text-secondary',
  },
  {
    item: 'SH-17',
    official: 'shared-790-CFWbgdtS.js#gg',
    binding: `${S23}#QC`,
    from: 't<B.length-1&&d("hr",{className:"border-t-0.5 mx-2 transition-opacity"})',
    to: 't<B.length-1&&d("hr",{className:"border-t mx-2 transition-opacity"})',
    evidence: ['className:"border-t mx-2 transition-opacity"'],
    why: 'CoworkTaskList scheduled task divider uses border-t',
  },
  {
    item: 'SH-17',
    official: 'shared-790-CFWbgdtS.js#gg',
    binding: `${S23}#QC`,
    from: 'd("button",{onClick:P,className:"px-2 pt-2 pb-4 text-xs text-text-500/80 hover:text-primary transition",children:h?d(Y,{defaultMessage:"Show less",id:"qyJtWyZ0yt"}):d(Y,{defaultMessage:"Show more",id:"aWpBzjCXKS"})})',
    to: 'd(_CdsBtn,{variant:"ghost",size:"xs",className:"mt-1 mb-3 text-secondary",onClick:P,children:h?d(Y,{defaultMessage:"Show less",id:"qyJtWyZ0yt"}):d(Y,{defaultMessage:"Show more",id:"aWpBzjCXKS"})})',
    evidence: ['variant:"ghost",size:"xs",className:"mt-1 mb-3 text-secondary"'],
    why: 'CoworkTaskList scheduled Show more/less uses ghost xs CdsButton with mt-1 mb-3 text-secondary',
  },
  {
    item: 'SH-17',
    official: 'shared-100-DoU6pOSf.js#xeA',
    binding: `${S55}#$S`,
    from: 'a(Dt,{href:D,onClick:R,"aria-labelledby":`${_rid}-status ${_rid}-title ${_rid}-star ${_rid}-time`,className:"absolute inset-0 rounded-lg -outline-offset-2"})',
    to: 'a(Dt,{href:D,onClick:R,"data-row-link":"","aria-labelledby":`${_rid}-status ${_rid}-title ${_rid}-star ${_rid}-time`,className:"absolute inset-0 rounded-lg -outline-offset-2"})',
    evidence: ['"data-row-link":""'],
    why: 'CoworkTaskRow overlay link carries data-row-link',
  },
  {
    item: 'SH-17',
    official: 'shared-100-DoU6pOSf.js#xeA',
    binding: `${S55}#$S`,
    from: 'a(J,{name:"Pin",size:"md",className:"text-muted-as-secondary",alt:_pinAlt})',
    to: 'a(J,{name:"Pin",size:"md",className:"text-secondary",alt:_pinAlt})',
    evidence: ['name:"Pin",size:"md",className:"text-secondary",alt:c'],
    why: 'CoworkTaskRow Pin icon uses text-secondary',
  },
  {
    item: 'SH-17',
    official: 'shared-100-DoU6pOSf.js#xeA',
    binding: `${S55}#$S`,
    from: 'a(J,{id:`${_rid}-star`,name:"StarFilled",alt:_pinAlt,"aria-hidden":!0,size:"sm",className:"text-muted-as-secondary"})',
    to: 'a(J,{id:`${_rid}-star`,name:"StarFilled",alt:_pinAlt,"aria-hidden":!0,size:"sm",className:"text-secondary"})',
    evidence: ['name:"StarFilled"', 'className:"text-secondary"'],
    why: 'CoworkTaskRow StarFilled icon uses text-secondary',
  },
  {
    item: 'SH-17',
    official: 'shared-100-DoU6pOSf.js#xeA',
    binding: `${S55}#$S`,
    from: 'a(J,{name:"Clock",size:"sm",className:"text-muted-as-secondary"})',
    to: 'a(J,{name:"Clock",size:"sm",className:"text-secondary"})',
    evidence: ['name:"Clock",size:"sm",className:"text-secondary"'],
    why: 'CoworkTaskRow Clock icon uses text-secondary',
  },
  {
    item: 'SH-17',
    official: 'shared-100-DoU6pOSf.js#xeA',
    binding: `${S55}#$S`,
    from: 'className:"text-caption text-muted-as-secondary"',
    to: 'className:"text-caption text-secondary"',
    evidence: ['text-caption text-secondary'],
    why: 'CoworkTaskRow metadata subtitle uses text-secondary',
  },
  {
    item: 'SH-17',
    official: 'shared-100-DoU6pOSf.js#xeA',
    binding: `${S55}#$S`,
    from: 'className:"pointer-events-none shrink-0 text-caption text-muted-as-secondary opacity-0 first-letter:capitalize group-hover:opacity-100 group-focus-within:opacity-100 @max-3xs:basis-full @max-3xs:ps-9 @max-3xs:opacity-100"',
    to: 'className:"pointer-events-none shrink-0 text-caption text-secondary opacity-0 first-letter:capitalize group-hover:opacity-100 group-focus-within:opacity-100 @max-3xs:basis-full @max-3xs:ps-9 @max-3xs:opacity-100"',
    evidence: ['pointer-events-none shrink-0 text-caption text-secondary opacity-0'],
    why: 'CoworkTaskRow compact time uses text-secondary',
  },
  {
    item: 'SH-17',
    official: 'shared-140-DfwBEzO_.js#_a',
    binding: `${S18}#LF`,
    from: '"text-[color:var(--muted-as-secondary,var(--cds-text-muted))] opacity-80 contrast-more:opacity-100"',
    to: '"text-secondary opacity-80 contrast-more:opacity-100"',
    evidence: ['"text-secondary opacity-80 contrast-more:opacity-100"'],
    why: 'Archive status glyph uses text-secondary token',
  },
  {
    item: 'SH-18',
    official: 'shared-971-D55nihPN.js#sw',
    binding: `${S23}#lx`,
    from: 'p("div",{className:x,style:S,children:[C,E]},v)',
    to: 'p("div",{"data-greeting-line":"",className:x,style:S,children:[C,E]},v)',
    evidence: ['"data-greeting-line":""'],
    why: 'HomeGreeting inner greeting line carries data-greeting-line',
  },
  {
    item: 'SH-18',
    official: 'shared-971-D55nihPN.js#sw',
    binding: `${S23}#lx`,
    from: 'd("div",{className:"w-full flex items-end justify-center",style:b,children:O})',
    to: 'd("div",{"data-greeting-seat":"",className:"w-full flex items-end justify-center",style:b,children:O})',
    evidence: ['"data-greeting-seat":""'],
    why: 'HomeGreeting outer seat container carries data-greeting-seat',
  },
  {
    item: 'SH-19',
    official: 'ce266b9be-Cgb2b6SF.js#me',
    binding: `${CE26}#Le`,
    from: 'i("div",{className:Z,children:[Q,Ze]})',
    to: 'i("div",{"data-own-content":"",className:Z,children:[Q,Ze]})',
    evidence: ['"data-own-content":""'],
    why: 'ChorusCoworkSuggestions root container carries data-own-content',
  },
  {
    item: 'SH-19',
    official: 'ce266b9be-Cgb2b6SF.js#me',
    binding: `${CE26}#Le`,
    from: 'n("text-caption text-muted-as-secondary mb-2",y)',
    to: 'n("text-caption text-secondary mb-2",y)',
    evidence: ['"text-caption text-secondary mb-2 px-5"'],
    why: 'ChorusCoworkSuggestions Ideas heading uses text-secondary',
  },
  {
    item: 'SH-19',
    official: 'ce266b9be-Cgb2b6SF.js#me',
    binding: `${CE26}#Le`,
    from: 'className:"grid w-7 shrink-0 place-items-center text-muted-as-secondary"',
    to: 'className:"grid w-7 shrink-0 place-items-center text-secondary"',
    evidence: ['text-secondary'],
    why: 'ChorusCoworkSuggestions fallback icon uses text-secondary',
  },
  // chat-cowork-live-482626-20261224 (SH-19 follow-up): dw passes no `standalone` (SH-17), so the list's own arm carries the live
  // spacing; the trailing tag is a plain hidden-until-hover label (no fade box), shown at every width but max-sm.
  {
    item: 'SH-19',
    official: 'ce266b9be-Cgb2b6SF.js#me',
    binding: `${CE26}#Le`,
    from: '!g&&i("span",{className:n("absolute inset-y-0 flex items-center gap-1.5 text-caption text-muted-as-secondary opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100",ee),children:[r("span",{"aria-hidden":!0,className:n("absolute inset-y-0 -start-8 rounded-e-lg [&:where(:root[dir=rtl]_:dir(rtl))]:[--ideas-fade-to:to_left]",_),style:{background:"linear-gradient(var(--ideas-fade-to, to right), transparent, var(--cds-fill-ghost-hover) 2rem), linear-gradient(var(--ideas-fade-to, to right), transparent, var(--cds-surface-1) 2rem)"}}),r("span",{className:"relative flex items-center gap-1.5",children:c(o.surface)})]})',
    to: 'r("span",{className:"text-caption text-secondary opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-sm:hidden",children:c(o.surface)})',
    evidence: ['p("span","text-caption text-secondary opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-sm:hidden",l(s,"Cowork","+MH0Vd"))'],
    why: 'ChorusCoworkSuggestions trailing Cowork tag is a plain text-secondary label without the fade box',
  },
  {
    item: 'SH-19',
    official: 'ce266b9be-Cgb2b6SF.js#me',
    binding: `${CE26}#Le`,
    from: 'h=o?"py-2 ps-5 pe-2":"px-2 py-2",ee=o?"end-5":"end-2",_=o?"-end-5":"-end-2",v=o&&"pt-4";',
    to: 'h="px-5 py-2 max-sm:pe-2",v="pt-4";',
    evidence: ['"w-full pt-4"', '"group flex w-full items-center gap-4 rounded-lg px-5 py-2 text-start hover:bg-fill-ghost-hover max-sm:pe-2"'],
    why: 'ChorusCoworkSuggestions list keeps pt-4 and px-5 rows (max-sm:pe-2) with no standalone arm',
  },
  {
    item: 'SH-19',
    official: 'ce266b9be-Cgb2b6SF.js#me',
    binding: `${CE26}#Le`,
    from: 'let y=o?"px-5":"px-2",',
    to: 'let y="px-5",',
    evidence: ['"text-caption text-secondary mb-2 px-5"'],
    why: 'ChorusCoworkSuggestions Ideas heading is px-5',
  },
  {
    item: 'SH-19',
    official: 'ce266b9be-Cgb2b6SF.js#me',
    binding: `${CE26}#Le`,
    from: '"group relative flex w-full items-center gap-4 rounded-lg text-start hover:bg-fill-ghost-hover"',
    to: '"group flex w-full items-center gap-4 rounded-lg text-start hover:bg-fill-ghost-hover"',
    evidence: ['"group flex w-full items-center gap-4 rounded-lg px-5 py-2 text-start hover:bg-fill-ghost-hover max-sm:pe-2"'],
    why: 'ChorusCoworkSuggestions row is not a positioning box',
  },
  {
    item: 'SH-19',
    official: 'ce266b9be-Cgb2b6SF.js#X',
    binding: `${CE26}#Le`,
    from: '"grid size-8 shrink-0 place-items-center [&_svg]:h-8 [&_svg]:w-8"',
    to: '"grid size-8 shrink-0 place-items-center drop-shadow-xs [&_svg]:h-8 [&_svg]:w-8"',
    evidence: ['"size-8 shrink-0 drop-shadow-xs"'],
    why: 'the idea picture carries drop-shadow-xs (on the 4.16 picture box: same alpha, same shadow)',
  },
  {
    item: 'SH-19',
    official: 'c95789da1-CYextnjQ.js#mr',
    binding: 'c05c7c31d-CsbIKKsT.js#t',
    from: 'textStroke:`light-dark(${e}, var(--cds-text-secondary))`',
    to: 'textStroke:"var(--cds-text-secondary)"',
    why: 'idea picture text strokes use text-secondary in both themes',
  },
  // SH-17 / SH-18 follow-ups: the utilities these classes need are in src/live-482626-utilities.css since 2026-12-19.
  {
    item: 'SH-17',
    official: 'shared-100-DoU6pOSf.js#xeA',
    binding: `${S55}#$S`,
    from: 'before:mx-1 before:text-text-500/50',
    to: 'before:mx-1 before:text-secondary',
    why: 'CoworkTaskRow metadata dot uses text-secondary',
  },
  {
    item: 'SH-17',
    official: 'shared-790-CFWbgdtS.js#dy',
    binding: `${S23}#dw`,
    from: 'ye("mt-4 first:mt-0",w,C)',
    to: 'ye("mt-4 first:mt-0 [[data-make-room]:not(:first-child)>&]:mt-4",w,C)',
    evidence: ['"mt-4 first:mt-0 [[data-make-room]:not(:first-child)>&]:mt-4"'],
    why: 'CoworkHome setup card keeps its mt-4 inside a make-room band that is not first',
  },
  {
    item: 'SH-18',
    official: 'shared-971-D55nihPN.js#sw',
    binding: `${S23}#lx`,
    from: '"font-heading min-h-[65px] flex items-end justify-center"',
    to: '"font-voice text-page-title font-medium min-h-[65px] flex items-end justify-center"',
    why: 'HomeGreeting agent-route title uses the voice page title',
  },
]);

// Verify live literal updates applied to home-chat-cowork/new-page-column.mjs & new-page-card-slot.mjs (SH-20).
export async function verifyHomeLiveLiterals() {
  await liveText(
    'shared-160-Dzkxqkyf.js',
    [
      '"relative flex flex-col items-center gap-y-6 max-sm:!px-1 md:px-14"',
      '"max-md:!pt-0"',
      'dock:[position:var(--new-page-band-position,sticky)]',
    ],
    'SH-20',
  );
}

// 6. sidebar-resize (scripts/extract-sidebar-resize.mjs — matches Prettier-formatted declarations)
export const sidebarResizeLivePorts = await portsLive([
  {
    item: 'SH-10',
    official: 'shared-497-CuSEJJDm.js#yc',
    binding: 'shared-21-R7LldJ05.js#Sz',
    from: `            shortcut: "cmd+b",
            detail: w,`,
    to: `            shortcut: void 0,
            detail: void 0,`,
    evidence: ['c9(i2,{...r,side:l,onBorder:!0'],
    why: 'SidebarResizeHandle drops the retired Drag to resize tooltip copy and shortcut (adapter passes through child ref with key h preserved)',
  },
  {
    item: 'SH-10',
    official: 'c5fbdc8eb-r6qGNZyF.js#p',
    binding: 'c44d00c7f-Cr1FDL2F.js#Ir',
    from: `  return J5($, 9, t.side, d, f, p, g)
    ? I5(
        $,
        9,
        n(M, {
          side: u,
          trackCursorAxis: "y",
          hoverable: !1,
          content: d,
          shortcut: f,
          detail: p,
          children: g,
        }),
        t.side,
        d,
        f,
        p,
        g,
      )
    : $[14];`,
    to: '  return g;',
    evidence: ['i(u,{...e,onBorder:a,growsToward:t,"aria-label":n,grab:s,className:o,style:r})'],
    why: 'DiffTreeResizeHandle drops the retired Drag to resize tooltip wrapper',
  },
]);

// 7. sidebar-hover-card (scripts/extract-sidebar-hover-card.mjs)
export const sidebarHoverCardLivePorts = await portsLive([
  {
    item: 'SH-09',
    official: 'shared-22-BhXy0FbR.js#Sm',
    binding: 'shared-20-mUr7IqZY.js#QO',
    from: 'Fe=l?"epitaxy-root break-words [--preview-card-min-w:440px] [--preview-card-max-w:440px] !px-0 !py-0":"epitaxy-root break-words [--preview-card-min-w:340px] [--preview-card-max-w:340px]"',
    to: 'Fe=l?"epitaxy-root w-[440px] break-words [--preview-card-max-w:min(440px,var(--available-width))] !px-0 !py-0":"epitaxy-root w-[340px] break-words [--preview-card-max-w:min(340px,var(--available-width))]"',
    evidence: [
      'epitaxy-root w-[440px]',
      '[--preview-card-max-w:min(440px,var(--available-width))]',
      'epitaxy-root w-[340px] break-words [--preview-card-max-w:min(340px,var(--available-width))]',
    ],
    why: 'SidebarSessionHoverCard uses w-[440px]/w-[340px] and --preview-card-max-w clamped to --available-width',
  },
  {
    item: 'SH-09',
    official: 'ca0409d7c-B2Hjfs_l.js#Y',
    binding: 'ca0409d7c-D6PQXChO.js#U',
    from: 'className:"text-body text-muted-as-secondary"',
    to: 'className:"text-body text-secondary"',
    evidence: ['U("span","text-body text-secondary",t)'],
    why: 'AwaitingHoverCardBody fallback note uses text-secondary',
  },
  {
    item: 'SH-09',
    official: 'ca0409d7c-B2Hjfs_l.js#pn',
    binding: 'ca0409d7c-D6PQXChO.js#ye',
    from: 'className:"py-0.75 wrap-anywhere"',
    to: 'className:"py-0.75 wrap-anywhere [unicode-bidi:plaintext]"',
    evidence: ['py-0.75 wrap-anywhere [unicode-bidi:plaintext]'],
    why: 'AwaitingHoverCardBody question option adds [unicode-bidi:plaintext]',
  },
  {
    item: 'SH-09',
    official: 'ca0409d7c-B2Hjfs_l.js#pn',
    binding: 'ca0409d7c-D6PQXChO.js#ye',
    from: 'className:"text-footnote text-muted-as-secondary"',
    to: 'className:"text-footnote text-secondary"',
    evidence: ['U("span","text-footnote text-secondary"'],
    why: 'AwaitingHoverCardBody question footnote uses text-secondary',
  },
  {
    item: 'SH-09',
    official: 'ca0409d7c-B2Hjfs_l.js#hn',
    binding: 'ca0409d7c-D6PQXChO.js#q',
    from: 'className:"text-footnote text-muted-as-secondary"',
    to: 'className:"text-footnote text-secondary"',
    evidence: ['U("span","text-footnote text-secondary",H(G,"Open the session to approve","JNrKHz"))'],
    why: 'AwaitingHoverCardBody plan approval hint uses text-secondary',
  },
  {
    item: 'SH-09',
    official: 'ca0409d7c-B2Hjfs_l.js#Q',
    binding: 'ca0409d7c-D6PQXChO.js#Q',
    from: 'r("span",{className:"text-muted-as-secondary",children:t})',
    to: 'r("span",{className:"text-secondary",children:t})',
    evidence: ['U("span","text-secondary",t)'],
    why: 'AwaitingHoverCardBody eyebrow uses text-secondary',
  },
  {
    item: 'SH-09',
    official: 'ca0409d7c-B2Hjfs_l.js#Q',
    binding: 'ca0409d7c-D6PQXChO.js#Q',
    from: 'r("span",{"aria-hidden":!0,className:"text-muted-as-secondary",children:" \\u00B7 "})',
    to: 'r("span",{"aria-hidden":!0,className:"text-secondary",children:" \\u00B7 "})',
    evidence: ['className:"text-secondary",children:" \\u00B7 "'],
    why: 'AwaitingHoverCardBody eyebrow separator dot uses text-secondary',
  },
]);

// 8. sidebar-sections (scripts/extract-sidebar-sections.mjs — matches Prettier-formatted declarations)
export const sidebarSectionsLivePorts = await portsLive([
  {
    item: 'SH-12',
    official: 'shared-140-DfwBEzO_.js#jO',
    binding: 'shared-18-D3y8YMFN.js#lA',
    from: 'font-normal font-header text-muted [:where(.dframe-sidebar)_&]:text-primary',
    to: 'font-normal font-header text-secondary [:where(.dframe-sidebar)_&]:text-primary',
    evidence: ['text-secondary [:where(.dframe-sidebar)_&]:text-primary'],
    why: 'SidebarGroupLabel uses text-secondary token',
  },
  {
    item: 'SH-12',
    official: 'shared-140-DfwBEzO_.js#jO',
    binding: 'shared-18-D3y8YMFN.js#lA',
    from: '"data-group-caret":"stays"',
    to: '"data-group-caret":""',
    evidence: ['"data-group-caret":""'],
    why: 'SidebarGroupLabel disclosure caret uses empty string data-group-caret',
  },
]);

// 9. sidebar-routines (scripts/extract-sidebar-routines.mjs)
export const sidebarRoutinesLivePorts = await portsLive([
  {
    item: 'SH-11',
    official: 'shared-198-CXIEAdie.js#yu',
    binding: 'shared-21-R7LldJ05.js#y3',
    from: 'className:"text-muted","data-testid":"routine-row-clock"',
    to: 'className:"text-secondary","data-testid":"routine-row-clock"',
    evidence: ['className:"text-secondary","data-testid":"routine-row-clock"'],
    why: 'Sidebar routine row trailing clock glyph uses text-secondary token',
  },
]);

// 10. frame-sidebar-nav (scripts/extract-frame-sidebar-nav.mjs)
export const frameSidebarNavLivePorts = await portsLive([
  {
    item: 'SH-06',
    official: 'shared-140-DfwBEzO_.js#jO',
    binding: `${S18}#rF`,
    from: 'font-normal font-header text-muted [:where(.dframe-sidebar)_&]:text-primary',
    to: 'font-normal font-header text-secondary [:where(.dframe-sidebar)_&]:text-primary',
    evidence: ['text-secondary [:where(.dframe-sidebar)_&]:text-primary'],
    why: 'SidebarGroupLabel in nav-body uses text-secondary token',
  },
  {
    item: 'SH-06',
    official: 'shared-140-DfwBEzO_.js#jO',
    binding: `${S18}#rF`,
    from: '"data-group-caret":"stays"',
    to: '"data-group-caret":""',
    evidence: ['"data-group-caret":""'],
    why: 'SidebarGroupLabel in nav-body uses empty string data-group-caret',
  },
  {
    item: 'SH-06',
    official: 'shared-140-DfwBEzO_.js#_a',
    binding: `${S18}#LF`,
    from: '"text-[color:var(--muted-as-secondary,var(--cds-text-muted))] opacity-80"',
    to: '"text-secondary opacity-80 contrast-more:opacity-100"',
    evidence: ['"text-secondary opacity-80 contrast-more:opacity-100"'],
    why: 'Archive status glyph in nav-body uses text-secondary and contrast-more:opacity-100',
  },
  {
    item: 'SH-07',
    official: 'shared-161-DwvD24cK.js#fb',
    binding: `${S22}#$M`,
    from: 'o("span",{className:"text-muted",children:c})',
    to: 'o("span",{className:"text-secondary",children:c})',
    evidence: ['L("span","text-secondary",e)'],
    why: 'View all sidebar row uses text-secondary token',
  },
  {
    item: 'SH-07',
    official: 'shared-161-DwvD24cK.js#V3',
    binding: `${S57}#mk`,
    from: '"shrink-0 text-muted opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100 touch:opacity-100"',
    to: '"shrink-0 text-secondary opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100 touch:opacity-100"',
    evidence: ['"shrink-0 text-secondary opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100 touch:opacity-100"'],
    why: 'External link ArrowUpRight icon uses text-secondary token',
  },
  {
    item: 'SH-07',
    official: 'shared-198-CXIEAdie.js#yy',
    binding: `${S22}#ET`,
    from: 'text-caption text-[color:var(--muted-as-secondary,var(--cds-text-muted))]',
    to: 'text-caption text-secondary',
    evidence: ['pe-[var(--df-row-px)] text-caption text-secondary"'],
    why: 'SessionBucket empty drag hint uses text-secondary token',
  },
  {
    item: 'SH-07',
    official: 'shared-198-CXIEAdie.js#x_',
    binding: `${S57}#VA`,
    from: 'text-footnote text-[color:var(--muted-as-secondary,var(--cds-text-muted))]',
    to: 'text-footnote text-secondary',
    evidence: ['"Sessions you start will show up here."'],
    why: 'Sidebar empty sessions line uses text-secondary token',
  },
  {
    item: 'SH-08',
    official: 'shared-198-CXIEAdie.js#tv',
    binding: `${S22}#wD`,
    from: '{defaultMessage:"Delete all ({count})",id:"9v9gP5PFw/",values:{count:ue.length}}',
    to: '{defaultMessage:"Delete all sessions ({count})",id:"kD8v3h",values:{count:ue.length}}',
    evidence: ['"Delete all sessions ({count})","kD8v3h"'],
    why: 'Bulk older-sessions menu action copy aligned to "Delete all sessions ({count})"',
  },
  {
    item: 'SH-08',
    official: 'shared-198-CXIEAdie.js#tv',
    binding: `${S22}#CD`,
    from: 'olderDeleteConfirmButton:{defaultMessage:"Delete all",id:"1L8nF4zVoa"}',
    to: 'olderDeleteConfirmButton:{defaultMessage:"Delete all sessions",id:"fs9XMz"}',
    evidence: ['"Delete all sessions","fs9XMz"'],
    why: 'Bulk older-sessions delete confirm label aligned to "Delete all sessions"',
  },
  {
    item: 'SH-09',
    official: 'shared-22-BhXy0FbR.js#Sm',
    binding: `${S20}#UP`,
    from: 'Me=l?"epitaxy-root break-words [--preview-card-min-w:440px] [--preview-card-max-w:440px] !px-0 !py-0":"epitaxy-root break-words [--preview-card-min-w:340px] [--preview-card-max-w:340px]"',
    to: 'Me=l?"epitaxy-root w-[440px] break-words [--preview-card-max-w:min(440px,var(--available-width))] !px-0 !py-0":"epitaxy-root w-[340px] break-words [--preview-card-max-w:min(340px,var(--available-width))]"',
    evidence: [
      'epitaxy-root w-[440px]',
      '[--preview-card-max-w:min(440px,var(--available-width))]',
      'epitaxy-root w-[340px] break-words [--preview-card-max-w:min(340px,var(--available-width))]',
    ],
    why: 'Nav-body hover card uses w-[440px]/w-[340px] and --preview-card-max-w clamped to --available-width',
  },
]);
