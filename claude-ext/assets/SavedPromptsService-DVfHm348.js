import {
  a as t,
  f as e,
  o as n
} from "./constants-CpkHHLjZ.js";
var r = {}, s = function(t3, e2, n2) {
  let s2 = Promise.resolve();
  if (e2 && e2.length > 0) {
    const t4 = document.getElementsByTagName("link"), n3 = document.querySelector("meta[property=csp-nonce]"), o3 = n3?.nonce || n3?.getAttribute("nonce");
    i2 = e2.map((e3) => {
      var n4;
      if (e3 = (function(t5) {
        return "/" + t5;
      })(e3), n4 = e3, (e3 = import.meta.resolve ? import.meta.resolve(n4) : new URL(n4, import.meta.url).href) in r) return;
      r[e3] = !0;
      const s3 = e3.endsWith(".css");
      for (let r2 = t4.length - 1; r2 >= 0; r2--) {
        const n5 = t4[r2];
        if (n5.href === e3 && (!s3 || n5.rel === "stylesheet")) return;
      }
      const i3 = document.createElement("link");
      return i3.rel = s3 ? "stylesheet" : "modulepreload", s3 || (i3.as = "script"), i3.crossOrigin = "", i3.href = e3, o3 && i3.setAttribute("nonce", o3), document.head.appendChild(i3), s3 ? new Promise((t5, n5) => {
        i3.addEventListener("load", t5), i3.addEventListener("error", () => n5(new Error(
          `Unable to preload CSS for ${e3}`
        )));
      }) : void 0;
    }), s2 = Promise.all(i2.map((t5) => Promise.resolve(t5).then((t6) => ({
      status: "fulfilled",
      value: t6
    }), (t6) => ({
      status: "rejected",
      reason: t6
    }))));
  }
  var i2;
  function o2(t4) {
    const e3 = new Event("vite:preloadError", {
      cancelable: !0
    });
    if (e3.payload = t4, window.dispatchEvent(e3), !e3.defaultPrevented) throw t4;
  }
  return s2.then((e3) => {
    for (const t4 of e3 || []) t4.status === "rejected" && o2(t4.reason);
    return t3().catch(o2);
  });
}, i = t();
function o(t3) {
  var e2, n2, r2 = "";
  if (typeof t3 == "string" || typeof t3 == "number") r2 += t3;
  else if (typeof t3 == "object")
    if (Array.isArray(t3)) {
      var s2 = t3.length;
      for (e2 = 0; e2 < s2; e2++) t3[e2] && (n2 = o(t3[e2])) && (r2 && (r2 += " "), r2 += n2);
    } else
      for (n2 in t3) t3[n2] && (r2 && (r2 += " "), r2 += n2);
  return r2;
}
function a() {
  for (var t3, e2, n2 = 0, r2 = "", s2 = arguments.length; n2 < s2; n2++) (t3 = arguments[n2]) && (e2 = o(t3)) && (r2 && (r2 += " "), r2 += e2);
  return r2;
}
var c = {
  12: 16,
  14: 16,
  16: 20,
  20: 20,
  24: 24,
  28: 28,
  32: 32
};
function u({
  size: t3 = 20,
  vectorSizeOverride: e2,
  className: n2,
  alt: r2,
  viewBox: s2 = "0 0 20 20",
  children: o2
}) {
  const a2 = e2 || c[t3], u2 = (0, i.jsx)("svg", {
    width: a2,
    height: a2,
    viewBox: s2,
    fill: "currentColor",
    xmlns: "http://www.w3.org/2000/svg",
    style: {
      flexShrink: 0
    },
    className: n2,
    "aria-label": r2,
    "aria-hidden": !r2,
    children: o2
  });
  return e2 ? u2 : (0, i.jsx)("div", {
    className: n2,
    style: {
      width: t3,
      height: t3,
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    },
    children: u2
  });
}
var l = "fcoeoabgfenejglbffodgkkbkcdhcgfn", d = {
  AUTHORIZE_URL: "https://claude.ai/oauth/authorize",
  TOKEN_URL: "https://platform.claude.com/v1/oauth/token",
  SCOPES_STR: "user:profile user:inference user:chat",
  CLIENT_ID: "54511e87-7abf-4923-9d84-d6f24532e871",
  REDIRECT_URI: "chrome-extension://dihbgbndebgnbjfmelmegjepbnkhlgni/oauth_callback.html"
}, h = {
  development: d,
  production: {
    ...d,
    CLIENT_ID: "dae2cad8-15c5-43d2-9046-fcaecc135fa4",
    REDIRECT_URI: `chrome-extension://${l}/oauth_callback.html`
  }
}, p = () => {
  const t3 = "production";
  return {
    environment: t3,
    apiBaseUrl: "https://api.anthropic.com",
    wsApiBaseUrl: "wss://api.anthropic.com",
    oauth: h[t3],
    localBridge: !1
  };
};
function f(t3) {
  let e2, n2, r2, s2 = !1;
  return function(i2) {
    e2 === void 0 ? (e2 = i2, n2 = 0, r2 = -1) : e2 = (function(t4, e3) {
      const n3 = new Uint8Array(t4.length + e3.length);
      return n3.set(t4), n3.set(e3, t4.length), n3;
    })(e2, i2);
    const o2 = e2.length;
    let a2 = 0;
    for (; n2 < o2; ) {
      s2 && (e2[n2] === 10 && (a2 = ++n2), s2 = !1);
      let i3 = -1;
      for (; n2 < o2 && i3 === -1; ++n2) switch (e2[n2]) {
        case 58:
          r2 === -1 && (r2 = n2 - a2);
          break;
        case 13:
          s2 = !0;
        case 10:
          i3 = n2;
      }
      if (i3 === -1) break;
      t3(e2.subarray(a2, i3), r2), a2 = n2, r2 = -1;
    }
    a2 === o2 ? e2 = void 0 : a2 !== 0 && (e2 = e2.subarray(a2), n2 -= a2);
  };
}
var m = function(t3, e2) {
  var n2 = {};
  for (var r2 in t3) Object.prototype.hasOwnProperty.call(t3, r2) && e2.indexOf(r2) < 0 && (n2[r2] = t3[r2]);
  if (t3 != null && typeof Object.getOwnPropertySymbols == "function") {
    var s2 = 0;
    for (r2 = Object.getOwnPropertySymbols(t3); s2 < r2.length; s2++) e2.indexOf(r2[s2]) < 0 && Object.prototype.propertyIsEnumerable.call(t3, r2[s2]) && (n2[r2[s2]] = t3[r2[s2]]);
  }
  return n2;
}, g = "text/event-stream", _ = "last-event-id";
function y(t3, e2) {
  var {
    signal: n2,
    headers: r2,
    onopen: s2,
    onmessage: i2,
    onchunk: o2,
    onclose: a2,
    onerror: c2,
    openWhenHidden: u2,
    fetch: l2
  } = e2, d2 = m(e2, [
    "signal",
    "headers",
    "onopen",
    "onmessage",
    "onchunk",
    "onclose",
    "onerror",
    "openWhenHidden",
    "fetch"
  ]);
  return new Promise((e3, h2) => {
    const p2 = Object.assign({}, r2);
    let m2;
    function y2() {
      m2.abort(), document.hidden || A2();
    }
    p2.accept || (p2.accept = g), typeof document > "u" || u2 || document.addEventListener("visibilitychange", y2);
    let w2 = 1e3, E2 = 0;
    function S2() {
      typeof document > "u" || u2 || document.removeEventListener(
        "visibilitychange",
        y2
      ), clearTimeout(E2), m2.abort();
    }
    n2?.addEventListener("abort", () => {
      S2(), e3();
    });
    const b2 = l2 ?? fetch, T2 = s2 ?? v;
    async function A2() {
      var n3;
      m2 = new AbortController();
      try {
        const n4 = await b2(t3, Object.assign(Object.assign({}, d2), {
          headers: p2,
          signal: m2.signal
        }));
        await T2(n4);
        const r3 = f((function(t4, e4, n5) {
          let r4 = {
            data: "",
            event: "",
            id: "",
            retry: void 0
          };
          const s3 = new TextDecoder();
          return function(i3, o3) {
            if (i3.length === 0) t4?.(r4), r4 = {
              data: "",
              event: "",
              id: "",
              retry: void 0
            };
            else if (o3 > 0) {
              const t5 = s3.decode(i3.subarray(0, o3)), a3 = o3 + (i3[o3 + 1] === 32 ? 2 : 1), c3 = s3.decode(i3.subarray(a3));
              switch (t5) {
                case "data":
                  r4.data = r4.data ? r4.data + `
` + c3 : c3;
                  break;
                case "event":
                  r4.event = c3;
                  break;
                case "id":
                  e4?.(r4.id = c3);
                  break;
                case "retry":
                  const t6 = parseInt(c3, 10);
                  isNaN(t6) || n5 == null || n5(r4.retry = t6);
              }
            }
          };
        })(i2, (t4) => {
          t4 ? p2[_] = t4 : delete p2[_];
        }, (t4) => {
          w2 = t4;
        }));
        await (async function(t4, e4) {
          const n5 = t4.getReader();
          let r4;
          for (; !(r4 = await n5.read()).done; ) {
            const t5 = e4(r4.value);
            t5 != null && typeof t5.then == "function" && await t5;
          }
        })(n4.body, o2 ? (t4) => (r3(t4), o2()) : r3), a2?.(), S2(), e3();
      } catch (r3) {
        if (!m2.signal.aborted) try {
          const t4 = (n3 = c2?.(r3)) !== null && n3 !== void 0 ? n3 : w2;
          clearTimeout(E2), E2 = setTimeout(A2, t4);
        } catch (s3) {
          S2(), h2(s3);
        }
      }
    }
    A2();
  });
}
function v(t3) {
  const e2 = t3.headers.get("content-type");
  if (!e2?.startsWith("text/event-stream")) throw new Error(
    `Expected content-type to be ${g}, Actual: ${e2}`
  );
}
function w(t3, e2) {
  let n2, r2 = 0;
  return {
    arm() {
      n2 || (r2 = Math.min(r2 ? 2 * r2 : t3.first, t3.max), n2 = setTimeout(() => {
        n2 = void 0, e2();
      }, r2));
    },
    disarm() {
      clearTimeout(n2), n2 = void 0, r2 = 0;
    }
  };
}
function E(t3) {
  return typeof t3 == "number" && Number.isInteger(t3) && t3 >= 0;
}
var S = /* @__PURE__ */ new Map(), b = "mcpSessionTabGroups", T = Promise.resolve(), A = [];
function k(t3) {
  return T = T.then(async () => {
    try {
      const e2 = (await chrome.storage.session.get(b))[b] ?? {};
      t3(e2), await chrome.storage.session.set({
        [b]: e2
      });
    } catch {
    }
  });
}
function I(t3) {
  return t3?.sessionId ?? "__legacy_shared__";
}
async function R(t3) {
  const e2 = I(t3), n2 = S.get(e2);
  if (n2?.tabGroupId !== void 0) return n2.lastActiveAt = Date.now(), n2.tabGroupId;
  const r2 = A.length;
  let s2 = await (async function(t4) {
    await T;
    try {
      const e3 = (await chrome.storage.session.get(b))[b]?.[t4];
      return E(e3) ? e3 : void 0;
    } catch {
      return;
    }
  })(e2);
  const i2 = S.get(e2);
  if (i2?.tabGroupId !== void 0) return i2.tabGroupId;
  for (const {
    from: o2,
    to: a2
  } of A.slice(r2)) s2 === o2 && (s2 = a2);
  return S.set(e2, {
    tabGroupId: s2,
    lastActiveAt: Date.now()
  }), s2;
}
function O(t3, e2) {
  const n2 = I(t3);
  S.set(n2, {
    tabGroupId: e2,
    lastActiveAt: Date.now()
  }), k((t4) => {
    t4[n2] = e2;
  });
}
function C(t3, e2) {
  if (t3 !== e2) {
    A.push({
      from: t3,
      to: e2
    });
    for (const n2 of S.values()) n2.tabGroupId === t3 && (n2.tabGroupId = e2);
    k((n2) => {
      for (const [r2, s2] of Object.entries(n2)) s2 === t3 && (n2[r2] = e2);
    });
  }
}
function x() {
  let t3 = 0;
  for (const e2 of S.values()) e2.tabGroupId !== void 0 && t3++;
  return t3;
}
var P = 3e5, D = 8388608, U = "screenshotBytes:";
function N(t3) {
  return I(t3);
}
function L(t3, e2) {
  return `${U}${encodeURIComponent(t3)}:${e2}`;
}
function $() {
  return typeof chrome < "u" && !!chrome.storage?.session && typeof chrome.storage.session.get == "function";
}
var M = new class {
  entries = /* @__PURE__ */ new Map();
  totalEncodedBytes = 0;
  set(t3, e2, n2, r2) {
    if (!e2 || !n2 || n2.length > D) return;
    this.sweepOrphansOnce();
    const s2 = L(N(t3), e2);
    this.remove(s2);
    const i2 = {
      data: n2,
      mimeType: r2,
      storedAt: Date.now()
    };
    this.entries.set(s2, i2), this.totalEncodedBytes += n2.length, this.evictToBudget(), $() && chrome.storage.session.set({
      [s2]: i2
    }).catch((t4) => {
    });
  }
  async get(t3, e2) {
    this.sweepOrphansOnce();
    const n2 = L(N(t3), e2);
    let r2 = this.entries.get(n2);
    if (!r2 && $()) try {
      const t4 = (await chrome.storage.session.get(n2))?.[n2], e3 = t4 && typeof t4.data == "string" && typeof t4.mimeType == "string" && typeof t4.storedAt == "number" && Date.now() - t4.storedAt <= P;
      e3 && !this.entries.has(n2) ? (r2 = t4, this.entries.set(n2, r2), this.totalEncodedBytes += r2.data.length, this.evictToBudget()) : this.entries.has(n2) ? r2 = this.entries.get(
        n2
      ) : t4 && !e3 && chrome.storage.session.remove(n2).catch(() => {
      });
    } catch {
    }
    if (r2) {
      if (!(Date.now() - r2.storedAt > P)) return this.entries.delete(n2), this.entries.set(
        n2,
        r2
      ), {
        data: r2.data,
        mimeType: r2.mimeType
      };
      this.remove(n2);
    }
  }
  deleteByImageId(t3) {
    if (!t3) return;
    const e2 = `:${t3}`;
    for (const n2 of [...this.entries.keys()]) n2.endsWith(e2) && this.remove(n2);
  }
  remove(t3) {
    const e2 = this.entries.get(t3);
    e2 && (this.totalEncodedBytes -= e2.data.length, this.entries.delete(t3)), $() && chrome.storage.session.remove(t3).catch(() => {
    });
  }
  evictToBudget() {
    for (const [t3] of this.entries) {
      if (this.totalEncodedBytes <= D) break;
      this.remove(t3);
    }
  }
  sweepStarted = !1;
  sweepOrphansOnce() {
    !this.sweepStarted && $() && (this.sweepStarted = !0, (async () => {
      try {
        const t3 = await chrome.storage.session.get(null), e2 = Date.now(), n2 = [], r2 = [];
        for (const i2 of Object.keys(t3)) {
          if (!i2.startsWith(U)) continue;
          const s3 = t3[i2];
          typeof s3?.data != "string" || typeof s3?.mimeType != "string" || typeof s3?.storedAt != "number" || e2 - s3.storedAt > P ? n2.push(i2) : this.entries.has(
            i2
          ) || r2.push([i2, s3]);
        }
        n2.length > 0 && await chrome.storage.session.remove(n2), r2.sort((t4, e3) => t4[1].storedAt - e3[1].storedAt);
        const s2 = [];
        for (const [i2, o2] of r2) this.entries.has(i2) || (s2.push([i2, o2]), this.totalEncodedBytes += o2.data.length);
        s2.length > 0 && (this.entries = new Map([...s2, ...this.entries])), this.evictToBudget();
      } catch {
      }
    })());
  }
  _clearForTesting() {
    this.entries.clear(), this.totalEncodedBytes = 0, this.sweepStarted = !1;
  }
}();
function F(t3) {
  return t3 === "bridge" || t3 === "native-messaging" || t3 === "sidepanel-iframe";
}
async function j() {
  if (M._clearForTesting(), $()) {
    const t3 = await chrome.storage.session.get(null), e2 = Object.keys(t3).filter((t4) => t4.startsWith(U));
    e2.length > 0 && await chrome.storage.session.remove(e2);
  }
}
var B = (function(t3) {
  return t3.ACCESS_TOKEN = "accessToken", t3.REFRESH_TOKEN = "refreshToken", t3.TOKEN_EXPIRY = "tokenExpiry", t3.OAUTH_STATE = "oauthState", t3.CODE_VERIFIER = "codeVerifier", t3.SIGN_IN_STATE = "signInState", t3.OAUTH_ORG_SWITCH = "oauthOrgSwitch", t3.LAST_AUTH_FAILURE_REASON = "lastAuthFailureReason", t3.ACCOUNT_UUID = "accountUuid", t3.TOKEN_ORG = "tokenOrg", t3.POSTURE = "posture", t3.LAST_HYBRID_PAIRING = "lastHybridPairing", t3.PAIRING_ORG_MISMATCH = "pairingOrgMismatch", t3.LAST_ACTIVE_ORG_HINT = "lastActiveOrgHint", t3.STARTUP_REAUTH_STATE = "startupReauthState", t3.ANTHROPIC_API_KEY = "anthropicApiKey", t3.SELECTED_MODEL = "selectedModel", t3.SYSTEM_PROMPT = "systemPrompt", t3.DEBUG_MODE = "debugMode", t3.MODEL_SELECTOR_DEBUG = "modelSelectorDebug", t3.SHOW_TRACE_IDS = "showTraceIds", t3.SHOW_SYSTEM_REMINDERS = "showSystemReminders", t3.PERF_TRACE_PILL = "perfTracePill", t3.SAVE_TIMESTAMPED_SCREENSHOTS = "saveTimestampedScreenshots", t3.USE_SESSIONS_API = "useSessionsAPI", t3.SESSIONS_API_HOSTNAME = "sessionsApiHostname", t3.BROWSER_CONTROL_PERMISSION_ACCEPTED = "browserControlPermissionAccepted", t3.PERMISSION_STORAGE = "permissionStorage", t3.LAST_PERMISSION_MODE_PREFERENCE = "lastPermissionModePreference", t3.PERMISSION_CONSENT_OWNER = "permissionConsentOwner", t3.PERMISSION_CONSENT_BY_ACCOUNT = "permissionConsentByAccount", t3.ANONYMOUS_ID = "anonymousId", t3.TEST_DATA_MESSAGES = "test_data_messages", t3.SCHEDULED_TASK_LOGS = "scheduledTaskLogs", t3.SCHEDULED_TASK_STATS = "scheduledTaskStats", t3.PENDING_SCHEDULED_TASK = "pendingScheduledTask", t3.TARGET_TAB_ID = "targetTabId", t3.UPDATE_AVAILABLE = "updateAvailable", t3.TIP_DISPLAY_COUNTS = "tipDisplayCounts", t3.NOTIFICATIONS_ENABLED = "notificationsEnabled", t3.ANNOUNCEMENT_DISMISSED = "announcementDismissed", t3.MODEL_OVERRIDE_SEEN = "modelOverrideSeen", t3.SAVED_PROMPTS = "savedPrompts", t3.SAVED_PROMPT_CATEGORIES = "savedPromptCategories", t3.SKILL_SCHEDULES = "skillSchedules", t3.SKILL_MIGRATION_DONE = "skillMigrationDone", t3.SKILL_CUTOVER_APPLIED = "skillCutoverApplied", t3.SKILL_SCHEDULE_UNLINKED_DISMISSED = "skillScheduleUnlinkedDismissed", t3.SKILL_SCHEDULE_RETIRED_SOURCES = "skillScheduleRetiredSources", t3.DEV_SKILL_MIGRATION_MODE = "devSkillMigrationMode", t3.TAB_GROUPS = "tabGroups", t3.DISMISSED_TAB_GROUPS = "dismissedTabGroups", t3.MCP_TAB_GROUP_ID = "mcpTabGroupId", t3.MCP_CONNECTED = "mcpConnected", t3;
})({}), H = /* @__PURE__ */ new Set([
  "accessToken",
  "refreshToken",
  "tokenExpiry",
  "startupReauthState",
  "posture",
  "pairingOrgMismatch"
]);
function q(t3) {
  return H.has(t3) ? "session" : "local";
}
function W() {
  chrome.storage.local.setAccessLevel?.({
    accessLevel: "TRUSTED_CONTEXTS"
  }).catch(() => {
  });
}
function K(t3) {
  return chrome.storage[q(t3)];
}
function G(t3) {
  const e2 = [], n2 = [];
  for (const r2 of t3) (H.has(r2) ? e2 : n2).push(r2);
  return {
    session: e2,
    local: n2
  };
}
async function z(t3, e2) {
  const n2 = await K(t3).get(t3);
  return n2[t3] !== void 0 ? n2[t3] : e2;
}
async function V(t3, e2) {
  await K(t3).set({
    [t3]: e2
  });
}
async function Y(t3) {
  const {
    session: e2,
    local: n2
  } = G(Array.isArray(t3) ? t3 : [t3]);
  await Promise.all([
    e2.length ? chrome.storage.session.remove(e2) : void 0,
    e2.length + n2.length ? chrome.storage.local.remove([...n2, ...e2]) : void 0
  ]);
}
async function J(t3) {
  const {
    session: e2,
    local: n2
  } = G(t3), [r2, s2] = await Promise.all([
    e2.length ? chrome.storage.session.get(e2) : {},
    n2.length ? chrome.storage.local.get(n2) : {}
  ]);
  return {
    ...s2,
    ...r2
  };
}
async function X(t3) {
  const {
    session: e2,
    local: n2
  } = G(Object.keys(t3)), r2 = (e3) => Object.fromEntries(e3.map((e4) => [e4, t3[e4]]));
  await Promise.all([
    e2.length ? chrome.storage.session.set(r2(e2)) : void 0,
    n2.length ? chrome.storage.local.set(r2(n2)) : void 0
  ]);
}
var Z = /* @__PURE__ */ new Set(["anonymousId", "updateAvailable", "permissionConsentByAccount", "posture"]), Q = ["browserControlPermissionAccepted", "permissionStorage", "lastPermissionModePreference"], tt = "swAnalyticsProfileCache";
async function et() {
  await Y(Object.values(B).filter((t3) => !Z.has(t3)));
  try {
    await chrome.storage.session.remove(tt);
  } catch {
  }
  try {
    await j();
  } catch {
  }
  try {
    await Y([
      "accountUuid",
      "permissionStorage",
      "skillSchedules",
      "skillMigrationDone",
      "skillCutoverApplied",
      "skillScheduleRetiredSources",
      "skillScheduleUnlinkedDismissed",
      "pendingScheduledTask"
    ]), await chrome.storage.session.remove(tt), await j();
  } catch {
  }
}
function nt(t3, e2) {
  const {
    identity: n2,
    awaiting: r2
  } = t3, {
    orgs: s2
  } = t3.policy, i2 = n2 ? t3.pairedPeer : null, o2 = !!r2 && (!n2 || st(n2, r2)) && (!s2 || !r2.orgUuid || s2.includes(r2.orgUuid)), a2 = i2?.hybrid ? "pairing" : o2 ? "resuming" : null;
  return Object.freeze({
    managed: a2 !== null,
    source: a2,
    allowedOrgs: s2,
    pairedPeer: i2,
    identity: n2,
    awaiting: r2,
    gen: e2
  });
}
function rt(t3, e2) {
  return t3 === e2 || !!t3 && !!e2 && t3.accountUuid === e2.accountUuid && t3.orgUuid === e2.orgUuid;
}
function st(t3, e2) {
  return t3.orgUuid === e2.orgUuid && (t3.accountUuid === e2.accountUuid || t3.accountUuid === null || e2.accountUuid === null);
}
function it(t3, e2) {
  return !rt(t3, e2) && !(t3 && e2 && t3.accountUuid === null && e2.accountUuid !== null && t3.orgUuid === e2.orgUuid);
}
function ot(t3, e2) {
  return t3 === e2 || !!t3 && !!e2 && t3.length === e2.length && t3.every((t4, n2) => t4 === e2[n2]);
}
var at, ct, ut, lt = Promise.resolve(), dt = 0, ht = !1, pt = w({
  first: 1e3,
  max: 3e4
}, () => {
  At({}).catch(() => {
  });
}), ft = class extends Error {
  posture;
  constructor(t3, e2) {
    super("posture mirror write failed", {
      cause: e2
    }), this.posture = t3;
  }
}, mt = [], gt = [], _t = new Promise((t3) => {
  ut = t3;
});
function yt(t3) {
  return gt.push(t3), () => {
    const e2 = gt.indexOf(t3);
    e2 >= 0 && gt.splice(e2, 1);
  };
}
function vt(t3) {
  return mt.push(t3), () => {
    const e2 = mt.indexOf(t3);
    e2 >= 0 && mt.splice(e2, 1);
  };
}
function wt() {
  return ct;
}
function Et() {
  return ct?.managed ?? !0;
}
function St() {
  return _t;
}
async function bt(t3) {
  if (!at) throw new Error("posture: an input applied before the boot derive");
  const e2 = at.awaiting, n2 = typeof t3 == "function" ? await t3() : t3;
  at = {
    ...at,
    ...n2
  };
  const r2 = ct ? ct.gen + 1 : 1;
  let s2 = nt(at, r2);
  for (const u2 of gt) try {
    const t4 = u2(ct, s2);
    t4 && (s2 = nt(at = {
      ...at,
      ...t4
    }, r2));
  } catch {
  }
  if ((function(t4, e3, n3) {
    const r3 = "awaiting" in e3 && !rt(n3, e3.awaiting ?? null);
    !ht && rt(n3, t4) && !r3 || (ht = !1, (n3 ? V(B.LAST_HYBRID_PAIRING, n3) : Y(B.LAST_HYBRID_PAIRING)).then(() => {
      dt === ct?.gen && pt.disarm();
    }, (t5) => {
      ht = !0, pt.arm();
    }));
  })(e2, n2, at.awaiting), ct && (o2 = s2, (i2 = ct).source === o2.source && ot(i2.allowedOrgs, o2.allowedOrgs) && (function(t4, e3) {
    return t4 === e3 || !!t4 && !!e3 && t4.sub === e3.sub && t4.org === e3.org && t4.hybrid === e3.hybrid;
  })(i2.pairedPeer, o2.pairedPeer) && rt(i2.identity, o2.identity) && !!i2.identity?.hybrid == !!o2.identity?.hybrid && rt(i2.awaiting, o2.awaiting))) return dt === ct.gen ? ct : Tt(ct);
  var i2, o2;
  const a2 = ct;
  ct = s2;
  for (const u2 of mt) try {
    u2(a2, s2);
  } catch {
  }
  return ut?.(s2), ut = void 0, Tt(s2);
}
async function Tt(t3) {
  try {
    await chrome.storage.session.set({
      [B.POSTURE]: t3
    });
  } catch (e2) {
    throw pt.arm(), new ft(t3, e2);
  }
  return dt = t3.gen, ht || pt.disarm(), t3;
}
function At(t3) {
  const e2 = lt.then(() => bt(t3));
  return lt = e2.catch(() => {
  }), e2;
}
function kt(t3) {
  const e2 = lt.then(async () => (at = await t3().catch((t4) => ({
    policy: {
      orgs: null
    },
    pairedPeer: null,
    identity: null,
    awaiting: null
  })), bt({})));
  return lt = e2.catch(() => {
  }), e2;
}
function It(t3) {
  const e2 = t3;
  return e2 && typeof e2 == "object" && typeof e2.gen == "number" ? e2 : void 0;
}
var Rt = "get_posture";
async function Ot() {
  if ("ServiceWorkerGlobalScope" in globalThis) return await _t, ct;
  try {
    const t3 = It((await chrome.storage.session.get(B.POSTURE))[B.POSTURE]);
    if (t3) return t3;
  } catch {
  }
  return (async function() {
    try {
      return It(await chrome.runtime.sendMessage({
        type: Rt
      }));
    } catch {
      return;
    }
  })();
}
function Ct(t3) {
  const e2 = (e3, n2) => {
    const r2 = n2 === "session" && e3[B.POSTURE];
    r2 && t3(It(r2.oldValue), It(r2.newValue));
  };
  return chrome.storage.onChanged.addListener(e2), () => chrome.storage.onChanged.removeListener(e2);
}
var xt = "blockedUrlPatterns", Pt = "forceLoginOrgUUID";
function Dt(t3) {
  const e2 = t3;
  return e2 && typeof e2 == "object" && typeof e2.uuid == "string" ? {
    uuid: e2.uuid.toLowerCase(),
    hybrid: e2.hybrid === !0
  } : null;
}
function Ut(t3) {
  if (typeof t3 != "string") return null;
  const e2 = t3.trim();
  if (!e2) return null;
  if (e2.startsWith("[")) {
    try {
      const t4 = JSON.parse(e2);
      if (Array.isArray(t4) && t4.length > 0 && t4.every((t5) => typeof t5 == "string")) return t4.map((t5) => t5.trim().toLowerCase());
      if (Array.isArray(t4) && t4.length === 0) return null;
    } catch {
      return null;
    }
    return null;
  }
  return [e2.toLowerCase()];
}
function Nt(t3, e2) {
  let n2;
  try {
    n2 = new URL(/^https?:\/\//.test(t3) ? t3 : `https://${t3}`);
  } catch {
    return !1;
  }
  const r2 = n2.hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "") + n2.pathname.toLowerCase();
  let s2 = e2.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(
    /^([^/]*)\.(?=\/|$)/,
    "$1"
  ).replace(/\/$/, "/*");
  s2.includes("/") || (s2 += "/*");
  const i2 = s2.split("*").map((t4) => t4.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${i2}$`).test(r2);
}
var Lt = {
  local: [B.ACCOUNT_UUID, B.TOKEN_ORG],
  session: [B.ACCESS_TOKEN, B.REFRESH_TOKEN]
}, $t = class {
  static blockedUrlPatterns = null;
  static listenerRegistered = !1;
  static async isUrlBlockedByManagedPolicy(t3) {
    this.blockedUrlPatterns === null && (this.blockedUrlPatterns = await this.loadBlockedUrlPatterns(), this.registerChangeListener());
    for (const e2 of this.blockedUrlPatterns)
      if (Nt(t3, e2)) return !0;
    return !1;
  }
  static async isDesktopManaged() {
    return (await Ot())?.managed ?? !0;
  }
  static async refusesClearText() {
    if (await this.isDesktopManaged()) return !0;
    try {
      const t3 = await z(B.TOKEN_ORG);
      return Dt(t3)?.hybrid ?? t3 != null;
    } catch {
      return !0;
    }
  }
  static async desktopManagedBy() {
    return (await Ot())?.source;
  }
  static async getForcedLoginOrgUUIDs() {
    return (await Ot())?.allowedOrgs;
  }
  static async readPolicy() {
    try {
      return {
        orgs: Ut((await chrome.storage.managed.get(Pt))[Pt])
      };
    } catch {
      return;
    }
  }
  static async readPolicyOrRetry() {
    const t3 = await this.readPolicy();
    return this.retry("policy", t3 === void 0), t3 ?? {
      orgs: null
    };
  }
  static async reloadPolicy() {
    await At(async () => ({
      policy: await this.readPolicyOrRetry()
    }));
  }
  static async readIdentity() {
    const [t3, e2] = await Promise.all([
      chrome.storage.local.get(Lt.local),
      chrome.storage.session.get(Lt.session)
    ]);
    if (Lt.session.every((t4) => !e2[t4])) return null;
    const n2 = t3[B.ACCOUNT_UUID], r2 = Dt(t3[B.TOKEN_ORG]);
    return {
      accountUuid: typeof n2 == "string" ? n2 : null,
      orgUuid: r2?.uuid ?? null,
      hybrid: r2?.hybrid === !0
    };
  }
  static readIdentityOrRetry() {
    return this.readOrRetry("identity", () => this.readIdentity());
  }
  static reloadIdentity() {
    return this.reload("identity");
  }
  static async readAwaiting() {
    const t3 = await z(B.LAST_HYBRID_PAIRING), e2 = t3?.accountUuid, n2 = t3?.orgUuid;
    return !t3 || e2 !== null && typeof e2 != "string" || n2 !== null && typeof n2 != "string" ? null : {
      accountUuid: e2,
      orgUuid: n2
    };
  }
  static readAwaitingOrRetry() {
    return this.readOrRetry("awaiting", () => this.readAwaiting());
  }
  static reloadAwaiting() {
    return this.reload("awaiting");
  }
  static async readOrRetry(t3, e2) {
    try {
      const n2 = await e2();
      return this.retry(t3, !1), n2;
    } catch {
      return void this.retry(t3, !0);
    }
  }
  static async reload(t3) {
    await At(async () => {
      const e2 = await (t3 === "identity" ? this.readIdentityOrRetry() : this.readAwaitingOrRetry()), n2 = {};
      return e2 !== void 0 && (n2[t3] = e2), n2;
    });
  }
  static forgetHybridPairing() {
    return At({
      awaiting: null
    }).then(() => {
    }, () => {
    });
  }
  static RETRY_MS = {
    first: 5e3,
    max: 3e4
  };
  static retries = {
    policy: w(this.RETRY_MS, () => {
      this.reloadPolicy().catch(() => {
      });
    }),
    identity: w(this.RETRY_MS, () => {
      this.reloadIdentity().catch(() => {
      });
    }),
    awaiting: w(this.RETRY_MS, () => {
      this.reloadAwaiting().catch(() => {
      });
    })
  };
  static retry(t3, e2) {
    e2 ? this.retries[t3].arm() : this.retries[t3].disarm();
  }
  static registerChangeListener() {
    if (this.listenerRegistered) return;
    this.listenerRegistered = !0;
    const t3 = "ServiceWorkerGlobalScope" in globalThis;
    chrome.storage.onChanged.addListener((e2, n2) => {
      if (n2 === "managed") return e2[xt] && this.loadBlockedUrlPatterns().then((t4) => {
        this.blockedUrlPatterns = t4;
      }), void (t3 && e2[Pt] && this.reloadPolicy().catch((t4) => {
      }));
      t3 && (n2 === "local" || n2 === "session") && Lt[n2].some((t4) => t4 in e2) && this.reloadIdentity().catch((t4) => {
      });
    });
  }
  static async loadBlockedUrlPatterns() {
    try {
      const t3 = (await chrome.storage.managed.get(xt))[xt];
      return Array.isArray(t3) ? t3.filter((t4) => typeof t4 == "string" && t4.length > 0) : [];
    } catch {
      return [];
    }
  }
  static _resetForTests() {
    this.blockedUrlPatterns = null, this.listenerRegistered = !1;
    for (const t3 of Object.values(this.retries)) t3.disarm();
  }
}, Mt = e(n(), 1), Ft = "/api/oauth/profile";
async function jt(t3) {
  if (t3 !== "/api/oauth/profile" && await $t.isDesktopManaged()) throw new Error(
    `API request withheld while managed by Claude Desktop: ${t3.split("?")[0]}`
  );
}
var Bt = new class {
  baseURL;
  constructor() {
    const t3 = p();
    this.baseURL = t3.apiBaseUrl;
  }
  async fetch(t3, e2 = {}) {
    await jt(t3);
    const n2 = await Or();
    if (!n2) throw new Error("No valid OAuth token available");
    await jt(t3);
    const r2 = `${this.baseURL}${t3}`, s2 = {
      Authorization: `Bearer ${n2}`,
      "Content-Type": "application/json",
      "anthropic-client-platform": "claude_browser_extension",
      "anthropic-client-version": chrome.runtime.getManifest().version,
      ...e2.headers
    }, i2 = await fetch(r2, {
      ...e2,
      headers: s2
    });
    if (!i2.ok) throw new Error(`API request failed: ${i2.status} ${i2.statusText}`);
    const o2 = i2.headers.get("content-type");
    return i2.status === 204 ? null : o2?.includes("application/json") ? i2.json() : o2 ? i2.blob() : null;
  }
  async fetchEventSource(t3, e2) {
    await jt(t3);
    const n2 = await Or();
    if (!n2) throw new Error("No valid OAuth token available for SSE stream");
    await jt(t3);
    const r2 = `${this.baseURL}${t3}`, s2 = new AbortController();
    return await y(r2, {
      ...e2,
      headers: {
        Authorization: `Bearer ${n2}`,
        "anthropic-client-platform": "claude_browser_extension",
        "anthropic-client-version": chrome.runtime.getManifest().version,
        ...e2.headers
      },
      signal: e2.signal || s2.signal
    }), () => {
      s2.abort();
    };
  }
}(), Ht = class {
  config;
  features = null;
  cacheTimestamp = null;
  initPromise = null;
  isRefreshing = !1;
  refreshFailures = 0;
  retryNotBefore = 0;
  constructor(t3) {
    this.config = {
      ...t3,
      cacheTTL: t3.cacheTTL ?? 3e5,
      storageKey: t3.storageKey ?? "features"
    };
  }
  setOnFeaturesUpdated(t3) {
    this.config.onFeaturesUpdated = t3;
  }
  async hydrateFromStorage() {
    if (this.features) return;
    const t3 = await this.readStoredCache();
    t3?.payload?.features && (this.features = t3.payload.features, this.cacheTimestamp = t3.timestamp);
  }
  async loadFromCache() {
    const t3 = await this.readStoredCache();
    return t3 && t3.payload && t3.timestamp && Date.now() - t3.timestamp < this.config.cacheTTL ? t3 : null;
  }
  async storedCacheApplies() {
    return !await $t.isDesktopManaged();
  }
  async readStoredCache() {
    try {
      return await this.storedCacheApplies() ? (await chrome.storage.local.get(this.config.storageKey))[this.config.storageKey] : void 0;
    } catch {
      return;
    }
  }
  async saveToCache(t3) {
    try {
      if (!await this.storedCacheApplies()) return;
      const e2 = {
        payload: t3,
        timestamp: Date.now()
      };
      await chrome.storage.local.set({
        [this.config.storageKey]: e2
      });
    } catch {
    }
  }
  async fetchAndUpdate() {
    try {
      const t3 = (await Ot())?.managed !== !1, e2 = t3 ? {
        features: {}
      } : await this.config.fetchFeatures();
      if ((await Ot())?.managed !== !1 !== t3) return;
      this.features = e2.features, this.cacheTimestamp = Date.now(), this.refreshFailures = 0, this.retryNotBefore = 0, await this.saveToCache(e2), this.config.onFeaturesUpdated?.(e2.features);
    } catch (t3) {
      throw this.refreshFailures += 1, this.retryNotBefore = Date.now() + Math.min(3e4 * 2 ** (this.refreshFailures - 1), this.config.cacheTTL), t3;
    }
  }
  checkAndRefreshIfStale() {
    if (!(!this.cacheTimestamp || this.isRefreshing || Date.now() < this.retryNotBefore))
      return Date.now() - this.cacheTimestamp > this.config.cacheTTL ? (this.isRefreshing = !0, this.fetchAndUpdate().catch((t3) => {
      }).finally(() => {
        this.isRefreshing = !1;
      })) : void 0;
  }
  async initialize() {
    if (!this.features) return this.initPromise || (this.initPromise = (async () => {
      const t3 = await this.loadFromCache();
      if (t3) {
        if (this.features = t3.payload.features, this.cacheTimestamp = t3.timestamp, this.config.onFeaturesUpdated?.(t3.payload.features), Date.now() - t3.timestamp > this.config.cacheTTL / 2) {
          this.isRefreshing = !0;
          try {
            await this.fetchAndUpdate();
          } catch {
          } finally {
            this.isRefreshing = !1;
          }
        }
      } else try {
        await this.fetchAndUpdate();
      } catch {
      }
    })()), this.initPromise;
  }
  getFeatureValue(t3, e2) {
    this.checkAndRefreshIfStale();
    const n2 = this.features?.[t3];
    return n2 && n2.value !== void 0 && n2.value !== null ? n2.value : e2;
  }
  async getFeatureValueAsync(t3, e2) {
    await this.checkAndRefreshIfStale();
    const n2 = this.features?.[t3];
    return n2 && n2.value !== void 0 && n2.value !== null ? n2.value : e2;
  }
  isFeatureEnabled(t3) {
    return this.checkAndRefreshIfStale(), this.features?.[t3]?.on ?? !1;
  }
  async isFeatureEnabledAsync(t3) {
    return await this.checkAndRefreshIfStale(), this.features?.[t3]?.on ?? !1;
  }
  getFeature(t3) {
    return this.checkAndRefreshIfStale(), this.features?.[t3];
  }
  async getFeatureAsync(t3) {
    return await this.checkAndRefreshIfStale(), this.features?.[t3];
  }
  async refresh() {
    await this.fetchAndUpdate();
  }
  isReady() {
    return this.features !== null;
  }
}, qt = "claude_in_chrome";
function Wt(t3) {
  return async () => t3();
}
var Kt = Wt(() => Bt.fetch(`/api/bootstrap/features/${qt}`)), Gt = null, zt = (0, Mt.createContext)(null);
function Vt({
  children: t3
}) {
  const [e2, n2] = (0, Mt.useState)(null), [r2, s2] = (0, Mt.useState)(!1), [o2, a2] = (0, Mt.useState)(
    null
  ), c2 = (0, Mt.useRef)(null);
  (0, Mt.useEffect)(() => {
    const t4 = (t5) => {
      n2(t5), a2(null);
    }, e3 = (function(t5) {
      return Gt || (Gt = new Ht({
        fetchFeatures: Kt,
        onFeaturesUpdated: t5
      })), Gt;
    })(t4);
    c2.current = e3, e3.setOnFeaturesUpdated(t4), e3.initialize().then(() => {
      s2(!0);
    }).catch((t5) => {
      a2(t5 instanceof Error ? t5 : new Error(String(t5))), s2(!0);
    });
  }, []);
  const u2 = (0, Mt.useCallback)((t4, e3) => c2.current ? c2.current.getFeatureValue(t4, e3) : e3, [e2]), l2 = (0, Mt.useCallback)((t4) => !!c2.current && c2.current.isFeatureEnabled(t4), [e2]), d2 = (0, Mt.useCallback)((t4) => {
    if (c2.current) return c2.current.getFeature(t4);
  }, [e2]), h2 = (0, Mt.useCallback)((t4) => e2?.[t4] !== void 0, [e2]), p2 = (0, Mt.useCallback)(async () => {
    c2.current && await c2.current.refresh();
  }, []);
  (0, Mt.useEffect)(() => {
  }, [e2]);
  const f2 = e2 !== null, m2 = (0, Mt.useMemo)(() => ({
    isReady: r2,
    hasPayload: f2,
    error: o2,
    getFeatureValue: u2,
    isFeatureEnabled: l2,
    getFeature: d2,
    hasFeature: h2,
    refresh: p2
  }), [r2, f2, o2, u2, l2, d2, h2, p2]);
  return (0, i.jsx)(zt.Provider, {
    value: m2,
    children: t3
  });
}
function Yt(t3) {
  if (Gt && Gt.isReady()) return Gt.getFeature(t3)?.value;
}
function Jt() {
  const t3 = (0, Mt.useContext)(zt);
  if (!t3) throw new Error("useFeatures must be used within a FeatureProvider");
  return t3;
}
function Xt(t3, e2) {
  const {
    getFeatureValue: n2
  } = Jt();
  return n2(t3, e2);
}
function Zt(t3) {
  const {
    isFeatureEnabled: e2
  } = Jt();
  return e2(t3);
}
function Qt() {
  const {
    isReady: t3
  } = Jt();
  return t3;
}
function te() {
  const {
    hasPayload: t3
  } = Jt();
  return t3;
}
var ee = [B.ACCESS_TOKEN, B.REFRESH_TOKEN, B.TOKEN_EXPIRY], ne = [...ee, "tokenHandOffAt"], re = 0, se = () => re;
function ie(...t3) {
  return Y(t3);
}
var oe = null, ae = null, ce = /* @__PURE__ */ new Set();
function ue(t3) {
  return ce.add(t3), () => ce.delete(t3);
}
var le = Wt(async function() {
  const t3 = p(), e2 = await Rr();
  if (!e2) throw new Error("No valid OAuth token available for feature fetch");
  if (await $t.isDesktopManaged()) throw new Error("Feature fetch withheld: Desktop-managed");
  const n2 = await fetch(`${t3.apiBaseUrl}/api/bootstrap/features/${qt}`, {
    headers: {
      Authorization: `Bearer ${e2}`,
      "Content-Type": "application/json"
    }
  });
  if (n2.status === 401) throw await ie(B.ACCESS_TOKEN, B.TOKEN_EXPIRY), new Error(
    "OAuth token rejected by server (401)"
  );
  if (!n2.ok) throw new Error(`Failed to fetch features: ${n2.status}`);
  return n2.json();
});
function de() {
  return ae || (ae = new Ht({
    fetchFeatures: le,
    onFeaturesUpdated: () => {
      for (const e2 of ce) try {
        e2();
      } catch {
      }
    }
  })), ae;
}
async function he(t3) {
  const e2 = de();
  await e2.initialize();
  const n2 = await e2.getFeatureValueAsync(t3, {});
  return (r2 = n2) && typeof r2 == "object" && Object.keys(r2).some((t4) => r2[t4] !== void 0 && r2[t4] !== null) ? n2 : {};
  var r2;
}
async function pe() {
  const t3 = de();
  return await t3.initialize(), t3.isReady();
}
async function fe(t3) {
  const e2 = de();
  return await e2.initialize(), e2.isFeatureEnabledAsync(t3);
}
function me(t3, e2) {
  return de().getFeatureValue(t3, e2);
}
async function ge() {
  await de().refresh();
}
function _e(t3, e2) {
  t3 && t3.managed !== e2.managed && ge().catch((t4) => {
  });
}
async function ye() {
  await de().hydrateFromStorage();
}
var ve = 1e4, we = 8e3, Ee = 3e4;
function Se() {
  return me("cic_ext_timeouts", {});
}
var be = 45e3, Te = 5e3;
function Ae() {
  return Ce.hiddenTabDrawMs ?? Se().hiddenTabDrawMs ?? 2e3;
}
function ke() {
  return me("cic_hidden_tab_draw", !0);
}
function Ie() {
  return Ce.focusEmulation ?? me("cic_focus_emulation", !1);
}
function Re() {
  return typeof document > "u" && Ie();
}
var Oe, Ce = {}, xe = !1;
function Pe() {
  return xe;
}
function De(t3) {
  const {
    cicFocusEmulation: e2,
    cicHiddenTabDrawMs: n2
  } = t3;
  return {
    focusEmulation: typeof e2 == "boolean" ? e2 : void 0,
    hiddenTabDrawMs: typeof n2 == "number" && n2 > 0 ? n2 : void 0
  };
}
function Ue() {
  return Oe ??= (async () => {
    try {
      chrome.storage.onChanged.addListener((t3, e2) => {
        e2 === "local" && ("cicFocusEmulation" in t3 || "cicHiddenTabDrawMs" in t3) && (Ce = De({
          cicFocusEmulation: "cicFocusEmulation" in t3 ? t3.cicFocusEmulation.newValue : Ce.focusEmulation,
          cicHiddenTabDrawMs: "cicHiddenTabDrawMs" in t3 ? t3.cicHiddenTabDrawMs.newValue : Ce.hiddenTabDrawMs
        }));
      }), Ce = De(await chrome.storage.local.get([
        "cicFocusEmulation",
        "cicHiddenTabDrawMs"
      ]));
    } catch {
    }
    xe = !0;
  })(), Oe;
}
var Ne = 4e4, Le = 1e3, $e = 8e3;
function Me() {
  return Se().oauthRefreshMs ?? ve;
}
function Fe() {
  return Se().debuggerAttachMs ?? we;
}
function je() {
  return Se().cdpSendCommandMs ?? Ee;
}
var Be = 5e3, He = new URL("https://claude.ai").origin, qe = `${He}/api/bootstrap`;
async function We(t3) {
  try {
    const e2 = await fetch(qe, {
      credentials: "include",
      cache: "no-store",
      redirect: "manual",
      signal: t3
    });
    if (e2.status === 401 || e2.status === 403) {
      if (e2.headers.get("cf-mitigated") === "challenge") return;
      if (e2.status === 403) {
        const t4 = await e2.json().then((t5) => typeof t5 == "object" && t5 !== null ? t5 : null).catch(
          () => null
        );
        if (t4?.type !== "error" || t4.error?.details?.error_code !== void 0) return;
      }
      return !1;
    }
    if (!e2.ok) return;
    const n2 = await e2.json();
    return typeof n2 != "object" || n2 === null ? void 0 : n2.account != null;
  } catch {
    return;
  }
}
async function Ke() {
  let t3 = await z(B.ANONYMOUS_ID);
  return t3 || (t3 = crypto.randomUUID(), await V(B.ANONYMOUS_ID, t3)), t3;
}
function Ge(t3) {
  return t3?.trim().length ?? 0;
}
function ze(t3, e2) {
  return {
    sessionId: t3,
    shortcut_id: e2,
    commandType: "shortcut"
  };
}
function Ve(t3, e2) {
  return {
    sessionId: t3,
    shortcut_id: e2.id,
    command_name_length: Ge(e2.command)
  };
}
function Ye(t3, e2, n2) {
  return {
    sessionId: t3,
    shortcut_id: n2.id,
    renamed: e2.trim() !== (n2.command ?? ""),
    command_name_length: Ge(e2)
  };
}
function Je(t3, e2) {
  return {
    sessionId: t3,
    shortcut_id: e2
  };
}
function Xe(t3, e2) {
  return {
    task_id: t3,
    success: !0,
    execution_type: e2
  };
}
function Ze(t3, e2, n2) {
  return {
    task_id: t3,
    success: !1,
    execution_type: e2,
    error_name: n2 instanceof Error ? n2.name : typeof n2
  };
}
function Gn(t3) {
}
function zn(t3, e2 = {}) {
}
function Vn(t3, e2 = {}) {
}
function Yn(t3, e2) {
}
function Jn() {
}
var Qn = 0;
async function tr() {
}
function er() {
  nr();
}
function nr() {
  Qn++;
}
async function rr() {
}
async function sr(t3, e2 = {}) {
}
var ir = 36e5, or = 31536e3;
function ar(t3) {
  const e2 = t3.account?.uuid;
  return typeof e2 == "string" ? e2 : void 0;
}
function cr(t3) {
  const e2 = t3.organization?.uuid;
  return typeof e2 == "string" ? {
    uuid: e2.toLowerCase(),
    hybrid: t3.organization?.hybrid === !0
  } : void 0;
}
function ur(t3, e2) {
  (t3 ? Promise.resolve(t3) : St()).then((t4) => {
    t4.managed || e2();
  });
}
function lr(t3, e2) {
  sr("chrome_ext_oauth_refresh", {
    outcome: t3,
    ...e2
  });
}
var fr = async (t3, e2, n2, r2) => {
  try {
    const s2 = await fetch(r2.TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: r2.CLIENT_ID,
        code: t3,
        redirect_uri: r2.REDIRECT_URI,
        state: e2,
        code_verifier: n2,
        expires_in: String(or)
      }),
      signal: AbortSignal.timeout(Me())
    });
    if (!s2.ok) {
      const t4 = await s2.text();
      return {
        success: !1,
        error: `Token exchange failed: ${s2.status} ${t4}`
      };
    }
    const i2 = await s2.json();
    return i2.error ? {
      success: !1,
      error: i2.error_description || i2.error
    } : {
      success: !0,
      accessToken: i2.access_token,
      refreshToken: i2.refresh_token,
      expiresAt: i2.expires_in ? Date.now() + 1e3 * i2.expires_in : void 0,
      org: cr(i2),
      accountUuid: ar(i2)
    };
  } catch (s2) {
    return {
      success: !1,
      error: s2 instanceof Error ? s2.message : "Network error during token exchange"
    };
  }
}, mr = async (t3, e2, n2) => (n2?.unlessAuthResetSince === void 0 || n2.unlessAuthResetSince === se()) && (await Y([B.LAST_AUTH_FAILURE_REASON, B.STARTUP_REAUTH_STATE]), !!await (async function(t4, e3, n3 = {}) {
  n3.unlessResetSince === void 0 && (re += 1);
  const r2 = () => n3.unlessResetSince === void 0 || n3.unlessResetSince === re, s2 = {
    [B.OAUTH_STATE]: e3.oauthState,
    ...e3.org !== void 0 && {
      [B.TOKEN_ORG]: e3.org
    },
    ...e3.accountUuid && {
      [B.ACCOUNT_UUID]: e3.accountUuid
    }
  }, i2 = {
    [B.ACCESS_TOKEN]: t4.accessToken,
    [B.REFRESH_TOKEN]: t4.refreshToken,
    [B.TOKEN_EXPIRY]: t4.expiresAt
  };
  let o2 = !1;
  const a2 = async () => !!r2() && (e3.accountUuid === null && await Y(B.ACCOUNT_UUID), await X(s2), o2 = !0, t4.refreshToken === void 0 && await Y(B.REFRESH_TOKEN), !!r2() && (await X(i2), !0));
  try {
    try {
      return await a2();
    } catch {
      return await n3.beforeRetry?.().catch(() => {
      }), await a2();
    }
  } catch (c2) {
    throw o2 && await Y(ee).catch(() => {
    }), c2;
  }
})({
  accessToken: t3.accessToken,
  refreshToken: t3.refreshToken,
  expiresAt: t3.expiresAt
}, {
  org: t3.org,
  accountUuid: t3.accountUuid,
  oauthState: e2
}, {
  unlessResetSince: n2?.unlessAuthResetSince,
  beforeRetry: j
}) && (Ur = Date.now(), !0)), gr = se, _r = function() {
  return "ServiceWorkerGlobalScope" in globalThis ? (oe ??= (async () => {
    try {
      const t3 = re, e2 = await chrome.storage.local.get(ee), n2 = Object.fromEntries(Object.entries(e2).filter(([, t4]) => t4 != null));
      if (Object.keys(n2).length === 0) return;
      const r2 = await chrome.storage.session.get([B.ACCESS_TOKEN, B.REFRESH_TOKEN]);
      r2[B.ACCESS_TOKEN] || r2[B.REFRESH_TOKEN] || re !== t3 || await chrome.storage.session.set(n2), await chrome.storage.local.remove(ne);
    } catch {
    }
  })(), oe) : Promise.resolve();
}, yr = "cic_ext_silent_reauth", vr = Date.now(), wr = !1;
async function Er(t3 = {}) {
  return "disabled_in_freeclaude";
}
var Sr = async (t3, e2) => {
  const n2 = Me(), r2 = new AbortController(), s2 = setTimeout(() => r2.abort(), n2);
  try {
    const n3 = await fetch(e2.TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: e2.CLIENT_ID,
        refresh_token: t3,
        expires_in: String(or)
      }),
      signal: r2.signal
    });
    if (!n3.ok) {
      const t4 = await n3.text(), e3 = n3.status === 400 && t4.includes("invalid_grant") ? "invalid_grant" : "server_error";
      return {
        success: !1,
        error: `Token refresh failed: ${n3.status} ${t4}`,
        failureReason: e3
      };
    }
    const s3 = await n3.json();
    return s3.error ? {
      success: !1,
      error: s3.error_description || s3.error,
      failureReason: s3.error === "invalid_grant" ? "invalid_grant" : "server_error"
    } : {
      success: !0,
      accessToken: s3.access_token,
      refreshToken: s3.refresh_token || t3,
      expiresAt: s3.expires_in ? Date.now() + 1e3 * s3.expires_in : void 0,
      org: cr(s3),
      accountUuid: ar(s3)
    };
  } catch (i2) {
    return {
      success: !1,
      error: i2 instanceof DOMException && i2.name === "AbortError" ? `Token refresh timed out after ${n2}ms (auth endpoint unreachable or slow)` : i2 instanceof Error ? i2.message : "Network error during token refresh",
      failureReason: "network_error"
    };
  } finally {
    clearTimeout(s2);
  }
}, br = null, Tr = 3e5, Ar = (t3) => Math.min(3e4 * 2 ** Math.max(t3 - 1, 0), Tr), kr = async () => {
  const t3 = new AbortController(), e2 = setTimeout(() => t3.abort(), 8e3);
  try {
    return await We(t3.signal);
  } finally {
    clearTimeout(e2);
  }
}, Ir = () => br || (br = (async function() {
  const t3 = wt();
  try {
    const e2 = gr();
    await _r();
    const n2 = await J([B.ACCESS_TOKEN, B.REFRESH_TOKEN, B.TOKEN_EXPIRY]), r2 = !!n2[B.ACCESS_TOKEN], s2 = !!n2[B.REFRESH_TOKEN];
    if (!r2 && !s2) return await (async function() {
      if (!("ServiceWorkerGlobalScope" in globalThis) || !await z(B.ACCOUNT_UUID)) return !1;
      let t4 = await z(B.STARTUP_REAUTH_STATE) ?? {};
      if (wr) return !1;
      if (t4.terminal) {
        if (t4.stop !== "logged_out" || Date.now() - (t4.lastProbeAt ?? 0) < 3e5) return !1;
        const e4 = Ur, n4 = se(), r4 = async () => {
          if (Ur !== e4 || se() !== n4 || await z(B.ACCESS_TOKEN)) return !0;
          const t5 = await z(B.STARTUP_REAUTH_STATE);
          return t5?.terminal !== !0 || t5.stop !== "logged_out";
        };
        if (await ye(), !me(yr, !0) || await r4() || (await V(B.STARTUP_REAUTH_STATE, {
          ...t4,
          lastProbeAt: Date.now()
        }), await kr() !== !0) || await r4()) return !1;
        t4 = {};
      }
      if (t4.until && Date.now() < t4.until) return !1;
      const e3 = Date.now(), n3 = wt();
      await V(B.STARTUP_REAUTH_STATE, {
        ...t4,
        until: e3 + Tr
      });
      const r3 = Ur, s3 = se(), i3 = {}, o3 = await Er(i3);
      if (o3 === "disabled_by_gate") return !1;
      const a3 = i3.cause === "superseded", c3 = a3 || o3 !== "authorize_failed" && o3 !== "interaction_required" ? void 0 : await kr();
      if (ur(n3, () => sr("chrome_ext_oauth_startup_reauth", {
        outcome: o3,
        claude_ai_session: c3 === void 0 ? "unknown" : c3 ? "present" : "absent",
        ...i3.cause && {
          cause: i3.cause
        },
        ...i3.windowMs !== void 0 && {
          window_ms: i3.windowMs
        },
        sw_uptime_ms: e3 - vr
      })), o3 === "success") return !0;
      if (a3) return !!await z(B.ACCESS_TOKEN);
      const u3 = async () => !(Ur === r3 && se() === s3 && !await z(B.ACCESS_TOKEN)) || await z(B.STARTUP_REAUTH_STATE) === void 0, l2 = async (t5) => {
        await u3() || await X({
          [B.STARTUP_REAUTH_STATE]: {
            terminal: !0,
            stop: t5,
            lastProbeAt: e3
          },
          [B.LAST_AUTH_FAILURE_REASON]: "session_expired"
        });
      };
      if (o3 === "account_mismatch" || o3 === "consent_required") return await l2(
        "definitive"
      ), !1;
      if (c3 === !1) return await l2("logged_out"), !1;
      const d2 = (t4.strikes ?? 0) + 1;
      if (o3 === "interaction_required" && c3 === void 0) {
        const e4 = (t4.irStrikes ?? 0) + 1;
        return e4 >= 3 ? (await l2("logged_out"), !1) : (await u3() || await V(B.STARTUP_REAUTH_STATE, {
          strikes: d2,
          irStrikes: e4,
          until: Date.now() + Ar(d2)
        }), !1);
      }
      return await u3() || await V(B.STARTUP_REAUTH_STATE, {
        strikes: d2,
        until: Date.now() + Ar(d2)
      }), !1;
    })() ? {
      isValid: !0,
      isRefreshed: !0
    } : {
      isValid: !1,
      isRefreshed: !1
    };
    const i2 = Date.now(), o2 = n2[B.TOKEN_EXPIRY], a2 = r2 && !!o2 && i2 < o2;
    if (r2 && !(o2 && i2 >= o2 - ir)) return {
      isValid: a2,
      isRefreshed: !1
    };
    if (!s2) return a2 || await V(B.LAST_AUTH_FAILURE_REASON, "session_expired"), {
      isValid: a2,
      isRefreshed: !1
    };
    const c2 = p(), u2 = {
      was_access_token_expired: !a2,
      was_access_token_missing: !r2
    };
    for (let l2 = 0; l2 < 3; l2++) {
      const r3 = await Sr(n2[B.REFRESH_TOKEN], c2.oauth);
      if (r3.success) return await mr(r3, void 0, {
        unlessAuthResetSince: e2
      }) ? (lr("success", {
        ...u2,
        attempt: l2,
        tokens_deleted: !1
      }), {
        isValid: !0,
        isRefreshed: !0
      }) : {
        isValid: !1,
        isRefreshed: !1
      };
      if (r3.failureReason === "invalid_grant") {
        await ie(B.REFRESH_TOKEN);
        const e3 = await Er();
        return e3 === "success" ? (ur(t3, () => lr("invalid_grant", {
          ...u2,
          attempt: l2,
          tokens_deleted: !1,
          silent_reauth_outcome: e3
        })), {
          isValid: !0,
          isRefreshed: !0
        }) : (a2 || await V(B.LAST_AUTH_FAILURE_REASON, "session_expired"), ur(t3, () => lr(
          "invalid_grant",
          {
            ...u2,
            attempt: l2,
            tokens_deleted: !1,
            silent_reauth_outcome: e3
          }
        )), {
          isValid: a2,
          isRefreshed: !1
        });
      }
      if (l2 === 2) return lr(r3.failureReason ?? "network_error", {
        ...u2,
        attempt: l2,
        tokens_deleted: !1
      }), {
        isValid: a2,
        isRefreshed: !1
      };
    }
    return {
      isValid: a2,
      isRefreshed: !1
    };
  } catch {
    return {
      isValid: !1,
      isRefreshed: !1
    };
  }
})().finally(() => {
  br = null;
})), Rr = async () => {
  if ((await Ir()).isValid) return await z(B.ACCESS_TOKEN) || void 0;
}, Or = async () => {
  if ("ServiceWorkerGlobalScope" in globalThis) return Rr();
  try {
    const t3 = await chrome.runtime.sendMessage({
      type: "check_and_refresh_oauth"
    });
    if (t3?.isValid) return z(B.ACCESS_TOKEN);
    if (t3) return;
  } catch {
  }
  return Rr();
}, Cr = null, xr = 0, Pr = null, Dr = 0, Ur = 0, Nr = async (t3, e2) => {
  const n2 = t3 ?? await Rr();
  if (!n2) return;
  if (!e2?.forceRefresh) try {
    const t4 = await z(B.ACCOUNT_UUID);
    if (t4) return t4;
  } catch {
  }
  if (Cr?.token === n2) return Cr.promise;
  const r2 = (async (t4) => {
    try {
      const e3 = p(), n3 = await fetch(`${e3.apiBaseUrl}/api/oauth/profile`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${t4}`,
          "Content-Type": "application/json",
          "anthropic-client-platform": "claude_browser_extension"
        },
        signal: AbortSignal.timeout(Me())
      });
      if (!n3.ok) {
        if (n3.status === 401 && Date.now() - Ur >= 5e3) {
          if (Pr === t4 ? xr++ : (Pr = t4, xr = 1), xr >= 2) {
            if (Date.now() - Dr >= 9e5) try {
              await z(B.ACCESS_TOKEN) === t4 && (ie(B.ACCESS_TOKEN).catch(() => {
              }), Dr = Date.now());
            } catch {
            }
            xr = 0, Pr = null;
          }
        } else n3.status === 403 && (xr = 0, Pr = null);
        return;
      }
      xr = 0, Pr = null;
      const r3 = (await n3.json())?.account?.uuid;
      if (r3) try {
        await z(B.ACCESS_TOKEN) === t4 && await V(B.ACCOUNT_UUID, r3);
      } catch {
      }
      return r3;
    } catch {
      return;
    }
  })(n2);
  Cr = {
    token: n2,
    promise: r2
  };
  try {
    return await r2;
  } finally {
    Cr?.promise === r2 && (Cr = null);
  }
}, Lr = async (t3) => {
  let e2;
  try {
    e2 = new URL(t3).searchParams.get("state");
  } catch {
    return !1;
  }
  return !!e2 && e2 === await z(B.SIGN_IN_STATE);
}, $r = async (t3, e2) => {
  try {
    const n2 = new URLSearchParams(new URL(t3).search), r2 = n2.get("code"), s2 = n2.get("error"), i2 = n2.get("error_description"), o2 = n2.get("state");
    if (s2)
      return {
        success: !1,
        error: `Authentication failed: ${s2}${i2 ? " - " + i2 : ""}`
      };
    if (!r2) return {
      success: !1,
      error: "No authorization code received"
    };
    const a2 = await z(B.CODE_VERIFIER) || "", c2 = p(), u2 = await fr(r2, o2 || "", a2, c2.oauth);
    if (u2.success) {
      try {
        await chrome.storage.session.remove(tt);
      } catch {
      }
      const t4 = u2.accountUuid ?? null;
      await mr({
        ...u2,
        org: u2.org ?? null,
        accountUuid: t4
      }, o2 || void 0);
      try {
        await chrome.storage.session.remove(tt);
      } catch {
      }
      try {
        t4 ? await V(B.ACCOUNT_UUID, t4) : await Y(B.ACCOUNT_UUID);
      } catch {
      }
      const n3 = "https://claude.ai/chrome/installed";
      if (e2) {
        const t5 = wt()?.managed || await z(B.OAUTH_ORG_SWITCH).catch(() => !1);
        try {
          await (t5 ? chrome.tabs.remove(e2) : chrome.tabs.update(e2, {
            url: n3
          }));
        } catch {
        }
      }
      return Nr(u2.accessToken), {
        success: !0,
        message: "Authentication successful!"
      };
    }
    return {
      success: !1,
      error: u2.error || "Failed to exchange authorization code for token"
    };
  } catch (n2) {
    return {
      success: !1,
      error: n2 instanceof Error ? n2.message : "An unexpected error occurred during authentication"
    };
  }
}, Mr = async function() {
  re += 1;
  try {
    await et();
  } finally {
    await chrome.storage.local.remove(ne);
  }
}, Fr = async (t3 = {}) => {
  await chrome.runtime.openOptionsPage();
}, jr = typeof __SENTRY_DEBUG__ > "u" || __SENTRY_DEBUG__, Br = globalThis, Hr = "10.53.1";
function qr() {
  return Wr(Br), Br;
}
function Wr(t3) {
  const e2 = t3.__SENTRY__ = t3.__SENTRY__ || {};
  return e2.version = e2.version || "10.53.1", e2[Hr] = e2["10.53.1"] || {};
}
function Kr(t3, e2, n2 = Br) {
  const r2 = n2.__SENTRY__ = n2.__SENTRY__ || {}, s2 = r2[Hr] = r2["10.53.1"] || {};
  return s2[t3] || (s2[t3] = e2());
}
var zr = {};
function Vr(t3) {
  if (!("console" in Br)) return t3();
  const e2 = Br.console, n2 = {}, r2 = Object.keys(zr);
  r2.forEach((t4) => {
    const r3 = zr[t4];
    n2[t4] = e2[t4], e2[t4] = r3;
  });
  try {
    return t3();
  } finally {
    r2.forEach((t4) => {
      e2[t4] = n2[t4];
    });
  }
}
function Yr() {
  return Xr().enabled;
}
function Jr(t3, ...e2) {
  jr && Yr() && Vr(() => {
    Br.console[t3](`Sentry Logger [${t3}]:`, ...e2);
  });
}
function Xr() {
  return jr ? Kr("loggerSettings", () => ({
    enabled: !1
  })) : {
    enabled: !1
  };
}
var Zr = {
  enable: function() {
    Xr().enabled = !0;
  },
  disable: function() {
    Xr().enabled = !1;
  },
  isEnabled: Yr,
  log: function(...t3) {
    Jr("log", ...t3);
  },
  warn: function(...t3) {
    Jr("warn", ...t3);
  },
  error: function(...t3) {
    Jr("error", ...t3);
  }
}, Qr = /\(error: (.*)\)/, ts = /captureMessage|captureException/;
function es(...t3) {
  const e2 = t3.sort((t4, e3) => t4[0] - e3[0]).map((t4) => t4[1]);
  return (t4, n2 = 0, r2 = 0) => {
    const s2 = [], i2 = t4.split(`
`);
    for (let o2 = n2; o2 < i2.length; o2++) {
      let t5 = i2[o2];
      t5.length > 1024 && (t5 = t5.slice(0, 1024));
      const n3 = Qr.test(t5) ? t5.replace(Qr, "$1") : t5;
      if (!n3.includes("Error: ")) {
        for (const t6 of e2) {
          const e3 = t6(n3);
          if (e3) {
            s2.push(e3);
            break;
          }
        }
        if (s2.length >= 50 + r2) break;
      }
    }
    return (function(t5) {
      if (!t5.length) return [];
      const e3 = Array.from(t5);
      return /sentryWrapped/.test(ns(e3).function || "") && e3.pop(), e3.reverse(), ts.test(ns(e3).function || "") && (e3.pop(), ts.test(ns(e3).function || "") && e3.pop()), e3.slice(0, 50).map((t6) => ({
        ...t6,
        filename: t6.filename || ns(e3).filename,
        function: t6.function || "?"
      }));
    })(s2.slice(r2));
  };
}
function ns(t3) {
  return t3[t3.length - 1] || {};
}
var gs = Object.prototype.toString;
function ys(t3, e2) {
  return gs.call(t3) === `[object ${e2}]`;
}
function Ts(t3) {
  return ys(t3, "Object");
}
function ks(t3) {
  return !!(t3?.then && typeof t3.then == "function");
}
var Cs, xs;
function $s(t3, e2, n2) {
  try {
    Object.defineProperty(t3, e2, {
      value: n2,
      writable: !0,
      configurable: !0
    });
  } catch {
    jr && Zr.log(`Failed to add non-enumerable property "${String(e2)}" to object`, t3);
  }
}
function qs(t3) {
  if (Cs !== void 0) return Cs ? Cs(t3) : t3();
  const e2 = /* @__PURE__ */ Symbol.for("__SENTRY_SAFE_RANDOM_ID_WRAPPER__"), n2 = Br;
  return e2 in n2 && typeof n2[e2] == "function" ? (Cs = n2[e2])(t3) : (Cs = null, t3());
}
function Ws() {
  return qs(() => Math.random());
}
function Ks() {
  return qs(() => Date.now());
}
function Gs(t3, e2 = 0) {
  return typeof t3 != "string" || e2 === 0 || t3.length <= e2 ? t3 : `${t3.slice(0, e2)}...`;
}
function Js(t3 = (function() {
  const t4 = Br;
  return t4.crypto || t4.msCrypto;
})()) {
  try {
    if (t3?.randomUUID) return qs(() => t3.randomUUID()).replace(/-/g, "");
  } catch {
  }
  return xs || (xs = "10000000100040008000100000000000"), xs.replace(/[018]/g, (t4) => (t4 ^ (16 * Ws() & 15) >> t4 / 4).toString(16));
}
var ni;
function ri() {
  return Ks() / 1e3;
}
function si() {
  return (ni ?? (ni = (function() {
    const {
      performance: t3
    } = Br;
    if (!t3?.now || !t3.timeOrigin) return ri;
    const e2 = t3.timeOrigin;
    return () => (e2 + qs(() => t3.now())) / 1e3;
  })()))();
}
function oi(t3, e2 = {}) {
  if (e2.user && (!t3.ipAddress && e2.user.ip_address && (t3.ipAddress = e2.user.ip_address), t3.did || e2.did || (t3.did = e2.user.id || e2.user.email || e2.user.username)), t3.timestamp = e2.timestamp || si(), e2.abnormal_mechanism && (t3.abnormal_mechanism = e2.abnormal_mechanism), e2.ignoreDuration && (t3.ignoreDuration = e2.ignoreDuration), e2.sid && (t3.sid = e2.sid.length === 32 ? e2.sid : Js()), e2.init !== void 0 && (t3.init = e2.init), !t3.did && e2.did && (t3.did = `${e2.did}`), typeof e2.started == "number" && (t3.started = e2.started), t3.ignoreDuration) t3.duration = void 0;
  else if (typeof e2.duration == "number") t3.duration = e2.duration;
  else {
    const e3 = t3.timestamp - t3.started;
    t3.duration = e3 >= 0 ? e3 : 0;
  }
  e2.release && (t3.release = e2.release), e2.environment && (t3.environment = e2.environment), !t3.ipAddress && e2.ipAddress && (t3.ipAddress = e2.ipAddress), !t3.userAgent && e2.userAgent && (t3.userAgent = e2.userAgent), typeof e2.errors == "number" && (t3.errors = e2.errors), e2.status && (t3.status = e2.status);
}
function ai(t3, e2, n2 = 2) {
  if (!e2 || typeof e2 != "object" || n2 <= 0) return e2;
  if (t3 && Object.keys(e2).length === 0) return t3;
  const r2 = {
    ...t3
  };
  for (const s2 in e2) Object.prototype.hasOwnProperty.call(e2, s2) && (r2[s2] = ai(r2[s2], e2[s2], n2 - 1));
  return r2;
}
function ci() {
  return Js();
}
var li = "_sentrySpan";
function di(t3, e2) {
  e2 ? $s(t3, li, e2) : delete t3[li];
}
function hi(t3) {
  return t3[li];
}
var pi = class t2 {
  constructor() {
    this._notifyingListeners = !1, this._scopeListeners = [], this._eventProcessors = [], this._breadcrumbs = [], this._attachments = [], this._user = {}, this._tags = {}, this._attributes = {}, this._extra = {}, this._contexts = {}, this._sdkProcessingMetadata = {}, this._propagationContext = {
      traceId: ci(),
      sampleRand: Ws()
    };
  }
  clone() {
    const e2 = new t2();
    return e2._breadcrumbs = [...this._breadcrumbs], e2._tags = {
      ...this._tags
    }, e2._attributes = {
      ...this._attributes
    }, e2._extra = {
      ...this._extra
    }, e2._contexts = {
      ...this._contexts
    }, this._contexts.flags && (e2._contexts.flags = {
      values: [...this._contexts.flags.values]
    }), e2._user = this._user, e2._level = this._level, e2._session = this._session, e2._transactionName = this._transactionName, e2._fingerprint = this._fingerprint, e2._eventProcessors = [...this._eventProcessors], e2._attachments = [...this._attachments], e2._sdkProcessingMetadata = {
      ...this._sdkProcessingMetadata
    }, e2._propagationContext = {
      ...this._propagationContext
    }, e2._client = this._client, e2._lastEventId = this._lastEventId, e2._conversationId = this._conversationId, di(e2, hi(this)), e2;
  }
  setClient(t3) {
    this._client = t3;
  }
  setLastEventId(t3) {
    this._lastEventId = t3;
  }
  getClient() {
    return this._client;
  }
  lastEventId() {
    return this._lastEventId;
  }
  addScopeListener(t3) {
    this._scopeListeners.push(t3);
  }
  addEventProcessor(t3) {
    return this._eventProcessors.push(t3), this;
  }
  setUser(t3) {
    return this._user = t3 || {
      email: void 0,
      id: void 0,
      ip_address: void 0,
      username: void 0
    }, this._session && oi(this._session, {
      user: t3
    }), this._notifyScopeListeners(), this;
  }
  getUser() {
    return this._user;
  }
  setConversationId(t3) {
    return this._conversationId = t3 || void 0, this._notifyScopeListeners(), this;
  }
  setTags(t3) {
    return this._tags = {
      ...this._tags,
      ...t3
    }, this._notifyScopeListeners(), this;
  }
  setTag(t3, e2) {
    return this.setTags({
      [t3]: e2
    });
  }
  setAttributes(t3) {
    return this._attributes = {
      ...this._attributes,
      ...t3
    }, this._notifyScopeListeners(), this;
  }
  setAttribute(t3, e2) {
    return this.setAttributes({
      [t3]: e2
    });
  }
  removeAttribute(t3) {
    return t3 in this._attributes && (delete this._attributes[t3], this._notifyScopeListeners()), this;
  }
  setExtras(t3) {
    return this._extra = {
      ...this._extra,
      ...t3
    }, this._notifyScopeListeners(), this;
  }
  setExtra(t3, e2) {
    return this._extra = {
      ...this._extra,
      [t3]: e2
    }, this._notifyScopeListeners(), this;
  }
  setFingerprint(t3) {
    return this._fingerprint = t3, this._notifyScopeListeners(), this;
  }
  setLevel(t3) {
    return this._level = t3, this._notifyScopeListeners(), this;
  }
  setTransactionName(t3) {
    return this._transactionName = t3, this._notifyScopeListeners(), this;
  }
  setContext(t3, e2) {
    return e2 === null ? delete this._contexts[t3] : this._contexts[t3] = e2, this._notifyScopeListeners(), this;
  }
  setSession(t3) {
    return t3 ? this._session = t3 : delete this._session, this._notifyScopeListeners(), this;
  }
  getSession() {
    return this._session;
  }
  update(e2) {
    if (!e2) return this;
    const n2 = typeof e2 == "function" ? e2(this) : e2, {
      tags: r2,
      attributes: s2,
      extra: i2,
      user: o2,
      contexts: a2,
      level: c2,
      fingerprint: u2 = [],
      propagationContext: l2,
      conversationId: d2
    } = (n2 instanceof t2 ? n2.getScopeData() : Ts(n2) ? e2 : void 0) || {};
    return this._tags = {
      ...this._tags,
      ...r2
    }, this._attributes = {
      ...this._attributes,
      ...s2
    }, this._extra = {
      ...this._extra,
      ...i2
    }, this._contexts = {
      ...this._contexts,
      ...a2
    }, o2 && Object.keys(o2).length && (this._user = o2), c2 && (this._level = c2), u2.length && (this._fingerprint = u2), l2 && (this._propagationContext = l2), d2 && (this._conversationId = d2), this;
  }
  clear() {
    return this._breadcrumbs = [], this._tags = {}, this._attributes = {}, this._extra = {}, this._user = {}, this._contexts = {}, this._level = void 0, this._transactionName = void 0, this._fingerprint = void 0, this._session = void 0, this._conversationId = void 0, di(this, void 0), this._attachments = [], this.setPropagationContext({
      traceId: ci(),
      sampleRand: Ws()
    }), this._notifyScopeListeners(), this;
  }
  addBreadcrumb(t3, e2) {
    const n2 = typeof e2 == "number" ? e2 : 100;
    if (n2 <= 0) return this;
    const r2 = {
      timestamp: ri(),
      ...t3,
      message: t3.message ? Gs(t3.message, 2048) : t3.message
    };
    return this._breadcrumbs.push(r2), this._breadcrumbs.length > n2 && (this._breadcrumbs = this._breadcrumbs.slice(-n2), this._client?.recordDroppedEvent("buffer_overflow", "log_item")), this._notifyScopeListeners(), this;
  }
  getLastBreadcrumb() {
    return this._breadcrumbs[this._breadcrumbs.length - 1];
  }
  clearBreadcrumbs() {
    return this._breadcrumbs = [], this._notifyScopeListeners(), this;
  }
  addAttachment(t3) {
    return this._attachments.push(t3), this;
  }
  clearAttachments() {
    return this._attachments = [], this;
  }
  getScopeData() {
    return {
      breadcrumbs: this._breadcrumbs,
      attachments: this._attachments,
      contexts: this._contexts,
      tags: this._tags,
      attributes: this._attributes,
      extra: this._extra,
      user: this._user,
      level: this._level,
      fingerprint: this._fingerprint || [],
      eventProcessors: this._eventProcessors,
      propagationContext: this._propagationContext,
      sdkProcessingMetadata: this._sdkProcessingMetadata,
      transactionName: this._transactionName,
      span: hi(this),
      conversationId: this._conversationId
    };
  }
  setSDKProcessingMetadata(t3) {
    return this._sdkProcessingMetadata = ai(this._sdkProcessingMetadata, t3, 2), this;
  }
  setPropagationContext(t3) {
    return this._propagationContext = t3, this;
  }
  getPropagationContext() {
    return this._propagationContext;
  }
  captureException(t3, e2) {
    const n2 = e2?.event_id || Js();
    if (!this._client) return jr && Zr.warn(
      "No client configured on scope - will not capture exception!"
    ), n2;
    const r2 = new Error("Sentry syntheticException");
    return this._client.captureException(t3, {
      originalException: t3,
      syntheticException: r2,
      ...e2,
      event_id: n2
    }, this), n2;
  }
  captureMessage(t3, e2, n2) {
    const r2 = n2?.event_id || Js();
    if (!this._client) return jr && Zr.warn(
      "No client configured on scope - will not capture message!"
    ), r2;
    const s2 = n2?.syntheticException ?? new Error(t3);
    return this._client.captureMessage(t3, e2, {
      originalException: t3,
      syntheticException: s2,
      ...n2,
      event_id: r2
    }, this), r2;
  }
  captureEvent(t3, e2) {
    const n2 = t3.event_id || e2?.event_id || Js();
    return this._client ? (this._client.captureEvent(t3, {
      ...e2,
      event_id: n2
    }, this), n2) : (jr && Zr.warn("No client configured on scope - will not capture event!"), n2);
  }
  _notifyScopeListeners() {
    this._notifyingListeners || (this._notifyingListeners = !0, this._scopeListeners.forEach(
      (t3) => {
        t3(this);
      }
    ), this._notifyingListeners = !1);
  }
}, fi = (t3) => t3 instanceof Promise && !t3[mi], mi = /* @__PURE__ */ Symbol("chained PromiseLike"), gi = (t3, e2) => {
  if (!e2) return t3;
  let n2 = !1;
  for (const r2 in t3) {
    if (r2 in e2) continue;
    n2 = !0;
    const s2 = t3[r2];
    typeof s2 == "function" ? Object.defineProperty(e2, r2, {
      value: (...e3) => s2.apply(t3, e3),
      enumerable: !0,
      configurable: !0,
      writable: !0
    }) : e2[r2] = s2;
  }
  return n2 && Object.assign(e2, {
    [mi]: !0
  }), e2;
}, _i = class {
  constructor(t3, e2) {
    let n2, r2;
    n2 = t3 || new pi(), r2 = e2 || new pi(), this._stack = [{
      scope: n2
    }], this._isolationScope = r2;
  }
  withScope(t3) {
    const e2 = this._pushScope();
    let n2;
    try {
      n2 = t3(e2);
    } catch (r2) {
      throw this._popScope(), r2;
    }
    return ks(n2) ? ((t4, e3, n3) => {
      const r2 = t4.then((t5) => (e3(t5), t5), (t5) => {
        throw n3(t5), t5;
      });
      return fi(r2) && fi(t4) ? r2 : gi(t4, r2);
    })(n2, () => this._popScope(), () => this._popScope()) : (this._popScope(), n2);
  }
  getClient() {
    return this.getStackTop().client;
  }
  getScope() {
    return this.getStackTop().scope;
  }
  getIsolationScope() {
    return this._isolationScope;
  }
  getStackTop() {
    return this._stack[this._stack.length - 1];
  }
  _pushScope() {
    const t3 = this.getScope().clone();
    return this._stack.push({
      client: this.getClient(),
      scope: t3
    }), t3;
  }
  _popScope() {
    return !(this._stack.length <= 1) && !!this._stack.pop();
  }
};
function yi() {
  const t3 = Wr(qr());
  return t3.stack = t3.stack || new _i(Kr("defaultCurrentScope", () => new pi()), Kr(
    "defaultIsolationScope",
    () => new pi()
  ));
}
function vi(t3) {
  return yi().withScope(t3);
}
function wi(t3, e2) {
  const n2 = yi();
  return n2.withScope(() => (n2.getStackTop().scope = t3, e2(t3)));
}
function Ei(t3) {
  return yi().withScope(() => t3(yi().getIsolationScope()));
}
function Si(t3) {
  const e2 = Wr(t3);
  return e2.acs ? e2.acs : {
    withIsolationScope: Ei,
    withScope: vi,
    withSetScope: wi,
    withSetIsolationScope: (t4, e3) => Ei(e3),
    getCurrentScope: () => yi().getScope(),
    getIsolationScope: () => yi().getIsolationScope()
  };
}
function Ai() {
  return Si(qr()).getCurrentScope();
}
function Lo(t3) {
  if (t3) return (function(t4) {
    return t4 instanceof pi || typeof t4 == "function";
  })(t3) || (function(t4) {
    return Object.keys(t4).some((t5) => $o.includes(t5));
  })(t3) ? {
    captureContext: t3
  } : t3;
}
var $o = ["user", "level", "extra", "contexts", "tags", "fingerprint", "propagationContext"];
function Mo(t3, e2) {
  return Ai().captureException(t3, Lo(e2));
}
function Fo(t3, e2) {
  const n2 = typeof e2 == "string" ? e2 : void 0, r2 = typeof e2 != "string" ? {
    captureContext: e2
  } : void 0;
  return Ai().captureMessage(t3, n2, r2);
}
function jc(t3, e2, n2, r2) {
  const s2 = {
    filename: t3,
    function: e2 === "<anonymous>" ? "?" : e2,
    in_app: !0
  };
  return n2 !== void 0 && (s2.lineno = n2), r2 !== void 0 && (s2.colno = r2), s2;
}
var Bc = /^\s*at (\S+?)(?::(\d+))(?::(\d+))\s*$/i, Hc = /^\s*at (?:(.+?\)(?: \[.+\])?|.*?) ?\((?:address at )?)?(?:async )?((?:<anonymous>|[-a-z]+:|.*bundle|\/)?.*?)(?::(\d+))?(?::(\d+))?\)?\s*$/i, qc = /\((\S*)(?::(\d+))(?::(\d+))\)/, Wc = /at (.+?) ?\(data:(.+?),/, Kc = /^\s*(.*?)(?:\((.*?)\))?(?:^|@)?((?:[-a-z]+)?:\/.*?|\[native code\]|[^@]*(?:bundle|\d+\.js)|\/[\w\-. /=]+)(?::(\d+))?(?::(\d+))?\s*$/i, Gc = /(\S+) line (\d+)(?: > eval line \d+)* > eval/i, zc = es([30, (t3) => {
  const e2 = t3.match(Wc);
  if (e2) return {
    filename: `<data:${e2[2]}>`,
    function: e2[1]
  };
  const n2 = Bc.exec(t3);
  if (n2) {
    const [, t4, e3, r3] = n2;
    return jc(t4, "?", +e3, +r3);
  }
  const r2 = Hc.exec(t3);
  if (r2) {
    if (r2[2]?.indexOf("eval") === 0) {
      const t5 = qc.exec(r2[2]);
      t5 && (r2[2] = t5[1], r2[3] = t5[2], r2[4] = t5[3]);
    }
    const [t4, e3] = Vc(r2[1] || "?", r2[2]);
    return jc(e3, t4, r2[3] ? +r2[3] : void 0, r2[4] ? +r2[4] : void 0);
  }
}], [50, (t3) => {
  const e2 = Kc.exec(t3);
  if (e2) {
    if (e2[3] && e2[3].indexOf(" > eval") > -1) {
      const t5 = Gc.exec(e2[3]);
      t5 && (e2[1] = e2[1] || "eval", e2[3] = t5[1], e2[4] = t5[2], e2[5] = "");
    }
    let t4 = e2[3], n2 = e2[1] || "?";
    return [n2, t4] = Vc(n2, t4), jc(t4, n2, e2[4] ? +e2[4] : void 0, e2[5] ? +e2[5] : void 0);
  }
}]), Vc = (t3, e2) => {
  const n2 = t3.indexOf("safari-extension") !== -1, r2 = t3.indexOf("safari-web-extension") !== -1;
  return n2 || r2 ? [
    t3.indexOf("@") !== -1 ? t3.split("@")[0] : "?",
    n2 ? `safari-extension:${e2}` : `safari-web-extension:${e2}`
  ] : [t3, e2];
};
var Xc = "EventTarget,Window,Node,ApplicationCache,AudioTrackList,BroadcastChannel,ChannelMergerNode,CryptoOperation,EventSource,FileReader,HTMLUnknownElement,IDBDatabase,IDBRequest,IDBTransaction,KeyOperation,MediaController,MessagePort,ModalWindow,Notification,SVGElementInstance,Screen,SharedWorker,TextTrack,TextTrackCue,TextTrackList,WebSocket,WebSocketWorker,Worker,XMLHttpRequest,XMLHttpRequestEventTarget,XMLHttpRequestUpload".split(",");
function pu() {
}
var fu = "remote-devices", mu = "computer_", gu = "Claude_Browser__", _u = `mcp__${fu}__${gu}`, yu = /* @__PURE__ */ new Set([
  "list_devices",
  "get_device_info",
  "device_list_dir",
  "device_stage_files",
  "device_commit_files",
  "device_bash",
  "device_request_folder_access",
  "device_request_delete_permission",
  "create_artifact",
  "update_artifact",
  "list_artifacts",
  "list_legacy_live_artifacts",
  "project_memory_read",
  "project_memory_write",
  "computer_resolve_access",
  "computer_request_access",
  "computer_release_lock",
  "computer_screenshot",
  "computer_zoom",
  "computer_left_click",
  "computer_double_click",
  "computer_triple_click",
  "computer_right_click",
  "computer_middle_click",
  "computer_type",
  "computer_key",
  "computer_scroll",
  "computer_left_click_drag",
  "computer_mouse_move",
  "computer_open_application",
  "computer_switch_display",
  "computer_list_granted_applications",
  "computer_list_apps",
  "computer_read_clipboard",
  "computer_write_clipboard",
  "computer_wait",
  "computer_cursor_position",
  "computer_hold_key",
  "computer_left_mouse_down",
  "computer_left_mouse_up",
  "computer_batch",
  "computer_release_full_control",
  "computer_request_full_control",
  "computer_app_list_windows",
  "computer_app_ax_find",
  "computer_app_screenshot",
  "computer_app_zoom",
  "computer_app_click",
  "computer_app_type",
  "computer_app_key",
  "computer_app_scroll",
  "computer_app_focus",
  "computer_app_drag",
  "computer_app_menu",
  "computer_app_batch",
  "computer_app_release",
  "computer_app_bring_to_current_space"
]), vu = /[\u034F\u0000-\u001F\u007F-\u009F\u00AD\u061C\u115F\u1160\u180E\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\u3164\uFEFF\uFFA0]/g;
function wu(t3) {
  return t3 == null ? "" : typeof t3 == "object" ? "[non-string]" : (typeof t3 == "string" ? t3 : String(t3)).replace(vu, "\uFFFD");
}
var Eu = /[\u2800\p{Default_Ignorable_Code_Point}]/gu, Su = /^[\s\u2800\p{Default_Ignorable_Code_Point}]*$/u;
function bu(t3) {
  return typeof t3 != "string" ? wu(t3) : t3.replace(/\r\n?/g, `
`).replace(/\t/g, "  ").split(`
`).map((t4) => Su.test(t4) ? "" : wu(t4).replace(Eu, "\uFFFD")).join(`
`).replace(/\n{3,}/g, `

`);
}
function Tu(t3) {
  t3.startsWith("http") || (t3 = `https://${t3}`);
  try {
    return new URL(t3).hostname;
  } catch {
    return "";
  }
}
var Au = () => !1;
function ku(t3) {
  Au = t3;
}
async function Iu(t3, e2, n2, r2 = {}) {
  if (!e2) return null;
  const s2 = await chrome.tabs.get(t3);
  if (!s2.url) return {
    error: "Unable to verify current URL for security check"
  };
  const i2 = Tu(e2), o2 = Tu(s2.url), a2 = r2.countPendingNavigation ?? Au(t3) ? s2.pendingUrl : void 0;
  return i2 !== o2 || a2 && Tu(a2) !== i2 ? {
    error: `Security check failed: the page navigated to a different domain during ${n2}. Re-read the tab state before retrying.`
  } : null;
}
async function Ru(t3, e2) {
  let n2;
  try {
    const e3 = await chrome.tabs.get(t3);
    n2 = e3.url ? new URL(e3.url).origin : void 0;
  } catch {
    n2 = void 0;
  }
  return n2 && n2 !== "null" && e2 !== "null" && n2 === e2 ? null : {
    error: "Origin mismatch: the tab is no longer on the page this text was approved for"
  };
}
var Ou = {
  12: 16,
  16: 20,
  20: 20,
  24: 24,
  28: 28,
  32: 32
};
function Cu({
  size: t3 = 20,
  vectorSizeOverride: e2,
  className: n2,
  alt: r2,
  viewBox: s2 = "0 0 20 20",
  children: o2
}) {
  const c2 = e2 || Ou[t3], u2 = (0, i.jsx)("svg", {
    width: c2,
    height: c2,
    viewBox: s2,
    fill: "currentColor",
    xmlns: "http://www.w3.org/2000/svg",
    className: "shrink-0",
    "aria-label": r2,
    "aria-hidden": !r2,
    children: o2
  });
  return e2 ? u2 : (0, i.jsx)("div", {
    className: a("flex items-center justify-center", n2),
    style: {
      width: t3,
      height: t3
    },
    children: u2
  });
}
var xu = (function(t3) {
  return t3.NAVIGATE = "navigate", t3.READ_PAGE_CONTENT = "read_page_content", t3.READ_CONSOLE_MESSAGES = "read_console_messages", t3.READ_NETWORK_REQUESTS = "read_network_requests", t3.CLICK = "click", t3.TYPE = "type", t3.UPLOAD_IMAGE = "upload_image", t3.DOMAIN_TRANSITION = "domain_transition", t3.PLAN_APPROVAL = "plan_approval", t3.EXECUTE_JAVASCRIPT = "execute_javascript", t3.REMOTE_MCP = "remote_mcp", t3;
})({}), Pu = (function(t3) {
  return t3.ALLOW = "allow", t3.DENY = "deny", t3;
})({}), Du = (function(t3) {
  return t3.ONCE = "once", t3.ALWAYS = "always", t3;
})({});
function Uu(t3) {
  return {
    [xu.NAVIGATE]: "navigate to",
    [xu.READ_PAGE_CONTENT]: "read page content on",
    [xu.READ_CONSOLE_MESSAGES]: "read debugging information on",
    [xu.READ_NETWORK_REQUESTS]: "read debugging information on",
    [xu.CLICK]: "click on",
    [xu.TYPE]: "type text into",
    [xu.UPLOAD_IMAGE]: "upload an image to",
    [xu.DOMAIN_TRANSITION]: "navigate from",
    [xu.PLAN_APPROVAL]: "approve plan for",
    [xu.EXECUTE_JAVASCRIPT]: "execute JavaScript on",
    [xu.REMOTE_MCP]: "access"
  }[t3];
}
var Nu = ["follow_a_plan", "skip_all_permission_checks"], Lu = "follow_a_plan";
function $u(t3) {
  return (0, i.jsxs)(Cu, {
    ...t3,
    children: [(0, i.jsx)("path", {
      d: "M10.8139 17.5841L7.08902 8.12868C6.76198 7.29851 7.60347 6.48813 8.42074 6.84621L17.6697 10.8985C18.6008 11.3065 18.4 12.6821 17.3912 12.8069L14.3103 13.1881C13.8869 13.2405 13.5433 13.5557 13.4548 13.973L12.7225 17.4251C12.5168 18.3949 11.1772 18.5065 10.8139 17.5841Z",
      stroke: "currentColor",
      fill: "none",
      strokeWidth: "1"
    }), (0, i.jsx)("path", {
      d: "M5 5L3 3",
      stroke: "currentColor",
      strokeLinecap: "round"
    }), (0, i.jsx)("path", {
      d: "M8.36609 3.82843L8.36609 1.63391",
      stroke: "currentColor",
      strokeLinecap: "round"
    }), (0, i.jsx)("path", {
      d: "M3.82843 8.4624H1.5376",
      stroke: "currentColor",
      strokeLinecap: "round"
    })]
  });
}
function Mu(t3) {
  return (0, i.jsx)(Cu, {
    ...t3,
    children: (0, i.jsx)("path", {
      d: "M8.5284 16.4959L3.99583 4.99017C3.6688 4.16 4.51029 3.34963 5.32755 3.7077L16.6268 8.65832C17.5578 9.06626 17.3571 10.4419 16.3482 10.5667L12.2422 11.0747C11.8188 11.1271 11.4753 11.4423 11.3868 11.8596L10.437 16.3369C10.2313 17.3066 8.89175 17.4182 8.5284 16.4959Z",
      stroke: "currentColor",
      fill: "none",
      strokeWidth: "1"
    })
  });
}
function Fu(t3) {
  return (0, i.jsx)(Cu, {
    ...t3,
    children: (0, i.jsx)("path", {
      d: "M9.77051 6.99976C10.7236 6.99987 11.5443 7.67268 11.7314 8.60718L12.4102 11.9998H14.3906L13.7344 8.72339C13.6503 8.3028 13.2814 7.9999 12.8525 7.99976H12.5C12.224 7.99976 12.0002 7.77576 12 7.49976C12 7.22361 12.2239 6.99976 12.5 6.99976H12.8525C13.7581 6.9999 14.5382 7.63909 14.7158 8.5271L15.4102 11.9998H17.3906L16.7344 8.72339C16.6503 8.3028 16.2814 7.9999 15.8525 7.99976H15.5C15.224 7.99976 15.0002 7.77576 15 7.49976C15 7.22361 15.2239 6.99976 15.5 6.99976H15.8525C16.7581 6.9999 17.5382 7.63909 17.7158 8.5271L18.4902 12.4021C18.5194 12.5488 18.4815 12.7015 18.3867 12.8171C18.2918 12.9327 18.1496 12.9997 18 12.9998H2.5C2.43885 12.9998 2.38012 12.9857 2.32422 12.9646C2.31718 12.9619 2.30962 12.9607 2.30273 12.9578C2.28147 12.9486 2.262 12.9366 2.24219 12.9246C2.23265 12.9187 2.22297 12.9134 2.21387 12.907C2.19638 12.8947 2.17994 12.8815 2.16406 12.8669C2.15403 12.8577 2.14402 12.8486 2.13477 12.8386C2.12793 12.8313 2.1197 12.825 2.11328 12.8171C2.10702 12.8095 2.10244 12.8007 2.09668 12.7927C2.08824 12.7811 2.08068 12.7689 2.07324 12.7566C2.06252 12.7387 2.0523 12.7208 2.04395 12.7019C2.03919 12.6912 2.03623 12.6798 2.03223 12.6687C2.02468 12.6477 2.01639 12.627 2.01172 12.6052C2.00939 12.5944 2.00943 12.5831 2.00781 12.572C1.99968 12.5161 1.99848 12.4588 2.00977 12.4021L2.76855 8.60718C2.95571 7.67268 3.7764 6.99986 4.72949 6.99976H9.77051ZM4.72949 7.99976C4.25302 7.99986 3.84263 8.33629 3.74902 8.80347L3.10938 11.9998H11.3906L10.751 8.80347C10.6574 8.33629 10.247 7.99987 9.77051 7.99976H4.72949Z",
      fill: "currentColor"
    })
  });
}
var ju = "claude_chrome.permission.grant_written", Bu = "claude_chrome.permission.grant_revoked", Hu = "claude_chrome.permission.grants_cleared", qu = "claude_chrome.permission.stored_grant_applied";
function Wu(t3) {
  if (!t3) return "";
  try {
    return new URL(t3).host;
  } catch {
    return "";
  }
}
function Ku(t3) {
  if (!t3) return "";
  const e2 = t3.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split(/[/?#]/, 1)[0], n2 = e2.lastIndexOf("@"), r2 = n2 === -1 ? e2 : e2.slice(n2 + 1);
  return /^(\*\.)?[a-z0-9._-]+(:\d+)?$|^\[[0-9a-f:.]+\](:\d+)?$/i.test(r2) ? r2 : "";
}
function Gu(t3) {
  return t3.type === "netloc" ? {
    scope_type: "netloc",
    host: Ku(t3.netloc)
  } : {
    scope_type: "domain_transition",
    host: Ku(t3.fromDomain),
    to_host: Ku(t3.toDomain)
  };
}
function zu(t3, e2) {
  if (t3) try {
    t3(ju, {
      ...Gu(e2.scope),
      duration: e2.duration,
      tool_type: e2.tool_type,
      surface: e2.surface ?? null,
      category_at_write: e2.categoryAtWrite ?? null
    });
  } catch {
  }
}
function Vu(t3, e2) {
  if (t3) try {
    t3(Bu, {
      ...Gu(e2.scope),
      duration: e2.duration,
      action: e2.action,
      surface: e2.surface ?? null
    });
  } catch {
  }
}
function Yu(t3, e2, n2) {
  if (t3 && (e2.duration !== Du.ONCE || e2.scope.type !== "netloc")) try {
    t3(qu, {
      ...Gu(e2.scope),
      matched_host: Ku(n2),
      duration: e2.duration,
      action: e2.action,
      grant_surface: e2.surface ?? null,
      grant_age_ms: Date.now() - e2.createdAt
    });
  } catch {
  }
}
var Ju = class {
  permissions = [];
  cache = /* @__PURE__ */ new Map();
  getSkipAllPermissions;
  forcePrompt = !1;
  bypassLocalhostForMcp = !1;
  trackEvent;
  turnApprovedDomains = /* @__PURE__ */ new Set();
  restrictOnly = !1;
  deniedDomains = /* @__PURE__ */ new Set();
  surface;
  constructor(t3, e2) {
    this.getSkipAllPermissions = t3, this.surface = e2.surface, this.bypassLocalhostForMcp = e2.bypassLocalhostForMcp ?? !1, this.trackEvent = e2.trackEvent, this.loadPermissions(), this.setupStorageListener();
  }
  setForcePrompt(t3) {
    this.forcePrompt = t3;
  }
  setRestrictOnly(t3) {
    this.restrictOnly = t3;
  }
  setDeniedDomains(t3) {
    this.deniedDomains.clear();
    for (const e2 of t3) {
      const t4 = this.normalizeDomain(e2);
      t4 && this.deniedDomains.add(t4);
    }
  }
  isDeniedHost(t3) {
    if (!t3) return !1;
    for (const e2 of this.deniedDomains)
      if (t3 === e2 || t3.endsWith("." + e2)) return !0;
    return !1;
  }
  setTurnApprovedDomains(t3) {
    this.turnApprovedDomains.clear();
    for (const e2 of t3) {
      const t4 = this.normalizeDomain(e2);
      t4 && this.turnApprovedDomains.add(t4);
    }
  }
  clearTurnApprovedDomains() {
    this.turnApprovedDomains.clear();
  }
  isTurnApprovedDomain(t3) {
    const e2 = this.normalizeDomain(t3);
    return !!e2 && this.turnApprovedDomains.has(e2);
  }
  getTurnApprovedDomains() {
    return Array.from(this.turnApprovedDomains);
  }
  normalizeDomain(t3) {
    try {
      if (t3.startsWith("http://") || t3.startsWith("https://")) return new URL(t3).hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
      const e2 = t3.toLowerCase().replace(/^www\./, "").split("/")[0];
      if (e2.startsWith("[")) {
        const t4 = e2.indexOf("]");
        return t4 === -1 ? e2 : e2.slice(1, t4);
      }
      const n2 = e2.indexOf(":");
      return n2 !== e2.lastIndexOf(":") ? e2 : (n2 === -1 ? e2 : e2.slice(0, n2)).replace(/\.$/, "");
    } catch {
      return null;
    }
  }
  async checkPermission(t3, e2, n2) {
    const r2 = this.normalizeDomain(new URL(t3).hostname.replace(/\.$/, ""));
    if (this.isDeniedHost(r2)) return {
      allowed: !1,
      needsPrompt: !1
    };
    const s2 = new URL(t3).hostname.replace(/\.$/, "");
    if (s2 && this.turnApprovedDomains.size > 0 && !this.isTurnApprovedDomain(s2)) return {
      allowed: !1,
      needsPrompt: !1
    };
    if (!this.forcePrompt && this.bypassLocalhostForMcp && this.isLocalhostUrl(t3)) return {
      allowed: !0,
      needsPrompt: !1
    };
    if (!this.forcePrompt && this.getSkipAllPermissions()) return {
      allowed: !0,
      permission: void 0
    };
    const {
      host: i2
    } = new URL(t3), o2 = i2.replace(/\.(?=(:\d+)?$)/, "");
    if (!this.forcePrompt && !this.restrictOnly && this.isTurnApprovedDomain(o2)) return {
      allowed: !0,
      needsPrompt: !1
    };
    await this.loadPermissions();
    const a2 = new URL(t3).origin, c2 = this.findApplicablePermission(o2, e2, a2), u2 = c2 !== null && this.forcePrompt && c2.action === Pu.ALLOW && c2.duration !== Du.ONCE;
    return c2 && !u2 ? (n2?.readonly || (c2.lastUsed = Date.now(), await this.savePermissions(), Yu(
      this.trackEvent,
      c2,
      o2
    )), {
      allowed: c2.action === Pu.ALLOW,
      permission: c2
    }) : (this.forcePrompt, {
      allowed: !1,
      needsPrompt: !0
    });
  }
  async checkDomainTransition(t3, e2) {
    const n2 = (t4) => t4.replace(/\.(?=(:\d+)?$)/, ""), r2 = (t4) => t4 === void 0 ? void 0 : n2(t4);
    t3 = n2(t3), e2 = n2(e2);
    const s2 = this.normalizeDomain(e2);
    if (this.isDeniedHost(s2)) return {
      allowed: !1,
      needsPrompt: !0
    };
    if (!this.forcePrompt && this.bypassLocalhostForMcp) {
      const n3 = this.isLocalhostDomain(t3), r3 = this.isLocalhostDomain(e2);
      if (r3) return {
        allowed: !0,
        needsPrompt: !1
      };
      if (n3 && !r3) return {
        allowed: !1,
        needsPrompt: !0
      };
    }
    if (this.forcePrompt) return {
      allowed: !1,
      needsPrompt: !0
    };
    const i2 = this.isTurnApprovedDomain(e2);
    if (!this.restrictOnly && i2) return {
      allowed: !0,
      needsPrompt: !1
    };
    await this.loadPermissions();
    const o2 = this.permissions.filter((n3) => n3.scope.type === "domain_transition" && r2(n3.scope.fromDomain) === t3 && r2(n3.scope.toDomain) === e2), a2 = o2.find((t4) => t4.action === Pu.DENY);
    if (a2) return a2.lastUsed = Date.now(), await this.savePermissions(), Yu(
      this.trackEvent,
      a2,
      e2
    ), {
      allowed: !1,
      permission: a2
    };
    const c2 = o2.find((t4) => t4.action === Pu.ALLOW);
    return c2 ? (c2.lastUsed = Date.now(), await this.savePermissions(), Yu(
      this.trackEvent,
      c2,
      e2
    ), {
      allowed: !0,
      permission: c2
    }) : {
      allowed: !1,
      needsPrompt: !0
    };
  }
  async grantPermission(t3, e2, n2, r2) {
    const s2 = {
      id: crypto.randomUUID(),
      scope: t3,
      action: Pu.ALLOW,
      duration: e2,
      createdAt: Date.now(),
      toolUseId: e2 === Du.ONCE ? n2 : void 0,
      origin: e2 === Du.ONCE ? r2 : void 0,
      surface: this.surface
    };
    await this.loadPermissions(), this.permissions.push(s2), await this.savePermissions(), this.clearCache();
  }
  async denyPermission(t3, e2) {
    if (e2 === Du.ONCE) return;
    const n2 = {
      id: crypto.randomUUID(),
      scope: t3,
      action: Pu.DENY,
      duration: e2,
      createdAt: Date.now()
    };
    await this.loadPermissions(), e2 === Du.ALWAYS && this.permissions.push(n2), await this.savePermissions(), this.clearCache();
  }
  async revokePermission(t3) {
    await this.loadPermissions(), this.permissions = this.permissions.filter((e2) => e2.id !== t3), await this.savePermissions(), this.clearCache();
  }
  async clearAllPermissions() {
    const t3 = this.permissions.length;
    this.permissions = [], await this.savePermissions(), this.clearCache();
    try {
      this.trackEvent?.(Hu, {
        count: t3
      });
    } catch {
    }
  }
  async clearOncePermissions() {
    await this.loadPermissions();
    const t3 = this.permissions.length;
    this.permissions = this.permissions.filter((t4) => t4.duration !== Du.ONCE), t3 - this.permissions.length > 0 && (await this.savePermissions(), this.clearCache());
  }
  getPermissionsByScope() {
    return {
      netloc: this.permissions.filter((t3) => t3.scope.type === "netloc"),
      domain_transition: this.permissions.filter((t3) => t3.scope.type === "domain_transition")
    };
  }
  getAllPermissions() {
    return [...this.permissions];
  }
  findApplicablePermission(t3, e2, n2) {
    const r2 = this.surface, s2 = `${t3}:${r2}:${e2 || "no-tool"}`;
    if (this.cache.has(s2)) return this.cache.get(s2);
    if (e2) {
      const s3 = this.permissions.find((s4) => s4.duration === Du.ONCE && s4.toolUseId === e2 && s4.scope.type === "netloc" && s4.scope.netloc && this.matchesNetloc(t3, s4.scope.netloc) && s4.surface !== void 0 && s4.surface === r2 && (s4.origin === void 0 || s4.origin === n2));
      if (s3) return this.revokePermission(s3.id), s3;
    }
    this.permissions.forEach((t4) => {
    });
    const i2 = this.permissions.filter((e3) => e3.scope.type === "netloc" && e3.duration !== Du.ONCE && e3.scope.netloc && this.matchesNetloc(t3, e3.scope.netloc)), o2 = i2.find((t4) => t4.action === Pu.DENY);
    if (o2) return this.cache.set(s2, o2), o2;
    const a2 = i2.find((t4) => t4.action === Pu.ALLOW && t4.surface !== void 0 && t4.surface === r2);
    return a2 ? (this.cache.set(s2, a2), a2) : null;
  }
  async hasSiteWidePermissions(t3) {
    return await this.loadPermissions(), this.permissions.some((e2) => e2.scope.type === "netloc" && e2.duration === Du.ALWAYS && e2.action === Pu.ALLOW && e2.surface !== void 0 && e2.surface === this.surface && e2.scope.netloc && this.matchesNetloc(t3, e2.scope.netloc));
  }
  matchesNetloc(t3, e2) {
    const n2 = (t4) => t4.replace(/\.(?=(:\d+)?$)/, "").replace(/^www\./, ""), r2 = n2(t3), s2 = n2(e2);
    if (s2.startsWith("*.")) {
      const t4 = s2.slice(2);
      return r2 === t4 || r2.endsWith("." + t4);
    }
    return r2 === s2;
  }
  async loadPermissions() {
    try {
      const t3 = await z(B.PERMISSION_STORAGE);
      this.permissions = t3?.permissions ?? [], t3 || this.clearCache();
    } catch {
    }
  }
  async savePermissions() {
    try {
      const t3 = {
        permissions: this.permissions
      };
      await V(B.PERMISSION_STORAGE, t3);
    } catch {
    }
  }
  setupStorageListener() {
    chrome.storage.onChanged.addListener((t3, e2) => {
      e2 === "local" && t3[B.PERMISSION_STORAGE] && (t3[B.PERMISSION_STORAGE].newValue === void 0 ? (this.permissions = [], this.turnApprovedDomains.clear()) : this.loadPermissions(), this.clearCache());
    });
  }
  clearCache() {
    this.cache.clear();
  }
  isLocalhostDomain(t3) {
    const e2 = t3.toLowerCase();
    return e2 === "localhost" || e2 === "127.0.0.1" || e2 === "[::1]" || e2 === "::1" || e2.startsWith("127.") || e2.endsWith(".localhost");
  }
  isLocalhostUrl(t3) {
    try {
      const e2 = new URL(t3), n2 = e2.protocol;
      return (n2 === "http:" || n2 === "https:") && this.isLocalhostDomain(e2.hostname);
    } catch {
      return !1;
    }
  }
};
function Xu(t3 = /* @__PURE__ */ new Date()) {
  const e2 = String(t3.getMonth() + 1).padStart(2, "0"), n2 = String(t3.getDate()).padStart(2, "0");
  return `${t3.getFullYear()}-${e2}-${n2}`;
}
function Zu(t3) {
  const e2 = t3.specificTime ?? "";
  switch (t3.repeatType) {
    case "once":
      return `once|${t3.specificDate ?? ""}|${e2}`;
    case "daily":
      return `daily|${e2}`;
    case "weekly":
      return `weekly|${t3.dayOfWeek ?? ""}|${e2}`;
    case "monthly":
      return `monthly|${t3.dayOfMonth ?? ""}|${e2}`;
    case "annually":
      return `annually|${(t3.monthAndDay ?? "").split("-").map((t4) => String(Number(t4)).padStart(2, "0")).join("-")}|${e2}`;
    default:
      return "none";
  }
}
function Qu(t3, e2, n2, r2, s2) {
  const i2 = new Date(t3, e2 + 1, 0).getDate();
  return new Date(t3, e2, Math.min(n2, i2), r2, s2);
}
function tl(t3, e2 = /* @__PURE__ */ new Date()) {
  if (!t3.repeatType || t3.repeatType === "none" || !t3.specificTime) return null;
  const [n2, r2] = t3.specificTime.split(":").map(Number), s2 = e2.getFullYear(), i2 = e2.getMonth();
  switch (t3.repeatType) {
    case "once": {
      if (!t3.specificDate) return null;
      const [s3, i3, o2] = t3.specificDate.split("-").map(Number), a2 = new Date(
        s3,
        i3 - 1,
        o2,
        n2,
        r2,
        0,
        0
      );
      return a2 > e2 ? {
        when: a2.getTime()
      } : null;
    }
    case "daily": {
      const t4 = new Date(e2);
      return t4.setHours(n2, r2, 0, 0), t4 <= e2 && t4.setDate(t4.getDate() + 1), {
        when: t4.getTime(),
        periodInMinutes: 1440
      };
    }
    case "weekly": {
      if (t3.dayOfWeek === void 0) return null;
      let s3 = (t3.dayOfWeek - e2.getDay() + 7) % 7;
      if (s3 === 0) {
        const t4 = new Date(e2);
        t4.setHours(n2, r2, 0, 0), t4 <= e2 && (s3 = 7);
      }
      const i3 = new Date(e2);
      return i3.setDate(e2.getDate() + s3), i3.setHours(n2, r2, 0, 0), {
        when: i3.getTime(),
        periodInMinutes: 10080
      };
    }
    case "monthly": {
      if (!t3.dayOfMonth) return null;
      let o2 = Qu(s2, i2, t3.dayOfMonth, n2, r2);
      return o2 <= e2 && (o2 = Qu(s2, i2 + 1, t3.dayOfMonth, n2, r2)), {
        when: o2.getTime()
      };
    }
    case "annually": {
      if (!t3.monthAndDay) return null;
      const [i3, o2] = t3.monthAndDay.split("-").map(Number);
      let a2 = Qu(s2, i3 - 1, o2, n2, r2);
      return a2 <= e2 && (a2 = Qu(s2 + 1, i3 - 1, o2, n2, r2)), {
        when: a2.getTime()
      };
    }
    default:
      return null;
  }
}
var el = class extends Error {
  skillName;
  constructor(t3) {
    super(`A skill named "${t3}" already exists`), this.skillName = t3, this.name = "SkillAlreadyExistsError";
  }
}, nl = class extends Error {
  constructor() {
    super("Account skill limit reached"), this.name = "SkillLimitReachedError";
  }
}, rl = class extends Error {
  skillName;
  constructor(t3) {
    super(`The skill name "${t3}" is reserved`), this.skillName = t3, this.name = "SkillNameReservedError";
  }
}, sl = class extends Error {
  permanent;
  constructor(t3) {
    super(t3 ? "Skill instructions are permanently unavailable" : "Skill instructions are temporarily unavailable"), this.permanent = t3, this.name = "SkillUnavailableError";
  }
}, il = class extends Error {
  status;
  errorCode;
  constructor(t3, e2) {
    super(`Skills API request failed: ${t3}${e2 ? ` (${e2})` : ""}`), this.status = t3, this.errorCode = e2, this.name = "SkillApiError";
  }
}, ol = "https://claude.ai/new#settings/customize-skills";
function al(t3) {
  return `${ol}/${encodeURIComponent(t3)}`;
}
function cl(t3) {
  return t3.creator_type === "user" && t3.source === "custom" && t3.partition_by === "account" && t3.is_shared === !1;
}
async function ul() {
  if (await $t.isDesktopManaged()) throw new il(403, "third_party_desktop_mode");
  const t3 = await Or();
  if (!t3) throw new Error("No valid OAuth token available");
  if (await $t.isDesktopManaged()) throw new il(403, "third_party_desktop_mode");
  return {
    Authorization: `Bearer ${t3}`,
    "Content-Type": "application/json",
    "anthropic-client-platform": "claude_browser_extension",
    "anthropic-client-version": chrome.runtime.getManifest().version
  };
}
function ll(t3, e2) {
  return `${p().apiBaseUrl}/api/oauth/organizations/${encodeURIComponent(t3)}/skills/${e2}`;
}
async function dl(t3, e2) {
  let n2;
  try {
    n2 = await t3.json();
  } catch {
    n2 = void 0;
  }
  const r2 = n2?.error?.details?.error_code ?? n2?.error?.error_code ?? n2?.error_code, s2 = n2?.error?.details?.skill_name ?? e2;
  switch (r2) {
    case "upload_skill_already_exists":
      throw new el(s2);
    case "upload_skill_limit_reached":
      throw new nl();
    case "upload_skill_name_reserved":
      throw new rl(s2);
    default:
      throw new il(t3.status, r2);
  }
}
async function hl(t3) {
  const e2 = await fetch(ll(t3.organizationUuid, "create-simple-skill"), {
    method: "POST",
    headers: await ul(),
    body: JSON.stringify({
      name: t3.name,
      description: t3.description,
      instructions: t3.instructions
    })
  });
  e2.ok || await dl(e2, t3.name);
  const n2 = await e2.json();
  return {
    skillId: n2.id,
    name: n2.name
  };
}
async function pl(t3) {
  const e2 = await fetch(ll(t3, "list-skills"), {
    method: "GET",
    headers: await ul()
  });
  e2.ok || await dl(e2);
  const n2 = await e2.json();
  return Array.isArray(n2.skills) ? n2.skills : [];
}
async function fl(t3, e2) {
  return (await pl(t3)).find((t4) => t4.name === e2 && cl(t4));
}
async function ml(t3, e2) {
  const n2 = await fetch(ll(t3, `${encodeURIComponent(e2)}/instructions`), {
    method: "GET",
    headers: await ul()
  });
  if (!n2.ok) {
    if (n2.status === 404) throw new sl(!0);
    if (n2.status === 503) throw new sl(!1);
    await dl(n2);
  }
  return (await n2.json()).instructions;
}
function gl(t3) {
  return !!t3 && typeof t3 == "object" && typeof t3.id == "string" && !!t3.repeatType && t3.repeatType !== "none";
}
var _l = "chrome_ext_skill_migration";
function yl(t3) {
  return null;
}
function vl(t3, e2) {
  return n2 = t3?.mode, (n2 === "off" || n2 === "dry_run" || n2 === "live" ? n2 : null) ?? "off";
  var n2;
}
function wl(t3, e2, n2, r2) {
  return e2.has(t3) || (n2?.scheduledSkipped ?? []).includes(t3) || (r2 ?? []).includes(t3);
}
var El = "sched_", Sl = class {
  static isScheduleAlarm(t3) {
    return t3.startsWith(El);
  }
  static async getAll() {
    return await z(B.SKILL_SCHEDULES) ?? [];
  }
  static async getById(t3) {
    return (await this.getAll()).find((e2) => e2.id === t3);
  }
  static async create(t3) {
    const e2 = await this.getAll(), n2 = {
      ...t3,
      id: `${El}${crypto.randomUUID()}`
    };
    return e2.push(n2), await V(B.SKILL_SCHEDULES, e2), n2;
  }
  static async update(t3, e2) {
    const n2 = await this.getAll(), r2 = n2.findIndex((e3) => e3.id === t3);
    if (r2 !== -1) return n2[r2] = {
      ...n2[r2],
      ...e2
    }, await V(B.SKILL_SCHEDULES, n2), n2[r2];
  }
  static async delete(t3) {
    const e2 = await this.getAll(), n2 = e2.find((e3) => e3.id === t3);
    if (!n2) return !1;
    if (n2.sourceSavedPromptId) {
      const t4 = await this.getRetiredSources();
      t4.includes(n2.sourceSavedPromptId) || await V(B.SKILL_SCHEDULE_RETIRED_SOURCES, [
        ...t4,
        n2.sourceSavedPromptId
      ]), await chrome.alarms.clear(n2.sourceSavedPromptId);
    }
    return await chrome.alarms.clear(t3), await V(B.SKILL_SCHEDULES, e2.filter((e3) => e3.id !== t3)), !0;
  }
  static async getRetiredSources() {
    return await z(B.SKILL_SCHEDULE_RETIRED_SOURCES) ?? [];
  }
  static async unretireSource(t3) {
    const e2 = await this.getRetiredSources();
    e2.includes(t3) && await V(B.SKILL_SCHEDULE_RETIRED_SOURCES, e2.filter((e3) => e3 !== t3));
  }
  static bodyOf(t3) {
    return (function(t4) {
      const e2 = t4.startsWith("\uFEFF") ? t4.slice(1) : t4, n2 = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.exec(e2);
      return n2 ? e2.slice(n2[0].length) : e2;
    })(t3 ?? "").trim();
  }
  static needsReview(t3) {
    const e2 = (t3.approvedInstructions ?? "").trim();
    return !e2 || e2 !== (t3.cachedInstructions ?? "").trim();
  }
  static async revokeApprovalBySourcePromptId(t3) {
    const e2 = await this.getAll();
    let n2 = !1;
    for (const r2 of e2) r2.sourceSavedPromptId === t3 && r2.approvedInstructions && (r2.approvedInstructions = void 0, n2 = !0);
    n2 && await V(B.SKILL_SCHEDULES, e2);
  }
  static async deleteBySourcePromptId(t3) {
    const e2 = await this.getAll(), n2 = e2.filter((e3) => e3.sourceSavedPromptId === t3);
    for (const r2 of n2) await chrome.alarms.clear(r2.id);
    return n2.length && await V(B.SKILL_SCHEDULES, e2.filter((e3) => e3.sourceSavedPromptId !== t3)), n2.length;
  }
  static async syncFromSavedPrompt(t3, e2) {
    if (!t3.repeatType || t3.repeatType === "none") return void await this.deleteBySourcePromptId(
      t3.id
    );
    e2 && await this.unretireSource(t3.id);
    const n2 = (await this.getAll()).filter((e3) => e3.sourceSavedPromptId === t3.id);
    if (!n2.length) return;
    const r2 = new Set((await chrome.alarms.getAll()).map((t4) => t4.name));
    for (const s2 of n2) {
      const e3 = await this.update(s2.id, {
        repeatType: t3.repeatType,
        specificTime: t3.specificTime,
        specificDate: t3.specificDate,
        dayOfWeek: t3.dayOfWeek,
        dayOfMonth: t3.dayOfMonth,
        monthAndDay: t3.monthAndDay,
        url: t3.url,
        model: t3.model
      });
      e3 && r2.has(s2.id) && await this.updateAlarmForSchedule(e3);
    }
  }
  static async refreshInstructionsCache(t3, e2) {
    const n2 = await this.getById(e2);
    if (!n2) return;
    const r2 = async (t4 = n2.skillId, r3 = "skill_deleted") => (await chrome.alarms.clear(e2), this.update(e2, {
      skillId: t4,
      disabledReason: r3
    }));
    let s2;
    try {
      const e3 = await fl(t3, n2.skillName);
      if (!e3) return r2();
      if (e3.enabled === !1) return r2(e3.id, "skill_unavailable");
      s2 = e3.id;
    } catch {
      return n2;
    }
    try {
      const r3 = this.bodyOf(await ml(t3, s2)), i2 = await this.update(e2, {
        skillId: s2,
        cachedInstructions: r3,
        cachedAt: Date.now(),
        disabledReason: void 0
      });
      return n2.disabledReason && i2 && await this.updateAlarmForSchedule(i2), i2;
    } catch (i2) {
      return i2 instanceof sl && i2.permanent ? r2(s2) : s2 !== n2.skillId ? this.update(e2, {
        skillId: s2
      }) : n2;
    }
  }
  static isArmable(t3) {
    return !t3.disabledReason && !t3.paused && t3.repeatType !== "none" && !!t3.specificTime;
  }
  static async updateAlarmForSchedule(t3) {
    if (await chrome.alarms.clear(t3.id), !this.isArmable(t3)) return;
    const e2 = tl(t3);
    e2 && await chrome.alarms.create(t3.id, e2);
  }
  static async syncAllAlarms() {
    const [t3, e2] = await Promise.all([this.getAll(), chrome.alarms.getAll()]), n2 = new Set(e2.map((t4) => t4.name));
    for (const s2 of t3) {
      const t4 = this.isArmable(s2);
      if (t4 && !n2.has(s2.id)) try {
        await this.updateAlarmForSchedule(s2);
      } catch {
      }
      else !t4 && n2.has(s2.id) && await chrome.alarms.clear(s2.id);
    }
  }
  static async clearForAccountSwitch(t3) {
    await this.isCutoverApplied() && await t3(), await this.clearAllAlarms(), await Y([
      B.SKILL_SCHEDULES,
      B.SKILL_MIGRATION_DONE,
      B.SKILL_CUTOVER_APPLIED,
      B.SKILL_SCHEDULE_UNLINKED_DISMISSED,
      B.PENDING_SCHEDULED_TASK
    ]);
  }
  static async clearAllAlarms() {
    for (const t3 of await chrome.alarms.getAll()) this.isScheduleAlarm(t3.name) && await chrome.alarms.clear(t3.name);
  }
  static async isSourcePromptCovered(t3) {
    const {
      linked: e2,
      sentinel: n2,
      retired: r2
    } = await this.loadCoverage();
    return wl(t3, e2, n2, r2);
  }
  static async loadCoverage() {
    const [t3, e2, n2] = await Promise.all([
      this.getAll(),
      z(B.SKILL_MIGRATION_DONE),
      this.getRetiredSources()
    ]);
    return {
      linked: new Set(t3.map((t4) => t4.sourceSavedPromptId).filter((t4) => !!t4)),
      sentinel: e2,
      retired: n2
    };
  }
  static async isCutoverApplied() {
    return await z(B.SKILL_CUTOVER_APPLIED) ?? !1;
  }
  static async reconcileAlarms(t3, e2, n2) {
    const r2 = await this.isCutoverApplied();
    if (t3 === "unknown") return r2;
    if (t3 === "inactive") return await this.clearAllAlarms(), r2 && (await n2(), await V(B.SKILL_CUTOVER_APPLIED, !1)), !1;
    r2 || await V(B.SKILL_CUTOVER_APPLIED, !0), await this.syncAllAlarms();
    const {
      linked: s2,
      sentinel: i2,
      retired: o2
    } = await this.loadCoverage();
    for (const a2 of e2) gl(a2) && wl(a2.id, s2, i2, o2) && await chrome.alarms.clear(a2.id);
    return !0;
  }
}, bl = class {
  static async getAllPrompts() {
    return await z(B.SAVED_PROMPTS) || [];
  }
  static async getPromptById(t3) {
    return (await this.getAllPrompts()).find((e2) => e2.id === t3);
  }
  static async getPromptByCommand(t3) {
    return (await this.getAllPrompts()).find((e2) => e2.command === t3);
  }
  static async savePrompt(t3) {
    const e2 = await this.getAllPrompts();
    if (t3.command && e2.find((e3) => e3.command === t3.command)) throw new Error(
      `/${t3.command} is already in use`
    );
    const n2 = {
      ...t3,
      id: `prompt_${Date.now()}`,
      createdAt: t3.createdAt || Date.now(),
      usageCount: t3.usageCount || 0
    };
    return e2.push(n2), await V(B.SAVED_PROMPTS, e2), n2.repeatType && n2.repeatType !== "none" && await this.updateAlarmForPrompt(n2), n2;
  }
  static async updatePrompt(t3, e2, n2) {
    const r2 = await this.getAllPrompts(), s2 = r2.findIndex((e3) => e3.id === t3);
    if (s2 === -1) return;
    if (e2.command && e2.command !== r2[s2].command && r2.find((t4) => t4.command === e2.command))
      throw new Error(`/${e2.command} is already in use`);
    const i2 = r2[s2];
    r2[s2] = {
      ...r2[s2],
      ...e2
    }, await V(B.SAVED_PROMPTS, r2);
    const o2 = r2[s2];
    i2.prompt !== o2.prompt && await Sl.revokeApprovalBySourcePromptId(t3);
    const a2 = Zu(i2) !== Zu(o2);
    return a2 && await this.updateAlarmForPrompt(o2), !a2 && i2.url === o2.url && i2.model === o2.model || n2 || await Sl.syncFromSavedPrompt(o2, a2), r2[s2];
  }
  static async deletePrompt(t3) {
    const e2 = await this.getAllPrompts(), n2 = e2.find((e3) => e3.id === t3), r2 = e2.filter((e3) => e3.id !== t3);
    return r2.length !== e2.length && (n2?.repeatType && n2.repeatType !== "none" && await chrome.alarms.clear(t3), await Sl.deleteBySourcePromptId(t3), await V(B.SAVED_PROMPTS, r2), !0);
  }
  static async recordPromptUsage(t3) {
    const e2 = await this.getAllPrompts(), n2 = e2.find((e3) => e3.id === t3);
    n2 && (n2.lastUsedAt = Date.now(), n2.usageCount = (n2.usageCount || 0) + 1, await V(B.SAVED_PROMPTS, e2));
  }
  static async searchPrompts(t3) {
    const e2 = await this.getAllPrompts(), n2 = t3.toLowerCase();
    return e2.filter((t4) => t4.prompt.toLowerCase().includes(n2) || t4.command && t4.command.toLowerCase().includes(n2));
  }
  static async exportPrompts(t3) {
    const e2 = await this.getAllPrompts(), n2 = t3 ? e2.filter((e3) => t3.includes(e3.id)) : e2;
    return JSON.stringify(n2, null, 2);
  }
  static async importPrompts(t3, e2 = !1) {
    const n2 = JSON.parse(t3), r2 = e2 ? [] : await this.getAllPrompts(), s2 = n2.map((t4) => ({
      ...t4,
      id: `prompt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      createdAt: Date.now(),
      usageCount: 0,
      lastUsedAt: void 0
    })), i2 = [...r2, ...s2].filter((t4) => t4.command).map((t4) => t4.command), o2 = new Set(i2);
    if (i2.length !== o2.size) throw new Error("Import contains duplicate command shortcuts");
    const a2 = [...r2, ...s2];
    return await V(B.SAVED_PROMPTS, a2), s2.length;
  }
  static async updateAlarmForPrompt(t3) {
    const e2 = t3.id;
    await chrome.alarms.clear(e2);
    const n2 = tl(t3);
    n2 && await chrome.alarms.create(e2, n2);
  }
  static async updateNextRunTimes() {
    const t3 = await this.getAllPrompts(), e2 = await chrome.alarms.getAll();
    let n2 = !1;
    for (const r2 of t3)
      if (r2.repeatType && r2.repeatType !== "none") {
        const t4 = e2.find((t5) => t5.name === r2.id)?.scheduledTime;
        r2.nextRun !== t4 && (r2.nextRun = t4, n2 = !0);
      } else r2.nextRun && (r2.nextRun = void 0, n2 = !0);
    n2 && await V(B.SAVED_PROMPTS, t3);
  }
};
export {
  $r as $,
  Dt as $t,
  xu as A,
  C as An,
  Fe as At,
  gu as B,
  ue as Bt,
  Fu as C,
  F as Cn,
  be as Ct,
  Du as D,
  O as Dn,
  $e as Dt,
  Lu as E,
  E as En,
  Te as Et,
  wu as F,
  s as Fn,
  Ue as Ft,
  pu as G,
  Yt as Gt,
  mu as H,
  ge as Ht,
  bu as I,
  pe as It,
  Ir as J,
  te as Jt,
  Mo as K,
  Zt as Kt,
  ku as L,
  he as Lt,
  vu as M,
  p as Mn,
  Re as Mt,
  Eu as N,
  u as Nn,
  Ie as Nt,
  Nu as O,
  I as On,
  Pe as Ot,
  Tu as P,
  a as Pn,
  ke as Pt,
  Nr as Q,
  $t as Qt,
  Iu as R,
  me as Rt,
  Wu as S,
  j as Sn,
  Be as St,
  $u as T,
  x as Tn,
  Ne as Tt,
  fu as U,
  ie as Ut,
  _u as V,
  _e as Vt,
  yu as W,
  Vt as Wt,
  Rr as X,
  Ft as Xt,
  Mr as Y,
  Qt as Yt,
  Or as Z,
  Bt as Zt,
  pl as _,
  Y as _n,
  Je as _t,
  yl as a,
  it as an,
  er as at,
  Vu as b,
  X as bn,
  He as bt,
  el as c,
  St as cn,
  Yn as ct,
  rl as d,
  st as dn,
  zn as dt,
  Rt as en,
  Fr as et,
  al as f,
  vt as fn,
  Gn as ft,
  cl as g,
  J as gn,
  Ve as gt,
  ml as h,
  z as hn,
  Xe as ht,
  vl as i,
  Et as in,
  tr as it,
  Cu as j,
  w as jn,
  Ae as jt,
  Uu as k,
  R as kn,
  je as kt,
  il as l,
  Ot as ln,
  Vn as lt,
  fl as m,
  B as mn,
  Ze as mt,
  Sl as n,
  kt as nn,
  _r as nt,
  gl as o,
  yt as on,
  sr as ot,
  hl as p,
  Q as pn,
  Ke as pt,
  Fo as q,
  Xt as qt,
  _l as r,
  wt as rn,
  nr as rt,
  ol as s,
  Ct as sn,
  rr as st,
  bl as t,
  At as tn,
  Lr as tt,
  nl as u,
  ot as un,
  Jn as ut,
  Xu as v,
  W as vn,
  ze as vt,
  Mu as w,
  M as wn,
  Le as wt,
  zu as x,
  q as xn,
  We as xt,
  Ju as y,
  V as yn,
  Ye as yt,
  Ru as z,
  fe as zt
};
