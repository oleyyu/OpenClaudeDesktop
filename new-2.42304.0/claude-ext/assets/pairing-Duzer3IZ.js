import {
  a as e,
  f as t,
  o as s
} from "./constants-CpkHHLjZ.js";
import {
  a as r,
  t as i
} from "./i18n-DrVQkTcv.js";
import {
  t as n
} from "./PairingPrompt-NinEC6nW.js";
var o = t(s(), 1),
  a = t(r(), 1),
  m = e();

function c() {
  chrome.tabs.getCurrent(e => {
    e?.id && chrome.tabs.remove(e.id)
  })
}

function d() {
  const e = new URLSearchParams(window.location.search),
    t = e.get("request_id") || "",
    s = e.get("client_type") || "desktop",
    r = e.get("current_name") || void 0;
  return (0, m.jsx)("div", {
    className: "flex items-center justify-center min-h-screen bg-bg-100 p-4",
    children: (0, m.jsx)("div", {
      className: "w-full max-w-md",
      children: (0, m.jsx)(n, {
        requestId: t,
        clientType: s,
        currentName: r,
        onConfirm: (e, t) => {
          chrome.runtime.sendMessage({
            type: "pairing_confirmed",
            request_id: e,
            name: t
          }), setTimeout(c, 100)
        },
        onDismiss: e => {
          chrome.runtime.sendMessage({
            type: "pairing_dismissed",
            request_id: e
          }), setTimeout(c, 100)
        }
      })
    })
  })
}
a.createRoot(document.getElementById("root")).render((0, m.jsx)(o.StrictMode, {
  children: (0, m.jsx)(i, {
    children: (0, m.jsx)(d, {})
  })
}));
