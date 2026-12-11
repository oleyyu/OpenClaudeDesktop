import React, { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CdsBadge, CdsButton, CdsCard, CdsShimmer, CdsSkeleton, CdsTooltip } from "./cds-core.mjs";
import { t, tId, tn } from "../electron/i18n/index.mjs";
import { promptAdditions } from "./inline-comments.mjs";
import { requestDiffReveal } from "./diff-reveal.mjs";
import { cardState, createOverviewStore, diffMark, dropRun, FINAL_REFUSALS, forgetRefusal, missesEdits, overviewFiles, refusalSource, runExplain, setOpen } from "./diff-overview-model.mjs";
import "./diff-overview.css";

// Diff overview ("Explain changes"), Claude Desktop 18.57950.2:
//   - cd7c2aa18 DiffOverviewButton / MJ: the Changes pane toolbar's ghost Diagram button, "Explain changes" (detail "Counts
//     toward your usage.") or "Show overview" once there is one;
//   - c6934f3fb RU: a turn's "Explain" button (tooltip "Explain this turn’s changes"), and LB/cb45a626e TurnOverviewCard;
//   - cd8e3da05 rQ: the overview card — "Overview", the caption (Reading the diff… / Checking the explanation… / a retry /
//     By Claude, from this session and the diff / from the diff only / Out of date), Cancel / Try again / Update, Close
//     overview, the refusals, the skeleton (OL);
//   - c35a2d225 DiffOverviewBody: the drawing (title, scope chip, rows: situation → dashed Before / green Now steps, each a
//     link to its proof line), "Not fully read: N files", "Claude didn’t see all of the changed files.", file lists.
// The run itself is diff-overview-model.mjs runExplain over main's diff-overview-explain (electron/diff-overview-service.mjs).
// The assistant's name is written "DeepSeek" in the copy (i18n named() shows the running core's assistant, E83).
// Utilities the 4.16336.0 sheets lack (the /overview container queries, border-git-added, the arrow geometry) are
// restated in diff-overview.css.

const storage = (() => { try { return globalThis.localStorage ?? null; } catch { return null; } })();
export const overviewStore = createOverviewStore({ storage });
const desktop = () => globalThis.desktop ?? null;
const subscribeEvents = (handler) => desktop()?.onEvent?.(handler) ?? (() => {});
const newRunId = () => globalThis.crypto?.randomUUID?.() ?? `run-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export function useOverviewEntry(key, store = overviewStore) {
  const read = useCallback(() => store.read(key), [store, key]);
  return useSyncExternalStore(store.subscribe, read, read);
}

const USAGE = () => t("Counts toward your usage.");
// mu (by their ids: "New" and "Now" are other words elsewhere in the catalog).
const STEP_TAGS = { before: () => tId("VWGEKNMr+z", "Before"), removed: () => tId("KGzfLt+9s8", "Removed"), now: () => tId("tgvES0v2HS", "Now"), new: () => tId("bW7B87wFFp", "New") };

/**
 * The overview's controller for one place: its entry, the card state, the button's offer and press. `view`: {files
 * (overviewFiles), settled, fetchPatch?}; `turn`: {withoutSession, leavesOut} for a turn's card.
 */
export function useDiffOverview({ entryKey, sessionId, view, turn = null, store = overviewStore, call = (action, params) => desktop()?.call(action, params) }) {
  const entry = useOverviewEntry(entryKey, store);
  const paths = useMemo(() => new Set(view.files.map((file) => file.filePath)), [view.files]);
  // The overview belongs to this diff while some of its files are still listed.
  const shown = entry.overview?.paths.some((path) => paths.has(path)) ? entry : { ...entry, overview: undefined };
  const judged = (shown.overview ?? shown.refused) !== undefined && view.settled;
  const mark = useMemo(() => (judged ? diffMark(view.files) : undefined), [judged, view.files]);
  const facts = { settled: view.settled, outOfDate: judged && shown.overview !== undefined && mark !== shown.overview.mark,
    asRefused: !judged || mark === shown.refused?.mark, mayMissEdits: !turn && missesEdits(view.files) };
  const state = cardState(shown, facts);
  const explain = useCallback(() => {
    if (!sessionId) return;
    void runExplain({ store, key: entryKey, runId: newRunId(), sessionId, files: view.files, fetchPatch: view.fetchPatch ?? null,
      withoutSession: turn?.withoutSession === true, leavesOut: turn?.leavesOut === true, call, subscribe: subscribeEvents });
  }, [store, entryKey, sessionId, view.files, view.fetchPatch, turn?.withoutSession, turn?.leavesOut, call]);
  const open = shown.open && state.hasCard;
  // fe: the button explains when there is nothing to show yet, else shows the card.
  const press = useCallback(() => {
    if (state.action === "explain") { explain(); return; }
    if (!open) setOpen(store, entryKey, true);
  }, [state.action, explain, open, store, entryKey]);
  const next = state.action === "explain" || !state.hasCard ? "explain" : "show";
  return { entry: shown, state, facts, open, next, press, explain, ready: state.hasCard || view.settled,
    cancel: () => { dropRun(store, entryKey); }, close: () => { forgetRefusal(store, entryKey); setOpen(store, entryKey, false); } };
}

/** MJ: the Changes toolbar's button. */
export function DiffOverviewButton({ overview }) {
  const label = overview.next === "show" ? t("Show overview") : t("Explain changes");
  const detail = overview.next === "show" ? undefined : USAGE();
  return <CdsTooltip content={label} detail={detail}>
    <CdsButton variant="ghost" iconOnly icon="Diagram" aria-label={label} aria-description={detail} disabled={!overview.ready} onClick={overview.press} />
  </CdsTooltip>;
}

/** RU: a turn's "Explain" button. */
export function TurnOverviewButton({ overview, small = false }) {
  const detail = overview.next === "show" ? undefined : USAGE();
  return <CdsTooltip content={t("Explain this turn’s changes")} detail={detail}>
    <CdsButton variant="ghost" size={small ? "xxs" : "base"} icon="Diagram" className="shrink-0" aria-description={detail} onClick={overview.press}>{t("Explain")}</CdsButton>
  </CdsTooltip>;
}

// ---- the card (rQ) ---------------------------------------------------------------------------------------------------

function retryCaption(retry) {
  return Number.isInteger(retry?.attempt) && Number.isInteger(retry?.maxRetries)
    ? t("Retrying ({attempt}/{maxRetries})", { attempt: retry.attempt, maxRetries: retry.maxRetries }) : t("Retrying…");
}
function Caption({ caption, retrying, checking, fromSession }) {
  if (caption === "reading")
    return <CdsShimmer variant="secondary" className={retrying === undefined ? "block min-w-0 truncate" : "block min-w-0 tabular-nums"}>
      {retrying ?? (checking ? t("Checking the explanation…") : t("Reading the diff…"))}</CdsShimmer>;
  if (caption === "outOfDate") return t("Out of date");
  if (caption === "byClaude") return <>
    <span className="dov-wide-only">{fromSession ? t("By DeepSeek, from this session and the diff") : t("By DeepSeek, from the diff only")}</span>
    <span className="dov-narrow-only">{t("By DeepSeek")}</span>
  </>;
  return null;
}

/** OL: the drawing's skeleton while the first overview is read. */
function OverviewSkeleton() {
  return <div aria-hidden="true" className="flex flex-col gap-lg">
    <CdsSkeleton width="60%" className="text-heading" />
    <div className="dov-skeleton-grid">
      <CdsSkeleton className="h-14 rounded-2xl" />
      <div className="grid gap-5"><CdsSkeleton className="h-10 rounded" /><CdsSkeleton className="h-10 rounded" /></div>
    </div>
  </div>;
}

/**
 * rQ: the overview card. `place` "pane" (the Changes pane, p-md) or "turn" (under a turn's edits card); `goTo(paths, place)`
 * a box's proof line; `hasMessageBox`: the session has a composer (the "Not what I meant" line and the refusal's hint).
 */
export function DiffOverviewCard({ overview, sessionId, place = "pane", hasMessageBox = true, goTo = null }) {
  const { entry, state, open } = overview;
  const titleId = useId();
  const [announce, setAnnounce] = useState("");
  const rootRef = useRef(null);
  const previous = useRef(entry.runId);
  useEffect(() => {
    if (previous.current !== undefined && entry.runId === undefined && entry.overview?.id === previous.current) setAnnounce(t("Overview ready"));
    previous.current = entry.runId;
  }, [entry.runId, entry.overview?.id]);
  if (!(open && state.hasCard)) return null;
  const reading = state.caption === "reading";
  const retrying = reading && entry.retry ? retryCaption(entry.retry) : undefined;
  const cancelLike = state.action === "cancel";
  const actionLabel = state.action === "cancel" ? t("Cancel") : state.action === "explain" ? t("Try again") : state.action === "update" ? t("Update") : null;
  const tooltip = state.action === "update" ? t("Update overview") : USAGE();
  const refusal = state.refusal;
  const dispute = hasMessageBox && sessionId ? (line) => {
    promptAdditions.queue(sessionId, t("Not what I meant: “{line}”", { line }), { label: t("DeepSeek’s overview of the diff") });
    setAnnounce(t("Added to your message"));
  } : null;
  return <div ref={rootRef} tabIndex={-1} role="region" aria-labelledby={titleId} className="dov-root" data-place={place}>
    <CdsCard size="sm" className="gap-xs">
      <div className="dov-header text-body">
        <span id={titleId} className="shrink-0 font-medium text-primary">{t("Overview")}</span>
        <span className="dov-caption">
          {state.caption && <span className={retrying === undefined ? "min-w-0 truncate text-secondary" : "min-w-0 text-secondary"}>
            <Caption caption={state.caption} retrying={retrying} checking={entry.checking === true} fromSession={entry.overview?.text?.fromSession === true} /></span>}
          {reading && retrying === undefined && <span className="dov-usage -ms-xs shrink-0 text-secondary"><span aria-hidden="true">· </span>{t("Counts toward your usage")}</span>}
        </span>
        <span className="ms-auto flex shrink-0 items-center">
          {actionLabel && (cancelLike
            ? <CdsButton size="xs" variant="ghost" onClick={() => { overview.cancel(); setAnnounce(t("Canceled")); }}>{actionLabel}</CdsButton>
            : <CdsTooltip content={tooltip} detail={state.action === "update" ? USAGE() : undefined}>
              <CdsButton size="xs" variant="secondary" aria-description={USAGE()} onClick={overview.explain}>{actionLabel}</CdsButton></CdsTooltip>)}
        </span>
        <CdsButton size="xs" variant="ghost" iconOnly icon="X" aria-label={t("Close overview")} onClick={overview.close} />
      </div>
      {reading && <p className={retrying === undefined ? "dov-usage-line text-body text-secondary" : "text-body text-secondary"}>{USAGE()}</p>}
      {refusal && <div className="flex flex-wrap items-baseline justify-end gap-sm">
        <p role="alert" className="min-w-48 flex-1 text-body text-secondary">
          {t(refusalSource(refusal, { met: entry.refused?.met, action: state.action }))}
          {hasMessageBox && FINAL_REFUSALS.has(refusal) && <> {t("Ask DeepSeek about these changes instead.")}</>}
        </p>
      </div>}
      {(entry.overview || entry.runId !== undefined) && <div aria-busy={entry.runId !== undefined || undefined} inert={entry.runId !== undefined ? true : undefined}
        className={entry.overview && entry.runId !== undefined ? "opacity-60" : undefined}>
        {entry.overview
          ? <DiffOverviewBody key={entry.overview.id} text={entry.overview.text} paths={entry.overview.paths} listCut={entry.overview.listCut}
            inDiff={new Set(overview.paths ?? entry.overview.paths)} goTo={goTo ? (paths, target) => goTo(paths, overview.facts.outOfDate ? undefined : target) : null} dispute={dispute} />
          : <OverviewSkeleton />}
      </div>}
    </CdsCard>
    <span className="sr-only" role="status">{announce}</span>
  </div>;
}

// ---- the drawing (c35a2d225) -----------------------------------------------------------------------------------------

/** EA: `code` spans in a label. */
function Label({ text }) {
  const parts = String(text ?? "").split("`");
  return parts.length % 2 === 0 ? text : parts.map((part, index) => (index % 2 ? <code key={index} dir="ltr" className="font-mono-ui text-code">{part}</code> : part));
}

/** RH: a list of files as a tooltip (at most eight, then "and N more files"). */
function FilesTooltip({ files, children }) {
  const content = <span className="flex flex-col gap-xs">
    {files.slice(0, 8).map((path) => <span key={path} className="block break-all">{path}</span>)}
    {files.length > 8 && <span>{tn(files.length - 8, "and {count} more file", "and {count} more files")}</span>}
  </span>;
  return <CdsTooltip multiline content={content}>{children}</CdsTooltip>;
}

/** Q5: the arrow into a step (curved up / down from the situation, straight between steps). */
function Arrow({ kind, way, isNext, runsOn }) {
  const path = way === "up" ? "M0,10C5,10 5,0 10,0" : way === "down" ? "M0,0C5,0 5,10 10,10" : "M0,5H10";
  return <span aria-hidden="true" className="dov-arrow" data-kind={kind}>
    <span className="dov-arrow-wide" data-way={way} data-next={isNext || undefined}>
      <svg viewBox="0 0 10 10" preserveAspectRatio="none" className="dov-arrow-svg" fill="none" stroke="currentColor"
        strokeWidth={kind === "new" ? 2 : 1.25} strokeDasharray={kind === "gone" ? "4 3" : undefined}><path d={path} vectorEffect="non-scaling-stroke" /></svg>
    </span>
    {runsOn && <span className="dov-arrow-runs" data-kind={runsOn} />}
    <span className="dov-arrow-elbow" data-dashed={kind === "gone" || undefined} />
    <svg viewBox="0 0 8 8" className="dov-arrow-head"><path d="M0,0L8,4L0,8Z" /></svg>
  </span>;
}

/** Eb: one box (situation, a gone step or a new step), a button to its proof line when the diff lists its file. */
function Step({ step, kind, tag, arrow, inDiff, goTo }) {
  const inner = <>
    {tag && kind !== "situation" && <span className="dov-tag" data-kind={kind}>{STEP_TAGS[tag]()}</span>}
    <span dir="auto"><Label text={step.text} /></span>
    {step.condition && <span dir="auto" className="text-footnote font-normal text-secondary"><Label text={step.condition} /></span>}
  </>;
  const place = step.place;
  const box = place && goTo && inDiff.has(place.path)
    ? <FilesTooltip files={[place.path]}><button type="button" className="dov-box press-states" data-kind={kind} data-tagged={tag ? "" : undefined}
      onClick={(event) => (event.currentTarget.ownerDocument.defaultView ?? globalThis).requestAnimationFrame(() => goTo([place.path], place))}>{inner}</button></FilesTooltip>
    : <div className="dov-box" data-kind={kind} data-tagged={tag ? "" : undefined}>{inner}</div>;
  return <div className="relative flex min-w-0">{arrow && <Arrow {...arrow} />}{box}</div>;
}

/** AF: the rows. */
function Scenes({ scenes, inDiff, goTo }) {
  const widest = Math.max(1, ...scenes.flatMap(({ before, now }) => [before.length, now.length]));
  const columns = Math.min(widest, 3);
  return <ul className="dov-scenes">
    {scenes.map(({ when, before, now }, index) => {
      const sides = [{ kind: "gone", steps: before, tag: now.length > 0 ? "before" : "removed" }, { kind: "new", steps: now, tag: before.length > 0 ? "now" : "new" }]
        .filter(({ steps }) => steps.length > 0);
      return <li key={index} className="dov-scene" data-cols={columns}>
        <Step step={when} kind="situation" inDiff={inDiff} goTo={goTo} />
        <div className="dov-sides">
          {sides.map(({ kind, steps, tag }, sideIndex) => <div key={kind} className="dov-side" data-cols={columns}>
            {steps.map((step, stepIndex) => <Step key={stepIndex} step={step} kind={kind} tag={stepIndex === 0 ? tag : undefined} inDiff={inDiff} goTo={goTo}
              arrow={{ kind, way: stepIndex > 0 || sides.length === 1 ? "on" : sideIndex === 0 ? "up" : "down", isNext: stepIndex > 0,
                runsOn: sides[sideIndex + 1]?.kind ?? (stepIndex < steps.length - 1 ? kind : undefined) }} />)}
          </div>)}
        </div>
      </li>;
    })}
  </ul>;
}

/** mD: a file count that lists its files on hover. */
function FileCount({ files, children }) {
  return <FilesTooltip files={files}><span className="dov-file-count" tabIndex={0}>{children}</span></FilesTooltip>;
}

/** rV DiffOverviewBody: `text` {summary, scope?, scenes, notFullyRead}; `paths` the files the overview read the diff of. */
export function DiffOverviewBody({ text, paths = [], inDiff = new Set(), listCut = false, goTo = null, dispute = null }) {
  const titleId = useId();
  const listed = (list) => list.filter((path) => inDiff.has(path));
  const scenes = Array.isArray(text?.scenes) ? text.scenes : [];
  const notFullyRead = listed(Array.isArray(text?.notFullyRead) ? text.notFullyRead : []);
  const drawn = new Set([...notFullyRead, ...scenes.flatMap(({ when, before, now }) => [when, ...before, ...now]).flatMap((step) => step.place?.path ?? [])]);
  const others = listed(paths).filter((path) => !drawn.has(path));
  return <div className="flex flex-col gap-sm break-words text-body">
    <div className="reveal-root flex items-start gap-x-sm">
      <div className="flex min-w-0 flex-wrap items-center gap-x-sm gap-y-xs">
        <p id={titleId} dir="auto" className="min-w-0 text-heading font-semibold text-primary"><Label text={text?.summary} /></p>
        {text?.scope && <CdsBadge variant="neutral" className="min-w-0">{text.scope}</CdsBadge>}
      </div>
      {dispute && <span className="reveal-on-hover ms-auto shrink-0">
        <CdsButton size="xs" variant="ghost" iconOnly icon="Comment" aria-label={t("Not what I meant")} aria-describedby={titleId} onClick={() => dispute(text.summary)} />
      </span>}
    </div>
    {scenes.length > 0 && <Scenes scenes={scenes} inDiff={inDiff} goTo={goTo} />}
    {(others.length > 0 || notFullyRead.length > 0 || listCut) && <div className="flex flex-wrap gap-x-md text-footnote text-secondary">
      {others.length > 0 && <FileCount files={others}>{drawn.size > 0
        ? tn(others.length, "{count} other file", "{count} other files") : tn(others.length, "{count} file", "{count} files")}</FileCount>}
      {notFullyRead.length > 0 && <p>{t("Not fully read:")} <FileCount files={notFullyRead}>{tn(notFullyRead.length, "{count} file", "{count} files")}</FileCount></p>}
      {listCut && <p>{t("DeepSeek didn’t see all of the changed files.")}</p>}
    </div>}
  </div>;
}

// ---- the two places ----------------------------------------------------------------------------------------------------

/**
 * The Changes pane's overview: {button (the toolbar's), card (above the diff)}. `patch` / `comparisonFiles` are the
 * pane's diff; `scope` its comparison (one overview per session and scope); `goTo(paths, place)` reveals a line.
 */
// The pane's goTo (rQ's Ml.scrollToAnnotation with the line's anchor): the file's section, at the proof line.
const revealInChanges = (paths, place) => requestDiffReveal(paths[0], place?.line ? { anchor: { side: place.side, line: place.line } } : undefined);
export function useChangesOverview({ sessionId, scope = "changes", patch, comparisonFiles, settled, fetchFilePatch = null, goTo = revealInChanges }) {
  const files = useMemo(() => (settled && patch ? overviewFiles(patch, comparisonFiles) : []), [settled, patch, comparisonFiles]);
  const fetchPatch = useMemo(() => (typeof fetchFilePatch === "function"
    ? (file) => fetchFilePatch({ filePath: file.filePath, previousPath: file.rawFile.previous_filename }) : null), [fetchFilePatch]);
  const view = useMemo(() => ({ files, settled: !!settled && files.length > 0, fetchPatch }), [files, settled, fetchPatch]);
  const entryKey = `diff-overview:${sessionId ?? ""}:${scope}`;
  const overview = useDiffOverview({ entryKey, sessionId, view });
  overview.paths = files.map((file) => file.filePath);
  const shown = !!sessionId && (overview.state.hasCard || view.settled);
  return {
    button: shown ? <DiffOverviewButton overview={overview} /> : null,
    card: shown ? <DiffOverviewCard overview={overview} sessionId={sessionId} place="pane" goTo={goTo} /> : null,
  };
}

/**
 * A turn's overview under its edits card (c6934f3fb TurnOverview: the Explain action, then the card). `patch()` the
 * turn's diff (turn-edits-model.mjs fileChangesDiff of its edits); `latest`: the session's last turn (only that one is
 * explained with what the session said); `revision` changes when the turn's edits do.
 */
export function SourceTurnOverview({ sessionId, turnId, patch, revision = null, latest = false, goTo = null }) {
  const [asked, setAsked] = useState(false);
  const entryKey = `turn-overview:${sessionId ?? ""}:${turnId}`;
  const entry = useOverviewEntry(entryKey);
  const wanted = asked || entry.overview !== undefined || entry.runId !== undefined || entry.refused !== undefined;
  // The turn's diff is built only once it is wanted, and again only when the turn's edits change (`revision`).
  const patchRef = useRef(patch);
  patchRef.current = patch;
  const text = useMemo(() => (wanted && typeof patchRef.current === "function" ? patchRef.current() : ""), [wanted, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const files = useMemo(() => (text ? overviewFiles(text).filter(({ rawFile }) => rawFile.patch !== "" || rawFile.content_cut) : []), [text]);
  const view = useMemo(() => ({ files, settled: files.length > 0 }), [files]);
  const overview = useDiffOverview({ entryKey, sessionId, view, turn: { withoutSession: !latest, leavesOut: false } });
  overview.paths = files.map((file) => file.filePath);
  // RU's press: expand, then the offer's press once the turn's files are read.
  const pending = useRef(false);
  useEffect(() => {
    if (!pending.current || !view.settled) return;
    pending.current = false;
    overview.press();
  }, [view.settled, overview]);
  if (!sessionId || !turnId || typeof patch !== "function") return null;
  const press = () => { setAsked(true); if (view.settled) overview.press(); else pending.current = true; };
  return <div className="dov-turn" data-find-omitted="">
    <div className="dov-turn-actions"><TurnOverviewButton overview={{ ...overview, press }} small /></div>
    <DiffOverviewCard overview={overview} sessionId={sessionId} place="turn" goTo={goTo} />
  </div>;
}
