// Host adapters of the 4.16336.0 chat-knowledge graph (scripts/extract-chat-knowledge-v4.mjs, account2 batch 6 region
// chat-knowledge). Each export answers one original declaration the extractor names (HOST_ADAPTERS: features and a raw
// declaration sha256 pin the original); the extractor checks this module exports exactly those names.
// Where the official contract is unchanged from 3.6556.2, the 3.6556.2 host adapter is re-exported (the page that renders
// a part still provides ChatMemoryHostContext / ChatKnowledgeHostContext from src/source-chat-knowledge-adapters.jsx).

// react-intl, errors and GrowthBook flags: the routines-shared host services (vendor-intl q / Gt, shared-62 rP,
// shared-25 ko; useFeatureIsOn answers off, so cf2f34ee4 di's nebula_drift_enabled MCP sources stay hidden).
export { useIntl, FormattedMessage, useFeatureIsOn } from "./source-routines-shared-adapters.jsx";
import { useContext, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { useIntl, FormattedMessage, useErrors as useHostErrors } from "./source-routines-shared-adapters.jsx";
import { CdsBanner, CdsButton, CdsConfirmationDialog, CdsDialog, CdsField, CdsFieldLabel, CdsTextArea, CdsTextInput } from "./cds-core.mjs";
import { announcePolite } from "./source-live-announcer.jsx";
import { swallowHeldEnter } from "./source-row-menu-6.jsx";
import { ChatKnowledgeHostContext } from "./source-chat-knowledge-adapters.jsx";

// cffc9ea71 C's memory services (c274117ff _, shared-212 Oz / Rz, c89efce1a Mu) and cf2f34ee4 oi / di's local project
// services (shared-212 GQ / RW, shared-183 nN / ZM / rw, cf2f34ee4 hi, shared-36 Mb, shared-4 QI / JI / _L / KI / mL / qI)
// and shared-36 U_'s tile route (shared-62 KM): the 3.6556.2 contracts, unchanged in 4.16336.0.
export {
  useChatMemoryAvailable, useChatMemoryQuery, useUpdateChatMemoryControls, ChatMemoryMarkdown,
  useCreateKnowledgeText, useKnowledgeProject, useKnowledgeGithubAvailable, useKnowledgeGithubAuth, useKnowledgeMcpServers,
  KnowledgeMcpSourceItems, KnowledgeGithubSyncModal, useKnowledgeTokens, useKnowledgeCapacity, useKnowledgeFileUpload,
  useKnowledgeSearchRollout, useKnowledgeSearchThreshold, useKnowledgeSearchActive, knowledgeTileAppRoute,
} from "./source-chat-knowledge-adapters.jsx";

// cf2f34ee4 $r (3.6556.2 cf2f34ee4 ur): the starter-project tooltip; a local project is never the example project.
export { ExampleProjectTooltip } from "./source-project-v3-adapters.jsx";

// shared-212 cB / sB (4.16336.0 only, read by cffc9ea71 T, the memory edits view): GrowthBook dynamic config
// claudeai_saffron_frontend max_control_chars / max_num_controls. No GrowthBook here, so the read answers the official
// default the call passes (`Er("claudeai_saffron_frontend", "max_control_chars", 100, Qr)`, `…"max_num_controls", 10…`).
export function useMemoryMaxControlChars() {
  return 100;
}
export function useMemoryMaxControls() {
  return 10;
}

// library-pages r4-03. c618e4d0c x (the knowledge selection toolbar) reads the claude.ai "move to project" services for
// its Projects button, which it draws only with handleMoveToProject (c52b32660 Te passes none): shared-212 zU (the
// projects entitlement) and shared-8 FA (the move feature) answer off; the lazy MoveToProjectModal handle (c618e4d0c g)
// is absent, so shared-123 v$'s preload props are empty.
export function useProjectsEntitlement() {
  return false;
}
export function useMoveToProjectAvailable() {
  return false;
}
export const moveToProjectModalHandle = null;
export function useLazyModalPreloadProps() {
  return {};
}

// library-fix2 Q8. shared-153 Hw (read by shared-153 rt, c52b32660 Y's file-type read): a file name's lower-case extension.
// files-changes-v4 cuts Hw without exporting it (its manifest is pinned by fourteen graphs), so it is answered here.
export function fileExtension(e) {
  const t = e.lastIndexOf(".");
  return t < 0 ? "" : e.slice(t + 1).toLowerCase();
}

// library-fix2 Q8. c9260427e P (c52b32660 Y's `pe`, in "h-[70vh] overflow-hidden rounded border bg-surface-0"): the project
// doc's text through claude.ai's doc query (`content` when the list carried it, else shared-212 li), drawn by cb5bb65ab's
// viewer with P's "Failed to load file." (162xXtnzCw) when the read fails. Here the section's host (ChatKnowledgeHostContext,
// source-project-knowledge.jsx) reads the text through local-projects knowledge-read and draws it with the host file
// viewer: `viewing` "normal" is the rendered preview, "raw" the source (Y's c90ba2a6f toggle).
export function KnowledgeDocPreview({ doc, viewing, fileName }) {
  const host = useContext(ChatKnowledgeHostContext);
  const intl = useIntl();
  const [state, setState] = useState({ uuid: null, content: undefined, failed: false });
  const inline = typeof doc?.content === "string" && doc.content.length > 0 ? doc.content : undefined;
  useEffect(() => {
    if (inline !== undefined || !doc?.uuid) return undefined;
    let active = true;
    setState({ uuid: doc.uuid, content: undefined, failed: false });
    Promise.resolve(host?.readFile?.(doc.uuid)).then(result => {
      if (active) setState(typeof result?.content === "string" ? { uuid: doc.uuid, content: result.content, failed: false } : { uuid: doc.uuid, content: undefined, failed: true });
    }, () => { if (active) setState({ uuid: doc.uuid, content: undefined, failed: true }); });
    return () => { active = false; };
  }, [host, doc?.uuid, inline]);
  const content = inline ?? (state.uuid === doc?.uuid ? state.content : undefined);
  if (content === undefined && state.failed && state.uuid === doc?.uuid)
    return <div role="alert" className="flex h-full items-center justify-center p-4 text-body text-secondary">
      {intl.formatMessage({ defaultMessage: "Failed to load file.", id: "162xXtnzCw" })}</div>;
  if (content === undefined) return <div className="h-full" aria-busy="true" />;
  return host?.renderDoc?.({ fileName: fileName ?? doc.file_name, content, viewing }) ?? null;
}

// shared-62 rP (useErrors): the routines-shared host errors (addError / addSuccess / …, src/source-routines-shared-adapters.jsx),
// plus `announce` (library-13b / library-22, claude-6.28899.6-1to1-20261130): 6.28899.6 cdeaafbfc-C3V2Bw1l.js#Ra says "File
// added to project" through Fe = shared-206-DmJmFrn0.js#_x (exported Dh, key "project-upload"), the polite live region, not a
// visible toast. The 4.16336.0 closure has no binding for _x, so the announcer (src/source-live-announcer.jsx, the host's
// port of that live region) rides on this adapter; the rewritten oi reads it beside addError.
export function useErrors() {
  const errors = useHostErrors();
  return useMemo(() => ({ ...errors, announce: message => announcePolite(message) }), [errors]);
}

// ── library-21 (claude-6.28899.6-1to1-20261130; port with citation, FIDELITY POLICY 3): cf2f34ee4 vi, the "Add text content"
// dialog, answered by a port of 6.28899.6 cdeaafbfc-C3V2Bw1l.js#Za + #Qa (cds-core stays 4.16336.0, which has none of
// 6.28899.6's discard / saving pieces; the 4.16336.0 vi / yi had no discard confirmation, busy state or error banner).
// The rewritten oi (scripts/extract-chat-knowledge-v4.mjs REWRITES_6, from 6.28899.6 #Ra) passes isSaving, saveError and
// finalFocus. Not ported: Za's leave guard (c52090f7d#t, a TanStack router blocker; the host router has no blocker) and
// Ra's stale-generation check (W() / z(i)).
const EMPTY_DRAFT = { title: "", content: "" }; // #Ya
const draftDirty = ({ title, content }) => title.trim() !== "" || content.trim() !== ""; // #Xa
const ownerWindow = node => node?.ownerDocument?.defaultView ?? window;
// 6.28899.6 shared-41-CFsocOl8.js#Wl (fn): swallow the auto-repeat of a key still held from the press that acted, until
// it is released or another key is pressed.
function swallowKeyRepeat(key, target) {
  const onDown = event => { if (event.key === key && event.repeat) { event.preventDefault(); event.stopPropagation(); } else stop(); };
  const onUp = event => { if (event.key === key) stop(); };
  const stop = () => { target.removeEventListener("keydown", onDown, true); target.removeEventListener("keyup", onUp, true); };
  target.addEventListener("keydown", onDown, true); target.addEventListener("keyup", onUp, true);
}
// cdeaafbfc#hi: remember the field that last had focus; keepFocus puts focus back there (else on the title) when it fell
// to <body> (shared-19-CxubpVir.js#oz).
function useKeepFocus(titleRef) {
  const last = useRef(null);
  return useMemo(() => ({
    onFocus: event => { last.current = new WeakRef(event.target); },
    keepFocus: () => {
      const node = last.current?.deref();
      const target = node?.isConnected === true ? node : titleRef.current;
      if (target && target.ownerDocument.activeElement === target.ownerDocument.body) target.focus();
    },
  }), [titleRef]);
}
// cdeaafbfc#mi: focus the target 100 ms after the dialog opens.
function useFocusWhenOpen(shouldFocus, target, delayMs = 100) {
  useEffect(() => {
    if (!shouldFocus || !target) return undefined;
    const timer = setTimeout(() => { target.current?.focus(); }, delayMs);
    return () => clearTimeout(timer);
  }, [shouldFocus, target, delayMs]);
}
// shared-73-DfCPGdCT.js#th (Ee) in mode "latest": while `when` holds pass the live values through, else keep the last
// ones seen while it held (the closing dialog keeps its text).
function useHeldLatest(value, when) {
  const held = useRef(value);
  if (when) held.current = value;
  return when ? value : held.current;
}
const useDraft = draft => useSyncExternalStore(draft.subscribe, draft.getState, draft.getState);

// 6.28899.6 cdeaafbfc#Qa: the form.
function AddTextContentForm({ draft, isOpen, isSaving, saveError, titleRef, onFocus, onCancel, onSave }) {
  const intl = useIntl();
  const { title, content } = useDraft(draft);
  const held = useHeldLatest({ title, content, saveError }, isOpen);
  const [, bump] = useReducer(count => count + 1, 0);
  const submitRef = useRef(null);
  useEffect(() => { if (saveError !== null) submitRef.current?.scrollIntoView({ block: "nearest" }); }, [saveError]);
  const patch = next => { if (isOpen) { draft.setState(next); bump(); } };
  const submit = event => {
    event.preventDefault();
    if (isSaving || title.trim() === "" || content.trim() === "") return;
    swallowKeyRepeat("Enter", ownerWindow(event.currentTarget));
    onSave({ title: title.replace(/\p{Cc}/gu, " ").trim(), content });
  };
  const required = node => node.setCustomValidity(node.value !== "" && node.value.trim() === ""
    ? intl.formatMessage({ defaultMessage: "This field is required.", id: "6B5JtuWEoY" }) : "");
  const onTitle = event => {
    required(event.target);
    if (Array.from(event.target.value.trim()).length > 255)
      event.target.setCustomValidity(intl.formatMessage({ defaultMessage: "Must be at most {max} characters.", id: "oVARYXBJid" }, { max: 255 }));
    patch({ title: event.target.value });
  };
  const onContent = event => { required(event.target); patch({ content: event.target.value }); };
  return <form onSubmit={submit}>
    <CdsField validationMode="onSubmit" className="mb-2">
      <CdsFieldLabel><FormattedMessage defaultMessage="Title" id="9a9+wwWy4u" /></CdsFieldLabel>
      {/* web-live-482626c0a9 cfe1b8ada-CTxbi8M9.js#Jn: title input carries autoFocus */}
      <CdsTextInput ref={titleRef} autoFocus placeholder={intl.formatMessage({ defaultMessage: "Name your content", id: "MirIhXdmV+" })} size="lg"
        value={held.title} readOnly={isSaving} onFocus={onFocus} onChange={onTitle} required />
    </CdsField>
    <CdsField validationMode="onSubmit">
      <CdsFieldLabel><FormattedMessage defaultMessage="Content" id="OUJrcdFssd" /></CdsFieldLabel>
      {/* web-live-482626c0a9 cfe1b8ada-CTxbi8M9.js#Jn: textarea uses max-h-[50dvh] */}
      <CdsTextArea placeholder={intl.formatMessage({ defaultMessage: "Type or paste in content...", id: "3cbXrVBYVm" })} rows={12} autosize
        value={held.content} readOnly={isSaving} onFocus={onFocus} onChange={onContent} required className="max-h-[50dvh] overflow-y-auto" />
    </CdsField>
    {held.saveError !== null && <CdsBanner role="alert" variant="danger" className="mt-3">{held.saveError}</CdsBanner>}
    <CdsDialog.Footer>
      <CdsButton variant="secondary" onClick={onCancel}><FormattedMessage defaultMessage="Cancel" id="47FYwba+bI" /></CdsButton>
      {/* web-live-482626c0a9 cfe1b8ada-CTxbi8M9.js#Jn: submit button adds busyLabel "Uploading..." */}
      <CdsButton ref={submitRef} type="submit" variant="primary" busy={isSaving} busyLabel={intl.formatMessage({ defaultMessage: "Uploading...", id: "JEsxDw" })}><FormattedMessage defaultMessage="Add Content" id="sl4oDC5LIS" /></CdsButton>
    </CdsDialog.Footer>
  </form>;
}

// 6.28899.6 cdeaafbfc#Za: Esc / the backdrop / Cancel on a draft with text opens shared-8-DsNRSgHE.js#jk ("Discard unsaved
// changes?" / "Your changes haven’t been saved and will be lost.", Discard danger, Keep editing, initial focus Cancel,
// closeOnConfirm); an empty draft just closes. Discarding resets the draft (#Ya) and closes; Keep editing swallows the
// held Enter (shared-frame Co) and keeps focus in the form.
export function AddTextContentDialog({ isOpen, isSaving = false, saveError = null, onClose, draft, onSave, finalFocus }) {
  const intl = useIntl();
  const titleRef = useRef(null);
  const { onFocus, keepFocus } = useKeepFocus(titleRef);
  const [confirming, setConfirming] = useState(false);
  if (!isOpen && confirming) setConfirming(false);
  useFocusWhenOpen(isOpen, titleRef);
  const discard = () => { draft.setState(EMPTY_DRAFT); onClose(); };
  const cancel = () => {
    const win = ownerWindow(titleRef.current);
    swallowKeyRepeat("Escape", win); swallowKeyRepeat("Enter", win);
    if (!draftDirty(draft.getState())) { discard(); return; }
    keepFocus(); setConfirming(true);
  };
  const onConfirmOpenChange = open => { if (!open) swallowHeldEnter(ownerWindow(titleRef.current).document); setConfirming(open); };
  // web-live-482626c0a9 cfe1b8ada-CTxbi8M9.js#Qn: Add text dialog marks data-zone-exempt="opened-by-a-press"
  return <CdsDialog.Root open={isOpen} data-zone-exempt="opened-by-a-press" onOpenChange={open => { if (!open) cancel(); }}>
    <CdsDialog.Popup size="lg" finalFocus={finalFocus}>
      <CdsDialog.Header><FormattedMessage defaultMessage="Add text content" id="wgxHbQ7D69" /></CdsDialog.Header>
      <AddTextContentForm draft={draft} isOpen={isOpen} isSaving={isSaving} saveError={saveError} titleRef={titleRef} onFocus={onFocus} onCancel={cancel} onSave={onSave} />
      <CdsConfirmationDialog open={confirming} onOpenChange={onConfirmOpenChange} onConfirm={discard} closeOnConfirm confirmVariant="danger" initialFocus="cancel"
        title={intl.formatMessage({ defaultMessage: "Discard unsaved changes?", id: "/QXeK7VsCe" })}
        description={intl.formatMessage({ defaultMessage: "Your changes haven\u2019t been saved and will be lost.", id: "hg79BA3yru" })}
        confirmLabel={intl.formatMessage({ defaultMessage: "Discard", id: "nmpevlUATU" })}
        cancelLabel={intl.formatMessage({ defaultMessage: "Keep editing", id: "nZCHBxEAlK" })} />
    </CdsDialog.Popup>
  </CdsDialog.Root>;
}
