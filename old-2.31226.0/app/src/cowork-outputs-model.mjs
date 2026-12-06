// Cowork activity panel › Outputs / Working folder (port of the 0.3 model, ui-v3 src/cowork-outputs-model.mjs; the
// official section is 2.31226.0 c21f11e6d Xx / Ox). Pure: plain node imports it. The 0.1 panel
// (src/source-cowork-panel.jsx) renders it with the 2.31226.0 panel primitives.
//
// Official -> host:
//   userSelectedFolders   the session's folder (cwd); a local Cowork session has one ("Working folder").
//   resourceActivity      file events: a completed fileChange item's changes (add -> create, update -> edit; delete
//                         removes the path) and the files a SendUserFile / present call delivered (create).
//   outputResourcesActivity  the events inside a selected folder (or opened by uuid / url, never here).
//   outputsByFolder       the outputs grouped under each selected folder, the rest ungrouped.
//   downloadable outputs, scratchpad, Office files, working documents: none locally.
const LT_OPERATIONS = new Set(["mcp_tool", "cli_tool", "web_search", "web_fetch", "skill_invoked", "command_invoked", "memory"]);
const UT_OPERATIONS = new Set(["device_commit", "project_file"]);
const CHANGE_OPERATION = { add: "create", update: "edit" };
export const EMPTY_OUTPUT_GROUPS = Object.freeze({ groups: Object.freeze([]), ungrouped: Object.freeze([]) });

const slash = (value) => String(value).replace(/\\/g, "/");
const trimEnd = (value) => slash(value).replace(/\/+$/, "");
const baseName = (value) => trimEnd(value).split("/").pop() ?? "";
function absolute(filePath, cwd) {
  const value = slash(filePath).replace(/^\.\//, "");
  if (value.startsWith("/") || /^[a-zA-Z]:\//.test(value) || !cwd) return value;
  return `${trimEnd(cwd)}/${value}`;
}
const insideFolder = (filePath, folders) => folders.some((folder) => slash(filePath).startsWith(`${trimEnd(folder)}/`));
const timestampOf = (item) => {
  for (const key of ["completedAt", "updatedAt", "createdAt", "timestamp"]) {
    const value = item?.[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && !Number.isNaN(Date.parse(value))) return Date.parse(value);
  }
  return undefined;
};

/** The session's selected folders: its cwd, when it has one. */
export function coworkSelectedFolders(cwd) {
  return typeof cwd === "string" && cwd.trim() ? [cwd] : [];
}

/**
 * File events of a Cowork session's items, oldest first. `deliverables(item)` lists a SendUserFile / present call's
 * files (deliverable-records.mjs itemDeliverables); it is a parameter so this model stays free of tool-title imports.
 */
export function coworkOutputEvents(items = [], { cwd, deliverables } = {}) {
  const events = new Map();
  const put = (item, file, operation) => {
    const filePath = absolute(file, cwd);
    if (!filePath) return;
    events.delete(filePath);
    events.set(filePath, { id: `${item.id ?? "item"}:${filePath}`, operation, timestamp: timestampOf(item), filePath, fileName: baseName(filePath), openWith: { via: "path" } });
  };
  for (const item of items ?? []) {
    for (const file of (typeof deliverables === "function" ? deliverables(item) : null) ?? []) if (file?.path) put(item, file.path, "create");
    if (item?.type !== "fileChange" || item.status !== "completed") continue;
    for (const change of item.changes ?? []) {
      if (!change?.path) continue;
      const kind = change.kind?.type;
      if (kind === "delete") events.delete(absolute(change.path, cwd));
      else put(item, change.path, CHANGE_OPERATION[kind] ?? "edit");
    }
  }
  return [...events.values()];
}

/** dT: an event the Outputs section lists. */
export function isOutputEvent(event, folders) {
  if (UT_OPERATIONS.has(event.operation) || LT_OPERATIONS.has(event.operation)) return false;
  return insideFolder(event.filePath, folders) || event.openWith?.via === "uuid" || event.openWith?.via === "url";
}

/** Xn: outputs grouped under each selected folder; outputs outside every folder are ungrouped. */
export function coworkOutputsByFolder(outputs, folders) {
  if (!folders?.length) return EMPTY_OUTPUT_GROUPS;
  const grouped = new Set();
  const groups = folders.map((folder) => ({
    folder,
    activities: outputs.filter((event) => {
      const inside = slash(event.filePath).startsWith(`${trimEnd(folder)}/`);
      if (inside) grouped.add(event);
      return inside;
    }),
  }));
  return { groups, ungrouped: outputs.filter((event) => !grouped.has(event)) };
}

/** Yn: the outputs a download can fetch (files API uuid or served url). */
export function coworkDownloadableOutputs(outputs) {
  const byPath = new Map();
  for (const { filePath, openWith } of outputs) {
    if (openWith?.via === "uuid") byPath.set(filePath, { filePath, fileUuid: openWith.uuid });
    else if (openWith?.via === "url") byPath.set(filePath, { filePath, servedUrl: openWith.url });
  }
  return [...byPath.values()];
}

/** sa: the folder of the first output, with its trailing slash; null without outputs or a folder. */
export function coworkOutputsFolderPath(outputs) {
  if (!outputs.length) return null;
  const path = slash(outputs[0].filePath);
  const at = path.lastIndexOf("/");
  return at === -1 ? null : path.slice(0, at + 1);
}

/** En: a folder group's expansion — the stored choice, else only the first group open. */
export function coworkFolderExpanded(state, folder, index) {
  return state?.[folder] ?? index === 0;
}
/** Dn: the next expansion state after toggling a folder group. */
export function toggleCoworkFolder(state, folder, index) {
  return { ...state, [folder]: !(state?.[folder] ?? index === 0) };
}

/**
 * What the 0.1 Outputs section lists for one session: the file events newest first, grouped under the working folder
 * (title "Working folder"), plus the files outside it ungrouped (0.1 listed every changed file before; a file the task
 * wrote elsewhere stays listed, under "Outputs"). `deliverables(item)` is src/source-deliverables.jsx itemDeliverables.
 */
export function coworkOutputsData({ items = [], cwd, deliverables } = {}) {
  const folders = coworkSelectedFolders(cwd);
  const events = coworkOutputEvents(items, { cwd, deliverables }).filter((event) => !UT_OPERATIONS.has(event.operation) && !LT_OPERATIONS.has(event.operation));
  const newestFirst = [...events].reverse();
  const byFolder = coworkOutputsByFolder(newestFirst, folders);
  return {
    userSelectedFolders: folders,
    hasSelectedFolders: folders.length > 0,
    hasMultipleFolders: folders.length > 1,
    resourceActivity: events,
    outputResourcesActivity: newestFirst.filter((event) => isOutputEvent(event, folders)),
    outputsByFolder: folders.length ? byFolder : { groups: [], ungrouped: newestFirst },
    outputsFolderPath: coworkOutputsFolderPath(newestFirst),
    count: events.length,
  };
}
