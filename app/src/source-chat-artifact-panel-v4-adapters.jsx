// Host adapters for src/generated/chat-artifact-panel-v4 (scripts/extract-chat-artifact-panel-v4.mjs: the 4.16336.0
// cbaae0d6d Sr artifact pane header). The generator checks each original declaration's features and raw sha256 before it
// points the slice here. OpenClaude has no claude.ai account (plan-w13 E59): a Chat's artifacts are the ones its local
// `artifacts` tool wrote (electron/chat-artifact-store.mjs, read through main's `chat-artifacts` request), and the
// "drawer" is the Chat artifact panel beside the conversation (src/source-chat-artifact-panel.jsx), which provides
// ChatArtifactPanelHostContext around the header.
import { createContext, useCallback, useContext, useMemo, useState } from 'react';

export { useIntl, FormattedMessage, useAnalytics, useErrors } from './source-routines-shared-adapters.jsx';
export { useChatTranscriptCapability } from './source-chat-artifact-card-adapters.jsx';
export { useIsDesktopApp } from './frame-sidebar-adapter.mjs';

// What the header reads, provided by src/source-chat-artifact-panel.jsx:
//   artifacts      id -> {id, title, type, versions: [{uuid, toolUseId, created_at, …}]}: this Chat's artifacts (switcher rows);
//   select(id)     opens that artifact in the panel (the switcher's SELECT_ARTIFACT);
//   copyToProject  () => Promise: adds the shown version to the Chat's project knowledge (rejects with the failure).
export const ChatArtifactPanelHostContext = createContext(null);
const NO_ARTIFACTS = Object.freeze({});
const noop = () => {};

// shared-153 PY (`MY((t) => NY(t, e).artifacts)`): the conversation's stored artifacts, id -> artifact.
export function useConversationArtifacts() {
  return useContext(ChatArtifactPanelHostContext)?.artifacts ?? NO_ARTIFACTS;
}

// shared-2 cC (`x(eC)`): the artifact drawer's dispatch. The header only dispatches SELECT_ARTIFACT (the switcher); the
// host opens that artifact (at its latest version, as the switcher asks).
export function useArtifactDrawerDispatch() {
  const host = useContext(ChatArtifactPanelHostContext);
  return useCallback((action) => {
    if (action?.type === 'SELECT_ARTIFACT' && typeof action.id === 'string') host?.select?.(action.id);
  }, [host]);
}

// shared-212 GQ (the `create_project_doc` mutation behind "Copy to project", gr): `{ mutateAsync({file_name, content}),
// data, reset }`. The local project knowledge takes the shown version through main (chat-artifacts add-to-project,
// project-knowledge.mjs); data is set once it is added, so the item reads "Copied to project" until gr's 12 s reset.
export function useArtifactProjectCopy() {
  const host = useContext(ChatArtifactPanelHostContext);
  const [data, setData] = useState(undefined);
  const mutateAsync = useCallback(async () => {
    if (!host?.copyToProject) throw new Error('This chat isn’t in a project.');
    const result = await host.copyToProject();
    setData(result ?? true);
    return result;
  }, [host]);
  const reset = useCallback(() => setData(undefined), []);
  return useMemo(() => ({ mutateAsync, data, reset }), [mutateAsync, data, reset]);
}

// c5a04f8c8 y (the signed download: `ochre_wren` download signing through claude.ai). No signing here: its "off" branch
// `v(d, a, x)`, a plain download of the blob under the filename.
export function useArtifactExportDownload() {
  return useCallback(async ({ data, mimeType, filename }) => {
    const url = URL.createObjectURL(new Blob([data], { type: mimeType }));
    try {
      const link = document.createElement('a');
      link.href = url; link.download = filename; link.rel = 'noopener';
      document.body.appendChild(link); link.click(); link.remove();
    } finally { setTimeout(() => URL.revokeObjectURL(url), 30_000); }
  }, []);
}

// c80476347 y (`Download as PDF` of a markdown artifact: prints the official `#markdown-artifact` element). The host's
// body is its own markdown preview, so the panel registers how to print the artifact it shows (main chat-artifacts
// print-pdf, which asks where to save); a failure rejects, and Sr shows "Error downloading PDF".
const pdfPrinters = new Map();
export function registerArtifactPdfPrinter(id, print) {
  pdfPrinters.set(id, print);
  return () => { if (pdfPrinters.get(id) === print) pdfPrinters.delete(id); };
}
export async function saveMarkdownArtifactAsPdf(artifact, doc = document) {
  const print = pdfPrinters.get(artifact?.id);
  if (!print) throw new Error('Markdown artifact element not found');
  return print(doc);
}

// cbfba4a4c d (why sharing is off: the claude.ai organisation / entitlement settings). Sharing is never offered here
// (E59: Share / Publish need claude.ai), so the header is never asked to explain it.
export function useArtifactShareBlockedReason() {
  return undefined;
}

// ce187ccc8 Q (the HTML review "comment" coach mark beside the ChatAdd toggle). No HTML review here: the toggle is never
// shown (showHtmlReviewToggle false), and nor is its coach mark.
export function HtmlReviewCommentAnchor() {
  return null;
}

export { noop as artifactPanelNoop };

// vendor-frame be (react-dom), i (react) and ce (react/jsx-runtime): the host's ReactDOM, React and JSX runtime, one
// instance with cds-core-adapter.mjs.
export { hostReactDom, loadHostReact, hostJsxRuntime } from './titlebar-frame-adapter.mjs';
