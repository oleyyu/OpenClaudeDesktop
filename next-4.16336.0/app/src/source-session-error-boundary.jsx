// R4f-error E36 (transcript-session-error-boundary, WI-3): the session pane's load error boundary.
//
// 2.42304.0 mounts its chat panel (EpitaxyChatPanel: transcript and composer) inside shared-26 kl (generated as
// r3b-transcript/render-error-boundary.mjs RenderErrorBoundary) with cc43287c9 fV (generated as
// session-load-error/session-load-error.mjs SessionLoadError, "Something went wrong loading this session." + Try again)
// as its fallback, at three call sites:
//   c11959232 Nm (main pane)   resetOn: mountKey, componentName: "EpitaxyChatPanel", tags: {feature: "epitaxy"},
//                               metadata: {sessionId: r}, fallback: (e, t) => s(qo, {error: e, reset: t, sessionId: r})
//   c11959232 Pm (secondary)   resetOn: sessionId ?? `pane-draft-…`, tags: {feature: "epitaxy", pane: "secondary"}
//   c5638815a lt (pop-out)     resetOn: mountKey ?? sessionId ?? popoutId, tags: {feature: "epitaxy", pane: "popout"},
//                               sanitizeError: ct, and a fallback that rethrows p(e) errors before fV
// The panel is also the draft (new session) panel: there sessionId is undefined (`draftPersistKey: r ? ze(r) : cm`), and
// fV's Try again then only resets (`n !== void 0 && ($A(n), jP(n))`, then t()).
//
// Host: main.jsx wraps the session pane's content in the chat body (find bar, transcript, error line, notices, composer)
// with this component at one fixed place, for a session and for the draft alike, so going from the draft to the session
// it started never remounts the composer. resetOn is the local mount key (the transcript's key: the session id, or
// "draft"), so a session switch clears a shown fallback. Caught errors are written locally through reportRenderError
// (`<userData>/logs/renderer-errors.log`), and a transient render error auto-recovers once per mount cooldown so a
// single streaming frame glitch does not permanently latch the session pane on SessionLoadError.
import React, { useCallback, useEffect, useRef } from 'react';
import { RenderErrorBoundary, renderErrorClass } from './generated/r3b-transcript/render-error-boundary.mjs';
import { SessionLoadError } from './generated/session-load-error/session-load-error.mjs';
import { forgetRowExpansion, forgetScrollAnchors } from './source-session-load-error-adapters.jsx';
import { reportRenderError } from './render-error-reporter.mjs';

export const SESSION_PANEL_COMPONENT = 'EpitaxyChatPanel';
export const SESSION_DRAFT_MOUNT_KEY = 'draft';
export const SESSION_AUTO_RECOVER_DELAY_MS = 180;
export const SESSION_AUTO_RECOVER_COOLDOWN_MS = 60_000;

/**
 * The boundary's props for one mount: the call sites' componentName / tags / metadata, resetOn the mount key.
 * `sessionId` accepts both unprefixed Local session IDs (`<id>`) and prefixed Cloud session keys (`cloud:<id>`),
 * which `source-session-load-error-adapters.jsx` normalizes when clearing transcript scroll anchors and tool
 * group/row expansion state on auto-recovery or manual "Try again".
 */
export function sessionErrorBoundaryProps({ sessionId, mountKey, pane } = {}) {
  const id = typeof sessionId === 'string' && sessionId ? sessionId : undefined;
  return {
    sessionId: id,
    resetOn: mountKey ?? id ?? SESSION_DRAFT_MOUNT_KEY,
    componentName: SESSION_PANEL_COMPONENT,
    tags: pane === 'secondary' || pane === 'popout' ? { feature: 'epitaxy', pane } : { feature: 'epitaxy' },
    metadata: { sessionId: id },
  };
}

function isAutoRecoverableRenderError(error) {
  const cls = renderErrorClass(error);
  return cls !== 'chunk_load' && cls !== 'script_parse';
}

function SessionLoadErrorWithAutoRecovery({
  error,
  reset,
  sessionId,
  resetKey,
  recoveryRef,
  autoRecover,
  autoRecoverDelayMs,
  autoRecoverCooldownMs,
  now,
}) {
  useEffect(() => {
    if (!autoRecover || !isAutoRecoverableRenderError(error)) return undefined;
    const state = recoveryRef.current;
    if (state.key !== resetKey) {
      state.key = resetKey;
      state.catchCount = 1;
      state.lastAutoRecoverAt = null;
    }
    const currentTime = now();
    if (state.lastAutoRecoverAt !== null && currentTime - state.lastAutoRecoverAt < autoRecoverCooldownMs) {
      return undefined;
    }
    const timer = setTimeout(() => {
      state.lastAutoRecoverAt = now();
      if (sessionId !== undefined) {
        forgetScrollAnchors(sessionId);
        forgetRowExpansion(sessionId);
      }
      reset();
    }, autoRecoverDelayMs);
    return () => clearTimeout(timer);
  }, [error, reset, sessionId, resetKey, recoveryRef, autoRecover, autoRecoverDelayMs, autoRecoverCooldownMs, now]);

  return <SessionLoadError error={error} reset={reset} sessionId={sessionId} />;
}

export function SourceSessionErrorBoundary({
  sessionId,
  mountKey,
  pane,
  autoRecover = true,
  autoRecoverDelayMs = SESSION_AUTO_RECOVER_DELAY_MS,
  autoRecoverCooldownMs = SESSION_AUTO_RECOVER_COOLDOWN_MS,
  now = Date.now,
  children,
}) {
  const { sessionId: id, ...props } = sessionErrorBoundaryProps({ sessionId, mountKey, pane });
  const resetKey = props.resetOn;
  const recoveryRef = useRef({ key: resetKey, catchCount: 0, lastAutoRecoverAt: null });
  if (recoveryRef.current.key !== resetKey) {
    recoveryRef.current = { key: resetKey, catchCount: 0, lastAutoRecoverAt: null };
  }

  const handleError = useCallback((error) => {
    const state = recoveryRef.current;
    if (state.key !== resetKey) {
      state.key = resetKey;
      state.catchCount = 0;
      state.lastAutoRecoverAt = null;
    }
    state.catchCount += 1;
    // RenderErrorBoundary reports only the first catch per `resetOn` (`!this.hasCaptured`). Log subsequent catches
    // (such as a persistent error that re-throws after auto-recovery or manual Try again) explicitly here.
    if (state.catchCount > 1) {
      const cls = renderErrorClass(error) ?? 'render';
      reportRenderError(error, {
        ...props.tags,
        ...props.metadata,
        source: 'render_error_boundary',
        component: SESSION_PANEL_COMPONENT,
        render_error_class: cls,
        is_chunk_load_error: cls === 'chunk_load',
        url: typeof window !== 'undefined' ? window.location.pathname : '',
        repeat_catch: state.catchCount,
        auto_recovery_exhausted: state.lastAutoRecoverAt !== null,
      });
    }
  }, [resetKey, props.tags, props.metadata]);

  const fallback = useCallback((error, reset) => (
    <SessionLoadErrorWithAutoRecovery
      error={error}
      reset={reset}
      sessionId={id}
      resetKey={resetKey}
      recoveryRef={recoveryRef}
      autoRecover={autoRecover}
      autoRecoverDelayMs={autoRecoverDelayMs}
      autoRecoverCooldownMs={autoRecoverCooldownMs}
      now={now}
    />
  ), [id, resetKey, autoRecover, autoRecoverDelayMs, autoRecoverCooldownMs, now]);

  return (
    <RenderErrorBoundary {...props} onError={handleError} fallback={fallback}>
      {children}
    </RenderErrorBoundary>
  );
}
