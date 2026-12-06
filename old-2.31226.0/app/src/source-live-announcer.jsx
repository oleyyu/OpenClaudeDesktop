// The app-wide polite announcer (ported from 0.3, 3.6556.2 shared-5-Bg6ZMqvt.js Bw; port-v02-shell, then port-v01-shell): an sr-only
// role="status" live region portalled into document.body. Mount it once per window; announcePolite (live-announcer-model.mjs)
// queues a message, shown 300 ms later (Lw) and cleared after 5.3 s so the same text can be announced again.
//   function Bw(){…r=Rw.subscribe(r=>{clearTimeout(e),clearTimeout(n),e=setTimeout(()=>t(r),Lw),n=setTimeout(()=>t(null),5300)})…
//     e&&h("span",{children:e.text},e.count) … U(h("span",{role:"status","aria-live":"polite",className:"sr-only",children:i}),document.body)}
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { subscribeAnnouncements } from "./live-announcer-model.mjs";
export { announcePolite, sidebarToggleAnnouncement } from "./live-announcer-model.mjs";

export const SHOW_DELAY_MS = 300; // Lw
export const CLEAR_DELAY_MS = 5300;

export function SourceLiveAnnouncer() {
  const [message, setMessage] = useState(null);
  useEffect(() => {
    let show, clear;
    const unsubscribe = subscribeAnnouncements((next) => {
      clearTimeout(show); clearTimeout(clear);
      show = setTimeout(() => setMessage(next), SHOW_DELAY_MS);
      clear = setTimeout(() => setMessage(null), CLEAR_DELAY_MS);
    });
    return () => { unsubscribe(); clearTimeout(show); clearTimeout(clear); };
  }, []);
  const children = message && <span key={message.count}>{message.text}</span>;
  return typeof document === "undefined" ? null
    : createPortal(<span role="status" aria-live="polite" className="sr-only" data-live-announcer="">{children}</span>, document.body);
}
