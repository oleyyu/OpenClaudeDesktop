// Checks the 4.16336.0 Chat artifact pane header graph (scripts/extract-chat-artifact-panel-v4.mjs ->
// src/generated/chat-artifact-panel-v4) byte for byte, with its reviewed pins (cds-core manifest, root and adapter
// declarations, adapter module, linked areas, raw call sites).
import { extractChatArtifactPanelV4 } from './extract-chat-artifact-panel-v4.mjs';
await extractChatArtifactPanelV4({ check: true });
