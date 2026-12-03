// claude-6.28899.6-1to1-20261130 lane code (code-20, fix2): the question receipt's question and answer as 6.28899.6
// renders them (cac57de41-C_2Dz0RV.js lAe / cAe), for the 3.6556.2 receipt the Code transcript still mounts
// (generated/turn-plan cb6930dae Da under SettledTurnBox; the cited ports are in scripts/code-6-ports.mjs turnPlanPorts)
// and for the host's AskUserQuestion receipt (source-question-receipt.jsx). FIDELITY POLICY 3: the Code transcript graph
// stays 3.6556.2 (cds-core 4.16336.0, D1), so the 6.28899.6 components are reproduced here, not cut from 6.28899.6:
//
//   ReceiptQuestionText  6.28899.6 lD = c88cd06ec-CfoYe1Rb.js `v` (exported t): `code` spans and **bold** runs of the
//                        question. Its 4.16336.0 copy (c88cd06ec-Cb6ANuHe.js `d`, cut by extract-turn-plan-v4.mjs into
//                        generated/turn-plan-v4/c88cd06ec.mjs) is the same function with the same helpers (c2ed6676f o /
//                        c96d6655d n are byte-identical bodies); 6.28899.6 only adds an unrelated export (_ET).
//   ReceiptAnswer        6.28899.6 cAe: the answer in a "max-h-[250px] overflow-y-auto whitespace-pre-wrap …" box that, while
//                        its content overflows (or it keeps focus), is a focusable group named "Your answer" (1nJY2/q7B2).
//                        Its lines go through Vm = c35f1c8fe-BlgaUNav.js `u` (4.16336.0 c35f1c8fe `d`, same body).
//   useOverflows         6.28899.6 Lne = c18ec48ef-CcO2oAHu.js `r`: 4.16336.0's copy plus the blur listener and the
//                        "keeps the group while focused" rule, so it is written out here.
import React, { useEffect, useRef, useState } from "react";
import { d as QuestionText } from "./generated/turn-plan-v4/c88cd06ec.mjs";
import { d as LineGroups } from "./generated/turn-plan-v4/c35f1c8fe.mjs";
import { getResizeObserverClass } from "./generated/cds-core/shared-25.mjs";
import { useIntl } from "./source-turn-box-adapters.jsx";

// c18ec48ef `r` (6.28899.6): true while the element's content is taller than its box; once true it stays true while the
// element holds focus (so tabbing into the scroller does not drop its role), re-measured on blur, on resize of the element
// or any child, and on child list changes.
export function useOverflows(ref) {
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver > "u") return undefined;
    const check = () => {
      const over = element.scrollHeight > element.clientHeight + 1, focused = element.ownerDocument.activeElement === element;
      setOverflows((was) => over || (was && focused));
    };
    element.addEventListener("blur", check);
    const ResizeObserverClass = getResizeObserverClass(element);
    const resize = new ResizeObserverClass(check);
    const observe = () => {
      resize.disconnect();
      resize.observe(element);
      for (const child of Array.from(element.children)) resize.observe(child);
    };
    observe();
    check();
    const mutations = typeof MutationObserver > "u" ? undefined : new MutationObserver(() => { observe(); check(); });
    mutations?.observe(element, { childList: true, subtree: true });
    return () => {
      element.removeEventListener("blur", check);
      resize.disconnect();
      mutations?.disconnect();
    };
  }, [ref]);
  return overflows;
}

export function ReceiptQuestionText({ text }) {
  return <QuestionText text={text} />;
}

// cAe (6.28899.6): text is already $V-normalized (the trimmed, non-empty lines joined by "\n").
export function ReceiptAnswer({ text }) {
  const intl = useIntl();
  const ref = useRef(null);
  const overflows = useOverflows(ref);
  return (
    <div ref={ref} tabIndex={overflows ? 0 : undefined} role={overflows ? "group" : undefined}
      aria-label={overflows ? intl.formatMessage({ defaultMessage: "Your answer", id: "1nJY2/q7B2" }) : undefined}
      className="max-h-[250px] overflow-y-auto whitespace-pre-wrap text-body text-secondary [overflow-wrap:anywhere] [unicode-bidi:plaintext]">
      <LineGroups>{text}</LineGroups>
    </div>
  );
}
