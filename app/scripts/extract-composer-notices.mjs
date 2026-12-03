// Code composer notices (W14-code lane global, TR-H8 / shared-10): the notice stack above the 3.6556.2 Code composer,
// sliced from the official chunk without executing it (decision D0: own generator, own output folder
// src/generated/composer-notices, own scripts/verify-gen-composer-notices.mjs). The machinery is the working line's
// runSlicer (scripts/extract-working-line.mjs; see its header for how a closure is resolved: host adapters,
// vendor-frame React, view-tabs public names, linked areas, listed chunks).
//
//   composer-notices.mjs  shared-26 RM (exported Wr; data-cds="ChatComposerNotices"): the stack the Code session's
//                         notice region mounts (cc43287c9 Rde `p("div", { …{[Tr]: "", [du]: ""}, className: Nl,
//                         children: p(Os, { items: c, onDismiss: l }) })`). Each item is {key, content, dismissible,
//                         skipEnter}; a "banner" content is FM's CDS Banner (tone warning / neutral, role none, the
//                         composer calibration OM, "@container", the action and link as secondary CDS Buttons, the
//                         Dismiss ghost button); any other content renders itself (`p.render({ leaving })`). Entering
//                         and leaving items reveal / collapse (shared-1 Dd / Od), a leaving one stays for 300 ms, and
//                         the list is one polite live region (role status, aria-live polite, aria-atomic false).
//                         RM's helpers TM / EM / SM validate and filter the items (a banner needs a non-blank string
//                         copy; a malformed action, link or auxiliary is dropped).
//   shared-1.mjs          the composer dock's pieces RM / FM read: the masked-fade check yd (_d over the dock context,
//                         which code-composer slices), the reveal classes Dd / Od / kd / Ad, the dock attributes.
//   code-notice-slots.mjs W14-code r6 sleep lane: c227f4d5e's Code notice slot table — cI (the provider cc43287c9 Ide
//                         mounts as ID: register / unregister / setRegionMounted, `{notice: dI(t, n), early:
//                         !a.current}`), uI (a slot's registration hook; lI reports the slot's analytics id nI[e] to the
//                         visible-zone registry), tI / eI (the "inside the Code notice region" flag Ide provides as ete),
//                         mI (HD: the entries and setRegionMounted Rde reads), rI (VE: the slot order Rde lists them in),
//                         dI / fI (a per-opening entry stamped with the session it opened in); pY (Wm: a band's tail notice
//                         on the scope store), uY (the tail's pick: sleepNotice ?? refusalFallbackNotice ?? keepAwakeNotice
//                         ?? newerModelNotice) and lY (zm: the turn-tail telemetry placement wO reads).
//   code-band-row.mjs     shared-6 kT (c73f45bc3 rn): the band row c73f45bc3 e_ draws — shared-26 kM (ChatComposerBand, the
//                         CDS Banner with OM's calibration, exported from composer-notices.mjs) around an aria-atomic span
//                         with the caller's words class; a leaving row's dismiss is shared-0 nz (a no-op).
// Host stand-ins (src/source-code-notice-adapters.jsx): shared-1 wE (the session scope's hidden flag: never hidden here)
// and shared-2 RX (the visible-zone registry: nothing reads it here, D17).
//
// Linked, not sliced again (D1): shared-26 io (ChatComposerLayoutContext) and shared-1 hd / Sd (the dock context and
// group attribute) are code-composer's (OM reads io's startInset, _d reads hd); shared-frame Dn (the latest-callback
// hook) is code-composer's useOptionalEventCallback; shared-frame Mh (the reduced-motion hook RM reads to skip the
// exit hold) is session-rail-kit's useReducedMotion.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as v3 from './official-3.6556.2.mjs';
import { runSlicer } from './extract-working-line.mjs';
import { ports6 } from './official-6-ports.mjs';

const root = path.resolve(import.meta.dirname, '..');
const S26 = 'shared-26-CGuBxVt9.js', S1 = 'shared-1-BJhqMmkf.js';

const adapters = {
  'shared-1-BJhqMmkf.js': { Cc: { name: 'useSessionScopeHidden', local: 'wE', features: ['return ss(x(yE), CE);'] } },
  'shared-2-TF8v67kg.js': { Ai: { name: 'useVisibleZoneKeys', local: 'RX', features: ['let t = { key: r, zone: e };'] } },
};
const modules = [
  { target: 'composer-notices.mjs', source: S26,
    exports: { RM: 'ChatComposerNotices', kM: 'ChatComposerBand' },
    features: {
      RM: ['"data-cds": "ChatComposerNotices"', 'role: "status",', '"aria-live": "polite",', '"aria-atomic": "false",', 'setTimeout(() => {', '}, 300);'],
    } },
  { target: 'shared-1.mjs', source: S1 },
  { target: 'code-notice-slots.mjs', source: 'c227f4d5e-B-FYKrwT.js',
    exports: { cI: 'CodeNoticeSlotsProvider', uI: 'useCodeNoticeSlot', tI: 'useInCodeNoticeRegion', eI: 'CodeNoticeRegionContext', mI: 'useCodeNoticeSlotEntries',
      rI: 'CODE_NOTICE_SLOT_ORDER', pY: 'useScopeStoreNotice', lY: 'TURN_TAIL_NOTICE_PLACEMENT', uY: 'tailSessionNotice' } },
  { target: 'code-band-row.mjs', source: 'shared-6-sd9jbJqs.js', exports: { kT: 'CodeBandRow' } },
  // (W14-code r6 gen-final-6, D1: shared-0 nz, the leaving row's no-op dismiss, is files-changes' noop.mjs, linked below;
  // this area's own shared-0.mjs copy is gone.)
];

// Original text the host follows but does not import (prettier form of the named top-level declaration).
const callSites = [
  { source: 'cc43287c9-Me-M2ucD.js', binding: 'Rde', role: 'The Code session mounts the stack in a dock-group div (shared-1 Sd "data-cds-dock-group", shared-6 yd "data-code-column-notices") with shared-6 bd\'s "-mb-1.5 compact:-mb-1.5 comfortable:-mb-2" (host: source-session-notices.jsx SourceSessionNotices)',
    features: ['p("div", { ref: a, ...u, className: Nl, children: p(Os, { items: c, onDismiss: l }) })', 'key: P7(t, r.id),', 'dismissible: r.onDismiss !== void 0 && r.dismissible,'] },
  { source: S26, binding: 'FM', role: 'A banner item: CDS Banner tone warning / neutral, role none, OM calibration, "@container", secondary CDS Button action and link, Dismiss when dismissible',
    features: ['let e = p.tone === "warning" ? "warning" : "neutral",', 'variant: "secondary",', 'className: "@container",', 'p.render({ leaving: i })'] },
];

export const COMPOSER_NOTICES = {
  name: 'composer notices', generator: 'extract-composer-notices.mjs', output: path.join(root, 'src/generated/composer-notices'),
  adapterModule: '../../source-code-notice-adapters.jsx', adapterFile: 'src/source-code-notice-adapters.jsx', adapters, modules, callSites,
  linkedAreas: [
    // W14-code r8 R8DC-01 (D1): the Cowork Scheduled page (extract-cowork-scheduled.mjs) slices shared-1 gd / vd (the dock
    // start-inset context, which no Code component provides, and its reader) and bd / kd / Ad (the dock card attribute and
    // classes) and exports every binding it holds; linked from there, not sliced again. Listed first, so code-composer
    // (below) keeps answering for the dock contexts both hold (shared-1 hd / Sd).
    // Not linked: cowork-scheduled's shared-26 module. Its OM / kM read that area's own copy of shared-26 io (the composer
    // layout context), not code-composer's ChatComposerLayoutContext the Code composer provides, so the band's calibration
    // would lose the composer's startInset; shared-26 DM / OM / kM stay sliced here over code-composer's io.
    { area: 'cowork-scheduled', modules: ['shared-1-BJhqMmkf.mjs'] },
    { area: 'code-composer', modules: ['chat-composer-layout.mjs', 'chat-composer-dock.mjs', 'chat-composer-frame.mjs'] },
    { area: 'session-rail-kit', modules: ['window-actions.mjs'] },
    { area: 'files-changes', modules: ['noop.mjs'] },
  ],
  referenceVersion: v3.referenceVersion, referenceSnapshot: v3.referenceSnapshot, source: v3.ionSource, vendor: { [v3.vendorFrame]: v3.reactAliases },
};
// composer-20 (claude-6.28899.6-1to1-20261130 composer r2-fix2, FIDELITY POLICY 3: ported with citation). This area stays a
// 3.6556.2 cut (its provenance says so); the reviewed 6.28899.6 changes to the stack and its card are reproduced as exact-once
// runSlicer rewrites of the 3.6556.2 declarations (ports6 checks each 6.28899.6 fragment against the cited declaration):
//   shared-26-HtKWSjuR.js mw (3.6556.2 RM): the stack is `group/notices w-full outline-none`, has no tabIndex, carries
//     `data-cds-landing-label` (the CDS label "notices", lw `{learnMore, notices: "Notices"}`), and its polite live region
//     draws the group's focus-visible ring (`relative after:… group-focus-visible/notices:after:shadow-focus …`). mw's
//     slots are reproduced as mw numbers them (J9(50), the label at 29, the classes at 31 …); RM's local `D` (an effect's
//     deps, which shadowed the module's CDS-label hook) is renamed `de` so the stack can read that hook.
//   iw / aw / ow (3.6556.2 AM / jM): focus that a leaving card held lands on the stack through iw: tabindex -1, role group
//     and aria-label from data-cds-landing-label while it has focus (removed on blur / the next focusin), instead of a
//     permanently focusable stack. iw is emitted verbatim after jM as noticesLandFocus.
//   dw (3.6556.2 FM): a leaving dismissible banner keeps its Dismiss button (uw, a no-op, emitted after FM as
//     noticeLeavingDismiss) instead of dropping it; the action's `busy` passes a boolean through (undefined otherwise);
//     the masked-dock card paints bg-ground (was bg-page) in both the fade-top and the dock-masked classes.
// The Code notice region (cc43287c9 EXe `On("__gb__100087145", !0)`, its slot table c8d7a2567 z_ and Xy's parked draft
// notice) is not served by this host (host-growthbook.mjs): the 3P desktop draws no region, so the slot order is unchanged.
const S26_6 = 'shared-26-HtKWSjuR.js', C8D_6 = 'c8d7a2567-B7Y7deuv.js', C8F_6 = 'c8f4a9082-BnxaLu9t.js', C227_3 = 'c227f4d5e-B-FYKrwT.js';
const MASKED_6 = "in-data-cds-dock-masked:relative in-data-cds-dock-masked:z-0 in-data-cds-dock-masked:bg-ground in-data-cds-dock-masked:before:pointer-events-none in-data-cds-dock-masked:before:absolute in-data-cds-dock-masked:before:inset-x-0 in-data-cds-dock-masked:before:bottom-full in-data-cds-dock-masked:before:-z-[1] in-data-cds-dock-masked:before:h-10 in-data-cds-dock-masked:before:content-[''] in-data-cds-dock-masked:before:page-fade-b-soft";
const STATUS_6 = "relative after:pointer-events-none after:absolute after:inset-x-0 after:top-0 after:bottom-[var(--cds-gap-xs)] after:rounded-composer after:content-[''] group-focus-visible/notices:after:z-[1] group-focus-visible/notices:after:shadow-focus group-focus-visible/notices:after:outline-hidden";
const LAND_6 = 'let t=e.ownerDocument,n=()=>{t.activeElement!==e&&(e.removeEventListener("blur",n),t.removeEventListener("focusin",n),e.removeAttribute("role"),e.removeAttribute("aria-label"),e.removeAttribute("tabindex"))};e.setAttribute("tabindex","-1"),e.setAttribute("role","group"),e.setAttribute("aria-label",e.getAttribute("data-cds-landing-label")??""),e.addEventListener("blur",n),t.addEventListener("focusin",n),e.focus({preventScroll:!0}),n()';
const RM3 = `${S26}#RM`, FM3 = `${S26}#FM`;
async function composerNoticesPorts6() {
  return ports6([
    { item: 'composer-20', official: `${S26_6}#lw`, binding: `${S26}#PM`, from: 'PM={learnMore:"Learn more"}', to: 'PM={learnMore:"Learn more",notices:"Notices"}',
      evidence: ['lw={learnMore:"Learn more",notices:"Notices"}'], why: 'the stack\'s landing label default' },
    { item: 'composer-20', official: `${S26_6}#mw`, binding: RM3, from: 'let $=J9(47),', to: 'let $=J9(50),', evidence: ['let $=J9(50),'], why: 'mw\'s slot count' },
    { item: 'composer-20', official: `${S26_6}#mw`, binding: RM3, from: 'm=j(),h=J1($,0,n)', to: 'm=j(),noticesLabel=D("notices",PM.notices),h=J1($,0,n)',
      evidence: ['p=me(),g=H("notices",lw.notices),_=J1($,0,n)'], why: 'the stack reads its landing label' },
    { item: 'composer-20', official: `${S26_6}#mw`, binding: RM3,
      from: 'D,O;J1($,14,T)?(O=()=>{if(T==="[]")return;let e=setTimeout(()=>{b(HM)},300);return()=>clearTimeout(e)},D=[T],K2($,14,T,D,O)):(D=$[15],O=$[16]),y(O,D);',
      to: 'de,O;J1($,14,T)?(O=()=>{if(T==="[]")return;let e=setTimeout(()=>{b(HM)},300);return()=>clearTimeout(e)},de=[T],K2($,14,T,de,O)):(de=$[15],O=$[16]),y(O,de);',
      evidence: ['D,O;J1($,14,E)?(O=()=>{if(E==="[]")return;let e=setTimeout(()=>{x(vw)},300);return()=>clearTimeout(e)},D=[E],K2($,14,E,D,O)):(D=$[15],O=$[16]),h(O,D);'],
      why: 'unchanged effect; its deps local no longer shadows the label hook' },
    { item: 'composer-20', official: `${S26_6}#mw`, binding: RM3,
      from: 'let V=J0($,28)?K0($,28,{[Rt]:""}):$[28],H=J1($,29,c)?K1($,29,c,k("w-full",c)):$[30],te;if(J4($,31,p,f,r,x)){let e=J3($,36,p,f,r)?K3($,36,p,f,r,(e,t)=>d(FM,{notice:e.notice,masked:f,fadeTop:!p&&t===0,exiting:e.exiting,onExited:C,onDismiss:r},e.notice.key)):$[39];te=x.map(e),K4($,31,p,f,r,x,te)}else te=$[35];let U=J1($,40,te)?K1($,40,te,d("div",{role:"status","aria-live":"polite","aria-atomic":"false",children:te})):$[41];return J4($,42,t,H,U,l)?K4($,42,t,H,U,l,d("div",{ref:t,"data-cds":"ChatComposerNotices",...V,tabIndex:-1,className:H,"data-testid":l,children:U})):$[46]',
      to: `let V=J0($,28)?K0($,28,{[Rt]:""}):$[28],noticesLanding=J1($,29,noticesLabel)?K1($,29,noticesLabel,{"data-cds-landing-label":noticesLabel}):$[30],H=J1($,31,c)?K1($,31,c,k("group/notices w-full outline-none",c)):$[32],te;if(J4($,33,p,f,r,x)){let e=J3($,38,p,f,r)?K3($,38,p,f,r,(e,t)=>d(FM,{notice:e.notice,masked:f,fadeTop:!p&&t===0,exiting:e.exiting,onExited:C,onDismiss:r},e.notice.key)):$[41];te=x.map(e),K4($,33,p,f,r,x,te)}else te=$[37];let U=J1($,42,te)?K1($,42,te,d("div",{role:"status","aria-live":"polite","aria-atomic":"false",className:${JSON.stringify(STATUS_6)},children:te})):$[43];return J5($,44,t,noticesLanding,H,U,l)?K5($,44,t,noticesLanding,H,U,l,d("div",{ref:t,"data-cds":"ChatComposerNotices",...V,...noticesLanding,className:H,"data-testid":l,children:U})):$[49]`,
      evidence: ['z=J1($,29,g)?K1($,29,g,{"data-cds-landing-label":g}):$[30],B=J1($,31,c)?K1($,31,c,ue("group/notices w-full outline-none",c)):$[32],V;if(J4($,33,f,d,r,S))',
        `l("div",{role:"status","aria-live":"polite","aria-atomic":"false",className:${JSON.stringify(STATUS_6)},children:V})):$[43]`,
        'return J5($,44,t,z,B,ne,u)?K5($,44,t,z,B,ne,u,l("div",{ref:t,"data-cds":"ChatComposerNotices",...te,...z,className:B,"data-testid":u,children:ne})):$[49]'],
      why: 'landing label attribute, group/notices outline-none classes, no tabIndex, the live region\'s focus-visible ring' },
    { item: 'composer-20', official: `${S26_6}#aw`, binding: `${S26}#AM`,
      from: '(e.contains(r)||t&&(r===null||r===n.body))&&MM(e)?.focus({preventScroll:!0})}', to: 'if(e.contains(r)||t&&(r===null||r===n.body)){let t=MM(e);t!==null&&noticesLandFocus(t)}}',
      evidence: ['if(e.contains(r)||t&&(r===null||r===n.body)){let t=sw(e);t!==null&&iw(t)}}'], why: 'focus a leaving card held lands on the stack (iw)' },
    { item: 'composer-20', official: `${S26_6}#ow`, binding: `${S26}#jM`,
      from: '&&n.focus({preventScroll:!0})})}', to: '&&noticesLandFocus(n)})}', evidence: ['&&iw(n)})}'], why: 'focus a removed card held lands on the stack (iw)' },
    { item: 'composer-20', official: `${S26_6}#iw`, binding: `${S26}#jM`,
      from: '!e.isConnected&&n?.isConnected===!0&&(r===null||r===t.body)&&noticesLandFocus(n)})}', to: `!e.isConnected&&n?.isConnected===!0&&(r===null||r===t.body)&&noticesLandFocus(n)})}function noticesLandFocus(e){${LAND_6}}`,
      evidence: [LAND_6], why: 'iw, verbatim: a transient tabindex -1 / role group / aria-label landing on the stack' },
    { item: 'composer-20', official: `${S26_6}#dw`, binding: FM3,
      from: 'a=o!==void 0&&!i&&t.dismissible!==!1,l=J3($,5,t.key,o,a)?I3($,5,o!==void 0&&a?()=>o(t.key):void 0,t.key,o,a):$[8]',
      to: 'a=o===void 0||t.dismissible===!1?0:i?1:2,l=J3($,5,t.key,o,a)?I3($,5,a===0?void 0:a===1?noticeLeavingDismiss:()=>o(t.key),t.key,o,a):$[8]',
      evidence: ['c===void 0||t.dismissible===!1?void 0:o?uw:()=>c(t.key)'], why: 'a leaving dismissible banner keeps a no-op Dismiss (one memo, keyed on the same three facts)' },
    { item: 'composer-20', official: `${S26_6}#dw`, binding: FM3, from: 'busy:n.busy===!0,', to: 'busy:typeof n.busy=="boolean"?n.busy:void 0,',
      evidence: ['busy:typeof r.busy=="boolean"?r.busy:void 0,'], why: 'the action\'s busy passes a boolean through' },
    { item: 'composer-20', official: `${S26_6}#dw`, binding: FM3, from: 'L=f&&"relative z-0 bg-page"', to: 'L=f&&"relative z-0 bg-ground"',
      evidence: ['P=f&&"relative z-0 bg-ground"'], why: 'the fade-top card paints bg-ground' },
    { item: 'composer-20', official: `${S26_6}#dw`, binding: FM3, from: 'l(Gt,I,qt,L,R)', to: `l(Gt,I,${JSON.stringify(MASKED_6)},L,R)`,
      evidence: [`p("pb-[var(--cds-gap-xs)]",N,${JSON.stringify(MASKED_6)},P,F)`], why: 'the dock-masked card paints bg-ground' },
    { item: 'composer-20', official: `${S26_6}#uw`, binding: FM3, from: 'children:[V,E]})):$[53]}', to: 'children:[V,E]})):$[53]}function noticeLeavingDismiss(){}',
      evidence: ['function uw(){}'], why: 'uw, verbatim: the leaving banner\'s no-op Dismiss' },
    { item: 'composer-20', official: `${C8F_6}#e`, binding: `${C227_3}#nI`,
      from: 'nI={ops:"code_ops_warning",paused:"code_paused_session",environment:"code_environment_status",acorn:"code_acorn",credits:"code_credits_required_info",effort:"code_max_effort_warning",workflow:"code_workflow_size_warning",limit:"code_usage_limit",refusal:"code_refusal_fallback",sleep:"code_sleep_interruption",keptAwake:"code_keep_awake",bridge:"code_offline_bridge",hostSandbox:"code_host_sandbox_warning",repository:"code_repository_review",credentialNudge:"code_credential_nudge"}',
      to: 'nI={ops:"code_ops_warning",accountNotice:"code_account_notice",paused:"code_paused_session",environment:"code_environment_status",acorn:"code_acorn",credits:"code_credits_required_info",workflow:"code_workflow_size_warning",eagerCookie:"code_eager_cookie",limit:"code_usage_limit",tokenLimit:"code_token_limit",refusal:"code_refusal_fallback",sleep:"code_sleep_interruption",keptAwake:"code_keep_awake",bridge:"code_offline_bridge",hostSandbox:"code_host_sandbox_warning",repository:"code_repository_review",credentialNudge:"code_credential_nudge"}',
      evidence: ['e={ops:"code_ops_warning",accountNotice:"code_account_notice",paused:"code_paused_session",environment:"code_environment_status",acorn:"code_acorn",credits:"code_credits_required_info",workflow:"code_workflow_size_warning",eagerCookie:"code_eager_cookie",limit:"code_usage_limit",tokenLimit:"code_token_limit",refusal:"code_refusal_fallback",sleep:"code_sleep_interruption",keptAwake:"code_keep_awake",bridge:"code_offline_bridge",hostSandbox:"code_host_sandbox_warning",repository:"code_repository_review",credentialNudge:"code_credential_nudge"}'],
      why: '6.28899.6 17-slot analytics map (drops effort, adds accountNotice/eagerCookie/tokenLimit)' },
    { item: 'composer-20', official: `${C8D_6}#z_`, binding: `${C227_3}#rI`,
      from: 'rI=["ops","paused","environment","acorn","credits","effort","workflow","limit","refusal","sleep","keptAwake","bridge","hostSandbox","repository","credentialNudge"]',
      to: 'rI=["ops","accountNotice","paused","environment","acorn","credits","workflow","eagerCookie","limit","tokenLimit","refusal","sleep","keptAwake","bridge","hostSandbox","repository","credentialNudge"]',
      evidence: ['z_=["ops","accountNotice","paused","environment","acorn","credits","workflow","eagerCookie","limit","tokenLimit","refusal","sleep","keptAwake","bridge","hostSandbox","repository","credentialNudge"]'],
      why: '6.28899.6 z_ 17-slot order (drops effort, adds accountNotice/eagerCookie/tokenLimit)' },
    { item: 'composer-20', official: `${C8D_6}#Jy`, binding: `${C227_3}#uY`,
      from: 'function uY({sleepNotice:e,refusalFallbackNotice:t,keepAwakeNotice:n,newerModelNotice:r}){return e??t??n??r??void 0}',
      to: 'function uY({sleepNotice:e,pausedNotice:p,refusalFallbackNotice:t,keepAwakeNotice:n,movedModelNotice:m,newerModelNotice:r}){return e??p??t??n??m??r??void 0}',
      evidence: ['function Jy({sleepNotice:e,pausedNotice:t,keepAwakeNotice:n,movedModelNotice:r,newerModelNotice:i}){return e??t??n??r??i??void 0}'],
      why: '6.28899.6 Jy tail notice selector adds pausedNotice and movedModelNotice' },
    { item: 'composer-20', official: `${C8D_6}#Xy`, binding: `${C227_3}#fY`,
      from: 'function fY(e,t){switch(e){case"sleepNotice":return{sleepNotice:t};case"refusalFallbackNotice":return{refusalFallbackNotice:t};case"keepAwakeNotice":return{keepAwakeNotice:t};case"newerModelNotice":return{newerModelNotice:t}}}',
      to: 'function fY(e,t){switch(e){case"sleepNotice":return{sleepNotice:t};case"pausedNotice":return{pausedNotice:t};case"refusalFallbackNotice":return{refusalFallbackNotice:t};case"keepAwakeNotice":return{keepAwakeNotice:t};case"movedModelNotice":return{movedModelNotice:t};case"newerModelNotice":return{newerModelNotice:t}}}',
      evidence: ['case"pausedNotice":return{pausedNotice:t};', 'case"movedModelNotice":return{movedModelNotice:t};'],
      why: '6.28899.6 Xy scope-store setter adds pausedNotice and movedModelNotice' },
  ]);
}
export async function extractComposerNotices(options) {
  return runSlicer({ ...COMPOSER_NOTICES, rewrites: await composerNoticesPorts6() }, options);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await extractComposerNotices({ check: process.argv.includes('--check'), dryRun: process.argv.includes('--dry-run') });
