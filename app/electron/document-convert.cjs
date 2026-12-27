// w13-chatfn-attachments: Chat document attachments read as text, and the Add menu's screenshot.
//
// Official 3.6556.2: a PDF / Word / RTF / HTML / ODT file attached in Chat goes to claude.ai's
// `/api/organizations/${org}/convert_document` (shared-182 kM) and comes back as `extracted_content`; the tile then
// carries the file-type tag with the tooltip "PDF converted to text" (shared-7, "A/pPpSVBy1"). OpenClaude Desktop has no
// claude.ai account (E59), so the same conversion runs here with what macOS ships: PDFKit through
// `osascript -l JavaScript` for a PDF (PDFDocument.string and pageCount) and `textutil -convert txt` for the rest.
// No npm dependency is added (D27). Off macOS the answer is `unsupported` and the attachment stays a file reference.
//
// The same module holds the Add menu's "Take a screenshot" capture (c752b32f8 Fs: getDisplayMedia with
// CaptureController.setFocusBehavior("no-focus-change"), the frame becomes `screenshot.png`). Locally the main display
// is captured with `screencapture -x -m` (no sound, no picker, no focus or window change: the background computer-use
// rule) and staged under the attachments folder like a pasted image; other platforms use desktopCapturer.
//
// Boundaries: an absolute path to a regular file the user staged, with a convertible extension, at most
// MAX_INPUT_BYTES, never inside the app's own data folder. "Staged by the user" is the main process's own record
// (createStagedPaths): main.cjs grants the paths the native Open dialog returned and the paths preload's pathForFile
// read off a dropped / pasted File (webUtils.getPathForFile: only a File the user gave the page has one), and the
// convert-document IPC refuses any other path as `not_staged`. A path the renderer merely names (attachments:inspect,
// a restored draft or queue entry) is never granted, so it stays a file reference; each child process is killed after CONVERT_TIMEOUT_MS and
// its output is cut at MAX_TEXT_CHARS (the result says `truncated`). Nothing here talks to the network.
const fs = require("node:fs");
const path = require("node:path");
const childProcess = require("node:child_process");
const crypto = require("node:crypto");
const zlib = require("node:zlib");
const fsPaths = require("./fs-paths.cjs");

const pathApi = (platform = process.platform) => (platform === "win32" ? path.win32 : path.posix);

const PDF_EXTENSIONS = Object.freeze(["pdf"]);
// textutil's readable formats (man textutil: txt, html, rtf, rtfd, doc, docx, wordml, odt, webarchive), minus plain
// text, which the core reads itself.
const TEXTUTIL_EXTENSIONS = Object.freeze(["docx", "doc", "rtf", "html", "htm", "odt"]);
const CONVERTIBLE_EXTENSIONS = Object.freeze([...PDF_EXTENSIONS, ...TEXTUTIL_EXTENSIONS]);
const MAX_INPUT_BYTES = 64 * 1024 * 1024;
const MAX_TEXT_CHARS = 200000;
const CONVERT_TIMEOUT_MS = 30000;
const CAPTURE_TIMEOUT_MS = 15000;
const OSASCRIPT = "/usr/bin/osascript";
const TEXTUTIL = "/usr/bin/textutil";
const SCREENCAPTURE = "/usr/sbin/screencapture";
const SCREENSHOT_NAME = "screenshot.png";

// JXA: argv[0] the PDF, argv[1] the character budget. Prints {pages, text} or {error}.
const PDF_SCRIPT = [
  "function run(argv){",
  "ObjC.import('PDFKit');",
  "var doc=$.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(argv[0]));",
  "if(!doc||doc.isNil())return JSON.stringify({error:'unreadable'});",
  "if(doc.isLocked)return JSON.stringify({error:'locked'});",
  "var s=doc.string,limit=Number(argv[1])||0;",
  "var text=(s&&!s.isNil())?s.js:'';",
  "return JSON.stringify({pages:Number(doc.pageCount),text:text.length>limit?text.slice(0,limit+1):text});",
  "}",
].join("");

function extensionOf(file, platform = process.platform) {
  const name = pathApi(platform).basename(String(file || ""));
  const at = name.lastIndexOf(".");
  return at > 0 ? name.slice(at + 1).toLowerCase() : "";
}

function isConvertiblePath(file) {
  return CONVERTIBLE_EXTENSIONS.includes(extensionOf(file));
}

// The paths this app session saw the user choose. Bounded (oldest dropped first); keys are resolved strings (case-
// insensitive on Windows), so "/a/./b.pdf" and "/a/b.pdf" are one entry and a relative or NUL-carrying string is never granted.
const STAGED_LIMIT = 4096;
const stagedKey = (file, platform = process.platform) => {
  if (typeof file !== "string" || !file || file.length > 4096 || file.includes("\0")) return null;
  if (!pathApi(platform).isAbsolute(file)) return null;
  if (platform === "win32") return fsPaths.winPathKey(fsPaths.stripWinExtendedPrefix(file), { platform });
  return path.posix.resolve(file);
};
function createStagedPaths({ limit = STAGED_LIMIT, platform = process.platform } = {}) {
  const granted = new Set();
  return {
    grant(paths) {
      for (const file of Array.isArray(paths) ? paths : [paths]) {
        const key = stagedKey(file, platform);
        if (!key) continue;
        granted.delete(key);
        granted.add(key);
        while (granted.size > limit) granted.delete(granted.values().next().value);
      }
    },
    has(file) { const key = stagedKey(file, platform); return !!key && granted.has(key); },
    get size() { return granted.size; },
  };
}

const inside = (child, parent, platform = process.platform) => fsPaths.pathInside(parent, child, { platform });

/** Spawn `command` and collect stdout up to `maxBytes` (then the child is killed and `overflow` is set). */
function collect(command, args, { spawn = childProcess.spawn, timeout = CONVERT_TIMEOUT_MS, maxBytes = MAX_TEXT_CHARS * 4 + 4096 } = {}) {
  return new Promise((resolve) => {
    let child;
    try { child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] }); }
    catch (error) { resolve({ code: null, error, stdout: "", overflow: false, timedOut: false }); return; }
    const chunks = [];
    let bytes = 0, overflow = false, timedOut = false, settled = false;
    const finish = (result) => { if (settled) return; settled = true; clearTimeout(timer); resolve(result); };
    const timer = setTimeout(() => { timedOut = true; try { child.kill("SIGKILL"); } catch {} finish({ code: null, stdout: "", overflow, timedOut }); }, timeout);
    child.stdout?.on("data", (chunk) => {
      if (overflow) return;
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      const room = maxBytes - bytes;
      if (buffer.length > room) {
        chunks.push(buffer.subarray(0, Math.max(0, room)));
        bytes = maxBytes; overflow = true;
        try { child.kill("SIGKILL"); } catch {}
        return;
      }
      chunks.push(buffer); bytes += buffer.length;
    });
    child.stderr?.on("data", () => {});
    child.on("error", (error) => finish({ code: null, error, stdout: Buffer.concat(chunks).toString("utf8"), overflow, timedOut }));
    child.on("close", (code) => finish({ code, stdout: Buffer.concat(chunks).toString("utf8"), overflow, timedOut }));
  });
}

/** Cut `text` at MAX_TEXT_CHARS; `truncated` when anything was dropped. Line endings become \n. */
function boundText(text, { overflow = false, limit = MAX_TEXT_CHARS } = {}) {
  let value = String(text ?? "").replace(/\r\n?/g, "\n").replace(/\u0000/g, "");
  // A cut inside a UTF-8 sequence leaves U+FFFD at the very end: drop it.
  if (overflow) value = value.replace(/�+$/u, "");
  const truncated = overflow || value.length > limit;
  if (value.length > limit) value = value.slice(0, limit);
  return { text: value.replace(/\s+$/u, ""), truncated };
}

// An HTML file without its own charset is read as UTF-8 (textutil would take Latin-1); one that declares a charset
// keeps it (-inputencoding overrides the declaration).
async function htmlDeclaresCharset(file, readHead) {
  try {
    const head = await readHead(file, 4096);
    return /<meta[^>]+charset\s*=/i.test(head);
  } catch { return false; }
}
async function readHeadDefault(file, length) {
  const handle = await fs.promises.open(file, "r");
  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead).toString("latin1");
  } finally { await handle.close(); }
}

// ── Pure-Node Windows document extractors (zero external binaries, bounded memory, no network) ──────────────────────
const MAX_XML_BYTES = 16 * 1024 * 1024;
const NAMED_ENTITIES = Object.freeze({
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", mdash: "—", ndash: "–",
  hellip: "…", copy: "©", reg: "®", trade: "™", bull: "•", middot: "·",
  times: "×", divide: "÷", euro: "€", pound: "£", yen: "¥",
});

function decodeEntities(text) {
  return String(text ?? "").replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z]+);/g, (match, code) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      if (Number.isFinite(n) && n > 0 && n <= 0x10ffff) {
        try { return String.fromCodePoint(n); } catch { return match; }
      }
      return match;
    }
    const named = NAMED_ENTITIES[code.toLowerCase()];
    return named !== undefined ? named : match;
  });
}

function decodeHtmlBuffer(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) return fsPaths.decodeTextWithBom(buffer);
  if (buffer.length >= 2 && ((buffer[0] === 0xff && buffer[1] === 0xfe) || (buffer[0] === 0xfe && buffer[1] === 0xff))) return fsPaths.decodeTextWithBom(buffer);
  const head = buffer.subarray(0, Math.min(buffer.length, 4096)).toString("latin1");
  const meta = /<meta[^>]+charset\s*=\s*["']?\s*([A-Za-z0-9._-]+)/i.exec(head);
  if (meta) {
    try { return new TextDecoder(meta[1].trim()).decode(buffer); } catch { /* fallback to utf-8 */ }
  }
  return buffer.toString("utf8");
}

function extractHtmlText(buffer) {
  const html = decodeHtmlBuffer(buffer);
  const stripped = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|noscript|template|svg|title)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<hr\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|h[1-6]|li|tr|blockquote|pre|section|article|header|footer|aside|main|dt|dd|figcaption|caption)>/gi, "\n")
    .replace(/<\/(?:td|th)>/gi, "\t")
    .replace(/<[^>]+>/g, "");
  const decoded = decodeEntities(stripped).replace(/\r\n?/g, "\n");
  return decoded
    .split("\n")
    .map((line) => line.replace(/[ \f\v]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Read selected entries from a ZIP buffer via its Central Directory (bounded decompression against ZIP bombs). */
function readZipEntries(buffer, matchName, maxTotalBytes = MAX_XML_BYTES) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) return null;
  let eocd = -1;
  const minPos = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minPos; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const totalEntries = buffer.readUInt16LE(eocd + 10);
  const cdSize = buffer.readUInt32LE(eocd + 12);
  const cdOffset = buffer.readUInt32LE(eocd + 16);
  if (cdOffset + cdSize > buffer.length) return null;
  const out = new Map();
  let pos = cdOffset, remaining = maxTotalBytes;
  for (let entryIndex = 0; entryIndex < totalEntries && pos + 46 <= cdOffset + cdSize; entryIndex++) {
    if (buffer.readUInt32LE(pos) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(pos + 10);
    const compSize = buffer.readUInt32LE(pos + 20);
    const uncompSize = buffer.readUInt32LE(pos + 24);
    const nameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localOffset = buffer.readUInt32LE(pos + 42);
    const name = buffer.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
    pos += 46 + nameLen + extraLen + commentLen;
    if (!matchName(name)) continue;
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) continue;
    const localNameLen = buffer.readUInt16LE(localOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > buffer.length) continue;
    if (uncompSize > remaining || (method === 0 && compSize > remaining)) return null;
    const raw = buffer.subarray(dataStart, dataEnd);
    let data;
    if (method === 0) {
      data = raw;
    } else if (method === 8) {
      try { data = zlib.inflateRawSync(raw, { maxOutputLength: remaining }); } catch { return null; }
    } else {
      continue;
    }
    remaining -= data.length;
    out.set(name, data);
  }
  return out;
}

function extractDocxText(buffer) {
  const entries = readZipEntries(buffer, (name) => name === "word/document.xml" || name === "word/footnotes.xml" || name === "word/endnotes.xml");
  if (!entries || !entries.has("word/document.xml")) return null;
  const parts = [];
  for (const key of ["word/document.xml", "word/footnotes.xml", "word/endnotes.xml"]) {
    const xmlBuf = entries.get(key);
    if (!xmlBuf) continue;
    const xml = xmlBuf.toString("utf8")
      .replace(/<w:del\b[\s\S]*?<\/w:del>/g, "")
      .replace(/<w:delText\b[\s\S]*?<\/w:delText>/g, "")
      .replace(/<w:instrText\b[\s\S]*?<\/w:instrText>/g, "")
      .replace(/<w:tab\b[^>]*\/>/g, "\t")
      .replace(/<w:(?:br|cr)\b[^>]*\/>/g, "\n")
      .replace(/<\/w:(?:p|tr)>/g, "\n")
      .replace(/<\/w:tc>/g, "\t")
      .replace(/<[^>]+>/g, "");
    const text = decodeEntities(xml).replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (text) parts.push(text);
  }
  return parts.join("\n\n");
}

function extractOdtText(buffer) {
  const entries = readZipEntries(buffer, (name) => name === "content.xml");
  if (!entries || !entries.has("content.xml")) return null;
  const xml = entries.get("content.xml").toString("utf8")
    .replace(/<text:tab\b[^>]*\/>/g, "\t")
    .replace(/<text:line-break\b[^>]*\/>/g, "\n")
    .replace(/<text:s\b[^>]*text:c="(\d+)"[^>]*\/>/g, (_, count) => " ".repeat(Math.min(64, Number(count) || 1)))
    .replace(/<text:s\b[^>]*\/>/g, " ")
    .replace(/<\/(?:text:p|text:h|table:table-row)>/g, "\n")
    .replace(/<\/table:table-cell>/g, "\t")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(xml).replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

const RTF_SKIP_DESTS = new Set([
  "fonttbl", "colortbl", "stylesheet", "info", "pict", "object", "header", "footer",
  "headerl", "headerr", "headerf", "footerl", "footerr", "footerf", "xmlnstbl",
  "listtable", "listoverridetable", "revtbl", "rsidtbl", "themedata", "colorschememapping",
  "datastore", "latentstyles", "mmathPr", "fldinst", "pgdsctbl", "generator", "operator",
  "author", "company", "comment", "doccomm", "keywords", "subject", "title", "creatim", "revtim",
]);

function rtfCodepageLabel(cpg) {
  if (cpg === 65001) return "utf-8";
  if (cpg === 936) return "gbk";
  if (cpg === 932) return "shift_jis";
  if (cpg === 949) return "euc-kr";
  if (cpg === 950) return "big5";
  if (cpg >= 1250 && cpg <= 1258) return `windows-${cpg}`;
  return "windows-1252";
}

function extractRtfText(buffer) {
  const raw = buffer.toString("latin1").replace(/^\s+/, "");
  if (!raw.startsWith("{\\rtf")) return null;
  const stack = [];
  let state = { skip: false, uc: 1 };
  let codepage = 1252;
  let out = "";
  let hexBytes = [];
  const flushHex = () => {
    if (!hexBytes.length) return;
    const bytes = Buffer.from(hexBytes);
    hexBytes = [];
    if (state.skip) return;
    try { out += new TextDecoder(rtfCodepageLabel(codepage)).decode(bytes); }
    catch { out += bytes.toString("latin1"); }
  };
  let ignorable = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === "{") {
      flushHex();
      stack.push({ ...state });
      ignorable = false;
      continue;
    }
    if (c === "}") {
      flushHex();
      state = stack.pop() || { skip: false, uc: 1 };
      ignorable = false;
      continue;
    }
    if (c === "\r" || c === "\n") continue;
    if (c === "\\") {
      const next = raw[i + 1];
      if (next === undefined) break;
      if (next === "'" && /^[0-9a-fA-F]{2}/.test(raw.slice(i + 2, i + 4))) {
        hexBytes.push(parseInt(raw.slice(i + 2, i + 4), 16));
        i += 3;
        continue;
      }
      flushHex();
      if (next === "*") { ignorable = true; i++; continue; }
      if (next === "\\" || next === "{" || next === "}") { if (!state.skip) out += next; i++; continue; }
      if (next === "~") { if (!state.skip) out += " "; i++; continue; }
      if (next === "_") { if (!state.skip) out += "-"; i++; continue; }
      if (next === "-") { i++; continue; }
      if (next === "\r" || next === "\n") { if (!state.skip) out += "\n"; i++; continue; }
      if (/[a-zA-Z]/.test(next)) {
        let j = i + 1;
        while (j < raw.length && /[a-zA-Z]/.test(raw[j])) j++;
        const word = raw.slice(i + 1, j);
        let k = j;
        if (raw[k] === "-") k++;
        while (k < raw.length && /[0-9]/.test(raw[k])) k++;
        const hasParam = k > j && raw.slice(j, k) !== "-";
        const param = hasParam ? parseInt(raw.slice(j, k), 10) : null;
        if (raw[k] === " ") k++;
        i = k - 1;
        if (ignorable) { state.skip = true; ignorable = false; continue; }
        if (RTF_SKIP_DESTS.has(word)) { state.skip = true; continue; }
        if (word === "ansicpg" && param !== null) { codepage = param; continue; }
        if (word === "uc" && param !== null && param >= 0) { state.uc = param; continue; }
        if (word === "u" && param !== null) {
          if (!state.skip) {
            const code = param < 0 ? param + 65536 : param;
            out += String.fromCharCode(code);
          }
          // Skip `state.uc` fallback characters/hex-escapes following \uN.
          let skipped = 0;
          while (skipped < state.uc && i + 1 < raw.length) {
            const peek = raw[i + 1];
            if (peek === "{" || peek === "}") break;
            if (peek === "\\" && raw[i + 2] === "'" && /^[0-9a-fA-F]{2}/.test(raw.slice(i + 3, i + 5))) { i += 4; skipped++; continue; }
            if (peek === "\r" || peek === "\n") { i++; continue; }
            i++; skipped++;
          }
          continue;
        }
        if (state.skip) continue;
        if (word === "par" || word === "line") out += "\n";
        else if (word === "tab") out += "\t";
        else if (word === "emdash") out += "—";
        else if (word === "endash") out += "–";
        else if (word === "lquote") out += "‘";
        else if (word === "rquote") out += "’";
        else if (word === "ldblquote") out += "“";
        else if (word === "rdblquote") out += "”";
        else if (word === "bullet") out += "•";
        continue;
      }
      i++;
      continue;
    }
    flushHex();
    ignorable = false;
    if (!state.skip) out += c;
  }
  flushHex();
  return out.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function unescapePdfString(raw) {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c !== "\\") { out += c; continue; }
    const next = raw[++i];
    if (next === undefined) break;
    if (next === "\r") { if (raw[i + 1] === "\n") i++; continue; }
    if (next === "\n") continue;
    if (next === "n") out += "\n";
    else if (next === "r") out += "\r";
    else if (next === "t") out += "\t";
    else if (next === "b") out += "\b";
    else if (next === "f") out += "\f";
    else if (next >= "0" && next <= "7") {
      let oct = next;
      if (raw[i + 1] >= "0" && raw[i + 1] <= "7") oct += raw[++i];
      if (raw[i + 1] >= "0" && raw[i + 1] <= "7") oct += raw[++i];
      out += String.fromCharCode(parseInt(oct, 8) & 0xff);
    } else out += next;
  }
  return out;
}

function decodePdfUtf16Hex(hex) {
  const clean = hex.replace(/\s+/g, "");
  if (clean.length % 2 !== 0) return "";
  const bytes = Buffer.from(clean, "hex");
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return fsPaths.decodeTextWithBom(bytes);
  if (bytes.length >= 2 && bytes.length % 2 === 0) {
    try { return new TextDecoder("utf-16be").decode(bytes); } catch {}
  }
  return bytes.toString("latin1");
}

function parseToUnicodeCmap(text, cmap) {
  const bfchar = /beginbfchar([\s\S]*?)endbfchar/g;
  let m;
  while ((m = bfchar.exec(text))) {
    const pair = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
    let p;
    while ((p = pair.exec(m[1]))) cmap.set(p[1].toUpperCase(), decodePdfUtf16Hex(p[2]));
  }
  const bfrange = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((m = bfrange.exec(text))) {
    const range = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]+)>|\[([^\]]+)\])/g;
    let r;
    while ((r = range.exec(m[1]))) {
      const start = parseInt(r[1], 16), end = parseInt(r[2], 16), width = r[1].length;
      if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || end - start > 4096) continue;
      if (r[3]) {
        let dst = parseInt(r[3], 16);
        for (let code = start; code <= end; code++, dst++) {
          if (Number.isInteger(dst) && dst >= 0 && dst <= 0x10ffff) {
            cmap.set(code.toString(16).toUpperCase().padStart(width, "0"), String.fromCodePoint(dst));
          }
        }
      } else if (r[4]) {
        const items = [...r[4].matchAll(/<([0-9a-fA-F]+)>/g)].map((entry) => entry[1]);
        for (let code = start, idx = 0; code <= end && idx < items.length; code++, idx++) {
          cmap.set(code.toString(16).toUpperCase().padStart(width, "0"), decodePdfUtf16Hex(items[idx]));
        }
      }
    }
  }
}

function decodePdfHex(hex, cmap) {
  const clean = hex.replace(/\s+/g, "").toUpperCase();
  if (!clean) return "";
  if (cmap.size) {
    if (clean.length % 4 === 0) {
      let mapped = "", hits = 0;
      for (let i = 0; i < clean.length; i += 4) {
        const val = cmap.get(clean.slice(i, i + 4));
        if (val !== undefined) { mapped += val; hits++; }
      }
      if (hits > 0) return mapped;
    }
    if (clean.length % 2 === 0) {
      let mapped = "", hits = 0;
      for (let i = 0; i < clean.length; i += 2) {
        const val = cmap.get(clean.slice(i, i + 2));
        if (val !== undefined) { mapped += val; hits++; }
      }
      if (hits > 0) return mapped;
    }
  }
  const bytes = Buffer.from(clean.length % 2 ? `${clean}0` : clean, "hex");
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return fsPaths.decodeTextWithBom(bytes);
  return bytes.toString("latin1");
}

function extractPdfBtText(streamText, cmap) {
  const lines = [];
  let inText = false;
  let current = "";
  const flush = () => {
    const trimmed = current.replace(/[ \t]+/g, " ").trim();
    if (trimmed) lines.push(trimmed);
    current = "";
  };
  let stack = [];
  const readLiteral = (src, start) => {
    let depth = 1, i = start + 1;
    while (i < src.length && depth > 0) {
      if (src[i] === "\\") { i += 2; continue; }
      if (src[i] === "(") depth++;
      else if (src[i] === ")") depth--;
      i++;
    }
    return { value: unescapePdfString(src.slice(start + 1, i - 1)), end: i };
  };
  for (let i = 0; i < streamText.length; i++) {
    const c = streamText[i];
    if (c === "%") { const nl = streamText.indexOf("\n", i); i = nl < 0 ? streamText.length : nl; continue; }
    if (/\s/.test(c)) continue;
    if (c === "(") {
      const lit = readLiteral(streamText, i);
      if (inText) stack.push({ kind: "str", value: lit.value });
      i = lit.end - 1;
      continue;
    }
    if (c === "<" && streamText[i + 1] !== "<") {
      const close = streamText.indexOf(">", i + 1);
      if (close < 0) break;
      if (inText) stack.push({ kind: "hex", value: streamText.slice(i + 1, close) });
      i = close;
      continue;
    }
    if (c === "[") {
      const items = [];
      let j = i + 1;
      while (j < streamText.length && streamText[j] !== "]") {
        const ch = streamText[j];
        if (/\s/.test(ch)) { j++; continue; }
        if (ch === "(") { const lit = readLiteral(streamText, j); items.push({ kind: "str", value: lit.value }); j = lit.end; continue; }
        if (ch === "<" && streamText[j + 1] !== "<") {
          const close = streamText.indexOf(">", j + 1);
          if (close < 0) { j = streamText.length; break; }
          items.push({ kind: "hex", value: streamText.slice(j + 1, close) });
          j = close + 1; continue;
        }
        const num = /^-?\d+(?:\.\d+)?/.exec(streamText.slice(j));
        if (num) { items.push({ kind: "num", value: Number(num[0]) }); j += num[0].length; continue; }
        j++;
      }
      if (inText) stack.push({ kind: "arr", items });
      i = j;
      continue;
    }
    const token = /^[^\s()<>[\]{}/%]+/.exec(streamText.slice(i));
    if (!token) continue;
    const op = token[0];
    i += op.length - 1;
    if (op === "BT") { inText = true; stack = []; continue; }
    if (op === "ET") { flush(); inText = false; stack = []; continue; }
    if (!inText) continue;
    if (op === "Tj" || op === "'" || op === '"') {
      if (op === "'" || op === '"') flush();
      const item = stack.at(-1);
      if (item?.kind === "str") current += item.value;
      else if (item?.kind === "hex") current += decodePdfHex(item.value, cmap);
      stack = [];
    } else if (op === "TJ") {
      const arr = stack.at(-1);
      if (arr?.kind === "arr") {
        for (const item of arr.items) {
          if (item.kind === "str") current += item.value;
          else if (item.kind === "hex") current += decodePdfHex(item.value, cmap);
          else if (item.kind === "num" && item.value < -120 && current && !current.endsWith(" ")) current += " ";
        }
      }
      stack = [];
    } else if (op === "T*") {
      flush(); stack = [];
    } else if (op === "Td" || op === "TD") {
      const ty = Number(stack.at(-1)?.value);
      if (Number.isFinite(ty) && Math.abs(ty) > 1 && current) flush();
      stack = [];
    } else if (op === "Tm") {
      if (current) flush();
      stack = [];
    } else if (/^-?\d+(?:\.\d+)?$/.test(op)) {
      stack.push({ kind: "num", value: Number(op) });
    } else {
      stack = [];
    }
  }
  flush();
  return lines.join("\n");
}

function extractPrecedingPdfDict(raw, closeIdx) {
  const floor = Math.max(0, closeIdx - 4096);
  const windowStr = raw.slice(floor, closeIdx);
  let minIdx = floor;
  const boundaryRe = /\b(?:endobj|endstream)\b/g;
  let b;
  while ((b = boundaryRe.exec(windowStr))) minIdx = floor + b.index + b[0].length;
  let depth = 1;
  for (let i = closeIdx - 2; i >= minIdx; i--) {
    if (raw[i] === ">" && raw[i + 1] === ">") {
      depth++;
      i--;
    } else if (raw[i] === "<" && raw[i + 1] === "<") {
      depth--;
      if (depth === 0) return raw.slice(i, closeIdx + 2);
      i--;
    }
  }
  return null;
}

function extractPdfText(buffer) {
  const head = buffer.subarray(0, Math.min(buffer.length, 1024)).toString("latin1");
  if (!head.includes("%PDF-")) return { error: "unreadable" };
  const raw = buffer.toString("latin1");
  if (/\/Encrypt\b/.test(raw)) return { error: "unreadable" };
  const pageMatches = raw.match(/\/Type\s*\/Page\b(?!s)/g);
  let pages = pageMatches ? pageMatches.length : null;
  if (!pages) {
    const counts = [...raw.matchAll(/\/Count\s+(\d+)/g)].map((m) => Number(m[1])).filter(Number.isFinite);
    if (counts.length) pages = Math.max(...counts);
  }
  const streams = [];
  const streamRe = />>\s*stream\r?\n/g;
  let match;
  let budget = MAX_XML_BYTES;
  while ((match = streamRe.exec(raw)) && budget > 0) {
    const dataStart = match.index + match[0].length;
    const endIdx = raw.indexOf("endstream", dataStart);
    if (endIdx < 0) break;
    let dataEnd = endIdx;
    if (dataEnd > dataStart && buffer[dataEnd - 1] === 0x0a) dataEnd--;
    if (dataEnd > dataStart && buffer[dataEnd - 1] === 0x0d) dataEnd--;
    streamRe.lastIndex = endIdx + 9;
    const dict = extractPrecedingPdfDict(raw, match.index);
    if (!dict) continue;
    if (/\/Subtype\s*\/Image\b/.test(dict)) continue;
    if (/\/(?:DCTDecode|JPXDecode|JBIG2Decode|CCITTFaxDecode)\b/.test(dict)) continue;
    const slice = buffer.subarray(dataStart, dataEnd);
    let decoded = slice;
    if (/\/FlateDecode\b/.test(dict)) {
      try { decoded = zlib.inflateSync(slice, { maxOutputLength: budget }); }
      catch {
        try { decoded = zlib.inflateRawSync(slice, { maxOutputLength: budget }); } catch { continue; }
      }
    }
    budget -= decoded.length;
    streams.push(decoded.toString("latin1"));
  }
  const cmap = new Map();
  for (const s of streams) {
    if (s.includes("begincmap") || s.includes("beginbfchar") || s.includes("beginbfrange")) parseToUnicodeCmap(s, cmap);
  }
  const chunks = [];
  for (const s of streams) {
    if (!s.includes("BT")) continue;
    const text = extractPdfBtText(s, cmap);
    if (text) chunks.push(text);
  }
  return { pages, text: chunks.join("\n") };
}

/** Read a legacy Word 97-2003 OLE2 `.doc` via FIB + Clx piece table (or sniff ZIP/RTF/HTML saved as `.doc`). */
function extractOle2DocText(buffer) {
  if (buffer.length < 512) return null;
  const sectorShift = buffer.readUInt16LE(30);
  const sectorSize = 1 << sectorShift;
  if (sectorSize < 512 || sectorSize > 4096) return null;
  const firstDirSector = buffer.readInt32LE(48);
  const miniCutoff = buffer.readUInt32LE(56);
  const difatSectors = [];
  for (let i = 0; i < 109; i++) {
    const sec = buffer.readInt32LE(76 + i * 4);
    if (sec >= 0) difatSectors.push(sec);
  }
  let nextDifat = buffer.readInt32LE(68);
  for (let guard = 0; nextDifat >= 0 && guard < 128; guard++) {
    const off = (nextDifat + 1) * sectorSize;
    if (off + sectorSize > buffer.length) break;
    const count = (sectorSize / 4) - 1;
    for (let i = 0; i < count; i++) {
      const sec = buffer.readInt32LE(off + i * 4);
      if (sec >= 0) difatSectors.push(sec);
    }
    nextDifat = buffer.readInt32LE(off + count * 4);
  }
  const fat = [];
  for (const sec of difatSectors) {
    const off = (sec + 1) * sectorSize;
    if (off + sectorSize > buffer.length) break;
    for (let i = 0; i < sectorSize; i += 4) fat.push(buffer.readInt32LE(off + i));
  }
  const readChain = (startSec, limitBytes) => {
    const parts = [];
    let sec = startSec, total = 0;
    const seen = new Set();
    while (sec >= 0 && sec < fat.length && !seen.has(sec) && total < limitBytes) {
      seen.add(sec);
      const off = (sec + 1) * sectorSize;
      if (off + sectorSize > buffer.length) break;
      parts.push(buffer.subarray(off, off + sectorSize));
      total += sectorSize;
      sec = fat[sec];
    }
    return Buffer.concat(parts);
  };
  const dirBuf = readChain(firstDirSector, MAX_XML_BYTES);
  const streams = new Map();
  for (let off = 0; off + 128 <= dirBuf.length; off += 128) {
    const nameLen = dirBuf.readUInt16LE(off + 64);
    const type = dirBuf[off + 66];
    if (type !== 2 || nameLen < 2 || nameLen > 64) continue;
    const name = dirBuf.subarray(off, off + nameLen - 2).toString("utf16le");
    const startSec = dirBuf.readInt32LE(off + 116);
    const size = dirBuf.readUInt32LE(off + 120);
    if (size >= miniCutoff && size <= MAX_XML_BYTES) {
      streams.set(name, readChain(startSec, size + sectorSize).subarray(0, size));
    }
  }
  const wordDoc = streams.get("WordDocument");
  if (!wordDoc || wordDoc.length < 512) return null;
  const flags = wordDoc.readUInt16LE(10);
  const tableName = (flags & 0x0200) ? "1Table" : "0Table";
  const table = streams.get(tableName);
  if (!table) return null;
  const fcClx = wordDoc.readUInt32LE(418);
  const lcbClx = wordDoc.readUInt32LE(422);
  if (!lcbClx || fcClx + lcbClx > table.length) return null;
  let pos = fcClx;
  const end = fcClx + lcbClx;
  while (pos < end && table[pos] === 1) {
    if (pos + 3 > end) return null;
    const cbGrpprl = table.readUInt16LE(pos + 1);
    pos += 3 + cbGrpprl;
  }
  if (pos + 5 > end || table[pos] !== 2) return null;
  const lcb = table.readUInt32LE(pos + 1);
  pos += 5;
  if (pos + lcb > end || lcb < 12) return null;
  const n = Math.floor((lcb - 4) / 12);
  const pieces = [];
  for (let i = 0; i < n; i++) {
    const cpStart = table.readUInt32LE(pos + i * 4);
    const cpEnd = table.readUInt32LE(pos + (i + 1) * 4);
    const charCount = cpEnd - cpStart;
    if (charCount <= 0) continue;
    const pcdOff = pos + (n + 1) * 4 + i * 8;
    const fcValue = table.readUInt32LE(pcdOff + 2);
    const compressed = (fcValue & 0x40000000) !== 0;
    const byteOffset = compressed ? (fcValue & 0x3fffffff) / 2 : (fcValue & 0x3fffffff);
    const byteLen = compressed ? charCount : charCount * 2;
    if (byteOffset < 0 || byteOffset + byteLen > wordDoc.length) continue;
    const slice = wordDoc.subarray(byteOffset, byteOffset + byteLen);
    pieces.push(compressed ? new TextDecoder("windows-1252").decode(slice) : slice.toString("utf16le"));
  }
  return pieces.join("")
    .replace(/\x13[^\x15]*\x15/g, "")
    .replace(/\r/g, "\n")
    .replace(/\x07/g, "\t")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractDocText(buffer) {
  if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) return extractDocxText(buffer);
  const head = buffer.subarray(0, Math.min(buffer.length, 64)).toString("latin1").trimStart();
  if (head.startsWith("{\\rtf")) return extractRtfText(buffer);
  if (/^<!doctype\s+html|^<html\b|^<body\b/i.test(head)) return extractHtmlText(buffer);
  if (buffer.length >= 8 && buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0) return extractOle2DocText(buffer);
  return null;
}

async function convertDocumentWindows(real, file, fileType, { readFile = fs.promises.readFile } = {}) {
  const fail = (reason) => ({ ok: false, reason, path: file });
  let buffer;
  try { buffer = await readFile(real); } catch { return fail("not_found"); }
  if (!Buffer.isBuffer(buffer)) buffer = Buffer.from(buffer);
  const name = path.win32.basename(file);
  try {
    if (fileType === "pdf") {
      const extracted = extractPdfText(buffer);
      if (!extracted || extracted.error) return fail("unreadable");
      const bounded = boundText(extracted.text);
      if (!bounded.text.trim()) return fail("empty");
      const pages = Number.isFinite(Number(extracted.pages)) ? Math.max(0, Math.floor(Number(extracted.pages))) : null;
      return { ok: true, name, path: file, fileType, text: bounded.text, pages, truncated: bounded.truncated };
    }
    let text = null;
    if (fileType === "html" || fileType === "htm") text = extractHtmlText(buffer);
    else if (fileType === "docx") text = extractDocxText(buffer);
    else if (fileType === "odt") text = extractOdtText(buffer);
    else if (fileType === "rtf") text = extractRtfText(buffer);
    else if (fileType === "doc") text = extractDocText(buffer);
    if (text === null) return fail("unreadable");
    const bounded = boundText(text);
    if (!bounded.text.trim()) return fail("empty");
    return { ok: true, name, path: file, fileType, text: bounded.text, pages: null, truncated: bounded.truncated };
  } catch {
    return fail("unreadable");
  }
}

/**
 * Convert one staged document to text.
 * Resolves {ok:true, name, path, fileType, text, pages, truncated} or {ok:false, reason, path}; never throws for a bad
 * file. reason: invalid | not_staged | unsupported | not_found | not_file | too_large | refused | timeout | unreadable
 * | empty. `staged` (createStagedPaths) is required by the IPC: a path it never granted is `not_staged`, before any
 * stat. A caller in the main process converting its own copy (project knowledge) leaves it out.
 */
async function convertDocument(file, { platform = process.platform, spawn, internalRoots = [], staged, stat = fs.promises.stat,
  realpath = fs.promises.realpath, readHead = readHeadDefault, readFile = fs.promises.readFile, timeout = CONVERT_TIMEOUT_MS } = {}) {
  const fail = (reason) => ({ ok: false, reason, path: typeof file === "string" ? file : "" });
  const p = pathApi(platform);
  if (typeof file !== "string" || !file || file.includes("\0") || !p.isAbsolute(file)) return fail("invalid");
  if (fsPaths.isUncPath(file, { platform })) return fail("refused");
  if (staged !== undefined && !(typeof staged?.has === "function" && staged.has(file))) return fail("not_staged");
  const fileType = extensionOf(file, platform);
  if (!CONVERTIBLE_EXTENSIONS.includes(fileType)) return fail("unsupported");
  if (platform !== "darwin" && platform !== "win32") return fail("unsupported");
  let real, info;
  try { real = await realpath(file); info = await stat(real); }
  catch { return fail("not_found"); }
  if (platform === "win32") real = fsPaths.stripWinExtendedPrefix(real);
  if (fsPaths.isUncPath(real, { platform })) return fail("refused");
  if (!info.isFile()) return fail("not_file");
  if (info.size > MAX_INPUT_BYTES) return fail("too_large");
  for (const root of internalRoots) {
    if (typeof root !== "string" || !root) continue;
    let resolved = root;
    try { resolved = await realpath(root); } catch {}
    if (platform === "win32") resolved = fsPaths.stripWinExtendedPrefix(resolved);
    if (inside(real, resolved, platform) || inside(real, root, platform)) return fail("refused");
  }
  if (platform === "win32") return convertDocumentWindows(real, file, fileType, { readFile });
  const name = p.basename(file);
  if (PDF_EXTENSIONS.includes(fileType)) {
    const run = await collect(OSASCRIPT, ["-l", "JavaScript", "-e", PDF_SCRIPT, real, String(MAX_TEXT_CHARS)], { spawn, timeout });
    if (run.timedOut) return fail("timeout");
    let parsed = null;
    try { parsed = JSON.parse(run.stdout.trim()); } catch {}
    if (run.code !== 0 || !parsed || typeof parsed !== "object" || parsed.error) return fail("unreadable");
    const pages = Number.isFinite(Number(parsed.pages)) ? Math.max(0, Math.floor(Number(parsed.pages))) : null;
    const bounded = boundText(parsed.text);
    if (!bounded.text.trim()) return fail("empty");
    return { ok: true, name, path: file, fileType, text: bounded.text, pages, truncated: bounded.truncated };
  }
  const args = ["-convert", "txt", "-encoding", "UTF-8"];
  if ((fileType === "html" || fileType === "htm") && !(await htmlDeclaresCharset(real, readHead))) args.push("-inputencoding", "UTF-8");
  args.push("-stdout", real);
  const run = await collect(TEXTUTIL, args, { spawn, timeout });
  if (run.timedOut) return fail("timeout");
  if (!run.overflow && run.code !== 0) return fail("unreadable");
  const bounded = boundText(run.stdout, { overflow: run.overflow });
  if (!bounded.text.trim()) return fail("empty");
  return { ok: true, name, path: file, fileType, text: bounded.text, pages: null, truncated: bounded.truncated };
}

/**
 * Capture the main display into `directory` as a PNG attachment: {path, name: "screenshot.png", size, type}.
 * Throws when the capture fails (the renderer shows the official "Could not capture screen.").
 */
async function captureScreenshot({ directory, platform = process.platform, spawn, desktopCapturer, screen, timeout = CAPTURE_TIMEOUT_MS,
  writeFile = fs.promises.writeFile, mkdir = fs.promises.mkdir, stat = fs.promises.stat, unlink = fs.promises.unlink } = {}) {
  if (typeof directory !== "string" || !path.isAbsolute(directory)) throw new Error("Could not capture screen");
  await mkdir(directory, { recursive: true });
  const target = path.join(directory, `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}-screenshot.png`);
  if (platform === "darwin") {
    const run = await collect(SCREENCAPTURE, ["-x", "-m", "-t", "png", target], { spawn, timeout, maxBytes: 65536 });
    let size = 0;
    try { size = (await stat(target)).size; } catch {}
    if (run.timedOut || run.code !== 0 || !size) { try { await unlink(target); } catch {} throw new Error("Could not capture screen"); }
    return { path: target, name: SCREENSHOT_NAME, size, type: "image/png" };
  }
  if (!desktopCapturer?.getSources) throw new Error("Could not capture screen");
  const display = screen?.getPrimaryDisplay?.();
  const scale = display?.scaleFactor || 1;
  const width = Math.round((display?.size?.width || 1920) * scale), height = Math.round((display?.size?.height || 1080) * scale);
  const sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width, height } });
  const source = (sources || []).find((entry) => String(entry.display_id) === String(display?.id)) || sources?.[0];
  const bytes = source?.thumbnail && !source.thumbnail.isEmpty?.() ? source.thumbnail.toPNG() : null;
  if (!bytes || !bytes.length) throw new Error("Could not capture screen");
  await writeFile(target, bytes, { flag: "wx" });
  return { path: target, name: SCREENSHOT_NAME, size: bytes.length, type: "image/png" };
}

module.exports = {
  CONVERTIBLE_EXTENSIONS, PDF_EXTENSIONS, TEXTUTIL_EXTENSIONS, MAX_INPUT_BYTES, MAX_TEXT_CHARS, CONVERT_TIMEOUT_MS,
  CAPTURE_TIMEOUT_MS, SCREENSHOT_NAME, PDF_SCRIPT, STAGED_LIMIT,
  extensionOf, isConvertiblePath, boundText, collect, createStagedPaths, convertDocument, captureScreenshot,
};
