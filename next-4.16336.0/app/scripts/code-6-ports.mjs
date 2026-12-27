// Code lane (OpenClaude 0.3 → Claude Desktop 6.28899.6 1:1, claude-6.28899.6-1to1-20261130 lane "code", 2026-12-01):
// official 6.28899.6 changes to the Code transcript and its inline cards, ported onto the slices those surfaces still run
// (the 3.6556.2 renderer graph src/generated/code-transcript, its working line / transcript rows / turn edits card, and
// the 4.16336.0 transcript-rows-v4 user shell row), as exact-once text rewrites built by scripts/official-6-ports.mjs ports6().
//
// Why ported instead of regenerated (FIDELITY POLICY 3): cds-core stays 4.16336.0 (plan/foundation-handoff.json
// cdsCore.decision, F3 fallback), and the Code transcript renderer was never cut from 4.16336.0 either (code-transcript-v4
// stopped at ct-1: its V8 / f8 closure assigns module state cds-core holds without publishing the writer). A 6.28899.6
// closure of cac57de41 #s8 (about 2.5 MB, 2153 changed or missing roots) would need a second CDS context and fails D1.
// So the areas keep their generators, cuts and provenance (3.6556.2 / 4.16336.0) and only the reviewed differences below
// are reproduced; each one is recorded in the area's manifest (`rewrites`, with the citation in `why`), and ports6()
// refuses a port whose evidence does not occur in the cited 6.28899.6 declaration. Read statically from
// reference/snapshots/claude-6.28899.6-20261130 (never run).
import fs from 'node:fs/promises';
import path from 'node:path';
import { ports6 } from './official-6-ports.mjs';
import { mergeRewrites, portsLive } from './official-live-ports.mjs';
import * as official6 from './official-6.28899.6.mjs';
import { transcriptRowsPorts19, workingLinePorts19, r3bTranscriptPorts19 } from './code-19-ports.mjs'; // 19.39161.7: tool group ink, diff counts

// A value a port names by reference (UC, a module constant of another chunk) must still read as the port assumes: the
// fragment occurs exactly once in that 6.28899.6 chunk's raw text. Read only, never run.
async function assertOfficial6(file, fragment, why) {
  const text = await fs.readFile(path.join(official6.ionSource, file), 'utf8');
  const count = text.split(fragment).length - 1;
  if (count !== 1) throw Error(`code-6-ports: ${official6.referenceVersion} ${file} carries ${JSON.stringify(fragment.slice(0, 100))} ${count} times (${why})`);
}
const checkTurnEditsCardRefs = () => assertOfficial6('c425fb3cf-BvuCmGFL.js',
  'n="flex w-full select-text flex-col gap-1 rounded-lg px-md py-xs shadow-[inset_0_0_0_1px_var(--cds-border)] forced-colors:not-focus-visible:outline-1 forced-colors:not-focus-visible:outline-solid forced-colors:not-focus-visible:-outline-offset-1 forced-colors:not-focus-visible:outline-[CanvasText]"',
  'kHe\'s compact card class UC = Fx + the forced-colors outline');

const C96 = 'c96d752d0-CWv_7-n9.js'; // 3.6556.2 renderer chunk (code-transcript, working-line, r3b-transcript turn edits card)
const LIVE_RECEIPT = 'c071f8783-BWqYDKSe.js'; // web-live-482626c0a9 receipt / message row chunk (identical in 3701f3df63 code-pack-17166-p2bTCEQo.js)
const C6 = 'cac57de41-C_2Dz0RV.js'; // 6.28899.6 Code session chunk
const CE4 = 'ce461fba7-WFTlFNRG.js'; // 6.28899.6 user message row chunk
const DIFF6 = 'c97bace38-C7xcqfWb.js'; // 6.28899.6 diff counts
const BASH6 = 'c19e90103-M-1VADm0.js'; // 6.28899.6 UserBashRun
const S9_6 = 'shared-9-BGHwpAny.js'; // 6.28899.6 TurnStatus & message row classes
const SF_6 = 'shared-frame-DeSSgTpM.js'; // 6.28899.6 DisclosureCaret hO
const S80_6 = 'shared-80-CFPGeOpX.js'; // 6.28899.6 transcript row gap classes
const CF7_6 = 'cf74bc599-URt2ijZk.js'; // 6.28899.6 TranscriptUnavailable dM
const FORCED = 'forced-colors:not-focus-visible:outline-1 forced-colors:not-focus-visible:outline-solid forced-colors:not-focus-visible:-outline-offset-1 forced-colors:not-focus-visible:outline-[CanvasText]';

// The turn edits card (c96d752d0 B0e / b1 / L0e → 6 kHe / bQ / EHe). Sliced twice from the same 3.6556.2 declarations:
// r3b-transcript turn-edits-card.mjs (the card the Code transcript mounts, src/source-turn-edits.jsx) and the renderer
// graph's own copy; both get the same ports.
const turnEditsCardPorts = [
  { item: 'code-11', official: `${C6}#bQ`, binding: `${C96}#b1`,
    from: 'f("button",{type:"button",onClick:a,className:e,children:C})',
    to: 'f("button",{type:"button","data-testid":"turn-output-row",onClick:a,className:e,children:C})',
    evidence: ['h("button",{type:"button","data-testid":"turn-output-row",onClick:a,className:e,children:w})'],
    why: 'the clickable output row carries data-testid="turn-output-row"' },
  { item: 'code-11', official: `${C6}#EHe`, binding: `${C96}#L0e`,
    from: 'f("button",{type:"button",onClick:r,"aria-expanded":n,className:s,children:p})',
    to: 'f("button",{type:"button","data-testid":"turn-output-toggle",onClick:r,"aria-expanded":n,className:s,children:p})',
    evidence: ['h("button",{type:"button","data-testid":"turn-output-toggle",onClick:r,"aria-expanded":n,className:s,children:p})'],
    why: 'the Show more / See all toggle carries data-testid="turn-output-toggle"' },
  // kHe's title: F = xHe(O) — "created" when every file's first call is a Write that created it, "changed" when some
  // were, else "edited" — picks Created / Changed / Edited. The memo keys on the file list (6: J1($,25,O)) instead of
  // its length, since the kind reads the files' calls.
  { item: 'code-09', official: `${C6}#kHe`, binding: `${C96}#B0e`,
    from: 'P=J1($,23,D.length)?I1($,23,f(Q,{defaultMessage:"{n, plural, one {Edited a file} other {Edited # files}}",id:"EQZTQdYSJR",values:{n:D.length}}),D.length):$[24]',
    to: 'P=J1($,23,D)?I1($,23,(t=>t==="created"?f(Q,{defaultMessage:"{n, plural, one {Created a file} other {Created # files}}",id:"NEQt2+m0IJ",values:{n:D.length}}):t==="changed"?f(Q,{defaultMessage:"{n, plural, one {Changed a file} other {Changed # files}}",id:"I3E+BECGKi",values:{n:D.length}}):f(Q,{defaultMessage:"{n, plural, one {Edited a file} other {Edited # files}}",id:"EQZTQdYSJR",values:{n:D.length}}))((t=>t===0?"edited":t===D.length?"created":"changed")(D.filter(e=>{let t=e.calls[0];return t?.name==="Write"&&t.toolUseResult?.type==="create"}).length)),D):$[24]',
    evidence: ['F=J1($,25,O)?K1($,25,O,xHe(O)):$[26]', 'F==="created"?h(Q,{defaultMessage:"{n, plural, one {Created a file} other {Created # files}}",id:"NEQt2+m0IJ",values:{n:O.length}})',
      ':F==="changed"?h(Q,{defaultMessage:"{n, plural, one {Changed a file} other {Changed # files}}",id:"I3E+BECGKi",values:{n:O.length}})',
      'h(Q,{defaultMessage:"{n, plural, one {Edited a file} other {Edited # files}}",id:"EQZTQdYSJR",values:{n:O.length}})'],
    why: 'the card title says Created / Changed / Edited by the files\' first calls (xHe: e.calls[0].name==="Write" && toolUseResult.type==="create")' },
  { item: 'code-09', official: `${C6}#kHe`, binding: `${C96}#B0e`,
    from: '_("div",{className:`mt-pad-xs ${jhe}`,children:[e,L]})',
    to: `_("div",{className:\`mt-[var(--chat-card-bump,var(--cds-pad-xs))] \${jhe} ${FORCED}\`,children:[e,L]})`,
    evidence: [`c("div",{className:"mt-[var(--chat-card-bump,var(--cds-pad-xs))] epitaxy-summary-card-control-text flex w-full select-text flex-col gap-1 rounded-card px-md py-xs shadow-[inset_0_0_0_1px_var(--cds-border)] ${FORCED}",children:[e,B]})`],
    why: 'the See all card\'s top margin is var(--chat-card-bump,var(--cds-pad-xs)) and it gains the forced-colors outline (jhe is the 3.6556.2 class the 6 string extends)' },
  // UC is c425fb3cf `n` (exported c), checked below by assertOfficial6: Fx's 3.6556.2 string plus the forced-colors outline.
  { item: 'code-09', official: `${C6}#kHe`, binding: `${C96}#B0e`,
    from: 'f("div",{className:`mt-pad-xs ${Fx}`,children:L})',
    to: `f("div",{className:\`mt-[var(--chat-card-bump,var(--cds-pad-xs))] \${Fx} ${FORCED}\`,children:L})`,
    evidence: ['h("div",{className:`mt-[var(--chat-card-bump,var(--cds-pad-xs))] ${UC}`,children:B})'],
    why: 'the compact card\'s top margin is var(--chat-card-bump,var(--cds-pad-xs)) and its class UC (c425fb3cf-BvuCmGFL.js#n) is Fx\'s with the forced-colors outline' },
  // fix2 (verifier mismatch 3): the Undo button's class N; 3.6556.2 built it from Zx ("text-muted-as-secondary hover:text-secondary").
  { item: 'code-09', official: `${C6}#kHe`, binding: `${C96}#B0e`,
    from: 'M=`${Zx} text-footnote shrink-0`',
    to: 'M="text-[color:var(--muted-as-secondary,var(--cds-text-muted))] hover:text-secondary text-footnote shrink-0"',
    evidence: ['N="text-[color:var(--muted-as-secondary,var(--cds-text-muted))] hover:text-secondary text-footnote shrink-0"'],
    why: 'Undo is muted (var(--muted-as-secondary, --cds-text-muted)), secondary on hover' },
  // code-09 (r3): 6.28899.6 cac57de41#kHe / #bQ tooltips drop lazy:!0 (Undo, Open artifact, path tooltip).
  { item: 'code-09', official: `${C6}#kHe`, binding: `${C96}#B0e`,
    from: 'f(se,{lazy:!0,content:a.formatMessage({defaultMessage:"Ask Claude to undo this turn\\u2019s file changes",id:"IvCSUcru0w"})',
    to: 'f(se,{content:a.formatMessage({defaultMessage:"Ask Claude to undo this turn\\u2019s file changes",id:"IvCSUcru0w"})',
    evidence: ['h(re,{content:a.formatMessage({defaultMessage:"Ask Claude to undo this turn\\u2019s file changes",id:"IvCSUcru0w"})'],
    why: 'Undo tooltip no longer passes lazy:!0' },
  { item: 'code-09', official: `${C6}#bQ`, binding: `${C96}#b1`,
    from: 'f(se,{lazy:!0,content:e,align:"start",className:kC.className,hoverable:!1,children:w})',
    to: 'f(se,{content:e,align:"start",className:kC.className,hoverable:!1,children:w})',
    evidence: ['h(re,{content:e,align:"start",className:mo.className,hoverable:!1,children:T})'],
    why: 'file path tooltip no longer passes lazy:!0' },
  { item: 'code-09', official: `${C6}#kHe`, binding: `${C96}#B0e`,
    from: 'onOpen:g,action:f(se,{lazy:!0,content:a.formatMessage({defaultMessage:"Open artifact {label}",id:"ZaxDGV1+zZ"},{label:h}),children:f(J,{variant:"secondary",size:"xxs",onClick:g,className:',
    to: 'onOpen:g??null,action:f(se,{content:a.formatMessage({defaultMessage:"Open artifact {label}",id:"ZaxDGV1+zZ"},{label:h}),children:f(J,{variant:"secondary",size:"xxs",onClick:g,disabled:g===void 0,className:',
    evidence: ['onOpen:y??null,action:', 'h(re,{content:a.formatMessage({defaultMessage:"Open artifact {label}",id:"ZaxDGV1+zZ"}', 'h(ie,{variant:"secondary",size:"xxs",onClick:y,disabled:y===void 0,className:"shrink-0 text-footnote text-secondary"'],
    why: 'an artifact row without an opener is a plain row, its Open button is disabled, and its tooltip drops lazy:!0' },
  // fix2 (verifier mismatch 1): uQ passes hideZeroSide to the diff counts (c97bace38 C), so a side that is zero while the
  // other is not is left out ("+3", not "+3 −0").
  { item: 'code-10', official: `${C6}#uQ`, binding: `${C96}#u1`,
    from: 'f(dC,{added:t,removed:n,className:a})',
    to: 'f(dC,{added:t,removed:n,hideZeroSide:!0,className:a})',
    evidence: ['h(x_e,{added:t,removed:n,hideZeroSide:!0,className:a})'],
    why: 'the card\'s counts hide a zero side' },
];

// The diff counts (+N −M) (3.6556.2 c60636ac6 Qe → 6 c97bace38 C): sliced by transcript-rows (tool rows) and
// r3b-transcript (turn edits card).
const diffCountPorts = [
  { item: 'code-18', official: `${DIFF6}#C`, binding: 'c60636ac6-xYOM0GQX.js#Qe',
    from: 'm=J1($,0,c)?K1($,0,c,e("tabular-nums",c)):$[1]',
    to: 'm=J1($,0,c)?K1($,0,c,e("tabular-nums [font-feature-settings:\'case\']",c)):$[1]',
    evidence: ['S=J1($,0,f)?K1($,0,f,r("tabular-nums [font-feature-settings:\'case\']",f)):$[1]'],
    why: 'the counts use case-sensitive forms (font-feature-settings \'case\') on top of tabular-nums' },
  { item: 'code-18', official: `${DIFF6}#C`, binding: 'c60636ac6-xYOM0GQX.js#Qe',
    from: 'r("span",{className:m,children:[y,w]})',
    to: 'r("span",{dir:"ltr",className:m,children:[y,w]})',
    evidence: ['e("span",{dir:"ltr",className:S,children:[T,O]})'],
    why: 'the counts are always laid out left to right (dir="ltr")' },
  // fix2 (code-10): C's hideZeroSide (b / x): with it, the + side shows unless it is 0 while − is not, and the − side
  // unless it is 0 while + is not. T is a name Qe does not use; the visible spans stay memoized on their text as before.
  { item: 'code-10', official: `${DIFF6}#C`, binding: 'c60636ac6-xYOM0GQX.js#Qe',
    from: '{added:i,removed:a,shownAdded:o,shownRemoved:s,className:c,addedClassName:l,removedClassName:u}=t,',
    to: '{added:i,removed:a,shownAdded:o,shownRemoved:s,className:c,addedClassName:l,removedClassName:u,hideZeroSide:T}=t,',
    evidence: ['{added:i,removed:a,addedText:o,removedText:s,addedRef:c,removedRef:l,className:f,addedClassName:p,removedClassName:m,hideZeroSide:h}=n', 'v=h!==void 0&&h'],
    why: 'the counts take hideZeroSide' },
  { item: 'code-10', official: `${DIFF6}#C`, binding: 'c60636ac6-xYOM0GQX.js#Qe',
    from: 'r("span",{"aria-hidden":"true",className:"contents",children:[x,C]})',
    to: 'r("span",{"aria-hidden":"true",className:"contents",children:[(!T||i!==0||a===0)&&x,(!T||a!==0||i===0)&&C]})',
    evidence: ['b=!v||i!==0||a===0,x=!v||a!==0||i===0', 'b&&t("span",{ref:c,className:g,children:o})', 'x&&t("span",{ref:l,className:_,children:s})',
      'e("span",{"aria-hidden":"true",className:"contents",children:[E,D]})'],
    why: 'with hideZeroSide, a zero side next to a non-zero one is not drawn' },
];

/** src/generated/code-transcript (scripts/extract-code-transcript.mjs, 3.6556.2 c96d752d0). */
export const codeTranscriptPorts = async () => (await checkTurnEditsCardRefs(), mergeRewrites(await ports6([
  ...turnEditsCardPorts,
  { item: 'code-14', official: `${CE4}#Jz`, binding: `${C96}#kI`,
    from: '_("div",{className:"flex w-full min-w-0 flex-col gap-5 compact:gap-4",children:[m,h]})',
    to: '_("div",{className:"flex w-full min-w-0 flex-col gap-5",children:[m,h]})',
    evidence: ['a("div",{className:"flex w-full min-w-0 flex-col gap-5",children:['],
    why: 'the local user row\'s received-notes wrapper (eB → Jz) drops compact:gap-4 (6.28899.6 has no density)' },
  { item: 'code-12', official: `${C6}#kY`, binding: `${C96}#GG`,
    from: 'd=r?{text:"text-body",',
    to: 'd=r?{text:"epitaxy-notice-row epitaxy-reply-size-line text-body",',
    evidence: ['f=r?{text:"epitaxy-notice-row epitaxy-reply-size-line text-body",'],
    why: 'a history notice row is an epitaxy-notice-row on the reply size line' },
  { item: 'code-12', official: `${C6}#kY`, binding: `${C96}#GG`,
    from: 'y=ee(!r&&"epitaxy-hint-fade-in",',
    to: 'y=ee(r?"ps-[var(--cds-assistant-message-text-inset,0px)]":"epitaxy-hint-fade-in",',
    evidence: ['x=Ce(r?"ps-[var(--cds-assistant-message-text-inset,0px)]":"epitaxy-hint-fade-in",'],
    why: 'a history notice row takes the assistant text inset' },
  { item: 'code-12', official: `${C6}#kY`, binding: `${C96}#GG`,
    from: 'K2($,5,a,i,a===void 0?i:f(Xe.Trigger,{',
    to: 'K2($,5,a,i,a===void 0?f("span",{id:l,children:i}):f(Xe.Trigger,{',
    evidence: ['h("span",{id:d,children:i})', 'a===void 0?_:h(z.Trigger,{'],
    why: 'the id the actions are described by names the message only (its own span), not the whole sentence' },
  { item: 'code-12', official: `${C6}#kY`, binding: `${C96}#GG`,
    from: 'children:i})):$[7]',
    to: 'children:f("span",{id:l,children:i})})):$[7]',
    evidence: ['h("span",{id:d,children:i})', 'children:_})):$[12]'],
    why: 'the detail trigger wraps the same message span' },
  { item: 'code-12', official: `${C6}#kY`, binding: `${C96}#GG`,
    from: 'f("span",{id:l,role:x,"aria-live":S,',
    to: 'f("span",{role:x,"aria-live":S,',
    evidence: ['h("span",{role:C,"aria-live":w,"aria-atomic":T,className:f.sentence,children:E})'],
    why: 'the sentence span loses the id (moved to the message span)' },
  // fix2 (verifier mismatch 6): a bare notice is its message alone. 6 returns h(s,{children:i}) (s: Fragment) from its
  // memo slot; here GG's own locals v / y shadow the chunk's Fragment for the whole body (let TDZ), so the message is
  // returned as is, which React renders to the same nodes. Placed after the effect, as in 6 (the hooks keep their order).
  { item: 'code-12', official: `${C6}#kY`, binding: `${C96}#GG`,
    from: 'D(p,m);let h=e=>()=>{',
    to: 'D(p,m);if(t.bare===!0)return i;let h=e=>()=>{',
    evidence: ['S(p,m);let g=e=>()=>{', 'e.onAction()};if(t.bare===!0)return J1($,3,i)?K1($,3,i,h(s,{children:i})):$[4];'],
    why: 'a bare notice (notice.bare === true) renders only its message, without the row, actions or detail popup' },
  // code-13 (r3): More actions menus (FRe → nke, zRe → oke) carry busyLabel ("Working…" / "Stopping…").
  { item: 'code-13', official: `${C6}#nke`, binding: `${C96}#FRe`,
    from: '"aria-label":i.formatMessage({defaultMessage:"More actions",id:"S8/4ZI1Fhf"}),side:"bottom"',
    to: '"aria-label":i.formatMessage({defaultMessage:"More actions",id:"S8/4ZI1Fhf"}),busyLabel:i.formatMessage({defaultMessage:"Working\\u2026",id:"hsvAwBKpgC"}),side:"bottom"',
    evidence: ['"aria-label":i.formatMessage({defaultMessage:"More actions",id:"S8/4ZI1Fhf"}),busyLabel:i.formatMessage({defaultMessage:"Working\\u2026",id:"hsvAwBKpgC"}),side:"bottom"'],
    why: 'dev-server card More actions menu sets busyLabel "Working…"' },
  { item: 'code-13', official: `${C6}#oke`, binding: `${C96}#zRe`,
    from: 'f(oe,{variant:"ghost",iconOnly:!0,"aria-label":h,side:"bottom",align:"end",collisionPadding:Lc,className:"shrink-0",items:m})',
    to: 'f(oe,{variant:"ghost",iconOnly:!0,"aria-label":h,busyLabel:i.formatMessage({defaultMessage:"Stopping\\u2026",id:"NACfNicI6z"}),side:"bottom",align:"end",collisionPadding:Lc,className:"shrink-0",items:m})',
    evidence: ['defaultMessage:"Stopping\\u2026",id:"NACfNicI6z"', '"aria-label":_,busyLabel:v,side:"bottom"'],
    why: 'background-task card More actions menu sets busyLabel "Stopping…"' },
  // code-01 (r3): 6.28899.6 dropped the compact: density variant across AssistantMessage and transcript row containers
  // (shared-9#HP, shared-80#Yn/#Qn, cac57de41#n1e).
  { item: 'code-01', official: `${S9_6}#HP`, binding: 'c80ec48f8-D2IVcRNS.js#Ye',
    from: 'Ye="gap-5 compact:gap-4"',
    to: 'Ye="gap-5"',
    evidence: [':"gap-5"'],
    why: 'AssistantMessage item gap drops compact:gap-4 (no density in 6.28899.6)' },
  { item: 'code-01', official: `${S9_6}#HP`, binding: 'c80ec48f8-D2IVcRNS.js#Xe',
    from: 'Xe="[--cds-message-bubble-item-gap:1.25rem] compact:[--cds-message-bubble-item-gap:1rem] gap-[var(--cds-message-bubble-item-gap)]"',
    to: 'Xe="[--cds-message-bubble-item-gap:1.25rem] gap-[var(--cds-message-bubble-item-gap)]"',
    evidence: ['"[--cds-message-bubble-item-gap:1.25rem] gap-[var(--cds-message-bubble-item-gap)]"'],
    why: 'bubble item gap drops compact: override' },
  { item: 'code-01', official: `${S9_6}#HP`, binding: 'c80ec48f8-D2IVcRNS.js#Ze',
    from: 'Ze="print:block print:[&>:where(:not(:first-child))]:mt-5 compact:print:[&>:where(:not(:first-child))]:mt-4"',
    to: 'Ze="print:block print:[&>:where(:not(:first-child))]:mt-5"',
    evidence: ['"print:block print:[&>:where(:not(:first-child))]:mt-5"'],
    why: 'AssistantMessage print spacing drops compact: override' },
  { item: 'code-01', official: `${C6}#n1e`, binding: 'c97f58e7c-DyJy2DJt.js#e',
    from: 'e="mt-6 compact:mt-5"',
    to: 'e="mt-6"',
    evidence: ['turn:"mt-6"'],
    why: 'turn row gap drops compact:mt-5' },
  { item: 'code-01', official: `${C6}#n1e`, binding: 'c97f58e7c-DyJy2DJt.js#n',
    from: 'n="mt-5 compact:mt-4"',
    to: 'n="mt-5"',
    evidence: ['item:"mt-5"'],
    why: 'item row gap drops compact:mt-4' },
  { item: 'code-01', official: `${S80_6}#Yn`, binding: 'c97f58e7c-DyJy2DJt.js#i',
    from: 'i="gap-5 compact:gap-4"',
    to: 'i="gap-5"',
    evidence: ['Yn="gap-5"'],
    why: 'transcript row stack gap drops compact:gap-4' },
  { item: 'code-01', official: `${S80_6}#Qn`, binding: 'c97f58e7c-DyJy2DJt.js#u',
    from: 'print:[&>:where(:not(:first-child))]:!mt-5 compact:print:[&>:where(:not(:first-child))]:!mt-4 empty:hidden',
    to: 'print:[&>:where(:not(:first-child))]:!mt-5 empty:hidden',
    evidence: ['print:[&>:where(:not(:first-child))]:!mt-5 empty:hidden'],
    why: 'transcript row print gap drops compact: override' },
  // code-03 (r3): 6.28899.6 cac57de41#h6e marks the transcript rest row with data-transcript-rest-row (while c35abdd72#hr /
  // #Xn still keeps role="article", aria-setsize, aria-posinset, "Chat messages" and "Message {position} of {count}").
  { item: 'code-03', official: `${C6}#h6e`, binding: 'c4a9ee384-RLCjceOL.js#ba',
    from: '"data-last-message":p||void 0,...we(g,Q-1-i,m)',
    to: '"data-last-message":p||void 0,"data-transcript-rest-row":p?"":void 0,...we(g,Q-1-i,m)',
    evidence: ['"data-transcript-rest-row":t===vr?"":void 0'],
    why: 'transcript list rows emit data-transcript-rest-row on the resting tail row' },
]), await portsLive([
  // Queued / steered message receipt (web-live-482626c0a9 c071f8783-BWqYDKSe.js#yp / #Iu / #fp; verified identical in
  // 2026-12-20 live 3701f3df63 code-pack-17166-p2bTCEQo.js#kq / #RM / #Sq): the 3.6556.2 cut read Vo("panels") from
  // view-tabs/shared-52 (Qm=[]), always false, which activated the obsolete pre-panels branch (Tr=true) drawing the
  // deleted faint single Check icon ($Te) before the invisible hover toolbar and forcing revealedByHost=true. Official
  // live builds always run the panels receipt layout: no resting Check icon for unread queued/steered messages (hidden
  // until hover/focus), restReceipt placed after [data-cds-reveal-on-hover], and text-caption text-secondary ps-sm.
  { item: 'code-queued-receipt', official: `${LIVE_RECEIPT}#yp`, binding: `${C96}#DI`,
    from: 'Cr=J0($,187)?K0($,187,Vo("panels")):$[187]',
    to: 'Cr=!0',
    evidence: ['C=T==="unread"&&d!=="parked"', 'T===null||C?null:V("span",{"aria-hidden":!0,"data-testid":"epitaxy-receipt-at-rest"', 'o=o||T!==null&&!C'],
    why: 'use the official live receipt branch instead of the obsolete Vo("panels")===false single-Check ($Te) branch' },
  { item: 'code-queued-receipt', official: `${LIVE_RECEIPT}#Iu`, binding: `${C96}#jA`,
    from: 'jA=`${AA} flex min-h-control items-center self-center ps-1.25`',
    to: 'jA="text-caption text-secondary flex min-h-control items-center self-center ps-sm"',
    evidence: ['Iu="text-caption text-secondary flex min-h-control items-center self-center ps-sm"'],
    why: 'at-rest receipt label uses caption secondary text with ps-sm padding' },
  { item: 'code-queued-receipt', official: `${LIVE_RECEIPT}#fp`, binding: `${C96}#ZTe`,
    from: 'ZTe="flex min-h-control items-center self-center text-caption text-muted-as-secondary"',
    to: 'ZTe="flex min-h-control items-center self-center text-caption text-secondary"',
    evidence: ['className:"flex min-h-control items-center self-center text-caption text-secondary pe-sm"'],
    why: 'hover receipt label uses text-secondary' },
  { item: 'code-queued-receipt', official: `${LIVE_RECEIPT}#fp`, binding: `${C96}#QTe`,
    from: 'QTe="hidden min-h-control items-center self-center pe-0.5 text-caption text-muted-as-secondary before:content-[\x27\\u00B7\x27] [time~&:not(:last-child)]:flex"',
    to: 'QTe="hidden min-h-control items-center self-center pe-0.5 text-caption text-secondary before:content-[\x27\\u00B7\x27] [time~&:not(:last-child)]:flex"',
    evidence: ['className:"flex min-h-control items-center self-center pe-0.5 text-caption text-secondary before:content-[\x27\\u00B7\x27]"'],
    why: 'receipt dot separator uses text-secondary' },
  { item: 'code-queued-receipt', official: `${LIVE_RECEIPT}#fp`, binding: `${C96}#cEe`,
    from: 'className:"flex min-h-control items-center self-center pe-0.5 text-caption text-muted-as-secondary before:content-[\x27\\u00B7\x27]"',
    to: 'className:"flex min-h-control items-center self-center pe-0.5 text-caption text-secondary before:content-[\x27\\u00B7\x27]"',
    evidence: ['className:"flex min-h-control items-center self-center pe-0.5 text-caption text-secondary before:content-[\x27\\u00B7\x27]"'],
    why: 'hover receipt dot separator uses text-secondary' },
])));

/** src/generated/r3b-transcript (scripts/extract-r3b-transcript.mjs, 3.6556.2): turn edits card, DisclosureCaret, TranscriptUnavailable. */
export const r3bTranscriptPorts = async () => (await checkTurnEditsCardRefs(), mergeRewrites(await ports6([
  ...turnEditsCardPorts,
  ...diffCountPorts,
  // code-06 (r3): 6.28899.6 shared-frame#hO DisclosureCaret uses CaretDownSmall + -rotate-90 page-rtl:rotate-90 + data-open.
  { item: 'code-06', official: `${SF_6}#hO`, binding: 'cced621b6-BqCKLL3Y.js#n',
    from: 'let n=t("CaretRightFilled");return n===void 0?void 0:{name:n,headSize:"sm",dropStyle:e}',
    to: 'return void 0',
    evidence: ['name:"CaretDownSmall"'],
    why: 'DisclosureCaret always renders CaretDownSmall (never overridden to CaretRightFilled)' },
  { item: 'code-06', official: `${SF_6}#hO`, binding: 'c425fb3cf-B-SGR6Na.js#Q',
    from: 'l=s?.name??"CaretRight",u=n?90:0,f=s?.dropStyle,p=J3($,1,l,u,f)?K3($,1,l,u,f,t(d,{name:l,customSize:14,rotate:u,className:"transition-transform duration-fast motion-reduce:transition-none",style:f})):$[4]',
    to: 'l="CaretDownSmall",u=n?"":"-rotate-90 page-rtl:rotate-90",f=s?.dropStyle,p=J3($,1,l,n,f)?K3($,1,l,n,f,t(d,{"data-open":n?"":void 0,name:l,size:"md",className:`transition-transform duration-fast motion-reduce:transition-none ${u}`.trim(),style:{width:"0.7em",height:"0.7em",contain:"layout paint",pointerEvents:"none",...f}})):$[4]',
    evidence: ['"data-open":h', 'name:"CaretDownSmall"', '"transition-transform duration-fast motion-reduce:transition-none"', '"-rotate-90 page-rtl:rotate-90"', 'contain:"layout paint",pointerEvents:"none"'],
    why: 'summary-card DisclosureCaret uses CaretDownSmall, data-open, -rotate-90 page-rtl:rotate-90 and em sizing' },
  // code-35 (r3): 6.28899.6 cf74bc599#dM adds ageLimitedByOrg / folderMissing and hides "Send a message to start fresh in
  // this directory." when folderMissing is true, switching the org retention body to "…You can archive or delete the session.".
  { item: 'code-35', official: `${CF7_6}#dM`, binding: 'cf74bc599-CRYqipWN.js#Hb',
    from: '{sessionRef:t,title:n,isArchived:r,onSessionRemoved:i}=e',
    to: '{sessionRef:t,title:n,isArchived:r,ageLimitedByOrg:ag,folderMissing:fm,onSessionRemoved:i}=e',
    evidence: ['{sessionRef:t,title:n,isArchived:r,ageLimitedByOrg:i,folderMissing:a,onSessionRemoved:o}=e'],
    why: 'TranscriptUnavailable accepts ageLimitedByOrg and folderMissing props' },
  { item: 'code-35', official: `${CF7_6}#dM`, binding: 'cf74bc599-CRYqipWN.js#Hb',
    from: 'g=vn(),_=Mo()',
    to: 'g=vn()||ag===!0,fmCanStart=fm!==!0,_=Mo()',
    evidence: ['b=cn()||l', 'S=!Mg(t)&&!u'],
    why: 'ageLimitedByOrg enables the expired branch and folderMissing disables the start-fresh prompt' },
  { item: 'code-35', official: `${CF7_6}#dM`, binding: 'cf74bc599-CRYqipWN.js#Hb',
    from: 'J1($,10,g)?(C=g?s(Q,{defaultMessage:"Earlier messages may have expired",id:"P7+Kxh5tAi"}):s(Q,{defaultMessage:"Session not found on disk",id:"OcN2GyDiz5"}),w=g?s(Q,{defaultMessage:"This session\\u2019s history may have been removed under your organization\\u2019s retention policy. Send a message to start fresh in this directory, or archive or delete the session.",id:"LVXhsS1mg5"}):s(Q,{defaultMessage:"Send a message to start fresh in this directory.",id:"VJ5vi2nLRk"}),K2($,10,g,C,w)):(C=$[11],w=$[12])',
    to: '(C=g?s(Q,{defaultMessage:"Earlier messages may have expired",id:"P7+Kxh5tAi"}):s(Q,{defaultMessage:"Session not found on disk",id:"OcN2GyDiz5"}),w=g?fmCanStart?s(Q,{defaultMessage:"This session\\u2019s history may have been removed under your organization\\u2019s retention policy. Send a message to start fresh in this directory, or archive or delete the session.",id:"LVXhsS1mg5"}):s(Q,{defaultMessage:"This session\\u2019s history may have been removed under your organization\\u2019s retention policy. You can archive or delete the session.",id:"SwQACuOjup"}):fmCanStart?s(Q,{defaultMessage:"Send a message to start fresh in this directory.",id:"VJ5vi2nLRk"}):null)',
    evidence: ['defaultMessage:"This session\\u2019s history may have been removed under your organization\\u2019s retention policy. You can archive or delete the session.",id:"SwQACuOjup"', 'S?m(Q,{defaultMessage:"Send a message to start fresh in this directory.",id:"VJ5vi2nLRk"}):null'],
    why: 'folderMissing hides "Send a message to start fresh in this directory." and uses the archive/delete retention copy' },
]), await r3bTranscriptPorts19()));

/** src/generated/transcript-rows (scripts/extract-transcript-rows.mjs, 3.6556.2): diff counts, DisclosureCaret, RRe tool summary. */
export const transcriptRowsPorts = async () => mergeRewrites(await ports6([
  ...diffCountPorts,
  // code-06 (r3): stop overriding DisclosureCaret to CaretRightFilled.
  { item: 'code-06', official: `${SF_6}#hO`, binding: 'cced621b6-BqCKLL3Y.js#n',
    from: 'let n=t("CaretRightFilled");return n===void 0?void 0:{name:n,headSize:"sm",dropStyle:e}',
    to: 'return void 0',
    evidence: ['name:"CaretDownSmall"'],
    why: 'DisclosureCaret uses CaretDownSmall without CaretRightFilled override' },
  // code-08 (r3): 6.28899.6 cac57de41#RRe adds RTL plaintext/dir on summary file bdi and removes the classic
  // Needs approval / data-tone=danger / text-warning / text-danger branches from Z1e and BOe.
  { item: 'code-08', official: `${C6}#RRe`, binding: `${C96}#Z1e`,
    from: 'fallback:f("bdi",{children:v.name}),children:f("bdi",{children:v.name})',
    to: 'fallback:f("bdi",{className:"[&:where(:root[dir=rtl]_*)]:[direction:inherit] [&:where(:root[dir=rtl]_*)]:[unicode-bidi:plaintext]",children:v.name}),children:f("bdi",{className:"[&:where(:root[dir=rtl]_*)]:[direction:inherit] [&:where(:root[dir=rtl]_*)]:[unicode-bidi:plaintext]",children:v.name})',
    evidence: ['fallback:h("bdi",{className:"[&:where(:root[dir=rtl]_*)]:[direction:inherit] [&:where(:root[dir=rtl]_*)]:[unicode-bidi:plaintext]",children:Wt.name})'],
    why: 'summary file name bdi carries RTL direction:inherit and unicode-bidi:plaintext' },
  { item: 'code-08', official: `${C6}#RRe`, binding: `${C96}#Z1e`,
    from: 'f("span",{className:e.isError?"text-body text-danger":"text-body","data-failed":e.isError||void 0,children:t===0?ixe(e.verb):e.verb}),e.meta&&_("span",{"data-tone":He&&(e.failed||e.blocked)?"danger":void 0,className:"data-[tone=danger]:text-danger",children:[" ",e.meta]})',
    to: 'f("span",{className:"text-body","data-failed":e.isError||void 0,children:t===0?ixe(e.verb):e.verb}),e.meta&&_("span",{children:[" ",e.meta]})',
    evidence: ['h(Zt,{candidate:Yt,tail:Vt,state:Ht,label:Qt,meta:$t,metaTitle:en,statusAnnouncement:tn,failedLabel:"",trailing:nn,open:qe,onOpenChange:rn,children:Pt})'],
    why: 'tool summary drops classic text-danger and data-tone="danger" coloring' },
  { item: 'code-08', official: `${C6}#RRe`, binding: `${C96}#Z1e`,
    from: 's=J1($,349,Tt.isAwaiting)?I1($,349,Tt.isAwaiting?f("span",{className:"text-body text-warning shrink-0",children:f(Q,{defaultMessage:"Needs approval",id:"RpqjOZsF2J"})}):null,Tt.isAwaiting):$[350]',
    to: 's=null',
    evidence: ['ht?E.formatMessage({defaultMessage:"Needs your input",id:"ydrhToQu/y"}):'],
    why: 'tool summary drops the classic text-warning "Needs approval" branch (RRe uses TurnStatus state="blocked" / "Needs your input")' },
  { item: 'code-08', official: `${C6}#Cje`, binding: `${C96}#BOe`,
    from: ':X&&!E?f("span",{className:"text-body text-warning shrink-0",children:f(Q,{defaultMessage:"Needs approval",id:"RpqjOZsF2J"})}):',
    to: ':',
    evidence: ['h(uje,{state:e,label:T.label,meta:T.meta,'],
    why: 'single tool row drops the classic inline text-warning "Needs approval" branch' },
  { item: 'code-08', official: `${C6}#Cje`, binding: `${C96}#BOe`,
    from: 'p=J3($,194,Ce,E,X)?K3($,194,Ce,E,X,E&&X&&!Ce?f("span",{className:"text-body text-warning shrink-0",children:f(Q,{defaultMessage:"Needs approval",id:"RpqjOZsF2J"})}):null):$[197]',
    to: 'p=null',
    evidence: ['h(uje,{state:e,label:T.label,meta:T.meta,'],
    why: 'single tool row drops the classic trailing text-warning "Needs approval" branch' },
]), await transcriptRowsPorts19());

/** src/generated/working-line (scripts/extract-working-line.mjs, 3.6556.2 c96d752d0 qet → 6 K0e, c734f318c → 6 shared-9). */
export const workingLinePorts = async () => mergeRewrites(await ports6([
  // code-06 (r3): 6.28899.6 shared-9#cF + shared-frame#hO DisclosureCaret: CaretDownSmall (size xs = 12px = 0.6em of md 20px),
  // -rotate-90 page-rtl:rotate-90 when closed, data-open when open, translate 0 0.5px (besideText).
  { item: 'code-06', official: `${S9_6}#cF`, binding: 'c734f318c-SHcb2X2p.js#N',
    from: 'c=t?"rotate-90 page-rtl:-rotate-90 text-secondary":qe[r],l=J2($,0,s,c)?K2($,0,s,c,g("inline-flex h-[1lh] items-center justify-center",s,"transition-transform duration-fast motion-reduce:transition-none",c)):$[2],u=J1($,3,i)?K1($,3,i,i?De("CaretRightFilled"):Se.CaretRightFilled):$[4],d=J1($,5,u)?K1($,5,u,n(D,{name:u,size:"xs"})):$[6];return J3($,7,o,l,d)?K3($,7,o,l,d,n("span",{"aria-hidden":"true",style:o,className:l,children:d})):$[10]',
    to: 'c=t?"text-secondary":qe[r],l=J2($,0,s,c)?K2($,0,s,c,g("inline-flex h-[1lh] items-center justify-center",s,c)):$[2],d=J1($,5,t)?K1($,5,t,n(D,{"data-open":t?"":void 0,name:"CaretDownSmall",size:"md",className:g("transition-transform duration-fast motion-reduce:transition-none",!t&&"-rotate-90 page-rtl:rotate-90"),style:{width:"0.6em",height:"0.6em",contain:"layout paint",pointerEvents:"none",translate:"0 0.5px"}})):$[6];return J2($,7,l,d)?K2($,7,l,d,n("span",{"aria-hidden":"true",className:l,children:d})):$[9]',
    evidence: ['i=t?"text-secondary":aF[n]', 'tt("inline-flex h-[1lh] items-center justify-center",r,i)', 'v(Ct,{open:t,size:"xs",besideText:!0})', 'v("span",{"aria-hidden":"true",className:a,children:o})'],
    why: 'TurnStatus disclosure caret renders CaretDownSmall (DisclosureCaret hO) with data-open and -rotate-90 page-rtl:rotate-90' },
  // code-06 (r3): 6.28899.6 shared-9#aI / #XF add group/status-line on TurnStatus header and data-cds-row-subject on subject spans.
  { item: 'code-06', official: `${S9_6}#aI`, binding: 'c734f318c-SHcb2X2p.js#Ft',
    from: '_r=g(e,(Z||q)&&"relative isolate rounded",',
    to: '_r=g("group/status-line",e,(Z||q)&&"relative isolate rounded",',
    evidence: ['ti=tt("group/status-line",he&&"group/status",e,(Fn||Yt)&&"relative isolate rounded",'],
    why: 'TurnStatus header row carries group/status-line' },
  { item: 'code-06', official: `${S9_6}#aI`, binding: 'c734f318c-SHcb2X2p.js#Ft',
    from: 'J!==null&&n("span",{id:l,ref:Pn,className:g("min-w-0",kn&&"group-has-[[data-cds-phrases=cut]]/phrases:sr-only",',
    to: 'J!==null&&n("span",{id:l,ref:Pn,"data-cds-row-subject":"",className:g("min-w-0",kn&&"group-has-[[data-cds-phrases=cut]]/phrases:sr-only",',
    evidence: ['mn!==null&&v("span",{id:br,ref:Pn,"data-cds-row-subject":"",'],
    why: 'TurnStatus header subject span carries data-cds-row-subject' },
  { item: 'code-06', official: `${S9_6}#XF`, binding: 'c734f318c-SHcb2X2p.js#Et',
    from: 'W&&n("span",{id:Pt,ref:R,className:e("min-w-0 text-primary",',
    to: 'W&&n("span",{id:Pt,ref:R,"data-cds-row-subject":"",className:e("min-w-0 text-primary",',
    evidence: ['dt&&v("span",{id:wt,ref:Ue,"data-cds-row-subject":"",'],
    why: 'TurnStatus.Step meta span carries data-cds-row-subject' },
  // 6 keys this span's memo on t, r.markHeld and r.state (I1 / Z1 slots 16-19, now that it reads r.state / r.markHeld);
  // the port drops the memo instead of re-slotting the cache, which renders the same element (the host never sets
  // markHeld, so it is undefined here as in 6 without a held mark), and moves the inset class after the text classes.
  { item: 'code-04', official: `${C6}#K0e`, binding: `${C96}#qet`,
    from: 'C=J1($,10,t)?K1($,10,t,typeof t=="string"&&f("span",{className:l("block select-text whitespace-normal break-words ps-[var(--cds-assistant-message-text-inset,0px)] text-footnote text-muted-as-secondary tabular-nums","ms-[calc(20px_+_12px)]"),children:t})):$[11]',
    to: 'C=typeof t=="string"&&f("span",{className:l("block select-text whitespace-normal break-words text-footnote text-muted-as-secondary tabular-nums","ps-[var(--cds-assistant-message-text-inset,0px)]",r.state!=="done"&&!r.markHeld&&"ms-[calc(20px_+_12px)]"),children:t})',
    evidence: ['("block select-text whitespace-normal break-words text-footnote text-muted-as-secondary tabular-nums","ps-[var(--cds-assistant-message-text-inset,0px)]",r.state!=="done"&&!r.markHeld&&"ms-[calc(20px_+_12px)]"),children:t})'],
    why: 'the detail line under the working line is indented past the mark only while the turn is not done' },
  // code-05: 6 U8 / I0e add "Next try {time}" (a retry 1 min to 1 day away, at receivedAt + delayMs) and "Still trying"
  // (past the last counted attempt). I0e wraps the time in shared-107 xT (Jo), which isolates it only for an RTL locale
  // (Uo(locale) !== "ltr") and returns it unchanged otherwise; OpenClaude ships no RTL locale, so the call is left out.
  { item: 'code-05', official: `${C6}#U8`, binding: 'c4a9ee384-RLCjceOL.js#bm',
    from: 'once:{defaultMessage:"Trying once more, for up to {minutes} min",id:"iSdfGbzP5l"}})',
    to: 'once:{defaultMessage:"Trying once more, for up to {minutes} min",id:"iSdfGbzP5l"},nextTry:{defaultMessage:"Next try {time}",id:"0J9Ff9aSC+"},still:{defaultMessage:"Still trying",id:"7QMroj6ni1"}})',
    evidence: ['nextTry:{defaultMessage:"Next try {time}",id:"0J9Ff9aSC+"},still:{defaultMessage:"Still trying",id:"7QMroj6ni1"}})'],
    why: 'the retry messages gain Next try / Still trying' },
  { item: 'code-05', official: `${C6}#I0e`, binding: 'c4a9ee384-RLCjceOL.js#xm',
    from: ':t.formatMessage(bm.counted,{attempt:e.attempt,maxRetries:e.maxRetries})}',
    to: ':e.delayMs>=6e4&&e.delayMs<864e5?t.formatMessage(bm.nextTry,{time:t.formatTime(e.receivedAt+e.delayMs,{hour:"numeric",minute:"2-digit"})}):e.attempt>e.maxRetries?t.formatMessage(bm.still):t.formatMessage(bm.counted,{attempt:e.attempt,maxRetries:e.maxRetries})}',
    evidence: ['return i>=6e4&&i<864e5?t.formatMessage(U8.nextTry,{time:ks(t.locale,t.formatTime(e.receivedAt+i,{hour:"numeric",minute:"2-digit"}))}):n>r?t.formatMessage(U8.still):t.formatMessage(U8.counted,{attempt:n,maxRetries:r})}'],
    why: 'a retry minutes away reads Next try {time}, one past the last attempt Still trying' },
]), await workingLinePorts19());

/** src/generated/transcript-rows-v4 (scripts/extract-transcript-rows-v4.mjs, 4.16336.0 c19e90103 k_ → 6 Xg). */
export const transcriptRowsV4Ports = () => ports6([
  { item: 'code-32', official: `${BASH6}#Xg`, binding: 'c19e90103-BKPMSRL2.js#k_',
    from: 't&&c("div",{className:"relative epitaxy-diff epitaxy-fence rounded-lg overflow-clip",',
    to: 't&&c("div",{dir:"ltr",className:"relative epitaxy-diff epitaxy-fence rounded-lg overflow-clip",',
    evidence: ['("div",{dir:"ltr",className:"relative epitaxy-diff epitaxy-fence rounded-lg overflow-clip",'],
    why: 'the command fence is always left to right' },
  // N = (M || f) && !r && (g === void 0 ? !b.error && (b.output || !b.finished && o) : g.text) with 4.16336.0's locals
  // (M → k, the command is not a bare slash command; f, shellOutputOnly, is never passed here; r error; g → p, the parsed
  // output; b → _, the live run; o → s, kept). P (an RTL UI showing an error) is not reproduced: OpenClaude ships no RTL
  // locale, so P is always false here and the `auto` / [unicode-bidi:isolate] branch never applies.
  { item: 'code-32', official: `${BASH6}#Xg`, binding: 'c19e90103-BKPMSRL2.js#k_',
    from: 'o("pre",{className:"text-code text-secondary whitespace-pre-wrap break-words",',
    to: 'o("pre",{dir:k&&!r&&(p===void 0?!_.error&&(_.output||!_.finished&&s):p.text)?"ltr":void 0,className:"text-code text-secondary whitespace-pre-wrap break-words",',
    evidence: ['N=(M||f)&&!r&&(g===void 0?!b.error&&(b.output||!b.finished&&o):g.text)', 'u("pre",{dir:N?"ltr":P?"auto":void 0,'],
    why: 'the output is left to right when it is the command\'s own output' },
]);

// fix2 (code-20, verifier mismatch 5): the question receipt the Code transcript mounts — 3.6556.2 cb6930dae Da under the
// settled wrap-up row (generated/turn-plan, scripts/extract-turn-plan.mjs; 6.28899.6 U2e renders eH the same way) —
// reproduces 6.28899.6 eH / lAe / cAe: the ring is a plain 1px shadow with a forced-colors outline (no
// epitaxy-card-outline), the question runs through lD (`code` / **bold**), and the answer keeps its lines ($V) in cAe's
// scroller. lD and cAe are host components (src/source-question-receipt-6.jsx, which cites their 6.28899.6 sources);
// extract-turn-plan.mjs imports them into cb6930dae.mjs under the locals below. $V is Rc(e, "\n") (6.28899.6
// cb6930dae-lsuY_fBl.js Rc), the composition Ea (Rc(e, " ")) already runs here as lt(Ve(Ye(e))).
const TP36 = 'cb6930dae-Dw_4c1QI.js';
export const turnPlanPortImports = {
  [TP36]: {
    lD$6: { from: '../../source-question-receipt-6.jsx', name: 'ReceiptQuestionText', official: `${C6}#lD (c88cd06ec-CfoYe1Rb.js#v)` },
    cAe$6: { from: '../../source-question-receipt-6.jsx', name: 'ReceiptAnswer', official: `${C6}#cAe` },
  },
};
export const turnPlanPorts = async () => {
  await assertOfficial6('cb6930dae-lsuY_fBl.js', 'function Lc(e){return Rc(e," ")}function Rc(e,t){return pe(P(ye(e)).split(`\n`).map(e=>e.trim()).filter(Boolean).join(t))}',
    'uS = Lc and $V = Rc(e, "\\n") share Ea\'s composition');
  await assertOfficial6(C6, 'function $V(e){return Spe(e,`\n`)}', '$V joins the answer\'s lines with "\\n"');
  return ports6([
    { item: 'code-20', official: `${C6}#eH`, binding: `${TP36}#Da`,
      from: 'l=`epitaxy-question-receipt epitaxy-card-outline flex',
      to: 'l=`epitaxy-question-receipt shadow-[0_0_0_1px_var(--cds-border)] forced-colors:not-focus-visible:outline-1 forced-colors:not-focus-visible:outline-solid forced-colors:not-focus-visible:outline-[CanvasText] flex',
      evidence: ['s=`epitaxy-question-receipt shadow-[0_0_0_1px_var(--cds-border)] forced-colors:not-focus-visible:outline-1 forced-colors:not-focus-visible:outline-solid forced-colors:not-focus-visible:outline-[CanvasText] flex w-full max-w-[480px] flex-col overflow-clip rounded-lg select-text ${o?"epitaxy-question-receipt-enter":""}`'],
      why: 'the receipt\'s ring is shadow-[0_0_0_1px_var(--cds-border)] with a forced-colors outline' },
    { item: 'code-20', official: `${C6}#lAe`, binding: `${TP36}#Da`,
      from: 'children:Ea(e.question)},"q")',
      to: 'children:i(lD$6,{text:Ea(e.question)})},"q")',
      evidence: ['r=J1($,0,t.question)?I1($,0,uS(t.question),t.question):$[1]', 'h("div",{className:"text-body font-medium text-primary break-words [unicode-bidi:plaintext]",children:h(lD,{text:r})},"q")'],
      why: 'the question renders its `code` spans and **bold** runs (lD); zt is "[unicode-bidi:plaintext]" (c8187a2dc e)' },
    { item: 'code-20', official: `${C6}#lAe`, binding: `${TP36}#Da`,
      from: 'e.choices===void 0?i("div",{className:`text-body text-secondary [overflow-wrap:anywhere] ${zt}`,children:Ea(e.answer)},"a"):null',
      to: 'e.choices===void 0?i(cAe$6,{text:lt(Ve(Ye(e.answer)).split("\\n").map(e=>e.trim()).filter(Boolean).join("\\n"))},"a"):null',
      evidence: ['t.choices===void 0?h(cAe,{text:$V(t.answer)},"a"):null'],
      why: 'the answer keeps its lines ($V) in cAe\'s 250px scroller, a focusable "Your answer" group while it overflows' },
  ]);
};

// code-25: the session load error page (4.16336.0 shared-55-BRv2XBP7.js QV → 6.28899.6 shared-59-Bm8eZtUy.js _j; the
// boundary root cc43287c9 xG → P5e only inlines constants). The two declarations differ only in the message's class.
// src/generated/session-load-error (scripts/extract-session-load-error.mjs, 4.16336.0; provenance unchanged).
export const sessionLoadErrorPorts = () => ports6([
  { item: 'code-25', official: 'shared-59-Bm8eZtUy.js#_j', binding: 'shared-55-BRv2XBP7.js#QV',
    from: 'className:"text-danger mb-6 text-lg font-medium",children:t',
    to: 'className:"text-danger mb-6 text-heading font-semibold",children:t',
    why: 'the error page\'s message is text-heading font-semibold (was text-lg font-medium)' },
]);
