// web-live-482626c0a9 shared-970#a3 (Hub AssistantMessage root; T11/T12/T13/T14, C12-C16, C30, Cowork C08-C10):
// Renders the official Hub `[data-cds="AssistantMessage"]` root with `data-cds-reply-type=""` (activating
// `--cds-assistant-message-text-inset: 4px`, `--cds-assistant-message-text-stop: clamp(0px, (100% - 384px) * .175, 56px)`,
// and TurnStatus `15/21` / zh `15/24` prose typography), `gap-xs` (8px) between the content stack and actions bar,
// `flex flex-col gap-5` (20px) content block stack, and `ro.Provider value={true}` so child blocks (e.g. ChatMessageWarning)
// drop legacy vertical margins. Code never uses this component.
import React, { createContext, useContext, useId } from 'react';
import { ro as StackBlocksContext } from './generated/cds-core/shared-38.mjs';
import { responseHeading } from './transcript-feed-nav.mjs';

// r2-03: sent-prompt row `mb-1 mt-[var(--msg-gap,1.5rem)] group group/message-row` (24px top margin, 4px bottom).
export const CHAT_USER_ROW_CLASS = 'mb-1 mt-[var(--msg-gap,1.5rem)] group group/message-row';
// shared-970#a3 Hub AssistantMessage outer classes (replaces legacy `relative pb-[var(--msg-assistant-pb,0.75rem)]`).
export const CHAT_ASSISTANT_MESSAGE_CLASS = 'group/message-row relative flex w-full min-w-0 flex-col gap-xs break-words select-text [--cds-text-wrap-style:auto] print:block';
const CHAT_ASSISTANT_CONTENT_CLASS = 'font-claude-response relative flex min-w-0 flex-col gap-5 leading-[1.65rem] print:block print:[&>:where(:not(:first-child))]:mt-5';

/** r3-03: inside a reply's AssistantMessage — { reportStreaming(itemId, streaming), reportActions(mounted), isStreaming } — or null outside one. */
export const ChatReplyMessage = createContext(null);
export const useChatReplyMessage = () => useContext(ChatReplyMessage);
/** r3-03: the reply row's node after its content blocks (a DOM element), null before it mounts; undefined outside a Chat/Cowork reply row. */
export const ChatReplyAfterSlot = createContext(undefined);

export function SourceChatAssistantMessage({ itemId, text = '', isStreaming = false, turnStart = false, children, after = null }) {
  const id = useId();
  const heading = responseHeading(text, { streaming: isStreaming });
  return <div
    data-cds="AssistantMessage"
    data-cds-reply-type=""
    data-testid="assistant-message"
    data-is-streaming={!!isStreaming}
    data-busy={isStreaming ? '' : undefined}
    className={`${CHAT_ASSISTANT_MESSAGE_CLASS} source-message source-assistant-message`}
    data-transcript-item-id={itemId}
    data-turn-start={turnStart || undefined}
  >
    <h3 data-find-omitted="" className="sr-only select-none" aria-hidden={!heading || undefined}>{heading}</h3>
    <StackBlocksContext.Provider value={true}>
      <div id={id} data-equation-scope="" className={CHAT_ASSISTANT_CONTENT_CLASS}>
        {children}
      </div>
      {after}
    </StackBlocksContext.Provider>
  </div>;
}
