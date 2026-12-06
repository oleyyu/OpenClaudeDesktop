// port-v01 (0.3 → 0.1, code lane): the composer's held submit as the 0.3 host decides it (ui-v3
// src/composer-submit-queue.mjs, 3.6556.2 c227f4d5e wF: `Xt` the held submit, `Qt` its busy flag, `en` the drop, `gs`
// releaseQueuedSubmit, `Yt` the send in flight). 0.1 had no held submit at all: a submit while a message send was still
// in flight was dropped (send() returned on `sending`). The two 0.3 rules, as pure functions over a held-submit ref
// ({priority, text} | null) and the send in flight ({text} | null), so main.jsx only wires them:
//
// 1. A send in flight holds the next one: hs `if(Qe||Yt.current)…Xt.current={opts,text,targetKey:$e}),Qt(!0)`. While a
//    message send runs, a submit of other text is held behind it (the Send shows busy) and goes out once the send is
//    over; the same text again, or an empty submit, is refused. gs keeps the release waiting while the composer is
//    disabled (`zt.current`: disconnected or loading here) or a send is still in flight.
// 2. An edit drops the held submit: `Xt.current!==null&&Xt.current.text!==e&&en()`. The edited draft stays unsent. A
//    failed send, or text put back into the composer (a refused message's Discard), drops what was held (`en`).

/** wF `Xt.current.text!==e`: "none" (nothing held), "keep" (same text) or "drop" (the draft changed under it). */
export function heldTextStep({ held, text }) {
  if (!held) return "none";
  return held.text === (text ?? "") ? "keep" : "drop";
}

/** Applies heldTextStep to the ref: an edit drops the held submit. Returns the step (main.jsx re-renders on "drop"). */
export function trackHeldSubmitText({ heldSubmit, text }) {
  const step = heldTextStep({ held: heldSubmit.current, text });
  if (step === "drop") heldSubmit.current = null;
  return step;
}

/** `Zt`: a submit is held (the Send button shows its busy "Sending" state). */
export function heldSubmitQueued(heldSubmit) {
  return !!heldSubmit?.current;
}

/** hs's in-flight branch: "send" (nothing in flight), "refuse" (the text in flight again, or an empty / machine
 * submit) or "hold" (other text while a send is in flight). */
export function inFlightSubmitStep({ inFlight, text, empty = false, machine = false }) {
  if (!inFlight) return "send";
  if (inFlight.text === text) return "refuse";
  return machine || empty ? "refuse" : "hold";
}

/** Applies inFlightSubmitStep at the top of send(): a hold stores {priority, text} and bumps, which re-renders the busy
 * Send and re-runs the release effect. Returns the step; send() goes on only on "send". */
export function holdSubmitWhileInFlight({ inFlight, priority, text, empty = false, heldSubmit, bump }) {
  const step = inFlightSubmitStep({ inFlight, text, empty });
  if (step === "hold") {
    heldSubmit.current = { priority, text };
    bump();
  }
  return step;
}

/** gs: "none" (nothing held), "drop" (the draft no longer reads the held text), "wait" (the composer is disabled or a
 * send is still in flight) or "release". */
export function releaseHeldSubmitStep({ held, text, disabled = false, inFlight = false }) {
  if (!held) return "none";
  if (held.text !== (text ?? "")) return "drop";
  if (disabled || inFlight) return "wait";
  return "release";
}

/** Applies releaseHeldSubmitStep: on "release" the held submit leaves the ref and `release(held)` sends it; on "drop" it
 * is forgotten. Returns the step. */
export function settleHeldSubmit({ heldSubmit, text, disabled = false, inFlight = false, release, bump }) {
  const held = heldSubmit.current;
  const step = releaseHeldSubmitStep({ held, text, disabled, inFlight });
  if (step === "release" || step === "drop") {
    heldSubmit.current = null;
    bump?.();
    if (step === "release") release(held);
  }
  return step;
}

/** en (dropQueuedSubmit): a failed send, or text put back into the composer, drops what was held. Returns true when
 * something was held. */
export function dropHeldSubmit({ heldSubmit, bump }) {
  if (!heldSubmit?.current) return false;
  heldSubmit.current = null;
  bump?.();
  return true;
}
