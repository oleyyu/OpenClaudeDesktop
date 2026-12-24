import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { electronNodeBinary } = require("../electron/electron-node.cjs");
const { createCursor } = require("../electron/computer-use/cursor.cjs");

test("electronNodeBinary resolves the macOS LSUIElement Helper binary for packaged and dev Electron apps", () => {
  const packaged = "/Applications/OpenClaude Desktop.app/Contents/MacOS/OpenClaude Desktop";
  const packagedHelper = "/Applications/OpenClaude Desktop.app/Contents/Frameworks/OpenClaude Desktop Helper.app/Contents/MacOS/OpenClaude Desktop Helper";
  assert.equal(
    electronNodeBinary({ execPath: packaged, platform: "darwin", isElectron: true, existsSync: (p) => p === packagedHelper }),
    packagedHelper,
  );

  const dev = "/repo/app/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron";
  const devHelper = "/repo/app/node_modules/electron/dist/Electron.app/Contents/Frameworks/Electron Helper.app/Contents/MacOS/Electron Helper";
  assert.equal(
    electronNodeBinary({ execPath: dev, platform: "darwin", isElectron: true, existsSync: (p) => p === devHelper }),
    devHelper,
  );
});

test("electronNodeBinary falls back to execPath off macOS, outside Electron, when Helper is absent, or already a Helper", () => {
  const packaged = "/Applications/OpenClaude Desktop.app/Contents/MacOS/OpenClaude Desktop";
  const helper = "/Applications/OpenClaude Desktop.app/Contents/Frameworks/OpenClaude Desktop Helper.app/Contents/MacOS/OpenClaude Desktop Helper";
  assert.equal(electronNodeBinary({ execPath: packaged, platform: "win32", isElectron: true, existsSync: () => true }), packaged);
  assert.equal(electronNodeBinary({ execPath: packaged, platform: "linux", isElectron: true, existsSync: () => true }), packaged);
  assert.equal(electronNodeBinary({ execPath: "/opt/homebrew/bin/node", platform: "darwin", isElectron: false, existsSync: () => true }), "/opt/homebrew/bin/node");
  assert.equal(electronNodeBinary({ execPath: packaged, platform: "darwin", isElectron: true, existsSync: () => false }), packaged);
  assert.equal(electronNodeBinary({ execPath: helper, platform: "darwin", isElectron: true, existsSync: () => true }), helper);
});

test("web cursor overlay passes skipTransformProcessType on macOS so it never flashes the Dock icon", async () => {
  const workspaceCalls = [];
  class FakeBrowserWindow {
    constructor() { this.webContents = { executeJavaScript: async () => undefined }; }
    setAlwaysOnTop() {}
    setIgnoreMouseEvents() {}
    setHiddenInMissionControl() {}
    setVisibleOnAllWorkspaces(visible, opts) { workspaceCalls.push({ visible, opts }); }
    on() {}
    isDestroyed() { return false; }
    setBounds() {}
    isVisible() { return false; }
    showInactive() {}
    hide() {}
    destroy() {}
    loadURL() { return Promise.resolve(); }
  }
  const cursor = createCursor({
    BrowserWindow: FakeBrowserWindow,
    app: { dock: { isVisible: () => true, show() {} } },
    native: null,
    platform: "darwin",
  });
  await cursor.pointAt({ x: 100, y: 100, pulse: false });
  cursor.dispose();
  assert.deepEqual(workspaceCalls, [{ visible: true, opts: { skipTransformProcessType: true, visibleOnFullScreen: true } }]);
});

test("main.cjs acquires a single-instance lock after userData and focuses the main window on second-instance", () => {
  const mainSource = fs.readFileSync(path.resolve(import.meta.dirname, "../electron/main.cjs"), "utf8");
  const userDataIdx = mainSource.indexOf('OpenClaude Desktop v0.3');
  const lockIdx = mainSource.indexOf("app.requestSingleInstanceLock()");
  const whenReadyIdx = mainSource.indexOf("app.whenReady()");
  assert.ok(userDataIdx > 0 && lockIdx > userDataIdx && lockIdx < whenReadyIdx, "single-instance lock runs after userData and before whenReady");
  assert.match(mainSource, /const singleInstance = app\.requestSingleInstanceLock\(\);\s*if \(!singleInstance\) \{\s*app\.dock\?\.hide\(\);\s*app\.exit\(0\);\s*\}/);
  assert.match(mainSource, /app\.on\("second-instance",[\s\S]*?showMainWindow\(\);/);
});
