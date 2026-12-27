// Pure VT100/ANSI screen emulator + structured transcript parser for `agy --remote-agent`
// running with per-session inline settings (`altScreenMode: "never"`, `verbosity: "high"`).
// Shared by Electron main (`antigravity-cloud-service.cjs`) and Node tests.

import { isInteractiveCloudSlashCommand, normalizeCloudLiveStatusKey } from "./antigravity-cloud-model.mjs";

const MAX_SCROLLBACK_ROWS = 4000;
const EMPTY_CELL = Object.freeze({
  ch: " ",
  w: 1,
  bold: false,
  italic: false,
  dim: false,
  underline: false,
  fg: null,
  bg: null,
  link: null,
});

function makeEmptyRow(cols) {
  const row = new Array(cols).fill(EMPTY_CELL);
  row.wrapped = false;
  row._writtenEnd = 0;
  row._plain = "";
  row._raw = "";
  row._runs = null;
  return row;
}

function touchRow(row) {
  row._plain = null;
  row._raw = null;
  row._runs = null;
  row._clippedPanel = false;
}

function isSafeOscLinkUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed || /[\x00-\x1f\x7f]/.test(trimmed)) return false;
  let parsed;
  try { parsed = new URL(trimmed); } catch { return false; }
  if (parsed.protocol === "http:" || parsed.protocol === "https:") {
    return parsed.username === "" && parsed.password === "";
  }
  return parsed.protocol === "file:";
}

// Fast East Asian wide + combining width check (matches terminal column layout for CJK, emoji, box drawing).
function isCombiningCodePoint(cp) {
  return (
    (cp >= 0x0300 && cp <= 0x036f) ||
    (cp >= 0x1ab0 && cp <= 0x1aff) ||
    (cp >= 0x1dc0 && cp <= 0x1dff) ||
    (cp >= 0x20d0 && cp <= 0x20ff) ||
    (cp >= 0xfe00 && cp <= 0xfe0f) ||
    (cp >= 0xfe20 && cp <= 0xfe2f) ||
    cp === 0x200d
  );
}

function isWideCodePoint(cp) {
  return (
    cp >= 0x1100 && (
      cp <= 0x115f ||
      cp === 0x2329 || cp === 0x232a ||
      (cp >= 0x2e80 && cp <= 0x303e) ||
      (cp >= 0x3040 && cp <= 0x33bf) ||
      (cp >= 0x3400 && cp <= 0x4dbf) ||
      (cp >= 0x4e00 && cp <= 0xa4cf) ||
      (cp >= 0xa960 && cp <= 0xa97c) ||
      (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xfe10 && cp <= 0xfe19) ||
      (cp >= 0xfe30 && cp <= 0xfe6b) ||
      (cp >= 0xff01 && cp <= 0xff60) ||
      (cp >= 0xffe0 && cp <= 0xffe6) ||
      (cp >= 0x1f300 && cp <= 0x1f9ff) ||
      (cp >= 0x20000 && cp <= 0x3fffd)
    )
  );
}

function codePointWidth(cp) {
  if (cp < 32 || (cp >= 0x7f && cp < 0xa0) || isCombiningCodePoint(cp)) return 0;
  return isWideCodePoint(cp) ? 2 : 1;
}

export function rowRawText(row) {
  if (!Array.isArray(row)) return "";
  if (typeof row._raw === "string") return row._raw;
  const limit = Number.isInteger(row._writtenEnd) ? Math.min(row.length, row._writtenEnd) : row.length;
  let out = "";
  for (let i = 0; i < limit; i++) {
    const ch = row[i]?.ch;
    if (ch) out += ch;
  }
  row._raw = out;
  return out;
}

export function rowPlainText(row) {
  if (!Array.isArray(row)) return "";
  if (typeof row._plain === "string") return row._plain;
  const plain = rowRawText(row).replace(/\s+$/, "");
  row._plain = plain;
  return plain;
}

function sameCellStyle(a, b) {
  return (
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.dim === b.dim &&
    a.underline === b.underline &&
    a.fg === b.fg &&
    a.bg === b.bg &&
    a.link === b.link
  );
}

export function rowStyledRuns(row, precomputedPlain = null) {
  if (!Array.isArray(row)) return [];
  if (precomputedPlain === null && Array.isArray(row._runs)) return row._runs;
  const plain = precomputedPlain !== null ? precomputedPlain : rowPlainText(row);
  if (!plain) {
    if (precomputedPlain === null) row._runs = [];
    return [];
  }
  const runs = [];
  let cur = null;
  let visibleLen = 0;
  const limit = Number.isInteger(row._writtenEnd) ? Math.min(row.length, row._writtenEnd) : row.length;
  for (let i = 0; i < limit; i++) {
    const cell = row[i];
    if (!cell || !cell.ch) continue;
    visibleLen += cell.ch.length;
    if (visibleLen > plain.length) break;
    if (cur && sameCellStyle(cur, cell)) {
      cur.text += cell.ch;
    } else {
      cur = {
        text: cell.ch,
        bold: cell.bold,
        italic: cell.italic,
        dim: cell.dim,
        underline: cell.underline,
        fg: cell.fg,
        bg: cell.bg,
        link: cell.link,
      };
      runs.push(cur);
    }
  }
  if (precomputedPlain === null) row._runs = runs;
  return runs;
}

/**
 * Stateful VT100/ANSI screen + scrollback emulator tuned for Antigravity CLI inline output.
 * Handles CSI cursor movement (A/B/C/D/E/F/G/H/f/Z), erase (J/K/X), insert/delete lines (L/M),
 * SGR colors & text attributes, ESC M (Reverse Index), ESC D/E, OSC 8 hyperlinks, OSC 9;4 progress
 * states, wide characters, and VT100 deferred autowrap.
 */
export function createVtScreen({ cols = 120, rows = 50, maxScrollback = MAX_SCROLLBACK_ROWS } = {}) {
  let width = Math.max(20, Math.min(400, Math.floor(cols || 120)));
  let height = Math.max(5, Math.min(200, Math.floor(rows || 50)));
  let scrollback = [];
  let scrollbackHead = 0;
  let grid = Array.from({ length: height }, () => makeEmptyRow(width));
  let r = 0;
  let c = 0;
  let wrapPending = false;
  let savedCursor = { r: 0, c: 0 };
  let style = {
    bold: false,
    italic: false,
    dim: false,
    underline: false,
    fg: null,
    bg: null,
    link: null,
  };
  let osc94 = { state: "hidden", code: 0, progress: null };
  let carry = "";
  let discardMode = null; // null | "csi" | "osc" | "str"
  let discardEsc = false;
  let lastPrinted = null;
  let inAltScreen = false;
  let normalScreen = null;
  let totalScrolledOut = 0;
  let eraseSeq = 0;
  let lastFullEraseAbsRow = -1;
  let lastFullEraseSeq = 0;
  let lastErasedPromptTexts = [];
  let confirmedEraseAbsRow = -1;
  let confirmedEraseSeq = 0;
  let rejectedEraseSeq = 0;
  let awaitingResizeErase = false;
  let replayTail = null;
  const replayedRows = new WeakSet();

  function pushScrollback(row) {
    scrollback.push(row);
    totalScrolledOut += 1;
    const activeLen = scrollback.length - scrollbackHead;
    if (activeLen > maxScrollback) {
      scrollbackHead = scrollback.length - maxScrollback;
      if (scrollbackHead >= 1024) {
        scrollback = scrollback.slice(scrollbackHead);
        scrollbackHead = 0;
      }
    }
  }

  function scrollUp() {
    if (!inAltScreen) {
      pushScrollback(grid[0]);
    }
    grid.shift();
    grid.push(makeEmptyRow(width));
  }

  function scrollDown() {
    grid.pop();
    grid.unshift(makeEmptyRow(width));
  }

  function newline(wrapped = false) {
    wrapPending = false;
    r += 1;
    if (r >= height) {
      r = height - 1;
      scrollUp();
    }
    grid[r].wrapped = wrapped;
  }

  function applySgrColor(targetKey, mode, parts, startIdx) {
    if (mode === 5 && startIdx < parts.length) {
      style[targetKey] = `256:${parts[startIdx]}`;
      return 1;
    }
    if (mode === 2) {
      if (startIdx + 3 < parts.length) {
        // ISO 8613-6 colon form with colorspace id: 38:2:cs:R:G:B
        style[targetKey] = `rgb:${parts[startIdx + 1]},${parts[startIdx + 2]},${parts[startIdx + 3]}`;
        return 4;
      }
      if (startIdx + 2 < parts.length) {
        style[targetKey] = `rgb:${parts[startIdx]},${parts[startIdx + 1]},${parts[startIdx + 2]}`;
        return 3;
      }
    }
    return 0;
  }

  function applySgr(params, rawTokens) {
    if (params.startsWith(">") || params.startsWith("?")) return;
    const tokens = rawTokens.length ? rawTokens : ["0"];
    for (let k = 0; k < tokens.length; k++) {
      const tok = tokens[k];
      if (tok.includes(":")) {
        const sub = tok.split(":").map((part) => (/^\d+$/.test(part) ? Number.parseInt(part, 10) : 0));
        const head = sub[0] || 0;
        if (head === 38 || head === 48) {
          applySgrColor(head === 38 ? "fg" : "bg", sub[1] || 0, sub, 2);
        } else if (head === 4) {
          style.underline = (sub[1] ?? 1) !== 0;
        }
        // SGR 58:... underline color colon form is safely ignored without resetting styles.
        continue;
      }
      const v = /^\d+$/.test(tok) ? Number.parseInt(tok, 10) : 0;
      if (v === 0) {
        style.bold = false;
        style.italic = false;
        style.dim = false;
        style.underline = false;
        style.fg = null;
        style.bg = null;
      } else if (v === 1) {
        style.bold = true;
      } else if (v === 2) {
        style.dim = true;
      } else if (v === 3) {
        style.italic = true;
      } else if (v === 4) {
        style.underline = true;
      } else if (v === 22) {
        style.bold = false;
        style.dim = false;
      } else if (v === 23) {
        style.italic = false;
      } else if (v === 24) {
        style.underline = false;
      } else if ((v >= 30 && v <= 37) || (v >= 90 && v <= 97)) {
        style.fg = String(v);
      } else if (v === 39) {
        style.fg = null;
      } else if ((v >= 40 && v <= 47) || (v >= 100 && v <= 107)) {
        style.bg = String(v);
      } else if (v === 49) {
        style.bg = null;
      } else if ((v === 38 || v === 48) && k + 1 < tokens.length) {
        const key = v === 38 ? "fg" : "bg";
        const mode = /^\d+$/.test(tokens[k + 1]) ? Number.parseInt(tokens[k + 1], 10) : 0;
        if (mode === 5 && k + 2 < tokens.length) {
          const idx = /^\d+$/.test(tokens[k + 2]) ? Number.parseInt(tokens[k + 2], 10) : 0;
          style[key] = `256:${idx}`;
          k += 2;
        } else if (mode === 2 && k + 4 < tokens.length) {
          const rr = /^\d+$/.test(tokens[k + 2]) ? Number.parseInt(tokens[k + 2], 10) : 0;
          const gg = /^\d+$/.test(tokens[k + 3]) ? Number.parseInt(tokens[k + 3], 10) : 0;
          const bb = /^\d+$/.test(tokens[k + 4]) ? Number.parseInt(tokens[k + 4], 10) : 0;
          style[key] = `rgb:${rr},${gg},${bb}`;
          k += 4;
        }
      } else if (v === 58 && k + 1 < tokens.length) {
        // SGR 58 underline color (58;5;n or 58;2;r;g;b): consume parameters cleanly without misinterpreting them as SGR codes.
        const mode = /^\d+$/.test(tokens[k + 1]) ? Number.parseInt(tokens[k + 1], 10) : 0;
        if (mode === 5 && k + 2 < tokens.length) k += 2;
        else if (mode === 2 && k + 4 < tokens.length) k += 4;
      } else if (v === 59) {
        // Default underline color (no-op).
      }
    }
  }

  function handleOsc(body) {
    if (body.startsWith("8;")) {
      const first = body.indexOf(";");
      const second = body.indexOf(";", first + 1);
      const uri = second >= 0 ? body.slice(second + 1) : "";
      style.link = uri && isSafeOscLinkUrl(uri) ? uri : null;
      return;
    }
    if (body.startsWith("9;4;")) {
      const parts = body.slice(4).split(";");
      const code = Number.parseInt(parts[0] || "0", 10);
      const progress = parts[1] !== undefined ? Number.parseInt(parts[1], 10) : null;
      let state = "hidden";
      if (code === 1) state = "normal";
      else if (code === 2) state = "error";
      else if (code === 3) state = "indeterminate";
      else if (code === 4) state = "warning";
      osc94 = {
        state,
        code: Number.isFinite(code) ? code : 0,
        progress: Number.isFinite(progress) ? progress : null,
      };
    }
  }

  function previousCellIndex() {
    if (wrapPending) {
      return grid[r][c]?.ch === "" && c >= 1 ? c - 1 : c;
    }
    if (c > 0) {
      return grid[r][c - 1]?.ch === "" && c >= 2 ? c - 2 : c - 1;
    }
    return -1;
  }

  function putCell(glyph, w) {
    awaitingResizeErase = false;
    if (wrapPending || c + w > width) {
      c = 0;
      newline(true);
    }
    const row = grid[r];
    // Clean up orphaned companion half if overwriting either half of an existing wide character.
    if (row[c]?.w === 0 && row[c]?.ch === "" && c > 0) {
      row[c - 1] = EMPTY_CELL;
    } else if (row[c]?.w === 2 && w === 1 && c + 1 < width) {
      row[c + 1] = EMPTY_CELL;
    }
    if (w === 2 && c + 1 < width && row[c + 1]?.w === 2 && c + 2 < width) {
      row[c + 2] = EMPTY_CELL;
    }
    row[c] = {
      ch: glyph,
      w,
      bold: style.bold,
      italic: style.italic,
      dim: style.dim,
      underline: style.underline,
      fg: style.fg,
      bg: style.bg,
      link: style.link,
    };
    if (w === 2 && c + 1 < width) {
      row[c + 1] = {
        ch: "",
        w: 0,
        bold: style.bold,
        italic: style.italic,
        dim: style.dim,
        underline: style.underline,
        fg: style.fg,
        bg: style.bg,
        link: style.link,
      };
    }
    const endCol = Math.min(width, c + w);
    if (endCol > row._writtenEnd) row._writtenEnd = endCol;
    touchRow(row);
    lastPrinted = { ch: glyph, w };
    c += w;
    if (c >= width) {
      c = width - 1;
      wrapPending = true;
    }
  }

  function write(chunk) {
    if (!chunk) return;
    const raw = carry + String(chunk);
    carry = "";
    const n = raw.length;
    let i = 0;

    while (i < n) {
      if (discardMode) {
        if (discardMode === "csi") {
          while (i < n) {
            const code = raw.charCodeAt(i);
            i += 1;
            if (code >= 0x40 && code <= 0x7e) {
              discardMode = null;
              break;
            }
          }
          continue;
        }
        // "osc" ends on BEL (\x07) or ST (\x1b\\); "str" (DCS/APC/PM/SOS) ends on ST (\x1b\\).
        while (i < n) {
          const chDisc = raw[i];
          i += 1;
          if (discardEsc) {
            discardEsc = false;
            if (chDisc === "\\") {
              discardMode = null;
              break;
            }
          }
          if (discardMode === "osc" && chDisc === "\x07") {
            discardMode = null;
            break;
          }
          if (chDisc === "\x1b") {
            discardEsc = true;
          }
        }
        continue;
      }

      const ch = raw[i];
      if (ch === "\x1b") {
        if (i + 1 >= n) {
          carry = raw.slice(i);
          break;
        }
        const next = raw[i + 1];
        if (next === "[") {
          let j = i + 2;
          while (j < n) {
            const code = raw.charCodeAt(j);
            if (code >= 0x40 && code <= 0x7e) break;
            j += 1;
          }
          if (j >= n) {
            if (n - i < 128) carry = raw.slice(i);
            else discardMode = "csi";
            break;
          }
          const params = raw.slice(i + 2, j);
          const cmd = raw[j];
          i = j + 1;
          const pclean = params.replace(/^[?><!=]+/, "");
          const rawTokens = pclean ? pclean.split(";") : [];
          const nums = rawTokens.map((part) => (/^\d+$/.test(part) ? Number.parseInt(part, 10) : 0));
          const p1 = nums[0] || 0;

          if (cmd === "m") {
            applySgr(params, rawTokens);
          } else if (params.startsWith("?") && (cmd === "h" || cmd === "l")) {
            if (nums.some((num) => num === 1049 || num === 1047 || num === 47)) {
              if (cmd === "h" && !inAltScreen) {
                normalScreen = {
                  grid,
                  r,
                  c,
                  wrapPending,
                  savedCursor: { ...savedCursor },
                  style: { ...style },
                };
                grid = Array.from({ length: height }, () => makeEmptyRow(width));
                r = 0;
                c = 0;
                wrapPending = false;
                inAltScreen = true;
              } else if (cmd === "l" && inAltScreen && normalScreen) {
                grid = normalScreen.grid;
                r = Math.max(0, Math.min(height - 1, normalScreen.r));
                c = Math.max(0, Math.min(width - 1, normalScreen.c));
                wrapPending = normalScreen.wrapPending;
                savedCursor = normalScreen.savedCursor;
                style = { ...normalScreen.style };
                normalScreen = null;
                inAltScreen = false;
              }
            }
          } else if (cmd === "A") {
            wrapPending = false;
            r = Math.max(0, r - (p1 || 1));
          } else if (cmd === "B") {
            wrapPending = false;
            r = Math.min(height - 1, r + (p1 || 1));
          } else if (cmd === "C") {
            wrapPending = false;
            c = Math.min(width - 1, c + (p1 || 1));
          } else if (cmd === "D") {
            wrapPending = false;
            c = Math.max(0, c - (p1 || 1));
          } else if (cmd === "E") {
            wrapPending = false;
            r = Math.min(height - 1, r + (p1 || 1));
            c = 0;
          } else if (cmd === "F") {
            wrapPending = false;
            r = Math.max(0, r - (p1 || 1));
            c = 0;
          } else if (cmd === "G" || cmd === "`") {
            wrapPending = false;
            c = Math.max(0, Math.min(width - 1, (p1 || 1) - 1));
          } else if (cmd === "d") {
            wrapPending = false;
            r = Math.max(0, Math.min(height - 1, (p1 || 1) - 1));
          } else if (cmd === "Z") {
            wrapPending = false;
            const cnt = p1 || 1;
            for (let t = 0; t < cnt; t++) {
              c = c > 0 ? Math.max(0, Math.floor((c - 1) / 8) * 8) : 0;
            }
          } else if (cmd === "H" || cmd === "f") {
            wrapPending = false;
            const rr = (nums[0] || 1) - 1;
            const cc = (nums[1] || 1) - 1;
            r = Math.max(0, Math.min(height - 1, rr));
            c = Math.max(0, Math.min(width - 1, cc));
          } else if (cmd === "J") {
            if (p1 === 0) {
              for (let x = c; x < width; x++) grid[r][x] = EMPTY_CELL;
              grid[r]._writtenEnd = Math.min(grid[r]._writtenEnd, c);
              touchRow(grid[r]);
              for (let y = r + 1; y < height; y++) grid[y] = makeEmptyRow(width);
            } else if (p1 === 1) {
              for (let y = 0; y < r; y++) grid[y] = makeEmptyRow(width);
              for (let x = 0; x <= c && x < width; x++) grid[r][x] = EMPTY_CELL;
              touchRow(grid[r]);
            } else if (p1 === 2) {
              if (!inAltScreen) {
                replayTail = null;
                if (awaitingResizeErase && scrollback.length > scrollbackHead) {
                  const first = grid.findIndex(row => rowPlainText(row).trim());
                  if (first >= 0 && !isUserPromptRow(grid[first], rowPlainText(grid[first]))) {
                    replayTail = grid.slice(0, first + 1).map(rowPlainText);
                  }
                }
                awaitingResizeErase = false;
                const erasedPrompts = [];
                for (let y = 0; y < height; y++) {
                  const plain = rowPlainText(grid[y]);
                  if (plain && isUserPromptRow(grid[y], plain)) {
                    const norm = normalizePromptCompare(plain.replace(/^\s*>\s?/, ""));
                    if (norm && norm.toLowerCase() !== "/clear") erasedPrompts.push(norm);
                  }
                }
                lastErasedPromptTexts = erasedPrompts;
              }
              for (let y = 0; y < height; y++) grid[y] = makeEmptyRow(width);
              if (!inAltScreen) {
                eraseSeq += 1;
                lastFullEraseAbsRow = totalScrolledOut;
                lastFullEraseSeq = eraseSeq;
              }
            } else if (p1 === 3 && !inAltScreen) {
              awaitingResizeErase = false;
              replayTail = null;
              scrollback = [];
              scrollbackHead = 0;
              eraseSeq += 1;
              lastFullEraseAbsRow = totalScrolledOut;
              lastFullEraseSeq = eraseSeq;
              lastErasedPromptTexts = [];
              confirmedEraseAbsRow = totalScrolledOut;
              confirmedEraseSeq = eraseSeq;
              rejectedEraseSeq = 0;
            }
          } else if (cmd === "K") {
            if (p1 === 0) {
              for (let x = c; x < width; x++) grid[r][x] = EMPTY_CELL;
              grid[r]._writtenEnd = Math.min(grid[r]._writtenEnd, c);
              touchRow(grid[r]);
            } else if (p1 === 1) {
              for (let x = 0; x <= c && x < width; x++) grid[r][x] = EMPTY_CELL;
              touchRow(grid[r]);
            } else if (p1 === 2) {
              grid[r] = makeEmptyRow(width);
            }
          } else if (cmd === "X") {
            const cnt = p1 || 1;
            for (let x = c; x < Math.min(width, c + cnt); x++) grid[r][x] = EMPTY_CELL;
            touchRow(grid[r]);
          } else if (cmd === "L") {
            const cnt = Math.min(height - r, p1 || 1);
            for (let t = 0; t < cnt; t++) {
              grid.splice(r, 0, makeEmptyRow(width));
              grid.pop();
            }
          } else if (cmd === "M") {
            const cnt = Math.min(height - r, p1 || 1);
            for (let t = 0; t < cnt; t++) {
              grid.splice(r, 1);
              grid.push(makeEmptyRow(width));
            }
          } else if (cmd === "S") {
            const cnt = Math.min(height, p1 || 1);
            for (let t = 0; t < cnt; t++) scrollUp();
          } else if (cmd === "T") {
            const cnt = Math.min(height, p1 || 1);
            for (let t = 0; t < cnt; t++) scrollDown();
          } else if (cmd === "b") {
            if (lastPrinted) {
              const cnt = Math.min(width * 4, p1 || 1);
              const rep = lastPrinted;
              for (let t = 0; t < cnt; t++) putCell(rep.ch, rep.w);
            }
          } else if (cmd === "s") {
            savedCursor = { r, c };
          } else if (cmd === "u" && !params) {
            r = Math.max(0, Math.min(height - 1, savedCursor.r));
            c = Math.max(0, Math.min(width - 1, savedCursor.c));
            wrapPending = false;
          }
          continue;
        }
        if (next === "]") {
          let j = i + 2;
          let found = false;
          let end = j;
          while (j < n) {
            if (raw[j] === "\x07") {
              end = j;
              j += 1;
              found = true;
              break;
            }
            if (raw[j] === "\x1b" && j + 1 < n && raw[j + 1] === "\\") {
              end = j;
              j += 2;
              found = true;
              break;
            }
            j += 1;
          }
          if (!found) {
            if (n - i < 2048) {
              carry = raw.slice(i);
            } else {
              discardMode = "osc";
              discardEsc = raw[n - 1] === "\x1b";
            }
            break;
          }
          handleOsc(raw.slice(i + 2, end));
          i = j;
          continue;
        }
        // DCS (\x1bP), APC (\x1b_), PM (\x1b^), SOS (\x1bX): consume string payload until ST (\x1b\\).
        if (next === "P" || next === "_" || next === "^" || next === "X") {
          let j = i + 2;
          let found = false;
          while (j < n) {
            if (raw[j] === "\x1b" && j + 1 < n && raw[j + 1] === "\\") {
              j += 2;
              found = true;
              break;
            }
            j += 1;
          }
          if (!found) {
            if (n - i < 2048) {
              carry = raw.slice(i);
            } else {
              discardMode = "str";
              discardEsc = raw[n - 1] === "\x1b";
            }
            break;
          }
          i = j;
          continue;
        }
        if (next === "M") {
          wrapPending = false;
          if (r > 0) r -= 1;
          else scrollDown();
          i += 2;
          continue;
        }
        if (next === "D") {
          newline();
          i += 2;
          continue;
        }
        if (next === "E") {
          c = 0;
          newline();
          i += 2;
          continue;
        }
        if (next === "7") {
          savedCursor = { r, c };
          i += 2;
          continue;
        }
        if (next === "8") {
          r = Math.max(0, Math.min(height - 1, savedCursor.r));
          c = Math.max(0, Math.min(width - 1, savedCursor.c));
          wrapPending = false;
          i += 2;
          continue;
        }
        if (next === "(" || next === ")" || next === "*" || next === "+") {
          if (i + 2 >= n) {
            carry = raw.slice(i);
            break;
          }
          i += 3;
          continue;
        }
        i += 2;
        continue;
      }

      if (ch === "\r") {
        wrapPending = false;
        c = 0;
        i += 1;
        continue;
      }
      if (ch === "\n") {
        newline();
        i += 1;
        continue;
      }
      if (ch === "\b") {
        wrapPending = false;
        c = Math.max(0, c - 1);
        i += 1;
        continue;
      }
      if (ch === "\t") {
        wrapPending = false;
        c = Math.min(width - 1, (Math.floor(c / 8) + 1) * 8);
        i += 1;
        continue;
      }

      // Carry a trailing UTF-16 high surrogate split across chunk boundaries.
      const cu = raw.charCodeAt(i);
      if (cu >= 0xd800 && cu <= 0xdbff && i + 1 >= n) {
        carry = raw[i];
        break;
      }

      const cp = raw.codePointAt(i);
      const step = cp > 0xffff ? 2 : 1;
      const glyph = raw.slice(i, i + step);
      i += step;

      const w = codePointWidth(cp);
      if (w === 0) {
        // Attach combining marks / ZWJ / variation selectors to the preceding cell (including at right margin).
        if (isCombiningCodePoint(cp)) {
          const prevIdx = previousCellIndex();
          if (prevIdx >= 0) {
            const prev = grid[r][prevIdx];
            if (prev && prev !== EMPTY_CELL) {
              grid[r][prevIdx] = { ...prev, ch: prev.ch + glyph };
              touchRow(grid[r]);
            }
          }
        }
        continue;
      }

      // Join ZWJ emoji sequences (e.g. 👨‍👩‍👧‍👦) and emoji skin-tone modifiers into the preceding emoji cell.
      const prevIdx = previousCellIndex();
      if (prevIdx >= 0) {
        const prev = grid[r][prevIdx];
        if (prev && prev !== EMPTY_CELL && (prev.ch.endsWith("\u200d") || (cp >= 0x1f3fb && cp <= 0x1f3ff))) {
          grid[r][prevIdx] = { ...prev, ch: prev.ch + glyph };
          touchRow(grid[r]);
          continue;
        }
      }

      putCell(glyph, w);
    }
  }

  function resizeGrid(sourceGrid, nextW, nextH, cursorRow, pushToScrollback) {
    const resized = sourceGrid.map((row) => {
      let nextRow;
      if (row.length === nextW) {
        nextRow = row;
      } else if (row.length > nextW) {
        nextRow = row.slice(0, nextW);
        nextRow.wrapped = Boolean(row.wrapped);
        nextRow._writtenEnd = Math.min(nextW, row._writtenEnd ?? row.length);
        touchRow(nextRow);
        // A narrower xterm can cut the /help tab strip in the middle of a
        // word. Keep only the pre-resize classification until the next edit.
        nextRow._clippedPanel = row._clippedPanel || PRIVATE_MENU_RE.test(rowPlainText(row).trim());
      } else {
        nextRow = [...row, ...new Array(nextW - row.length).fill(EMPTY_CELL)];
        nextRow.wrapped = Boolean(row.wrapped);
        nextRow._writtenEnd = row._writtenEnd ?? row.length;
        nextRow._plain = row._plain;
        nextRow._raw = row._raw;
        nextRow._runs = row._runs;
        nextRow._clippedPanel = row._clippedPanel;
      }
      return nextRow;
    });
    let nextR = cursorRow;
    if (resized.length > nextH) {
      // Standard VT/xterm shrink: drop trailing empty rows from the bottom first
      // before pushing non-empty top rows into scrollback.
      let lastNonEmpty = nextR;
      for (let idx = resized.length - 1; idx >= 0; idx--) {
        if (rowPlainText(resized[idx])) {
          lastNonEmpty = Math.max(lastNonEmpty, idx);
          break;
        }
      }
      while (resized.length > nextH && resized.length - 1 > lastNonEmpty) {
        resized.pop();
      }
      while (resized.length > nextH) {
        const top = resized.shift();
        if (pushToScrollback) {
          pushScrollback(top);
        }
        nextR = Math.max(0, nextR - 1);
      }
    }
    while (resized.length < nextH) {
      resized.push(makeEmptyRow(nextW));
    }
    return { rows: resized, r: Math.max(0, Math.min(nextH - 1, nextR)) };
  }

  function resize(newCols, newRows) {
    const nextW = Math.max(20, Math.min(400, Math.floor(newCols || width)));
    const nextH = Math.max(5, Math.min(200, Math.floor(newRows || height)));
    if (nextW === width && nextH === height) return;
    awaitingResizeErase = !inAltScreen;
    const mainRes = resizeGrid(grid, nextW, nextH, r, !inAltScreen);
    grid = mainRes.rows;
    r = mainRes.r;
    if (inAltScreen && normalScreen) {
      const normRes = resizeGrid(normalScreen.grid, nextW, nextH, normalScreen.r, true);
      normalScreen.grid = normRes.rows;
      normalScreen.r = normRes.r;
      normalScreen.c = Math.max(0, Math.min(nextW - 1, normalScreen.c));
    }
    width = nextW;
    height = nextH;
    c = Math.max(0, Math.min(width - 1, c));
    wrapPending = false;
  }

  function reset() {
    awaitingResizeErase = false;
    replayTail = null;
    scrollback = [];
    scrollbackHead = 0;
    grid = Array.from({ length: height }, () => makeEmptyRow(width));
    r = 0;
    c = 0;
    wrapPending = false;
    savedCursor = { r: 0, c: 0 };
    style = { bold: false, italic: false, dim: false, underline: false, fg: null, bg: null, link: null };
    osc94 = { state: "hidden", code: 0, progress: null };
    carry = "";
    discardMode = null;
    discardEsc = false;
    lastPrinted = null;
    inAltScreen = false;
    normalScreen = null;
    totalScrolledOut = 0;
    eraseSeq = 0;
    lastFullEraseAbsRow = -1;
    lastFullEraseSeq = 0;
    lastErasedPromptTexts = [];
    confirmedEraseAbsRow = -1;
    confirmedEraseSeq = 0;
    rejectedEraseSeq = 0;
  }

  function getBaseAbsRow() {
    const sbLen = scrollback.length - scrollbackHead;
    return totalScrolledOut - sbLen;
  }

  function getEraseBoundary() {
    const absRow = confirmedEraseAbsRow >= 0 ? confirmedEraseAbsRow : lastFullEraseAbsRow;
    if (absRow < 0) return -1;
    const rel = absRow - getBaseAbsRow();
    return rel >= 0 ? rel : 0;
  }

  function getEraseState() {
    const baseAbs = getBaseAbsRow();
    const toRel = (absRow) => (absRow < 0 ? -1 : Math.max(0, absRow - baseAbs));
    return {
      baseAbs,
      lastAbsRow: lastFullEraseAbsRow,
      lastSeq: lastFullEraseSeq,
      lastRel: toRel(lastFullEraseAbsRow),
      lastErasedPromptTexts: [...lastErasedPromptTexts],
      confirmedAbsRow: confirmedEraseAbsRow,
      confirmedSeq: confirmedEraseSeq,
      confirmedRel: toRel(confirmedEraseAbsRow),
      rejectedSeq: rejectedEraseSeq,
    };
  }

  function confirmEraseBoundary(absRow = lastFullEraseAbsRow, seq = lastFullEraseSeq) {
    if (seq > confirmedEraseSeq && absRow >= 0) {
      confirmedEraseAbsRow = absRow;
      confirmedEraseSeq = seq;
    }
  }

  function rejectEraseBoundary(seq = lastFullEraseSeq) {
    if (seq > rejectedEraseSeq) {
      rejectedEraseSeq = seq;
    }
  }

  function getRows() {
    const activeGrid = inAltScreen && normalScreen ? normalScreen.grid : grid;
    const sbLen = scrollback.length - scrollbackHead;
    let gridEnd = activeGrid.length;
    while (gridEnd > 0 && !rowPlainText(activeGrid[gridEnd - 1])) gridEnd -= 1;
    if (gridEnd === 0) {
      let sbEnd = scrollback.length;
      while (sbEnd > scrollbackHead && !rowPlainText(scrollback[sbEnd - 1])) sbEnd -= 1;
      return scrollback.slice(scrollbackHead, sbEnd);
    }
    const all = new Array(sbLen + gridEnd);
    for (let idx = 0; idx < sbLen; idx++) all[idx] = scrollback[scrollbackHead + idx];
    for (let idx = 0; idx < gridEnd; idx++) all[sbLen + idx] = activeGrid[idx];
    return all;
  }

  function maskResizeReplay(rows, texts, baseAbs) {
    // SIGWINCH can push the start of a turn into scrollback before CSI 2J
    // repaints it. Match a styled prompt through the first nonblank row
    // across the old viewport boundary. During a split write only suppress
    // the matching prefix provisionally, so no duplicate turn ID is issued.
    const edge = lastFullEraseAbsRow - baseAbs;
    if (replayTail && edge > 0 && edge < rows.length && isUserPromptRow(rows[edge], texts[edge])) {
      for (let i = edge - 1; i >= 0 && !replayedRows.has(rows[i]); i--) {
        if (texts[i] !== texts[edge] || !isUserPromptRow(rows[i], texts[i])) continue;
        const count = edge - i;
        let matched = 0;
        while (matched < count + replayTail.length && edge + matched < rows.length) {
          const expected = matched < count ? texts[i + matched] : replayTail[matched - count];
          const actual = texts[edge + matched];
          if (expected !== actual) {
            if (edge + matched === rows.length - 1 && expected.startsWith(actual)) break;
            matched = -1;
            break;
          }
          matched++;
        }
        if (matched < 0) continue;
        if (matched === count + replayTail.length) {
          for (let j = i; j < edge; j++) replayedRows.add(rows[j]);
          replayTail = null;
        } else {
          for (let j = i; j < edge; j++) { rows[j] = []; texts[j] = ""; }
        }
        break;
      }
    }
    // Keep physical row offsets intact for prompt cutoffs and /clear.
    for (let i = 0; i < rows.length; i++) {
      if (replayedRows.has(rows[i])) { rows[i] = []; texts[i] = ""; }
    }
  }

  return {
    write,
    resize,
    reset,
    getRows,
    maskResizeReplay,
    getEraseBoundary,
    getEraseState,
    confirmEraseBoundary,
    rejectEraseBoundary,
    getSize: () => ({ cols: width, rows: height }),
    getOsc94: () => ({ ...osc94 }),
  };
}

// ---------- Structured Transcript Extraction ----------

const RULE_RE = /^─{20,}$/;
const SPINNER_RE = /^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏⣾⣽⣻⢿⡿⣟⣯⣷]\s*(.*)$/;
const CTRL_O_HINT_RE = /\s*\(ctrl\+o to (?:expand|collapse)\)\s*$/i;
const STANDALONE_CTRL_O_HINT_RE = /^\s*\(ctrl\+o\s+to\s+(?:expand|collapse)\)\s*$/i;
const TOOL_HEAD_RE = /^([●⏺⬤○◉✓✔✗✖×⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏⣾⣽⣻⢿⡿⣟⣯⣷])\s+([A-Za-z][A-Za-z0-9_.:/-]*)(.*)$/;
const MULTIWORD_TOOL_HEAD_RE = /^([●⏺⬤○◉✓✔✗✖×⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏⣾⣽⣻⢿⡿⣟⣯⣷])\s+(Run\s+(?:shell\s+)?command|Read\s+file|View\s+file|Write\s+(?:to\s+)?file|Edit\s+file|List\s+directory|Search\s+files|Web\s+search|Web\s+fetch|Update\s+steps|Run\s+workflow|Ask\s+question|Exit\s+plan\s+mode|Enter\s+plan\s+mode|Invoke\s+subagent)(?=\s*\(|$)(.*)$/i;
const MULTIWORD_TOOL_MAP = Object.freeze({
  "run command": "Bash",
  "run shell command": "Bash",
  "read file": "Read",
  "view file": "Read",
  "write file": "Write",
  "write to file": "Write",
  "edit file": "Edit",
  "list directory": "LS",
  "search files": "Grep",
  "web search": "WebSearch",
  "web fetch": "WebFetch",
  "update steps": "update_steps",
  "run workflow": "run_workflow",
  "ask question": "ask_question",
  "exit plan mode": "exit_plan_mode",
  "enter plan mode": "enter_plan_mode",
  "invoke subagent": "invoke_subagent",
});
const TRAILING_TOOL_META_RE = /^(?:(?:\([^)]*\)|\[[^\]]*\]|[·•]\s*[^·•\n]{1,32}|[+-]\d+|\d+(?:\.\d+)?(?:ms|s|m)\b)\s*)+$/i;
const STANDALONE_THINKING_RE = /^Thinking(?:\.{3}|…)?$/i;
const THOUGHT_PROCESS_HEADER_RE = /^(?:[▸▾▶▼]\s*)?Thought\s+Process(?:\s*(?:,\s*[\d,.]+\s*(?:tokens?|words?|chars?|steps?)\b|[·•]\s*.*|\(ctrl\+o[^)]*\)|:\s*))*$/i;
const THOUGHT_FOR_LINE_RE = /^(?:[▸▾▶▼]\s*)?Thought\s+for\s+(?:(?:\d+\s*h\s*)?(?:\d+\s*m\s*)?\d+(?:\.\d+)?\s*(?:ms|s|m|sec(?:ond)?s?|min(?:ute)?s?)|a\s+few\s+seconds|<\s*1s)\b(?:\s*(?:,\s*[\d,.]+\s*(?:tokens?|words?|chars?|steps?)\b|[·•]\s*[^(\n]*|\(ctrl\+o[^)]*\)))*$/i;
const THOUGHT_HEADER_RE = /^(?:(?:[▸▾▶▼]\s*)?(?:Thought\s+Process(?:\s*(?:,\s*[\d,.]+\s*(?:tokens?|words?|chars?|steps?)\b|[·•]\s*.*|\(ctrl\+o[^)]*\)|:\s*))*|Thought\s+for\s+(?:(?:\d+\s*h\s*)?(?:\d+\s*m\s*)?\d+(?:\.\d+)?\s*(?:ms|s|m|sec(?:ond)?s?|min(?:ute)?s?)|a\s+few\s+seconds|<\s*1s)\b(?:\s*(?:,\s*[\d,.]+\s*(?:tokens?|words?|chars?|steps?)\b|[·•]\s*[^(\n]*|\(ctrl\+o[^)]*\)))*)|∴\s+\S.*)$/i;
const EXPANDED_THOUGHT_PROCESS_RE = /^[▾▼]\s*Thought\s+Process(?:\s*(?:,\s*[\d,.]+\s*(?:tokens?|words?|chars?|steps?)\b|[·•]\s*.*|\(ctrl\+o[^)]*\)|:\s*))*$/i;
const COLLAPSED_THOUGHT_PROCESS_RE = /^[▸▶]\s*Thought\s+Process(?:\s*(?:,\s*[\d,.]+\s*(?:tokens?|words?|chars?|steps?)\b|[·•]\s*.*|\(ctrl\+o[^)]*\)|:\s*))*$/i;
const EXPANDED_THOUGHT_FOR_RE = /^[▾▼]\s*Thought\s+for\s+(?:(?:\d+\s*h\s*)?(?:\d+\s*m\s*)?\d+(?:\.\d+)?\s*(?:ms|s|m|sec(?:ond)?s?|min(?:ute)?s?)|a\s+few\s+seconds|<\s*1s)\b(?:\s*(?:,\s*[\d,.]+\s*(?:tokens?|words?|chars?|steps?)\b|[·•]\s*[^(\n]*|\(ctrl\+o[^)]*\)))*$/i;
const COLLAPSED_THOUGHT_FOR_RE = /^[▸▶]\s*Thought\s+for\s+(?:(?:\d+\s*h\s*)?(?:\d+\s*m\s*)?\d+(?:\.\d+)?\s*(?:ms|s|m|sec(?:ond)?s?|min(?:ute)?s?)|a\s+few\s+seconds|<\s*1s)\b(?:\s*(?:,\s*[\d,.]+\s*(?:tokens?|words?|chars?|steps?)\b|[·•]\s*[^(\n]*|\(ctrl\+o[^)]*\)))*$/i;
const THOUGHT_DURATION_RE = /Thought\s+for\s+(?:(\d+)\s*m\s*)?(\d+(?:\.\d+)?)\s*(ms|s)\b/i;
const INTERRUPTED_LINE_RE = /^\s*⎿\s*Interrupted\b/i;
const CLEAR_RECEIPT_RE = /^\s*⎿\s*(?:Cleared\s+conversation|Conversation\s+cleared)\b/i;
const SLASH_EXIT_LINE_RE = /^\s*⎿\s*(?:Exited\s+\/\S+\s+command\b|Switched\s+model\b|Model\s+set\s+to\b|Effort\s+set\s+to\b|Permissions?\s+updated\b)/i;
const UNKNOWN_CMD_LINE_RE = /^\s*(?:>\s*)?(Unknown command:\s*\S.*)$/i;
const BANNER_LINE_RE = /^\s*[▄▀█■▓▒░]{2,}|^ {0,2}Welcome to the Antigravity CLI\b|^ {0,2}Antigravity CLI\s+\d|^ {0,2}remote workspace\s*$/;
const BANNER_HEADER_RE = /^ {0,2}(?:Welcome to the Antigravity CLI\b|Antigravity CLI\s+\d|remote workspace\s*$)/i;
const BANNER_META_HEADER_RE = /(?:Welcome to the Antigravity CLI\b|Antigravity CLI\s+\d|\bremote workspace\s*$)/i;
const BANNER_EMAIL_RE = /^\s*(?:[▄▀█■▓▒░\s]*)?[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\s*\([^)]*\))?\s*$/;
const BANNER_MODEL_RE = /^\s*(?:[▄▀█■▓▒░\s]*)?(?:Gemini|Claude|GPT)\s+[\w.-]+(?:\s+\([^)]+\))?\s*$/i;
const STATUS_BAR_RE = /^\s*(?:\?\s+for\s+shortcuts\s*)?(?:(?:(?:press\s+)?esc\s+to\s+(?:cancel|interrupt|stop)|ctrl\+c\s+to\s+(?:cancel|interrupt|exit)|shift\+tab(?:\s+to\s+[^\s·•|]+(?:\s+[^\s·•|]+)*)?|accept\s+edits|plan(?:\s+mode)?|auto|bypass(?:\s+permissions)?)\s*(?:[·•|]\s*)?)*remote\s*[·•]\s*.+$|^\s*(?:press\s+)?esc\s+to\s+(?:cancel|interrupt|stop)(?:\s*(?:[·•|]\s*|\s+)(?:remote|local|ctrl\+|shift\+|tab|alt\+|gemini|claude|gpt|auto|plan|accept|bypass|sandbox|thinking|working|running|\d+(?:\.\d+)?[sm]|high|medium|low|xhigh|max)\b.*|\s*)$/i;
const MODE_CYCLE_HINT_RE = /^\s*(?:Accept-edits\s+mode:\s+file\s+edits\s+auto-approved|Plan\s+mode:\s+research\s*&\s*plan\s+only|Auto\s+mode:\s+edits\s*&\s*safe\s+commands\s+auto-approved|Best-of-N\s+mode:\s+parallel\s+arms,\s*\/model\s+to\s+pick\s+models)(?:\s*\(shift\+tab\s+to\s+cycle\))?\s*$/i;
// Only strip single-column TUI config footer hints (e.g. `  | /config.`), never multi-column Markdown pipe tables.
const CONFIG_FOOTER_RE = /^\s*[|│┃]\s*\/(?:config|help|projects|resume|settings)\b[^|│┃]*$/i;
const BARE_PROMPT_RE = /^\s*(?:>|❯|›)\s*$/;
const PICKER_OVERLAY_HEADER_RE = /^\s*(?:Projects|Resume(?:\s+conversation)?|Conversations|Switch\s+Model|Set\s+Effort|Permissions(?:\s*[—–-].*)?|Select\s+(?:project|model|effort|conversation))\s*$/i;
const PICKER_OVERLAY_LINE_RE = /^\s*(?:Type to search\b|Search:\s*.*|Keyboard:\s*(?:↑\/↓|←\/→)|allowlist\s*\(\d+\)|denylist\s*\(\d+\)|asklist\s*\(\d+\)|(?:>\s*)?\+\s*New project\.\.\.|Loading\s+(?:projects|conversations)\.\.\.)/i;
const TIP_LINE_RE = /^\s*[└├]\s*Tip:/;
const TOAST_LINE_RE = /^\s*[┃│]\s+(?:Auto is now|Press Shift\+Tab|esc to dismiss)/;
const NAV_HINT_RE = /↑\/↓\s*Navigate|←\/→\s*(?:Effort|Navigate|Select|Adjust)|enter\s*Confirm|esc\s*(?:to\s*)?(?:cancel|dismiss|deny|close)/i;
const PROMPT_NAV_HINT_RE = /↑\/↓\s*(?:Navigate|\/\s*tab)|enter\s*(?:Confirm|Submit)|space\s*(?:to\s*)?toggle|y\/enter\s*confirm|n\/esc\s*cancel|(?:press\s+)?esc\s*(?:to\s*)?(?:cancel|dismiss|deny)\b/i;
const ESC_DISABLED_HINT_RE = /\besc\s*(?:disabled|not\s+allowed)\b/i;
const PANEL_BOX_TOP_RE = /^\s*[╭┌][─━]+\s+([^\n─━╮┐]+?)\s+[─━]+[╮┐]\s*$/;
const ERROR_PANEL_TITLE_RE = /\b(?:Error|Rate\s*Limit|Quota|Auth(?:entication)?|Connection|Reconnecting|Warning)\b/i;
const BTW_PANEL_TITLE_RE = /^\/btw\b|\bSide\s+Question\b/i;
const TABLE_TOP_BORDER_RE = /^\s*[┌╭][─━═]*[┬┳┼][─━═┬┳┼]*[┐╮]\s*$/;
const TABLE_MID_BORDER_RE = /^\s*[├╟╞][─━═]*[┼╋╬][─━═┼╋╬]*[┤╢╡]\s*$/;
const TABLE_BOT_BORDER_RE = /^\s*[└╰][─━═]*[┴┻┼][─━═┴┻┼]*[┘╯]\s*$/;
const TABLE_BORDERLESS_SEP_RE = /^\s*[─━═]+(?:\s*[┼╋╬]\s*[─━═]+)+\s*$/;
const PROMPT_BOX_TOP_RE = /^\s*[╭┌][─━═]+(?:[^\n]*[─━═]+)?[╮┐]\s*$/;
const PROMPT_BOX_BOT_RE = /^\s*[╰└][─━═]+(?:[^\n]*[─━═]+)?[╯┘]\s*$/;
const PROMPT_BOX_DIV_RE = /^\s*[├╟╞][─━═]+[┤╢╡]\s*$/;
const PROMPT_BOX_SIDE_RE = /^\s*[│┃] ?([^│┃]*?)\s*[│┃]\s*$/;

const BASH_TOOLS = new Set(["bash", "shell", "terminal", "run_command", "runcommand", "exec_command", "run_shell_command", "run_code"]);
const READ_TOOLS = new Set(["read", "read_file", "readfile", "view", "view_file", "view_file_outline", "view_code_item", "read_file_outline", "view_file_content"]);
const WRITE_TOOLS = new Set(["write", "write_file", "writefile", "create_file", "write_to_file"]);
const EDIT_TOOLS = new Set(["edit", "edit_file", "editfile", "multiedit", "replace", "replace_file_content", "multi_replace_file_content"]);
const GREP_TOOLS = new Set(["grep", "grep_search", "search", "search_file_content"]);
const GLOB_TOOLS = new Set(["glob", "find", "find_by_name"]);
const LS_TOOLS = new Set(["ls", "list", "list_dir", "list_directory"]);
const WEB_SEARCH_TOOLS = new Set(["websearch", "web_search", "search_web", "google_web_search"]);
const WEB_FETCH_TOOLS = new Set(["webfetch", "web_fetch", "read_url", "read_url_content", "fetch_url"]);
const TODO_TOOLS = new Set(["todowrite", "todo_write", "update_steps", "write_todos"]);
const PLAN_EXIT_TOOLS = new Set(["exitplanmode", "exit_plan_mode", "plan_exit"]);
const PLAN_ENTER_TOOLS = new Set(["enterplanmode", "enter_plan_mode", "plan_enter"]);
const SUBAGENT_TOOLS = new Set(["task", "agent", "invoke_subagent", "define_subagent", "manage_subagents", "swarm"]);
const SKILL_TOOLS = new Set(["skill"]);
const ASK_QUESTION_TOOLS = new Set(["askuserquestion", "ask_user_question", "ask_question"]);
const SEND_MESSAGE_TOOLS = new Set(["send_message", "sendmessage"]);
const TASK_OUTPUT_TOOLS = new Set(["command_status", "send_command_input", "taskoutput", "task_output"]);
const WORKFLOW_TOOLS = new Set(["run_workflow", "workflow"]);
const SCHEDULE_TOOLS = new Set(["schedule", "croncreate", "cron_create"]);
const TASK_MANAGE_TOOLS = new Set(["manage_task", "taskupdate", "task_update", "taskcreate", "task_create", "taskget", "task_get", "tasklist", "task_list", "taskstop", "task_stop"]);
const KNOWN_TOOL_NAMES = new Set([
  ...BASH_TOOLS, ...READ_TOOLS, ...WRITE_TOOLS, ...EDIT_TOOLS,
  ...GREP_TOOLS, ...GLOB_TOOLS, ...LS_TOOLS, ...WEB_SEARCH_TOOLS, ...WEB_FETCH_TOOLS,
  ...TODO_TOOLS, ...PLAN_EXIT_TOOLS, ...PLAN_ENTER_TOOLS, ...SUBAGENT_TOOLS,
  ...SKILL_TOOLS, ...ASK_QUESTION_TOOLS, ...SEND_MESSAGE_TOOLS, ...TASK_OUTPUT_TOOLS,
  ...WORKFLOW_TOOLS, ...SCHEDULE_TOOLS, ...TASK_MANAGE_TOOLS,
  "notebookedit", "mcp",
]);
const BLUE_256_INDICES = new Set([
  12, 14, 20, 21, 25, 26, 27, 31, 32, 33, 37, 38, 39,
  44, 45, 62, 63, 67, 68, 69, 73, 74, 75, 81, 105, 110, 111, 117,
]);
const RED_256_INDICES = new Set([
  1, 9, 52, 88, 124, 125, 160, 161, 162, 167, 168, 196, 197, 198, 203, 204, 210,
]);
const CODE_START_HEURISTIC_RE = /^ {4,}(?:\$\s|#!|#{1,6}\s+\S|import\s|export\s|const\s|let\s|var\s|function\s|async\s+function\s|def\s|class\s|return\b|if\s*\(|for\s*\(|while\s*\(|pub\s+(?:fn|struct|enum|trait|impl|mod|use)\b|(?:fn|struct|enum|trait|impl)\s+\w|use\s+[a-z0-9_]+::|package\s+\w+|func\s|<!DOCTYPE\b|\{|\}|\[|\]|<\/?[A-Za-z]|\/\/|\/\*|(?:SELECT|CREATE|INSERT|UPDATE|DELETE|ALTER|WITH)\s|diff --git|@@\s)/i;

function hash32(text) {
  let h = 0x811c9dc5;
  const s = String(text || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

function normalizePromptCompare(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function normalizeEcho(text) {
  return String(text || "").trim().replace(/[^\S\n]+/g, " ");
}

function echoMatches(echo, submitted) {
  if (echo === submitted) return true;
  // Plan mode inserts /plan. A terminal line break may represent either
  // whitespace or a split token. Never ignore spaces inside a physical row.
  const clean = echo.replace(/^\/plan\s+/, "");
  if (clean === submitted) return true;
  if (!clean.includes("\n") && !submitted.includes("\n")) return false;
  // After two SIGWINCH events both strings can have newlines at different
  // positions. Only let a physical break stand for an absent/ordinary space.
  let a = 0, b = 0;
  while (a < clean.length || b < submitted.length) {
    if (clean[a] === "\n" || submitted[b] === "\n") {
      while (clean[a] === "\n" || clean[a] === " ") a++;
      while (submitted[b] === "\n" || submitted[b] === " ") b++;
    } else if (clean[a++] !== submitted[b++]) return false;
  }
  return true;
}

function promptsMatchText(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (echoMatches(a, b)) return true;
  const pa = a.slice(0, 40);
  if (pa.length >= 20 && b.startsWith(pa)) return true;
  const pb = b.slice(0, 40);
  return pb.length >= 20 && a.startsWith(pb);
}

/**
 * Stateful content-anchored turn/item identity registry for a Cloud session.
 * Keeps turn IDs stable across >4,000-row scrollback trims, SIGWINCH redraws, and optimistic->PTY echo.
 */
export function createCloudIdState(sessionId = "cloud") {
  let nextTurnSeq = 0;
  let preTurnId = null;
  const history = []; // { normText, turnId, optimistic }

  function allocateOptimisticTurn(text) {
    const normText = normalizePromptCompare(text);
    nextTurnSeq += 1;
    const turnId = `${sessionId}:turn-${nextTurnSeq}`;
    history.push({ normText, turnId, optimistic: true });
    return { turnId, itemId: `${turnId}:user:1` };
  }

  function getPreTurnId() {
    if (!preTurnId) preTurnId = `${sessionId}:turn-0`;
    return preTurnId;
  }

  function resolveParsedTurnIds(parsedPromptTexts) {
    if (!Array.isArray(parsedPromptTexts) || parsedPromptTexts.length === 0) return [];
    const norms = parsedPromptTexts.map(normalizeEcho);
    let bestStart = -1;
    let bestScore = -1;
    for (let start = 0; start < history.length; start++) {
      if (!echoMatches(norms[0], history[start].normText)) continue;
      let score = 0;
      let hIdx = start;
      for (let pIdx = 0; pIdx < norms.length && hIdx < history.length; pIdx++) {
        for (let scan = hIdx; scan < history.length; scan++) {
          if (echoMatches(norms[pIdx], history[scan].normText)) {
            score += 1;
            hIdx = scan + 1;
            break;
          }
        }
      }
      // Prefer highest match count; on tie (e.g. duplicate prompt after scrollback eviction), prefer later suffix anchor.
      if (score > bestScore || (score === bestScore && !history[start].optimistic && start > bestStart)) {
        bestScore = score;
        bestStart = start;
      }
    }

    const resolved = new Array(norms.length);
    let hCursor = bestStart >= 0 ? bestStart : history.length;
    for (let pIdx = 0; pIdx < norms.length; pIdx++) {
      const norm = norms[pIdx];
      let matchedIdx = -1;
      for (let scan = hCursor; scan < history.length; scan++) {
        if (echoMatches(norm, history[scan].normText)) {
          matchedIdx = scan;
          break;
        }
      }
      if (matchedIdx >= 0) {
        history[matchedIdx].optimistic = false;
        if (!norm.includes("\n") && history[matchedIdx].normText.includes("\n")) {
          history[matchedIdx].normText = norm;
        }
        resolved[pIdx] = history[matchedIdx].turnId;
        hCursor = matchedIdx + 1;
      } else {
        nextTurnSeq += 1;
        const turnId = `${sessionId}:turn-${nextTurnSeq}`;
        history.push({ normText: norm, turnId, optimistic: false });
        resolved[pIdx] = turnId;
        hCursor = history.length;
      }
    }
    return resolved;
  }

  function reset() {
    nextTurnSeq = 0;
    preTurnId = null;
    history.length = 0;
  }

  return {
    allocateOptimisticTurn,
    getPreTurnId,
    resolveParsedTurnIds,
    reset,
  };
}

/**
 * Classify Cloud CLI error messages into OpenClaude's canonical TurnError shape
 * (`{ message, category, codexErrorInfo, status?, nonFatalWarning? }`) so
 * `rendererTurnErrors` and `CodeTranscriptRenderer` display accurate error guidance and retry actions.
 */
export function classifyCloudTurnError(message, { title = "", nonFatalWarning = false } = {}) {
  const cleanMsg = String(message || "").trim();
  const cleanTitle = String(title || "").trim();
  const combined = cleanTitle ? `${cleanTitle}: ${cleanMsg}` : cleanMsg;
  const extra = nonFatalWarning ? { nonFatalWarning: true } : {};

  if (/(?:context\s*(?:window|length|limit)|token\s*limit\s*(?:exceeded|reached)|maximum\s*context|prompt\s*is\s*too\s*long|too\s*many\s*tokens)/i.test(combined)) {
    return { message: cleanMsg, category: "context_length", codexErrorInfo: "contextWindowExceeded", ...extra };
  }
  if (/(?:\b401\b|\bunauthenticated\b|\bunauthorized\b|\bauthentication\s*(?:failed|error|required)\b|\bnot\s+signed\s+in\b|\bsession\s+expired\b|\blogin\s+required\b|\binvalid\s+(?:credentials|token)\b)/i.test(combined) || /\bauth(?:entication)?\b/i.test(cleanTitle)) {
    return { message: cleanMsg, category: "auth", codexErrorInfo: "unauthorized", status: 401, ...extra };
  }
  if (/(?:\b403\b|\bpermission[_\s]denied\b|\bforbidden\b|\baccess\s+denied\b)/i.test(combined)) {
    return { message: cleanMsg, category: "permission", codexErrorInfo: { httpConnectionFailed: { httpStatusCode: 403 } }, status: 403, ...extra };
  }
  // Plan / daily quota limits stay intentionally statusless per turn-error-model.mjs:170-175.
  if (/(?:third[- ]party\s+quota\s+reached|quota\s+(?:exceeded|reached|exhausted|limit)|usage\s+limit\s+(?:exceeded|reached)|daily\s+(?:quota|limit)|weekly\s+(?:quota|limit))/i.test(combined) || /\bquota\b/i.test(cleanTitle)) {
    return { message: cleanMsg, category: "rate_limit", codexErrorInfo: "usageLimitExceeded", ...extra };
  }
  if (/(?:\b429\b|\bresource[_\s]exhausted\b|\brate[\s_-]?limit(?:ed|s|\s+exceeded)?\b|\btoo\s+many\s+requests\b)/i.test(combined) || /\brate\s*limit\b/i.test(cleanTitle)) {
    return { message: cleanMsg, category: "server_rate_limit", codexErrorInfo: "rateLimitExceeded", status: 429, ...extra };
  }
  if (/(?:\b529\b|\boverloaded\b|\bservice\s+is\s+busy\b|\bcapacity\s+exhausted\b)/i.test(combined)) {
    return { message: cleanMsg, category: "overloaded", codexErrorInfo: "serverOverloaded", status: 529, ...extra };
  }
  const serverCodeMatch = /\b(500|502|503|504)\b/.exec(combined);
  if (serverCodeMatch || /\b(?:internal\s+server\s+error|bad\s+gateway|service\s+unavailable|gateway\s+timeout)\b/i.test(combined)) {
    const code = serverCodeMatch
      ? Number(serverCodeMatch[1])
      : /service\s+unavailable/i.test(combined)
        ? 503
        : /bad\s+gateway/i.test(combined)
          ? 502
          : /gateway\s+timeout/i.test(combined)
            ? 504
            : 500;
    return { message: cleanMsg, category: "server_error", codexErrorInfo: { httpConnectionFailed: { httpStatusCode: code } }, status: code, ...extra };
  }
  if (/(?:\bnetwork\b|\bconnection\s*(?:failed|lost|refused|reset|closed|unavailable|temporarily|hiccup)\b|\breconnecting\b|\bdisconnect(?:ed|ion)?\b|\beconnreset\b|\beconnrefused\b|\benotfound\b|\btimed?\s*out\b|\btimeout\b|\bfetch\s+failed\b)/i.test(combined) || /\b(?:connection|reconnecting)\b/i.test(cleanTitle)) {
    return { message: cleanMsg, category: "network", codexErrorInfo: { httpConnectionFailed: { httpStatusCode: null } }, ...extra };
  }
  if (/(?:\b400\b|\bbad\s+request\b|\binvalid[_\s](?:argument|request)\b)/i.test(combined)) {
    return { message: cleanMsg, category: "invalid_request", codexErrorInfo: "badRequest", status: 400, ...extra };
  }
  return { message: cleanMsg, category: "runtime", codexErrorInfo: null, ...extra };
}

function isBlockArtRow(text) {
  // Real agy ASCII logo rows start with optional indentation followed immediately by block-art glyphs
  // (never inline prose like `  Progress: ████░░░░ 50%` or code literals like `    '████░░░░'`).
  if (!/^\s*[▄▀█■▓▒░]/.test(text)) return false;
  const leadBlock = /^\s*([▄▀█■▓▒░ ]+)/.exec(text)?.[1] || "";
  const count = (leadBlock.match(/[▄▀█■▓▒░]/g) || []).length;
  if (count >= 2) return true;
  return /(?:Antigravity CLI\s+\d|remote workspace|Google AI\s|Gemini\s+\d)/i.test(text);
}

function isRedErrorFg(fg) {
  if (!fg) return false;
  if (fg === "31" || fg === "91") return true;
  if (fg.startsWith("256:")) {
    const idx = Number.parseInt(fg.slice(4), 10);
    return RED_256_INDICES.has(idx);
  }
  if (fg.startsWith("rgb:")) {
    const [r, g, b] = fg.slice(4).split(",").map((n) => Number.parseInt(n, 10));
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return false;
    return r >= 150 && r > g + 45 && r > b + 45;
  }
  return false;
}

function escapeMarkdownNoticeText(text) {
  return String(text || "").replace(/([\\*_`[\]<>~])/g, "\\$1");
}

function isBluePromptFg(fg) {
  if (!fg) return false;
  if (fg === "34" || fg === "94" || fg === "36" || fg === "96") return true;
  if (fg.startsWith("256:")) {
    const idx = Number.parseInt(fg.slice(4), 10);
    return BLUE_256_INDICES.has(idx);
  }
  if (fg.startsWith("rgb:")) {
    const [r, g, b] = fg.slice(4).split(",").map((n) => Number.parseInt(n, 10));
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return false;
    return b >= 120 && b > r + 25;
  }
  return false;
}

function isSpinnerGlyph(ch) {
  return /[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏⣾⣽⣻⢿⡿⣟⣯⣷○]/.test(ch);
}

function isErrorGlyph(ch) {
  return /[✗✖×]/.test(ch);
}

function isSyntaxColoredRun(run) {
  if (!run || !run.text || !run.text.trim()) return false;
  return Boolean(
    run.bg !== null ||
    (run.fg && (run.fg.startsWith("256:") || run.fg.startsWith("rgb:") || (run.fg !== "39" && run.fg !== "90"))),
  );
}

function firstNonEmptyRun(row, precomputedPlain = null) {
  const runs = rowStyledRuns(row, precomputedPlain);
  for (let i = 0; i < runs.length; i++) {
    if (runs[i].text.trim().length > 0) return runs[i];
  }
  return null;
}

function isUserPromptRow(row, text) {
  const trimmedLeft = text.replace(/^\s+/, "");
  if (!trimmedLeft.startsWith("> ")) return false;
  const first = firstNonEmptyRun(row, text);
  if (!first) return false;
  // agy styles submitted user prompts as bold blue (`bold && fg === "34"` or 256/rgb blue), distinct from input box (`fg === "94"` plain `>`).
  return Boolean(first.bold && isBluePromptFg(first.fg));
}

function isChromaCodeRow(row, text, { inCodeBlock = false, afterListItemWithoutBlank = false } = {}) {
  if (!/^ {4,}\S/.test(text)) return false;
  if (!inCodeBlock && (isBlockArtRow(text) || BANNER_HEADER_RE.test(text) || STATUS_BAR_RE.test(text))) {
    return false;
  }
  if (!inCodeBlock && (RULE_RE.test(text.trim()) || CONFIG_FOOTER_RE.test(text))) {
    return false;
  }
  const runs = rowStyledRuns(row, text);
  if (runs.length === 0) return false;
  if (inCodeBlock) {
    // Inside an already-open code block, preserve all 4+-space indented lines (including nested indentation,
    // YAML `- item`, diff `- line`, C `*ptr`, rules, CLI logs, or uncolored output).
    return true;
  }
  // Nested bullet / numbered list items (e.g. `    • ...`, `    - ...`, `    1. ...`) are prose even when they
  // contain syntax-colored inline code, unless the marker itself is syntax-highlighted (e.g. colored YAML `- name: build`).
  const first = firstNonEmptyRun(row, text);
  const firstIsUncolored = !isSyntaxColoredRun(first);
  if (/^ {4,}(?:•|[-*+]|\d+[.)])\s/.test(text) && firstIsUncolored) return false;
  // 4-space wrapped continuations immediately after a list item whose leading prose is uncolored (only inline tokens colored) stay prose.
  if (afterListItemWithoutBlank && firstIsUncolored && !CODE_START_HEURISTIC_RE.test(text)) return false;
  const hasSyntaxColor = runs.some(isSyntaxColoredRun);
  if (!hasSyntaxColor && afterListItemWithoutBlank) return false;
  return hasSyntaxColor || CODE_START_HEURISTIC_RE.test(text);
}

function isMutedThoughtRun(r, { allowSgr37 = true } = {}) {
  if (r.dim || r.fg === "90" || (allowSgr37 && r.fg === "37")) return true;
  if (r.fg && r.fg.startsWith("256:")) {
    const idx = Number.parseInt(r.fg.slice(4), 10);
    return idx === 8 || (allowSgr37 && idx === 7) || (idx >= 238 && idx <= (allowSgr37 ? 252 : 250));
  }
  if (r.fg && r.fg.startsWith("rgb:")) {
    const [red, green, blue] = r.fg.slice(4).split(",").map((n) => Number.parseInt(n, 10));
    if (!Number.isFinite(red) || !Number.isFinite(green) || !Number.isFinite(blue)) return false;
    const spread = Math.max(red, green, blue) - Math.min(red, green, blue);
    const avg = (red + green + blue) / 3;
    return spread <= 24 && avg >= 80 && avg <= (allowSgr37 ? 215 : 200);
  }
  return false;
}

function isDimThinkingRow(row, text) {
  if (!text.trim()) return false;
  const runs = rowStyledRuns(row, text).filter((r) => r.text.trim().length > 0);
  if (!runs.length) return false;
  // Require actual dim or muted-gray foreground styling (never bare italic alone, which may be normal assistant prose).
  return runs.every((r) => isMutedThoughtRun(r, { allowSgr37: false }));
}

function isMutedThoughtRow(row, text, { allowBold = false } = {}) {
  if (!text.trim()) return false;
  const runs = rowStyledRuns(row, text).filter((r) => r.text.trim().length > 0);
  if (!runs.length) return false;
  if (runs.some((r) => r.link || (!allowBold && r.bold))) return false;
  return runs.every((r) => isMutedThoughtRun(r, { allowSgr37: true }));
}

function isMutedDominantThoughtRow(row, text) {
  if (!text.trim()) return false;
  const runs = rowStyledRuns(row, text).filter((r) => r.text.trim().length > 0);
  if (!runs.length) return false;
  let mutedChars = 0;
  for (const r of runs) {
    if (isMutedThoughtRun(r, { allowSgr37: true })) {
      mutedChars += r.text.trim().length;
      continue;
    }
    // Allow accented inline-code spans or OSC 8 hyperlinks embedded inside a muted reasoning row,
    // while rejecting any plain unstyled default-fg prose run (which marks the start of assistant reply).
    if (r.link || isSyntaxColoredRun(r)) continue;
    return false;
  }
  return mutedChars > 0;
}

function isThoughtHeaderRow(row, text, trimmed = text.trim()) {
  if (!trimmed || !THOUGHT_HEADER_RE.test(trimmed)) return false;
  // Reject 2+-space indented unmuted prose without triangle/`∴` glyph so ordinary assistant prose
  // (e.g. `  Thought for a moment...`) is never hijacked into reasoning.
  if (/^ {2,}/.test(text) && !/^[▸▾▶▼∴]/.test(trimmed)) {
    if (!isDimThinkingRow(row, text) && !isMutedThoughtRow(row, text, { allowBold: true })) return false;
  }
  return true;
}

function isExtendedInlineCodeFg(fg) {
  if (!fg) return false;
  if (fg.startsWith("256:")) {
    const idx = Number.parseInt(fg.slice(4), 10);
    if (!Number.isFinite(idx) || idx < 16 || idx > 231) return false;
    if (RED_256_INDICES.has(idx)) return false;
    // Exclude grayscale diagonal of the 6x6x6 xterm color cube (r === g === b).
    const c = idx - 16;
    const r = Math.floor(c / 36);
    const g = Math.floor((c % 36) / 6);
    const b = c % 6;
    return !(r === g && g === b);
  }
  if (fg.startsWith("rgb:")) {
    const [r, g, b] = fg.slice(4).split(",").map((n) => Number.parseInt(n, 10));
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return false;
    return Math.max(r, g, b) - Math.min(r, g, b) >= 35;
  }
  return false;
}

function escapeInlineCode(text) {
  if (!text.includes("`")) return `\`${text}\``;
  let maxTicks = 0;
  for (const m of text.matchAll(/`+/g)) {
    if (m[0].length > maxTicks) maxTicks = m[0].length;
  }
  const delim = "`".repeat(maxTicks + 1);
  return `${delim} ${text} ${delim}`;
}

function transcriptLink(raw) {
  if (!raw?.startsWith("https://accounts.google.com/AccountChooser?")) return raw;
  try {
    const destination = new URL(new URL(raw).searchParams.get("continue"));
    if (destination.origin === "https://antigravity.google.com" && destination.pathname === "/remote/artifact") {
      return destination.href;
    }
  } catch { /* Preserve unrelated links. */ }
  return raw;
}

function formatMarkdownHref(url) {
  const raw = String(url || "").trim();
  if (!raw || !isSafeOscLinkUrl(raw)) return "";
  if (/[\s()<>\\]/.test(raw)) {
    const safe = raw
      .replace(/\\/g, "/")
      .replace(/\s/g, "%20")
      .replace(/</g, "%3C")
      .replace(/>/g, "%3E");
    return `<${safe}>`;
  }
  return raw;
}

function normalizeComparableUrl(raw) {
  return String(raw || "").trim().replace(/\/+$/, "").toLowerCase();
}

function inferCodeFenceLang(body) {
  const trimmed = String(body || "").trim();
  if (!trimmed) return "";
  const lines = trimmed.split("\n").map((l) => l.trim()).filter(Boolean);
  const first = lines[0] || "";
  if (/^#!\/(?:usr\/bin\/env\s+)?(?:ba|z|da)?sh\b/.test(first)) return "bash";
  if (/^#!\/(?:usr\/bin\/env\s+)?python3?\b/.test(first)) return "python";
  if (/^diff --git\s/.test(first) || /^---\s+a\//.test(first) || /^@@\s+-\d/.test(first)) {
    return "diff";
  }
  if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
    try { JSON.parse(trimmed); return "json"; } catch {}
  }
  if (/^(?:<!DOCTYPE\s+html|<html\b|<div\b|<section\b)/i.test(first)) return "html";

  // Scan past leading comment lines (e.g. `# comment` or `// comment`) so commented blocks still get language tags.
  const firstCode = lines.find((l) => !l.startsWith("#") && !l.startsWith("//") && !l.startsWith("/*") && !l.startsWith("*")) || first;

  if (/^package\s+\w+/.test(firstCode) && /\bfunc\s*(?:\([^)]*\)\s*)?\w*\(/.test(trimmed)) return "go";
  if (
    /^(?:pub\s+)?(?:fn|struct|enum|trait|impl|mod)\s+\w/.test(firstCode) ||
    /^use\s+[a-z0-9_]+::/.test(firstCode) ||
    lines.some((l) => /^(?:pub\s+)?(?:struct|impl|fn)\s+\w/.test(l) && /(?:\{|->|&self)/.test(l))
  ) {
    return "rust";
  }
  if (
    /^(?:async\s+)?def\s+\w+\(/.test(firstCode) ||
    /^from\s+\S+\s+import\s/.test(firstCode) ||
    /^if\s+__name__\s*==/.test(firstCode) ||
    (/^class\s+\w+(?:\([^)]*\))?:/.test(firstCode) && /\bdef\s+\w+\(/.test(trimmed))
  ) {
    return "python";
  }
  if (/^(?:export\s+)?(?:interface|type)\s+\w+/.test(firstCode)) return "typescript";
  if (/^(?:import\s+.*from\s+['"]|export\s+(?:default\s+)?(?:const|let|function|class|async)\s|(?:const|let|var|function|async\s+function)\s+\w+)/.test(firstCode)) {
    return /:\s*(?:string|number|boolean|unknown|void|Record<|Promise<)/.test(trimmed) ? "typescript" : "javascript";
  }
  if (/^(?:SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE)\b/i.test(firstCode)) return "sql";
  if (
    /^\$\s+\S/.test(firstCode) ||
    /^export\s+[A-Za-z_]\w*=/.test(firstCode) ||
    /^(?:uname|ls|pwd|cd|cat|echo|printf|git|npm|npx|pnpm|yarn|node|python3?|pip3?|curl|wget|docker|kubectl|chmod|chown|mkdir|rm|cp|mv|grep|rg|find|sed|awk|ps|df|du|env|which|ssh|scp|tar|sudo|brew|apt|apt-get|systemctl|make|cargo|go)\b(?:\s|$)/.test(firstCode)
  ) {
    return "bash";
  }
  // YAML: multiple `key:` / `key: value` lines without code fences or JSON/C-style syntax.
  if (!trimmed.includes("```") && !trimmed.includes(";")) {
    const yamlKeyLines = lines.filter((l) => /^[A-Za-z_][A-Za-z0-9_-]*:\s*(?:\S.*)?$/.test(l));
    if (yamlKeyLines.length >= 2 && /^[A-Za-z_][A-Za-z0-9_-]*:/.test(firstCode)) {
      return "yaml";
    }
  }
  // Markdown: starts with `# Heading` and contains markdown list/quote/emphasis structure (and not code).
  if (
    /^#{1,6}\s+\S/.test(first) &&
    lines.length >= 2 &&
    lines.slice(1).some((l) => /^[-*+]\s+\S|^\d+\.\s+\S|^>\s+\S|\*\*[^*]+\*\*/.test(l))
  ) {
    return "markdown";
  }
  return "";
}

function computeCodeFence(body) {
  let maxTicks = 2;
  for (const m of String(body || "").matchAll(/`+/g)) {
    if (m[0].length > maxTicks) maxTicks = m[0].length;
  }
  return "`".repeat(Math.max(3, maxTicks + 1));
}

function runsToInlineMarkdown(runs, leadingTrim = 0) {
  let consumed = 0;
  const trimmedRuns = [];
  for (const run of runs) {
    let seg = run.text;
    if (consumed < leadingTrim) {
      const cut = Math.min(seg.length, leadingTrim - consumed);
      seg = seg.slice(cut);
      consumed += cut;
    } else {
      consumed += seg.length;
    }
    if (seg) trimmedRuns.push({ run, seg });
  }
  const nonEmptyRunCount = trimmedRuns.filter((entry) => entry.seg.trim().length > 0).length;
  const segments = [];

  for (const { run, seg } of trimmedRuns) {
    const safeLink = run.link && isSafeOscLinkUrl(run.link) ? run.link : null;
    // Inline code in agy is rendered with bright blue/cyan (`94`, `36`, `96`), background highlight,
    // or chromatic truecolor/256-color fg mixed inside a prose line (under COLORTERM=truecolor).
    const looksClassicCode = !run.bold && !safeLink && (run.fg === "94" || run.fg === "36" || run.fg === "96" || run.bg !== null);
    const looksExtendedCode = !run.bold && !run.dim && !run.italic && !safeLink && nonEmptyRunCount > 1 && isExtendedInlineCodeFg(run.fg);
    const looksInlineCode = looksClassicCode || looksExtendedCode;
    const kind = safeLink
      ? `link:${safeLink}`
      : looksInlineCode
        ? "code"
        : run.bold && run.italic
          ? "bolditalic"
          : run.bold
            ? "bold"
            : run.italic
              ? "italic"
              : "plain";

    const prev = segments[segments.length - 1];
    if (prev && prev.kind === kind) {
      prev.text += seg;
    } else {
      segments.push({ kind, text: seg, link: safeLink });
    }
  }

  let out = "";
  for (let sIdx = 0; sIdx < segments.length; sIdx++) {
    const segment = segments[sIdx];
    const seg = segment.text;
    const trimmed = seg.trim();
    if (!trimmed) {
      out += seg;
      continue;
    }
    const leadWs = seg.slice(0, seg.indexOf(trimmed));
    const trailWs = seg.slice(seg.indexOf(trimmed) + trimmed.length);

    if (segment.link) {
      const href = formatMarkdownHref(transcriptLink(segment.link));
      const normHref = normalizeComparableUrl(segment.link);
      let labelText = trimmed;
      // If a single OSC 8 link spans both label and duplicate trailing URL (`Example https://example.com`), keep the label.
      const inlineDupMatch = /^(.*\S)\s+((?:https?|file):\/\/\S+)$/i.exec(labelText);
      if (inlineDupMatch && normalizeComparableUrl(inlineDupMatch[2]) === normHref) {
        labelText = inlineDupMatch[1];
      }
      out += href ? `${leadWs}[${labelText}](${href})${trailWs}` : seg;
      // Collapse duplicate raw URL emitted immediately beside an OSC 8 link label (e.g. `Example https://example.com`).
      if (normalizeComparableUrl(labelText) !== normHref) {
        let look = sIdx + 1;
        while (look < segments.length && !segments[look].text.trim()) {
          look += 1;
        }
        if (look < segments.length) {
          const nextSeg = segments[look];
          const nextTrim = nextSeg.text.trim();
          const nextNormHref = nextSeg.link ? normalizeComparableUrl(nextSeg.link) : "";
          const nextNormText = normalizeComparableUrl(nextTrim);
          if ((nextNormHref === normHref || !nextSeg.link) && nextNormText === normHref) {
            const nextTrail = nextSeg.text.slice(nextSeg.text.indexOf(nextTrim) + nextTrim.length);
            if (!trailWs && nextTrail) out += nextTrail;
            sIdx = look;
          } else if (!nextSeg.link) {
            // Plain text run starting with the duplicate URL followed by more prose (` https://example.com and more`).
            const leadUrlMatch = /^(\s*)((?:https?|file):\/\/[^\s)\]]+)(?=$|[\s,.;:!?)\]])(.*)$/i.exec(nextSeg.text);
            if (leadUrlMatch && normalizeComparableUrl(leadUrlMatch[2]) === normHref) {
              const restText = trailWs && leadUrlMatch[3].startsWith(" ") ? leadUrlMatch[3].slice(1) : leadUrlMatch[3];
              if (restText) {
                nextSeg.text = restText;
                sIdx = look - 1;
              } else {
                sIdx = look;
              }
            }
          }
        }
      }
    } else if (segment.kind === "code") {
      out += `${leadWs}${escapeInlineCode(trimmed)}${trailWs}`;
    } else if (segment.kind === "bolditalic") {
      out += `${leadWs}***${trimmed}***${trailWs}`;
    } else if (segment.kind === "bold") {
      out += `${leadWs}**${trimmed}**${trailWs}`;
    } else if (segment.kind === "italic") {
      out += `${leadWs}*${trimmed}*${trailWs}`;
    } else {
      out += seg;
    }
  }
  return out;
}

function splitRowCellsByDelimiter(row, delimiterRe) {
  const limit = Number.isInteger(row._writtenEnd) ? Math.min(row.length, row._writtenEnd) : row.length;
  const groups = [[]];
  for (let i = 0; i < limit; i++) {
    const cell = row[i];
    if (!cell || !cell.ch) continue;
    if (!cell.link && cell.ch === "|" && delimiterRe.test("|")) {
      const group = groups[groups.length - 1];
      let n = group.length;
      while (n > 0 && group[n - 1].ch === "\\") n--;
      if ((group.length - n) % 2) {
        group.pop(); // cellSliceToMarkdown re-escapes the literal pipe.
        group.push(cell);
        continue;
      }
    }
    if (!cell.link && delimiterRe.test(cell.ch)) {
      groups.push([]);
    } else {
      groups[groups.length - 1].push(cell);
    }
  }
  return groups;
}

function cellSliceToMarkdown(cells) {
  if (!cells.length) return "";
  const virtualRow = cells;
  virtualRow._writtenEnd = cells.length;
  const plain = cells.map((cell) => cell.ch).join("").replace(/\s+$/, "");
  if (!plain.trim()) return "";
  const runs = rowStyledRuns(virtualRow, plain);
  return runsToInlineMarkdown(runs, 0).trim().replace(/\|/g, "\\|");
}

function parseTableRowToGfm(row, { boxed = false, pipe = false } = {}) {
  const delimRe = pipe ? /^\|$/ : /^[│┃]$/;
  let groups = splitRowCellsByDelimiter(row, delimRe);
  if (boxed || pipe) {
    // Drop leading empty group before opening border and trailing empty group after closing border.
    if (groups.length > 0 && !groups[0].some((c) => c.ch.trim())) groups.shift();
    if (groups.length > 0 && !groups[groups.length - 1].some((c) => c.ch.trim())) groups.pop();
  }
  if (groups.length === 0) return null;
  const cells = groups.map((g) => cellSliceToMarkdown(g));
  return cells;
}

/**
 * Reconstruct clean Markdown from a styled prose line produced by agy's terminal Markdown renderer.
 */
export function styledRowToMarkdown(row, precomputedPlain = null) {
  const plain = precomputedPlain !== null ? precomputedPlain : rowPlainText(row);
  if (!plain.trim()) return "";

  const trimmed = plain.trim();
  // Format GFM pipe-table rows cell-by-cell so bold headers never wrap leading/trailing `|` in `**...**`.
  if (/^\|.+\|$/.test(trimmed) && (trimmed.match(/\|/g) || []).length >= 2) {
    const cells = parseTableRowToGfm(row, { pipe: true });
    if (cells && cells.length >= 1) {
      return `| ${cells.join(" | ")} |`;
    }
  }

  // Convert Glamour blockquote rows (`  │ quote text`) into native Markdown `> quote text`.
  const bqMatch = /^( {0,4})[│┃](?:\s?(.*))$/.exec(plain);
  if (bqMatch && !/[│┃]/.test(bqMatch[2] || "")) {
    const runs = rowStyledRuns(row, plain);
    const barIdx = plain.search(/[│┃]/);
    const afterBar = barIdx + 1 + (plain[barIdx + 1] === " " ? 1 : 0);
    const inner = runsToInlineMarkdown(runs, afterBar).trimEnd();
    return inner ? `> ${inner}` : ">";
  }

  // Strip agy's standard 2-space assistant body left margin while preserving deeper indentation for nested lists.
  const leading = plain.startsWith("  ") ? 2 : 0;
  const bodyPlain = plain.slice(leading);
  const runs = rowStyledRuns(row, plain);

  // Strip structural Markdown prefixes (headings, bullets, ordered markers) BEFORE emitting inline bold/italic
  // so bold headings render as `## Section Title` (not `**## Section Title**`) and bold bullets render as `- **First item**`.
  const headingMatch = /^(#{1,6}\s+)/.exec(bodyPlain);
  if (headingMatch) {
    let inner = runsToInlineMarkdown(runs, leading + headingMatch[1].length).trim();
    const wholeBold = /^\*\*((?:(?!\*\*).)+)\*\*$/.exec(inner);
    if (wholeBold) inner = wholeBold[1];
    return `${headingMatch[1]}${inner}`;
  }
  const bulletMatch = /^(\s*)•\s+/.exec(bodyPlain);
  if (bulletMatch) {
    const inner = runsToInlineMarkdown(runs, leading + bulletMatch[0].length);
    return `${bulletMatch[1]}- ${inner}`;
  }
  const dashBulletMatch = /^(\s*[-*+]\s+)/.exec(bodyPlain);
  if (dashBulletMatch) {
    const inner = runsToInlineMarkdown(runs, leading + dashBulletMatch[1].length);
    return `${dashBulletMatch[1]}${inner}`;
  }
  const orderedMatch = /^(\s*\d+[.)]\s+)/.exec(bodyPlain);
  if (orderedMatch) {
    const inner = runsToInlineMarkdown(runs, leading + orderedMatch[1].length);
    return `${orderedMatch[1]}${inner}`;
  }

  let out = runsToInlineMarkdown(runs, leading);
  // Convert terminal bullet glyph `• ` to Markdown `- ` (supporting nested indentation).
  out = out.replace(/^(\s*)•\s+/, "$1- ");
  return out;
}

function dedentToolOutputLines(entries) {
  let minGutter = Infinity;
  let hasPrefix = false;
  for (const entry of entries) {
    if (typeof entry === "string") continue;
    if (entry.kind === "prefix") {
      hasPrefix = true;
    } else if (entry.kind === "gutter" && entry.raw.trim()) {
      const spaces = /^ */.exec(entry.raw)[0].length;
      if (spaces < minGutter) minGutter = spaces;
    }
  }
  const gutterStrip = Number.isFinite(minGutter)
    ? (hasPrefix && minGutter > 5 ? 4 : minGutter)
    : 0;
  return entries
    .map((entry) => {
      if (typeof entry === "string") return entry;
      if (entry.kind === "blank") return "";
      if (entry.kind === "prefix") return entry.text;
      if (entry.kind === "gutter") {
        return gutterStrip > 0 ? entry.raw.slice(Math.min(gutterStrip, /^ */.exec(entry.raw)[0].length)) : entry.raw;
      }
      return "";
    })
    .join("\n")
    .replace(/^\n+|\n+$/g, "");
}

function parseJsonOrInput(cleanArg) {
  if (!cleanArg) return {};
  if (cleanArg.startsWith("{") && cleanArg.endsWith("}")) {
    try {
      const parsed = JSON.parse(cleanArg);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return { input: cleanArg };
}

function normalizeTodoStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["completed", "done", "skipped", "failed", "cancelled", "canceled"].includes(s)) return "completed";
  if (["in_progress", "inprogress", "in-progress", "running", "active", "working"].includes(s)) return "in_progress";
  return "pending";
}

function parseTodoItemsFromTool(cleanArg, output) {
  // 1. Try JSON payload in cleanArg or output (`{ todos: [...] }`, `{ steps: [...] }`, or `[...]`).
  for (const candidate of [cleanArg, output]) {
    const trimmed = String(candidate || "").trim();
    if (!trimmed || (!trimmed.startsWith("{") && !trimmed.startsWith("["))) continue;
    try {
      const parsed = JSON.parse(trimmed);
      const rawList = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.todos)
          ? parsed.todos
          : Array.isArray(parsed?.steps)
            ? parsed.steps
            : null;
      if (rawList && rawList.length > 0) {
        const out = [];
        for (const entry of rawList) {
          if (typeof entry === "string" && entry.trim()) {
            out.push({ id: String(out.length + 1), content: entry.trim(), status: "pending" });
          } else if (entry && typeof entry === "object") {
            const content = String(entry.content || entry.title || entry.description || entry.text || entry.step || "").trim();
            if (!content) continue;
            const status = normalizeTodoStatus(entry.status);
            const activeForm = typeof entry.activeForm === "string" && entry.activeForm.trim() ? entry.activeForm.trim() : undefined;
            out.push({
              id: typeof entry.id === "string" && entry.id.trim() ? entry.id.trim() : String(out.length + 1),
              content,
              status,
              ...(status === "in_progress" ? { activeForm: activeForm || content } : activeForm ? { activeForm } : {}),
            });
          }
        }
        if (out.length > 0) return out;
      }
    } catch {}
  }

  // 2. Parse TUI checklist lines from output (or cleanArg if output is empty).
  const source = output || cleanArg || "";
  if (!source.trim()) return [];
  const todos = [];
  for (const rawLine of source.split("\n")) {
    let line = rawLine.trim();
    if (!line) continue;
    // Strip optional leading bullet or numbering before checkbox marker.
    line = line.replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, "");
    let status = null;
    let content = "";

    let m = /^\[([xX✓✔])\]\s*(.+)$/.exec(line) || /^[✓✔☑]\s+(.+)$/.exec(line);
    if (m) {
      status = "completed";
      content = (m[2] ?? m[1]).trim();
    } else if ((m = /^\[([~>●◐])\]\s*(.+)$/.exec(line) || /^[◐◉●▶⏳]\s+(.+)$/.exec(line))) {
      status = "in_progress";
      content = (m[2] ?? m[1]).trim();
    } else if ((m = /^\[\s?\]\s*(.+)$/.exec(line) || /^[○☐□]\s+(.+)$/.exec(line))) {
      status = "pending";
      content = m[1].trim();
    } else if ((m = /^(.+?)\s*\((completed|done|in[\s_-]?progress|running|active|pending|todo)\)\s*$/i.exec(line))) {
      status = normalizeTodoStatus(m[2]);
      content = m[1].trim();
    }

    if (status && content) {
      todos.push({
        id: String(todos.length + 1),
        content,
        status,
        ...(status === "in_progress" ? { activeForm: content } : {}),
      });
    }
  }
  return todos;
}

function buildPlanText(cleanArg, output) {
  const argObj = parseJsonOrInput(cleanArg);
  if (typeof argObj.plan === "string" && argObj.plan.trim()) return argObj.plan.trim();
  const title = cleanArg && !cleanArg.startsWith("{") ? cleanArg : "";
  const body = String(output || "").trim();
  if (title && body) {
    if (body.startsWith(title) || body.startsWith(`# ${title}`) || body.startsWith(`## ${title}`)) return body;
    return `## ${title}\n\n${body}`;
  }
  return body || title;
}

function parseAskQuestionArgs(cleanArg, output) {
  const argObj = parseJsonOrInput(cleanArg);
  if (Array.isArray(argObj.questions) && argObj.questions.length > 0) {
    return argObj.questions.map((q) => (
      typeof q === "string"
        ? { question: q, header: "", options: [] }
        : {
            question: String(q?.question || q?.text || q?.prompt || "").trim(),
            header: String(q?.header || q?.title || "").trim(),
            options: Array.isArray(q?.options) ? q.options : [],
          }
    )).filter((q) => q.question);
  }
  const text = cleanArg && !cleanArg.startsWith("{")
    ? cleanArg
    : String(output || "").split("\n").map((l) => l.trim()).find(Boolean) || "";
  if (!text) return [];
  return [{ question: text, header: "", options: [] }];
}

const WRITE_RECEIPT_ONLY_RE = /^(?:(?:Wrote|Created|Updated|Edited|Modified|Saved|Replaced|Deleted|Successfully\s+(?:wrote|created|updated|edited|saved))\b[^\n]*)$/i;

/**
 * Extract a valid unified diff (`@@ -oldStart,oldLines +newStart,newLines @@` hunks) from Edit/Write
 * tool output, supporting already-framed unified diffs, line-numbered TUI diffs (`12 - old` / `12 + new`),
 * and bare `-`/`+` hunks. Returns `""` when only a receipt summary is present.
 */
function extractUnifiedDiffFromToolOutput(output, { isWrite = false } = {}) {
  const raw = String(output || "").replace(/\r\n/g, "\n");
  if (!raw.trim()) return "";
  const lines = raw.split("\n");

  // 1. Already-framed unified diff containing `@@ -a,b +c,d @@` hunks.
  const firstHunkIdx = lines.findIndex((line) => /^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/.test(line));
  if (firstHunkIdx >= 0) {
    let startIdx = firstHunkIdx;
    while (startIdx > 0 && /^(?:--- |\+\+\+ |diff --git |index )/.test(lines[startIdx - 1])) {
      startIdx -= 1;
    }
    const diffLines = [];
    let hasChange = false;
    let inHunk = false;
    for (let i = startIdx; i < lines.length; i++) {
      const line = lines[i];
      if (/^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/.test(line)) {
        inHunk = true;
        diffLines.push(line);
      } else if (!inHunk && /^(?:--- |\+\+\+ |diff --git |index )/.test(line)) {
        diffLines.push(line);
      } else if (inHunk && /^[ +\-\\]/.test(line)) {
        if (line[0] === "+" || line[0] === "-") hasChange = true;
        diffLines.push(line);
      } else if (inHunk && line === "") {
        diffLines.push(" ");
      } else if (inHunk) {
        break;
      }
    }
    if (hasChange) return diffLines.join("\n");
  }

  // 2. Line-numbered TUI diff blocks (`12 - old`, `12 + new`, `11   ctx` or `12 | - old`).
  // Compute the post-number gutter width from +/- lines so relative leading indentation on context lines is preserved verbatim.
  const numberedEntries = [];
  let numberedChanges = 0;
  let inferredPostGutter = null;
  for (const line of lines) {
    const chMatch = /^\s*(\d+)(\s*[│|])?( *)([+-])( ?)(.*)$/.exec(line);
    if (chMatch) {
      const gutterWidth = chMatch[3].length + 1 + chMatch[5].length;
      if (inferredPostGutter === null || gutterWidth < inferredPostGutter) {
        inferredPostGutter = gutterWidth;
      }
    }
  }
  const ctxGutterStrip = inferredPostGutter !== null ? Math.max(1, inferredPostGutter) : 3;
  for (const line of lines) {
    const chMatch = /^\s*(\d+)(\s*[│|])?( *)([+-])( ?)(.*)$/.exec(line);
    if (chMatch) {
      numberedEntries.push({ lineNo: Number(chMatch[1]), op: chMatch[4], text: chMatch[6] });
      numberedChanges += 1;
      continue;
    }
    const ctxMatch = /^\s*(\d+)(\s*[│|])?( +)(.*)$/.exec(line);
    if (ctxMatch && (ctxMatch[2] || ctxMatch[3].length >= 2)) {
      const spaces = ctxMatch[3];
      const keepSpaces = spaces.length > ctxGutterStrip ? spaces.slice(ctxGutterStrip) : "";
      numberedEntries.push({ lineNo: Number(ctxMatch[1]), op: " ", text: keepSpaces + ctxMatch[4] });
      continue;
    }
    if (numberedEntries.length > 0) numberedEntries.push(null); // hunk separator
  }
  if (numberedChanges > 0) {
    const hunks = [];
    let current = [];
    const flushHunk = () => {
      if (!current.some((e) => e.op === "+" || e.op === "-")) {
        current = [];
        return;
      }
      const firstOld = current.find((e) => e.op === " " || e.op === "-");
      const firstNew = current.find((e) => e.op === " " || e.op === "+");
      const oldCount = current.filter((e) => e.op === " " || e.op === "-").length;
      const newCount = current.filter((e) => e.op === " " || e.op === "+").length;
      const oldStart = firstOld ? firstOld.lineNo : (firstNew ? firstNew.lineNo : 1);
      const newStart = firstNew ? firstNew.lineNo : (firstOld ? firstOld.lineNo : 1);
      hunks.push(`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`);
      for (const e of current) hunks.push(`${e.op}${e.text}`);
      current = [];
    };
    for (const entry of numberedEntries) {
      if (!entry) flushHunk();
      else current.push(entry);
    }
    flushHunk();
    if (hunks.length > 0) return hunks.join("\n");
  }

  // 3. Bare unframed `-`/`+` diff lines (e.g. `- old\n+ new` inside Edit output).
  if (!isWrite || lines.some((l) => /^\+/.test(l))) {
    const bareLines = [];
    let plusCount = 0;
    let minusCount = 0;
    for (const line of lines) {
      if (/^--- |^\+\+\+ /.test(line)) continue;
      if (line.startsWith("+")) {
        bareLines.push(line);
        plusCount += 1;
      } else if (line.startsWith("-")) {
        bareLines.push(line);
        minusCount += 1;
      } else if (bareLines.length > 0 && (line.startsWith(" ") || line === "")) {
        bareLines.push(line === "" ? " " : line);
      } else if (bareLines.length > 0) {
        break;
      }
    }
    // Require either paired +/- lines, or multiple diff lines (avoid false match on single `- bullet`).
    if ((plusCount > 0 && minusCount > 0) || plusCount >= 2 || (minusCount >= 2 && !isWrite)) {
      while (bareLines.length > 0 && bareLines[bareLines.length - 1] === " ") bareLines.pop();
      const oldCount = bareLines.filter((l) => l[0] === " " || l[0] === "-").length;
      const newCount = bareLines.filter((l) => l[0] === " " || l[0] === "+").length;
      return `@@ -1,${oldCount} +1,${newCount} @@\n${bareLines.join("\n")}`;
    }
  }

  return "";
}

function parseMcpToolIdentity(toolName) {
  const doubleMatch = /^mcp__(.+?)__(.+)$/.exec(toolName);
  if (doubleMatch) return { server: doubleMatch[1], tool: doubleMatch[2] };
  const singleMatch = /^mcp_(code_desktop|[A-Za-z0-9-]+)_(.+)$/.exec(toolName);
  if (singleMatch) return { server: singleMatch[1], tool: singleMatch[2] };
  return null;
}

function diffHasRemovedHunkLine(diff) {
  if (!diff) return false;
  let inHunk = false;
  for (const line of String(diff).split("\n")) {
    if (/^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/.test(line)) {
      inHunk = true;
      continue;
    }
    if (/^(?:diff --git |--- (?:\/dev\/null|[ab]\/)|\+\+\+ (?:\/dev\/null|[ab]\/))/.test(line)) {
      inHunk = false;
      continue;
    }
    if (inHunk && line.startsWith("-")) return true;
  }
  return false;
}

function buildToolEngineItem({ id, turnId, toolName, argText, glyph, glyphFg = null, outputLines, isWorking }) {
  const lower = toolName.toLowerCase();
  const cleanArg = (argText || "").trim();
  const isError = isErrorGlyph(glyph) || isRedErrorFg(glyphFg);
  const status = isError
    ? "failed"
    : (isSpinnerGlyph(glyph) && isWorking ? "inProgress" : "completed");
  const output = dedentToolOutputLines(outputLines);
  const success = status === "failed" ? false : status === "completed" ? true : undefined;

  if (BASH_TOOLS.has(lower)) {
    const command = cleanArg || toolName;
    // Omit synthetic English description so CodeTranscriptRenderer uses its localized Bash title.
    return {
      id,
      type: "commandExecution",
      turnId,
      command,
      status,
      aggregatedOutput: output,
      exitCode: status === "failed" ? 1 : status === "completed" ? 0 : null,
    };
  }

  // F057: Native MCP tool call emission for both `mcp__server__tool` and single-underscore `mcp_server_tool`.
  const mcpIdent = parseMcpToolIdentity(toolName);
  if (mcpIdent) {
    return {
      id,
      type: "mcpToolCall",
      turnId,
      server: mcpIdent.server,
      tool: mcpIdent.tool,
      arguments: parseJsonOrInput(cleanArg),
      status,
      ...(output ? { result: { content: [{ type: "text", text: output }], isError: status === "failed" } } : {}),
      ...(status === "failed" && output ? { error: output } : {}),
    };
  }

  // F051: Native `fileChange` emission for Edit/Write/MultiEdit/write_to_file when diff hunks or created file body exist.
  if (EDIT_TOOLS.has(lower) || WRITE_TOOLS.has(lower)) {
    const isWrite = WRITE_TOOLS.has(lower);
    const diff = extractUnifiedDiffFromToolOutput(output, { isWrite });
    const nonEmptyOutLines = output ? output.split("\n").filter((l) => l.trim().length > 0) : [];
    const looksLikeReceiptOnly = nonEmptyOutLines.length <= 1 && WRITE_RECEIPT_ONLY_RE.test(nonEmptyOutLines[0]?.trim() || "");
    const isUpdate = !isWrite
      || diffHasRemovedHunkLine(diff)
      || (looksLikeReceiptOnly && /\b(?:updated|edited|modified|replaced|patched)\b/i.test(nonEmptyOutLines[0] || ""));
    if (cleanArg && diff) {
      return {
        id,
        type: "fileChange",
        turnId,
        status,
        changes: [{ path: cleanArg, kind: { type: isUpdate ? "update" : "add" }, diff }],
        ...(status === "failed" && output ? { error: output } : {}),
      };
    }
    if (cleanArg && isWrite && !isUpdate && output && !looksLikeReceiptOnly && nonEmptyOutLines.length >= 2) {
      return {
        id,
        type: "fileChange",
        turnId,
        status,
        changes: [{ path: cleanArg, kind: { type: "add" }, diff: output }],
        ...(status === "failed" && output ? { error: output } : {}),
      };
    }
    return {
      id,
      type: "dynamicToolCall",
      turnId,
      tool: isUpdate ? "Edit" : "Write",
      arguments: { file_path: cleanArg },
      status,
      success,
      contentItems: output ? [{ type: "inputText", text: output }] : [],
    };
  }

  // F048: TodoWrite / update_steps / write_todos with structured `todos[]` (falling back to generic `Steps` if unparseable).
  if (TODO_TOOLS.has(lower)) {
    const todos = parseTodoItemsFromTool(cleanArg, output);
    if (todos.length > 0) {
      return {
        id,
        type: "dynamicToolCall",
        turnId,
        tool: "TodoWrite",
        arguments: { todos },
        status,
        success,
        contentItems: output ? [{ type: "inputText", text: output }] : [],
      };
    }
    return {
      id,
      type: "dynamicToolCall",
      turnId,
      tool: "Steps",
      arguments: cleanArg ? { input: cleanArg } : {},
      status,
      success,
      contentItems: output ? [{ type: "inputText", text: output }] : [],
    };
  }

  // F048: ExitPlanMode with structured `{ plan }` so `turn-mark.mjs:Rd` renders full Markdown plan content.
  if (PLAN_EXIT_TOOLS.has(lower)) {
    const plan = buildPlanText(cleanArg, output);
    return {
      id,
      type: "dynamicToolCall",
      turnId,
      tool: "ExitPlanMode",
      arguments: { plan },
      status,
      success,
      contentItems: output ? [{ type: "inputText", text: output }] : [],
    };
  }

  if (PLAN_ENTER_TOOLS.has(lower)) {
    return {
      id,
      type: "dynamicToolCall",
      turnId,
      tool: "EnterPlanMode",
      arguments: cleanArg ? { reason: cleanArg } : {},
      status,
      success,
      contentItems: output ? [{ type: "inputText", text: output }] : [],
    };
  }

  // F048/F057: Subagent calls (`Task` / `Agent` / `invoke_subagent` / `swarm`) with `{ description }`.
  if (SUBAGENT_TOOLS.has(lower)) {
    const parsed = parseJsonOrInput(cleanArg);
    const description = typeof parsed.description === "string" && parsed.description.trim()
      ? parsed.description.trim()
      : (cleanArg || toolName);
    return {
      id,
      type: "dynamicToolCall",
      turnId,
      tool: lower === "agent" ? "Agent" : "Task",
      arguments: {
        description,
        ...(cleanArg ? { prompt: typeof parsed.prompt === "string" ? parsed.prompt : cleanArg } : {}),
        ...(lower === "swarm" ? { subagent_type: "swarm" } : {}),
      },
      status,
      success,
      contentItems: output ? [{ type: "inputText", text: output }] : [],
    };
  }

  // F048: Skill with `{ skill }` (leading slash stripped).
  if (SKILL_TOOLS.has(lower)) {
    const parsed = parseJsonOrInput(cleanArg);
    const rawSkill = typeof parsed.skill === "string" ? parsed.skill : (typeof parsed.name === "string" ? parsed.name : cleanArg);
    return {
      id,
      type: "dynamicToolCall",
      turnId,
      tool: "Skill",
      arguments: { skill: String(rawSkill || "").replace(/^\/+/, "") || rawSkill },
      status,
      success,
      contentItems: output ? [{ type: "inputText", text: output }] : [],
    };
  }

  // F048: AskUserQuestion with `{ questions }` + answer receipt in `contentItems`.
  if (ASK_QUESTION_TOOLS.has(lower)) {
    return {
      id,
      type: "dynamicToolCall",
      turnId,
      tool: "AskUserQuestion",
      arguments: { questions: parseAskQuestionArgs(cleanArg, output) },
      status,
      success,
      contentItems: output ? [{ type: "inputText", text: output }] : [],
    };
  }

  let normalizedTool = toolName;
  let args = parseJsonOrInput(cleanArg);
  if (READ_TOOLS.has(lower)) {
    normalizedTool = "Read";
    args = { file_path: cleanArg };
  } else if (GREP_TOOLS.has(lower)) {
    normalizedTool = "Grep";
    args = { pattern: cleanArg };
  } else if (GLOB_TOOLS.has(lower)) {
    normalizedTool = "Glob";
    args = { pattern: cleanArg };
  } else if (LS_TOOLS.has(lower)) {
    normalizedTool = "LS";
    args = { path: cleanArg || "." };
  } else if (WEB_SEARCH_TOOLS.has(lower)) {
    normalizedTool = "WebSearch";
    args = { query: cleanArg };
  } else if (WEB_FETCH_TOOLS.has(lower)) {
    normalizedTool = "WebFetch";
    args = { url: cleanArg };
  } else if (SEND_MESSAGE_TOOLS.has(lower)) {
    normalizedTool = "SendMessage";
    args = cleanArg ? { message: cleanArg } : {};
  } else if (TASK_OUTPUT_TOOLS.has(lower)) {
    normalizedTool = "TaskOutput";
    args = cleanArg ? { task_id: cleanArg } : {};
  } else if (WORKFLOW_TOOLS.has(lower)) {
    normalizedTool = "Workflow";
    args = cleanArg ? { name: cleanArg } : {};
  } else if (SCHEDULE_TOOLS.has(lower)) {
    normalizedTool = "CronCreate";
    args = cleanArg ? { prompt: cleanArg } : {};
  } else if (TASK_MANAGE_TOOLS.has(lower)) {
    if (lower === "taskcreate" || lower === "task_create") normalizedTool = "TaskCreate";
    else if (lower === "taskget" || lower === "task_get") normalizedTool = "TaskGet";
    else if (lower === "tasklist" || lower === "task_list") normalizedTool = "TaskList";
    else if (lower === "taskstop" || lower === "task_stop") normalizedTool = "TaskStop";
    else normalizedTool = "TaskUpdate";
    args = cleanArg ? { description: cleanArg } : {};
  }

  return {
    id,
    type: "dynamicToolCall",
    turnId,
    tool: normalizedTool,
    arguments: args,
    status,
    success,
    contentItems: output ? [{ type: "inputText", text: output }] : [],
  };
}

function extractBalancedParenArg(rest, { isKnownTool = false } = {}) {
  if (!rest.startsWith("(")) return null;
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let idx = 0; idx < rest.length; idx++) {
    const ch = rest[idx];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (quote) {
      if (ch === "\\" && quote === '"') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "(") {
      depth += 1;
    } else if (ch === ")") {
      depth -= 1;
      if (depth === 0) {
        const trailing = rest.slice(idx + 1).trim();
        // Allow optional trailing parenthesized metadata, diff stats (`+4 -2`), and durations (`· 1.2s`)
        // while still rejecting arbitrary prose sentences.
        if (trailing && !TRAILING_TOOL_META_RE.test(trailing)) return null;
        return rest.slice(1, idx);
      }
    }
  }
  // Fallback for truncated tool arguments where agy clips a long command/path with `...`/`…` inside an unclosed
  // quote or nested `(` before appending the outer `)` (e.g. `Bash(lscpu | grep -E "Model name|CPU(s):|Thr...)`).
  for (let idx = rest.length - 1; idx > 0; idx--) {
    if (rest[idx] !== ")") continue;
    const trailing = rest.slice(idx + 1).trim();
    if (trailing && !TRAILING_TOOL_META_RE.test(trailing)) continue;
    const inner = rest.slice(1, idx);
    if (/(?:\.\.\.|…)\s*$/.test(inner) || isKnownTool) {
      return inner;
    }
    break;
  }
  return null;
}

function parseToolLine(trimmed, rawLine = null, { hasFollowingOutput = false } = {}) {
  // Real agy tool headers start at column 0 (at most 1 space); 2+-space indented bullets belong to assistant prose.
  if (typeof rawLine === "string" && /^ {2,}/.test(rawLine)) return null;
  const withoutHint = trimmed.replace(CTRL_O_HINT_RE, "");

  // F057: Support multi-word tool titles (`● Run command(...)`, `● Update steps`, `● Invoke subagent(...)`, etc.).
  const multiMatch = MULTIWORD_TOOL_HEAD_RE.exec(withoutHint);
  if (multiMatch) {
    const glyph = multiMatch[1];
    const phraseKey = multiMatch[2].replace(/\s+/g, " ").toLowerCase();
    const mappedTool = MULTIWORD_TOOL_MAP[phraseKey] || multiMatch[2];
    const rest = (multiMatch[3] || "").trimStart();
    if (!rest) {
      if (!isSpinnerGlyph(glyph) && !hasFollowingOutput) return null;
      return [withoutHint, glyph, mappedTool, ""];
    }
    const argText = extractBalancedParenArg(rest, { isKnownTool: true });
    if (argText === null) return null;
    return [withoutHint, glyph, mappedTool, argText];
  }

  const match = TOOL_HEAD_RE.exec(withoutHint);
  if (!match) return null;
  const glyph = match[1];
  const toolName = match[2];
  const isKnown = KNOWN_TOOL_NAMES.has(toolName.toLowerCase()) || /^mcp_[A-Za-z0-9_-]+$/i.test(toolName);
  const rest = match[3] || "";
  if (!rest.trim()) {
    // Without parentheses, only accept known tool names or `mcp_*` tools when visibly active or followed by `⎿` output.
    if (!isKnown) return null;
    if (!isSpinnerGlyph(glyph) && !hasFollowingOutput) return null;
    return [withoutHint, glyph, toolName, ""];
  }
  const argText = extractBalancedParenArg(rest, { isKnownTool: isKnown });
  if (argText === null) return null;
  return [withoutHint, glyph, toolName, argText];
}

const MAX_PROMPT_SCAN_ROWS = 80;
const TRUST_PROMPT_RE = /Do you trust the contents of this project\?/i;
const TOOL_APPROVAL_TITLE_RE = /^(?:Run this command\?|Allow calling this tool\?|Allow access to this (?:URL|file)\?|Allow creation of this file\?|Accept this file edit\?|Allow administrator elevation\?|Allow sandbox bypass for command execution\?|Allow shell command\?|Do you want to proceed\?)/i;
const ASK_QUESTION_HEADER_RE = /^(?:The agent has (\d+) questions\.?|Question\s+(\d+)\s+of\s+(\d+))/i;
const AUTH_PROMPT_RE = /(?:paste the authorization code from the page:|Sign in with SSO|Enter (?:the )?(?:authorization|verification|auth) code|Open this URL to sign in)/i;
const YES_NO_PROMPT_RE = /\[\s*(?:y\/N|Y\/n)\s*\]\s*:?\s*$/;
const AUTH_URL_RE = /https?:\/\/[^\s)>"']+/i;
const AUTH_URL_GLOBAL_RE = /https?:\/\/[^\s)>"']+/gi;
const QUESTION_TERMINAL_CANCEL_RE = /^(?:cancel|skip(?:\s+(?:for\s+now|this\s+question|question))?|back|dismiss|abort)$/i;
const NON_OPTION_BODY_RE = /^(?:Reason:|Command:|File:|Path:|URL:|Tool:|Directory:|Workspace:|Accessing workspace:|Diff:|---|\+\+\+|@@\s|\d+\s+[+-]\s|\d+\s{2,}\S)/i;
const KNOWN_CHOICE_PREFIX_RE = /^(?:Yes\b|No\b|Allow\b|Deny\b|Reject\b|Decline\b|Cancel\b|Skip\b|Always\b|Accept\b|Approve\b|Proceed\b|Continue\b|Trust\b|Don['’]t\b|Do not\b|Never\b|Once\b|Write[- ]?in\b|Other\b|Submit\b|Back\b|Next\b|Keep\b|Discard\b|Overwrite\b|Retry\b|Ignore\b|Exit\b|Quit\b|Sign in\b|Use\b|Enable\b|Disable\b|Confirm\b)/i;

/**
 * Strictly validate an OAuth/sign-in URL before surfacing it in `pendingPrompt.authUrl`:
 * trims trailing sentence punctuation, parses via `new URL`, rejects userinfo (`user@host`),
 * and allows only `https:` (or loopback `http://localhost` / `http://127.0.0.1` / `http://[::1]`).
 */
export function sanitizeSafeAuthUrl(raw) {
  if (typeof raw !== "string") return null;
  const candidate = raw.trim().replace(/[.,;:!?)\]]+$/, "");
  if (!candidate || /[\x00-\x1f\x7f]/.test(candidate)) return null;
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }
  if (parsed.username || parsed.password) return null;
  const proto = parsed.protocol.toLowerCase();
  if (proto === "https:") return parsed.href;
  if (proto === "http:") {
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") {
      return parsed.href;
    }
  }
  return null;
}

function extractSafeAuthUrl(text) {
  if (typeof text !== "string" || !text) return null;
  for (const match of text.matchAll(AUTH_URL_GLOBAL_RE)) {
    const safe = sanitizeSafeAuthUrl(match[0]);
    if (safe) return safe;
  }
  return null;
}

function isPromptBoxBorderRow(rawLine) {
  return PROMPT_BOX_TOP_RE.test(rawLine) || PROMPT_BOX_BOT_RE.test(rawLine) || PROMPT_BOX_DIV_RE.test(rawLine);
}

function unwrapPromptBoxLine(rawLine) {
  if (typeof rawLine !== "string") return "";
  if (isPromptBoxBorderRow(rawLine)) return "";
  const side = PROMPT_BOX_SIDE_RE.exec(rawLine);
  if (side) return side[1].replace(/\s+$/, "");
  return rawLine;
}

function classifyPromptOptionRoles(options) {
  let denyOptionIndex = -1;
  let feedbackOptionIndex = -1;
  let alwaysDenyOptionIndex = -1;
  let writeInOptionIndex = -1;

  for (let i = 0; i < options.length; i++) {
    const label = String(options[i]?.label || "").trim();
    if (!label) continue;
    if (alwaysDenyOptionIndex < 0 && /^(?:no,?\s+and\s+)?always\s+deny\b/i.test(label)) {
      alwaysDenyOptionIndex = i;
      continue;
    }
    if (feedbackOptionIndex < 0 && (/^no,?\s+and\s+tell\b.*\bwhat\s+to\s+do\s+differently\b/i.test(label) || /\btell\s+\S+\s+what\s+to\s+do\s+differently\b/i.test(label))) {
      feedbackOptionIndex = i;
      continue;
    }
    if (writeInOptionIndex < 0 && /^(?:write[- ]?in|other|type\s+your\s+own)(?:\.{3}|…)?$/i.test(label)) {
      writeInOptionIndex = i;
      continue;
    }
    if (denyOptionIndex < 0 && /^(?:no\b|deny\b|reject\b|decline\b|cancel\b|skip\b|don['’]t\s+allow\b)/i.test(label)) {
      denyOptionIndex = i;
    }
  }
  return { denyOptionIndex, feedbackOptionIndex, alwaysDenyOptionIndex, writeInOptionIndex };
}

function splitPromptHeaderDetails(rawHeaderLines, { isTrust = false, isAuth = false } = {}) {
  const cleanedRaw = rawHeaderLines
    .map((raw) => unwrapPromptBoxLine(raw))
    .filter((raw) => {
      const t = raw.trim();
      return t && !RULE_RE.test(t) && !isPromptBoxBorderRow(raw) && !SPINNER_RE.test(t) && !isBlockArtRow(raw) && !BANNER_LINE_RE.test(raw) && !TIP_LINE_RE.test(raw) && !TOAST_LINE_RE.test(raw);
    });

  let questionCount;
  let questionIndex;
  const contentLines = [];
  for (const raw of cleanedRaw) {
    const t = raw.trim();
    const qm = ASK_QUESTION_HEADER_RE.exec(t);
    if (qm) {
      if (qm[1]) {
        questionCount = Number.parseInt(qm[1], 10);
      } else if (qm[2] && qm[3]) {
        // Emit 0-based questionIndex (`0` for `Question 1 of 3`) matching selectedIndex/denyOptionIndex and UI consumers (`questionIndex + 1`).
        questionIndex = Math.max(0, Number.parseInt(qm[2], 10) - 1);
        questionCount = Number.parseInt(qm[3], 10);
      }
      if (cleanedRaw.length > 1) continue;
    }
    contentLines.push(raw);
  }

  const trimmedLines = contentLines.map((l) => l.trim());
  const title = isTrust
    ? "Trust workspace"
    : (trimmedLines[0] || (isAuth ? "Sign in required" : ""));
  const restRaw = contentLines.slice(isTrust ? 0 : 1);
  const body = restRaw.map((l) => l.trim()).join("\n").trim();

  const reasonParts = [];
  const warningParts = [];
  const detailLines = [];
  for (const raw of restRaw) {
    const t = raw.trim();
    const rm = /^Reason:\s*(.*)$/i.exec(t);
    if (rm) {
      if (rm[1].trim()) reasonParts.push(rm[1].trim());
      continue;
    }
    const wm = /^(?:⚠|Warning:)\s*(.*)$/i.exec(t);
    if (wm) {
      if (wm[1].trim()) warningParts.push(wm[1].trim());
      continue;
    }
    detailLines.push(raw);
  }

  // Dedent detail block cleanly while preserving relative indentation for multi-line diffs/commands.
  let minIndent = Infinity;
  for (const l of detailLines) {
    if (!l.trim()) continue;
    const sp = /^ */.exec(l)[0].length;
    if (sp < minIndent) minIndent = sp;
  }
  const strip = Number.isFinite(minIndent) && minIndent > 0 ? minIndent : 0;
  const detail = detailLines.map((l) => (l.trim() ? l.slice(strip) : "")).join("\n").trim();
  const reason = reasonParts.join(" ").trim();
  const warning = warningParts.join(" ").trim();

  const diffLineCount = detailLines.filter((l) => /^\s*(?:@@\s|---\s|\+\+\+\s|\d+\s+[+-]\s|[+-](?!-))/.test(l)).length;
  const isDiff = /\b(?:file edit|diff)\b/i.test(title) || diffLineCount >= 2;

  return { title, body, detail, reason, warning, isDiff, questionCount, questionIndex };
}

/**
 * Detect interactive bottom prompts (tool permission confirmations, workspace trust,
 * clarifying questions, OAuth/SSO/[y/N] auth prompts) from the live tail rows + statusLine telemetry + OSC 9;4 state.
 */
function isQuestionMarker(row, text) {
  if (!/^\?(?: |$)/.test(text)) return false;
  const marker = firstNonEmptyRun(row, text);
  return marker?.bold && marker.fg === "33";
}

// agy prints a yellow question mark on its own line if the first
// word would overflow. Both the receipt and the title can hard-wrap.
function readQuestionReceipt(rows, texts, start, limit) {
  if (!isQuestionMarker(rows[start], texts[start])) return null;
  let text = texts[start].slice(1).trim();
  let next = start + 1;
  while (next < limit && next - start < MAX_PROMPT_SCAN_ROWS) {
    const line = texts[next];
    if (!line || /^\s|^>|^Question$/.test(line) || RULE_RE.test(line) ||
        isQuestionMarker(rows[next], line) || parseToolLine(line, line) || SPINNER_RE.test(line)) break;
    if (text && !rows[next].wrapped && stringDisplayWidth(texts[next - 1]) < rows[next - 1].length - 3) break;
    text = joinProseContinuation(text, line, text, line);
    next++;
  }
  return { text, next };
}

function questionListStart(rows, texts, end, count) {
  let start = end;
  for (let k = end - 1; k >= 0 && end - k <= MAX_PROMPT_SCAN_ROWS && count > 0; k--) {
    if (!texts[k].trim() || isUserPromptRow(rows[k], texts[k])) break;
    if (!isQuestionMarker(rows[k], texts[k])) continue;
    if (readQuestionReceipt(rows, texts, k, start).next !== start) break;
    start = k;
    count--;
  }
  return start;
}

function detectPendingPrompt(tailRows, tailTexts, { telemetry = null, osc94 = null } = {}) {
  const confirmationFlag = telemetry?.tool_confirmation_pending === true;
  const oscWarning = osc94?.state === "warning";
  const texts = tailTexts;

  // Widen scan window to 80 rows so multi-line file-edit diffs never truncate prompt titles/headers.
  let startScan = Math.max(0, texts.length - MAX_PROMPT_SCAN_ROWS);
  // A prior turn or a blue pasted example cannot be the live auth form.
  for (let i = texts.length - 1; i >= startScan; i--) {
    if (!isUserPromptRow(tailRows[i], texts[i])) continue;
    startScan = i + 1;
    while (startScan < texts.length) {
      const run = firstNonEmptyRun(tailRows[startScan], texts[startScan]);
      if (run && !(run.bold && isBluePromptFg(run.fg))) break;
      startScan++;
    }
    break;
  }
  const sliceRows = tailRows.slice(startScan);
  const slice = texts.slice(startScan);
  // R16: Unwrap single-column Unicode box borders (`╭─...─╮ / │ ... │ / ╰─...─╯`) before matching prompt headers/options.
  const uSlice = slice.map(unwrapPromptBoxLine);

  // Locate nav hint near the bottom (searching backward so earlier prose never hijacks navIdx).
  let navIdx = -1;
  for (let i = uSlice.length - 1; i >= Math.max(0, uSlice.length - 12); i--) {
    if (/^esc to cancel\s+⚑ \d+ needs you · alt\+\[ agents$/i.test(slice[i].trim())) continue;
    if (!TOAST_LINE_RE.test(slice[i]) && !STATUS_BAR_RE.test(slice[i]) && PROMPT_NAV_HINT_RE.test(uSlice[i]) && !PICKER_OVERLAY_LINE_RE.test(uSlice[i])) {
      navIdx = i;
      break;
    }
  }
  const navText = navIdx >= 0 ? uSlice[navIdx] : "";
  const trustIdx = uSlice.findIndex((line) => TRUST_PROMPT_RE.test(line));
  const authIdx = uSlice.findIndex((line) => AUTH_PROMPT_RE.test(line));

  let lastNonEmptyIdx = uSlice.length - 1;
  while (lastNonEmptyIdx >= 0 && !uSlice[lastNonEmptyIdx].trim()) lastNonEmptyIdx -= 1;
  const lastNonEmptyLine = lastNonEmptyIdx >= 0 ? uSlice[lastNonEmptyIdx] : "";
  const yesNoPrompt = lastNonEmptyIdx >= 0 && YES_NO_PROMPT_RE.test(lastNonEmptyLine) && !isUserPromptRow(sliceRows[lastNonEmptyIdx], slice[lastNonEmptyIdx]);

  if (!confirmationFlag && !oscWarning && navIdx < 0 && trustIdx < 0 && authIdx < 0 && !yesNoPrompt) {
    return null;
  }

  // Never mistake a `/projects`, `/resume`, `/model`, `/effort`, or `/permissions` picker overlay
  // for a tool approval / trust / question prompt card.
  const numberedCard = navIdx >= 0 && uSlice.slice(0, navIdx).some(line => /^Question \d+\/\d+:/.test(line.trim()));
  if (!numberedCard && !confirmationFlag && trustIdx < 0 && authIdx < 0 && uSlice.some((line) => PICKER_OVERLAY_LINE_RE.test(line) || PICKER_OVERLAY_HEADER_RE.test(line.trim()))) {
    return null;
  }

  const extendToOpeningBoxTop = (startIdx) => {
    let idx = startIdx;
    while (idx > 0 && !slice[idx - 1].trim()) idx -= 1;
    if (idx > 0 && PROMPT_BOX_TOP_RE.test(slice[idx - 1])) return idx - 1;
    return startIdx;
  };

  const isHardTranscriptBoundary = (idx) => {
    const raw = slice[idx];
    const u = uSlice[idx];
    const t = u.trim();
    if (!t) return false;
    if (
      RULE_RE.test(t) ||
      isBlockArtRow(raw) ||
      BANNER_HEADER_RE.test(raw) ||
      isUserPromptRow(sliceRows[idx], raw) ||
      isThoughtHeaderRow(sliceRows[idx], raw, raw.trim()) ||
      PANEL_BOX_TOP_RE.test(raw) ||
      STATUS_BAR_RE.test(raw)
    ) {
      return true;
    }
    if (!/^ {2,}/.test(raw) && (TOOL_HEAD_RE.test(t) || MULTIWORD_TOOL_HEAD_RE.test(t))) {
      if (parseToolLine(t, raw, { hasFollowingOutput: true })) return true;
    }
    return false;
  };

  const buildNonMenuAuthOrYesNoPrompt = (anchor) => {
    let promptStartInSlice = anchor;
    for (let i = anchor - 1; i >= 0; i--) {
      if (PROMPT_BOX_TOP_RE.test(slice[i])) {
        promptStartInSlice = i;
        break;
      }
      const t = uSlice[i].trim();
      if (!t) continue;
      if (isHardTranscriptBoundary(i)) {
        break;
      }
      promptStartInSlice = i;
    }
    promptStartInSlice = extendToOpeningBoxTop(promptStartInSlice);
    const blockLines = uSlice.slice(promptStartInSlice, lastNonEmptyIdx + 1);
    const blockText = blockLines.join("\n");
    const nonUrlBlockText = blockText.replace(AUTH_URL_GLOBAL_RE, " ");
    const firstContentLine = blockLines.map((l) => l.trim()).find(Boolean) || "";
    const looksToolApprovalHeader = TOOL_APPROVAL_TITLE_RE.test(firstContentLine);
    const expectsTextInput = /(?:paste|enter)\s+(?:the\s+)?(?:authorization|verification|auth)\s+code/i.test(nonUrlBlockText);
    const expectsYesNo = !expectsTextInput && yesNoPrompt;
    // R50: Never classify a prompt as `auth` solely from `Boolean(authUrl)`; require `authIdx >= 0`
    // or explicit auth/SSO/OAuth wording that does not match a tool-approval header.
    const isAuthKind = authIdx >= 0 || (!looksToolApprovalHeader && /\b(?:sign\s*in|sso|oauth|login|auth(?:oriz|entic))\b/i.test(nonUrlBlockText));
    const authUrl = isAuthKind ? extractSafeAuthUrl(blockText) : null;
    const defaultYes = /\[Y\/n\]/.test(lastNonEmptyLine);
    const ynOptions = expectsYesNo
      ? [
          { index: 0, label: "Yes", selected: defaultYes },
          { index: 1, label: "No", selected: !defaultYes },
        ]
      : [];
    const header = splitPromptHeaderDetails(blockLines, { isAuth: isAuthKind });
    return {
      kind: isAuthKind ? "auth" : "approval",
      title: header.title || (isAuthKind ? "Sign in required" : "Approval required"),
      body: header.body,
      detail: header.detail,
      reason: header.reason,
      warning: header.warning,
      isDiff: false,
      selectedIndex: expectsYesNo ? (defaultYes ? 0 : 1) : -1,
      options: ynOptions,
      optionsPending: false,
      multiSelect: false,
      denyOptionIndex: expectsYesNo ? 1 : -1,
      feedbackOptionIndex: -1,
      alwaysDenyOptionIndex: -1,
      writeInOptionIndex: -1,
      escAllowed: !ESC_DISABLED_HINT_RE.test(navText),
      authUrl,
      expectsTextInput,
      expectsYesNo,
      cutoffOffset: startScan + Math.max(0, promptStartInSlice),
    };
  };

  const searchEnd = navIdx >= 0 ? navIdx : uSlice.length;

  // R17: Handle OAuth auth-code paste prompts and trailing `[y/N]` prompts BEFORE scanning backward
  // for menu `selectedIdx`, so BubbleTea textinput placeholders (`> Paste code here`) or earlier
  // `> ` blockquotes in the last 80 rows can never hijack or drop OAuth / `[y/N]` prompts.
  if (authIdx >= 0) {
    const authTailText = uSlice.slice(authIdx, lastNonEmptyIdx + 1).join("\n");
    const authExpectsCode = /(?:paste|enter)\s+(?:the\s+)?(?:authorization|verification|auth)\s+code/i.test(authTailText);
    if (authExpectsCode || (yesNoPrompt && lastNonEmptyIdx >= authIdx)) {
      return buildNonMenuAuthOrYesNoPrompt(authIdx);
    }
  }
  if (yesNoPrompt && (navIdx < 0 || lastNonEmptyIdx > navIdx)) {
    return buildNonMenuAuthOrYesNoPrompt(authIdx >= 0 ? authIdx : lastNonEmptyIdx);
  }

  // R17: Bound backward `selectedIdx` scan to the prompt tail so earlier `> ` blockquotes or prose
  // across transcript/tool/header boundaries can never hijack a pending approval.
  const scanFloor = authIdx >= 0 ? authIdx + 1 : 0;
  let selectedIdx = -1;
  for (let i = searchEnd - 1; i >= scanFloor; i--) {
    if (PROMPT_BOX_TOP_RE.test(slice[i])) break;
    if (isHardTranscriptBoundary(i)) break;
    const u = uSlice[i];
    const ut = u.trim();
    if (!ut) continue;
    if (
      /^\s*(?:>|❯|›)\s+\S/.test(u) &&
      !RULE_RE.test(ut) &&
      !isUserPromptRow(sliceRows[i], slice[i])
    ) {
      selectedIdx = i;
      break;
    }
    // Menu options always appear below their prompt title/header — stop if we crossed above one.
    if (TOOL_APPROVAL_TITLE_RE.test(ut) || TRUST_PROMPT_RE.test(u) || ASK_QUESTION_HEADER_RE.test(ut) || AUTH_PROMPT_RE.test(u)) {
      break;
    }
  }

  if (selectedIdx < 0 && authIdx >= 0) {
    return buildNonMenuAuthOrYesNoPrompt(authIdx);
  }

  if (selectedIdx < 0 && !confirmationFlag && trustIdx < 0) {
    return null;
  }

  const options = [];
  let multiSelect = false;
  let optStart = selectedIdx;
  let optEnd = selectedIdx;

  // Parse option list using style+column-aware sibling matching (never swallowing indented body/command/diff/Reason lines,
  // and never dropping >90-char options).
  if (selectedIdx >= 0) {
    const parseOptionCandidate = (rawLine) => {
      const mCursor = /^(\s*)(?:([>❯›])\s+)?(.*)$/.exec(rawLine);
      if (!mCursor) return null;
      const leadIndent = mCursor[1].length;
      const hasCursor = Boolean(mCursor[2]);
      const rest = mCursor[3] || "";
      if (!rest.trim()) return null;
      const labelCol = rawLine.length - rest.length;

      const checkboxText = numberedCard && /space\s+Toggle/i.test(navText)
        ? rest.replace(/^\d+[.)]\s+/, "") : rest;
      const cbMatch = /^\[([ xX✓✔])\]\s+(.+)$/.exec(checkboxText);
      if (cbMatch) {
        return { style: "checkbox", hasCursor, leadIndent, labelCol, checked: cbMatch[1] !== " ", label: cbMatch[2].trim() };
      }
      const radioMatch = /^([○●◉◯])\s+(.+)$/.exec(rest);
      if (radioMatch) {
        return { style: "radio", hasCursor, leadIndent, labelCol, label: radioMatch[2].trim() };
      }
      const numMatch = /^(\d+)[.)]\s+(.+)$/.exec(rest);
      if (numMatch) {
        return { style: "numbered", hasCursor, leadIndent, labelCol, num: Number.parseInt(numMatch[1], 10), label: numMatch[2].trim() };
      }
      return { style: "plain", hasCursor, leadIndent, labelCol, label: rest.trim() };
    };

    const selParsed = parseOptionCandidate(uSlice[selectedIdx]);
    if (selParsed) {
      const TRAILING_GROUP_ACTION_RE = /^(?:submit|write[- ]?in|other|skip|cancel)\b/i;

      const isBoundaryRow = (idx) => {
        const raw = slice[idx];
        const u = uSlice[idx];
        const t = u.trim();
        return (
          !t ||
          isPromptBoxBorderRow(raw) ||
          RULE_RE.test(t) ||
          isUserPromptRow(sliceRows[idx], raw) ||
          PROMPT_NAV_HINT_RE.test(t) ||
          isBlockArtRow(raw) ||
          BANNER_LINE_RE.test(raw)
        );
      };

      let baseStyle = selParsed.style;
      let baseCol = selParsed.labelCol;
      let startedOnTrailingAction = false;

      // When the PTY cursor lands on a trailing plain action row (`> Submit`, `> Write-in...`, `> Cancel`)
      // below a checkbox or radio group (e.g. during multi-select Submit navigation or arrowing down),
      // look upward past any immediately preceding trailing action rows to preserve the parent group's style & options.
      if ((baseStyle === "plain" || (numberedCard && baseStyle === "numbered")) && TRAILING_GROUP_ACTION_RE.test(selParsed.label)) {
        let probe = selectedIdx - 1;
        while (probe >= scanFloor) {
          if (isBoundaryRow(probe)) break;
          const cand = parseOptionCandidate(uSlice[probe]);
          if (cand && (cand.style === "checkbox" || cand.style === "radio") && Math.abs(cand.labelCol - baseCol) <= 3) {
            baseStyle = cand.style;
            baseCol = cand.labelCol;
            startedOnTrailingAction = true;
            break;
          }
          if (cand && cand.style === "plain" && TRAILING_GROUP_ACTION_RE.test(cand.label) && Math.abs(cand.labelCol - baseCol) <= 3) {
            probe -= 1;
            continue;
          }
          const rawLine = uSlice[probe];
          const indent = /^ */.exec(rawLine)[0].length;
          if (sliceRows[probe]?.wrapped || (indent > baseCol && !NON_OPTION_BODY_RE.test(rawLine.trim()))) {
            probe -= 1;
            continue;
          }
          break;
        }
      }

      if (baseStyle === "checkbox") multiSelect = true;

      let seenPrimaryGroupUp = !startedOnTrailingAction;

      const matchesSibling = (cand, direction, expectedNum) => {
        if (!cand) return false;
        if (NON_OPTION_BODY_RE.test(cand.label)) return false;
        if (baseStyle === "numbered") {
          return cand.style === "numbered" && cand.num === expectedNum;
        }
        if (baseStyle === "checkbox") {
          if (cand.style === "checkbox") return true;
          // Allow trailing `Submit` / `Write-in...` / `Cancel` rows below checkboxes (and while walking upward from one before reaching checkboxes).
          if ((direction === "down" || (direction === "up" && !seenPrimaryGroupUp)) && TRAILING_GROUP_ACTION_RE.test(cand.label) && Math.abs(cand.labelCol - baseCol) <= 3) {
            return true;
          }
          return false;
        }
        if (baseStyle === "radio") {
          if (cand.style === "radio") return true;
          if ((direction === "down" || (direction === "up" && !seenPrimaryGroupUp)) && /^(?:write[- ]?in|other|submit|skip|cancel)\b/i.test(cand.label) && Math.abs(cand.labelCol - baseCol) <= 3) {
            return true;
          }
          return false;
        }
        // `plain` style (e.g. `> Yes, I trust this folder` / `  No, exit`):
        if (/[?:]$/.test(cand.label)) return false;
        if (cand.hasCursor) return true;
        if (Math.abs(cand.labelCol - baseCol) > 2) return false;
        if (KNOWN_CHOICE_PREFIX_RE.test(cand.label)) return true;
        if (direction === "down" && (trustIdx >= 0 || navIdx >= 0) && !/^(?:\/|\.\.?\/|https?:\/\/|[+-]\s|\d+\s+[+-])/.test(cand.label)) {
          return true;
        }
        return false;
      };

      const isContinuationOfPrevOption = (idx, prevOptCol) => {
        const raw = slice[idx];
        const u = uSlice[idx];
        const t = u.trim();
        if (!t || isPromptBoxBorderRow(raw) || RULE_RE.test(t) || PROMPT_NAV_HINT_RE.test(t) || isUserPromptRow(sliceRows[idx], raw)) return false;
        if (sliceRows[idx]?.wrapped) return true;
        const indent = /^ */.exec(u)[0].length;
        return indent > prevOptCol && !NON_OPTION_BODY_RE.test(t);
      };

      // Expand upward from selectedIdx across contiguous sibling options (allowing wrapped/description lines in between).
      let prevNumUp = selParsed.num;
      let cursorUp = selectedIdx - 1;
      while (cursorUp >= scanFloor) {
        if (isBoundaryRow(cursorUp)) break;
        const cand = parseOptionCandidate(uSlice[cursorUp]);
        if (matchesSibling(cand, "up", baseStyle === "numbered" ? prevNumUp - 1 : undefined)) {
          optStart = cursorUp;
          if (baseStyle === "numbered") prevNumUp = cand.num;
          if ((baseStyle === "checkbox" && cand.style === "checkbox") || (baseStyle === "radio" && cand.style === "radio")) {
            seenPrimaryGroupUp = true;
          }
          cursorUp -= 1;
          continue;
        }
        // Check if this line is a soft-wrap or indented sub-description belonging to an earlier sibling option above it.
        if (baseStyle === "numbered" || baseStyle === "checkbox" || baseStyle === "radio") {
          let lookUp = cursorUp - 1;
          let foundSiblingAbove = false;
          while (lookUp >= scanFloor && cursorUp - lookUp <= 3) {
            if (isBoundaryRow(lookUp)) break;
            const aboveCand = parseOptionCandidate(uSlice[lookUp]);
            if (matchesSibling(aboveCand, "up", baseStyle === "numbered" ? prevNumUp - 1 : undefined)) {
              foundSiblingAbove = true;
              break;
            }
            if (!isContinuationOfPrevOption(lookUp, baseCol)) break;
            lookUp -= 1;
          }
          if (foundSiblingAbove && isContinuationOfPrevOption(cursorUp, baseCol)) {
            cursorUp -= 1;
            continue;
          }
        }
        break;
      }

      // Expand downward from selectedIdx across sibling options and wrapped/description continuations.
      let prevNumDown = selParsed.num;
      let cursorDown = selectedIdx + 1;
      while (cursorDown < searchEnd) {
        if (isBoundaryRow(cursorDown)) break;
        const cand = parseOptionCandidate(uSlice[cursorDown]);
        if (matchesSibling(cand, "down", baseStyle === "numbered" ? prevNumDown + 1 : undefined)) {
          optEnd = cursorDown;
          if (baseStyle === "numbered") prevNumDown = cand.num;
          cursorDown += 1;
          continue;
        }
        if (isContinuationOfPrevOption(cursorDown, baseCol)) {
          optEnd = cursorDown;
          cursorDown += 1;
          continue;
        }
        break;
      }

      // Build structured options from uSlice[optStart..optEnd], folding wrapped labels & deeper descriptions.
      let expectedNum = null;
      for (let i = optStart; i <= optEnd; i++) {
        const u = uSlice[i];
        if (!u.trim()) continue;
        const cand = parseOptionCandidate(u);
        const isFirst = options.length === 0;
        const isNewOption = isFirst || (
          !sliceRows[i]?.wrapped &&
          cand &&
          (
            baseStyle === "numbered"
              ? (cand.style === "numbered" && (expectedNum === null || cand.num === expectedNum))
              : baseStyle === "checkbox"
                ? (cand.style === "checkbox" || TRAILING_GROUP_ACTION_RE.test(cand.label))
                : baseStyle === "radio"
                  ? (cand.style === "radio" || TRAILING_GROUP_ACTION_RE.test(cand.label))
                  : matchesSibling(cand, "down", undefined)
          )
        );
        if (isNewOption && cand) {
          const isSubmitRow = multiSelect && cand.style !== "checkbox" && /^submit\b/i.test(cand.label);
          const entry = {
            index: options.length,
            label: cand.label,
            selected: cand.hasCursor,
            ...(cand.style === "checkbox" ? { checked: cand.checked } : {}),
            ...(isSubmitRow ? { isSubmitRow: true } : {}),
          };
          options.push(entry);
          if (baseStyle === "numbered") expectedNum = cand.num + 1;
        } else if (options.length > 0) {
          const prev = options[options.length - 1];
          const cont = u.trim();
          if (sliceRows[i]?.wrapped || /^[(\[,a-z]/.test(cont)) {
            prev.label = `${prev.label}${sliceRows[i]?.wrapped ? cont : ` ${cont}`}`.trim();
          } else {
            prev.description = prev.description ? `${prev.description} ${cont}` : cont;
          }
        }
      }
    }
  }

  // R17: Never fabricate a 1-option approval card from an unrelated `> ` line; require at least 2 options.
  if (options.length < 2) {
    if (authIdx >= 0) {
      return buildNonMenuAuthOrYesNoPrompt(authIdx);
    }
    if (!confirmationFlag && trustIdx < 0) {
      return null;
    }
    options.length = 0;
    multiSelect = false;
  }

  const optionsPending = options.length < 2;
  if (optionsPending && !confirmationFlag && trustIdx < 0) return null;

  let promptStartInSlice;
  let rawHeaderLines;
  if (optionsPending) {
    // When TUI options have not rendered yet (`optionsPending === true`), never blindly walk backward
    // over arbitrary assistant prose — only anchor if a recognized prompt header line is present in the tail.
    let anchoredHeaderIdx = -1;
    for (let i = searchEnd - 1; i >= 0; i--) {
      if (PROMPT_BOX_TOP_RE.test(slice[i])) {
        if (anchoredHeaderIdx >= 0) break;
        continue;
      }
      const u = uSlice[i];
      const line = u.trim();
      if (!line) continue;
      if (TRUST_PROMPT_RE.test(u)) {
        let trustStart = i;
        for (let k = i - 1; k >= Math.max(0, i - 4); k--) {
          if (/^\s*Accessing workspace:/i.test(uSlice[k])) {
            trustStart = k;
            break;
          }
          if (PROMPT_BOX_TOP_RE.test(slice[k]) || isHardTranscriptBoundary(k)) break;
        }
        anchoredHeaderIdx = trustStart;
        break;
      }
      if (TOOL_APPROVAL_TITLE_RE.test(line) || AUTH_PROMPT_RE.test(u)) {
        anchoredHeaderIdx = i;
        break;
      }
      if (ASK_QUESTION_HEADER_RE.test(line)) {
        let qStart = i;
        for (let k = i - 1; k >= Math.max(0, i - 2); k--) {
          const kt = uSlice[k].trim();
          if (!kt) continue;
          if (ASK_QUESTION_HEADER_RE.test(kt)) qStart = k;
          break;
        }
        anchoredHeaderIdx = qStart;
        break;
      }
      if (isHardTranscriptBoundary(i)) {
        break;
      }
    }
    if (anchoredHeaderIdx >= 0) {
      promptStartInSlice = extendToOpeningBoxTop(anchoredHeaderIdx);
      rawHeaderLines = uSlice.slice(promptStartInSlice, searchEnd);
    } else {
      promptStartInSlice = searchEnd;
      rawHeaderLines = [];
    }
  } else {
    // Cut off everything from the start of the interactive prompt block BEFORE computing headerLines
    // so prior chat messages in the scan window never bleed into prompt.title / prompt.body.
    promptStartInSlice = optStart >= 0 ? optStart : searchEnd;
    for (let i = promptStartInSlice - 1; i >= 0; i--) {
      if (PROMPT_BOX_TOP_RE.test(slice[i])) {
        promptStartInSlice = i;
        break;
      }
      const u = uSlice[i];
      const line = u.trim();
      if (!line) continue;
      if (isHardTranscriptBoundary(i)) {
        break;
      }
      promptStartInSlice = i;
    }
    promptStartInSlice = extendToOpeningBoxTop(promptStartInSlice);
    rawHeaderLines = uSlice.slice(promptStartInSlice, optStart >= 0 ? optStart : searchEnd);
  }

  const header = splitPromptHeaderDetails(rawHeaderLines, { isTrust: trustIdx >= 0, isAuth: authIdx >= 0 });

  // The live card repeats the yellow transcript question above its divider.
  const numbered = /^Question (\d+)\/(\d+):\s*(.*)$/.exec(header.title);
  if (numbered) {
    header.questionIndex = Math.max(0, Number(numbered[1]) - 1);
    header.questionCount = Number(numbered[2]);
    header.title = numbered[3];
    if (header.body && !header.title) {
      for (const line of header.body.split("\n")) {
        header.title = joinProseContinuation(header.title, line, header.title, line);
      }
      header.body = "";
      header.detail = "";
    }
    let k = promptStartInSlice - 1;
    while (k >= 0 && !slice[k].trim()) k--;
    if (k >= 1 && RULE_RE.test(slice[k]) && slice[k - 1].trim() === "Question") {
      promptStartInSlice = k - 1;
      k -= 2;
      while (k >= 0 && !slice[k].trim()) k--;
      const start = questionListStart(sliceRows, slice, k + 1, header.questionCount);
      if (start <= k) promptStartInSlice = start;
    }
  }

  const roles = classifyPromptOptionRoles(options);
  const currentSelected = optionsPending ? -1 : Math.max(0, options.findIndex((o) => o.selected));
  const title = header.title || (confirmationFlag ? "Approval required" : "Input required");

  const looksApprovalByOptions =
    roles.denyOptionIndex >= 0 &&
    options.some((o) => /^(?:yes,?\s*(?:allow|accept|grant|elevate|proceed|approve)|allow\b)/i.test(o.label));
  const kind = numbered ? "question" : trustIdx >= 0
    ? "trust"
    : authIdx >= 0
      ? "auth"
      : (confirmationFlag || TOOL_APPROVAL_TITLE_RE.test(title) || /y\/enter\s*confirm/i.test(navText) || header.isDiff || looksApprovalByOptions)
        ? "approval"
        : "question";

  // R20: On domain `question` prompts, only assign `denyOptionIndex` to an exact terminal Cancel/Skip/Back
  // action so domain choices starting with "No, ..." or secondary options are never stripped from selectable choices.
  let denyOptionIndex = roles.denyOptionIndex;
  if (kind === "question") {
    denyOptionIndex = options.findIndex((o) => QUESTION_TERMINAL_CANCEL_RE.test(String(o?.label || "").trim()));
  }

  const submitOptionIndex = multiSelect ? options.findIndex((o) => o.isSubmitRow === true) : -1;
  const escAllowed = !optionsPending && !ESC_DISABLED_HINT_RE.test(navText) && (trustIdx < 0 || /\besc\b/i.test(navText));

  return {
    kind,
    title,
    body: header.body,
    detail: header.detail,
    reason: header.reason,
    warning: header.warning,
    isDiff: header.isDiff,
    selectedIndex: currentSelected,
    options,
    optionsPending,
    multiSelect,
    ...(submitOptionIndex >= 0 ? { submitOptionIndex } : {}),
    ...(Number.isInteger(header.questionCount) ? { questionCount: header.questionCount } : {}),
    ...(Number.isInteger(header.questionIndex) ? { questionIndex: header.questionIndex } : {}),
    denyOptionIndex,
    feedbackOptionIndex: roles.feedbackOptionIndex,
    alwaysDenyOptionIndex: roles.alwaysDenyOptionIndex,
    writeInOptionIndex: roles.writeInOptionIndex,
    escAllowed,
    authUrl: kind === "auth" ? extractSafeAuthUrl(rawHeaderLines.join("\n")) : null,
    expectsTextInput: false,
    expectsYesNo: false,
    cutoffOffset: startScan + Math.max(0, promptStartInSlice),
  };
}

// agy 1.6.1 paints inline menus below the composer. Mask rows rather
// than splicing them, preserving VT erase coordinates and card offsets.
const COMPLETION_NAV_RE = /^↑\/↓ Navigate · enter Select · tab Complete$/;
const MENU_NAV_RE = /^(?:Keyboard:\s*(?:↑\/↓|←\/→)|↑\/↓ Scroll · pgup\/pgdown Page|↑\/↓ Navigate · enter Select$)/;
const PRIVATE_MENU_RE = /^(?:Settings|Cloud Plugins(?: \(updating\.\.\.\))?|Tasks|Create New Agents|Hooks|Action required(?: \(\d+ left\))?|└ Models & Quota|Antigravity CLI\s+general\s+commands\s+shortcuts.*)$/;

// agy can repaint a wider composer after SIGWINCH. Match its frame and
// shortcut labels on logical lines only. Map back to physical rows before
// parsing messages, so card offsets, styling and erase boundaries stay valid.
function scanComposerChrome(rows, texts) {
  if (!rows.some(row => row.wrapped)) {
    const menu = maskComposerMenus(rows, texts);
    return { ...menu, rawContentEnd: findBottomChromeCutoff(rows, menu.masked) };
  }
  const heads = [], lines = [], offsets = [];
  for (let i = 0; i < texts.length;) {
    const { text, endIdx } = collectWrappedText(rows, texts, i, texts.length);
    offsets.push(i);
    heads.push(rows[i]);
    lines.push(text);
    i = endIdx + 1;
  }
  offsets.push(texts.length);
  const menu = maskComposerMenus(heads, lines);
  const rawContentEnd = offsets[findBottomChromeCutoff(heads, menu.masked)];
  let masked = texts;
  if (menu.masked !== lines) {
    masked = texts.slice();
    for (let i = 0; i < lines.length; i++) {
      if (menu.masked[i] !== lines[i]) masked.fill("", offsets[i], offsets[i + 1]);
    }
  }
  return { ...menu, masked, rawContentEnd };
}

function maskComposerMenus(rows, texts) {
  let result = texts;
  let liveComposerMenu = false;
  let livePicker = false;
  let artifactReview = false;
  function mask(start, end) {
    if (result === texts) result = texts.slice();
    result.fill("", start, end);
  }
  for (let i = 0; i + 1 < texts.length; i++) {
    if (texts[i] === "Antigravity CLI requires permission to read, edit, and execute files here." &&
        i >= 2 && isBlockArtRow(texts[i - 2]) && !texts[i - 1] && !texts[i + 1] &&
        texts[i + 2] === "> Yes, I trust this folder" && texts[i + 3]?.trim() === "No, exit") {
      mask(i, i + 4);
      continue;
    }
    // The top of a completion list may already be overwritten. Walk
    // backward only over its exact pager and aligned slash suggestions.
    if (COMPLETION_NAV_RE.test(texts[i].trim()) && i >= 2 && !texts[i - 1].trim() &&
        /^\s*↓ \d+ more$/.test(texts[i - 2])) {
      let k = i - 2;
      while (k > 0 && /^ {2}\/[\w-]+ {2,}/.test(texts[k - 1])) k--;
      if (k > 0 && /^─{5,}/.test(texts[k - 1])) k--;
      mask(k, i + 1);
      continue;
    }
    // During an erase/redraw a partial splash can overwrite the input row
    // and leave the previous menu under the surviving right-hand rule.
    const splashRule = /─{20,}$/.test(texts[i]) && (isBlockArtRow(texts[i]) ||
      (i > 0 && isBlockArtRow(texts[i - 1])));
    if ((!RULE_RE.test(texts[i]) && !splashRule) || isUserPromptRow(rows[i + 1], texts[i + 1])) continue;
    const framed = /^>(?:\s.*)?$/.test(texts[i + 1]) && RULE_RE.test(texts[i + 2] || "");
    if ((framed || /^> \//.test(texts[i + 1])) && i > 0 && /^\s+\d+ artifacts? · \/artifact to review$/.test(texts[i - 1])) mask(i - 1, i);
    if (RULE_RE.test(texts[i]) && texts[i + 1].trim() === "┃") {
      let k = i + 1;
      while (k + 1 < texts.length && /^ ?┃ /.test(texts[k + 1])) k++;
      if (texts[k].trim() === "┃ Tab to expand · Enter/Esc to dismiss") mask(i, k + 1);
    }
    const start = framed ? i + 3 : i + 1;
    const title = texts[start]?.trim() || "";
    const privateMenu = (framed || splashRule) && (PRIVATE_MENU_RE.test(title) || rows[start]?._clippedPanel === true);
    const picker = privateMenu || (framed && PICKER_OVERLAY_HEADER_RE.test(title));
    const completion = /^>\s+\//.test(title) || (framed && (title === "No matches" || /^>\s+\//.test(texts[i + 1])));
    if (!picker && !completion) continue;
    for (let j = start; j < Math.min(start + MAX_PROMPT_SCAN_ROWS, texts.length); j++) {
      const line = texts[j].trim();
      if (isUserPromptRow(rows[j], texts[j]) || TRUST_PROMPT_RE.test(line) || AUTH_PROMPT_RE.test(line) ||
          TOOL_APPROVAL_TITLE_RE.test(line) || YES_NO_PROMPT_RE.test(line) || parseToolLine(line, texts[j])) break;
      const nav = picker ? MENU_NAV_RE : COMPLETION_NAV_RE;
      if (nav.test(line)) {
        if (/^esc Go back(?: \/ Clear search)?$/i.test(texts[j + 1]?.trim())) j++;
        while (j + 1 < texts.length && !texts[j + 1].trim()) j++;
        if (STATUS_BAR_RE.test(texts[j + 1] || "")) j++;
        if (!texts.slice(j + 1).some(line => line.trim())) {
          liveComposerMenu = true;
          // A framed Settings, Usage or Plugins panel owns keyboard input
          // just like /model. Artifact review requires an explicit decision.
          livePicker = framed && picker;
          artifactReview = livePicker && title.startsWith("Action required");
        }
        mask(i, j + 1);
        i = j;
        break;
      }
      // Split PTY writes can expose account details before the footer arrives.
      if (STATUS_BAR_RE.test(line) || (RULE_RE.test(line) && texts[j + 1] === ">")) {
        if (privateMenu) mask(i, j);
        break;
      }
      if (j === texts.length - 1 && (privateMenu ||
          (framed && completion && /^> \/\S+ {2,}/.test(title)))) mask(i, j + 1);
    }
  }
  return { masked: result, liveComposerMenu, livePicker, artifactReview };
}

function findBottomChromeCutoff(rows, texts) {
  let cutoff = texts.length;
  // A bracketed paste can occupy more than the four rows scanned below.
  // Require the actual bright-blue composer, two rule lines and live footer.
  const bottomRule = texts.length - 2;
  if (bottomRule > 1 && STATUS_BAR_RE.test(texts.at(-1)) && RULE_RE.test(texts[bottomRule])) {
    for (let i = bottomRule - 1; i >= Math.max(1, bottomRule - MAX_PROMPT_SCAN_ROWS); i--) {
      if (!/^>(?: |$)/.test(texts[i]) || !RULE_RE.test(texts[i - 1])) continue;
      const marker = firstNonEmptyRun(rows[i], texts[i]);
      if (marker?.fg === "94" && !marker.bold) return i - 1;
      break;
    }
  }
  for (let i = texts.length - 1; i >= Math.max(0, texts.length - 16); i--) {
    const line = texts[i].trim();
    if (!line) continue;
    if (/^>(?:\s.*)?$/.test(line) && !isUserPromptRow(rows[i], texts[i])) {
      const hasRuleAbove = i > 0 && RULE_RE.test(texts[i - 1].trim());
      let ruleBelowIdx = -1;
      for (let k = i + 1; k < Math.min(texts.length, i + 5); k++) {
        if (RULE_RE.test(texts[k].trim())) { ruleBelowIdx = k; break; }
      }
      if (hasRuleAbove || ruleBelowIdx >= 0) {
        // Ensure this `──── / > / ────` box is genuinely the LIVE bottom composer and not an earlier
        // turn's composer box sitting above newly printed transcript / interactive prompt rows.
        const afterBoxStart = ruleBelowIdx >= 0 ? ruleBelowIdx + 1 : i + 1;
        let hasLiveContentBelow = false;
        for (let k = afterBoxStart; k < texts.length; k++) {
          const u = unwrapPromptBoxLine(texts[k]);
          const t = u.trim();
          if (!t || STATUS_BAR_RE.test(t)) continue;
          if (
            PROMPT_NAV_HINT_RE.test(u) ||
            TRUST_PROMPT_RE.test(u) ||
            AUTH_PROMPT_RE.test(u) ||
            TOOL_APPROVAL_TITLE_RE.test(t) ||
            YES_NO_PROMPT_RE.test(t) ||
            /^\s*(?:>|❯|›)\s+\S/.test(u) ||
            isUserPromptRow(rows[k], texts[k]) ||
            parseToolLine(t, texts[k]) ||
            isThoughtHeaderRow(rows[k], texts[k], texts[k].trim()) ||
            PANEL_BOX_TOP_RE.test(texts[k]) ||
            SPINNER_RE.test(t)
          ) {
            hasLiveContentBelow = true;
            break;
          }
        }
        if (hasLiveContentBelow) continue;
        cutoff = hasRuleAbove ? i - 1 : i;
        break;
      }
    }
  }
  return cutoff;
}

function stringDisplayWidth(str) {
  let width = 0;
  for (const ch of String(str || "")) {
    width += codePointWidth(ch.codePointAt(0));
  }
  return width;
}

function firstTokenDisplayWidth(str) {
  const clean = String(str || "").trimStart();
  if (!clean) return 0;
  const match = /^\S+/.exec(clean);
  return match ? stringDisplayWidth(match[0]) : 0;
}

function isCjkOrFullwidthChar(ch) {
  if (!ch) return false;
  const cp = ch.codePointAt(0);
  return (
    (cp >= 0x2e80 && cp <= 0x303f) ||
    (cp >= 0x3040 && cp <= 0x33ff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xac00 && cp <= 0xd7af) ||
    (cp >= 0xff01 && cp <= 0xff60) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  );
}

function hasUnclosedBracket(str) {
  const pairs = [["(", ")"], ["（", "）"], ["[", "]"], ["【", "】"], ["《", "》"], ["「", "」"], ["『", "』"]];
  const s = String(str || "");
  for (const [open, close] of pairs) {
    let depth = 0;
    for (const ch of s) {
      if (ch === open) depth += 1;
      else if (ch === close && depth > 0) depth -= 1;
    }
    if (depth > 0) return true;
  }
  return false;
}

const PROSE_CONT_PUNCT_START_RE = /^[，。、；：！？）》】」』”’.,;:!?\)\]]/;
const PROSE_OPEN_BRACKET_END_RE = /^[（《【「『“‘(\[]$/;

function joinProseContinuation(prevMd, nextMd, prevPlain, nextPlain) {
  const left = prevMd.trimEnd();
  const right = nextMd.trimStart();
  if (!left) return right;
  if (!right) return left;
  const prevChars = Array.from(String(prevPlain || "").trimEnd());
  const nextChars = Array.from(String(nextPlain || "").trimStart());
  const lastCh = prevChars[prevChars.length - 1] || "";
  const firstCh = nextChars[0] || "";
  const noSpace =
    (isCjkOrFullwidthChar(lastCh) && isCjkOrFullwidthChar(firstCh)) ||
    PROSE_CONT_PUNCT_START_RE.test(firstCh) ||
    PROSE_OPEN_BRACKET_END_RE.test(lastCh) ||
    (lastCh === "-" && prevChars.length >= 2 && /[A-Za-z0-9]/.test(prevChars[prevChars.length - 2]) && /^[A-Za-z0-9]/.test(firstCh));
  return noSpace ? `${left}${right}` : `${left} ${right}`;
}

// Literal Markdown examples can contain genuine picker shortcuts or tool
// headers. Require a complete fence at the assistant's two-cell margin;
// never scan across an unindented PTY frame or a submitted user turn.
function literalFence(rows, texts, start, end) {
  const open = /^  (`{3,}|~{3,})(?:[\w.+-]+)?\s*$/.exec(texts[start]);
  if (!open) return null;
  const lines = [texts[start].slice(2)];
  for (let i = start + 1; i < end; i++) {
    if (texts[i] && !texts[i].startsWith("  ")) break;
    const part = collectWrappedText(rows, texts, i, end);
    const line = part.text.slice(2);
    lines.push(line);
    i = part.endIdx;
    if (line.startsWith(open[1]) && /^(?:`+|~+)\s*$/.test(line)) return { lines, endIdx: i };
  }
  return null;
}

function collectWrappedText(rows, texts, startIdx, maxEnd) {
  let endIdx = startIdx;
  while (endIdx + 1 < maxEnd && rows[endIdx + 1].wrapped) {
    endIdx += 1;
  }
  if (endIdx === startIdx) {
    return { text: texts[startIdx], endIdx };
  }
  let joined = "";
  for (let k = startIdx; k < endIdx; k++) {
    joined += rowRawText(rows[k]);
  }
  joined += texts[endIdx];
  return { text: joined, endIdx };
}

function mergeWrappedRows(rows, texts, startIdx, maxEnd) {
  let endIdx = startIdx;
  while (endIdx + 1 < maxEnd && rows[endIdx + 1].wrapped) {
    endIdx += 1;
  }
  if (endIdx === startIdx) {
    return { row: rows[startIdx], plain: texts[startIdx], endIdx };
  }
  const merged = [];
  for (let k = startIdx; k <= endIdx; k++) {
    const r = rows[k];
    const lim = Number.isInteger(r._writtenEnd) ? Math.min(r.length, r._writtenEnd) : r.length;
    for (let x = 0; x < lim; x++) merged.push(r[x]);
  }
  merged._writtenEnd = merged.length;
  const plain = rowPlainText(merged);
  return { row: merged, plain, endIdx };
}

function mergeTableCellRows(rowList) {
  const colCount = Math.max(...rowList.map((r) => r.length));
  const merged = new Array(colCount).fill("");
  for (const r of rowList) {
    for (let c = 0; c < r.length; c++) {
      const val = r[c];
      if (!val) continue;
      merged[c] = merged[c] ? `${merged[c]} ${val}` : val;
    }
  }
  return merged;
}

function mergeIntoLastTableRow(targetRow, continuationCells) {
  const len = Math.max(targetRow.length, continuationCells.length);
  const out = new Array(len);
  for (let c = 0; c < len; c++) {
    const prev = targetRow[c] || "";
    const next = continuationCells[c] || "";
    out[c] = prev && next ? `${prev} ${next}` : (prev || next);
  }
  return out;
}

/**
 * Extract structured OpenClaude transcript items + live status + pending prompt from a VT screen
 * and `statusLine` telemetry snapshot.
 */
export function extractCloudTranscript(vtScreen, {
  telemetry = null,
  optimisticPrompts = [],
  sessionId = "cloud",
  running = true,
  awaitingFirstResponse = false,
  idState = null,
  previous = null,
  redrawing = false,
} = {}) {
  const rawRows = vtScreen ? vtScreen.getRows() : [];
  const rawTexts = new Array(rawRows.length);
  for (let idx = 0; idx < rawRows.length; idx++) rawTexts[idx] = rowPlainText(rawRows[idx]);
  const osc94 = vtScreen ? vtScreen.getOsc94() : { state: "hidden", code: 0, progress: null };

  // F059: Latch the `CSI 2J` clear boundary on `vtScreen` once a full-viewport clear is confirmed,
  // so subsequent post-clear turns remain sliced from the clear boundary and never resurrect pre-clear scrollback.
  let rows = rawRows;
  let texts = rawTexts;
  let rowsBaseAbs = 0;
  let transcriptReset = false;
  let resetKey = null;

  const eraseState = typeof vtScreen?.getEraseState === "function" ? vtScreen.getEraseState() : null;
  if (eraseState) {
    rowsBaseAbs = eraseState.baseAbs;
    let { confirmedAbsRow, confirmedSeq } = eraseState;
    const { baseAbs, lastAbsRow, lastSeq, lastRel, rejectedSeq, lastErasedPromptTexts = [] } = eraseState;
    let provisionalClearRel = -1;
    let provisionalClearHasComposer = false;
    if (lastSeq > confirmedSeq && lastSeq > rejectedSeq && lastAbsRow >= 0) {
      const postRows = rawRows.slice(lastRel);
      const postTexts = rawTexts.slice(lastRel);
      const postChromeCutoff = findBottomChromeCutoff(postRows, postTexts);
      const postHasComposer = postChromeCutoff < postTexts.length;
      let firstMeaningfulIdx = -1;
      for (let idx = 0; idx < postChromeCutoff; idx++) {
        const t = postTexts[idx].trim();
        if (
          !t ||
          RULE_RE.test(t) ||
          SPINNER_RE.test(t) ||
          TIP_LINE_RE.test(postTexts[idx]) ||
          TOAST_LINE_RE.test(postTexts[idx]) ||
          STATUS_BAR_RE.test(postTexts[idx]) ||
          CONFIG_FOOTER_RE.test(postTexts[idx]) ||
          BARE_PROMPT_RE.test(postTexts[idx])
        ) {
          continue;
        }
        firstMeaningfulIdx = idx;
        break;
      }

      // R25: Never permanently latch `confirmEraseBoundary` while the post-erase viewport has no
      // meaningful content yet (`firstMeaningfulIdx < 0`): a split-chunk SIGWINCH redraw sends
      // `CSI 2J` in chunk 1 and repaints earlier turns in chunk 2. Keep empty-tail clears provisional
      // until real post-erase content settles so a subsequent repaint can cleanly reject the erase.
      if (firstMeaningfulIdx < 0) {
        provisionalClearRel = lastRel;
        provisionalClearHasComposer = postHasComposer;
      } else {
        let isClearBoundary = false;
        const firstRow = postRows[firstMeaningfulIdx];
        const firstText = postTexts[firstMeaningfulIdx];
        if (
          isBlockArtRow(firstText) ||
          BANNER_HEADER_RE.test(firstText) ||
          CLEAR_RECEIPT_RE.test(firstText)
        ) {
          isClearBoundary = true;
        } else if (isUserPromptRow(firstRow, firstText)) {
          const normFirst = normalizePromptCompare(firstText.replace(/^\s*>\s?/, ""));
          if (normFirst.toLowerCase() === "/clear") {
            isClearBoundary = true;
          } else {
            let foundInPre = false;
            const preEnd = Math.min(lastRel, rawRows.length);
            for (let k = 0; k < preEnd; k++) {
              if (isUserPromptRow(rawRows[k], rawTexts[k])) {
                const normPre = normalizePromptCompare(rawTexts[k].replace(/^\s*>\s?/, ""));
                if (promptsMatchText(normFirst, normPre)) {
                  foundInPre = true;
                  break;
                }
              }
            }
            if (!foundInPre && Array.isArray(lastErasedPromptTexts) && lastErasedPromptTexts.length > 0) {
              for (const erasedNorm of lastErasedPromptTexts) {
                if (promptsMatchText(normFirst, erasedNorm)) {
                  foundInPre = true;
                  break;
                }
              }
            }
            isClearBoundary = !foundInPre;
          }
        }

        if (isClearBoundary) {
          vtScreen.confirmEraseBoundary?.(lastAbsRow, lastSeq);
          confirmedAbsRow = lastAbsRow;
          confirmedSeq = lastSeq;
        } else {
          vtScreen.rejectEraseBoundary?.(lastSeq);
        }
      }
    }

    if (confirmedSeq > 0 && confirmedAbsRow >= 0) {
      const confirmedRel = Math.max(0, confirmedAbsRow - baseAbs);
      if (confirmedRel > 0) {
        rows = rawRows.slice(confirmedRel);
        texts = rawTexts.slice(confirmedRel);
        rowsBaseAbs = baseAbs + Math.min(confirmedRel, rawRows.length);
      }
      if (confirmedAbsRow >= baseAbs) {
        transcriptReset = true;
        resetKey = `erase:${confirmedSeq}:${confirmedAbsRow}`;
      }
    } else if (provisionalClearRel >= 0) {
      if (provisionalClearRel > 0) {
        rows = rawRows.slice(provisionalClearRel);
        texts = rawTexts.slice(provisionalClearRel);
        rowsBaseAbs = baseAbs + Math.min(provisionalClearRel, rawRows.length);
      }
      if (lastAbsRow >= baseAbs) {
        transcriptReset = true;
        // Only emit `resetKey` on an empty post-erase viewport once the idle bottom composer prompt
        // has settled; bare mid-split `CSI 2J` keeps `resetKey = null` so service turn clocks/IDs survive.
        if (provisionalClearHasComposer) {
          resetKey = `erase:${lastSeq}:${lastAbsRow}`;
        }
      }
    }
  } else {
    const eraseBoundary = typeof vtScreen?.getEraseBoundary === "function" ? vtScreen.getEraseBoundary() : -1;
    if (eraseBoundary > 0 && eraseBoundary <= rawRows.length) {
      const postRows = rawRows.slice(eraseBoundary);
      const postTexts = rawTexts.slice(eraseBoundary);
      const postChromeCutoff = findBottomChromeCutoff(postRows, postTexts);
      let postHasConversation = false;
      for (let idx = 0; idx < postChromeCutoff; idx++) {
        const t = postTexts[idx].trim();
        if (!t || RULE_RE.test(t) || SPINNER_RE.test(t) || TIP_LINE_RE.test(postTexts[idx]) || TOAST_LINE_RE.test(postTexts[idx]) || STATUS_BAR_RE.test(postTexts[idx]) || CONFIG_FOOTER_RE.test(postTexts[idx]) || BARE_PROMPT_RE.test(postTexts[idx])) {
          continue;
        }
        postHasConversation = true;
        break;
      }
      if (!postHasConversation) {
        rows = postRows;
        texts = postTexts;
        rowsBaseAbs = eraseBoundary;
        transcriptReset = true;
        resetKey = `erase:1:${eraseBoundary}`;
      }
    }
  }

  // 1. Cut off bottom composer chrome (`──── / > / ──── / status line`) and detect transient input errors (`Unknown command: /...`).
  vtScreen?.maskResizeReplay?.(rows, texts, rowsBaseAbs);
  const { masked, liveComposerMenu, livePicker, artifactReview, rawContentEnd } = scanComposerChrome(rows, texts);
  texts = masked;
  const hasBottomComposerPrompt = rawContentEnd < texts.length;
  let contentEnd = rawContentEnd;
  let inputNotice = "";
  let inputNoticeRow = -1;
  for (let idx = rows.length - 1; idx >= Math.max(0, rawContentEnd - 2); idx--) {
    const m = UNKNOWN_CMD_LINE_RE.exec(texts[idx]);
    if (m) {
      inputNotice = m[1].trim();
      inputNoticeRow = idx;
      break;
    }
  }

  // 2. Check for interactive confirmation / trust / question / auth prompt near the bottom.
  const composerHasStatus = hasBottomComposerPrompt &&
    texts.slice(rawContentEnd).some(line => STATUS_BAR_RE.test(line) || /^\? for shortcuts\b/.test(line));
  const pendingPrompt = running && !liveComposerMenu && !composerHasStatus
    ? detectPendingPrompt(rows.slice(0, contentEnd), texts.slice(0, contentEnd), { telemetry, osc94 })
    : null;
  if (pendingPrompt && Number.isInteger(pendingPrompt.cutoffOffset) && pendingPrompt.cutoffOffset < contentEnd) {
    contentEnd = pendingPrompt.cutoffOffset;
  }

  // 3. Extract live spinner status line (`Setting up environment...`, `Running command...`, `Generating...`)
  // and trim trailing tips / mode toasts / status bars directly above the composer.
  let liveStatusText = "";
  // An uncolored example can quote the actual shortcuts. Restrict this
  // fallback to a contiguous indented sample, never a lone fold hint.
  const literalShortcut = /^    (?:\? for shortcuts|esc to cancel|\(ctrl\+o to (?:expand|collapse)\))$/i;
  const isShortcutSample = idx => literalShortcut.test(texts[idx]) &&
    (literalShortcut.test(texts[idx - 1]) || literalShortcut.test(texts[idx + 1]));
  let scanEnd = contentEnd;
  while (scanEnd > 0) {
    const rawLine = texts[scanEnd - 1];
    const trimmed = rawLine.trim();
    if (!trimmed) {
      scanEnd -= 1;
      continue;
    }
    const firstRun = firstNonEmptyRun(rows[scanEnd - 1], rawLine);
    if (firstRun?.bold && isBluePromptFg(firstRun.fg)) break;
    const isFourSpaceCode = isShortcutSample(scanEnd - 1) || (/^ {4,}\S/.test(rawLine) && rowStyledRuns(rows[scanEnd - 1], rawLine).some(isSyntaxColoredRun));
    if (!isFourSpaceCode && /^\s*┃\s+esc\s+to\s+dismiss\b/i.test(rawLine)) {
      scanEnd -= 1;
      while (scanEnd > 0 && /^\s*┃(?:\s|$)/.test(texts[scanEnd - 1])) {
        scanEnd -= 1;
      }
      continue;
    }
    if (
      !isFourSpaceCode && (
        TIP_LINE_RE.test(rawLine) ||
        TOAST_LINE_RE.test(rawLine) ||
        RULE_RE.test(trimmed) ||
        STATUS_BAR_RE.test(rawLine) ||
        MODE_CYCLE_HINT_RE.test(rawLine) ||
        CONFIG_FOOTER_RE.test(rawLine) ||
        STANDALONE_CTRL_O_HINT_RE.test(trimmed) ||
        PICKER_OVERLAY_LINE_RE.test(rawLine)
      )
    ) {
      scanEnd -= 1;
      continue;
    }
    const sp = !parseToolLine(trimmed, rawLine) ? SPINNER_RE.exec(trimmed) : null;
    if (sp) {
      if (!liveStatusText && sp[1]?.trim()) liveStatusText = sp[1].trim();
      scanEnd -= 1;
      continue;
    }
    break;
  }

  // A tall question can overwrite the middle of the viewport while leaving
  // an old yellow receipt directly above the tail of a blue submitted prompt.
  // The inline menu may overwrite any number of prompt heads, even in
  // scrollback. Its own footer confirms it is still the active surface.
  let retainHistory = liveComposerMenu && previous?.items?.length > 0 && previous.resetKey === resetKey;
  if (retainHistory) scanEnd = 0;
  if (pendingPrompt?.kind === "question") {
    const old = previous?.pendingPrompt;
    // CSI 2J may move the erase boundary during a resize. A matched open
    // form within this session still has the same transcript. Reparse options.
    if (redrawing && previous?.items?.length && (!resetKey || resetKey.startsWith("erase:")) && old?.kind === "question" &&
        old.title === pendingPrompt.title && old.questionIndex === pendingPrompt.questionIndex &&
        old.questionCount === pendingPrompt.questionCount && old.options?.length === pendingPrompt.options?.length &&
        old.options?.every((o,k) => o.label === pendingPrompt.options[k].label)) {
      retainHistory = true;
      scanEnd = 0;
    }
    let first = scanEnd;
    while (first > 0 && /^  \S/.test(texts[first - 1])) {
      const run = firstNonEmptyRun(rows[first - 1], texts[first - 1]);
      if (!run?.bold || !isBluePromptFg(run.fg)) break;
      first--;
    }
    // The card may have overwritten part of an earlier turn while leaving
    // this turn fully visible. Require an exact current prompt match.
    const last = previous?.items?.at(-1);
    if (first > 0 && previous?.resetKey === resetKey && last?.type === "userMessage" &&
        isUserPromptRow(rows[first - 1], texts[first - 1])) {
      const prompt = texts.slice(first - 1, scanEnd).map(line => line.slice(2)).join("\n");
      if (echoMatches(normalizeEcho(prompt), normalizeEcho(last.content[0].text)) &&
          texts.slice(0, first).filter((line,k) => isUserPromptRow(rows[k], line)).length <=
          previous.items.filter(item => item.type === "userMessage").length) {
        retainHistory = true;
        scanEnd = 0;
      }
    }
    if (first > 0 && first < scanEnd && isQuestionMarker(rows[first - 1], texts[first - 1])) {
      const tail = texts.slice(first, scanEnd).map(line => line.slice(2)).join("\n");
      retainHistory = previous?.resetKey === resetKey && last?.type === "userMessage" && last.content?.[0]?.text?.endsWith("\n" + tail);
      scanEnd = retainHistory ? 0 : first - 1;
    }
  }

  // Provisional working flag used for active in-progress spinner tool rows; finalized after parsing items.
  const telemetryState = telemetry?.agent_state || null;
  let agentState = telemetryState || (running ? "initializing" : "idle");
  let isWorking = running && (
    agentState === "working" ||
    agentState === "tool_use" ||
    agentState === "reviewing" ||
    agentState === "authenticating" ||
    agentState === "initializing"
  );

  // 4. Parse turns from rows[0..scanEnd].
  const items = [];
  const asides = [];
  const turnErrors = {};
  const pendingStandaloneErrors = [];
  const parsedUserTurns = [];
  let turnIndex = 0;
  let currentTurnId = null;
  let itemSeq = 0;
  let bannerBlockRemaining = 6;
  let sawMidStreamBanner = false;
  let inPickerOverlay = false;
  let thoughtMode = null; // null | "collapsed_process" | "collapsed_thought_for" | "expanded_process" | "expanded_thought_for" | "therefore"
  let thoughtHadMutedStyle = false;
  let lastTurnInterrupted = false;
  let projectFallback = false;
  let afterListItemWithoutBlank = false;

  let proseLines = [];
  let lastProseMeta = null;
  let codeLines = [];
  let thoughtLines = [];
  let activeTool = null;

  const isMarkdownBlockStart = (line) =>
    !line ||
    /^(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s|\||`{3,}|~{3,}|---+|\*\*\*+|___+)/.test(line.trim());

  const nextId = (kind) => `${sessionId}:t${turnIndex}:${kind}:${++itemSeq}`;
  const normalizePromptText = normalizePromptCompare;

  function clearStaleInputNoticeAt(rowIdx) {
    if (inputNoticeRow >= 0 && rowIdx > inputNoticeRow && inputNoticeRow < rawContentEnd) {
      inputNotice = "";
      inputNoticeRow = -1;
    }
  }

  function ensureTurn() {
    if (!currentTurnId) {
      turnIndex += 1;
      currentTurnId = `${sessionId}:turn-${turnIndex}`;
    }
    return currentTurnId;
  }

  function flushCode() {
    if (!codeLines.length) return;
    // Strip the common leading Glamour margin (4+ spaces, including deeper list-nested indents)
    // while preserving relative indentation across all non-empty lines.
    let minIndent = Infinity;
    for (const line of codeLines) {
      if (!line.trim()) continue;
      const spaces = /^ */.exec(line)[0].length;
      if (spaces < minIndent) minIndent = spaces;
    }
    const strip = Number.isFinite(minIndent) && minIndent > 0 ? minIndent : 0;
    const body = codeLines
      .map((line) => (!line.trim() ? "" : (strip > 0 ? line.slice(strip) : line)))
      .join("\n");
    const fence = computeCodeFence(body);
    const lang = inferCodeFenceLang(body);
    proseLines.push(`${fence}${lang}`, body, fence);
    lastProseMeta = null;
    afterListItemWithoutBlank = false;
    codeLines = [];
  }

  function flushProse() {
    flushCode();
    lastProseMeta = null;
    afterListItemWithoutBlank = false;
    if (!proseLines.length) return;
    const text = proseLines.join("\n").replace(/^\n+/, "").replace(/\n+$/, "");
    proseLines = [];
    if (!text) return;
    lastTurnInterrupted = false;
    const tid = ensureTurn();
    // If this turn only carried a non-fatal ⚠ warning (e.g. "Conversation Not Opened") and then
    // succeeded with a real assistant reply, clear the warning so it does not render as a fatal turn error.
    if (turnErrors[tid]?.nonFatalWarning) {
      delete turnErrors[tid];
    }
    items.push({
      id: nextId("agent"),
      type: "agentMessage",
      turnId: tid,
      text,
    });
  }

  function flushThought() {
    thoughtMode = null;
    thoughtHadMutedStyle = false;
    if (!thoughtLines.length) return;
    const cleaned = thoughtLines.join("\n").trim();
    thoughtLines = [];
    if (!cleaned) return;
    const lines = cleaned.split("\n");
    let body = cleaned;
    let durationMs;
    const durMatch = THOUGHT_DURATION_RE.exec(lines[0].trim());
    if (durMatch) {
      const unit = (durMatch[3] || "s").toLowerCase();
      const mins = Number(durMatch[1] || 0);
      const val = Number(durMatch[2] || 0);
      const totalMs = unit === "ms" ? Math.round(val) : Math.round((mins * 60 + val) * 1000);
      if (Number.isFinite(totalMs) && totalMs > 0) durationMs = totalMs;
    }
    if (THOUGHT_PROCESS_HEADER_RE.test(lines[0].trim())) {
      // Collapsed `▸ Thought Process` (or bare `Thought Process`) with no reasoning body lines should be suppressed entirely.
      body = lines.slice(1).join("\n").trim();
      if (!body) return;
    } else if (THOUGHT_FOR_LINE_RE.test(lines[0].trim())) {
      const strippedFirst = lines[0]
        .trim()
        .replace(/^[▸▾▶▼]\s*/, "")
        .replace(CTRL_O_HINT_RE, "")
        .replace(/\s*[·•]\s*.*$/, "")
        .trim();
      body = lines.length > 1 ? (lines.slice(1).join("\n").trim() || strippedFirst) : strippedFirst;
    }
    lastTurnInterrupted = false;
    items.push({
      id: nextId("reasoning"),
      type: "reasoning",
      turnId: ensureTurn(),
      summary: [],
      content: [body],
      ...(durationMs !== undefined ? { durationMs } : {}),
    });
  }

  function readToolOutput(index) {
    const wrapped = collectWrappedText(rows, texts, index, scanEnd);
    const hint = activeTool.foldHint;
    if (hint && wrapped.text.endsWith(" " + hint)) {
      const last = rowStyledRuns(rows[wrapped.endIdx], texts[wrapped.endIdx]).at(-1);
      if (last?.fg === "37" && last.text.trim() === hint) {
        wrapped.text = wrapped.text.slice(0, -hint.length - 1);
      }
    }
    return wrapped;
  }

  function flushTool() {
    if (!activeTool) return;
    lastTurnInterrupted = false;
    items.push(buildToolEngineItem({ ...activeTool, isWorking }));
    activeTool = null;
  }

  function formatNoticeMarkdown(title, details) {
    const safeTitle = escapeMarkdownNoticeText(title);
    const safeDetails = Array.isArray(details) ? details.map(escapeMarkdownNoticeText) : [];
    return `> **${safeTitle}**${safeDetails.length ? `\n> ${safeDetails.join("\n> ")}` : ""}`;
  }

  function mergeTurnError(tid, title, fullMsg, { nonFatalWarning = false } = {}) {
    const prev = turnErrors[tid];
    const combined = prev?.message ? `${prev.message}\n${fullMsg}` : fullMsg;
    const keepNonFatal = nonFatalWarning && (!prev || prev.nonFatalWarning === true);
    turnErrors[tid] = classifyCloudTurnError(combined, { title, nonFatalWarning: keepNonFatal });
  }

  function flushPendingErrorsToFallback({ discardNonFatal = false } = {}) {
    if (!pendingStandaloneErrors.length) return;
    const remaining = pendingStandaloneErrors.splice(0);
    for (const err of remaining) {
      if (err.fallbackTurnId) {
        const turnHasReply = items.some((entry) => entry.turnId === err.fallbackTurnId && entry.type !== "userMessage");
        if (err.nonFatalWarning && (discardNonFatal || turnHasReply)) {
          continue;
        }
        mergeTurnError(err.fallbackTurnId, err.title, err.fullMsg);
      } else {
        const tid = ensureTurn();
        items.push({
          id: nextId("agent"),
          type: "agentMessage",
          turnId: tid,
          text: formatNoticeMarkdown(err.title, err.details),
        });
      }
    }
  }

  function recordTurnOrDeferredError(title, details, fullMsg, { isWarning = false } = {}) {
    if (isWarning && /\bproject\s+not\s+found\b/i.test(title)) {
      projectFallback = true;
    }
    const hasTurnItems = Boolean(currentTurnId && items.some((entry) => entry.turnId === currentTurnId));
    const currentTurnHasReply = hasTurnItems && items.some((entry) => entry.turnId === currentTurnId && entry.type !== "userMessage");
    const isSendError = /\bsend\s+message\s+error\b/i.test(title);
    const nonFatalWarning = isWarning && !/\b(?:error|failed|failure|denied|unauthorized|rate\s*limit|quota|timeout|expired|invalid|unavailable|exception|disconnect\w*|hiccup)\b/i.test(fullMsg);
    if (nonFatalWarning && !hasTurnItems) {
      // Pre-turn informational notice (e.g. `⚠ Conversation Not Opened` / `⚠ Project Not Found`): render as subtle escaped notice.
      const tid = ensureTurn();
      items.push({
        id: nextId("agent"),
        type: "agentMessage",
        turnId: tid,
        text: formatNoticeMarkdown(title, details),
      });
      return;
    }
    if (hasTurnItems && !currentTurnHasReply && !isSendError) {
      mergeTurnError(currentTurnId, title, fullMsg, { nonFatalWarning });
    } else {
      // Defer Send Message Errors, pre-turn warnings, and post-reply errors until Step 5 optimistic prompt
      // reconciliation so a failed Turn 2+ send attaches to the new optimistic prompt rather than Turn 1.
      pendingStandaloneErrors.push({
        title,
        details,
        fullMsg,
        nonFatalWarning,
        fallbackTurnId: hasTurnItems ? currentTurnId : null,
      });
    }
  }

  function isConfirmedSplashBanner(idx) {
    const end = Math.min(scanEnd, idx + 6);
    if (BANNER_HEADER_RE.test(texts[idx])) {
      let signals = 1;
      for (let k = idx + 1; k < end; k++) {
        if (BANNER_META_HEADER_RE.test(texts[k]) || BANNER_EMAIL_RE.test(texts[k]) || BANNER_MODEL_RE.test(texts[k]) || isBlockArtRow(texts[k])) {
          signals += 1;
        }
      }
      return signals >= 2 || idx === 0;
    }
    if (!isBlockArtRow(texts[idx])) return false;
    for (let k = idx; k < end; k++) {
      if (BANNER_META_HEADER_RE.test(texts[k]) || BANNER_EMAIL_RE.test(texts[k]) || BANNER_MODEL_RE.test(texts[k])) {
        return true;
      }
    }
    return false;
  }

  function resetParsedTranscriptForRedraw({ markReset = false, nextResetKey = null } = {}) {
    items.length = 0;
    asides.length = 0;
    parsedUserTurns.length = 0;
    for (const key of Object.keys(turnErrors)) delete turnErrors[key];
    pendingStandaloneErrors.length = 0;
    proseLines.length = 0;
    lastProseMeta = null;
    codeLines.length = 0;
    thoughtLines.length = 0;
    thoughtMode = null;
    thoughtHadMutedStyle = false;
    lastTurnInterrupted = false;
    afterListItemWithoutBlank = false;
    activeTool = null;
    turnIndex = 0;
    currentTurnId = null;
    itemSeq = 0;
    sawMidStreamBanner = false;
    if (markReset) {
      transcriptReset = true;
      if (nextResetKey) resetKey = nextResetKey;
    }
  }

  function nextNonEmptyIndex(fromIdx) {
    for (let k = fromIdx; k < scanEnd; k++) {
      if (texts[k].trim()) return k;
    }
    return -1;
  }

  function isHardThoughtBoundary(candRow, candText, candIdx) {
    const candTrim = candText.trim();
    if (!candTrim) return true;
    if (
      RULE_RE.test(candTrim) ||
      isBlockArtRow(candText) ||
      BANNER_HEADER_RE.test(candText) ||
      isUserPromptRow(candRow, candText) ||
      (!/^ {2,}/.test(candText) && candTrim.startsWith("⚠")) ||
      (!/^ {4,}/.test(candText) && PANEL_BOX_TOP_RE.test(candText)) ||
      isThoughtHeaderRow(candRow, candText, candTrim) ||
      STANDALONE_THINKING_RE.test(candTrim) ||
      (!/^ {2,}/.test(candText) && SPINNER_RE.test(candTrim)) ||
      STATUS_BAR_RE.test(candText) ||
      MODE_CYCLE_HINT_RE.test(candText) ||
      TIP_LINE_RE.test(candText) ||
      TOAST_LINE_RE.test(candText) ||
      CONFIG_FOOTER_RE.test(candText) ||
      STANDALONE_CTRL_O_HINT_RE.test(candTrim) ||
      PICKER_OVERLAY_LINE_RE.test(candText) ||
      INTERRUPTED_LINE_RE.test(candText) ||
      CLEAR_RECEIPT_RE.test(candText) ||
      SLASH_EXIT_LINE_RE.test(candText) ||
      UNKNOWN_CMD_LINE_RE.test(candText)
    ) {
      return true;
    }
    if ((TOOL_HEAD_RE.test(candTrim) || MULTIWORD_TOOL_HEAD_RE.test(candTrim)) && !/^ {2,}/.test(candText)) {
      const nextIdx = nextNonEmptyIndex(candIdx + 1);
      const hasOut = nextIdx >= 0 && /^\s*⎿/.test(texts[nextIdx]);
      if (parseToolLine(candTrim, candText, { hasFollowingOutput: hasOut })) return true;
    }
    if (/^[✗✖×]\s+\S/.test(candTrim) && !/^ {2,}/.test(candText) && isRedErrorFg(firstNonEmptyRun(candRow, candText)?.fg)) {
      return true;
    }
    return false;
  }

  function canContinueThoughtRow(candRow, candText, candIdx, { afterBlank = false } = {}) {
    if (isHardThoughtBoundary(candRow, candText, candIdx)) return false;
    if (isDimThinkingRow(candRow, candText)) return true;

    const isExpanded = thoughtMode === "expanded_process" || thoughtMode === "expanded_thought_for";
    if (isExpanded) {
      if (isMutedThoughtRow(candRow, candText, { allowBold: true }) || isMutedDominantThoughtRow(candRow, candText)) {
        return true;
      }
      // If the thought block used muted/gray styling, an unmuted row marks the start of normal assistant prose.
      if (thoughtHadMutedStyle) return false;
      // Unstyled expanded thought block: never consume across blank lines into standard 2-space assistant prose.
      if (afterBlank) {
        return /^ {4,}\S/.test(candText);
      }
      if (/^ {2,}\S/.test(candText) || (candRow.wrapped && thoughtLines.length > 1)) {
        return true;
      }
      return false;
    }

    if (afterBlank) return false;
    if (thoughtMode === "collapsed_thought_for") {
      return (
        (/^ {2}\S/.test(candText) && !/^ {2}(?:•|[-*+]\s|\d+[.)]\s|#|\|)/.test(candText)) ||
        (candRow.wrapped && thoughtLines.length > 1)
      );
    }
    if (thoughtMode === "collapsed_process") {
      return (
        isMutedThoughtRow(candRow, candText, { allowBold: false }) && (
          (/^ {2}\S/.test(candText) && !/^ {2}(?:•|[-*+]\s|\d+[.)]\s|#|\|)/.test(candText)) ||
          (candRow.wrapped && thoughtLines.length > 1)
        )
      );
    }
    return false;
  }

  for (let i = 0; i < scanEnd; i++) {
    const row = rows[i];
    const text = texts[i];
    const trimmed = text.trim();

    // Skip blank lines appropriately.
    if (!trimmed) {
      afterListItemWithoutBlank = false;
      if (activeTool) {
        const nextK = nextNonEmptyIndex(i + 1);
        if (nextK >= 0 && (/^\s*[⎿│]/.test(texts[nextK]) || /^ {4,}\S/.test(texts[nextK]))) {
          activeTool.outputLines.push({ kind: "blank" });
        } else {
          flushTool();
        }
      } else if (thoughtLines.length > 0) {
        // F049: Never unconditionally drop expanded Thought Process on the first blank line;
        // peek ahead to keep multi-paragraph / bulleted reasoning intact.
        const nextK = nextNonEmptyIndex(i + 1);
        if (nextK >= 0 && canContinueThoughtRow(rows[nextK], texts[nextK], nextK, { afterBlank: true })) {
          if (thoughtLines[thoughtLines.length - 1] !== "") thoughtLines.push("");
        } else {
          flushThought();
        }
      } else if (codeLines.length) {
        // Keep blank line(s) inside code block if the next non-empty row is still code.
        const nextK = nextNonEmptyIndex(i + 1);
        if (nextK >= 0 && isChromaCodeRow(rows[nextK], texts[nextK], { inCodeBlock: true })) {
          codeLines.push("");
        } else {
          flushCode();
          if (proseLines.length && proseLines[proseLines.length - 1] !== "") proseLines.push("");
          lastProseMeta = null;
        }
      } else if (proseLines.length && proseLines[proseLines.length - 1] !== "") {
        proseLines.push("");
        lastProseMeta = null;
      }
      continue;
    }

    // While inside an open code block, keep 4+-space indented rows and soft-wrapped continuations intact
    // BEFORE running splash-banner/prose/chrome/tool/prompt classifiers so quoted banners, block art (`████`),
    // rules, `⚠`, `● Bash`, `> quote`, or `| /config` never shatter the fence or wipe prior turns.
    if (codeLines.length > 0) {
      if (row.wrapped) {
        codeLines[codeLines.length - 1] += text;
        continue;
      }
      if (isChromaCodeRow(row, text, { inCodeBlock: true })) {
        const wrapped = collectWrappedText(rows, texts, i, scanEnd);
        codeLines.push(wrapped.text);
        i = wrapped.endIdx;
        continue;
      }
      flushCode();
    }

    if (!activeTool && !thoughtLines.length && (text.startsWith("  ```") || text.startsWith("  ~~~"))) {
      const fence = literalFence(rows, texts, i, scanEnd);
      if (fence) {
        clearStaleInputNoticeAt(i);
        for (const line of fence.lines) proseLines.push(line);
        lastProseMeta = null;
        afterListItemWithoutBlank = false;
        i = fence.endIdx;
        continue;
      }
    }

    // Detect splash banner rows anywhere in the stream (including after SIGWINCH redraws or /clear, /resume).
    // When a confirmed agy splash banner appears after prior parsed content, discard the stale pre-redraw
    // transcript state cleanly so truncated prompts, orphan prose, or replaced conversations never duplicate.
    if (isBlockArtRow(text) || BANNER_HEADER_RE.test(text)) {
      const hasPriorContent =
        items.length > 0 ||
        proseLines.length > 0 ||
        codeLines.length > 0 ||
        activeTool !== null ||
        thoughtLines.length > 0 ||
        pendingStandaloneErrors.length > 0;
      if (hasPriorContent) {
        if (isConfirmedSplashBanner(i)) {
          resetParsedTranscriptForRedraw();
        } else {
          flushTool();
          flushThought();
          flushProse();
          sawMidStreamBanner = true;
        }
      }
      bannerBlockRemaining = 6;
      inPickerOverlay = false;
      continue;
    }

    // Consume metadata lines immediately inside an active splash banner block (email, model, rules, empty prompt).
    if (bannerBlockRemaining > 0) {
      if (
        BANNER_EMAIL_RE.test(text) ||
        BANNER_MODEL_RE.test(text) ||
        RULE_RE.test(trimmed) ||
        BARE_PROMPT_RE.test(text) ||
        STATUS_BAR_RE.test(text) ||
        CONFIG_FOOTER_RE.test(text) ||
        SPINNER_RE.test(trimmed) ||
        TOAST_LINE_RE.test(text) ||
        TIP_LINE_RE.test(text)
      ) {
        const sp = SPINNER_RE.exec(trimmed);
        if (sp && sp[1]?.trim()) liveStatusText = sp[1].trim();
        bannerBlockRemaining -= 1;
        continue;
      }
      bannerBlockRemaining = 0;
    }

    // Detect interactive `/projects`, `/resume`, `/model`, `/effort`, or `/permissions` full-screen picker overlays left in scrollback.
    if (PICKER_OVERLAY_HEADER_RE.test(trimmed)) {
      let looksLikePicker = false;
      for (let k = i + 1; k < Math.min(scanEnd, i + 8); k++) {
        if (
          PICKER_OVERLAY_LINE_RE.test(texts[k]) ||
          NAV_HINT_RE.test(texts[k]) ||
          /^\s*Effort\s+◂/.test(texts[k]) ||
          /^\s*(?:>|❯|›)\s+\S.*\(current\)\s*$/i.test(texts[k])
        ) {
          looksLikePicker = true;
          break;
        }
      }
      if (looksLikePicker) {
        flushTool();
        flushThought();
        flushProse();
        inPickerOverlay = true;
        continue;
      }
    }
    if (inPickerOverlay) {
      const isPickerCurrentOpt = /^\s*(?:>|❯|›)\s+\S.*\(current\)\s*$/i.test(text);
      if ((!isPickerCurrentOpt && isUserPromptRow(row, text)) || parseToolLine(trimmed, text) || trimmed.startsWith("⚠")) {
        inPickerOverlay = false;
      } else {
        if (NAV_HINT_RE.test(text) || STATUS_BAR_RE.test(text)) {
          inPickerOverlay = false;
        }
        continue;
      }
    }

    // Capture and suppress `Unknown command: /...` TUI notices outside code blocks.
    const unknownCmdMatch = UNKNOWN_CMD_LINE_RE.exec(text);
    if (unknownCmdMatch) {
      inputNotice = unknownCmdMatch[1].trim();
      inputNoticeRow = i;
      continue;
    }

    // Inline /btw uses a heavy left gutter rather than a closed panel.
    if (/^ ?┃ \/btw\s/.test(text)) {
      let end = i;
      while (end + 1 < scanEnd && /^ ?┃(?:\s|$)/.test(texts[end + 1])) end++;
      if (/^ ?┃ .* \(Enter\/Esc to cancel\)$/.test(texts[end])) {
        i = end;
        continue;
      }
      if (/^ ?┃ Tab to expand · Enter\/Esc to dismiss$/.test(texts[end])) {
        flushTool();
        flushThought();
        flushProse();
        const title = text.replace(/^ ?┃ /, "");
        const body = texts.slice(i + 1, end).map(line => line.replace(/^ ?┃ {0,3}/, ""));
        const turnId = ensureTurn();
        asides.push({ id: nextId("aside"), turnId, title, text: body.join("\n").trim() });
        items.push({ id: nextId("agent"), type: "agentMessage", turnId, text: formatNoticeMarkdown(title, body) });
        i = end;
        continue;
      }
    }

    // Skip multi-line agy TUI banner toasts (`┃ Title` / `┃ Body` / `┃ esc to dismiss`) without touching Markdown blockquotes.
    if (/^\s*┃\s/.test(text)) {
      let toastEnd = i;
      while (toastEnd + 1 < scanEnd && /^\s*┃(?:\s|$)/.test(texts[toastEnd + 1])) {
        toastEnd += 1;
      }
      if (/^\s*┃\s+esc\s+to\s+dismiss\b/i.test(texts[toastEnd])) {
        i = toastEnd;
        continue;
      }
    }

    if (!activeTool && !thoughtMode && isShortcutSample(i)) {
      codeLines.push(text);
      continue;
    }

    // Skip tips, transient mode toasts, TUI status bars, config footer hints, standalone `(ctrl+o to expand)`, and picker hints anywhere in scrollback.
    if (
      TIP_LINE_RE.test(text) ||
      TOAST_LINE_RE.test(text) ||
      STATUS_BAR_RE.test(text) ||
      MODE_CYCLE_HINT_RE.test(text) ||
      CONFIG_FOOTER_RE.test(text) ||
      STANDALONE_CTRL_O_HINT_RE.test(trimmed) ||
      PICKER_OVERLAY_LINE_RE.test(text)
    ) {
      while (i + 1 < scanEnd && rows[i + 1].wrapped) i += 1;
      continue;
    }

    // F059: Recognize `/clear` receipt line (`⎿ Cleared conversation`) outside active tool output.
    if (!activeTool && CLEAR_RECEIPT_RE.test(text)) {
      resetParsedTranscriptForRedraw({ markReset: true, nextResetKey: `clear:${rowsBaseAbs + i}` });
      continue;
    }

    // Suppress standalone CLI interrupt prompt (`⎿ Interrupted · What should Antigravity CLI do instead?`) outside active tool output.
    if (!activeTool && INTERRUPTED_LINE_RE.test(text)) {
      lastTurnInterrupted = true;
      continue;
    }

    // Suppress standalone interactive slash command exit/receipt lines (`⎿ Exited /model command`, etc.) outside active tool output.
    if (!activeTool && SLASH_EXIT_LINE_RE.test(text)) {
      continue;
    }

    // Stray bare `>` prompt line outside code blocks.
    if (BARE_PROMPT_RE.test(text) && !isUserPromptRow(row, text)) {
      continue;
    }

    // Horizontal rule directly before a submitted user prompt or stray TUI redraw divider.
    if (RULE_RE.test(trimmed)) {
      continue;
    }

    // Submitted AskUserQuestion answers use the same blue > as a new turn.
    const question = readQuestionReceipt(rows, texts, i, scanEnd);
    if (question && question.next < scanEnd && isQuestionMarker(rows[question.next], texts[question.next])) {
      i = question.next - 1;
      continue;
    }
    if (question && question.next === scanEnd && hasBottomComposerPrompt &&
        texts.slice(rawContentEnd).some(line => /⚑ \d+ needs you · alt\+\[ agents$/.test(line))) break;
    const skipped = question?.text && question.next < scanEnd && texts[question.next] === "(skipped)" &&
      firstNonEmptyRun(rows[question.next], texts[question.next])?.fg === "37";
    if (question?.text && question.next < scanEnd && (skipped || isUserPromptRow(rows[question.next], texts[question.next]))) {
      flushTool();
      flushThought();
      flushProse();
      const answer = collectWrappedText(rows, texts, question.next, scanEnd);
      items.push(buildToolEngineItem({
        id: nextId("tool"), turnId: ensureTurn(), glyph: "●", toolName: "AskUserQuestion",
        argText: question.text, outputLines: skipped ? [] : [answer.text.replace(/^>\s*/, "")], isWorking: false,
      }));
      i = answer.endIdx;
      continue;
    }

    // User prompt line (potentially soft-wrapped or multi-paragraph across subsequent bold-blue lines).
    if (isUserPromptRow(row, text)) {
      flushTool();
      flushThought();
      flushProse();
      const promptRowStart = i;
      const firstWrapped = collectWrappedText(rows, texts, i, scanEnd);
      const promptLines = [firstWrapped.text.replace(/^\s*>\s?/, "")];
      i = firstWrapped.endIdx;
      while (i + 1 < scanEnd) {
        const nextRow = rows[i + 1];
        const nextLine = texts[i + 1];
        const nextTrim = nextLine.trim();
        if (!nextTrim) {
          // Peek past blank line(s) for multi-paragraph pasted user prompts.
          const nextK = nextNonEmptyIndex(i + 1);
          if (nextK >= 0) {
            const peekFirst = firstNonEmptyRun(rows[nextK], texts[nextK]);
            const peekTrimLeft = texts[nextK].replace(/^\s+/, "");
            if (peekFirst && peekFirst.bold && isBluePromptFg(peekFirst.fg) && !peekTrimLeft.startsWith("> ")) {
              promptLines.push("");
              i += 1;
              continue;
            }
          }
          break;
        }
        if (isBlockArtRow(nextLine)) break;
        // Check bold-blue styling FIRST so user prompts containing `> quote` or `────` dividers stay intact.
        const firstStyled = firstNonEmptyRun(nextRow, nextLine);
        if (firstStyled && firstStyled.bold && isBluePromptFg(firstStyled.fg)) {
          const contWrapped = collectWrappedText(rows, texts, i + 1, scanEnd);
          // Strip agy's 2-space hanging prompt gutter under `> ` on explicit continuation lines.
          const cleanedCont = contWrapped.text.replace(/^  /, "").trimEnd();
          promptLines.push(cleanedCont);
          i = contWrapped.endIdx;
        } else {
          break;
        }
      }
      const promptText = promptLines.join("\n").trim();
      const firstPromptLine = (promptLines[0] || "").trim();

      // F059: Recognize `/clear` user echo unless followed by `Unknown command:`.
      if (firstPromptLine.toLowerCase() === "/clear") {
        const nextIdx = nextNonEmptyIndex(i + 1);
        const isUnknownClear = nextIdx >= 0 && UNKNOWN_CMD_LINE_RE.test(texts[nextIdx]);
        if (!isUnknownClear) {
          const hasReceipt = nextIdx >= 0 && CLEAR_RECEIPT_RE.test(texts[nextIdx]);
          const clearAbsRow = rowsBaseAbs + (hasReceipt ? nextIdx : promptRowStart);
          resetParsedTranscriptForRedraw({ markReset: true, nextResetKey: `clear:${clearAbsRow}` });
          if (hasReceipt) {
            i = nextIdx;
          }
          continue;
        }
      }

      // Skip interactive TUI slash command echoes (`/model`, `/effort`, `/projects`, `/resume`, `/permissions`, etc.)
      // and consume any immediately following `⎿ Exited /... command` receipt line so cancelled pickers never leak fake bubbles.
      const hasInlineSlashExit = promptLines.length > 1 && promptLines.slice(1).every((l) => !l.trim() || SLASH_EXIT_LINE_RE.test(l));
      const nextAfterPrompt = nextNonEmptyIndex(i + 1);
      const nextIsSlashExit = nextAfterPrompt >= 0 && SLASH_EXIT_LINE_RE.test(texts[nextAfterPrompt]);
      if (isInteractiveCloudSlashCommand(firstPromptLine) || (firstPromptLine.startsWith("/") && (hasInlineSlashExit || nextIsSlashExit))) {
        if (firstPromptLine === "/artifact" && nextAfterPrompt >= 0 && /^\s*⎿\s+Review submitted$/.test(texts[nextAfterPrompt])) {
          i = nextAfterPrompt;
          continue;
        }
        while (i + 1 < scanEnd && (!texts[i + 1].trim() || SLASH_EXIT_LINE_RE.test(texts[i + 1]))) {
          if (SLASH_EXIT_LINE_RE.test(texts[i + 1])) {
            i += 1;
            break;
          }
          i += 1;
        }
        continue;
      }

      clearStaleInputNoticeAt(promptRowStart);
      // Any deferred error that appeared before this new parsed user prompt belongs to the earlier turn (or pre-turn),
      // never to a later optimistic prompt after this one.
      flushPendingErrorsToFallback({ discardNonFatal: true });
      // If a full-screen SIGWINCH banner redraw just happened and re-emitted an already-captured leading user turn,
      // discard the stale pre-redraw prefix so Turn 1 is never duplicated.
      if (sawMidStreamBanner && promptText) {
        const normNew = normalizePromptText(promptText);
        const dupIdx = items.findIndex(
          (entry) => entry.type === "userMessage" && normalizePromptText(entry.content?.[0]?.text) === normNew,
        );
        if (dupIdx >= 0) {
          const removedTurns = new Set(items.slice(dupIdx).map((entry) => entry.turnId).filter(Boolean));
          items.splice(dupIdx);
          for (let p = parsedUserTurns.length - 1; p >= 0; p--) {
            if (removedTurns.has(parsedUserTurns[p].provisionalTurnId)) parsedUserTurns.splice(p, 1);
          }
          for (const tid of removedTurns) delete turnErrors[tid];
        }
        sawMidStreamBanner = false;
      }
      lastTurnInterrupted = false;
      turnIndex += 1;
      currentTurnId = `${sessionId}:turn-${turnIndex}`;
      parsedUserTurns.push({ provisionalTurnId: currentTurnId, promptText });
      items.push({
        id: nextId("user"),
        type: "userMessage",
        turnId: currentTurnId,
        content: [{ type: "text", text: promptText }],
      });
      continue;
    }

    // R24: Indented tool output continuations (`  ⎿ ...`, `  │ ...`, or 4+-space continuation after prior output)
    // run BEFORE `PANEL_BOX_TOP_RE`, `⚠`, and `SPINNER_RE` so tool stdout/stderr containing `⚠` warnings or spinners
    // never truncates the tool or leaks into prose/turnErrors.
    if (activeTool) {
      if (/^\s*[⎿│]/.test(text)) {
        const outWrapped = readToolOutput(i);
        activeTool.outputLines.push({ kind: "prefix", text: outWrapped.text.replace(/^\s*[⎿│]\s{0,2}/, "") });
        i = outWrapped.endIdx;
        // Long unbroken stdout moves below an otherwise empty ⎿. Only
        // consume a token chain whose first row could not fit the gutter.
        if (trimmed === "⎿" && i + 1 < scanEnd && /^\S+$/.test(texts[i + 1]) &&
            !RULE_RE.test(texts[i + 1]) && stringDisplayWidth(texts[i + 1]) >= rows[i + 1].length - 5) {
          let token = texts[++i];
          while (i + 1 < scanEnd && stringDisplayWidth(texts[i]) >= rows[i].length - 1 &&
                 /^\S+$/.test(texts[i + 1]) && !RULE_RE.test(texts[i + 1])) token += texts[++i];
          activeTool.outputLines.push(token);
        }
        continue;
      }
      if (activeTool.outputLines.length > 0 && /^ {4,}\S/.test(text)) {
        const outWrapped = readToolOutput(i);
        activeTool.outputLines.push({ kind: "gutter", raw: outWrapped.text });
        i = outWrapped.endIdx;
        continue;
      }
    }

    // F059 & F118 & R24: Boxed TUI panels (`Error`, `Rate Limit`, `Quota`, `Auth`, `Connection`, `Reconnecting`, `Warning`, `/btw`),
    // supporting bottom borders with footer hints (`╰─── esc to dismiss ───╯`) and internal dividers (`├──────┤`).
    const panelBoxTop = !/^ {4,}/.test(text) ? PANEL_BOX_TOP_RE.exec(text) : null;
    if (panelBoxTop) {
      const panelTitle = panelBoxTop[1].trim();
      const isBtwBox = BTW_PANEL_TITLE_RE.test(panelTitle);
      const isErrBox = !isBtwBox && ERROR_PANEL_TITLE_RE.test(panelTitle);
      if (isBtwBox || isErrBox) {
        let k = i + 1;
        const boxLines = [];
        let closed = false;
        while (k < scanEnd) {
          const line = texts[k];
          if (/^\s*[╰└][─━═]+(?:[^\n]*[─━═]+)?[╯┘]\s*$/.test(line)) {
            closed = true;
            k += 1;
            break;
          }
          if (/^\s*[├╟╞][─━═]+[┤╢╡]\s*$/.test(line)) {
            k += 1;
            continue;
          }
          const inner = /^\s*[│┃]\s?(.*?)\s?[│┃]\s*$/.exec(line);
          if (inner) {
            const piece = inner[1].trim();
            if (piece) boxLines.push(piece);
            k += 1;
            continue;
          }
          break;
        }
        if (closed) {
          flushTool();
          flushThought();
          flushProse();
          clearStaleInputNoticeAt(i);
          if (isBtwBox) {
            const tid = ensureTurn();
            const asideText = boxLines.join("\n").trim();
            asides.push({
              id: nextId("aside"),
              turnId: tid,
              title: panelTitle,
              text: asideText,
            });
            items.push({
              id: nextId("agent"),
              type: "agentMessage",
              turnId: tid,
              text: formatNoticeMarkdown(panelTitle, boxLines),
            });
          } else {
            const fullMsg = boxLines.length ? `${panelTitle}: ${boxLines.join(" ")}` : panelTitle;
            recordTurnOrDeferredError(panelTitle, boxLines, fullMsg, { isWarning: /\bwarning\b/i.test(panelTitle) });
          }
          i = k - 1;
          continue;
        }
      }
    }

    // Warning / error block (`⚠ Title` + indented `⎿ Details` and wrapped continuations) at column 0/1.
    if (!/^ {2,}/.test(text) && trimmed.startsWith("⚠")) {
      flushTool();
      flushThought();
      flushProse();
      const title = trimmed.replace(/^⚠\s*/, "").trim();
      const details = [];
      while (i + 1 < scanEnd) {
        const nextRow = rows[i + 1];
        const nextText = texts[i + 1];
        const nextTrim = nextText.trim();
        if (!nextTrim || RULE_RE.test(nextTrim) || isUserPromptRow(nextRow, nextText) || parseToolLine(nextTrim, nextText) || (!/^ {2,}/.test(nextText) && nextTrim.startsWith("⚠")) || isBlockArtRow(nextText)) {
          break;
        }
        if (/^\s*⎿/.test(nextText)) {
          details.push(nextText.replace(/^\s*⎿\s*/, "").trim());
          i += 1;
        } else if (details.length > 0 && (nextRow.wrapped || /^\s{2,}/.test(nextText))) {
          details[details.length - 1] = `${details[details.length - 1]} ${nextTrim}`.trim();
          i += 1;
        } else {
          break;
        }
      }
      const fullMsg = details.length ? `${title}: ${details.join(" ")}` : title;
      recordTurnOrDeferredError(title, details, fullMsg, { isWarning: true });
      continue;
    }

    // Tool call header line (`● Bash(pwd && ls -la) (ctrl+o to expand)`, `● Run command(...)`, `● Edit(a.js) +4 -2`),
    // supporting soft-wrapped long commands and multi-word tool names.
    const toolWrapped = (TOOL_HEAD_RE.test(trimmed) || MULTIWORD_TOOL_HEAD_RE.test(trimmed)) && !/^ {2,}/.test(text)
      ? collectWrappedText(rows, texts, i, scanEnd)
      : null;
    // Expanded agy headers hard-break at cols-1, even mid-token. Require
    // a known tool, closing parenthesis and output gutter (or fold control).
    if (toolWrapped && !parseToolLine(toolWrapped.text.trim(), toolWrapped.text)) {
      const head = MULTIWORD_TOOL_HEAD_RE.exec(trimmed) || TOOL_HEAD_RE.exec(trimmed);
      const name = head?.[2].toLowerCase();
      if (head?.[3].trimStart().startsWith("(") &&
          (KNOWN_TOOL_NAMES.has(name) || MULTIWORD_TOOL_MAP[name] || name.startsWith("mcp_"))) {
        let joined = toolWrapped.text;
        for (let k = toolWrapped.endIdx + 1; k < Math.min(scanEnd, i + 32); k++) {
          const part = texts[k].trim();
          if (!part || /^[⎿│>⚠]/.test(part) || TOOL_HEAD_RE.test(part) || RULE_RE.test(part) || STATUS_BAR_RE.test(part)) break;
          const atEdge = stringDisplayWidth(texts[k - 1]) >= rows[k - 1].length - 1;
          const hyphenBreak = /[\p{L}\p{N}]-$/u.test(joined) && /^[\p{L}\p{N}]/u.test(part);
          joined += ((atEdge && !/^\| /.test(part)) || hyphenBreak || /^[),]/.test(part) ? "" : " ") + part;
          if (!CTRL_O_HINT_RE.test(part) && !/^\s*⎿/.test(texts[k + 1] || "")) continue;
          if (parseToolLine(joined.trim(), joined)) {
            toolWrapped.text = joined;
            toolWrapped.endIdx = k;
          }
          break;
        }
      }
    }
    let nextAfterTool = toolWrapped ? nextNonEmptyIndex(toolWrapped.endIdx + 1) : -1;
    while (nextAfterTool >= 0 && STANDALONE_CTRL_O_HINT_RE.test(texts[nextAfterTool].trim())) {
      nextAfterTool = nextNonEmptyIndex(nextAfterTool + 1);
    }
    const hasFollowingToolOut = nextAfterTool >= 0 && /^\s*⎿/.test(texts[nextAfterTool]);
    const toolMatch = toolWrapped
      ? parseToolLine(toolWrapped.text.trim(), toolWrapped.text, { hasFollowingOutput: hasFollowingToolOut })
      : null;
    if (toolMatch) {
      flushTool();
      flushThought();
      flushProse();
      clearStaleInputNoticeAt(i);
      const glyphRun = firstNonEmptyRun(row, text);
      activeTool = {
        id: nextId("tool"),
        turnId: ensureTurn(),
        glyph: toolMatch[1],
        glyphFg: glyphRun?.fg || null,
        toolName: toolMatch[2],
        argText: toolMatch[3] || "",
        foldHint: CTRL_O_HINT_RE.exec(toolWrapped.text)?.[0].trim(),
        outputLines: [],
      };
      i = toolWrapped.endIdx;
      continue;
    }

    // A PTY read can end inside the argument or fold control. agy styles
    // the known tool name bold yellow, distinct from plain example bullets.
    if (toolWrapped) {
      const head = TOOL_HEAD_RE.exec(trimmed);
      if (head && KNOWN_TOOL_NAMES.has(head[2].toLowerCase()) &&
          rowStyledRuns(row, text).some(run => run.bold && run.fg === "33" && run.text.trim() === head[2])) {
        const suffix = head[3].split(") (").at(-1);
        const incompleteHint = head[3].includes(") (") &&
          ["ctrl+o to expand)", "ctrl+o to collapse)"].some(hint => hint.startsWith(suffix));
        if (incompleteHint || (i === scanEnd - 1 && (!head[3] || head[3].startsWith("(")))) continue;
      }
    }

    // F059: Standalone red `✗` error lines (e.g. `\x1b[31m✗ 429 RESOURCE_EXHAUSTED\x1b[m`) that are not tool headers.
    if (/^[✗✖×]\s+\S/.test(trimmed) && !/^ {2,}/.test(text) && isRedErrorFg(firstNonEmptyRun(row, text)?.fg)) {
      flushTool();
      flushThought();
      flushProse();
      clearStaleInputNoticeAt(i);
      const errWrapped = collectWrappedText(rows, texts, i, scanEnd);
      const fullMsg = errWrapped.text.trim().replace(/^[✗✖×]\s+/, "").trim();
      recordTurnOrDeferredError("", [fullMsg], fullMsg);
      i = errWrapped.endIdx;
      continue;
    }

    // Transient spinner line left in scrollback (`Setting up environment...`, `Working...`, etc.) at column 0/1.
    const sp = !/^ {2,}/.test(text) ? SPINNER_RE.exec(trimmed) : null;
    if (sp) {
      const progress = collectWrappedText(rows, texts, i, scanEnd);
      liveStatusText = progress.text.trim().slice(1).trim() || liveStatusText;
      i = progress.endIdx;
      continue;
    }

    // F049: Standalone `Thinking...` / `Thinking…` placeholder maps to transient liveStatusText, NEVER a persisted reasoning item.
    if (!activeTool && STANDALONE_THINKING_RE.test(trimmed)) {
      if (isWorking && !liveStatusText) liveStatusText = "Thinking…";
      continue;
    }

    // Remaining activeTool fallback (first line without `⎿` prefix) or flush when tool output ends.
    if (activeTool) {
      if (activeTool.outputLines.length === 0 && /^ {4,}\S/.test(text) && !isChromaCodeRow(row, text, { inCodeBlock: false })) {
        const outWrapped = readToolOutput(i);
        activeTool.outputLines.push({ kind: "gutter", raw: outWrapped.text });
        i = outWrapped.endIdx;
        continue;
      }
      flushTool();
    }

    // F049 & R22: Thinking / Reasoning header or expanded/collapsed reasoning block.
    if (isThoughtHeaderRow(row, text, trimmed)) {
      if (thoughtLines.length > 0) flushThought();
      flushProse();
      clearStaleInputNoticeAt(i);
      thoughtLines.push(trimmed.replace(/^∴\s*/, ""));
      if (EXPANDED_THOUGHT_PROCESS_RE.test(trimmed)) thoughtMode = "expanded_process";
      else if (COLLAPSED_THOUGHT_PROCESS_RE.test(trimmed) || THOUGHT_PROCESS_HEADER_RE.test(trimmed)) thoughtMode = "collapsed_process";
      else if (EXPANDED_THOUGHT_FOR_RE.test(trimmed)) thoughtMode = "expanded_thought_for";
      else if (COLLAPSED_THOUGHT_FOR_RE.test(trimmed)) thoughtMode = "collapsed_thought_for";
      else if (/^∴\s+/.test(trimmed)) thoughtMode = "therefore";
      else thoughtMode = "collapsed_thought_for";
      thoughtHadMutedStyle = isDimThinkingRow(row, text) || isMutedThoughtRow(row, text, { allowBold: true });
      continue;
    }
    if (thoughtLines.length > 1 && row.wrapped) {
      thoughtLines[thoughtLines.length - 1] += text;
      continue;
    }
    if (thoughtLines.length > 0 && canContinueThoughtRow(row, text, i, { afterBlank: false })) {
      flushProse();
      if (isDimThinkingRow(row, text) || isMutedThoughtRow(row, text, { allowBold: true }) || isMutedDominantThoughtRow(row, text)) {
        thoughtHadMutedStyle = true;
      }
      thoughtLines.push(trimmed.replace(/^∴\s*/, ""));
      continue;
    }
    if (thoughtLines.length > 0) {
      flushThought();
    }

    // F058: Glamour Unicode boxed table (`┌──┬──┐` / `│ a │ b │` / `├──┼──┤` / `└──┴──┘`) with wrapped cell merging.
    if (TABLE_TOP_BORDER_RE.test(text)) {
      const bands = [];
      let currentBand = [];
      let midBorderCount = 0;
      let k = i + 1;
      let closed = false;
      while (k < scanEnd) {
        const line = texts[k];
        if (TABLE_BOT_BORDER_RE.test(line)) {
          if (currentBand.length) bands.push(currentBand);
          closed = true;
          k += 1;
          break;
        }
        if (TABLE_MID_BORDER_RE.test(line)) {
          midBorderCount += 1;
          if (currentBand.length) {
            bands.push(currentBand);
            currentBand = [];
          }
          k += 1;
          continue;
        }
        if (/^\s*[│┃].*[│┃]\s*$/.test(line)) {
          const cells = parseTableRowToGfm(rows[k], { boxed: true });
          if (cells && cells.length > 0) currentBand.push(cells);
          k += 1;
          continue;
        }
        break;
      }
      const tableRows = [];
      if (closed && bands.length >= 1) {
        if (midBorderCount >= 2) {
          for (const band of bands) {
            if (band.length) tableRows.push(mergeTableCellRows(band));
          }
        } else {
          if (bands[0]?.length) tableRows.push(mergeTableCellRows(bands[0]));
          for (let bIdx = 1; bIdx < bands.length; bIdx++) {
            for (const cells of bands[bIdx]) {
              if (tableRows.length >= 2 && cells.length >= 2 && cells[0] === "" && cells.slice(1).some(Boolean)) {
                tableRows[tableRows.length - 1] = mergeIntoLastTableRow(tableRows[tableRows.length - 1], cells);
              } else {
                tableRows.push(cells);
              }
            }
          }
        }
      }
      if (closed && tableRows.length >= 1) {
        clearStaleInputNoticeAt(i);
        const colCount = Math.max(...tableRows.map((tr) => tr.length));
        const padRow = (tr) => {
          const padded = tr.length >= colCount ? tr.slice(0, colCount) : [...tr, ...new Array(colCount - tr.length).fill("")];
          return `| ${padded.join(" | ")} |`;
        };
        if (proseLines.length && proseLines[proseLines.length - 1] !== "") proseLines.push("");
        proseLines.push(padRow(tableRows[0]));
        proseLines.push(`| ${new Array(colCount).fill("---").join(" | ")} |`);
        for (let rIdx = 1; rIdx < tableRows.length; rIdx++) {
          proseLines.push(padRow(tableRows[rIdx]));
        }
        lastProseMeta = null;
        afterListItemWithoutBlank = false;
        i = k - 1;
        continue;
      }
    }

    // F058: Glamour borderless Unicode table (`Header 1 │ Header 2` / `─────┼─────` / `val1 │ val2`) with wrapped cell merging.
    if (i + 1 < scanEnd && /[│┃]/.test(text) && TABLE_BORDERLESS_SEP_RE.test(texts[i + 1])) {
      const headerCells = parseTableRowToGfm(row, { boxed: false });
      if (headerCells && headerCells.length >= 2) {
        clearStaleInputNoticeAt(i);
        const bodyRows = [];
        let k = i + 2;
        while (k < scanEnd) {
          const line = texts[k];
          if (!line.trim()) break;
          if (TABLE_BORDERLESS_SEP_RE.test(line)) {
            k += 1;
            continue;
          }
          if (!/[│┃]/.test(line) || RULE_RE.test(line.trim()) || isUserPromptRow(rows[k], line)) break;
          const cells = parseTableRowToGfm(rows[k], { boxed: false });
          if (!cells || cells.length < 2) break;
          if (bodyRows.length > 0 && cells[0] === "" && cells.slice(1).some(Boolean)) {
            bodyRows[bodyRows.length - 1] = mergeIntoLastTableRow(bodyRows[bodyRows.length - 1], cells);
          } else {
            bodyRows.push(cells);
          }
          k += 1;
        }
        const colCount = Math.max(headerCells.length, ...bodyRows.map((tr) => tr.length));
        const padRow = (tr) => {
          const padded = tr.length >= colCount ? tr.slice(0, colCount) : [...tr, ...new Array(colCount - tr.length).fill("")];
          return `| ${padded.join(" | ")} |`;
        };
        if (proseLines.length && proseLines[proseLines.length - 1] !== "") proseLines.push("");
        proseLines.push(padRow(headerCells));
        proseLines.push(`| ${new Array(colCount).fill("---").join(" | ")} |`);
        for (const tr of bodyRows) proseLines.push(padRow(tr));
        lastProseMeta = null;
        afterListItemWithoutBlank = false;
        i = k - 1;
        continue;
      }
    }

    // At narrow widths Glamour can put the quote gutter on its own row.
    // Keep a detached margin with its following full-width body. Preserve
    // real blank quote rows, lists and separate short lines.
    if (/^  │(?: |$)/.test(text) && !text.slice(3).includes("│")) {
      let lastBody = "";
      for (let k = i; k < scanEnd && /^  │(?: |$)/.test(texts[k]) && !texts[k].slice(3).includes("│"); k++) {
        let body = texts[k].slice(3).trim();
        let md = styledRowToMarkdown(rows[k], texts[k]).slice(1).trim();
        if (!body && k + 1 < scanEnd && /^  [^ │┃]/.test(texts[k + 1]) &&
            stringDisplayWidth(texts[k + 1]) >= rows[k].length - 5) {
          k++;
          body = texts[k].trim();
          md = styledRowToMarkdown(rows[k], texts[k]).trim();
        }
        if (body && lastBody && !isMarkdownBlockStart(md) &&
            !/[.!?:;。！？：；]$/.test(lastBody) &&
            (stringDisplayWidth(lastBody) >= rows[k].length - 10 || hasUnclosedBracket(lastBody))) {
          const left = proseLines.at(-1);
          const boldBreak = left.endsWith("**") && md.startsWith("**");
          proseLines[proseLines.length - 1] = joinProseContinuation(
            boldBreak ? left.slice(0, -2) : left, boldBreak ? md.slice(2) : md, lastBody, body);
        } else {
          proseLines.push(md ? "> " + md : ">");
        }
        lastBody = body;
        i = k;
      }
      lastProseMeta = null;
      afterListItemWithoutBlank = false;
      continue;
    }

    // Indented syntax-highlighted code block inside assistant message.
    if (isChromaCodeRow(row, text, { inCodeBlock: false, afterListItemWithoutBlank })) {
      clearStaleInputNoticeAt(i);
      const wrapped = collectWrappedText(rows, texts, i, scanEnd);
      codeLines.push(wrapped.text);
      i = wrapped.endIdx;
      continue;
    }

    // Assistant prose line (join soft-wrapped continuations first so OSC 8 links / bold spans never duplicate across wraps,
    // and unwrap agy Glamour hard-wrapped plain-prose / list-item continuations using terminal display column width and
    // CJK-aware joining so Chinese & mixed-language paragraphs flow naturally without stray breaks or spaces).
    clearStaleInputNoticeAt(i);
    let mergedProse = mergeWrappedRows(rows, texts, i, scanEnd);
    // Glamour can hard-wrap one linked artifact path at its extension.
    const lastRun = rowStyledRuns(mergedProse.row, mergedProse.plain).at(-1);
    if (lastRun?.link && mergedProse.endIdx + 1 < scanEnd) {
      const next = mergedProse.endIdx + 1;
      if (/^  \.[\w-]+\b/.test(texts[next]) && firstNonEmptyRun(rows[next], texts[next])?.link === lastRun.link) {
        const continuation = mergeWrappedRows(rows, texts, next, scanEnd);
        const joined = mergedProse.row.slice(0, mergedProse.row._writtenEnd).concat(continuation.row.slice(2, continuation.row._writtenEnd));
        joined._writtenEnd = joined.length;
        mergedProse = { row: joined, plain: rowPlainText(joined), endIdx: continuation.endIdx };
      }
    }
    const mdLine = styledRowToMarkdown(mergedProse.row, mergedProse.plain);
    const plainTrim = mergedProse.plain.trim();
    const plainWidth = stringDisplayWidth(plainTrim);
    const rawIndent = /^ */.exec(mergedProse.plain)[0].length;
    const listMatch = /^( {0,4}(?:[-*+]|\d+[.)])\s+)/.exec(mergedProse.plain);
    const isListLine = Boolean(listMatch);
    const isStandaloneBold = /^\*\*[^*]+\*\*:?$/.test(mdLine.trim());
    const isPlainBlock = !isMarkdownBlockStart(mdLine) && !isStandaloneBold;
    const isPlainProse = rawIndent <= 2 && isPlainBlock;
    const isListContinuation =
      Boolean(lastProseMeta && lastProseMeta.kind === "list") &&
      isPlainBlock &&
      rawIndent >= Math.max(2, lastProseMeta.contIndent - 1) &&
      rawIndent <= lastProseMeta.contIndent + 2;
    const nextFirstTokWidth = firstTokenDisplayWidth(plainTrim);
    const shouldUnwrapFromPrev = (meta) =>
      meta.displayWidth >= 40 ||
      (meta.displayWidth >= 26 && !meta.endsTerminal) ||
      PROSE_CONT_PUNCT_START_RE.test(plainTrim) ||
      meta.hasUnclosed ||
      (!meta.endsTerminal && meta.displayWidth + 1 + nextFirstTokWidth >= 40);
    const canJoinPlain =
      isPlainProse &&
      lastProseMeta &&
      lastProseMeta.kind === "plain" &&
      lastProseMeta.indent === rawIndent &&
      proseLines.length > 0 &&
      shouldUnwrapFromPrev(lastProseMeta);
    const canJoinList =
      isListContinuation &&
      proseLines.length > 0 &&
      shouldUnwrapFromPrev(lastProseMeta);
    const nextEndsTerminal = /[.!?:;。！？：；]$/.test(plainTrim);
    const nextHasUnclosed = hasUnclosedBracket(plainTrim);
    if (canJoinPlain || canJoinList) {
      proseLines[proseLines.length - 1] = joinProseContinuation(
        proseLines[proseLines.length - 1],
        mdLine,
        lastProseMeta.plainTrim,
        plainTrim,
      );
      lastProseMeta = {
        ...lastProseMeta,
        plainTrim,
        displayWidth: plainWidth,
        endsTerminal: nextEndsTerminal,
        hasUnclosed: nextHasUnclosed,
      };
    } else {
      proseLines.push(mdLine);
      if (isPlainProse) {
        lastProseMeta = {
          kind: "plain",
          indent: rawIndent,
          plainTrim,
          displayWidth: plainWidth,
          endsTerminal: nextEndsTerminal,
          hasUnclosed: nextHasUnclosed,
        };
      } else if (isListLine) {
        lastProseMeta = {
          kind: "list",
          contIndent: listMatch[1].length,
          plainTrim,
          displayWidth: plainWidth,
          endsTerminal: nextEndsTerminal,
          hasUnclosed: nextHasUnclosed,
        };
      } else {
        lastProseMeta = null;
      }
    }
    if (isListLine) afterListItemWithoutBlank = true;
    else if (!/^ {4,}\S/.test(mergedProse.plain)) afterListItemWithoutBlank = false;
    i = mergedProse.endIdx;
  }

  flushTool();
  flushThought();
  flushProse();

  // 4b. F055: Anchor turn IDs through `idState` (when provided) and assign per-turn content-stable item IDs
  // so scrollback trims (>4,000 rows), earlier-turn item splits, and optimistic->PTY confirmation never shift IDs.
  const turnIdMap = new Map();
  if (idState) {
    const resolvedUserIds = idState.resolveParsedTurnIds(parsedUserTurns.map((u) => u.promptText));
    for (let idx = 0; idx < parsedUserTurns.length; idx++) {
      turnIdMap.set(parsedUserTurns[idx].provisionalTurnId, resolvedUserIds[idx]);
    }
    const preTurn = idState.getPreTurnId();
    for (const item of items) {
      if (item?.turnId && !turnIdMap.has(item.turnId)) turnIdMap.set(item.turnId, preTurn);
    }
    for (const tid of Object.keys(turnErrors)) {
      if (!turnIdMap.has(tid)) turnIdMap.set(tid, preTurn);
    }
    for (const aside of asides) {
      if (aside?.turnId && !turnIdMap.has(aside.turnId)) turnIdMap.set(aside.turnId, preTurn);
    }
  }
  const mapTurnId = (tid) => (tid && turnIdMap.has(tid) ? turnIdMap.get(tid) : tid);

  const perTurnCounters = new Map();
  const allocStableItemId = (turnId, kind, sig = "") => {
    const key = turnId || `${sessionId}:turn-0`;
    let c = perTurnCounters.get(key);
    if (!c) {
      c = { user: 0, reasoning: 0, agent: 0, aside: 0, toolHashes: new Map() };
      perTurnCounters.set(key, c);
    }
    if (kind === "tool") {
      const h = hash32(sig);
      const occ = (c.toolHashes.get(h) || 0) + 1;
      c.toolHashes.set(h, occ);
      return `${key}:tool:${h}:${occ}`;
    }
    c[kind] = (c[kind] || 0) + 1;
    return `${key}:${kind}:${c[kind]}`;
  };

  for (const item of items) {
    if (!item) continue;
    item.turnId = mapTurnId(item.turnId);
    if (item.type === "userMessage") {
      item.id = allocStableItemId(item.turnId, "user");
    } else if (item.type === "reasoning") {
      item.id = allocStableItemId(item.turnId, "reasoning");
    } else if (item.type === "agentMessage") {
      item.id = allocStableItemId(item.turnId, "agent");
    } else if (item.type === "commandExecution") {
      item.id = allocStableItemId(item.turnId, "tool", `Bash:${item.command || ""}`);
    } else if (item.type === "fileChange") {
      item.id = allocStableItemId(item.turnId, "tool", `fileChange:${item.changes?.[0]?.path || ""}`);
    } else if (item.type === "mcpToolCall") {
      item.id = allocStableItemId(item.turnId, "tool", `mcp:${item.server || ""}:${item.tool || ""}`);
    } else if (item.type === "dynamicToolCall") {
      const argSig = item.arguments?.file_path || item.arguments?.pattern || item.arguments?.query || item.arguments?.url || item.arguments?.description || item.arguments?.skill || item.arguments?.path || item.arguments?.input || "";
      item.id = allocStableItemId(item.turnId, "tool", `${item.tool || ""}:${argSig}`);
    }
  }
  for (const aside of asides) {
    aside.turnId = mapTurnId(aside.turnId);
    aside.id = allocStableItemId(aside.turnId, "aside");
  }
  if (turnIdMap.size > 0) {
    const remappedErrors = {};
    for (const [oldTid, errObj] of Object.entries(turnErrors)) {
      const nextTid = mapTurnId(oldTid);
      if (remappedErrors[nextTid]) {
        remappedErrors[nextTid] = classifyCloudTurnError(`${remappedErrors[nextTid].message}\n${errObj.message}`);
      } else {
        remappedErrors[nextTid] = errObj;
      }
      delete turnErrors[oldTid];
    }
    Object.assign(turnErrors, remappedErrors);
    for (const err of pendingStandaloneErrors) {
      if (err.fallbackTurnId) err.fallbackTurnId = mapTurnId(err.fallbackTurnId);
    }
    currentTurnId = mapTurnId(currentTurnId);
  }

  if (retainHistory) {
    items.push(...previous.items);
    asides.push(...previous.asides);
    Object.assign(turnErrors, previous.turnErrors);
    currentTurnId = items.at(-1).turnId;
  }

  // 5. Reconcile optimistic user prompts (shown immediately on submit before PTY echoes them).
  //    Never resurrect an older optimistic prompt that already scrolled off past MAX_SCROLLBACK_ROWS:
  //    if any later optimistic prompt matched a parsed userMessage, all earlier ones are already confirmed.
  const confirmedOptimisticIds = [];
  if (Array.isArray(optimisticPrompts) && optimisticPrompts.length > 0) {
    const parsedUsers = items.filter((item) => item.type === "userMessage");

    const matchedFlags = new Array(optimisticPrompts.length).fill(false);
    let matchedPrefix = 0;
    for (let optIdx = 0; optIdx < optimisticPrompts.length; optIdx++) {
      const opt = optimisticPrompts[optIdx];
      const target = String(opt?.text || "").trim();
      const normTarget = normalizePromptText(target);
      if (!normTarget) continue;
      const idx = parsedUsers.findIndex((item, pos) =>
        pos >= matchedPrefix && (!idState || !opt.turnId || item.turnId === opt.turnId) &&
        echoMatches(normalizeEcho(item.content[0].text), normTarget),
      );
      if (idx >= 0) {
        matchedFlags[optIdx] = true;
        matchedPrefix = idx + 1;
      }
    }

    let lastMatchedOptIdx = -1;
    for (let optIdx = matchedFlags.length - 1; optIdx >= 0; optIdx--) {
      if (matchedFlags[optIdx]) {
        lastMatchedOptIdx = optIdx;
        break;
      }
    }
    for (let optIdx = 0; optIdx <= lastMatchedOptIdx; optIdx++) {
      if (optimisticPrompts[optIdx]?.id) confirmedOptimisticIds.push(optimisticPrompts[optIdx].id);
    }

    let attachedError = false;
    for (let optIdx = lastMatchedOptIdx + 1; optIdx < optimisticPrompts.length; optIdx++) {
      const opt = optimisticPrompts[optIdx];
      const target = String(opt?.text || "").trim();
      if (!target) continue;
      let optTurnId = typeof opt.turnId === "string" && opt.turnId ? opt.turnId : "";
      if (!optTurnId) {
        turnIndex += 1;
        optTurnId = `${sessionId}:turn-${turnIndex}`;
      }
      currentTurnId = optTurnId;
      items.push({
        id: opt.id || `${optTurnId}:user:1`,
        type: "userMessage",
        turnId: optTurnId,
        content: [{ type: "text", text: target }],
      });
      if (!attachedError && pendingStandaloneErrors.length > 0) {
        const combinedMsg = pendingStandaloneErrors.map((err) => err.fullMsg).join("\n");
        const firstTitle = pendingStandaloneErrors[0]?.title || "";
        turnErrors[optTurnId] = classifyCloudTurnError(combinedMsg, { title: firstTitle });
        pendingStandaloneErrors.length = 0;
        attachedError = true;
      }
    }
  }

  // Emit any remaining deferred errors (attach to their original turn when present, else standalone pre-turn warning).
  flushPendingErrorsToFallback();

  // 6. Finalize working/idle state:
  //    - If statusLine telemetry is absent but the TUI input prompt `>` is visible and idle, don't lock out composer.
  //    - If a prompt was just submitted and telemetry briefly dips to "idle" before work starts, preserve working state.
  const lastItem = items[items.length - 1] || null;
  const hasInProgressTool = items.some((item) => item?.status === "inProgress");
  const lastIsUnansweredUser = lastItem?.type === "userMessage" && !turnErrors[lastItem.turnId] && !lastTurnInterrupted;

  if (!running) {
    agentState = "idle";
    isWorking = false;
  } else if (telemetryState) {
    if (telemetryState === "idle" && awaitingFirstResponse && !pendingPrompt && lastIsUnansweredUser) {
      agentState = "working";
      isWorking = true;
    }
  } else {
    const waitingForReply = awaitingFirstResponse && (lastIsUnansweredUser || items.length === 0);
    const idleReady =
      hasBottomComposerPrompt &&
      !pendingPrompt &&
      !liveStatusText &&
      !hasInProgressTool &&
      !waitingForReply &&
      !lastIsUnansweredUser &&
      (osc94.state !== "normal" && osc94.state !== "indeterminate");
    if (idleReady) {
      agentState = "idle";
      isWorking = false;
    } else {
      agentState = waitingForReply || liveStatusText || hasInProgressTool ? "working" : "initializing";
      isWorking = true;
    }
  }

  // Re-sync tool inProgress statuses if finalized isWorking became false.
  if (!isWorking && hasInProgressTool) {
    for (const item of items) {
      if (item && item.status === "inProgress") {
        item.status = "completed";
        if (item.type === "commandExecution" && item.exitCode === null) item.exitCode = 0;
        if (item.type === "dynamicToolCall" && item.success === undefined) item.success = true;
      }
    }
  }

  // 7. F064: Identify streaming item (agentMessage OR reasoning) + active turn for OpenClaude's native live renderer.
  const activeTurnId = isWorking ? (currentTurnId || lastItem?.turnId || `${sessionId}:turn-1`) : null;
  const streamingItemId = isWorking && (lastItem?.type === "agentMessage" || lastItem?.type === "reasoning")
    ? lastItem.id
    : null;
  const streamingReasoningId = isWorking && lastItem?.type === "reasoning" ? lastItem.id : null;
  const itemPhases = streamingItemId ? { [streamingItemId]: "streaming" } : {};

  if (!liveStatusText && isWorking) {
    if (agentState === "authenticating") liveStatusText = "Signing in…";
    else if (agentState === "initializing") liveStatusText = "Connecting to Google Cloud…";
    else if (agentState === "tool_use" && items.length === 0) liveStatusText = "Running tool…";
    else if (agentState === "reviewing" && items.length === 0) liveStatusText = "Reviewing…";
    else liveStatusText = "Working…";
  }

  const finalLiveStatusText = isWorking ? liveStatusText : "";
  const liveStatusKey = finalLiveStatusText ? normalizeCloudLiveStatusKey(finalLiveStatusText) : "";

  return {
    items,
    asides,
    turnErrors,
    activeTurnId,
    streamingItemId,
    streamingReasoningId,
    itemPhases,
    responding: isWorking,
    agentState,
    liveStatusText: finalLiveStatusText,
    liveStatusKey,
    inputNotice,
    livePicker,
    artifactReview,
    projectFallback,
    transcriptReset,
    resetKey,
    pendingPrompt,
    osc94,
    telemetry: telemetry || null,
    confirmedOptimisticIds,
  };
}

/**
 * F114: Map agy `statusLine` JSON `context_window` payload to OpenClaude's composer `usage` object.
 * Never falls back to cumulative `total_input_tokens + total_output_tokens` for the context window ring
 * when `used_percentage` is available, and preserves cached token breakdown when `current_usage` is present.
 */
export function telemetryToComposerUsage(telemetry) {
  const cw = telemetry?.context_window;
  if (!cw || typeof cw !== "object") return null;
  const inputTokens = Number(cw.total_input_tokens) || 0;
  const outputTokens = Number(cw.total_output_tokens) || 0;
  const contextWindow = Number(cw.context_window_size) || 0;
  const effectiveWindow = contextWindow || 1048576;
  const usedPercentage = Number.isFinite(cw.used_percentage)
    ? Math.max(0, Math.min(100, Number(cw.used_percentage)))
    : null;
  const cur = cw.current_usage && typeof cw.current_usage === "object" ? cw.current_usage : null;

  let lastInputTokens = 0;
  let cachedInputTokens = 0;
  let cacheWriteInputTokens = 0;
  let lastOutputTokens = 0;
  let currentTokens = 0;

  if (cur) {
    lastInputTokens = Number(cur.input_tokens) || 0;
    cachedInputTokens = Number(cur.cache_read_input_tokens) || 0;
    cacheWriteInputTokens = Number(cur.cache_creation_input_tokens) || 0;
    lastOutputTokens = Number(cur.output_tokens) || 0;
    currentTokens = lastInputTokens + cachedInputTokens + cacheWriteInputTokens;
  } else if (usedPercentage !== null && effectiveWindow > 0) {
    currentTokens = Math.min(effectiveWindow, Math.round((usedPercentage / 100) * effectiveWindow));
    lastInputTokens = currentTokens;
    lastOutputTokens = 0;
  } else {
    const cumulative = inputTokens + outputTokens;
    if (cumulative <= effectiveWindow) {
      currentTokens = cumulative;
      lastInputTokens = inputTokens;
      lastOutputTokens = outputTokens;
    }
  }

  if (!contextWindow && !currentTokens && !(inputTokens + outputTokens)) return null;
  return {
    total: {
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
    },
    last: {
      inputTokens: lastInputTokens,
      cachedInputTokens,
      cacheWriteInputTokens,
      outputTokens: lastOutputTokens,
      totalTokens: currentTokens,
    },
    modelContextWindow: effectiveWindow,
    usedPercentage,
  };
}
