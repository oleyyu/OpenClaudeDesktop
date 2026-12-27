// claude-6.28899.6-1to1-20261130 chat-14 (FIDELITY POLICY 3, ported with citation): the two shape tests the 6.28899.6
// code block (shared-5-psTP1UDv.js#Ty) runs on a fence's normalised text, and the line rendering its highlighter
// (shared-5#Pv) uses for a block whose lines keep their own direction. cds-core stays on 4.16336.0, so the chat-markdown-v4
// cut keeps its 4.16 code block (shared-11#Jg) and links these from here (scripts/extract-chat-markdown.mjs portImports).
// Every declaration below reproduces the 6.28899.6 declaration named beside it; only the minified locals are spelled out.
// Nothing here imports official code; the generator checks the cited declarations still carry the cited text.

// shared-0-D23kmOCB.js#Wz (exported as yr): a right-to-left script letter.
const RTL_LETTER = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u;
// shared-0-D23kmOCB.js#rp (exported as Zd): a lazily built value.
function lazy(make) {
  let value, made = false;
  return () => ((made ||= ((value = make()), true)), value);
}
// shared-107-D8fgcL1q.js#Ko / #qo (vT): text that already sets its own direction (an RTL letter or a bidi control).
const bidiControl = lazy(() => RegExp('\\p{Bidi_Control}', 'u'));
const directionIsSet = (text) => RTL_LETTER.test(text) || bidiControl().test(text);

// ---- shared-5-psTP1UDv.js#kp: a no-language fence that reads as a table (box drawing, pipes, aligned columns) ----
const TABLE_RULE = /[\u2502\u2503\u2506\u2507\u250A\u250B\u250C-\u254B\u254E\u254F\u2551-\u2570]|^\s*\||[+|][-=]{2}|[-=]{2}[+|]|[^\s:] {3,}\S/; // #Sp
const LIST_MARK = /^\s*(?:[-*\u2022]|\d+[.)]) +/; // #Cp
const CELL_GAP = / {3,}|[|\u2502]/; // #wp
const CJK_LABEL_GAP = /[\u3040-\u9fff\uac00-\ud7af] +(?=[\u3040-\u9fff\uac00-\ud7af] ?(?:[:\uFF1A]|$))/g; // #Dp
const CJK_CHAR = /[\u3040-\u9fff\uac00-\ud7af]/g; // #Ep
const WORD_GAP = /\S \S/; // #Tp
// #Op: prose wider than `width` columns (a CJK character counts as two).
function isProse(width, cell) {
  const text = cell.replace(CJK_CHAR, ' x');
  return text.length > width && WORD_GAP.test(text);
}
// #kp / web-live-482626c0a9 shared-970-C4hVEa2B.js#ba: a no-language (or column-layout language) fence that reads as a table.
const HAS_ALNUM = /[\p{L}\d]/u; // web-live-482626c0a9 shared-970-C4hVEa2B.js#ba (i0)
export function codeReadsAsTable(text) {
  let rows = 0, wideBox = false, prose = 0;
  for (const [index, line] of text.slice(0, 4e3).split('\n').entries()) {
    if (index === 8 && rows < 2) return false;
    const isTableRow = TABLE_RULE.test(line.replace(LIST_MARK, '').replace(CJK_LABEL_GAP, ''));
    const widthLimit = wideBox && !isTableRow ? 100 : 80;
    const cells = line.split(CELL_GAP);
    if (cells.some((cell) => isProse(widthLimit, cell))) return false;
    if (isTableRow) {
      rows += 1;
      wideBox ||= line.trimEnd().length >= 75 && HAS_ALNUM.test(line) && !cells.some((cell) => isProse(40, cell));
    } else if (isProse(40, line) && ((prose += 1), prose > Math.max(rows, 2))) return false;
  }
  return rows >= 2;
}

// ---- shared-5-psTP1UDv.js#xp: a plain-text fence of right-to-left prose, drawn with each line in its own direction ----
const RTL_RUN = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC][ \t]+[0-9A-Za-z\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/; // #rp
const BREAK = /(\s-\s|[!#-&(-,./:-@[-^`{-~]+)/; // #ep
const ENDS_WITH_BREAK = /[\s!-/:-@[-^`{-~]$/; // #tp
const STARTS_WITH_BREAK = /^[\s!-/:-@[-^`{-~]/; // #np
const OPENING_QUOTE = /^[$@]{0,2}(["'`])/; // #ip
const IDENTIFIER = /^\w+$/; // #op
const OPENING_BRACE = /^[$#]?\{+$/; // #ap
const EXPLICIT_ISOLATE = /[\u202A-\u202E\u2066-\u2069]/; // #fp
const CODE_SHAPE = new RegExp([ // #pp
  '\\w\\s*=|=\\s*[\\w"\']',
  '[^\\s\\u0590-\\u08FF]\\s+(?:#\\s(?!\\d)|\\/\\/)',
  '(?:^\\s*|[{,]\\s*)["\'][^"\'\\n]*["\']\\s*:',
  '[A-Za-z_]\\(',
  '\\d_\\d',
].join('|'));
const NUMBER_THEN_RTL = /\d[ \t]+[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/; // #hp
const LITERAL = new RegExp([ // #mp
  '(?<![\\d\\u0590-\\u08FF])"(?:[^"\\\\]|\\\\.?|""|(?<=[\\u0590-\\u05FF])"(?=[\\u0590-\\u05FF]))*(?:"|$)',
  '(?<![\\d\\u0590-\\u08FF])`(?:[^`\\\\]|\\\\.?)*(?:`|$)',
  '(?:(?<![\\w\\u0590-\\u08FF])|(?<=\\b[bfru]{1,2}))\'(?:[^\'\\\\]|\\\\.?|\'\'|(?<=[\\u0590-\\u05FF])\'(?=[\\u0590-\\u05FF]))*(?:\'|$)',
  '(?<=^|\\s)(?:#\\s|\\/\\/).*',
  '<\\/?[A-Za-z][^<>]*>',
  '=+',
].join('|'), 'g');
const startsWithRtlLetter = lazy(() => RegExp(`^\\P{L}*(?=\\p{L})${RTL_LETTER.source}`, 'u')); // #yp
const hasRtlLetter = lazy(() => RegExp(`(?=${RTL_LETTER.source})\\p{L}`, 'u')); // #dp
const SHELL_LIKE = /[{}<>=;$\\|`&\t\u2500-\u257F]|:\/\/|\S {3,}\S/; // #bp

// #cp: the last token index that ends with each quote character.
function quoteEnds(tokens) {
  const ends = new Map();
  for (const [index, { content }] of tokens.entries()) {
    const last = content[content.length - 1];
    (last === '"' || last === "'" || last === '`') && ends.set(last, index);
  }
  return ends;
}
// #sp: the quote a string token opens or keeps open.
function openQuote(open, text, ends, index) {
  if (open !== void 0) return text.endsWith(open) && !text.endsWith(`\\${open}`) ? void 0 : open;
  const match = OPENING_QUOTE.exec(text);
  if (match !== null && !(text.length > match[0].length && text.endsWith(match[1])))
    return (ends.get(match[1]) ?? -1) > index ? match[1] : void 0;
}
// #lp: the token a `name {` … `}` group of one colour runs to.
function braceGroupEnd(tokens, index) {
  if (IDENTIFIER.test(tokens[index].content) || !OPENING_BRACE.test(tokens[index + 1]?.content ?? '')) return index;
  let at = index + 2;
  const stop = Math.min(tokens.length, index + 16);
  for (; at < stop && !tokens[at].content.startsWith('}');) at++;
  const closes = tokens[at]?.content.startsWith('}'), colour = tokens[at + 1]?.color;
  return closes && colour !== void 0 && colour === tokens[index].color ? at + 1 : index;
}
// #up: tokens split into runs that keep one direction.
function directionRuns(tokens, isPlain) {
  const runs = [];
  let previous = '', open, held = -1;
  const ends = quoteEnds(tokens);
  for (const [index, token] of tokens.entries()) {
    const plain = isPlain(token),
      tagged = tokens[index - 1]?.content.endsWith('>') && tokens[index + 1]?.content.startsWith('<'),
      parts = plain && !tagged && !RTL_RUN.test(token.content) ? token.content.split(BREAK) : [token.content];
    for (const text of parts)
      text !== '' && ((open !== void 0 || index <= held || (previous !== '' && !ENDS_WITH_BREAK.test(previous) && !STARTS_WITH_BREAK.test(text))
        ? runs[runs.length - 1].push({ token, text })
        : runs.push([{ token, text }])),
      plain || (open = openQuote(open, text, ends, index)),
      (previous = text));
    !plain && index >= held && (held = braceGroupEnd(tokens, index));
  }
  return runs;
}
// #gp: a line cut into plain text and literals (strings, comments, tags, `=`).
function literalPieces(line) {
  const pieces = [];
  let at = 0;
  for (const { 0: literal, index } of line.matchAll(LITERAL))
    (pieces.push({ content: line.slice(at, index), plain: true }, { content: literal, plain: false }), (at = index + literal.length));
  pieces.push({ content: line.slice(at), plain: true });
  return pieces.filter(({ content }) => content !== '');
}
// #_p: the pieces of a line that mixes right-to-left prose with code, or undefined.
function mixedLinePieces(line) {
  if (line.length > 2e3 || !hasRtlLetter().test(line) || !CODE_SHAPE.test(line) || EXPLICIT_ISOLATE.test(line)) return;
  const pieces = literalPieces(line);
  return pieces.some(({ content, plain }, index) => plain && (NUMBER_THEN_RTL.test(content) || (index > 0 && RTL_RUN.test(content)))) ? void 0 : pieces;
}
// #vp: the text cut where a run that sets its own direction starts or ends.
function directionSegments(text) {
  if (!hasRtlLetter().test(text)) return [text];
  const segments = [''];
  const append = (part) => { segments[segments.length - 1] += part; };
  for (const [index, line] of text.split('\n').entries()) {
    index > 0 && append('\n');
    const pieces = segments.length > 600 ? void 0 : mixedLinePieces(line);
    if (pieces === void 0) { append(line); continue; }
    for (const run of directionRuns(pieces, ({ plain }) => plain)) {
      const part = run.map((entry) => entry.text).join('');
      directionIsSet(part) ? segments.push(part, '') : append(part);
    }
  }
  return segments;
}
// #xp / web-live-482626c0a9 shared-31-QKey9fim.js#vw & #eE: (normalised text, lower-cased language)
const PLAIN_LANGUAGES = ['', 'text', 'txt', 'plaintext', 'plain'];
const INLINE_HASH_COMMENT = lazy(() => RegExp('\\S[ )]{1,2}#(?:[\\u0640\\u115F\\u1160\\u3164\\uFFA0]|(?![\\p{L}\\p{N}]))', 'u')); // web-live-482626c0a9 shared-31-QKey9fim.js#eE
export function codeLinesInOwnDirection(text, language) {
  if (!PLAIN_LANGUAGES.includes(language) || text.length > 2e4 || text.trim() === '' || SHELL_LIKE.test(text) || INLINE_HASH_COMMENT().test(text)) return false;
  const lines = text.split('\n'), last = lines.at(-1) ?? '';
  return lines.slice(0, /\p{L}/u.test(last) ? void 0 : -1).every((line) => line.trim() === '' || startsWithRtlLetter().test(line))
    && startsWithRtlLetter().test(text.trimStart())
    && directionSegments(text).length === 1;
}

// web-live-482626c0a9 shared-31-QKey9fim.js#Rb: plain-text/diagram languages that preserve column layout when table-shaped.
const COLUMN_LAYOUT_LANGUAGES = new Set(['text', 'txt', 'plaintext', 'plain', 'ascii', 'diagram', 'tree', 'output']);
export function isColumnLayoutLanguage(language) {
  return COLUMN_LAYOUT_LANGUAGES.has(language);
}

// web-live-482626c0a9 shared-55-BXxG1-aZ.js#hp (called from shared-26-HtpI0ov4.js#wg onFocus):
// temporarily labels a focused horizontal-scroll code container for assistive tech until blur.
export function announceSidewaysScroll(element, label) {
  if (!element || element.hasAttribute('role')) return;
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', label);
  element.addEventListener('blur', () => {
    element.removeAttribute('role');
    element.removeAttribute('aria-label');
  }, { once: true });
}

// shared-5-psTP1UDv.js#lv / #Dv / #Ov: with linesInOwnDirection the highlighter draws each line (its newline kept) as
// `span[dir=auto].block.text-start[data-code-line-group]`, unhighlighted.
export const CODE_LINE_GROUP = { 'data-code-line-group': '' };
export const OWN_DIRECTION_LINE = { dir: 'auto', className: 'block text-start', ...CODE_LINE_GROUP };
export function ownDirectionLines(text) {
  return text.split(/^/m);
}

// The ported patterns by the 6.28899.6 local each reproduces (tests/chat-code-block-shape.test.mjs compares them with the
// official declarations, read statically).
export const OFFICIAL_PATTERNS = Object.freeze({
  'shared-0-D23kmOCB.js#Wz': RTL_LETTER,
  'shared-5-psTP1UDv.js#Sp': TABLE_RULE, 'shared-5-psTP1UDv.js#Cp': LIST_MARK, 'shared-5-psTP1UDv.js#wp': CELL_GAP,
  'shared-5-psTP1UDv.js#Dp': CJK_LABEL_GAP, 'shared-5-psTP1UDv.js#Ep': CJK_CHAR, 'shared-5-psTP1UDv.js#Tp': WORD_GAP,
  'shared-5-psTP1UDv.js#rp': RTL_RUN, 'shared-5-psTP1UDv.js#ep': BREAK, 'shared-5-psTP1UDv.js#tp': ENDS_WITH_BREAK,
  'shared-5-psTP1UDv.js#np': STARTS_WITH_BREAK, 'shared-5-psTP1UDv.js#ip': OPENING_QUOTE, 'shared-5-psTP1UDv.js#op': IDENTIFIER,
  'shared-5-psTP1UDv.js#ap': OPENING_BRACE, 'shared-5-psTP1UDv.js#fp': EXPLICIT_ISOLATE, 'shared-5-psTP1UDv.js#pp': CODE_SHAPE,
  'shared-5-psTP1UDv.js#hp': NUMBER_THEN_RTL, 'shared-5-psTP1UDv.js#mp': LITERAL, 'shared-5-psTP1UDv.js#bp': SHELL_LIKE,
});
