import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { CLOCK_INTERVAL_MS, CLOCK_STALE_MS, createRelativeClock } from "../src/relative-time-model.mjs";
import { ENVIRONMENT_FOLDER_PROBE_MS, useEnvironmentFolderGone, useSavedEnvironments } from "../src/use-saved-environments.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.resolve(__dirname, "../src");

test("createRelativeClock suspends notifications while hidden and catches up on visibilitychange when stale", () => {
  let now = 10_000;
  let intervalTick = null;
  let cleared = false;
  const listeners = new Map();
  const mockDoc = {
    visibilityState: "visible",
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    emit(type) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn();
    },
  };

  const clock = createRelativeClock({
    now: () => now,
    document: mockDoc,
    setInterval: (fn, ms) => {
      assert.equal(ms, CLOCK_INTERVAL_MS);
      intervalTick = fn;
      return 42;
    },
    clearInterval: (id) => {
      assert.equal(id, 42);
      cleared = true;
    },
  });

  assert.equal(clock.getSnapshot(), 10_000);

  let notifications = 0;
  const unsub = clock.subscribe(() => { notifications += 1; });
  assert.equal(clock.running, true);
  assert.equal(listeners.get("visibilitychange")?.size, 1);

  // Visible tick notifies normally.
  now = 70_000;
  intervalTick();
  assert.equal(notifications, 1);
  assert.equal(clock.getSnapshot(), 70_000);

  // Hidden ticks skip refresh and listener notification.
  mockDoc.visibilityState = "hidden";
  now = 130_000;
  intervalTick();
  now = 190_000;
  intervalTick();
  assert.equal(notifications, 1);

  // Returning to visible after >= CLOCK_STALE_MS refreshes immediately and notifies once.
  mockDoc.visibilityState = "visible";
  mockDoc.emit("visibilitychange");
  assert.equal(notifications, 2);
  assert.equal(clock.getSnapshot(), 190_000);

  // Brief hide/show shorter than CLOCK_STALE_MS does not trigger a redundant re-render.
  mockDoc.visibilityState = "hidden";
  now = 190_000 + CLOCK_STALE_MS - 1_000;
  mockDoc.visibilityState = "visible";
  mockDoc.emit("visibilitychange");
  assert.equal(notifications, 2);

  // Unsubscribing cleans up both interval and visibilitychange listener.
  unsub();
  assert.equal(clock.running, false);
  assert.equal(cleared, true);
  assert.equal(listeners.get("visibilitychange")?.size, 0);
});

test("createRelativeClock remains compatible with headless environments without document.addEventListener", () => {
  let now = 5_000;
  let tick = null;
  const clock = createRelativeClock({
    now: () => now,
    document: { visibilityState: "visible" },
    setInterval: (fn) => { tick = fn; return 1; },
    clearInterval: () => {},
  });
  let count = 0;
  const off = clock.subscribe(() => { count += 1; });
  now = 65_000;
  tick();
  assert.equal(count, 1);
  assert.equal(clock.getSnapshot(), 65_000);
  off();
});

test("useEnvironmentFolderGone gates 30s interval probes on document visibility and window focus", async () => {
  const prevAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevSetInterval = globalThis.setInterval;
  const prevClearInterval = globalThis.clearInterval;

  let intervalCb = null;
  let intervalDelay = null;
  let clearedTimer = null;
  const windowListeners = new Map();
  let visibilityState = "visible";
  let focused = true;

  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.window = {
    event: undefined,
    HTMLIFrameElement: class {},
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      windowListeners.get(type)?.delete(fn);
    },
  };
  globalThis.document = {
    defaultView: globalThis.window,
    get visibilityState() { return visibilityState; },
    hasFocus: () => focused,
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.setInterval = (fn, ms) => {
    intervalCb = fn;
    intervalDelay = ms;
    return 99;
  };
  globalThis.clearInterval = (id) => {
    clearedTimer = id;
  };

  try {
    let probes = 0;
    let missingState = false;
    const run = async (req) => {
      assert.equal(req.op, "probe");
      probes += 1;
      return { missing: probes >= 3 };
    };
    const env = { id: "env-1", target: { kind: "local", cwd: "/tmp/project" } };

    function Harness() {
      missingState = useEnvironmentFolderGone(run, env);
      return null;
    }

    const container = {
      nodeType: 1,
      tagName: "DIV",
      namespaceURI: "http://www.w3.org/1999/xhtml",
      childNodes: [],
      firstChild: null,
      ownerDocument: globalThis.document,
      addEventListener() {},
      removeEventListener() {},
    };
    const root = createRoot(container);

    // Initial mount probes immediately.
    await act(async () => {
      root.render(React.createElement(Harness));
    });
    assert.equal(intervalDelay, ENVIRONMENT_FOLDER_PROBE_MS);
    assert.equal(probes, 1);
    assert.equal(missingState, false);

    // Unfocused window skips interval tick.
    focused = false;
    await act(async () => {
      intervalCb();
    });
    assert.equal(probes, 1);

    // Hidden window skips interval tick even if hasFocus returned true.
    focused = true;
    visibilityState = "hidden";
    await act(async () => {
      intervalCb();
    });
    assert.equal(probes, 1);

    // Visible + focused window runs interval tick.
    visibilityState = "visible";
    focused = true;
    await act(async () => {
      intervalCb();
    });
    assert.equal(probes, 2);

    // Window focus event probes immediately and updates missing state.
    await act(async () => {
      for (const fn of [...(windowListeners.get("focus") ?? [])]) fn();
    });
    assert.equal(probes, 3);
    assert.equal(missingState, true);

    await act(async () => {
      root.unmount();
    });
    assert.equal(clearedTimer, 99);
    assert.equal(windowListeners.get("focus")?.size ?? 0, 0);
  } finally {
    globalThis.IS_REACT_ACT_ENVIRONMENT = prevAct;
    if (prevWindow === undefined) delete globalThis.window; else globalThis.window = prevWindow;
    if (prevDocument === undefined) delete globalThis.document; else globalThis.document = prevDocument;
    globalThis.setInterval = prevSetInterval;
    globalThis.clearInterval = prevClearInterval;
  }
});

test("style.css pauses all CSS animations when html[data-window-hidden] is set and main.jsx wires visibility sync", () => {
  const css = fs.readFileSync(path.join(srcDir, "style.css"), "utf8");
  assert.match(css, /html\[data-window-hidden\]\s*\*/);
  assert.match(css, /html\[data-window-hidden\]\s*\*::before/);
  assert.match(css, /html\[data-window-hidden\]\s*\*::after/);
  assert.match(css, /animation-play-state:\s*paused\s*!important/);

  const mainJsx = fs.readFileSync(path.join(srcDir, "main.jsx"), "utf8");
  assert.match(mainJsx, /toggleAttribute\?\.\("data-window-hidden",\s*document\.visibilityState === "hidden"\)/);
  assert.match(mainJsx, /settledBackgroundUnloads\(/);

  for (const rel of ["source-home-v4-adapters.jsx", "source-cowork-home-v3-adapters.jsx"]) {
    const adapter = fs.readFileSync(path.join(srcDir, rel), "utf8");
    assert.match(adapter, /visibilityState === 'hidden'/);
    assert.match(adapter, /addEventListener\?\.\('visibilitychange'/);
  }

  const chatComposer = fs.readFileSync(path.join(srcDir, "source-chat-composer.jsx"), "utf8");
  assert.match(chatComposer, /document\.visibilityState === 'hidden'/);
  assert.match(chatComposer, /!document\.hasFocus\(\)/);
  assert.equal(typeof useSavedEnvironments, "function");
});
