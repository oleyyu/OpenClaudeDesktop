// Files the agent hands over (the DeepSeek core's `present` tool, deliverables/presented; the official
// client/ui-deliverables cards): one card per file, Open in its default app and Show in Finder (scoped to the
// session's folder by main.cjs open-tool-file / reveal-tool-file).
import React, { useContext, useMemo, useState } from "react";
import { TranscriptToolScope } from "./transcript-tool-scope.mjs";
import { ArtifactBlock, transcriptStaysPutAttribute, useTranscriptLayoutName } from "./generated/chat-artifact-card-v4/index.mjs";
import { fileActionLabel, fileCardStackClassName, fileKindLabels, fileKind, fileDisplayName, FileTypeSeparator } from "./generated/cowork-timeline-v4/index.mjs";
import { useIntl } from "./source-cowork-timeline-v4-adapters.jsx";
import { CdsTooltipProvider } from "./cds-core.mjs";
import { Icon } from "./icons";
// W14-code r7 R7DC-02 / css7-deliverables-settings-button: the CDS Button (shared-frame Uu, official Eu) straight from the
// shared-frame file (E41), in place of the host settings-button copy.
// host-wiring code-a: the file cards' own Buttons are the 4.16336.0 cds-core Button (semantic facade).
import { CdsButton } from "./cds-core.mjs";
import { fileKindIcon } from "./file-kind-icon.mjs";
import "./source-deliverables.css";
import { t } from "../electron/i18n/index.mjs";
import { pathBasename } from "./host-path-model.mjs";
import { revealFileLabel } from "./file-manager-labels.mjs";
import { itemDeliverables } from "./deliverable-records.mjs";
export { itemDeliverables } from "./deliverable-records.mjs";

const baseName = (file) => pathBasename(String(file ?? "")) || String(file ?? "");
// cowork-r2-05 (6.28899.6 shared-9-BGHwpAny.js#ZD): split stem + extension so extension stays un-truncated.
function splitFileNameExt(name) {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1 || name.length - dot > 17) return [name, ""];
  return [name.slice(0, dot), name.slice(dot)];
}
function TruncatedFileName({ name }) {
  const [stem, ext] = splitFileNameExt(name);
  return (
    <span className="inline-flex max-w-full align-bottom">
      <span dir="ltr" className="min-w-0 shrink-[100000] truncate">{stem}</span>
      {ext ? <span className="shrink-0 whitespace-pre">{ext}</span> : null}
    </span>
  );
}


// cowork-r4-10 (U-ALL-FIX-1126 Q10, fix2 — the closest safe variant while cc1aae219 VG / MR stay out of reach, see
// generated/cowork-timeline-v4 provenance.hostBoundaries): the official delivered-files stack, drawn from its own slices.
//   MR  `_("div",{…xe,"data-testid":"file-card-stack",className:kR(rd(),p),children:[u,we,Te,Ee]})`, one IR per file:
//   IR  `m("div",{[xu]:"",children:m(g_,…)})` → pR → hR → `m(ug,{icon:tt?.icon??m($e,{className:"text-muted-as-secondary"}),
//       glyph,fileExt,properties:{id:t.path,title:ut},titleIsFileName:dt,openTestId:"file-card-open",blockTestId:"file-card-block",
//       displayType:[et, et&&ft&&m(bg,{}), ft],actions:m(ge,{children:an}),onOpenArtifact:r})` with
//       `an = _("div",{className:"flex min-w-0 items-center justify-center gap-2 shrink-0",children:[…, tn, …]})`.
//   ug = shared-38 qa (chat-artifact-card-v4 ArtifactBlock), $e / et = ER()[Dg(name)], Dg = shared-9 mT, Mg = shared-9 fT,
//   bg = shared-38 Wa, ge = CdsTooltipProvider; the group's name is MH("present") ("Sharing files" / "Shared files", the
//   copy of the present_files row HG draws above the cards).
// Host boundary: a local session's tn is the desktop's OpenActions (c86bf9d9f xi, the open-in-app / reveal menu over the
// desktop file graph); here it is the host Open (default app, main open-tool-file) and Show in Finder (reveal-tool-file)
// buttons in that slot, and the card itself opens the file the same way (official: the file preview).
const NO_ACTION = undefined;
function DeliveredFileCard({ file, actions, onOpen }) {
  const kinds = useMemo(() => fileKindLabels(), []);
  const name = baseName(file.path);
  const kind = fileKind(name);
  const { displayName, displayExt } = fileDisplayName(name, kind);
  const { IconComponent, label } = (kind && kinds[kind]) || { IconComponent: kinds.doc.IconComponent, label: null };
  const title = displayName || name;
  const icon = useMemo(() => <IconComponent className="text-muted-as-secondary" />, [IconComponent]);
  const properties = useMemo(() => ({ id: file.path, title }), [file.path, title]);
  const displayType = <>{label}{label && displayExt && <FileTypeSeparator />}{displayExt}</>;
  return <div {...{ [transcriptStaysPutAttribute]: "" }} data-deliverable={file.path}>
    <ArtifactBlock icon={icon} fileExt={displayExt} properties={properties} titleIsFileName={!displayName} isStreaming={false}
      openTestId="file-card-open" blockTestId="file-card-block" className="" displayType={displayType}
      actions={actions ? <CdsTooltipProvider><div className="flex min-w-0 items-center justify-center gap-2 shrink-0">{actions}</div></CdsTooltipProvider> : NO_ACTION}
      onOpenArtifact={onOpen} />
  </div>;
}

// The Code renderer (SourceCodeTranscript, CodeToolExtras after the 2.42304.0-lineage Code rows) keeps the host card: Q10 is
// the Cowork / Chat turn (cc1aae219). Its transcript scope is the one provider that hands rows renderAttachedFiles.
const inCodeRenderer = scope => typeof scope?.renderAttachedFiles === "function";
export function SourceDeliverables(props) {
  return inCodeRenderer(useContext(TranscriptToolScope)) ? <HostDeliverables {...props} /> : <SharedFiles {...props} />;
}
function HostDeliverables({ item, sessionKey, failed = false }) {
  const files = itemDeliverables(item) ?? [];
  const [error, setError] = useState("");
  const act = (operation, path) => {
    setError("");
    Promise.resolve(window.desktop?.call?.(operation, { sessionId: sessionKey, path })).catch((reason) => setError(reason?.message || String(reason)));
  };
  return <div className="source-message sdl-root" data-transcript-item-id={item.id} data-deliverables="" role="group" aria-label={t("Files from this turn")}>
    {files.map((file) => <div key={file.path} className="sdl-card" data-deliverable={file.path}>
      <span className="sdl-icon" aria-hidden="true"><Icon name={fileKindIcon(file.path)} size={20} /></span>
      <span className="sdl-copy">
        <span className="sdl-name" title={file.path}><TruncatedFileName name={baseName(file.path)} /></span>
        <span className="sdl-description">{file.description || file.path}</span>
      </span>
      {!failed && sessionKey && <span className="sdl-actions">
        <CdsButton size="sm" variant="secondary" onClick={() => act("open-tool-file", file.path)}>{t("Open")}</CdsButton>
        <CdsButton size="sm" variant="ghost" icon="Folder" iconOnly aria-label={revealFileLabel(baseName(file.path))}
          onClick={() => act("reveal-tool-file", file.path)} />
      </span>}
    </div>)}
    {error && <p role="alert" className="sdl-error">{error}</p>}
  </div>;
}
function SharedFiles({ item, sessionKey, failed = false }) {
  const files = itemDeliverables(item) ?? [];
  const intl = useIntl();
  const layout = useTranscriptLayoutName();
  const [error, setError] = useState("");
  const act = (operation, path) => {
    setError("");
    Promise.resolve(window.desktop?.call?.(operation, { sessionId: sessionKey, path })).catch((reason) => setError(reason?.message || String(reason)));
  };
  const live = !failed && !!sessionKey;
  return <div className={fileCardStackClassName(layout, false)} data-testid="file-card-stack" data-transcript-item-id={item.id} data-deliverables=""
    role="group" aria-label={fileActionLabel("present", "", false, intl)}>
    {files.map((file) => <DeliveredFileCard key={file.path} file={file} onOpen={live ? () => act("open-tool-file", file.path) : undefined}
      actions={live ? <>
        <CdsButton variant="secondary" onClick={(event) => { event.stopPropagation(); act("open-tool-file", file.path); }}>{t("Open")}</CdsButton>
        <CdsButton variant="ghost" icon="Folder" iconOnly aria-label={revealFileLabel(baseName(file.path))}
          onClick={(event) => { event.stopPropagation(); act("reveal-tool-file", file.path); }} />
      </> : null} />)}
    {error && <p role="alert" className="sdl-error">{error}</p>}
  </div>;
}

/**
 * Artifacts a core attaches to a finished tool call (Qwen's _meta.artifacts: files it wrote or recorded, links such as
 * a pull request): a file card opens the file, a link card opens the page.
 */
export function SourceArtifacts({ artifacts = [], sessionKey }) {
  const [error, setError] = useState("");
  const list = (Array.isArray(artifacts) ? artifacts : []).filter((entry) => typeof entry?.path === "string" || typeof entry?.url === "string");
  if (!list.length) return null;
  const act = (operation, params) => {
    setError("");
    Promise.resolve(window.desktop?.call?.(operation, params)).catch((reason) => setError(reason?.message || String(reason)));
  };
  return <div className="sdl-root sdl-artifacts" data-artifacts="" role="group" aria-label={t("Artifacts")}>
    {list.map((entry) => <div key={entry.path ?? entry.url} className="sdl-card" data-artifact-kind={entry.kind}>
      <span className="sdl-icon" aria-hidden="true"><Icon name={entry.url ? "Link" : fileKindIcon(entry.path)} size={20} /></span>
      <span className="sdl-copy">
        <span className="sdl-name" title={entry.path ?? entry.url}>{entry.title || baseName(entry.path ?? entry.url)}</span>
        <span className="sdl-description">{entry.url ?? entry.path}</span>
      </span>
      <span className="sdl-actions">
        {entry.url
          ? <CdsButton size="sm" variant="secondary" onClick={() => act("external", { url: entry.url })}>{t("Open link")}</CdsButton>
          : sessionKey && <>
            <CdsButton size="sm" variant="secondary" onClick={() => act("open-tool-file", { sessionId: sessionKey, path: entry.path })}>{t("Open")}</CdsButton>
            <CdsButton size="sm" variant="ghost" icon="Folder" iconOnly aria-label={revealFileLabel(baseName(entry.path))}
              onClick={() => act("reveal-tool-file", { sessionId: sessionKey, path: entry.path })} />
          </>}
      </span>
    </div>)}
    {error && <p role="alert" className="sdl-error">{error}</p>}
  </div>;
}
