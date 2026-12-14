// Pure VT100/ANSI screen emulator + structured transcript parser for `agy --remote-agent`
// running with per-session inline settings (`altScreenMode: "never"`, `verbosity: "high"`).
// Shared by Electron main (`antigravity-cloud-service.cjs`) and Node tests.

import { isInteractiveCloudSlashCommand } from "./antigravity-cloud-model.mjs";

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

  function pushScrollback(row) {
    scrollback.push(row);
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
              for (let y = 0; y < height; y++) grid[y] = makeEmptyRow(width);
            } else if (p1 === 3 && !inAltScreen) {
              scrollback = [];
              scrollbackHead = 0;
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
      } else {
        nextRow = [...row, ...new Array(nextW - row.length).fill(EMPTY_CELL)];
        nextRow.wrapped = Boolean(row.wrapped);
        nextRow._writtenEnd = row._writtenEnd ?? row.length;
        nextRow._plain = row._plain;
        nextRow._raw = row._raw;
        nextRow._runs = row._runs;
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

  return {
    write,
    resize,
    reset,
    getRows,
    getSize: () => ({ cols: width, rows: height }),
    getOsc94: () => ({ ...osc94 }),
  };
}

// ---------- Structured Transcript Extraction ----------

const RULE_RE = /^─{20,}$/;
const SPINNER_RE = /^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏⣾⣽⣻⢿⡿⣟⣯⣷]\s*(.*)$/;
const CTRL_O_HINT_RE = /\s+\(ctrl\+o to (?:expand|collapse)\)\s*$/i;
const TOOL_HEAD_RE = /^([●○◉✓✔✗✖×⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏⣾⣽⣻⢿⡿⣟⣯⣷])\s+([A-Za-z][A-Za-z0-9_.:/-]*)(.*)$/;
const THOUGHT_HEADER_RE = /^(?:(?:[▸▾▶▼]\s*)?(?:Thought\s+Process\b.*|Thought for\s+[^·\n]+)|Thinking(?:\.{3}|…)?|∴\s+\S.*)$/i;
const THOUGHT_PROCESS_HEADER_RE = /^[▸▾▶▼]\s*Thought\s+Process\b.*$/i;
const COLLAPSED_THOUGHT_FOR_RE = /^[▸▾▶▼]\s*Thought for\s+[^·\n]+$/i;
const INTERRUPTED_LINE_RE = /^\s*⎿\s*Interrupted\b/i;
const SLASH_EXIT_LINE_RE = /^\s*⎿\s*(?:Exited\s+\/\S+\s+command\b|Switched\s+model\b|Model\s+set\s+to\b|Effort\s+set\s+to\b|Permissions?\s+updated\b)/i;
const UNKNOWN_CMD_LINE_RE = /^\s*(?:>\s*)?(Unknown command:\s*\S.*)$/i;
const BANNER_LINE_RE = /^\s*[▄▀█■▓▒░]{2,}|^ {0,2}Welcome to the Antigravity CLI\b|^ {0,2}Antigravity CLI\s+\d|^ {0,2}remote workspace\s*$/;
const BANNER_HEADER_RE = /^ {0,2}(?:Welcome to the Antigravity CLI\b|Antigravity CLI\s+\d|remote workspace\s*$)/i;
const BANNER_META_HEADER_RE = /(?:Welcome to the Antigravity CLI\b|Antigravity CLI\s+\d|\bremote workspace\s*$)/i;
const BANNER_EMAIL_RE = /^\s*(?:[▄▀█■▓▒░\s]*)?[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\s*\([^)]*\))?\s*$/;
const BANNER_MODEL_RE = /^\s*(?:[▄▀█■▓▒░\s]*)?(?:Gemini|Claude|GPT)\s+[\w.-]+(?:\s+\([^)]+\))?\s*$/i;
const STATUS_BAR_RE = /^\s*remote\s+·\s+.+/i;
// Only strip single-column TUI config footer hints (e.g. `  | /config.`), never multi-column Markdown pipe tables.
const CONFIG_FOOTER_RE = /^\s*[|│┃]\s*\/(?:config|help|projects|resume|settings)\b[^|│┃]*$/i;
const BARE_PROMPT_RE = /^\s*(?:>|❯|›)\s*$/;
const PICKER_OVERLAY_HEADER_RE = /^\s*(?:Projects|Resume(?:\s+conversation)?|Conversations|Switch\s+Model|Set\s+Effort|Permissions(?:\s*[—–-].*)?|Select\s+(?:project|model|effort|conversation))\s*$/i;
const PICKER_OVERLAY_LINE_RE = /^\s*(?:Type to search\b|Search:\s*.*|Keyboard:\s*(?:↑\/↓|←\/→)|allowlist\s*\(\d+\)|denylist\s*\(\d+\)|asklist\s*\(\d+\)|(?:>\s*)?\+\s*New project\.\.\.|Loading\s+(?:projects|conversations)\.\.\.)/i;
const TIP_LINE_RE = /^\s*[└├]\s*Tip:/;
const TOAST_LINE_RE = /^\s*[┃│]\s+(?:Auto is now|Press Shift\+Tab|esc to dismiss)/;
const NAV_HINT_RE = /↑\/↓\s*Navigate|←\/→\s*(?:Effort|Navigate|Select|Adjust)|enter\s*Confirm|esc\s*(?:to\s*)?(?:cancel|dismiss|deny|close)/i;
const PROMPT_NAV_HINT_RE = /↑\/↓\s*Navigate|enter\s*Confirm|^\s*(?:press\s+)?esc\s*(?:to\s*)?(?:cancel|dismiss|deny)\s*$/i;
const TABLE_TOP_BORDER_RE = /^\s*[┌╭][─━═┬┳┼]+?[┐╮]\s*$/;
const TABLE_MID_BORDER_RE = /^\s*[├╟╞][─━═┼╋╬]+?[┤╢╡]\s*$/;
const TABLE_BOT_BORDER_RE = /^\s*[└╰][─━═┴┻]+?[┘╯]\s*$/;
const TABLE_BORDERLESS_SEP_RE = /^\s*[─━═]+(?:\s*[┼╋╬]\s*[─━═]+)+\s*$/;

const BASH_TOOLS = new Set(["bash", "shell", "terminal", "run_command", "runcommand", "exec_command", "run_shell_command"]);
const READ_TOOLS = new Set(["read", "read_file", "readfile", "view", "view_file"]);
const WRITE_TOOLS = new Set(["write", "write_file", "writefile", "create_file"]);
const EDIT_TOOLS = new Set(["edit", "edit_file", "editfile", "multiedit", "replace", "replace_file_content", "multi_replace_file_content"]);
const GREP_TOOLS = new Set(["grep", "grep_search", "search", "search_file_content"]);
const GLOB_TOOLS = new Set(["glob", "find", "find_by_name"]);
const LS_TOOLS = new Set(["ls", "list", "list_dir", "list_directory"]);
const WEB_SEARCH_TOOLS = new Set(["websearch", "web_search", "search_web", "google_web_search"]);
const WEB_FETCH_TOOLS = new Set(["webfetch", "web_fetch", "read_url", "read_url_content", "fetch_url"]);
const KNOWN_TOOL_NAMES = new Set([
  ...BASH_TOOLS, ...READ_TOOLS, ...WRITE_TOOLS, ...EDIT_TOOLS,
  ...GREP_TOOLS, ...GLOB_TOOLS, ...LS_TOOLS, ...WEB_SEARCH_TOOLS, ...WEB_FETCH_TOOLS,
  "task", "agent", "todowrite", "notebookedit", "mcp", "askuserquestion",
]);
const BLUE_256_INDICES = new Set([
  12, 14, 20, 21, 25, 26, 27, 31, 32, 33, 37, 38, 39,
  44, 45, 62, 63, 67, 68, 69, 73, 74, 75, 81, 105, 110, 111, 117,
]);
const RED_256_INDICES = new Set([
  1, 9, 52, 88, 124, 125, 160, 161, 162, 167, 168, 196, 197, 198, 203, 204, 210,
]);
const CODE_START_HEURISTIC_RE = /^ {4,}(?:\$\s|#!|#{1,6}\s+\S|import\s|export\s|const\s|let\s|var\s|function\s|async\s+function\s|def\s|class\s|return\b|if\s*\(|for\s*\(|while\s*\(|pub\s+(?:fn|struct|enum|trait|impl|mod|use)\b|(?:fn|struct|enum|trait|impl)\s+\w|use\s+[a-z0-9_]+::|package\s+\w+|func\s|<!DOCTYPE\b|\{|\}|\[|\]|<\/?[A-Za-z]|\/\/|\/\*|(?:SELECT|CREATE|INSERT|UPDATE|DELETE|ALTER|WITH)\s|diff --git|@@\s|[a-zA-Z_][a-zA-Z0-9_-]*\s*[(:=])/i;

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

function isChromaCodeRow(row, text, { inCodeBlock = false } = {}) {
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
  // Nested bullet / numbered list items (e.g. `    • Child with npm test`, `    1. step`) are prose, not code blocks,
  // unless the bullet/marker itself is syntax-highlighted (e.g. colored YAML `- name: build`).
  const first = firstNonEmptyRun(row, text);
  if (/^ {4,}(?:•|\d+[.)])\s/.test(text) && !isSyntaxColoredRun(first)) return false;
  const hasSyntaxColor = runs.some(isSyntaxColoredRun);
  if (!hasSyntaxColor && /^ {4,}[*-]\s/.test(text)) return false;
  return hasSyntaxColor || CODE_START_HEURISTIC_RE.test(text);
}

function isDimThinkingRow(row, text) {
  if (!text.trim()) return false;
  const runs = rowStyledRuns(row, text).filter((r) => r.text.trim().length > 0);
  if (!runs.length) return false;
  // Require actual dim or muted-gray foreground styling (never bare italic alone, which may be normal assistant prose).
  return runs.every((r) => {
    if (r.dim || r.fg === "90") return true;
    if (r.fg && r.fg.startsWith("256:")) {
      const idx = Number.parseInt(r.fg.slice(4), 10);
      return idx === 8 || (idx >= 238 && idx <= 250);
    }
    if (r.fg && r.fg.startsWith("rgb:")) {
      const [red, green, blue] = r.fg.slice(4).split(",").map((n) => Number.parseInt(n, 10));
      if (!Number.isFinite(red) || !Number.isFinite(green) || !Number.isFinite(blue)) return false;
      const spread = Math.max(red, green, blue) - Math.min(red, green, blue);
      const avg = (red + green + blue) / 3;
      return spread <= 24 && avg >= 80 && avg <= 200;
    }
    return false;
  });
}

function isMutedThoughtPreviewRow(row, text) {
  if (!text.trim()) return false;
  const runs = rowStyledRuns(row, text).filter((r) => r.text.trim().length > 0);
  if (!runs.length) return false;
  if (runs.some((r) => r.link || r.bold)) return false;
  return runs.every((r) => {
    if (r.dim || r.fg === "90" || r.fg === "37") return true;
    if (r.fg && r.fg.startsWith("256:")) {
      const idx = Number.parseInt(r.fg.slice(4), 10);
      return idx === 7 || idx === 8 || (idx >= 238 && idx <= 252);
    }
    if (r.fg && r.fg.startsWith("rgb:")) {
      const [red, green, blue] = r.fg.slice(4).split(",").map((n) => Number.parseInt(n, 10));
      if (!Number.isFinite(red) || !Number.isFinite(green) || !Number.isFinite(blue)) return false;
      const spread = Math.max(red, green, blue) - Math.min(red, green, blue);
      const avg = (red + green + blue) / 3;
      return spread <= 24 && avg >= 80 && avg <= 215;
    }
    return false;
  });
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
  const segments = [];

  for (const run of runs) {
    let seg = run.text;
    if (consumed < leadingTrim) {
      const cut = Math.min(seg.length, leadingTrim - consumed);
      seg = seg.slice(cut);
      consumed += cut;
    } else {
      consumed += seg.length;
    }
    if (!seg) continue;

    const safeLink = run.link && isSafeOscLinkUrl(run.link) ? run.link : null;
    // Inline code in agy is rendered with bright blue / cyan (`94`, `36`, `96`) or background highlight (and not bold).
    const looksInlineCode = !run.bold && !safeLink && (run.fg === "94" || run.fg === "36" || run.fg === "96" || run.bg !== null);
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
      const href = formatMarkdownHref(segment.link);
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
  const runs = rowStyledRuns(row, plain);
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

function buildToolEngineItem({ id, turnId, toolName, argText, glyph, glyphFg = null, outputLines, isWorking }) {
  const lower = toolName.toLowerCase();
  const cleanArg = (argText || "").trim();
  const isError = isErrorGlyph(glyph) || isRedErrorFg(glyphFg);
  const status = isError
    ? "failed"
    : (isSpinnerGlyph(glyph) && isWorking ? "inProgress" : "completed");
  const output = dedentToolOutputLines(outputLines);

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

  let normalizedTool = toolName;
  let args = cleanArg ? { input: cleanArg } : {};
  if (READ_TOOLS.has(lower)) {
    normalizedTool = "Read";
    args = { file_path: cleanArg };
  } else if (WRITE_TOOLS.has(lower)) {
    normalizedTool = "Write";
    args = { file_path: cleanArg };
  } else if (EDIT_TOOLS.has(lower)) {
    normalizedTool = "Edit";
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
  }

  return {
    id,
    type: "dynamicToolCall",
    turnId,
    tool: normalizedTool,
    arguments: args,
    status,
    success: status === "failed" ? false : status === "completed" ? true : undefined,
    contentItems: output ? [{ type: "inputText", text: output }] : [],
  };
}

function extractBalancedParenArg(rest) {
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
        // Allow optional trailing parenthesized metadata (e.g. `(120 lines)`, `(ctrl+o to expand)`).
        if (trailing && !/^(?:\([^)]*\)\s*)+$/.test(trailing)) return null;
        return rest.slice(1, idx);
      }
    }
  }
  return null;
}

function parseToolLine(trimmed, rawLine = null, { hasFollowingOutput = false } = {}) {
  // Real agy tool headers start at column 0 (at most 1 space); 2+-space indented bullets belong to assistant prose.
  if (typeof rawLine === "string" && /^ {2,}/.test(rawLine)) return null;
  const withoutHint = trimmed.replace(CTRL_O_HINT_RE, "");
  const match = TOOL_HEAD_RE.exec(withoutHint);
  if (!match) return null;
  const glyph = match[1];
  const toolName = match[2];
  const rest = match[3] || "";
  if (!rest.trim()) {
    // Without parentheses, only accept known tool names when visibly active (spinner) or followed by `⎿` output.
    if (!KNOWN_TOOL_NAMES.has(toolName.toLowerCase())) return null;
    if (!isSpinnerGlyph(glyph) && !hasFollowingOutput) return null;
    return [withoutHint, glyph, toolName, ""];
  }
  const argText = extractBalancedParenArg(rest);
  if (argText === null) return null;
  return [withoutHint, glyph, toolName, argText];
}

/**
 * Detect interactive bottom prompts (tool permission confirmations, workspace trust,
 * clarifying questions) from the live tail rows + statusLine telemetry + OSC 9;4 state.
 */
function detectPendingPrompt(tailRows, tailTexts, { telemetry = null, osc94 = null } = {}) {
  const confirmationFlag = telemetry?.tool_confirmation_pending === true;
  const oscWarning = osc94?.state === "warning";
  const texts = tailTexts;

  // Scan the bottom ~26 lines for selectable option lists (`> Option` / `  Option`) + navigation hint.
  const startScan = Math.max(0, texts.length - 26);
  const sliceRows = tailRows.slice(startScan);
  const slice = texts.slice(startScan);
  const navIdx = slice.findIndex((line) => PROMPT_NAV_HINT_RE.test(line));
  const trustIdx = slice.findIndex((line) => /Do you trust the contents of this project\?/i.test(line));

  if (!confirmationFlag && !oscWarning && navIdx < 0 && trustIdx < 0) {
    return null;
  }

  // Never mistake a `/projects`, `/resume`, `/model`, `/effort`, or `/permissions` picker overlay
  // for a tool approval / trust / question prompt card.
  if (!confirmationFlag && trustIdx < 0 && slice.some((line) => PICKER_OVERLAY_LINE_RE.test(line) || PICKER_OVERLAY_HEADER_RE.test(line.trim()))) {
    return null;
  }

  // Extract option rows (`> Label` or `  Label` clustered near the bottom or above navIdx).
  // Never confuse a submitted user prompt (bold blue `> ...`) for an interactive menu option.
  const searchEnd = navIdx >= 0 ? navIdx : slice.length;
  let selectedIdx = -1;
  for (let i = searchEnd - 1; i >= 0; i--) {
    if (
      /^\s*(?:>|❯|›)\s+\S/.test(slice[i]) &&
      !RULE_RE.test(slice[i].trim()) &&
      !isUserPromptRow(sliceRows[i], slice[i])
    ) {
      selectedIdx = i;
      break;
    }
  }
  if (selectedIdx < 0 && !confirmationFlag && trustIdx < 0) {
    return null;
  }

  const options = [];
  let optStart = selectedIdx;
  let optEnd = selectedIdx;
  const OPTION_LINE_RE = /^\s*(?:(?:>|❯|›|\d+[.)])\s+|\s{2,})\S/;
  if (selectedIdx >= 0) {
    // Expand upward and downward across contiguous indented/selectable option lines.
    while (
      optStart > 0 &&
      OPTION_LINE_RE.test(slice[optStart - 1]) &&
      !RULE_RE.test(slice[optStart - 1].trim()) &&
      !isUserPromptRow(sliceRows[optStart - 1], slice[optStart - 1])
    ) {
      const candidate = slice[optStart - 1].trim();
      if (candidate.length > 90 || /[?:]$/.test(candidate)) break;
      optStart -= 1;
    }
    while (
      optEnd + 1 < searchEnd &&
      OPTION_LINE_RE.test(slice[optEnd + 1]) &&
      !RULE_RE.test(slice[optEnd + 1].trim()) &&
      !isUserPromptRow(sliceRows[optEnd + 1], slice[optEnd + 1])
    ) {
      const candidate = slice[optEnd + 1].trim();
      if (candidate.length > 90 || PROMPT_NAV_HINT_RE.test(candidate)) break;
      optEnd += 1;
    }
    for (let i = optStart; i <= optEnd; i++) {
      const line = slice[i];
      const isSelected = /^\s*(?:>|❯|›)\s+/.test(line);
      const label = line.replace(/^\s*(?:>|❯|›)\s+/, "").trim();
      if (!label) continue;
      options.push({ index: options.length, label, selected: isSelected });
    }
  }

  if (options.length < 2 && !confirmationFlag && trustIdx < 0) {
    return null;
  }

  if (options.length === 0 && !confirmationFlag) return null;
  const currentSelected = Math.max(0, options.findIndex((o) => o.selected));

  // Cut off everything from the start of the interactive prompt block BEFORE computing headerLines
  // so prior chat messages in the 26-line tail window never bleed into prompt.title / prompt.body.
  let promptStartInSlice = optStart >= 0 ? optStart : searchEnd;
  for (let i = promptStartInSlice - 1; i >= 0; i--) {
    const line = slice[i].trim();
    if (!line) continue;
    if (
      RULE_RE.test(line) ||
      isBlockArtRow(slice[i]) ||
      BANNER_LINE_RE.test(slice[i]) ||
      isUserPromptRow(sliceRows[i], slice[i]) ||
      parseToolLine(line, slice[i])
    ) {
      break;
    }
    promptStartInSlice = i;
  }

  const headerLines = slice
    .slice(promptStartInSlice, optStart >= 0 ? optStart : searchEnd)
    .map((l) => l.trim())
    .filter((l) => l && !RULE_RE.test(l) && !SPINNER_RE.test(l) && !isBlockArtRow(l) && !BANNER_LINE_RE.test(l) && !TIP_LINE_RE.test(l) && !TOAST_LINE_RE.test(l));

  const title = trustIdx >= 0
    ? "Trust workspace"
    : (headerLines[0] || (confirmationFlag ? "Approval required" : "Input required"));
  const body = headerLines.slice(trustIdx >= 0 ? 0 : 1).join("\n").trim();

  return {
    kind: trustIdx >= 0 ? "trust" : confirmationFlag ? "approval" : "question",
    title,
    body,
    selectedIndex: currentSelected,
    options: options.length > 0
      ? options
      : [
          { index: 0, label: "Allow", selected: true },
          { index: 1, label: "Deny", selected: false },
        ],
    cutoffOffset: startScan + Math.max(0, promptStartInSlice),
  };
}

/**
 * Find where the live bottom composer / status bar begins so we never leak input-box chrome
 * into the conversation bubbles. Only matches a composer `>` line framed by horizontal rules.
 */
function findBottomChromeCutoff(rows, texts) {
  let cutoff = texts.length;
  for (let i = texts.length - 1; i >= Math.max(0, texts.length - 16); i--) {
    const line = texts[i].trim();
    if (!line) continue;
    if (/^>(?:\s.*)?$/.test(line) && !isUserPromptRow(rows[i], texts[i])) {
      const hasRuleAbove = i > 0 && RULE_RE.test(texts[i - 1].trim());
      let hasRuleBelow = false;
      for (let k = i + 1; k < Math.min(texts.length, i + 5); k++) {
        if (RULE_RE.test(texts[k].trim())) { hasRuleBelow = true; break; }
      }
      if (hasRuleAbove || hasRuleBelow) {
        cutoff = hasRuleAbove ? i - 1 : i;
        break;
      }
    }
  }
  return cutoff;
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
} = {}) {
  const rows = vtScreen ? vtScreen.getRows() : [];
  const texts = new Array(rows.length);
  for (let idx = 0; idx < rows.length; idx++) texts[idx] = rowPlainText(rows[idx]);
  const osc94 = vtScreen ? vtScreen.getOsc94() : { state: "hidden", code: 0, progress: null };

  // 1. Cut off bottom composer chrome (`──── / > / ──── / status line`) and detect transient input errors (`Unknown command: /...`).
  const rawContentEnd = findBottomChromeCutoff(rows, texts);
  const hasBottomComposerPrompt = rawContentEnd < texts.length;
  let contentEnd = rawContentEnd;
  let inputNotice = "";
  for (let idx = rows.length - 1; idx >= Math.max(0, rawContentEnd - 2); idx--) {
    const m = UNKNOWN_CMD_LINE_RE.exec(texts[idx]);
    if (m) {
      inputNotice = m[1].trim();
      break;
    }
  }

  // 2. Check for interactive confirmation / trust / question prompt near the bottom.
  const pendingPrompt = running
    ? detectPendingPrompt(rows.slice(0, contentEnd), texts.slice(0, contentEnd), { telemetry, osc94 })
    : null;
  if (pendingPrompt && Number.isInteger(pendingPrompt.cutoffOffset) && pendingPrompt.cutoffOffset < contentEnd) {
    contentEnd = pendingPrompt.cutoffOffset;
  }

  // 3. Extract live spinner status line (`Setting up environment...`, `Running command...`, `Generating...`)
  // and trim trailing tips / mode toasts / status bars directly above the composer.
  let liveStatusText = "";
  let scanEnd = contentEnd;
  while (scanEnd > 0) {
    const rawLine = texts[scanEnd - 1];
    const trimmed = rawLine.trim();
    if (!trimmed) {
      scanEnd -= 1;
      continue;
    }
    const isFourSpaceCode = /^ {4,}\S/.test(rawLine) && rowStyledRuns(rows[scanEnd - 1], rawLine).some(isSyntaxColoredRun);
    if (
      !isFourSpaceCode && (
        TIP_LINE_RE.test(rawLine) ||
        TOAST_LINE_RE.test(rawLine) ||
        RULE_RE.test(trimmed) ||
        STATUS_BAR_RE.test(rawLine) ||
        CONFIG_FOOTER_RE.test(rawLine) ||
        PICKER_OVERLAY_LINE_RE.test(rawLine)
      )
    ) {
      scanEnd -= 1;
      continue;
    }
    const sp = SPINNER_RE.exec(trimmed);
    if (sp) {
      if (!liveStatusText && sp[1]?.trim()) liveStatusText = sp[1].trim();
      scanEnd -= 1;
      continue;
    }
    break;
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
  const turnErrors = {};
  const pendingStandaloneErrors = [];
  let turnIndex = 0;
  let currentTurnId = null;
  let itemSeq = 0;
  let bannerBlockRemaining = 6;
  let sawMidStreamBanner = false;
  let inPickerOverlay = false;
  let inCollapsedThoughtPreview = false;
  let lastTurnInterrupted = false;
  let projectFallback = false;

  let proseLines = [];
  let lastProseMeta = null;
  let codeLines = [];
  let thoughtLines = [];
  let activeTool = null;

  const isMarkdownBlockStart = (line) =>
    !line ||
    /^(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s|\||`{3,}|~{3,}|---+|\*\*\*+|___+)/.test(line.trim());

  const nextId = (kind) => `${sessionId}:t${turnIndex}:${kind}:${++itemSeq}`;
  const normalizePromptText = (value) => String(value || "").replace(/\s+/g, " ").trim();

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
    codeLines = [];
  }

  function flushProse() {
    flushCode();
    lastProseMeta = null;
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
    inCollapsedThoughtPreview = false;
    if (!thoughtLines.length) return;
    const cleaned = thoughtLines.join("\n").trim();
    thoughtLines = [];
    if (!cleaned) return;
    const lines = cleaned.split("\n");
    let body = cleaned;
    if (THOUGHT_PROCESS_HEADER_RE.test(lines[0].trim())) {
      // Collapsed `▸ Thought Process` with no reasoning body lines should be suppressed entirely.
      body = lines.slice(1).join("\n").trim();
      if (!body) return;
    } else if (/^(?:[▸▾▶▼]\s*)?Thought for\s+/i.test(lines[0].trim())) {
      const strippedFirst = lines[0].trim().replace(/^[▸▾▶▼]\s*/, "");
      body = lines.length > 1 ? (lines.slice(1).join("\n").trim() || strippedFirst) : strippedFirst;
    }
    lastTurnInterrupted = false;
    items.push({
      id: nextId("reasoning"),
      type: "reasoning",
      turnId: ensureTurn(),
      summary: [],
      content: [body],
    });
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

  function flushPendingErrorsToFallback({ discardNonFatal = false } = {}) {
    if (!pendingStandaloneErrors.length) return;
    const remaining = pendingStandaloneErrors.splice(0);
    for (const err of remaining) {
      if (err.fallbackTurnId) {
        const turnHasReply = items.some((entry) => entry.turnId === err.fallbackTurnId && entry.type !== "userMessage");
        if (err.nonFatalWarning && (discardNonFatal || turnHasReply)) {
          continue;
        }
        const existing = turnErrors[err.fallbackTurnId]?.message;
        turnErrors[err.fallbackTurnId] = {
          message: existing ? `${existing}\n${err.fullMsg}` : err.fullMsg,
          category: "runtime",
        };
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
      const existing = turnErrors[currentTurnId]?.message;
      const keepNonFatal = nonFatalWarning && (!turnErrors[currentTurnId] || turnErrors[currentTurnId].nonFatalWarning === true);
      turnErrors[currentTurnId] = {
        message: existing ? `${existing}\n${fullMsg}` : fullMsg,
        category: "runtime",
        ...(keepNonFatal ? { nonFatalWarning: true } : {}),
      };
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

  function resetParsedTranscriptForRedraw() {
    items.length = 0;
    for (const key of Object.keys(turnErrors)) delete turnErrors[key];
    pendingStandaloneErrors.length = 0;
    proseLines.length = 0;
    lastProseMeta = null;
    codeLines.length = 0;
    thoughtLines.length = 0;
    inCollapsedThoughtPreview = false;
    lastTurnInterrupted = false;
    activeTool = null;
    turnIndex = 0;
    currentTurnId = null;
    itemSeq = 0;
    sawMidStreamBanner = false;
  }

  function nextNonEmptyIndex(fromIdx) {
    for (let k = fromIdx; k < scanEnd; k++) {
      if (texts[k].trim()) return k;
    }
    return -1;
  }

  for (let i = 0; i < scanEnd; i++) {
    const row = rows[i];
    const text = texts[i];
    const trimmed = text.trim();

    // Skip blank lines appropriately.
    if (!trimmed) {
      inCollapsedThoughtPreview = false;
      if (activeTool) {
        const nextK = nextNonEmptyIndex(i + 1);
        if (nextK >= 0 && (/^\s*[⎿│]/.test(texts[nextK]) || /^ {4,}\S/.test(texts[nextK]))) {
          activeTool.outputLines.push({ kind: "blank" });
        } else {
          flushTool();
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
      } else if (thoughtLines.length && thoughtLines[thoughtLines.length - 1] !== "") {
        thoughtLines.push("");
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
      continue;
    }

    // Skip tips, transient mode toasts, TUI status bars, config footer hints, and picker hints anywhere in scrollback.
    if (
      TIP_LINE_RE.test(text) ||
      TOAST_LINE_RE.test(text) ||
      STATUS_BAR_RE.test(text) ||
      CONFIG_FOOTER_RE.test(text) ||
      PICKER_OVERLAY_LINE_RE.test(text)
    ) {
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

    // User prompt line (potentially soft-wrapped or multi-paragraph across subsequent bold-blue lines).
    if (isUserPromptRow(row, text)) {
      flushTool();
      flushThought();
      flushProse();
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
      // Skip interactive TUI slash command echoes (`/model`, `/effort`, `/projects`, `/resume`, `/permissions`, etc.)
      // and consume any immediately following `⎿ Exited /... command` receipt line so cancelled pickers never leak fake bubbles.
      const firstPromptLine = (promptLines[0] || "").trim();
      const hasInlineSlashExit = promptLines.length > 1 && promptLines.slice(1).every((l) => !l.trim() || SLASH_EXIT_LINE_RE.test(l));
      const nextAfterPrompt = nextNonEmptyIndex(i + 1);
      const nextIsSlashExit = nextAfterPrompt >= 0 && SLASH_EXIT_LINE_RE.test(texts[nextAfterPrompt]);
      if (isInteractiveCloudSlashCommand(firstPromptLine) || (firstPromptLine.startsWith("/") && (hasInlineSlashExit || nextIsSlashExit))) {
        while (i + 1 < scanEnd && (!texts[i + 1].trim() || SLASH_EXIT_LINE_RE.test(texts[i + 1]))) {
          if (SLASH_EXIT_LINE_RE.test(texts[i + 1])) {
            i += 1;
            break;
          }
          i += 1;
        }
        continue;
      }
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
          for (const tid of removedTurns) delete turnErrors[tid];
        }
        sawMidStreamBanner = false;
      }
      lastTurnInterrupted = false;
      turnIndex += 1;
      currentTurnId = `${sessionId}:turn-${turnIndex}`;
      items.push({
        id: nextId("user"),
        type: "userMessage",
        turnId: currentTurnId,
        content: [{ type: "text", text: promptText }],
      });
      continue;
    }

    // Boxed error panel (`╭─ Send Message Error ───╮` / `│ Failed to send message: ... │` / `╰───╯`).
    const errBoxTop = /^\s*[╭┌][─━]+\s+([^\n─━╮┐]*\bError\b[^\n─━╮┐]*?)\s+[─━]+[╮┐]\s*$/i.exec(text);
    if (errBoxTop) {
      let k = i + 1;
      const boxLines = [];
      let closed = false;
      while (k < scanEnd) {
        const line = texts[k];
        if (/^\s*[╰└][─━]+[╯┘]\s*$/.test(line)) {
          closed = true;
          k += 1;
          break;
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
        const title = errBoxTop[1].trim();
        const fullMsg = boxLines.length ? `${title}: ${boxLines.join(" ")}` : title;
        recordTurnOrDeferredError(title, boxLines, fullMsg);
        i = k - 1;
        continue;
      }
    }

    // Warning / error block (`⚠ Title` + indented `⎿ Details` and wrapped continuations).
    if (trimmed.startsWith("⚠")) {
      flushTool();
      flushThought();
      flushProse();
      const title = trimmed.replace(/^⚠\s*/, "").trim();
      const details = [];
      while (i + 1 < scanEnd) {
        const nextRow = rows[i + 1];
        const nextText = texts[i + 1];
        const nextTrim = nextText.trim();
        if (!nextTrim || RULE_RE.test(nextTrim) || isUserPromptRow(nextRow, nextText) || parseToolLine(nextTrim, nextText) || nextTrim.startsWith("⚠") || isBlockArtRow(nextText)) {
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

    // Tool call header line (`● Bash(pwd && ls -la) (ctrl+o to expand)`), supporting soft-wrapped long commands.
    const toolWrapped = TOOL_HEAD_RE.test(trimmed) && !/^ {2,}/.test(text)
      ? collectWrappedText(rows, texts, i, scanEnd)
      : null;
    const nextAfterTool = toolWrapped ? nextNonEmptyIndex(toolWrapped.endIdx + 1) : -1;
    const hasFollowingToolOut = nextAfterTool >= 0 && /^\s*⎿/.test(texts[nextAfterTool]);
    const toolMatch = toolWrapped
      ? parseToolLine(toolWrapped.text.trim(), toolWrapped.text, { hasFollowingOutput: hasFollowingToolOut })
      : null;
    if (toolMatch) {
      flushTool();
      flushThought();
      flushProse();
      const glyphRun = firstNonEmptyRun(row, text);
      activeTool = {
        id: nextId("tool"),
        turnId: ensureTurn(),
        glyph: toolMatch[1],
        glyphFg: glyphRun?.fg || null,
        toolName: toolMatch[2],
        argText: toolMatch[3] || "",
        outputLines: [],
      };
      i = toolWrapped.endIdx;
      continue;
    }

    // Transient spinner line left in scrollback (`Setting up environment...`, `Working...`, etc.).
    const sp = SPINNER_RE.exec(trimmed);
    if (sp) {
      if (sp[1]?.trim()) liveStatusText = sp[1].trim();
      continue;
    }

    // Tool output continuation lines (`  ⎿  ...`, `  │  ...`, or wrapped/indented continuation of tool output).
    if (activeTool) {
      if (/^\s*[⎿│]/.test(text)) {
        const outWrapped = collectWrappedText(rows, texts, i, scanEnd);
        activeTool.outputLines.push({ kind: "prefix", text: outWrapped.text.replace(/^\s*[⎿│]\s{0,2}/, "") });
        i = outWrapped.endIdx;
        continue;
      }
      if (activeTool.outputLines.length > 0 && /^ {4,}\S/.test(text)) {
        const outWrapped = collectWrappedText(rows, texts, i, scanEnd);
        activeTool.outputLines.push({ kind: "gutter", raw: outWrapped.text });
        i = outWrapped.endIdx;
        continue;
      }
      if (activeTool.outputLines.length === 0 && /^ {4,}\S/.test(text) && !isChromaCodeRow(row, text, { inCodeBlock: false })) {
        const outWrapped = collectWrappedText(rows, texts, i, scanEnd);
        activeTool.outputLines.push({ kind: "gutter", raw: outWrapped.text });
        i = outWrapped.endIdx;
        continue;
      }
      flushTool();
    }

    // Thinking / Reasoning header or dim reasoning block (including collapsed `▸ Thought Process` / `▸ Thought for Ns` + preview).
    if (THOUGHT_HEADER_RE.test(trimmed)) {
      if (thoughtLines.length > 0) flushThought();
      flushProse();
      thoughtLines.push(trimmed.replace(/^∴\s*/, ""));
      inCollapsedThoughtPreview = COLLAPSED_THOUGHT_FOR_RE.test(trimmed)
        ? "thought_for"
        : THOUGHT_PROCESS_HEADER_RE.test(trimmed)
          ? "thought_process"
          : false;
      continue;
    }
    if (
      thoughtLines.length > 0 && (
        isDimThinkingRow(row, text) ||
        (
          inCollapsedThoughtPreview === "thought_for" && (
            (/^ {2}\S/.test(text) && !/^ {2}(?:•|[-*+]\s|\d+[.)]\s|#|\|)/.test(text)) ||
            (row.wrapped && thoughtLines.length > 1)
          )
        ) ||
        (
          inCollapsedThoughtPreview === "thought_process" &&
          isMutedThoughtPreviewRow(row, text) && (
            (/^ {2}\S/.test(text) && !/^ {2}(?:•|[-*+]\s|\d+[.)]\s|#|\|)/.test(text)) ||
            (row.wrapped && thoughtLines.length > 1)
          )
        )
      )
    ) {
      flushProse();
      thoughtLines.push(trimmed.replace(/^∴\s*/, ""));
      continue;
    }
    if (thoughtLines.length > 0) {
      flushThought();
    }

    // Glamour Unicode boxed table (`┌──┬──┐` / `│ a │ b │` / `├──┼──┤` / `└──┴──┘`).
    if (TABLE_TOP_BORDER_RE.test(text)) {
      const tableRows = [];
      let k = i + 1;
      let closed = false;
      while (k < scanEnd) {
        const line = texts[k];
        if (TABLE_BOT_BORDER_RE.test(line)) {
          closed = true;
          k += 1;
          break;
        }
        if (TABLE_MID_BORDER_RE.test(line)) {
          k += 1;
          continue;
        }
        if (/^\s*[│┃].*[│┃]\s*$/.test(line)) {
          const cells = parseTableRowToGfm(rows[k], { boxed: true });
          if (cells && cells.length > 0) tableRows.push(cells);
          k += 1;
          continue;
        }
        break;
      }
      if (closed && tableRows.length >= 1) {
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
        i = k - 1;
        continue;
      }
    }

    // Glamour borderless Unicode table (`Header 1 │ Header 2` / `─────┼─────` / `val1 │ val2`).
    if (i + 1 < scanEnd && /[│┃]/.test(text) && TABLE_BORDERLESS_SEP_RE.test(texts[i + 1])) {
      const headerCells = parseTableRowToGfm(row, { boxed: false });
      if (headerCells && headerCells.length >= 2) {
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
          bodyRows.push(cells);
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
        i = k - 1;
        continue;
      }
    }

    // Indented syntax-highlighted code block inside assistant message.
    if (isChromaCodeRow(row, text, { inCodeBlock: false })) {
      const wrapped = collectWrappedText(rows, texts, i, scanEnd);
      codeLines.push(wrapped.text);
      i = wrapped.endIdx;
      continue;
    }

    // Assistant prose line (join soft-wrapped continuations first so OSC 8 links / bold spans never duplicate across wraps,
    // and unwrap agy Glamour hard-wrapped plain-prose continuations into flowing paragraphs).
    const mergedProse = mergeWrappedRows(rows, texts, i, scanEnd);
    const mdLine = styledRowToMarkdown(mergedProse.row, mergedProse.plain);
    const plainTrim = mergedProse.plain.trim();
    const isTwoSpacePlain = /^ {2}\S/.test(mergedProse.plain) && !isMarkdownBlockStart(mdLine) && !/^\*\*[^*]+\*\*:?$/.test(mdLine.trim());
    const canJoinToPrev =
      isTwoSpacePlain &&
      lastProseMeta &&
      lastProseMeta.isPlain &&
      proseLines.length > 0 &&
      (lastProseMeta.plainLen >= 55 || (lastProseMeta.plainLen >= 35 && !lastProseMeta.endsTerminal));
    if (canJoinToPrev) {
      proseLines[proseLines.length - 1] = `${proseLines[proseLines.length - 1].trimEnd()} ${mdLine.trimStart()}`;
      lastProseMeta = {
        isPlain: true,
        plainLen: plainTrim.length,
        endsTerminal: /[.!?:;。！？：；]$/.test(plainTrim),
      };
    } else {
      proseLines.push(mdLine);
      lastProseMeta = isTwoSpacePlain
        ? {
            isPlain: true,
            plainLen: plainTrim.length,
            endsTerminal: /[.!?:;。！？：；]$/.test(plainTrim),
          }
        : null;
    }
    i = mergedProse.endIdx;
  }

  flushTool();
  flushThought();
  flushProse();

  // 5. Reconcile optimistic user prompts (shown immediately on submit before PTY echoes them).
  //    Never resurrect an older optimistic prompt that already scrolled off past MAX_SCROLLBACK_ROWS:
  //    if any later optimistic prompt matched a parsed userMessage, all earlier ones are already confirmed.
  const confirmedOptimisticIds = [];
  if (Array.isArray(optimisticPrompts) && optimisticPrompts.length > 0) {
    const parsedUserTexts = items
      .filter((item) => item.type === "userMessage")
      .map((item) => normalizePromptText(item.content?.[0]?.text));

    const matchedFlags = new Array(optimisticPrompts.length).fill(false);
    let matchedPrefix = 0;
    for (let optIdx = 0; optIdx < optimisticPrompts.length; optIdx++) {
      const opt = optimisticPrompts[optIdx];
      const target = String(opt?.text || "").trim();
      const normTarget = normalizePromptText(target);
      if (!normTarget) continue;
      const prefix = normTarget.slice(0, 40);
      const idx = parsedUserTexts.findIndex(
        (txt, pos) => pos >= matchedPrefix && (txt === normTarget || (prefix.length >= 20 && txt.startsWith(prefix))),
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
      turnIndex += 1;
      const optTurnId = `${sessionId}:turn-${turnIndex}`;
      currentTurnId = optTurnId;
      items.push({
        id: opt.id || `${sessionId}:optimistic:${turnIndex}`,
        type: "userMessage",
        turnId: optTurnId,
        content: [{ type: "text", text: target }],
      });
      if (!attachedError && pendingStandaloneErrors.length > 0) {
        turnErrors[optTurnId] = {
          message: pendingStandaloneErrors.map((err) => err.fullMsg).join("\n"),
          category: "runtime",
        };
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

  // 7. Identify streaming item + active turn for OpenClaude's native live renderer.
  const activeTurnId = isWorking ? (currentTurnId || lastItem?.turnId || `${sessionId}:turn-1`) : null;
  const streamingItemId = isWorking && lastItem?.type === "agentMessage" ? lastItem.id : null;

  if (!liveStatusText && isWorking) {
    if (agentState === "authenticating") liveStatusText = "Signing in…";
    else if (agentState === "initializing") liveStatusText = "Connecting to Google Cloud…";
    else if (agentState === "tool_use") liveStatusText = "Running tool…";
    else if (agentState === "reviewing") liveStatusText = "Reviewing…";
    else liveStatusText = "Working…";
  }

  return {
    items,
    turnErrors,
    activeTurnId,
    streamingItemId,
    responding: isWorking,
    agentState,
    liveStatusText: isWorking ? liveStatusText : "",
    inputNotice,
    projectFallback,
    pendingPrompt,
    osc94,
    telemetry: telemetry || null,
    confirmedOptimisticIds,
  };
}

/**
 * Map agy `statusLine` JSON `context_window` payload to OpenClaude's composer `usage` object.
 */
export function telemetryToComposerUsage(telemetry) {
  const cw = telemetry?.context_window;
  if (!cw || typeof cw !== "object") return null;
  const inputTokens = Number(cw.total_input_tokens) || 0;
  const outputTokens = Number(cw.total_output_tokens) || 0;
  const contextWindow = Number(cw.context_window_size) || 0;
  const cur = cw.current_usage && typeof cw.current_usage === "object" ? cw.current_usage : null;
  const currentTokens = cur
    ? (Number(cur.input_tokens) || 0) + (Number(cur.cache_creation_input_tokens) || 0) + (Number(cur.cache_read_input_tokens) || 0)
    : inputTokens + outputTokens;
  if (!contextWindow && !currentTokens) return null;
  return {
    total: {
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
    },
    last: {
      inputTokens: currentTokens,
      outputTokens: Number(cur?.output_tokens) || outputTokens,
      totalTokens: currentTokens,
    },
    modelContextWindow: contextWindow || 1048576,
    usedPercentage: Number.isFinite(cw.used_percentage) ? cw.used_percentage : null,
  };
}
