// Cowork progress panel, 4.16336.0 source contract (claude-4.16336.0-migrate-20261104, account2 batch 5, region
// cowork-progress): the same semantic roots extract-cowork-progress.mjs cuts from 3.6556.2 into
// src/generated/cowork-progress, cut from the frozen 4.16336.0 snapshot into the isolated graph
// src/generated/cowork-progress-v4. The 3.6556.2 output is untouched (staged double output; no production switch:
// src/source-surfaces.jsx SourceCoworkProgress keeps reading src/generated/cowork-progress).
//
//   c21f11e6d-Cyj5xu_D  lE  CoworkProgressSection          (3.6556.2 vT; chunk-internal, rendered by xE)
//                       uE  CoworkEmptyOutputs             (3.6556.2 yT; the illustrated empty Outputs body)
//                       fE  CoworkOutputsSection           (3.6556.2 xT; the Outputs / Working folder(s) section)
//                       bE  CoworkFolderInstructionsDialog (3.6556.2 kT; renders SC, the CLAUDE.md editor modal)
//   cc5a62f6f-CsfnfFRu  I   CoworkPanel (export h; 3.6556.2 F)       R  CoworkPanelSection (export n; 3.6556.2 L)
//                       O   coworkPanelRow (export a; 3.6556.2 T)   ne CoworkPanelMergedContext (export _)
//                       re  CoworkPanelSectionToggleContext (export g)  E CoworkPanelLayoutContext (export m; 3.6556.2 w)
//                       w   coworkPanelFlatLayout (export d; 3.6556.2 C)  C coworkPanelCardLayout (export u; 3.6556.2 S)
//   Removed upstream: 3.6556.2 Bb CoworkFileBrowserDialog (the "Browse files" dialog behind the GrowthBook gate
//   claudeai_cowork_file_explorer_main). 4.16336.0 has no "cowork.file_explorer.opened" event, no gate key and no
//   "Browse files" (LPKxPHsYaQ) action in the Outputs section (fE): there is nothing to cut, so this graph does not
//   export the name (recorded in provenance.json `removedRoots`).
//
// Machinery: the shared runSlicer engine (scripts/extract-working-line.mjs, not changed here):
//   - sourceContract scripts/official-4.16336.0.mjs (vendor-frame React aliases checked against their declarators);
//   - sharedGraph 'cds-core' (CDS names are cds-core publicNames; cds-core module state without a publicName stops
//     generation, D46); the reviewed cds-core manifest sha256 is pinned (CDS_CORE_MANIFEST_SHA256);
//   - linkedAreas (D1, plan.json cowork-progress `linked`): cowork-scheduled-v4, files-changes-v4, routines-shared-v4 —
//     every binding one of them already holds and exports is imported from it, never cut again; the ten pure bindings
//     files-changes-v4 cuts without exporting are cut again here (linkedCopies, each with its reason);
//   - host boundaries as localAdapters (file#local): the same official services the 3.6556.2 graph adapts (now in their
//     4.16336.0 chunks/locals) plus the account / analytics / config hooks routines-shared-v4 and cowork-scheduled-v4
//     adapt for the same bindings. src/source-cowork-progress-v4-adapters.jsx only re-exports those existing host
//     adapters. Each original is pinned by features and by its raw declaration sha256 (ADAPTER_PINS).
// Roots are located on the official AST: each root is the only top-level declaration of its chunk whose raw text has
// the probe and whose prettier form carries every feature, under the reviewed local, with its raw declaration sha256
// pinned (ROOT_PINS). No pin is ever refreshed by a script.
//
// Illustrations: lE / uE render the empty-state art at "/images/illustrations/session-{progress,artifacts}[-dark].svg"
// (byte-identical to 3.6556.2 and to the served copies in public/images/illustrations, recorded in provenance.json).
// runSlicer has no rewrite for that root-relative path (the 3.6556.2 own engine rewrote it to "./images/…" for file://);
// the emitted text keeps the original path — a cutover item, not handled by editing generated text.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import * as official from './official-4.16336.0.mjs';
import { runSlicer, readSource, featureText, assertFeatures } from './extract-working-line.mjs';
import { ports6 } from './official-6-ports.mjs';
import { portsLive, mergeRewrites } from './official-live-ports.mjs';
import { fileKindPorts6 } from './cowork-6-ports.mjs';

// ── claude-6.28899.6-1to1-20261130 lane cowork (FIDELITY POLICY 3; scripts/official-6-ports.mjs, runSlicer rewrites) ──
// cds-core stays 4.16336.0 (plan/foundation-handoff.json), so this area keeps its 4.16336.0 cut and provenance; the
// reviewed 6.28899.6 changes to its declarations are reproduced as exact rewrites of the 4.16 minified text, each citing
// the 6.28899.6 chunk#local whose raw text carries the `evidence`. Names in `to` are the 4.16 declaration's own locals.
const P4 = { col: 'cc5a62f6f-CsfnfFRu.js', todo: 'c4038fd41-DJ01Davd.js', s120: 'shared-120-DCdTP1_5.js', panel: 'c21f11e6d-Cyj5xu_D.js' };
const C6 = 'cc5a62f6f-BAf5rUAx.js', T6 = 'c4038fd41-BTlCQBfH.js';
export const PORTS_6 = [
  // cowork-03: the docked panel chrome grounds the card (6 shared-100 ad, exported `i`, read by ce5658dc8#xh as the card
  // chrome): `bg-[…]` became `ground-[…]` (background + --cds-ground / --cds-ground-line / scroll-fade / focus-shadow).
  { item: 'cowork-03', official: 'shared-100-Clpp0bXi.js#ad', binding: `${P4.s120}#Xn`,
    from: 'bg-[var(--df-sidebar-bg,var(--cds-surface-1))]', to: 'ground-[var(--df-sidebar-bg,var(--cds-surface-1))]',
    evidence: ['"dframe-card rounded-lg ground-[var(--df-sidebar-bg,var(--cds-surface-1))] [box-shadow:var(--df-shadow-card,none)]'],
    why: 'the panel card chrome sets its ground (ground-[…]) instead of a plain background' },
  // cowork-03: progress nodes stand on the ground (bg-ground + ring-2 ring-ground) instead of the --panel-card-surface var.
  { item: 'cowork-03', official: `${T6}#B`, binding: `${P4.todo}#H`,
    from: 'rounded-full bg-[var(--panel-card-surface,var(--cds-surface-1))] text-secondary shadow-[0_0_0_2px_var(--panel-card-surface,var(--cds-surface-1))]"',
    to: 'rounded-full bg-ground text-secondary ring-2 ring-ground"', evidence: ['rounded-full bg-ground text-secondary ring-2 ring-ground"'],
    why: 'the completed-step node is grounded and ringed with the ground colour' },
  { item: 'cowork-03', official: `${T6}#V`, binding: `${P4.todo}#U`,
    from: 'rounded-full bg-[var(--panel-card-surface,var(--cds-surface-1))] shadow-[0_0_0_2px_var(--panel-card-surface,var(--cds-surface-1))]"',
    to: 'rounded-full bg-ground ring-2 ring-ground"', evidence: ['-translate-y-1/2 rounded-full bg-ground ring-2 ring-ground"'],
    why: 'the current-step node is grounded and ringed with the ground colour' },
  { item: 'cowork-03', official: `${T6}#V`, binding: `${P4.todo}#U`,
    from: 'text-muted-as-secondary shadow-[0_0_0_2px_var(--panel-card-surface,var(--cds-surface-1))]"', to: 'text-muted-as-secondary ring-2 ring-ground"',
    evidence: ['rounded-full bg-current text-muted-as-secondary ring-2 ring-ground"'], why: 'the pending-step dot is ringed with the ground colour' },
  { item: 'cowork-03', official: `${T6}#L`, binding: `${P4.todo}#z`, from: 'from-bg-100 via-bg-100 to-transparent', to: 'from-surface-1 via-surface-1 to-transparent',
    why: 'the todo row action fade runs from surface-1' },
  { item: 'cowork-03', official: `${T6}#ne`, binding: `${P4.todo}#ne`, from: '"group/fold relative flex shrink-0 items-stretch gap-2.5 text-start focus:outline-none"',
    to: '"group/fold relative flex shrink-0 items-stretch gap-2.5 text-start focus:outline-none focus-visible:outline-hidden forced-colors:focus-visible:-outline-offset-2"',
    why: 'the fold button hides the focus outline (forced colours keep an inset one)' },
  // cowork-01: the section header row is presentational (6 #N); a real <button data-section-toggle> (6 #ce, inlined as
  // an element: same DOM) is the focusable control, the row draws its ring with has-[] (6 #oe, inlined with the 4.16
  // desktop-frame local `ce`), and a click on the row focuses the toggle and toggles (6 #se + #j + shared-frame Ze, inlined).
  { item: 'cowork-01', official: `${C6}#N`, binding: `${P4.col}#R`,
    from: 'group-hover/section-header:opacity-100 group-focus-visible/section-header:opacity-100"',
    to: 'group-hover/section-header:opacity-100 group-has-[[data-section-toggle]:focus-visible]/section-header:opacity-100"',
    why: 'the hover-only caret also shows while the toggle has keyboard focus' },
  { item: 'cowork-01', official: `${C6}#N`, binding: `${P4.col}#R`,
    from: 'transition-opacity duration-200 ease-[cubic-bezier(0,0,0.2,1)]"', to: 'transition-opacity duration-200 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none"',
    why: 'the caret fade honours reduced motion' },
  { item: 'cowork-01', official: `${C6}#N`, binding: `${P4.col}#R`,
    from: 't(c,{density:"compact",className:fe,children:ue})', to: 't("div",{className:fe,children:ue})', evidence: ['i("div",{className:me,children:fe})'],
    why: '6.28899.6 has no density: the header actions sit in a plain div (no nested compact CdsRoot)' },
  { item: 'cowork-01', official: `${C6}#N`, binding: `${P4.col}#R`,
    from: 'n("div",{role:"button",tabIndex:0,onClick:g,onKeyDown:e=>{e.target===e.currentTarget&&(e.key==="Enter"||e.key===" ")&&(e.preventDefault(),g())},"aria-expanded":h,"data-section-header":"",className:e("group/section-header can-focus w-full flex items-center justify-between text-start select-none draggable-none",L&&"shrink-0",P&&N&&"focus-visible:outline-none",F,S),children:[n("span",{id:l,className:e("flex items-center gap-1 min-w-0",P&&N&&"rounded-sm group-focus-visible/section-header:outline-2 group-focus-visible/section-header:outline-offset-2 group-focus-visible/section-header:outline-fill-accent"),children:[V,N&&J]}),Y,X]})',
    to: 'n("div",{role:"presentation",onClick:ev=>{ev.currentTarget.contains(ev.target?.nodeType===1?ev.target:null)&&(ev.currentTarget.querySelector("[data-section-toggle]")?.focus({preventScroll:!0}),g())},"data-section-header":"",className:e("group/section-header w-full flex items-center justify-between cursor-interactive select-none draggable-none",L&&"shrink-0",!(P&&N)&&e("has-[[data-section-toggle]:focus-visible]:outline-2 has-[[data-section-toggle]:focus-visible]:-outline-offset-2 forced-colors:outline-[color:Highlight]",ce?"has-[[data-section-toggle]:focus-visible]:rounded-lg":"has-[[data-section-toggle]:focus-visible]:rounded-card"),F,S),children:[n("button",{type:"button",id:l,"aria-expanded":h,"data-section-toggle":"","data-testid":"activity-section-toggle",className:e("hide-focus-ring flex items-center gap-1 min-w-0 scroll-my-3 text-start",!(P&&N)?"outline-none":"rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fill-accent"),children:[V,N&&J]}),Y,X]})',
    evidence: ['t("div",{role:"presentation",onClick:e=>se(e,h),"data-section-header":"",className:a("group/section-header w-full flex items-center justify-between cursor-interactive select-none draggable-none",R&&"shrink-0",!(F&&P)&&oe(N),I,S),children:[t(ce,{id:c,isExpanded:p,ringOnRow:!(F&&P),children:[H,P&&J]}),Y,X]})'],
    why: 'the header row is role=presentation; its toggle is a <button aria-expanded data-section-toggle>' },
  { item: 'cowork-01', official: `${C6}#ce`, binding: `${P4.col}#R`, from: 'n("button",{type:"button",id:l,"aria-expanded":h,"data-section-toggle":"","data-testid":"activity-section-toggle",className:e("hide-focus-ring flex items-center gap-1 min-w-0 scroll-my-3 text-start",!(P&&N)?"outline-none":',
    to: 'n("button",{type:"button",id:l,"aria-expanded":h,"data-section-toggle":"","data-testid":"activity-section-toggle",className:e("hide-focus-ring flex items-center gap-1 min-w-0 scroll-my-3 text-start",!(P&&N)?"outline-none":',
    evidence: ['i("button",{type:"button",id:t,"aria-expanded":n,"data-section-toggle":"","data-testid":"activity-section-toggle",className:l,children:s})', 'c=r?"outline-none":"rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fill-accent"', 'a("hide-focus-ring flex items-center gap-1 min-w-0 scroll-my-3 text-start",c,o)'],
    why: 'citation of the inlined toggle button (CoworkPanelSectionToggle): same element, attributes and classes' },
  { item: 'cowork-01', official: `${C6}#oe`, binding: `${P4.col}#R`, from: '!(P&&N)&&e("has-[[data-section-toggle]:focus-visible]:outline-2', to: '!(P&&N)&&e("has-[[data-section-toggle]:focus-visible]:outline-2',
    evidence: ['a("has-[[data-section-toggle]:focus-visible]:outline-2 has-[[data-section-toggle]:focus-visible]:-outline-offset-2 forced-colors:outline-[color:Highlight]",e?"has-[[data-section-toggle]:focus-visible]:rounded-lg":"has-[[data-section-toggle]:focus-visible]:rounded-card")'],
    why: 'citation of the inlined row focus ring (desktop frame: rounded-lg, else rounded-card)' },
  { item: 'cowork-01', official: `${C6}#se`, binding: `${P4.col}#R`, from: 'ev.currentTarget.contains(ev.target?.nodeType===1?ev.target:null)&&(ev.currentTarget.querySelector("[data-section-toggle]")?.focus({preventScroll:!0}),g())',
    to: 'ev.currentTarget.contains(ev.target?.nodeType===1?ev.target:null)&&(ev.currentTarget.querySelector("[data-section-toggle]")?.focus({preventScroll:!0}),g())',
    evidence: ['e.currentTarget.contains(l(e.target))&&(j(e.currentTarget)?.focus({preventScroll:!0}),t())'],
    why: 'citation of the inlined row click (l = shared-frame Ze `e?.nodeType===1?e:null`, j = `e.querySelector("[data-section-toggle]")`)' },
  // cowork-02: the open body and a capped content layer pad 0.5rem under the header (re = "pt-2 -mt-2"); the cap grows by 0.25rem.
  { item: 'cowork-02', official: `${C6}#N`, binding: `${P4.col}#R`, from: 'Te=M&&"pt-1 -mt-1"', to: 'Te=M&&"pt-2 -mt-2"', evidence: ['De=M&&re,'],
    why: 'the open body pads pt-2 -mt-2 (re)' },
  { item: 'cowork-02', official: `${C6}#N`, binding: `${P4.col}#R`, from: 'ke=C&&"overflow-y-auto pt-1 -mt-1"', to: 'ke=C&&"overflow-y-auto"', evidence: ['Ae=w&&"overflow-y-auto",'],
    why: 'a capped content layer scrolls; its padding moves to Ne' },
  { item: 'cowork-02', official: `${C6}#N`, binding: `${P4.col}#R`, from: 'scroll-fade-y scroll-fade-size-10 pt-1 -mt-1"', to: 'scroll-fade-y scroll-fade-size-10"',
    evidence: ['Me=R&&"min-h-0 overflow-y-auto scroll-fade-y scroll-fade-size-10",'], why: 'a shrinking content layer\'s padding moves to Ne' },
  { item: 'cowork-02', official: `${C6}#N`, binding: `${P4.col}#R`, from: 'e("pointer-events-auto",I,ke,Z,Ae,x)', to: 'e("pointer-events-auto",I,ke,Z,Ae,(!!C||L)&&"pt-2 -mt-2",x)',
    evidence: ['le=!!w||R,', 'Ne=le&&re,', 'a("pointer-events-auto",L,Ae,je,Me,Ne,x)'], why: 'a capped or shrinking content layer pads pt-2 -mt-2 (Ne = (!!maxContentHeight || shrinks) && re)' },
  // cowork-05: the Outputs section's "Instructions · CLAUDE.md" rows (6 ce5658dc8#dh, 4.16 c21f11e6d fE) hover with the
  // ghost fill; the per-folder row also insets its focus outline.
  { item: 'cowork-05', official: 'ce5658dc8-Bq4Y0bZt.js#dh', binding: 'c21f11e6d-Cyj5xu_D.js#fE',
    from: 'writeLocalFile&&l&&(r?p(qT,{onClick:()=>g(!0)}):h("button",{type:"button",onClick:()=>g(!0),className:"flex items-center gap-2.5 py-1.5 px-1 rounded -mx-1 hover:bg-surface-0 w-full text-start"',
    to: 'writeLocalFile&&l&&(r?p(qT,{onClick:()=>g(!0)}):h("button",{type:"button",onClick:()=>g(!0),className:"flex items-center gap-2.5 py-1.5 px-1 rounded -mx-1 hover:bg-fill-ghost-hover w-full text-start"',
    evidence: ['writeLocalFile&&f&&(a?u(qm,{onClick:()=>_(!0)}):i("button",{type:"button",onClick:()=>_(!0),className:"flex items-center gap-2.5 py-1.5 px-1 rounded -mx-1 hover:bg-fill-ghost-hover w-full text-start"'],
    why: 'the single-folder Instructions row hovers with the ghost fill' },
  { item: 'cowork-05', official: 'ce5658dc8-Bq4Y0bZt.js#dh', binding: 'c21f11e6d-Cyj5xu_D.js#fE',
    from: 'writeLocalFile&&(r?p(qT,{onClick:()=>g(!0)}):h("button",{type:"button",onClick:()=>g(!0),className:"flex items-center gap-2.5 py-1.5 px-1 rounded -mx-1 hover:bg-surface-0 w-full text-start"',
    to: 'writeLocalFile&&(r?p(qT,{onClick:()=>g(!0)}):h("button",{type:"button",onClick:()=>g(!0),className:"flex items-center gap-2.5 py-1.5 px-1 rounded -mx-1 hover:bg-fill-ghost-hover w-full text-start focus-visible:-outline-offset-2"',
    evidence: ['writeLocalFile&&(a?u(qm,{onClick:()=>_(!0)}):i("button",{type:"button",onClick:()=>_(!0),className:"flex items-center gap-2.5 py-1.5 px-1 rounded -mx-1 hover:bg-fill-ghost-hover w-full text-start focus-visible:-outline-offset-2"'],
    why: 'the per-folder Instructions row hovers with the ghost fill and insets its focus outline' },
  // cowork-14: archives (6 c6d95df57#de: the extension list shared-174 Ev ["zip","tar","gz","rar","7z","bz2","xz","tgz"],
  // inlined) are the archive kind, drawn with the plain File icon (#P); the icon-name reverse map drops Archive (#F).
  { item: 'cowork-14', official: 'c6d95df57-C6Rv83st.js#P', binding: 'shared-38-DyF0_Fim.js#po', from: 'archive:{icon:"Archive",hue:"gray"}', to: 'archive:{icon:"File",hue:"gray"}',
    why: 'archives use the File icon (gray)' },
  { item: 'cowork-14', official: 'c6d95df57-C6Rv83st.js#F', binding: 'shared-38-DyF0_Fim.js#ho', from: 'Globe:"webPage",Archive:"archive"}', to: 'Globe:"webPage"}',
    evidence: ['Code:"code",Image:"image",Globe:"webPage"}'], why: 'no Archive icon name maps to a kind any more' },
  { item: 'cowork-14', official: 'c6d95df57-C6Rv83st.js#de', binding: 'shared-38-DyF0_Fim.js#go', from: 'q.includes(n)?"audio":ho[e]',
    to: 'q.includes(n)?"audio":["zip","tar","gz","rar","7z","bz2","xz","tgz"].includes(n)?"archive":ho[e]', evidence: ['x.includes(n)?"audio":b.includes(n)?"archive":F[e]'],
    why: 'an archive extension is the archive kind (b = shared-174 Ev, inlined)' },
  { item: 'cowork-14', official: 'shared-174-Uzjlgfhw.js#Ev', binding: 'shared-38-DyF0_Fim.js#go', from: '["zip","tar","gz","rar","7z","bz2","xz","tgz"]', to: '["zip","tar","gz","rar","7z","bz2","xz","tgz"]',
    evidence: ['Ev=["zip","tar","gz","rar","7z","bz2","xz","tgz"]'], why: 'citation of the inlined archive extension list' },
  // cowork-14, panel rows: the outputs list draws its icon through shared-9 FT (jT[ET(path)]); 6.28899.6 shared-12 Ir
  // (Mr[Dr(path)]) classifies archives as doc (jr) and its icon table Mr has no archive entry, so archives draw File.
  { item: 'cowork-14', official: 'shared-12-DKR53H0E.js#jr', binding: 'shared-9-BgdM6Y1f.js#AT', from: 'if(Yw.has(e))return"archive";',
    to: 'if(Yw.has(e))return"doc";', evidence: ['if(br.has(e))return"doc";'], why: 'archive extensions are the doc kind (File icon) in the file-path icon' },
  { item: 'cowork-14', official: 'shared-12-DKR53H0E.js#Mr', binding: 'shared-9-BgdM6Y1f.js#jT', from: 'image:"Image",archive:"Archive",skill:"Scroll"}',
    to: 'image:"Image",skill:"Scroll"}', why: 'the file-path icon table has no Archive entry' },
  ...fileKindPorts6(),
  { item: 'cowork-02', official: `${C6}#N`, binding: `${P4.col}#R`, from: 'C?{maxHeight:C}:void 0', to: 'C?{maxHeight:`calc(${C} + 0.25rem)`}:void 0',
    evidence: ['w?{maxHeight:`calc(${w} + 0.25rem)`}:void 0'], why: 'the cap includes the extra 0.25rem of top padding' },
  // ── fix pass 2 (cowork/fix2) ──
  // cowork-19: every panel hover that was hover:bg-surface-0 is hover:bg-fill-ghost-hover in 6.28899.6 (Scratchpad toggle
  // #hm, folder header row #Gm, connected-files toggle #Yl); cowork-20: the Scratchpad block drops border-border-300 and its
  // clipping layers (Scratchpad, folder group, connected files) bleed into the scrollbar gutter ("-me-2 pe-2", 6 builds it
  // as f("min-h-0 overflow-hidden","-me-2 pe-2"), the same class string inlined here). 6 also inlines Bb ("mt-2 first:mt-0")
  // and still passes showOperationVerb:!0 to the non-flat Scratchpad list, both unchanged from 4.16.
  { item: 'cowork-20', official: 'ce5658dc8-Bq4Y0bZt.js#hm', binding: 'c21f11e6d-Cyj5xu_D.js#ET',
    from: 'f("mt-2 -mx-3 px-3 border-t-0.5 border-border-300 pt-2",u)', to: 'f("mt-2 -mx-3 px-3 border-t-0.5 pt-2",u)',
    evidence: ['f("mt-2 -mx-3 px-3 border-t-0.5 pt-2",p)'], why: 'the Scratchpad block\'s top rule uses the default border colour (no border-border-300)' },
  { item: 'cowork-19', official: 'ce5658dc8-Bq4Y0bZt.js#hm', binding: 'c21f11e6d-Cyj5xu_D.js#ET',
    from: 'text-muted-as-secondary hover:bg-surface-0 transition-colors"', to: 'text-muted-as-secondary hover:bg-fill-ghost-hover transition-colors"',
    evidence: ['className:"flex items-center gap-1 w-full py-1.5 px-1 -mx-1 rounded text-caption-regular font-sans text-muted-as-secondary hover:bg-fill-ghost-hover transition-colors"'],
    why: 'the Scratchpad toggle hovers with the ghost fill' },
  { item: 'cowork-20', official: 'ce5658dc8-Bq4Y0bZt.js#hm', binding: 'c21f11e6d-Cyj5xu_D.js#ET',
    from: 'p("div",{className:"min-h-0 overflow-hidden",children:p("div",{className:"ps-5 pt-1"', to: 'p("div",{className:"min-h-0 overflow-hidden -me-2 pe-2",children:p("div",{className:"ps-5 pt-1"',
    evidence: ['C=J0($,27)?K0($,27,f("min-h-0 overflow-hidden","-me-2 pe-2")):$[27]', 'u("div",{className:C,children:u("div",{className:"ps-5 pt-1"'],
    why: 'the Scratchpad list\'s clipping layer extends into the end gutter (-me-2 pe-2)' },
  { item: 'cowork-19', official: 'ce5658dc8-Bq4Y0bZt.js#Yl', binding: 'c21f11e6d-Cyj5xu_D.js#Hb',
    from: '"hover:bg-surface-0 transition-colors"', to: '"hover:bg-fill-ghost-hover transition-colors"', why: 'the connected-files toggle hovers with the ghost fill' },
  { item: 'cowork-20', official: 'ce5658dc8-Bq4Y0bZt.js#Yl', binding: 'c21f11e6d-Cyj5xu_D.js#Hb',
    from: 'p("div",{className:"min-h-0 overflow-hidden",children:p("div",{className:"mt-1",children:x})})',
    to: 'p("div",{className:"min-h-0 overflow-hidden -me-2 pe-2",children:p("div",{className:"mt-1",children:x})})',
    evidence: ['S=J0($,25)?K0($,25,f("min-h-0 overflow-hidden","-me-2 pe-2")):$[25]', 'u("div",{className:S,children:u("div",{className:"mt-1",children:C})})'],
    why: 'the connected-files list\'s clipping layer extends into the end gutter' },
  { item: 'cowork-19', official: 'ce5658dc8-Bq4Y0bZt.js#Gm', binding: 'c21f11e6d-Cyj5xu_D.js#GT',
    from: 'p(P,{density:"compact",children:h("div",{className:"group flex items-center gap-1 py-1.5 px-1 -mx-1 rounded hover:bg-surface-0 transition-colors",children:[B,V]})})',
    to: 'h("div",{className:"group flex items-center gap-1 py-1.5 px-1 -mx-1 rounded hover:bg-fill-ghost-hover transition-colors",children:[B,V]})',
    evidence: ['i("div",{className:"group flex items-center gap-1 py-1.5 px-1 -mx-1 rounded hover:bg-fill-ghost-hover transition-colors",children:[ie,ae]})'],
    why: 'the folder header row hovers with the ghost fill; 6.28899.6 has no density, so no nested compact CdsRoot' },
  { item: 'cowork-20', official: 'ce5658dc8-Bq4Y0bZt.js#Gm', binding: 'c21f11e6d-Cyj5xu_D.js#GT',
    from: 'h("div",{className:"min-h-0 overflow-hidden ps-5",children:[u,O&&j]})', to: 'h("div",{className:"min-h-0 overflow-hidden ps-5 -me-2 pe-2",children:[u,O&&j]})',
    evidence: ['i("div",{className:f("min-h-0 overflow-hidden ps-5","-me-2 pe-2"),children:[m,P&&R]})'], why: 'the folder group\'s clipping layer extends into the end gutter' },
  // cowork-24: further 6.28899.6 changes to this chunk's panel declarations (found by cowork/fix2/tools/areadiff.mjs).
  { item: 'cowork-24', official: 'ce5658dc8-Bq4Y0bZt.js#Jl', binding: 'c21f11e6d-Cyj5xu_D.js#Vb',
    from: '"-mx-2 -my-1 min-h-0 overflow-hidden px-2 py-1"', to: '"-mx-3 -my-1 min-h-0 overflow-hidden px-3 py-1"', why: 'the flat collapsible body bleeds 0.75rem each side' },
  { item: 'cowork-24', official: 'ce5658dc8-Bq4Y0bZt.js#Zd', binding: 'c21f11e6d-Cyj5xu_D.js#VS',
    from: 'p("span",{className:"text-muted-as-tertiary text-xs",children:s})', to: 'p("span",{className:"text-muted-as-secondary text-xs",children:s})',
    evidence: ['u("span",{className:"text-muted-as-secondary text-xs",children:c})'], why: 'the activity tooltip count line is muted-as-secondary' },
  { item: 'cowork-24', official: 'ce5658dc8-Bq4Y0bZt.js#ef', binding: 'c21f11e6d-Cyj5xu_D.js#HS',
    from: 'bg-page [box-shadow:0_0_0_2px_var(--cds-page-bg)]', to: 'bg-ground ring-2 ring-ground',
    evidence: ['"relative inline-flex rounded-full bg-ground ring-2 ring-ground ms-[calc(-1*var(--chip-stack-overlap))]"'],
    why: 'a context chip stands on the card ground and rings with it (the card sets --cds-ground, cowork-03)' },
  { item: 'cowork-24', official: 'ce5658dc8-Bq4Y0bZt.js#ef', binding: 'c21f11e6d-Cyj5xu_D.js#KS',
    from: 'C=i?"border-stronger bg-surface-1":"border-alpha-2 bg-surface-2 group-hover/chip:bg-fill-ghost-hover focus-visible:bg-fill-ghost-hover"',
    to: 'C=i?"border-stronger bg-surface-1 forced-colors:border-2 forced-colors:border-[color:Highlight]":"border-alpha-2 bg-surface-2 group-hover/chip:bg-fill-ghost-hover focus-visible:bg-fill-ghost-selected"',
    evidence: ['T=a?"border-stronger bg-surface-1 forced-colors:border-2 forced-colors:border-[color:Highlight]":"border-alpha-2 bg-surface-2 group-hover/chip:bg-fill-ghost-hover focus-visible:bg-fill-ghost-selected"'],
    why: 'a selected chip gets a forced-colours border; a focused chip takes the ghost-selected fill' },
  { item: 'cowork-24', official: 'ce5658dc8-Bq4Y0bZt.js#tf', binding: 'c21f11e6d-Cyj5xu_D.js#qS',
    from: '"[--cds-page-bg:var(--panel-card-surface,var(--df-sidebar-bg,var(--cds-surface-1)))]",', to: '',
    evidence: ['f("isolate flex flex-nowrap items-center py-1.5","[--chip-stack-overlap:6px]","ps-[var(--chip-stack-overlap)]")'],
    why: 'the chip stack no longer re-points --cds-page-bg (chips use the ground)' },
  { item: 'cowork-24', official: 'ce5658dc8-Bq4Y0bZt.js#ou', binding: 'c21f11e6d-Cyj5xu_D.js#Qb',
    from: 'p(Y,{name:"Download",size:"sm",bold:!0})', to: 'p(Y,{name:"Download",size:"md"})', evidence: ['u(w,{name:"Download",size:"md"})'],
    why: 'the Download all glyph is md, not bold sm' },
  // cowork-24, output rows (4.16 IS -> 6 Kd, wrapped by #fu): current row and pressed state classes, the Show in Folder
  // button reveals on its own row group (group/folder) and is described by the row name (a second useId, `ae`), and the
  // row div carries data-testid="activity-row" (#fu; its context menu only opens for downloadable outputs, which local
  // files never are, so `data-pressed` stays unset and the menu is not ported).
  { item: 'cowork-24', official: 'ce5658dc8-Bq4Y0bZt.js#Kd', binding: 'c21f11e6d-Cyj5xu_D.js#IS',
    from: 'ne=o?"bg-neutral-30 rounded-md":A&&"hover:bg-fill-ghost-hover"',
    to: 'ne=o?"current-nav-row bg-neutral-30 in-data-activity-panel-menu:bg-fill-ghost-hover rounded-md forced-colors:relative":A&&"hover:bg-fill-ghost-hover data-[pressed]:bg-fill-ghost-hover"',
    evidence: ['ge=c?"current-nav-row bg-neutral-30 in-data-activity-panel-menu:bg-fill-ghost-hover rounded-md forced-colors:relative":N&&"hover:bg-fill-ghost-hover data-[pressed]:bg-fill-ghost-hover"'],
    why: 'the current output row is a current-nav-row (forced colours keep it visible); a pressed row keeps the hover fill' },
  { item: 'cowork-24', official: 'ce5658dc8-Bq4Y0bZt.js#Kd', binding: 'c21f11e6d-Cyj5xu_D.js#IS',
    from: 'te=A&&"group cursor-interactive"', to: 'te=f(A&&"group cursor-interactive",j&&"group/folder")',
    evidence: ['me=N&&"group cursor-interactive",he=F&&"group/folder"', 'f("flex items-center gap-2.5 py-1.5 rounded",pe,me,he,ge)'],
    why: 'a row that can show its folder is a group/folder (same class order as me, he)' },
  { item: 'cowork-24', official: 'ce5658dc8-Bq4Y0bZt.js#Kd', binding: 'c21f11e6d-Cyj5xu_D.js#IS',
    from: 'group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"', to: 'group-hover/folder:opacity-100 focus-visible:opacity-100 transition-opacity"',
    evidence: ['"!size-5 text-muted-as-secondary flex-shrink-0 opacity-0 group-hover/folder:opacity-100 focus-visible:opacity-100 transition-opacity"'],
    why: 'the Show in Folder button appears on hover of its own row' },
  { item: 'cowork-24', official: 'ce5658dc8-Bq4Y0bZt.js#Kd', binding: 'c21f11e6d-Cyj5xu_D.js#IS',
    from: 'B=T(),V=E(!1)', to: 'B=T(),B6id=T(),V=E(!1)', evidence: ['ae=_(),oe=_()'],
    why: 'a second id names the row (useId is stable, so the memo slots below need no new dependency)' },
  { item: 'cowork-24', official: 'ce5658dc8-Bq4Y0bZt.js#Kd', binding: 'c21f11e6d-Cyj5xu_D.js#IS',
    from: 'p("span",{...U,className:J,dir:G,children:oe})', to: 'p("span",{id:B6id,...U,className:J,dir:G,children:oe})',
    evidence: ['u("span",{id:ae,...ue,className:Ce,dir:H,children:U})'], why: 'the row name carries that id' },
  { item: 'cowork-24', official: 'ce5658dc8-Bq4Y0bZt.js#Kd', binding: 'c21f11e6d-Cyj5xu_D.js#IS',
    from: '"aria-label":l.formatMessage({defaultMessage:"Show in Folder",id:"qJzHPN7NHs"}),onClick:M',
    to: '"aria-label":l.formatMessage({defaultMessage:"Show in Folder",id:"qJzHPN7NHs"}),"aria-describedby":B6id,onClick:M',
    evidence: ['"aria-label":m.formatMessage({defaultMessage:"Show in Folder",id:"qJzHPN7NHs"}),"aria-describedby":ae,onClick:I'],
    why: 'Show in Folder is described by the row name' },
  { item: 'cowork-24', official: 'ce5658dc8-Bq4Y0bZt.js#fu', binding: 'c21f11e6d-Cyj5xu_D.js#IS',
    from: 'h("div",{role:"presentation",onClick:k,...x,className:re,children:[K,ce,le,fe,pe,me]})',
    to: 'h("div",{"data-testid":"activity-row",role:"presentation",onClick:k,...x,className:re,children:[K,ce,le,fe,pe,me]})',
    evidence: ['u("div",{"data-testid":"activity-row",...n,"data-pressed":f})'], why: 'the output row div is the activity-row (Kd passes role/onClick/className through #fu)' },
  // cowork-24: the folder instructions dialog has no header description in 6.28899.6 (#Cf; the PHI hint below the editor,
  // cdecbec83 t, renders only for a "restricted" org and is null here).
  { item: 'cowork-24', official: 'ce5658dc8-Bq4Y0bZt.js#Cf', binding: 'c21f11e6d-Cyj5xu_D.js#SC',
    from: 'p(ie.Header,{showClose:!1,description:p(Q,{defaultMessage:"Use this to give Claude instructions for working in this folder.",id:"VOHzFFMkVd"}),children:',
    to: 'p(ie.Header,{showClose:!1,children:', evidence: ['u(z.Header,{showClose:!1,children:u(X,{defaultMessage:"Folder instructions",id:"dqW6sjmil4"})})'],
    why: 'the Folder instructions dialog header has no description line' },
  // ── cowork-r2-05: 6.28899.6 shared-9#ZD filename truncation, ce5658dc8#Gm/#Kd/#Qd/#wf ──
  { item: 'cowork-r2-05', official: 'shared-9-BGHwpAny.js#ZD', binding: 'shared-38-DyF0_Fim.js#aa',
    from: 'className:"min-w-0 overflow-hidden text-ellipsis whitespace-pre",children:o',
    to: 'dir:"ltr",className:"min-w-0 shrink-[100000] truncate",children:o',
    evidence: ['v("span",{dir:"ltr",className:"min-w-0 shrink-[100000] truncate",children:n})'],
    why: 'filename stem shrinks with shrink-[100000] truncate so extension stays un-truncated (shared-9#ZD)' },
  { item: 'cowork-r2-05', official: 'shared-9-BGHwpAny.js#ZD', binding: 'shared-38-DyF0_Fim.js#aa',
    from: 'className:"inline-flex min-w-0 max-w-full [text-decoration:inherit]"',
    to: 'className:"inline-flex max-w-full align-bottom"',
    evidence: ['className:"inline-flex max-w-full align-bottom"'],
    why: 'filename container uses inline-flex max-w-full align-bottom (shared-9#ZD)' },
  { item: 'cowork-r2-05', official: 'shared-9-BGHwpAny.js#ZD', binding: 'shared-38-DyF0_Fim.js#oa',
    from: 'className:"min-w-[1em] overflow-hidden text-ellipsis whitespace-pre"',
    to: 'dir:"ltr",className:"min-w-0 shrink-[100000] truncate"',
    evidence: ['v("span",{dir:"ltr",className:"min-w-0 shrink-[100000] truncate",children:n})'],
    why: 'folder segment uses shrink-[100000] truncate (shared-9#ZD)' },
  // Gm: span gets id, Go to folder button gets aria-describedby (both flat and card arms).
  { item: 'cowork-r2-05', official: 'ce5658dc8-Bq4Y0bZt.js#Gm', binding: 'c21f11e6d-Cyj5xu_D.js#GT',
    from: 'b=su(),x=w(e_),S=D(),',
    to: 'b=su(),G6id=_useId6(),x=w(e_),S=D(),',
    evidence: ['T=Z(),E=_(),D=g(qo),'],
    why: 'folder group allocates useId for aria-describedby (ce5658dc8#Gm)' },
  { item: 'cowork-r2-05', official: 'ce5658dc8-Bq4Y0bZt.js#Gm', binding: 'c21f11e6d-Cyj5xu_D.js#GT',
    from: '"aria-label":b.formatMessage({defaultMessage:"Go to folder",id:"Fk7Y4kOEei"}),onClick:E}):void 0):$[27],r=J5($,28,A,y,l,e,n)?K5($,28,A,y,l,e,n,p(zb,{label:A,',
    to: '"aria-label":b.formatMessage({defaultMessage:"Go to folder",id:"Fk7Y4kOEei"}),"aria-describedby":G6id,onClick:E}):void 0):$[27],r=J5($,28,A,y,l,e,n)?K5($,28,A,y,l,e,n,p(zb,{label:p("span",{id:G6id,children:A}),',
    evidence: ['u("span",{id:E,children:I})', '"aria-describedby":E,onClick:N'],
    why: 'flat folder group wraps label in span#id and links Go to folder via aria-describedby (ce5658dc8#Gm)' },
  { item: 'cowork-r2-05', official: 'ce5658dc8-Bq4Y0bZt.js#Gm', binding: 'c21f11e6d-Cyj5xu_D.js#GT',
    from: 'p("span",{className:"truncate text-caption-regular font-sans text-muted-as-secondary",children:A})',
    to: 'p("span",{id:G6id,className:"truncate text-caption-regular font-sans text-muted-as-secondary",children:A})',
    evidence: ['u("span",{id:E,className:"truncate text-caption-regular font-sans text-muted-as-secondary",children:I})'],
    why: 'card folder group label span gets id (ce5658dc8#Gm)' },
  { item: 'cowork-r2-05', official: 'ce5658dc8-Bq4Y0bZt.js#Gm', binding: 'c21f11e6d-Cyj5xu_D.js#GT',
    from: '"aria-label":b.formatMessage({defaultMessage:"Go to folder",id:"Fk7Y4kOEei"}),onClick:E})):$[60]',
    to: '"aria-label":b.formatMessage({defaultMessage:"Go to folder",id:"Fk7Y4kOEei"}),"aria-describedby":G6id,onClick:E})):$[60]',
    evidence: ['"aria-label":T.formatMessage({defaultMessage:"Go to folder",id:"Fk7Y4kOEei"}),"aria-describedby":E'],
    why: 'card folder group Go to folder button gets aria-describedby (ce5658dc8#Gm)' },
  // Kd: hostPath sr-only description + hidden attribute on sr-only span + aria-describedby when desc exists.
  { item: 'cowork-r2-05', official: 'ce5658dc8-Bq4Y0bZt.js#Kd', binding: 'c21f11e6d-Cyj5xu_D.js#IS',
    from: '...z?{"aria-disabled":!0,"aria-describedby":B}:{},',
    to: '"aria-disabled":z?!0:void 0,"aria-describedby":((m||t.hostPath!==void 0)&&[F,yp(t.hostPath??t.filePath)].filter(Boolean).join(". "))?B:void 0,',
    evidence: ['"aria-disabled":ie?!0:void 0,"aria-describedby":ne===null?void 0:oe,'],
    why: 'output row aria-describedby links to preview/hostPath sr-only description (ce5658dc8#Kd)' },
  { item: 'cowork-r2-05', official: 'ce5658dc8-Bq4Y0bZt.js#Kd', binding: 'c21f11e6d-Cyj5xu_D.js#IS',
    from: 'fe=J2($,73,F,B)?K2($,73,F,B,F!==null&&p("span",{id:B,className:"sr-only",children:F})):$[75],',
    to: 'fe=(()=>{let _d=((m||t.hostPath!==void 0)&&[F,yp(t.hostPath??t.filePath)].filter(Boolean).join(". "))||null;return _d!==null&&p("span",{id:B,className:"sr-only",hidden:H,children:_d})})(),',
    evidence: ['ne!==null&&u("span",{id:oe,className:"sr-only",hidden:le,children:ne})', '(y||t.hostPath!==void 0)&&[z,B].filter(Boolean).join(". ")||null'],
    why: 'output row sr-only description includes hostPath and sets hidden when interactive (ce5658dc8#Kd)' },
  // Qd: isFile uses filename component (sp / Kn) with "ms-1 me-0.5 text-body".
  { item: 'cowork-r2-05', official: 'ce5658dc8-Bq4Y0bZt.js#Qd', binding: 'c21f11e6d-Cyj5xu_D.js#WS',
    from: 'let $=J9(8),{name:t,rtl:n,isFile:r}=e,i=r!==void 0&&r,a=n?"rtl":"ltr",o=J2($,0,t,a)?K2($,0,t,a,lp(t,a)):$[2],s=i&&o;return o?J2($,5,s,t)?K2($,5,s,t,p("span",{className:"ms-1 me-0.5 flex min-w-0 text-body",children:s?p(sp,{name:t}):p("span",{dir:"auto",className:"min-w-0 truncate",children:t})})):$[7]:J1($,3,t)?K1($,3,t,p("span",{className:"ms-1 me-0.5 min-w-0 truncate text-body",children:t})):$[4]',
    to: 'let $=J9(8),{name:t,rtl:n,isFile:r}=e;if(r!==void 0&&r)return p("span",{className:"ms-1 me-0.5 text-body",children:p(sp,{name:t})});let a=n?"rtl":"ltr",o=J2($,0,t,a)?K2($,0,t,a,lp(t,a)):$[2];return o?J1($,5,t)?K1($,5,t,p("span",{className:"ms-1 me-0.5 flex min-w-0 text-body",children:p("span",{dir:"auto",className:"min-w-0 truncate",children:t})})):$[7]:J1($,3,t)?K1($,3,t,p("span",{className:"ms-1 me-0.5 min-w-0 truncate text-body",children:t})):$[4]',
    evidence: ['return r!==void 0&&r?J1($,0,t)?K1($,0,t,u(Kn,{className:"ms-1 me-0.5 text-body",children:t})):$[1]:'],
    why: 'chip name with isFile renders filename component with ms-1 me-0.5 text-body (ce5658dc8#Qd)' },
  // wf (SC / CC / xC): folder instructions editor passes isOpen, shows read-only textarea while loading, handles
  // changed_on_disk conflict banner ("This file changed on disk since you started editing.", Discard / Save anyway),
  // conflict error toast after close, and ConfirmDiscard.
  { item: 'cowork-r2-05', official: 'ce5658dc8-Bq4Y0bZt.js#Cf', binding: 'c21f11e6d-Cyj5xu_D.js#SC',
    from: 'p(CC,{sessionId:i,folderPath:r,onCancel:s,onSaved:n},u)',
    to: 'p(CC,{isOpen:t,sessionId:i,folderPath:r,onCancel:s,onSaved:n},u)',
    evidence: ['u(wf,{isOpen:t,sessionId:a,folderPath:r,onCancel:c,onSaved:n},f)'],
    why: 'pass isOpen into folder instructions editor body for post-close conflict detection (ce5658dc8#Cf/#wf)' },
  { item: 'cowork-r2-05', official: 'ce5658dc8-Bq4Y0bZt.js#wf', binding: 'c21f11e6d-Cyj5xu_D.js#CC',
    from: 'function CC(e){let $=J9(29),{sessionId:t,folderPath:n,onCancel:r,onSaved:i}=e,a=su(),o=ai(),{addError:s}=Oi(),[c,l]=_(""),u=E(""),[d,f]=_(!0),[m,g]=_(!1),y=`${n}/CLAUDE.md`,b,x;J3($,0,o,y,t)?(b=()=>{o.track({event_key:"cowork.memory_editor.opened",session_id:t});let e=!1;return bC({sessionId:t,claudeMdPath:y,analytics:o,setContent:e=>{u.current=e,l(e)},setIsLoading:f,isCancelled:()=>e}),()=>{e=!0}},x=[t,y,o],K4($,0,o,y,t,b,x)):(b=$[3],x=$[4]),S(b,x);let C=J5($,5,s,o,y,i,t)?K5($,5,s,o,y,i,t,()=>xC({sessionId:t,claudeMdPath:y,content:u.current,analytics:o,addError:s,onClose:i,setIsSaving:g})):$[10],w=J3($,11,a,d,c)?K3($,11,a,d,c,p("div",{children:d?p("div",{className:"flex items-center justify-center h-64 text-muted-as-secondary",children:p(Q,{defaultMessage:"Loading...",id:"gjBiyjshwX"})}):p("textarea",{defaultValue:c,onChange:e=>{u.current=e.target.value},"aria-label":a.formatMessage({defaultMessage:"Instructions",id:"Cntk+3fYyG"}),className:"w-full h-96 p-3 font-mono text-sm rounded-lg border bg-surface-1 text-primary resize-y focus:outline-none focus:ring-2 focus:ring-brand-100",placeholder:a.formatMessage({defaultMessage:`Example:\nThis folder contains marketing campaign briefs written for external agencies\nTone: direct and professional, not chatty\nKeep deliverables and timelines in a table format`,id:"RP0HgGFG5M"}),spellCheck:!1})})):$[14],T=J0($,15)?K0($,15,p(Q,{defaultMessage:"Cancel",id:"47FYwba+bI"})):$[15],D=J1($,16,r)?K1($,16,r,p(L,{variant:"secondary",onClick:r,children:T})):$[17],O=J0($,18)?K0($,18,p(Q,{defaultMessage:"Save",id:"jvo0vs3nF0"})):$[18],k=J3($,19,C,d,m)?K3($,19,C,d,m,p(L,{variant:"primary",onClick:C,disabled:d,busy:m,children:O})):$[22],A=J2($,23,D,k)?K2($,23,D,k,h(ie.Footer,{children:[D,k]})):$[25];return J2($,26,w,A)?K2($,26,w,A,h(v,{children:[w,A]})):$[28]}',
    to: 'function CC(e){let{isOpen:op,sessionId:t,folderPath:n,onCancel:r,onSaved:i}=e,a=su(),o=ai(),{addError:s}=Oi(),fref=E(null),u=E(""),base=E(""),[d,f]=_(!0),[cf,setCf]=_(),[m,g]=_(!1),openRef=E(op!==!1);openRef.current=op!==!1;let y=`${n}/CLAUDE.md`,vid=T(),showText=txt=>{base.current=txt,u.current=txt;let el=fref.current;el&&(el.value=txt,el.scrollTop=el.scrollHeight)};S(()=>{o.track({event_key:"cowork.memory_editor.opened",session_id:t});let cancelled=!1;return bC({sessionId:t,claudeMdPath:y,analytics:o,setContent:showText,setIsLoading:f,isCancelled:()=>cancelled}),()=>{cancelled=!0}},[t,y,o]);let doSave=replaces=>{g(!0);Promise.resolve(Te?.writeLocalFile?.(t,encodeURIComponent(y),u.current,replaces!==void 0?{replaces}:void 0)).then(res=>{if(res&&typeof res=="object"&&res.code==="changed_on_disk"){if(openRef.current&&fref.current){setCf(prev=>({onDisk:res.onDisk??"",refusals:(prev?.refusals??0)+1}));return}s(a.formatMessage({defaultMessage:"Your changes to {name} weren\\u2019t saved because the file changed on disk. Reopen the file to see the latest version.",id:"+0+47o3Ngm"},{name:"CLAUDE.md"}),{messageForLogging:"folder instructions conflict after close",errorContext:{tags:{source:"memory_editor_conflict"}}});return}if(!res)throw l(Error("File system is not available"),"File system is not available","literal");o.track({event_key:"cowork.memory_editor.saved",session_id:t,content_length:u.current.length}),i()},err=>{if(err?.code==="changed_on_disk"){if(openRef.current&&fref.current){setCf(prev=>({onDisk:err.onDisk??"",refusals:(prev?.refusals??0)+1}));return}s(a.formatMessage({defaultMessage:"Your changes to {name} weren\\u2019t saved because the file changed on disk. Reopen the file to see the latest version.",id:"+0+47o3Ngm"},{name:"CLAUDE.md"}),{messageForLogging:"folder instructions conflict after close",errorContext:{tags:{source:"memory_editor_conflict"}}});return}s(au({defaultMessage:"Failed to save changes. You can try again.",id:"ielWbYQkat"}),{error:err,errorContext:{tags:{source:"memory_editor_save"}}}),o.track({event_key:"cowork.memory_editor.save_failed",session_id:t})}).finally(()=>g(!1))},conflictBanner=cf&&h("div",{role:"none",className:"mb-md flex items-center justify-between gap-3 rounded-lg border border-warning/30 bg-tint-warning px-3 py-2 text-body",children:[p("span",{role:"alert",children:p("span",{id:vid,children:p(Q,{defaultMessage:"This file changed on disk since you started editing.",id:"aS2YDxiDxN"})})},cf.refusals),h("div",{className:"flex items-center gap-2 shrink-0",children:[p(L,{variant:"ghost",disabled:m,"aria-describedby":vid,onClick:()=>{showText(cf.onDisk),setCf(void 0),fref.current?.focus()},children:p(Q,{defaultMessage:"Discard",id:"nmpevlUATU"})}),p(L,{variant:"secondary",busy:m,"aria-describedby":vid,onClick:()=>doSave(cf.onDisk),children:p(Q,{defaultMessage:"Save anyway",id:"ZTFoCug2OL"})})]})]}),w=p("div",{children:p("textarea",{ref:fref,readOnly:d,onChange:ev=>{u.current=ev.target.value},"aria-label":a.formatMessage({defaultMessage:"Instructions",id:"Cntk+3fYyG"}),"aria-describedby":vid,className:"w-full h-96 p-3 font-mono text-sm rounded-lg border bg-surface-1 text-primary resize-y focus:outline-none focus:ring-2 focus:ring-brand-100",placeholder:d?a.formatMessage({defaultMessage:"Loading...",id:"gjBiyjshwX"}):a.formatMessage({defaultMessage:`Example:\nThis folder contains marketing campaign briefs written for external agencies\nTone: direct and professional, not chatty\nKeep deliverables and timelines in a table format`,id:"RP0HgGFG5M"}),spellCheck:!1})}),A=h(ie.Footer,{children:[p(L,{variant:"secondary",onClick:r,children:p(Q,{defaultMessage:"Cancel",id:"47FYwba+bI"})}),p(L,{variant:"primary",onClick:()=>doSave(base.current),disabled:d,busy:m,"aria-describedby":vid,children:p(Q,{defaultMessage:"Save",id:"jvo0vs3nF0"})})]}),cd=ie.ConfirmDiscard&&p(ie.ConfirmDiscard,{when:!m&&"edited"});return h(v,{children:[conflictBanner,w,A,cd]})}var _useId6=T;',
    evidence: ['defaultMessage:"This file changed on disk since you started editing.",id:"aS2YDxiDxN"', 'defaultMessage:"Save anyway",id:"ZTFoCug2OL"', 'defaultMessage:"Discard",id:"nmpevlUATU"', 'readOnly:oe', 'z.ConfirmDiscard,{when:be}'],
    why: 'folder instructions editor uses read-only textarea while loading, changed_on_disk conflict banner (Discard / Save anyway), post-close conflict error, and ConfirmDiscard (ce5658dc8#wf)' },
];

// ── chat-cowork-live-482626-20261219 lane cowork-session (scripts/official-live-ports.mjs) ──
const CLIVE = 'cc5a62f6f-D1WD4Juo.js', TLIVE = 'c4038fd41-DOv--aO0.js', PLIVE = 'c78a6fb39-C2kdf7MW.js', C21L = 'c21f11e6d-RzrwxPHq.js';
export const PORTS_LIVE = [
  // CoworkPanel (cc5a62f6f#ce / #I -> live cc5a62f6f#T): inset-hairline & SectionToggleDisplayContext !== "always"
  {
    item: 'cowork-session-progress-1',
    official: `${CLIVE}#T`,
    binding: `${P4.col}#ce`,
    from: 'ce="*:relative [&>:not(:first-child)]:before:absolute [&>:not(:first-child)]:before:inset-x-4 [&>:not(:first-child)]:before:top-0 [&>:not(:first-child)]:before:h-px [&>:not(:first-child)]:before:bg-alpha-1"',
    to: 'ce="[&>*]:relative [&>:not(:first-child)]:before:inset-hairline"',
    evidence: ['"[&>*]:relative [&>:not(:first-child)]:before:inset-hairline"'],
    why: 'use exact live inset-hairline utility class for panel section dividers',
  },
  {
    item: 'cowork-session-progress-2',
    official: `${CLIVE}#T`,
    binding: `${P4.col}#I`,
    from: '{flat:f}=s(E)',
    to: 'f=s(re)!=="always"',
    evidence: ['a(C)!=="always"'],
    why: 'CoworkPanel selects hairline dividers whenever section toggles are not "always"',
  },
  // coworkPanelRow (cc5a62f6f#O -> live cc5a62f6f#w): drop can-focus, kind -> text-secondary
  {
    item: 'cowork-session-progress-3',
    official: `${CLIVE}#w`,
    binding: `${P4.col}#O`,
    from: 'button:"can-focus -mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded px-2 py-1.5 text-start hover:bg-fill-ghost-hover"',
    to: 'button:"-mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded px-2 py-1.5 text-start hover:bg-fill-ghost-hover"',
    evidence: ['a:"-mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded px-2 py-1.5 text-start hover:bg-fill-ghost-hover"'],
    why: 'drop legacy can-focus prefix from coworkPanelRow.button',
  },
  {
    item: 'cowork-session-progress-3',
    official: `${CLIVE}#w`,
    binding: `${P4.col}#O`,
    from: 'kind:"shrink-0 text-caption text-muted-as-secondary"',
    to: 'kind:"shrink-0 text-caption text-secondary"',
    evidence: ['c:"shrink-0 text-caption text-secondary"'],
    why: 'use text-secondary instead of text-muted-as-secondary on coworkPanelRow.kind',
  },
  // CoworkPanelSection (cc5a62f6f#R -> live cc5a62f6f#j / #A / #E)
  {
    item: 'cowork-session-progress-4',
    official: `${CLIVE}#j`,
    binding: `${P4.col}#R`,
    from: 'O=o===void 0?"span":o',
    to: 'O=o===void 0?(s(ne)?"h3":"span"):o',
    evidence: ['m=m??(V?"h3":"span")'],
    why: 'default non-collapsible section heading to h3 inside merged CoworkPanel',
  },
  {
    item: 'cowork-session-progress-4',
    official: `${CLIVE}#j`,
    binding: `${P4.col}#R`,
    from: 'z=P?"min-w-0 truncate text-footnote":"text-sm"',
    to: 'z=P?"min-w-0 truncate text-footnote":"text-body"',
    evidence: ['H?"min-w-0 truncate text-footnote":"text-body"'],
    why: 'use text-body instead of text-sm for non-flat section title',
  },
  {
    item: 'cowork-session-progress-4',
    official: `${CLIVE}#j`,
    binding: `${P4.col}#R`,
    from: 'U=oe&&h&&"opacity-0 group-hover/section-header:opacity-100 group-has-[[data-section-toggle]:focus-visible]/section-header:opacity-100",W=J2($,5,H,U)?K2($,5,H,U,e("inline-flex shrink-0 items-center justify-center text-muted-as-secondary transition-opacity duration-200 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none",H,U)):$[7],',
    to: 'U=oe&&h&&"opacity-0 group-hover/leaf:opacity-100 group-has-[[data-section-toggle]:focus-visible]/leaf:opacity-100",W=J2($,5,H,U)?K2($,5,H,U,e("inline-flex shrink-0 items-center justify-center text-secondary transition-opacity duration-200 ease-out motion-reduce:transition-none",H,U)):$[7],',
    evidence: [
      'opacity-0 group-hover/leaf:opacity-100 group-has-[[data-section-toggle]:focus-visible]/leaf:opacity-100',
      'inline-flex shrink-0 items-center justify-center text-secondary transition-opacity duration-200 ease-out motion-reduce:transition-none',
    ],
    why: 'align section caret hover group to group/leaf, color to text-secondary, and easing to ease-out',
  },
  {
    item: 'cowork-session-progress-4',
    official: `${CLIVE}#A`,
    binding: `${P4.col}#R`,
    from: 'className:e("group/section-header w-full flex items-center justify-between cursor-interactive select-none draggable-none",L&&"shrink-0",!(P&&N)&&e("has-[[data-section-toggle]:focus-visible]:outline-2 has-[[data-section-toggle]:focus-visible]:-outline-offset-2 forced-colors:outline-[color:Highlight]",ce?"has-[[data-section-toggle]:focus-visible]:rounded-lg":"has-[[data-section-toggle]:focus-visible]:rounded-card"),F,S),children:[n("button",{type:"button",id:l,"aria-expanded":h,"data-section-toggle":"","data-testid":"activity-section-toggle",className:e("hide-focus-ring flex items-center gap-1 min-w-0 scroll-my-3 text-start",!(P&&N)?"outline-none":"rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fill-accent"),children:[V,N&&J]}),Y,X]',
    to: 'className:e("group/leaf w-full flex items-center justify-between cursor-interactive select-none draggable-none in-data-scrolls-under-page-header:[app-region:initial]",L&&"shrink-0",!(P&&N)&&e("has-[[data-section-toggle]:focus-visible]:outline-2 has-[[data-section-toggle]:focus-visible]:-outline-offset-2 forced-colors:outline-[color:Highlight]",ce?"has-[[data-section-toggle]:focus-visible]:rounded-lg":"has-[[data-section-toggle]:focus-visible]:rounded-card"),F,S),children:[t(N?"h3":"span",{className:"flex min-w-0",children:n("button",{type:"button",id:l,"aria-expanded":h,"data-section-toggle":"","data-testid":"activity-section-toggle",className:e("flex items-center gap-1 min-w-0 scroll-my-3 text-start",!(P&&N)?"outline-none":"rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fill-accent"),children:[V,N&&J]})}),Y,X]',
    evidence: ['a(S)?"h3":"span"', '"flex items-center gap-1 min-w-0 scroll-my-3 text-start"', '"flex min-w-0"'],
    why: 'wrap collapsible toggle button in h3 (when merged) or span, drop hide-focus-ring, and use group/leaf + header scroll app-region class',
  },
  {
    item: 'cowork-session-progress-4',
    official: `${CLIVE}#j`,
    binding: `${P4.col}#R`,
    from: '"transition-[min-height] duration-200 motion-reduce:transition-none"',
    to: '"transition-[min-height] duration-base ease-out motion-reduce:transition-none [aside[data-motion-rest]_&]:transition-none"',
    evidence: ['"transition-[min-height] duration-base ease-out motion-reduce:transition-none"'],
    why: 'align min-height transition to duration-base ease-out and pause at motion rest',
  },
  {
    item: 'cowork-session-progress-4',
    official: `${CLIVE}#j`,
    binding: `${P4.col}#R`,
    from: 've=!j&&(P?"transition-[grid-template-rows,padding] duration-200 motion-reduce:transition-none":"transition-[grid-template-rows] duration-200 motion-reduce:transition-none")',
    to: 've=!j&&(P?"transition-[grid-template-rows,padding] duration-base ease-out motion-reduce:transition-none [aside[data-motion-rest]_&]:transition-none":"transition-[grid-template-rows] duration-base ease-out motion-reduce:transition-none [aside[data-motion-rest]_&]:transition-none")',
    evidence: ['"transition-[grid-template-rows,padding] duration-base ease-out motion-reduce:transition-none"', '"transition-[grid-template-rows] duration-base ease-out motion-reduce:transition-none"'],
    why: 'align grid-template-rows collapse transition to duration-base ease-out and pause at motion rest',
  },
  {
    item: 'cowork-session-progress-4',
    official: `${CLIVE}#E`,
    binding: `${P4.col}#R`,
    from: 'transition-[min-height] duration-base ease-out motion-reduce:transition-none [aside[data-motion-rest]_&]:transition-none',
    to: 'transition-[min-height] duration-base ease-out motion-reduce:transition-none [aside[data-motion-rest]_&]:transition-none',
    evidence: ['[aside[data-motion-rest]_&]:transition-none'],
    why: 'citation of inlined motion-rest class constant E',
  },
  {
    item: 'cowork-session-progress-4',
    official: `${CLIVE}#j`,
    binding: `${P4.col}#R`,
    from: 'Ae=L&&"min-h-0 overflow-y-auto scroll-fade-y scroll-fade-size-10",je=J5($,64,x,I,ke,Z,Ae)?K5($,64,x,I,ke,Z,Ae,e("pointer-events-auto",I,ke,Z,Ae,(!!C||L)&&"pt-2 -mt-2",x)):$[69],',
    to: 'Ae=L&&"min-h-0 overflow-y-auto",je=e("pointer-events-auto",!M&&"opacity-0",!M&&!j&&"transition-opacity duration-fast ease-out motion-reduce:transition-none [aside[data-motion-rest]_&]:transition-none",I,ke,Z,Ae,L&&M&&"scroll-fade-y scroll-fade-size-10",(!!C||L)&&"pt-2 -mt-2",x),',
    evidence: ['!R&&"opacity-0"', '"transition-opacity duration-fast ease-out motion-reduce:transition-none"', 'G&&R&&"scroll-fade-y scroll-fade-size-10"'],
    why: 'fade collapsed section body content and apply scroll-fade only while expanded',
  },
  {
    item: 'cowork-session-progress-4',
    official: `${CLIVE}#j`,
    binding: `${P4.col}#R`,
    from: 't("div",{inert:_e,className:Se,style:we,children:Ie})',
    to: 't("div",{"data-section-body":"",inert:_e,"data-find-omitted":M?void 0:"",className:Se,style:we,children:Ie})',
    evidence: ['"data-section-body":""', '"data-find-omitted":m'],
    why: 'add data-section-body and collapsed data-find-omitted attributes to section body wrapper',
  },
  // TodoList (c4038fd41 -> live c4038fd41-DOv--aO0.js#F / #U / #K / #M / #N)
  {
    item: 'cowork-session-progress-5',
    official: `${TLIVE}#F`,
    binding: `${P4.todo}#C`,
    from: 'children:[Y,X,Z,Q]',
    to: 'children:[Y,X,g?t("div",{role:"list",className:"flex flex-col",children:Z}):Z,Q]',
    evidence: ['role:"list",className:"flex flex-col"'],
    why: 'wrap flat TodoList visible steps in role="list" container',
  },
  {
    item: 'cowork-session-progress-5',
    official: `${TLIVE}#U`,
    binding: `${P4.todo}#te`,
    from: 't("div",{className:f,children:s})',
    to: 't("div",{role:"list",className:f,children:s})',
    evidence: ['o("div",{role:"list",className:i,children:s})'],
    why: 'mark folded earlier steps container with role="list"',
  },
  {
    item: 'cowork-session-progress-5',
    official: `${TLIVE}#M`,
    binding: `${P4.todo}#te`,
    from: 'className:"absolute inset-0 bg-alpha-3"',
    to: 'className:"absolute inset-0 bg-alpha-3 contrast-more:not-forced-colors:bg-alpha-5 forced-colors:bg-[color:CanvasText]"',
    evidence: ['bg-alpha-3 contrast-more:not-forced-colors:bg-alpha-5 forced-colors:bg-[color:CanvasText]'],
    why: 'add high-contrast and forced-colors classes to folded walked progress rail',
  },
  {
    item: 'cowork-session-progress-5',
    official: `${TLIVE}#F`,
    binding: `${P4.todo}#re`,
    from: 'D=a.status==="completed"&&!l?"text-muted":x?"text-primary dark:text-secondary":"text-secondary",O=J2($,14,E,D)?K2($,14,E,D,e("min-w-0 flex-1 text-body transition-colors duration-base ease-out motion-reduce:transition-none",E,D)):$[16],k=J3($,17,x,f,a)?K3($,17,x,f,a,x&&f?t(u,{className:"block",children:I(a)}):I(a)):$[20],A=J2($,21,O,k)?K2($,21,O,k,t("span",{className:O,children:k})):$[23],',
    to: 'D=x?"text-primary dark:text-secondary":"text-secondary",O=J2($,14,E,D)?K2($,14,E,D,e("min-w-0 flex-1 text-body break-words transition-colors duration-base ease-out motion-reduce:transition-none",E,D)):$[16],k=J3($,17,x,f,a)?K3($,17,x,f,a,x&&f?t(u,{className:"block",children:I(a)}):I(a)):$[20],A=J2($,21,O,k)?K2($,21,O,k,t("span",{className:O,children:t("span",{"data-step-text":"",children:k})})):$[23],',
    evidence: ['min-w-0 flex-1 text-body break-words transition-colors duration-base ease-out motion-reduce:transition-none', 'l?"text-primary dark:text-secondary":"text-secondary"'],
    why: 'keep completed todo steps text-secondary (not text-muted), add break-words and data-step-text',
  },
  {
    item: 'cowork-session-progress-5',
    official: `${TLIVE}#F`,
    binding: `${P4.todo}#re`,
    from: 'n("div",{ref:y,className:C,children:[w,T,A,j,M]})',
    to: 'n("div",{ref:y,role:"listitem",className:C,children:[w,T,A,j,M]})',
    evidence: ['role:"listitem",className:u("group/todo relative flex items-stretch gap-2.5 py-1.5"'],
    why: 'mark flat TodoList step row with role="listitem"',
  },
  {
    item: 'cowork-session-progress-5',
    official: `${TLIVE}#F`,
    binding: `${P4.todo}#W`,
    from: 'n("span",{className:"sr-only",children:',
    to: 'n("span",{"data-find-omitted":"",className:"sr-only select-none",children:',
    evidence: ['"data-find-omitted":"",className:"sr-only select-none"'],
    why: 'mark todo status sr-only label with data-find-omitted and select-none',
  },
  {
    item: 'cowork-session-progress-5',
    official: `${TLIVE}#M`,
    binding: `${P4.todo}#H`,
    from: 'className:"absolute inset-0 bg-alpha-3"',
    to: 'className:"absolute inset-0 bg-alpha-3 contrast-more:not-forced-colors:bg-alpha-5 forced-colors:bg-[color:CanvasText]"',
    evidence: ['bg-alpha-3 contrast-more:not-forced-colors:bg-alpha-5 forced-colors:bg-[color:CanvasText]'],
    why: 'add high-contrast and forced-colors classes to whole walked progress rail',
  },
  {
    item: 'cowork-session-progress-5',
    official: `${TLIVE}#M`,
    binding: `${P4.todo}#H`,
    from: 'e("absolute inset-x-0 top-0 bg-alpha-3",s?"h-2.5":"h-4")',
    to: 'e("absolute inset-x-0 top-0 bg-alpha-3 contrast-more:not-forced-colors:bg-alpha-5 forced-colors:bg-[color:CanvasText]",s?"h-2.5":"h-4")',
    evidence: ['bg-alpha-3 contrast-more:not-forced-colors:bg-alpha-5 forced-colors:bg-[color:CanvasText]'],
    why: 'add high-contrast and forced-colors classes to toKnob walked progress rail',
  },
  {
    item: 'cowork-session-progress-5',
    official: `${TLIVE}#F`,
    binding: `${P4.todo}#U`,
    from: 'rounded-full bg-current text-muted-as-secondary ring-2 ring-ground"',
    to: 'rounded-full bg-current text-secondary forced-colors:bg-[color:CanvasText] ring-2 ring-ground"',
    evidence: ['size-[7px] bg-current forced-colors:bg-[color:CanvasText]'],
    why: 'use text-secondary and forced-colors CanvasText on non-clay progress knob',
  },
  {
    item: 'cowork-session-progress-5',
    official: `${TLIVE}#K`,
    binding: `${P4.todo}#ne`,
    from: 'e("absolute left-1/2 w-0.5 -translate-x-1/2 bg-alpha-2 transition-transform duration-snap ease-snap motion-reduce:transition-none",n,i>N.length&&r===N.length-1?F:P[r]),children:o&&t("span",{className:"absolute inset-0 bg-alpha-3"})',
    to: 'e("absolute left-1/2 w-0.5 -translate-x-1/2 bg-alpha-2 transition-transform duration-snap ease-snap motion-reduce:transition-none contrast-more:opacity-100",n,i>N.length&&r===N.length-1?F:P[r]),children:o&&t("span",{className:"absolute inset-0 bg-alpha-3 contrast-more:not-forced-colors:bg-alpha-5 forced-colors:bg-[color:CanvasText]"})',
    evidence: ['transition-transform duration-snap ease-snap motion-reduce:transition-none contrast-more:opacity-100'],
    why: 'add contrast-more opacity and high-contrast fill on folded progress ticks',
  },
  {
    item: 'cowork-session-progress-5',
    official: `${TLIVE}#M`,
    binding: `${P4.todo}#ne`,
    from: 'g=J1($,10,o)?K1($,10,o,o&&t("span",{className:"absolute inset-0 bg-alpha-3"})):$[11]',
    to: 'g=J1($,10,o)?K1($,10,o,o&&t("span",{className:"absolute inset-0 bg-alpha-3 contrast-more:not-forced-colors:bg-alpha-5 forced-colors:bg-[color:CanvasText]"})):$[11]',
    evidence: ['bg-alpha-3 contrast-more:not-forced-colors:bg-alpha-5 forced-colors:bg-[color:CanvasText]'],
    why: 'add high-contrast fill on expanded fold line',
  },
  {
    item: 'cowork-session-progress-5',
    official: `${TLIVE}#K`,
    binding: `${P4.todo}#ne`,
    from: 'e("shrink-0 transition-[opacity,rotate] duration-snap ease-snap motion-reduce:transition-none",x)',
    to: 'e("shrink-0 transition-motion duration-snap ease-snap motion-reduce:transition-none",x)',
    evidence: ['"shrink-0 transition-motion duration-snap ease-snap motion-reduce:transition-none"'],
    why: 'use exact live transition-motion utility on fold CaretUp',
  },
  {
    item: 'cowork-session-progress-5',
    official: `${TLIVE}#K`,
    binding: `${P4.todo}#ne`,
    from: 'className:"-mx-1 my-1 flex min-w-0 items-center gap-1 rounded-md px-1 text-caption text-muted-as-secondary transition-colors duration-snap ease-snap group-hover/fold:text-secondary group-focus-visible/fold:text-secondary group-focus-visible/fold:shadow-focus motion-reduce:transition-none"',
    to: 'className:"-mx-1 my-1 flex min-w-0 items-center gap-1 rounded-md px-1 text-caption text-secondary transition-colors duration-snap ease-snap group-focus-visible/fold:shadow-focus motion-reduce:transition-none"',
    evidence: ['"-mx-1 my-1 flex min-w-0 items-center gap-1 rounded-md px-1 text-caption text-secondary transition-colors duration-snap ease-snap group-focus-visible/fold:shadow-focus motion-reduce:transition-none"'],
    why: 'use text-secondary on earlier-steps fold label',
  },
  {
    item: 'cowork-session-progress-5',
    official: `${TLIVE}#N`,
    binding: `${P4.todo}#z`,
    from: 'className:"text-muted-as-secondary hover:text-secondary"',
    to: 'className:"text-secondary hover:text-primary"',
    evidence: ['text-secondary'],
    why: 'replace deprecated text-muted-as-secondary on todo comment button',
  },
  // c21f11e6d panel rows / empty states / folder controls: all text-muted-as-secondary -> text-secondary
  {
    item: 'cowork-session-progress-6',
    official: `${CLIVE}#w`,
    binding: `${P4.panel}#zb`,
    from: 'text-caption text-muted-as-secondary',
    to: 'text-caption text-secondary',
    evidence: ['text-caption text-secondary'],
    why: 'use text-secondary on flat folder toggle label',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${CLIVE}#w`,
    binding: `${P4.panel}#zb`,
    from: 'items-center justify-center text-muted-as-secondary',
    to: 'items-center justify-center text-secondary',
    evidence: ['items-center justify-center text-secondary'],
    why: 'use text-secondary on flat folder toggle CaretRight',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${PLIVE}#bl`,
    binding: `${P4.panel}#Hb`,
    from: 'className:"text-muted-as-secondary"',
    to: 'className:"text-secondary"',
    evidence: ['className:"text-secondary"'],
    why: 'use text-secondary on connected-files icon',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${PLIVE}#bl`,
    binding: `${P4.panel}#IS`,
    from: 'g=m?"text-muted":"text-muted-as-secondary"',
    to: 'g=m?"text-muted":"text-secondary"',
    evidence: ['className:"text-secondary"'],
    why: 'use text-secondary on output row glyph',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${PLIVE}#bl`,
    binding: `${P4.panel}#IS`,
    from: '"!size-5 text-muted-as-secondary flex-shrink-0 opacity-0 group-hover/folder:opacity-100 focus-visible:opacity-100 transition-opacity"',
    to: '"!size-5 text-secondary flex-shrink-0 opacity-0 group-hover/folder:opacity-100 focus-visible:opacity-100 transition-opacity"',
    evidence: ['className:"text-secondary"'],
    why: 'use text-secondary on Show in Folder button',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${PLIVE}#Id`,
    binding: `${P4.panel}#LS`,
    from: 'f("text-muted-as-secondary text-xs",a)',
    to: 'f("text-secondary text-xs",a)',
    evidence: ['text-secondary'],
    why: 'use text-secondary on activity subtitle',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${PLIVE}#Id`,
    binding: `${P4.panel}#VS`,
    from: 'className:"text-muted-as-secondary text-xs"',
    to: 'className:"text-secondary text-xs"',
    evidence: ['text-secondary'],
    why: 'use text-secondary on activity tooltip count line',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${PLIVE}#Id`,
    binding: `${P4.panel}#JS`,
    from: 'text-caption-regular font-sans text-muted-as-secondary',
    to: 'text-caption-regular font-sans text-secondary',
    evidence: ['text-secondary'],
    why: 'use text-secondary on activity category header',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${PLIVE}#Id`,
    binding: `${P4.panel}#ET`,
    from: 'text-caption-regular font-sans text-muted-as-secondary hover:bg-fill-ghost-hover',
    to: 'text-caption-regular font-sans text-secondary hover:bg-fill-ghost-hover',
    evidence: ['text-secondary'],
    why: 'use text-secondary on Scratchpad toggle row',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${PLIVE}#bl`,
    binding: `${P4.panel}#GT`,
    from: 'size:"xxs",className:"text-muted-as-secondary"',
    to: 'size:"xxs",className:"text-secondary"',
    evidence: ['size:"xxs",className:"text-secondary"'],
    why: 'use text-secondary on flat folder Go to folder button',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${CLIVE}#w`,
    binding: `${P4.panel}#GT`,
    from: 'items-center justify-center text-muted-as-secondary flex-shrink-0',
    to: 'items-center justify-center text-secondary flex-shrink-0',
    evidence: ['items-center justify-center text-secondary'],
    why: 'use text-secondary on folder CaretRight icon',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${PLIVE}#Id`,
    binding: `${P4.panel}#GT`,
    from: 'truncate text-caption-regular font-sans text-muted-as-secondary',
    to: 'truncate text-caption-regular font-sans text-secondary',
    evidence: ['text-secondary'],
    why: 'use text-secondary on folder label',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${PLIVE}#bl`,
    binding: `${P4.panel}#GT`,
    from: '"!size-5 text-muted-as-secondary opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"',
    to: '"!size-5 text-secondary opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"',
    evidence: ['className:"text-secondary"'],
    why: 'use text-secondary on card folder Go to folder button',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${PLIVE}#Oc`,
    binding: `${P4.panel}#cE`,
    from: 'className:"text-muted-as-secondary text-caption-regular font-sans"',
    to: 'className:"text-secondary text-caption-regular font-sans"',
    evidence: ['text-secondary'],
    why: 'use text-secondary on empty Progress description',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${PLIVE}#Oc`,
    binding: `${P4.panel}#lE`,
    from: 'className:"text-muted-as-secondary text-caption-regular font-sans"',
    to: 'className:"text-secondary text-caption-regular font-sans"',
    evidence: ['text-secondary'],
    why: 'use text-secondary on collapsed Progress completion count',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${PLIVE}#Oc`,
    binding: `${P4.panel}#uE`,
    from: 'className:"text-muted-as-secondary text-caption-regular font-sans"',
    to: 'className:"text-secondary text-caption-regular font-sans"',
    evidence: ['text-secondary'],
    why: 'use text-secondary on empty Outputs description',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${PLIVE}#Oc`,
    binding: `${P4.panel}#dE`,
    from: 'className:"text-muted-as-secondary text-caption-regular font-sans"',
    to: 'className:"text-secondary text-caption-regular font-sans"',
    evidence: ['text-secondary'],
    why: 'use text-secondary on remote empty Outputs description',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${C21L}#ZT`,
    binding: `${P4.panel}#fE`,
    from: 'variant:"ghost",size:"sm",className:"text-muted-as-secondary","aria-label":G.formatMessage({defaultMessage:"Go to folder"',
    to: 'variant:"ghost",size:"sm",className:"text-secondary","aria-label":G.formatMessage({defaultMessage:"Go to folder"',
    evidence: ['className:"text-secondary","aria-label":I(r,"Go to folder","EAUt85")'],
    why: 'use text-secondary on Outputs section Go to folder button',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${C21L}#ZT`,
    binding: `${P4.panel}#fE`,
    from: 'bg-alpha-1 rounded-md text-muted-as-secondary",children:p(Y,{name:"File",size:"sm"})}),h("span",{className:"flex-1 text-sm truncate text-secondary",children:[p(Q,{defaultMessage:"Instructions",id:"Cntk+3fYyG"}),p("span",{className:"text-muted-as-secondary",children:" \\u00B7 CLAUDE.md"})]})]}))):$[21]',
    to: 'bg-alpha-1 rounded-md text-secondary",children:p(Y,{name:"File",size:"sm"})}),h("span",{className:"flex-1 text-sm truncate text-secondary",children:[p(Q,{defaultMessage:"Instructions",id:"Cntk+3fYyG"}),p("span",{className:"text-secondary",children:" \\u00B7 CLAUDE.md"})]})]}))):$[21]',
    evidence: ['text-secondary'],
    why: 'use text-secondary on single-folder Instructions row icon and CLAUDE.md suffix',
  },
  {
    item: 'cowork-session-progress-6',
    official: `${C21L}#ZT`,
    binding: `${P4.panel}#fE`,
    from: 'bg-alpha-1 rounded-md text-muted-as-secondary",children:p(Y,{name:"File",size:"sm"})}),h("span",{className:"flex-1 text-sm truncate text-secondary",children:[p(Q,{defaultMessage:"Instructions",id:"Cntk+3fYyG"}),p("span",{className:"text-muted-as-secondary",children:" \\u00B7 CLAUDE.md"})]})]}))},i)})',
    to: 'bg-alpha-1 rounded-md text-secondary",children:p(Y,{name:"File",size:"sm"})}),h("span",{className:"flex-1 text-sm truncate text-secondary",children:[p(Q,{defaultMessage:"Instructions",id:"Cntk+3fYyG"}),p("span",{className:"text-secondary",children:" \\u00B7 CLAUDE.md"})]})]}))},i)})',
    evidence: ['text-secondary'],
    why: 'use text-secondary on per-folder Instructions row icon and CLAUDE.md suffix',
  },
];

const root = path.resolve(import.meta.dirname, '..');
const generatedRoot = path.join(root, 'src/generated');
export const COWORK_PROGRESS_V4_OUTPUT = 'src/generated/cowork-progress-v4';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// The cds-core graph this area was reviewed against (cds-core wave 6, same pin as composer-env-v4 / code-start-v4).
export const CDS_CORE_MANIFEST_SHA256 = '07bebd7b6e8a871a2404f11e616d3fcd51ab01ccc18bdbb5cd3fa755d1bd66e9';

export const PANEL = 'c21f11e6d-Cyj5xu_D.js';
export const COLUMN = 'cc5a62f6f-CsfnfFRu.js';

// ── Roots: file -> local -> { name, export (the chunk's own alias, null: chunk-internal), probe (raw), features } ──────
export const ROOTS = {
  [PANEL]: {
    lE: { name: 'CoworkProgressSection', export: null, probe: 'id:"sIMS7iH+wa"',
      features: ['p(Q, { defaultMessage: "Progress", id: "sIMS7iH+wa" })', 'disableTodoCommentAttachment: u,', 'disableCommentAttachment: u,',
        'defaultMessage: "{count} of {count}",', 'id: "BYBvgncezG",', 'values: { count: t.length },', 'headerHostedToggle: o,', 'contentClassName: _,',
        'collapsible: v,', 'headerLeftAction: y,', 'maxContentHeight: f,', 'shrinkTo: m,'] },
    uE: { name: 'CoworkEmptyOutputs', export: null, probe: 'id:"p41Nenxyun"',
      features: ['e = J0($, 0) ? K0($, 0, p(oE, {})) : $[0];', 'className: "flex flex-col items-start gap-3",',
        'defaultMessage: "View and open files created during this task.",', 'id: "p41Nenxyun",'] },
    fE: { name: 'CoworkOutputsSection', export: null, probe: 'id:"LtMr5Lrv6p"',
      features: ['p(Q, { defaultMessage: "Working folders", id: "LtMr5Lrv6p" })', 'p(Q, { defaultMessage: "Working folder", id: "jNSi3V9hUE" })',
        'defaultMessage: "Go to folder",', 'id: "EAUt85Zlu/",', 'Te?.writeLocalFile &&', 'children: " \\u00B7 CLAUDE.md",', 'isExpanded: S("__ungrouped__", 0),',
        'outputsByFolder: y,', 'userSelectedFolders: j,', 'enableAdditionalDirectoriesClaudeMd: m,'] },
    bE: { name: 'CoworkFolderInstructionsDialog', export: null, probe: 'setIsOpen:n,folderPath:r,sessionId:i',
      features: ['{ isOpen: t, setIsOpen: n, folderPath: r, sessionId: i } = e,', 'p(SC, { isOpen: t, onClose: a, folderPath: r, sessionId: i }),'] },
  },
  [COLUMN]: {
    I: { name: 'CoworkPanel', export: 'h', probe: 'shrinkSections:c',
      features: ['shrinkSections: c,', '{ flat: f } = s(E),', '"min-h-0 overflow-visible"', '"divide-y divide-alpha-1"', 'm = u ? "hidden" : "flex",'] },
    R: { name: 'CoworkPanelSection', export: 'n', probe: '"data-section-header":""',
      features: ['"data-section-header": "",', '"aria-expanded": h,', 't(u, { name: "CaretRight", size: G, rotate: K })', 'ae = s(re);', 'ce = ee(),',
        'maxContentHeight: C,', 'shrinkTo: w,'] },
    O: { name: 'coworkPanelRow', export: 'a', probe: 'glyph:"flex h-5 w-5',
      features: ['"can-focus -mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded px-2 py-1.5 text-start hover:bg-fill-ghost-hover",',
        'glyph: "flex h-5 w-5 shrink-0 items-center justify-center text-secondary",', 'kind: "shrink-0 text-caption text-muted-as-secondary",'] },
    ne: { name: 'CoworkPanelMergedContext', export: '_', probe: 'ne=o(!1)', features: ['var ne = o(!1);'] },
    re: { name: 'CoworkPanelSectionToggleContext', export: 'g', probe: 're=o("always")', features: ['var re = o("always");'] },
    E: { name: 'CoworkPanelLayoutContext', export: 'm', probe: 'E=o(C)', features: ['var E = o(C);'] },
    w: { name: 'coworkPanelFlatLayout', export: 'd', probe: 'w={tooltipSide:"left"', features: ['var w = { tooltipSide: "left", tooltipSideOffset: 52, flat: !0 };'] },
    C: { name: 'coworkPanelCardLayout', export: 'u', probe: 'C={tooltipSide:"top"', features: ['var C = { tooltipSide: "top", tooltipSideOffset: 4, flat: !1 };'] },
  },
};
// Reviewed pins: raw declaration sha256 (official bytes) of every root (`--locate` prints them; never refreshed by a script).
export const ROOT_PINS = {
  'c21f11e6d-Cyj5xu_D.js#lE': '06b5a8e65d32beef13047ab02ad74f771906bc18884a66338a290b5969f1fae7',
  'c21f11e6d-Cyj5xu_D.js#uE': '76912217689842ea27033b8e6795644644da309aff8ba3ea846e2a2ac4b805e2',
  'c21f11e6d-Cyj5xu_D.js#fE': '98616f8919ba729d3a6d779e804d34d251e60f1f262c219790384ba9d3ac03d3',
  'c21f11e6d-Cyj5xu_D.js#bE': '76e78c8e67acce9d1bc5fb012b228cbebeb3bfc7b1d03b95a8db8341ba45d1a2',
  'cc5a62f6f-CsfnfFRu.js#I': 'e46cf8881e3424315b5a50ecfae3bf72a20b5b6779d34d1d56032359dd064e34',
  'cc5a62f6f-CsfnfFRu.js#R': 'dbaee7d1067bfeb3d69e190dd68e2925cfb9258f941df60653b7167fff4c461f',
  'cc5a62f6f-CsfnfFRu.js#O': '015ea6a37c2e5a85b7107d14542f5a884dd8c44f8bc2ce191b4afcd37e030a5c',
  'cc5a62f6f-CsfnfFRu.js#ne': '2bb2e743171194bc43724b3bf535098ac7eb3c5ea99d4935e81f4f26bf3bd5af',
  'cc5a62f6f-CsfnfFRu.js#re': 'f56c18c6f02154f1d93342e7d6bcdcb0eac04d54104198237919b734e03c2808',
  'cc5a62f6f-CsfnfFRu.js#E': 'b8f9f49a15434403ebf12ea78b4069517e52c3c3307718ec2e8de0c06d568894',
  'cc5a62f6f-CsfnfFRu.js#w': '31489c39e7098a1a53bcbe4a2612918ab7765205ca8ec6c6abfc8e1ebc839e50',
  'cc5a62f6f-CsfnfFRu.js#C': '0bc636e95268e2a7bf1c0b274d321372c8e4fbd19ed05e0a15bad466c25498bb',
};
// 3.6556.2 roots with no 4.16336.0 counterpart (see the header).
export const REMOVED_ROOTS = [
  { name: 'CoworkFileBrowserDialog', previous: 'c21f11e6d-Cyd8_HO8.js#Bb', evidence: ['"cowork.file_explorer.opened"', '"claudeai_cowork_file_explorer_main"', 'id:"LPKxPHsYaQ"'],
    why: 'no 4.16336.0 chunk carries the file explorer event, its GrowthBook gate or the Outputs section\'s "Browse files" action' },
];

// ── Host boundaries: file#local -> { name (export of the adapter module), features, why } ───────────────────────────
// `from` names the existing host adapter the v4 adapter module re-exports (its semantics are documented there).
const V3 = 'src/source-cowork-progress-v3-adapters.jsx', RS = 'src/source-routines-shared-adapters.jsx', RC = 'src/source-routine-cowork-adapters.jsx';
export const HOST_ADAPTERS = {
  // 3.6556.2 shared-78 gK (useDesktopFrame): the section's dframe-card surface (R `ce = ee()` -> `ce ? m : ie`).
  'shared-123-1Hc1RTKl.js#_L': { name: 'useDesktopFrame', from: V3, features: ['t = cL(),', 'i = J4($, 0, r, t, e, n) ? K4($, 0, r, t, e, n, (e) => !0) : $[4];', 'return gn(i);'] },
  // 3.6556.2 c4038fd41 L (same local): a todo row's "Comment on this item" (the composer's pending attachment store).
  'c4038fd41-DJ01Davd.js#L': { name: 'useTodoCommentAttachment', from: V3, features: ['event_key: "activity_panel.feedback",', 'file_name: "todo_item.txt",', 'a = b(R);'] },
  // 3.6556.2 shared-0 oC: window["claude.web"].FileSystem.
  'shared-0-CnnWnVrT.js#BO': { name: 'FileSystem', from: V3, features: ['BO = globalThis["claude.web"]?.FileSystem'] },
  // Analytics (cowork-scheduled-v4 adapts the same shared-0 binding).
  'shared-0-CnnWnVrT.js#H': { name: 'trackEvent', from: RC, features: ['var H = P(Zw, N.O11Y_INTERNALS);'] },
  // Account / GrowthBook / analytics / errors / intl (routines-shared-v4 adapts the same bindings).
  'shared-25-D-aF0gt9.js#Z': { name: 'useCurrentAccount', from: RS, features: ['Error("Must call inside CurrentAccountProvider"),'] },
  'shared-25-D-aF0gt9.js#ko': { name: 'useFeatureIsOn', from: RS, features: ['return go(J1($, 0, e) ? K1($, 0, e, H(e)) : $[1]).on;'] },
  'shared-62-DoCqVpIq.js#OT': { name: 'useAnalytics', from: RS, features: ['return ZS;'] },
  'shared-62-DoCqVpIq.js#rP': { name: 'useErrors', from: RS, features: ['let e = k(qN);', 'Error("Must be called within ErrorsProvider"),'] },
  'vendor-intl-BJgYK7RA.js#q': { name: 'useIntl', from: RS, features: ['return (Mt(e), e);'] },
  'vendor-intl-BJgYK7RA.js#Gt': { name: 'FormattedMessage', from: RS, features: ['var Gt = a(Wt, Ut);'] },
  // 3.6556.2 shared-156 iw: the connector lookup over the claude.ai MCP store (cowork-scheduled-v4 adapts shared-183 GT).
  'shared-183-B2N6Zy4J.js#GT': { name: 'useConnectorLookup', from: RC, features: ['return X(WT);'] },
  'shared-36-fqRFYwOb.js#Db': { name: 'ConnectorServerIcon', from: RC, features: ['"connector-icon-globe-fallback"'] },
  // 3.6556.2 c21f11e6d by / ox / Sx: the working-documents funnel and the non-file output rows / thumbnail frame.
  'c21f11e6d-Cyj5xu_D.js#Ly': { name: 'CoworkWorkingDocuments', from: V3, features: ['localSessionId: t,', 'Ef(f, f?.readWorkingFile ?? null, u, s),', 'f === null'] },
  'c21f11e6d-Cyj5xu_D.js#Bx': { name: 'CoworkNonFileOutputRow', from: V3, features: ['{ item: t, handlers: n } = e,', 'switch (t.kind) {'] },
  'c21f11e6d-Cyj5xu_D.js#nS': { name: 'CoworkNonFileOutputsFrame', from: V3, features: ['{ outputs: t, handlers: n, children: r } = e,', 'o = J0($, 0) ? K0($, 0, { onlyForThumbs: !0 }) : $[0],'] },
  // The lazily loaded activity detail panes a row preloads (3.6556.2 c41de644f i, ca2ef848d e4 / O4): handles, not sliced.
  'ca2ef848d-DA54buzo.js#d6': { name: 'unavailableActivityDetail', from: V3, features: ['var d6 = l6.handle;'] },
  'ca2ef848d-DA54buzo.js#J6': { name: 'unavailableActivityDetail', from: V3, features: ['var J6 = K6.handle;'] },
  'c41de644f-DBYnEfUW.js#i': { name: 'unavailableActivityDetail', from: V3, features: ['var i = n.handle;'] },
  // 3.6556.2 ca2ef848d o1: the Office add-in bridge.
  'ca2ef848d-DA54buzo.js#Y1': { name: 'useConnectedOfficeFiles', from: V3, features: ['e = J0($, 0) ? K0($, 0, []) : $[0];', 'return (w(W1, e), N1(Dd(X1)));'] },
  // 3.6556.2 shared-6 lb / db: download one output / a batch.
  'shared-6-2QYRw_Wv.js#Sf': { name: 'useDownloadOutput', from: V3, features: ['bf(e, i, "files_api"),', 's = a.replace("computer://", "");'] },
  'shared-6-2QYRw_Wv.js#wf': { name: 'useDownloadOutputs', from: V3, features: ['{ track: e } = X(),', 'pf(i.servedUrl, {', 'return n && xe?.writeFileDownload ? r : null;'] },
};
// Reviewed pins: raw declaration sha256 of every adapted original.
export const ADAPTER_PINS = {
  'shared-123-1Hc1RTKl.js#_L': '0783ed367cf5de2bfa80c4046f05108112d45505b9ebbd4d876a10e482a4fb2a',
  'c4038fd41-DJ01Davd.js#L': '36756251cab773dc7db2b36b47c83c5d4041ad4d6f897c16c6972df9b7918ab2',
  'shared-0-CnnWnVrT.js#BO': '488875013f25e15f8cb15e1e79a7a68302af07c36824f9bc9b36b345672313d8',
  'shared-0-CnnWnVrT.js#H': 'e13bfb51ca0c80f098c73bedd739282ad7ea49e70db956178d06103fc7ca872b',
  'shared-25-D-aF0gt9.js#Z': '65456efed4ffae1a16e739336c231a59f0f8fd4f0523de0d58b1ae8c18f0eb74',
  'shared-25-D-aF0gt9.js#ko': 'e464cf91ab4b3e69b54bd9ab46a2b248691395fd4fb7d28be593006226268ffa',
  'shared-62-DoCqVpIq.js#OT': '3c633717a8860b212c950b6eae2980d9f443be740871672219540c921d1525e1',
  'shared-62-DoCqVpIq.js#rP': '8cc2e61ff0e38fe5049f326f836c21d0376246138aa501f16e392a882f9a8129',
  'vendor-intl-BJgYK7RA.js#q': 'edf793bc7b87ae9a38cea39d25d752a5bcfef1d492e06a2219e120311feaaec0',
  'vendor-intl-BJgYK7RA.js#Gt': 'bde2ec1630e0a679fa4135cf75389568e77fa98fdcb08519af8104d5306ff5b5',
  'shared-183-B2N6Zy4J.js#GT': '60aac22a6b69a7f2ba3f06ce5889debcdd70f931cb83eb4fd43b39b6ba952e4e',
  'shared-36-fqRFYwOb.js#Db': '9c394533d20e4a6fbbe28762552bb5868d66398c282cbea4f004122870745482',
  'c21f11e6d-Cyj5xu_D.js#Ly': 'd54c5915da3f621ab262862d3c162938f3a122643e33e9c401f41dae12564518',
  'c21f11e6d-Cyj5xu_D.js#Bx': '50a49834ea857c697dd9293887e26511a33b3a2762e1fc88588268515fc7e942',
  'c21f11e6d-Cyj5xu_D.js#nS': 'ce2cdbf5a8130913273bbc62e3bc61cd9b0ad3cfd4ff8e756ceea0a005862998',
  'ca2ef848d-DA54buzo.js#d6': 'f7373a3c77513f29dda9e8024809511cb3e72d4023d4fc3b2a4b572d5e2d9708',
  'ca2ef848d-DA54buzo.js#J6': 'f48ded72cd2175ac64b59d5feff1eb70f29dd64b61e5c7fe74bbb89963ddce98',
  'c41de644f-DBYnEfUW.js#i': 'a046900903c95f4c08f6f46b212434cf7c592571aa360f2d53b6cf5ef0d15468',
  'ca2ef848d-DA54buzo.js#Y1': '064ebfa1c5d21d633527cdb5e64143ef2f4abc030f26ae693ec8a6bde62d7016',
  'shared-6-2QYRw_Wv.js#Sf': 'bdf3c0f65f134b4306627f70d3e4a68fc399570596e4fc37e7bb892c8ab557f4',
  'shared-6-2QYRw_Wv.js#wf': '7b2b138bfa0e0bdafa3897f02cbb21ea74ad13b3d954a978b6aee3e523e3ce9d',
};
for (const key of Object.keys(HOST_ADAPTERS)) if (!ADAPTER_PINS[key]) throw Error(`adapter ${key}: no reviewed pin`);

// Pure bindings files-changes-v4 cuts without exporting (its file-browser-query.mjs / file-kind-icon-name.mjs export
// tables are semantic); cut again here, each hashing as the official declaration (no module state: functions, the
// hasOwnProperty alias and a constant name table).
const linkedCopies = {
  'vendor-query-Bl2Kfzgk.js#E': 'TanStack replaceEqualDeep (structural sharing of the output rows), a pure function',
  'vendor-query-Bl2Kfzgk.js#te': 'isPlainArray, pure', 'vendor-query-Bl2Kfzgk.js#O': 'isPlainObject, pure', 'vendor-query-Bl2Kfzgk.js#ne': 'hasObjectPrototype, pure',
  'vendor-query-Bl2Kfzgk.js#ee': 'Object.prototype.hasOwnProperty alias, immutable',
  'shared-9-BgdM6Y1f.js#mT': 'file name -> file kind, pure', 'shared-9-BgdM6Y1f.js#kT': 'file extension, pure', 'shared-9-BgdM6Y1f.js#AT': 'extension -> icon kind, pure',
  'shared-9-BgdM6Y1f.js#jT': 'icon kind -> icon name table, a constant object no declaration writes', 'shared-9-BgdM6Y1f.js#ET': 'file name -> icon kind, pure',
};

const LINKED_AREAS = ['cowork-scheduled-v4', 'files-changes-v4', 'routines-shared-v4'];
const target = file => `${/^(shared-\d+|shared-frame|vendor-[a-z]+|c[0-9a-f]+)-/.exec(file)[1]}.mjs`;
const modules = [
  ...Object.entries(ROOTS).map(([file, roots]) => ({
    source: file, target: target(file), internal: Object.values(roots).some(r => r.export === null),
    exports: Object.fromEntries(Object.entries(roots).map(([local, r]) => [local, r.name])),
    features: Object.fromEntries(Object.entries(roots).map(([local, r]) => [local, r.features])),
    // linkExports ie (D1): cowork-runs-v4 (Runs card, xT) reads the same card-surface class string of cc5a62f6f, so it
    // links it from here instead of cutting cc5a62f6f again (no other 4.16336.0 graph holds cc5a62f6f bindings).
    ...(file === COLUMN ? { linkExports: ['ie'] } : {}),
    // linkExports eC / iE (D1): cowork-context-v4 (the Context section gE, round2) renders the same activity list eC
    // (= memo(QS); its closure holds the contexts nx / rx / ix and the collections AS / cx) and the light/dark
    // illustration frame iE (its empty body sE), so it links them from here instead of cutting c21f11e6d again.
    ...(file === PANEL ? { linkExports: ['eC', 'iE'] } : {}),
  })),
  // The originals the roots read, one module per chunk (listing a chunk the closure never enters, or entering one not
  // listed, stops generation).
  ...[
    'c1373296b-gC0Js3QC.js', 'c2105d154-C-zdMoZ6.js', 'c4038fd41-DJ01Davd.js', 'c83ff2dc8-3fRg4SBd.js', 'ca2ef848d-DA54buzo.js', 'cc81dcab6-CqMU1nx_.js',
    'shared-0-CnnWnVrT.js', 'shared-1-D1bGaTaN.js', 'shared-120-DCdTP1_5.js', 'shared-123-1Hc1RTKl.js', 'shared-153-DMw2VzSq.js', 'shared-183-B2N6Zy4J.js',
    'shared-2-CsjIBQD8.js', 'shared-212-BHMAi0oa.js', 'shared-25-D-aF0gt9.js', 'shared-3-IQTrO7Gx.js', 'shared-31-C9BqSSuD.js', 'shared-33-DtdykY0y.js',
    'shared-36-fqRFYwOb.js', 'shared-38-DyF0_Fim.js', 'shared-4-C_EiQb9h.js', 'shared-5-u8kha2eH.js', 'shared-6-2QYRw_Wv.js', 'shared-62-DoCqVpIq.js',
    'shared-8-BqfCbkJd.js', 'shared-9-BgdM6Y1f.js', 'shared-92-BOgyxePb.js', official.sharedFrame, 'vendor-query-Bl2Kfzgk.js',
  ].map(source => ({ source, target: target(source) })),
];

// Pinned on the minified bytes (each exactly once): the contexts and layouts the host provides / reads by name.
const rawCallSites = [
  { source: COLUMN, role: 'The merged / section-toggle / layout contexts (createContext = vendor-frame no) and the card / flat layouts, with their export aliases',
    features: ['no as o,', 'ne=o(!1),re=o("always"),C={tooltipSide:"top",tooltipSideOffset:4,flat:!1},w={tooltipSide:"left",tooltipSideOffset:52,flat:!0},T={...w,tooltipSideOffset:64,square:!0},E=o(C),D=o(!0),O={button:"can-focus',
      'I as h,', 'R as n,', 'O as a,', 'ne as _,', 're as g,', 'E as m,', 'w as d,', 'C as u,'] },
  { source: PANEL, role: 'xE (the activity panel CoworkSessionView renders) renders lE with the todo comment branch and the reveal request',
    features: ['p(lE,{todos:t,allTodosCompleted:', 'disableTodoCommentAttachment:ge,revealTodo:xr,', 'HF as CoworkSessionView'] },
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

// The removed roots stay removed: none of their evidence strings occurs in any 4.16336.0 renderer chunk.
async function assertRemoved() {
  const names = (await fs.readdir(official.ionSource)).filter(n => n.endsWith('.js'));
  const out = [];
  for (const removed of REMOVED_ROOTS) {
    for (const name of names) {
      const text = await fs.readFile(path.join(official.ionSource, name), 'utf8');
      for (const ev of removed.evidence) if (text.includes(ev)) throw Error(`${removed.name}: ${ev} occurs in ${name}; the root is no longer removed upstream`);
    }
    out.push({ ...removed, checkedChunks: names.length });
  }
  return out;
}

// The host adapter module re-exports exactly the adapted names, each from the host adapter that documents it.
async function assertAdapterModule() {
  const text = await fs.readFile(path.join(root, 'src/source-cowork-progress-v4-adapters.jsx'), 'utf8');
  const exported = new Map();
  for (const m of text.matchAll(/export \{([^}]*)\} from "\.\/([\w.-]+)";/g))
    for (const name of m[1].split(',').map(s => s.trim()).filter(Boolean)) exported.set(name, `src/${m[2]}`);
  const wanted = new Map(Object.values(HOST_ADAPTERS).map(a => [a.name, a.from]));
  for (const [name, from] of wanted) if (exported.get(name) !== from) throw Error(`source-cowork-progress-v4-adapters.jsx: ${name} is not re-exported from ${from}`);
  for (const name of exported.keys()) if (!wanted.has(name)) throw Error(`source-cowork-progress-v4-adapters.jsx: ${name} is not an adapter of this graph`);
  for (const [name, from] of wanted) {
    const host = await fs.readFile(path.join(root, from), 'utf8');
    if (!new RegExp(`export (?:const|function|async function) ${name}\\b|export \\{[^}]*\\b${name}\\b[^}]*\\}`).test(host)) throw Error(`${from} does not export ${name}`);
  }
}

async function cdsCorePin() {
  const now = sha(await fs.readFile(path.join(generatedRoot, 'cds-core/manifest.json')));
  if (now !== CDS_CORE_MANIFEST_SHA256)
    throw Error(`cds-core manifest is ${now}, not the reviewed ${CDS_CORE_MANIFEST_SHA256}: re-run, review the cowork-progress-v4 closure and update CDS_CORE_MANIFEST_SHA256`);
  return now;
}

export function coworkProgressV4Config() {
  return {
    name: 'cowork progress (4.16336.0)', generator: 'extract-cowork-progress-v4.mjs', output: path.join(root, COWORK_PROGRESS_V4_OUTPUT),
    adapterModule: '../../source-cowork-progress-v4-adapters.jsx', adapterFile: 'src/source-cowork-progress-v4-adapters.jsx', adapters: {},
    localAdapters: Object.fromEntries(Object.entries(HOST_ADAPTERS).map(([key, a]) => [key, { name: a.name, features: a.features }])),
    modules, rawCallSites, linkedCopies, sharedGraph: 'cds-core', generatedRoot, sourceContract: official, linkedAreas: LINKED_AREAS,
    referenceVersion: official.referenceVersion, referenceSnapshot: official.referenceSnapshot, source: official.ionSource,
    vendor: { [official.vendorFrame]: official.reactAliases },
  };
}
// The probe (account2 prestage tools/probe.mjs) explores the same configuration.
export const probeConfig = coworkProgressV4Config;

export async function extractCoworkProgressV4({ check = false, dryRun = false } = {}) {
  const cdsCore = await cdsCorePin();
  const cache = new Map();
  const roots = await locateRoots(cache);
  const adapters = await pinAdapters(cache);
  await assertAdapterModule();
  const removedRoots = await assertRemoved();
  const linked = {};
  for (const area of LINKED_AREAS) linked[area] = sha(await fs.readFile(path.join(generatedRoot, area, 'manifest.json')));
  const illustrations = [];
  for (const name of ['session-progress.svg', 'session-progress-dark.svg', 'session-artifacts.svg', 'session-artifacts-dark.svg']) {
    const bytes = await fs.readFile(path.join(official.snapshotRoot, 'ion-dist/images/illustrations', name));
    const served = await fs.readFile(path.join(root, 'public/images/illustrations', name)).catch(() => null);
    illustrations.push({ url: `/images/illustrations/${name}`, sha256: sha(bytes), servedCopyIdentical: served !== null && served.equals(bytes) });
  }
  const cfg = {
    ...coworkProgressV4Config(),
    async artifacts(m) {
      return {
        'index.mjs': `// Semantic names for the cowork-progress roots (${official.referenceVersion}); generated by extract-cowork-progress-v4.mjs.\n`
          + Object.entries(ROOTS).map(([file, rs]) => `export { ${Object.keys(rs).map(l => `${rs[l].name}`).join(', ')} } from "./${target(file)}";`).join('\n') + '\n',
        'provenance.json': JSON.stringify({
          referenceVersion: official.referenceVersion, referenceSnapshot: official.referenceSnapshot, generator: 'scripts/extract-cowork-progress-v4.mjs',
          previous: { generator: 'scripts/extract-cowork-progress.mjs', output: 'src/generated/cowork-progress', referenceVersion: official.previousVersion },
          sharedGraph: { area: 'cds-core', manifestSha256: cdsCore }, linkedAreas: linked,
          roots, removedRoots, adapters, linkedCopies,
          illustrations: { items: illustrations, note: 'root-relative URLs kept as in the official text (no runSlicer rewrite); cutover item for file:// loading' },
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
  } else await extractCoworkProgressV4({ check: process.argv.includes('--check'), dryRun: process.argv.includes('--dry-run') });
}
