import {
  a as e,
  f as t,
  i as n,
  n as r,
  o as a,
  s as l,
  t as i
} from "./constants-CpkHHLjZ.js";
! function () {
  const e = document.createElement("link").relList;
  if (!(e && e.supports && e.supports("modulepreload"))) {
    for (const e of document.querySelectorAll('link[rel="modulepreload"]')) t(e);
    new MutationObserver(e => {
      for (const n of e)
        if ("childList" === n.type)
          for (const e of n.addedNodes) "LINK" === e.tagName && "modulepreload" === e.rel && t(
            e)
    }).observe(document, {
      childList: !0,
      subtree: !0
    })
  }

  function t(e) {
    if (e.ep) return;
    e.ep = !0;
    const t = function (e) {
      const t = {};
      return e.integrity && (t.integrity = e.integrity), e.referrerPolicy && (t.referrerPolicy = e
          .referrerPolicy), "use-credentials" === e.crossOrigin ? t.credentials = "include" :
        "anonymous" === e.crossOrigin ? t.credentials = "omit" : t.credentials = "same-origin", t
    }(e);
    fetch(e.href, t)
  }
}(), document.documentElement.setAttribute("data-mode", window.matchMedia(
  "(prefers-color-scheme: dark)").matches ? "dark" : "light");
var o = l(e => {
    function t(e, t) {
      var n = e.length;
      e.push(t);
      e: for (; 0 < n;) {
        var r = n - 1 >>> 1,
          l = e[r];
        if (!(0 < a(l, t))) break e;
        e[r] = t, e[n] = l, n = r
      }
    }

    function n(e) {
      return 0 === e.length ? null : e[0]
    }

    function r(e) {
      if (0 === e.length) return null;
      var t = e[0],
        n = e.pop();
      if (n !== t) {
        e[0] = n;
        e: for (var r = 0, l = e.length, i = l >>> 1; r < i;) {
          var o = 2 * (r + 1) - 1,
            u = e[o],
            s = o + 1,
            c = e[s];
          if (0 > a(u, n)) s < l && 0 > a(c, u) ? (e[r] = c, e[s] = n, r = s) : (e[r] = u, e[
            o] = n, r = o);
          else {
            if (!(s < l && 0 > a(c, n))) break e;
            e[r] = c, e[s] = n, r = s
          }
        }
      }
      return t
    }

    function a(e, t) {
      var n = e.sortIndex - t.sortIndex;
      return 0 !== n ? n : e.id - t.id
    }
    if (e.unstable_now = void 0, "object" == typeof performance && "function" ==
      typeof performance.now) {
      var l = performance;
      e.unstable_now = function () {
        return l.now()
      }
    } else {
      var i = Date,
        o = i.now();
      e.unstable_now = function () {
        return i.now() - o
      }
    }
    var u = [],
      s = [],
      c = 1,
      f = null,
      d = 3,
      h = !1,
      p = !1,
      m = !1,
      g = !1,
      y = "function" == typeof setTimeout ? setTimeout : null,
      b = "function" == typeof clearTimeout ? clearTimeout : null,
      v = "undefined" != typeof setImmediate ? setImmediate : null;

    function k(e) {
      for (var a = n(s); null !== a;) {
        if (null === a.callback) r(s);
        else {
          if (!(a.startTime <= e)) break;
          r(s), a.sortIndex = a.expirationTime, t(u, a)
        }
        a = n(s)
      }
    }

    function w(e) {
      if (m = !1, k(e), !p)
        if (null !== n(u)) p = !0, E || (E = !0, S());
        else {
          var t = n(s);
          null !== t && H(w, t.startTime - e)
        }
    }
    var S, E = !1,
      T = -1,
      P = 5,
      C = -1;

    function N() {
      return !!g || !(e.unstable_now() - C < P)
    }

    function L() {
      if (g = !1, E) {
        var t = e.unstable_now();
        C = t;
        var a = !0;
        try {
          e: {
            p = !1,
            m && (m = !1, b(T), T = -1),
            h = !0;
            var l = d;
            try {
              t: {
                for (k(t), f = n(u); null !== f && !(f.expirationTime > t && N());) {
                  var i = f.callback;
                  if ("function" == typeof i) {
                    f.callback = null, d = f.priorityLevel;
                    var o = i(f.expirationTime <= t);
                    if (t = e.unstable_now(), "function" == typeof o) {
                      f.callback = o, k(t), a = !0;
                      break t
                    }
                    f === n(u) && r(u), k(t)
                  } else r(u);
                  f = n(u)
                }
                if (null !== f) a = !0;
                else {
                  var c = n(s);
                  null !== c && H(w, c.startTime - t), a = !1
                }
              }
              break e
            }
            finally {
              f = null, d = l, h = !1
            }
            a = void 0
          }
        }
        finally {
          a ? S() : E = !1
        }
      }
    }
    if ("function" == typeof v) S = function () {
      v(L)
    };
    else if ("undefined" != typeof MessageChannel) {
      var _ = new MessageChannel,
        x = _.port2;
      _.port1.onmessage = L, S = function () {
        x.postMessage(null)
      }
    } else S = function () {
      y(L, 0)
    };

    function H(t, n) {
      T = y(function () {
        t(e.unstable_now())
      }, n)
    }
    e.unstable_IdlePriority = 5, e.unstable_ImmediatePriority = 1, e.unstable_LowPriority = 4, e
      .unstable_NormalPriority = 3, e.unstable_Profiling = null, e.unstable_UserBlockingPriority =
      2, e.unstable_cancelCallback = function (e) {
        e.callback = null
      }, e.unstable_forceFrameRate = function (e) {
        0 > e || 125 < e || (P = 0 < e ? Math.floor(1e3 / e) : 5)
      }, e.unstable_getCurrentPriorityLevel = function () {
        return d
      }, e.unstable_next = function (e) {
        switch (d) {
          case 1:
          case 2:
          case 3:
            var t = 3;
            break;
          default:
            t = d
        }
        var n = d;
        d = t;
        try {
          return e()
        } finally {
          d = n
        }
      }, e.unstable_requestPaint = function () {
        g = !0
      }, e.unstable_runWithPriority = function (e, t) {
        switch (e) {
          case 1:
          case 2:
          case 3:
          case 4:
          case 5:
            break;
          default:
            e = 3
        }
        var n = d;
        d = e;
        try {
          return t()
        } finally {
          d = n
        }
      }, e.unstable_scheduleCallback = function (r, a, l) {
        var i = e.unstable_now();
        switch ("object" == typeof l && null !== l ? l = "number" == typeof (l = l.delay) && 0 <
          l ? i + l : i : l = i, r) {
          case 1:
            var o = -1;
            break;
          case 2:
            o = 250;
            break;
          case 5:
            o = 1073741823;
            break;
          case 4:
            o = 1e4;
            break;
          default:
            o = 5e3
        }
        return r = {
          id: c++,
          callback: a,
          priorityLevel: r,
          startTime: l,
          expirationTime: o = l + o,
          sortIndex: -1
        }, l > i ? (r.sortIndex = l, t(s, r), null === n(u) && r === n(s) && (m ? (b(T), T = -
          1) : m = !0, H(w, l - i))) : (r.sortIndex = o, t(u, r), p || h || (p = !0, E || (E = !
          0, S()))), r
      }, e.unstable_shouldYield = N, e.unstable_wrapCallback = function (e) {
        var t = d;
        return function () {
          var n = d;
          d = t;
          try {
            return e.apply(this, arguments)
          } finally {
            d = n
          }
        }
      }
  }),
  u = l((e, t) => {
    t.exports = o()
  }),
  s = l(e => {
    var t = a();

    function n(e) {
      var t = "https://react.dev/errors/" + e;
      if (1 < arguments.length) {
        t += "?args[]=" + encodeURIComponent(arguments[1]);
        for (var n = 2; n < arguments.length; n++) t += "&args[]=" + encodeURIComponent(arguments[
          n])
      }
      return "Minified React error #" + e + "; visit " + t +
        " for the full message or use the non-minified dev environment for full errors and additional helpful warnings."
    }

    function r() {}
    var l = {
        d: {
          f: r,
          r: function () {
            throw Error(n(522))
          },
          D: r,
          C: r,
          L: r,
          m: r,
          X: r,
          S: r,
          M: r
        },
        p: 0,
        findDOMNode: null
      },
      i = Symbol.for("react.portal");
    var o = t.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;

    function u(e, t) {
      return "font" === e ? "" : "string" == typeof t ? "use-credentials" === t ? t : "" : void 0
    }
    e.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = l, e.createPortal =
      function (e, t) {
        var r = 2 < arguments.length && void 0 !== arguments[2] ? arguments[2] : null;
        if (!t || 1 !== t.nodeType && 9 !== t.nodeType && 11 !== t.nodeType) throw Error(n(299));
        return function (e, t, n) {
          var r = 3 < arguments.length && void 0 !== arguments[3] ? arguments[3] : null;
          return {
            $$typeof: i,
            key: null == r ? null : "" + r,
            children: e,
            containerInfo: t,
            implementation: n
          }
        }(e, t, null, r)
      }, e.flushSync = function (e) {
        var t = o.T,
          n = l.p;
        try {
          if (o.T = null, l.p = 2, e) return e()
        } finally {
          o.T = t, l.p = n, l.d.f()
        }
      }, e.preconnect = function (e, t) {
        "string" == typeof e && (t ? t = "string" == typeof (t = t.crossOrigin) ?
          "use-credentials" === t ? t : "" : void 0 : t = null, l.d.C(e, t))
      }, e.prefetchDNS = function (e) {
        "string" == typeof e && l.d.D(e)
      }, e.preinit = function (e, t) {
        if ("string" == typeof e && t && "string" == typeof t.as) {
          var n = t.as,
            r = u(n, t.crossOrigin),
            a = "string" == typeof t.integrity ? t.integrity : void 0,
            i = "string" == typeof t.fetchPriority ? t.fetchPriority : void 0;
          "style" === n ? l.d.S(e, "string" == typeof t.precedence ? t.precedence : void 0, {
            crossOrigin: r,
            integrity: a,
            fetchPriority: i
          }) : "script" === n && l.d.X(e, {
            crossOrigin: r,
            integrity: a,
            fetchPriority: i,
            nonce: "string" == typeof t.nonce ? t.nonce : void 0
          })
        }
      }, e.preinitModule = function (e, t) {
        if ("string" == typeof e)
          if ("object" == typeof t && null !== t) {
            if (null == t.as || "script" === t.as) {
              var n = u(t.as, t.crossOrigin);
              l.d.M(e, {
                crossOrigin: n,
                integrity: "string" == typeof t.integrity ? t.integrity : void 0,
                nonce: "string" == typeof t.nonce ? t.nonce : void 0
              })
            }
          } else t ?? l.d.M(e)
      }, e.preload = function (e, t) {
        if ("string" == typeof e && "object" == typeof t && null !== t && "string" == typeof t
          .as) {
          var n = t.as,
            r = u(n, t.crossOrigin);
          l.d.L(e, n, {
            crossOrigin: r,
            integrity: "string" == typeof t.integrity ? t.integrity : void 0,
            nonce: "string" == typeof t.nonce ? t.nonce : void 0,
            type: "string" == typeof t.type ? t.type : void 0,
            fetchPriority: "string" == typeof t.fetchPriority ? t.fetchPriority : void 0,
            referrerPolicy: "string" == typeof t.referrerPolicy ? t.referrerPolicy : void 0,
            imageSrcSet: "string" == typeof t.imageSrcSet ? t.imageSrcSet : void 0,
            imageSizes: "string" == typeof t.imageSizes ? t.imageSizes : void 0,
            media: "string" == typeof t.media ? t.media : void 0
          })
        }
      }, e.preloadModule = function (e, t) {
        if ("string" == typeof e)
          if (t) {
            var n = u(t.as, t.crossOrigin);
            l.d.m(e, {
              as: "string" == typeof t.as && "script" !== t.as ? t.as : void 0,
              crossOrigin: n,
              integrity: "string" == typeof t.integrity ? t.integrity : void 0
            })
          } else l.d.m(e)
      }, e.requestFormReset = function (e) {
        l.d.r(e)
      }, e.unstable_batchedUpdates = function (e, t) {
        return e(t)
      }, e.useFormState = function (e, t, n) {
        return o.H.useFormState(e, t, n)
      }, e.useFormStatus = function () {
        return o.H.useHostTransitionStatus()
      }, e.version = "19.2.4"
  }),
  c = l((e, t) => {
    ! function e() {
      if ("undefined" != typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ && "function" ==
        typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE) try {
        __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(e)
      } catch (t) {}
    }(), t.exports = s()
  }),
  f = l(e => {
    var t = u(),
      n = a(),
      r = c();

    function l(e) {
      var t = "https://react.dev/errors/" + e;
      if (1 < arguments.length) {
        t += "?args[]=" + encodeURIComponent(arguments[1]);
        for (var n = 2; n < arguments.length; n++) t += "&args[]=" + encodeURIComponent(arguments[
          n])
      }
      return "Minified React error #" + e + "; visit " + t +
        " for the full message or use the non-minified dev environment for full errors and additional helpful warnings."
    }

    function i(e) {
      var t = e,
        n = e;
      if (e.alternate)
        for (; t.return;) t = t.return;
      else {
        e = t;
        do {
          !!(4098 & (t = e).flags) && (n = t.return), e = t.return
        } while (e)
      }
      return 3 === t.tag ? n : null
    }

    function o(e) {
      if (13 === e.tag) {
        var t = e.memoizedState;
        if (null === t && (null !== (e = e.alternate) && (t = e.memoizedState)), null !== t)
          return t.dehydrated
      }
      return null
    }

    function s(e) {
      if (31 === e.tag) {
        var t = e.memoizedState;
        if (null === t && (null !== (e = e.alternate) && (t = e.memoizedState)), null !== t)
          return t.dehydrated
      }
      return null
    }

    function f(e) {
      if (i(e) !== e) throw Error(l(188))
    }

    function d(e) {
      var t = e.tag;
      if (5 === t || 26 === t || 27 === t || 6 === t) return e;
      for (e = e.child; null !== e;) {
        if (null !== (t = d(e))) return t;
        e = e.sibling
      }
      return null
    }
    var h = Object.assign,
      p = Symbol.for("react.element"),
      m = Symbol.for("react.transitional.element"),
      g = Symbol.for("react.portal"),
      y = Symbol.for("react.fragment"),
      b = Symbol.for("react.strict_mode"),
      v = Symbol.for("react.profiler"),
      k = Symbol.for("react.consumer"),
      w = Symbol.for("react.context"),
      S = Symbol.for("react.forward_ref"),
      E = Symbol.for("react.suspense"),
      T = Symbol.for("react.suspense_list"),
      P = Symbol.for("react.memo"),
      C = Symbol.for("react.lazy"),
      N = Symbol.for("react.activity"),
      L = Symbol.for("react.memo_cache_sentinel"),
      _ = Symbol.iterator;

    function x(e) {
      return null === e || "object" != typeof e ? null : "function" == typeof (e = _ && e[_] || e[
        "@@iterator"]) ? e : null
    }
    var H = Symbol.for("react.client.reference");

    function A(e) {
      if (null == e) return null;
      if ("function" == typeof e) return e.$$typeof === H ? null : e.displayName || e.name ||
      null;
      if ("string" == typeof e) return e;
      switch (e) {
        case y:
          return "Fragment";
        case v:
          return "Profiler";
        case b:
          return "StrictMode";
        case E:
          return "Suspense";
        case T:
          return "SuspenseList";
        case N:
          return "Activity"
      }
      if ("object" == typeof e) switch (e.$$typeof) {
        case g:
          return "Portal";
        case w:
          return e.displayName || "Context";
        case k:
          return (e._context.displayName || "Context") + ".Consumer";
        case S:
          var t = e.render;
          return (e = e.displayName) || (e = "" !== (e = t.displayName || t.name || "") ?
            "ForwardRef(" + e + ")" : "ForwardRef"), e;
        case P:
          return null !== (t = e.displayName || null) ? t : A(e.type) || "Memo";
        case C:
          t = e._payload, e = e._init;
          try {
            return A(e(t))
          } catch (n) {}
      }
      return null
    }
    var O = Array.isArray,
      z = n.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE,
      I = r.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE,
      B = {
        pending: !1,
        data: null,
        method: null,
        action: null
      },
      D = [],
      M = -1;

    function F(e) {
      return {
        current: e
      }
    }

    function R(e) {
      0 > M || (e.current = D[M], D[M] = null, M--)
    }

    function U(e, t) {
      M++, D[M] = e.current, e.current = t
    }
    var j, $, V = F(null),
      G = F(null),
      W = F(null),
      Q = F(null);

    function q(e, t) {
      switch (U(W, t), U(G, e), U(V, null), t.nodeType) {
        case 9:
        case 11:
          e = (e = t.documentElement) && (e = e.namespaceURI) ? bf(e) : 0;
          break;
        default:
          if (e = t.tagName, t = t.namespaceURI) e = vf(t = bf(t), e);
          else switch (e) {
            case "svg":
              e = 1;
              break;
            case "math":
              e = 2;
              break;
            default:
              e = 0
          }
      }
      R(V), U(V, e)
    }

    function K() {
      R(V), R(G), R(W)
    }

    function X(e) {
      null !== e.memoizedState && U(Q, e);
      var t = V.current,
        n = vf(t, e.type);
      t !== n && (U(G, e), U(V, n))
    }

    function Y(e) {
      G.current === e && (R(V), R(G)), Q.current === e && (R(Q), fd._currentValue = B)
    }

    function Z(e) {
      if (void 0 === j) try {
        throw Error()
      } catch (n) {
        var t = n.stack.trim().match(/\n( *(at )?)/);
        j = t && t[1] || "", $ = -1 < n.stack.indexOf("\n    at") ? " (<anonymous>)" : -1 < n
          .stack.indexOf("@") ? "@unknown:0:0" : ""
      }
      return "\n" + j + e + $
    }
    var J = !1;

    function ee(e, t) {
      if (!e || J) return "";
      J = !0;
      var n = Error.prepareStackTrace;
      Error.prepareStackTrace = void 0;
      try {
        var r = {
          DetermineComponentFrameRoot: function () {
            try {
              if (t) {
                var n = function () {
                  throw Error()
                };
                if (Object.defineProperty(n.prototype, "props", {
                    set: function () {
                      throw Error()
                    }
                  }), "object" == typeof Reflect && Reflect.construct) {
                  try {
                    Reflect.construct(n, [])
                  } catch (a) {
                    var r = a
                  }
                  Reflect.construct(e, [], n)
                } else {
                  try {
                    n.call()
                  } catch (l) {
                    r = l
                  }
                  e.call(n.prototype)
                }
              } else {
                try {
                  throw Error()
                } catch (i) {
                  r = i
                }(n = e()) && "function" == typeof n.catch && n.catch(function () {})
              }
            } catch (o) {
              if (o && r && "string" == typeof o.stack) return [o.stack, r.stack]
            }
            return [null, null]
          }
        };
        r.DetermineComponentFrameRoot.displayName = "DetermineComponentFrameRoot";
        var a = Object.getOwnPropertyDescriptor(r.DetermineComponentFrameRoot, "name");
        a && a.configurable && Object.defineProperty(r.DetermineComponentFrameRoot, "name", {
          value: "DetermineComponentFrameRoot"
        });
        var l = r.DetermineComponentFrameRoot(),
          i = l[0],
          o = l[1];
        if (i && o) {
          var u = i.split("\n"),
            s = o.split("\n");
          for (a = r = 0; r < u.length && !u[r].includes("DetermineComponentFrameRoot");) r++;
          for (; a < s.length && !s[a].includes("DetermineComponentFrameRoot");) a++;
          if (r === u.length || a === s.length)
            for (r = u.length - 1, a = s.length - 1; 1 <= r && 0 <= a && u[r] !== s[a];) a--;
          for (; 1 <= r && 0 <= a; r--, a--)
            if (u[r] !== s[a]) {
              if (1 !== r || 1 !== a)
                do {
                  if (r--, 0 > --a || u[r] !== s[a]) {
                    var c = "\n" + u[r].replace(" at new ", " at ");
                    return e.displayName && c.includes("<anonymous>") && (c = c.replace(
                      "<anonymous>", e.displayName)), c
                  }
                } while (1 <= r && 0 <= a);
              break
            }
        }
      } finally {
        J = !1, Error.prepareStackTrace = n
      }
      return (n = e ? e.displayName || e.name : "") ? Z(n) : ""
    }

    function te(e, t) {
      switch (e.tag) {
        case 26:
        case 27:
        case 5:
          return Z(e.type);
        case 16:
          return Z("Lazy");
        case 13:
          return e.child !== t && null !== t ? Z("Suspense Fallback") : Z("Suspense");
        case 19:
          return Z("SuspenseList");
        case 0:
        case 15:
          return ee(e.type, !1);
        case 11:
          return ee(e.type.render, !1);
        case 1:
          return ee(e.type, !0);
        case 31:
          return Z("Activity");
        default:
          return ""
      }
    }

    function ne(e) {
      try {
        var t = "",
          n = null;
        do {
          t += te(e, n), n = e, e = e.return
        } while (e);
        return t
      } catch (r) {
        return "\nError generating stack: " + r.message + "\n" + r.stack
      }
    }
    var re = Object.prototype.hasOwnProperty,
      ae = t.unstable_scheduleCallback,
      le = t.unstable_cancelCallback,
      ie = t.unstable_shouldYield,
      oe = t.unstable_requestPaint,
      ue = t.unstable_now,
      se = t.unstable_getCurrentPriorityLevel,
      ce = t.unstable_ImmediatePriority,
      fe = t.unstable_UserBlockingPriority,
      de = t.unstable_NormalPriority,
      he = t.unstable_LowPriority,
      pe = t.unstable_IdlePriority,
      me = t.log,
      ge = t.unstable_setDisableYieldValue,
      ye = null,
      be = null;

    function ve(e) {
      if ("function" == typeof me && ge(e), be && "function" == typeof be.setStrictMode) try {
        be.setStrictMode(ye, e)
      } catch (t) {}
    }
    var ke = Math.clz32 ? Math.clz32 : function (e) {
        return 0 === (e >>>= 0) ? 32 : 31 - (we(e) / Se | 0) | 0
      },
      we = Math.log,
      Se = Math.LN2;
    var Ee = 256,
      Te = 262144,
      Pe = 4194304;

    function Ce(e) {
      var t = 42 & e;
      if (0 !== t) return t;
      switch (e & -e) {
        case 1:
          return 1;
        case 2:
          return 2;
        case 4:
          return 4;
        case 8:
          return 8;
        case 16:
          return 16;
        case 32:
          return 32;
        case 64:
          return 64;
        case 128:
          return 128;
        case 256:
        case 512:
        case 1024:
        case 2048:
        case 4096:
        case 8192:
        case 16384:
        case 32768:
        case 65536:
        case 131072:
          return 261888 & e;
        case 262144:
        case 524288:
        case 1048576:
        case 2097152:
          return 3932160 & e;
        case 4194304:
        case 8388608:
        case 16777216:
        case 33554432:
          return 62914560 & e;
        case 67108864:
          return 67108864;
        case 134217728:
          return 134217728;
        case 268435456:
          return 268435456;
        case 536870912:
          return 536870912;
        case 1073741824:
          return 0;
        default:
          return e
      }
    }

    function Ne(e, t, n) {
      var r = e.pendingLanes;
      if (0 === r) return 0;
      var a = 0,
        l = e.suspendedLanes,
        i = e.pingedLanes;
      e = e.warmLanes;
      var o = 134217727 & r;
      return 0 !== o ? 0 !== (r = o & ~l) ? a = Ce(r) : 0 !== (i &= o) ? a = Ce(i) : n || 0 !== (
          n = o & ~e) && (a = Ce(n)) : 0 !== (o = r & ~l) ? a = Ce(o) : 0 !== i ? a = Ce(i) : n ||
        0 !== (n = r & ~e) && (a = Ce(n)), 0 === a ? 0 : 0 !== t && t !== a && 0 === (t & l) && ((
          l = a & -a) >= (n = t & -t) || 32 === l && 4194048 & n) ? t : a
    }

    function Le(e, t) {
      return 0 === (e.pendingLanes & ~(e.suspendedLanes & ~e.pingedLanes) & t)
    }

    function _e(e, t) {
      switch (e) {
        case 1:
        case 2:
        case 4:
        case 8:
        case 64:
          return t + 250;
        case 16:
        case 32:
        case 128:
        case 256:
        case 512:
        case 1024:
        case 2048:
        case 4096:
        case 8192:
        case 16384:
        case 32768:
        case 65536:
        case 131072:
        case 262144:
        case 524288:
        case 1048576:
        case 2097152:
          return t + 5e3;
        default:
          return -1
      }
    }

    function xe() {
      var e = Pe;
      return !(62914560 & (Pe <<= 1)) && (Pe = 4194304), e
    }

    function He(e) {
      for (var t = [], n = 0; 31 > n; n++) t.push(e);
      return t
    }

    function Ae(e, t) {
      e.pendingLanes |= t, 268435456 !== t && (e.suspendedLanes = 0, e.pingedLanes = 0, e
        .warmLanes = 0)
    }

    function Oe(e, t, n) {
      e.pendingLanes |= t, e.suspendedLanes &= ~t;
      var r = 31 - ke(t);
      e.entangledLanes |= t, e.entanglements[r] = 1073741824 | e.entanglements[r] | 261930 & n
    }

    function ze(e, t) {
      var n = e.entangledLanes |= t;
      for (e = e.entanglements; n;) {
        var r = 31 - ke(n),
          a = 1 << r;
        a & t | e[r] & t && (e[r] |= t), n &= ~a
      }
    }

    function Ie(e, t) {
      var n = t & -t;
      return 0 !== ((n = 42 & n ? 1 : Be(n)) & (e.suspendedLanes | t)) ? 0 : n
    }

    function Be(e) {
      switch (e) {
        case 2:
          e = 1;
          break;
        case 8:
          e = 4;
          break;
        case 32:
          e = 16;
          break;
        case 256:
        case 512:
        case 1024:
        case 2048:
        case 4096:
        case 8192:
        case 16384:
        case 32768:
        case 65536:
        case 131072:
        case 262144:
        case 524288:
        case 1048576:
        case 2097152:
        case 4194304:
        case 8388608:
        case 16777216:
        case 33554432:
          e = 128;
          break;
        case 268435456:
          e = 134217728;
          break;
        default:
          e = 0
      }
      return e
    }

    function De(e) {
      return 2 < (e &= -e) ? 8 < e ? 134217727 & e ? 32 : 268435456 : 8 : 2
    }

    function Me() {
      var e = I.p;
      return 0 !== e ? e : void 0 === (e = window.event) ? 32 : Pd(e.type)
    }

    function Fe(e, t) {
      var n = I.p;
      try {
        return I.p = e, t()
      } finally {
        I.p = n
      }
    }
    var Re = Math.random().toString(36).slice(2),
      Ue = "__reactFiber$" + Re,
      je = "__reactProps$" + Re,
      $e = "__reactContainer$" + Re,
      Ve = "__reactEvents$" + Re,
      Ge = "__reactListeners$" + Re,
      We = "__reactHandles$" + Re,
      Qe = "__reactResources$" + Re,
      qe = "__reactMarker$" + Re;

    function Ke(e) {
      delete e[Ue], delete e[je], delete e[Ve], delete e[Ge], delete e[We]
    }

    function Xe(e) {
      var t = e[Ue];
      if (t) return t;
      for (var n = e.parentNode; n;) {
        if (t = n[$e] || n[Ue]) {
          if (n = t.alternate, null !== t.child || null !== n && null !== n.child)
            for (e = Df(e); null !== e;) {
              if (n = e[Ue]) return n;
              e = Df(e)
            }
          return t
        }
        n = (e = n).parentNode
      }
      return null
    }

    function Ye(e) {
      if (e = e[Ue] || e[$e]) {
        var t = e.tag;
        if (5 === t || 6 === t || 13 === t || 31 === t || 26 === t || 27 === t || 3 === t)
        return e
      }
      return null
    }

    function Ze(e) {
      var t = e.tag;
      if (5 === t || 26 === t || 27 === t || 6 === t) return e.stateNode;
      throw Error(l(33))
    }

    function Je(e) {
      var t = e[Qe];
      return t || (t = e[Qe] = {
        hoistableStyles: new Map,
        hoistableScripts: new Map
      }), t
    }

    function et(e) {
      e[qe] = !0
    }
    var tt = new Set,
      nt = {};

    function rt(e, t) {
      at(e, t), at(e + "Capture", t)
    }

    function at(e, t) {
      for (nt[e] = t, e = 0; e < t.length; e++) tt.add(t[e])
    }
    var lt = RegExp(
        "^[:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD][:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\-.0-9\\u00B7\\u0300-\\u036F\\u203F-\\u2040]*$"
        ),
      it = {},
      ot = {};

    function ut(e, t, n) {
      if (a = t, re.call(ot, a) || !re.call(it, a) && (lt.test(a) ? ot[a] = !0 : (it[a] = !0, 0)))
        if (null === n) e.removeAttribute(t);
        else {
          switch (typeof n) {
            case "undefined":
            case "function":
            case "symbol":
              return void e.removeAttribute(t);
            case "boolean":
              var r = t.toLowerCase().slice(0, 5);
              if ("data-" !== r && "aria-" !== r) return void e.removeAttribute(t)
          }
          e.setAttribute(t, "" + n)
        } var a
    }

    function st(e, t, n) {
      if (null === n) e.removeAttribute(t);
      else {
        switch (typeof n) {
          case "undefined":
          case "function":
          case "symbol":
          case "boolean":
            return void e.removeAttribute(t)
        }
        e.setAttribute(t, "" + n)
      }
    }

    function ct(e, t, n, r) {
      if (null === r) e.removeAttribute(n);
      else {
        switch (typeof r) {
          case "undefined":
          case "function":
          case "symbol":
          case "boolean":
            return void e.removeAttribute(n)
        }
        e.setAttributeNS(t, n, "" + r)
      }
    }

    function ft(e) {
      switch (typeof e) {
        case "bigint":
        case "boolean":
        case "number":
        case "string":
        case "undefined":
        case "object":
          return e;
        default:
          return ""
      }
    }

    function dt(e) {
      var t = e.type;
      return (e = e.nodeName) && "input" === e.toLowerCase() && ("checkbox" === t || "radio" ===
        t)
    }

    function ht(e) {
      if (!e._valueTracker) {
        var t = dt(e) ? "checked" : "value";
        e._valueTracker = function (e, t, n) {
          var r = Object.getOwnPropertyDescriptor(e.constructor.prototype, t);
          if (!e.hasOwnProperty(t) && void 0 !== r && "function" == typeof r.get &&
            "function" == typeof r.set) {
            var a = r.get,
              l = r.set;
            return Object.defineProperty(e, t, {
              configurable: !0,
              get: function () {
                return a.call(this)
              },
              set: function (e) {
                n = "" + e, l.call(this, e)
              }
            }), Object.defineProperty(e, t, {
              enumerable: r.enumerable
            }), {
              getValue: function () {
                return n
              },
              setValue: function (e) {
                n = "" + e
              },
              stopTracking: function () {
                e._valueTracker = null, delete e[t]
              }
            }
          }
        }(e, t, "" + e[t])
      }
    }

    function pt(e) {
      if (!e) return !1;
      var t = e._valueTracker;
      if (!t) return !0;
      var n = t.getValue(),
        r = "";
      return e && (r = dt(e) ? e.checked ? "true" : "false" : e.value), (e = r) !== n && (t
        .setValue(e), !0)
    }

    function mt(e) {
      if (void 0 === (e = e || ("undefined" != typeof document ? document : void 0))) return null;
      try {
        return e.activeElement || e.body
      } catch (t) {
        return e.body
      }
    }
    var gt = /[\n"\\]/g;

    function yt(e) {
      return e.replace(gt, function (e) {
        return "\\" + e.charCodeAt(0).toString(16) + " "
      })
    }

    function bt(e, t, n, r, a, l, i, o) {
      e.name = "", null != i && "function" != typeof i && "symbol" != typeof i && "boolean" !=
        typeof i ? e.type = i : e.removeAttribute("type"), null != t ? "number" === i ? (0 ===
          t && "" === e.value || e.value != t) && (e.value = "" + ft(t)) : e.value !== "" + ft(
        t) && (e.value = "" + ft(t)) : "submit" !== i && "reset" !== i || e.removeAttribute(
          "value"), null != t ? kt(e, i, ft(t)) : null != n ? kt(e, i, ft(n)) : null != r && e
        .removeAttribute("value"), null == a && null != l && (e.defaultChecked = !!l), null !=
        a && (e.checked = a && "function" != typeof a && "symbol" != typeof a), null != o &&
        "function" != typeof o && "symbol" != typeof o && "boolean" != typeof o ? e.name = "" +
        ft(o) : e.removeAttribute("name")
    }

    function vt(e, t, n, r, a, l, i, o) {
      if (null != l && "function" != typeof l && "symbol" != typeof l && "boolean" != typeof l &&
        (e.type = l), null != t || null != n) {
        if (("submit" === l || "reset" === l) && null == t) return void ht(e);
        n = null != n ? "" + ft(n) : "", t = null != t ? "" + ft(t) : n, o || t === e.value || (e
          .value = t), e.defaultValue = t
      }
      r = "function" != typeof (r = null != r ? r : a) && "symbol" != typeof r && !!r, e.checked =
        o ? e.checked : !!r, e.defaultChecked = !!r, null != i && "function" != typeof i &&
        "symbol" != typeof i && "boolean" != typeof i && (e.name = i), ht(e)
    }

    function kt(e, t, n) {
      "number" === t && mt(e.ownerDocument) === e || e.defaultValue === "" + n || (e
        .defaultValue = "" + n)
    }

    function wt(e, t, n, r) {
      if (e = e.options, t) {
        t = {};
        for (var a = 0; a < n.length; a++) t["$" + n[a]] = !0;
        for (n = 0; n < e.length; n++) a = t.hasOwnProperty("$" + e[n].value), e[n].selected !==
          a && (e[n].selected = a), a && r && (e[n].defaultSelected = !0)
      } else {
        for (n = "" + ft(n), t = null, a = 0; a < e.length; a++) {
          if (e[a].value === n) return e[a].selected = !0, void(r && (e[a].defaultSelected = !0));
          null !== t || e[a].disabled || (t = e[a])
        }
        null !== t && (t.selected = !0)
      }
    }

    function St(e, t, n) {
      null == t || ((t = "" + ft(t)) !== e.value && (e.value = t), null != n) ? e.defaultValue =
        null != n ? "" + ft(n) : "" : e.defaultValue !== t && (e.defaultValue = t)
    }

    function Et(e, t, n, r) {
      if (null == t) {
        if (null != r) {
          if (null != n) throw Error(l(92));
          if (O(r)) {
            if (1 < r.length) throw Error(l(93));
            r = r[0]
          }
          n = r
        }
        n ??= "", t = n
      }
      n = ft(t), e.defaultValue = n, (r = e.textContent) === n && "" !== r && null !== r && (e
        .value = r), ht(e)
    }

    function Tt(e, t) {
      if (t) {
        var n = e.firstChild;
        if (n && n === e.lastChild && 3 === n.nodeType) return void(n.nodeValue = t)
      }
      e.textContent = t
    }
    var Pt = new Set(
      "animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth boxFlex boxFlexGroup boxOrdinalGroup columnCount columns flex flexGrow flexPositive flexShrink flexNegative flexOrder gridArea gridRow gridRowEnd gridRowSpan gridRowStart gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight lineClamp lineHeight opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth MozAnimationIterationCount MozBoxFlex MozBoxFlexGroup MozLineClamp msAnimationIterationCount msFlex msZoom msFlexGrow msFlexNegative msFlexOrder msFlexPositive msFlexShrink msGridColumn msGridColumnSpan msGridRow msGridRowSpan WebkitAnimationIterationCount WebkitBoxFlex WebKitBoxFlexGroup WebkitBoxOrdinalGroup WebkitColumnCount WebkitColumns WebkitFlex WebkitFlexGrow WebkitFlexPositive WebkitFlexShrink WebkitLineClamp"
      .split(" "));

    function Ct(e, t, n) {
      var r = 0 === t.indexOf("--");
      null == n || "boolean" == typeof n || "" === n ? r ? e.setProperty(t, "") : "float" === t ?
        e.cssFloat = "" : e[t] = "" : r ? e.setProperty(t, n) : "number" != typeof n || 0 === n ||
        Pt.has(t) ? "float" === t ? e.cssFloat = n : e[t] = ("" + n).trim() : e[t] = n + "px"
    }

    function Nt(e, t, n) {
      if (null != t && "object" != typeof t) throw Error(l(62));
      if (e = e.style, null != n) {
        for (var r in n) !n.hasOwnProperty(r) || null != t && t.hasOwnProperty(r) || (0 === r
          .indexOf("--") ? e.setProperty(r, "") : "float" === r ? e.cssFloat = "" : e[r] = "");
        for (var a in t) r = t[a], t.hasOwnProperty(a) && n[a] !== r && Ct(e, a, r)
      } else
        for (var i in t) t.hasOwnProperty(i) && Ct(e, i, t[i])
    }

    function Lt(e) {
      if (-1 === e.indexOf("-")) return !1;
      switch (e) {
        case "annotation-xml":
        case "color-profile":
        case "font-face":
        case "font-face-src":
        case "font-face-uri":
        case "font-face-format":
        case "font-face-name":
        case "missing-glyph":
          return !1;
        default:
          return !0
      }
    }
    var _t = new Map([
        ["acceptCharset", "accept-charset"],
        ["htmlFor", "for"],
        ["httpEquiv", "http-equiv"],
        ["crossOrigin", "crossorigin"],
        ["accentHeight", "accent-height"],
        ["alignmentBaseline", "alignment-baseline"],
        ["arabicForm", "arabic-form"],
        ["baselineShift", "baseline-shift"],
        ["capHeight", "cap-height"],
        ["clipPath", "clip-path"],
        ["clipRule", "clip-rule"],
        ["colorInterpolation", "color-interpolation"],
        ["colorInterpolationFilters", "color-interpolation-filters"],
        ["colorProfile", "color-profile"],
        ["colorRendering", "color-rendering"],
        ["dominantBaseline", "dominant-baseline"],
        ["enableBackground", "enable-background"],
        ["fillOpacity", "fill-opacity"],
        ["fillRule", "fill-rule"],
        ["floodColor", "flood-color"],
        ["floodOpacity", "flood-opacity"],
        ["fontFamily", "font-family"],
        ["fontSize", "font-size"],
        ["fontSizeAdjust", "font-size-adjust"],
        ["fontStretch", "font-stretch"],
        ["fontStyle", "font-style"],
        ["fontVariant", "font-variant"],
        ["fontWeight", "font-weight"],
        ["glyphName", "glyph-name"],
        ["glyphOrientationHorizontal", "glyph-orientation-horizontal"],
        ["glyphOrientationVertical", "glyph-orientation-vertical"],
        ["horizAdvX", "horiz-adv-x"],
        ["horizOriginX", "horiz-origin-x"],
        ["imageRendering", "image-rendering"],
        ["letterSpacing", "letter-spacing"],
        ["lightingColor", "lighting-color"],
        ["markerEnd", "marker-end"],
        ["markerMid", "marker-mid"],
        ["markerStart", "marker-start"],
        ["overlinePosition", "overline-position"],
        ["overlineThickness", "overline-thickness"],
        ["paintOrder", "paint-order"],
        ["panose-1", "panose-1"],
        ["pointerEvents", "pointer-events"],
        ["renderingIntent", "rendering-intent"],
        ["shapeRendering", "shape-rendering"],
        ["stopColor", "stop-color"],
        ["stopOpacity", "stop-opacity"],
        ["strikethroughPosition", "strikethrough-position"],
        ["strikethroughThickness", "strikethrough-thickness"],
        ["strokeDasharray", "stroke-dasharray"],
        ["strokeDashoffset", "stroke-dashoffset"],
        ["strokeLinecap", "stroke-linecap"],
        ["strokeLinejoin", "stroke-linejoin"],
        ["strokeMiterlimit", "stroke-miterlimit"],
        ["strokeOpacity", "stroke-opacity"],
        ["strokeWidth", "stroke-width"],
        ["textAnchor", "text-anchor"],
        ["textDecoration", "text-decoration"],
        ["textRendering", "text-rendering"],
        ["transformOrigin", "transform-origin"],
        ["underlinePosition", "underline-position"],
        ["underlineThickness", "underline-thickness"],
        ["unicodeBidi", "unicode-bidi"],
        ["unicodeRange", "unicode-range"],
        ["unitsPerEm", "units-per-em"],
        ["vAlphabetic", "v-alphabetic"],
        ["vHanging", "v-hanging"],
        ["vIdeographic", "v-ideographic"],
        ["vMathematical", "v-mathematical"],
        ["vectorEffect", "vector-effect"],
        ["vertAdvY", "vert-adv-y"],
        ["vertOriginX", "vert-origin-x"],
        ["vertOriginY", "vert-origin-y"],
        ["wordSpacing", "word-spacing"],
        ["writingMode", "writing-mode"],
        ["xmlnsXlink", "xmlns:xlink"],
        ["xHeight", "x-height"]
      ]),
      xt =
      /^[\u0000-\u001F ]*j[\r\n\t]*a[\r\n\t]*v[\r\n\t]*a[\r\n\t]*s[\r\n\t]*c[\r\n\t]*r[\r\n\t]*i[\r\n\t]*p[\r\n\t]*t[\r\n\t]*:/i;

    function Ht(e) {
      return xt.test("" + e) ?
        "javascript:throw new Error('React has blocked a javascript: URL as a security precaution.')" :
        e
    }

    function At() {}
    var Ot = null;

    function zt(e) {
      return (e = e.target || e.srcElement || window).correspondingUseElement && (e = e
        .correspondingUseElement), 3 === e.nodeType ? e.parentNode : e
    }
    var It = null,
      Bt = null;

    function Dt(e) {
      var t = Ye(e);
      if (t && (e = t.stateNode)) {
        var n = e[je] || null;
        e: switch (e = t.stateNode, t.type) {
          case "input":
            if (bt(e, n.value, n.defaultValue, n.defaultValue, n.checked, n.defaultChecked, n
                .type, n.name), t = n.name, "radio" === n.type && null != t) {
              for (n = e; n.parentNode;) n = n.parentNode;
              for (n = n.querySelectorAll('input[name="' + yt("" + t) + '"][type="radio"]'), t =
                0; t < n.length; t++) {
                var r = n[t];
                if (r !== e && r.form === e.form) {
                  var a = r[je] || null;
                  if (!a) throw Error(l(90));
                  bt(r, a.value, a.defaultValue, a.defaultValue, a.checked, a.defaultChecked, a
                    .type, a.name)
                }
              }
              for (t = 0; t < n.length; t++)(r = n[t]).form === e.form && pt(r)
            }
            break e;
          case "textarea":
            St(e, n.value, n.defaultValue);
            break e;
          case "select":
            null != (t = n.value) && wt(e, !!n.multiple, t, !1)
        }
      }
    }
    var Mt = !1;

    function Ft(e, t, n) {
      if (Mt) return e(t, n);
      Mt = !0;
      try {
        return e(t)
      } finally {
        if (Mt = !1, (null !== It || null !== Bt) && (Js(), It && (t = It, e = Bt, Bt = It = null,
            Dt(t), e)))
          for (t = 0; t < e.length; t++) Dt(e[t])
      }
    }

    function Rt(e, t) {
      var n = e.stateNode;
      if (null === n) return null;
      var r = n[je] || null;
      if (null === r) return null;
      n = r[t];
      e: switch (t) {
        case "onClick":
        case "onClickCapture":
        case "onDoubleClick":
        case "onDoubleClickCapture":
        case "onMouseDown":
        case "onMouseDownCapture":
        case "onMouseMove":
        case "onMouseMoveCapture":
        case "onMouseUp":
        case "onMouseUpCapture":
        case "onMouseEnter":
          (r = !r.disabled) || (r = !("button" === (e = e.type) || "input" === e || "select" ===
            e || "textarea" === e)), e = !r;
          break e;
        default:
          e = !1
      }
      if (e) return null;
      if (n && "function" != typeof n) throw Error(l(231, t, typeof n));
      return n
    }
    var Ut = !("undefined" == typeof window || void 0 === window.document || void 0 === window
        .document.createElement),
      jt = !1;
    if (Ut) try {
      var $t = {};
      Object.defineProperty($t, "passive", {
        get: function () {
          jt = !0
        }
      }), window.addEventListener("test", $t, $t), window.removeEventListener("test", $t, $t)
    } catch (Xd) {
      jt = !1
    }
    var Vt = null,
      Gt = null,
      Wt = null;

    function Qt() {
      if (Wt) return Wt;
      var e, t, n = Gt,
        r = n.length,
        a = "value" in Vt ? Vt.value : Vt.textContent,
        l = a.length;
      for (e = 0; e < r && n[e] === a[e]; e++);
      var i = r - e;
      for (t = 1; t <= i && n[r - t] === a[l - t]; t++);
      return Wt = a.slice(e, 1 < t ? 1 - t : void 0)
    }

    function qt(e) {
      var t = e.keyCode;
      return "charCode" in e ? 0 === (e = e.charCode) && 13 === t && (e = 13) : e = t, 10 === e &&
        (e = 13), 32 <= e || 13 === e ? e : 0
    }

    function Kt() {
      return !0
    }

    function Xt() {
      return !1
    }

    function Yt(e) {
      function t(t, n, r, a, l) {
        for (var i in this._reactName = t, this._targetInst = r, this.type = n, this.nativeEvent =
            a, this.target = l, this.currentTarget = null, e) e.hasOwnProperty(i) && (t = e[i],
          this[i] = t ? t(a) : a[i]);
        return this.isDefaultPrevented = (null != a.defaultPrevented ? a.defaultPrevented : !1 ===
          a.returnValue) ? Kt : Xt, this.isPropagationStopped = Xt, this
      }
      return h(t.prototype, {
        preventDefault: function () {
          this.defaultPrevented = !0;
          var e = this.nativeEvent;
          e && (e.preventDefault ? e.preventDefault() : "unknown" != typeof e.returnValue &&
            (e.returnValue = !1), this.isDefaultPrevented = Kt)
        },
        stopPropagation: function () {
          var e = this.nativeEvent;
          e && (e.stopPropagation ? e.stopPropagation() : "unknown" != typeof e
            .cancelBubble && (e.cancelBubble = !0), this.isPropagationStopped = Kt)
        },
        persist: function () {},
        isPersistent: Kt
      }), t
    }
    var Zt, Jt, en, tn = {
        eventPhase: 0,
        bubbles: 0,
        cancelable: 0,
        timeStamp: function (e) {
          return e.timeStamp || Date.now()
        },
        defaultPrevented: 0,
        isTrusted: 0
      },
      nn = Yt(tn),
      rn = h({}, tn, {
        view: 0,
        detail: 0
      }),
      an = Yt(rn),
      ln = h({}, rn, {
        screenX: 0,
        screenY: 0,
        clientX: 0,
        clientY: 0,
        pageX: 0,
        pageY: 0,
        ctrlKey: 0,
        shiftKey: 0,
        altKey: 0,
        metaKey: 0,
        getModifierState: yn,
        button: 0,
        buttons: 0,
        relatedTarget: function (e) {
          return void 0 === e.relatedTarget ? e.fromElement === e.srcElement ? e.toElement : e
            .fromElement : e.relatedTarget
        },
        movementX: function (e) {
          return "movementX" in e ? e.movementX : (e !== en && (en && "mousemove" === e.type ?
            (Zt = e.screenX - en.screenX, Jt = e.screenY - en.screenY) : Jt = Zt = 0, en =
            e), Zt)
        },
        movementY: function (e) {
          return "movementY" in e ? e.movementY : Jt
        }
      }),
      on = Yt(ln),
      un = Yt(h({}, ln, {
        dataTransfer: 0
      })),
      sn = Yt(h({}, rn, {
        relatedTarget: 0
      })),
      cn = Yt(h({}, tn, {
        animationName: 0,
        elapsedTime: 0,
        pseudoElement: 0
      })),
      fn = Yt(h({}, tn, {
        clipboardData: function (e) {
          return "clipboardData" in e ? e.clipboardData : window.clipboardData
        }
      })),
      dn = Yt(h({}, tn, {
        data: 0
      })),
      hn = {
        Esc: "Escape",
        Spacebar: " ",
        Left: "ArrowLeft",
        Up: "ArrowUp",
        Right: "ArrowRight",
        Down: "ArrowDown",
        Del: "Delete",
        Win: "OS",
        Menu: "ContextMenu",
        Apps: "ContextMenu",
        Scroll: "ScrollLock",
        MozPrintableKey: "Unidentified"
      },
      pn = {
        8: "Backspace",
        9: "Tab",
        12: "Clear",
        13: "Enter",
        16: "Shift",
        17: "Control",
        18: "Alt",
        19: "Pause",
        20: "CapsLock",
        27: "Escape",
        32: " ",
        33: "PageUp",
        34: "PageDown",
        35: "End",
        36: "Home",
        37: "ArrowLeft",
        38: "ArrowUp",
        39: "ArrowRight",
        40: "ArrowDown",
        45: "Insert",
        46: "Delete",
        112: "F1",
        113: "F2",
        114: "F3",
        115: "F4",
        116: "F5",
        117: "F6",
        118: "F7",
        119: "F8",
        120: "F9",
        121: "F10",
        122: "F11",
        123: "F12",
        144: "NumLock",
        145: "ScrollLock",
        224: "Meta"
      },
      mn = {
        Alt: "altKey",
        Control: "ctrlKey",
        Meta: "metaKey",
        Shift: "shiftKey"
      };

    function gn(e) {
      var t = this.nativeEvent;
      return t.getModifierState ? t.getModifierState(e) : !!(e = mn[e]) && !!t[e]
    }

    function yn() {
      return gn
    }
    var bn = Yt(h({}, rn, {
        key: function (e) {
          if (e.key) {
            var t = hn[e.key] || e.key;
            if ("Unidentified" !== t) return t
          }
          return "keypress" === e.type ? 13 === (e = qt(e)) ? "Enter" : String.fromCharCode(
              e) : "keydown" === e.type || "keyup" === e.type ? pn[e.keyCode] ||
            "Unidentified" : ""
        },
        code: 0,
        location: 0,
        ctrlKey: 0,
        shiftKey: 0,
        altKey: 0,
        metaKey: 0,
        repeat: 0,
        locale: 0,
        getModifierState: yn,
        charCode: function (e) {
          return "keypress" === e.type ? qt(e) : 0
        },
        keyCode: function (e) {
          return "keydown" === e.type || "keyup" === e.type ? e.keyCode : 0
        },
        which: function (e) {
          return "keypress" === e.type ? qt(e) : "keydown" === e.type || "keyup" === e
            .type ? e.keyCode : 0
        }
      })),
      vn = Yt(h({}, ln, {
        pointerId: 0,
        width: 0,
        height: 0,
        pressure: 0,
        tangentialPressure: 0,
        tiltX: 0,
        tiltY: 0,
        twist: 0,
        pointerType: 0,
        isPrimary: 0
      })),
      kn = Yt(h({}, rn, {
        touches: 0,
        targetTouches: 0,
        changedTouches: 0,
        altKey: 0,
        metaKey: 0,
        ctrlKey: 0,
        shiftKey: 0,
        getModifierState: yn
      })),
      wn = Yt(h({}, tn, {
        propertyName: 0,
        elapsedTime: 0,
        pseudoElement: 0
      })),
      Sn = Yt(h({}, ln, {
        deltaX: function (e) {
          return "deltaX" in e ? e.deltaX : "wheelDeltaX" in e ? -e.wheelDeltaX : 0
        },
        deltaY: function (e) {
          return "deltaY" in e ? e.deltaY : "wheelDeltaY" in e ? -e.wheelDeltaY :
            "wheelDelta" in e ? -e.wheelDelta : 0
        },
        deltaZ: 0,
        deltaMode: 0
      })),
      En = Yt(h({}, tn, {
        newState: 0,
        oldState: 0
      })),
      Tn = [9, 13, 27, 32],
      Pn = Ut && "CompositionEvent" in window,
      Cn = null;
    Ut && "documentMode" in document && (Cn = document.documentMode);
    var Nn = Ut && "TextEvent" in window && !Cn,
      Ln = Ut && (!Pn || Cn && 8 < Cn && 11 >= Cn),
      _n = String.fromCharCode(32),
      xn = !1;

    function Hn(e, t) {
      switch (e) {
        case "keyup":
          return -1 !== Tn.indexOf(t.keyCode);
        case "keydown":
          return 229 !== t.keyCode;
        case "keypress":
        case "mousedown":
        case "focusout":
          return !0;
        default:
          return !1
      }
    }

    function An(e) {
      return "object" == typeof (e = e.detail) && "data" in e ? e.data : null
    }
    var On = !1;
    var zn = {
      color: !0,
      date: !0,
      datetime: !0,
      "datetime-local": !0,
      email: !0,
      month: !0,
      number: !0,
      password: !0,
      range: !0,
      search: !0,
      tel: !0,
      text: !0,
      time: !0,
      url: !0,
      week: !0
    };

    function In(e) {
      var t = e && e.nodeName && e.nodeName.toLowerCase();
      return "input" === t ? !!zn[e.type] : "textarea" === t
    }

    function Bn(e, t, n, r) {
      It ? Bt ? Bt.push(r) : Bt = [r] : It = r, 0 < (t = rf(t, "onChange")).length && (n = new nn(
        "onChange", "change", null, n, r), e.push({
        event: n,
        listeners: t
      }))
    }
    var Dn = null,
      Mn = null;

    function Fn(e) {
      Kc(e, 0)
    }

    function Rn(e) {
      if (pt(Ze(e))) return e
    }

    function Un(e, t) {
      if ("change" === e) return t
    }
    var jn = !1;
    if (Ut) {
      var $n;
      if (Ut) {
        var Vn = "oninput" in document;
        if (!Vn) {
          var Gn = document.createElement("div");
          Gn.setAttribute("oninput", "return;"), Vn = "function" == typeof Gn.oninput
        }
        $n = Vn
      } else $n = !1;
      jn = $n && (!document.documentMode || 9 < document.documentMode)
    }

    function Wn() {
      Dn && (Dn.detachEvent("onpropertychange", Qn), Mn = Dn = null)
    }

    function Qn(e) {
      if ("value" === e.propertyName && Rn(Mn)) {
        var t = [];
        Bn(t, Mn, e, zt(e)), Ft(Fn, t)
      }
    }

    function qn(e, t, n) {
      "focusin" === e ? (Wn(), Mn = n, (Dn = t).attachEvent("onpropertychange", Qn)) :
        "focusout" === e && Wn()
    }

    function Kn(e) {
      if ("selectionchange" === e || "keyup" === e || "keydown" === e) return Rn(Mn)
    }

    function Xn(e, t) {
      if ("click" === e) return Rn(t)
    }

    function Yn(e, t) {
      if ("input" === e || "change" === e) return Rn(t)
    }
    var Zn = "function" == typeof Object.is ? Object.is : function (e, t) {
      return e === t && (0 !== e || 1 / e == 1 / t) || e != e && t != t
    };

    function Jn(e, t) {
      if (Zn(e, t)) return !0;
      if ("object" != typeof e || null === e || "object" != typeof t || null === t) return !1;
      var n = Object.keys(e),
        r = Object.keys(t);
      if (n.length !== r.length) return !1;
      for (r = 0; r < n.length; r++) {
        var a = n[r];
        if (!re.call(t, a) || !Zn(e[a], t[a])) return !1
      }
      return !0
    }

    function er(e) {
      for (; e && e.firstChild;) e = e.firstChild;
      return e
    }

    function tr(e, t) {
      var n, r = er(e);
      for (e = 0; r;) {
        if (3 === r.nodeType) {
          if (n = e + r.textContent.length, e <= t && n >= t) return {
            node: r,
            offset: t - e
          };
          e = n
        }
        e: {
          for (; r;) {
            if (r.nextSibling) {
              r = r.nextSibling;
              break e
            }
            r = r.parentNode
          }
          r = void 0
        }
        r = er(r)
      }
    }

    function nr(e, t) {
      return !(!e || !t) && (e === t || (!e || 3 !== e.nodeType) && (t && 3 === t.nodeType ? nr(e,
        t.parentNode) : "contains" in e ? e.contains(t) : !!e.compareDocumentPosition && !!(
        16 & e.compareDocumentPosition(t))))
    }

    function rr(e) {
      for (var t = mt((e = null != e && null != e.ownerDocument && null != e.ownerDocument
          .defaultView ? e.ownerDocument.defaultView : window).document); t instanceof e
        .HTMLIFrameElement;) {
        try {
          var n = "string" == typeof t.contentWindow.location.href
        } catch (r) {
          n = !1
        }
        if (!n) break;
        t = mt((e = t.contentWindow).document)
      }
      return t
    }

    function ar(e) {
      var t = e && e.nodeName && e.nodeName.toLowerCase();
      return t && ("input" === t && ("text" === e.type || "search" === e.type || "tel" === e
          .type || "url" === e.type || "password" === e.type) || "textarea" === t || "true" ===
        e.contentEditable)
    }
    var lr = Ut && "documentMode" in document && 11 >= document.documentMode,
      ir = null,
      or = null,
      ur = null,
      sr = !1;

    function cr(e, t, n) {
      var r = n.window === n ? n.document : 9 === n.nodeType ? n : n.ownerDocument;
      sr || null == ir || ir !== mt(r) || ("selectionStart" in (r = ir) && ar(r) ? r = {
        start: r.selectionStart,
        end: r.selectionEnd
      } : r = {
        anchorNode: (r = (r.ownerDocument && r.ownerDocument.defaultView || window)
          .getSelection()).anchorNode,
        anchorOffset: r.anchorOffset,
        focusNode: r.focusNode,
        focusOffset: r.focusOffset
      }, ur && Jn(ur, r) || (ur = r, 0 < (r = rf(or, "onSelect")).length && (t = new nn(
        "onSelect", "select", null, t, n), e.push({
        event: t,
        listeners: r
      }), t.target = ir)))
    }

    function fr(e, t) {
      var n = {};
      return n[e.toLowerCase()] = t.toLowerCase(), n["Webkit" + e] = "webkit" + t, n["Moz" + e] =
        "moz" + t, n
    }
    var dr = {
        animationend: fr("Animation", "AnimationEnd"),
        animationiteration: fr("Animation", "AnimationIteration"),
        animationstart: fr("Animation", "AnimationStart"),
        transitionrun: fr("Transition", "TransitionRun"),
        transitionstart: fr("Transition", "TransitionStart"),
        transitioncancel: fr("Transition", "TransitionCancel"),
        transitionend: fr("Transition", "TransitionEnd")
      },
      hr = {},
      pr = {};

    function mr(e) {
      if (hr[e]) return hr[e];
      if (!dr[e]) return e;
      var t, n = dr[e];
      for (t in n)
        if (n.hasOwnProperty(t) && t in pr) return hr[e] = n[t];
      return e
    }
    Ut && (pr = document.createElement("div").style, "AnimationEvent" in window || (delete dr
        .animationend.animation, delete dr.animationiteration.animation, delete dr
        .animationstart.animation), "TransitionEvent" in window || delete dr.transitionend
      .transition);
    var gr = mr("animationend"),
      yr = mr("animationiteration"),
      br = mr("animationstart"),
      vr = mr("transitionrun"),
      kr = mr("transitionstart"),
      wr = mr("transitioncancel"),
      Sr = mr("transitionend"),
      Er = new Map,
      Tr =
      "abort auxClick beforeToggle cancel canPlay canPlayThrough click close contextMenu copy cut drag dragEnd dragEnter dragExit dragLeave dragOver dragStart drop durationChange emptied encrypted ended error gotPointerCapture input invalid keyDown keyPress keyUp load loadedData loadedMetadata loadStart lostPointerCapture mouseDown mouseMove mouseOut mouseOver mouseUp paste pause play playing pointerCancel pointerDown pointerMove pointerOut pointerOver pointerUp progress rateChange reset resize seeked seeking stalled submit suspend timeUpdate touchCancel touchEnd touchStart volumeChange scroll toggle touchMove waiting wheel"
      .split(" ");

    function Pr(e, t) {
      Er.set(e, t), rt(t, [e])
    }
    Tr.push("scrollEnd");
    var Cr = "function" == typeof reportError ? reportError : function (e) {
        if ("object" == typeof window && "function" == typeof window.ErrorEvent) {
          var t = new window.ErrorEvent("error", {
            bubbles: !0,
            cancelable: !0,
            message: "object" == typeof e && null !== e && "string" == typeof e.message ?
              String(e.message) : String(e),
            error: e
          });
          if (!window.dispatchEvent(t)) return
        } else if ("object" == typeof process && "function" == typeof process.emit)
        return void process.emit("uncaughtException", e)
      },
      Nr = [],
      Lr = 0,
      _r = 0;

    function xr() {
      for (var e = Lr, t = _r = Lr = 0; t < e;) {
        var n = Nr[t];
        Nr[t++] = null;
        var r = Nr[t];
        Nr[t++] = null;
        var a = Nr[t];
        Nr[t++] = null;
        var l = Nr[t];
        if (Nr[t++] = null, null !== r && null !== a) {
          var i = r.pending;
          null === i ? a.next = a : (a.next = i.next, i.next = a), r.pending = a
        }
        0 !== l && zr(n, a, l)
      }
    }

    function Hr(e, t, n, r) {
      Nr[Lr++] = e, Nr[Lr++] = t, Nr[Lr++] = n, Nr[Lr++] = r, _r |= r, e.lanes |= r, null !== (e =
        e.alternate) && (e.lanes |= r)
    }

    function Ar(e, t, n, r) {
      return Hr(e, t, n, r), Ir(e)
    }

    function Or(e, t) {
      return Hr(e, null, null, t), Ir(e)
    }

    function zr(e, t, n) {
      e.lanes |= n;
      var r = e.alternate;
      null !== r && (r.lanes |= n);
      for (var a = !1, l = e.return; null !== l;) l.childLanes |= n, null !== (r = l.alternate) &&
        (r.childLanes |= n), 22 === l.tag && (null === (e = l.stateNode) || 1 & e._visibility || (
          a = !0)), e = l, l = l.return;
      return 3 === e.tag ? (l = e.stateNode, a && null !== t && (a = 31 - ke(n), null === (r = (
        e = l.hiddenUpdates)[a]) ? e[a] = [t] : r.push(t), t.lane = 536870912 | n), l) : null
    }

    function Ir(e) {
      if (50 < Vs) throw Vs = 0, Gs = null, Error(l(185));
      for (var t = e.return; null !== t;) t = (e = t).return;
      return 3 === e.tag ? e.stateNode : null
    }
    var Br = {};

    function Dr(e, t, n, r) {
      this.tag = e, this.key = n, this.sibling = this.child = this.return = this.stateNode = this
        .type = this.elementType = null, this.index = 0, this.refCleanup = this.ref = null, this
        .pendingProps = t, this.dependencies = this.memoizedState = this.updateQueue = this
        .memoizedProps = null, this.mode = r, this.subtreeFlags = this.flags = 0, this.deletions =
        null, this.childLanes = this.lanes = 0, this.alternate = null
    }

    function Mr(e, t, n, r) {
      return new Dr(e, t, n, r)
    }

    function Fr(e) {
      return !(!(e = e.prototype) || !e.isReactComponent)
    }

    function Rr(e, t) {
      var n = e.alternate;
      return null === n ? ((n = Mr(e.tag, t, e.key, e.mode)).elementType = e.elementType, n.type =
          e.type, n.stateNode = e.stateNode, n.alternate = e, e.alternate = n) : (n.pendingProps =
          t, n.type = e.type, n.flags = 0, n.subtreeFlags = 0, n.deletions = null), n.flags =
        65011712 & e.flags, n.childLanes = e.childLanes, n.lanes = e.lanes, n.child = e.child, n
        .memoizedProps = e.memoizedProps, n.memoizedState = e.memoizedState, n.updateQueue = e
        .updateQueue, t = e.dependencies, n.dependencies = null === t ? null : {
          lanes: t.lanes,
          firstContext: t.firstContext
        }, n.sibling = e.sibling, n.index = e.index, n.ref = e.ref, n.refCleanup = e.refCleanup, n
    }

    function Ur(e, t) {
      e.flags &= 65011714;
      var n = e.alternate;
      return null === n ? (e.childLanes = 0, e.lanes = t, e.child = null, e.subtreeFlags = 0, e
        .memoizedProps = null, e.memoizedState = null, e.updateQueue = null, e.dependencies =
        null, e.stateNode = null) : (e.childLanes = n.childLanes, e.lanes = n.lanes, e.child = n
        .child, e.subtreeFlags = 0, e.deletions = null, e.memoizedProps = n.memoizedProps, e
        .memoizedState = n.memoizedState, e.updateQueue = n.updateQueue, e.type = n.type, t = n
        .dependencies, e.dependencies = null === t ? null : {
          lanes: t.lanes,
          firstContext: t.firstContext
        }), e
    }

    function jr(e, t, n, r, a, i) {
      var o = 0;
      if (r = e, "function" == typeof e) Fr(e) && (o = 1);
      else if ("string" == typeof e) o = function (e, t, n) {
        if (1 === n || null != t.itemProp) return !1;
        switch (e) {
          case "meta":
          case "title":
            return !0;
          case "style":
            if ("string" != typeof t.precedence || "string" != typeof t.href || "" === t.href)
              break;
            return !0;
          case "link":
            if ("string" != typeof t.rel || "string" != typeof t.href || "" === t.href || t
              .onLoad || t.onError) break;
            return "stylesheet" !== t.rel || (e = t.disabled, "string" == typeof t.precedence &&
              null == e);
          case "script":
            if (t.async && "function" != typeof t.async && "symbol" != typeof t.async && !t
              .onLoad && !t.onError && t.src && "string" == typeof t.src) return !0
        }
        return !1
      }(e, n, V.current) ? 26 : "html" === e || "head" === e || "body" === e ? 27 : 5;
      else e: switch (e) {
        case N:
          return (e = Mr(31, n, t, a)).elementType = N, e.lanes = i, e;
        case y:
          return $r(n.children, a, i, t);
        case b:
          o = 8, a |= 24;
          break;
        case v:
          return (e = Mr(12, n, t, 2 | a)).elementType = v, e.lanes = i, e;
        case E:
          return (e = Mr(13, n, t, a)).elementType = E, e.lanes = i, e;
        case T:
          return (e = Mr(19, n, t, a)).elementType = T, e.lanes = i, e;
        default:
          if ("object" == typeof e && null !== e) switch (e.$$typeof) {
            case w:
              o = 10;
              break e;
            case k:
              o = 9;
              break e;
            case S:
              o = 11;
              break e;
            case P:
              o = 14;
              break e;
            case C:
              o = 16, r = null;
              break e
          }
          o = 29, n = Error(l(130, null === e ? "null" : typeof e, "")), r = null
      }
      return (t = Mr(o, n, t, a)).elementType = e, t.type = r, t.lanes = i, t
    }

    function $r(e, t, n, r) {
      return (e = Mr(7, e, r, t)).lanes = n, e
    }

    function Vr(e, t, n) {
      return (e = Mr(6, e, null, t)).lanes = n, e
    }

    function Gr(e) {
      var t = Mr(18, null, null, 0);
      return t.stateNode = e, t
    }

    function Wr(e, t, n) {
      return (t = Mr(4, null !== e.children ? e.children : [], e.key, t)).lanes = n, t
      .stateNode = {
        containerInfo: e.containerInfo,
        pendingChildren: null,
        implementation: e.implementation
      }, t
    }
    var Qr = new WeakMap;

    function qr(e, t) {
      if ("object" == typeof e && null !== e) {
        var n = Qr.get(e);
        return void 0 !== n ? n : (t = {
          value: e,
          source: t,
          stack: ne(t)
        }, Qr.set(e, t), t)
      }
      return {
        value: e,
        source: t,
        stack: ne(t)
      }
    }
    var Kr = [],
      Xr = 0,
      Yr = null,
      Zr = 0,
      Jr = [],
      ea = 0,
      ta = null,
      na = 1,
      ra = "";

    function aa(e, t) {
      Kr[Xr++] = Zr, Kr[Xr++] = Yr, Yr = e, Zr = t
    }

    function la(e, t, n) {
      Jr[ea++] = na, Jr[ea++] = ra, Jr[ea++] = ta, ta = e;
      var r = na;
      e = ra;
      var a = 32 - ke(r) - 1;
      r &= ~(1 << a), n += 1;
      var l = 32 - ke(t) + a;
      if (30 < l) {
        var i = a - a % 5;
        l = (r & (1 << i) - 1).toString(32), r >>= i, a -= i, na = 1 << 32 - ke(t) + a | n << a |
          r, ra = l + e
      } else na = 1 << l | n << a | r, ra = e
    }

    function ia(e) {
      null !== e.return && (aa(e, 1), la(e, 1, 0))
    }

    function oa(e) {
      for (; e === Yr;) Yr = Kr[--Xr], Kr[Xr] = null, Zr = Kr[--Xr], Kr[Xr] = null;
      for (; e === ta;) ta = Jr[--ea], Jr[ea] = null, ra = Jr[--ea], Jr[ea] = null, na = Jr[--ea],
        Jr[ea] = null
    }

    function ua(e, t) {
      Jr[ea++] = na, Jr[ea++] = ra, Jr[ea++] = ta, na = t.id, ra = t.overflow, ta = e
    }
    var sa = null,
      ca = null,
      fa = !1,
      da = null,
      ha = !1,
      pa = Error(l(519));

    function ma(e) {
      throw wa(qr(Error(l(418, 1 < arguments.length && void 0 !== arguments[1] && arguments[1] ?
        "text" : "HTML", "")), e)), pa
    }

    function ga(e) {
      var t = e.stateNode,
        n = e.type,
        r = e.memoizedProps;
      switch (t[Ue] = e, t[je] = r, n) {
        case "dialog":
          Xc("cancel", t), Xc("close", t);
          break;
        case "iframe":
        case "object":
        case "embed":
          Xc("load", t);
          break;
        case "video":
        case "audio":
          for (n = 0; n < Qc.length; n++) Xc(Qc[n], t);
          break;
        case "source":
          Xc("error", t);
          break;
        case "img":
        case "image":
        case "link":
          Xc("error", t), Xc("load", t);
          break;
        case "details":
          Xc("toggle", t);
          break;
        case "input":
          Xc("invalid", t), vt(t, r.value, r.defaultValue, r.checked, r.defaultChecked, r.type, r
            .name, !0);
          break;
        case "select":
          Xc("invalid", t);
          break;
        case "textarea":
          Xc("invalid", t), Et(t, r.value, r.defaultValue, r.children)
      }
      "string" != typeof (n = r.children) && "number" != typeof n && "bigint" != typeof n || t
        .textContent === "" + n || !0 === r.suppressHydrationWarning || cf(t.textContent, n) ? (
          null != r.popover && (Xc("beforetoggle", t), Xc("toggle", t)), null != r.onScroll && Xc(
            "scroll", t), null != r.onScrollEnd && Xc("scrollend", t), null != r.onClick && (t
            .onclick = At), t = !0) : t = !1, t || ma(e, !0)
    }

    function ya(e) {
      for (sa = e.return; sa;) switch (sa.tag) {
        case 5:
        case 31:
        case 13:
          return void(ha = !1);
        case 27:
        case 3:
          return void(ha = !0);
        default:
          sa = sa.return
      }
    }

    function ba(e) {
      if (e !== sa) return !1;
      if (!fa) return ya(e), fa = !0, !1;
      var t, n = e.tag;
      if ((t = 3 !== n && 27 !== n) && ((t = 5 === n) && (t = !("form" !== (t = e.type) &&
          "button" !== t) || kf(e.type, e.memoizedProps)), t = !t), t && ca && ma(e), ya(e),
        13 === n) {
        if (!(e = null !== (e = e.memoizedState) ? e.dehydrated : null)) throw Error(l(317));
        ca = Bf(e)
      } else if (31 === n) {
        if (!(e = null !== (e = e.memoizedState) ? e.dehydrated : null)) throw Error(l(317));
        ca = Bf(e)
      } else 27 === n ? (n = ca, Nf(e.type) ? (e = If, If = null, ca = e) : ca = n) : ca = sa ?
        zf(e.stateNode.nextSibling) : null;
      return !0
    }

    function va() {
      ca = sa = null, fa = !1
    }

    function ka() {
      var e = da;
      return null !== e && (null === xs ? xs = e : xs.push.apply(xs, e), da = null), e
    }

    function wa(e) {
      null === da ? da = [e] : da.push(e)
    }
    var Sa = F(null),
      Ea = null,
      Ta = null;

    function Pa(e, t, n) {
      U(Sa, t._currentValue), t._currentValue = n
    }

    function Ca(e) {
      e._currentValue = Sa.current, R(Sa)
    }

    function Na(e, t, n) {
      for (; null !== e;) {
        var r = e.alternate;
        if ((e.childLanes & t) !== t ? (e.childLanes |= t, null !== r && (r.childLanes |= t)) :
          null !== r && (r.childLanes & t) !== t && (r.childLanes |= t), e === n) break;
        e = e.return
      }
    }

    function La(e, t, n, r) {
      var a = e.child;
      for (null !== a && (a.return = e); null !== a;) {
        var i = a.dependencies;
        if (null !== i) {
          var o = a.child;
          i = i.firstContext;
          e: for (; null !== i;) {
            var u = i;
            i = a;
            for (var s = 0; s < t.length; s++)
              if (u.context === t[s]) {
                i.lanes |= n, null !== (u = i.alternate) && (u.lanes |= n), Na(i.return, n, e),
                  r || (o = null);
                break e
              } i = u.next
          }
        } else if (18 === a.tag) {
          if (null === (o = a.return)) throw Error(l(341));
          o.lanes |= n, null !== (i = o.alternate) && (i.lanes |= n), Na(o, n, e), o = null
        } else o = a.child;
        if (null !== o) o.return = a;
        else
          for (o = a; null !== o;) {
            if (o === e) {
              o = null;
              break
            }
            if (null !== (a = o.sibling)) {
              a.return = o.return, o = a;
              break
            }
            o = o.return
          }
        a = o
      }
    }

    function _a(e, t, n, r) {
      e = null;
      for (var a = t, i = !1; null !== a;) {
        if (!i)
          if (524288 & a.flags) i = !0;
          else if (262144 & a.flags) break;
        if (10 === a.tag) {
          var o = a.alternate;
          if (null === o) throw Error(l(387));
          if (null !== (o = o.memoizedProps)) {
            var u = a.type;
            Zn(a.pendingProps.value, o.value) || (null !== e ? e.push(u) : e = [u])
          }
        } else if (a === Q.current) {
          if (null === (o = a.alternate)) throw Error(l(387));
          o.memoizedState.memoizedState !== a.memoizedState.memoizedState && (null !== e ? e.push(
            fd) : e = [fd])
        }
        a = a.return
      }
      null !== e && La(t, e, n, r), t.flags |= 262144
    }

    function xa(e) {
      for (e = e.firstContext; null !== e;) {
        if (!Zn(e.context._currentValue, e.memoizedValue)) return !0;
        e = e.next
      }
      return !1
    }

    function Ha(e) {
      Ea = e, Ta = null, null !== (e = e.dependencies) && (e.firstContext = null)
    }

    function Aa(e) {
      return za(Ea, e)
    }

    function Oa(e, t) {
      return null === Ea && Ha(e), za(e, t)
    }

    function za(e, t) {
      var n = t._currentValue;
      if (t = {
          context: t,
          memoizedValue: n,
          next: null
        }, null === Ta) {
        if (null === e) throw Error(l(308));
        Ta = t, e.dependencies = {
          lanes: 0,
          firstContext: t
        }, e.flags |= 524288
      } else Ta = Ta.next = t;
      return n
    }
    var Ia = "undefined" != typeof AbortController ? AbortController : function () {
        var e = [],
          t = this.signal = {
            aborted: !1,
            addEventListener: function (t, n) {
              e.push(n)
            }
          };
        this.abort = function () {
          t.aborted = !0, e.forEach(function (e) {
            return e()
          })
        }
      },
      Ba = t.unstable_scheduleCallback,
      Da = t.unstable_NormalPriority,
      Ma = {
        $$typeof: w,
        Consumer: null,
        Provider: null,
        _currentValue: null,
        _currentValue2: null,
        _threadCount: 0
      };

    function Fa() {
      return {
        controller: new Ia,
        data: new Map,
        refCount: 0
      }
    }

    function Ra(e) {
      e.refCount--, 0 === e.refCount && Ba(Da, function () {
        e.controller.abort()
      })
    }
    var Ua = null,
      ja = 0,
      $a = 0,
      Va = null;

    function Ga() {
      if (0 === --ja && null !== Ua) {
        null !== Va && (Va.status = "fulfilled");
        var e = Ua;
        Ua = null, $a = 0, Va = null;
        for (var t = 0; t < e.length; t++)(0, e[t])()
      }
    }
    var Wa = z.S;
    z.S = function (e, t) {
      Os = ue(), "object" == typeof t && null !== t && "function" == typeof t.then && function (
        e, t) {
        if (null === Ua) {
          var n = Ua = [];
          ja = 0, $a = jc(), Va = {
            status: "pending",
            value: void 0,
            then: function (e) {
              n.push(e)
            }
          }
        }
        ja++, t.then(Ga, Ga)
      }(0, t), null !== Wa && Wa(e, t)
    };
    var Qa = F(null);

    function qa() {
      var e = Qa.current;
      return null !== e ? e : ps.pooledCache
    }

    function Ka(e, t) {
      U(Qa, null === t ? Qa.current : t.pool)
    }

    function Xa() {
      var e = qa();
      return null === e ? null : {
        parent: Ma._currentValue,
        pool: e
      }
    }
    var Ya = Error(l(460)),
      Za = Error(l(474)),
      Ja = Error(l(542)),
      el = {
        then: function () {}
      };

    function tl(e) {
      return "fulfilled" === (e = e.status) || "rejected" === e
    }

    function nl(e, t, n) {
      switch (void 0 === (n = e[n]) ? e.push(t) : n !== t && (t.then(At, At), t = n), t.status) {
        case "fulfilled":
          return t.value;
        case "rejected":
          throw il(e = t.reason), e;
        default:
          if ("string" == typeof t.status) t.then(At, At);
          else {
            if (null !== (e = ps) && 100 < e.shellSuspendCounter) throw Error(l(482));
            (e = t).status = "pending", e.then(function (e) {
              if ("pending" === t.status) {
                var n = t;
                n.status = "fulfilled", n.value = e
              }
            }, function (e) {
              if ("pending" === t.status) {
                var n = t;
                n.status = "rejected", n.reason = e
              }
            })
          }
          switch (t.status) {
            case "fulfilled":
              return t.value;
            case "rejected":
              throw il(e = t.reason), e
          }
          throw al = t, Ya
      }
    }

    function rl(e) {
      try {
        return (0, e._init)(e._payload)
      } catch (t) {
        if (null !== t && "object" == typeof t && "function" == typeof t.then) throw al = t, Ya;
        throw t
      }
    }
    var al = null;

    function ll() {
      if (null === al) throw Error(l(459));
      var e = al;
      return al = null, e
    }

    function il(e) {
      if (e === Ya || e === Ja) throw Error(l(483))
    }
    var ol = null,
      ul = 0;

    function sl(e) {
      var t = ul;
      return ul += 1, null === ol && (ol = []), nl(ol, e, t)
    }

    function cl(e, t) {
      t = t.props.ref, e.ref = void 0 !== t ? t : null
    }

    function fl(e, t) {
      if (t.$$typeof === p) throw Error(l(525));
      throw e = Object.prototype.toString.call(t), Error(l(31, "[object Object]" === e ?
        "object with keys {" + Object.keys(t).join(", ") + "}" : e))
    }

    function dl(e) {
      function t(t, n) {
        if (e) {
          var r = t.deletions;
          null === r ? (t.deletions = [n], t.flags |= 16) : r.push(n)
        }
      }

      function n(n, r) {
        if (!e) return null;
        for (; null !== r;) t(n, r), r = r.sibling;
        return null
      }

      function r(e) {
        for (var t = new Map; null !== e;) null !== e.key ? t.set(e.key, e) : t.set(e.index, e),
          e = e.sibling;
        return t
      }

      function a(e, t) {
        return (e = Rr(e, t)).index = 0, e.sibling = null, e
      }

      function i(t, n, r) {
        return t.index = r, e ? null !== (r = t.alternate) ? (r = r.index) < n ? (t.flags |=
          67108866, n) : r : (t.flags |= 67108866, n) : (t.flags |= 1048576, n)
      }

      function o(t) {
        return e && null === t.alternate && (t.flags |= 67108866), t
      }

      function u(e, t, n, r) {
        return null === t || 6 !== t.tag ? ((t = Vr(n, e.mode, r)).return = e, t) : ((t = a(t, n))
          .return = e, t)
      }

      function s(e, t, n, r) {
        var l = n.type;
        return l === y ? f(e, t, n.props.children, r, n.key) : null !== t && (t.elementType ===
          l || "object" == typeof l && null !== l && l.$$typeof === C && rl(l) === t.type) ? (
          cl(t = a(t, n.props), n), t.return = e, t) : (cl(t = jr(n.type, n.key, n.props, null,
          e.mode, r), n), t.return = e, t)
      }

      function c(e, t, n, r) {
        return null === t || 4 !== t.tag || t.stateNode.containerInfo !== n.containerInfo || t
          .stateNode.implementation !== n.implementation ? ((t = Wr(n, e.mode, r)).return = e,
          t) : ((t = a(t, n.children || [])).return = e, t)
      }

      function f(e, t, n, r, l) {
        return null === t || 7 !== t.tag ? ((t = $r(n, e.mode, r, l)).return = e, t) : ((t = a(t,
          n)).return = e, t)
      }

      function d(e, t, n) {
        if ("string" == typeof t && "" !== t || "number" == typeof t || "bigint" == typeof t)
          return (t = Vr("" + t, e.mode, n)).return = e, t;
        if ("object" == typeof t && null !== t) {
          switch (t.$$typeof) {
            case m:
              return cl(n = jr(t.type, t.key, t.props, null, e.mode, n), t), n.return = e, n;
            case g:
              return (t = Wr(t, e.mode, n)).return = e, t;
            case C:
              return d(e, t = rl(t), n)
          }
          if (O(t) || x(t)) return (t = $r(t, e.mode, n, null)).return = e, t;
          if ("function" == typeof t.then) return d(e, sl(t), n);
          if (t.$$typeof === w) return d(e, Oa(e, t), n);
          fl(e, t)
        }
        return null
      }

      function h(e, t, n, r) {
        var a = null !== t ? t.key : null;
        if ("string" == typeof n && "" !== n || "number" == typeof n || "bigint" == typeof n)
          return null !== a ? null : u(e, t, "" + n, r);
        if ("object" == typeof n && null !== n) {
          switch (n.$$typeof) {
            case m:
              return n.key === a ? s(e, t, n, r) : null;
            case g:
              return n.key === a ? c(e, t, n, r) : null;
            case C:
              return h(e, t, n = rl(n), r)
          }
          if (O(n) || x(n)) return null !== a ? null : f(e, t, n, r, null);
          if ("function" == typeof n.then) return h(e, t, sl(n), r);
          if (n.$$typeof === w) return h(e, t, Oa(e, n), r);
          fl(e, n)
        }
        return null
      }

      function p(e, t, n, r, a) {
        if ("string" == typeof r && "" !== r || "number" == typeof r || "bigint" == typeof r)
          return u(t, e = e.get(n) || null, "" + r, a);
        if ("object" == typeof r && null !== r) {
          switch (r.$$typeof) {
            case m:
              return s(t, e = e.get(null === r.key ? n : r.key) || null, r, a);
            case g:
              return c(t, e = e.get(null === r.key ? n : r.key) || null, r, a);
            case C:
              return p(e, t, n, r = rl(r), a)
          }
          if (O(r) || x(r)) return f(t, e = e.get(n) || null, r, a, null);
          if ("function" == typeof r.then) return p(e, t, n, sl(r), a);
          if (r.$$typeof === w) return p(e, t, n, Oa(t, r), a);
          fl(t, r)
        }
        return null
      }

      function b(u, s, c, f) {
        if ("object" == typeof c && null !== c && c.type === y && null === c.key && (c = c.props
            .children), "object" == typeof c && null !== c) {
          switch (c.$$typeof) {
            case m:
              e: {
                for (var v = c.key; null !== s;) {
                  if (s.key === v) {
                    if ((v = c.type) === y) {
                      if (7 === s.tag) {
                        n(u, s.sibling), (f = a(s, c.props.children)).return = u, u = f;
                        break e
                      }
                    } else if (s.elementType === v || "object" == typeof v && null !== v && v
                      .$$typeof === C && rl(v) === s.type) {
                      n(u, s.sibling), cl(f = a(s, c.props), c), f.return = u, u = f;
                      break e
                    }
                    n(u, s);
                    break
                  }
                  t(u, s), s = s.sibling
                }
                c.type === y ? ((f = $r(c.props.children, u.mode, f, c.key)).return = u, u =
                f) : (cl(f = jr(c.type, c.key, c.props, null, u.mode, f), c), f.return = u, u =
                  f)
              }
              return o(u);
            case g:
              e: {
                for (v = c.key; null !== s;) {
                  if (s.key === v) {
                    if (4 === s.tag && s.stateNode.containerInfo === c.containerInfo && s
                      .stateNode.implementation === c.implementation) {
                      n(u, s.sibling), (f = a(s, c.children || [])).return = u, u = f;
                      break e
                    }
                    n(u, s);
                    break
                  }
                  t(u, s), s = s.sibling
                }(f = Wr(c, u.mode, f)).return = u,
                u = f
              }
              return o(u);
            case C:
              return b(u, s, c = rl(c), f)
          }
          if (O(c)) return function (a, l, o, u) {
            for (var s = null, c = null, f = l, m = l = 0, g = null; null !== f && m < o
              .length; m++) {
              f.index > m ? (g = f, f = null) : g = f.sibling;
              var y = h(a, f, o[m], u);
              if (null === y) {
                null === f && (f = g);
                break
              }
              e && f && null === y.alternate && t(a, f), l = i(y, l, m), null === c ? s = y :
                c.sibling = y, c = y, f = g
            }
            if (m === o.length) return n(a, f), fa && aa(a, m), s;
            if (null === f) {
              for (; m < o.length; m++) null !== (f = d(a, o[m], u)) && (l = i(f, l, m),
                null === c ? s = f : c.sibling = f, c = f);
              return fa && aa(a, m), s
            }
            for (f = r(f); m < o.length; m++) null !== (g = p(f, a, m, o[m], u)) && (e &&
              null !== g.alternate && f.delete(null === g.key ? m : g.key), l = i(g, l, m),
              null === c ? s = g : c.sibling = g, c = g);
            return e && f.forEach(function (e) {
              return t(a, e)
            }), fa && aa(a, m), s
          }(u, s, c, f);
          if (x(c)) {
            if ("function" != typeof (v = x(c))) throw Error(l(150));
            return function (a, o, u, s) {
              if (null == u) throw Error(l(151));
              for (var c = null, f = null, m = o, g = o = 0, y = null, b = u.next(); null !==
                m && !b.done; g++, b = u.next()) {
                m.index > g ? (y = m, m = null) : y = m.sibling;
                var v = h(a, m, b.value, s);
                if (null === v) {
                  null === m && (m = y);
                  break
                }
                e && m && null === v.alternate && t(a, m), o = i(v, o, g), null === f ? c = v :
                  f.sibling = v, f = v, m = y
              }
              if (b.done) return n(a, m), fa && aa(a, g), c;
              if (null === m) {
                for (; !b.done; g++, b = u.next()) null !== (b = d(a, b.value, s)) && (o = i(b,
                  o, g), null === f ? c = b : f.sibling = b, f = b);
                return fa && aa(a, g), c
              }
              for (m = r(m); !b.done; g++, b = u.next()) null !== (b = p(m, a, g, b.value,
                s)) && (e && null !== b.alternate && m.delete(null === b.key ? g : b.key), o =
                  i(b, o, g), null === f ? c = b : f.sibling = b, f = b);
              return e && m.forEach(function (e) {
                return t(a, e)
              }), fa && aa(a, g), c
            }(u, s, c = v.call(c), f)
          }
          if ("function" == typeof c.then) return b(u, s, sl(c), f);
          if (c.$$typeof === w) return b(u, s, Oa(u, c), f);
          fl(u, c)
        }
        return "string" == typeof c && "" !== c || "number" == typeof c || "bigint" == typeof c ?
          (c = "" + c, null !== s && 6 === s.tag ? (n(u, s.sibling), (f = a(s, c)).return = u, u =
            f) : (n(u, s), (f = Vr(c, u.mode, f)).return = u, u = f), o(u)) : n(u, s)
      }
      return function (e, t, n, r) {
        try {
          ul = 0;
          var a = b(e, t, n, r);
          return ol = null, a
        } catch (i) {
          if (i === Ya || i === Ja) throw i;
          var l = Mr(29, i, null, e.mode);
          return l.lanes = r, l.return = e, l
        }
      }
    }
    var hl = dl(!0),
      pl = dl(!1),
      ml = !1;

    function gl(e) {
      e.updateQueue = {
        baseState: e.memoizedState,
        firstBaseUpdate: null,
        lastBaseUpdate: null,
        shared: {
          pending: null,
          lanes: 0,
          hiddenCallbacks: null
        },
        callbacks: null
      }
    }

    function yl(e, t) {
      e = e.updateQueue, t.updateQueue === e && (t.updateQueue = {
        baseState: e.baseState,
        firstBaseUpdate: e.firstBaseUpdate,
        lastBaseUpdate: e.lastBaseUpdate,
        shared: e.shared,
        callbacks: null
      })
    }

    function bl(e) {
      return {
        lane: e,
        tag: 0,
        payload: null,
        callback: null,
        next: null
      }
    }

    function vl(e, t, n) {
      var r = e.updateQueue;
      if (null === r) return null;
      if (r = r.shared, 2 & hs) {
        var a = r.pending;
        return null === a ? t.next = t : (t.next = a.next, a.next = t), r.pending = t, t = Ir(e),
          zr(e, null, n), t
      }
      return Hr(e, r, t, n), Ir(e)
    }

    function kl(e, t, n) {
      if (null !== (t = t.updateQueue) && (t = t.shared, 4194048 & n)) {
        var r = t.lanes;
        n |= r &= e.pendingLanes, t.lanes = n, ze(e, n)
      }
    }

    function wl(e, t) {
      var n = e.updateQueue,
        r = e.alternate;
      if (null !== r && n === (r = r.updateQueue)) {
        var a = null,
          l = null;
        if (null !== (n = n.firstBaseUpdate)) {
          do {
            var i = {
              lane: n.lane,
              tag: n.tag,
              payload: n.payload,
              callback: null,
              next: null
            };
            null === l ? a = l = i : l = l.next = i, n = n.next
          } while (null !== n);
          null === l ? a = l = t : l = l.next = t
        } else a = l = t;
        return n = {
          baseState: r.baseState,
          firstBaseUpdate: a,
          lastBaseUpdate: l,
          shared: r.shared,
          callbacks: r.callbacks
        }, void(e.updateQueue = n)
      }
      null === (e = n.lastBaseUpdate) ? n.firstBaseUpdate = t : e.next = t, n.lastBaseUpdate = t
    }
    var Sl = !1;

    function El() {
      if (Sl) {
        if (null !== Va) throw Va
      }
    }

    function Tl(e, t, n, r) {
      Sl = !1;
      var a = e.updateQueue;
      ml = !1;
      var l = a.firstBaseUpdate,
        i = a.lastBaseUpdate,
        o = a.shared.pending;
      if (null !== o) {
        a.shared.pending = null;
        var u = o,
          s = u.next;
        u.next = null, null === i ? l = s : i.next = s, i = u;
        var c = e.alternate;
        null !== c && ((o = (c = c.updateQueue).lastBaseUpdate) !== i && (null === o ? c
          .firstBaseUpdate = s : o.next = s, c.lastBaseUpdate = u))
      }
      if (null !== l) {
        var f = a.baseState;
        for (i = 0, c = s = u = null, o = l;;) {
          var d = -536870913 & o.lane,
            p = d !== o.lane;
          if (p ? (gs & d) === d : (r & d) === d) {
            0 !== d && d === $a && (Sl = !0), null !== c && (c = c.next = {
              lane: 0,
              tag: o.tag,
              payload: o.payload,
              callback: null,
              next: null
            });
            e: {
              var m = e,
                g = o;d = t;
              var y = n;
              switch (g.tag) {
                case 1:
                  if ("function" == typeof (m = g.payload)) {
                    f = m.call(y, f, d);
                    break e
                  }
                  f = m;
                  break e;
                case 3:
                  m.flags = -65537 & m.flags | 128;
                case 0:
                  if (null == (d = "function" == typeof (m = g.payload) ? m.call(y, f, d) : m))
                    break e;
                  f = h({}, f, d);
                  break e;
                case 2:
                  ml = !0
              }
            }
            null !== (d = o.callback) && (e.flags |= 64, p && (e.flags |= 8192), null === (p = a
              .callbacks) ? a.callbacks = [d] : p.push(d))
          } else p = {
            lane: d,
            tag: o.tag,
            payload: o.payload,
            callback: o.callback,
            next: null
          }, null === c ? (s = c = p, u = f) : c = c.next = p, i |= d;
          if (null === (o = o.next)) {
            if (null === (o = a.shared.pending)) break;
            o = (p = o).next, p.next = null, a.lastBaseUpdate = p, a.shared.pending = null
          }
        }
        null === c && (u = f), a.baseState = u, a.firstBaseUpdate = s, a.lastBaseUpdate = c,
          null === l && (a.shared.lanes = 0), Ts |= i, e.lanes = i, e.memoizedState = f
      }
    }

    function Pl(e, t) {
      if ("function" != typeof e) throw Error(l(191, e));
      e.call(t)
    }

    function Cl(e, t) {
      var n = e.callbacks;
      if (null !== n)
        for (e.callbacks = null, e = 0; e < n.length; e++) Pl(n[e], t)
    }
    var Nl = F(null),
      Ll = F(0);

    function _l(e, t) {
      U(Ll, e = Ss), U(Nl, t), Ss = e | t.baseLanes
    }

    function xl() {
      U(Ll, Ss), U(Nl, Nl.current)
    }

    function Hl() {
      Ss = Ll.current, R(Nl), R(Ll)
    }
    var Al = F(null),
      Ol = null;

    function zl(e) {
      var t = e.alternate;
      U(Fl, 1 & Fl.current), U(Al, e), null === Ol && (null === t || null !== Nl.current ||
        null !== t.memoizedState) && (Ol = e)
    }

    function Il(e) {
      U(Fl, Fl.current), U(Al, e), null === Ol && (Ol = e)
    }

    function Bl(e) {
      22 === e.tag ? (U(Fl, Fl.current), U(Al, e), null === Ol && (Ol = e)) : Dl()
    }

    function Dl() {
      U(Fl, Fl.current), U(Al, Al.current)
    }

    function Ml(e) {
      R(Al), Ol === e && (Ol = null), R(Fl)
    }
    var Fl = F(0);

    function Rl(e) {
      for (var t = e; null !== t;) {
        if (13 === t.tag) {
          var n = t.memoizedState;
          if (null !== n && (null === (n = n.dehydrated) || Af(n) || Of(n))) return t
        } else if (19 !== t.tag || "forwards" !== t.memoizedProps.revealOrder && "backwards" !== t
          .memoizedProps.revealOrder && "unstable_legacy-backwards" !== t.memoizedProps
          .revealOrder && "together" !== t.memoizedProps.revealOrder) {
          if (null !== t.child) {
            t.child.return = t, t = t.child;
            continue
          }
        } else if (128 & t.flags) return t;
        if (t === e) break;
        for (; null === t.sibling;) {
          if (null === t.return || t.return === e) return null;
          t = t.return
        }
        t.sibling.return = t.return, t = t.sibling
      }
      return null
    }
    var Ul = 0,
      jl = null,
      $l = null,
      Vl = null,
      Gl = !1,
      Wl = !1,
      Ql = !1,
      ql = 0,
      Kl = 0,
      Xl = null,
      Yl = 0;

    function Zl() {
      throw Error(l(321))
    }

    function Jl(e, t) {
      if (null === t) return !1;
      for (var n = 0; n < t.length && n < e.length; n++)
        if (!Zn(e[n], t[n])) return !1;
      return !0
    }

    function ei(e, t, n, r, a, l) {
      return Ul = l, jl = t, t.memoizedState = null, t.updateQueue = null, t.lanes = 0, z.H =
        null === e || null === e.memoizedState ? go : yo, Ql = !1, l = n(r, a), Ql = !1, Wl && (
          l = ni(t, n, r, a)), ti(e), l
    }

    function ti(e) {
      z.H = mo;
      var t = null !== $l && null !== $l.next;
      if (Ul = 0, Vl = $l = jl = null, Gl = !1, Kl = 0, Xl = null, t) throw Error(l(300));
      null === e || Oo || null !== (e = e.dependencies) && xa(e) && (Oo = !0)
    }

    function ni(e, t, n, r) {
      jl = e;
      var a = 0;
      do {
        if (Wl && (Xl = null), Kl = 0, Wl = !1, 25 <= a) throw Error(l(301));
        if (a += 1, Vl = $l = null, null != e.updateQueue) {
          var i = e.updateQueue;
          i.lastEffect = null, i.events = null, i.stores = null, null != i.memoCache && (i
            .memoCache.index = 0)
        }
        z.H = bo, i = t(n, r)
      } while (Wl);
      return i
    }

    function ri() {
      var e = z.H,
        t = e.useState()[0];
      return t = "function" == typeof t.then ? si(t) : t, e = e.useState()[0], (null !== $l ? $l
        .memoizedState : null) !== e && (jl.flags |= 1024), t
    }

    function ai() {
      var e = 0 !== ql;
      return ql = 0, e
    }

    function li(e, t, n) {
      t.updateQueue = e.updateQueue, t.flags &= -2053, e.lanes &= ~n
    }

    function ii(e) {
      if (Gl) {
        for (e = e.memoizedState; null !== e;) {
          var t = e.queue;
          null !== t && (t.pending = null), e = e.next
        }
        Gl = !1
      }
      Ul = 0, Vl = $l = jl = null, Wl = !1, Kl = ql = 0, Xl = null
    }

    function oi() {
      var e = {
        memoizedState: null,
        baseState: null,
        baseQueue: null,
        queue: null,
        next: null
      };
      return null === Vl ? jl.memoizedState = Vl = e : Vl = Vl.next = e, Vl
    }

    function ui() {
      if (null === $l) {
        var e = jl.alternate;
        e = null !== e ? e.memoizedState : null
      } else e = $l.next;
      var t = null === Vl ? jl.memoizedState : Vl.next;
      if (null !== t) Vl = t, $l = e;
      else {
        if (null === e) {
          if (null === jl.alternate) throw Error(l(467));
          throw Error(l(310))
        }
        e = {
          memoizedState: ($l = e).memoizedState,
          baseState: $l.baseState,
          baseQueue: $l.baseQueue,
          queue: $l.queue,
          next: null
        }, null === Vl ? jl.memoizedState = Vl = e : Vl = Vl.next = e
      }
      return Vl
    }

    function si(e) {
      var t = Kl;
      return Kl += 1, null === Xl && (Xl = []), e = nl(Xl, e, t), t = jl, null === (null === Vl ?
        t.memoizedState : Vl.next) && (t = t.alternate, z.H = null === t || null === t
        .memoizedState ? go : yo), e
    }

    function ci(e) {
      if (null !== e && "object" == typeof e) {
        if ("function" == typeof e.then) return si(e);
        if (e.$$typeof === w) return Aa(e)
      }
      throw Error(l(438, String(e)))
    }

    function fi(e) {
      var t = null,
        n = jl.updateQueue;
      if (null !== n && (t = n.memoCache), null == t) {
        var r = jl.alternate;
        null !== r && (null !== (r = r.updateQueue) && (null != (r = r.memoCache) && (t = {
          data: r.data.map(function (e) {
            return e.slice()
          }),
          index: 0
        })))
      }
      if (t ??= {
          data: [],
          index: 0
        }, null === n && (n = {
          lastEffect: null,
          events: null,
          stores: null,
          memoCache: null
        }, jl.updateQueue = n), n.memoCache = t, void 0 === (n = t.data[t.index]))
        for (n = t.data[t.index] = Array(e), r = 0; r < e; r++) n[r] = L;
      return t.index++, n
    }

    function di(e, t) {
      return "function" == typeof t ? t(e) : t
    }

    function hi(e) {
      return pi(ui(), $l, e)
    }

    function pi(e, t, n) {
      var r = e.queue;
      if (null === r) throw Error(l(311));
      r.lastRenderedReducer = n;
      var a = e.baseQueue,
        i = r.pending;
      if (null !== i) {
        if (null !== a) {
          var o = a.next;
          a.next = i.next, i.next = o
        }
        t.baseQueue = a = i, r.pending = null
      }
      if (i = e.baseState, null === a) e.memoizedState = i;
      else {
        var u = o = null,
          s = null,
          c = t = a.next,
          f = !1;
        do {
          var d = -536870913 & c.lane;
          if (d !== c.lane ? (gs & d) === d : (Ul & d) === d) {
            var h = c.revertLane;
            if (0 === h) null !== s && (s = s.next = {
              lane: 0,
              revertLane: 0,
              gesture: null,
              action: c.action,
              hasEagerState: c.hasEagerState,
              eagerState: c.eagerState,
              next: null
            }), d === $a && (f = !0);
            else {
              if ((Ul & h) === h) {
                c = c.next, h === $a && (f = !0);
                continue
              }
              d = {
                lane: 0,
                revertLane: c.revertLane,
                gesture: null,
                action: c.action,
                hasEagerState: c.hasEagerState,
                eagerState: c.eagerState,
                next: null
              }, null === s ? (u = s = d, o = i) : s = s.next = d, jl.lanes |= h, Ts |= h
            }
            d = c.action, Ql && n(i, d), i = c.hasEagerState ? c.eagerState : n(i, d)
          } else h = {
            lane: d,
            revertLane: c.revertLane,
            gesture: c.gesture,
            action: c.action,
            hasEagerState: c.hasEagerState,
            eagerState: c.eagerState,
            next: null
          }, null === s ? (u = s = h, o = i) : s = s.next = h, jl.lanes |= d, Ts |= d;
          c = c.next
        } while (null !== c && c !== t);
        if (null === s ? o = i : s.next = u, !Zn(i, e.memoizedState) && (Oo = !0, f && null !== (
            n = Va))) throw n;
        e.memoizedState = i, e.baseState = o, e.baseQueue = s, r.lastRenderedState = i
      }
      return null === a && (r.lanes = 0), [e.memoizedState, r.dispatch]
    }

    function mi(e) {
      var t = ui(),
        n = t.queue;
      if (null === n) throw Error(l(311));
      n.lastRenderedReducer = e;
      var r = n.dispatch,
        a = n.pending,
        i = t.memoizedState;
      if (null !== a) {
        n.pending = null;
        var o = a = a.next;
        do {
          i = e(i, o.action), o = o.next
        } while (o !== a);
        Zn(i, t.memoizedState) || (Oo = !0), t.memoizedState = i, null === t.baseQueue && (t
          .baseState = i), n.lastRenderedState = i
      }
      return [i, r]
    }

    function gi(e, t, n) {
      var r = jl,
        a = ui(),
        i = fa;
      if (i) {
        if (void 0 === n) throw Error(l(407));
        n = n()
      } else n = t();
      var o = !Zn(($l || a).memoizedState, n);
      if (o && (a.memoizedState = n, Oo = !0), a = a.queue, Ui(vi.bind(null, r, a, e), [e]), a
        .getSnapshot !== t || o || null !== Vl && 1 & Vl.memoizedState.tag) {
        if (r.flags |= 2048, Bi(9, {
            destroy: void 0
          }, bi.bind(null, r, a, n, t), null), null === ps) throw Error(l(349));
        i || 127 & Ul || yi(r, t, n)
      }
      return n
    }

    function yi(e, t, n) {
      e.flags |= 16384, e = {
          getSnapshot: t,
          value: n
        }, null === (t = jl.updateQueue) ? (t = {
          lastEffect: null,
          events: null,
          stores: null,
          memoCache: null
        }, jl.updateQueue = t, t.stores = [e]) : null === (n = t.stores) ? t.stores = [e] : n
        .push(e)
    }

    function bi(e, t, n, r) {
      t.value = n, t.getSnapshot = r, ki(t) && wi(e)
    }

    function vi(e, t, n) {
      return n(function () {
        ki(t) && wi(e)
      })
    }

    function ki(e) {
      var t = e.getSnapshot;
      e = e.value;
      try {
        var n = t();
        return !Zn(e, n)
      } catch (r) {
        return !0
      }
    }

    function wi(e) {
      var t = Or(e, 2);
      null !== t && qs(t, e, 2)
    }

    function Si(e) {
      var t = oi();
      if ("function" == typeof e) {
        var n = e;
        if (e = n(), Ql) {
          ve(!0);
          try {
            n()
          } finally {
            ve(!1)
          }
        }
      }
      return t.memoizedState = t.baseState = e, t.queue = {
        pending: null,
        lanes: 0,
        dispatch: null,
        lastRenderedReducer: di,
        lastRenderedState: e
      }, t
    }

    function Ei(e, t, n, r) {
      return e.baseState = n, pi(e, $l, "function" == typeof r ? r : di)
    }

    function Ti(e, t, n, r, a) {
      if (fo(e)) throw Error(l(485));
      if (null !== (e = t.action)) {
        var i = {
          payload: a,
          action: e,
          next: null,
          isTransition: !0,
          status: "pending",
          value: null,
          reason: null,
          listeners: [],
          then: function (e) {
            i.listeners.push(e)
          }
        };
        null !== z.T ? n(!0) : i.isTransition = !1, r(i), null === (n = t.pending) ? (i.next = t
          .pending = i, Pi(t, i)) : (i.next = n.next, t.pending = n.next = i)
      }
    }

    function Pi(e, t) {
      var n = t.action,
        r = t.payload,
        a = e.state;
      if (t.isTransition) {
        var l = z.T,
          i = {};
        z.T = i;
        try {
          var o = n(a, r),
            u = z.S;
          null !== u && u(i, o), Ci(e, t, o)
        } catch (s) {
          Li(e, t, s)
        } finally {
          null !== l && null !== i.types && (l.types = i.types), z.T = l
        }
      } else try {
        Ci(e, t, l = n(a, r))
      } catch (c) {
        Li(e, t, c)
      }
    }

    function Ci(e, t, n) {
      null !== n && "object" == typeof n && "function" == typeof n.then ? n.then(function (n) {
        Ni(e, t, n)
      }, function (n) {
        return Li(e, t, n)
      }) : Ni(e, t, n)
    }

    function Ni(e, t, n) {
      t.status = "fulfilled", t.value = n, _i(t), e.state = n, null !== (t = e.pending) && ((n = t
        .next) === t ? e.pending = null : (n = n.next, t.next = n, Pi(e, n)))
    }

    function Li(e, t, n) {
      var r = e.pending;
      if (e.pending = null, null !== r) {
        r = r.next;
        do {
          t.status = "rejected", t.reason = n, _i(t), t = t.next
        } while (t !== r)
      }
      e.action = null
    }

    function _i(e) {
      e = e.listeners;
      for (var t = 0; t < e.length; t++)(0, e[t])()
    }

    function xi(e, t) {
      return t
    }

    function Hi(e, t) {
      if (fa) {
        var n = ps.formState;
        if (null !== n) {
          e: {
            var r = jl;
            if (fa) {
              if (ca) {
                t: {
                  for (var a = ca, l = ha; 8 !== a.nodeType;) {
                    if (!l) {
                      a = null;
                      break t
                    }
                    if (null === (a = zf(a.nextSibling))) {
                      a = null;
                      break t
                    }
                  }
                  a = "F!" === (l = a.data) || "F" === l ? a : null
                }
                if (a) {
                  ca = zf(a.nextSibling), r = "F!" === a.data;
                  break e
                }
              }
              ma(r)
            }
            r = !1
          }
          r && (t = n[0])
        }
      }
      return (n = oi()).memoizedState = n.baseState = t, r = {
          pending: null,
          lanes: 0,
          dispatch: null,
          lastRenderedReducer: xi,
          lastRenderedState: t
        }, n.queue = r, n = uo.bind(null, jl, r), r.dispatch = n, r = Si(!1), l = co.bind(null,
          jl, !1, r.queue), a = {
          state: t,
          dispatch: null,
          action: e,
          pending: null
        }, (r = oi()).queue = a, n = Ti.bind(null, jl, a, l, n), a.dispatch = n, r.memoizedState =
        e, [t, n, !1]
    }

    function Ai(e) {
      return Oi(ui(), $l, e)
    }

    function Oi(e, t, n) {
      if (t = pi(e, t, xi)[0], e = hi(di)[0], "object" == typeof t && null !== t && "function" ==
        typeof t.then) try {
        var r = si(t)
      } catch (i) {
        if (i === Ya) throw Ja;
        throw i
      } else r = t;
      var a = (t = ui()).queue,
        l = a.dispatch;
      return n !== t.memoizedState && (jl.flags |= 2048, Bi(9, {
        destroy: void 0
      }, zi.bind(null, a, n), null)), [r, l, e]
    }

    function zi(e, t) {
      e.action = t
    }

    function Ii(e) {
      var t = ui(),
        n = $l;
      if (null !== n) return Oi(t, n, e);
      ui(), t = t.memoizedState;
      var r = (n = ui()).queue.dispatch;
      return n.memoizedState = e, [t, r, !1]
    }

    function Bi(e, t, n, r) {
      return e = {
        tag: e,
        create: n,
        deps: r,
        inst: t,
        next: null
      }, null === (t = jl.updateQueue) && (t = {
        lastEffect: null,
        events: null,
        stores: null,
        memoCache: null
      }, jl.updateQueue = t), null === (n = t.lastEffect) ? t.lastEffect = e.next = e : (r = n
        .next, n.next = e, e.next = r, t.lastEffect = e), e
    }

    function Di() {
      return ui().memoizedState
    }

    function Mi(e, t, n, r) {
      var a = oi();
      jl.flags |= e, a.memoizedState = Bi(1 | t, {
        destroy: void 0
      }, n, void 0 === r ? null : r)
    }

    function Fi(e, t, n, r) {
      var a = ui();
      r = void 0 === r ? null : r;
      var l = a.memoizedState.inst;
      null !== $l && null !== r && Jl(r, $l.memoizedState.deps) ? a.memoizedState = Bi(t, l, n,
        r) : (jl.flags |= e, a.memoizedState = Bi(1 | t, l, n, r))
    }

    function Ri(e, t) {
      Mi(8390656, 8, e, t)
    }

    function Ui(e, t) {
      Fi(2048, 8, e, t)
    }

    function ji(e) {
      var t = ui().memoizedState;
      return function (e) {
          jl.flags |= 4;
          var t = jl.updateQueue;
          if (null === t) t = {
            lastEffect: null,
            events: null,
            stores: null,
            memoCache: null
          }, jl.updateQueue = t, t.events = [e];
          else {
            var n = t.events;
            null === n ? t.events = [e] : n.push(e)
          }
        }({
          ref: t,
          nextImpl: e
        }),
        function () {
          if (2 & hs) throw Error(l(440));
          return t.impl.apply(void 0, arguments)
        }
    }

    function $i(e, t) {
      return Fi(4, 2, e, t)
    }

    function Vi(e, t) {
      return Fi(4, 4, e, t)
    }

    function Gi(e, t) {
      if ("function" == typeof t) {
        e = e();
        var n = t(e);
        return function () {
          "function" == typeof n ? n() : t(null)
        }
      }
      if (null != t) return e = e(), t.current = e,
        function () {
          t.current = null
        }
    }

    function Wi(e, t, n) {
      n = null != n ? n.concat([e]) : null, Fi(4, 4, Gi.bind(null, t, e), n)
    }

    function Qi() {}

    function qi(e, t) {
      var n = ui();
      t = void 0 === t ? null : t;
      var r = n.memoizedState;
      return null !== t && Jl(t, r[1]) ? r[0] : (n.memoizedState = [e, t], e)
    }

    function Ki(e, t) {
      var n = ui();
      t = void 0 === t ? null : t;
      var r = n.memoizedState;
      if (null !== t && Jl(t, r[1])) return r[0];
      if (r = e(), Ql) {
        ve(!0);
        try {
          e()
        } finally {
          ve(!1)
        }
      }
      return n.memoizedState = [r, t], r
    }

    function Xi(e, t, n) {
      return void 0 === n || 1073741824 & Ul && !(261930 & gs) ? e.memoizedState = t : (e
        .memoizedState = n, e = Qs(), jl.lanes |= e, Ts |= e, n)
    }

    function Yi(e, t, n, r) {
      return Zn(n, t) ? n : null !== Nl.current ? (e = Xi(e, n, r), Zn(e, t) || (Oo = !0), e) :
        42 & Ul && (!(1073741824 & Ul) || 261930 & gs) ? (e = Qs(), jl.lanes |= e, Ts |= e, t) : (
          Oo = !0, e.memoizedState = n)
    }

    function Zi(e, t, n, r, a) {
      var l = I.p;
      I.p = 0 !== l && 8 > l ? l : 8;
      var i, o, u, s = z.T,
        c = {};
      z.T = c, co(e, !1, t, n);
      try {
        var f = a(),
          d = z.S;
        null !== d && d(c, f), null !== f && "object" == typeof f && "function" == typeof f.then ?
          so(e, t, (i = r, o = [], u = {
            status: "pending",
            value: null,
            reason: null,
            then: function (e) {
              o.push(e)
            }
          }, f.then(function () {
            u.status = "fulfilled", u.value = i;
            for (var e = 0; e < o.length; e++)(0, o[e])(i)
          }, function (e) {
            for (u.status = "rejected", u.reason = e, e = 0; e < o.length; e++)(0, o[e])(
              void 0)
          }), u), Ws()) : so(e, t, r, Ws())
      } catch (h) {
        so(e, t, {
          then: function () {},
          status: "rejected",
          reason: h
        }, Ws())
      } finally {
        I.p = l, null !== s && null !== c.types && (s.types = c.types), z.T = s
      }
    }

    function Ji() {}

    function eo(e, t, n, r) {
      if (5 !== e.tag) throw Error(l(476));
      var a = to(e).queue;
      Zi(e, a, t, B, null === n ? Ji : function () {
        return no(e), n(r)
      })
    }

    function to(e) {
      var t = e.memoizedState;
      if (null !== t) return t;
      var n = {};
      return (t = {
        memoizedState: B,
        baseState: B,
        baseQueue: null,
        queue: {
          pending: null,
          lanes: 0,
          dispatch: null,
          lastRenderedReducer: di,
          lastRenderedState: B
        },
        next: null
      }).next = {
        memoizedState: n,
        baseState: n,
        baseQueue: null,
        queue: {
          pending: null,
          lanes: 0,
          dispatch: null,
          lastRenderedReducer: di,
          lastRenderedState: n
        },
        next: null
      }, e.memoizedState = t, null !== (e = e.alternate) && (e.memoizedState = t), t
    }

    function no(e) {
      var t = to(e);
      null === t.next && (t = e.alternate.memoizedState), so(e, t.next.queue, {}, Ws())
    }

    function ro() {
      return Aa(fd)
    }

    function ao() {
      return ui().memoizedState
    }

    function lo() {
      return ui().memoizedState
    }

    function io(e) {
      for (var t = e.return; null !== t;) {
        switch (t.tag) {
          case 24:
          case 3:
            var n = Ws(),
              r = vl(t, e = bl(n), n);
            return null !== r && (qs(r, t, n), kl(r, t, n)), t = {
              cache: Fa()
            }, void(e.payload = t)
        }
        t = t.return
      }
    }

    function oo(e, t, n) {
      var r = Ws();
      n = {
        lane: r,
        revertLane: 0,
        gesture: null,
        action: n,
        hasEagerState: !1,
        eagerState: null,
        next: null
      }, fo(e) ? ho(t, n) : null !== (n = Ar(e, t, n, r)) && (qs(n, e, r), po(n, t, r))
    }

    function uo(e, t, n) {
      so(e, t, n, Ws())
    }

    function so(e, t, n, r) {
      var a = {
        lane: r,
        revertLane: 0,
        gesture: null,
        action: n,
        hasEagerState: !1,
        eagerState: null,
        next: null
      };
      if (fo(e)) ho(t, a);
      else {
        var l = e.alternate;
        if (0 === e.lanes && (null === l || 0 === l.lanes) && null !== (l = t
          .lastRenderedReducer)) try {
          var i = t.lastRenderedState,
            o = l(i, n);
          if (a.hasEagerState = !0, a.eagerState = o, Zn(o, i)) return Hr(e, t, a, 0), null ===
            ps && xr(), !1
        } catch (u) {}
        if (null !== (n = Ar(e, t, a, r))) return qs(n, e, r), po(n, t, r), !0
      }
      return !1
    }

    function co(e, t, n, r) {
      if (r = {
          lane: 2,
          revertLane: jc(),
          gesture: null,
          action: r,
          hasEagerState: !1,
          eagerState: null,
          next: null
        }, fo(e)) {
        if (t) throw Error(l(479))
      } else null !== (t = Ar(e, n, r, 2)) && qs(t, e, 2)
    }

    function fo(e) {
      var t = e.alternate;
      return e === jl || null !== t && t === jl
    }

    function ho(e, t) {
      Wl = Gl = !0;
      var n = e.pending;
      null === n ? t.next = t : (t.next = n.next, n.next = t), e.pending = t
    }

    function po(e, t, n) {
      if (4194048 & n) {
        var r = t.lanes;
        n |= r &= e.pendingLanes, t.lanes = n, ze(e, n)
      }
    }
    var mo = {
      readContext: Aa,
      use: ci,
      useCallback: Zl,
      useContext: Zl,
      useEffect: Zl,
      useImperativeHandle: Zl,
      useLayoutEffect: Zl,
      useInsertionEffect: Zl,
      useMemo: Zl,
      useReducer: Zl,
      useRef: Zl,
      useState: Zl,
      useDebugValue: Zl,
      useDeferredValue: Zl,
      useTransition: Zl,
      useSyncExternalStore: Zl,
      useId: Zl,
      useHostTransitionStatus: Zl,
      useFormState: Zl,
      useActionState: Zl,
      useOptimistic: Zl,
      useMemoCache: Zl,
      useCacheRefresh: Zl
    };
    mo.useEffectEvent = Zl;
    var go = {
        readContext: Aa,
        use: ci,
        useCallback: function (e, t) {
          return oi().memoizedState = [e, void 0 === t ? null : t], e
        },
        useContext: Aa,
        useEffect: Ri,
        useImperativeHandle: function (e, t, n) {
          n = null != n ? n.concat([e]) : null, Mi(4194308, 4, Gi.bind(null, t, e), n)
        },
        useLayoutEffect: function (e, t) {
          return Mi(4194308, 4, e, t)
        },
        useInsertionEffect: function (e, t) {
          Mi(4, 2, e, t)
        },
        useMemo: function (e, t) {
          var n = oi();
          t = void 0 === t ? null : t;
          var r = e();
          if (Ql) {
            ve(!0);
            try {
              e()
            } finally {
              ve(!1)
            }
          }
          return n.memoizedState = [r, t], r
        },
        useReducer: function (e, t, n) {
          var r = oi();
          if (void 0 !== n) {
            var a = n(t);
            if (Ql) {
              ve(!0);
              try {
                n(t)
              } finally {
                ve(!1)
              }
            }
          } else a = t;
          return r.memoizedState = r.baseState = a, e = {
            pending: null,
            lanes: 0,
            dispatch: null,
            lastRenderedReducer: e,
            lastRenderedState: a
          }, r.queue = e, e = e.dispatch = oo.bind(null, jl, e), [r.memoizedState, e]
        },
        useRef: function (e) {
          return e = {
            current: e
          }, oi().memoizedState = e
        },
        useState: function (e) {
          var t = (e = Si(e)).queue,
            n = uo.bind(null, jl, t);
          return t.dispatch = n, [e.memoizedState, n]
        },
        useDebugValue: Qi,
        useDeferredValue: function (e, t) {
          return Xi(oi(), e, t)
        },
        useTransition: function () {
          var e = Si(!1);
          return e = Zi.bind(null, jl, e.queue, !0, !1), oi().memoizedState = e, [!1, e]
        },
        useSyncExternalStore: function (e, t, n) {
          var r = jl,
            a = oi();
          if (fa) {
            if (void 0 === n) throw Error(l(407));
            n = n()
          } else {
            if (n = t(), null === ps) throw Error(l(349));
            127 & gs || yi(r, t, n)
          }
          a.memoizedState = n;
          var i = {
            value: n,
            getSnapshot: t
          };
          return a.queue = i, Ri(vi.bind(null, r, i, e), [e]), r.flags |= 2048, Bi(9, {
            destroy: void 0
          }, bi.bind(null, r, i, n, t), null), n
        },
        useId: function () {
          var e = oi(),
            t = ps.identifierPrefix;
          if (fa) {
            var n = ra;
            t = "_" + t + "R_" + (n = (na & ~(1 << 32 - ke(na) - 1)).toString(32) + n), 0 < (n =
              ql++) && (t += "H" + n.toString(32)), t += "_"
          } else t = "_" + t + "r_" + (n = Yl++).toString(32) + "_";
          return e.memoizedState = t
        },
        useHostTransitionStatus: ro,
        useFormState: Hi,
        useActionState: Hi,
        useOptimistic: function (e) {
          var t = oi();
          t.memoizedState = t.baseState = e;
          var n = {
            pending: null,
            lanes: 0,
            dispatch: null,
            lastRenderedReducer: null,
            lastRenderedState: null
          };
          return t.queue = n, t = co.bind(null, jl, !0, n), n.dispatch = t, [e, t]
        },
        useMemoCache: fi,
        useCacheRefresh: function () {
          return oi().memoizedState = io.bind(null, jl)
        },
        useEffectEvent: function (e) {
          var t = oi(),
            n = {
              impl: e
            };
          return t.memoizedState = n,
            function () {
              if (2 & hs) throw Error(l(440));
              return n.impl.apply(void 0, arguments)
            }
        }
      },
      yo = {
        readContext: Aa,
        use: ci,
        useCallback: qi,
        useContext: Aa,
        useEffect: Ui,
        useImperativeHandle: Wi,
        useInsertionEffect: $i,
        useLayoutEffect: Vi,
        useMemo: Ki,
        useReducer: hi,
        useRef: Di,
        useState: function () {
          return hi(di)
        },
        useDebugValue: Qi,
        useDeferredValue: function (e, t) {
          return Yi(ui(), $l.memoizedState, e, t)
        },
        useTransition: function () {
          var e = hi(di)[0],
            t = ui().memoizedState;
          return ["boolean" == typeof e ? e : si(e), t]
        },
        useSyncExternalStore: gi,
        useId: ao,
        useHostTransitionStatus: ro,
        useFormState: Ai,
        useActionState: Ai,
        useOptimistic: function (e, t) {
          return Ei(ui(), 0, e, t)
        },
        useMemoCache: fi,
        useCacheRefresh: lo
      };
    yo.useEffectEvent = ji;
    var bo = {
      readContext: Aa,
      use: ci,
      useCallback: qi,
      useContext: Aa,
      useEffect: Ui,
      useImperativeHandle: Wi,
      useInsertionEffect: $i,
      useLayoutEffect: Vi,
      useMemo: Ki,
      useReducer: mi,
      useRef: Di,
      useState: function () {
        return mi(di)
      },
      useDebugValue: Qi,
      useDeferredValue: function (e, t) {
        var n = ui();
        return null === $l ? Xi(n, e, t) : Yi(n, $l.memoizedState, e, t)
      },
      useTransition: function () {
        var e = mi(di)[0],
          t = ui().memoizedState;
        return ["boolean" == typeof e ? e : si(e), t]
      },
      useSyncExternalStore: gi,
      useId: ao,
      useHostTransitionStatus: ro,
      useFormState: Ii,
      useActionState: Ii,
      useOptimistic: function (e, t) {
        var n = ui();
        return null !== $l ? Ei(n, 0, e, t) : (n.baseState = e, [e, n.queue.dispatch])
      },
      useMemoCache: fi,
      useCacheRefresh: lo
    };

    function vo(e, t, n, r) {
      n = null == (n = n(r, t = e.memoizedState)) ? t : h({}, t, n), e.memoizedState = n, 0 === e
        .lanes && (e.updateQueue.baseState = n)
    }
    bo.useEffectEvent = ji;
    var ko = {
      enqueueSetState: function (e, t, n) {
        e = e._reactInternals;
        var r = Ws(),
          a = bl(r);
        a.payload = t, null != n && (a.callback = n), null !== (t = vl(e, a, r)) && (qs(t, e,
          r), kl(t, e, r))
      },
      enqueueReplaceState: function (e, t, n) {
        e = e._reactInternals;
        var r = Ws(),
          a = bl(r);
        a.tag = 1, a.payload = t, null != n && (a.callback = n), null !== (t = vl(e, a, r)) &&
          (qs(t, e, r), kl(t, e, r))
      },
      enqueueForceUpdate: function (e, t) {
        e = e._reactInternals;
        var n = Ws(),
          r = bl(n);
        r.tag = 2, null != t && (r.callback = t), null !== (t = vl(e, r, n)) && (qs(t, e, n),
          kl(t, e, n))
      }
    };

    function wo(e, t, n, r, a, l, i) {
      return "function" == typeof (e = e.stateNode).shouldComponentUpdate ? e
        .shouldComponentUpdate(r, l, i) : !t.prototype || !t.prototype.isPureReactComponent || (!
          Jn(n, r) || !Jn(a, l))
    }

    function So(e, t, n, r) {
      e = t.state, "function" == typeof t.componentWillReceiveProps && t
        .componentWillReceiveProps(n, r), "function" == typeof t
        .UNSAFE_componentWillReceiveProps && t.UNSAFE_componentWillReceiveProps(n, r), t.state !==
        e && ko.enqueueReplaceState(t, t.state, null)
    }

    function Eo(e, t) {
      var n = t;
      if ("ref" in t)
        for (var r in n = {}, t) "ref" !== r && (n[r] = t[r]);
      if (e = e.defaultProps)
        for (var a in n === t && (n = h({}, n)), e) void 0 === n[a] && (n[a] = e[a]);
      return n
    }

    function To(e) {
      Cr(e)
    }

    function Po(e) {}

    function Co(e) {
      Cr(e)
    }

    function No(e, t) {
      try {
        (0, e.onUncaughtError)(t.value, {
          componentStack: t.stack
        })
      } catch (n) {
        setTimeout(function () {
          throw n
        })
      }
    }

    function Lo(e, t, n) {
      try {
        (0, e.onCaughtError)(n.value, {
          componentStack: n.stack,
          errorBoundary: 1 === t.tag ? t.stateNode : null
        })
      } catch (r) {
        setTimeout(function () {
          throw r
        })
      }
    }

    function _o(e, t, n) {
      return (n = bl(n)).tag = 3, n.payload = {
        element: null
      }, n.callback = function () {
        No(e, t)
      }, n
    }

    function xo(e) {
      return (e = bl(e)).tag = 3, e
    }

    function Ho(e, t, n, r) {
      var a = n.type.getDerivedStateFromError;
      if ("function" == typeof a) {
        var l = r.value;
        e.payload = function () {
          return a(l)
        }, e.callback = function () {
          Lo(t, n, r)
        }
      }
      var i = n.stateNode;
      null !== i && "function" == typeof i.componentDidCatch && (e.callback = function () {
        Lo(t, n, r), "function" != typeof a && (null === Bs ? Bs = new Set([this]) : Bs.add(
          this));
        var e = r.stack;
        this.componentDidCatch(r.value, {
          componentStack: null !== e ? e : ""
        })
      })
    }
    var Ao = Error(l(461)),
      Oo = !1;

    function zo(e, t, n, r) {
      t.child = null === e ? pl(t, null, n, r) : hl(t, e.child, n, r)
    }

    function Io(e, t, n, r, a) {
      n = n.render;
      var l = t.ref;
      if ("ref" in r) {
        var i = {};
        for (var o in r) "ref" !== o && (i[o] = r[o])
      } else i = r;
      return Ha(t), r = ei(e, t, n, i, l, a), o = ai(), null === e || Oo ? (fa && o && ia(t), t
        .flags |= 1, zo(e, t, r, a), t.child) : (li(e, t, a), au(e, t, a))
    }

    function Bo(e, t, n, r, a) {
      if (null === e) {
        var l = n.type;
        return "function" != typeof l || Fr(l) || void 0 !== l.defaultProps || null !== n
          .compare ? ((e = jr(n.type, null, r, t, t.mode, a)).ref = t.ref, e.return = t, t.child =
            e) : (t.tag = 15, t.type = l, Do(e, t, l, r, a))
      }
      if (l = e.child, !lu(e, a)) {
        var i = l.memoizedProps;
        if ((n = null !== (n = n.compare) ? n : Jn)(i, r) && e.ref === t.ref) return au(e, t, a)
      }
      return t.flags |= 1, (e = Rr(l, r)).ref = t.ref, e.return = t, t.child = e
    }

    function Do(e, t, n, r, a) {
      if (null !== e) {
        var l = e.memoizedProps;
        if (Jn(l, r) && e.ref === t.ref) {
          if (Oo = !1, t.pendingProps = r = l, !lu(e, a)) return t.lanes = e.lanes, au(e, t, a);
          131072 & e.flags && (Oo = !0)
        }
      }
      return Vo(e, t, n, r, a)
    }

    function Mo(e, t, n, r) {
      var a = r.children,
        l = null !== e ? e.memoizedState : null;
      if (null === e && null === t.stateNode && (t.stateNode = {
          _visibility: 1,
          _pendingMarkers: null,
          _retryCache: null,
          _transitions: null
        }), "hidden" === r.mode) {
        if (128 & t.flags) {
          if (l = null !== l ? l.baseLanes | n : n, null !== e) {
            for (r = t.child = e.child, a = 0; null !== r;) a = a | r.lanes | r.childLanes, r = r
              .sibling;
            r = a & ~l
          } else r = 0, t.child = null;
          return Ro(e, t, l, n, r)
        }
        if (!(536870912 & n)) return r = t.lanes = 536870912, Ro(e, t, null !== l ? l.baseLanes |
          n : n, n, r);
        t.memoizedState = {
            baseLanes: 0,
            cachePool: null
          }, null !== e && Ka(0, null !== l ? l.cachePool : null), null !== l ? _l(t, l) : xl(),
          Bl(t)
      } else null !== l ? (Ka(0, l.cachePool), _l(t, l), Dl(), t.memoizedState = null) : (null !==
        e && Ka(0, null), xl(), Dl());
      return zo(e, t, a, n), t.child
    }

    function Fo(e, t) {
      return null !== e && 22 === e.tag || null !== t.stateNode || (t.stateNode = {
        _visibility: 1,
        _pendingMarkers: null,
        _retryCache: null,
        _transitions: null
      }), t.sibling
    }

    function Ro(e, t, n, r, a) {
      var l = qa();
      return l = null === l ? null : {
          parent: Ma._currentValue,
          pool: l
        }, t.memoizedState = {
          baseLanes: n,
          cachePool: l
        }, null !== e && Ka(0, null), xl(), Bl(t), null !== e && _a(e, t, r, !0), t.childLanes =
        a, null
    }

    function Uo(e, t) {
      return (t = Jo({
        mode: t.mode,
        children: t.children
      }, e.mode)).ref = e.ref, e.child = t, t.return = e, t
    }

    function jo(e, t, n) {
      return hl(t, e.child, null, n), (e = Uo(t, t.pendingProps)).flags |= 2, Ml(t), t
        .memoizedState = null, e
    }

    function $o(e, t) {
      var n = t.ref;
      if (null === n) null !== e && null !== e.ref && (t.flags |= 4194816);
      else {
        if ("function" != typeof n && "object" != typeof n) throw Error(l(284));
        null !== e && e.ref === n || (t.flags |= 4194816)
      }
    }

    function Vo(e, t, n, r, a) {
      return Ha(t), n = ei(e, t, n, r, void 0, a), r = ai(), null === e || Oo ? (fa && r && ia(t),
        t.flags |= 1, zo(e, t, n, a), t.child) : (li(e, t, a), au(e, t, a))
    }

    function Go(e, t, n, r, a, l) {
      return Ha(t), t.updateQueue = null, n = ni(t, r, n, a), ti(e), r = ai(), null === e || Oo ?
        (fa && r && ia(t), t.flags |= 1, zo(e, t, n, l), t.child) : (li(e, t, l), au(e, t, l))
    }

    function Wo(e, t, n, r, a) {
      if (Ha(t), null === t.stateNode) {
        var l = Br,
          i = n.contextType;
        "object" == typeof i && null !== i && (l = Aa(i)), l = new n(r, l), t.memoizedState =
          null !== l.state && void 0 !== l.state ? l.state : null, l.updater = ko, t.stateNode =
          l, l._reactInternals = t, (l = t.stateNode).props = r, l.state = t.memoizedState, l
          .refs = {}, gl(t), i = n.contextType, l.context = "object" == typeof i && null !== i ?
          Aa(i) : Br, l.state = t.memoizedState, "function" == typeof (i = n
            .getDerivedStateFromProps) && (vo(t, n, i, r), l.state = t.memoizedState),
          "function" == typeof n.getDerivedStateFromProps || "function" == typeof l
          .getSnapshotBeforeUpdate || "function" != typeof l.UNSAFE_componentWillMount &&
          "function" != typeof l.componentWillMount || (i = l.state, "function" == typeof l
            .componentWillMount && l.componentWillMount(), "function" == typeof l
            .UNSAFE_componentWillMount && l.UNSAFE_componentWillMount(), i !== l.state && ko
            .enqueueReplaceState(l, l.state, null), Tl(t, r, l, a), El(), l.state = t
            .memoizedState), "function" == typeof l.componentDidMount && (t.flags |= 4194308),
          r = !0
      } else if (null === e) {
        l = t.stateNode;
        var o = t.memoizedProps,
          u = Eo(n, o);
        l.props = u;
        var s = l.context,
          c = n.contextType;
        i = Br, "object" == typeof c && null !== c && (i = Aa(c));
        var f = n.getDerivedStateFromProps;
        c = "function" == typeof f || "function" == typeof l.getSnapshotBeforeUpdate, o = t
          .pendingProps !== o, c || "function" != typeof l.UNSAFE_componentWillReceiveProps &&
          "function" != typeof l.componentWillReceiveProps || (o || s !== i) && So(t, l, r, i),
          ml = !1;
        var d = t.memoizedState;
        l.state = d, Tl(t, r, l, a), El(), s = t.memoizedState, o || d !== s || ml ? (
          "function" == typeof f && (vo(t, n, f, r), s = t.memoizedState), (u = ml || wo(t, n,
            u, r, d, s, i)) ? (c || "function" != typeof l.UNSAFE_componentWillMount &&
            "function" != typeof l.componentWillMount || ("function" == typeof l
              .componentWillMount && l.componentWillMount(), "function" == typeof l
              .UNSAFE_componentWillMount && l.UNSAFE_componentWillMount()), "function" ==
            typeof l.componentDidMount && (t.flags |= 4194308)) : ("function" == typeof l
            .componentDidMount && (t.flags |= 4194308), t.memoizedProps = r, t.memoizedState = s
            ), l.props = r, l.state = s, l.context = i, r = u) : ("function" == typeof l
          .componentDidMount && (t.flags |= 4194308), r = !1)
      } else {
        l = t.stateNode, yl(e, t), c = Eo(n, i = t.memoizedProps), l.props = c, f = t
          .pendingProps, d = l.context, s = n.contextType, u = Br, "object" == typeof s &&
          null !== s && (u = Aa(s)), (s = "function" == typeof (o = n.getDerivedStateFromProps) ||
            "function" == typeof l.getSnapshotBeforeUpdate) || "function" != typeof l
          .UNSAFE_componentWillReceiveProps && "function" != typeof l.componentWillReceiveProps ||
          (i !== f || d !== u) && So(t, l, r, u), ml = !1, d = t.memoizedState, l.state = d, Tl(t,
            r, l, a), El();
        var h = t.memoizedState;
        i !== f || d !== h || ml || null !== e && null !== e.dependencies && xa(e.dependencies) ?
          ("function" == typeof o && (vo(t, n, o, r), h = t.memoizedState), (c = ml || wo(t, n, c,
            r, d, h, u) || null !== e && null !== e.dependencies && xa(e.dependencies)) ? (s ||
            "function" != typeof l.UNSAFE_componentWillUpdate && "function" != typeof l
            .componentWillUpdate || ("function" == typeof l.componentWillUpdate && l
              .componentWillUpdate(r, h, u), "function" == typeof l
              .UNSAFE_componentWillUpdate && l.UNSAFE_componentWillUpdate(r, h, u)),
            "function" == typeof l.componentDidUpdate && (t.flags |= 4), "function" == typeof l
            .getSnapshotBeforeUpdate && (t.flags |= 1024)) : ("function" != typeof l
            .componentDidUpdate || i === e.memoizedProps && d === e.memoizedState || (t.flags |=
              4), "function" != typeof l.getSnapshotBeforeUpdate || i === e.memoizedProps &&
            d === e.memoizedState || (t.flags |= 1024), t.memoizedProps = r, t.memoizedState = h
            ), l.props = r, l.state = h, l.context = u, r = c) : ("function" != typeof l
            .componentDidUpdate || i === e.memoizedProps && d === e.memoizedState || (t.flags |=
              4), "function" != typeof l.getSnapshotBeforeUpdate || i === e.memoizedProps && d ===
            e.memoizedState || (t.flags |= 1024), r = !1)
      }
      return l = r, $o(e, t), r = !!(128 & t.flags), l || r ? (l = t.stateNode, n = r &&
        "function" != typeof n.getDerivedStateFromError ? null : l.render(), t.flags |= 1,
        null !== e && r ? (t.child = hl(t, e.child, null, a), t.child = hl(t, null, n, a)) : zo(
          e, t, n, a), t.memoizedState = l.state, e = t.child) : e = au(e, t, a), e
    }

    function Qo(e, t, n, r) {
      return va(), t.flags |= 256, zo(e, t, n, r), t.child
    }
    var qo = {
      dehydrated: null,
      treeContext: null,
      retryLane: 0,
      hydrationErrors: null
    };

    function Ko(e) {
      return {
        baseLanes: e,
        cachePool: Xa()
      }
    }

    function Xo(e, t, n) {
      return e = null !== e ? e.childLanes & ~n : 0, t && (e |= Ns), e
    }

    function Yo(e, t, n) {
      var r, a = t.pendingProps,
        i = !1,
        o = !!(128 & t.flags);
      if ((r = o) || (r = (null === e || null !== e.memoizedState) && !!(2 & Fl.current)), r && (
          i = !0, t.flags &= -129), r = !!(32 & t.flags), t.flags &= -33, null === e) {
        if (fa) {
          if (i ? zl(t) : Dl(), (e = ca) ? null !== (e = null !== (e = Hf(e, ha)) && "&" !== e
              .data ? e : null) && (t.memoizedState = {
              dehydrated: e,
              treeContext: null !== ta ? {
                id: na,
                overflow: ra
              } : null,
              retryLane: 536870912,
              hydrationErrors: null
            }, (n = Gr(e)).return = t, t.child = n, sa = t, ca = null) : e = null, null === e)
            throw ma(t);
          return Of(e) ? t.lanes = 32 : t.lanes = 536870912, null
        }
        var u = a.children;
        return a = a.fallback, i ? (Dl(), u = Jo({
            mode: "hidden",
            children: u
          }, i = t.mode), a = $r(a, i, n, null), u.return = t, a.return = t, u.sibling = a, t
          .child = u, (a = t.child).memoizedState = Ko(n), a.childLanes = Xo(e, r, n), t
          .memoizedState = qo, Fo(null, a)) : (zl(t), Zo(t, u))
      }
      var s = e.memoizedState;
      if (null !== s && null !== (u = s.dehydrated)) {
        if (o) 256 & t.flags ? (zl(t), t.flags &= -257, t = eu(e, t, n)) : null !== t
          .memoizedState ? (Dl(), t.child = e.child, t.flags |= 128, t = null) : (Dl(), u = a
            .fallback, i = t.mode, a = Jo({
              mode: "visible",
              children: a.children
            }, i), (u = $r(u, i, n, null)).flags |= 2, a.return = t, u.return = t, a.sibling = u,
            t.child = a, hl(t, e.child, null, n), (a = t.child).memoizedState = Ko(n), a
            .childLanes = Xo(e, r, n), t.memoizedState = qo, t = Fo(null, a));
        else if (zl(t), Of(u)) {
          if (r = u.nextSibling && u.nextSibling.dataset) var c = r.dgst;
          r = c, (a = Error(l(419))).stack = "", a.digest = r, wa({
            value: a,
            source: null,
            stack: null
          }), t = eu(e, t, n)
        } else if (Oo || _a(e, t, n, !1), r = 0 !== (n & e.childLanes), Oo || r) {
          if (null !== (r = ps) && (0 !== (a = Ie(r, n)) && a !== s.retryLane)) throw s
            .retryLane = a, Or(e, a), qs(r, e, a), Ao;
          Af(u) || ic(), t = eu(e, t, n)
        } else Af(u) ? (t.flags |= 192, t.child = e.child, t = null) : (e = s.treeContext, ca =
          zf(u.nextSibling), sa = t, fa = !0, da = null, ha = !1, null !== e && ua(t, e), (t =
            Zo(t, a.children)).flags |= 4096);
        return t
      }
      return i ? (Dl(), u = a.fallback, i = t.mode, c = (s = e.child).sibling, (a = Rr(s, {
        mode: "hidden",
        children: a.children
      })).subtreeFlags = 65011712 & s.subtreeFlags, null !== c ? u = Rr(c, u) : (u = $r(u, i,
        n, null)).flags |= 2, u.return = t, a.return = t, a.sibling = u, t.child = a, Fo(null,
        a), a = t.child, null === (u = e.child.memoizedState) ? u = Ko(n) : (null !== (i = u
        .cachePool) ? (s = Ma._currentValue, i = i.parent !== s ? {
        parent: s,
        pool: s
      } : i) : i = Xa(), u = {
        baseLanes: u.baseLanes | n,
        cachePool: i
      }), a.memoizedState = u, a.childLanes = Xo(e, r, n), t.memoizedState = qo, Fo(e.child,
        a)) : (zl(t), e = (n = e.child).sibling, (n = Rr(n, {
        mode: "visible",
        children: a.children
      })).return = t, n.sibling = null, null !== e && (null === (r = t.deletions) ? (t
        .deletions = [e], t.flags |= 16) : r.push(e)), t.child = n, t.memoizedState = null, n)
    }

    function Zo(e, t) {
      return (t = Jo({
        mode: "visible",
        children: t
      }, e.mode)).return = e, e.child = t
    }

    function Jo(e, t) {
      return (e = Mr(22, e, null, t)).lanes = 0, e
    }

    function eu(e, t, n) {
      return hl(t, e.child, null, n), (e = Zo(t, t.pendingProps.children)).flags |= 2, t
        .memoizedState = null, e
    }

    function tu(e, t, n) {
      e.lanes |= t;
      var r = e.alternate;
      null !== r && (r.lanes |= t), Na(e.return, t, n)
    }

    function nu(e, t, n, r, a, l) {
      var i = e.memoizedState;
      null === i ? e.memoizedState = {
        isBackwards: t,
        rendering: null,
        renderingStartTime: 0,
        last: r,
        tail: n,
        tailMode: a,
        treeForkCount: l
      } : (i.isBackwards = t, i.rendering = null, i.renderingStartTime = 0, i.last = r, i.tail =
        n, i.tailMode = a, i.treeForkCount = l)
    }

    function ru(e, t, n) {
      var r = t.pendingProps,
        a = r.revealOrder,
        l = r.tail;
      r = r.children;
      var i = Fl.current,
        o = !!(2 & i);
      if (o ? (i = 1 & i | 2, t.flags |= 128) : i &= 1, U(Fl, i), zo(e, t, r, n), r = fa ? Zr : 0,
        !o && null !== e && 128 & e.flags) e: for (e = t.child; null !== e;) {
        if (13 === e.tag) null !== e.memoizedState && tu(e, n, t);
        else if (19 === e.tag) tu(e, n, t);
        else if (null !== e.child) {
          e.child.return = e, e = e.child;
          continue
        }
        if (e === t) break e;
        for (; null === e.sibling;) {
          if (null === e.return || e.return === t) break e;
          e = e.return
        }
        e.sibling.return = e.return, e = e.sibling
      }
      switch (a) {
        case "forwards":
          for (n = t.child, a = null; null !== n;) null !== (e = n.alternate) && null === Rl(e) &&
            (a = n), n = n.sibling;
          null === (n = a) ? (a = t.child, t.child = null) : (a = n.sibling, n.sibling = null),
            nu(t, !1, a, n, l, r);
          break;
        case "backwards":
        case "unstable_legacy-backwards":
          for (n = null, a = t.child, t.child = null; null !== a;) {
            if (null !== (e = a.alternate) && null === Rl(e)) {
              t.child = a;
              break
            }
            e = a.sibling, a.sibling = n, n = a, a = e
          }
          nu(t, !0, n, null, l, r);
          break;
        case "together":
          nu(t, !1, null, null, void 0, r);
          break;
        default:
          t.memoizedState = null
      }
      return t.child
    }

    function au(e, t, n) {
      if (null !== e && (t.dependencies = e.dependencies), Ts |= t.lanes, 0 === (n & t
        .childLanes)) {
        if (null === e) return null;
        if (_a(e, t, n, !1), 0 === (n & t.childLanes)) return null
      }
      if (null !== e && t.child !== e.child) throw Error(l(153));
      if (null !== t.child) {
        for (n = Rr(e = t.child, e.pendingProps), t.child = n, n.return = t; null !== e.sibling;)
          e = e.sibling, (n = n.sibling = Rr(e, e.pendingProps)).return = t;
        n.sibling = null
      }
      return t.child
    }

    function lu(e, t) {
      return 0 !== (e.lanes & t) || !(null === (e = e.dependencies) || !xa(e))
    }

    function iu(e, t, n) {
      if (null !== e)
        if (e.memoizedProps !== t.pendingProps) Oo = !0;
        else {
          if (!(lu(e, n) || 128 & t.flags)) return Oo = !1,
            function (e, t, n) {
              switch (t.tag) {
                case 3:
                  q(t, t.stateNode.containerInfo), Pa(0, Ma, e.memoizedState.cache), va();
                  break;
                case 27:
                case 5:
                  X(t);
                  break;
                case 4:
                  q(t, t.stateNode.containerInfo);
                  break;
                case 10:
                  Pa(0, t.type, t.memoizedProps.value);
                  break;
                case 31:
                  if (null !== t.memoizedState) return t.flags |= 128, Il(t), null;
                  break;
                case 13:
                  var r = t.memoizedState;
                  if (null !== r) return null !== r.dehydrated ? (zl(t), t.flags |= 128, null) :
                    0 !== (n & t.child.childLanes) ? Yo(e, t, n) : (zl(t), null !== (e = au(e,
                      t, n)) ? e.sibling : null);
                  zl(t);
                  break;
                case 19:
                  var a = !!(128 & e.flags);
                  if ((r = 0 !== (n & t.childLanes)) || (_a(e, t, n, !1), r = 0 !== (n & t
                      .childLanes)), a) {
                    if (r) return ru(e, t, n);
                    t.flags |= 128
                  }
                  if (null !== (a = t.memoizedState) && (a.rendering = null, a.tail = null, a
                      .lastEffect = null), U(Fl, Fl.current), r) break;
                  return null;
                case 22:
                  return t.lanes = 0, Mo(e, t, n, t.pendingProps);
                case 24:
                  Pa(0, Ma, e.memoizedState.cache)
              }
              return au(e, t, n)
            }(e, t, n);
          Oo = !!(131072 & e.flags)
        }
      else Oo = !1, fa && 1048576 & t.flags && la(t, Zr, t.index);
      switch (t.lanes = 0, t.tag) {
        case 16:
          e: {
            var r = t.pendingProps;
            if (e = rl(t.elementType), t.type = e, "function" != typeof e) {
              if (null != e) {
                var a = e.$$typeof;
                if (a === S) {
                  t.tag = 11, t = Io(null, t, e, r, n);
                  break e
                }
                if (a === P) {
                  t.tag = 14, t = Bo(null, t, e, r, n);
                  break e
                }
              }
              throw t = A(e) || e, Error(l(306, t, ""))
            }
            Fr(e) ? (r = Eo(e, r), t.tag = 1, t = Wo(null, t, e, r, n)) : (t.tag = 0, t = Vo(
              null, t, e, r, n))
          }
          return t;
        case 0:
          return Vo(e, t, t.type, t.pendingProps, n);
        case 1:
          return Wo(e, t, r = t.type, a = Eo(r, t.pendingProps), n);
        case 3:
          e: {
            if (q(t, t.stateNode.containerInfo), null === e) throw Error(l(387));r = t
            .pendingProps;
            var i = t.memoizedState;a = i.element,
            yl(e, t),
            Tl(t, r, null, n);
            var o = t.memoizedState;
            if (r = o.cache, Pa(0, Ma, r), r !== i.cache && La(t, [Ma], n, !0), El(), r = o
              .element, i.isDehydrated) {
              if (i = {
                  element: r,
                  isDehydrated: !1,
                  cache: o.cache
                }, t.updateQueue.baseState = i, t.memoizedState = i, 256 & t.flags) {
                t = Qo(e, t, r, n);
                break e
              }
              if (r !== a) {
                wa(a = qr(Error(l(424)), t)), t = Qo(e, t, r, n);
                break e
              }
              if (9 === (e = t.stateNode.containerInfo).nodeType) e = e.body;
              else e = "HTML" === e.nodeName ? e.ownerDocument.body : e;
              for (ca = zf(e.firstChild), sa = t, fa = !0, da = null, ha = !0, n = pl(t, null,
                  r, n), t.child = n; n;) n.flags = -3 & n.flags | 4096, n = n.sibling
            } else {
              if (va(), r === a) {
                t = au(e, t, n);
                break e
              }
              zo(e, t, r, n)
            }
            t = t.child
          }
          return t;
        case 26:
          return $o(e, t), null === e ? (n = Wf(t.type, null, t.pendingProps, null)) ? t
            .memoizedState = n : fa || (n = t.type, e = t.pendingProps, (r = yf(W.current)
              .createElement(n))[Ue] = t, r[je] = e, hf(r, n, e), et(r), t.stateNode = r) : t
            .memoizedState = Wf(t.type, e.memoizedProps, t.pendingProps, e.memoizedState), null;
        case 27:
          return X(t), null === e && fa && (r = t.stateNode = Mf(t.type, t.pendingProps, W
              .current), sa = t, ha = !0, a = ca, Nf(t.type) ? (If = a, ca = zf(r.firstChild)) :
            ca = a), zo(e, t, t.pendingProps.children, n), $o(e, t), null === e && (t.flags |=
            4194304), t.child;
        case 5:
          return null === e && fa && ((a = r = ca) && (null !== (r = function (e, t, n, r) {
              for (; 1 === e.nodeType;) {
                var a = n;
                if (e.nodeName.toLowerCase() !== t.toLowerCase()) {
                  if (!r && ("INPUT" !== e.nodeName || "hidden" !== e.type)) break
                } else if (r) {
                  if (!e[qe]) switch (t) {
                    case "meta":
                      if (!e.hasAttribute("itemprop")) break;
                      return e;
                    case "link":
                      if ("stylesheet" === (l = e.getAttribute("rel")) && e.hasAttribute(
                          "data-precedence")) break;
                      if (l !== a.rel || e.getAttribute("href") !== (null == a.href ||
                          "" === a.href ? null : a.href) || e.getAttribute(
                        "crossorigin") !== (null == a.crossOrigin ? null : a
                        .crossOrigin) || e.getAttribute("title") !== (null == a.title ?
                          null : a.title)) break;
                      return e;
                    case "style":
                      if (e.hasAttribute("data-precedence")) break;
                      return e;
                    case "script":
                      if (((l = e.getAttribute("src")) !== (null == a.src ? null : a
                          .src) || e.getAttribute("type") !== (null == a.type ? null : a
                            .type) || e.getAttribute("crossorigin") !== (null == a
                            .crossOrigin ? null : a.crossOrigin)) && l && e.hasAttribute(
                          "async") && !e.hasAttribute("itemprop")) break;
                      return e;
                    default:
                      return e
                  }
                } else {
                  if ("input" !== t || "hidden" !== e.type) return e;
                  var l = null == a.name ? null : "" + a.name;
                  if ("hidden" === a.type && e.getAttribute("name") === l) return e
                }
                if (null === (e = zf(e.nextSibling))) break
              }
              return null
            }(r, t.type, t.pendingProps, ha)) ? (t.stateNode = r, sa = t, ca = zf(r
              .firstChild), ha = !1, a = !0) : a = !1), a || ma(t)), X(t), a = t.type, i = t
            .pendingProps, o = null !== e ? e.memoizedProps : null, r = i.children, kf(a, i) ? r =
            null : null !== o && kf(a, o) && (t.flags |= 32), null !== t.memoizedState && (a = ei(
              e, t, ri, null, null, n), fd._currentValue = a), $o(e, t), zo(e, t, r, n), t.child;
        case 6:
          return null === e && fa && ((e = n = ca) && (null !== (n = function (e, t, n) {
              if ("" === t) return null;
              for (; 3 !== e.nodeType;) {
                if ((1 !== e.nodeType || "INPUT" !== e.nodeName || "hidden" !== e.type) && !
                  n) return null;
                if (null === (e = zf(e.nextSibling))) return null
              }
              return e
            }(n, t.pendingProps, ha)) ? (t.stateNode = n, sa = t, ca = null, e = !0) : e = !1),
            e || ma(t)), null;
        case 13:
          return Yo(e, t, n);
        case 4:
          return q(t, t.stateNode.containerInfo), r = t.pendingProps, null === e ? t.child = hl(t,
            null, r, n) : zo(e, t, r, n), t.child;
        case 11:
          return Io(e, t, t.type, t.pendingProps, n);
        case 7:
          return zo(e, t, t.pendingProps, n), t.child;
        case 8:
        case 12:
          return zo(e, t, t.pendingProps.children, n), t.child;
        case 10:
          return r = t.pendingProps, Pa(0, t.type, r.value), zo(e, t, r.children, n), t.child;
        case 9:
          return a = t.type._context, r = t.pendingProps.children, Ha(t), r = r(a = Aa(a)), t
            .flags |= 1, zo(e, t, r, n), t.child;
        case 14:
          return Bo(e, t, t.type, t.pendingProps, n);
        case 15:
          return Do(e, t, t.type, t.pendingProps, n);
        case 19:
          return ru(e, t, n);
        case 31:
          return function (e, t, n) {
            var r = t.pendingProps,
              a = !!(128 & t.flags);
            if (t.flags &= -129, null === e) {
              if (fa) {
                if ("hidden" === r.mode) return e = Uo(t, r), t.lanes = 536870912, Fo(null, e);
                if (Il(t), (e = ca) ? null !== (e = null !== (e = Hf(e, ha)) && "&" === e.data ?
                    e : null) && (t.memoizedState = {
                    dehydrated: e,
                    treeContext: null !== ta ? {
                      id: na,
                      overflow: ra
                    } : null,
                    retryLane: 536870912,
                    hydrationErrors: null
                  }, (n = Gr(e)).return = t, t.child = n, sa = t, ca = null) : e = null,
                  null === e) throw ma(t);
                return t.lanes = 536870912, null
              }
              return Uo(t, r)
            }
            var i = e.memoizedState;
            if (null !== i) {
              var o = i.dehydrated;
              if (Il(t), a)
                if (256 & t.flags) t.flags &= -257, t = jo(e, t, n);
                else {
                  if (null === t.memoizedState) throw Error(l(558));
                  t.child = e.child, t.flags |= 128, t = null
                }
              else if (Oo || _a(e, t, n, !1), a = 0 !== (n & e.childLanes), Oo || a) {
                if (null !== (r = ps) && 0 !== (o = Ie(r, n)) && o !== i.retryLane) throw i
                  .retryLane = o, Or(e, o), qs(r, e, o), Ao;
                ic(), t = jo(e, t, n)
              } else e = i.treeContext, ca = zf(o.nextSibling), sa = t, fa = !0, da = null,
                ha = !1, null !== e && ua(t, e), (t = Uo(t, r)).flags |= 4096;
              return t
            }
            return (e = Rr(e.child, {
              mode: r.mode,
              children: r.children
            })).ref = t.ref, t.child = e, e.return = t, e
          }(e, t, n);
        case 22:
          return Mo(e, t, n, t.pendingProps);
        case 24:
          return Ha(t), r = Aa(Ma), null === e ? (null === (a = qa()) && (a = ps, i = Fa(), a
              .pooledCache = i, i.refCount++, null !== i && (a.pooledCacheLanes |= n), a = i), t
            .memoizedState = {
              parent: r,
              cache: a
            }, gl(t), Pa(0, Ma, a)) : (0 !== (e.lanes & n) && (yl(e, t), Tl(t, null, null, n),
            El()), a = e.memoizedState, i = t.memoizedState, a.parent !== r ? (a = {
            parent: r,
            cache: r
          }, t.memoizedState = a, 0 === t.lanes && (t.memoizedState = t.updateQueue
            .baseState = a), Pa(0, Ma, r)) : (r = i.cache, Pa(0, Ma, r), r !== a.cache && La(
            t, [Ma], n, !0))), zo(e, t, t.pendingProps.children, n), t.child;
        case 29:
          throw t.pendingProps
      }
      throw Error(l(156, t.tag))
    }

    function ou(e) {
      e.flags |= 4
    }

    function uu(e, t, n, r, a) {
      if ((t = !!(32 & e.mode)) && (t = !1), t) {
        if (e.flags |= 16777216, (335544128 & a) === a)
          if (e.stateNode.complete) e.flags |= 8192;
          else {
            if (!rc()) throw al = el, Za;
            e.flags |= 8192
          }
      } else e.flags &= -16777217
    }

    function su(e, t) {
      if ("stylesheet" !== t.type || 4 & t.state.loading) e.flags &= -16777217;
      else if (e.flags |= 16777216, !ld(t)) {
        if (!rc()) throw al = el, Za;
        e.flags |= 8192
      }
    }

    function cu(e, t) {
      null !== t && (e.flags |= 4), 16384 & e.flags && (t = 22 !== e.tag ? xe() : 536870912, e
        .lanes |= t, Ls |= t)
    }

    function fu(e, t) {
      if (!fa) switch (e.tailMode) {
        case "hidden":
          t = e.tail;
          for (var n = null; null !== t;) null !== t.alternate && (n = t), t = t.sibling;
          null === n ? e.tail = null : n.sibling = null;
          break;
        case "collapsed":
          n = e.tail;
          for (var r = null; null !== n;) null !== n.alternate && (r = n), n = n.sibling;
          null === r ? t || null === e.tail ? e.tail = null : e.tail.sibling = null : r
            .sibling = null
      }
    }

    function du(e) {
      var t = null !== e.alternate && e.alternate.child === e.child,
        n = 0,
        r = 0;
      if (t)
        for (var a = e.child; null !== a;) n |= a.lanes | a.childLanes, r |= 65011712 & a
          .subtreeFlags, r |= 65011712 & a.flags, a.return = e, a = a.sibling;
      else
        for (a = e.child; null !== a;) n |= a.lanes | a.childLanes, r |= a.subtreeFlags, r |= a
          .flags, a.return = e, a = a.sibling;
      return e.subtreeFlags |= r, e.childLanes = n, t
    }

    function hu(e, t, n) {
      var r = t.pendingProps;
      switch (oa(t), t.tag) {
        case 16:
        case 15:
        case 0:
        case 11:
        case 7:
        case 8:
        case 12:
        case 9:
        case 14:
        case 1:
          return du(t), null;
        case 3:
          return n = t.stateNode, r = null, null !== e && (r = e.memoizedState.cache), t
            .memoizedState.cache !== r && (t.flags |= 2048), Ca(Ma), K(), n.pendingContext && (n
              .context = n.pendingContext, n.pendingContext = null), null !== e && null !== e
            .child || (ba(t) ? ou(t) : null === e || e.memoizedState.isDehydrated && !(256 & t
              .flags) || (t.flags |= 1024, ka())), du(t), null;
        case 26:
          var a = t.type,
            i = t.memoizedState;
          return null === e ? (ou(t), null !== i ? (du(t), su(t, i)) : (du(t), uu(t, a, 0, 0,
            n))) : i ? i !== e.memoizedState ? (ou(t), du(t), su(t, i)) : (du(t), t.flags &= -
              16777217) : ((e = e.memoizedProps) !== r && ou(t), du(t), uu(t, a, 0, 0, n)), null;
        case 27:
          if (Y(t), n = W.current, a = t.type, null !== e && null != t.stateNode) e
            .memoizedProps !== r && ou(t);
          else {
            if (!r) {
              if (null === t.stateNode) throw Error(l(166));
              return du(t), null
            }
            e = V.current, ba(t) ? ga(t) : (e = Mf(a, r, n), t.stateNode = e, ou(t))
          }
          return du(t), null;
        case 5:
          if (Y(t), a = t.type, null !== e && null != t.stateNode) e.memoizedProps !== r && ou(t);
          else {
            if (!r) {
              if (null === t.stateNode) throw Error(l(166));
              return du(t), null
            }
            if (i = V.current, ba(t)) ga(t);
            else {
              var o = yf(W.current);
              switch (i) {
                case 1:
                  i = o.createElementNS("http://www.w3.org/2000/svg", a);
                  break;
                case 2:
                  i = o.createElementNS("http://www.w3.org/1998/Math/MathML", a);
                  break;
                default:
                  switch (a) {
                    case "svg":
                      i = o.createElementNS("http://www.w3.org/2000/svg", a);
                      break;
                    case "math":
                      i = o.createElementNS("http://www.w3.org/1998/Math/MathML", a);
                      break;
                    case "script":
                      (i = o.createElement("div")).innerHTML = "<script><\/script>", i = i
                        .removeChild(i.firstChild);
                      break;
                    case "select":
                      i = "string" == typeof r.is ? o.createElement("select", {
                        is: r.is
                      }) : o.createElement("select"), r.multiple ? i.multiple = !0 : r.size && (
                        i.size = r.size);
                      break;
                    default:
                      i = "string" == typeof r.is ? o.createElement(a, {
                        is: r.is
                      }) : o.createElement(a)
                  }
              }
              i[Ue] = t, i[je] = r;
              e: for (o = t.child; null !== o;) {
                if (5 === o.tag || 6 === o.tag) i.appendChild(o.stateNode);
                else if (4 !== o.tag && 27 !== o.tag && null !== o.child) {
                  o.child.return = o, o = o.child;
                  continue
                }
                if (o === t) break e;
                for (; null === o.sibling;) {
                  if (null === o.return || o.return === t) break e;
                  o = o.return
                }
                o.sibling.return = o.return, o = o.sibling
              }
              t.stateNode = i;
              e: switch (hf(i, a, r), a) {
                case "button":
                case "input":
                case "select":
                case "textarea":
                  r = !!r.autoFocus;
                  break e;
                case "img":
                  r = !0;
                  break e;
                default:
                  r = !1
              }
              r && ou(t)
            }
          }
          return du(t), uu(t, t.type, null === e || e.memoizedProps, t.pendingProps, n), null;
        case 6:
          if (e && null != t.stateNode) e.memoizedProps !== r && ou(t);
          else {
            if ("string" != typeof r && null === t.stateNode) throw Error(l(166));
            if (e = W.current, ba(t)) {
              if (e = t.stateNode, n = t.memoizedProps, r = null, null !== (a = sa)) switch (a
                .tag) {
                case 27:
                case 5:
                  r = a.memoizedProps
              }
              e[Ue] = t, (e = !!(e.nodeValue === n || null !== r && !0 === r
                .suppressHydrationWarning || cf(e.nodeValue, n))) || ma(t, !0)
            } else(e = yf(e).createTextNode(r))[Ue] = t, t.stateNode = e
          }
          return du(t), null;
        case 31:
          if (n = t.memoizedState, null === e || null !== e.memoizedState) {
            if (r = ba(t), null !== n) {
              if (null === e) {
                if (!r) throw Error(l(318));
                if (!(e = null !== (e = t.memoizedState) ? e.dehydrated : null)) throw Error(l(
                  557));
                e[Ue] = t
              } else va(), !(128 & t.flags) && (t.memoizedState = null), t.flags |= 4;
              du(t), e = !1
            } else n = ka(), null !== e && null !== e.memoizedState && (e.memoizedState
              .hydrationErrors = n), e = !0;
            if (!e) return 256 & t.flags ? (Ml(t), t) : (Ml(t), null);
            if (128 & t.flags) throw Error(l(558))
          }
          return du(t), null;
        case 13:
          if (r = t.memoizedState, null === e || null !== e.memoizedState && null !== e
            .memoizedState.dehydrated) {
            if (a = ba(t), null !== r && null !== r.dehydrated) {
              if (null === e) {
                if (!a) throw Error(l(318));
                if (!(a = null !== (a = t.memoizedState) ? a.dehydrated : null)) throw Error(l(
                  317));
                a[Ue] = t
              } else va(), !(128 & t.flags) && (t.memoizedState = null), t.flags |= 4;
              du(t), a = !1
            } else a = ka(), null !== e && null !== e.memoizedState && (e.memoizedState
              .hydrationErrors = a), a = !0;
            if (!a) return 256 & t.flags ? (Ml(t), t) : (Ml(t), null)
          }
          return Ml(t), 128 & t.flags ? (t.lanes = n, t) : (n = null !== r, e = null !== e &&
            null !== e.memoizedState, n && (a = null, null !== (r = t.child).alternate &&
              null !== r.alternate.memoizedState && null !== r.alternate.memoizedState
              .cachePool && (a = r.alternate.memoizedState.cachePool.pool), i = null, null !== r
              .memoizedState && null !== r.memoizedState.cachePool && (i = r.memoizedState
                .cachePool.pool), i !== a && (r.flags |= 2048)), n !== e && n && (t.child
              .flags |= 8192), cu(t, t.updateQueue), du(t), null);
        case 4:
          return K(), null === e && Jc(t.stateNode.containerInfo), du(t), null;
        case 10:
          return Ca(t.type), du(t), null;
        case 19:
          if (R(Fl), null === (r = t.memoizedState)) return du(t), null;
          if (a = !!(128 & t.flags), null === (i = r.rendering))
            if (a) fu(r, !1);
            else {
              if (0 !== Es || null !== e && 128 & e.flags)
                for (e = t.child; null !== e;) {
                  if (null !== (i = Rl(e))) {
                    for (t.flags |= 128, fu(r, !1), e = i.updateQueue, t.updateQueue = e, cu(t,
                      e), t.subtreeFlags = 0, e = n, n = t.child; null !== n;) Ur(n, e), n = n
                      .sibling;
                    return U(Fl, 1 & Fl.current | 2), fa && aa(t, r.treeForkCount), t.child
                  }
                  e = e.sibling
                }
              null !== r.tail && ue() > zs && (t.flags |= 128, a = !0, fu(r, !1), t.lanes =
                4194304)
            }
          else {
            if (!a)
              if (null !== (e = Rl(i))) {
                if (t.flags |= 128, a = !0, e = e.updateQueue, t.updateQueue = e, cu(t, e), fu(r,
                    !0), null === r.tail && "hidden" === r.tailMode && !i.alternate && !fa)
                return du(t), null
              } else 2 * ue() - r.renderingStartTime > zs && 536870912 !== n && (t.flags |= 128,
                a = !0, fu(r, !1), t.lanes = 4194304);
            r.isBackwards ? (i.sibling = t.child, t.child = i) : (null !== (e = r.last) ? e
              .sibling = i : t.child = i, r.last = i)
          }
          return null !== r.tail ? (e = r.tail, r.rendering = e, r.tail = e.sibling, r
            .renderingStartTime = ue(), e.sibling = null, n = Fl.current, U(Fl, a ? 1 & n | 2 :
              1 & n), fa && aa(t, r.treeForkCount), e) : (du(t), null);
        case 22:
        case 23:
          return Ml(t), Hl(), r = null !== t.memoizedState, null !== e ? null !== e
            .memoizedState !== r && (t.flags |= 8192) : r && (t.flags |= 8192), r ? !!(536870912 &
              n) && !(128 & t.flags) && (du(t), 6 & t.subtreeFlags && (t.flags |= 8192)) : du(t),
            null !== (n = t.updateQueue) && cu(t, n.retryQueue), n = null, null !== e && null !==
            e.memoizedState && null !== e.memoizedState.cachePool && (n = e.memoizedState
              .cachePool.pool), r = null, null !== t.memoizedState && null !== t.memoizedState
            .cachePool && (r = t.memoizedState.cachePool.pool), r !== n && (t.flags |= 2048),
            null !== e && R(Qa), null;
        case 24:
          return n = null, null !== e && (n = e.memoizedState.cache), t.memoizedState.cache !==
            n && (t.flags |= 2048), Ca(Ma), du(t), null;
        case 25:
        case 30:
          return null
      }
      throw Error(l(156, t.tag))
    }

    function pu(e, t) {
      switch (oa(t), t.tag) {
        case 1:
          return 65536 & (e = t.flags) ? (t.flags = -65537 & e | 128, t) : null;
        case 3:
          return Ca(Ma), K(), 65536 & (e = t.flags) && !(128 & e) ? (t.flags = -65537 & e | 128,
            t) : null;
        case 26:
        case 27:
        case 5:
          return Y(t), null;
        case 31:
          if (null !== t.memoizedState) {
            if (Ml(t), null === t.alternate) throw Error(l(340));
            va()
          }
          return 65536 & (e = t.flags) ? (t.flags = -65537 & e | 128, t) : null;
        case 13:
          if (Ml(t), null !== (e = t.memoizedState) && null !== e.dehydrated) {
            if (null === t.alternate) throw Error(l(340));
            va()
          }
          return 65536 & (e = t.flags) ? (t.flags = -65537 & e | 128, t) : null;
        case 19:
          return R(Fl), null;
        case 4:
          return K(), null;
        case 10:
          return Ca(t.type), null;
        case 22:
        case 23:
          return Ml(t), Hl(), null !== e && R(Qa), 65536 & (e = t.flags) ? (t.flags = -65537 & e |
            128, t) : null;
        case 24:
          return Ca(Ma), null;
        default:
          return null
      }
    }

    function mu(e, t) {
      switch (oa(t), t.tag) {
        case 3:
          Ca(Ma), K();
          break;
        case 26:
        case 27:
        case 5:
          Y(t);
          break;
        case 4:
          K();
          break;
        case 31:
          null !== t.memoizedState && Ml(t);
          break;
        case 13:
          Ml(t);
          break;
        case 19:
          R(Fl);
          break;
        case 10:
          Ca(t.type);
          break;
        case 22:
        case 23:
          Ml(t), Hl(), null !== e && R(Qa);
          break;
        case 24:
          Ca(Ma)
      }
    }

    function gu(e, t) {
      try {
        var n = t.updateQueue,
          r = null !== n ? n.lastEffect : null;
        if (null !== r) {
          var a = r.next;
          n = a;
          do {
            if ((n.tag & e) === e) {
              r = void 0;
              var l = n.create,
                i = n.inst;
              r = l(), i.destroy = r
            }
            n = n.next
          } while (n !== a)
        }
      } catch (o) {
        Ec(t, t.return, o)
      }
    }

    function yu(e, t, n) {
      try {
        var r = t.updateQueue,
          a = null !== r ? r.lastEffect : null;
        if (null !== a) {
          var l = a.next;
          r = l;
          do {
            if ((r.tag & e) === e) {
              var i = r.inst,
                o = i.destroy;
              if (void 0 !== o) {
                i.destroy = void 0, a = t;
                var u = n,
                  s = o;
                try {
                  s()
                } catch (c) {
                  Ec(a, u, c)
                }
              }
            }
            r = r.next
          } while (r !== l)
        }
      } catch (c) {
        Ec(t, t.return, c)
      }
    }

    function bu(e) {
      var t = e.updateQueue;
      if (null !== t) {
        var n = e.stateNode;
        try {
          Cl(t, n)
        } catch (r) {
          Ec(e, e.return, r)
        }
      }
    }

    function vu(e, t, n) {
      n.props = Eo(e.type, e.memoizedProps), n.state = e.memoizedState;
      try {
        n.componentWillUnmount()
      } catch (r) {
        Ec(e, t, r)
      }
    }

    function ku(e, t) {
      try {
        var n = e.ref;
        if (null !== n) {
          switch (e.tag) {
            case 26:
            case 27:
            case 5:
              var r = e.stateNode;
              break;
            default:
              r = e.stateNode
          }
          "function" == typeof n ? e.refCleanup = n(r) : n.current = r
        }
      } catch (a) {
        Ec(e, t, a)
      }
    }

    function wu(e, t) {
      var n = e.ref,
        r = e.refCleanup;
      if (null !== n)
        if ("function" == typeof r) try {
          r()
        } catch (a) {
          Ec(e, t, a)
        } finally {
          e.refCleanup = null, null != (e = e.alternate) && (e.refCleanup = null)
        } else if ("function" == typeof n) try {
          n(null)
        } catch (l) {
          Ec(e, t, l)
        } else n.current = null
    }

    function Su(e) {
      var t = e.type,
        n = e.memoizedProps,
        r = e.stateNode;
      try {
        e: switch (t) {
          case "button":
          case "input":
          case "select":
          case "textarea":
            n.autoFocus && r.focus();
            break e;
          case "img":
            n.src ? r.src = n.src : n.srcSet && (r.srcset = n.srcSet)
        }
      }
      catch (a) {
        Ec(e, e.return, a)
      }
    }

    function Eu(e, t, n) {
      try {
        var r = e.stateNode;
        ! function (e, t, n, r) {
          switch (t) {
            case "div":
            case "span":
            case "svg":
            case "path":
            case "a":
            case "g":
            case "p":
            case "li":
              break;
            case "input":
              var a = null,
                i = null,
                o = null,
                u = null,
                s = null,
                c = null,
                f = null;
              for (p in n) {
                var d = n[p];
                if (n.hasOwnProperty(p) && null != d) switch (p) {
                  case "checked":
                  case "value":
                    break;
                  case "defaultValue":
                    s = d;
                  default:
                    r.hasOwnProperty(p) || ff(e, t, p, null, r, d)
                }
              }
              for (var h in r) {
                var p = r[h];
                if (d = n[h], r.hasOwnProperty(h) && (null != p || null != d)) switch (h) {
                  case "type":
                    i = p;
                    break;
                  case "name":
                    a = p;
                    break;
                  case "checked":
                    c = p;
                    break;
                  case "defaultChecked":
                    f = p;
                    break;
                  case "value":
                    o = p;
                    break;
                  case "defaultValue":
                    u = p;
                    break;
                  case "children":
                  case "dangerouslySetInnerHTML":
                    if (null != p) throw Error(l(137, t));
                    break;
                  default:
                    p !== d && ff(e, t, h, p, r, d)
                }
              }
              return void bt(e, o, u, s, c, f, i, a);
            case "select":
              for (i in p = o = u = h = null, n)
                if (s = n[i], n.hasOwnProperty(i) && null != s) switch (i) {
                  case "value":
                    break;
                  case "multiple":
                    p = s;
                  default:
                    r.hasOwnProperty(i) || ff(e, t, i, null, r, s)
                }
              for (a in r)
                if (i = r[a], s = n[a], r.hasOwnProperty(a) && (null != i || null != s)) switch (
                  a) {
                  case "value":
                    h = i;
                    break;
                  case "defaultValue":
                    u = i;
                    break;
                  case "multiple":
                    o = i;
                  default:
                    i !== s && ff(e, t, a, i, r, s)
                }
              return t = u, n = o, r = p, void(null != h ? wt(e, !!n, h, !1) : !!r != !!n && (
                null != t ? wt(e, !!n, t, !0) : wt(e, !!n, n ? [] : "", !1)));
            case "textarea":
              for (u in p = h = null, n)
                if (a = n[u], n.hasOwnProperty(u) && null != a && !r.hasOwnProperty(u)) switch (
                  u) {
                  case "value":
                  case "children":
                    break;
                  default:
                    ff(e, t, u, null, r, a)
                }
              for (o in r)
                if (a = r[o], i = n[o], r.hasOwnProperty(o) && (null != a || null != i)) switch (
                  o) {
                  case "value":
                    h = a;
                    break;
                  case "defaultValue":
                    p = a;
                    break;
                  case "children":
                    break;
                  case "dangerouslySetInnerHTML":
                    if (null != a) throw Error(l(91));
                    break;
                  default:
                    a !== i && ff(e, t, o, a, r, i)
                }
              return void St(e, h, p);
            case "option":
              for (var m in n)
                if (h = n[m], n.hasOwnProperty(m) && null != h && !r.hasOwnProperty(m))
                  if ("selected" === m) e.selected = !1;
                  else ff(e, t, m, null, r, h);
              for (s in r)
                if (h = r[s], p = n[s], r.hasOwnProperty(s) && h !== p && (null != h || null !=
                  p))
                  if ("selected" === s) e.selected = h && "function" != typeof h && "symbol" !=
                    typeof h;
                  else ff(e, t, s, h, r, p);
              return;
            case "img":
            case "link":
            case "area":
            case "base":
            case "br":
            case "col":
            case "embed":
            case "hr":
            case "keygen":
            case "meta":
            case "param":
            case "source":
            case "track":
            case "wbr":
            case "menuitem":
              for (var g in n) h = n[g], n.hasOwnProperty(g) && null != h && !r.hasOwnProperty(
                g) && ff(e, t, g, null, r, h);
              for (c in r)
                if (h = r[c], p = n[c], r.hasOwnProperty(c) && h !== p && (null != h || null !=
                  p)) switch (c) {
                  case "children":
                  case "dangerouslySetInnerHTML":
                    if (null != h) throw Error(l(137, t));
                    break;
                  default:
                    ff(e, t, c, h, r, p)
                }
              return;
            default:
              if (Lt(t)) {
                for (var y in n) h = n[y], n.hasOwnProperty(y) && void 0 !== h && !r
                  .hasOwnProperty(y) && df(e, t, y, void 0, r, h);
                for (f in r) h = r[f], p = n[f], !r.hasOwnProperty(f) || h === p || void 0 ===
                  h && void 0 === p || df(e, t, f, h, r, p);
                return
              }
          }
          for (var b in n) h = n[b], n.hasOwnProperty(b) && null != h && !r.hasOwnProperty(b) &&
            ff(e, t, b, null, r, h);
          for (d in r) h = r[d], p = n[d], !r.hasOwnProperty(d) || h === p || null == h && null ==
            p || ff(e, t, d, h, r, p)
        }(r, e.type, n, t), r[je] = t
      } catch (a) {
        Ec(e, e.return, a)
      }
    }

    function Tu(e) {
      return 5 === e.tag || 3 === e.tag || 26 === e.tag || 27 === e.tag && Nf(e.type) || 4 === e
        .tag
    }

    function Pu(e) {
      e: for (;;) {
        for (; null === e.sibling;) {
          if (null === e.return || Tu(e.return)) return null;
          e = e.return
        }
        for (e.sibling.return = e.return, e = e.sibling; 5 !== e.tag && 6 !== e.tag && 18 !== e
          .tag;) {
          if (27 === e.tag && Nf(e.type)) continue e;
          if (2 & e.flags) continue e;
          if (null === e.child || 4 === e.tag) continue e;
          e.child.return = e, e = e.child
        }
        if (!(2 & e.flags)) return e.stateNode
      }
    }

    function Cu(e, t, n) {
      var r = e.tag;
      if (5 === r || 6 === r) e = e.stateNode, t ? (9 === n.nodeType ? n.body : "HTML" === n
        .nodeName ? n.ownerDocument.body : n).insertBefore(e, t) : ((t = 9 === n.nodeType ? n
        .body : "HTML" === n.nodeName ? n.ownerDocument.body : n).appendChild(e), null != (n =
        n._reactRootContainer) || null !== t.onclick || (t.onclick = At));
      else if (4 !== r && (27 === r && Nf(e.type) && (n = e.stateNode, t = null), null !== (e = e
          .child)))
        for (Cu(e, t, n), e = e.sibling; null !== e;) Cu(e, t, n), e = e.sibling
    }

    function Nu(e, t, n) {
      var r = e.tag;
      if (5 === r || 6 === r) e = e.stateNode, t ? n.insertBefore(e, t) : n.appendChild(e);
      else if (4 !== r && (27 === r && Nf(e.type) && (n = e.stateNode), null !== (e = e.child)))
        for (Nu(e, t, n), e = e.sibling; null !== e;) Nu(e, t, n), e = e.sibling
    }

    function Lu(e) {
      var t = e.stateNode,
        n = e.memoizedProps;
      try {
        for (var r = e.type, a = t.attributes; a.length;) t.removeAttributeNode(a[0]);
        hf(t, r, n), t[Ue] = e, t[je] = n
      } catch (l) {
        Ec(e, e.return, l)
      }
    }
    var _u = !1,
      xu = !1,
      Hu = !1,
      Au = "function" == typeof WeakSet ? WeakSet : Set,
      Ou = null;

    function zu(e, t, n) {
      var r = n.flags;
      switch (n.tag) {
        case 0:
        case 11:
        case 15:
          qu(e, n), 4 & r && gu(5, n);
          break;
        case 1:
          if (qu(e, n), 4 & r)
            if (e = n.stateNode, null === t) try {
              e.componentDidMount()
            } catch (i) {
              Ec(n, n.return, i)
            } else {
              var a = Eo(n.type, t.memoizedProps);
              t = t.memoizedState;
              try {
                e.componentDidUpdate(a, t, e.__reactInternalSnapshotBeforeUpdate)
              } catch (o) {
                Ec(n, n.return, o)
              }
            }
          64 & r && bu(n), 512 & r && ku(n, n.return);
          break;
        case 3:
          if (qu(e, n), 64 & r && null !== (e = n.updateQueue)) {
            if (t = null, null !== n.child) switch (n.child.tag) {
              case 27:
              case 5:
              case 1:
                t = n.child.stateNode
            }
            try {
              Cl(e, t)
            } catch (i) {
              Ec(n, n.return, i)
            }
          }
          break;
        case 27:
          null === t && 4 & r && Lu(n);
        case 26:
        case 5:
          qu(e, n), null === t && 4 & r && Su(n), 512 & r && ku(n, n.return);
          break;
        case 12:
          qu(e, n);
          break;
        case 31:
          qu(e, n), 4 & r && Ru(e, n);
          break;
        case 13:
          qu(e, n), 4 & r && Uu(e, n), 64 & r && (null !== (e = n.memoizedState) && (null !== (e =
            e.dehydrated) && function (e, t) {
            var n = e.ownerDocument;
            if ("$~" === e.data) e._reactRetry = t;
            else if ("$?" !== e.data || "loading" !== n.readyState) t();
            else {
              var r = function () {
                t(), n.removeEventListener("DOMContentLoaded", r)
              };
              n.addEventListener("DOMContentLoaded", r), e._reactRetry = r
            }
          }(e, n = Nc.bind(null, n))));
          break;
        case 22:
          if (!(r = null !== n.memoizedState || _u)) {
            t = null !== t && null !== t.memoizedState || xu, a = _u;
            var l = xu;
            _u = r, (xu = t) && !l ? Xu(e, n, !!(8772 & n.subtreeFlags)) : qu(e, n), _u = a, xu =
              l
          }
          break;
        case 30:
          break;
        default:
          qu(e, n)
      }
    }

    function Iu(e) {
      var t = e.alternate;
      null !== t && (e.alternate = null, Iu(t)), e.child = null, e.deletions = null, e.sibling =
        null, 5 === e.tag && (null !== (t = e.stateNode) && Ke(t)), e.stateNode = null, e.return =
        null, e.dependencies = null, e.memoizedProps = null, e.memoizedState = null, e
        .pendingProps = null, e.stateNode = null, e.updateQueue = null
    }
    var Bu = null,
      Du = !1;

    function Mu(e, t, n) {
      for (n = n.child; null !== n;) Fu(e, t, n), n = n.sibling
    }

    function Fu(e, t, n) {
      if (be && "function" == typeof be.onCommitFiberUnmount) try {
        be.onCommitFiberUnmount(ye, n)
      } catch (l) {}
      switch (n.tag) {
        case 26:
          xu || wu(n, t), Mu(e, t, n), n.memoizedState ? n.memoizedState.count-- : n.stateNode &&
            (n = n.stateNode).parentNode.removeChild(n);
          break;
        case 27:
          xu || wu(n, t);
          var r = Bu,
            a = Du;
          Nf(n.type) && (Bu = n.stateNode, Du = !1), Mu(e, t, n), Ff(n.stateNode), Bu = r, Du = a;
          break;
        case 5:
          xu || wu(n, t);
        case 6:
          if (r = Bu, a = Du, Bu = null, Mu(e, t, n), Du = a, null !== (Bu = r))
            if (Du) try {
              (9 === Bu.nodeType ? Bu.body : "HTML" === Bu.nodeName ? Bu.ownerDocument.body :
                Bu).removeChild(n.stateNode)
            } catch (i) {
              Ec(n, t, i)
            } else try {
              Bu.removeChild(n.stateNode)
            } catch (i) {
              Ec(n, t, i)
            }
          break;
        case 18:
          null !== Bu && (Du ? (Lf(9 === (e = Bu).nodeType ? e.body : "HTML" === e.nodeName ? e
            .ownerDocument.body : e, n.stateNode), $d(e)) : Lf(Bu, n.stateNode));
          break;
        case 4:
          r = Bu, a = Du, Bu = n.stateNode.containerInfo, Du = !0, Mu(e, t, n), Bu = r, Du = a;
          break;
        case 0:
        case 11:
        case 14:
        case 15:
          yu(2, n, t), xu || yu(4, n, t), Mu(e, t, n);
          break;
        case 1:
          xu || (wu(n, t), "function" == typeof (r = n.stateNode).componentWillUnmount && vu(n, t,
            r)), Mu(e, t, n);
          break;
        case 21:
          Mu(e, t, n);
          break;
        case 22:
          xu = (r = xu) || null !== n.memoizedState, Mu(e, t, n), xu = r;
          break;
        default:
          Mu(e, t, n)
      }
    }

    function Ru(e, t) {
      if (null === t.memoizedState && (null !== (e = t.alternate) && null !== (e = e
          .memoizedState))) {
        e = e.dehydrated;
        try {
          $d(e)
        } catch (n) {
          Ec(t, t.return, n)
        }
      }
    }

    function Uu(e, t) {
      if (null === t.memoizedState && (null !== (e = t.alternate) && (null !== (e = e
          .memoizedState) && null !== (e = e.dehydrated)))) try {
        $d(e)
      } catch (n) {
        Ec(t, t.return, n)
      }
    }

    function ju(e, t) {
      var n = function (e) {
        switch (e.tag) {
          case 31:
          case 13:
          case 19:
            var t = e.stateNode;
            return null === t && (t = e.stateNode = new Au), t;
          case 22:
            return null === (t = (e = e.stateNode)._retryCache) && (t = e._retryCache = new Au),
              t;
          default:
            throw Error(l(435, e.tag))
        }
      }(e);
      t.forEach(function (t) {
        if (!n.has(t)) {
          n.add(t);
          var r = Lc.bind(null, e, t);
          t.then(r, r)
        }
      })
    }

    function $u(e, t) {
      var n = t.deletions;
      if (null !== n)
        for (var r = 0; r < n.length; r++) {
          var a = n[r],
            i = e,
            o = t,
            u = o;
          e: for (; null !== u;) {
            switch (u.tag) {
              case 27:
                if (Nf(u.type)) {
                  Bu = u.stateNode, Du = !1;
                  break e
                }
                break;
              case 5:
                Bu = u.stateNode, Du = !1;
                break e;
              case 3:
              case 4:
                Bu = u.stateNode.containerInfo, Du = !0;
                break e
            }
            u = u.return
          }
          if (null === Bu) throw Error(l(160));
          Fu(i, o, a), Bu = null, Du = !1, null !== (i = a.alternate) && (i.return = null), a
            .return = null
        }
      if (13886 & t.subtreeFlags)
        for (t = t.child; null !== t;) Gu(t, e), t = t.sibling
    }
    var Vu = null;

    function Gu(e, t) {
      var n = e.alternate,
        r = e.flags;
      switch (e.tag) {
        case 0:
        case 11:
        case 14:
        case 15:
          $u(t, e), Wu(e), 4 & r && (yu(3, e, e.return), gu(3, e), yu(5, e, e.return));
          break;
        case 1:
          $u(t, e), Wu(e), 512 & r && (xu || null === n || wu(n, n.return)), 64 & r && _u && (
            null !== (e = e.updateQueue) && (null !== (r = e.callbacks) && (n = e.shared
              .hiddenCallbacks, e.shared.hiddenCallbacks = null === n ? r : n.concat(r))));
          break;
        case 26:
          var a = Vu;
          if ($u(t, e), Wu(e), 512 & r && (xu || null === n || wu(n, n.return)), 4 & r) {
            var i = null !== n ? n.memoizedState : null;
            if (r = e.memoizedState, null === n)
              if (null === r)
                if (null === e.stateNode) {
                  e: {
                    r = e.type,
                    n = e.memoizedProps,
                    a = a.ownerDocument || a;t: switch (r) {
                      case "title":
                        (!(i = a.getElementsByTagName("title")[0]) || i[qe] || i[Ue] ||
                          "http://www.w3.org/2000/svg" === i.namespaceURI || i.hasAttribute(
                            "itemprop")) && (i = a.createElement(r), a.head.insertBefore(i, a
                          .querySelector("head > title"))), hf(i, r, n), i[Ue] = e, et(i), r =
                        i;
                        break e;
                      case "link":
                        var o = rd("link", "href", a).get(r + (n.href || ""));
                        if (o)
                          for (var u = 0; u < o.length; u++)
                            if ((i = o[u]).getAttribute("href") === (null == n.href || "" === n
                                .href ? null : n.href) && i.getAttribute("rel") === (null == n
                                .rel ? null : n.rel) && i.getAttribute("title") === (null == n
                                .title ? null : n.title) && i.getAttribute("crossorigin") === (
                                null == n.crossOrigin ? null : n.crossOrigin)) {
                              o.splice(u, 1);
                              break t
                            } hf(i = a.createElement(r), r, n), a.head.appendChild(i);
                        break;
                      case "meta":
                        if (o = rd("meta", "content", a).get(r + (n.content || "")))
                          for (u = 0; u < o.length; u++)
                            if ((i = o[u]).getAttribute("content") === (null == n.content ?
                                null : "" + n.content) && i.getAttribute("name") === (null == n
                                .name ? null : n.name) && i.getAttribute("property") === (
                                null == n.property ? null : n.property) && i.getAttribute(
                                "http-equiv") === (null == n.httpEquiv ? null : n.httpEquiv) &&
                              i.getAttribute("charset") === (null == n.charSet ? null : n
                                .charSet)) {
                              o.splice(u, 1);
                              break t
                            } hf(i = a.createElement(r), r, n), a.head.appendChild(i);
                        break;
                      default:
                        throw Error(l(468, r))
                    }
                    i[Ue] = e,
                    et(i),
                    r = i
                  }
                  e.stateNode = r
                }
            else ad(a, e.type, e.stateNode);
            else e.stateNode = Zf(a, r, e.memoizedProps);
            else i !== r ? (null === i ? null !== n.stateNode && (n = n.stateNode).parentNode
              .removeChild(n) : i.count--, null === r ? ad(a, e.type, e.stateNode) : Zf(a, r, e
                .memoizedProps)) : null === r && null !== e.stateNode && Eu(e, e.memoizedProps,
              n.memoizedProps)
          }
          break;
        case 27:
          $u(t, e), Wu(e), 512 & r && (xu || null === n || wu(n, n.return)), null !== n && 4 &
            r && Eu(e, e.memoizedProps, n.memoizedProps);
          break;
        case 5:
          if ($u(t, e), Wu(e), 512 & r && (xu || null === n || wu(n, n.return)), 32 & e.flags) {
            a = e.stateNode;
            try {
              Tt(a, "")
            } catch (m) {
              Ec(e, e.return, m)
            }
          }
          4 & r && null != e.stateNode && Eu(e, a = e.memoizedProps, null !== n ? n
            .memoizedProps : a), 1024 & r && (Hu = !0);
          break;
        case 6:
          if ($u(t, e), Wu(e), 4 & r) {
            if (null === e.stateNode) throw Error(l(162));
            r = e.memoizedProps, n = e.stateNode;
            try {
              n.nodeValue = r
            } catch (m) {
              Ec(e, e.return, m)
            }
          }
          break;
        case 3:
          if (nd = null, a = Vu, Vu = jf(t.containerInfo), $u(t, e), Vu = a, Wu(e), 4 & r &&
            null !== n && n.memoizedState.isDehydrated) try {
            $d(t.containerInfo)
          } catch (m) {
            Ec(e, e.return, m)
          }
          Hu && (Hu = !1, Qu(e));
          break;
        case 4:
          r = Vu, Vu = jf(e.stateNode.containerInfo), $u(t, e), Wu(e), Vu = r;
          break;
        case 12:
        default:
          $u(t, e), Wu(e);
          break;
        case 31:
        case 19:
          $u(t, e), Wu(e), 4 & r && (null !== (r = e.updateQueue) && (e.updateQueue = null, ju(e,
            r)));
          break;
        case 13:
          $u(t, e), Wu(e), 8192 & e.child.flags && null !== e.memoizedState != (null !== n &&
            null !== n.memoizedState) && (As = ue()), 4 & r && (null !== (r = e.updateQueue) &&
            (e.updateQueue = null, ju(e, r)));
          break;
        case 22:
          a = null !== e.memoizedState;
          var s = null !== n && null !== n.memoizedState,
            c = _u,
            f = xu;
          if (_u = c || a, xu = f || s, $u(t, e), xu = f, _u = c, Wu(e), 8192 & r) e: for (t = e
            .stateNode, t._visibility = a ? -2 & t._visibility : 1 | t._visibility, a && (
              null === n || s || _u || xu || Ku(e)), n = null, t = e;;) {
            if (5 === t.tag || 26 === t.tag) {
              if (null === n) {
                s = n = t;
                try {
                  if (i = s.stateNode, a) "function" == typeof (o = i.style).setProperty ? o
                    .setProperty("display", "none", "important") : o.display = "none";
                  else {
                    u = s.stateNode;
                    var d = s.memoizedProps.style,
                      h = null != d && d.hasOwnProperty("display") ? d.display : null;
                    u.style.display = null == h || "boolean" == typeof h ? "" : ("" + h).trim()
                  }
                } catch (m) {
                  Ec(s, s.return, m)
                }
              }
            } else if (6 === t.tag) {
              if (null === n) {
                s = t;
                try {
                  s.stateNode.nodeValue = a ? "" : s.memoizedProps
                } catch (m) {
                  Ec(s, s.return, m)
                }
              }
            } else if (18 === t.tag) {
              if (null === n) {
                s = t;
                try {
                  var p = s.stateNode;
                  a ? _f(p, !0) : _f(s.stateNode, !1)
                } catch (m) {
                  Ec(s, s.return, m)
                }
              }
            } else if ((22 !== t.tag && 23 !== t.tag || null === t.memoizedState || t === e) &&
              null !== t.child) {
              t.child.return = t, t = t.child;
              continue
            }
            if (t === e) break e;
            for (; null === t.sibling;) {
              if (null === t.return || t.return === e) break e;
              n === t && (n = null), t = t.return
            }
            n === t && (n = null), t.sibling.return = t.return, t = t.sibling
          }
          4 & r && (null !== (r = e.updateQueue) && (null !== (n = r.retryQueue) && (r
            .retryQueue = null, ju(e, n))));
        case 30:
        case 21:
      }
    }

    function Wu(e) {
      var t = e.flags;
      if (2 & t) {
        try {
          for (var n, r = e.return; null !== r;) {
            if (Tu(r)) {
              n = r;
              break
            }
            r = r.return
          }
          if (null == n) throw Error(l(160));
          switch (n.tag) {
            case 27:
              var a = n.stateNode;
              Nu(e, Pu(e), a);
              break;
            case 5:
              var i = n.stateNode;
              32 & n.flags && (Tt(i, ""), n.flags &= -33), Nu(e, Pu(e), i);
              break;
            case 3:
            case 4:
              var o = n.stateNode.containerInfo;
              Cu(e, Pu(e), o);
              break;
            default:
              throw Error(l(161))
          }
        } catch (u) {
          Ec(e, e.return, u)
        }
        e.flags &= -3
      }
      4096 & t && (e.flags &= -4097)
    }

    function Qu(e) {
      if (1024 & e.subtreeFlags)
        for (e = e.child; null !== e;) {
          var t = e;
          Qu(t), 5 === t.tag && 1024 & t.flags && t.stateNode.reset(), e = e.sibling
        }
    }

    function qu(e, t) {
      if (8772 & t.subtreeFlags)
        for (t = t.child; null !== t;) zu(e, t.alternate, t), t = t.sibling
    }

    function Ku(e) {
      for (e = e.child; null !== e;) {
        var t = e;
        switch (t.tag) {
          case 0:
          case 11:
          case 14:
          case 15:
            yu(4, t, t.return), Ku(t);
            break;
          case 1:
            wu(t, t.return);
            var n = t.stateNode;
            "function" == typeof n.componentWillUnmount && vu(t, t.return, n), Ku(t);
            break;
          case 27:
            Ff(t.stateNode);
          case 26:
          case 5:
            wu(t, t.return), Ku(t);
            break;
          case 22:
            null === t.memoizedState && Ku(t);
            break;
          default:
            Ku(t)
        }
        e = e.sibling
      }
    }

    function Xu(e, t, n) {
      for (n = n && !!(8772 & t.subtreeFlags), t = t.child; null !== t;) {
        var r = t.alternate,
          a = e,
          l = t,
          i = l.flags;
        switch (l.tag) {
          case 0:
          case 11:
          case 15:
            Xu(a, l, n), gu(4, l);
            break;
          case 1:
            if (Xu(a, l, n), "function" == typeof (a = (r = l).stateNode).componentDidMount) try {
              a.componentDidMount()
            } catch (s) {
              Ec(r, r.return, s)
            }
            if (null !== (a = (r = l).updateQueue)) {
              var o = r.stateNode;
              try {
                var u = a.shared.hiddenCallbacks;
                if (null !== u)
                  for (a.shared.hiddenCallbacks = null, a = 0; a < u.length; a++) Pl(u[a], o)
              } catch (s) {
                Ec(r, r.return, s)
              }
            }
            n && 64 & i && bu(l), ku(l, l.return);
            break;
          case 27:
            Lu(l);
          case 26:
          case 5:
            Xu(a, l, n), n && null === r && 4 & i && Su(l), ku(l, l.return);
            break;
          case 12:
            Xu(a, l, n);
            break;
          case 31:
            Xu(a, l, n), n && 4 & i && Ru(a, l);
            break;
          case 13:
            Xu(a, l, n), n && 4 & i && Uu(a, l);
            break;
          case 22:
            null === l.memoizedState && Xu(a, l, n), ku(l, l.return);
            break;
          case 30:
            break;
          default:
            Xu(a, l, n)
        }
        t = t.sibling
      }
    }

    function Yu(e, t) {
      var n = null;
      null !== e && null !== e.memoizedState && null !== e.memoizedState.cachePool && (n = e
          .memoizedState.cachePool.pool), e = null, null !== t.memoizedState && null !== t
        .memoizedState.cachePool && (e = t.memoizedState.cachePool.pool), e !== n && (null != e &&
          e.refCount++, null != n && Ra(n))
    }

    function Zu(e, t) {
      e = null, null !== t.alternate && (e = t.alternate.memoizedState.cache), (t = t
        .memoizedState.cache) !== e && (t.refCount++, null != e && Ra(e))
    }

    function Ju(e, t, n, r) {
      if (10256 & t.subtreeFlags)
        for (t = t.child; null !== t;) es(e, t, n, r), t = t.sibling
    }

    function es(e, t, n, r) {
      var a = t.flags;
      switch (t.tag) {
        case 0:
        case 11:
        case 15:
          Ju(e, t, n, r), 2048 & a && gu(9, t);
          break;
        case 1:
        case 31:
        case 13:
        default:
          Ju(e, t, n, r);
          break;
        case 3:
          Ju(e, t, n, r), 2048 & a && (e = null, null !== t.alternate && (e = t.alternate
            .memoizedState.cache), (t = t.memoizedState.cache) !== e && (t.refCount++, null !=
            e && Ra(e)));
          break;
        case 12:
          if (2048 & a) {
            Ju(e, t, n, r), e = t.stateNode;
            try {
              var l = t.memoizedProps,
                i = l.id,
                o = l.onPostCommit;
              "function" == typeof o && o(i, null === t.alternate ? "mount" : "update", e
                .passiveEffectDuration, -0)
            } catch (u) {
              Ec(t, t.return, u)
            }
          } else Ju(e, t, n, r);
          break;
        case 23:
          break;
        case 22:
          l = t.stateNode, i = t.alternate, null !== t.memoizedState ? 2 & l._visibility ? Ju(e,
            t, n, r) : ns(e, t) : 2 & l._visibility ? Ju(e, t, n, r) : (l._visibility |= 2, ts(
            e, t, n, r, !!(10256 & t.subtreeFlags) || !1)), 2048 & a && Yu(i, t);
          break;
        case 24:
          Ju(e, t, n, r), 2048 & a && Zu(t.alternate, t)
      }
    }

    function ts(e, t, n, r, a) {
      for (a = a && (!!(10256 & t.subtreeFlags) || !1), t = t.child; null !== t;) {
        var l = e,
          i = t,
          o = n,
          u = r,
          s = i.flags;
        switch (i.tag) {
          case 0:
          case 11:
          case 15:
            ts(l, i, o, u, a), gu(8, i);
            break;
          case 23:
            break;
          case 22:
            var c = i.stateNode;
            null !== i.memoizedState ? 2 & c._visibility ? ts(l, i, o, u, a) : ns(l, i) : (c
              ._visibility |= 2, ts(l, i, o, u, a)), a && 2048 & s && Yu(i.alternate, i);
            break;
          case 24:
            ts(l, i, o, u, a), a && 2048 & s && Zu(i.alternate, i);
            break;
          default:
            ts(l, i, o, u, a)
        }
        t = t.sibling
      }
    }

    function ns(e, t) {
      if (10256 & t.subtreeFlags)
        for (t = t.child; null !== t;) {
          var n = e,
            r = t,
            a = r.flags;
          switch (r.tag) {
            case 22:
              ns(n, r), 2048 & a && Yu(r.alternate, r);
              break;
            case 24:
              ns(n, r), 2048 & a && Zu(r.alternate, r);
              break;
            default:
              ns(n, r)
          }
          t = t.sibling
        }
    }
    var rs = 8192;

    function as(e, t, n) {
      if (e.subtreeFlags & rs)
        for (e = e.child; null !== e;) ls(e, t, n), e = e.sibling
    }

    function ls(e, t, n) {
      switch (e.tag) {
        case 26:
          as(e, t, n), e.flags & rs && null !== e.memoizedState && function (e, t, n, r) {
            if (!("stylesheet" !== n.type || "string" == typeof r.media && !1 === matchMedia(r
                .media).matches || 4 & n.state.loading)) {
              if (null === n.instance) {
                var a = Qf(r.href),
                  l = t.querySelector(qf(a));
                if (l) return null !== (t = l._p) && "object" == typeof t && "function" ==
                  typeof t.then && (e.count++, e = od.bind(e), t.then(e, e)), n.state
                  .loading |= 4, n.instance = l, void et(l);
                l = t.ownerDocument || t, r = Kf(r), (a = Rf.get(a)) && ed(r, a), et(l = l
                  .createElement("link"));
                var i = l;
                i._p = new Promise(function (e, t) {
                  i.onload = e, i.onerror = t
                }), hf(l, "link", r), n.instance = l
              }
              null === e.stylesheets && (e.stylesheets = new Map), e.stylesheets.set(n, t), (t =
                n.state.preload) && !(3 & n.state.loading) && (e.count++, n = od.bind(e), t
                .addEventListener("load", n), t.addEventListener("error", n))
            }
          }(n, Vu, e.memoizedState, e.memoizedProps);
          break;
        case 5:
        default:
          as(e, t, n);
          break;
        case 3:
        case 4:
          var r = Vu;
          Vu = jf(e.stateNode.containerInfo), as(e, t, n), Vu = r;
          break;
        case 22:
          null === e.memoizedState && (null !== (r = e.alternate) && null !== r.memoizedState ? (
            r = rs, rs = 16777216, as(e, t, n), rs = r) : as(e, t, n))
      }
    }

    function is(e) {
      var t = e.alternate;
      if (null !== t && null !== (e = t.child)) {
        t.child = null;
        do {
          t = e.sibling, e.sibling = null, e = t
        } while (null !== e)
      }
    }

    function os(e) {
      var t = e.deletions;
      if (16 & e.flags) {
        if (null !== t)
          for (var n = 0; n < t.length; n++) {
            var r = t[n];
            Ou = r, cs(r, e)
          }
        is(e)
      }
      if (10256 & e.subtreeFlags)
        for (e = e.child; null !== e;) us(e), e = e.sibling
    }

    function us(e) {
      switch (e.tag) {
        case 0:
        case 11:
        case 15:
          os(e), 2048 & e.flags && yu(9, e, e.return);
          break;
        case 3:
        case 12:
        default:
          os(e);
          break;
        case 22:
          var t = e.stateNode;
          null !== e.memoizedState && 2 & t._visibility && (null === e.return || 13 !== e.return
            .tag) ? (t._visibility &= -3, ss(e)) : os(e)
      }
    }

    function ss(e) {
      var t = e.deletions;
      if (16 & e.flags) {
        if (null !== t)
          for (var n = 0; n < t.length; n++) {
            var r = t[n];
            Ou = r, cs(r, e)
          }
        is(e)
      }
      for (e = e.child; null !== e;) {
        switch ((t = e).tag) {
          case 0:
          case 11:
          case 15:
            yu(8, t, t.return), ss(t);
            break;
          case 22:
            2 & (n = t.stateNode)._visibility && (n._visibility &= -3, ss(t));
            break;
          default:
            ss(t)
        }
        e = e.sibling
      }
    }

    function cs(e, t) {
      for (; null !== Ou;) {
        var n = Ou;
        switch (n.tag) {
          case 0:
          case 11:
          case 15:
            yu(8, n, t);
            break;
          case 23:
          case 22:
            if (null !== n.memoizedState && null !== n.memoizedState.cachePool) {
              var r = n.memoizedState.cachePool.pool;
              null != r && r.refCount++
            }
            break;
          case 24:
            Ra(n.memoizedState.cache)
        }
        if (null !== (r = n.child)) r.return = n, Ou = r;
        else e: for (n = e; null !== Ou;) {
          var a = (r = Ou).sibling,
            l = r.return;
          if (Iu(r), r === n) {
            Ou = null;
            break e
          }
          if (null !== a) {
            a.return = l, Ou = a;
            break e
          }
          Ou = l
        }
      }
    }
    var fs = {
        getCacheForType: function (e) {
          var t = Aa(Ma),
            n = t.data.get(e);
          return void 0 === n && (n = e(), t.data.set(e, n)), n
        },
        cacheSignal: function () {
          return Aa(Ma).controller.signal
        }
      },
      ds = "function" == typeof WeakMap ? WeakMap : Map,
      hs = 0,
      ps = null,
      ms = null,
      gs = 0,
      ys = 0,
      bs = null,
      vs = !1,
      ks = !1,
      ws = !1,
      Ss = 0,
      Es = 0,
      Ts = 0,
      Ps = 0,
      Cs = 0,
      Ns = 0,
      Ls = 0,
      _s = null,
      xs = null,
      Hs = !1,
      As = 0,
      Os = 0,
      zs = 1 / 0,
      Is = null,
      Bs = null,
      Ds = 0,
      Ms = null,
      Fs = null,
      Rs = 0,
      Us = 0,
      js = null,
      $s = null,
      Vs = 0,
      Gs = null;

    function Ws() {
      return 2 & hs && 0 !== gs ? gs & -gs : null !== z.T ? jc() : Me()
    }

    function Qs() {
      if (0 === Ns)
        if (536870912 & gs && !fa) Ns = 536870912;
        else {
          var e = Te;
          !(3932160 & (Te <<= 1)) && (Te = 262144), Ns = e
        } return null !== (e = Al.current) && (e.flags |= 32), Ns
    }

    function qs(e, t, n) {
      (e !== ps || 2 !== ys && 9 !== ys) && null === e.cancelPendingCommit || (tc(e, 0), Zs(e, gs,
        Ns, !1)), Ae(e, n), 2 & hs && e === ps || (e === ps && (!(2 & hs) && (Ps |= n), 4 ===
        Es && Zs(e, gs, Ns, !1)), Ic(e))
    }

    function Ks(e, t, n) {
      if (6 & hs) throw Error(l(327));
      for (var r = !n && !(127 & t) && 0 === (t & e.expiredLanes) || Le(e, t), a = r ? function (
          e, t) {
          var n = hs;
          hs |= 2;
          var r = ac(),
            a = lc();
          ps !== e || gs !== t ? (Is = null, zs = ue() + 500, tc(e, t)) : ks = Le(e, t);
          e: for (;;) try {
            if (0 !== ys && null !== ms) {
              t = ms;
              var i = bs;
              t: switch (ys) {
                case 1:
                  ys = 0, bs = null, dc(e, t, i, 1);
                  break;
                case 2:
                case 9:
                  if (tl(i)) {
                    ys = 0, bs = null, fc(t);
                    break
                  }
                  t = function () {
                    2 !== ys && 9 !== ys || ps !== e || (ys = 7), Ic(e)
                  }, i.then(t, t);
                  break e;
                case 3:
                  ys = 7;
                  break e;
                case 4:
                  ys = 5;
                  break e;
                case 7:
                  tl(i) ? (ys = 0, bs = null, fc(t)) : (ys = 0, bs = null, dc(e, t, i,
                  7));
                  break;
                case 5:
                  var o = null;
                  switch (ms.tag) {
                    case 26:
                      o = ms.memoizedState;
                    case 5:
                    case 27:
                      var u = ms;
                      if (o ? ld(o) : u.stateNode.complete) {
                        ys = 0, bs = null;
                        var s = u.sibling;
                        if (null !== s) ms = s;
                        else {
                          var c = u.return;
                          null !== c ? (ms = c, hc(c)) : ms = null
                        }
                        break t
                      }
                  }
                  ys = 0, bs = null, dc(e, t, i, 5);
                  break;
                case 6:
                  ys = 0, bs = null, dc(e, t, i, 6);
                  break;
                case 8:
                  ec(), Es = 6;
                  break e;
                default:
                  throw Error(l(462))
              }
            }
            sc();
            break
          } catch (f) {
            nc(e, f)
          }
          return Ta = Ea = null, z.H = r, z.A = a, hs = n, null !== ms ? 0 : (ps = null, gs = 0,
            xr(), Es)
        }(e, t) : oc(e, t, !0), i = r;;) {
        if (0 === a) {
          ks && !r && Zs(e, t, 0, !1);
          break
        }
        if (n = e.current.alternate, !i || Ys(n)) {
          if (2 === a) {
            if (i = t, e.errorRecoveryDisabledLanes & i) var o = 0;
            else o = 0 !== (o = -536870913 & e.pendingLanes) ? o : 536870912 & o ? 536870912 : 0;
            if (0 !== o) {
              t = o;
              e: {
                var u = e;a = _s;
                var s = u.current.memoizedState.isDehydrated;
                if (s && (tc(u, o).flags |= 256), 2 !== (o = oc(u, o, !1))) {
                  if (ws && !s) {
                    u.errorRecoveryDisabledLanes |= i, Ps |= i, a = 4;
                    break e
                  }
                  i = xs, xs = a, null !== i && (null === xs ? xs = i : xs.push.apply(xs, i))
                }
                a = o
              }
              if (i = !1, 2 !== a) continue
            }
          }
          if (1 === a) {
            tc(e, 0), Zs(e, t, 0, !0);
            break
          }
          e: {
            switch (r = e, i = a) {
              case 0:
              case 1:
                throw Error(l(345));
              case 4:
                if ((4194048 & t) !== t) break;
              case 6:
                Zs(r, t, Ns, !vs);
                break e;
              case 2:
                xs = null;
                break;
              case 3:
              case 5:
                break;
              default:
                throw Error(l(329))
            }
            if ((62914560 & t) === t && 10 < (a = As + 300 - ue())) {
              if (Zs(r, t, Ns, !vs), 0 !== Ne(r, 0, !0)) break e;
              Rs = t, r.timeoutHandle = Sf(Xs.bind(null, r, n, xs, Is, Hs, t, Ns, Ps, Ls, vs, i,
                "Throttled", -0, 0), a)
            } else Xs(r, n, xs, Is, Hs, t, Ns, Ps, Ls, vs, i, null, -0, 0)
          }
          break
        }
        a = oc(e, t, !1), i = !1
      }
      Ic(e)
    }

    function Xs(e, t, n, r, a, l, i, o, u, s, c, f, d, h) {
      if (e.timeoutHandle = -1, 8192 & (f = t.subtreeFlags) || !(16785408 & ~f)) {
        ls(t, l, f = {
          stylesheets: null,
          count: 0,
          imgCount: 0,
          imgBytes: 0,
          suspenseyImages: [],
          waitingForImages: !0,
          waitingForViewTransition: !1,
          unsuspend: At
        });
        var p = (62914560 & l) === l ? As - ue() : (4194048 & l) === l ? Os - ue() : 0;
        if (null !== (p = function (e, t) {
            return e.stylesheets && 0 === e.count && sd(e, e.stylesheets), 0 < e.count || 0 < e
              .imgCount ? function (n) {
                var r = setTimeout(function () {
                  if (e.stylesheets && sd(e, e.stylesheets), e.unsuspend) {
                    var t = e.unsuspend;
                    e.unsuspend = null, t()
                  }
                }, 6e4 + t);
                0 < e.imgBytes && 0 === id && (id = 62500 * function () {
                  if ("function" == typeof performance.getEntriesByType) {
                    for (var e = 0, t = 0, n = performance.getEntriesByType("resource"), r =
                        0; r < n.length; r++) {
                      var a = n[r],
                        l = a.transferSize,
                        i = a.initiatorType,
                        o = a.duration;
                      if (l && o && pf(i)) {
                        for (i = 0, o = a.responseEnd, r += 1; r < n.length; r++) {
                          var u = n[r],
                            s = u.startTime;
                          if (s > o) break;
                          var c = u.transferSize,
                            f = u.initiatorType;
                          c && pf(f) && (i += c * ((u = u.responseEnd) < o ? 1 : (o - s) / (
                            u - s)))
                        }
                        if (--r, t += 8 * (l + i) / (a.duration / 1e3), 10 < ++e) break
                      }
                    }
                    if (0 < e) return t / e / 1e6
                  }
                  return navigator.connection && "number" == typeof (e = navigator
                    .connection.downlink) ? e : 5
                }());
                var a = setTimeout(function () {
                  if (e.waitingForImages = !1, 0 === e.count && (e.stylesheets && sd(e, e
                      .stylesheets), e.unsuspend)) {
                    var t = e.unsuspend;
                    e.unsuspend = null, t()
                  }
                }, (e.imgBytes > id ? 50 : 800) + t);
                return e.unsuspend = n,
                  function () {
                    e.unsuspend = null, clearTimeout(r), clearTimeout(a)
                  }
              } : null
          }(f, p))) return Rs = l, e.cancelPendingCommit = p(mc.bind(null, e, t, l, n, r, a, i, o,
          u, c, f, null, d, h)), void Zs(e, l, i, !s)
      }
      mc(e, t, l, n, r, a, i, o, u)
    }

    function Ys(e) {
      for (var t = e;;) {
        var n = t.tag;
        if ((0 === n || 11 === n || 15 === n) && 16384 & t.flags && (null !== (n = t
            .updateQueue) && null !== (n = n.stores)))
          for (var r = 0; r < n.length; r++) {
            var a = n[r],
              l = a.getSnapshot;
            a = a.value;
            try {
              if (!Zn(l(), a)) return !1
            } catch (i) {
              return !1
            }
          }
        if (n = t.child, 16384 & t.subtreeFlags && null !== n) n.return = t, t = n;
        else {
          if (t === e) break;
          for (; null === t.sibling;) {
            if (null === t.return || t.return === e) return !0;
            t = t.return
          }
          t.sibling.return = t.return, t = t.sibling
        }
      }
      return !0
    }

    function Zs(e, t, n, r) {
      t &= ~Cs, t &= ~Ps, e.suspendedLanes |= t, e.pingedLanes &= ~t, r && (e.warmLanes |= t), r =
        e.expirationTimes;
      for (var a = t; 0 < a;) {
        var l = 31 - ke(a),
          i = 1 << l;
        r[l] = -1, a &= ~i
      }
      0 !== n && Oe(e, n, t)
    }

    function Js() {
      return !!(6 & hs) || (Bc(0, !1), !1)
    }

    function ec() {
      if (null !== ms) {
        if (0 === ys) var e = ms.return;
        else Ta = Ea = null, ii(e = ms), ol = null, ul = 0, e = ms;
        for (; null !== e;) mu(e.alternate, e), e = e.return;
        ms = null
      }
    }

    function tc(e, t) {
      var n = e.timeoutHandle; - 1 !== n && (e.timeoutHandle = -1, Ef(n)), null !== (n = e
          .cancelPendingCommit) && (e.cancelPendingCommit = null, n()), Rs = 0, ec(), ps = e, ms =
        n = Rr(e.current, null), gs = t, ys = 0, bs = null, vs = !1, ks = Le(e, t), ws = !1, Ls =
        Ns = Cs = Ps = Ts = Es = 0, xs = _s = null, Hs = !1, 8 & t && (t |= 32 & t);
      var r = e.entangledLanes;
      if (0 !== r)
        for (e = e.entanglements, r &= t; 0 < r;) {
          var a = 31 - ke(r),
            l = 1 << a;
          t |= e[a], r &= ~l
        }
      return Ss = t, xr(), n
    }

    function nc(e, t) {
      jl = null, z.H = mo, t === Ya || t === Ja ? (t = ll(), ys = 3) : t === Za ? (t = ll(), ys =
          4) : ys = t === Ao ? 8 : null !== t && "object" == typeof t && "function" == typeof t
        .then ? 6 : 1, bs = t, null === ms && (Es = 1, No(e, qr(t, e.current)))
    }

    function rc() {
      var e = Al.current;
      return null === e || ((4194048 & gs) === gs ? null === Ol : !!((62914560 & gs) === gs ||
        536870912 & gs) && e === Ol)
    }

    function ac() {
      var e = z.H;
      return z.H = mo, null === e ? mo : e
    }

    function lc() {
      var e = z.A;
      return z.A = fs, e
    }

    function ic() {
      Es = 4, vs || (4194048 & gs) !== gs && null !== Al.current || (ks = !0), !(134217727 &
        Ts) && !(134217727 & Ps) || null === ps || Zs(ps, gs, Ns, !1)
    }

    function oc(e, t, n) {
      var r = hs;
      hs |= 2;
      var a = ac(),
        l = lc();
      ps === e && gs === t || (Is = null, tc(e, t)), t = !1;
      var i = Es;
      e: for (;;) try {
        if (0 !== ys && null !== ms) {
          var o = ms,
            u = bs;
          switch (ys) {
            case 8:
              ec(), i = 6;
              break e;
            case 3:
            case 2:
            case 9:
            case 6:
              null === Al.current && (t = !0);
              var s = ys;
              if (ys = 0, bs = null, dc(e, o, u, s), n && ks) {
                i = 0;
                break e
              }
              break;
            default:
              s = ys, ys = 0, bs = null, dc(e, o, u, s)
          }
        }
        uc(), i = Es;
        break
      } catch (c) {
        nc(e, c)
      }
      return t && e.shellSuspendCounter++, Ta = Ea = null, hs = r, z.H = a, z.A = l, null ===
        ms && (ps = null, gs = 0, xr()), i
    }

    function uc() {
      for (; null !== ms;) cc(ms)
    }

    function sc() {
      for (; null !== ms && !ie();) cc(ms)
    }

    function cc(e) {
      var t = iu(e.alternate, e, Ss);
      e.memoizedProps = e.pendingProps, null === t ? hc(e) : ms = t
    }

    function fc(e) {
      var t = e,
        n = t.alternate;
      switch (t.tag) {
        case 15:
        case 0:
          t = Go(n, t, t.pendingProps, t.type, void 0, gs);
          break;
        case 11:
          t = Go(n, t, t.pendingProps, t.type.render, t.ref, gs);
          break;
        case 5:
          ii(t);
        default:
          mu(n, t), t = iu(n, t = ms = Ur(t, Ss), Ss)
      }
      e.memoizedProps = e.pendingProps, null === t ? hc(e) : ms = t
    }

    function dc(e, t, n, r) {
      Ta = Ea = null, ii(t), ol = null, ul = 0;
      var a = t.return;
      try {
        if (function (e, t, n, r, a) {
            if (n.flags |= 32768, null !== r && "object" == typeof r && "function" == typeof r
              .then) {
              if (null !== (t = n.alternate) && _a(t, n, a, !0), null !== (n = Al.current)) {
                switch (n.tag) {
                  case 31:
                  case 13:
                    return null === Ol ? ic() : null === n.alternate && 0 === Es && (Es = 3), n
                      .flags &= -257, n.flags |= 65536, n.lanes = a, r === el ? n.flags |= 16384 :
                      (null === (t = n.updateQueue) ? n.updateQueue = new Set([r]) : t.add(r), Tc(
                        e, r, a)), !1;
                  case 22:
                    return n.flags |= 65536, r === el ? n.flags |= 16384 : (null === (t = n
                        .updateQueue) ? (t = {
                        transitions: null,
                        markerInstances: null,
                        retryQueue: new Set([r])
                      }, n.updateQueue = t) : null === (n = t.retryQueue) ? t.retryQueue =
                      new Set([r]) : n.add(r), Tc(e, r, a)), !1
                }
                throw Error(l(435, n.tag))
              }
              return Tc(e, r, a), ic(), !1
            }
            if (fa) return null !== (t = Al.current) ? (!(65536 & t.flags) && (t.flags |= 256), t
              .flags |= 65536, t.lanes = a, r !== pa && wa(qr(e = Error(l(422), {
                cause: r
              }), n))) : (r !== pa && wa(qr(t = Error(l(423), {
                cause: r
              }), n)), (e = e.current.alternate).flags |= 65536, a &= -a, e.lanes |= a, r =
              qr(r, n), wl(e, a = _o(e.stateNode, r, a)), 4 !== Es && (Es = 2)), !1;
            var i = Error(l(520), {
              cause: r
            });
            if (i = qr(i, n), null === _s ? _s = [i] : _s.push(i), 4 !== Es && (Es = 2), null ===
              t) return !0;
            r = qr(r, n), n = t;
            do {
              switch (n.tag) {
                case 3:
                  return n.flags |= 65536, e = a & -a, n.lanes |= e, wl(n, e = _o(n.stateNode, r,
                    e)), !1;
                case 1:
                  if (t = n.type, i = n.stateNode, !(128 & n.flags || "function" != typeof t
                      .getDerivedStateFromError && (null === i || "function" != typeof i
                        .componentDidCatch || null !== Bs && Bs.has(i)))) return n.flags |= 65536,
                    a &= -a, n.lanes |= a, Ho(a = xo(a), e, n, r), wl(n, a), !1
              }
              n = n.return
            } while (null !== n);
            return !1
          }(e, a, t, n, gs)) return Es = 1, No(e, qr(n, e.current)), void(ms = null)
      } catch (i) {
        if (null !== a) throw ms = a, i;
        return Es = 1, No(e, qr(n, e.current)), void(ms = null)
      }
      32768 & t.flags ? (fa || 1 === r ? e = !0 : ks || 536870912 & gs ? e = !1 : (vs = e = !0, (
        2 === r || 9 === r || 3 === r || 6 === r) && (null !== (r = Al.current) && 13 === r
        .tag && (r.flags |= 16384))), pc(t, e)) : hc(t)
    }

    function hc(e) {
      var t = e;
      do {
        if (32768 & t.flags) return void pc(t, vs);
        e = t.return;
        var n = hu(t.alternate, t, Ss);
        if (null !== n) return void(ms = n);
        if (null !== (t = t.sibling)) return void(ms = t);
        ms = t = e
      } while (null !== t);
      0 === Es && (Es = 5)
    }

    function pc(e, t) {
      do {
        var n = pu(e.alternate, e);
        if (null !== n) return n.flags &= 32767, void(ms = n);
        if (null !== (n = e.return) && (n.flags |= 32768, n.subtreeFlags = 0, n.deletions = null),
          !t && null !== (e = e.sibling)) return void(ms = e);
        ms = e = n
      } while (null !== e);
      Es = 6, ms = null
    }

    function mc(e, t, n, r, a, i, o, u, s) {
      e.cancelPendingCommit = null;
      do {
        kc()
      } while (0 !== Ds);
      if (6 & hs) throw Error(l(327));
      if (null !== t) {
        if (t === e.current) throw Error(l(177));
        if (i = t.lanes | t.childLanes, function (e, t, n, r, a, l) {
            var i = e.pendingLanes;
            e.pendingLanes = n, e.suspendedLanes = 0, e.pingedLanes = 0, e.warmLanes = 0, e
              .expiredLanes &= n, e.entangledLanes &= n, e.errorRecoveryDisabledLanes &= n, e
              .shellSuspendCounter = 0;
            var o = e.entanglements,
              u = e.expirationTimes,
              s = e.hiddenUpdates;
            for (n = i & ~n; 0 < n;) {
              var c = 31 - ke(n),
                f = 1 << c;
              o[c] = 0, u[c] = -1;
              var d = s[c];
              if (null !== d)
                for (s[c] = null, c = 0; c < d.length; c++) {
                  var h = d[c];
                  null !== h && (h.lane &= -536870913)
                }
              n &= ~f
            }
            0 !== r && Oe(e, r, 0), 0 !== l && 0 === a && 0 !== e.tag && (e.suspendedLanes |= l &
              ~(i & ~t))
          }(e, n, i |= _r, o, u, s), e === ps && (ms = ps = null, gs = 0), Fs = t, Ms = e, Rs = n,
          Us = i, js = a, $s = r, 10256 & t.subtreeFlags || 10256 & t.flags ? (e.callbackNode =
            null, e.callbackPriority = 0, ae(de, function () {
              return wc(), null
            })) : (e.callbackNode = null, e.callbackPriority = 0), r = !!(13878 & t.flags),
          13878 & t.subtreeFlags || r) {
          r = z.T, z.T = null, a = I.p, I.p = 2, o = hs, hs |= 4;
          try {
            ! function (e, t) {
              if (e = e.containerInfo, mf = bd, ar(e = rr(e))) {
                if ("selectionStart" in e) var n = {
                  start: e.selectionStart,
                  end: e.selectionEnd
                };
                else e: {
                  var r = (n = (n = e.ownerDocument) && n.defaultView || window).getSelection &&
                    n.getSelection();
                  if (r && 0 !== r.rangeCount) {
                    n = r.anchorNode;
                    var a = r.anchorOffset,
                      i = r.focusNode;
                    r = r.focusOffset;
                    try {
                      n.nodeType, i.nodeType
                    } catch (g) {
                      n = null;
                      break e
                    }
                    var o = 0,
                      u = -1,
                      s = -1,
                      c = 0,
                      f = 0,
                      d = e,
                      h = null;
                    t: for (;;) {
                      for (var p; d !== n || 0 !== a && 3 !== d.nodeType || (u = o + a), d !==
                        i || 0 !== r && 3 !== d.nodeType || (s = o + r), 3 === d.nodeType && (
                          o += d.nodeValue.length), null !== (p = d.firstChild);) h = d, d =
                      p;
                      for (;;) {
                        if (d === e) break t;
                        if (h === n && ++c === a && (u = o), h === i && ++f === r && (s = o),
                          null !== (p = d.nextSibling)) break;
                        h = (d = h).parentNode
                      }
                      d = p
                    }
                    n = -1 === u || -1 === s ? null : {
                      start: u,
                      end: s
                    }
                  } else n = null
                }
                n = n || {
                  start: 0,
                  end: 0
                }
              } else n = null;
              for (gf = {
                  focusedElem: e,
                  selectionRange: n
                }, bd = !1, Ou = t; null !== Ou;)
                if (e = (t = Ou).child, 1028 & t.subtreeFlags && null !== e) e.return = t, Ou = e;
                else
                  for (; null !== Ou;) {
                    switch (i = (t = Ou).alternate, e = t.flags, t.tag) {
                      case 0:
                      case 11:
                      case 15:
                        if (4 & e && null !== (e = null !== (e = t.updateQueue) ? e.events :
                          null))
                          for (n = 0; n < e.length; n++)(a = e[n]).ref.impl = a.nextImpl;
                        break;
                      case 1:
                        if (1024 & e && null !== i) {
                          e = void 0, n = t, a = i.memoizedProps, i = i.memoizedState, r = n
                            .stateNode;
                          try {
                            var m = Eo(n.type, a);
                            e = r.getSnapshotBeforeUpdate(m, i), r
                              .__reactInternalSnapshotBeforeUpdate = e
                          } catch (y) {
                            Ec(n, n.return, y)
                          }
                        }
                        break;
                      case 3:
                        if (1024 & e)
                          if (9 === (n = (e = t.stateNode.containerInfo).nodeType)) xf(e);
                          else if (1 === n) switch (e.nodeName) {
                          case "HEAD":
                          case "HTML":
                          case "BODY":
                            xf(e);
                            break;
                          default:
                            e.textContent = ""
                        }
                        break;
                      case 5:
                      case 26:
                      case 27:
                      case 6:
                      case 4:
                      case 17:
                        break;
                      default:
                        if (1024 & e) throw Error(l(163))
                    }
                    if (null !== (e = t.sibling)) {
                      e.return = t.return, Ou = e;
                      break
                    }
                    Ou = t.return
                  }
            }(e, t)
          } finally {
            hs = o, I.p = a, z.T = r
          }
        }
        Ds = 1, gc(), yc(), bc()
      }
    }

    function gc() {
      if (1 === Ds) {
        Ds = 0;
        var e = Ms,
          t = Fs,
          n = !!(13878 & t.flags);
        if (13878 & t.subtreeFlags || n) {
          n = z.T, z.T = null;
          var r = I.p;
          I.p = 2;
          var a = hs;
          hs |= 4;
          try {
            Gu(t, e);
            var l = gf,
              i = rr(e.containerInfo),
              o = l.focusedElem,
              u = l.selectionRange;
            if (i !== o && o && o.ownerDocument && nr(o.ownerDocument.documentElement, o)) {
              if (null !== u && ar(o)) {
                var s = u.start,
                  c = u.end;
                if (void 0 === c && (c = s), "selectionStart" in o) o.selectionStart = s, o
                  .selectionEnd = Math.min(c, o.value.length);
                else {
                  var f = o.ownerDocument || document,
                    d = f && f.defaultView || window;
                  if (d.getSelection) {
                    var h = d.getSelection(),
                      p = o.textContent.length,
                      m = Math.min(u.start, p),
                      g = void 0 === u.end ? m : Math.min(u.end, p);
                    !h.extend && m > g && (i = g, g = m, m = i);
                    var y = tr(o, m),
                      b = tr(o, g);
                    if (y && b && (1 !== h.rangeCount || h.anchorNode !== y.node || h
                        .anchorOffset !== y.offset || h.focusNode !== b.node || h.focusOffset !==
                        b.offset)) {
                      var v = f.createRange();
                      v.setStart(y.node, y.offset), h.removeAllRanges(), m > g ? (h.addRange(v), h
                        .extend(b.node, b.offset)) : (v.setEnd(b.node, b.offset), h.addRange(v))
                    }
                  }
                }
              }
              for (f = [], h = o; h = h.parentNode;) 1 === h.nodeType && f.push({
                element: h,
                left: h.scrollLeft,
                top: h.scrollTop
              });
              for ("function" == typeof o.focus && o.focus(), o = 0; o < f.length; o++) {
                var k = f[o];
                k.element.scrollLeft = k.left, k.element.scrollTop = k.top
              }
            }
            bd = !!mf, gf = mf = null
          } finally {
            hs = a, I.p = r, z.T = n
          }
        }
        e.current = t, Ds = 2
      }
    }

    function yc() {
      if (2 === Ds) {
        Ds = 0;
        var e = Ms,
          t = Fs,
          n = !!(8772 & t.flags);
        if (8772 & t.subtreeFlags || n) {
          n = z.T, z.T = null;
          var r = I.p;
          I.p = 2;
          var a = hs;
          hs |= 4;
          try {
            zu(e, t.alternate, t)
          } finally {
            hs = a, I.p = r, z.T = n
          }
        }
        Ds = 3
      }
    }

    function bc() {
      if (4 === Ds || 3 === Ds) {
        Ds = 0, oe();
        var e = Ms,
          t = Fs,
          n = Rs,
          r = $s;
        10256 & t.subtreeFlags || 10256 & t.flags ? Ds = 5 : (Ds = 0, Fs = Ms = null, vc(e, e
          .pendingLanes));
        var a = e.pendingLanes;
        if (0 === a && (Bs = null), De(n), t = t.stateNode, be && "function" == typeof be
          .onCommitFiberRoot) try {
          be.onCommitFiberRoot(ye, t, void 0, !(128 & ~t.current.flags))
        } catch (u) {}
        if (null !== r) {
          t = z.T, a = I.p, I.p = 2, z.T = null;
          try {
            for (var l = e.onRecoverableError, i = 0; i < r.length; i++) {
              var o = r[i];
              l(o.value, {
                componentStack: o.stack
              })
            }
          } finally {
            z.T = t, I.p = a
          }
        }
        3 & Rs && kc(), Ic(e), a = e.pendingLanes, 261930 & n && 42 & a ? e === Gs ? Vs++ : (Vs =
          0, Gs = e) : Vs = 0, Bc(0, !1)
      }
    }

    function vc(e, t) {
      0 === (e.pooledCacheLanes &= t) && (null != (t = e.pooledCache) && (e.pooledCache = null,
        Ra(t)))
    }

    function kc() {
      return gc(), yc(), bc(), wc()
    }

    function wc() {
      if (5 !== Ds) return !1;
      var e = Ms,
        t = Us;
      Us = 0;
      var n = De(Rs),
        r = z.T,
        a = I.p;
      try {
        I.p = 32 > n ? 32 : n, z.T = null, n = js, js = null;
        var i = Ms,
          o = Rs;
        if (Ds = 0, Fs = Ms = null, Rs = 0, 6 & hs) throw Error(l(331));
        var u = hs;
        if (hs |= 4, us(i.current), es(i, i.current, o, n), hs = u, Bc(0, !1), be && "function" ==
          typeof be.onPostCommitFiberRoot) try {
          be.onPostCommitFiberRoot(ye, i)
        } catch (s) {}
        return !0
      } finally {
        I.p = a, z.T = r, vc(e, t)
      }
    }

    function Sc(e, t, n) {
      t = qr(n, t), null !== (e = vl(e, t = _o(e.stateNode, t, 2), 2)) && (Ae(e, 2), Ic(e))
    }

    function Ec(e, t, n) {
      if (3 === e.tag) Sc(e, e, n);
      else
        for (; null !== t;) {
          if (3 === t.tag) {
            Sc(t, e, n);
            break
          }
          if (1 === t.tag) {
            var r = t.stateNode;
            if ("function" == typeof t.type.getDerivedStateFromError || "function" == typeof r
              .componentDidCatch && (null === Bs || !Bs.has(r))) {
              e = qr(n, e), null !== (r = vl(t, n = xo(2), 2)) && (Ho(n, r, t, e), Ae(r, 2), Ic(
                r));
              break
            }
          }
          t = t.return
        }
    }

    function Tc(e, t, n) {
      var r = e.pingCache;
      if (null === r) {
        r = e.pingCache = new ds;
        var a = new Set;
        r.set(t, a)
      } else void 0 === (a = r.get(t)) && (a = new Set, r.set(t, a));
      a.has(n) || (ws = !0, a.add(n), e = Pc.bind(null, e, t, n), t.then(e, e))
    }

    function Pc(e, t, n) {
      var r = e.pingCache;
      null !== r && r.delete(t), e.pingedLanes |= e.suspendedLanes & n, e.warmLanes &= ~n, ps ===
        e && (gs & n) === n && (4 === Es || 3 === Es && (62914560 & gs) === gs && 300 > ue() -
          As ? !(2 & hs) && tc(e, 0) : Cs |= n, Ls === gs && (Ls = 0)), Ic(e)
    }

    function Cc(e, t) {
      0 === t && (t = xe()), null !== (e = Or(e, t)) && (Ae(e, t), Ic(e))
    }

    function Nc(e) {
      var t = e.memoizedState,
        n = 0;
      null !== t && (n = t.retryLane), Cc(e, n)
    }

    function Lc(e, t) {
      var n = 0;
      switch (e.tag) {
        case 31:
        case 13:
          var r = e.stateNode,
            a = e.memoizedState;
          null !== a && (n = a.retryLane);
          break;
        case 19:
          r = e.stateNode;
          break;
        case 22:
          r = e.stateNode._retryCache;
          break;
        default:
          throw Error(l(314))
      }
      null !== r && r.delete(t), Cc(e, n)
    }
    var _c = null,
      xc = null,
      Hc = !1,
      Ac = !1,
      Oc = !1,
      zc = 0;

    function Ic(e) {
      e !== xc && null === e.next && (null === xc ? _c = xc = e : xc = xc.next = e), Ac = !0,
        Hc || (Hc = !0, Pf(function () {
          6 & hs ? ae(ce, Dc) : Mc()
        }))
    }

    function Bc(e, t) {
      if (!Oc && Ac) {
        Oc = !0;
        do {
          for (var n = !1, r = _c; null !== r;) {
            if (!t)
              if (0 !== e) {
                var a = r.pendingLanes;
                if (0 === a) var l = 0;
                else {
                  var i = r.suspendedLanes,
                    o = r.pingedLanes;
                  l = (1 << 31 - ke(42 | e) + 1) - 1, l = 201326741 & (l &= a & ~(i & ~o)) ?
                    201326741 & l | 1 : l ? 2 | l : 0
                }
                0 !== l && (n = !0, Uc(r, l))
              } else l = gs, !(3 & (l = Ne(r, r === ps ? l : 0, null !== r.cancelPendingCommit ||
                -1 !== r.timeoutHandle))) || Le(r, l) || (n = !0, Uc(r, l));
            r = r.next
          }
        } while (n);
        Oc = !1
      }
    }

    function Dc() {
      Mc()
    }

    function Mc() {
      Ac = Hc = !1;
      var e = 0;
      0 !== zc && function () {
        var e = window.event;
        if (e && "popstate" === e.type) return e !== wf && (wf = e, !0);
        return wf = null, !1
      }() && (e = zc);
      for (var t = ue(), n = null, r = _c; null !== r;) {
        var a = r.next,
          l = Fc(r, t);
        0 === l ? (r.next = null, null === n ? _c = a : n.next = a, null === a && (xc = n)) : (n =
          r, (0 !== e || 3 & l) && (Ac = !0)), r = a
      }
      0 !== Ds && 5 !== Ds || Bc(e, !1), 0 !== zc && (zc = 0)
    }

    function Fc(e, t) {
      for (var n = e.suspendedLanes, r = e.pingedLanes, a = e.expirationTimes, l = -62914561 & e
          .pendingLanes; 0 < l;) {
        var i = 31 - ke(l),
          o = 1 << i,
          u = a[i]; - 1 === u ? 0 !== (o & n) && 0 === (o & r) || (a[i] = _e(o, t)) : u <= t && (e
          .expiredLanes |= o), l &= ~o
      }
      if (n = gs, n = Ne(e, e === (t = ps) ? n : 0, null !== e.cancelPendingCommit || -1 !== e
          .timeoutHandle), r = e.callbackNode, 0 === n || e === t && (2 === ys || 9 === ys) ||
        null !== e.cancelPendingCommit) return null !== r && null !== r && le(r), e.callbackNode =
        null, e.callbackPriority = 0;
      if (!(3 & n) || Le(e, n)) {
        if ((t = n & -n) === e.callbackPriority) return t;
        switch (null !== r && le(r), De(n)) {
          case 2:
          case 8:
            n = fe;
            break;
          case 32:
          default:
            n = de;
            break;
          case 268435456:
            n = pe
        }
        return r = Rc.bind(null, e), n = ae(n, r), e.callbackPriority = t, e.callbackNode = n, t
      }
      return null !== r && null !== r && le(r), e.callbackPriority = 2, e.callbackNode = null, 2
    }

    function Rc(e, t) {
      if (0 !== Ds && 5 !== Ds) return e.callbackNode = null, e.callbackPriority = 0, null;
      var n = e.callbackNode;
      if (kc() && e.callbackNode !== n) return null;
      var r = gs;
      return 0 === (r = Ne(e, e === ps ? r : 0, null !== e.cancelPendingCommit || -1 !== e
        .timeoutHandle)) ? null : (Ks(e, r, t), Fc(e, ue()), null != e.callbackNode && e
        .callbackNode === n ? Rc.bind(null, e) : null)
    }

    function Uc(e, t) {
      if (kc()) return null;
      Ks(e, t, !0)
    }

    function jc() {
      if (0 === zc) {
        var e = $a;
        0 === e && (e = Ee, !(261888 & (Ee <<= 1)) && (Ee = 256)), zc = e
      }
      return zc
    }

    function $c(e) {
      return null == e || "symbol" == typeof e || "boolean" == typeof e ? null : "function" ==
        typeof e ? e : Ht("" + e)
    }

    function Vc(e, t) {
      var n = t.ownerDocument.createElement("input");
      return n.name = t.name, n.value = t.value, e.id && n.setAttribute("form", e.id), t
        .parentNode.insertBefore(n, t), e = new FormData(e), n.parentNode.removeChild(n), e
    }
    for (var Gc = 0; Gc < Tr.length; Gc++) {
      var Wc = Tr[Gc];
      Pr(Wc.toLowerCase(), "on" + (Wc[0].toUpperCase() + Wc.slice(1)))
    }
    Pr(gr, "onAnimationEnd"), Pr(yr, "onAnimationIteration"), Pr(br, "onAnimationStart"), Pr(
        "dblclick", "onDoubleClick"), Pr("focusin", "onFocus"), Pr("focusout", "onBlur"), Pr(vr,
        "onTransitionRun"), Pr(kr, "onTransitionStart"), Pr(wr, "onTransitionCancel"), Pr(Sr,
        "onTransitionEnd"), at("onMouseEnter", ["mouseout", "mouseover"]), at("onMouseLeave", [
        "mouseout", "mouseover"
      ]), at("onPointerEnter", ["pointerout", "pointerover"]), at("onPointerLeave", ["pointerout",
        "pointerover"
      ]), rt("onChange", "change click focusin focusout input keydown keyup selectionchange"
        .split(" ")), rt("onSelect",
        "focusout contextmenu dragend focusin keydown keyup mousedown mouseup selectionchange"
        .split(" ")), rt("onBeforeInput", ["compositionend", "keypress", "textInput", "paste"]),
      rt("onCompositionEnd", "compositionend focusout keydown keypress keyup mousedown".split(
        " ")), rt("onCompositionStart",
        "compositionstart focusout keydown keypress keyup mousedown".split(" ")), rt(
        "onCompositionUpdate", "compositionupdate focusout keydown keypress keyup mousedown"
        .split(" "));
    var Qc =
      "abort canplay canplaythrough durationchange emptied encrypted ended error loadeddata loadedmetadata loadstart pause play playing progress ratechange resize seeked seeking stalled suspend timeupdate volumechange waiting"
      .split(" "),
      qc = new Set("beforetoggle cancel close invalid load scroll scrollend toggle".split(" ")
        .concat(Qc));

    function Kc(e, t) {
      t = !!(4 & t);
      for (var n = 0; n < e.length; n++) {
        var r = e[n],
          a = r.event;
        r = r.listeners;
        e: {
          var l = void 0;
          if (t)
            for (var i = r.length - 1; 0 <= i; i--) {
              var o = r[i],
                u = o.instance,
                s = o.currentTarget;
              if (o = o.listener, u !== l && a.isPropagationStopped()) break e;
              l = o, a.currentTarget = s;
              try {
                l(a)
              } catch (c) {
                Cr(c)
              }
              a.currentTarget = null, l = u
            } else
              for (i = 0; i < r.length; i++) {
                if (u = (o = r[i]).instance, s = o.currentTarget, o = o.listener, u !== l && a
                  .isPropagationStopped()) break e;
                l = o, a.currentTarget = s;
                try {
                  l(a)
                } catch (c) {
                  Cr(c)
                }
                a.currentTarget = null, l = u
              }
        }
      }
    }

    function Xc(e, t) {
      var n = t[Ve];
      void 0 === n && (n = t[Ve] = new Set);
      var r = e + "__bubble";
      n.has(r) || (ef(t, e, 2, !1), n.add(r))
    }

    function Yc(e, t, n) {
      var r = 0;
      t && (r |= 4), ef(n, e, r, t)
    }
    var Zc = "_reactListening" + Math.random().toString(36).slice(2);

    function Jc(e) {
      if (!e[Zc]) {
        e[Zc] = !0, tt.forEach(function (t) {
          "selectionchange" !== t && (qc.has(t) || Yc(t, !1, e), Yc(t, !0, e))
        });
        var t = 9 === e.nodeType ? e : e.ownerDocument;
        null === t || t[Zc] || (t[Zc] = !0, Yc("selectionchange", !1, t))
      }
    }

    function ef(e, t, n, r) {
      switch (Pd(t)) {
        case 2:
          var a = vd;
          break;
        case 8:
          a = kd;
          break;
        default:
          a = wd
      }
      n = a.bind(null, t, n, e), a = void 0, !jt || "touchstart" !== t && "touchmove" !== t &&
        "wheel" !== t || (a = !0), r ? void 0 !== a ? e.addEventListener(t, n, {
          capture: !0,
          passive: a
        }) : e.addEventListener(t, n, !0) : void 0 !== a ? e.addEventListener(t, n, {
          passive: a
        }) : e.addEventListener(t, n, !1)
    }

    function tf(e, t, n, r, a) {
      var l = r;
      if (!(1 & t || 2 & t || null === r)) e: for (;;) {
        if (null === r) return;
        var o = r.tag;
        if (3 === o || 4 === o) {
          var u = r.stateNode.containerInfo;
          if (u === a) break;
          if (4 === o)
            for (o = r.return; null !== o;) {
              var s = o.tag;
              if ((3 === s || 4 === s) && o.stateNode.containerInfo === a) return;
              o = o.return
            }
          for (; null !== u;) {
            if (null === (o = Xe(u))) return;
            if (5 === (s = o.tag) || 6 === s || 26 === s || 27 === s) {
              r = l = o;
              continue e
            }
            u = u.parentNode
          }
        }
        r = r.return
      }
      Ft(function () {
        var r = l,
          a = zt(n),
          o = [];
        e: {
          var u = Er.get(e);
          if (void 0 !== u) {
            var s = nn,
              c = e;
            switch (e) {
              case "keypress":
                if (0 === qt(n)) break e;
              case "keydown":
              case "keyup":
                s = bn;
                break;
              case "focusin":
                c = "focus", s = sn;
                break;
              case "focusout":
                c = "blur", s = sn;
                break;
              case "beforeblur":
              case "afterblur":
                s = sn;
                break;
              case "click":
                if (2 === n.button) break e;
              case "auxclick":
              case "dblclick":
              case "mousedown":
              case "mousemove":
              case "mouseup":
              case "mouseout":
              case "mouseover":
              case "contextmenu":
                s = on;
                break;
              case "drag":
              case "dragend":
              case "dragenter":
              case "dragexit":
              case "dragleave":
              case "dragover":
              case "dragstart":
              case "drop":
                s = un;
                break;
              case "touchcancel":
              case "touchend":
              case "touchmove":
              case "touchstart":
                s = kn;
                break;
              case gr:
              case yr:
              case br:
                s = cn;
                break;
              case Sr:
                s = wn;
                break;
              case "scroll":
              case "scrollend":
                s = an;
                break;
              case "wheel":
                s = Sn;
                break;
              case "copy":
              case "cut":
              case "paste":
                s = fn;
                break;
              case "gotpointercapture":
              case "lostpointercapture":
              case "pointercancel":
              case "pointerdown":
              case "pointermove":
              case "pointerout":
              case "pointerover":
              case "pointerup":
                s = vn;
                break;
              case "toggle":
              case "beforetoggle":
                s = En
            }
            var f = !!(4 & t),
              d = !f && ("scroll" === e || "scrollend" === e),
              h = f ? null !== u ? u + "Capture" : null : u;
            f = [];
            for (var p, m = r; null !== m;) {
              var g = m;
              if (p = g.stateNode, 5 !== (g = g.tag) && 26 !== g && 27 !== g || null ===
                p || null === h || null != (g = Rt(m, h)) && f.push(nf(m, g, p)), d) break;
              m = m.return
            }
            0 < f.length && (u = new s(u, c, null, n, a), o.push({
              event: u,
              listeners: f
            }))
          }
        }
        if (!(7 & t)) {
          if (s = "mouseout" === e || "pointerout" === e, (!(u = "mouseover" === e ||
                "pointerover" === e) || n === Ot || !(c = n.relatedTarget || n.fromElement) ||
              !Xe(c) && !c[$e]) && (s || u) && (u = a.window === a ? a : (u = a
              .ownerDocument) ? u.defaultView || u.parentWindow : window, s ? (s = r, null !==
                (c = (c = n.relatedTarget || n.toElement) ? Xe(c) : null) && (d = i(c), f = c
                  .tag, c !== d || 5 !== f && 27 !== f && 6 !== f) && (c = null)) : (s = null,
                c = r), s !== c)) {
            if (f = on, g = "onMouseLeave", h = "onMouseEnter", m = "mouse", "pointerout" !==
              e && "pointerover" !== e || (f = vn, g = "onPointerLeave", h = "onPointerEnter",
                m = "pointer"), d = null == s ? u : Ze(s), p = null == c ? u : Ze(c), (u =
                new f(g, m + "leave", s, n, a)).target = d, u.relatedTarget = p, g = null, Xe(
                a) === r && ((f = new f(h, m + "enter", c, n, a)).target = p, f
                .relatedTarget = d, g = f), d = g, s && c) e: {
              for (f = af, m = c, p = 0, g = h = s; g; g = f(g)) p++;g = 0;
              for (var y = m; y; y = f(y)) g++;
              for (; 0 < p - g;) h = f(h),
              p--;
              for (; 0 < g - p;) m = f(m),
              g--;
              for (; p--;) {
                if (h === m || null !== m && h === m.alternate) {
                  f = h;
                  break e
                }
                h = f(h), m = f(m)
              }
              f = null
            }
            else f = null;
            null !== s && lf(o, u, s, f, !1), null !== c && null !== d && lf(o, d, c, f, !0)
          }
          if ("select" === (s = (u = r ? Ze(r) : window).nodeName && u.nodeName
          .toLowerCase()) || "input" === s && "file" === u.type) var b = Un;
          else if (In(u))
            if (jn) b = Yn;
            else {
              b = Kn;
              var v = qn
            }
          else !(s = u.nodeName) || "input" !== s.toLowerCase() || "checkbox" !== u.type &&
            "radio" !== u.type ? r && Lt(r.elementType) && (b = Un) : b = Xn;
          switch (b && (b = b(e, r)) ? Bn(o, b, n, a) : (v && v(e, u, r), "focusout" === e &&
              r && "number" === u.type && null != r.memoizedProps.value && kt(u, "number", u
                .value)), v = r ? Ze(r) : window, e) {
            case "focusin":
              (In(v) || "true" === v.contentEditable) && (ir = v, or = r, ur = null);
              break;
            case "focusout":
              ur = or = ir = null;
              break;
            case "mousedown":
              sr = !0;
              break;
            case "contextmenu":
            case "mouseup":
            case "dragend":
              sr = !1, cr(o, n, a);
              break;
            case "selectionchange":
              if (lr) break;
            case "keydown":
            case "keyup":
              cr(o, n, a)
          }
          var k;
          if (Pn) e: {
            switch (e) {
              case "compositionstart":
                var w = "onCompositionStart";
                break e;
              case "compositionend":
                w = "onCompositionEnd";
                break e;
              case "compositionupdate":
                w = "onCompositionUpdate";
                break e
            }
            w = void 0
          }
          else On ? Hn(e, n) && (w = "onCompositionEnd") : "keydown" === e && 229 === n
            .keyCode && (w = "onCompositionStart");
          w && (Ln && "ko" !== n.locale && (On || "onCompositionStart" !== w ?
              "onCompositionEnd" === w && On && (k = Qt()) : (Gt = "value" in (Vt = a) ? Vt
                .value : Vt.textContent, On = !0)), 0 < (v = rf(r, w)).length && (w =
              new dn(w, e, null, n, a), o.push({
                event: w,
                listeners: v
              }), k ? w.data = k : null !== (k = An(n)) && (w.data = k))), (k = Nn ?
              function (e, t) {
                switch (e) {
                  case "compositionend":
                    return An(t);
                  case "keypress":
                    return 32 !== t.which ? null : (xn = !0, _n);
                  case "textInput":
                    return (e = t.data) === _n && xn ? null : e;
                  default:
                    return null
                }
              }(e, n) : function (e, t) {
                if (On) return "compositionend" === e || !Pn && Hn(e, t) ? (e = Qt(), Wt =
                  Gt = Vt = null, On = !1, e) : null;
                switch (e) {
                  case "paste":
                  default:
                    return null;
                  case "keypress":
                    if (!(t.ctrlKey || t.altKey || t.metaKey) || t.ctrlKey && t.altKey) {
                      if (t.char && 1 < t.char.length) return t.char;
                      if (t.which) return String.fromCharCode(t.which)
                    }
                    return null;
                  case "compositionend":
                    return Ln && "ko" !== t.locale ? null : t.data
                }
              }(e, n)) && (0 < (w = rf(r, "onBeforeInput")).length && (v = new dn(
              "onBeforeInput", "beforeinput", null, n, a), o.push({
              event: v,
              listeners: w
            }), v.data = k)),
            function (e, t, n, r, a) {
              if ("submit" === t && n && n.stateNode === a) {
                var l = $c((a[je] || null).action),
                  i = r.submitter;
                i && null !== (t = (t = i[je] || null) ? $c(t.formAction) : i.getAttribute(
                  "formAction")) && (l = t, i = null);
                var o = new nn("action", "action", null, r, a);
                e.push({
                  event: o,
                  listeners: [{
                    instance: null,
                    listener: function () {
                      if (r.defaultPrevented) {
                        if (0 !== zc) {
                          var e = i ? Vc(a, i) : new FormData(a);
                          eo(n, {
                            pending: !0,
                            data: e,
                            method: a.method,
                            action: l
                          }, null, e)
                        }
                      } else "function" == typeof l && (o.preventDefault(), e = i ?
                        Vc(a, i) : new FormData(a), eo(n, {
                          pending: !0,
                          data: e,
                          method: a.method,
                          action: l
                        }, l, e))
                    },
                    currentTarget: a
                  }]
                })
              }
            }(o, e, r, n, a)
        }
        Kc(o, t)
      })
    }

    function nf(e, t, n) {
      return {
        instance: e,
        listener: t,
        currentTarget: n
      }
    }

    function rf(e, t) {
      for (var n = t + "Capture", r = []; null !== e;) {
        var a = e,
          l = a.stateNode;
        if (5 !== (a = a.tag) && 26 !== a && 27 !== a || null === l || (null != (a = Rt(e, n)) &&
            r.unshift(nf(e, a, l)), null != (a = Rt(e, t)) && r.push(nf(e, a, l))), 3 === e.tag)
          return r;
        e = e.return
      }
      return []
    }

    function af(e) {
      if (null === e) return null;
      do {
        e = e.return
      } while (e && 5 !== e.tag && 27 !== e.tag);
      return e || null
    }

    function lf(e, t, n, r, a) {
      for (var l = t._reactName, i = []; null !== n && n !== r;) {
        var o = n,
          u = o.alternate,
          s = o.stateNode;
        if (o = o.tag, null !== u && u === r) break;
        5 !== o && 26 !== o && 27 !== o || null === s || (u = s, a ? null != (s = Rt(n, l)) && i
            .unshift(nf(n, s, u)) : a || null != (s = Rt(n, l)) && i.push(nf(n, s, u))), n = n
          .return
      }
      0 !== i.length && e.push({
        event: t,
        listeners: i
      })
    }
    var of = /\r\n?/g, uf = /\u0000|\uFFFD/g;

    function sf(e) {
      return ("string" == typeof e ? e : "" + e).replace(of, "\n").replace(uf, "")
    }

    function cf(e, t) {
      return t = sf(t), sf(e) === t
    }

    function ff(e, t, n, r, a, i) {
      switch (n) {
        case "children":
          "string" == typeof r ? "body" === t || "textarea" === t && "" === r || Tt(e, r) : (
            "number" == typeof r || "bigint" == typeof r) && "body" !== t && Tt(e, "" + r);
          break;
        case "className":
          st(e, "class", r);
          break;
        case "tabIndex":
          st(e, "tabindex", r);
          break;
        case "dir":
        case "role":
        case "viewBox":
        case "width":
        case "height":
          st(e, n, r);
          break;
        case "style":
          Nt(e, r, i);
          break;
        case "data":
          if ("object" !== t) {
            st(e, "data", r);
            break
          }
        case "src":
        case "href":
          if ("" === r && ("a" !== t || "href" !== n)) {
            e.removeAttribute(n);
            break
          }
          if (null == r || "function" == typeof r || "symbol" == typeof r || "boolean" ==
            typeof r) {
            e.removeAttribute(n);
            break
          }
          r = Ht("" + r), e.setAttribute(n, r);
          break;
        case "action":
        case "formAction":
          if ("function" == typeof r) {
            e.setAttribute(n,
              "javascript:throw new Error('A React form was unexpectedly submitted. If you called form.submit() manually, consider using form.requestSubmit() instead. If you\\'re trying to use event.stopPropagation() in a submit event handler, consider also calling event.preventDefault().')"
              );
            break
          }
          if ("function" == typeof i && ("formAction" === n ? ("input" !== t && ff(e, t, "name", a
              .name, a, null), ff(e, t, "formEncType", a.formEncType, a, null), ff(e, t,
              "formMethod", a.formMethod, a, null), ff(e, t, "formTarget", a.formTarget, a,
              null)) : (ff(e, t, "encType", a.encType, a, null), ff(e, t, "method", a.method, a,
              null), ff(e, t, "target", a.target, a, null))), null == r || "symbol" == typeof r ||
            "boolean" == typeof r) {
            e.removeAttribute(n);
            break
          }
          r = Ht("" + r), e.setAttribute(n, r);
          break;
        case "onClick":
          null != r && (e.onclick = At);
          break;
        case "onScroll":
          null != r && Xc("scroll", e);
          break;
        case "onScrollEnd":
          null != r && Xc("scrollend", e);
          break;
        case "dangerouslySetInnerHTML":
          if (null != r) {
            if ("object" != typeof r || !("__html" in r)) throw Error(l(61));
            if (null != (n = r.__html)) {
              if (null != a.children) throw Error(l(60));
              e.innerHTML = n
            }
          }
          break;
        case "multiple":
          e.multiple = r && "function" != typeof r && "symbol" != typeof r;
          break;
        case "muted":
          e.muted = r && "function" != typeof r && "symbol" != typeof r;
          break;
        case "suppressContentEditableWarning":
        case "suppressHydrationWarning":
        case "defaultValue":
        case "defaultChecked":
        case "innerHTML":
        case "ref":
        case "autoFocus":
          break;
        case "xlinkHref":
          if (null == r || "function" == typeof r || "boolean" == typeof r || "symbol" ==
            typeof r) {
            e.removeAttribute("xlink:href");
            break
          }
          n = Ht("" + r), e.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", n);
          break;
        case "contentEditable":
        case "spellCheck":
        case "draggable":
        case "value":
        case "autoReverse":
        case "externalResourcesRequired":
        case "focusable":
        case "preserveAlpha":
          null != r && "function" != typeof r && "symbol" != typeof r ? e.setAttribute(n, "" +
            r) : e.removeAttribute(n);
          break;
        case "inert":
        case "allowFullScreen":
        case "async":
        case "autoPlay":
        case "controls":
        case "default":
        case "defer":
        case "disabled":
        case "disablePictureInPicture":
        case "disableRemotePlayback":
        case "formNoValidate":
        case "hidden":
        case "loop":
        case "noModule":
        case "noValidate":
        case "open":
        case "playsInline":
        case "readOnly":
        case "required":
        case "reversed":
        case "scoped":
        case "seamless":
        case "itemScope":
          r && "function" != typeof r && "symbol" != typeof r ? e.setAttribute(n, "") : e
            .removeAttribute(n);
          break;
        case "capture":
        case "download":
          !0 === r ? e.setAttribute(n, "") : !1 !== r && null != r && "function" != typeof r &&
            "symbol" != typeof r ? e.setAttribute(n, r) : e.removeAttribute(n);
          break;
        case "cols":
        case "rows":
        case "size":
        case "span":
          null != r && "function" != typeof r && "symbol" != typeof r && !isNaN(r) && 1 <= r ? e
            .setAttribute(n, r) : e.removeAttribute(n);
          break;
        case "rowSpan":
        case "start":
          null == r || "function" == typeof r || "symbol" == typeof r || isNaN(r) ? e
            .removeAttribute(n) : e.setAttribute(n, r);
          break;
        case "popover":
          Xc("beforetoggle", e), Xc("toggle", e), ut(e, "popover", r);
          break;
        case "xlinkActuate":
          ct(e, "http://www.w3.org/1999/xlink", "xlink:actuate", r);
          break;
        case "xlinkArcrole":
          ct(e, "http://www.w3.org/1999/xlink", "xlink:arcrole", r);
          break;
        case "xlinkRole":
          ct(e, "http://www.w3.org/1999/xlink", "xlink:role", r);
          break;
        case "xlinkShow":
          ct(e, "http://www.w3.org/1999/xlink", "xlink:show", r);
          break;
        case "xlinkTitle":
          ct(e, "http://www.w3.org/1999/xlink", "xlink:title", r);
          break;
        case "xlinkType":
          ct(e, "http://www.w3.org/1999/xlink", "xlink:type", r);
          break;
        case "xmlBase":
          ct(e, "http://www.w3.org/XML/1998/namespace", "xml:base", r);
          break;
        case "xmlLang":
          ct(e, "http://www.w3.org/XML/1998/namespace", "xml:lang", r);
          break;
        case "xmlSpace":
          ct(e, "http://www.w3.org/XML/1998/namespace", "xml:space", r);
          break;
        case "is":
          ut(e, "is", r);
          break;
        case "innerText":
        case "textContent":
          break;
        default:
          (!(2 < n.length) || "o" !== n[0] && "O" !== n[0] || "n" !== n[1] && "N" !== n[1]) && ut(
            e, n = _t.get(n) || n, r)
      }
    }

    function df(e, t, n, r, a, i) {
      switch (n) {
        case "style":
          Nt(e, r, i);
          break;
        case "dangerouslySetInnerHTML":
          if (null != r) {
            if ("object" != typeof r || !("__html" in r)) throw Error(l(61));
            if (null != (n = r.__html)) {
              if (null != a.children) throw Error(l(60));
              e.innerHTML = n
            }
          }
          break;
        case "children":
          "string" == typeof r ? Tt(e, r) : ("number" == typeof r || "bigint" == typeof r) && Tt(
            e, "" + r);
          break;
        case "onScroll":
          null != r && Xc("scroll", e);
          break;
        case "onScrollEnd":
          null != r && Xc("scrollend", e);
          break;
        case "onClick":
          null != r && (e.onclick = At);
          break;
        case "suppressContentEditableWarning":
        case "suppressHydrationWarning":
        case "innerHTML":
        case "ref":
        case "innerText":
        case "textContent":
          break;
        default:
          nt.hasOwnProperty(n) || ("o" !== n[0] || "n" !== n[1] || (a = n.endsWith("Capture"), t =
            n.slice(2, a ? n.length - 7 : void 0), "function" == typeof (i = null != (i = e[
              je] || null) ? i[n] : null) && e.removeEventListener(t, i, a), "function" !=
            typeof r) ? n in e ? e[n] = r : !0 === r ? e.setAttribute(n, "") : ut(e, n, r) : (
            "function" != typeof i && null !== i && (n in e ? e[n] = null : e.hasAttribute(
              n) && e.removeAttribute(n)), e.addEventListener(t, r, a)))
      }
    }

    function hf(e, t, n) {
      switch (t) {
        case "div":
        case "span":
        case "svg":
        case "path":
        case "a":
        case "g":
        case "p":
        case "li":
          break;
        case "img":
          Xc("error", e), Xc("load", e);
          var r, a = !1,
            i = !1;
          for (r in n)
            if (n.hasOwnProperty(r)) {
              var o = n[r];
              if (null != o) switch (r) {
                case "src":
                  a = !0;
                  break;
                case "srcSet":
                  i = !0;
                  break;
                case "children":
                case "dangerouslySetInnerHTML":
                  throw Error(l(137, t));
                default:
                  ff(e, t, r, o, n, null)
              }
            } return i && ff(e, t, "srcSet", n.srcSet, n, null), void(a && ff(e, t, "src", n.src,
            n, null));
        case "input":
          Xc("invalid", e);
          var u = r = o = i = null,
            s = null,
            c = null;
          for (a in n)
            if (n.hasOwnProperty(a)) {
              var f = n[a];
              if (null != f) switch (a) {
                case "name":
                  i = f;
                  break;
                case "type":
                  o = f;
                  break;
                case "checked":
                  s = f;
                  break;
                case "defaultChecked":
                  c = f;
                  break;
                case "value":
                  r = f;
                  break;
                case "defaultValue":
                  u = f;
                  break;
                case "children":
                case "dangerouslySetInnerHTML":
                  if (null != f) throw Error(l(137, t));
                  break;
                default:
                  ff(e, t, a, f, n, null)
              }
            } return void vt(e, r, u, s, c, o, i, !1);
        case "select":
          for (i in Xc("invalid", e), a = o = r = null, n)
            if (n.hasOwnProperty(i) && null != (u = n[i])) switch (i) {
              case "value":
                r = u;
                break;
              case "defaultValue":
                o = u;
                break;
              case "multiple":
                a = u;
              default:
                ff(e, t, i, u, n, null)
            }
          return t = r, n = o, e.multiple = !!a, void(null != t ? wt(e, !!a, t, !1) : null != n &&
            wt(e, !!a, n, !0));
        case "textarea":
          for (o in Xc("invalid", e), r = i = a = null, n)
            if (n.hasOwnProperty(o) && null != (u = n[o])) switch (o) {
              case "value":
                a = u;
                break;
              case "defaultValue":
                i = u;
                break;
              case "children":
                r = u;
                break;
              case "dangerouslySetInnerHTML":
                if (null != u) throw Error(l(91));
                break;
              default:
                ff(e, t, o, u, n, null)
            }
          return void Et(e, a, i, r);
        case "option":
          for (s in n)
            if (n.hasOwnProperty(s) && null != (a = n[s]))
              if ("selected" === s) e.selected = a && "function" != typeof a && "symbol" !=
                typeof a;
              else ff(e, t, s, a, n, null);
          return;
        case "dialog":
          Xc("beforetoggle", e), Xc("toggle", e), Xc("cancel", e), Xc("close", e);
          break;
        case "iframe":
        case "object":
          Xc("load", e);
          break;
        case "video":
        case "audio":
          for (a = 0; a < Qc.length; a++) Xc(Qc[a], e);
          break;
        case "image":
          Xc("error", e), Xc("load", e);
          break;
        case "details":
          Xc("toggle", e);
          break;
        case "embed":
        case "source":
        case "link":
          Xc("error", e), Xc("load", e);
        case "area":
        case "base":
        case "br":
        case "col":
        case "hr":
        case "keygen":
        case "meta":
        case "param":
        case "track":
        case "wbr":
        case "menuitem":
          for (c in n)
            if (n.hasOwnProperty(c) && null != (a = n[c])) switch (c) {
              case "children":
              case "dangerouslySetInnerHTML":
                throw Error(l(137, t));
              default:
                ff(e, t, c, a, n, null)
            }
          return;
        default:
          if (Lt(t)) {
            for (f in n) n.hasOwnProperty(f) && (void 0 !== (a = n[f]) && df(e, t, f, a, n,
              void 0));
            return
          }
      }
      for (u in n) n.hasOwnProperty(u) && (null != (a = n[u]) && ff(e, t, u, a, n, null))
    }

    function pf(e) {
      switch (e) {
        case "css":
        case "script":
        case "font":
        case "img":
        case "image":
        case "input":
        case "link":
          return !0;
        default:
          return !1
      }
    }
    var mf = null,
      gf = null;

    function yf(e) {
      return 9 === e.nodeType ? e : e.ownerDocument
    }

    function bf(e) {
      switch (e) {
        case "http://www.w3.org/2000/svg":
          return 1;
        case "http://www.w3.org/1998/Math/MathML":
          return 2;
        default:
          return 0
      }
    }

    function vf(e, t) {
      if (0 === e) switch (t) {
        case "svg":
          return 1;
        case "math":
          return 2;
        default:
          return 0
      }
      return 1 === e && "foreignObject" === t ? 0 : e
    }

    function kf(e, t) {
      return "textarea" === e || "noscript" === e || "string" == typeof t.children || "number" ==
        typeof t.children || "bigint" == typeof t.children || "object" == typeof t
        .dangerouslySetInnerHTML && null !== t.dangerouslySetInnerHTML && null != t
        .dangerouslySetInnerHTML.__html
    }
    var wf = null;
    var Sf = "function" == typeof setTimeout ? setTimeout : void 0,
      Ef = "function" == typeof clearTimeout ? clearTimeout : void 0,
      Tf = "function" == typeof Promise ? Promise : void 0,
      Pf = "function" == typeof queueMicrotask ? queueMicrotask : void 0 !== Tf ? function (e) {
        return Tf.resolve(null).then(e).catch(Cf)
      } : Sf;

    function Cf(e) {
      setTimeout(function () {
        throw e
      })
    }

    function Nf(e) {
      return "head" === e
    }

    function Lf(e, t) {
      var n = t,
        r = 0;
      do {
        var a = n.nextSibling;
        if (e.removeChild(n), a && 8 === a.nodeType)
          if ("/$" === (n = a.data) || "/&" === n) {
            if (0 === r) return e.removeChild(a), void $d(t);
            r--
          } else if ("$" === n || "$?" === n || "$~" === n || "$!" === n || "&" === n) r++;
        else if ("html" === n) Ff(e.ownerDocument.documentElement);
        else if ("head" === n) {
          Ff(n = e.ownerDocument.head);
          for (var l = n.firstChild; l;) {
            var i = l.nextSibling,
              o = l.nodeName;
            l[qe] || "SCRIPT" === o || "STYLE" === o || "LINK" === o && "stylesheet" === l.rel
              .toLowerCase() || n.removeChild(l), l = i
          }
        } else "body" === n && Ff(e.ownerDocument.body);
        n = a
      } while (n);
      $d(t)
    }

    function _f(e, t) {
      var n = e;
      e = 0;
      do {
        var r = n.nextSibling;
        if (1 === n.nodeType ? t ? (n._stashedDisplay = n.style.display, n.style.display =
          "none") : (n.style.display = n._stashedDisplay || "", "" === n.getAttribute("style") &&
            n.removeAttribute("style")) : 3 === n.nodeType && (t ? (n._stashedText = n.nodeValue,
            n.nodeValue = "") : n.nodeValue = n._stashedText || ""), r && 8 === r.nodeType)
          if ("/$" === (n = r.data)) {
            if (0 === e) break;
            e--
          } else "$" !== n && "$?" !== n && "$~" !== n && "$!" !== n || e++;
        n = r
      } while (n)
    }

    function xf(e) {
      var t = e.firstChild;
      for (t && 10 === t.nodeType && (t = t.nextSibling); t;) {
        var n = t;
        switch (t = t.nextSibling, n.nodeName) {
          case "HTML":
          case "HEAD":
          case "BODY":
            xf(n), Ke(n);
            continue;
          case "SCRIPT":
          case "STYLE":
            continue;
          case "LINK":
            if ("stylesheet" === n.rel.toLowerCase()) continue
        }
        e.removeChild(n)
      }
    }

    function Hf(e, t) {
      for (; 8 !== e.nodeType;) {
        if ((1 !== e.nodeType || "INPUT" !== e.nodeName || "hidden" !== e.type) && !t)
      return null;
        if (null === (e = zf(e.nextSibling))) return null
      }
      return e
    }

    function Af(e) {
      return "$?" === e.data || "$~" === e.data
    }

    function Of(e) {
      return "$!" === e.data || "$?" === e.data && "loading" !== e.ownerDocument.readyState
    }

    function zf(e) {
      for (; null != e; e = e.nextSibling) {
        var t = e.nodeType;
        if (1 === t || 3 === t) break;
        if (8 === t) {
          if ("$" === (t = e.data) || "$!" === t || "$?" === t || "$~" === t || "&" === t ||
            "F!" === t || "F" === t) break;
          if ("/$" === t || "/&" === t) return null
        }
      }
      return e
    }
    var If = null;

    function Bf(e) {
      e = e.nextSibling;
      for (var t = 0; e;) {
        if (8 === e.nodeType) {
          var n = e.data;
          if ("/$" === n || "/&" === n) {
            if (0 === t) return zf(e.nextSibling);
            t--
          } else "$" !== n && "$!" !== n && "$?" !== n && "$~" !== n && "&" !== n || t++
        }
        e = e.nextSibling
      }
      return null
    }

    function Df(e) {
      e = e.previousSibling;
      for (var t = 0; e;) {
        if (8 === e.nodeType) {
          var n = e.data;
          if ("$" === n || "$!" === n || "$?" === n || "$~" === n || "&" === n) {
            if (0 === t) return e;
            t--
          } else "/$" !== n && "/&" !== n || t++
        }
        e = e.previousSibling
      }
      return null
    }

    function Mf(e, t, n) {
      switch (t = yf(n), e) {
        case "html":
          if (!(e = t.documentElement)) throw Error(l(452));
          return e;
        case "head":
          if (!(e = t.head)) throw Error(l(453));
          return e;
        case "body":
          if (!(e = t.body)) throw Error(l(454));
          return e;
        default:
          throw Error(l(451))
      }
    }

    function Ff(e) {
      for (var t = e.attributes; t.length;) e.removeAttributeNode(t[0]);
      Ke(e)
    }
    var Rf = new Map,
      Uf = new Set;

    function jf(e) {
      return "function" == typeof e.getRootNode ? e.getRootNode() : 9 === e.nodeType ? e : e
        .ownerDocument
    }
    var $f = I.d;
    I.d = {
      f: function () {
        var e = $f.f(),
          t = Js();
        return e || t
      },
      r: function (e) {
        var t = Ye(e);
        null !== t && 5 === t.tag && "form" === t.type ? no(t) : $f.r(e)
      },
      D: function (e) {
        $f.D(e), Gf("dns-prefetch", e, null)
      },
      C: function (e, t) {
        $f.C(e, t), Gf("preconnect", e, t)
      },
      L: function (e, t, n) {
        $f.L(e, t, n);
        var r = Vf;
        if (r && e && t) {
          var a = 'link[rel="preload"][as="' + yt(t) + '"]';
          "image" === t && n && n.imageSrcSet ? (a += '[imagesrcset="' + yt(n.imageSrcSet) +
            '"]', "string" == typeof n.imageSizes && (a += '[imagesizes="' + yt(n
              .imageSizes) + '"]')) : a += '[href="' + yt(e) + '"]';
          var l = a;
          switch (t) {
            case "style":
              l = Qf(e);
              break;
            case "script":
              l = Xf(e)
          }
          Rf.has(l) || (e = h({
              rel: "preload",
              href: "image" === t && n && n.imageSrcSet ? void 0 : e,
              as: t
            }, n), Rf.set(l, e), null !== r.querySelector(a) || "style" === t && r
            .querySelector(qf(l)) || "script" === t && r.querySelector(Yf(l)) || (hf(t = r
              .createElement("link"), "link", e), et(t), r.head.appendChild(t)))
        }
      },
      m: function (e, t) {
        $f.m(e, t);
        var n = Vf;
        if (n && e) {
          var r = t && "string" == typeof t.as ? t.as : "script",
            a = 'link[rel="modulepreload"][as="' + yt(r) + '"][href="' + yt(e) + '"]',
            l = a;
          switch (r) {
            case "audioworklet":
            case "paintworklet":
            case "serviceworker":
            case "sharedworker":
            case "worker":
            case "script":
              l = Xf(e)
          }
          if (!Rf.has(l) && (e = h({
              rel: "modulepreload",
              href: e
            }, t), Rf.set(l, e), null === n.querySelector(a))) {
            switch (r) {
              case "audioworklet":
              case "paintworklet":
              case "serviceworker":
              case "sharedworker":
              case "worker":
              case "script":
                if (n.querySelector(Yf(l))) return
            }
            hf(r = n.createElement("link"), "link", e), et(r), n.head.appendChild(r)
          }
        }
      },
      X: function (e, t) {
        $f.X(e, t);
        var n = Vf;
        if (n && e) {
          var r = Je(n).hoistableScripts,
            a = Xf(e),
            l = r.get(a);
          l || ((l = n.querySelector(Yf(a))) || (e = h({
            src: e,
            async: !0
          }, t), (t = Rf.get(a)) && td(e, t), et(l = n.createElement("script")), hf(l,
            "link", e), n.head.appendChild(l)), l = {
            type: "script",
            instance: l,
            count: 1,
            state: null
          }, r.set(a, l))
        }
      },
      S: function (e, t, n) {
        $f.S(e, t, n);
        var r = Vf;
        if (r && e) {
          var a = Je(r).hoistableStyles,
            l = Qf(e);
          t = t || "default";
          var i = a.get(l);
          if (!i) {
            var o = {
              loading: 0,
              preload: null
            };
            if (i = r.querySelector(qf(l))) o.loading = 5;
            else {
              e = h({
                rel: "stylesheet",
                href: e,
                "data-precedence": t
              }, n), (n = Rf.get(l)) && ed(e, n);
              var u = i = r.createElement("link");
              et(u), hf(u, "link", e), u._p = new Promise(function (e, t) {
                u.onload = e, u.onerror = t
              }), u.addEventListener("load", function () {
                o.loading |= 1
              }), u.addEventListener("error", function () {
                o.loading |= 2
              }), o.loading |= 4, Jf(i, t, r)
            }
            i = {
              type: "stylesheet",
              instance: i,
              count: 1,
              state: o
            }, a.set(l, i)
          }
        }
      },
      M: function (e, t) {
        $f.M(e, t);
        var n = Vf;
        if (n && e) {
          var r = Je(n).hoistableScripts,
            a = Xf(e),
            l = r.get(a);
          l || ((l = n.querySelector(Yf(a))) || (e = h({
            src: e,
            async: !0,
            type: "module"
          }, t), (t = Rf.get(a)) && td(e, t), et(l = n.createElement("script")), hf(l,
            "link", e), n.head.appendChild(l)), l = {
            type: "script",
            instance: l,
            count: 1,
            state: null
          }, r.set(a, l))
        }
      }
    };
    var Vf = "undefined" == typeof document ? null : document;

    function Gf(e, t, n) {
      var r = Vf;
      if (r && "string" == typeof t && t) {
        var a = yt(t);
        a = 'link[rel="' + e + '"][href="' + a + '"]', "string" == typeof n && (a +=
          '[crossorigin="' + n + '"]'), Uf.has(a) || (Uf.add(a), e = {
          rel: e,
          crossOrigin: n,
          href: t
        }, null === r.querySelector(a) && (hf(t = r.createElement("link"), "link", e), et(t),
          r.head.appendChild(t)))
      }
    }

    function Wf(e, t, n, r) {
      var a, i, o, u, s = (s = W.current) ? jf(s) : null;
      if (!s) throw Error(l(446));
      switch (e) {
        case "meta":
        case "title":
          return null;
        case "style":
          return "string" == typeof n.precedence && "string" == typeof n.href ? (t = Qf(n.href), (
            r = (n = Je(s).hoistableStyles).get(t)) || (r = {
            type: "style",
            instance: null,
            count: 0,
            state: null
          }, n.set(t, r)), r) : {
            type: "void",
            instance: null,
            count: 0,
            state: null
          };
        case "link":
          if ("stylesheet" === n.rel && "string" == typeof n.href && "string" == typeof n
            .precedence) {
            e = Qf(n.href);
            var c = Je(s).hoistableStyles,
              f = c.get(e);
            if (f || (s = s.ownerDocument || s, f = {
                type: "stylesheet",
                instance: null,
                count: 0,
                state: {
                  loading: 0,
                  preload: null
                }
              }, c.set(e, f), (c = s.querySelector(qf(e))) && !c._p && (f.instance = c, f.state
                .loading = 5), Rf.has(e) || (n = {
                rel: "preload",
                as: "style",
                href: n.href,
                crossOrigin: n.crossOrigin,
                integrity: n.integrity,
                media: n.media,
                hrefLang: n.hrefLang,
                referrerPolicy: n.referrerPolicy
              }, Rf.set(e, n), c || (a = s, i = e, o = n, u = f.state, a.querySelector(
                'link[rel="preload"][as="style"][' + i + "]") ? u.loading = 1 : (i = a
                .createElement("link"), u.preload = i, i.addEventListener("load",
                function () {
                  return u.loading |= 1
                }), i.addEventListener("error", function () {
                  return u.loading |= 2
                }), hf(i, "link", o), et(i), a.head.appendChild(i))))), t && null === r)
            throw Error(l(528, ""));
            return f
          }
          if (t && null !== r) throw Error(l(529, ""));
          return null;
        case "script":
          return t = n.async, "string" == typeof (n = n.src) && t && "function" != typeof t &&
            "symbol" != typeof t ? (t = Xf(n), (r = (n = Je(s).hoistableScripts).get(t)) || (r = {
              type: "script",
              instance: null,
              count: 0,
              state: null
            }, n.set(t, r)), r) : {
              type: "void",
              instance: null,
              count: 0,
              state: null
            };
        default:
          throw Error(l(444, e))
      }
    }

    function Qf(e) {
      return 'href="' + yt(e) + '"'
    }

    function qf(e) {
      return 'link[rel="stylesheet"][' + e + "]"
    }

    function Kf(e) {
      return h({}, e, {
        "data-precedence": e.precedence,
        precedence: null
      })
    }

    function Xf(e) {
      return '[src="' + yt(e) + '"]'
    }

    function Yf(e) {
      return "script[async]" + e
    }

    function Zf(e, t, n) {
      if (t.count++, null === t.instance) switch (t.type) {
        case "style":
          var r = e.querySelector('style[data-href~="' + yt(n.href) + '"]');
          if (r) return t.instance = r, et(r), r;
          var a = h({}, n, {
            "data-href": n.href,
            "data-precedence": n.precedence,
            href: null,
            precedence: null
          });
          return et(r = (e.ownerDocument || e).createElement("style")), hf(r, "style", a), Jf(r,
            n.precedence, e), t.instance = r;
        case "stylesheet":
          a = Qf(n.href);
          var i = e.querySelector(qf(a));
          if (i) return t.state.loading |= 4, t.instance = i, et(i), i;
          r = Kf(n), (a = Rf.get(a)) && ed(r, a), et(i = (e.ownerDocument || e).createElement(
            "link"));
          var o = i;
          return o._p = new Promise(function (e, t) {
            o.onload = e, o.onerror = t
          }), hf(i, "link", r), t.state.loading |= 4, Jf(i, n.precedence, e), t.instance = i;
        case "script":
          return i = Xf(n.src), (a = e.querySelector(Yf(i))) ? (t.instance = a, et(a), a) : (r =
            n, (a = Rf.get(i)) && td(r = h({}, n), a), et(a = (e = e.ownerDocument || e)
              .createElement("script")), hf(a, "link", r), e.head.appendChild(a), t.instance =
            a);
        case "void":
          return null;
        default:
          throw Error(l(443, t.type))
      } else "stylesheet" === t.type && !(4 & t.state.loading) && (r = t.instance, t.state
        .loading |= 4, Jf(r, n.precedence, e));
      return t.instance
    }

    function Jf(e, t, n) {
      for (var r = n.querySelectorAll(
          'link[rel="stylesheet"][data-precedence],style[data-precedence]'), a = r.length ? r[r
          .length - 1] : null, l = a, i = 0; i < r.length; i++) {
        var o = r[i];
        if (o.dataset.precedence === t) l = o;
        else if (l !== a) break
      }
      l ? l.parentNode.insertBefore(e, l.nextSibling) : (t = 9 === n.nodeType ? n.head : n)
        .insertBefore(e, t.firstChild)
    }

    function ed(e, t) {
      e.crossOrigin ??= t.crossOrigin, e.referrerPolicy ??= t.referrerPolicy, e.title ??= t.title
    }

    function td(e, t) {
      e.crossOrigin ??= t.crossOrigin, e.referrerPolicy ??= t.referrerPolicy, e.integrity ??= t
        .integrity
    }
    var nd = null;

    function rd(e, t, n) {
      if (null === nd) {
        var r = new Map,
          a = nd = new Map;
        a.set(n, r)
      } else(r = (a = nd).get(n)) || (r = new Map, a.set(n, r));
      if (r.has(e)) return r;
      for (r.set(e, null), n = n.getElementsByTagName(e), a = 0; a < n.length; a++) {
        var l = n[a];
        if (!(l[qe] || l[Ue] || "link" === e && "stylesheet" === l.getAttribute("rel")) &&
          "http://www.w3.org/2000/svg" !== l.namespaceURI) {
          var i = l.getAttribute(t) || "";
          i = e + i;
          var o = r.get(i);
          o ? o.push(l) : r.set(i, [l])
        }
      }
      return r
    }

    function ad(e, t, n) {
      (e = e.ownerDocument || e).head.insertBefore(n, "title" === t ? e.querySelector(
        "head > title") : null)
    }

    function ld(e) {
      return !!("stylesheet" !== e.type || 3 & e.state.loading)
    }
    var id = 0;

    function od() {
      if (this.count--, 0 === this.count && (0 === this.imgCount || !this.waitingForImages))
        if (this.stylesheets) sd(this, this.stylesheets);
        else if (this.unsuspend) {
        var e = this.unsuspend;
        this.unsuspend = null, e()
      }
    }
    var ud = null;

    function sd(e, t) {
      e.stylesheets = null, null !== e.unsuspend && (e.count++, ud = new Map, t.forEach(cd, e),
        ud = null, od.call(e))
    }

    function cd(e, t) {
      if (!(4 & t.state.loading)) {
        var n = ud.get(e);
        if (n) var r = n.get(null);
        else {
          n = new Map, ud.set(e, n);
          for (var a = e.querySelectorAll("link[data-precedence],style[data-precedence]"), l =
            0; l < a.length; l++) {
            var i = a[l];
            "LINK" !== i.nodeName && "not all" === i.getAttribute("media") || (n.set(i.dataset
              .precedence, i), r = i)
          }
          r && n.set(null, r)
        }
        i = (a = t.instance).getAttribute("data-precedence"), (l = n.get(i) || r) === r && n.set(
            null, a), n.set(i, a), this.count++, r = od.bind(this), a.addEventListener("load", r),
          a.addEventListener("error", r), l ? l.parentNode.insertBefore(a, l.nextSibling) : (e =
            9 === e.nodeType ? e.head : e).insertBefore(a, e.firstChild), t.state.loading |= 4
      }
    }
    var fd = {
      $$typeof: w,
      Provider: null,
      Consumer: null,
      _currentValue: B,
      _currentValue2: B,
      _threadCount: 0
    };

    function dd(e, t, n, r, a, l, i, o, u) {
      this.tag = 1, this.containerInfo = e, this.pingCache = this.current = this.pendingChildren =
        null, this.timeoutHandle = -1, this.callbackNode = this.next = this.pendingContext = this
        .context = this.cancelPendingCommit = null, this.callbackPriority = 0, this
        .expirationTimes = He(-1), this.entangledLanes = this.shellSuspendCounter = this
        .errorRecoveryDisabledLanes = this.expiredLanes = this.warmLanes = this.pingedLanes = this
        .suspendedLanes = this.pendingLanes = 0, this.entanglements = He(0), this.hiddenUpdates =
        He(null), this.identifierPrefix = r, this.onUncaughtError = a, this.onCaughtError = l,
        this.onRecoverableError = i, this.pooledCache = null, this.pooledCacheLanes = 0, this
        .formState = u, this.incompleteTransitions = new Map
    }

    function hd(e, t, n, r, a, l) {
      a = function (e) {
          return e ? e = Br : Br
        }(a), null === r.context ? r.context = a : r.pendingContext = a, (r = bl(t)).payload = {
          element: n
        }, null !== (l = void 0 === l ? null : l) && (r.callback = l), null !== (n = vl(e, r,
        t)) && (qs(n, 0, t), kl(n, e, t))
    }

    function pd(e, t) {
      if (null !== (e = e.memoizedState) && null !== e.dehydrated) {
        var n = e.retryLane;
        e.retryLane = 0 !== n && n < t ? n : t
      }
    }

    function md(e, t) {
      pd(e, t), (e = e.alternate) && pd(e, t)
    }

    function gd(e) {
      if (13 === e.tag || 31 === e.tag) {
        var t = Or(e, 67108864);
        null !== t && qs(t, 0, 67108864), md(e, 67108864)
      }
    }

    function yd(e) {
      if (13 === e.tag || 31 === e.tag) {
        var t = Ws(),
          n = Or(e, t = Be(t));
        null !== n && qs(n, 0, t), md(e, t)
      }
    }
    var bd = !0;

    function vd(e, t, n, r) {
      var a = z.T;
      z.T = null;
      var l = I.p;
      try {
        I.p = 2, wd(e, t, n, r)
      } finally {
        I.p = l, z.T = a
      }
    }

    function kd(e, t, n, r) {
      var a = z.T;
      z.T = null;
      var l = I.p;
      try {
        I.p = 8, wd(e, t, n, r)
      } finally {
        I.p = l, z.T = a
      }
    }

    function wd(e, t, n, r) {
      if (bd) {
        var a = Sd(r);
        if (null === a) tf(e, t, r, Ed, n), zd(e, r);
        else if (function (e, t, n, r, a) {
            switch (t) {
              case "focusin":
                return Nd = Id(Nd, e, t, n, r, a), !0;
              case "dragenter":
                return Ld = Id(Ld, e, t, n, r, a), !0;
              case "mouseover":
                return _d = Id(_d, e, t, n, r, a), !0;
              case "pointerover":
                var l = a.pointerId;
                return xd.set(l, Id(xd.get(l) || null, e, t, n, r, a)), !0;
              case "gotpointercapture":
                return l = a.pointerId, Hd.set(l, Id(Hd.get(l) || null, e, t, n, r, a)), !0
            }
            return !1
          }(a, e, t, n, r)) r.stopPropagation();
        else if (zd(e, r), 4 & t && -1 < Od.indexOf(e)) {
          for (; null !== a;) {
            var l = Ye(a);
            if (null !== l) switch (l.tag) {
              case 3:
                if ((l = l.stateNode).current.memoizedState.isDehydrated) {
                  var i = Ce(l.pendingLanes);
                  if (0 !== i) {
                    var o = l;
                    for (o.pendingLanes |= 2, o.entangledLanes |= 2; i;) {
                      var u = 1 << 31 - ke(i);
                      o.entanglements[1] |= u, i &= ~u
                    }
                    Ic(l), !(6 & hs) && (zs = ue() + 500, Bc(0, !1))
                  }
                }
                break;
              case 31:
              case 13:
                null !== (o = Or(l, 2)) && qs(o, 0, 2), Js(), md(l, 2)
            }
            if (null === (l = Sd(r)) && tf(e, t, r, Ed, n), l === a) break;
            a = l
          }
          null !== a && r.stopPropagation()
        } else tf(e, t, r, null, n)
      }
    }

    function Sd(e) {
      return Td(e = zt(e))
    }
    var Ed = null;

    function Td(e) {
      if (Ed = null, null !== (e = Xe(e))) {
        var t = i(e);
        if (null === t) e = null;
        else {
          var n = t.tag;
          if (13 === n) {
            if (null !== (e = o(t))) return e;
            e = null
          } else if (31 === n) {
            if (null !== (e = s(t))) return e;
            e = null
          } else if (3 === n) {
            if (t.stateNode.current.memoizedState.isDehydrated) return 3 === t.tag ? t.stateNode
              .containerInfo : null;
            e = null
          } else t !== e && (e = null)
        }
      }
      return Ed = e, null
    }

    function Pd(e) {
      switch (e) {
        case "beforetoggle":
        case "cancel":
        case "click":
        case "close":
        case "contextmenu":
        case "copy":
        case "cut":
        case "auxclick":
        case "dblclick":
        case "dragend":
        case "dragstart":
        case "drop":
        case "focusin":
        case "focusout":
        case "input":
        case "invalid":
        case "keydown":
        case "keypress":
        case "keyup":
        case "mousedown":
        case "mouseup":
        case "paste":
        case "pause":
        case "play":
        case "pointercancel":
        case "pointerdown":
        case "pointerup":
        case "ratechange":
        case "reset":
        case "resize":
        case "seeked":
        case "submit":
        case "toggle":
        case "touchcancel":
        case "touchend":
        case "touchstart":
        case "volumechange":
        case "change":
        case "selectionchange":
        case "textInput":
        case "compositionstart":
        case "compositionend":
        case "compositionupdate":
        case "beforeblur":
        case "afterblur":
        case "beforeinput":
        case "blur":
        case "fullscreenchange":
        case "focus":
        case "hashchange":
        case "popstate":
        case "select":
        case "selectstart":
          return 2;
        case "drag":
        case "dragenter":
        case "dragexit":
        case "dragleave":
        case "dragover":
        case "mousemove":
        case "mouseout":
        case "mouseover":
        case "pointermove":
        case "pointerout":
        case "pointerover":
        case "scroll":
        case "touchmove":
        case "wheel":
        case "mouseenter":
        case "mouseleave":
        case "pointerenter":
        case "pointerleave":
          return 8;
        case "message":
          switch (se()) {
            case ce:
              return 2;
            case fe:
              return 8;
            case de:
            case he:
              return 32;
            case pe:
              return 268435456;
            default:
              return 32
          }
        default:
          return 32
      }
    }
    var Cd = !1,
      Nd = null,
      Ld = null,
      _d = null,
      xd = new Map,
      Hd = new Map,
      Ad = [],
      Od =
      "mousedown mouseup touchcancel touchend touchstart auxclick dblclick pointercancel pointerdown pointerup dragend dragstart drop compositionend compositionstart keydown keypress keyup input textInput copy cut paste click change contextmenu reset"
      .split(" ");

    function zd(e, t) {
      switch (e) {
        case "focusin":
        case "focusout":
          Nd = null;
          break;
        case "dragenter":
        case "dragleave":
          Ld = null;
          break;
        case "mouseover":
        case "mouseout":
          _d = null;
          break;
        case "pointerover":
        case "pointerout":
          xd.delete(t.pointerId);
          break;
        case "gotpointercapture":
        case "lostpointercapture":
          Hd.delete(t.pointerId)
      }
    }

    function Id(e, t, n, r, a, l) {
      return null === e || e.nativeEvent !== l ? (e = {
        blockedOn: t,
        domEventName: n,
        eventSystemFlags: r,
        nativeEvent: l,
        targetContainers: [a]
      }, null !== t && (null !== (t = Ye(t)) && gd(t)), e) : (e.eventSystemFlags |= r, t = e
        .targetContainers, null !== a && -1 === t.indexOf(a) && t.push(a), e)
    }

    function Bd(e) {
      var t = Xe(e.target);
      if (null !== t) {
        var n = i(t);
        if (null !== n)
          if (13 === (t = n.tag)) {
            if (null !== (t = o(n))) return e.blockedOn = t, void Fe(e.priority, function () {
              yd(n)
            })
          } else if (31 === t) {
          if (null !== (t = s(n))) return e.blockedOn = t, void Fe(e.priority, function () {
            yd(n)
          })
        } else if (3 === t && n.stateNode.current.memoizedState.isDehydrated) return void(e
          .blockedOn = 3 === n.tag ? n.stateNode.containerInfo : null)
      }
      e.blockedOn = null
    }

    function Dd(e) {
      if (null !== e.blockedOn) return !1;
      for (var t = e.targetContainers; 0 < t.length;) {
        var n = Sd(e.nativeEvent);
        if (null !== n) return null !== (t = Ye(n)) && gd(t), e.blockedOn = n, !1;
        var r = new(n = e.nativeEvent).constructor(n.type, n);
        Ot = r, n.target.dispatchEvent(r), Ot = null, t.shift()
      }
      return !0
    }

    function Md(e, t, n) {
      Dd(e) && n.delete(t)
    }

    function Fd() {
      Cd = !1, null !== Nd && Dd(Nd) && (Nd = null), null !== Ld && Dd(Ld) && (Ld = null),
        null !== _d && Dd(_d) && (_d = null), xd.forEach(Md), Hd.forEach(Md)
    }

    function Rd(e, n) {
      e.blockedOn === n && (e.blockedOn = null, Cd || (Cd = !0, t.unstable_scheduleCallback(t
        .unstable_NormalPriority, Fd)))
    }
    var Ud = null;

    function jd(e) {
      Ud !== e && (Ud = e, t.unstable_scheduleCallback(t.unstable_NormalPriority, function () {
        Ud === e && (Ud = null);
        for (var t = 0; t < e.length; t += 3) {
          var n = e[t],
            r = e[t + 1],
            a = e[t + 2];
          if ("function" != typeof r) {
            if (null === Td(r || n)) continue;
            break
          }
          var l = Ye(n);
          null !== l && (e.splice(t, 3), t -= 3, eo(l, {
            pending: !0,
            data: a,
            method: n.method,
            action: r
          }, r, a))
        }
      }))
    }

    function $d(e) {
      function t(t) {
        return Rd(t, e)
      }
      null !== Nd && Rd(Nd, e), null !== Ld && Rd(Ld, e), null !== _d && Rd(_d, e), xd.forEach(t),
        Hd.forEach(t);
      for (var n = 0; n < Ad.length; n++) {
        var r = Ad[n];
        r.blockedOn === e && (r.blockedOn = null)
      }
      for (; 0 < Ad.length && null === (n = Ad[0]).blockedOn;) Bd(n), null === n.blockedOn && Ad
        .shift();
      if (null != (n = (e.ownerDocument || e).$$reactFormReplay))
        for (r = 0; r < n.length; r += 3) {
          var a = n[r],
            l = n[r + 1],
            i = a[je] || null;
          if ("function" == typeof l) i || jd(n);
          else if (i) {
            var o = null;
            if (l && l.hasAttribute("formAction")) {
              if (a = l, i = l[je] || null) o = i.formAction;
              else if (null !== Td(a)) continue
            } else o = i.action;
            "function" == typeof o ? n[r + 1] = o : (n.splice(r, 3), r -= 3), jd(n)
          }
        }
    }

    function Vd() {
      function e(e) {
        e.canIntercept && "react-transition" === e.info && e.intercept({
          handler: function () {
            return new Promise(function (e) {
              return a = e
            })
          },
          focusReset: "manual",
          scroll: "manual"
        })
      }

      function t() {
        null !== a && (a(), a = null), r || setTimeout(n, 20)
      }

      function n() {
        if (!r && !navigation.transition) {
          var e = navigation.currentEntry;
          e && null != e.url && navigation.navigate(e.url, {
            state: e.getState(),
            info: "react-transition",
            history: "replace"
          })
        }
      }
      if ("object" == typeof navigation) {
        var r = !1,
          a = null;
        return navigation.addEventListener("navigate", e), navigation.addEventListener(
            "navigatesuccess", t), navigation.addEventListener("navigateerror", t), setTimeout(n,
            100),
          function () {
            r = !0, navigation.removeEventListener("navigate", e), navigation.removeEventListener(
                "navigatesuccess", t), navigation.removeEventListener("navigateerror", t),
              null !== a && (a(), a = null)
          }
      }
    }

    function Gd(e) {
      this._internalRoot = e
    }

    function Wd(e) {
      this._internalRoot = e
    }
    Wd.prototype.render = Gd.prototype.render = function (e) {
      var t = this._internalRoot;
      if (null === t) throw Error(l(409));
      hd(t.current, Ws(), e, t, null, null)
    }, Wd.prototype.unmount = Gd.prototype.unmount = function () {
      var e = this._internalRoot;
      if (null !== e) {
        this._internalRoot = null;
        var t = e.containerInfo;
        hd(e.current, 2, null, e, null, null), Js(), t[$e] = null
      }
    }, Wd.prototype.unstable_scheduleHydration = function (e) {
      if (e) {
        var t = Me();
        e = {
          blockedOn: null,
          target: e,
          priority: t
        };
        for (var n = 0; n < Ad.length && 0 !== t && t < Ad[n].priority; n++);
        Ad.splice(n, 0, e), 0 === n && Bd(e)
      }
    };
    var Qd = n.version;
    if ("19.2.4" !== Qd) throw Error(l(527, Qd, "19.2.4"));
    I.findDOMNode = function (e) {
      var t = e._reactInternals;
      if (void 0 === t) {
        if ("function" == typeof e.render) throw Error(l(188));
        throw e = Object.keys(e).join(","), Error(l(268, e))
      }
      return e = function (e) {
        var t = e.alternate;
        if (!t) {
          if (null === (t = i(e))) throw Error(l(188));
          return t !== e ? null : e
        }
        for (var n = e, r = t;;) {
          var a = n.return;
          if (null === a) break;
          var o = a.alternate;
          if (null === o) {
            if (null !== (r = a.return)) {
              n = r;
              continue
            }
            break
          }
          if (a.child === o.child) {
            for (o = a.child; o;) {
              if (o === n) return f(a), e;
              if (o === r) return f(a), t;
              o = o.sibling
            }
            throw Error(l(188))
          }
          if (n.return !== r.return) n = a, r = o;
          else {
            for (var u = !1, s = a.child; s;) {
              if (s === n) {
                u = !0, n = a, r = o;
                break
              }
              if (s === r) {
                u = !0, r = a, n = o;
                break
              }
              s = s.sibling
            }
            if (!u) {
              for (s = o.child; s;) {
                if (s === n) {
                  u = !0, n = o, r = a;
                  break
                }
                if (s === r) {
                  u = !0, r = o, n = a;
                  break
                }
                s = s.sibling
              }
              if (!u) throw Error(l(189))
            }
          }
          if (n.alternate !== r) throw Error(l(190))
        }
        if (3 !== n.tag) throw Error(l(188));
        return n.stateNode.current === n ? e : t
      }(t), e = null === (e = null !== e ? d(e) : null) ? null : e.stateNode
    };
    var qd = {
      bundleType: 0,
      version: "19.2.4",
      rendererPackageName: "react-dom",
      currentDispatcherRef: z,
      reconcilerVersion: "19.2.4"
    };
    if ("undefined" != typeof __REACT_DEVTOOLS_GLOBAL_HOOK__) {
      var Kd = __REACT_DEVTOOLS_GLOBAL_HOOK__;
      if (!Kd.isDisabled && Kd.supportsFiber) try {
        ye = Kd.inject(qd), be = Kd
      } catch (Yd) {}
    }
    e.createRoot = function (e, t) {
      if (!(n = e) || 1 !== n.nodeType && 9 !== n.nodeType && 11 !== n.nodeType) throw Error(l(
        299));
      var n, r = !1,
        a = "",
        i = To,
        o = Po,
        u = Co;
      return null != t && (!0 === t.unstable_strictMode && (r = !0), void 0 !== t
        .identifierPrefix && (a = t.identifierPrefix), void 0 !== t.onUncaughtError && (i = t
          .onUncaughtError), void 0 !== t.onCaughtError && (o = t.onCaughtError), void 0 !== t
        .onRecoverableError && (u = t.onRecoverableError)), t = function (e, t, n, r, a, l, i,
        o, u, s, c, f) {
        return e = new dd(e, t, n, i, u, s, c, f, o), t = 1, !0 === l && (t |= 24), l = Mr(3,
            null, null, t), e.current = l, l.stateNode = e, (t = Fa()).refCount++, e
          .pooledCache = t, t.refCount++, l.memoizedState = {
            element: r,
            isDehydrated: n,
            cache: t
          }, gl(l), e
      }(e, 1, !1, null, 0, r, a, null, i, o, u, Vd), e[$e] = t.current, Jc(e), new Gd(t)
    }
  }),
  d = l((e, t) => {
    ! function e() {
      if ("undefined" != typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ && "function" ==
        typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE) try {
        __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(e)
      } catch (t) {}
    }(), t.exports = f()
  }),
  h = t(a(), 1);

function p(e, t) {
  const n = t && t.cache ? t.cache : w,
    r = t && t.serializer ? t.serializer : v;
  return (t && t.strategy ? t.strategy : b)(e, {
    cache: n,
    serializer: r
  })
}

function m(e, t, n, r) {
  const a = null == (l = r) || "number" == typeof l || "boolean" == typeof l ? r : n(r);
  var l;
  let i = t.get(a);
  return void 0 === i && (i = e.call(this, r), t.set(a, i)), i
}

function g(e, t, n) {
  const r = Array.prototype.slice.call(arguments, 3),
    a = n(r);
  let l = t.get(a);
  return void 0 === l && (l = e.apply(this, r), t.set(a, l)), l
}

function y(e, t, n, r, a) {
  return n.bind(t, e, r, a)
}

function b(e, t) {
  return y(e, this, 1 === e.length ? m : g, t.cache.create(), t.serializer)
}
var v = function () {
    return JSON.stringify(arguments)
  },
  k = class {
    constructor() {
      this.cache = Object.create(null)
    }
    get(e) {
      return this.cache[e]
    }
    set(e, t) {
      this.cache[e] = t
    }
  },
  w = {
    create: function () {
      return new k
    }
  },
  S = {
    variadic: function (e, t) {
      return y(e, this, g, t.cache.create(), t.serializer)
    },
    monadic: function (e, t) {
      return y(e, this, m, t.cache.create(), t.serializer)
    }
  },
  E =
  /(?:[Eec]{1,6}|G{1,5}|[Qq]{1,5}|(?:[yYur]+|U{1,5})|[ML]{1,5}|d{1,2}|D{1,3}|F{1}|[abB]{1,5}|[hkHK]{1,2}|w{1,2}|W{1}|m{1,2}|s{1,2}|[zZOvVxX]{1,4})(?=([^']*'[^']*')*[^']*$)/g;

function T(e) {
  const t = {};
  return e.replace(E, e => {
    const n = e.length;
    switch (e[0]) {
      case "G":
        t.era = 4 === n ? "long" : 5 === n ? "narrow" : "short";
        break;
      case "y":
        t.year = 2 === n ? "2-digit" : "numeric";
        break;
      case "Y":
      case "u":
      case "U":
      case "r":
        throw new RangeError("`Y/u/U/r` (year) patterns are not supported, use `y` instead");
      case "q":
      case "Q":
        throw new RangeError("`q/Q` (quarter) patterns are not supported");
      case "M":
      case "L":
        t.month = ["numeric", "2-digit", "short", "long", "narrow"][n - 1];
        break;
      case "w":
      case "W":
        throw new RangeError("`w/W` (week) patterns are not supported");
      case "d":
        t.day = ["numeric", "2-digit"][n - 1];
        break;
      case "D":
      case "F":
      case "g":
        throw new RangeError("`D/F/g` (day) patterns are not supported, use `d` instead");
      case "E":
        t.weekday = 4 === n ? "long" : 5 === n ? "narrow" : "short";
        break;
      case "e":
        if (n < 4) throw new RangeError("`e..eee` (weekday) patterns are not supported");
        t.weekday = ["short", "long", "narrow", "short"][n - 4];
        break;
      case "c":
        if (n < 4) throw new RangeError("`c..ccc` (weekday) patterns are not supported");
        t.weekday = ["short", "long", "narrow", "short"][n - 4];
        break;
      case "a":
        t.hour12 = !0;
        break;
      case "b":
      case "B":
        throw new RangeError("`b/B` (period) patterns are not supported, use `a` instead");
      case "h":
        t.hourCycle = "h12", t.hour = ["numeric", "2-digit"][n - 1];
        break;
      case "H":
        t.hourCycle = "h23", t.hour = ["numeric", "2-digit"][n - 1];
        break;
      case "K":
        t.hourCycle = "h11", t.hour = ["numeric", "2-digit"][n - 1];
        break;
      case "k":
        t.hourCycle = "h24", t.hour = ["numeric", "2-digit"][n - 1];
        break;
      case "j":
      case "J":
      case "C":
        throw new RangeError(
        "`j/J/C` (hour) patterns are not supported, use `h/H/K/k` instead");
      case "m":
        t.minute = ["numeric", "2-digit"][n - 1];
        break;
      case "s":
        t.second = ["numeric", "2-digit"][n - 1];
        break;
      case "S":
      case "A":
        throw new RangeError("`S/A` (second) patterns are not supported, use `s` instead");
      case "z":
        t.timeZoneName = n < 4 ? "short" : "long";
        break;
      case "Z":
      case "O":
      case "v":
      case "V":
      case "X":
      case "x":
        throw new RangeError(
          "`Z/O/v/V/X/x` (timeZone) patterns are not supported, use `z` instead")
    }
    return ""
  }), t
}
var P = /[\t-\r \x85\u200E\u200F\u2028\u2029]/i;

function C(e) {
  return e.replace(/^(.*?)-/, "")
}
var N = /^\.(?:(0+)(\*)?|(#+)|(0+)(#+))$/g,
  L = /^(@+)?(\+|#+)?[rs]?$/g,
  _ = /(\*)(0+)|(#+)(0+)|(0+)/g,
  x = /^(0+)$/;

function H(e) {
  const t = {};
  return "r" === e[e.length - 1] ? t.roundingPriority = "morePrecision" : "s" === e[e.length - 1] &&
    (t.roundingPriority = "lessPrecision"), e.replace(L, function (e, n, r) {
      return "string" != typeof r ? (t.minimumSignificantDigits = n.length, t
          .maximumSignificantDigits = n.length) : "+" === r ? t.minimumSignificantDigits = n
        .length : "#" === n[0] ? t.maximumSignificantDigits = n.length : (t
          .minimumSignificantDigits = n.length, t.maximumSignificantDigits = n.length + (
            "string" == typeof r ? r.length : 0)), ""
    }), t
}

function A(e) {
  switch (e) {
    case "sign-auto":
      return {
        signDisplay: "auto"
      };
    case "sign-accounting":
    case "()":
      return {
        currencySign: "accounting"
      };
    case "sign-always":
    case "+!":
      return {
        signDisplay: "always"
      };
    case "sign-accounting-always":
    case "()!":
      return {
        signDisplay: "always", currencySign: "accounting"
      };
    case "sign-except-zero":
    case "+?":
      return {
        signDisplay: "exceptZero"
      };
    case "sign-accounting-except-zero":
    case "()?":
      return {
        signDisplay: "exceptZero", currencySign: "accounting"
      };
    case "sign-never":
    case "+_":
      return {
        signDisplay: "never"
      }
  }
}

function O(e) {
  let t;
  if ("E" === e[0] && "E" === e[1] ? (t = {
      notation: "engineering"
    }, e = e.slice(2)) : "E" === e[0] && (t = {
      notation: "scientific"
    }, e = e.slice(1)), t) {
    const n = e.slice(0, 2);
    if ("+!" === n ? (t.signDisplay = "always", e = e.slice(2)) : "+?" === n && (t.signDisplay =
        "exceptZero", e = e.slice(2)), !x.test(e)) throw new Error(
      "Malformed concise eng/scientific notation");
    t.minimumIntegerDigits = e.length
  }
  return t
}

function z(e) {
  const t = A(e);
  return t || {}
}

function I(e) {
  let t = {};
  for (const n of e) {
    switch (n.stem) {
      case "percent":
      case "%":
        t.style = "percent";
        continue;
      case "%x100":
        t.style = "percent", t.scale = 100;
        continue;
      case "currency":
        t.style = "currency", t.currency = n.options[0];
        continue;
      case "group-off":
      case ",_":
        t.useGrouping = !1;
        continue;
      case "precision-integer":
      case ".":
        t.maximumFractionDigits = 0;
        continue;
      case "measure-unit":
      case "unit":
        t.style = "unit", t.unit = C(n.options[0]);
        continue;
      case "compact-short":
      case "K":
        t.notation = "compact", t.compactDisplay = "short";
        continue;
      case "compact-long":
      case "KK":
        t.notation = "compact", t.compactDisplay = "long";
        continue;
      case "scientific":
        t = {
          ...t,
          notation: "scientific",
          ...n.options.reduce((e, t) => ({
            ...e,
            ...z(t)
          }), {})
        };
        continue;
      case "engineering":
        t = {
          ...t,
          notation: "engineering",
          ...n.options.reduce((e, t) => ({
            ...e,
            ...z(t)
          }), {})
        };
        continue;
      case "notation-simple":
        t.notation = "standard";
        continue;
      case "unit-width-narrow":
        t.currencyDisplay = "narrowSymbol", t.unitDisplay = "narrow";
        continue;
      case "unit-width-short":
        t.currencyDisplay = "code", t.unitDisplay = "short";
        continue;
      case "unit-width-full-name":
        t.currencyDisplay = "name", t.unitDisplay = "long";
        continue;
      case "unit-width-iso-code":
        t.currencyDisplay = "symbol";
        continue;
      case "scale":
        t.scale = parseFloat(n.options[0]);
        continue;
      case "rounding-mode-floor":
        t.roundingMode = "floor";
        continue;
      case "rounding-mode-ceiling":
        t.roundingMode = "ceil";
        continue;
      case "rounding-mode-down":
        t.roundingMode = "trunc";
        continue;
      case "rounding-mode-up":
        t.roundingMode = "expand";
        continue;
      case "rounding-mode-half-even":
        t.roundingMode = "halfEven";
        continue;
      case "rounding-mode-half-down":
        t.roundingMode = "halfTrunc";
        continue;
      case "rounding-mode-half-up":
        t.roundingMode = "halfExpand";
        continue;
      case "integer-width":
        if (n.options.length > 1) throw new RangeError(
          "integer-width stems only accept a single optional option");
        n.options[0].replace(_, function (e, n, r, a, l, i) {
          if (n) t.minimumIntegerDigits = r.length;
          else {
            if (a && l) throw new Error("We currently do not support maximum integer digits");
            if (i) throw new Error("We currently do not support exact integer digits")
          }
          return ""
        });
        continue
    }
    if (x.test(n.stem)) {
      t.minimumIntegerDigits = n.stem.length;
      continue
    }
    if (N.test(n.stem)) {
      if (n.options.length > 1) throw new RangeError(
        "Fraction-precision stems only accept a single optional option");
      n.stem.replace(N, function (e, n, r, a, l, i) {
        return "*" === r ? t.minimumFractionDigits = n.length : a && "#" === a[0] ? t
          .maximumFractionDigits = a.length : l && i ? (t.minimumFractionDigits = l.length, t
            .maximumFractionDigits = l.length + i.length) : (t.minimumFractionDigits = n.length,
            t.maximumFractionDigits = n.length), ""
      });
      const e = n.options[0];
      "w" === e ? t = {
        ...t,
        trailingZeroDisplay: "stripIfInteger"
      } : e && (t = {
        ...t,
        ...H(e)
      });
      continue
    }
    if (L.test(n.stem)) {
      t = {
        ...t,
        ...H(n.stem)
      };
      continue
    }
    const e = A(n.stem);
    e && (t = {
      ...t,
      ...e
    });
    const r = O(n.stem);
    r && (t = {
      ...t,
      ...r
    })
  }
  return t
}
var B = function (e) {
    return e[e.EXPECT_ARGUMENT_CLOSING_BRACE = 1] = "EXPECT_ARGUMENT_CLOSING_BRACE", e[e
        .EMPTY_ARGUMENT = 2] = "EMPTY_ARGUMENT", e[e.MALFORMED_ARGUMENT = 3] = "MALFORMED_ARGUMENT",
      e[e.EXPECT_ARGUMENT_TYPE = 4] = "EXPECT_ARGUMENT_TYPE", e[e.INVALID_ARGUMENT_TYPE = 5] =
      "INVALID_ARGUMENT_TYPE", e[e.EXPECT_ARGUMENT_STYLE = 6] = "EXPECT_ARGUMENT_STYLE", e[e
        .INVALID_NUMBER_SKELETON = 7] = "INVALID_NUMBER_SKELETON", e[e.INVALID_DATE_TIME_SKELETON =
        8] = "INVALID_DATE_TIME_SKELETON", e[e.EXPECT_NUMBER_SKELETON = 9] =
      "EXPECT_NUMBER_SKELETON", e[e.EXPECT_DATE_TIME_SKELETON = 10] = "EXPECT_DATE_TIME_SKELETON",
      e[e.UNCLOSED_QUOTE_IN_ARGUMENT_STYLE = 11] = "UNCLOSED_QUOTE_IN_ARGUMENT_STYLE", e[e
        .EXPECT_SELECT_ARGUMENT_OPTIONS = 12] = "EXPECT_SELECT_ARGUMENT_OPTIONS", e[e
        .EXPECT_PLURAL_ARGUMENT_OFFSET_VALUE = 13] = "EXPECT_PLURAL_ARGUMENT_OFFSET_VALUE", e[e
        .INVALID_PLURAL_ARGUMENT_OFFSET_VALUE = 14] = "INVALID_PLURAL_ARGUMENT_OFFSET_VALUE", e[e
        .EXPECT_SELECT_ARGUMENT_SELECTOR = 15] = "EXPECT_SELECT_ARGUMENT_SELECTOR", e[e
        .EXPECT_PLURAL_ARGUMENT_SELECTOR = 16] = "EXPECT_PLURAL_ARGUMENT_SELECTOR", e[e
        .EXPECT_SELECT_ARGUMENT_SELECTOR_FRAGMENT = 17] =
      "EXPECT_SELECT_ARGUMENT_SELECTOR_FRAGMENT", e[e.EXPECT_PLURAL_ARGUMENT_SELECTOR_FRAGMENT =
      18] = "EXPECT_PLURAL_ARGUMENT_SELECTOR_FRAGMENT", e[e.INVALID_PLURAL_ARGUMENT_SELECTOR = 19] =
      "INVALID_PLURAL_ARGUMENT_SELECTOR", e[e.DUPLICATE_PLURAL_ARGUMENT_SELECTOR = 20] =
      "DUPLICATE_PLURAL_ARGUMENT_SELECTOR", e[e.DUPLICATE_SELECT_ARGUMENT_SELECTOR = 21] =
      "DUPLICATE_SELECT_ARGUMENT_SELECTOR", e[e.MISSING_OTHER_CLAUSE = 22] = "MISSING_OTHER_CLAUSE",
      e[e.INVALID_TAG = 23] = "INVALID_TAG", e[e.INVALID_TAG_NAME = 25] = "INVALID_TAG_NAME", e[e
        .UNMATCHED_CLOSING_TAG = 26] = "UNMATCHED_CLOSING_TAG", e[e.UNCLOSED_TAG = 27] =
      "UNCLOSED_TAG", e
  }({}),
  D = function (e) {
    return e[e.literal = 0] = "literal", e[e.argument = 1] = "argument", e[e.number = 2] = "number",
      e[e.date = 3] = "date", e[e.time = 4] = "time", e[e.select = 5] = "select", e[e.plural = 6] =
      "plural", e[e.pound = 7] = "pound", e[e.tag = 8] = "tag", e
  }({});

function M(e) {
  return 0 === e.type
}

function F(e) {
  return 1 === e.type
}

function R(e) {
  return 2 === e.type
}

function U(e) {
  return 3 === e.type
}

function j(e) {
  return 4 === e.type
}

function $(e) {
  return 5 === e.type
}

function V(e) {
  return 6 === e.type
}

function G(e) {
  return 7 === e.type
}

function W(e) {
  return 8 === e.type
}

function Q(e) {
  return !(!e || "object" != typeof e || 0 !== e.type)
}

function q(e) {
  return !(!e || "object" != typeof e || 1 !== e.type)
}
var K = /[ \xA0\u1680\u2000-\u200A\u202F\u205F\u3000]/,
  X = {
    "001": ["H", "h"],
    419: ["h", "H", "hB", "hb"],
    AC: ["H", "h", "hb", "hB"],
    AD: ["H", "hB"],
    AE: ["h", "hB", "hb", "H"],
    AF: ["H", "hb", "hB", "h"],
    AG: ["h", "hb", "H", "hB"],
    AI: ["H", "h", "hb", "hB"],
    AL: ["h", "H", "hB"],
    AM: ["H", "hB"],
    AO: ["H", "hB"],
    AR: ["h", "H", "hB", "hb"],
    AS: ["h", "H"],
    AT: ["H", "hB"],
    AU: ["h", "hb", "H", "hB"],
    AW: ["H", "hB"],
    AX: ["H"],
    AZ: ["H", "hB", "h"],
    BA: ["H", "hB", "h"],
    BB: ["h", "hb", "H", "hB"],
    BD: ["h", "hB", "H"],
    BE: ["H", "hB"],
    BF: ["H", "hB"],
    BG: ["H", "hB", "h"],
    BH: ["h", "hB", "hb", "H"],
    BI: ["H", "h"],
    BJ: ["H", "hB"],
    BL: ["H", "hB"],
    BM: ["h", "hb", "H", "hB"],
    BN: ["hb", "hB", "h", "H"],
    BO: ["h", "H", "hB", "hb"],
    BQ: ["H"],
    BR: ["H", "hB"],
    BS: ["h", "hb", "H", "hB"],
    BT: ["h", "H"],
    BW: ["H", "h", "hb", "hB"],
    BY: ["H", "h"],
    BZ: ["H", "h", "hb", "hB"],
    CA: ["h", "hb", "H", "hB"],
    CC: ["H", "h", "hb", "hB"],
    CD: ["hB", "H"],
    CF: ["H", "h", "hB"],
    CG: ["H", "hB"],
    CH: ["H", "hB", "h"],
    CI: ["H", "hB"],
    CK: ["H", "h", "hb", "hB"],
    CL: ["h", "H", "hB", "hb"],
    CM: ["H", "h", "hB"],
    CN: ["H", "hB", "hb", "h"],
    CO: ["h", "H", "hB", "hb"],
    CP: ["H"],
    CR: ["h", "H", "hB", "hb"],
    CU: ["h", "H", "hB", "hb"],
    CV: ["H", "hB"],
    CW: ["H", "hB"],
    CX: ["H", "h", "hb", "hB"],
    CY: ["h", "H", "hb", "hB"],
    CZ: ["H"],
    DE: ["H", "hB"],
    DG: ["H", "h", "hb", "hB"],
    DJ: ["h", "H"],
    DK: ["H"],
    DM: ["h", "hb", "H", "hB"],
    DO: ["h", "H", "hB", "hb"],
    DZ: ["h", "hB", "hb", "H"],
    EA: ["H", "h", "hB", "hb"],
    EC: ["h", "H", "hB", "hb"],
    EE: ["H", "hB"],
    EG: ["h", "hB", "hb", "H"],
    EH: ["h", "hB", "hb", "H"],
    ER: ["h", "H"],
    ES: ["H", "hB", "h", "hb"],
    ET: ["hB", "hb", "h", "H"],
    FI: ["H"],
    FJ: ["h", "hb", "H", "hB"],
    FK: ["H", "h", "hb", "hB"],
    FM: ["h", "hb", "H", "hB"],
    FO: ["H", "h"],
    FR: ["H", "hB"],
    GA: ["H", "hB"],
    GB: ["H", "h", "hb", "hB"],
    GD: ["h", "hb", "H", "hB"],
    GE: ["H", "hB", "h"],
    GF: ["H", "hB"],
    GG: ["H", "h", "hb", "hB"],
    GH: ["h", "H"],
    GI: ["H", "h", "hb", "hB"],
    GL: ["H", "h"],
    GM: ["h", "hb", "H", "hB"],
    GN: ["H", "hB"],
    GP: ["H", "hB"],
    GQ: ["H", "hB", "h", "hb"],
    GR: ["h", "H", "hb", "hB"],
    GS: ["H", "h", "hb", "hB"],
    GT: ["h", "H", "hB", "hb"],
    GU: ["h", "hb", "H", "hB"],
    GW: ["H", "hB"],
    GY: ["h", "hb", "H", "hB"],
    HK: ["h", "hB", "hb", "H"],
    HN: ["h", "H", "hB", "hb"],
    HR: ["H", "hB"],
    HU: ["H", "h"],
    IC: ["H", "h", "hB", "hb"],
    ID: ["H"],
    IE: ["H", "h", "hb", "hB"],
    IL: ["H", "hB"],
    IM: ["H", "h", "hb", "hB"],
    IN: ["h", "H"],
    IO: ["H", "h", "hb", "hB"],
    IQ: ["h", "hB", "hb", "H"],
    IR: ["hB", "H"],
    IS: ["H"],
    IT: ["H", "hB"],
    JE: ["H", "h", "hb", "hB"],
    JM: ["h", "hb", "H", "hB"],
    JO: ["h", "hB", "hb", "H"],
    JP: ["H", "K", "h"],
    KE: ["hB", "hb", "H", "h"],
    KG: ["H", "h", "hB", "hb"],
    KH: ["hB", "h", "H", "hb"],
    KI: ["h", "hb", "H", "hB"],
    KM: ["H", "h", "hB", "hb"],
    KN: ["h", "hb", "H", "hB"],
    KP: ["h", "H", "hB", "hb"],
    KR: ["h", "H", "hB", "hb"],
    KW: ["h", "hB", "hb", "H"],
    KY: ["h", "hb", "H", "hB"],
    KZ: ["H", "hB"],
    LA: ["H", "hb", "hB", "h"],
    LB: ["h", "hB", "hb", "H"],
    LC: ["h", "hb", "H", "hB"],
    LI: ["H", "hB", "h"],
    LK: ["H", "h", "hB", "hb"],
    LR: ["h", "hb", "H", "hB"],
    LS: ["h", "H"],
    LT: ["H", "h", "hb", "hB"],
    LU: ["H", "h", "hB"],
    LV: ["H", "hB", "hb", "h"],
    LY: ["h", "hB", "hb", "H"],
    MA: ["H", "h", "hB", "hb"],
    MC: ["H", "hB"],
    MD: ["H", "hB"],
    ME: ["H", "hB", "h"],
    MF: ["H", "hB"],
    MG: ["H", "h"],
    MH: ["h", "hb", "H", "hB"],
    MK: ["H", "h", "hb", "hB"],
    ML: ["H"],
    MM: ["hB", "hb", "H", "h"],
    MN: ["H", "h", "hb", "hB"],
    MO: ["h", "hB", "hb", "H"],
    MP: ["h", "hb", "H", "hB"],
    MQ: ["H", "hB"],
    MR: ["h", "hB", "hb", "H"],
    MS: ["H", "h", "hb", "hB"],
    MT: ["H", "h"],
    MU: ["H", "h"],
    MV: ["H", "h"],
    MW: ["h", "hb", "H", "hB"],
    MX: ["h", "H", "hB", "hb"],
    MY: ["hb", "hB", "h", "H"],
    MZ: ["H", "hB"],
    NA: ["h", "H", "hB", "hb"],
    NC: ["H", "hB"],
    NE: ["H"],
    NF: ["H", "h", "hb", "hB"],
    NG: ["H", "h", "hb", "hB"],
    NI: ["h", "H", "hB", "hb"],
    NL: ["H", "hB"],
    NO: ["H", "h"],
    NP: ["H", "h", "hB"],
    NR: ["H", "h", "hb", "hB"],
    NU: ["H", "h", "hb", "hB"],
    NZ: ["h", "hb", "H", "hB"],
    OM: ["h", "hB", "hb", "H"],
    PA: ["h", "H", "hB", "hb"],
    PE: ["h", "H", "hB", "hb"],
    PF: ["H", "h", "hB"],
    PG: ["h", "H"],
    PH: ["h", "hB", "hb", "H"],
    PK: ["h", "hB", "H"],
    PL: ["H", "h"],
    PM: ["H", "hB"],
    PN: ["H", "h", "hb", "hB"],
    PR: ["h", "H", "hB", "hb"],
    PS: ["h", "hB", "hb", "H"],
    PT: ["H", "hB"],
    PW: ["h", "H"],
    PY: ["h", "H", "hB", "hb"],
    QA: ["h", "hB", "hb", "H"],
    RE: ["H", "hB"],
    RO: ["H", "hB"],
    RS: ["H", "hB", "h"],
    RU: ["H"],
    RW: ["H", "h"],
    SA: ["h", "hB", "hb", "H"],
    SB: ["h", "hb", "H", "hB"],
    SC: ["H", "h", "hB"],
    SD: ["h", "hB", "hb", "H"],
    SE: ["H"],
    SG: ["h", "hb", "H", "hB"],
    SH: ["H", "h", "hb", "hB"],
    SI: ["H", "hB"],
    SJ: ["H"],
    SK: ["H"],
    SL: ["h", "hb", "H", "hB"],
    SM: ["H", "h", "hB"],
    SN: ["H", "h", "hB"],
    SO: ["h", "H"],
    SR: ["H", "hB"],
    SS: ["h", "hb", "H", "hB"],
    ST: ["H", "hB"],
    SV: ["h", "H", "hB", "hb"],
    SX: ["H", "h", "hb", "hB"],
    SY: ["h", "hB", "hb", "H"],
    SZ: ["h", "hb", "H", "hB"],
    TA: ["H", "h", "hb", "hB"],
    TC: ["h", "hb", "H", "hB"],
    TD: ["h", "H", "hB"],
    TF: ["H", "h", "hB"],
    TG: ["H", "hB"],
    TH: ["H", "h"],
    TJ: ["H", "h"],
    TL: ["H", "hB", "hb", "h"],
    TM: ["H", "h"],
    TN: ["h", "hB", "hb", "H"],
    TO: ["h", "H"],
    TR: ["H", "hB"],
    TT: ["h", "hb", "H", "hB"],
    TW: ["hB", "hb", "h", "H"],
    TZ: ["hB", "hb", "H", "h"],
    UA: ["H", "hB", "h"],
    UG: ["hB", "hb", "H", "h"],
    UM: ["h", "hb", "H", "hB"],
    US: ["h", "hb", "H", "hB"],
    UY: ["h", "H", "hB", "hb"],
    UZ: ["H", "hB", "h"],
    VA: ["H", "h", "hB"],
    VC: ["h", "hb", "H", "hB"],
    VE: ["h", "H", "hB", "hb"],
    VG: ["h", "hb", "H", "hB"],
    VI: ["h", "hb", "H", "hB"],
    VN: ["H", "h"],
    VU: ["h", "H"],
    WF: ["H", "hB"],
    WS: ["h", "H"],
    XK: ["H", "hB", "h"],
    YE: ["h", "hB", "hb", "H"],
    YT: ["H", "hB"],
    ZA: ["H", "h", "hb", "hB"],
    ZM: ["h", "hb", "H", "hB"],
    ZW: ["H", "h"],
    "af-ZA": ["H", "h", "hB", "hb"],
    "ar-001": ["h", "hB", "hb", "H"],
    "ca-ES": ["H", "h", "hB"],
    "en-001": ["h", "hb", "H", "hB"],
    "en-HK": ["h", "hb", "H", "hB"],
    "en-IL": ["H", "h", "hb", "hB"],
    "en-MY": ["h", "hb", "H", "hB"],
    "es-BR": ["H", "h", "hB", "hb"],
    "es-ES": ["H", "h", "hB", "hb"],
    "es-GQ": ["H", "h", "hB", "hb"],
    "fr-CA": ["H", "h", "hB"],
    "gl-ES": ["H", "h", "hB"],
    "gu-IN": ["hB", "hb", "h", "H"],
    "hi-IN": ["hB", "h", "H"],
    "it-CH": ["H", "h", "hB"],
    "it-IT": ["H", "h", "hB"],
    "kn-IN": ["hB", "h", "H"],
    "ku-SY": ["H", "hB"],
    "ml-IN": ["hB", "h", "H"],
    "mr-IN": ["hB", "hb", "h", "H"],
    "pa-IN": ["hB", "hb", "h", "H"],
    "ta-IN": ["hB", "h", "hb", "H"],
    "te-IN": ["hB", "h", "H"],
    "zu-ZA": ["H", "hB", "hb", "h"]
  };

function Y(e) {
  let t = e.hourCycle;
  if (void 0 === t && e.hourCycles && e.hourCycles.length && (t = e.hourCycles[0]), t) switch (t) {
    case "h24":
      return "k";
    case "h23":
      return "H";
    case "h12":
      return "h";
    case "h11":
      return "K";
    default:
      throw new Error("Invalid hourCycle")
  }
  const n = e.language;
  let r;
  return "root" !== n && (r = e.maximize().region), (X[r || ""] || X[n || ""] || X[
    `${n}-001`] || X["001"])[0]
}
var Z = new RegExp(`^${K.source}*`),
  J = new RegExp(`${K.source}*$`);

function ee(e, t) {
  return {
    start: e,
    end: t
  }
}
var te = !!Object.fromEntries,
  ne = !!String.prototype.trimStart,
  re = !!String.prototype.trimEnd,
  ae = te ? Object.fromEntries : function (e) {
    const t = {};
    for (const [n, r] of e) t[n] = r;
    return t
  },
  le = ne ? function (e) {
    return e.trimStart()
  } : function (e) {
    return e.replace(Z, "")
  },
  ie = re ? function (e) {
    return e.trimEnd()
  } : function (e) {
    return e.replace(J, "")
  },
  oe = new RegExp("([^\\p{White_Space}\\p{Pattern_Syntax}]*)", "yu");
var ue = class {
  constructor(e, t = {}) {
    this.message = e, this.position = {
        offset: 0,
        line: 1,
        column: 1
      }, this.ignoreTag = !!t.ignoreTag, this.locale = t.locale, this.requiresOtherClause = !!t
      .requiresOtherClause, this.shouldParseSkeletons = !!t.shouldParseSkeletons
  }
  parse() {
    if (0 !== this.offset()) throw Error("parser can only be used once");
    if (this.message.length > 0) {
      const e = this.message.charCodeAt(0);
      if (35 !== e && 39 !== e && 60 !== e && 123 !== e && 125 !== e) {
        const e = function (e) {
          if (0 === e.length) return null;
          let t = 1,
            n = 1;
          for (let r = 0; r < e.length;) {
            const a = e.charCodeAt(r);
            switch (a) {
              case 35:
              case 39:
              case 60:
              case 123:
              case 125:
                return null
            }
            if (10 === a) t++, n = 1, r++;
            else if (n++, a >= 55296 && a <= 56319 && r + 1 < e.length) {
              const t = e.charCodeAt(r + 1);
              r += t >= 56320 && t <= 57343 ? 2 : 1
            } else r++
          }
          return {
            offset: e.length,
            line: t,
            column: n
          }
        }(this.message);
        if (e) {
          const t = this.clonePosition();
          return this.position = e, {
            val: [{
              type: 0,
              value: this.message,
              location: ee(t, this.clonePosition())
            }],
            err: null
          }
        }
      }
    }
    return this.parseMessage(0, "", !1)
  }
  parseMessage(e, t, n) {
    let r = [];
    for (; !this.isEOF();) {
      const a = this.char();
      if (123 === a) {
        const t = this.parseArgument(e, n);
        if (t.err) return t;
        r.push(t.val)
      } else {
        if (125 === a && e > 0) break;
        if (35 !== a || "plural" !== t && "selectordinal" !== t) {
          if (60 === a && !this.ignoreTag && 47 === this.peek()) {
            if (n) break;
            return this.error(26, ee(this.clonePosition(), this.clonePosition()))
          }
          if (60 === a && !this.ignoreTag && se(this.peek() || 0)) {
            const n = this.parseTag(e, t);
            if (n.err) return n;
            r.push(n.val)
          } else {
            const n = this.parseLiteral(e, t);
            if (n.err) return n;
            r.push(n.val)
          }
        } else {
          const e = this.clonePosition();
          this.bump(), r.push({
            type: 7,
            location: ee(e, this.clonePosition())
          })
        }
      }
    }
    return {
      val: r,
      err: null
    }
  }
  parseTag(e, t) {
    const n = this.clonePosition();
    this.bump();
    const r = this.parseTagName();
    if (this.bumpSpace(), this.bumpIf("/>")) return {
      val: {
        type: 0,
        value: `<${r}/>`,
        location: ee(n, this.clonePosition())
      },
      err: null
    };
    if (this.bumpIf(">")) {
      const a = this.parseMessage(e + 1, t, !0);
      if (a.err) return a;
      const l = a.val,
        i = this.clonePosition();
      if (this.bumpIf("</")) {
        if (this.isEOF() || !se(this.char())) return this.error(23, ee(i, this
      .clonePosition()));
        const e = this.clonePosition();
        return r !== this.parseTagName() ? this.error(26, ee(e, this.clonePosition())) : (this
          .bumpSpace(), this.bumpIf(">") ? {
            val: {
              type: 8,
              value: r,
              children: l,
              location: ee(n, this.clonePosition())
            },
            err: null
          } : this.error(23, ee(i, this.clonePosition())))
      }
      return this.error(27, ee(n, this.clonePosition()))
    }
    return this.error(23, ee(n, this.clonePosition()))
  }
  parseTagName() {
    const e = this.offset();
    for (this.bump(); !this.isEOF() && ce(this.char());) this.bump();
    return this.message.slice(e, this.offset())
  }
  parseLiteral(e, t) {
    const n = this.clonePosition();
    let r = "";
    for (;;) {
      const n = this.tryParseQuote(t);
      if (n) {
        r += n;
        continue
      }
      const a = this.tryParseUnquoted(e, t);
      if (a) {
        r += a;
        continue
      }
      const l = this.tryParseLeftAngleBracket();
      if (!l) break;
      r += l
    }
    return {
      val: {
        type: 0,
        value: r,
        location: ee(n, this.clonePosition())
      },
      err: null
    }
  }
  tryParseLeftAngleBracket() {
    return this.isEOF() || 60 !== this.char() || !this.ignoreTag && (se(e = this.peek() || 0) ||
      47 === e) ? null : (this.bump(), "<");
    var e
  }
  tryParseQuote(e) {
    if (this.isEOF() || 39 !== this.char()) return null;
    switch (this.peek()) {
      case 39:
        return this.bump(), this.bump(), "'";
      case 123:
      case 60:
      case 62:
      case 125:
        break;
      case 35:
        if ("plural" === e || "selectordinal" === e) break;
        return null;
      default:
        return null
    }
    this.bump();
    const t = [this.char()];
    for (this.bump(); !this.isEOF();) {
      const e = this.char();
      if (39 === e) {
        if (39 !== this.peek()) {
          this.bump();
          break
        }
        t.push(39), this.bump()
      } else t.push(e);
      this.bump()
    }
    return String.fromCodePoint(...t)
  }
  tryParseUnquoted(e, t) {
    if (this.isEOF()) return null;
    const n = this.char();
    return 60 === n || 123 === n || 35 === n && ("plural" === t || "selectordinal" === t) ||
      125 === n && e > 0 ? null : (this.bump(), String.fromCodePoint(n))
  }
  parseArgument(e, t) {
    const n = this.clonePosition();
    if (this.bump(), this.bumpSpace(), this.isEOF()) return this.error(1, ee(n, this
      .clonePosition()));
    if (125 === this.char()) return this.bump(), this.error(2, ee(n, this.clonePosition()));
    let r = this.parseIdentifierIfPossible().value;
    if (!r) return this.error(3, ee(n, this.clonePosition()));
    if (this.bumpSpace(), this.isEOF()) return this.error(1, ee(n, this.clonePosition()));
    switch (this.char()) {
      case 125:
        return this.bump(), {
          val: {
            type: 1,
            value: r,
            location: ee(n, this.clonePosition())
          },
          err: null
        };
      case 44:
        return this.bump(), this.bumpSpace(), this.isEOF() ? this.error(1, ee(n, this
          .clonePosition())) : this.parseArgumentOptions(e, t, r, n);
      default:
        return this.error(3, ee(n, this.clonePosition()))
    }
  }
  parseIdentifierIfPossible() {
    const e = this.clonePosition(),
      t = this.offset(),
      n = (r = this.message, a = t, oe.lastIndex = a, oe.exec(r)[1] ?? "");
    var r, a;
    const l = t + n.length;
    return this.bumpTo(l), {
      value: n,
      location: ee(e, this.clonePosition())
    }
  }
  parseArgumentOptions(e, t, n, r) {
    let a = this.clonePosition(),
      l = this.parseIdentifierIfPossible().value,
      i = this.clonePosition();
    switch (l) {
      case "":
        return this.error(4, ee(a, i));
      case "number":
      case "date":
      case "time": {
        this.bumpSpace();
        let e = null;
        if (this.bumpIf(",")) {
          this.bumpSpace();
          const t = this.clonePosition(),
            n = this.parseSimpleArgStyleIfPossible();
          if (n.err) return n;
          const r = ie(n.val);
          if (0 === r.length) return this.error(6, ee(this.clonePosition(), this
          .clonePosition()));
          e = {
            style: r,
            styleLocation: ee(t, this.clonePosition())
          }
        }
        const t = this.tryParseArgumentClose(r);
        if (t.err) return t;
        const a = ee(r, this.clonePosition());
        if (e && e.style.startsWith("::")) {
          let t = le(e.style.slice(2));
          if ("number" === l) {
            const r = this.parseNumberSkeletonFromString(t, e.styleLocation);
            return r.err ? r : {
              val: {
                type: 2,
                value: n,
                location: a,
                style: r.val
              },
              err: null
            }
          } {
            if (0 === t.length) return this.error(10, a);
            let r = t;
            this.locale && (r = function (e, t) {
              let n = "";
              for (let r = 0; r < e.length; r++) {
                const a = e.charAt(r);
                if ("j" === a) {
                  let l = 0;
                  for (; r + 1 < e.length && e.charAt(r + 1) === a;) l++, r++;
                  let i = 1 + (1 & l),
                    o = l < 2 ? 1 : 3 + (l >> 1),
                    u = "a",
                    s = Y(t);
                  for ("H" != s && "k" != s || (o = 0); o-- > 0;) n += u;
                  for (; i-- > 0;) n = s + n
                } else n += "J" === a ? "H" : a
              }
              return n
            }(t, this.locale));
            return {
              val: {
                type: "date" === l ? 3 : 4,
                value: n,
                location: a,
                style: {
                  type: 1,
                  pattern: r,
                  location: e.styleLocation,
                  parsedOptions: this.shouldParseSkeletons ? T(r) : {}
                }
              },
              err: null
            }
          }
        }
        return {
          val: {
            type: "number" === l ? 2 : "date" === l ? 3 : 4,
            value: n,
            location: a,
            style: e?.style ?? null
          },
          err: null
        }
      }
      case "plural":
      case "selectordinal":
      case "select": {
        const a = this.clonePosition();
        if (this.bumpSpace(), !this.bumpIf(",")) return this.error(12, ee(a, {
          ...a
        }));
        this.bumpSpace();
        let i = this.parseIdentifierIfPossible(),
          o = 0;
        if ("select" !== l && "offset" === i.value) {
          if (!this.bumpIf(":")) return this.error(13, ee(this.clonePosition(), this
            .clonePosition()));
          this.bumpSpace();
          const e = this.tryParseDecimalInteger(13, 14);
          if (e.err) return e;
          this.bumpSpace(), i = this.parseIdentifierIfPossible(), o = e.val
        }
        const u = this.tryParsePluralOrSelectOptions(e, l, t, i);
        if (u.err) return u;
        const s = this.tryParseArgumentClose(r);
        if (s.err) return s;
        const c = ee(r, this.clonePosition());
        return "select" === l ? {
          val: {
            type: 5,
            value: n,
            options: ae(u.val),
            location: c
          },
          err: null
        } : {
          val: {
            type: 6,
            value: n,
            options: ae(u.val),
            offset: o,
            pluralType: "plural" === l ? "cardinal" : "ordinal",
            location: c
          },
          err: null
        }
      }
      default:
        return this.error(5, ee(a, i))
    }
  }
  tryParseArgumentClose(e) {
    return this.isEOF() || 125 !== this.char() ? this.error(1, ee(e, this.clonePosition())) : (
      this.bump(), {
        val: !0,
        err: null
      })
  }
  parseSimpleArgStyleIfPossible() {
    let e = 0;
    const t = this.clonePosition();
    for (; !this.isEOF();) switch (this.char()) {
      case 39: {
        this.bump();
        let e = this.clonePosition();
        if (!this.bumpUntil("'")) return this.error(11, ee(e, this.clonePosition()));
        this.bump();
        break
      }
      case 123:
        e += 1, this.bump();
        break;
      case 125:
        if (!(e > 0)) return {
          val: this.message.slice(t.offset, this.offset()),
          err: null
        };
        e -= 1;
        break;
      default:
        this.bump()
    }
    return {
      val: this.message.slice(t.offset, this.offset()),
      err: null
    }
  }
  parseNumberSkeletonFromString(e, t) {
    let n = [];
    try {
      n = function (e) {
        if (0 === e.length) throw new Error("Number skeleton cannot be empty");
        const t = e.split(P).filter(e => e.length > 0),
          n = [];
        for (const r of t) {
          let e = r.split("/");
          if (0 === e.length) throw new Error("Invalid number skeleton");
          const [t, ...a] = e;
          for (const n of a)
            if (0 === n.length) throw new Error("Invalid number skeleton");
          n.push({
            stem: t,
            options: a
          })
        }
        return n
      }(e)
    } catch {
      return this.error(7, t)
    }
    return {
      val: {
        type: 0,
        tokens: n,
        location: t,
        parsedOptions: this.shouldParseSkeletons ? I(n) : {}
      },
      err: null
    }
  }
  tryParsePluralOrSelectOptions(e, t, n, r) {
    let a = !1;
    const l = [],
      i = new Set;
    let {
      value: o,
      location: u
    } = r;
    for (;;) {
      if (0 === o.length) {
        const e = this.clonePosition();
        if ("select" === t || !this.bumpIf("=")) break;
        {
          const t = this.tryParseDecimalInteger(16, 19);
          if (t.err) return t;
          u = ee(e, this.clonePosition()), o = this.message.slice(e.offset, this.offset())
        }
      }
      if (i.has(o)) return this.error("select" === t ? 21 : 20, u);
      "other" === o && (a = !0), this.bumpSpace();
      const r = this.clonePosition();
      if (!this.bumpIf("{")) return this.error("select" === t ? 17 : 18, ee(this
      .clonePosition(), this.clonePosition()));
      const s = this.parseMessage(e + 1, t, n);
      if (s.err) return s;
      const c = this.tryParseArgumentClose(r);
      if (c.err) return c;
      l.push([o, {
        value: s.val,
        location: ee(r, this.clonePosition())
      }]), i.add(o), this.bumpSpace(), ({
        value: o,
        location: u
      } = this.parseIdentifierIfPossible())
    }
    return 0 === l.length ? this.error("select" === t ? 15 : 16, ee(this.clonePosition(), this
      .clonePosition())) : this.requiresOtherClause && !a ? this.error(22, ee(this
      .clonePosition(), this.clonePosition())) : {
      val: l,
      err: null
    }
  }
  tryParseDecimalInteger(e, t) {
    let n = 1;
    const r = this.clonePosition();
    this.bumpIf("+") || this.bumpIf("-") && (n = -1);
    let a = !1,
      l = 0;
    for (; !this.isEOF();) {
      const e = this.char();
      if (!(e >= 48 && e <= 57)) break;
      a = !0, l = 10 * l + (e - 48), this.bump()
    }
    const i = ee(r, this.clonePosition());
    return a ? (l *= n, Number.isSafeInteger(l) ? {
      val: l,
      err: null
    } : this.error(t, i)) : this.error(e, i)
  }
  offset() {
    return this.position.offset
  }
  isEOF() {
    return this.offset() === this.message.length
  }
  clonePosition() {
    return {
      offset: this.position.offset,
      line: this.position.line,
      column: this.position.column
    }
  }
  char() {
    const e = this.position.offset;
    if (e >= this.message.length) throw Error("out of bound");
    const t = this.message.codePointAt(e);
    if (void 0 === t) throw Error(`Offset ${e} is at invalid UTF-16 code unit boundary`);
    return t
  }
  error(e, t) {
    return {
      val: null,
      err: {
        kind: e,
        message: this.message,
        location: t
      }
    }
  }
  bump() {
    if (this.isEOF()) return;
    const e = this.char();
    10 === e ? (this.position.line += 1, this.position.column = 1, this.position.offset += 1) :
      (this.position.column += 1, this.position.offset += e < 65536 ? 1 : 2)
  }
  bumpIf(e) {
    if (this.message.startsWith(e, this.offset())) {
      for (let t = 0; t < e.length; t++) this.bump();
      return !0
    }
    return !1
  }
  bumpUntil(e) {
    const t = this.offset(),
      n = this.message.indexOf(e, t);
    return n >= 0 ? (this.bumpTo(n), !0) : (this.bumpTo(this.message.length), !1)
  }
  bumpTo(e) {
    if (this.offset() > e) throw Error(`targetOffset ${e} must be greater than or equal to the current offset ${this.offset()}`);
    for (e = Math.min(e, this.message.length);;) {
      const t = this.offset();
      if (t === e) break;
      if (t > e) throw Error(`targetOffset ${e} is at invalid UTF-16 code unit boundary`);
      if (this.bump(), this.isEOF()) break
    }
  }
  bumpSpace() {
    for (; !this.isEOF() && fe(this.char());) this.bump()
  }
  peek() {
    if (this.isEOF()) return null;
    const e = this.char(),
      t = this.offset();
    return this.message.charCodeAt(t + (e >= 65536 ? 2 : 1)) ?? null
  }
};

function se(e) {
  return e >= 97 && e <= 122 || e >= 65 && e <= 90
}

function ce(e) {
  return 45 === e || 46 === e || e >= 48 && e <= 57 || 95 === e || e >= 97 && e <= 122 || e >= 65 &&
    e <= 90 || 183 == e || e >= 192 && e <= 214 || e >= 216 && e <= 246 || e >= 248 && e <= 893 ||
    e >= 895 && e <= 8191 || e >= 8204 && e <= 8205 || e >= 8255 && e <= 8256 || e >= 8304 && e <=
    8591 || e >= 11264 && e <= 12271 || e >= 12289 && e <= 55295 || e >= 63744 && e <= 64975 || e >=
    65008 && e <= 65533 || e >= 65536 && e <= 983039
}

function fe(e) {
  return e >= 9 && e <= 13 || 32 === e || 133 === e || e >= 8206 && e <= 8207 || 8232 === e ||
    8233 === e
}

function de(e) {
  e.forEach(e => {
    if (delete e.location, $(e) || V(e))
      for (const t in e.options) delete e.options[t].location, de(e.options[t].value);
    else R(e) && Q(e.style) || (U(e) || j(e)) && q(e.style) ? delete e.style.location : W(e) &&
      de(e.children)
  })
}

function he(e, t = {}) {
  t = {
    shouldParseSkeletons: !0,
    requiresOtherClause: !0,
    ...t
  };
  const n = new ue(e, t).parse();
  if (n.err) {
    const e = SyntaxError(B[n.err.kind]);
    throw e.location = n.err.location, e.originalMessage = n.err.message, e
  }
  return t?.captureLocation || de(n.val), n.val
}
var pe = function (e) {
    return e.MISSING_VALUE = "MISSING_VALUE", e.INVALID_VALUE = "INVALID_VALUE", e
      .MISSING_INTL_API = "MISSING_INTL_API", e
  }({}),
  me = class extends Error {
    constructor(e, t, n) {
      super(e), this.code = t, this.originalMessage = n
    }
    toString() {
      return `[formatjs Error: ${this.code}] ${this.message}`
    }
  },
  ge = class extends me {
    constructor(e, t, n, r) {
      super(`Invalid values for "${e}": "${t}". Options are "${Object.keys(n).join('", "')}"`, "INVALID_VALUE", r)
    }
  },
  ye = class extends me {
    constructor(e, t, n) {
      super(`Value for "${e}" must be of type ${t}`, "INVALID_VALUE", n)
    }
  },
  be = class extends me {
    constructor(e, t) {
      super(`The intl string context variable "${e}" was not provided to the string "${t}"`, "MISSING_VALUE", t)
    }
  };

function ve(e) {
  return "function" == typeof e
}

function ke(e, t, n, r, a, l, i) {
  if (1 === e.length && M(e[0])) return [{
    type: 0,
    value: e[0].value
  }];
  const o = [];
  for (const s of e) {
    if (M(s)) {
      o.push({
        type: 0,
        value: s.value
      });
      continue
    }
    if (G(s)) {
      "number" == typeof l && o.push({
        type: 0,
        value: n.getNumberFormat(t).format(l)
      });
      continue
    }
    const {
      value: e
    } = s;
    if (!a || !(e in a)) throw new be(e, i);
    let u = a[e];
    if (F(s)) u && "string" != typeof u && "number" != typeof u && "bigint" != typeof u || (u =
        "string" == typeof u || "number" == typeof u || "bigint" == typeof u ? String(u) : ""), o
      .push({
        type: "string" == typeof u ? 0 : 1,
        value: u
      });
    else {
      if (U(s)) {
        const e = "string" == typeof s.style ? r.date[s.style] : q(s.style) ? s.style
          .parsedOptions : void 0;
        o.push({
          type: 0,
          value: n.getDateTimeFormat(t, e).format(u)
        });
        continue
      }
      if (j(s)) {
        const e = "string" == typeof s.style ? r.time[s.style] : q(s.style) ? s.style
          .parsedOptions : r.time.medium;
        o.push({
          type: 0,
          value: n.getDateTimeFormat(t, e).format(u)
        });
        continue
      }
      if (R(s)) {
        const e = "string" == typeof s.style ? r.number[s.style] : Q(s.style) ? s.style
          .parsedOptions : void 0;
        if (e && e.scale) {
          const t = e.scale || 1;
          if ("bigint" == typeof u) {
            if (!Number.isInteger(t)) throw new TypeError(`Cannot apply fractional scale ${t} to bigint value. Scale must be an integer when formatting bigint.`);
            u *= BigInt(t)
          } else u *= t
        }
        o.push({
          type: 0,
          value: n.getNumberFormat(t, e).format(u)
        });
        continue
      }
      if (W(s)) {
        const {
          children: e,
          value: u
        } = s, c = a[u];
        if (!ve(c)) throw new ye(u, "function", i);
        let f = c(ke(e, t, n, r, a, l).map(e => e.value));
        Array.isArray(f) || (f = [f]), o.push(...f.map(e => ({
          type: "string" == typeof e ? 0 : 1,
          value: e
        })))
      }
      if ($(s)) {
        const e = u,
          l = (Object.prototype.hasOwnProperty.call(s.options, e) ? s.options[e] : void 0) || s
          .options.other;
        if (!l) throw new ge(s.value, u, Object.keys(s.options), i);
        o.push(...ke(l.value, t, n, r, a));
        continue
      }
      if (V(s)) {
        const e = `=${u}`;
        let l = Object.prototype.hasOwnProperty.call(s.options, e) ? s.options[e] : void 0;
        if (!l) {
          if (!Intl.PluralRules) throw new me(
            'Intl.PluralRules is not available in this environment.\nTry polyfilling it using "@formatjs/intl-pluralrules"\n',
            "MISSING_INTL_API", i);
          const e = "bigint" == typeof u ? Number(u) : u,
            r = n.getPluralRules(t, {
              type: s.pluralType
            }).select(e - (s.offset || 0));
          l = (Object.prototype.hasOwnProperty.call(s.options, r) ? s.options[r] : void 0) || s
            .options.other
        }
        if (!l) throw new ge(s.value, u, Object.keys(s.options), i);
        const c = "bigint" == typeof u ? Number(u) : u;
        o.push(...ke(l.value, t, n, r, a, c - (s.offset || 0)));
        continue
      }
    }
  }
  return (u = o).length < 2 ? u : u.reduce((e, t) => {
    const n = e[e.length - 1];
    return n && 0 === n.type && 0 === t.type ? n.value += t.value : e.push(t), e
  }, []);
  var u
}

function we(e, t) {
  return t ? Object.keys(e).reduce((n, r) => {
    var a, l;
    return n[r] = (a = e[r], (l = t[r]) ? {
      ...a,
      ...l,
      ...Object.keys(a).reduce((e, t) => (e[t] = {
        ...a[t],
        ...l[t]
      }, e), {})
    } : a), n
  }, {
    ...e
  }) : e
}

function Se(e) {
  return {
    create: () => ({
      get: t => e[t],
      set(t, n) {
        e[t] = n
      }
    })
  }
}
var Ee = class e {
    constructor(t, n = e.defaultLocale, r, a) {
      if (this.formatterCache = {
          number: {},
          dateTime: {},
          pluralRules: {}
        }, this.format = e => {
          const t = this.formatToParts(e);
          if (1 === t.length) return t[0].value;
          const n = t.reduce((e, t) => (e.length && 0 === t.type && "string" == typeof e[e
            .length - 1] ? e[e.length - 1] += t.value : e.push(t.value), e), []);
          return n.length <= 1 ? n[0] || "" : n
        }, this.formatToParts = e => ke(this.ast, this.locales, this.formatters, this.formats, e,
          void 0, this.message), this.resolvedOptions = () => ({
          locale: this.resolvedLocale?.toString() || Intl.NumberFormat.supportedLocalesOf(this
            .locales)[0]
        }), this.getAst = () => this.ast, this.locales = n, this.resolvedLocale = e.resolveLocale(
          n), "string" == typeof t) {
        if (this.message = t, !e.__parse) throw new TypeError(
          "IntlMessageFormat.__parse must be set to process `message` of type `string`");
        const {
          ...n
        } = a || {};
        this.ast = e.__parse(t, {
          ...n,
          locale: this.resolvedLocale
        })
      } else this.ast = t;
      if (!Array.isArray(this.ast)) throw new TypeError(
        "A message must be provided as a String or AST.");
      this.formats = we(e.formats, r), this.formatters = a && a.formatters || function (e = {
        number: {},
        dateTime: {},
        pluralRules: {}
      }) {
        return {
          getNumberFormat: p((...e) => new Intl.NumberFormat(...e), {
            cache: Se(e.number),
            strategy: S.variadic
          }),
          getDateTimeFormat: p((...e) => new Intl.DateTimeFormat(...e), {
            cache: Se(e.dateTime),
            strategy: S.variadic
          }),
          getPluralRules: p((...e) => new Intl.PluralRules(...e), {
            cache: Se(e.pluralRules),
            strategy: S.variadic
          })
        }
      }(this.formatterCache)
    }
    static {
      this.memoizedDefaultLocale = null
    }
    static get defaultLocale() {
      return e.memoizedDefaultLocale || (e.memoizedDefaultLocale = (new Intl.NumberFormat)
        .resolvedOptions().locale), e.memoizedDefaultLocale
    }
    static {
      const e = new Map;
      this.resolveLocale = t => {
        if (void 0 === Intl.Locale) return;
        const n = "string" == typeof t ? e.get(t) : void 0;
        if (void 0 !== n) return n;
        const r = Intl.NumberFormat.supportedLocalesOf(t),
          a = new Intl.Locale(r.length > 0 ? r[0] : "string" == typeof t ? t : t[0]);
        return "string" == typeof t && e.size < 64 && e.set(t, a), a
      }
    }
    static {
      this.__parse = he
    }
    static {
      this.formats = {
        number: {
          integer: {
            maximumFractionDigits: 0
          },
          currency: {
            style: "currency"
          },
          percent: {
            style: "percent"
          }
        },
        date: {
          short: {
            month: "numeric",
            day: "numeric",
            year: "2-digit"
          },
          medium: {
            month: "short",
            day: "numeric",
            year: "numeric"
          },
          long: {
            month: "long",
            day: "numeric",
            year: "numeric"
          },
          full: {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric"
          }
        },
        time: {
          short: {
            hour: "numeric",
            minute: "numeric"
          },
          medium: {
            hour: "numeric",
            minute: "numeric",
            second: "numeric"
          },
          long: {
            hour: "numeric",
            minute: "numeric",
            second: "numeric",
            timeZoneName: "short"
          },
          full: {
            hour: "numeric",
            minute: "numeric",
            second: "numeric",
            timeZoneName: "short"
          }
        }
      }
    }
  },
  Te = class e extends Error {
    constructor(t, n, r) {
      const a = r ? r instanceof Error ? r : new Error(String(r)) : void 0;
      super(`[@formatjs/intl Error ${t}] ${n}\n${a?`\n${a.message}\n${a.stack}`:""}`), this.code = t, "function" == typeof Error
        .captureStackTrace && Error.captureStackTrace(this, e)
    }
  },
  Pe = class extends Te {
    constructor(e, t) {
      super("UNSUPPORTED_FORMATTER", e, t)
    }
  },
  Ce = class extends Te {
    constructor(e, t) {
      super("INVALID_CONFIG", e, t)
    }
  },
  Ne = class extends Te {
    constructor(e, t) {
      super("MISSING_DATA", e, t)
    }
  },
  Le = class extends Te {
    constructor(e, t, n) {
      super("FORMAT_ERROR", `${e}\nLocale: ${t}\n`, n), this.locale = t
    }
  },
  _e = class extends Le {
    constructor(e, t, n, r) {
      super(`${e}\nMessageID: ${n?.id}\nDefault Message: ${n?.defaultMessage}\nDescription: ${n?.description}\n`, t, r), this.descriptor = n, this.locale = t
    }
  },
  xe = class extends Te {
    constructor(e, t) {
      super("MISSING_TRANSLATION", `Missing message: "${e.id}" for locale "${t}", using ${e.defaultMessage?`default message (${"string"==typeof e.defaultMessage?e.defaultMessage:e.defaultMessage.map(e=>e.value??JSON.stringify(e)).join()})`:"id"} as fallback.`), this.descriptor = e
    }
  };

function He(e, t, n = {}) {
  return t.reduce((t, r) => (r in e ? t[r] = e[r] : r in n && (t[r] = n[r]), t), {})
}
var Ae = {
  formats: {},
  messages: {},
  timeZone: void 0,
  defaultLocale: "en",
  defaultFormats: {},
  fallbackOnEmptyString: !0,
  onError: e => {},
  onWarn: e => {}
};

function Oe(e) {
  return {
    create: () => ({
      get: t => e[t],
      set(t, n) {
        e[t] = n
      }
    })
  }
}

function ze(e, t, n, r) {
  const a = e && e[t];
  let l;
  if (a && (l = a[n]), l) return l;
  r(new Pe(`No ${t} format named: ${n}`))
}

function Ie(e, t) {
  return Object.keys(e).reduce((n, r) => (n[r] = {
    timeZone: t,
    ...e[r]
  }, n), {})
}

function Be(e, t) {
  return Object.keys({
    ...e,
    ...t
  }).reduce((n, r) => (n[r] = {
    ...e[r],
    ...t[r]
  }, n), {})
}

function De(e, t) {
  if (!t) return e;
  const n = Ee.formats;
  return {
    ...n,
    ...e,
    date: Be(Ie(n.date, t), Ie(e.date || {}, t)),
    time: Be(Ie(n.time, t), Ie(e.time || {}, t))
  }
}
var Me = /[{<']/,
  Fe = ({
    locale: e,
    formats: t,
    messages: n,
    defaultLocale: r,
    defaultFormats: a,
    fallbackOnEmptyString: l,
    onError: i,
    timeZone: o,
    defaultRichTextElements: u
  }, s, c = {
    id: ""
  }, f, d) => {
    const {
      id: h,
      defaultMessage: p
    } = c;
    if (!h) throw new Error(
      "[@formatjs/intl] An `id` must be provided to format a message. You can either:\n1. Configure your build toolchain with [babel-plugin-formatjs](https://formatjs.github.io/docs/tooling/babel-plugin)\nor [@formatjs/ts-transformer](https://formatjs.github.io/docs/tooling/ts-transformer) OR\n2. Configure your `eslint` config to include [eslint-plugin-formatjs](https://formatjs.github.io/docs/tooling/linter#enforce-id)\nto autofix this issue"
      );
    const m = String(h),
      g = n && Object.prototype.hasOwnProperty.call(n, m) && n[m];
    if (Array.isArray(g) && 1 === g.length && g[0].type === D.literal) return g[0].value;
    if (void 0 === f) {
      if ("string" == typeof g && "" !== g && !Me.test(g)) return g;
      if (!(g || "" === g || "string" != typeof p || "" === p || e && e !== r && e.toLowerCase() !==
          r.toLowerCase() || Me.test(p))) return p
    }
    if (f = {
        ...u,
        ...f
      }, t = De(t, o), a = De(a, o), !g) {
      if (!1 === l && "" === g) return g;
      if ((!p || e && e.toLowerCase() !== r.toLowerCase()) && i(new xe(c, e)), p) try {
        return s.getMessageFormat(p, r, a, d).format(f)
      } catch (y) {
        return i(new _e(`Error formatting default message for: "${m}", rendering default message verbatim`, e, c, y)), "string" == typeof p ? p : m
      }
      return m
    }
    try {
      return s.getMessageFormat(g, e, t, {
        formatters: s,
        ...d
      }).format(f)
    } catch (y) {
      i(new _e(`Error formatting message: "${m}", using ${p?"default message":"id"} as fallback.`, e, c, y))
    }
    if (p) try {
      return s.getMessageFormat(p, r, a, d).format(f)
    } catch (y) {
      i(new _e(`Error formatting the default message for: "${m}", rendering message verbatim`, e, c, y))
    }
    return "string" == typeof g ? g : "string" == typeof p ? p : m
  },
  Re = ["formatMatcher", "timeZone", "hour12", "weekday", "era", "year", "month", "day", "hour",
    "minute", "second", "timeZoneName", "hourCycle", "dateStyle", "timeStyle", "calendar",
    "numberingSystem", "fractionalSecondDigits"
  ];

function Ue({
  locale: e,
  formats: t,
  onError: n,
  timeZone: r
}, a, l, i = {}) {
  const {
    format: o
  } = i;
  let u = He(i, Re, {
    ...r && {
      timeZone: r
    },
    ...o && ze(t, a, o, n)
  });
  return "time" !== a || u.hour || u.minute || u.second || u.timeStyle || u.dateStyle || (u = {
    ...u,
    hour: "numeric",
    minute: "numeric"
  }), l(e, u)
}

function je(e, t, n, r = {}) {
  const a = "string" == typeof n ? new Date(n || 0) : n;
  try {
    return Ue(e, "date", t, r).format(a)
  } catch (l) {
    e.onError(new Le("Error formatting date.", e.locale, l))
  }
  return String(a)
}

function $e(e, t, n, r = {}) {
  const a = "string" == typeof n ? new Date(n || 0) : n;
  try {
    return Ue(e, "time", t, r).format(a)
  } catch (l) {
    e.onError(new Le("Error formatting time.", e.locale, l))
  }
  return String(a)
}

function Ve(e, t, n, r, a = {}) {
  const l = "string" == typeof n ? new Date(n || 0) : n,
    i = "string" == typeof r ? new Date(r || 0) : r;
  try {
    return Ue(e, "dateTimeRange", t, a).formatRange(l, i)
  } catch (o) {
    e.onError(new Le("Error formatting date time range.", e.locale, o))
  }
  return String(l)
}

function Ge(e, t, n, r = {}) {
  const a = "string" == typeof n ? new Date(n || 0) : n;
  try {
    return Ue(e, "date", t, r).formatToParts(a)
  } catch (l) {
    e.onError(new Le("Error formatting date.", e.locale, l))
  }
  return []
}

function We(e, t, n, r = {}) {
  const a = "string" == typeof n ? new Date(n || 0) : n;
  try {
    return Ue(e, "time", t, r).formatToParts(a)
  } catch (l) {
    e.onError(new Le("Error formatting time.", e.locale, l))
  }
  return []
}
var Qe = ["style", "type", "fallback", "languageDisplay"];

function qe({
  locale: e,
  onError: t
}, n, r, a) {
  Intl.DisplayNames || t(new me(
    'Intl.DisplayNames is not available in this environment.\nTry polyfilling it using "@formatjs/intl-displaynames"\n',
    pe.MISSING_INTL_API));
  const l = He(a, Qe);
  try {
    return n(e, l).of(r)
  } catch (i) {
    t(new Le("Error formatting display name.", e, i))
  }
}
var Ke = ["type", "style"],
  Xe = Date.now();

function Ye(e, t, n, r = {}) {
  const a = Ze(e, t, n, r).reduce((e, t) => {
    const n = t.value;
    return "string" != typeof n ? e.push(n) : "string" == typeof e[e.length - 1] ? e[e.length -
      1] += n : e.push(n), e
  }, []);
  return 1 === a.length ? a[0] : 0 === a.length ? "" : a
}

function Ze({
  locale: e,
  onError: t
}, n, r, a = {}) {
  Intl.ListFormat || t(new me(
    'Intl.ListFormat is not available in this environment.\nTry polyfilling it using "@formatjs/intl-listformat"\n',
    pe.MISSING_INTL_API));
  const l = He(a, Ke);
  try {
    const t = Object.create(null),
      a = Array.from(r).map((e, n) => {
        if ("object" == typeof e && null !== e) {
          const r = function (e) {
            return `${Xe}_${e}_${Xe}`
          }(n);
          return t[r] = e, r
        }
        return String(e)
      });
    return n(e, l).formatToParts(a).map(e => "literal" === e.type ? e : {
      ...e,
      value: t[e.value] || e.value
    })
  } catch (i) {
    t(new Le("Error formatting list.", e, i))
  }
  return r
}
var Je = ["type"];

function et({
  locale: e,
  onError: t
}, n, r, a = {}) {
  Intl.PluralRules || t(new me(
    'Intl.PluralRules is not available in this environment.\nTry polyfilling it using "@formatjs/intl-pluralrules"\n',
    pe.MISSING_INTL_API));
  const l = He(a, Je);
  try {
    return n(e, l).select(r)
  } catch (i) {
    t(new Le("Error formatting plural.", e, i))
  }
  return "other"
}
var tt = ["numeric", "style"];

function nt(e, t, n, r, a = {}) {
  r || (r = "second"), Intl.RelativeTimeFormat || e.onError(new me(
    'Intl.RelativeTimeFormat is not available in this environment.\nTry polyfilling it using "@formatjs/intl-relativetimeformat"\n',
    pe.MISSING_INTL_API));
  try {
    return function ({
      locale: e,
      formats: t,
      onError: n
    }, r, a = {}) {
      const {
        format: l
      } = a;
      return r(e, He(a, tt, !!l && ze(t, "relative", l, n) || {}))
    }(e, t, a).format(n, r)
  } catch (l) {
    e.onError(new Le("Error formatting relative time.", e.locale, l))
  }
  return String(n)
}
var rt = ["style", "currency", "unit", "unitDisplay", "useGrouping", "minimumIntegerDigits",
  "minimumFractionDigits", "maximumFractionDigits", "minimumSignificantDigits",
  "maximumSignificantDigits", "compactDisplay", "currencyDisplay", "currencySign", "notation",
  "signDisplay", "unit", "unitDisplay", "numberingSystem", "trailingZeroDisplay",
  "roundingPriority", "roundingIncrement", "roundingMode"
];

function at({
  locale: e,
  formats: t,
  onError: n
}, r, a = {}) {
  const {
    format: l
  } = a;
  return r(e, He(a, rt, l && ze(t, "number", l, n) || {}))
}

function lt(e, t, n, r = {}) {
  try {
    return at(e, t, r).format(n)
  } catch (a) {
    e.onError(new Le("Error formatting number.", e.locale, a))
  }
  return String(n)
}

function it(e, t, n, r = {}) {
  try {
    return at(e, t, r).formatToParts(n)
  } catch (a) {
    e.onError(new Le("Error formatting number.", e.locale, a))
  }
  return []
}

function ot(e) {
  var t;
  e.onWarn && e.defaultRichTextElements && "string" == typeof ((t = e.messages || {}) ? t[Object
    .keys(t)[0]] : void 0) && e.onWarn(
    '[@formatjs/intl] "defaultRichTextElements" was specified but "message" was not pre-compiled. \nPlease consider using "@formatjs/cli" to pre-compile your messages for performance.\nFor more details see https://formatjs.github.io/docs/getting-started/message-distribution'
    )
}

function ut(e, t) {
  const n = function (e = {
      dateTime: {},
      number: {},
      message: {},
      relativeTime: {},
      pluralRules: {},
      list: {},
      displayNames: {}
    }) {
      const t = Intl.RelativeTimeFormat,
        n = Intl.ListFormat,
        r = Intl.DisplayNames,
        a = p((...e) => new Intl.DateTimeFormat(...e), {
          cache: Oe(e.dateTime),
          strategy: S.variadic
        }),
        l = p((...e) => new Intl.NumberFormat(...e), {
          cache: Oe(e.number),
          strategy: S.variadic
        }),
        i = p((...e) => new Intl.PluralRules(...e), {
          cache: Oe(e.pluralRules),
          strategy: S.variadic
        });
      return {
        getDateTimeFormat: a,
        getNumberFormat: l,
        getMessageFormat: p((e, t, n, r) => new Ee(e, t, n, {
          formatters: {
            getNumberFormat: l,
            getDateTimeFormat: a,
            getPluralRules: i
          },
          ...r
        }), {
          cache: Oe(e.message),
          strategy: S.variadic
        }),
        getRelativeTimeFormat: p((...e) => new t(...e), {
          cache: Oe(e.relativeTime),
          strategy: S.variadic
        }),
        getPluralRules: i,
        getListFormat: p((...e) => new n(...e), {
          cache: Oe(e.list),
          strategy: S.variadic
        }),
        getDisplayNames: p((...e) => new r(...e), {
          cache: Oe(e.displayNames),
          strategy: S.variadic
        })
      }
    }(t),
    r = {
      ...Ae,
      ...e
    },
    {
      locale: a,
      defaultLocale: l,
      onError: i
    } = r;
  return a ? !Intl.NumberFormat.supportedLocalesOf(a).length && i ? i(new Ne(
      `Missing locale data for locale: "${a}" in Intl.NumberFormat. Using default locale: "${l}" as fallback. See https://formatjs.github.io/docs/react-intl#runtime-requirements for more details`)) : !Intl.DateTimeFormat.supportedLocalesOf(a).length && i &&
    i(new Ne(`Missing locale data for locale: "${a}" in Intl.DateTimeFormat. Using default locale: "${l}" as fallback. See https://formatjs.github.io/docs/react-intl#runtime-requirements for more details`)) : (i && i(new Ce(`"locale" was not configured, using "${l}" as fallback. See https://formatjs.github.io/docs/react-intl/api#intlshape for more details`)),
      r.locale = r.defaultLocale || "en"), ot(r), {
      ...r,
      formatters: n,
      formatNumber: lt.bind(null, r, n.getNumberFormat),
      formatNumberToParts: it.bind(null, r, n.getNumberFormat),
      formatRelativeTime: nt.bind(null, r, n.getRelativeTimeFormat),
      formatDate: je.bind(null, r, n.getDateTimeFormat),
      formatDateToParts: Ge.bind(null, r, n.getDateTimeFormat),
      formatTime: $e.bind(null, r, n.getDateTimeFormat),
      formatDateTimeRange: Ve.bind(null, r, n.getDateTimeFormat),
      formatTimeToParts: We.bind(null, r, n.getDateTimeFormat),
      formatPlural: et.bind(null, r, n.getPluralRules),
      formatMessage: Fe.bind(null, r, n),
      $t: Fe.bind(null, r, n),
      formatList: Ye.bind(null, r, n.getListFormat),
      formatListToParts: Ze.bind(null, r, n.getListFormat),
      formatDisplayName: qe.bind(null, r, n.getDisplayNames)
    }
}
var st = e();

function ct(e, t, n = Error) {
  if (!e) throw new n(t)
}

function ft(e) {
  ct(e,
    "[React Intl] Could not find required `intl` object. <IntlProvider> needs to exist in the component ancestry."
    )
}
var dt = {
    ...Ae,
    textComponent: h.Fragment
  },
  ht = e => h.Children.toArray(e).map((e, t) => h.isValidElement(e) ? (0, st.jsx)(h.Fragment, {
    children: e
  }, t) : e);

function pt(e, t) {
  if (e === t) return !0;
  if (!e || !t) return !1;
  var n = Object.keys(e),
    r = Object.keys(t),
    a = n.length;
  if (r.length !== a) return !1;
  for (var l = 0; l < a; l++) {
    var i = n[l];
    if (e[i] !== t[i] || !Object.prototype.hasOwnProperty.call(t, i)) return !1
  }
  return !0
}
var mt = h.createContext(null),
  gt = mt.Provider;

function yt() {
  const e = h.useContext(mt);
  return ft(e), e
}
var bt = function (e) {
    return e.formatDate = "FormattedDate", e.formatTime = "FormattedTime", e.formatNumber =
      "FormattedNumber", e.formatList = "FormattedList", e.formatDisplayName =
      "FormattedDisplayName", e
  }(bt || {}),
  vt = function (e) {
    return e.formatDate = "FormattedDateParts", e.formatTime = "FormattedTimeParts", e
      .formatNumber = "FormattedNumberParts", e.formatList = "FormattedListParts", e
  }(vt || {});

function kt(e) {
  const t = t => {
    const n = yt(),
      {
        value: r,
        children: a,
        ...l
      } = t,
      i = "string" == typeof r ? new Date(r || 0) : r;
    return a("formatDate" === e ? n.formatDateToParts(i, l) : n.formatTimeToParts(i, l))
  };
  return t.displayName = vt[e], t
}

function wt(e) {
  const t = t => {
    const n = yt(),
      {
        value: r,
        children: a,
        ...l
      } = t,
      i = n[e](r, l);
    return "function" == typeof a ? a(i) : (0, st.jsx)(n.textComponent || h.Fragment, {
      children: i
    })
  };
  return t.displayName = bt[e], t
}

function St(e) {
  return e ? Object.keys(e).reduce((t, n) => {
    const r = e[n];
    var a;
    return t[n] = ve(r) ? (a = r, function (e) {
      return a(ht(e))
    }) : r, t
  }, {}) : e
}
var Et = (e, t, n, r, ...a) => {
  const l = Fe(e, t, n, St(r), ...a);
  return Array.isArray(l) ? ht(l) : l
};

function Tt(e) {
  const {
    formatMessage: t,
    textComponent: n = h.Fragment
  } = yt(), {
    id: r,
    description: a,
    defaultMessage: l,
    values: i,
    children: o,
    tagName: u = n,
    ignoreTag: s
  } = e, c = t({
    id: r,
    description: a,
    defaultMessage: l
  }, i, {
    ignoreTag: s
  });
  return "function" == typeof o ? o(Array.isArray(c) ? c : [c]) : u ? (0, st.jsx)(u, {
    children: c
  }) : (0, st.jsx)(st.Fragment, {
    children: c
  })
}
Tt.displayName = "FormattedMessage";
var Pt = h.memo(Tt, function (e, t) {
  const {
    values: n,
    ...r
  } = e, {
    values: a,
    ...l
  } = t;
  return pt(a, n) && pt(r, l)
});
Pt.displayName = "MemoizedFormattedMessage";

function Ct(e) {
  const t = h.useRef({
      dateTime: {},
      number: {},
      message: {},
      relativeTime: {},
      pluralRules: {},
      list: {},
      displayNames: {}
    }),
    n = h.useRef(void 0),
    r = h.useRef(void 0),
    a = {};
  for (const i in e) void 0 !== e[i] && (a[i] = e[i]);
  const l = function (e) {
    return {
      locale: e.locale,
      timeZone: e.timeZone,
      fallbackOnEmptyString: e.fallbackOnEmptyString,
      formats: e.formats,
      textComponent: e.textComponent,
      messages: e.messages,
      defaultLocale: e.defaultLocale,
      defaultFormats: e.defaultFormats,
      onError: e.onError,
      onWarn: e.onWarn,
      wrapRichTextChunksInFragment: e.wrapRichTextChunksInFragment,
      defaultRichTextElements: e.defaultRichTextElements
    }
  }({
    ...dt,
    ...a
  });
  return n.current && pt(n.current, l) || (n.current = l, r.current = (({
    defaultRichTextElements: e,
    ...t
  }, n) => {
    const r = St(e),
      a = ut({
        ...dt,
        ...t,
        defaultRichTextElements: r
      }, n),
      l = {
        locale: a.locale,
        timeZone: a.timeZone,
        fallbackOnEmptyString: a.fallbackOnEmptyString,
        formats: a.formats,
        defaultLocale: a.defaultLocale,
        defaultFormats: a.defaultFormats,
        messages: a.messages,
        onError: a.onError,
        defaultRichTextElements: r
      };
    return {
      ...a,
      formatMessage: Et.bind(null, l, a.formatters),
      $t: Et.bind(null, l, a.formatters)
    }
  })(l, t.current)), ft(r.current), (0, st.jsx)(gt, {
    value: r.current,
    children: e.children
  })
}
Ct.displayName = "IntlProvider";
var Nt = Ct,
  Lt = 3600;

function _t(e) {
  const t = Math.abs(e);
  return t < 60 ? "second" : t < Lt ? "minute" : t < 86400 ? "hour" : "day"
}

function xt(e) {
  switch (e) {
    case "second":
      return 1;
    case "minute":
      return 60;
    case "hour":
      return Lt;
    default:
      return 86400
  }
}
var Ht = ["second", "minute", "hour"];

function At(e = "second") {
  return Ht.indexOf(e) > -1
}
var Ot = e => {
  const {
    formatRelativeTime: t,
    textComponent: n
  } = yt(), {
    children: r,
    value: a,
    unit: l,
    ...i
  } = e, o = t(a || 0, l, i);
  return "function" == typeof r ? r(o) : n ? (0, st.jsx)(n, {
    children: o
  }) : (0, st.jsx)(st.Fragment, {
    children: o
  })
};
(({
  value: e = 0,
  unit: t = "second",
  updateIntervalInSeconds: n,
  ...r
}) => {
  ct(!n || !(!n || !At(t)), "Cannot schedule update with unit longer than hour");
  const [a, l] = h.useState(), [i, o] = h.useState(0), [u, s] = h.useState(0), c = h.useRef(
    void 0);
  t === a && e === i || (o(e || 0), l(t), s(At(t) ? function (e, t) {
    if (!e) return 0;
    switch (t) {
      case "second":
        return e;
      case "minute":
        return 60 * e;
      default:
        return e * Lt
    }
  }(e, t) : 0)), h.useEffect(() => {
    function e() {
      clearTimeout(c.current)
    }
    if (e(), !n || !At(t)) return e;
    const r = u - n,
      a = _t(r);
    if ("day" === a) return e;
    const l = xt(a),
      i = r - r % l,
      o = i >= u ? i - l : i,
      f = Math.abs(o - u);
    return u !== o && (c.current = setTimeout(() => s(o), 1e3 * f)), e
  }, [u, n, t]);
  let f = e || 0,
    d = t;
  if (At(t) && "number" == typeof u && n) {
    d = _t(u);
    const e = xt(d);
    f = Math.round(u / e)
  }
  return (0, st.jsx)(Ot, {
    value: f,
    unit: d,
    ...r
  })
}).displayName = "FormattedRelativeTime";
wt("formatDate"), wt("formatTime"), wt("formatNumber"), wt("formatList"), wt("formatDisplayName"),
  kt("formatDate"), kt("formatTime");
var zt = "preferred_locale";

function It() {
  const [e, t] = (0, h.useState)(r), [a, l] = (0, h.useState)(!0);
  return (0, h.useEffect)(() => {
    (async () => {
      try {
        const e = (await chrome.storage.local.get(zt))[zt];
        e && i.includes(e) ? t(e) : t(n())
      } catch {
        t(n())
      } finally {
        l(!1)
      }
    })();
    const e = (e, n) => {
      if ("local" === n && e[zt]) {
        const n = e[zt].newValue;
        n && i.includes(n) && t(n)
      }
    };
    return chrome.storage.onChanged.addListener(e), () => {
      chrome.storage.onChanged.removeListener(e)
    }
  }, []), {
    locale: e,
    setLocale: (0, h.useCallback)(async e => {
      try {
        await chrome.storage.local.set({
          [zt]: e
        }), t(e)
      } catch (n) {
        throw n
      }
    }, []),
    isLoading: a
  }
}

function Bt({
  children: e
}) {
  const {
    locale: t,
    isLoading: n
  } = It(), [a, l] = (0, h.useState)({}), [i, o] = (0, h.useState)(!0);
  return (0, h.useEffect)(() => {
    n || (async () => {
      o(!0);
      try {
        const e = await fetch(chrome.runtime.getURL(`i18n/${t}.json`));
        if (e.ok) {
          const t = await e.json();
          l(t)
        } else l({})
      } catch {
        l({})
      } finally {
        o(!1)
      }
    })()
  }, [t, n]), n || i ? null : (0, st.jsx)(Nt, {
    locale: t,
    defaultLocale: r,
    messages: a,
    onError: Mt,
    children: e
  })
}
var Dt = new Set;

function Mt(e) {
  if (e.message.includes("MISSING_TRANSLATION")) {
    if (Dt.has(e.message)) return;
    Dt.add(e.message)
  }
}
export {
  d as a, yt as i, It as n, c as o, Pt as r, Bt as t
};
