// Whether a folder holds exactly the UI assets the macOS build ships, so the Windows build looks the same.
//
// prepare-ui.mjs (macOS, from the pinned ../reference snapshots) records the sha256 of every file it writes:
// ui-provenance.json for assets/v1 and reference/, and two tracked records for the generated sheets
// (official-4.16-restated.json, style-compatibility.json). The snapshots and the assets are not in this repository, so a
// Windows checkout gets them by copying ASSET_PATHS out of app/public on the Mac. prepare-ui-win.mjs can also make
// stand-ins from an installed Claude app; those are another version's sheets and two empty files, and fail this check.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export const ASSET_PATHS = Object.freeze(["assets", "reference", "ui-provenance.json"]);
export const COPY_HELP = `Copy ${ASSET_PATHS.map((name) => `app/public/${name}`).join(", ")} from the macOS checkout (made there by "npm run prepare:ui") to the same places here.`;
const digest = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const json = (file) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; } };

/** `folder`: app/public or a built dist/ (vite copies public/ into it). `records`: where the two tracked records are. */
export function checkUiAssets(folder, { records = folder } = {}) {
  const problems = [];
  const compare = (name, sha256) => {
    const file = path.join(folder, name);
    if (!fs.existsSync(file)) problems.push(`${name} is missing`);
    else if (digest(file) !== sha256) problems.push(`${name} is not the macOS build's file`);
  };
  const provenance = json(path.join(folder, "ui-provenance.json"));
  const files = (provenance?.files ?? []).filter((entry) => typeof entry?.output === "string" && entry.output.startsWith("public/"));
  if (!files.length) problems.push("ui-provenance.json is missing or lists no files");
  for (const entry of files) compare(entry.output.slice("public/".length), entry.outputSha256);
  for (const [record, sheet] of [["official-4.16-restated.json", "assets/official-4.16-restated.css"], ["style-compatibility.json", "assets/legacy-utilities.css"]]) {
    const sha256 = json(path.join(records, record))?.outputSha256;
    if (sha256) compare(sheet, sha256); else problems.push(`${record} has no outputSha256`);
  }
  return { ok: problems.length === 0, problems };
}
