// panes-17 (6.28899.6 fix2): the 3.6556.2 yu render described below is history; ArchivedBannerContent now reproduces
// 6.28899.6 cc4128723#Ts (see the import note further down). The worktree-status / Discard wiring is unchanged.
// W14-code r2 css2-archived-note: an archived Code session shows 3.6556.2 c9543da06 yu (exported S; cc43287c9 imports it
// as Mu and draws `p(Mu, {sessionRef: Hn}, `${t}:archived`)` in place of the composer) instead of the host's
// "This session is archived." line above a disabled composer.
//
// yu renders c0b46114c _ (imported as uo) with `role: "note"`, `standsInForComposer: !0`, `actionsInline: !0`:
//   div {[B5 "data-composer-stand-in"]: "", className: Hf(C_(accent), T_, "text-body", "epitaxy-band-enter")}
//     > div Hf("flex min-w-0 flex-1 flex-wrap gap-x-sm gap-y-sm", "items-start")
//       > div "min-w-0 flex-[1_1_32ch]" > [span "text-primary" "This session is archived. Unarchive it to keep working
//         in this session." (2Xfm7IN5gs), span[role=status].sr-only "Unarchiving…" (jBQAwvukAZ) while pending]
//       > div "flex min-w-0 max-w-full shrink-0 flex-wrap items-start gap-x-sm gap-y-sm"
//         > y (lo) span "flex h-[1lh] shrink-0 items-center" > S {variant:"secondary", size:"sm", busy, className:"shrink-0"}
//           "Unarchive" (ftDYZo4V2C)
// W14-code r7 gen-final-7 review fix (E84 rule 2, D1): uo / lo are the generated c0b46114c _ / y themselves
// (generated/session-rail/band-frame.mjs BandFrame / BandActionCell, the one copy the inline bands read; C_ is
// session-rail-changes branch-row-classes bandAccentClassName, T_ session-rail band-frame-classes BAND_ROW_ALIGN_CLASS,
// B5 cowork-session-states'). The hand-copied BAND_ROW_CLASS / BAND_TOP_ALIGNED_CLASS / ARCHIVED_BANNER_CLASS are gone.
// W14-code r6 git css6-archived-discard: yu's kept-worktree sentence and ghost "Discard changes" (yxguVqGJ5K). The
// official reads keptDirtyWorktree / folderTrees from the session metadata (_r(t, gu), vu); the host's worktrees live in
// the main process, so the banner asks worktree-status for the session's own worktree (main.cjs answers archived
// sessions too) and shows the sentence while it still has uncommitted changes (the archive kept it: main.jsx
// lateArchiveWorktree "kept-dirty"). Discard follows shared-46 Mo: the "discard" confirm (jD ask "always" → the worktree
// queue dialog, shared-46 WD copy), then the removal (main.cjs worktree-remove); "busy" (another session works there)
// and a failure raise the official toasts, and the status is read again (Po / not_kept invalidate).
import React, { useEffect, useState } from "react";
// The buttons are the 4.16336.0 cds-core Button (Xu) through the semantic facade (6's `T` in cc4128723).
import { CdsButton, cdsClassNames } from "./cds-core.mjs";
// panes-17 (claude-6.28899.6-1to1-20261130 fix2, FIDELITY POLICY 3: ported with citation). 6.28899.6 no longer draws the
// archived Code session through a BandFrame: cc4128723-pipkrHIE.js#Ts renders `s(ma, {action: M, below: F, children: [I,
// L]})`, ma = c5b2ed0bc-BDhSb2BE.js#p, which is #f `{live: !1, role: "note", standsInForComposer: !0}` (a div
// `data-composer-stand-in` role=note, className `r("w-full", "epitaxy-band-enter", "rounded-composer")`) around
// shared-6-Bi6NjF-Q.js#Zb (exported Fc): `span {aria-atomic: "true"}` holding the words, then shared-26#rw (imported as Ec)
// `{icon: null, action, children: [span, below]}`. shared-26#rw is byte-for-byte 4.16336.0 shared-26#uH, generated here as
// composer-notices-v4 ChatComposerBand; the CdsBanner inside it stays the 4.16336.0 cds-core one (6's shared-frame#PO
// Banner is not in the 4.16 publicNames).
import { ChatComposerBand } from "./generated/composer-notices-v4/index.mjs";
// c5b2ed0bc#f's "epitaxy-band-enter" is the c0b46114c `f` the other bands read (R4DC-03: no literal here).
import { BAND_ENTER_CLASS } from "./generated/session-rail-changes/band-enter.mjs";
import { worktreeProbe } from "./worktree-dispose-model.mjs";
import { getLocale, t } from "../electron/i18n/index.mjs";

// shared-46 bD (c9543da06 Re): a worktree folder's display name, its last path segment.
const folderName = (folder) => String(folder).split(/[\\/]/).filter(Boolean).pop() ?? String(folder);
// c9543da06 yu `b`: the kept-worktree sentence after the archived line (one worktree, or the folders' list).
export function keptWorktreeSentence(folders = []) {
  if (folders.length > 1) {
    // yu: `n.formatList(e.map(Re), {type: "conjunction"})` in the app locale.
    const list = new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(folders.map(folderName));
    return t("Worktrees for {folders} still have uncommitted changes on disk.", { folders: list });
  }
  return folders.length === 1 ? t("Its worktree still has uncommitted changes on disk.") : null;
}

/** shared-46 Mo onSuccess / onError: the toast copy for a worktree-remove answer (null: removed). */
export function discardOutcomeMessage(result) {
  if (result?.inUse) return t("Couldn’t discard changes because the worktree is in use. Try again shortly.");
  return result?.removed ? null : t("Couldn’t discard changes. Try again.");
}

/**
 * shared-46 Mo `_` over the host: read the worktree again (a clean or gone worktree is Mo's not_kept: just refresh), ask
 * the "discard" confirm (jD), then remove the worktree. Resolves "kept" (nothing done), "cancelled", "discarded" or
 * "failed"; onConfirmed() marks the removal under way, onError(message) raises the toast.
 */
export async function discardKeptWorktree({ sessionId, call, confirmDiscard, fallback = null, onConfirmed, onError }) {
  const fresh = await Promise.resolve().then(() => call("worktree-status", { threadId: sessionId })).catch(() => null);
  const probe = worktreeProbe(fresh);
  if (probe.status === "none" || probe.status === "clean") return "kept";
  const worktree = fresh?.worktree ?? fallback;
  if (!worktree || !(await confirmDiscard({ action: "discard", status: fresh ?? { worktree, unknown: true } }))) return "cancelled";
  onConfirmed?.();
  try {
    const message = discardOutcomeMessage(await call("worktree-remove", { worktree }));
    if (!message) return "discarded";
    onError?.(message);
  } catch {
    onError?.(t("Couldn’t discard changes. Try again."));
  }
  return "failed";
}

/**
 * sessionId / call: the archived session and the host bridge (worktree-status, worktree-remove). confirmDiscard(entry)
 * asks the worktree queue's "Discard uncommitted changes?" confirm and resolves whether it was accepted; onDiscardError
 * raises a toast.
 */
export function SourceArchivedBanner({ onUnarchive, sessionId, call, confirmDiscard, onDiscardError }) {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState(null), [reads, setReads] = useState(0);
  const [confirming, setConfirming] = useState(false), [discarding, setDiscarding] = useState(false);
  useEffect(() => {
    if (!sessionId || !call) return undefined;
    let live = true;
    Promise.resolve().then(() => call("worktree-status", { threadId: sessionId }))
      .then((answer) => { if (live) setStatus(answer ?? null); }, () => { if (live) setStatus(null); });
    return () => { live = false; };
  }, [sessionId, call, reads]);
  const kept = worktreeProbe(status);
  const folders = kept.status === "dirty" ? [status.worktree] : [];
  const unarchive = () => {
    if (pending || !onUnarchive) return;
    setPending(true);
    Promise.resolve().then(onUnarchive).catch(() => {}).finally(() => setPending(false));
  };
  const discard = () => {
    if (confirming || discarding || !folders.length || !confirmDiscard) return;
    setConfirming(true);
    discardKeptWorktree({ sessionId, call, confirmDiscard, fallback: folders[0], onError: onDiscardError,
      onConfirmed: () => { setConfirming(false); setDiscarding(true); } })
      .catch(() => {})
      .finally(() => { setConfirming(false); setDiscarding(false); setReads((count) => count + 1); });
  };
  return <ArchivedBannerContent folders={folders} pending={pending} confirming={confirming} discarding={discarding}
    onUnarchive={unarchive} onDiscard={confirmDiscard ? discard : undefined} />;
}

/** 6.28899.6 cc4128723#Ts's render (c5b2ed0bc#p > shared-6#Zb > shared-26#rw): Unarchive and the ghost Discard changes. */
export function ArchivedBannerContent({ folders = [], pending = false, confirming = false, discarding = false, onUnarchive, onDiscard }) {
  const sentence = keptWorktreeSentence(folders);
  // Ts: A = `T {variant: "secondary", onClick: w, busy: l, disabled: f}` "Unarchive" (ftDYZo4V2C), j = (x) `T {variant:
  // "ghost", onClick: D, busy: f, disabled: l || d}` "Discard changes" (BB9rKMr46d); M = Fragment [A, j]. 6's Button has no
  // size here (the 3.6556.2 yu cells' size sm / shrink-0 are gone).
  const action = <>
    <CdsButton variant="secondary" onClick={onUnarchive} busy={pending} disabled={discarding}>{t("Unarchive")}</CdsButton>
    {folders.length > 0 && onDiscard
      ? <CdsButton variant="ghost" onClick={onDiscard} busy={discarding} disabled={pending || confirming}>{t("Discard changes")}</CdsButton>
      : null}
  </>;
  // Ts F (`below`): the sr-only statuses, N "Unarchiving…" (jBQAwvukAZ) and P "Discarding changes…" (U4ZVpKZ0tn; the host's
  // worktrees are local, so never the remote "Connecting…").
  const below = <>
    {pending && <span role="status" className="sr-only">{t("Unarchiving…")}</span>}
    {discarding && <span role="status" className="sr-only">{t("Discarding changes…")}</span>}
  </>;
  // c5b2ed0bc#f with live false: no Ic provider value, so Zb's span carries only aria-atomic.
  // panes-17a: 6.28899.6 c5b2ed0bc#p `c = s === void 0 ? null : s` hands Zb (shared-6) -> rw (shared-26) an icon of null when
  // the caller passes none, and the Banner (shared-frame PO) draws the icon cell only for `r !== null`: no icon. The 4.16
  // band (uH) passes icon through as given, so undefined would draw the neutral default icon cell; null here.
  return (
    <div data-composer-stand-in="" role="note" className={cdsClassNames("w-full", BAND_ENTER_CLASS, "rounded-composer")}>
      <ChatComposerBand action={action} icon={null}>
        {/* Ts I "This session is archived." (7pk7KaKsvl) and L, the kept-worktree sentence after a space. */}
        <span aria-atomic="true">{t("This session is archived.")}{sentence ? <>{" "}{sentence}</> : null}</span>
        {below}
      </ChatComposerBand>
    </div>
  );
}
