// ui-bugcheck account-usage-1: after a 5h window reset the composer band stayed on "Session limit reached ·
// Resetting…" (or an approaching notice with a past reset time): the plan limits were read only on connect, on the
// usage popover or on a turn. main.jsx now reads them again a few seconds after the soonest window reset.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { nextUsageResetAt } from "../electron/usage-model.mjs";

test("nextUsageResetAt: the soonest reset still ahead, across buckets and windows", () => {
  const now = 1_800_000_000_000, s = now / 1000;
  assert.equal(nextUsageResetAt(null, now), null);
  assert.equal(nextUsageResetAt({ rateLimits: { primary: { usedPercent: 100, resetsAt: s + 60 }, secondary: { usedPercent: 10, resetsAt: s + 3600 } } }, now), now + 60_000);
  assert.equal(nextUsageResetAt({ rateLimits: { primary: { usedPercent: 100, resetsAt: s - 60 } } }, now), null, "a reset already past is not waited for again");
  assert.equal(nextUsageResetAt({ rateLimitsByLimitId: { codex: { primary: { resetsAt: s + 900 } }, other: { primary: { resetsAt: s + 300 } } } }, now), now + 300_000);
});

test("main.jsx re-reads the plan limits after that reset", () => {
  const main = fs.readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
  const effect = main.slice(main.indexOf("const resetAt = nextUsageResetAt(planLimits);") - 200, main.indexOf("const resetAt = nextUsageResetAt(planLimits);") + 400);
  assert.match(effect, /if \(!boot\?\.connected \|\| !planLimits \|\| coreSupports\(boot\?\.core, "perTokenBilling"\)\) return undefined;/);
  assert.match(effect, /const timer = setTimeout\(refreshPlanLimits, Math\.min\(Math\.max\(0, resetAt - Date\.now\(\)\) \+ 5000, 2 \*\* 31 - 1\)\);\n\s+return \(\) => clearTimeout\(timer\);\n\s+\}, \[planLimits, boot\?\.connected, boot\?\.core\]\);/);
});
