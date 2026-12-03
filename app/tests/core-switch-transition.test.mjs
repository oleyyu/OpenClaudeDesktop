import test from "node:test";
import assert from "node:assert/strict";
import {
  CORE_SWITCH_MIN_ENTER_MS,
  CORE_SWITCH_TRANSITION_KEY,
  CORE_SWITCH_TRANSITION_TTL,
  clearCoreSwitchTransition,
  reloadDelayMs,
  saveCoreSwitchTransition,
  takeCoreSwitchTransition,
} from "../src/core-switch-transition-model.mjs";

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("core switch transition handoff survives reload and clears once consumed", () => {
  const storage = memoryStorage();
  saveCoreSwitchTransition(storage, { from: "claude", to: "gemini" }, { now: 1000, pageLoad: "load-1" });

  // Same page load does not consume its own handoff.
  assert.equal(takeCoreSwitchTransition(storage, { now: 1200, pageLoad: "load-1" }), null);
  assert.ok(storage.getItem(CORE_SWITCH_TRANSITION_KEY));

  // Next page load consumes it and clears storage.
  assert.deepEqual(takeCoreSwitchTransition(storage, { now: 1500, pageLoad: "load-2" }), { from: "claude", to: "gemini" });
  assert.equal(storage.getItem(CORE_SWITCH_TRANSITION_KEY), null);
  assert.equal(takeCoreSwitchTransition(storage, { now: 1600, pageLoad: "load-2" }), null);
});

test("stale or malformed handoff records are ignored and cleared", () => {
  const storage = memoryStorage();
  saveCoreSwitchTransition(storage, { from: "codex", to: "deepseek" }, { now: 1000, pageLoad: "load-1" });
  assert.equal(
    takeCoreSwitchTransition(storage, { now: 1000 + CORE_SWITCH_TRANSITION_TTL + 1, pageLoad: "load-2" }),
    null,
  );
  assert.equal(storage.getItem(CORE_SWITCH_TRANSITION_KEY), null);

  storage.setItem(CORE_SWITCH_TRANSITION_KEY, "{bad json");
  assert.equal(takeCoreSwitchTransition(storage, { now: 2000, pageLoad: "load-2" }), null);
  assert.equal(storage.getItem(CORE_SWITCH_TRANSITION_KEY), null);
});

test("clearCoreSwitchTransition removes pending handoff and ignores empty target", () => {
  const storage = memoryStorage();
  saveCoreSwitchTransition(storage, { from: "claude", to: "" }, { now: 1000, pageLoad: "load-1" });
  assert.equal(storage.getItem(CORE_SWITCH_TRANSITION_KEY), null);

  saveCoreSwitchTransition(storage, { from: null, to: "opencode" }, { now: 1000, pageLoad: "load-1" });
  clearCoreSwitchTransition(storage);
  assert.equal(storage.getItem(CORE_SWITCH_TRANSITION_KEY), null);
});

test("reloadDelayMs guarantees the enter animation has time to complete", () => {
  assert.equal(reloadDelayMs(1000, { now: 1000 }), CORE_SWITCH_MIN_ENTER_MS);
  assert.equal(reloadDelayMs(1000, { now: 1050 }), CORE_SWITCH_MIN_ENTER_MS - 50);
  assert.equal(reloadDelayMs(1000, { now: 1400 }), 150);
  assert.equal(reloadDelayMs(Number.NaN), 150);
});
