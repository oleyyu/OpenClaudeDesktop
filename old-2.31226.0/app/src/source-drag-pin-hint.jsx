// 0.3 → 0.1 port: the Pinned section's one-time drag-pin coachmark (0.3 source-drag-pin-hint.jsx, 3.6556.2 shared-22 aM:
// `o(j, {open, anchor: ze, side: inline-end, introDelay: .3, showClose: !0, children: [Hand icon, the hint]})`). A menu
// Pin asks for it (dragPinHintStore.maybeShowDragPinHint), a close or a drag pin marks it seen. Drawn with this
// generation's own CoachMark (source-coachmark.jsx, the same one the Files tree NUX uses), beside the Pinned heading.
import React, { useSyncExternalStore } from "react";
import { SourceCoachmark } from "./source-coachmark.jsx";
import { Icon } from "./icons";
import { dragPinHintStore, dragPinHintText } from "./drag-pin-hint-model.mjs";
import { t } from "../electron/i18n/index.mjs";
export { dragPinHintStore } from "./drag-pin-hint-model.mjs";

const isRtl = () => typeof document !== "undefined" && document.documentElement.dir === "rtl";

/** `anchor`: the element around the Pinned heading; `hidden`: the sidebar is not shown. */
export function DragPinHintCoachmark({ kind, anchor, hidden = false }) {
  const show = useSyncExternalStore(dragPinHintStore.subscribe, dragPinHintStore.getShown, dragPinHintStore.getShown);
  if (!show || hidden || !anchor) return null;
  const hint = dragPinHintText(kind, t);
  return <SourceCoachmark anchor={anchor} side={isRtl() ? "left" : "right"} align="start" introDelay={0.3} label={hint}
    className="drag-pin-hint" onClose={() => dragPinHintStore.markDragPinHintSeen()}>
    <div className="flex flex-row items-start gap-sm" style={{ minWidth: "13rem" }}>
      <Icon name="Hand" size={20} className="shrink-0" />
      <p style={{ margin: 0 }}>{hint}</p>
    </div>
  </SourceCoachmark>;
}
