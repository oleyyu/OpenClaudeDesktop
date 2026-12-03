// Files pane tree geometry, ported with citation from Claude Desktop 6.28899.6 c621b1e2d-B8XlNTBa.js (claude-6.28899.6-1to1-
// 20261130 panes-25, FIDELITY POLICY 3). The host's 3.6556.2 cut (src/generated/code-current/file-tree-style.mjs, extract-
// code-ui-current.mjs) chose the icon size by the fizzy-lake "panels" part (`t("panels") ? "sm" : "xs"`, off here, so xs);
// 6.28899.6 folded that part on: c621b1e2d `t()` is "sm" always, read as M_() by the c9bd7af9c tree row for the
// DisclosureCaret, the Folder icon and the file-type icon. The rest is unchanged arithmetic over that size, plus the row's
// paddingInlineEnd 8 (`s(e)`). Only constants and pure functions; the size table is 6 shared-frame xo (`ql` here).
//   function t(){return "sm"}  function n(){return e[t()].px/2}  function r(){return 8+n()}  function i(){return n()+4}
//   function s(e){return {paddingInlineStart:8+e*i(),paddingInlineEnd:8}}
//   function l(e){let t=e*i();return `linear-gradient(${c}, transparent ${t}px, var(--cds-border) ${t}px ${t+1}px, transparent ${t+1}px)`}
//   function u(e){if(e===0)return{};let t=i();return {"--file-tree-guides":`repeating-linear-gradient(${c}, var(--cds-border) 0 1px, transparent 1px ${t}px)`,
//     "--file-tree-guides-x":`${r()}px`,backgroundPosition:`${r()}px 0`,backgroundRepeat:"no-repeat",backgroundSize:`${e*t}px 100%`}}
//   function d(e){return {...s(e),...u(e)}}
const ICON_PX = Object.freeze({ xs: 12, sm: 16, md: 20, lg: 24, xl: 28, xxl: 32 });
const GUIDES_TO = "var(--file-tree-guides-to, to right)";

export function fileTreeIconSize() {
  return "sm";
}
const halfIcon = () => ICON_PX[fileTreeIconSize()] / 2;
const guideX = () => 8 + halfIcon();
const levelStep = () => halfIcon() + 4;

export function treeIndent(level) {
  return { paddingInlineStart: 8 + level * levelStep(), paddingInlineEnd: 8 };
}
export function guideGradient(level) {
  const x = level * levelStep();
  return `linear-gradient(${GUIDES_TO}, transparent ${x}px, var(--cds-border) ${x}px ${x + 1}px, transparent ${x + 1}px)`;
}
export function fileTreeGuideStyle(level) {
  if (level === 0) return {};
  const step = levelStep();
  return {
    "--file-tree-guides": `repeating-linear-gradient(${GUIDES_TO}, var(--cds-border) 0 1px, transparent 1px ${step}px)`,
    "--file-tree-guides-x": `${guideX()}px`,
    backgroundPosition: `${guideX()}px 0`,
    backgroundRepeat: "no-repeat",
    backgroundSize: `${level * step}px 100%`,
  };
}
export function fileTreeRowStyle(level) {
  return { ...treeIndent(level), ...fileTreeGuideStyle(level) };
}
