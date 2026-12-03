// Cited 6.28899.6 ports shared by more than one Cowork 4.16336.0 cut (claude-6.28899.6-1to1-20261130, lane cowork;
// FIDELITY POLICY 3, scripts/official-6-ports.mjs ports6 -> runSlicer rewrites). cds-core stays 4.16336.0, so these areas
// keep their 4.16336.0 cuts and provenance; each port reproduces one reviewed 6.28899.6 change as an exact rewrite of the
// 4.16 minified declaration, and ports6 checks the cited 6.28899.6 declaration carries the evidence.

// cowork-13: file kind by name. 4.16 shared-9 mT only called jsx/tsx and the shared-153 tT *language names* ("python",
// "javascript" …) code, so .py / .ts / .js / .sh … had no Code kind. 6.28899.6 shared-31 G_ tests the extension against
// two sets (M_ ∪ N_). The 4.16 cut has no binding for those sets, so they are inlined as the same literals.
const M6 = 'js.jsx.gs.ts.tsx.py.rb.go.rs.c.cpp.h.hpp.java.kt.swift.sh.bash.zsh.json.yaml.yml.toml.xml.html.css.scss.sql.graphql.proto.lua.r';
const N6 = '["mjs","cjs","mts","cts","pyi","pyw","cs","php","pl","dart","scala","groovy","ex","hs","clj","vue","less","htm","xhtml"]';
export function fileKindPorts6(binding = 'shared-9-BgdM6Y1f.js#mT') {
  return [
    { item: 'cowork-13', official: 'shared-31-BVA5hc9B.js#G_', binding,
      from: '["jsx","tsx"].includes(t)?"code":["svg"].includes(t)||gn.includes(t)?"image":wn.includes(t)?"code":null',
      to: `["svg"].includes(t)||gn.includes(t)?"image":new Set("${M6}".split(".")).has(t)||new Set(${N6}).has(t)?"code":null`,
      evidence: ['["mermaid","mmd"].includes(t)?"diagram":["svg"].includes(t)||Ma.includes(t)?"image":M_.has(t)||N_.has(t)?"code":null'],
      why: 'code files are recognised by extension (M_ ∪ N_, inlined), not by language name' },
    { item: 'cowork-13', official: 'shared-31-BVA5hc9B.js#M_', binding, from: `new Set("${M6}".split("."))`, to: `new Set("${M6}".split("."))`,
      evidence: [`M_=new Set("${M6}".split("."))`], why: 'citation of the inlined extension set M_' },
    { item: 'cowork-13', official: 'shared-31-BVA5hc9B.js#N_', binding, from: `new Set(${N6})`, to: `new Set(${N6})`,
      evidence: [`N_=new Set(${N6})`], why: 'citation of the inlined extension set N_' },
  ];
}
