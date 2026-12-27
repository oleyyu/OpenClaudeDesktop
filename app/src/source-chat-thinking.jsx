// web-live-482626c0a9 c3e2391e3#Xl, shared-970, c7dfec03a#Dt/#Ot, c7d6f3667#T (T11/T12/T13, C14-C17, C25-C26, Cowork C11/C12):
// Chat & Cowork thinking, search and tool-group rows use official TurnStatus inside a `-my-pad-xs` (-6px) wrapper so:
//   - under Hub `[data-cds="AssistantMessage"][data-cds-reply-type]`, row text aligns +4px with prose, renders 15/21
//     (zh 15/24) in a 28px row box, and leaves 14px box-to-prose / 17.5px text-to-prose under `gap-5` (20px);
//   - expanded panels render TurnStatus's `pt-sm pb-xs` + `rounded-card shadow-card-ring divide-y` card (`px-md py-sm` cells);
//   - webSearch rows populate `result-list-box` (13px) + 29px `search-result-row` items (or fallback query/URL) so they expand;
//   - Cowork tool groups render via `SourceCoworkToolGroupStep` keeping `[data-tool-group]` + `button[aria-expanded]` for
//     `revealFoldedCoworkStep` (source-surfaces.jsx:144-160), leaving Code's `SourceToolGroup` untouched.
import React, { createContext, useContext, useId, useSyncExternalStore } from "react";
import { TurnStatus } from "./generated/working-line-v4/turn-status.mjs";
import { CdsIcon } from "./cds-core.mjs";
import { reasoningText } from "./transcript-item-visibility.mjs";
import { plainReasoningText } from "./reasoning-model.mjs";
import { chatRowState, chatSearchLabel, chatSearchRun, chatThinkingLabel, chatThinkingRow } from "./chat-thinking-model.mjs";
import { useChatMarkdownSurface } from "./source-chat-markdown.jsx";
import { coalesceFileRuns, fileGroupPresentation, fileRunState } from "./file-tool-model.mjs";
import { observedGenericTool } from "./generic-tool-model.mjs";
import { groupExpansionKey, toolGroupExpansion } from "./tool-group-expansion.mjs";
import { t } from "../electron/i18n/index.mjs";

export { chatThinkingRow };

/** True inside a Chat or Cowork conversation's transcript (the provider sits where the transcript knows its surface). */
export const ChatThinkingSurface = createContext(false);
export const useChatThinkingSurface = () => useContext(ChatThinkingSurface);

/** Specific chat-like surface ("chat" | "cowork" | null) provided by SourceTranscript. */
export const ChatSurfaceKindContext = createContext(null);
export const useChatSurfaceKind = () => useContext(ChatSurfaceKindContext);

const ROW_WRAP_CLASS = "source-message source-chat-thinking min-w-0 -my-pad-xs [--msg-block-radius:initial]";
const SAFE_WEB_URL = /^https?:/i;

function hostnameOf(url) {
  if (typeof url !== "string" || !url) return "";
  try { return new URL(url).hostname; } catch { return url; }
}

function normalizeResultEntry(entry) {
  if (!entry || typeof entry !== "object") return null;
  const url = typeof entry.url === "string" ? entry.url
    : typeof entry.href === "string" ? entry.href
      : typeof entry.link === "string" ? entry.link : "";
  const title = typeof entry.title === "string" ? entry.title.trim()
    : typeof entry.name === "string" ? entry.name.trim()
      : typeof entry.text === "string" ? entry.text.trim() : "";
  if (!url && !title) return null;
  const safeUrl = SAFE_WEB_URL.test(url) ? url : "";
  const faviconUrl = typeof entry.faviconUrl === "string" ? entry.faviconUrl
    : typeof entry.favicon_url === "string" ? entry.favicon_url
      : typeof entry.icon === "string" && SAFE_WEB_URL.test(entry.icon) ? entry.icon : "";
  return { title: title || hostnameOf(safeUrl) || url, url: safeUrl, host: hostnameOf(safeUrl || url), faviconUrl };
}

function parseResultSource(raw, out) {
  if (!raw) return;
  if (Array.isArray(raw)) {
    for (const part of raw) {
      if (!part) continue;
      if (part.type === "text" && typeof part.text === "string") {
        parseResultSource(part.text, out);
      } else if (part.type === "web_search_result" || part.url || part.href || part.link) {
        const entry = normalizeResultEntry(part);
        if (entry) out.push(entry);
      } else if (Array.isArray(part.results)) {
        parseResultSource(part.results, out);
      }
    }
    return;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        parseResultSource(Array.isArray(parsed) ? parsed : parsed?.results ?? parsed?.items ?? parsed?.content, out);
        return;
      } catch { /* fall through */ }
    }
    return;
  }
  if (typeof raw === "object") {
    parseResultSource(raw.results ?? raw.items ?? raw.content ?? raw.searchResults, out);
  }
}

function extractSearchResults(members) {
  const out = [];
  const seen = new Set();
  for (const member of members) {
    const found = [];
    parseResultSource(member?.results, found);
    parseResultSource(member?.searchResults, found);
    parseResultSource(member?.result, found);
    parseResultSource(member?.action?.results, found);
    parseResultSource(member?.output, found);
    for (const entry of found) {
      const key = `${entry.url}|${entry.title}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(entry);
    }
  }
  return out;
}

function extractSearchFallbackLines(members) {
  const lines = [];
  const seen = new Set();
  for (const member of members) {
    const candidates = [
      member?.action?.url,
      member?.arguments?.url,
      member?.action?.query,
      member?.query,
      member?.arguments?.query,
      ...(Array.isArray(member?.action?.queries) ? member.action.queries : []),
      ...(Array.isArray(member?.arguments?.queries) ? member.arguments.queries : []),
    ];
    for (const raw of candidates) {
      const value = typeof raw === "string" ? raw.trim() : "";
      if (!value || seen.has(value)) continue;
      seen.add(value);
      lines.push(value);
    }
  }
  return lines;
}

function SearchResultsList({ results }) {
  const openLink = useChatMarkdownSurface();
  const labelId = useId();
  return (
    <div
      className="@container rounded bg-alpha-1 p-1 font-sans text-footnote forced-colors:outline forced-colors:-outline-offset-1 forced-colors:outline-[color:CanvasText]"
      data-testid="result-list-box"
    >
      <div id={labelId} className="min-w-0 break-words text-secondary" style={{ padding: "4px 6px 2px" }}>
        <bdi>{t("Results")}</bdi>
      </div>
      <div
        role="list"
        aria-labelledby={labelId}
        className="grid"
        style={{ gridTemplateColumns: "28px minmax(30%, 1fr) auto 20px" }}
        data-testid="result-list"
      >
        {results.map((entry, index) => {
          const inner = <>
            <span aria-hidden="true" className="flex size-4 items-center justify-center text-primary">
              {entry.faviconUrl
                ? <img src={entry.faviconUrl} alt="" width={16} height={16} className="size-4 rounded-xs object-contain" />
                : <CdsIcon name="Globe" size="sm" />}
            </span>
            <bdi className="truncate text-primary [text-align:-webkit-match-parent] supports-[text-align:match-parent]:[text-align:match-parent]">
              {entry.title}
            </bdi>
            <span className="ps-5 text-secondary min-w-0">
              <span className="block truncate text-end">
                <bdi>{entry.host}</bdi>
              </span>
            </span>
            <CdsIcon
              name="CaretRight"
              size="xs"
              aria-hidden="true"
              className={`justify-self-end text-secondary ${entry.url ? "opacity-0 group-hover/result-row:opacity-100 group-focus-visible/result-row:opacity-100 [@media(hover:none)]:opacity-100" : "invisible"}`}
            />
          </>;
          const rowClass = `group/result-row col-span-full grid grid-cols-subgrid items-center rounded-sm text-start no-underline${entry.url ? " press-states select-text" : ""}`;
          return (
            <div role="listitem" className="contents" key={entry.url || `${entry.title}-${index}`}>
              {entry.url ? (
                <a
                  href={entry.url}
                  data-testid="search-result-row"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={rowClass}
                  style={{ padding: "6px" }}
                  onClick={(event) => {
                    if (!openLink) return;
                    event.preventDefault();
                    openLink(entry.url);
                  }}
                >
                  {inner}
                </a>
              ) : (
                <div data-testid="search-result-row" className={rowClass} style={{ padding: "6px" }}>
                  {inner}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Cowork C11 / C12: TurnStatus-based tool-group step for Cowork transcripts (15/21, 28px row, 12px caret, +4px inset,
 * `rounded-card shadow-card-ring divide-y` card on expand). Keeps `[data-tool-group]` and `button[aria-expanded]` so
 * `revealFoldedCoworkStep` (source-surfaces.jsx:144-160) can expand and focus Context steps. Code's `SourceToolGroup`
 * is never touched.
 */
export function SourceCoworkToolGroupStep({
  item,
  renderItem = null,
  pendingApprovalItemIds,
  transcriptView = "normal",
  agentContext = null,
  sessionKey = null,
}) {
  const fallbackId = useId();
  const tools = Array.isArray(item?.toolGroup) ? item.toolGroup : [];
  const groupHeadId = tools[0]?.id || item?.id || fallbackId;
  const expansionKey = groupExpansionKey(sessionKey || fallbackId, groupHeadId);
  const remembered = useSyncExternalStore(
    toolGroupExpansion.subscribe,
    () => toolGroupExpansion.get(expansionKey),
    () => toolGroupExpansion.get(expansionKey),
  );
  const forcedOpen = transcriptView === "verbose";
  const open = forcedOpen || (remembered ?? false);
  const presented = tools.map((original) => observedGenericTool(original, agentContext?.state, sessionKey));
  const state = fileRunState(presented, pendingApprovalItemIds);
  const summary = fileGroupPresentation(presented);
  const turnState = state === "busy" ? "busy"
    : state === "blocked" ? "blocked"
      : state === "failed" || summary.segments?.some((segment) => segment.isError) ? "failed"
        : "done";
  const label = summary.label || t("Used tools");
  const members = coalesceFileRuns(tools);
  if (!members.length) return null;
  return (
    <div
      className={ROW_WRAP_CLASS}
      data-tool-group={groupHeadId}
      data-group-state={state}
      data-transcript-item-id={item?.id ?? groupHeadId}
      data-chat-row="tool-group"
    >
      <TurnStatus
        state={turnState}
        label={label}
        open={open}
        onOpenChange={(next) => { if (!forcedOpen) toolGroupExpansion.set(expansionKey, next); }}
      >
        {members.map((member) => (
          <div key={member.id} className="min-w-0" data-transcript-item-id={member.id}>
            {typeof renderItem === "function" ? renderItem(member) : (member.query || member.command || member.tool || member.type)}
          </div>
        ))}
      </TurnStatus>
    </div>
  );
}

// w13-close-chat-messages + web-live-482626c0a9 Hub TurnStatus (T11/T12/T13, C14-C17, C25, Cowork C11/C12).
export function SourceChatThinking({
  item,
  isStreaming = false,
  renderItem = null,
  pendingApprovalItemIds,
  transcriptView = "normal",
  agentContext = null,
  sessionKey = null,
}) {
  const state = chatRowState(item, isStreaming);
  if (item?.type === "reasoning") {
    const text = plainReasoningText(reasoningText(item));
    if (!text.trim()) return null;
    const label = chatThinkingLabel([item]);
    return (
      <div className={ROW_WRAP_CLASS} data-transcript-item-id={item.id} data-chat-row="thinking">
        <TurnStatus state={state} label={label} mergeBusyStep>
          <TurnStatus.Step state={state} label={label}>{text}</TurnStatus.Step>
        </TurnStatus>
      </div>
    );
  }
  const searchRun = chatSearchRun(item);
  const members = searchRun ?? [item];
  const label = chatSearchLabel(members);
  if (label) {
    const results = extractSearchResults(members);
    const fallbackLines = results.length === 0 ? extractSearchFallbackLines(members) : [];
    const detail = results.length > 0
      ? <SearchResultsList results={results} />
      : fallbackLines.length > 0
        ? fallbackLines.join("\n")
        : null;
    return (
      <div className={ROW_WRAP_CLASS} data-transcript-item-id={item.id} data-chat-row="search">
        <TurnStatus state={state} label={label} mergeBusyStep>
          <TurnStatus.Step state={state} label={label}>{detail}</TurnStatus.Step>
        </TurnStatus>
      </div>
    );
  }
  if (item?.type === "fileToolGroup" && Array.isArray(item.toolGroup) && item.toolGroup.length > 0) {
    return (
      <SourceCoworkToolGroupStep
        item={item}
        renderItem={renderItem}
        pendingApprovalItemIds={pendingApprovalItemIds}
        transcriptView={transcriptView}
        agentContext={agentContext}
        sessionKey={sessionKey}
      />
    );
  }
  return null;
}
