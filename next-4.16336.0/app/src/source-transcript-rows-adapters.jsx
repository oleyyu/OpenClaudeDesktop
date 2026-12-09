// Local services for the original 3.6556.2 transcript rows that scripts/extract-transcript-rows.mjs emits
// (generated/transcript-rows: c96d752d0 VCe / HCe / sD, i1 / n1 / iL / gX, cb6930dae to / po / ro / _o / Co / Wo, and
// the rows-*.mjs originals they reach). Each export replaces one import of the originals, feature-checked by the
// extractor. This module must not import generated/transcript-rows.
//
//   useIntl / FormattedMessage   react-intl over the host catalog (t(), keyed by the English message).
//   useSessionAwaitsRequest      shared-11 Im: the desktop request store. Host: the transcript scope's awaiting flag
//                                (pending approvals of the transcript's session).
//   sessionActivityStore/Events  c06cf64bb G / tc: the desktop's per-session thinking / waiting state. The host's turn
//                                state is engine items, not this store: the empty session (YM then reads "tool-use"
//                                while no row holds the tail, as the desktop does for a session it has no state for).
//   useGrowthBookFlag            shared-25 Zs: the host's GrowthBook answers (host-growthbook.mjs).
//   useCodeThemeLight / Dark     shared-14 Ue / We: the editor prefs store's code theme pair (the tool bodies' Shiki /
//                                pierre theme) — the host's pair (code-theme-store.mjs, the same official ids).
//   reportError / trackAction    shared-0 LA / V: datadog error reports and RUM actions — nothing is sent (D17).
//   useRequestStore              shared-11 X: the desktop's permission request store, read through a selector — the
//                                host's pending approvals of the transcript's session as requestsBySession.
//   useOpenSettingsHref          shared-5 V_: the desktop's settings navigation ("Manage connectors") — the host's
//                                Settings › Connectors (split-view primary side).
//
// The tool rows' services (transcript-tool-scope.mjs TranscriptToolScope, provided by source-transcript-tool-rows.jsx):
//   useEngineSurface             c96d752d0 fM: the engine surface (the host's tool row mount, see that module).
//   (the tool result body, cb6930dae Tu, and the file link, c856385e2 In, are the originals since 2026-10-18; the host
//   provides the file contexts they read — see source-transcript-tool-rows.jsx)
//   TranscriptMarkdown           c19e90103 Ix: the desktop's markdown renderer, for text a tool body shows as a message
//                                — the transcript's own markdown (scope.renderMarkdown).
//   FileMenuTrigger / FilePathMenuItems
//                                c0cdf4a08 _ / c856385e2 Q: the file link's context menu and its items — the host's
//                                delegated [data-file-ref] menu (source-transcript.jsx): the trigger carries the path.
//   InboxMessageBody             cb6930dae bs: the body of a desktop-only result (a Slack inbox message) no host core
//                                produces — nothing.
//   useSessionRenameMutation / logRenameUndone
//                                c4ae8f050 M / c68c4283d Vd: the rename bc's "Undo rename" runs (the host's), its
//                                telemetry (nothing).
//   ToolOutputImages             cb6930dae Hu: the tool's output images — the host's image tiles.
//   ToolAttachedFiles            cb6930dae iu: the files a tool attached — the host's deliverables of the item
//                                (codeDesktop.artifacts, scope.renderAttachedFiles).
//   useVerboseTranscript / useCompactTranscript / useShowThinking
//                                cd4f82e77 _n / vn / yn: the transcript view store — the host's transcript view.
//   bootAppFeatures              shared-78 cC: window.desktopBootFeatures, the main process's appFeatures — the host's
//                                table (host-app-features.mjs).
//   useQueuedBehindApproval      c5da7eb42 My: the request store's approval queue — the host shows one approval per
//                                row, never a queued one behind another: false.
//   useLiveOutputTask / LiveOutputButton
//                                c96d752d0 _M / xM: "View live output" over the desktop's tasks pane store — the host's
//                                background task of the command and its tasks pane.
//   logToolRowExpanded / preloadToolIntent / useModelFallbackTelemetry
//                                c68c4283d Uu / c96d752d0 l2e / OM: telemetry and preloading — nothing is sent (D17).
//   the tool cards (VX, X$, j1, x$e, …) and the rows of features the host has no data for (mz, _z, R$, RZ, sF, NW, …):
//                                the host's card when it has one (renderCard), else the card's own fallback.
//   TurnProposalGroupRow         c96d752d0 mQ: the proposing calls a tool group draws inline (Z1e: every call passes
//                                cb27dab29 Je, FZ().inline, a local session) — generated/proposal-group's one copy of
//                                mQ (its TurnProposalGroup); the host provides its contexts and the pane's inline flag
//                                (source-proposal-host.jsx ProposalTranscriptScope).
import React, { useContext } from "react";
import { StartMessage, useStartIntl } from "./source-code-start-adapters.jsx";
import { TranscriptHostScope } from "./transcript-host-scope.mjs";
import { TranscriptToolScope } from "./transcript-tool-scope.mjs";
import { HOST_GROWTHBOOK, growthBookFlagKey, hostGrowthBookFlag } from "./host-growthbook.mjs";
import { HOST_APP_FEATURES } from "./host-app-features.mjs";
import { dictionary, t } from "../electron/i18n/index.mjs";
import { useSourceToasts } from "./source-toast.jsx";
import { useCodeThemes } from "./code-theme-store.mjs";
import { splitStore } from "./source-split-view.jsx";
import { TurnProposalGroup } from "./generated/proposal-group/index.mjs";
export { sessionActivityEvents, sessionActivityStore, useTurnStartTime } from "./source-working-line-adapters.jsx";

export const useIntl = useStartIntl;
// W14-code r4 R4T-08h: a message whose English is shared with other contexts (cb6930dae bc's rename card "From" tD8/hN97ku /
// "To" 2B7yxMSjT4 against the email headers' 来自 / 收件人) reads its own entry keyed "<English>|<message id>" first, as
// source-chat-export-adapters.jsx does; without one the plain English entry applies as before.
export function FormattedMessage(props) {
  const table = dictionary(), key = `${props.defaultMessage}|${props.id}`;
  return <StartMessage {...(table && props.id && Object.hasOwn(table, key) ? { ...props, defaultMessage: table[key] } : props)} />;
}

export function useSessionAwaitsRequest(sessionId) {
  const scope = useContext(TranscriptHostScope);
  return sessionId !== undefined && sessionId !== null && scope.sessionId === sessionId ? scope.awaiting === true : false;
}

export function useGrowthBookFlag(flag) {
  return hostGrowthBookFlag(flag);
}
export function useGrowthBookFlagWhen(flag, enabled) {
  return enabled ? hostGrowthBookFlag(flag) : false;
}
export function useCodeThemeLight() {
  return useCodeThemes().light;
}
export function useCodeThemeDark() {
  return useCodeThemes().dark;
}
export function reportError() {}
export function trackAction() {}
// shared-0 z: the datadog RUM client (3.6556.2 reads it directly for global context properties and errors). Nothing is
// sent (D17): every method is a no-op.
export const datadogRum = new Proxy({}, { get: (target, key) => (key === "then" ? undefined : () => undefined) });
// shared-11 N_ / shared-3 aq: when the session's oldest pending request was raised, and the request store's change
// listeners (the 3.6556.2 mark broker notes the session's waiting state). The host mounts the broker without a desktop
// session id, so the broker never asks; the answers are "none" and a no-op subscription.
export function pendingRequestSince() {
  return undefined;
}
export function subscribePendingRequests() {
  return () => {};
}
// shared-46 YC: lazy single-thread Shiki stream highlight worker proxy with 60s idle thread reaping.
// Returns null when Worker is unavailable (Node SSR tests) so the synchronous fallback branch runs cleanly.
export const HIGHLIGHT_WORKER_IDLE_MS = 60_000;

let sharedHighlightWorkerProxy = null;
const liveHighlightProxies = new Set();

if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("pagehide", () => {
    for (const proxy of [...liveHighlightProxies]) proxy.reapNow?.();
  });
}

function defaultStreamHighlightWorkerFactory() {
  return new Worker(new URL("./pierre-shiki-stream-worker.mjs", import.meta.url), {
    type: "module",
    name: "pierre-shiki-stream",
  });
}

function createIdleReapingHighlightWorkerProxy(options = {}) {
  const customCreate = typeof options.createWorker === "function" ? options.createWorker : null;
  const customWorkerCtor = typeof options.WorkerClass === "function" ? options.WorkerClass : null;
  if (!customCreate && !customWorkerCtor && typeof globalThis.Worker !== "function") return null;

  const moduleBaseUrl = import.meta.url;
  const idleMs = Number.isFinite(options.idleMs) && options.idleMs >= 0 ? options.idleMs : HIGHLIGHT_WORKER_IDLE_MS;
  const setTimer = options.setTimer ?? ((fn, ms) => globalThis.setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((id) => globalThis.clearTimeout(id));
  const onTerminateProxy = options.onTerminate;

  const listeners = { message: new Set(), error: new Set() };
  const cachedThemes = new Map();
  const cachedLangs = new Map();
  const activeStreams = new Set();
  const forceReapedStreams = new Set();

  let onmessageHandler = null;
  let onerrorHandler = null;
  let underlying = null;
  let detachUnderlying = null;
  let workerSentThemes = new Set();
  let workerSentLangs = new Set();
  let inFlight = 0;
  let idleTimer = undefined;
  let terminated = false;
  let readyEmitted = false;
  let readyScheduled = false;
  let spawnCount = 0;

  function emit(type, event) {
    if (terminated) return;
    const set = listeners[type];
    if (set) {
      for (const fn of [...set]) {
        try { fn(event); } catch { /* listener error */ }
      }
    }
    const propHandler = type === "message" ? onmessageHandler : type === "error" ? onerrorHandler : null;
    if (typeof propHandler === "function") {
      try { propHandler(event); } catch { /* handler error */ }
    }
  }

  function scheduleSyntheticReady() {
    if (terminated || readyEmitted || readyScheduled || underlying) return;
    readyScheduled = true;
    queueMicrotask(() => {
      readyScheduled = false;
      if (!terminated && !readyEmitted && !underlying) {
        readyEmitted = true;
        emit("message", { data: { kind: "ready", evalMs: 0, wasmMs: 0, highlighterMs: 0 } });
      }
    });
  }

  function cancelIdleTimer() {
    if (idleTimer !== undefined) {
      clearTimer(idleTimer);
      idleTimer = undefined;
    }
  }

  function reapUnderlying({ force = false } = {}) {
    cancelIdleTimer();
    if (force && !terminated && activeStreams.size > 0) {
      for (const streamId of activeStreams) forceReapedStreams.add(streamId);
    }
    activeStreams.clear();
    inFlight = 0;
    if (!underlying) return;
    const target = underlying;
    const cleanup = detachUnderlying;
    underlying = null;
    detachUnderlying = null;
    workerSentThemes = new Set();
    workerSentLangs = new Set();
    cleanup?.();
    try { target.terminate(); } catch { /* already terminated */ }
  }

  function armIdleTimer() {
    cancelIdleTimer();
    if (terminated || !underlying || inFlight > 0 || activeStreams.size > 0) return;
    idleTimer = setTimer(() => {
      idleTimer = undefined;
      if (!terminated && inFlight === 0 && activeStreams.size === 0) reapUnderlying();
    }, idleMs);
  }

  function ensureUnderlyingWorker() {
    if (underlying) return underlying;
    const worker = customCreate
      ? customCreate()
      : customWorkerCtor
        ? new customWorkerCtor(new URL("./pierre-shiki-stream-worker.mjs", moduleBaseUrl), {
            type: "module",
            name: "pierre-shiki-stream",
          })
        : defaultStreamHighlightWorkerFactory();
    spawnCount += 1;
    workerSentThemes = new Set();
    workerSentLangs = new Set();

    const onWorkerMessage = (event) => {
      if (underlying !== worker || terminated) return;
      const payload = event && "data" in event ? event.data : event;
      if (payload?.kind === "ready") {
        readyEmitted = true;
        emit("message", { data: payload });
        if (inFlight === 0 && activeStreams.size === 0) armIdleTimer();
        return;
      }
      if (payload?.kind === "failed") {
        emit("message", { data: payload });
        return;
      }
      if (inFlight > 0) inFlight -= 1;
      if (payload?.kind === "stream" && (payload.error || payload.restart)) {
        activeStreams.delete(payload.streamId);
      }
      for (const themeName of payload?.themes ?? []) {
        if (typeof themeName === "string") workerSentThemes.add(themeName);
      }
      emit("message", { data: payload });
      if (inFlight === 0 && activeStreams.size === 0) armIdleTimer();
    };

    const onWorkerError = (event) => {
      if (underlying !== worker || terminated) return;
      inFlight = 0;
      activeStreams.clear();
      emit("error", event);
    };

    worker.addEventListener("message", onWorkerMessage);
    worker.addEventListener("error", onWorkerError);
    detachUnderlying = () => {
      worker.removeEventListener?.("message", onWorkerMessage);
      worker.removeEventListener?.("error", onWorkerError);
    };
    underlying = worker;
    return worker;
  }

  function cacheRegistrations(data) {
    if (!data || typeof data !== "object") return;
    for (const reg of data.themeRegistrations ?? []) {
      if (reg && typeof reg.name === "string") cachedThemes.set(reg.name, reg);
    }
    if (data.themeRegistration && typeof data.themeRegistration.name === "string") {
      cachedThemes.set(data.themeRegistration.name, data.themeRegistration);
    }
    if (typeof data.lang === "string" && data.langRegistration) {
      cachedLangs.set(data.lang, data.langRegistration);
    }
  }

  function withReplayedRegistrations(data) {
    if (!data || typeof data !== "object") return data;
    let next = data;
    if (data.kind === "stream") {
      const neededThemes =
        data.themes && typeof data.themes === "object"
          ? ("theme" in data.themes ? [data.themes.theme] : [data.themes.light, data.themes.dark])
          : [];
      const replayThemes = new Map();
      for (const reg of data.themeRegistrations ?? []) {
        if (reg && typeof reg.name === "string") replayThemes.set(reg.name, reg);
      }
      let addedCachedTheme = false;
      for (const name of neededThemes) {
        if (typeof name === "string" && !workerSentThemes.has(name) && !replayThemes.has(name) && cachedThemes.has(name)) {
          replayThemes.set(name, cachedThemes.get(name));
          addedCachedTheme = true;
        }
      }
      if (replayThemes.size > 0) {
        for (const name of replayThemes.keys()) workerSentThemes.add(name);
        if (addedCachedTheme) {
          next = { ...next, themeRegistrations: [...replayThemes.values()] };
        }
      }
      if (typeof data.lang === "string" && !workerSentLangs.has(data.lang)) {
        if (data.langRegistration) {
          workerSentLangs.add(data.lang);
        } else if (cachedLangs.has(data.lang)) {
          workerSentLangs.add(data.lang);
          next = next === data ? { ...data, langRegistration: cachedLangs.get(data.lang) } : { ...next, langRegistration: cachedLangs.get(data.lang) };
        }
      }
    } else if (typeof data.theme === "string") {
      if (!workerSentThemes.has(data.theme)) {
        const reg = data.themeRegistration ?? cachedThemes.get(data.theme);
        if (reg) {
          workerSentThemes.add(data.theme);
          if (!data.themeRegistration) next = { ...next, themeRegistration: reg };
        }
      }
      if (typeof data.lang === "string" && !workerSentLangs.has(data.lang)) {
        if (data.langRegistration) {
          workerSentLangs.add(data.lang);
        } else if (cachedLangs.has(data.lang)) {
          workerSentLangs.add(data.lang);
          next = next === data ? { ...data, langRegistration: cachedLangs.get(data.lang) } : { ...next, langRegistration: cachedLangs.get(data.lang) };
        }
      }
    }
    return next;
  }

  const proxy = {
    postMessage(data) {
      if (terminated || !data || typeof data !== "object") return;
      const isClose = data.kind === "close" || (data.kind === "stream" && data.close === true);
      if (isClose) {
        activeStreams.delete(data.streamId);
        forceReapedStreams.delete(data.streamId);
        if (!underlying) return;
        underlying.postMessage(data);
        if (inFlight === 0 && activeStreams.size === 0) armIdleTimer();
        return;
      }
      cacheRegistrations(data);
      if (data.kind === "stream" && data.streamId !== undefined && forceReapedStreams.has(data.streamId)) {
        forceReapedStreams.delete(data.streamId);
        activeStreams.delete(data.streamId);
        const streamId = data.streamId;
        const knownThemes = [...cachedThemes.keys()];
        queueMicrotask(() => {
          emit("message", {
            data: {
              kind: "stream",
              streamId,
              recall: 0,
              tokens: [],
              themes: knownThemes,
              restart: "worker_reaped",
            },
          });
        });
        return;
      }
      cancelIdleTimer();
      const worker = ensureUnderlyingWorker();
      const outbound = withReplayedRegistrations(data);
      if (data.kind === "stream" && data.streamId !== undefined) activeStreams.add(data.streamId);
      inFlight += 1;
      worker.postMessage(outbound);
    },
    addEventListener(type, listener) {
      if (typeof listener !== "function" || !Object.hasOwn(listeners, type)) return;
      listeners[type].add(listener);
      if (type === "message") scheduleSyntheticReady();
    },
    removeEventListener(type, listener) {
      if (!Object.hasOwn(listeners, type)) return;
      listeners[type].delete(listener);
    },
    terminate() {
      if (terminated) return;
      terminated = true;
      liveHighlightProxies.delete(proxy);
      forceReapedStreams.clear();
      reapUnderlying();
      listeners.message.clear();
      listeners.error.clear();
      onmessageHandler = null;
      onerrorHandler = null;
      onTerminateProxy?.();
    },
    reapNow() {
      if (!terminated) reapUnderlying({ force: true });
    },
    get onmessage() {
      return onmessageHandler;
    },
    set onmessage(fn) {
      onmessageHandler = typeof fn === "function" ? fn : null;
      if (onmessageHandler) scheduleSyntheticReady();
    },
    get onerror() {
      return onerrorHandler;
    },
    set onerror(fn) {
      onerrorHandler = typeof fn === "function" ? fn : null;
    },
    get isWorkerAlive() {
      return underlying !== null;
    },
    get workerSpawnCount() {
      return spawnCount;
    },
  };

  liveHighlightProxies.add(proxy);
  return proxy;
}

export async function createHighlightWorker(options) {
  if (options !== undefined) {
    return createIdleReapingHighlightWorkerProxy(options);
  }
  if (typeof globalThis.Worker !== "function") {
    return null;
  }
  if (!sharedHighlightWorkerProxy) {
    sharedHighlightWorkerProxy = createIdleReapingHighlightWorkerProxy({
      onTerminate: () => {
        sharedHighlightWorkerProxy = null;
      },
    });
  }
  return sharedHighlightWorkerProxy;
}
// shared-11 X read as a hook with a selector (zustand): the transcript session's pending approvals, keyed by tool use id
// (an ipc request still open: status "pending").
export function useRequestStore(selector) {
  const host = useContext(TranscriptHostScope), tools = useContext(TranscriptToolScope);
  const state = React.useMemo(() => {
    const pending = {};
    for (const id of tools.pendingApprovalItemIds ?? []) pending[id] = { requestId: id, status: "pending", transport: "ipc" };
    return { requestsBySession: host.sessionId ? { [host.sessionId]: pending } : {}, approvedPlans: {} };
  }, [host.sessionId, tools.pendingApprovalItemIds]);
  return typeof selector === "function" ? selector(state) : state;
}
// w12b-transcript: ca41b3815 X (the terminal's inline-run store) read as a hook with a selector, as c19e90103 Bh does
// for UserBashRun (Dg). The user's '!' commands here run through the core (thread/shellCommand), never as the terminal's
// tracked inline run, so there is none: Dg draws the output it is given (Bh `n !== void 0 || r !== void 0 ? void 0 : a`).
const NO_INLINE_RUN = Object.freeze({ inlineRun: null });
export function useTerminalInlineRunStore(selector) {
  return typeof selector === "function" ? selector(NO_INLINE_RUN) : NO_INLINE_RUN;
}
// shared-5 V_: (href, section, options) → navigate. Every caller here opens the connectors settings.
export function useOpenSettingsHref() {
  return React.useCallback(() => { splitStore.toPrimary("settings", "customize-connectors"); }, []);
}
export function TranscriptMarkdown({ children }) {
  const scope = useToolScope();
  if (typeof children !== "string") return children ?? null;
  return scope.renderMarkdown?.(children) ?? <span className="whitespace-pre-wrap">{children}</span>;
}
// c0cdf4a08 _ ({trigger, beforeOpen, children: c856385e2 Q {path, line, endLine}}): the trigger with the path the
// transcript's delegated file menu reads.
export function FileMenuTrigger({ trigger, children }) {
  const menu = React.isValidElement(children) ? children.props : null;
  if (!React.isValidElement(trigger) || typeof menu?.path !== "string") return trigger ?? null;
  return React.cloneElement(trigger, { "data-file-ref": menu.path,
    ...(Number.isFinite(menu.line) ? { "data-file-line": menu.line } : {}), ...(Number.isFinite(menu.endLine) ? { "data-file-end-line": menu.endLine } : {}) });
}
export function FilePathMenuItems() {
  return null;
}
// W14-code r2 R2T-TS7: c4ae8f050 M, the session rename mutation (react-query's `{mutate, isPending}`) cb6930dae bc's
// "Undo rename" runs: `mutate({ref: {id, type: "local"}, title, via: "undo"})` → the host's rename (SessionRenameContext:
// `(sessionId, title) → Promise`, the Code transcript's host.renameSession). Without one nothing is renamed.
export const SessionRenameContext = React.createContext(null);
export function useSessionRenameMutation() {
  const rename = useContext(SessionRenameContext);
  const [isPending, setPending] = React.useState(false);
  const mutateAsync = React.useCallback(async (variables) => {
    if (typeof rename !== "function" || !variables?.ref?.id || typeof variables.title !== "string") return null;
    setPending(true);
    try { return (await rename(variables.ref.id, variables.title)) ?? null; } finally { setPending(false); }
  }, [rename]);
  const mutate = React.useCallback((variables, options) => {
    mutateAsync(variables).then((data) => options?.onSuccess?.(data, variables), (error) => options?.onError?.(error, variables));
  }, [mutateAsync]);
  return { mutate, mutateAsync, isPending };
}
export function logRenameUndone() {}
// W14-code r2 R2T-TS7: shared-25 ps → Ko, a feature's state. There is no GrowthBook client or payload here: a feature the
// host table lists reads "on" / "off", any other one reads as an unknown feature does ("unknown", Ko's unknownFeature).
export function useGrowthBookFeatureState(key) {
  if (hostGrowthBookFlag(key)) return "on";
  return Object.hasOwn(HOST_GROWTHBOOK, growthBookFlagKey(key)) ? "off" : "unknown";
}
export function InboxMessageBody() {
  return null;
}

const useToolScope = () => useContext(TranscriptToolScope);

// W14-code r8 gates-r8-02: shared-78 cC (`window.desktopBootFeatures ?? null`, the boot value of the appFeatures store U).
// The 3.6556.2 main process hands the renderer bIr's answer; this host's is its table (host-app-features.mjs).
export function bootAppFeatures() {
  return HOST_APP_FEATURES;
}

export function useEngineSurface() {
  return useToolScope().surface ?? null;
}
export function ToolOutputImages({ images, path }) {
  const scope = useToolScope();
  return images?.length && scope.renderImages ? scope.renderImages(images, path) ?? null : null;
}
export function ToolAttachedFiles({ tool, placement = "under-row" }) {
  const scope = useToolScope();
  return scope.renderAttachedFiles?.(tool, placement) ?? null;
}

export function useVerboseTranscript() {
  return useToolScope().transcriptView === "verbose";
}
export function useCompactTranscript() {
  return useToolScope().transcriptView !== "verbose";
}
export function useShowThinking() {
  return useToolScope().showThinking !== false;
}
export function useQueuedBehindApproval() {
  return false;
}

export function useLiveOutputTask(toolUseId) {
  const scope = useToolScope();
  return toolUseId ? scope.liveOutputTask?.(toolUseId) ?? undefined : undefined;
}
// xM: a link-styled button that opens the tasks pane at the task, without toggling the row.
export function LiveOutputButton({ taskId }) {
  const scope = useToolScope();
  return <button type="button" data-row-live=""
    className="shrink-0 text-body text-primary hover:underline underline-offset-[3px] focus-visible:outline-hidden hide-focus-ring focus-visible:shadow-focus rounded-[3px]"
    onClick={(event) => { event.stopPropagation(); scope.openLiveOutput?.(taskId); }}
    onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") event.stopPropagation(); }}>{t("View live output")}</button>;
}

// shared-52 Sj: the desktop's ErrorsProvider toasts (the thinking step's "Copied", a card's error) — the host's toasts.
export function useErrors() {
  const toasts = useSourceToasts();
  return React.useMemo(() => ({
    addSuccess: (message) => toasts?.add?.(message, { variant: "neutral" }),
    addError: (error) => toasts?.add?.(typeof error === "string" ? error : error?.message ?? String(error), { variant: "danger" }),
  }), [toasts]);
}
export function logToolRowExpanded() {}
export function preloadToolIntent() {}
export function useModelFallbackTelemetry() {}

export function ErrorCard() {
  return null;
}
// Rows of data the host transcript never carries (held notices, event entries, task chips, notes, the cloud
// environment's setup steps, a remote trigger's name).
export function HeldNoticeRow() { return null; }
export function EventEntryRow() { return null; }
export const TurnProposalGroupRow = TurnProposalGroup;
export function RemoteTriggerName() { return null; }
export function SessionNoteRow() { return null; }
export function TaskEventChips() { return null; }
export function EnvironmentSetupSteps() { return null; }

// A tool card m2e / e0 picks by name: the host's card when it has one for the tool's engine item, else the card's own
// fallback (the tool row), else the tool row itself (scope.renderCard gets kind "row").
function toolCard(kind) {
  const Card = (props) => {
    const scope = useToolScope();
    const own = scope.renderCard?.(kind, props);
    if (own !== undefined) return own;
    if (props.fallback !== undefined) return props.fallback;
    return scope.renderCard?.("row", props) ?? null;
  };
  Card.displayName = `HostToolCard(${kind})`;
  return React.memo(Card);
}
export const McpAppToolCard = toolCard("mcp-app");
export const FindingsToolCard = toolCard("findings");
export const WorkflowToolCard = toolCard("workflow");
export const QuestionReceiptCard = toolCard("question");
export const SessionToolCard = toolCard("session");
export const SideSessionResultCard = toolCard("side-session");
export const ArtifactToolCard = toolCard("artifact");
export const ArtifactLabelCard = toolCard("artifact-label");
export const CoordinatorToolCard = toolCard("coordinator");
export const CoordinatorMessageCard = toolCard("coordinator-message");
export const PeerSendCard = toolCard("peer-send");
export const PreviewToolCard = toolCard("preview");
export const SessionMgmtCard = toolCard("session-mgmt");
export const PluginSuggestionCard = toolCard("plugin-suggestion");
export const SkillSuggestionCard = toolCard("skill-suggestion");
export const SkillProposalCard = toolCard("skill-proposal");
export const RegistryToolCard = toolCard("registry");
export const ScopeStubCard = toolCard("scope-stub");
export const VerificationCodeCard = toolCard("verification-code");
// _Z (3.6556.2): a remote session tool's card (sessions the host does not have): the card's own fallback.
export const RemoteSessionToolCard = toolCard("remote-session");
