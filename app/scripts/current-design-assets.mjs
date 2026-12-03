// Pinned local snapshot. CSS, referenced fonts, the icon map and the icon font move together (styles-audit §7 step 2).
// 6.28899.6 (foundation step, analysis/claude-6.28899.6-1to1-20261130/foundation): the official ion-dist/index.html links
// three entry sheets, in this order, and preloads the new anthropic-sans text face (c03e914a7), the serif face and the
// new Anthropicons-Variable font. Every other sheet is a component sheet the official app loads with its owning module
// (vite __vite__mapDeps), never from index.html. The four @font-face rules of the orphan boot sheet c6059c89c-NOADtnad.css
// (no 6.28899.6 chunk or html names it) are declared identically by c6a992d55-8S23x7Br.css, so it is not shipped.
export const designVersion = '6.28899.6';
export const designSnapshot = 'snapshots/claude-6.28899.6-20261130';
export const designIconModule = 'shared-frame-DeSSgTpM.js';
// Anthropicons-Variable, declared by both shared-frame-kvmio2lb.css and c6a992d55-8S23x7Br.css and preloaded by the
// official index.html after the two text faces (wght 400-700, opsz 12-32; 503 PUA glyphs).
export const designIconFont = 'c0f671921-CogtjR24.woff2';
export const designPreloadFonts = Object.freeze(['c03e914a7-Cbkh73en.woff2', 'c66fc489e-2VcCjn5t.woff2', designIconFont]);
export const designEntryStylesheets = Object.freeze([
  'shared-frame-kvmio2lb.css',
  'shared-styles-DyIGYKNa.css',
  'c6a992d55-8S23x7Br.css',
]);
// Component sheets, with the official 6.28899.6 modules whose __vite__mapDeps load them. They ship in public/assets/v1;
// none is linked from index.html except a `global` one: a host consumer renders its classes without loading it (the
// official owners load it with the module). `global` lists those consumers.
export const designComponentStylesheets = Object.freeze({
  'c8e31bf58-BnVQtMtN.css': Object.freeze({ owners: Object.freeze(['c04a1223c-DVf1fCeh.js']), role: 'ckv viewer' }),
  'c3fde7009-jzmGlzHV.css': Object.freeze({ owners: Object.freeze(['c10f0af0c-B93qzubL.js', 'c3cbaca16-Yr4fr9bQ.js', 'c57eefbba-D67ZJg13.js',
    'c6f39a0e2-bsQGJUEO.js', 'cb125b1c5-PHmBYXVG.js', 'cc43287c9-BsXlqBzT.js', 'cd2efac6e-BIqVm1f2.js', 'cd377abb5-QKc6zVsA.js',
    'index-BGZ9T-YP.js']), role: 'epitaxy documents',
    // Same 41 classes as the 3.6556.2 / 4.16336.0 versions (BszyXGym / Dl-p803_), which the regions below supersede to it.
    global: Object.freeze(['src/source-file-viewer.jsx (generated/code-current csv-view, document-frame: epitaxy-document-*)',
      'src/source-code-transcript.jsx (generated/code-transcript c19e90103-BQFzF8EA: epitaxy-document-anchor/alert/table/zoomable/image-chip)']) }),
  'c8688ed97-D0HNmte4.css': Object.freeze({ owners: Object.freeze(['cbe01ec1b-BLu66eOP.js', 'cd377abb5-QKc6zVsA.js', 'c04a1223c-DVf1fCeh.js',
    'index-BGZ9T-YP.js', 'shared-18-D9aEQHpt.js']), role: 'chat title row lift, plugin pane seats',
    // claude-6.28899.6-1to1 chat-18: Chat column layout (chat-column-body / data-autoscroll-container / chat-column)
    // renders these selectors directly from the host transcript without dynamic __vite__mapDeps.
    global: Object.freeze(['src/source-transcript.jsx (chat-column-body / data-autoscroll-container / chat-column title-row-lifted rules)']) }),
  'c6d95df57-DXZzEwLm.css': Object.freeze({ owners: Object.freeze(['cbe01ec1b-BLu66eOP.js', 'cd377abb5-QKc6zVsA.js', 'c04a1223c-DVf1fCeh.js',
    'cc1aae219-DxWzxIKS.js', 'index-BGZ9T-YP.js', 'shared-18-D9aEQHpt.js', 'shared-20-7JdJhhS_.js']), role: 'file row card' }),
});
// Component sheets the host links from index.html (see `global` above), in link order after the entry sheets.
export const designGlobalStylesheets = Object.freeze(Object.keys(designComponentStylesheets).filter(name => designComponentStylesheets[name].global));
// The complete target set (entry + component) the style-compatibility layer and class checks compare against.
export const designStylesheets = Object.freeze([...designEntryStylesheets, ...Object.keys(designComponentStylesheets)]);

// Earlier-version region dependencies (migration debt, not 6.28899.6 parity). Generated regions still on 4.16336.0 or
// 3.6556.2 name these sheets in their __vite__mapDeps (or a host link for the region); 6.28899.6 replaced, renamed or
// dropped them. Each is copied byte-for-byte from its own snapshot (only /assets/v1/ URLs made relative), recorded in
// public/ui-provenance.json with legacyRegion / referenceVersion, and goes away when the listed regions migrate.
// prepare-ui.mjs fails if the regions that actually name a sheet differ from `regions`, or if one of them is already on
// the design version. A sheet whose `replacedBy` is a sheet index.html links (entry or global component sheet) is
// superseded: the preload helper is pointed at the linked replacement (src/view-tabs-asset-url.mjs
// SUPERSEDED_LEGACY_SHEETS) and the old bytes are never requested.
export const designPriorVersion = '4.16336.0';
export const designPriorSnapshot = 'snapshots/claude-4.16336.0-20261104';
export const priorRegionStylesheets = Object.freeze({
  'shared-frame-BRemtw6F.css': Object.freeze({ replacedBy: 'shared-frame-kvmio2lb.css',
    regions: Object.freeze(['cds-core', 'frame-sidebar-nav', 'home-chat-cowork']) }),
  'shared-styles-C9nbzN1z.css': Object.freeze({ replacedBy: 'shared-styles-DyIGYKNa.css',
    regions: Object.freeze(['cds-core', 'frame-sidebar-nav', 'home-chat-cowork']) }),
  'c3fde7009-Dl-p803_.css': Object.freeze({ replacedBy: 'c3fde7009-jzmGlzHV.css',
    regions: Object.freeze(['home-chat-cowork']) }),
  'c05b96c7f-B2fCCOZ2.css': Object.freeze({ replacedBy: 'c09a4f97e-B2fCCOZ2.css (identical bytes)',
    regions: Object.freeze(['frame-sidebar-nav', 'home-chat-cowork']) }),
  'c19e90103-CUD1JNzE.css': Object.freeze({ replacedBy: 'c19e90103-CPQZNKnc.css',
    regions: Object.freeze(['frame-sidebar-nav', 'home-chat-cowork']) }),
  'c403c4b83-yqAXiELG.css': Object.freeze({ replacedBy: 'c403c4b83-BPcFIhTy.css',
    regions: Object.freeze(['frame-sidebar-nav']) }),
  'c427176b2-BQn2Bm7I.css': Object.freeze({ replacedBy: 'c537d322c-CNuNtCht.css (same selectors)',
    regions: Object.freeze(['frame-sidebar-nav', 'home-chat-cowork']) }),
  'c49d37e5f-BoLaj3Gr.css': Object.freeze({ replacedBy: 'c49d37e5f-D7Q-rQGc.css',
    regions: Object.freeze(['frame-sidebar-nav']) }),
  'c4a9ee384-Br-fzuOs.css': Object.freeze({ replacedBy: 'c2a04b80d-Br-fzuOs.css (identical bytes)',
    regions: Object.freeze(['frame-sidebar-nav', 'home-chat-cowork']),
    hostLinks: Object.freeze(['src/source-code-transcript.jsx CODE_TRANSCRIPT_SHEETS (code-transcript renderer)']) }),
  'c6a73f447-LaXKuzWp.css': Object.freeze({ replacedBy: 'c495924da-LaXKuzWp.css (identical bytes)',
    regions: Object.freeze(['cds-core', 'code-transcript', 'frame-sidebar-nav', 'home-chat-cowork', 'mcp-app-card']) }),
  'cc1aae219-B4eLIhHR.css': Object.freeze({ replacedBy: 'ce7014033-B4eLIhHR.css (identical bytes)',
    regions: Object.freeze(['frame-sidebar-nav', 'home-chat-cowork']) }),
});
export const designLegacyVersion = '3.6556.2';
export const designLegacySnapshot = 'snapshots/claude-3.6556.2-20261025-192807';
export const legacyRegionStylesheets = Object.freeze({
  'shared-frame-CegduNQ2.css': Object.freeze({ replacedBy: 'shared-frame-kvmio2lb.css',
    regions: Object.freeze(['code-transcript', 'mcp-app-card', 'transcript-rows']) }),
  'shared-styles-D_GJawPO.css': Object.freeze({ replacedBy: 'shared-styles-DyIGYKNa.css',
    regions: Object.freeze(['code-transcript', 'mcp-app-card', 'transcript-rows']) }),
  'c19e90103-CuNz46ca.css': Object.freeze({ replacedBy: 'c19e90103-CPQZNKnc.css',
    regions: Object.freeze(['code-transcript', 'mcp-app-card', 'transcript-rows']),
    hostLinks: Object.freeze(['src/source-code-transcript.jsx CODE_TRANSCRIPT_SHEETS (code-transcript renderer)']) }),
  'cd5136de8-DQmKjkcG.css': Object.freeze({ replacedBy: 'shared-styles-DyIGYKNa.css (chat-image-preview rules)',
    regions: Object.freeze(['code-transcript', 'mcp-app-card']) }),
  // 6.28899.6: the global 3.6556.2 link is gone; index.html links the 6.28899.6 sheet (designComponentStylesheets
  // c3fde7009-jzmGlzHV.css `global`, same 41 classes) and these regions' preloads are pointed at it.
  'c3fde7009-BszyXGym.css': Object.freeze({ replacedBy: 'c3fde7009-jzmGlzHV.css',
    regions: Object.freeze(['code-transcript', 'mcp-app-card']) }),
});
// No earlier-version sheet is linked globally any more (6.28899.6: c3fde7009 is the design version's own sheet).
export const legacyGlobalStylesheets = Object.freeze(Object.keys(legacyRegionStylesheets).filter(name => legacyRegionStylesheets[name].global));
