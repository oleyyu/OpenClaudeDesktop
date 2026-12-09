import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import React, { Profiler, act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { formatTokenCount } from "../src/generated/working-line/token-format.mjs";
import { formatTokenCount as formatTokenCountV4 } from "../src/generated/working-line-v4/token-format.mjs";
import { quantizeWorkingLineTokens, workingLineProps } from "../src/working-line-model.mjs";
import { transcriptStatusPresentation } from "../src/transcript-status-model.mjs";
import { elapsedTurnSeconds, subscribeTurnClock } from "../src/transcript-runtime-stats.mjs";

const appDir = path.resolve(import.meta.dirname, "..");
const srcDir = path.join(appDir, "src");

function extractNamedFunction(source, fnName) {
  const marker = `function ${fnName}(`;
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `Expected ${marker} in source`);
  let parenDepth = 0;
  let paramsClosed = false;
  let depth = 0;
  let startedBody = false;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let inLineComment = false;
  let inBlockComment = false;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];
    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }
    if (inSingle) {
      if (ch === "\\") i += 1;
      else if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === "\\") i += 1;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === "\\") i += 1;
      else if (ch === "`") inTemplate = false;
      continue;
    }
    if (ch === "/" && next === "/") {
      inLineComment = true;
      i += 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i += 1;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === "`") {
      inTemplate = true;
      continue;
    }
    if (!paramsClosed) {
      if (ch === "(") parenDepth += 1;
      else if (ch === ")") {
        parenDepth -= 1;
        if (parenDepth === 0) paramsClosed = true;
      }
      continue;
    }
    if (ch === "{") {
      depth += 1;
      startedBody = true;
    } else if (ch === "}") {
      depth -= 1;
      if (startedBody && depth === 0) {
        return source.slice(start, i + 1);
      }
    }
  }
  throw new Error(`Unterminated function ${fnName}`);
}

function createMiniDom({ visibilityState = "visible", focused = true } = {}) {
  let currentVisibility = visibilityState;
  let currentFocused = focused;
  const docListeners = new Map();
  const winListeners = new Map();

  function makeNode(tagName, ownerDocument, namespaceURI = "http://www.w3.org/1999/xhtml") {
    const attributes = new Map();
    const node = {
      nodeType: 1,
      tagName: String(tagName).toUpperCase(),
      namespaceURI,
      ownerDocument,
      parentNode: null,
      childNodes: [],
      dataset: {},
      style: {
        setProperty(k, v) {
          this[k] = v;
        },
        removeProperty(k) {
          delete this[k];
        },
      },
      get firstChild() {
        return this.childNodes[0] ?? null;
      },
      get nextSibling() {
        if (!this.parentNode) return null;
        const idx = this.parentNode.childNodes.indexOf(this);
        return idx >= 0 ? this.parentNode.childNodes[idx + 1] ?? null : null;
      },
      setAttribute(name, value) {
        attributes.set(name, String(value));
      },
      getAttribute(name) {
        return attributes.has(name) ? attributes.get(name) : null;
      },
      hasAttribute(name) {
        return attributes.has(name);
      },
      removeAttribute(name) {
        attributes.delete(name);
      },
      toggleAttribute(name, force) {
        const shouldSet = force === undefined ? !attributes.has(name) : Boolean(force);
        if (shouldSet) attributes.set(name, "");
        else attributes.delete(name);
        return shouldSet;
      },
      appendChild(child) {
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = this;
        this.childNodes.push(child);
        return child;
      },
      insertBefore(child, beforeNode) {
        if (!beforeNode) return this.appendChild(child);
        if (child.parentNode) child.parentNode.removeChild(child);
        const idx = this.childNodes.indexOf(beforeNode);
        child.parentNode = this;
        if (idx === -1) this.childNodes.push(child);
        else this.childNodes.splice(idx, 0, child);
        return child;
      },
      removeChild(child) {
        const idx = this.childNodes.indexOf(child);
        if (idx !== -1) this.childNodes.splice(idx, 1);
        child.parentNode = null;
        return child;
      },
      querySelectorAll(attrMatch) {
        const out = [];
        const visit = (el) => {
          if (el?.nodeType !== 1) return;
          if (attrMatch === ".swf-cell" && String(el.className || el.getAttribute("class") || "").split(/\s+/).includes("swf-cell")) {
            out.push(el);
          }
          for (const c of el.childNodes) visit(c);
        };
        visit(this);
        return out;
      },
      addEventListener() {},
      removeEventListener() {},
      get textContent() {
        return this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent || "")).join("");
      },
      set textContent(val) {
        const str = val == null ? "" : String(val);
        this.childNodes = str === "" ? [] : [{ nodeType: 3, nodeValue: str, parentNode: this, ownerDocument }];
      },
    };
    return node;
  }

  const windowObj = {
    event: undefined,
    HTMLIFrameElement: class {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    emit(type) {
      for (const fn of [...(winListeners.get(type) ?? [])]) fn();
    },
  };

  const documentObj = {
    defaultView: windowObj,
    cookie: "",
    get visibilityState() {
      return currentVisibility;
    },
    set visibilityState(next) {
      currentVisibility = next;
    },
    hasFocus: () => currentFocused,
    setFocused(next) {
      currentFocused = next;
    },
    documentElement: null,
    head: { appendChild() {} },
    body: null,
    createElement(tag) {
      if (tag === "link") {
        const el = makeNode(tag, documentObj);
        el.relList = { supports: () => false };
        return el;
      }
      return makeNode(tag, documentObj);
    },
    createElementNS(ns, tag) {
      return makeNode(tag, documentObj, ns);
    },
    createTextNode(text) {
      return {
        nodeType: 3,
        nodeValue: String(text),
        ownerDocument: documentObj,
        parentNode: null,
        get textContent() {
          return this.nodeValue;
        },
      };
    },
    querySelector: () => null,
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    emit(type) {
      for (const fn of [...(docListeners.get(type) ?? [])]) fn();
    },
  };
  documentObj.documentElement = makeNode("html", documentObj);
  documentObj.documentElement.classList = { add() {}, remove() {}, contains: () => false };
  documentObj.body = makeNode("body", documentObj);

  return { window: windowObj, document: documentObj, makeNode };
}

let viteServer;
let WorkflowMod;
let TranscriptStatusMod;
let BackgroundTasksMod;

before(async () => {
  const bootDom = createMiniDom();
  globalThis.document ??= bootDom.document;
  viteServer = await createServer({
    configFile: false,
    root: appDir,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: "custom",
    logLevel: "error",
  });
  WorkflowMod = await viteServer.ssrLoadModule("/src/source-workflow.jsx");
  TranscriptStatusMod = await viteServer.ssrLoadModule("/src/source-transcript-status.jsx");
  BackgroundTasksMod = await viteServer.ssrLoadModule("/src/source-background-tasks.jsx");
});

after(async () => {
  await viteServer?.close();
});

test("(a) GPU-composited .source-shimmer CSS, CdsShimmer inline-block path, and data-motion-rest pause rules", () => {
  const sessionCss = fs.readFileSync(path.join(srcDir, "source-session.css"), "utf8");
  // Fallback .source-shimmer rules remain intact.
  assert.match(sessionCss, /\.source-shimmer\s*\{[\s\S]*?animation:\s*cds-shimmer-text-shine\s+3s\s+linear\s+infinite;/);
  // Composited @supports override eliminates main-thread background-position text rasterization.
  assert.match(sessionCss, /@supports\s*\(\(-webkit-mask-clip:\s*text\)\s+and\s+\(-webkit-app-region:\s*drag\)\)/);
  assert.match(sessionCss, /-webkit-mask-image:\s*linear-gradient\(#000\s+0\s+0\)/);
  assert.match(sessionCss, /-webkit-mask-clip:\s*text/);
  assert.match(sessionCss, /\.source-shimmer::after\s*\{[\s\S]*?inset:\s*0\s+-300%\s+0\s+0;[\s\S]*?will-change:\s*transform;[\s\S]*?animation:\s*cds-shimmer-text-band\s+3s\s+linear\s+infinite;/);
  assert.match(sessionCss, /@keyframes\s+cds-shimmer-text-band\s*\{[\s\S]*?translate3d\(-75%,\s*0,\s*0\)[\s\S]*?translate3d\(0,\s*0,\s*0\)/);
  // Motion-rest & reduced-motion rules restore static text fill and disable the ::after band.
  assert.match(sessionCss, /html\[data-motion-rest\]\s+\.source-shimmer[\s\S]*?-webkit-text-fill-color:\s*currentColor/);
  assert.match(sessionCss, /html\[data-motion-rest\]\s+\.source-shimmer::after[\s\S]*?display:\s*none/);
  assert.match(sessionCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.source-shimmer::after[\s\S]*?display:\s*none/);

  // SessionRailComputerUse passes className="inline-block" to CdsShimmer so it hits the composited path.
  const computerUseJsx = fs.readFileSync(path.join(srcDir, "source-session-rail-computer-use.jsx"), "utf8");
  assert.match(computerUseJsx, /<CdsShimmer\s+className="inline-block">\{title\}<\/CdsShimmer>/);

  // style.css keeps html[data-window-hidden] and pauses continuous spinners/skeletons/pulses under html[data-motion-rest].
  const styleCss = fs.readFileSync(path.join(srcDir, "style.css"), "utf8");
  assert.match(styleCss, /html\[data-window-hidden\]\s*\*/);
  for (const selector of [
    "html[data-motion-rest] .st-title-skeleton",
    'html[data-motion-rest] [data-cds="Spinner"] > span:last-child',
    'html[data-motion-rest] [class*="animate-[spin_"]',
    'html[data-motion-rest] [data-cds="Pulse"]',
  ]) {
    assert.ok(styleCss.includes(selector), `Missing ${selector} in style.css`);
  }

  // source-workflow.css pauses workflow grid pulse animations under html[data-motion-rest].
  const workflowCss = fs.readFileSync(path.join(srcDir, "source-workflow.css"), "utf8");
  for (const selector of [
    "html[data-motion-rest] .swf-cell",
    "html[data-motion-rest] .epitaxy-agent-cell--running",
    "html[data-motion-rest] .epitaxy-agent-cell--ghost",
  ]) {
    assert.ok(workflowCss.includes(selector), `Missing ${selector} in source-workflow.css`);
  }

  // Respect global CSS / attribute locks (r4a-global & files-changes-current).
  for (const cssFile of ["style.css", "source-session.css", "source-workflow.css"]) {
    const raw = fs.readFileSync(path.join(srcDir, cssFile), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(raw, /\.text-muted-as-secondary\b|\.text-footnote\s*[,{]|\[data-cds=["']?ShimmerText/);
    assert.doesNotMatch(raw, /data-window-active|--cds-menu-gutter\s*:|--control-ink\s*:|--frame-row-h\s*:|radius-4xl|rounded-4xl/);
  }
});

test("(b) workingLineProps token quantization matches formatTokenCount 1:1 at every boundary and collapses intra-bucket deltas", () => {
  const runningView = transcriptStatusPresentation({ sessionKey: "s1", ready: true, connected: true, running: true });

  // Under 1,000 tokens: exact integer pass-through.
  assert.equal(workingLineProps(runningView, { elapsed: 5, outputTokens: 0 }).tokens, 0);
  for (const exact of [1, 2, 21, 500, 999]) {
    const props = workingLineProps(runningView, { elapsed: 5, outputTokens: exact });
    assert.equal(props.tokens, exact);
    assert.equal(formatTokenCount(props.tokens), String(exact));
  }

  // Sweep key IEEE-754 toFixed(1) boundaries across k / M / B ranges (including 35,850 where 35850/1e3 is < 35.85 in binary64).
  const ranges = [
    [995, 2500],
    [35_700, 36_000],
    [99_900, 100_200],
    [999_900, 1_000_200],
  ];
  for (const [start, end] of ranges) {
    for (let raw = start; raw <= end; raw += 1) {
      const q = quantizeWorkingLineTokens(raw);
      assert.equal(formatTokenCount(q), formatTokenCount(raw), `working-line mismatch at ${raw} -> ${q}`);
      assert.equal(formatTokenCountV4(q), formatTokenCountV4(raw), `working-line-v4 mismatch at ${raw} -> ${q}`);
    }
  }
  for (const base of [1_049_999, 1_050_000, 35_850_000, 999_949_999, 999_950_000, 1_000_000_000, 1_050_000_000, 35_850_000_000]) {
    for (let d = -250; d <= 250; d += 1) {
      const raw = base + d;
      const q = quantizeWorkingLineTokens(raw);
      assert.equal(formatTokenCount(q), formatTokenCount(raw), `large boundary mismatch at ${raw} -> ${q}`);
      assert.equal(formatTokenCountV4(q), formatTokenCountV4(raw), `large boundary v4 mismatch at ${raw} -> ${q}`);
    }
  }

  // Intra-bucket deltas collapse to the exact same quantized integer so useCountTween sees t === e (no 400ms rAF loop).
  const bucket11k = new Set();
  for (let raw = 1050; raw <= 1149; raw += 1) {
    bucket11k.add(workingLineProps(runningView, { elapsed: 10, outputTokens: raw }).tokens);
  }
  assert.equal(bucket11k.size, 1);
  assert.equal(formatTokenCount([...bucket11k][0]), "1.1k");

  const bucket11M = new Set();
  for (let raw = 1_050_000; raw < 1_150_000; raw += 4321) {
    bucket11M.add(workingLineProps(runningView, { elapsed: 10, outputTokens: raw }).tokens);
  }
  assert.equal(bucket11M.size, 1);
  assert.equal(formatTokenCount([...bucket11M][0]), "1.1M");
});

test("(c) subscribeTurnClock suspends timers while hidden, catches up on visibilitychange, and SourceTranscriptStatus prunes hidden/chat clocks", () => {
  let nowMs = 10_250;
  let nextTimerId = 1;
  const timers = new Map();
  const docListeners = new Map();
  const mockDoc = {
    visibilityState: "visible",
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    emit(type) {
      for (const fn of [...(docListeners.get(type) ?? [])]) fn();
    },
  };
  const mockHost = {
    Date: { now: () => nowMs },
    document: mockDoc,
    setTimeout(fn, delay) {
      const id = nextTimerId++;
      timers.set(id, { fn, delay });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
  };

  let notifications = 0;
  const startedAtSec = 10; // turn started at 10,000ms
  const unsub = subscribeTurnClock(startedAtSec, () => {
    notifications += 1;
  }, mockHost);

  // Initial arm aligns to the next second boundary (750ms remaining).
  assert.equal(timers.size, 1);
  const [firstId, firstTimer] = [...timers.entries()][0];
  assert.equal(firstTimer.delay, 750);

  // Visible tick notifies and re-arms for 1000ms.
  nowMs = 11_000;
  timers.delete(firstId);
  firstTimer.fn();
  assert.equal(notifications, 1);
  assert.equal(timers.size, 1);

  // Hiding via visibilitychange clears the active timeout and suspends re-arming.
  mockDoc.visibilityState = "hidden";
  mockDoc.emit("visibilitychange");
  assert.equal(timers.size, 0);

  // Time advances 25 seconds while hidden with zero timer wakeups.
  nowMs = 36_400;
  assert.equal(notifications, 1);

  // Returning to visible catches up immediately and re-arms aligned to the next second (600ms remaining).
  mockDoc.visibilityState = "visible";
  mockDoc.emit("visibilitychange");
  assert.equal(notifications, 2);
  assert.equal(elapsedTurnSeconds(startedAtSec, nowMs), 26);
  assert.equal(timers.size, 1);
  const [resumedId, resumedTimer] = [...timers.entries()][0];
  assert.equal(resumedTimer.delay, 600);

  // Also test timer callback firing after visibilityState became hidden before visibilitychange ran.
  mockDoc.visibilityState = "hidden";
  nowMs = 37_000;
  timers.delete(resumedId);
  resumedTimer.fn();
  assert.equal(notifications, 2, "hidden timer fire does not notify");
  assert.equal(timers.size, 0, "hidden timer fire does not re-arm");

  unsub();
  assert.equal(timers.size, 0);
  assert.equal(docListeners.get("visibilitychange")?.size ?? 0, 0);

  // Verify SourceTranscriptStatus preserves working-line lock and prunes clockStartedAt on chatFooterActive || quietHeld.
  const statusSource = fs.readFileSync(path.join(srcDir, "source-transcript-status.jsx"), "utf8");
  assert.ok(statusSource.includes("const markHeld = useTurnMarkHeld();\n  const line = workingLineProps("));
  assert.match(statusSource, /const clockStartedAt = chatFooterActive \|\| quietHeld \? null : startedAt;/);
  assert.equal(typeof TranscriptStatusMod.SourceTranscriptStatus, "function");
});

test("(d1) installMotionRestController syncs data-motion-rest / data-window-hidden and idempotently pauses/resumes only WAAPI sprite strips", () => {
  const mainJsx = fs.readFileSync(path.join(srcDir, "main.jsx"), "utf8");
  // Verify App active-work optimizations in main.jsx.
  assert.match(mainJsx, /if \(PANE_WINDOW \|\| mode === "chat" \|\| !current \|\| !workdir\) return undefined;/);
  assert.match(mainJsx, /const GIT_STATUS_BLURRED_RESPONDING_INTERVAL = 30000;/);
  assert.match(mainJsx, /const delay=typeof document!=='undefined'&&document\.visibilityState==='hidden'\?6000:2000;/);
  assert.match(mainJsx, /isFocused:\s*\(\)\s*=>\s*typeof globalThis\.document === "undefined"/);
  assert.match(mainJsx, /const taskEventsByTurn=useMemo\(/);
  assert.match(mainJsx, /const toolRuns = useMemo\(/);
  assert.match(mainJsx, /const shownRows = useMemo\(/);

  const fnCode = extractNamedFunction(mainJsx, "installMotionRestController");
  const installMotionRestController = vm.runInNewContext(`(${fnCode})`);

  const createdAnimations = [];
  class MockElement {
    constructor({ attrs = {}, insideWorkingMark = false, isConnected = true } = {}) {
      this._attrs = new Map(Object.entries(attrs));
      this._insideWorkingMark = insideWorkingMark;
      this.isConnected = isConnected;
    }
    hasAttribute(name) {
      return this._attrs.has(name);
    }
    closest(selector) {
      if (selector === '[data-cds="WorkingMark"]' && this._insideWorkingMark) return this;
      return null;
    }
    animate() {
      const anim = {
        playState: "running",
        pauseCalls: 0,
        playCalls: 0,
        effect: { target: this },
        pause() {
          this.playState = "paused";
          this.pauseCalls += 1;
        },
        play() {
          this.playState = "running";
          this.playCalls += 1;
        },
      };
      createdAnimations.push(anim);
      return anim;
    }
  }

  const { window: mockWin, document: mockDoc } = createMiniDom({ visibilityState: "visible", focused: true });
  mockDoc.getAnimations = () => createdAnimations.filter((a) => a.playState !== "finished");

  const sparkEl = new MockElement({ attrs: { "data-cds-spark-strip": "" } });
  const clayEl = new MockElement({ insideWorkingMark: true });
  const dialogEl = new MockElement();

  const existingSparkAnim = sparkEl.animate();
  const existingDialogAnim = dialogEl.animate();

  // Install twice to verify idempotency (no double-wrapping of Element.prototype.animate).
  const c1 = installMotionRestController({ window: mockWin, document: mockDoc, Element: MockElement });
  const wrappedOnce = MockElement.prototype.animate;
  const c2 = installMotionRestController({ window: mockWin, document: mockDoc, Element: MockElement });
  assert.equal(c1, c2);
  assert.equal(MockElement.prototype.animate, wrappedOnce);

  // Focused + visible: neither attribute is set and animations continue running.
  assert.equal(mockDoc.documentElement.hasAttribute("data-window-hidden"), false);
  assert.equal(mockDoc.documentElement.hasAttribute("data-motion-rest"), false);
  assert.equal(existingSparkAnim.playState, "running");

  // Blur while still visible: data-motion-rest turns on, data-window-hidden stays off, only sprite strip pauses.
  mockDoc.setFocused(false);
  mockWin.emit("blur");
  assert.equal(mockDoc.documentElement.hasAttribute("data-window-hidden"), false);
  assert.equal(mockDoc.documentElement.hasAttribute("data-motion-rest"), true);
  assert.equal(existingSparkAnim.playState, "paused");
  assert.equal(existingSparkAnim.pauseCalls, 1);
  assert.equal(existingDialogAnim.playState, "running");
  assert.equal(existingDialogAnim.pauseCalls, 0);

  // Newly mounted WorkingMark sprite created while resting immediately pauses via wrapped Element.prototype.animate.
  const newClayAnim = clayEl.animate();
  const newNonSpriteAnim = dialogEl.animate();
  assert.equal(newClayAnim.playState, "paused");
  assert.equal(newClayAnim.pauseCalls, 1);
  assert.equal(newNonSpriteAnim.playState, "running");

  // Unmount sparkEl while blurred; when focus returns, only connected clayEl resumes!
  sparkEl.isConnected = false;
  mockDoc.setFocused(true);
  mockWin.emit("focus");
  assert.equal(mockDoc.documentElement.hasAttribute("data-motion-rest"), false);
  assert.equal(existingSparkAnim.playCalls, 0, "disconnected sprite must not play()");
  assert.equal(newClayAnim.playCalls, 1, "connected sprite resumes on focus");
  assert.equal(newClayAnim.playState, "running");

  // Hiding sets both data-window-hidden and data-motion-rest even if hasFocus() reports true.
  mockDoc.visibilityState = "hidden";
  mockDoc.emit("visibilitychange");
  assert.equal(mockDoc.documentElement.hasAttribute("data-window-hidden"), true);
  assert.equal(mockDoc.documentElement.hasAttribute("data-motion-rest"), true);
  assert.equal(newClayAnim.playState, "paused");
});

test("(d2) WorkflowRow wraps Cells in React.memo, isolates 1Hz WorkflowDuration ticks (paused while hidden), and schedules a single 90,001ms stall timeout", async () => {
  const { Cells, WorkflowDuration, WorkflowRow, WORKFLOW_STALL_MS, nextWorkflowStallDelayMs } = WorkflowMod;
  assert.equal(WORKFLOW_STALL_MS, 90001);
  assert.equal(Cells.$$typeof, Symbol.for("react.memo"));

  const prevAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevDateNow = Date.now;
  const prevSetInterval = globalThis.setInterval;
  const prevClearInterval = globalThis.clearInterval;
  const prevSetTimeout = globalThis.setTimeout;
  const prevClearTimeout = globalThis.clearTimeout;

  let nowMs = 1_000_000;
  let nextId = 1;
  const intervals = new Map();
  const timeouts = new Map();
  const dom = createMiniDom({ visibilityState: "visible", focused: true });

  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.window = dom.window;
  globalThis.document = dom.document;
  Date.now = () => nowMs;
  globalThis.setInterval = (fn, ms) => {
    const id = nextId++;
    intervals.set(id, { fn, ms });
    return id;
  };
  globalThis.clearInterval = (id) => {
    intervals.delete(id);
  };
  globalThis.setTimeout = (fn, ms) => {
    const id = nextId++;
    timeouts.set(id, { fn, ms });
    return id;
  };
  globalThis.clearTimeout = (id) => {
    timeouts.delete(id);
  };

  try {
    let workflowProgressReads = 0;
    const progressEntries = [
      { type: "workflow_phase", phase: "Audit" },
      { type: "workflow_agent", agentId: "a1", phase: "Audit", label: "Agent 1", state: "progress", lastProgressAt: nowMs },
      { type: "workflow_agent", agentId: "a2", phase: "Audit", label: "Agent 2", state: "done", lastProgressAt: nowMs },
    ];
    const run = {
      id: "wf-1",
      status: "running",
      title: "Parallel Audit",
      startedAt: nowMs - 5_000,
      get workflowProgress() {
        workflowProgressReads += 1;
        return progressEntries;
      },
    };

    // SSR markup check: compact running row keeps .source-shimmer title, duration, and 2 cells + ghost cell.
    const initialHtml = renderToStaticMarkup(React.createElement(WorkflowRow, { run, onOpen() {} }));
    assert.match(initialHtml, /swf-title source-shimmer">Parallel Audit<\/span>/);
    assert.match(initialHtml, /data-cell="0" data-state="running"/);
    assert.match(initialHtml, /data-cell="1" data-state="done"/);
    assert.match(initialHtml, /data-cell="ghost" data-state="ghost"/);

    // Client mount with React.Profiler to verify 1Hz ticks only re-render WorkflowDuration, never WorkflowRow / Cells!
    const container = dom.makeNode("div", dom.document);
    dom.document.body.appendChild(container);
    const root = createRoot(container);
    let treeCommits = 0;

    await act(async () => {
      root.render(
        React.createElement(
          Profiler,
          {
            id: "wf-row",
            onRender() {
              treeCommits += 1;
            },
          },
          React.createElement(WorkflowRow, { run, onOpen() {} }),
        ),
      );
    });

    assert.ok(treeCommits >= 1);
    // Exactly one 1000ms interval (from WorkflowDuration) and one ~90,001ms stall timeout (from WorkflowRow).
    const oneSecIntervals = [...intervals.values()].filter((entry) => entry.ms === 1000);
    assert.equal(oneSecIntervals.length, 1, "only WorkflowDuration owns a 1s interval");
    const stallTimeouts = [...timeouts.entries()].filter(([, entry]) => entry.ms >= 90_000);
    assert.equal(stallTimeouts.length, 1, "WorkflowRow schedules a single stall setTimeout");
    assert.equal(stallTimeouts[0][1].ms, 90_001);
    assert.equal(nextWorkflowStallDelayMs({ id: "wf-done", status: "completed" }, [], nowMs), null);

    // Advance 3 seconds while visible: WorkflowDuration updates text from 5s -> 8s without re-running WorkflowRow or Cells!
    const readsBeforeTicks = workflowProgressReads;
    const cellNodesBefore = container.querySelectorAll(".swf-cell");
    assert.equal(cellNodesBefore.length, 3);
    for (let step = 1; step <= 3; step += 1) {
      nowMs = 1_000_000 + step * 1_000;
      await act(async () => {
        oneSecIntervals[0].fn();
      });
    }
    assert.match(container.textContent, /8s/);
    assert.equal(workflowProgressReads, readsBeforeTicks, "WorkflowRow and memoized Cells do zero work on 1Hz duration ticks");
    const cellNodesAfter = container.querySelectorAll(".swf-cell");
    assert.equal(cellNodesAfter[0], cellNodesBefore[0], "Cells DOM nodes remain untouched across 1Hz duration ticks");
    assert.equal(cellNodesAfter[0].getAttribute("data-state"), "running");

    // While hidden, 1Hz WorkflowDuration ticks skip state updates completely, then catch up on visibilitychange!
    const commitsBeforeHide = treeCommits;
    dom.document.visibilityState = "hidden";
    nowMs = 1_020_000; // 25s elapsed
    await act(async () => {
      oneSecIntervals[0].fn();
    });
    assert.equal(treeCommits, commitsBeforeHide, "zero React commits while document is hidden");
    assert.match(container.textContent, /8s/);

    dom.document.visibilityState = "visible";
    await act(async () => {
      dom.document.emit("visibilitychange");
    });
    assert.match(container.textContent, /25s/, "WorkflowDuration catches up immediately when visible");

    // Firing the 90,001ms stall deadline transitions the running agent cell to data-state="stalled" and arms no new stall timer.
    const latestStall = [...timeouts.entries()].find(([, entry]) => entry.ms >= 60_000);
    assert.ok(latestStall, "re-armed stall timeout after visibilitychange");
    nowMs = 1_000_000 + 90_001;
    await act(async () => {
      timeouts.delete(latestStall[0]);
      latestStall[1].fn();
    });
    assert.equal(container.querySelectorAll(".swf-cell")[0].getAttribute("data-state"), "stalled");
    assert.equal([...timeouts.values()].filter((entry) => entry.ms >= 1000).length, 0, "no further stall timers once all agents stalled/done");

    await act(async () => {
      root.unmount();
    });
    assert.equal(intervals.size, 0);
    assert.equal(typeof WorkflowDuration, "function");

    // Verify background task timers (Elapsed, Countdown, Uptime) pause while hidden and catch up on visibilitychange.
    const bgSource = fs.readFileSync(path.join(srcDir, "source-background-tasks.jsx"), "utf8");
    for (const fnName of ["Elapsed", "Countdown", "Uptime"]) {
      const snippet = extractNamedFunction(bgSource, fnName);
      assert.match(snippet, /visibilityState\s*===\s*['"]hidden['"]/);
      assert.match(snippet, /visibilitychange/);
    }
    assert.equal(typeof BackgroundTasksMod.TaskCard, "function");
  } finally {
    globalThis.IS_REACT_ACT_ENVIRONMENT = prevAct;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    Date.now = prevDateNow;
    globalThis.setInterval = prevSetInterval;
    globalThis.clearInterval = prevClearInterval;
    globalThis.setTimeout = prevSetTimeout;
    globalThis.clearTimeout = prevClearTimeout;
  }
});
