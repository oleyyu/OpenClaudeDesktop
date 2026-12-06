var e = Object.create,
  t = Object.defineProperty,
  r = Object.getOwnPropertyDescriptor,
  n = Object.getOwnPropertyNames,
  o = Object.getPrototypeOf,
  u = Object.prototype.hasOwnProperty,
  a = (e, t, r) => () => {
    if (r) throw r[0];
    try {
      return e && (t = e(e = 0)), t
    } catch (n) {
      throw r = [n], n
    }
  },
  i = (e, t) => () => (t || (e((t = {
    exports: {}
  }).exports, t), e = null), t.exports),
  s = (e, r) => {
    let n = {};
    for (var o in e) t(n, o, {
      get: e[o],
      enumerable: !0
    });
    return r || t(n, Symbol.toStringTag, {
      value: "Module"
    }), n
  },
  l = (e, o, a, i) => {
    if (o && "object" == typeof o || "function" == typeof o)
      for (var s, l = n(o), c = 0, f = l.length; c < f; c++) s = l[c], u.call(e, s) || s === a || t(
        e, s, {
          get: (e => o[e]).bind(null, s),
          enumerable: !(i = r(o, s)) || i.enumerable
        });
    return e
  },
  c = (r, n, a) => (a = null != r ? e(o(r)) : {}, l(!n && r && r.__esModule && u.call(r,
    "default") ? a : t(a, "default", {
      value: r,
      enumerable: !0
    }), r)),
  f = e => u.call(e, "module.exports") ? e["module.exports"] : l(t({}, "__esModule", {
    value: !0
  }), e),
  p = (e => "undefined" != typeof require ? require : "undefined" != typeof Proxy ? new Proxy(e, {
    get: (e, t) => ("undefined" != typeof require ? require : e)[t]
  }) : e)(function (e) {
    if ("undefined" != typeof require) return require.apply(this, arguments);
    throw Error('Calling `require` for "' + e +
      "\" in an environment that doesn't expose the `require` function. See https://rolldown.rs/in-depth/bundling-cjs#require-external-modules for more details."
      )
  }),
  y = i(e => {
    var t = Symbol.for("react.transitional.element"),
      r = Symbol.for("react.portal"),
      n = Symbol.for("react.fragment"),
      o = Symbol.for("react.strict_mode"),
      u = Symbol.for("react.profiler"),
      a = Symbol.for("react.consumer"),
      i = Symbol.for("react.context"),
      s = Symbol.for("react.forward_ref"),
      l = Symbol.for("react.suspense"),
      c = Symbol.for("react.memo"),
      f = Symbol.for("react.lazy"),
      p = Symbol.for("react.activity"),
      y = Symbol.iterator;
    var d = {
        isMounted: function () {
          return !1
        },
        enqueueForceUpdate: function () {},
        enqueueReplaceState: function () {},
        enqueueSetState: function () {}
      },
      h = Object.assign,
      m = {};

    function v(e, t, r) {
      this.props = e, this.context = t, this.refs = m, this.updater = r || d
    }

    function b() {}

    function _(e, t, r) {
      this.props = e, this.context = t, this.refs = m, this.updater = r || d
    }
    v.prototype.isReactComponent = {}, v.prototype.setState = function (e, t) {
      if ("object" != typeof e && "function" != typeof e && null != e) throw Error(
        "takes an object of state variables to update or a function which returns an object of state variables."
        );
      this.updater.enqueueSetState(this, e, t, "setState")
    }, v.prototype.forceUpdate = function (e) {
      this.updater.enqueueForceUpdate(this, e, "forceUpdate")
    }, b.prototype = v.prototype;
    var S = _.prototype = new b;
    S.constructor = _, h(S, v.prototype), S.isPureReactComponent = !0;
    var g = Array.isArray;

    function E() {}
    var j = {
        H: null,
        A: null,
        T: null,
        S: null
      },
      w = Object.prototype.hasOwnProperty;

    function k(e, r, n) {
      var o = n.ref;
      return {
        $$typeof: t,
        type: e,
        key: r,
        ref: void 0 !== o ? o : null,
        props: n
      }
    }

    function R(e) {
      return "object" == typeof e && null !== e && e.$$typeof === t
    }
    var x = /\/+/g;

    function H(e, t) {
      return "object" == typeof e && null !== e && null != e.key ? (r = "" + e.key, n = {
        "=": "=0",
        ":": "=2"
      }, "$" + r.replace(/[=:]/g, function (e) {
        return n[e]
      })) : t.toString(36);
      var r, n
    }

    function O(e, n, o, u, a) {
      var i = typeof e;
      "undefined" !== i && "boolean" !== i || (e = null);
      var s, l, c = !1;
      if (null === e) c = !0;
      else switch (i) {
        case "bigint":
        case "string":
        case "number":
          c = !0;
          break;
        case "object":
          switch (e.$$typeof) {
            case t:
            case r:
              c = !0;
              break;
            case f:
              return O((c = e._init)(e._payload), n, o, u, a)
          }
      }
      if (c) return a = a(e), c = "" === u ? "." + H(e, 0) : u, g(a) ? (o = "", null != c && (o =
        c.replace(x, "$&/") + "/"), O(a, n, o, "", function (e) {
        return e
      })) : null != a && (R(a) && (s = a, l = o + (null == a.key || e && e.key === a.key ?
        "" : ("" + a.key).replace(x, "$&/") + "/") + c, a = k(s.type, l, s.props)), n.push(
        a)), 1;
      c = 0;
      var p, d = "" === u ? "." : u + ":";
      if (g(e))
        for (var h = 0; h < e.length; h++) c += O(u = e[h], n, o, i = d + H(u, h), a);
      else if ("function" == typeof (h = null === (p = e) || "object" != typeof p ? null :
          "function" == typeof (p = y && p[y] || p["@@iterator"]) ? p : null))
        for (e = h.call(e), h = 0; !(u = e.next()).done;) c += O(u = u.value, n, o, i = d + H(u,
          h++), a);
      else if ("object" === i) {
        if ("function" == typeof e.then) return O(function (e) {
          switch (e.status) {
            case "fulfilled":
              return e.value;
            case "rejected":
              throw e.reason;
            default:
              switch ("string" == typeof e.status ? e.then(E, E) : (e.status = "pending", e
                  .then(function (t) {
                    "pending" === e.status && (e.status = "fulfilled", e.value = t)
                  }, function (t) {
                    "pending" === e.status && (e.status = "rejected", e.reason = t)
                  })), e.status) {
                case "fulfilled":
                  return e.value;
                case "rejected":
                  throw e.reason
              }
          }
          throw e
        }(e), n, o, u, a);
        throw n = String(e), Error("Objects are not valid as a React child (found: " + (
          "[object Object]" === n ? "object with keys {" + Object.keys(e).join(", ") + "}" : n
          ) + "). If you meant to render a collection of children, use an array instead.")
      }
      return c
    }

    function C(e, t, r) {
      if (null == e) return e;
      var n = [],
        o = 0;
      return O(e, n, "", "", function (e) {
        return t.call(r, e, o++)
      }), n
    }

    function $(e) {
      if (-1 === e._status) {
        var t = e._result;
        (t = t()).then(function (t) {
          0 !== e._status && -1 !== e._status || (e._status = 1, e._result = t)
        }, function (t) {
          0 !== e._status && -1 !== e._status || (e._status = 2, e._result = t)
        }), -1 === e._status && (e._status = 0, e._result = t)
      }
      if (1 === e._status) return e._result.default;
      throw e._result
    }
    var P = "function" == typeof reportError ? reportError : function (e) {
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
      I = {
        map: C,
        forEach: function (e, t, r) {
          C(e, function () {
            t.apply(this, arguments)
          }, r)
        },
        count: function (e) {
          var t = 0;
          return C(e, function () {
            t++
          }), t
        },
        toArray: function (e) {
          return C(e, function (e) {
            return e
          }) || []
        },
        only: function (e) {
          if (!R(e)) throw Error(
            "React.Children.only expected to receive a single React element child.");
          return e
        }
      };
    e.Activity = p, e.Children = I, e.Component = v, e.Fragment = n, e.Profiler = u, e
      .PureComponent = _, e.StrictMode = o, e.Suspense = l, e
      .__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = j, e
      .__COMPILER_RUNTIME = {
        __proto__: null,
        c: function (e) {
          return j.H.useMemoCache(e)
        }
      }, e.cache = function (e) {
        return function () {
          return e.apply(null, arguments)
        }
      }, e.cacheSignal = function () {
        return null
      }, e.cloneElement = function (e, t, r) {
        if (null == e) throw Error("The argument must be a React element, but you passed " + e +
          ".");
        var n = h({}, e.props),
          o = e.key;
        if (null != t)
          for (u in void 0 !== t.key && (o = "" + t.key), t) !w.call(t, u) || "key" === u ||
            "__self" === u || "__source" === u || "ref" === u && void 0 === t.ref || (n[u] = t[
            u]);
        var u = arguments.length - 2;
        if (1 === u) n.children = r;
        else if (1 < u) {
          for (var a = Array(u), i = 0; i < u; i++) a[i] = arguments[i + 2];
          n.children = a
        }
        return k(e.type, o, n)
      }, e.createContext = function (e) {
        return (e = {
          $$typeof: i,
          _currentValue: e,
          _currentValue2: e,
          _threadCount: 0,
          Provider: null,
          Consumer: null
        }).Provider = e, e.Consumer = {
          $$typeof: a,
          _context: e
        }, e
      }, e.createElement = function (e, t, r) {
        var n, o = {},
          u = null;
        if (null != t)
          for (n in void 0 !== t.key && (u = "" + t.key), t) w.call(t, n) && "key" !== n &&
            "__self" !== n && "__source" !== n && (o[n] = t[n]);
        var a = arguments.length - 2;
        if (1 === a) o.children = r;
        else if (1 < a) {
          for (var i = Array(a), s = 0; s < a; s++) i[s] = arguments[s + 2];
          o.children = i
        }
        if (e && e.defaultProps)
          for (n in a = e.defaultProps) void 0 === o[n] && (o[n] = a[n]);
        return k(e, u, o)
      }, e.createRef = function () {
        return {
          current: null
        }
      }, e.forwardRef = function (e) {
        return {
          $$typeof: s,
          render: e
        }
      }, e.isValidElement = R, e.lazy = function (e) {
        return {
          $$typeof: f,
          _payload: {
            _status: -1,
            _result: e
          },
          _init: $
        }
      }, e.memo = function (e, t) {
        return {
          $$typeof: c,
          type: e,
          compare: void 0 === t ? null : t
        }
      }, e.startTransition = function (e) {
        var t = j.T,
          r = {};
        j.T = r;
        try {
          var n = e(),
            o = j.S;
          null !== o && o(r, n), "object" == typeof n && null !== n && "function" == typeof n
            .then && n.then(E, P)
        } catch (u) {
          P(u)
        } finally {
          null !== t && null !== r.types && (t.types = r.types), j.T = t
        }
      }, e.unstable_useCacheRefresh = function () {
        return j.H.useCacheRefresh()
      }, e.use = function (e) {
        return j.H.use(e)
      }, e.useActionState = function (e, t, r) {
        return j.H.useActionState(e, t, r)
      }, e.useCallback = function (e, t) {
        return j.H.useCallback(e, t)
      }, e.useContext = function (e) {
        return j.H.useContext(e)
      }, e.useDebugValue = function () {}, e.useDeferredValue = function (e, t) {
        return j.H.useDeferredValue(e, t)
      }, e.useEffect = function (e, t) {
        return j.H.useEffect(e, t)
      }, e.useEffectEvent = function (e) {
        return j.H.useEffectEvent(e)
      }, e.useId = function () {
        return j.H.useId()
      }, e.useImperativeHandle = function (e, t, r) {
        return j.H.useImperativeHandle(e, t, r)
      }, e.useInsertionEffect = function (e, t) {
        return j.H.useInsertionEffect(e, t)
      }, e.useLayoutEffect = function (e, t) {
        return j.H.useLayoutEffect(e, t)
      }, e.useMemo = function (e, t) {
        return j.H.useMemo(e, t)
      }, e.useOptimistic = function (e, t) {
        return j.H.useOptimistic(e, t)
      }, e.useReducer = function (e, t, r) {
        return j.H.useReducer(e, t, r)
      }, e.useRef = function (e) {
        return j.H.useRef(e)
      }, e.useState = function (e) {
        return j.H.useState(e)
      }, e.useSyncExternalStore = function (e, t, r) {
        return j.H.useSyncExternalStore(e, t, r)
      }, e.useTransition = function () {
        return j.H.useTransition()
      }, e.version = "19.2.4"
  }),
  d = i((e, t) => {
    t.exports = y()
  }),
  h = i(e => {
    var t = Symbol.for("react.transitional.element"),
      r = Symbol.for("react.fragment");

    function n(e, r, n) {
      var o = null;
      if (void 0 !== n && (o = "" + n), void 0 !== r.key && (o = "" + r.key), "key" in r)
        for (var u in n = {}, r) "key" !== u && (n[u] = r[u]);
      else n = r;
      return r = n.ref, {
        $$typeof: t,
        type: e,
        key: o,
        ref: void 0 !== r ? r : null,
        props: n
      }
    }
    e.Fragment = r, e.jsx = n, e.jsxs = n
  }),
  m = i((e, t) => {
    t.exports = h()
  }),
  v = "en-US",
  b = ["en-US", "de-DE", "fr-FR", "ko-KR", "ja-JP", "es-419", "es-ES", "it-IT", "hi-IN", "pt-BR",
    "id-ID"
  ],
  _ = {
    "en-US": "English",
    "de-DE": "Deutsch",
    "fr-FR": "Français",
    "ko-KR": "한국어",
    "ja-JP": "日本語",
    "es-419": "Español (Latinoamérica)",
    "es-ES": "Español (España)",
    "it-IT": "Italiano",
    "hi-IN": "हिन्दी",
    "pt-BR": "Português (Brasil)",
    "id-ID": "Bahasa Indonesia"
  };

function S() {
  const e = navigator.language;
  if (b.includes(e)) return e;
  const t = e.split("-")[0];
  return b.find(e => e.startsWith(t + "-")) || "en-US"
}
export {
  m as a, a as c, f as d, c as f, S as i, s as l, v as n, d as o, _ as r, i as s, b as t, p as u
};
