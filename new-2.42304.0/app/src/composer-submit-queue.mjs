// 0.3 → 0.2 port (code lane): the composer's held submit as the 0.3 host decides it (ui-v3 src/composer-submit-queue.mjs,
// 3.6556.2 c227f4d5e wF; 2.42304.0 c227f4d5e OP has the same logic under other local names: `pt` the held submit, `Qt`
// its busy flag, `en` the drop, `gs` releaseQueuedSubmit). 0.2 already held a Home start behind the start-branch check
// (main.jsx heldStart {priority, key}, r4h-glue-decisions settleHeldStart over branch-picker-model heldStartStep). This
// module adds the two rules 0.2 lacked, as pure functions over that same held-start ref so main.jsx only wires them:
//
// 1. An edit drops the held submit: `Xt.current!==null&&Xt.current.text!==e&&en()`. The draft text is stamped on the
//    held start the first time it is looked at (the render that held it), and a later change drops it; the edited draft
//    stays unsent, as in the original.
// 2. A send in flight holds the next one: hs `if(Qe||Yt.current)…Xt.current={opts,text,targetKey:$e}),Qt(!0)`. While a
//    message send runs (`Yt` = main.jsx sendInFlight {text}), a submit of other text is held behind it (the Send shows
//    busy, `Is=Zt||it`) and goes out once the send is over; the same text again, or an empty / machine submit, is
//    refused. gs's own gate keeps the release waiting while the composer is disabled (`zt.current`) or a send is in
//    flight (`Yt.current`), and a failed send or text put back into the composer drops what was held (`en`).

import { heldStartStep } from "./branch-picker-model.mjs";

/** wF `Xt.current!==null&&Xt.current.text!==e&&en()` over a held entry: "none" (nothing held), "stamp" (the held start
 * has no text yet — host only), "keep" (same text) or "drop" (the text changed). */
export function heldTextStep({ held, text }) {
  if (!held) return "none";
  if (typeof held.text !== "string") return "stamp";
  return held.text === text ? "keep" : "drop";
}

/** Applies heldTextStep to the held-start ref: stamps the text, or drops the held start when the draft changed under
 * it. Returns the step (main.jsx re-renders the busy Send on "drop"). */
export function trackHeldStartText({ heldStart, text }) {
  const held = heldStart.current;
  const step = heldTextStep({ held, text: text ?? "" });
  if (step === "stamp") heldStart.current = { ...held, text: text ?? "" };
  else if (step === "drop") heldStart.current = null;
  return step;
}

/** `Zt`: a submit is held (the Send button shows its busy "Sending" state). */
export function heldSubmitQueued(heldStart) {
  return !!heldStart?.current;
}

/** gs (releaseQueuedSubmit): "none" (nothing held), "wait" (the key changed — the settle step drops it —, the composer is
 * disabled, or a send is in flight) or "release". */
export function releaseHeldSubmitStep({ held, key, disabled = false, inFlight = false }) {
  if (!held) return "none";
  if (held.targetKey !== key || disabled || inFlight) return "wait";
  return "release";
}

/** hs's in-flight branch over the host's send(): "send" (nothing in flight), "refuse" (the text in flight again, or an
 * empty / machine submit) or "hold" (other text while a send is in flight). */
export function inFlightSubmitStep({ inFlight, text, empty = false, machine = false }) {
  if (!inFlight) return "send";
  if (inFlight.text === text) return "refuse";
  return machine || empty ? "refuse" : "hold";
}

/** Applies inFlightSubmitStep at the top of send(): a hold is the host's held start {priority, key, text} (the text
 * already stamped, so an edit drops it) and a bump, which re-renders the busy Send and re-runs the settle effect that
 * releases it once the send in flight is over. Returns the step; send() goes on only on "send". */
export function holdSubmitWhileInFlight({ inFlight, priority, key, text, empty = false, heldStart, bumpHeldStart }) {
  const step = inFlightSubmitStep({ inFlight, text, empty });
  if (step === "hold") {
    heldStart.current = { priority, key, text };
    bumpHeldStart();
  }
  return step;
}

/** en (dropQueuedSubmit): a failed send, or text put back into the composer, drops what was held. Returns true when
 * something was held. */
export function dropHeldSubmit({ heldStart, bumpHeldStart }) {
  if (!heldStart?.current) return false;
  heldStart.current = null;
  bumpHeldStart();
  return true;
}

/** gs's gate over the held start: true when the settle step would release it (heldStartStep "release": key unchanged,
 * check settled, no dirty-tree dialog) but the composer is disabled or a send is in flight, so the release waits for the
 * next run of the settle effect. A drop is never held back. */
export function heldStartReleaseWaits({ heldStart, pending = false, key, branchSwitch = null, disabled = false, inFlight = false }) {
  const held = heldStart?.current;
  if (heldStartStep({ held, pending, key, dialog: !!branchSwitch }) !== "release") return false;
  return releaseHeldSubmitStep({ held: { targetKey: held.key }, key, disabled, inFlight }) === "wait";
}
