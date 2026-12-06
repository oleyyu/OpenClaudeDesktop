// The "Suggested task" card (2.2553.1 code-transcript.js ud, :1430-1720): tasks the agent suggested with spawn_task
// (OpenClaude Desktop's agent tools, electron/agent-tools/session.mjs) float at the top right of the transcript, newest
// first, stacked when there are more: "Suggested task · in {dir}", the title, the tldr (the prompt on hover), X to
// dismiss, "{position} of {count}" to step through them, and Start, which starts a new session with the task's prompt
// in its folder. Nothing runs until the user clicks Start. A dismissed or started task stays gone for this viewer
// (browser storage: a per-viewer convenience); dismiss_task withdraws one for everyone. B29: X also files the task in
// its folder's backlog (onDismiss → main task-backlog-file), which Home lists under its composer.
//
// Side sessions (2.31226.0 start_session, electron/side-sessions.mjs) use the same stack: main's queue (read with
// call("side-sessions", {op: "snapshot"}) and again on each {kind: "side-sessions"} event for this session) comes first,
// in 2.31226.0's copy (side-session-cards-model.mjs). An offer asks "Start this in its own session?": Do it here pops it
// (the waiting start_session call returns "do it here"), New session accepts it (main opens the session and the model
// writes the brief), and its settings row holds Don't ask again (this session) and the app-wide "When you ask for an
// unrelated task" choice. A proposal (own_initiative) has Start (main starts it as proposed) and X (pop, filed in the
// backlog like a dismissed suggestion). A started one reads "Started" with a link to its session.
import React, { useEffect, useMemo, useState } from "react";
import { SourceSettingsButton } from "./source-settings-button.jsx";
import { suggestedTasks } from "./agent-tool-titles.mjs";
import { cardKicker, cardStack, SIDE_SESSIONS_CHANNEL, startedSessionId } from "./side-session-cards-model.mjs";
import { t } from "../electron/i18n/index.mjs";
import "./source-suggested-tasks.css";

const STORAGE_PREFIX = "code-desktop:dismissed-tasks:";
function readDismissed(sessionId) {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_PREFIX + sessionId);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((id) => typeof id === "string").slice(-200) : [];
  } catch { return []; }
}
function writeDismissed(sessionId, list) {
  try { globalThis.localStorage?.setItem(STORAGE_PREFIX + sessionId, JSON.stringify(list.slice(-200))); } catch { /* storage unavailable: dismissed for this view only */ }
}
const folderName = (dir) => String(dir ?? "").split("/").filter(Boolean).pop() || String(dir ?? "");
const EMPTY = [];

// Main's side session queue for this session (the official backgroundTaskSuggestions).
function useSideSessionQueue(call, onEvent, sessionId) {
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!sessionId || typeof call !== "function") { setState(null); return undefined; }
    let live = true, asked = 0;
    const read = () => {
      const ticket = ++asked;
      Promise.resolve().then(() => call(SIDE_SESSIONS_CHANNEL, { op: "snapshot", sessionId })).then((snapshot) => {
        if (live && ticket === asked) setState({ sessionId, queue: Array.isArray(snapshot?.backgroundTaskSuggestions) ? snapshot.backgroundTaskSuggestions : EMPTY });
      }, () => {});
    };
    read();
    const unsubscribe = typeof onEvent === "function" ? onEvent((event) => { if (event?.kind === "side-sessions" && event.sessionId === sessionId) read(); }) : null;
    return () => { live = false; if (typeof unsubscribe === "function") unsubscribe(); };
  }, [call, onEvent, sessionId]);
  return state?.sessionId === sessionId ? state.queue : EMPTY;
}

export function SourceSuggestedTasks({ items, sessionId, cwd = null, disabled = false, onStart, onDismiss, call = null, onEvent = null, onOpenSession = null, onNotify = null }) {
  const [dismissed, setDismissed] = useState(() => (sessionId ? readDismissed(sessionId) : []));
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(null);
  const [started, setStarted] = useState([]); // [{id, title, sessionId}] cards this view started, until dismissed
  const [settingsOpen, setSettingsOpen] = useState(false);
  const queue = useSideSessionQueue(call, onEvent, sessionId);
  const transcript = useMemo(() => suggestedTasks(items, dismissed), [items, dismissed]);
  const tasks = useMemo(() => {
    const stack = cardStack(queue, transcript);
    const shown = new Set(stack.map((card) => card.id));
    return [...started.filter((card) => !shown.has(card.id)).map((card) => ({ ...card, sideSession: true, state: "started" })), ...stack];
  }, [queue, transcript, started]);
  if (!sessionId || !tasks.length) return null;
  const position = Math.min(index, tasks.length - 1);
  const task = tasks[position];
  const withdraw = (id) => {
    const next = [...new Set([...dismissed, id])];
    setDismissed(next);
    writeDismissed(sessionId, next);
  };
  const side = (op, extra = {}) => call(SIDE_SESSIONS_CHANNEL, { op, sessionId, taskId: task.id, ...extra });
  const act = async (key, run) => {
    if (busy) return;
    setBusy(key);
    try { await run(); }
    catch (error) { onNotify?.(error?.message || t("Couldn’t start")); }
    finally { setBusy(null); }
  };
  const dir = task.cwd && task.cwd !== cwd ? task.cwd : null;
  const count = tasks.length;
  const sideCard = task.sideSession === true;
  const pending = sideCard && (task.state === "starting" || task.state === "briefing");
  const kicker = task.state === "started" ? t("Started") : cardKicker(task);
  const dismissCard = () => {
    if (task.state === "started") { setStarted((list) => list.filter((card) => card.id !== task.id)); return; }
    if (!sideCard) { withdraw(task.id); onDismiss?.(task); return; }
    void act("dismiss", async () => { await side("pop", { launched: false }); onDismiss?.(task); });
  };
  const startProposal = () => act("start", async () => {
    const result = await side("start");
    const child = startedSessionId(result);
    if (child) setStarted((list) => [...list.filter((card) => card.id !== task.id), { id: task.id, title: task.title, sessionId: child }]);
  });
  return <div className="sst-anchor" data-suggested-tasks="">
    <div className="sst-stack">
      {count > 2 && <div aria-hidden="true" className="sst-layer sst-layer-3" />}
      {count > 1 && <div aria-hidden="true" className="sst-layer sst-layer-2" />}
      <div className="sst-card" key={task.id} data-suggested-task={task.id} data-side-session={sideCard ? task.kind ?? "started" : undefined} data-state={sideCard ? task.state : undefined}>
        <div className="sst-head">
          <div className="sst-copy" role="status">
            <div className="sst-kicker">
              <span className="sst-label">{kicker}</span>
              {dir && <span className="sst-dir" title={dir}>{t("· in {dir}", { dir: folderName(dir) })}</span>}
            </div>
            {task.state === "started" && task.sessionId
              ? <span role="link" tabIndex={0} className="sst-title sst-link" onClick={() => onOpenSession?.(task.sessionId)}
                onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpenSession?.(task.sessionId); } }}>{task.title}</span>
              : <span className="sst-title">{task.title}</span>}
            {task.tldr && task.state !== "started" && <span className="sst-tldr" title={task.prompt || undefined}>{task.tldr}</span>}
          </div>
          {!(sideCard && task.kind === "offer") && !pending && <SourceSettingsButton variant="ghost" icon="X" iconOnly className="sst-dismiss"
            aria-label={sideCard ? t("Dismiss suggestion {title}", { title: task.title }) : t("Dismiss suggestion")} disabled={!!busy}
            onClick={dismissCard} />}
        </div>
        {sideCard && task.kind === "offer" && task.state === "asking" && settingsOpen && <div className="sst-settings" role="group" aria-label={t("When you ask for an unrelated task")}>
          <span className="sst-settings-label">{t("When you ask for an unrelated task")}</span>
          <span className="sst-settings-options">
            <SourceSettingsButton variant="ghost" disabled={!!busy} onClick={() => act("mute", async () => { await side("mute"); setSettingsOpen(false); })}>{t("Don’t ask again")}</SourceSettingsButton>
            <SourceSettingsButton variant="ghost" disabled={!!busy} onClick={() => act("always-new", async () => { await side("new-task-prompt", { value: "new_session" }); await side("accept"); setSettingsOpen(false); })}>{t("Always start a new session")}</SourceSettingsButton>
            <SourceSettingsButton variant="ghost" disabled={!!busy} onClick={() => act("always-here", async () => { await side("new-task-prompt", { value: "here" }); await side("pop", { launched: false }); setSettingsOpen(false); })}>{t("Always do it here")}</SourceSettingsButton>
          </span>
        </div>}
        <div className="sst-actions">
          {count > 1 && <span className="sst-nav">
            <SourceSettingsButton variant="ghost" icon="CaretLeft" iconOnly className="sst-prev" aria-label={t("Show previous suggestion")}
              disabled={position === 0} title={position === 0 ? t("No previous suggestion") : undefined} onClick={() => setIndex(Math.max(0, position - 1))} />
            {t("{position} of {count}", { position: position + 1, count })}
            <SourceSettingsButton variant="ghost" icon="CaretRight" iconOnly aria-label={t("Show next suggestion")}
              disabled={position === count - 1} title={position === count - 1 ? t("No next suggestion") : undefined} onClick={() => setIndex(Math.min(count - 1, position + 1))} />
          </span>}
          {!sideCard && <SourceSettingsButton variant="primary" disabled={disabled} onClick={() => { withdraw(task.id); onStart?.(task); }}>{t("Start")}</SourceSettingsButton>}
          {sideCard && task.kind === "proposal" && task.state === "proposed" &&
            <SourceSettingsButton variant="primary" disabled={disabled || !!busy} onClick={startProposal}>{t("Start")}</SourceSettingsButton>}
          {sideCard && task.kind === "offer" && task.state === "asking" && <>
            <SourceSettingsButton variant="ghost" icon="Settings" iconOnly aria-label={t("Settings")} aria-expanded={settingsOpen} onClick={() => setSettingsOpen((open) => !open)} />
            <SourceSettingsButton variant="ghost" disabled={!!busy} onClick={() => act("here", () => side("pop", { launched: false }))}>{t("Do it here")}</SourceSettingsButton>
            <SourceSettingsButton variant="primary" disabled={disabled || !!busy} onClick={() => act("accept", async () => {
              if ((await side("accept")) !== true) onNotify?.(t("That card was already answered, or its turn ended. Send the task again to start it."));
            })}>{t("New session")}</SourceSettingsButton>
          </>}
        </div>
      </div>
    </div>
  </div>;
}
