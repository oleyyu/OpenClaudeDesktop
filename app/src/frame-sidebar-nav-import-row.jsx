// U-NAV-IMPORT (2026-11-12): the host's "Import Chats" row in the sidebar's top nav, right under the official
// Customize row (user request: bring other agents' chats in from the sidebar). It opens the Import history dialog
// (source-import-history.jsx: every conversation on this Mac listed, previewed and picked one by one).
// The top rows are the official registry (generated/frame-sidebar-nav shared-21 HN, rendered by shared-57 Dk), which has
// no host entry, so the row is the host's own: a button portalled into the official pin-rows list right after
// `[data-nav-item="customize"]`, wearing that row's class and icon style (same height, hover and focus look), with
// data-roving-item so the official arrow-key focus (shared-140 / shared-18) walks onto it. It stays outside the official
// row ids (no data-nav-item), which the nav looks up by value. React leaves foreign siblings alone; an observer puts the
// row back under Customize whenever the nav re-renders that list.
// Multi-core sidebar: an "Import Core" row follows it (onOpenCore, source-import-core.jsx: add another agent core to the
// sidebar), drawn the same way in the same host container.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t } from "../electron/i18n/index.mjs";

const PIN_ROWS = '[data-testid="nav-pin-rows"]';
// The cds icon font's ArrowInSquare (generated/cds-core shared-frame icon map: ArrowInSquare 57355).
const IMPORT_GLYPH = String.fromCodePoint(57355);
// The cds icon font's Atom (the same map: Atom 57368), for the agent cores.
const CORE_GLYPH = String.fromCodePoint(57368);

export function findNavImportAnchor(container, host, doc = document) {
  if (!container) return null;
  const children = [...container.children];
  const customize = children.find((el) => el.getAttribute?.("data-nav-item") === "customize");
  if (customize) return { mode: "after", target: customize, styleSource: customize };
  const more = children.find((el) => el.getAttribute?.("data-nav-item") === "more");
  if (more) return { mode: "before", target: more, styleSource: more };
  const lastNav = [...children].reverse().find((el) => el !== host && el.hasAttribute?.("data-nav-item"));
  if (lastNav) return { mode: "after", target: lastNav, styleSource: lastNav };
  const fallbackStyle = doc.querySelector("[data-nav-item]");
  return fallbackStyle ? { mode: "append", target: container, styleSource: fallbackStyle } : null;
}

export function NavImportRow({ onOpen, onOpenCore }) {
  const [slot, setSlot] = useState(null);
  const hostRef = useRef(null);
  const enabled = typeof onOpen === "function" || typeof onOpenCore === "function";
  useEffect(() => {
    if (!enabled || typeof document === "undefined") return undefined;
    const host = hostRef.current ??= document.createElement("div");
    host.style.display = "contents";
    host.dataset.hostNavRow = "import";
    let frame = 0;
    const place = () => {
      frame = 0;
      const container = document.querySelector(PIN_ROWS);
      const anchor = findNavImportAnchor(container, host, document);
      if (!anchor) { host.remove(); setSlot(null); return; }
      if (anchor.mode === "after") {
        if (anchor.target.nextSibling !== host) anchor.target.after(host);
      } else if (anchor.mode === "before") {
        if (anchor.target.previousSibling !== host) anchor.target.before(host);
      } else if (host.parentNode !== anchor.target) {
        anchor.target.appendChild(host);
      }
      const className = anchor.styleSource.className;
      const iconStyle = anchor.styleSource.querySelector('[data-cds="Icon"]')?.getAttribute("style") ?? "";
      setSlot((previous) => previous?.className === className && previous.iconStyle === iconStyle ? previous : { className, iconStyle });
    };
    place();
    const observer = new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(place); });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => { observer.disconnect(); if (frame) cancelAnimationFrame(frame); host.remove(); setSlot(null); };
  }, [enabled]);
  if (!enabled || !slot || !hostRef.current) return null;
  const row = (id, label, glyph, open) => (
    <button key={id} type="button" data-row="" data-roving-item="" data-row-main-button="" data-row-nav="" data-host-nav-item={id}
      className={slot.className} onClick={(event) => open(event.currentTarget)}>
      <span className="df-leading-slot">
        <span data-cds="Icon" aria-hidden="true" ref={(node) => { if (node) node.setAttribute("style", slot.iconStyle); }}>{glyph}</span>
      </span>
      <span className="flex min-w-0 flex-1 items-center"><span className="min-w-0 truncate">{label}</span></span>
    </button>
  );
  return createPortal(
    <>
      {typeof onOpen === "function" && row("import", t("Import Chats"), IMPORT_GLYPH, onOpen)}
      {typeof onOpenCore === "function" && row("import-core", t("Import Core"), CORE_GLYPH, onOpenCore)}
    </>,
    hostRef.current,
  );
}
