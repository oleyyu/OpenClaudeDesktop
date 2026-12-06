// The surface each session's agent-tool server was started for (port-v01-shell, as the 0.2 port's main.cjs
// agentToolSurfaces): thread/start's surface, remembered under the server's start identity; a resumed session's identity
// is the thread itself, read from sessionMetadata. The Chat-only past-chat tools (agent-tools/past-chats.mjs) are listed
// to a session whose surface is "chat" only (main.cjs isToolListed).
const LIMIT = 1000;
const SURFACES = ["chat", "cowork", "code"];
// surface-policy.mjs sessionSurface (an ES module; the same rule).
const metadataSurface = (id, metadata) => (SURFACES.includes(metadata?.[id]?.surface) ? metadata[id].surface : "code");

function createAgentToolSurfaces({ sessionKey, getMetadata = () => ({}), sessionSurface = metadataSurface }) {
  const surfaces = new Map();
  /** thread/start: remember the surface its tool server identity was started for. */
  function remember(params, surface) {
    const identity = params?.config?.[sessionKey];
    if (typeof identity !== "string" || !identity || typeof surface !== "string") return;
    surfaces.delete(identity); surfaces.set(identity, surface);
    while (surfaces.size > LIMIT) surfaces.delete(surfaces.keys().next().value);
  }
  /** The surface a tool server identity serves ("code" when unknown). */
  function surfaceOf(identity) {
    if (typeof identity !== "string" || !identity) return "code";
    return surfaces.get(identity) ?? sessionSurface(identity, getMetadata() ?? {});
  }
  /** Whether a tool is listed to that server: a past-chats tool only to a Chat session. */
  const listed = (tool, identity) => tool?.group !== "past-chats" || surfaceOf(identity) === "chat";
  return { remember, surfaceOf, listed, size: () => surfaces.size };
}

module.exports = { createAgentToolSurfaces };
