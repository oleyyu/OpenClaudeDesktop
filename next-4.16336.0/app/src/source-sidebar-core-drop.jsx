// Multi-core sidebar: drag a Code session onto another agent core to carry the conversation on there (core-move-model.mjs;
// e.g. Codex is out of quota, so the session continues in DeepSeek with its history).
//
// The rows are the official nav's (frame-sidebar-nav), which already drag: a session row lifts and the Pinned section
// offers "Drop here" (nav-body cP), and a drop anywhere else puts the row back. This panel rides along with that drag
// without touching it: it follows the pointer from a press on a `[data-row-key="code:<id>"]` row, opens at the foot of
// the session list once the press travels MOVE_DRAG_THRESHOLD, and lists the other cores that are set up here as drop
// rows drawn like the official "Drop here" row (cP's classes: `bg-neutral-30 text-secondary` while hot, the muted text
// otherwise, the leading slot holding the core's logo). Letting go over one calls onDrop(sessionId, coreId); anywhere
// else, Escape, or a cancelled pointer just closes it. Mounted into the sidebar's <aside> so the nav's own CSS variables
// (--df-row-h, --df-row-px, --df-group-font …) apply; placed with fixed coordinates above the account footer.
//
// Grouped by core (Group by › Core, frame-sidebar-nav-groups.jsx), each core's section (`[data-core-section]`) is a drop
// target itself: the section under the pointer lights up (an overlay over it, the official DOM untouched) and letting go
// there continues the chat in that core. The panel then lists only the cores without a section in view.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t } from "../electron/i18n/index.mjs";
import { MOVE_DRAG_THRESHOLD } from "./core-move-model.mjs";
import { SidebarCoreLogo } from "./source-sidebar-core-logo.jsx";
import "./source-sidebar-core-drop.css";

const ROW_KEY = /^code:(.+)$/;
const SIDEBAR = "aside.dframe-sidebar";
const SECTION = "[data-core-section]";
// cP (nav-body): the official pin drop row.
const ROW = "flex h-[var(--df-row-h)] items-center gap-[var(--df-row-gap)] rounded-[var(--df-radius-pill)] px-[var(--df-row-px)] text-[length:var(--df-row-font)] transition-colors ";
const ROW_HOT = "bg-neutral-30 text-secondary";
const ROW_IDLE = "text-[color:var(--muted-as-secondary,var(--cds-text-muted))]";
// The Pinned heading's label row (nav-body group label).
const LABEL = "df-label-inset flex w-full items-center pb-1 pt-2 text-[length:var(--df-group-font)] leading-4 font-normal font-header text-muted";

/** The session id a press landed on (a Code row of the sidebar), else null. */
export function pressedSessionId(target) {
  const row = target?.closest?.("[data-row-key]");
  if (!row || !row.closest?.(SIDEBAR)) return null;
  return ROW_KEY.exec(row.getAttribute("data-row-key") ?? "")?.[1] ?? null;
}

/** The core sections in view (Group by › Core): {core, rect}, clipped to the session list's scroll box. */
function coreSections(aside) {
  const box = aside.querySelector(".df-nav-scroll-box")?.getBoundingClientRect() ?? aside.getBoundingClientRect();
  const out = [];
  for (const node of aside.querySelectorAll(SECTION)) {
    const core = node.getAttribute("data-core-section");
    const r = node.getBoundingClientRect();
    const top = Math.max(r.top, box.top), bottom = Math.min(r.bottom, box.bottom);
    if (core && bottom - top > 4) out.push({ core, rect: { left: Math.max(r.left, box.left), right: Math.min(r.right, box.right), top, bottom } });
  }
  return out;
}

/** Where the panel goes: the session list's width, its foot just above the account footer. */
function placement(aside) {
  const box = aside.querySelector(".df-nav-scroll-box")?.getBoundingClientRect() ?? aside.getBoundingClientRect();
  const footer = aside.querySelector(".df-bottom-tray")?.getBoundingClientRect();
  const bottom = footer ? globalThis.innerHeight - footer.top + 4 : globalThis.innerHeight - box.bottom;
  return { left: Math.round(box.left), width: Math.round(box.width), bottom: Math.round(bottom), background: getComputedStyle(aside).backgroundColor };
}

/**
 * @param {object} props
 * @param {boolean} props.enabled the Code list is shown (Chat and Cowork rows never move)
 * @param {(sessionId: string) => string | null} props.coreOf the session's core, null when it can't move
 * @param {(fromCore: string) => Promise<Array<{id: string, name: string}>>} props.loadTargets the cores it can move to
 * @param {(sessionId: string, coreId: string, point: {x: number, y: number}) => void} props.onDrop
 */
export function SidebarCoreDropPanel({ enabled = true, coreOf, loadTargets, onDrop }) {
  const [drag, setDrag] = useState(null);
  const [hot, setHot] = useState(null);
  const [hotSection, setHotSection] = useState(null);
  const live = useRef({ press: null, drag: null, hot: null });
  const rows = useRef(new Map());
  const props = useRef({ coreOf, loadTargets, onDrop });
  props.current = { coreOf, loadTargets, onDrop };

  useEffect(() => {
    if (!enabled) return undefined;
    const state = live.current;
    const reset = () => {
      state.press = null; state.drag = null; state.hot = null;
      setDrag(null); setHot(null); setHotSection(null);
    };
    const inside = (r, x, y) => r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    // The panel's rows first (they sit over the list's foot), then the core sections (another core's only).
    const hitTest = (x, y) => {
      for (const [id, node] of rows.current) if (inside(node?.getBoundingClientRect?.(), x, y)) return { core: id, section: null };
      const current = state.drag;
      if (!current?.targets) return null;
      for (const section of coreSections(current.aside)) {
        if (section.core !== current.from && current.targets.some((core) => core.id === section.core) && inside(section.rect, x, y)) return { core: section.core, section: section.rect };
      }
      return null;
    };
    const down = (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const id = pressedSessionId(event.target);
      state.press = id ? { id, x: event.clientX, y: event.clientY, pointerId: event.pointerId } : null;
    };
    const move = (event) => {
      const press = state.press;
      if (!press || event.pointerId !== press.pointerId) return;
      if (!state.drag) {
        if (!(event.buttons & 1)) { state.press = null; return; }
        if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < MOVE_DRAG_THRESHOLD) return;
        const from = props.current.coreOf?.(press.id) ?? null;
        const aside = document.querySelector(SIDEBAR);
        if (!from || !aside) { state.press = null; return; }
        state.drag = { id: press.id, from, aside, place: placement(aside), targets: null };
        setDrag({ ...state.drag });
        Promise.resolve(props.current.loadTargets?.(from)).then((targets) => {
          if (state.drag?.id !== press.id) return;
          state.drag = { ...state.drag, targets: Array.isArray(targets) ? targets : [] };
          setDrag({ ...state.drag });
        }, () => { if (state.drag?.id === press.id) { state.drag = { ...state.drag, targets: [] }; setDrag({ ...state.drag }); } });
        return;
      }
      const next = hitTest(event.clientX, event.clientY);
      if (next?.core !== state.hot) { state.hot = next?.core ?? null; setHot(state.hot); }
      setHotSection((previous) => (next?.section ? (previous && previous.top === next.section.top && previous.left === next.section.left && previous.bottom === next.section.bottom ? previous : next.section) : null));
    };
    const up = (event) => {
      const { drag: current, press } = state;
      if (!press || event.pointerId !== press.pointerId) return;
      const target = current ? hitTest(event.clientX, event.clientY) : null;
      reset();
      if (current && target) props.current.onDrop?.(current.id, target.core, { x: event.clientX, y: event.clientY });
    };
    const cancel = () => { if (state.press || state.drag) reset(); };
    const key = (event) => { if (event.key === "Escape") cancel(); };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", cancel, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", cancel, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", cancel);
      reset();
    };
  }, [enabled]);

  if (!drag || !drag.aside?.isConnected) return null;
  const { place, targets: all } = drag;
  const hotName = all?.find((core) => core.id === hot)?.name ?? "";
  // Cores with a section in view take drops there; the panel offers the rest (all of them when the list isn't by core).
  const sectioned = new Set(coreSections(drag.aside).map((section) => section.core));
  const targets = all ? all.filter((core) => !sectioned.has(core.id)) : null;
  const overlay = hotSection ? <div className="sccd-section" data-core-drop-section={hot} aria-hidden="true"
    style={{ left: hotSection.left, top: hotSection.top, width: hotSection.right - hotSection.left, height: hotSection.bottom - hotSection.top }}>
    <span className="sccd-section-label">{t("Let go to continue in {core}", { core: hotName })}</span>
  </div> : null;
  if (all && all.length > 0 && targets.length === 0) return overlay ? createPortal(overlay, drag.aside) : null;
  return createPortal(<>
    {overlay}
    <div className="sccd" data-core-drop-panel="" role="group" aria-label={t("Continue in another core")}
      style={{ left: place.left, width: place.width, bottom: place.bottom, "--sccd-bg": place.background }}>
      <div className={LABEL} data-sidebar-group-label=""><span>{t("Continue in")}</span></div>
      <div className="flex flex-col gap-px">
        {targets === null && <div className={ROW + ROW_IDLE} aria-busy="true"><span className="df-leading-slot" /><span>{t("Loading cores…")}</span></div>}
        {targets?.length === 0 && <div className={ROW + ROW_IDLE}><span className="df-leading-slot" /><span>{t("Set up another core in Settings › Cores")}</span></div>}
        {targets?.map((core) => (
          <div key={core.id} data-core-drop={core.id} data-hot={hot === core.id ? "" : undefined} className={ROW + (hot === core.id ? ROW_HOT : ROW_IDLE)}
            ref={(node) => { if (node) rows.current.set(core.id, node); else rows.current.delete(core.id); }}>
            <span className="df-leading-slot"><SidebarCoreLogo core={core.id} size={16} /></span>
            <span className="sccd-name">{hot === core.id ? t("Let go to continue in {core}", { core: hotName }) : core.name}</span>
          </div>
        ))}
      </div>
    </div>
  </>,
    drag.aside,
  );
}
