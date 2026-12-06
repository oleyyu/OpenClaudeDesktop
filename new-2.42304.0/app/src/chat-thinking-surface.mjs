// Chat lane: true inside a Chat conversation's transcript (main.jsx puts the provider where the transcript knows its
// surface), so source-session.jsx draws a thought as the Chat timeline does ("Thought for 12s", folded) and Code keeps
// its own "Thought process" rows.
import { createContext, useContext } from 'react';

export const ChatThinkingSurface = createContext(false);
export const useChatThinkingSurface = () => useContext(ChatThinkingSurface);
