function t(t) {
  return null === t ? "null" : Array.isArray(t) ? "array" : typeof t
}

function e(e) {
  return "object" === t(e)
}

function n(t, e) {
  return r(t, e, function () {
    const t = new WeakSet;
    return {
      hasAlreadyBeenSeen(e) {
        const n = t.has(e);
        return n || t.add(e), n
      }
    }
  }())
}

function r(e, n, o) {
  if (void 0 === n) return e;
  if ("object" != typeof n || null === n) return n;
  if (n instanceof Date) return new Date(n.getTime());
  if (n instanceof RegExp) return new RegExp(n.source, n.flags);
  if (o.hasAlreadyBeenSeen(n)) return;
  if (Array.isArray(n)) {
    const t = Array.isArray(e) ? e : [];
    for (let e = 0; e < n.length; ++e) t[e] = r(t[e], n[e], o);
    return t
  }
  const i = "object" === t(e) ? e : {};
  for (const t in n) Object.prototype.hasOwnProperty.call(n, t) && "__proto__" !== t && (i[t] = r(i[
    t], n[t], o));
  return i
}

function o(t) {
  return n(void 0, t)
}

function i(...t) {
  let e;
  for (const r of t) null != r && (e = n(e, r));
  return e
}
var s = {
    log: "log",
    debug: "debug",
    info: "info",
    warn: "warn",
    error: "error"
  },
  a = console,
  c = {
    log: a.log,
    debug: a.debug,
    info: a.info,
    warn: a.warn,
    error: a.error
  };
var u = !1;

function d(t) {
  u = t
}

function l() {
  return u
}
var f, p = globalThis,
  m = "WorkerGlobalScope" in p;

function g(t) {
  return y(t, p.location?.href).href
}

function y(t, e) {
  const {
    URL: n
  } = function () {
    if (!f) {
      let t, e;
      try {
        t = document.createElement("iframe"), t.style.display = "none", document.body.appendChild(
          t), e = t.contentWindow ?? p
      } catch {
        e = p
      }
      f = {
        URL: e.URL
      }, t?.remove()
    }
    return f
  }();
  try {
    return void 0 !== e ? new n(t, e) : new n(t)
  } catch (r) {
    throw new Error(`Failed to construct URL: ${String(r)}`)
  }
}
var v, h = (v = "Datadog Browser SDK:", {
    debug: c.debug.bind(a, v),
    log: c.log.bind(a, v),
    info: c.info.bind(a, v),
    warn: c.warn.bind(a, v),
    error: c.error.bind(a, v)
  }),
  b = "https://docs.datadoghq.com",
  S = `${b}/real_user_monitoring/browser/troubleshooting`,
  E = "More details:";

function _(t, e) {
  return (...n) => {
    try {
      return t(...n)
    } catch (r) {
      h.error(e, r)
    }
  }
}

function w(t) {
  return 0 !== t && 100 * Math.random() <= t
}

function T(t, e) {
  return +t.toFixed(e)
}

function C(t) {
  return "number" == typeof t
}
var A = (t, e) => "__proto__" === t ? void 0 : e;

function k(t) {
  try {
    return JSON.parse(t, A)
  } catch {}
}

function R(t) {
  return {
    ...t
  }
}

function I(t, e) {
  return Object.keys(t).some(n => t[n] === e)
}

function O(t) {
  return 0 === Object.keys(t).length
}

function x(t, e) {
  const n = {};
  for (const r of Object.keys(t)) n[r] = e(t[r]);
  return n
}

function N(t) {
  return t ? (parseInt(t, 10) ^ 16 * Math.random() >> parseInt(t, 10) / 4).toString(16) :
    "10000000-1000-4000-8000-100000000000".replace(/[018]/g, N)
}
var M = /(\S+?)\s*=\s*(.*?)(?:;|$)/g;

function D(t, e) {
  for (M.lastIndex = 0;;) {
    const n = M.exec(t);
    if (!n) break;
    if (n[1] === e) return n[2]
  }
}

function P(t, e, n = "") {
  const r = t.charCodeAt(e - 1),
    o = r >= 55296 && r <= 56319 ? e + 1 : e;
  return t.length <= o ? t : `${t.slice(0,o)}${n}`
}
var L, U, V, $, F = 1e3,
  q = 6e4,
  B = 31536e6;

function H() {
  return (new Date).getTime()
}

function j() {
  return H()
}

function G(t, e) {
  return e - t
}

function W(t) {
  return "number" != typeof t ? t : Math.round(1e6 * t)
}

function K(t, e) {
  return t + e
}

function z() {
  return performance.now()
}

function X() {
  return {
    relative: z(),
    timeStamp: j()
  }
}

function Y() {
  return {
    relative: 0,
    timeStamp: et()
  }
}

function J(t) {
  return {
    relative: t,
    timeStamp: nt(t)
  }
}

function Q(t) {
  return {
    relative: Z(t),
    timeStamp: t
  }
}

function Z(t) {
  return t - et()
}

function tt() {
  return Math.round(H() - K(et(), performance.now()))
}

function et() {
  return void 0 === L && (L = performance.timing?.navigationStart ?? performance.timeOrigin), L
}

function nt(t) {
  const e = H() - performance.now();
  return e > et() ? Math.round(K(e, t)) : function (t) {
    return Math.round(K(et(), t))
  }(t)
}

function rt(t, e, n = 0, r) {
  const o = new Date;
  o.setTime(o.getTime() + n);
  const i = `expires=${o.toUTCString()}`,
    s = r?.crossSite ? "none" : "strict",
    a = r?.domain ? `;domain=${r.domain}` : "",
    c = r?.secure ? ";secure" : "",
    u = r?.partitioned ? ";partitioned" : "";
  document.cookie = `${t}=${e};${i};path=/;samesite=${s}${a}${c}${u}`
}

function ot(t) {
  const e = D(document.cookie, t);
  if ("" !== e) return e
}

function it(t) {
  return function (t) {
    const e = new Map;
    for (M.lastIndex = 0;;) {
      const n = M.exec(t);
      if (!n) break;
      {
        const t = n[1],
          r = n[2];
        e.has(t) ? e.get(t).push(r) : e.set(t, [r])
      }
    }
    return e
  }(document.cookie).get(t) || []
}

function st(t) {
  return U || (U = function (t) {
    const e = new Map;
    for (M.lastIndex = 0;;) {
      const n = M.exec(t);
      if (!n) break;
      e.set(n[1], n[2])
    }
    return e
  }(document.cookie)), U.get(t)
}

function at(t = p.location?.hostname ?? "", e = ("undefined" != typeof document ? document
  .referrer : "")) {
  if ("undefined" != typeof document) {
    if (void 0 === V) {
      const n = function (t, e) {
        try {
          return t || y(e).hostname
        } catch {}
      }(t, e);
      if (n) {
        const t = `dd_site_test_${N()}`,
          e = "test",
          r = n.split(".");
        let o = r.pop();
        for (; r.length && !ot(t);) o = `${r.pop()}.${o}`, rt(t, e, F, {
          domain: o
        });
        rt(t, "", 0, {
          domain: o
        }), V = o
      }
    }
    return V
  }
}
var {
  monitored: ct,
  monitor: ut,
  callMonitored: dt,
  monitorError: lt
} = function (t, e) {
  function n(t) {
    return function (...e) {
      return r(t, this, e)
    }
  }

  function r(t, e, n) {
    try {
      return t.apply(e, n)
    } catch (r) {
      o(r)
    }
  }

  function o(n) {
    const r = e => {
      l() && t.error("[MONITOR]", e)
    };
    r(n);
    try {
      e(n)
    } catch (n) {
      r(n)
    }
  }
  return {
    monitored: function (t, e, r) {
      r.value = n(r.value)
    },
    monitor: n,
    callMonitored: r,
    monitorError: o
  }
}(h, t => $?.(t));

function ft(t) {
  const e = p.queueMicrotask;
  "function" == typeof e ? e(ut(t)) : Promise.resolve().then(ut(t))
}
var pt = class {
  constructor(t) {
    this.onFirstSubscribe = t, this.observers = []
  }
  subscribe(t) {
    return this.addObserver(t), {
      unsubscribe: () => this.removeObserver(t)
    }
  }
  notify(t) {
    this.observers.forEach(e => e(t))
  }
  addObserver(t) {
    this.observers.push(t), 1 === this.observers.length && this.onFirstSubscribe && (this
      .onLastUnsubscribe = this.onFirstSubscribe(this) || void 0)
  }
  removeObserver(t) {
    this.observers = this.observers.filter(e => t !== e), !this.observers.length && this
      .onLastUnsubscribe && this.onLastUnsubscribe()
  }
};

function mt(...t) {
  return new pt(e => {
    const n = t.map(t => t.subscribe(t => e.notify(t)));
    return () => n.forEach(t => t.unsubscribe())
  })
}
var gt = class extends pt {
    constructor(t, e) {
      super(), this.maxBufferSize = t, this.onDrop = e, this.buffer = [], this.droppedCount = 0
    }
    notify(t) {
      this.buffer.push(t), this.buffer.length > this.maxBufferSize && (this.buffer.shift(), this
        .droppedCount++), super.notify(t)
    }
    subscribe(t) {
      let e = !1;
      const n = {
        unsubscribe: () => {
          e = !0, this.removeObserver(t)
        }
      };
      return ft(() => {
        for (const n of this.buffer) {
          if (e) return;
          t(n)
        }
        e || this.addObserver(t)
      }), n
    }
    unbuffer() {
      ft(() => {
        this.droppedCount > 0 && this.onDrop && this.onDrop(this.droppedCount), this
          .maxBufferSize = this.buffer.length = 0
      })
    }
  },
  yt = {
    GRANTED: "granted",
    NOT_GRANTED: "not-granted"
  };

function vt(e) {
  const n = t(e);
  return "string" === n || "function" === n || e instanceof RegExp
}

function ht(t, e, n = !1) {
  return t.some(t => {
    try {
      if ("function" == typeof t) return t(e);
      if (t instanceof RegExp) return t.lastIndex = 0, t.test(e);
      if ("string" == typeof t) return n ? e.startsWith(t) : t === e
    } catch (r) {
      h.error(r)
    }
    return !1
  })
}

function bt(t) {
  return t
}
var St = ["chrome-extension://", "moz-extension://"];

function Et(t) {
  return St.some(e => t.includes(e))
}

function _t(t, e) {
  const n = p.location,
    r = n ? n.origin : "",
    o = t.allowedTrackingOrigins;
  if (!o) return ! function (t, e = "") {
    return !Et(t) && Et(e.split("\n").filter(t => {
      const e = t.trim();
      return e.length && /^at\s+|@/.test(e)
    })[1] || "")
  }(r, e) || (h.error(
    "Running the Browser SDK in a Web extension content script is forbidden unless the `allowedTrackingOrigins` option is provided."
    ), !1);
  const i = ht(o, r);
  return i || h.error("SDK initialized on a non-allowed domain."), i
}
var wt = "datad0g.com",
  Tt = "datadoghq.com",
  Ct = "datadoghq.eu",
  At = ["ddsource", "dd-api-key", "dd-request-id"];

function kt(t, e, n) {
  return {
    build: (r, o) => It({
      proxy: t.proxy,
      site: t.site,
      path: `/api/v2/${e}`,
      parameters: Ot(t, e, r, o, n)
    }),
    trackType: e
  }
}

function Rt({
  replica: t,
  proxy: e,
  source: n
}, r) {
  if (t) return kt({
    clientToken: t.clientToken,
    proxy: e,
    source: n,
    site: Tt
  }, r, "rum" === r ? [`application.id=${t.applicationId}`] : void 0)
}

function It({
  proxy: t,
  site: e = Tt,
  path: n,
  parameters: r = "",
  subdomain: o
}) {
  let i = n;
  if (r && (i += `?${r}`), "string" == typeof t) {
    let e = `${g(t)}?ddforward=${encodeURIComponent(i)}`;
    return o && (e += `&ddforwardSubdomain=${o}`), e
  }
  if ("function" == typeof t) return t({
    path: n,
    parameters: r,
    subdomain: o
  });
  const s = e.split("."),
    a = s.pop();
  let c = `browser-intake-${s.join("-")}.${a}`;
  return o && (c = `${o}.${c}`), `https://${c}${i}`
}

function Ot({
  clientToken: t,
  source: e = "browser"
}, n, r, {
  retry: o,
  encoding: i
}, s = []) {
  const a = [`ddsource=${e}`, `dd-api-key=${t}`,
    `dd-evp-origin-version=${encodeURIComponent("7.6.0")}`, "dd-evp-origin=browser", `dd-request-id=${xt()}`
  ].concat(s);
  return i && a.push(`dd-evp-encoding=${i}`), "rum" === n && (a.push(
    `batch_time=${j()}`, `_dd.api=${r}`), o && a.push(
    `_dd.retry_count=${o.count}`, `_dd.retry_after=${o.lastFailureStatus}`)), a.join("&")
}

function xt(t) {
  return t ? (parseInt(t, 10) ^ 16 * Math.random() >> parseInt(t, 10) / 4).toString(16) :
    "10000000-1000-4000-8000-100000000000".replace(/[018]/g, xt)
}
var Nt = {
    ALLOW: "allow",
    MASK: "mask",
    MASK_USER_INPUT: "mask-user-input",
    MASK_UNLESS_ALLOWLISTED: "mask-unless-allowlisted"
  },
  Mt = {
    ALL: "all",
    SAMPLED: "sampled"
  };

function Dt(t, e) {
  return null == t || "string" == typeof t || (h.error(`${e} must be defined as a string`), !1)
}

function Pt(t, e) {
  return !!(void 0 === t || (n = t, C(n) && n >= 0 && n <= 100)) || (h.error(
    `${e} Sample Rate should be a number between 0 and 100`), !1);
  var n
}

function Lt(t, e) {
  if (t?.clientToken)
    if (void 0 === t.allowedTrackingOrigins || Array.isArray(t.allowedTrackingOrigins)) {
      if ((!(n = t.site) || "string" != typeof n || /(datadog|ddog|datad0g|dd0g)/.test(n) || (h
          .error(`Site should be a valid Datadog site. ${E} ${b}/getting_started/site/.`), 0)) && Pt(t.sessionSampleRate, "Session") && Pt(
          t.telemetrySampleRate, "Telemetry") && Pt(t.telemetryConfigurationSampleRate,
          "Telemetry Configuration") && Pt(t.telemetryUsageSampleRate, "Telemetry Usage") && Dt(t
          .version, "Version") && Dt(t.env, "Env") && Dt(t.service, "Service") && _t(t, e ?? "")) {
        var n;
        if (void 0 === t.trackingConsent || I(yt, t.trackingConsent)) return {
          clientToken: t.clientToken,
          proxy: t.proxy,
          site: t.site || "datadoghq.com",
          source: Vt(t.source),
          beforeSend: t.beforeSend && _(t.beforeSend, "beforeSend threw an error:"),
          cookieOptions: Ut(t),
          sessionPersistence: t.sessionPersistence,
          sessionSampleRate: t.sessionSampleRate ?? 100,
          telemetrySampleRate: t.telemetrySampleRate ?? 20,
          telemetryConfigurationSampleRate: t.telemetryConfigurationSampleRate ?? 5,
          telemetryUsageSampleRate: t.telemetryUsageSampleRate ?? 5,
          service: t.service ?? void 0,
          env: t.env ?? void 0,
          version: t.version ?? void 0,
          datacenter: t.datacenter ?? void 0,
          silentMultipleInit: !!t.silentMultipleInit,
          trackingConsent: t.trackingConsent ?? yt.GRANTED,
          trackAnonymousUser: t.trackAnonymousUser ?? !0,
          storeContextsAcrossPages: !!t.storeContextsAcrossPages,
          variant: t.variant,
          sdkVersion: t.sdkVersion,
          replica: t.replica
        };
        h.error('Tracking Consent should be either "granted" or "not-granted"')
      }
    } else h.error("Allowed Tracking Origins must be an array");
  else h.error("Client Token is not configured, we will not send any data.")
}

function Ut(t) {
  const e = {};
  if (e.secure = !!t.useSecureSessionCookie || !!t.usePartitionedCrossSiteSessionCookie, e
    .crossSite = !!t.usePartitionedCrossSiteSessionCookie, e.partitioned = !!t
    .usePartitionedCrossSiteSessionCookie, t.trackSessionAcrossSubdomains) {
    const t = at();
    if (!t) return;
    e.domain = t
  }
  return e
}

function Vt(t) {
  return "flutter" === t || "unity" === t ? t : "browser"
}
var $t = function (t) {
    return t.TRACK_INTAKE_REQUESTS = "track_intake_requests", t.TRACK_WEBSOCKETS =
      "track_websockets", t
  }({}),
  Ft = new Set;

function qt(t) {
  Array.isArray(t) && t.filter(t => I($t, t)).forEach(t => {
    Ft.add(t)
  })
}

function Bt(t) {
  return Ft.has(t)
}

function Ht() {
  return Ft
}

function jt(t, e) {
  const n = p;
  let r;
  return n.Zone && "function" == typeof n.Zone.__symbol__ && (r = t[n.Zone.__symbol__(e)]), r || (
    r = t[e]), r
}

function Gt(t, e) {
  return jt(p, "setTimeout")(ut(t), e)
}

function Wt(t) {
  jt(p, "clearTimeout")(t)
}

function Kt(t, e) {
  return jt(p, "setInterval")(ut(t), e)
}

function zt(t) {
  jt(p, "clearInterval")(t)
}

function Xt(t, e, n) {
  const r = void 0 === n?.leading || n.leading,
    o = void 0 === n?.trailing || n.trailing;
  let i, s, a = !1;
  return {
    throttled: (...n) => {
      a ? i = n : (r ? t(...n) : i = n, a = !0, s = Gt(() => {
        o && i && t(...i), a = !1, i = void 0
      }, e))
    },
    cancel: () => {
      Wt(s), a = !1, i = void 0
    }
  }
}

function Yt() {}
var Jt = "?";

function Qt(t) {
  const e = [];
  let n = ae(t, "stack");
  const r = String(t);
  if (n?.startsWith(r) && (n = n.slice(r.length)), n && n.split("\n").forEach(t => {
      const n = function (t) {
        const e = ee.exec(t);
        if (!e) return;
        const n = 0 === e[2]?.indexOf("native"),
          r = 0 === e[2]?.indexOf("eval"),
          o = ne.exec(e[2]);
        r && o && (e[2] = o[1], e[3] = o[2], e[4] = o[3]);
        return {
          args: n ? [e[2]] : [],
          column: e[4] ? +e[4] : void 0,
          func: e[1] || Jt,
          line: e[3] ? +e[3] : void 0,
          url: n ? void 0 : e[2]
        }
      }(t) || function (t) {
        const e = re.exec(t);
        if (!e) return;
        return {
          args: [],
          column: e[4] ? +e[4] : void 0,
          func: e[1] || Jt,
          line: e[3] ? +e[3] : void 0,
          url: e[2]
        }
      }(t) || function (t) {
        const e = oe.exec(t);
        if (!e) return;
        return {
          args: [],
          column: e[4] ? +e[4] : void 0,
          func: e[1] || Jt,
          line: +e[3],
          url: e[2]
        }
      }(t) || function (t) {
        const e = ie.exec(t);
        if (!e) return;
        const n = e[3] && e[3].indexOf(" > eval") > -1,
          r = se.exec(e[3]);
        n && r && (e[3] = r[1], e[4] = r[2], e[5] = void 0);
        return {
          args: e[2] ? e[2].split(",") : [],
          column: e[5] ? +e[5] : void 0,
          func: e[1] || Jt,
          line: e[4] ? +e[4] : void 0,
          url: e[3]
        }
      }(t);
      n && (!n.func && n.line && (n.func = Jt), e.push(n))
    }), e.length > 0 && function () {
      if (void 0 !== ue) return ue;
      class t extends Error {
        constructor() {
          super(), this.name = "Error"
        }
      }
      const [e, n] = [t, Error].map(t => new t);
      return ue = le(Object.getPrototypeOf(e)) && n.stack !== e.stack
    }() && t instanceof Error) {
    const n = [];
    let r = t;
    for (;
      (r = Object.getPrototypeOf(r)) && le(r);) {
      const t = r.constructor?.name || Jt;
      n.push(t)
    }
    for (let t = n.length - 1; t >= 0 && e[0]?.func === n[t]; t--) e.shift()
  }
  return {
    message: ae(t, "message"),
    name: ae(t, "name"),
    stack: e
  }
}
var Zt =
  "((?:file|https?|blob|chrome-extension|electron|native|eval|webpack|snippet|<anonymous>|\\w+\\.|\\/).*?)",
  te = "(?::(\\d+))",
  ee = new RegExp(`^\\s*at (.*?) ?\\(${Zt}${te}?${te}?\\)?\\s*$`, "i"),
  ne = new RegExp(`\\((\\S*)${te}${te}\\)`);
var re = new RegExp(`^\\s*at\\s*(?:(.*)?(?: @))?\\s*${Zt}${te}?${te}??\\s*$`, "i");
var oe =
  /^\s*at (?:((?:\[object object\])?.+) )?\(?((?:file|ms-appx|https?|webpack|blob):.*?):(\d+)(?::(\d+))?\)?\s*$/i;
var ie =
  /^\s*(.*?)(?:\((.*?)\))?(?:(?:(?:^|@)((?:file|https?|blob|chrome|webpack|resource|capacitor|\[native).*?|[^@]*bundle|\[wasm code\])(?::(\d+))?(?::(\d+))?)|@)\s*$/i,
  se = /(\S+) line (\d+)(?: > eval line \d+)* > eval/i;

function ae(t, n) {
  return e(t) && "string" == typeof t[n] ? t[n] : void 0
}

function ce(t, e, n, r) {
  if (void 0 === e) return;
  const {
    name: o,
    message: i
  } = function (t) {
    let e, n;
    "[object String]" === {}.toString.call(t) && ([, e, n] = de.exec(t));
    return {
      name: e,
      message: n
    }
  }(t);
  return {
    name: o,
    message: i,
    stack: [{
      url: e,
      column: r,
      line: n
    }]
  }
}
var ue, de =
  /^(?:[Uu]ncaught (?:exception: )?)?(?:((?:Eval|Internal|Range|Reference|Syntax|Type|URI|)Error): )?([\s\S]*)$/;

function le(t) {
  return String(t.constructor).startsWith("class ")
}

function fe(t) {
  const e = new Error(t);
  let n;
  return e.name = "HandlingStack", dt(() => {
    const t = Qt(e);
    t.stack = t.stack.slice(2), n = pe(t)
  }), n
}

function pe(t) {
  let e = me(t);
  return t.stack.forEach(t => {
    const n = "?" === t.func ? "<anonymous>" : t.func,
      r = t.args && t.args.length > 0 ? `(${t.args.join(", ")})` : "",
      o = t.line ? `:${t.line}` : "",
      i = t.line && t.column ? `:${t.column}` : "";
    e += `\n  at ${n}${r} @ ${t.url}${o}${i}`
  }), e
}

function me(t) {
  return `${t.name||"Error"}: ${t.message}`
}

function ge(t, e, n, {
  computeHandlingStack: r
} = {}) {
  let o = t[e];
  if ("function" != typeof o) {
    if (!(e in t) || "string" != typeof e || !e.startsWith("on")) return {
      stop: Yt
    };
    o = Yt
  }
  let i = !1;
  const {
    stop: s
  } = ve(t, e, o, function () {
    if (i) return o.apply(this, arguments);
    const t = Array.from(arguments);
    return he(n, {
      target: this,
      parameters: t,
      handlingStack: r ? fe("instrumented method") : void 0
    }, () => o.apply(this, t))
  });
  return {
    stop: () => {
      i = !0, s()
    }
  }
}

function ye(t, e, n, {
  computeHandlingStack: r
} = {}) {
  const o = t[e];
  if ("function" != typeof o) return {
    stop: Yt
  };
  let i = !1;
  const s = function () {
      if (!new.target) return Reflect.apply(o, this, Array.from(arguments));
      const t = new.target === s ? o : new.target;
      if (i) return Reflect.construct(o, arguments, t);
      const e = Array.from(arguments);
      return he(n, {
        parameters: e,
        handlingStack: r ? fe("instrumented constructor") : void 0
      }, () => Reflect.construct(o, e, t))
    },
    a = function (t, e) {
      for (const r of [].concat(Object.getOwnPropertyNames(e), Object.getOwnPropertySymbols(e))) {
        const n = Object.getOwnPropertyDescriptor(e, r);
        Object.defineProperty(t, r, n)
      }
      const {
        stop: n
      } = ve(e.prototype, "constructor", e.prototype.constructor, t);
      return n
    }(s, o),
    {
      stop: c
    } = ve(t, e, o, s);
  return {
    stop: () => {
      i = !0, a(), c()
    }
  }
}

function ve(t, e, n, r) {
  return t[e] = r, {
    stop: () => {
      t[e] === r && (t[e] = n)
    }
  }
}

function he(t, e, n) {
  let r;
  dt(t, null, [{
    ...e,
    onPostCall: t => {
      r = t
    }
  }]);
  const o = n();
  return r && dt(r, null, [o]), o
}

function be(t, e, n) {
  const r = Object.getOwnPropertyDescriptor(t, e);
  if (!r?.set || !r.configurable) return {
    stop: Yt
  };
  const o = Yt;
  let i = (t, e) => {
    Gt(() => {
      i !== o && n(t, e)
    }, 0)
  };
  const s = function (t) {
    r.set.call(this, t), i(this, t)
  };
  return Object.defineProperty(t, e, {
    set: s
  }), {
    stop: () => {
      Object.getOwnPropertyDescriptor(t, e)?.set === s && Object.defineProperty(t, e, r), i = o
    }
  }
}
var Se, Ee = function (t) {
  return t.BEFORE_UNLOAD = "beforeunload", t.CLICK = "click", t.DBL_CLICK = "dblclick", t
    .KEY_DOWN = "keydown", t.LOAD = "load", t.POP_STATE = "popstate", t.SCROLL = "scroll", t
    .TOUCH_START = "touchstart", t.TOUCH_END = "touchend", t.TOUCH_MOVE = "touchmove", t
    .VISIBILITY_CHANGE = "visibilitychange", t.PAGE_SHOW = "pageshow", t.FREEZE = "freeze", t
    .RESUME = "resume", t.DOM_CONTENT_LOADED = "DOMContentLoaded", t.POINTER_DOWN = "pointerdown",
    t.POINTER_UP = "pointerup", t.POINTER_CANCEL = "pointercancel", t.HASH_CHANGE = "hashchange",
    t.PAGE_HIDE = "pagehide", t.MOUSE_DOWN = "mousedown", t.MOUSE_UP = "mouseup", t.MOUSE_MOVE =
    "mousemove", t.FOCUS = "focus", t.BLUR = "blur", t.CONTEXT_MENU = "contextmenu", t.RESIZE =
    "resize", t.CHANGE = "change", t.INPUT = "input", t.PLAY = "play", t.PAUSE = "pause", t
    .SECURITY_POLICY_VIOLATION = "securitypolicyviolation", t.SELECTION_CHANGE =
    "selectionchange", t.STORAGE = "storage", t.UNHANDLED_REJECTION = "unhandledrejection", t
}({});

function _e(t, e, n, r) {
  return we(t, [e], n, r)
}

function we(t, e, n, {
  once: r,
  capture: o,
  passive: i
} = {}) {
  const s = ut(t => {
      (t.isTrusted || t.__ddIsTrusted || !1 !== Se) && (r && d(), n(t))
    }),
    a = i ? {
      capture: o,
      passive: i
    } : o,
    c = window.EventTarget && t instanceof EventTarget ? window.EventTarget.prototype : t,
    u = jt(c, "addEventListener");

  function d() {
    const n = jt(c, "removeEventListener");
    e.forEach(e => n.call(t, e, s, a))
  }
  return e.forEach(e => u.call(t, e, s, a)), {
    stop: d
  }
}

function Te(t, e) {
  if (!t) return !1;
  try {
    return _e(t, e, Yt).stop(), !0
  } catch {
    return !1
  }
}
var Ce = /[^\u0000-\u007F]/;

function Ae(t) {
  return Ce.test(t) ? (new TextEncoder).encode(t).length : t.length
}

function ke(t) {
  if (1 === t.length) return t[0];
  const e = t.reduce((t, e) => t + e.length, 0),
    n = new Uint8Array(e);
  let r = 0;
  for (const o of t) n.set(o, r), r += o.length;
  return n
}

function Re(t, e, n) {
  if ("object" != typeof t || null === t) return JSON.stringify(t);
  const r = Ie(Object.prototype),
    o = Ie(Array.prototype),
    i = Ie(Object.getPrototypeOf(t)),
    s = Ie(t);
  try {
    return JSON.stringify(t, e, n)
  } catch {
    return "<error: unable to serialize object>"
  } finally {
    r(), o(), i(), s()
  }
}

function Ie(t) {
  const e = t,
    n = e.toJSON;
  return n ? (delete e.toJSON, () => {
    e.toJSON = n
  }) : Yt
}

function Oe(t, e = 225280) {
  const n = Ie(Object.prototype),
    r = Ie(Array.prototype);
  try {
    const n = [],
      r = new WeakMap,
      o = xe(t, "$", void 0, n, r),
      i = JSON.stringify(o);
    let s = i ? i.length : 0;
    if (s > e) return void Me(e, "discarded", t);
    for (; n.length > 0 && s < e;) {
      const o = n.shift();
      let i = 0;
      if (Array.isArray(o.source))
        for (let a = 0; a < o.source.length; a++) {
          const c = xe(o.source[a], o.path, a, n, r);
          if (s += void 0 !== c ? JSON.stringify(c).length : 4, s += i, i = 1, s > e) {
            Me(e, "truncated", t);
            break
          }
          o.target[a] = c
        } else
          for (const a in o.source)
            if (Object.prototype.hasOwnProperty.call(o.source, a)) {
              const c = xe(o.source[a], o.path, a, n, r);
              if (void 0 !== c && (s += JSON.stringify(c).length + i + a.length + 3, i = 1), s >
                e) {
                Me(e, "truncated", t);
                break
              }
              o.target[a] = c
            }
    }
    return o
  } finally {
    n(), r()
  }
}

function xe(t, e, n, r, o) {
  const i = function (t) {
    if (("object" != typeof t || null === t) && "function" != typeof t) return t;
    const e = t;
    if ("function" == typeof e.toJSON) try {
      return e.toJSON()
    } catch {}
    return t
  }(t);
  if (!i || "object" != typeof i) return "bigint" == typeof (s = i) ?
    `[BigInt] ${s.toString()}` : "function" == typeof s ? `[Function] ${s.name||"unknown"}` :
    "symbol" == typeof s ? `[Symbol] ${s.description||s.toString()}` : s;
  var s;
  const a = Ne(i);
  if ("[Object]" !== a && "[Array]" !== a && "[Error]" !== a) return a;
  const c = t;
  if (o.has(c)) return `[Reference seen at ${o.get(c)}]`;
  const u = void 0 !== n ? `${e}.${n}` : e,
    d = Array.isArray(i) ? [] : {};
  return o.set(c, u), r.push({
    source: i,
    target: d,
    path: u
  }), d
}

function Ne(t) {
  try {
    if (t instanceof Event) return {
      type: (e = t).type,
      isTrusted: e.isTrusted,
      currentTarget: e.currentTarget ? Ne(e.currentTarget) : null,
      target: e.target ? Ne(e.target) : null
    };
    if (t instanceof RegExp) return `[RegExp] ${t.toString()}`;
    const n = Object.prototype.toString.call(t).match(/\[object (.*)\]/);
    if (n?.[1]) return `[${n[1]}]`
  } catch {}
  var e;
  return "[Unserializable]"
}

function Me(t, e, n) {
  h.warn(`The data provided has been ${e} as it is over the limit of ${t} characters:`, n)
}
var De = "No stack, consider using an instance of Error";

function Pe(t) {
  try {
    return t instanceof Error || "[object Error]" === Object.prototype.toString.call(t)
  } catch {
    return !1
  }
}

function Le(t) {
  const {
    env: e,
    service: n,
    version: r,
    datacenter: o,
    sdkVersion: i,
    variant: s
  } = t, a = [Ue("sdk_version", i ?? "7.6.0")];
  return e && a.push(Ue("env", e)), n && a.push(Ue("service", n)), r && a.push(Ue("version", r)),
    o && a.push(Ue("datacenter", o)), s && a.push(Ue("variant", s)), a
}

function Ue(t, e) {
  const n = e ? `${t}:${e}` : t;
  return (n.length > 200 || function (t) {
      return new RegExp("[^\\p{Ll}\\p{Lo}0-9_:./-]", "u").test(t)
    }(n)) && h.warn(`Tag ${n} doesn't meet tag requirements and will be sanitized. ${E} ${b}/getting_started/tagging/#defining-tags`),
    function (t) {
      return t.replace(/,/g, "_")
    }(n)
}

function Ve(t, e) {
  const n = p.__ddBrowserSdkExtensionCallback;
  n && n({
    type: t,
    payload: e
  })
}
var $e = {
    AGENT: "agent",
    CONSOLE: "console",
    CUSTOM: "custom",
    LOGGER: "logger",
    NETWORK: "network",
    SOURCE: "source",
    REPORT: "report"
  },
  Fe = function (t) {
    return t.UNCAUGHT = "Uncaught", t.PROVIDED = "Provided", t
  }({}),
  qe = function (t) {
    return t.HANDLED = "handled", t.UNHANDLED = "unhandled", t
  }({});

function Be() {
  const {
    navigator: t
  } = p;
  return {
    status: t?.onLine ? "connected" : "not_connected",
    interfaces: t?.connection?.type ? [t.connection.type] : void 0,
    effective_type: t?.connection?.effectiveType
  }
}

function He(t, e) {
  return jt(p, "fetch")(t, e)
}
var je = 20971520,
  Ge = F;

function We(t, e, n, r, o, i) {
  0 === e.transportStatus && 0 === e.queuedPayloads.size() && e.bandwidthMonitor.canHandle(t) ? ze(
    t, e, n, i, {
      onSuccess: () => Xe(0, e, n, r, o, i),
      onFailure: () => {
        e.queuedPayloads.enqueue(t) || i.notify({
          type: "queue-full",
          bandwidth: e.bandwidthMonitor.stats(),
          payload: t
        }), Ke(e, n, r, o, i)
      }
    }) : e.queuedPayloads.enqueue(t) || i.notify({
    type: "queue-full",
    bandwidth: e.bandwidthMonitor.stats(),
    payload: t
  })
}

function Ke(t, e, n, r, o) {
  2 === t.transportStatus && Gt(() => {
    ze(t.queuedPayloads.first(), t, e, o, {
      onSuccess: () => {
        t.queuedPayloads.dequeue(), t.currentBackoffTime = Ge, Xe(1, t, e, n, r, o)
      },
      onFailure: () => {
        t.currentBackoffTime = Math.min(6e4, 2 * t.currentBackoffTime), Ke(t, e, n, r, o)
      }
    })
  }, t.currentBackoffTime)
}

function ze(t, e, n, r, {
  onSuccess: o,
  onFailure: i
}) {
  e.bandwidthMonitor.add(t), n(t, n => {
    e.bandwidthMonitor.remove(t), ! function (t) {
      return "opaque" !== t.type && (0 === t.status && !navigator.onLine || 408 === t
        .status || 429 === t.status || (e = t.status, e >= 500));
      var e
    }(n) ? (e.transportStatus = 0, r.notify({
      type: "success",
      bandwidth: e.bandwidthMonitor.stats(),
      payload: t
    }), o()) : (e.transportStatus = e.bandwidthMonitor.ongoingRequestCount > 0 ? 1 : 2, t
      .retry = {
        count: t.retry ? t.retry.count + 1 : 1,
        lastFailureStatus: n.status
      }, r.notify({
        type: "failure",
        bandwidth: e.bandwidthMonitor.stats(),
        payload: t
      }), i())
  })
}

function Xe(t, e, n, r, o, i) {
  0 === t && e.queuedPayloads.isFull() && !e.queueFullReported && (o(
    `Reached max ${r} events size queued for upload: 20MiB`), e.queueFullReported = !0);
  const s = e.queuedPayloads;
  for (e.queuedPayloads = Ye(); s.size() > 0;) We(s.dequeue(), e, n, r, o, i)
}

function Ye() {
  const t = [];
  return {
    bytesCount: 0,
    enqueue(e) {
      return !this.isFull() && (t.push(e), this.bytesCount += e.bytesCount, !0)
    },
    first: () => t[0],
    dequeue() {
      const e = t.shift();
      return e && (this.bytesCount -= e.bytesCount), e
    },
    size: () => t.length,
    isFull() {
      return this.bytesCount >= je
    }
  }
}
var Je = 16384;

function Qe(t, e, n = 16384) {
  const r = new pt,
    o = {
      transportStatus: 0,
      currentBackoffTime: Ge,
      bandwidthMonitor: {
        ongoingRequestCount: 0,
        ongoingByteCount: 0,
        canHandle(t) {
          return 0 === this.ongoingRequestCount || this.ongoingByteCount + t.bytesCount <= 81920 &&
            this.ongoingRequestCount < 32
        },
        add(t) {
          this.ongoingRequestCount += 1, this.ongoingByteCount += t.bytesCount
        },
        remove(t) {
          this.ongoingRequestCount -= 1, this.ongoingByteCount -= t.bytesCount
        },
        stats() {
          return {
            ongoingByteCount: this.ongoingByteCount,
            ongoingRequestCount: this.ongoingRequestCount
          }
        }
      },
      queuedPayloads: Ye(),
      queueFullReported: !1
    };
  return {
    observable: r,
    send: n => {
      for (const i of t) We(n, o, (t, e) => {
        en(i, t, e)
      }, i.trackType, e, r)
    },
    sendOnExit: e => {
      for (const r of t) Ze(r, n, e)
    }
  }
}

function Ze(t, e, n) {
  if (n.bytesCount < e) try {
    const e = t.build("beacon", n);
    if (navigator.sendBeacon(e, n.data)) return
  } catch (r) {
    ! function (t) {
      tn || (tn = !0, lt(t))
    }(r)
  }
  en(t, n)
}
var tn = !1;

function en(t, e, n) {
  He(t.build("fetch", e), {
    method: "POST",
    body: e.data,
    mode: "cors"
  }).then(ut(t => n?.({
    status: t.status,
    type: t.type
  }))).catch(ut(() => n?.({
    status: 0
  })))
}
var nn = function (t) {
  return t.RECORDS = "records", t.PROFILES = "profiles", t
}({});

function rn() {
  const t = p.DatadogEventBridge;
  if (t) return {
    getCapabilities: () => JSON.parse(t.getCapabilities?.() || "[]"),
    getPrivacyLevel: () => t.getPrivacyLevel?.(),
    getIsTraceSampled: () => JSON.parse(t.getIsTraceSampled?.() || "null"),
    getAllowedWebViewHosts: () => JSON.parse(t.getAllowedWebViewHosts()),
    send(e, n, r) {
      const o = r ? {
        id: r
      } : void 0;
      t.send(JSON.stringify({
        eventType: e,
        event: n,
        view: o
      }))
    }
  }
}

function on(t) {
  const e = rn();
  return !!e && e.getCapabilities().includes(t)
}

function sn(t = p.location?.hostname) {
  return rn()?.getAllowedWebViewHosts().some(e => function (t, e) {
    if (!e.includes("*")) return t === e || t.endsWith(`.${e}`);
    const n = e.split("*");
    if (2 !== n.length) return h.error(`Invalid WebView host pattern "${e}": only one wildcard (*) is supported.`), !1;
    const [r, o] = n;
    return t.length > r.length + o.length && t.startsWith(r) && t.endsWith(o)
  }(t, e)) ?? !1
}

function an(t, e) {
  for (let n = t.length - 1; n >= 0; n -= 1) {
    const r = t[n];
    if (e(r, n, t)) return r
  }
}

function cn(t) {
  return Object.values(t)
}

function un(t) {
  return Object.entries(t)
}
var dn = {
  HIDDEN: "visibility_hidden",
  UNLOADING: "before_unload",
  PAGEHIDE: "page_hide",
  FROZEN: "page_frozen"
};

function ln() {
  return new pt(t => {
    const e = p.window;
    if (!e) return;
    const {
      stop: n
    } = we(e, ["visibilitychange", "freeze"], e => {
      "visibilitychange" === e.type && "hidden" === document.visibilityState ? t.notify({
        reason: dn.HIDDEN
      }) : "freeze" === e.type && t.notify({
        reason: dn.FROZEN
      })
    }, {
      capture: !0
    }), r = _e(e, "beforeunload", () => {
      t.notify({
        reason: dn.UNLOADING
      })
    }).stop;
    return () => {
      n(), r()
    }
  })
}

function fn(t) {
  return cn(dn).includes(t)
}

function pn() {
  let t = "",
    e = 0;
  return {
    isAsync: !1,
    get isEmpty() {
      return !t
    },
    write(n, r) {
      const o = Ae(n);
      e += o, t += n, r && r(o)
    },
    finish(t) {
      t(this.finishSync())
    },
    finishSync() {
      const n = {
        output: t,
        outputBytesCount: e,
        rawBytesCount: e,
        pendingData: ""
      };
      return t = "", e = 0, n
    },
    estimateEncodedBytesCount: t => t.length
  }
}
var mn = m ? 1 : 50;

function gn({
  pageMayExitObservable: t
}) {
  let e;
  const n = new pt,
    r = t.subscribe(t => {
      e = t.reason;
      try {
        n.notify(t.reason)
      } finally {
        e = void 0
      }
      c(t.reason)
    }),
    o = new pt(() => () => {
      r.unsubscribe()
    });
  let i, s = 0,
    a = 0;

  function c(t) {
    if (0 === a) return;
    const e = a,
      n = s;
    a = 0, s = 0, Wt(i), i = void 0, o.notify({
      reason: t,
      messagesCount: e,
      bytesCount: n
    })
  }
  return {
    flushObservable: o,
    prepareUrgentFlushObservable: n,
    forceFlush: c,
    get messagesCount() {
      return a
    },
    notifyBeforeAddMessage(t) {
      s + t >= Je && c(e ?? "bytes_limit"), a += 1, s += t, void 0 === i && (i = Gt(() => {
        c("duration_limit")
      }, 3e4))
    },
    notifyAfterAddMessage(t = 0) {
      s += t, a >= mn ? c(e ?? "messages_limit") : s >= Je && c(e ?? "bytes_limit")
    }
  }
}
var yn = 262144;

function vn({
  encoder: t = pn(),
  endpoints: e,
  reportError: n
}) {
  const r = Qe(e, n),
    o = gn({
      pageMayExitObservable: ln()
    });
  let i = {};
  const s = o.flushObservable.subscribe(e => function (e) {
    const n = cn(i).join("\n");
    i = {};
    const o = fn(e.reason),
      s = o ? r.sendOnExit : r.send;
    if (o && t.isAsync) {
      const e = t.finishSync();
      e.outputBytesCount && s(hn(e));
      const r = [e.pendingData, n].filter(Boolean).join("\n");
      r && s({
        data: r,
        bytesCount: Ae(r)
      })
    } else n && t.write(t.isEmpty ? n : `\n${n}`), t.finish(t => {
      s(hn(t))
    })
  }(e));

  function a(e, n) {
    const r = Re(e),
      s = t.estimateEncodedBytesCount(r);
    s >= yn ? h.warn(`Discarded a message whose size was bigger than the maximum allowed size 256KiB. ${E} ${S}/#technical-limitations`) : function (e, n, r) {
      if (void 0 !== r) {
        let s;
        void 0 !== i[r] ? s = n - t.estimateEncodedBytesCount(i[r]) : (o.notifyBeforeAddMessage(
          n), s = 0), i[r] = e, o.notifyAfterAddMessage(s)
      } else o.notifyBeforeAddMessage(n), t.write(t.isEmpty ? e :
        `\n${e}`, t => {
          o.notifyAfterAddMessage(t - n)
        })
    }(r, s, n)
  }
  return {
    get isEmpty() {
      return 0 === o.messagesCount
    },
    add: a,
    upsert: a,
    prepareUrgentFlushObservable: o.prepareUrgentFlushObservable,
    forceFlush: o.forceFlush,
    flushObservable: o.flushObservable,
    stop: s.unsubscribe
  }
}

function hn(t) {
  let e;
  return e = "string" == typeof t.output ? t.output : new Blob([t.output], {
    type: "text/plain"
  }), {
    data: e,
    bytesCount: t.outputBytesCount,
    encoding: t.encoding
  }
}
var bn = "log",
  Sn = "configuration",
  En = "usage";

function _n() {
  let t = [];
  return {
    register: e => (t.push(e), {
      unregister() {
        t = t.filter(t => t !== e)
      }
    }),
    trigger(e) {
      const n = [];
      for (const r of t) {
        const t = r(e);
        if ("DISCARDED" === t) return Tn;
        "SKIPPED" !== t && n.push(t)
      }
      return i(...n)
    }
  }
}
var wn, Tn = "DISCARDED",
  Cn = "SKIPPED",
  An = ["https://www.datadoghq-browser-agent.com", "https://www.datad0g-browser-agent.com",
    "https://d3uc069fcn7uxw.cloudfront.net", "https://d20xtzwzcl0ceb.cloudfront.net",
    "http://localhost", "<anonymous>"
  ],
  kn = function (t) {
    return t.LOGS = "browser-logs-sdk", t.RUM = "browser-rum-sdk", t
  }({}),
  Rn = function (t) {
    return t.CUSTOMER_DATA_METRIC_NAME = "Customer data measures", t
      .REMOTE_CONFIGURATION_METRIC_NAME = "remote configuration metrics", t
      .RECORDER_INIT_METRICS_TELEMETRY_NAME = "Recorder init metrics", t
      .SEGMENT_METRICS_TELEMETRY_NAME = "Segment network request metrics", t
      .SESSION_MANAGER_INIT_METRICS_TELEMETRY_NAME = "Session manager init metrics", t
  }({}),
  In = ["ddog-gov.com", "us2.ddog-gov.com"];

function On() {
  return wn || (wn = new gt(100)), wn
}

function xn(t, e, n) {
  const r = new pt,
    {
      enabled: o,
      metricsEnabled: s
    } = function (t, e, n, r, o = 1, s = 15) {
      const a = {},
        c = !In.includes(e.site) && w(e.telemetrySampleRate),
        u = {
          [bn]: c,
          [Sn]: c && w(e.telemetryConfigurationSampleRate),
          [En]: c && w(e.telemetryUsageSampleRate),
          metric: c && w(o)
        },
        d = {
          is_local_file: "file:" === p.location?.protocol,
          is_worker: m
        },
        l = On();
      return l.subscribe(({
          rawEvent: e,
          metricName: o
        }) => {
          if (o && !u.metric || !u[e.type]) return;
          const i = o || e.status || e.type;
          let c = a[i];
          if (c || (c = a[i] = new Set), c.size >= s) return;
          const l = Re(e);
          if (c.has(l)) return;
          const p = n.trigger({
            startTime: X().relative
          });
          if ("DISCARDED" === p) return;
          const m = f(p, t, e, d);
          r.notify(m), Ve("telemetry", m), c.add(l)
        }), l.unbuffer(),
        function (t) {
          $ = t
        }(Mn), {
          enabled: c,
          metricsEnabled: u.metric
        };

      function f(t, n, r, o) {
        return i({
          type: "telemetry",
          date: X().timeStamp,
          service: n,
          version: "7.6.0",
          source: "browser",
          _dd: {
            format_version: 2
          },
          telemetry: i(r, {
            runtime_env: o,
            connectivity: Be(),
            sdk_setup: "npm"
          }),
          ddtags: Le(e).join(","),
          experimental_features: Array.from(Ht())
        }, t)
      }
    }(t, e, n, r),
    {
      stop: a
    } = function (t, e) {
      const n = [];
      if (sn()) {
        const t = rn(),
          r = e.subscribe(e => t.send("internal_telemetry", e));
        n.push(r.unsubscribe)
      } else {
        const r = [kt(t, "rum")],
          o = Rt(t, "rum");
        o && function (t) {
          return t.site === wt
        }(t) && r.push(o);
        const i = vn({
          endpoints: r,
          reportError: Yt
        });
        n.push(i.stop);
        const s = e.subscribe(i.add);
        n.push(s.unsubscribe)
      }
      return {
        stop: () => n.forEach(t => t())
      }
    }(e, r);
  return {
    stop: a,
    enabled: o,
    metricsEnabled: s
  }
}

function Nn(t, e) {
  l() && h.debug("[Telemetry]", t, e), On().notify({
    rawEvent: {
      type: bn,
      message: t,
      status: "debug",
      ...e
    }
  })
}

function Mn(t, e) {
  On().notify({
    rawEvent: {
      type: bn,
      status: "error",
      ...Ln(t),
      ...e
    }
  })
}

function Dn(t, e) {
  On().notify({
    rawEvent: {
      type: bn,
      message: t,
      status: "debug",
      ...e
    },
    metricName: t
  })
}

function Pn(t) {
  On().notify({
    rawEvent: {
      type: En,
      usage: t
    }
  })
}

function Ln(t) {
  if (Pe(t)) {
    const e = Qt(t);
    return {
      error: {
        kind: e.name,
        stack: pe(Un(e))
      },
      message: e.message
    }
  }
  return {
    error: {
      stack: De
    },
    message: `Uncaught ${Re(t)}`
  }
}

function Un(t) {
  return t.stack = t.stack.filter(t => !t.url || An.some(e => t.url.startsWith(e))), t
}
var Vn = new Map,
  $n = new Set,
  Fn = !1;

function qn() {
  const t = p.window?.DD_SOURCE_CODE_CONTEXT;
  if (!t) return;
  let e = !1,
    n = !1,
    r = !1;
  for (const [o, i] of Object.entries(t)) {
    if (e = e || void 0 !== i.ddDebugId, n = n || void 0 !== i.service, r = r || void 0 !== i
      .version, $n.has(o)) continue;
    $n.add(o);
    const t = Qt({
      stack: o
    }).stack[0]?.url;
    t && !Vn.has(t) && Vn.set(t, i)
  }
  Fn || (Fn = !0, Pn({
    feature: "source-code-context",
    use_debug_id: e,
    use_service: n,
    use_version: r
  }))
}

function Bn(t) {
  qn();
  const e = new Set,
    n = [];
  for (const r of t) {
    if (e.has(r)) continue;
    e.add(r);
    const t = Vn.get(r)?.ddDebugId;
    void 0 !== t && n.push({
      url: r,
      id: t
    })
  }
  return n.length ? n : void 0
}

function Hn({
  originalError: t,
  stackTrace: e,
  source: n,
  useFallbackStack: r = !0,
  nonErrorPrefix: o
}) {
  const i = Pe(t);
  return {
    source: n,
    type: e ? e.name : void 0,
    message: Kn(e, i, o, t),
    stack: e ? pe(e) : r ? De : void 0
  }
}

function jn(t) {
  return t?.stack.map(t => t.url).filter(t => !!t) ?? []
}

function Gn(t, e) {
  const n = e.flatMap(({
    stackTrace: t
  }) => jn(t));
  return Bn(jn(t).concat(n))
}

function Wn({
  stackTrace: t,
  originalError: e,
  handlingStack: n,
  componentStack: r,
  startClocks: o,
  nonErrorPrefix: i,
  useFallbackStack: s = !0,
  source: a,
  handling: c
}) {
  const u = t ?? (Pe(e) ? Qt(e) : void 0),
    d = Pe(e) ? function (t) {
      const e = [];
      let n = t.cause;
      for (; null != n && e.length < 10;) {
        const t = Pe(n),
          r = t ? Qt(n) : void 0;
        e.push({
          originalError: n,
          stackTrace: r
        }), n = t ? n.cause : void 0
      }
      return e
    }(e) : [],
    l = Hn({
      originalError: e,
      stackTrace: u,
      source: a,
      useFallbackStack: s,
      nonErrorPrefix: i
    }),
    f = d.map(({
      originalError: t,
      stackTrace: e
    }) => Hn({
      originalError: t,
      stackTrace: e,
      source: a,
      useFallbackStack: !1
    }));
  return {
    startClocks: o,
    handling: c,
    handlingStack: n,
    componentStack: r,
    originalError: e,
    ...l,
    debugIds: Gn(u, d),
    causes: f.length ? f : void 0,
    fingerprint: zn(e),
    context: Xn(e)
  }
}

function Kn(t, e, n, r) {
  return t?.message && t?.name ? t.message : e ? "Empty message" : n ?
    `${n} ${Re(Oe(r))}` : Re(Oe(r))
}

function zn(t) {
  return Pe(t) && "dd_fingerprint" in t ? String(t.dd_fingerprint) : void 0
}

function Xn(t) {
  if (e(t)) return t.dd_context
}

function Yn() {
  return new pt(t => {
    const e = (e, n) => {
        const r = Wn({
          stackTrace: n,
          originalError: e,
          startClocks: X(),
          nonErrorPrefix: "Uncaught",
          source: $e.SOURCE,
          handling: "unhandled"
        });
        t.notify(r)
      },
      {
        stop: n
      } = (r = e, ge(p, "onerror", ({
        parameters: [t, e, n, o, i]
      }) => {
        let s;
        Pe(i) || (s = ce(t, e, n, o)), r(i ?? t, s)
      }));
    var r;
    const {
      stop: o
    } = function (t) {
      return Te(p.window, "unhandledrejection") ? ge(p, "onunhandledrejection", ({
        parameters: [e]
      }) => {
        t(e.reason || "Empty reason")
      }) : {
        stop: Yt
      }
    }(e);
    return () => {
      n(), o()
    }
  })
}

function Jn(t, e, n) {
  const r = t[e];
  r && !r.q && r.version && h.warn(
      "SDK is loaded more than once. This is unsupported and might have unexpected behavior."), t[
    e] = n, r?.q && r.q.forEach(t => _(t, "onReady callback threw an error:")())
}

function Qn(t, e) {
  e.silentMultipleInit || h.error(`${t} is already initialized.`)
}
var Zn = "intervention",
  tr = "csp_violation";

function er(t) {
  const e = [];
  t.includes(tr) && e.push(new pt(t => {
    if (!Te(document, "securitypolicyviolation")) return;
    const {
      stop: e
    } = _e(document, "securitypolicyviolation", e => {
      t.notify(function (t) {
        const e = `'${t.blockedURI}' blocked by '${t.effectiveDirective}' directive`;
        return nr({
          type: t.effectiveDirective,
          message: `${tr}: ${e}`,
          originalError: t,
          csp: {
            disposition: t.disposition
          },
          stack: rr(t.effectiveDirective, t.originalPolicy ?
            `${e} of the policy "${P(t.originalPolicy,100,"...")}"` : "no policy", t.sourceFile, t
            .lineNumber, t.columnNumber)
        })
      }(e))
    });
    return e
  }));
  const n = t.filter(t => t !== tr);
  return n.length && e.push(function (t) {
    return new pt(e => {
      if (!window.ReportingObserver) return;
      const n = ut((t, n) => t.forEach(t => e.notify(function (t) {
          const {
            type: e,
            body: n
          } = t;
          return nr({
            type: n.id,
            message: `${e}: ${n.message}`,
            originalError: t,
            stack: rr(n.id, n.message, n.sourceFile, n.lineNumber, n.columnNumber)
          })
        }(t)))),
        r = new window.ReportingObserver(n, {
          types: t,
          buffered: !0
        });
      return r.observe(), () => {
        r.disconnect()
      }
    })
  }(n)), mt(...e)
}

function nr(t) {
  return {
    startClocks: X(),
    source: $e.REPORT,
    handling: "unhandled",
    ...t
  }
}

function rr(t, e, n, r, o) {
  return n ? pe({
    name: t,
    message: e,
    stack: [{
      func: "?",
      url: n,
      line: r ?? void 0,
      column: o ?? void 0
    }]
  }) : void 0
}

function or(t) {
  return Array.isArray(t) && t.length > 0
}
var ir, sr = 1 / 0,
  ar = new Set;

function cr({
  expireDelay: t,
  maxEntries: e
}) {
  let n = [];
  const r = () => {
    if (!t) return;
    const e = z() - t;
    for (; n.length > 0 && n[n.length - 1].endTime < e;) n.pop()
  };
  return t && (ir || (ir = Kt(() => {
    ar.forEach(t => t())
  }, 6e4)), ar.add(r)), {
    add: function (t, r) {
      const o = {
        value: t,
        startTime: r,
        endTime: sr,
        remove: () => {
          ! function (t, e) {
            const n = t.indexOf(e);
            n >= 0 && t.splice(n, 1)
          }(n, o)
        },
        close: t => {
          o.endTime = t
        }
      };
      return e && n.length >= e && n.pop(), n.unshift(o), o
    },
    find: function (t = Infinity, e = {
      returnInactive: !1
    }) {
      for (const r of n)
        if (r.startTime <= t) {
          if (e.returnInactive || t <= r.endTime) return r.value;
          break
        }
    },
    closeActive: function (t) {
      const e = n[0];
      e?.endTime === sr && e.close(t)
    },
    findAll: function (t = Infinity, e = 0) {
      const r = K(t, e);
      return n.filter(e => e.startTime <= r && t <= e.endTime).map(t => t.value)
    },
    findAllEntries: function (t = Infinity, e = 0) {
      const r = K(t, e);
      return n.filter(e => e.startTime <= r && t <= e.endTime)
    },
    getEntries: function (t) {
      return n.filter(e => e.startTime === t)
    },
    reset: function () {
      n = []
    },
    stop: function () {
      ar.delete(r), 0 === ar.size && ir && (zt(ir), ir = void 0)
    }
  }
}

function ur(t, e) {
  return t * e / 100
}
var dr = new Map;

function lr(t, e) {
  if (100 === e) return !0;
  if (0 === e) return !1;
  const n = dr.get(e);
  if (t === n?.sessionId) return n.decision;
  const r = function (t, e) {
    const n = 2n ** 64n;
    return Number(1111111111111111111n * t % n) <= e / 100 * Number(n)
  }(BigInt(`0x${t.split("-")[4]}`), e);
  return dr.set(e, {
    sessionId: t,
    decision: r
  }), r
}
var fr = 144e5,
  pr = B,
  mr = "cookie",
  gr = "memory",
  yr = "local-storage";
async function vr(t, e) {
  const n = `dd_cookie_test_${N()}`,
    r = "test",
    o = t(n, e);
  try {
    return await o.getAllAndSet(() => ({
      value: r,
      expireDelay: q
    })), (await o.getAll()).includes(r)
  } catch (i) {
    return h.error(i), !1
  } finally {
    try {
      await o.getAllAndSet(() => ({
        value: "",
        expireDelay: 0
      }))
    } catch {}
  }
}

function hr(t, e) {
  const n = p.cookieStore,
    r = new pt(() => _e(n, "change", e => {
      (e.changed.some(e => e.name === t) || e.deleted.some(e => e.name === t)) && r.notify()
    }).stop);
  return {
    getAll: async () => (await n.getAll(t)).map(t => t.value),
    async getAllAndSet(r) {
      const o = await n.getAll(t),
        {
          value: i,
          expireDelay: s
        } = r(o.map(t => t.value));
      try {
        await n.set({
          name: t,
          value: i,
          expires: H() + s,
          path: "/",
          sameSite: e.crossSite ? "none" : "strict",
          domain: e.domain,
          secure: e.secure,
          partitioned: e.partitioned
        })
      } catch (a) {
        if (!t.startsWith("dd_cookie_test_")) {
          const n = it(t);
          Nn("Failed to set cookie using Cookie Store API", {
            "error.message": a.message,
            newValue: i,
            cookieOptions: {
              ...e
            },
            cookies: o.map(t => ({
              ...t
            })),
            cookieCount: o.length,
            documentCookies: n
          })
        }
      }
    },
    observable: r
  }
}

function br(t, e) {
  let n = it(t);
  const r = new pt(() => {
    const e = Kt(() => {
      o(it(t))
    }, 1e3);
    return () => {
      zt(e)
    }
  });

  function o(t) {
    String(t) !== String(n) && (n = t, r.notify())
  }
  return {
    getAll: () => Promise.resolve(it(t)),
    async getAllAndSet(n) {
      const {
        value: r,
        expireDelay: i
      } = n(it(t));
      rt(t, r, i, e), await Promise.resolve(), o([r])
    },
    observable: r
  }
}

function Sr() {
  const t = p.cookieStore;
  return Boolean(t && Te(t, "change"))
}
var Er = "_dd_s_v2",
  _r = "_dd_s",
  wr = "_DD_SESSION";
var Tr, Cr = /^([a-zA-Z]+)=([a-z0-9-]+)$/;

function Ar(t) {
  return t.created ? Number(t.created) : void 0
}

function kr(t) {
  const e = t.expire && Number(t.expire),
    n = Ar(t);
  if (e && n) return Math.min(e, n + fr)
}

function Rr(t, e) {
  const n = {
    isExpired: "1"
  };
  return e.trackAnonymousUser && t?.anonymousId && (n.anonymousId = t?.anonymousId), n
}

function Ir(t) {
  return O(t)
}

function Or(t) {
  return void 0 !== t.isExpired || ! function (t) {
    const e = kr(t);
    return !!e && H() < e
  }(t)
}

function xr(t) {
  t.expire = String(H() + 9e5)
}

function Nr(t) {
  return un(t).map(([t, e]) => "anonymousId" === t ? `aid=${e}` :
    `${t}=${e}`).join("&")
}

function Mr(t) {
  const e = {};
  return function (t) {
    return !!t && (-1 !== t.indexOf("&") || Cr.test(t))
  }(t) && t.split("&").forEach(t => {
    const n = Cr.exec(t);
    if (null !== n) {
      const [, t, r] = n;
      "aid" === t ? e.anonymousId = r : e[t] = r
    }
  }), e
}

function Dr(t, e) {
  return Ir(t) ? (e.trackAnonymousUser && (t.anonymousId = N()), Rr(t, e)) : t
}

function Pr(t, e) {
  if (Ir(t)) return t;
  let n = t;
  return Or(t) && (n = Rr(t, e)), n.id || (n.id = N(), n.created = String(H())), e
    .trackAnonymousUser && !n.anonymousId && (n.anonymousId = N()), delete n.isExpired, xr(n), n
}

function Lr(t, e) {
  const {
    cookieOptions: n,
    cookieApi: r
  } = t, o = new pt, i = !!e.trackAnonymousUser, s = Fr(n), a = Ur(r, n);
  let c = !0;

  function u(t) {
    return a.getAllAndSet(e => {
      let r = Vr(e, s);
      return c && O(r) && (r = Vr(it(_r), s)), c = !1, {
        value: $r(t(r), n),
        expireDelay: i ? pr : fr
      }
    })
  }
  return a.observable.subscribe(() => {
    a.getAll().then(t => {
      o.notify(Vr(t, s))
    }).catch(t => lt(new Error(`Error while reading session cookies on change: ${t}`)))
  }), {
    async setSessionState(t, e) {
      "undefined" != typeof navigator && navigator.locks ? await navigator.locks.request(Er,
      () => u(t)).catch(t => {
        if (! function (t) {
            return t instanceof Error && ("AbortError" === t.name || t.message.includes(
              "no longer runnable"))
          }(t)) throw t
      }) : (Tr = (Tr ?? Promise.resolve()).then(() => u(t)), await Tr)
    },
    sessionObservable: o
  }
}

function Ur(t, e) {
  return 1 === t ? hr(Er, e) : br(Er, e)
}

function Vr(t, e) {
  let n;
  for (const r of t.slice().reverse())
    if (n = Mr(r), n.c === e) break;
  return delete n?.c, n ?? {}
}

function $r(t, e) {
  return Nr(O(t) ? t : {
    ...t,
    c: Fr(e)
  })
}

function Fr(t) {
  let e = 0;
  return e |= 0, e |= (t.domain ? t.domain.split(".").length - 1 : 0) << 1, e |= t.crossSite ? 1 :
    0, e.toString(16)
}
async function qr(t) {
  const e = (n = t.sessionPersistence, Array.isArray(n) ? n : void 0 !== n ? [n] : m ? [gr] : [
    mr]);
  var n;
  for (const r of e) {
    const e = await Br(r, t);
    if (void 0 !== e) return e
  }
}

function Br(t, e) {
  switch (t) {
    case mr:
      return async function (t) {
        const {
          cookieOptions: e
        } = t;
        if (e) return Sr() && await vr(hr, e) ? {
          type: mr,
          cookieOptions: e,
          cookieApi: 1
        } : await vr(br, e) ? {
          type: mr,
          cookieOptions: e,
          cookieApi: 0
        } : void 0
      }(e);
    case yr:
      return function () {
        try {
          const t = N(),
            e = `_dd_test_${t}`;
          localStorage.setItem(e, t);
          const n = localStorage.getItem(e);
          return localStorage.removeItem(e), t === n ? {
            type: yr
          } : void 0
        } catch {
          return
        }
      }();
    case gr:
      return {
        type: gr
      };
    default:
      return void h.error(`Invalid session persistence '${String(t)}'`)
  }
}

function Hr(t, e) {
  switch (t.type) {
    case mr:
      return Lr(t, e);
    case yr:
      return function () {
        const t = new pt(t => _e(window, "storage", e => {
          "_dd_s_v2" === e.key && e.storageArea === localStorage && t.notify(Mr(e.newValue))
        }).stop);
        let e = !0;
        return {
          async setSessionState(n, r) {
            let o = Mr(localStorage.getItem(Er));
            e && Ir(o) && (o = Mr(localStorage.getItem(_r))), e = !1;
            const i = n(o);
            localStorage.setItem(Er, Nr(i)), await Promise.resolve(), t.notify(i)
          },
          sessionObservable: t
        }
      }();
    case gr:
      return function () {
        const t = p;
        t._DD_SESSION || (t[wr] = {});
        const e = t[wr],
          n = new pt,
          r = e.onChange;
        return e.onChange = t => {
          r?.(t), n.notify(t)
        }, {
          async setSessionState(t, n) {
            const r = R(t(e.state ?? {}));
            e.state = r, await Promise.resolve(), e.onChange?.(r)
          },
          sessionObservable: n
        }
      }()
  }
}
var jr = q,
  Gr = [];
async function Wr(t, e) {
  const n = z(),
    r = new pt,
    o = new pt,
    i = await qr(t);
  if (!i) return void h.warn("No storage available for session. We will not send any data.");
  const s = Hr(i, t),
    a = cr({
      maxEntries: 1e3
    });
  Gr.push(() => a.stop());
  let c = !1;
  const {
    throttled: u,
    cancel: d
  } = Xt(() => {
    c = !1, s.setSessionState(e => Pr(e, t), "expandOrRenewOnActivity").catch(lt)
  }, F);
  let l;
  Gr.push(d), Gr.push(() => Wt(l));
  let f = !1;
  Gr.push(() => {
    f = !0
  });
  let p = await g().catch(t => lt(new Error(`Error while resolving initial session state: ${t}`)));
  if (p && !f) {
    for (; !e.isGranted();) {
      if (b(), await new Promise(t => e.onGrantedOnce(t)), f) return;
      if (p = await g().catch(lt), !p || f) return
    }
    return a.add(S(p), Y().relative), y(p),
      function () {
        const t = s.sessionObservable.subscribe(t => {
          y(t), v(t)
        });
        Gr.push(() => t.unsubscribe())
      }(), e.observable.subscribe(() => {
        e.isGranted() ? (c = !1, s.setSessionState(e => Pr(e, t), "expandOrRenewOnConsent")
          .catch(lt)) : b()
      }), m || (function (t) {
        const {
          stop: e
        } = we(window, ["click", "touchstart", "keydown", "scroll"], t, {
          capture: !0,
          passive: !0
        });
        Gr.push(e)
      }(() => {
        e.isGranted() && u()
      }), function (t) {
        const e = () => {
            "visible" === document.visibilityState && t()
          },
          {
            stop: n
          } = _e(document, "visibilitychange", e);
        Gr.push(n);
        const r = Kt(e, jr);
        Gr.push(() => {
          zt(r)
        })
      }(() => {
        c || s.setSessionState(t => function (t) {
          return Or(t) || Ir(t) || !t.id || xr(t), t
        }(t), "expandOnVisibility").catch(lt)
      }), function (t) {
        const {
          stop: e
        } = _e(window, "resume", t, {
          capture: !0
        });
        Gr.push(e)
      }(() => {
        s.setSessionState(e => Dr(e, t), "initializeOnResume").catch(lt)
      })), Dn("Session manager init metrics", {
        metrics: {
          duration: G(n, z())
        }
      }), {
        findSession: (t, e) => a.find(t, e),
        findTrackedSession: (e, {
          returnInactive: n = !1,
          maxAge: r = 432e5
        } = {}) => {
          const o = a.find(e, {
            returnInactive: n
          });
          if (o && "invalid" !== o.id && lr(o.id, t.sessionSampleRate) && !(H() - o.createdAt >
              r)) return o
        },
        renewObservable: r,
        expireObservable: o,
        expire: b,
        updateSessionState: t => {
          s.setSessionState(e => ({
            ...e,
            ...t
          }), "updateState").catch(lt)
        }
      }
  }
  async function g() {
    let e = {};
    return await s.setSessionState(n => (e = Pr(Dr(n, t), t), e), "initialize"), e
  }

  function y(n) {
    Wt(l);
    const r = kr(n);
    r && (l = Gt(() => {
      s.setSessionState(n => Or(n) ? (e.isGranted() || delete n.anonymousId, Rr(n, t)) : n,
        "expireOnTimeout").catch(lt)
    }, r - H()))
  }

  function v(t) {
    const e = a.find(),
      n = void 0 !== e?.id,
      i = void 0 !== t.id,
      s = n && i && e.id !== t.id;
    if (!n || i && !s || (c = !0, o.notify(), a.closeActive(z())), !i || n && !s) n && i && !s &&
      (e.isReplayForced = !!t.forcedReplay);
    else {
      if (c) return;
      a.add(S(t), z()), r.notify()
    }
  }

  function b() {
    d();
    const n = Rr(a.find(), t);
    e.isGranted() || delete n.anonymousId, v(n), s.setSessionState(n => (e.isGranted() || delete n
      .anonymousId, Rr(n, t)), "expire").catch(lt)
  }

  function S(t) {
    const e = Ar(t) ?? j();
    return t.id ? {
      id: t.id,
      isReplayForced: !!t.forcedReplay,
      anonymousId: t.anonymousId,
      createdAt: e
    } : {
      id: "invalid",
      isReplayForced: !1,
      anonymousId: void 0,
      createdAt: e
    }
  }
}
var Kr;

function zr(t, e, n = 3e3) {
  let r = 0,
    o = !1;
  return {
    isLimitReached() {
      if (0 === r && Gt(() => {
          r = 0
        }, q), r += 1, r <= n || o) return o = !1, !1;
      if (r === n + 1) {
        o = !0;
        try {
          e(`Reached max number of ${t}s by minute: ${n}`)
        } finally {
          o = !1
        }
      }
      return !0
    }
  }
}

function Xr(t, e) {
  return document.readyState === t || "complete" === document.readyState ? (e(), {
    stop: Yt
  }) : _e(window, "complete" === t ? "load" : "DOMContentLoaded", e, {
    once: !0
  })
}

function Yr(t) {
  return new Promise(e => {
    Xr(t, e)
  })
}
var Jr = new WeakMap;

function Qr() {
  return Kr || (Kr = "XMLHttpRequest" in p ? new pt(t => {
    const {
      stop: e
    } = ge(XMLHttpRequest.prototype, "open", Zr), {
      stop: n
    } = ge(XMLHttpRequest.prototype, "send", e => {
      ! function ({
        target: t,
        parameters: [e],
        handlingStack: n
      }, r) {
        const o = Jr.get(t);
        if (!o) return;
        const i = o;
        i.state = "start", i.startClocks = X(), i.isAborted = !1, i.xhr = t, i
          .handlingStack = n, i.requestBody = e;
        let s = !1;
        const {
          stop: a
        } = ge(t, "onreadystatechange", () => {
          t.readyState === XMLHttpRequest.DONE && c()
        }), c = () => {
          if (u(), a(), s) return;
          s = !0;
          const e = o;
          e.duration = G(i.startClocks.timeStamp, j()), e.status = t.status, "string" ==
            typeof t.response && (e.responseBody = t.response), r.notify({
              ...e,
              state: "complete"
            })
        }, {
          stop: u
        } = _e(t, "loadend", c);
        r.notify(i)
      }(e, t)
    }, {
      computeHandlingStack: !0
    }), {
      stop: r
    } = ge(XMLHttpRequest.prototype, "abort", to);
    return () => {
      e(), n(), r()
    }
  }) : new pt), Kr
}

function Zr({
  target: t,
  parameters: [e, n]
}) {
  Jr.set(t, {
    state: "open",
    method: String(e).toUpperCase(),
    url: g(String(n))
  })
}

function to({
  target: t
}) {
  const e = Jr.get(t);
  e && (e.isAborted = !0)
}
var eo, no, ro = function (t) {
    return t[t.IGNORE = 0] = "IGNORE", t[t.COLLECT = 1] = "COLLECT", t
  }({}),
  oo = [];

function io({
  responseBodyAction: t
} = {}) {
  return t && oo.push(t), eo || (eo = new pt(t => {
    if (!p.fetch) return;
    const {
      stop: e
    } = ge(p, "fetch", e => function ({
      parameters: t,
      onPostCall: e,
      handlingStack: n
    }, r) {
      const [o, i] = t;
      let s = i?.method;
      void 0 === s && o instanceof Request && (s = o.method);
      const a = void 0 !== s ? String(s).toUpperCase() : "GET",
        c = o instanceof Request ? o.url : g(String(o)),
        u = {
          state: "start",
          init: i,
          input: o,
          method: a,
          startClocks: X(),
          url: c,
          handlingStack: n,
          isAbortedOnStart: o instanceof Request && o.signal?.aborted || i?.signal
            ?.aborted || !1
        };
      r.notify(u), t[0] = u.input, t[1] = u.init, e(t => {
        (async function (t, e, n) {
          const r = n;
          let o;
          try {
            o = await e
          } catch (i) {
            return void t.notify({
              ...r,
              state: "resolve",
              status: 0,
              isAborted: r.init?.signal?.aborted ||
                i instanceof DOMException && i.code === DOMException
                .ABORT_ERR,
              error: i
            })
          }
          if (r.response = o, r.status = o.status, r.responseType = o.type, r
            .isAborted = !1, 1 === oo.reduce((t, e) => Math.max(t, e(r)), 0)) {
            const t = function (t) {
              try {
                return t.clone()
              } catch {
                return
              }
            }(o);
            if (t?.body) try {
              const e = await async function (t) {
                const e = t.getReader(),
                  n = [];
                for (;;) {
                  const t = await e.read();
                  if (t.done) break;
                  n.push(t.value)
                }
                return e.cancel().catch(Yt), ke(n)
              }(t.body);
              r.responseBody = (new TextDecoder).decode(e)
            } catch {}
          }
          t.notify({
            ...r,
            state: "resolve"
          })
        })(r, t, u).catch(lt)
      })
    }(e, t), {
      computeHandlingStack: !0
    });
    return e
  })), eo
}

function so() {
  return no || (no = new pt(t => {
    if ("function" != typeof p.WebSocket) return;
    const {
      stop: e
    } = ye(p, "WebSocket", ({
      parameters: e,
      onPostCall: n
    }) => {
      const r = Array.isArray(e[1]) ? [].concat(e[1]) : e[1],
        o = X();
      n(e => {
        t.notify({
            state: "connecting",
            instance: e,
            url: e.url,
            protocols: r,
            startClocks: o
          }),
          function (t, e) {
            const {
              stop: n
            } = _e(t, "open", () => {
              e.notify({
                state: "open",
                instance: t,
                openClocks: X(),
                protocol: t.protocol || ""
              }), n()
            }), {
              stop: r
            } = _e(t, "message", n => {
              e.notify({
                state: "message-in",
                instance: t,
                size: ao(n.data),
                at: X()
              })
            }), {
              stop: o
            } = _e(t, "close", n => {
              e.notify({
                state: "closed",
                instance: t,
                code: n.code,
                reason: n.reason,
                wasClean: n.wasClean,
                at: X()
              }), r(), o()
            })
          }(e, t)
      })
    }), {
      stop: n
    } = ge(p.WebSocket.prototype, "send", ({
      target: e,
      parameters: [n],
      onPostCall: r
    }) => {
      const o = ao(n),
        i = e.bufferedAmount;
      r(() => {
        t.notify({
          state: "message-out",
          instance: e,
          size: o,
          bufferedAmountPreSend: i,
          at: X()
        })
      })
    });
    return () => {
      e(), n()
    }
  })), no
}

function ao(t) {
  return "string" == typeof t ? Ae(t) : t instanceof ArrayBuffer || ArrayBuffer.isView(t) ? t
    .byteLength : "undefined" != typeof Blob && t instanceof Blob ? t.size : 0
}

function co(t, e) {
  if (window.requestIdleCallback && window.cancelIdleCallback) {
    const n = window.requestIdleCallback(ut(t), e);
    return () => window.cancelIdleCallback(n)
  }
  return function (t) {
    const e = H(),
      n = Gt(() => {
        t({
          didTimeout: !1,
          timeRemaining: () => Math.max(0, 50 - (H() - e))
        })
      }, 0);
    return () => Wt(n)
  }(t)
}

function uo() {
  const t = [];

  function e(e) {
    let r;
    if (!e || e.didTimeout) {
      const t = performance.now();
      r = () => 30 - (performance.now() - t)
    } else r = e.timeRemaining.bind(e);
    for (; r() > 0 && t.length;) t.shift()();
    t.length && n()
  }

  function n() {
    co(e, {
      timeout: 1e3
    })
  }
  return {
    push(e) {
      1 === t.push(e) && n()
    },
    stop() {
      t.length = 0
    }
  }
}
var lo = {};

function fo(t) {
  return mt(...t.map(t => (lo[t] || (lo[t] = function (t) {
    return new pt(e => {
      const n = a[t];
      return a[t] = (...r) => {
        n.apply(console, r);
        const o = fe("console error");
        dt(() => {
          e.notify(function (t, e, n) {
            const r = t.map(t => function (t) {
              return "string" == typeof t ? Oe(t) : Pe(t) ? me(Qt(t)) :
                Re(Oe(t), void 0, 2)
            }(t)).join(" ");
            if (e === s.error) {
              const o = Wn({
                originalError: t.find(Pe),
                handlingStack: n,
                startClocks: X(),
                source: $e.CONSOLE,
                handling: "handled",
                nonErrorPrefix: "Provided",
                useFallbackStack: !1
              });
              return o.message = r, {
                api: e,
                message: r,
                handlingStack: n,
                error: o
              }
            }
            return {
              api: e,
              message: r,
              error: void 0,
              handlingStack: n
            }
          }(r, t, o))
        })
      }, () => {
        a[t] = n
      }
    })
  }(t)), lo[t])))
}

function po(t, e, n) {
  const r = {
    ...t
  };
  for (const [o, {
      required: i,
      type: s
    }] of Object.entries(e)) "string" !== s || mo(r[o]) || (r[o] = String(r[o])), i && mo(r[o]) && h
    .warn(`The property ${o} of ${n} is required; context will not be sent to the intake.`);
  return r
}

function mo(t) {
  return null == t || "" === t
}

function go(e = "", {
  propertiesConfig: n = {}
} = {}) {
  let r = {};
  const i = new pt,
    s = {
      getContext: () => o(r),
      setContext: o => {
        ! function (e) {
          const n = "object" === t(e);
          return n || h.error("Unsupported context:", e), n
        }(o) ? s.clearContext(): r = Oe(po(o, n, e)), i.notify()
      },
      setContextProperty: (t, o) => {
        r = Oe(po({
          ...r,
          [t]: o
        }, n, e)), i.notify()
      },
      removeContextProperty: t => {
        delete r[t], po(r, n, e), i.notify()
      },
      clearContext: () => {
        r = {}, i.notify()
      },
      changeObservable: i
    };
  return s
}

function yo(t, e, n, r) {
  return ut((...o) => (r && Pn({
    feature: r
  }), t()[e][n](...o)))
}

function vo(t, e, n) {
  t.changeObservable.subscribe(() => {
    const r = t.getContext();
    n.notify(t => t[e].setContext(r))
  })
}
var ho = "_dd_c",
  bo = [];

function So(t, e, n) {
  if ("undefined" == typeof window || "undefined" == typeof localStorage) return;
  const r = function (t, e) {
    return `${ho}_${t}_${e}`
  }(e, n);
  bo.push(_e(window, "storage", ({
    key: e
  }) => {
    r === e && t.setContext(s())
  })), t.changeObservable.subscribe(function () {
    localStorage.setItem(r, JSON.stringify(t.getContext()))
  });
  const o = i(s(), t.getContext());

  function s() {
    const t = localStorage.getItem(r);
    return t ? k(t) ?? {} : {}
  }
  O(o) || t.setContext(o)
}
var Eo = "userContext",
  _o = "globalContext",
  wo = "accountContext",
  To = "getContext",
  Co = "setContext",
  Ao = "setContextProperty",
  ko = "removeContextProperty",
  Ro = "clearContext";

function Io() {
  return go("account", {
    propertiesConfig: {
      id: {
        type: "string",
        required: !0
      },
      name: {
        type: "string"
      }
    }
  })
}
var Oo, xo = "_dd_tab_id";

function No(t) {
  const e = function () {
    Oo || (Oo = function () {
      try {
        const t = sessionStorage.getItem(xo);
        if (t) return t;
        const e = N();
        return sessionStorage.setItem(xo, e), e
      } catch {
        return
      }
    }() ?? N());
    return Oo
  }();
  t.register(() => ({
    tab: {
      id: e
    }
  }))
}

function Mo() {
  return go("global context")
}

function Do() {
  return go("user", {
    propertiesConfig: {
      id: {
        type: "string"
      },
      name: {
        type: "string"
      },
      email: {
        type: "string"
      }
    }
  })
}
var Po = "datadog-synthetics-",
  Lo = `${Po}public-id`,
  Uo = `${Po}result-id`,
  Vo = `${Po}injects-rum`,
  $o = `${Po}rum-context`;

function Fo() {
  return !m && Boolean(p._DATADOG_SYNTHETICS_INJECTS_RUM || st(Vo))
}

function qo() {
  const t = function () {
    const t = p._DATADOG_SYNTHETICS_RUM_CONTEXT;
    if (t) return t;
    const e = st($o);
    return e ? k(decodeURIComponent(e)) : {
      test_id: window._DATADOG_SYNTHETICS_PUBLIC_ID || st(Lo),
      result_id: window._DATADOG_SYNTHETICS_RESULT_ID || st(Uo)
    }
  }();
  return "object" == typeof (e = t) && null !== e && "string" == typeof e.test_id && "string" ==
    typeof e.result_id ? t : void 0;
  var e
}
var Bo = "document",
  Ho = "xhr",
  jo = "beacon",
  Go = "fetch",
  Wo = "css",
  Ko = "js",
  zo = "image",
  Xo = "font",
  Yo = "media",
  Jo = "websocket",
  Qo = "other",
  Zo = {
    FETCH: Go,
    XHR: Ho
  },
  ti = function (t) {
    return t[t.RUNTIME_ERROR = 0] = "RUNTIME_ERROR", t[t.FETCH = 1] = "FETCH", t[t.XHR = 2] = "XHR",
      t[t.CONSOLE = 3] = "CONSOLE", t
  }({});

function ei() {
  try {
    return (new Intl.DateTimeFormat).resolvedOptions().timeZone
  } catch {
    return
  }
}
var ni = function (t) {
  return t[t.REPLAY = 1] = "REPLAY", t[t.RUM = 2] = "RUM", t[t.TELEMETRY = 4] = "TELEMETRY", t[t
    .PROFILING = 6] = "PROFILING", t
}({});
var ri = {
    ACTION: "action",
    ERROR: "error",
    LONG_TASK: "long_task",
    VIEW: "view",
    VIEW_UPDATE: "view_update",
    RESOURCE: "resource",
    VITAL: "vital"
  },
  oi = {
    LONG_TASK: "long-task",
    LONG_ANIMATION_FRAME: "long-animation-frame"
  },
  ii = "initial_load",
  si = "route_change",
  ai = "session_renewal",
  ci = "bf_cache",
  ui = "click",
  di = "custom",
  li = "rage_click",
  fi = "error_click",
  pi = "dead_click",
  mi = {
    DURATION: "duration",
    OPERATION_STEP: "operation_step"
  };

function gi(t, e) {
  e.lastIndex = 0;
  const n = e.exec(t);
  if (!n) return;
  const [r, o] = n;
  return o || r
}
var yi = /[a-zA-Z_$]/,
  vi = /[a-zA-Z0-9_$]/,
  hi = /[0-9]/,
  bi = /[a-fA-F0-9]/,
  Si = {
    0: () => !1,
    1: () => !1,
    2: t => yi.test(t),
    3: t => vi.test(t),
    4: t => "." === t,
    5: t => "[" === t,
    6: t => "]" === t,
    7: t => hi.test(t),
    8: t => "'\"".includes(t),
    9: (t, e) => t === e.quote,
    10: () => !0,
    11: t => "\\" === t,
    12: (t, e) => void 0 === e.escapeSequence ? `${e.quote}/\\bfnrtu`.includes(t) : !!(e
      .escapeSequence.startsWith("u") && e.escapeSequence.length < 5) && bi.test(t)
  },
  Ei = {
    0: [2, 5],
    1: [],
    2: [3, 4, 5, 1],
    3: [3, 4, 5, 1],
    4: [2],
    5: [8, 7],
    6: [4, 5, 1],
    7: [7, 6],
    8: [11, 9, 10],
    9: [6],
    10: [11, 9, 10],
    11: [12],
    12: [12, 11, 9, 10]
  },
  _i = [2, 3, 7, 10],
  wi = [4, 5, 6];

function Ti(t) {
  return "\"'/\\bfnrt".includes(t) || t.startsWith("u") && 5 === t.length
}
var Ci = {
  '"': '"',
  "'": "'",
  "/": "/",
  "\\": "\\",
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t"
};

function Ai(t) {
  return t.startsWith("u") ? String.fromCharCode(parseInt(t.slice(1), 16)) : Ci[t]
}
var ki = {
  hit: "success",
  miss: "missing",
  error: "failure"
};
var Ri = ["applicationId", "service", "env", "version", "sessionSampleRate",
  "sessionReplaySampleRate", "telemetrySampleRate", "trackAnonymousUser", "trackUserInteractions",
  "trackResources", "trackLongTasks", "traceContextInjection", "actionNameAttribute",
  "defaultPrivacyLevel", "enablePrivacyForActionName", "traceSampleRate",
  "trackSessionAcrossSubdomains", "allowedTracingUrls", "allowedTrackingOrigins"
];

function Ii(t, n, r, o) {
  const i = {
    ...t
  };
  if (n.rum) {
    const t = n.rum;
    Ri.forEach(e => {
      e in t && (i[e] = s(t[e]))
    }), Object.keys(r).forEach(e => {
      var n;
      void 0 !== t[e] && (n = r[e], t[e].forEach(({
        key: t,
        value: e
      }) => {
        n.setContextProperty(t, s(e))
      }))
    })
  }
  return void 0 !== n.profiling?.sampleRate && (i.profilingSampleRate = n.profiling.sampleRate), i;

  function s(t) {
    if (Array.isArray(t)) return t.map(s);
    if (e(t)) {
      if ("rcSerializedType" in t) {
        const e = t.rcSerializedType;
        switch (e) {
          case "string":
            return t.value;
          case "regex":
            return xi(t.value);
          case "dynamic":
            return function (t) {
              const e = t.strategy;
              let n;
              switch (e) {
                case "cookie":
                  n = function ({
                    name: t
                  }) {
                    const e = ot(t);
                    return o.increment("cookie", void 0 !== e ? "success" : "missing"), e
                  }(t);
                  break;
                case "dom":
                  n = function ({
                    selector: t,
                    attribute: e
                  }) {
                    let n;
                    try {
                      n = document.querySelector(t)
                    } catch {
                      return h.error(`Invalid selector in the remote configuration: '${t}'`), void o.increment("dom",
                        "failure")
                    }
                    if (!n) return void o.increment("dom", "missing");
                    if (function (t, e) {
                        return "password" === t.getAttribute("type") && "value" === e
                      }(n, e)) return h.error(`Forbidden element selected by the remote configuration: '${t}'`), void o
                      .increment("dom", "failure");
                    const r = void 0 !== e ? n.getAttribute(e) : n.textContent;
                    if (null === r) return void o.increment("dom", "missing");
                    return o.increment("dom", "success"), r
                  }(t);
                  break;
                case "js":
                  n = function ({
                    path: t
                  }) {
                    let e = window;
                    const n = function (t) {
                      const e = [];
                      let n, r = 0;
                      const o = {
                        quote: void 0,
                        escapeSequence: void 0
                      };
                      let i = "";
                      for (const s of t) {
                        if (n = Ei[r].find(t => Si[t](s, o)), !n) return [];
                        if (void 0 !== o.escapeSequence && 12 !== n) {
                          if (!Ti(o.escapeSequence)) return [];
                          i += Ai(o.escapeSequence), o.escapeSequence = void 0
                        }
                        _i.includes(n) ? i += s : wi.includes(n) && "" !== i ? (e.push(i), i =
                            "") : 12 === n ? o.escapeSequence = o.escapeSequence ?
                          `${o.escapeSequence}${s}` : s : 8 === n ? o.quote = s : 9 ===
                          n && (o.quote = void 0), r = n
                      }
                      return Ei[r].includes(1) ? ("" !== i && e.push(i), e) : []
                    }(t);
                    if (0 === n.length) return h.error(`Invalid JSON path in the remote configuration: '${t}'`), void o
                      .increment("js", "failure");
                    for (const i of n) {
                      if (!(i in e)) return void o.increment("js", "missing");
                      try {
                        e = e[i]
                      } catch (r) {
                        return h.error(`Error accessing: '${t}'`, r), void o.increment(
                          "js", "failure")
                      }
                    }
                    return o.increment("js", "success"), e
                  }(t);
                  break;
                case "localStorage":
                  n = function ({
                    key: t
                  }) {
                    let e;
                    try {
                      e = localStorage.getItem(t)
                    } catch {
                      return void o.increment("localStorage", "failure")
                    }
                    return o.increment("localStorage", null !== e ? "success" : "missing"), e ??
                      void 0
                  }(t);
                  break;
                default:
                  return void h.error(`Unsupported remote configuration: "strategy": "${e}"`)
              }
              const r = t.extractor;
              return void 0 !== r && "string" == typeof n ? function (t, e) {
                const n = xi(t.value);
                if (void 0 === n) return;
                return gi(e, n)
              }(r, n) : n
            }(t);
          default:
            return void h.error(`Unsupported remote configuration: "rcSerializedType": "${e}"`)
        }
      }
      return x(t, s)
    }
    return t
  }
}

function Oi() {
  const t = {
    fetch: {}
  };
  return {
    get: () => t,
    increment: (e, n) => {
      t[e] || (t[e] = {}), t[e][n] || (t[e][n] = 0), t[e][n] = t[e][n] + 1
    }
  }
}

function xi(t) {
  try {
    return new RegExp(t)
  } catch {
    h.error(`Invalid regex in the remote configuration: '${t}'`)
  }
}
async function Ni(t) {
  let e;
  try {
    e = await He(function (t) {
      if (t.remoteConfigurationProxy) return t.remoteConfigurationProxy;
      const e = Mi(t);
      return It({
        site: t.site,
        path: `/v1/${encodeURIComponent(e)}.json`,
        subdomain: "sdk-configuration"
      })
    }(t))
  } catch {
    e = void 0
  }
  if (!e?.ok) return {
    ok: !1,
    error: new Error("Error fetching the remote configuration.")
  };
  const n = await e.json();
  return n.rum || n.profiling ? {
    ok: !0,
    value: n
  } : {
    ok: !1,
    error: new Error("No remote configuration for RUM.")
  }
}

function Mi(t) {
  return t.remoteConfiguration?.id ?? t.remoteConfigurationId
}

function Di(t, e) {
  const n = function ({
      remoteConfigurationId: t
    }) {
      const e = function (t) {
        return `dd_rc_${t}`
      }(t);
      return {
        read() {
          let t;
          try {
            t = localStorage.getItem(e)
          } catch {
            return {
              status: "error"
            }
          }
          if (null === t) return {
            status: "miss"
          };
          const n = k(t);
          return void 0 === n ? (this.remove(), {
            status: "error"
          }) : function (t) {
            if ("object" != typeof t || null === t) return !1;
            const e = "version" in t && 2 === t.version,
              n = "config" in t && "object" == typeof t.config && null !== t.config;
            return e && n
          }(n) ? {
            status: "hit",
            config: n.config
          } : (this.remove(), {
            status: "error"
          })
        },
        remove() {
          try {
            localStorage.removeItem(e)
          } catch {}
        },
        write(t) {
          const n = {
            version: 2,
            config: t,
            fetchedAt: j()
          };
          try {
            localStorage.setItem(e, JSON.stringify(n))
          } catch {}
        }
      }
    }({
      remoteConfigurationId: Mi(t)
    }),
    r = Oi(),
    o = n.read();
  return r.increment("cache", ki[o.status]),
    function (t, e, n) {
      Ni(t).then(t => {
        t.ok ? (n.increment("fetch", "success"), e.write(t.value)) : (n.increment("fetch",
          "failure"), h.error(t.error))
      }).catch(lt).finally(() => {
        Dn(Rn.REMOTE_CONFIGURATION_METRIC_NAME, {
          metrics: n.get()
        })
      })
    }(t, n, r), "hit" === o.status ? Ii(t, o.config, e, r) : t.remoteConfiguration?.required ?
    void 0 : t
}
var Pi = ["tracecontext", "datadog"],
  Li = ["cache-control", "etag", "age", "expires", "content-type", "content-encoding", "vary",
    "content-length", "server-timing", "x-cache", "cf-cache-status", "x-vercel-cache"
  ];

function Ui(t, n) {
  if (void 0 === t.trackFeatureFlagsForEvents || Array.isArray(t.trackFeatureFlagsForEvents) || h
    .warn("trackFeatureFlagsForEvents should be an array"), !t.applicationId) return void h.error(
    "Application ID is not configured, no RUM data will be collected.");
  if (!Pt(t.sessionReplaySampleRate, "Session Replay") || !Pt(t.traceSampleRate, "Trace")) return;
  if (void 0 !== t.excludedActivityUrls && !Array.isArray(t.excludedActivityUrls)) return void h
    .error("Excluded Activity Urls should be an array");
  const r = function (t) {
    if (void 0 === t.allowedTracingUrls) return [];
    if (!Array.isArray(t.allowedTracingUrls)) return void h.error(
      "Allowed Tracing URLs should be an array");
    if (0 !== t.allowedTracingUrls.length && void 0 === t.service) return void h.error(
      "Service needs to be configured when tracing is enabled");
    const e = [];
    return t.allowedTracingUrls.forEach(t => {
      const n = $i(t);
      n ? e.push(n) : h.warn(
        "Allowed Tracing Urls parameters should be a string, RegExp, function, or an object. Ignoring parameter",
        t)
    }), e
  }(t);
  if (!r) return;
  const o = Lt(t, n),
    i = function (t) {
      if (!t.allowedGraphQlUrls) return [];
      if (!Array.isArray(t.allowedGraphQlUrls)) return h.warn(
        "allowedGraphQlUrls should be an array"), [];
      const n = [];
      return t.allowedGraphQlUrls.forEach(t => {
        vt(t) ? n.push({
          match: t,
          trackPayload: !1,
          trackResponseErrors: !1
        }) : e(t) && vt(t.match) && n.push({
          match: t.match,
          trackPayload: !!t.trackPayload,
          trackResponseErrors: !!t.trackResponseErrors
        })
      }), n
    }(t);
  if (!o) return;
  const s = t.sessionReplaySampleRate ?? 0;
  return {
    applicationId: t.applicationId,
    actionNameAttribute: t.actionNameAttribute,
    sessionReplaySampleRate: s,
    startSessionReplayRecordingManually: void 0 !== t.startSessionReplayRecordingManually ? !!t
      .startSessionReplayRecordingManually : 0 === s,
    traceSampleRate: t.traceSampleRate ?? 100,
    rulePsr: C(t.traceSampleRate) ? t.traceSampleRate / 100 : void 0,
    allowedTracingUrls: r,
    excludedActivityUrls: t.excludedActivityUrls ?? [],
    workerUrl: t.workerUrl,
    compressIntakeRequests: !!t.compressIntakeRequests,
    trackUserInteractions: !!(t.trackUserInteractions ?? 1),
    betaEnableViewUpdates: !!t.betaEnableViewUpdates,
    trackViewsManually: !!t.trackViewsManually,
    trackResources: !!(t.trackResources ?? 1),
    trackResourceHeaders: qi(t),
    trackLongTasks: !!(t.trackLongTasks ?? 1),
    subdomain: t.subdomain,
    defaultPrivacyLevel: I(Nt, t.defaultPrivacyLevel) ? t.defaultPrivacyLevel : Nt.MASK_USER_INPUT,
    enablePrivacyForActionName: !1 !== t.enablePrivacyForActionName,
    traceContextInjection: I(Mt, t.traceContextInjection) ? t.traceContextInjection : Mt.SAMPLED,
    plugins: t.plugins || [],
    trackFeatureFlagsForEvents: t.trackFeatureFlagsForEvents || [],
    profilingSampleRate: t.profilingSampleRate ?? 0,
    propagateTraceBaggage: !1 !== t.propagateTraceBaggage,
    allowedGraphQlUrls: i,
    remoteConfigurationId: Mi(t),
    ...o
  }
}

function Vi(t) {
  const e = new Set;
  return or(t.allowedTracingUrls) && t.allowedTracingUrls.forEach(t => {
    $i(t)?.propagatorTypes.forEach(t => e.add(t))
  }), Array.from(e)
}

function $i(t) {
  return vt(t) ? {
    match: t,
    propagatorTypes: Pi
  } : e(t) && vt(t.match) && (null === t.propagatorTypes || void 0 === t.propagatorTypes || Array
    .isArray(t.propagatorTypes)) ? {
    match: t.match,
    propagatorTypes: t.propagatorTypes || Pi
  } : void 0
}
var Fi = ["request", "response", "any"];

function qi(t) {
  const n = t.trackResourceHeaders;
  if (void 0 === n || !1 === n) return [];
  if (!0 === n) return Li.map(t => ({
    name: t
  }));
  if (!Array.isArray(n)) return h.warn(
    "trackResourceHeaders should be true or an array of MatchHeader"), [];
  if (0 === n.length) return h.warn(
    "trackResourceHeaders is an empty array, no headers will be captured"), [];
  const r = [];
  return n.forEach((t, n) => {
    e(t) && vt(t.name) ? void 0 === t.url || vt(t.url) ? void 0 === t.extractor || t
      .extractor instanceof RegExp ? void 0 === t.location || Fi.includes(t.location) ? r.push({
        ...t,
        name: "string" == typeof t.name ? t.name.toLowerCase() : t.name
      }) : h.warn(`trackResourceHeaders[${n}].location should be 'request', 'response', or 'any'`) : h.warn(`trackResourceHeaders[${n}].extractor should be a RegExp`) :
      h.warn(`trackResourceHeaders[${n}].url should be a MatchOption`) : h.warn(`trackResourceHeaders[${n}] should be a MatchHeader object with a 'name' property`)
  }), r
}

function Bi(t) {
  return or(t) && t.some(t => e(t) && t.trackResponseErrors)
}

function Hi(t) {
  const n = {
    session_sample_rate: (r = t).sessionSampleRate,
    telemetry_sample_rate: r.telemetrySampleRate,
    telemetry_configuration_sample_rate: r.telemetryConfigurationSampleRate,
    telemetry_usage_sample_rate: r.telemetryUsageSampleRate,
    use_before_send: !!r.beforeSend,
    use_partitioned_cross_site_session_cookie: r.usePartitionedCrossSiteSessionCookie,
    use_secure_session_cookie: r.useSecureSessionCookie,
    use_proxy: !!r.proxy,
    silent_multiple_init: r.silentMultipleInit,
    track_session_across_subdomains: r.trackSessionAcrossSubdomains,
    track_anonymous_user: r.trackAnonymousUser,
    session_persistence: Array.isArray(r.sessionPersistence) ? r.sessionPersistence[0] : r
      .sessionPersistence,
    store_contexts_across_pages: !!r.storeContextsAcrossPages,
    allow_untrusted_events: !!r.allowUntrustedEvents,
    tracking_consent: r.trackingConsent,
    use_allowed_tracking_origins: Array.isArray(r.allowedTrackingOrigins),
    source: r.source,
    sdk_version: r.sdkVersion,
    variant: r.variant
  };
  var r, o, i;
  return {
    session_replay_sample_rate: t.sessionReplaySampleRate,
    start_session_replay_recording_manually: t.startSessionReplayRecordingManually,
    trace_sample_rate: t.traceSampleRate,
    trace_context_injection: t.traceContextInjection,
    propagate_trace_baggage: t.propagateTraceBaggage,
    action_name_attribute: t.actionNameAttribute,
    use_allowed_tracing_urls: or(t.allowedTracingUrls),
    use_allowed_graph_ql_urls: or(t.allowedGraphQlUrls),
    use_track_graph_ql_payload: (i = t.allowedGraphQlUrls, or(i) && i.some(t => e(t) && t
      .trackPayload)),
    use_track_graph_ql_response_errors: Bi(t.allowedGraphQlUrls),
    selected_tracing_propagators: Vi(t),
    default_privacy_level: t.defaultPrivacyLevel,
    enable_privacy_for_action_name: t.enablePrivacyForActionName,
    use_excluded_activity_urls: or(t.excludedActivityUrls),
    use_worker_url: !!t.workerUrl,
    compress_intake_requests: t.compressIntakeRequests,
    track_views_manually: t.trackViewsManually,
    track_user_interactions: t.trackUserInteractions,
    track_resources: t.trackResources,
    track_long_task: t.trackLongTasks,
    plugins: t.plugins?.map(t => ({
      name: t.name,
      ...t.getConfigurationTelemetry?.()
    })),
    track_feature_flags_for_events: t.trackFeatureFlagsForEvents,
    remote_configuration_id: Mi(t),
    profiling_sample_rate: t.profilingSampleRate,
    use_remote_configuration_proxy: !!t.remoteConfigurationProxy,
    track_resource_headers: (o = t.trackResourceHeaders, !0 === o ? "default_headers" : Array
      .isArray(o) ? "custom" : void 0),
    beta_enable_view_updates: t.betaEnableViewUpdates,
    ...n
  }
}

function ji() {
  let t;
  const e = window;
  return e.Zone && (t = jt(e, "MutationObserver"), e.MutationObserver && t === e.MutationObserver &&
    (t = jt(new e.MutationObserver(Yt), "originalInstance")?.constructor)), t || (t = e
    .MutationObserver), t
}
var Gi = function (t) {
    return t[t.AUTO_ACTION_COMPLETED = 0] = "AUTO_ACTION_COMPLETED", t[t.BEFORE_VIEW_CREATED = 1] =
      "BEFORE_VIEW_CREATED", t[t.VIEW_CREATED = 2] = "VIEW_CREATED", t[t.BEFORE_VIEW_UPDATED = 3] =
      "BEFORE_VIEW_UPDATED", t[t.VIEW_UPDATED = 4] = "VIEW_UPDATED", t[t.VIEW_ENDED = 5] =
      "VIEW_ENDED", t[t.AFTER_VIEW_ENDED = 6] = "AFTER_VIEW_ENDED", t[t.REQUEST_STARTED = 7] =
      "REQUEST_STARTED", t[t.REQUEST_COMPLETED = 8] = "REQUEST_COMPLETED", t[t.WEBSOCKET_COMPLETED =
        9] = "WEBSOCKET_COMPLETED", t[t.SESSION_EXPIRED = 10] = "SESSION_EXPIRED", t[t
        .SESSION_RENEWED = 11] = "SESSION_RENEWED", t[t.PREPARE_URGENT_FLUSH = 12] =
      "PREPARE_URGENT_FLUSH", t[t.RAW_RUM_EVENT_COLLECTED = 13] = "RAW_RUM_EVENT_COLLECTED", t[t
        .RUM_EVENT_COLLECTED = 14] = "RUM_EVENT_COLLECTED", t[t.RAW_ERROR_COLLECTED = 15] =
      "RAW_ERROR_COLLECTED", t[t.ACTION_STARTED = 16] = "ACTION_STARTED", t[t
        .DURATION_VITAL_STARTED = 17] = "DURATION_VITAL_STARTED", t
  }({}),
  Wi = class {
    constructor() {
      this.callbacks = {}
    }
    notify(t, e) {
      const n = this.callbacks[t];
      n && n.forEach(t => t(e))
    }
    subscribe(t, e) {
      return this.callbacks[t] || (this.callbacks[t] = []), this.callbacks[t].push(e), {
        unsubscribe: () => {
          this.callbacks[t] = this.callbacks[t].filter(t => e !== t)
        }
      }
    }
  },
  Ki = fr;
var zi = [
  [Bo, t => "navigation" === t],
  [Ho, t => "xmlhttprequest" === t],
  [Go, t => "fetch" === t],
  [jo, t => "beacon" === t],
  [Wo, (t, e) => /\.css$/i.test(e)],
  [Ko, (t, e) => /\.js$/i.test(e)],
  [zo, (t, e) => ["image", "img", "icon"].includes(t) || null !==
    /\.(gif|jpg|jpeg|tiff|png|svg|ico)$/i.exec(e)
  ],
  [Xo, (t, e) => null !== /\.(woff|eot|woff2|ttf)$/i.exec(e)],
  [Yo, (t, e) => ["audio", "video"].includes(t) || null !== /\.(mp3|mp4)$/i.exec(e)]
];

function Xi(t) {
  const e = t.name;
  if (! function (t) {
      try {
        return !!y(t)
      } catch {
        return !1
      }
    }(e)) return Qo;
  const n = function (t) {
    const e = y(t).pathname;
    return "/" === e[0] ? e : `/${e}`
  }(e);
  for (const [r, o] of zi)
    if (o(t.initiatorType, n)) return r;
  return Qo
}

function Yi(...t) {
  for (let e = 1; e < t.length; e += 1)
    if (t[e - 1] > t[e]) return !1;
  return !0
}

function Ji(t) {
  return "xmlhttprequest" === t.initiatorType || "fetch" === t.initiatorType
}

function Qi(t) {
  if (! function (t) {
      const e = Yi(t.startTime, t.fetchStart, t.domainLookupStart, t.domainLookupEnd, t
          .connectStart, t.connectEnd, t.requestStart, t.responseStart, t.responseEnd),
        n = ! function (t) {
          return t.redirectEnd > t.startTime
        }(t) || Yi(t.startTime, t.redirectStart, t.redirectEnd, t.fetchStart);
      return e && n
    }(t)) return;
  const {
    startTime: e,
    fetchStart: n,
    workerStart: r,
    redirectStart: o,
    redirectEnd: i,
    domainLookupStart: s,
    domainLookupEnd: a,
    connectStart: c,
    secureConnectionStart: u,
    connectEnd: d,
    requestStart: l,
    responseStart: f,
    responseEnd: p
  } = t, m = {
    download: Zi(e, f, p),
    first_byte: Zi(e, l, f)
  };
  return 0 < r && r < n && (m.worker = Zi(e, r, n)), n < d && (m.connect = Zi(e, c, d), c <= u &&
    u <= d && (m.ssl = Zi(e, u, d))), n < a && (m.dns = Zi(e, s, a)), e < i && (m.redirect = Zi(e,
    o, i)), m
}

function Zi(t, e, n) {
  if (t <= e && e <= n) return {
    duration: W(G(e, n)),
    start: W(G(t, e))
  }
}

function ts(t) {
  return "" === t.nextHopProtocol ? void 0 : t.nextHopProtocol
}

function es(t) {
  return "" === t.deliveryType ? "other" : t.deliveryType
}

function ns(t) {
  if (t.startTime < t.responseStart) {
    const {
      encodedBodySize: e,
      decodedBodySize: n,
      transferSize: r
    } = t;
    return {
      size: n,
      encoded_body_size: e,
      decoded_body_size: n,
      transfer_size: r
    }
  }
  return {
    size: void 0,
    encoded_body_size: void 0,
    decoded_body_size: void 0,
    transfer_size: void 0
  }
}

function rs(t) {
  return t && (! function (t) {
    return At.every(e => t.includes(e))
  }(t) || Bt($t.TRACK_INTAKE_REQUESTS))
}
var os = /data:(.+)?(;base64)?,/g;

function is(t, e = 24e3) {
  if (t.length <= e || !t.startsWith("data:")) return t;
  const n = t.substring(0, 100).match(os);
  return n ? `${n[0]}[...]` : t
}

function ss(t) {
  return t.nodeType === Node.TEXT_NODE
}

function as(t) {
  return t.nodeType === Node.ELEMENT_NODE
}

function cs(t) {
  return as(t) && Boolean(t.shadowRoot)
}

function us(t) {
  const e = t;
  return !!e.host && e.nodeType === Node.DOCUMENT_FRAGMENT_NODE && as(e.host)
}

function ds(t, e) {
  let n = t.firstChild;
  for (; n;) e(n), n = n.nextSibling;
  cs(t) && e(t.shadowRoot)
}

function ls(t) {
  return us(t) ? t.host : t.parentNode
}

function fs(t) {
  if (t.parentElement) return t.parentElement;
  const e = t.parentNode;
  return e && us(e) ? e.host : null
}
var ps, ms = function (t) {
  return t.EVENT = "event", t.FIRST_INPUT = "first-input", t.LARGEST_CONTENTFUL_PAINT =
    "largest-contentful-paint", t.LAYOUT_SHIFT = "layout-shift", t.LONG_TASK = "longtask", t
    .LONG_ANIMATION_FRAME = "long-animation-frame", t.NAVIGATION = "navigation", t.PAINT =
    "paint", t.RESOURCE = "resource", t.VISIBILITY_STATE = "visibility-state", t
}({});

function gs(t) {
  return new pt(e => {
    const n = t => {
      const n = function (t) {
        return t.filter(t => ! function (t) {
          return !("resource" !== t.entryType || rs(t.name) && function (t) {
            return t.duration >= 0
          }(t))
        }(t))
      }(t);
      n.length > 0 && e.notify(n)
    };
    let r, o = !0;
    const i = new PerformanceObserver(ut(t => {
      o ? r = Gt(() => n(t.getEntries())) : n(t.getEntries())
    }));
    return i.observe(t), o = !1, !ps && void 0 !== window.performance && "getEntries" in
      performance && "addEventListener" in performance && (ps = _e(performance,
        "resourcetimingbufferfull", () => {
          performance.clearResourceTimings()
        })), () => {
        i.disconnect(), Wt(r)
      }
  })
}

function ys(t) {
  return PerformanceObserver.supportedEntryTypes.includes(t)
}
var vs = "Masked Element",
  hs = ["data-dd-action-name", "data-testid", "data-test", "data-qa", "data-cy", "data-test-id",
    "data-qa-id", "data-testing", "data-component", "data-element", "data-source-file"
  ],
  bs = [As, Ts],
  Ss = [As, function (t) {
    if ("BODY" === t.tagName) return;
    const e = t.classList;
    for (let n = 0; n < e.length; n += 1) {
      const r = e[n];
      if (!ws(r)) return `${CSS.escape(t.tagName)}.${CSS.escape(r)}`
    }
  }, Cs];

function Es(t, e) {
  if (!t.isConnected) return;
  const n = function (t) {
      const e = [];
      let n = t;
      for (; n;) {
        const t = n.getRootNode();
        if (e.push({
            rootNode: t,
            target: n
          }), !us(t)) break;
        n = t.host
      }
      return e.reverse()
    }(t),
    r = [];
  for (const {
      rootNode: o,
      target: i
    }
    of n) {
    const t = _s(i, o, e);
    if (!t) return;
    r.push(t)
  }
  return r.join("::shadow ")
}

function _s(t, e, n) {
  let r, o = t;
  for (; o && "HTML" !== o.nodeName;) {
    const t = Os(o, e, bs, xs, n, r);
    if (t) return Ms(t, r);
    r = Ms(Os(o, e, Ss, Ns, n, r) || Rs(o), r), o = o.parentElement
  }
  return r
}

function ws(t) {
  return /[0-9]/.test(t)
}

function Ts(t) {
  if (t.id && !ws(t.id)) return `#${CSS.escape(t.id)}`
}

function Cs(t) {
  return CSS.escape(t.tagName)
}

function As(t, e) {
  if (e) {
    const t = n(e);
    if (t) return t
  }
  for (const r of hs) {
    const t = n(r);
    if (t) return t
  }

  function n(e) {
    if (t.hasAttribute(e)) return `${CSS.escape(t.tagName)}${ks(e,t.getAttribute(e))}`
  }
}

function ks(t, e) {
  return `[${t}="${CSS.escape(e)}"]`
}

function Rs(t) {
  const e = Is(t);
  return `${CSS.escape(t.tagName)}:nth-of-type(${e})`
}

function Is(t) {
  let e = t.parentNode.firstElementChild,
    n = 1;
  for (; e && e !== t;) e.tagName === t.tagName && (n += 1), e = e.nextElementSibling;
  return n
}

function Os(t, e, n, r, o, i) {
  for (const s of n) {
    const n = s(t, o);
    if (n && r(t, e, n, i)) return n
  }
}

function xs(t, e, n, r) {
  return 1 === e.querySelectorAll(Ms(n, r)).length
}

function Ns(t, e, n, r) {
  let o;
  if (void 0 === r) o = t => t.matches(n);
  else {
    const t = Ms(`${n}:scope`, r);
    o = e => null !== e.querySelector(t)
  }
  let i = t.previousElementSibling;
  for (; i;) {
    if (o(i)) return !1;
    i = i.previousElementSibling
  }
  for (i = t.nextElementSibling; i;) {
    if (o(i)) return !1;
    i = i.nextElementSibling
  }
  return !0
}

function Ms(t, e) {
  return e ? `${t}>${e}` : t
}
var Ds, Ps = {
    IGNORE: "ignore",
    HIDDEN: "hidden",
    ALLOW: Nt.ALLOW,
    MASK: Nt.MASK,
    MASK_USER_INPUT: Nt.MASK_USER_INPUT,
    MASK_UNLESS_ALLOWLISTED: Nt.MASK_UNLESS_ALLOWLISTED
  },
  Ls = "data-dd-privacy",
  Us = "hidden",
  Vs = "data:image/gif;base64,R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==",
  $s = {
    INPUT: !0,
    OUTPUT: !0,
    TEXTAREA: !0,
    SELECT: !0,
    OPTION: !0,
    DATALIST: !0,
    OPTGROUP: !0
  };

function Fs(t) {
  return `[${Ls}="${t}"], .dd-privacy-${t}`
}

function qs(t, e, n) {
  if (n?.has(t)) return n.get(t);
  const r = ls(t),
    o = r ? qs(r, e, n) : e,
    i = Bs(Hs(t), o);
  return n && n.set(t, i), i
}

function Bs(t, e) {
  switch (e) {
    case Ps.HIDDEN:
    case Ps.IGNORE:
      return e
  }
  switch (t) {
    case Ps.ALLOW:
    case Ps.MASK:
    case Ps.MASK_USER_INPUT:
    case Ps.MASK_UNLESS_ALLOWLISTED:
    case Ps.HIDDEN:
    case Ps.IGNORE:
      return t;
    default:
      return e
  }
}

function Hs(t) {
  if (as(t)) {
    if ("BASE" === t.tagName) return Ps.ALLOW;
    if ("INPUT" === t.tagName) {
      const e = t;
      if ("password" === e.type || "email" === e.type || "tel" === e.type) return Ps.MASK;
      if ("hidden" === e.type) return Ps.MASK;
      const n = e.getAttribute("autocomplete");
      if (n && (n.startsWith("cc-") || n.endsWith("-password"))) return Ps.MASK
    }
    return t.matches(Fs(Ps.HIDDEN)) ? Ps.HIDDEN : t.matches(Fs(Ps.MASK)) ? Ps.MASK : t.matches(Fs(Ps
        .MASK_UNLESS_ALLOWLISTED)) ? Ps.MASK_UNLESS_ALLOWLISTED : t.matches(Fs(Ps
      .MASK_USER_INPUT)) ? Ps.MASK_USER_INPUT : t.matches(Fs(Ps.ALLOW)) ? Ps.ALLOW : function (t) {
        if ("SCRIPT" === t.nodeName) return !0;
        if ("LINK" === t.nodeName) {
          const t = e("rel");
          return /preload|prefetch/i.test(t) && "script" === e("as") || "shortcut icon" === t ||
            "icon" === t
        }
        if ("META" === t.nodeName) {
          const n = e("name"),
            r = e("rel"),
            o = e("property");
          return /^msapplication-tile(image|color)$/.test(n) || "application-name" === n ||
            "icon" === r || "apple-touch-icon" === r || "shortcut icon" === r || "keywords" === n ||
            "description" === n || /^(og|twitter|fb):/.test(o) || /^(og|twitter):/.test(n) ||
            "pinterest" === n || "robots" === n || "googlebot" === n || "bingbot" === n || t
            .hasAttribute("http-equiv") || "author" === n || "generator" === n || "framework" ===
            n || "publisher" === n || "progid" === n || /^article:/.test(o) || /^product:/.test(
            o) || "google-site-verification" === n || "yandex-verification" === n ||
            "csrf-token" === n || "p:domain_verify" === n || "verify-v1" === n || "verification" ===
            n || "shopify-checkout-api-token" === n
        }

        function e(e) {
          return (t.getAttribute(e) || "").toLowerCase()
        }
        return !1
      }(t) ? Ps.IGNORE : void 0
  }
}

function js(t, e) {
  switch (e) {
    case Ps.MASK:
    case Ps.HIDDEN:
    case Ps.IGNORE:
      return !0;
    case Ps.MASK_UNLESS_ALLOWLISTED:
      return ss(t) ? !!Ws(t.parentNode) || !Xs(t.textContent || "") : Ws(t);
    case Ps.MASK_USER_INPUT:
      return ss(t) ? Ws(t.parentNode) : Ws(t);
    default:
      return !1
  }
}

function Gs(t, e, n, r, o) {
  if (r !== Ps.MASK && r !== Ps.MASK_UNLESS_ALLOWLISTED) return !1;
  if ("data-dd-privacy" === e || hs.includes(e) || e === o.actionNameAttribute) return !1;
  switch (e) {
    case "title":
    case "alt":
    case "placeholder":
    case "aria-label":
    case "name":
      return !0
  }
  return "A" === t && "href" === e || ("IFRAME" === t && "srcdoc" === e || (!(!n || !e.startsWith(
    "data-")) || !("IMG" !== t && "SOURCE" !== t || "src" !== e && "srcset" !== e)))
}

function Ws(t) {
  if (!t || t.nodeType !== t.ELEMENT_NODE) return !1;
  const e = t;
  if ("INPUT" === e.tagName) switch (e.type) {
    case "button":
    case "color":
    case "reset":
    case "submit":
      return !1
  }
  return !!$s[e.tagName]
}

function Ks(t) {
  return t.replace(/\S/g, "x")
}

function zs(t, e) {
  const n = t.parentElement?.tagName;
  let r = t.textContent || "";
  return "SCRIPT" === n || e === Ps.HIDDEN ? r = "***" : js(t, e) && ("DATALIST" === n ||
      "SELECT" === n || "OPTGROUP" === n || (r = "OPTION" === n ? "***" : Ks(r))), "HEAD" !== n || r
    .trim() ? r : ""
}

function Xs(t) {
  return !t?.trim() || (window.$DD_ALLOW?.has(t.toLocaleLowerCase()) || !1)
}

function Ys() {
  let t;
  const e = window.visualViewport;
  return t = e ? e.pageLeft - e.offsetLeft : void 0 !== window.scrollX ? window.scrollX : window
    .pageXOffset || 0, Math.round(t)
}

function Js() {
  let t;
  const e = window.visualViewport;
  return t = e ? e.pageTop - e.offsetTop : void 0 !== window.scrollY ? window.scrollY : window
    .pageYOffset || 0, Math.round(t)
}

function Qs() {
  return Ds || (Ds = new pt(t => {
    const {
      throttled: e
    } = Xt(() => {
      t.notify(Zs())
    }, 200);
    return _e(window, Ee.RESIZE, e, {
      capture: !0,
      passive: !0
    }).stop
  })), Ds
}

function Zs() {
  const t = window.visualViewport;
  return t ? {
    width: Number(t.width * t.scale),
    height: Number(t.height * t.scale)
  } : {
    width: Number(window.innerWidth || 0),
    height: Number(window.innerHeight || 0)
  }
}
var ta = function (t) {
  return t[t.OFF = 0] = "OFF", t[t.SAMPLED = 1] = "SAMPLED", t[t.FORCED = 2] = "FORCED", t
}({});

function ea(t, e) {
  return sn() ? on(nn.RECORDS) ? 1 : 0 : lr(t.id, ur(e.sessionSampleRate, e
    .sessionReplaySampleRate)) ? 1 : t.isReplayForced ? 2 : 0
}

function na() {
  return ra(63)
}

function ra(t) {
  const e = crypto.getRandomValues(new Uint32Array(2));
  let n = BigInt(e[0]) + (BigInt(e[1]) << 32n);
  return 63 === t && (n &= 9223372036854775807n), n
}

function oa(t) {
  return t.toString(16).padStart(16, "0")
}

function ia(t) {
  0 !== t.status || t.isAborted || (t.traceId = void 0, t.spanId = void 0, t.traceSampled = void 0)
}

function sa(t, e, n, r, o, i) {
  const s = n.findTrackedSession();
  if (!s) return;
  const a = t.allowedTracingUrls.find(t => ht([t.match], e.url, !0));
  if (!a) return;
  const c = lr(s.id, ur(t.sessionSampleRate, t.traceSampleRate)),
    u = sn() ? rn()?.getIsTraceSampled() ?? c : c;
  (u || t.traceContextInjection === Mt.ALL) && (e.traceSampled = u, e.traceId = ra(64), e.spanId =
    na(), i(function (t, e, n, r, o, i, s, a) {
      const c = {};
      if (o.forEach(r => {
          switch (r) {
            case "datadog":
              Object.assign(c, {
                "x-datadog-origin": "rum",
                "x-datadog-parent-id": e.toString(),
                "x-datadog-sampling-priority": n ? "1" : "0",
                "x-datadog-trace-id": t.toString()
              });
              break;
            case "tracecontext":
              Object.assign(c, {
                traceparent: `00-0000000000000000${oa(t)}-${oa(e)}-0${n?"1":"0"}`,
                tracestate: `dd=s:${n?"1":"0"};o:rum`
              });
              break;
            case "b3":
              Object.assign(c, {
                b3: `${oa(t)}-${oa(e)}-${n?"1":"0"}`
              });
              break;
            case "b3multi":
              Object.assign(c, {
                "X-B3-TraceId": oa(t),
                "X-B3-SpanId": oa(e),
                "X-B3-Sampled": n ? "1" : "0"
              })
          }
        }), a.propagateTraceBaggage) {
        const t = {
            "session.id": r
          },
          e = i.getContext().id;
        "string" == typeof e && (t["user.id"] = e);
        const n = s.getContext().id;
        "string" == typeof n && (t["account.id"] = n);
        const o = Object.entries(t).map(([t, e]) => `${t}=${encodeURIComponent(e)}`).join(",");
        o && (c.baggage = o)
      }
      return c
    }(e.traceId, e.spanId, e.traceSampled, s.id, a.propagatorTypes, r, o, t)))
}

function aa(t, e) {
  const n = function (t, e = !1) {
    let n;
    "POST" === t.method ? n = function (t) {
      if (!t || "string" != typeof t) return;
      const e = k(t);
      if (!e) return;
      return {
        query: e.query,
        operationName: e.operationName,
        variables: e.variables ? JSON.stringify(e.variables) : void 0,
        operationType: e.operationType
      }
    }(t.requestBody) : "GET" === t.method && (n = function (t) {
      const e = y(t).searchParams,
        n = e.get("variables"),
        r = n && void 0 !== k(n) ? n : void 0;
      return {
        query: e.get("query") || void 0,
        operationName: e.get("operationName") || void 0,
        variables: r,
        operationType: e.get("operationType") || void 0
      }
    }(t.url));
    if (!n) return;
    return function (t, e) {
      let n, r, o;
      if (t.query) {
        const o = t.query.trim();
        i = o, n = i.match(/^\s*(query|mutation|subscription)\b/i)?.[1], e && (r = P(o, 32768,
          "..."))
      }
      var i;
      if (!n) {
        const e = t.operationType;
        "query" !== e && "mutation" !== e && "subscription" !== e || (n = e)
      }
      t.variables && (o = t.variables);
      return {
        operationType: n,
        operationName: t.operationName,
        variables: o,
        payload: r
      }
    }(n, e)
  }(t, e.trackPayload);
  if (n) {
    if (e.trackResponseErrors && t.responseBody) {
      const e = function (t) {
        const e = k(t);
        if (!e || "object" != typeof e) return;
        const n = e;
        if (!or(n.errors)) return;
        return n.errors.map(t => ({
          message: t.message,
          path: t.path,
          locations: t.locations,
          code: t.extensions?.code
        }))
      }(t.responseBody);
      e && (n.error_count = e.length, n.errors = e)
    }
    return n
  }
}

function ca(t, e) {
  return e.allowedGraphQlUrls.find(e => ht([e.match], t))
}
var ua = 1;

function da(t, e, n, r, o, i) {
  const s = function (t, e, n, r) {
    return {
      clearTracingIfNeeded: ia,
      traceFetch: o => sa(t, o, e, n, r, t => {
        if (o.input instanceof Request && !o.init?.headers) o.input = new Request(o.input),
          Object.keys(t).forEach(e => {
            o.input.headers.append(e, t[e])
          });
        else {
          o.init = R(o.init);
          const e = [];
          o.init.headers instanceof Headers ? o.init.headers.forEach((t, n) => {
            e.push([n, t])
          }) : Array.isArray(o.init.headers) ? o.init.headers.forEach(t => {
            e.push(t)
          }) : o.init.headers && Object.keys(o.init.headers).forEach(t => {
            e.push([t, o.init.headers[t]])
          }), o.init.headers = e.concat(un(t))
        }
      }),
      traceXhr: (o, i) => sa(t, o, e, n, r, t => {
        try {
          Object.keys(t).forEach(e => {
            i.setRequestHeader(e, t[e])
          })
        } catch {}
      })
    }
  }(e, n, r, o);
  ! function (t, e, n) {
    const r = [];
    r.push(Qr().subscribe(t => {
      "start" === t.state && rs(t.url) && (e.traceXhr(t, t.xhr), la(t))
    })), r.push(n.subscribe(({
      data: n,
      type: r
    }) => {
      if (r !== ti.XHR) return;
      const o = n;
      if (rs(o.url)) switch (o.state) {
        case "start":
          la(o), t.notify(7, {
            requestIndex: o.requestIndex,
            url: o.url
          });
          break;
        case "complete":
          e.clearTracingIfNeeded(o), t.notify(8, {
            ...o,
            type: Zo.XHR,
            isAbortedOnStart: !1
          })
      }
    }))
  }(t, s, i),
  function (t, e, n, r) {
    const o = [];
    o.push(io({
      responseBodyAction: t => ca(t.url, e)?.trackResponseErrors ? ro.COLLECT : ro.IGNORE
    }).subscribe(t => {
      "start" === t.state && rs(t.url) && (n.traceFetch(t), la(t))
    })), o.push(r.subscribe(({
      data: e,
      type: r
    }) => {
      if (r !== ti.FETCH) return;
      const o = e;
      if (rs(o.url)) switch (o.state) {
        case "start":
          la(o), t.notify(7, {
            requestIndex: o.requestIndex,
            url: o.url
          });
          break;
        case "resolve":
          n.clearTracingIfNeeded(o), t.notify(8, {
            ...o,
            duration: G(o.startClocks.timeStamp, j()),
            type: Zo.FETCH,
            requestBody: o.init?.body
          })
      }
    }))
  }(t, e, s, i)
}

function la(t) {
  t.requestIndex || (t.requestIndex = ua++)
}
var fa = "websocket-connecting";

function pa(t, e, n) {
  const r = function (t, e, n, r) {
      const o = new Map,
        i = e.subscribe(e => {
          switch (e.state) {
            case "connecting": {
              const t = N(),
                i = n.findView(e.startClocks.relative)?.id,
                s = {
                  webSocket: e.instance,
                  connectionId: t,
                  url: e.url,
                  startClocks: e.startClocks,
                  startViewId: i,
                  messagesIn: {
                    count: 0,
                    size: 0
                  },
                  messagesOut: {
                    count: 0,
                    size: 0
                  },
                  longestInboundSilence: 0,
                  bufferedAmountMax: 0
                };
              return o.set(e.instance, s), void r({
                id: t,
                name: fa,
                type: mi.DURATION,
                startClocks: e.startClocks,
                duration: 0,
                context: Oe({
                  url: e.url,
                  protocols: e.protocols,
                  startViewId: i
                })
              })
            }
            case "open": {
              const t = o.get(e.instance);
              if (!t) return;
              return t.openClocks = e.openClocks, t.protocol = e.protocol, void(t.setupDuration =
                G(t.startClocks.timeStamp, e.openClocks.timeStamp))
            }
            case "message-in": {
              const t = o.get(e.instance);
              if (!t) return;
              return t.messagesIn.count += 1, t.messagesIn.size += e.size, void ma(t, e.at, "in")
            }
            case "message-out": {
              const t = o.get(e.instance);
              if (!t) return;
              return e.bufferedAmountPreSend > t.bufferedAmountMax && (t.bufferedAmountMax = e
                  .bufferedAmountPreSend), t.messagesOut.count += 1, t.messagesOut.size += e.size,
                void ma(t, e.at, "out")
            }
            case "closed": {
              const r = o.get(e.instance);
              if (!r) return;
              return o.delete(e.instance), void t.notify(9, ga(r, e, "close_event", n))
            }
          }
        });
      return {
        flushOpenConnections: e => {
          const r = X();
          o.forEach(o => {
            t.notify(9, ga(o, {
              at: r
            }, e, n))
          }), o.clear()
        },
        stop: () => {
          i.unsubscribe(), o.clear()
        }
      }
    }(t, so(), e, n),
    o = t.subscribe(10, () => {
      r.flushOpenConnections("session_end")
    });
  return {
    stop: () => {
      o.unsubscribe(), r.flushOpenConnections("session_end"), r.stop()
    }
  }
}

function ma(t, e, n) {
  if (void 0 === t.openClocks) return;
  const r = G(t.openClocks.timeStamp, e.timeStamp);
  if ("in" === n && void 0 === t.firstMessageInOffset ? t.firstMessageInOffset = r : "out" === n &&
    void 0 === t.firstMessageOutOffset && (t.firstMessageOutOffset = r), "in" === n) {
    if (void 0 !== t.lastMessageInAt) {
      const n = G(t.lastMessageInAt, e.timeStamp);
      n > t.longestInboundSilence && (t.longestInboundSilence = n)
    }
    t.lastMessageInAt = e.timeStamp
  }
}

function ga(t, e, n, r) {
  const o = e.at,
    i = "session_end" === n ? r.findView(o.relative, {
      returnInactive: !0
    })?.id : r.findView(o.relative)?.id,
    s = void 0 !== t.lastMessageInAt ? G(t.lastMessageInAt, o.timeStamp) : void 0,
    {
      openClocks: a,
      ...c
    } = t;
  return {
    ...c,
    endClocks: o,
    endViewId: i,
    inboundIdleDurationBeforeClose: s,
    trackingEndReason: n,
    handshakeSucceeded: void 0 !== a,
    setupDuration: t.setupDuration ?? G(t.startClocks.timeStamp, o.timeStamp),
    closeCode: e.code,
    closeReason: e.reason,
    wasClean: e.wasClean
  }
}

function ya(t) {
  return C(t) && t < 0 ? void 0 : t
}

function va(t, e, n, r, o, i) {
  const s = ha(t, e, n, r);
  let a, c = !1;
  const u = Gt(ut(() => p({
      hadActivity: !1
    })), 100),
    d = void 0 !== i ? Gt(ut(() => p({
      hadActivity: !0,
      end: j()
    })), i) : void 0,
    l = s.subscribe(({
      isBusy: t
    }) => {
      Wt(u), Wt(a);
      const e = j();
      t || (a = Gt(ut(() => p({
        hadActivity: !0,
        end: e
      })), 100))
    }),
    f = () => {
      c = !0, Wt(u), Wt(a), Wt(d), l.unsubscribe()
    };

  function p(t) {
    c || (f(), o(t))
  }
  return {
    stop: f
  }
}

function ha(t, e, n, r) {
  return new pt(o => {
    const i = [];
    let s, a = 0;
    return i.push(e.subscribe(t => {
      t.every(Sa) || c()
    }), n.subscribe(c), gs({
      type: "resource"
    }).subscribe(t => {
      t.some(t => !ba(r, t.name)) && c()
    }), t.subscribe(7, t => {
      ba(r, t.url) || (void 0 === s && (s = t.requestIndex), a += 1, c())
    }), t.subscribe(8, t => {
      ba(r, t.url) || void 0 === s || t.requestIndex < s || (a -= 1, c())
    })), () => {
      i.forEach(t => t.unsubscribe())
    };

    function c() {
      o.notify({
        isBusy: a > 0
      })
    }
  })
}

function ba(t, e) {
  return ht(t.excludedActivityUrls, e)
}

function Sa(t) {
  const e = "characterData" === t.type ? t.target.parentElement : t.target;
  return Boolean(e && as(e) && e.matches(
    "[data-dd-excluded-activity-mutations], [data-dd-excluded-activity-mutations] *"))
}

function Ea({
  lifeCycle: t,
  isChildEvent: e,
  onChange: n = Yt
}) {
  const r = {
      errorCount: 0,
      longTaskCount: 0,
      resourceCount: 0,
      actionCount: 0,
      frustrationCount: 0
    },
    o = t.subscribe(14, t => {
      if ("view" !== t.type && "vital" !== t.type && e(t)) switch (t.type) {
        case ri.ERROR:
          r.errorCount += 1, n();
          break;
        case ri.ACTION:
          r.actionCount += 1, t.action.frustration && (r.frustrationCount += t.action
            .frustration.type.length), n();
          break;
        case ri.LONG_TASK:
          r.longTaskCount += 1, n();
          break;
        case ri.RESOURCE:
          t._dd?.discarded || (r.resourceCount += 1, n())
      }
    });
  return {
    stop: () => {
      o.unsubscribe()
    },
    eventCounts: r
  }
}

function _a(t) {
  const e = cr({
      expireDelay: 3e5
    }),
    n = new Map;

  function r(t) {
    n.delete(t.key), t.eventCounts?.stop()
  }

  function o() {
    n.forEach(t => {
      r(t)
    }), e.reset()
  }
  const s = t.subscribe(11, o);
  return {
    start: function (o, i, s, a) {
      const c = N(),
        u = e.add(c, i.relative),
        d = n.get(o);
      d && r(d);
      const l = {
        id: c,
        key: o,
        startClocks: i,
        data: s,
        historyEntry: u,
        eventCounts: a?.isChildEvent ? Ea({
          lifeCycle: t,
          isChildEvent: a.isChildEvent(c)
        }) : void 0
      };
      return n.set(o, l), l
    },
    stop: function (t, e, o) {
      const s = n.get(t);
      if (!s) return;
      const a = o ? i(s.data, o) : s.data;
      s.historyEntry.close(e.relative);
      const c = G(s.startClocks.timeStamp, e.timeStamp),
        u = s.eventCounts?.eventCounts;
      return r(s), {
        ...a,
        id: s.id,
        startClocks: s.startClocks,
        duration: c,
        counts: u
      }
    },
    discard: function (t) {
      const e = n.get(t);
      if (!e) return;
      const o = e.eventCounts?.eventCounts;
      return r(e), e.historyEntry.remove(), {
        ...e.data,
        id: e.id,
        startClocks: e.startClocks,
        counts: o
      }
    },
    getCounts: function (t) {
      return n.get(t)?.eventCounts?.eventCounts
    },
    findId: function (t) {
      return e.findAll(t)
    },
    stopAll: function () {
      s.unsubscribe(), o(), e.stop()
    }
  }
}
var wa = ["HTML", "BODY"],
  Ta = hs.concat(["role", "type", "disabled", "readonly", "tabindex", "draggable", "target", "rel",
    "download", "method", "action", "enctype", "autocomplete"
  ]);

function Ca(t, e) {
  const n = Cs(t),
    r = Ts(t),
    o = function (t) {
      return Array.from(t.classList).filter(t => !ws(t)).sort().map(t =>
        `.${CSS.escape(t)}`).join("")
    }(t),
    i = function (t, e) {
      const n = [],
        r = Array.from(t.attributes);
      for (const o of r) e.includes(o.name) && n.push(ks(o.name, o.value));
      return n.sort().join("")
    }(t, e),
    s = function (t) {
      const e = Array.from(t.parentNode.children);
      if (e.length <= 1) return "";
      const n = e.filter(e => e.tagName === t.tagName),
        r = e.indexOf(t),
        o = Is(t);
      return `:nth-child(${r+1})${n.length>1?`:nth-of-type(${o})`:""}`
    }(t);
  return `${n}${r||""}${i}${o}${s};`
}
var Aa = F;

function ka(t, e) {
  const n = [];
  let r, o = 0;

  function i(t) {
    t.stopObservable.subscribe(s), n.push(t), Wt(r), r = Gt(a, Aa)
  }

  function s() {
    1 === o && n.every(t => t.isStopped()) && (o = 2, e(n))
  }

  function a() {
    Wt(r), 0 === o && (o = 1, s())
  }
  return i(t), {
    tryAppend: t => {
      return 0 === o && (n.length > 0 && (e = n[n.length - 1].event, r = t.event, !(e.target ===
        r.target && (s = e, c = r, Math.sqrt(Math.pow(s.clientX - c.clientX, 2) + Math
          .pow(s.clientY - c.clientY, 2)) <= 100) && e.timeStamp - r.timeStamp <= Aa)) ? (
      a(), !1) : (i(t), !0));
      var e, r, s, c
    },
    stop: () => {
      a()
    }
  }
}

function Ra(t, e) {
  const n = function (t, e) {
    let n = t;
    for (; n;) {
      if (n.matches(e)) return n;
      n = fs(n)
    }
    return null
  }(t, `[${e}]`);
  if (n) return Da(Ma(n.getAttribute(e).trim()))
}
var Ia = [(t, e, n) => {
    if ("labels" in t && t.labels && t.labels.length > 0) return La(t.labels[0], e, n)
  }, t => {
    if ("INPUT" === t.nodeName) {
      const e = t,
        n = e.getAttribute("type");
      if ("button" === n || "submit" === n || "reset" === n) return {
        name: e.value,
        nameSource: "text_content"
      }
    }
  }, (t, e, n) => {
    if ("BUTTON" === t.nodeName || "LABEL" === t.nodeName || "button" === t.getAttribute("role"))
      return La(t, e, n)
  }, (t, e, n) => Pa(t, "aria-label", e, n), (t, e, n) => {
    const r = t.getAttribute("aria-labelledby");
    if (r) return {
      name: r.split(/\s+/).map(e => function (t, e) {
        const n = t.getRootNode();
        if (n instanceof ShadowRoot) {
          const t = n.getElementById(e);
          if (t) return t
        }
        return t.ownerDocument ? t.ownerDocument.getElementById(e) : null
      }(t, e)).filter(t => Boolean(t)).map(t => Ua(t, e, n)).join(" "),
      nameSource: "text_content"
    }
  }, (t, e, n) => Pa(t, "alt", e, n), (t, e, n) => Pa(t, "name", e, n), (t, e, n) => Pa(t,
    "title", e, n), (t, e, n) => Pa(t, "placeholder", e, n), (t, e, n) => {
    if ("options" in t && t.options.length > 0) return La(t.options[0], e, n)
  }],
  Oa = [(t, e, n) => La(t, e, n)],
  xa = 10;

function Na(t, e, n, r) {
  let o = t,
    i = 0;
  for (; i <= xa && o && "BODY" !== o.nodeName && "HTML" !== o.nodeName && "HEAD" !== o.nodeName;) {
    for (const t of e) {
      const e = t(o, n, r);
      if (e) {
        const {
          name: t,
          nameSource: n
        } = e, r = t?.trim();
        if (r) return {
          name: Da(Ma(r)),
          nameSource: n
        }
      }
    }
    if ("FORM" === o.nodeName) break;
    o = fs(o), i += 1
  }
}

function Ma(t) {
  return t.replace(/\s+/g, " ")
}

function Da(t) {
  return t.length > 100 ? `${P(t,100)} [...]` : t
}

function Pa(t, e, n, r) {
  const {
    enablePrivacyForActionName: o,
    defaultPrivacyLevel: i
  } = n;
  let s = t.getAttribute(e);
  if (s && o) {
    const o = qs(t, i, r);
    Gs(t.tagName, e, s, o, n) && (c = vs, s = Xs(a = s) ? a : c || Ks(a))
  } else s || (s = "");
  var a, c;
  return {
    name: s,
    nameSource: "standard_attribute"
  }
}

function La(t, e, n) {
  return {
    name: Ua(t, e, n) || "",
    nameSource: "text_content"
  }
}

function Ua(t, e, n) {
  if (t.isContentEditable) return;
  const {
    enablePrivacyForActionName: r,
    actionNameAttribute: o,
    defaultPrivacyLevel: i
  } = e, s = document.createTreeWalker(t, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, function (
    t) {
    const e = qs(t, i, n);
    if (r && e && js(t, e)) return NodeFilter.FILTER_REJECT;
    if (as(t)) {
      if (t.hasAttribute("data-dd-action-name") || o && t.hasAttribute(o)) return NodeFilter
        .FILTER_REJECT;
      const e = getComputedStyle(t);
      if ("visible" !== e.visibility || "none" === e.display || e.contentVisibility &&
        "visible" !== e.contentVisibility) return NodeFilter.FILTER_REJECT
    }
    return NodeFilter.FILTER_ACCEPT
  });
  let a = "";
  for (; s.nextNode();) {
    const t = s.currentNode;
    as(t) ? ("BR" === t.nodeName || "P" === t.nodeName || ["block", "flex", "grid", "list-item",
      "table", "table-caption"
    ].includes(getComputedStyle(t).display)) && (a += " ") : a += t.textContent || ""
  }
  return a.replace(/\s+/g, " ").trim()
}

function Va() {
  const t = window.getSelection();
  return !t || t.isCollapsed
}

function $a(t) {
  return t.target instanceof Element && !1 !== t.isPrimary
}

function Fa(t, e) {
  if (function (t) {
      if (t.some(t => t.getUserActivity().selection || t.getUserActivity().scroll)) return !1;
      for (let e = 0; e < t.length - 2; e += 1)
        if (t[e + 3 - 1].event.timeStamp - t[e].event.timeStamp <= 1e3) return !0;
      return !1
    }(t)) return e.addFrustration(li), t.some(Ba) && e.addFrustration(pi), e.hasError && e
    .addFrustration(fi), {
      isRage: !0
    };
  const n = t.some(t => t.getUserActivity().selection);
  return t.forEach(t => {
    t.hasError && t.addFrustration(fi), Ba(t) && !n && t.addFrustration(pi)
  }), {
    isRage: !1
  }
}
var qa =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="range"]),textarea,select,[contenteditable],[contenteditable] *,canvas,a[href],a[href] *';

function Ba(t) {
  if (t.hasPageActivity || t.getUserActivity().input || t.getUserActivity().scroll) return !1;
  let e = t.event.target;
  return "LABEL" === e.tagName && e.hasAttribute("for") && (e = document.getElementById(e
    .getAttribute("for"))), !e?.matches(qa)
}
var Ha = 1e4,
  ja = new Map;

function Ga(t, e) {
  ja.set(t, e), ja.forEach((t, e) => {
    G(e, z()) > 1e4 && ja.delete(e)
  })
}

function Wa(t) {
  return e => e.action?.id?.includes(t) ?? !1
}

function Ka(t, e, n, r) {
  const o = _a(t),
    i = new pt;
  let s;
  t.subscribe(5, u), t.subscribe(12, u);
  const {
    stop: a
  } = function ({
    onPointerDown: t,
    onPointerUp: e
  }) {
    let n, r, o = {
      selection: !1,
      input: !1,
      scroll: !1
    };
    const i = [_e(window, Ee.POINTER_DOWN, e => {
      $a(e) && (n = Va(), o = {
        selection: !1,
        input: !1,
        scroll: !1
      }, r = t(e))
    }, {
      capture: !0
    }), _e(window, Ee.SELECTION_CHANGE, () => {
      n && Va() || (o.selection = !0)
    }, {
      capture: !0
    }), _e(window, Ee.SCROLL, () => {
      o.scroll = !0
    }, {
      capture: !0,
      passive: !0
    }), _e(window, Ee.POINTER_UP, t => {
      if ($a(t) && r) {
        const n = o;
        e(r, t, () => n), r = void 0
      }
    }, {
      capture: !0
    }), _e(window, Ee.INPUT, () => {
      o.input = !0
    }, {
      capture: !0
    })];
    return {
      stop: () => {
        i.forEach(t => t.stop())
      }
    }
  }({
    onPointerDown: o => function (t, e, n, r, o) {
      let i;
      i = t.enablePrivacyForActionName ? qs(za(r), t.defaultPrivacyLevel) : Ps.ALLOW;
      if (i === Ps.HIDDEN) return;
      const s = function (t, e, n) {
        const r = za(t),
          o = r.getBoundingClientRect(),
          i = Es(r, n.actionNameAttribute),
          s = function (t, e) {
            const n = t.filter(t => t instanceof Element && !wa.includes(t.tagName));
            if (0 === n.length) return "";
            const r = e ? [e].concat(Ta) : Ta;
            let o = "";
            for (const i of n)
              if (o += Ca(i, r), o.length >= 2048) return P(o, 2048);
            return o
          }(t.composedPath(), n.actionNameAttribute);
        i && Ga(t.timeStamp, i);
        const {
          name: a,
          nameSource: c
        } = function (t, e, n = Ps.ALLOW) {
          const r = new Map,
            {
              actionNameAttribute: o
            } = e,
            i = Ra(t, "data-dd-action-name") || o && Ra(t, o);
          return i ? {
            name: i,
            nameSource: "custom_attribute"
          } : n === Ps.MASK ? {
            name: vs,
            nameSource: "mask_placeholder"
          } : Na(t, Ia, e, r) || Na(t, Oa, e, r) || {
            name: "",
            nameSource: "blank"
          }
        }(r, n, e);
        return {
          type: ui,
          target: {
            width: Math.round(o.width),
            height: Math.round(o.height),
            selector: i,
            composedPathSelector: s || void 0
          },
          position: {
            x: Math.round(t.clientX - o.left),
            y: Math.round(t.clientY - o.top)
          },
          name: a,
          nameSource: c
        }
      }(r, i, t);
      let a = !1;
      return va(e, n, o, t, t => {
        a = t.hadActivity
      }, 100), {
        clickActionBase: s,
        hadActivityOnPointerDown: () => a
      }
    }(r, t, e, o, n),
    onPointerUp: ({
      clickActionBase: s,
      hadActivityOnPointerDown: a
    }, u, d) => {
      ! function (t, e, n, r, o, i, s, a, c, u, d) {
        const l = Xa(e, o, u, a, c);
        s(l);
        const f = a?.target?.selector;
        f && Ga(c.timeStamp, f);
        const {
          stop: p
        } = va(e, n, r, t, t => {
          t.hadActivity && t.end < l.startClocks.timeStamp ? l.discard() : t.hadActivity ? l
            .stop(t.end) : d() ? l.stop(l.startClocks.timeStamp) : l.stop()
        }, Ha), m = e.subscribe(5, ({
          endClocks: t
        }) => {
          l.stop(t.timeStamp)
        }), g = e.subscribe(12, () => {
          l.stop(j())
        }), y = i.subscribe(() => {
          l.stop()
        });
        l.stopObservable.subscribe(() => {
          g.unsubscribe(), m.unsubscribe(), p(), y.unsubscribe()
        })
      }(r, t, e, n, o, i, c, s, u, d, a)
    }
  });
  return {
    stop: () => {
      u(), i.notify(), a(), o.stopAll()
    },
    findActionId: o.findId
  };

  function c(t) {
    if (!s?.tryAppend(t)) {
      const e = t.clone();
      s = ka(t, t => {
        ! function (t, e) {
          const {
            isRage: n
          } = Fa(t, e);
          n ? (t.forEach(t => t.discard()), e.stop(j()), e.validate(t.map(t => t.event))) : (e
            .discard(), t.forEach(t => t.validate()))
        }(t, e), s = void 0
      })
    }
  }

  function u() {
    s && s.stop()
  }
}

function za(t) {
  if (t.composed && cs(t.target) && "function" == typeof t.composedPath) {
    const e = t.composedPath();
    if (e.length > 0 && e[0] instanceof Element) return e[0]
  }
  return t.target
}

function Xa(t, e, n, r, o) {
  const i = N(),
    s = J(o.timeStamp),
    a = e.start(i, s, r, {
      isChildEvent: Wa
    });
  t.notify(16, a);
  let c, u = 0;
  const d = [],
    l = new pt;

  function f(t) {
    0 === u && (u = 1, c = t ? e.stop(i, Q(t)) : e.discard(i), l.notify())
  }
  return {
    event: o,
    stop: f,
    stopObservable: l,
    get hasError() {
      const t = c?.counts ?? e.getCounts(i);
      return !!t && t.errorCount > 0
    },
    get hasPageActivity() {
      return c && "duration" in c
    },
    getUserActivity: n,
    addFrustration: t => {
      d.push(t)
    },
    get startClocks() {
      return s
    },
    isStopped: () => 1 === u || 2 === u,
    clone: () => Xa(t, e, n, r, o),
    validate: e => {
      if (f(), 1 !== u) return;
      if (!c) return;
      const n = {
        frustrationTypes: d,
        events: e ?? [o],
        event: o,
        ...c,
        counts: c.counts
      };
      t.notify(0, n), u = 2
    },
    discard: () => {
      f(), u = 2
    }
  }
}

function Ya(t, e, n, r, o) {
  const {
    unsubscribe: i
  } = t.subscribe(0, e => {
    t.notify(13, Ja(e))
  }), s = Yt;
  let a;
  o.trackUserInteractions && (a = Ka(t, n, r, o));
  const c = function (t, e) {
      const n = _a(t);
      return {
        addAction: function (t) {
          e({
            id: N(),
            frustrationTypes: [],
            ...t
          })
        },
        startAction: function (e, r = {}, o = X()) {
          const i = r.actionKey ?? e,
            s = n.start(i, o, {
              name: e,
              ...r
            }, {
              isChildEvent: Wa
            });
          t.notify(16, s)
        },
        stopAction: function (t, r = {}, o = X()) {
          const i = r.actionKey ?? t,
            s = n.stop(i, o, r);
          if (!s) return;
          const a = [];
          s.counts && s.counts.errorCount > 0 && a.push(fi), e({
            ...s,
            type: s.type || di,
            frustrationTypes: a
          })
        },
        findActionId: n.findId,
        stop: n.stopAll
      }
    }(t, e => {
      t.notify(13, Ja(e))
    }),
    u = {
      findActionId: t => {
        const e = c.findActionId(t),
          n = a?.findActionId(t) ?? [];
        return e.concat(n)
      }
    };
  return e.assemble.register(({
    startTime: t,
    eventType: e
  }) => {
    if (e !== ri.ERROR && e !== ri.RESOURCE && e !== ri.LONG_TASK) return Cn;
    const n = e === ri.LONG_TASK ? K(t, 1) : t,
      r = u.findActionId(n);
    return r.length ? {
      type: e,
      action: {
        id: r
      }
    } : Cn
  }), e.assembleTelemetry.register(({
    startTime: t
  }) => ({
    action: {
      id: u.findActionId(t)
    }
  })), {
    addAction: c.addAction,
    startAction: c.startAction,
    stopAction: c.stopAction,
    actionContexts: u,
    stop: () => {
      i(), s(), c.stop(), a?.stop()
    }
  }
}

function Ja(t) {
  const e = function (t) {
      return "events" in t
    }(t),
    n = ya(W(t.duration));
  return {
    rawRumEvent: {
      type: ri.ACTION,
      date: t.startClocks.timeStamp,
      action: {
        id: t.id,
        target: {
          name: t.name
        },
        type: t.type,
        ...void 0 !== n && {
          loading_time: n
        },
        ...t.counts && {
          error: {
            count: t.counts.errorCount
          },
          long_task: {
            count: t.counts.longTaskCount
          },
          resource: {
            count: t.counts.resourceCount
          }
        },
        frustration: {
          type: t.frustrationTypes
        }
      },
      ...e ? {
        _dd: {
          action: {
            target: {
              selector: t.target?.selector || void 0,
              width: t.target?.width || void 0,
              height: t.target?.height || void 0,
              composed_path_selector: t.target?.composedPathSelector
            },
            position: t.position,
            name_source: t.nameSource
          }
        }
      } : {
        context: t.context
      }
    },
    duration: t.duration,
    startClocks: t.startClocks,
    domainContext: e ? {
      events: t.events
    } : {
      handlingStack: t.handlingStack
    }
  }
}

function Qa(t, e) {
  const n = new pt;
  return e.subscribe(({
      data: t,
      type: e
    }) => {
      e === ti.RUNTIME_ERROR ? n.notify(t) : e === ti.CONSOLE && t.api === s.error && n.notify(t
        .error)
    }),
    function (t) {
      const e = er([tr, Zn]).subscribe(e => t.notify(e))
    }(n), n.subscribe(e => t.notify(15, {
      error: e
    })),
    function (t) {
      return t.subscribe(15, ({
        error: e
      }) => {
        t.notify(13, function (t) {
          const e = {
              date: t.startClocks.timeStamp,
              error: {
                id: N(),
                message: t.message,
                source: t.source,
                stack: t.stack,
                handling_stack: t.handlingStack,
                component_stack: t.componentStack,
                type: t.type,
                handling: t.handling,
                causes: t.causes,
                source_type: "browser",
                fingerprint: t.fingerprint,
                csp: t.csp
              },
              _dd: {
                debug_ids: t.debugIds
              },
              type: ri.ERROR,
              context: t.context
            },
            n = {
              error: t.originalError,
              handlingStack: t.handlingStack
            };
          return {
            rawRumEvent: e,
            startClocks: t.startClocks,
            domainContext: n
          }
        }(e))
      }), {
        addError: ({
          error: e,
          handlingStack: n,
          componentStack: r,
          startClocks: o,
          context: s
        }) => {
          const a = Wn({
            originalError: e,
            handlingStack: n,
            componentStack: r,
            startClocks: o,
            nonErrorPrefix: Fe.PROVIDED,
            source: $e.CUSTOM,
            handling: qe.HANDLED
          });
          a.context = i(a.context, s), t.notify(15, {
            error: a
          })
        }
      }
    }(t)
}

function Za() {
  if (ys("navigation")) {
    const t = performance.getEntriesByType("navigation")[0];
    if (t && function (t) {
        return !(t.loadEventEnd > 0 && t.domComplete <= 0)
      }(t)) return t
  }
  const t = function () {
      const t = {},
        e = performance.timing;
      for (const n in e)
        if (C(e[n])) {
          const r = n,
            o = e[r];
          t[r] = 0 === o ? 0 : Z(o)
        } return t
    }(),
    e = {
      entryType: "navigation",
      initiatorType: "navigation",
      name: window.location.href,
      startTime: 0,
      duration: t.loadEventEnd,
      decodedBodySize: 0,
      encodedBodySize: 0,
      transferSize: 0,
      workerStart: 0,
      toJSON: () => ({
        ...e,
        toJSON: void 0
      }),
      ...t
    };
  return e
}

function tc(t) {
  return t.responseStart >= 0 && t.responseStart <= z() ? t.responseStart : void 0
}

function ec(t, e) {
  const n = function () {
    if (ys("resource")) return performance.getEntriesByType("resource")
  }();
  if (n) return an(n, n => n.name === t && n.startTime <= e)
}

function nc(t) {
  const e = function (t) {
    const e = t.querySelector("meta[name=dd-trace-id]"),
      n = t.querySelector("meta[name=dd-trace-time]");
    return rc(e?.content, n?.content)
  }(t) || function (t) {
    const e = function (t) {
      for (let e = 0; e < t.childNodes.length; e += 1) {
        const n = oc(t.childNodes[e]);
        if (n) return n
      }
      if (t.body)
        for (let e = t.body.childNodes.length - 1; e >= 0; e -= 1) {
          const n = t.body.childNodes[e],
            r = oc(n);
          if (r) return r;
          if (!ss(n)) break
        }
    }(t);
    if (!e) return;
    return rc(D(e, "trace-id"), D(e, "trace-time"))
  }(t);
  if (e && !(e.traceTime <= et() - 12e4)) return e.traceId
}

function rc(t, e) {
  const n = e && Number(e);
  if (t && n) return {
    traceId: t,
    traceTime: n
  }
}

function oc(t) {
  if (t && function (t) {
      return t.nodeType === Node.COMMENT_NODE
    }(t)) {
    const e = /^\s*DATADOG;(.*?)\s*$/.exec(t.data);
    if (e) return e[1]
  }
}

function ic(t, e) {
  const n = uo(),
    r = function (t) {
      const e = new Set,
        n = t.subscribe(8, t => {
          e.add(t), e.size > 1e3 && e.delete(e.values().next().value)
        });
      return {
        getMatchingRequest(t) {
          let n, r = 1 / 0;
          for (const o of e) {
            const e = t.startTime - o.startClocks.relative;
            0 <= e && e < r && o.url === t.name && (r = Math.abs(e), n = o)
          }
          return n && e.delete(n), n
        },
        stop() {
          n.unsubscribe()
        }
      }
    }(t);
  t.subscribe(9, n => {
    const r = function (t, e) {
      const n = G(t.startClocks.timeStamp, t.endClocks.timeStamp),
        r = {
          date: t.startClocks.timeStamp,
          type: ri.RESOURCE,
          resource: {
            id: N(),
            type: Jo,
            url: t.url,
            duration: W(n),
            websocket: {
              connection_id: t.connectionId,
              handshake_succeeded: t.handshakeSucceeded,
              start_time: t.startClocks.timeStamp,
              end_time: t.endClocks.timeStamp,
              start_view_id: t.startViewId,
              end_view_id: t.endViewId,
              tracking_end_reason: t.trackingEndReason,
              close_code: t.closeCode,
              close_reason: t.closeReason,
              was_clean: t.wasClean,
              messages_in: t.messagesIn,
              messages_out: t.messagesOut,
              time_to_first_message_in: W(t.firstMessageInOffset),
              time_to_first_message_out: W(t.firstMessageOutOffset),
              last_message_in_at: t.lastMessageInAt,
              longest_inbound_silence: W(t.longestInboundSilence),
              inbound_idle_duration_before_close: W(t.inboundIdleDurationBeforeClose),
              buffered_amount_max: t.bufferedAmountMax,
              protocol: t.protocol,
              setup_duration: W(t.setupDuration)
            }
          },
          _dd: {
            discarded: !e.trackResources
          }
        };
      return {
        startClocks: t.startClocks,
        duration: n,
        rawRumEvent: r,
        domainContext: {
          isWebSocket: !0,
          isManual: !1,
          webSocket: t.webSocket
        }
      }
    }(n, e);
    r && t.notify(13, r)
  });
  const o = gs({
      type: "resource",
      buffered: !0
    }).subscribe(n => {
      for (const o of n) Ji(o) ? Gt(() => {
        const n = sc(o, r.getMatchingRequest(o), e);
        n && t.notify(13, n)
      }, 50) : s(() => sc(o, void 0, e))
    }),
    {
      stop: i
    } = Xr("interactive", () => {
      s(() => sc(Za(), void 0, e))
    });

  function s(e) {
    n.push(() => {
      const n = e();
      n && t.notify(13, n)
    })
  }
  const a = _a(t),
    c = function (t, e) {
      return {
        startResource: function (t, n = {}, r = X()) {
          const o = n.resourceKey ?? t;
          e.start(o, r, {
            url: t,
            ...n
          })
        },
        stopResource: function (n, r = {}, o = X()) {
          const i = r.resourceKey ?? n,
            s = e.stop(i, o, {
              context: r.context,
              type: r.type
            });
          if (!s) return;
          const a = G(s.startClocks.relative, o.relative),
            c = {
              date: s.startClocks.timeStamp,
              type: ri.RESOURCE,
              resource: {
                id: s.id,
                type: s.type || Qo,
                url: is(s.url),
                duration: W(a),
                method: s.method,
                status_code: r.statusCode,
                size: r.size
              },
              _dd: {},
              context: s.context
            };
          t.notify(13, {
            rawRumEvent: c,
            startClocks: s.startClocks,
            duration: a,
            domainContext: {
              isManual: !0
            }
          })
        }
      }
    }(t, a);
  return {
    startResource: c.startResource,
    stopResource: c.stopResource,
    stop: () => {
      i(), n.stop(), o.unsubscribe(), a.stopAll()
    }
  }
}

function sc(t, e, n) {
  const r = e ? function (t, e) {
    if (!(t.traceSampled && t.traceId && t.spanId)) return;
    return {
      _dd: {
        span_id: t.spanId.toString(),
        trace_id: t.traceId.toString(),
        rule_psr: e.rulePsr
      }
    }
  }(e, n) : function (t, e) {
    if ("navigation" !== t.initiatorType) return;
    const n = nc(document);
    if (!n) return;
    return {
      _dd: {
        trace_id: n,
        span_id: na().toString(),
        rule_psr: e.rulePsr
      }
    }
  }(t, n);
  if (!n.trackResources && !r) return;
  const o = J(t.startTime),
    s = function (t) {
      const {
        duration: e,
        startTime: n,
        responseEnd: r
      } = t;
      return "navigation" === t.initiatorType || 0 === e && n < r ? G(n, r) : e
    }(t),
    a = function (t, e) {
      const n = e.trackResourceHeaders;
      if (0 === n.length || !t) return;
      const r = n.filter(e => void 0 === e.url || ht([e.url], t.url, !0));
      if (0 === r.length) return;
      const o = r.filter(t => void 0 === t.location || "any" === t.location || "response" === t
          .location),
        i = r.filter(t => void 0 === t.location || "any" === t.location || "request" === t
        .location),
        s = o.length > 0 ? function (t, e) {
          if (t.type === Zo.FETCH && t.response) return pc(t.response.headers, e);
          if (t.type === Zo.XHR && t.xhr) {
            const n = t.xhr.getAllResponseHeaders();
            if (n) try {
              return pc(new Headers(function (t) {
                const e = [],
                  n = t.trim().split(/\r\n/);
                for (const r of n) {
                  const t = r.indexOf(":");
                  t > 0 && e.push([r.substring(0, t).trim(), r.substring(t + 1).trim()])
                }
                return e
              }(n)), e)
            } catch {}
          }
        }(t, o) : void 0,
        a = i.length > 0 ? function (t, e) {
          if (t.type !== Zo.FETCH) return;
          let n;
          t.init?.headers ? n = new Headers(t.init.headers) : t.input instanceof Request && (n = t
            .input.headers);
          return n ? pc(n, e) : void 0
        }(t, i) : void 0;
      if (!s && !a) return;
      return {
        resource: {
          request: a ? {
            headers: a
          } : void 0,
          response: s ? {
            headers: s
          } : void 0
        }
      }
    }(e, n);
  return {
    startClocks: o,
    duration: s,
    rawRumEvent: i({
      date: o.timeStamp,
      resource: {
        id: N(),
        duration: W(s),
        type: Xi(t),
        method: e?.method,
        status_code: e ? e.status : (c = t.responseStatus, 0 === c ? void 0 : c),
        url: e ? is(e.url) : t.name,
        protocol: ts(t),
        delivery_type: es(t),
        graphql: e && ac(e, n),
        render_blocking_status: t.renderBlockingStatus,
        ...ns(t),
        ...Qi(t)
      },
      type: ri.RESOURCE,
      _dd: {
        discarded: !n.trackResources
      }
    }, r, cc(t), a),
    domainContext: uc(t, e)
  };
  var c
}

function ac(t, e) {
  const n = ca(t.url, e);
  if (n) return aa(t, n)
}

function cc(t) {
  const e = t.contentType;
  if (e) return {
    resource: {
      response: {
        headers: {
          "content-type": e
        }
      }
    }
  }
}

function uc(t, e) {
  return {
    performanceEntry: t,
    isManual: !1,
    isAborted: !!e && e.isAborted,
    isWebSocket: !1,
    handlingStack: e?.handlingStack,
    requestInit: e?.init,
    requestInput: e?.input,
    response: e?.response,
    error: e?.error,
    xhr: e?.xhr
  }
}
var dc =
  /(token|cookie|secret|authorization|(api|secret|access|app).?key|(client|connecting|real).?ip|forwarded)/,
  lc = 100,
  fc = 128;

function pc(t, e) {
  const n = {};
  let r = 0,
    o = 0,
    i = !1;
  return t.forEach((t, s) => {
    if (o++, r >= lc) return void(i || (h.warn(`Maximum number of headers (${lc}) has been reached. Further headers are dropped.`), i = !0));
    const a = s.toLowerCase();
    if (dc.test(a)) return;
    const c = e.find(t => ht([t.name], a));
    if (!c) return;
    const {
      extractor: u
    } = c, d = u ? gi(t, u) : t;
    void 0 !== d && (d.length > fc && (h.warn(`Header "${a}" value was truncated from ${d.length} to ${fc} characters.`), Nn(
      "Resource header value was truncated", {
        header_name: a,
        original_length: d.length,
        limit: fc
      })), n[a] = P(d, fc), r++)
  }), i && Nn("Maximum number of resource headers reached", {
    collectedHeaderCount: r,
    totalHeaderCount: o
  }), r > 0 ? n : void 0
}

function mc(t) {
  return function (t) {
    let e;
    const {
      stop: n
    } = Xr("complete", () => {
      e = Gt(() => t())
    });
    return {
      stop: () => {
        n(), Wt(e)
      }
    }
  }(() => {
    const e = Za();
    (function (t) {
      return t.loadEventEnd <= 0
    })(e) || t(function (t) {
      return {
        domComplete: t.domComplete,
        domContentLoaded: t.domContentLoadedEventEnd,
        domInteractive: t.domInteractive,
        loadEvent: t.loadEventEnd,
        firstByte: tc(t)
      }
    }(e))
  })
}

function gc(t, e, n, r) {
  let o = 1 / 0;
  const {
    stop: i
  } = we(n, [Ee.POINTER_DOWN, Ee.KEY_DOWN], t => {
    o = t.timeStamp
  }, {
    capture: !0,
    once: !0
  });
  let s = 0;
  const a = gs({
    type: "largest-contentful-paint",
    buffered: !0
  }).subscribe(n => {
    const i = an(n, t => "largest-contentful-paint" === t.entryType && t.startTime < o && t
      .startTime < e.timeStamp && t.startTime < 6e5 && t.size > s);
    if (i) {
      let e;
      i.element && (e = Es(i.element, t.actionNameAttribute));
      const n = "" === (a = i).url ? void 0 : a.url,
        o = i.startTime,
        c = function (t, e) {
          const n = tc(Za());
          if (void 0 === n) return;
          const r = t ? ec(t, e) : void 0,
            o = r ? Math.max(n, r.requestStart || r.startTime) : n,
            i = Math.min(e, Math.max(o, r?.responseEnd || 0));
          return {
            loadDelay: o - n,
            loadTime: i - o,
            renderDelay: e - i
          }
        }(n, o);
      r({
        value: o,
        targetSelector: e,
        resourceUrl: n,
        subParts: c
      }), s = i.size
    }
    var a
  });
  return {
    stop: () => {
      i(), a.unsubscribe()
    }
  }
}

function yc(t, e = window) {
  if ("hidden" === document.visibilityState) return {
    timeStamp: 0,
    stop: Yt
  };
  if (ys("visibility-state")) {
    const e = performance.getEntriesByType("visibility-state").filter(t => "hidden" === t.name)
      .find(e => e.startTime >= t.relative);
    if (e) return {
      timeStamp: e.startTime,
      stop: Yt
    }
  }
  let n = 1 / 0;
  const {
    stop: r
  } = we(e, [Ee.PAGE_HIDE, Ee.VISIBILITY_CHANGE], t => {
    t.type !== Ee.PAGE_HIDE && "hidden" !== document.visibilityState || (n = t.timeStamp, r())
  }, {
    capture: !0
  });
  return {
    get timeStamp() {
      return n
    },
    stop: r
  }
}

function vc(t, e, n, r) {
  const o = {},
    {
      stop: i
    } = mc(t => {
      n(t.loadEvent), o.navigationTimings = t, r()
    }),
    s = yc(e),
    {
      stop: a
    } = function (t, e) {
      return {
        stop: gs({
          type: "paint",
          buffered: !0
        }).subscribe(n => {
          const r = n.find(e => "first-contentful-paint" === e.name && e.startTime < t
            .timeStamp && e.startTime < 6e5);
          r && e(r.startTime)
        }).unsubscribe
      }
    }(s, t => {
      o.firstContentfulPaint = t, r()
    }),
    {
      stop: c
    } = gc(t, s, window, t => {
      o.largestContentfulPaint = t, r()
    });
  return {
    stop: function () {
      i(), a(), c(), s.stop()
    },
    initialViewMetrics: o
  }
}
var hc = (t, e) => t * e,
  bc = t => hc(t.previousRect.width, t.previousRect.height) + hc(t.currentRect.width, t.currentRect
    .height) - ((t, e) => {
    const n = Math.max(t.left, e.left),
      r = Math.max(t.top, e.top),
      o = Math.min(t.right, e.right),
      i = Math.min(t.bottom, e.bottom);
    return n >= o || r >= i ? 0 : hc(o - n, i - r)
  })(t.previousRect, t.currentRect);

function Sc(t, e, n) {
  if (!ys("layout-shift") || !("WeakRef" in window)) return {
    stop: Yt
  };
  let r, o = 0;
  n({
    value: 0
  });
  const i = function () {
      let t, e, n = 0,
        r = 0;
      return {
        update: o => {
          let i;
          return void 0 === t || o.startTime - e >= Cc || o.startTime - t >= Tc ? (t = e = o
            .startTime, r = n = o.value, i = !0) : (n += o.value, e = o.startTime, i = o.value >
            r, i && (r = o.value)), {
            cumulatedValue: n,
            isMaxValue: i
          }
        }
      }
    }(),
    s = gs({
      type: "layout-shift",
      buffered: !0
    }).subscribe(s => {
      for (const a of s) {
        if (a.hadRecentInput || a.startTime < e) continue;
        const {
          cumulatedValue: s,
          isMaxValue: c
        } = i.update(a);
        if (c) {
          const t = Ec(a.sources);
          r = {
            target: t?.node ? new WeakRef(t.node) : void 0,
            time: G(e, a.startTime),
            previousRect: t?.previousRect,
            currentRect: t?.currentRect,
            devicePixelRatio: window.devicePixelRatio
          }
        }
        if (s > o) {
          o = s;
          const e = r?.target?.deref();
          n({
            value: T(o, 4),
            targetSelector: e && Es(e, t.actionNameAttribute),
            time: r?.time,
            previousRect: r?.previousRect ? _c(r.previousRect) : void 0,
            currentRect: r?.currentRect ? _c(r.currentRect) : void 0,
            devicePixelRatio: r?.devicePixelRatio
          })
        }
      }
    });
  return {
    stop: () => {
      s.unsubscribe()
    }
  }
}

function Ec(t) {
  let e;
  for (const n of t)
    if (n.node && as(n.node)) {
      const t = bc(n);
      (!e || bc(e) < t) && (e = n)
    } return e
}

function _c({
  x: t,
  y: e,
  width: n,
  height: r
}) {
  return {
    x: t,
    y: e,
    width: n,
    height: r
  }
}
var wc, Tc = 5e3,
  Cc = F;
var Ac = 0,
  kc = 1 / 0,
  Rc = 0;
var Ic = () => wc ? Ac : window.performance.interactionCount || 0;

function Oc(t, e, n) {
  if (!(ys("event") && window.PerformanceEventTiming && "interactionId" in PerformanceEventTiming
      .prototype)) return {
    getInteractionToNextPaint: () => {},
    setViewEnd: Yt,
    stop: Yt
  };
  let r, o = 1 / 0;
  const {
    getViewInteractionCount: i,
    stopViewInteractionCount: s
  } = function (t) {
    "interactionCount" in performance || wc || (wc = new window.PerformanceObserver(ut(t => {
      t.getEntries().forEach(t => {
        const e = t;
        e.interactionId && (kc = Math.min(kc, e.interactionId), Rc = Math.max(Rc, e
          .interactionId), Ac = (Rc - kc) / 7 + 1)
      })
    }))).observe({
      type: "event",
      buffered: !0,
      durationThreshold: 0
    });
    const e = t === ii ? 0 : Ic();
    let n = {
      stopped: !1
    };

    function r() {
      return Ic() - e
    }
    return {
      getViewInteractionCount: () => n.stopped ? n.interactionCount : r(),
      stopViewInteractionCount: () => {
        n = {
          stopped: !0,
          interactionCount: r()
        }
      }
    }
  }(n), a = function (t) {
    const e = [];

    function n() {
      e.sort((t, e) => e.duration - t.duration).splice(10)
    }
    return {
      process(t) {
        const r = e.findIndex(e => t.interactionId === e.interactionId),
          o = e[e.length - 1]; - 1 !== r ? t.duration > e[r].duration && (e[r] = t, n()) : (e
          .length < 10 || t.duration > o.duration) && (e.push(t), n())
      },
      estimateP98Interaction() {
        const n = Math.min(e.length - 1, Math.floor(t() / 50));
        return e[n]
      },
      isTracked: t => e.some(e => e.interactionId === t)
    }
  }(i), c = function (t) {
    const e = new Map;

    function n(t, e) {
      t.startTime = Math.min(e.startTime, t.startTime), t.processingStart = Math.min(e
        .processingStart, t.processingStart), t.processingEnd = Math.max(e.processingEnd, t
        .processingEnd)
    }
    return {
      process(t) {
        if (void 0 === t.interactionId || !t.processingStart || !t.processingEnd) return;
        const r = t.startTime + t.duration,
          o = e.get(t.interactionId);
        if (o) n(o, t);
        else {
          for (const [, o] of e.entries())
            if (Math.abs(r - o.referenceRenderTime) <= 8) return n(o, t), void e.set(t
              .interactionId, o);
          e.set(t.interactionId, {
            startTime: t.startTime,
            processingStart: t.processingStart,
            processingEnd: t.processingEnd,
            referenceRenderTime: r
          })
        }
      },
      pruneUntracked() {
        for (const [n] of e) t.isTracked(n) || e.delete(n)
      },
      computeSubParts(t, n) {
        if (!t.processingStart || !t.processingEnd || void 0 === t.interactionId) return;
        const r = e.get(t.interactionId);
        if (!r) return;
        const o = Math.max(r.startTime + n, r.processingStart),
          i = Math.min(r.processingEnd, o);
        return {
          inputDelay: G(r.startTime, r.processingStart),
          processingDuration: G(r.processingStart, i),
          presentationDelay: G(i, o)
        }
      },
      stop() {
        e.clear()
      }
    }
  }(a), u = gs({
    type: "first-input",
    buffered: !0
  }).subscribe(l), d = gs({
    type: "event",
    durationThreshold: 40,
    buffered: !0
  }).subscribe(l);

  function l(n) {
    for (const t of n) t.interactionId && t.startTime >= e && t.startTime <= o && (a.process(t), c
      .process(t));
    c.pruneUntracked();
    const i = a.estimateP98Interaction();
    i && function (n) {
      const o = G(e, n.startTime);
      if (n.duration !== r?.duration || o !== r.startTime) {
        let e = function (t) {
          const e = ja.get(t);
          return ja.delete(t), e
        }(n.startTime);
        !e && n.target && as(n.target) && (e = Es(n.target, t.actionNameAttribute)), r = {
          duration: n.duration,
          startTime: o,
          targetSelector: e
        }
      }
      r.subParts = c.computeSubParts(n, xc(r.duration))
    }(i)
  }
  return {
    getInteractionToNextPaint: () => r ? {
      value: xc(r.duration),
      targetSelector: r.targetSelector,
      time: r.startTime,
      subParts: r.subParts
    } : i() ? {
      value: 0
    } : void 0,
    setViewEnd: t => {
      o = t, s()
    },
    stop: () => {
      d.unsubscribe(), u.unsubscribe(), c.stop()
    }
  }
}

function xc(t) {
  return Math.min(t, 6e4)
}

function Nc(t, e, n = function (t = 1e3) {
  return new pt(e => {
    function n() {
      e.notify(function () {
        const t = Js(),
          {
            height: e
          } = Zs();
        return {
          scrollHeight: Math.round((document.scrollingElement || document.documentElement)
            .scrollHeight),
          scrollDepth: Math.round(e + t),
          scrollTop: t
        }
      }())
    }
    const r = Xt(n, t, {
        leading: !1,
        trailing: !0
      }),
      o = document.scrollingElement || document.documentElement,
      i = new ResizeObserver(ut(r.throttled));
    o && i.observe(o);
    const s = _e(window, Ee.SCROLL, r.throttled, {
      passive: !0
    });
    return () => {
      r.cancel(), i.disconnect(), s.stop()
    }
  })
}()) {
  let r = 0,
    o = 0,
    i = 0;
  const s = n.subscribe(({
    scrollDepth: n,
    scrollTop: s,
    scrollHeight: a
  }) => {
    let c = !1;
    if (n > r && (r = n, c = !0), a > o) {
      o = a;
      const e = z();
      i = G(t.relative, e), c = !0
    }
    c && e({
      maxDepth: Math.min(r, o),
      maxDepthScrollTop: s,
      maxScrollHeight: o,
      maxScrollHeightTime: i
    })
  });
  return {
    stop: () => s.unsubscribe()
  }
}

function Mc(t, e, n, r, o, i, s) {
  const a = {};
  let c = !1,
    u = !1;
  const {
    stop: d,
    setLoadEvent: l
  } = function (t, e, n, r, o, i, s) {
    let a = o === ii,
      c = !0;
    const u = [],
      d = yc(i);

    function l() {
      if (!c && !a && u.length > 0) {
        const t = Math.max(...u);
        t < d.timeStamp - i.relative && s(t)
      }
    }
    const {
      stop: f
    } = va(t, e, n, r, t => {
      c && (c = !1, t.hadActivity && u.push(G(i.timeStamp, t.end)), l())
    });
    return {
      stop: () => {
        f(), d.stop()
      },
      setLoadEvent: t => {
        a && (a = !1, u.push(t), l())
      }
    }
  }(t, e, n, r, i, s, t => {
    c || (a.loadingTime = t, o())
  }), {
    stop: f
  } = Nc(s, t => {
    a.scroll = t
  }), {
    stop: p
  } = Sc(r, s.relative, t => {
    a.cumulativeLayoutShift = t, o()
  }), {
    stop: m,
    getInteractionToNextPaint: g,
    setViewEnd: y
  } = Oc(r, s.relative, i);
  return {
    stop: () => {
      d(), p(), f()
    },
    stopINPTracking: m,
    setLoadEvent: l,
    setViewEnd: t => {
      u = !0, y(t)
    },
    getCommonViewMetrics: () => (a.interactionToNextPaint = g(), a),
    setLoadingTime: t => {
      if (u) return;
      const e = G(s.timeStamp, t ?? j());
      c || d(), c = !0, a.loadingTime = e, o()
    }
  }
}

function Dc(t, e, n) {
  var r, o;
  r = t.relative, o = t => {
    e.firstContentfulPaint = t, e.largestContentfulPaint = {
      value: t
    }, n()
  }, requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      o(G(r, z()))
    })
  })
}
var Pc = 3e5,
  Lc = 3e5;

function Uc(t, e, n, r, o, i, s) {
  const a = new Set;
  let c, u, d = l(ii, Y(), s);

  function l(o, i, s) {
    const c = function (t, e, n, r, o, i = X(), s) {
      const a = N(),
        c = new pt,
        u = {};
      let d, l = 0;
      const f = R(window.location),
        p = go();
      let m = !0,
        g = s?.name;
      const y = s?.service || r.service,
        v = s?.version || r.version,
        b = s?.context,
        S = s?.handlingStack;
      b && p.setContext(b);
      const E = {
        id: a,
        name: g,
        startClocks: i,
        service: y,
        version: v,
        context: b,
        url: s?.url
      };
      t.notify(1, E), t.notify(2, E);
      const {
        throttled: _,
        cancel: w
      } = Xt(F, 3e3, {
        leading: !1
      }), {
        setLoadEvent: T,
        setViewEnd: C,
        stop: A,
        stopINPTracking: k,
        getCommonViewMetrics: I,
        setLoadingTime: O
      } = Mc(t, e, n, r, $, o, i), {
        stop: x,
        initialViewMetrics: M
      } = o === ii ? vc(r, i, T, $) : {
        stop: Yt,
        initialViewMetrics: {}
      };
      o === ci && Dc(i, M, $);
      const {
        stop: D,
        eventCounts: P
      } = function (t, e, n) {
        const {
          stop: r,
          eventCounts: o
        } = Ea({
          lifeCycle: t,
          isChildEvent: t => t.view.id === e,
          onChange: n
        });
        return {
          stop: r,
          eventCounts: o
        }
      }(t, a, $), L = Kt(F, Pc), U = t.subscribe(12, t => {
        t === dn.UNLOADING && F()
      });

      function V() {
        t.notify(3, {
          id: a,
          name: g,
          context: p.getContext(),
          startClocks: i,
          sessionIsActive: m
        })
      }

      function $() {
        V(), _()
      }

      function F() {
        w(), V(), l += 1;
        const e = void 0 === d ? j() : d.timeStamp;
        t.notify(4, {
          customTimings: u,
          documentVersion: l,
          id: a,
          name: g,
          service: y,
          version: v,
          context: p.getContext(),
          loadingType: o,
          location: f,
          handlingStack: S,
          startClocks: i,
          commonViewMetrics: I(),
          initialViewMetrics: M,
          duration: G(i.timeStamp, e),
          isActive: void 0 === d,
          sessionIsActive: m,
          eventCounts: P
        })
      }
      return F(), p.changeObservable.subscribe($), {
        get name() {
          return g
        },
        service: y,
        version: v,
        contextManager: p,
        stopObservable: c,
        end(e = {}) {
          d || (d = e.endClocks ?? X(), m = e.sessionIsActive ?? !0, t.notify(5, {
            endClocks: d
          }), t.notify(6, {
            endClocks: d
          }), zt(L), C(d.relative), A(), U.unsubscribe(), F(), Gt(() => {
            this.stop()
          }, Lc))
        },
        stop() {
          x(), D(), k(), c.notify()
        },
        addTiming(t, e) {
          if (d) return;
          const n = function (t) {
            return t < B
          }(e) ? e : G(i.timeStamp, e);
          u[function (t) {
            const e = t.replace(/[^a-zA-Z0-9-_.@$]/g, "_");
            e !== t && h.warn(`Invalid timing name: ${t}, sanitized to: ${e}`);
            return e
          }(t)] = n, $()
        },
        setLoadingTime: O,
        setViewName(t) {
          g = t, F()
        }
      }
    }(t, e, n, r, o, i, s);
    return a.add(c), c.stopObservable.subscribe(() => {
      a.delete(c)
    }), c
  }
  return t.subscribe(11, () => {
    d = l(ai, void 0, {
      name: d.name,
      service: d.service,
      version: d.version,
      context: d.contextManager.getContext()
    })
  }), t.subscribe(10, () => {
    d.end({
      sessionIsActive: !1
    })
  }), i && (u = function (t) {
    return t.subscribe(({
      oldLocation: t,
      newLocation: e
    }) => {
      var n, r;
      r = e, ((n = t).pathname !== r.pathname || ! function (t) {
        const e = t.substring(1);
        return "" !== e && !!document.getElementById(e)
      }(r.hash) && Vc(r.hash) !== Vc(n.hash)) && (d.end(), d = l(si))
    })
  }(o), c = function (t) {
    const {
      stop: e
    } = _e(window, Ee.PAGE_SHOW, e => {
      e.persisted && t(e)
    }, {
      capture: !0
    });
    return e
  }(t => {
    d.end();
    const e = J(t.timeStamp);
    d = l(ci, e, void 0)
  })), {
    addTiming: (t, e = j()) => {
      d.addTiming(t, e)
    },
    setLoadingTime: t => d.setLoadingTime(t),
    startView: (t, e) => {
      d.end({
        endClocks: e
      }), d = l(si, e, t)
    },
    setViewContext: t => {
      d.contextManager.setContext(t)
    },
    setViewContextProperty: (t, e) => {
      d.contextManager.setContextProperty(t, e)
    },
    setViewName: t => {
      d.setViewName(t)
    },
    getViewContext: () => d.contextManager.getContext(),
    stop: () => {
      u && u.unsubscribe(), c && c(), d.end(), a.forEach(t => t.stop())
    }
  }
}

function Vc(t) {
  const e = t.indexOf("?");
  return e < 0 ? t : t.slice(0, e)
}

function $c(t, e, n, r, o, i, s, a, c) {
  return t.subscribe(4, e => t.notify(13, function (t, e, n) {
    const r = n.getReplayStats(t.id),
      o = t.commonViewMetrics?.cumulativeLayoutShift?.devicePixelRatio,
      i = {
        _dd: {
          document_version: t.documentVersion,
          replay_stats: r,
          cls: o ? {
            device_pixel_ratio: o
          } : void 0,
          configuration: {
            start_session_replay_recording_manually: e.startSessionReplayRecordingManually,
            remote_configuration_id: e.remoteConfigurationId
          }
        },
        date: t.startClocks.timeStamp,
        type: ri.VIEW,
        view: {
          action: {
            count: t.eventCounts.actionCount
          },
          frustration: {
            count: t.eventCounts.frustrationCount
          },
          cumulative_layout_shift: t.commonViewMetrics.cumulativeLayoutShift?.value,
          cumulative_layout_shift_time: W(t.commonViewMetrics.cumulativeLayoutShift?.time),
          cumulative_layout_shift_target_selector: t.commonViewMetrics.cumulativeLayoutShift
            ?.targetSelector,
          first_byte: W(t.initialViewMetrics.navigationTimings?.firstByte),
          dom_complete: W(t.initialViewMetrics.navigationTimings?.domComplete),
          dom_content_loaded: W(t.initialViewMetrics.navigationTimings?.domContentLoaded),
          dom_interactive: W(t.initialViewMetrics.navigationTimings?.domInteractive),
          error: {
            count: t.eventCounts.errorCount
          },
          first_contentful_paint: W(t.initialViewMetrics.firstContentfulPaint),
          interaction_to_next_paint: W(t.commonViewMetrics.interactionToNextPaint?.value),
          interaction_to_next_paint_time: W(t.commonViewMetrics.interactionToNextPaint?.time),
          interaction_to_next_paint_target_selector: t.commonViewMetrics
            .interactionToNextPaint?.targetSelector,
          is_active: t.isActive,
          name: t.name,
          largest_contentful_paint: W(t.initialViewMetrics.largestContentfulPaint?.value),
          largest_contentful_paint_target_selector: t.initialViewMetrics
            .largestContentfulPaint?.targetSelector,
          load_event: W(t.initialViewMetrics.navigationTimings?.loadEvent),
          loading_time: ya(W(t.commonViewMetrics.loadingTime)),
          loading_type: t.loadingType,
          long_task: {
            count: t.eventCounts.longTaskCount
          },
          performance: Fc(t.commonViewMetrics, t.initialViewMetrics),
          resource: {
            count: t.eventCounts.resourceCount
          },
          time_spent: W(t.duration)
        },
        display: t.commonViewMetrics.scroll ? {
          scroll: {
            max_depth: t.commonViewMetrics.scroll.maxDepth,
            max_depth_scroll_top: t.commonViewMetrics.scroll.maxDepthScrollTop,
            max_scroll_height: t.commonViewMetrics.scroll.maxScrollHeight,
            max_scroll_height_time: W(t.commonViewMetrics.scroll.maxScrollHeightTime)
          }
        } : void 0,
        privacy: {
          replay_level: e.defaultPrivacyLevel
        },
        device: {
          locale: navigator.language,
          locales: navigator.languages,
          time_zone: ei()
        }
      };
    O(t.customTimings) || (i.view.custom_timings = x(t.customTimings, W));
    return {
      rawRumEvent: i,
      startClocks: t.startClocks,
      duration: t.duration,
      domainContext: {
        location: t.location,
        handlingStack: t.handlingStack
      }
    }
  }(e, n, s))), e.assemble.register(({
    startTime: t,
    eventType: e
  }) => {
    const n = a.findView(t);
    return n ? {
      type: e,
      service: n.service,
      version: n.version,
      context: n.context,
      view: {
        id: n.id,
        name: n.name
      }
    } : Tn
  }), e.assembleTelemetry.register(({
    startTime: t
  }) => ({
    view: {
      id: a.findView(t)?.id
    }
  })), Uc(t, r, o, n, i, !n.trackViewsManually, c)
}

function Fc({
  cumulativeLayoutShift: t,
  interactionToNextPaint: e
}, {
  firstContentfulPaint: n,
  largestContentfulPaint: r
}) {
  return {
    cls: t && {
      score: t.value,
      timestamp: W(t.time),
      target_selector: t.targetSelector,
      previous_rect: t.previousRect,
      current_rect: t.currentRect
    },
    fcp: n && {
      timestamp: W(n)
    },
    inp: e && {
      duration: W(e.value),
      timestamp: W(e.time),
      target_selector: e.targetSelector,
      sub_parts: e.subParts ? {
        input_delay: W(e.subParts.inputDelay),
        processing_duration: W(e.subParts.processingDuration),
        presentation_delay: W(e.subParts.presentationDelay)
      } : void 0
    },
    lcp: r && {
      timestamp: W(r.value),
      target_selector: r.targetSelector,
      resource_url: r.resourceUrl,
      sub_parts: r.subParts ? {
        load_delay: W(r.subParts.loadDelay),
        load_time: W(r.subParts.loadTime),
        render_delay: W(r.subParts.renderDelay)
      } : void 0
    }
  }
}

function qc(t, e) {
  if (t === e) return !0;
  if (null === t || "object" != typeof t || null === e || "object" != typeof e) return t === e;
  if (Array.isArray(t) && Array.isArray(e)) return t.length === e.length && t.every((t, n) => qc(t,
    e[n]));
  if (Array.isArray(t) || Array.isArray(e)) return !1;
  const n = t,
    r = e,
    o = Object.keys(n),
    i = Object.keys(r);
  return o.length === i.length && o.every(t => i.includes(t) && qc(n[t], r[t]))
}

function Bc(t, n, r) {
  const o = {},
    i = r?.replaceKeys ?? new Set,
    s = r?.appendKeys ?? new Set,
    a = r?.ignoreKeys ?? new Set;
  for (const c of Object.keys(t)) {
    if (a.has(c)) continue;
    const r = t[c],
      u = n[c];
    if (!i.has(c) && e(r) && e(u)) {
      const t = Bc(r, u, {
        replaceKeys: Hc(i, c),
        appendKeys: Hc(s, c),
        ignoreKeys: Hc(a, c)
      });
      t && (o[c] = t)
    } else s.has(c) && Array.isArray(r) && Array.isArray(u) ? r.length > u.length && (o[c] = r
      .slice(u.length)) : qc(r, u) || (o[c] = r)
  }
  for (const e of Object.keys(n)) e in t || (o[e] = null);
  return Object.keys(o).length > 0 ? o : void 0
}

function Hc(t, e) {
  const n = new Set;
  for (const r of t) r.startsWith(`${e}.`) && n.add(r.slice(e.length +
  1));
  return n
}

function jc(t, e) {
  const n = Bc(t, e, {
    replaceKeys: new Set(["view.custom_timings", "context", "connectivity", "usr", "device",
      "privacy"
    ]),
    appendKeys: new Set(["_dd.page_states"]),
    ignoreKeys: new Set(["date", "type", "application", "session", "view.id", "view.url",
      "_dd.document_version", "_dd.format_version"
    ])
  });
  if (n) return i(n, {
    type: ri.VIEW_UPDATE,
    date: t.date,
    application: t.application,
    session: t.session,
    view: {
      id: t.view.id,
      url: t.view.url
    },
    _dd: {
      document_version: t._dd.document_version,
      format_version: t._dd.format_version
    }
  })
}

function Gc(t, e, n, r, o) {
  const i = [kt(t, "rum")],
    s = Rt(t, "rum");
  s && i.push(s);
  const a = vn({
    encoder: o(ni.RUM),
    endpoints: i,
    reportError: n
  });
  r.subscribe(() => a.forceFlush("session_expire"));
  const {
    dispatch: c,
    stop: u
  } = function (t, e) {
    let n, r, o = !1,
      i = 0;
    const {
      unsubscribe: s
    } = t.flushObservable.subscribe(() => {
      o = !1, r = n
    });
    return {
      dispatch: s => {
        if (s.type !== ri.VIEW) return void t.add(s);
        if (!e) return void t.upsert(s, s.view.id);
        const a = s.view.id;
        if (!s.view.is_active) return a === n?.view.id && (n = void 0, r = void 0, o = !1, i = 0),
          void t.upsert(s, a);
        if (a !== n?.view.id) return i = 0, t.upsert(s, a), n = s, void(o = !t.isEmpty);
        if (n = s, o) t.upsert(s, a);
        else {
          if (i += 1, i >= 100) return i = 0, t.upsert(s, a), void(o = !t.isEmpty);
          if (r) {
            const e = jc(s, r);
            e && (Ve("rum", e), t.upsert(e, a))
          }
        }
      },
      stop: s
    }
  }(a, t.betaEnableViewUpdates);
  e.subscribe(14, c);
  const d = a.stop.bind(a);
  return a.stop = () => {
    u(), d()
  }, a
}
var Wc = fr;

function Kc() {
  let t = R(zc());
  return new pt(e => {
    const {
      stop: n
    } = function (t) {
      const {
        stop: e
      } = ge(Xc("pushState"), "pushState", ({
        onPostCall: e
      }) => {
        e(t)
      }), {
        stop: n
      } = ge(Xc("replaceState"), "replaceState", ({
        onPostCall: e
      }) => {
        e(t)
      }), {
        stop: r
      } = _e(window, Ee.POP_STATE, t);
      return {
        stop: () => {
          e(), n(), r()
        }
      }
    }(i), {
      stop: r
    } = (o = i, _e(window, Ee.HASH_CHANGE, o));
    var o;

    function i() {
      if (t.href === zc().href) return;
      const n = R(zc());
      e.notify({
        newLocation: n,
        oldLocation: t
      }), t = n
    }
    return () => {
      n(), r()
    }
  })
}

function zc() {
  return p.location
}

function Xc(t) {
  return Object.prototype.hasOwnProperty.call(history, t) ? history : History.prototype
}
var Yc = fr;
var Jc, Qc;

function Zc() {
  0 !== Jc.batchCount && (Dn(Rn.CUSTOMER_DATA_METRIC_NAME, Jc), eu())
}

function tu(t, e) {
  t.sum += e, t.min = Math.min(t.min, e), t.max = Math.max(t.max, e)
}

function eu() {
  Jc = {
    batchCount: 0,
    batchBytesCount: {
      min: 1 / 0,
      max: 0,
      sum: 0
    },
    batchMessagesCount: {
      min: 1 / 0,
      max: 0,
      sum: 0
    }
  }
}
var nu = fr;

function ru(t, e = 500) {
  const n = cr({
    expireDelay: nu,
    maxEntries: 4e3
  });
  let r;
  ys("visibility-state") && performance.getEntriesByType("visibility-state").forEach(t => {
    i("hidden" === t.name ? "hidden" : "active", t.startTime)
  }), i(iu(), z());
  const {
    stop: o
  } = we(window, [Ee.PAGE_SHOW, Ee.FOCUS, Ee.BLUR, Ee.VISIBILITY_CHANGE, Ee.RESUME, Ee.FREEZE, Ee
    .PAGE_HIDE
  ], t => {
    i(function (t) {
      if (t.type === Ee.FREEZE) return "frozen";
      if (t.type === Ee.PAGE_HIDE) return t.persisted ? "frozen" : "terminated";
      return iu()
    }(t), t.timeStamp)
  }, {
    capture: !0
  });

  function i(t, e = z()) {
    t !== r && (r = t, n.closeActive(e), n.add({
      state: r,
      startTime: e
    }, e))
  }

  function s(t, e, r) {
    return n.findAll(e, r).some(e => e.state === t)
  }
  return t.register(({
    startTime: t,
    duration: r = 0,
    eventType: o
  }) => o === ri.VIEW ? {
    type: o,
    _dd: {
      page_states: ou(n.findAll(t, r), t, e)
    }
  } : o === ri.ACTION || o === ri.ERROR ? {
    type: o,
    view: {
      in_foreground: s("active", t, 0)
    }
  } : Cn), {
    wasInPageStateDuringPeriod: s,
    addPageState: i,
    stop: () => {
      o(), n.stop()
    }
  }
}

function ou(t, e, n) {
  if (0 !== t.length) return t.slice(-n).reverse().map(({
    state: t,
    startTime: n
  }) => ({
    state: t,
    start: W(G(e, n))
  }))
}

function iu() {
  return "hidden" === document.visibilityState ? "hidden" : document.hasFocus() ? "active" :
    "passive"
}

function su(t, e) {
  const n = _a(t);

  function r(n) {
    (function (t) {
      return !e.wasInPageStateDuringPeriod("frozen", t.startClocks.relative, t.duration)
    })(n) && t.notify(13, au(n))
  }
  return {
    addOperationStepVital: function (e, n, r, o) {
      const {
        operationKey: i,
        context: s,
        description: a,
        handlingStack: c
      } = r || {}, u = {
        name: e,
        type: mi.OPERATION_STEP,
        operationKey: i,
        failureReason: o,
        stepType: n,
        startClocks: X(),
        context: Oe(s),
        description: a,
        handlingStack: c
      };
      t.notify(13, au(u))
    },
    addDurationVital: r,
    startDurationVital: function (e, r = {}, o = X()) {
      const {
        id: i
      } = n.start(r.vitalKey ?? e, o, {
        name: e,
        ...r
      });
      t.notify(17, {
        id: i,
        name: e,
        startClocks: o,
        ...r
      })
    },
    stopDurationVital: function (t, e = {}, o = X()) {
      const i = n.stop(e.vitalKey ?? t, o, e);
      i && r({
        type: mi.DURATION,
        ...i
      })
    }
  }
}

function au(t) {
  const {
    startClocks: e,
    type: n,
    name: r,
    description: o,
    context: i,
    handlingStack: s
  } = t, a = {
    id: (t.type === mi.DURATION ? t.id : void 0) ?? N(),
    type: n,
    name: r,
    description: o,
    ...n === mi.DURATION ? {
      duration: W(t.duration)
    } : {
      step_type: t.stepType,
      operation_key: t.operationKey,
      failure_reason: t.failureReason
    }
  };
  return {
    rawRumEvent: {
      date: e.timeStamp,
      vital: a,
      type: ri.VITAL,
      context: i
    },
    startClocks: e,
    duration: n === mi.DURATION ? t.duration : void 0,
    domainContext: s ? {
      handlingStack: s
    } : {}
  }
}

function cu(t) {
  const e = Sr() ? (t, e) => _e(p.cookieStore, Ee.CHANGE, n => {
    const r = n.changed.find(e => e.name === t) || n.deleted.find(e => e.name === t);
    r && e(r.value)
  }).stop : du;
  return new pt(n => e(t, t => n.notify(t)))
}
var uu = F;

function du(t, e) {
  let n = ot(t);
  const r = Kt(() => {
    const r = ot(t);
    r !== n && (n = r, e(r))
  }, uu);
  return () => {
    zt(r)
  }
}

function lu(t, e = cu("datadog-ci-visibility-test-execution-id")) {
  let n = st("datadog-ci-visibility-test-execution-id") || function () {
    const t = window.Cypress;
    if (!t) return;
    try {
      return t.env("traceId")
    } catch {
      return void h.warn(
        "Failed to read Cypress test execution id via Cypress.env(). Upgrade dd-trace-js to >= 5.88.0 to keep RUM ↔ test correlation working."
        )
    }
  }();
  const r = e.subscribe(t => {
    n = t
  });
  return t.register(({
    eventType: t
  }) => "string" != typeof n ? Cn : {
    type: t,
    session: {
      type: "ci_test"
    },
    ci_test: {
      test_execution_id: n
    }
  }), {
    stop: () => {
      r.unsubscribe()
    }
  }
}

function fu(t, e) {
  const n = N(),
    r = W(t.duration),
    o = {
      date: e.timeStamp,
      type: ri.LONG_TASK,
      _dd: {
        discarded: !1
      }
    };
  if ("longtask" === t.entryType) return {
    ...o,
    long_task: {
      id: n,
      entry_type: oi.LONG_TASK,
      duration: r
    }
  };
  const i = Bn(t.scripts.map(t => t.sourceURL).filter(t => !!t));
  return {
    ...o,
    _dd: {
      discarded: !1,
      debug_ids: i
    },
    long_task: {
      id: n,
      entry_type: oi.LONG_ANIMATION_FRAME,
      duration: r,
      blocking_duration: W(t.blockingDuration),
      first_ui_event_timestamp: W(t.firstUIEventTimestamp),
      render_start: W(t.renderStart),
      style_and_layout_start: W(t.styleAndLayoutStart),
      start_time: W(t.startTime),
      scripts: t.scripts.map(t => ({
        duration: W(t.duration),
        pause_duration: W(t.pauseDuration),
        forced_style_and_layout_duration: W(t.forcedStyleAndLayoutDuration),
        start_time: W(t.startTime),
        execution_start: W(t.executionStart),
        source_url: t.sourceURL,
        source_function_name: t.sourceFunctionName,
        source_char_position: t.sourceCharPosition,
        invoker: t.invoker,
        invoker_type: t.invokerType,
        window_attribution: t.windowAttribution
      }))
    }
  }
}

function pu(t) {
  t.register(({
    eventType: t
  }) => Boolean(qo()) ? {
    type: t,
    session: {
      type: "synthetics"
    },
    synthetics: {
      ...qo(),
      injected: Fo()
    }
  } : Cn)
}

function mu(t, e, n) {
  const r = o(t),
    i = n(r);
  return un(e).forEach(([e, n]) => gu(t, r, e.split(/\.|(?=\[\])/), n)), i
}

function gu(e, n, r, o) {
  const [i, ...s] = r;
  if ("[]" !== i) {
    if (yu(e) && yu(n)) return s.length > 0 ? gu(e[i], n[i], s, o) : void
    function (e, n, r, o) {
      if (e[n] === r) return;
      const i = t(r);
      i === o ? e[n] = Oe(r) : "object" !== o || "undefined" !== i && "null" !== i ? "array" !==
        o || "undefined" !== i && "null" !== i || (e[n] = []) : e[n] = {}
    }(e, i, n[i], o)
  } else Array.isArray(e) && Array.isArray(n) && e.forEach((t, e) => gu(t, n[e], s, o))
}

function yu(e) {
  return "object" === t(e)
}
var vu = {
    "view.name": "string",
    "view.url": "string",
    "view.referrer": "string",
    context: "object",
    service: "string",
    version: "string"
  },
  hu = {
    [ri.VIEW]: {
      ...vu,
      "view.performance.lcp.resource_url": "string"
    },
    [ri.ERROR]: {
      ...vu,
      "error.message": "string",
      "error.stack": "string",
      "error.handling_stack": "string",
      "error.resource.url": "string",
      "error.fingerprint": "string",
      "_dd.debug_ids": "array"
    },
    [ri.RESOURCE]: {
      ...vu,
      "resource.url": "string",
      "resource.graphql.variables": "string",
      "resource.request.headers": "object",
      "resource.response.headers": "object",
      "resource.websocket.close_reason": "string"
    },
    [ri.ACTION]: {
      ...vu,
      "action.target.name": "string"
    },
    [ri.LONG_TASK]: {
      ...vu,
      "long_task.scripts[].source_url": "string",
      "long_task.scripts[].invoker": "string",
      "_dd.debug_ids": "array"
    },
    [ri.VITAL]: vu
  };

function bu(t, e, n, r, o) {
  const s = {
    [ri.ERROR]: zr(ri.ERROR, r, o),
    [ri.ACTION]: zr(ri.ACTION, r, o),
    [ri.VITAL]: zr(ri.VITAL, r, o)
  };
  e.subscribe(13, ({
    startClocks: r,
    duration: o,
    rawRumEvent: a,
    domainContext: c
  }) => {
    const u = n.trigger({
      eventType: a.type,
      rawRumEvent: a,
      domainContext: c,
      startTime: r.relative,
      duration: o
    });
    if ("DISCARDED" === u) return;
    const d = i(u, a, {
      ddtags: Le(t).join(",")
    });
    (function (t, e, n, r) {
      if (e) {
        const r = mu(t, hu[t.type], t => e(t, n));
        if (!1 === r && t.type !== ri.VIEW) return !1;
        !1 === r && h.warn("Can't dismiss view events using beforeSend!")
      }
      return !r[t.type]?.isLimitReached()
    })(d, t.beforeSend, c, s) && (O(d.context) && delete d.context, e.notify(14, d))
  })
}
var Su = [ri.ACTION, ri.ERROR, ri.LONG_TASK, ri.RESOURCE, ri.VITAL];

function Eu(t) {
  t.register(({
    domainContext: t,
    rawRumEvent: e
  }) => {
    const n = function (t, e) {
      if ("long_task" === e.type && "long-animation-frame" === e.long_task.entry_type)
      return e.long_task.scripts[0]?.source_url;
      let n;
      "handlingStack" in t && (n = t.handlingStack);
      "error" === e.type && e.error.stack && (n = e.error.stack);
      return Qt({
        stack: n
      }).stack[0]?.url
    }(t, e);
    if (!n) return Cn;
    const r = function (t) {
      return qn(), Vn.get(t)
    }(n);
    return r ? {
      type: e.type,
      service: r.service,
      version: r.version
    } : Cn
  })
}

function _u(t, e, n, r, o, i, s, a, c, u) {
  const d = [],
    l = new Wi;
  l.subscribe(14, t => Ve("rum", t)), e.expireObservable.subscribe(() => l.notify(10)), e
    .renewObservable.subscribe(() => l.notify(11));
  const f = t => {
    l.notify(15, {
      error: {
        message: t,
        source: $e.AGENT,
        startClocks: X()
      }
    }), Nn("Error reported to customer", {
      "error.message": t
    })
  };
  if (sn()) {
    ! function (t) {
      const e = rn();
      t.subscribe(14, t => {
        e.send("rum", t)
      })
    }(l);
    const t = ln().subscribe(t => {
      l.notify(12, t.reason)
    });
    d.push(() => t.unsubscribe())
  } else {
    const n = Gc(t, l, f, e.expireObservable, i),
      r = n.prepareUrgentFlushObservable.subscribe(t => {
        l.notify(12, t)
      });
    d.push(() => r.unsubscribe()), d.push(() => n.stop()),
      function (t, e, n) {
        t.metricsEnabled && (eu(), Qc = !1, e.subscribe(14, () => {
          Qc = !0
        }), n.subscribe(({
          bytesCount: t,
          messagesCount: e
        }) => {
          Qc && (Qc = !1, Jc.batchCount += 1, tu(Jc.batchBytesCount, t), tu(Jc
            .batchMessagesCount, e))
        }), Kt(Zc, 1e4))
      }(a, l, n.flushObservable)
  }
  const {
    stop: m,
    ...g
  } = function (t, e, n, r, o, i, s, a, c) {
    const u = [],
      d = function () {
        const t = ji();
        return new pt(e => {
          const n = new t(ut(t => e.notify(t)));
          return n.observe(document, {
            attributes: !0,
            characterData: !0,
            childList: !0,
            subtree: !0
          }), () => n.disconnect()
        })
      }(),
      l = Kc(),
      {
        observable: f,
        stop: m
      } = function () {
        const t = new pt,
          {
            stop: e
          } = ge(window, "open", () => t.notify());
        return {
          observable: t,
          stop: e
        }
      }();
    u.push(m);
    const {
      assemble: g
    } = e;
    ! function (t, e, n) {
      t.register(({
        eventType: t
      }) => {
        const r = e.source;
        return {
          type: t,
          _dd: {
            format_version: 2,
            drift: tt(),
            configuration: {
              session_sample_rate: T(e.sessionSampleRate, 3),
              session_replay_sample_rate: T(e.sessionReplaySampleRate, 3),
              profiling_sample_rate: T(e.profilingSampleRate, 3),
              trace_sample_rate: T(e.traceSampleRate, 3)
            },
            browser_sdk_version: sn() ? "7.6.0" : void 0,
            sdk_name: n
          },
          application: {
            id: e.applicationId
          },
          date: j(),
          source: r
        }
      })
    }(g, n, a);
    const v = ru(g);
    u.push(() => v.stop());
    const h = function (t) {
      const e = cr({
        expireDelay: Ki
      });
      return t.subscribe(1, t => {
        e.add(function (t) {
          return {
            service: t.service,
            version: t.version,
            context: t.context,
            id: t.id,
            name: t.name,
            startClocks: t.startClocks
          }
        }(t), t.startClocks.relative)
      }), t.subscribe(6, ({
        endClocks: t
      }) => {
        e.closeActive(t.relative)
      }), t.subscribe(3, t => {
        const n = e.find(t.startClocks.relative);
        n && (t.name && (n.name = t.name), t.context && (n.context = t.context), n
          .sessionIsActive = t.sessionIsActive)
      }), t.subscribe(11, () => {
        e.reset()
      }), {
        findView: (t, n) => e.find(t, n),
        stop: () => {
          e.stop()
        }
      }
    }(t);
    u.push(() => h.stop());
    const b = function (t, e, n) {
      const r = cr({
        expireDelay: Wc
      });
      let o;
      t.subscribe(1, ({
        startClocks: t,
        url: e
      }) => {
        const n = p.location.href,
          i = void 0 !== e ? y(e, n).href : n;
        r.add(s({
          url: i,
          referrer: o || document.referrer
        }), t.relative), o = i
      }), t.subscribe(6, ({
        endClocks: t
      }) => {
        r.closeActive(t.relative)
      });
      const i = n.subscribe(({
        newLocation: t
      }) => {
        const e = r.find();
        if (e) {
          const n = z();
          r.closeActive(n), r.add(s({
            url: t.href,
            referrer: e.referrer
          }), n)
        }
      });

      function s({
        url: t,
        referrer: e
      }) {
        return {
          url: t,
          referrer: e
        }
      }
      return e.register(({
        startTime: t,
        eventType: e
      }) => {
        const n = r.find(t);
        return n ? {
          type: e,
          view: {
            url: n.url,
            referrer: n.referrer
          }
        } : Tn
      }), {
        findUrl: t => r.find(t),
        stop: () => {
          i.unsubscribe(), r.stop()
        }
      }
    }(t, g, l);
    u.push(() => b.stop());
    const S = function (t, e, n) {
      const r = cr({
        expireDelay: Yc
      });
      return t.subscribe(1, ({
        startClocks: t
      }) => {
        r.add({}, t.relative)
      }), t.subscribe(6, ({
        endClocks: t
      }) => {
        r.closeActive(t.relative)
      }), e.register(({
        startTime: t,
        eventType: e
      }) => {
        if (!n.trackFeatureFlagsForEvents.concat([ri.VIEW, ri.ERROR]).includes(e)) return Cn;
        const o = r.find(t);
        return !o || O(o) ? Cn : {
          type: e,
          feature_flags: o
        }
      }), {
        addFeatureFlagEvaluation: (t, e) => {
          const n = r.find();
          n && (n[t] = e)
        }
      }
    }(t, g, n);
    (function (t, e, n, r, o) {
      t.register(({
        eventType: t,
        startTime: i
      }) => {
        const s = n.findTrackedSession(i),
          a = o.findView(i);
        if (!s || !a) return Tn;
        let c, u, d;
        return t === ri.VIEW ? (c = !!r.getReplayStats(a.id) || void 0, u = 1 === ea(s, e),
          d = !!a.sessionIsActive && void 0) : c = !!r.isRecording() || void 0, {
          type: t,
          session: {
            id: s.id,
            type: "user",
            has_replay: c,
            sampled_for_replay: u,
            is_active: d
          }
        }
      })
    })(g, n, r, o, h),
    function (t) {
      t.register(({
        eventType: t
      }) => ({
        type: t,
        connectivity: Be()
      }))
    }(g), No(g);
    const E = function (t, e, n, r) {
        const o = Mo();
        return e.storeContextsAcrossPages && So(o, n, 2), t.register(() => {
          const t = o.getContext();
          return r ? {
            context: t
          } : t
        }), o
      }(g, n, "rum", !0),
      _ = function (t, e, n, r) {
        const o = Do();
        return e.storeContextsAcrossPages && So(o, r, 1), t.register(({
          eventType: t,
          startTime: r
        }) => {
          const i = o.getContext(),
            s = n.findTrackedSession(r);
          return s?.anonymousId && !i.anonymous_id && e.trackAnonymousUser && (i.anonymous_id =
            s.anonymousId), O(i) ? Cn : {
            type: t,
            usr: i
          }
        }), o
      }(g, n, r, "rum"),
      w = function (t, e, n) {
        const r = Io();
        return e.storeContextsAcrossPages && So(r, n, 4), t.register(() => {
          const t = r.getContext();
          return O(t) || !t.id ? Cn : {
            account: t
          }
        }), r
      }(g, n, "rum"),
      C = Ya(t, e, d, f, n);
    u.push(C.stop);
    const A = function (t) {
        return {
          addEvent: (e, n, r, o) => {
            Su.includes(n.type) && t.notify(13, {
              startClocks: J(e),
              rawRumEvent: n,
              domainContext: r,
              duration: o
            })
          }
        }
      }(t),
      k = function (t) {
        let e;
        const n = requestAnimationFrame(ut(() => {
            e = Zs()
          })),
          r = Qs().subscribe(t => {
            e = t
          }).unsubscribe;
        return t.register(({
          eventType: t
        }) => ({
          type: t,
          display: e ? {
            viewport: e
          } : void 0
        })), {
          stop: () => {
            r(), n && cancelAnimationFrame(n)
          }
        }
      }(g);
    u.push(k.stop);
    const R = lu(g);
    u.push(R.stop), pu(g), bu(n, t, g, c);
    const {
      addTiming: I,
      setLoadingTime: x,
      startView: N,
      setViewName: M,
      setViewContext: D,
      setViewContextProperty: P,
      getViewContext: L,
      stop: U
    } = $c(t, e, n, d, f, l, o, h, i);
    Eu(g), u.push(U);
    const V = ic(t, n);
    u.push(V.stop);
    const {
      stop: $
    } = function (t, e) {
      const n = gs({
        type: ys("long-animation-frame") ? "long-animation-frame" : "longtask",
        buffered: !0
      }).subscribe(n => {
        for (const r of n) {
          if (!e.trackLongTasks) break;
          const n = J(r.startTime),
            o = fu(r, n);
          t.notify(13, {
            rawRumEvent: o,
            startClocks: n,
            duration: r.duration,
            domainContext: {
              performanceEntry: r
            }
          })
        }
      });
      return {
        stop: () => n.unsubscribe()
      }
    }(t, n);
    u.push($);
    const {
      addError: F
    } = Qa(t, s);
    da(t, n, r, _, w, s);
    const q = su(t, v);
    if (Bt($t.TRACK_WEBSOCKETS) && n.trackResources) {
      const e = pa(t, h, q.addDurationVital);
      u.push(e.stop)
    }
    const B = function (t, e, n, r, o) {
      return {
        get: i => {
          const s = n.findView(i),
            a = o.findUrl(i),
            c = e.findTrackedSession(i);
          if (c && s && a) {
            const e = r.findActionId(i);
            return {
              application_id: t,
              session_id: c.id,
              user_action: e ? {
                id: e
              } : void 0,
              view: {
                id: s.id,
                name: s.name,
                referrer: a.referrer,
                url: a.url
              }
            }
          }
        }
      }
    }(n.applicationId, r, h, C.actionContexts, b);
    return {
      addAction: C.addAction,
      startAction: C.startAction,
      stopAction: C.stopAction,
      startResource: V.startResource,
      stopResource: V.stopResource,
      addEvent: A.addEvent,
      addError: F,
      addTiming: I,
      setLoadingTime: x,
      addFeatureFlagEvaluation: S.addFeatureFlagEvaluation,
      startView: N,
      setViewContext: D,
      setViewContextProperty: P,
      getViewContext: L,
      setViewName: M,
      viewHistory: h,
      sessionManager: r,
      stopSession: () => r.expire(),
      getInternalContext: B.get,
      startDurationVital: q.startDurationVital,
      stopDurationVital: q.stopDurationVital,
      addDurationVital: q.addDurationVital,
      addOperationStepVital: q.addOperationStepVital,
      globalContext: E,
      userContext: _,
      accountContext: w,
      stop: () => u.forEach(t => t())
    }
  }(l, c, t, e, n, o, s, u, f);
  return d.push(m), s.unbuffer(), d.push(() => r.stop()), {
    ...g,
    lifeCycle: l,
    sessionManager: e,
    stopSession: () => e.expire(),
    telemetry: a,
    stop: () => {
      d.forEach(t => t())
    },
    hooks: c
  }
}

function wu(t, e, n) {
  if (t)
    for (const r of t) {
      const t = r[e];
      t && t(n)
    }
}

function Tu({
  ignoreInitIfSyntheticsWillInjectRum: t = !0,
  startDeflateWorker: e
}, n, r) {
  const o = new gt(500, t => {
      Nn("preStartRum buffer data lost", {
        count: t
      })
    }),
    i = Mo();
  vo(i, _o, o);
  const s = Do();
  vo(s, Eo, o);
  const a = Io();
  let c, u, d, l, f, p;
  vo(a, wo, o);
  const g = {
      assemble: _n(),
      assembleTelemetry: _n()
    },
    y = n.observable.subscribe(S),
    v = {};
  let b = !1;

  function S() {
    if (b || !d || !l || !f || !p) return;
    let t;
    if (y.unsubscribe(), l.trackViewsManually) {
      if (!c) return;
      t = c.options
    }
    const e = l.trackViewsManually ? c?.callback : void 0,
      n = r(l, f, u, t, p, g);
    b = !0, o.subscribe(t => {
      t !== e && t(n)
    }), o.unbuffer()
  }

  function E(t, r) {
    const o = sn();
    if (o && (t = function (t) {
        return {
          ...t,
          applicationId: "00000000-aaaa-0000-aaaa-000000000000",
          clientToken: "empty",
          sessionSampleRate: 100,
          defaultPrivacyLevel: t.defaultPrivacyLevel ?? rn()?.getPrivacyLevel()
        }
      }(t)), d = t, l) return void Qn("DD_RUM", t);
    const i = Ui(t, r);
    i && (i.compressIntakeRequests && !o && e && (u = e(i, "Datadog RUM", Yt), !u) || (l = i, n
      .tryToInit(i.trackingConsent), n.onGrantedOnce(() => {
        const {
          assembleTelemetry: e
        } = g;
        ! function (t, e) {
          t.register(() => e.isGranted() ? Cn : Tn)
        }(e, n), p = xn(kn.RUM, i, e), m ? h.warn(
          "The RUM SDK is not supported in a web or service worker environment.") : (sn() ?
          function () {
            let t = {
              id: N(),
              isReplayForced: !1,
              anonymousId: void 0,
              createdAt: j()
            };
            return Promise.resolve({
              findSession: () => t,
              findTrackedSession: () => t,
              renewObservable: new pt,
              expireObservable: new pt,
              expire: Yt,
              updateSessionState: e => {
                t = {
                  ...t,
                  ...e
                }
              }
            })
          }() : Wr(i, n)).then(n => {
          n && (f = n, function (t, e, n) {
            t.register(({
              startTime: t
            }) => {
              const r = e.findTrackedSession(t);
              return r ? {
                session: {
                  id: r.id
                },
                anonymous_id: r.anonymousId,
                ...n
              } : Cn
            })
          }(e, f, {
            application: {
              id: i.applicationId
            }
          }), function (t) {
            On().notify({
              rawEvent: {
                type: Sn,
                configuration: t
              }
            })
          }(Hi(t)), S())
        }).catch(lt)
      })))
  }
  return {
    init(e, n, r) {
      var o;
      if (e) {
        if (qt(e.enableExperimentalFeatures), o = e.allowUntrustedEvents, !0 !== Se && (Se = o ?? !
            1), d = e, !t || !Fo())
          if (wu(e.plugins, "onInit", {
              initConfiguration: e,
              publicApi: n
            }), Mi(e)) {
            const t = {
              user: s,
              context: i
            };
            if (e.remoteConfigurationId || e.remoteConfiguration?.sync)(async function (t, e) {
              let n;
              const r = Oi(),
                o = await Ni(t);
              return o.ok ? (r.increment("fetch", "success"), n = Ii(t, o.value, e, r)) : (r
                .increment("fetch", "failure"), h.error(o.error)), Dn(Rn
                .REMOTE_CONFIGURATION_METRIC_NAME, {
                  metrics: r.get()
                }), n
            })(e, t).then(t => {
              t && E(t, r)
            }).catch(lt);
            else {
              const n = Di(e, t);
              n && E(n, r)
            }
          } else E(e, r)
      } else h.error("Missing configuration")
    },
    get initConfiguration() {
      return d
    },
    getInternalContext: Yt,
    stopSession: Yt,
    addTiming(t, e = j()) {
      o.notify(n => n.addTiming(t, e))
    },
    setLoadingTime: t => {
      o.notify(e => e.setLoadingTime(t))
    },
    startView(t, e = X()) {
      const n = n => {
        n.startView(t, e)
      };
      o.notify(n), c || (c = {
        options: t,
        callback: n
      }, S())
    },
    setViewName(t) {
      o.notify(e => e.setViewName(t))
    },
    setViewContext(t) {
      o.notify(e => e.setViewContext(t))
    },
    setViewContextProperty(t, e) {
      o.notify(n => n.setViewContextProperty(t, e))
    },
    getViewContext: () => v,
    globalContext: i,
    userContext: s,
    accountContext: a,
    addAction(t) {
      o.notify(e => e.addAction(t))
    },
    startAction(t, e) {
      const n = X();
      o.notify(r => r.startAction(t, e, n))
    },
    stopAction(t, e) {
      const n = X();
      o.notify(r => r.stopAction(t, e, n))
    },
    startResource(t, e) {
      const n = X();
      o.notify(r => r.startResource(t, e, n))
    },
    stopResource(t, e) {
      const n = X();
      o.notify(r => r.stopResource(t, e, n))
    },
    addError(t) {
      o.notify(e => e.addError(t))
    },
    addFeatureFlagEvaluation(t, e) {
      o.notify(n => n.addFeatureFlagEvaluation(t, e))
    },
    startDurationVital(t, e) {
      const n = X();
      o.notify(r => r.startDurationVital(t, e, n))
    },
    stopDurationVital(t, e) {
      const n = X();
      o.notify(r => r.stopDurationVital(t, e, n))
    },
    addDurationVital(t) {
      o.notify(e => e.addDurationVital(t))
    },
    addOperationStepVital: (t, e, n, r) => {
      o.notify(o => o.addOperationStepVital(Oe(t), e, Oe(n), Oe(r)))
    }
  }
}

function Cu(t, e, n = {}) {
  const r = function (t) {
      const e = new pt;

      function n() {
        return t === yt.GRANTED
      }
      return {
        tryToInit(e) {
          t || (t = e)
        },
        onGrantedOnce(t) {
          if (n()) t();
          else {
            const r = e.subscribe(() => {
              n() && (t(), r.unsubscribe())
            })
          }
        },
        update(n) {
          t = n, e.notify()
        },
        isGranted: n,
        observable: e
      }
    }(),
    i = function () {
      const t = new gt(500, t => {
          Nn("Early data collection dropped data on unbuffer", {
            count: t
          })
        }),
        e = [];

      function n(n, r) {
        e.push(r.subscribe(e => {
          t.notify({
            type: n,
            data: e
          })
        }))
      }
      return n(0, Yn()), n(1, io()), n(2, Qr()), n(3, fo(Object.values(s))), {
        observable: t,
        stop: () => e.forEach(t => t.unsubscribe())
      }
    }();
  let a = Tu(n, r, (r, o, s, c, u, d) => {
    const l = s && n.createDeflateEncoder ? t => n.createDeflateEncoder(s, t) : pn,
      f = _u(r, o, t, e, c, l, i.observable, u, d, n.sdkName);
    return t.onRumStart(f.lifeCycle, r, o, f.viewHistory, s, f.telemetry), e.onRumStart(f
      .lifeCycle, f.hooks, r, o, f.viewHistory, l), a = function (t, e) {
      return {
        ...t,
        init: t => {
          Qn("DD_RUM", t)
        },
        getInternalContext: e.getInternalContext,
        stopSession: e.stopSession,
        getViewContext: e.getViewContext,
        globalContext: e.globalContext,
        userContext: e.userContext,
        accountContext: e.accountContext
      }
    }(a, f), wu(r.plugins, "onRumStart", {
      addEvent: f.addEvent,
      addError: f.addError
    }), f
  });
  const c = () => a,
    u = (t, e) => {
      const n = fe("vital");
      dt(() => {
        Pn({
          feature: "add-operation-step-vital",
          action_type: "start"
        }), a.addOperationStepVital(t, "start", {
          ...e,
          handlingStack: n
        })
      })
    },
    l = ut((t, e) => {
      Pn({
        feature: "add-operation-step-vital",
        action_type: "succeed"
      }), a.addOperationStepVital(t, "end", e)
    }),
    f = ut((t, e, n) => {
      Pn({
        feature: "add-operation-step-vital",
        action_type: "fail"
      }), a.addOperationStepVital(t, "end", n, e)
    }),
    p = function (t) {
      const e = {
        version: "7.6.0",
        onReady(t) {
          t()
        },
        ...t
      };
      return Object.defineProperty(e, "_setDebug", {
        get: () => d,
        enumerable: !1
      }), e
    }({
      init: t => {
        const e = (new Error).stack;
        dt(() => a.init(t, p, e))
      },
      setTrackingConsent: ut(t => {
        r.update(t), Pn({
          feature: "set-tracking-consent",
          tracking_consent: t
        })
      }),
      setViewName: ut(t => {
        a.setViewName(t), Pn({
          feature: "set-view-name"
        })
      }),
      setViewContext: ut(t => {
        a.setViewContext(t), Pn({
          feature: "set-view-context"
        })
      }),
      setViewContextProperty: ut((t, e) => {
        a.setViewContextProperty(t, e), Pn({
          feature: "set-view-context-property"
        })
      }),
      getViewContext: ut(() => (Pn({
        feature: "set-view-context-property"
      }), a.getViewContext())),
      getInternalContext: ut(t => a.getInternalContext(t)),
      getInitConfiguration: ut(() => o(a.initConfiguration)),
      addAction: (t, e) => {
        const n = fe("action");
        dt(() => {
          a.addAction({
            name: Oe(t),
            context: Oe(e),
            startClocks: X(),
            type: di,
            handlingStack: n
          }), Pn({
            feature: "add-action"
          })
        })
      },
      startAction: ut((t, e) => {
        Pn({
          feature: "start-action"
        }), a.startAction(Oe(t), {
          type: Oe(e?.type),
          context: Oe(e?.context),
          actionKey: e?.actionKey
        })
      }),
      stopAction: ut((t, e) => {
        Pn({
          feature: "stop-action"
        }), a.stopAction(Oe(t), {
          type: Oe(e?.type),
          context: Oe(e?.context),
          actionKey: e?.actionKey
        })
      }),
      startResource: ut((t, e) => {
        Pn({
          feature: "start-resource"
        }), a.startResource(Oe(t), {
          type: Oe(e?.type),
          method: Oe(e?.method),
          context: Oe(e?.context),
          resourceKey: e?.resourceKey
        })
      }),
      stopResource: ut((t, e) => {
        Pn({
          feature: "stop-resource"
        }), a.stopResource(Oe(t), {
          type: Oe(e?.type),
          statusCode: e?.statusCode,
          size: e?.size,
          context: Oe(e?.context),
          resourceKey: e?.resourceKey
        })
      }),
      addError: (t, e) => {
        const n = fe("error");
        dt(() => {
          a.addError({
            error: t,
            handlingStack: n,
            context: Oe(e),
            startClocks: X()
          }), Pn({
            feature: "add-error"
          })
        })
      },
      addTiming: ut((t, e) => {
        a.addTiming(Oe(t), e)
      }),
      setViewLoadingTime: ut(() => {
        const t = j();
        a.setLoadingTime(t), Pn({
          feature: "addViewLoadingTime"
        })
      }),
      setGlobalContext: yo(c, _o, Co, "set-global-context"),
      getGlobalContext: yo(c, _o, To, "get-global-context"),
      setGlobalContextProperty: yo(c, _o, Ao, "set-global-context-property"),
      removeGlobalContextProperty: yo(c, _o, ko, "remove-global-context-property"),
      clearGlobalContext: yo(c, _o, Ro, "clear-global-context"),
      setUser: yo(c, Eo, Co, "set-user"),
      getUser: yo(c, Eo, To, "get-user"),
      setUserProperty: yo(c, Eo, Ao, "set-user-property"),
      removeUserProperty: yo(c, Eo, ko, "remove-user-property"),
      clearUser: yo(c, Eo, Ro, "clear-user"),
      setAccount: yo(c, wo, Co, "set-account"),
      getAccount: yo(c, wo, To, "get-account"),
      setAccountProperty: yo(c, wo, Ao, "set-account-property"),
      removeAccountProperty: yo(c, wo, ko, "remove-account-property"),
      clearAccount: yo(c, wo, Ro, "clear-account"),
      startView: t => {
        const e = fe("view");
        dt(() => {
          const n = "object" == typeof t ? t : {
            name: t
          };
          a.startView({
            ...n,
            handlingStack: e
          }), Pn({
            feature: "start-view"
          })
        })
      },
      stopSession: ut(() => {
        a.stopSession(), Pn({
          feature: "stop-session"
        })
      }),
      addFeatureFlagEvaluation: ut((t, e) => {
        a.addFeatureFlagEvaluation(Oe(t), Oe(e)), Pn({
          feature: "add-feature-flag-evaluation"
        })
      }),
      getSessionReplayLink: ut(() => t.getSessionReplayLink()),
      startSessionReplayRecording: ut(e => {
        t.start(e), Pn({
          feature: "start-session-replay-recording",
          force: e?.force
        })
      }),
      stopSessionReplayRecording: ut(() => t.stop()),
      addDurationVital: (t, e) => {
        const n = fe("vital");
        dt(() => {
          Pn({
            feature: "add-duration-vital"
          }), a.addDurationVital({
            id: N(),
            name: Oe(t),
            type: mi.DURATION,
            startClocks: Q(e.startTime),
            duration: e.duration,
            context: Oe(e?.context),
            description: Oe(e?.description),
            handlingStack: n
          })
        })
      },
      startDurationVital: (t, e) => {
        const n = fe("vital");
        dt(() => {
          Pn({
            feature: "start-duration-vital"
          }), a.startDurationVital(Oe(t), {
            vitalKey: e?.vitalKey,
            context: Oe(e?.context),
            description: Oe(e?.description),
            handlingStack: n
          })
        })
      },
      stopDurationVital: ut((t, e) => {
        Pn({
          feature: "stop-duration-vital"
        }), a.stopDurationVital(Oe(t), {
          vitalKey: e?.vitalKey,
          context: Oe(e?.context),
          description: Oe(e?.description)
        })
      }),
      startOperation: u,
      succeedOperation: l,
      failOperation: f,
      startFeatureOperation: u,
      succeedFeatureOperation: l,
      failFeatureOperation: f,
      DEFAULT_TRACKED_RESOURCE_HEADERS: Li
    });
  return p
}
export {
  Le as $, ni as A, h as At, Mn as B, us as C, K as Ct, ri as D, G as Dt, ji as E, Y as Et, lr as F,
  nn as G, Cn as H, cr as I, rn as J, on as K, Jn as L, Yr as M, p as Mt, fr as N, oi as O, j as Ot,
  ur as P, Ve as Q, Rn as R, cs as S, F as St, Gi as T, X as Tt, fn as U, Dn as V, un as W, He as X,
  Qe as Y, $e as Z, Us as _, bt as _t, Qs as a, ge as at, ls as b, ut as bt, qs as c, Yt as ct,
  Bs as d, Gt as dt, Re as et, Gs as f, It as ft, Ls as g, Tt as gt, Ps as h, wt as ht, Zs as i,
  we as it, co as j, y as jt, mi as k, b as kt, Hs as l, Xt as lt, Vs as m, Ct as mt, ta as n,
  Ee as nt, Ys as o, be as ot, js as p, kt as pt, sn as q, ea as r, _e as rt, Js as s, fe as st,
  Cu as t, ke as tt, zs as u, Wt as ut, ms as v, pt as vt, is as w, tt as wt, as as x, lt as xt,
  ds as y, dt as yt, Nn as z
};
