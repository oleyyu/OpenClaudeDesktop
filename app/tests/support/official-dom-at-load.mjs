// Test-only: the minimal `document` the official 4.16336.0 modules read while they load, for Node / Vite SSR tests that import
// src/cds-core.mjs (or a graph that links it). Since wave cc3 (chat-cowork-1to1-20261126 prep) cds-core holds the official
// micromark character-reference element `var ee = document.createElement("i")` (vendor-markdown-CoTLcoVs.js#ee, reached by
// HumanTextBlock / the c851b27a8 latex writers); the renderer always has a document, Node does not. Same stub contract as
// chat-markdown-v4.test.mjs (shared-25's consent-cookie read included). Installed only when no document exists; import it
// before any graph module.
const loadDocument = {
  cookie: '', body: { nodeType: 1, style: {} }, /* style: @codemirror/view's load-time `(doc ? doc.body.style : {}).tabSize` */ head: { appendChild() {}, querySelector: () => null },
  createElement: () => ({ relList: { supports: () => false }, setAttribute() {}, addEventListener() {}, remove() {}, /* vite __vitePreload link */ style: {} }),
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, getElementsByTagName: () => [], /* view-tabs preload-helper (vite __vitePreload) */ addEventListener() {}, removeEventListener() {},
  documentElement: { dataset: {}, style: {}, getAttribute: () => null, hasAttribute: () => false }, // style: prosemirror-view's load-time `"webkitFontSmoothing" in doc.documentElement.style`
};
globalThis.document ??= loadDocument;
// U-ALL-FIX-1126 integration: for SSR tests whose renders must see "no DOM" (official code that branches on `document` —
// shared-frame's root-font-size probe, floating-ui's Element checks): call after the graph has loaded (end of before()).
// Removes only this stub, never a document a test installed itself.
export function releaseLoadDocument() { if (globalThis.document === loadDocument) delete globalThis.document; }
// transcript lane (U-ALL-FIX-1126 r4-06): the Chat answer body is the generated chat-renderer-v4 (ca2ef848d EP → c89efce1a
// Mu), whose ca129fbf3 builds hast-util-from-dom's parser at load (`var pe = new DOMParser()`); same stub as
// chat-renderer-v4.test.mjs — SSR never parses HTML through it (tests that do install katex-mini-dom's parser).
globalThis.DOMParser ??= class DOMParser { parseFromString() { throw Error("DOMParser.parseFromString used"); } };
