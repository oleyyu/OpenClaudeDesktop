// Structural-sharing stabilizer for codeTranscriptEntries output.
//
// The official Claude Desktop CodeTranscriptRenderer (O4.fold, pBe toolsLayoutCache/entryCache,
// useLiveTexts MSe, and buildFeedRows tP prefix cache) keys its memoization on strict object
// identity (`===`) of entries and their items. Because codeTranscriptEntries() derives fresh
// entry objects from engine items, stabilizing unchanged entries and items against the previous
// pass restores O(1) cache hits for all completed turns and all unchanged items inside a large
// active turn.

function shallowEqualValue(a, b, depth = 0) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (depth >= 4) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!shallowEqualValue(a[i], b[i], depth + 1)) return false;
    }
    return true;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const key = keysA[i];
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
    if (!shallowEqualValue(a[key], b[key], depth + 1)) return false;
  }
  return true;
}

function sameTool(prev, next) {
  if (prev === next) return true;
  if (!prev || !next) return false;
  // Preserve non-enumerable hostItem freshness (used by host tool cards & artifacts).
  if (prev.hostItem !== next.hostItem) return false;
  return shallowEqualValue(prev, next, 0);
}

function stabilizeToolsItem(prev, next) {
  if (!prev || prev.kind !== "tools" || prev.id !== next.id) return next;
  const prevTools = prev.tools;
  const nextTools = next.tools;
  if (!Array.isArray(prevTools) || !Array.isArray(nextTools)) return next;
  let allSame = prevTools.length === nextTools.length;
  let toolsOut = null;
  // Fast lookup by id when the list grew or shifted.
  let prevById = null;
  for (let i = 0; i < nextTools.length; i++) {
    const candidate = nextTools[i];
    let match = prevTools[i];
    if (!match || match.id !== candidate.id) {
      if (prevById === null) {
        prevById = new Map();
        for (const t of prevTools) prevById.set(t.id, t);
      }
      match = prevById.get(candidate.id);
    }
    if (match && sameTool(match, candidate)) {
      if (toolsOut === null) toolsOut = nextTools.slice(0, i);
      toolsOut.push(match);
      if (match !== prevTools[i]) allSame = false;
    } else {
      allSame = false;
      if (toolsOut !== null) toolsOut.push(candidate);
    }
  }
  if (allSame && shallowEqualKeysExcept(prev, next, "tools")) return prev;
  return toolsOut === null ? next : { ...next, tools: toolsOut };
}

function shallowEqualKeysExcept(a, b, skipKey) {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const key = keysA[i];
    if (key === skipKey) continue;
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
    if (!shallowEqualValue(a[key], b[key], 0)) return false;
  }
  return true;
}

function stabilizeEntryItem(prev, next) {
  if (prev === next) return prev;
  if (!prev || !next || prev.kind !== next.kind || prev.id !== next.id) return next;
  if (next.kind === "tools") return stabilizeToolsItem(prev, next);
  return shallowEqualValue(prev, next, 0) ? prev : next;
}

function sameRowsArray(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function stabilizeEntry(prev, next) {
  if (prev === next) return prev;
  if (!prev || !next || prev.id !== next.id || prev.author !== next.author) return next;
  if (next.author === "host") {
    return prev.row === next.row && shallowEqualValue(prev, next, 0) ? prev : next;
  }
  const prevItems = prev.items;
  const nextItems = next.items;
  if (!Array.isArray(prevItems) || !Array.isArray(nextItems)) return next;

  let allItemsSame = prevItems.length === nextItems.length;
  let itemsOut = null;
  let prevById = null;

  for (let i = 0; i < nextItems.length; i++) {
    const candidate = nextItems[i];
    let match = prevItems[i];
    if (!match || match.id !== candidate.id || match.kind !== candidate.kind) {
      if (prevById === null) {
        prevById = new Map();
        for (const item of prevItems) prevById.set(`${item.kind}\0${item.id}`, item);
      }
      match = prevById.get(`${candidate.kind}\0${candidate.id}`);
    }
    const stable = match ? stabilizeEntryItem(match, candidate) : candidate;
    if (stable !== candidate) {
      if (itemsOut === null) itemsOut = nextItems.slice(0, i);
      itemsOut.push(stable);
    } else if (itemsOut !== null) {
      itemsOut.push(candidate);
    }
    if (stable !== prevItems[i]) allItemsSame = false;
  }

  const rowsSame = sameRowsArray(prev.rows, next.rows);
  if (allItemsSame && rowsSame && shallowEqualEntryMeta(prev, next)) return prev;
  if (itemsOut === null && !rowsSame) return next;
  return {
    ...next,
    ...(itemsOut !== null ? { items: itemsOut } : null),
    ...(rowsSame && prev.rows !== next.rows ? { rows: prev.rows } : null),
  };
}

function shallowEqualEntryMeta(a, b) {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const key = keysA[i];
    if (key === "items" || key === "rows") continue;
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
    if (!shallowEqualValue(a[key], b[key], 0)) return false;
  }
  return true;
}

/**
 * Reuses entry and item object references from `prevEntries` whenever their values
 * are unchanged in `nextEntries`, returning `prevEntries` itself if nothing changed.
 */
export function stabilizeTranscriptEntries(prevEntries, nextEntries) {
  if (!Array.isArray(nextEntries) || !Array.isArray(prevEntries) || prevEntries.length === 0) {
    return nextEntries;
  }
  let allSame = prevEntries.length === nextEntries.length;
  let out = null;
  let prevById = null;

  for (let i = 0; i < nextEntries.length; i++) {
    const candidate = nextEntries[i];
    let match = prevEntries[i];
    if (!match || match.id !== candidate?.id || match.author !== candidate?.author) {
      if (prevById === null) {
        prevById = new Map();
        for (const entry of prevEntries) {
          if (entry && typeof entry.id === "string") prevById.set(`${entry.author}\0${entry.id}`, entry);
        }
      }
      match = candidate ? prevById.get(`${candidate.author}\0${candidate.id}`) : undefined;
    }
    const stable = match ? stabilizeEntry(match, candidate) : candidate;
    if (stable !== candidate) {
      if (out === null) out = nextEntries.slice(0, i);
      out.push(stable);
    } else if (out !== null) {
      out.push(candidate);
    }
    if (stable !== prevEntries[i]) allSame = false;
  }
  if (allSame) return prevEntries;
  return out ?? nextEntries;
}
