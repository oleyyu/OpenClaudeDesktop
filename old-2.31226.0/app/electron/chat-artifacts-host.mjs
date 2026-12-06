// Port of 0.3's Chat artifacts and project knowledge main-process wiring (ui-v3 main.cjs `chat-artifacts` / `local-artifacts`
// / `local-projects` cases), kept out of main.cjs so the hot file only holds the call sites. Plain node can import it.
//
//   chatArtifactStore(dataDir)                   one store per user data folder (electron/chat-artifact-store.mjs)
//   chatThreadKnown(config, id)                  a known Chat session (the only sessions that keep artifacts)
//   projectOfSession(config, id)                 the local project a session belongs to, or null
//   chatArtifactsIpc(p, config, deps)            the renderer's `chat-artifacts` request (the Chat artifact panel)
//   withChatLibraryRecords(result, config, store) the Artifacts library's listing plus every Chat's artifacts
//   pinChatLibraryRecord(p, config, store)       a Chat artifact's pin (library rows keyed chat:<thread>:<id>), or null
import { chatArtifactRequest, chatLibraryRecords, createChatArtifactStore } from './chat-artifact-store.mjs';
import { parseChatArtifactKey } from './chat-artifact-types.mjs';
import { addKnowledgeText, searchKnowledge } from './project-knowledge.mjs';
import { sessionSurface } from './surface-policy.mjs';

const stores = new Map();
export function chatArtifactStore(dataDir) {
  if (!stores.has(dataDir)) stores.set(dataDir, createChatArtifactStore({ dataDir }));
  return stores.get(dataDir);
}

const knownThread = (config, id) => typeof id === 'string' && [...(config?.threadIds ?? []), ...(config?.archivedThreadIds ?? [])].includes(id);
export function chatThreadKnown(config, id) {
  return knownThread(config, id) && sessionSurface(id, config?.sessionMetadata) === 'chat';
}
export function projectOfSession(config, id) {
  const projectId = typeof id === 'string' ? config?.sessionMetadata?.[id]?.projectId : null;
  return (projectId && config?.localProjects?.find(entry => entry.id === projectId)) || null;
}

/**
 * deps: {dataDir, saveDialog(options), printToPdf(html) → Buffer, writeImage(dataUrl), previewFrames}. Add to project
 * joins the session's project knowledge (project-knowledge.mjs addKnowledgeText).
 */
export function chatArtifactsIpc(p, config, deps) {
  return chatArtifactRequest(p, {
    store: chatArtifactStore(deps.dataDir),
    known: id => chatThreadKnown(config, id),
    projectOf: id => projectOfSession(config, id),
    saveDialog: deps.saveDialog, printToPdf: deps.printToPdf, writeImage: deps.writeImage, previewFrames: deps.previewFrames,
    addKnowledgeText: (projectId, entry) => addKnowledgeText(deps.dataDir, projectId, entry),
  });
}

export async function withChatLibraryRecords(result, config, store) {
  const rows = await store.listAll(id => chatThreadKnown(config, id));
  return { ...result, records: [...(result?.records ?? []), ...chatLibraryRecords(rows)] };
}

export async function pinChatLibraryRecord(p, config, store) {
  const key = parseChatArtifactKey(p?.key);
  if (!key) return null;
  if (!chatThreadKnown(config, key.threadId)) throw new Error('Artifact not found.');
  await store.pin(key.threadId, key.id, p.starred);
  return chatLibraryRecords((await store.listAll(id => id === key.threadId)).filter(row => row.id === key.id))[0];
}

/** The agent tools' services for a session (agent-tools-host provide): chatArtifacts and projectKnowledge. */
export function artifactToolServices(getConfig, dataDir) {
  return {
    chatArtifacts: session => ({ apply: args => chatArtifactStore(dataDir()).apply(session.id, args) }),
    projectKnowledge: session => {
      const project = () => projectOfSession(getConfig(), session?.id);
      return { project: async () => project(), search: async (query, options) => { const found = project(); return found ? searchKnowledge(dataDir(), found.id, query, options) : []; } };
    },
  };
}
