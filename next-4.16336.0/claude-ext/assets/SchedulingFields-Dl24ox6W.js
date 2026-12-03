import {
  a as e,
  c as t,
  d as n,
  f as r,
  l as o,
  o as i,
  s as a
} from "./constants-CpkHHLjZ.js";
import {
  i as s,
  o as c,
  r as l,
  t as u
} from "./i18n-DrVQkTcv.js";
import {
  $t as d,
  Fn as f,
  Jt as p,
  Nn as m,
  Pn as g,
  Qt as y,
  U as v,
  W as b,
  Wt as _,
  Xt as w,
  Yt as x,
  Zt as E,
  a as C,
  ct as S,
  dn as R,
  et as A,
  hn as O,
  i as T,
  j,
  ln as M,
  lt as D,
  mn as N,
  qt as I,
  r as $,
  sn as F,
  ut as V,
  v as z,
  xn as B,
  yn as U
} from "./SavedPromptsService-DVfHm348.js";
import {
  At as W,
  B as K,
  Dt as G,
  M as ee,
  Mt as te,
  Ot as ne,
  R as oe,
  St as ie,
  T as ae,
  V as ce,
  _t as le,
  ct as ue,
  dt as de,
  gt as fe,
  ht as he,
  kt as pe,
  mt as me,
  n as ge,
  r as ve,
  rt as be,
  tt as xe,
  vt as Ee,
  xt as Ce
} from "./esm-D_VmRwaY.js";
const __vite__mapDeps = (i2, m2 = __vite__mapDeps, d2 = m2.f || (m2.f = [
  "assets/lazyPresenceChunk-DGQiZ7YD.js",
  "assets/constants-CpkHHLjZ.js"
])) => i2.map((i3) => d2[i3]);
var Re = r(i()), ke = r(c(), 1);
function Ae(e2) {
  if (e2.playState !== "running" || e2.effect?.getTiming().iterations === 1 / 0) return !1;
  const t2 = e2.timeline;
  return !(typeof t2 == "object" && t2 !== null && "source" in t2);
}
function Pe(e2, t2) {
  let n2 = !0, r2 = requestAnimationFrame(() => {
    r2 = requestAnimationFrame(() => {
      const r3 = (function(e3) {
        return typeof e3.getAnimations != "function" ? [] : e3.getAnimations().filter(Ae);
      })(e2);
      r3.length !== 0 ? Promise.allSettled(r3.map((e3) => e3.finished)).then(() => {
        n2 && t2();
      }) : t2();
    });
  });
  return () => {
    n2 = !1, cancelAnimationFrame(r2);
  };
}
function Oe(e2, t2) {
  try {
    return t2();
  } catch (n2) {
    return Promise.reject(n2 instanceof Error ? n2 : new Error(String(n2)));
  }
}
function Te(e2, t2) {
  if (typeof e2 == "function") return e2(t2);
  e2 && (e2.current = t2);
}
function je(e2, t2, n2) {
  return (0, Re.useMemo)(() => /* @__PURE__ */ (function(...e3) {
    return (t3) => {
      const n3 = e3.map((e4) => Te(e4, t3));
      if (n3.some((e4) => typeof e4 == "function")) return () => {
        e3.forEach((e4, t4) => {
          const r2 = n3[t4];
          typeof r2 == "function" ? r2() : Te(e4, null);
        });
      };
    };
  })(e2, t2, n2), [e2, t2, n2]);
}
var Me = e(), De = null, Ne = null, Le = /* @__PURE__ */ new Set(), Ie = /* @__PURE__ */ new Set();
function $e(e2) {
  return Le.add(e2), () => {
    Le.delete(e2);
  };
}
var Fe = () => De !== null, Ve = () => !1, ze = () => f(() => import("./lazyPresenceChunk-DGQiZ7YD.js"), __vite__mapDeps([0, 1])), Be = (0, Re.createContext)(null), Ue = (0, Re.createContext)(null);
function He(e2) {
  return Re.Children.toArray(e2).every((e3) => (0, Re.isValidElement)(e3) && e3.type === Re.Fragment && He(e3.props.children));
}
var We = /* @__PURE__ */ new Set();
function Ke(e2, t2, n2) {
  const r2 = (0, Re.useRef)(null);
  (0, Re.useEffect)(() => {
    const o2 = r2.current, i2 = t2 || o2?.plain ? (function(e3) {
      const t3 = /* @__PURE__ */ new Set();
      for (const n3 of Re.Children.toArray(e3)) (0, Re.isValidElement)(n3) && n3.key !== null && t3.add(n3.key);
      return t3;
    })(e2) : We;
    r2.current = {
      keys: i2,
      plain: t2
    }, o2?.plain && [...o2.keys].some((e3) => !i2.has(e3)) && n2?.();
  }, [e2, t2, n2]);
}
function Xe({
  children: e2,
  initial: t2,
  onExitComplete: n2,
  ...r2
}) {
  const o2 = (function(e3) {
    const t3 = (0, Re.useRef)(!1);
    (0, Re.useEffect)(() => {
      t3.current = !0;
    }, []);
    const n3 = e3 !== !1;
    return (0, Re.useMemo)(() => ({
      initial: n3,
      mounted: t3
    }), [n3]);
  })(t2), i2 = (0, Re.useSyncExternalStore)($e, Fe, Ve), [a2, s2] = (0, Re.useState)(i2);
  i2 && !a2 && He(e2) && s2(!0);
  const c2 = a2 ? De : null;
  if (Ke(e2, c2 === null, n2), c2 === null) return (0, Me.jsx)(Ue.Provider, {
    value: o2,
    children: (0, Me.jsx)(Be.Provider, {
      value: null,
      children: e2
    })
  });
  const {
    AnimatePresence: l2,
    LazyMotion: u2,
    domMax: d2
  } = c2;
  return (0, Me.jsx)(Ue.Provider, {
    value: o2,
    children: (0, Me.jsx)(Be.Provider, {
      value: c2,
      children: (0, Me.jsx)(u2, {
        features: d2,
        children: (0, Me.jsx)(l2, {
          ...r2,
          onExitComplete: n2,
          children: e2
        })
      })
    })
  });
}
Xe.displayName = "LazyPresence";
var Ge = ["custom", "exit", "transition", "variants"], qe = ["height", "width"];
function Ze(e2, t2) {
  if (typeof e2 != "object" || e2 === null) return t2;
  let n2;
  for (const r2 of qe) !(r2 in e2) || t2 !== void 0 && r2 in t2 || (n2 ??= {}, n2[r2] = "auto");
  return n2 === void 0 ? t2 : {
    ...n2,
    ...t2
  };
}
function Ye(e2) {
  const t2 = (0, Re.forwardRef)(function(t3, n2) {
    const r2 = (0, Re.useContext)(Be), o2 = (0, Re.useContext)(Ue), [i2, a2] = (0, Re.useState)(() => o2 === null || o2.initial || o2.mounted.current), s2 = (0, Re.useRef)(null), c2 = je(n2, s2), {
      enterClassName: l2,
      hideWhileExiting: u2,
      ...d2
    } = t3, f2 = i2 && l2 !== void 0;
    if ((0, Re.useEffect)(() => {
      const e3 = s2.current;
      if (f2 && e3 !== null) return Pe(e3, () => a2(!1));
    }, [f2, l2]), f2 && (d2.className = d2.className ? `${d2.className} ${l2}` : l2), r2 !== null) {
      const t4 = u2 ? r2.HidingPresenceElement : r2.PresenceElement;
      return (0, Me.jsx)(t4, {
        tag: e2,
        props: {
          ...d2,
          style: Ze(d2.exit, d2.style)
        },
        elementRef: c2
      });
    }
    for (const e3 of Ge) delete d2[e3];
    return (0, Me.jsx)(e2, {
      ...d2,
      ref: c2
    });
  });
  return t2.displayName = "LazyPresence." + (e2 === "div" ? "Div" : "Span"), t2;
}
var Qe = Object.assign(Xe, {
  Div: Ye("div"),
  Span: Ye("span")
});
function Je(e2) {
  typeof reportError == "function" ? reportError(e2) : queueMicrotask(() => {
    throw e2;
  });
}
function et(e2) {
  try {
    e2();
  } catch (t2) {
    Je(t2);
  }
}
function tt(e2) {
  let t2 = !1;
  const n2 = (e3) => {
    t2 || (t2 = !0, Je(e3));
  };
  let r2 = null;
  try {
    r2 = e2();
  } catch (o2) {
    n2(o2);
  }
  return {
    observer: r2,
    attempt(e3) {
      if (r2 === null) return !1;
      try {
        return e3(r2), !0;
      } catch (o2) {
        return n2(o2), !1;
      }
    }
  };
}
function nt(e2, t2) {
  const n2 = tt(() => new e2(t2));
  return {
    observe: (e3, t3) => n2.attempt((n3) => t3 === void 0 ? n3.observe(e3) : n3.observe(e3, t3)),
    unobserve: (e3) => n2.observer?.unobserve(e3),
    disconnect: () => n2.observer?.disconnect()
  };
}
function rt(e2, t2) {
  const n2 = tt(() => new e2(t2));
  return {
    observe: (e3, t3) => n2.attempt((n3) => n3.observe(e3, t3)),
    disconnect: () => n2.observer?.disconnect(),
    takeRecords: () => n2.observer?.takeRecords() ?? []
  };
}
var ot = {
  anthropic: !0,
  system: !0
}, it = () => {
  if (typeof document > "u") return;
  const e2 = document.documentElement.getAttribute("data-font");
  return e2 !== null && ((e3) => Object.hasOwn(ot, e3))(e2) ? e2 : void 0;
};
function at() {
  let e2, t2 = !1;
  const n2 = () => {
    const n3 = e2;
    return e2 = it(), t2 = !0, e2 !== n3;
  };
  return {
    subscribe: (e3) => {
      if (typeof MutationObserver > "u") return () => {
      };
      const r2 = rt(MutationObserver, () => {
        n2() && e3();
      });
      return r2.observe(document.documentElement, {
        attributes: !0,
        attributeFilter: ["data-font"]
      }), n2() && queueMicrotask(e3), () => {
        r2.disconnect(), t2 = !1;
      };
    },
    getSnapshot: () => (t2 || n2(), e2)
  };
}
var st = () => () => {
}, ct = () => {
}, lt = (0, Re.createContext)(void 0), ut = /* @__PURE__ */ new WeakMap(), dt = /* @__PURE__ */ new Set(["Escape", "Enter", " "]);
function ft(e2) {
  (function(e3) {
    if (e3 === void 0 || ut.has(e3)) return;
    const t2 = {
      observedInput: !1,
      lastInputDismissing: !1
    };
    ut.set(e3, t2);
    const n2 = e3.defaultView ?? e3;
    n2.addEventListener("keydown", (e4) => {
      e4.isTrusted && (t2.observedInput = !0, t2.lastInputDismissing = !e4.isComposing && dt.has(e4.key));
    }, !0), n2.addEventListener("pointerdown", (e4) => {
      e4.isTrusted && (t2.observedInput = !0, t2.lastInputDismissing = !0);
    }, !0), e3.defaultView?.addEventListener("blur", () => {
      t2.observedInput = !1, t2.lastInputDismissing = !1;
    });
  })(e2?.ownerDocument);
}
function ht(e2) {
  if (e2.relatedTarget !== null && e2.relatedTarget !== void 0) return !1;
  const t2 = e2.target?.ownerDocument ?? void 0, n2 = t2 == null ? void 0 : ut.get(t2);
  return !(n2 === void 0 || !n2.observedInput) && n2.lastInputDismissing;
}
var pt = (e2, t2) => {
  if (e2 == null || e2.theme === void 0 || e2.theme === null) return;
  const n2 = (function(e3) {
    try {
      return e3.resolve?.(e3.theme);
    } catch (t3) {
      return void (function(e4) {
        yt.has(e4) || yt.add(e4);
      })('<CdsRoot experimental.theme> could not resolve the theme "' + String(e3.theme.id) + '", so useTokenValue returns unthemed values. ' + (t3 instanceof Error ? t3.message : String(t3)));
    }
  })(e2);
  return t2 !== void 0 && t2.theme === e2.theme && t2.resolved === n2 ? t2 : {
    theme: e2.theme,
    resolved: n2
  };
}, mt = (0, Re.createContext)(void 0), gt = (function(e2) {
  const t2 = /* @__PURE__ */ new Set();
  let n2 = pt(e2);
  const r2 = n2;
  return {
    subscribe: (e3) => (t2.add(e3), () => t2.delete(e3)),
    getSnapshot: () => n2,
    getServerSnapshot: () => r2,
    getId: () => n2?.theme.id,
    set: (e3) => {
      const r3 = pt(e3, n2);
      r3 !== n2 && (n2 = r3, (() => {
        for (const e4 of t2) e4();
      })());
    }
  };
})(void 0), yt = /* @__PURE__ */ new Set(), vt = (e2 = /* @__PURE__ */ new Map(), t2 = null, n2) => ({
  nextPart: e2,
  validators: t2,
  classGroupId: n2
}), bt = "-", _t = [], wt = (e2) => {
  const t2 = Ct(e2), {
    conflictingClassGroups: n2,
    conflictingClassGroupModifiers: r2
  } = e2;
  return {
    getClassGroupId: (e3) => {
      if (e3.startsWith("[") && e3.endsWith("]")) return Et(e3);
      const n3 = e3.split(bt), r3 = n3[0] === "" && n3.length > 1 ? 1 : 0;
      return xt(n3, r3, t2);
    },
    getConflictingClassGroupIds: (e3, t3) => {
      if (t3) {
        const t4 = r2[e3], o2 = n2[e3];
        return t4 ? o2 ? ((e4, t5) => {
          const n3 = new Array(e4.length + t5.length);
          for (let r3 = 0; r3 < e4.length; r3++) n3[r3] = e4[r3];
          for (let r3 = 0; r3 < t5.length; r3++) n3[e4.length + r3] = t5[r3];
          return n3;
        })(o2, t4) : t4 : o2 || _t;
      }
      return n2[e3] || _t;
    }
  };
}, xt = (e2, t2, n2) => {
  if (e2.length - t2 === 0) return n2.classGroupId;
  const r2 = e2[t2], o2 = n2.nextPart.get(r2);
  if (o2) {
    const n3 = xt(e2, t2 + 1, o2);
    if (n3) return n3;
  }
  const i2 = n2.validators;
  if (i2 === null) return;
  const a2 = t2 === 0 ? e2.join(bt) : e2.slice(t2).join(bt), s2 = i2.length;
  for (let c2 = 0; c2 < s2; c2++) {
    const e3 = i2[c2];
    if (e3.validator(a2)) return e3.classGroupId;
  }
}, Et = (e2) => e2.slice(1, -1).indexOf(":") === -1 ? void 0 : (() => {
  const t2 = e2.slice(1, -1), n2 = t2.indexOf(":"), r2 = t2.slice(0, n2);
  return r2 ? "arbitrary.." + r2 : void 0;
})(), Ct = (e2) => {
  const {
    theme: t2,
    classGroups: n2
  } = e2;
  return St(n2, t2);
}, St = (e2, t2) => {
  const n2 = vt();
  for (const r2 in e2) {
    const o2 = e2[r2];
    Rt(o2, n2, r2, t2);
  }
  return n2;
}, Rt = (e2, t2, n2, r2) => {
  const o2 = e2.length;
  for (let i2 = 0; i2 < o2; i2++) {
    const o3 = e2[i2];
    kt(o3, t2, n2, r2);
  }
}, kt = (e2, t2, n2, r2) => {
  typeof e2 != "string" ? typeof e2 != "function" ? Ot(e2, t2, n2, r2) : Pt(e2, t2, n2, r2) : At(e2, t2, n2);
}, At = (e2, t2, n2) => {
  (e2 === "" ? t2 : Tt(t2, e2)).classGroupId = n2;
}, Pt = (e2, t2, n2, r2) => {
  jt(e2) ? Rt(e2(r2), t2, n2, r2) : (t2.validators === null && (t2.validators = []), t2.validators.push(/* @__PURE__ */ ((e3, t3) => ({
    classGroupId: e3,
    validator: t3
  }))(n2, e2)));
}, Ot = (e2, t2, n2, r2) => {
  const o2 = Object.entries(e2), i2 = o2.length;
  for (let a2 = 0; a2 < i2; a2++) {
    const [e3, i3] = o2[a2];
    Rt(i3, Tt(t2, e3), n2, r2);
  }
}, Tt = (e2, t2) => {
  let n2 = e2;
  const r2 = t2.split(bt), o2 = r2.length;
  for (let i2 = 0; i2 < o2; i2++) {
    const e3 = r2[i2];
    let t3 = n2.nextPart.get(e3);
    t3 || (t3 = vt(), n2.nextPart.set(e3, t3)), n2 = t3;
  }
  return n2;
}, jt = (e2) => "isThemeGetter" in e2 && e2.isThemeGetter === !0, Mt = (e2) => {
  if (e2 < 1) return {
    get: () => {
    },
    set: () => {
    }
  };
  let t2 = 0, n2 = /* @__PURE__ */ Object.create(null), r2 = /* @__PURE__ */ Object.create(null);
  const o2 = (o3, i2) => {
    n2[o3] = i2, t2++, t2 > e2 && (t2 = 0, r2 = n2, n2 = /* @__PURE__ */ Object.create(null));
  };
  return {
    get(e3) {
      let t3 = n2[e3];
      return t3 !== void 0 ? t3 : (t3 = r2[e3]) !== void 0 ? (o2(e3, t3), t3) : void 0;
    },
    set(e3, t3) {
      e3 in n2 ? n2[e3] = t3 : o2(e3, t3);
    }
  };
}, Dt = [], Nt = (e2, t2, n2, r2, o2) => ({
  modifiers: e2,
  hasImportantModifier: t2,
  baseClassName: n2,
  maybePostfixModifierPosition: r2,
  isExternal: o2
}), Lt = (e2) => {
  const {
    prefix: t2,
    experimentalParseClassName: n2
  } = e2;
  let r2 = (e3) => {
    const t3 = [];
    let n3, r3 = 0, o2 = 0, i2 = 0;
    const a2 = e3.length;
    for (let u2 = 0; u2 < a2; u2++) {
      const a3 = e3[u2];
      if (r3 === 0 && o2 === 0) {
        if (a3 === ":") {
          t3.push(e3.slice(i2, u2)), i2 = u2 + 1;
          continue;
        }
        if (a3 === "/") {
          n3 = u2;
          continue;
        }
      }
      a3 === "[" ? r3++ : a3 === "]" ? r3-- : a3 === "(" ? o2++ : a3 === ")" && o2--;
    }
    const s2 = t3.length === 0 ? e3 : e3.slice(i2);
    let c2 = s2, l2 = !1;
    return s2.endsWith("!") ? (c2 = s2.slice(0, -1), l2 = !0) : s2.startsWith("!") && (c2 = s2.slice(1), l2 = !0), Nt(t3, l2, c2, n3 && n3 > i2 ? n3 - i2 : void 0);
  };
  if (t2) {
    const e3 = t2 + ":", n3 = r2;
    r2 = (t3) => t3.startsWith(e3) ? n3(t3.slice(e3.length)) : Nt(Dt, !1, t3, void 0, !0);
  }
  if (n2) {
    const e3 = r2;
    r2 = (t3) => n2({
      className: t3,
      parseClassName: e3
    });
  }
  return r2;
}, It = (e2) => {
  const t2 = /* @__PURE__ */ new Map();
  return e2.orderSensitiveModifiers.forEach((e3, n2) => {
    t2.set(e3, 1e6 + n2);
  }), (e3) => {
    const n2 = [];
    let r2 = [];
    for (let o2 = 0; o2 < e3.length; o2++) {
      const i2 = e3[o2], a2 = i2[0] === "[", s2 = t2.has(i2);
      a2 || s2 ? (r2.length > 0 && (r2.sort(), n2.push(...r2), r2 = []), n2.push(i2)) : r2.push(i2);
    }
    return r2.length > 0 && (r2.sort(), n2.push(...r2)), n2;
  };
}, $t = /\s+/, Ft = (e2) => {
  if (typeof e2 == "string") return e2;
  let t2, n2 = "";
  for (let r2 = 0; r2 < e2.length; r2++) e2[r2] && (t2 = Ft(e2[r2])) && (n2 && (n2 += " "), n2 += t2);
  return n2;
}, Vt = (e2, ...t2) => {
  let n2, r2, o2, i2;
  const a2 = (e3) => {
    const t3 = r2(e3);
    if (t3) return t3;
    const i3 = ((e4, t4) => {
      const {
        parseClassName: n3,
        getClassGroupId: r3,
        getConflictingClassGroupIds: o3,
        sortModifiers: i4
      } = t4, a3 = [], s2 = e4.trim().split($t);
      let c2 = "";
      for (let l2 = s2.length - 1; l2 >= 0; l2 -= 1) {
        const e5 = s2[l2], {
          isExternal: t5,
          modifiers: u2,
          hasImportantModifier: d2,
          baseClassName: f2,
          maybePostfixModifierPosition: h2
        } = n3(e5);
        if (t5) {
          c2 = e5 + (c2.length > 0 ? " " + c2 : c2);
          continue;
        }
        let p2 = !!h2, m2 = r3(p2 ? f2.substring(0, h2) : f2);
        if (!m2) {
          if (!p2) {
            c2 = e5 + (c2.length > 0 ? " " + c2 : c2);
            continue;
          }
          if (m2 = r3(f2), !m2) {
            c2 = e5 + (c2.length > 0 ? " " + c2 : c2);
            continue;
          }
          p2 = !1;
        }
        const g2 = u2.length === 0 ? "" : u2.length === 1 ? u2[0] : i4(u2).join(":"), y2 = d2 ? g2 + "!" : g2, v2 = y2 + m2;
        if (a3.indexOf(v2) > -1) continue;
        a3.push(v2);
        const b2 = o3(m2, p2);
        for (let n4 = 0; n4 < b2.length; ++n4) {
          const e6 = b2[n4];
          a3.push(y2 + e6);
        }
        c2 = e5 + (c2.length > 0 ? " " + c2 : c2);
      }
      return c2;
    })(e3, n2);
    return o2(e3, i3), i3;
  };
  return i2 = (s2) => {
    const c2 = t2.reduce((e3, t3) => t3(e3), e2());
    return n2 = ((e3) => ({
      cache: Mt(e3.cacheSize),
      parseClassName: Lt(e3),
      sortModifiers: It(e3),
      ...wt(e3)
    }))(c2), r2 = n2.cache.get, o2 = n2.cache.set, i2 = a2, a2(s2);
  }, (...e3) => i2(((...e4) => {
    let t3, n3, r3 = 0, o3 = "";
    for (; r3 < e4.length; ) (t3 = e4[r3++]) && (n3 = Ft(t3)) && (o3 && (o3 += " "), o3 += n3);
    return o3;
  })(...e3));
}, zt = [], Bt = (e2) => {
  const t2 = (t3) => t3[e2] || zt;
  return t2.isThemeGetter = !0, t2;
}, Ut = /^\[(?:(\w[\w-]*):)?(.+)\]$/i, Ht = /^\((?:(\w[\w-]*):)?(.+)\)$/i, Wt = /^\d+\/\d+$/, Kt = /^(\d+(\.\d+)?)?(xs|sm|md|lg|xl)$/, Xt = /\d+(%|px|r?em|[sdl]?v([hwib]|min|max)|pt|pc|in|cm|mm|cap|ch|ex|r?lh|cq(w|h|i|b|min|max))|\b(calc|min|max|clamp)\(.+\)|^0$/, Gt = /^(rgba?|hsla?|hwb|(ok)?(lab|lch)|color-mix)\(.+\)$/, qt = /^(inset_)?-?((\d+)?\.?(\d+)[a-z]+|0)_-?((\d+)?\.?(\d+)[a-z]+|0)/, Zt = /^(url|image|image-set|cross-fade|element|(repeating-)?(linear|radial|conic)-gradient)\(.+\)$/, Yt = (e2) => Wt.test(e2), Qt = (e2) => !!e2 && !Number.isNaN(Number(e2)), Jt = (e2) => !!e2 && Number.isInteger(Number(e2)), en = (e2) => e2.endsWith("%") && Qt(e2.slice(0, -1)), tn = (e2) => Kt.test(e2), nn = () => !0, rn = (e2) => Xt.test(e2) && !Gt.test(e2), on = () => !1, an = (e2) => qt.test(e2), sn = (e2) => Zt.test(e2), cn = (e2) => !un(e2) && !gn(e2), ln = (e2) => En(e2, kn, on), un = (e2) => Ut.test(e2), dn = (e2) => En(e2, An, rn), fn = (e2) => En(e2, Pn, Qt), hn = (e2) => En(e2, Sn, on), pn = (e2) => En(e2, Rn, sn), mn = (e2) => En(e2, Tn, an), gn = (e2) => Ht.test(e2), yn = (e2) => Cn(e2, An), vn = (e2) => Cn(e2, On), bn = (e2) => Cn(e2, Sn), _n = (e2) => Cn(e2, kn), wn = (e2) => Cn(e2, Rn), xn = (e2) => Cn(e2, Tn, !0), En = (e2, t2, n2) => {
  const r2 = Ut.exec(e2);
  return !!r2 && (r2[1] ? t2(r2[1]) : n2(r2[2]));
}, Cn = (e2, t2, n2 = !1) => {
  const r2 = Ht.exec(e2);
  return !!r2 && (r2[1] ? t2(r2[1]) : n2);
}, Sn = (e2) => e2 === "position" || e2 === "percentage", Rn = (e2) => e2 === "image" || e2 === "url", kn = (e2) => e2 === "length" || e2 === "size" || e2 === "bg-size", An = (e2) => e2 === "length", Pn = (e2) => e2 === "number", On = (e2) => e2 === "family-name", Tn = (e2) => e2 === "shadow", jn = Object.defineProperty({
  __proto__: null,
  isAny: nn,
  isAnyNonArbitrary: cn,
  isArbitraryImage: pn,
  isArbitraryLength: dn,
  isArbitraryNumber: fn,
  isArbitraryPosition: hn,
  isArbitraryShadow: mn,
  isArbitrarySize: ln,
  isArbitraryValue: un,
  isArbitraryVariable: gn,
  isArbitraryVariableFamilyName: vn,
  isArbitraryVariableImage: wn,
  isArbitraryVariableLength: yn,
  isArbitraryVariablePosition: bn,
  isArbitraryVariableShadow: xn,
  isArbitraryVariableSize: _n,
  isFraction: Yt,
  isInteger: Jt,
  isNumber: Qt,
  isPercent: en,
  isTshirtSize: tn
}, Symbol.toStringTag, {
  value: "Module"
}), Mn = () => {
  const e2 = Bt("color"), t2 = Bt("font"), n2 = Bt("text"), r2 = Bt("font-weight"), o2 = Bt("tracking"), i2 = Bt("leading"), a2 = Bt("breakpoint"), s2 = Bt("container"), c2 = Bt("spacing"), l2 = Bt("radius"), u2 = Bt("shadow"), d2 = Bt("inset-shadow"), f2 = Bt("text-shadow"), h2 = Bt("drop-shadow"), p2 = Bt("blur"), m2 = Bt("perspective"), g2 = Bt("aspect"), y2 = Bt("ease"), v2 = Bt("animate"), b2 = () => [
    "center",
    "top",
    "bottom",
    "left",
    "right",
    "top-left",
    "left-top",
    "top-right",
    "right-top",
    "bottom-right",
    "right-bottom",
    "bottom-left",
    "left-bottom",
    gn,
    un
  ], _2 = () => [gn, un, c2], w2 = () => [Yt, "full", "auto", ..._2()], x2 = () => [Jt, "none", "subgrid", gn, un], E2 = () => ["auto", {
    span: ["full", Jt, gn, un]
  }, Jt, gn, un], C2 = () => [Jt, "auto", gn, un], S2 = () => ["auto", "min", "max", "fr", gn, un], R2 = () => ["auto", ..._2()], k2 = () => [
    Yt,
    "auto",
    "full",
    "dvw",
    "dvh",
    "lvw",
    "lvh",
    "svw",
    "svh",
    "min",
    "max",
    "fit",
    ..._2()
  ], A2 = () => [e2, gn, un], P2 = () => [
    "center",
    "top",
    "bottom",
    "left",
    "right",
    "top-left",
    "left-top",
    "top-right",
    "right-top",
    "bottom-right",
    "right-bottom",
    "bottom-left",
    "left-bottom",
    bn,
    hn,
    {
      position: [gn, un]
    }
  ], O2 = () => ["auto", "cover", "contain", _n, ln, {
    size: [gn, un]
  }], T2 = () => [en, yn, dn], j2 = () => ["", "none", "full", l2, gn, un], M2 = () => ["", Qt, yn, dn], D2 = () => [Qt, en, bn, hn], N2 = () => ["", "none", p2, gn, un], L2 = () => ["none", Qt, gn, un], I2 = () => ["none", Qt, gn, un], $2 = () => [Qt, gn, un], F2 = () => [Yt, "full", ..._2()];
  return {
    cacheSize: 500,
    theme: {
      animate: ["spin", "ping", "pulse", "bounce"],
      aspect: ["video"],
      blur: [tn],
      breakpoint: [tn],
      color: [nn],
      container: [tn],
      "drop-shadow": [tn],
      ease: ["in", "out", "in-out"],
      font: [cn],
      "font-weight": [
        "thin",
        "extralight",
        "light",
        "normal",
        "medium",
        "semibold",
        "bold",
        "extrabold",
        "black"
      ],
      "inset-shadow": [tn],
      leading: ["none", "tight", "snug", "normal", "relaxed", "loose"],
      perspective: ["dramatic", "near", "normal", "midrange", "distant", "none"],
      radius: [tn],
      shadow: [tn],
      spacing: ["px", Qt],
      text: [tn],
      "text-shadow": [tn],
      tracking: ["tighter", "tight", "normal", "wide", "wider", "widest"]
    },
    classGroups: {
      aspect: [{
        aspect: ["auto", "square", Yt, un, gn, g2]
      }],
      container: ["container"],
      columns: [{
        columns: [Qt, un, gn, s2]
      }],
      "break-after": [{
        "break-after": [
          "auto",
          "avoid",
          "all",
          "avoid-page",
          "page",
          "left",
          "right",
          "column"
        ]
      }],
      "break-before": [{
        "break-before": [
          "auto",
          "avoid",
          "all",
          "avoid-page",
          "page",
          "left",
          "right",
          "column"
        ]
      }],
      "break-inside": [{
        "break-inside": ["auto", "avoid", "avoid-page", "avoid-column"]
      }],
      "box-decoration": [{
        "box-decoration": ["slice", "clone"]
      }],
      box: [{
        box: ["border", "content"]
      }],
      display: [
        "block",
        "inline-block",
        "inline",
        "flex",
        "inline-flex",
        "table",
        "inline-table",
        "table-caption",
        "table-cell",
        "table-column",
        "table-column-group",
        "table-footer-group",
        "table-header-group",
        "table-row-group",
        "table-row",
        "flow-root",
        "grid",
        "inline-grid",
        "contents",
        "list-item",
        "hidden"
      ],
      sr: ["sr-only", "not-sr-only"],
      float: [{
        float: ["right", "left", "none", "start", "end"]
      }],
      clear: [{
        clear: ["left", "right", "both", "none", "start", "end"]
      }],
      isolation: ["isolate", "isolation-auto"],
      "object-fit": [{
        object: ["contain", "cover", "fill", "none", "scale-down"]
      }],
      "object-position": [{
        object: b2()
      }],
      overflow: [{
        overflow: ["auto", "hidden", "clip", "visible", "scroll"]
      }],
      "overflow-x": [{
        "overflow-x": ["auto", "hidden", "clip", "visible", "scroll"]
      }],
      "overflow-y": [{
        "overflow-y": ["auto", "hidden", "clip", "visible", "scroll"]
      }],
      overscroll: [{
        overscroll: ["auto", "contain", "none"]
      }],
      "overscroll-x": [{
        "overscroll-x": ["auto", "contain", "none"]
      }],
      "overscroll-y": [{
        "overscroll-y": ["auto", "contain", "none"]
      }],
      position: ["static", "fixed", "absolute", "relative", "sticky"],
      inset: [{
        inset: w2()
      }],
      "inset-x": [{
        "inset-x": w2()
      }],
      "inset-y": [{
        "inset-y": w2()
      }],
      start: [{
        start: w2()
      }],
      end: [{
        end: w2()
      }],
      top: [{
        top: w2()
      }],
      right: [{
        right: w2()
      }],
      bottom: [{
        bottom: w2()
      }],
      left: [{
        left: w2()
      }],
      visibility: ["visible", "invisible", "collapse"],
      z: [{
        z: [Jt, "auto", gn, un]
      }],
      basis: [{
        basis: [Yt, "full", "auto", s2, ..._2()]
      }],
      "flex-direction": [{
        flex: ["row", "row-reverse", "col", "col-reverse"]
      }],
      "flex-wrap": [{
        flex: ["nowrap", "wrap", "wrap-reverse"]
      }],
      flex: [{
        flex: [Qt, Yt, "auto", "initial", "none", un]
      }],
      grow: [{
        grow: ["", Qt, gn, un]
      }],
      shrink: [{
        shrink: ["", Qt, gn, un]
      }],
      order: [{
        order: [Jt, "first", "last", "none", gn, un]
      }],
      "grid-cols": [{
        "grid-cols": x2()
      }],
      "col-start-end": [{
        col: E2()
      }],
      "col-start": [{
        "col-start": C2()
      }],
      "col-end": [{
        "col-end": C2()
      }],
      "grid-rows": [{
        "grid-rows": x2()
      }],
      "row-start-end": [{
        row: E2()
      }],
      "row-start": [{
        "row-start": C2()
      }],
      "row-end": [{
        "row-end": C2()
      }],
      "grid-flow": [{
        "grid-flow": ["row", "col", "dense", "row-dense", "col-dense"]
      }],
      "auto-cols": [{
        "auto-cols": S2()
      }],
      "auto-rows": [{
        "auto-rows": S2()
      }],
      gap: [{
        gap: _2()
      }],
      "gap-x": [{
        "gap-x": _2()
      }],
      "gap-y": [{
        "gap-y": _2()
      }],
      "justify-content": [{
        justify: [
          "start",
          "end",
          "center",
          "between",
          "around",
          "evenly",
          "stretch",
          "baseline",
          "center-safe",
          "end-safe",
          "normal"
        ]
      }],
      "justify-items": [{
        "justify-items": [
          "start",
          "end",
          "center",
          "stretch",
          "center-safe",
          "end-safe",
          "normal"
        ]
      }],
      "justify-self": [{
        "justify-self": [
          "auto",
          "start",
          "end",
          "center",
          "stretch",
          "center-safe",
          "end-safe"
        ]
      }],
      "align-content": [{
        content: [
          "normal",
          "start",
          "end",
          "center",
          "between",
          "around",
          "evenly",
          "stretch",
          "baseline",
          "center-safe",
          "end-safe"
        ]
      }],
      "align-items": [{
        items: ["start", "end", "center", "stretch", "center-safe", "end-safe", {
          baseline: ["", "last"]
        }]
      }],
      "align-self": [{
        self: ["auto", "start", "end", "center", "stretch", "center-safe", "end-safe", {
          baseline: ["", "last"]
        }]
      }],
      "place-content": [{
        "place-content": [
          "start",
          "end",
          "center",
          "between",
          "around",
          "evenly",
          "stretch",
          "baseline",
          "center-safe",
          "end-safe"
        ]
      }],
      "place-items": [{
        "place-items": [
          "start",
          "end",
          "center",
          "stretch",
          "center-safe",
          "end-safe",
          "baseline"
        ]
      }],
      "place-self": [{
        "place-self": ["auto", "start", "end", "center", "stretch", "center-safe", "end-safe"]
      }],
      p: [{
        p: _2()
      }],
      px: [{
        px: _2()
      }],
      py: [{
        py: _2()
      }],
      ps: [{
        ps: _2()
      }],
      pe: [{
        pe: _2()
      }],
      pt: [{
        pt: _2()
      }],
      pr: [{
        pr: _2()
      }],
      pb: [{
        pb: _2()
      }],
      pl: [{
        pl: _2()
      }],
      m: [{
        m: R2()
      }],
      mx: [{
        mx: R2()
      }],
      my: [{
        my: R2()
      }],
      ms: [{
        ms: R2()
      }],
      me: [{
        me: R2()
      }],
      mt: [{
        mt: R2()
      }],
      mr: [{
        mr: R2()
      }],
      mb: [{
        mb: R2()
      }],
      ml: [{
        ml: R2()
      }],
      "space-x": [{
        "space-x": _2()
      }],
      "space-x-reverse": ["space-x-reverse"],
      "space-y": [{
        "space-y": _2()
      }],
      "space-y-reverse": ["space-y-reverse"],
      size: [{
        size: k2()
      }],
      w: [{
        w: [s2, "screen", ...k2()]
      }],
      "min-w": [{
        "min-w": [s2, "screen", "none", ...k2()]
      }],
      "max-w": [{
        "max-w": [s2, "screen", "none", "prose", {
          screen: [a2]
        }, ...k2()]
      }],
      h: [{
        h: ["screen", "lh", ...k2()]
      }],
      "min-h": [{
        "min-h": ["screen", "lh", "none", ...k2()]
      }],
      "max-h": [{
        "max-h": ["screen", "lh", ...k2()]
      }],
      "font-size": [{
        text: ["base", n2, yn, dn]
      }],
      "font-smoothing": ["antialiased", "subpixel-antialiased"],
      "font-style": ["italic", "not-italic"],
      "font-weight": [{
        font: [r2, gn, fn]
      }],
      "font-stretch": [{
        "font-stretch": [
          "ultra-condensed",
          "extra-condensed",
          "condensed",
          "semi-condensed",
          "normal",
          "semi-expanded",
          "expanded",
          "extra-expanded",
          "ultra-expanded",
          en,
          un
        ]
      }],
      "font-family": [{
        font: [vn, un, t2]
      }],
      "fvn-normal": ["normal-nums"],
      "fvn-ordinal": ["ordinal"],
      "fvn-slashed-zero": ["slashed-zero"],
      "fvn-figure": ["lining-nums", "oldstyle-nums"],
      "fvn-spacing": ["proportional-nums", "tabular-nums"],
      "fvn-fraction": ["diagonal-fractions", "stacked-fractions"],
      tracking: [{
        tracking: [o2, gn, un]
      }],
      "line-clamp": [{
        "line-clamp": [Qt, "none", gn, fn]
      }],
      leading: [{
        leading: [i2, ..._2()]
      }],
      "list-image": [{
        "list-image": ["none", gn, un]
      }],
      "list-style-position": [{
        list: ["inside", "outside"]
      }],
      "list-style-type": [{
        list: ["disc", "decimal", "none", gn, un]
      }],
      "text-alignment": [{
        text: ["left", "center", "right", "justify", "start", "end"]
      }],
      "placeholder-color": [{
        placeholder: A2()
      }],
      "text-color": [{
        text: A2()
      }],
      "text-decoration": ["underline", "overline", "line-through", "no-underline"],
      "text-decoration-style": [{
        decoration: ["solid", "dashed", "dotted", "double", "wavy"]
      }],
      "text-decoration-thickness": [{
        decoration: [Qt, "from-font", "auto", gn, dn]
      }],
      "text-decoration-color": [{
        decoration: A2()
      }],
      "underline-offset": [{
        "underline-offset": [Qt, "auto", gn, un]
      }],
      "text-transform": ["uppercase", "lowercase", "capitalize", "normal-case"],
      "text-overflow": ["truncate", "text-ellipsis", "text-clip"],
      "text-wrap": [{
        text: ["wrap", "nowrap", "balance", "pretty"]
      }],
      indent: [{
        indent: _2()
      }],
      "vertical-align": [{
        align: [
          "baseline",
          "top",
          "middle",
          "bottom",
          "text-top",
          "text-bottom",
          "sub",
          "super",
          gn,
          un
        ]
      }],
      whitespace: [{
        whitespace: ["normal", "nowrap", "pre", "pre-line", "pre-wrap", "break-spaces"]
      }],
      break: [{
        break: ["normal", "words", "all", "keep"]
      }],
      wrap: [{
        wrap: ["break-word", "anywhere", "normal"]
      }],
      hyphens: [{
        hyphens: ["none", "manual", "auto"]
      }],
      content: [{
        content: ["none", gn, un]
      }],
      "bg-attachment": [{
        bg: ["fixed", "local", "scroll"]
      }],
      "bg-clip": [{
        "bg-clip": ["border", "padding", "content", "text"]
      }],
      "bg-origin": [{
        "bg-origin": ["border", "padding", "content"]
      }],
      "bg-position": [{
        bg: P2()
      }],
      "bg-repeat": [{
        bg: ["no-repeat", {
          repeat: ["", "x", "y", "space", "round"]
        }]
      }],
      "bg-size": [{
        bg: O2()
      }],
      "bg-image": [{
        bg: ["none", {
          linear: [{
            to: ["t", "tr", "r", "br", "b", "bl", "l", "tl"]
          }, Jt, gn, un],
          radial: ["", gn, un],
          conic: [Jt, gn, un]
        }, wn, pn]
      }],
      "bg-color": [{
        bg: A2()
      }],
      "gradient-from-pos": [{
        from: T2()
      }],
      "gradient-via-pos": [{
        via: T2()
      }],
      "gradient-to-pos": [{
        to: T2()
      }],
      "gradient-from": [{
        from: A2()
      }],
      "gradient-via": [{
        via: A2()
      }],
      "gradient-to": [{
        to: A2()
      }],
      rounded: [{
        rounded: j2()
      }],
      "rounded-s": [{
        "rounded-s": j2()
      }],
      "rounded-e": [{
        "rounded-e": j2()
      }],
      "rounded-t": [{
        "rounded-t": j2()
      }],
      "rounded-r": [{
        "rounded-r": j2()
      }],
      "rounded-b": [{
        "rounded-b": j2()
      }],
      "rounded-l": [{
        "rounded-l": j2()
      }],
      "rounded-ss": [{
        "rounded-ss": j2()
      }],
      "rounded-se": [{
        "rounded-se": j2()
      }],
      "rounded-ee": [{
        "rounded-ee": j2()
      }],
      "rounded-es": [{
        "rounded-es": j2()
      }],
      "rounded-tl": [{
        "rounded-tl": j2()
      }],
      "rounded-tr": [{
        "rounded-tr": j2()
      }],
      "rounded-br": [{
        "rounded-br": j2()
      }],
      "rounded-bl": [{
        "rounded-bl": j2()
      }],
      "border-w": [{
        border: M2()
      }],
      "border-w-x": [{
        "border-x": M2()
      }],
      "border-w-y": [{
        "border-y": M2()
      }],
      "border-w-s": [{
        "border-s": M2()
      }],
      "border-w-e": [{
        "border-e": M2()
      }],
      "border-w-t": [{
        "border-t": M2()
      }],
      "border-w-r": [{
        "border-r": M2()
      }],
      "border-w-b": [{
        "border-b": M2()
      }],
      "border-w-l": [{
        "border-l": M2()
      }],
      "divide-x": [{
        "divide-x": M2()
      }],
      "divide-x-reverse": ["divide-x-reverse"],
      "divide-y": [{
        "divide-y": M2()
      }],
      "divide-y-reverse": ["divide-y-reverse"],
      "border-style": [{
        border: ["solid", "dashed", "dotted", "double", "hidden", "none"]
      }],
      "divide-style": [{
        divide: ["solid", "dashed", "dotted", "double", "hidden", "none"]
      }],
      "border-color": [{
        border: A2()
      }],
      "border-color-x": [{
        "border-x": A2()
      }],
      "border-color-y": [{
        "border-y": A2()
      }],
      "border-color-s": [{
        "border-s": A2()
      }],
      "border-color-e": [{
        "border-e": A2()
      }],
      "border-color-t": [{
        "border-t": A2()
      }],
      "border-color-r": [{
        "border-r": A2()
      }],
      "border-color-b": [{
        "border-b": A2()
      }],
      "border-color-l": [{
        "border-l": A2()
      }],
      "divide-color": [{
        divide: A2()
      }],
      "outline-style": [{
        outline: ["solid", "dashed", "dotted", "double", "none", "hidden"]
      }],
      "outline-offset": [{
        "outline-offset": [Qt, gn, un]
      }],
      "outline-w": [{
        outline: ["", Qt, yn, dn]
      }],
      "outline-color": [{
        outline: A2()
      }],
      shadow: [{
        shadow: ["", "none", u2, xn, mn]
      }],
      "shadow-color": [{
        shadow: A2()
      }],
      "inset-shadow": [{
        "inset-shadow": ["none", d2, xn, mn]
      }],
      "inset-shadow-color": [{
        "inset-shadow": A2()
      }],
      "ring-w": [{
        ring: M2()
      }],
      "ring-w-inset": ["ring-inset"],
      "ring-color": [{
        ring: A2()
      }],
      "ring-offset-w": [{
        "ring-offset": [Qt, dn]
      }],
      "ring-offset-color": [{
        "ring-offset": A2()
      }],
      "inset-ring-w": [{
        "inset-ring": M2()
      }],
      "inset-ring-color": [{
        "inset-ring": A2()
      }],
      "text-shadow": [{
        "text-shadow": ["none", f2, xn, mn]
      }],
      "text-shadow-color": [{
        "text-shadow": A2()
      }],
      opacity: [{
        opacity: [Qt, gn, un]
      }],
      "mix-blend": [{
        "mix-blend": [
          "normal",
          "multiply",
          "screen",
          "overlay",
          "darken",
          "lighten",
          "color-dodge",
          "color-burn",
          "hard-light",
          "soft-light",
          "difference",
          "exclusion",
          "hue",
          "saturation",
          "color",
          "luminosity",
          "plus-darker",
          "plus-lighter"
        ]
      }],
      "bg-blend": [{
        "bg-blend": [
          "normal",
          "multiply",
          "screen",
          "overlay",
          "darken",
          "lighten",
          "color-dodge",
          "color-burn",
          "hard-light",
          "soft-light",
          "difference",
          "exclusion",
          "hue",
          "saturation",
          "color",
          "luminosity"
        ]
      }],
      "mask-clip": [{
        "mask-clip": ["border", "padding", "content", "fill", "stroke", "view"]
      }, "mask-no-clip"],
      "mask-composite": [{
        mask: ["add", "subtract", "intersect", "exclude"]
      }],
      "mask-image-linear-pos": [{
        "mask-linear": [Qt]
      }],
      "mask-image-linear-from-pos": [{
        "mask-linear-from": D2()
      }],
      "mask-image-linear-to-pos": [{
        "mask-linear-to": D2()
      }],
      "mask-image-linear-from-color": [{
        "mask-linear-from": A2()
      }],
      "mask-image-linear-to-color": [{
        "mask-linear-to": A2()
      }],
      "mask-image-t-from-pos": [{
        "mask-t-from": D2()
      }],
      "mask-image-t-to-pos": [{
        "mask-t-to": D2()
      }],
      "mask-image-t-from-color": [{
        "mask-t-from": A2()
      }],
      "mask-image-t-to-color": [{
        "mask-t-to": A2()
      }],
      "mask-image-r-from-pos": [{
        "mask-r-from": D2()
      }],
      "mask-image-r-to-pos": [{
        "mask-r-to": D2()
      }],
      "mask-image-r-from-color": [{
        "mask-r-from": A2()
      }],
      "mask-image-r-to-color": [{
        "mask-r-to": A2()
      }],
      "mask-image-b-from-pos": [{
        "mask-b-from": D2()
      }],
      "mask-image-b-to-pos": [{
        "mask-b-to": D2()
      }],
      "mask-image-b-from-color": [{
        "mask-b-from": A2()
      }],
      "mask-image-b-to-color": [{
        "mask-b-to": A2()
      }],
      "mask-image-l-from-pos": [{
        "mask-l-from": D2()
      }],
      "mask-image-l-to-pos": [{
        "mask-l-to": D2()
      }],
      "mask-image-l-from-color": [{
        "mask-l-from": A2()
      }],
      "mask-image-l-to-color": [{
        "mask-l-to": A2()
      }],
      "mask-image-x-from-pos": [{
        "mask-x-from": D2()
      }],
      "mask-image-x-to-pos": [{
        "mask-x-to": D2()
      }],
      "mask-image-x-from-color": [{
        "mask-x-from": A2()
      }],
      "mask-image-x-to-color": [{
        "mask-x-to": A2()
      }],
      "mask-image-y-from-pos": [{
        "mask-y-from": D2()
      }],
      "mask-image-y-to-pos": [{
        "mask-y-to": D2()
      }],
      "mask-image-y-from-color": [{
        "mask-y-from": A2()
      }],
      "mask-image-y-to-color": [{
        "mask-y-to": A2()
      }],
      "mask-image-radial": [{
        "mask-radial": [gn, un]
      }],
      "mask-image-radial-from-pos": [{
        "mask-radial-from": D2()
      }],
      "mask-image-radial-to-pos": [{
        "mask-radial-to": D2()
      }],
      "mask-image-radial-from-color": [{
        "mask-radial-from": A2()
      }],
      "mask-image-radial-to-color": [{
        "mask-radial-to": A2()
      }],
      "mask-image-radial-shape": [{
        "mask-radial": ["circle", "ellipse"]
      }],
      "mask-image-radial-size": [{
        "mask-radial": [{
          closest: ["side", "corner"],
          farthest: ["side", "corner"]
        }]
      }],
      "mask-image-radial-pos": [{
        "mask-radial-at": [
          "center",
          "top",
          "bottom",
          "left",
          "right",
          "top-left",
          "left-top",
          "top-right",
          "right-top",
          "bottom-right",
          "right-bottom",
          "bottom-left",
          "left-bottom"
        ]
      }],
      "mask-image-conic-pos": [{
        "mask-conic": [Qt]
      }],
      "mask-image-conic-from-pos": [{
        "mask-conic-from": D2()
      }],
      "mask-image-conic-to-pos": [{
        "mask-conic-to": D2()
      }],
      "mask-image-conic-from-color": [{
        "mask-conic-from": A2()
      }],
      "mask-image-conic-to-color": [{
        "mask-conic-to": A2()
      }],
      "mask-mode": [{
        mask: ["alpha", "luminance", "match"]
      }],
      "mask-origin": [{
        "mask-origin": ["border", "padding", "content", "fill", "stroke", "view"]
      }],
      "mask-position": [{
        mask: P2()
      }],
      "mask-repeat": [{
        mask: ["no-repeat", {
          repeat: ["", "x", "y", "space", "round"]
        }]
      }],
      "mask-size": [{
        mask: O2()
      }],
      "mask-type": [{
        "mask-type": ["alpha", "luminance"]
      }],
      "mask-image": [{
        mask: ["none", gn, un]
      }],
      filter: [{
        filter: ["", "none", gn, un]
      }],
      blur: [{
        blur: N2()
      }],
      brightness: [{
        brightness: [Qt, gn, un]
      }],
      contrast: [{
        contrast: [Qt, gn, un]
      }],
      "drop-shadow": [{
        "drop-shadow": ["", "none", h2, xn, mn]
      }],
      "drop-shadow-color": [{
        "drop-shadow": A2()
      }],
      grayscale: [{
        grayscale: ["", Qt, gn, un]
      }],
      "hue-rotate": [{
        "hue-rotate": [Qt, gn, un]
      }],
      invert: [{
        invert: ["", Qt, gn, un]
      }],
      saturate: [{
        saturate: [Qt, gn, un]
      }],
      sepia: [{
        sepia: ["", Qt, gn, un]
      }],
      "backdrop-filter": [{
        "backdrop-filter": ["", "none", gn, un]
      }],
      "backdrop-blur": [{
        "backdrop-blur": N2()
      }],
      "backdrop-brightness": [{
        "backdrop-brightness": [Qt, gn, un]
      }],
      "backdrop-contrast": [{
        "backdrop-contrast": [Qt, gn, un]
      }],
      "backdrop-grayscale": [{
        "backdrop-grayscale": ["", Qt, gn, un]
      }],
      "backdrop-hue-rotate": [{
        "backdrop-hue-rotate": [Qt, gn, un]
      }],
      "backdrop-invert": [{
        "backdrop-invert": ["", Qt, gn, un]
      }],
      "backdrop-opacity": [{
        "backdrop-opacity": [Qt, gn, un]
      }],
      "backdrop-saturate": [{
        "backdrop-saturate": [Qt, gn, un]
      }],
      "backdrop-sepia": [{
        "backdrop-sepia": ["", Qt, gn, un]
      }],
      "border-collapse": [{
        border: ["collapse", "separate"]
      }],
      "border-spacing": [{
        "border-spacing": _2()
      }],
      "border-spacing-x": [{
        "border-spacing-x": _2()
      }],
      "border-spacing-y": [{
        "border-spacing-y": _2()
      }],
      "table-layout": [{
        table: ["auto", "fixed"]
      }],
      caption: [{
        caption: ["top", "bottom"]
      }],
      transition: [{
        transition: ["", "all", "colors", "opacity", "shadow", "transform", "none", gn, un]
      }],
      "transition-behavior": [{
        transition: ["normal", "discrete"]
      }],
      duration: [{
        duration: [Qt, "initial", gn, un]
      }],
      ease: [{
        ease: ["linear", "initial", y2, gn, un]
      }],
      delay: [{
        delay: [Qt, gn, un]
      }],
      animate: [{
        animate: ["none", v2, gn, un]
      }],
      backface: [{
        backface: ["hidden", "visible"]
      }],
      perspective: [{
        perspective: [m2, gn, un]
      }],
      "perspective-origin": [{
        "perspective-origin": b2()
      }],
      rotate: [{
        rotate: L2()
      }],
      "rotate-x": [{
        "rotate-x": L2()
      }],
      "rotate-y": [{
        "rotate-y": L2()
      }],
      "rotate-z": [{
        "rotate-z": L2()
      }],
      scale: [{
        scale: I2()
      }],
      "scale-x": [{
        "scale-x": I2()
      }],
      "scale-y": [{
        "scale-y": I2()
      }],
      "scale-z": [{
        "scale-z": I2()
      }],
      "scale-3d": ["scale-3d"],
      skew: [{
        skew: $2()
      }],
      "skew-x": [{
        "skew-x": $2()
      }],
      "skew-y": [{
        "skew-y": $2()
      }],
      transform: [{
        transform: [gn, un, "", "none", "gpu", "cpu"]
      }],
      "transform-origin": [{
        origin: b2()
      }],
      "transform-style": [{
        transform: ["3d", "flat"]
      }],
      translate: [{
        translate: F2()
      }],
      "translate-x": [{
        "translate-x": F2()
      }],
      "translate-y": [{
        "translate-y": F2()
      }],
      "translate-z": [{
        "translate-z": F2()
      }],
      "translate-none": ["translate-none"],
      accent: [{
        accent: A2()
      }],
      appearance: [{
        appearance: ["none", "auto"]
      }],
      "caret-color": [{
        caret: A2()
      }],
      "color-scheme": [{
        scheme: ["normal", "dark", "light", "light-dark", "only-dark", "only-light"]
      }],
      cursor: [{
        cursor: [
          "auto",
          "default",
          "pointer",
          "wait",
          "text",
          "move",
          "help",
          "not-allowed",
          "none",
          "context-menu",
          "progress",
          "cell",
          "crosshair",
          "vertical-text",
          "alias",
          "copy",
          "no-drop",
          "grab",
          "grabbing",
          "all-scroll",
          "col-resize",
          "row-resize",
          "n-resize",
          "e-resize",
          "s-resize",
          "w-resize",
          "ne-resize",
          "nw-resize",
          "se-resize",
          "sw-resize",
          "ew-resize",
          "ns-resize",
          "nesw-resize",
          "nwse-resize",
          "zoom-in",
          "zoom-out",
          gn,
          un
        ]
      }],
      "field-sizing": [{
        "field-sizing": ["fixed", "content"]
      }],
      "pointer-events": [{
        "pointer-events": ["auto", "none"]
      }],
      resize: [{
        resize: ["none", "", "y", "x"]
      }],
      "scroll-behavior": [{
        scroll: ["auto", "smooth"]
      }],
      "scroll-m": [{
        "scroll-m": _2()
      }],
      "scroll-mx": [{
        "scroll-mx": _2()
      }],
      "scroll-my": [{
        "scroll-my": _2()
      }],
      "scroll-ms": [{
        "scroll-ms": _2()
      }],
      "scroll-me": [{
        "scroll-me": _2()
      }],
      "scroll-mt": [{
        "scroll-mt": _2()
      }],
      "scroll-mr": [{
        "scroll-mr": _2()
      }],
      "scroll-mb": [{
        "scroll-mb": _2()
      }],
      "scroll-ml": [{
        "scroll-ml": _2()
      }],
      "scroll-p": [{
        "scroll-p": _2()
      }],
      "scroll-px": [{
        "scroll-px": _2()
      }],
      "scroll-py": [{
        "scroll-py": _2()
      }],
      "scroll-ps": [{
        "scroll-ps": _2()
      }],
      "scroll-pe": [{
        "scroll-pe": _2()
      }],
      "scroll-pt": [{
        "scroll-pt": _2()
      }],
      "scroll-pr": [{
        "scroll-pr": _2()
      }],
      "scroll-pb": [{
        "scroll-pb": _2()
      }],
      "scroll-pl": [{
        "scroll-pl": _2()
      }],
      "snap-align": [{
        snap: ["start", "end", "center", "align-none"]
      }],
      "snap-stop": [{
        snap: ["normal", "always"]
      }],
      "snap-type": [{
        snap: ["none", "x", "y", "both"]
      }],
      "snap-strictness": [{
        snap: ["mandatory", "proximity"]
      }],
      touch: [{
        touch: ["auto", "none", "manipulation"]
      }],
      "touch-x": [{
        "touch-pan": ["x", "left", "right"]
      }],
      "touch-y": [{
        "touch-pan": ["y", "up", "down"]
      }],
      "touch-pz": ["touch-pinch-zoom"],
      select: [{
        select: ["none", "text", "all", "auto"]
      }],
      "will-change": [{
        "will-change": ["auto", "scroll", "contents", "transform", gn, un]
      }],
      fill: [{
        fill: ["none", ...A2()]
      }],
      "stroke-w": [{
        stroke: [Qt, yn, dn, fn]
      }],
      stroke: [{
        stroke: ["none", ...A2()]
      }],
      "forced-color-adjust": [{
        "forced-color-adjust": ["auto", "none"]
      }]
    },
    conflictingClassGroups: {
      overflow: ["overflow-x", "overflow-y"],
      overscroll: ["overscroll-x", "overscroll-y"],
      inset: ["inset-x", "inset-y", "start", "end", "top", "right", "bottom", "left"],
      "inset-x": ["right", "left"],
      "inset-y": ["top", "bottom"],
      flex: ["basis", "grow", "shrink"],
      gap: ["gap-x", "gap-y"],
      p: ["px", "py", "ps", "pe", "pt", "pr", "pb", "pl"],
      px: ["pr", "pl"],
      py: ["pt", "pb"],
      m: ["mx", "my", "ms", "me", "mt", "mr", "mb", "ml"],
      mx: ["mr", "ml"],
      my: ["mt", "mb"],
      size: ["w", "h"],
      "font-size": ["leading"],
      "fvn-normal": [
        "fvn-ordinal",
        "fvn-slashed-zero",
        "fvn-figure",
        "fvn-spacing",
        "fvn-fraction"
      ],
      "fvn-ordinal": ["fvn-normal"],
      "fvn-slashed-zero": ["fvn-normal"],
      "fvn-figure": ["fvn-normal"],
      "fvn-spacing": ["fvn-normal"],
      "fvn-fraction": ["fvn-normal"],
      "line-clamp": ["display", "overflow"],
      rounded: [
        "rounded-s",
        "rounded-e",
        "rounded-t",
        "rounded-r",
        "rounded-b",
        "rounded-l",
        "rounded-ss",
        "rounded-se",
        "rounded-ee",
        "rounded-es",
        "rounded-tl",
        "rounded-tr",
        "rounded-br",
        "rounded-bl"
      ],
      "rounded-s": ["rounded-ss", "rounded-es"],
      "rounded-e": ["rounded-se", "rounded-ee"],
      "rounded-t": ["rounded-tl", "rounded-tr"],
      "rounded-r": ["rounded-tr", "rounded-br"],
      "rounded-b": ["rounded-br", "rounded-bl"],
      "rounded-l": ["rounded-tl", "rounded-bl"],
      "border-spacing": ["border-spacing-x", "border-spacing-y"],
      "border-w": [
        "border-w-x",
        "border-w-y",
        "border-w-s",
        "border-w-e",
        "border-w-t",
        "border-w-r",
        "border-w-b",
        "border-w-l"
      ],
      "border-w-x": ["border-w-r", "border-w-l"],
      "border-w-y": ["border-w-t", "border-w-b"],
      "border-color": [
        "border-color-x",
        "border-color-y",
        "border-color-s",
        "border-color-e",
        "border-color-t",
        "border-color-r",
        "border-color-b",
        "border-color-l"
      ],
      "border-color-x": ["border-color-r", "border-color-l"],
      "border-color-y": ["border-color-t", "border-color-b"],
      translate: ["translate-x", "translate-y", "translate-none"],
      "translate-none": ["translate", "translate-x", "translate-y", "translate-z"],
      "scroll-m": [
        "scroll-mx",
        "scroll-my",
        "scroll-ms",
        "scroll-me",
        "scroll-mt",
        "scroll-mr",
        "scroll-mb",
        "scroll-ml"
      ],
      "scroll-mx": ["scroll-mr", "scroll-ml"],
      "scroll-my": ["scroll-mt", "scroll-mb"],
      "scroll-p": [
        "scroll-px",
        "scroll-py",
        "scroll-ps",
        "scroll-pe",
        "scroll-pt",
        "scroll-pr",
        "scroll-pb",
        "scroll-pl"
      ],
      "scroll-px": ["scroll-pr", "scroll-pl"],
      "scroll-py": ["scroll-pt", "scroll-pb"],
      touch: ["touch-x", "touch-y", "touch-pz"],
      "touch-x": ["touch"],
      "touch-y": ["touch"],
      "touch-pz": ["touch"]
    },
    conflictingClassGroupModifiers: {
      "font-size": ["leading"]
    },
    orderSensitiveModifiers: [
      "*",
      "**",
      "after",
      "backdrop",
      "before",
      "details-content",
      "file",
      "first-letter",
      "first-line",
      "marker",
      "placeholder",
      "selection"
    ]
  };
}, Dn = (e2, t2, n2) => {
  n2 !== void 0 && (e2[t2] = n2);
}, Nn = (e2, t2) => {
  if (t2)
    for (const n2 in t2) Dn(e2, n2, t2[n2]);
}, Ln = (e2, t2) => {
  if (t2)
    for (const n2 in t2) In(e2, t2, n2);
}, In = (e2, t2, n2) => {
  const r2 = t2[n2];
  r2 !== void 0 && (e2[n2] = e2[n2] ? e2[n2].concat(r2) : r2);
}, $n = {
  $schema: "GENERATED by `yarn gen:tokens` from tokens/theme.ts (key names of theme-extend.json sections, for src/utils/cn.ts)",
  TYPE_SCALE: ["caption", "footnote", "code", "body", "prose", "heading", "title"],
  TYPE_WEIGHT_NAMES: ["regular", "medium", "semibold", "bold"],
  WEIGHT_ROLE_MARKERS: ["control", "header"],
  themeKeys: {
    borderRadius: ["composer", "card", "chip"],
    boxShadow: [
      "sm",
      "md",
      "lg",
      "popover",
      "drop-ring",
      "drop-ring-danger",
      "drop-glow",
      "drop-glow-danger",
      "focus",
      "focus-danger",
      "field",
      "field-pressed",
      "field-drop",
      "field-ring",
      "field-hover",
      "field-invalid",
      "panel",
      "panel-sm",
      "panel-md",
      "panel-lg",
      "card-ring",
      "composer",
      "composer-hover",
      "composer-focus",
      "ring-accent",
      "ring-pro",
      "ring-warning",
      "ring-danger",
      "ring-success"
    ],
    cursor: ["interactive"],
    fontFamily: ["mono", "mono-ui", "sans", "sans-display", "voice"],
    fontWeight: ["medium", "semibold", "bold", "normal"],
    gap: ["xs", "sm", "md", "lg", "xl"],
    height: ["control", "control-nested", "icon"],
    margin: ["pad-xs", "pad-sm", "pad-md", "pad-lg", "pad-xl", "xs", "sm", "md", "lg", "xl"],
    minHeight: ["control"],
    opacity: ["disabled", "icon-secondary"],
    padding: ["xs", "sm", "md", "lg", "xl"],
    size: ["control", "control-nested", "icon"],
    transitionDuration: ["fast", "snap", "base", "sheet", "slow"],
    transitionTimingFunction: ["out", "snap", "overshoot"],
    width: ["control", "control-nested", "icon"],
    zIndex: ["modal", "coachmark", "popover", "tooltip", "toast"]
  }
}, {
  themeKeys: Fn,
  TYPE_SCALE: Vn,
  TYPE_WEIGHT_NAMES: zn,
  WEIGHT_ROLE_MARKERS: Bn
} = $n, Un = (e2) => Fn[e2], Hn = Un("padding"), Wn = Un("margin"), Kn = Un("gap"), Xn = (e2, t2) => Object.fromEntries(["", "x", "y", "s", "e", "t", "r", "b", "l"].map((n2) => [
  `${e2}${n2}`,
  [{
    [`${e2}${n2}`]: t2
  }]
])), Gn = Vn, qn = Vn.flatMap((e2) => zn.map((t2) => `${e2}-${t2}`)), Zn = ((e2, ...t2) => typeof e2 == "function" ? Vt(Mn, e2, ...t2) : Vt(() => ((e3, {
  cacheSize: t3,
  prefix: n2,
  experimentalParseClassName: r2,
  extend: o2 = {},
  override: i2 = {}
}) => (Dn(e3, "cacheSize", t3), Dn(e3, "prefix", n2), Dn(e3, "experimentalParseClassName", r2), Nn(e3.theme, i2.theme), Nn(e3.classGroups, i2.classGroups), Nn(e3.conflictingClassGroups, i2.conflictingClassGroups), Nn(e3.conflictingClassGroupModifiers, i2.conflictingClassGroupModifiers), Dn(e3, "orderSensitiveModifiers", i2.orderSensitiveModifiers), Ln(e3.theme, o2.theme), Ln(e3.classGroups, o2.classGroups), Ln(e3.conflictingClassGroups, o2.conflictingClassGroups), Ln(
  e3.conflictingClassGroupModifiers,
  o2.conflictingClassGroupModifiers
), In(e3, o2, "orderSensitiveModifiers"), e3))(Mn(), e2), ...t2))({
  extend: {
    conflictingClassGroups: {
      "font-size-weight": ["font-size", "font-weight", "font-weight-role", "leading"],
      "font-size": ["font-size-weight"],
      "font-weight": ["font-weight-role"]
    },
    theme: {
      radius: Un("borderRadius")
    },
    classGroups: {
      "font-size": [{
        text: Gn
      }],
      "font-size-weight": [{
        text: qn
      }],
      "font-family": [{
        font: [...Un("fontFamily"), "inherit"]
      }],
      "font-weight": [{
        font: Un("fontWeight")
      }],
      "font-weight-role": [{
        font: Bn
      }],
      grade: [{
        grad: ["semibold", "bold", jn.isInteger, jn.isArbitraryValue]
      }],
      h: [{
        h: Un("height")
      }],
      w: [{
        w: [...Un("width"), "stretch"]
      }],
      size: [{
        size: Un("size")
      }],
      "min-h": [{
        "min-h": Un("minHeight")
      }],
      "max-h": [{
        "max-h": ["none"]
      }],
      shadow: [{
        shadow: Un("boxShadow")
      }],
      duration: [{
        duration: Un("transitionDuration")
      }],
      ease: [{
        ease: Un("transitionTimingFunction")
      }],
      cursor: [{
        cursor: Un("cursor")
      }],
      z: [{
        z: Un("zIndex")
      }],
      opacity: [{
        opacity: Un("opacity")
      }],
      ...Xn("p", Hn),
      ...Xn("m", [...Wn, "outset"]),
      gap: [{
        gap: Kn
      }],
      "gap-x": [{
        "gap-x": Kn
      }],
      "gap-y": [{
        "gap-y": Kn
      }]
    }
  }
});
function Yn(...e2) {
  return Zn(g(e2));
}
function Qn(e2) {
  return e2?.ownerDocument.defaultView ?? globalThis.window;
}
function Jn(e2) {
  return e2 !== void 0 && (!e2.isConnected || e2.ownerDocument.defaultView === null);
}
function er(e2) {
  if (!Jn(e2)) return Qn(e2);
}
function tr(e2, t2, n2 = "_blank", r2 = "noopener") {
  try {
    if (Jn(e2)) return !1;
    const o2 = Qn(e2);
    return !!o2 && (o2.open(t2, n2, r2), !0);
  } catch {
    return !1;
  }
}
function nr(e2) {
  return e2 && e2 !== "base" ? {
    "data-size": e2
  } : {};
}
var rr = (0, Re.createContext)("comfortable"), or = rr, ir = (0, Re.createContext)(void 0), ar = {
  setElement: () => {
  },
  subscribe: () => () => {
  },
  getSnapshot: () => {
  },
  getServerSnapshot: () => {
  },
  getAttrSnapshot: () => {
  },
  getServerAttrSnapshot: () => {
  },
  getSettingSnapshot: () => {
  },
  getServerSettingSnapshot: () => {
  }
}, sr = (0, Re.createContext)(void 0), cr = (0, Re.createContext)(void 0), lr = (0, Re.createContext)(void 0), ur = (0, Re.createContext)(void 0);
(0, Re.createContext)(void 0);
var dr = (0, Re.createContext)(void 0);
function fr() {
  return (0, Re.useContext)(dr) ?? !1;
}
(0, Re.createContext)(void 0);
var hr = (0, Re.createContext)(void 0), pr = ((0, Re.createContext)(void 0), (0, Re.createContext)(void 0)), mr = (0, Re.createContext)(void 0), gr = (0, Re.createContext)(!1);
function yr() {
  return (0, Re.useContext)(rr);
}
function vr() {
  const e2 = (0, Re.useContext)(ir) ?? ar;
  return (0, Re.useSyncExternalStore)(e2.subscribe, e2.getSnapshot, e2.getServerSnapshot);
}
function br(e2) {
  if (e2 === null) return {
    "--cds-font-mono-override": "initial"
  };
  const t2 = e2?.trim();
  return t2 ? {
    "--cds-font-mono-override": `"${t2.replaceAll(/[\u0000-\u001f\u007f]/g, "").replaceAll("\\", "\\\\").replaceAll('"', '\\"')}",`
  } : {};
}
function _r(e2) {
  return e2 ? {
    "--cds-page-bg": Cr(e2) ? `var(--cds-${e2})` : (t2 = e2, t2.replaceAll(
      /[\u0000-\u001f\u007f;{}*]/g,
      ""
    )),
    ...wr(e2) ? xr : {}
  } : {};
  var t2;
}
function wr(e2) {
  return Cr(e2) && e2.startsWith("fill-");
}
var xr = Object.fromEntries([
  "red",
  "orange",
  "yellow",
  "green",
  "aqua",
  "blue",
  "violet",
  "magenta"
].map((e2) => [`--cds-bg-tint-${e2}`, `var(--cds-bg-tint-${e2}-opaque)`])), Er = /* @__PURE__ */ new Set(["surface-0", "surface-1", "surface-2", "surface-3", "fill-accent"]);
function Cr(e2) {
  return Er.has(e2);
}
function Sr() {
  return (0, Re.useContext)(pr);
}
function Rr() {
  const e2 = (0, Re.useContext)(pr), t2 = (0, Re.useContext)(mr), n2 = (0, Re.useContext)(gr);
  return e2 ?? (n2 ? void 0 : t2);
}
function kr() {
  return Qn((0, Re.useContext)(pr));
}
var Ar = {
  'code[class*="language-"]': {
    color: "hsl(220, 15%, 93%)",
    background: "transparent",
    fontFamily: "var(--font-mono)"
  },
  'pre[class*="language-"]': {
    color: "hsl(220, 15%, 93%)",
    background: "transparent",
    fontFamily: "var(--font-mono)"
  },
  comment: {
    color: "hsl(220, 10%, 55%)"
  },
  prolog: {
    color: "hsl(220, 10%, 55%)"
  },
  doctype: {
    color: "hsl(220, 10%, 55%)"
  },
  cdata: {
    color: "hsl(220, 10%, 55%)"
  },
  punctuation: {
    color: "hsl(220, 15%, 85%)"
  },
  keyword: {
    color: "hsl(280, 85%, 72%)"
  },
  "keyword-control": {
    color: "hsl(280, 85%, 72%)"
  },
  "keyword-operator": {
    color: "hsl(280, 85%, 72%)"
  },
  string: {
    color: "hsl(95, 75%, 65%)"
  },
  char: {
    color: "hsl(95, 75%, 65%)"
  },
  "template-string": {
    color: "hsl(95, 75%, 65%)"
  },
  regex: {
    color: "hsl(95, 70%, 63%)"
  },
  "attr-value": {
    color: "hsl(95, 75%, 65%)"
  },
  number: {
    color: "hsl(180, 80%, 65%)"
  },
  boolean: {
    color: "hsl(180, 80%, 65%)"
  },
  constant: {
    color: "hsl(180, 80%, 65%)"
  },
  symbol: {
    color: "hsl(180, 80%, 65%)"
  },
  property: {
    color: "hsl(355, 85%, 72%)"
  },
  tag: {
    color: "hsl(355, 85%, 72%)"
  },
  "attr-name": {
    color: "hsl(355, 80%, 70%)"
  },
  selector: {
    color: "hsl(355, 85%, 72%)"
  },
  function: {
    color: "hsl(210, 100%, 72%)"
  },
  "function-name": {
    color: "hsl(210, 100%, 72%)"
  },
  method: {
    color: "hsl(210, 100%, 72%)"
  },
  "function-method": {
    color: "hsl(210, 100%, 72%)"
  },
  variable: {
    color: "hsl(30, 95%, 68%)"
  },
  parameter: {
    color: "hsl(30, 90%, 67%)"
  },
  "class-name": {
    color: "hsl(30, 95%, 68%)"
  },
  type: {
    color: "hsl(30, 95%, 68%)"
  },
  "type-builtin": {
    color: "hsl(30, 95%, 68%)"
  },
  builtin: {
    color: "hsl(30, 95%, 68%)"
  },
  operator: {
    color: "hsl(220, 15%, 93%)"
  },
  important: {
    color: "hsl(355, 85%, 72%)",
    fontWeight: "bold"
  },
  deleted: {
    color: "hsl(355, 85%, 72%)"
  },
  inserted: {
    color: "hsl(95, 75%, 65%)"
  },
  entity: {
    color: "hsl(180, 80%, 65%)"
  },
  url: {
    color: "hsl(180, 80%, 65%)"
  },
  namespace: {
    color: "hsl(220, 15%, 85%)"
  },
  atrule: {
    color: "hsl(280, 85%, 72%)"
  },
  "maybe-class-name": {
    color: "hsl(30, 95%, 68%)"
  }
}, Pr = {
  'code[class*="language-"]': {
    color: "hsl(220, 20%, 10%)",
    background: "transparent",
    fontFamily: "var(--font-mono)"
  },
  'pre[class*="language-"]': {
    color: "hsl(220, 20%, 10%)",
    background: "transparent",
    fontFamily: "var(--font-mono)"
  },
  comment: {
    color: "hsl(220, 10%, 48%)"
  },
  prolog: {
    color: "hsl(220, 10%, 48%)"
  },
  doctype: {
    color: "hsl(220, 10%, 48%)"
  },
  cdata: {
    color: "hsl(220, 10%, 48%)"
  },
  punctuation: {
    color: "hsl(220, 15%, 20%)"
  },
  keyword: {
    color: "hsl(280, 100%, 38%)"
  },
  "keyword-control": {
    color: "hsl(280, 100%, 38%)"
  },
  "keyword-operator": {
    color: "hsl(280, 100%, 38%)"
  },
  string: {
    color: "hsl(120, 100%, 25%)"
  },
  char: {
    color: "hsl(120, 100%, 25%)"
  },
  "template-string": {
    color: "hsl(120, 100%, 25%)"
  },
  regex: {
    color: "hsl(120, 90%, 27%)"
  },
  "attr-value": {
    color: "hsl(120, 100%, 25%)"
  },
  number: {
    color: "hsl(180, 100%, 25%)"
  },
  boolean: {
    color: "hsl(180, 100%, 25%)"
  },
  constant: {
    color: "hsl(180, 100%, 25%)"
  },
  symbol: {
    color: "hsl(180, 100%, 25%)"
  },
  property: {
    color: "hsl(355, 90%, 38%)"
  },
  tag: {
    color: "hsl(355, 90%, 38%)"
  },
  "attr-name": {
    color: "hsl(355, 85%, 40%)"
  },
  selector: {
    color: "hsl(355, 90%, 38%)"
  },
  function: {
    color: "hsl(215, 100%, 38%)"
  },
  "function-name": {
    color: "hsl(215, 100%, 38%)"
  },
  method: {
    color: "hsl(215, 100%, 38%)"
  },
  "function-method": {
    color: "hsl(215, 100%, 38%)"
  },
  variable: {
    color: "hsl(25, 100%, 35%)"
  },
  parameter: {
    color: "hsl(25, 95%, 37%)"
  },
  "class-name": {
    color: "hsl(25, 100%, 35%)"
  },
  type: {
    color: "hsl(25, 100%, 35%)"
  },
  "type-builtin": {
    color: "hsl(25, 100%, 35%)"
  },
  builtin: {
    color: "hsl(25, 100%, 35%)"
  },
  operator: {
    color: "hsl(220, 20%, 10%)"
  },
  important: {
    color: "hsl(355, 90%, 38%)",
    fontWeight: "bold"
  },
  deleted: {
    color: "hsl(355, 90%, 38%)"
  },
  inserted: {
    color: "hsl(120, 100%, 25%)"
  },
  entity: {
    color: "hsl(180, 100%, 25%)"
  },
  url: {
    color: "hsl(180, 100%, 25%)"
  },
  namespace: {
    color: "hsl(220, 15%, 20%)"
  },
  atrule: {
    color: "hsl(280, 100%, 38%)"
  },
  "maybe-class-name": {
    color: "hsl(25, 100%, 35%)"
  }
}, Or = (0, Re.createContext)("light");
function Tr() {
  const e2 = vr(), t2 = (0, Re.useContext)(Or), n2 = e2 ?? t2;
  return {
    codeStyle: (0, Re.useMemo)(() => n2 === "dark" ? Ar : Pr, [n2]),
    mode: n2
  };
}
var jr, Mr = "https://claude.com/form/anthropic-content-reporting", Dr = (function(e2) {
  return e2.LAST_ACTIVE_ORG = "lastActiveOrg", e2.TRUST_PORTAL_LAST_ACTIVE_ORG = "trustPortalLastActiveOrg", e2.ADMIN_LAST_ACTIVE_ORG = "adminLastActiveOrg", e2.ADMIN_LAST_ACTIVE_PARENT_ORG = "adminLastActiveParentOrg", e2.AUTH_LAST_ACTIVE_ORG = "authLastActiveOrg", e2.SESSION_KEY_LC = "sessionKeyLC", e2.SESSION_KEY_V3_LC = "sessionKeyV3LC", e2.COLOR_MODE = "CH-prefers-color-scheme", e2.CONSENT_PREFERENCES = "anthropic-consent-preferences", e2.SIDEBAR_PINNED = "user-sidebar-pinned", e2.RECENTS_COLLAPSED = "user-recents-collapsed", e2.STARRED_COLLAPSED = "user-starred-collapsed", e2.PRODUCTS_COLLAPSED = "user-products-collapsed", e2.LOCAL_PROJECTS_COLLAPSED = "user-local-projects-collapsed", e2.LOCAL_RECENTS_COLLAPSED = "user-local-recents-collapsed", e2.COWORK_SCHEDULED_COLLAPSED = "user-cowork-scheduled-collapsed", e2.COWORK_STARRED_COLLAPSED = "user-cowork-starred-collapsed", e2.COWORK_SPACE_STARRED_COLLAPSED = "user-cowork-space-starred-collapsed", e2.CCD_SCHEDULED_COLLAPSED = "user-ccd-scheduled-collapsed", e2.SIDEBAR_VISIBLE_ON_LOAD = "user-sidebar-visible-on-load", e2.ARTIFACT_APP_VIEWER = "artifact-app-viewer", e2.ARTIFACT_APP_COMPOSE = "artifact-app-compose", e2.MESSAGES_FRAMED = "messages-framed", e2.STATIC_COMPOSER_ON_LOAD = "static-composer-on-load", e2.CONSOLE_SIDEBAR_EXPANDED = "console-sidebar-expanded", e2.CONSOLE_WORKSPACE = "console-workspace", e2.CONSOLE_NAV = "console-nav", e2.SKIP_HARMONY_INFO_MODAL = "skip-harmony-info-modal", e2.RETURN_TO = "return-to", e2.ELEVATED_AUTH_KIND = "elevated-auth-kind", e2.ELEVATED_AUTH_STEPUP_INTENT = "elevated-auth-stepup-intent", e2.ELEVATED_AUTH_RELOGIN_COMPLETED = "elevated-auth-relogin-completed", e2.JOIN_TOKEN = "join-token", e2.AWS_SIGNUP_TOKEN = "aws_signup_token", e2.AWS_REFRESH_TOKEN = "aws_refresh", e2.AWS_REGION = "aws_region", e2.SESSION_KEY = "sessionKey", e2.PENDING_LOGIN = "pendingLogin", e2.SSO_STATE = "ssoState", e2.LOCALE = "locale", e2.SEGMENT_ANONYMOUS_ID = "ajs_anonymous_id", e2.ANALYTICS_SESSION_ID = "analytics_session_id", e2.SEGMENT_CROSS_DOMAIN_ANONYMOUS_ID = "_cross_domain_anonymous_id", e2.DEVICE_ID_KEY = "anthropic-device-id", e2.ACTIVITY_SESSION_ID = "activitySessionId", e2.PROMOTION = "promo", e2.FBCLID = "_fbc", e2.FBP = "_fbp", e2.GOOGLE_GCL_AW = "_gcl_aw", e2.TTCLID = "_ttclid", e2.RDT_CID = "_rdt_cid", e2.LTI_SESSION = "lti_session", e2.LTI_CANVAS_DOMAIN = "lti_canvas_domain", e2.HOST_LTI_SESSION = "__Host-lti_session", e2.HOST_LTI_CANVAS_DOMAIN = "__Host-lti_canvas_domain", e2.COUNTRY_OVERRIDE = "country-override", e2.DOCS_SDK_LANGUAGE = "docs-sdk-lang", e2.DOCS_CODE_BLOCK_LANGUAGE = "docs-code-block-lang", e2.DOCS_API_REFERENCE_SHOW_BETA = "docs-show-beta", e2.DOCS_API_REFERENCE_GATES = "docs-api-reference-gates", e2.STARLING_PROMPT_BRANCH = "starling-prompt-branch", e2;
})({}), Nr = typeof window < "u" ? window.cookieStore : void 0;
jr = Nr, typeof jr?.addEventListener == "function" && jr.removeEventListener;
var Lr = /* @__PURE__ */ new Set();
function Ir() {
  for (const e2 of Lr) e2();
}
function $r(e2) {
  if (e2.endsWith(".anthropic.com")) return ".anthropic.com";
  if (e2 === "claude.ai" || e2.endsWith(".claude.ai")) return ".claude.ai";
  if (e2 === "claude.com" || e2.endsWith(".claude.com")) return ".claude.com";
  if (e2.endsWith(".fedstart.com")) return "." + e2;
  if ({}.NEXT_PUBLIC_APP_ENV !== "production") {
    if (e2 === "claude-ai.staging.ant.dev" || e2 === "preview.claude-ai.staging.ant.dev")
      return ".claude-ai.staging.ant.dev";
    if (e2 === "beacon.claude-ai.staging.ant.dev") return ".beacon.claude-ai.staging.ant.dev";
    if (e2.endsWith(".pr-preview.ant.dev")) return ".pr-preview.ant.dev";
    if (e2 === "console.staging.ant.dev") return ".console.staging.ant.dev";
    if (e2 === "platform.staging.ant.dev") return ".platform.staging.ant.dev";
  }
}
var Fr = (0, Re.createContext)(null), Vr = "Thu, 01 Jan 1970 00:00:01 GMT";
function zr(e2) {
  const t2 = $r(e2);
  if (!t2) return [];
  const n2 = t2.slice(1).split("."), r2 = [];
  for (let o2 = 1; o2 < n2.length - 1; o2++) r2.push("." + n2.slice(o2).join("."));
  return r2;
}
function Br(e2) {
  const t2 = [];
  let n2 = "";
  const r2 = e2.split("/");
  for (let o2 = 1; o2 < r2.length; o2++) {
    const e3 = r2[o2];
    if (!e3 || e3.includes(";")) break;
    n2 += "/" + e3, t2.push(n2, n2 + "/");
  }
  return t2;
}
var Ur = {
  [Dr.SIDEBAR_PINNED]: ["/new", "/new/"],
  [Dr.SIDEBAR_VISIBLE_ON_LOAD]: ["/new", "/new/"]
};
function Hr(e2) {
  return Object.hasOwn(Ur, e2) ? Ur[e2] ?? [] : [];
}
function Wr(e2, t2, n2, r2 = "lax") {
  for (const o2 of t2) {
    const t3 = [
      `${e2}=[removed]`,
      `expires=${Vr}`,
      `samesite=${r2}`,
      "secure",
      `path=${o2}`
    ];
    for (const e3 of n2) document.cookie = [...t3, `domain=${e3}`].join("; ");
    document.cookie = t3.join("; ");
  }
}
function Kr(e2) {
  const t2 = /* @__PURE__ */ new Set(), n2 = $r(e2);
  if (n2) {
    t2.add(n2);
    for (const n3 of zr(e2)) t2.add(n3);
  }
  const r2 = e2.split(".");
  for (let o2 = 0; o2 <= r2.length - 2; o2++) t2.add(r2.slice(o2).join("."));
  return t2;
}
function Xr(e2, t2, n2) {
  return [
    `${e2}=${encodeURIComponent(t2)}`,
    `max-age=${Math.max(n2, 0)}`,
    "samesite=none",
    "secure",
    "partitioned",
    "path=/"
  ].join("; ");
}
function Gr(e2, t2 = {}) {
  const n2 = window.location.hostname ?? "", r2 = /* @__PURE__ */ new Set(["/", ...Br(window.location.pathname ?? ""), ...Hr(e2)]), o2 = t2.partitioned ? "none" : "lax";
  Wr(e2, r2, Kr(n2), o2), t2.partitioned && (document.cookie = Xr(e2, "", 0));
}
var qr = null;
function Zr() {
  const e2 = document.cookie;
  return qr !== null && qr.raw === e2 || (qr = {
    raw: e2,
    cookies: e2.split(";"),
    lookups: /* @__PURE__ */ new Map()
  }), qr;
}
function Yr(e2, t2) {
  if (e2.lookups.has(t2)) return e2.lookups.get(t2);
  const n2 = Qr(e2.cookies, t2);
  return e2.lookups.set(t2, n2), n2;
}
function Qr(e2, t2, n2 = !0) {
  for (let r2 = 0; r2 < e2.length; r2++) {
    const [o2, i2] = e2[r2].trim().split("=");
    if (t2 === o2) try {
      return decodeURIComponent(i2);
    } catch {
      return void (n2 && Gr(t2));
    }
  }
}
var Jr = /* @__PURE__ */ new Map(), eo = /* @__PURE__ */ new Set();
function to(e2) {
  return Qr(Zr().cookies, e2, !1);
}
function no() {
  let e2 = !1;
  for (const [t2, n2] of Jr) {
    const r2 = to(t2);
    r2 !== n2 && (Jr.set(t2, r2), e2 = !0);
  }
  e2 && eo.forEach((e3) => e3());
}
var ro = /* @__PURE__ */ new Map(), oo = /* @__PURE__ */ new Map(), io = {
  get: (e2) => Yr(Zr(), e2),
  getMany: (e2) => {
    const t2 = Zr();
    return Object.fromEntries(e2.map((e3) => [e3, Yr(t2, e3)]));
  },
  lastSeen: {
    get: (e2) => ro.get(e2),
    note: (e2, t2) => {
      oo.get(e2) !== t2 ? ro.set(e2, t2) : ro.delete(e2);
    },
    forget: (e2) => {
      ro.delete(e2), Ir();
    }
  },
  set: (e2, t2, n2 = {}) => {
    ro.get(e2) !== t2 && ro.delete(e2), oo.get(e2) === t2 && oo.delete(e2);
    const r2 = n2.maxAgeSeconds ?? 31536e3;
    if (n2.partitioned && r2 > 0) return document.cookie = Xr(e2, t2, r2), Ir(), void no();
    if (r2 <= 0) return void io.delete(e2, n2);
    const o2 = Hr(e2);
    o2.length > 0 && Wr(e2, o2, Kr(window.location.hostname ?? ""));
    const i2 = [
      `${e2}=${encodeURIComponent(t2)}`,
      `max-age=${r2}`,
      "samesite=lax",
      "secure",
      "path=/"
    ], a2 = $r(window.location.hostname);
    if (a2) {
      const t3 = `expires=${Vr}; samesite=lax; secure; path=/`;
      document.cookie = `${e2}=[removed]; ${t3}`;
      for (const n3 of zr(window.location.hostname)) document.cookie = `${e2}=[removed]; ${t3}; domain=${n3}`;
      i2.push(`domain=${a2}`);
    }
    document.cookie = i2.join("; "), document.cookie.split(";").filter((t3) => t3.trim().split("=")[0] === e2).length > 1 && io.get(e2) !== t2 && (Gr(e2), document.cookie = i2.join("; ")), Ir(), no();
  },
  delete: (e2, t2) => {
    ro.delete(e2), Gr(e2, t2);
    const n2 = to(e2);
    n2 === void 0 ? oo.delete(e2) : oo.set(e2, n2), Ir(), no();
  }
};
function ao(e2, t2) {
  if (typeof e2 == "function") return e2(t2);
  typeof e2 == "object" && e2 !== null && "current" in e2 && (e2.current = t2);
}
function so(...e2) {
  const t2 = /* @__PURE__ */ new Map();
  return (n2) => {
    if (e2.forEach((e3) => {
      const r2 = ao(e3, n2);
      r2 && t2.set(e3, r2);
    }), t2.size > 0) return () => {
      e2.forEach((e3) => {
        const n3 = t2.get(e3);
        n3 ? n3() : ao(e3, null);
      }), t2.clear();
    };
  };
}
function co(...e2) {
  return (0, Re.useCallback)(so(...e2), e2);
}
function lo(e2, t2) {
  if (e2 === t2 || e2 != e2 && t2 != t2) return !0;
  if (typeof e2 != "object" || typeof t2 != "object" || e2 === null || t2 === null) return !1;
  const n2 = Object.getPrototypeOf(e2), r2 = Object.getPrototypeOf(t2);
  if (n2 !== r2 && n2 !== null && r2 !== null) return !1;
  if (Array.isArray(e2)) {
    if (!Array.isArray(t2) || e2.length !== t2.length) return !1;
    for (let n3 = 0; n3 < e2.length; n3++)
      if (!lo(e2[n3], t2[n3])) return !1;
    return !0;
  }
  if (Array.isArray(t2)) return !1;
  if (e2 instanceof Date || t2 instanceof Date) {
    if (!(e2 instanceof Date && t2 instanceof Date)) return !1;
    const n3 = e2.getTime(), r3 = t2.getTime();
    return n3 === r3 || n3 != n3 && r3 != r3;
  }
  if (e2 instanceof RegExp || t2 instanceof RegExp) return e2 instanceof RegExp && t2 instanceof RegExp && e2.source === t2.source && e2.flags === t2.flags;
  if (e2 instanceof Map || t2 instanceof Map) return e2 instanceof Map && t2 instanceof Map && (function(e3, t3) {
    if (e3.size !== t3.size) return !1;
    for (const [n3, r3] of e3)
      if (!t3.has(n3) || !lo(r3, t3.get(n3))) return !1;
    return !0;
  })(e2, t2);
  if (e2 instanceof Set || t2 instanceof Set) return e2 instanceof Set && t2 instanceof Set && (function(e3, t3) {
    if (e3.size !== t3.size) return !1;
    for (const n3 of e3)
      if (!t3.has(n3)) return !1;
    return !0;
  })(e2, t2);
  const o2 = Object.keys(e2);
  if (o2.length !== Object.keys(t2).length) return !1;
  for (const i2 of o2)
    if (!Object.prototype.hasOwnProperty.call(t2, i2) || !lo(e2[i2], t2[i2])) return !1;
  return !0;
}
var uo = {
  LOCAL_DEV: "[LOCAL_DEV]",
  QUICK_ENTRY: "[QUICK_ENTRY]",
  DESKTOP_AUTH: "[DESKTOP_AUTH]",
  CHAT_COMPLETION: "[COMPLETION]",
  EVALS: "[EVALS]",
  TEST_ONLY: "[TEST_ONLY]",
  O11Y_INTERNALS: "[O11Y]",
  AGE_VERIFICATION_SERVER: "[Age Verification Server]",
  BOOTSTRAP: "[BOOTSTRAP]",
  USER_CONTENT_RENDERER: "[USER_CONTENT_RENDERER]",
  MCP: "[MCP]",
  ARTIFACTS: "[ARTIFACTS]",
  BILLING: "[BILLING]",
  WORKBENCH: "[WORKBENCH]",
  METAPROMPT: "[METAPROMPT]",
  LOCAL_STORAGE: "[LOCAL_STORAGE]",
  SERVICE_WORKER: "[SERVICE_WORKER]",
  FILE_UPLOAD: "[FILE_UPLOAD]",
  CLIPBOARD: "[CLIPBOARD]",
  SEGMENT_EVENT: "[SEGMENT_EVENT]",
  I18N: "[I18N]",
  DESKTOP_API: "[DESKTOP_API]",
  EPITAXY: "[EPITAXY]",
  DOCS: "[DOCS]",
  EXPERIENCE_FRAMEWORK: "[EXPERIENCE_FRAMEWORK]",
  PRIVATE_API: "[PRIVATE_API]",
  LOCAL_SESSION: "[LOCAL_SESSION]",
  NEST_UPDATE_PROXY: "[NEST_UPDATE_PROXY]",
  CC_NATIVE_INTERNAL_PROXY: "[CC_NATIVE_INTERNAL_PROXY]",
  LTI: "[LTI]",
  REACT_QUERY_CLIENT: "[REACT_QUERY_CLIENT]",
  CODE_ONBOARDING: "[CODE_ONBOARDING]",
  FEATURE_FLAGS: "[FEATURE_FLAGS]",
  SESSION_RECOVERY: "[SESSION_RECOVERY]",
  CCR_GITHUB: "[CCR_GITHUB]",
  VOICE_MODE: "[VOICE_MODE]",
  TUTOR: "[TUTOR]",
  PLAYGROUND: "[PLAYGROUND]",
  CUSTOM_AGENTS: "[CUSTOM_AGENTS]",
  PACKAGE_REGISTRY: "[PACKAGE_REGISTRY]",
  SALTMARSH: "[SALTMARSH]",
  ADMIN_SETTINGS: "[ADMIN_SETTINGS]",
  ACADEMY_WORKER: "[ACADEMY_WORKER]"
}, fo = typeof navigator < "u" && navigator.userAgent.includes("Electron/");
function ho(e2) {
  if (e2 === null || typeof e2 != "object") return e2;
  try {
    return JSON.stringify(e2, (e3, t2) => t2 instanceof Error ? {
      name: t2.name,
      message: t2.message,
      stack: t2.stack
    } : t2);
  } catch {
    return String(e2);
  }
}
var po = {
  debug: (e2, ...t2) => {
  },
  info: (e2, ...t2) => {
    console.info(e2, ...(function(e3) {
      return fo ? e3.map(ho) : e3;
    })(t2));
  },
  warn: (e2, ...t2) => {
  },
  error: (e2, ...t2) => {
  },
  startGroup: (e2, ...t2) => (console.group(e2, ...t2), () => {
    console.groupEnd();
  })
};
function mo() {
}
var go = /* @__PURE__ */ new Map();
function yo(e2, t2) {
  const n2 = (function(e3) {
    let t3 = go.get(e3);
    return t3 || (t3 = /* @__PURE__ */ new Set(), go.set(e3, t3)), t3;
  })(e2);
  n2.add(t2);
  const r2 = (n3) => {
    n3.key !== e2 && n3.key !== null || t2();
  };
  return window.addEventListener("storage", r2), () => {
    n2.delete(t2), n2.size === 0 && go.delete(e2), window.removeEventListener("storage", r2);
  };
}
function vo(e2) {
  return go.has(e2);
}
function bo(e2) {
  try {
    return localStorage.getItem(e2);
  } catch {
    return null;
  }
}
function _o(e2) {
  (function(e3) {
    const t2 = go.get(e3);
    t2 && t2.forEach((e4) => e4());
  })(e2);
}
function wo(e2) {
  return `LSS-${e2}`;
}
var xo = /* @__PURE__ */ Symbol("absent"), Eo = () => xo, Co = /* @__PURE__ */ new Map();
function So(e2) {
  if (e2.key === null)
    for (const [t2, n2] of Co) vo(t2) && (n2.raw = null);
}
var Ro = !1;
function ko(e2) {
  vo(e2) || Co.delete(e2);
}
function Ao(e2, t2, n2) {
  if (!t2) return xo;
  try {
    const e3 = JSON.parse(t2);
    return e3 && typeof e3 == "object" && "value" in e3 ? e3.value : n2(t2);
  } catch (r2) {
    return po.warn(uo.LOCAL_STORAGE, `Error reading localStorage key \u201C${e2}\u201D`, r2), xo;
  }
}
function Po(e2, t2) {
  const n2 = bo(e2), r2 = Co.get(e2);
  if (r2?.raw === n2) return r2.value;
  const o2 = Ao(e2, n2, t2), i2 = r2 && lo(r2.value, o2) ? r2.value : o2;
  return Co.set(e2, {
    raw: n2,
    value: i2
  }), i2;
}
function Oo(e2, t2, n2 = !1) {
  try {
    if (t2 === xo || t2 === void 0) {
      localStorage.removeItem(e2);
      const t3 = Co.get(e2);
      return t3 && (t3.raw = void 0), null;
    }
    const n3 = JSON.stringify({
      value: t2,
      tabId: "",
      timestamp: Date.now()
    });
    return localStorage.setItem(e2, n3), n3;
  } catch (r2) {
    return void (n2 || po.warn(uo.LOCAL_STORAGE, `Error ${t2 === xo || t2 === void 0 ? "removing" : "writing"} localStorage key \u201C${e2}\u201D`, r2));
  }
}
function To(e2, t2) {
  let n2 = null, r2 = null;
  return {
    subscribe: (t3) => {
      Ro || (Ro = !0, window.addEventListener("storage", So)), r2 = t3;
      const o2 = yo(e2, () => {
        n2 = null, t3();
      });
      return () => {
        o2(), queueMicrotask(() => ko(e2)), r2 === t3 && (r2 = null);
      };
    },
    getSnapshot: () => n2 === null ? Po(e2, t2) : n2.value,
    write: (o2) => {
      n2 = (function(e3, t3, n3 = JSON.parse) {
        const r3 = Po(e3, n3), o3 = Co.get(e3)?.raw ?? null, i2 = Oo(e3, t3);
        if (i2 === void 0 || bo(e3) !== i2) return ko(e3), !1;
        const a2 = Ao(e3, i2, n3), s2 = !lo(r3, a2);
        return Co.set(e3, {
          raw: i2,
          value: s2 ? a2 : r3
        }), ko(e3), s2 ? window.dispatchEvent(new StorageEvent("storage", {
          key: e3,
          newValue: i2,
          oldValue: o3,
          url: window.location.href
        })) : _o(e3), !0;
      })(e2, o2, t2) ? null : {
        value: o2
      }, n2 && r2?.();
    }
  };
}
function jo(e2, t2) {
  let n2 = null, r2 = null;
  const o2 = () => (n2 ??= {
    value: Ao(e2, bo(e2), t2)
  }, n2.value);
  return {
    subscribe: (e3) => (r2 = e3, () => {
      r2 === e3 && (r2 = null);
    }),
    getSnapshot: o2,
    write: (t3) => {
      Oo(e2, t3), lo(o2(), t3) || (n2 = {
        value: t3
      }, r2?.());
    }
  };
}
function Mo(e2, t2, n2, r2) {
  const o2 = (t2 ? To : jo)(e2, r2);
  return {
    fullKey: e2,
    sync: t2,
    defaultValue: n2,
    store: o2,
    setValue: (e3) => {
      const t3 = o2.getSnapshot(), r3 = typeof e3 == "function" ? e3(t3 === xo ? n2 : t3) : e3;
      o2.write(r3 === void 0 ? xo : r3);
    },
    remove: () => o2.write(xo)
  };
}
function Do(e2, t2) {
  Oo(wo(e2), t2, !0);
}
function No(e2, t2) {
  if (typeof window < "u") try {
    const n2 = window.localStorage.getItem(wo(e2));
    if (!n2) return;
    const r2 = JSON.parse(n2);
    if (r2 && typeof r2 == "object" && "value" in r2) return r2.value;
    if (t2?.acceptBareValue) return r2;
  } catch {
  }
}
function Lo(e2, t2, n2 = !0) {
  return (function({
    key: e3,
    defaultValue: t3,
    deserialize: n3 = JSON.parse,
    sync: r2 = !0
  }) {
    const o2 = wo(e3), [i2, a2] = (0, Re.useState)(() => Mo(o2, r2, t3, n3));
    i2.fullKey === o2 && i2.sync === r2 || a2(Mo(o2, r2, t3, n3));
    const s2 = (0, Re.useSyncExternalStore)(i2.store.subscribe, i2.store.getSnapshot, Eo);
    return [s2 === xo ? i2.defaultValue : s2, i2.setValue, i2.remove];
  })({
    key: e2,
    defaultValue: t2,
    sync: n2
  });
}
function Io() {
  return () => {
  };
}
function $o() {
  return (0, Re.useSyncExternalStore)(Io, () => !0, () => !1);
}
function Fo(e2, t2) {
  const n2 = (function(e3) {
    const t3 = $o(), [n3, r2] = (0, Re.useState)(() => t3 ? {
      value: e3()
    } : null);
    if (t3 && n3 === null) {
      const t4 = {
        value: e3()
      };
      return r2(t4), t4;
    }
    return n3;
  })(e2);
  return n2 === null ? t2 : n2.value;
}
(0, Re.createContext)(!1);
function Vo(e2, t2) {
  const n2 = (0, Re.useCallback)((n3) => {
    const r3 = (t2 ?? window).matchMedia(e2);
    return r3.addEventListener("change", n3), () => r3.removeEventListener("change", n3);
  }, [e2, t2]), r2 = (0, Re.useCallback)(() => (t2 ?? window).matchMedia(e2).matches, [e2, t2]);
  return (0, Re.useSyncExternalStore)(n2, r2, () => !1);
}
function zo() {
  let e2 = null;
  return {
    schedule(t2) {
      e2 !== null && cancelAnimationFrame(e2), e2 = requestAnimationFrame((n2) => {
        e2 = null, t2(n2);
      });
    },
    cancel() {
      e2 !== null && (cancelAnimationFrame(e2), e2 = null);
    }
  };
}
var Bo = "(prefers-color-scheme: dark)", Uo = (0, Re.createContext)(void 0), Ho = "userThemeMode", Wo = "auto";
function Ko(e2) {
  return e2 === "light" || e2 === "dark" || e2 === "auto" ? e2 : Wo;
}
function Xo() {
  return Ko(No(Ho, {
    acceptBareValue: !0
  }));
}
function Go(e2) {
  const t2 = window.matchMedia(Bo);
  return t2.addEventListener("change", e2), () => t2.removeEventListener("change", e2);
}
function qo() {
  return window.matchMedia(Bo).matches;
}
function Zo() {
  return !1;
}
function Yo({
  initialTheme: e2,
  forceMode: t2,
  finishColorTransitionsOnChange: n2 = !0,
  children: r2
}) {
  const [o2, i2] = (0, Re.useState)(e2), a2 = (() => {
    const e3 = (0, Re.useContext)(Fr);
    if (typeof window < "u") return io;
    if (!e3) throw new Error("useCookies must be used within a ServerCookiesProvider");
    return e3;
  })(), s2 = $o(), [c2, l2] = Lo(Ho, Wo), u2 = t2 ?? Ko(c2), d2 = (0, Re.useCallback)((e3) => {
    t2 || l2(e3);
  }, [t2, l2]), f2 = (0, Re.useSyncExternalStore)(Go, qo, Zo), h2 = u2 === "auto" ? f2 ? "dark" : "light" : u2, p2 = t2 ? void 0 : a2;
  (0, Re.useInsertionEffect)(() => Jo("theme", o2, n2), [o2, n2]), (0, Re.useInsertionEffect)(() => Jo(
    "mode",
    di(s2 ? u2 : t2 ?? Xo()),
    n2
  ), [s2, u2, t2, h2, n2]), (0, Re.useEffect)(() => {
    Jo("theme", o2, n2), ci();
  }, [o2, n2]), (0, Re.useEffect)(() => {
    const e3 = di(s2 ? u2 : t2 ?? Xo());
    Jo("mode", e3, n2), p2?.set(Dr.COLOR_MODE, e3), ci();
  }, [s2, t2, p2, u2, h2, n2]), (0, Re.useEffect)(() => {
    const e3 = window.electronWindowControl;
    s2 && e3?.setThemeMode && (function() {
      try {
        return !!window.localStorage.getItem(wo(Ho));
      } catch {
        return !1;
      }
    })() && e3.setThemeMode(u2 === "auto" ? "system" : u2);
  }, [s2, u2]);
  const m2 = (0, Re.useMemo)(() => ({
    theme: o2,
    mode: u2,
    setMode: d2,
    setTheme: i2,
    resolvedMode: h2,
    mounted: s2
  }), [o2, u2, d2, h2, s2]);
  return (0, Me.jsx)(Uo.Provider, {
    value: m2,
    children: r2
  });
}
var Qo = "data-boot-ui-hold";
function Jo(e2, t2, n2) {
  if (typeof document > "u") return;
  const r2 = document.documentElement, o2 = r2.dataset[e2];
  o2 !== t2 && (r2.dataset[e2] = t2, n2 && o2 !== void 0 && o2 !== "system" && !r2.hasAttribute(Qo) && oi());
}
var ei = zo(), ti = !1, ni = !1, ri = () => {
  document.visibilityState === "hidden" ? ei.cancel() : ti && (ti = !1, ei.schedule(ii));
}, oi = () => {
  typeof requestAnimationFrame == "function" && (ni || (ni = !0, document.addEventListener(
    "visibilitychange",
    ri
  )), document.visibilityState === "hidden" ? ti = !0 : (ti = !1, ei.schedule(ii)));
}, ii = () => {
  if (typeof document.getAnimations != "function") return;
  const e2 = [];
  for (const t2 of document.getAnimations()) {
    const n2 = t2.transitionProperty;
    typeof n2 == "string" && ai(n2) && t2.playbackRate > 0 && t2.playState !== "paused" && e2.push(t2);
  }
  for (const t2 of e2) t2.finish();
}, ai = (e2) => e2.endsWith("color") || e2 === "box-shadow" || e2 === "text-shadow" || e2 === "fill" || e2 === "stroke" || e2 === "--tw-gradient-from" || e2 === "--tw-gradient-via" || e2 === "--tw-gradient-to", si = zo();
function ci() {
  typeof requestAnimationFrame == "function" ? si.schedule(ui) : ui();
}
var li = /^(?:transparent|rgba\(.*,\s*0(?:\.0+)?\)|[a-z-]+\(.*\/\s*0(?:\.0+)?\))$/i;
function ui() {
  const e2 = (function() {
    for (const e3 of [document.body, document.documentElement]) {
      if (!e3) continue;
      const t3 = getComputedStyle(e3).backgroundColor.trim();
      if (t3 !== "" && !li.test(t3)) return t3;
    }
  })();
  if (e2 === void 0) return;
  const t2 = document.head.querySelectorAll('meta[name="theme-color"]');
  let n2 = t2[0];
  n2 || (n2 = document.createElement("meta"), n2.setAttribute("name", "theme-color"), document.head.appendChild(n2)), n2.removeAttribute("media"), n2.setAttribute("content", e2);
  for (const r2 of Array.from(t2).slice(1)) r2.remove();
}
function di(e2) {
  return typeof window < "u" && e2 === "auto" ? window?.matchMedia(
    "(prefers-color-scheme: dark)"
  ).matches ? "dark" : "light" : e2 === "auto" ? "light" : e2;
}
var fi = {
  theme: "claude",
  mode: "auto",
  resolvedMode: "light",
  mounted: !0,
  setTheme: mo,
  setMode: mo
}, hi = {
  fetch: globalThis.fetch ? globalThis.fetch.bind(globalThis) : void 0,
  SubtleCrypto: globalThis.crypto ? globalThis.crypto.subtle : void 0,
  EventSource: globalThis.EventSource
};
function pi(e2) {
  let t2 = 2166136261;
  const n2 = e2.length;
  for (let r2 = 0; r2 < n2; r2++) t2 ^= e2.charCodeAt(r2), t2 += (t2 << 1) + (t2 << 4) + (t2 << 7) + (t2 << 8) + (t2 << 24);
  return t2 >>> 0;
}
function mi(e2, t2, n2) {
  return n2 === 2 ? pi(pi(e2 + t2) + "") % 1e4 / 1e4 : n2 === 1 ? pi(t2 + e2) % 1e3 / 1e3 : null;
}
function gi(e2, t2) {
  return e2 >= t2[0] && e2 < t2[1];
}
function yi(e2) {
  try {
    const t2 = e2.replace(/([^\\])\//g, "$1\\/");
    return new RegExp(t2);
  } catch {
    return;
  }
}
function vi(e2, t2) {
  if (!t2.length) return !1;
  let n2 = !1, r2 = !1;
  for (let o2 = 0; o2 < t2.length; o2++) {
    const i2 = _i(e2, t2[o2].type, t2[o2].pattern);
    if (t2[o2].include === !1) {
      if (i2) return !1;
    } else n2 = !0, i2 && (r2 = !0);
  }
  return r2 || !n2;
}
function bi(e2, t2) {
  try {
    const n2 = new URL(
      t2.replace(/^([^:/?]*)\./i, "https://$1.").replace(/\*/g, "_____"),
      "https://_____"
    ), r2 = [
      [e2.host, n2.host, !1],
      [e2.pathname, n2.pathname, !0]
    ];
    return n2.hash && r2.push([e2.hash, n2.hash, !1]), n2.searchParams.forEach((t3, n3) => {
      r2.push([e2.searchParams.get(n3) || "", t3, !1]);
    }), !r2.some((e3) => !(function(e4, t3, n3) {
      try {
        let r3 = t3.replace(/[*.+?^${}()|[\]\\]/g, "\\$&").replace(/_____/g, ".*");
        return n3 && (r3 = "\\/?" + r3.replace(/(^\/|\/$)/g, "") + "\\/?"), new RegExp("^" + r3 + "$", "i").test(e4);
      } catch {
        return !1;
      }
    })(e3[0], e3[1], e3[2]));
  } catch {
    return !1;
  }
}
function _i(e2, t2, n2) {
  try {
    const r2 = new URL(e2, "https://_");
    if (t2 === "regex") {
      const e3 = yi(n2);
      return !!e3 && (e3.test(r2.href) || e3.test(r2.href.substring(r2.origin.length)));
    }
    return t2 === "simple" && bi(r2, n2);
  } catch {
    return !1;
  }
}
function wi(e2, t2, n2) {
  (t2 = t2 === void 0 ? 1 : t2) < 0 ? t2 = 0 : t2 > 1 && (t2 = 1);
  const r2 = (o2 = e2) <= 0 ? [] : new Array(o2).fill(1 / o2);
  var o2;
  (n2 = n2 || r2).length !== e2 && (n2 = r2);
  const i2 = n2.reduce((e3, t3) => t3 + e3, 0);
  (i2 < 0.99 || i2 > 1.01) && (n2 = r2);
  let a2 = 0;
  return n2.map((e3) => {
    const n3 = a2;
    return a2 += e3, [n3, n3 + t2 * e3];
  });
}
var xi = (e2) => Uint8Array.from(atob(e2), (e3) => e3.charCodeAt(0));
async function Ei(e2, t2, n2) {
  if (t2 = t2 || "", !(n2 = n2 || globalThis.crypto && globalThis.crypto.subtle || hi.SubtleCrypto))
    throw new Error("No SubtleCrypto implementation found");
  try {
    const r2 = await n2.importKey("raw", xi(t2), {
      name: "AES-CBC",
      length: 128
    }, !0, ["encrypt", "decrypt"]), [o2, i2] = e2.split("."), a2 = await n2.decrypt({
      name: "AES-CBC",
      iv: xi(o2)
    }, r2, xi(i2));
    return new TextDecoder().decode(a2);
  } catch {
    throw new Error("Failed to decrypt");
  }
}
function Ci(e2) {
  return typeof e2 == "string" ? e2 : JSON.stringify(e2);
}
function Si(e2) {
  typeof e2 == "number" && (e2 += ""), e2 && typeof e2 == "string" || (e2 = "0");
  const t2 = e2.replace(/(^v|\+.*$)/g, "").split(/[-.]/);
  return t2.length === 3 && t2.push("~"), t2.map((e3) => e3.match(/^[0-9]+$/) ? e3.padStart(5, " ") : e3).join("-");
}
function Ri(e2) {
  return typeof e2 == "object" && e2 !== null;
}
function ki(e2) {
  return e2.urlPatterns && e2.variations.some((e3) => Ri(e3) && "urlRedirect" in e3) ? "redirect" : e2.variations.some((e3) => Ri(e3) && (e3.domMutations || "js" in e3 || "css" in e3)) ? "visual" : "unknown";
}
async function Ai(e2, t2) {
  return new Promise((n2) => {
    let r2, o2 = !1;
    const i2 = (e3) => {
      o2 || (o2 = !0, r2 && clearTimeout(r2), n2(e3 || null));
    };
    t2 && (r2 = setTimeout(() => i2(), t2)), e2.then((e3) => i2(e3)).catch(() => i2());
  });
}
var Pi = {
  staleTTL: 6e4,
  maxAge: 144e5,
  cacheKey: "gbFeaturesCache",
  backgroundSync: !0,
  maxEntries: 10,
  disableIdleStreams: !1,
  idleStreamInterval: 2e4,
  disableCache: !1
}, Oi = hi, Ti = {
  fetchFeaturesCall: (e2) => {
    let {
      host: t2,
      clientKey: n2,
      headers: r2
    } = e2;
    return Oi.fetch(`${t2}/api/features/${n2}`, {
      headers: r2
    });
  },
  fetchRemoteEvalCall: (e2) => {
    let {
      host: t2,
      clientKey: n2,
      payload: r2,
      headers: o2
    } = e2;
    const i2 = {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...o2
      },
      body: JSON.stringify(r2)
    };
    return Oi.fetch(`${t2}/api/eval/${n2}`, i2);
  },
  eventSourceCall: (e2) => {
    let {
      host: t2,
      clientKey: n2,
      headers: r2
    } = e2;
    return r2 ? new Oi.EventSource(`${t2}/sub/${n2}`, {
      headers: r2
    }) : new Oi.EventSource(`${t2}/sub/${n2}`);
  },
  startIdleListener: () => {
    let e2;
    if (typeof window > "u" || typeof document > "u") return;
    const t2 = () => {
      document.visibilityState === "visible" ? (window.clearTimeout(e2), Li.forEach((e3) => {
        e3 && e3.state === "idle" && qi(e3);
      })) : document.visibilityState === "hidden" && (e2 = window.setTimeout(Fi, Pi.idleStreamInterval));
    };
    return document.addEventListener("visibilitychange", t2), () => document.removeEventListener(
      "visibilitychange",
      t2
    );
  },
  stopIdleListener: () => {
  }
};
try {
  globalThis.localStorage && (Oi.localStorage = globalThis.localStorage);
} catch {
}
var ji = /* @__PURE__ */ new Map(), Mi = !1, Di = /* @__PURE__ */ new Map(), Ni = /* @__PURE__ */ new Map(), Li = /* @__PURE__ */ new Map(), Ii = /* @__PURE__ */ new Set();
async function $i(e2) {
  let {
    instance: t2,
    timeout: n2,
    skipCache: r2,
    allowStale: o2,
    backgroundSync: i2
  } = e2;
  return i2 || (Pi.backgroundSync = !1), (async function(e3) {
    let {
      instance: t3,
      allowStale: n3,
      timeout: r3,
      skipCache: o3
    } = e3;
    const i3 = zi(t3), a2 = Bi(t3), s2 = /* @__PURE__ */ new Date(), c2 = new Date(s2.getTime() - Pi.maxAge + Pi.staleTTL);
    await (async function() {
      if (!Mi) {
        Mi = !0;
        try {
          if (Oi.localStorage) {
            const e4 = await Oi.localStorage.getItem(Pi.cacheKey);
            if (!Pi.disableCache && e4) {
              const t4 = JSON.parse(e4);
              t4 && Array.isArray(t4) && t4.forEach((e5) => {
                let [t5, n4] = e5;
                Di.set(t5, {
                  ...n4,
                  staleAt: new Date(n4.staleAt)
                });
              }), Ui();
            }
          }
        } catch {
        }
        if (!Pi.disableIdleStreams) {
          const e4 = Ti.startIdleListener();
          e4 && (Ti.stopIdleListener = e4);
        }
      }
    })();
    const l2 = Pi.disableCache || o3 ? void 0 : Di.get(a2);
    return l2 && (n3 || l2.staleAt > s2) && l2.staleAt > c2 ? (l2.sse && Ii.add(i3), l2.staleAt < s2 ? Wi(t3) : Ki(t3), {
      data: l2.data,
      success: !0,
      source: "cache"
    }) : await Ai(Wi(t3), r3) || {
      data: null,
      success: !1,
      source: "timeout",
      error: new Error("Timeout")
    };
  })({
    instance: t2,
    allowStale: o2,
    timeout: n2,
    skipCache: r2
  });
}
function Fi() {
  Li.forEach((e2) => {
    e2 && (e2.state = "idle", Gi(e2));
  });
}
async function Vi() {
  try {
    if (!Oi.localStorage) return;
    await Oi.localStorage.setItem(Pi.cacheKey, JSON.stringify(Array.from(Di.entries())));
  } catch {
  }
}
function zi(e2) {
  const [t2, n2] = e2.getApiInfo();
  return `${t2}||${n2}`;
}
function Bi(e2) {
  const t2 = zi(e2);
  if (!("isRemoteEval" in e2) || !e2.isRemoteEval()) return t2;
  const n2 = e2.getAttributes(), r2 = e2.getCacheKeyAttributes() || Object.keys(e2.getAttributes()), o2 = {};
  r2.forEach((e3) => {
    o2[e3] = n2[e3];
  });
  const i2 = e2.getForcedVariations(), a2 = e2.getUrl();
  return `${t2}||${JSON.stringify({ ca: o2, fv: i2, url: a2 })}`;
}
function Ui() {
  const e2 = Array.from(Di.entries()).map((e3) => {
    let [t3, n2] = e3;
    return {
      key: t3,
      staleAt: n2.staleAt.getTime()
    };
  }).sort((e3, t3) => e3.staleAt - t3.staleAt), t2 = Math.min(Math.max(0, Di.size - Pi.maxEntries), Di.size);
  for (let n2 = 0; n2 < t2; n2++) Di.delete(e2[n2].key);
}
function Hi(e2, t2, n2) {
  const r2 = n2.dateUpdated || "", o2 = new Date(Date.now() + Pi.staleTTL), i2 = Pi.disableCache ? void 0 : Di.get(t2);
  if (i2 && r2 && i2.version === r2) return i2.staleAt = o2, void Vi();
  Pi.disableCache || (Di.set(t2, {
    data: n2,
    version: r2,
    staleAt: o2,
    sse: Ii.has(e2)
  }), Ui()), Vi();
  const a2 = ji.get(e2);
  a2 && a2.forEach((e3) => (async function(e4, t3) {
    await e4.setPayload(t3 || e4.getPayload());
  })(e3, n2));
}
async function Wi(e2) {
  const {
    apiHost: t2,
    apiRequestHeaders: n2
  } = e2.getApiHosts(), r2 = e2.getClientKey(), o2 = "isRemoteEval" in e2 && e2.isRemoteEval(), i2 = zi(
    e2
  ), a2 = Bi(e2);
  let s2 = Ni.get(a2);
  return s2 || (s2 = (o2 ? Ti.fetchRemoteEvalCall({
    host: t2,
    clientKey: r2,
    payload: {
      attributes: e2.getAttributes(),
      forcedVariations: e2.getForcedVariations(),
      forcedFeatures: Array.from(e2.getForcedFeatures().entries()),
      url: e2.getUrl()
    },
    headers: n2
  }) : Ti.fetchFeaturesCall({
    host: t2,
    clientKey: r2,
    headers: n2
  })).then((e3) => {
    if (!e3.ok) throw new Error(`HTTP error: ${e3.status}`);
    return e3.headers.get("x-sse-support") === "enabled" && Ii.add(i2), e3.json();
  }).then((t3) => (Hi(i2, a2, t3), Ki(e2), Ni.delete(a2), {
    data: t3,
    success: !0,
    source: "network"
  })).catch((e3) => (Ni.delete(a2), {
    data: null,
    source: "error",
    success: !1,
    error: e3
  })), Ni.set(a2, s2)), s2;
}
function Ki(e2) {
  let t2 = arguments.length > 1 && arguments[1] !== void 0 && arguments[1];
  const n2 = zi(e2), r2 = Bi(e2), {
    streamingHost: o2,
    streamingHostRequestHeaders: i2
  } = e2.getApiHosts(), a2 = e2.getClientKey();
  if (t2 && Ii.add(n2), Pi.backgroundSync && Ii.has(n2) && Oi.EventSource) {
    if (Li.has(n2)) return;
    const e3 = {
      src: null,
      host: o2,
      clientKey: a2,
      headers: i2,
      cb: (t3) => {
        try {
          if (t3.type === "features-updated") {
            const e4 = ji.get(n2);
            e4 && e4.forEach((e5) => {
              Wi(e5);
            });
          } else if (t3.type === "features") {
            const e4 = JSON.parse(t3.data);
            Hi(n2, r2, e4);
          }
          e3.errors = 0;
        } catch {
          Xi(e3);
        }
      },
      errors: 0,
      state: "active"
    };
    Li.set(n2, e3), qi(e3);
  }
}
function Xi(e2) {
  if (e2.state !== "idle" && (e2.errors++, e2.errors > 3 || e2.src && e2.src.readyState === 2)) {
    const t2 = Math.pow(3, e2.errors - 3) * (1e3 + 1e3 * Math.random());
    Gi(e2), setTimeout(() => {
      ["idle", "active"].includes(e2.state) || qi(e2);
    }, Math.min(t2, 3e5));
  }
}
function Gi(e2) {
  e2.src && (e2.src.onopen = null, e2.src.onerror = null, e2.src.close(), e2.src = null, e2.state === "active" && (e2.state = "disabled"));
}
function qi(e2) {
  e2.src = Ti.eventSourceCall({
    host: e2.host,
    clientKey: e2.clientKey,
    headers: e2.headers
  }), e2.state = "active", e2.src.addEventListener("features", e2.cb), e2.src.addEventListener(
    "features-updated",
    e2.cb
  ), e2.src.onerror = () => Xi(e2), e2.src.onopen = () => {
    e2.errors = 0;
  };
}
function Zi(e2, t2) {
  Gi(e2), Li.delete(t2);
}
function Yi() {
  Ii.clear(), Li.forEach(Zi), ji.clear(), Ti.stopIdleListener();
}
function Qi(e2, t2) {
  if (t2.streaming) {
    if (!e2.getClientKey()) throw new Error("Must specify clientKey to enable streaming");
    t2.payload && Ki(e2, !0), (function(e3) {
      const t3 = zi(e3), n2 = ji.get(t3) || /* @__PURE__ */ new Set();
      n2.add(e3), ji.set(t3, n2);
    })(e2);
  }
}
var Ji = /^[a-zA-Z:_][a-zA-Z0-9:_.-]*$/, ea = {
  revert: function() {
  }
}, ta = /* @__PURE__ */ new Map(), na = /* @__PURE__ */ new Set();
function ra(e2) {
  var t2 = ta.get(e2);
  return t2 || (t2 = {
    element: e2,
    attributes: {}
  }, ta.set(e2, t2)), t2;
}
function oa(e2, t2, n2, r2, o2) {
  var i2 = n2(e2), a2 = {
    isDirty: !1,
    originalValue: i2,
    virtualValue: i2,
    mutations: [],
    el: e2,
    _positionTimeout: null,
    observer: new MutationObserver(function() {
      if (t2 !== "position" || !a2._positionTimeout) {
        t2 === "position" && (a2._positionTimeout = setTimeout(function() {
          a2._positionTimeout = null;
        }, 1e3));
        var r3 = n2(e2);
        t2 === "position" && r3.parentNode === a2.virtualValue.parentNode && r3.insertBeforeNode === a2.virtualValue.insertBeforeNode || r3 !== a2.virtualValue && (a2.originalValue = r3, o2(a2));
      }
    }),
    mutationRunner: o2,
    setValue: r2,
    getCurrentValue: n2
  };
  return t2 === "position" && e2.parentNode ? a2.observer.observe(e2.parentNode, {
    childList: !0,
    subtree: !0,
    attributes: !1,
    characterData: !1
  }) : a2.observer.observe(e2, /* @__PURE__ */ (function(e3) {
    return e3 === "html" ? {
      childList: !0,
      subtree: !0,
      attributes: !0,
      characterData: !0
    } : {
      childList: !1,
      subtree: !1,
      attributes: !0,
      attributeFilter: [e3]
    };
  })(t2)), a2;
}
function ia(e2, t2) {
  var n2 = t2.getCurrentValue(t2.el);
  t2.virtualValue = e2, e2 && typeof e2 != "string" ? n2 && e2.parentNode === n2.parentNode && e2.insertBeforeNode === n2.insertBeforeNode || (t2.isDirty = !0, Ca()) : e2 !== n2 && (t2.isDirty = !0, Ca());
}
function aa(e2) {
  var t2 = e2.originalValue;
  e2.mutations.forEach(function(e3) {
    return t2 = e3.mutate(t2);
  }), ia((function(e3) {
    return ba || (ba = document.createElement("div")), ba.innerHTML = e3, ba.innerHTML;
  })(t2), e2);
}
function sa(e2) {
  var t2 = new Set(e2.originalValue.split(/\s+/).filter(Boolean));
  e2.mutations.forEach(function(e3) {
    return e3.mutate(t2);
  }), ia(Array.from(t2).filter(Boolean).join(" "), e2);
}
function ca(e2) {
  var t2 = e2.originalValue;
  e2.mutations.forEach(function(e3) {
    return t2 = e3.mutate(t2);
  }), ia(t2, e2);
}
function la(e2) {
  var t2 = e2.originalValue;
  e2.mutations.forEach(function(e3) {
    t2 = (function(e4) {
      var t3 = e4.parentSelector, n2 = e4.insertBeforeSelector, r2 = document.querySelector(t3);
      if (!r2) return null;
      var o2 = n2 ? document.querySelector(n2) : null;
      return n2 && !o2 ? null : {
        parentNode: r2,
        insertBeforeNode: o2
      };
    })(e3.mutate()) || t2;
  }), ia(t2, e2);
}
var ua = function(e2) {
  return e2.innerHTML;
}, da = function(e2, t2) {
  return e2.innerHTML = t2;
};
function fa(e2) {
  var t2 = ra(e2);
  return t2.html || (t2.html = oa(e2, "html", ua, da, aa)), t2.html;
}
var ha = function(e2) {
  return {
    parentNode: e2.parentElement,
    insertBeforeNode: e2.nextElementSibling
  };
}, pa = function(e2, t2) {
  t2.insertBeforeNode && !t2.parentNode.contains(t2.insertBeforeNode) || t2.parentNode.insertBefore(
    e2,
    t2.insertBeforeNode
  );
};
function ma(e2) {
  var t2 = ra(e2);
  return t2.position || (t2.position = oa(e2, "position", ha, pa, la)), t2.position;
}
var ga = function(e2, t2) {
  return t2 ? e2.className = t2 : e2.removeAttribute("class");
}, ya = function(e2) {
  return e2.className;
};
function va(e2) {
  var t2 = ra(e2);
  return t2.classes || (t2.classes = oa(e2, "class", ya, ga, sa)), t2.classes;
}
var ba, _a;
function wa(e2, t2) {
  var n2, r2 = ra(e2);
  return r2.attributes[t2] || (r2.attributes[t2] = oa(e2, t2, (n2 = t2, function(e3) {
    var t3;
    return (t3 = e3.getAttribute(n2)) != null ? t3 : null;
  }), /* @__PURE__ */ (function(e3) {
    return function(t3, n3) {
      return n3 !== null ? t3.setAttribute(e3, n3) : t3.removeAttribute(e3);
    };
  })(t2), ca)), r2.attributes[t2];
}
function xa(e2, t2, n2) {
  if (n2.isDirty) {
    n2.isDirty = !1;
    var r2 = n2.virtualValue;
    n2.mutations.length || (function(e3, t3) {
      var n3, r3, o2 = ta.get(e3);
      if (o2)
        if (t3 === "html") (n3 = o2.html) == null || (r3 = n3.observer) == null || r3.disconnect(), delete o2.html;
        else if (t3 === "class") {
          var i2, a2;
          (i2 = o2.classes) == null || (a2 = i2.observer) == null || a2.disconnect(), delete o2.classes;
        } else if (t3 === "position") {
          var s2, c2;
          (s2 = o2.position) == null || (c2 = s2.observer) == null || c2.disconnect(), delete o2.position;
        } else {
          var l2, u2, d2;
          (l2 = o2.attributes) == null || (u2 = l2[t3]) == null || (d2 = u2.observer) == null || d2.disconnect(), delete o2.attributes[t3];
        }
    })(e2, t2), n2.setValue(e2, r2);
  }
}
function Ea(e2, t2) {
  e2.html && xa(t2, "html", e2.html), e2.classes && xa(t2, "class", e2.classes), e2.position && xa(
    t2,
    "position",
    e2.position
  ), Object.keys(e2.attributes).forEach(function(n2) {
    xa(t2, n2, e2.attributes[n2]);
  });
}
function Ca() {
  ta.forEach(Ea);
}
function Sa(e2) {
  if (e2.kind !== "position" || e2.elements.size !== 1) {
    var t2 = new Set(e2.elements);
    document.querySelectorAll(e2.selector).forEach(function(n2) {
      t2.has(n2) || (e2.elements.add(n2), (function(e3, t3) {
        var n3 = null;
        e3.kind === "html" ? n3 = fa(t3) : e3.kind === "class" ? n3 = va(t3) : e3.kind === "attribute" ? n3 = wa(t3, e3.attribute) : e3.kind === "position" && (n3 = ma(t3)), n3 && (n3.mutations.push(e3), n3.mutationRunner(n3));
      })(e2, n2));
    });
  }
}
function Ra(e2) {
  e2.elements.forEach(function(t2) {
    return (function(e3, t3) {
      var n2 = null;
      if (e3.kind === "html" ? n2 = fa(t3) : e3.kind === "class" ? n2 = va(t3) : e3.kind === "attribute" ? n2 = wa(t3, e3.attribute) : e3.kind === "position" && (n2 = ma(t3)), n2) {
        var r2 = n2.mutations.indexOf(e3);
        r2 !== -1 && n2.mutations.splice(r2, 1), n2.mutationRunner(n2);
      }
    })(e2, t2);
  }), e2.elements.clear(), na.delete(e2);
}
function ka() {
  na.forEach(Sa);
}
function Aa(e2) {
  return typeof document > "u" ? ea : (na.add(e2), Sa(e2), {
    revert: function() {
      Ra(e2);
    }
  });
}
function Pa(e2, t2) {
  return Aa({
    kind: "html",
    elements: /* @__PURE__ */ new Set(),
    mutate: t2,
    selector: e2
  });
}
function Oa(e2, t2) {
  return Aa({
    kind: "position",
    elements: /* @__PURE__ */ new Set(),
    mutate: t2,
    selector: e2
  });
}
function Ta(e2, t2) {
  return Aa({
    kind: "class",
    elements: /* @__PURE__ */ new Set(),
    mutate: t2,
    selector: e2
  });
}
function ja(e2, t2, n2) {
  return Ji.test(t2) ? t2 === "class" || t2 === "className" ? Ta(e2, function(e3) {
    var t3 = n2(Array.from(e3).join(" "));
    e3.clear(), t3 && t3.split(/\s+/g).filter(Boolean).forEach(function(t4) {
      return e3.add(t4);
    });
  }) : Aa({
    kind: "attribute",
    attribute: t2,
    elements: /* @__PURE__ */ new Set(),
    mutate: n2,
    selector: e2
  }) : ea;
}
typeof document < "u" && (_a || (_a = new MutationObserver(function() {
  ka();
})), ka(), _a.observe(document.documentElement, {
  childList: !0,
  subtree: !0,
  attributes: !1,
  characterData: !1
}));
var Ma = {
  html: Pa,
  classes: Ta,
  attribute: ja,
  position: Oa,
  declarative: function(e2) {
    var t2 = e2.selector, n2 = e2.action, r2 = e2.value, o2 = e2.attribute, i2 = e2.parentSelector, a2 = e2.insertBeforeSelector;
    if (o2 === "html") {
      if (n2 === "append") return Pa(t2, function(e3) {
        return e3 + (r2 ?? "");
      });
      if (n2 === "set") return Pa(t2, function() {
        return r2 ?? "";
      });
    } else if (o2 === "class") {
      if (n2 === "append") return Ta(t2, function(e3) {
        r2 && e3.add(r2);
      });
      if (n2 === "remove") return Ta(t2, function(e3) {
        r2 && e3.delete(r2);
      });
      if (n2 === "set") return Ta(t2, function(e3) {
        e3.clear(), r2 && e3.add(r2);
      });
    } else if (o2 === "position") {
      if (n2 === "set" && i2) return Oa(t2, function() {
        return {
          insertBeforeSelector: a2,
          parentSelector: i2
        };
      });
    } else {
      if (n2 === "append") return ja(t2, o2, function(e3) {
        return e3 !== null ? e3 + (r2 ?? "") : r2 ?? "";
      });
      if (n2 === "set") return ja(t2, o2, function() {
        return r2 ?? "";
      });
      if (n2 === "remove") return ja(t2, o2, function() {
        return null;
      });
    }
    return ea;
  }
}, Da = {};
function Na(e2, t2, n2) {
  n2 = n2 || {};
  for (const [r2, o2] of Object.entries(t2)) switch (r2) {
    case "$or":
      if (!za(e2, o2, n2)) return !1;
      break;
    case "$nor":
      if (za(e2, o2, n2)) return !1;
      break;
    case "$and":
      if (!Ba(e2, o2, n2)) return !1;
      break;
    case "$not":
      if (Na(e2, o2, n2)) return !1;
      break;
    default:
      if (!Ia(o2, La(e2, r2), n2)) return !1;
  }
  return !0;
}
function La(e2, t2) {
  const n2 = t2.split(".");
  let r2 = e2;
  for (let o2 = 0; o2 < n2.length; o2++) {
    if (!r2 || typeof r2 != "object" || !(n2[o2] in r2)) return null;
    r2 = r2[n2[o2]];
  }
  return r2;
}
function Ia(e2, t2, n2) {
  if (typeof e2 == "string") return t2 + "" === e2;
  if (typeof e2 == "number") return 1 * t2 === e2;
  if (typeof e2 == "boolean") return t2 !== null && !!t2 === e2;
  if (e2 === null) return t2 === null;
  if (Array.isArray(e2) || !$a(e2)) return JSON.stringify(t2) === JSON.stringify(e2);
  for (const r2 in e2)
    if (!Va(r2, t2, e2[r2], n2)) return !1;
  return !0;
}
function $a(e2) {
  const t2 = Object.keys(e2);
  return t2.length > 0 && t2.filter((e3) => e3[0] === "$").length === t2.length;
}
function Fa(e2, t2) {
  return Array.isArray(e2) ? e2.some((e3) => t2.includes(e3)) : t2.includes(e2);
}
function Va(e2, t2, n2, r2) {
  switch (e2) {
    case "$veq":
      return Si(t2) === Si(n2);
    case "$vne":
      return Si(t2) !== Si(n2);
    case "$vgt":
      return Si(t2) > Si(n2);
    case "$vgte":
      return Si(t2) >= Si(n2);
    case "$vlt":
      return Si(t2) < Si(n2);
    case "$vlte":
      return Si(t2) <= Si(n2);
    case "$eq":
      return t2 === n2;
    case "$ne":
      return t2 !== n2;
    case "$lt":
      return t2 < n2;
    case "$lte":
      return t2 <= n2;
    case "$gt":
      return t2 > n2;
    case "$gte":
      return t2 >= n2;
    case "$exists":
      return n2 ? t2 != null : t2 == null;
    case "$in":
      return !!Array.isArray(n2) && Fa(t2, n2);
    case "$inGroup":
      return Fa(t2, r2[n2] || []);
    case "$notInGroup":
      return !Fa(t2, r2[n2] || []);
    case "$nin":
      return !!Array.isArray(n2) && !Fa(t2, n2);
    case "$not":
      return !Ia(n2, t2, r2);
    case "$size":
      return !!Array.isArray(t2) && Ia(n2, t2.length, r2);
    case "$elemMatch":
      return (function(e3, t3, n3) {
        if (!Array.isArray(e3)) return !1;
        const r3 = $a(t3) ? (e4) => Ia(t3, e4, n3) : (e4) => Na(e4, t3, n3);
        for (let o3 = 0; o3 < e3.length; o3++)
          if (e3[o3] && r3(e3[o3])) return !0;
        return !1;
      })(t2, n2, r2);
    case "$all":
      if (!Array.isArray(t2)) return !1;
      for (let e3 = 0; e3 < n2.length; e3++) {
        let o3 = !1;
        for (let i2 = 0; i2 < t2.length; i2++)
          if (Ia(n2[e3], t2[i2], r2)) {
            o3 = !0;
            break;
          }
        if (!o3) return !1;
      }
      return !0;
    case "$regex":
      try {
        return (o2 = n2, Da[o2] || (Da[o2] = new RegExp(o2.replace(/([^\\])\//g, "$1\\/"))), Da[o2]).test(
          t2
        );
      } catch {
        return !1;
      }
    case "$type":
      return (function(e3) {
        if (e3 === null) return "null";
        if (Array.isArray(e3)) return "array";
        const t3 = typeof e3;
        return ["string", "number", "boolean", "object", "undefined"].includes(t3) ? t3 : "unknown";
      })(t2) === n2;
    default:
      return !1;
  }
  var o2;
}
function za(e2, t2, n2) {
  if (!t2.length) return !0;
  for (let r2 = 0; r2 < t2.length; r2++)
    if (Na(e2, t2[r2], n2)) return !0;
  return !1;
}
function Ba(e2, t2, n2) {
  for (let r2 = 0; r2 < t2.length; r2++)
    if (!Na(e2, t2[r2], n2)) return !1;
  return !0;
}
async function Ua(e2) {
  try {
    await e2();
  } catch {
  }
}
function Ha(e2, t2, n2) {
  if (e2.user.trackedExperiments) {
    const r3 = rs(t2, n2);
    if (e2.user.trackedExperiments.has(r3)) return [];
    e2.user.trackedExperiments.add(r3);
  }
  e2.user.enableDevMode && e2.user.devLogs && e2.user.devLogs.push({
    experiment: t2,
    result: n2,
    timestamp: Date.now().toString(),
    logType: "experiment"
  });
  const r2 = [];
  if (e2.global.trackingCallback) {
    const o2 = e2.global.trackingCallback;
    r2.push(Ua(() => o2(t2, n2, e2.user)));
  }
  if (e2.user.trackingCallback) {
    const o2 = e2.user.trackingCallback;
    r2.push(Ua(() => o2(t2, n2)));
  }
  if (e2.global.eventLogger) {
    const o2 = e2.global.eventLogger;
    r2.push(Ua(() => o2("Experiment Viewed", {
      experimentId: t2.key,
      variationId: n2.key,
      hashAttribute: n2.hashAttribute,
      hashValue: n2.hashValue
    }, e2.user)));
  }
  return r2;
}
function Wa(e2, t2) {
  if (t2.stack.evaluatedFeatures.has(e2)) return Xa(t2, e2, null, "cyclicPrerequisite");
  t2.stack.evaluatedFeatures.add(e2), t2.stack.id = e2;
  const n2 = (function(e3) {
    const t3 = /* @__PURE__ */ new Map();
    return e3.global.forcedFeatureValues && e3.global.forcedFeatureValues.forEach((e4, n3) => t3.set(
      n3,
      e4
    )), e3.user.forcedFeatureValues && e3.user.forcedFeatureValues.forEach((e4, n3) => t3.set(
      n3,
      e4
    )), t3;
  })(t2);
  if (n2.has(e2)) return Xa(t2, e2, n2.get(e2), "override");
  if (!t2.global.features || !t2.global.features[e2]) return Xa(t2, e2, null, "unknownFeature");
  const r2 = t2.global.features[e2];
  if (r2.rules) {
    const n3 = new Set(t2.stack.evaluatedFeatures);
    e: for (const o2 of r2.rules) {
      if (o2.parentConditions)
        for (const a2 of o2.parentConditions) {
          t2.stack.evaluatedFeatures = new Set(n3);
          const r4 = Wa(a2.id, t2);
          if (r4.source === "cyclicPrerequisite") return Xa(t2, e2, null, "cyclicPrerequisite");
          if (!Na({
            value: r4.value
          }, a2.condition || {})) {
            if (a2.gate) return Xa(t2, e2, null, "prerequisite");
            continue e;
          }
        }
      if (o2.filters && Za(o2.filters, t2)) continue;
      if ("force" in o2) {
        if (o2.condition && !qa(o2.condition, t2) || !Ya(t2, o2.seed || e2, o2.hashAttribute, t2.user.saveStickyBucketAssignmentDoc && !o2.disableStickyBucketing ? o2.fallbackAttribute : void 0, o2.range, o2.coverage, o2.hashVersion)) continue;
        return o2.tracks && o2.tracks.forEach((e3) => {
          !Ha(t2, e3.experiment, e3.result).length && t2.global.saveDeferredTrack && t2.global.saveDeferredTrack({
            experiment: e3.experiment,
            result: e3.result
          });
        }), Xa(t2, e2, o2.force, "force", o2.id);
      }
      if (!o2.variations) continue;
      const r3 = {
        variations: o2.variations,
        key: o2.key || e2
      };
      "coverage" in o2 && (r3.coverage = o2.coverage), o2.weights && (r3.weights = o2.weights), o2.hashAttribute && (r3.hashAttribute = o2.hashAttribute), o2.fallbackAttribute && (r3.fallbackAttribute = o2.fallbackAttribute), o2.disableStickyBucketing && (r3.disableStickyBucketing = o2.disableStickyBucketing), o2.bucketVersion !== void 0 && (r3.bucketVersion = o2.bucketVersion), o2.minBucketVersion !== void 0 && (r3.minBucketVersion = o2.minBucketVersion), o2.namespace && (r3.namespace = o2.namespace), o2.meta && (r3.meta = o2.meta), o2.ranges && (r3.ranges = o2.ranges), o2.name && (r3.name = o2.name), o2.phase && (r3.phase = o2.phase), o2.seed && (r3.seed = o2.seed), o2.hashVersion && (r3.hashVersion = o2.hashVersion), o2.filters && (r3.filters = o2.filters), o2.condition && (r3.condition = o2.condition);
      const {
        result: i2
      } = Ka(r3, e2, t2);
      if (t2.global.onExperimentEval && t2.global.onExperimentEval(r3, i2), i2.inExperiment && !i2.passthrough) return Xa(t2, e2, i2.value, "experiment", o2.id, r3, i2);
    }
  }
  return Xa(t2, e2, r2.defaultValue === void 0 ? null : r2.defaultValue, "defaultValue");
}
function Ka(e2, t2, n2) {
  const r2 = e2.key, o2 = e2.variations.length;
  if (o2 < 2) return {
    result: Qa(n2, e2, -1, !1, t2)
  };
  if (n2.global.enabled === !1 || n2.user.enabled === !1) return {
    result: Qa(n2, e2, -1, !1, t2)
  };
  if (e2 = (function(e3, t3) {
    const n3 = e3.key, r3 = t3.global.overrides;
    return r3 && r3[n3] && typeof (e3 = Object.assign({}, e3, r3[n3])).url == "string" && (e3.url = yi(e3.url)), e3;
  })(e2, n2), e2.urlPatterns && !vi(n2.user.url || "", e2.urlPatterns)) return {
    result: Qa(n2, e2, -1, !1, t2)
  };
  const i2 = (function(e3, t3, n3) {
    if (!t3) return null;
    const r3 = t3.split("?")[1];
    if (!r3) return null;
    const o3 = r3.replace(/#.*/, "").split("&").map((e4) => e4.split("=", 2)).filter((t4) => {
      let [n4] = t4;
      return n4 === e3;
    }).map((e4) => {
      let [, t4] = e4;
      return parseInt(t4);
    });
    return o3.length > 0 && o3[0] >= 0 && o3[0] < n3 ? o3[0] : null;
  })(r2, n2.user.url || "", o2);
  if (i2 !== null) return {
    result: Qa(n2, e2, i2, !1, t2)
  };
  const a2 = (function(e3) {
    return e3.global.forcedVariations && e3.user.forcedVariations ? {
      ...e3.global.forcedVariations,
      ...e3.user.forcedVariations
    } : e3.global.forcedVariations ? e3.global.forcedVariations : e3.user.forcedVariations ? e3.user.forcedVariations : {};
  })(n2);
  if (r2 in a2)
    return {
      result: Qa(n2, e2, a2[r2], !1, t2)
    };
  if (e2.status === "draft" || e2.active === !1) return {
    result: Qa(n2, e2, -1, !1, t2)
  };
  const {
    hashAttribute: s2,
    hashValue: c2
  } = Ja(n2, e2.hashAttribute, n2.user.saveStickyBucketAssignmentDoc && !e2.disableStickyBucketing ? e2.fallbackAttribute : void 0);
  if (!c2) return {
    result: Qa(n2, e2, -1, !1, t2)
  };
  let l2 = -1, u2 = !1, d2 = !1;
  if (n2.user.saveStickyBucketAssignmentDoc && !e2.disableStickyBucketing) {
    const {
      variation: t3,
      versionIsBlocked: r3
    } = (function(e3) {
      let {
        ctx: t4,
        expKey: n3,
        expBucketVersion: r4,
        expHashAttribute: o3,
        expFallbackAttribute: i3,
        expMinBucketVersion: a3,
        expMeta: s3
      } = e3;
      r4 = r4 || 0, a3 = a3 || 0, o3 = o3 || "id", s3 = s3 || [];
      const c3 = es(n3, r4), l3 = (function(e4, t5, n4) {
        if (!e4.user.stickyBucketAssignmentDocs) return {};
        const {
          hashAttribute: r5,
          hashValue: o4
        } = Ja(e4, t5), i4 = ts(r5, Ci(o4)), {
          hashAttribute: a4,
          hashValue: s4
        } = Ja(e4, n4), c4 = s4 ? ts(a4, Ci(s4)) : null, l4 = {};
        return c4 && e4.user.stickyBucketAssignmentDocs[c4] && Object.assign(l4, e4.user.stickyBucketAssignmentDocs[c4].assignments || {}), e4.user.stickyBucketAssignmentDocs[i4] && Object.assign(l4, e4.user.stickyBucketAssignmentDocs[i4].assignments || {}), l4;
      })(t4, o3, i3);
      if (a3 > 0) {
        for (let f3 = 0; f3 < a3; f3++)
          if (l3[es(n3, f3)] !== void 0) return {
            variation: -1,
            versionIsBlocked: !0
          };
      }
      const u3 = l3[c3];
      if (u3 === void 0) return {
        variation: -1
      };
      const d3 = s3.findIndex((e4) => e4.key === u3);
      return d3 < 0 ? {
        variation: -1
      } : {
        variation: d3
      };
    })({
      ctx: n2,
      expKey: e2.key,
      expBucketVersion: e2.bucketVersion,
      expHashAttribute: e2.hashAttribute,
      expFallbackAttribute: e2.fallbackAttribute,
      expMinBucketVersion: e2.minBucketVersion,
      expMeta: e2.meta
    });
    u2 = t3 >= 0, l2 = t3, d2 = !!r3;
  }
  if (!u2) {
    if (e2.filters) {
      if (Za(e2.filters, n2)) return {
        result: Qa(n2, e2, -1, !1, t2)
      };
    } else if (e2.namespace && !(function(e3, t3) {
      const n3 = mi("__" + t3[0], e3, 1);
      return n3 !== null && n3 >= t3[1] && n3 < t3[2];
    })(c2, e2.namespace)) return {
      result: Qa(n2, e2, -1, !1, t2)
    };
    if (e2.include && !(function(e3) {
      try {
        return e3();
      } catch {
        return !1;
      }
    })(e2.include)) return {
      result: Qa(n2, e2, -1, !1, t2)
    };
    if (e2.condition && !qa(e2.condition, n2)) return {
      result: Qa(n2, e2, -1, !1, t2)
    };
    if (e2.parentConditions) {
      const r3 = new Set(n2.stack.evaluatedFeatures);
      for (const o3 of e2.parentConditions) {
        n2.stack.evaluatedFeatures = new Set(r3);
        const i3 = Wa(o3.id, n2);
        if (i3.source === "cyclicPrerequisite") return {
          result: Qa(n2, e2, -1, !1, t2)
        };
        if (!Na({
          value: i3.value
        }, o3.condition || {})) return {
          result: Qa(n2, e2, -1, !1, t2)
        };
      }
    }
    if (e2.groups && !(function(e3, t3) {
      const n3 = t3.global.groups || {};
      for (let r3 = 0; r3 < e3.length; r3++)
        if (n3[e3[r3]]) return !0;
      return !1;
    })(e2.groups, n2)) return {
      result: Qa(n2, e2, -1, !1, t2)
    };
  }
  if (e2.url && !(function(e3, t3) {
    const n3 = t3.user.url;
    if (!n3) return !1;
    const r3 = n3.replace(/^https?:\/\//, "").replace(/^[^/]*\//, "/");
    return !!e3.test(n3) || !!e3.test(r3);
  })(e2.url, n2)) return {
    result: Qa(n2, e2, -1, !1, t2)
  };
  const f2 = mi(e2.seed || r2, c2, e2.hashVersion || 1);
  if (f2 === null) return {
    result: Qa(n2, e2, -1, !1, t2)
  };
  if (u2 || (l2 = (function(e3, t3) {
    for (let n3 = 0; n3 < t3.length; n3++)
      if (gi(e3, t3[n3])) return n3;
    return -1;
  })(f2, e2.ranges || wi(o2, e2.coverage === void 0 ? 1 : e2.coverage, e2.weights))), d2) return {
    result: Qa(n2, e2, -1, !1, t2, void 0, !0)
  };
  if (l2 < 0) return {
    result: Qa(n2, e2, -1, !1, t2)
  };
  if ("force" in e2) return {
    result: Qa(n2, e2, e2.force === void 0 ? -1 : e2.force, !1, t2)
  };
  if (n2.global.qaMode || n2.user.qaMode) return {
    result: Qa(n2, e2, -1, !1, t2)
  };
  if (e2.status === "stopped") return {
    result: Qa(n2, e2, -1, !1, t2)
  };
  const h2 = Qa(n2, e2, l2, !0, t2, f2, u2);
  if (n2.user.saveStickyBucketAssignmentDoc && !e2.disableStickyBucketing) {
    const {
      changed: t3,
      key: r3,
      doc: o3
    } = (function(e3, t4, n3, r4) {
      const o4 = ts(t4, n3), i3 = e3.user.stickyBucketAssignmentDocs && e3.user.stickyBucketAssignmentDocs[o4] && e3.user.stickyBucketAssignmentDocs[o4].assignments || {}, a3 = {
        ...i3,
        ...r4
      }, s3 = JSON.stringify(i3) !== JSON.stringify(a3);
      return {
        key: o4,
        doc: {
          attributeName: t4,
          attributeValue: n3,
          assignments: a3
        },
        changed: s3
      };
    })(n2, s2, Ci(c2), {
      [es(e2.key, e2.bucketVersion)]: h2.key
    });
    t3 && (n2.user.stickyBucketAssignmentDocs = n2.user.stickyBucketAssignmentDocs || {}, n2.user.stickyBucketAssignmentDocs[r3] = o3, n2.user.saveStickyBucketAssignmentDoc(o3));
  }
  const p2 = Ha(n2, e2, h2);
  p2.length === 0 && n2.global.saveDeferredTrack && n2.global.saveDeferredTrack({
    experiment: e2,
    result: h2
  });
  const m2 = p2.length ? p2.length === 1 ? p2[0] : Promise.all(p2).then(() => {
  }) : void 0;
  return "changeId" in e2 && e2.changeId && n2.global.recordChangeId && n2.global.recordChangeId(e2.changeId), {
    result: h2,
    trackingCall: m2
  };
}
function Xa(e2, t2, n2, r2, o2, i2, a2) {
  const s2 = {
    value: n2,
    on: !!n2,
    off: !n2,
    source: r2,
    ruleId: o2 || ""
  };
  return i2 && (s2.experiment = i2), a2 && (s2.experimentResult = a2), r2 !== "override" && (function(e3, t3, n3) {
    if (e3.user.trackedFeatureUsage) {
      const r3 = JSON.stringify(n3.value);
      if (e3.user.trackedFeatureUsage[t3] === r3) return;
      e3.user.trackedFeatureUsage[t3] = r3, e3.user.enableDevMode && e3.user.devLogs && e3.user.devLogs.push({
        featureKey: t3,
        result: n3,
        timestamp: Date.now().toString(),
        logType: "feature"
      });
    }
    if (e3.global.onFeatureUsage) {
      const r3 = e3.global.onFeatureUsage;
      Ua(() => r3(t3, n3, e3.user));
    }
    if (e3.user.onFeatureUsage) {
      const r3 = e3.user.onFeatureUsage;
      Ua(() => r3(t3, n3));
    }
    if (e3.global.eventLogger) {
      const r3 = e3.global.eventLogger;
      Ua(() => r3("Feature Evaluated", {
        feature: t3,
        source: n3.source,
        value: n3.value,
        ruleId: n3.source === "defaultValue" ? "$default" : n3.ruleId || "",
        variationId: n3.experimentResult ? n3.experimentResult.key : ""
      }, e3.user));
    }
  })(e2, t2, s2), s2;
}
function Ga(e2) {
  return {
    ...e2.user.attributes,
    ...e2.user.attributeOverrides
  };
}
function qa(e2, t2) {
  return Na(Ga(t2), e2, t2.global.savedGroups || {});
}
function Za(e2, t2) {
  return e2.some((e3) => {
    const {
      hashValue: n2
    } = Ja(t2, e3.attribute);
    if (!n2) return !0;
    const r2 = mi(e3.seed, n2, e3.hashVersion || 2);
    return r2 === null || !e3.ranges.some((e4) => gi(r2, e4));
  });
}
function Ya(e2, t2, n2, r2, o2, i2, a2) {
  if (!o2 && i2 === void 0) return !0;
  if (!o2 && i2 === 0) return !1;
  const {
    hashValue: s2
  } = Ja(e2, n2, r2);
  if (!s2) return !1;
  const c2 = mi(t2, s2, a2 || 1);
  return c2 !== null && (o2 ? gi(c2, o2) : i2 === void 0 || c2 <= i2);
}
function Qa(e2, t2, n2, r2, o2, i2, a2) {
  let s2 = !0;
  (n2 < 0 || n2 >= t2.variations.length) && (n2 = 0, s2 = !1);
  const {
    hashAttribute: c2,
    hashValue: l2
  } = Ja(e2, t2.hashAttribute, e2.user.saveStickyBucketAssignmentDoc && !t2.disableStickyBucketing ? t2.fallbackAttribute : void 0), u2 = t2.meta ? t2.meta[n2] : {}, d2 = {
    key: u2.key || "" + n2,
    featureId: o2,
    inExperiment: s2,
    hashUsed: r2,
    variationId: n2,
    value: t2.variations[n2],
    hashAttribute: c2,
    hashValue: l2,
    stickyBucketUsed: !!a2
  };
  return u2.name && (d2.name = u2.name), i2 !== void 0 && (d2.bucket = i2), u2.passthrough && (d2.passthrough = u2.passthrough), d2;
}
function Ja(e2, t2, n2) {
  let r2 = t2 || "id", o2 = "";
  const i2 = Ga(e2);
  return i2[r2] && (o2 = i2[r2]), !o2 && n2 && (i2[n2] && (o2 = i2[n2]), o2 && (r2 = n2)), {
    hashAttribute: r2,
    hashValue: o2
  };
}
function es(e2, t2) {
  return `${e2}__${t2 = t2 || 0}`;
}
function ts(e2, t2) {
  return `${e2}||${t2}`;
}
function ns(e2, t2) {
  const n2 = {};
  return (function(e3, t3) {
    const n3 = /* @__PURE__ */ new Set(), r2 = t3 && t3.features ? t3.features : e3.global.features || {}, o2 = t3 && t3.experiments ? t3.experiments : e3.global.experiments || [];
    return Object.keys(r2).forEach((e4) => {
      const t4 = r2[e4];
      if (t4.rules)
        for (const r3 of t4.rules) r3.variations && (n3.add(r3.hashAttribute || "id"), r3.fallbackAttribute && n3.add(r3.fallbackAttribute));
    }), o2.map((e4) => {
      n3.add(e4.hashAttribute || "id"), e4.fallbackAttribute && n3.add(e4.fallbackAttribute);
    }), Array.from(n3);
  })(e2, t2).forEach((t3) => {
    const {
      hashValue: r2
    } = Ja(e2, t3);
    n2[t3] = Ci(r2);
  }), n2;
}
function rs(e2, t2) {
  return t2.hashAttribute + t2.hashValue + e2.key + t2.variationId;
}
var os = typeof window < "u" && typeof document < "u", is = (function() {
  let e2;
  try {
    e2 = "1.6.2";
  } catch {
    e2 = "";
  }
  return e2;
})(), as = Re.createContext({}), ss = ({
  children: e2,
  growthbook: t2
}) => {
  const [n2, r2] = Re.useState(0);
  return Re.useEffect(() => {
    if (t2 && t2.setRenderer) return t2.setRenderer(() => {
      r2((e3) => e3 + 1);
    }), () => {
      t2.setRenderer(() => {
      });
    };
  }, [t2]), Re.createElement(as.Provider, {
    value: {
      growthbook: t2
    }
  }, e2);
}, cs = class {
  constructor() {
    this.listeners = /* @__PURE__ */ new Set(), this.subscribe = this.subscribe.bind(this);
  }
  subscribe(e2) {
    return this.listeners.add(e2), this.onSubscribe(), () => {
      this.listeners.delete(e2), this.onUnsubscribe();
    };
  }
  hasListeners() {
    return this.listeners.size > 0;
  }
  onSubscribe() {
  }
  onUnsubscribe() {
  }
}, ls = new class extends cs {
  #e;
  #t;
  #n;
  constructor() {
    super(), this.#n = (e2) => {
      if (typeof window < "u" && window.addEventListener) {
        const t2 = () => e2();
        return window.addEventListener("visibilitychange", t2, !1), () => {
          window.removeEventListener("visibilitychange", t2);
        };
      }
    };
  }
  onSubscribe() {
    this.#t || this.setEventListener(this.#n);
  }
  onUnsubscribe() {
    this.hasListeners() || (this.#t?.(), this.#t = void 0);
  }
  setEventListener(e2) {
    this.#n = e2, this.#t?.(), this.#t = e2((e3) => {
      typeof e3 == "boolean" ? this.setFocused(e3) : this.onFocus();
    });
  }
  setFocused(e2) {
    this.#e !== e2 && (this.#e = e2, this.onFocus());
  }
  onFocus() {
    const e2 = this.isFocused();
    this.listeners.forEach((t2) => {
      t2(e2);
    });
  }
  isFocused() {
    return typeof this.#e == "boolean" ? this.#e : globalThis.document?.visibilityState !== "hidden";
  }
}(), us = {
  setTimeout: (e2, t2) => setTimeout(e2, t2),
  clearTimeout: (e2) => clearTimeout(e2),
  setInterval: (e2, t2) => setInterval(e2, t2),
  clearInterval: (e2) => clearInterval(e2)
}, ds = new class {
  #r = us;
  #o = !1;
  setTimeoutProvider(e2) {
    this.#r = e2;
  }
  setTimeout(e2, t2) {
    return this.#r.setTimeout(e2, t2);
  }
  clearTimeout(e2) {
    this.#r.clearTimeout(e2);
  }
  setInterval(e2, t2) {
    return this.#r.setInterval(e2, t2);
  }
  clearInterval(e2) {
    this.#r.clearInterval(e2);
  }
}(), fs = typeof window > "u" || "Deno" in globalThis;
function hs() {
}
function ps(e2) {
  return typeof e2 == "number" && e2 >= 0 && e2 !== 1 / 0;
}
function ms(e2, t2) {
  return Math.max(e2 + (t2 || 0) - Date.now(), 0);
}
function gs(e2, t2) {
  return typeof e2 == "function" ? e2(t2) : e2;
}
function ys(e2, t2) {
  return typeof e2 == "function" ? e2(t2) : e2;
}
function vs(e2, t2) {
  const {
    type: n2 = "all",
    exact: r2,
    fetchStatus: o2,
    predicate: i2,
    queryKey: a2,
    stale: s2
  } = e2;
  if (a2) {
    if (r2) {
      if (t2.queryHash !== _s(a2, t2.options)) return !1;
    } else if (!xs(t2.queryKey, a2)) return !1;
  }
  if (n2 !== "all") {
    const e3 = t2.isActive();
    if (n2 === "active" && !e3 || n2 === "inactive" && e3) return !1;
  }
  return (typeof s2 != "boolean" || t2.isStale() === s2) && (!o2 || o2 === t2.state.fetchStatus) && !(i2 && !i2(t2));
}
function bs(e2, t2) {
  const {
    exact: n2,
    status: r2,
    predicate: o2,
    mutationKey: i2
  } = e2;
  if (i2) {
    if (!t2.options.mutationKey) return !1;
    if (n2) {
      if (ws(t2.options.mutationKey) !== ws(i2)) return !1;
    } else if (!xs(t2.options.mutationKey, i2)) return !1;
  }
  return (!r2 || t2.state.status === r2) && !(o2 && !o2(t2));
}
function _s(e2, t2) {
  return (t2?.queryKeyHashFn || ws)(e2);
}
function ws(e2) {
  return JSON.stringify(e2, (e3, t2) => ks(t2) ? Object.keys(t2).sort().reduce((e4, n2) => (e4[n2] = t2[n2], e4), {}) : t2);
}
function xs(e2, t2) {
  if (e2 === t2) return !0;
  if (typeof e2 != typeof t2) return !1;
  if (e2 && t2 && typeof e2 == "object" && typeof t2 == "object") {
    if (Array.isArray(e2) && Array.isArray(t2)) {
      for (let n3 = 0; n3 < t2.length; n3++)
        if (!xs(e2[n3], t2[n3])) return !1;
      return !0;
    }
    const n2 = Object.keys(t2);
    for (const r2 of n2)
      if (!xs(e2[r2], t2[r2])) return !1;
    return !0;
  }
  return !1;
}
var Es = Object.prototype.hasOwnProperty;
function Cs(e2, t2, n2 = 0) {
  if (e2 === t2) return e2;
  if (n2 > 500) return t2;
  const r2 = Rs(e2) && Rs(t2);
  if (!(r2 || ks(e2) && ks(t2))) return t2;
  const o2 = (r2 ? e2 : Object.keys(e2)).length, i2 = r2 ? t2 : Object.keys(t2), a2 = i2.length, s2 = r2 ? new Array(a2) : {};
  let c2 = 0;
  for (let l2 = 0; l2 < a2; l2++) {
    const a3 = r2 ? l2 : i2[l2], u2 = e2[a3], d2 = t2[a3];
    if (u2 === d2) {
      s2[a3] = u2, (r2 ? l2 < o2 : Es.call(e2, a3)) && c2++;
      continue;
    }
    if (u2 === null || d2 === null || typeof u2 != "object" || typeof d2 != "object") {
      s2[a3] = d2;
      continue;
    }
    const f2 = Cs(u2, d2, n2 + 1);
    s2[a3] = f2, f2 === u2 && c2++;
  }
  return o2 === a2 && c2 === o2 ? e2 : s2;
}
function Ss(e2, t2) {
  if (!t2 || Object.keys(e2).length !== Object.keys(t2).length) return !1;
  for (const n2 in e2)
    if (e2[n2] !== t2[n2]) return !1;
  return !0;
}
function Rs(e2) {
  return Array.isArray(e2) && e2.length === Object.keys(e2).length;
}
function ks(e2) {
  if (!As(e2)) return !1;
  const t2 = e2.constructor;
  if (t2 === void 0) return !0;
  const n2 = t2.prototype;
  return !!As(n2) && !!n2.hasOwnProperty("isPrototypeOf") && Object.getPrototypeOf(e2) === Object.prototype;
}
function As(e2) {
  return Object.prototype.toString.call(e2) === "[object Object]";
}
function Ps(e2, t2, n2) {
  return typeof n2.structuralSharing == "function" ? n2.structuralSharing(e2, t2) : n2.structuralSharing !== !1 ? Cs(e2, t2) : t2;
}
function Os(e2, t2, n2 = 0) {
  const r2 = [...e2, t2];
  return n2 && r2.length > n2 ? r2.slice(1) : r2;
}
function Ts(e2, t2, n2 = 0) {
  const r2 = [t2, ...e2];
  return n2 && r2.length > n2 ? r2.slice(0, -1) : r2;
}
var js = /* @__PURE__ */ Symbol();
function Ms(e2, t2) {
  return !e2.queryFn && t2?.initialPromise ? () => t2.initialPromise : e2.queryFn && e2.queryFn !== js ? e2.queryFn : () => Promise.reject(new Error(`Missing queryFn: '${e2.queryHash}'`));
}
function Ds(e2, t2) {
  return typeof e2 == "function" ? e2(...t2) : !!e2;
}
var Ns = /* @__PURE__ */ (() => {
  let e2 = () => fs;
  return {
    isServer: () => e2(),
    setIsServer(t2) {
      e2 = t2;
    }
  };
})();
function Ls() {
  let e2, t2;
  const n2 = new Promise((n3, r3) => {
    e2 = n3, t2 = r3;
  });
  function r2(e3) {
    Object.assign(n2, e3), delete n2.resolve, delete n2.reject;
  }
  return n2.status = "pending", n2.catch(() => {
  }), n2.resolve = (t3) => {
    r2({
      status: "fulfilled",
      value: t3
    }), e2(t3);
  }, n2.reject = (e3) => {
    r2({
      status: "rejected",
      reason: e3
    }), t2(e3);
  }, n2;
}
var Is = function(e2) {
  setTimeout(e2, 0);
}, $s = /* @__PURE__ */ (function() {
  let e2 = [], t2 = 0, n2 = (e3) => {
    e3();
  }, r2 = (e3) => {
    e3();
  }, o2 = Is;
  const i2 = (r3) => {
    t2 ? e2.push(r3) : o2(() => {
      n2(r3);
    });
  };
  return {
    batch: (i3) => {
      let a2;
      t2++;
      try {
        a2 = i3();
      } finally {
        t2--, t2 || (() => {
          const t3 = e2;
          e2 = [], t3.length && o2(() => {
            r2(() => {
              t3.forEach((e3) => {
                n2(e3);
              });
            });
          });
        })();
      }
      return a2;
    },
    batchCalls: (e3) => (...t3) => {
      i2(() => {
        e3(...t3);
      });
    },
    schedule: i2,
    setNotifyFunction: (e3) => {
      n2 = e3;
    },
    setBatchNotifyFunction: (e3) => {
      r2 = e3;
    },
    setScheduler: (e3) => {
      o2 = e3;
    }
  };
})(), Fs = new class extends cs {
  #i = !0;
  #t;
  #n;
  constructor() {
    super(), this.#n = (e2) => {
      if (typeof window < "u" && window.addEventListener) {
        const t2 = () => e2(!0), n2 = () => e2(!1);
        return window.addEventListener("online", t2, !1), window.addEventListener(
          "offline",
          n2,
          !1
        ), () => {
          window.removeEventListener("online", t2), window.removeEventListener("offline", n2);
        };
      }
    };
  }
  onSubscribe() {
    this.#t || this.setEventListener(this.#n);
  }
  onUnsubscribe() {
    this.hasListeners() || (this.#t?.(), this.#t = void 0);
  }
  setEventListener(e2) {
    this.#n = e2, this.#t?.(), this.#t = e2(this.setOnline.bind(this));
  }
  setOnline(e2) {
    this.#i !== e2 && (this.#i = e2, this.listeners.forEach((t2) => {
      t2(e2);
    }));
  }
  isOnline() {
    return this.#i;
  }
}();
function Vs(e2) {
  return Math.min(1e3 * 2 ** e2, 3e4);
}
function zs(e2) {
  return (e2 ?? "online") !== "online" || Fs.isOnline();
}
var Bs = class extends Error {
  constructor(e2) {
    super("CancelledError"), this.revert = e2?.revert, this.silent = e2?.silent;
  }
};
function Us(e2) {
  let t2, n2 = !1, r2 = 0;
  const o2 = Ls(), i2 = () => o2.status !== "pending", a2 = () => ls.isFocused() && (e2.networkMode === "always" || Fs.isOnline()) && e2.canRun(), s2 = () => zs(e2.networkMode) && e2.canRun(), c2 = (e3) => {
    i2() || (t2?.(), o2.resolve(e3));
  }, l2 = (e3) => {
    i2() || (t2?.(), o2.reject(e3));
  }, u2 = () => new Promise((n3) => {
    t2 = (e3) => {
      (i2() || a2()) && n3(e3);
    }, e2.onPause?.();
  }).then(() => {
    t2 = void 0, i2() || e2.onContinue?.();
  }), d2 = () => {
    if (i2()) return;
    let t3;
    const o3 = r2 === 0 ? e2.initialPromise : void 0;
    try {
      t3 = o3 ?? e2.fn();
    } catch (s3) {
      t3 = Promise.reject(s3);
    }
    Promise.resolve(t3).then(c2).catch((t4) => {
      if (i2()) return;
      const o4 = e2.retry ?? (Ns.isServer() ? 0 : 3), s3 = e2.retryDelay ?? Vs, c3 = typeof s3 == "function" ? s3(r2, t4) : s3, f2 = o4 === !0 || typeof o4 == "number" && r2 < o4 || typeof o4 == "function" && o4(r2, t4);
      var h2;
      !n2 && f2 ? (r2++, e2.onFail?.(r2, t4), (h2 = c3, new Promise((e3) => {
        ds.setTimeout(e3, h2);
      })).then(() => a2() ? void 0 : u2()).then(() => {
        n2 ? l2(t4) : d2();
      })) : l2(t4);
    });
  };
  return {
    promise: o2,
    status: () => o2.status,
    cancel: (t3) => {
      if (!i2()) {
        const n3 = new Bs(t3);
        l2(n3), e2.onCancel?.(n3);
      }
    },
    continue: () => (t2?.(), o2),
    cancelRetry: () => {
      n2 = !0;
    },
    continueRetry: () => {
      n2 = !1;
    },
    canStart: s2,
    start: () => (s2() ? d2() : u2().then(d2), o2)
  };
}
var Hs = class {
  #a;
  destroy() {
    this.clearGcTimeout();
  }
  scheduleGc() {
    this.clearGcTimeout(), Ns.isServer() || ps(this.gcTime) && (this.#a = ds.setTimeout(() => {
      this.optionalRemove();
    }, this.gcTime));
  }
  updateGcTime(e2) {
    this.gcTime = Math.max(this.gcTime || 0, e2 ?? (Ns.isServer() ? 1 / 0 : 3e5));
  }
  clearGcTimeout() {
    this.#a !== void 0 && (ds.clearTimeout(this.#a), this.#a = void 0);
  }
};
function Ws(e2) {
  return {
    onFetch: (t2, n2) => {
      const r2 = t2.options, o2 = t2.fetchOptions?.meta?.fetchMore?.direction, i2 = t2.state.data?.pages || [], a2 = t2.state.data?.pageParams || [];
      let s2 = {
        pages: [],
        pageParams: []
      }, c2 = 0;
      const l2 = async () => {
        let n3 = !1;
        const l3 = (e3) => {
          (function(e4, t3, n4) {
            let r3, o3 = !1;
            Object.defineProperty(e4, "signal", {
              enumerable: !0,
              get: () => (r3 ??= t3(), o3 || (o3 = !0, r3.aborted ? n4() : r3.addEventListener(
                "abort",
                n4,
                {
                  once: !0
                }
              )), r3)
            });
          })(e3, () => t2.signal, () => n3 = !0);
        }, u2 = Ms(t2.options, t2.fetchOptions), d2 = async (e3, r3, o3) => {
          if (n3) return Promise.reject(t2.signal.reason);
          if (r3 == null && e3.pages.length) return Promise.resolve(e3);
          const i3 = (() => {
            const e4 = {
              client: t2.client,
              queryKey: t2.queryKey,
              pageParam: r3,
              direction: o3 ? "backward" : "forward",
              meta: t2.options.meta
            };
            return l3(e4), e4;
          })(), a3 = await u2(i3), {
            maxPages: s3
          } = t2.options, c3 = o3 ? Ts : Os;
          return {
            pages: c3(e3.pages, a3, s3),
            pageParams: c3(e3.pageParams, r3, s3)
          };
        };
        if (o2 && i2.length) {
          const e3 = o2 === "backward", t3 = e3 ? Xs : Ks, n4 = {
            pages: i2,
            pageParams: a2
          };
          s2 = await d2(n4, t3(r2, n4), e3);
        } else {
          const t3 = e2 ?? i2.length;
          do {
            const e3 = c2 === 0 ? a2[0] ?? r2.initialPageParam : Ks(r2, s2);
            if (c2 > 0 && e3 == null) break;
            s2 = await d2(s2, e3), c2++;
          } while (c2 < t3);
        }
        return s2;
      };
      t2.options.persister ? t2.fetchFn = () => t2.options.persister?.(l2, {
        client: t2.client,
        queryKey: t2.queryKey,
        meta: t2.options.meta,
        signal: t2.signal
      }, n2) : t2.fetchFn = l2;
    }
  };
}
function Ks(e2, {
  pages: t2,
  pageParams: n2
}) {
  const r2 = t2.length - 1;
  return t2.length > 0 ? e2.getNextPageParam(t2[r2], t2, n2[r2], n2) : void 0;
}
function Xs(e2, {
  pages: t2,
  pageParams: n2
}) {
  return t2.length > 0 ? e2.getPreviousPageParam?.(t2[0], t2, n2[0], n2) : void 0;
}
var Gs = class extends Hs {
  #s;
  #c;
  #l;
  #u;
  #d;
  #f;
  #h;
  #p;
  constructor(e2) {
    super(), this.#p = !1, this.#h = e2.defaultOptions, this.setOptions(e2.options), this.observers = [], this.#d = e2.client, this.#u = this.#d.getQueryCache(), this.queryKey = e2.queryKey, this.queryHash = e2.queryHash, this.#c = Ys(this.options), this.state = e2.state ?? this.#c, this.scheduleGc();
  }
  get meta() {
    return this.options.meta;
  }
  get queryType() {
    return this.#s;
  }
  get promise() {
    return this.#f?.promise;
  }
  setOptions(e2) {
    if (this.options = {
      ...this.#h,
      ...e2
    }, e2?._type && (this.#s = e2._type), this.updateGcTime(this.options.gcTime), this.state && this.state.data === void 0) {
      const e3 = Ys(this.options);
      e3.data !== void 0 && (this.setState(Zs(e3.data, e3.dataUpdatedAt)), this.#c = e3);
    }
  }
  optionalRemove() {
    this.observers.length || this.state.fetchStatus !== "idle" || this.#u.remove(this);
  }
  setData(e2, t2) {
    const n2 = Ps(this.state.data, e2, this.options);
    return this.#m({
      data: n2,
      type: "success",
      dataUpdatedAt: t2?.updatedAt,
      manual: t2?.manual
    }), n2;
  }
  setState(e2) {
    this.#m({
      type: "setState",
      state: e2
    });
  }
  cancel(e2) {
    const t2 = this.#f?.promise;
    return this.#f?.cancel(e2), t2 ? t2.then(hs).catch(hs) : Promise.resolve();
  }
  destroy() {
    super.destroy(), this.cancel({
      silent: !0
    });
  }
  get resetState() {
    return this.#c;
  }
  reset() {
    this.destroy(), this.setState(this.resetState);
  }
  isActive() {
    return this.observers.some((e2) => ys(e2.options.enabled, this) !== !1);
  }
  isDisabled() {
    return this.getObserversCount() > 0 ? !this.isActive() : this.options.queryFn === js || !this.isFetched();
  }
  isFetched() {
    return this.state.dataUpdateCount + this.state.errorUpdateCount > 0;
  }
  isStatic() {
    return this.getObserversCount() > 0 && this.observers.some((e2) => gs(e2.options.staleTime, this) === "static");
  }
  isStale() {
    return this.getObserversCount() > 0 ? this.observers.some((e2) => e2.getCurrentResult().isStale) : this.state.data === void 0 || this.state.isInvalidated;
  }
  isStaleByTime(e2 = 0) {
    return this.state.data === void 0 || e2 !== "static" && (!!this.state.isInvalidated || !ms(
      this.state.dataUpdatedAt,
      e2
    ));
  }
  onFocus() {
    this.observers.find((e2) => e2.shouldFetchOnWindowFocus())?.refetch({
      cancelRefetch: !1
    }), this.#f?.continue();
  }
  onOnline() {
    this.observers.find((e2) => e2.shouldFetchOnReconnect())?.refetch({
      cancelRefetch: !1
    }), this.#f?.continue();
  }
  addObserver(e2) {
    this.observers.includes(e2) || (this.observers.push(e2), this.clearGcTimeout(), this.#u.notify({
      type: "observerAdded",
      query: this,
      observer: e2
    }));
  }
  removeObserver(e2) {
    this.observers.includes(e2) && (this.observers = this.observers.filter((t2) => t2 !== e2), this.observers.length || (this.#f && (this.#p || this.#g() ? this.#f.cancel({
      revert: !0
    }) : this.#f.cancelRetry()), this.scheduleGc()), this.#u.notify({
      type: "observerRemoved",
      query: this,
      observer: e2
    }));
  }
  getObserversCount() {
    return this.observers.length;
  }
  #g() {
    return this.state.fetchStatus === "paused" && this.state.status === "pending";
  }
  invalidate() {
    this.state.isInvalidated || this.#m({
      type: "invalidate"
    });
  }
  async fetch(e2, t2) {
    if (this.state.fetchStatus !== "idle" && this.#f?.status() !== "rejected") {
      if (this.state.data !== void 0 && t2?.cancelRefetch) this.cancel({
        silent: !0
      });
      else if (this.#f) return this.#f.continueRetry(), this.#f.promise;
    }
    if (e2 && this.setOptions(e2), !this.options.queryFn) {
      const e3 = this.observers.find((e4) => e4.options.queryFn);
      e3 && this.setOptions(e3.options);
    }
    const n2 = new AbortController(), r2 = (e3) => {
      Object.defineProperty(e3, "signal", {
        enumerable: !0,
        get: () => (this.#p = !0, n2.signal)
      });
    }, o2 = () => {
      const e3 = Ms(this.options, t2), n3 = (() => {
        const e4 = {
          client: this.#d,
          queryKey: this.queryKey,
          meta: this.meta
        };
        return r2(e4), e4;
      })();
      return this.#p = !1, this.options.persister ? this.options.persister(e3, n3, this) : e3(n3);
    }, i2 = (() => {
      const e3 = {
        fetchOptions: t2,
        options: this.options,
        queryKey: this.queryKey,
        client: this.#d,
        state: this.state,
        fetchFn: o2
      };
      return r2(e3), e3;
    })();
    (this.#s === "infinite" ? Ws(this.options.pages) : this.options.behavior)?.onFetch(i2, this), this.#l = this.state, this.state.fetchStatus !== "idle" && this.state.fetchMeta === i2.fetchOptions?.meta || this.#m({
      type: "fetch",
      meta: i2.fetchOptions?.meta
    }), this.#f = Us({
      initialPromise: t2?.initialPromise,
      fn: i2.fetchFn,
      onCancel: (e3) => {
        e3 instanceof Bs && e3.revert && this.setState({
          ...this.#l,
          fetchStatus: "idle"
        }), n2.abort();
      },
      onFail: (e3, t3) => {
        this.#m({
          type: "failed",
          failureCount: e3,
          error: t3
        });
      },
      onPause: () => {
        this.#m({
          type: "pause"
        });
      },
      onContinue: () => {
        this.#m({
          type: "continue"
        });
      },
      retry: i2.options.retry,
      retryDelay: i2.options.retryDelay,
      networkMode: i2.options.networkMode,
      canRun: () => !0
    });
    try {
      const e3 = await this.#f.start();
      if (e3 === void 0) throw new Error(`${this.queryHash} data is undefined`);
      return this.setData(e3), this.#u.config.onSuccess?.(e3, this), this.#u.config.onSettled?.(
        e3,
        this.state.error,
        this
      ), e3;
    } catch (a2) {
      if (a2 instanceof Bs) {
        if (a2.silent) return this.#f.promise;
        if (a2.revert) {
          if (this.state.data === void 0) throw a2;
          return this.state.data;
        }
      }
      throw this.#m({
        type: "error",
        error: a2
      }), this.#u.config.onError?.(a2, this), this.#u.config.onSettled?.(
        this.state.data,
        a2,
        this
      ), a2;
    } finally {
      this.scheduleGc();
    }
  }
  #m(e2) {
    this.state = ((t2) => {
      switch (e2.type) {
        case "failed":
          return {
            ...t2,
            fetchFailureCount: e2.failureCount,
            fetchFailureReason: e2.error
          };
        case "pause":
          return {
            ...t2,
            fetchStatus: "paused"
          };
        case "continue":
          return {
            ...t2,
            fetchStatus: "fetching"
          };
        case "fetch":
          return {
            ...t2,
            ...qs(t2.data, this.options),
            fetchMeta: e2.meta ?? null
          };
        case "success":
          const n2 = {
            ...t2,
            ...Zs(e2.data, e2.dataUpdatedAt),
            dataUpdateCount: t2.dataUpdateCount + 1,
            ...!e2.manual && {
              fetchStatus: "idle",
              fetchFailureCount: 0,
              fetchFailureReason: null
            }
          };
          return this.#l = e2.manual ? n2 : void 0, n2;
        case "error":
          const r2 = e2.error;
          return {
            ...t2,
            error: r2,
            errorUpdateCount: t2.errorUpdateCount + 1,
            errorUpdatedAt: Date.now(),
            fetchFailureCount: t2.fetchFailureCount + 1,
            fetchFailureReason: r2,
            fetchStatus: "idle",
            status: "error",
            isInvalidated: !0
          };
        case "invalidate":
          return {
            ...t2,
            isInvalidated: !0
          };
        case "setState":
          return {
            ...t2,
            ...e2.state
          };
      }
    })(this.state), $s.batch(() => {
      this.observers.forEach((e3) => {
        e3.onQueryUpdate();
      }), this.#u.notify({
        query: this,
        type: "updated",
        action: e2
      });
    });
  }
};
function qs(e2, t2) {
  return {
    fetchFailureCount: 0,
    fetchFailureReason: null,
    fetchStatus: zs(t2.networkMode) ? "fetching" : "paused",
    ...e2 === void 0 && {
      error: null,
      status: "pending"
    }
  };
}
function Zs(e2, t2) {
  return {
    data: e2,
    dataUpdatedAt: t2 ?? Date.now(),
    error: null,
    isInvalidated: !1,
    status: "success"
  };
}
function Ys(e2) {
  const t2 = typeof e2.initialData == "function" ? e2.initialData() : e2.initialData, n2 = t2 !== void 0, r2 = n2 ? typeof e2.initialDataUpdatedAt == "function" ? e2.initialDataUpdatedAt() : e2.initialDataUpdatedAt : 0;
  return {
    data: t2,
    dataUpdateCount: 0,
    dataUpdatedAt: n2 ? r2 ?? Date.now() : 0,
    error: null,
    errorUpdateCount: 0,
    errorUpdatedAt: 0,
    fetchFailureCount: 0,
    fetchFailureReason: null,
    fetchMeta: null,
    isInvalidated: !1,
    status: n2 ? "success" : "pending",
    fetchStatus: "idle"
  };
}
var Qs = class extends cs {
  constructor(e2, t2) {
    super(), this.options = t2, this.#d = e2, this.#y = null, this.#v = Ls(), this.bindMethods(), this.setOptions(t2);
  }
  #d;
  #b = void 0;
  #_ = void 0;
  #w = void 0;
  #x;
  #E;
  #v;
  #y;
  #C;
  #S;
  #R;
  #k;
  #A;
  #P;
  #O = /* @__PURE__ */ new Set();
  bindMethods() {
    this.refetch = this.refetch.bind(this);
  }
  onSubscribe() {
    this.listeners.size === 1 && (this.#b.addObserver(this), Js(this.#b, this.options) ? this.#T() : this.updateResult(), this.#j());
  }
  onUnsubscribe() {
    this.hasListeners() || this.destroy();
  }
  shouldFetchOnReconnect() {
    return ec(this.#b, this.options, this.options.refetchOnReconnect);
  }
  shouldFetchOnWindowFocus() {
    return ec(this.#b, this.options, this.options.refetchOnWindowFocus);
  }
  destroy() {
    this.listeners = /* @__PURE__ */ new Set(), this.#M(), this.#D(), this.#b.removeObserver(this);
  }
  setOptions(e2) {
    const t2 = this.options, n2 = this.#b;
    if (this.options = this.#d.defaultQueryOptions(e2), this.options.enabled !== void 0 && typeof this.options.enabled != "boolean" && typeof this.options.enabled != "function" && typeof ys(this.options.enabled, this.#b) != "boolean") throw new Error(
      "Expected enabled to be a boolean or a callback that returns a boolean"
    );
    this.#N(), this.#b.setOptions(this.options), t2._defaulted && !Ss(this.options, t2) && this.#d.getQueryCache().notify({
      type: "observerOptionsUpdated",
      query: this.#b,
      observer: this
    });
    const r2 = this.hasListeners();
    r2 && tc(this.#b, n2, this.options, t2) && this.#T(), this.updateResult(), !r2 || this.#b === n2 && ys(this.options.enabled, this.#b) === ys(t2.enabled, this.#b) && gs(this.options.staleTime, this.#b) === gs(t2.staleTime, this.#b) || this.#L();
    const o2 = this.#I();
    !r2 || this.#b === n2 && ys(this.options.enabled, this.#b) === ys(t2.enabled, this.#b) && o2 === this.#P || this.#$(o2);
  }
  getOptimisticResult(e2) {
    const t2 = this.#d.getQueryCache().build(this.#d, e2), n2 = this.createResult(t2, e2);
    return (function(e3, t3) {
      return !Ss(e3.getCurrentResult(), t3);
    })(this, n2) && (this.#w = n2, this.#E = this.options, this.#x = this.#b.state), n2;
  }
  getCurrentResult() {
    return this.#w;
  }
  trackResult(e2, t2) {
    return new Proxy(e2, {
      get: (e3, n2) => (this.trackProp(n2), t2?.(n2), n2 === "promise" && (this.trackProp("data"), this.options.experimental_prefetchInRender || this.#v.status !== "pending" || this.#v.reject(new Error(
        "experimental_prefetchInRender feature flag is not enabled"
      ))), Reflect.get(
        e3,
        n2
      ))
    });
  }
  trackProp(e2) {
    this.#O.add(e2);
  }
  getCurrentQuery() {
    return this.#b;
  }
  refetch({
    ...e2
  } = {}) {
    return this.fetch({
      ...e2
    });
  }
  fetchOptimistic(e2) {
    const t2 = this.#d.defaultQueryOptions(e2), n2 = this.#d.getQueryCache().build(this.#d, t2);
    return n2.fetch().then(() => this.createResult(n2, t2));
  }
  fetch(e2) {
    return this.#T({
      ...e2,
      cancelRefetch: e2.cancelRefetch ?? !0
    }).then(() => (this.updateResult(), this.#w));
  }
  #T(e2) {
    this.#N();
    let t2 = this.#b.fetch(this.options, e2);
    return e2?.throwOnError || (t2 = t2.catch(hs)), t2;
  }
  #L() {
    this.#M();
    const e2 = gs(this.options.staleTime, this.#b);
    if (Ns.isServer() || this.#w.isStale || !ps(e2)) return;
    const t2 = ms(this.#w.dataUpdatedAt, e2) + 1;
    this.#k = ds.setTimeout(() => {
      this.#w.isStale || this.updateResult();
    }, t2);
  }
  #I() {
    return (typeof this.options.refetchInterval == "function" ? this.options.refetchInterval(
      this.#b
    ) : this.options.refetchInterval) ?? !1;
  }
  #$(e2) {
    this.#D(), this.#P = e2, !Ns.isServer() && ys(this.options.enabled, this.#b) !== !1 && ps(
      this.#P
    ) && this.#P !== 0 && (this.#A = ds.setInterval(() => {
      (this.options.refetchIntervalInBackground || ls.isFocused()) && this.#T();
    }, this.#P));
  }
  #j() {
    this.#L(), this.#$(this.#I());
  }
  #M() {
    this.#k !== void 0 && (ds.clearTimeout(this.#k), this.#k = void 0);
  }
  #D() {
    this.#A !== void 0 && (ds.clearInterval(this.#A), this.#A = void 0);
  }
  createResult(e2, t2) {
    const n2 = this.#b, r2 = this.options, o2 = this.#w, i2 = this.#x, a2 = this.#E, s2 = e2 !== n2 ? e2.state : this.#_, {
      state: c2
    } = e2;
    let l2, u2 = {
      ...c2
    }, d2 = !1;
    if (t2._optimisticResults) {
      const o3 = this.hasListeners(), i3 = !o3 && Js(e2, t2), a3 = o3 && tc(e2, n2, t2, r2);
      (i3 || a3) && (u2 = {
        ...u2,
        ...qs(c2.data, e2.options)
      }), t2._optimisticResults === "isRestoring" && (u2.fetchStatus = "idle");
    }
    let {
      error: f2,
      errorUpdatedAt: h2,
      status: p2
    } = u2;
    l2 = u2.data;
    let m2 = !1;
    if (t2.placeholderData !== void 0 && l2 === void 0 && p2 === "pending") {
      let e3;
      o2?.isPlaceholderData && t2.placeholderData === a2?.placeholderData ? (e3 = o2.data, m2 = !0) : e3 = typeof t2.placeholderData == "function" ? t2.placeholderData(this.#R?.state.data, this.#R) : t2.placeholderData, e3 !== void 0 && (p2 = "success", l2 = Ps(o2?.data, e3, t2), d2 = !0);
    }
    if (t2.select && l2 !== void 0 && !m2)
      if (o2 && l2 === i2?.data && t2.select === this.#C) l2 = this.#S;
      else try {
        this.#C = t2.select, l2 = t2.select(l2), l2 = Ps(o2?.data, l2, t2), this.#S = l2, this.#y = null;
      } catch (x2) {
        this.#y = x2;
      }
    this.#y && (f2 = this.#y, l2 = this.#S, h2 = Date.now(), p2 = "error");
    const g2 = u2.fetchStatus === "fetching", y2 = p2 === "pending", v2 = p2 === "error", b2 = y2 && g2, _2 = l2 !== void 0, w2 = {
      status: p2,
      fetchStatus: u2.fetchStatus,
      isPending: y2,
      isSuccess: p2 === "success",
      isError: v2,
      isInitialLoading: b2,
      isLoading: b2,
      data: l2,
      dataUpdatedAt: u2.dataUpdatedAt,
      error: f2,
      errorUpdatedAt: h2,
      failureCount: u2.fetchFailureCount,
      failureReason: u2.fetchFailureReason,
      errorUpdateCount: u2.errorUpdateCount,
      isFetched: e2.isFetched(),
      isFetchedAfterMount: u2.dataUpdateCount > s2.dataUpdateCount || u2.errorUpdateCount > s2.errorUpdateCount,
      isFetching: g2,
      isRefetching: g2 && !y2,
      isLoadingError: v2 && !_2,
      isPaused: u2.fetchStatus === "paused",
      isPlaceholderData: d2,
      isRefetchError: v2 && _2,
      isStale: nc(e2, t2),
      refetch: this.refetch,
      promise: this.#v,
      isEnabled: ys(t2.enabled, e2) !== !1
    };
    if (this.options.experimental_prefetchInRender) {
      const t3 = w2.data !== void 0, r3 = w2.status === "error" && !t3, o3 = (e3) => {
        r3 ? e3.reject(w2.error) : t3 && e3.resolve(w2.data);
      }, i3 = () => {
        const e3 = this.#v = w2.promise = Ls();
        o3(e3);
      }, a3 = this.#v;
      switch (a3.status) {
        case "pending":
          e2.queryHash === n2.queryHash && o3(a3);
          break;
        case "fulfilled":
          (r3 || w2.data !== a3.value) && i3();
          break;
        case "rejected":
          r3 && w2.error === a3.reason || i3();
      }
    }
    return w2;
  }
  updateResult() {
    const e2 = this.#w, t2 = this.createResult(this.#b, this.options);
    this.#x = this.#b.state, this.#E = this.options, this.#x.data !== void 0 && (this.#R = this.#b), !Ss(t2, e2) && (this.#w = t2, this.#F({
      listeners: (() => {
        if (!e2) return !0;
        const {
          notifyOnChangeProps: t3
        } = this.options, n2 = typeof t3 == "function" ? t3() : t3;
        if (n2 === "all" || !n2 && !this.#O.size) return !0;
        const r2 = new Set(n2 ?? this.#O);
        return this.options.throwOnError && r2.add("error"), Object.keys(this.#w).some(
          (t4) => {
            const n3 = t4;
            return this.#w[n3] !== e2[n3] && r2.has(n3);
          }
        );
      })()
    }));
  }
  #N() {
    const e2 = this.#d.getQueryCache().build(this.#d, this.options);
    if (e2 === this.#b) return;
    const t2 = this.#b;
    this.#b = e2, this.#_ = e2.state, this.hasListeners() && (t2?.removeObserver(this), e2.addObserver(this));
  }
  onQueryUpdate() {
    this.updateResult(), this.hasListeners() && this.#j();
  }
  #F(e2) {
    $s.batch(() => {
      e2.listeners && this.listeners.forEach((e3) => {
        e3(this.#w);
      }), this.#d.getQueryCache().notify({
        query: this.#b,
        type: "observerResultsUpdated"
      });
    });
  }
};
function Js(e2, t2) {
  return (function(e3, t3) {
    return ys(t3.enabled, e3) !== !1 && e3.state.data === void 0 && !(e3.state.status === "error" && ys(t3.retryOnMount, e3) === !1);
  })(e2, t2) || e2.state.data !== void 0 && ec(e2, t2, t2.refetchOnMount);
}
function ec(e2, t2, n2) {
  if (ys(t2.enabled, e2) !== !1 && gs(t2.staleTime, e2) !== "static") {
    const r2 = typeof n2 == "function" ? n2(e2) : n2;
    return r2 === "always" || r2 !== !1 && nc(e2, t2);
  }
  return !1;
}
function tc(e2, t2, n2, r2) {
  return (e2 !== t2 || ys(r2.enabled, e2) === !1) && (!n2.suspense || e2.state.status !== "error") && nc(
    e2,
    n2
  );
}
function nc(e2, t2) {
  return ys(t2.enabled, e2) !== !1 && e2.isStaleByTime(gs(t2.staleTime, e2));
}
var rc = class extends Hs {
  #d;
  #V;
  #z;
  #f;
  constructor(e2) {
    super(), this.#d = e2.client, this.mutationId = e2.mutationId, this.#z = e2.mutationCache, this.#V = [], this.state = e2.state || {
      context: void 0,
      data: void 0,
      error: null,
      failureCount: 0,
      failureReason: null,
      isPaused: !1,
      status: "idle",
      variables: void 0,
      submittedAt: 0
    }, this.setOptions(e2.options), this.scheduleGc();
  }
  setOptions(e2) {
    this.options = e2, this.updateGcTime(this.options.gcTime);
  }
  get meta() {
    return this.options.meta;
  }
  addObserver(e2) {
    this.#V.includes(e2) || (this.#V.push(e2), this.clearGcTimeout(), this.#z.notify({
      type: "observerAdded",
      mutation: this,
      observer: e2
    }));
  }
  removeObserver(e2) {
    this.#V = this.#V.filter((t2) => t2 !== e2), this.scheduleGc(), this.#z.notify({
      type: "observerRemoved",
      mutation: this,
      observer: e2
    });
  }
  optionalRemove() {
    this.#V.length || (this.state.status === "pending" ? this.scheduleGc() : this.#z.remove(
      this
    ));
  }
  continue() {
    return this.#f?.continue() ?? this.execute(this.state.variables);
  }
  async execute(e2) {
    const t2 = () => {
      this.#m({
        type: "continue"
      });
    }, n2 = {
      client: this.#d,
      meta: this.options.meta,
      mutationKey: this.options.mutationKey
    };
    this.#f = Us({
      fn: () => this.options.mutationFn ? this.options.mutationFn(e2, n2) : Promise.reject(
        new Error("No mutationFn found")
      ),
      onFail: (e3, t3) => {
        this.#m({
          type: "failed",
          failureCount: e3,
          error: t3
        });
      },
      onPause: () => {
        this.#m({
          type: "pause"
        });
      },
      onContinue: t2,
      retry: this.options.retry ?? 0,
      retryDelay: this.options.retryDelay,
      networkMode: this.options.networkMode,
      canRun: () => this.#z.canRun(this)
    });
    const r2 = this.state.status === "pending", o2 = !this.#f.canStart();
    try {
      if (r2) t2();
      else {
        this.#m({
          type: "pending",
          variables: e2,
          isPaused: o2
        }), this.#z.config.onMutate && await this.#z.config.onMutate(e2, this, n2);
        const t3 = await this.options.onMutate?.(e2, n2);
        t3 !== this.state.context && this.#m({
          type: "pending",
          context: t3,
          variables: e2,
          isPaused: o2
        });
      }
      const i2 = await this.#f.start();
      return await this.#z.config.onSuccess?.(i2, e2, this.state.context, this, n2), await this.options.onSuccess?.(i2, e2, this.state.context, n2), await this.#z.config.onSettled?.(
        i2,
        null,
        this.state.variables,
        this.state.context,
        this,
        n2
      ), await this.options.onSettled?.(i2, null, e2, this.state.context, n2), this.#m({
        type: "success",
        data: i2
      }), i2;
    } catch (i2) {
      try {
        await this.#z.config.onError?.(i2, e2, this.state.context, this, n2);
      } catch (aI) {
        Promise.reject(aI);
      }
      try {
        await this.options.onError?.(i2, e2, this.state.context, n2);
      } catch (aI) {
        Promise.reject(aI);
      }
      try {
        await this.#z.config.onSettled?.(
          void 0,
          i2,
          this.state.variables,
          this.state.context,
          this,
          n2
        );
      } catch (aI) {
        Promise.reject(aI);
      }
      try {
        await this.options.onSettled?.(void 0, i2, e2, this.state.context, n2);
      } catch (aI) {
        Promise.reject(aI);
      }
      throw this.#m({
        type: "error",
        error: i2
      }), i2;
    } finally {
      this.#z.runNext(this);
    }
  }
  #m(e2) {
    this.state = ((t2) => {
      switch (e2.type) {
        case "failed":
          return {
            ...t2,
            failureCount: e2.failureCount,
            failureReason: e2.error
          };
        case "pause":
          return {
            ...t2,
            isPaused: !0
          };
        case "continue":
          return {
            ...t2,
            isPaused: !1
          };
        case "pending":
          return {
            ...t2,
            context: e2.context,
            data: void 0,
            failureCount: 0,
            failureReason: null,
            error: null,
            isPaused: e2.isPaused,
            status: "pending",
            variables: e2.variables,
            submittedAt: Date.now()
          };
        case "success":
          return {
            ...t2,
            data: e2.data,
            failureCount: 0,
            failureReason: null,
            error: null,
            status: "success",
            isPaused: !1
          };
        case "error":
          return {
            ...t2,
            data: void 0,
            error: e2.error,
            failureCount: t2.failureCount + 1,
            failureReason: e2.error,
            isPaused: !1,
            status: "error"
          };
      }
    })(this.state), $s.batch(() => {
      this.#V.forEach((t2) => {
        t2.onMutationUpdate(e2);
      }), this.#z.notify({
        mutation: this,
        type: "updated",
        action: e2
      });
    });
  }
};
function oc() {
  return {
    context: void 0,
    data: void 0,
    error: null,
    failureCount: 0,
    failureReason: null,
    isPaused: !1,
    status: "idle",
    variables: void 0,
    submittedAt: 0
  };
}
var ic = class extends cs {
  constructor(e2 = {}) {
    super(), this.config = e2, this.#B = /* @__PURE__ */ new Set(), this.#U = /* @__PURE__ */ new Map(), this.#H = 0;
  }
  #B;
  #U;
  #H;
  build(e2, t2, n2) {
    const r2 = new rc({
      client: e2,
      mutationCache: this,
      mutationId: ++this.#H,
      options: e2.defaultMutationOptions(t2),
      state: n2
    });
    return this.add(r2), r2;
  }
  add(e2) {
    this.#B.add(e2);
    const t2 = ac(e2);
    if (typeof t2 == "string") {
      const n2 = this.#U.get(t2);
      n2 ? n2.push(e2) : this.#U.set(t2, [e2]);
    }
    this.notify({
      type: "added",
      mutation: e2
    });
  }
  remove(e2) {
    if (this.#B.delete(e2)) {
      const t2 = ac(e2);
      if (typeof t2 == "string") {
        const n2 = this.#U.get(t2);
        if (n2)
          if (n2.length > 1) {
            const t3 = n2.indexOf(e2);
            t3 !== -1 && n2.splice(t3, 1);
          } else n2[0] === e2 && this.#U.delete(t2);
      }
    }
    this.notify({
      type: "removed",
      mutation: e2
    });
  }
  canRun(e2) {
    const t2 = ac(e2);
    if (typeof t2 == "string") {
      const n2 = this.#U.get(t2)?.find((e3) => e3.state.status === "pending");
      return !n2 || n2 === e2;
    }
    return !0;
  }
  runNext(e2) {
    const t2 = ac(e2);
    return typeof t2 == "string" ? this.#U.get(t2)?.find((t3) => t3 !== e2 && t3.state.isPaused)?.continue() ?? Promise.resolve() : Promise.resolve();
  }
  clear() {
    $s.batch(() => {
      this.#B.forEach((e2) => {
        this.notify({
          type: "removed",
          mutation: e2
        });
      }), this.#B.clear(), this.#U.clear();
    });
  }
  getAll() {
    return Array.from(this.#B);
  }
  find(e2) {
    const t2 = {
      exact: !0,
      ...e2
    };
    return this.getAll().find((e3) => bs(t2, e3));
  }
  findAll(e2 = {}) {
    return this.getAll().filter((t2) => bs(e2, t2));
  }
  notify(e2) {
    $s.batch(() => {
      this.listeners.forEach((t2) => {
        t2(e2);
      });
    });
  }
  resumePausedMutations() {
    const e2 = this.getAll().filter((e3) => e3.state.isPaused);
    return $s.batch(() => Promise.all(e2.map((e3) => e3.continue().catch(hs))));
  }
};
function ac(e2) {
  return e2.options.scope?.id;
}
var sc = class extends cs {
  constructor(e2 = {}) {
    super(), this.config = e2, this.#W = /* @__PURE__ */ new Map();
  }
  #W;
  build(e2, t2, n2) {
    const r2 = t2.queryKey, o2 = t2.queryHash ?? _s(r2, t2);
    let i2 = this.get(o2);
    return i2 || (i2 = new Gs({
      client: e2,
      queryKey: r2,
      queryHash: o2,
      options: e2.defaultQueryOptions(t2),
      state: n2,
      defaultOptions: e2.getQueryDefaults(r2)
    }), this.add(i2)), i2;
  }
  add(e2) {
    this.#W.has(e2.queryHash) || (this.#W.set(e2.queryHash, e2), this.notify({
      type: "added",
      query: e2
    }));
  }
  remove(e2) {
    const t2 = this.#W.get(e2.queryHash);
    t2 && (e2.destroy(), t2 === e2 && this.#W.delete(e2.queryHash), this.notify({
      type: "removed",
      query: e2
    }));
  }
  clear() {
    $s.batch(() => {
      this.getAll().forEach((e2) => {
        this.remove(e2);
      });
    });
  }
  get(e2) {
    return this.#W.get(e2);
  }
  getAll() {
    return [...this.#W.values()];
  }
  find(e2) {
    const t2 = {
      exact: !0,
      ...e2
    };
    return this.getAll().find((e3) => vs(t2, e3));
  }
  findAll(e2 = {}) {
    const t2 = this.getAll();
    return Object.keys(e2).length > 0 ? t2.filter((t3) => vs(e2, t3)) : t2;
  }
  notify(e2) {
    $s.batch(() => {
      this.listeners.forEach((t2) => {
        t2(e2);
      });
    });
  }
  onFocus() {
    $s.batch(() => {
      this.getAll().forEach((e2) => {
        e2.onFocus();
      });
    });
  }
  onOnline() {
    $s.batch(() => {
      this.getAll().forEach((e2) => {
        e2.onOnline();
      });
    });
  }
}, cc = Re.createContext(void 0), lc = (e2) => {
  const t2 = Re.useContext(cc);
  if (e2) return e2;
  if (!t2) throw new Error("No QueryClient set, use QueryClientProvider to set one");
  return t2;
}, uc = ({
  client: e2,
  children: t2
}) => (Re.useEffect(() => (e2.mount(), () => {
  e2.unmount();
}), [e2]), (0, Me.jsx)(cc.Provider, {
  value: e2,
  children: t2
})), dc = Re.createContext(!1);
dc.Provider;
var fc = Re.createContext(/* @__PURE__ */ (function() {
  let e2 = !1;
  return {
    clearReset: () => {
      e2 = !1;
    },
    reset: () => {
      e2 = !0;
    },
    isReset: () => e2
  };
})()), hc = (e2, t2, n2) => t2.fetchOptimistic(e2).catch(() => {
  n2.clearReset();
});
function pc(e2, t2, n2) {
  const r2 = Re.useContext(dc), o2 = Re.useContext(fc), i2 = lc(n2), a2 = i2.defaultQueryOptions(e2);
  i2.getDefaultOptions().queries?._experimental_beforeQuery?.(a2);
  const s2 = i2.getQueryCache().get(a2.queryHash), c2 = e2.subscribed !== !1;
  a2._optimisticResults = r2 ? "isRestoring" : c2 ? "optimistic" : void 0, ((e3) => {
    if (e3.suspense) {
      const n3 = (e4) => e4 === "static" ? e4 : Math.max(e4 ?? 1e3, 1e3), r3 = e3.staleTime;
      e3.staleTime = typeof r3 == "function" ? (...e4) => n3(r3(...e4)) : n3(r3), typeof e3.gcTime == "number" && (e3.gcTime = Math.max(e3.gcTime, 1e3));
    }
  })(a2), ((e3, t3, n3) => {
    const r3 = n3?.state.error && typeof e3.throwOnError == "function" ? Ds(e3.throwOnError, [
      n3.state.error,
      n3
    ]) : e3.throwOnError;
    (e3.suspense || e3.experimental_prefetchInRender || r3) && (t3.isReset() || (e3.retryOnMount = !1));
  })(a2, o2, s2), ((e3) => {
    Re.useEffect(() => {
      e3.clearReset();
    }, [e3]);
  })(o2);
  const l2 = !i2.getQueryCache().get(a2.queryHash), [u2] = Re.useState(() => new t2(i2, a2)), d2 = u2.getOptimisticResult(a2), f2 = !r2 && c2;
  if (Re.useSyncExternalStore(Re.useCallback((e3) => {
    const t3 = f2 ? u2.subscribe($s.batchCalls(e3)) : hs;
    return u2.updateResult(), t3;
  }, [u2, f2]), () => u2.getCurrentResult(), () => u2.getCurrentResult()), Re.useEffect(() => {
    u2.setOptions(a2);
  }, [a2, u2]), ((e3, t3) => e3?.suspense && t3.isPending)(a2, d2)) throw hc(a2, u2, o2);
  if ((({
    result: e3,
    errorResetBoundary: t3,
    throwOnError: n3,
    query: r3,
    suspense: o3
  }) => e3.isError && !t3.isReset() && !e3.isFetching && r3 && (o3 && e3.data === void 0 || Ds(n3, [
    e3.error,
    r3
  ])))({
    result: d2,
    errorResetBoundary: o2,
    throwOnError: a2.throwOnError,
    query: s2,
    suspense: a2.suspense
  })) throw d2.error;
  return i2.getDefaultOptions().queries?._experimental_afterQuery?.(a2, d2), a2.experimental_prefetchInRender && !Ns.isServer() && ((e3, t3) => e3.isLoading && e3.isFetching && !t3)(d2, r2) && (l2 ? hc(a2, u2, o2) : s2?.promise)?.catch(hs).finally(() => {
    u2.updateResult();
  }), a2.notifyOnChangeProps ? d2 : u2.trackResult(d2);
}
function mc(e2, t2) {
  return pc(e2, Qs, t2);
}
var gc = /(linux|x11)/i, yc = /(android|cros)/i, vc = "0|[1-9]\\d*", bc = `(?:\\d*[a-zA-Z-][a-zA-Z0-9-]*|${vc})`, _c = `(?:-(${bc}(?:\\.${bc})*))`, wc = "[a-zA-Z0-9-]+", xc = `(?:\\+${wc}(?:\\.${wc})*)`, Ec = new RegExp(`^v?(${vc})\\.(${vc})\\.(${vc})${_c}?${xc}?$`), Cc = `${vc}|x|X|\\*`, Sc = `v?(${Cc})(?:\\.(${Cc})(?:\\.(${Cc})${_c}?)?)?`, Rc = new RegExp(`^([<>]?=?|\\^|~>?)${Sc}$`), kc = new RegExp(`^${Sc} - ${Sc}$`), Ac = new RegExp(xc, "g"), Pc = /([<>]=?|=|\^|~>?) +(?=[\dvxX*])/g;
function Oc(e2, t2, n2, r2 = []) {
  return {
    major: e2,
    minor: t2,
    patch: n2,
    prerelease: r2,
    version: `${e2}.${t2}.${n2}${r2.length ? `-${r2.join(".")}` : ""}`
  };
}
function Tc({
  major: e2,
  minor: t2,
  patch: n2
}) {
  return e2 <= Number.MAX_SAFE_INTEGER && t2 <= Number.MAX_SAFE_INTEGER && n2 <= Number.MAX_SAFE_INTEGER;
}
function jc(e2) {
  return e2 ? e2.split(".").map((e3) => {
    if (/^\d+$/.test(e3)) {
      const t2 = Number(e3);
      if (t2 < Number.MAX_SAFE_INTEGER) return t2;
    }
    return e3;
  }) : [];
}
function Mc(e2, t2) {
  return e2 === t2 ? 0 : e2 < t2 ? -1 : 1;
}
function Dc(e2, t2) {
  if (typeof e2 == "number" && typeof t2 == "number") return Mc(e2, t2);
  const n2 = /^\d+$/.test(String(e2)), r2 = /^\d+$/.test(String(t2));
  return n2 && r2 ? Mc(Number(e2), Number(t2)) : n2 !== r2 ? n2 ? -1 : 1 : (function(e3, t3) {
    return e3 === t3 ? 0 : e3 < t3 ? -1 : 1;
  })(String(e2), String(t2));
}
function Nc(e2) {
  return !e2 || e2 === "x" || e2 === "X" || e2 === "*";
}
function Lc(e2) {
  return e2 ? [0] : [];
}
function Ic(e2, t2) {
  return [{
    operator: ">=",
    semver: e2
  }, {
    operator: "<",
    semver: t2
  }];
}
var $c = {
  operator: "<",
  semver: Oc(0, 0, 0, [0])
};
function Fc(e2, [t2, n2, r2, o2], i2) {
  if (Nc(t2)) return e2 === "<" || e2 === ">" ? [$c] : [];
  const a2 = Number(t2);
  if (!Nc(n2) && !Nc(r2)) return [{
    operator: e2,
    semver: Oc(a2, Number(n2), Number(r2), jc(o2))
  }];
  const s2 = Nc(n2), c2 = s2 ? 0 : Number(n2), l2 = s2 ? [a2 + 1, 0, 0] : [a2, c2 + 1, 0];
  switch (e2) {
    case "":
      return Ic(Oc(a2, c2, 0, Lc(i2)), Oc(...l2, [0]));
    case ">":
      return [{
        operator: ">=",
        semver: Oc(...l2, Lc(i2))
      }];
    case ">=":
      return [{
        operator: ">=",
        semver: Oc(a2, c2, 0, Lc(i2))
      }];
    case "<":
      return [{
        operator: "<",
        semver: Oc(a2, c2, 0, [0])
      }];
    case "<=":
      return [{
        operator: "<",
        semver: Oc(...l2, [0])
      }];
  }
}
function Vc([e2, t2, n2, r2]) {
  if (Nc(e2)) return [];
  const o2 = Number(e2);
  if (Nc(t2)) return Ic(Oc(o2, 0, 0), Oc(o2 + 1, 0, 0, [0]));
  const i2 = Number(t2);
  return Ic(Nc(n2) ? Oc(o2, i2, 0) : Oc(o2, i2, Number(n2), jc(r2)), Oc(o2, i2 + 1, 0, [0]));
}
function zc([e2, t2, n2, r2], o2) {
  if (Nc(e2)) return [];
  const i2 = Number(e2);
  if (Nc(t2)) return Ic(Oc(i2, 0, 0, Lc(o2)), Oc(i2 + 1, 0, 0, [0]));
  const a2 = Number(t2);
  if (Nc(n2)) return Ic(Oc(i2, a2, 0, Lc(o2)), i2 === 0 ? Oc(i2, a2 + 1, 0, [0]) : Oc(i2 + 1, 0, 0, [0]));
  const s2 = Number(n2);
  return i2 !== 0 ? Ic(Oc(i2, a2, s2, jc(r2)), Oc(i2 + 1, 0, 0, [0])) : Ic(
    Oc(i2, a2, s2, r2 ? jc(r2) : Lc(o2)),
    a2 === 0 ? Oc(i2, a2, s2 + 1, [0]) : Oc(i2, a2 + 1, 0, [0])
  );
}
function Bc(e2, t2) {
  const n2 = kc.exec(e2);
  if (n2) return (function(e3, t3, n3) {
    const [r3, o2, i2, a2] = e3;
    return [...!n3 || Nc(o2) || Nc(i2) || a2 ? Fc(">=", e3, n3) : [{
      operator: ">=",
      semver: Oc(Number(r3), Number(o2), Number(i2), [0])
    }], ...Fc("<=", t3, n3)];
  })([n2[1], n2[2], n2[3], n2[4]], [n2[5], n2[6], n2[7], n2[8]], t2);
  const r2 = [];
  for (const o2 of e2.replace(Pc, "$1").split(" ")) {
    if (o2 === "") continue;
    const e3 = Rc.exec(o2);
    if (!e3) return null;
    const n3 = e3[1], i2 = [e3[2], e3[3], e3[4], e3[5]];
    switch (n3) {
      case "^":
        r2.push(...zc(i2, t2));
        break;
      case "~":
      case "~>":
        r2.push(...Vc(i2));
        break;
      case ">":
      case ">=":
      case "<":
      case "<=":
        r2.push(...Fc(n3, i2, t2));
        break;
      default:
        r2.push(...Fc("", i2, t2));
    }
  }
  return r2;
}
function Uc(e2, t2) {
  const n2 = Bc(e2.replace(Ac, ""), t2);
  return n2 && n2.every(({
    semver: e3
  }) => Tc(e3)) ? n2.filter((e3) => !(function({
    operator: e4,
    semver: t3
  }, n3) {
    return e4 === ">=" && t3.version === (n3 ? "0.0.0-0" : "0.0.0");
  })(e3, t2)) : null;
}
function Hc({
  operator: e2,
  semver: t2
}, n2) {
  const r2 = (function(e3, t3) {
    const n3 = Dc(e3.major, t3.major) || Dc(e3.minor, t3.minor) || Dc(e3.patch, t3.patch);
    if (n3 !== 0) return n3;
    if (e3.prerelease.length && !t3.prerelease.length) return -1;
    if (!e3.prerelease.length && t3.prerelease.length) return 1;
    const r3 = Math.max(e3.prerelease.length, t3.prerelease.length);
    for (let o2 = 0; o2 < r3; o2++) {
      const n4 = e3.prerelease[o2], r4 = t3.prerelease[o2];
      if (n4 === void 0) return -1;
      if (r4 === void 0) return 1;
      if (n4 !== r4) return Dc(n4, r4);
    }
    return 0;
  })(n2, t2);
  switch (e2) {
    case "":
      return r2 === 0;
    case ">":
      return r2 > 0;
    case ">=":
      return r2 >= 0;
    case "<":
      return r2 < 0;
    case "<=":
      return r2 <= 0;
  }
}
function Wc(e2, t2, n2 = {}) {
  const r2 = n2.includePrerelease === !0, o2 = (function(e3) {
    if (typeof e3 != "string" || e3.length > 256) return null;
    const t3 = Ec.exec(e3.trim());
    if (!t3) return null;
    const n3 = Oc(Number(t3[1]), Number(t3[2]), Number(t3[3]), jc(t3[4]));
    return Tc(n3) ? n3 : null;
  })(e2);
  if (!o2 || typeof t2 != "string") return !1;
  const i2 = (function(e3, t3) {
    const n3 = [];
    for (const o3 of e3.trim().replace(/\s+/g, " ").split("||")) {
      const e4 = Uc(o3.trim(), t3);
      if (!e4) return null;
      n3.push(e4);
    }
    const r3 = n3.find((e4) => e4.length === 0);
    return r3 ? [r3] : n3;
  })(t2, r2);
  return !!i2 && i2.some((e3) => (function(e4, t3, n3) {
    return !!e4.every((e5) => Hc(e5, t3)) && (!(t3.prerelease.length && !n3) || e4.some(({
      semver: e5
    }) => e5.prerelease.length > 0 && e5.major === t3.major && e5.minor === t3.minor && e5.patch === t3.patch));
  })(e3, o2, r2));
}
var Kc = /* @__PURE__ */ new Map();
function Xc(e2, {
  version: t2,
  platform: n2
} = {}) {
  const r2 = (function(e3) {
    return (function(e4) {
      const t3 = e4.match(/claude(nest|gov)?\/([^ ]+)/i);
      if (!t3) return null;
      const n3 = t3[1]?.toLowerCase();
      return {
        version: t3[2],
        variant: n3 === "nest" ? "nest" : n3 === "gov" ? "gov" : "prod"
      };
    })(e3)?.version ?? null;
  })(e2);
  if (!r2) return !1;
  const o2 = e2.toLowerCase(), i2 = !t2 || (function(e3, t3) {
    const n3 = `${e3}\0${t3}`, r3 = Kc.get(n3);
    if (r3 !== void 0) return r3;
    const o3 = Wc(e3, t3, {
      includePrerelease: !0
    });
    return Kc.set(n3, o3), o3;
  })(r2, t2), a2 = !n2 || n2 === "mac" && o2.includes("macintosh") || n2 === "windows" && o2.includes("windows") || n2 === "linux" && (function(e3) {
    return gc.test(e3) && !yc.test(e3);
  })(e2);
  return i2 && a2 && (typeof window > "u" || !!window.claudeAppBindings);
}
var Gc = a((e2) => {
  function t2(e3) {
    if (typeof WeakMap != "function") return null;
    var n2 = /* @__PURE__ */ new WeakMap(), r2 = /* @__PURE__ */ new WeakMap();
    return (t2 = function(e4) {
      return e4 ? r2 : n2;
    })(e3);
  }
  e2._ = function(e3, n2) {
    if (!n2 && e3 && e3.__esModule) return e3;
    if (e3 === null || typeof e3 != "object" && typeof e3 != "function") return {
      default: e3
    };
    var r2 = t2(n2);
    if (r2 && r2.has(e3)) return r2.get(e3);
    var o2 = {
      __proto__: null
    }, i2 = Object.defineProperty && Object.getOwnPropertyDescriptor;
    for (var a2 in e3)
      if (a2 !== "default" && Object.prototype.hasOwnProperty.call(e3, a2)) {
        var s2 = i2 ? Object.getOwnPropertyDescriptor(e3, a2) : null;
        s2 && (s2.get || s2.set) ? Object.defineProperty(o2, a2, s2) : o2[a2] = e3[a2];
      }
    return o2.default = e3, r2 && r2.set(e3, o2), o2;
  };
}), qc = a((e2) => {
  e2._ = function(e3) {
    return e3 && e3.__esModule ? e3 : {
      default: e3
    };
  };
}), Zc = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    AppRouterContext: function() {
      return r2;
    },
    GlobalLayoutRouterContext: function() {
      return a2;
    },
    LayoutRouterContext: function() {
      return o2;
    },
    MissingSlotContext: function() {
      return c2;
    },
    TemplateContext: function() {
      return s2;
    }
  });
  var n2 = qc()._(i()), r2 = n2.default.createContext(null), o2 = n2.default.createContext(null), a2 = n2.default.createContext(null), s2 = n2.default.createContext(null), c2 = n2.default.createContext(/* @__PURE__ */ new Set());
}), Yc = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "ReadonlyURLSearchParams", {
    enumerable: !0,
    get: function() {
      return r2;
    }
  });
  var n2 = class extends Error {
    constructor() {
      super(
        "Method unavailable on `ReadonlyURLSearchParams`. Read more: https://nextjs.org/docs/app/api-reference/functions/use-search-params#updating-searchparams"
      ), Object.defineProperty(this, "__NEXT_ERROR_CODE", {
        value: "E1174",
        enumerable: !1,
        configurable: !0
      });
    }
  }, r2 = class extends URLSearchParams {
    append() {
      throw new n2();
    }
    delete() {
      throw new n2();
    }
    set() {
      throw new n2();
    }
    sort() {
      throw new n2();
    }
  };
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Qc = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    NavigationPromisesContext: function() {
      return c2;
    },
    PathParamsContext: function() {
      return s2;
    },
    PathnameContext: function() {
      return a2;
    },
    ReadonlyURLSearchParams: function() {
      return r2.ReadonlyURLSearchParams;
    },
    SearchParamsContext: function() {
      return o2;
    },
    createDevToolsInstrumentedPromise: function() {
      return l2;
    }
  });
  var n2 = i(), r2 = Yc(), o2 = (0, n2.createContext)(null), a2 = (0, n2.createContext)(null), s2 = (0, n2.createContext)(null), c2 = (0, n2.createContext)(null);
  function l2(e3, t3) {
    const n3 = Promise.resolve(t3);
    return n3.status = "fulfilled", n3.value = t3, n3.displayName = `${e3} (SSR)`, n3;
  }
}), Jc = a((e2, t2) => {
  function n2(e3) {
    return Array.isArray(e3) ? e3[1] : e3;
  }
  function r2(e3) {
    return e3[0] === "(" && e3.endsWith(")");
  }
  function o2(e3) {
    return e3.startsWith("@") && e3 !== "@children";
  }
  function i2(e3, t3) {
    if (e3.includes(c2)) {
      const e4 = JSON.stringify(t3);
      return e4 !== "{}" ? c2 + "?" + e4 : c2;
    }
    return e3;
  }
  function a2(e3, t3) {
    if (!e3 || e3.length === 0) return null;
    const n3 = t3 === "children" ? e3[0] : e3[e3.length - 1];
    return n3 === l2 ? null : n3;
  }
  function s2(e3, t3, r3 = !0, o3 = []) {
    let i3;
    if (r3) i3 = e3[1][t3];
    else {
      const t4 = e3[1];
      i3 = t4.children ?? Object.values(t4)[0];
    }
    if (!i3) return o3;
    let a3 = n2(i3[0]);
    return !a3 || a3.startsWith(c2) ? o3 : (o3.push(a3), s2(i3, t3, !1, o3));
  }
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    DEFAULT_SEGMENT_KEY: function() {
      return l2;
    },
    NOT_FOUND_SEGMENT_KEY: function() {
      return u2;
    },
    PAGE_SEGMENT_KEY: function() {
      return c2;
    },
    addSearchParamsIfPageSegment: function() {
      return i2;
    },
    computeSelectedLayoutSegment: function() {
      return a2;
    },
    getSegmentValue: function() {
      return n2;
    },
    getSelectedLayoutSegmentPath: function() {
      return s2;
    },
    isGroupSegment: function() {
      return r2;
    },
    isParallelRouteSegment: function() {
      return o2;
    }
  });
  var c2 = "__PAGE__", l2 = "__DEFAULT__", u2 = "/_not-found";
}), el = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    DynamicServerError: function() {
      return r2;
    },
    isDynamicServerError: function() {
      return o2;
    }
  });
  var n2 = "DYNAMIC_SERVER_USAGE", r2 = class extends Error {
    constructor(e3) {
      super(`Dynamic server usage: ${e3}`), this.description = e3, this.digest = n2;
    }
  };
  function o2(e3) {
    return typeof e3 == "object" && e3 !== null && "digest" in e3 && typeof e3.digest == "string" && e3.digest === n2;
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), tl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    StaticGenBailoutError: function() {
      return r2;
    },
    isStaticGenBailoutError: function() {
      return o2;
    }
  });
  var n2 = "NEXT_STATIC_GEN_BAILOUT", r2 = class extends Error {
    constructor(...e3) {
      super(...e3), this.code = n2;
    }
  };
  function o2(e3) {
    return typeof e3 == "object" && e3 !== null && "code" in e3 && e3.code === n2;
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), nl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    bindSnapshot: function() {
      return a2;
    },
    createAsyncLocalStorage: function() {
      return i2;
    },
    createSnapshot: function() {
      return s2;
    }
  });
  var n2 = Object.defineProperty(
    new Error(
      "Invariant: AsyncLocalStorage accessed in runtime where it is not available"
    ),
    "__NEXT_ERROR_CODE",
    {
      value: "E504",
      enumerable: !1,
      configurable: !0
    }
  ), r2 = class {
    disable() {
      throw n2;
    }
    getStore() {
    }
    run() {
      throw n2;
    }
    exit() {
      throw n2;
    }
    enterWith() {
      throw n2;
    }
    static bind(e3) {
      return e3;
    }
  }, o2 = typeof globalThis < "u" && globalThis.AsyncLocalStorage;
  function i2() {
    return o2 ? new o2() : new r2();
  }
  function a2(e3) {
    return o2 ? o2.bind(e3) : r2.bind(e3);
  }
  function s2() {
    return o2 ? o2.snapshot() : function(e3, ...t3) {
      return e3(...t3);
    };
  }
}), rl = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "workUnitAsyncStorageInstance", {
    enumerable: !0,
    get: function() {
      return t2;
    }
  });
  var t2 = (0, nl().createAsyncLocalStorage)();
}), ol = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "InvariantError", {
    enumerable: !0,
    get: function() {
      return t2;
    }
  });
  var t2 = class extends Error {
    constructor(e3, t3) {
      super(`Invariant: ${e3.endsWith(".") ? e3 : e3 + "."} This is a bug in Next.js.`, t3), Object.defineProperty(
        this,
        "__NEXT_ERROR_CODE",
        {
          value: "E1179",
          enumerable: !1,
          configurable: !0
        }
      ), this.name = "InvariantError";
    }
  };
}), il = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    getCacheSignal: function() {
      return f2;
    },
    getDraftModeProviderForCacheScope: function() {
      return u2;
    },
    getHmrRefreshHash: function() {
      return s2;
    },
    getResumeDataCache: function() {
      return a2;
    },
    getServerComponentsHmrCache: function() {
      return l2;
    },
    getStagedRenderingController: function() {
      return d2;
    },
    getVaryParamsAccumulator: function() {
      return h2;
    },
    isHmrRefresh: function() {
      return c2;
    },
    throwForMissingRequestStore: function() {
      return o2;
    },
    throwInvariantForMissingStore: function() {
      return i2;
    },
    workUnitAsyncStorage: function() {
      return n2.workUnitAsyncStorageInstance;
    }
  });
  var n2 = rl(), r2 = ol();
  function o2(e3) {
    throw Object.defineProperty(
      new Error(`\`${e3}\` was called outside a request scope. Read more: https://nextjs.org/docs/messages/next-dynamic-api-wrong-context`),
      "__NEXT_ERROR_CODE",
      {
        value: "E251",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function i2() {
    throw Object.defineProperty(new r2.InvariantError(
      "Expected workUnitAsyncStorage to have a store."
    ), "__NEXT_ERROR_CODE", {
      value: "E696",
      enumerable: !1,
      configurable: !0
    });
  }
  function a2(e3) {
    switch (e3.type) {
      case "request":
      case "prerender":
      case "prerender-runtime":
      case "prerender-client":
      case "validation-client":
      case "prerender-ppr":
        return e3.resumeDataCache;
      case "cache":
      case "private-cache":
      case "unstable-cache":
      case "prerender-legacy":
      case "generate-static-params":
        return null;
      default:
        return e3;
    }
  }
  function s2(e3) {
    if ({}.__NEXT_DEV_SERVER) switch (e3.type) {
      case "cache":
      case "private-cache":
      case "prerender":
      case "prerender-runtime":
      case "request":
        return e3.hmrRefreshHash;
    }
  }
  function c2(e3) {
    if ({}.__NEXT_DEV_SERVER) switch (e3.type) {
      case "cache":
      case "private-cache":
      case "request":
        return e3.isHmrRefresh ?? !1;
    }
    return !1;
  }
  function l2(e3) {
    if ({}.__NEXT_DEV_SERVER) switch (e3.type) {
      case "cache":
      case "private-cache":
      case "request":
        return e3.serverComponentsHmrCache;
    }
  }
  function u2(e3, t3) {
    if (e3.isDraftMode) switch (t3.type) {
      case "cache":
      case "private-cache":
      case "unstable-cache":
      case "prerender-runtime":
      case "request":
        return t3.draftMode;
    }
  }
  function d2(e3) {
    switch (e3.type) {
      case "request":
      case "prerender-runtime":
      case "prerender":
        return e3.stagedRendering ?? null;
      case "prerender-client":
      case "validation-client":
      case "prerender-ppr":
      case "prerender-legacy":
      case "cache":
      case "private-cache":
      case "unstable-cache":
      case "generate-static-params":
        return null;
      default:
        return e3;
    }
  }
  function f2(e3) {
    switch (e3.type) {
      case "prerender":
      case "prerender-client":
      case "validation-client":
      case "prerender-runtime":
        return e3.cacheSignal;
      case "request":
        if (e3.cacheSignal) return e3.cacheSignal;
      case "prerender-ppr":
      case "prerender-legacy":
      case "cache":
      case "private-cache":
      case "unstable-cache":
      case "generate-static-params":
        return null;
      default:
        return e3;
    }
  }
  function h2(e3) {
    switch (e3.type) {
      case "prerender":
      case "prerender-runtime":
      case "request":
        return e3.varyParamsAccumulator ?? null;
      default:
        return null;
    }
  }
}), al = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "workAsyncStorageInstance", {
    enumerable: !0,
    get: function() {
      return t2;
    }
  });
  var t2 = (0, nl().createAsyncLocalStorage)();
}), sl = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "workAsyncStorage", {
    enumerable: !0,
    get: function() {
      return t2.workAsyncStorageInstance;
    }
  });
  var t2 = al();
}), cl = a((e2) => {
  function t2() {
    let e3, t3;
    const n2 = new Promise((n3, r2) => {
      e3 = n3, t3 = r2;
    });
    return {
      resolve: e3,
      reject: t3,
      promise: n2
    };
  }
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "createPromiseWithResolvers", {
    enumerable: !0,
    get: function() {
      return t2;
    }
  });
}), ll = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    RENDER_STAGE_ADVANCE_ORDER: function() {
      return i2;
    },
    RenderStage: function() {
      return o2;
    },
    StagedRenderingController: function() {
      return l2;
    },
    SyncIOMode: function() {
      return c2;
    },
    getNextStage: function() {
      return a2;
    },
    isAdvanceableRenderStage: function() {
      return s2;
    }
  });
  var n2 = ol(), r2 = cl(), o2 = (function(e3) {
    return e3[e3.Before = 1] = "Before", e3[e3.ShellStatic = 11] = "ShellStatic", e3[e3.Static = 13] = "Static", e3[e3.ShellRuntime = 21] = "ShellRuntime", e3[e3.Runtime = 23] = "Runtime", e3[e3.Dynamic = 30] = "Dynamic", e3[e3.Abandoned = 40] = "Abandoned", e3;
  })({}), i2 = [11, 13, 21, 23, 30];
  function a2(e3) {
    return i2[i2.indexOf(e3) + 1];
  }
  function s2(e3) {
    return 1 < e3 && e3 <= 30;
  }
  var c2 = (function(e3) {
    return e3[e3.Untracked = 1] = "Untracked", e3[e3.AllowedInRuntimeOrDynamic = 2] = "AllowedInRuntimeOrDynamic", e3[e3.AllowedInDynamic = 3] = "AllowedInDynamic", e3;
  })({}), l2 = class {
    constructor({
      abortSignal: e3,
      abandonController: t3,
      syncIO: n3,
      finalStage: r3
    }) {
      this.currentStage = 1, this.syncInterruptReason = null, this.triggers = {
        11: d2(),
        13: d2(),
        21: d2(),
        23: d2(),
        30: d2()
      }, this.abortSignal = e3, this.abandonController = t3, this.syncIOMode = n3, this.finalStage = r3, e3 && e3.addEventListener("abort", () => {
        const {
          reason: t4
        } = e3;
        for (const e4 of Object.values(this.triggers)) f2(e4, t4);
      }, {
        once: !0
      }), t3 && t3.signal.addEventListener("abort", () => {
        this.abandonRender();
      }, {
        once: !0
      });
    }
    onStage(e3, t3) {
      var n3, r3;
      n3 = this.triggers[e3], r3 = t3, n3.state === "pending" ? n3._listeners.push(r3) : r3();
    }
    shouldTrackSyncInterrupt() {
      if (this.syncIOMode === 1) return !1;
      switch (this.currentStage) {
        case 1:
          return !1;
        case 11:
        case 13:
          return !0;
        case 21:
        case 23:
          switch (this.syncIOMode) {
            case 2:
              return !1;
            case 3:
              return !0;
          }
        case 30:
        case 40:
          return !1;
        default:
          return this.currentStage, !1;
      }
    }
    syncInterruptCurrentStageWithReason(e3) {
      const {
        currentStage: t3
      } = this;
      if (t3 !== 1 && t3 !== 30 && t3 !== 40)
        if (this.abandonController) this.abandonController.abort();
        else {
          if (this.abortSignal) return this.syncInterruptReason = e3, void (this.currentStage = 40);
          this.syncInterruptReason = e3, this.advanceStage(30);
        }
    }
    getSyncInterruptReason() {
      return this.syncInterruptReason;
    }
    getStageEndTime(e3) {
      return this.triggers[a2(e3)].triggeredAt ?? 1 / 0;
    }
    abandonRender() {
      const {
        currentStage: e3
      } = this;
      if (e3 === 1) throw Object.defineProperty(
        new n2.InvariantError(
          "A render that hasn't started yet cannot be abandoned"
        ),
        "__NEXT_ERROR_CODE",
        {
          value: "E1300",
          enumerable: !1,
          configurable: !0
        }
      );
      if (e3 === 30 || e3 === 40) return;
      const t3 = i2.indexOf(e3) + 1, r3 = i2.indexOf(30);
      for (let n3 = t3; n3 < r3; n3++) this.resolveStage(i2[n3]);
      this.currentStage = 40;
    }
    advanceStage(e3) {
      if (this.finalStage !== null && e3 > this.finalStage) throw Object.defineProperty(new n2.InvariantError(`Attempted to advance to stage ${o2[e3]} but the render is limited to ${o2[this.finalStage]}`), "__NEXT_ERROR_CODE", {
        value: "E1302",
        enumerable: !1,
        configurable: !0
      });
      const {
        currentStage: t3
      } = this;
      if (t3 === 30 || t3 === 40 || e3 <= t3) return;
      this.currentStage = e3;
      const r3 = t3 === 1 ? 0 : i2.indexOf(t3) + 1, a3 = i2.indexOf(e3);
      for (let n3 = r3; n3 <= a3; n3++) this.resolveStage(i2[n3]);
    }
    resolveStage(e3) {
      (function(e4) {
        if (e4.state === "pending") {
          e4.state = "triggered", e4.triggeredAt = performance.now() + performance.timeOrigin;
          try {
            const {
              _listeners: t3
            } = e4;
            for (let e5 = 0; e5 < t3.length; e5++) t3[e5]();
            t3.length = 0;
          } finally {
            e4._resolvePromise();
          }
        }
      })(this.triggers[e3]);
    }
    getStagePromise(e3) {
      return this.triggers[e3].promise;
    }
    waitForStage(e3) {
      return this.getStagePromise(e3);
    }
    delayUntilStage(e3, t3, n3) {
      const r3 = this.getStagePromise(e3).then(() => n3);
      return this.abortSignal && r3.catch(u2), r3;
    }
  };
  function u2() {
  }
  function d2() {
    const {
      promise: e3,
      resolve: t3,
      reject: n3
    } = (0, r2.createPromiseWithResolvers)();
    return {
      state: "pending",
      triggeredAt: null,
      promise: e3,
      _listeners: [],
      _resolvePromise: t3,
      _rejectPromise: n3
    };
  }
  function f2(e3, t3) {
    e3.state === "pending" && (e3.state = "cancelled", e3._listeners.length = 0, e3.promise.catch(
      u2
    ), e3._rejectPromise(t3));
  }
}), ul = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    getClientReact: function() {
      return o2;
    },
    getServerReact: function() {
      return s2;
    },
    registerClientReact: function() {
      return r2;
    },
    registerServerReact: function() {
      return a2;
    }
  });
  var n2 = null;
  function r2(e3) {
    n2 = e3;
  }
  function o2() {
    return n2;
  }
  var i2 = null;
  function a2(e3) {
    i2 = e3;
  }
  function s2() {
    return i2;
  }
}), dl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    ClientHookDynamicError: function() {
      return s2;
    },
    RENDER_STAGES_BY_DATA_KIND: function() {
      return E2;
    },
    applyOwnerStack: function() {
      return C2;
    },
    isClientHookDynamicError: function() {
      return c2;
    },
    isHangingPromiseRejectionError: function() {
      return r2;
    },
    makeClientHookHangingPromise: function() {
      return v2;
    },
    makeDevtoolsIOAwarePromise: function() {
      return x2;
    },
    makeDynamicHangingPromise: function() {
      return u2;
    },
    makeFallbackParamsHangingPromise: function() {
      return h2;
    },
    makePromiseFromTrigger: function() {
      return w2;
    },
    makeRuntimeHangingPromise: function() {
      return f2;
    },
    makeStageHangingPromise: function() {
      return p2;
    },
    makeUntrackedHangingPromise: function() {
      return d2;
    },
    trackFallbackParamsAccessed: function() {
      return g2;
    },
    trackRuntimeDataAccessed: function() {
      return m2;
    }
  });
  var n2 = ll();
  function r2(e3) {
    return typeof e3 == "object" && e3 !== null && "digest" in e3 && e3.digest === o2;
  }
  il(), ul();
  var o2 = "HANGING_PROMISE_REJECTION", i2 = class extends Error {
    constructor(e3, t3) {
      super(`During prerendering, ${t3} rejects when the prerender is complete. Typically these errors are handled by React but if you move ${t3} to a different context by using \`setTimeout\`, \`after\`, or similar functions you may observe this error and you should handle it in that context. This occurred at route "${e3}".`), this.route = e3, this.expression = t3, this.digest = o2;
    }
  }, a2 = "CLIENT_HOOK_DYNAMIC", s2 = class extends Error {
    constructor(e3, t3) {
      super(`Route "${e3}": Next.js encountered URL data \`${t3}\` in a Client Component outside of \`<Suspense>\`.

This blocks prerendering because the value is only available at runtime.

Ways to fix this:
  - [stream] Wrap the component in \`<Suspense fallback={...}>\` so the hook value streams in after prerendering
  - [block] Set \`export const instant = false\` to allow a blocking route

Learn more: https://nextjs.org/docs/messages/blocking-prerender-client-hook`), this.digest = a2, Object.defineProperty(
        this,
        "__NEXT_ERROR_CODE",
        {
          value: "E1433",
          enumerable: !1,
          configurable: !0
        }
      );
    }
  };
  function c2(e3) {
    return typeof e3 == "object" && e3 !== null && "digest" in e3 && e3.digest === a2;
  }
  var l2 = /* @__PURE__ */ new WeakMap();
  function u2(e3, t3, n3) {
    return b2(e3, new i2(t3, n3));
  }
  function d2(e3, t3, n3) {
    return b2(e3, new i2(t3, n3));
  }
  function f2(e3, t3, n3, r3) {
    return r3 !== null && m2(r3), b2(e3, new i2(t3, n3));
  }
  function h2(e3, t3, n3, r3) {
    return r3 !== null && g2(r3), b2(e3, new i2(t3, n3));
  }
  function p2(e3, t3, n3, r3) {
    return m2(r3), b2(e3, new i2(t3, n3));
  }
  function m2(e3) {
    y2(e3, !1);
  }
  function g2(e3) {
    y2(e3, !0);
  }
  function y2(e3, t3) {
    if (e3.type === "prerender") {
      var n3;
      (n3 = e3.runtimeDataAccessed) == null || n3.resolve(!0);
      const r3 = e3.shouldAttemptStaticPrefetch;
      r3 === null || t3 && e3.isFallbackUpgradeable || (r3.current = !1);
    }
  }
  function v2(e3, t3) {
    return b2(e3, t3);
  }
  function b2(e3, t3) {
    if (e3.aborted) return Promise.reject(t3);
    {
      const n3 = new Promise((n4, r3) => {
        const o3 = r3.bind(null, t3);
        let i3 = l2.get(e3);
        if (i3) i3.push(o3);
        else {
          const t4 = [o3];
          l2.set(e3, t4), e3.addEventListener("abort", () => {
            for (let e4 = 0; e4 < t4.length; e4++) t4[e4]();
          }, {
            once: !0
          });
        }
      });
      return n3.catch(_2), n3;
    }
  }
  function _2() {
  }
  function w2(e3, t3) {
    const n3 = e3.then(() => t3);
    return n3.catch(_2), n3;
  }
  function x2(e3, t3, n3) {
    return t3.stagedRendering ? t3.stagedRendering.delayUntilStage(n3, void 0, e3) : new Promise(
      (t4) => {
        setTimeout(() => {
          t4(e3);
        }, 0);
      }
    );
  }
  var E2 = {
    sessionData: n2.RenderStage.ShellRuntime,
    staticLinkData: n2.RenderStage.Static,
    runtimeLinkData: n2.RenderStage.Runtime
  };
  function C2(e3) {
    return e3;
  }
}), fl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    METADATA_BOUNDARY_NAME: function() {
      return n2;
    },
    OUTLET_BOUNDARY_NAME: function() {
      return o2;
    },
    ROOT_LAYOUT_BOUNDARY_NAME: function() {
      return i2;
    },
    VIEWPORT_BOUNDARY_NAME: function() {
      return r2;
    }
  });
  var n2 = "__next_metadata_boundary__", r2 = "__next_viewport_boundary__", o2 = "__next_outlet_boundary__", i2 = "__next_root_layout_boundary__";
}), hl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    atLeastOneTask: function() {
      return o2;
    },
    scheduleImmediate: function() {
      return r2;
    },
    scheduleOnNextTick: function() {
      return n2;
    },
    waitAtLeastOneReactRenderTask: function() {
      return i2;
    }
  });
  var n2 = (e3) => {
    Promise.resolve().then(() => {
      ({}).NEXT_RUNTIME === "edge" ? setTimeout(e3, 0) : process.nextTick(e3);
    });
  }, r2 = (e3) => {
    ({}).NEXT_RUNTIME === "edge" ? setTimeout(e3, 0) : setImmediate(e3);
  };
  function o2() {
    return new Promise((e3) => r2(e3));
  }
  function i2() {
    return new Promise({}.NEXT_RUNTIME === "edge" ? (e3) => setTimeout(e3, 0) : (e3) => setImmediate(
      e3
    ));
  }
}), pl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    BailoutToCSRError: function() {
      return r2;
    },
    isBailoutToCSRError: function() {
      return o2;
    }
  });
  var n2 = "BAILOUT_TO_CLIENT_SIDE_RENDERING", r2 = class extends Error {
    constructor(e3) {
      super(`Bail out to client-side rendering: ${e3}`), this.reason = e3, this.digest = n2;
    }
  };
  function o2(e3) {
    return typeof e3 == "object" && e3 !== null && "digest" in e3 && e3.digest === n2;
  }
}), ml = a((e2, t2) => {
  function n2(e3) {
    return Object.defineProperty(
      new Error(`Route "${e3}": Next.js encountered runtime data during prerendering.

\`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

Ways to fix this:
  - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
  - [block] Set \`export const instant = false\` to allow a blocking route

Learn more: https://nextjs.org/docs/messages/blocking-prerender-runtime`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1427",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function r2(e3) {
    return Object.defineProperty(
      new Error(`Route "${e3}": Next.js encountered uncached data during prerendering.

\`fetch(...)\` or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

Ways to fix this:
  - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
  - [cache] Cache the data access with \`"use cache"\` (does not apply to \`connection()\`)
  - [block] Set \`export const instant = false\` to allow a blocking route

Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1440",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function o2(e3) {
    return Object.defineProperty(
      new Error(`Route "${e3}": Next.js encountered runtime data during prerendering or a navigation.

\`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

Ways to fix this:
  - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
  - [block] Set \`export const instant = false\` to allow a blocking route

Learn more: https://nextjs.org/docs/messages/blocking-prerender-runtime`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1430",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function i2(e3) {
    return Object.defineProperty(
      new Error(`Route "${e3}": Next.js encountered URL data during prerendering or a navigation.

\`params\` or \`searchParams\` accessed outside of \`<Suspense>\` may prevent the navigation from being instant, leading to a slower user experience.

Ways to fix this:
  - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
  - [block] Set \`export const instant = false\` to allow a blocking route

Learn more: https://nextjs.org/docs/messages/instant-shell-url-data`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1439",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function a2(e3) {
    return Object.defineProperty(
      new Error(`Route "${e3}": Next.js encountered uncached data during prerendering or a navigation.

\`fetch(...)\` or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

Ways to fix this:
  - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
  - [cache] Cache the data access with \`"use cache"\` (does not apply to \`connection()\`)
  - [block] Set \`export const instant = false\` to allow a blocking route

Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1437",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function s2(e3) {
    return Object.defineProperty(
      new Error(`Route "${e3}": Next.js encountered uncached or runtime data during prerendering.

\`fetch(...)\`, \`cookies()\`, \`headers()\`, \`params\`, \`searchParams\`, or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

Ways to fix this:
  - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
  - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
  - [block] Set \`export const instant = false\` to allow a blocking route

Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1428",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function c2(e3) {
    return Object.defineProperty(
      new Error(`Route "${e3}": Next.js encountered URL data in \`generateMetadata()\`.

This route's metadata is blocked, but the rest of its content can be prefetched. \`params\` or \`searchParams\` accessed in \`generateMetadata()\` prevent it from being prefetched.

Ways to fix this:
  - [static] Use a static metadata export instead of \`generateMetadata()\`
  - [dynamic] Render a marker component that calls \`await connection()\` inside \`<Suspense>\` on the page

Learn more: https://nextjs.org/docs/messages/blocking-prerender-metadata-runtime`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1429",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function l2(e3) {
    return Object.defineProperty(
      new Error(`Route "${e3}": Next.js encountered runtime data in \`generateMetadata()\`.

This route's metadata is blocked, but the rest of its content can be prerendered. \`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` accessed in \`generateMetadata()\` cause it to run dynamically.

Ways to fix this:
  - [static] Use a static metadata export instead of \`generateMetadata()\`
  - [dynamic] Render a marker component that calls \`await connection()\` inside \`<Suspense>\` on the page

Learn more: https://nextjs.org/docs/messages/blocking-prerender-metadata-runtime`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1423",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function u2(e3) {
    return Object.defineProperty(
      new Error(`Route "${e3}": Next.js encountered uncached data in \`generateMetadata()\`.

This route's metadata is blocked, but the rest of its content can be prerendered. \`fetch(...)\` or \`connection()\` accessed in \`generateMetadata()\` cause it to run dynamically.

Ways to fix this:
  - [cache] Cache the metadata with \`"use cache"\` in \`generateMetadata()\` (does not apply to \`connection()\`)
  - [dynamic] Render a marker component that calls \`await connection()\` inside \`<Suspense>\` on the page

Learn more: https://nextjs.org/docs/messages/blocking-prerender-metadata-dynamic`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1425",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function d2(e3) {
    return Object.defineProperty(
      new Error(`Route "${e3}": Next.js encountered URL data in \`generateViewport()\`.

\`params\` or \`searchParams\` in \`generateViewport()\` prevents the page from being prerendered, leading to a slower user experience.

Ways to fix this:
  - [static] Use a static viewport export instead of \`generateViewport()\`
  - [block] Set \`export const instant = false\` to allow a blocking route

Learn more: https://nextjs.org/docs/messages/blocking-prerender-viewport-runtime`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1431",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function f2(e3) {
    return Object.defineProperty(
      new Error(`Route "${e3}": Next.js encountered runtime data in \`generateViewport()\`.

\`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` in \`generateViewport()\` prevents the page from being prerendered, leading to a slower user experience.

Ways to fix this:
  - [static] Use a static viewport export instead of \`generateViewport()\`
  - [block] Set \`export const instant = false\` to allow a blocking route

Learn more: https://nextjs.org/docs/messages/blocking-prerender-viewport-runtime`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1424",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function h2(e3) {
    return Object.defineProperty(
      new Error(`Route "${e3}": Next.js encountered uncached data in \`generateViewport()\`.

\`fetch(...)\` or \`connection()\` in \`generateViewport()\` prevents the page from being prerendered, leading to a slower user experience.

Ways to fix this:
  - [cache] Cache the viewport data with \`"use cache"\` in \`generateViewport()\` (does not apply to \`connection()\`)
  - [block] Set \`export const instant = false\` to allow a blocking route

Learn more: https://nextjs.org/docs/messages/blocking-prerender-viewport-dynamic`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1438",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function p2(e3) {
    return Object.defineProperty(
      new Error(`Route "${e3}": Next.js encountered uncached or runtime data in \`generateViewport()\`.

This prevents the page from being prerendered, leading to a slower user experience. Unlike metadata, viewport cannot be streamed behind \`<Suspense>\` because it affects the initial page load.

Ways to fix this:
  - [static] Use a static viewport export instead of \`generateViewport()\`
  - [cache] For uncached data (\`fetch\`, database calls): cache the viewport with \`"use cache"\` in \`generateViewport()\` (does not apply to \`connection()\`)
  - [block] Set \`export const instant = false\` to allow a blocking route

Learn more: https://nextjs.org/docs/messages/blocking-prerender-viewport-runtime`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1436",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function m2(e3) {
    return Object.defineProperty(
      new Error(`Route "${e3}": Next.js encountered uncached or runtime data in \`generateMetadata()\`.

This route's metadata is blocked, but the rest of its content can be prerendered.

Ways to fix this:
  - [static] Use a static metadata export instead of \`generateMetadata()\`
  - [cache] Cache the metadata with \`"use cache"\` in \`generateMetadata()\` (does not apply to \`connection()\`)
  - [dynamic] Render a marker component that calls \`await connection()\` inside \`<Suspense>\` on the page

Learn more: https://nextjs.org/docs/messages/blocking-prerender-metadata-runtime`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1426",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  function g2(e3) {
  }
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    createDynamicBodyError: function() {
      return r2;
    },
    createDynamicBodyErrorInNavigation: function() {
      return a2;
    },
    createDynamicMetadataError: function() {
      return u2;
    },
    createDynamicOrRuntimeBodyError: function() {
      return s2;
    },
    createDynamicOrRuntimeMetadataError: function() {
      return m2;
    },
    createDynamicOrRuntimeViewportError: function() {
      return p2;
    },
    createDynamicViewportError: function() {
      return h2;
    },
    createLinkBodyErrorInNavigation: function() {
      return i2;
    },
    createLinkMetadataError: function() {
      return c2;
    },
    createLinkViewportError: function() {
      return d2;
    },
    createRuntimeBodyError: function() {
      return n2;
    },
    createRuntimeBodyErrorInNavigation: function() {
      return o2;
    },
    createRuntimeMetadataError: function() {
      return l2;
    },
    createRuntimeViewportError: function() {
      return f2;
    },
    logBuildDebugHint: function() {
      return g2;
    }
  });
}), gl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    INSTANT_SLOT_MARKER_PREFIX: function() {
      return r2;
    },
    INSTANT_SLOT_MARKER_SUFFIX: function() {
      return o2;
    },
    INSTANT_VALIDATION_BOUNDARY_NAME: function() {
      return n2;
    }
  });
  var n2 = "__next_instant_validation_boundary__", r2 = "__next_instant_slot_", o2 = "__";
}), yl = a((e2, t2) => {
  function n2() {
    return {
      requiredIds: /* @__PURE__ */ new Map(),
      renderedIds: /* @__PURE__ */ new Set()
    };
  }
  function r2(e3) {
    for (const t3 of e3.requiredIds.keys())
      if (!e3.renderedIds.has(t3)) return !1;
    return !0;
  }
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    allRequiredBoundariesRendered: function() {
      return r2;
    },
    createValidationBoundaryTracking: function() {
      return n2;
    }
  });
}), vl = a((e2, t2) => {
  function n2(e3, t3) {
    let n3 = `Route "${e3}": Could not validate that a segment in your UI has instant navigation.`;
    return t3.length > 0 && (n3 += `

This segment was dropped from rendering. Issues that would prevent instant navigation will go undetected.

${t3.length === 1 ? "Dropped segment" : "Dropped segments"}:
${t3.map((e4) => `  ${e4}`).join(`
`)}

Ways to fix this:
  - [render] Render the dropped segment
  - [ignore] Set \`export const instant = false\` to opt the dropped segment out of instant-navigation validation

Learn more: https://nextjs.org/docs/messages/instant-unrendered-segment`), Object.defineProperty(new Error(n3), "__NEXT_ERROR_CODE", {
      value: "E1286",
      enumerable: !1,
      configurable: !0
    });
  }
  function r2(e3) {
    return Object.defineProperty(
      new Error(`Next.js encountered dynamic data during prefetching for "${e3}".

This will lead to slower, more expensive prefetches.

Ways to fix this:
  - [upgrade] Opt into Partial Prefetching by exporting \`const prefetch = 'partial'\` from the page or layout, or by setting \`partialPrefetching: true\` in next.config to opt the whole app in
  - [disable] Remove \`prefetch={true}\` from the <Link> to use the default prefetch
  - [ignore] Set \`export const instant = false\` to opt the route out of instant-navigation validation

Learn more: https://nextjs.org/docs/messages/instant-link-prefetch-partial`),
      "__NEXT_ERROR_CODE",
      {
        value: "E1435",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    createLinkPrefetchPartialError: function() {
      return r2;
    },
    createUnrenderedSegmentError: function() {
      return n2;
    }
  });
}), bl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    DynamicHoleKind: function() {
      return te2;
    },
    Postpone: function() {
      return P2;
    },
    PreludeState: function() {
      return ce2;
    },
    abortAndThrowOnSynchronousRequestDataAccess: function() {
      return A2;
    },
    abortOnSynchronousPlatformIOAccess: function() {
      return k2;
    },
    accessedDynamicData: function() {
      return I2;
    },
    annotateDynamicAccess: function() {
      return U2;
    },
    consumeDynamicAccess: function() {
      return $2;
    },
    createDynamicTrackingState: function() {
      return b2;
    },
    createDynamicValidationState: function() {
      return _2;
    },
    createHangingInputAbortSignal: function() {
      return z2;
    },
    createInstantValidationState: function() {
      return ne2;
    },
    createRenderInBrowserAbortSignal: function() {
      return V2;
    },
    formatDynamicAPIAccesses: function() {
      return F2;
    },
    getFirstDynamicReason: function() {
      return x2;
    },
    getNavigationDisallowedDynamicReasons: function() {
      return he2;
    },
    getStaticShellDisallowedDynamicReasons: function() {
      return fe2;
    },
    isDynamicPostpone: function() {
      return j2;
    },
    isPrerenderInterruptedError: function() {
      return L2;
    },
    logDisallowedDynamicError: function() {
      return le2;
    },
    markCurrentScopeAsDynamic: function() {
      return E2;
    },
    postponeWithTracking: function() {
      return O2;
    },
    throwIfDisallowedDynamic: function() {
      return de2;
    },
    throwIfSyncIOUsed: function() {
      return ue2;
    },
    throwToInterruptStaticGeneration: function() {
      return C2;
    },
    trackAllowedDynamicAccess: function() {
      return ee2;
    },
    trackDynamicDataInDynamicRender: function() {
      return S2;
    },
    trackDynamicHoleInNavigation: function() {
      return re2;
    },
    trackDynamicHoleInRuntimeShell: function() {
      return ie2;
    },
    trackDynamicHoleInStaticShell: function() {
      return ae2;
    },
    trackThrownErrorInNavigation: function() {
      return oe2;
    },
    useDynamicRouteParams: function() {
      return H2;
    },
    useDynamicSearchParams: function() {
      return W2;
    }
  });
  var n2 = y2(i()), r2 = el(), o2 = tl(), a2 = il(), s2 = sl(), c2 = dl(), l2 = fl(), u2 = hl(), d2 = pl(), f2 = ml(), h2 = ol(), p2 = gl(), m2 = yl(), g2 = vl();
  function y2(e3) {
    return e3 && e3.__esModule ? e3 : {
      default: e3
    };
  }
  var v2 = typeof n2.default.unstable_postpone == "function";
  function b2(e3) {
    return {
      isDebugDynamicAccesses: e3,
      dynamicAccesses: [],
      syncDynamicErrorWithStack: null,
      syncDynamicErrorWithStackPostMicrotask: !1
    };
  }
  function _2() {
    return {
      hasSuspenseAboveBody: !1,
      hasDynamicMetadata: !1,
      dynamicMetadata: null,
      hasDynamicViewport: !1,
      hasAllowedDynamic: !1,
      dynamicErrors: []
    };
  }
  function w2(e3) {
    return e3.syncDynamicErrorWithStackPostMicrotask ? null : e3.syncDynamicErrorWithStack;
  }
  function x2(e3) {
    var t3;
    return (t3 = e3.dynamicAccesses[0]) == null ? void 0 : t3.expression;
  }
  function E2(e3, t3, n3) {
    if (t3) switch (t3.type) {
      case "cache":
      case "unstable-cache":
      case "private-cache":
        return;
    }
    if (!e3.forceDynamic && !e3.forceStatic) {
      if (e3.dynamicShouldError) throw Object.defineProperty(new o2.StaticGenBailoutError(
        `Route ${e3.route} with \`dynamic = "error"\` couldn't be rendered statically because it used \`${n3}\`. See more info here: https://nextjs.org/docs/app/building-your-application/rendering/static-and-dynamic#dynamic-rendering`
      ), "__NEXT_ERROR_CODE", {
        value: "E553",
        enumerable: !1,
        configurable: !0
      });
      if (t3) switch (t3.type) {
        case "prerender-ppr":
          return O2(e3.route, n3, t3.dynamicTracking);
        case "prerender-legacy":
          t3.revalidate = 0;
          const o3 = Object.defineProperty(new r2.DynamicServerError(
            `Route ${e3.route} couldn't be rendered statically because it used ${n3}. See more info here: https://nextjs.org/docs/messages/dynamic-server-error`
          ), "__NEXT_ERROR_CODE", {
            value: "E550",
            enumerable: !1,
            configurable: !0
          });
          throw e3.dynamicUsageDescription = n3, e3.dynamicUsageStack = o3.stack, o3;
      }
    }
  }
  function C2(e3, t3, n3) {
    const o3 = Object.defineProperty(
      new r2.DynamicServerError(`Route ${t3.route} couldn't be rendered statically because it used \`${e3}\`. See more info here: https://nextjs.org/docs/messages/dynamic-server-error`),
      "__NEXT_ERROR_CODE",
      {
        value: "E558",
        enumerable: !1,
        configurable: !0
      }
    );
    throw n3.revalidate = 0, t3.dynamicUsageDescription = e3, t3.dynamicUsageStack = o3.stack, o3;
  }
  function S2(e3) {
    switch (e3.type) {
      case "cache":
      case "unstable-cache":
      case "private-cache":
        return;
    }
  }
  function R2(e3, t3, n3) {
    const r3 = N2(`Route ${e3} needs to bail out of prerendering at this point because it used ${t3}.`);
    n3.controller.abort(r3);
    const o3 = n3.dynamicTracking;
    o3 && o3.dynamicAccesses.push({
      stack: o3.isDebugDynamicAccesses ? new Error().stack : void 0,
      expression: t3
    });
  }
  function k2(e3, t3, n3, r3) {
    const o3 = r3.dynamicTracking;
    o3 && o3.syncDynamicErrorWithStack === null && (o3.syncDynamicErrorWithStack = n3, queueMicrotask(() => {
      o3.syncDynamicErrorWithStackPostMicrotask = !0;
    })), R2(e3, t3, r3);
  }
  function A2(e3, t3, n3, r3) {
    if ((0, c2.trackRuntimeDataAccessed)(r3), r3.controller.signal.aborted === !1) {
      R2(e3, t3, r3);
      const o3 = r3.dynamicTracking;
      o3 && o3.syncDynamicErrorWithStack === null && (o3.syncDynamicErrorWithStack = n3);
    }
    throw N2(`Route ${e3} needs to bail out of prerendering at this point because it used ${t3}.`);
  }
  function P2({
    reason: e3,
    route: t3
  }) {
    const n3 = a2.workUnitAsyncStorage.getStore();
    O2(t3, e3, n3 && n3.type === "prerender-ppr" ? n3.dynamicTracking : null);
  }
  function O2(e3, t3, r3) {
    (function() {
      if (!v2) throw Object.defineProperty(new Error(
        "Invariant: React.unstable_postpone is not defined. This suggests the wrong version of React was loaded. This is a bug in Next.js"
      ), "__NEXT_ERROR_CODE", {
        value: "E224",
        enumerable: !1,
        configurable: !0
      });
    })(), r3 && r3.dynamicAccesses.push({
      stack: r3.isDebugDynamicAccesses ? new Error().stack : void 0,
      expression: t3
    }), n2.default.unstable_postpone(T2(e3, t3));
  }
  function T2(e3, t3) {
    return `Route ${e3} needs to bail out of prerendering at this point because it used ${t3}. React throws this special object to indicate where. It should not be caught by your own try/catch. Learn more: https://nextjs.org/docs/messages/ppr-caught-error`;
  }
  function j2(e3) {
    return typeof e3 == "object" && e3 !== null && typeof e3.message == "string" && M2(e3.message);
  }
  function M2(e3) {
    return e3.includes("needs to bail out of prerendering at this point because it used") && e3.includes("Learn more: https://nextjs.org/docs/messages/ppr-caught-error");
  }
  if (M2(T2("%%%", "^^^")) === !1) throw Object.defineProperty(new Error(
    "Invariant: isDynamicPostpone misidentified a postpone reason. This is a bug in Next.js"
  ), "__NEXT_ERROR_CODE", {
    value: "E296",
    enumerable: !1,
    configurable: !0
  });
  var D2 = "NEXT_PRERENDER_INTERRUPTED";
  function N2(e3) {
    const t3 = Object.defineProperty(new Error(e3), "__NEXT_ERROR_CODE", {
      value: "E394",
      enumerable: !1,
      configurable: !0
    });
    return t3.digest = D2, t3;
  }
  function L2(e3) {
    return typeof e3 == "object" && e3 !== null && e3.digest === D2 && "name" in e3 && "message" in e3 && e3 instanceof Error;
  }
  function I2(e3) {
    return e3.length > 0;
  }
  function $2(e3, t3) {
    return e3.dynamicAccesses.push(...t3.dynamicAccesses), e3.dynamicAccesses;
  }
  function F2(e3) {
    return e3.filter((e4) => typeof e4.stack == "string" && e4.stack.length > 0).map(({
      expression: e4,
      stack: t3
    }) => `Dynamic API Usage Debug - ${e4}:
${t3 = t3.split(`
`).slice(4).filter((e5) => !e5.includes("node_modules/next/") && !e5.includes(" (<anonymous>)") && !e5.includes(" (node:")).join(`
`)}`);
  }
  function V2() {
    const e3 = new AbortController();
    return e3.abort(Object.defineProperty(
      new d2.BailoutToCSRError("Render in Browser"),
      "__NEXT_ERROR_CODE",
      {
        value: "E721",
        enumerable: !1,
        configurable: !0
      }
    )), e3.signal;
  }
  function z2(e3) {
    switch (e3.type) {
      case "prerender":
      case "prerender-runtime":
        const t3 = new AbortController();
        if (e3.cacheSignal) e3.cacheSignal.inputReady().then(() => {
          t3.abort();
        });
        else {
          const n3 = (0, a2.getStagedRenderingController)(e3);
          n3 && n3.finalStage !== null ? n3.waitForStage(n3.finalStage).then(() => (0, u2.scheduleOnNextTick)(() => t3.abort()), B2) : (0, u2.scheduleOnNextTick)(() => t3.abort());
        }
        return t3.signal;
      case "prerender-client":
      case "validation-client":
      case "prerender-ppr":
      case "prerender-legacy":
      case "request":
      case "cache":
      case "private-cache":
      case "unstable-cache":
      case "generate-static-params":
        return;
    }
  }
  function B2() {
  }
  function U2(e3, t3) {
    const n3 = t3.dynamicTracking;
    n3 && n3.dynamicAccesses.push({
      stack: n3.isDebugDynamicAccesses ? new Error().stack : void 0,
      expression: e3
    });
  }
  function H2(e3) {
    const t3 = s2.workAsyncStorage.getStore(), r3 = a2.workUnitAsyncStorage.getStore();
    if (t3 && r3) switch (r3.type) {
      case "prerender-client": {
        const o3 = r3.fallbackRouteParams;
        o3 && o3.size > 0 && n2.default.use((0, c2.makeClientHookHangingPromise)(
          r3.renderSignal,
          new c2.ClientHookDynamicError(t3.route, e3)
        ));
        break;
      }
      case "prerender":
        throw Object.defineProperty(
          new h2.InvariantError(`\`${e3}\` was called from a Server Component. Next.js should be preventing ${e3} from being included in server components statically, but did not in this case.`),
          "__NEXT_ERROR_CODE",
          {
            value: "E795",
            enumerable: !1,
            configurable: !0
          }
        );
      case "prerender-ppr": {
        const n3 = r3.fallbackRouteParams;
        if (n3 && n3.size > 0) return O2(t3.route, e3, r3.dynamicTracking);
        break;
      }
      case "validation-client":
        break;
      case "prerender-runtime":
        throw Object.defineProperty(
          new h2.InvariantError(`\`${e3}\` was called during a runtime prerender. Next.js should be preventing ${e3} from being included in server components statically, but did not in this case.`),
          "__NEXT_ERROR_CODE",
          {
            value: "E771",
            enumerable: !1,
            configurable: !0
          }
        );
      case "cache":
      case "private-cache":
        throw Object.defineProperty(
          new h2.InvariantError(`\`${e3}\` was called inside a cache scope. Next.js should be preventing ${e3} from being included in server components statically, but did not in this case.`),
          "__NEXT_ERROR_CODE",
          {
            value: "E745",
            enumerable: !1,
            configurable: !0
          }
        );
      case "generate-static-params":
        throw Object.defineProperty(
          new h2.InvariantError(`\`${e3}\` was called in \`generateStaticParams\`. Next.js should be preventing ${e3} from being included in server component files statically, but did not in this case.`),
          "__NEXT_ERROR_CODE",
          {
            value: "E1130",
            enumerable: !1,
            configurable: !0
          }
        );
    }
  }
  function W2(e3) {
    const t3 = s2.workAsyncStorage.getStore(), r3 = a2.workUnitAsyncStorage.getStore();
    if (t3) switch (r3 || (0, a2.throwForMissingRequestStore)(e3), r3.type) {
      case "validation-client":
      case "request":
        return;
      case "prerender-client":
        n2.default.use((0, c2.makeClientHookHangingPromise)(r3.renderSignal, new c2.ClientHookDynamicError(t3.route, e3)));
        break;
      case "prerender-legacy":
      case "prerender-ppr":
        if (t3.forceStatic) return;
        throw Object.defineProperty(new d2.BailoutToCSRError(e3), "__NEXT_ERROR_CODE", {
          value: "E394",
          enumerable: !1,
          configurable: !0
        });
      case "prerender":
      case "prerender-runtime":
        throw Object.defineProperty(
          new h2.InvariantError(`\`${e3}\` was called from a Server Component. Next.js should be preventing ${e3} from being included in server components statically, but did not in this case.`),
          "__NEXT_ERROR_CODE",
          {
            value: "E795",
            enumerable: !1,
            configurable: !0
          }
        );
      case "cache":
      case "unstable-cache":
      case "private-cache":
        throw Object.defineProperty(
          new h2.InvariantError(`\`${e3}\` was called inside a cache scope. Next.js should be preventing ${e3} from being included in server components statically, but did not in this case.`),
          "__NEXT_ERROR_CODE",
          {
            value: "E745",
            enumerable: !1,
            configurable: !0
          }
        );
      case "generate-static-params":
        throw Object.defineProperty(
          new h2.InvariantError(`\`${e3}\` was called in \`generateStaticParams\`. Next.js should be preventing ${e3} from being included in server component files statically, but did not in this case.`),
          "__NEXT_ERROR_CODE",
          {
            value: "E1130",
            enumerable: !1,
            configurable: !0
          }
        );
    }
  }
  var K2 = /\n\s+at Suspense \(<anonymous>\)/, X2 = new RegExp(`\\n\\s+at Suspense \\(<anonymous>\\)(?:(?!\\n\\s+at (?:body|div|main|section|article|aside|header|footer|nav|form|p|span|h1|h2|h3|h4|h5|h6) \\(<anonymous>\\))[\\s\\S])*?\\n\\s+at ${l2.ROOT_LAYOUT_BOUNDARY_NAME} \\([^\\n]*\\)`), G2 = new RegExp(`\\n\\s+at ${l2.METADATA_BOUNDARY_NAME}[\\n\\s]`), q2 = new RegExp(`\\n\\s+at ${l2.VIEWPORT_BOUNDARY_NAME}[\\n\\s]`), Z2 = new RegExp(`\\n\\s+at ${l2.OUTLET_BOUNDARY_NAME}[\\n\\s]`), Y2 = new RegExp(`\\n\\s+at ${p2.INSTANT_VALIDATION_BOUNDARY_NAME}[\\n\\s]`), Q2 = new RegExp(`\\n\\s+at ${p2.INSTANT_SLOT_MARKER_PREFIX}(\\d+)${p2.INSTANT_SLOT_MARKER_SUFFIX}[\\n\\s]`);
  function J2(e3, t3) {
    X2.test(e3) && (t3.hasSuspenseAboveBody = !0);
  }
  function ee2(e3, t3, n3, r3, o3) {
    const i2 = w2(o3);
    if (Z2.test(n3)) return void J2(n3, r3);
    if (G2.test(n3)) return void (r3.hasDynamicMetadata = !0);
    if (q2.test(n3)) return void (r3.hasDynamicViewport = !0);
    if (X2.test(n3)) return r3.hasAllowedDynamic = !0, void (r3.hasSuspenseAboveBody = !0);
    if (K2.test(n3)) return void (r3.hasAllowedDynamic = !0);
    if (i2) return void r3.dynamicErrors.push(i2);
    if ((0, c2.isClientHookDynamicError)(e3)) return void r3.dynamicErrors.push(se2(e3, n3, null));
    const a3 = se2((0, f2.createDynamicOrRuntimeBodyError)(t3.route), n3, null);
    r3.dynamicErrors.push(a3);
  }
  var te2 = (function(e3) {
    return e3[e3.Link = 1] = "Link", e3[e3.Runtime = 2] = "Runtime", e3[e3.Dynamic = 3] = "Dynamic", e3;
  })({});
  function ne2(e3) {
    return {
      hasDynamicMetadata: !1,
      hasAllowedClientDynamicAboveBoundary: !1,
      dynamicMetadata: null,
      hasDynamicViewport: !1,
      hasAllowedDynamic: !1,
      dynamicErrors: [],
      validationPreventingErrors: [],
      thrownErrorsOutsideBoundary: [],
      slotStacks: e3
    };
  }
  function re2(e3, t3, n3, r3, o3, i2, a3) {
    const s3 = w2(o3);
    if (Z2.test(n3)) return;
    const l3 = (function(e4, t4) {
      const {
        slotStacks: n4
      } = t4;
      if (n4.length > 1) {
        const t5 = Q2.exec(e4);
        if (t5) {
          const e5 = n4[parseInt(t5[1], 10) + 1];
          if (e5 != null) return e5;
        }
      }
      return n4[0] ?? null;
    })(n3, r3);
    if (G2.test(n3)) return void (r3.dynamicMetadata = se2(i2 === 1 ? (0, f2.createLinkMetadataError)(t3.route) : i2 === 2 ? (0, f2.createRuntimeMetadataError)(t3.route) : (0, f2.createDynamicMetadataError)(t3.route), n3, l3));
    if (q2.test(n3)) {
      const e4 = se2(
        i2 === 1 ? (0, f2.createLinkViewportError)(t3.route) : i2 === 2 ? (0, f2.createRuntimeViewportError)(t3.route) : (0, f2.createDynamicViewportError)(t3.route),
        n3,
        l3
      );
      return void r3.dynamicErrors.push(e4);
    }
    const u3 = Y2.exec(n3);
    if (!u3) {
      if ((0, m2.allRequiredBoundariesRendered)(a3)) return r3.hasAllowedClientDynamicAboveBoundary = !0, void (r3.hasAllowedDynamic = !0);
      {
        const e4 = `Route "${t3.route}": Could not validate \`instant\` because a Client Component in a parent segment prevented the page from rendering.`, o4 = se2(Object.defineProperty(new Error(e4), "__NEXT_ERROR_CODE", {
          value: "E1331",
          enumerable: !1,
          configurable: !0
        }), n3, l3);
        return void r3.validationPreventingErrors.push(o4);
      }
    }
    {
      const e4 = K2.exec(n3);
      if (e4 && e4.index < u3.index) return void (r3.hasAllowedDynamic = !0);
    }
    if (s3) return l3 !== null && s3.cause === void 0 && (s3.cause = l3()), void r3.dynamicErrors.push(s3);
    if ((0, c2.isClientHookDynamicError)(e3)) return void r3.dynamicErrors.push(se2(e3, n3, l3));
    const d3 = se2(i2 === 1 ? (0, f2.createLinkBodyErrorInNavigation)(t3.route) : i2 === 2 ? (0, f2.createRuntimeBodyErrorInNavigation)(t3.route) : (0, f2.createDynamicBodyErrorInNavigation)(t3.route), n3, l3);
    r3.dynamicErrors.push(d3);
  }
  function oe2(e3, t3, n3, r3) {
    const o3 = Y2.exec(r3);
    if (o3) {
      const i2 = K2.exec(r3);
      if (i2 && i2.index < o3.index) return;
      const a3 = `Route "${e3.route}": Could not validate \`instant\` because an error prevented the target segment from rendering.`, s3 = se2(Object.defineProperty(new Error(a3, {
        cause: n3
      }), "__NEXT_ERROR_CODE", {
        value: "E1338",
        enumerable: !1,
        configurable: !0
      }), r3, null);
      t3.validationPreventingErrors.push(s3);
    } else {
      const e4 = se2(Object.defineProperty(new Error(
        "An error occurred while attempting to validate instant UI. This error may be preventing the validation from completing.",
        {
          cause: n3
        }
      ), "__NEXT_ERROR_CODE", {
        value: "E1118",
        enumerable: !1,
        configurable: !0
      }), r3, null);
      t3.thrownErrorsOutsideBoundary.push(e4);
    }
  }
  function ie2(e3, t3, n3, r3, o3) {
    const i2 = w2(o3);
    if (Z2.test(n3)) return void J2(n3, r3);
    if (G2.test(n3)) return void (r3.dynamicMetadata = se2((0, f2.createDynamicMetadataError)(t3.route), n3, null));
    if (q2.test(n3)) {
      const e4 = se2((0, f2.createDynamicViewportError)(t3.route), n3, null);
      return void r3.dynamicErrors.push(e4);
    }
    if (X2.test(n3)) return r3.hasAllowedDynamic = !0, void (r3.hasSuspenseAboveBody = !0);
    if (K2.test(n3)) return void (r3.hasAllowedDynamic = !0);
    if (i2) return void r3.dynamicErrors.push(i2);
    if ((0, c2.isClientHookDynamicError)(e3)) return void r3.dynamicErrors.push(se2(e3, n3, null));
    const a3 = se2((0, f2.createDynamicBodyError)(t3.route), n3, null);
    r3.dynamicErrors.push(a3);
  }
  function ae2(e3, t3, n3, r3, o3) {
    const i2 = w2(o3);
    if (Z2.test(n3)) return void J2(n3, r3);
    if (G2.test(n3)) return void (r3.dynamicMetadata = se2((0, f2.createRuntimeMetadataError)(t3.route), n3, null));
    if (q2.test(n3)) {
      const e4 = se2((0, f2.createRuntimeViewportError)(t3.route), n3, null);
      return void r3.dynamicErrors.push(e4);
    }
    if (X2.test(n3)) return r3.hasAllowedDynamic = !0, void (r3.hasSuspenseAboveBody = !0);
    if (K2.test(n3)) return void (r3.hasAllowedDynamic = !0);
    if (i2) return void r3.dynamicErrors.push(i2);
    if ((0, c2.isClientHookDynamicError)(e3)) return void r3.dynamicErrors.push(se2(e3, n3, null));
    const a3 = se2((0, f2.createRuntimeBodyError)(t3.route), n3, null);
    r3.dynamicErrors.push(a3);
  }
  function se2(e3, t3, n3) {
    return n3 !== null && (e3.cause = n3()), e3.stack = e3.name + ": " + e3.message + t3, e3;
  }
  var ce2 = (function(e3) {
    return e3[e3.Full = 0] = "Full", e3[e3.Empty = 1] = "Empty", e3[e3.Errored = 2] = "Errored", e3;
  })({});
  function le2(e3, t3) {
    (0, f2.logBuildDebugHint)(e3.route);
  }
  function ue2(e3, t3) {
    if (t3.syncDynamicErrorWithStack) throw le2(e3, t3.syncDynamicErrorWithStack), new o2.StaticGenBailoutError();
  }
  function de2(e3, t3, n3, r3, i2) {
    if (ue2(e3, r3), t3 === 0 && n3.hasAllowedDynamic === !1 && n3.hasDynamicMetadata) throw new o2.StaticGenBailoutError();
    if (!i2 && !n3.hasSuspenseAboveBody && t3 !== 0) {
      const r4 = n3.dynamicErrors;
      if (r4.length > 0) {
        for (let t4 = 0; t4 < r4.length; t4++) le2(e3, r4[t4]);
        throw new o2.StaticGenBailoutError();
      }
      if (n3.hasDynamicViewport) throw new o2.StaticGenBailoutError();
      if (t3 === 1) throw new o2.StaticGenBailoutError();
    }
  }
  function fe2(e3, t3, n3, r3) {
    if (t3 === 0 && n3.hasAllowedDynamic === !1 && n3.dynamicErrors.length === 0 && n3.dynamicMetadata) return [n3.dynamicMetadata];
    if (r3 || n3.hasSuspenseAboveBody) return [];
    if (t3 !== 0) {
      const r4 = n3.dynamicErrors;
      if (r4.length > 0) return r4;
      if (t3 === 1) return [Object.defineProperty(new h2.InvariantError(
        `Route "${e3.route}" did not produce a static shell and Next.js was unable to determine a reason.`
      ), "__NEXT_ERROR_CODE", {
        value: "E936",
        enumerable: !1,
        configurable: !0
      })];
    }
    return [];
  }
  function he2(e3, t3, n3, r3, o3, i2) {
    if (r3) {
      const {
        missingSampleErrors: e4
      } = r3;
      if (e4.length > 0) return e4;
    }
    const {
      validationPreventingErrors: a3
    } = n3;
    if (a3.length > 0) return {}.__NEXT_DEV_SERVER && i2 ? [] : a3;
    if (t3 !== 0) {
      const r4 = n3.dynamicErrors;
      if (r4.length > 0) return r4;
      if (t3 === 1 && !n3.hasAllowedClientDynamicAboveBoundary && (0, m2.allRequiredBoundariesRendered)(o3)) return Object.defineProperty(new h2.InvariantError(
        `Route "${e3.route}" failed to render during instant validation and Next.js was unable to determine a reason.`
      ), "__NEXT_ERROR_CODE", {
        value: "E1055",
        enumerable: !1,
        configurable: !0
      });
    } else {
      const e4 = n3.dynamicErrors;
      if (e4.length > 0) return e4;
      if (n3.hasAllowedDynamic === !1 && n3.dynamicMetadata) return [n3.dynamicMetadata];
    }
    if (!(0, m2.allRequiredBoundariesRendered)(o3)) {
      const {
        thrownErrorsOutsideBoundary: t4
      } = n3, r4 = n3.slotStacks[0];
      if (t4.length === 0) {
        const t5 = [];
        for (const [e4, n4] of o3.requiredIds)
          if (!o3.renderedIds.has(e4))
            for (const r5 of n4) {
              let e5 = r5.replace(/^\[project\][\\/]?/, "").replace(process.cwd() + "/", "").replace(process.cwd() + "\\", "");
              t5.push(e5);
            }
        return t5.sort(), (0, g2.createUnrenderedSegmentError)(e3.route, t5);
      }
      if ({}.__NEXT_DEV_SERVER && i2) return [];
      if (t4.length === 1) {
        const n4 = `Route "${e3.route}": Could not validate \`instant\` because the target segment was prevented from rendering, likely due to the following error.`, o4 = r4 !== null ? r4() : new Error();
        return o4.name = "Error", o4.message = n4, new AggregateError([o4, t4[0]]);
      }
      {
        const n4 = `Route "${e3.route}": Could not validate \`instant\` because the target segment was prevented from rendering, likely due to one of the following errors.`, o4 = r4 !== null ? r4() : new Error();
        return o4.name = "Error", o4.message = n4, new AggregateError([o4, ...t4]);
      }
    }
    return [];
  }
}), _l = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    useDynamicRouteParams: function() {
      return n2.useDynamicRouteParams;
    },
    useDynamicSearchParams: function() {
      return n2.useDynamicSearchParams;
    }
  });
  var n2 = bl();
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), wl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    ServerInsertedHTMLContext: function() {
      return r2;
    },
    useServerInsertedHTML: function() {
      return o2;
    }
  });
  var n2 = Gc()._(i()), r2 = n2.default.createContext(null);
  function o2(e3) {
    const t3 = (0, n2.useContext)(r2);
    t3 && t3(e3);
  }
}), xl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    UnrecognizedActionError: function() {
      return n2;
    },
    unstable_isUnrecognizedActionError: function() {
      return r2;
    }
  });
  var n2 = class extends Error {
    constructor(...e3) {
      super(...e3), this.name = "UnrecognizedActionError";
    }
  };
  function r2(e3) {
    return !!(e3 && typeof e3 == "object" && e3 instanceof n2);
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), El = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "RedirectStatusCode", {
    enumerable: !0,
    get: function() {
      return n2;
    }
  });
  var n2 = (function(e3) {
    return e3[e3.SeeOther = 303] = "SeeOther", e3[e3.TemporaryRedirect = 307] = "TemporaryRedirect", e3[e3.PermanentRedirect = 308] = "PermanentRedirect", e3;
  })({});
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Cl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    REDIRECT_ERROR_CODE: function() {
      return r2;
    },
    isRedirectError: function() {
      return o2;
    }
  });
  var n2 = El(), r2 = "NEXT_REDIRECT";
  function o2(e3) {
    if (typeof e3 != "object" || e3 === null || !("digest" in e3) || typeof e3.digest != "string")
      return !1;
    const t3 = e3.digest.split(";"), [o3, i2] = t3, a2 = t3.slice(2, -2).join(";"), s2 = t3.at(-2), c2 = Number(s2);
    return o3 === r2 && (i2 === "replace" || i2 === "push") && typeof a2 == "string" && !isNaN(c2) && c2 in n2.RedirectStatusCode;
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Sl = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "actionAsyncStorageInstance", {
    enumerable: !0,
    get: function() {
      return t2;
    }
  });
  var t2 = (0, nl().createAsyncLocalStorage)();
}), Rl = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "actionAsyncStorage", {
    enumerable: !0,
    get: function() {
      return t2.actionAsyncStorageInstance;
    }
  });
  var t2 = Sl();
}), kl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    actionAsyncStorage: function() {
      return n2.actionAsyncStorage;
    },
    workAsyncStorage: function() {
      return r2.workAsyncStorage;
    },
    workUnitAsyncStorage: function() {
      return o2.workUnitAsyncStorage;
    }
  });
  var n2 = Rl(), r2 = sl(), o2 = il();
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Al = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    getRedirectError: function() {
      return i2;
    },
    getRedirectStatusCodeFromError: function() {
      return u2;
    },
    getRedirectTypeFromError: function() {
      return l2;
    },
    getURLFromRedirectError: function() {
      return c2;
    },
    permanentRedirect: function() {
      return s2;
    },
    redirect: function() {
      return a2;
    }
  });
  var n2 = El(), r2 = Cl(), o2 = kl();
  function i2(e3, t3, o3 = n2.RedirectStatusCode.TemporaryRedirect) {
    const i3 = Object.defineProperty(new Error(r2.REDIRECT_ERROR_CODE), "__NEXT_ERROR_CODE", {
      value: "E394",
      enumerable: !1,
      configurable: !0
    });
    return i3.digest = `${r2.REDIRECT_ERROR_CODE};${t3};${e3};${o3};`, i3;
  }
  function a2(e3, t3) {
    throw t3 ??= o2.actionAsyncStorage?.getStore()?.isAction ? "push" : "replace", i2(e3, t3, n2.RedirectStatusCode.TemporaryRedirect);
  }
  function s2(e3, t3 = "replace") {
    throw i2(e3, t3, n2.RedirectStatusCode.PermanentRedirect);
  }
  function c2(e3) {
    return (0, r2.isRedirectError)(e3) ? e3.digest.split(";").slice(2, -2).join(";") : null;
  }
  function l2(e3) {
    if (!(0, r2.isRedirectError)(e3)) throw Object.defineProperty(new Error(
      "Not a redirect error"
    ), "__NEXT_ERROR_CODE", {
      value: "E260",
      enumerable: !1,
      configurable: !0
    });
    return e3.digest.split(";", 2)[1];
  }
  function u2(e3) {
    if (!(0, r2.isRedirectError)(e3)) throw Object.defineProperty(new Error(
      "Not a redirect error"
    ), "__NEXT_ERROR_CODE", {
      value: "E260",
      enumerable: !1,
      configurable: !0
    });
    return Number(e3.digest.split(";").at(-2));
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Pl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    HTTPAccessErrorStatus: function() {
      return n2;
    },
    HTTP_ERROR_FALLBACK_ERROR_CODE: function() {
      return o2;
    },
    getAccessFallbackErrorTypeByStatus: function() {
      return s2;
    },
    getAccessFallbackHTTPStatus: function() {
      return a2;
    },
    isHTTPAccessFallbackError: function() {
      return i2;
    }
  });
  var n2 = {
    NOT_FOUND: 404,
    FORBIDDEN: 403,
    UNAUTHORIZED: 401
  }, r2 = new Set(Object.values(n2)), o2 = "NEXT_HTTP_ERROR_FALLBACK";
  function i2(e3) {
    if (typeof e3 != "object" || e3 === null || !("digest" in e3) || typeof e3.digest != "string")
      return !1;
    const [t3, n3] = e3.digest.split(";");
    return t3 === o2 && r2.has(Number(n3));
  }
  function a2(e3) {
    const t3 = e3.digest.split(";")[1];
    return Number(t3);
  }
  function s2(e3) {
    switch (e3) {
      case 401:
        return "unauthorized";
      case 403:
        return "forbidden";
      case 404:
        return "not-found";
      default:
        return;
    }
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Ol = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "notFound", {
    enumerable: !0,
    get: function() {
      return r2;
    }
  });
  var n2 = `${Pl().HTTP_ERROR_FALLBACK_ERROR_CODE};404`;
  function r2() {
    const e3 = Object.defineProperty(new Error(n2), "__NEXT_ERROR_CODE", {
      value: "E1041",
      enumerable: !1,
      configurable: !0
    });
    throw e3.digest = n2, e3;
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Tl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "forbidden", {
    enumerable: !0,
    get: function() {
      return r2;
    }
  });
  var n2 = `${Pl().HTTP_ERROR_FALLBACK_ERROR_CODE};403`;
  function r2() {
    if (!{}.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS) throw Object.defineProperty(new Error(
      "`forbidden()` is experimental and only allowed to be enabled when `experimental.authInterrupts` is enabled."
    ), "__NEXT_ERROR_CODE", {
      value: "E488",
      enumerable: !1,
      configurable: !0
    });
    const e3 = Object.defineProperty(new Error(n2), "__NEXT_ERROR_CODE", {
      value: "E1019",
      enumerable: !1,
      configurable: !0
    });
    throw e3.digest = n2, e3;
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), jl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "unauthorized", {
    enumerable: !0,
    get: function() {
      return r2;
    }
  });
  var n2 = `${Pl().HTTP_ERROR_FALLBACK_ERROR_CODE};401`;
  function r2() {
    if (!{}.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS) throw Object.defineProperty(new Error(
      "`unauthorized()` is experimental and only allowed to be used when `experimental.authInterrupts` is enabled."
    ), "__NEXT_ERROR_CODE", {
      value: "E411",
      enumerable: !1,
      configurable: !0
    });
    const e3 = Object.defineProperty(new Error(n2), "__NEXT_ERROR_CODE", {
      value: "E1002",
      enumerable: !1,
      configurable: !0
    });
    throw e3.digest = n2, e3;
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Ml = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "isPostpone", {
    enumerable: !0,
    get: function() {
      return n2;
    }
  });
  var t2 = /* @__PURE__ */ Symbol.for("react.postpone");
  function n2(e3) {
    return typeof e3 == "object" && e3 !== null && e3.$$typeof === t2;
  }
}), Dl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "isNextRouterError", {
    enumerable: !0,
    get: function() {
      return o2;
    }
  });
  var n2 = Pl(), r2 = Cl();
  function o2(e3) {
    return (0, r2.isRedirectError)(e3) || (0, n2.isHTTPAccessFallbackError)(e3);
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Nl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "unstable_rethrow", {
    enumerable: !0,
    get: function() {
      return c2;
    }
  });
  var n2 = dl(), r2 = Ml(), o2 = pl(), i2 = Dl(), a2 = bl(), s2 = el();
  function c2(e3) {
    if ((0, i2.isNextRouterError)(e3) || (0, o2.isBailoutToCSRError)(e3) || (0, s2.isDynamicServerError)(e3) || (0, a2.isDynamicPostpone)(e3) || (0, r2.isPostpone)(e3) || (0, n2.isHangingPromiseRejectionError)(e3) || (0, a2.isPrerenderInterruptedError)(e3)) throw e3;
    e3 instanceof Error && "cause" in e3 && c2(e3.cause);
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Ll = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    ReadonlyURLSearchParams: function() {
      return n2.ReadonlyURLSearchParams;
    },
    RedirectType: function() {
      return l2;
    },
    forbidden: function() {
      return i2.forbidden;
    },
    notFound: function() {
      return o2.notFound;
    },
    permanentRedirect: function() {
      return r2.permanentRedirect;
    },
    redirect: function() {
      return r2.redirect;
    },
    unauthorized: function() {
      return a2.unauthorized;
    },
    unstable_isUnrecognizedActionError: function() {
      return c2;
    },
    unstable_rethrow: function() {
      return s2.unstable_rethrow;
    }
  });
  var n2 = Yc(), r2 = Al(), o2 = Ol(), i2 = Tl(), a2 = jl(), s2 = Nl();
  function c2() {
    throw Object.defineProperty(
      new Error(
        "`unstable_isUnrecognizedActionError` can only be used on the client."
      ),
      "__NEXT_ERROR_CODE",
      {
        value: "E776",
        enumerable: !1,
        configurable: !0
      }
    );
  }
  var l2 = {
    push: "push",
    replace: "replace"
  };
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Il = a((e2, t2) => {
  var n2, r2 = Object.defineProperty, o2 = Object.getOwnPropertyDescriptor, i2 = Object.getOwnPropertyNames, a2 = Object.prototype.hasOwnProperty, s2 = {};
  function c2(e3) {
    var t3;
    const n3 = [
      "path" in e3 && e3.path && `Path=${e3.path}`,
      "expires" in e3 && (e3.expires || e3.expires === 0) && `Expires=${(typeof e3.expires == "number" ? new Date(e3.expires) : e3.expires).toUTCString()}`,
      "maxAge" in e3 && typeof e3.maxAge == "number" && `Max-Age=${e3.maxAge}`,
      "domain" in e3 && e3.domain && `Domain=${e3.domain}`,
      "secure" in e3 && e3.secure && "Secure",
      "httpOnly" in e3 && e3.httpOnly && "HttpOnly",
      "sameSite" in e3 && e3.sameSite && `SameSite=${e3.sameSite}`,
      "partitioned" in e3 && e3.partitioned && "Partitioned",
      "priority" in e3 && e3.priority && `Priority=${e3.priority}`
    ].filter(Boolean), r3 = `${e3.name}=${encodeURIComponent((t3 = e3.value) != null ? t3 : "")}`;
    return n3.length === 0 ? r3 : `${r3}; ${n3.join("; ")}`;
  }
  function l2(e3) {
    const t3 = /* @__PURE__ */ new Map();
    for (const n3 of e3.split(/; */)) {
      if (!n3) continue;
      const e4 = n3.indexOf("=");
      if (e4 === -1) {
        t3.set(n3, "true");
        continue;
      }
      const [r3, o3] = [n3.slice(0, e4), n3.slice(e4 + 1)];
      try {
        t3.set(r3, decodeURIComponent(o3 ?? "true"));
      } catch {
      }
    }
    return t3;
  }
  function u2(e3) {
    if (!e3) return;
    const [
      [t3, n3],
      ...r3
    ] = l2(e3), {
      domain: o3,
      expires: i3,
      httponly: a3,
      maxage: s3,
      path: c3,
      samesite: u3,
      secure: d3,
      partitioned: h3,
      priority: m3
    } = Object.fromEntries(r3.map(([e4, t4]) => [e4.toLowerCase().replace(/-/g, ""), t4]));
    return (function(e4) {
      const t4 = {};
      for (const n4 in e4) e4[n4] && (t4[n4] = e4[n4]);
      return t4;
    })({
      name: t3,
      value: decodeURIComponent(n3),
      domain: o3,
      ...i3 && {
        expires: new Date(i3)
      },
      ...a3 && {
        httpOnly: !0
      },
      ...typeof s3 == "string" && {
        maxAge: Number(s3)
      },
      path: c3,
      ...u3 && {
        sameSite: f2(u3)
      },
      ...d3 && {
        secure: !0
      },
      ...m3 && {
        priority: p2(m3)
      },
      ...h3 && {
        partitioned: !0
      }
    });
  }
  ((e3, t3) => {
    for (var n3 in t3) r2(e3, n3, {
      get: t3[n3],
      enumerable: !0
    });
  })(s2, {
    RequestCookies: () => m2,
    ResponseCookies: () => g2,
    parseCookie: () => l2,
    parseSetCookie: () => u2,
    stringifyCookie: () => c2
  }), t2.exports = (n2 = s2, ((e3, t3, n3, s3) => {
    if (t3 && typeof t3 == "object" || typeof t3 == "function")
      for (let c3 of i2(t3)) a2.call(e3, c3) || c3 === n3 || r2(e3, c3, {
        get: () => t3[c3],
        enumerable: !(s3 = o2(t3, c3)) || s3.enumerable
      });
    return e3;
  })(r2({}, "__esModule", {
    value: !0
  }), n2));
  var d2 = ["strict", "lax", "none"];
  function f2(e3) {
    return e3 = e3.toLowerCase(), d2.includes(e3) ? e3 : void 0;
  }
  var h2 = ["low", "medium", "high"];
  function p2(e3) {
    return e3 = e3.toLowerCase(), h2.includes(e3) ? e3 : void 0;
  }
  var m2 = class {
    constructor(e3) {
      this._parsed = /* @__PURE__ */ new Map(), this._headers = e3;
      const t3 = e3.get("cookie");
      if (t3) {
        const e4 = l2(t3);
        for (const [t4, n3] of e4) this._parsed.set(t4, {
          name: t4,
          value: n3
        });
      }
    }
    [Symbol.iterator]() {
      return this._parsed[Symbol.iterator]();
    }
    get size() {
      return this._parsed.size;
    }
    get(...e3) {
      const t3 = typeof e3[0] == "string" ? e3[0] : e3[0].name;
      return this._parsed.get(t3);
    }
    getAll(...e3) {
      var t3;
      const n3 = Array.from(this._parsed);
      if (!e3.length) return n3.map(([e4, t4]) => t4);
      const r3 = typeof e3[0] == "string" ? e3[0] : (t3 = e3[0]) == null ? void 0 : t3.name;
      return n3.filter(([e4]) => e4 === r3).map(([e4, t4]) => t4);
    }
    has(e3) {
      return this._parsed.has(e3);
    }
    set(...e3) {
      const [t3, n3] = e3.length === 1 ? [e3[0].name, e3[0].value] : e3, r3 = this._parsed;
      return r3.set(t3, {
        name: t3,
        value: n3
      }), this._headers.set("cookie", Array.from(r3).map(([e4, t4]) => c2(t4)).join("; ")), this;
    }
    delete(e3) {
      const t3 = this._parsed, n3 = Array.isArray(e3) ? e3.map((e4) => t3.delete(e4)) : t3.delete(e3);
      return this._headers.set("cookie", Array.from(t3).map(([e4, t4]) => c2(t4)).join("; ")), n3;
    }
    clear() {
      return this.delete(Array.from(this._parsed.keys())), this;
    }
    [/* @__PURE__ */ Symbol.for("edge-runtime.inspect.custom")]() {
      return `RequestCookies ${JSON.stringify(Object.fromEntries(this._parsed))}`;
    }
    toString() {
      return [...this._parsed.values()].map((e3) => `${e3.name}=${encodeURIComponent(e3.value)}`).join(
        "; "
      );
    }
  }, g2 = class {
    constructor(e3) {
      var t3, n3, r3;
      this._parsed = /* @__PURE__ */ new Map(), this._headers = e3;
      const o3 = (r3 = (n3 = (t3 = e3.getSetCookie) == null ? void 0 : t3.call(
        e3
      )) != null ? n3 : e3.get("set-cookie")) != null ? r3 : [], i3 = Array.isArray(o3) ? o3 : (function(e4) {
        if (!e4) return [];
        var t4, n4, r4, o4, i4, a3 = [], s3 = 0;
        function c3() {
          for (; s3 < e4.length && /\s/.test(e4.charAt(s3)); ) s3 += 1;
          return s3 < e4.length;
        }
        function l3() {
          return (n4 = e4.charAt(s3)) !== "=" && n4 !== ";" && n4 !== ",";
        }
        for (; s3 < e4.length; ) {
          for (t4 = s3, i4 = !1; c3(); )
            if ((n4 = e4.charAt(s3)) === ",") {
              for (r4 = s3, s3 += 1, c3(), o4 = s3; s3 < e4.length && l3(); ) s3 += 1;
              s3 < e4.length && e4.charAt(s3) === "=" ? (i4 = !0, s3 = o4, a3.push(e4.substring(
                t4,
                r4
              )), t4 = s3) : s3 = r4 + 1;
            } else s3 += 1;
          (!i4 || s3 >= e4.length) && a3.push(e4.substring(t4, e4.length));
        }
        return a3;
      })(o3);
      for (const a3 of i3) {
        const e4 = u2(a3);
        e4 && this._parsed.set(e4.name, e4);
      }
    }
    get(...e3) {
      const t3 = typeof e3[0] == "string" ? e3[0] : e3[0].name;
      return this._parsed.get(t3);
    }
    getAll(...e3) {
      var t3;
      const n3 = Array.from(this._parsed.values());
      if (!e3.length) return n3;
      const r3 = typeof e3[0] == "string" ? e3[0] : (t3 = e3[0]) == null ? void 0 : t3.name;
      return n3.filter((e4) => e4.name === r3);
    }
    has(e3) {
      return this._parsed.has(e3);
    }
    set(...e3) {
      const [t3, n3, r3] = e3.length === 1 ? [e3[0].name, e3[0].value, e3[0]] : e3, o3 = this._parsed;
      return o3.set(t3, (function(e4 = {
        name: "",
        value: ""
      }) {
        return typeof e4.expires == "number" && (e4.expires = new Date(e4.expires)), e4.maxAge && (e4.expires = new Date(Date.now() + 1e3 * e4.maxAge)), e4.path !== null && e4.path !== void 0 || (e4.path = "/"), e4;
      })({
        name: t3,
        value: n3,
        ...r3
      })), (function(e4, t4) {
        t4.delete("set-cookie");
        for (const [, n4] of e4) {
          const e5 = c2(n4);
          t4.append("set-cookie", e5);
        }
      })(o3, this._headers), this;
    }
    delete(...e3) {
      const [t3, n3] = typeof e3[0] == "string" ? [e3[0]] : [e3[0].name, e3[0]];
      return this.set({
        ...n3,
        name: t3,
        value: "",
        expires: /* @__PURE__ */ new Date(0)
      });
    }
    [/* @__PURE__ */ Symbol.for("edge-runtime.inspect.custom")]() {
      return `ResponseCookies ${JSON.stringify(Object.fromEntries(this._parsed))}`;
    }
    toString() {
      return [...this._parsed.values()].map(c2).join("; ");
    }
  };
}), $l = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    RequestCookies: function() {
      return n2.RequestCookies;
    },
    ResponseCookies: function() {
      return n2.ResponseCookies;
    },
    stringifyCookie: function() {
      return n2.stringifyCookie;
    }
  });
  var n2 = Il();
}), Fl = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "ReflectAdapter", {
    enumerable: !0,
    get: function() {
      return t2;
    }
  });
  var t2 = class {
    static get(e3, t3, n2) {
      const r2 = Reflect.get(e3, t3, n2);
      return typeof r2 == "function" ? r2.bind(e3) : r2;
    }
    static set(e3, t3, n2, r2) {
      return Reflect.set(e3, t3, n2, r2);
    }
    static has(e3, t3) {
      return Reflect.has(e3, t3);
    }
    static deleteProperty(e3, t3) {
      return Reflect.deleteProperty(e3, t3);
    }
  };
}), Vl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    ActionDidNotRevalidate: function() {
      return n2;
    },
    ActionDidRevalidateDynamicOnly: function() {
      return o2;
    },
    ActionDidRevalidateStaticAndDynamic: function() {
      return r2;
    }
  });
  var n2 = 0, r2 = 1, o2 = 2;
}), zl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    MutableRequestCookiesAdapter: function() {
      return d2;
    },
    ReadonlyRequestCookiesError: function() {
      return a2;
    },
    RequestCookiesAdapter: function() {
      return s2;
    },
    appendMutableCookies: function() {
      return u2;
    },
    areCookiesMutableInCurrentPhase: function() {
      return h2;
    },
    createCookiesWithMutableAccessCheck: function() {
      return f2;
    },
    getModifiedCookieValues: function() {
      return l2;
    },
    responseCookiesToRequestCookies: function() {
      return m2;
    }
  });
  var n2 = $l(), r2 = Fl(), o2 = sl(), i2 = Vl(), a2 = class e3 extends Error {
    constructor() {
      super(
        "Cookies can only be modified in a Server Action or Route Handler. Read more: https://nextjs.org/docs/app/api-reference/functions/cookies#options"
      ), Object.defineProperty(this, "__NEXT_ERROR_CODE", {
        value: "E1180",
        enumerable: !1,
        configurable: !0
      });
    }
    static callable() {
      throw new e3();
    }
  }, s2 = class {
    static seal(e3) {
      return new Proxy(e3, {
        get(e4, t3, n3) {
          switch (t3) {
            case "clear":
            case "delete":
            case "set":
              return a2.callable;
            default:
              return r2.ReflectAdapter.get(e4, t3, n3);
          }
        }
      });
    }
    static fresh(e3) {
      return new Proxy(e3, {
        get: (e4, t3, n3) => r2.ReflectAdapter.get(e4, t3, n3)
      });
    }
  }, c2 = /* @__PURE__ */ Symbol.for("next.mutated.cookies");
  function l2(e3) {
    const t3 = e3[c2];
    return t3 && Array.isArray(t3) && t3.length !== 0 ? t3 : [];
  }
  function u2(e3, t3) {
    const r3 = l2(t3);
    if (r3.length === 0) return !1;
    const o3 = new n2.ResponseCookies(e3), i3 = o3.getAll();
    for (const n3 of r3) o3.set(n3);
    for (const n3 of i3) o3.set(n3);
    return !0;
  }
  var d2 = class {
    static wrap(e3, t3) {
      const a3 = new n2.ResponseCookies(new Headers());
      for (const n3 of e3.getAll()) a3.set(n3);
      let s3 = [];
      const l3 = /* @__PURE__ */ new Set(), u3 = () => {
        const e4 = o2.workAsyncStorage.getStore();
        if (e4 && (e4.pathWasRevalidated = i2.ActionDidRevalidateStaticAndDynamic), s3 = a3.getAll().filter((e5) => l3.has(e5.name)), t3) {
          const e5 = [];
          for (const t4 of s3) {
            const r3 = new n2.ResponseCookies(new Headers());
            r3.set(t4), e5.push(r3.toString());
          }
          t3(e5);
        }
      }, d3 = new Proxy(a3, {
        get(e4, t4, n3) {
          switch (t4) {
            case c2:
              return s3;
            case "delete":
              return function(...t5) {
                l3.add(typeof t5[0] == "string" ? t5[0] : t5[0].name);
                try {
                  return e4.delete(...t5), d3;
                } finally {
                  u3();
                }
              };
            case "set":
              return function(...t5) {
                l3.add(typeof t5[0] == "string" ? t5[0] : t5[0].name);
                try {
                  return e4.set(...t5), d3;
                } finally {
                  u3();
                }
              };
            default:
              return r2.ReflectAdapter.get(e4, t4, n3);
          }
        }
      });
      return d3;
    }
  };
  function f2(e3) {
    const t3 = new Proxy(e3.mutableCookies, {
      get(n3, o3, i3) {
        switch (o3) {
          case "delete":
            return function(...r3) {
              return p2(e3, "cookies().delete"), n3.delete(...r3), t3;
            };
          case "set":
            return function(...r3) {
              return p2(e3, "cookies().set"), n3.set(...r3), t3;
            };
          default:
            return r2.ReflectAdapter.get(n3, o3, i3);
        }
      }
    });
    return t3;
  }
  function h2(e3) {
    return e3.phase === "action";
  }
  function p2(e3, t3) {
    if (!h2(e3)) throw new a2();
  }
  function m2(e3) {
    const t3 = new n2.RequestCookies(new Headers());
    for (const n3 of e3.getAll()) t3.set(n3);
    return t3;
  }
}), Bl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    HeadersAdapter: function() {
      return o2;
    },
    ReadonlyHeadersError: function() {
      return r2;
    }
  });
  var n2 = Fl(), r2 = class e3 extends Error {
    constructor() {
      super(
        "Headers cannot be modified. Read more: https://nextjs.org/docs/app/api-reference/functions/headers"
      ), Object.defineProperty(this, "__NEXT_ERROR_CODE", {
        value: "E1176",
        enumerable: !1,
        configurable: !0
      });
    }
    static callable() {
      throw new e3();
    }
  }, o2 = class e3 extends Headers {
    constructor(e4) {
      super(), this.headers = new Proxy(e4, {
        get(t3, r3, o3) {
          if (typeof r3 == "symbol") return n2.ReflectAdapter.get(t3, r3, o3);
          const i2 = r3.toLowerCase(), a2 = Object.keys(e4).find((e5) => e5.toLowerCase() === i2);
          return a2 !== void 0 ? n2.ReflectAdapter.get(t3, a2, o3) : void 0;
        },
        set(t3, r3, o3, i2) {
          if (typeof r3 == "symbol") return n2.ReflectAdapter.set(t3, r3, o3, i2);
          const a2 = r3.toLowerCase(), s2 = Object.keys(e4).find((e5) => e5.toLowerCase() === a2);
          return n2.ReflectAdapter.set(t3, s2 ?? r3, o3, i2);
        },
        has(t3, r3) {
          if (typeof r3 == "symbol") return n2.ReflectAdapter.has(t3, r3);
          const o3 = r3.toLowerCase(), i2 = Object.keys(e4).find((e5) => e5.toLowerCase() === o3);
          return i2 !== void 0 && n2.ReflectAdapter.has(t3, i2);
        },
        deleteProperty(t3, r3) {
          if (typeof r3 == "symbol") return n2.ReflectAdapter.deleteProperty(t3, r3);
          const o3 = r3.toLowerCase(), i2 = Object.keys(e4).find((e5) => e5.toLowerCase() === o3);
          return i2 === void 0 || n2.ReflectAdapter.deleteProperty(t3, i2);
        }
      });
    }
    static seal(e4, t3) {
      const o3 = t3 && t3.size > 0 ? (e5) => t3.has(e5.toLowerCase()) : null;
      let i2;
      const a2 = new Proxy(e4, {
        get(e5, t4, o4) {
          switch (t4) {
            case "append":
            case "delete":
            case "set":
              return r2.callable;
            case Symbol.iterator:
              return i2[Symbol.iterator];
            case "get":
            case "has":
            case "getSetCookie":
            case "keys":
            case "values":
            case "entries":
            case "forEach":
              return i2[t4];
            default:
              return n2.ReflectAdapter.get(e5, t4, o4);
          }
        }
      });
      return i2 = o3 ? /* @__PURE__ */ (function(e5, t4, n3) {
        function* r3() {
          for (const t5 of e5.entries()) n3(t5[0]) || (yield t5);
        }
        return {
          entries: r3,
          [Symbol.iterator]: r3,
          get: (t5) => n3(t5) ? null : e5.get(t5),
          has: (t5) => !n3(t5) && e5.has(t5),
          getSetCookie: () => n3("set-cookie") ? [] : e5.getSetCookie(),
          *keys() {
            for (const t5 of e5.keys()) n3(t5) || (yield t5);
          },
          *values() {
            for (const [, e6] of r3()) yield e6;
          },
          forEach(e6, n4) {
            for (const [o4, i3] of r3()) e6.call(n4, i3, o4, t4);
          }
        };
      })(e4, a2, o3) : (function(e5, t4) {
        return {
          get: e5.get.bind(e5),
          has: e5.has.bind(e5),
          getSetCookie: e5.getSetCookie.bind(e5),
          keys: e5.keys.bind(e5),
          values: e5.values.bind(e5),
          entries: e5.entries.bind(e5),
          [Symbol.iterator]: e5[Symbol.iterator].bind(e5),
          forEach(n3, r3) {
            for (const [o4, i3] of e5.entries()) n3.call(r3, i3, o4, t4);
          }
        };
      })(e4, a2), a2;
    }
    static fresh(e4) {
      return new Proxy(e4, {
        get: (e5, t3, r3) => n2.ReflectAdapter.get(e5, t3, r3)
      });
    }
    merge(e4) {
      return Array.isArray(e4) ? e4.join(", ") : e4;
    }
    static from(t3) {
      return t3 instanceof Headers ? t3 : new e3(t3);
    }
    append(e4, t3) {
      const n3 = this.headers[e4];
      typeof n3 == "string" ? this.headers[e4] = [n3, t3] : Array.isArray(n3) ? n3.push(t3) : this.headers[e4] = t3;
    }
    delete(e4) {
      delete this.headers[e4];
    }
    get(e4) {
      const t3 = this.headers[e4];
      return t3 !== void 0 ? this.merge(t3) : null;
    }
    has(e4) {
      return this.headers[e4] !== void 0;
    }
    set(e4, t3) {
      this.headers[e4] = t3;
    }
    forEach(e4, t3) {
      for (const [n3, r3] of this.entries()) e4.call(t3, r3, n3, this);
    }
    *entries() {
      for (const e4 of Object.keys(this.headers)) {
        const t3 = e4.toLowerCase();
        yield [t3, this.get(t3)];
      }
    }
    *keys() {
      for (const e4 of Object.keys(this.headers)) yield e4.toLowerCase();
    }
    *values() {
      for (const e4 of Object.keys(this.headers)) yield this.get(e4);
    }
    [Symbol.iterator]() {
      return this.entries();
    }
  };
}), Ul = a((e2) => {
  function t2(e3) {
    return e3.startsWith("/") ? e3 : `/${e3}`;
  }
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "ensureLeadingSlash", {
    enumerable: !0,
    get: function() {
      return t2;
    }
  });
}), Hl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    compareAppPaths: function() {
      return i2;
    },
    normalizeAppPath: function() {
      return o2;
    },
    normalizeRscURL: function() {
      return s2;
    },
    selectAppPageEntry: function() {
      return a2;
    }
  });
  var n2 = Ul(), r2 = Jc();
  function o2(e3) {
    return (0, n2.ensureLeadingSlash)(e3.split("/").reduce((e4, t3, n3, o3) => t3 ? (0, r2.isGroupSegment)(t3) || t3[0] === "@" ? e4 : t3 !== "page" && t3 !== "route" || n3 !== o3.length - 1 ? `${e4}/${t3}` : e4 : e4, ""));
  }
  function i2(e3, t3) {
    const n3 = e3.includes("/@"), r3 = t3.includes("/@");
    return n3 && !r3 ? -1 : !n3 && r3 ? 1 : e3.localeCompare(t3);
  }
  function a2(e3, t3, n3 = (e4) => o2(e4).replace(/%5F/g, "_")) {
    let r3;
    for (const o3 of t3) n3(o3) === e3 && (r3 === void 0 || i2(r3, o3) < 0) && (r3 = o3);
    if (r3 === void 0) throw new Error(`Invariant: no direct app page entry found for ${e3}`);
    return r3;
  }
  function s2(e3) {
    return e3.replace(/\.rsc($|\?)/, "$1");
  }
}), Wl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    INTERCEPTION_ROUTE_MARKERS: function() {
      return r2;
    },
    extractInterceptionRouteInformation: function() {
      return i2;
    },
    isInterceptionRouteAppPath: function() {
      return o2;
    }
  });
  var n2 = Hl(), r2 = ["(..)(..)", "(.)", "(..)", "(...)"];
  function o2(e3) {
    return e3.split("/").find((e4) => r2.find((t3) => e4.startsWith(t3))) !== void 0;
  }
  function i2(e3) {
    let t3, o3, i3;
    for (const n3 of e3.split("/"))
      if (o3 = r2.find((e4) => n3.startsWith(e4)), o3) {
        [t3, i3] = e3.split(o3, 2);
        break;
      }
    if (!t3 || !o3 || !i3) throw Object.defineProperty(new Error(
      `Invalid interception route: ${e3}. Must be in the format /<intercepting route>/(..|...|..)(..)/<intercepted route>`
    ), "__NEXT_ERROR_CODE", {
      value: "E269",
      enumerable: !1,
      configurable: !0
    });
    switch (t3 = (0, n2.normalizeAppPath)(t3), o3) {
      case "(.)":
        i3 = t3 === "/" ? `/${i3}` : t3 + "/" + i3;
        break;
      case "(..)":
        if (t3 === "/") throw Object.defineProperty(
          new Error(`Invalid interception route: ${e3}. Cannot use (..) marker at the root level, use (.) instead.`),
          "__NEXT_ERROR_CODE",
          {
            value: "E207",
            enumerable: !1,
            configurable: !0
          }
        );
        i3 = t3.split("/").slice(0, -1).concat(i3).join("/");
        break;
      case "(...)":
        i3 = "/" + i3;
        break;
      case "(..)(..)":
        const n3 = t3.split("/");
        if (n3.length <= 2) throw Object.defineProperty(new Error(
          `Invalid interception route: ${e3}. Cannot use (..)(..) marker at the root level or one level up.`
        ), "__NEXT_ERROR_CODE", {
          value: "E486",
          enumerable: !1,
          configurable: !0
        });
        i3 = n3.slice(0, -2).concat(i3).join("/");
        break;
      default:
        throw Object.defineProperty(
          new Error("Invariant: unexpected marker"),
          "__NEXT_ERROR_CODE",
          {
            value: "E112",
            enumerable: !1,
            configurable: !0
          }
        );
    }
    return {
      interceptingRoute: t3,
      interceptedRoute: i3
    };
  }
}), Kl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    getParamProperties: function() {
      return i2;
    },
    getSegmentParam: function() {
      return r2;
    },
    isCatchAll: function() {
      return o2;
    }
  });
  var n2 = Wl();
  function r2(e3) {
    const t3 = n2.INTERCEPTION_ROUTE_MARKERS.find((t4) => e3.startsWith(t4));
    return t3 && (e3 = e3.slice(t3.length)), e3.startsWith("[[...") && e3.endsWith("]]") ? {
      paramType: "optional-catchall",
      paramName: e3.slice(5, -2)
    } : e3.startsWith("[...") && e3.endsWith("]") ? {
      paramType: t3 ? `catchall-intercepted-${t3}` : "catchall",
      paramName: e3.slice(4, -1)
    } : e3.startsWith("[") && e3.endsWith("]") ? {
      paramType: t3 ? `dynamic-intercepted-${t3}` : "dynamic",
      paramName: e3.slice(1, -1)
    } : null;
  }
  function o2(e3) {
    return e3 === "catchall" || e3 === "catchall-intercepted-(..)(..)" || e3 === "catchall-intercepted-(.)" || e3 === "catchall-intercepted-(..)" || e3 === "catchall-intercepted-(...)" || e3 === "optional-catchall";
  }
  function i2(e3) {
    let t3 = !1, n3 = !1;
    switch (e3) {
      case "catchall":
      case "catchall-intercepted-(..)(..)":
      case "catchall-intercepted-(.)":
      case "catchall-intercepted-(..)":
      case "catchall-intercepted-(...)":
        t3 = !0;
        break;
      case "optional-catchall":
        t3 = !0, n3 = !0;
    }
    return {
      repeat: t3,
      optional: n3
    };
  }
}), Xl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    DecodeError: function() {
      return p2;
    },
    MiddlewareNotFoundError: function() {
      return v2;
    },
    MissingStaticPage: function() {
      return y2;
    },
    NormalizeError: function() {
      return m2;
    },
    PageNotFoundError: function() {
      return g2;
    },
    SP: function() {
      return f2;
    },
    ST: function() {
      return h2;
    },
    WEB_VITALS: function() {
      return n2;
    },
    execOnce: function() {
      return r2;
    },
    getDisplayName: function() {
      return c2;
    },
    getLocationOrigin: function() {
      return a2;
    },
    getURL: function() {
      return s2;
    },
    isAbsoluteUrl: function() {
      return i2;
    },
    isResSent: function() {
      return l2;
    },
    loadGetInitialProps: function() {
      return d2;
    },
    normalizeRepeatedSlashes: function() {
      return u2;
    },
    stringifyError: function() {
      return b2;
    }
  });
  var n2 = ["CLS", "FCP", "FID", "INP", "LCP", "TTFB"];
  function r2(e3) {
    let t3, n3 = !1;
    return (...r3) => (n3 || (n3 = !0, t3 = e3(...r3)), t3);
  }
  var o2 = /^[a-zA-Z][a-zA-Z\d+\-.]*?:/, i2 = (e3) => {
    const t3 = e3.charCodeAt(0);
    return (t3 >= 65 && t3 <= 90 || t3 >= 97 && t3 <= 122) && o2.test(e3);
  };
  function a2() {
    const {
      protocol: e3,
      hostname: t3,
      port: n3
    } = window.location;
    return `${e3}//${t3}${n3 ? ":" + n3 : ""}`;
  }
  function s2() {
    const {
      href: e3
    } = window.location, t3 = a2();
    return e3.substring(t3.length);
  }
  function c2(e3) {
    return typeof e3 == "string" ? e3 : e3.displayName || e3.name || "Unknown";
  }
  function l2(e3) {
    return e3.finished || e3.headersSent;
  }
  function u2(e3) {
    const t3 = e3.split("?");
    return t3[0].replace(/\\/g, "/").replace(/\/\/+/g, "/") + (t3[1] ? `?${t3.slice(1).join("?")}` : "");
  }
  async function d2(e3, t3) {
    const n3 = t3.res || t3.ctx && t3.ctx.res;
    if (!e3.getInitialProps) return t3.ctx && t3.Component ? {
      pageProps: await d2(t3.Component, t3.ctx)
    } : {};
    const r3 = await e3.getInitialProps(t3);
    if (n3 && l2(n3)) return r3;
    if (!r3) {
      const t4 = `"${c2(e3)}.getInitialProps()" should resolve to an object. But found "${r3}" instead.`;
      throw Object.defineProperty(new Error(t4), "__NEXT_ERROR_CODE", {
        value: "E1025",
        enumerable: !1,
        configurable: !0
      });
    }
    return r3;
  }
  var f2 = typeof performance < "u", h2 = f2 && ["mark", "measure", "getEntriesByName"].every((e3) => typeof performance[e3] == "function"), p2 = class extends Error {
  }, m2 = class extends Error {
  }, g2 = class extends Error {
    constructor(e3) {
      super(), this.code = "ENOENT", this.name = "PageNotFoundError", this.message = `Cannot find module for page: ${e3}`;
    }
  }, y2 = class extends Error {
    constructor(e3, t3) {
      super(), this.message = `Failed to load static file for page: ${e3} ${t3}`;
    }
  }, v2 = class extends Error {
    constructor() {
      super(), this.code = "ENOENT", this.message = "Cannot find the middleware module";
    }
  };
  function b2(e3) {
    return JSON.stringify({
      message: e3.message,
      stack: e3.stack
    });
  }
}), Gl = a((e2, t2) => {
  function n2(e3) {
    const t3 = {};
    for (const [n3, r3] of e3.entries()) {
      const e4 = t3[n3];
      e4 === void 0 ? t3[n3] = r3 : Array.isArray(e4) ? e4.push(r3) : t3[n3] = [e4, r3];
    }
    return t3;
  }
  function r2(e3) {
    return typeof e3 == "string" ? e3 : typeof e3 == "number" && !isNaN(e3) || typeof e3 == "boolean" ? String(e3) : "";
  }
  function o2(e3) {
    const t3 = new URLSearchParams();
    for (const [n3, o3] of Object.entries(e3))
      if (Array.isArray(o3))
        for (const e4 of o3) t3.append(n3, r2(e4));
      else t3.set(n3, r2(o3));
    return t3;
  }
  function i2(e3, ...t3) {
    for (const n3 of t3) {
      for (const t4 of n3.keys()) e3.delete(t4);
      for (const [t4, r3] of n3.entries()) e3.append(t4, r3);
    }
    return e3;
  }
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    assign: function() {
      return i2;
    },
    searchParamsToUrlQuery: function() {
      return n2;
    },
    urlQueryToSearchParams: function() {
      return o2;
    }
  });
}), ql = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "parseRelativeUrl", {
    enumerable: !0,
    get: function() {
      return r2;
    }
  });
  var t2 = Xl(), n2 = Gl();
  function r2(e3, r3, o2 = !0) {
    const i2 = new URL(typeof window > "u" ? "http://n" : (0, t2.getLocationOrigin)()), a2 = r3 ? new URL(r3, i2) : e3.startsWith(".") ? new URL(typeof window > "u" ? "http://n" : window.location.href) : i2, {
      pathname: s2,
      searchParams: c2,
      search: l2,
      hash: u2,
      href: d2,
      origin: f2
    } = e3.startsWith("/") ? new URL(`${a2.protocol}//${a2.host}${e3}`) : new URL(e3, a2);
    if (f2 !== i2.origin) throw Object.defineProperty(new Error(
      `invariant: invalid relative URL, router received ${e3}`
    ), "__NEXT_ERROR_CODE", {
      value: "E159",
      enumerable: !1,
      configurable: !0
    });
    return {
      auth: null,
      host: null,
      hostname: null,
      pathname: s2,
      port: null,
      protocol: null,
      query: o2 ? (0, n2.searchParamsToUrlQuery)(c2) : void 0,
      search: l2,
      hash: u2,
      href: d2.slice(f2.length),
      slashes: null
    };
  }
}), Zl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    InstantValidationError: function() {
      return o2;
    },
    isInstantValidationError: function() {
      return r2;
    }
  });
  var n2 = "INSTANT_VALIDATION_ERROR";
  function r2(e3) {
    return !!(e3 && typeof e3 == "object" && e3 instanceof Error && e3.digest === n2);
  }
  var o2 = class extends Error {
    constructor(...e3) {
      super(...e3), this.digest = n2;
    }
  };
}), Yl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    describeHasCheckingStringProperty: function() {
      return o2;
    },
    describeStringPropertyAccess: function() {
      return r2;
    },
    wellKnownProperties: function() {
      return i2;
    }
  });
  var n2 = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
  function r2(e3, t3) {
    return n2.test(t3) ? `\`${e3}.${t3}\`` : `\`${e3}[${JSON.stringify(t3)}]\``;
  }
  function o2(e3, t3) {
    const n3 = JSON.stringify(t3);
    return `\`Reflect.has(${e3}, ${n3})\`, \`${n3} in ${e3}\`, or similar`;
  }
  var i2 = /* @__PURE__ */ new Set([
    "hasOwnProperty",
    "isPrototypeOf",
    "propertyIsEnumerable",
    "toString",
    "valueOf",
    "toLocaleString",
    "then",
    "catch",
    "finally",
    "status",
    "displayName",
    "_debugInfo",
    "toJSON",
    "$$typeof",
    "__esModule",
    "@@iterator"
  ]);
}), Ql = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    assertRootParamInSamples: function() {
      return E2;
    },
    createCookiesFromSample: function() {
      return p2;
    },
    createDraftModeForValidation: function() {
      return y2;
    },
    createExhaustiveParamsProxy: function() {
      return v2;
    },
    createExhaustiveSearchParamsProxy: function() {
      return b2;
    },
    createExhaustiveURLSearchParamsProxy: function() {
      return _2;
    },
    createHeadersFromSample: function() {
      return g2;
    },
    createRelativeURLFromSamples: function() {
      return x2;
    },
    createValidationSampleTracking: function() {
      return d2;
    },
    trackMissingSampleError: function() {
      return f2;
    },
    trackMissingSampleErrorAndThrow: function() {
      return h2;
    }
  });
  var n2 = $l(), r2 = zl(), o2 = Bl(), i2 = Kl(), a2 = ql(), s2 = ol(), c2 = Zl(), l2 = il(), u2 = Yl();
  function d2() {
    return {
      missingSampleErrors: []
    };
  }
  function f2(e3) {
    (function() {
      let e4 = null;
      const t3 = l2.workUnitAsyncStorage.getStore();
      if (t3) switch (t3.type) {
        case "request":
        case "validation-client":
          e4 = t3.validationSampleTracking ?? null;
      }
      if (!e4) throw Object.defineProperty(
        new s2.InvariantError(
          "Expected to have a workUnitStore that provides validationSampleTracking"
        ),
        "__NEXT_ERROR_CODE",
        {
          value: "E1110",
          enumerable: !1,
          configurable: !0
        }
      );
      return e4;
    })().missingSampleErrors.push(e3);
  }
  function h2(e3) {
    throw f2(e3), e3;
  }
  function p2(e3, t3) {
    const o3 = /* @__PURE__ */ new Set(), i3 = new n2.RequestCookies(new Headers());
    if (e3)
      for (const n3 of e3) o3.add(n3.name), n3.value !== null && i3.set(n3.name, n3.value);
    const a3 = r2.RequestCookiesAdapter.seal(i3);
    return new Proxy(a3, {
      get(e4, n3, r3) {
        if (n3 === "has") {
          const i4 = Reflect.get(e4, n3, r3);
          return function(n4) {
            return o3.has(n4) || h2(m2(t3, n4)), i4.call(e4, n4);
          };
        }
        if (n3 === "get") {
          const i4 = Reflect.get(e4, n3, r3);
          return function(n4) {
            let r4;
            if (typeof n4 == "string") r4 = n4;
            else {
              if (!n4 || typeof n4 != "object" || typeof n4.name != "string") return i4.call(e4, n4);
              r4 = n4.name;
            }
            return o3.has(r4) || h2(m2(t3, r4)), i4.call(e4, r4);
          };
        }
        return Reflect.get(e4, n3, r3);
      }
    });
  }
  function m2(e3, t3) {
    return Object.defineProperty(new c2.InstantValidationError(
      `Route "${e3}" accessed cookie "${t3}" which is not defined in the \`unstable_samples\` of \`instant\`. Add it to the sample's \`cookies\` array, or \`{ name: "${t3}", value: null }\` if it should be absent.`
    ), "__NEXT_ERROR_CODE", {
      value: "E1346",
      enumerable: !1,
      configurable: !0
    });
  }
  function g2(e3, t3, n3) {
    const r3 = e3 ? [...e3] : [];
    if (r3.find(([e4]) => e4.toLowerCase() === "cookie")) throw Object.defineProperty(new c2.InstantValidationError(
      'Invalid sample: Defining cookies via a "cookie" header is not supported. Use `cookies: [{ name: ..., value: ... }]` instead.'
    ), "__NEXT_ERROR_CODE", {
      value: "E1111",
      enumerable: !1,
      configurable: !0
    });
    if (t3) {
      const e4 = t3.toString();
      r3.push(["cookie", e4 !== "" ? e4 : null]);
    }
    const i3 = /* @__PURE__ */ new Set(), a3 = {};
    for (const [o3, c3] of r3) i3.add(o3.toLowerCase()), c3 !== null && (a3[o3.toLowerCase()] = c3);
    const s3 = o2.HeadersAdapter.seal(o2.HeadersAdapter.from(a3));
    return new Proxy(s3, {
      get(e4, t4, r4) {
        if (t4 === "get" || t4 === "has") {
          const o3 = Reflect.get(e4, t4, r4);
          return function(t5) {
            const r5 = t5.toLowerCase();
            return i3.has(r5) || h2(Object.defineProperty(new c2.InstantValidationError(
              `Route "${n3}" accessed header "${r5}" which is not defined in the \`unstable_samples\` of \`instant\`. Add it to the sample's \`headers\` array, or \`["${r5}", null]\` if it should be absent.`
            ), "__NEXT_ERROR_CODE", {
              value: "E1348",
              enumerable: !1,
              configurable: !0
            })), o3.call(e4, r5);
          };
        }
        return Reflect.get(e4, t4, r4);
      }
    });
  }
  function y2() {
    return {
      get isEnabled() {
        return !1;
      },
      enable() {
        throw Object.defineProperty(
          new Error(
            "Draft mode cannot be enabled during build-time instant validation."
          ),
          "__NEXT_ERROR_CODE",
          {
            value: "E1092",
            enumerable: !1,
            configurable: !0
          }
        );
      },
      disable() {
        throw Object.defineProperty(
          new Error(
            "Draft mode cannot be disabled during build-time instant validation."
          ),
          "__NEXT_ERROR_CODE",
          {
            value: "E1094",
            enumerable: !1,
            configurable: !0
          }
        );
      }
    };
  }
  function v2(e3, t3, n3) {
    return new Proxy(e3, {
      get: (r3, o3, i3) => (typeof o3 != "string" || u2.wellKnownProperties.has(o3) || !(o3 in e3) || t3.has(o3) || h2(Object.defineProperty(new c2.InstantValidationError(
        `Route "${n3}" accessed param "${o3}" which is not defined in the \`unstable_samples\` of \`instant\`. Add it to the sample's \`params\` object.`
      ), "__NEXT_ERROR_CODE", {
        value: "E1349",
        enumerable: !1,
        configurable: !0
      })), Reflect.get(r3, o3, i3))
    });
  }
  function b2(e3, t3, n3) {
    return new Proxy(e3, {
      get: (e4, r3, o3) => (typeof r3 != "string" || u2.wellKnownProperties.has(r3) || t3.has(r3) || h2(w2(n3, r3)), Reflect.get(e4, r3, o3)),
      has: (e4, r3) => (typeof r3 != "string" || u2.wellKnownProperties.has(r3) || t3.has(r3) || h2(
        w2(n3, r3)
      ), Reflect.has(e4, r3))
    });
  }
  function _2(e3, t3, n3) {
    return new Proxy(e3, {
      get(e4, r3, o3) {
        if (r3 === "get" || r3 === "getAll" || r3 === "has") {
          const i4 = Reflect.get(e4, r3, o3);
          return (r4) => (typeof r4 != "string" || t3.has(r4) || h2(w2(n3, r4)), i4.call(e4, r4));
        }
        const i3 = Reflect.get(e4, r3, o3);
        return typeof i3 != "function" || Object.hasOwn(e4, r3) ? i3 : i3.bind(e4);
      }
    });
  }
  function w2(e3, t3) {
    return Object.defineProperty(new c2.InstantValidationError(
      `Route "${e3}" accessed searchParam "${t3}" which is not defined in the \`unstable_samples\` of \`instant\`. Add it to the sample's \`searchParams\` object, or \`{ "${t3}": null }\` if it should be absent.`
    ), "__NEXT_ERROR_CODE", {
      value: "E1347",
      enumerable: !1,
      configurable: !0
    });
  }
  function x2(e3, t3, n3) {
    const r3 = (function(e4, t4) {
      let n4 = [];
      const r4 = e4.split("/");
      for (const o4 of r4) {
        const e5 = (0, i2.getSegmentParam)(o4);
        if (e5) switch (e5.paramType) {
          case "catchall":
          case "optional-catchall": {
            let r5 = t4[e5.paramName];
            if (r5 === void 0) r5 = [o4];
            else if (!Array.isArray(r5)) throw Object.defineProperty(
              new c2.InstantValidationError(`Expected sample param value for segment '${o4}' to be an array of strings, got ${typeof r5}`),
              "__NEXT_ERROR_CODE",
              {
                value: "E1104",
                enumerable: !1,
                configurable: !0
              }
            );
            n4.push(...r5.map((e6) => encodeURIComponent(e6)));
            break;
          }
          case "dynamic": {
            let r5 = t4[e5.paramName];
            if (r5 === void 0) r5 = o4;
            else if (typeof r5 != "string") throw Object.defineProperty(
              new c2.InstantValidationError(`Expected sample param value for segment '${o4}' to be a string, got ${typeof r5}`),
              "__NEXT_ERROR_CODE",
              {
                value: "E1108",
                enumerable: !1,
                configurable: !0
              }
            );
            n4.push(encodeURIComponent(r5));
            break;
          }
          case "catchall-intercepted-(..)(..)":
          case "catchall-intercepted-(.)":
          case "catchall-intercepted-(..)":
          case "catchall-intercepted-(...)":
          case "dynamic-intercepted-(..)(..)":
          case "dynamic-intercepted-(.)":
          case "dynamic-intercepted-(..)":
          case "dynamic-intercepted-(...)":
            throw Object.defineProperty(
              new s2.InvariantError(
                "Not implemented: Validation of interception routes"
              ),
              "__NEXT_ERROR_CODE",
              {
                value: "E1106",
                enumerable: !1,
                configurable: !0
              }
            );
          default:
            e5.paramType;
        }
        else n4.push(o4);
      }
      return n4.join("/");
    })(e3, t3 ?? {});
    let o3 = "";
    if (n3) {
      const e4 = (function(e5) {
        const t4 = new URLSearchParams();
        if (e5) {
          for (const [n4, r4] of Object.entries(e5))
            if (r4 != null)
              if (Array.isArray(r4))
                for (const e6 of r4) t4.append(n4, e6);
              else t4.set(n4, r4);
        }
        return t4;
      })(n3).toString();
      e4 && (o3 = "?" + e4);
    }
    return (0, a2.parseRelativeUrl)(r3 + o3, void 0, !0);
  }
  function E2(e3, t3, n3) {
    if (!(t3 && n3 in t3)) {
      const t4 = e3.route;
      h2(Object.defineProperty(
        new c2.InstantValidationError(`Route "${t4}" accessed root param "${n3}" which is not defined in the \`unstable_samples\` of \`instant\`. Add it to the sample's \`params\` object.`),
        "__NEXT_ERROR_CODE",
        {
          value: "E1192",
          enumerable: !1,
          configurable: !0
        }
      ));
    }
  }
}), Jl = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    expectCompleteParamsInClientValidation: function() {
      return s2;
    },
    instrumentParamsForClientValidation: function() {
      return a2;
    },
    instrumentSearchParamsForClientValidation: function() {
      return c2;
    }
  });
  var n2 = il(), r2 = sl(), o2 = Ql(), i2 = Zl();
  function a2(e3) {
    const t3 = r2.workAsyncStorage.getStore(), i3 = n2.workUnitAsyncStorage.getStore();
    if (t3 && i3 && i3.type === "validation-client" && i3.validationSamples) {
      const n3 = new Set(Object.keys(i3.validationSamples.params ?? {}));
      return (0, o2.createExhaustiveParamsProxy)(e3, n3, t3.route);
    }
    return e3;
  }
  function s2(e3) {
    const t3 = r2.workAsyncStorage.getStore(), a3 = n2.workUnitAsyncStorage.getStore();
    if (t3 && a3 && a3.type === "validation-client" && a3.validationSamples) {
      const n3 = a3.fallbackRouteParams;
      if (n3 && n3.size > 0) {
        const r3 = Array.from(n3.keys());
        (0, o2.trackMissingSampleErrorAndThrow)(Object.defineProperty(new i2.InstantValidationError(`Route "${t3.route}" called ${e3} but param${r3.length > 1 ? "s" : ""} ${r3.map((e4) => `"${e4}"`).join(", ")} ${r3.length > 1 ? "are" : "is"} not defined in the \`unstable_samples\` of \`instant\`. ${e3} requires all route params to be provided.`), "__NEXT_ERROR_CODE", {
          value: "E1191",
          enumerable: !1,
          configurable: !0
        }));
      }
    }
  }
  function c2(e3) {
    const t3 = r2.workAsyncStorage.getStore(), i3 = n2.workUnitAsyncStorage.getStore();
    if (t3 && i3 && i3.type === "validation-client" && i3.validationSamples) {
      const n3 = new Set(Object.keys(i3.validationSamples.searchParams ?? {}));
      return (0, o2.createExhaustiveURLSearchParamsProxy)(e3, n3, t3.route);
    }
    return e3;
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), eu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    ReadonlyURLSearchParams: function() {
      return o2.ReadonlyURLSearchParams;
    },
    RedirectType: function() {
      return u2.RedirectType;
    },
    ServerInsertedHTMLContext: function() {
      return c2.ServerInsertedHTMLContext;
    },
    forbidden: function() {
      return u2.forbidden;
    },
    notFound: function() {
      return u2.notFound;
    },
    permanentRedirect: function() {
      return u2.permanentRedirect;
    },
    redirect: function() {
      return u2.redirect;
    },
    unauthorized: function() {
      return u2.unauthorized;
    },
    unstable_isUnrecognizedActionError: function() {
      return l2.unstable_isUnrecognizedActionError;
    },
    unstable_rethrow: function() {
      return u2.unstable_rethrow;
    },
    useParams: function() {
      return y2;
    },
    usePathname: function() {
      return m2;
    },
    useRouter: function() {
      return g2;
    },
    useSearchParams: function() {
      return p2;
    },
    useSelectedLayoutSegment: function() {
      return b2;
    },
    useSelectedLayoutSegments: function() {
      return v2;
    },
    useServerInsertedHTML: function() {
      return c2.useServerInsertedHTML;
    }
  });
  var n2 = Gc()._(i()), r2 = Zc(), o2 = Qc(), a2 = Jc(), s2 = _l(), c2 = wl(), l2 = xl(), u2 = Ll(), {
    instrumentParamsForClientValidation: d2,
    instrumentSearchParamsForClientValidation: f2,
    expectCompleteParamsInClientValidation: h2
  } = {}.__NEXT_CACHE_COMPONENTS ? Jl() : {};
  function p2() {
    s2.useDynamicSearchParams?.("useSearchParams()");
    const e3 = (0, n2.useContext)(o2.SearchParamsContext), t3 = (0, n2.useMemo)(() => e3 ? new o2.ReadonlyURLSearchParams(e3) : null, [e3]);
    return typeof window > "u" && {}.__NEXT_CACHE_COMPONENTS && t3 ? f2(t3) : t3;
  }
  function m2() {
    s2.useDynamicRouteParams?.("usePathname()");
    const e3 = (0, n2.useContext)(o2.PathnameContext);
    return typeof window > "u" && {}.__NEXT_CACHE_COMPONENTS && e3 && h2(
      "usePathname()"
    ), e3;
  }
  function g2() {
    const e3 = (0, n2.useContext)(r2.AppRouterContext);
    if (e3 === null) throw Object.defineProperty(new Error(
      "invariant expected app router to be mounted"
    ), "__NEXT_ERROR_CODE", {
      value: "E238",
      enumerable: !1,
      configurable: !0
    });
    const t3 = (0, n2.useContext)(r2.LayoutRouterContext)?.parentCacheNode.bfcacheId ?? 0;
    return (0, n2.useMemo)(() => ({
      back: e3.back,
      forward: e3.forward,
      refresh: e3.refresh,
      hmrRefresh: e3.hmrRefresh,
      push: e3.push,
      replace: e3.replace,
      prefetch: e3.prefetch,
      experimental_gesturePush: e3.experimental_gesturePush,
      bfcacheId: "_b_" + t3 + "_"
    }), [e3, t3]);
  }
  function y2() {
    s2.useDynamicRouteParams?.("useParams()");
    const e3 = (0, n2.useContext)(o2.PathParamsContext);
    return typeof window > "u" && {}.__NEXT_CACHE_COMPONENTS && e3 ? d2(e3) : e3;
  }
  function v2(e3 = "children") {
    s2.useDynamicRouteParams?.("useSelectedLayoutSegments()");
    const t3 = (0, n2.useContext)(r2.LayoutRouterContext);
    return t3 ? (typeof window > "u" && {}.__NEXT_CACHE_COMPONENTS && t3 && h2(
      "useSelectedLayoutSegments()"
    ), (0, a2.getSelectedLayoutSegmentPath)(t3.parentTree, e3)) : null;
  }
  function b2(e3 = "children") {
    s2.useDynamicRouteParams?.("useSelectedLayoutSegment()"), (0, n2.useContext)(o2.NavigationPromisesContext);
    const t3 = v2(e3);
    return typeof window > "u" && {}.__NEXT_CACHE_COMPONENTS && h2(
      "useSelectedLayoutSegment()"
    ), (0, a2.computeSelectedLayoutSegment)(t3, e3);
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), tu = a((e2, t2) => {
  t2.exports = eu();
}), nu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    formatUrl: function() {
      return o2;
    },
    formatWithValidation: function() {
      return a2;
    },
    urlObjectKeys: function() {
      return i2;
    }
  });
  var n2 = Gc()._(Gl()), r2 = /https?|ftp|gopher|file/;
  function o2(e3) {
    let {
      auth: t3,
      hostname: o3
    } = e3, i3 = e3.protocol || "", a3 = e3.pathname || "", s2 = e3.hash || "", c2 = e3.query || "", l2 = !1;
    t3 = t3 ? encodeURIComponent(t3).replace(/%3A/i, ":") + "@" : "", e3.host ? l2 = t3 + e3.host : o3 && (l2 = t3 + (~o3.indexOf(":") ? `[${o3}]` : o3), e3.port && (l2 += ":" + e3.port)), c2 && typeof c2 == "object" && (c2 = String(n2.urlQueryToSearchParams(c2)));
    let u2 = e3.search || c2 && `?${c2}` || "";
    return i3 && !i3.endsWith(":") && (i3 += ":"), e3.slashes || (!i3 || r2.test(i3)) && l2 !== !1 ? (l2 = "//" + (l2 || ""), a3 && a3[0] !== "/" && (a3 = "/" + a3)) : l2 || (l2 = ""), s2 && s2[0] !== "#" && (s2 = "#" + s2), u2 && u2[0] !== "?" && (u2 = "?" + u2), a3 = a3.replace(
      /[?#]/g,
      encodeURIComponent
    ), u2 = u2.replace("#", "%23"), `${i3}${l2}${a3}${u2}${s2}`;
  }
  var i2 = [
    "auth",
    "hash",
    "host",
    "hostname",
    "href",
    "path",
    "pathname",
    "port",
    "protocol",
    "query",
    "search",
    "slashes"
  ];
  function a2(e3) {
    return o2(e3);
  }
}), ru = a((e2) => {
  function t2(e3, t3) {
    const n2 = {};
    return Object.keys(e3).forEach((r2) => {
      t3.includes(r2) || (n2[r2] = e3[r2]);
    }), n2;
  }
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "omit", {
    enumerable: !0,
    get: function() {
      return t2;
    }
  });
}), ou = a((e2) => {
  function t2(e3) {
    return e3.charCodeAt(e3.length - 1) === 47 && e3.length > 1 ? e3.slice(0, -1) : e3;
  }
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "removeTrailingSlash", {
    enumerable: !0,
    get: function() {
      return t2;
    }
  });
}), iu = a((e2) => {
  function t2(e3) {
    const t3 = e3.indexOf("#"), n2 = e3.indexOf("?"), r2 = n2 > -1 && (t3 < 0 || n2 < t3);
    return r2 || t3 > -1 ? {
      pathname: e3.substring(0, r2 ? n2 : t3),
      query: r2 ? e3.substring(n2, t3 > -1 ? t3 : void 0) : "",
      hash: t3 > -1 ? e3.slice(t3) : ""
    } : {
      pathname: e3,
      query: "",
      hash: ""
    };
  }
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "parsePath", {
    enumerable: !0,
    get: function() {
      return t2;
    }
  });
}), au = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "normalizePathTrailingSlash", {
    enumerable: !0,
    get: function() {
      return o2;
    }
  });
  var n2 = ou(), r2 = iu(), o2 = (e3) => {
    if (e3.charCodeAt(0) !== 47 || {}.__NEXT_MANUAL_TRAILING_SLASH) return e3;
    const {
      pathname: t3,
      query: o3,
      hash: i2
    } = (0, r2.parsePath)(e3);
    return {}.__NEXT_TRAILING_SLASH ? /\.[^/]+\/?$/.test(t3) ? `${(0, n2.removeTrailingSlash)(t3)}${o3}${i2}` : t3.endsWith("/") ? `${t3}${o3}${i2}` : `${t3}/${o3}${i2}` : `${(0, n2.removeTrailingSlash)(t3)}${o3}${i2}`;
  };
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), su = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "pathHasPrefix", {
    enumerable: !0,
    get: function() {
      return n2;
    }
  });
  var t2 = iu();
  function n2(e3, n3) {
    if (typeof e3 != "string") return !1;
    const {
      pathname: r2
    } = (0, t2.parsePath)(e3);
    return r2 === n3 || r2.startsWith(n3 + "/");
  }
}), cu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "hasBasePath", {
    enumerable: !0,
    get: function() {
      return o2;
    }
  });
  var n2 = su(), r2 = {}.__NEXT_ROUTER_BASEPATH || "";
  function o2(e3) {
    return (0, n2.pathHasPrefix)(e3, r2);
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), lu = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "isLocalURL", {
    enumerable: !0,
    get: function() {
      return r2;
    }
  });
  var t2 = Xl(), n2 = cu();
  function r2(e3) {
    if (!(0, t2.isAbsoluteUrl)(e3)) return !0;
    try {
      const r3 = (0, t2.getLocationOrigin)(), o2 = new URL(e3, r3);
      return o2.origin === r3 && (0, n2.hasBasePath)(o2.pathname);
    } catch {
      return !1;
    }
  }
}), uu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    getSortedRouteObjects: function() {
      return o2;
    },
    getSortedRoutes: function() {
      return r2;
    }
  });
  var n2 = class e3 {
    insert(e4) {
      this._insert(e4.split("/").filter(Boolean), [], !1);
    }
    smoosh() {
      return this._smoosh();
    }
    _smoosh(e4 = "/") {
      const t3 = [...this.children.keys()].sort();
      this.slugName !== null && t3.splice(t3.indexOf("[]"), 1), this.restSlugName !== null && t3.splice(t3.indexOf("[...]"), 1), this.optionalRestSlugName !== null && t3.splice(t3.indexOf("[[...]]"), 1);
      const n3 = t3.map((t4) => this.children.get(t4)._smoosh(`${e4}${t4}/`)).reduce((e5, t4) => [...e5, ...t4], []);
      if (this.slugName !== null && n3.push(...this.children.get("[]")._smoosh(
        `${e4}[${this.slugName}]/`
      )), !this.placeholder) {
        const t4 = e4 === "/" ? "/" : e4.slice(0, -1);
        if (this.optionalRestSlugName != null) throw Object.defineProperty(new Error(
          `You cannot define a route with the same specificity as a optional catch-all route ("${t4}" and "${t4}[[...${this.optionalRestSlugName}]]").`
        ), "__NEXT_ERROR_CODE", {
          value: "E458",
          enumerable: !1,
          configurable: !0
        });
        n3.unshift(t4);
      }
      return this.restSlugName !== null && n3.push(...this.children.get("[...]")._smoosh(
        `${e4}[...${this.restSlugName}]/`
      )), this.optionalRestSlugName !== null && n3.push(
        ...this.children.get("[[...]]")._smoosh(`${e4}[[...${this.optionalRestSlugName}]]/`)
      ), n3;
    }
    _insert(t3, n3, r3) {
      if (t3.length === 0) return void (this.placeholder = !1);
      if (r3) throw Object.defineProperty(new Error(
        "Catch-all must be the last part of the URL."
      ), "__NEXT_ERROR_CODE", {
        value: "E392",
        enumerable: !1,
        configurable: !0
      });
      let o3 = t3[0];
      if (o3.startsWith("[") && o3.endsWith("]")) {
        let s2 = function(e4, t4) {
          if (e4 !== null && e4 !== t4) throw Object.defineProperty(new Error(
            `You cannot use different slug names for the same dynamic path ('${e4}' !== '${t4}').`
          ), "__NEXT_ERROR_CODE", {
            value: "E337",
            enumerable: !1,
            configurable: !0
          });
          n3.forEach((e5) => {
            if (e5 === t4) throw Object.defineProperty(new Error(
              `You cannot have the same slug name "${t4}" repeat within a single dynamic path`
            ), "__NEXT_ERROR_CODE", {
              value: "E247",
              enumerable: !1,
              configurable: !0
            });
            if (e5.replace(/\W/g, "") === o3.replace(/\W/g, "")) throw Object.defineProperty(
              new Error(`You cannot have the slug names "${e5}" and "${t4}" differ only by non-word symbols within a single dynamic path`),
              "__NEXT_ERROR_CODE",
              {
                value: "E499",
                enumerable: !1,
                configurable: !0
              }
            );
          }), n3.push(t4);
        }, i2 = o3.slice(1, -1), a2 = !1;
        if (i2.startsWith("[") && i2.endsWith("]") && (i2 = i2.slice(1, -1), a2 = !0), i2.startsWith("\u2026")) throw Object.defineProperty(new Error(
          `Detected a three-dot character ('\u2026') at ('${i2}'). Did you mean ('...')?`
        ), "__NEXT_ERROR_CODE", {
          value: "E147",
          enumerable: !1,
          configurable: !0
        });
        if (i2.startsWith("...") && (i2 = i2.substring(3), r3 = !0), i2.startsWith("[") || i2.endsWith("]")) throw Object.defineProperty(new Error(
          `Segment names may not start or end with extra brackets ('${i2}').`
        ), "__NEXT_ERROR_CODE", {
          value: "E421",
          enumerable: !1,
          configurable: !0
        });
        if (i2.startsWith(".")) throw Object.defineProperty(new Error(
          `Segment names may not start with erroneous periods ('${i2}').`
        ), "__NEXT_ERROR_CODE", {
          value: "E288",
          enumerable: !1,
          configurable: !0
        });
        if (r3)
          if (a2) {
            if (this.restSlugName != null) throw Object.defineProperty(new Error(
              `You cannot use both an required and optional catch-all route at the same level ("[...${this.restSlugName}]" and "${t3[0]}" ).`
            ), "__NEXT_ERROR_CODE", {
              value: "E299",
              enumerable: !1,
              configurable: !0
            });
            s2(this.optionalRestSlugName, i2), this.optionalRestSlugName = i2, o3 = "[[...]]";
          } else {
            if (this.optionalRestSlugName != null) throw Object.defineProperty(new Error(
              `You cannot use both an optional and required catch-all route at the same level ("[[...${this.optionalRestSlugName}]]" and "${t3[0]}").`
            ), "__NEXT_ERROR_CODE", {
              value: "E300",
              enumerable: !1,
              configurable: !0
            });
            s2(this.restSlugName, i2), this.restSlugName = i2, o3 = "[...]";
          }
        else {
          if (a2) throw Object.defineProperty(
            new Error(`Optional route parameters are not yet supported ("${t3[0]}").`),
            "__NEXT_ERROR_CODE",
            {
              value: "E435",
              enumerable: !1,
              configurable: !0
            }
          );
          s2(this.slugName, i2), this.slugName = i2, o3 = "[]";
        }
      }
      this.children.has(o3) || this.children.set(o3, new e3()), this.children.get(o3)._insert(t3.slice(1), n3, r3);
    }
    constructor() {
      this.placeholder = !0, this.children = /* @__PURE__ */ new Map(), this.slugName = null, this.restSlugName = null, this.optionalRestSlugName = null;
    }
  };
  function r2(e3) {
    const t3 = new n2();
    return e3.forEach((e4) => t3.insert(e4)), t3.smoosh();
  }
  function o2(e3, t3) {
    const n3 = {}, o3 = [];
    for (let r3 = 0; r3 < e3.length; r3++) {
      const i2 = t3(e3[r3]);
      n3[i2] = r3, o3[r3] = i2;
    }
    return r2(o3).map((t4) => e3[n3[t4]]);
  }
}), du = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "isDynamicRoute", {
    enumerable: !0,
    get: function() {
      return o2;
    }
  });
  var t2 = Wl(), n2 = /\/[^/]*\[[^/]+\][^/]*(?=\/|$)/, r2 = /\/\[[^/]+\](?=\/|$)/;
  function o2(e3, o3 = !0) {
    return (0, t2.isInterceptionRouteAppPath)(e3) && (e3 = (0, t2.extractInterceptionRouteInformation)(e3).interceptedRoute), o3 ? r2.test(e3) : n2.test(e3);
  }
}), fu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    getSortedRouteObjects: function() {
      return n2.getSortedRouteObjects;
    },
    getSortedRoutes: function() {
      return n2.getSortedRoutes;
    },
    isDynamicRoute: function() {
      return r2.isDynamicRoute;
    }
  });
  var n2 = uu(), r2 = du();
}), hu = a((e2, t2) => {
  (() => {
    typeof __nccwpck_require__ < "u" && (__nccwpck_require__.ab = __dirname + "/");
    var e3 = {};
    (() => {
      var t3 = e3;
      function n2(e4, t4) {
        t4 === void 0 && (t4 = {});
        for (var n3 = (function(e5) {
          for (var t5 = [], n4 = 0; n4 < e5.length; ) {
            var r4 = e5[n4];
            if (r4 !== "*" && r4 !== "+" && r4 !== "?")
              if (r4 !== "\\")
                if (r4 !== "{")
                  if (r4 !== "}")
                    if (r4 !== ":")
                      if (r4 !== "(") t5.push({
                        type: "CHAR",
                        index: n4,
                        value: e5[n4++]
                      });
                      else {
                        var o4 = 1, i3 = "";
                        if (e5[s4 = n4 + 1] === "?") throw new TypeError(
                          'Pattern cannot start with "?" at '.concat(s4)
                        );
                        for (; s4 < e5.length; )
                          if (e5[s4] !== "\\") {
                            if (e5[s4] === ")") {
                              if (--o4 === 0) {
                                s4++;
                                break;
                              }
                            } else if (e5[s4] === "(" && (o4++, e5[s4 + 1] !== "?"))
                              throw new TypeError("Capturing groups are not allowed at ".concat(s4));
                            i3 += e5[s4++];
                          } else i3 += e5[s4++] + e5[s4++];
                        if (o4) throw new TypeError("Unbalanced pattern at ".concat(n4));
                        if (!i3) throw new TypeError("Missing pattern at ".concat(n4));
                        t5.push({
                          type: "PATTERN",
                          index: n4,
                          value: i3
                        }), n4 = s4;
                      }
                    else {
                      for (var a4 = "", s4 = n4 + 1; s4 < e5.length; ) {
                        var c4 = e5.charCodeAt(s4);
                        if (!(c4 >= 48 && c4 <= 57 || c4 >= 65 && c4 <= 90 || c4 >= 97 && c4 <= 122 || c4 === 95)) break;
                        a4 += e5[s4++];
                      }
                      if (!a4) throw new TypeError("Missing parameter name at ".concat(n4));
                      t5.push({
                        type: "NAME",
                        index: n4,
                        value: a4
                      }), n4 = s4;
                    }
                  else t5.push({
                    type: "CLOSE",
                    index: n4,
                    value: e5[n4++]
                  });
                else t5.push({
                  type: "OPEN",
                  index: n4,
                  value: e5[n4++]
                });
              else t5.push({
                type: "ESCAPED_CHAR",
                index: n4++,
                value: e5[n4++]
              });
            else t5.push({
              type: "MODIFIER",
              index: n4,
              value: e5[n4++]
            });
          }
          return t5.push({
            type: "END",
            index: n4,
            value: ""
          }), t5;
        })(e4), r3 = t4.prefixes, o3 = r3 === void 0 ? "./" : r3, a3 = t4.delimiter, s3 = a3 === void 0 ? "/#?" : a3, c3 = [], l2 = 0, u2 = 0, d2 = "", f2 = function(e5) {
          if (u2 < n3.length && n3[u2].type === e5) return n3[u2++].value;
        }, h2 = function(e5) {
          var t5 = f2(e5);
          if (t5 !== void 0) return t5;
          var r4 = n3[u2], o4 = r4.type, i3 = r4.index;
          throw new TypeError("Unexpected ".concat(o4, " at ").concat(i3, ", expected ").concat(e5));
        }, p2 = function() {
          for (var e5, t5 = ""; e5 = f2("CHAR") || f2("ESCAPED_CHAR"); ) t5 += e5;
          return t5;
        }, m2 = function(e5) {
          var t5 = c3[c3.length - 1], n4 = e5 || (t5 && typeof t5 == "string" ? t5 : "");
          if (t5 && !n4) throw new TypeError(
            'Must have text between two parameters, missing text after "'.concat(t5.name, '"')
          );
          return !n4 || (function(e6) {
            for (var t6 = 0, n5 = s3; t6 < n5.length; t6++) {
              var r4 = n5[t6];
              if (e6.indexOf(r4) > -1) return !0;
            }
            return !1;
          })(n4) ? "[^".concat(i2(s3), "]+?") : "(?:(?!".concat(i2(n4), ")[^").concat(
            i2(s3),
            "])+?"
          );
        }; u2 < n3.length; ) {
          var g2 = f2("CHAR"), y2 = f2("NAME"), v2 = f2("PATTERN");
          if (y2 || v2) {
            var b2 = g2 || "";
            o3.indexOf(b2) === -1 && (d2 += b2, b2 = ""), d2 && (c3.push(d2), d2 = ""), c3.push({
              name: y2 || l2++,
              prefix: b2,
              suffix: "",
              pattern: v2 || m2(b2),
              modifier: f2("MODIFIER") || ""
            });
          } else {
            var _2 = g2 || f2("ESCAPED_CHAR");
            if (_2) d2 += _2;
            else if (d2 && (c3.push(d2), d2 = ""), f2("OPEN")) {
              b2 = p2();
              var w2 = f2("NAME") || "", x2 = f2("PATTERN") || "", E2 = p2();
              h2("CLOSE"), c3.push({
                name: w2 || (x2 ? l2++ : ""),
                pattern: w2 && !x2 ? m2(b2) : x2,
                prefix: b2,
                suffix: E2,
                modifier: f2("MODIFIER") || ""
              });
            } else h2("END");
          }
        }
        return c3;
      }
      function r2(e4, t4) {
        t4 === void 0 && (t4 = {});
        var n3 = a2(t4), r3 = t4.encode, o3 = r3 === void 0 ? function(e5) {
          return e5;
        } : r3, i3 = t4.validate, s3 = i3 === void 0 || i3, c3 = e4.map(function(e5) {
          if (typeof e5 == "object") return new RegExp("^(?:".concat(e5.pattern, ")$"), n3);
        });
        return function(t5) {
          for (var n4 = "", r4 = 0; r4 < e4.length; r4++) {
            var i4 = e4[r4];
            if (typeof i4 != "string") {
              var a3 = t5 ? t5[i4.name] : void 0, l2 = i4.modifier === "?" || i4.modifier === "*", u2 = i4.modifier === "*" || i4.modifier === "+";
              if (Array.isArray(a3)) {
                if (!u2) throw new TypeError('Expected "'.concat(
                  i4.name,
                  '" to not repeat, but got an array'
                ));
                if (a3.length === 0) {
                  if (l2) continue;
                  throw new TypeError('Expected "'.concat(i4.name, '" to not be empty'));
                }
                for (var d2 = 0; d2 < a3.length; d2++) {
                  var f2 = o3(a3[d2], i4);
                  if (s3 && !c3[r4].test(f2)) throw new TypeError('Expected all "'.concat(i4.name, '" to match "').concat(i4.pattern, '", but got "').concat(
                    f2,
                    '"'
                  ));
                  n4 += i4.prefix + f2 + i4.suffix;
                }
              } else if (typeof a3 != "string" && typeof a3 != "number") {
                if (!l2) {
                  var h2 = u2 ? "an array" : "a string";
                  throw new TypeError('Expected "'.concat(i4.name, '" to be ').concat(h2));
                }
              } else {
                if (f2 = o3(String(a3), i4), s3 && !c3[r4].test(f2)) throw new TypeError('Expected "'.concat(
                  i4.name,
                  '" to match "'
                ).concat(i4.pattern, '", but got "').concat(f2, '"'));
                n4 += i4.prefix + f2 + i4.suffix;
              }
            } else n4 += i4;
          }
          return n4;
        };
      }
      function o2(e4, t4, n3) {
        n3 === void 0 && (n3 = {});
        var r3 = n3.decode, o3 = r3 === void 0 ? function(e5) {
          return e5;
        } : r3;
        return function(n4) {
          var r4 = e4.exec(n4);
          if (!r4) return !1;
          for (var i3 = r4[0], a3 = r4.index, s3 = /* @__PURE__ */ Object.create(null), c3 = function(e5) {
            if (r4[e5] === void 0) return "continue";
            var n5 = t4[e5 - 1];
            n5.modifier === "*" || n5.modifier === "+" ? s3[n5.name] = r4[e5].split(n5.prefix + n5.suffix).map(function(e6) {
              return o3(e6, n5);
            }) : s3[n5.name] = o3(r4[e5], n5);
          }, l2 = 1; l2 < r4.length; l2++) c3(l2);
          return {
            path: i3,
            index: a3,
            params: s3
          };
        };
      }
      function i2(e4) {
        return e4.replace(/([.+*?=^!:${}()[\]|/\\])/g, "\\$1");
      }
      function a2(e4) {
        return e4 && e4.sensitive ? "" : "i";
      }
      function s2(e4, t4, n3) {
        n3 === void 0 && (n3 = {});
        for (var r3 = n3.strict, o3 = r3 !== void 0 && r3, s3 = n3.start, c3 = s3 === void 0 || s3, l2 = n3.end, u2 = l2 === void 0 || l2, d2 = n3.encode, f2 = d2 === void 0 ? function(e5) {
          return e5;
        } : d2, h2 = n3.delimiter, p2 = h2 === void 0 ? "/#?" : h2, m2 = n3.endsWith, g2 = "[".concat(i2(m2 === void 0 ? "" : m2), "]|$"), y2 = "[".concat(i2(p2), "]"), v2 = c3 ? "^" : "", b2 = 0, _2 = e4; b2 < _2.length; b2++) {
          var w2 = _2[b2];
          if (typeof w2 == "string") v2 += i2(f2(w2));
          else {
            var x2 = i2(f2(w2.prefix)), E2 = i2(f2(w2.suffix));
            if (w2.pattern)
              if (t4 && t4.push(w2), x2 || E2)
                if (w2.modifier === "+" || w2.modifier === "*") {
                  var C2 = w2.modifier === "*" ? "?" : "";
                  v2 += "(?:".concat(x2, "((?:").concat(w2.pattern, ")(?:").concat(E2).concat(
                    x2,
                    "(?:"
                  ).concat(w2.pattern, "))*)").concat(E2, ")").concat(C2);
                } else v2 += "(?:".concat(x2, "(").concat(w2.pattern, ")").concat(E2, ")").concat(w2.modifier);
              else {
                if (w2.modifier === "+" || w2.modifier === "*") throw new TypeError(
                  'Can not repeat "'.concat(w2.name, '" without a prefix and suffix')
                );
                v2 += "(".concat(w2.pattern, ")").concat(w2.modifier);
              }
            else v2 += "(?:".concat(x2).concat(E2, ")").concat(w2.modifier);
          }
        }
        if (u2) o3 || (v2 += "".concat(y2, "?")), v2 += n3.endsWith ? "(?=".concat(g2, ")") : "$";
        else {
          var S2 = e4[e4.length - 1], R2 = typeof S2 == "string" ? y2.indexOf(S2[S2.length - 1]) > -1 : S2 === void 0;
          o3 || (v2 += "(?:".concat(y2, "(?=").concat(g2, "))?")), R2 || (v2 += "(?=".concat(
            y2,
            "|"
          ).concat(g2, ")"));
        }
        return new RegExp(v2, a2(n3));
      }
      function c2(e4, t4, r3) {
        return e4 instanceof RegExp ? (function(e5, t5) {
          if (!t5) return e5;
          for (var n3 = /\((?:\?<(.*?)>)?(?!\?)/g, r4 = 0, o3 = n3.exec(e5.source); o3; ) t5.push({
            name: o3[1] || r4++,
            prefix: "",
            suffix: "",
            modifier: "",
            pattern: ""
          }), o3 = n3.exec(e5.source);
          return e5;
        })(e4, t4) : Array.isArray(e4) ? (function(e5, t5, n3) {
          var r4 = e5.map(function(e6) {
            return c2(e6, t5, n3).source;
          });
          return new RegExp("(?:".concat(r4.join("|"), ")"), a2(n3));
        })(e4, t4, r3) : (function(e5, t5, r4) {
          return s2(n2(e5, r4), t5, r4);
        })(e4, t4, r3);
      }
      Object.defineProperty(t3, "__esModule", {
        value: !0
      }), t3.pathToRegexp = t3.tokensToRegexp = t3.regexpToFunction = t3.match = t3.tokensToFunction = t3.compile = t3.parse = void 0, t3.parse = n2, t3.compile = function(e4, t4) {
        return r2(n2(e4, t4), t4);
      }, t3.tokensToFunction = r2, t3.match = function(e4, t4) {
        var n3 = [];
        return o2(c2(e4, n3, t4), n3, t4);
      }, t3.regexpToFunction = o2, t3.tokensToRegexp = s2, t3.pathToRegexp = c2;
    })(), t2.exports = e3;
  })();
}), pu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    PARAM_SEPARATOR: function() {
      return n2;
    },
    hasAdjacentParameterIssues: function() {
      return r2;
    },
    normalizeAdjacentParameters: function() {
      return o2;
    },
    normalizeTokensForRegexp: function() {
      return i2;
    },
    stripNormalizedSeparators: function() {
      return a2;
    },
    stripParameterSeparators: function() {
      return s2;
    }
  });
  var n2 = "_NEXTSEP_";
  function r2(e3) {
    return typeof e3 == "string" && (!!/\/\(\.{1,3}\):[^/\s]+/.test(e3) || !!/:[a-zA-Z_][a-zA-Z0-9_]*:[a-zA-Z_][a-zA-Z0-9_]*/.test(e3));
  }
  function o2(e3) {
    let t3 = e3;
    return t3 = t3.replace(/(\([^)]*\)):([^/\s]+)/g, `$1${n2}:$2`), t3 = t3.replace(/:([^:/\s)]+)(?=:)/g, `:$1${n2}`), t3;
  }
  function i2(e3) {
    return e3.map((e4) => typeof e4 == "object" && e4 !== null && "modifier" in e4 && (e4.modifier === "*" || e4.modifier === "+") && "prefix" in e4 && "suffix" in e4 && e4.prefix === "" && e4.suffix === "" ? {
      ...e4,
      prefix: "/"
    } : e4);
  }
  function a2(e3) {
    return e3.replace(new RegExp(`\\)${n2}`, "g"), ")");
  }
  function s2(e3) {
    const t3 = {};
    for (const [r3, o3] of Object.entries(e3)) typeof o3 == "string" ? t3[r3] = o3.replace(new RegExp(
      `^${n2}`
    ), "") : Array.isArray(o3) ? t3[r3] = o3.map(
      (e4) => typeof e4 == "string" ? e4.replace(new RegExp(`^${n2}`), "") : e4
    ) : t3[r3] = o3;
    return t3;
  }
}), mu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    safeCompile: function() {
      return i2;
    },
    safePathToRegexp: function() {
      return o2;
    },
    safeRegexpToFunction: function() {
      return a2;
    },
    safeRouteMatcher: function() {
      return s2;
    }
  });
  var n2 = hu(), r2 = pu();
  function o2(e3, t3, o3) {
    if (typeof e3 != "string") return (0, n2.pathToRegexp)(e3, t3, o3);
    const i3 = (0, r2.hasAdjacentParameterIssues)(e3), a3 = i3 ? (0, r2.normalizeAdjacentParameters)(e3) : e3;
    try {
      return (0, n2.pathToRegexp)(a3, t3, o3);
    } catch (s3) {
      if (!i3) try {
        const i4 = (0, r2.normalizeAdjacentParameters)(e3);
        return (0, n2.pathToRegexp)(i4, t3, o3);
      } catch {
        throw s3;
      }
      throw s3;
    }
  }
  function i2(e3, t3) {
    const o3 = (0, r2.hasAdjacentParameterIssues)(e3), i3 = o3 ? (0, r2.normalizeAdjacentParameters)(e3) : e3;
    try {
      const e4 = (0, n2.compile)(i3, t3);
      return o3 ? (t4) => (0, r2.stripNormalizedSeparators)(e4(t4)) : e4;
    } catch (a3) {
      if (!o3) try {
        const o4 = (0, r2.normalizeAdjacentParameters)(e3), i4 = (0, n2.compile)(o4, t3);
        return (e4) => (0, r2.stripNormalizedSeparators)(i4(e4));
      } catch {
        throw a3;
      }
      throw a3;
    }
  }
  function a2(e3, t3) {
    const o3 = (0, n2.regexpToFunction)(e3, t3 || []);
    return (e4) => {
      const t4 = o3(e4);
      return !!t4 && {
        ...t4,
        params: (0, r2.stripParameterSeparators)(t4.params)
      };
    };
  }
  function s2(e3) {
    return (t3) => {
      const n3 = e3(t3);
      return !!n3 && (0, r2.stripParameterSeparators)(n3);
    };
  }
}), gu = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "getRouteMatcher", {
    enumerable: !0,
    get: function() {
      return r2;
    }
  });
  var t2 = Xl(), n2 = mu();
  function r2({
    re: e3,
    groups: r3
  }) {
    return (0, n2.safeRouteMatcher)((n3) => {
      const o2 = e3.exec(n3);
      if (!o2) return !1;
      const i2 = (e4) => {
        try {
          return decodeURIComponent(e4);
        } catch {
          throw Object.defineProperty(
            new t2.DecodeError("failed to decode param"),
            "__NEXT_ERROR_CODE",
            {
              value: "E528",
              enumerable: !1,
              configurable: !0
            }
          );
        }
      }, a2 = {};
      for (const [e4, t3] of Object.entries(r3)) {
        const n4 = o2[t3.pos];
        n4 !== void 0 && (t3.repeat ? a2[e4] = n4.split("/").map((e5) => i2(e5)) : a2[e4] = i2(n4));
      }
      return a2;
    });
  }
}), yu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    ACTION_SUFFIX: function() {
      return h2;
    },
    APP_DIR_ALIAS: function() {
      return $2;
    },
    CACHE_ONE_YEAR_SECONDS: function() {
      return A2;
    },
    DOT_NEXT_ALIAS: function() {
      return L2;
    },
    ESLINT_DEFAULT_DIRS: function() {
      return oe2;
    },
    GSP_NO_RETURNED_VALUE: function() {
      return Q2;
    },
    GSSP_COMPONENT_MEMBER_ERROR: function() {
      return te2;
    },
    GSSP_NO_RETURNED_VALUE: function() {
      return J2;
    },
    HTML_CONTENT_TYPE_HEADER: function() {
      return r2;
    },
    INFINITE_CACHE: function() {
      return P2;
    },
    INSTRUMENTATION_HOOK_FILENAME: function() {
      return D2;
    },
    JSON_CONTENT_TYPE_HEADER: function() {
      return o2;
    },
    MATCHED_PATH_HEADER: function() {
      return s2;
    },
    MIDDLEWARE_FILENAME: function() {
      return O2;
    },
    MIDDLEWARE_LOCATION_REGEXP: function() {
      return T2;
    },
    NEXT_BODY_SUFFIX: function() {
      return g2;
    },
    NEXT_CACHE_IMPLICIT_TAG_ID: function() {
      return R2;
    },
    NEXT_CACHE_REVALIDATED_TAGS_HEADER: function() {
      return b2;
    },
    NEXT_CACHE_REVALIDATE_TAG_TOKEN_HEADER: function() {
      return _2;
    },
    NEXT_CACHE_ROOT_PARAM_TAG_ID: function() {
      return k2;
    },
    NEXT_CACHE_SOFT_TAG_MAX_LENGTH: function() {
      return S2;
    },
    NEXT_CACHE_TAGS_HEADER: function() {
      return v2;
    },
    NEXT_CACHE_TAG_MAX_ITEMS: function() {
      return E2;
    },
    NEXT_CACHE_TAG_MAX_LENGTH: function() {
      return C2;
    },
    NEXT_DATA_SUFFIX: function() {
      return p2;
    },
    NEXT_INTERCEPTION_MARKER_PREFIX: function() {
      return a2;
    },
    NEXT_META_SUFFIX: function() {
      return m2;
    },
    NEXT_NAV_DEPLOYMENT_ID_HEADER: function() {
      return y2;
    },
    NEXT_QUERY_PARAM_PREFIX: function() {
      return i2;
    },
    NEXT_RESUME_HEADER: function() {
      return w2;
    },
    NEXT_RESUME_STATE_LENGTH_HEADER: function() {
      return x2;
    },
    NON_STANDARD_NODE_ENV: function() {
      return ne2;
    },
    PAGES_DIR_ALIAS: function() {
      return N2;
    },
    PRERENDER_REVALIDATE_HEADER: function() {
      return c2;
    },
    PRERENDER_REVALIDATE_ONLY_GENERATED_HEADER: function() {
      return l2;
    },
    PROXY_FILENAME: function() {
      return j2;
    },
    PROXY_LOCATION_REGEXP: function() {
      return M2;
    },
    PUBLIC_DIR_MIDDLEWARE_CONFLICT: function() {
      return K2;
    },
    ROOT_DIR_ALIAS: function() {
      return I2;
    },
    RSC_ACTION_CLIENT_WRAPPER_ALIAS: function() {
      return W2;
    },
    RSC_ACTION_ENCRYPTION_ALIAS: function() {
      return H2;
    },
    RSC_ACTION_PROXY_ALIAS: function() {
      return z2;
    },
    RSC_ACTION_VALIDATE_ALIAS: function() {
      return V2;
    },
    RSC_CACHE_WRAPPER_ALIAS: function() {
      return B2;
    },
    RSC_DYNAMIC_IMPORT_WRAPPER_ALIAS: function() {
      return U2;
    },
    RSC_MOD_REF_PROXY_ALIAS: function() {
      return F2;
    },
    RSC_SEGMENTS_DIR_SUFFIX: function() {
      return u2;
    },
    RSC_SEGMENT_SUFFIX: function() {
      return d2;
    },
    RSC_SUFFIX: function() {
      return f2;
    },
    SERVER_PROPS_EXPORT_ERROR: function() {
      return Y2;
    },
    SERVER_PROPS_GET_INIT_PROPS_CONFLICT: function() {
      return G2;
    },
    SERVER_PROPS_SSG_CONFLICT: function() {
      return q2;
    },
    SERVER_RUNTIME: function() {
      return ie2;
    },
    SSG_FALLBACK_EXPORT_ERROR: function() {
      return re2;
    },
    SSG_GET_INITIAL_PROPS_CONFLICT: function() {
      return X2;
    },
    STATIC_STATUS_PAGE_GET_INITIAL_PROPS_ERROR: function() {
      return Z2;
    },
    TEXT_PLAIN_CONTENT_TYPE_HEADER: function() {
      return n2;
    },
    UNSTABLE_REVALIDATE_RENAME_ERROR: function() {
      return ee2;
    },
    WEBPACK_LAYERS: function() {
      return ce2;
    },
    WEBPACK_RESOURCE_QUERIES: function() {
      return le2;
    },
    WEB_SOCKET_MAX_RECONNECTIONS: function() {
      return ae2;
    }
  });
  var n2 = "text/plain", r2 = "text/html; charset=utf-8", o2 = "application/json; charset=utf-8", i2 = "nxtP", a2 = "nxtI", s2 = "x-matched-path", c2 = "x-prerender-revalidate", l2 = "x-prerender-revalidate-if-generated", u2 = ".segments", d2 = ".segment.rsc", f2 = ".rsc", h2 = ".action", p2 = ".json", m2 = ".meta", g2 = ".body", y2 = "x-nextjs-deployment-id", v2 = "x-next-cache-tags", b2 = "x-next-revalidated-tags", _2 = "x-next-revalidate-tag-token", w2 = "next-resume", x2 = "x-next-resume-state-length", E2 = 128, C2 = 256, S2 = 1024, R2 = "_N_T_", k2 = "_N_RP_", A2 = 31536e3, P2 = 4294967294, O2 = "middleware", T2 = `(?:src/)?${O2}`, j2 = "proxy", M2 = `(?:src/)?${j2}`, D2 = "instrumentation", N2 = "private-next-pages", L2 = "private-dot-next", I2 = "private-next-root-dir", $2 = "private-next-app-dir", F2 = "private-next-rsc-mod-ref-proxy", V2 = "private-next-rsc-action-validate", z2 = "private-next-rsc-server-reference", B2 = "private-next-rsc-cache-wrapper", U2 = "private-next-rsc-track-dynamic-import", H2 = "private-next-rsc-action-encryption", W2 = "private-next-rsc-action-client-wrapper", K2 = "You can not have a '_next' folder inside of your public folder. This conflicts with the internal '/_next' route. https://nextjs.org/docs/messages/public-next-folder-conflict", X2 = "You can not use getInitialProps with getStaticProps. To use SSG, please remove your getInitialProps", G2 = "You can not use getInitialProps with getServerSideProps. Please remove getInitialProps.", q2 = "You can not use getStaticProps or getStaticPaths with getServerSideProps. To use SSG, please remove getServerSideProps", Z2 = "can not have getInitialProps/getServerSideProps, https://nextjs.org/docs/messages/404-get-initial-props", Y2 = "pages with `getServerSideProps` can not be exported. See more info here: https://nextjs.org/docs/messages/gssp-export", Q2 = "Your `getStaticProps` function did not return an object. Did you forget to add a `return`?", J2 = "Your `getServerSideProps` function did not return an object. Did you forget to add a `return`?", ee2 = "The `unstable_revalidate` property is available for general use.\nPlease use `revalidate` instead.", te2 = "can not be attached to a page's component and must be exported from the page. See more info here: https://nextjs.org/docs/messages/gssp-component-member", ne2 = 'You are using a non-standard "NODE_ENV" value in your environment. This creates inconsistencies in the project and is strongly advised against. Read more: https://nextjs.org/docs/messages/non-standard-node-env', re2 = "Pages with `fallback` enabled in `getStaticPaths` can not be exported. See more info here: https://nextjs.org/docs/messages/ssg-fallback-true-export", oe2 = ["app", "pages", "components", "lib", "src"], ie2 = {
    edge: "edge",
    experimentalEdge: "experimental-edge",
    nodejs: "nodejs"
  }, ae2 = 12, se2 = {
    shared: "shared",
    reactServerComponents: "rsc",
    serverSideRendering: "ssr",
    actionBrowser: "action-browser",
    apiNode: "api-node",
    apiEdge: "api-edge",
    middleware: "middleware",
    instrument: "instrument",
    edgeAsset: "edge-asset",
    appPagesBrowser: "app-pages-browser",
    pagesDirBrowser: "pages-dir-browser",
    pagesDirEdge: "pages-dir-edge",
    pagesDirNode: "pages-dir-node"
  }, ce2 = {
    ...se2,
    GROUP: {
      builtinReact: [se2.reactServerComponents, se2.actionBrowser],
      serverOnly: [se2.reactServerComponents, se2.actionBrowser, se2.instrument, se2.middleware],
      neutralTarget: [se2.apiNode, se2.apiEdge],
      clientOnly: [se2.serverSideRendering, se2.appPagesBrowser],
      bundled: [
        se2.reactServerComponents,
        se2.actionBrowser,
        se2.serverSideRendering,
        se2.appPagesBrowser,
        se2.shared,
        se2.instrument,
        se2.middleware
      ],
      appPages: [
        se2.reactServerComponents,
        se2.serverSideRendering,
        se2.appPagesBrowser,
        se2.actionBrowser
      ]
    }
  }, le2 = {
    edgeSSREntry: "__next_edge_ssr_entry__",
    metadata: "__next_metadata__",
    metadataRoute: "__next_metadata_route__",
    metadataImageMeta: "__next_metadata_image_meta__"
  };
}), vu = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "escapeStringRegexp", {
    enumerable: !0,
    get: function() {
      return r2;
    }
  });
  var t2 = /[|\\{}()[\]^$+*?.-]/, n2 = /[|\\{}()[\]^$+*?.-]/g;
  function r2(e3) {
    return t2.test(e3) ? e3.replace(n2, "\\$&") : e3;
  }
}), bu = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "parseLoaderTree", {
    enumerable: !0,
    get: function() {
      return n2;
    }
  });
  var t2 = Jc();
  function n2(e3) {
    const [n3, r2, o2, i2] = e3, {
      layout: a2,
      template: s2
    } = o2;
    let {
      page: c2
    } = o2;
    return c2 = n3 === t2.DEFAULT_SEGMENT_KEY ? o2.defaultPage : c2, {
      page: c2,
      segment: n3,
      modules: o2,
      conventionPath: a2?.[1] || s2?.[1] || c2?.[1],
      parallelRoutes: r2,
      staticSiblings: i2
    };
  }
}), _u = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    isInterceptionAppRoute: function() {
      return c2;
    },
    isNormalizedAppRoute: function() {
      return s2;
    },
    parseAppRouteSegment: function() {
      return a2;
    },
    parseAppRouteWithSlots: function() {
      return p2;
    },
    parseNormalizedAppRoute: function() {
      return h2;
    }
  });
  var n2 = ol(), r2 = Kl(), o2 = Wl();
  function i2(e3) {
    if (!/%5b|%5d/i.test(e3)) return e3;
    try {
      const t3 = decodeURIComponent(e3);
      return (0, r2.getSegmentParam)(t3) ? t3 : e3;
    } catch {
      return e3;
    }
  }
  function a2(e3) {
    if (e3 === "") return null;
    const t3 = o2.INTERCEPTION_ROUTE_MARKERS.find((t4) => e3.startsWith(t4)), n3 = (0, r2.getSegmentParam)(e3);
    return n3 ? {
      type: "dynamic",
      name: e3,
      param: n3,
      interceptionMarker: t3
    } : e3.startsWith("(") && e3.endsWith(")") ? {
      type: "route-group",
      name: e3,
      interceptionMarker: t3
    } : e3.startsWith("@") ? {
      type: "parallel-route",
      name: e3,
      interceptionMarker: t3
    } : {
      type: "static",
      name: e3,
      interceptionMarker: t3
    };
  }
  function s2(e3) {
    return e3.normalized;
  }
  function c2(e3) {
    return e3.interceptionMarker !== void 0 && e3.interceptingRoute !== void 0 && e3.interceptedRoute !== void 0;
  }
  var l2 = 0, u2 = 1, d2 = 2;
  function f2(e3, t3) {
    const r3 = e3.split("/").filter(Boolean), o3 = [];
    let s3, c3, h3;
    for (const l3 of r3) {
      const r4 = a2(i2(l3));
      if (r4) {
        if (r4.type === "route-group" && !(t3 & d2)) throw Object.defineProperty(new n2.InvariantError(`${e3} is being parsed as a normalized route, but it has a route group segment.`), "__NEXT_ERROR_CODE", {
          value: "E1151",
          enumerable: !1,
          configurable: !0
        });
        if (r4.type === "parallel-route" && !(t3 & u2)) throw Object.defineProperty(new n2.InvariantError(`${e3} is being parsed as a normalized route, but it has a parallel route segment.`), "__NEXT_ERROR_CODE", {
          value: "E1152",
          enumerable: !1,
          configurable: !0
        });
        if (o3.push(r4), r4.interceptionMarker) {
          const n3 = e3.split(r4.interceptionMarker);
          if (n3.length !== 2) throw Object.defineProperty(new Error(
            `Invalid interception route: ${e3}`
          ), "__NEXT_ERROR_CODE", {
            value: "E924",
            enumerable: !1,
            configurable: !0
          });
          c3 = f2(n3[0], t3), h3 = f2(n3[1], t3), s3 = r4.interceptionMarker;
        }
      }
    }
    const p3 = o3.filter((e4) => e4.type === "dynamic");
    return {
      normalized: t3 === l2,
      pathname: e3,
      segments: o3,
      dynamicSegments: p3,
      interceptionMarker: s3,
      interceptingRoute: c3,
      interceptedRoute: h3
    };
  }
  function h2(e3) {
    return f2(e3, l2);
  }
  function p2(e3) {
    return f2(e3, u2);
  }
}), wu = a((e2) => {
  function t2(e3) {
    switch (e3) {
      case "catchall-intercepted-(..)(..)":
      case "dynamic-intercepted-(..)(..)":
        return "(..)(..)";
      case "catchall-intercepted-(.)":
      case "dynamic-intercepted-(.)":
        return "(.)";
      case "catchall-intercepted-(..)":
      case "dynamic-intercepted-(..)":
        return "(..)";
      case "catchall-intercepted-(...)":
      case "dynamic-intercepted-(...)":
        return "(...)";
      default:
        return null;
    }
  }
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "interceptionPrefixFromParamType", {
    enumerable: !0,
    get: function() {
      return t2;
    }
  });
}), xu = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "resolveParamValue", {
    enumerable: !0,
    get: function() {
      return r2;
    }
  });
  var t2 = ol(), n2 = wu();
  function r2(e3, r3, o2, i2, a2) {
    switch (r3) {
      case "catchall":
      case "optional-catchall":
      case "catchall-intercepted-(..)(..)":
      case "catchall-intercepted-(.)":
      case "catchall-intercepted-(..)":
      case "catchall-intercepted-(...)":
        const s2 = [];
        for (let e4 = o2; e4 < i2.segments.length; e4++) {
          const t3 = i2.segments[e4];
          if (t3.type === "static") {
            let i3 = t3.name;
            const a3 = (0, n2.interceptionPrefixFromParamType)(r3);
            a3 && e4 === o2 && a3 === t3.interceptionMarker && (i3 = i3.replace(
              t3.interceptionMarker,
              ""
            )), s2.push(i3);
          } else {
            if (!a2.hasOwnProperty(t3.param.paramName)) {
              if (t3.param.paramType === "optional-catchall") break;
              return;
            }
            const e5 = a2[t3.param.paramName];
            Array.isArray(e5) ? s2.push(...e5) : s2.push(e5);
          }
        }
        if (s2.length > 0) return s2;
        if (r3 === "optional-catchall") return;
        throw Object.defineProperty(
          new t2.InvariantError(`Unexpected empty path segments match for a route "${i2.pathname}" with param "${e3}" of type "${r3}"`),
          "__NEXT_ERROR_CODE",
          {
            value: "E931",
            enumerable: !1,
            configurable: !0
          }
        );
      case "dynamic":
      case "dynamic-intercepted-(..)(..)":
      case "dynamic-intercepted-(.)":
      case "dynamic-intercepted-(..)":
      case "dynamic-intercepted-(...)":
        if (o2 < i2.segments.length) {
          const e4 = i2.segments[o2];
          return e4.type === "dynamic" && !a2.hasOwnProperty(e4.param.paramName) ? void 0 : (function(e5, t3, r4) {
            return e5.type === "dynamic" ? t3[e5.param.paramName] : (0, n2.interceptionPrefixFromParamType)(r4) === e5.interceptionMarker ? e5.name.replace(e5.interceptionMarker, "") : e5.name;
          })(e4, a2, r3);
        }
        return;
    }
  }
}), Eu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    PARAMETER_PATTERN: function() {
      return c2;
    },
    getDynamicParam: function() {
      return s2;
    },
    interpolateParallelRouteParams: function() {
      return a2;
    },
    parseMatchedParameter: function() {
      return u2;
    },
    parseParameter: function() {
      return l2;
    }
  });
  var n2 = ol(), r2 = bu(), o2 = _u(), i2 = xu();
  function a2(e3, t3, a3, s3) {
    const c3 = structuredClone(t3), l3 = [{
      tree: e3,
      depth: 0
    }], u3 = (0, o2.parseNormalizedAppRoute)(a3);
    for (; l3.length > 0; ) {
      const {
        tree: e4,
        depth: t4
      } = l3.pop(), {
        segment: a4,
        parallelRoutes: d2
      } = (0, r2.parseLoaderTree)(e4), f2 = (0, o2.parseAppRouteSegment)(a4);
      if (f2?.type === "dynamic" && !c3.hasOwnProperty(f2.param.paramName) && !s3?.has(f2.param.paramName)) {
        const {
          paramName: e5,
          paramType: r3
        } = f2.param, o3 = (0, i2.resolveParamValue)(e5, r3, t4, u3, c3);
        if (o3 !== void 0) c3[e5] = o3;
        else if (r3 !== "optional-catchall") throw Object.defineProperty(new n2.InvariantError(
          `Could not resolve param value for segment: ${e5}`
        ), "__NEXT_ERROR_CODE", {
          value: "E932",
          enumerable: !1,
          configurable: !0
        });
      }
      let h2 = t4;
      f2 && f2.type !== "route-group" && f2.type !== "parallel-route" && h2++;
      for (const n3 of Object.values(d2)) l3.push({
        tree: n3,
        depth: h2
      });
    }
    return c3;
  }
  function s2(e3, t3, r3, o3, i3) {
    let a3 = (function(e4, t4, n3) {
      let r4 = e4[t4];
      if (n3?.has(t4)) {
        const [e5] = n3.get(t4);
        r4 = e5;
      } else Array.isArray(r4) ? r4 = r4.map((e5) => encodeURIComponent(e5)) : typeof r4 == "string" && (r4 = encodeURIComponent(r4));
      return r4;
    })(e3, t3, o3);
    if (!a3 || a3.length === 0) {
      if (r3 === "oc") return {
        param: t3,
        value: null,
        type: r3,
        treeSegment: [t3, "", r3, i3]
      };
      throw Object.defineProperty(
        new n2.InvariantError(`Missing value for segment key: "${t3}" with dynamic param type: ${r3}`),
        "__NEXT_ERROR_CODE",
        {
          value: "E864",
          enumerable: !1,
          configurable: !0
        }
      );
    }
    return {
      param: t3,
      value: a3,
      treeSegment: [t3, Array.isArray(a3) ? a3.join("/") : a3, r3, i3],
      type: r3
    };
  }
  var c2 = /^([^[]*)\[((?:\[[^\]]*\])|[^\]]+)\](.*)$/;
  function l2(e3) {
    const t3 = e3.match(c2);
    return u2(t3 ? t3[2] : e3);
  }
  function u2(e3) {
    const t3 = e3.startsWith("[") && e3.endsWith("]");
    t3 && (e3 = e3.slice(1, -1));
    const n3 = e3.startsWith("...");
    return n3 && (e3 = e3.slice(3)), {
      key: e3,
      repeat: n3,
      optional: t3
    };
  }
}), Cu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    getNamedMiddlewareRegex: function() {
      return f2;
    },
    getNamedRouteRegex: function() {
      return d2;
    },
    getRouteRegex: function() {
      return c2;
    }
  });
  var n2 = yu(), r2 = Wl(), o2 = vu(), i2 = ou(), a2 = Eu();
  function s2(e3, t3, n3) {
    const s3 = {};
    let c3 = 1;
    const l3 = [];
    for (const u3 of (0, i2.removeTrailingSlash)(e3).slice(1).split("/")) {
      const e4 = r2.INTERCEPTION_ROUTE_MARKERS.find((e5) => u3.startsWith(e5)), i3 = u3.match(a2.PARAMETER_PATTERN);
      if (e4 && i3 && i3[2]) {
        const {
          key: t4,
          optional: n4,
          repeat: r3
        } = (0, a2.parseMatchedParameter)(i3[2]);
        s3[t4] = {
          pos: c3++,
          repeat: r3,
          optional: n4
        }, l3.push(`/${(0, o2.escapeStringRegexp)(e4)}([^/]+?)`);
      } else if (i3 && i3[2]) {
        const {
          key: e5,
          repeat: t4,
          optional: r3
        } = (0, a2.parseMatchedParameter)(i3[2]);
        s3[e5] = {
          pos: c3++,
          repeat: t4,
          optional: r3
        }, n3 && i3[1] && l3.push(`/${(0, o2.escapeStringRegexp)(i3[1])}`);
        let u4 = t4 ? r3 ? "(?:/(.+?))?" : "/(.+?)" : "/([^/]+?)";
        n3 && i3[1] && (u4 = u4.substring(1)), l3.push(u4);
      } else l3.push(`/${(0, o2.escapeStringRegexp)(u3)}`);
      t3 && i3 && i3[3] && l3.push((0, o2.escapeStringRegexp)(i3[3]));
    }
    return {
      parameterizedRoute: l3.join(""),
      groups: s3
    };
  }
  function c2(e3, {
    includeSuffix: t3 = !1,
    includePrefix: n3 = !1,
    excludeOptionalTrailingSlash: r3 = !1
  } = {}) {
    const {
      parameterizedRoute: o3,
      groups: i3
    } = s2(e3, t3, n3);
    let a3 = o3;
    return r3 || (a3 += "(?:/)?"), {
      re: new RegExp(`^${a3}$`),
      groups: i3
    };
  }
  function l2({
    interceptionMarker: e3,
    getSafeRouteKey: t3,
    segment: n3,
    routeKeys: r3,
    keyPrefix: i3,
    backreferenceDuplicateKeys: s3
  }) {
    const {
      key: c3,
      optional: l3,
      repeat: u3
    } = (0, a2.parseMatchedParameter)(n3);
    let d3 = c3.replace(/\W/g, "");
    i3 && (d3 = `${i3}${d3}`);
    let f3 = !1;
    (d3.length === 0 || d3.length > 30) && (f3 = !0), isNaN(parseInt(d3.slice(0, 1))) || (f3 = !0), f3 && (d3 = t3());
    const h2 = d3 in r3;
    r3[d3] = i3 ? `${i3}${c3}` : c3;
    const p2 = e3 ? (0, o2.escapeStringRegexp)(e3) : "";
    let m2;
    return m2 = h2 && s3 ? `\\k<${d3}>` : u3 ? `(?<${d3}>.+?)` : `(?<${d3}>[^/]+?)`, {
      key: c3,
      pattern: l3 ? `(?:/${p2}${m2})?` : `/${p2}${m2}`,
      cleanedKey: d3,
      optional: l3,
      repeat: u3
    };
  }
  function u2(e3, t3, s3, c3, u3, d3 = {
    names: {},
    intercepted: {}
  }) {
    const f3 = /* @__PURE__ */ (function() {
      let e4 = 0;
      return () => {
        let t4 = "", n3 = ++e4;
        for (; n3 > 0; ) t4 += String.fromCharCode(97 + (n3 - 1) % 26), n3 = Math.floor((n3 - 1) / 26);
        return t4;
      };
    })(), h2 = {}, p2 = [], m2 = [];
    d3 = structuredClone(d3);
    for (const g2 of (0, i2.removeTrailingSlash)(e3).slice(1).split("/")) {
      const e4 = r2.INTERCEPTION_ROUTE_MARKERS.some((e5) => g2.startsWith(e5)), i3 = g2.match(a2.PARAMETER_PATTERN), y2 = e4 ? i3?.[1] : void 0;
      let v2;
      if (y2 && i3?.[2] ? (v2 = t3 ? n2.NEXT_INTERCEPTION_MARKER_PREFIX : void 0, d3.intercepted[i3[2]] = y2) : v2 = i3?.[2] && d3.intercepted[i3[2]] ? t3 ? n2.NEXT_INTERCEPTION_MARKER_PREFIX : void 0 : t3 ? n2.NEXT_QUERY_PARAM_PREFIX : void 0, y2 && i3 && i3[2]) {
        const {
          key: e5,
          pattern: t4,
          cleanedKey: n3,
          repeat: r3,
          optional: o3
        } = l2({
          getSafeRouteKey: f3,
          interceptionMarker: y2,
          segment: i3[2],
          routeKeys: h2,
          keyPrefix: v2,
          backreferenceDuplicateKeys: u3
        });
        p2.push(t4), m2.push(`/${i3[1]}:${d3.names[e5] ?? n3}${r3 ? o3 ? "*" : "+" : ""}`), d3.names[e5] ??= n3;
      } else if (i3 && i3[2]) {
        c3 && i3[1] && (p2.push(`/${(0, o2.escapeStringRegexp)(i3[1])}`), m2.push(
          `/${i3[1]}`
        ));
        const {
          key: e5,
          pattern: t4,
          cleanedKey: n3,
          repeat: r3,
          optional: a3
        } = l2({
          getSafeRouteKey: f3,
          segment: i3[2],
          routeKeys: h2,
          keyPrefix: v2,
          backreferenceDuplicateKeys: u3
        });
        let s4 = t4;
        c3 && i3[1] && (s4 = s4.substring(1)), p2.push(s4), m2.push(`/:${d3.names[e5] ?? n3}${r3 ? a3 ? "*" : "+" : ""}`), d3.names[e5] ??= n3;
      } else p2.push(`/${(0, o2.escapeStringRegexp)(g2)}`), m2.push(
        `/${g2}`
      );
      s3 && i3 && i3[3] && (p2.push((0, o2.escapeStringRegexp)(i3[3])), m2.push(i3[3]));
    }
    return {
      namedParameterizedRoute: p2.join(""),
      routeKeys: h2,
      pathToRegexpPattern: m2.join(""),
      reference: d3
    };
  }
  function d2(e3, t3) {
    const n3 = u2(e3, t3.prefixRouteKeys, t3.includeSuffix ?? !1, t3.includePrefix ?? !1, t3.backreferenceDuplicateKeys ?? !1, t3.reference);
    let r3 = n3.namedParameterizedRoute;
    return t3.excludeOptionalTrailingSlash || (r3 += "(?:/)?"), {
      ...c2(e3, t3),
      namedRegex: `^${r3}$`,
      routeKeys: n3.routeKeys,
      pathToRegexpPattern: n3.pathToRegexpPattern,
      reference: n3.reference
    };
  }
  function f2(e3, t3) {
    const {
      parameterizedRoute: n3
    } = s2(e3, !1, !1), {
      catchAll: r3 = !0
    } = t3;
    if (n3 === "/") return {
      namedRegex: `^/${r3 ? ".*" : ""}$`
    };
    const {
      namedParameterizedRoute: o3
    } = u2(e3, !1, !1, !1, !1, void 0);
    return {
      namedRegex: `^${o3}${r3 ? "(?:(/.*)?)" : ""}$`
    };
  }
}), Su = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "interpolateAs", {
    enumerable: !0,
    get: function() {
      return r2;
    }
  });
  var t2 = gu(), n2 = Cu();
  function r2(e3, r3, o2) {
    let i2 = "";
    const a2 = (0, n2.getRouteRegex)(e3), s2 = a2.groups, c2 = (r3 !== e3 ? (0, t2.getRouteMatcher)(a2)(r3) : "") || o2;
    i2 = e3;
    const l2 = Object.keys(s2);
    return l2.every((e4) => {
      let t3 = c2[e4] || "";
      const {
        repeat: n3,
        optional: r4
      } = s2[e4];
      let o3 = `[${n3 ? "..." : ""}${e4}]`;
      return r4 && (o3 = `${t3 ? "" : "/"}[${o3}]`), n3 && !Array.isArray(t3) && (t3 = [
        t3
      ]), (r4 || e4 in c2) && (i2 = i2.replace(o3, n3 ? t3.map((e5) => encodeURIComponent(e5)).join("/") : encodeURIComponent(t3)) || "/");
    }) || (i2 = ""), {
      params: l2,
      result: i2
    };
  }
}), Ru = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "resolveHref", {
    enumerable: !0,
    get: function() {
      return f2;
    }
  });
  var n2 = Gl(), r2 = nu(), o2 = ru(), i2 = Xl(), a2 = au(), s2 = lu(), c2 = fu(), l2 = Su(), u2 = Cu(), d2 = gu();
  function f2(e3, t3, f3) {
    let h2, p2 = typeof t3 == "string" ? t3 : (0, r2.formatWithValidation)(t3);
    const m2 = p2.match(/^[a-z][a-z0-9+.-]*:\/\//i), g2 = m2 ? p2.slice(m2[0].length) : p2;
    if ((g2.split("?", 1)[0] || "").match(/(\/\/|\\)/)) {
      const e4 = (0, i2.normalizeRepeatedSlashes)(g2);
      p2 = (m2 ? m2[0] : "") + e4;
    }
    if (!(0, s2.isLocalURL)(p2)) return f3 ? [p2] : p2;
    try {
      let t4 = p2.startsWith("#") ? e3.asPath : e3.pathname;
      if (p2.startsWith("?") && (t4 = e3.asPath, (0, c2.isDynamicRoute)(e3.pathname))) {
        t4 = e3.pathname;
        const n3 = (0, u2.getRouteRegex)(e3.pathname);
        (0, d2.getRouteMatcher)(n3)(e3.asPath) || (t4 = e3.asPath);
      }
      h2 = new URL(t4, "http://n");
    } catch {
      h2 = new URL("/", "http://n");
    }
    try {
      const e4 = new URL(p2, h2);
      e4.pathname = (0, a2.normalizePathTrailingSlash)(e4.pathname);
      let t4 = "";
      if ((0, c2.isDynamicRoute)(e4.pathname) && e4.searchParams && f3) {
        const i4 = (0, n2.searchParamsToUrlQuery)(e4.searchParams), {
          result: a3,
          params: s3
        } = (0, l2.interpolateAs)(e4.pathname, e4.pathname, i4);
        a3 && (t4 = (0, r2.formatWithValidation)({
          pathname: a3,
          hash: e4.hash,
          query: (0, o2.omit)(i4, s3)
        }));
      }
      const i3 = e4.origin === h2.origin ? e4.href.slice(e4.origin.length) : e4.href;
      return f3 ? [i3, t4 || i3] : i3;
    } catch {
      return f3 ? [p2] : p2;
    }
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), ku = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "addPathPrefix", {
    enumerable: !0,
    get: function() {
      return n2;
    }
  });
  var t2 = iu();
  function n2(e3, n3) {
    if (!e3.startsWith("/") || !n3) return e3;
    const {
      pathname: r2,
      query: o2,
      hash: i2
    } = (0, t2.parsePath)(e3);
    return `${n3}${r2}${o2}${i2}`;
  }
}), Au = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "addLocale", {
    enumerable: !0,
    get: function() {
      return r2;
    }
  });
  var t2 = ku(), n2 = su();
  function r2(e3, r3, o2, i2) {
    if (!r3 || r3 === o2) return e3;
    const a2 = e3.toLowerCase();
    return !i2 && ((0, n2.pathHasPrefix)(a2, "/api") || (0, n2.pathHasPrefix)(a2, `/${r3.toLowerCase()}`)) ? e3 : (0, t2.addPathPrefix)(e3, `/${r3}`);
  }
}), Pu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "addLocale", {
    enumerable: !0,
    get: function() {
      return r2;
    }
  });
  var n2 = au(), r2 = (e3, ...t3) => ({}).__NEXT_I18N_SUPPORT ? (0, n2.normalizePathTrailingSlash)(Au().addLocale(
    e3,
    ...t3
  )) : e3;
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Ou = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "RouterContext", {
    enumerable: !0,
    get: function() {
      return t2;
    }
  });
  var t2 = qc()._(i()).default.createContext(null);
}), Tu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), (function(e3, t3) {
    for (var n3 in t3) Object.defineProperty(e3, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(e2, {
    cancelIdleCallback: function() {
      return r2;
    },
    requestIdleCallback: function() {
      return n2;
    }
  });
  var n2 = typeof self < "u" && self.requestIdleCallback && self.requestIdleCallback.bind(window) || function(e3) {
    let t3 = Date.now();
    return self.setTimeout(function() {
      e3({
        didTimeout: !1,
        timeRemaining: function() {
          return Math.max(0, 50 - (Date.now() - t3));
        }
      });
    }, 1);
  }, r2 = typeof self < "u" && self.cancelIdleCallback && self.cancelIdleCallback.bind(
    window
  ) || function(e3) {
    return clearTimeout(e3);
  };
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), ju = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "useIntersection", {
    enumerable: !0,
    get: function() {
      return l2;
    }
  });
  var n2 = i(), r2 = Tu(), o2 = typeof IntersectionObserver == "function", a2 = /* @__PURE__ */ new Map(), s2 = [];
  function c2(e3, t3, n3) {
    const {
      id: r3,
      observer: o3,
      elements: i2
    } = (function(e4) {
      const t4 = {
        root: e4.root || null,
        margin: e4.rootMargin || ""
      }, n4 = s2.find((e5) => e5.root === t4.root && e5.margin === t4.margin);
      let r4;
      if (n4 && (r4 = a2.get(n4), r4)) return r4;
      const o4 = /* @__PURE__ */ new Map();
      return r4 = {
        id: t4,
        observer: new IntersectionObserver((e5) => {
          e5.forEach((e6) => {
            const t5 = o4.get(e6.target), n5 = e6.isIntersecting || e6.intersectionRatio > 0;
            t5 && n5 && t5(n5);
          });
        }, e4),
        elements: o4
      }, s2.push(t4), a2.set(t4, r4), r4;
    })(n3);
    return i2.set(e3, t3), o3.observe(e3), function() {
      if (i2.delete(e3), o3.unobserve(e3), i2.size === 0) {
        o3.disconnect(), a2.delete(r3);
        const e4 = s2.findIndex((e5) => e5.root === r3.root && e5.margin === r3.margin);
        e4 > -1 && s2.splice(e4, 1);
      }
    };
  }
  function l2({
    rootRef: e3,
    rootMargin: t3,
    disabled: i2
  }) {
    const a3 = i2 || !o2, [s3, l3] = (0, n2.useState)(!1), u2 = (0, n2.useRef)(null), d2 = (0, n2.useCallback)((e4) => {
      u2.current = e4;
    }, []);
    return (0, n2.useEffect)(() => {
      if (o2) {
        if (a3 || s3) return;
        const n3 = u2.current;
        if (n3 && n3.tagName) return c2(n3, (e4) => e4 && l3(e4), {
          root: e3?.current,
          rootMargin: t3
        });
      } else if (!s3) {
        const e4 = (0, r2.requestIdleCallback)(() => l3(!0));
        return () => (0, r2.cancelIdleCallback)(e4);
      }
    }, [a3, t3, e3, s3, u2.current]), [d2, s3, (0, n2.useCallback)(() => {
      l3(!1);
    }, [])];
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Mu = a((e2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "normalizeLocalePath", {
    enumerable: !0,
    get: function() {
      return n2;
    }
  });
  var t2 = /* @__PURE__ */ new WeakMap();
  function n2(e3, n3) {
    if (!n3) return {
      pathname: e3
    };
    let r2, o2 = t2.get(n3);
    o2 || (o2 = n3.map((e4) => e4.toLowerCase()), t2.set(n3, o2));
    const i2 = e3.split("/", 2);
    if (!i2[1]) return {
      pathname: e3
    };
    const a2 = i2[1].toLowerCase(), s2 = o2.indexOf(a2);
    return s2 < 0 ? {
      pathname: e3
    } : (r2 = n3[s2], {
      pathname: e3 = e3.slice(r2.length + 1) || "/",
      detectedLocale: r2
    });
  }
}), Du = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "normalizeLocalePath", {
    enumerable: !0,
    get: function() {
      return n2;
    }
  });
  var n2 = (e3, t3) => ({}).__NEXT_I18N_SUPPORT ? Mu().normalizeLocalePath(e3, t3) : {
    pathname: e3,
    detectedLocale: void 0
  };
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Nu = a((e2) => {
  function t2(e3, t3, n2) {
    if (e3) {
      n2 && (n2 = n2.toLowerCase());
      for (const r2 of e3)
        if (t3 === r2.domain?.split(":", 1)[0].toLowerCase() || n2 === r2.defaultLocale.toLowerCase() || r2.locales?.some((e4) => e4.toLowerCase() === n2)) return r2;
    }
  }
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "detectDomainLocale", {
    enumerable: !0,
    get: function() {
      return t2;
    }
  });
}), Lu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "detectDomainLocale", {
    enumerable: !0,
    get: function() {
      return n2;
    }
  });
  var n2 = (...e3) => {
    if ({}.__NEXT_I18N_SUPPORT) return Nu().detectDomainLocale(...e3);
  };
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Iu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "getDomainLocale", {
    enumerable: !0,
    get: function() {
      return o2;
    }
  });
  var n2 = au(), r2 = {}.__NEXT_ROUTER_BASEPATH || "";
  function o2(e3, t3, o3, i2) {
    if ({}.__NEXT_I18N_SUPPORT) {
      const a2 = Du().normalizeLocalePath, s2 = Lu().detectDomainLocale, c2 = t3 || a2(e3, o3).detectedLocale, l2 = s2(i2, void 0, c2);
      if (l2) {
        const t4 = `http${l2.http ? "" : "s"}://`, o4 = c2 === l2.defaultLocale ? "" : `/${c2}`;
        return `${t4}${l2.domain}${(0, n2.normalizePathTrailingSlash)(`${r2}${o4}${e3}`)}`;
      }
      return !1;
    }
    return !1;
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), $u = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "addBasePath", {
    enumerable: !0,
    get: function() {
      return i2;
    }
  });
  var n2 = ku(), r2 = au(), o2 = {}.__NEXT_ROUTER_BASEPATH || "";
  function i2(e3, t3) {
    return (0, r2.normalizePathTrailingSlash)({}.__NEXT_MANUAL_CLIENT_BASE_PATH && !t3 ? e3 : (0, n2.addPathPrefix)(e3, o2));
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Fu = a((e2, t2) => {
  Object.defineProperty(e2, "__esModule", {
    value: !0
  }), Object.defineProperty(e2, "useMergedRef", {
    enumerable: !0,
    get: function() {
      return r2;
    }
  });
  var n2 = i();
  function r2(e3, t3) {
    const r3 = (0, n2.useRef)(null), i2 = (0, n2.useRef)(null);
    return (0, n2.useCallback)((n3) => {
      if (n3 === null) {
        const e4 = r3.current;
        e4 && (r3.current = null, e4());
        const t4 = i2.current;
        t4 && (i2.current = null, t4());
      } else e3 && (r3.current = o2(e3, n3)), t3 && (i2.current = o2(t3, n3));
    }, [e3, t3]);
  }
  function o2(e3, t3) {
    if (typeof e3 == "function") {
      const n3 = e3(t3);
      return typeof n3 == "function" ? n3 : () => e3(null);
    }
    return e3.current = t3, () => {
      e3.current = null;
    };
  }
  (typeof e2.default == "function" || typeof e2.default == "object" && e2.default !== null) && e2.default.__esModule === void 0 && (Object.defineProperty(e2.default, "__esModule", {
    value: !0
  }), Object.assign(e2.default, e2), t2.exports = e2.default);
}), Vu = a((t2, n2) => {
  Object.defineProperty(t2, "__esModule", {
    value: !0
  }), (function(e2, t3) {
    for (var n3 in t3) Object.defineProperty(e2, n3, {
      enumerable: !0,
      get: t3[n3]
    });
  })(t2, {
    default: function() {
      return E2;
    },
    useLinkStatus: function() {
      return x2;
    }
  });
  var r2 = Gc(), o2 = e(), a2 = r2._(i()), s2 = Ru(), c2 = lu(), l2 = nu(), u2 = Xl(), d2 = Pu(), f2 = Ou(), h2 = ju(), p2 = Iu(), m2 = $u(), g2 = Fu(), y2 = /* @__PURE__ */ new Set();
  function v2(e2, t3, n3, r3) {
    if (typeof window < "u" && (0, c2.isLocalURL)(t3)) {
      if (!r3.bypassPrefetchedCheck) {
        const o3 = t3 + "%" + n3 + "%" + (r3.locale !== void 0 ? r3.locale : "locale" in e2 ? e2.locale : void 0);
        if (y2.has(o3)) return;
        y2.add(o3);
      }
      e2.prefetch(t3, n3, r3).catch((e3) => {
      });
    }
  }
  function b2(e2) {
    return typeof e2 == "string" ? e2 : (0, l2.formatUrl)(e2);
  }
  var _2 = a2.default.forwardRef(function(e2, t3) {
    let n3;
    const {
      href: r3,
      as: i2,
      children: l3,
      prefetch: y3 = null,
      passHref: _3,
      replace: w3,
      shallow: x3,
      scroll: E3,
      locale: C2,
      onClick: S2,
      onNavigate: R2,
      onMouseEnter: k2,
      onTouchStart: A2,
      legacyBehavior: P2 = !1,
      transitionTypes: O2,
      ...T2
    } = e2;
    n3 = l3, !P2 || typeof n3 != "string" && typeof n3 != "number" || (n3 = (0, o2.jsx)("a", {
      children: n3
    }));
    const j2 = a2.default.useContext(f2.RouterContext), M2 = y3 !== !1, {
      href: D2,
      as: N2
    } = a2.default.useMemo(() => {
      if (!j2) {
        const e4 = b2(r3);
        return {
          href: e4,
          as: i2 ? b2(i2) : e4
        };
      }
      const [e3, t4] = (0, s2.resolveHref)(j2, r3, !0);
      return {
        href: e3,
        as: i2 ? (0, s2.resolveHref)(j2, i2) : t4 || e3
      };
    }, [j2, r3, i2]), L2 = a2.default.useRef(D2), I2 = a2.default.useRef(N2);
    let $2;
    P2 && ($2 = a2.default.Children.only(n3));
    const F2 = P2 ? $2 && typeof $2 == "object" && $2.ref : t3, [V2, z2, B2] = (0, h2.useIntersection)({
      rootMargin: "200px"
    }), U2 = a2.default.useCallback((e3) => {
      I2.current === N2 && L2.current === D2 || (B2(), I2.current = N2, L2.current = D2), V2(e3);
    }, [N2, D2, B2, V2]), H2 = (0, g2.useMergedRef)(U2, F2);
    a2.default.useEffect(() => {
      j2 && z2 && M2 && v2(j2, D2, N2, {
        bypassPrefetchedCheck: !1,
        locale: C2
      });
    }, [N2, D2, z2, C2, M2, j2?.locale, j2]);
    const W2 = {
      ref: H2,
      onClick(e3) {
        P2 || typeof S2 != "function" || S2(e3), P2 && $2.props && typeof $2.props.onClick == "function" && $2.props.onClick(e3), j2 && (e3.defaultPrevented || (function(e4, t4, n4, r4, o3, i3, a3, s3, l4) {
          const {
            nodeName: u3
          } = e4.currentTarget;
          if (!(u3.toUpperCase() === "A" && (function(e5) {
            const t5 = e5.currentTarget.getAttribute("target");
            return t5 && t5 !== "_self" || e5.metaKey || e5.ctrlKey || e5.shiftKey || e5.altKey || e5.nativeEvent && e5.nativeEvent.which === 2;
          })(e4) || e4.currentTarget.hasAttribute("download"))) {
            if (!(0, c2.isLocalURL)(n4)) return void (o3 && (e4.preventDefault(), location.replace(n4)));
            e4.preventDefault(), (() => {
              if (l4) {
                let e6 = !1;
                if (l4({
                  preventDefault: () => {
                    e6 = !0;
                  }
                }), e6) return;
              }
              const e5 = a3 ?? !0;
              "beforePopState" in t4 ? t4[o3 ? "replace" : "push"](n4, r4, {
                shallow: i3,
                locale: s3,
                scroll: e5
              }) : t4[o3 ? "replace" : "push"](r4 || n4, {
                scroll: e5
              });
            })();
          }
        })(e3, j2, D2, N2, w3, x3, E3, C2, R2));
      },
      onMouseEnter(e3) {
        P2 || typeof k2 != "function" || k2(e3), P2 && $2.props && typeof $2.props.onMouseEnter == "function" && $2.props.onMouseEnter(e3), j2 && v2(j2, D2, N2, {
          locale: C2,
          priority: !0,
          bypassPrefetchedCheck: !0
        });
      },
      onTouchStart: {}.__NEXT_LINK_NO_TOUCH_START ? void 0 : function(e3) {
        P2 || typeof A2 != "function" || A2(e3), P2 && $2.props && typeof $2.props.onTouchStart == "function" && $2.props.onTouchStart(e3), j2 && v2(j2, D2, N2, {
          locale: C2,
          priority: !0,
          bypassPrefetchedCheck: !0
        });
      }
    };
    if ((0, u2.isAbsoluteUrl)(N2)) W2.href = N2;
    else if (!P2 || _3 || $2.type === "a" && !("href" in $2.props)) {
      const e3 = C2 !== void 0 ? C2 : j2?.locale;
      W2.href = j2?.isLocaleDomain && (0, p2.getDomainLocale)(N2, e3, j2?.locales, j2?.domainLocales) || (0, m2.addBasePath)((0, d2.addLocale)(N2, e3, j2?.defaultLocale));
    }
    return P2 ? a2.default.cloneElement($2, W2) : (0, o2.jsx)("a", {
      ...T2,
      ...W2,
      children: n3
    });
  }), w2 = (0, a2.createContext)({
    pending: !1
  }), x2 = () => (0, a2.useContext)(w2), E2 = _2;
  (typeof t2.default == "function" || typeof t2.default == "object" && t2.default !== null) && t2.default.__esModule === void 0 && (Object.defineProperty(t2.default, "__esModule", {
    value: !0
  }), Object.assign(t2.default, t2), n2.exports = t2.default);
}), zu = a((e2, t2) => {
  t2.exports = Vu();
}), Bu = (tu(), r(zu(), 1)), Uu = (e2) => ({
  k: "lit",
  v: e2
}), Hu = {
  k: "seg"
}, Wu = {
  k: "shape"
}, Ku = {
  k: "splat"
}, Xu = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|(?:session|sesn|sthr|cse|local)_|[A-Za-z0-9_-]*-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$)/i, Gu = /^(?:[A-Za-z0-9_-]*-)?[1-9A-HJ-NP-Za-km-z]{22}$/;
function qu(e2) {
  return Xu.test(e2) || Gu.test(e2);
}
var Zu = [
  [Uu("join"), Uu("org"), Hu],
  [Uu("join"), Hu],
  [Uu("enterprise"), Uu("order"), Hu],
  [Uu("user-profiles"), Uu("enrollment"), Hu],
  [Uu("offers"), Hu],
  [Uu("referral"), Hu],
  [Uu("provision"), Hu],
  [Uu("admin-settings"), Uu("claude-tag"), Uu("connectors"), Uu("github"), Hu],
  [Uu("admin-settings"), Uu("claude-tag"), Uu("connectors"), Hu],
  [Uu("export"), Uu("audit-logs"), Hu, Uu("download"), Hu],
  [Uu("export"), Uu("account"), Uu("download"), Hu],
  [Uu("export"), Uu("domain-capture"), Hu],
  [Uu("export"), Hu, Uu("download"), Hu],
  [Uu("settings"), Uu("privacy"), Uu("export"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("workbench"), Uu("export"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("audit_logs"), Uu("export_signed_url"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("export_signed_url"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("audit_logs"), Uu("export_download"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("export_download"), Hu],
  [Uu("api"), Uu("account"), Uu("export_signed_url"), Hu],
  [Uu("api"), Uu("account"), Uu("domain_claim_export"), Hu],
  [Uu("api"), Uu("signups"), Hu],
  [Uu("api"), Uu("organizations"), Uu("invite_link_preview"), Hu],
  [Uu("api"), Uu("auth"), Uu("accounts"), Hu, Uu("activate")],
  [Uu("api"), Uu("referral"), Uu("code"), Hu],
  [Uu("api"), Uu("claude_code"), Uu("onboarding"), Hu],
  [Uu("api"), Uu("enterprise_orders"), Hu],
  [Uu("api"), Uu("team_promo"), Hu],
  [Uu("api"), Uu("claude-offers"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("cowork"), Uu("scheduled_tasks"), Hu],
  [Uu("v1"), Uu("code"), Uu("triggers"), Hu],
  [Uu("v1"), Uu("claude_code"), Uu("routines"), Hu],
  [Uu("v1"), Uu("code"), Uu("agent-proxy"), Uu("provisioning-links"), Hu],
  [Uu("v1"), Uu("code"), Uu("shared-sessions"), Hu],
  [Uu("v1"), Uu("code"), Uu("shared-threads"), Hu],
  [Uu("v1"), Uu("code"), Uu("debug-shares"), Hu],
  [Uu("v2"), Uu("sessions-share"), Hu],
  [Uu("v2"), Uu("ccr-sessions-share"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("code"), Uu("shares"), Hu, Uu("report")],
  [Uu("api"), Uu("organizations"), Hu, Uu("share"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("chat_snapshots"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("snapshots"), Hu],
  [Uu("api"), Uu("chat_snapshots"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("artifact-versions"), Uu("by-artifact"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("artifact-versions"), Hu],
  [
    Uu("api"),
    Uu("organizations"),
    Hu,
    Uu("artifacts"),
    Uu("artifact_version"),
    Hu,
    Uu("storage"),
    Hu
  ],
  [
    Uu("api"),
    Uu("organizations"),
    Hu,
    Uu("artifacts"),
    Uu("wiggle_artifact"),
    Hu,
    Uu("storage"),
    Hu
  ],
  [Uu("api"), Uu("organizations"), Hu, Uu("artifacts"), Uu("artifact"), Hu, Uu("storage"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("artifacts"), Uu("published_artifact"), Hu, Uu(
    "storage"
  ), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("artifacts"), Uu("artifact_version"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("artifacts"), Uu("artifact"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("artifacts"), Uu("wiggle_artifact"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("chat_conversations"), Hu, Uu("artifacts"), Hu],
  [Uu("api"), Uu("organizations"), Hu, Uu("chat_conversations"), Hu, Uu("composer_notices")],
  [Uu("api"), Uu("organizations"), Hu, Uu("artifacts"), Hu, Uu("review_comments")],
  [Uu("api"), Uu("organizations"), Hu, Uu("artifacts"), Hu, Uu("share_notifications")],
  [Uu("api"), Uu("organizations"), Hu, Uu("artifacts"), Hu, Uu("pending_shares")],
  [Uu("api"), Uu("organizations"), Hu, Uu("shared_artifact"), Hu],
  [Uu("api"), Uu("frame"), Uu("user"), Uu("email"), Hu],
  [Uu("api"), Uu("frame"), Uu("events"), Hu],
  [Uu("api"), Uu("frame"), Uu("duplicate"), Hu],
  [Uu("api"), Uu("frame"), Uu("access-request"), Hu, Hu],
  [Uu("api"), Uu("frame"), Uu("access-request"), Hu],
  [Uu("api"), Uu("frame"), Uu("access-requests"), Hu],
  [Uu("api"), Uu("frame"), Uu("perm"), Hu],
  [Uu("api"), Uu("frame"), Uu("control"), Hu],
  [Uu("api"), Uu("frame"), Uu("retitle"), Hu],
  [Uu("api"), Uu("frame"), Uu("report"), Hu],
  [Uu("api"), Uu("frame"), Uu("favorite"), Hu],
  [Uu("api"), Uu("frame"), Uu("share-key"), Hu],
  [Uu("api"), Uu("frame"), Uu("comments"), Hu],
  [Uu("api"), Uu("frame"), Uu("self"), Hu],
  [Uu("api"), Uu("frame"), Uu("versions"), Hu],
  [Uu("api"), Uu("frame"), Uu("invitation"), Hu],
  [Uu("api"), Uu("frame"), Uu("invite"), Hu, Hu],
  [Uu("api"), Uu("frame"), Uu("invite"), Hu],
  [Uu("api"), Uu("frame"), Uu("invites"), Wu],
  [Uu("api"), Uu("frame"), Uu("external-sharing"), Hu],
  [Uu("api"), Uu("frame"), Wu],
  [Uu("edge-api"), Uu("frame-live"), Wu],
  [Uu("api"), Uu("organizations"), Hu, Uu("cowork"), Uu("sessions"), Wu],
  [Uu("api"), Uu("organizations"), Hu, Uu("sessions"), Hu],
  [Uu("v1"), Uu("code"), Uu("baku"), Uu("sessions"), Wu],
  [Uu("v1"), Uu("code"), Uu("sessions"), Wu],
  [Uu("v1"), Uu("sessions"), Uu("ws"), Wu],
  [Uu("v1"), Uu("sessions"), Wu],
  [Uu("v1"), Uu("agents"), Hu],
  [Uu("v1"), Uu("environments"), Uu("bridge"), Hu],
  [Uu("v1"), Uu("environments"), Hu],
  [Uu("v1"), Uu("deployments"), Hu],
  [Uu("v1"), Uu("deployment_runs"), Hu],
  [Uu("v1"), Uu("vaults"), Hu, Uu("credentials"), Hu],
  [Uu("v1"), Uu("vaults"), Hu],
  [Uu("workspaces"), Hu, Uu("agents"), Hu],
  [Uu("workspaces"), Hu, Uu("environments"), Hu],
  [Uu("workspaces"), Hu, Uu("deployments"), Hu],
  [Uu("workspaces"), Hu, Uu("vaults"), Hu],
  [Uu("workspaces"), Hu, Uu("sessions"), Hu],
  [Uu("workspaces"), Hu, Hu, Wu],
  [Uu("v1"), Uu("beta"), Uu("sessions"), Wu],
  [Uu("v1"), Uu("beta"), Uu("agents"), Hu],
  [Uu("v1"), Uu("beta"), Uu("environments"), Hu],
  [Uu("v1"), Uu("beta"), Uu("deployments"), Hu],
  [Uu("v1"), Uu("beta"), Uu("deployment_runs"), Hu],
  [Uu("v1"), Uu("beta"), Uu("vaults"), Hu, Uu("credentials"), Hu],
  [Uu("v1"), Uu("beta"), Uu("vaults"), Hu],
  [Uu("v1"), Uu("session_ingress"), Uu("session"), Wu],
  [Uu("v2"), Uu("ccr-sessions"), Uu("ws"), Wu],
  [Uu("v2"), Uu("ccr-sessions"), Wu],
  [Uu("team-promo"), Hu],
  [Uu("claude-code"), Uu("onboard"), Hu],
  [Uu("code"), Uu("share"), Hu],
  [Uu("code"), Uu("shared"), Hu],
  [Uu("share"), Hu],
  [Uu("public"), Uu("library"), Hu],
  [Uu("artifacts"), Uu("latest"), Hu],
  [Uu("artifacts"), Uu("invite"), Hu],
  [Uu("artifacts"), Wu],
  [Uu("code"), Uu("hub"), Wu],
  [Uu("code"), Uu("preview"), Wu],
  [Uu("code"), Uu("memory"), Ku],
  [Uu("code"), Uu("scheduled"), Hu],
  [Uu("code"), Uu("routines"), Hu],
  [Uu("code"), Uu("artifact"), Wu],
  [Uu("code"), Uu("frame"), Wu],
  [Uu("artifact"), Wu],
  [Uu("code"), Wu],
  [Uu("epitaxy"), Uu("shared"), Hu],
  [Uu("epitaxy"), Uu("share"), Hu],
  [Uu("epitaxy"), Uu("hub"), Wu],
  [Uu("epitaxy"), Uu("memory"), Ku],
  [Uu("epitaxy"), Uu("scheduled"), Hu],
  [Uu("epitaxy"), Uu("routines"), Hu],
  [Uu("epitaxy"), Uu("artifact"), Wu],
  [Uu("epitaxy"), Wu],
  [Uu("claude-code-desktop"), Uu("share"), Hu],
  [Uu("claude-code-desktop"), Uu("shared"), Hu],
  [Uu("claude-code-desktop"), Uu("hub"), Wu],
  [Uu("claude-code-desktop"), Uu("memory"), Ku],
  [Uu("claude-code-desktop"), Uu("scheduled"), Uu("remote"), Hu],
  [Uu("claude-code-desktop"), Uu("scheduled"), Hu],
  [Uu("claude-code-desktop"), Uu("routines"), Hu],
  [Uu("claude-code-desktop"), Uu("artifact"), Wu],
  [Uu("claude-code-desktop"), Wu],
  [Uu("cowork"), Uu("agent"), Uu("session"), Wu],
  [Uu("cowork"), Wu],
  [Uu("cowork_sessions"), Wu],
  [Uu("verify"), Hu],
  [Uu("badges"), Hu],
  [Uu("certificates"), Hu],
  [Uu("test"), Uu("runs"), Hu],
  [Uu("test"), Uu("targets"), Hu],
  [Uu("local_sessions"), Wu],
  [Uu("cowork-artifact"), Hu],
  [Uu("scheduled-task"), Hu],
  [Uu("routines"), Hu],
  [Uu("claude-ship"), Wu],
  [Uu("cic"), Uu("task"), Hu],
  [Uu("task"), Wu],
  [Uu("agent_session"), Wu],
  [Uu("presence"), Wu],
  [Uu("browser-session"), Hu, Hu],
  [Uu("experiments"), Uu("code"), Uu("shared"), Hu],
  [Uu("experiments"), Uu("code"), Wu]
], Yu = [
  [Uu("join"), Uu("org"), Hu],
  [Uu("join"), Hu],
  [Uu("enterprise"), Uu("order"), Hu],
  [Uu("user-profiles"), Uu("enrollment"), Hu],
  [Uu("offers"), Hu],
  [Uu("referral"), Hu],
  [Uu("team-promo"), Hu],
  [Uu("provision"), Hu],
  [Uu("claude-code"), Uu("onboard"), Hu],
  [Uu("artifacts"), Uu("invite"), Hu]
], Qu = Zu, Ju = (e2) => {
  let t2 = e2;
  for (let n2 = 0; n2 < 8; n2++) {
    const e3 = t2.replace(/(?:%[0-9A-Fa-f]{2})+/g, (e4) => {
      try {
        return decodeURIComponent(e4);
      } catch {
        return e4.replace(/%[0-9A-Fa-f]{2}/g, (e5) => {
          try {
            return decodeURIComponent(e5);
          } catch {
            return e5;
          }
        });
      }
    });
    if (e3 === t2) break;
    t2 = e3;
  }
  return t2.replace(/[\x00-\x1f\x7f]/g, "");
}, ed = /(?:session|sesn|sthr|cse|local)_[A-Za-z0-9_-]+/i, td = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i, nd = [
  ["desktop", "connected"],
  ["desktop"],
  ["learn"]
].sort((e2, t2) => t2.length - e2.length);
function rd(e2) {
  const t2 = e2.split("/").map((e3) => {
    const t3 = Ju(e3);
    return {
      raw: e3,
      decoded: t3,
      hole: e3.startsWith("$") || /^\[[^\]]*\]$/.test(t3),
      empty: e3 === "" || t3 === "",
      out: null,
      boundBy: 0
    };
  }), n2 = [], r2 = [], o2 = [], i2 = /* @__PURE__ */ new Map();
  let a2 = !1, s2 = e2.startsWith("/");
  for (const y2 of t2) {
    const e3 = s2 && y2.empty;
    if (s2 = !1, y2.empty || (n2.push(y2), r2.push(y2)), e3) continue;
    if (!y2.hole && !y2.empty) {
      if (y2.decoded === ".") {
        a2 = !0;
        continue;
      }
      if (y2.decoded === "..") {
        a2 = !0, o2.pop();
        continue;
      }
    }
    const t3 = {
      ...y2
    };
    i2.set(t3, y2), o2.push(t3);
  }
  const c2 = o2.filter((e3) => !e3.empty), l2 = (e3) => {
    for (const t3 of nd)
      if (t3.length < e3.length && t3.every((t4, n3) => !e3[n3].hole && e3[n3].decoded.toLowerCase() === t4)) return t3.length;
    return 0;
  }, u2 = l2(r2);
  let d2 = 0;
  const f2 = (e3, t3) => {
    let n3 = !1, r3 = t3, o3 = -1;
    for (; r3 < e3.length; ) {
      let t4 = 0;
      const i3 = {
        blockedByHole: !1,
        holePos: -1
      };
      for (const n4 of Qu)
        if (t4 = od(n4, e3, r3, ++d2, i3), t4 > 0 || (d2--, i3.blockedByHole)) break;
      if (t4 > 0) n3 = !0, r3 += t4;
      else {
        if (i3.blockedByHole && i3.holePos > o3 && (o3 = i3.holePos), !n3 && r3 > o3) break;
        r3 += 1;
      }
    }
    return n3;
  };
  let h2 = f2(r2, u2);
  if (a2 && f2(c2, l2(c2))) {
    h2 = !0;
    for (const e3 of c2) {
      const t3 = i2.get(e3);
      t3 && e3.out !== null && t3.out === null && (t3.out = e3.out, t3.boundBy = e3.boundBy);
    }
  }
  if (h2)
    for (const y2 of n2) {
      if (y2.out !== null) continue;
      const e3 = y2.hole ? Ju(y2.raw.slice(1)) : y2.decoded;
      (ed.test(e3) || td.test(e3) || Gu.test(e3)) && (y2.out = ":redacted");
    }
  if (!t2.some((e3) => e3.out === ":redacted")) return e2;
  const p2 = [];
  let m2 = -2;
  for (const y2 of t2) {
    if (y2.empty) continue;
    const e3 = y2.out ?? y2.raw;
    e3 === ":redacted" && y2.boundBy > 0 && y2.boundBy === m2 || (p2.push(e3), m2 = y2.out === ":redacted" && y2.boundBy > 0 ? y2.boundBy : -2);
  }
  const g2 = p2.join("/");
  return e2.startsWith("/") ? "/" + g2 : g2;
}
function od(e2, t2, n2, r2, o2) {
  let i2 = !1, a2 = n2;
  const s2 = [];
  for (let c2 = 0; c2 < e2.length; c2++) {
    const n3 = e2[c2];
    if (n3.k === "splat") {
      if (a2 >= t2.length || t2[a2].out !== null) return 0;
      if (t2[a2].hole) return i2 && o2 && (o2.blockedByHole = !0, o2.holePos = a2), 0;
      for (; a2 < t2.length; a2++) s2.push([a2, ":redacted", !0]);
      break;
    }
    if (a2 >= t2.length) return 0;
    const r3 = t2[a2];
    if (r3.out !== null) return 0;
    if (n3.k === "lit") {
      if (r3.hole || r3.decoded.toLowerCase() !== n3.v.toLowerCase()) return 0;
      i2 = !0, s2.push([a2, n3.v, !1]);
    } else if (n3.k === "seg") {
      if (r3.hole) return i2 && o2 && (o2.blockedByHole = !0, o2.holePos = a2), 0;
      s2.push([a2, ":redacted", !1]);
    } else {
      if (r3.hole) return i2 && o2 && (o2.blockedByHole = !0, o2.holePos = a2), 0;
      if (!qu(r3.decoded)) return 0;
      s2.push([a2, ":redacted", !1]);
    }
    a2 += 1;
  }
  if (s2.length === 0) return 0;
  for (const [c2, l2, u2] of s2) t2[c2].out = l2, t2[c2].boundBy = u2 ? r2 : -1 - c2;
  return a2 - n2;
}
var id = ["returnTo", "retryPath", "from", "redirect_url", "origin", "freeReturnTo", "state"], ad = "http://_";
function sd(e2) {
  let t2;
  try {
    t2 = new URL(e2, ad);
  } catch {
    return rd(e2);
  }
  const n2 = rd(t2.pathname);
  if (n2 === t2.pathname) {
    const n3 = e2.search(/[?#]/), r3 = n3 === -1 ? e2 : e2.slice(0, n3), o2 = rd(r3);
    if (o2 !== r3) return o2;
    if (t2.search === "" && t2.hash === "" && t2.username === "" && t2.password === "") return e2;
  }
  t2.pathname = n2, t2.search = "", t2.hash = "", t2.username = "", t2.password = "";
  const r2 = t2.toString();
  return r2.startsWith(ad) ? r2.slice(8) : r2;
}
function cd(e2) {
  if (typeof e2 != "string") return e2;
  const t2 = e2.startsWith("/");
  let n2;
  try {
    n2 = t2 ? new URL(e2, ad) : new URL(e2);
  } catch {
    return e2;
  }
  let r2 = !1;
  n2.username === "" && n2.password === "" || (n2.username = "", n2.password = "", r2 = !0);
  const o2 = rd(n2.pathname), i2 = o2 !== n2.pathname;
  i2 && (n2.pathname = o2, r2 = !0);
  for (const s2 of id) {
    const e3 = n2.searchParams.getAll(s2);
    if (e3.length === 0) continue;
    const t3 = e3.map((e4) => sd(e4));
    if (t3.some((t4, n3) => t4 !== e3[n3])) {
      const e4 = new URLSearchParams();
      let o3 = 0;
      for (const [r3, i3] of n2.searchParams.entries()) e4.append(r3, r3 === s2 ? t3[o3++] : i3);
      n2.search = e4.toString(), r2 = !0;
    }
  }
  if (!i2) {
    const t3 = e2.search(/[?#]/), n3 = t3 === -1 ? e2 : e2.slice(0, t3), r3 = rd(n3);
    if (r3 !== n3) return r3;
  }
  if (!r2) return e2;
  const a2 = n2.toString();
  return t2 && a2.startsWith(ad) ? a2.slice(8) : a2;
}
var ld = "open_in_browser", ud = /* @__PURE__ */ new Set([
  "claude.ai",
  "www.claude.ai",
  "preview.claude.ai",
  "claude.com",
  "www.claude.com",
  "preview.claude.com"
]), dd = {}.NEXT_PUBLIC_APP_ENV !== "production" ? /* @__PURE__ */ (() => {
  const e2 = /* @__PURE__ */ new Set(["claude-ai.staging.ant.dev", "preview.claude-ai.staging.ant.dev"]), t2 = /^claude-ai-pr-\d+\.preview\.staging\.ant\.dev$/;
  return (n2) => n2 === "platform.staging.ant.dev" || n2 === "console.staging.ant.dev" || n2 === "portal.staging.ant.dev" || n2.endsWith(".portal.staging.ant.dev") || n2 === "auth.staging.ant.dev" || n2 === "admin.staging.ant.dev" || e2.has(n2) || n2.endsWith(
    ".claude-ai.staging.ant.dev"
  ) || n2.endsWith(".preview.staging.ant.dev") || n2.endsWith(
    ".platform.staging.ant.dev"
  ) || n2.endsWith(".console.staging.ant.dev") || n2.endsWith(
    ".auth.staging.ant.dev"
  ) || n2.endsWith(".admin.staging.ant.dev") || n2 === "studio.staging.ant.dev" || n2.endsWith(".studio.staging.ant.dev") || n2 === "trust-portal.staging.ant.dev" || n2.endsWith(".trust-portal.staging.ant.dev") || t2.test(n2) || n2.endsWith(".pr-preview.ant.dev");
})() : () => !1, fd = /* @__PURE__ */ new Set(["portal.anthropic.com", "www.portal.anthropic.com"]);
function hd(e2) {
  return e2.replace(/\.+$/, "").toLowerCase();
}
function pd(e2) {
  const t2 = hd(e2);
  return t2 === "localhost" || t2.endsWith(".localhost") || t2 === "::1" || t2 === "[::1]" || /^127\.\d+\.\d+\.\d+$/.test(t2);
}
function md(e2) {
  const t2 = hd(e2), n2 = (r2 = t2).endsWith(".ai") ? `${r2.slice(0, -2)}com` : r2.endsWith(".com") ? `${r2.slice(0, -3)}ai` : null;
  var r2;
  return gd(t2) || n2 !== null && gd(n2) || fd.has(t2);
}
function gd(e2) {
  return ud.has(e2) || e2 === "code.claude.com" || e2 === "platform.claude.com" || e2 === "console.claude.com" || e2 === "auth.claude.com" || e2 === "admin.claude.com" || e2 === "staging.claude.ai" || e2 === "staging.claude.com" || e2 === "claude.app" || e2 === "www.claude.app" || e2 === "website.claude.com" || e2 === "claudestudio.com" || e2 === "www.claudestudio.com" || dd(e2);
}
var yd = [
  "/login",
  "/logout",
  "/oauth",
  "/magic-link",
  "/sso-callback",
  "/partner-callback",
  "/partner-onboarding",
  "/partner-setup",
  "/cai",
  "/redirect",
  "/health",
  "/lti",
  "/api/lti",
  "/edge-api/preview-redirect",
  "/onboarding",
  "/connect"
], vd = [
  "/upgrade",
  "/invites",
  "/join",
  "/setup-2fa",
  "/age-verification",
  "/create/team/invites",
  "/create/team/billing",
  "/create/enterprise/review",
  "/labs-verification/email",
  "/create/team/pending",
  "/settings/billing",
  "/admin-settings/billing",
  "/settings/connectors",
  "/customize",
  "/settings/mcp/auth_mismatch"
], bd = /* @__PURE__ */ new Set(["returnTo", "freeReturnTo", "state", "retryPath", "redirect_url", "origin"]);
function _d(e2) {
  const t2 = e2.toLowerCase();
  return t2 === "/join" || t2.startsWith("/join/");
}
function wd(e2) {
  return !(e2.hash === "" || !Dd(e2.pathname, _d)) || !(!Dd(e2.pathname, Cd) || e2.hash === "" && !e2.searchParams.get("r")) || !(e2.hash === "" || !Dd(e2.pathname, Sd)) || !(!Dd(e2.pathname, Rd) || e2.hash === "" && !e2.searchParams.get("pending")) || Dd(e2.pathname, xd);
}
function xd(e2) {
  const t2 = e2.split("/").slice(1).map((e3) => Ju(e3).toLowerCase()).filter((e3) => e3 !== "");
  if (t2.length === 0) return !1;
  for (const n2 of Yu)
    if (Ed(n2, t2)) return !0;
  return !1;
}
function Ed(e2, t2) {
  let n2 = 0;
  for (const r2 of e2) {
    if (r2.k === "splat") return t2.length > n2;
    if (n2 >= t2.length || r2.k === "lit" && t2[n2] !== r2.v) return !1;
    n2++;
  }
  return !0;
}
function Cd(e2) {
  const t2 = e2.toLowerCase();
  return t2 === "/certification" || t2.startsWith("/certification/");
}
function Sd(e2) {
  const t2 = e2.toLowerCase();
  return t2 === "/enterprise/order" || t2.startsWith("/enterprise/order/");
}
function Rd(e2) {
  const t2 = e2.toLowerCase();
  return t2 === "/settings/claude-approvals/github/finish" || t2.startsWith(
    "/settings/claude-approvals/github/finish/"
  );
}
function kd(e2) {
  const t2 = [e2.toLowerCase()];
  try {
    t2.push(decodeURIComponent(e2).toLowerCase());
  } catch {
  }
  var n2;
  t2.push((n2 = e2, n2.replace(/%[0-9a-fA-F]{2}/g, (e3) => {
    try {
      return decodeURIComponent(e3);
    } catch {
      return e3;
    }
  })).toLowerCase());
  for (const r2 of t2)
    if (r2 === "#settings" || r2.startsWith("#settings/") || r2 === "#customize" || r2.startsWith(
      "#customize/"
    )) return !0;
  return !1;
}
function Ad(e2) {
  return (function(e3, t2) {
    const n2 = [e3];
    let r2 = 0;
    for (; n2.length > 0; ) {
      if (++r2 > jd) return !0;
      const e4 = n2.shift();
      if (e4 === void 0) break;
      if (t2.consumesDestination(e4)) {
        if (e4.search.length > $d) return !0;
        for (const [r3, o2] of e4.searchParams.entries()) {
          if (!t2.keys.has(r3) || !o2) continue;
          const e5 = [o2];
          try {
            const t3 = JSON.parse(o2);
            if (typeof t3 == "string" && t3 !== o2) e5.push(t3);
            else if (Array.isArray(t3))
              for (const n3 of t3) e5.push(n3 !== null && typeof n3 == "object" ? JSON.stringify(n3) : String(n3));
          } catch {
          }
          for (const r4 of e5)
            if (Td(r4, n2, t2)) return !0;
        }
      }
    }
    return !1;
  })(e2, Od);
}
var Pd = [
  "auth_start",
  "open_outline_auth",
  "redirect_status",
  "max_payment_success",
  "redirect_url"
], Od = {
  consumesDestination: function(e2) {
    return Dd(e2.pathname, Nd) || kd(e2.hash) || (function(e3) {
      const t2 = e3.searchParams.get("directory");
      if (t2 === null) return !1;
      const n2 = t2.toLowerCase();
      return n2.startsWith("settings") || n2.startsWith("customize");
    })(e2) || (function(e3) {
      return Pd.some((t2) => e3.searchParams.has(t2));
    })(e2);
  },
  keys: bd
};
function Td(e2, t2, n2) {
  const r2 = /* @__PURE__ */ new Set();
  for (const o2 of ["https://r.invalid", "http://r.invalid"]) {
    let i2;
    try {
      i2 = new URL(e2, o2);
    } catch {
      return !0;
    }
    if (Md(i2.pathname) || wd(i2)) return !0;
    const a2 = i2.pathname.replace(/\\/g, "/").replace(/^\/+/, "/");
    let s2;
    try {
      s2 = new URL(a2 + i2.search + i2.hash, o2);
    } catch {
      return !0;
    }
    if (wd(s2)) return !0;
    if (n2.consumesDestination(s2)) {
      const e3 = s2.pathname + s2.search + s2.hash;
      r2.has(e3) || (r2.add(e3), t2.push(s2));
    }
  }
  return !1;
}
var jd = 20;
function Md(e2) {
  return Dd(e2, Vd);
}
function Dd(e2, t2) {
  if (e2.length > $d || e2.includes("?") || e2.includes("#")) return !0;
  const n2 = {
    text: e2,
    inert: Array.from({
      length: e2.length
    }, () => !1)
  }, r2 = /* @__PURE__ */ new Set([Fd(n2)]), o2 = [n2];
  let i2 = 0;
  for (; o2.length > 0; ) {
    if (++i2 > Id) return !0;
    const e3 = o2.shift();
    if (e3 === void 0) break;
    if (t2(e3.text)) return !0;
    for (const t3 of Gd) {
      const n3 = t3(e3);
      if (n3 === Ld) return !0;
      if (n3 !== null) {
        const e4 = Fd(n3);
        r2.has(e4) || (r2.add(e4), o2.push(n3));
      }
    }
  }
  return !1;
}
function Nd(e2) {
  const t2 = e2.toLowerCase();
  return vd.some((e3) => t2 === e3 || t2.startsWith(`${e3}/`));
}
var Ld = /* @__PURE__ */ Symbol("failClosed"), Id = 200, $d = 4096;
function Fd(e2) {
  const t2 = e2.inert.map((e3) => e3 ? "1" : "0").join("");
  return `${e2.text}\0${t2}`;
}
function Vd(e2) {
  const t2 = e2.toLowerCase();
  return yd.some((e3) => t2 === e3 || t2.startsWith(`${e3}/`));
}
var zd = /[0-9a-fA-F]/, Bd = new TextDecoder("utf-8", {
  fatal: !0,
  ignoreBOM: !0
});
function Ud(e2, t2) {
  const {
    text: n2,
    inert: r2
  } = e2;
  let o2 = "";
  const i2 = [];
  let a2 = !1, s2 = [];
  const c2 = () => {
    if (s2.length === 0) return !0;
    let e3;
    try {
      e3 = Bd.decode(new Uint8Array(s2));
    } catch {
      return !1;
    }
    if (s2 = [], e3.includes("?") || e3.includes("#")) return !1;
    o2 += e3;
    for (let t3 = 0; t3 < e3.length; t3++) i2.push(!0);
    return a2 = !0, !0;
  };
  for (let l2 = 0; l2 < n2.length; l2++) {
    const e3 = n2[l2];
    if (e3 !== "%" || r2[l2]) {
      if (!c2()) return Ld;
      o2 += e3, i2.push(r2[l2] ?? !1);
      continue;
    }
    const a3 = n2[l2 + 1], u2 = n2[l2 + 2];
    if (a3 === void 0 || u2 === void 0 || r2[l2 + 1] || r2[l2 + 2] || !zd.test(a3) || !zd.test(u2))
      return Ld;
    const d2 = `${a3}${u2}`.toUpperCase();
    if (t2.keepSlash !== !0 || d2 !== "2F") s2.push(Number.parseInt(d2, 16)), l2 += 2;
    else {
      if (!c2()) return Ld;
      o2 += n2.slice(l2, l2 + 3), i2.push(!1, !1, !1), l2 += 2;
    }
  }
  return c2() ? a2 ? {
    text: o2,
    inert: i2
  } : null : Ld;
}
var Hd = /^%(?:[01][0-9a-f]|7f)$/i, Wd = /^%e2%80%a[89]$/i, Kd = /%(?:[01][0-9a-f]|7f)|%e2%80%a[89]/i;
function Xd(e2) {
  return e2 < 32 || e2 === 127 || e2 === 8232 || e2 === 8233;
}
var Gd = [(e2) => Ud(e2, {}), (e2) => Ud(e2, {
  keepSlash: !0
}), function(e2) {
  const {
    text: t2,
    inert: n2
  } = e2;
  let r2 = "";
  const o2 = [];
  let i2 = !1, a2 = !1;
  for (let s2 = 0; s2 < t2.length; s2++) {
    const e3 = t2[s2];
    if (a2) {
      if (e3 !== "/") {
        i2 = !0;
        continue;
      }
      a2 = !1;
    }
    e3 !== ";" ? (r2 += e3, o2.push(n2[s2] ?? !1)) : (a2 = !0, i2 = !0);
  }
  return i2 ? {
    text: r2,
    inert: o2
  } : null;
}, function(e2) {
  const {
    text: t2,
    inert: n2
  } = e2;
  let r2 = "";
  const o2 = [];
  let i2 = !1;
  for (let a2 = 0; a2 < t2.length; a2++) {
    let e3 = t2[a2];
    e3 === "\\" && (e3 = "/", i2 = !0), e3 === "/" && r2.endsWith("/") ? i2 = !0 : (r2 += e3, o2.push(n2[a2] ?? !1));
  }
  return i2 ? {
    text: r2,
    inert: o2
  } : null;
}, function(e2) {
  const {
    text: t2,
    inert: n2
  } = e2;
  let r2 = 0, o2 = t2.length;
  for (; r2 < o2 && t2.charCodeAt(r2) <= 32; ) r2++;
  for (; o2 > r2 && t2.charCodeAt(o2 - 1) <= 32; ) o2--;
  let i2 = "";
  const a2 = [];
  for (let s2 = r2; s2 < o2; s2++) {
    const e3 = t2.charCodeAt(s2);
    e3 !== 9 && e3 !== 10 && e3 !== 13 && (i2 += t2[s2], a2.push(n2[s2] ?? !1));
  }
  return i2 === t2 ? null : {
    text: i2,
    inert: a2
  };
}, function(e2) {
  const {
    text: t2,
    inert: n2
  } = e2;
  let r2 = t2.length;
  for (; ; )
    if (r2 > 0 && Xd(t2.charCodeAt(r2 - 1))) r2 -= 1;
    else if (r2 >= 3 && Hd.test(t2.slice(r2 - 3, r2))) r2 -= 3;
    else {
      if (!(r2 >= 9 && Wd.test(t2.slice(r2 - 9, r2)))) break;
      r2 -= 9;
    }
  const o2 = t2.slice(0, r2);
  return r2 === t2.length || (function(e3) {
    for (let t3 = 0; t3 < e3.length; t3++)
      if (Xd(e3.charCodeAt(t3))) return !0;
    return Kd.test(e3);
  })(o2) ? null : {
    text: o2,
    inert: n2.slice(0, r2)
  };
}, function(e2) {
  const {
    text: t2,
    inert: n2
  } = e2;
  if (!t2.startsWith("/")) return null;
  const r2 = [];
  let o2 = {
    text: "",
    inert: []
  }, i2 = !1;
  const a2 = () => {
    const e3 = o2.text.toLowerCase().replace(/%2e/g, ".");
    e3 === "." ? i2 = !0 : e3 === ".." ? (i2 = !0, r2.pop()) : r2.push(o2), o2 = {
      text: "",
      inert: []
    };
  };
  for (let l2 = 1; l2 < t2.length; l2++) {
    const e3 = t2[l2];
    e3 !== "/" ? (o2.text += e3, o2.inert.push(n2[l2] ?? !1)) : a2();
  }
  if (a2(), !i2) return null;
  let s2 = "";
  const c2 = [];
  for (const l2 of r2) s2 += "/", c2.push(!1), s2 += l2.text, c2.push(...l2.inert);
  return s2 === "" && (s2 = "/", c2.push(!1)), {
    text: s2,
    inert: c2
  };
}];
function qd(e2, t2, n2) {
  return Zd(e2, (e3) => {
    const r2 = t2.filter((t3) => e3.has(t3));
    if (r2.length === 0 || n2 !== void 0 && !n2(e3)) return !1;
    for (const t3 of r2) e3.delete(t3);
    return !0;
  });
}
function Zd(e2, t2) {
  const n2 = e2.replace(/[\t\n\r]/g, "");
  let r2 = 0, o2 = n2.length;
  for (; r2 < o2 && n2.charCodeAt(r2) <= 32; ) r2++;
  for (; o2 > r2 && n2.charCodeAt(o2 - 1) <= 32; ) o2--;
  const i2 = n2.slice(r2, o2), a2 = i2.indexOf("#"), s2 = a2 === -1 ? "" : i2.slice(a2), c2 = a2 === -1 ? i2 : i2.slice(0, a2), l2 = c2.indexOf("?");
  if (l2 === -1) return e2;
  const u2 = new URLSearchParams(c2.slice(l2 + 1));
  if (!t2(u2)) return e2;
  const d2 = u2.toString();
  return c2.slice(0, l2) + (d2 === "" ? "" : `?${d2}`) + s2;
}
function Yd(e2) {
  return !/[\\\t\n\r]/.test(e2) && (e2.startsWith("/") && !e2.startsWith("//") || e2.startsWith("?") || e2.startsWith("#"));
}
function Qd(e2) {
  if (typeof e2 != "string" || e2 === "") return null;
  let t2;
  try {
    t2 = new URL(e2);
  } catch {
    return null;
  }
  if (t2.protocol !== "https:" && t2.protocol !== "http:") return null;
  const n2 = t2.hostname.endsWith(".") ? t2.hostname.slice(0, -1) : t2.hostname;
  return t2.searchParams.has("open_in_browser") && ud.has(n2) && (Md(t2.pathname) || t2.pathname.includes(";") || Ad(t2) || wd(t2)) && t2.searchParams.delete(ld), t2.href;
}
({}).NEXT_PUBLIC_APP_ENV;
var Jd = [
  "/api/",
  "/edge-api/",
  "/web-api/",
  "/v1/",
  "/v2/",
  "/mcp-registry/",
  "/sandbox/",
  "/oauth/",
  "/claudeai-rpc/"
], ef = ["/redirect/", "/cai/"], tf = ["/logout/", "/sso-callback/", "/magic-link/", "/partner-callback/"], nf = ["/partner-callback/signed-out/", "/partner-callback/gcp/signed-out/"], rf = [
  "/connect/",
  "/connect-github/",
  "/github-integration/",
  "/lti/",
  "/referral/",
  "/login/app-google-auth/",
  "/login/popup-google-auth/",
  "/login/apple-callback/",
  "/partner-onboarding/"
];
function of(e2) {
  return e2.replace(/[\x00-\x1f\x7f]/g, "").replace(/\\/g, "/").replace(/\/{2,}/g, "/").toLowerCase();
}
function af(e2, t2) {
  return t2.some((t3) => e2.startsWith(t3) || e2 === t3.slice(0, -1));
}
var sf = /* @__PURE__ */ new Set(["/oauth/authorize", "/oauth/code", "/oauth/device"]), cf = "http://example.com";
function lf(e2) {
  const t2 = e2.replace(/[\x00-\x1f\x7f]/g, "").replace(/\\/g, "/");
  try {
    const e3 = new URL(t2, cf);
    return e3.origin !== cf ? null : e3.pathname.replace(/\/{2,}/g, "/").toLowerCase();
  } catch {
    return null;
  }
}
function uf(e2) {
  if (!e2.includes(";")) return [e2];
  const t2 = lf(e2.replace(/;[^/]*/g, ""));
  return t2 === null ? null : [e2, t2];
}
function df(e2) {
  const t2 = uf(e2);
  return t2 === null || t2.some((e3) => af(e3, ef) || !(function(e4) {
    for (const t3 of sf)
      if (e4 === t3 || e4.startsWith(`${t3}/`)) return !0;
    return !1;
  })(e3) && af(e3, Jd));
}
function ff(e2) {
  const t2 = uf(e2);
  return t2 === null || t2.some((e3) => af(e3, tf) && !af(e3, nf));
}
function hf(e2) {
  const t2 = uf(e2);
  return t2 === null || t2.some((e3) => af(e3, rf));
}
function pf(e2) {
  return wf(e2, {
    literal: (e3) => af(e3, ef),
    spelling: df
  });
}
function mf(e2) {
  return wf(e2, {
    spelling: ff
  });
}
function gf(e2) {
  return wf(e2, {
    spelling: hf
  });
}
var yf = 32, vf = /[\u2028\u2029]/g, bf = /[\x00-\x1f\x7f]/g;
function _f(e2) {
  return (e2.search(vf) === -1 ? [e2] : [e2, e2.replace(vf, "")]).flatMap((e3) => e3.search(bf) === -1 ? [
    e3
  ] : [e3, e3.replace(bf, (e4) => encodeURIComponent(e4))]);
}
function wf(e2, t2, n2 = 0) {
  const r2 = (function(e3) {
    let t3 = "";
    for (const o3 of e3) o3 !== "	" && o3 !== `
` && o3 !== "\r" && (t3 += o3);
    let n3 = 0, r3 = t3.length;
    for (; n3 < r3 && t3.charCodeAt(n3) <= 32; ) n3 += 1;
    for (; r3 > n3 && t3.charCodeAt(r3 - 1) <= 32; ) r3 -= 1;
    return t3.slice(n3, r3);
  })(e2).replace(/\\/g, "/"), o2 = /^([a-z][a-z0-9+.-]*):/i.exec(r2);
  if (o2) {
    if (n2 >= yf) return !0;
    try {
      const e3 = new URL(r2, `${o2[1].toLowerCase()}://example.com`);
      return wf(`${e3.pathname}${e3.search}`, t2, n2 + 1);
    } catch {
      return !0;
    }
  }
  if (!r2.startsWith("/")) return !1;
  let i2 = [r2];
  for (let a2 = 0; a2 < 3; a2 += 1) {
    const e3 = /* @__PURE__ */ new Set();
    for (const n3 of i2)
      for (const r3 of _f(n3)) {
        if (t2.literal?.(of(r3))) return !0;
        const n4 = lf(r3);
        if (n4 === null || t2.spelling(n4)) return !0;
        try {
          e3.add(decodeURIComponent(n4));
        } catch {
          return !0;
        }
      }
    i2 = [...e3];
  }
  return !1;
}
var xf = /^\/api\/desktop\/(?:darwin|win32|linux)\/[a-z0-9_-]+\/[a-z0-9_-]+\/latest\/redirect$/;
function Ef(e2) {
  return !e2.includes("%") && xf.test(of(e2));
}
function Cf(e2) {
  return pf(e2) && !Ef(e2);
}
var Sf = (0, Re.createContext)(null), Rf = /* @__PURE__ */ new Map();
function kf({
  version: e2,
  platform: t2
} = {}) {
  const n2 = (0, Re.useContext)(Sf);
  if (typeof window > "u") return !!n2 && Xc(n2, {
    version: e2,
    platform: t2
  });
  const r2 = `${e2 ?? ""}\0${t2 ?? ""}`, o2 = Rf.get(r2);
  if (o2 !== void 0) return o2;
  const i2 = Xc(window.navigator.userAgent, {
    version: e2,
    platform: t2
  });
  return Rf.set(r2, i2), i2;
}
var Af = (e2) => !e2.includes("%") && !e2.includes(";") && (e2 === "/docs" || e2.startsWith("/docs/")) && e2.split("/").every((e3) => !e3.startsWith(".."));
function Pf(e2) {
  const t2 = typeof window > "u" ? void 0 : window.location.origin;
  let n2;
  try {
    n2 = new URL(e2, t2);
  } catch {
    return Of(String(e2));
  }
  return n2.searchParams.has("open_in_browser") && n2.searchParams.delete(ld), t2 !== void 0 && n2.origin === t2 ? n2.pathname.includes(";") || n2.pathname.includes("%") || !n2.pathname.split("/").every((e3) => !e3.startsWith("..")) || Cf(n2.pathname) || Md(n2.pathname) || Ad(n2) || wd(n2) || (n2.username = "", n2.password = "", n2.searchParams.set(ld, "1")) : (n2.protocol === "https:" || n2.protocol === "http:") && ud.has(n2.hostname) && Af(n2.pathname) ? (n2.protocol = "https:", n2.username = "", n2.password = "", n2.searchParams.set(ld, "1")) : n2.protocol !== "https:" && n2.protocol !== "http:" || !ud.has(n2.hostname) || n2.hostname.startsWith("www.") || n2.hostname === "preview.claude.com" || n2.search !== "" || n2.hash !== "" || n2.pathname.includes(
    ";"
  ) || n2.pathname.includes("%") || !n2.pathname.split("/").every((e3) => !e3.startsWith("..")) || Cf(n2.pathname) || Md(n2.pathname) || Ad(n2) || wd(n2) || (n2.protocol = "https:", n2.username = "", n2.password = "", n2.searchParams.set(ld, "1")), n2.toString();
}
function Of(e2) {
  return qd(e2, [ld]);
}
function Tf({
  webBehavior: e2 = "navigate",
  desktopBehavior: t2 = "navigate",
  ref: n2,
  ...r2
}) {
  const {
    href: o2
  } = r2, i2 = (function({
    href: e3,
    webBehavior: t3 = "navigate",
    desktopBehavior: n3 = "navigate"
  }) {
    return kf() ? n3 === "open-in-browser" ? {
      href: Pf(e3),
      target: "_blank"
    } : n3 === "navigate" ? {
      href: String(e3)
    } : (function(e4, t4) {
      throw new Error(t4 ?? "Did not expect to get here");
    })(0, "Unknown desktop behavior") : {
      href: String(e3),
      ...t3 === "new-tab" && {
        target: "_blank"
      }
    };
  })({
    href: o2,
    webBehavior: e2,
    desktopBehavior: t2
  });
  if (i2.href !== o2) return (0, Me.jsx)("a", {
    ref: n2,
    ...r2,
    ...i2
  });
  if ((function(e3) {
    return e3.startsWith("?") || e3.startsWith("#");
  })(o2)) return (0, Me.jsx)(Bu.default, {
    ref: n2,
    ...r2,
    href: o2,
    target: i2.target
  });
  if (Yd(o2)) {
    const e3 = new URL(o2, "http://_"), t3 = e3.pathname.replace(/\\/g, "/").replace(/^\/+/, "/");
    if (Yd(t3)) return (0, Me.jsx)(Bu.default, {
      ref: n2,
      ...r2,
      href: {
        pathname: t3,
        search: e3.search,
        hash: e3.hash
      },
      target: i2.target
    });
  }
  return (0, Me.jsx)("a", {
    ref: n2,
    ...r2,
    ...i2
  });
}
Tf.displayName = "DesktopSafeLink";
var jf = (e2) => typeof e2 == "boolean" ? `${e2}` : e2 === 0 ? "0" : e2, Mf = g, Df = (e2, t2) => (n2) => {
  var r2;
  if (t2?.variants == null) return Mf(
    e2,
    n2?.class,
    n2?.className
  );
  const {
    variants: o2,
    defaultVariants: i2
  } = t2, a2 = Object.keys(o2).map((e3) => {
    const t3 = n2?.[e3], r3 = i2?.[e3];
    if (t3 === null) return null;
    const a3 = jf(t3) || jf(r3);
    return o2[e3][a3];
  }), s2 = n2 && Object.entries(n2).reduce((e3, t3) => {
    let [n3, r3] = t3;
    return r3 === void 0 || (e3[n3] = r3), e3;
  }, {}), c2 = t2 == null || (r2 = t2.compoundVariants) === null || r2 === void 0 ? void 0 : r2.reduce((e3, t3) => {
    let {
      class: n3,
      className: r3,
      ...o3
    } = t3;
    return Object.entries(o3).every((e4) => {
      let [t4, n4] = e4;
      return Array.isArray(n4) ? n4.includes({
        ...i2,
        ...s2
      }[t4]) : {
        ...i2,
        ...s2
      }[t4] === n4;
    }) ? [...e3, n3, r3] : e3;
  }, []);
  return Mf(e2, a2, c2, n2?.class, n2?.className);
}, Nf = (0, Re.memo)(function({
  size: e2 = "md",
  fullscreen: t2 = !1,
  inheritColor: n2,
  delay: r2 = 0,
  className: o2,
  containerClassName: i2
}) {
  const [a2, s2] = (0, Re.useState)(r2 > 0);
  return (0, Re.useEffect)(() => {
    if (!r2) return;
    const e3 = setTimeout(() => s2(!1), r2);
    return () => clearTimeout(e3);
  }, [r2]), (0, Me.jsx)("div", {
    className: g(
      t2 ? "fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" : "m-auto",
      i2
    ),
    children: (0, Me.jsx)("div", {
      className: g(
        e2 === "sm" && "h-4 w-4 border-2",
        e2 === "md" && "h-20 w-20 border-8",
        n2 ? "border-current" : "border-border-200",
        "text-secondary inline-block animate-spin rounded-full border-solid border-r-transparent align-[-0.125em] motion-reduce:animate-none",
        a2 && "hidden",
        o2
      ),
      role: "status",
      children: (0, Me.jsx)("span", {
        className: "sr-only",
        children: (0, Me.jsx)(l, {
          defaultMessage: "Loading...",
          id: "gjBiyjshwX"
        })
      })
    })
  });
}), Lf = /(macintosh|macintel|macppc|mac68k|macos)/i;
function If() {
  return e2 = () => Lf.test(window.navigator.userAgent), t2 = !1, $o() ? e2() : t2;
  var e2, t2;
}
function $f(e2, t2) {
  if (!e2) return [];
  const n2 = e2.toLowerCase().split("+").map((e3) => e3.trim()), r2 = [], o2 = [];
  n2.forEach((e3) => {
    ["cmd", "command", "meta", "ctrl", "control", "alt", "option", "shift"].includes(e3) ? r2.push(e3) : o2.push(e3);
  });
  const i2 = ["ctrl", "control", "alt", "option", "shift", "cmd", "command", "meta"], a2 = (e3) => i2.indexOf(t2 || e3 !== "cmd" && e3 !== "command" && e3 !== "meta" ? e3 : "ctrl");
  return [...r2.sort((e3, t3) => a2(e3) - a2(t3)).map((e3) => t2 ? {
    ctrl: "\u2303",
    control: "\u2303",
    alt: "\u2325",
    option: "\u2325",
    shift: "\u21E7",
    cmd: "\u2318",
    command: "\u2318",
    meta: "\u2318"
  }[e3] : {
    ctrl: "Ctrl",
    control: "Ctrl",
    alt: "Alt",
    option: "Alt",
    shift: "Shift",
    cmd: "Ctrl",
    command: "Ctrl",
    meta: "Ctrl"
  }[e3]), ...o2.map((e3) => {
    if (t2) {
      if (e3 === "space") return "\u2423";
      if (e3 === "enter" || e3 === "return") return "\u23CE";
      if (e3 === "delete" || e3 === "backspace") return "\u232B";
      if (e3 === "escape" || e3 === "esc") return "Esc";
      if (e3 === "tab") return "\u21E5";
      if (e3 === "up") return "\u2191";
      if (e3 === "down") return "\u2193";
      if (e3 === "left") return "\u2190";
      if (e3 === "right") return "\u2192";
    } else {
      if (e3 === "space") return "Space";
      if (e3 === "enter" || e3 === "return") return "Enter";
      if (e3 === "delete" || e3 === "backspace") return "Backspace";
      if (e3 === "escape" || e3 === "esc") return "Esc";
      if (e3 === "tab") return "Tab";
      if (e3 === "up") return "Up";
      if (e3 === "down") return "Down";
      if (e3 === "left") return "Left";
      if (e3 === "right") return "Right";
    }
    return e3.match(/^f\d+$/) || e3.length === 1 ? e3.toUpperCase() : e3.charAt(0).toUpperCase() + e3.slice(1);
  })];
}
function Ff({
  shortcut: e2,
  small: t2 = !1,
  onDark: n2 = !1,
  className: r2
}) {
  const o2 = $f(e2, If() ?? !1);
  return (0, Me.jsx)("div", {
    className: g(r2, "pointer-coarse:hidden flex items-center gap-1", t2 ? "gap-1" : "gap-1.5"),
    children: o2.map((e3, r3) => (0, Me.jsx)("kbd", {
      className: g(
        "font-base select-none inline-flex items-center justify-center rounded-[4px]",
        t2 ? "min-w-5 h-5 px-1" : "min-w-7 h-7 px-2",
        n2 ? "bg-bg-000/25" : "bg-bg-300"
      ),
      children: e3
    }, r3))
  });
}
function Vf(e2) {
  return e2?.nodeType === 1 ? e2 : null;
}
var zf = 100, Bf = (0, Re.createContext)(0), Uf = {
  modal: 40,
  tooltip: 30,
  contextmenu: 30,
  popover: 20,
  menu: 20,
  combobox: 20,
  coachmark: 10
}, Hf = "[&>*]:z-[var(--cds-portal-z)] [&>:not([inert])]:draggable-none";
function Wf(e2, t2) {
  Number.isInteger(t2) && t2 >= 0 && t2 < zf;
}
function Kf(e2) {
  return (function(e3, t2) {
    const n2 = (0, Re.useContext)(Bf);
    if (t2 === void 0) {
      const t3 = n2 + zf, r3 = t3 + Uf[e3];
      return {
        base: t3,
        style: {
          zIndex: r3,
          "--cds-layer-base": t3
        },
        portalProps: {
          className: Hf,
          style: {
            "--cds-portal-z": r3,
            "--cds-layer-base": t3
          }
        }
      };
    }
    Wf(0, t2);
    const r2 = n2 + t2;
    return {
      base: n2,
      style: {
        zIndex: r2,
        "--cds-layer-base": n2
      },
      portalProps: {
        className: Hf,
        style: {
          "--cds-portal-z": r2,
          "--cds-layer-base": n2
        }
      }
    };
  })(e2);
}
function Xf(e2) {
  return (function(e3) {
    const t2 = e3;
    return t2?.nodeType === 1 ? t2.namespaceURI : void 0;
  })(e2) === "http://www.w3.org/1999/xhtml";
}
var Gf = (0, Re.createContext)(null);
function qf(e2) {
  if (!e2.isConnected) return !1;
  for (let t2 = e2; t2 !== null; t2 = t2.parentElement)
    if (Xf(t2) && t2.style.display === "none") return !0;
  return !1;
}
function Zf(e2) {
  for (const t2 of e2.children)
    if (t2.hasAttribute("data-open")) return !0;
  return !1;
}
function Yf({
  actionsRef: e2,
  children: t2
}) {
  const [n2] = (0, Re.useState)(() => /* @__PURE__ */ new Set()), r2 = (0, Re.useRef)(!1);
  return (0, Re.useEffect)(() => (r2.current && (r2.current = !1, e2.current?.close?.()), () => {
    r2.current = !1;
    for (const e3 of n2) qf(e3) && Zf(e3) && (r2.current = !0);
  }), [e2, n2]), (0, Me.jsx)(Gf.Provider, {
    value: n2,
    children: t2
  });
}
function Qf(e2, t2) {
  const n2 = Vf(t2);
  return n2 === null || n2.parentElement !== e2 ? null : n2.childElementCount === 0 && n2.style.position === "fixed" ? n2 : null;
}
function Jf(e2, t2) {
  const n2 = Qf(e2, t2);
  if (n2 === null) return !1;
  const r2 = Vf(n2.ownerDocument.activeElement), o2 = e2.parentElement ?? e2;
  return r2 === null || !o2.contains(r2);
}
function eh(e2) {
  e2.pointerType !== "touch" && Jf(e2.currentTarget, e2.target) && e2.preventDefault();
}
function th(e2) {
  Jf(e2.currentTarget, e2.target) && e2.preventDefault();
}
var nh = null;
function rh(e2) {
  const t2 = e2.currentTarget;
  let n2 = null;
  for (const s2 of t2.children)
    if (n2 = Qf(t2, s2), n2 !== null) break;
  if (n2 === null) return;
  const r2 = n2;
  if (nh !== null && nh.event === e2.nativeEvent) {
    r2.style.pointerEvents = "none";
    const e3 = nh.restoreAll;
    return void (nh.restoreAll = () => {
      r2.style.pointerEvents = "", e3();
    });
  }
  nh?.restoreAll(), r2.style.pointerEvents = "none";
  const o2 = r2.ownerDocument, i2 = {
    event: e2.nativeEvent,
    restoreAll: () => {
      r2.style.pointerEvents = "";
      for (const e3 of oh) o2.removeEventListener(e3, a2, !0);
      nh === i2 && (nh = null);
    }
  }, a2 = () => i2.restoreAll();
  nh = i2;
  for (const s2 of oh) o2.addEventListener(s2, a2, !0);
}
var oh = ["dragend", "drop", "pointerdown"], ih = (0, Re.createContext)(!1), ah = (0, Re.createContext)(!1), sh = (0, Re.createContext)("div"), ch = (0, Re.createContext)(null), lh = (0, Re.createContext)(null);
function uh({
  children: e2
}) {
  return (0, Me.jsx)(ah.Provider, {
    value: !1,
    children: (0, Me.jsx)(sh.Provider, {
      value: "div",
      children: (0, Me.jsx)(lh.Provider, {
        value: null,
        children: (0, Me.jsx)(ch.Provider, {
          value: null,
          children: e2
        })
      })
    })
  });
}
function dh({
  children: e2,
  className: t2,
  style: n2,
  surface: r2,
  density: o2,
  companionModalCatcher: i2 = !1,
  closeOnActivityHide: a2 = !1
}) {
  const s2 = (function(e3) {
    const t3 = (0, Re.useContext)(Gf), n3 = (0, Re.useRef)(null);
    return (0, Re.useEffect)(() => {
      const r3 = n3.current;
      if (e3 && t3 !== null && r3 !== null) return t3.add(r3), () => {
        t3.delete(r3);
      };
    }, [t3, e3]), n3;
  })(a2), c2 = je(ft, s2), l2 = yr(), u2 = o2 ?? l2, d2 = vr(), f2 = (function() {
    const e3 = (0, Re.useContext)(mt) ?? gt;
    return (0, Re.useSyncExternalStore)(e3.subscribe, e3.getId, () => e3.getServerSnapshot()?.theme.id);
  })(), h2 = (0, Re.useContext)(sr) ?? "web", p2 = (0, Re.useContext)(cr), m2 = (function(e3) {
    const [t3] = (0, Re.useState)(at);
    return (0, Re.useSyncExternalStore)(e3 ? t3.subscribe : st, e3 ? t3.getSnapshot : ct, ct);
  })(p2 === void 0) ?? p2, g2 = (0, Re.useContext)(lr), y2 = (0, Re.useContext)(lt), v2 = (0, Re.useContext)(ur), b2 = (0, Re.useContext)(hr), _2 = r2 ?? b2, w2 = _2 || g2 !== void 0 || n2 ? {
    ..._r(_2),
    ...br(g2),
    ...n2
  } : void 0;
  return (0, Me.jsx)("div", {
    ref: c2,
    className: Yn("cds-root pointer-events-auto", t2),
    "data-cds-portal": "",
    "data-density": u2,
    "data-mode": d2,
    "data-cds-theme": f2,
    "data-platform": h2,
    "data-font": m2,
    "data-cds-fizzy-lake": y2,
    "data-page-bg": v2,
    style: w2,
    onPointerDown: i2 ? eh : void 0,
    onMouseDown: i2 ? th : void 0,
    onDragStart: i2 ? rh : void 0,
    children: (0, Me.jsx)(or.Provider, {
      value: u2,
      children: (0, Me.jsx)(hr.Provider, {
        value: _2,
        children: (0, Me.jsx)(gr.Provider, {
          value: !0,
          children: (0, Me.jsx)(ih.Provider, {
            value: !1,
            children: (0, Me.jsx)(uh, {
              children: e2
            })
          })
        })
      })
    })
  });
}
function fh() {
  return typeof window < "u";
}
function hh(e2) {
  return gh(e2) ? (e2.nodeName || "").toLowerCase() : "#document";
}
function ph(e2) {
  var t2;
  return (e2 == null || (t2 = e2.ownerDocument) == null ? void 0 : t2.defaultView) || window;
}
function mh(e2) {
  var t2;
  return (t2 = (gh(e2) ? e2.ownerDocument : e2.document) || window.document) == null ? void 0 : t2.documentElement;
}
function gh(e2) {
  return !!fh() && (e2 instanceof Node || e2 instanceof ph(e2).Node);
}
function yh(e2) {
  return !!fh() && (e2 instanceof Element || e2 instanceof ph(e2).Element);
}
function vh(e2) {
  return !!fh() && (e2 instanceof HTMLElement || e2 instanceof ph(e2).HTMLElement);
}
function bh(e2) {
  return !(!fh() || typeof ShadowRoot > "u") && (e2 instanceof ShadowRoot || e2 instanceof ph(e2).ShadowRoot);
}
function _h(e2) {
  const {
    overflow: t2,
    overflowX: n2,
    overflowY: r2,
    display: o2
  } = Oh(e2);
  return /auto|scroll|overlay|hidden|clip/.test(t2 + r2 + n2) && o2 !== "inline" && o2 !== "contents";
}
function wh(e2) {
  return /^(table|td|th)$/.test(hh(e2));
}
function xh(e2) {
  try {
    if (e2.matches(":popover-open")) return !0;
  } catch {
  }
  try {
    return e2.matches(":modal");
  } catch {
    return !1;
  }
}
var Eh, Ch = /transform|translate|scale|rotate|perspective|filter/, Sh = /paint|layout|strict|content/, Rh = (e2) => !!e2 && e2 !== "none";
function kh(e2) {
  const t2 = yh(e2) ? Oh(e2) : e2;
  return Rh(t2.transform) || Rh(t2.translate) || Rh(t2.scale) || Rh(t2.rotate) || Rh(t2.perspective) || !Ah() && (Rh(t2.backdropFilter) || Rh(t2.filter)) || Ch.test(t2.willChange || "") || Sh.test(t2.contain || "");
}
function Ah() {
  return Eh == null && (Eh = typeof CSS < "u" && CSS.supports && CSS.supports(
    "-webkit-backdrop-filter",
    "none"
  )), Eh;
}
function Ph(e2) {
  return /^(html|body|#document)$/.test(hh(e2));
}
function Oh(e2) {
  return ph(e2).getComputedStyle(e2);
}
function Th(e2) {
  return yh(e2) ? {
    scrollLeft: e2.scrollLeft,
    scrollTop: e2.scrollTop
  } : {
    scrollLeft: e2.scrollX,
    scrollTop: e2.scrollY
  };
}
function jh(e2) {
  if (hh(e2) === "html") return e2;
  const t2 = e2.assignedSlot || e2.parentNode || bh(e2) && e2.host || mh(e2);
  return bh(t2) ? t2.host : t2;
}
function Mh(e2) {
  const t2 = jh(e2);
  return Ph(t2) ? (e2.ownerDocument || e2).body : vh(t2) && _h(t2) ? t2 : Mh(t2);
}
function Dh(e2, t2, n2) {
  var r2;
  t2 === void 0 && (t2 = []), n2 === void 0 && (n2 = !0);
  const o2 = Mh(e2), i2 = o2 === ((r2 = e2.ownerDocument) == null ? void 0 : r2.body), a2 = ph(o2);
  if (i2) {
    const e3 = Nh(a2);
    return t2.concat(a2, a2.visualViewport || [], _h(o2) ? o2 : [], e3 && n2 ? Dh(e3) : []);
  }
  return t2.concat(o2, Dh(o2, [], n2));
}
function Nh(e2) {
  return e2.parent && Object.getPrototypeOf(e2.parent) ? e2.frameElement : null;
}
var Lh = {
  icons: {
    Activity: 57344,
    Add: 57345,
    AddCircle: 57346,
    Agent: 57347,
    Alarm: 57348,
    Android: 57349,
    Ant: 57350,
    Apple: 57351,
    Archive: 57352,
    ArrowDown: 57353,
    ArrowDownCircle: 57354,
    ArrowInSquare: 57355,
    ArrowLeft: 57356,
    ArrowLeftCircle: 57357,
    ArrowOutSquare: 57358,
    ArrowReturn: 57359,
    ArrowRight: 57360,
    ArrowRightCircle: 57361,
    ArrowSplitRight: 57362,
    ArrowUp: 57363,
    ArrowUpCircle: 57364,
    ArrowUpRight: 57365,
    ArrowsOut: 57366,
    Artifacts: 57367,
    Atom: 57368,
    Attachment: 57369,
    Batch: 57370,
    Beaker: 57371,
    Binoculars: 57372,
    Book: 57373,
    BookClosed: 57374,
    BookText: 57375,
    Box: 57376,
    BrowseSelect: 57377,
    Bullhorn: 57378,
    Cache: 57379,
    Calendar: 57380,
    Camera: 57381,
    Capacity: 57382,
    CaretDown: 57383,
    CaretDownUp: 57384,
    CaretLeft: 57385,
    CaretRight: 57386,
    CaretUp: 57387,
    CaretUpDown: 57388,
    ChangesPlusMinus: 57389,
    ChangesPlusMinusFilled: 57390,
    Chart: 57391,
    ChartLine: 57392,
    Chat: 57393,
    ChatAdd: 57394,
    ChatAddFilled: 57395,
    ChatDelete: 57396,
    ChatDeleteFilled: 57397,
    ChatFilled: 57398,
    ChatSimple: 57399,
    ChatSimpleFilled: 57400,
    Chats: 57401,
    ChatsFilled: 57402,
    Check: 57403,
    CheckCircle: 57404,
    CheckCircleFilled: 57405,
    CheckDouble: 57406,
    Checklist: 57407,
    ChecklistFilled: 57408,
    Clipboard: 57409,
    ClipboardArrow: 57410,
    Clock: 57411,
    Cloud: 57412,
    CloudFilled: 57413,
    CloudSlash: 57414,
    CloudSlashFilled: 57415,
    Code: 57416,
    CodeBlock: 57417,
    CodeBrackets: 57418,
    CodeFilled: 57419,
    CoffeeCup: 57420,
    Collapse: 57421,
    CommandCard: 57422,
    CommandLine: 57423,
    CommandLineFilled: 57424,
    CommandLinePrompt: 57425,
    Compact: 57426,
    Computer: 57427,
    Concierge: 57428,
    Connectors: 57429,
    Copy: 57430,
    Create: 57431,
    CreditCard: 57432,
    Cursor: 57433,
    CursorFilled: 57434,
    DNA: 57435,
    Database: 57436,
    Disconnect: 57437,
    Dispatch: 57438,
    DollarSign: 57439,
    DotsCircle: 57440,
    DotsHorizontal: 57441,
    DotsVertical: 57442,
    Download: 57443,
    Edit: 57444,
    Email: 57445,
    Evals: 57446,
    Expand: 57447,
    ExtendedThinking: 57448,
    Eye: 57449,
    EyeSlash: 57450,
    Fastforward: 57451,
    File: 57452,
    FileAdd: 57453,
    FileUpload: 57454,
    Files: 57455,
    Filter: 57456,
    Flag: 57457,
    Folder: 57458,
    FolderOpen: 57459,
    FolderPlus: 57460,
    Ghost: 57461,
    GhostFilled: 57462,
    Gift: 57463,
    GitBranch: 57464,
    GitCommit: 57465,
    GitDiff: 57466,
    GitFork: 57467,
    GitMerge: 57468,
    GitMergeConflict: 57469,
    GitMergedSimple: 57470,
    GitPullRequest: 57471,
    GitPullRequestClosed: 57472,
    GitPullRequestDraft: 57473,
    Globe: 57474,
    GraduationCap: 57475,
    Grid: 57476,
    Hand: 57477,
    HandHeart: 57478,
    Haptics: 57479,
    Help: 57480,
    History: 57481,
    Home: 57482,
    ID: 57483,
    Image: 57484,
    Indent: 57485,
    InfoSimple: 57486,
    Info: 57487,
    Interactive: 57488,
    Key: 57489,
    Keyboard: 57490,
    Laptop: 57491,
    LaptopFilled: 57492,
    LaptopSlash: 57493,
    Library: 57494,
    Lightbulb: 57495,
    Lightning: 57496,
    Link: 57497,
    LinkSimple: 57498,
    ListAdd: 57499,
    ListBullet: 57500,
    ListNumbered: 57501,
    Location: 57502,
    LocationQuestionMark: 57503,
    LocationSlash: 57504,
    Lock: 57505,
    LockOpen: 57506,
    LockShield: 57507,
    Logout: 57508,
    Mailbox: 57509,
    MapPin: 57510,
    Mcp: 57511,
    Memory: 57512,
    Mention: 57513,
    Menu: 57514,
    Microphone: 57515,
    MicrophoneFilled: 57516,
    MicrophoneSlash: 57517,
    Minus: 57518,
    MobilePhone: 57519,
    Moon: 57520,
    MoonFilled: 57521,
    MoonStars: 57522,
    Note: 57523,
    Notification: 57524,
    NotificationSlash: 57525,
    Organization: 57526,
    Owl: 57527,
    Palette: 57528,
    PaletteFilled: 57529,
    PaperPlane: 57530,
    Pause: 57531,
    Phone: 57532,
    Pin: 57533,
    PinFilled: 57534,
    PinSlash: 57535,
    Placeholder: 57536,
    Play: 57537,
    PlayCircle: 57538,
    PlayCircleFilled: 57539,
    PlayFilled: 57540,
    Plugin: 57541,
    Press: 57542,
    Pro: 57543,
    Prohibit: 57544,
    Projects: 57545,
    ProjectsFilled: 57546,
    ProjectsX: 57547,
    Prompt: 57548,
    Recording: 57549,
    Reorder: 57551,
    Research: 57552,
    Screenshare: 57553,
    Scroll: 57554,
    Search: 57555,
    SearchCircle: 57556,
    Select: 57557,
    Settings: 57558,
    Shapes: 57559,
    ArrowBendUpRight: 57560,
    ShareAndroid: 57561,
    Share: 57562,
    ShieldSearch: 57563,
    Shuffle: 57564,
    Sidebar: 57565,
    SidebarClose: 57566,
    SidebarOpen: 57567,
    Signpost: 57568,
    SlashShortcutCommand: 57569,
    Slides: 57570,
    Sort: 57571,
    Speaker: 57572,
    Spinner: 57573,
    Spreadsheet: 57574,
    Star: 57575,
    StarFilled: 57576,
    StarSlash: 57577,
    Stop: 57578,
    StopCircle: 57579,
    StopFilled: 57580,
    Styles: 57581,
    Sun: 57582,
    SunFilled: 57583,
    SunHorizon: 57584,
    Tasks: 57585,
    Team: 57586,
    Temperature: 57587,
    TemperatureSimple: 57588,
    TextAa: 57589,
    TextBold: 57590,
    TextItalics: 57591,
    TextUnderline: 57592,
    ThumbsDown: 57593,
    ThumbsDownFilled: 57594,
    ThumbsUp: 57595,
    ThumbsUpFilled: 57596,
    Timer: 57597,
    Toggles: 57598,
    Token: 57599,
    Tool: 57600,
    Trash: 57601,
    Trust: 57602,
    Upload: 57603,
    User: 57604,
    UserCircle: 57605,
    Users: 57606,
    Verified: 57607,
    Voice: 57608,
    Warning: 57609,
    WarningCircle: 57610,
    WarningShield: 57611,
    Workspace: 57612,
    Wrench: 57613,
    WrenchFilled: 57614,
    X: 57615,
    XCircle: 57616,
    GitMergeQueue: 57617,
    Orbit: 57618,
    SidebarRight: 57619,
    Bluetooth: 57621,
    BluetoothSlash: 57622,
    Bookmark: 57623,
    ComputerClassic: 57624,
    Linux: 57625,
    Windows: 57626,
    AgentSimple: 57627,
    AgentsSimple: 57628,
    ArrowClockwise: 57629,
    ArrowCounterClockwise: 57630,
    MinimizeBottomLeft: 57631,
    MinimizeBottomRight: 57632,
    MinimizeTopLeft: 57633,
    MinimizeTopRight: 57634,
    EyeFrame: 57635,
    Frame: 57636,
    Hammer: 57637,
    HealthConnect: 57638,
    Heart: 57639,
    Scale: 57640,
    ArrowDownLeft: 57641,
    ArrowDownRight: 57642,
    ArrowUpLeft: 57643,
    Bank: 57644,
    Goal: 57645,
    ProgressQuarter: 57646,
    UsageGaugeHigh: 57647,
    UsageGaugeMiddle: 57648,
    EditFilled: 57649,
    Quote: 57650,
    MemorySlash: 57651,
    AddLarge: 57652,
    Ticket: 57653,
    WindowNew: 57654,
    BookmarkFilled: 57655,
    AlignStretch: 57656,
    ArrowLine: 57657,
    Crop: 57658,
    Diagram: 57659,
    Dropdown: 57660,
    Eraser: 57661,
    EyeDropper: 57662,
    FrameHash: 57663,
    Heading1: 57664,
    Heading2: 57665,
    Heading3: 57666,
    JustifyCenter: 57667,
    LineHeight: 57668,
    LineSegment: 57669,
    Outdent: 57670,
    Sigma: 57671,
    Table: 57672,
    TextAlignCenter: 57673,
    TextAlignJustify: 57674,
    TextAlignLeft: 57675,
    TextAlignRight: 57676,
    TextHighlight: 57677,
    TextT: 57678,
    ZoomIn: 57679,
    ZoomOut: 57680,
    AlignCenter: 57681,
    AlignEnd: 57682,
    AlignStart: 57683,
    CornerBottomLeft: 57684,
    CornerBottomRight: 57685,
    CornerTopLeft: 57686,
    CornerTopRight: 57687,
    JustifyEnd: 57688,
    JustifySpaceBetween: 57689,
    JustifyStart: 57690,
    LetterSpacing: 57691,
    TableCellSplit: 57692,
    TableCellsMerge: 57693,
    TableColumnDelete: 57694,
    TableColumnInsertLeft: 57695,
    TableColumnInsertRight: 57696,
    TableRowDelete: 57697,
    TableRowInsertAbove: 57698,
    TableRowInsertBelow: 57699,
    Smiley: 57719,
    SmileyAdd: 57720,
    SideBottom: 57721,
    SideLeft: 57722,
    SideRight: 57723,
    SideTop: 57724,
    Comment: 57729,
    CommentFilled: 57730,
    FolderLink: 57732,
    ArrowBendUpLeft: 57733,
    Circle: 57734,
    Github: 57735,
    Images: 57736,
    SpeakerSlash: 57737,
    CirclesAdd: 57738
  },
  secondary: {
    AlignCenter: 57700,
    AlignEnd: 57701,
    AlignStart: 57702,
    CornerBottomLeft: 57703,
    CornerBottomRight: 57704,
    CornerTopLeft: 57705,
    CornerTopRight: 57706,
    JustifyEnd: 57707,
    JustifySpaceBetween: 57708,
    JustifyStart: 57709,
    LetterSpacing: 57710,
    TableCellSplit: 57711,
    TableCellsMerge: 57712,
    TableColumnDelete: 57713,
    TableColumnInsertLeft: 57714,
    TableColumnInsertRight: 57715,
    TableRowDelete: 57716,
    TableRowInsertAbove: 57717,
    TableRowInsertBelow: 57718,
    SideBottom: 57725,
    SideLeft: 57726,
    SideRight: 57727,
    SideTop: 57728,
    JustifyCenter: 57731
  },
  next: 57739,
  wght: {
    16: {
      lo: 0.8,
      hi: 1.25
    },
    20: {
      lo: 1.125,
      hi: 1.8
    }
  },
  anim: [
    "Artifacts",
    "Chart",
    "Chats",
    "Clock",
    "Code",
    "Download",
    "Lightbulb",
    "Palette",
    "Projects",
    "Signpost",
    "Tasks",
    "Tool"
  ],
  animLoop: ["Code"],
  animDur: {
    Palette: 800
  },
  animDurOut: {
    Palette: 0
  },
  animEase: {
    Palette: "ease-out"
  }
}, Ih = "--cds-rem-scale", $h = (e2) => `calc(${e2 / 16}rem * var(${Ih}, 1))`, Fh = {
  xs: {
    px: 12,
    master: "small",
    stroke: {
      regular: 0.8
    }
  },
  sm: {
    px: 16,
    master: "small",
    stroke: {
      regular: 1,
      strong: 1.25
    }
  },
  md: {
    px: 20,
    master: "base",
    stroke: {
      regular: 1.2,
      strong: 1.5
    }
  },
  lg: {
    px: 24,
    master: "base",
    stroke: {
      regular: 1.4
    }
  },
  xl: {
    px: 28,
    master: "base",
    stroke: {
      regular: 1.6
    }
  },
  xxl: {
    px: 32,
    master: "base",
    stroke: {
      regular: 1.8
    }
  }
}, Vh = ["xs", "sm", "md", "lg", "xl", "xxl"];
function zh(e2, t2) {
  if (e2 === "auto") return t2;
  if (e2 === "auto-sm" || e2 === "auto-lg") {
    const n2 = Vh.indexOf(t2) + (e2 === "auto-lg" ? 1 : -1);
    return Vh[n2] ?? t2;
  }
  return e2;
}
var Bh = "md";
function Uh() {
  return yr() === "comfortable" ? "md" : "sm";
}
function Hh(e2 = Bh) {
  return zh(e2, Uh());
}
var Wh = Lh.icons, Kh = Lh.secondary ?? {}, Xh = new Set(Lh.anim ?? []), Gh = new Set(Lh.animLoop ?? []), qh = Lh.animDur ?? {}, Zh = Lh.animDurOut ?? {}, Yh = Lh.animEase ?? {}, Qh = Lh.wght, [Jh, ep] = [400, 700];
function tp(e2, t2, n2) {
  const r2 = e2 * t2 / n2, {
    lo: o2,
    hi: i2
  } = Qh[`${t2}`], a2 = Jh + (ep - Jh) * ((r2 - o2) / (i2 - o2));
  return Math.round(10 * Math.max(Jh, Math.min(ep, a2))) / 10;
}
var np = {
  flexShrink: 0
};
function rp(e2, t2) {
  const n2 = e2 <= 18 ? 16 : 20;
  return {
    fontSize: $h(e2),
    fontWeight: tp(t2, n2, e2)
  };
}
function op(e2) {
  const {
    px: t2,
    stroke: n2
  } = Fh[e2];
  return Object.freeze({
    regular: Object.freeze(rp(t2, n2.regular)),
    ..."strong" in n2 && {
      strong: Object.freeze(rp(t2, n2.strong))
    }
  });
}
var ip = Object.freeze({
  xs: op("xs"),
  sm: op("sm"),
  md: op("md"),
  lg: op("lg"),
  xl: op("xl"),
  xxl: op("xxl")
});
function ap(e2) {
  const t2 = Uh();
  if (e2.customIcon) {
    const {
      customIcon: n3,
      size: r3 = Bh,
      alt: o3,
      className: i3,
      style: a3,
      name: s3,
      icon: c3,
      animated: l3,
      ...u3
    } = e2, d3 = zh(r3, t2), f3 = Fh[d3].px, h3 = $h(f3);
    return (0, Me.jsx)("svg", {
      "data-cds": "Icon",
      width: "1em",
      height: "1em",
      viewBox: `0 0 ${n3.viewBox} ${n3.viewBox}`,
      fill: "currentColor",
      fillRule: "evenodd",
      stroke: "none",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      xmlns: "http://www.w3.org/2000/svg",
      style: {
        ...np,
        fontSize: h3,
        ...a3
      },
      className: i3,
      ...u3,
      role: u3.role ?? (o3 ? "img" : void 0),
      "aria-hidden": u3["aria-hidden"] ?? (!o3 || void 0),
      "aria-label": u3["aria-label"] ?? (o3 || void 0),
      children: n3.paths.map((e3, t3) => typeof e3 == "string" ? (0, Me.jsx)("path", {
        d: e3
      }, t3) : (0, Me.jsx)("path", {
        d: e3.d,
        fill: "none",
        stroke: "currentColor",
        strokeWidth: e3.strokeWidth,
        vectorEffect: "non-scaling-stroke"
      }, t3))
    });
  }
  const {
    bold: n2 = !1,
    animated: r2 = !1,
    alt: o2,
    className: i2,
    style: a2,
    name: s2,
    icon: c2,
    size: l2,
    customSize: u2,
    customIcon: d2,
    ...f2
  } = e2, h2 = e2.name ?? e2.icon.name;
  let p2, m2;
  u2 !== void 0 ? (p2 = u2, m2 = (function(e3) {
    let t3 = Vh[0], n3 = 1 / 0;
    for (const r3 of Vh) {
      const o3 = Math.abs(Fh[r3].px - e3);
      o3 <= n3 && (n3 = o3, t3 = r3);
    }
    return t3;
  })(p2)) : (m2 = zh(l2 ?? Bh, t2), p2 = Fh[m2].px);
  const g2 = Fh[m2].stroke, y2 = Wh[h2], v2 = y2 === void 0 ? void 0 : Kh[h2], b2 = ip[m2], _2 = u2 === void 0 ? n2 && b2.strong !== void 0 ? b2.strong : b2.regular : rp(p2, n2 && "strong" in g2 ? g2.strong : g2.regular), w2 = r2 && Xh.has(h2), x2 = w2 ? qh[h2] : void 0, E2 = w2 ? Zh[h2] : void 0, C2 = w2 ? Yh[h2] : void 0, S2 = w2 ? {
    ..._2,
    "--cds-opsz": p2,
    "--cds-wght": _2.fontWeight,
    ...x2 !== void 0 && {
      "--cds-anim-dur": `${x2}ms`
    },
    ...E2 !== void 0 && {
      "--cds-anim-dur-out": `${E2}ms`
    },
    ...C2 !== void 0 && {
      "--cds-anim-ease": C2
    }
  } : _2;
  return (0, Me.jsxs)("span", {
    "data-cds": "Icon",
    "data-cds-anim": w2 ? "" : void 0,
    "data-cds-anim-loop": w2 && Gh.has(h2) ? "" : void 0,
    style: a2 ? {
      ...S2,
      ...a2
    } : S2,
    className: i2,
    ...f2,
    role: f2.role ?? (o2 ? "img" : void 0),
    "aria-hidden": f2["aria-hidden"] ?? (!o2 || void 0),
    "aria-label": f2["aria-label"] ?? (o2 || void 0),
    children: [v2 !== void 0 && (0, Me.jsx)("span", {
      "data-cds-icon-layer": "secondary",
      "aria-hidden": "true",
      children: String.fromCodePoint(v2)
    }), y2 !== void 0 ? String.fromCodePoint(y2) : null]
  });
}
function sp(e2) {
  return typeof e2 == "string";
}
var cp = ["top", "right", "bottom", "left"], lp = Math.min, up = Math.max, dp = Math.round, fp = Math.floor, hp = (e2) => ({
  x: e2,
  y: e2
}), pp = {
  left: "right",
  right: "left",
  bottom: "top",
  top: "bottom"
};
function mp(e2, t2, n2) {
  return up(e2, lp(t2, n2));
}
function gp(e2, t2) {
  return typeof e2 == "function" ? e2(t2) : e2;
}
function yp(e2) {
  return e2.split("-")[0];
}
function vp(e2) {
  return e2.split("-")[1];
}
function bp(e2) {
  return e2 === "x" ? "y" : "x";
}
function _p(e2) {
  return e2 === "y" ? "height" : "width";
}
function wp(e2) {
  const t2 = e2[0];
  return t2 === "t" || t2 === "b" ? "y" : "x";
}
function xp(e2) {
  return bp(wp(e2));
}
function Ep(e2) {
  return e2.includes("start") ? e2.replace("start", "end") : e2.replace("end", "start");
}
var Cp = ["left", "right"], Sp = ["right", "left"], Rp = ["top", "bottom"], kp = ["bottom", "top"];
function Ap(e2, t2, n2, r2) {
  const o2 = vp(e2);
  let i2 = (function(e3, t3, n3) {
    switch (e3) {
      case "top":
      case "bottom":
        return n3 ? t3 ? Sp : Cp : t3 ? Cp : Sp;
      case "left":
      case "right":
        return t3 ? Rp : kp;
      default:
        return [];
    }
  })(yp(e2), n2 === "start", r2);
  return o2 && (i2 = i2.map((e3) => e3 + "-" + o2), t2 && (i2 = i2.concat(i2.map(Ep)))), i2;
}
function Pp(e2) {
  const t2 = yp(e2);
  return pp[t2] + e2.slice(t2.length);
}
function Op(e2) {
  return typeof e2 != "number" ? (function(e3) {
    var t2, n2, r2, o2;
    return {
      top: (t2 = e3.top) != null ? t2 : 0,
      right: (n2 = e3.right) != null ? n2 : 0,
      bottom: (r2 = e3.bottom) != null ? r2 : 0,
      left: (o2 = e3.left) != null ? o2 : 0
    };
  })(e2) : {
    top: e2,
    right: e2,
    bottom: e2,
    left: e2
  };
}
function Tp(e2) {
  const {
    x: t2,
    y: n2,
    width: r2,
    height: o2
  } = e2;
  return {
    width: r2,
    height: o2,
    top: n2,
    left: t2,
    right: t2 + r2,
    bottom: n2 + o2,
    x: t2,
    y: n2
  };
}
function jp(e2, t2, n2) {
  let {
    reference: r2,
    floating: o2
  } = e2;
  const i2 = wp(t2), a2 = xp(t2), s2 = _p(a2), c2 = yp(t2), l2 = i2 === "y", u2 = r2.x + r2.width / 2 - o2.width / 2, d2 = r2.y + r2.height / 2 - o2.height / 2, f2 = r2[s2] / 2 - o2[s2] / 2;
  let h2;
  switch (c2) {
    case "top":
      h2 = {
        x: u2,
        y: r2.y - o2.height
      };
      break;
    case "bottom":
      h2 = {
        x: u2,
        y: r2.y + r2.height
      };
      break;
    case "right":
      h2 = {
        x: r2.x + r2.width,
        y: d2
      };
      break;
    case "left":
      h2 = {
        x: r2.x - o2.width,
        y: d2
      };
      break;
    default:
      h2 = {
        x: r2.x,
        y: r2.y
      };
  }
  const p2 = vp(t2);
  return p2 && (h2[a2] += f2 * (p2 === "end" ? 1 : -1) * (n2 && l2 ? -1 : 1)), h2;
}
async function Mp(e2, t2) {
  var n2;
  t2 === void 0 && (t2 = {});
  const {
    x: r2,
    y: o2,
    platform: i2,
    rects: a2,
    elements: s2,
    strategy: c2
  } = e2, {
    boundary: l2 = "clippingAncestors",
    rootBoundary: u2 = "viewport",
    elementContext: d2 = "floating",
    altBoundary: f2 = !1,
    padding: h2 = 0
  } = gp(t2, e2), p2 = Op(h2), m2 = s2[f2 ? d2 === "floating" ? "reference" : "floating" : d2], g2 = Tp(
    await i2.getClippingRect({
      element: (n2 = await (i2.isElement == null ? void 0 : i2.isElement(m2))) == null || n2 ? m2 : m2.contextElement || await (i2.getDocumentElement == null ? void 0 : i2.getDocumentElement(s2.floating)),
      boundary: l2,
      rootBoundary: u2,
      strategy: c2
    })
  ), y2 = d2 === "floating" ? {
    x: r2,
    y: o2,
    width: a2.floating.width,
    height: a2.floating.height
  } : a2.reference, v2 = await (i2.getOffsetParent == null ? void 0 : i2.getOffsetParent(s2.floating)), b2 = await (i2.isElement == null ? void 0 : i2.isElement(v2)) && await (i2.getScale == null ? void 0 : i2.getScale(v2)) || {
    x: 1,
    y: 1
  }, _2 = Tp(i2.convertOffsetParentRelativeRectToViewportRelativeRect ? await i2.convertOffsetParentRelativeRectToViewportRelativeRect({
    elements: s2,
    rect: y2,
    offsetParent: v2,
    strategy: c2
  }) : y2);
  return {
    top: (g2.top - _2.top + p2.top) / b2.y,
    bottom: (_2.bottom - g2.bottom + p2.bottom) / b2.y,
    left: (g2.left - _2.left + p2.left) / b2.x,
    right: (_2.right - g2.right + p2.right) / b2.x
  };
}
function Dp(e2, t2) {
  return {
    top: e2.top - t2.height,
    right: e2.right - t2.width,
    bottom: e2.bottom - t2.height,
    left: e2.left - t2.width
  };
}
function Np(e2) {
  return cp.some((t2) => e2[t2] >= 0);
}
var Lp = /* @__PURE__ */ new Set(["left", "top"]);
function Ip(e2) {
  const t2 = Oh(e2);
  let n2 = parseFloat(t2.width) || 0, r2 = parseFloat(t2.height) || 0;
  const o2 = vh(e2), i2 = o2 ? e2.offsetWidth : n2, a2 = o2 ? e2.offsetHeight : r2, s2 = dp(n2) !== i2 || dp(r2) !== a2;
  return s2 && (n2 = i2, r2 = a2), {
    width: n2,
    height: r2,
    $: s2
  };
}
function $p(e2) {
  return yh(e2) ? e2 : e2.contextElement;
}
function Fp(e2) {
  const t2 = $p(e2);
  if (!vh(t2)) return hp(1);
  const n2 = t2.getBoundingClientRect(), {
    width: r2,
    height: o2,
    $: i2
  } = Ip(t2);
  let a2 = (i2 ? dp(n2.width) : n2.width) / r2, s2 = (i2 ? dp(n2.height) : n2.height) / o2;
  return a2 && Number.isFinite(a2) || (a2 = 1), s2 && Number.isFinite(s2) || (s2 = 1), {
    x: a2,
    y: s2
  };
}
var Vp = hp(0);
function zp(e2) {
  const t2 = ph(e2);
  return Ah() && t2.visualViewport ? {
    x: t2.visualViewport.offsetLeft,
    y: t2.visualViewport.offsetTop
  } : Vp;
}
function Bp(e2, t2, n2, r2) {
  t2 === void 0 && (t2 = !1), n2 === void 0 && (n2 = !1);
  const o2 = e2.getBoundingClientRect(), i2 = $p(e2);
  let a2 = hp(1);
  t2 && (r2 ? yh(r2) && (a2 = Fp(r2)) : a2 = Fp(e2));
  const s2 = (function(e3, t3, n3) {
    return t3 === void 0 && (t3 = !1), !!n3 && t3 && n3 === ph(e3);
  })(i2, n2, r2) ? zp(i2) : hp(0);
  let c2 = (o2.left + s2.x) / a2.x, l2 = (o2.top + s2.y) / a2.y, u2 = o2.width / a2.x, d2 = o2.height / a2.y;
  if (i2 && r2) {
    const e3 = ph(i2), t3 = yh(r2) ? ph(r2) : r2;
    let n3 = e3, o3 = Nh(n3);
    for (; o3 && t3 !== n3; ) {
      const e4 = Fp(o3), t4 = o3.getBoundingClientRect(), r3 = Oh(o3), i3 = t4.left + (o3.clientLeft + parseFloat(r3.paddingLeft)) * e4.x, a3 = t4.top + (o3.clientTop + parseFloat(r3.paddingTop)) * e4.y;
      c2 *= e4.x, l2 *= e4.y, u2 *= e4.x, d2 *= e4.y, c2 += i3, l2 += a3, n3 = ph(o3), o3 = Nh(n3);
    }
  }
  return Tp({
    width: u2,
    height: d2,
    x: c2,
    y: l2
  });
}
function Up(e2, t2) {
  const n2 = Th(e2).scrollLeft;
  return t2 ? t2.left + n2 : Bp(mh(e2)).left + n2;
}
function Hp(e2, t2) {
  const n2 = e2.getBoundingClientRect();
  return {
    x: n2.left + t2.scrollLeft - Up(e2, n2),
    y: n2.top + t2.scrollTop
  };
}
function Wp(e2, t2, n2) {
  let r2;
  if (t2 === "viewport" || t2 === "layoutViewport") r2 = (function(e3, t3, n3) {
    n3 === void 0 && (n3 = "viewport");
    const r3 = n3 === "layoutViewport", o2 = ph(e3), i2 = mh(e3), a2 = o2.visualViewport;
    let s2 = i2.clientWidth, c2 = i2.clientHeight, l2 = 0, u2 = 0;
    if (a2) {
      const e4 = !Ah() || t3 === "fixed";
      r3 ? e4 || (l2 = -a2.offsetLeft, u2 = -a2.offsetTop) : (s2 = a2.width, c2 = a2.height, e4 && (l2 = a2.offsetLeft, u2 = a2.offsetTop));
    }
    if (Up(i2) <= 0) {
      const e4 = i2.ownerDocument, t4 = e4.body, n4 = getComputedStyle(t4), r4 = e4.compatMode === "CSS1Compat" && parseFloat(n4.marginLeft) + parseFloat(n4.marginRight) || 0, o3 = Math.abs(i2.clientWidth - t4.clientWidth - r4), a3 = getComputedStyle(i2).scrollbarGutter === "stable both-edges" ? o3 / 2 : o3;
      a3 <= 25 && (s2 -= a3);
    }
    return {
      width: s2,
      height: c2,
      x: l2,
      y: u2
    };
  })(e2, n2, t2);
  else if (t2 === "document") r2 = (function(e3) {
    const t3 = Th(e3), n3 = e3.ownerDocument.body, r3 = up(e3.scrollWidth, e3.clientWidth, n3.scrollWidth, n3.clientWidth), o2 = up(e3.scrollHeight, e3.clientHeight, n3.scrollHeight, n3.clientHeight);
    let i2 = -t3.scrollLeft + Up(e3);
    const a2 = -t3.scrollTop;
    return Oh(n3).direction === "rtl" && (i2 += up(e3.clientWidth, n3.clientWidth) - r3), {
      width: r3,
      height: o2,
      x: i2,
      y: a2
    };
  })(mh(e2));
  else if (yh(t2)) r2 = (function(e3, t3) {
    const n3 = Bp(e3, !0, t3 === "fixed"), r3 = n3.top + e3.clientTop, o2 = n3.left + e3.clientLeft, i2 = Fp(e3);
    return {
      width: e3.clientWidth * i2.x,
      height: e3.clientHeight * i2.y,
      x: o2 * i2.x,
      y: r3 * i2.y
    };
  })(t2, n2);
  else {
    const n3 = zp(e2);
    r2 = {
      x: t2.x - n3.x,
      y: t2.y - n3.y,
      width: t2.width,
      height: t2.height
    };
  }
  return Tp(r2);
}
function Kp(e2, t2) {
  const n2 = t2.get(e2);
  if (n2) return n2;
  let r2 = Dh(e2, [], !1).filter((e3) => yh(e3) && hh(e3) !== "body"), o2 = null;
  const i2 = Oh(e2).position === "fixed";
  let a2 = i2 ? jh(e2) : e2;
  for (; yh(a2) && !Ph(a2); ) {
    const e3 = Oh(a2), t3 = kh(a2), n3 = o2 ? o2.position : i2 ? "fixed" : "";
    t3 || n3 !== "fixed" && (n3 !== "absolute" || e3.position !== "static") ? o2 = e3 : r2 = r2.filter((e4) => e4 !== a2), a2 = jh(a2);
  }
  return t2.set(e2, r2), r2;
}
function Xp(e2, t2, n2) {
  const r2 = vh(t2), o2 = mh(t2), i2 = n2 === "fixed", a2 = Bp(e2, !0, i2, t2);
  let s2 = {
    scrollLeft: 0,
    scrollTop: 0
  };
  const c2 = hp(0);
  if ((r2 || !i2) && ((hh(t2) !== "body" || _h(o2)) && (s2 = Th(t2)), r2)) {
    const e3 = Bp(t2, !0, i2, t2);
    c2.x = e3.x + t2.clientLeft, c2.y = e3.y + t2.clientTop;
  }
  !r2 && o2 && (c2.x = Up(o2));
  const l2 = !o2 || r2 || i2 ? hp(0) : Hp(o2, s2);
  return {
    x: a2.left + s2.scrollLeft - c2.x - l2.x,
    y: a2.top + s2.scrollTop - c2.y - l2.y,
    width: a2.width,
    height: a2.height
  };
}
function Gp(e2) {
  return Oh(e2).position === "static";
}
function qp(e2, t2) {
  if (!vh(e2) || Oh(e2).position === "fixed") return null;
  if (t2) return t2(e2);
  let n2 = e2.offsetParent;
  return mh(e2) === n2 && (n2 = n2.ownerDocument.body), n2;
}
function Zp(e2, t2) {
  const n2 = ph(e2);
  if (xh(e2)) return n2;
  if (!vh(e2)) {
    let t3 = jh(e2);
    for (; t3 && !Ph(t3); ) {
      if (yh(t3) && !Gp(t3)) return t3;
      t3 = jh(t3);
    }
    return n2;
  }
  let r2 = qp(e2, t2);
  for (; r2 && wh(r2) && Gp(r2); ) r2 = qp(r2, t2);
  return r2 && Ph(r2) && Gp(r2) && !kh(r2) ? n2 : r2 || (function(e3) {
    let t3 = jh(e3);
    for (; vh(t3) && !Ph(t3); ) {
      if (kh(t3)) return t3;
      if (xh(t3)) return null;
      t3 = jh(t3);
    }
    return null;
  })(e2) || n2;
}
var Yp = {
  convertOffsetParentRelativeRectToViewportRelativeRect: function(e2) {
    let {
      elements: t2,
      rect: n2,
      offsetParent: r2,
      strategy: o2
    } = e2;
    const i2 = o2 === "fixed", a2 = mh(r2), s2 = !!t2 && xh(t2.floating);
    if (r2 === a2 || s2 && i2) return n2;
    let c2 = {
      scrollLeft: 0,
      scrollTop: 0
    }, l2 = hp(1);
    const u2 = hp(0), d2 = vh(r2);
    if ((d2 || !i2) && ((hh(r2) !== "body" || _h(a2)) && (c2 = Th(r2)), d2)) {
      const e3 = Bp(r2);
      l2 = Fp(r2), u2.x = e3.x + r2.clientLeft, u2.y = e3.y + r2.clientTop;
    }
    const f2 = !a2 || d2 || i2 ? hp(0) : Hp(a2, c2);
    return {
      width: n2.width * l2.x,
      height: n2.height * l2.y,
      x: n2.x * l2.x - c2.scrollLeft * l2.x + u2.x + f2.x,
      y: n2.y * l2.y - c2.scrollTop * l2.y + u2.y + f2.y
    };
  },
  getDocumentElement: mh,
  getClippingRect: function(e2) {
    let {
      element: t2,
      boundary: n2,
      rootBoundary: r2,
      strategy: o2
    } = e2;
    const i2 = [...n2 === "clippingAncestors" ? xh(t2) ? [] : Kp(t2, this._c) : [].concat(n2), r2], a2 = Wp(t2, i2[0], o2);
    let s2 = a2.top, c2 = a2.right, l2 = a2.bottom, u2 = a2.left;
    for (let d2 = 1; d2 < i2.length; d2++) {
      const e3 = Wp(t2, i2[d2], o2);
      s2 = up(e3.top, s2), c2 = lp(e3.right, c2), l2 = lp(e3.bottom, l2), u2 = up(e3.left, u2);
    }
    return {
      width: c2 - u2,
      height: l2 - s2,
      x: u2,
      y: s2
    };
  },
  getOffsetParent: Zp,
  getElementRects: async function(e2) {
    const t2 = this.getOffsetParent || Zp, n2 = this.getDimensions, r2 = await n2(e2.floating);
    return {
      reference: Xp(e2.reference, await t2(e2.floating), e2.strategy),
      floating: {
        x: 0,
        y: 0,
        width: r2.width,
        height: r2.height
      }
    };
  },
  getClientRects: function(e2) {
    return e2.getClientRects ? Array.from(e2.getClientRects()) : [];
  },
  getDimensions: function(e2) {
    const {
      width: t2,
      height: n2
    } = Ip(e2);
    return {
      width: t2,
      height: n2
    };
  },
  getScale: Fp,
  isElement: yh,
  isRTL: function(e2) {
    return Oh(e2).direction === "rtl";
  }
};
function Qp(e2, t2) {
  return e2.x === t2.x && e2.y === t2.y && e2.width === t2.width && e2.height === t2.height;
}
function Jp(e2, t2, n2, r2) {
  r2 === void 0 && (r2 = {});
  const {
    ancestorScroll: o2 = !0,
    ancestorResize: i2 = !0,
    elementResize: a2 = typeof ResizeObserver == "function",
    layoutShift: s2 = typeof IntersectionObserver == "function",
    animationFrame: c2 = !1
  } = r2, l2 = $p(e2), u2 = o2 || i2 ? [...l2 ? Dh(l2) : [], ...t2 ? Dh(t2) : []] : [];
  u2.forEach((e3) => {
    o2 && e3.addEventListener("scroll", n2), i2 && e3.addEventListener("resize", n2);
  });
  const d2 = l2 && s2 ? (function(e3, t3, n3) {
    let r3, o3 = null;
    const i3 = mh(e3);
    function a3() {
      var e4;
      clearTimeout(r3), (e4 = o3) == null || e4.disconnect(), o3 = null;
    }
    function s3(n4, c4) {
      n4 === void 0 && (n4 = !1), c4 === void 0 && (c4 = 1), a3();
      const l4 = e3.getBoundingClientRect(), {
        left: u3,
        top: d3,
        width: f3,
        height: h3
      } = l4;
      if (n4 || t3(), !f3 || !h3) return;
      const p3 = {
        rootMargin: -fp(d3) + "px " + -fp(i3.clientWidth - (u3 + f3)) + "px " + -fp(i3.clientHeight - (d3 + h3)) + "px " + -fp(u3) + "px",
        threshold: up(0, lp(1, c4)) || 1
      };
      let m3 = !0;
      function g2(t4) {
        const n5 = t4[0].intersectionRatio;
        if (!Qp(l4, e3.getBoundingClientRect())) return s3();
        if (n5 !== c4) {
          if (!m3) return s3();
          n5 ? s3(!1, n5) : r3 = setTimeout(() => {
            s3(!1, 1e-7);
          }, 1e3);
        }
        m3 = !1;
      }
      try {
        o3 = new IntersectionObserver(g2, {
          ...p3,
          root: i3.ownerDocument
        });
      } catch {
        o3 = new IntersectionObserver(g2, p3);
      }
      o3.observe(e3);
    }
    const c3 = ph(e3), l3 = () => s3(n3);
    return c3.addEventListener("resize", l3), s3(!0), () => {
      c3.removeEventListener("resize", l3), a3();
    };
  })(l2, n2, i2) : null;
  let f2, h2 = -1, p2 = null;
  a2 && (p2 = new ResizeObserver((e3) => {
    let [r3] = e3;
    r3 && r3.target === l2 && p2 && t2 && (p2.unobserve(t2), cancelAnimationFrame(h2), h2 = requestAnimationFrame(() => {
      var e4;
      (e4 = p2) == null || e4.observe(t2);
    })), n2();
  }), l2 && !c2 && p2.observe(l2), t2 && p2.observe(t2));
  let m2 = c2 ? Bp(e2) : null;
  return c2 && (function t3() {
    const r3 = Bp(e2);
    m2 && !Qp(m2, r3) && n2(), m2 = r3, f2 = requestAnimationFrame(t3);
  })(), n2(), () => {
    var e3;
    u2.forEach((e4) => {
      o2 && e4.removeEventListener("scroll", n2), i2 && e4.removeEventListener("resize", n2);
    }), d2?.(), (e3 = p2) == null || e3.disconnect(), p2 = null, c2 && cancelAnimationFrame(f2);
  };
}
var em = function(e2) {
  return e2 === void 0 && (e2 = 0), {
    name: "offset",
    options: e2,
    async fn(t2) {
      var n2, r2;
      const {
        x: o2,
        y: i2,
        placement: a2,
        middlewareData: s2
      } = t2, c2 = await (async function(e3, t3) {
        const {
          placement: n3,
          platform: r3,
          elements: o3
        } = e3, i3 = await (r3.isRTL == null ? void 0 : r3.isRTL(o3.floating)), a3 = yp(n3), s3 = vp(n3), c3 = wp(n3) === "y", l2 = Lp.has(a3) ? -1 : 1, u2 = i3 && c3 ? -1 : 1, d2 = gp(
          t3,
          e3
        );
        let {
          mainAxis: f2,
          crossAxis: h2,
          alignmentAxis: p2
        } = typeof d2 == "number" ? {
          mainAxis: d2,
          crossAxis: 0,
          alignmentAxis: null
        } : {
          mainAxis: d2.mainAxis || 0,
          crossAxis: d2.crossAxis || 0,
          alignmentAxis: d2.alignmentAxis
        };
        return s3 && typeof p2 == "number" && (h2 = s3 === "end" ? -1 * p2 : p2), c3 ? {
          x: h2 * u2,
          y: f2 * l2
        } : {
          x: f2 * l2,
          y: h2 * u2
        };
      })(t2, e2);
      return a2 === ((n2 = s2.offset) == null ? void 0 : n2.placement) && (r2 = s2.arrow) != null && r2.alignmentOffset ? {} : {
        x: o2 + c2.x,
        y: i2 + c2.y,
        data: {
          ...c2,
          placement: a2
        }
      };
    }
  };
}, tm = function(e2) {
  return e2 === void 0 && (e2 = {}), {
    name: "shift",
    options: e2,
    async fn(t2) {
      const {
        x: n2,
        y: r2,
        placement: o2,
        platform: i2
      } = t2, {
        mainAxis: a2 = !0,
        crossAxis: s2 = !1,
        limiter: c2 = {
          fn: (e3) => {
            let {
              x: t3,
              y: n3
            } = e3;
            return {
              x: t3,
              y: n3
            };
          }
        },
        ...l2
      } = gp(e2, t2), u2 = {
        x: n2,
        y: r2
      }, d2 = await i2.detectOverflow(t2, l2), f2 = wp(o2), h2 = bp(f2);
      let p2 = u2[h2], m2 = u2[f2];
      const g2 = (e3, t3) => mp(t3 + d2[e3 === "y" ? "top" : "left"], t3, t3 - d2[e3 === "y" ? "bottom" : "right"]);
      a2 && (p2 = g2(h2, p2)), s2 && (m2 = g2(f2, m2));
      const y2 = c2.fn({
        ...t2,
        [h2]: p2,
        [f2]: m2
      });
      return {
        ...y2,
        data: {
          x: y2.x - n2,
          y: y2.y - r2,
          enabled: {
            [h2]: a2,
            [f2]: s2
          }
        }
      };
    }
  };
}, nm = function(e2) {
  return e2 === void 0 && (e2 = {}), {
    name: "flip",
    options: e2,
    async fn(t2) {
      var n2, r2;
      const {
        placement: o2,
        middlewareData: i2,
        rects: a2,
        initialPlacement: s2,
        platform: c2,
        elements: l2
      } = t2, {
        mainAxis: u2 = !0,
        crossAxis: d2 = !0,
        fallbackPlacements: f2,
        fallbackStrategy: h2 = "bestFit",
        fallbackAxisSideDirection: p2 = "none",
        flipAlignment: m2 = !0,
        ...g2
      } = gp(e2, t2);
      if ((n2 = i2.arrow) != null && n2.alignmentOffset) return {};
      const y2 = yp(o2), v2 = wp(s2), b2 = yp(s2) === s2, _2 = await (c2.isRTL == null ? void 0 : c2.isRTL(l2.floating)), w2 = f2 || (b2 || !m2 ? [Pp(s2)] : (function(e3) {
        const t3 = Pp(e3);
        return [Ep(e3), t3, Ep(t3)];
      })(s2)), x2 = p2 !== "none";
      !f2 && x2 && w2.push(...Ap(s2, m2, p2, _2));
      const E2 = [s2, ...w2], C2 = await c2.detectOverflow(t2, g2), S2 = [];
      let R2 = ((r2 = i2.flip) == null ? void 0 : r2.overflows) || [];
      if (u2 && S2.push(C2[y2]), d2) {
        const e3 = (function(e4, t3, n3) {
          n3 === void 0 && (n3 = !1);
          const r3 = vp(e4), o3 = xp(e4), i3 = _p(o3);
          let a3 = o3 === "x" ? r3 === (n3 ? "end" : "start") ? "right" : "left" : r3 === "start" ? "bottom" : "top";
          return t3.reference[i3] > t3.floating[i3] && (a3 = Pp(a3)), [a3, Pp(a3)];
        })(o2, a2, _2);
        S2.push(C2[e3[0]], C2[e3[1]]);
      }
      if (R2 = [...R2, {
        placement: o2,
        overflows: S2
      }], !S2.every((e3) => e3 <= 0)) {
        var k2, A2;
        const e3 = (((k2 = i2.flip) == null ? void 0 : k2.index) || 0) + 1, t3 = E2[e3];
        if (t3 && (d2 !== "alignment" || v2 === wp(t3) || R2.every((e4) => wp(e4.placement) !== v2 || e4.overflows[0] > 0))) return {
          data: {
            index: e3,
            overflows: R2
          },
          reset: {
            placement: t3
          }
        };
        let n3 = (A2 = R2.filter((e4) => e4.overflows[0] <= 0).sort((e4, t4) => e4.overflows[1] - t4.overflows[1])[0]) == null ? void 0 : A2.placement;
        if (!n3) switch (h2) {
          case "bestFit": {
            var P2;
            const e4 = (P2 = R2.filter((e5) => {
              if (x2) {
                const t4 = wp(e5.placement);
                return t4 === v2 || t4 === "y";
              }
              return !0;
            }).map((e5) => [e5.placement, e5.overflows.filter((e6) => e6 > 0).reduce((e6, t4) => e6 + t4, 0)]).sort((e5, t4) => e5[1] - t4[1])[0]) == null ? void 0 : P2[0];
            e4 && (n3 = e4);
            break;
          }
          case "initialPlacement":
            n3 = s2;
        }
        if (o2 !== n3) return {
          reset: {
            placement: n3
          }
        };
      }
      return {};
    }
  };
}, rm = function(e2) {
  return e2 === void 0 && (e2 = {}), {
    name: "size",
    options: e2,
    async fn(t2) {
      const {
        placement: n2,
        rects: r2,
        platform: o2,
        elements: i2
      } = t2, {
        apply: a2 = () => {
        },
        ...s2
      } = gp(e2, t2), c2 = await o2.detectOverflow(t2, s2), l2 = yp(n2), u2 = vp(n2), d2 = wp(
        n2
      ) === "y", {
        width: f2,
        height: h2
      } = r2.floating;
      let p2, m2;
      l2 === "top" || l2 === "bottom" ? (p2 = l2, m2 = u2 === (await (o2.isRTL == null ? void 0 : o2.isRTL(i2.floating)) ? "start" : "end") ? "left" : "right") : (m2 = l2, p2 = u2 === "end" ? "top" : "bottom");
      const g2 = h2 - c2.top - c2.bottom, y2 = f2 - c2.left - c2.right, v2 = lp(h2 - c2[p2], g2), b2 = lp(f2 - c2[m2], y2), _2 = t2.middlewareData.shift, w2 = !_2;
      let x2 = v2, E2 = b2;
      _2 != null && _2.enabled.x && (E2 = y2), _2 != null && _2.enabled.y && (x2 = g2), w2 && !u2 && (d2 ? E2 = f2 - 2 * up(c2.left, c2.right) : x2 = h2 - 2 * up(c2.top, c2.bottom)), await a2({
        ...t2,
        availableWidth: E2,
        availableHeight: x2
      });
      const C2 = await o2.getDimensions(i2.floating);
      return f2 !== C2.width || h2 !== C2.height ? {
        reset: {
          rects: !0
        }
      } : {};
    }
  };
}, om = function(e2) {
  return e2 === void 0 && (e2 = {}), {
    name: "hide",
    options: e2,
    async fn(t2) {
      const {
        rects: n2,
        platform: r2
      } = t2, {
        strategy: o2 = "referenceHidden",
        ...i2
      } = gp(e2, t2);
      switch (o2) {
        case "referenceHidden": {
          const e3 = Dp(await r2.detectOverflow(t2, {
            ...i2,
            elementContext: "reference"
          }), n2.reference);
          return {
            data: {
              referenceHiddenOffsets: e3,
              referenceHidden: Np(e3)
            }
          };
        }
        case "escaped": {
          const e3 = Dp(await r2.detectOverflow(t2, {
            ...i2,
            altBoundary: !0
          }), n2.floating);
          return {
            data: {
              escapedOffsets: e3,
              escaped: Np(e3)
            }
          };
        }
        default:
          return {};
      }
    }
  };
}, im = (e2) => ({
  name: "arrow",
  options: e2,
  async fn(t2) {
    const {
      x: n2,
      y: r2,
      placement: o2,
      rects: i2,
      platform: a2,
      elements: s2,
      middlewareData: c2
    } = t2, {
      element: l2,
      padding: u2 = 0
    } = gp(e2, t2) || {};
    if (l2 == null) return {};
    const d2 = Op(u2), f2 = {
      x: n2,
      y: r2
    }, h2 = xp(o2), p2 = _p(h2), m2 = await a2.getDimensions(l2), g2 = h2 === "y", y2 = g2 ? "top" : "left", v2 = g2 ? "bottom" : "right", b2 = g2 ? "clientHeight" : "clientWidth", _2 = i2.reference[p2] + i2.reference[h2] - f2[h2] - i2.floating[p2], w2 = f2[h2] - i2.reference[h2], x2 = await (a2.getOffsetParent == null ? void 0 : a2.getOffsetParent(l2));
    let E2 = x2 ? x2[b2] : 0;
    E2 && await (a2.isElement == null ? void 0 : a2.isElement(x2)) || (E2 = s2.floating[b2] || i2.floating[p2]);
    const C2 = _2 / 2 - w2 / 2, S2 = E2 / 2 - m2[p2] / 2 - 1, R2 = lp(d2[y2], S2), k2 = lp(d2[v2], S2), A2 = E2 - m2[p2] - k2, P2 = E2 / 2 - m2[p2] / 2 + C2, O2 = mp(R2, P2, A2), T2 = !c2.arrow && vp(o2) != null && P2 !== O2 && i2.reference[p2] / 2 - (P2 < R2 ? R2 : k2) - m2[p2] / 2 < 0, j2 = T2 ? P2 < R2 ? P2 - R2 : P2 - A2 : 0;
    return {
      [h2]: f2[h2] + j2,
      data: {
        [h2]: O2,
        centerOffset: P2 - O2 - j2,
        ...T2 && {
          alignmentOffset: j2
        }
      },
      reset: T2
    };
  }
}), am = function(e2) {
  return e2 === void 0 && (e2 = {}), {
    options: e2,
    fn(t2) {
      var n2, r2;
      const {
        x: o2,
        y: i2,
        placement: a2,
        rects: s2,
        middlewareData: c2
      } = t2, {
        offset: l2 = 0,
        mainAxis: u2 = !0,
        crossAxis: d2 = !0
      } = gp(e2, t2), f2 = {
        x: o2,
        y: i2
      }, h2 = wp(a2), p2 = bp(h2);
      let m2 = f2[p2], g2 = f2[h2];
      const y2 = gp(l2, t2), v2 = typeof y2 == "number" ? {
        mainAxis: y2,
        crossAxis: 0
      } : {
        mainAxis: (n2 = y2.mainAxis) != null ? n2 : 0,
        crossAxis: (r2 = y2.crossAxis) != null ? r2 : 0
      };
      if (u2) {
        const e3 = p2 === "y" ? "height" : "width", t3 = s2.reference[p2] - s2.floating[e3] + v2.mainAxis, n3 = s2.reference[p2] + s2.reference[e3] - v2.mainAxis;
        m2 < t3 ? m2 = t3 : m2 > n3 && (m2 = n3);
      }
      if (d2) {
        var b2, _2;
        const e3 = p2 === "y" ? "width" : "height", t3 = Lp.has(yp(a2)), n3 = s2.reference[h2] - s2.floating[e3] + (t3 && ((b2 = c2.offset) == null ? void 0 : b2[h2]) || 0) + (t3 ? 0 : v2.crossAxis), r3 = s2.reference[h2] + s2.reference[e3] + (t3 ? 0 : ((_2 = c2.offset) == null ? void 0 : _2[h2]) || 0) - (t3 ? v2.crossAxis : 0);
        g2 < n3 ? g2 = n3 : g2 > r3 && (g2 = r3);
      }
      return {
        [p2]: m2,
        [h2]: g2
      };
    }
  };
}, sm = (e2, t2, n2) => {
  const r2 = /* @__PURE__ */ new Map(), o2 = n2 ?? {}, i2 = {
    ...Yp,
    ...o2.platform,
    _c: r2
  };
  return (async (e3, t3, n3) => {
    const {
      placement: r3 = "bottom",
      strategy: o3 = "absolute",
      middleware: i3 = [],
      platform: a2
    } = n3, s2 = a2.detectOverflow ? a2 : {
      ...a2,
      detectOverflow: Mp
    }, c2 = await (a2.isRTL == null ? void 0 : a2.isRTL(t3));
    let l2 = await a2.getElementRects({
      reference: e3,
      floating: t3,
      strategy: o3
    }), {
      x: u2,
      y: d2
    } = jp(l2, r3, c2), f2 = r3, h2 = 0;
    const p2 = {};
    for (let m2 = 0; m2 < i3.length; m2++) {
      const n4 = i3[m2];
      if (!n4) continue;
      const {
        name: g2,
        fn: y2
      } = n4, {
        x: v2,
        y: b2,
        data: _2,
        reset: w2
      } = await y2({
        x: u2,
        y: d2,
        initialPlacement: r3,
        placement: f2,
        strategy: o3,
        middlewareData: p2,
        rects: l2,
        platform: s2,
        elements: {
          reference: e3,
          floating: t3
        }
      });
      u2 = v2 ?? u2, d2 = b2 ?? d2, p2[g2] = {
        ...p2[g2],
        ..._2
      }, w2 && h2 < 50 && (h2++, typeof w2 == "object" && (w2.placement && (f2 = w2.placement), w2.rects && (l2 = w2.rects === !0 ? await a2.getElementRects({
        reference: e3,
        floating: t3,
        strategy: o3
      }) : w2.rects), {
        x: u2,
        y: d2
      } = jp(l2, f2, c2)), m2 = -1);
    }
    return {
      x: u2,
      y: d2,
      placement: f2,
      strategy: o3,
      middlewareData: p2
    };
  })(e2, t2, {
    ...o2,
    platform: i2
  });
}, cm = typeof document < "u" ? Re.useLayoutEffect : function() {
};
function lm(e2, t2) {
  if (e2 === t2) return !0;
  if (typeof e2 != typeof t2) return !1;
  if (typeof e2 == "function" && e2.toString() === t2.toString()) return !0;
  let n2, r2, o2;
  if (e2 && t2 && typeof e2 == "object") {
    if (Array.isArray(e2)) {
      if (n2 = e2.length, n2 !== t2.length) return !1;
      for (r2 = n2; r2-- !== 0; )
        if (!lm(e2[r2], t2[r2])) return !1;
      return !0;
    }
    if (o2 = Object.keys(e2), n2 = o2.length, n2 !== Object.keys(t2).length) return !1;
    for (r2 = n2; r2-- !== 0; )
      if (!{}.hasOwnProperty.call(t2, o2[r2])) return !1;
    for (r2 = n2; r2-- !== 0; ) {
      const n3 = o2[r2];
      if ((n3 !== "_owner" || !e2.$$typeof) && !lm(e2[n3], t2[n3])) return !1;
    }
    return !0;
  }
  return e2 != e2 && t2 != t2;
}
function um(e2) {
  return typeof window > "u" ? 1 : (e2.ownerDocument.defaultView || window).devicePixelRatio || 1;
}
function dm(e2, t2) {
  const n2 = um(e2);
  return Math.round(t2 * n2) / n2;
}
function fm(e2) {
  const t2 = Re.useRef(e2);
  return cm(() => {
    t2.current = e2;
  }), t2;
}
function hm(e2) {
  e2 === void 0 && (e2 = {});
  const {
    placement: t2 = "bottom",
    strategy: n2 = "absolute",
    middleware: r2 = [],
    platform: o2,
    elements: {
      reference: i2,
      floating: a2
    } = {},
    transform: s2 = !0,
    whileElementsMounted: c2,
    open: l2
  } = e2, [u2, d2] = Re.useState({
    x: 0,
    y: 0,
    strategy: n2,
    placement: t2,
    middlewareData: {},
    isPositioned: !1
  }), [f2, h2] = Re.useState(r2);
  lm(f2, r2) || h2(r2);
  const [p2, m2] = Re.useState(null), [g2, y2] = Re.useState(null), v2 = Re.useCallback((e3) => {
    e3 !== x2.current && (x2.current = e3, m2(e3));
  }, []), b2 = Re.useCallback((e3) => {
    e3 !== E2.current && (E2.current = e3, y2(e3));
  }, []), _2 = i2 || p2, w2 = a2 || g2, x2 = Re.useRef(null), E2 = Re.useRef(null), C2 = Re.useRef(u2), S2 = c2 != null, R2 = fm(c2), k2 = fm(o2), A2 = fm(l2), P2 = Re.useCallback(() => {
    if (!x2.current || !E2.current) return;
    const e3 = {
      placement: t2,
      strategy: n2,
      middleware: f2
    };
    k2.current && (e3.platform = k2.current), sm(x2.current, E2.current, e3).then((e4) => {
      const t3 = {
        ...e4,
        isPositioned: A2.current !== !1
      };
      O2.current && !lm(C2.current, t3) && (C2.current = t3, ke.flushSync(() => {
        d2(t3);
      }));
    });
  }, [f2, t2, n2, k2, A2]);
  cm(() => {
    l2 === !1 && C2.current.isPositioned && (C2.current.isPositioned = !1, d2((e3) => ({
      ...e3,
      isPositioned: !1
    })));
  }, [l2]);
  const O2 = Re.useRef(!1);
  cm(() => (O2.current = !0, () => {
    O2.current = !1;
  }), []), cm(() => {
    if (_2 && (x2.current = _2), w2 && (E2.current = w2), _2 && w2) {
      if (R2.current) return R2.current(_2, w2, P2);
      P2();
    }
  }, [_2, w2, P2, R2, S2]);
  const T2 = Re.useMemo(() => ({
    reference: x2,
    floating: E2,
    setReference: v2,
    setFloating: b2
  }), [v2, b2]), j2 = Re.useMemo(() => ({
    reference: _2,
    floating: w2
  }), [_2, w2]), M2 = Re.useMemo(() => {
    const e3 = {
      position: n2,
      left: 0,
      top: 0
    };
    if (!j2.floating) return e3;
    const t3 = dm(j2.floating, u2.x), r3 = dm(j2.floating, u2.y);
    return s2 ? {
      ...e3,
      transform: "translate(" + t3 + "px, " + r3 + "px)",
      ...um(j2.floating) >= 1.5 && {
        willChange: "transform"
      }
    } : {
      position: n2,
      left: t3,
      top: r3
    };
  }, [n2, s2, j2.floating, u2.x, u2.y]);
  return Re.useMemo(() => ({
    ...u2,
    update: P2,
    refs: T2,
    elements: j2,
    floatingStyles: M2
  }), [u2, P2, T2, j2, M2]);
}
var pm = (e2, t2) => {
  const n2 = em(e2);
  return {
    name: n2.name,
    fn: n2.fn,
    options: [e2, t2]
  };
}, mm = (e2, t2) => {
  const n2 = tm(e2);
  return {
    name: n2.name,
    fn: n2.fn,
    options: [e2, t2]
  };
}, gm = (e2, t2) => ({
  fn: am(e2).fn,
  options: [e2, t2]
}), ym = (e2, t2) => {
  const n2 = nm(e2);
  return {
    name: n2.name,
    fn: n2.fn,
    options: [e2, t2]
  };
}, vm = (e2, t2) => {
  const n2 = rm(e2);
  return {
    name: n2.name,
    fn: n2.fn,
    options: [e2, t2]
  };
}, bm = (e2, t2) => {
  const n2 = om(e2);
  return {
    name: n2.name,
    fn: n2.fn,
    options: [e2, t2]
  };
}, _m = (e2, t2) => {
  const n2 = /* @__PURE__ */ ((e3) => ({
    name: "arrow",
    options: e3,
    fn(t3) {
      const {
        element: n3,
        padding: r2
      } = typeof e3 == "function" ? e3(t3) : e3;
      return n3 && (o2 = n3, {}.hasOwnProperty.call(o2, "current")) ? n3.current != null ? im({
        element: n3.current,
        padding: r2
      }).fn(t3) : {} : n3 ? im({
        element: n3,
        padding: r2
      }).fn(t3) : {};
      var o2;
    }
  }))(e2);
  return {
    name: n2.name,
    fn: n2.fn,
    options: [e2, t2]
  };
}, wm = (0, Re.createContext)({});
function xm(e2) {
  const t2 = (0, Re.useRef)(null);
  return t2.current === null && (t2.current = e2()), t2.current;
}
var Em = typeof window < "u" ? Re.useLayoutEffect : Re.useEffect, Cm = (0, Re.createContext)(null);
function Sm(e2, t2) {
  e2.indexOf(t2) === -1 && e2.push(t2);
}
function Rm(e2, t2) {
  const n2 = e2.indexOf(t2);
  n2 > -1 && e2.splice(n2, 1);
}
var km = (e2, t2, n2) => n2 > t2 ? t2 : n2 < e2 ? e2 : n2, Am = () => {
}, Pm = () => {
}, Om = {}, Tm = (e2) => /^-?(?:\d+(?:\.\d+)?|\.\d+)$/u.test(e2), jm = (e2) => typeof e2 == "object" && e2 !== null, Mm = (e2) => /^0[^.\s]+$/u.test(e2);
function Dm(e2) {
  let t2;
  return () => (t2 === void 0 && (t2 = e2()), t2);
}
var Nm = (e2) => e2, Lm = (...e2) => e2.reduce((e3, t2) => (n2) => t2(e3(n2))), Im = (e2, t2, n2) => {
  const r2 = t2 - e2;
  return r2 ? (n2 - e2) / r2 : 1;
}, $m = class {
  constructor() {
    this.subscriptions = [];
  }
  add(e2) {
    return Sm(this.subscriptions, e2), () => Rm(this.subscriptions, e2);
  }
  notify(e2, t2, n2) {
    const r2 = this.subscriptions.length;
    if (r2)
      if (r2 === 1) this.subscriptions[0](e2, t2, n2);
      else
        for (let o2 = 0; o2 < r2; o2++) {
          const r3 = this.subscriptions[o2];
          r3 && r3(e2, t2, n2);
        }
  }
  getSize() {
    return this.subscriptions.length;
  }
  clear() {
    this.subscriptions.length = 0;
  }
}, Fm = (e2) => 1e3 * e2, Vm = (e2) => e2 / 1e3, zm = (e2, t2) => t2 ? e2 * (1e3 / t2) : 0, Bm = (e2, t2, n2) => (((1 - 3 * n2 + 3 * t2) * e2 + (3 * n2 - 6 * t2)) * e2 + 3 * t2) * e2;
function Um(e2, t2, n2, r2) {
  if (e2 === t2 && n2 === r2) return Nm;
  const o2 = (t3) => (function(e3, t4, n3, r3, o3) {
    let i2, a2, s2 = 0;
    do
      a2 = t4 + (n3 - t4) / 2, i2 = Bm(a2, r3, o3) - e3, i2 > 0 ? n3 = a2 : t4 = a2;
    while (Math.abs(i2) > 1e-7 && ++s2 < 12);
    return a2;
  })(t3, 0, 1, e2, n2);
  return (e3) => e3 === 0 || e3 === 1 ? e3 : Bm(o2(e3), t2, r2);
}
var Hm = (e2) => (t2) => t2 <= 0.5 ? e2(2 * t2) / 2 : (2 - e2(2 * (1 - t2))) / 2, Wm = (e2) => (t2) => 1 - e2(1 - t2), Km = Um(0.33, 1.53, 0.69, 0.99), Xm = Wm(Km), Gm = Hm(Xm), qm = (e2) => e2 >= 1 ? 1 : (e2 *= 2) < 1 ? 0.5 * Xm(e2) : 0.5 * (2 - Math.pow(2, -10 * (e2 - 1))), Zm = (e2) => 1 - Math.sin(Math.acos(e2)), Ym = Wm(Zm), Qm = Hm(Zm), Jm = Um(0.42, 0, 1, 1), eg = Um(0, 0, 0.58, 1), tg = Um(0.42, 0, 0.58, 1), ng = (e2) => Array.isArray(e2) && typeof e2[0] != "number", rg = (e2) => Array.isArray(e2) && typeof e2[0] == "number", og = {
  linear: Nm,
  easeIn: Jm,
  easeInOut: tg,
  easeOut: eg,
  circIn: Zm,
  circInOut: Qm,
  circOut: Ym,
  backIn: Xm,
  backInOut: Gm,
  backOut: Km,
  anticipate: qm
}, ig = (e2) => {
  if (rg(e2)) {
    e2.length;
    const [t2, n2, r2, o2] = e2;
    return Um(t2, n2, r2, o2);
  }
  return typeof e2 == "string" ? og[e2] : e2;
}, ag = [
  "setup",
  "read",
  "resolveKeyframes",
  "preUpdate",
  "update",
  "preRender",
  "render",
  "postRender"
];
function sg(e2, t2) {
  let n2 = !1, r2 = !0;
  const o2 = {
    delta: 0,
    timestamp: 0,
    isProcessing: !1
  }, i2 = () => n2 = !0, a2 = ag.reduce((e3, t3) => (e3[t3] = /* @__PURE__ */ (function(e4) {
    let t4 = /* @__PURE__ */ new Set(), n3 = /* @__PURE__ */ new Set(), r3 = !1, o3 = !1;
    const i3 = /* @__PURE__ */ new WeakSet();
    let a3 = {
      delta: 0,
      timestamp: 0,
      isProcessing: !1
    };
    function s3(t5) {
      i3.has(t5) && (c3.schedule(t5), e4()), t5(a3);
    }
    const c3 = {
      schedule: (e5, o4 = !1, a4 = !1) => {
        const s4 = a4 && r3 ? t4 : n3;
        return o4 && i3.add(e5), s4.add(e5), e5;
      },
      cancel: (e5) => {
        n3.delete(e5), i3.delete(e5);
      },
      process: (e5) => {
        if (a3 = e5, r3) return void (o3 = !0);
        r3 = !0;
        const i4 = t4;
        t4 = n3, n3 = i4, t4.forEach(s3), t4.clear(), r3 = !1, o3 && (o3 = !1, c3.process(e5));
      }
    };
    return c3;
  })(i2), e3), {}), {
    setup: s2,
    read: c2,
    resolveKeyframes: l2,
    preUpdate: u2,
    update: d2,
    preRender: f2,
    render: h2,
    postRender: p2
  } = a2, m2 = () => {
    const i3 = Om.useManualTiming, a3 = i3 ? o2.timestamp : performance.now();
    n2 = !1, i3 || (o2.delta = r2 ? 1e3 / 60 : Math.max(Math.min(a3 - o2.timestamp, 40), 1)), o2.timestamp = a3, o2.isProcessing = !0, s2.process(o2), c2.process(o2), l2.process(o2), u2.process(o2), d2.process(o2), f2.process(o2), h2.process(o2), p2.process(o2), o2.isProcessing = !1, n2 && t2 && (r2 = !1, e2(m2));
  };
  return {
    schedule: ag.reduce((t3, i3) => {
      const s3 = a2[i3];
      return t3[i3] = (t4, i4 = !1, a3 = !1) => (n2 || (n2 = !0, r2 = !0, o2.isProcessing || e2(m2)), s3.schedule(t4, i4, a3)), t3;
    }, {}),
    cancel: (e3) => {
      for (let t3 = 0; t3 < ag.length; t3++) a2[ag[t3]].cancel(e3);
    },
    state: o2,
    steps: a2
  };
}
var cg, {
  schedule: lg,
  cancel: ug,
  state: dg,
  steps: fg
} = sg(typeof requestAnimationFrame < "u" ? requestAnimationFrame : Nm, !0);
function hg() {
  cg = void 0;
}
var pg = {
  now: () => (cg === void 0 && pg.set(dg.isProcessing || Om.useManualTiming ? dg.timestamp : performance.now()), cg),
  set: (e2) => {
    cg = e2, queueMicrotask(hg);
  }
}, mg = (e2) => (t2) => typeof t2 == "string" && t2.startsWith(e2), gg = mg("--"), yg = mg("var(--"), vg = (e2) => !!yg(e2) && bg.test(e2.split("/*")[0].trim()), bg = /var\(--(?:[\w-]+\s*|[\w-]+\s*,(?:\s*[^)(\s]|\s*\((?:[^)(]|\([^)(]*\))*\))+\s*)\)$/iu;
function _g(e2) {
  return typeof e2 == "string" && e2.split("/*")[0].includes("var(--");
}
var wg = {
  test: (e2) => typeof e2 == "number",
  parse: parseFloat,
  transform: (e2) => e2
}, xg = {
  ...wg,
  transform: (e2) => km(0, 1, e2)
}, Eg = {
  ...wg,
  default: 1
}, Cg = (e2) => Math.round(1e5 * e2) / 1e5, Sg = /-?(?:\d+(?:\.\d+)?|\.\d+)/gu, Rg = /^(?:#[\da-f]{3,8}|(?:rgb|hsl)a?\((?:-?[\d.]+%?[,\s]+){2}-?[\d.]+%?\s*(?:[,/]\s*)?(?:\b\d+(?:\.\d+)?|\.\d+)?%?\))$/iu, kg = (e2, t2) => (n2) => !!(typeof n2 == "string" && Rg.test(n2) && n2.startsWith(e2) || t2 && !(function(e3) {
  return e3 == null;
})(n2) && Object.prototype.hasOwnProperty.call(n2, t2)), Ag = (e2, t2, n2) => (r2) => {
  if (typeof r2 != "string") return r2;
  const [o2, i2, a2, s2] = r2.match(Sg);
  return {
    [e2]: parseFloat(o2),
    [t2]: parseFloat(i2),
    [n2]: parseFloat(a2),
    alpha: s2 !== void 0 ? parseFloat(s2) : 1
  };
}, Pg = {
  ...wg,
  transform: (e2) => Math.round(((e3) => km(0, 255, e3))(e2))
}, Og = {
  test: kg("rgb", "red"),
  parse: Ag("red", "green", "blue"),
  transform: ({
    red: e2,
    green: t2,
    blue: n2,
    alpha: r2 = 1
  }) => "rgba(" + Pg.transform(e2) + ", " + Pg.transform(t2) + ", " + Pg.transform(n2) + ", " + Cg(
    xg.transform(r2)
  ) + ")"
}, Tg = {
  test: kg("#"),
  parse: function(e2) {
    let t2 = "", n2 = "", r2 = "", o2 = "";
    return e2.length > 5 ? (t2 = e2.substring(1, 3), n2 = e2.substring(3, 5), r2 = e2.substring(5, 7), o2 = e2.substring(7, 9)) : (t2 = e2.substring(1, 2), n2 = e2.substring(2, 3), r2 = e2.substring(
      3,
      4
    ), o2 = e2.substring(4, 5), t2 += t2, n2 += n2, r2 += r2, o2 += o2), {
      red: parseInt(t2, 16),
      green: parseInt(n2, 16),
      blue: parseInt(r2, 16),
      alpha: o2 ? parseInt(o2, 16) / 255 : 1
    };
  },
  transform: Og.transform
}, jg = (e2) => ({
  test: (t2) => typeof t2 == "string" && t2.endsWith(e2) && t2.split(" ").length === 1,
  parse: parseFloat,
  transform: (t2) => `${t2}${e2}`
}), Mg = jg("deg"), Dg = jg("%"), Ng = jg("px"), Lg = jg("vh"), Ig = jg("vw"), $g = {
  ...Dg,
  parse: (e2) => Dg.parse(e2) / 100,
  transform: (e2) => Dg.transform(100 * e2)
}, Fg = {
  test: kg("hsl", "hue"),
  parse: Ag("hue", "saturation", "lightness"),
  transform: ({
    hue: e2,
    saturation: t2,
    lightness: n2,
    alpha: r2 = 1
  }) => "hsla(" + Math.round(e2) + ", " + Dg.transform(Cg(t2)) + ", " + Dg.transform(Cg(n2)) + ", " + Cg(xg.transform(r2)) + ")"
}, Vg = {
  test: (e2) => Og.test(e2) || Tg.test(e2) || Fg.test(e2),
  parse: (e2) => Og.test(e2) ? Og.parse(e2) : Fg.test(e2) ? Fg.parse(e2) : Tg.parse(e2),
  transform: (e2) => typeof e2 == "string" ? e2 : e2.hasOwnProperty("red") ? Og.transform(e2) : Fg.transform(e2),
  getAnimatableNone: (e2) => {
    const t2 = Vg.parse(e2);
    return t2.alpha = 0, Vg.transform(t2);
  }
}, zg = /(?:#[\da-f]{3,8}|(?:rgb|hsl)a?\((?:-?[\d.]+%?[,\s]+){2}-?[\d.]+%?\s*(?:[,/]\s*)?(?:\b\d+(?:\.\d+)?|\.\d+)?%?\))/giu, Bg = "number", Ug = "color", Hg = /var\s*\(\s*--(?:[\w-]+\s*|[\w-]+\s*,(?:\s*[^)(\s]|\s*\((?:[^)(]|\([^)(]*\))*\))+\s*)\)|#[\da-f]{3,8}|(?:rgb|hsl)a?\((?:-?[\d.]+%?[,\s]+){2}-?[\d.]+%?\s*(?:[,/]\s*)?(?:\b\d+(?:\.\d+)?|\.\d+)?%?\)|-?(?:\d+(?:\.\d+)?|\.\d+)/giu;
function Wg(e2) {
  const t2 = e2.toString(), n2 = [], r2 = {
    color: [],
    number: [],
    var: []
  }, o2 = [];
  let i2 = 0;
  return {
    values: n2,
    split: t2.replace(Hg, (e3) => (Vg.test(e3) ? (r2.color.push(i2), o2.push(Ug), n2.push(Vg.parse(e3))) : e3.startsWith("var(") ? (r2.var.push(i2), o2.push("var"), n2.push(e3)) : (r2.number.push(i2), o2.push(Bg), n2.push(parseFloat(e3))), ++i2, "${}")).split("${}"),
    indexes: r2,
    types: o2
  };
}
function Kg({
  split: e2,
  types: t2
}) {
  const n2 = e2.length;
  return (r2) => {
    let o2 = "";
    for (let i2 = 0; i2 < n2; i2++)
      if (o2 += e2[i2], r2[i2] !== void 0) {
        const e3 = t2[i2];
        o2 += e3 === Bg ? Cg(r2[i2]) : e3 === Ug ? Vg.transform(r2[i2]) : r2[i2];
      }
    return o2;
  };
}
var Xg = (e2, t2) => {
  return typeof e2 == "number" ? t2?.trim().endsWith("/") ? e2 : 0 : typeof (n2 = e2) == "number" ? 0 : Vg.test(n2) ? Vg.getAnimatableNone(n2) : n2;
  var n2;
}, Gg = {
  test: function(e2) {
    return isNaN(e2) && typeof e2 == "string" && (e2.match(Sg)?.length || 0) + (e2.match(zg)?.length || 0) > 0;
  },
  parse: function(e2) {
    return Wg(e2).values;
  },
  createTransformer: function(e2) {
    return Kg(Wg(e2));
  },
  getAnimatableNone: function(e2) {
    const t2 = Wg(e2);
    return Kg(t2)(t2.values.map((e3, n2) => Xg(e3, t2.split[n2])));
  }
};
function qg(e2, t2, n2) {
  return n2 < 0 && (n2 += 1), n2 > 1 && (n2 -= 1), n2 < 1 / 6 ? e2 + 6 * (t2 - e2) * n2 : n2 < 0.5 ? t2 : n2 < 2 / 3 ? e2 + (t2 - e2) * (2 / 3 - n2) * 6 : e2;
}
function Zg(e2, t2) {
  return (n2) => n2 > 0 ? t2 : e2;
}
var Yg = (e2, t2, n2) => e2 + (t2 - e2) * n2, Qg = (e2, t2, n2) => {
  const r2 = e2 * e2, o2 = n2 * (t2 * t2 - r2) + r2;
  return o2 < 0 ? 0 : Math.sqrt(o2);
}, Jg = [Tg, Og, Fg];
function ey(e2) {
  const t2 = (n2 = e2, Jg.find((e3) => e3.test(n2)));
  var n2;
  if (!t2) return !1;
  let r2 = t2.parse(e2);
  return t2 === Fg && (r2 = (function({
    hue: e3,
    saturation: t3,
    lightness: n3,
    alpha: r3
  }) {
    e3 /= 360, n3 /= 100;
    let o2 = 0, i2 = 0, a2 = 0;
    if (t3 /= 100) {
      const r4 = n3 < 0.5 ? n3 * (1 + t3) : n3 + t3 - n3 * t3, s2 = 2 * n3 - r4;
      o2 = qg(s2, r4, e3 + 1 / 3), i2 = qg(s2, r4, e3), a2 = qg(s2, r4, e3 - 1 / 3);
    } else o2 = i2 = a2 = n3;
    return {
      red: Math.round(255 * o2),
      green: Math.round(255 * i2),
      blue: Math.round(255 * a2),
      alpha: r3
    };
  })(r2)), r2;
}
var ty = (e2, t2) => {
  const n2 = ey(e2), r2 = ey(t2);
  if (!n2 || !r2) return Zg(e2, t2);
  const o2 = {
    ...n2
  };
  return (e3) => (o2.red = Qg(n2.red, r2.red, e3), o2.green = Qg(n2.green, r2.green, e3), o2.blue = Qg(
    n2.blue,
    r2.blue,
    e3
  ), o2.alpha = Yg(n2.alpha, r2.alpha, e3), Og.transform(o2));
}, ny = /* @__PURE__ */ new Set(["none", "hidden"]);
function ry(e2, t2) {
  return (n2) => Yg(e2, t2, n2);
}
function oy(e2) {
  return typeof e2 == "number" ? ry : typeof e2 == "string" ? vg(e2) ? Zg : Vg.test(e2) ? ty : sy : Array.isArray(e2) ? iy : typeof e2 == "object" ? Vg.test(e2) ? ty : ay : Zg;
}
function iy(e2, t2) {
  const n2 = [...e2], r2 = n2.length, o2 = e2.map((e3, n3) => oy(e3)(e3, t2[n3]));
  return (e3) => {
    for (let t3 = 0; t3 < r2; t3++) n2[t3] = o2[t3](e3);
    return n2;
  };
}
function ay(e2, t2) {
  const n2 = {
    ...e2,
    ...t2
  }, r2 = {};
  for (const o2 in n2) e2[o2] !== void 0 && t2[o2] !== void 0 && (r2[o2] = oy(e2[o2])(e2[o2], t2[o2]));
  return (e3) => {
    for (const t3 in r2) n2[t3] = r2[t3](e3);
    return n2;
  };
}
var sy = (e2, t2) => {
  const n2 = Gg.createTransformer(t2), r2 = Wg(e2), o2 = Wg(t2);
  return r2.indexes.var.length === o2.indexes.var.length && r2.indexes.color.length === o2.indexes.color.length && r2.indexes.number.length >= o2.indexes.number.length ? ny.has(e2) && !o2.values.length || ny.has(t2) && !r2.values.length ? (function(e3, t3) {
    return ny.has(e3) ? (n3) => n3 <= 0 ? e3 : t3 : (n3) => n3 >= 1 ? t3 : e3;
  })(e2, t2) : Lm(iy((function(e3, t3) {
    const n3 = [], r3 = {
      color: 0,
      var: 0,
      number: 0
    };
    for (let o3 = 0; o3 < t3.values.length; o3++) {
      const i2 = t3.types[o3], a2 = e3.indexes[i2][r3[i2]], s2 = e3.values[a2] ?? 0;
      n3[o3] = s2, r3[i2]++;
    }
    return n3;
  })(r2, o2), o2.values), n2) : Zg(e2, t2);
};
function cy(e2, t2, n2) {
  return typeof e2 == "number" && typeof t2 == "number" && typeof n2 == "number" ? Yg(e2, t2, n2) : oy(e2)(
    e2,
    t2
  );
}
var ly = (e2) => {
  const t2 = ({
    timestamp: t3
  }) => e2(t3);
  return {
    start: (e3 = !0) => lg.update(t2, e3),
    stop: () => ug(t2),
    now: () => dg.isProcessing ? dg.timestamp : pg.now()
  };
}, uy = (e2, t2, n2 = 10) => {
  let r2 = "";
  const o2 = Math.max(Math.round(t2 / n2), 2);
  for (let i2 = 0; i2 < o2; i2++) r2 += Math.round(1e4 * e2(i2 / (o2 - 1))) / 1e4 + ", ";
  return `linear(${r2.substring(0, r2.length - 2)})`;
};
function dy(e2) {
  let t2 = 0, n2 = e2.next(t2);
  for (; !n2.done && t2 < 2e4; ) t2 += 50, n2 = e2.next(t2);
  return t2 >= 2e4 ? 1 / 0 : t2;
}
function fy(e2, t2 = 100, n2) {
  const r2 = n2({
    ...e2,
    keyframes: [0, t2]
  }), o2 = Math.min(dy(r2), 2e4);
  return {
    type: "keyframes",
    ease: (e3) => r2.next(o2 * e3).value / t2,
    duration: Vm(o2)
  };
}
var hy = 100, py = 10, my = 1, gy = 0, yy = 800, vy = 0.3, by = 0.3, _y = {
  granular: 0.01,
  default: 2
}, wy = {
  granular: 5e-3,
  default: 0.5
}, xy = 0.01, Ey = 10, Cy = 0.05, Sy = 1;
function Ry(e2, t2) {
  return e2 * Math.sqrt(1 - t2 * t2);
}
var ky = ["duration", "bounce"], Ay = ["stiffness", "damping", "mass"];
function Py(e2, t2) {
  return t2.some((t3) => e2[t3] !== void 0);
}
function Oy(e2) {
  let t2 = {
    velocity: gy,
    stiffness: hy,
    damping: py,
    mass: my,
    isResolvedFromDuration: !1,
    ...e2
  };
  if (!Py(e2, Ay) && Py(e2, ky))
    if (t2.velocity = 0, e2.visualDuration) {
      const n2 = e2.visualDuration, r2 = 2 * Math.PI / (1.2 * n2), o2 = r2 * r2, i2 = 2 * km(0.05, 1, 1 - (e2.bounce || 0)) * Math.sqrt(o2);
      t2 = {
        ...t2,
        mass: my,
        stiffness: o2,
        damping: i2
      };
    } else {
      const n2 = (function({
        duration: e3 = yy,
        bounce: t3 = vy,
        velocity: n3 = gy,
        mass: r2 = my
      }) {
        let o2, i2;
        Fm(Ey);
        let a2 = 1 - t3;
        a2 = km(Cy, Sy, a2), e3 = km(xy, Ey, Vm(e3)), a2 < 1 ? (o2 = (t4) => {
          const r3 = t4 * a2, o3 = r3 * e3;
          return 1e-3 - (r3 - n3) / Ry(t4, a2) * Math.exp(-o3);
        }, i2 = (t4) => {
          const r3 = t4 * a2 * e3, i3 = r3 * n3 + n3, s3 = Math.pow(a2, 2) * Math.pow(t4, 2) * e3, c2 = Math.exp(-r3), l2 = Ry(Math.pow(t4, 2), a2);
          return (1e-3 - o2(t4) > 0 ? -1 : 1) * ((i3 - s3) * c2) / l2;
        }) : (o2 = (t4) => Math.exp(-t4 * e3) * ((t4 - n3) * e3 + 1) - 1e-3, i2 = (t4) => Math.exp(-t4 * e3) * (e3 * e3 * (n3 - t4)));
        const s2 = (function(e4, t4, n4) {
          let r3 = n4;
          for (let o3 = 1; o3 < 12; o3++) r3 -= e4(r3) / t4(r3);
          return r3;
        })(o2, i2, 5 / e3);
        if (e3 = Fm(e3), isNaN(s2)) return {
          stiffness: hy,
          damping: py,
          duration: e3
        };
        {
          const t4 = Math.pow(s2, 2) * r2;
          return {
            stiffness: t4,
            damping: 2 * a2 * Math.sqrt(r2 * t4),
            duration: e3
          };
        }
      })({
        ...e2,
        velocity: 0
      });
      t2 = {
        ...t2,
        ...n2,
        mass: my
      }, t2.isResolvedFromDuration = !0;
    }
  return t2;
}
function Ty(e2 = by, t2 = vy) {
  const n2 = typeof e2 != "object" ? {
    visualDuration: e2,
    keyframes: [0, 1],
    bounce: t2
  } : e2;
  let {
    restSpeed: r2,
    restDelta: o2
  } = n2;
  const i2 = n2.keyframes[0], a2 = n2.keyframes[n2.keyframes.length - 1], s2 = {
    done: !1,
    value: i2
  }, {
    stiffness: c2,
    damping: l2,
    mass: u2,
    duration: d2,
    velocity: f2,
    isResolvedFromDuration: h2
  } = Oy({
    ...n2,
    velocity: -Vm(n2.velocity || 0)
  }), p2 = f2 || 0, m2 = l2 / (2 * Math.sqrt(c2 * u2)), g2 = a2 - i2, y2 = Vm(Math.sqrt(c2 / u2)), v2 = Math.abs(g2) < 5;
  let b2, _2, w2, x2, E2, C2;
  if (r2 || (r2 = v2 ? _y.granular : _y.default), o2 || (o2 = v2 ? wy.granular : wy.default), m2 < 1) w2 = Ry(y2, m2), x2 = (p2 + m2 * y2 * g2) / w2, b2 = (e3) => {
    const t3 = Math.exp(-m2 * y2 * e3);
    return a2 - t3 * (x2 * Math.sin(w2 * e3) + g2 * Math.cos(w2 * e3));
  }, E2 = m2 * y2 * x2 + g2 * w2, C2 = m2 * y2 * g2 - x2 * w2, _2 = (e3) => Math.exp(-m2 * y2 * e3) * (E2 * Math.sin(
    w2 * e3
  ) + C2 * Math.cos(w2 * e3));
  else if (m2 === 1) {
    b2 = (e4) => a2 - Math.exp(-y2 * e4) * (g2 + (p2 + y2 * g2) * e4);
    const e3 = p2 + y2 * g2;
    _2 = (t3) => Math.exp(-y2 * t3) * (y2 * e3 * t3 - p2);
  } else {
    const e3 = y2 * Math.sqrt(m2 * m2 - 1);
    b2 = (t4) => {
      const n4 = Math.exp(-m2 * y2 * t4), r4 = Math.min(e3 * t4, 300);
      return a2 - n4 * ((p2 + m2 * y2 * g2) * Math.sinh(r4) + e3 * g2 * Math.cosh(r4)) / e3;
    };
    const t3 = (p2 + m2 * y2 * g2) / e3, n3 = m2 * y2 * t3 - g2 * e3, r3 = m2 * y2 * g2 - t3 * e3;
    _2 = (t4) => {
      const o3 = Math.exp(-m2 * y2 * t4), i3 = Math.min(e3 * t4, 300);
      return o3 * (n3 * Math.sinh(i3) + r3 * Math.cosh(i3));
    };
  }
  const S2 = {
    calculatedDuration: h2 && d2 || null,
    velocity: (e3) => Fm(_2(e3)),
    next: (e3) => {
      if (!h2 && m2 < 1) {
        const t4 = Math.exp(-m2 * y2 * e3), n3 = Math.sin(w2 * e3), i3 = Math.cos(w2 * e3), c3 = a2 - t4 * (x2 * n3 + g2 * i3), l3 = Fm(t4 * (E2 * n3 + C2 * i3));
        return s2.done = Math.abs(l3) <= r2 && Math.abs(a2 - c3) <= o2, s2.value = s2.done ? a2 : c3, s2;
      }
      const t3 = b2(e3);
      if (h2) s2.done = e3 >= d2;
      else {
        const n3 = Fm(_2(e3));
        s2.done = Math.abs(n3) <= r2 && Math.abs(a2 - t3) <= o2;
      }
      return s2.value = s2.done ? a2 : t3, s2;
    },
    toString: () => {
      const e3 = Math.min(dy(S2), 2e4), t3 = uy((t4) => S2.next(e3 * t4).value, e3, 30);
      return e3 + "ms " + t3;
    },
    toTransition: () => {
    }
  };
  return S2;
}
Ty.applyToOptions = (e2) => {
  const t2 = fy(e2, 100, Ty);
  return e2.ease = t2.ease, e2.duration = Fm(t2.duration), e2.type = "keyframes", e2;
};
function jy(e2, t2, n2) {
  const r2 = Math.max(t2 - 5, 0);
  return zm(n2 - e2(r2), t2 - r2);
}
function My({
  keyframes: e2,
  velocity: t2 = 0,
  power: n2 = 0.8,
  timeConstant: r2 = 325,
  bounceDamping: o2 = 10,
  bounceStiffness: i2 = 500,
  modifyTarget: a2,
  min: s2,
  max: c2,
  restDelta: l2 = 0.5,
  restSpeed: u2
}) {
  const d2 = e2[0], f2 = {
    done: !1,
    value: d2
  }, h2 = (e3) => s2 === void 0 ? c2 : c2 === void 0 || Math.abs(s2 - e3) < Math.abs(c2 - e3) ? s2 : c2;
  let p2 = n2 * t2;
  const m2 = d2 + p2, g2 = a2 === void 0 ? m2 : a2(m2);
  g2 !== m2 && (p2 = g2 - d2);
  const y2 = (e3) => -p2 * Math.exp(-e3 / r2), v2 = (e3) => g2 + y2(e3), b2 = (e3) => {
    const t3 = y2(e3), n3 = v2(e3);
    f2.done = Math.abs(t3) <= l2, f2.value = f2.done ? g2 : n3;
  };
  let _2, w2;
  const x2 = (e3) => {
    var t3;
    t3 = f2.value, (s2 !== void 0 && t3 < s2 || c2 !== void 0 && t3 > c2) && (_2 = e3, w2 = Ty({
      keyframes: [f2.value, h2(f2.value)],
      velocity: jy(v2, e3, f2.value),
      damping: o2,
      stiffness: i2,
      restDelta: l2,
      restSpeed: u2
    }));
  };
  return x2(0), {
    calculatedDuration: null,
    next: (e3) => {
      let t3 = !1;
      return w2 || _2 !== void 0 || (t3 = !0, b2(e3), x2(e3)), _2 !== void 0 && e3 >= _2 ? w2.next(e3 - _2) : (!t3 && b2(e3), f2);
    }
  };
}
function Dy(e2, t2, {
  clamp: n2 = !0,
  ease: r2,
  mixer: o2
} = {}) {
  const i2 = e2.length;
  if (t2.length, i2 === 1) return () => t2[0];
  if (i2 === 2 && t2[0] === t2[1]) return () => t2[1];
  const a2 = e2[0] === e2[1];
  e2[0] > e2[i2 - 1] && (e2 = [...e2].reverse(), t2 = [...t2].reverse());
  const s2 = (function(e3, t3, n3) {
    const r3 = [], o3 = n3 || Om.mix || cy, i3 = e3.length - 1;
    for (let a3 = 0; a3 < i3; a3++) {
      let n4 = o3(e3[a3], e3[a3 + 1]);
      if (t3) {
        const e4 = Array.isArray(t3) ? t3[a3] || Nm : t3;
        n4 = Lm(e4, n4);
      }
      r3.push(n4);
    }
    return r3;
  })(t2, r2, o2), c2 = s2.length, l2 = (n3) => {
    if (a2 && n3 < e2[0]) return t2[0];
    let r3 = 0;
    if (c2 > 1)
      for (; r3 < e2.length - 2 && !(n3 < e2[r3 + 1]); r3++) ;
    const o3 = Im(e2[r3], e2[r3 + 1], n3);
    return s2[r3](o3);
  };
  return n2 ? (t3) => l2(km(e2[0], e2[i2 - 1], t3)) : l2;
}
function Ny(e2, t2) {
  const n2 = e2[e2.length - 1];
  for (let r2 = 1; r2 <= t2; r2++) {
    const o2 = Im(0, t2, r2);
    e2.push(Yg(n2, 1, o2));
  }
}
function Ly(e2) {
  const t2 = [0];
  return Ny(t2, e2.length - 1), t2;
}
function Iy({
  duration: e2 = 300,
  keyframes: t2,
  times: n2,
  ease: r2 = "easeInOut"
}) {
  const o2 = ng(r2) ? r2.map(ig) : ig(r2), i2 = {
    done: !1,
    value: t2[0]
  }, a2 = (function(e3, t3) {
    return e3.map((e4) => e4 * t3);
  })(n2 && n2.length === t2.length ? n2 : Ly(t2), e2), s2 = Dy(a2, t2, {
    ease: Array.isArray(o2) ? o2 : (c2 = t2, l2 = o2, c2.map(() => l2 || tg).splice(0, c2.length - 1))
  });
  var c2, l2;
  return {
    calculatedDuration: e2,
    next: (t3) => (i2.value = s2(t3), i2.done = t3 >= e2, i2)
  };
}
var $y = (e2) => e2 !== null;
function Fy(e2, {
  repeat: t2,
  repeatType: n2 = "loop"
}, r2, o2 = 1) {
  const i2 = e2.filter($y), a2 = o2 < 0 || t2 && n2 !== "loop" && t2 % 2 == 1 ? 0 : i2.length - 1;
  return a2 && r2 !== void 0 ? r2 : i2[a2];
}
var Vy = {
  decay: My,
  inertia: My,
  tween: Iy,
  keyframes: Iy,
  spring: Ty
};
function zy(e2) {
  typeof e2.type == "string" && (e2.type = Vy[e2.type]);
}
var By = class {
  constructor() {
    this.updateFinished();
  }
  get finished() {
    return this._finished;
  }
  updateFinished() {
    this._finished = new Promise((e2) => {
      this.resolve = e2;
    });
  }
  notifyFinished() {
    this.resolve();
  }
  then(e2, t2) {
    return this.finished.then(e2, t2);
  }
}, Uy = (e2) => e2 / 100, Hy = class extends By {
  constructor(e2) {
    super(), this.state = "idle", this.startTime = null, this.isStopped = !1, this.currentTime = 0, this.holdTime = null, this.playbackSpeed = 1, this.delayState = {
      done: !1,
      value: void 0
    }, this.stop = () => {
      const {
        motionValue: e3
      } = this.options;
      e3 && e3.updatedAt !== pg.now() && this.tick(pg.now()), this.isStopped = !0, this.state !== "idle" && (this.teardown(), this.options.onStop?.());
    }, this.options = e2, this.initAnimation(), this.play(), e2.autoplay === !1 && this.pause();
  }
  initAnimation() {
    const {
      options: e2
    } = this;
    zy(e2);
    const {
      type: t2 = Iy,
      repeat: n2 = 0,
      repeatDelay: r2 = 0,
      repeatType: o2,
      velocity: i2 = 0
    } = e2;
    let {
      keyframes: a2
    } = e2;
    const s2 = t2 || Iy;
    s2 !== Iy && typeof a2[0] != "number" && (this.mixKeyframes = Lm(Uy, cy(a2[0], a2[1])), a2 = [
      0,
      100
    ]);
    const c2 = s2({
      ...e2,
      keyframes: a2
    });
    o2 === "mirror" && (this.mirroredGenerator = s2({
      ...e2,
      keyframes: [...a2].reverse(),
      velocity: -i2
    })), c2.calculatedDuration === null && (c2.calculatedDuration = dy(c2));
    const {
      calculatedDuration: l2
    } = c2;
    this.calculatedDuration = l2, this.resolvedDuration = l2 + r2, this.totalDuration = this.resolvedDuration * (n2 + 1) - r2, this.generator = c2;
  }
  updateTime(e2) {
    const t2 = Math.round(e2 - this.startTime) * this.playbackSpeed;
    this.holdTime !== null ? this.currentTime = this.holdTime : this.currentTime = t2;
  }
  tick(e2, t2 = !1) {
    const {
      generator: n2,
      totalDuration: r2,
      mixKeyframes: o2,
      mirroredGenerator: i2,
      resolvedDuration: a2,
      calculatedDuration: s2
    } = this;
    if (this.startTime === null) return n2.next(0);
    const {
      delay: c2 = 0,
      keyframes: l2,
      repeat: u2,
      repeatType: d2,
      repeatDelay: f2,
      type: h2,
      onUpdate: p2,
      finalKeyframe: m2
    } = this.options;
    this.speed > 0 ? this.startTime = Math.min(this.startTime, e2) : this.speed < 0 && (this.startTime = Math.min(e2 - r2 / this.speed, this.startTime)), t2 ? this.currentTime = e2 : this.updateTime(e2);
    const g2 = this.currentTime - c2 * (this.playbackSpeed >= 0 ? 1 : -1), y2 = this.playbackSpeed >= 0 ? g2 < 0 : g2 > r2;
    this.currentTime = Math.max(g2, 0), this.state === "finished" && this.holdTime === null && (this.currentTime = r2);
    let v2, b2 = this.currentTime, _2 = n2;
    if (u2) {
      const e3 = Math.min(this.currentTime, r2) / a2;
      let t3 = Math.floor(e3), n3 = e3 % 1;
      !n3 && e3 >= 1 && (n3 = 1), n3 === 1 && t3--, t3 = Math.min(t3, u2 + 1), t3 % 2 && (d2 === "reverse" ? (n3 = 1 - n3, f2 && (n3 -= f2 / a2)) : d2 === "mirror" && (_2 = i2)), b2 = km(
        0,
        1,
        n3
      ) * a2;
    }
    y2 ? (this.delayState.value = l2[0], v2 = this.delayState) : v2 = _2.next(b2), o2 && !y2 && (v2.value = o2(v2.value));
    let {
      done: w2
    } = v2;
    y2 || s2 === null || (w2 = this.playbackSpeed >= 0 ? this.currentTime >= r2 : this.currentTime <= 0);
    const x2 = this.holdTime === null && (this.state === "finished" || this.state === "running" && w2);
    return x2 && h2 !== My && (v2.value = Fy(l2, this.options, m2, this.speed)), p2 && p2(v2.value), x2 && this.finish(), v2;
  }
  then(e2, t2) {
    return this.finished.then(e2, t2);
  }
  get duration() {
    return Vm(this.calculatedDuration);
  }
  get iterationDuration() {
    const {
      delay: e2 = 0
    } = this.options || {};
    return this.duration + Vm(e2);
  }
  get time() {
    return Vm(this.currentTime);
  }
  set time(e2) {
    e2 = Fm(e2), this.currentTime = e2, this.startTime === null || this.holdTime !== null || this.playbackSpeed === 0 ? this.holdTime = e2 : this.driver && (this.startTime = this.driver.now() - e2 / this.playbackSpeed), this.driver ? this.driver.start(!1) : (this.startTime = 0, this.state = "paused", this.holdTime = e2, this.tick(e2));
  }
  getGeneratorVelocity() {
    const e2 = this.currentTime;
    return e2 <= 0 ? this.options.velocity || 0 : this.generator.velocity ? this.generator.velocity(e2) : jy((e3) => this.generator.next(e3).value, e2, this.generator.next(e2).value);
  }
  get speed() {
    return this.playbackSpeed;
  }
  set speed(e2) {
    const t2 = this.playbackSpeed !== e2;
    t2 && this.driver && this.updateTime(pg.now()), this.playbackSpeed = e2, t2 && this.driver && (this.time = Vm(this.currentTime));
  }
  play() {
    if (this.isStopped) return;
    const {
      driver: e2 = ly,
      startTime: t2
    } = this.options;
    this.driver || (this.driver = e2((e3) => this.tick(e3))), this.options.onPlay?.();
    const n2 = this.driver.now();
    this.state === "finished" ? (this.updateFinished(), this.startTime = n2) : this.holdTime !== null ? this.startTime = n2 - this.holdTime : this.startTime || (this.startTime = t2 ?? n2), this.state === "finished" && this.speed < 0 && (this.startTime += this.calculatedDuration), this.holdTime = null, this.state = "running", this.driver.start();
  }
  pause() {
    this.state = "paused", this.updateTime(pg.now()), this.holdTime = this.currentTime;
  }
  complete() {
    this.state !== "running" && this.play(), this.state = "finished", this.holdTime = null;
  }
  finish() {
    this.notifyFinished(), this.teardown(), this.state = "finished", this.options.onComplete?.();
  }
  cancel() {
    this.holdTime = null, this.startTime = 0, this.tick(0), this.teardown(), this.options.onCancel?.();
  }
  teardown() {
    this.state = "idle", this.stopDriver(), this.startTime = this.holdTime = null;
  }
  stopDriver() {
    this.driver && (this.driver.stop(), this.driver = void 0);
  }
  sample(e2) {
    return this.startTime = 0, this.tick(e2, !0);
  }
  attachTimeline(e2) {
    return this.options.allowFlatten && (this.options.type = "keyframes", this.options.ease = "linear", this.initAnimation()), this.driver?.stop(), e2.observe(this);
  }
}, Wy = (e2) => 180 * e2 / Math.PI, Ky = (e2) => {
  const t2 = Wy(Math.atan2(e2[1], e2[0]));
  return Gy(t2);
}, Xy = {
  x: 4,
  y: 5,
  translateX: 4,
  translateY: 5,
  scaleX: 0,
  scaleY: 3,
  scale: (e2) => (Math.abs(e2[0]) + Math.abs(e2[3])) / 2,
  rotate: Ky,
  rotateZ: Ky,
  skewX: (e2) => Wy(Math.atan(e2[1])),
  skewY: (e2) => Wy(Math.atan(e2[2])),
  skew: (e2) => (Math.abs(e2[1]) + Math.abs(e2[2])) / 2
}, Gy = (e2) => ((e2 %= 360) < 0 && (e2 += 360), e2), qy = (e2) => Math.sqrt(e2[0] * e2[0] + e2[1] * e2[1]), Zy = (e2) => Math.sqrt(e2[4] * e2[4] + e2[5] * e2[5]), Yy = {
  x: 12,
  y: 13,
  z: 14,
  translateX: 12,
  translateY: 13,
  translateZ: 14,
  scaleX: qy,
  scaleY: Zy,
  scale: (e2) => (qy(e2) + Zy(e2)) / 2,
  rotateX: (e2) => Gy(Wy(Math.atan2(e2[6], e2[5]))),
  rotateY: (e2) => Gy(Wy(Math.atan2(-e2[2], e2[0]))),
  rotateZ: Ky,
  rotate: Ky,
  skewX: (e2) => Wy(Math.atan(e2[4])),
  skewY: (e2) => Wy(Math.atan(e2[1])),
  skew: (e2) => (Math.abs(e2[1]) + Math.abs(e2[4])) / 2
};
function Qy(e2) {
  return e2.includes("scale") ? 1 : 0;
}
function Jy(e2, t2) {
  if (!e2 || e2 === "none") return Qy(t2);
  const n2 = e2.match(/^matrix3d\(([-\d.e\s,]+)\)$/u);
  let r2, o2;
  if (n2) r2 = Yy, o2 = n2;
  else {
    const t3 = e2.match(/^matrix\(([-\d.e\s,]+)\)$/u);
    r2 = Xy, o2 = t3;
  }
  if (!o2) return Qy(t2);
  const i2 = r2[t2], a2 = o2[1].split(",").map(ev);
  return typeof i2 == "function" ? i2(a2) : a2[i2];
}
function ev(e2) {
  return parseFloat(e2.trim());
}
var tv = [
  "transformPerspective",
  "x",
  "y",
  "z",
  "translateX",
  "translateY",
  "translateZ",
  "scale",
  "scaleX",
  "scaleY",
  "rotate",
  "rotateX",
  "rotateY",
  "rotateZ",
  "skew",
  "skewX",
  "skewY"
], nv = /* @__PURE__ */ new Set([...tv, "pathRotation"]), rv = (e2) => e2 === wg || e2 === Ng, ov = /* @__PURE__ */ new Set(["x", "y", "z"]), iv = tv.filter((e2) => !ov.has(e2)), av = {
  width: ({
    x: e2
  }, {
    paddingLeft: t2 = "0",
    paddingRight: n2 = "0",
    boxSizing: r2
  }) => {
    const o2 = e2.max - e2.min;
    return r2 === "border-box" ? o2 : o2 - parseFloat(t2) - parseFloat(n2);
  },
  height: ({
    y: e2
  }, {
    paddingTop: t2 = "0",
    paddingBottom: n2 = "0",
    boxSizing: r2
  }) => {
    const o2 = e2.max - e2.min;
    return r2 === "border-box" ? o2 : o2 - parseFloat(t2) - parseFloat(n2);
  },
  top: (e2, {
    top: t2
  }) => parseFloat(t2),
  left: (e2, {
    left: t2
  }) => parseFloat(t2),
  bottom: ({
    y: e2
  }, {
    top: t2
  }) => parseFloat(t2) + (e2.max - e2.min),
  right: ({
    x: e2
  }, {
    left: t2
  }) => parseFloat(t2) + (e2.max - e2.min),
  x: (e2, {
    transform: t2
  }) => Jy(t2, "x"),
  y: (e2, {
    transform: t2
  }) => Jy(t2, "y")
};
av.translateX = av.x, av.translateY = av.y;
var sv = /* @__PURE__ */ new Set(), cv = !1, lv = !1, uv = !1;
function dv() {
  if (lv) {
    const e2 = Array.from(sv).filter((e3) => e3.needsMeasurement), t2 = new Set(e2.map((e3) => e3.element)), n2 = /* @__PURE__ */ new Map();
    t2.forEach((e3) => {
      const t3 = (function(e4) {
        const t4 = [];
        return iv.forEach((n3) => {
          const r2 = e4.getValue(n3);
          r2 !== void 0 && (t4.push([n3, r2.get()]), r2.set(n3.startsWith("scale") ? 1 : 0));
        }), t4;
      })(e3);
      t3.length && (n2.set(e3, t3), e3.render());
    }), e2.forEach((e3) => e3.measureInitialState()), t2.forEach((e3) => {
      e3.render();
      const t3 = n2.get(e3);
      t3 && t3.forEach(([t4, n3]) => {
        e3.getValue(t4)?.set(n3);
      });
    }), e2.forEach((e3) => e3.measureEndState()), e2.forEach((e3) => {
      e3.suspendedScrollY !== void 0 && window.scrollTo(0, e3.suspendedScrollY);
    });
  }
  lv = !1, cv = !1, sv.forEach((e2) => e2.complete(uv)), sv.clear();
}
function fv() {
  sv.forEach((e2) => {
    e2.readKeyframes(), e2.needsMeasurement && (lv = !0);
  });
}
var hv = class {
  constructor(e2, t2, n2, r2, o2, i2 = !1) {
    this.state = "pending", this.isAsync = !1, this.needsMeasurement = !1, this.unresolvedKeyframes = [...e2], this.onComplete = t2, this.name = n2, this.motionValue = r2, this.element = o2, this.isAsync = i2;
  }
  scheduleResolve() {
    this.state = "scheduled", this.isAsync ? (sv.add(this), cv || (cv = !0, lg.read(fv), lg.resolveKeyframes(dv))) : (this.readKeyframes(), this.complete());
  }
  readKeyframes() {
    const {
      unresolvedKeyframes: e2,
      name: t2,
      element: n2,
      motionValue: r2
    } = this;
    if (e2[0] === null) {
      const o2 = r2?.get(), i2 = e2[e2.length - 1];
      if (o2 !== void 0) e2[0] = o2;
      else if (n2 && t2) {
        const r3 = n2.readValue(t2, i2);
        r3 != null && (e2[0] = r3);
      }
      e2[0] === void 0 && (e2[0] = i2), r2 && o2 === void 0 && r2.set(e2[0]);
    }
    (function(e3) {
      for (let t3 = 1; t3 < e3.length; t3++) e3[t3] ?? (e3[t3] = e3[t3 - 1]);
    })(e2);
  }
  setFinalKeyframe() {
  }
  measureInitialState() {
  }
  renderEndStyles() {
  }
  measureEndState() {
  }
  complete(e2 = !1) {
    this.state = "complete", this.onComplete(this.unresolvedKeyframes, this.finalKeyframe, e2), sv.delete(this);
  }
  cancel() {
    this.state === "scheduled" && (sv.delete(this), this.state = "pending");
  }
  resume() {
    this.state === "pending" && this.scheduleResolve();
  }
};
function pv(e2, t2, n2) {
  ((e3) => e3.startsWith("--"))(t2) ? e2.style.setProperty(t2, n2) : e2.style[t2] = n2;
}
var mv = {};
function gv(e2, t2) {
  const n2 = Dm(e2);
  return () => mv[t2] ?? n2();
}
var yv = gv(() => window.ScrollTimeline !== void 0, "scrollTimeline"), vv = gv(() => {
  try {
    document.createElement("div").animate({
      opacity: 0
    }, {
      easing: "linear(0, 1)"
    });
  } catch {
    return !1;
  }
  return !0;
}, "linearEasing"), bv = ([e2, t2, n2, r2]) => `cubic-bezier(${e2}, ${t2}, ${n2}, ${r2})`, _v = {
  linear: "linear",
  ease: "ease",
  easeIn: "ease-in",
  easeOut: "ease-out",
  easeInOut: "ease-in-out",
  circIn: bv([0, 0.65, 0.55, 1]),
  circOut: bv([0.55, 0, 1, 0.45]),
  backIn: bv([0.31, 0.01, 0.66, -0.59]),
  backOut: bv([0.33, 1.53, 0.69, 0.99])
};
function wv(e2, t2) {
  return e2 ? typeof e2 == "function" ? vv() ? uy(e2, t2) : "ease-out" : rg(e2) ? bv(e2) : Array.isArray(
    e2
  ) ? e2.map((e3) => wv(e3, t2) || _v.easeOut) : _v[e2] : void 0;
}
function xv(e2, t2, n2, {
  delay: r2 = 0,
  duration: o2 = 300,
  repeat: i2 = 0,
  repeatType: a2 = "loop",
  ease: s2 = "easeOut",
  times: c2
} = {}, l2 = void 0) {
  const u2 = {
    [t2]: n2
  };
  c2 && (u2.offset = c2);
  const d2 = wv(s2, o2);
  Array.isArray(d2) && (u2.easing = d2);
  const f2 = {
    delay: r2,
    duration: o2,
    easing: Array.isArray(d2) ? "linear" : d2,
    fill: "both",
    iterations: i2 + 1,
    direction: a2 === "reverse" ? "alternate" : "normal"
  };
  return l2 && (f2.pseudoElement = l2), e2.animate(u2, f2);
}
function Ev(e2) {
  return typeof e2 == "function" && "applyToOptions" in e2;
}
var Cv = class extends By {
  constructor(e2) {
    if (super(), this.finishedTime = null, this.isStopped = !1, this.manualStartTime = null, !e2)
      return;
    const {
      element: t2,
      name: n2,
      keyframes: r2,
      pseudoElement: o2,
      allowFlatten: i2 = !1,
      finalKeyframe: a2,
      onComplete: s2
    } = e2;
    this.isPseudoElement = !!o2, this.allowFlatten = i2, this.options = e2, e2.type;
    const c2 = (function({
      type: e3,
      ...t3
    }) {
      return Ev(e3) && vv() ? e3.applyToOptions(t3) : (t3.duration ?? (t3.duration = 300), t3.ease ?? (t3.ease = "easeOut"), t3);
    })(e2);
    this.animation = xv(t2, n2, r2, c2, o2), c2.autoplay === !1 && this.animation.pause(), this.animation.onfinish = () => {
      if (this.finishedTime = this.time, !o2) {
        const e3 = Fy(r2, this.options, a2, this.speed);
        this.updateMotionValue && this.updateMotionValue(e3), pv(t2, n2, e3), this.animation.cancel();
      }
      s2?.(), this.notifyFinished();
    };
  }
  play() {
    this.isStopped || (this.manualStartTime = null, this.animation.play(), this.state === "finished" && this.updateFinished());
  }
  pause() {
    this.animation.pause();
  }
  complete() {
    this.animation.finish?.();
  }
  cancel() {
    try {
      this.animation.cancel();
    } catch {
    }
  }
  stop() {
    if (this.isStopped) return;
    this.isStopped = !0;
    const {
      state: e2
    } = this;
    e2 !== "idle" && e2 !== "finished" && (this.updateMotionValue ? this.updateMotionValue() : this.commitStyles(), this.isPseudoElement || this.cancel());
  }
  commitStyles() {
    const e2 = this.options?.element;
    !this.isPseudoElement && e2?.isConnected && this.animation.commitStyles?.();
  }
  get duration() {
    const e2 = this.animation.effect?.getComputedTiming?.().duration || 0;
    return Vm(Number(e2));
  }
  get iterationDuration() {
    const {
      delay: e2 = 0
    } = this.options || {};
    return this.duration + Vm(e2);
  }
  get time() {
    return Vm(Number(this.animation.currentTime) || 0);
  }
  set time(e2) {
    const t2 = this.finishedTime !== null;
    this.manualStartTime = null, this.finishedTime = null, this.animation.currentTime = Fm(e2), t2 && this.animation.pause();
  }
  get speed() {
    return this.animation.playbackRate;
  }
  set speed(e2) {
    e2 < 0 && (this.finishedTime = null), this.animation.playbackRate = e2;
  }
  get state() {
    return this.finishedTime !== null ? "finished" : this.animation.playState;
  }
  get startTime() {
    return this.manualStartTime ?? Number(this.animation.startTime);
  }
  set startTime(e2) {
    this.manualStartTime = this.animation.startTime = e2;
  }
  attachTimeline({
    timeline: e2,
    rangeStart: t2,
    rangeEnd: n2,
    observe: r2
  }) {
    return this.allowFlatten && this.animation.effect?.updateTiming({
      easing: "linear"
    }), this.animation.onfinish = null, e2 && yv() ? (this.animation.timeline = e2, t2 && (this.animation.rangeStart = t2), n2 && (this.animation.rangeEnd = n2), Nm) : r2(this);
  }
}, Sv = {
  anticipate: qm,
  backInOut: Gm,
  circInOut: Qm
};
function Rv(e2) {
  typeof e2.ease == "string" && e2.ease in Sv && (e2.ease = Sv[e2.ease]);
}
var kv = class extends Cv {
  constructor(e2) {
    Rv(e2), zy(e2), super(e2), e2.startTime !== void 0 && e2.autoplay !== !1 && (this.startTime = e2.startTime), this.options = e2;
  }
  updateMotionValue(e2) {
    const {
      motionValue: t2,
      onUpdate: n2,
      onComplete: r2,
      element: o2,
      ...i2
    } = this.options;
    if (!t2) return;
    if (e2 !== void 0) return void t2.set(e2);
    const a2 = new Hy({
      ...i2,
      autoplay: !1
    }), s2 = Math.max(10, pg.now() - this.startTime), c2 = km(0, 10, s2 - 10), l2 = a2.sample(s2).value, {
      name: u2
    } = this.options;
    o2 && u2 && pv(o2, u2, l2), t2.setWithVelocity(a2.sample(Math.max(0, s2 - c2)).value, l2, c2), a2.stop();
  }
}, Av = (e2, t2) => t2 !== "zIndex" && (!(typeof e2 != "number" && !Array.isArray(e2)) || !(typeof e2 != "string" || !Gg.test(e2) && e2 !== "0" || e2.startsWith("url(")));
function Pv(e2) {
  e2.duration = 0, e2.type = "keyframes";
}
var Ov = /* @__PURE__ */ new Set(["opacity", "clipPath", "filter", "transform", "backgroundColor"]), Tv = /^(?:oklch|oklab|lab|lch|color|color-mix|light-dark)\(/, jv = /* @__PURE__ */ new Set([
  "color",
  "backgroundColor",
  "outlineColor",
  "fill",
  "stroke",
  "borderColor",
  "borderTopColor",
  "borderRightColor",
  "borderBottomColor",
  "borderLeftColor"
]), Mv = Dm(() => Object.hasOwnProperty.call(Element.prototype, "animate"));
function Dv(e2) {
  const {
    motionValue: t2,
    name: n2,
    repeatDelay: r2,
    repeatType: o2,
    damping: i2,
    type: a2,
    keyframes: s2
  } = e2, c2 = t2?.owner?.current;
  if (!(c2 instanceof HTMLElement || c2 instanceof SVGElement)) return !1;
  const {
    onUpdate: l2,
    transformTemplate: u2
  } = t2.owner.getProps();
  return Mv() && n2 && (Ov.has(n2) || jv.has(n2) && (function(e3) {
    for (let t3 = 0; t3 < e3.length; t3++)
      if (typeof e3[t3] == "string" && Tv.test(e3[t3])) return !0;
    return !1;
  })(s2)) && (n2 !== "transform" || !u2) && !l2 && !r2 && o2 !== "mirror" && i2 !== 0 && a2 !== "inertia";
}
var Nv = class extends By {
  constructor({
    autoplay: e2 = !0,
    delay: t2 = 0,
    type: n2 = "keyframes",
    repeat: r2 = 0,
    repeatDelay: o2 = 0,
    repeatType: i2 = "loop",
    keyframes: a2,
    name: s2,
    motionValue: c2,
    element: l2,
    ...u2
  }) {
    super(), this.stop = () => {
      this._animation && (this._animation.stop(), this.stopTimeline?.()), this.keyframeResolver?.cancel();
    }, this.createdAt = pg.now();
    const d2 = {
      autoplay: e2,
      delay: t2,
      type: n2,
      repeat: r2,
      repeatDelay: o2,
      repeatType: i2,
      name: s2,
      motionValue: c2,
      element: l2,
      ...u2
    }, f2 = l2?.KeyframeResolver || hv;
    this.keyframeResolver = new f2(
      a2,
      (e3, t3, n3) => this.onKeyframesResolved(e3, t3, d2, !n3),
      s2,
      c2,
      l2
    ), this.keyframeResolver?.scheduleResolve();
  }
  onKeyframesResolved(e2, t2, n2, r2) {
    this.keyframeResolver = void 0;
    const {
      name: o2,
      type: i2,
      velocity: a2,
      delay: s2,
      isHandoff: c2,
      onUpdate: l2
    } = n2;
    this.resolvedAt = pg.now();
    let u2 = !0;
    (function(e3, t3, n3, r3) {
      const o3 = e3[0];
      if (o3 === null) return !1;
      if (t3 === "display" || t3 === "visibility") return !0;
      const i3 = e3[e3.length - 1], a3 = Av(o3, t3), s3 = Av(i3, t3);
      return !(!a3 || !s3) && ((function(e4) {
        const t4 = e4[0];
        if (e4.length === 1) return !0;
        for (let n4 = 0; n4 < e4.length; n4++)
          if (e4[n4] !== t4) return !0;
      })(e3) || (n3 === "spring" || Ev(n3)) && r3);
    })(e2, o2, i2, a2) || (u2 = !1, !Om.instantAnimations && s2 || l2?.(Fy(e2, n2, t2)), e2[0] = e2[e2.length - 1], Pv(n2), n2.repeat = 0);
    const d2 = {
      startTime: r2 ? this.resolvedAt && this.resolvedAt - this.createdAt > 40 ? this.resolvedAt : this.createdAt : void 0,
      finalKeyframe: t2,
      ...n2,
      keyframes: e2
    }, f2 = u2 && !c2 && Dv(d2), h2 = d2.motionValue?.owner?.current;
    let p2;
    if (f2) try {
      p2 = new kv({
        ...d2,
        element: h2
      });
    } catch {
      p2 = new Hy(d2);
    }
    else p2 = new Hy(d2);
    p2.finished.then(() => {
      this.notifyFinished();
    }).catch(Nm), this.pendingTimeline && (this.stopTimeline = p2.attachTimeline(this.pendingTimeline), this.pendingTimeline = void 0), this._animation = p2;
  }
  get finished() {
    return this._animation ? this.animation.finished : this._finished;
  }
  then(e2, t2) {
    return this.finished.finally(e2).then(() => {
    });
  }
  get animation() {
    return this._animation || (this.keyframeResolver?.resume(), uv = !0, fv(), dv(), uv = !1), this._animation;
  }
  get duration() {
    return this.animation.duration;
  }
  get iterationDuration() {
    return this.animation.iterationDuration;
  }
  get time() {
    return this.animation.time;
  }
  set time(e2) {
    this.animation.time = e2;
  }
  get speed() {
    return this.animation.speed;
  }
  get state() {
    return this.animation.state;
  }
  set speed(e2) {
    this.animation.speed = e2;
  }
  get startTime() {
    return this.animation.startTime;
  }
  attachTimeline(e2) {
    return this._animation ? this.stopTimeline = this.animation.attachTimeline(e2) : this.pendingTimeline = e2, () => this.stop();
  }
  play() {
    this.animation.play();
  }
  pause() {
    this.animation.pause();
  }
  complete() {
    this.animation.complete();
  }
  cancel() {
    this._animation && this.animation.cancel(), this.keyframeResolver?.cancel();
  }
};
function Lv(e2, t2, n2, r2 = 0, o2 = 1) {
  const i2 = Array.from(e2).sort((e3, t3) => e3.sortNodePosition(t3)).indexOf(t2), a2 = e2.size, s2 = (a2 - 1) * r2;
  return typeof n2 == "function" ? n2(i2, a2) : o2 === 1 ? i2 * r2 : s2 - i2 * r2;
}
var Iv = {
  current: void 0
}, $v = class {
  constructor(e2, t2 = {}) {
    this.canTrackVelocity = null, this.events = {}, this.updateAndNotify = (e3) => {
      const t3 = pg.now();
      if (this.updatedAt !== t3 && this.setPrevFrameValue(), this.prev = this.current, this.setCurrent(e3), this.current !== this.prev && (this.events.change?.notify(this.current), this.dependents))
        for (const n2 of this.dependents) n2.dirty();
    }, this.hasAnimated = !1, this.setCurrent(e2), this.owner = t2.owner;
  }
  setCurrent(e2) {
    var t2;
    this.current = e2, this.updatedAt = pg.now(), this.canTrackVelocity === null && e2 !== void 0 && (this.canTrackVelocity = (t2 = this.current, !isNaN(parseFloat(t2))));
  }
  setPrevFrameValue(e2 = this.current) {
    this.prevFrameValue = e2, this.prevUpdatedAt = this.updatedAt;
  }
  onChange(e2) {
    return this.on("change", e2);
  }
  on(e2, t2) {
    this.events[e2] || (this.events[e2] = new $m());
    const n2 = this.events[e2].add(t2);
    return e2 === "change" ? () => {
      n2(), lg.read(() => {
        this.events.change.getSize() || this.stop();
      });
    } : n2;
  }
  clearListeners() {
    for (const e2 in this.events) this.events[e2].clear();
  }
  attach(e2, t2) {
    this.passiveEffect = e2, this.stopPassiveEffect = t2;
  }
  set(e2) {
    this.passiveEffect ? this.passiveEffect(e2, this.updateAndNotify) : this.updateAndNotify(e2);
  }
  setWithVelocity(e2, t2, n2) {
    this.set(t2), this.prev = void 0, this.prevFrameValue = e2, this.prevUpdatedAt = this.updatedAt - n2;
  }
  jump(e2, t2 = !0) {
    this.updateAndNotify(e2), this.prev = e2, this.prevUpdatedAt = this.prevFrameValue = void 0, t2 && this.stop(), this.stopPassiveEffect && this.stopPassiveEffect();
  }
  dirty() {
    this.events.change?.notify(this.current);
  }
  addDependent(e2) {
    this.dependents || (this.dependents = /* @__PURE__ */ new Set()), this.dependents.add(e2);
  }
  removeDependent(e2) {
    this.dependents && this.dependents.delete(e2);
  }
  get() {
    return Iv.current && Iv.current.push(this), this.current;
  }
  getPrevious() {
    return this.prev;
  }
  getVelocity() {
    const e2 = pg.now();
    if (!this.canTrackVelocity || this.prevFrameValue === void 0 || e2 - this.updatedAt > 30)
      return 0;
    const t2 = Math.min(this.updatedAt - this.prevUpdatedAt, 30);
    return zm(parseFloat(this.current) - parseFloat(this.prevFrameValue), t2);
  }
  start(e2) {
    return this.stop(), new Promise((t2) => {
      this.hasAnimated = !0, this.animation = e2(t2), this.events.animationStart && this.events.animationStart.notify();
    }).then(() => {
      this.events.animationComplete && this.events.animationComplete.notify(), this.clearAnimation();
    });
  }
  stop() {
    this.animation && (this.animation.stop(), this.events.animationCancel && this.events.animationCancel.notify()), this.clearAnimation();
  }
  isAnimating() {
    return !!this.animation;
  }
  clearAnimation() {
    delete this.animation;
  }
  destroy() {
    this.dependents?.clear(), this.events.destroy?.notify(), this.clearListeners(), this.stop(), this.stopPassiveEffect && this.stopPassiveEffect();
  }
};
function Fv(e2, t2) {
  return new $v(e2, t2);
}
function Vv(e2, t2) {
  if (e2?.inherit && t2) {
    const {
      inherit: n2,
      ...r2
    } = e2;
    return {
      ...t2,
      ...r2
    };
  }
  return e2;
}
function zv(e2, t2) {
  const n2 = e2?.[t2] ?? e2?.default ?? e2;
  return n2 !== e2 ? Vv(n2, e2) : n2;
}
var Bv = {
  type: "spring",
  stiffness: 500,
  damping: 25,
  restSpeed: 10
}, Uv = {
  type: "keyframes",
  duration: 0.8
}, Hv = {
  type: "keyframes",
  ease: [0.25, 0.1, 0.35, 1],
  duration: 0.3
}, Wv = (e2, {
  keyframes: t2
}) => t2.length > 2 ? Uv : nv.has(e2) ? e2.startsWith("scale") ? {
  type: "spring",
  stiffness: 550,
  damping: t2[1] === 0 ? 2 * Math.sqrt(550) : 30,
  restSpeed: 10
} : Bv : Hv, Kv = /* @__PURE__ */ new Set([
  "when",
  "delay",
  "delayChildren",
  "staggerChildren",
  "staggerDirection",
  "repeat",
  "repeatType",
  "repeatDelay",
  "from",
  "elapsed"
]), Xv = (e2, t2, n2, r2 = {}, o2, i2) => (a2) => {
  const s2 = zv(r2, e2) || {}, c2 = s2.delay || r2.delay || 0;
  let {
    elapsed: l2 = 0
  } = r2;
  l2 -= Fm(c2);
  const u2 = {
    keyframes: Array.isArray(n2) ? n2 : [null, n2],
    ease: "easeOut",
    velocity: t2.getVelocity(),
    ...s2,
    delay: -l2,
    onUpdate: (e3) => {
      t2.set(e3), s2.onUpdate && s2.onUpdate(e3);
    },
    onComplete: () => {
      a2(), s2.onComplete && s2.onComplete();
    },
    name: e2,
    motionValue: t2,
    element: i2 ? void 0 : o2
  };
  (function(e3) {
    for (const t3 in e3)
      if (!Kv.has(t3)) return !0;
    return !1;
  })(s2) || Object.assign(u2, Wv(e2, u2)), u2.duration && (u2.duration = Fm(u2.duration)), u2.repeatDelay && (u2.repeatDelay = Fm(u2.repeatDelay)), u2.from !== void 0 && (u2.keyframes[0] = u2.from);
  let d2 = !1;
  if ((u2.type === !1 || u2.duration === 0 && !u2.repeatDelay) && (Pv(u2), u2.delay === 0 && (d2 = !0)), (Om.instantAnimations || Om.skipAnimations || o2?.shouldSkipAnimations || s2.skipAnimations) && (d2 = !0, Pv(u2), u2.delay = 0), u2.allowFlatten = !s2.type && !s2.ease, d2 && !i2 && t2.get() !== void 0) {
    const e3 = Fy(u2.keyframes, s2);
    if (e3 !== void 0) return void lg.update(() => {
      u2.onUpdate(e3), u2.onComplete();
    });
  }
  return s2.isSync ? new Hy(u2) : new Nv(u2);
}, Gv = /^var\(--(?:([\w-]+)|([\w-]+), ?([a-zA-Z\d ()%#.,-]+))\)/u;
function qv(e2, t2, n2 = 1) {
  const [r2, o2] = (function(e3) {
    const t3 = Gv.exec(e3);
    if (!t3) return [,];
    const [, n3, r3, o3] = t3;
    return [`--${n3 ?? r3}`, o3];
  })(e2);
  if (!r2) return;
  const i2 = window.getComputedStyle(t2).getPropertyValue(r2);
  if (i2) {
    const e3 = i2.trim();
    return Tm(e3) ? parseFloat(e3) : e3;
  }
  return vg(o2) ? qv(o2, t2, n2 + 1) : o2;
}
function Zv(e2) {
  const t2 = [{}, {}];
  return e2?.values.forEach((e3, n2) => {
    t2[0][n2] = e3.get(), t2[1][n2] = e3.getVelocity();
  }), t2;
}
function Yv(e2, t2, n2, r2) {
  if (typeof t2 == "function") {
    const [o2, i2] = Zv(r2);
    t2 = t2(n2 !== void 0 ? n2 : e2.custom, o2, i2);
  }
  if (typeof t2 == "string" && (t2 = e2.variants && e2.variants[t2]), typeof t2 == "function") {
    const [o2, i2] = Zv(r2);
    t2 = t2(n2 !== void 0 ? n2 : e2.custom, o2, i2);
  }
  return t2;
}
function Qv(e2, t2, n2) {
  const r2 = e2.getProps();
  return Yv(r2, t2, n2 !== void 0 ? n2 : r2.custom, e2);
}
var Jv = /* @__PURE__ */ new Set(["width", "height", "top", "left", "right", "bottom", ...tv]), eb = (e2) => Array.isArray(e2);
function tb(e2, t2, n2) {
  e2.hasValue(t2) ? e2.getValue(t2).set(n2) : e2.addValue(t2, Fv(n2));
}
function nb(e2) {
  return eb(e2) ? e2[e2.length - 1] || 0 : e2;
}
var rb = (e2) => !!(e2 && e2.getVelocity);
function ob(e2, t2) {
  const n2 = e2.getValue("willChange");
  if (r2 = n2, !!(rb(r2) && r2.add)) return n2.add(t2);
  if (!n2 && Om.WillChange) {
    const n3 = new Om.WillChange("auto");
    e2.addValue("willChange", n3), n3.add(t2);
  }
  var r2;
}
function ib(e2) {
  return e2.replace(/([A-Z])/g, (e3) => `-${e3.toLowerCase()}`);
}
var ab = "data-" + ib("framerAppearId");
function sb(e2) {
  return e2.props[ab];
}
function cb({
  protectedKeys: e2,
  needsAnimating: t2
}, n2) {
  const r2 = e2.hasOwnProperty(n2) && t2[n2] !== !0;
  return t2[n2] = !1, r2;
}
function lb(e2, t2, {
  delay: n2 = 0,
  transitionOverride: r2,
  type: o2
} = {}) {
  let {
    transition: i2,
    transitionEnd: a2,
    ...s2
  } = t2;
  const c2 = e2.getDefaultTransition();
  i2 = i2 ? Vv(i2, c2) : c2;
  const l2 = i2?.reduceMotion, u2 = i2?.skipAnimations;
  r2 && (i2 = r2);
  const d2 = [], f2 = o2 && e2.animationState && e2.animationState.getState()[o2], h2 = i2?.path;
  h2 && h2.animateVisualElement(e2, s2, i2, n2, d2);
  for (const p2 in s2) {
    const t3 = e2.getValue(p2, e2.latestValues[p2] ?? null), r3 = s2[p2];
    if (r3 === void 0 || f2 && cb(f2, p2)) continue;
    const o3 = {
      delay: n2,
      ...zv(i2 || {}, p2)
    };
    u2 && (o3.skipAnimations = !0);
    const a3 = t3.get();
    if (a3 !== void 0 && !t3.isAnimating() && !Array.isArray(r3) && r3 === a3 && !o3.velocity) {
      lg.update(() => t3.set(r3));
      continue;
    }
    let c3 = !1;
    if (window.MotionHandoffAnimation) {
      const t4 = sb(e2);
      if (t4) {
        const e3 = window.MotionHandoffAnimation(t4, p2, lg);
        e3 !== null && (o3.startTime = e3, c3 = !0);
      }
    }
    ob(e2, p2);
    const h3 = l2 ?? e2.shouldReduceMotion;
    t3.start(Xv(p2, t3, r3, h3 && Jv.has(p2) ? {
      type: !1
    } : o3, e2, c3));
    const m2 = t3.animation;
    m2 && d2.push(m2);
  }
  if (a2) {
    const t3 = () => lg.update(() => {
      a2 && (function(e3, t4) {
        let {
          transitionEnd: n3 = {},
          transition: r3 = {},
          ...o3
        } = Qv(e3, t4) || {};
        o3 = {
          ...o3,
          ...n3
        };
        for (const i3 in o3) tb(e3, i3, nb(o3[i3]));
      })(e2, a2);
    });
    d2.length ? Promise.all(d2).then(t3) : t3();
  }
  return d2;
}
function ub(e2, t2, n2 = {}) {
  const r2 = Qv(e2, t2, n2.type === "exit" ? e2.presenceContext?.custom : void 0);
  let {
    transition: o2 = e2.getDefaultTransition() || {}
  } = r2 || {};
  n2.transitionOverride && (o2 = n2.transitionOverride);
  const i2 = r2 ? () => Promise.all(lb(e2, r2, n2)) : () => Promise.resolve(), a2 = e2.variantChildren && e2.variantChildren.size ? (r3 = 0) => {
    const {
      delayChildren: i3 = 0,
      staggerChildren: a3,
      staggerDirection: s3
    } = o2;
    return (function(e3, t3, n3 = 0, r4 = 0, o3 = 0, i4 = 1, a4) {
      const s4 = [];
      for (const c2 of e3.variantChildren) c2.notify("AnimationStart", t3), s4.push(ub(c2, t3, {
        ...a4,
        delay: n3 + (typeof r4 == "function" ? 0 : r4) + Lv(e3.variantChildren, c2, r4, o3, i4)
      }).then(() => c2.notify("AnimationComplete", t3)));
      return Promise.all(s4);
    })(e2, t2, r3, i3, a3, s3, n2);
  } : () => Promise.resolve(), {
    when: s2
  } = o2;
  if (s2) {
    const [e3, t3] = s2 === "beforeChildren" ? [i2, a2] : [a2, i2];
    return e3().then(() => t3());
  }
  return Promise.all([i2(), a2(n2.delay)]);
}
var db = (e2) => (t2) => t2.test(e2), fb = [wg, Ng, Dg, Mg, Ig, Lg, {
  test: (e2) => e2 === "auto",
  parse: (e2) => e2
}], hb = (e2) => fb.find(db(e2));
function pb(e2) {
  return typeof e2 == "number" ? e2 === 0 : e2 === null || e2 === "none" || e2 === "0" || Mm(e2);
}
var mb = /* @__PURE__ */ new Set(["brightness", "contrast", "saturate", "opacity"]);
function gb(e2) {
  const [t2, n2] = e2.slice(0, -1).split("(");
  if (t2 === "drop-shadow") return e2;
  const [r2] = n2.match(Sg) || [];
  if (!r2) return e2;
  const o2 = n2.replace(r2, "");
  let i2 = mb.has(t2) ? 1 : 0;
  return r2 !== n2 && (i2 *= 100), t2 + "(" + i2 + o2 + ")";
}
var yb = /\b([a-z-]*)\(.*?\)/gu, vb = {
  ...Gg,
  getAnimatableNone: (e2) => {
    const t2 = e2.match(yb);
    return t2 ? t2.map(gb).join(" ") : e2;
  }
}, bb = {
  ...Gg,
  getAnimatableNone: (e2) => {
    const t2 = Gg.parse(e2);
    return Gg.createTransformer(e2)(t2.map((e3) => typeof e3 == "number" ? 0 : typeof e3 == "object" ? {
      ...e3,
      alpha: 1
    } : e3));
  }
}, _b = {
  ...wg,
  transform: Math.round
}, wb = {
  borderWidth: Ng,
  borderTopWidth: Ng,
  borderRightWidth: Ng,
  borderBottomWidth: Ng,
  borderLeftWidth: Ng,
  borderRadius: Ng,
  borderTopLeftRadius: Ng,
  borderTopRightRadius: Ng,
  borderBottomRightRadius: Ng,
  borderBottomLeftRadius: Ng,
  width: Ng,
  maxWidth: Ng,
  height: Ng,
  maxHeight: Ng,
  top: Ng,
  right: Ng,
  bottom: Ng,
  left: Ng,
  inset: Ng,
  insetBlock: Ng,
  insetBlockStart: Ng,
  insetBlockEnd: Ng,
  insetInline: Ng,
  insetInlineStart: Ng,
  insetInlineEnd: Ng,
  padding: Ng,
  paddingTop: Ng,
  paddingRight: Ng,
  paddingBottom: Ng,
  paddingLeft: Ng,
  paddingBlock: Ng,
  paddingBlockStart: Ng,
  paddingBlockEnd: Ng,
  paddingInline: Ng,
  paddingInlineStart: Ng,
  paddingInlineEnd: Ng,
  margin: Ng,
  marginTop: Ng,
  marginRight: Ng,
  marginBottom: Ng,
  marginLeft: Ng,
  marginBlock: Ng,
  marginBlockStart: Ng,
  marginBlockEnd: Ng,
  marginInline: Ng,
  marginInlineStart: Ng,
  marginInlineEnd: Ng,
  fontSize: Ng,
  backgroundPositionX: Ng,
  backgroundPositionY: Ng,
  rotate: Mg,
  pathRotation: Mg,
  rotateX: Mg,
  rotateY: Mg,
  rotateZ: Mg,
  scale: Eg,
  scaleX: Eg,
  scaleY: Eg,
  scaleZ: Eg,
  skew: Mg,
  skewX: Mg,
  skewY: Mg,
  distance: Ng,
  translateX: Ng,
  translateY: Ng,
  translateZ: Ng,
  x: Ng,
  y: Ng,
  z: Ng,
  perspective: Ng,
  transformPerspective: Ng,
  opacity: xg,
  originX: $g,
  originY: $g,
  originZ: Ng,
  zIndex: _b,
  fillOpacity: xg,
  strokeOpacity: xg,
  numOctaves: _b
}, xb = {
  ...wb,
  color: Vg,
  backgroundColor: Vg,
  outlineColor: Vg,
  fill: Vg,
  stroke: Vg,
  borderColor: Vg,
  borderTopColor: Vg,
  borderRightColor: Vg,
  borderBottomColor: Vg,
  borderLeftColor: Vg,
  filter: vb,
  WebkitFilter: vb,
  mask: bb,
  WebkitMask: bb
}, Eb = (e2) => xb[e2], Cb = /* @__PURE__ */ new Set([vb, bb]);
function Sb(e2, t2) {
  let n2 = Eb(e2);
  return Cb.has(n2) || (n2 = Gg), n2.getAnimatableNone ? n2.getAnimatableNone(t2) : void 0;
}
var Rb = /* @__PURE__ */ new Set(["auto", "none", "0"]), kb = class extends hv {
  constructor(e2, t2, n2, r2, o2) {
    super(e2, t2, n2, r2, o2, !0);
  }
  readKeyframes() {
    const {
      unresolvedKeyframes: e2,
      element: t2,
      name: n2
    } = this;
    if (!t2 || !t2.current) return;
    super.readKeyframes();
    for (let s2 = 0; s2 < e2.length; s2++) {
      let n3 = e2[s2];
      if (typeof n3 == "string" && (n3 = n3.trim(), vg(n3))) {
        const r3 = qv(n3, t2.current);
        r3 !== void 0 && (e2[s2] = r3), s2 === e2.length - 1 && (this.finalKeyframe = n3);
      }
    }
    if (this.resolveNoneKeyframes(), !Jv.has(n2) || e2.length !== 2) return;
    const [r2, o2] = e2, i2 = hb(r2), a2 = hb(o2);
    if (_g(r2) !== _g(o2) && av[n2]) this.needsMeasurement = !0;
    else if (i2 !== a2)
      if (rv(i2) && rv(a2))
        for (let s2 = 0; s2 < e2.length; s2++) {
          const t3 = e2[s2];
          typeof t3 == "string" && (e2[s2] = parseFloat(t3));
        }
      else av[n2] && (this.needsMeasurement = !0);
  }
  resolveNoneKeyframes() {
    const {
      unresolvedKeyframes: e2,
      name: t2
    } = this, n2 = [];
    for (let r2 = 0; r2 < e2.length; r2++) (e2[r2] === null || pb(e2[r2])) && n2.push(r2);
    n2.length && (function(e3, t3, n3) {
      let r2, o2 = 0;
      for (; o2 < e3.length && !r2; ) {
        const t4 = e3[o2];
        typeof t4 == "string" && !Rb.has(t4) && Wg(t4).values.length && (r2 = e3[o2]), o2++;
      }
      if (r2 && n3)
        for (const i2 of t3) e3[i2] = Sb(n3, r2);
    })(e2, n2, t2);
  }
  measureInitialState() {
    const {
      element: e2,
      unresolvedKeyframes: t2,
      name: n2
    } = this;
    if (!e2 || !e2.current) return;
    n2 === "height" && (this.suspendedScrollY = window.pageYOffset), this.measuredOrigin = av[n2](
      e2.measureViewportBox(),
      window.getComputedStyle(e2.current)
    ), t2[0] = this.measuredOrigin;
    const r2 = t2[t2.length - 1];
    r2 !== void 0 && e2.getValue(n2, r2).jump(r2, !1);
  }
  measureEndState() {
    const {
      element: e2,
      name: t2,
      unresolvedKeyframes: n2
    } = this;
    if (!e2 || !e2.current) return;
    const r2 = e2.getValue(t2);
    r2 && r2.jump(this.measuredOrigin, !1);
    const o2 = n2.length - 1, i2 = n2[o2];
    n2[o2] = av[t2](e2.measureViewportBox(), window.getComputedStyle(e2.current)), i2 !== null && this.finalKeyframe === void 0 && (this.finalKeyframe = i2), this.removedTransforms?.length && this.removedTransforms.forEach(([t3, n3]) => {
      e2.getValue(t3).set(n3);
    }), this.resolveNoneKeyframes();
  }
}, Ab = [
  "borderTopLeftRadius",
  "borderTopRightRadius",
  "borderBottomRightRadius",
  "borderBottomLeftRadius"
];
function Pb(e2, t2, n2) {
  if (e2 == null) return [];
  if (e2 instanceof EventTarget) return [e2];
  if (typeof e2 == "string") {
    let r2 = document;
    t2 && (r2 = t2.current);
    const o2 = n2?.[e2] ?? r2.querySelectorAll(e2);
    return o2 ? Array.from(o2) : [];
  }
  return Array.from(e2).filter((e3) => e3 != null);
}
var Ob = (e2, t2) => t2 && typeof e2 == "number" ? t2.transform(e2) : e2;
function Tb(e2) {
  return jm(e2) && "offsetHeight" in e2 && !("ownerSVGElement" in e2);
}
var {
  schedule: jb,
  cancel: Mb
} = sg(queueMicrotask, !1), Db = {
  x: !1,
  y: !1
};
function Nb() {
  return Db.x || Db.y;
}
function Lb(e2, t2) {
  const n2 = Pb(e2), r2 = new AbortController();
  return [n2, {
    passive: !0,
    ...t2,
    signal: r2.signal
  }, () => r2.abort()];
}
function Ib(e2, t2, n2 = {}) {
  const [r2, o2, i2] = Lb(e2, n2);
  return r2.forEach((e3) => {
    let n3, r3 = !1, i3 = !1;
    const a2 = (t3) => {
      n3 && (n3(t3), n3 = void 0), e3.removeEventListener("pointerleave", c2);
    }, s2 = (e4) => {
      r3 = !1, window.removeEventListener("pointerup", s2), window.removeEventListener(
        "pointercancel",
        s2
      ), i3 && (i3 = !1, a2(e4));
    }, c2 = (e4) => {
      e4.pointerType !== "touch" && (r3 ? i3 = !0 : a2(e4));
    };
    e3.addEventListener("pointerenter", (r4) => {
      if (r4.pointerType === "touch" || Nb()) return;
      i3 = !1;
      const a3 = t2(e3, r4);
      typeof a3 == "function" && (n3 = a3, e3.addEventListener("pointerleave", c2, o2));
    }, o2), e3.addEventListener("pointerdown", () => {
      r3 = !0, window.addEventListener("pointerup", s2, o2), window.addEventListener(
        "pointercancel",
        s2,
        o2
      );
    }, o2);
  }), i2;
}
var $b = (e2, t2) => !!t2 && (e2 === t2 || $b(e2, t2.parentElement)), Fb = (e2) => e2.pointerType === "mouse" ? typeof e2.button != "number" || e2.button <= 0 : e2.isPrimary !== !1, Vb = /* @__PURE__ */ new Set(["BUTTON", "INPUT", "SELECT", "TEXTAREA", "A"]), zb = /* @__PURE__ */ new Set(["INPUT", "SELECT", "TEXTAREA"]), Bb = /* @__PURE__ */ new WeakSet();
function Ub(e2) {
  return (t2) => {
    t2.key === "Enter" && e2(t2);
  };
}
function Hb(e2, t2) {
  e2.dispatchEvent(new PointerEvent("pointer" + t2, {
    isPrimary: !0,
    bubbles: !0
  }));
}
function Wb(e2) {
  return Fb(e2) && !Nb();
}
var Kb = /* @__PURE__ */ new WeakSet();
function Xb(e2, t2, n2 = {}) {
  const [r2, o2, i2] = Lb(e2, n2), a2 = (e3) => {
    const r3 = e3.currentTarget;
    if (!Wb(e3) || Kb.has(e3)) return;
    Bb.add(r3), n2.stopPropagation && Kb.add(e3);
    const i3 = t2(r3, e3), a3 = {
      ...o2,
      capture: !0
    }, s2 = (e4, t3) => {
      window.removeEventListener("pointerup", c2, a3), window.removeEventListener(
        "pointercancel",
        l2,
        a3
      ), Bb.has(r3) && Bb.delete(r3), Wb(e4) && typeof i3 == "function" && i3(e4, {
        success: t3
      });
    }, c2 = (e4) => {
      s2(e4, r3 === window || r3 === document || n2.useGlobalTarget || $b(r3, e4.target));
    }, l2 = (e4) => {
      s2(e4, !1);
    };
    window.addEventListener("pointerup", c2, a3), window.addEventListener("pointercancel", l2, a3);
  };
  return r2.forEach((e3) => {
    var t3;
    (n2.useGlobalTarget ? window : e3).addEventListener("pointerdown", a2, o2), Tb(e3) && (e3.addEventListener("focus", (e4) => ((e5, t4) => {
      const n3 = e5.currentTarget;
      if (!n3) return;
      const r3 = Ub(() => {
        if (Bb.has(n3)) return;
        Hb(n3, "down");
        const e6 = Ub(() => {
          Hb(n3, "up");
        });
        n3.addEventListener("keyup", e6, t4), n3.addEventListener("blur", () => Hb(
          n3,
          "cancel"
        ), t4);
      });
      n3.addEventListener("keydown", r3, t4), n3.addEventListener("blur", () => n3.removeEventListener("keydown", r3), t4);
    })(e4, o2)), t3 = e3, Vb.has(t3.tagName) || t3.isContentEditable === !0 || e3.hasAttribute(
      "tabindex"
    ) || (e3.tabIndex = 0));
  }), i2;
}
function Gb(e2) {
  return jm(e2) && "ownerSVGElement" in e2;
}
var qb, Zb = /* @__PURE__ */ new WeakMap(), Yb = (e2, t2, n2) => (r2, o2) => o2 && o2[0] ? o2[0][e2 + "Size"] : Gb(r2) && "getBBox" in r2 ? r2.getBBox()[t2] : r2[n2], Qb = Yb("inline", "width", "offsetWidth"), Jb = Yb("block", "height", "offsetHeight");
function e_({
  target: e2,
  borderBoxSize: t2
}) {
  Zb.get(e2)?.forEach((n2) => {
    n2(e2, {
      get width() {
        return Qb(e2, t2);
      },
      get height() {
        return Jb(e2, t2);
      }
    });
  });
}
function t_(e2) {
  e2.forEach(e_);
}
function n_(e2, t2) {
  qb || typeof ResizeObserver < "u" && (qb = new ResizeObserver(t_));
  const n2 = Pb(e2);
  return n2.forEach((e3) => {
    let n3 = Zb.get(e3);
    n3 || (n3 = /* @__PURE__ */ new Set(), Zb.set(e3, n3)), n3.add(t2), qb?.observe(e3);
  }), () => {
    n2.forEach((e3) => {
      const n3 = Zb.get(e3);
      n3?.delete(t2), n3?.size || qb?.unobserve(e3);
    });
  };
}
var r_, o_ = /* @__PURE__ */ new Set();
function i_(e2) {
  return o_.add(e2), r_ || (r_ = () => {
    const e3 = {
      get width() {
        return window.innerWidth;
      },
      get height() {
        return window.innerHeight;
      }
    };
    o_.forEach((t2) => t2(e3));
  }, window.addEventListener("resize", r_)), () => {
    o_.delete(e2), o_.size || typeof r_ != "function" || (window.removeEventListener("resize", r_), r_ = void 0);
  };
}
function a_(e2, t2) {
  return typeof e2 == "function" ? i_(e2) : n_(e2, t2);
}
var s_ = {
  value: null,
  addProjectionMetrics: null
};
function c_(e2) {
  return Gb(e2) && e2.tagName === "svg";
}
var l_ = [...fb, Vg, Gg], u_ = () => ({
  x: {
    min: 0,
    max: 0
  },
  y: {
    min: 0,
    max: 0
  }
}), d_ = /* @__PURE__ */ new WeakMap();
function f_(e2) {
  return e2 !== null && typeof e2 == "object" && typeof e2.start == "function";
}
function h_(e2) {
  return typeof e2 == "string" || Array.isArray(e2);
}
var p_ = ["animate", "whileInView", "whileFocus", "whileHover", "whileTap", "whileDrag", "exit"], m_ = ["initial", ...p_];
function g_(e2) {
  return f_(e2.animate) || m_.some((t2) => h_(e2[t2]));
}
function y_(e2) {
  return !!(g_(e2) || e2.variants);
}
var v_ = {
  current: null
}, b_ = {
  current: !1
}, __ = typeof window < "u", w_ = [
  "AnimationStart",
  "AnimationComplete",
  "Update",
  "BeforeLayoutMeasure",
  "LayoutMeasure",
  "LayoutAnimationStart",
  "LayoutAnimationComplete"
], x_ = {};
function E_(e2) {
  x_ = e2;
}
var C_ = class {
  scrapeMotionValuesFromProps(e2, t2, n2) {
    return {};
  }
  constructor({
    parent: e2,
    props: t2,
    presenceContext: n2,
    reducedMotionConfig: r2,
    skipAnimations: o2,
    blockInitialAnimation: i2,
    visualState: a2
  }, s2 = {}) {
    this.current = null, this.children = /* @__PURE__ */ new Set(), this.isVariantNode = !1, this.isControllingVariants = !1, this.shouldReduceMotion = null, this.shouldSkipAnimations = !1, this.values = /* @__PURE__ */ new Map(), this.KeyframeResolver = hv, this.features = {}, this.valueSubscriptions = /* @__PURE__ */ new Map(), this.prevMotionValues = {}, this.hasBeenMounted = !1, this.events = {}, this.propEventSubscriptions = {}, this.notifyUpdate = () => this.notify(
      "Update",
      this.latestValues
    ), this.render = () => {
      this.current && (this.triggerBuild(), this.renderInstance(this.current, this.renderState, this.props.style, this.projection));
    }, this.renderScheduledAt = 0, this.scheduleRender = () => {
      const e3 = pg.now();
      this.renderScheduledAt < e3 && (this.renderScheduledAt = e3, lg.render(this.render, !1, !0));
    };
    const {
      latestValues: c2,
      renderState: l2
    } = a2;
    this.latestValues = c2, this.baseTarget = {
      ...c2
    }, this.initialValues = t2.initial ? {
      ...c2
    } : {}, this.renderState = l2, this.parent = e2, this.props = t2, this.presenceContext = n2, this.depth = e2 ? e2.depth + 1 : 0, this.reducedMotionConfig = r2, this.skipAnimationsConfig = o2, this.options = s2, this.blockInitialAnimation = !!i2, this.isControllingVariants = g_(t2), this.isVariantNode = y_(t2), this.isVariantNode && (this.variantChildren = /* @__PURE__ */ new Set()), this.manuallyAnimateOnMount = !!(e2 && e2.current);
    const {
      willChange: u2,
      ...d2
    } = this.scrapeMotionValuesFromProps(t2, {}, this);
    for (const f2 in d2) {
      const e3 = d2[f2];
      c2[f2] !== void 0 && rb(e3) && e3.set(c2[f2]);
    }
  }
  mount(e2) {
    if (this.hasBeenMounted)
      for (const t2 in this.initialValues) this.values.get(t2)?.jump(this.initialValues[t2]), this.latestValues[t2] = this.initialValues[t2];
    this.current = e2, d_.set(e2, this), this.projection && !this.projection.instance && this.projection.mount(e2), this.parent && this.isVariantNode && !this.isControllingVariants && (this.removeFromVariantTree = this.parent.addVariantChild(this)), this.values.forEach((e3, t2) => this.bindToMotionValue(t2, e3)), this.reducedMotionConfig === "never" ? this.shouldReduceMotion = !1 : this.reducedMotionConfig === "always" ? this.shouldReduceMotion = !0 : (b_.current || (function() {
      if (b_.current = !0, __)
        if (window.matchMedia) {
          const e3 = window.matchMedia("(prefers-reduced-motion)"), t2 = () => v_.current = e3.matches;
          e3.addEventListener("change", t2), t2();
        } else v_.current = !1;
    })(), this.shouldReduceMotion = v_.current), this.shouldSkipAnimations = this.skipAnimationsConfig ?? !1, this.parent?.addChild(this), this.update(this.props, this.presenceContext), this.hasBeenMounted = !0;
  }
  unmount() {
    this.projection && this.projection.unmount(), ug(this.notifyUpdate), ug(this.render), this.valueSubscriptions.forEach((e2) => e2()), this.valueSubscriptions.clear(), this.removeFromVariantTree && this.removeFromVariantTree(), this.parent?.removeChild(this);
    for (const e2 in this.events) this.events[e2].clear();
    for (const e2 in this.features) {
      const t2 = this.features[e2];
      t2 && (t2.unmount(), t2.isMounted = !1);
    }
    this.current = null;
  }
  addChild(e2) {
    this.children.add(e2), this.enteringChildren ?? (this.enteringChildren = /* @__PURE__ */ new Set()), this.enteringChildren.add(e2);
  }
  removeChild(e2) {
    this.children.delete(e2), this.enteringChildren && this.enteringChildren.delete(e2);
  }
  bindToMotionValue(e2, t2) {
    if (this.valueSubscriptions.has(e2) && this.valueSubscriptions.get(e2)(), t2.accelerate && Ov.has(e2) && this.current instanceof HTMLElement) {
      const {
        factory: n3,
        keyframes: r3,
        times: o3,
        ease: i2,
        duration: a2
      } = t2.accelerate, s2 = new Cv({
        element: this.current,
        name: e2,
        keyframes: r3,
        times: o3,
        ease: i2,
        duration: Fm(a2)
      }), c2 = n3(s2);
      return void this.valueSubscriptions.set(e2, () => {
        c2(), s2.cancel();
      });
    }
    const n2 = nv.has(e2);
    n2 && this.onBindTransform && this.onBindTransform();
    const r2 = t2.on("change", (t3) => {
      this.latestValues[e2] = t3, this.props.onUpdate && lg.preRender(this.notifyUpdate), n2 && this.projection && (this.projection.isTransformDirty = !0), this.scheduleRender();
    });
    let o2;
    typeof window < "u" && window.MotionCheckAppearSync && (o2 = window.MotionCheckAppearSync(this, e2, t2)), this.valueSubscriptions.set(e2, () => {
      r2(), o2 && o2();
    });
  }
  sortNodePosition(e2) {
    return this.current && this.sortInstanceNodePosition && this.type === e2.type ? this.sortInstanceNodePosition(this.current, e2.current) : 0;
  }
  updateFeatures() {
    let e2 = "animation";
    for (e2 in x_) {
      const t2 = x_[e2];
      if (!t2) continue;
      const {
        isEnabled: n2,
        Feature: r2
      } = t2;
      if (!this.features[e2] && r2 && n2(this.props) && (this.features[e2] = new r2(this)), this.features[e2]) {
        const t3 = this.features[e2];
        t3.isMounted ? t3.update() : (t3.mount(), t3.isMounted = !0);
      }
    }
  }
  triggerBuild() {
    this.build(this.renderState, this.latestValues, this.props);
  }
  measureViewportBox() {
    return this.current ? this.measureInstanceViewportBox(this.current, this.props) : {
      x: {
        min: 0,
        max: 0
      },
      y: {
        min: 0,
        max: 0
      }
    };
  }
  getStaticValue(e2) {
    return this.latestValues[e2];
  }
  setStaticValue(e2, t2) {
    this.latestValues[e2] = t2;
  }
  update(e2, t2) {
    (e2.transformTemplate || this.props.transformTemplate) && this.scheduleRender(), this.prevProps = this.props, this.props = e2, this.prevPresenceContext = this.presenceContext, this.presenceContext = t2;
    for (let n2 = 0; n2 < w_.length; n2++) {
      const t3 = w_[n2];
      this.propEventSubscriptions[t3] && (this.propEventSubscriptions[t3](), delete this.propEventSubscriptions[t3]);
      const r2 = e2["on" + t3];
      r2 && (this.propEventSubscriptions[t3] = this.on(t3, r2));
    }
    this.prevMotionValues = (function(e3, t3, n2) {
      for (const r2 in t3) {
        const o2 = t3[r2], i2 = n2[r2];
        if (rb(o2)) e3.addValue(r2, o2);
        else if (rb(i2)) e3.addValue(r2, Fv(o2, {
          owner: e3
        }));
        else if (i2 !== o2)
          if (e3.hasValue(r2)) {
            const t4 = e3.getValue(r2);
            t4.liveStyle === !0 ? t4.jump(o2) : t4.hasAnimated || t4.set(o2);
          } else {
            const t4 = e3.getStaticValue(r2);
            e3.addValue(r2, Fv(t4 !== void 0 ? t4 : o2, {
              owner: e3
            }));
          }
      }
      for (const r2 in n2) t3[r2] === void 0 && e3.removeValue(r2);
      return t3;
    })(this, this.scrapeMotionValuesFromProps(e2, this.prevProps || {}, this), this.prevMotionValues), this.handleChildMotionValue && this.handleChildMotionValue();
  }
  getProps() {
    return this.props;
  }
  getVariant(e2) {
    return this.props.variants ? this.props.variants[e2] : void 0;
  }
  getDefaultTransition() {
    return this.props.transition;
  }
  getTransformPagePoint() {
    return this.props.transformPagePoint;
  }
  getClosestVariantNode() {
    return this.isVariantNode ? this : this.parent ? this.parent.getClosestVariantNode() : void 0;
  }
  addVariantChild(e2) {
    const t2 = this.getClosestVariantNode();
    if (t2) return t2.variantChildren && t2.variantChildren.add(e2), () => t2.variantChildren.delete(
      e2
    );
  }
  addValue(e2, t2) {
    const n2 = this.values.get(e2);
    t2 !== n2 && (n2 && this.removeValue(e2), this.bindToMotionValue(e2, t2), this.values.set(e2, t2), this.latestValues[e2] = t2.get());
  }
  removeValue(e2) {
    this.values.delete(e2);
    const t2 = this.valueSubscriptions.get(e2);
    t2 && (t2(), this.valueSubscriptions.delete(e2)), delete this.latestValues[e2], this.removeValueFromRenderState(e2, this.renderState);
  }
  hasValue(e2) {
    return this.values.has(e2);
  }
  getValue(e2, t2) {
    if (this.props.values && this.props.values[e2]) return this.props.values[e2];
    let n2 = this.values.get(e2);
    return n2 === void 0 && t2 !== void 0 && (n2 = Fv(t2 === null ? void 0 : t2, {
      owner: this
    }), this.addValue(e2, n2)), n2;
  }
  readValue(e2, t2) {
    let n2 = this.latestValues[e2] === void 0 && this.current ? this.getBaseTargetFromProps(this.props, e2) ?? this.readValueFromInstance(this.current, e2, this.options) : this.latestValues[e2];
    var r2;
    return n2 != null && (typeof n2 == "string" && (Tm(n2) || Mm(n2)) ? n2 = parseFloat(n2) : (r2 = n2, !l_.find(db(r2)) && Gg.test(t2) && (n2 = Sb(e2, t2))), this.setBaseTarget(e2, rb(n2) ? n2.get() : n2)), rb(n2) ? n2.get() : n2;
  }
  setBaseTarget(e2, t2) {
    this.baseTarget[e2] = t2;
  }
  getBaseTarget(e2) {
    const {
      initial: t2
    } = this.props;
    let n2;
    if (typeof t2 == "string" || typeof t2 == "object") {
      const r3 = Yv(this.props, t2, this.presenceContext?.custom);
      r3 && (n2 = r3[e2]);
    }
    if (t2 && n2 !== void 0) return n2;
    const r2 = this.getBaseTargetFromProps(this.props, e2);
    return r2 === void 0 || rb(r2) ? this.initialValues[e2] !== void 0 && n2 === void 0 ? void 0 : this.baseTarget[e2] : r2;
  }
  on(e2, t2) {
    return this.events[e2] || (this.events[e2] = new $m()), this.events[e2].add(t2);
  }
  notify(e2, ...t2) {
    this.events[e2] && this.events[e2].notify(...t2);
  }
  scheduleRenderMicrotask() {
    jb.render(this.render);
  }
}, S_ = class extends C_ {
  constructor() {
    super(...arguments), this.KeyframeResolver = kb;
  }
  sortInstanceNodePosition(e2, t2) {
    return 2 & e2.compareDocumentPosition(t2) ? 1 : -1;
  }
  getBaseTargetFromProps(e2, t2) {
    const n2 = e2.style;
    return n2 ? n2[t2] : void 0;
  }
  removeValueFromRenderState(e2, {
    vars: t2,
    style: n2
  }) {
    delete t2[e2], delete n2[e2];
  }
  handleChildMotionValue() {
    this.childSubscription && (this.childSubscription(), delete this.childSubscription);
    const {
      children: e2
    } = this.props;
    rb(e2) && (this.childSubscription = e2.on("change", (e3) => {
      this.current && (this.current.textContent = `${e3}`);
    }));
  }
}, R_ = class {
  constructor(e2) {
    this.isMounted = !1, this.node = e2;
  }
  update() {
  }
};
function k_({
  top: e2,
  left: t2,
  right: n2,
  bottom: r2
}) {
  return {
    x: {
      min: t2,
      max: n2
    },
    y: {
      min: e2,
      max: r2
    }
  };
}
function A_(e2) {
  return e2 === void 0 || e2 === 1;
}
function P_({
  scale: e2,
  scaleX: t2,
  scaleY: n2
}) {
  return !A_(e2) || !A_(t2) || !A_(n2);
}
function O_(e2) {
  return P_(e2) || T_(e2) || e2.z || e2.rotate || e2.rotateX || e2.rotateY || e2.skewX || e2.skewY;
}
function T_(e2) {
  return j_(e2.x) || j_(e2.y);
}
function j_(e2) {
  return e2 && e2 !== "0%";
}
function M_(e2, t2, n2) {
  return n2 + t2 * (e2 - n2);
}
function D_(e2, t2, n2, r2, o2) {
  return o2 !== void 0 && (e2 = M_(e2, o2, r2)), M_(e2, n2, r2) + t2;
}
function N_(e2, t2 = 0, n2 = 1, r2, o2) {
  e2.min = D_(e2.min, t2, n2, r2, o2), e2.max = D_(e2.max, t2, n2, r2, o2);
}
function L_(e2, {
  x: t2,
  y: n2
}) {
  N_(e2.x, t2.translate, t2.scale, t2.originPoint), N_(e2.y, n2.translate, n2.scale, n2.originPoint);
}
var I_ = 0.999999999999, $_ = 1.0000000000001;
function F_(e2, t2) {
  e2.min += t2, e2.max += t2;
}
function V_(e2, t2, n2, r2, o2 = 0.5) {
  N_(e2, t2, n2, Yg(e2.min, e2.max, o2), r2);
}
function z_(e2, t2) {
  return typeof e2 == "string" ? parseFloat(e2) / 100 * (t2.max - t2.min) : e2;
}
function B_(e2, t2, n2) {
  const r2 = n2 ?? e2;
  V_(e2.x, z_(t2.x, r2.x), t2.scaleX, t2.scale, t2.originX), V_(e2.y, z_(t2.y, r2.y), t2.scaleY, t2.scale, t2.originY);
}
function U_(e2, t2) {
  return k_((function(e3, t3) {
    if (!t3) return e3;
    const n2 = t3({
      x: e3.left,
      y: e3.top
    }), r2 = t3({
      x: e3.right,
      y: e3.bottom
    });
    return {
      top: n2.y,
      left: n2.x,
      bottom: r2.y,
      right: r2.x
    };
  })(e2.getBoundingClientRect(), t2));
}
var H_ = {
  x: "translateX",
  y: "translateY",
  z: "translateZ",
  transformPerspective: "perspective"
}, W_ = tv.length;
function K_(e2, t2, n2) {
  const {
    style: r2,
    vars: o2,
    transformOrigin: i2
  } = e2;
  let a2 = !1, s2 = !1;
  for (const c2 in t2) {
    const e3 = t2[c2];
    if (nv.has(c2)) a2 = !0;
    else if (gg(c2)) o2[c2] = e3;
    else {
      const t3 = Ob(e3, wb[c2]);
      c2.startsWith("origin") ? (s2 = !0, i2[c2] = t3) : r2[c2] = t3;
    }
  }
  if (t2.transform || (a2 || n2 ? r2.transform = (function(e3, t3, n3) {
    let r3 = "", o3 = !0;
    for (let a3 = 0; a3 < W_; a3++) {
      const i4 = tv[a3], s3 = e3[i4];
      if (s3 === void 0) continue;
      let c2 = !0;
      if (typeof s3 == "number") c2 = s3 === (i4.startsWith("scale") ? 1 : 0);
      else {
        const e4 = parseFloat(s3);
        c2 = i4.startsWith("scale") ? e4 === 1 : e4 === 0;
      }
      if (!c2 || n3) {
        const e4 = Ob(s3, wb[i4]);
        c2 || (o3 = !1, r3 += `${H_[i4] || i4}(${e4}) `), n3 && (t3[i4] = e4);
      }
    }
    const i3 = e3.pathRotation;
    return i3 && (o3 = !1, r3 += `rotate(${Ob(i3, wb.pathRotation)}) `), r3 = r3.trim(), n3 ? r3 = n3(t3, o3 ? "" : r3) : o3 && (r3 = "none"), r3;
  })(t2, e2.transform, n2) : r2.transform && (r2.transform = "none")), s2) {
    const {
      originX: e3 = "50%",
      originY: t3 = "50%",
      originZ: n3 = 0
    } = i2;
    r2.transformOrigin = `${e3} ${t3} ${n3}`;
  }
}
function X_(e2, {
  style: t2,
  vars: n2
}, r2, o2) {
  const i2 = e2.style;
  let a2;
  for (a2 in t2) i2[a2] = t2[a2];
  for (a2 in o2?.applyProjectionStyles(i2, r2), n2) i2.setProperty(a2, n2[a2]);
}
function G_(e2, t2) {
  return t2.max === t2.min ? 0 : e2 / (t2.max - t2.min) * 100;
}
var q_ = {
  correct: (e2, t2) => {
    if (!t2.target) return e2;
    if (typeof e2 == "string") {
      if (!Ng.test(e2)) return e2;
      e2 = parseFloat(e2);
    }
    return `${G_(e2, t2.target.x)}% ${G_(e2, t2.target.y)}%`;
  }
}, Z_ = {
  correct: (e2, {
    treeScale: t2,
    projectionDelta: n2
  }) => {
    const r2 = e2, o2 = Gg.parse(e2);
    if (o2.length > 5) return r2;
    const i2 = Gg.createTransformer(e2), a2 = typeof o2[0] != "number" ? 1 : 0, s2 = n2.x.scale * t2.x, c2 = n2.y.scale * t2.y;
    o2[0 + a2] /= s2, o2[1 + a2] /= c2;
    const l2 = Yg(s2, c2, 0.5);
    return typeof o2[2 + a2] == "number" && (o2[2 + a2] /= l2), typeof o2[3 + a2] == "number" && (o2[3 + a2] /= l2), i2(o2);
  }
}, Y_ = {
  borderRadius: {
    ...q_,
    applyTo: [...Ab]
  },
  borderTopLeftRadius: q_,
  borderTopRightRadius: q_,
  borderBottomLeftRadius: q_,
  borderBottomRightRadius: q_,
  boxShadow: Z_
};
function Q_(e2, {
  layout: t2,
  layoutId: n2
}) {
  return nv.has(e2) || e2.startsWith("origin") || (t2 || n2 !== void 0) && (!!Y_[e2] || e2 === "opacity");
}
function J_(e2, t2, n2) {
  const r2 = e2.style, o2 = t2?.style, i2 = {};
  if (!r2) return i2;
  for (const a2 in r2) (rb(r2[a2]) || o2 && rb(o2[a2]) || Q_(a2, e2) || n2?.getValue(a2)?.liveStyle !== void 0) && (i2[a2] = r2[a2]);
  return i2;
}
var ew = class extends S_ {
  constructor() {
    super(...arguments), this.type = "html", this.renderInstance = X_;
  }
  mount(e2) {
    e2.style, super.mount(e2);
  }
  readValueFromInstance(e2, t2) {
    if (nv.has(t2)) return this.projection?.isProjecting ? Qy(t2) : ((e3, t3) => {
      const {
        transform: n3 = "none"
      } = getComputedStyle(e3);
      return Jy(n3, t3);
    })(e2, t2);
    {
      const r2 = (n2 = e2, window.getComputedStyle(n2)), o2 = (gg(t2) ? r2.getPropertyValue(t2) : r2[t2]) || 0;
      return typeof o2 == "string" ? o2.trim() : o2;
    }
    var n2;
  }
  measureInstanceViewportBox(e2, {
    transformPagePoint: t2
  }) {
    return U_(e2, t2);
  }
  build(e2, t2, n2) {
    K_(e2, t2, n2.transformTemplate);
  }
  scrapeMotionValuesFromProps(e2, t2, n2) {
    return J_(e2, t2, n2);
  }
}, tw = {
  offset: "stroke-dashoffset",
  array: "stroke-dasharray"
}, nw = {
  offset: "strokeDashoffset",
  array: "strokeDasharray"
}, rw = ["offsetDistance", "offsetPath", "offsetRotate", "offsetAnchor"];
function ow(e2, {
  attrX: t2,
  attrY: n2,
  attrScale: r2,
  pathLength: o2,
  pathSpacing: i2 = 1,
  pathOffset: a2 = 0,
  ...s2
}, c2, l2, u2) {
  if (K_(e2, s2, l2), c2) return void (e2.style.viewBox && (e2.attrs.viewBox = e2.style.viewBox));
  e2.attrs = e2.style, e2.style = {};
  const {
    attrs: d2,
    style: f2
  } = e2;
  d2.transform && (f2.transform = d2.transform, delete d2.transform), (f2.transform || d2.transformOrigin) && (f2.transformOrigin = d2.transformOrigin ?? "50% 50%", delete d2.transformOrigin), f2.transform && (f2.transformBox = u2?.transformBox ?? "fill-box", delete d2.transformBox);
  for (const h2 of rw) d2[h2] !== void 0 && (f2[h2] = d2[h2], delete d2[h2]);
  t2 !== void 0 && (d2.x = t2), n2 !== void 0 && (d2.y = n2), r2 !== void 0 && (d2.scale = r2), o2 !== void 0 && (function(e3, t3, n3 = 1, r3 = 0, o3 = !0) {
    e3.pathLength = 1;
    const i3 = o3 ? tw : nw;
    e3[i3.offset] = "" + -r3, e3[i3.array] = `${t3} ${n3}`;
  })(d2, o2, i2, a2, !1);
}
var iw = /* @__PURE__ */ new Set([
  "baseFrequency",
  "diffuseConstant",
  "kernelMatrix",
  "kernelUnitLength",
  "keySplines",
  "keyTimes",
  "limitingConeAngle",
  "markerHeight",
  "markerWidth",
  "numOctaves",
  "targetX",
  "targetY",
  "surfaceScale",
  "specularConstant",
  "specularExponent",
  "stdDeviation",
  "tableValues",
  "viewBox",
  "gradientTransform",
  "pathLength",
  "startOffset",
  "textLength",
  "lengthAdjust"
]), aw = (e2) => typeof e2 == "string" && e2.toLowerCase() === "svg";
function sw(e2, t2, n2) {
  const r2 = J_(e2, t2, n2);
  for (const o2 in e2)
    (rb(e2[o2]) || rb(t2[o2])) && (r2[tv.indexOf(o2) !== -1 ? "attr" + o2.charAt(0).toUpperCase() + o2.substring(1) : o2] = e2[o2]);
  return r2;
}
var cw = class extends S_ {
  constructor() {
    super(...arguments), this.type = "svg", this.isSVGTag = !1, this.measureInstanceViewportBox = u_;
  }
  getBaseTargetFromProps(e2, t2) {
    return e2[t2];
  }
  readValueFromInstance(e2, t2) {
    if (nv.has(t2)) {
      const e3 = Eb(t2);
      return e3 && e3.default || 0;
    }
    return t2 = iw.has(t2) ? t2 : ib(t2), e2.getAttribute(t2);
  }
  scrapeMotionValuesFromProps(e2, t2, n2) {
    return sw(e2, t2, n2);
  }
  build(e2, t2, n2) {
    ow(e2, t2, this.isSVGTag, n2.transformTemplate, n2.style);
  }
  renderInstance(e2, t2, n2, r2) {
    (function(e3, t3, n3, r3) {
      X_(e3, t3, void 0, r3);
      for (const o2 in t3.attrs) e3.setAttribute(iw.has(o2) ? o2 : ib(o2), t3.attrs[o2]);
    })(e2, t2, 0, r2);
  }
  mount(e2) {
    this.isSVGTag = aw(e2.tagName), super.mount(e2);
  }
}, lw = m_.length;
function uw(e2) {
  if (!e2) return;
  if (!e2.isControllingVariants) {
    const t3 = e2.parent && uw(e2.parent) || {};
    return e2.props.initial !== void 0 && (t3.initial = e2.props.initial), t3;
  }
  const t2 = {};
  for (let n2 = 0; n2 < lw; n2++) {
    const r2 = m_[n2], o2 = e2.props[r2];
    (h_(o2) || o2 === !1) && (t2[r2] = o2);
  }
  return t2;
}
function dw(e2, t2) {
  if (!Array.isArray(t2)) return !1;
  const n2 = t2.length;
  if (n2 !== e2.length) return !1;
  for (let r2 = 0; r2 < n2; r2++)
    if (t2[r2] !== e2[r2]) return !1;
  return !0;
}
var fw = [...p_].reverse(), hw = p_.length;
function pw(e2) {
  return (t2) => Promise.all(t2.map(({
    animation: t3,
    options: n2
  }) => (function(e3, t4, n3 = {}) {
    let r2;
    if (e3.notify("AnimationStart", t4), Array.isArray(t4)) {
      const o2 = t4.map((t5) => ub(e3, t5, n3));
      r2 = Promise.all(o2);
    } else if (typeof t4 == "string") r2 = ub(e3, t4, n3);
    else {
      const o2 = typeof t4 == "function" ? Qv(e3, t4, n3.custom) : t4;
      r2 = Promise.all(lb(e3, o2, n3));
    }
    return r2.then(() => {
      e3.notify("AnimationComplete", t4);
    });
  })(e2, t3, n2)));
}
function mw(e2) {
  let t2 = pw(e2), n2 = vw(), r2 = !0, o2 = !1;
  const i2 = (t3) => (n3, r3) => {
    const o3 = Qv(e2, r3, t3 === "exit" ? e2.presenceContext?.custom : void 0);
    if (o3) {
      const {
        transition: e3,
        transitionEnd: t4,
        ...r4
      } = o3;
      n3 = {
        ...n3,
        ...r4,
        ...t4
      };
    }
    return n3;
  };
  function a2(a3) {
    const {
      props: s2
    } = e2, c2 = uw(e2.parent) || {}, l2 = [], u2 = /* @__PURE__ */ new Set();
    let d2 = {}, f2 = 1 / 0;
    for (let t3 = 0; t3 < hw; t3++) {
      const h3 = fw[t3], p2 = n2[h3], m2 = s2[h3] !== void 0 ? s2[h3] : c2[h3], g2 = h_(m2), y2 = h3 === a3 ? p2.isActive : null;
      y2 === !1 && (f2 = t3);
      let v2 = m2 === c2[h3] && m2 !== s2[h3] && g2;
      if (v2 && (r2 || o2) && e2.manuallyAnimateOnMount && (v2 = !1), p2.protectedKeys = {
        ...d2
      }, !p2.isActive && y2 === null || !m2 && !p2.prevProp || f_(m2) || typeof m2 == "boolean")
        continue;
      if (h3 === "exit" && p2.isActive && y2 !== !0) {
        p2.prevResolvedValues && (d2 = {
          ...d2,
          ...p2.prevResolvedValues
        });
        continue;
      }
      const b2 = gw(p2.prevProp, m2);
      let _2 = b2 || h3 === a3 && p2.isActive && !v2 && g2 || t3 > f2 && g2, w2 = !1;
      const x2 = Array.isArray(m2) ? m2 : [m2];
      let E2 = x2.reduce(i2(h3), {});
      y2 === !1 && (E2 = {});
      const {
        prevResolvedValues: C2 = {}
      } = p2, S2 = {
        ...C2,
        ...E2
      }, R2 = (t4) => {
        _2 = !0, u2.has(t4) && (w2 = !0, u2.delete(t4)), p2.needsAnimating[t4] = !0;
        const n3 = e2.getValue(t4);
        n3 && (n3.liveStyle = !1);
      };
      for (const e3 in S2) {
        const t4 = E2[e3], n3 = C2[e3];
        if (d2.hasOwnProperty(e3)) continue;
        let r3 = !1;
        r3 = eb(t4) && eb(n3) ? !dw(t4, n3) || b2 : t4 !== n3, r3 ? t4 != null ? R2(e3) : u2.add(e3) : t4 !== void 0 && u2.has(e3) ? R2(e3) : p2.protectedKeys[e3] = !0;
      }
      p2.prevProp = m2, p2.prevResolvedValues = E2, p2.isActive && (d2 = {
        ...d2,
        ...E2
      }), (r2 || o2) && e2.blockInitialAnimation && (_2 = !1);
      const k2 = v2 && b2;
      !_2 || k2 && !w2 || l2.push(...x2.map((t4) => {
        const n3 = {
          type: h3
        };
        if (typeof t4 == "string" && (r2 || o2) && !k2 && e2.manuallyAnimateOnMount && e2.parent) {
          const {
            parent: r3
          } = e2, o3 = Qv(r3, t4);
          if (r3.enteringChildren && o3) {
            const {
              delayChildren: t5
            } = o3.transition || {};
            n3.delay = Lv(r3.enteringChildren, e2, t5);
          }
        }
        return {
          animation: t4,
          options: n3
        };
      }));
    }
    if (u2.size) {
      const t3 = {};
      if (typeof s2.initial != "boolean") {
        const n3 = Qv(e2, Array.isArray(s2.initial) ? s2.initial[0] : s2.initial);
        n3 && n3.transition && (t3.transition = n3.transition);
      }
      u2.forEach((n3) => {
        const r3 = e2.getBaseTarget(n3), o3 = e2.getValue(n3);
        o3 && (o3.liveStyle = !0), t3[n3] = r3 ?? null;
      }), l2.push({
        animation: t3
      });
    }
    let h2 = !!l2.length;
    return !r2 || s2.initial !== !1 && s2.initial !== s2.animate || e2.manuallyAnimateOnMount || (h2 = !1), r2 = !1, o2 = !1, h2 ? t2(l2) : Promise.resolve();
  }
  return {
    animateChanges: a2,
    setActive: function(t3, r3) {
      if (n2[t3].isActive === r3) return Promise.resolve();
      e2.variantChildren?.forEach((e3) => e3.animationState?.setActive(t3, r3)), n2[t3].isActive = r3;
      const o3 = a2(t3);
      for (const e3 in n2) n2[e3].protectedKeys = {};
      return o3;
    },
    setAnimateFunction: function(n3) {
      t2 = n3(e2);
    },
    getState: () => n2,
    reset: () => {
      n2 = vw(), o2 = !0;
    }
  };
}
function gw(e2, t2) {
  return typeof t2 == "string" ? t2 !== e2 : !!Array.isArray(t2) && !dw(t2, e2);
}
function yw(e2 = !1) {
  return {
    isActive: e2,
    protectedKeys: {},
    needsAnimating: {},
    prevResolvedValues: {}
  };
}
function vw() {
  return {
    animate: yw(!0),
    whileInView: yw(),
    whileHover: yw(),
    whileTap: yw(),
    whileDrag: yw(),
    whileFocus: yw(),
    exit: yw()
  };
}
function bw(e2, t2) {
  e2.min = t2.min, e2.max = t2.max;
}
function _w(e2, t2) {
  bw(e2.x, t2.x), bw(e2.y, t2.y);
}
function ww(e2, t2) {
  e2.translate = t2.translate, e2.scale = t2.scale, e2.originPoint = t2.originPoint, e2.origin = t2.origin;
}
function xw(e2) {
  return e2.max - e2.min;
}
function Ew(e2, t2, n2, r2 = 0.5) {
  e2.origin = r2, e2.originPoint = Yg(t2.min, t2.max, e2.origin), e2.scale = xw(n2) / xw(t2), e2.translate = Yg(n2.min, n2.max, e2.origin) - e2.originPoint, (e2.scale >= 0.9999 && e2.scale <= 1.0001 || isNaN(e2.scale)) && (e2.scale = 1), (e2.translate >= -0.01 && e2.translate <= 0.01 || isNaN(e2.translate)) && (e2.translate = 0);
}
function Cw(e2, t2, n2, r2) {
  Ew(e2.x, t2.x, n2.x, r2 ? r2.originX : void 0), Ew(e2.y, t2.y, n2.y, r2 ? r2.originY : void 0);
}
function Sw(e2, t2, n2, r2 = 0) {
  e2.min = (r2 ? Yg(n2.min, n2.max, r2) : n2.min) + t2.min, e2.max = e2.min + xw(t2);
}
function Rw(e2, t2, n2, r2 = 0) {
  const o2 = r2 ? Yg(n2.min, n2.max, r2) : n2.min;
  e2.min = t2.min - o2, e2.max = e2.min + xw(t2);
}
function kw(e2, t2, n2, r2) {
  Rw(e2.x, t2.x, n2.x, r2?.x), Rw(e2.y, t2.y, n2.y, r2?.y);
}
function Aw(e2, t2, n2, r2, o2) {
  return e2 = M_(e2 -= t2, 1 / n2, r2), o2 !== void 0 && (e2 = M_(e2, 1 / o2, r2)), e2;
}
function Pw(e2, t2, [n2, r2, o2], i2, a2) {
  (function(e3, t3 = 0, n3 = 1, r3 = 0.5, o3, i3 = e3, a3 = e3) {
    if (Dg.test(t3) && (t3 = parseFloat(t3), t3 = Yg(a3.min, a3.max, t3 / 100) - a3.min), typeof t3 != "number") return;
    let s2 = Yg(i3.min, i3.max, r3);
    e3 === i3 && (s2 -= t3), e3.min = Aw(e3.min, t3, n3, s2, o3), e3.max = Aw(e3.max, t3, n3, s2, o3);
  })(e2, t2[n2], t2[r2], t2[o2], t2.scale, i2, a2);
}
var Ow = ["x", "scaleX", "originX"], Tw = ["y", "scaleY", "originY"];
function jw(e2, t2, n2, r2) {
  Pw(e2.x, t2, Ow, n2 ? n2.x : void 0, r2 ? r2.x : void 0), Pw(e2.y, t2, Tw, n2 ? n2.y : void 0, r2 ? r2.y : void 0);
}
function Mw(e2) {
  return e2.translate === 0 && e2.scale === 1;
}
function Dw(e2) {
  return Mw(e2.x) && Mw(e2.y);
}
function Nw(e2, t2) {
  return e2.min === t2.min && e2.max === t2.max;
}
function Lw(e2, t2) {
  return Math.round(e2.min) === Math.round(t2.min) && Math.round(e2.max) === Math.round(t2.max);
}
function Iw(e2, t2) {
  return Lw(e2.x, t2.x) && Lw(e2.y, t2.y);
}
function $w(e2) {
  return xw(e2.x) / xw(e2.y);
}
function Fw(e2, t2) {
  return e2.translate === t2.translate && e2.scale === t2.scale && e2.originPoint === t2.originPoint;
}
function Vw(e2) {
  return [e2("x"), e2("y")];
}
var zw = Ab.length, Bw = (e2) => typeof e2 == "string" ? parseFloat(e2) : e2, Uw = (e2) => typeof e2 == "number" || Ng.test(e2);
function Hw(e2, t2) {
  return e2[t2] !== void 0 ? e2[t2] : e2.borderRadius;
}
var Ww = Xw(0, 0.5, Ym), Kw = Xw(0.5, 0.95, Nm);
function Xw(e2, t2, n2) {
  return (r2) => r2 < e2 ? 0 : r2 > t2 ? 1 : n2(Im(e2, t2, r2));
}
function Gw(e2, t2, n2) {
  const r2 = rb(e2) ? e2 : Fv(e2);
  return r2.start(Xv("", r2, t2, n2)), r2.animation;
}
function qw(e2, t2, n2, r2 = {
  passive: !0
}) {
  return e2.addEventListener(t2, n2, r2), () => e2.removeEventListener(t2, n2, r2);
}
var Zw = (e2, t2) => e2.depth - t2.depth, Yw = class {
  constructor() {
    this.children = [], this.isDirty = !1;
  }
  add(e2) {
    Sm(this.children, e2), this.isDirty = !0;
  }
  remove(e2) {
    Rm(this.children, e2), this.isDirty = !0;
  }
  forEach(e2) {
    this.isDirty && this.children.sort(Zw), this.isDirty = !1, this.children.forEach(e2);
  }
};
function Qw(e2) {
  return rb(e2) ? e2.get() : e2;
}
var Jw = class {
  constructor() {
    this.members = [];
  }
  add(e2) {
    Sm(this.members, e2);
    for (let t2 = this.members.length - 1; t2 >= 0; t2--) {
      const n2 = this.members[t2];
      if (n2 === e2 || n2 === this.lead || n2 === this.prevLead) continue;
      const r2 = n2.instance;
      r2 && r2.isConnected !== !1 || n2.snapshot || (Rm(this.members, n2), n2.unmount());
    }
    e2.scheduleRender();
  }
  remove(e2) {
    if (Rm(this.members, e2), e2 === this.prevLead && (this.prevLead = void 0), e2 === this.lead) {
      const e3 = this.members[this.members.length - 1];
      e3 && this.promote(e3);
    }
  }
  relegate(e2) {
    for (let t2 = this.members.indexOf(e2) - 1; t2 >= 0; t2--) {
      const e3 = this.members[t2];
      if (e3.isPresent !== !1 && e3.instance?.isConnected !== !1) return this.promote(e3), !0;
    }
    return !1;
  }
  promote(e2, t2) {
    const n2 = this.lead;
    if (e2 !== n2 && (this.prevLead = n2, this.lead = e2, e2.show(), n2)) {
      n2.updateSnapshot(), e2.scheduleRender();
      const {
        layoutDependency: r2
      } = n2.options, {
        layoutDependency: o2
      } = e2.options;
      r2 !== void 0 && r2 === o2 || (e2.resumeFrom = n2, t2 && (n2.preserveOpacity = !0), n2.snapshot && (e2.snapshot = n2.snapshot, e2.snapshot.latestValues = n2.animationValues || n2.latestValues), e2.root?.isUpdating && (e2.isLayoutDirty = !0)), e2.options.crossfade === !1 && n2.hide();
    }
  }
  exitAnimationComplete() {
    this.members.forEach((e2) => {
      e2.options.onExitComplete?.(), e2.resumingFrom?.options.onExitComplete?.();
    });
  }
  scheduleRender() {
    this.members.forEach((e2) => e2.instance && e2.scheduleRender(!1));
  }
  removeLeadSnapshot() {
    this.lead?.snapshot && (this.lead.snapshot = void 0);
  }
}, ex = {
  hasAnimatedSinceResize: !0,
  hasEverUpdated: !1
}, tx = {
  nodes: 0,
  calculatedTargetDeltas: 0,
  calculatedProjections: 0
}, nx = ["", "X", "Y", "Z"], rx = 0;
function ox(e2, t2, n2, r2) {
  const {
    latestValues: o2
  } = t2;
  o2[e2] && (n2[e2] = o2[e2], t2.setStaticValue(e2, 0), r2 && (r2[e2] = 0));
}
function ix(e2) {
  if (e2.hasCheckedOptimisedAppear = !0, e2.root === e2) return;
  const {
    visualElement: t2
  } = e2.options;
  if (!t2) return;
  const n2 = sb(t2);
  if (window.MotionHasOptimisedAnimation(n2, "transform")) {
    const {
      layout: t3,
      layoutId: r3
    } = e2.options;
    window.MotionCancelOptimisedAnimation(n2, "transform", lg, !(t3 || r3));
  }
  const {
    parent: r2
  } = e2;
  r2 && !r2.hasCheckedOptimisedAppear && ix(r2);
}
function ax({
  attachResizeListener: e2,
  defaultParent: t2,
  measureScroll: n2,
  checkIsScrollRoot: r2,
  resetTransform: o2
}) {
  return class {
    constructor(e3 = {}, n3 = t2?.()) {
      this.id = rx++, this.animationId = 0, this.animationCommitId = 0, this.children = /* @__PURE__ */ new Set(), this.options = {}, this.isTreeAnimating = !1, this.isAnimationBlocked = !1, this.isLayoutDirty = !1, this.isProjectionDirty = !1, this.isSharedProjectionDirty = !1, this.isTransformDirty = !1, this.updateManuallyBlocked = !1, this.updateBlockedByResize = !1, this.isUpdating = !1, this.isSVG = !1, this.needsReset = !1, this.shouldResetTransform = !1, this.hasCheckedOptimisedAppear = !1, this.treeScale = {
        x: 1,
        y: 1
      }, this.eventHandlers = /* @__PURE__ */ new Map(), this.hasTreeAnimated = !1, this.layoutVersion = 0, this.updateScheduled = !1, this.scheduleUpdate = () => this.update(), this.projectionUpdateScheduled = !1, this.checkUpdateFailed = () => {
        this.isUpdating && (this.isUpdating = !1, this.clearAllSnapshots());
      }, this.updateProjection = () => {
        this.projectionUpdateScheduled = !1, s_.value && (tx.nodes = tx.calculatedTargetDeltas = tx.calculatedProjections = 0), this.nodes.forEach(lx), this.nodes.forEach(vx), this.nodes.forEach(bx), this.nodes.forEach(ux), s_.addProjectionMetrics && s_.addProjectionMetrics(tx);
      }, this.resolvedRelativeTargetAt = 0, this.linkedParentVersion = 0, this.hasProjected = !1, this.isVisible = !0, this.animationProgress = 0, this.sharedNodes = /* @__PURE__ */ new Map(), this.latestValues = e3, this.root = n3 ? n3.root || n3 : this, this.path = n3 ? [
        ...n3.path,
        n3
      ] : [], this.parent = n3, this.depth = n3 ? n3.depth + 1 : 0;
      for (let t3 = 0; t3 < this.path.length; t3++) this.path[t3].shouldResetTransform = !0;
      this.root === this && (this.nodes = new Yw());
    }
    addEventListener(e3, t3) {
      return this.eventHandlers.has(e3) || this.eventHandlers.set(e3, new $m()), this.eventHandlers.get(e3).add(t3);
    }
    notifyListeners(e3, ...t3) {
      const n3 = this.eventHandlers.get(e3);
      n3 && n3.notify(...t3);
    }
    hasListeners(e3) {
      return this.eventHandlers.has(e3);
    }
    mount(t3) {
      if (this.instance) return;
      if (this.isSVG = Gb(t3) && !c_(t3), this.instance = t3, this.options.visualElement === void 0) {
        const e3 = d_.get(t3);
        e3 !== void 0 && (this.options.visualElement = e3);
      }
      const {
        layoutId: n3,
        layout: r3,
        visualElement: o3
      } = this.options;
      if (o3 && !o3.current && o3.mount(t3), this.root.nodes.add(this), this.parent && this.parent.children.add(this), this.root.hasTreeAnimated && (r3 || n3) && (this.isLayoutDirty = !0), e2) {
        let n4, r4 = 0;
        const o4 = () => this.root.updateBlockedByResize = !1;
        lg.read(() => {
          r4 = window.innerWidth;
        }), e2(t3, () => {
          const e3 = window.innerWidth;
          e3 !== r4 && (r4 = e3, this.root.updateBlockedByResize = !0, n4 && n4(), n4 = (function(e4, t4) {
            const n5 = pg.now(), r5 = ({
              timestamp: o5
            }) => {
              const i2 = o5 - n5;
              i2 >= t4 && (ug(r5), e4(i2 - t4));
            };
            return lg.setup(r5, !0), () => ug(r5);
          })(o4, 250), ex.hasAnimatedSinceResize && (ex.hasAnimatedSinceResize = !1, this.nodes.forEach(yx)));
        });
      }
      n3 && this.root.registerSharedNode(n3, this), this.options.animate !== !1 && o3 && (n3 || r3) && this.addEventListener("didUpdate", ({
        delta: e3,
        hasLayoutChanged: t4,
        hasRelativeLayoutChanged: n4,
        layout: r4
      }) => {
        if (this.isTreeAnimationBlocked()) return this.target = void 0, void (this.relativeTarget = void 0);
        const i2 = this.options.transition || o3.getDefaultTransition() || Sx, {
          onLayoutAnimationStart: a2,
          onLayoutAnimationComplete: s2
        } = o3.getProps(), c2 = !this.targetLayout || !Iw(this.targetLayout, r4), l2 = !t4 && n4;
        if (this.options.layoutRoot || this.resumeFrom || l2 || t4 && (c2 || !this.currentAnimation)) {
          this.resumeFrom && (this.resumingFrom = this.resumeFrom, this.resumingFrom.resumingFrom = void 0);
          const t5 = {
            ...zv(i2, "layout"),
            onPlay: a2,
            onComplete: s2
          };
          (o3.shouldReduceMotion || this.options.layoutRoot) && (t5.delay = 0, t5.type = !1), this.startAnimation(t5), this.setAnimationOrigin(e3, l2, t5.path);
        } else t4 || yx(this), this.isLead() && this.options.onExitComplete && this.options.onExitComplete();
        this.targetLayout = r4;
      });
    }
    unmount() {
      this.options.layoutId && this.willUpdate(), this.root.nodes.remove(this);
      const e3 = this.getStack();
      e3 && e3.remove(this), this.parent && this.parent.children.delete(this), this.instance = void 0, this.resumeFrom = this.resumingFrom = void 0, this.currentAnimation !== void 0 && this.currentAnimationIsShared !== !0 && this.currentAnimation.stop(), this.currentAnimation = void 0, this.currentAnimationIsShared = void 0;
      {
        const {
          visualElement: e4,
          onExitComplete: t3,
          layoutDependency: n3
        } = this.options, r3 = typeof n3 == "object" && n3 !== null || typeof n3 == "function";
        (e4 !== void 0 || t3 !== void 0 || r3) && (this.options = {
          ...this.options,
          visualElement: void 0,
          onExitComplete: void 0,
          ...r3 ? {
            layoutDependency: void 0
          } : null
        });
      }
      this.eventHandlers.clear(), ug(this.updateProjection);
    }
    blockUpdate() {
      this.updateManuallyBlocked = !0;
    }
    unblockUpdate() {
      this.updateManuallyBlocked = !1;
    }
    isUpdateBlocked() {
      return this.updateManuallyBlocked || this.updateBlockedByResize;
    }
    isTreeAnimationBlocked() {
      return this.isAnimationBlocked || this.parent && this.parent.isTreeAnimationBlocked() || !1;
    }
    startUpdate() {
      this.isUpdateBlocked() || (this.isUpdating = !0, this.nodes && this.nodes.forEach(_x), this.animationId++);
    }
    getTransformTemplate() {
      const {
        visualElement: e3
      } = this.options;
      return e3 && e3.getProps().transformTemplate;
    }
    willUpdate(e3 = !0) {
      if (this.root.hasTreeAnimated = !0, this.root.isUpdateBlocked()) return void (this.options.onExitComplete && this.options.onExitComplete());
      if (window.MotionCancelOptimisedAnimation && !this.hasCheckedOptimisedAppear && ix(this), !this.root.isUpdating && this.root.startUpdate(), this.isLayoutDirty) return;
      this.isLayoutDirty = !0;
      for (let o3 = 0; o3 < this.path.length; o3++) {
        const e4 = this.path[o3];
        e4.shouldResetTransform = !0, typeof e4.latestValues.x != "string" && typeof e4.latestValues.y != "string" || (e4.isLayoutDirty = !0), e4.updateScroll("snapshot"), e4.options.layoutRoot && e4.willUpdate(!1);
      }
      const {
        layoutId: t3,
        layout: n3
      } = this.options;
      if (t3 === void 0 && !n3) return;
      const r3 = this.getTransformTemplate();
      this.prevTransformTemplateValue = r3 ? r3(this.latestValues, "") : void 0, this.updateSnapshot(), e3 && this.notifyListeners("willUpdate");
    }
    update() {
      if (this.updateScheduled = !1, this.isUpdateBlocked()) {
        const e4 = this.updateBlockedByResize;
        return this.unblockUpdate(), this.updateBlockedByResize = !1, this.clearAllSnapshots(), e4 && this.nodes.forEach(hx), void this.nodes.forEach(fx);
      }
      if (this.animationId <= this.animationCommitId) return void this.nodes.forEach(px);
      this.animationCommitId = this.animationId, this.isUpdating ? (this.isUpdating = !1, this.nodes.forEach(mx), this.nodes.forEach(gx), this.nodes.forEach(sx), this.nodes.forEach(cx)) : this.nodes.forEach(px), this.clearAllSnapshots();
      const e3 = pg.now();
      dg.delta = km(0, 1e3 / 60, e3 - dg.timestamp), dg.timestamp = e3, dg.isProcessing = !0, fg.update.process(dg), fg.preRender.process(dg), fg.render.process(dg), dg.isProcessing = !1;
    }
    didUpdate() {
      this.updateScheduled || (this.updateScheduled = !0, jb.read(this.scheduleUpdate));
    }
    clearAllSnapshots() {
      this.nodes.forEach(dx), this.sharedNodes.forEach(wx);
    }
    scheduleUpdateProjection() {
      this.projectionUpdateScheduled || (this.projectionUpdateScheduled = !0, lg.preRender(this.updateProjection, !1, !0));
    }
    scheduleCheckAfterUnmount() {
      lg.postRender(() => {
        this.isLayoutDirty ? this.root.didUpdate() : this.root.checkUpdateFailed();
      });
    }
    updateSnapshot() {
      !this.snapshot && this.instance && (this.snapshot = this.measure(), !this.snapshot || xw(
        this.snapshot.measuredBox.x
      ) || xw(this.snapshot.measuredBox.y) || (this.snapshot = void 0));
    }
    updateLayout() {
      if (!this.instance || (this.updateScroll(), !(this.options.alwaysMeasureLayout && this.isLead() || this.isLayoutDirty))) return;
      if (this.resumeFrom && !this.resumeFrom.instance)
        for (let n3 = 0; n3 < this.path.length; n3++) this.path[n3].updateScroll();
      const e3 = this.layout;
      this.layout = this.measure(!1), this.layoutVersion++, this.layoutCorrected || (this.layoutCorrected = {
        x: {
          min: 0,
          max: 0
        },
        y: {
          min: 0,
          max: 0
        }
      }), this.isLayoutDirty = !1, this.projectionDelta = void 0, this.notifyListeners(
        "measure",
        this.layout.layoutBox
      );
      const {
        visualElement: t3
      } = this.options;
      t3 && t3.notify("LayoutMeasure", this.layout.layoutBox, e3 ? e3.layoutBox : void 0);
    }
    updateScroll(e3 = "measure") {
      let t3 = !!(this.options.layoutScroll && this.instance);
      if (this.scroll && this.scroll.animationId === this.root.animationId && this.scroll.phase === e3 && (t3 = !1), t3 && this.instance) {
        const t4 = r2(this.instance);
        this.scroll = {
          animationId: this.root.animationId,
          phase: e3,
          isRoot: t4,
          offset: n2(this.instance),
          wasRoot: this.scroll ? this.scroll.isRoot : t4
        };
      }
    }
    resetTransform() {
      if (!o2) return;
      const e3 = this.isLayoutDirty || this.shouldResetTransform || this.options.alwaysMeasureLayout, t3 = this.projectionDelta && !Dw(this.projectionDelta), n3 = this.getTransformTemplate(), r3 = n3 ? n3(this.latestValues, "") : void 0, i2 = r3 !== this.prevTransformTemplateValue;
      e3 && this.instance && (t3 || O_(this.latestValues) || i2) && (o2(this.instance, r3), this.shouldResetTransform = !1, this.scheduleRender());
    }
    measure(e3 = !0) {
      const t3 = this.measurePageBox();
      let n3 = this.removeElementScroll(t3);
      var r3;
      return e3 && (n3 = this.removeTransform(n3)), Ax((r3 = n3).x), Ax(r3.y), {
        animationId: this.root.animationId,
        measuredBox: t3,
        layoutBox: n3,
        latestValues: {},
        source: this.id
      };
    }
    measurePageBox() {
      const {
        visualElement: e3
      } = this.options;
      if (!e3) return {
        x: {
          min: 0,
          max: 0
        },
        y: {
          min: 0,
          max: 0
        }
      };
      const t3 = e3.measureViewportBox();
      if (!this.scroll?.wasRoot && !this.path.some(Ox)) {
        const {
          scroll: e4
        } = this.root;
        e4 && (F_(t3.x, e4.offset.x), F_(t3.y, e4.offset.y));
      }
      return t3;
    }
    removeElementScroll(e3) {
      const t3 = {
        x: {
          min: 0,
          max: 0
        },
        y: {
          min: 0,
          max: 0
        }
      };
      if (_w(t3, e3), this.scroll?.wasRoot) return t3;
      for (let n3 = 0; n3 < this.path.length; n3++) {
        const r3 = this.path[n3], {
          scroll: o3,
          options: i2
        } = r3;
        r3 !== this.root && o3 && i2.layoutScroll && (o3.wasRoot && _w(t3, e3), F_(t3.x, o3.offset.x), F_(t3.y, o3.offset.y));
      }
      return t3;
    }
    applyTransform(e3, t3 = !1, n3) {
      const r3 = n3 || {
        x: {
          min: 0,
          max: 0
        },
        y: {
          min: 0,
          max: 0
        }
      };
      _w(r3, e3);
      for (let o3 = 0; o3 < this.path.length; o3++) {
        const e4 = this.path[o3];
        !t3 && e4.options.layoutScroll && e4.scroll && e4 !== e4.root && (F_(r3.x, -e4.scroll.offset.x), F_(r3.y, -e4.scroll.offset.y)), O_(e4.latestValues) && B_(r3, e4.latestValues, e4.layout?.layoutBox);
      }
      return O_(this.latestValues) && B_(r3, this.latestValues, this.layout?.layoutBox), r3;
    }
    removeTransform(e3) {
      const t3 = {
        x: {
          min: 0,
          max: 0
        },
        y: {
          min: 0,
          max: 0
        }
      };
      _w(t3, e3);
      for (let n3 = 0; n3 < this.path.length; n3++) {
        const e4 = this.path[n3];
        if (!O_(e4.latestValues)) continue;
        let r3;
        e4.instance && (P_(e4.latestValues) && e4.updateSnapshot(), r3 = u_(), _w(r3, e4.measurePageBox())), jw(t3, e4.latestValues, e4.snapshot?.layoutBox, r3);
      }
      return O_(this.latestValues) && jw(t3, this.latestValues), t3;
    }
    setTargetDelta(e3) {
      this.targetDelta = e3, this.root.scheduleUpdateProjection(), this.isProjectionDirty = !0;
    }
    setOptions(e3) {
      this.options = {
        ...this.options,
        ...e3,
        crossfade: e3.crossfade === void 0 || e3.crossfade
      };
    }
    clearMeasurements() {
      this.scroll = void 0, this.layout = void 0, this.snapshot = void 0, this.prevTransformTemplateValue = void 0, this.targetDelta = void 0, this.target = void 0, this.isLayoutDirty = !1;
    }
    forceRelativeParentToResolveTarget() {
      this.relativeParent && this.relativeParent.resolvedRelativeTargetAt !== dg.timestamp && this.relativeParent.resolveTargetDelta(!0);
    }
    resolveTargetDelta(e3 = !1) {
      const t3 = this.getLead();
      this.isProjectionDirty || (this.isProjectionDirty = t3.isProjectionDirty), this.isTransformDirty || (this.isTransformDirty = t3.isTransformDirty), this.isSharedProjectionDirty || (this.isSharedProjectionDirty = t3.isSharedProjectionDirty);
      const n3 = !!this.resumingFrom || this !== t3;
      if (!(e3 || n3 && this.isSharedProjectionDirty || this.isProjectionDirty || this.parent?.isProjectionDirty || this.attemptToResolveRelativeTarget || this.root.updateBlockedByResize)) return;
      const {
        layout: r3,
        layoutId: o3
      } = this.options;
      if (!this.layout || !r3 && !o3) return;
      this.resolvedRelativeTargetAt = dg.timestamp;
      const i2 = this.getClosestProjectingParent();
      var a2, s2, c2, l2;
      i2 && this.linkedParentVersion !== i2.layoutVersion && !i2.options.layoutRoot && this.removeRelativeTarget(), this.targetDelta || this.relativeTarget || (this.options.layoutAnchor !== !1 && i2 && i2.layout ? this.createRelativeTarget(i2, this.layout.layoutBox, i2.layout.layoutBox) : this.removeRelativeTarget()), (this.relativeTarget || this.targetDelta) && (this.target || (this.target = {
        x: {
          min: 0,
          max: 0
        },
        y: {
          min: 0,
          max: 0
        }
      }, this.targetWithTransforms = {
        x: {
          min: 0,
          max: 0
        },
        y: {
          min: 0,
          max: 0
        }
      }), this.relativeTarget && this.relativeTargetOrigin && this.relativeParent && this.relativeParent.target ? (this.forceRelativeParentToResolveTarget(), a2 = this.target, s2 = this.relativeTarget, c2 = this.relativeParent.target, l2 = this.options.layoutAnchor || void 0, Sw(a2.x, s2.x, c2.x, l2?.x), Sw(a2.y, s2.y, c2.y, l2?.y)) : this.targetDelta ? (this.resumingFrom ? this.applyTransform(
        this.layout.layoutBox,
        !1,
        this.target
      ) : _w(this.target, this.layout.layoutBox), L_(this.target, this.targetDelta)) : _w(this.target, this.layout.layoutBox), this.attemptToResolveRelativeTarget && (this.attemptToResolveRelativeTarget = !1, this.options.layoutAnchor !== !1 && i2 && !!i2.resumingFrom == !!this.resumingFrom && !i2.options.layoutScroll && i2.target && this.animationProgress !== 1 ? this.createRelativeTarget(i2, this.target, i2.target) : this.relativeParent = this.relativeTarget = void 0), s_.value && tx.calculatedTargetDeltas++);
    }
    getClosestProjectingParent() {
      if (this.parent && !P_(this.parent.latestValues) && !T_(this.parent.latestValues))
        return this.parent.isProjecting() ? this.parent : this.parent.getClosestProjectingParent();
    }
    isProjecting() {
      return !!((this.relativeTarget || this.targetDelta || this.options.layoutRoot) && this.layout);
    }
    createRelativeTarget(e3, t3, n3) {
      this.relativeParent = e3, this.linkedParentVersion = e3.layoutVersion, this.forceRelativeParentToResolveTarget(), this.relativeTarget = {
        x: {
          min: 0,
          max: 0
        },
        y: {
          min: 0,
          max: 0
        }
      }, this.relativeTargetOrigin = {
        x: {
          min: 0,
          max: 0
        },
        y: {
          min: 0,
          max: 0
        }
      }, kw(this.relativeTargetOrigin, t3, n3, this.options.layoutAnchor || void 0), _w(this.relativeTarget, this.relativeTargetOrigin);
    }
    removeRelativeTarget() {
      this.relativeParent = this.relativeTarget = void 0;
    }
    calcProjection() {
      const e3 = this.getLead(), t3 = !!this.resumingFrom || this !== e3;
      let n3 = !0;
      if ((this.isProjectionDirty || this.parent?.isProjectionDirty) && (n3 = !1), t3 && (this.isSharedProjectionDirty || this.isTransformDirty) && (n3 = !1), this.resolvedRelativeTargetAt === dg.timestamp && (n3 = !1), n3) return;
      const {
        layout: r3,
        layoutId: o3
      } = this.options;
      if (this.isTreeAnimating = !!(this.parent && this.parent.isTreeAnimating || this.currentAnimation || this.pendingAnimation), this.isTreeAnimating || (this.targetDelta = this.relativeTarget = void 0), !this.layout || !r3 && !o3) return;
      _w(this.layoutCorrected, this.layout.layoutBox);
      const i2 = this.treeScale.x, a2 = this.treeScale.y;
      (function(e4, t4, n4, r4 = !1) {
        const o4 = n4.length;
        if (!o4) return;
        let i3, a3;
        t4.x = t4.y = 1;
        for (let s3 = 0; s3 < o4; s3++) {
          i3 = n4[s3], a3 = i3.projectionDelta;
          const {
            visualElement: o5
          } = i3.options;
          o5 && o5.props.style && o5.props.style.display === "contents" || (r4 && i3.options.layoutScroll && i3.scroll && i3 !== i3.root && (F_(e4.x, -i3.scroll.offset.x), F_(
            e4.y,
            -i3.scroll.offset.y
          )), a3 && (t4.x *= a3.x.scale, t4.y *= a3.y.scale, L_(e4, a3)), r4 && O_(i3.latestValues) && B_(e4, i3.latestValues, i3.layout?.layoutBox));
        }
        t4.x < $_ && t4.x > I_ && (t4.x = 1), t4.y < $_ && t4.y > I_ && (t4.y = 1);
      })(this.layoutCorrected, this.treeScale, this.path, t3), !e3.layout || e3.target || this.treeScale.x === 1 && this.treeScale.y === 1 || (e3.target = e3.layout.layoutBox, e3.targetWithTransforms = {
        x: {
          min: 0,
          max: 0
        },
        y: {
          min: 0,
          max: 0
        }
      });
      const {
        target: s2
      } = e3;
      s2 ? (this.projectionDelta && this.prevProjectionDelta ? (ww(
        this.prevProjectionDelta.x,
        this.projectionDelta.x
      ), ww(this.prevProjectionDelta.y, this.projectionDelta.y)) : this.createProjectionDeltas(), Cw(this.projectionDelta, this.layoutCorrected, s2, this.latestValues), this.treeScale.x === i2 && this.treeScale.y === a2 && Fw(this.projectionDelta.x, this.prevProjectionDelta.x) && Fw(this.projectionDelta.y, this.prevProjectionDelta.y) || (this.hasProjected = !0, this.scheduleRender(), this.notifyListeners("projectionUpdate", s2)), s_.value && tx.calculatedProjections++) : this.prevProjectionDelta && (this.createProjectionDeltas(), this.scheduleRender());
    }
    hide() {
      this.isVisible = !1;
    }
    show() {
      this.isVisible = !0;
    }
    scheduleRender(e3 = !0) {
      if (this.options.visualElement?.scheduleRender(), e3) {
        const e4 = this.getStack();
        e4 && e4.scheduleRender();
      }
      this.resumingFrom && !this.resumingFrom.instance && (this.resumingFrom = void 0);
    }
    createProjectionDeltas() {
      this.prevProjectionDelta = {
        x: {
          translate: 0,
          scale: 1,
          origin: 0,
          originPoint: 0
        },
        y: {
          translate: 0,
          scale: 1,
          origin: 0,
          originPoint: 0
        }
      }, this.projectionDelta = {
        x: {
          translate: 0,
          scale: 1,
          origin: 0,
          originPoint: 0
        },
        y: {
          translate: 0,
          scale: 1,
          origin: 0,
          originPoint: 0
        }
      }, this.projectionDeltaWithTransform = {
        x: {
          translate: 0,
          scale: 1,
          origin: 0,
          originPoint: 0
        },
        y: {
          translate: 0,
          scale: 1,
          origin: 0,
          originPoint: 0
        }
      };
    }
    setAnimationOrigin(e3, t3 = !1, n3) {
      const r3 = this.snapshot, o3 = r3 ? r3.latestValues : {}, i2 = {
        ...this.latestValues
      }, a2 = {
        x: {
          translate: 0,
          scale: 1,
          origin: 0,
          originPoint: 0
        },
        y: {
          translate: 0,
          scale: 1,
          origin: 0,
          originPoint: 0
        }
      };
      this.relativeParent && this.relativeParent.options.layoutRoot || (this.relativeTarget = this.relativeTargetOrigin = void 0), this.attemptToResolveRelativeTarget = !t3;
      const s2 = {
        x: {
          min: 0,
          max: 0
        },
        y: {
          min: 0,
          max: 0
        }
      }, c2 = (r3 ? r3.source : void 0) !== (this.layout ? this.layout.source : void 0), l2 = this.getStack(), u2 = !l2 || l2.members.length <= 1, d2 = !!(c2 && !u2 && this.options.crossfade === !0 && !this.path.some(Cx));
      let f2;
      this.animationProgress = 0;
      const h2 = n3?.interpolateProjection(e3);
      this.mixTargetDelta = (t4) => {
        const n4 = t4 / 1e3, r4 = h2?.(n4);
        var l3, p2, m2, g2, y2, v2;
        r4 ? (a2.x.translate = r4.x, a2.x.scale = Yg(e3.x.scale, 1, n4), a2.x.origin = e3.x.origin, a2.x.originPoint = e3.x.originPoint, a2.y.translate = r4.y, a2.y.scale = Yg(
          e3.y.scale,
          1,
          n4
        ), a2.y.origin = e3.y.origin, a2.y.originPoint = e3.y.originPoint) : (xx(a2.x, e3.x, n4), xx(a2.y, e3.y, n4)), this.setTargetDelta(a2), this.relativeTarget && this.relativeTargetOrigin && this.layout && this.relativeParent && this.relativeParent.layout && (kw(s2, this.layout.layoutBox, this.relativeParent.layout.layoutBox, this.options.layoutAnchor || void 0), m2 = this.relativeTarget, g2 = this.relativeTargetOrigin, y2 = s2, v2 = n4, Ex(m2.x, g2.x, y2.x, v2), Ex(m2.y, g2.y, y2.y, v2), f2 && (l3 = this.relativeTarget, p2 = f2, Nw(l3.x, p2.x) && Nw(l3.y, p2.y)) && (this.isProjectionDirty = !1), f2 || (f2 = {
          x: {
            min: 0,
            max: 0
          },
          y: {
            min: 0,
            max: 0
          }
        }), _w(f2, this.relativeTarget)), c2 && (this.animationValues = i2, (function(e4, t5, n5, r5, o4, i3) {
          o4 ? (e4.opacity = Yg(0, n5.opacity ?? 1, Ww(r5)), e4.opacityExit = Yg(t5.opacity ?? 1, 0, Kw(r5))) : i3 && (e4.opacity = Yg(t5.opacity ?? 1, n5.opacity ?? 1, r5));
          for (let a3 = 0; a3 < zw; a3++) {
            const o5 = Ab[a3];
            let i4 = Hw(t5, o5), s3 = Hw(n5, o5);
            i4 === void 0 && s3 === void 0 || (i4 || (i4 = 0), s3 || (s3 = 0), i4 === 0 || s3 === 0 || Uw(i4) === Uw(s3) ? (e4[o5] = Math.max(Yg(Bw(i4), Bw(s3), r5), 0), (Dg.test(
              s3
            ) || Dg.test(i4)) && (e4[o5] += "%")) : e4[o5] = s3);
          }
          (t5.rotate || n5.rotate) && (e4.rotate = Yg(t5.rotate || 0, n5.rotate || 0, r5));
        })(i2, o3, this.latestValues, n4, d2, u2)), r4 && r4.rotate !== void 0 && (this.animationValues || (this.animationValues = i2), this.animationValues.pathRotation = r4.rotate), this.root.scheduleUpdateProjection(), this.scheduleRender(), this.animationProgress = n4;
      }, this.mixTargetDelta(this.options.layoutRoot ? 1e3 : 0);
    }
    startAnimation(e3) {
      this.notifyListeners("animationStart"), this.currentAnimation?.stop(), this.resumingFrom?.currentAnimation?.stop(), this.pendingAnimation && (ug(this.pendingAnimation), this.pendingAnimation = void 0), this.pendingAnimation = lg.update(() => {
        ex.hasAnimatedSinceResize = !0, this.motionValue || (this.motionValue = Fv(0)), this.motionValue.jump(0, !1), this.currentAnimationIsShared = !1, this.currentAnimation = Gw(this.motionValue, [0, 1e3], {
          ...e3,
          velocity: 0,
          isSync: !0,
          onUpdate: (t3) => {
            this.mixTargetDelta(t3), e3.onUpdate && e3.onUpdate(t3);
          },
          onComplete: () => {
            e3.onComplete && e3.onComplete(), this.completeAnimation();
          }
        }), this.resumingFrom && (this.resumingFrom.currentAnimation = this.currentAnimation, this.resumingFrom.currentAnimationIsShared = !0), this.pendingAnimation = void 0;
      });
    }
    completeAnimation() {
      this.resumingFrom && (this.resumingFrom.currentAnimation = void 0, this.resumingFrom.currentAnimationIsShared = void 0, this.resumingFrom.preserveOpacity = void 0);
      const e3 = this.getStack();
      e3 && e3.exitAnimationComplete(), this.resumingFrom = this.currentAnimation = this.animationValues = void 0, this.notifyListeners("animationComplete");
    }
    finishAnimation() {
      this.currentAnimation && (this.mixTargetDelta && this.mixTargetDelta(1e3), this.currentAnimation.stop()), this.completeAnimation();
    }
    applyTransformsToTarget() {
      const e3 = this.getLead();
      let {
        targetWithTransforms: t3,
        target: n3,
        layout: r3,
        latestValues: o3
      } = e3;
      if (t3 && n3 && r3) {
        if (this !== e3 && this.layout && r3 && Px(this.options.animationType, this.layout.layoutBox, r3.layoutBox)) {
          n3 = this.target || {
            x: {
              min: 0,
              max: 0
            },
            y: {
              min: 0,
              max: 0
            }
          };
          const t4 = xw(this.layout.layoutBox.x);
          n3.x.min = e3.target.x.min, n3.x.max = n3.x.min + t4;
          const r4 = xw(this.layout.layoutBox.y);
          n3.y.min = e3.target.y.min, n3.y.max = n3.y.min + r4;
        }
        _w(t3, n3), B_(t3, o3), Cw(this.projectionDeltaWithTransform, this.layoutCorrected, t3, o3);
      }
    }
    registerSharedNode(e3, t3) {
      this.sharedNodes.has(e3) || this.sharedNodes.set(e3, new Jw()), this.sharedNodes.get(e3).add(
        t3
      );
      const n3 = t3.options.initialPromotionConfig;
      t3.promote({
        transition: n3 ? n3.transition : void 0,
        preserveFollowOpacity: n3 && n3.shouldPreserveFollowOpacity ? n3.shouldPreserveFollowOpacity(t3) : void 0
      });
    }
    isLead() {
      const e3 = this.getStack();
      return !e3 || e3.lead === this;
    }
    getLead() {
      const {
        layoutId: e3
      } = this.options;
      return e3 && this.getStack()?.lead || this;
    }
    getPrevLead() {
      const {
        layoutId: e3
      } = this.options;
      return e3 ? this.getStack()?.prevLead : void 0;
    }
    getStack() {
      const {
        layoutId: e3
      } = this.options;
      if (e3) return this.root.sharedNodes.get(e3);
    }
    promote({
      needsReset: e3,
      transition: t3,
      preserveFollowOpacity: n3
    } = {}) {
      const r3 = this.getStack();
      r3 && r3.promote(this, n3), e3 && (this.projectionDelta = void 0, this.needsReset = !0), t3 && this.setOptions({
        transition: t3
      });
    }
    relegate() {
      const e3 = this.getStack();
      return !!e3 && e3.relegate(this);
    }
    resetSkewAndRotation() {
      const {
        visualElement: e3
      } = this.options;
      if (!e3) return;
      let t3 = !1;
      const {
        latestValues: n3
      } = e3;
      if ((n3.z || n3.rotate || n3.rotateX || n3.rotateY || n3.rotateZ || n3.skewX || n3.skewY) && (t3 = !0), !t3) return;
      const r3 = {};
      n3.z && ox("z", e3, r3, this.animationValues);
      for (let o3 = 0; o3 < nx.length; o3++) ox(`rotate${nx[o3]}`, e3, r3, this.animationValues), ox(`skew${nx[o3]}`, e3, r3, this.animationValues);
      e3.render();
      for (const o3 in r3) e3.setStaticValue(o3, r3[o3]), this.animationValues && (this.animationValues[o3] = r3[o3]);
      e3.scheduleRender();
    }
    applyProjectionStyles(e3, t3) {
      if (!this.instance || this.isSVG) return;
      if (!this.isVisible) return void (e3.visibility = "hidden");
      const n3 = this.getTransformTemplate();
      if (this.needsReset) return this.needsReset = !1, e3.visibility = "", e3.opacity = "", e3.pointerEvents = Qw(t3?.pointerEvents) || "", void (e3.transform = n3 ? n3(this.latestValues, "") : "none");
      const r3 = this.getLead();
      if (!this.projectionDelta || !this.layout || !r3.target) return this.options.layoutId && (e3.opacity = this.latestValues.opacity !== void 0 ? this.latestValues.opacity : 1, e3.pointerEvents = Qw(t3?.pointerEvents) || ""), void (this.hasProjected && !O_(this.latestValues) && (e3.transform = n3 ? n3({}, "") : "none", this.hasProjected = !1));
      e3.visibility = "";
      const o3 = r3.animationValues || r3.latestValues;
      this.applyTransformsToTarget();
      let i2 = (function(e4, t4, n4) {
        let r4 = "";
        const o4 = e4.x.translate / t4.x, i3 = e4.y.translate / t4.y, a3 = n4?.z || 0;
        if ((o4 || i3 || a3) && (r4 = `translate3d(${o4}px, ${i3}px, ${a3}px) `), t4.x === 1 && t4.y === 1 || (r4 += `scale(${1 / t4.x}, ${1 / t4.y}) `), n4) {
          const {
            transformPerspective: e5,
            rotate: t5,
            pathRotation: o5,
            rotateX: i4,
            rotateY: a4,
            skewX: s4,
            skewY: c3
          } = n4;
          e5 && (r4 = `perspective(${e5}px) ${r4}`), t5 && (r4 += `rotate(${t5}deg) `), o5 && (r4 += `rotate(${o5}deg) `), i4 && (r4 += `rotateX(${i4}deg) `), a4 && (r4 += `rotateY(${a4}deg) `), s4 && (r4 += `skewX(${s4}deg) `), c3 && (r4 += `skewY(${c3}deg) `);
        }
        const s3 = e4.x.scale * t4.x, c2 = e4.y.scale * t4.y;
        return s3 === 1 && c2 === 1 || (r4 += `scale(${s3}, ${c2})`), r4 || "none";
      })(this.projectionDeltaWithTransform, this.treeScale, o3);
      n3 && (i2 = n3(o3, i2)), e3.transform = i2;
      const {
        x: a2,
        y: s2
      } = this.projectionDelta;
      e3.transformOrigin = `${100 * a2.origin}% ${100 * s2.origin}% 0`, r3.animationValues ? e3.opacity = r3 === this ? o3.opacity ?? this.latestValues.opacity ?? 1 : this.preserveOpacity ? this.latestValues.opacity : o3.opacityExit : e3.opacity = r3 === this ? o3.opacity !== void 0 ? o3.opacity : "" : o3.opacityExit !== void 0 ? o3.opacityExit : 0;
      for (const c2 in Y_) {
        if (o3[c2] === void 0) continue;
        const {
          correct: t4,
          applyTo: n4,
          isCSSVariable: a3
        } = Y_[c2], s3 = i2 === "none" ? o3[c2] : t4(o3[c2], r3);
        if (n4) {
          const t5 = n4.length;
          for (let r4 = 0; r4 < t5; r4++) e3[n4[r4]] = s3;
        } else a3 ? this.options.visualElement.renderState.vars[c2] = s3 : e3[c2] = s3;
      }
      this.options.layoutId && (e3.pointerEvents = r3 === this ? Qw(t3?.pointerEvents) || "" : "none");
    }
    clearSnapshot() {
      this.resumeFrom = this.snapshot = void 0;
    }
    resetTree() {
      this.root.nodes.forEach((e3) => e3.currentAnimation?.stop()), this.root.nodes.forEach(fx), this.root.sharedNodes.clear();
    }
  };
}
function sx(e2) {
  e2.updateLayout();
}
function cx(e2) {
  const t2 = e2.resumeFrom?.snapshot || e2.snapshot;
  if (e2.isLead() && e2.layout && t2 && e2.hasListeners("didUpdate")) {
    const {
      layoutBox: n2,
      measuredBox: r2
    } = e2.layout, {
      animationType: o2
    } = e2.options, i2 = t2.source !== e2.layout.source;
    if (o2 === "size") Vw((e3) => {
      const r3 = i2 ? t2.measuredBox[e3] : t2.layoutBox[e3], o3 = xw(r3);
      r3.min = n2[e3].min, r3.max = r3.min + o3;
    });
    else if (o2 === "x" || o2 === "y") {
      const e3 = o2 === "x" ? "y" : "x";
      bw(i2 ? t2.measuredBox[e3] : t2.layoutBox[e3], n2[e3]);
    } else Px(o2, t2.layoutBox, n2) && Vw((r3) => {
      const o3 = i2 ? t2.measuredBox[r3] : t2.layoutBox[r3], a3 = xw(n2[r3]);
      o3.max = o3.min + a3, e2.relativeTarget && !e2.currentAnimation && (e2.isProjectionDirty = !0, e2.relativeTarget[r3].max = e2.relativeTarget[r3].min + a3);
    });
    const a2 = {
      x: {
        translate: 0,
        scale: 1,
        origin: 0,
        originPoint: 0
      },
      y: {
        translate: 0,
        scale: 1,
        origin: 0,
        originPoint: 0
      }
    };
    Cw(a2, n2, t2.layoutBox);
    const s2 = {
      x: {
        translate: 0,
        scale: 1,
        origin: 0,
        originPoint: 0
      },
      y: {
        translate: 0,
        scale: 1,
        origin: 0,
        originPoint: 0
      }
    };
    i2 ? Cw(s2, e2.applyTransform(r2, !0), t2.measuredBox) : Cw(s2, n2, t2.layoutBox);
    const c2 = !Dw(a2);
    let l2 = !1;
    if (!e2.resumeFrom) {
      const r3 = e2.getClosestProjectingParent();
      if (r3 && !r3.resumeFrom) {
        const {
          snapshot: o3,
          layout: i3
        } = r3;
        if (o3 && i3) {
          const a3 = e2.options.layoutAnchor || void 0, s3 = {
            x: {
              min: 0,
              max: 0
            },
            y: {
              min: 0,
              max: 0
            }
          };
          kw(s3, t2.layoutBox, o3.layoutBox, a3);
          const c3 = {
            x: {
              min: 0,
              max: 0
            },
            y: {
              min: 0,
              max: 0
            }
          };
          kw(c3, n2, i3.layoutBox, a3), Iw(s3, c3) || (l2 = !0), r3.options.layoutRoot && (e2.relativeTarget = c3, e2.relativeTargetOrigin = s3, e2.relativeParent = r3);
        }
      }
    }
    e2.notifyListeners("didUpdate", {
      layout: n2,
      snapshot: t2,
      delta: s2,
      layoutDelta: a2,
      hasLayoutChanged: c2,
      hasRelativeLayoutChanged: l2
    });
  } else if (e2.isLead()) {
    const {
      onExitComplete: t3
    } = e2.options;
    t3 && t3();
  }
  e2.options.transition = void 0;
}
function lx(e2) {
  s_.value && tx.nodes++, e2.parent && (e2.isProjecting() || (e2.isProjectionDirty = e2.parent.isProjectionDirty), e2.isSharedProjectionDirty || (e2.isSharedProjectionDirty = !!(e2.isProjectionDirty || e2.parent.isProjectionDirty || e2.parent.isSharedProjectionDirty)), e2.isTransformDirty || (e2.isTransformDirty = e2.parent.isTransformDirty));
}
function ux(e2) {
  e2.isProjectionDirty = e2.isSharedProjectionDirty = e2.isTransformDirty = !1;
}
function dx(e2) {
  e2.clearSnapshot();
}
function fx(e2) {
  e2.clearMeasurements();
}
function hx(e2) {
  e2.isLayoutDirty = !0, e2.updateLayout();
}
function px(e2) {
  e2.isLayoutDirty = !1;
}
function mx(e2) {
  e2.isAnimationBlocked && e2.layout && !e2.isLayoutDirty && (e2.snapshot = e2.layout, e2.isLayoutDirty = !0);
}
function gx(e2) {
  const {
    visualElement: t2
  } = e2.options;
  t2 && t2.getProps().onBeforeLayoutMeasure && t2.notify("BeforeLayoutMeasure"), e2.resetTransform();
}
function yx(e2) {
  e2.finishAnimation(), e2.targetDelta = e2.relativeTarget = e2.target = void 0, e2.isProjectionDirty = !0;
}
function vx(e2) {
  e2.resolveTargetDelta();
}
function bx(e2) {
  e2.calcProjection();
}
function _x(e2) {
  e2.resetSkewAndRotation();
}
function wx(e2) {
  e2.removeLeadSnapshot();
}
function xx(e2, t2, n2) {
  e2.translate = Yg(t2.translate, 0, n2), e2.scale = Yg(t2.scale, 1, n2), e2.origin = t2.origin, e2.originPoint = t2.originPoint;
}
function Ex(e2, t2, n2, r2) {
  e2.min = Yg(t2.min, n2.min, r2), e2.max = Yg(t2.max, n2.max, r2);
}
function Cx(e2) {
  return e2.animationValues && e2.animationValues.opacityExit !== void 0;
}
var Sx = {
  duration: 0.45,
  ease: [0.4, 0, 0.1, 1]
}, Rx = (e2) => typeof navigator < "u" && navigator.userAgent && navigator.userAgent.toLowerCase().includes(e2), kx = Rx("applewebkit/") && !Rx("chrome/") ? Math.round : Nm;
function Ax(e2) {
  e2.min = kx(e2.min), e2.max = kx(e2.max);
}
function Px(e2, t2, n2) {
  return e2 === "position" || e2 === "preserve-aspect" && (r2 = $w(t2), o2 = $w(n2), i2 = 0.2, !(Math.abs(
    r2 - o2
  ) <= i2));
  var r2, o2, i2;
}
function Ox(e2) {
  return e2 !== e2.root && e2.scroll?.wasRoot;
}
var Tx = ax({
  attachResizeListener: (e2, t2) => qw(e2, "resize", t2),
  measureScroll: () => ({
    x: document.documentElement.scrollLeft || document.body?.scrollLeft || 0,
    y: document.documentElement.scrollTop || document.body?.scrollTop || 0
  }),
  checkIsScrollRoot: () => !0
}), jx = {
  current: void 0
}, Mx = ax({
  measureScroll: (e2) => ({
    x: e2.scrollLeft,
    y: e2.scrollTop
  }),
  defaultParent: () => {
    if (!jx.current) {
      const e2 = new Tx({});
      e2.mount(window), e2.setOptions({
        layoutScroll: !0
      }), jx.current = e2;
    }
    return jx.current;
  },
  resetTransform: (e2, t2) => {
    e2.style.transform = t2 !== void 0 ? t2 : "none";
  },
  checkIsScrollRoot: (e2) => window.getComputedStyle(e2).position === "fixed"
}), Dx = (0, Re.createContext)({
  transformPagePoint: (e2) => e2,
  isStatic: !1,
  reducedMotion: "never"
});
function Nx(e2, t2) {
  if (typeof e2 == "function") return e2(t2);
  e2 != null && (e2.current = t2);
}
function Lx(...e2) {
  return Re.useCallback(/* @__PURE__ */ (function(...e3) {
    return (t2) => {
      let n2 = !1;
      const r2 = e3.map((e4) => {
        const r3 = Nx(e4, t2);
        return n2 || typeof r3 != "function" || (n2 = !0), r3;
      });
      if (n2) return () => {
        for (let t3 = 0; t3 < r2.length; t3++) {
          const n3 = r2[t3];
          typeof n3 == "function" ? n3() : Nx(e3[t3], null);
        }
      };
    };
  })(...e2), e2);
}
var Ix = class extends Re.Component {
  getSnapshotBeforeUpdate(e2) {
    const t2 = this.props.childRef.current;
    if (Tb(t2) && e2.isPresent && !this.props.isPresent && this.props.pop !== !1) {
      const e3 = t2.offsetParent, n2 = Tb(e3) && e3.offsetWidth || 0, r2 = Tb(e3) && e3.offsetHeight || 0, o2 = getComputedStyle(t2), i2 = this.props.sizeRef.current;
      i2.height = parseFloat(o2.height), i2.width = parseFloat(o2.width), i2.top = t2.offsetTop, i2.left = t2.offsetLeft, i2.right = n2 - i2.width - i2.left, i2.bottom = r2 - i2.height - i2.top, i2.direction = o2.direction;
    }
    return null;
  }
  componentDidUpdate() {
  }
  render() {
    return this.props.children;
  }
};
function $x({
  children: e2,
  isPresent: t2,
  anchorX: n2,
  anchorY: r2,
  root: o2,
  pop: i2
}) {
  const a2 = (0, Re.useId)(), s2 = (0, Re.useRef)(null), c2 = (0, Re.useRef)({
    width: 0,
    height: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    direction: "ltr"
  }), {
    nonce: l2
  } = (0, Re.useContext)(Dx), u2 = i2 !== !1 ? e2.props?.ref ?? e2?.ref : void 0, d2 = Lx(s2, u2);
  return (0, Re.useInsertionEffect)(() => {
    const {
      width: e3,
      height: u3,
      top: d3,
      left: f2,
      right: h2,
      bottom: p2,
      direction: m2
    } = c2.current;
    if (t2 || i2 === !1 || !s2.current || !e3 || !u3) return;
    const g2 = s2.current, y2 = m2 === "rtl", v2 = n2 === "left" ? y2 ? "right" : "left" : y2 ? "left" : "right", b2 = r2 === "bottom" ? "bottom" : "top", _2 = `${v2}: ${v2 === "left" ? f2 : h2}`, w2 = `${b2}: ${b2 === "top" ? d3 : p2}`;
    if (g2.dataset.motionPopId = a2, typeof g2.animate == "function") {
      const t3 = {
        position: "absolute",
        width: `${e3}px`,
        height: `${u3}px`,
        [v2]: `${v2 === "left" ? f2 : h2}px`,
        [b2]: `${b2 === "top" ? d3 : p2}px`
      }, n3 = g2.animate([t3, t3], {
        duration: 0,
        fill: "forwards"
      }), r3 = typeof n3.effect?.getKeyframes == "function" ? n3.effect.getKeyframes()[0] : void 0;
      if (!r3 || "position" in r3) return () => {
        try {
          n3.cancel();
        } catch {
        }
        g2.removeAttribute("data-motion-pop-id");
      };
      n3.cancel();
    }
    const x2 = document.createElement("style");
    l2 && (x2.nonce = l2);
    const E2 = o2 ?? document.head;
    return E2.appendChild(x2), x2.sheet && x2.sheet.insertRule(`
          [data-motion-pop-id="${a2}"] {
            position: absolute !important;
            width: ${e3}px !important;
            height: ${u3}px !important;
            ${_2}px !important;
            ${w2}px !important;
          }
        `), () => {
      g2.removeAttribute("data-motion-pop-id"), E2.contains(x2) && E2.removeChild(x2);
    };
  }, [t2]), (0, Me.jsx)(Ix, {
    isPresent: t2,
    childRef: s2,
    sizeRef: c2,
    pop: i2,
    children: i2 === !1 ? e2 : Re.cloneElement(e2, {
      ref: d2
    })
  });
}
var Fx = ({
  children: e2,
  initial: t2,
  isPresent: n2,
  onExitComplete: r2,
  custom: o2,
  presenceAffectsLayout: i2,
  mode: a2,
  anchorX: s2,
  anchorY: c2,
  root: l2
}) => {
  const u2 = xm(Vx), d2 = (0, Re.useId)(), f2 = (0, Re.useRef)(n2), h2 = (0, Re.useRef)(r2);
  Em(() => {
    f2.current = n2, h2.current = r2;
  });
  let p2 = !0, m2 = (0, Re.useMemo)(() => (p2 = !1, {
    id: d2,
    initial: t2,
    isPresent: n2,
    custom: o2,
    onExitComplete: (e3) => {
      u2.set(e3, !0);
      for (const t3 of u2.values())
        if (!t3) return;
      r2 && r2();
    },
    register: (e3) => (u2.set(e3, !1), () => {
      u2.delete(e3), !f2.current && !u2.size && h2.current?.();
    })
  }), [n2, u2, r2]);
  return i2 && p2 && (m2 = {
    ...m2
  }), (0, Re.useMemo)(() => {
    u2.forEach((e3, t3) => u2.set(t3, !1));
  }, [n2]), Re.useEffect(() => {
    !n2 && !u2.size && r2 && r2();
  }, [n2]), e2 = (0, Me.jsx)($x, {
    pop: a2 === "popLayout",
    isPresent: n2,
    anchorX: s2,
    anchorY: c2,
    root: l2,
    children: e2
  }), (0, Me.jsx)(Cm.Provider, {
    value: m2,
    children: e2
  });
};
function Vx() {
  return /* @__PURE__ */ new Map();
}
function zx(e2 = !0) {
  const t2 = (0, Re.useContext)(Cm);
  if (t2 === null) return [!0, null];
  const {
    isPresent: n2,
    onExitComplete: r2,
    register: o2
  } = t2, i2 = (0, Re.useId)();
  (0, Re.useEffect)(() => {
    if (e2) return o2(i2);
  }, [e2]);
  const a2 = (0, Re.useCallback)(() => e2 && r2 && r2(i2), [i2, r2, e2]);
  return !n2 && r2 ? [!1, a2] : [!0];
}
function Bx() {
  return (e2 = (0, Re.useContext)(Cm)) === null || e2.isPresent;
  var e2;
}
var Ux = (e2) => e2.key || "";
function Hx(e2) {
  const t2 = [];
  return Re.Children.forEach(e2, (e3) => {
    (0, Re.isValidElement)(e3) && t2.push(e3);
  }), t2;
}
var Wx = ({
  children: e2,
  custom: t2,
  initial: n2 = !0,
  onExitComplete: r2,
  presenceAffectsLayout: o2 = !0,
  mode: i2 = "sync",
  propagate: a2 = !1,
  anchorX: s2 = "left",
  anchorY: c2 = "top",
  root: l2
}) => {
  const [u2, d2] = zx(a2), f2 = (0, Re.useMemo)(() => Hx(e2), [e2]), h2 = a2 && !u2 ? [] : f2.map(Ux), p2 = (0, Re.useRef)(!0), m2 = (0, Re.useRef)(f2), g2 = xm(() => /* @__PURE__ */ new Map()), y2 = (0, Re.useRef)(
    /* @__PURE__ */ new Set()
  ), [v2, b2] = (0, Re.useState)(f2), [_2, w2] = (0, Re.useState)(f2);
  Em(() => {
    p2.current = !1, m2.current = f2;
    for (let e3 = 0; e3 < _2.length; e3++) {
      const t3 = Ux(_2[e3]);
      h2.includes(t3) ? (g2.delete(t3), y2.current.delete(t3)) : g2.get(t3) !== !0 && g2.set(t3, !1);
    }
  }, [_2, h2.length, h2.join("-")]);
  const x2 = [];
  if (f2 !== v2) {
    let e3 = [...f2];
    for (let t3 = 0; t3 < _2.length; t3++) {
      const n3 = _2[t3], r3 = Ux(n3);
      h2.includes(r3) || (e3.splice(t3, 0, n3), x2.push(n3));
    }
    return i2 === "wait" && x2.length && (e3 = x2), w2(Hx(e3)), b2(f2), null;
  }
  const {
    forceRender: E2
  } = (0, Re.useContext)(wm);
  return (0, Me.jsx)(Me.Fragment, {
    children: _2.map((e3) => {
      const v3 = Ux(e3), b3 = !(a2 && !u2) && (f2 === _2 || h2.includes(v3));
      return (0, Me.jsx)(Fx, {
        isPresent: b3,
        initial: !(p2.current && !n2) && void 0,
        custom: t2,
        presenceAffectsLayout: o2,
        mode: i2,
        root: l2,
        onExitComplete: b3 ? void 0 : () => {
          if (y2.current.has(v3) || !g2.has(v3)) return;
          y2.current.add(v3), g2.set(v3, !0);
          let e4 = !0;
          g2.forEach((t3) => {
            t3 || (e4 = !1);
          }), e4 && (E2?.(), w2(m2.current), a2 && d2?.(), r2 && r2());
        },
        anchorX: s2,
        anchorY: c2,
        children: e3
      }, v3);
    })
  });
}, Kx = (0, Re.createContext)({
  strict: !1
}), Xx = {
  animation: [
    "animate",
    "variants",
    "whileHover",
    "whileTap",
    "exit",
    "whileInView",
    "whileFocus",
    "whileDrag"
  ],
  exit: ["exit"],
  drag: ["drag", "dragControls"],
  focus: ["whileFocus"],
  hover: ["whileHover", "onHoverStart", "onHoverEnd"],
  tap: ["whileTap", "onTap", "onTapStart", "onTapCancel"],
  pan: ["onPan", "onPanStart", "onPanSessionStart", "onPanEnd"],
  inView: ["whileInView", "onViewportEnter", "onViewportLeave"],
  layout: ["layout", "layoutId"]
}, Gx = !1;
function qx() {
  return (function() {
    if (Gx) return;
    const e2 = {};
    for (const t2 in Xx) e2[t2] = {
      isEnabled: (e3) => Xx[t2].some((t3) => !!e3[t3])
    };
    E_(e2), Gx = !0;
  })(), x_;
}
function Zx(e2) {
  const t2 = qx();
  for (const n2 in e2) t2[n2] = {
    ...t2[n2],
    ...e2[n2]
  };
  E_(t2);
}
var Yx = /* @__PURE__ */ new Set([
  "animate",
  "exit",
  "variants",
  "initial",
  "style",
  "values",
  "variants",
  "transition",
  "transformTemplate",
  "custom",
  "inherit",
  "onBeforeLayoutMeasure",
  "onAnimationStart",
  "onAnimationComplete",
  "onUpdate",
  "onDragStart",
  "onDrag",
  "onDragEnd",
  "onMeasureDragConstraints",
  "onDirectionLock",
  "onDragTransitionEnd",
  "_dragX",
  "_dragY",
  "onHoverStart",
  "onHoverEnd",
  "onViewportEnter",
  "onViewportLeave",
  "globalTapTarget",
  "propagate",
  "ignoreStrict",
  "viewport"
]);
function Qx(e2) {
  return e2.startsWith("while") || e2.startsWith("drag") && e2 !== "draggable" || e2.startsWith(
    "layout"
  ) || e2.startsWith("onTap") || e2.startsWith("onPan") || e2.startsWith("onLayout") || Yx.has(e2);
}
var Jx, eE, tE = o({
  default: () => Jx
}), nE = t(() => {
  throw Jx = {}, new Error(
    'Could not resolve "@emotion/is-prop-valid" imported by "framer-motion". Is it installed?'
  );
}), rE = (e2) => !Qx(e2);
try {
  typeof (eE = (nE(), n(tE)).default) == "function" && (rE = (e2) => e2.startsWith("on") ? !Qx(e2) : eE(
    e2
  ));
} catch {
}
var oE = (0, Re.createContext)({});
function iE(e2) {
  const {
    initial: t2,
    animate: n2
  } = (function(e3, t3) {
    if (g_(e3)) {
      const {
        initial: t4,
        animate: n3
      } = e3;
      return {
        initial: t4 === !1 || h_(t4) ? t4 : void 0,
        animate: h_(n3) ? n3 : void 0
      };
    }
    return e3.inherit !== !1 ? t3 : {};
  })(e2, (0, Re.useContext)(oE));
  return (0, Re.useMemo)(() => ({
    initial: t2,
    animate: n2
  }), [aE(t2), aE(n2)]);
}
function aE(e2) {
  return Array.isArray(e2) ? e2.join(" ") : e2;
}
var sE = () => ({
  style: {},
  transform: {},
  transformOrigin: {},
  vars: {}
});
function cE(e2, t2, n2) {
  for (const r2 in t2) rb(t2[r2]) || Q_(r2, n2) || (e2[r2] = t2[r2]);
}
function lE(e2, t2) {
  const n2 = {};
  return cE(n2, e2.style || {}, e2), Object.assign(n2, (function({
    transformTemplate: e3
  }, t3) {
    return (0, Re.useMemo)(() => {
      const n3 = {
        style: {},
        transform: {},
        transformOrigin: {},
        vars: {}
      };
      return K_(n3, t3, e3), Object.assign({}, n3.vars, n3.style);
    }, [t3]);
  })(e2, t2)), n2;
}
function uE(e2, t2) {
  const n2 = {}, r2 = lE(e2, t2);
  return e2.drag && e2.dragListener !== !1 && (n2.draggable = !1, r2.userSelect = r2.WebkitUserSelect = r2.WebkitTouchCallout = "none", r2.touchAction = e2.drag === !0 ? "none" : "pan-" + (e2.drag === "x" ? "y" : "x")), e2.tabIndex === void 0 && (e2.onTap || e2.onTapStart || e2.whileTap) && (n2.tabIndex = 0), n2.style = r2, n2;
}
var dE = () => ({
  style: {},
  transform: {},
  transformOrigin: {},
  vars: {},
  attrs: {}
});
function fE(e2, t2, n2, r2) {
  const o2 = (0, Re.useMemo)(() => {
    const n3 = {
      style: {},
      transform: {},
      transformOrigin: {},
      vars: {},
      attrs: {}
    };
    return ow(n3, t2, aw(r2), e2.transformTemplate, e2.style), {
      ...n3.attrs,
      style: {
        ...n3.style
      }
    };
  }, [t2]);
  if (e2.style) {
    const t3 = {};
    cE(t3, e2.style, e2), o2.style = {
      ...t3,
      ...o2.style
    };
  }
  return o2;
}
var hE = [
  "animate",
  "circle",
  "defs",
  "desc",
  "ellipse",
  "g",
  "image",
  "line",
  "filter",
  "marker",
  "mask",
  "metadata",
  "path",
  "pattern",
  "polygon",
  "polyline",
  "rect",
  "stop",
  "switch",
  "symbol",
  "svg",
  "text",
  "tspan",
  "use",
  "view"
];
function pE(e2) {
  return typeof e2 == "string" && !e2.includes("-") && !!(hE.indexOf(e2) > -1 || /[A-Z]/u.test(e2));
}
function mE(e2, t2, n2, {
  latestValues: r2
}, o2, i2 = !1, a2) {
  const s2 = (a2 ?? pE(e2) ? fE : uE)(t2, r2, o2, e2), c2 = (function(e3, t3, n3) {
    const r3 = {};
    for (const o3 in e3) o3 === "values" && typeof e3.values == "object" || rb(e3[o3]) || (rE(o3) || n3 === !0 && Qx(o3) || !t3 && !Qx(o3) || e3.draggable && o3.startsWith("onDrag")) && (r3[o3] = e3[o3]);
    return r3;
  })(t2, typeof e2 == "string", i2), l2 = e2 !== Re.Fragment ? {
    ...c2,
    ...s2,
    ref: n2
  } : {}, {
    children: u2
  } = t2, d2 = (0, Re.useMemo)(() => rb(u2) ? u2.get() : u2, [u2]);
  return (0, Re.createElement)(e2, {
    ...l2,
    children: d2
  });
}
function gE(e2, t2, n2, r2) {
  const o2 = {}, i2 = r2(e2, {});
  for (const f2 in i2) o2[f2] = Qw(i2[f2]);
  let {
    initial: a2,
    animate: s2
  } = e2;
  const c2 = g_(e2), l2 = y_(e2);
  t2 && l2 && !c2 && e2.inherit !== !1 && (a2 === void 0 && (a2 = t2.initial), s2 === void 0 && (s2 = t2.animate));
  let u2 = !!n2 && n2.initial === !1;
  u2 = u2 || a2 === !1;
  const d2 = u2 ? s2 : a2;
  if (d2 && typeof d2 != "boolean" && !f_(d2)) {
    const t3 = Array.isArray(d2) ? d2 : [d2];
    for (let n3 = 0; n3 < t3.length; n3++) {
      const r3 = Yv(e2, t3[n3]);
      if (r3) {
        const {
          transitionEnd: e3,
          transition: t4,
          ...n4
        } = r3;
        for (const r4 in n4) {
          let e4 = n4[r4];
          Array.isArray(e4) && (e4 = e4[u2 ? e4.length - 1 : 0]), e4 !== null && (o2[r4] = e4);
        }
        for (const r4 in e3) o2[r4] = e3[r4];
      }
    }
  }
  return o2;
}
var yE = (e2) => (t2, n2) => {
  const r2 = (0, Re.useContext)(oE), o2 = (0, Re.useContext)(Cm), i2 = () => (function({
    scrapeMotionValuesFromProps: e3,
    createRenderState: t3
  }, n3, r3, o3) {
    return {
      latestValues: gE(n3, r3, o3, e3),
      renderState: t3()
    };
  })(e2, t2, r2, o2);
  return n2 ? i2() : xm(i2);
}, vE = yE({
  scrapeMotionValuesFromProps: J_,
  createRenderState: sE
}), bE = yE({
  scrapeMotionValuesFromProps: sw,
  createRenderState: dE
}), _E = /* @__PURE__ */ Symbol.for("motionComponentSymbol");
function wE(e2, t2, n2) {
  const r2 = (0, Re.useRef)(n2);
  (0, Re.useInsertionEffect)(() => {
    r2.current = n2;
  });
  const o2 = (0, Re.useRef)(null);
  return (0, Re.useCallback)((n3) => {
    n3 && e2.onMount?.(n3), t2 && (n3 ? t2.mount(n3) : t2.unmount());
    const i2 = r2.current;
    if (typeof i2 == "function")
      if (n3) {
        const e3 = i2(n3);
        typeof e3 == "function" && (o2.current = e3);
      } else o2.current ? (o2.current(), o2.current = null) : i2(n3);
    else i2 && (i2.current = n3);
  }, [t2]);
}
var xE = (0, Re.createContext)({});
function EE(e2) {
  return e2 && typeof e2 == "object" && Object.prototype.hasOwnProperty.call(e2, "current");
}
function CE(e2, t2, n2, r2, o2, i2) {
  const {
    visualElement: a2
  } = (0, Re.useContext)(oE), s2 = (0, Re.useContext)(Kx), c2 = (0, Re.useContext)(Cm), l2 = (0, Re.useContext)(Dx), u2 = l2.reducedMotion, d2 = l2.skipAnimations, f2 = (0, Re.useRef)(null), h2 = (0, Re.useRef)(!1);
  r2 = r2 || s2.renderer, !f2.current && r2 && (f2.current = r2(e2, {
    visualState: t2,
    parent: a2,
    props: n2,
    presenceContext: c2,
    blockInitialAnimation: !!c2 && c2.initial === !1,
    reducedMotionConfig: u2,
    skipAnimations: d2,
    isSVG: i2
  }), h2.current && f2.current && (f2.current.manuallyAnimateOnMount = !0));
  const p2 = f2.current, m2 = (0, Re.useContext)(xE);
  !p2 || p2.projection || !o2 || p2.type !== "html" && p2.type !== "svg" || (function(e3, t3, n3, r3) {
    const {
      layoutId: o3,
      layout: i3,
      drag: a3,
      dragConstraints: s3,
      layoutScroll: c3,
      layoutRoot: l3,
      layoutAnchor: u3,
      layoutCrossfade: d3
    } = t3;
    e3.projection = new n3(e3.latestValues, t3["data-framer-portal-id"] ? void 0 : SE(e3.parent)), e3.projection.setOptions({
      layoutId: o3,
      layout: i3,
      alwaysMeasureLayout: !!a3 || s3 && EE(s3),
      visualElement: e3,
      animationType: typeof i3 == "string" ? i3 : "both",
      initialPromotionConfig: r3,
      crossfade: d3,
      layoutScroll: c3,
      layoutRoot: l3,
      layoutAnchor: u3
    });
  })(f2.current, n2, o2, m2);
  const g2 = (0, Re.useRef)(!1);
  (0, Re.useInsertionEffect)(() => {
    p2 && g2.current && p2.update(n2, c2);
  });
  const y2 = n2[ab], v2 = (0, Re.useRef)(!!y2 && typeof window < "u" && !window.MotionHandoffIsComplete?.(y2) && window.MotionHasOptimisedAnimation?.(y2));
  return Em(() => {
    h2.current = !0, p2 && (g2.current = !0, window.MotionIsMounted = !0, p2.updateFeatures(), p2.scheduleRenderMicrotask(), v2.current && p2.animationState && p2.animationState.animateChanges());
  }), (0, Re.useEffect)(() => {
    p2 && (!v2.current && p2.animationState && p2.animationState.animateChanges(), v2.current && (queueMicrotask(() => {
      window.MotionHandoffMarkAsComplete?.(y2);
    }), v2.current = !1), p2.enteringChildren = void 0);
  }), p2;
}
function SE(e2) {
  if (e2) return e2.options.allowProjection !== !1 ? e2.projection : SE(e2.parent);
}
function RE(e2, {
  forwardMotionProps: t2 = !1,
  type: n2
} = {}, r2, o2) {
  r2 && Zx(r2);
  const i2 = n2 ? n2 === "svg" : pE(e2), a2 = i2 ? bE : vE;
  function s2(n3, r3) {
    let s3;
    const c3 = {
      ...(0, Re.useContext)(Dx),
      ...n3,
      layoutId: kE(n3)
    }, {
      isStatic: l2
    } = c3, u2 = iE(n3), d2 = a2(n3, l2);
    if (!l2 && typeof window < "u") {
      (0, Re.useContext)(Kx).strict;
      const t3 = (function(e3) {
        const {
          drag: t4,
          layout: n4
        } = qx();
        if (!t4 && !n4) return {};
        const r4 = {
          ...t4,
          ...n4
        };
        return {
          MeasureLayout: t4?.isEnabled(e3) || n4?.isEnabled(e3) ? r4.MeasureLayout : void 0,
          ProjectionNode: r4.ProjectionNode
        };
      })(c3);
      s3 = t3.MeasureLayout, u2.visualElement = CE(e2, d2, c3, o2, t3.ProjectionNode, i2);
    }
    return (0, Me.jsxs)(oE.Provider, {
      value: u2,
      children: [s3 && u2.visualElement ? (0, Me.jsx)(s3, {
        visualElement: u2.visualElement,
        ...c3
      }) : null, mE(e2, n3, wE(d2, u2.visualElement, r3), d2, l2, t2, i2)]
    });
  }
  s2.displayName = `motion.${typeof e2 == "string" ? e2 : `create(${e2.displayName ?? e2.name ?? ""})`}`;
  const c2 = (0, Re.forwardRef)(s2);
  return c2[_E] = e2, c2;
}
function kE({
  layoutId: e2
}) {
  const t2 = (0, Re.useContext)(wm).id;
  return t2 && e2 !== void 0 ? t2 + "-" + e2 : e2;
}
function AE(e2, t2) {
  if (typeof Proxy > "u") return RE;
  const n2 = /* @__PURE__ */ new Map(), r2 = (n3, r3) => RE(n3, r3, e2, t2);
  return new Proxy((e3, t3) => r2(e3, t3), {
    get: (o2, i2) => i2 === "create" ? r2 : (n2.has(i2) || n2.set(i2, RE(i2, void 0, e2, t2)), n2.get(i2))
  });
}
var PE = (e2, t2) => t2.isSVG ?? pE(e2) ? new cw(t2) : new ew(t2, {
  allowProjection: e2 !== Re.Fragment
}), OE = 0, TE = {
  animation: {
    Feature: class extends R_ {
      constructor(e2) {
        super(e2), e2.animationState || (e2.animationState = mw(e2));
      }
      updateAnimationControlsSubscription() {
        const {
          animate: e2
        } = this.node.getProps();
        f_(e2) && (this.unmountControls = e2.subscribe(this.node));
      }
      mount() {
        this.updateAnimationControlsSubscription();
      }
      update() {
        const {
          animate: e2
        } = this.node.getProps(), {
          animate: t2
        } = this.node.prevProps || {};
        e2 !== t2 && this.updateAnimationControlsSubscription();
      }
      unmount() {
        this.node.animationState.reset(), this.unmountControls?.();
      }
    }
  },
  exit: {
    Feature: class extends R_ {
      constructor() {
        super(...arguments), this.id = OE++, this.isExitComplete = !1;
      }
      update() {
        if (!this.node.presenceContext) return;
        const {
          isPresent: e2,
          onExitComplete: t2
        } = this.node.presenceContext, {
          isPresent: n2
        } = this.node.prevPresenceContext || {};
        if (!this.node.animationState || e2 === n2) return;
        if (e2 && n2 === !1) {
          if (this.isExitComplete) {
            const {
              initial: e3,
              custom: t3
            } = this.node.getProps();
            if (typeof e3 == "string" || typeof e3 == "object" && e3 !== null && !Array.isArray(
              e3
            )) {
              const n3 = Qv(this.node, e3, t3);
              if (n3) {
                const {
                  transition: e4,
                  transitionEnd: t4,
                  ...r3
                } = n3;
                for (const n4 in r3) this.node.getValue(n4)?.jump(r3[n4]);
              }
            }
            this.node.animationState.reset(), this.node.animationState.animateChanges();
          } else this.node.animationState.setActive("exit", !1);
          return void (this.isExitComplete = !1);
        }
        const r2 = this.node.animationState.setActive("exit", !e2);
        t2 && !e2 && r2.then(() => {
          this.isExitComplete = !0, t2(this.id);
        });
      }
      mount() {
        const {
          register: e2,
          onExitComplete: t2
        } = this.node.presenceContext || {};
        t2 && t2(this.id), e2 && (this.unmount = e2(this.id));
      }
      unmount() {
      }
    }
  }
};
function jE(e2) {
  return {
    point: {
      x: e2.pageX,
      y: e2.pageY
    }
  };
}
function ME(e2, t2, n2, r2) {
  return qw(e2, t2, /* @__PURE__ */ ((e3) => (t3) => Fb(t3) && e3(t3, jE(t3)))(n2), r2);
}
var DE = ({
  current: e2
}) => e2 ? e2.ownerDocument.defaultView : null, NE = (e2, t2) => Math.abs(e2 - t2), LE = /* @__PURE__ */ new Set(["auto", "scroll"]), IE = class {
  constructor(e2, t2, {
    transformPagePoint: n2,
    contextWindow: r2 = window,
    dragSnapToOrigin: o2 = !1,
    distanceThreshold: i2 = 3,
    element: a2
  } = {}) {
    if (this.startEvent = null, this.lastMoveEvent = null, this.lastMoveEventInfo = null, this.lastRawMoveEventInfo = null, this.handlers = {}, this.contextWindow = window, this.scrollPositions = /* @__PURE__ */ new Map(), this.removeScrollListeners = null, this.onElementScroll = (e3) => {
      this.handleScroll(e3.target);
    }, this.onWindowScroll = () => {
      this.handleScroll(window);
    }, this.updatePoint = () => {
      if (!this.lastMoveEvent || !this.lastMoveEventInfo) return;
      this.lastRawMoveEventInfo && (this.lastMoveEventInfo = $E(
        this.lastRawMoveEventInfo,
        this.transformPagePoint
      ));
      const e3 = VE(this.lastMoveEventInfo, this.history), t3 = this.startEvent !== null, n3 = (function(e4, t4) {
        const n4 = NE(e4.x, t4.x), r4 = NE(e4.y, t4.y);
        return Math.sqrt(n4 ** 2 + r4 ** 2);
      })(e3.offset, {
        x: 0,
        y: 0
      }) >= this.distanceThreshold;
      if (!t3 && !n3) return;
      const {
        point: r3
      } = e3, {
        timestamp: o3
      } = dg;
      this.history.push({
        ...r3,
        timestamp: o3
      });
      const {
        onStart: i3,
        onMove: a3
      } = this.handlers;
      t3 || (i3 && i3(this.lastMoveEvent, e3), this.startEvent = this.lastMoveEvent), a3 && a3(this.lastMoveEvent, e3);
    }, this.handlePointerMove = (e3, t3) => {
      this.lastMoveEvent = e3, this.lastRawMoveEventInfo = t3, this.lastMoveEventInfo = $E(
        t3,
        this.transformPagePoint
      ), lg.update(this.updatePoint, !0);
    }, this.handlePointerUp = (e3, t3) => {
      this.end();
      const {
        onEnd: n3,
        onSessionEnd: r3,
        resumeAnimation: o3
      } = this.handlers;
      if (!this.dragSnapToOrigin && this.startEvent || o3 && o3(), !this.lastMoveEvent || !this.lastMoveEventInfo) return;
      const i3 = VE(e3.type === "pointercancel" ? this.lastMoveEventInfo : $E(t3, this.transformPagePoint), this.history);
      this.startEvent && n3 && n3(e3, i3), r3 && r3(e3, i3);
    }, !Fb(e2)) return;
    this.dragSnapToOrigin = o2, this.handlers = t2, this.transformPagePoint = n2, this.distanceThreshold = i2, this.contextWindow = r2 || window;
    const s2 = $E(jE(e2), this.transformPagePoint), {
      point: c2
    } = s2, {
      timestamp: l2
    } = dg;
    this.history = [{
      ...c2,
      timestamp: l2
    }];
    const {
      onSessionStart: u2
    } = t2;
    u2 && u2(e2, VE(s2, this.history));
    const d2 = {
      passive: !0,
      capture: !0
    };
    this.removeListeners = Lm(
      ME(this.contextWindow, "pointermove", this.handlePointerMove, d2),
      ME(this.contextWindow, "pointerup", this.handlePointerUp, d2),
      ME(
        this.contextWindow,
        "pointercancel",
        this.handlePointerUp,
        d2
      )
    ), a2 && this.startScrollTracking(a2);
  }
  startScrollTracking(e2) {
    let t2 = e2.parentElement;
    for (; t2; ) {
      const e3 = getComputedStyle(t2);
      (LE.has(e3.overflowX) || LE.has(e3.overflowY)) && this.scrollPositions.set(t2, {
        x: t2.scrollLeft,
        y: t2.scrollTop
      }), t2 = t2.parentElement;
    }
    this.scrollPositions.set(window, {
      x: window.scrollX,
      y: window.scrollY
    }), window.addEventListener("scroll", this.onElementScroll, {
      capture: !0
    }), window.addEventListener("scroll", this.onWindowScroll), this.removeScrollListeners = () => {
      window.removeEventListener("scroll", this.onElementScroll, {
        capture: !0
      }), window.removeEventListener("scroll", this.onWindowScroll);
    };
  }
  handleScroll(e2) {
    const t2 = this.scrollPositions.get(e2);
    if (!t2) return;
    const n2 = e2 === window, r2 = n2 ? {
      x: window.scrollX,
      y: window.scrollY
    } : {
      x: e2.scrollLeft,
      y: e2.scrollTop
    }, o2 = r2.x - t2.x, i2 = r2.y - t2.y;
    o2 === 0 && i2 === 0 || (n2 ? this.lastMoveEventInfo && (this.lastMoveEventInfo.point.x += o2, this.lastMoveEventInfo.point.y += i2) : this.history.length > 0 && (this.history[0].x -= o2, this.history[0].y -= i2), this.scrollPositions.set(e2, r2), lg.update(this.updatePoint, !0));
  }
  updateHandlers(e2) {
    this.handlers = e2;
  }
  end() {
    this.removeListeners && this.removeListeners(), this.removeScrollListeners && this.removeScrollListeners(), this.scrollPositions.clear(), ug(this.updatePoint);
  }
};
function $E(e2, t2) {
  return t2 ? {
    point: t2(e2.point)
  } : e2;
}
function FE(e2, t2) {
  return {
    x: e2.x - t2.x,
    y: e2.y - t2.y
  };
}
function VE({
  point: e2
}, t2) {
  return {
    point: e2,
    delta: FE(e2, BE(t2)),
    offset: FE(e2, zE(t2)),
    velocity: UE(t2, 0.1)
  };
}
function zE(e2) {
  return e2[0];
}
function BE(e2) {
  return e2[e2.length - 1];
}
function UE(e2, t2) {
  if (e2.length < 2) return {
    x: 0,
    y: 0
  };
  let n2 = e2.length - 1, r2 = null;
  const o2 = BE(e2);
  for (; n2 >= 0 && (r2 = e2[n2], !(o2.timestamp - r2.timestamp > Fm(t2))); ) n2--;
  if (!r2) return {
    x: 0,
    y: 0
  };
  r2 === e2[0] && e2.length > 2 && o2.timestamp - r2.timestamp > 2 * Fm(t2) && (r2 = e2[1]);
  const i2 = Vm(o2.timestamp - r2.timestamp);
  if (i2 === 0) return {
    x: 0,
    y: 0
  };
  const a2 = {
    x: (o2.x - r2.x) / i2,
    y: (o2.y - r2.y) / i2
  };
  return a2.x === 1 / 0 && (a2.x = 0), a2.y === 1 / 0 && (a2.y = 0), a2;
}
function HE(e2, t2, n2) {
  return {
    min: t2 !== void 0 ? e2.min + t2 : void 0,
    max: n2 !== void 0 ? e2.max + n2 - (e2.max - e2.min) : void 0
  };
}
function WE(e2, t2) {
  let n2 = t2.min - e2.min, r2 = t2.max - e2.max;
  return t2.max - t2.min < e2.max - e2.min && ([n2, r2] = [r2, n2]), {
    min: n2,
    max: r2
  };
}
var KE = 0.35;
function XE(e2, t2, n2) {
  return {
    min: GE(e2, t2),
    max: GE(e2, n2)
  };
}
function GE(e2, t2) {
  return typeof e2 == "number" ? e2 : e2[t2] || 0;
}
var qE = /* @__PURE__ */ new WeakMap(), ZE = class {
  constructor(e2) {
    this.openDragLock = null, this.isDragging = !1, this.currentDirection = null, this.originPoint = {
      x: 0,
      y: 0
    }, this.constraints = !1, this.hasMutatedConstraints = !1, this.elastic = {
      x: {
        min: 0,
        max: 0
      },
      y: {
        min: 0,
        max: 0
      }
    }, this.latestPointerEvent = null, this.latestPanInfo = null, this.visualElement = e2;
  }
  start(e2, {
    snapToCursor: t2 = !1,
    distanceThreshold: n2
  } = {}) {
    const {
      presenceContext: r2
    } = this.visualElement;
    if (r2 && r2.isPresent === !1) return;
    const {
      dragSnapToOrigin: o2
    } = this.getProps();
    this.panSession = new IE(e2, {
      onSessionStart: (e3) => {
        t2 && this.snapToCursor(jE(e3).point), this.stopAnimation();
      },
      onStart: (e3, t3) => {
        const {
          drag: n3,
          dragPropagation: r3,
          onDragStart: o3
        } = this.getProps();
        if (n3 && !r3 && (this.openDragLock && this.openDragLock(), this.openDragLock = (i2 = n3) === "x" || i2 === "y" ? Db[i2] ? null : (Db[i2] = !0, () => {
          Db[i2] = !1;
        }) : Db.x || Db.y ? null : (Db.x = Db.y = !0, () => {
          Db.x = Db.y = !1;
        }), !this.openDragLock)) return;
        var i2;
        this.latestPointerEvent = e3, this.latestPanInfo = t3, this.isDragging = !0, this.currentDirection = null, this.resolveConstraints(), this.visualElement.projection && (this.visualElement.projection.isAnimationBlocked = !0, this.visualElement.projection.target = void 0), Vw((e4) => {
          let t4 = this.getAxisMotionValue(e4).get() || 0;
          if (Dg.test(t4)) {
            const {
              projection: n4
            } = this.visualElement;
            if (n4 && n4.layout) {
              const r4 = n4.layout.layoutBox[e4];
              r4 && (t4 = xw(r4) * (parseFloat(t4) / 100));
            }
          }
          this.originPoint[e4] = t4;
        }), o3 && lg.update(() => o3(e3, t3), !1, !0), ob(this.visualElement, "transform");
        const {
          animationState: a2
        } = this.visualElement;
        a2 && a2.setActive("whileDrag", !0);
      },
      onMove: (e3, t3) => {
        this.latestPointerEvent = e3, this.latestPanInfo = t3;
        const {
          dragPropagation: n3,
          dragDirectionLock: r3,
          onDirectionLock: o3,
          onDrag: i2
        } = this.getProps();
        if (!n3 && !this.openDragLock) return;
        const {
          offset: a2
        } = t3;
        if (r3 && this.currentDirection === null) return this.currentDirection = (function(e4, t4 = 10) {
          let n4 = null;
          return Math.abs(e4.y) > t4 ? n4 = "y" : Math.abs(e4.x) > t4 && (n4 = "x"), n4;
        })(a2), void (this.currentDirection !== null && o3 && o3(this.currentDirection));
        this.updateAxis("x", t3.point, a2), this.updateAxis("y", t3.point, a2), this.visualElement.render(), i2 && lg.update(() => i2(e3, t3), !1, !0);
      },
      onSessionEnd: (e3, t3) => {
        this.latestPointerEvent = e3, this.latestPanInfo = t3, this.stop(e3, t3), this.latestPointerEvent = null, this.latestPanInfo = null;
      },
      resumeAnimation: () => {
        const {
          dragSnapToOrigin: e3
        } = this.getProps();
        (e3 || this.constraints) && this.startAnimation({
          x: 0,
          y: 0
        });
      }
    }, {
      transformPagePoint: this.visualElement.getTransformPagePoint(),
      dragSnapToOrigin: o2,
      distanceThreshold: n2,
      contextWindow: DE(this.visualElement),
      element: this.visualElement.current
    });
  }
  stop(e2, t2) {
    const n2 = e2 || this.latestPointerEvent, r2 = t2 || this.latestPanInfo, o2 = this.isDragging;
    if (this.cancel(), !o2 || !r2 || !n2) return;
    const {
      velocity: i2
    } = r2;
    this.startAnimation(i2);
    const {
      onDragEnd: a2
    } = this.getProps();
    a2 && lg.postRender(() => a2(n2, r2));
  }
  cancel() {
    this.isDragging = !1;
    const {
      projection: e2,
      animationState: t2
    } = this.visualElement;
    e2 && (e2.isAnimationBlocked = !1), this.endPanSession();
    const {
      dragPropagation: n2
    } = this.getProps();
    !n2 && this.openDragLock && (this.openDragLock(), this.openDragLock = null), t2 && t2.setActive("whileDrag", !1);
  }
  endPanSession() {
    this.panSession && this.panSession.end(), this.panSession = void 0;
  }
  updateAxis(e2, t2, n2) {
    const {
      drag: r2
    } = this.getProps();
    if (!n2 || !QE(e2, r2, this.currentDirection)) return;
    const o2 = this.getAxisMotionValue(e2);
    let i2 = this.originPoint[e2] + n2[e2];
    this.constraints && this.constraints[e2] && (i2 = (function(e3, {
      min: t3,
      max: n3
    }, r3) {
      return t3 !== void 0 && e3 < t3 ? e3 = r3 ? Yg(t3, e3, r3.min) : Math.max(e3, t3) : n3 !== void 0 && e3 > n3 && (e3 = r3 ? Yg(n3, e3, r3.max) : Math.min(e3, n3)), e3;
    })(i2, this.constraints[e2], this.elastic[e2])), o2.set(i2);
  }
  resolveConstraints() {
    const {
      dragConstraints: e2,
      dragElastic: t2
    } = this.getProps(), n2 = this.visualElement.projection && !this.visualElement.projection.layout ? this.visualElement.projection.measure(!1) : this.visualElement.projection?.layout, r2 = this.constraints;
    e2 && EE(e2) ? this.constraints || (this.constraints = this.resolveRefConstraints()) : this.constraints = !(!e2 || !n2) && (function(e3, {
      top: t3,
      left: n3,
      bottom: r3,
      right: o2
    }) {
      return {
        x: HE(e3.x, n3, o2),
        y: HE(e3.y, t3, r3)
      };
    })(n2.layoutBox, e2), this.elastic = (function(e3 = KE) {
      return e3 === !1 ? e3 = 0 : e3 === !0 && (e3 = KE), {
        x: XE(e3, "left", "right"),
        y: XE(e3, "top", "bottom")
      };
    })(t2), r2 !== this.constraints && !EE(e2) && n2 && this.constraints && !this.hasMutatedConstraints && Vw((e3) => {
      this.constraints !== !1 && this.getAxisMotionValue(e3) && (this.constraints[e3] = (function(e4, t3) {
        const n3 = {};
        return t3.min !== void 0 && (n3.min = t3.min - e4.min), t3.max !== void 0 && (n3.max = t3.max - e4.min), n3;
      })(n2.layoutBox[e3], this.constraints[e3]));
    });
  }
  resolveRefConstraints() {
    const {
      dragConstraints: e2,
      onMeasureDragConstraints: t2
    } = this.getProps();
    if (!e2 || !EE(e2)) return !1;
    const n2 = e2.current, {
      projection: r2
    } = this.visualElement;
    if (!r2 || !r2.layout) return !1;
    r2.root && (r2.root.scroll = void 0, r2.root.updateScroll());
    const o2 = (function(e3, t3, n3) {
      const r3 = U_(e3, n3), {
        scroll: o3
      } = t3;
      return o3 && (F_(r3.x, o3.offset.x), F_(r3.y, o3.offset.y)), r3;
    })(n2, r2.root, this.visualElement.getTransformPagePoint());
    let i2 = (function(e3, t3) {
      return {
        x: WE(e3.x, t3.x),
        y: WE(e3.y, t3.y)
      };
    })(r2.layout.layoutBox, o2);
    if (t2) {
      const e3 = t2((function({
        x: e4,
        y: t3
      }) {
        return {
          top: t3.min,
          right: e4.max,
          bottom: t3.max,
          left: e4.min
        };
      })(i2));
      this.hasMutatedConstraints = !!e3, e3 && (i2 = k_(e3));
    }
    return i2;
  }
  startAnimation(e2) {
    const {
      drag: t2,
      dragMomentum: n2,
      dragElastic: r2,
      dragTransition: o2,
      dragSnapToOrigin: i2,
      onDragTransitionEnd: a2
    } = this.getProps(), s2 = this.constraints || {}, c2 = Vw((a3) => {
      if (!QE(a3, t2, this.currentDirection)) return;
      let c3 = s2 && s2[a3] || {};
      i2 !== !0 && i2 !== a3 || (c3 = {
        min: 0,
        max: 0
      });
      const l2 = r2 ? 200 : 1e6, u2 = r2 ? 40 : 1e7, d2 = {
        type: "inertia",
        velocity: n2 ? e2[a3] : 0,
        bounceStiffness: l2,
        bounceDamping: u2,
        timeConstant: 750,
        restDelta: 1,
        restSpeed: 10,
        ...o2,
        ...c3
      };
      return this.startAxisValueAnimation(a3, d2);
    });
    return Promise.all(c2).then(a2);
  }
  startAxisValueAnimation(e2, t2) {
    const n2 = this.getAxisMotionValue(e2);
    return ob(this.visualElement, e2), n2.start(Xv(e2, n2, 0, t2, this.visualElement, !1));
  }
  stopAnimation() {
    Vw((e2) => this.getAxisMotionValue(e2).stop());
  }
  getAxisMotionValue(e2) {
    const t2 = `_drag${e2.toUpperCase()}`;
    return this.visualElement.getProps()[t2] || this.visualElement.getValue(e2, this.visualElement.latestValues[e2] ?? 0);
  }
  snapToCursor(e2) {
    Vw((t2) => {
      const {
        drag: n2
      } = this.getProps();
      if (!QE(t2, n2, this.currentDirection)) return;
      const {
        projection: r2
      } = this.visualElement, o2 = this.getAxisMotionValue(t2);
      if (r2 && r2.layout) {
        const {
          min: n3,
          max: i2
        } = r2.layout.layoutBox[t2], a2 = o2.get() || 0;
        o2.set(e2[t2] - Yg(n3, i2, 0.5) + a2);
      }
    });
  }
  scalePositionWithinConstraints() {
    if (!this.visualElement.current) return;
    const {
      drag: e2,
      dragConstraints: t2
    } = this.getProps(), {
      projection: n2
    } = this.visualElement;
    if (!EE(t2) || !n2 || !this.constraints) return;
    this.stopAnimation();
    const r2 = {
      x: 0,
      y: 0
    };
    Vw((e3) => {
      const t3 = this.getAxisMotionValue(e3);
      if (t3 && this.constraints !== !1) {
        const n3 = t3.get();
        r2[e3] = (function(e4, t4) {
          let n4 = 0.5;
          const r3 = xw(e4), o3 = xw(t4);
          return o3 > r3 ? n4 = Im(t4.min, t4.max - r3, e4.min) : r3 > o3 && (n4 = Im(e4.min, e4.max - o3, t4.min)), km(0, 1, n4);
        })({
          min: n3,
          max: n3
        }, this.constraints[e3]);
      }
    });
    const {
      transformTemplate: o2
    } = this.visualElement.getProps();
    this.visualElement.current.style.transform = o2 ? o2({}, "") : "none", n2.root && n2.root.updateScroll(), n2.updateLayout(), this.constraints = !1, this.resolveConstraints(), Vw(
      (t3) => {
        if (!QE(t3, e2, null)) return;
        const n3 = this.getAxisMotionValue(t3), {
          min: o3,
          max: i2
        } = this.constraints[t3];
        n3.set(Yg(o3, i2, r2[t3]));
      }
    ), this.visualElement.render();
  }
  addListeners() {
    if (!this.visualElement.current) return;
    qE.set(this.visualElement, this);
    const e2 = this.visualElement.current, t2 = ME(e2, "pointerdown", (t3) => {
      const {
        drag: n3,
        dragListener: r3 = !0
      } = this.getProps(), o3 = t3.target, i3 = o3 !== e2 && (function(e3) {
        return zb.has(e3.tagName) || e3.isContentEditable === !0;
      })(o3);
      n3 && r3 && !i3 && this.start(t3);
    });
    let n2;
    const r2 = () => {
      const {
        dragConstraints: t3
      } = this.getProps();
      EE(t3) && t3.current && (this.constraints = this.resolveRefConstraints(), n2 || (n2 = (function(e3, t4, n3) {
        const r3 = a_(e3, YE(n3)), o3 = a_(t4, YE(n3));
        return () => {
          r3(), o3();
        };
      })(e2, t3.current, () => this.scalePositionWithinConstraints())));
    }, {
      projection: o2
    } = this.visualElement, i2 = o2.addEventListener("measure", r2);
    o2 && !o2.layout && (o2.root && o2.root.updateScroll(), o2.updateLayout()), lg.read(r2);
    const a2 = qw(window, "resize", () => this.scalePositionWithinConstraints()), s2 = o2.addEventListener("didUpdate", ({
      delta: e3,
      hasLayoutChanged: t3
    }) => {
      this.isDragging && t3 && (Vw((t4) => {
        const n3 = this.getAxisMotionValue(t4);
        n3 && (this.originPoint[t4] += e3[t4].translate, n3.set(n3.get() + e3[t4].translate));
      }), this.visualElement.render());
    });
    return () => {
      a2(), t2(), i2(), s2 && s2(), n2 && n2();
    };
  }
  getProps() {
    const e2 = this.visualElement.getProps(), {
      drag: t2 = !1,
      dragDirectionLock: n2 = !1,
      dragPropagation: r2 = !1,
      dragConstraints: o2 = !1,
      dragElastic: i2 = KE,
      dragMomentum: a2 = !0
    } = e2;
    return {
      ...e2,
      drag: t2,
      dragDirectionLock: n2,
      dragPropagation: r2,
      dragConstraints: o2,
      dragElastic: i2,
      dragMomentum: a2
    };
  }
};
function YE(e2) {
  let t2 = !0;
  return () => {
    t2 ? t2 = !1 : e2();
  };
}
function QE(e2, t2, n2) {
  return !(t2 !== !0 && t2 !== e2 || n2 !== null && n2 !== e2);
}
var JE = (e2) => (t2, n2) => {
  e2 && lg.update(() => e2(t2, n2), !1, !0);
}, eC = !1, tC = class extends Re.Component {
  componentDidMount() {
    const {
      visualElement: e2,
      layoutGroup: t2,
      switchLayoutGroup: n2,
      layoutId: r2
    } = this.props, {
      projection: o2
    } = e2;
    o2 && (t2.group && t2.group.add(o2), n2 && n2.register && r2 && n2.register(o2), eC && o2.root.didUpdate(), o2.addEventListener("animationComplete", () => {
      this.safeToRemove();
    }), o2.setOptions({
      ...o2.options,
      layoutDependency: this.props.layoutDependency,
      onExitComplete: () => this.safeToRemove()
    })), ex.hasEverUpdated = !0;
  }
  getSnapshotBeforeUpdate(e2) {
    const {
      layoutDependency: t2,
      visualElement: n2,
      drag: r2,
      isPresent: o2
    } = this.props, {
      projection: i2
    } = n2;
    return i2 && (i2.isPresent = o2, e2.layoutDependency !== t2 && i2.setOptions({
      ...i2.options,
      layoutDependency: t2
    }), eC = !0, r2 || e2.layoutDependency !== t2 || t2 === void 0 || e2.isPresent !== o2 ? i2.willUpdate() : this.safeToRemove(), e2.isPresent !== o2 && (o2 ? i2.promote() : i2.relegate() || lg.postRender(() => {
      const e3 = i2.getStack();
      e3 && e3.members.length || this.safeToRemove();
    }))), null;
  }
  componentDidUpdate() {
    const {
      visualElement: e2,
      layoutAnchor: t2
    } = this.props, {
      projection: n2
    } = e2;
    n2 && (n2.options.layoutAnchor = t2, n2.root.didUpdate(), jb.postRender(() => {
      !n2.currentAnimation && n2.isLead() && this.safeToRemove();
    }));
  }
  componentWillUnmount() {
    const {
      visualElement: e2,
      layoutGroup: t2,
      switchLayoutGroup: n2
    } = this.props, {
      projection: r2
    } = e2;
    eC = !0, r2 && (r2.scheduleCheckAfterUnmount(), t2 && t2.group && t2.group.remove(r2), n2 && n2.deregister && n2.deregister(r2));
  }
  safeToRemove() {
    const {
      safeToRemove: e2
    } = this.props;
    e2 && e2();
  }
  render() {
    return null;
  }
};
function nC(e2) {
  const [t2, n2] = zx(), r2 = (0, Re.useContext)(wm);
  return (0, Me.jsx)(tC, {
    ...e2,
    layoutGroup: r2,
    switchLayoutGroup: (0, Re.useContext)(xE),
    isPresent: t2,
    safeToRemove: n2
  });
}
var rC = {
  pan: {
    Feature: class extends R_ {
      constructor() {
        super(...arguments), this.removePointerDownListener = Nm;
      }
      onPointerDown(e2) {
        this.session = new IE(e2, this.createPanHandlers(), {
          transformPagePoint: this.node.getTransformPagePoint(),
          contextWindow: DE(this.node)
        });
      }
      createPanHandlers() {
        const {
          onPanSessionStart: e2,
          onPanStart: t2,
          onPan: n2,
          onPanEnd: r2
        } = this.node.getProps();
        return {
          onSessionStart: JE(e2),
          onStart: JE(t2),
          onMove: JE(n2),
          onEnd: (e3, t3) => {
            delete this.session, r2 && lg.postRender(() => r2(e3, t3));
          }
        };
      }
      mount() {
        this.removePointerDownListener = ME(this.node.current, "pointerdown", (e2) => this.onPointerDown(e2));
      }
      update() {
        this.session && this.session.updateHandlers(this.createPanHandlers());
      }
      unmount() {
        this.removePointerDownListener(), this.session && this.session.end();
      }
    }
  },
  drag: {
    Feature: class extends R_ {
      constructor(e2) {
        super(e2), this.removeGroupControls = Nm, this.removeListeners = Nm, this.controls = new ZE(e2);
      }
      mount() {
        const {
          dragControls: e2
        } = this.node.getProps();
        e2 && (this.removeGroupControls = e2.subscribe(this.controls)), this.removeListeners = this.controls.addListeners() || Nm;
      }
      update() {
        const {
          dragControls: e2
        } = this.node.getProps(), {
          dragControls: t2
        } = this.node.prevProps || {};
        e2 !== t2 && (this.removeGroupControls(), e2 && (this.removeGroupControls = e2.subscribe(
          this.controls
        )));
      }
      unmount() {
        this.removeGroupControls(), this.removeListeners(), this.controls.isDragging || this.controls.endPanSession();
      }
    },
    ProjectionNode: Mx,
    MeasureLayout: nC
  }
};
function oC(e2, t2, n2) {
  const {
    props: r2
  } = e2;
  e2.animationState && r2.whileHover && e2.animationState.setActive("whileHover", n2 === "Start");
  const o2 = r2["onHover" + n2];
  o2 && lg.postRender(() => o2(t2, jE(t2)));
}
function iC(e2, t2, n2) {
  const {
    props: r2
  } = e2;
  if (e2.current instanceof HTMLButtonElement && e2.current.disabled) return;
  e2.animationState && r2.whileTap && e2.animationState.setActive("whileTap", n2 === "Start");
  const o2 = r2["onTap" + (n2 === "End" ? "" : n2)];
  o2 && lg.postRender(() => o2(t2, jE(t2)));
}
var aC = /* @__PURE__ */ new WeakMap(), sC = /* @__PURE__ */ new WeakMap(), cC = (e2) => {
  const t2 = aC.get(e2.target);
  t2 && t2(e2);
}, lC = (e2) => {
  e2.forEach(cC);
};
function uC(e2, t2, n2) {
  const r2 = (function({
    root: e3,
    ...t3
  }) {
    const n3 = e3 || document;
    sC.has(n3) || sC.set(n3, {});
    const r3 = sC.get(n3), o2 = JSON.stringify(t3);
    return r3[o2] || (r3[o2] = new IntersectionObserver(lC, {
      root: e3,
      ...t3
    })), r3[o2];
  })(t2);
  return aC.set(e2, n2), r2.observe(e2), () => {
    aC.delete(e2), r2.unobserve(e2);
  };
}
var dC = {
  some: 0,
  all: 1
}, fC = {
  inView: {
    Feature: class extends R_ {
      constructor() {
        super(...arguments), this.hasEnteredView = !1, this.isInView = !1;
      }
      startObserver() {
        this.stopObserver?.();
        const {
          viewport: e2 = {}
        } = this.node.getProps(), {
          root: t2,
          margin: n2,
          amount: r2 = "some",
          once: o2
        } = e2, i2 = {
          root: t2 ? t2.current : void 0,
          rootMargin: n2,
          threshold: typeof r2 == "number" ? r2 : dC[r2]
        };
        this.stopObserver = uC(this.node.current, i2, (e3) => {
          const {
            isIntersecting: t3
          } = e3;
          if (this.isInView === t3 || (this.isInView = t3, o2 && !t3 && this.hasEnteredView)) return;
          t3 && (this.hasEnteredView = !0), this.node.animationState && this.node.animationState.setActive("whileInView", t3);
          const {
            onViewportEnter: n3,
            onViewportLeave: r3
          } = this.node.getProps(), i3 = t3 ? n3 : r3;
          i3 && i3(e3);
        });
      }
      mount() {
        this.startObserver();
      }
      update() {
        if (typeof IntersectionObserver > "u") return;
        const {
          props: e2,
          prevProps: t2
        } = this.node;
        ["amount", "margin", "root"].some((function({
          viewport: e3 = {}
        }, {
          viewport: t3 = {}
        } = {}) {
          return (n2) => e3[n2] !== t3[n2];
        })(e2, t2)) && this.startObserver();
      }
      unmount() {
        this.stopObserver?.(), this.hasEnteredView = !1, this.isInView = !1;
      }
    }
  },
  tap: {
    Feature: class extends R_ {
      mount() {
        const {
          current: e2
        } = this.node;
        if (!e2) return;
        const {
          globalTapTarget: t2,
          propagate: n2
        } = this.node.props;
        this.unmount = Xb(e2, (e3, t3) => (iC(this.node, t3, "Start"), (e4, {
          success: t4
        }) => iC(this.node, e4, t4 ? "End" : "Cancel")), {
          useGlobalTarget: t2,
          stopPropagation: n2?.tap === !1
        });
      }
      unmount() {
      }
    }
  },
  focus: {
    Feature: class extends R_ {
      constructor() {
        super(...arguments), this.isActive = !1;
      }
      onFocus() {
        let e2 = !1;
        try {
          e2 = this.node.current.matches(":focus-visible");
        } catch {
          e2 = !0;
        }
        e2 && this.node.animationState && (this.node.animationState.setActive("whileFocus", !0), this.isActive = !0);
      }
      onBlur() {
        this.isActive && this.node.animationState && (this.node.animationState.setActive(
          "whileFocus",
          !1
        ), this.isActive = !1);
      }
      mount() {
        this.unmount = Lm(qw(this.node.current, "focus", () => this.onFocus()), qw(this.node.current, "blur", () => this.onBlur()));
      }
      unmount() {
      }
    }
  },
  hover: {
    Feature: class extends R_ {
      mount() {
        const {
          current: e2
        } = this.node;
        e2 && (this.unmount = Ib(e2, (e3, t2) => (oC(this.node, t2, "Start"), (e4) => oC(
          this.node,
          e4,
          "End"
        ))));
      }
      unmount() {
      }
    }
  }
}, hC = {
  layout: {
    ProjectionNode: Mx,
    MeasureLayout: nC
  }
}, pC = AE({
  ...TE,
  ...fC,
  ...rC,
  ...hC
}, PE);
function mC() {
  return (function(e2) {
    const t2 = (0, Re.useContext)(Bf);
    return Wf(0, e2), t2 + e2;
  })(50);
}
var gC = "bg-bg-000 border-0.5 border-border-200 backdrop-blur-xl rounded-xl min-w-[8rem] text-text-300 shadow-[0px_2px_8px_0px_hsl(var(--always-black)/8%)] dark:shadow-[0px_2px_8px_0px_hsl(var(--always-black)/24%)]", yC = "font-base min-h-8 px-2 py-1.5 rounded-lg cursor-pointer whitespace-nowrap overflow-hidden text-ellipsis grid grid-cols-[minmax(0,_1fr)_auto] gap-2 items-center outline-none select-none [&[data-highlighted]]:bg-bg-300 [&[data-highlighted]]:text-text-000";
function vC(e2, t2) {
  if (typeof e2 == "function") return e2(t2);
  e2 != null && (e2.current = t2);
}
function bC(...e2) {
  return (t2) => {
    let n2 = !1;
    const r2 = e2.map((e3) => {
      const r3 = vC(e3, t2);
      return n2 || typeof r3 != "function" || (n2 = !0), r3;
    });
    if (n2) return () => {
      for (let t3 = 0; t3 < r2.length; t3++) {
        const n3 = r2[t3];
        typeof n3 == "function" ? n3() : vC(e2[t3], null);
      }
    };
  };
}
function _C(...e2) {
  return Re.useCallback(bC(...e2), e2);
}
function wC(e2) {
  const t2 = xC(e2), n2 = Re.forwardRef((e3, n3) => {
    const {
      children: r2,
      ...o2
    } = e3, i2 = Re.Children.toArray(r2), a2 = i2.find(CC);
    if (a2) {
      const e4 = a2.props.children, r3 = i2.map((t3) => t3 === a2 ? Re.Children.count(e4) > 1 ? Re.Children.only(null) : Re.isValidElement(e4) ? e4.props.children : null : t3);
      return (0, Me.jsx)(t2, {
        ...o2,
        ref: n3,
        children: Re.isValidElement(e4) ? Re.cloneElement(e4, void 0, r3) : null
      });
    }
    return (0, Me.jsx)(t2, {
      ...o2,
      ref: n3,
      children: r2
    });
  });
  return n2.displayName = `${e2}.Slot`, n2;
}
function xC(e2) {
  const t2 = Re.forwardRef((e3, t3) => {
    const {
      children: n2,
      ...r2
    } = e3;
    if (Re.isValidElement(n2)) {
      const e4 = (function(e5) {
        let t4 = Object.getOwnPropertyDescriptor(e5.props, "ref")?.get, n3 = t4 && "isReactWarning" in t4 && t4.isReactWarning;
        return n3 ? e5.ref : (t4 = Object.getOwnPropertyDescriptor(e5, "ref")?.get, n3 = t4 && "isReactWarning" in t4 && t4.isReactWarning, n3 ? e5.props.ref : e5.props.ref || e5.ref);
      })(n2), o2 = (function(e5, t4) {
        const n3 = {
          ...t4
        };
        for (const r3 in t4) {
          const o3 = e5[r3], i2 = t4[r3];
          /^on[A-Z]/.test(r3) ? o3 && i2 ? n3[r3] = (...e6) => {
            const t5 = i2(...e6);
            return o3(...e6), t5;
          } : o3 && (n3[r3] = o3) : r3 === "style" ? n3[r3] = {
            ...o3,
            ...i2
          } : r3 === "className" && (n3[r3] = [o3, i2].filter(Boolean).join(" "));
        }
        return {
          ...e5,
          ...n3
        };
      })(r2, n2.props);
      return n2.type !== Re.Fragment && (o2.ref = t3 ? bC(t3, e4) : e4), Re.cloneElement(n2, o2);
    }
    return Re.Children.count(n2) > 1 ? Re.Children.only(null) : null;
  });
  return t2.displayName = `${e2}.SlotClone`, t2;
}
var EC = /* @__PURE__ */ Symbol("radix.slottable");
function CC(e2) {
  return Re.isValidElement(e2) && typeof e2.type == "function" && "__radixId" in e2.type && e2.type.__radixId === EC;
}
var SC = [
  "a",
  "button",
  "div",
  "form",
  "h2",
  "h3",
  "img",
  "input",
  "label",
  "li",
  "nav",
  "ol",
  "p",
  "select",
  "span",
  "svg",
  "ul"
].reduce((e2, t2) => {
  const n2 = wC(`Primitive.${t2}`), r2 = Re.forwardRef((e3, r3) => {
    const {
      asChild: o2,
      ...i2
    } = e3, a2 = o2 ? n2 : t2;
    return typeof window < "u" && (window[/* @__PURE__ */ Symbol.for("radix-ui")] = !0), (0, Me.jsx)(a2, {
      ...i2,
      ref: r3
    });
  });
  return r2.displayName = `Primitive.${t2}`, {
    ...e2,
    [t2]: r2
  };
}, {});
function RC(e2, t2) {
  e2 && ke.flushSync(() => e2.dispatchEvent(t2));
}
var kC = Object.freeze({
  position: "absolute",
  border: 0,
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  wordWrap: "normal"
}), AC = Re.forwardRef((e2, t2) => (0, Me.jsx)(SC.span, {
  ...e2,
  ref: t2,
  style: {
    ...kC,
    ...e2.style
  }
}));
AC.displayName = "VisuallyHidden";
var PC = AC;
function OC(e2, t2 = []) {
  let n2 = [];
  const r2 = () => {
    const t3 = n2.map((e3) => Re.createContext(e3));
    return function(n3) {
      const r3 = n3?.[e2] || t3;
      return Re.useMemo(() => ({
        [`__scope${e2}`]: {
          ...n3,
          [e2]: r3
        }
      }), [n3, r3]);
    };
  };
  return r2.scopeName = e2, [function(t3, r3) {
    const o2 = Re.createContext(r3), i2 = n2.length;
    n2 = [...n2, r3];
    const a2 = (t4) => {
      const {
        scope: n3,
        children: r4,
        ...a3
      } = t4, s2 = n3?.[e2]?.[i2] || o2, c2 = Re.useMemo(() => a3, Object.values(a3));
      return (0, Me.jsx)(s2.Provider, {
        value: c2,
        children: r4
      });
    };
    return a2.displayName = t3 + "Provider", [a2, function(n3, a3) {
      const s2 = a3?.[e2]?.[i2] || o2, c2 = Re.useContext(s2);
      if (c2) return c2;
      if (r3 !== void 0) return r3;
      throw new Error(`\`${n3}\` must be used within \`${t3}\``);
    }];
  }, TC(r2, ...t2)];
}
function TC(...e2) {
  const t2 = e2[0];
  if (e2.length === 1) return t2;
  const n2 = () => {
    const n3 = e2.map((e3) => ({
      useScope: e3(),
      scopeName: e3.scopeName
    }));
    return function(e3) {
      const r2 = n3.reduce((t3, {
        useScope: n4,
        scopeName: r3
      }) => ({
        ...t3,
        ...n4(e3)[`__scope${r3}`]
      }), {});
      return Re.useMemo(() => ({
        [`__scope${t2.scopeName}`]: r2
      }), [r2]);
    };
  };
  return n2.scopeName = t2.scopeName, n2;
}
function jC(e2) {
  const t2 = e2 + "CollectionProvider", [n2, r2] = OC(t2), [o2, i2] = n2(t2, {
    collectionRef: {
      current: null
    },
    itemMap: /* @__PURE__ */ new Map()
  }), a2 = (e3) => {
    const {
      scope: t3,
      children: n3
    } = e3, r3 = Re.useRef(null), i3 = Re.useRef(/* @__PURE__ */ new Map()).current;
    return (0, Me.jsx)(o2, {
      scope: t3,
      itemMap: i3,
      collectionRef: r3,
      children: n3
    });
  };
  a2.displayName = t2;
  const s2 = e2 + "CollectionSlot", c2 = wC(s2), l2 = Re.forwardRef((e3, t3) => {
    const {
      scope: n3,
      children: r3
    } = e3, o3 = _C(t3, i2(s2, n3).collectionRef);
    return (0, Me.jsx)(c2, {
      ref: o3,
      children: r3
    });
  });
  l2.displayName = s2;
  const u2 = e2 + "CollectionItemSlot", d2 = "data-radix-collection-item", f2 = wC(u2), h2 = Re.forwardRef((e3, t3) => {
    const {
      scope: n3,
      children: r3,
      ...o3
    } = e3, a3 = Re.useRef(null), s3 = _C(t3, a3), c3 = i2(u2, n3);
    return Re.useEffect(() => (c3.itemMap.set(a3, {
      ref: a3,
      ...o3
    }), () => {
      c3.itemMap.delete(a3);
    })), (0, Me.jsx)(f2, {
      [d2]: "",
      ref: s3,
      children: r3
    });
  });
  return h2.displayName = u2, [{
    Provider: a2,
    Slot: l2,
    ItemSlot: h2
  }, function(t3) {
    const n3 = i2(e2 + "CollectionConsumer", t3);
    return Re.useCallback(() => {
      const e3 = n3.collectionRef.current;
      if (!e3) return [];
      const t4 = Array.from(e3.querySelectorAll(`[${d2}]`));
      return Array.from(n3.itemMap.values()).sort((e4, n4) => t4.indexOf(e4.ref.current) - t4.indexOf(n4.ref.current));
    }, [n3.collectionRef, n3.itemMap]);
  }, r2];
}
typeof window > "u" || !window.document || window.document.createElement;
function MC(e2, t2, {
  checkForDefaultPrevented: n2 = !0
} = {}) {
  return function(r2) {
    if (e2?.(r2), n2 === !1 || !r2.defaultPrevented) return t2?.(r2);
  };
}
var DC = globalThis?.document ? Re.useLayoutEffect : () => {
}, NC = Re[" useInsertionEffect ".trim().toString()] || DC;
function LC({
  prop: e2,
  defaultProp: t2,
  onChange: n2 = () => {
  },
  caller: r2
}) {
  const [o2, i2, a2] = (function({
    defaultProp: e3,
    onChange: t3
  }) {
    const [n3, r3] = Re.useState(e3), o3 = Re.useRef(n3), i3 = Re.useRef(t3);
    return NC(() => {
      i3.current = t3;
    }, [t3]), Re.useEffect(() => {
      o3.current !== n3 && (i3.current?.(n3), o3.current = n3);
    }, [n3, o3]), [n3, r3, i3];
  })({
    defaultProp: t2,
    onChange: n2
  }), s2 = e2 !== void 0, c2 = s2 ? e2 : o2;
  {
    const t3 = Re.useRef(e2 !== void 0);
    Re.useEffect(() => {
      t3.current, t3.current = s2;
    }, [s2, r2]);
  }
  return [c2, Re.useCallback((t3) => {
    if (s2) {
      const n3 = /* @__PURE__ */ (function(e3) {
        return typeof e3 == "function";
      })(t3) ? t3(e2) : t3;
      n3 !== e2 && a2.current?.(n3);
    } else i2(t3);
  }, [s2, e2, i2, a2])];
}
var IC = (e2) => {
  const {
    present: t2,
    children: n2
  } = e2, r2 = (function(e3) {
    const [t3, n3] = Re.useState(), r3 = Re.useRef(null), o3 = Re.useRef(e3), i3 = Re.useRef("none"), [a2, s2] = (c2 = e3 ? "mounted" : "unmounted", l2 = {
      mounted: {
        UNMOUNT: "unmounted",
        ANIMATION_OUT: "unmountSuspended"
      },
      unmountSuspended: {
        MOUNT: "mounted",
        ANIMATION_END: "unmounted"
      },
      unmounted: {
        MOUNT: "mounted"
      }
    }, Re.useReducer((e4, t4) => l2[e4][t4] ?? e4, c2));
    var c2, l2;
    return Re.useEffect(() => {
      const e4 = $C(r3.current);
      i3.current = a2 === "mounted" ? e4 : "none";
    }, [a2]), DC(() => {
      const t4 = r3.current, n4 = o3.current;
      if (n4 !== e3) {
        const r4 = i3.current, a3 = $C(t4);
        s2(e3 ? "MOUNT" : a3 === "none" || t4?.display === "none" ? "UNMOUNT" : n4 && r4 !== a3 ? "ANIMATION_OUT" : "UNMOUNT"), o3.current = e3;
      }
    }, [e3, s2]), DC(() => {
      if (t3) {
        let e4;
        const n4 = t3.ownerDocument.defaultView ?? window, a3 = (i4) => {
          const a4 = $C(r3.current).includes(CSS.escape(i4.animationName));
          if (i4.target === t3 && a4 && (s2("ANIMATION_END"), !o3.current)) {
            const r4 = t3.style.animationFillMode;
            t3.style.animationFillMode = "forwards", e4 = n4.setTimeout(() => {
              t3.style.animationFillMode === "forwards" && (t3.style.animationFillMode = r4);
            });
          }
        }, c3 = (e5) => {
          e5.target === t3 && (i3.current = $C(r3.current));
        };
        return t3.addEventListener("animationstart", c3), t3.addEventListener(
          "animationcancel",
          a3
        ), t3.addEventListener("animationend", a3), () => {
          n4.clearTimeout(e4), t3.removeEventListener("animationstart", c3), t3.removeEventListener("animationcancel", a3), t3.removeEventListener(
            "animationend",
            a3
          );
        };
      }
      s2("ANIMATION_END");
    }, [t3, s2]), {
      isPresent: ["mounted", "unmountSuspended"].includes(a2),
      ref: Re.useCallback((e4) => {
        r3.current = e4 ? getComputedStyle(e4) : null, n3(e4);
      }, [])
    };
  })(t2), o2 = typeof n2 == "function" ? n2({
    present: r2.isPresent
  }) : Re.Children.only(n2), i2 = _C(r2.ref, (function(e3) {
    let t3 = Object.getOwnPropertyDescriptor(e3.props, "ref")?.get, n3 = t3 && "isReactWarning" in t3 && t3.isReactWarning;
    return n3 ? e3.ref : (t3 = Object.getOwnPropertyDescriptor(e3, "ref")?.get, n3 = t3 && "isReactWarning" in t3 && t3.isReactWarning, n3 ? e3.props.ref : e3.props.ref || e3.ref);
  })(o2));
  return typeof n2 == "function" || r2.isPresent ? Re.cloneElement(o2, {
    ref: i2
  }) : null;
};
function $C(e2) {
  return e2?.animationName || "none";
}
IC.displayName = "Presence";
var FC = Re[" useId ".trim().toString()] || (() => {
}), VC = 0;
function zC(e2) {
  const [t2, n2] = Re.useState(FC());
  return DC(() => {
    e2 || n2((e3) => e3 ?? String(VC++));
  }, [e2]), e2 || (t2 ? `radix-${t2}` : "");
}
var BC = Re.createContext(void 0);
function UC(e2) {
  const t2 = Re.useContext(BC);
  return e2 || t2 || "ltr";
}
function HC(e2) {
  const t2 = Re.useRef(e2);
  return Re.useEffect(() => {
    t2.current = e2;
  }), Re.useMemo(() => (...e3) => t2.current?.(...e3), []);
}
var WC, KC = "dismissableLayer.update", XC = "dismissableLayer.pointerDownOutside", GC = "dismissableLayer.focusOutside", qC = Re.createContext({
  layers: /* @__PURE__ */ new Set(),
  layersWithOutsidePointerEventsDisabled: /* @__PURE__ */ new Set(),
  branches: /* @__PURE__ */ new Set()
}), ZC = Re.forwardRef((e2, t2) => {
  const {
    disableOutsidePointerEvents: n2 = !1,
    onEscapeKeyDown: r2,
    onPointerDownOutside: o2,
    onFocusOutside: i2,
    onInteractOutside: a2,
    onDismiss: s2,
    ...c2
  } = e2, l2 = Re.useContext(qC), [u2, d2] = Re.useState(null), f2 = u2?.ownerDocument ?? globalThis?.document, [, h2] = Re.useState({}), p2 = _C(t2, (e3) => d2(e3)), m2 = Array.from(l2.layers), [g2] = [
    ...l2.layersWithOutsidePointerEventsDisabled
  ].slice(-1), y2 = m2.indexOf(g2), v2 = u2 ? m2.indexOf(u2) : -1, b2 = l2.layersWithOutsidePointerEventsDisabled.size > 0, _2 = v2 >= y2, w2 = (function(e3, t3 = globalThis?.document) {
    const n3 = HC(e3), r3 = Re.useRef(!1), o3 = Re.useRef(() => {
    });
    return Re.useEffect(() => {
      const e4 = (e5) => {
        if (e5.target && !r3.current) {
          let r4 = function() {
            QC(XC, n3, i4, {
              discrete: !0
            });
          };
          const i4 = {
            originalEvent: e5
          };
          e5.pointerType === "touch" ? (t3.removeEventListener("click", o3.current), o3.current = r4, t3.addEventListener("click", o3.current, {
            once: !0
          })) : r4();
        } else t3.removeEventListener("click", o3.current);
        r3.current = !1;
      }, i3 = window.setTimeout(() => {
        t3.addEventListener("pointerdown", e4);
      }, 0);
      return () => {
        window.clearTimeout(i3), t3.removeEventListener("pointerdown", e4), t3.removeEventListener("click", o3.current);
      };
    }, [t3, n3]), {
      onPointerDownCapture: () => r3.current = !0
    };
  })((e3) => {
    const t3 = e3.target, n3 = [...l2.branches].some((e4) => e4.contains(t3));
    _2 && !n3 && (o2?.(e3), a2?.(e3), e3.defaultPrevented || s2?.());
  }, f2), x2 = (function(e3, t3 = globalThis?.document) {
    const n3 = HC(e3), r3 = Re.useRef(!1);
    return Re.useEffect(() => {
      const e4 = (e5) => {
        e5.target && !r3.current && QC(GC, n3, {
          originalEvent: e5
        }, {
          discrete: !1
        });
      };
      return t3.addEventListener("focusin", e4), () => t3.removeEventListener("focusin", e4);
    }, [t3, n3]), {
      onFocusCapture: () => r3.current = !0,
      onBlurCapture: () => r3.current = !1
    };
  })((e3) => {
    const t3 = e3.target;
    [...l2.branches].some((e4) => e4.contains(t3)) || (i2?.(e3), a2?.(e3), e3.defaultPrevented || s2?.());
  }, f2);
  return (function(e3, t3 = globalThis?.document) {
    const n3 = HC(e3);
    Re.useEffect(() => {
      const e4 = (e5) => {
        e5.key === "Escape" && n3(e5);
      };
      return t3.addEventListener("keydown", e4, {
        capture: !0
      }), () => t3.removeEventListener("keydown", e4, {
        capture: !0
      });
    }, [n3, t3]);
  })((e3) => {
    v2 === l2.layers.size - 1 && (r2?.(e3), !e3.defaultPrevented && s2 && (e3.preventDefault(), s2()));
  }, f2), Re.useEffect(() => {
    if (u2) return n2 && (l2.layersWithOutsidePointerEventsDisabled.size === 0 && (WC = f2.body.style.pointerEvents, f2.body.style.pointerEvents = "none"), l2.layersWithOutsidePointerEventsDisabled.add(u2)), l2.layers.add(u2), YC(), () => {
      n2 && l2.layersWithOutsidePointerEventsDisabled.size === 1 && (f2.body.style.pointerEvents = WC);
    };
  }, [u2, f2, n2, l2]), Re.useEffect(() => () => {
    u2 && (l2.layers.delete(u2), l2.layersWithOutsidePointerEventsDisabled.delete(u2), YC());
  }, [u2, l2]), Re.useEffect(() => {
    const e3 = () => h2({});
    return document.addEventListener(KC, e3), () => document.removeEventListener(KC, e3);
  }, []), (0, Me.jsx)(SC.div, {
    ...c2,
    ref: p2,
    style: {
      pointerEvents: b2 ? _2 ? "auto" : "none" : void 0,
      ...e2.style
    },
    onFocusCapture: MC(e2.onFocusCapture, x2.onFocusCapture),
    onBlurCapture: MC(e2.onBlurCapture, x2.onBlurCapture),
    onPointerDownCapture: MC(e2.onPointerDownCapture, w2.onPointerDownCapture)
  });
});
ZC.displayName = "DismissableLayer";
function YC() {
  const e2 = new CustomEvent(KC);
  document.dispatchEvent(e2);
}
function QC(e2, t2, n2, {
  discrete: r2
}) {
  const o2 = n2.originalEvent.target, i2 = new CustomEvent(e2, {
    bubbles: !1,
    cancelable: !0,
    detail: n2
  });
  t2 && o2.addEventListener(e2, t2, {
    once: !0
  }), r2 ? RC(o2, i2) : o2.dispatchEvent(i2);
}
Re.forwardRef((e2, t2) => {
  const n2 = Re.useContext(qC), r2 = Re.useRef(null), o2 = _C(t2, r2);
  return Re.useEffect(() => {
    const e3 = r2.current;
    if (e3) return n2.branches.add(e3), () => {
      n2.branches.delete(e3);
    };
  }, [n2.branches]), (0, Me.jsx)(SC.div, {
    ...e2,
    ref: o2
  });
}).displayName = "DismissableLayerBranch";
var JC = "focusScope.autoFocusOnMount", eS = "focusScope.autoFocusOnUnmount", tS = {
  bubbles: !1,
  cancelable: !0
}, nS = Re.forwardRef((e2, t2) => {
  const {
    loop: n2 = !1,
    trapped: r2 = !1,
    onMountAutoFocus: o2,
    onUnmountAutoFocus: i2,
    ...a2
  } = e2, [s2, c2] = Re.useState(null), l2 = HC(o2), u2 = HC(i2), d2 = Re.useRef(null), f2 = _C(t2, (e3) => c2(e3)), h2 = Re.useRef({
    paused: !1,
    pause() {
      this.paused = !0;
    },
    resume() {
      this.paused = !1;
    }
  }).current;
  Re.useEffect(() => {
    if (r2) {
      let e3 = function(e4) {
        if (h2.paused || !s2) return;
        const t4 = e4.target;
        s2.contains(t4) ? d2.current = t4 : aS(d2.current, {
          select: !0
        });
      }, t3 = function(e4) {
        if (h2.paused || !s2) return;
        const t4 = e4.relatedTarget;
        t4 !== null && (s2.contains(t4) || aS(d2.current, {
          select: !0
        }));
      }, n3 = function(e4) {
        if (document.activeElement === document.body)
          for (const t4 of e4) t4.removedNodes.length > 0 && aS(s2);
      };
      document.addEventListener("focusin", e3), document.addEventListener("focusout", t3);
      const r3 = new MutationObserver(n3);
      return s2 && r3.observe(s2, {
        childList: !0,
        subtree: !0
      }), () => {
        document.removeEventListener("focusin", e3), document.removeEventListener(
          "focusout",
          t3
        ), r3.disconnect();
      };
    }
  }, [r2, s2, h2.paused]), Re.useEffect(() => {
    if (s2) {
      sS.add(h2);
      const t3 = document.activeElement;
      if (!s2.contains(t3)) {
        const n3 = new CustomEvent(JC, tS);
        s2.addEventListener(JC, l2), s2.dispatchEvent(n3), n3.defaultPrevented || ((function(e4, {
          select: t4 = !1
        } = {}) {
          const n4 = document.activeElement;
          for (const r3 of e4)
            if (aS(r3, {
              select: t4
            }), document.activeElement !== n4) return;
        })((e3 = rS(s2), e3.filter((e4) => e4.tagName !== "A")), {
          select: !0
        }), document.activeElement === t3 && aS(s2));
      }
      return () => {
        s2.removeEventListener(JC, l2), setTimeout(() => {
          const e4 = new CustomEvent(eS, tS);
          s2.addEventListener(eS, u2), s2.dispatchEvent(e4), e4.defaultPrevented || aS(t3 ?? document.body, {
            select: !0
          }), s2.removeEventListener(eS, u2), sS.remove(h2);
        }, 0);
      };
    }
    var e3;
  }, [s2, l2, u2, h2]);
  const p2 = Re.useCallback((e3) => {
    if (!n2 && !r2 || h2.paused) return;
    const t3 = e3.key === "Tab" && !e3.altKey && !e3.ctrlKey && !e3.metaKey, o3 = document.activeElement;
    if (t3 && o3) {
      const t4 = e3.currentTarget, [r3, i3] = (function(e4) {
        const t5 = rS(e4);
        return [oS(t5, e4), oS(t5.reverse(), e4)];
      })(t4);
      r3 && i3 ? e3.shiftKey || o3 !== i3 ? e3.shiftKey && o3 === r3 && (e3.preventDefault(), n2 && aS(i3, {
        select: !0
      })) : (e3.preventDefault(), n2 && aS(r3, {
        select: !0
      })) : o3 === t4 && e3.preventDefault();
    }
  }, [n2, r2, h2.paused]);
  return (0, Me.jsx)(SC.div, {
    tabIndex: -1,
    ...a2,
    ref: f2,
    onKeyDown: p2
  });
});
function rS(e2) {
  const t2 = [], n2 = document.createTreeWalker(e2, NodeFilter.SHOW_ELEMENT, {
    acceptNode: (e3) => {
      const t3 = e3.tagName === "INPUT" && e3.type === "hidden";
      return e3.disabled || e3.hidden || t3 ? NodeFilter.FILTER_SKIP : e3.tabIndex >= 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    }
  });
  for (; n2.nextNode(); ) t2.push(n2.currentNode);
  return t2;
}
function oS(e2, t2) {
  for (const n2 of e2)
    if (!iS(n2, {
      upTo: t2
    })) return n2;
}
function iS(e2, {
  upTo: t2
}) {
  if (getComputedStyle(e2).visibility === "hidden") return !0;
  for (; e2; ) {
    if (t2 !== void 0 && e2 === t2) return !1;
    if (getComputedStyle(e2).display === "none") return !0;
    e2 = e2.parentElement;
  }
  return !1;
}
function aS(e2, {
  select: t2 = !1
} = {}) {
  if (e2 && e2.focus) {
    const n2 = document.activeElement;
    e2.focus({
      preventScroll: !0
    }), e2 !== n2 && (function(e3) {
      return e3 instanceof HTMLInputElement && "select" in e3;
    })(e2) && t2 && e2.select();
  }
}
nS.displayName = "FocusScope";
var sS = /* @__PURE__ */ (function() {
  let e2 = [];
  return {
    add(t2) {
      const n2 = e2[0];
      t2 !== n2 && n2?.pause(), e2 = cS(e2, t2), e2.unshift(t2);
    },
    remove(t2) {
      e2 = cS(e2, t2), e2[0]?.resume();
    }
  };
})();
function cS(e2, t2) {
  const n2 = [...e2], r2 = n2.indexOf(t2);
  return r2 !== -1 && n2.splice(r2, 1), n2;
}
var lS = Re.forwardRef((e2, t2) => {
  const {
    container: n2,
    ...r2
  } = e2, [o2, i2] = Re.useState(!1);
  DC(() => i2(!0), []);
  const a2 = n2 || o2 && globalThis?.document?.body;
  return a2 ? ke.createPortal((0, Me.jsx)(SC.div, {
    ...r2,
    ref: t2
  }), a2) : null;
});
lS.displayName = "Portal";
var uS = 0;
function dS() {
  Re.useEffect(() => {
    const e2 = document.querySelectorAll("[data-radix-focus-guard]");
    return document.body.insertAdjacentElement("afterbegin", e2[0] ?? fS()), document.body.insertAdjacentElement("beforeend", e2[1] ?? fS()), uS++, () => {
      uS === 1 && document.querySelectorAll("[data-radix-focus-guard]").forEach((e3) => e3.remove()), uS--;
    };
  }, []);
}
function fS() {
  const e2 = document.createElement("span");
  return e2.setAttribute("data-radix-focus-guard", ""), e2.tabIndex = 0, e2.style.outline = "none", e2.style.opacity = "0", e2.style.position = "fixed", e2.style.pointerEvents = "none", e2;
}
var hS = function() {
  return hS = Object.assign || function(e2) {
    for (var t2, n2 = 1, r2 = arguments.length; n2 < r2; n2++)
      for (var o2 in t2 = arguments[n2]) Object.prototype.hasOwnProperty.call(t2, o2) && (e2[o2] = t2[o2]);
    return e2;
  }, hS.apply(this, arguments);
};
function pS(e2, t2) {
  var n2 = {};
  for (var r2 in e2) Object.prototype.hasOwnProperty.call(e2, r2) && t2.indexOf(r2) < 0 && (n2[r2] = e2[r2]);
  if (e2 != null && typeof Object.getOwnPropertySymbols == "function") {
    var o2 = 0;
    for (r2 = Object.getOwnPropertySymbols(e2); o2 < r2.length; o2++) t2.indexOf(r2[o2]) < 0 && Object.prototype.propertyIsEnumerable.call(e2, r2[o2]) && (n2[r2[o2]] = e2[r2[o2]]);
  }
  return n2;
}
var mS = "right-scroll-bar-position", gS = "width-before-scroll-bar";
function yS(e2, t2) {
  return typeof e2 == "function" ? e2(t2) : e2 && (e2.current = t2), e2;
}
var vS = typeof window < "u" ? Re.useLayoutEffect : Re.useEffect, bS = /* @__PURE__ */ new WeakMap();
function _S(e2, t2) {
  var n2, r2, o2, i2 = (n2 = t2 || null, r2 = function(t3) {
    return e2.forEach(function(e3) {
      return yS(e3, t3);
    });
  }, (o2 = (0, Re.useState)(function() {
    return {
      value: n2,
      callback: r2,
      facade: {
        get current() {
          return o2.value;
        },
        set current(e3) {
          var t3 = o2.value;
          t3 !== e3 && (o2.value = e3, o2.callback(e3, t3));
        }
      }
    };
  })[0]).callback = r2, o2.facade);
  return vS(function() {
    var t3 = bS.get(i2);
    if (t3) {
      var n3 = new Set(t3), r3 = new Set(e2), o3 = i2.current;
      n3.forEach(function(e3) {
        r3.has(e3) || yS(e3, null);
      }), r3.forEach(function(e3) {
        n3.has(e3) || yS(e3, o3);
      });
    }
    bS.set(i2, e2);
  }, [e2]), i2;
}
function wS(e2) {
  return e2;
}
var xS = function(e2) {
  var t2 = e2.sideCar, n2 = pS(e2, ["sideCar"]);
  if (!t2) throw new Error("Sidecar: please provide `sideCar` property to import the right car");
  var r2 = t2.read();
  if (!r2) throw new Error("Sidecar medium not found");
  return Re.createElement(r2, hS({}, n2));
};
xS.isSideCarExport = !0;
var ES = (function(e2) {
  e2 === void 0 && (e2 = {});
  var t2 = (function(e3, t3) {
    t3 === void 0 && (t3 = wS);
    var n2 = [], r2 = !1;
    return {
      read: function() {
        if (r2) throw new Error(
          "Sidecar: could not `read` from an `assigned` medium. `read` could be used only with `useMedium`."
        );
        return n2.length ? n2[n2.length - 1] : e3;
      },
      useMedium: function(e4) {
        var o2 = t3(e4, r2);
        return n2.push(o2), function() {
          n2 = n2.filter(function(e5) {
            return e5 !== o2;
          });
        };
      },
      assignSyncMedium: function(e4) {
        for (r2 = !0; n2.length; ) {
          var t4 = n2;
          n2 = [], t4.forEach(e4);
        }
        n2 = {
          push: function(t5) {
            return e4(t5);
          },
          filter: function() {
            return n2;
          }
        };
      },
      assignMedium: function(e4) {
        r2 = !0;
        var t4 = [];
        if (n2.length) {
          var o2 = n2;
          n2 = [], o2.forEach(e4), t4 = n2;
        }
        var i2 = function() {
          var n3 = t4;
          t4 = [], n3.forEach(e4);
        }, a2 = function() {
          return Promise.resolve().then(i2);
        };
        a2(), n2 = {
          push: function(e5) {
            t4.push(e5), a2();
          },
          filter: function(e5) {
            return t4 = t4.filter(e5), n2;
          }
        };
      }
    };
  })(null);
  return t2.options = hS({
    async: !0,
    ssr: !1
  }, e2), t2;
})(), CS = function() {
}, SS = Re.forwardRef(function(e2, t2) {
  var n2 = Re.useRef(null), r2 = Re.useState({
    onScrollCapture: CS,
    onWheelCapture: CS,
    onTouchMoveCapture: CS
  }), o2 = r2[0], i2 = r2[1], a2 = e2.forwardProps, s2 = e2.children, c2 = e2.className, l2 = e2.removeScrollBar, u2 = e2.enabled, d2 = e2.shards, f2 = e2.sideCar, h2 = e2.noRelative, p2 = e2.noIsolation, m2 = e2.inert, g2 = e2.allowPinchZoom, y2 = e2.as, v2 = y2 === void 0 ? "div" : y2, b2 = e2.gapMode, _2 = pS(e2, [
    "forwardProps",
    "children",
    "className",
    "removeScrollBar",
    "enabled",
    "shards",
    "sideCar",
    "noRelative",
    "noIsolation",
    "inert",
    "allowPinchZoom",
    "as",
    "gapMode"
  ]), w2 = f2, x2 = _S([n2, t2]), E2 = hS(hS({}, _2), o2);
  return Re.createElement(Re.Fragment, null, u2 && Re.createElement(w2, {
    sideCar: ES,
    removeScrollBar: l2,
    shards: d2,
    noRelative: h2,
    noIsolation: p2,
    inert: m2,
    setCallbacks: i2,
    allowPinchZoom: !!g2,
    lockRef: n2,
    gapMode: b2
  }), a2 ? Re.cloneElement(Re.Children.only(s2), hS(hS({}, E2), {
    ref: x2
  })) : Re.createElement(v2, hS({}, E2, {
    className: c2,
    ref: x2
  }), s2));
});
SS.defaultProps = {
  enabled: !0,
  removeScrollBar: !0,
  inert: !1
}, SS.classNames = {
  fullWidth: gS,
  zeroRight: mS
};
function RS() {
  if (!document) return null;
  var e2 = document.createElement("style");
  e2.type = "text/css";
  var t2 = (function() {
    if (typeof __webpack_nonce__ < "u") return __webpack_nonce__;
  })();
  return t2 && e2.setAttribute("nonce", t2), e2;
}
var kS = function() {
  var e2 = 0, t2 = null;
  return {
    add: function(n2) {
      var r2, o2;
      e2 == 0 && (t2 = RS()) && (o2 = n2, (r2 = t2).styleSheet ? r2.styleSheet.cssText = o2 : r2.appendChild(document.createTextNode(o2)), (function(e3) {
        (document.head || document.getElementsByTagName("head")[0]).appendChild(e3);
      })(t2)), e2++;
    },
    remove: function() {
      !--e2 && t2 && (t2.parentNode && t2.parentNode.removeChild(t2), t2 = null);
    }
  };
}, AS = function() {
  var e2, t2 = (e2 = kS(), function(t3, n2) {
    Re.useEffect(function() {
      return e2.add(t3), function() {
        e2.remove();
      };
    }, [t3 && n2]);
  });
  return function(e3) {
    var n2 = e3.styles, r2 = e3.dynamic;
    return t2(n2, r2), null;
  };
}, PS = {
  left: 0,
  top: 0,
  right: 0,
  gap: 0
}, OS = function(e2) {
  return parseInt(e2 || "", 10) || 0;
}, TS = function(e2) {
  if (e2 === void 0 && (e2 = "margin"), typeof window > "u") return PS;
  var t2 = (function(e3) {
    var t3 = window.getComputedStyle(document.body), n3 = t3[e3 === "padding" ? "paddingLeft" : "marginLeft"], r3 = t3[e3 === "padding" ? "paddingTop" : "marginTop"], o2 = t3[e3 === "padding" ? "paddingRight" : "marginRight"];
    return [OS(n3), OS(r3), OS(o2)];
  })(e2), n2 = document.documentElement.clientWidth, r2 = window.innerWidth;
  return {
    left: t2[0],
    top: t2[1],
    right: t2[2],
    gap: Math.max(0, r2 - n2 + t2[2] - t2[0])
  };
}, jS = AS(), MS = "data-scroll-locked", DS = function(e2, t2, n2, r2) {
  var o2 = e2.left, i2 = e2.top, a2 = e2.right, s2 = e2.gap;
  return n2 === void 0 && (n2 = "margin"), `
  .`.concat(
    "with-scroll-bars-hidden",
    ` {
   overflow: hidden `
  ).concat(r2, `;
   padding-right: `).concat(s2, "px ").concat(
    r2,
    `;
  }
  body[`
  ).concat(MS, `] {
    overflow: hidden `).concat(
    r2,
    `;
    overscroll-behavior: contain;
    `
  ).concat([
    t2 && "position: relative ".concat(
      r2,
      ";"
    ),
    n2 === "margin" && `
    padding-left: `.concat(o2, `px;
    padding-top: `).concat(i2, `px;
    padding-right: `).concat(
      a2,
      `px;
    margin-left:0;
    margin-top:0;
    margin-right: `
    ).concat(s2, "px ").concat(r2, `;
    `),
    n2 === "padding" && "padding-right: ".concat(s2, "px ").concat(
      r2,
      ";"
    )
  ].filter(Boolean).join(""), `
  }
  
  .`).concat(mS, ` {
    right: `).concat(s2, "px ").concat(r2, `;
  }
  
  .`).concat(gS, ` {
    margin-right: `).concat(s2, "px ").concat(
    r2,
    `;
  }
  
  .`
  ).concat(mS, " .").concat(mS, ` {
    right: 0 `).concat(
    r2,
    `;
  }
  
  .`
  ).concat(gS, " .").concat(gS, ` {
    margin-right: 0 `).concat(
    r2,
    `;
  }
  
  body[`
  ).concat(MS, `] {
    `).concat(
    "--removed-body-scroll-bar-size",
    ": "
  ).concat(s2, `px;
  }
`);
}, NS = function() {
  var e2 = parseInt(document.body.getAttribute("data-scroll-locked") || "0", 10);
  return isFinite(e2) ? e2 : 0;
}, LS = function(e2) {
  var t2 = e2.noRelative, n2 = e2.noImportant, r2 = e2.gapMode, o2 = r2 === void 0 ? "margin" : r2;
  Re.useEffect(function() {
    return document.body.setAttribute(MS, (NS() + 1).toString()), function() {
      var e3 = NS() - 1;
      e3 <= 0 ? document.body.removeAttribute(MS) : document.body.setAttribute(MS, e3.toString());
    };
  }, []);
  var i2 = Re.useMemo(function() {
    return TS(o2);
  }, [o2]);
  return Re.createElement(jS, {
    styles: DS(i2, !t2, o2, n2 ? "" : "!important")
  });
}, IS = !1;
if (typeof window < "u") try {
  var $S = Object.defineProperty({}, "passive", {
    get: function() {
      return IS = !0, !0;
    }
  });
  window.addEventListener("test", $S, $S), window.removeEventListener("test", $S, $S);
} catch {
  IS = !1;
}
var FS = !!IS && {
  passive: !1
}, VS = function(e2, t2) {
  if (!(e2 instanceof Element)) return !1;
  var n2 = window.getComputedStyle(e2);
  return n2[t2] !== "hidden" && !(n2.overflowY === n2.overflowX && !(function(e3) {
    return e3.tagName === "TEXTAREA";
  })(e2) && n2[t2] === "visible");
}, zS = function(e2, t2) {
  var n2 = t2.ownerDocument, r2 = t2;
  do {
    if (typeof ShadowRoot < "u" && r2 instanceof ShadowRoot && (r2 = r2.host), BS(e2, r2)) {
      var o2 = US(e2, r2);
      if (o2[1] > o2[2]) return !0;
    }
    r2 = r2.parentNode;
  } while (r2 && r2 !== n2.body);
  return !1;
}, BS = function(e2, t2) {
  return e2 === "v" ? (function(e3) {
    return VS(e3, "overflowY");
  })(t2) : (function(e3) {
    return VS(e3, "overflowX");
  })(t2);
}, US = function(e2, t2) {
  return e2 === "v" ? [(n2 = t2).scrollTop, n2.scrollHeight, n2.clientHeight] : (function(e3) {
    return [e3.scrollLeft, e3.scrollWidth, e3.clientWidth];
  })(t2);
  var n2;
}, HS = function(e2) {
  return "changedTouches" in e2 ? [e2.changedTouches[0].clientX, e2.changedTouches[0].clientY] : [
    0,
    0
  ];
}, WS = function(e2) {
  return [e2.deltaX, e2.deltaY];
}, KS = function(e2) {
  return e2 && "current" in e2 ? e2.current : e2;
}, XS = function(e2) {
  return `
  .block-interactivity-`.concat(
    e2,
    ` {pointer-events: none;}
  .allow-interactivity-`
  ).concat(e2, ` {pointer-events: all;}
`);
}, GS = 0, qS = [];
function ZS(e2) {
  for (var t2 = null; e2 !== null; ) e2 instanceof ShadowRoot && (t2 = e2.host, e2 = e2.host), e2 = e2.parentNode;
  return t2;
}
var YS, QS = (YS = function(e2) {
  var t2 = Re.useRef([]), n2 = Re.useRef([0, 0]), r2 = Re.useRef(), o2 = Re.useState(GS++)[0], i2 = Re.useState(AS)[0], a2 = Re.useRef(e2);
  Re.useEffect(function() {
    a2.current = e2;
  }, [e2]), Re.useEffect(function() {
    if (e2.inert) {
      document.body.classList.add("block-interactivity-".concat(o2));
      var t3 = (function(e3, t4, n3) {
        if (n3 || arguments.length === 2)
          for (var r3, o3 = 0, i3 = t4.length; o3 < i3; o3++) !r3 && o3 in t4 || (r3 || (r3 = Array.prototype.slice.call(t4, 0, o3)), r3[o3] = t4[o3]);
        return e3.concat(r3 || Array.prototype.slice.call(t4));
      })([e2.lockRef.current], (e2.shards || []).map(KS), !0).filter(Boolean);
      return t3.forEach(function(e3) {
        return e3.classList.add("allow-interactivity-".concat(o2));
      }), function() {
        document.body.classList.remove("block-interactivity-".concat(o2)), t3.forEach(
          function(e3) {
            return e3.classList.remove("allow-interactivity-".concat(o2));
          }
        );
      };
    }
  }, [e2.inert, e2.lockRef.current, e2.shards]);
  var s2 = Re.useCallback(function(e3, t3) {
    if ("touches" in e3 && e3.touches.length === 2 || e3.type === "wheel" && e3.ctrlKey)
      return !a2.current.allowPinchZoom;
    var o3, i3 = HS(e3), s3 = n2.current, c3 = "deltaX" in e3 ? e3.deltaX : s3[0] - i3[0], l3 = "deltaY" in e3 ? e3.deltaY : s3[1] - i3[1], u3 = e3.target, d3 = Math.abs(c3) > Math.abs(l3) ? "h" : "v";
    if ("touches" in e3 && d3 === "h" && u3.type === "range") return !1;
    var f3 = zS(d3, u3);
    if (!f3) return !0;
    if (f3 ? o3 = d3 : (o3 = d3 === "v" ? "h" : "v", f3 = zS(d3, u3)), !f3) return !1;
    if (!r2.current && "changedTouches" in e3 && (c3 || l3) && (r2.current = o3), !o3) return !0;
    var h3 = r2.current || o3;
    return (function(e4, t4, n3, r3, o4) {
      var i4 = /* @__PURE__ */ (function(e5, t5) {
        return e5 === "h" && t5 === "rtl" ? -1 : 1;
      })(e4, window.getComputedStyle(t4).direction), a3 = i4 * r3, s4 = n3.target, c4 = t4.contains(s4), l4 = !1, u4 = a3 > 0, d4 = 0, f4 = 0;
      do {
        if (!s4) break;
        var h4 = US(e4, s4), p3 = h4[0], m2 = h4[1] - h4[2] - i4 * p3;
        (p3 || m2) && BS(e4, s4) && (d4 += m2, f4 += p3);
        var g2 = s4.parentNode;
        s4 = g2 && g2.nodeType === Node.DOCUMENT_FRAGMENT_NODE ? g2.host : g2;
      } while (!c4 && s4 !== document.body || c4 && (t4.contains(s4) || t4 === s4));
      return (u4 && (o4 && Math.abs(d4) < 1 || !o4 && a3 > d4) || !u4 && (o4 && Math.abs(f4) < 1 || !o4 && -a3 > f4)) && (l4 = !0), l4;
    })(h3, t3, e3, h3 === "h" ? c3 : l3, !0);
  }, []), c2 = Re.useCallback(function(e3) {
    var n3 = e3;
    if (qS.length && qS[qS.length - 1] === i2) {
      var r3 = "deltaY" in n3 ? WS(n3) : HS(n3), o3 = t2.current.filter(function(e4) {
        return e4.name === n3.type && (e4.target === n3.target || n3.target === e4.shadowParent) && (t3 = e4.delta, o4 = r3, t3[0] === o4[0] && t3[1] === o4[1]);
        var t3, o4;
      })[0];
      if (o3 && o3.should) n3.cancelable && n3.preventDefault();
      else if (!o3) {
        var c3 = (a2.current.shards || []).map(KS).filter(Boolean).filter(function(e4) {
          return e4.contains(n3.target);
        });
        (c3.length > 0 ? s2(n3, c3[0]) : !a2.current.noIsolation) && n3.cancelable && n3.preventDefault();
      }
    }
  }, []), l2 = Re.useCallback(function(e3, n3, r3, o3) {
    var i3 = {
      name: e3,
      delta: n3,
      target: r3,
      should: o3,
      shadowParent: ZS(r3)
    };
    t2.current.push(i3), setTimeout(function() {
      t2.current = t2.current.filter(function(e4) {
        return e4 !== i3;
      });
    }, 1);
  }, []), u2 = Re.useCallback(function(e3) {
    n2.current = HS(e3), r2.current = void 0;
  }, []), d2 = Re.useCallback(function(t3) {
    l2(t3.type, WS(t3), t3.target, s2(t3, e2.lockRef.current));
  }, []), f2 = Re.useCallback(function(t3) {
    l2(t3.type, HS(t3), t3.target, s2(t3, e2.lockRef.current));
  }, []);
  Re.useEffect(function() {
    return qS.push(i2), e2.setCallbacks({
      onScrollCapture: d2,
      onWheelCapture: d2,
      onTouchMoveCapture: f2
    }), document.addEventListener("wheel", c2, FS), document.addEventListener(
      "touchmove",
      c2,
      FS
    ), document.addEventListener("touchstart", u2, FS), function() {
      qS = qS.filter(function(e3) {
        return e3 !== i2;
      }), document.removeEventListener("wheel", c2, FS), document.removeEventListener(
        "touchmove",
        c2,
        FS
      ), document.removeEventListener("touchstart", u2, FS);
    };
  }, []);
  var h2 = e2.removeScrollBar, p2 = e2.inert;
  return Re.createElement(Re.Fragment, null, p2 ? Re.createElement(i2, {
    styles: XS(o2)
  }) : null, h2 ? Re.createElement(LS, {
    noRelative: e2.noRelative,
    gapMode: e2.gapMode
  }) : null);
}, ES.useMedium(YS), xS), JS = Re.forwardRef(function(e2, t2) {
  return Re.createElement(SS, hS({}, e2, {
    ref: t2,
    sideCar: QS
  }));
});
JS.classNames = SS.classNames;
var eR = /* @__PURE__ */ new WeakMap(), tR = /* @__PURE__ */ new WeakMap(), nR = {}, rR = 0, oR = function(e2) {
  return e2 && (e2.host || oR(e2.parentNode));
}, iR = function(e2, t2, n2, r2) {
  var o2 = (function(e3, t3) {
    return t3.map(function(t4) {
      if (e3.contains(t4)) return t4;
      var n3 = oR(t4);
      return n3 && e3.contains(n3) ? n3 : null;
    }).filter(function(e4) {
      return !!e4;
    });
  })(t2, Array.isArray(e2) ? e2 : [e2]);
  nR[n2] || (nR[n2] = /* @__PURE__ */ new WeakMap());
  var i2 = nR[n2], a2 = [], s2 = /* @__PURE__ */ new Set(), c2 = new Set(o2), l2 = function(e3) {
    e3 && !s2.has(e3) && (s2.add(e3), l2(e3.parentNode));
  };
  o2.forEach(l2);
  var u2 = function(e3) {
    e3 && !c2.has(e3) && Array.prototype.forEach.call(e3.children, function(e4) {
      if (s2.has(e4)) u2(e4);
      else try {
        var t3 = e4.getAttribute(r2), o3 = t3 !== null && t3 !== "false", c3 = (eR.get(e4) || 0) + 1, l3 = (i2.get(e4) || 0) + 1;
        eR.set(e4, c3), i2.set(e4, l3), a2.push(e4), c3 === 1 && o3 && tR.set(e4, !0), l3 === 1 && e4.setAttribute(n2, "true"), o3 || e4.setAttribute(r2, "true");
      } catch {
      }
    });
  };
  return u2(t2), s2.clear(), rR++, function() {
    a2.forEach(function(e3) {
      var t3 = eR.get(e3) - 1, o3 = i2.get(e3) - 1;
      eR.set(e3, t3), i2.set(e3, o3), t3 || (tR.has(e3) || e3.removeAttribute(r2), tR.delete(e3)), o3 || e3.removeAttribute(n2);
    }), --rR || (eR = /* @__PURE__ */ new WeakMap(), eR = /* @__PURE__ */ new WeakMap(), tR = /* @__PURE__ */ new WeakMap(), nR = {});
  };
}, aR = function(e2, t2, n2) {
  n2 === void 0 && (n2 = "data-aria-hidden");
  var r2 = Array.from(Array.isArray(e2) ? e2 : [e2]), o2 = t2 || (function(e3) {
    return typeof document > "u" ? null : (Array.isArray(e3) ? e3[0] : e3).ownerDocument.body;
  })(e2);
  return o2 ? (r2.push.apply(r2, Array.from(o2.querySelectorAll("[aria-live], script"))), iR(
    r2,
    o2,
    n2,
    "aria-hidden"
  )) : function() {
    return null;
  };
}, sR = "Dialog", [cR, lR] = OC(sR), [uR, dR] = cR(sR), fR = (e2) => {
  const {
    __scopeDialog: t2,
    children: n2,
    open: r2,
    defaultOpen: o2,
    onOpenChange: i2,
    modal: a2 = !0
  } = e2, s2 = Re.useRef(null), c2 = Re.useRef(null), [l2, u2] = LC({
    prop: r2,
    defaultProp: o2 ?? !1,
    onChange: i2,
    caller: sR
  });
  return (0, Me.jsx)(uR, {
    scope: t2,
    triggerRef: s2,
    contentRef: c2,
    contentId: zC(),
    titleId: zC(),
    descriptionId: zC(),
    open: l2,
    onOpenChange: u2,
    onOpenToggle: Re.useCallback(() => u2((e3) => !e3), [u2]),
    modal: a2,
    children: n2
  });
};
fR.displayName = sR;
var hR = "DialogTrigger";
Re.forwardRef((e2, t2) => {
  const {
    __scopeDialog: n2,
    ...r2
  } = e2, o2 = dR(hR, n2), i2 = _C(t2, o2.triggerRef);
  return (0, Me.jsx)(SC.button, {
    type: "button",
    "aria-haspopup": "dialog",
    "aria-expanded": o2.open,
    "aria-controls": o2.contentId,
    "data-state": jR(o2.open),
    ...r2,
    ref: i2,
    onClick: MC(e2.onClick, o2.onOpenToggle)
  });
}).displayName = hR;
var pR = "DialogPortal", [mR, gR] = cR(pR, {
  forceMount: void 0
}), yR = (e2) => {
  const {
    __scopeDialog: t2,
    forceMount: n2,
    children: r2,
    container: o2
  } = e2, i2 = dR(pR, t2);
  return (0, Me.jsx)(mR, {
    scope: t2,
    forceMount: n2,
    children: Re.Children.map(r2, (e3) => (0, Me.jsx)(IC, {
      present: n2 || i2.open,
      children: (0, Me.jsx)(lS, {
        asChild: !0,
        container: o2,
        children: e3
      })
    }))
  });
};
yR.displayName = pR;
var vR = "DialogOverlay", bR = Re.forwardRef((e2, t2) => {
  const n2 = gR(vR, e2.__scopeDialog), {
    forceMount: r2 = n2.forceMount,
    ...o2
  } = e2, i2 = dR(vR, e2.__scopeDialog);
  return i2.modal ? (0, Me.jsx)(IC, {
    present: r2 || i2.open,
    children: (0, Me.jsx)(wR, {
      ...o2,
      ref: t2
    })
  }) : null;
});
bR.displayName = vR;
var _R = wC("DialogOverlay.RemoveScroll"), wR = Re.forwardRef((e2, t2) => {
  const {
    __scopeDialog: n2,
    ...r2
  } = e2, o2 = dR(vR, n2);
  return (0, Me.jsx)(JS, {
    as: _R,
    allowPinchZoom: !0,
    shards: [o2.contentRef],
    children: (0, Me.jsx)(SC.div, {
      "data-state": jR(o2.open),
      ...r2,
      ref: t2,
      style: {
        pointerEvents: "auto",
        ...r2.style
      }
    })
  });
}), xR = "DialogContent", ER = Re.forwardRef((e2, t2) => {
  const n2 = gR(xR, e2.__scopeDialog), {
    forceMount: r2 = n2.forceMount,
    ...o2
  } = e2, i2 = dR(xR, e2.__scopeDialog);
  return (0, Me.jsx)(IC, {
    present: r2 || i2.open,
    children: i2.modal ? (0, Me.jsx)(CR, {
      ...o2,
      ref: t2
    }) : (0, Me.jsx)(SR, {
      ...o2,
      ref: t2
    })
  });
});
ER.displayName = xR;
var CR = Re.forwardRef((e2, t2) => {
  const n2 = dR(xR, e2.__scopeDialog), r2 = Re.useRef(null), o2 = _C(t2, n2.contentRef, r2);
  return Re.useEffect(() => {
    const e3 = r2.current;
    if (e3) return aR(e3);
  }, []), (0, Me.jsx)(RR, {
    ...e2,
    ref: o2,
    trapFocus: n2.open,
    disableOutsidePointerEvents: !0,
    onCloseAutoFocus: MC(e2.onCloseAutoFocus, (e3) => {
      e3.preventDefault(), n2.triggerRef.current?.focus();
    }),
    onPointerDownOutside: MC(e2.onPointerDownOutside, (e3) => {
      const t3 = e3.detail.originalEvent, n3 = t3.button === 0 && t3.ctrlKey === !0;
      (t3.button === 2 || n3) && e3.preventDefault();
    }),
    onFocusOutside: MC(e2.onFocusOutside, (e3) => e3.preventDefault())
  });
}), SR = Re.forwardRef((e2, t2) => {
  const n2 = dR(xR, e2.__scopeDialog), r2 = Re.useRef(!1), o2 = Re.useRef(!1);
  return (0, Me.jsx)(RR, {
    ...e2,
    ref: t2,
    trapFocus: !1,
    disableOutsidePointerEvents: !1,
    onCloseAutoFocus: (t3) => {
      e2.onCloseAutoFocus?.(t3), t3.defaultPrevented || (r2.current || n2.triggerRef.current?.focus(), t3.preventDefault()), r2.current = !1, o2.current = !1;
    },
    onInteractOutside: (t3) => {
      e2.onInteractOutside?.(t3), t3.defaultPrevented || (r2.current = !0, t3.detail.originalEvent.type === "pointerdown" && (o2.current = !0));
      const i2 = t3.target;
      n2.triggerRef.current?.contains(i2) && t3.preventDefault(), t3.detail.originalEvent.type === "focusin" && o2.current && t3.preventDefault();
    }
  });
}), RR = Re.forwardRef((e2, t2) => {
  const {
    __scopeDialog: n2,
    trapFocus: r2,
    onOpenAutoFocus: o2,
    onCloseAutoFocus: i2,
    ...a2
  } = e2, s2 = dR(xR, n2), c2 = Re.useRef(null), l2 = _C(t2, c2);
  return dS(), (0, Me.jsxs)(Me.Fragment, {
    children: [(0, Me.jsx)(nS, {
      asChild: !0,
      loop: !0,
      trapped: r2,
      onMountAutoFocus: o2,
      onUnmountAutoFocus: i2,
      children: (0, Me.jsx)(ZC, {
        role: "dialog",
        id: s2.contentId,
        "aria-describedby": s2.descriptionId,
        "aria-labelledby": s2.titleId,
        "data-state": jR(s2.open),
        ...a2,
        ref: l2,
        onDismiss: () => s2.onOpenChange(!1)
      })
    }), (0, Me.jsxs)(Me.Fragment, {
      children: [(0, Me.jsx)(LR, {
        titleId: s2.titleId
      }), (0, Me.jsx)(IR, {
        contentRef: c2,
        descriptionId: s2.descriptionId
      })]
    })]
  });
}), kR = "DialogTitle", AR = Re.forwardRef((e2, t2) => {
  const {
    __scopeDialog: n2,
    ...r2
  } = e2, o2 = dR(kR, n2);
  return (0, Me.jsx)(SC.h2, {
    id: o2.titleId,
    ...r2,
    ref: t2
  });
});
AR.displayName = kR;
var PR = "DialogDescription", OR = Re.forwardRef((e2, t2) => {
  const {
    __scopeDialog: n2,
    ...r2
  } = e2, o2 = dR(PR, n2);
  return (0, Me.jsx)(SC.p, {
    id: o2.descriptionId,
    ...r2,
    ref: t2
  });
});
OR.displayName = PR;
var TR = "DialogClose";
function jR(e2) {
  return e2 ? "open" : "closed";
}
Re.forwardRef((e2, t2) => {
  const {
    __scopeDialog: n2,
    ...r2
  } = e2, o2 = dR(TR, n2);
  return (0, Me.jsx)(SC.button, {
    type: "button",
    ...r2,
    ref: t2,
    onClick: MC(e2.onClick, () => o2.onOpenChange(!1))
  });
}).displayName = TR;
var MR = "DialogTitleWarning", [DR, NR] = (function(e2, t2) {
  const n2 = Re.createContext(t2), r2 = (e3) => {
    const {
      children: t3,
      ...r3
    } = e3, o2 = Re.useMemo(() => r3, Object.values(r3));
    return (0, Me.jsx)(n2.Provider, {
      value: o2,
      children: t3
    });
  };
  return r2.displayName = e2 + "Provider", [r2, function(r3) {
    const o2 = Re.useContext(n2);
    if (o2) return o2;
    if (t2 !== void 0) return t2;
    throw new Error(`\`${r3}\` must be used within \`${e2}\``);
  }];
})(MR, {
  contentName: xR,
  titleName: kR,
  docsSlug: "dialog"
}), LR = ({
  titleId: e2
}) => {
  const t2 = NR(MR), n2 = `\`${t2.contentName}\` requires a \`${t2.titleName}\` for the component to be accessible for screen reader users.

If you want to hide the \`${t2.titleName}\`, you can wrap it with our VisuallyHidden component.

For more information, see https://radix-ui.com/primitives/docs/components/${t2.docsSlug}`;
  return Re.useEffect(() => {
    e2 && document.getElementById(e2);
  }, [n2, e2]), null;
}, IR = ({
  contentRef: e2,
  descriptionId: t2
}) => {
  const n2 = `Warning: Missing \`Description\` or \`aria-describedby={undefined}\` for {${NR("DialogDescriptionWarning").contentName}}.`;
  return Re.useEffect(() => {
    const n3 = e2.current?.getAttribute("aria-describedby");
    t2 && n3 && document.getElementById(t2);
  }, [n2, e2, t2]), null;
}, $R = fR, FR = yR, VR = bR, zR = ER, BR = AR, UR = OR, HR = Re.forwardRef((e2, t2) => {
  const {
    children: n2,
    width: r2 = 10,
    height: o2 = 5,
    ...i2
  } = e2;
  return (0, Me.jsx)(SC.svg, {
    ...i2,
    ref: t2,
    width: r2,
    height: o2,
    viewBox: "0 0 30 10",
    preserveAspectRatio: "none",
    children: e2.asChild ? n2 : (0, Me.jsx)("polygon", {
      points: "0,0 30,0 15,10"
    })
  });
});
HR.displayName = "Arrow";
var WR = HR, KR = "Popper", [XR, GR] = OC(KR), [qR, ZR] = XR(KR), YR = (e2) => {
  const {
    __scopePopper: t2,
    children: n2
  } = e2, [r2, o2] = Re.useState(null);
  return (0, Me.jsx)(qR, {
    scope: t2,
    anchor: r2,
    onAnchorChange: o2,
    children: n2
  });
};
YR.displayName = KR;
var QR = "PopperAnchor", JR = Re.forwardRef((e2, t2) => {
  const {
    __scopePopper: n2,
    virtualRef: r2,
    ...o2
  } = e2, i2 = ZR(QR, n2), a2 = Re.useRef(null), s2 = _C(t2, a2), c2 = Re.useRef(null);
  return Re.useEffect(() => {
    const e3 = c2.current;
    c2.current = r2?.current || a2.current, e3 !== c2.current && i2.onAnchorChange(c2.current);
  }), r2 ? null : (0, Me.jsx)(SC.div, {
    ...o2,
    ref: s2
  });
});
JR.displayName = QR;
var ek = "PopperContent", [tk, nk] = XR(ek), rk = Re.forwardRef((e2, t2) => {
  const {
    __scopePopper: n2,
    side: r2 = "bottom",
    sideOffset: o2 = 0,
    align: i2 = "center",
    alignOffset: a2 = 0,
    arrowPadding: s2 = 0,
    avoidCollisions: c2 = !0,
    collisionBoundary: l2 = [],
    collisionPadding: u2 = 0,
    sticky: d2 = "partial",
    hideWhenDetached: f2 = !1,
    updatePositionStrategy: h2 = "optimized",
    onPlaced: p2,
    ...m2
  } = e2, g2 = ZR(ek, n2), [y2, v2] = Re.useState(null), b2 = _C(t2, (e3) => v2(e3)), [_2, w2] = Re.useState(
    null
  ), x2 = (function(e3) {
    const [t3, n3] = Re.useState(void 0);
    return DC(() => {
      if (e3) {
        n3({
          width: e3.offsetWidth,
          height: e3.offsetHeight
        });
        const t4 = new ResizeObserver((t5) => {
          if (!Array.isArray(t5) || !t5.length) return;
          const r3 = t5[0];
          let o3, i3;
          if ("borderBoxSize" in r3) {
            const e4 = r3.borderBoxSize, t6 = Array.isArray(e4) ? e4[0] : e4;
            o3 = t6.inlineSize, i3 = t6.blockSize;
          } else o3 = e3.offsetWidth, i3 = e3.offsetHeight;
          n3({
            width: o3,
            height: i3
          });
        });
        return t4.observe(e3, {
          box: "border-box"
        }), () => t4.unobserve(e3);
      }
      n3(void 0);
    }, [e3]), t3;
  })(_2), E2 = x2?.width ?? 0, C2 = x2?.height ?? 0, S2 = r2 + (i2 !== "center" ? "-" + i2 : ""), R2 = typeof u2 == "number" ? u2 : {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    ...u2
  }, k2 = Array.isArray(l2) ? l2 : [l2], A2 = k2.length > 0, P2 = {
    padding: R2,
    boundary: k2.filter(sk),
    altBoundary: A2
  }, {
    refs: O2,
    floatingStyles: T2,
    placement: j2,
    isPositioned: M2,
    middlewareData: D2
  } = hm({
    strategy: "fixed",
    placement: S2,
    whileElementsMounted: (...e3) => Jp(...e3, {
      animationFrame: h2 === "always"
    }),
    elements: {
      reference: g2.anchor
    },
    middleware: [pm({
      mainAxis: o2 + C2,
      alignmentAxis: a2
    }), c2 && mm({
      mainAxis: !0,
      crossAxis: !1,
      limiter: d2 === "partial" ? gm() : void 0,
      ...P2
    }), c2 && ym({
      ...P2
    }), vm({
      ...P2,
      apply: ({
        elements: e3,
        rects: t3,
        availableWidth: n3,
        availableHeight: r3
      }) => {
        const {
          width: o3,
          height: i3
        } = t3.reference, a3 = e3.floating.style;
        a3.setProperty(
          "--radix-popper-available-width",
          `${n3}px`
        ), a3.setProperty(
          "--radix-popper-available-height",
          `${r3}px`
        ), a3.setProperty(
          "--radix-popper-anchor-width",
          `${o3}px`
        ), a3.setProperty(
          "--radix-popper-anchor-height",
          `${i3}px`
        );
      }
    }), _2 && _m({
      element: _2,
      padding: s2
    }), ck({
      arrowWidth: E2,
      arrowHeight: C2
    }), f2 && bm({
      strategy: "referenceHidden",
      ...P2
    })]
  }), [N2, L2] = lk(j2), I2 = HC(p2);
  DC(() => {
    M2 && I2?.();
  }, [M2, I2]);
  const $2 = D2.arrow?.x, F2 = D2.arrow?.y, V2 = D2.arrow?.centerOffset !== 0, [z2, B2] = Re.useState();
  return DC(() => {
    y2 && B2(window.getComputedStyle(y2).zIndex);
  }, [y2]), (0, Me.jsx)("div", {
    ref: O2.setFloating,
    "data-radix-popper-content-wrapper": "",
    style: {
      ...T2,
      transform: M2 ? T2.transform : "translate(0, -200%)",
      minWidth: "max-content",
      zIndex: z2,
      "--radix-popper-transform-origin": [D2.transformOrigin?.x, D2.transformOrigin?.y].join(
        " "
      ),
      ...D2.hide?.referenceHidden && {
        visibility: "hidden",
        pointerEvents: "none"
      }
    },
    dir: e2.dir,
    children: (0, Me.jsx)(tk, {
      scope: n2,
      placedSide: N2,
      onArrowChange: w2,
      arrowX: $2,
      arrowY: F2,
      shouldHideArrow: V2,
      children: (0, Me.jsx)(SC.div, {
        "data-side": N2,
        "data-align": L2,
        ...m2,
        ref: b2,
        style: {
          ...m2.style,
          animation: M2 ? void 0 : "none"
        }
      })
    })
  });
});
rk.displayName = ek;
var ok = "PopperArrow", ik = {
  top: "bottom",
  right: "left",
  bottom: "top",
  left: "right"
}, ak = Re.forwardRef(function(e2, t2) {
  const {
    __scopePopper: n2,
    ...r2
  } = e2, o2 = nk(ok, n2), i2 = ik[o2.placedSide];
  return (0, Me.jsx)("span", {
    ref: o2.onArrowChange,
    style: {
      position: "absolute",
      left: o2.arrowX,
      top: o2.arrowY,
      [i2]: 0,
      transformOrigin: {
        top: "",
        right: "0 0",
        bottom: "center 0",
        left: "100% 0"
      }[o2.placedSide],
      transform: {
        top: "translateY(100%)",
        right: "translateY(50%) rotate(90deg) translateX(-50%)",
        bottom: "rotate(180deg)",
        left: "translateY(50%) rotate(-90deg) translateX(50%)"
      }[o2.placedSide],
      visibility: o2.shouldHideArrow ? "hidden" : void 0
    },
    children: (0, Me.jsx)(WR, {
      ...r2,
      ref: t2,
      style: {
        ...r2.style,
        display: "block"
      }
    })
  });
});
function sk(e2) {
  return e2 !== null;
}
ak.displayName = ok;
var ck = (e2) => ({
  name: "transformOrigin",
  options: e2,
  fn(t2) {
    const {
      placement: n2,
      rects: r2,
      middlewareData: o2
    } = t2, i2 = o2.arrow?.centerOffset !== 0, a2 = i2 ? 0 : e2.arrowWidth, s2 = i2 ? 0 : e2.arrowHeight, [c2, l2] = lk(n2), u2 = {
      start: "0%",
      center: "50%",
      end: "100%"
    }[l2], d2 = (o2.arrow?.x ?? 0) + a2 / 2, f2 = (o2.arrow?.y ?? 0) + s2 / 2;
    let h2 = "", p2 = "";
    return c2 === "bottom" ? (h2 = i2 ? u2 : `${d2}px`, p2 = -s2 + "px") : c2 === "top" ? (h2 = i2 ? u2 : `${d2}px`, p2 = `${r2.floating.height + s2}px`) : c2 === "right" ? (h2 = -s2 + "px", p2 = i2 ? u2 : `${f2}px`) : c2 === "left" && (h2 = `${r2.floating.width + s2}px`, p2 = i2 ? u2 : `${f2}px`), {
      data: {
        x: h2,
        y: p2
      }
    };
  }
});
function lk(e2) {
  const [t2, n2 = "center"] = e2.split("-");
  return [t2, n2];
}
var uk = YR, dk = JR, fk = rk, hk = ak, pk = "rovingFocusGroup.onEntryFocus", mk = {
  bubbles: !1,
  cancelable: !0
}, gk = "RovingFocusGroup", [yk, vk, bk] = jC(gk), [_k, wk] = OC(gk, [bk]), [xk, Ek] = _k(gk), Ck = Re.forwardRef((e2, t2) => (0, Me.jsx)(yk.Provider, {
  scope: e2.__scopeRovingFocusGroup,
  children: (0, Me.jsx)(yk.Slot, {
    scope: e2.__scopeRovingFocusGroup,
    children: (0, Me.jsx)(Sk, {
      ...e2,
      ref: t2
    })
  })
}));
Ck.displayName = gk;
var Sk = Re.forwardRef((e2, t2) => {
  const {
    __scopeRovingFocusGroup: n2,
    orientation: r2,
    loop: o2 = !1,
    dir: i2,
    currentTabStopId: a2,
    defaultCurrentTabStopId: s2,
    onCurrentTabStopIdChange: c2,
    onEntryFocus: l2,
    preventScrollOnEntryFocus: u2 = !1,
    ...d2
  } = e2, f2 = Re.useRef(null), h2 = _C(t2, f2), p2 = UC(i2), [m2, g2] = LC({
    prop: a2,
    defaultProp: s2 ?? null,
    onChange: c2,
    caller: gk
  }), [y2, v2] = Re.useState(!1), b2 = HC(l2), _2 = vk(n2), w2 = Re.useRef(!1), [x2, E2] = Re.useState(
    0
  );
  return Re.useEffect(() => {
    const e3 = f2.current;
    if (e3) return e3.addEventListener(pk, b2), () => e3.removeEventListener(pk, b2);
  }, [b2]), (0, Me.jsx)(xk, {
    scope: n2,
    orientation: r2,
    dir: p2,
    loop: o2,
    currentTabStopId: m2,
    onItemFocus: Re.useCallback((e3) => g2(e3), [g2]),
    onItemShiftTab: Re.useCallback(() => v2(!0), []),
    onFocusableItemAdd: Re.useCallback(() => E2((e3) => e3 + 1), []),
    onFocusableItemRemove: Re.useCallback(() => E2((e3) => e3 - 1), []),
    children: (0, Me.jsx)(SC.div, {
      tabIndex: y2 || x2 === 0 ? -1 : 0,
      "data-orientation": r2,
      ...d2,
      ref: h2,
      style: {
        outline: "none",
        ...e2.style
      },
      onMouseDown: MC(e2.onMouseDown, () => {
        w2.current = !0;
      }),
      onFocus: MC(e2.onFocus, (e3) => {
        const t3 = !w2.current;
        if (e3.target === e3.currentTarget && t3 && !y2) {
          const t4 = new CustomEvent(pk, mk);
          if (e3.currentTarget.dispatchEvent(t4), !t4.defaultPrevented) {
            const e4 = _2().filter((e5) => e5.focusable);
            Pk([e4.find((e5) => e5.active), e4.find((e5) => e5.id === m2), ...e4].filter(
              Boolean
            ).map((e5) => e5.ref.current), u2);
          }
        }
        w2.current = !1;
      }),
      onBlur: MC(e2.onBlur, () => v2(!1))
    })
  });
}), Rk = "RovingFocusGroupItem", kk = Re.forwardRef((e2, t2) => {
  const {
    __scopeRovingFocusGroup: n2,
    focusable: r2 = !0,
    active: o2 = !1,
    tabStopId: i2,
    children: a2,
    ...s2
  } = e2, c2 = zC(), l2 = i2 || c2, u2 = Ek(Rk, n2), d2 = u2.currentTabStopId === l2, f2 = vk(n2), {
    onFocusableItemAdd: h2,
    onFocusableItemRemove: p2,
    currentTabStopId: m2
  } = u2;
  return Re.useEffect(() => {
    if (r2) return h2(), () => p2();
  }, [r2, h2, p2]), (0, Me.jsx)(yk.ItemSlot, {
    scope: n2,
    id: l2,
    focusable: r2,
    active: o2,
    children: (0, Me.jsx)(SC.span, {
      tabIndex: d2 ? 0 : -1,
      "data-orientation": u2.orientation,
      ...s2,
      ref: t2,
      onMouseDown: MC(e2.onMouseDown, (e3) => {
        r2 ? u2.onItemFocus(l2) : e3.preventDefault();
      }),
      onFocus: MC(e2.onFocus, () => u2.onItemFocus(l2)),
      onKeyDown: MC(e2.onKeyDown, (e3) => {
        if (e3.key === "Tab" && e3.shiftKey) return void u2.onItemShiftTab();
        if (e3.target !== e3.currentTarget) return;
        const t3 = (function(e4, t4, n4) {
          const r4 = /* @__PURE__ */ (function(e5, t5) {
            return t5 !== "rtl" ? e5 : e5 === "ArrowLeft" ? "ArrowRight" : e5 === "ArrowRight" ? "ArrowLeft" : e5;
          })(e4.key, n4);
          return t4 === "vertical" && ["ArrowLeft", "ArrowRight"].includes(r4) || t4 === "horizontal" && ["ArrowUp", "ArrowDown"].includes(r4) ? void 0 : Ak[r4];
        })(e3, u2.orientation, u2.dir);
        if (t3 !== void 0) {
          if (e3.metaKey || e3.ctrlKey || e3.altKey || e3.shiftKey) return;
          e3.preventDefault();
          let o3 = f2().filter((e4) => e4.focusable).map((e4) => e4.ref.current);
          if (t3 === "last") o3.reverse();
          else if (t3 === "prev" || t3 === "next") {
            t3 === "prev" && o3.reverse();
            const i3 = o3.indexOf(e3.currentTarget);
            o3 = u2.loop ? (r3 = i3 + 1, (n3 = o3).map((e4, t4) => n3[(r3 + t4) % n3.length])) : o3.slice(i3 + 1);
          }
          setTimeout(() => Pk(o3));
        }
        var n3, r3;
      }),
      children: typeof a2 == "function" ? a2({
        isCurrentTabStop: d2,
        hasTabStop: m2 != null
      }) : a2
    })
  });
});
kk.displayName = Rk;
var Ak = {
  ArrowLeft: "prev",
  ArrowUp: "prev",
  ArrowRight: "next",
  ArrowDown: "next",
  PageUp: "first",
  Home: "first",
  PageDown: "last",
  End: "last"
};
function Pk(e2, t2 = !1) {
  const n2 = document.activeElement;
  for (const r2 of e2)
    if (r2 === n2 || (r2.focus({
      preventScroll: t2
    }), document.activeElement !== n2)) return;
}
var Ok = Ck, Tk = kk, jk = ["Enter", " "], Mk = ["ArrowUp", "PageDown", "End"], Dk = ["ArrowDown", "PageUp", "Home", ...Mk], Nk = {
  ltr: [...jk, "ArrowRight"],
  rtl: [...jk, "ArrowLeft"]
}, Lk = {
  ltr: ["ArrowLeft"],
  rtl: ["ArrowRight"]
}, Ik = "Menu", [$k, Fk, Vk] = jC(Ik), [zk, Bk] = OC(Ik, [Vk, GR, wk]), Uk = GR(), Hk = wk(), [Wk, Kk] = zk(Ik), [Xk, Gk] = zk(Ik), qk = (e2) => {
  const {
    __scopeMenu: t2,
    open: n2 = !1,
    children: r2,
    dir: o2,
    onOpenChange: i2,
    modal: a2 = !0
  } = e2, s2 = Uk(t2), [c2, l2] = Re.useState(null), u2 = Re.useRef(!1), d2 = HC(i2), f2 = UC(o2);
  return Re.useEffect(() => {
    const e3 = () => {
      u2.current = !0, document.addEventListener("pointerdown", t3, {
        capture: !0,
        once: !0
      }), document.addEventListener("pointermove", t3, {
        capture: !0,
        once: !0
      });
    }, t3 = () => u2.current = !1;
    return document.addEventListener("keydown", e3, {
      capture: !0
    }), () => {
      document.removeEventListener("keydown", e3, {
        capture: !0
      }), document.removeEventListener("pointerdown", t3, {
        capture: !0
      }), document.removeEventListener("pointermove", t3, {
        capture: !0
      });
    };
  }, []), (0, Me.jsx)(uk, {
    ...s2,
    children: (0, Me.jsx)(Wk, {
      scope: t2,
      open: n2,
      onOpenChange: d2,
      content: c2,
      onContentChange: l2,
      children: (0, Me.jsx)(Xk, {
        scope: t2,
        onClose: Re.useCallback(() => d2(!1), [d2]),
        isUsingKeyboardRef: u2,
        dir: f2,
        modal: a2,
        children: r2
      })
    })
  });
};
qk.displayName = Ik;
var Zk = Re.forwardRef((e2, t2) => {
  const {
    __scopeMenu: n2,
    ...r2
  } = e2, o2 = Uk(n2);
  return (0, Me.jsx)(dk, {
    ...o2,
    ...r2,
    ref: t2
  });
});
Zk.displayName = "MenuAnchor";
var Yk = "MenuPortal", [Qk, Jk] = zk(Yk, {
  forceMount: void 0
}), eA = (e2) => {
  const {
    __scopeMenu: t2,
    forceMount: n2,
    children: r2,
    container: o2
  } = e2, i2 = Kk(Yk, t2);
  return (0, Me.jsx)(Qk, {
    scope: t2,
    forceMount: n2,
    children: (0, Me.jsx)(IC, {
      present: n2 || i2.open,
      children: (0, Me.jsx)(lS, {
        asChild: !0,
        container: o2,
        children: r2
      })
    })
  });
};
eA.displayName = Yk;
var tA = "MenuContent", [nA, rA] = zk(tA), oA = Re.forwardRef((e2, t2) => {
  const n2 = Jk(tA, e2.__scopeMenu), {
    forceMount: r2 = n2.forceMount,
    ...o2
  } = e2, i2 = Kk(tA, e2.__scopeMenu), a2 = Gk(tA, e2.__scopeMenu);
  return (0, Me.jsx)($k.Provider, {
    scope: e2.__scopeMenu,
    children: (0, Me.jsx)(IC, {
      present: r2 || i2.open,
      children: (0, Me.jsx)($k.Slot, {
        scope: e2.__scopeMenu,
        children: a2.modal ? (0, Me.jsx)(iA, {
          ...o2,
          ref: t2
        }) : (0, Me.jsx)(aA, {
          ...o2,
          ref: t2
        })
      })
    })
  });
}), iA = Re.forwardRef((e2, t2) => {
  const n2 = Kk(tA, e2.__scopeMenu), r2 = Re.useRef(null), o2 = _C(t2, r2);
  return Re.useEffect(() => {
    const e3 = r2.current;
    if (e3) return aR(e3);
  }, []), (0, Me.jsx)(cA, {
    ...e2,
    ref: o2,
    trapFocus: n2.open,
    disableOutsidePointerEvents: n2.open,
    disableOutsideScroll: !0,
    onFocusOutside: MC(e2.onFocusOutside, (e3) => e3.preventDefault(), {
      checkForDefaultPrevented: !1
    }),
    onDismiss: () => n2.onOpenChange(!1)
  });
}), aA = Re.forwardRef((e2, t2) => {
  const n2 = Kk(tA, e2.__scopeMenu);
  return (0, Me.jsx)(cA, {
    ...e2,
    ref: t2,
    trapFocus: !1,
    disableOutsidePointerEvents: !1,
    disableOutsideScroll: !1,
    onDismiss: () => n2.onOpenChange(!1)
  });
}), sA = wC("MenuContent.ScrollLock"), cA = Re.forwardRef((e2, t2) => {
  const {
    __scopeMenu: n2,
    loop: r2 = !1,
    trapFocus: o2,
    onOpenAutoFocus: i2,
    onCloseAutoFocus: a2,
    disableOutsidePointerEvents: s2,
    onEntryFocus: c2,
    onEscapeKeyDown: l2,
    onPointerDownOutside: u2,
    onFocusOutside: d2,
    onInteractOutside: f2,
    onDismiss: h2,
    disableOutsideScroll: p2,
    ...m2
  } = e2, g2 = Kk(tA, n2), y2 = Gk(tA, n2), v2 = Uk(n2), b2 = Hk(n2), _2 = Fk(n2), [w2, x2] = Re.useState(
    null
  ), E2 = Re.useRef(null), C2 = _C(t2, E2, g2.onContentChange), S2 = Re.useRef(0), R2 = Re.useRef(""), k2 = Re.useRef(0), A2 = Re.useRef(null), P2 = Re.useRef("right"), O2 = Re.useRef(
    0
  ), T2 = p2 ? JS : Re.Fragment, j2 = p2 ? {
    as: sA,
    allowPinchZoom: !0
  } : void 0, M2 = (e3) => {
    const t3 = R2.current + e3, n3 = _2().filter((e4) => !e4.disabled), r3 = document.activeElement, o3 = n3.find((e4) => e4.ref.current === r3)?.textValue, i3 = (function(e4, t4, n4) {
      const r4 = t4.length > 1 && Array.from(t4).every((e5) => e5 === t4[0]) ? t4[0] : t4, o4 = n4 ? e4.indexOf(n4) : -1;
      let i4 = (a4 = e4, s3 = Math.max(o4, 0), a4.map((e5, t5) => a4[(s3 + t5) % a4.length]));
      var a4, s3;
      r4.length === 1 && (i4 = i4.filter((e5) => e5 !== n4));
      const c3 = i4.find((e5) => e5.toLowerCase().startsWith(r4.toLowerCase()));
      return c3 !== n4 ? c3 : void 0;
    })(n3.map((e4) => e4.textValue), t3, o3), a3 = n3.find((e4) => e4.textValue === i3)?.ref.current;
    (function e4(t4) {
      R2.current = t4, window.clearTimeout(S2.current), t4 !== "" && (S2.current = window.setTimeout(() => e4(""), 1e3));
    })(t3), a3 && setTimeout(() => a3.focus());
  };
  Re.useEffect(() => () => window.clearTimeout(S2.current), []), dS();
  const D2 = Re.useCallback((e3) => P2.current === A2.current?.side && (function(e4, t3) {
    return !!t3 && (function(e5, t4) {
      const {
        x: n3,
        y: r3
      } = e5;
      let o3 = !1;
      for (let i3 = 0, a3 = t4.length - 1; i3 < t4.length; a3 = i3++) {
        const e6 = t4[i3], s3 = t4[a3], c3 = e6.x, l3 = e6.y, u3 = s3.x, d3 = s3.y;
        l3 > r3 != d3 > r3 && n3 < (u3 - c3) * (r3 - l3) / (d3 - l3) + c3 && (o3 = !o3);
      }
      return o3;
    })({
      x: e4.clientX,
      y: e4.clientY
    }, t3);
  })(e3, A2.current?.area), []);
  return (0, Me.jsx)(nA, {
    scope: n2,
    searchRef: R2,
    onItemEnter: Re.useCallback((e3) => {
      D2(e3) && e3.preventDefault();
    }, [D2]),
    onItemLeave: Re.useCallback((e3) => {
      D2(e3) || (E2.current?.focus(), x2(null));
    }, [D2]),
    onTriggerLeave: Re.useCallback((e3) => {
      D2(e3) && e3.preventDefault();
    }, [D2]),
    pointerGraceTimerRef: k2,
    onPointerGraceIntentChange: Re.useCallback((e3) => {
      A2.current = e3;
    }, []),
    children: (0, Me.jsx)(T2, {
      ...j2,
      children: (0, Me.jsx)(nS, {
        asChild: !0,
        trapped: o2,
        onMountAutoFocus: MC(i2, (e3) => {
          e3.preventDefault(), E2.current?.focus({
            preventScroll: !0
          });
        }),
        onUnmountAutoFocus: a2,
        children: (0, Me.jsx)(ZC, {
          asChild: !0,
          disableOutsidePointerEvents: s2,
          onEscapeKeyDown: l2,
          onPointerDownOutside: u2,
          onFocusOutside: d2,
          onInteractOutside: f2,
          onDismiss: h2,
          children: (0, Me.jsx)(Ok, {
            asChild: !0,
            ...b2,
            dir: y2.dir,
            orientation: "vertical",
            loop: r2,
            currentTabStopId: w2,
            onCurrentTabStopIdChange: x2,
            onEntryFocus: MC(c2, (e3) => {
              y2.isUsingKeyboardRef.current || e3.preventDefault();
            }),
            preventScrollOnEntryFocus: !0,
            children: (0, Me.jsx)(fk, {
              role: "menu",
              "aria-orientation": "vertical",
              "data-state": LA(g2.open),
              "data-radix-menu-content": "",
              dir: y2.dir,
              ...v2,
              ...m2,
              ref: C2,
              style: {
                outline: "none",
                ...m2.style
              },
              onKeyDown: MC(m2.onKeyDown, (e3) => {
                const t3 = e3.target.closest(
                  "[data-radix-menu-content]"
                ) === e3.currentTarget, n3 = e3.ctrlKey || e3.altKey || e3.metaKey, r3 = e3.key.length === 1;
                t3 && (e3.key === "Tab" && e3.preventDefault(), !n3 && r3 && M2(e3.key));
                const o3 = E2.current;
                if (e3.target !== o3 || !Dk.includes(e3.key)) return;
                e3.preventDefault();
                const i3 = _2().filter((e4) => !e4.disabled).map((e4) => e4.ref.current);
                Mk.includes(e3.key) && i3.reverse(), (function(e4) {
                  const t4 = document.activeElement;
                  for (const n4 of e4)
                    if (n4 === t4 || (n4.focus(), document.activeElement !== t4))
                      return;
                })(i3);
              }),
              onBlur: MC(e2.onBlur, (e3) => {
                e3.currentTarget.contains(e3.target) || (window.clearTimeout(S2.current), R2.current = "");
              }),
              onPointerMove: MC(e2.onPointerMove, FA((e3) => {
                const t3 = e3.target, n3 = O2.current !== e3.clientX;
                if (e3.currentTarget.contains(t3) && n3) {
                  const t4 = e3.clientX > O2.current ? "right" : "left";
                  P2.current = t4, O2.current = e3.clientX;
                }
              }))
            })
          })
        })
      })
    })
  });
});
oA.displayName = tA;
var lA = Re.forwardRef((e2, t2) => {
  const {
    __scopeMenu: n2,
    ...r2
  } = e2;
  return (0, Me.jsx)(SC.div, {
    role: "group",
    ...r2,
    ref: t2
  });
});
lA.displayName = "MenuGroup";
var uA = Re.forwardRef((e2, t2) => {
  const {
    __scopeMenu: n2,
    ...r2
  } = e2;
  return (0, Me.jsx)(SC.div, {
    ...r2,
    ref: t2
  });
});
uA.displayName = "MenuLabel";
var dA = "MenuItem", fA = "menu.itemSelect", hA = Re.forwardRef((e2, t2) => {
  const {
    disabled: n2 = !1,
    onSelect: r2,
    ...o2
  } = e2, i2 = Re.useRef(null), a2 = Gk(dA, e2.__scopeMenu), s2 = rA(dA, e2.__scopeMenu), c2 = _C(
    t2,
    i2
  ), l2 = Re.useRef(!1);
  return (0, Me.jsx)(pA, {
    ...o2,
    ref: c2,
    disabled: n2,
    onClick: MC(e2.onClick, () => {
      const e3 = i2.current;
      if (!n2 && e3) {
        const t3 = new CustomEvent(fA, {
          bubbles: !0,
          cancelable: !0
        });
        e3.addEventListener(fA, (e4) => r2?.(e4), {
          once: !0
        }), RC(e3, t3), t3.defaultPrevented ? l2.current = !1 : a2.onClose();
      }
    }),
    onPointerDown: (t3) => {
      e2.onPointerDown?.(t3), l2.current = !0;
    },
    onPointerUp: MC(e2.onPointerUp, (e3) => {
      l2.current || e3.currentTarget?.click();
    }),
    onKeyDown: MC(e2.onKeyDown, (e3) => {
      const t3 = s2.searchRef.current !== "";
      n2 || t3 && e3.key === " " || jk.includes(e3.key) && (e3.currentTarget.click(), e3.preventDefault());
    })
  });
});
hA.displayName = dA;
var pA = Re.forwardRef((e2, t2) => {
  const {
    __scopeMenu: n2,
    disabled: r2 = !1,
    textValue: o2,
    ...i2
  } = e2, a2 = rA(dA, n2), s2 = Hk(n2), c2 = Re.useRef(null), l2 = _C(t2, c2), [u2, d2] = Re.useState(!1), [f2, h2] = Re.useState("");
  return Re.useEffect(() => {
    const e3 = c2.current;
    e3 && h2((e3.textContent ?? "").trim());
  }, [i2.children]), (0, Me.jsx)($k.ItemSlot, {
    scope: n2,
    disabled: r2,
    textValue: o2 ?? f2,
    children: (0, Me.jsx)(Tk, {
      asChild: !0,
      ...s2,
      focusable: !r2,
      children: (0, Me.jsx)(SC.div, {
        role: "menuitem",
        "data-highlighted": u2 ? "" : void 0,
        "aria-disabled": r2 || void 0,
        "data-disabled": r2 ? "" : void 0,
        ...i2,
        ref: l2,
        onPointerMove: MC(e2.onPointerMove, FA((e3) => {
          r2 ? a2.onItemLeave(e3) : (a2.onItemEnter(e3), e3.defaultPrevented || e3.currentTarget.focus({
            preventScroll: !0
          }));
        })),
        onPointerLeave: MC(e2.onPointerLeave, FA((e3) => a2.onItemLeave(e3))),
        onFocus: MC(e2.onFocus, () => d2(!0)),
        onBlur: MC(e2.onBlur, () => d2(!1))
      })
    })
  });
}), mA = Re.forwardRef((e2, t2) => {
  const {
    checked: n2 = !1,
    onCheckedChange: r2,
    ...o2
  } = e2;
  return (0, Me.jsx)(EA, {
    scope: e2.__scopeMenu,
    checked: n2,
    children: (0, Me.jsx)(hA, {
      role: "menuitemcheckbox",
      "aria-checked": IA(n2) ? "mixed" : n2,
      ...o2,
      ref: t2,
      "data-state": $A(n2),
      onSelect: MC(o2.onSelect, () => r2?.(!!IA(n2) || !n2), {
        checkForDefaultPrevented: !1
      })
    })
  });
});
mA.displayName = "MenuCheckboxItem";
var gA = "MenuRadioGroup", [yA, vA] = zk(gA, {
  value: void 0,
  onValueChange: () => {
  }
}), bA = Re.forwardRef((e2, t2) => {
  const {
    value: n2,
    onValueChange: r2,
    ...o2
  } = e2, i2 = HC(r2);
  return (0, Me.jsx)(yA, {
    scope: e2.__scopeMenu,
    value: n2,
    onValueChange: i2,
    children: (0, Me.jsx)(lA, {
      ...o2,
      ref: t2
    })
  });
});
bA.displayName = gA;
var _A = "MenuRadioItem", wA = Re.forwardRef((e2, t2) => {
  const {
    value: n2,
    ...r2
  } = e2, o2 = vA(_A, e2.__scopeMenu), i2 = n2 === o2.value;
  return (0, Me.jsx)(EA, {
    scope: e2.__scopeMenu,
    checked: i2,
    children: (0, Me.jsx)(hA, {
      role: "menuitemradio",
      "aria-checked": i2,
      ...r2,
      ref: t2,
      "data-state": $A(i2),
      onSelect: MC(r2.onSelect, () => o2.onValueChange?.(n2), {
        checkForDefaultPrevented: !1
      })
    })
  });
});
wA.displayName = _A;
var xA = "MenuItemIndicator", [EA, CA] = zk(xA, {
  checked: !1
}), SA = Re.forwardRef((e2, t2) => {
  const {
    __scopeMenu: n2,
    forceMount: r2,
    ...o2
  } = e2, i2 = CA(xA, n2);
  return (0, Me.jsx)(IC, {
    present: r2 || IA(i2.checked) || i2.checked === !0,
    children: (0, Me.jsx)(SC.span, {
      ...o2,
      ref: t2,
      "data-state": $A(i2.checked)
    })
  });
});
SA.displayName = xA;
var RA = Re.forwardRef((e2, t2) => {
  const {
    __scopeMenu: n2,
    ...r2
  } = e2;
  return (0, Me.jsx)(SC.div, {
    role: "separator",
    "aria-orientation": "horizontal",
    ...r2,
    ref: t2
  });
});
RA.displayName = "MenuSeparator";
var kA = Re.forwardRef((e2, t2) => {
  const {
    __scopeMenu: n2,
    ...r2
  } = e2, o2 = Uk(n2);
  return (0, Me.jsx)(hk, {
    ...o2,
    ...r2,
    ref: t2
  });
});
kA.displayName = "MenuArrow";
var AA = "MenuSub", [PA, OA] = zk(AA), TA = (e2) => {
  const {
    __scopeMenu: t2,
    children: n2,
    open: r2 = !1,
    onOpenChange: o2
  } = e2, i2 = Kk(AA, t2), a2 = Uk(t2), [s2, c2] = Re.useState(null), [l2, u2] = Re.useState(null), d2 = HC(
    o2
  );
  return Re.useEffect(() => (i2.open === !1 && d2(!1), () => d2(!1)), [i2.open, d2]), (0, Me.jsx)(uk, {
    ...a2,
    children: (0, Me.jsx)(Wk, {
      scope: t2,
      open: r2,
      onOpenChange: d2,
      content: l2,
      onContentChange: u2,
      children: (0, Me.jsx)(PA, {
        scope: t2,
        contentId: zC(),
        triggerId: zC(),
        trigger: s2,
        onTriggerChange: c2,
        children: n2
      })
    })
  });
};
TA.displayName = AA;
var jA = "MenuSubTrigger", MA = Re.forwardRef((e2, t2) => {
  const n2 = Kk(jA, e2.__scopeMenu), r2 = Gk(jA, e2.__scopeMenu), o2 = OA(jA, e2.__scopeMenu), i2 = rA(jA, e2.__scopeMenu), a2 = Re.useRef(null), {
    pointerGraceTimerRef: s2,
    onPointerGraceIntentChange: c2
  } = i2, l2 = {
    __scopeMenu: e2.__scopeMenu
  }, u2 = Re.useCallback(() => {
    a2.current && window.clearTimeout(a2.current), a2.current = null;
  }, []);
  return Re.useEffect(() => u2, [u2]), Re.useEffect(() => {
    const e3 = s2.current;
    return () => {
      window.clearTimeout(e3), c2(null);
    };
  }, [s2, c2]), (0, Me.jsx)(Zk, {
    asChild: !0,
    ...l2,
    children: (0, Me.jsx)(pA, {
      id: o2.triggerId,
      "aria-haspopup": "menu",
      "aria-expanded": n2.open,
      "aria-controls": o2.contentId,
      "data-state": LA(n2.open),
      ...e2,
      ref: bC(t2, o2.onTriggerChange),
      onClick: (t3) => {
        e2.onClick?.(t3), e2.disabled || t3.defaultPrevented || (t3.currentTarget.focus(), n2.open || n2.onOpenChange(!0));
      },
      onPointerMove: MC(e2.onPointerMove, FA((t3) => {
        i2.onItemEnter(t3), t3.defaultPrevented || e2.disabled || n2.open || a2.current || (i2.onPointerGraceIntentChange(null), a2.current = window.setTimeout(() => {
          n2.onOpenChange(!0), u2();
        }, 100));
      })),
      onPointerLeave: MC(e2.onPointerLeave, FA((e3) => {
        u2();
        const t3 = n2.content?.getBoundingClientRect();
        if (t3) {
          const r3 = n2.content?.dataset.side, o3 = r3 === "right", a3 = o3 ? -5 : 5, c3 = t3[o3 ? "left" : "right"], l3 = t3[o3 ? "right" : "left"];
          i2.onPointerGraceIntentChange({
            area: [{
              x: e3.clientX + a3,
              y: e3.clientY
            }, {
              x: c3,
              y: t3.top
            }, {
              x: l3,
              y: t3.top
            }, {
              x: l3,
              y: t3.bottom
            }, {
              x: c3,
              y: t3.bottom
            }],
            side: r3
          }), window.clearTimeout(s2.current), s2.current = window.setTimeout(
            () => i2.onPointerGraceIntentChange(null),
            300
          );
        } else {
          if (i2.onTriggerLeave(e3), e3.defaultPrevented) return;
          i2.onPointerGraceIntentChange(null);
        }
      })),
      onKeyDown: MC(e2.onKeyDown, (t3) => {
        const o3 = i2.searchRef.current !== "";
        e2.disabled || o3 && t3.key === " " || Nk[r2.dir].includes(t3.key) && (n2.onOpenChange(!0), n2.content?.focus(), t3.preventDefault());
      })
    })
  });
});
MA.displayName = jA;
var DA = "MenuSubContent", NA = Re.forwardRef((e2, t2) => {
  const n2 = Jk(tA, e2.__scopeMenu), {
    forceMount: r2 = n2.forceMount,
    ...o2
  } = e2, i2 = Kk(tA, e2.__scopeMenu), a2 = Gk(tA, e2.__scopeMenu), s2 = OA(DA, e2.__scopeMenu), c2 = Re.useRef(null), l2 = _C(t2, c2);
  return (0, Me.jsx)($k.Provider, {
    scope: e2.__scopeMenu,
    children: (0, Me.jsx)(IC, {
      present: r2 || i2.open,
      children: (0, Me.jsx)($k.Slot, {
        scope: e2.__scopeMenu,
        children: (0, Me.jsx)(cA, {
          id: s2.contentId,
          "aria-labelledby": s2.triggerId,
          ...o2,
          ref: l2,
          align: "start",
          side: a2.dir === "rtl" ? "left" : "right",
          disableOutsidePointerEvents: !1,
          disableOutsideScroll: !1,
          trapFocus: !1,
          onOpenAutoFocus: (e3) => {
            a2.isUsingKeyboardRef.current && c2.current?.focus(), e3.preventDefault();
          },
          onCloseAutoFocus: (e3) => e3.preventDefault(),
          onFocusOutside: MC(e2.onFocusOutside, (e3) => {
            e3.target !== s2.trigger && i2.onOpenChange(!1);
          }),
          onEscapeKeyDown: MC(e2.onEscapeKeyDown, (e3) => {
            a2.onClose(), e3.preventDefault();
          }),
          onKeyDown: MC(e2.onKeyDown, (e3) => {
            const t3 = e3.currentTarget.contains(e3.target), n3 = Lk[a2.dir].includes(e3.key);
            t3 && n3 && (i2.onOpenChange(!1), s2.trigger?.focus(), e3.preventDefault());
          })
        })
      })
    })
  });
});
function LA(e2) {
  return e2 ? "open" : "closed";
}
function IA(e2) {
  return e2 === "indeterminate";
}
function $A(e2) {
  return IA(e2) ? "indeterminate" : e2 ? "checked" : "unchecked";
}
function FA(e2) {
  return (t2) => t2.pointerType === "mouse" ? e2(t2) : void 0;
}
NA.displayName = DA;
var VA = qk, zA = Zk, BA = eA, UA = oA, HA = lA, WA = uA, KA = hA, XA = mA, GA = bA, qA = wA, ZA = SA, YA = RA, QA = kA, JA = TA, eP = MA, tP = NA, nP = "DropdownMenu", [rP, oP] = OC(nP, [Bk]), iP = Bk(), [aP, sP] = rP(nP), cP = (e2) => {
  const {
    __scopeDropdownMenu: t2,
    children: n2,
    dir: r2,
    open: o2,
    defaultOpen: i2,
    onOpenChange: a2,
    modal: s2 = !0
  } = e2, c2 = iP(t2), l2 = Re.useRef(null), [u2, d2] = LC({
    prop: o2,
    defaultProp: i2 ?? !1,
    onChange: a2,
    caller: nP
  });
  return (0, Me.jsx)(aP, {
    scope: t2,
    triggerId: zC(),
    triggerRef: l2,
    contentId: zC(),
    open: u2,
    onOpenChange: d2,
    onOpenToggle: Re.useCallback(() => d2((e3) => !e3), [d2]),
    modal: s2,
    children: (0, Me.jsx)(VA, {
      ...c2,
      open: u2,
      onOpenChange: d2,
      dir: r2,
      modal: s2,
      children: n2
    })
  });
};
cP.displayName = nP;
var lP = "DropdownMenuTrigger", uP = Re.forwardRef((e2, t2) => {
  const {
    __scopeDropdownMenu: n2,
    disabled: r2 = !1,
    ...o2
  } = e2, i2 = sP(lP, n2), a2 = iP(n2);
  return (0, Me.jsx)(zA, {
    asChild: !0,
    ...a2,
    children: (0, Me.jsx)(SC.button, {
      type: "button",
      id: i2.triggerId,
      "aria-haspopup": "menu",
      "aria-expanded": i2.open,
      "aria-controls": i2.open ? i2.contentId : void 0,
      "data-state": i2.open ? "open" : "closed",
      "data-disabled": r2 ? "" : void 0,
      disabled: r2,
      ...o2,
      ref: bC(t2, i2.triggerRef),
      onPointerDown: MC(e2.onPointerDown, (e3) => {
        r2 || e3.button !== 0 || e3.ctrlKey !== !1 || (i2.onOpenToggle(), i2.open || e3.preventDefault());
      }),
      onKeyDown: MC(e2.onKeyDown, (e3) => {
        r2 || (["Enter", " "].includes(e3.key) && i2.onOpenToggle(), e3.key === "ArrowDown" && i2.onOpenChange(!0), ["Enter", " ", "ArrowDown"].includes(e3.key) && e3.preventDefault());
      })
    })
  });
});
uP.displayName = lP;
var dP = (e2) => {
  const {
    __scopeDropdownMenu: t2,
    ...n2
  } = e2, r2 = iP(t2);
  return (0, Me.jsx)(BA, {
    ...r2,
    ...n2
  });
};
dP.displayName = "DropdownMenuPortal";
var fP = "DropdownMenuContent", hP = Re.forwardRef((e2, t2) => {
  const {
    __scopeDropdownMenu: n2,
    ...r2
  } = e2, o2 = sP(fP, n2), i2 = iP(n2), a2 = Re.useRef(!1);
  return (0, Me.jsx)(UA, {
    id: o2.contentId,
    "aria-labelledby": o2.triggerId,
    ...i2,
    ...r2,
    ref: t2,
    onCloseAutoFocus: MC(e2.onCloseAutoFocus, (e3) => {
      a2.current || o2.triggerRef.current?.focus(), a2.current = !1, e3.preventDefault();
    }),
    onInteractOutside: MC(e2.onInteractOutside, (e3) => {
      const t3 = e3.detail.originalEvent, n3 = t3.button === 0 && t3.ctrlKey === !0, r3 = t3.button === 2 || n3;
      o2.modal && !r3 || (a2.current = !0);
    }),
    style: {
      ...e2.style,
      "--radix-dropdown-menu-content-transform-origin": "var(--radix-popper-transform-origin)",
      "--radix-dropdown-menu-content-available-width": "var(--radix-popper-available-width)",
      "--radix-dropdown-menu-content-available-height": "var(--radix-popper-available-height)",
      "--radix-dropdown-menu-trigger-width": "var(--radix-popper-anchor-width)",
      "--radix-dropdown-menu-trigger-height": "var(--radix-popper-anchor-height)"
    }
  });
});
hP.displayName = fP;
var pP = Re.forwardRef((e2, t2) => {
  const {
    __scopeDropdownMenu: n2,
    ...r2
  } = e2, o2 = iP(n2);
  return (0, Me.jsx)(HA, {
    ...o2,
    ...r2,
    ref: t2
  });
});
pP.displayName = "DropdownMenuGroup";
var mP = Re.forwardRef((e2, t2) => {
  const {
    __scopeDropdownMenu: n2,
    ...r2
  } = e2, o2 = iP(n2);
  return (0, Me.jsx)(WA, {
    ...o2,
    ...r2,
    ref: t2
  });
});
mP.displayName = "DropdownMenuLabel";
var gP = Re.forwardRef((e2, t2) => {
  const {
    __scopeDropdownMenu: n2,
    ...r2
  } = e2, o2 = iP(n2);
  return (0, Me.jsx)(KA, {
    ...o2,
    ...r2,
    ref: t2
  });
});
gP.displayName = "DropdownMenuItem";
var yP = Re.forwardRef((e2, t2) => {
  const {
    __scopeDropdownMenu: n2,
    ...r2
  } = e2, o2 = iP(n2);
  return (0, Me.jsx)(XA, {
    ...o2,
    ...r2,
    ref: t2
  });
});
yP.displayName = "DropdownMenuCheckboxItem";
var vP = Re.forwardRef((e2, t2) => {
  const {
    __scopeDropdownMenu: n2,
    ...r2
  } = e2, o2 = iP(n2);
  return (0, Me.jsx)(GA, {
    ...o2,
    ...r2,
    ref: t2
  });
});
vP.displayName = "DropdownMenuRadioGroup";
var bP = Re.forwardRef((e2, t2) => {
  const {
    __scopeDropdownMenu: n2,
    ...r2
  } = e2, o2 = iP(n2);
  return (0, Me.jsx)(qA, {
    ...o2,
    ...r2,
    ref: t2
  });
});
bP.displayName = "DropdownMenuRadioItem";
var _P = Re.forwardRef((e2, t2) => {
  const {
    __scopeDropdownMenu: n2,
    ...r2
  } = e2, o2 = iP(n2);
  return (0, Me.jsx)(ZA, {
    ...o2,
    ...r2,
    ref: t2
  });
});
_P.displayName = "DropdownMenuItemIndicator";
var wP = Re.forwardRef((e2, t2) => {
  const {
    __scopeDropdownMenu: n2,
    ...r2
  } = e2, o2 = iP(n2);
  return (0, Me.jsx)(YA, {
    ...o2,
    ...r2,
    ref: t2
  });
});
wP.displayName = "DropdownMenuSeparator";
Re.forwardRef((e2, t2) => {
  const {
    __scopeDropdownMenu: n2,
    ...r2
  } = e2, o2 = iP(n2);
  return (0, Me.jsx)(QA, {
    ...o2,
    ...r2,
    ref: t2
  });
}).displayName = "DropdownMenuArrow";
var xP = Re.forwardRef((e2, t2) => {
  const {
    __scopeDropdownMenu: n2,
    ...r2
  } = e2, o2 = iP(n2);
  return (0, Me.jsx)(eP, {
    ...o2,
    ...r2,
    ref: t2
  });
});
xP.displayName = "DropdownMenuSubTrigger";
var EP = Re.forwardRef((e2, t2) => {
  const {
    __scopeDropdownMenu: n2,
    ...r2
  } = e2, o2 = iP(n2);
  return (0, Me.jsx)(tP, {
    ...o2,
    ...r2,
    ref: t2,
    style: {
      ...e2.style,
      "--radix-dropdown-menu-content-transform-origin": "var(--radix-popper-transform-origin)",
      "--radix-dropdown-menu-content-available-width": "var(--radix-popper-available-width)",
      "--radix-dropdown-menu-content-available-height": "var(--radix-popper-available-height)",
      "--radix-dropdown-menu-trigger-width": "var(--radix-popper-anchor-width)",
      "--radix-dropdown-menu-trigger-height": "var(--radix-popper-anchor-height)"
    }
  });
});
EP.displayName = "DropdownMenuSubContent";
var CP = cP, SP = uP, RP = dP, kP = hP, AP = gP, PP = yP, OP = bP, TP = _P, jP = (e2) => {
  const {
    __scopeDropdownMenu: t2,
    children: n2,
    open: r2,
    onOpenChange: o2,
    defaultOpen: i2
  } = e2, a2 = iP(t2), [s2, c2] = LC({
    prop: r2,
    defaultProp: i2 ?? !1,
    onChange: o2,
    caller: "DropdownMenuSub"
  });
  return (0, Me.jsx)(JA, {
    ...a2,
    open: s2,
    onOpenChange: c2,
    children: n2
  });
}, MP = xP, DP = EP, [NP, LP] = OC("Tooltip", [GR]), IP = GR(), $P = "TooltipProvider", FP = 700, VP = "tooltip.open", [zP, BP] = NP($P), UP = (e2) => {
  const {
    __scopeTooltip: t2,
    delayDuration: n2 = FP,
    skipDelayDuration: r2 = 300,
    disableHoverableContent: o2 = !1,
    children: i2
  } = e2, a2 = Re.useRef(!0), s2 = Re.useRef(!1), c2 = Re.useRef(0);
  return Re.useEffect(() => {
    const e3 = c2.current;
    return () => window.clearTimeout(e3);
  }, []), (0, Me.jsx)(zP, {
    scope: t2,
    isOpenDelayedRef: a2,
    delayDuration: n2,
    onOpen: Re.useCallback(() => {
      window.clearTimeout(c2.current), a2.current = !1;
    }, []),
    onClose: Re.useCallback(() => {
      window.clearTimeout(c2.current), c2.current = window.setTimeout(
        () => a2.current = !0,
        r2
      );
    }, [r2]),
    isPointerInTransitRef: s2,
    onPointerInTransitChange: Re.useCallback((e3) => {
      s2.current = e3;
    }, []),
    disableHoverableContent: o2,
    children: i2
  });
};
UP.displayName = $P;
var HP = "Tooltip", [WP, KP] = NP(HP), XP = (e2) => {
  const {
    __scopeTooltip: t2,
    children: n2,
    open: r2,
    defaultOpen: o2,
    onOpenChange: i2,
    disableHoverableContent: a2,
    delayDuration: s2
  } = e2, c2 = BP(HP, e2.__scopeTooltip), l2 = IP(t2), [u2, d2] = Re.useState(null), f2 = zC(), h2 = Re.useRef(0), p2 = a2 ?? c2.disableHoverableContent, m2 = s2 ?? c2.delayDuration, g2 = Re.useRef(!1), [
    y2,
    v2
  ] = LC({
    prop: r2,
    defaultProp: o2 ?? !1,
    onChange: (e3) => {
      e3 ? (c2.onOpen(), document.dispatchEvent(new CustomEvent(VP))) : c2.onClose(), i2?.(e3);
    },
    caller: HP
  }), b2 = Re.useMemo(() => y2 ? g2.current ? "delayed-open" : "instant-open" : "closed", [y2]), _2 = Re.useCallback(() => {
    window.clearTimeout(h2.current), h2.current = 0, g2.current = !1, v2(!0);
  }, [v2]), w2 = Re.useCallback(() => {
    window.clearTimeout(h2.current), h2.current = 0, v2(!1);
  }, [v2]), x2 = Re.useCallback(() => {
    window.clearTimeout(h2.current), h2.current = window.setTimeout(() => {
      g2.current = !0, v2(!0), h2.current = 0;
    }, m2);
  }, [m2, v2]);
  return Re.useEffect(() => () => {
    h2.current && (window.clearTimeout(h2.current), h2.current = 0);
  }, []), (0, Me.jsx)(uk, {
    ...l2,
    children: (0, Me.jsx)(WP, {
      scope: t2,
      contentId: f2,
      open: y2,
      stateAttribute: b2,
      trigger: u2,
      onTriggerChange: d2,
      onTriggerEnter: Re.useCallback(() => {
        c2.isOpenDelayedRef.current ? x2() : _2();
      }, [c2.isOpenDelayedRef, x2, _2]),
      onTriggerLeave: Re.useCallback(() => {
        p2 ? w2() : (window.clearTimeout(h2.current), h2.current = 0);
      }, [w2, p2]),
      onOpen: _2,
      onClose: w2,
      disableHoverableContent: p2,
      children: n2
    })
  });
};
XP.displayName = HP;
var GP = "TooltipTrigger", qP = Re.forwardRef((e2, t2) => {
  const {
    __scopeTooltip: n2,
    ...r2
  } = e2, o2 = KP(GP, n2), i2 = BP(GP, n2), a2 = IP(n2), s2 = _C(t2, Re.useRef(null), o2.onTriggerChange), c2 = Re.useRef(!1), l2 = Re.useRef(!1), u2 = Re.useCallback(() => c2.current = !1, []);
  return Re.useEffect(() => () => document.removeEventListener("pointerup", u2), [u2]), (0, Me.jsx)(dk, {
    asChild: !0,
    ...a2,
    children: (0, Me.jsx)(SC.button, {
      "aria-describedby": o2.open ? o2.contentId : void 0,
      "data-state": o2.stateAttribute,
      ...r2,
      ref: s2,
      onPointerMove: MC(e2.onPointerMove, (e3) => {
        e3.pointerType !== "touch" && (l2.current || i2.isPointerInTransitRef.current || (o2.onTriggerEnter(), l2.current = !0));
      }),
      onPointerLeave: MC(e2.onPointerLeave, () => {
        o2.onTriggerLeave(), l2.current = !1;
      }),
      onPointerDown: MC(e2.onPointerDown, () => {
        o2.open && o2.onClose(), c2.current = !0, document.addEventListener(
          "pointerup",
          u2,
          {
            once: !0
          }
        );
      }),
      onFocus: MC(e2.onFocus, () => {
        c2.current || o2.onOpen();
      }),
      onBlur: MC(e2.onBlur, o2.onClose),
      onClick: MC(e2.onClick, o2.onClose)
    })
  });
});
qP.displayName = GP;
var ZP = "TooltipPortal", [YP, QP] = NP(ZP, {
  forceMount: void 0
}), JP = (e2) => {
  const {
    __scopeTooltip: t2,
    forceMount: n2,
    children: r2,
    container: o2
  } = e2, i2 = KP(ZP, t2);
  return (0, Me.jsx)(YP, {
    scope: t2,
    forceMount: n2,
    children: (0, Me.jsx)(IC, {
      present: n2 || i2.open,
      children: (0, Me.jsx)(lS, {
        asChild: !0,
        container: o2,
        children: r2
      })
    })
  });
};
JP.displayName = ZP;
var eO = "TooltipContent", tO = Re.forwardRef((e2, t2) => {
  const n2 = QP(eO, e2.__scopeTooltip), {
    forceMount: r2 = n2.forceMount,
    side: o2 = "top",
    ...i2
  } = e2, a2 = KP(eO, e2.__scopeTooltip);
  return (0, Me.jsx)(IC, {
    present: r2 || a2.open,
    children: a2.disableHoverableContent ? (0, Me.jsx)(aO, {
      side: o2,
      ...i2,
      ref: t2
    }) : (0, Me.jsx)(nO, {
      side: o2,
      ...i2,
      ref: t2
    })
  });
}), nO = Re.forwardRef((e2, t2) => {
  const n2 = KP(eO, e2.__scopeTooltip), r2 = BP(eO, e2.__scopeTooltip), o2 = Re.useRef(null), i2 = _C(t2, o2), [a2, s2] = Re.useState(null), {
    trigger: c2,
    onClose: l2
  } = n2, u2 = o2.current, {
    onPointerInTransitChange: d2
  } = r2, f2 = Re.useCallback(() => {
    s2(null), d2(!1);
  }, [d2]), h2 = Re.useCallback((e3, t3) => {
    const n3 = e3.currentTarget, r3 = {
      x: e3.clientX,
      y: e3.clientY
    }, o3 = (function(e4, t4, n4 = 5) {
      const r4 = [];
      switch (t4) {
        case "top":
          r4.push({
            x: e4.x - n4,
            y: e4.y + n4
          }, {
            x: e4.x + n4,
            y: e4.y + n4
          });
          break;
        case "bottom":
          r4.push({
            x: e4.x - n4,
            y: e4.y - n4
          }, {
            x: e4.x + n4,
            y: e4.y - n4
          });
          break;
        case "left":
          r4.push({
            x: e4.x + n4,
            y: e4.y - n4
          }, {
            x: e4.x + n4,
            y: e4.y + n4
          });
          break;
        case "right":
          r4.push({
            x: e4.x - n4,
            y: e4.y - n4
          }, {
            x: e4.x - n4,
            y: e4.y + n4
          });
      }
      return r4;
    })(r3, (function(e4, t4) {
      const n4 = Math.abs(t4.top - e4.y), r4 = Math.abs(t4.bottom - e4.y), o4 = Math.abs(t4.right - e4.x), i4 = Math.abs(t4.left - e4.x);
      switch (Math.min(n4, r4, o4, i4)) {
        case i4:
          return "left";
        case o4:
          return "right";
        case n4:
          return "top";
        case r4:
          return "bottom";
        default:
          throw new Error("unreachable");
      }
    })(r3, n3.getBoundingClientRect())), i3 = (function(e4) {
      const t4 = e4.slice();
      return t4.sort((e5, t5) => e5.x < t5.x ? -1 : e5.x > t5.x ? 1 : e5.y < t5.y ? -1 : e5.y > t5.y ? 1 : 0), (function(e5) {
        if (e5.length <= 1) return e5.slice();
        const t5 = [];
        for (let r4 = 0; r4 < e5.length; r4++) {
          const n5 = e5[r4];
          for (; t5.length >= 2; ) {
            const e6 = t5[t5.length - 1], r5 = t5[t5.length - 2];
            if (!((e6.x - r5.x) * (n5.y - r5.y) >= (e6.y - r5.y) * (n5.x - r5.x))) break;
            t5.pop();
          }
          t5.push(n5);
        }
        t5.pop();
        const n4 = [];
        for (let r4 = e5.length - 1; r4 >= 0; r4--) {
          const t6 = e5[r4];
          for (; n4.length >= 2; ) {
            const e6 = n4[n4.length - 1], r5 = n4[n4.length - 2];
            if (!((e6.x - r5.x) * (t6.y - r5.y) >= (e6.y - r5.y) * (t6.x - r5.x))) break;
            n4.pop();
          }
          n4.push(t6);
        }
        return n4.pop(), t5.length === 1 && n4.length === 1 && t5[0].x === n4[0].x && t5[0].y === n4[0].y ? t5 : t5.concat(n4);
      })(t4);
    })([...o3, ...(function(e4) {
      const {
        top: t4,
        right: n4,
        bottom: r4,
        left: o4
      } = e4;
      return [{
        x: o4,
        y: t4
      }, {
        x: n4,
        y: t4
      }, {
        x: n4,
        y: r4
      }, {
        x: o4,
        y: r4
      }];
    })(t3.getBoundingClientRect())]);
    s2(i3), d2(!0);
  }, [d2]);
  return Re.useEffect(() => () => f2(), [f2]), Re.useEffect(() => {
    if (c2 && u2) {
      const e3 = (e4) => h2(e4, u2), t3 = (e4) => h2(e4, c2);
      return c2.addEventListener("pointerleave", e3), u2.addEventListener("pointerleave", t3), () => {
        c2.removeEventListener("pointerleave", e3), u2.removeEventListener("pointerleave", t3);
      };
    }
  }, [c2, u2, h2, f2]), Re.useEffect(() => {
    if (a2) {
      const e3 = (e4) => {
        const t3 = e4.target, n3 = {
          x: e4.clientX,
          y: e4.clientY
        }, r3 = c2?.contains(t3) || u2?.contains(t3), o3 = !(function(e5, t4) {
          const {
            x: n4,
            y: r4
          } = e5;
          let o4 = !1;
          for (let i3 = 0, a3 = t4.length - 1; i3 < t4.length; a3 = i3++) {
            const e6 = t4[i3], s3 = t4[a3], c3 = e6.x, l3 = e6.y, u3 = s3.x, d3 = s3.y;
            l3 > r4 != d3 > r4 && n4 < (u3 - c3) * (r4 - l3) / (d3 - l3) + c3 && (o4 = !o4);
          }
          return o4;
        })(n3, a2);
        r3 ? f2() : o3 && (f2(), l2());
      };
      return document.addEventListener("pointermove", e3), () => document.removeEventListener("pointermove", e3);
    }
  }, [c2, u2, a2, l2, f2]), (0, Me.jsx)(aO, {
    ...e2,
    ref: i2
  });
}), [rO, oO] = NP(HP, {
  isInside: !1
}), iO = (function(e2) {
  const t2 = ({
    children: e3
  }) => (0, Me.jsx)(Me.Fragment, {
    children: e3
  });
  return t2.displayName = `${e2}.Slottable`, t2.__radixId = EC, t2;
})("TooltipContent"), aO = Re.forwardRef((e2, t2) => {
  const {
    __scopeTooltip: n2,
    children: r2,
    "aria-label": o2,
    onEscapeKeyDown: i2,
    onPointerDownOutside: a2,
    ...s2
  } = e2, c2 = KP(eO, n2), l2 = IP(n2), {
    onClose: u2
  } = c2;
  return Re.useEffect(() => (document.addEventListener(VP, u2), () => document.removeEventListener(VP, u2)), [u2]), Re.useEffect(() => {
    if (c2.trigger) {
      const e3 = (e4) => {
        e4.target?.contains(c2.trigger) && u2();
      };
      return window.addEventListener("scroll", e3, {
        capture: !0
      }), () => window.removeEventListener("scroll", e3, {
        capture: !0
      });
    }
  }, [c2.trigger, u2]), (0, Me.jsx)(ZC, {
    asChild: !0,
    disableOutsidePointerEvents: !1,
    onEscapeKeyDown: i2,
    onPointerDownOutside: a2,
    onFocusOutside: (e3) => e3.preventDefault(),
    onDismiss: u2,
    children: (0, Me.jsxs)(fk, {
      "data-state": c2.stateAttribute,
      ...l2,
      ...s2,
      ref: t2,
      style: {
        ...s2.style,
        "--radix-tooltip-content-transform-origin": "var(--radix-popper-transform-origin)",
        "--radix-tooltip-content-available-width": "var(--radix-popper-available-width)",
        "--radix-tooltip-content-available-height": "var(--radix-popper-available-height)",
        "--radix-tooltip-trigger-width": "var(--radix-popper-anchor-width)",
        "--radix-tooltip-trigger-height": "var(--radix-popper-anchor-height)"
      },
      children: [(0, Me.jsx)(iO, {
        children: r2
      }), (0, Me.jsx)(rO, {
        scope: n2,
        isInside: !0,
        children: (0, Me.jsx)(PC, {
          id: c2.contentId,
          role: "tooltip",
          children: o2 || r2
        })
      })]
    })
  });
});
tO.displayName = eO;
var sO = "TooltipArrow";
Re.forwardRef((e2, t2) => {
  const {
    __scopeTooltip: n2,
    ...r2
  } = e2, o2 = IP(n2);
  return oO(sO, n2).isInside ? null : (0, Me.jsx)(hk, {
    ...o2,
    ...r2,
    ref: t2
  });
}).displayName = sO;
var cO = UP, lO = XP, uO = qP, dO = JP, fO = tO, hO = "_citationEnter_eofe8_1";
function pO({
  children: e2,
  tooltipContent: t2,
  contentStyle: n2 = "default",
  side: r2 = "top",
  sideOffset: o2,
  align: i2,
  className: a2,
  delayDuration: s2 = 200,
  keyboardShortcut: c2,
  showTooltip: l2 = !0,
  disableContentPointerEvents: u2 = !1,
  occludesElectronWCV: d2 = !1,
  open: f2,
  defaultOpen: h2,
  onOpenChange: p2,
  ...m2
}) {
  const y2 = bO[n2], v2 = (function(e3) {
    const t3 = If() ?? !1;
    return (0, Re.useMemo)(() => {
      const n3 = $f(e3, t3);
      return t3 ? n3.join("") : n3.join("+");
    }, [e3, t3]);
  })(c2 || ""), [b2, _2] = (0, Re.useState)(h2 ?? !1);
  l2 === !1 && b2 && _2(!1);
  const w2 = f2 ?? b2, x2 = Rr();
  return l2 === !1 ? e2 : (0, Me.jsx)(cO, {
    delayDuration: s2,
    children: (0, Me.jsxs)(lO, {
      ...m2,
      open: w2,
      onOpenChange: (e3) => {
        f2 === void 0 && _2(e3), p2?.(e3);
      },
      children: [(0, Me.jsx)(uO, {
        asChild: !0,
        children: e2
      }), w2 && (0, Me.jsx)(dO, {
        container: x2,
        children: (0, Me.jsx)(dh, {
          children: (0, Me.jsx)("span", {
            className: u2 ? "pointer-events-none" : void 0,
            children: (0, Me.jsxs)(y2, {
              className: g(a2, !t2 && "hidden"),
              sideOffset: o2 ?? 5,
              side: r2,
              align: i2,
              "data-occludes-electron-wcv": d2 && t2 ? "" : void 0,
              children: [t2, c2 && (0, Me.jsx)("span", {
                className: "ml-1.5 opacity-70",
                children: v2
              })]
            })
          })
        })
      })]
    })
  });
}
var mO = (0, Re.forwardRef)(({
  className: e2,
  style: t2,
  ...n2
}, r2) => {
  const o2 = mC();
  return (0, Me.jsx)(fO, {
    ref: r2,
    className: g(
      "px-2 py-1 text-xs font-normal font-ui leading-tight rounded-md shadow-md text-always-white bg-always-black/80 backdrop-blur break-words max-w-[13rem] text-pretty [*:disabled_&]:hidden",
      e2
    ),
    style: {
      zIndex: o2,
      ...t2
    },
    ...n2
  });
});
mO.displayName = "DefaultContent";
var gO = (0, Re.forwardRef)(({
  className: e2,
  style: t2,
  ...n2
}, r2) => {
  const o2 = mC();
  return (0, Me.jsx)(fO, {
    ref: r2,
    className: g("max-w-[337px] [*:disabled_&]:hidden", e2),
    style: {
      zIndex: o2,
      ...t2
    },
    ...n2
  });
});
gO.displayName = "CitationContentWrapper";
var yO = (0, Re.forwardRef)(({
  className: e2,
  style: t2,
  ...n2
}, r2) => {
  const o2 = mC();
  return (0, Me.jsx)(fO, {
    ref: r2,
    className: g(
      "p-1 font-small-bold rounded-lg shadow-md text-always-white bg-always-black/80 backdrop-blur break-words max-w-[13rem] [*:disabled_&]:hidden text-pretty",
      e2
    ),
    style: {
      zIndex: o2,
      ...t2
    },
    ...n2
  });
});
yO.displayName = "InputMenuContent";
var vO = (0, Re.forwardRef)(({
  className: e2,
  style: t2,
  ...n2
}, r2) => {
  const o2 = mC();
  return (0, Me.jsx)(fO, {
    ref: r2,
    className: g(
      "p-1 font-base border-border-300 border-0.5 rounded-lg shadow-diffused shadow-[hsl(var(--always-black)/4%)] text-text-100 bg-bg-100 break-words max-w-[13rem] [*:disabled_&]:hidden text-pretty",
      e2
    ),
    style: {
      zIndex: o2,
      ...t2
    },
    ...n2
  });
});
vO.displayName = "SampleImageContent";
var bO = {
  default: mO,
  citation: function({
    children: e2,
    ...t2
  }) {
    return (0, Me.jsx)(gO, {
      ...t2,
      children: (0, Me.jsx)("div", {
        className: g(
          hO,
          "p-1 font-base text-text-200 bg-bg-100 text-pretty break-words border-0.5 border-[hsl(var(--border-300)/0.25)] max-h-[300px] shadow-diffused shadow-[hsl(var(--always-black)/4%)] rounded-lg overflow-y-auto"
        ),
        children: e2
      })
    });
  },
  inputMenu: yO,
  sampleImage: vO
}, _O = "_fill_1i79e_9", wO = "_primary_1i79e_44", xO = "_secondary_1i79e_72", EO = "_ghost_1i79e_96", CO = "_danger_1i79e_158", SO = "_claude_1i79e_186", RO = "_loadingSpinner_1i79e_214", kO = "_colorized_1i79e_219", AO = Df(
  `inline-flex
  items-center
  justify-center
  relative
  isolate
  shrink-0
  can-focus
  select-none
  disabled:pointer-events-none
  disabled:opacity-50
  disabled:shadow-none
  disabled:drop-shadow-none`,
  {
    variants: {
      variant: {
        primary: `font-base-bold
        overflow-hidden
        transition-transform
        will-change-transform
        ease-[cubic-bezier(0.165,0.85,0.45,1)]
        duration-150
        hover:scale-y-[1.015]
        hover:scale-x-[1.005]
        backface-hidden
        after:absolute
        after:inset-0
        after:bg-[radial-gradient(at_bottom,hsla(var(--bg-000)/20%),hsla(var(--bg-000)/0%))]
        after:opacity-0
        after:transition
        after:duration-200
        after:translate-y-2
        hover:after:opacity-100
        hover:after:translate-y-0`,
        claude: `font-base-bold
          transition-colors`,
        secondary: `font-base-bold
          border-0.5
          overflow-hidden
          transition
          duration-100
          backface-hidden`,
        ghost: `border-transparent
          transition
          font-base
          duration-300
          ease-[cubic-bezier(0.165,0.85,0.45,1)]`,
        danger: `font-base-bold
          transition
          hover:scale-y-[1.015]
          hover:scale-x-[1.005]
          hover:opacity-95`
      },
      size: {
        default: "h-9 px-4 py-2 rounded-lg min-w-[5rem] whitespace-nowrap",
        sm: "h-8 rounded-md px-3 min-w-[4rem] whitespace-nowrap !text-xs",
        lg: "h-11 rounded-[0.6rem] px-5 min-w-[6rem] whitespace-nowrap !text-base",
        icon: "h-9 w-9 rounded-md shrink-0",
        icon_xs: "h-6 w-6 rounded-md",
        icon_sm: "h-8 w-8 rounded-md",
        icon_lg: "h-11 w-11 rounded-[0.6rem]",
        icon_fit: "rounded-md"
      },
      option: {
        rounded: "!rounded-full",
        prepend: "",
        append: ""
      }
    },
    compoundVariants: [{
      size: "default",
      option: "prepend",
      class: "pl-2 pr-3 gap-1"
    }, {
      size: "lg",
      option: "prepend",
      class: "pl-2.5 pr-3.5 gap-1"
    }, {
      size: "sm",
      option: "prepend",
      class: " pl-2 pr-2.5 gap-1"
    }, {
      size: "default",
      option: "append",
      class: "pl-3 pr-2 gap-1"
    }, {
      size: "lg",
      option: "append",
      class: "pl-3.5 pr-2.5 gap-1"
    }, {
      size: "sm",
      option: "append",
      class: "pl-2.5 pr-2 gap-1"
    }],
    defaultVariants: {
      variant: "primary",
      size: "default"
    }
  }
), PO = (0, Re.forwardRef)(({
  className: e2,
  variant: t2 = "primary",
  size: n2,
  option: r2,
  loading: o2,
  href: i2,
  onLinkClick: a2,
  target: s2,
  webBehavior: c2,
  desktopBehavior: l2,
  prepend: u2,
  append: d2,
  disabled: f2,
  children: h2,
  type: p2 = "button",
  tooltip: m2,
  tooltipSide: y2 = "bottom",
  tooltipDelay: v2,
  tooltipDisabled: b2,
  tooltipHoverable: _2 = !1,
  tooltipKeyboardShortcut: w2,
  shortcut: x2,
  colorized: E2,
  ...C2
}, S2) => {
  u2 && (r2 = "prepend"), (d2 || x2) && (r2 = "append");
  const R2 = E2 && (t2 === "primary" || t2 === "secondary" || t2 === "ghost"), k2 = !h2 || n2 && n2.startsWith("icon"), A2 = !C2["aria-label"] && m2 && k2 ? (function(e3) {
    if (e3) {
      if (typeof e3 == "string") return e3;
      if (typeof e3 == "number") return String(e3);
      if ((0, Re.isValidElement)(e3)) {
        const t3 = e3.props;
        if (t3.defaultMessage && typeof t3.defaultMessage == "string")
          return t3.values ? void 0 : t3.defaultMessage;
        if (t3.children && typeof t3.children == "string") return t3.children;
      }
    }
  })(m2) : void 0, P2 = g(AO({
    variant: t2,
    size: n2,
    option: r2,
    className: e2
  }), _O, (() => {
    switch (t2) {
      case "primary":
      default:
        return wO;
      case "secondary":
        return xO;
      case "ghost":
        return EO;
      case "danger":
        return CO;
      case "claude":
        return SO;
    }
  })(), R2 && kO, o2 && "!text-transparent ![text-shadow:_none]"), O2 = (0, Me.jsxs)(Me.Fragment, {
    children: [o2 && (0, Me.jsx)("div", {
      className: g("absolute inset-0 flex items-center justify-center", RO),
      children: (0, Me.jsx)(Nf, {
        size: "sm",
        inheritColor: !0,
        delay: 0
      })
    }), u2, h2, d2, x2 && (0, Me.jsx)(Ff, {
      className: "ml-1",
      onDark: !(R2 || t2 && t2 !== "claude" && t2 !== "danger" && t2 !== "primary"),
      small: !0,
      shortcut: x2
    })]
  }), T2 = i2 ? (0, Me.jsx)(Tf, {
    href: i2,
    ref: S2,
    webBehavior: c2,
    desktopBehavior: l2,
    ...s2 === "_blank" && {
      webBehavior: "new-tab",
      desktopBehavior: "open-in-browser"
    },
    className: P2,
    "aria-label": C2["aria-label"] || A2,
    ...C2,
    onClick: a2 || C2.onClick ? (e3) => {
      a2?.(e3), C2.onClick?.(e3);
    } : void 0,
    children: O2
  }) : (0, Me.jsx)("button", {
    className: P2,
    ref: S2,
    disabled: f2 || o2,
    type: p2,
    ...C2,
    "aria-label": C2["aria-label"] || A2,
    children: O2
  });
  return m2 && !b2 ? (0, Me.jsx)(pO, {
    tooltipContent: m2,
    side: y2,
    delayDuration: v2,
    disableHoverableContent: !_2,
    keyboardShortcut: w2,
    children: (0, Me.jsx)("div", {
      className: "w-fit",
      children: T2
    })
  }) : T2;
});
PO.displayName = "Button";
var OO = (e2) => (0, Me.jsx)(m, {
  ...e2,
  children: (0, Me.jsx)("path", {
    d: "M15.188 5.11a.5.5 0 0 1 .752.626l-.056.084-7.5 9a.5.5 0 0 1-.738.033l-3.5-3.5-.064-.078a.501.501 0 0 1 .693-.693l.078.064 3.113 3.113 7.15-8.58z"
  })
}), TO = (e2) => (0, Me.jsx)(m, {
  ...e2,
  children: (0, Me.jsx)("path", {
    d: "M10 2.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15m0 1a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M10 5a.5.5 0 0 1 .5.5v4.169l3.197 1.371.088.05a.5.5 0 0 1-.386.9l-.096-.03-3.5-1.5A.5.5 0 0 1 9.5 10V5.5A.5.5 0 0 1 10 5"
  })
}), jO = (e2) => (0, Me.jsx)(m, {
  ...e2,
  children: (0, Me.jsx)("path", {
    d: "M10 14a1 1 0 1 1 0 2 1 1 0 0 1 0-2m0-5a1 1 0 1 1 0 2 1 1 0 0 1 0-2m0-5a1 1 0 1 1 0 2 1 1 0 0 1 0-2"
  })
}), MO = (e2) => (0, Me.jsx)(m, {
  ...e2,
  children: (0, Me.jsx)("path", {
    d: "M9.728 2.88a1.5 1.5 0 0 1 1.946-.847l2.792 1.1a1.5 1.5 0 0 1 .845 1.945l-3.92 9.953a1.5 1.5 0 0 1-.452.615l-.088.066-3.143 2.186a.75.75 0 0 1-1.135-.362l-.026-.095-.81-3.742a1.5 1.5 0 0 1 .071-.867zm-2.99 10.319a.5.5 0 0 0-.023.288l.73 3.376 2.835-1.971.058-.047a.5.5 0 0 0 .122-.18l2.637-6.698-3.721-1.466zm4.57-10.236a.5.5 0 0 0-.65.283L9.743 5.57l3.722 1.467.917-2.327a.5.5 0 0 0-.283-.648z"
  })
}), DO = (e2) => (0, Me.jsx)(m, {
  ...e2,
  children: (0, Me.jsx)("path", {
    d: "M11.323 1.5a1.5 1.5 0 0 1 1.393.943L13.338 4H17.5l.1.01a.5.5 0 0 1 0 .98l-.1.01h-1.537l-.894 11.615A1.5 1.5 0 0 1 13.574 18H6.426a1.5 1.5 0 0 1-1.478-1.24l-.017-.145L4.037 5H2.5a.5.5 0 0 1 0-1h4.162l.622-1.557.047-.104A1.5 1.5 0 0 1 8.677 1.5zM5.928 16.538a.5.5 0 0 0 .498.462h7.148a.5.5 0 0 0 .498-.462L14.961 5H5.039zM8.5 8a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-1 0v-5a.5.5 0 0 1 .5-.5m3 0a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-1 0v-5a.5.5 0 0 1 .5-.5M8.677 2.5a.5.5 0 0 0-.43.246l-.034.068L7.738 4h4.524l-.475-1.186a.5.5 0 0 0-.464-.314z"
  })
}), NO = (e2) => (0, Me.jsx)(m, {
  ...e2,
  children: (0, Me.jsx)("path", {
    d: "M8.708 3.708a1.5 1.5 0 0 1 2.466-.173l.118.173 6.5 11.03A1.5 1.5 0 0 1 16.5 17h-13a1.5 1.5 0 0 1-1.292-2.262zm1.684.45a.5.5 0 0 0-.823.058l-6.5 11.03A.5.5 0 0 0 3.5 16h13a.5.5 0 0 0 .43-.754l-6.5-11.03zM10 13a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5m0-5a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-1 0v-3A.5.5 0 0 1 10 8"
  })
}), LO = (e2) => (0, Me.jsx)(m, {
  ...e2,
  children: (0, Me.jsx)("path", {
    d: "M15.147 4.146a.5.5 0 0 1 .707.707L10.707 10l5.147 5.147a.5.5 0 0 1-.63.771l-.078-.064L10 10.707l-5.146 5.147a.5.5 0 0 1-.708-.707L9.293 10 4.146 4.853a.5.5 0 0 1 .708-.707L10 9.293z"
  })
}), IO = () => {
  const [e2, t2] = (0, Re.useState)(!1), [n2, r2] = (0, Re.useState)(!1);
  return (0, Me.jsx)("div", {
    className: "flex flex-col items-center justify-center min-h-screen bg-bg-100 p-4",
    children: (0, Me.jsx)("div", {
      className: "max-w-md w-full",
      children: (0, Me.jsx)("div", {
        className: "bg-bg-000 rounded-xl shadow-sm border border-border-200 p-6",
        children: (0, Me.jsxs)("div", {
          className: "flex flex-col items-center text-center",
          children: [(0, Me.jsx)("div", {
            className: "w-12 h-12 bg-danger-900 rounded-full flex items-center justify-center mb-3",
            children: (0, Me.jsx)(NO, {
              className: "w-6 h-6 text-danger-200"
            })
          }), (0, Me.jsx)("h2", {
            className: "font-xl-bold text-text-100 mb-2",
            children: (0, Me.jsx)(l, {
              defaultMessage: "This account is not approved by your enterprise admin",
              id: "9mEpIaBJPG"
            })
          }), (0, Me.jsx)("p", {
            className: "font-base-sm text-text-300 mb-4",
            children: (0, Me.jsx)(l, {
              defaultMessage: "Your organization requires you to sign in with a specific account. Log out and sign in with an approved account.",
              id: "/LzCz+T6Ti"
            })
          }), (0, Me.jsx)(PO, {
            size: "lg",
            onClick: async () => {
              t2(!0), r2(!1);
              try {
                const e3 = await chrome.runtime.sendMessage({
                  type: "logout"
                });
                if (!e3?.success) throw new Error(e3?.error || "Logout failed");
                window.location.reload();
              } catch {
                r2(!0), t2(!1);
              }
            },
            disabled: e2,
            className: "w-full",
            children: (0, Me.jsx)(l, {
              defaultMessage: "Log out",
              id: "PlBReUqqzW"
            })
          }), n2 && (0, Me.jsx)("p", {
            className: "font-base-sm text-danger-200 mt-3",
            children: (0, Me.jsx)(l, {
              defaultMessage: "Logout failed. You can try again.",
              id: "LlZ0G1XALH"
            })
          })]
        })
      })
    })
  });
}, $O = () => (0, Me.jsx)("div", {
  className: "flex items-center justify-center h-screen",
  children: (0, Me.jsx)("div", {
    className: "animate-spin rounded-full h-8 w-8 border-b-2 border-text-100"
  })
}), FO = "/assets/login-CwIWffrK.svg", VO = "/assets/login_dark-BD94bthK.svg", zO = ({
  reason: e2
}) => {
  const t2 = s(), [n2, r2] = (0, Re.useState)(!1), o2 = e2 === "session_expired";
  return (0, Me.jsxs)("div", {
    className: "flex flex-col items-center",
    children: [(0, Me.jsx)("img", {
      src: FO,
      alt: t2.formatMessage({
        defaultMessage: "Login",
        id: "AyGauyc55S"
      }),
      className: "dark:hidden",
      style: {
        width: "96px",
        height: "96px",
        marginBottom: "20px"
      }
    }), (0, Me.jsx)("img", {
      src: VO,
      alt: t2.formatMessage({
        defaultMessage: "Login",
        id: "AyGauyc55S"
      }),
      className: "hidden dark:block",
      style: {
        width: "96px",
        height: "96px",
        marginBottom: "20px"
      }
    }), (0, Me.jsx)("h2", {
      className: "text-text-100 text-center font-heading",
      style: {
        fontSize: "28px",
        lineHeight: "130%"
      },
      children: o2 ? (0, Me.jsx)(l, {
        defaultMessage: "Your session has expired",
        id: "2ZM4JNJI7K"
      }) : (0, Me.jsx)(l, {
        defaultMessage: "Log in",
        id: "odXlk858Gb"
      })
    }), (0, Me.jsx)("p", {
      className: "font-base text-text-300 text-center mt-[11px]",
      children: o2 ? (0, Me.jsx)(l, {
        defaultMessage: "Sign in again to continue using Claude in Chrome.",
        id: "ahcT/xfBaf"
      }) : (0, Me.jsxs)(Me.Fragment, {
        children: [(0, Me.jsx)(l, {
          defaultMessage: "Claude in Chrome is available to",
          id: "YXotZzdJDV"
        }), (0, Me.jsx)("br", {}), (0, Me.jsx)(l, {
          defaultMessage: "all paid plan subscribers",
          id: "ed76A9b9lB"
        })]
      })
    }), (0, Me.jsx)(PO, {
      onClick: async () => {
        r2(!0);
        try {
          await A();
        } catch {
        } finally {
          r2(!1);
        }
      },
      loading: n2,
      variant: "primary",
      className: "mt-5",
      children: (0, Me.jsx)(l, {
        defaultMessage: "Log in",
        id: "odXlk858Gb"
      })
    })]
  });
}, BO = "desktopPairedAs";
function UO() {
  const [e2, t2] = (0, Re.useState)({
    forceLoginOrgUUIDs: null,
    desktopManagedBy: void 0,
    desktopDisconnected: !1,
    signedInToHybridOrg: !1,
    isLoading: !0
  });
  return (0, Re.useEffect)(() => {
    let e3 = !1, n2 = !1, r2 = (function() {
      try {
        return JSON.parse(sessionStorage.getItem(BO) ?? "null");
      } catch {
        return null;
      }
    })();
    const o2 = (n3) => {
      const o3 = n3?.identity ?? null;
      n3?.source === "pairing" ? r2 = o3 : (!o3 || r2 && !R(r2, o3)) && (r2 = null), (function(e4) {
        try {
          e4 ? sessionStorage.setItem(BO, JSON.stringify(e4)) : sessionStorage.removeItem(BO);
        } catch {
        }
      })(r2), e3 || t2(((e4, t3 = !1) => ({
        forceLoginOrgUUIDs: e4?.allowedOrgs ?? null,
        desktopManagedBy: e4?.source,
        desktopDisconnected: t3,
        signedInToHybridOrg: e4?.identity?.hybrid === !0,
        isLoading: !1
      }))(n3, !n3?.source && r2 !== null));
    };
    M().then((e4) => {
      n2 || o2(e4);
    });
    const i2 = F((e4, t3) => {
      n2 = !0, o2(t3);
    });
    return () => {
      e3 = !0, i2();
    };
  }, []), e2;
}
function HO(e2 = !0) {
  return mc({
    queryKey: ["userProfile"],
    queryFn: async () => E.fetch(w),
    enabled: e2,
    staleTime: 3e5,
    gcTime: 6e5,
    retry: (e3, t2) => !(t2 instanceof Error && t2.message.includes("401")) && !(t2 instanceof Error && t2.message.includes("403")) && e3 < 3
  });
}
var WO = (0, Re.createContext)(null), KO = ({
  children: e2
}) => {
  const [t2, n2] = (0, Re.useState)(!1), [r2, o2] = (0, Re.useState)(!0), i2 = lc();
  (0, Re.useEffect)(() => {
    (async () => {
      try {
        const e4 = await O(N.ACCESS_TOKEN);
        n2(!!e4);
      } catch {
        n2(!1);
      } finally {
        o2(!1);
      }
    })();
    const e3 = (e4, t4) => {
      if (t4 === "session" && N.ACCESS_TOKEN in e4) {
        const t5 = e4[N.ACCESS_TOKEN].newValue;
        n2(!!t5), t5 ? r3(!0) : (i2.removeQueries(), r3(!1));
      }
      t4 === "local" && (N.ACCOUNT_UUID in e4 || N.TOKEN_ORG in e4) && r3(!1);
    }, t3 = () => Promise.all([O(N.ACCOUNT_UUID), O(N.TOKEN_ORG)]).then(([e4, t4]) => ({
      account: e4,
      orgUuid: d(t4)?.uuid
    }), () => ({
      account: void 0,
      orgUuid: void 0
    })), r3 = (e4) => {
      l3 = l3.then(async () => {
        const n3 = await t3(), r4 = ["account", "orgUuid"], o3 = r4.filter((e5) => n3[e5] !== s3[e5]), c3 = o3.some((e5) => s3[e5] !== void 0), l4 = r4.every((e5) => n3[e5] !== void 0), u2 = e4 ? a3 || c3 || !l4 : o3.includes("account") && s3.account === void 0;
        s3 = n3, a3 = !e4 && (a3 || c3), u2 ? i2.resetQueries() : c3 && i2.getQueryCache().findAll().forEach((e5) => e5.reset());
      });
    };
    let a3 = !1, s3 = {
      account: void 0,
      orgUuid: void 0
    }, l3 = t3().then((e4) => {
      s3 = e4;
    });
    return chrome.storage.onChanged.addListener(e3), () => {
      chrome.storage.onChanged.removeListener(e3);
    };
  }, [i2]);
  const {
    data: a2,
    isPending: s2,
    error: c2
  } = HO(t2), l2 = {
    userProfile: a2 ?? null,
    isLoading: r2 || t2 && s2,
    error: c2,
    isAuthenticated: t2 && !!a2
  };
  return (0, Me.jsx)(WO.Provider, {
    value: l2,
    children: e2
  });
};
function XO() {
  const e2 = (0, Re.useContext)(WO);
  if (!e2) throw new Error("useCurrentAccount must be used within a CurrentAccountProvider");
  return e2;
}
var GO = (0, Re.createContext)(null), ZO = null, YO = ({
  children: e2
}) => x() ? (0, Me.jsx)(Me.Fragment, {
  children: e2
}) : (0, Me.jsx)($O, {}), QO = ({
  children: e2,
  pageName: t2
}) => {
  const {
    analytics: n2
  } = (0, Re.use)((ZO || (ZO = (async () => {
    try {
      return await y.isDesktopManaged() ? {
        analytics: null
      } : {
        analytics: null
      };
    } catch {
      return {
        analytics: null
      };
    }
  })()), ZO)), {
    userProfile: r2,
    isAuthenticated: o2,
    isLoading: i2
  } = XO(), a2 = UO();
  (0, Re.useEffect)(() => {
    if (o2 && r2 && n2) {
      const e3 = r2.organization?.uuid;
      S(r2.account.uuid, typeof e3 == "string" ? e3 : void 0);
    }
  }, [o2, r2, n2]), (0, Re.useEffect)(() => {
    n2 && D(t2, {
      category: "Extension",
      name: t2,
      search: window.location.search || void 0
    });
  }, [n2, t2]);
  const s2 = (0, Re.useCallback)(() => {
    try {
      V();
    } catch {
    }
  }, []), c2 = (0, Re.useMemo)(() => ({
    analytics: n2,
    resetAnalytics: s2
  }), [n2, s2]);
  return i2 ? (0, Me.jsx)($O, {}) : o2 ? a2.isLoading ? (0, Me.jsx)($O, {}) : a2.forceLoginOrgUUIDs && r2 && !a2.forceLoginOrgUUIDs.includes(r2.organization?.uuid.toLowerCase() ?? "") ? (0, Me.jsx)(
    IO,
    {}
  ) : (0, Me.jsx)(GO.Provider, {
    value: c2,
    children: (0, Me.jsx)(_, {
      children: (0, Me.jsx)(YO, {
        children: e2
      })
    })
  }) : (0, Me.jsx)("div", {
    className: "bg-bg-100 flex h-screen items-center justify-center",
    children: (0, Me.jsx)(zO, {})
  });
}, JO = ({
  children: e2,
  pageName: t2
}) => (0, Me.jsx)(Re.Suspense, {
  fallback: (0, Me.jsx)($O, {}),
  children: (0, Me.jsx)(QO, {
    pageName: t2,
    children: e2
  })
});
function eT() {
  const e2 = (0, Re.useContext)(GO);
  if (!e2) throw new Error("useAnalytics must be used within an AnalyticsProvider");
  return e2;
}
var tT = new class {
  constructor(e2) {
    if (e2 = e2 || {}, this.version = is, this._options = this.context = e2, this._renderer = e2.renderer || null, this._trackedExperiments = /* @__PURE__ */ new Set(), this._completedChangeIds = /* @__PURE__ */ new Set(), this._trackedFeatures = {}, this.debug = !!e2.debug, this._subscriptions = /* @__PURE__ */ new Set(), this.ready = !1, this._assigned = /* @__PURE__ */ new Map(), this._activeAutoExperiments = /* @__PURE__ */ new Map(), this._triggeredExpKeys = /* @__PURE__ */ new Set(), this._initialized = !1, this._redirectedUrl = "", this._deferredTrackingCalls = /* @__PURE__ */ new Map(), this._autoExperimentsAllowed = !e2.disableExperimentsOnLoad, this._destroyCallbacks = [], this.logs = [], this.log = this.log.bind(this), this._saveDeferredTrack = this._saveDeferredTrack.bind(this), this._onExperimentEval = this._onExperimentEval.bind(this), this._fireSubscriptions = this._fireSubscriptions.bind(this), this._recordChangedId = this._recordChangedId.bind(this), e2.remoteEval) {
      if (e2.decryptionKey) throw new Error("Encryption is not available for remoteEval");
      if (!e2.clientKey) throw new Error("Missing clientKey");
      let t2 = !1;
      try {
        t2 = !!new URL(e2.apiHost || "").hostname.match(/growthbook\.io$/i);
      } catch {
      }
      if (t2) throw new Error("Cannot use remoteEval on GrowthBook Cloud");
    } else if (e2.cacheKeyAttributes) throw new Error(
      "cacheKeyAttributes are only used for remoteEval"
    );
    if (e2.stickyBucketService) {
      const t2 = e2.stickyBucketService;
      this._saveStickyBucketAssignmentDoc = (e3) => t2.saveAssignments(e3);
    }
    if (e2.plugins)
      for (const t2 of e2.plugins) t2(this);
    if (e2.features && (this.ready = !0), os && e2.enableDevMode && (window._growthbook = this, document.dispatchEvent(new Event("gbloaded"))), e2.experiments && (this.ready = !0, this._updateAllAutoExperiments()), this._options.stickyBucketService && this._options.stickyBucketAssignmentDocs)
      for (const t2 in this._options.stickyBucketAssignmentDocs) {
        const e3 = this._options.stickyBucketAssignmentDocs[t2];
        e3 && this._options.stickyBucketService.saveAssignments(e3).catch(() => {
        });
      }
    this.ready && this.refreshStickyBuckets(this.getPayload());
  }
  async setPayload(e2) {
    this._payload = e2;
    const t2 = await (async function(e3, t3, n2) {
      if ((e3 = {
        ...e3
      }).encryptedFeatures) {
        try {
          e3.features = JSON.parse(await Ei(e3.encryptedFeatures, t3, n2));
        } catch {
        }
        delete e3.encryptedFeatures;
      }
      if (e3.encryptedExperiments) {
        try {
          e3.experiments = JSON.parse(await Ei(e3.encryptedExperiments, t3, n2));
        } catch {
        }
        delete e3.encryptedExperiments;
      }
      if (e3.encryptedSavedGroups) {
        try {
          e3.savedGroups = JSON.parse(await Ei(e3.encryptedSavedGroups, t3, n2));
        } catch {
        }
        delete e3.encryptedSavedGroups;
      }
      return e3;
    })(e2, this._options.decryptionKey);
    this._decryptedPayload = t2, await this.refreshStickyBuckets(t2), t2.features && (this._options.features = t2.features), t2.savedGroups && (this._options.savedGroups = t2.savedGroups), t2.experiments && (this._options.experiments = t2.experiments, this._updateAllAutoExperiments()), this.ready = !0, this._render();
  }
  initSync(e2) {
    this._initialized = !0;
    const t2 = e2.payload;
    if (t2.encryptedExperiments || t2.encryptedFeatures) throw new Error(
      "initSync does not support encrypted payloads"
    );
    return this._options.stickyBucketService && !this._options.stickyBucketAssignmentDocs && (this._options.stickyBucketAssignmentDocs = this.generateStickyBucketAssignmentDocsSync(
      this._options.stickyBucketService,
      t2
    )), this._payload = t2, this._decryptedPayload = t2, t2.features && (this._options.features = t2.features), t2.experiments && (this._options.experiments = t2.experiments, this._updateAllAutoExperiments()), this.ready = !0, Qi(
      this,
      e2
    ), this;
  }
  async init(e2) {
    var t2;
    if (this._initialized = !0, (e2 = e2 || {}).cacheSettings && (t2 = e2.cacheSettings, Object.assign(Pi, t2), Pi.backgroundSync || Yi()), e2.payload) return await this.setPayload(e2.payload), Qi(this, e2), {
      success: !0,
      source: "init"
    };
    {
      const {
        data: t3,
        ...n2
      } = await this._refresh({
        ...e2,
        allowStale: !0
      });
      return Qi(this, e2), await this.setPayload(t3 || {}), n2;
    }
  }
  async loadFeatures(e2) {
    e2 = e2 || {}, await this.init({
      skipCache: e2.skipCache,
      timeout: e2.timeout,
      streaming: (this._options.backgroundSync ?? !0) && (e2.autoRefresh || this._options.subscribeToChanges)
    });
  }
  async refreshFeatures(e2) {
    const t2 = await this._refresh({
      ...e2 || {},
      allowStale: !1
    });
    t2.data && await this.setPayload(t2.data);
  }
  getApiInfo() {
    return [this.getApiHosts().apiHost, this.getClientKey()];
  }
  getApiHosts() {
    return (function(e2) {
      const t2 = e2.apiHost || "https://cdn.growthbook.io";
      return {
        apiHost: t2.replace(/\/*$/, ""),
        streamingHost: (e2.streamingHost || t2).replace(/\/*$/, ""),
        apiRequestHeaders: e2.apiHostRequestHeaders,
        streamingHostRequestHeaders: e2.streamingHostRequestHeaders
      };
    })(this._options);
  }
  getClientKey() {
    return this._options.clientKey || "";
  }
  getPayload() {
    return this._payload || {
      features: this.getFeatures(),
      experiments: this.getExperiments()
    };
  }
  getDecryptedPayload() {
    return this._decryptedPayload || this.getPayload();
  }
  isRemoteEval() {
    return this._options.remoteEval || !1;
  }
  getCacheKeyAttributes() {
    return this._options.cacheKeyAttributes;
  }
  async _refresh(e2) {
    let {
      timeout: t2,
      skipCache: n2,
      allowStale: r2,
      streaming: o2
    } = e2;
    if (!this._options.clientKey) throw new Error("Missing clientKey");
    return $i({
      instance: this,
      timeout: t2,
      skipCache: n2 || this._options.disableCache,
      allowStale: r2,
      backgroundSync: o2 ?? this._options.backgroundSync ?? !0
    });
  }
  _render() {
    if (this._renderer) try {
      this._renderer();
    } catch {
    }
  }
  setFeatures(e2) {
    this._options.features = e2, this.ready = !0, this._render();
  }
  async setEncryptedFeatures(e2, t2, n2) {
    const r2 = await Ei(e2, t2 || this._options.decryptionKey, n2);
    this.setFeatures(JSON.parse(r2));
  }
  setExperiments(e2) {
    this._options.experiments = e2, this.ready = !0, this._updateAllAutoExperiments();
  }
  async setEncryptedExperiments(e2, t2, n2) {
    const r2 = await Ei(e2, t2 || this._options.decryptionKey, n2);
    this.setExperiments(JSON.parse(r2));
  }
  async setAttributes(e2) {
    this._options.attributes = e2, this._options.stickyBucketService && await this.refreshStickyBuckets(), this._options.remoteEval ? await this._refreshForRemoteEval() : (this._render(), this._updateAllAutoExperiments());
  }
  async updateAttributes(e2) {
    return this.setAttributes({
      ...this._options.attributes,
      ...e2
    });
  }
  async setAttributeOverrides(e2) {
    this._options.attributeOverrides = e2, this._options.stickyBucketService && await this.refreshStickyBuckets(), this._options.remoteEval ? await this._refreshForRemoteEval() : (this._render(), this._updateAllAutoExperiments());
  }
  async setForcedVariations(e2) {
    this._options.forcedVariations = e2 || {}, this._options.remoteEval ? await this._refreshForRemoteEval() : (this._render(), this._updateAllAutoExperiments());
  }
  setForcedFeatures(e2) {
    this._options.forcedFeatureValues = e2, this._render();
  }
  async setURL(e2) {
    if (e2 !== this._options.url) {
      if (this._options.url = e2, this._redirectedUrl = "", this._options.remoteEval)
        return await this._refreshForRemoteEval(), void this._updateAllAutoExperiments(!0);
      this._updateAllAutoExperiments(!0);
    }
  }
  getAttributes() {
    return {
      ...this._options.attributes,
      ...this._options.attributeOverrides
    };
  }
  getForcedVariations() {
    return this._options.forcedVariations || {};
  }
  getForcedFeatures() {
    return this._options.forcedFeatureValues || /* @__PURE__ */ new Map();
  }
  getStickyBucketAssignmentDocs() {
    return this._options.stickyBucketAssignmentDocs || {};
  }
  getUrl() {
    return this._options.url || "";
  }
  getFeatures() {
    return this._options.features || {};
  }
  getExperiments() {
    return this._options.experiments || [];
  }
  getCompletedChangeIds() {
    return Array.from(this._completedChangeIds);
  }
  subscribe(e2) {
    return this._subscriptions.add(e2), () => {
      this._subscriptions.delete(e2);
    };
  }
  async _refreshForRemoteEval() {
    if (!this._options.remoteEval || !this._initialized) return;
    const e2 = await this._refresh({
      allowStale: !1
    });
    e2.data && await this.setPayload(e2.data);
  }
  getAllResults() {
    return new Map(this._assigned);
  }
  onDestroy(e2) {
    this._destroyCallbacks.push(e2);
  }
  isDestroyed() {
    return !!this._destroyed;
  }
  destroy(e2) {
    var t2;
    e2 = e2 || {}, this._destroyed = !0, this._destroyCallbacks.forEach((e3) => {
      try {
        e3();
      } catch {
      }
    }), this._subscriptions.clear(), this._assigned.clear(), this._trackedExperiments.clear(), this._completedChangeIds.clear(), this._deferredTrackingCalls.clear(), this._trackedFeatures = {}, this._destroyCallbacks = [], this._payload = void 0, this._saveStickyBucketAssignmentDoc = void 0, t2 = this, ji.forEach((e3) => e3.delete(t2)), e2.destroyAllStreams && Yi(), this.logs = [], os && window._growthbook === this && delete window._growthbook, this._activeAutoExperiments.forEach((e3) => {
      e3.undo();
    }), this._activeAutoExperiments.clear(), this._triggeredExpKeys.clear();
  }
  setRenderer(e2) {
    this._renderer = e2;
  }
  forceVariation(e2, t2) {
    this._options.forcedVariations = this._options.forcedVariations || {}, this._options.forcedVariations[e2] = t2, this._options.remoteEval ? this._refreshForRemoteEval() : (this._updateAllAutoExperiments(), this._render());
  }
  run(e2) {
    const {
      result: t2
    } = Ka(e2, null, this._getEvalContext());
    return this._onExperimentEval(e2, t2), t2;
  }
  triggerExperiment(e2) {
    return this._triggeredExpKeys.add(e2), this._options.experiments ? this._options.experiments.filter((t2) => t2.key === e2).map((e3) => this._runAutoExperiment(e3)).filter((e3) => e3 !== null) : null;
  }
  triggerAutoExperiments() {
    this._autoExperimentsAllowed = !0, this._updateAllAutoExperiments(!0);
  }
  _getEvalContext() {
    return {
      user: this._getUserContext(),
      global: this._getGlobalContext(),
      stack: {
        evaluatedFeatures: /* @__PURE__ */ new Set()
      }
    };
  }
  _getUserContext() {
    return {
      attributes: this._options.user ? {
        ...this._options.user,
        ...this._options.attributes
      } : this._options.attributes,
      enableDevMode: this._options.enableDevMode,
      blockedChangeIds: this._options.blockedChangeIds,
      stickyBucketAssignmentDocs: this._options.stickyBucketAssignmentDocs,
      url: this._getContextUrl(),
      forcedVariations: this._options.forcedVariations,
      forcedFeatureValues: this._options.forcedFeatureValues,
      attributeOverrides: this._options.attributeOverrides,
      saveStickyBucketAssignmentDoc: this._saveStickyBucketAssignmentDoc,
      trackingCallback: this._options.trackingCallback,
      onFeatureUsage: this._options.onFeatureUsage,
      devLogs: this.logs,
      trackedExperiments: this._trackedExperiments,
      trackedFeatureUsage: this._trackedFeatures
    };
  }
  _getGlobalContext() {
    return {
      features: this._options.features,
      experiments: this._options.experiments,
      log: this.log,
      enabled: this._options.enabled,
      qaMode: this._options.qaMode,
      savedGroups: this._options.savedGroups,
      groups: this._options.groups,
      overrides: this._options.overrides,
      onExperimentEval: this._onExperimentEval,
      recordChangeId: this._recordChangedId,
      saveDeferredTrack: this._saveDeferredTrack,
      eventLogger: this._options.eventLogger
    };
  }
  _runAutoExperiment(e2, t2) {
    const n2 = this._activeAutoExperiments.get(e2);
    if (e2.manual && !this._triggeredExpKeys.has(e2.key) && !n2) return null;
    const r2 = this._isAutoExperimentBlockedByContext(e2);
    let o2, i2;
    r2 ? o2 = Qa(this._getEvalContext(), e2, -1, !1, "") : ({
      result: o2,
      trackingCall: i2
    } = Ka(e2, null, this._getEvalContext()), this._onExperimentEval(e2, o2));
    const a2 = JSON.stringify(o2.value);
    if (!t2 && o2.inExperiment && n2 && n2.valueHash === a2) return o2;
    if (n2 && this._undoActiveAutoExperiment(e2), o2.inExperiment) {
      const t3 = ki(e2);
      if (t3 === "redirect" && o2.value.urlRedirect && e2.urlPatterns) {
        const t4 = e2.persistQueryString ? (function(e3, t5) {
          let n4, r4;
          try {
            n4 = new URL(e3), r4 = new URL(t5);
          } catch {
            return t5;
          }
          return n4.searchParams.forEach((e4, t6) => {
            r4.searchParams.has(t6) || r4.searchParams.set(t6, e4);
          }), r4.toString();
        })(this._getContextUrl(), o2.value.urlRedirect) : o2.value.urlRedirect;
        if (vi(t4, e2.urlPatterns)) return this.log(
          "Skipping redirect because original URL matches redirect URL",
          {
            id: e2.key
          }
        ), o2;
        this._redirectedUrl = t4;
        const {
          navigate: n3,
          delay: r3
        } = this._getNavigateFunction();
        if (n3)
          if (os) Promise.all([
            ...i2 ? [Ai(i2, this._options.maxNavigateDelay ?? 1e3)] : [],
            new Promise((e3) => window.setTimeout(e3, this._options.navigateDelay ?? r3))
          ]).then(() => {
            try {
              n3(t4);
            } catch {
            }
          });
          else try {
            n3(t4);
          } catch {
          }
      } else if (t3 === "visual") {
        const t4 = this._options.applyDomChangesCallback ? this._options.applyDomChangesCallback(
          o2.value
        ) : this._applyDOMChanges(o2.value);
        t4 && this._activeAutoExperiments.set(e2, {
          undo: t4,
          valueHash: a2
        });
      }
    }
    return o2;
  }
  _undoActiveAutoExperiment(e2) {
    const t2 = this._activeAutoExperiments.get(e2);
    t2 && (t2.undo(), this._activeAutoExperiments.delete(e2));
  }
  _updateAllAutoExperiments(e2) {
    if (!this._autoExperimentsAllowed) return;
    const t2 = this._options.experiments || [], n2 = new Set(t2);
    this._activeAutoExperiments.forEach((e3, t3) => {
      n2.has(t3) || (e3.undo(), this._activeAutoExperiments.delete(t3));
    });
    for (const r2 of t2) {
      const t3 = this._runAutoExperiment(r2, e2);
      if (t3 && t3.inExperiment && ki(r2) === "redirect") break;
    }
  }
  _onExperimentEval(e2, t2) {
    const n2 = this._assigned.get(e2.key);
    this._assigned.set(e2.key, {
      experiment: e2,
      result: t2
    }), this._subscriptions.size > 0 && this._fireSubscriptions(e2, t2, n2);
  }
  _fireSubscriptions(e2, t2, n2) {
    n2 && n2.result.inExperiment === t2.inExperiment && n2.result.variationId === t2.variationId || this._subscriptions.forEach((n3) => {
      try {
        n3(e2, t2);
      } catch {
      }
    });
  }
  _recordChangedId(e2) {
    this._completedChangeIds.add(e2);
  }
  isOn(e2) {
    return this.evalFeature(e2).on;
  }
  isOff(e2) {
    return this.evalFeature(e2).off;
  }
  getFeatureValue(e2, t2) {
    const n2 = this.evalFeature(e2).value;
    return n2 === null ? t2 : n2;
  }
  feature(e2) {
    return this.evalFeature(e2);
  }
  evalFeature(e2) {
    return Wa(e2, this._getEvalContext());
  }
  log(e2, t2) {
    this.debug && this._options.log && this._options.log(e2, t2);
  }
  getDeferredTrackingCalls() {
    return Array.from(this._deferredTrackingCalls.values());
  }
  setDeferredTrackingCalls(e2) {
    this._deferredTrackingCalls = new Map(e2.filter((e3) => e3 && e3.experiment && e3.result).map(
      (e3) => [rs(e3.experiment, e3.result), e3]
    ));
  }
  async fireDeferredTrackingCalls() {
    if (!this._options.trackingCallback) return;
    const e2 = [];
    this._deferredTrackingCalls.forEach((t2) => {
      t2 && t2.experiment && t2.result && e2.push(this._options.trackingCallback(t2.experiment, t2.result));
    }), this._deferredTrackingCalls.clear(), await Promise.all(e2);
  }
  setTrackingCallback(e2) {
    this._options.trackingCallback = e2, this.fireDeferredTrackingCalls();
  }
  setEventLogger(e2) {
    this._options.eventLogger = e2;
  }
  async logEvent(e2, t2) {
    if (!this._destroyed && (this._options.enableDevMode && this.logs.push({
      eventName: e2,
      properties: t2,
      timestamp: Date.now().toString(),
      logType: "event"
    }), this._options.eventLogger)) try {
      await this._options.eventLogger(e2, t2 || {}, this._getUserContext());
    } catch {
    }
  }
  _saveDeferredTrack(e2) {
    this._deferredTrackingCalls.set(rs(e2.experiment, e2.result), e2);
  }
  _getContextUrl() {
    return this._options.url || (os ? window.location.href : "");
  }
  _isAutoExperimentBlockedByContext(e2) {
    const t2 = ki(e2);
    if (t2 === "visual") {
      if (this._options.disableVisualExperiments || this._options.disableJsInjection && e2.variations.some((e3) => e3.js)) return !0;
    } else {
      if (t2 !== "redirect" || this._options.disableUrlRedirectExperiments) return !0;
      try {
        const t3 = new URL(this._getContextUrl());
        for (const n2 of e2.variations) {
          if (!n2 || !n2.urlRedirect) continue;
          const e3 = new URL(n2.urlRedirect);
          if (this._options.disableCrossOriginUrlRedirectExperiments && (e3.protocol !== t3.protocol || e3.host !== t3.host))
            return !0;
        }
      } catch (aI) {
        return this.log("Error parsing current or redirect URL", {
          id: e2.key,
          error: aI
        }), !0;
      }
    }
    return !(!e2.changeId || !(this._options.blockedChangeIds || []).includes(e2.changeId));
  }
  getRedirectUrl() {
    return this._redirectedUrl;
  }
  _getNavigateFunction() {
    return this._options.navigate ? {
      navigate: this._options.navigate,
      delay: 0
    } : os ? {
      navigate: (e2) => {
        window.location.replace(e2);
      },
      delay: 100
    } : {
      navigate: null,
      delay: 0
    };
  }
  _applyDOMChanges(e2) {
    if (!os) return;
    const t2 = [];
    if (e2.css) {
      const n2 = document.createElement("style");
      n2.innerHTML = e2.css, document.head.appendChild(n2), t2.push(() => n2.remove());
    }
    if (e2.js) {
      const n2 = document.createElement("script");
      n2.innerHTML = e2.js, this._options.jsInjectionNonce && (n2.nonce = this._options.jsInjectionNonce), document.head.appendChild(n2), t2.push(() => n2.remove());
    }
    return e2.domMutations && e2.domMutations.forEach((e3) => {
      t2.push(Ma.declarative(e3).revert);
    }), () => {
      t2.forEach((e3) => e3());
    };
  }
  async refreshStickyBuckets(e2) {
    if (this._options.stickyBucketService) {
      const t2 = this._getEvalContext(), n2 = await (async function(e3, t3, n3) {
        const r2 = ns(e3, n3);
        return t3.getAllAssignments(r2);
      })(t2, this._options.stickyBucketService, e2);
      this._options.stickyBucketAssignmentDocs = n2;
    }
  }
  generateStickyBucketAssignmentDocsSync(e2, t2) {
    if (!("getAllAssignmentsSync" in e2)) return;
    const n2 = ns(this._getEvalContext(), t2);
    return e2.getAllAssignmentsSync(n2);
  }
  inDevMode() {
    return !!this._options.enableDevMode;
  }
}(), nT = new class {
  #K;
  #z;
  #h;
  #X;
  #G;
  #q;
  #Z;
  #Y;
  constructor(e2 = {}) {
    this.#K = e2.queryCache || new sc(), this.#z = e2.mutationCache || new ic(), this.#h = e2.defaultOptions || {}, this.#X = /* @__PURE__ */ new Map(), this.#G = /* @__PURE__ */ new Map(), this.#q = 0;
  }
  mount() {
    this.#q++, this.#q === 1 && (this.#Z = ls.subscribe(async (e2) => {
      e2 && (await this.resumePausedMutations(), this.#K.onFocus());
    }), this.#Y = Fs.subscribe(async (e2) => {
      e2 && (await this.resumePausedMutations(), this.#K.onOnline());
    }));
  }
  unmount() {
    this.#q--, this.#q === 0 && (this.#Z?.(), this.#Z = void 0, this.#Y?.(), this.#Y = void 0);
  }
  isFetching(e2) {
    return this.#K.findAll({
      ...e2,
      fetchStatus: "fetching"
    }).length;
  }
  isMutating(e2) {
    return this.#z.findAll({
      ...e2,
      status: "pending"
    }).length;
  }
  getQueryData(e2) {
    const t2 = this.defaultQueryOptions({
      queryKey: e2
    });
    return this.#K.get(t2.queryHash)?.state.data;
  }
  ensureQueryData(e2) {
    const t2 = this.defaultQueryOptions(e2), n2 = this.#K.build(this, t2), r2 = n2.state.data;
    return r2 === void 0 ? this.fetchQuery(e2) : (e2.revalidateIfStale && n2.isStaleByTime(gs(t2.staleTime, n2)) && this.prefetchQuery(t2), Promise.resolve(r2));
  }
  getQueriesData(e2) {
    return this.#K.findAll(e2).map(({
      queryKey: e3,
      state: t2
    }) => [e3, t2.data]);
  }
  setQueryData(e2, t2, n2) {
    const r2 = this.defaultQueryOptions({
      queryKey: e2
    }), o2 = this.#K.get(r2.queryHash)?.state.data, i2 = (function(e3, t3) {
      return typeof e3 == "function" ? e3(t3) : e3;
    })(t2, o2);
    if (i2 !== void 0) return this.#K.build(this, r2).setData(i2, {
      ...n2,
      manual: !0
    });
  }
  setQueriesData(e2, t2, n2) {
    return $s.batch(() => this.#K.findAll(e2).map(({
      queryKey: e3
    }) => [e3, this.setQueryData(e3, t2, n2)]));
  }
  getQueryState(e2) {
    const t2 = this.defaultQueryOptions({
      queryKey: e2
    });
    return this.#K.get(t2.queryHash)?.state;
  }
  removeQueries(e2) {
    const t2 = this.#K;
    $s.batch(() => {
      t2.findAll(e2).forEach((e3) => {
        t2.remove(e3);
      });
    });
  }
  resetQueries(e2, t2) {
    const n2 = this.#K;
    return $s.batch(() => (n2.findAll(e2).forEach((e3) => {
      e3.reset();
    }), this.refetchQueries({
      type: "active",
      ...e2
    }, t2)));
  }
  cancelQueries(e2, t2 = {}) {
    const n2 = {
      revert: !0,
      ...t2
    }, r2 = $s.batch(() => this.#K.findAll(e2).map((e3) => e3.cancel(n2)));
    return Promise.all(r2).then(hs).catch(hs);
  }
  invalidateQueries(e2, t2 = {}) {
    return $s.batch(() => (this.#K.findAll(e2).forEach((e3) => {
      e3.invalidate();
    }), e2?.refetchType === "none" ? Promise.resolve() : this.refetchQueries({
      ...e2,
      type: e2?.refetchType ?? e2?.type ?? "active"
    }, t2)));
  }
  refetchQueries(e2, t2 = {}) {
    const n2 = {
      ...t2,
      cancelRefetch: t2.cancelRefetch ?? !0
    }, r2 = $s.batch(() => this.#K.findAll(e2).filter((e3) => !e3.isDisabled() && !e3.isStatic()).map(
      (e3) => {
        let t3 = e3.fetch(void 0, n2);
        return n2.throwOnError || (t3 = t3.catch(hs)), e3.state.fetchStatus === "paused" ? Promise.resolve() : t3;
      }
    ));
    return Promise.all(r2).then(hs);
  }
  fetchQuery(e2) {
    const t2 = this.defaultQueryOptions(e2);
    t2.retry === void 0 && (t2.retry = !1);
    const n2 = this.#K.build(this, t2);
    return n2.isStaleByTime(gs(t2.staleTime, n2)) ? n2.fetch(t2) : Promise.resolve(n2.state.data);
  }
  prefetchQuery(e2) {
    return this.fetchQuery(e2).then(hs).catch(hs);
  }
  fetchInfiniteQuery(e2) {
    return e2._type = "infinite", this.fetchQuery(e2);
  }
  prefetchInfiniteQuery(e2) {
    return this.fetchInfiniteQuery(e2).then(hs).catch(hs);
  }
  ensureInfiniteQueryData(e2) {
    return e2._type = "infinite", this.ensureQueryData(e2);
  }
  resumePausedMutations() {
    return Fs.isOnline() ? this.#z.resumePausedMutations() : Promise.resolve();
  }
  getQueryCache() {
    return this.#K;
  }
  getMutationCache() {
    return this.#z;
  }
  getDefaultOptions() {
    return this.#h;
  }
  setDefaultOptions(e2) {
    this.#h = e2;
  }
  setQueryDefaults(e2, t2) {
    this.#X.set(ws(e2), {
      queryKey: e2,
      defaultOptions: t2
    });
  }
  getQueryDefaults(e2) {
    const t2 = [...this.#X.values()], n2 = {};
    return t2.forEach((t3) => {
      xs(e2, t3.queryKey) && Object.assign(n2, t3.defaultOptions);
    }), n2;
  }
  setMutationDefaults(e2, t2) {
    this.#G.set(ws(e2), {
      mutationKey: e2,
      defaultOptions: t2
    });
  }
  getMutationDefaults(e2) {
    const t2 = [...this.#G.values()], n2 = {};
    return t2.forEach((t3) => {
      xs(e2, t3.mutationKey) && Object.assign(n2, t3.defaultOptions);
    }), n2;
  }
  defaultQueryOptions(e2) {
    if (e2._defaulted) return e2;
    const t2 = {
      ...this.#h.queries,
      ...this.getQueryDefaults(e2.queryKey),
      ...e2,
      _defaulted: !0
    };
    return t2.queryHash || (t2.queryHash = _s(t2.queryKey, t2)), t2.refetchOnReconnect === void 0 && (t2.refetchOnReconnect = t2.networkMode !== "always"), t2.throwOnError === void 0 && (t2.throwOnError = !!t2.suspense), !t2.networkMode && t2.persister && (t2.networkMode = "offlineFirst"), t2.queryFn === js && (t2.enabled = !1), t2;
  }
  defaultMutationOptions(e2) {
    return e2?._defaulted ? e2 : {
      ...this.#h.mutations,
      ...e2?.mutationKey && this.getMutationDefaults(e2.mutationKey),
      ...e2,
      _defaulted: !0
    };
  }
  clear() {
    this.#K.clear(), this.#z.clear();
  }
}({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 3e5,
      gcTime: 6e5
    }
  }
});
function rT({
  children: e2
}) {
  const {
    resolvedMode: t2
  } = (0, Re.useContext)(Uo) ?? fi;
  return (0, Me.jsx)(Or, {
    value: t2,
    children: e2
  });
}
function oT({
  children: e2,
  pageName: t2
}) {
  return (0, Re.useEffect)(() => {
    document.documentElement.setAttribute("data-theme", "claude");
  }, []), (0, Re.useEffect)(() => {
    Ne ??= Oe(0, ze).then((e3) => e3?.AnimatePresence !== void 0 && (De = e3, Le.forEach((e4) => e4()), Ie.forEach((t3) => t3(e3)), Ie.clear(), !0), () => !1);
  }, []), (0, Me.jsx)(u, {
    children: (0, Me.jsx)(ss, {
      growthbook: tT,
      children: (0, Me.jsx)(Yo, {
        initialTheme: "claude",
        children: (0, Me.jsx)(rT, {
          children: (0, Me.jsx)(uc, {
            client: nT,
            children: (0, Me.jsx)(KO, {
              children: (0, Me.jsx)(JO, {
                pageName: t2,
                children: e2
              })
            })
          })
        })
      })
    })
  });
}
var iT = ["api", "v1", "v2", "edge-api"];
function aT(e2) {
  return !!e2 && /^(?:session_|cse_)(?:staging_)?[A-Za-z0-9]{1,64}$/.test(e2);
}
function sT(e2) {
  for (const [, t2] of e2.matchAll(/(?:^|[^A-Za-z0-9])((?:session|cse)_[A-Za-z0-9_]*)/gi))
    if (!aT(t2)) return !0;
  return !1;
}
var cT = /^sha256_[0-9a-f]{64}$/;
function lT(e2) {
  let t2, n2 = !1;
  return () => (n2 || (t2 = e2(), n2 = !0), t2);
}
function uT(e2) {
  const t2 = e2.trim();
  return t2.length > 1 && !/\s/.test(t2) && (t2.startsWith("/") || t2.startsWith("\\") || t2.includes(
    "://"
  ));
}
function dT(e2) {
  if (e2.startsWith("__gb__")) return e2.slice(6);
  let t2 = 0;
  for (let n2 = 0; n2 < e2.length; n2++) t2 = (t2 << 5) - t2 + e2.charCodeAt(n2), t2 &= t2;
  return ((4294967295 & t2) >>> 0).toString();
}
new Set([
  "claudeai_safe_prompt_hashes",
  "claude_ai_email_prompt_id_prefill",
  "proj-chalk-telemetry",
  "api_enable_claude_code_policy_compliance_taints",
  "proj-chalk-k12-legal-links",
  "__gb__1589987686",
  "__gb__2258454377",
  "disable_destructive_mcp_tools_by_default",
  "sensitive_mcps_per_call_consent",
  "yukon_silver_tool_perms",
  "cai_peppy_flame",
  "cai_quizzical_parasol",
  "cai_spicy_crystal",
  "cai_iridescent_kettle",
  "cai_gentle_ocean",
  "cai_drifting_sunset",
  "cai_witty_canyon",
  "cai_ethereal_taco",
  "cai_giggly_meadow",
  "cai_tender_island",
  "claudeai_yukon_gold_tool_display",
  "claudeai_majordomo_config",
  "mcp_tool_approval_config",
  "sensitive_mcp_tools",
  "claude_ai_mcp_skip_schema_validation",
  "cai_dazzling_crystal",
  "cai_elegant_acorn",
  "cai_witty_moon",
  "cai_curious_puddle",
  "__gb__2521765008",
  "apps_mcp_apps_experimental_flags",
  "mcp_apps_frame_domains",
  "cai_clever_canyon",
  "cai_crystalline_cosmos",
  "cai_zesty_pretzel",
  "apps_redacted_strings_bulgogi",
  "apps_redacted_strings_cilantro",
  "apps_redacted_strings_cubeb",
  "apps_redacted_strings_damson_2",
  "apps_redacted_strings_fennel",
  "apps_redacted_strings_fenugreek",
  "apps_redacted_strings_glass",
  "apps_redacted_strings_greengage",
  "apps_redacted_strings_kunefeh",
  "apps_redacted_strings_parsley",
  "apps_redacted_strings_pitbull",
  "apps_redacted_strings_pomelo",
  "apps_redacted_strings_poppy",
  "apps_redacted_strings_saltmarsh",
  "apps_redacted_strings_scoville",
  "apps_redacted_strings_amber_lantern",
  "apps_redacted_strings_seltzer",
  "apps_redacted_strings_sesame",
  "apps_redacted_strings_shiso",
  "apps_redacted_strings_stevia",
  "apps_redacted_strings_sumac_2",
  "apps_redacted_strings_thicket",
  "apps_redacted_strings_workbench",
  "console_sampling_declaration",
  "cowork_bypass_permissions_mode",
  "cowork_auto_permission_mode",
  "ccr_auto_permission_mode",
  "ccr_mcp_permission_mode_override",
  "ccd_automode_required_models",
  "ccd_auto_default_mode",
  "ccr_auto_default_mode",
  "cai_quirky_globe",
  "ccr_plan_mode_enabled",
  "tengu_hollow_lantern",
  "cowork_auto_mode_include_allowed_write_mcp_web",
  "cowork_tamarin",
  "claudeai_permission_modes_managed_settings",
  "enforce_org_skill_disablement_main",
  "cowork_argonaut_org_policies_main",
  "ccd_deeplink_trusted_folder_skip_main",
  "cai_starry_orbit",
  "cai_rustling_quill",
  "cai_tender_kazoo",
  "cai_sparkling_fern",
  "__gb__2422324278",
  "claudeai_default_wiggle_egress_enabled",
  "claudeai_default_wiggle_egress_enabled_without_spotlight",
  "claudeai_default_wiggle_egress_hosts_template",
  "yukon_silver_egress_templates",
  "omelette_send_to_partner_ids",
  "cai_glistening_moon",
  "__gb__2111295379",
  "mcp_connector_directory_connect_intent_confirm",
  "cai_zany_coral",
  "cai_woolly_cake",
  "cai_calm_cocoa",
  "claude_ai_markdown_mermaid_render",
  "cai_snuggly_crayon",
  "claude_ai_age_verification_hoc_gate",
  "claude_ai_share_age_verification_disabled",
  "onboarding_age_verification",
  "ccr_per_message_attestation_web",
  "ccr_epitaxy_disable_signed_initialize",
  "trusted_device_self_attestation",
  "cowork_remote_device_revoked_reenroll",
  "cowork_device_attestation_header_send_disabled",
  "cai_elegant_rainbow",
  "cowork_safety_banners",
  "cowork_safety_flags_batch_main",
  "post_upgrade_activation_flow",
  "post_upgrade_activation_flow_max",
  "__gb__1924605711",
  "yukon_silver_cuttlefish_ditto_prompt",
  "yukon_silver_octopus_prompt",
  "claude_ai_experience",
  "wisteria",
  "connectors-directory-bff-migration",
  "mcp_server_spec_directory",
  "ccd_disable_feature_discovery",
  "claudified_skills_academy_video_src",
  "claudeai_allspice_main",
  "apatite_program_page_copy",
  "apatite_pricing_notice",
  "pebble_orchard_quill",
  "worn_elbow_cotton",
  "__gb__3060661201",
  "claude_ai_haystack_setup",
  "__gb__98499577",
  "__gb__1871704739",
  "__gb__2786516907",
  "__gb__508488964",
  "amber_tributary_siskin",
  "amber_tributary_bunting",
  "cai_abundant_waffle",
  "__gb__760609032",
  "cai_flickering_tide",
  "cai_toasty_kazoo"
].map(dT));
var fT = /* @__PURE__ */ new Set([
  "claude-code-marketplace",
  "claude-code-plugins",
  "claude-plugins-official",
  "anthropic-marketplace",
  "anthropic-plugins",
  "agent-skills",
  "life-sciences",
  "knowledge-work-plugins"
]), hT = /* @__PURE__ */ new Set([...fT, "first-party-plugins"]), pT = /* @__PURE__ */ new Set([...hT, "anthropic-plugin-directory"]), mT = (new Set([...fT].map((e2) => `anthropics/${e2}`)), (e2) => dT(
  "claude-plugin-telemetry-v1" + e2
)), gT = /* @__PURE__ */ new Set([
  "AskUserQuestion",
  "Bash",
  "BashOutput",
  "Edit",
  "ExitPlanMode",
  "Glob",
  "Grep",
  "JavaScript",
  "KillBash",
  "MultiEdit",
  "NotebookEdit",
  "Read",
  "REPL",
  "SendUserMessage",
  "Skill",
  "Task",
  "TaskCreate",
  "TaskGet",
  "TaskList",
  "TaskStop",
  "TaskUpdate",
  "Tmux",
  "TodoWrite",
  "ToolSearch",
  "WebFetch",
  "WebSearch",
  "Workflow",
  "Write",
  "unknown"
]), yT = /* @__PURE__ */ new Set([
  "app_bring_to_current_space",
  "request_full_control",
  "request_access",
  "request_teach_access"
]), vT = /* @__PURE__ */ new Set([
  "browser_batch",
  "click",
  "computer",
  "domain_transition",
  "execute_javascript",
  "file_upload",
  "find",
  "form_input",
  "get_page_text",
  "gif_creator",
  "javascript_tool",
  "list_connected_browsers",
  "navigate",
  "plan_approval",
  "read_console_messages",
  "read_network_requests",
  "read_page",
  "read_page_content",
  "remote_mcp",
  "resize_window",
  "select_browser",
  "shortcuts_execute",
  "shortcuts_list",
  "submit_credentials",
  "switch_browser",
  "tabs_close_mcp",
  "tabs_context_mcp",
  "tabs_create_mcp",
  "type",
  "unknown",
  "upload_image"
]);
function bT(e2, t2 = mT) {
  if (e2.startsWith("mcp__")) {
    const n3 = e2.split("__"), r2 = n3[1] ?? "", o2 = n3.slice(2).join("__");
    return `mcp__${t2(r2)}__${t2(o2)}`;
  }
  if (e2.startsWith("plugin-shim:")) {
    const n3 = e2.split(":"), r2 = n3[1] ?? "", o2 = n3[2] ?? "", i2 = n3.slice(3).join(":");
    return `plugin-shim:${t2(r2)}:${t2(o2)}:${t2(i2)}`;
  }
  if (e2.startsWith("webfetch:")) return `webfetch:${t2(e2.slice(9))}`;
  const n2 = e2.indexOf(":");
  if (n2 !== -1) {
    const r2 = e2.slice(0, n2), o2 = e2.slice(n2 + 1);
    return (r2 === "computer" ? yT : r2 === "browser" ? vT : void 0)?.has(o2) ? e2 : `${t2(r2)}:${t2(o2)}`;
  }
  return gT.has(e2) ? e2 : t2(e2);
}
var _T = /* @__PURE__ */ new Set([
  "limit",
  "offset",
  "page",
  "page_size",
  "page_token",
  "after_id",
  "per_page",
  "cursor",
  "sort_by",
  "sort_order",
  "order_by",
  "start_date",
  "end_date",
  "date",
  "target_date",
  "days",
  "metric",
  "type",
  "granularity",
  "severity",
  "bound_only",
  "thread_roots_only",
  "tab",
  "mode",
  "step",
  "cache_bust"
]), wT = /* @__PURE__ */ new Set([
  ..._T,
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id"
]);
function xT(e2, t2 = _T) {
  try {
    const n2 = new URL(e2), r2 = new URLSearchParams();
    for (const [e3, o2] of n2.searchParams) t2.has(e3.toLowerCase()) && r2.append(e3, o2);
    return n2.search = r2.toString(), n2.hash = "", n2.username = "", n2.password = "", n2.toString();
  } catch {
    const t3 = e2.search(/[?#]/);
    return t3 === -1 ? e2 : e2.slice(0, t3);
  }
}
function ET(e2, t2) {
  const n2 = /* @__PURE__ */ new WeakMap(), r2 = t2.scrubKey ?? t2.scrubString, o2 = (e3, t3) => {
    try {
      return r2(e3, t3);
    } catch {
      return "[scrub-error]";
    }
  }, i2 = t2.collapseTo ?? "[unsafe-record]", a2 = (e3, r3) => {
    if (typeof e3 == "string") return ((e4) => {
      try {
        return t2.scrubString(e4);
      } catch {
        return "[scrub-error]";
      }
    })(e3);
    if (typeof e3 != "object" || e3 === null) return e3;
    if (n2.has(e3)) return n2.get(e3);
    if (n2.set(e3, "[Circular]"), Array.isArray(e3)) {
      const t3 = e3.map((e4) => a2(e4, r3 + 1));
      return n2.set(e3, t3), t3;
    }
    const s2 = Object.keys(e3), c2 = /* @__PURE__ */ new Map();
    for (const t3 of s2) {
      const a3 = o2(t3, r3);
      if (a3 === null && r3 > 0) return n2.set(e3, i2), i2;
      c2.set(t3, a3 ?? i2);
    }
    const l2 = /* @__PURE__ */ Object.create(null), u2 = /* @__PURE__ */ new Map();
    for (const [n3, o3] of Object.entries(e3)) {
      let e4 = c2.get(n3) ?? n3;
      if (Object.hasOwn(l2, e4)) {
        const t3 = e4;
        let n4 = u2.get(t3) ?? 2;
        for (e4 = `${t3}[${n4}]`; Object.hasOwn(l2, e4); ) n4++, e4 = `${t3}[${n4}]`;
        u2.set(t3, n4 + 1);
      }
      try {
        t2.skipKeys?.has(n3) ? l2[e4] = o3 : t2.keyHandlers && Object.hasOwn(t2.keyHandlers, n3) ? l2[e4] = t2.keyHandlers[n3](o3, n3) : l2[e4] = a2(o3, r3 + 1);
      } catch {
        l2[e4] = "[scrub-error]";
      }
    }
    return n2.set(e3, l2), l2;
  };
  try {
    return a2(e2, 0);
  } catch {
    return "[scrub-error]";
  }
}
new RegExp(/[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){0,7}\.[A-Za-z][\w-]{0,62}/.source, "g");
var CT = String.raw`(?:\\?\/|%2f)`, ST = new RegExp(String.raw`(https?(?::|%3a)${CT}{2}|(?<!\w)wss?(?::|%3a)${CT}{2}|(?<![\w-])(?:https?|wss?)(?::|%3a)${CT}(?=[a-z0-9[])|(?<![\w-])(?:https?|wss?)(?::|%3a)(?=\/?[\\%&]))\S+`, "gi");
function RT(e2) {
  return e2.replace(ST, (e3, t2) => {
    let n2 = e3.length;
    for (; n2 > 0 && `)].,;:'"}`.includes(e3.charAt(n2 - 1)); ) n2--;
    let r2 = e3.slice(n2), o2 = e3.slice(0, n2);
    if (o2.includes("[") && !o2.includes("]")) {
      const e4 = r2.indexOf("]");
      e4 !== -1 && (o2 += r2.slice(0, e4 + 1), r2 = r2.slice(e4 + 1));
    }
    try {
      let e4 = o2;
      if (/[:a]$/i.test(t2)) return `<url>${r2}`;
      if (!/^[a-z]+:\/\//i.test(t2)) {
        const n4 = t2.slice(0, t2.search(/:|%3a/i)), i3 = o2.slice(t2.length), a2 = t2.includes("%") ? decodeURIComponent(i3) : i3;
        if (/@|%(?:25)*40|\\(?:u0040|x40)/i.test(a2) || /^[^/?#\\]*[^\x21-\x7e]/.test(a2))
          return `<url>${r2}`;
        e4 = `${n4}://${a2}`;
      }
      const n3 = new URL(e4);
      if (!n3.hostname) return `<url>${r2}`;
      const i2 = n3.port ? `:${n3.port}` : "";
      return `${n3.protocol}//${n3.hostname}${i2}/<path>${r2}`;
    } catch {
      return `<url>${r2}`;
    }
  });
}
var kT = "(?:password|passwd|pwd|pass[-_]?phrase|secret|token|credential|auth|api[-_]?key|api[-_]?token|access[-_]?key|access[-_]?token|refresh[-_]?token|id[-_]?token|client[-_]?secret|private[-_]?key|session[-_]?(?:key|token|id)(?:[-_]?v\\d+)?|sessid|jsessionid|phpsessid|connect\\.sid|aws[-_]?secret[-_]?access[-_]?key)", AT = `-{1,2}(?:[A-Za-z0-9]+[-_])*${kT}`, PT = (e2) => `(?!(?:<(?:token|redacted|jwt|blob)>|(?:sk-|bedrock-api-key-)?\\[redacted(?:-[a-z-]+)?\\])(?=${e2}))`, OT = "\u2026<truncated>(?=[\\r\\n]|$)", TT = PT(`$|['"\\s]|\\\\["']|\\\\(?=\\s)|${OT}`), jT = (e2, t2) => {
  const n2 = `(${((e3, t3) => t3 ? `(?:\\\\\\\\)*\\\\${e3}` : `${e3}`)(e2, t2)})`, r2 = t2 ? `(?:[^${e2}\\\\\\n\\r]|\\\\[^"'\\n\\r]|\\\\$)*` : `[^${e2}\\n\\r]*`;
  return n2 + PT(`$|[${e2}\\n\\r]|${OT}` + (t2 ? `|\\\\(?=[\\n\\r])|(?:\\\\\\\\)*\\\\[${e2}${e2 === '"' ? "'" : '"'}]` : "")) + r2;
}, MT = `(?:${jT('"', !1)}|${jT("'", !1)}|${jT('"', !0)}|${jT("'", !0)}|${TT}(?!${OT})(?!\\\\+["'])(?![{\\[]\\\\+["'])(?:[^\\s'"\\\\]|\\\\[^\\s\\n\\r"']|\\\\$)+)`, DT = (...e2) => e2.slice(1, -2).filter((e3) => typeof e3 == "string").join("") + "<redacted>", NT = [
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer <token>"],
  [/(:\s*)Basic\s+[A-Za-z0-9+/=]{8,}/gi, "$1Basic <token>"],
  [/\bsk-ant-[A-Za-z0-9._-]{8,}/g, "<token>"],
  [/\b[sr]k[-_][A-Za-z0-9_-]{20,}/g, "<token>"],
  [/\bAKIA[0-9A-Z]{16}\b/gi, "<token>"],
  [/\bASIA[0-9A-Z]{16}\b/gi, "<token>"],
  [/\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/gi, "<token>"],
  [/\bgh[opusr]_[A-Za-z0-9]{36,}/g, "<token>"],
  [/\bgithub_pat_[A-Za-z0-9_]{22,}/g, "<token>"],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}/g, "<token>"],
  [/\bey[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, "<jwt>"],
  [new RegExp(`(?<![A-Za-z0-9])(${kT})((?:(?:\\\\\\\\)*\\\\["']|['"])?\\s*(?:[:=][:=>~|]*(?![:=>~|]))\\s*)${MT}`, "gi"), DT],
  [new RegExp(`(?<![\\w-])(${AT})((?:\\s+|\\s*=\\s*))${MT}`, "gi"), DT],
  [/(?<![A-Za-z0-9+/_-])[A-Za-z0-9+/]{40,}={0,2}(?![A-Za-z0-9+/_-])/g, "<blob>"],
  [/(?<![A-Za-z0-9+_-])[A-Za-z0-9+_-]{40,}={0,2}(?![A-Za-z0-9+_-])/g, "<blob>"]
];
function LT(e2) {
  let t2 = e2;
  for (const [n2, r2] of NT) t2 = t2.replace(n2, r2);
  return t2;
}
var IT = /[/\\.]/;
function $T(e2, t2) {
  return IT.test(e2) || t2.appPath && e2.includes(t2.appPath) || t2.homedir && e2.includes(t2.homedir) ? (function(e3, t3) {
    let n2, r2 = [], o2 = [];
    const i2 = (e4, t4) => {
      if (e4 !== n2) {
        r2 = [], o2 = [];
        const t5 = /(https?:\/\/)[^\s'",;|()]*/gi;
        for (let n3; (n3 = t5.exec(e4)) !== null; ) r2.push(n3.index + n3[1].length), o2.push(n3.index + n3[0].length);
      }
      if (n2 = e4, r2.length === 0) return !1;
      let i3 = 0, a3 = r2.length;
      for (; i3 < a3; ) {
        const e5 = i3 + a3 >> 1;
        r2[e5] <= t4 ? i3 = e5 + 1 : a3 = e5;
      }
      return i3 > 0 && t4 <= o2[i3 - 1];
    };
    let a2 = e3;
    return t3.appPath && (a2 = a2.replaceAll(t3.appPath, "app://")), t3.homedir && (a2 = a2.replaceAll(t3.homedir, "<home>")), a2 = a2.replace(/(?<![/\\])([/\\]+(?:Users|home)[/\\]+)[^/\\\n]+/gi, (e4, t4, n3, r3) => i2(
      r3,
      n3
    ) ? e4 : `${t4}<user>`).replace(
      /(\/(?:Volumes|mnt|media)\/)[^/\n]+/g,
      (e4, t4, n3, r3) => i2(r3, n3) ? e4 : `${t4}<vol>`
    ).replace(
      /((?:\/etc\/profiles|\/nix\/var\/nix\/profiles)\/per-user\/)[^/\n]+/g,
      (e4, t4, n3, r3) => i2(
        r3,
        n3
      ) ? e4 : `${t4}<user>`
    ).replace(
      /(\/Library\/Managed Preferences\/)(?![^/\n"]*\.plist)[^/\n"]+(?=\/)/g,
      "$1<user>"
    ), a2.replace(/\b([A-Za-z]):([\\/])/g, "<drv>:$2").replace(
      /\\\\[^\\]+\\[^\\\s'",:()]+/g,
      "<unc>"
    ).replace(/([\\/]\.wvm-tmp-)[A-Za-z0-9]{6}\b/g, "$1<rand>").replace(
      /\.zst\.[0-9a-f]{12}\.partial\b/g,
      ".zst.<sha>.partial"
    ).replace(
      /\bdownload\.([a-z0-9_-]{1,32}\.)?[0-9a-f]{12}\.zst\.partial\b/g,
      "download.$1<sha>.zst.partial"
    ).replace(
      /\.partial-[0-9a-f]{16,64}-\d{1,7}-\d{1,6}\b/g,
      ".partial-<sha>"
    ).replace(
      /([\\/]\.place-[A-Za-z0-9._-]{1,255})-\d{1,7}-\d{1,6}\b/g,
      "$1-<pid>"
    );
  })(e2, t2) : e2;
}
Object.freeze({
  attribute: () => null,
  clear: () => {
  },
  pruneEndedBefore: () => {
  },
  disconnect: () => {
  }
});
var FT = /* @__PURE__ */ new Set([
  "code_transcript_renderer_warm_pass_failed",
  "security_settings_ghe_install_host_invalid",
  "security_settings_sso_authorize_url_invalid",
  "security_suspended_manage_url_unavailable",
  "transcript_segment_finish_group_rejected"
]), VT = "[redacted-third-party]", zT = "{id}", tj = /* @__PURE__ */ new Set(["/desktop/" + zT, "/desktop/connected/" + zT]), ij = "data-perf-region", aj = [
  "sidebar",
  "sidebar_projects",
  "sidebar_pinned",
  "sidebar_recents",
  "main",
  "transcript",
  "composer",
  "header",
  "side_pane",
  "settings_nav",
  "settings_panel"
], sj = (new Set(aj), /* @__PURE__ */ new Set([
  "chat-input",
  "chat-input-send",
  "chat-input-stop",
  "chat-input-attach",
  "static-composer-input",
  "code-prompt-input",
  "code-prompt-send",
  "code-prompt-stop",
  "sidebar",
  "sidebar-compact-trigger",
  "sidebar-projects",
  "sidebar-pinned",
  "sidebar-recents",
  "virtual-message-list",
  "epitaxy-virtual-transcript",
  "chat-stale-nav-frame",
  "chat-stale-nav-body",
  "user-message",
  "chat-column",
  "chat-extra-space",
  "last-message-sentinel",
  "transcript-list",
  "transcript-row",
  "transcript-sizer",
  "transcript-spacer",
  "transcript-trailing",
  "transcript-end",
  "transcript-bottom-fade",
  "jump-to-latest",
  "tool-status-pill",
  "tool-status-spark",
  "tool-status-caret",
  "model-selector-dropdown",
  "model-selector-option",
  "model-selector-more-models",
  "thinking-mode-toggle",
  "add-menu-upload-file",
  "add-menu-screenshot",
  "add-menu-project",
  "add-menu-github",
  "add-menu-skills",
  "add-menu-connectors",
  "add-menu-plugins",
  "add-menu-research",
  "add-menu-web-search",
  "action-bar-copy",
  "action-bar-retry",
  "action-bar-thumbs-up",
  "action-bar-thumbs-down",
  "action-bar-previous-version",
  "action-bar-next-version",
  "user-message-edit",
  "user-message-copy",
  "user-message-retry",
  "user-message-rewind",
  "user-message-previous-version",
  "user-message-next-version",
  "failed-send-retry",
  "failed-send-discard",
  "file-thumbnail",
  "chat-title-split",
  "delete-chat-trigger",
  "user-menu-button",
  "user-menu-settings",
  "user-menu-language",
  "consent-accept",
  "consent-reject",
  "consent-customize",
  "email",
  "code",
  "continue",
  "enter-code",
  "open-email",
  "login-with-google",
  "login-with-apple",
  "add-funds-button",
  "get-api-key-button",
  "claim-credit-button",
  "credit-details-button",
  "usage-credits-switch",
  "extra-usage-switch",
  "usage-billing-link",
  "overview-tab-strip",
  "overview-greeting",
  "overview-thread-row",
  "overview-pr-row",
  "overview-library-row",
  "overview-library-card",
  "overview-library-folder-card",
  "rail-composer-dock",
  "assistant-message",
  "message-actions",
  "growth-inline-line",
  "artifact-card-open",
  "file-card-open",
  "files-panel-card-open",
  "frame-card-open",
  "other-card-open",
  "collapsed-steps-toggle",
  "timeline-text-toggle",
  "tool-row-header",
  "tool-row-caret",
  "tool-image-thumbnail",
  "tool-cell-row"
])), cj = /^[a-z][a-z_-]{0,30}[a-z]$/;
Object.freeze(Object.fromEntries(aj.map((e2) => [e2, Object.freeze({
  [ij]: e2
})])));
var lj = "::shadow ", uj = /* @__PURE__ */ new Set([
  "data-dd-action-name",
  "data-testid",
  "data-test",
  "data-qa",
  "data-cy",
  "data-test-id",
  "data-qa-id",
  "data-testing",
  "data-component",
  "data-element",
  "data-source-file"
]), dj = "[A-Za-z][A-Za-z0-9-]*", fj = String.raw`(?:[A-Za-z0-9_-]|[^\x00-\x7f]|\\[^])+`, hj = new RegExp(`^${dj}$`), pj = new RegExp(`^${dj}:nth-of-type\\([0-9]{1,6}\\)$`), mj = new RegExp(`^(${dj})\\.${fj}$`), gj = new RegExp(`^#${fj}$`), yj = new RegExp(String.raw`^(${dj})\[([a-z][a-z-]*)(?:="((?:[^"\\]|\\[^])*)")?]$`);
function vj(e2) {
  if (e2 === "*" || e2 === "[id]" || hj.test(e2) || pj.test(e2)) return e2;
  if (gj.test(e2)) return "[id]";
  const t2 = mj.exec(e2);
  if (t2) return t2[1];
  const n2 = yj.exec(e2);
  if (n2) {
    const [, t3, o2, i2] = n2;
    return uj.has(o2) ? o2 === "data-testid" && i2 !== void 0 && (r2 = i2, sj.has(r2) && cj.test(r2)) ? e2 : `${t3}[${o2}]` : t3;
  }
  var r2;
  return "*";
}
function bj(e2) {
  return e2 === "" ? e2 : e2.split(lj).map((e3) => (function(e4) {
    const t2 = [];
    let n2 = 0;
    for (let r2 = 0; r2 < e4.length; r2++) {
      const o2 = e4[r2];
      o2 === "\\" ? r2 += 1 : o2 === ">" && (t2.push(e4.slice(n2, r2)), n2 = r2 + 1);
    }
    return t2.push(e4.slice(n2)), t2;
  })(e3).map(vj).join(">")).join(lj);
}
var _j = "_o11y_view_url", wj = "claudeusercontent.com", xj = ["claude.ai", "claude.com", "anthropic.com", "ant.dev", wj, "localhost", "127.0.0.1"];
function Ej(e2, t2) {
  return e2 === t2 || e2.endsWith(`.${t2}`);
}
var Cj = /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g;
function Sj(e2) {
  try {
    const t2 = new URL(e2).hostname;
    return xj.some((e3) => Ej(t2, e3));
  } catch {
    return !1;
  }
}
function Rj(e2) {
  try {
    return new URL(e2).protocol === "javascript:";
  } catch {
    return !1;
  }
}
var kj = {
  appPath: "\0",
  homedir: "\0"
}, Aj = /* @__PURE__ */ new Map(), Pj = 0;
function Oj(e2) {
  Pj !== 0 && (Aj.clear(), Pj = 0);
  const t2 = Aj.get(e2);
  if (t2 !== void 0) return t2;
  const n2 = (function(e3) {
    const t3 = rM(nM(Zj(Xj(e3))));
    return uT(t3) ? Bj(t3.trim()) : Vj(t3);
  })(e2);
  return e2.length <= 1024 && (Aj.size >= 512 && Aj.clear(), Aj.set(e2, n2)), n2;
}
var Tj = /[%@]|&(?:#|commat|period)/i, jj = lT(() => new RegExp(
  "[\\p{L}\\p{M}\\p{N}._%+<>-]{1,64}(?:@|%40|%(?=<blob>[\\p{L}\\p{M}\\p{N}_<>-]{0,62}\\.))(?!\\d{1,3}x\\.(?:png|jpe?g|webp|gif|svg|avif)(?![\\p{L}\\p{M}\\p{N}_.-]))(?:(?:[\\p{L}\\p{M}\\p{N}_<>-]{1,63}\\.){1,8}\\p{L}[\\p{L}\\p{M}\\p{N}_<>-]{0,62}|(?:[\\p{L}\\p{M}\\p{N}_<>-]{1,63}\\.){0,8}[\\p{L}\\p{M}\\p{N}_<>-]{0,62}<(?:blob|token|jwt|redacted)>)",
  "gu"
));
function Mj(e2) {
  return Tj.test(e2) ? e2.split("/").map((e3) => Ij(e3) ? "<email>" : e3).join("/") : e2;
}
var Dj = lT(
  () => /(?:&(?:#0*(?:64|46)|#[xX]0*(?:40|2[eE])|commat|period);|[\u3002\uff0e\uff61](?=[A-Za-z0-9])|[\p{L}\p{M}\p{N}\p{Cf}._%+<>@'\u2019!#$&*^`{|}~-])+/gu
), Nj = lT(() => /[^\p{L}\p{M}\p{N}._<>@-]+/gu);
function Lj(e2) {
  return e2.includes("@") || e2.includes("%40") || e2.includes("%<") ? e2.replace(jj(), "<email>") : e2;
}
function Ij(e2) {
  if (Lj(e2) !== e2) return !0;
  const t2 = Ju(e2);
  if (t2 !== e2 && Lj(t2) !== t2) return !0;
  const n2 = t2.replace(Nj(), "");
  if (n2 !== t2 && Lj(n2) !== n2) return !0;
  const r2 = t2.replace(/&(?:#0*64(?!\d)|#x0*40(?![\da-f])|commat(?![a-z]));?/gi, "@").replace(
    /&(?:#0*46(?!\d)|#x0*2e(?![\da-f])|period(?![a-z]));?|[\u3002\uff0e\uff61](?=[a-z0-9])/gi,
    "."
  );
  return r2 !== t2 && Ij(r2);
}
function $j(e2) {
  return Tj.test(e2) ? e2.replace(Dj(), (e3) => Tj.test(e3) && Ij(e3) ? "<email>" : e3) : e2;
}
function Fj(e2) {
  return Tj.test(e2) && Ij(e2) ? e2.slice(0, e2.indexOf(":") + 1) + "//<email>" : e2;
}
function Vj(e2) {
  return $j(LT(RT($T(e2, kj))));
}
function zj(e2) {
  return e2.split("/").map((e3) => {
    if (Ij(e3)) return "<email>";
    const t2 = e3.replace(Cj, "{id}"), n2 = Ju(t2.replaceAll("{id}", ""));
    if (!n2) return t2;
    if (Ij(n2)) return "<email>";
    if (n2.length >= 20 && /\d/.test(n2)) return "{id}";
    const r2 = t2.replace(/\d{4,}(?=(?:\{id\}|[_-])*$)/, "{id}");
    return r2 !== t2 ? r2 : /\d{4,}[_-]*$/.test(n2) ? "{id}" : t2;
  }).join("/");
}
function Bj(e2) {
  if (e2.startsWith("\\")) {
    const t2 = $T(e2, kj).replace(/\\/g, "/");
    if (t2.startsWith("<")) {
      const e3 = t2.indexOf("/");
      return e3 === -1 ? $j(LT(t2)) : $j(LT(t2.slice(0, e3))) + Bj(t2.slice(e3));
    }
    return Bj(t2);
  }
  if (e2.startsWith("//")) {
    const t2 = xT(RT($T(e2, kj))), n2 = rd(t2);
    return n2 !== t2 ? $j(zj(LT(n2))) : Vj("https:" + t2);
  }
  if (e2.startsWith("/")) {
    const t2 = xT(RT($T(e2, kj))), n2 = cd(t2);
    return $j(zj(LT(typeof n2 == "string" ? n2 : t2)));
  }
  return /^(?:https?|wss?):\/\//i.test(e2) ? Vj(e2) : (function(e3) {
    if (Rj(e3)) return "[redacted-third-party]";
    let t2 = null;
    try {
      t2 = new URL(e3);
    } catch {
    }
    if (t2 === null) return "[redacted-third-party]";
    if (!t2.hostname) return t2.protocol === "file:" ? "file://" + Bj(t2.pathname) : Vj(e3);
    if (!Sj(e3)) return "[redacted-third-party]";
    try {
      const t3 = xT(e3), n2 = cd(t3), r2 = new URL(typeof n2 == "string" ? n2 : t3), o2 = r2.origin;
      return Fj(LT(o2 === "null" ? `${r2.protocol}//${r2.host}` : o2)) + $j(zj(LT(RT($T(r2.pathname, kj)))));
    } catch {
      return "[redacted-third-party]";
    }
  })(e2);
}
var Uj = [
  "billing_details",
  "customer_details",
  "shipping_details",
  "billing_address",
  "address",
  "payment_method",
  "receipt_email",
  "shipping",
  "line1",
  "line2",
  "city",
  "state",
  "region",
  "postal_code",
  "postalCode",
  "tax_id"
], Hj = new RegExp(String.raw`(\\?)"(?:${Uj.join("|")})\1"\s*:\s*`, "g"), Wj = "] data is undefined", Kj = "Missing queryFn: '";
function Xj(e2) {
  const t2 = e2.lastIndexOf(Wj), n2 = e2.indexOf("["), r2 = e2.indexOf(Kj), o2 = n2 !== -1 && n2 < t2, i2 = r2 !== -1 && r2 < t2;
  if (!o2 && !i2) return eM(e2);
  const a2 = Math.min(o2 ? n2 : t2, i2 ? r2 + 18 : t2), s2 = i2 ? Jj(e2, t2) : t2 + 19;
  return eM(`${e2.slice(0, a2)}[query key] data is undefined${e2.slice(s2)}`);
}
var Gj = 'model "', qj = '" is not selectable';
function Zj(e2) {
  const t2 = e2.lastIndexOf(qj), n2 = t2 === -1 ? -1 : e2.indexOf(Gj);
  return n2 !== -1 && n2 + 7 <= t2 ? `${e2.slice(0, n2 + 7)}[model]${e2.slice(t2)}` : e2;
}
var Yj = /\n[ \t]+at /y;
function Qj(e2, t2) {
  return Yj.lastIndex = t2, Yj.test(e2);
}
function Jj(e2, t2) {
  let n2 = e2.indexOf(`
`, t2);
  for (; n2 !== -1 && !Qj(e2, n2); ) n2 = e2.indexOf(`
`, n2 + 1);
  return n2 === -1 ? e2.length : n2;
}
function eM(e2) {
  let t2 = "", n2 = 0;
  for (let r2 = e2.indexOf(Kj); r2 !== -1; r2 = e2.indexOf(Kj, n2)) {
    const o2 = r2 + 18;
    t2 += `${e2.slice(n2, o2)}[query key]'`, n2 = Jj(e2, o2);
  }
  return n2 === 0 ? e2 : t2 + e2.slice(n2);
}
var tM = "LocalFileAccessError: ";
function nM(e2) {
  let t2 = "", n2 = 0;
  for (let r2 = e2.indexOf(tM); r2 !== -1; r2 = e2.indexOf(tM, n2)) {
    const o2 = r2 + 22, i2 = /^\[[A-Z_]+\]/.exec(e2.slice(o2, o2 + 64))?.[0] ?? "";
    t2 += e2.slice(n2, o2) + i2, n2 = Jj(e2, o2);
  }
  return n2 === 0 ? e2 : t2 + e2.slice(n2);
}
function rM(e2) {
  if (!Uj.some((t3) => e2.includes(t3))) return e2;
  let t2 = "", n2 = 0;
  Hj.lastIndex = 0;
  for (let r2 = Hj.exec(e2); r2 !== null; r2 = Hj.exec(e2)) {
    const o2 = r2.index + r2[0].length, i2 = r2[1] === "\\" ? '\\"' : '"', a2 = oM(e2, o2, i2);
    a2 !== void 0 && (t2 += e2.slice(n2, o2) + i2 + "<redacted>" + i2, n2 = a2, Hj.lastIndex = a2);
  }
  return n2 === 0 ? e2 : t2 + e2.slice(n2);
}
function oM(e2, t2, n2) {
  const r2 = n2.length === 2, o2 = (t3) => {
    let o3 = 0;
    r2 ? e2.startsWith("\\\\", t3) && (o3 = e2.startsWith(n2, t3 + 2) || e2.startsWith("\\\\", t3 + 2) ? 4 : 3) : o3 = e2[t3] === "\\" ? 2 : 0;
    for (let n3 = 1; n3 < o3; n3++)
      if (e2[t3 + n3] === `
`) return n3;
    return o3;
  };
  let i2 = t2;
  if (e2.startsWith(n2, t2)) {
    for (i2 += n2.length; i2 < e2.length; ) {
      if (e2[i2] === `
` && Qj(e2, i2)) return i2;
      const t3 = o2(i2);
      if (t3 > 0) i2 += t3;
      else {
        if (e2.startsWith(n2, i2)) return i2 + n2.length;
        i2++;
      }
    }
    return e2.length;
  }
  if (e2[t2] !== "{" && e2[t2] !== "[") return;
  let a2 = 0, s2 = !1;
  for (; i2 < e2.length; ) {
    const t3 = e2[i2];
    if (t3 === `
` && Qj(e2, i2)) return i2;
    const r3 = s2 ? o2(i2) : 0;
    if (r3 > 0) i2 += r3;
    else if (e2.startsWith(n2, i2)) s2 = !s2, i2 += n2.length;
    else {
      if (!s2) {
        if (t3 === "{" || t3 === "[") a2++;
        else if ((t3 === "}" || t3 === "]") && (a2--, a2 === 0)) return i2 + 1;
      }
      i2++;
    }
  }
  return e2.length;
}
var lM = null, fM = /[A-Za-z0-9_-]{22,}/g, hM = [Cj, /\d{4,}(?=\/|$)/g, fM], pM = /^(?:(?:(?:staging|preview)\.)?claude\.(?:ai|com)|assets\.claude\.ai|assets-proxy\.anthropic\.com|localhost|127\.0\.0\.1)$/, mM = /^((?:\/claude-ai(?:\/staging)?\/v\d+)?\/assets\/v\d+\/)([A-Za-z0-9._-]+)-[A-Za-z0-9_-]{8}(\.[A-Za-z0-9]{1,8})$/;
function gM(e2, t2) {
  const n2 = pM.test(t2) ? mM.exec(e2) : null;
  if (!n2) return e2.replace(fM, "{id}");
  const [, r2, o2, i2] = n2;
  return o2.replace(fM, "{id}") === o2 ? e2 : `${r2}{id}${i2}`;
}
var yM = [{
  prefix: ["referral"]
}, {
  prefix: ["cowork-artifact"]
}, {
  prefix: ["cowork"],
  only: sT
}, {
  prefix: ["local_sessions"],
  only: sT
}, {
  prefix: ["cowork_sessions"],
  only: sT
}, {
  prefix: ["v1", "code", "sessions"],
  only: sT
}, {
  prefix: ["v1", "sessions"],
  only: sT
}, {
  prefix: ["artifact"]
}, {
  prefix: ["scheduled-task"]
}, {
  prefix: ["routines"]
}, {
  prefix: ["directory"],
  statics: /* @__PURE__ */ new Set([
    "all",
    "bundles",
    "community",
    "connectors",
    "custom",
    "desktop-extensions",
    "featured",
    "in-chat-ui",
    "plugins",
    "skills",
    "trending",
    "verified"
  ])
}, {
  prefix: ["code"],
  statics: /* @__PURE__ */ new Set([
    "agents",
    "artifact",
    "artifacts",
    "chat",
    "claim-credit",
    "customize",
    "disabled",
    "enroll",
    "environments",
    "family",
    "hub",
    "memory",
    "mobile",
    "new",
    "onboarding",
    "project",
    "projects",
    "remote-control",
    "review",
    "routines",
    "scheduled",
    "search",
    "security",
    "sessions",
    "settings",
    "share",
    "skills",
    "status",
    "courses",
    "setup",
    "tutorials",
    "use-cases",
    "welcome"
  ]),
  grandStatics: /* @__PURE__ */ new Set(["browse", "environments", "new", "wizard"])
}, {
  prefix: ["customize"],
  statics: /* @__PURE__ */ new Set(["connectors", "memory", "plugins", "skills"]),
  grandStatics: /* @__PURE__ */ new Set(["directory", "discover", "new"])
}, {
  prefix: ["claude-code-desktop"]
}, {
  prefix: ["epitaxy"],
  statics: /* @__PURE__ */ new Set([
    "apps",
    "artifact",
    "claim-credit",
    "dev",
    "dispatch",
    "mobile",
    "project",
    "projects",
    "scheduled",
    "search",
    "sessions"
  ]),
  grandStatics: /* @__PURE__ */ new Set(["browse", "new"])
}, {
  prefix: ["settings", "desktop", "extensions"],
  statics: /* @__PURE__ */ new Set(["advanced", "manage-directory"])
}, {
  prefix: ["settings", "connectors"]
}, {
  prefix: ["admin-settings", "connectors", "submissions"],
  statics: /* @__PURE__ */ new Set(["new"])
}, {
  prefix: ["admin-settings", "directory", "submissions"],
  statics: /* @__PURE__ */ new Set(["new", "plugins"]),
  grandStatics: /* @__PURE__ */ new Set(["new"])
}, {
  prefix: ["admin-settings", "claude-tag", "connectors"],
  statics: /* @__PURE__ */ new Set(["github"])
}, {
  prefix: ["api", "organizations", "{id}", "directory", "mcp-servers", "by-slug"]
}, {
  prefix: ["claude-in-slack"]
}, {
  prefix: ["workflow"]
}, {
  prefix: ["claude-code", "onboard"]
}, {
  prefix: ["interviewer"]
}, {
  prefix: ["anthropic-interviewer"]
}, {
  prefix: ["mobile", "anthropic-interviewer"]
}, {
  prefix: ["api", "organizations", "{id}", "interviews"]
}, {
  prefix: ["org", "{id}", "directory"]
}, {
  prefix: ["api", "organizations", "{id}", "plugins", "by-name"]
}, {
  prefix: ["api", "organizations", "{id}", "marketplaces", "{id}", "plugins"],
  statics: /* @__PURE__ */ new Set(["account-list-plugins", "account-upload", "admin-list", "list-plugins"])
}, {
  prefix: ["api", "organizations", "{id}", "plugins", "{id}", "cli"]
}, {
  prefix: ["api", "claude_code", "organizations", "{id}", "plugins"],
  statics: /* @__PURE__ */ new Set(["marketplaces"])
}, {
  prefix: ["v1", "code", "slack", "channels"],
  statics: /* @__PURE__ */ new Set(["join", "preview"])
}, {
  prefix: ["v1", "code", "memory", "slack"]
}, {
  prefix: ["api", "claude_code", "onboarding"]
}, {
  prefix: ["api", "billing", "promotion"]
}, {
  prefix: ["api", "organizations", "{id}", "mcp", "remote_servers", "{id}", "tool_policies"]
}, {
  prefix: ["api", "organizations", "{id}", "sync", "github", "repo"]
}, {
  prefix: ["api", "github", "organizations", "{id}", "github"]
}, {
  prefix: ["api", "organizations", "{id}", "code", "repos"],
  statics: /* @__PURE__ */ new Set(["all", "resync", "search"])
}, {
  prefix: ["api", "oauth", "organizations", "{id}", "services"]
}, {
  prefix: ["api", "organizations", "{id}", "sync", "mcp", "outline", "document"]
}, {
  prefix: ["api", "dxt", "extensions"]
}, {
  prefix: ["api", "organizations", "{id}", "dxt"],
  statics: /* @__PURE__ */ new Set([
    "admin",
    "allowlist",
    "blocklist",
    "can_install",
    "extensions",
    "installable_extensions",
    "upload"
  ]),
  grandStatics: /* @__PURE__ */ new Set(["blocklist", "upload"])
}, ...["artifact", "artifact_version", "published_artifact", "wiggle_artifact", "{id}"].map((e2) => ({
  prefix: ["api", "organizations", "{id}", "artifacts", e2, "{id}", "storage"]
})), {
  prefix: ["v1", "code", "channels", "{id}", "messages", "{id}", "actions"]
}, {
  prefix: ["v1", "code", "channels", "{id}", "messages", "{id}", "reactions"]
}, {
  prefix: ["v1", "code", "tasks"]
}, {
  prefix: ["v1", "code", "{id}", "channels", "{id}", "tasks"]
}];
function vM(e2, t2 = nd) {
  const n2 = [];
  for (; ; ) {
    const r2 = t2.find((t3) => t3.every((t4, r3) => e2[n2.length + r3] === t4));
    if (r2 === void 0) return n2;
    n2.push(...r2);
  }
}
var bM = /* @__PURE__ */ new Set(["{id}", "local_{id}", "session_{id}", "cse_{id}", "draft_{id}"]);
function _M(e2) {
  return bM.has(e2);
}
var wM = /* @__PURE__ */ new Set([
  "$",
  "$artifactUuid",
  "$code",
  "$connectorId",
  "$extensionId",
  "$id",
  "$interviewType",
  "$panelId",
  "$projectId",
  "$sessionId",
  "$shareId",
  "$shortCode",
  "$slug",
  "$taskId",
  "$team",
  "$team_id",
  "$triggerId",
  "$uri"
]);
new Set(iT);
function xM(e2, t2) {
  const n2 = e2.split("/").filter(Boolean);
  let r2 = !0;
  const o2 = [];
  for (const a2 of n2) {
    const e3 = Ju(a2).split(/[/\\]/).filter(Boolean);
    e3.length !== 1 && (r2 = !1);
    for (const t3 of e3) o2.push(t3.toLowerCase());
  }
  const i2 = vM(o2);
  for (const a2 of yM) {
    const e3 = [...i2, ...a2.prefix];
    if (o2.length <= e3.length || !e3.every((e4, t3) => {
      return n3 = e4, r3 = o2[t3], n3 === "{id}" || r3 === n3;
      var n3, r3;
    })) continue;
    const s2 = o2.slice(e3.length), c2 = n2.slice(e3.length), {
      only: l2
    } = a2;
    if (l2 !== void 0) {
      const t3 = s2.map((e4) => !_M(e4) && l2(e4));
      if (!t3.includes(!0)) continue;
      const n3 = r2 ? c2.map((e4, n4) => t3[n4] ? "{id}" : e4) : ["{id}"];
      return "/" + [...e3, ...n3].join("/");
    }
    const u2 = (e4) => _M(s2[e4]) || t2?.keepRedactedMarker === !0 && s2[e4] === ":redacted" ? s2[e4] : t2?.allowParams === !0 && r2 && wM.has(c2[e4]) ? c2[e4] : null, d2 = [], f2 = u2(0);
    if (f2 !== null) d2.push(f2);
    else if (a2.statics?.has(s2[0])) {
      if (d2.push(s2[0]), s2.length > 1) {
        const e4 = u2(1), t3 = e4 ?? (a2.grandStatics?.has(s2[1]) ? s2[1] : "{id}");
        d2.push(t3), s2.length > 2 && e4 === null && t3 !== "{id}" && d2.push("{id}");
      }
    } else d2.push("{id}");
    return "/" + [...e3, ...d2].join("/");
  }
  return e2;
}
var EM = `/(?:${iT.join("|")})(?=[/\\s?#'"\`()<>[\\]{},;:.!\\\\]|$)`, CM = (new RegExp(EM, "i"), "(?:(?:[a-z][a-z0-9+.-]*:)?//[^\\s/?#'\"`()<>[\\]{}]+|[a-z0-9-]+(?:(?:\\.[a-z0-9-]+)+(?::\\d+)?|:\\d+))"), SM = "\\1(?![\\p{L}\\p{N}_%])";
lT(() => new RegExp(`(\\\\?["'\`])(${CM})?(${EM}(?:(?!${SM})[^\\n]){0,256})${SM}|(?<![\\w%.~/\\\\+-])(${CM})?(${EM}\\S*)`, "giu"));
var RM = /* @__PURE__ */ new Set([
  "admin-settings",
  "age-verification",
  "analytics",
  "analytics-shared",
  "anthropic-interviewer",
  "appeal-status",
  "arborio",
  "artifact",
  "artifacts",
  "ask-your-org",
  "aws_marketplace",
  "build-info",
  "buying-specialist",
  "callback",
  "ccr-agent-proxy-oauth-done",
  "ccr-token-vault-oauth-confirm",
  "ccr-token-vault-oauth-done",
  "certification",
  "ch-tax-letter-2026",
  "chat",
  "chats",
  "chrome",
  "cic",
  "claude-code",
  "claude-code-install",
  "claude-in-slack",
  "claude-science",
  "cli_landing",
  "code",
  "comparison",
  "connect",
  "connect-github",
  "connector",
  "cowork",
  "cowork-artifact",
  "cowork_sessions",
  "create",
  "customize",
  "design",
  "desktop-design",
  "desktop_landing",
  "device-code-verify",
  "directory",
  "discover",
  "downgrade",
  "download",
  "download-operon",
  "downloads",
  "drive-auth",
  "enterprise",
  "enterprise-tos",
  "epitaxy",
  "export",
  "form",
  "gift",
  "github-integration",
  "github-success",
  "idv-complete",
  "interviewer",
  "invites",
  "join",
  "k12districts",
  "knowledge",
  "labs-verification",
  "learning",
  "local_sessions",
  "logged-in",
  "login",
  "logout",
  "lti",
  "magic-link",
  "maintenance",
  "mcp",
  "mcp-auth-callback",
  "messages",
  "mobile",
  "new",
  "no-organization",
  "oauth",
  "offers",
  "onboarding",
  "oncall",
  "org",
  "org-discovery",
  "pricing",
  "project",
  "projects",
  "provision",
  "public",
  "recents",
  "referral",
  "reported",
  "restricted",
  "scheduled-task",
  "security",
  "settings",
  "setup-2fa",
  "setup-claude",
  "setup-code",
  "setup-cowork",
  "setup-desktop-3p",
  "share",
  "skill-proposals",
  "skills",
  "space",
  "sso-callback",
  "submit_quick_entry",
  "support",
  "task",
  "teachers",
  "team-promo",
  "test",
  "tutorial",
  "unauthorized",
  "upgrade",
  "us-govt-system-warning",
  "voice-prototype"
]), kM = /^(?:www\.)?(?:(?:staging|preview)\.)?claude\.ai$/, AM = nd.filter((e2) => e2[0] === "desktop"), PM = /* @__PURE__ */ new Map(), OM = /* @__PURE__ */ new Map(), TM = /* @__PURE__ */ new Map(), jM = 0;
function MM(e2, {
  buildAssetFiles: t2 = !1,
  pageUrl: n2 = !1
} = {}) {
  return n2 && lM !== null ? lM.url(e2) : DM(e2, {
    buildAssetFiles: t2,
    pageUrl: n2
  });
}
function DM(e2, {
  buildAssetFiles: t2 = !1,
  pageUrl: n2 = !1
} = {}) {
  jM !== 0 && (jM = 0, PM.clear(), OM.clear(), TM.clear());
  const r2 = n2 ? TM : t2 ? OM : PM, o2 = r2.get(e2);
  if (o2 !== void 0) return o2;
  const i2 = (function(e3, t3, n3) {
    if (!e3) return e3;
    if (Rj(e3) || !Sj(e3)) return "[redacted-third-party]";
    const r3 = xT(e3);
    try {
      const e4 = new URL(r3);
      let i3 = Mj(e4.pathname);
      /%2f|%5c|%25/i.test(e4.pathname) && (i3 = "/" + i3.split("/").filter(Boolean).flatMap((e5) => Ju(
        e5
      ).split(/[/\\]/).filter(Boolean)).join("/")), i3 = xM(NM(i3, t3 ? e4.hostname : void 0)), n3 && (i3 = (function(e5, t4, n4) {
        if (!kM.test(n4)) return e5;
        const r4 = t4.split("/").map((e6) => Ju(e6).toLowerCase()).filter(Boolean), o4 = vM(r4, AM), i4 = r4[o4.length];
        return i4 === void 0 || RM.has(i4) ? e5 : "/" + [...o4, "{id}"].join("/");
      })(i3, e4.pathname, e4.hostname));
      const a2 = e4.origin;
      return Fj(LT(a2 === "null" ? `${e4.protocol}//${e4.host}` : a2)) + i3 + ((o3 = e4.search).includes("@") || o3.includes("%") ? o3.replace(/=([^&#]*)/g, (e5, t4) => Ij(t4) ? "=<email>" : e5) : o3);
    } catch (aI) {
      if (n3) throw aI;
      return NM(Mj(r3));
    }
    var o3;
  })(e2, t2, n2);
  return e2.length <= 2048 && (r2.size >= 256 && r2.clear(), r2.set(e2, i2)), i2;
}
function NM(e2, t2) {
  let n2 = e2;
  for (const r2 of hM) n2 = r2 === fM && t2 !== void 0 ? gM(n2, t2) : n2.replace(r2, "{id}");
  return n2;
}
var LM = /\.[mc]?js$/i, IM = /^[\w.()*-]+$/, $M = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^/\\@?#\s]*\/assets\/(?:v\d+\/)?[\w.-]+-(?=[a-z-]{0,7}[A-Z0-9_])[A-Za-z0-9_-]{8}\.[mc]?js$/;
function FM(e2) {
  return !!LM.test(e2) && (lM === null || !lM.isPageHost(e2) || $M.test(e2));
}
function VM(e2) {
  return lM === null || FM(e2.replace(/[?#].*$/, "")) ? (function(e3) {
    const t2 = DM(e3), n2 = t2.split("?", 1)[0], r2 = n2.lastIndexOf("/") + 1, o2 = e3.split(/[?#]/, 1)[0], i2 = o2.slice(o2.lastIndexOf("/") + 1), a2 = (s2 = i2, s2.replace(/^[0-9a-f]{40,}-.*(\.[^.]+)$/, "(gated)-*$1").replace(
      /([-.])(\w{6,32})(\.[^.]+)$/,
      (e4, t3, n3, r3) => /[\dA-Z]/.test(n3) ? `${t3}*${r3}` : e4
    ));
    var s2;
    return !(function(e4) {
      try {
        return Ej(new URL(e4).hostname, wj);
      } catch {
        return !1;
      }
    })(e3) && a2 !== i2 && LM.test(a2) && IM.test(a2) && NM(a2) === a2 && n2.slice(r2) === NM(i2) ? n2.slice(0, r2) + a2 + t2.slice(n2.length) : t2;
  })(e2) : lM.url(e2) || (e2 === "" ? "" : "[redacted-third-party]");
}
var zM = /^\$[A-Za-z_]*$/, BM = /^[A-Za-z0-9_-]{20,}$/, UM = /[^A-Za-z0-9_-]/;
function HM(e2) {
  return $j(LT($T(e2, kj)));
}
var WM = /^(?:[a-z][a-z0-9+.-]*:\/\/|blob:|data:|filesystem:|javascript:)/i, KM = {
  scrubString: (e2) => WM.test(e2) ? HM(MM(e2)) : Oj(e2)
}, XM = (e2) => e2 == null ? e2 : ET(e2, KM), GM = /\b(?:https?|wss?|file):\/\/\S+?(?=(?::\d+:\d+)?\)?,?(?:\s|$))/g, qM = /\b(?:https?|wss?|file|(?<![A-Za-z0-9+.-])app):\/\/\S+?(?=(?::\d+:\d+)?\)?,?(?:\s|$))/gi;
function ZM(e2) {
  return (function(e3) {
    return HM(rM(nM(Zj(Xj(e3)))).replace(lM === null ? GM : qM, (e4) => {
      if (/^file:/i.test(e4)) return VT;
      const t3 = e4.replace(/[?#].*$/, "");
      if (FM(t3)) return Mj(LT(t3));
      if (lM === null) return MM(cd(t3));
      const n2 = lM.url(t3);
      return n2 === "" ? VT : n2.includes("/", n2.indexOf("://") + 3) ? n2 : n2 + "/";
    }));
  })(e2);
}
function YM(e2) {
  return MM(e2, {
    buildAssetFiles: !0
  });
}
function QM(e2) {
  return lM !== null ? JM(e2) : YM(e2);
}
function JM(e2) {
  return MM(e2, {
    pageUrl: !0
  });
}
function eD(e2) {
  return HM(VM(e2));
}
var tD = /^\s*([A-Za-z][^\s/#[\]]*)\[src=/, nD = /\]\.on([a-z]+)\s*$/, rD = /* @__PURE__ */ new Set([
  "abort",
  "canplay",
  "canplaythrough",
  "cuechange",
  "durationchange",
  "emptied",
  "encrypted",
  "ended",
  "enterpictureinpicture",
  "error",
  "leavepictureinpicture",
  "load",
  "loadeddata",
  "loadedmetadata",
  "loadstart",
  "pause",
  "play",
  "playing",
  "progress",
  "ratechange",
  "resize",
  "seeked",
  "seeking",
  "stalled",
  "suspend",
  "timeupdate",
  "volumechange",
  "waiting",
  "waitingforkey"
]);
function oD(e2) {
  if (WM.test(e2)) return eD(e2);
  const t2 = tD.exec(e2);
  if (t2 === null) return Oj(e2);
  const n2 = nD.exec(e2)?.[1] ?? "", r2 = rD.has(n2) ? `.on${n2}` : "";
  return Oj(`${t2[1]}[src]${r2}`);
}
var iD = new Set([...b].map((e2) => `mcp__${v}__${e2}`));
function aD(e2) {
  const t2 = Oj(e2);
  return uT(e2) ? t2.startsWith("/") && !t2.startsWith("//") ? xM(t2, {
    allowParams: !0,
    keepRedactedMarker: !0
  }) : (function(e3) {
    const t3 = lD.exec(e3);
    if (t3 === null || cD.has(t3[1])) return e3;
    if (lM !== null && lM.isPageHost(e3)) return lM.url(e3) || lM.url(t3[1] + "://" + t3[2]);
    if (lM !== null && uD(t3[1])) {
      const e4 = "https://" + t3[2];
      if (lM.isPageHost(e4)) {
        const n2 = lM.url(e4 + t3[3]) || lM.url(e4);
        return t3[1] + n2.slice(5);
      }
    }
    return t3[1] + "://" + t3[2] + xM(t3[3], {
      allowParams: !0,
      keepRedactedMarker: !0
    });
  })(t2) : sD(e2, t2) ?? null ?? t2;
}
function sD(e2, t2) {
  return null;
}
var cD = /* @__PURE__ */ new Set(["http", "https", "ws", "wss"]), lD = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)(\/[^?#]*)(?:[?#]\S*)?$/, uD = (e2) => e2 === "claude" || e2.startsWith("claude-"), dD = {
  scrubString: aD,
  keyHandlers: {
    url: (e2) => typeof e2 == "string" ? QM(e2) : XM(e2),
    referrer: (e2) => typeof e2 == "string" ? QM(e2) : XM(e2),
    source_url: (e2) => typeof e2 == "string" ? eD(e2) : XM(e2),
    invoker: (e2) => typeof e2 == "string" ? oD(e2) : XM(e2),
    session_id: fD,
    tool_name: (e2) => typeof e2 == "string" ? (function(e3) {
      return iD.has(e3);
    })(e2) ? e2 : Oj(e2) : XM(e2)
  }
};
function fD(e2) {
  return e2 == null ? e2 : typeof e2 != "string" ? "<invalid-id>" : e2.startsWith("cse_") && aT(e2) ? e2 : sT(e2) ? "<invalid-id>" : Oj(e2);
}
var hD = /^[a-z][a-z0-9]{0,23}(?:_[a-z0-9]{1,24})+$/, pD = /[0-9]{5}/;
function mD(e2) {
  if (typeof e2 != "string") return XM(e2);
  const t2 = aD(e2);
  return t2 === "<blob>" && (function(e3) {
    return e3.length <= 64 && hD.test(e3) && !pD.test(e3);
  })(e2) ? e2 : t2;
}
var gD = /^(?:[a-z][a-z0-9]{0,23})?(?:[A-Z][a-z0-9]{1,23})+$/, yD = {
  ...dD,
  keyHandlers: {
    ...dD.keyHandlers,
    session_id: function(e2) {
      return typeof e2 == "string" && cT.test(e2) ? e2 : fD(e2);
    },
    stream_error_type: mD,
    stream_error_code: mD,
    component: function(e2) {
      if (typeof e2 != "string") return XM(e2);
      const t2 = aD(e2);
      return t2 === "<blob>" && (function(e3) {
        return e3.length <= 80 && gD.test(e3) && (e3.match(/[0-9]/g)?.length ?? 0) <= 2;
      })(e2) ? e2 : t2;
    },
    handled_reason: function(e2) {
      return typeof e2 == "string" && (t2 = e2, FT.has(t2)) ? e2 : ET(e2, dD);
      var t2;
    }
  }
}, vD = /^cmsg_(?:[a-z]+_)*01[1-9A-HJ-NP-Za-km-z]{44}$/;
function bD(e2) {
  if (typeof e2 != "string") return XM(e2);
  const t2 = aD(e2);
  return t2 === "<blob>" && (function(e3) {
    return e3.length <= 72 && vD.test(e3);
  })(e2) ? e2 : t2;
}
var _D = {
  ...yD,
  keyHandlers: {
    ...yD.keyHandlers,
    error_code: mD,
    "channel.message_id": bD,
    "channel.thread_root_id": bD
  }
}, wD = {
  "view.name": function(e2) {
    return lM !== null ? lM.viewName(e2) : Vj((function(e3) {
      for (const t2 of e3.split("/")) {
        if (!t2 || zM.test(t2)) continue;
        const e4 = t2.replaceAll("{id}", "");
        if (e4 && (UM.test(e4) || /\d{4,}[_-]*$/.test(e4) || BM.test(e4) && /\d/.test(e4)))
          return "/unknown";
      }
      return e3;
    })(xM(e2.replace(Cj, "{id}"), {
      allowParams: !0
    })));
  },
  "view.url": function(e2, t2) {
    return lM !== null ? lM.urlInView(e2, t2?.view?.name) : JM(e2);
  },
  "view.referrer": JM,
  context: yD
}, xD = {
  view: {
    ...wD,
    "view.performance.lcp.resource_url": Oj
  },
  error: {
    ...wD,
    "error.message": Oj,
    "error.stack": ZM,
    "error.handling_stack": ZM,
    "error.resource.url": YM,
    "error.fingerprint": Oj
  },
  resource: {
    ...wD,
    "resource.url": function(e2, t2) {
      return t2.resource?.type === "document" ? JM(e2) : YM(e2);
    },
    "resource.graphql.variables": Oj,
    "resource.request.headers": dD,
    "resource.response.headers": dD,
    "resource.websocket.close_reason": Oj
  },
  action: {
    ...wD,
    context: _D,
    "action.target.name": Oj
  },
  long_task: {
    ...wD,
    "long_task.scripts[].source_url": eD,
    "long_task.scripts[].invoker": oD
  },
  vital: wD
};
function ED(e2) {
  return Object.entries(e2).map(([e3, t2]) => ({
    segments: e3.split(/\.|(?=\[\])/),
    scrub: t2
  }));
}
var CD = ED({
  ...xD.view,
  "view.cumulative_layout_shift_target_selector": bj,
  "view.first_input_target_selector": bj,
  "view.interaction_to_next_paint_target_selector": bj,
  "view.largest_contentful_paint_target_selector": bj,
  "view.performance.cls.target_selector": bj,
  "view.performance.fid.target_selector": bj,
  "view.performance.inp.target_selector": bj,
  "view.performance.lcp.target_selector": bj
}), SD = new Map([
  ...Object.entries(xD).map(([e2, t2]) => [e2, ED(t2)]),
  ["view", CD],
  ["view_update", CD]
]), RD = ED(wD);
var TD = 30 * ie;
var MD;
function $D(e2) {
  return BD(e2).segments_count;
}
function FD(e2) {
  BD(e2).segments_count += 1;
}
function VD(e2) {
  BD(e2).records_count += 1;
}
function zD(e2, t2) {
  BD(e2).segments_total_raw_size += t2;
}
function BD(e2) {
  let t2;
  return MD || (MD = /* @__PURE__ */ new Map()), MD.has(e2) ? t2 = MD.get(e2) : (t2 = {
    records_count: 0,
    segments_count: 0,
    segments_total_raw_size: 0
  }, MD.set(e2, t2), MD.size > 1e3 && (function() {
    if (!MD) return;
    const e3 = MD.keys().next().value;
    e3 && MD.delete(e3);
  })()), t2;
}
const disabledRum = new Proxy(Object.freeze({ version: "", getInternalContext: () => {
}, getInitConfiguration: () => {
} }), { get: (target, name) => name in target ? target[name] : () => {
} });
var tN = Object.freeze({ datadogRum: disabledRum });
function cN() {
  F((e2, t2) => {
    e2?.managed === !0 != (t2?.managed === !0) && globalThis.location.reload();
  });
}
function lN({
  trigger: e2,
  children: t2,
  unstyledTrigger: n2 = !1,
  ...r2
}) {
  return (0, Me.jsx)(Me.Fragment, {
    children: (0, Me.jsx)(uN, {
      ...r2,
      trigger: n2 ? (0, Me.jsx)(SP, {
        asChild: !0,
        children: e2
      }) : (0, Me.jsx)(fN, {
        asChild: !0,
        children: e2
      }),
      children: t2
    })
  });
}
function uN({
  matchTriggerWidth: e2 = !1,
  children: t2,
  open: n2,
  onOpenChange: r2,
  trigger: o2,
  modal: i2,
  ...a2
}) {
  const s2 = e2 ? {
    width: "var(--radix-dropdown-menu-trigger-width)"
  } : void 0, c2 = Rr();
  return (0, Me.jsx)(Me.Fragment, {
    children: (0, Me.jsxs)(CP, {
      open: n2,
      onOpenChange: r2,
      modal: i2,
      children: [o2, (0, Me.jsx)(RP, {
        container: c2,
        children: (0, Me.jsx)(dh, {
          children: (0, Me.jsx)(dN, {
            style: s2,
            sideOffset: a2.sideOffset ?? 4,
            ...a2,
            children: t2
          })
        })
      })]
    })
  });
}
(0, Re.forwardRef)(({
  className: e2,
  ...t2
}, n2) => (0, Me.jsx)(mP, {
  ref: n2,
  className: g(
    "outline-none py-2 px-1.5 -mx-1.5 -mt-1.5 mb-1 border-b-0.5 border-border-200",
    e2
  ),
  ...t2
})).displayName = "DropdownInputHeader";
var dN = (0, Re.forwardRef)(({
  className: e2,
  style: t2,
  ...n2
}, r2) => {
  const o2 = mC();
  return (0, Me.jsx)(kP, {
    ref: r2,
    className: g(
      "p-1.5",
      gC,
      "max-h-[min(var(--radix-select-content-available-height,var(--radix-dropdown-menu-content-available-height)),var(--dropdown-max-height,24rem))] overflow-y-auto overflow-x-hidden",
      e2
    ),
    style: {
      zIndex: o2,
      ...t2
    },
    ...n2
  });
});
dN.displayName = "Content";
var fN = (0, Re.forwardRef)(({
  className: e2,
  ...t2
}, n2) => (0, Me.jsx)(SP, {
  ref: n2,
  className: g(
    "rounded py-1 px-2 max-w-full whitespace-nowrap text-ellipsis overflow-hidden",
    e2
  ),
  ...t2
}));
fN.displayName = "Trigger";
var hN = jP, pN = RP;
(0, Re.forwardRef)(({
  className: e2,
  ...t2
}, n2) => (0, Me.jsx)(mP, {
  ref: n2,
  className: g("font-small text-text-500 pt-1 pb-0.5 px-2", e2),
  ...t2
})).displayName = "DropdownLabel";
var mN = (0, Re.forwardRef)(({
  className: e2,
  disabled: t2,
  danger: n2,
  onSelect: r2,
  onClick: o2,
  ...i2
}, a2) => (0, Me.jsx)(AP, {
  ref: a2,
  "aria-disabled": t2 || void 0,
  "data-disabled": t2 ? "" : void 0,
  onSelect: t2 ? (e3) => e3.preventDefault() : r2,
  onClick: t2 ? (e3) => {
    e3.preventDefault(), e3.stopPropagation();
  } : o2,
  className: g(yC, t2 && "opacity-50 !cursor-default", n2 && "!text-danger-000 [&[data-highlighted]]:bg-danger-900", e2),
  ...i2
}));
mN.displayName = "BaseDropdownItem";
var gN = (0, Re.forwardRef)(({
  children: e2,
  icon: t2,
  trailing: n2,
  ...r2
}, o2) => t2 || n2 ? (0, Me.jsx)(mN, {
  ref: o2,
  ...r2,
  children: (0, Me.jsxs)("div", {
    className: "flex items-center gap-2 w-full font-base group",
    children: [t2, (0, Me.jsx)("span", {
      className: "flex-1 truncate",
      children: e2
    }), n2 && (0, Me.jsx)("div", {
      className: "flex items-center flex-shrink-0 -mr-2",
      children: n2
    })]
  })
}) : (0, Me.jsx)(mN, {
  ref: o2,
  ...r2,
  children: e2
}));
gN.displayName = "DropdownItem";
function yN(e2, t2, n2) {
  return (0, Me.jsxs)(Me.Fragment, {
    children: [e2 ? (0, Me.jsxs)("div", {
      className: "flex items-center gap-2 w-full font-base group",
      children: [e2, (0, Me.jsx)("span", {
        className: "flex-1 truncate",
        children: t2
      }), n2]
    }) : n2 ? (0, Me.jsxs)("div", {
      className: "flex items-center gap-2 w-full font-base group",
      children: [(0, Me.jsx)("span", {
        className: "flex-1 truncate",
        children: t2
      }), n2]
    }) : t2, (0, Me.jsx)("span", {
      className: "flex h-4 w-4 items-center justify-center",
      children: (0, Me.jsx)(TP, {
        children: (0, Me.jsx)(OO, {
          size: 16,
          "aria-hidden": "true"
        })
      })
    })]
  });
}
var vN = (0, Re.forwardRef)(({
  className: e2,
  disabled: t2,
  danger: n2,
  icon: r2,
  trailing: o2,
  children: i2,
  ...a2
}, s2) => (0, Me.jsx)(OP, {
  ref: s2,
  disabled: t2,
  className: g(yC, t2 && "opacity-50 !cursor-default", n2 && "!text-danger-000 [&[data-highlighted]]:bg-danger-900", e2),
  ...a2,
  children: yN(r2, i2, o2)
}));
vN.displayName = "DropdownRadioItem";
var bN = (0, Re.forwardRef)(({
  className: e2,
  disabled: t2,
  danger: n2,
  icon: r2,
  trailing: o2,
  children: i2,
  ...a2
}, s2) => (0, Me.jsx)(PP, {
  ref: s2,
  disabled: t2,
  className: g(yC, t2 && "opacity-50 !cursor-default", n2 && "!text-danger-000 [&[data-highlighted]]:bg-danger-900", e2),
  ...a2,
  children: yN(r2, i2, o2)
}));
bN.displayName = "DropdownCheckboxItem";
var _N = (0, Re.forwardRef)(({
  className: e2,
  ...t2
}, n2) => (0, Me.jsx)(MP, {
  ref: n2,
  className: g(
    'font-base min-h-8 px-2 py-1.5 rounded-lg cursor-pointer whitespace-nowrap overflow-hidden text-ellipsis grid grid-cols-[minmax(0,_1fr)_auto] gap-2 items-center outline-none select-none [&[data-highlighted]]:bg-bg-300 [&[data-highlighted]]:text-text-000 [&[data-state="open"]:not([data-highlighted])]:bg-bg-100 [&[data-state="open"]:not([data-highlighted])]:text-text-300',
    e2
  ),
  ...t2
}));
_N.displayName = "DropdownSubTrigger";
var wN = (0, Re.forwardRef)(({
  className: e2,
  style: t2,
  ...n2
}, r2) => {
  const o2 = mC();
  return (0, Me.jsx)(DP, {
    ref: r2,
    className: g(
      "p-1.5",
      gC,
      "max-h-[calc(100vh-16px)] overflow-y-auto overflow-x-hidden",
      e2
    ),
    style: {
      zIndex: o2,
      ...t2
    },
    ...n2
  });
});
wN.displayName = "DropdownSubContent";
var xN = (0, Re.forwardRef)(({
  className: e2,
  ...t2
}, n2) => (0, Me.jsx)(wP, {
  ref: n2,
  className: g("h-[0.5px] bg-border-300 my-1.5 mx-2", e2),
  ...t2
}));
function EN({
  children: e2,
  layout: t2 = "right",
  className: n2
}) {
  return (0, Me.jsx)("div", {
    className: g("mt-4 flex flex-col gap-2", t2 === "left" && "sm:flex-row", t2 === "center" && "justify-center sm:flex-row", t2 === "right" && "sm:flex-row justify-end", t2 === "between" && "justify-between sm:flex-row", n2),
    children: e2
  });
}
function CN({
  onClose: e2,
  className: t2,
  disabled: n2,
  "aria-label": r2
}) {
  const o2 = s(), i2 = r2 ?? o2.formatMessage({
    defaultMessage: "Close",
    id: "rbrahOGMC3"
  });
  return (0, Me.jsx)(PO, {
    size: "icon_sm",
    variant: "ghost",
    className: g("!text-text-500 hover:!text-text-400 -mx-2", t2),
    onClick: () => e2(),
    disabled: n2,
    "aria-label": i2,
    children: (0, Me.jsx)(LO, {
      size: 16
    })
  });
}
function SN(e2) {
  return (0, Me.jsx)(kN, {
    ...e2
  });
}
function RN(e2) {
  return (0, Me.jsx)(kN, {
    unstyled: !0,
    ...e2
  });
}
function kN({
  title: e2,
  subtitle: t2,
  isOpen: n2,
  className: r2,
  children: o2,
  onClose: i2,
  icon: a2,
  modalSize: s2 = "md",
  backgroundColor: c2,
  autoCloseOnFocusOut: l2 = !0,
  closeOnEscapeKeydown: u2 = !0,
  fullWidth: d2 = !0,
  fullHeight: f2,
  hasCloseButton: h2 = !1,
  closeButtonDisabled: p2,
  ariaLabel: m2,
  closeButtonAriaLabel: y2,
  closeButtonClassName: v2,
  prependBeforeCloseButton: b2,
  overlayChildren: _2,
  overlayClassName: w2,
  portalContainer: x2,
  autoFocusOnOpen: E2 = !0,
  returnFocusOnClose: C2 = !0,
  unstyled: S2 = !1,
  animationDuration: R2 = 250,
  overlayOpacity: k2 = 0.5
}) {
  const A2 = Rr(), P2 = $o(), O2 = (0, Re.useRef)(null), T2 = (0, Re.useRef)(null), j2 = Kf("modal");
  (0, Re.useEffect)(() => {
    n2 && C2 && (O2.current = document.activeElement);
  }, [n2, C2]), (0, Re.useEffect)(() => {
    if (n2 || !C2 || !O2.current) return;
    const e3 = O2.current, t3 = e3.getAttribute("data-radix-dropdown-menu-trigger") !== null || e3.closest(
      "[data-radix-dropdown-menu-trigger]"
    ) !== null, r3 = document.contains(e3) && e3.offsetParent !== null && getComputedStyle(e3).visibility !== "hidden", o3 = setTimeout(() => {
      !t3 && r3 && O2.current?.focus(), O2.current = null;
    }, 50);
    return () => clearTimeout(o3);
  }, [n2, C2]);
  const M2 = (e3) => {
    l2 || e3.preventDefault();
  }, D2 = (e3) => {
    e3.stopPropagation(), u2 || e3.preventDefault();
  }, [N2, L2] = (0, Re.useState)(!1), [I2, $2] = (0, Re.useState)(n2);
  I2 !== n2 && ($2(n2), n2 || L2(!0));
  const F2 = n2 || N2, V2 = Math.ceil(R2 / 2);
  return (0, Re.useEffect)(() => {
    if (n2) return;
    const e3 = window.setTimeout(() => {
      L2(!1);
    }, V2), t3 = setTimeout(() => {
      document.body.style.pointerEvents === "none" && (document.body.style.pointerEvents = "auto");
    }, R2 + 100);
    return () => {
      window.clearTimeout(e3), window.clearTimeout(t3);
    };
  }, [n2, R2, V2]), P2 && (n2 || F2) ? (0, Me.jsx)($R, {
    open: n2,
    onOpenChange: (e3) => {
      e3 || i2();
    },
    children: F2 && (0, Me.jsx)(FR, {
      forceMount: !0,
      container: x2 ?? A2,
      children: (0, Me.jsx)(dh, {
        children: (0, Me.jsx)(Bf.Provider, {
          value: j2.base,
          children: (0, Me.jsxs)(AN, {
            forceMount: !0,
            className: w2,
            style: {
              "--modal-animation-duration": `${R2}ms`,
              "--modal-close-duration": `${V2}ms`,
              "--modal-overlay-opacity": k2,
              ...j2.style
            },
            children: [S2 ? (0, Me.jsxs)(zR, {
              forceMount: !0,
              ref: T2,
              "aria-label": m2,
              "aria-describedby": void 0,
              onOpenAutoFocus: (e3) => {
                E2 || e3.preventDefault();
              },
              onInteractOutside: M2,
              onEscapeKeyDown: D2,
              className: r2,
              children: [o2, (0, Me.jsx)(PC, {
                asChild: !0,
                children: (0, Me.jsx)(BR, {
                  children: e2 || m2
                })
              })]
            }) : (0, Me.jsxs)(PN, {
              forceMount: !0,
              ref: T2,
              "aria-label": m2,
              ...!t2 && {
                "aria-describedby": void 0
              },
              onOpenAutoFocus: (e3) => {
                E2 || e3.preventDefault();
              },
              onInteractOutside: M2,
              onEscapeKeyDown: D2,
              style: {
                "--modal-animation-duration": `${R2}ms`,
                "--modal-close-duration": `${V2}ms`
              },
              className: g(
                "min-w-0",
                r2,
                d2 && "w-full",
                f2 && "h-full",
                s2 === "sm" && "max-w-sm",
                s2 === "md" && "max-w-md",
                s2 === "lg" && "max-w-lg",
                s2 === "2lg" && "max-w-xl",
                s2 === "xl" && "max-w-3xl",
                s2 === "2xl" && "max-w-5xl",
                s2 === "3xl" && "max-w-6xl",
                c2 ?? "bg-bg-100"
              ),
              children: [(0, Me.jsxs)("div", {
                className: g("min-h-full", !!(e2 || b2 || h2 || t2) && "flex flex-col", f2 && "w-full h-full"),
                children: [!!(e2 || b2 || h2) && (0, Me.jsx)(Me.Fragment, {
                  children: (0, Me.jsxs)("div", {
                    className: g(
                      "flex items-center gap-4",
                      e2 ? "justify-between" : "justify-end"
                    ),
                    children: [e2 && (0, Me.jsxs)(BR, {
                      className: "font-xl-bold text-text-100 flex w-full min-w-0 items-center break-words",
                      children: [a2 && (0, Me.jsx)(
                        "span",
                        {
                          className: "mr-2",
                          children: a2
                        }
                      ), (0, Me.jsx)(
                        "span",
                        {
                          className: "[overflow-wrap:anywhere]",
                          children: e2
                        }
                      )]
                    }), (0, Me.jsxs)("div", {
                      className: "flex items-center gap-2",
                      children: [
                        b2,
                        h2 && (0, Me.jsx)(CN, {
                          onClose: i2,
                          className: v2,
                          disabled: p2,
                          "aria-label": y2
                        })
                      ]
                    })]
                  })
                }), t2 && (0, Me.jsx)(UR, {
                  className: "text-text-300 mb-2 text-sm",
                  children: t2
                }), o2]
              }), !e2 && (0, Me.jsx)(PC, {
                asChild: !0,
                children: (0, Me.jsx)(BR, {
                  children: m2
                })
              })]
            }), _2]
          })
        })
      })
    })
  }) : null;
}
xN.displayName = "DropdownSeparator";
var AN = (0, Re.forwardRef)(({
  className: e2,
  ...t2
}, n2) => (0, Me.jsx)(VR, {
  ref: n2,
  className: g(
    'fixed inset-0 grid items-center justify-items-center overflow-y-auto md:p-10 p-4 [background-color:hsl(var(--always-black)/var(--modal-overlay-opacity,0.5))] data-[state="open"]:[animation:fade_var(--modal-animation-duration,250ms)_ease-out_forwards] data-[state="closed"]:[animation:fade_var(--modal-close-duration,125ms)_ease-in_reverse_forwards]',
    e2
  ),
  ...t2
}));
AN.displayName = "Overlay";
var PN = (0, Re.forwardRef)(({
  className: e2,
  ...t2
}, n2) => (0, Me.jsx)(zR, {
  ref: n2,
  className: g(
    'flex flex-col focus:outline-none relative text-text-100 text-left shadow-xl border-0.5 border-border-300 rounded-2xl md:p-6 p-4 align-middle data-[state="open"]:[animation:zoom_var(--modal-animation-duration,250ms)_ease-out_forwards] data-[state="closed"]:[animation:zoom_var(--modal-close-duration,125ms)_ease-in_reverse_forwards]',
    e2
  ),
  ...t2
}));
function ON(e2, t2) {
  const [n2, r2] = (0, Re.useState)(t2), [o2, i2] = (0, Re.useState)(!1);
  return (0, Re.useEffect)(() => {
    O(e2).then((e3) => {
      e3 !== void 0 && r2(e3), i2(!0);
    });
  }, [e2]), (0, Re.useEffect)(() => {
    const t3 = (t4, n3) => {
      if (n3 === B(e2) && e2 in t4) {
        const n4 = t4[e2].newValue;
        r2(n4);
      }
    };
    return chrome.storage.onChanged.addListener(t3), () => {
      chrome.storage.onChanged.removeListener(t3);
    };
  }, [e2]), [n2, (0, Re.useCallback)(async (t3) => {
    await U(e2, t3);
  }, [e2]), o2];
}
PN.displayName = "Content";
var TN = (e2) => {
  const t2 = ((e3) => e3.replace(/^([A-Z])|[\s-_]+(\w)/g, (e4, t3, n2) => n2 ? n2.toUpperCase() : t3.toLowerCase()))(e2);
  return t2.charAt(0).toUpperCase() + t2.slice(1);
}, jN = (...e2) => e2.filter((e3, t2, n2) => !!e3 && e3.trim() !== "" && n2.indexOf(e3) === t2).join(
  " "
).trim(), MN = (e2) => {
  for (const t2 in e2)
    if (t2.startsWith("aria-") || t2 === "role" || t2 === "title") return !0;
}, DN = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round"
}, NN = (0, Re.forwardRef)(({
  color: e2 = "currentColor",
  size: t2 = 24,
  strokeWidth: n2 = 2,
  absoluteStrokeWidth: r2,
  className: o2 = "",
  children: i2,
  iconNode: a2,
  ...s2
}, c2) => (0, Re.createElement)("svg", {
  ref: c2,
  ...DN,
  width: t2,
  height: t2,
  stroke: e2,
  strokeWidth: r2 ? 24 * Number(n2) / Number(t2) : n2,
  className: jN("lucide", o2),
  ...!i2 && !MN(s2) && {
    "aria-hidden": "true"
  },
  ...s2
}, [...a2.map(([e3, t3]) => (0, Re.createElement)(e3, t3)), ...Array.isArray(i2) ? i2 : [i2]])), LN = (e2, t2) => {
  const n2 = (0, Re.forwardRef)(({
    className: n3,
    ...r2
  }, o2) => {
    return (0, Re.createElement)(NN, {
      ref: o2,
      iconNode: t2,
      className: jN(
        `lucide-${i2 = TN(e2), i2.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()}`,
        `lucide-${e2}`,
        n3
      ),
      ...r2
    });
    var i2;
  });
  return n2.displayName = TN(e2), n2;
}, IN = LN("check", [
  ["path", {
    d: "M20 6 9 17l-5-5",
    key: "1gmf2c"
  }]
]), $N = LN("chevron-down", [
  ["path", {
    d: "m6 9 6 6 6-6",
    key: "qrunsl"
  }]
]);
function FN(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M10 3C10.2761 3.00006 10.5 3.2239 10.5 3.5V15.293L14.6465 11.1465C14.8418 10.9514 15.1583 10.9513 15.3536 11.1465C15.5487 11.3417 15.5486 11.6583 15.3536 11.8535L10.3535 16.8535C10.2598 16.9473 10.1326 17 10 17C9.90062 17 9.8042 16.9703 9.72268 16.916L9.64651 16.8535L4.6465 11.8535C4.45138 11.6582 4.45128 11.3417 4.6465 11.1465C4.84172 10.9513 5.15827 10.9514 5.35353 11.1465L9.50003 15.293V3.5C9.50003 3.22386 9.72389 3 10 3Z"
    })
  });
}
function VN(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M8.14648 4.64648C8.34176 4.45136 8.6583 4.45127 8.85352 4.64648C9.04868 4.8417 9.04862 5.15826 8.85352 5.35352L4.70703 9.50001H16.5C16.7761 9.50001 17 9.72387 17 10C16.9999 10.2761 16.7761 10.5 16.5 10.5H4.70703L8.85352 14.6465C9.04863 14.8418 9.04873 15.1583 8.85352 15.3535C8.6583 15.5487 8.34174 15.5486 8.14648 15.3535L3.14648 10.3535C3.05274 10.2598 3.00003 10.1326 3 10C3 9.90061 3.02967 9.80418 3.08398 9.72267L3.14648 9.64649L8.14648 4.64648Z"
    })
  });
}
function zN(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M11.1465 4.64648C11.3417 4.45127 11.6582 4.45136 11.8535 4.64648L16.8535 9.64649L16.916 9.72267C16.9703 9.80418 17 9.90061 17 10C17 10.1326 16.9473 10.2598 16.8535 10.3535L11.8535 15.3535C11.6583 15.5486 11.3417 15.5487 11.1465 15.3535C10.9513 15.1583 10.9514 14.8418 11.1465 14.6465L15.293 10.5H3.5C3.2239 10.5 3.00006 10.2761 3 10C3 9.72387 3.22386 9.50001 3.5 9.50001H15.293L11.1465 5.35352C10.9514 5.15826 10.9513 4.8417 11.1465 4.64648Z"
    })
  });
}
function BN(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M10 3C10.1326 3.00003 10.2598 3.05274 10.3535 3.14648L15.3536 8.14648C15.5486 8.34174 15.5487 8.6583 15.3536 8.85352C15.1583 9.04873 14.8418 9.04863 14.6465 8.85352L10.5 4.70703V16.5C10.5 16.7761 10.2761 16.9999 10 17C9.72389 17 9.50003 16.7761 9.50003 16.5V4.70703L5.35353 8.85352C5.15827 9.04862 4.84172 9.04868 4.6465 8.85352C4.45128 8.6583 4.45138 8.34176 4.6465 8.14648L9.64651 3.14648L9.72268 3.08398C9.8042 3.02967 9.90062 3 10 3Z"
    })
  });
}
function UN(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M12 3C12.4721 3 12.9169 3.222 13.2002 3.59961L14.25 5H16.5C17.3284 5 18 5.67157 18 6.5V15.5C18 16.3284 17.3284 17 16.5 17H3.5C2.67157 17 2 16.3284 2 15.5V6.5C2 5.67157 2.67157 5 3.5 5H5.75L6.7998 3.59961L6.91309 3.46582C7.19443 3.17009 7.58677 3 8 3H12ZM8 4C7.88217 4 7.76948 4.04152 7.68066 4.11523L7.59961 4.2002L6.40039 5.7998C6.30596 5.92571 6.15738 6 6 6H3.5C3.22386 6 3 6.22386 3 6.5V15.5C3 15.7761 3.22386 16 3.5 16H16.5C16.7761 16 17 15.7761 17 15.5V6.5C17 6.22386 16.7761 6 16.5 6H14C13.8426 6 13.694 5.92571 13.5996 5.7998L12.4004 4.2002C12.306 4.07429 12.1574 4 12 4H8ZM10 7C11.933 7 13.5 8.567 13.5 10.5C13.5 12.433 11.933 14 10 14C8.067 14 6.5 12.433 6.5 10.5C6.5 8.567 8.067 7 10 7ZM10 8C8.61929 8 7.5 9.11929 7.5 10.5C7.5 11.8807 8.61929 13 10 13C11.3807 13 12.5 11.8807 12.5 10.5C12.5 9.11929 11.3807 8 10 8Z"
    })
  });
}
function HN(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M7.12771 5.16489C7.28926 4.98544 7.55225 4.95072 7.75273 5.0682L7.83477 5.12778L12.835 9.62788C12.9402 9.72264 12.9999 9.85833 13 9.99995C13 10.1063 12.9667 10.2093 12.9053 10.2939L12.835 10.372L7.83477 14.8721C7.62952 15.0567 7.31242 15.0402 7.12771 14.835C6.94336 14.6298 6.95983 14.3126 7.16482 14.128L11.7519 9.99995L7.16482 5.87193L7.09744 5.79674C6.95939 5.60969 6.96617 5.34444 7.12771 5.16489Z"
    })
  });
}
function WN(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M10 2.5C14.1421 2.5 17.5 5.85786 17.5 10C17.5 14.1421 14.1421 17.5 10 17.5H3C2.79779 17.5 2.61549 17.3782 2.53809 17.1914C2.4607 17.0046 2.50349 16.7895 2.64648 16.6465L4.35547 14.9365C3.20124 13.6175 2.5 11.8906 2.5 10C2.5 5.85786 5.85786 2.5 10 2.5ZM10 3.5C6.41015 3.5 3.5 6.41015 3.5 10C3.5 11.7952 4.22659 13.4199 5.40332 14.5967L5.46582 14.6729C5.52017 14.7544 5.5498 14.8508 5.5498 14.9502C5.5498 15.0828 5.49709 15.2099 5.40332 15.3037L4.20703 16.5H10C13.5899 16.5 16.5 13.5899 16.5 10C16.5 6.41015 13.5899 3.5 10 3.5ZM10 7C10.2761 7 10.5 7.22386 10.5 7.5V9.5H12.5C12.7761 9.5 13 9.72386 13 10C13 10.2761 12.7761 10.5 12.5 10.5H10.5V12.5C10.5 12.7761 10.2761 13 10 13C9.72386 13 9.5 12.7761 9.5 12.5V10.5H7.5C7.22386 10.5 7 10.2761 7 10C7 9.72386 7.22386 9.5 7.5 9.5H9.5V7.5C9.5 7.22386 9.72386 7 10 7Z"
    })
  });
}
function KN(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M15.1883 5.10908C15.3699 4.96398 15.6346 4.96153 15.8202 5.11592C16.0056 5.27067 16.0504 5.53125 15.9403 5.73605L15.8836 5.82003L8.38354 14.8202C8.29361 14.9279 8.16242 14.9925 8.02221 14.9989C7.88203 15.0051 7.74545 14.9526 7.64622 14.8534L4.14617 11.3533L4.08172 11.2752C3.95384 11.0811 3.97542 10.817 4.14617 10.6463C4.31693 10.4755 4.58105 10.4539 4.77509 10.5818L4.85321 10.6463L7.96556 13.7586L15.1161 5.1794L15.1883 5.10908Z"
    })
  });
}
function XN(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M10 2.5C14.1421 2.5 17.5 5.85786 17.5 10C17.5 14.1421 14.1421 17.5 10 17.5C5.85786 17.5 2.5 14.1421 2.5 10C2.5 5.85786 5.85786 2.5 10 2.5ZM10 3.5C6.41015 3.5 3.5 6.41015 3.5 10C3.5 13.5899 6.41015 16.5 10 16.5C13.5899 16.5 16.5 13.5899 16.5 10C16.5 6.41015 13.5899 3.5 10 3.5ZM10 5C10.2761 5 10.5 5.22386 10.5 5.5V9.66895L13.6973 11.04L13.7852 11.0898C13.9763 11.2224 14.0552 11.4751 13.96 11.6973C13.8647 11.9193 13.6272 12.0372 13.3994 11.9902L13.3027 11.96L9.80273 10.46C9.61896 10.3811 9.5 10.2 9.5 10V5.5C9.5 5.22386 9.72386 5 10 5Z"
    })
  });
}
var GN = ({
  size: e2 = 16,
  className: t2 = ""
}) => (0, Me.jsx)("svg", {
  xmlns: "http://www.w3.org/2000/svg",
  width: e2,
  height: e2,
  viewBox: "0 0 16 16",
  fill: "none",
  className: t2,
  children: (0, Me.jsx)("path", {
    d: "M11.25 9H10V7H11.25C11.695 7 12.13 6.86804 12.5 6.62081C12.87 6.37357 13.1584 6.02217 13.3287 5.61104C13.499 5.1999 13.5436 4.7475 13.4568 4.31105C13.37 3.87459 13.1557 3.47368 12.841 3.15901C12.5263 2.84434 12.1254 2.63005 11.689 2.54323C11.2525 2.45642 10.8001 2.50097 10.389 2.67127C9.97783 2.84157 9.62643 3.12996 9.37919 3.49997C9.13196 3.86998 9 4.30499 9 4.75V6H7V4.75C7 4.30499 6.86804 3.86998 6.62081 3.49997C6.37357 3.12996 6.02217 2.84157 5.61104 2.67127C5.1999 2.50097 4.7475 2.45642 4.31105 2.54323C3.87459 2.63005 3.47368 2.84434 3.15901 3.15901C2.84434 3.47368 2.63005 3.87459 2.54323 4.31105C2.45642 4.7475 2.50097 5.1999 2.67127 5.61104C2.84157 6.02217 3.12996 6.37357 3.49997 6.62081C3.86998 6.86804 4.30499 7 4.75 7H6V9H4.75C4.30499 9 3.86998 9.13196 3.49997 9.37919C3.12996 9.62643 2.84157 9.97783 2.67127 10.389C2.50097 10.8001 2.45642 11.2525 2.54323 11.689C2.63005 12.1254 2.84434 12.5263 3.15901 12.841C3.47368 13.1557 3.87459 13.37 4.31105 13.4568C4.7475 13.5436 5.1999 13.499 5.61104 13.3287C6.02217 13.1584 6.37357 12.87 6.62081 12.5C6.86804 12.13 7 11.695 7 11.25V10H9V11.25C9 11.695 9.13196 12.13 9.37919 12.5C9.62643 12.87 9.97783 13.1584 10.389 13.3287C10.8001 13.499 11.2525 13.5436 11.689 13.4568C12.1254 13.37 12.5263 13.1557 12.841 12.841C13.1557 12.5263 13.37 12.1254 13.4568 11.689C13.5436 11.2525 13.499 10.8001 13.3287 10.389C13.1584 9.97783 12.87 9.62643 12.5 9.37919C12.13 9.13196 11.695 9 11.25 9ZM10 4.75C10 4.50277 10.0733 4.2611 10.2107 4.05554C10.348 3.84998 10.5432 3.68976 10.7716 3.59515C11.0001 3.50054 11.2514 3.47579 11.4939 3.52402C11.7363 3.57225 11.9591 3.6913 12.1339 3.86612C12.3087 4.04093 12.4278 4.26366 12.476 4.50614C12.5242 4.74861 12.4995 4.99995 12.4049 5.22836C12.3102 5.45676 12.15 5.65199 11.9445 5.78934C11.7389 5.92669 11.4972 6 11.25 6H10V4.75ZM3.5 4.75C3.5 4.41848 3.6317 4.10054 3.86612 3.86612C4.10054 3.6317 4.41848 3.5 4.75 3.5C5.08152 3.5 5.39946 3.6317 5.63388 3.86612C5.8683 4.10054 6 4.41848 6 4.75V6H4.75C4.41848 6 4.10054 5.8683 3.86612 5.63388C3.6317 5.39946 3.5 5.08152 3.5 4.75ZM6 11.25C6 11.4972 5.92669 11.7389 5.78934 11.9445C5.65199 12.15 5.45676 12.3102 5.22836 12.4049C4.99995 12.4995 4.74861 12.5242 4.50614 12.476C4.26366 12.4278 4.04093 12.3087 3.86612 12.1339C3.6913 11.9591 3.57225 11.7363 3.52402 11.4939C3.47579 11.2514 3.50054 11.0001 3.59515 10.7716C3.68976 10.5432 3.84998 10.348 4.05554 10.2107C4.2611 10.0733 4.50277 10 4.75 10H6V11.25ZM7 7H9V9H7V7ZM11.25 12.5C10.9185 12.5 10.6005 12.3683 10.3661 12.1339C10.1317 11.8995 10 11.5815 10 11.25V10H11.25C11.5815 10 11.8995 10.1317 12.1339 10.3661C12.3683 10.6005 12.5 10.9185 12.5 11.25C12.5 11.5815 12.3683 11.8995 12.1339 12.1339C11.8995 12.3683 11.5815 12.5 11.25 12.5Z",
    fill: "currentColor"
  })
});
function qN(e2) {
  return (0, Re.useMemo)(() => navigator.platform.toUpperCase().indexOf("MAC") >= 0 || navigator.userAgent.toUpperCase().indexOf("MAC") >= 0, []) ? (0, Me.jsx)(GN, {
    ...e2
  }) : (0, Me.jsx)("span", {
    className: "text-text-500 font-normal",
    children: "Ctrl +"
  });
}
function ZN(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M11.0974 2.04754C11.8559 1.36502 13.1023 1.62953 13.4919 2.61785L14.4558 5.06414C15.6023 4.86154 16.7713 5.48673 17.2145 6.61199C17.6576 7.73723 17.2274 8.98904 16.2507 9.62273L17.2155 12.071C17.6307 13.1254 16.7716 14.2422 15.6462 14.111L11.3727 13.61L12.3366 16.0563C12.6402 16.827 12.2615 17.6979 11.4909 18.0016L10.5602 18.3688C9.78952 18.6723 8.91852 18.2929 8.61493 17.5221L7.33173 14.2663L6.86689 14.4499C5.06846 15.1581 3.03623 14.2737 2.32782 12.4753C1.61965 10.6769 2.50309 8.64461 4.30146 7.93621L6.85907 6.92937C6.93572 6.89918 7.00401 6.84961 7.05732 6.7868L10.9528 2.19695L11.0974 2.04754ZM9.66669 13.4108C9.58487 13.4012 9.50115 13.4119 9.4245 13.4421L8.26239 13.8991L9.5456 17.1559C9.6468 17.4129 9.93711 17.5394 10.194 17.4382L11.1247 17.072C11.3814 16.9707 11.507 16.6803 11.4059 16.4235L10.2468 13.4782L9.66669 13.4108ZM4.66767 8.86687C3.38323 9.373 2.75252 10.8245 3.25849 12.1091C3.76452 13.3937 5.21604 14.0253 6.50067 13.5192L8.82587 12.6022L6.99384 7.94988L4.66767 8.86687ZM12.5612 2.98504C12.4313 2.65568 12.0162 2.56714 11.7634 2.79461L11.7145 2.84441L7.85028 7.39617L9.82978 12.4225L15.7614 13.1179C16.1365 13.1617 16.4229 12.7896 16.2849 12.4382L12.5612 2.98504ZM14.8356 6.02996L15.8708 8.65887C16.3372 8.25373 16.5232 7.58576 16.2839 6.9782C16.0445 6.37071 15.453 6.00819 14.8356 6.02996Z"
    })
  });
}
function YN(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M11.5859 2C11.9837 2.00004 12.3652 2.15818 12.6465 2.43945L15.5605 5.35352C15.8418 5.63478 16 6.01629 16 6.41406V16.5C16 17.3284 15.3284 18 14.5 18H5.5C4.72334 18 4.08461 17.4097 4.00781 16.6533L4 16.5V3.5C4 2.67157 4.67157 2 5.5 2H11.5859ZM5.5 3C5.22386 3 5 3.22386 5 3.5V16.5C5 16.7761 5.22386 17 5.5 17H14.5C14.7761 17 15 16.7761 15 16.5V7H12.5C11.6716 7 11 6.32843 11 5.5V3H5.5ZM12.54 13.3037C12.6486 13.05 12.9425 12.9317 13.1963 13.04C13.45 13.1486 13.5683 13.4425 13.46 13.6963C13.1651 14.3853 12.589 15 11.7998 15C11.3132 14.9999 10.908 14.7663 10.5996 14.4258C10.2913 14.7661 9.88667 14.9999 9.40039 15C8.91365 15 8.50769 14.7665 8.19922 14.4258C7.89083 14.7661 7.48636 15 7 15C6.72386 15 6.5 14.7761 6.5 14.5C6.5 14.2239 6.72386 14 7 14C7.21245 14 7.51918 13.8199 7.74023 13.3037L7.77441 13.2373C7.86451 13.0913 8.02513 13 8.2002 13C8.40022 13.0001 8.58145 13.1198 8.66016 13.3037C8.88121 13.8198 9.18796 14 9.40039 14C9.61284 13.9998 9.9197 13.8197 10.1406 13.3037L10.1748 13.2373C10.2649 13.0915 10.4248 13.0001 10.5996 13C10.7997 13 10.9808 13.1198 11.0596 13.3037C11.2806 13.8198 11.5874 13.9999 11.7998 14C12.0122 14 12.319 13.8198 12.54 13.3037ZM12.54 9.30371C12.6486 9.05001 12.9425 8.93174 13.1963 9.04004C13.45 9.14863 13.5683 9.44253 13.46 9.69629C13.1651 10.3853 12.589 11 11.7998 11C11.3132 10.9999 10.908 10.7663 10.5996 10.4258C10.2913 10.7661 9.88667 10.9999 9.40039 11C8.91365 11 8.50769 10.7665 8.19922 10.4258C7.89083 10.7661 7.48636 11 7 11C6.72386 11 6.5 10.7761 6.5 10.5C6.5 10.2239 6.72386 10 7 10C7.21245 10 7.51918 9.8199 7.74023 9.30371L7.77441 9.2373C7.86451 9.09126 8.02513 9 8.2002 9C8.40022 9.00008 8.58145 9.11981 8.66016 9.30371C8.88121 9.8198 9.18796 10 9.40039 10C9.61284 9.99978 9.9197 9.81969 10.1406 9.30371L10.1748 9.2373C10.2649 9.09147 10.4248 9.00014 10.5996 9C10.7997 9 10.9808 9.11975 11.0596 9.30371C11.2806 9.8198 11.5874 9.99989 11.7998 10C12.0122 10 12.319 9.81985 12.54 9.30371ZM12 5.5C12 5.77614 12.2239 6 12.5 6H14.793L12 3.20703V5.5Z"
    })
  });
}
function QN(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M7.2705 3.0498C11.1054 1.5437 15.4369 3.42942 16.9473 7.26367C18.4585 11.1003 16.5729 15.4359 12.7363 16.9473C8.89982 18.4583 4.56416 16.5736 3.05272 12.7373C1.54288 8.90435 3.42282 4.57201 7.25194 3.05663C7.25547 3.05522 7.25914 3.05413 7.26269 3.05273C7.26523 3.05172 7.26795 3.05079 7.2705 3.0498ZM8.64159 14.5283C8.05764 14.958 7.56418 15.4198 7.17772 15.8896C8.21355 16.3858 9.37633 16.6096 10.5508 16.5098C10.2224 16.2862 9.89754 16.0029 9.58202 15.6748C9.26312 15.3432 8.94744 14.9583 8.64159 14.5283ZM13.1572 12.5351C12.5305 12.6659 11.8818 12.8585 11.2275 13.1162C10.5729 13.3741 9.96666 13.6758 9.41894 14.0078C9.6946 14.3937 9.97385 14.7371 10.2539 15.0283C10.7036 15.4959 11.1332 15.8156 11.5117 15.9863C11.8879 16.1559 12.1765 16.1643 12.3935 16.0791C12.6107 15.9936 12.8179 15.7903 12.9775 15.4092C13.1379 15.0262 13.2342 14.4991 13.2441 13.8506C13.2503 13.4466 13.2187 13.0053 13.1572 12.5351ZM3.63768 8.51855C3.34594 9.76629 3.4167 11.1121 3.92186 12.3945C4.42675 13.6762 5.29203 14.7083 6.35546 15.4219C6.82009 14.8304 7.4201 14.2628 8.12694 13.748C7.6691 12.9972 7.2458 12.1466 6.88378 11.2275C6.52163 10.3082 6.25055 9.397 6.07323 8.53515C5.20566 8.64053 4.38055 8.63422 3.63768 8.51855ZM16.081 12.3828C15.4777 12.3027 14.8015 12.3016 14.081 12.3857C14.1506 12.9087 14.1838 13.4053 14.1767 13.8652C14.1698 14.3208 14.124 14.75 14.0361 15.1377C14.9636 14.4096 15.6617 13.4524 16.081 12.3828ZM11.0947 6.7705C10.4885 7.14026 9.82394 7.47239 9.11425 7.75195C8.40436 8.03157 7.69176 8.2418 6.99608 8.38476C7.16147 9.17591 7.41289 10.0225 7.75292 10.8857C8.09272 11.7483 8.48601 12.5376 8.90429 13.2285C9.51056 12.8587 10.176 12.5276 10.8857 12.248C11.5954 11.9685 12.3075 11.7572 13.0029 11.6143C12.8376 10.8236 12.5869 9.97794 12.2471 9.11523C11.907 8.25206 11.5133 7.46188 11.0947 6.7705ZM13.6426 4.57714C13.178 5.16855 12.5788 5.73625 11.8721 6.25097C12.3302 7.00222 12.754 7.85307 13.1162 8.77245C13.4782 9.69152 13.7485 10.6024 13.9258 11.4639C14.7932 11.3584 15.6185 11.3649 16.3613 11.4805C16.6528 10.233 16.5841 8.88752 16.0791 7.60546C15.5738 6.32297 14.707 5.29067 13.6426 4.57714ZM5.9619 4.86327C5.03547 5.59096 4.33712 6.54756 3.91796 7.6162C4.52106 7.69641 5.19677 7.69821 5.91698 7.61425C5.84736 7.09104 5.81616 6.59385 5.82323 6.13378C5.83026 5.679 5.87418 5.25038 5.9619 4.86327ZM8.48827 4.01367C8.11174 3.8439 7.82256 3.83644 7.60546 3.92187C7.38849 4.0075 7.182 4.20998 7.02245 4.59081C6.86212 4.97369 6.76585 5.50006 6.75585 6.14843C6.74965 6.55226 6.78027 6.99382 6.84179 7.46386C7.46863 7.33317 8.11803 7.14252 8.77245 6.88476C9.42675 6.62702 10.0316 6.32305 10.5791 5.9912C10.3036 5.6057 10.0259 5.26167 9.74608 4.9707C9.29651 4.50322 8.8667 4.18435 8.48827 4.01367ZM12.8223 4.10937C11.7866 3.61351 10.6234 3.3904 9.44921 3.49023C9.77744 3.71355 10.1026 3.99633 10.418 4.32421C10.7368 4.65579 11.0526 5.04068 11.3584 5.4707C11.9424 5.04095 12.4358 4.57931 12.8223 4.10937Z"
    })
  });
}
function JN(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M16.5 4C17.3284 4 18 4.67157 18 5.5V14.5C18 15.3284 17.3284 16 16.5 16H3.5C2.67157 16 2 15.3284 2 14.5V5.5C2 4.67157 2.67157 4 3.5 4H16.5ZM3.5 5C3.22386 5 3 5.22386 3 5.5V14.5C3 14.7761 3.22386 15 3.5 15H16.5C16.7761 15 17 14.7761 17 14.5V5.5C17 5.22386 16.7761 5 16.5 5H3.5ZM12.5 12C12.7761 12 13 12.2239 13 12.5C13 12.7761 12.7761 13 12.5 13H7.5C7.22386 13 7 12.7761 7 12.5C7 12.2239 7.22386 12 7.5 12H12.5ZM6.25 9.5C6.66421 9.5 7 9.83579 7 10.25C7 10.6642 6.66421 11 6.25 11C5.83579 11 5.5 10.6642 5.5 10.25C5.5 9.83579 5.83579 9.5 6.25 9.5ZM8.75 9.5C9.16421 9.5 9.5 9.83579 9.5 10.25C9.5 10.6642 9.16421 11 8.75 11C8.33579 11 8 10.6642 8 10.25C8 9.83579 8.33579 9.5 8.75 9.5ZM11.25 9.5C11.6642 9.5 12 9.83579 12 10.25C12 10.6642 11.6642 11 11.25 11C10.8358 11 10.5 10.6642 10.5 10.25C10.5 9.83579 10.8358 9.5 11.25 9.5ZM13.75 9.5C14.1642 9.5 14.5 9.83579 14.5 10.25C14.5 10.6642 14.1642 11 13.75 11C13.3358 11 13 10.6642 13 10.25C13 9.83579 13.3358 9.5 13.75 9.5ZM6.25 7C6.66421 7 7 7.33579 7 7.75C7 8.16421 6.66421 8.5 6.25 8.5C5.83579 8.5 5.5 8.16421 5.5 7.75C5.5 7.33579 5.83579 7 6.25 7ZM8.75 7C9.16421 7 9.5 7.33579 9.5 7.75C9.5 8.16421 9.16421 8.5 8.75 8.5C8.33579 8.5 8 8.16421 8 7.75C8 7.33579 8.33579 7 8.75 7ZM11.25 7C11.6642 7 12 7.33579 12 7.75C12 8.16421 11.6642 8.5 11.25 8.5C10.8358 8.5 10.5 8.16421 10.5 7.75C10.5 7.33579 10.8358 7 11.25 7ZM13.75 7C14.1642 7 14.5 7.33579 14.5 7.75C14.5 8.16421 14.1642 8.5 13.75 8.5C13.3358 8.5 13 8.16421 13 7.75C13 7.33579 13.3358 7 13.75 7Z"
    })
  });
}
function eL(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M8 14C8 14.5523 8.44772 15 9 15H9.5C9.77614 15 10 15.2239 10 15.5C10 15.7761 9.77614 16 9.5 16H9C8.40169 16 7.86651 15.7357 7.5 15.3193C7.13349 15.7357 6.59831 16 6 16H5.5C5.22386 16 5 15.7761 5 15.5C5 15.2239 5.22386 15 5.5 15H6C6.55228 15 7 14.5523 7 14V13.5L7.00098 6.5H7V6C7 5.44772 6.55228 5 6 5H5.5C5.22386 5 5 4.77614 5 4.5C5 4.22386 5.22386 4 5.5 4H6C6.59805 4 7.1335 4.26363 7.5 4.67969C7.8665 4.26363 8.40195 4 9 4H9.5C9.77614 4 10 4.22386 10 4.5C10 4.77614 9.77614 5 9.5 5H9C8.44772 5 8 5.44772 8 6V6.5H8.00098L8 13.5V14ZM5.5 7C5.77614 7 6 7.22386 6 7.5C6 7.77614 5.77614 8 5.5 8H3.5C3.22386 8 3 8.22386 3 8.5V11.5C3 11.7761 3.22386 12 3.5 12H5.5C5.77614 12 6 12.2239 6 12.5C6 12.7761 5.77614 13 5.5 13H3.5C2.67157 13 2 12.3284 2 11.5V8.5C2 7.67157 2.67157 7 3.5 7H5.5ZM16.5 7C17.3284 7 18 7.67157 18 8.5V11.5C18 12.3284 17.3284 13 16.5 13H9.5C9.22386 13 9 12.7761 9 12.5C9 12.2239 9.22386 12 9.5 12H16.5C16.7761 12 17 11.7761 17 11.5V8.5C17 8.22386 16.7761 8 16.5 8H9.5C9.22386 8 9 7.77614 9 7.5C9 7.22386 9.22386 7 9.5 7H16.5Z"
    })
  });
}
function tL(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M8.5 2C12.0899 2 15 4.91015 15 8.5C15 10.1149 14.4094 11.5908 13.4346 12.7275L17.8535 17.1465L17.918 17.2246C18.0461 17.4187 18.0244 17.6827 17.8535 17.8535C17.6827 18.0244 17.4187 18.0461 17.2246 17.918L17.1465 17.8535L12.7275 13.4346C11.5908 14.4094 10.1149 15 8.5 15C4.91015 15 2 12.0899 2 8.5C2 4.91015 4.91015 2 8.5 2ZM8.5 3C5.46243 3 3 5.46243 3 8.5C3 11.5376 5.46243 14 8.5 14C11.5376 14 14 11.5376 14 8.5C14 5.46243 11.5376 3 8.5 3Z"
    })
  });
}
function nL(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M10.5488 2C11.3503 2 12 2.64973 12 3.45117C12 3.64554 12.1376 3.85418 12.3848 3.95215C12.4534 3.97933 12.5215 4.00769 12.5889 4.03711L12.6797 4.06934C12.8914 4.12916 13.094 4.07583 13.2148 3.95508C13.7824 3.38817 14.7023 3.38882 15.2695 3.95605L16.0439 4.73047L16.1436 4.84082C16.6091 5.41137 16.5761 6.25346 16.0439 6.78516C15.9061 6.92297 15.8568 7.16748 15.9629 7.41016L16.0479 7.61523L16.0898 7.70215C16.1981 7.8943 16.3787 7.99998 16.5488 8C17.3503 8 18 8.64973 18 9.45117V10.5488C18 11.3503 17.3503 12 16.5488 12C16.3787 12 16.1982 12.1057 16.0898 12.2979L16.0479 12.3848C16.0206 12.4533 15.9923 12.5216 15.9629 12.5889C15.8567 12.8317 15.9059 13.0768 16.0439 13.2148C16.6113 13.7823 16.6113 14.7021 16.0439 15.2695L15.2695 16.0439C14.7021 16.6113 13.7823 16.6113 13.2148 16.0439C13.0941 15.9232 12.8914 15.87 12.6797 15.9297L12.5889 15.9629C12.5219 15.9921 12.4539 16.0198 12.3857 16.0469C12.1385 16.1449 12.0002 16.3534 12 16.5479C12 17.3496 11.3496 18 10.5479 18H9.45215C8.6504 18 8 17.3496 8 16.5479C7.99981 16.3776 7.89419 16.1969 7.70215 16.0889L7.61523 16.0469C7.5465 16.0197 7.4777 15.9914 7.41016 15.9619C7.16721 15.8561 6.92289 15.9062 6.78516 16.0439C6.25346 16.5761 5.41137 16.6091 4.84082 16.1436L4.73047 16.0439L3.95605 15.2695C3.38882 14.7023 3.38817 13.7824 3.95508 13.2148L4.00293 13.1582C4.089 13.0359 4.1206 12.8611 4.06934 12.6797L4.03711 12.5889C4.00769 12.5215 3.97933 12.4534 3.95215 12.3848C3.85418 12.1376 3.64554 12 3.45117 12C2.64973 12 2 11.3503 2 10.5488V9.45117C2 8.64973 2.64973 8 3.45117 8C3.64551 7.99998 3.85336 7.86221 3.95117 7.61523L4.03711 7.41016L4.06934 7.31934C4.12058 7.13786 4.0891 6.963 4.00293 6.84082L3.95508 6.78516C3.38796 6.21804 3.38796 5.29759 3.95508 4.73047L4.73047 3.95508L4.84082 3.85547C5.41121 3.39018 6.25345 3.42338 6.78516 3.95508C6.92296 4.09285 7.16718 4.14308 7.41016 4.03711C7.47794 4.00754 7.54625 3.97848 7.61523 3.95117C7.86221 3.85336 7.99998 3.64551 8 3.45117C8 2.64973 8.64973 2 9.45117 2H10.5488ZM9.45117 3C9.20202 3 9 3.20202 9 3.45117C8.99998 4.12476 8.54338 4.66017 7.9834 4.88184C7.92515 4.9049 7.86686 4.92814 7.80957 4.95312C7.25608 5.19449 6.55378 5.13969 6.07715 4.66309C5.92261 4.50854 5.68432 4.48855 5.50879 4.60449L5.43848 4.66309L4.66309 5.43848C4.48649 5.61507 4.48649 5.90055 4.66309 6.07715C5.10986 6.52395 5.18607 7.1692 4.99512 7.7041L4.95312 7.80957C4.92814 7.86686 4.9049 7.92515 4.88184 7.9834C4.66017 8.54338 4.12476 8.99998 3.45117 9C3.20202 9 3 9.20202 3 9.45117V10.5488C3 10.798 3.20202 11 3.45117 11C4.12476 11 4.65999 11.4569 4.88184 12.0166C4.90472 12.0743 4.92834 12.1317 4.95312 12.1885C5.1948 12.7421 5.13958 13.4449 4.66309 13.9219C4.48628 14.0988 4.48621 14.3856 4.66309 14.5625L5.4375 15.3369L5.50879 15.3955C5.6843 15.5112 5.92272 15.4914 6.07715 15.3369C6.55382 14.8599 7.25685 14.8044 7.81055 15.0459C7.86752 15.0707 7.92546 15.0943 7.9834 15.1172L8.08691 15.1631C8.59842 15.4071 8.99981 15.9165 9 16.5479C9 16.7973 9.20268 17 9.45215 17H10.5479C10.7973 17 11 16.7973 11 16.5479C11.0002 15.8742 11.4568 15.3391 12.0166 15.1172C12.0743 15.0943 12.1317 15.0707 12.1885 15.0459L12.2939 15.0039C12.8292 14.8126 13.4747 14.8898 13.9219 15.3369C14.0988 15.5138 14.3856 15.5138 14.5625 15.3369L15.3369 14.5625C15.5138 14.3856 15.5138 14.0988 15.3369 13.9219C14.86 13.445 14.8046 12.7424 15.0469 12.1885C15.0718 12.1315 15.0952 12.0735 15.1182 12.0156L15.1641 11.9121C15.4084 11.4013 15.9175 11 16.5488 11C16.798 11 17 10.798 17 10.5488V9.45117C17 9.20202 16.798 9 16.5488 9C15.9172 8.99998 15.4081 8.59825 15.1641 8.08691L15.1182 7.9834L15.0459 7.81055C14.8038 7.25675 14.8599 6.55381 15.3369 6.07715C15.4914 5.92272 15.5112 5.6843 15.3955 5.50879L15.3369 5.4375L14.5625 4.66309C14.4079 4.50844 14.169 4.48878 13.9932 4.60449L13.9219 4.66309C13.4449 5.13958 12.7421 5.1948 12.1885 4.95312L12.0166 4.88184C11.4569 4.65999 11 4.12476 11 3.45117C11 3.20202 10.798 3 10.5488 3H9.45117ZM10 7C11.6569 7 13 8.34315 13 10C13 11.6569 11.6569 13 10 13C8.34315 13 7 11.6569 7 10C7 8.34315 8.34315 7 10 7ZM10 8C8.89543 8 8 8.89543 8 10C8 11.1046 8.89543 12 10 12C11.1046 12 12 11.1046 12 10C12 8.89543 11.1046 8 10 8Z"
    })
  });
}
function rL(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M5.99999 13.5C6.55227 13.5 6.99998 13.9478 6.99999 14.5V16.5C6.99999 17.0523 6.55228 17.5 5.99999 17.5H3.99999C3.44771 17.5 2.99999 17.0523 2.99999 16.5V14.5C3 13.9478 3.44772 13.5 3.99999 13.5H5.99999ZM3.99999 16.5H5.99999V14.5H3.99999V16.5ZM16.5 15C16.7761 15 17 15.2239 17 15.5C17 15.7762 16.7761 16 16.5 16H9.49999C9.22386 16 8.99999 15.7762 8.99999 15.5C9.00001 15.2239 9.22387 15 9.49999 15H16.5ZM5.99999 8.00002C6.55227 8.00002 6.99998 8.44775 6.99999 9.00002V11C6.99999 11.5523 6.55228 12 5.99999 12H3.99999C3.44771 12 2.99999 11.5523 2.99999 11V9.00002C3 8.44775 3.44772 8.00003 3.99999 8.00002H5.99999ZM3.99999 11H5.99999V9.00002H3.99999V11ZM16.5 9.50002C16.7761 9.50002 17 9.72389 17 10C17 10.2762 16.7761 10.5 16.5 10.5H9.49999C9.22386 10.5 8.99999 10.2762 8.99999 10C9.00001 9.7239 9.22387 9.50003 9.49999 9.50002H16.5ZM6.12597 2.91798C6.30923 2.71156 6.62549 2.69282 6.83202 2.87599C7.03846 3.05925 7.05721 3.37551 6.87402 3.58205L4.65624 6.08205C4.56198 6.18816 4.42708 6.24925 4.28515 6.25002C4.14315 6.25078 4.0075 6.19113 3.9121 6.08596L2.87987 4.94728L2.81932 4.86525C2.701 4.66516 2.7351 4.40248 2.91405 4.24025C3.09293 4.07823 3.35742 4.06993 3.54491 4.20705L3.62011 4.27541L4.27733 5.00002L6.12597 2.91798ZM16.5 4.00002C16.7761 4.00002 17 4.22389 17 4.50002C17 4.77616 16.7761 5.00002 16.5 5.00002H9.49999C9.22386 5.00001 8.99999 4.77615 8.99999 4.50002C9.00001 4.22389 9.22387 4.00002 9.49999 4.00002H16.5Z"
    })
  });
}
function oL(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      fillRule: "evenodd",
      clipRule: "evenodd",
      d: "M9.56055 17C11.1381 16.9999 12.3211 15.5567 12.0117 14.0098L11.6094 12H13.8438C15.5431 12 16.836 10.4741 16.5566 8.79785L15.876 4.71582C15.6148 3.14873 14.2586 2 12.6699 2H4.5C3.67157 2 3 2.67157 3 3.5V9.76172C3.00013 10.42 3.4294 11.0016 4.05859 11.1953L5.19824 11.5459L5.33789 11.5928C6.02983 11.847 6.59327 12.3699 6.89746 13.0459L8.41113 16.4102L8.48047 16.5391C8.66235 16.8236 8.97898 17 9.32324 17H9.56055Z"
    })
  });
}
function iL(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      fillRule: "evenodd",
      clipRule: "evenodd",
      d: "M9.56055 2C11.1381 2.00009 12.3211 3.44332 12.0117 4.99023L11.6094 7H13.8438C15.5431 7 16.836 8.52594 16.5566 10.2021L15.876 14.2842C15.6148 15.8513 14.2586 17 12.6699 17H4.5C3.67157 17 3 16.3284 3 15.5V9.23828C3.00013 8.57996 3.4294 7.99838 4.05859 7.80469L5.19824 7.4541L5.33789 7.40723C6.02983 7.15302 6.59327 6.63008 6.89746 5.9541L8.41113 2.58984L8.48047 2.46094C8.66235 2.17643 8.97898 2.00002 9.32324 2H9.56055Z"
    })
  });
}
function aL(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M15.5 4C15.7761 4 16 4.22386 16 4.5V6.5C16 6.77614 15.7761 7 15.5 7C15.2239 7 15 6.77614 15 6.5V5H10.5V15H12C12.2761 15 12.5 15.2239 12.5 15.5C12.5 15.7761 12.2761 16 12 16H8C7.72386 16 7.5 15.7761 7.5 15.5C7.5 15.2239 7.72386 15 8 15H9.5V5H5V6.5C5 6.77614 4.77614 7 4.5 7C4.22386 7 4 6.77614 4 6.5V4.5C4 4.46557 4.00314 4.43189 4.00977 4.39941C4.05629 4.17145 4.25829 4 4.5 4H15.5Z",
      fill: "currentColor"
    })
  });
}
function sL(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M16.5 13C16.7761 13 17 13.2239 17 13.5V15.5C17 16.3284 16.3284 17 15.5 17H4.5C3.67157 17 3 16.3284 3 15.5V13.5C3 13.2239 3.22386 13 3.5 13C3.77614 13 4 13.2239 4 13.5V15.5C4 15.7761 4.22386 16 4.5 16H15.5C15.7761 16 16 15.7761 16 15.5V13.5C16 13.2239 16.2239 13 16.5 13ZM10 3C10.1428 3 10.2791 3.06122 10.374 3.16797L14.374 7.66797L14.4326 7.75C14.5492 7.95128 14.5127 8.21347 14.332 8.37402C14.1515 8.53433 13.8873 8.53961 13.7012 8.40039L13.626 8.33203L10.5 4.81445V13.5C10.5 13.7761 10.2761 14 10 14C9.72386 14 9.5 13.7761 9.5 13.5V4.81445L6.37402 8.33203C6.19064 8.53834 5.87437 8.55725 5.66797 8.37402C5.46166 8.19064 5.44275 7.87437 5.62598 7.66797L9.62598 3.16797L9.70508 3.09668C9.79001 3.03458 9.89298 3 10 3Z"
    })
  });
}
function cL(e2) {
  return (0, Me.jsx)(j, {
    ...e2,
    children: (0, Me.jsx)("path", {
      d: "M15.1465 4.14642C15.3418 3.95121 15.6583 3.95118 15.8536 4.14642C16.0487 4.34168 16.0488 4.65822 15.8536 4.85346L10.7071 9.99997L15.8536 15.1465C16.0487 15.3417 16.0488 15.6583 15.8536 15.8535C15.6828 16.0244 15.4187 16.0461 15.2247 15.918L15.1465 15.8535L10 10.707L4.85352 15.8535C4.65827 16.0486 4.34168 16.0486 4.14648 15.8535C3.95129 15.6583 3.95142 15.3418 4.14648 15.1465L9.293 9.99997L4.14648 4.85346C3.95142 4.65818 3.95129 4.34162 4.14648 4.14642C4.34168 3.95128 4.65825 3.95138 4.85352 4.14642L10 9.29294L15.1465 4.14642Z"
    })
  });
}
function lL({
  className: e2,
  variant: t2,
  size: n2 = "default",
  children: r2,
  disableAnimation: o2,
  ...i2
}) {
  const {
    width: a2,
    height: s2
  } = dL[n2], c2 = `${s2}px`, l2 = `${a2}px`, u2 = `calc(${c2} - 4px)`, d2 = `calc(${l2} - ${c2})`, {
    "data-force-hover": f2,
    "data-force-focus": h2,
    ...p2
  } = i2;
  return (0, Me.jsxs)("div", {
    className: g(
      "group/switch relative select-none cursor-pointer",
      "has-[:disabled]:pointer-events-none",
      e2
    ),
    "data-force-hover": f2,
    "data-force-focus": h2,
    children: [(0, Me.jsx)("input", {
      type: "checkbox",
      style: {
        width: l2,
        height: c2
      },
      className: "peer sr-only",
      role: "switch",
      "data-force-hover": f2,
      "data-force-focus": h2,
      ...p2,
      "aria-checked": i2.checked
    }), (0, Me.jsx)("div", {
      style: {
        width: l2,
        height: c2
      },
      className: g(fL, o2 && "!transition-none", hL.pill[t2 || "default"])
    }), (0, Me.jsx)("div", {
      style: {
        height: u2,
        width: u2,
        transform: `translateX(${i2.checked ? d2 : "0"})`
      },
      className: g(uL, o2 && "!transition-none", hL.circle[t2 || "default"]),
      children: r2
    })]
  });
}
var uL = g(
  "absolute flex items-center justify-center start-[2px] top-[2px] rounded-full transition-all ring-[0.5px] ring-inset",
  "group-hover/switch:ring-[1px]",
  "group-data-[force-hover=true]/switch:ring-[1px]",
  "peer-disabled:ring-[0px]"
), dL = {
  default: {
    width: 36,
    height: 20
  },
  small: {
    width: 28,
    height: 16
  }
}, fL = g(
  "rounded-full transition-all bg-bg-500 ring-[0.5px] ring-border-200",
  "group-hover/switch:ring-[1px]",
  "group-data-[force-hover=true]/switch:ring-[1px]",
  "peer-focus-visible:outline peer-focus-visible:outline-[1px] peer-focus-visible:outline-accent-100 peer-focus-visible:outline-offset-2",
  "peer-data-[force-focus=true]:outline peer-data-[force-focus=true]:outline-[1px] peer-data-[force-focus=true]:outline-accent-100 peer-data-[force-focus=true]:outline-offset-2",
  "peer-disabled:opacity-50 peer-disabled:ring-[0px]",
  "peer-checked:bg-accent-100 peer-checked:ring-[0px]",
  "group-hover/switch:peer-checked:ring-[1px] group-hover/switch:peer-checked:ring-accent-000",
  "group-data-[force-hover=true]/switch:peer-checked:ring-[1px] group-data-[force-hover=true]/switch:peer-checked:ring-accent-000"
), hL = {
  pill: {
    default: "",
    dark: g(
      "peer-checked:bg-text-100",
      "group-hover/switch:peer-checked:ring-text-100",
      "group-data-[force-hover=true]/switch:peer-checked:ring-text-100"
    )
  },
  circle: {
    default: g(
      "bg-white ring-border-200",
      "peer-checked:ring-[0px]",
      "group-hover/switch:peer-checked:ring-[0px]",
      "group-data-[force-hover=true]/switch:peer-checked:ring-[0px]"
    ),
    dark: g(
      "bg-white ring-bg-000",
      "peer-checked:ring-[0.5px]",
      "group-hover/switch:peer-checked:ring-[0.5px]",
      "group-data-[force-hover=true]/switch:peer-checked:ring-[0.5px]",
      "peer-disabled:peer-checked:ring-[0.5px]"
    )
  }
};
function pL({
  children: e2,
  className: t2
}) {
  return (0, Me.jsxs)("div", {
    className: g("flex items-start gap-1", t2),
    children: [(0, Me.jsx)(NO, {
      className: "text-danger-000 mt-0.5 shrink-0",
      size: 16
    }), (0, Me.jsx)("p", {
      className: "text-danger-000 text-sm",
      children: e2
    })]
  });
}
var mL = /[\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u00ff\u0100-\u017f]/g, gL = /[\u0300-\u036f\u20d0-\u20ff\ufe20-\ufe2f]/g, yL = {
  \u00C6: "Ae",
  \u00E6: "ae",
  \u00D0: "D",
  \u00F0: "d",
  \u00D8: "O",
  \u00F8: "o",
  \u00DE: "Th",
  \u00FE: "th",
  \u00DF: "ss",
  \u0110: "D",
  \u0111: "d",
  \u0126: "H",
  \u0127: "h",
  \u0131: "i",
  \u0132: "IJ",
  \u0133: "ij",
  \u0138: "k",
  \u013F: "L",
  \u0140: "l",
  \u0141: "L",
  \u0142: "l",
  \u0149: "'n",
  \u014A: "N",
  \u014B: "n",
  \u0152: "Oe",
  \u0153: "oe",
  \u0166: "T",
  \u0167: "t",
  \u017F: "s"
}, vL = /['\u2019]/g, bL = String.raw`\p{Lu}\p{Lt}`, _L = String.raw`\p{Ll}\p{Lm}\p{Lo}\p{M}`, wL = new RegExp([
  `[${bL}]?[${_L}]+`,
  `[${bL}]+(?=[${bL}][${_L}]|[^${bL}${_L}]|$)`,
  String.raw`\p{N}+`
].join("|"), "gu");
function xL(e2) {
  return ((function(e3) {
    return e3.replace(mL, (e4) => yL[e4] ?? e4.normalize("NFD").replace(gL, "")).replace(gL, "");
  })(e2).replace(vL, "").match(wL) ?? []).map((e3, t2) => {
    const n2 = e3.toLowerCase();
    return t2 === 0 ? n2 : (function(e4) {
      const t3 = e4.codePointAt(0);
      if (t3 === void 0) return e4;
      const n3 = String.fromCodePoint(t3);
      return n3.toUpperCase() + e4.slice(n3.length);
    })(n2);
  }).join("");
}
var EL = (0, Re.forwardRef)(({
  label: e2,
  id: t2,
  required: n2,
  className: r2
}, o2) => e2 ? (0, Me.jsxs)("label", {
  htmlFor: t2,
  className: g("text-text-200 mb-1 block font-base", r2),
  ref: o2,
  children: [e2, n2 && (0, Me.jsx)("span", {
    "aria-hidden": "true",
    className: "ml-1 text-danger-000",
    children: "*"
  })]
}) : null);
function CL({
  label: e2,
  id: t2
}) {
  const n2 = (0, Re.useId)();
  return t2 || (e2 && typeof e2 == "string" ? `${xL(e2)}_${n2}` : n2);
}
EL.displayName = "Label";
var SL = Df(
  `bg-bg-000
  border
  border-border-300
  hover:border-border-200
  transition-colors
  placeholder:text-text-500
  can-focus
  disabled:cursor-not-allowed
  disabled:opacity-50
  font-large
  `,
  {
    variants: {
      size: {
        default: "h-9 px-3 py-2 rounded-lg",
        sm: "h-8 rounded-md px-3 font-small",
        lg: "h-11 px-3 rounded-[0.6rem]"
      },
      error: {
        true: "!border-danger-200/50 hover:!border-danger-200/90 focus:!border-danger-200"
      }
    },
    defaultVariants: {
      size: "default"
    }
  }
), RL = (0, Re.forwardRef)(({
  autoFocus: e2,
  className: t2,
  id: n2,
  label: r2,
  secondaryLabel: o2,
  size: i2 = "default",
  error: a2,
  type: s2,
  value: c2,
  labelClassName: l2,
  onChange: u2,
  onValueChange: d2,
  automaticallyFocusAndSelect: f2,
  prepend: h2,
  append: p2,
  ...m2
}, y2) => {
  const v2 = g(SL({
    size: i2,
    error: a2,
    className: t2
  }), t2), b2 = CL({
    id: n2,
    label: r2
  }), _2 = (0, Re.useRef)(null);
  (0, Re.useEffect)(() => {
    f2 && (_2.current?.focus(), _2.current?.select());
  }, []);
  const w2 = !(h2 || p2);
  return (0, Me.jsxs)(Me.Fragment, {
    children: [r2 && (0, Me.jsx)(EL, {
      label: r2,
      id: b2,
      required: m2.required,
      className: l2
    }), (h2 || p2) && (0, Me.jsxs)("div", {
      className: g(v2, "inline-flex cursor-text items-stretch gap-2 can-focus-within"),
      onClick: () => _2.current?.focus(),
      children: [h2 && (0, Me.jsx)("div", {
        className: "flex items-center",
        children: h2
      }), (0, Me.jsx)("input", {
        id: b2,
        autoFocus: e2,
        type: s2,
        className: "w-full placeholder:text-text-500 m-0 bg-transparent p-0 hide-focus-ring disabled:cursor-not-allowed disabled:opacity-50",
        ref: so(y2, _2),
        value: c2,
        onChange: (e3) => {
          u2?.(e3), d2?.(e3.target.value);
        },
        ...m2
      }), p2 && (0, Me.jsx)("div", {
        className: g("flex items-center", i2 === "default" && "-mr-2", i2 === "sm" && "-mr-2", i2 === "lg" && "-mr-1.5"),
        children: p2
      })]
    }), w2 && (0, Me.jsx)("input", {
      id: b2,
      autoFocus: e2,
      type: s2,
      className: v2,
      ref: so(y2, _2),
      value: c2,
      onChange: (e3) => {
        u2?.(e3), d2?.(e3.target.value);
      },
      ...m2
    }), o2 && (0, Me.jsx)("div", {
      className: "text-text-400 mt-1 text-sm",
      children: o2
    })]
  });
});
function kL({
  placeholders: e2,
  isShown: t2,
  className: n2,
  interval: r2 = 6e3,
  ariaHidden: o2
}) {
  const [i2, a2] = (0, Re.useState)(0);
  return (0, Re.useEffect)(() => {
    if (t2) {
      const t3 = setInterval(() => {
        a2((t4) => (t4 + 1) % e2.length);
      }, r2);
      return () => clearInterval(t3);
    }
  }, [e2.length, r2, t2]), (0, Me.jsx)("div", {
    "aria-hidden": o2 ?? !0,
    className: g(
      "absolute top-0 left-0 right-0 bottom-0 w-full h-full p-3 pointer-events-none",
      !t2 && "opacity-0",
      n2
    ),
    children: (0, Me.jsx)(Wx, {
      children: (0, Me.jsx)(pC.p, {
        initial: {
          opacity: 0,
          y: 4
        },
        animate: {
          opacity: 1,
          y: 0,
          transition: {
            delay: 0.3
          }
        },
        exit: {
          opacity: 0,
          y: -4
        },
        className: "break-words absolute",
        children: e2[i2]
      }, i2)
    })
  });
}
RL.displayName = "TextInput";
var AL = Df(
  `bg-bg-000
  border
  border-border-300
  p-3
  leading-5
  rounded-[0.6rem]
  transition-colors
  hover:border-border-200
  read-only:hover:border-border-300
  placeholder:text-text-500
  can-focus
  disabled:cursor-not-allowed
  disabled:opacity-50
  read-only:opacity-50
  whitespace-pre-wrap
  resize-none
  row-start-1
  row-end-2
  col-start-1
  col-end-2
  `,
  {
    variants: {},
    defaultVariants: {}
  }
), PL = (0, Re.forwardRef)(({
  id: e2,
  className: t2,
  rows: n2,
  minRows: r2,
  label: o2,
  insetLabel: i2,
  value: a2,
  labelClassName: s2,
  error: c2,
  onChange: l2,
  onValueChange: u2,
  customScrollbar: d2,
  fullHeight: f2,
  placeholder: h2,
  ...p2
}, m2) => {
  const y2 = CL({
    id: e2,
    label: o2
  }), v2 = o2 ? (0, Me.jsx)(EL, {
    label: o2,
    id: y2,
    required: p2.required,
    className: g(s2, i2 && "!text-text-400 absolute left-3 top-2 font-small-bold")
  }) : null, b2 = g(
    AL({
      className: t2
    }),
    i2 && "pt-7",
    d2 && `
  overflow-x-visible
  overflow-y-auto
  scroll-pb-6
  min-h-[0px]
  [scrollbar-color:hsl(var(--text-500))]
  scroll-smooth
  overscroll-contain
  [-webkit-overflow-scrolling:touch]
  [&::-webkit-scrollbar]:mt-4
  [&::-webkit-scrollbar]:w-[0.25rem]
  [&::-webkit-scrollbar-track]:bg-transparent
  [&::-webkit-scrollbar-track]:my-1
  [&::-webkit-scrollbar-thumb]:rounded-[1em]
  [&::-webkit-scrollbar-thumb]:border-[0.25rem]
  [&::-webkit-scrollbar-thumb]:border-transparent
  [&::-webkit-scrollbar-thumb]:bg-clip-padding
  [&::-webkit-scrollbar-thumb]:bg-text-500/80
  [&::-webkit-scrollbar-thumb:hover]:bg-text-500
  [&.has-bottom-scroll]:[mask-image:linear-gradient(to_top,rgba(0,0,0,0)_0%,_rgba(0,0,0,1)_3%)]
  `,
    c2 && "!border-danger-200/50 hover:!border-danger-200/90 focus:!border-danger-200"
  ), _2 = (0, Me.jsxs)("div", {
    "aria-hidden": "true",
    className: g(b2, "cds-text-entry-floored pointer-events-none invisible"),
    children: [a2, " "]
  });
  return (0, Me.jsxs)("div", {
    className: g("group relative", f2 && "h-full"),
    children: [v2, (0, Me.jsxs)("div", {
      className: g("grid", f2 && "h-full"),
      children: [!n2 && _2, (0, Me.jsx)("textarea", {
        id: y2,
        ref: m2,
        className: b2,
        rows: r2 || n2,
        value: a2,
        onChange: (e3) => {
          l2?.(e3), u2?.(e3.target.value);
        },
        "data-1p-ignore": !0,
        ...h2 && Array.isArray(h2) ? {} : {
          placeholder: h2
        },
        ...p2
      })]
    }), Array.isArray(h2) && (0, Me.jsx)(kL, {
      placeholders: h2,
      isShown: !a2,
      className: "text-text-500 leading-5"
    }), c2 && typeof c2 == "string" && (0, Me.jsx)("div", {
      className: "bg-danger-100 text-oncolor-100 absolute bottom-0 right-0 rounded-ee-lg rounded-ss-md px-1.5 py-1 text-right font-small-bold",
      children: c2
    })]
  });
});
function OL(e2) {
  return (e2 ?? []).map((e3) => typeof e3 == "string" ? {
    model: e3,
    name: e3
  } : e3);
}
function TL(e2) {
  return !e2.evalMode && e2.backendSelectorEnabled && e2.serverStateResolved && !!e2.serverSelectedModel;
}
function jL(e2) {
  return !!TL(e2) && !e2.sessionModelPicked && !e2.usingFallbackNonStickyModel && (!e2.urlModel || !e2.options.some((t2) => t2.model === e2.urlModel));
}
PL.displayName = "TextArea";
var ML = 1e3;
function DL(e2) {
  if (e2.evalMode || e2.urlModel || e2.windowLaunch || e2.gateExpired) return !1;
  if (!e2.featuresReady) return !0;
  if (!e2.backendSelectorEnabled) return !1;
  const t2 = !TL(e2) || e2.selectedModel === e2.serverSelectedModel;
  return !(e2.serverStateResolved && t2);
}
function NL(e2) {
  return e2.evalMode || e2.usingFallbackNonStickyModel || e2.sessionModelPicked ? null : e2.options.length ? e2.options.some((t2) => t2.model === e2.selectedModel) ? null : e2.serverSelectedModel ? {
    model: e2.serverSelectedModel,
    stickyUpdate: e2.serverSelectedModel
  } : e2.stickyModel ? {
    model: e2.stickyModel
  } : e2.defaultModel ? {
    model: e2.defaultModel,
    stickyUpdate: null
  } : null : null;
}
var LL = "chrome";
async function IL(e2, t2) {
  return E.fetch(`/api/organizations/${e2}/model_selector_state/${LL}`, {
    method: "PATCH",
    body: JSON.stringify(t2)
  });
}
function $L(e2) {
  const t2 = e2.match(/^(.+)\[fast\]$/);
  return {
    baseModel: t2 ? t2[1] : e2,
    hasFastTag: !!t2
  };
}
function FL(e2) {
  return $L(e2).baseModel;
}
function VL() {
  const {
    data: e2
  } = HO(), t2 = e2?.organization?.uuid, n2 = I("chrome_ext_backend_model_selector", !1), r2 = mc({
    queryKey: ["modelSelector", t2],
    queryFn: () => (async function(e3) {
      return E.fetch(`/api/organizations/${e3}/model_selector/${LL}`, {
        method: "GET"
      });
    })(t2),
    enabled: n2 && !!t2,
    retry: !1,
    staleTime: 3e5,
    gcTime: 6e5
  });
  return {
    data: r2.data,
    isLoading: r2.isLoading,
    isResolved: !n2 || r2.isSuccess || r2.isError,
    error: r2.error,
    organizationUuid: t2,
    enabled: n2
  };
}
var zL = ["low", "medium", "high"], BL = /* @__PURE__ */ new Set(["deprecated", "legacy"]);
function UL(e2) {
  const t2 = e2.thinking?.effort_options?.map((e3) => e3.id);
  if (!t2?.length) return;
  const n2 = t2.filter((e3) => zL.includes(e3));
  return n2.length ? n2 : void 0;
}
var HL = {};
function WL() {
  const e2 = I("chrome_ext_models", HL), {
    data: t2,
    enabled: n2
  } = VL();
  return (0, Re.useMemo)(() => {
    const r2 = (function(e3, t3) {
      const n3 = e3?.model_selector_config?.[0];
      if (!n3?.models?.length) return t3;
      const r3 = Array.isArray(t3.options) ? OL(t3.options) : [], o2 = new Map(r3.map((e4) => [e4.model, e4])), i2 = n3.models.filter((e4) => o2.has(e4.id) && !BL.has(e4.section ?? "") && !e4.disabled_reason).map((e4) => {
        const t4 = o2.get(e4.id);
        return {
          model: e4.id,
          name: e4.name,
          description: e4.description ?? t4?.description,
          notice_text: e4.notice_text ?? t4?.notice_text,
          overflow: e4.section ? e4.section === "overflow" : t4?.overflow,
          effort_options: UL(e4) ?? t4?.effort_options,
          xml_system_reminders: t4?.xml_system_reminders,
          prefix_locked: t4?.prefix_locked,
          capabilities: t4?.capabilities,
          knowledgeCutoff: t4?.knowledgeCutoff,
          slow_kb_warning_threshold: t4?.slow_kb_warning_threshold
        };
      });
      if (!i2.length) return t3;
      const a2 = i2.find((e4) => !e4.overflow)?.model ?? i2[0]?.model ?? t3.default;
      return {
        ...t3,
        default: a2,
        options: i2
      };
    })(t2, e2);
    return n2 && r2.default_model_override_id !== void 0 ? {
      ...r2,
      default_model_override_id: void 0
    } : r2;
  }, [t2, e2, n2]);
}
function KL() {
  const e2 = WL(), {
    data: t2
  } = VL();
  return (0, Re.useMemo)(() => (function(e3, t3, n2) {
    const r2 = e3?.model_selector_state?.[0]?.model;
    if (r2 && t3.some((e4) => e4.model === r2) && (n2 || !$L(r2).hasFastTag)) return r2;
  })(t2, OL(e2.options), !1), [t2, e2.options]);
}
var XL = {
  repeatType: void 0,
  specificTime: void 0,
  specificDate: void 0,
  dayOfWeek: void 0,
  dayOfMonth: void 0,
  monthAndDay: void 0,
  model: void 0
};
function GL(e2, {
  defaultRepeatType: t2 = "once",
  defaultDayOfWeek: n2 = 0,
  preferredModel: r2,
  isEdit: o2 = !0
} = {}) {
  const i2 = s(), a2 = WL(), c2 = KL(), [l2, u2] = (0, Re.useState)(e2?.repeatType && e2.repeatType !== "none" ? e2.repeatType : t2), d2 = (0, Re.useCallback)((e3) => u2(e3 ?? "none"), []), [f2, h2] = (0, Re.useState)(e2?.specificTime || "09:00"), [p2, m2] = (0, Re.useState)(e2?.dayOfWeek ?? n2), [g2, y2] = (0, Re.useState)(e2?.dayOfMonth || 1), [v2, b2] = (e2?.monthAndDay ?? "").split("-"), [_2, w2] = (0, Re.useState)(parseInt(v2) || 1), [x2, E2] = (0, Re.useState)(parseInt(b2) || 1), [C2, S2] = (0, Re.useState)(() => {
    const t3 = e2?.specificDate;
    return t3 && t3 >= z() ? t3 : "";
  }), [R2, k2] = (0, Re.useState)(e2?.url || ""), [A2, P2] = (0, Re.useState)(""), O2 = (0, Re.useCallback)((e3) => {
    k2(e3), P2("");
  }, []), [T2, j2] = (0, Re.useState)(e2?.model || r2 || c2 || a2.default || "claude-sonnet-4-5-20250929"), M2 = o2 && e2?.repeatType === "once" && typeof e2.specificDate == "string" && e2.specificDate < z() ? e2.specificDate : void 0;
  return {
    repeatType: l2,
    setRepeatType: d2,
    specificTime: f2,
    setSpecificTime: h2,
    specificDate: C2,
    setSpecificDate: S2,
    dayOfWeek: p2,
    setDayOfWeek: m2,
    dayOfMonth: g2,
    setDayOfMonth: y2,
    month: _2,
    setMonth: w2,
    day: x2,
    setDay: E2,
    url: R2,
    setUrl: O2,
    urlError: A2,
    model: T2,
    setModel: j2,
    modelConfig: a2,
    output: (0, Re.useCallback)(() => ({
      repeatType: l2,
      specificTime: f2,
      specificDate: l2 === "once" ? C2 || (M2 ?? "") : void 0,
      dayOfWeek: l2 === "weekly" ? p2 : void 0,
      dayOfMonth: l2 === "monthly" ? g2 : void 0,
      monthAndDay: l2 === "annually" ? `${String(_2).padStart(2, "0")}-${String(x2).padStart(2, "0")}` : void 0,
      url: R2.trim() || void 0,
      model: T2
    }), [l2, f2, C2, M2, p2, g2, _2, x2, R2, T2]),
    validateUrl: (0, Re.useCallback)(() => {
      const e3 = R2.trim();
      if (!e3) return !0;
      if (!e3.startsWith("http://") && !e3.startsWith("https://")) return P2(i2.formatMessage({
        defaultMessage: "URL must start with http:// or https://",
        id: "PMPIVxGCgO"
      })), !1;
      try {
        return new URL(e3), !0;
      } catch {
        return P2(i2.formatMessage({
          defaultMessage: "Invalid URL format",
          id: "Zx2+7F8Kf5"
        })), !1;
      }
    }, [R2, i2]),
    missingDate: l2 === "once" && !C2 && !M2
  };
}
function qL() {
  const e2 = I($, null), t2 = p(), [n2, , r2] = ON(N.SKILL_MIGRATION_DONE), [o2, , i2] = ON(N.DEV_SKILL_MIGRATION_MODE), [a2, , s2] = ON(N.SKILL_CUTOVER_APPLIED, !1), c2 = r2 && i2 && s2;
  return c2 && n2 ? t2 || C(o2) !== null ? {
    active: T(e2, o2) === "live",
    loaded: c2
  } : {
    active: !!a2,
    loaded: c2
  } : {
    active: !1,
    loaded: c2
  };
}
function ZL() {
  return qL().active;
}
function YL(e2, t2) {
  if (t2.options) {
    for (const o2 of t2.options)
      if (typeof o2 != "string" && o2.model === e2)
        return o2.name;
  }
  if (t2.models) {
    const n3 = t2.models.find((t3) => t3.model === e2);
    if (n3) return n3.name;
  }
  const n2 = t2.modelFallbacks?.[e2];
  if (n2) return n2.currentModelName;
  const r2 = e2.match(/claude-(sonnet|opus|haiku)-(\d+(?:\.\d+)?)/i);
  return r2 ? `${r2[1].charAt(0).toUpperCase() + r2[1].slice(1)} ${r2[2]}` : e2;
}
function QL({
  value: e2,
  onChange: t2,
  options: n2,
  placeholder: r2 = "Select...",
  disabled: o2 = !1,
  className: i2,
  label: a2
}) {
  const [s2, c2] = (0, Re.useState)(!1), [l2, u2] = (0, Re.useState)("bottom"), d2 = (0, Re.useRef)(
    null
  ), f2 = (0, Re.useRef)(null), h2 = n2.find((t3) => t3.value === e2);
  return (0, Re.useEffect)(() => {
    const e3 = (e4) => {
      d2.current && !d2.current.contains(e4.target) && c2(!1);
    };
    return s2 && document.addEventListener("mousedown", e3), () => {
      document.removeEventListener("mousedown", e3);
    };
  }, [s2]), (0, Me.jsxs)("div", {
    className: i2,
    children: [a2 && (0, Me.jsx)("label", {
      className: "block font-base text-text-200 mb-1",
      children: a2
    }), (0, Me.jsxs)("div", {
      ref: d2,
      className: "relative",
      children: [(0, Me.jsxs)("button", {
        ref: f2,
        type: "button",
        onClick: () => {
          if (!o2) {
            if (f2.current) {
              const e3 = f2.current.getBoundingClientRect(), t3 = window.innerHeight - e3.bottom, r3 = e3.top;
              t3 < Math.min(240, 40 * n2.length + 16) && r3 > t3 ? u2("top") : u2(
                "bottom"
              );
            }
            c2(!s2);
          }
        },
        disabled: o2,
        className: g(
          "w-full h-9 px-3 py-2 text-left",
          "border border-border-300 rounded-lg",
          "bg-bg-000 text-text-100 text-sm",
          "flex items-center justify-between",
          "transition-colors can-focus",
          !o2 && "hover:border-border-200 cursor-pointer",
          s2 && "border-border-200",
          o2 && "opacity-50 cursor-not-allowed bg-bg-100"
        ),
        children: [(0, Me.jsxs)("span", {
          className: "flex items-center gap-2",
          children: [h2?.icon, (0, Me.jsx)("span", {
            className: h2 || r2 ? "" : "text-text-400",
            children: h2?.label || r2
          })]
        }), (0, Me.jsx)($N, {
          size: 16,
          className: "text-text-400"
        })]
      }), s2 && (0, Me.jsx)("div", {
        className: g(
          "absolute z-dropdown w-full bg-bg-000 border-0.5 border-border-200 rounded-xl backdrop-blur-xl shadow-[0px_2px_8px_0px_hsl(var(--always-black)/8%)] dark:shadow-[0px_2px_8px_0px_hsl(var(--always-black)/24%)] p-1.5 max-h-60 overflow-auto",
          l2 === "bottom" ? "mt-1 top-full" : "mb-1 bottom-full"
        ),
        children: n2.map((n3) => (0, Me.jsxs)("button", {
          type: "button",
          onMouseDown: (e3) => e3.stopPropagation(),
          onClick: () => {
            return e3 = n3.value, t2(e3), void c2(!1);
            var e3;
          },
          className: g(
            "w-full px-2 py-2 text-left rounded-md transition-colors",
            "hover:bg-bg-200",
            "flex items-center justify-between",
            "font-base"
          ),
          children: [(0, Me.jsxs)("span", {
            className: "flex items-center gap-2",
            children: [n3.icon, (0, Me.jsx)("span", {
              className: "text-text-100",
              children: n3.label
            })]
          }), e2 === n3.value && (0, Me.jsx)(IN, {
            size: 16,
            className: "text-accent-100"
          })]
        }, n3.value))
      })]
    })]
  });
}
function JL(e2) {
  return /^([0-1]?[0-9]|2[0-3]):([0-5][0-9])$/.test(e2);
}
function eI(e2) {
  const t2 = e2.trim();
  if (JL(t2)) {
    const [e3, n3] = t2.split(":");
    return `${e3.padStart(2, "0")}:${n3}`;
  }
  const n2 = t2.match(/^(\d{1,2}):(\d{2})\s*(am|pm|AM|PM)$/);
  if (n2) {
    let e3 = parseInt(n2[1], 10);
    const t3 = n2[2], r2 = n2[3].toUpperCase();
    return e3 < 1 || e3 > 12 || parseInt(t3, 10) > 59 ? null : (r2 === "PM" && e3 !== 12 ? e3 += 12 : r2 === "AM" && e3 === 12 && (e3 = 0), `${e3.toString().padStart(2, "0")}:${t3}`);
  }
  return null;
}
function tI(e2) {
  if (!JL(e2)) return e2;
  const [t2, n2] = e2.split(":"), r2 = parseInt(t2, 10);
  return `${r2 === 0 ? 12 : r2 > 12 ? r2 - 12 : r2}:${n2} ${r2 < 12 ? "AM" : "PM"}`;
}
function nI({
  value: e2,
  onChange: t2,
  label: n2,
  className: r2
}) {
  const o2 = s(), [i2, a2] = (0, Re.useState)(tI(e2)), [c2, l2] = (0, Re.useState)(!1), [u2, d2] = (0, Re.useState)(null), f2 = (0, Re.useRef)(null), h2 = (0, Re.useRef)(null), p2 = [];
  for (let s2 = 0; s2 < 24; s2++)
    for (let e3 = 0; e3 < 60; e3 += 15) {
      const t3 = s2 === 0 ? 12 : s2 > 12 ? s2 - 12 : s2, n3 = s2 < 12 ? "AM" : "PM", r3 = `${s2.toString().padStart(2, "0")}:${e3.toString().padStart(2, "0")}`, o3 = `${t3}:${e3.toString().padStart(2, "0")} ${n3}`;
      p2.push({
        value: r3,
        label: o3
      });
    }
  (0, Re.useEffect)(() => {
    a2(tI(e2)), d2(null);
  }, [e2]), (0, Re.useEffect)(() => {
    const e3 = (e4) => {
      h2.current && !h2.current.contains(e4.target) && f2.current && !f2.current.contains(e4.target) && l2(!1);
    };
    return document.addEventListener("mousedown", e3), () => document.removeEventListener(
      "mousedown",
      e3
    );
  }, []);
  const m2 = (0, Re.useCallback)((e3) => {
    const n3 = e3.target.value;
    a2(n3), d2(null);
    const r3 = eI(n3);
    r3 && t2(r3);
  }, [t2]), g2 = (0, Re.useCallback)(() => {
    const n3 = eI(i2);
    n3 ? (a2(tI(n3)), t2(n3), d2(null)) : i2.trim() !== "" && (d2(o2.formatMessage({
      defaultMessage: "Invalid time format",
      id: "/6iExgDC34"
    })), a2(tI(e2)));
  }, [i2, t2, e2, o2]), y2 = (0, Re.useCallback)((e3) => {
    t2(e3), a2(tI(e3)), l2(!1), d2(null);
  }, [t2]), v2 = (0, Re.useCallback)((t3) => {
    t3.key === "Enter" ? (t3.preventDefault(), g2(), l2(!1)) : t3.key === "Escape" ? (l2(!1), a2(tI(
      e2
    )), d2(null)) : t3.key !== "ArrowDown" || c2 || l2(!0);
  }, [g2, c2, e2]);
  return (0, Me.jsxs)("div", {
    className: `relative ${r2 || ""}`,
    children: [n2 && (0, Me.jsx)("label", {
      className: "block font-ui-serif text-sm font-semibold text-text-200 mb-1",
      children: n2
    }), (0, Me.jsxs)("div", {
      className: "relative",
      children: [(0, Me.jsx)("input", {
        ref: f2,
        type: "text",
        value: i2,
        onChange: m2,
        onFocus: () => l2(!0),
        onBlur: g2,
        onKeyDown: v2,
        placeholder: o2.formatMessage({
          defaultMessage: "e.g., 9:30 AM or 14:00",
          id: "gFAHXgACot"
        }),
        className: "w-full h-9 px-3 py-2 border rounded-lg bg-bg-000 text-text-100 text-sm transition-colors can-focus hover:border-border-200 " + (u2 ? "border-danger-100" : "border-border-300")
      }), (0, Me.jsx)("button", {
        type: "button",
        onClick: () => l2(!c2),
        className: "absolute right-2 top-1/2 -translate-y-1/2 text-text-300 hover:text-text-100",
        tabIndex: -1,
        children: (0, Me.jsx)("svg", {
          className: "w-4 h-4",
          fill: "none",
          stroke: "currentColor",
          viewBox: "0 0 24 24",
          children: (0, Me.jsx)("path", {
            strokeLinecap: "round",
            strokeLinejoin: "round",
            strokeWidth: 2,
            d: "M19 9l-7 7-7-7"
          })
        })
      })]
    }), u2 && (0, Me.jsx)("p", {
      className: "text-xs text-danger-100 mt-1",
      children: u2
    }), c2 && (0, Me.jsx)("div", {
      ref: h2,
      className: "absolute z-dropdown w-full mt-1 max-h-48 overflow-auto bg-bg-000 border-0.5 border-border-200 rounded-xl backdrop-blur-xl shadow-[0px_2px_8px_0px_hsl(var(--always-black)/8%)] dark:shadow-[0px_2px_8px_0px_hsl(var(--always-black)/24%)] p-1.5",
      children: p2.map((t3) => (0, Me.jsx)("button", {
        type: "button",
        onMouseDown: (e3) => {
          e3.preventDefault(), e3.stopPropagation(), y2(t3.value);
        },
        className: `w-full text-left px-2 py-2 rounded-md transition-colors hover:bg-bg-200 text-sm
                ` + (t3.value === e2 ? "bg-bg-200 text-text-100" : "text-text-100"),
        children: t3.label
      }, t3.value))
    })]
  });
}
function rI(e2) {
  return e2 === 1 || e2 === 21 || e2 === 31 ? "st" : e2 === 2 || e2 === 22 ? "nd" : e2 === 3 || e2 === 23 ? "rd" : "th";
}
var oI = Array.from({
  length: 31
}, (e2, t2) => {
  const n2 = t2 + 1;
  return {
    value: String(n2),
    label: `${n2}${rI(n2)}`
  };
});
function iI({
  form: e2,
  scheduleEnabled: t2,
  setScheduleEnabled: n2,
  hideScheduleToggle: r2 = !1,
  showUrlError: o2 = !0,
  showDateError: i2 = !1,
  compact: a2 = !1,
  hideModel: c2 = !1,
  scheduleUnavailable: u2
}) {
  const d2 = s(), f2 = [d2.formatMessage({
    defaultMessage: "Sunday",
    id: "mJR06Pgp0X"
  }), d2.formatMessage({
    defaultMessage: "Monday",
    id: "azMsfMtNvt"
  }), d2.formatMessage({
    defaultMessage: "Tuesday",
    id: "YAgYL60fLm"
  }), d2.formatMessage({
    defaultMessage: "Wednesday",
    id: "lxblglMBAV"
  }), d2.formatMessage({
    defaultMessage: "Thursday",
    id: "qAhUUOIWbF"
  }), d2.formatMessage({
    defaultMessage: "Friday",
    id: "QrihTZnk0x"
  }), d2.formatMessage({
    defaultMessage: "Saturday",
    id: "WMNHPhDie+"
  })], h2 = [d2.formatMessage({
    defaultMessage: "January",
    id: "t8QlFE5KKF"
  }), d2.formatMessage({
    defaultMessage: "February",
    id: "0TR0PDvKax"
  }), d2.formatMessage({
    defaultMessage: "March",
    id: "T5W0CVKXi6"
  }), d2.formatMessage({
    defaultMessage: "April",
    id: "h7xti1PjS7"
  }), d2.formatMessage({
    defaultMessage: "May",
    id: "zUpHdfwzIp"
  }), d2.formatMessage({
    defaultMessage: "June",
    id: "xBaHKeE0uO"
  }), d2.formatMessage({
    defaultMessage: "July",
    id: "NGWumBAsap"
  }), d2.formatMessage({
    defaultMessage: "August",
    id: "lINtN6vYsg"
  }), d2.formatMessage({
    defaultMessage: "September",
    id: "TFf5u+qBgM"
  }), d2.formatMessage({
    defaultMessage: "October",
    id: "EuK7yRq90M"
  }), d2.formatMessage({
    defaultMessage: "November",
    id: "pn+jQDsOvh"
  }), d2.formatMessage({
    defaultMessage: "December",
    id: "SsiZK7n81x"
  })], p2 = (e2.modelConfig.options || []).map((t3) => typeof t3 == "string" ? {
    model: t3,
    name: YL(t3, e2.modelConfig)
  } : t3), m2 = (0, Me.jsx)("div", {
    className: "flex-1",
    children: (0, Me.jsx)(nI, {
      value: e2.specificTime,
      onChange: e2.setSpecificTime
    })
  }), g2 = (0, Me.jsxs)(Me.Fragment, {
    children: [e2.repeatType === "once" && (0, Me.jsx)("div", {
      className: "flex-1",
      children: (0, Me.jsx)("input", {
        type: "date",
        value: e2.specificDate,
        onChange: (t3) => e2.setSpecificDate(t3.target.value),
        min: z(),
        className: "w-full bg-bg-000 border border-border-300 hover:border-border-200 transition-colors can-focus text-sm h-9 px-3 py-2 rounded-lg"
      })
    }), e2.repeatType === "weekly" && (0, Me.jsx)("div", {
      className: "flex-1",
      children: (0, Me.jsx)(QL, {
        value: String(e2.dayOfWeek),
        onChange: (t3) => e2.setDayOfWeek(Number(t3)),
        options: f2.map((e3, t3) => ({
          value: String(t3),
          label: e3
        }))
      })
    }), e2.repeatType === "monthly" && (0, Me.jsx)("div", {
      className: "flex-1",
      children: (0, Me.jsx)(QL, {
        value: String(e2.dayOfMonth),
        onChange: (t3) => e2.setDayOfMonth(Number(t3)),
        options: oI
      })
    }), e2.repeatType === "annually" && (0, Me.jsxs)(Me.Fragment, {
      children: [(0, Me.jsx)("div", {
        className: "flex-1",
        children: (0, Me.jsx)(QL, {
          value: String(e2.month),
          onChange: (t3) => e2.setMonth(Number(t3)),
          options: h2.map((e3, t3) => ({
            value: String(t3 + 1),
            label: e3
          }))
        })
      }), (0, Me.jsx)("div", {
        className: "flex-1",
        children: (0, Me.jsx)(QL, {
          value: String(e2.day),
          onChange: (t3) => e2.setDay(Number(t3)),
          options: oI
        })
      })]
    })]
  }), y2 = (0, Me.jsx)("div", {
    className: "flex-1",
    children: (0, Me.jsx)(QL, {
      value: e2.repeatType === "none" ? "once" : e2.repeatType,
      onChange: (t3) => e2.setRepeatType(t3),
      options: [{
        value: "once",
        label: d2.formatMessage({
          defaultMessage: "Once",
          id: "DqTQOpG2Me"
        })
      }, {
        value: "daily",
        label: d2.formatMessage({
          defaultMessage: "Daily",
          id: "zxvhnETmn2"
        })
      }, {
        value: "weekly",
        label: d2.formatMessage({
          defaultMessage: "Weekly",
          id: "/clOBUs/wZ"
        })
      }, {
        value: "monthly",
        label: d2.formatMessage({
          defaultMessage: "Monthly",
          id: "wYsv4ZHu+B"
        })
      }, {
        value: "annually",
        label: d2.formatMessage({
          defaultMessage: "Annually",
          id: "ZSCbZACJ+n"
        })
      }]
    })
  });
  return (0, Me.jsxs)("div", {
    className: a2 ? "space-y-2" : "space-y-3",
    children: [(0, Me.jsxs)("div", {
      children: [(0, Me.jsx)("span", {
        className: "font-base text-text-200 block mb-1",
        children: (0, Me.jsx)(l, {
          defaultMessage: "Start from",
          id: "hd3haPU1gQ"
        })
      }), (0, Me.jsx)(RL, {
        type: "text",
        value: e2.url,
        onChange: (t3) => e2.setUrl(t3.target.value),
        placeholder: d2.formatMessage({
          defaultMessage: "https://example.com",
          id: "oOkdOmGhII"
        }),
        className: "w-full text-sm",
        error: o2 && !!e2.urlError
      }), o2 && e2.urlError && (0, Me.jsx)(pL, {
        className: "mt-1",
        children: e2.urlError
      })]
    }), u2 ? (0, Me.jsx)("p", {
      className: "text-xs text-text-300 mt-2",
      children: u2
    }) : r2 ? (0, Me.jsx)("span", {
      className: "font-base text-text-200 block mt-4",
      children: (0, Me.jsx)(l, {
        defaultMessage: "Schedule",
        id: "hGQqkWwmJD"
      })
    }) : (0, Me.jsxs)("label", {
      className: "flex items-center justify-between cursor-pointer mt-4",
      children: [(0, Me.jsx)("span", {
        className: "font-base text-text-200",
        children: (0, Me.jsx)(l, {
          defaultMessage: "Schedule",
          id: "hGQqkWwmJD"
        })
      }), (0, Me.jsx)(lL, {
        checked: t2,
        onChange: (e3) => n2(e3.target.checked)
      })]
    }), !u2 && (t2 || r2) && (0, Me.jsxs)(Me.Fragment, {
      children: [a2 ? (0, Me.jsxs)(Me.Fragment, {
        children: [(0, Me.jsx)("div", {
          className: "flex gap-2",
          children: y2
        }), (0, Me.jsxs)("div", {
          className: "flex gap-2 items-end",
          children: [g2, m2]
        })]
      }) : (0, Me.jsxs)("div", {
        className: "flex gap-2 items-end",
        children: [y2, g2, m2]
      }), i2 && e2.missingDate && (0, Me.jsx)(pL, {
        children: (0, Me.jsx)(l, {
          defaultMessage: "Pick a date",
          id: "idkGk/tZsy"
        })
      }), !c2 && p2.length > 0 && (0, Me.jsxs)("div", {
        className: "mt-2",
        children: [(0, Me.jsx)("span", {
          className: "font-base text-text-200 block mb-1",
          children: (0, Me.jsx)(l, {
            defaultMessage: "Model",
            id: "rhSI1/3g21"
          })
        }), (0, Me.jsx)(QL, {
          value: e2.model,
          onChange: e2.setModel,
          options: p2.map((e3) => ({
            value: e3.model,
            label: e3.name
          })),
          placeholder: d2.formatMessage({
            defaultMessage: "Select model",
            id: "e15QX1hh5v"
          })
        })]
      })]
    })]
  });
}
export {
  RN as $,
  gh as $n,
  rt as $r,
  u_ as $t,
  nL as A,
  vm as An,
  Ds as Ar,
  MO as At,
  WN as B,
  wp as Bn,
  co as Br,
  TE as Bt,
  lL as C,
  Cm as Cn,
  mc as Cr,
  zO as Ct,
  iL as D,
  gm as Dn,
  ws as Dr,
  LO as Dt,
  aL as E,
  ym as En,
  $s as Er,
  $O as Et,
  YN as F,
  vp as Fn,
  No as Fr,
  pO as Ft,
  VN as G,
  $h as Gn,
  Rr as Gr,
  Wx as Gt,
  UN as H,
  Fh as Hn,
  Tr as Hr,
  AE as Ht,
  ZN as I,
  xp as In,
  Do as Ir,
  pC as It,
  IN as J,
  jh as Jn,
  Qn as Jr,
  Gw as Jt,
  FN as K,
  Oh as Kn,
  Sr as Kr,
  Bx as Kt,
  qN as L,
  _p as Ln,
  Lo as Lr,
  hC as Lt,
  eL as M,
  Jp as Mn,
  as as Mr,
  TO as Mt,
  JN as N,
  mp as Nn,
  Fo as Nr,
  OO as Nt,
  oL as O,
  pm as On,
  hs as Or,
  NO as Ot,
  QN as P,
  gp as Pn,
  Vo as Pr,
  PO as Pt,
  EN as Q,
  Ph as Qn,
  ht as Qr,
  d_ as Qt,
  XN as R,
  Op as Rn,
  uo as Rr,
  fC as Rt,
  pL as S,
  Rm as Sn,
  pd as Sr,
  UO as St,
  sL as T,
  xm as Tn,
  oc as Tr,
  FO as Tt,
  BN as U,
  sp as Un,
  nr as Ur,
  Zx as Ut,
  HN as V,
  ap as Vn,
  Mr as Vr,
  PE as Vt,
  zN as W,
  Hh as Wn,
  kr as Wr,
  Kx as Wt,
  ON as X,
  yh as Xn,
  tr as Xr,
  ew as Xt,
  LN as Y,
  ph as Yn,
  er as Yr,
  cw as Yt,
  SN as Z,
  vh as Zn,
  Yn as Zr,
  C_ as Zt,
  OL as _,
  Wm as _n,
  Qd as _r,
  lT as _t,
  ZL as a,
  Iv as an,
  Bf as ar,
  wN as at,
  PL as b,
  Pm as bn,
  ud as br,
  XO as bt,
  WL as c,
  Ly as cn,
  Df as cr,
  tN as ct,
  $L as d,
  Ty as dn,
  Of as dr,
  zD as dt,
  nt as ei,
  c_ as en,
  _h as er,
  lN as et,
  FL as f,
  fy as fn,
  kf as fr,
  $D as ft,
  DL as g,
  ng as gn,
  mf as gr,
  dT as gt,
  TL as h,
  lg as hn,
  gf as hr,
  bT as ht,
  qL as i,
  Oe as ii,
  rb as in,
  Xf as ir,
  hN as it,
  tL as j,
  hm as jn,
  cs as jr,
  jO as jt,
  rL as k,
  mm as kn,
  Ss as kr,
  DO as kt,
  KL as l,
  Ny as ln,
  Af as lr,
  VD as lt,
  ML as m,
  ug as mn,
  Ef as mr,
  _j as mt,
  QL as n,
  Qe as ni,
  Pb as nn,
  dh as nr,
  pN as nt,
  XL as o,
  Fv as on,
  Kf as or,
  _N as ot,
  IL as p,
  Yg as pn,
  pf as pr,
  Oj as pt,
  $N as q,
  hh as qn,
  fr as qr,
  Dx as qt,
  YL as r,
  je as ri,
  lb as rn,
  Yf as rr,
  xN as rt,
  GL as s,
  Ev as sn,
  Vf as sr,
  cN as st,
  iI as t,
  et as ti,
  Gb as tn,
  bh as tr,
  gN as tt,
  VL as u,
  Dy as un,
  Pf as ur,
  FD as ut,
  NL as v,
  Fm as vn,
  Zd as vr,
  oT as vt,
  cL as w,
  Em as wn,
  lc as wr,
  VO as wt,
  RL as x,
  Am as xn,
  md as xr,
  HO as xt,
  jL as y,
  Im as yn,
  qd as yr,
  eT as yt,
  KN as z,
  yp as zn,
  po as zr,
  rC as zt
};
