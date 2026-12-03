function e(e) {
  return "object" == typeof e && null !== e && ("name" in e && "AbortError" === e.name ||
    "message" in e && String(e.message).includes("FetchRequestCanceledException"))
}
var s = e => {
    if (e instanceof Error) return e;
    if ("object" == typeof e && null !== e) {
      try {
        const s = Object.prototype.toString.call(e);
        if ("[object Error]" === s || "[object DOMException]" === s) {
          const s = new Error(e.message, e.cause ? {
            cause: e.cause
          } : {});
          return e.stack && (s.stack = e.stack), e.cause && !s.cause && (s.cause = e.cause), e
            .name && (s.name = e.name), s
        }
      } catch {}
      try {
        return new Error(JSON.stringify(e))
      } catch {}
    }
    return new Error(e)
  },
  t = (() => {
    class e extends Error {}
    return e
  })(),
  r = class e extends t {
    constructor(s, t, r, a, n) {
      super(`${e.makeMessage(s,t,r)}`), this.status = s, this.headers = a, this.requestID =
        a?.get("request-id"), this.workspaceID = a?.get("anthropic-workspace-id"), this.error = t,
        this.type = n ?? null
    }
    static makeMessage(e, s, t) {
      const r = s?.message ? "string" == typeof s.message ? s.message : JSON.stringify(s
        .message) : s ? JSON.stringify(s) : t;
      return e && r ? `${e} ${r}` : e ? `${e} status code (no body)` : r ||
        "(no status code or body)"
    }
    static generate(t, r, a, c) {
      if (!t || !c) return new n({
        message: a,
        cause: s(r)
      });
      const o = r,
        w = o?.error?.type;
      return 400 === t ? new u(t, o, a, c, w) : 401 === t ? new i(t, o, a, c, w) : 403 === t ?
        new d(t, o, a, c, w) : 404 === t ? new l(t, o, a, c, w) : 409 === t ? new g(t, o, a, c,
        w) : 422 === t ? new m(t, o, a, c, w) : 429 === t ? new p(t, o, a, c, w) : t >= 500 ?
        new x(t, o, a, c, w) : new e(t, o, a, c, w)
    }
  },
  a = class extends r {
    constructor({
      message: e
    } = {}) {
      super(void 0, void 0, e || "Request was aborted.", void 0)
    }
  },
  n = class extends r {
    constructor({
      message: e,
      cause: s
    }) {
      super(void 0, void 0, e || "Connection error.", void 0), s && (this.cause = s)
    }
  },
  c = class extends n {
    constructor({
      message: e
    } = {}) {
      super({
        message: e ?? "Request timed out."
      })
    }
  },
  o = class extends t {
    constructor(e, {
      cause: s
    } = {}) {
      super(e ?? "Retryable error."), void 0 !== s && (this.cause = s)
    }
  },
  u = class extends r {},
  i = class extends r {},
  d = class extends r {},
  l = class extends r {},
  g = class extends r {},
  m = class extends r {},
  p = class extends r {},
  x = class extends r {};
export {
  t as a, g as c, d, p as f, e as g, s as h, a as i, x as l, m, c as n, i as o, o as p, r, u as s,
  n as t, l as u
};
