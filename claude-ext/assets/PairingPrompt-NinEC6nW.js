import {
  a as e,
  f as t,
  o as s
} from "./constants-CpkHHLjZ.js";
import {
  i as a,
  r as o
} from "./i18n-DrVQkTcv.js";
var r = t(s(), 1),
  l = e(),
  n = new Map([
    ["desktop", "Claude Desktop"],
    ["claude-code", "Claude Code"],
    ["claude-ai", "claude.ai"]
  ]);

function d({
  requestId: e,
  clientType: t,
  currentName: s,
  onConfirm: d,
  onDismiss: c
}) {
  const i = a(),
    [u, x] = (0, r.useState)(s || ""),
    b = (0, r.useRef)(null);
  (0, r.useEffect)(() => {
    b.current?.focus()
  }, []);
  const f = (0, r.useCallback)(() => {
      const t = u.trim();
      t && d(e, t)
    }, [u, e, d]),
    p = (0, r.useCallback)(e => {
      "Enter" === e.key && f()
    }, [f]),
    g = function (e) {
      return n.get(e) ?? "Claude Desktop"
    }(t);
  return (0, l.jsxs)("div", {
    className: "flex flex-col gap-4 p-5 bg-bg-100 rounded-xl border border-border-300 shadow-lg",
    children: [(0, l.jsxs)("div", {
      className: "flex flex-col gap-1",
      children: [(0, l.jsx)("h3", {
        className: "text-base font-medium text-text-000",
        children: (0, l.jsx)(o, {
          defaultMessage: "{clientLabel} wants to connect",
          id: "NkHG2fB0cW",
          values: {
            clientLabel: g
          }
        })
      }), (0, l.jsx)("p", {
        className: "text-sm text-text-300",
        children: (0, l.jsx)(o, {
          defaultMessage: "Name this browser so you can identify it later.",
          id: "nF7/NB+ws3"
        })
      })]
    }), (0, l.jsx)("input", {
      ref: b,
      type: "text",
      value: u,
      onChange: e => x(e.target.value),
      onKeyDown: p,
      placeholder: i.formatMessage({
        defaultMessage: "e.g., “Work laptop”, “Personal Chrome”",
        id: "zKRr/Mr9ip"
      }),
      className: "w-full px-3 py-2 text-sm rounded-lg border border-border-300 bg-bg-000 text-text-000 placeholder:text-text-400 focus:outline-none focus:ring-2 focus:ring-brand-100 focus:border-transparent"
    }), (0, l.jsxs)("div", {
      className: "flex gap-2 justify-end",
      children: [(0, l.jsx)("button", {
        onClick: () => c(e),
        className: "px-4 py-2 text-sm rounded-lg border border-border-300 text-text-200 hover:bg-bg-200 transition-colors",
        children: (0, l.jsx)(o, {
          defaultMessage: "Ignore",
          id: "paBpxNk4t8"
        })
      }), (0, l.jsx)("button", {
        onClick: f,
        disabled: !u.trim(),
        className: "px-4 py-2 text-sm rounded-lg bg-brand-100 text-oncolor-100 hover:bg-brand-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
        children: (0, l.jsx)(o, {
          defaultMessage: "Connect",
          id: "+vVZ/G11Zg"
        })
      })]
    })]
  })
}
export {
  d as t
};
