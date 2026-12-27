import React, { useCallback, useEffect, useMemo, useReducer, useState, useSyncExternalStore } from "react";
import { createFinishedTaskHold, transcriptStatusPresentation } from "./transcript-status-model.mjs";
import "./source-transcript-status.css";
import { createThinkingReader, elapsedTurnSeconds, subscribeThinkingClock, subscribeTurnClock, thinkingChangeAt, thinkingState, turnActivity } from './transcript-runtime-stats.mjs';
import { turnWaiting, workingLineProps, workingLineThinking } from "./working-line-model.mjs";
import { SourceWorkingLine } from "./source-working-line.jsx";
import { TranscriptHostScope } from "./transcript-host-scope.mjs";
import { TranscriptTail } from "./source-transcript-rows.jsx";
// 3.6556.2 cb6930dae So (2.42304.0 Ja; c96d752d0 `ev`): whether a running tool row holds the turn's mark (the transcript's
// TurnMarkBroker), under its working-line semantic name.
import { useTurnMarkHeld } from "./generated/working-line/morph.mjs";
import { useChatThinkingSurface } from "./source-chat-thinking.jsx";
import { SourceChatFooter, chatFooterAvatarState } from "./source-chat-footer.jsx"; // chat-conversation r3-02


const noElapsedOnServer = () => null;
const EMPTY_ITEM_PHASES = Object.freeze({});
const EMPTY_ITEMS = Object.freeze([]);
// Whe :58132-58145 over createFinishedTaskHold (the timer lives in the model); 2.42304.0 zet holds the same 1500 ms.
export function useFinishedTaskHold(running, owner = null) {
  const [, rerender] = useReducer(count => count + 1, 0);
  const [hold] = useState(() => createFinishedTaskHold(rerender));
  useEffect(() => { hold.update(running, owner); }, [hold, running, owner]);
  useEffect(() => () => hold.dispose(), [hold]);
  return hold.finished(running, owner);
}
// Du thinking state of the running turn: re-read on item changes and when its
// minimum-active or "Thought for Ns" hold runs out. The app never hydrates, so
// the server snapshot reads the clock too (SSR tests render the done state).
function useThinkingState(turnId, items, itemPhases, enabled) {
  const read = useMemo(() => createThinkingReader(enabled ? turnId : null, items || [], itemPhases || {}), [enabled, turnId, items, itemPhases]);
  const subscribe = useCallback(notify => subscribeThinkingClock(nowMs => enabled ? thinkingChangeAt(turnId, items || [], itemPhases || {}, nowMs) : null, notify),
    [enabled, turnId, items, itemPhases]);
  const snapshot = () => read(Date.now());
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
// The transcript's loading line. Since the turnStatusRows ruling it is the original 2.42304.0 w8 in its gate-on branch
// (source-working-line.jsx); this component takes the host's turn state and turns it into w8's props
// (working-line-model.mjs). The wrapper keeps the host's transcript placement (turn gap,
// the `.source-transcript-content` sibling rules) and the `.source-working` busy marker the UI harnesses wait on.
export function SourceTranscriptStatus({ textSize = "m", turnId, turnStats, items, itemPhases,
  runningTaskCount = 0, tasksPaneOpen = false, onToggleTasksPane = null, ...state }) {
  // W14-code r4-composer-03: the desktop's line has no thinking toggle and no retry link, so main.jsx passes neither.
  const view = transcriptStatusPresentation(state);
  const finishedTaskCount = useFinishedTaskHold(runningTaskCount, state.sessionKey ?? null);
  const owned = turnId && turnStats?.turnId === turnId ? turnStats : null;
  const startedAt = view.visible && view.phase === 'running' ? owned?.startedAt ?? null : null;
  // apiRetry replaces the activity (and the token stat) until the turn resumes.
  const working = view.phase === 'running' && !view.retry;
  const chatSurface = useChatThinkingSurface();
  const chatFooterActive = !!(chatSurface && state.sessionKey && state.ready && !view.retry);
  const safeItems = Array.isArray(items) ? items : EMPTY_ITEMS;
  const safePhases = itemPhases && typeof itemPhases === "object" ? itemPhases : EMPTY_ITEM_PHASES;
  const heldForClock = useTurnMarkHeld();
  const compacting = working && turnActivity(turnId, safeItems, safePhases, 0, null)?.kind === 'compacting';
  const quietHeld = heldForClock && working && view.kind !== 'spawn' && !compacting;
  const clockStartedAt = chatFooterActive || quietHeld ? null : startedAt;
  const subscribe = useCallback(notify => subscribeTurnClock(clockStartedAt, notify), [clockStartedAt]);
  const snapshot = useCallback(() => elapsedTurnSeconds(clockStartedAt, Date.now()), [clockStartedAt]);
  const elapsed = useSyncExternalStore(subscribe, snapshot, noElapsedOnServer);
  const thought = useThinkingState(turnId, safeItems, safePhases, working && view.kind !== 'spawn' && !chatFooterActive);
  const activity = working ? turnActivity(turnId, safeItems, safePhases, elapsed, thought) : null;
  // ITe: `open` while the thought streams; without a clock thinkingState reports only a streaming thought.
  const { modelThinking } = React.useContext(TranscriptHostScope);
  const thinking = view.kind === "spawn"
    ? null
    : working && modelThinking && !compacting
      ? { kind: "active", open: true }
      : working ? workingLineThinking(thought, thinkingState(turnId, safeItems, safePhases) !== null) : null;
  const waiting = working ? turnWaiting(turnId, safeItems, safePhases, activity) : null;
  // T8 `c = ev()`: w8's markHeld / quiet, so the line steps back (same grid cell) while a tool row holds the mark.
  const markHeld = useTurnMarkHeld();
  const line = workingLineProps(view, { retrying: state.retrying, elapsed, outputTokens: owned?.outputTokens, activity, thinking, waiting,
    runningTaskCount, finishedTaskCount, onToggleTasksPane, tasksPaneOpen, markHeld });
  // chat-conversation r3-02: a Chat conversation ends with ca2ef848d ele's chat-footer-row (source-chat-footer.jsx), not
  // the Code working line; an API retry keeps the host line (official Vce has no local counterpart).
  if (chatFooterActive)
    return <SourceChatFooter status={view.phase} isStreaming={working} modelThinking={working && modelThinking && !compacting}
      avatarState={chatFooterAvatarState({ working, turnId, items })} />;
  // Every invisible local presentation is a source state without a row (home, loading, hideLoader when the approval
  // card replaces the loader), so the tasks button never resurrects the row on its own.
  if (!line) return null;
  return (
    <div
      className={`source-transcript-status${view.busy ? " source-working" : ""}`}
      data-testid="code-transcript-status"
      data-transcript-status={view.phase}
      data-working-row={view.busy ? "" : undefined}
    >
      {/* f9's tail cell: the turn mark's outlet and the working line share one grid cell (source-transcript-rows.jsx). */}
      <TranscriptTail><SourceWorkingLine line={line} textSize={textSize} /></TranscriptTail>
    </div>
  );
}
