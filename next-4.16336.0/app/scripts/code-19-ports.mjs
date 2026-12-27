// Code transcript tool group and "+N −M" counts (OpenClaude 0.3 → Claude Desktop 19.39161.7, 2026-12-27): the reviewed
// differences of the tool group's status row, its member rows and every diff count the Code surface draws, ported onto the
// slices those surfaces still run (3.6556.2 / 4.16336.0), like code-6-ports.mjs. The utilities and component classes these
// ports name that the loaded 4.16336.0 sheets lack are in src/diff-counts-19.css (official text, cited there).
import { ports19 } from './official-19-ports.mjs';

const COUNTS = 'c225c65b8-CZuLsxu-.js'; // DiffIndicator sQ
const GIT_COUNTS = 'c60636ac6-B107qWvu.js'; // added / removed counts n5 (under lI)
const STATUS = 'shared-21-C-os45wN.js'; // TurnStatus: K43 (status and step line), xh (trailing), qq (elapsed)
const PANE_COUNTS = 'c9741ff64-BtNWt3W7.js'; // d2 (the Changes pane's counts; the file header c165e649d cA draws it at text-body)
const TONES = 'shared-27-Ctwsfxyq.js'; // Si / uG5 (sidebar PR card counts)
const ET = 'c227f4d5e-B-FYKrwT.js#ET';
const STEP36 = 'c734f318c-SHcb2X2p.js', FRAME36 = 'shared-frame-6jtSkIit.js';
const numberFormat = (n) => `${n}.toLocaleString()`; // hr(): Intl.NumberFormat(locale), as src/source-git-counts.jsx formats it

// The tinted "pill" halves (h-control-nested, bg-git-added / bg-git-removed, 11px) are gone: sQ is plain text at the size of the
// line it sits in, a zero side is not drawn, and the numbers are grouped. sQ has no `compact` / `variant` any more.
const diffIndicatorPorts = [
  { item: 'diff-counts', official: `${COUNTS}#sQ`, binding: ET,
    from: 'let d=i?CT:ST,f=`${d} ${wT}`,p=J0($,9)?K0($,9,y("span",{children:_T})):$[9],m=J2($,10,t,f)?K2($,10,t,f,E("span",{"aria-hidden":!0,className:f,children:[p,t]})):$[12],',
    to: `let f="text-[color:var(--cds-text-diff-added)]",p=J0($,9)?K0($,9,y("span",{className:"cds-diff-sign",children:_T})):$[9],m=J2($,10,t,f)?K2($,10,t,f,t>0&&E("span",{"aria-hidden":!0,className:f,children:[p,${numberFormat('t')}]})):$[12],`,
    evidence: ['t>0&&UK("span",{"aria-hidden":!0,className:"text-[color:var(--cds-text-diff-added)]",children:An(Se("span","cds-diff-sign","+"),c(t))})', 'c=hr()'],
    why: 'the added count is plain text in --cds-text-diff-added, grouped, and left out when it is 0' },
  { item: 'diff-counts', official: `${COUNTS}#sQ`, binding: ET,
    from: 'h=`${d} ${TT}`,g=J0($,13)?K0($,13,y("span",{children:vT})):$[13],_=J2($,14,n,h)?K2($,14,n,h,E("span",{"aria-hidden":!0,className:h,children:[g,n]})):$[16],',
    to: `h="text-danger",g=J0($,13)?K0($,13,y("span",{className:"cds-diff-sign",children:vT})):$[13],_=J2($,14,n,h)?K2($,14,n,h,n>0&&E("span",{"aria-hidden":!0,className:h,children:[g,${numberFormat('n')}]})):$[16],`,
    evidence: ['n>0&&UK("span",{"aria-hidden":!0,className:"text-danger",children:An(Se("span","cds-diff-sign","\\u2212"),c(n))})'],
    why: 'the removed count is plain text in text-danger, grouped, and left out when it is 0' },
  { item: 'diff-counts', official: `${COUNTS}#sQ`, binding: ET,
    from: 'S=i?xT:bT;',
    to: 'S="cds-diff-counts font-medium";',
    evidence: ['XZ("cds-diff-counts font-medium",i)'],
    why: 'the counts\' box is .cds-diff-counts (gap-xs, no fill, the text size of an assistant message)' },
  { item: 'diff-counts', official: `${COUNTS}#sQ`, binding: ET,
    from: '"cds-reset group/diff outline-none focus-visible:outline-hidden',
    to: '"cds-reset outline-none focus-visible:outline-hidden',
    evidence: ['XZ("cds-diff-counts font-medium","cds-reset outline-none focus-visible:outline-hidden transition-shadow duration-fast focus-visible:shadow-focus",i)'],
    why: 'the clickable counts have no hover fill to group' },
];

// tr() / Ce() (3.6556.2: the "color" part on and no CDS theme) chose text-secondary over text-muted for the resting text of a
// status row; 19.39161.7 has only text-secondary.
const statusInkPorts = [
  { item: 'tool-row-ink', official: `${STATUS}#K43`, binding: `${STEP36}#N`,
    from: 'a=Ce(),', to: 'a=!0,',
    evidence: ['className:"flex h-[1lh] shrink-0 items-center self-start text-secondary",children:Ae?'],
    why: 'the disclosure caret is text-secondary at rest' },
  { item: 'tool-row-ink', official: `${STATUS}#K43`, binding: `${STEP36}#tt`,
    from: 'e=Ce()?Ye:"text-muted"', to: 'e=Ye',
    evidence: ['className:"flex h-[1lh] shrink-0 items-center self-start text-secondary",children:Ae?gl(E,{name:"CaretRight",size:"sm"})'],
    why: 'the navigation chevron is text-secondary at rest' },
  { item: 'tool-row-ink', official: `${STATUS}#K43`, binding: `${STEP36}#Et`,
    from: 'st=Ce()', to: 'st=!0',
    evidence: ['Ut,"text-secondary",e.alignClass)'],
    why: 'a step\'s label ("Read", "Edited") is text-secondary at rest' },
  { item: 'tool-row-ink', official: `${STATUS}#K43`, binding: `${STEP36}#Ft`,
    from: 'jn=Ce()', to: 'jn=!0',
    evidence: ['Ut,"text-secondary",e.alignClass)'],
    why: 'a status row\'s label is text-secondary at rest' },
  { item: 'tool-row-ink', official: `${STATUS}#xh`, binding: `${FRAME36}#VI`,
    from: 'n=tr()', to: 'n=!0',
    evidence: ['"inline-flex h-[1lh] min-w-0 shrink-0 items-center text-secondary tabular-nums"'],
    why: 'the trailing segments are text-secondary' },
  { item: 'tool-row-ink', official: `${STATUS}#qq`, binding: `${FRAME36}#EI`,
    from: 'a=tr()?CI:"text-muted"', to: 'a=CI',
    evidence: ['className:"shrink-0 text-secondary tabular-nums"'],
    why: 'the elapsed time is text-secondary' },
];

/** c60636ac6 Qe's default inks, on whichever cut of that chunk an area holds. */
export const gitCountInkPorts = (chunk) => [
  { item: 'diff-counts', official: `${GIT_COUNTS}#n5`, binding: `${chunk}#Qe`,
    from: '"text-git-added"', to: '"text-success dark:text-git-added"',
    evidence: ['addedClassName:c="text-success dark:text-git-added"'],
    why: 'the added count is text-success (dark: text-git-added)' },
  { item: 'diff-counts', official: `${GIT_COUNTS}#n5`, binding: `${chunk}#Qe`,
    from: '"text-git-removed"', to: '"text-danger"',
    evidence: ['removedClassName:l="text-danger"'],
    why: 'the removed count is text-danger' },
];
const QE36 = 'c60636ac6-xYOM0GQX.js';

/** src/generated/pierre-changes (3.6556.2 c44d00c7f aa): the Changes pane's file header. The tree and Go to file are host rows
 * (source-git-counts.jsx DiffPairCounts, the same d2). */
const HEADER36 = 'c44d00c7f-Cr1FDL2F.js#aa';
export const pierreChangesPorts19 = () => ports19([
  { item: 'diff-counts', official: `${PANE_COUNTS}#d2`, binding: HEADER36,
    from: 'n("span",{className:"text-git-added",children:n(J,{defaultMessage:"+{count}",id:"jNJRxPKuXP",values:{count:i}})})',
    to: `i>0&&n("span",{"aria-hidden":!0,className:"text-success in-data-highlighted:text-primary",children:n(J,{defaultMessage:"+{count}",id:"jNJRxPKuXP",values:{count:${numberFormat('i')}}})})`,
    evidence: ['t>0&&It("span",{"aria-hidden":!0,className:"text-success in-data-highlighted:text-primary",children:y4(gZ,"+{count}","jNJRxPKuXP",{count:i(t)})})'],
    why: 'the added count is text-success, grouped, and left out when it is 0' },
  { item: 'diff-counts', official: `${PANE_COUNTS}#d2`, binding: HEADER36,
    from: 'n("span",{className:"text-git-removed",children:n(J,{defaultMessage:"\\u2212{count}",id:"usoerJl4T8",values:{count:a}})})',
    to: `a>0&&n("span",{"aria-hidden":!0,className:"text-danger in-data-highlighted:text-primary",children:n(J,{defaultMessage:"\\u2212{count}",id:"usoerJl4T8",values:{count:${numberFormat('a')}}})})`,
    evidence: ['n>0&&It("span",{"aria-hidden":!0,className:"text-danger in-data-highlighted:text-primary",children:y4(gZ,"\\u2212{count}","usoerJl4T8",{count:i(n)})})'],
    why: 'the removed count is text-danger, grouped, and left out when it is 0' },
  { item: 'diff-counts', official: `${PANE_COUNTS}#d2`, binding: HEADER36,
    from: 'o("span",{dir:"ltr",className:"flex shrink-0 items-center gap-0.5 text-body tabular-nums",children:[L,te]})',
    to: '(i>0||a>0)&&o("span",{dir:"ltr",className:"flex shrink-0 items-center gap-0.5 tabular-nums [font-feature-settings:\'case\'] text-body",children:[L,te,n("span",{className:"sr-only",children:n(J,{defaultMessage:"{additions} added, {deletions} removed",id:"AUUK+jFHU3",values:{additions:i,deletions:a}})})]})',
    evidence: ['if(t===0&&n===0)return null', '"flex shrink-0 items-center gap-0.5 tabular-nums [font-feature-settings:\'case\']"', 'fx("span","sr-only",y4(gZ,"{additions} added, {deletions} removed","AUUK+jFHU3",{additions:t,deletions:n}))', 'UK("span",{dir:"ltr",className:a,children:An(o,s,c)})'],
    why: 'the counts use case-sensitive forms, name themselves for assistive technology, and draw nothing for 0 / 0' },
]);

/** src/generated/transcript-rows (3.6556.2): the tool group's and the tool rows' DiffIndicator. */
export const transcriptRowsPorts19 = () => ports19(diffIndicatorPorts);
/** src/generated/working-line (3.6556.2): TurnStatus and TurnStatus.Step. */
export const workingLinePorts19 = () => ports19(statusInkPorts);
/** src/generated/r3b-transcript (3.6556.2): the turn edits card's counts. */
export const r3bTranscriptPorts19 = () => ports19(gitCountInkPorts(QE36));
/** src/generated/session-rail-changes (3.6556.2): the rail's Changes row and PR rows. */
export const sessionRailChangesPorts19 = () => ports19(gitCountInkPorts(QE36));
/** src/generated/code-current/sidebar-pr-card.mjs (3.6556.2 shared-20 RE / zE); `from` is the formatted text that generator rewrites. */
export const sidebarPrCardPorts19 = (chunk) => ports19([
  { item: 'diff-counts', official: `${TONES}#uG5`, binding: `${chunk}#RE`,
    from: 'bold: { added: "font-medium text-git-opened", removed: "text-git-closed" }',
    to: 'bold: { added: "font-medium text-success dark:text-git-added", removed: "text-danger" }',
    evidence: ['bold:{added:"font-medium text-success dark:text-git-added",removed:"text-danger"}'],
    why: 'the card\'s counts are text-success (dark: text-git-added) and text-danger' },
  { item: 'diff-counts', official: `${TONES}#uG5`, binding: `${chunk}#RE`,
    from: 'added: "text-git-added opacity-70"', to: 'added: "text-success dark:text-git-added"',
    evidence: ['subtle:{added:"text-success dark:text-git-added"'],
    why: 'the subtle added count has the same ink at full strength' },
  { item: 'diff-counts', official: `${TONES}#uG5`, binding: `${chunk}#RE`,
    from: 'removed: "text-git-removed opacity-70"', to: 'removed: "text-danger"',
    evidence: ['subtle:{added:"text-success dark:text-git-added",removed:"text-danger"}'],
    why: 'the subtle removed count has the same ink at full strength' },
  { item: 'diff-counts', official: `${TONES}#Si`, binding: `${chunk}#zE`,
    from: 'o = `+${t}`', to: 'o = `+${t.toLocaleString()}`',
    evidence: ['s=`+${J2($,0,t,a)?K2($,0,t,a,a(t)):$[2]}`', 'a=hr()'],
    why: 'the added count is grouped' },
  { item: 'diff-counts', official: `${TONES}#Si`, binding: `${chunk}#zE`,
    from: 'u = `\\u2212${n}`', to: 'u = `\\u2212${n.toLocaleString()}`',
    evidence: ['u=`\\u2212${J2($,8,n,a)?K2($,8,n,a,a(n)):$[10]}`'],
    why: 'the removed count is grouped' },
  { item: 'diff-counts', official: `${TONES}#Si`, binding: `${chunk}#zE`,
    from: 'dir: "ltr", children: [s, d]', to: 'dir: "ltr", className: "[font-feature-settings:\'case\']", children: [s, d]',
    evidence: ['{dir:"ltr",className:"[font-feature-settings:\'case\']",children:OD(c,d)}'],
    why: 'the counts use case-sensitive forms' },
]);
