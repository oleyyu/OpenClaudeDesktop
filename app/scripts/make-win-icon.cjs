// Generates build/icon.iconset PNG entries on Windows without macOS `sips`:
// run with Electron (`electron scripts/make-win-icon.cjs docs/images/logo.png`).
const { app, nativeImage } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = path.resolve(process.argv[process.argv.length - 1]);
const outDir = path.join(root, "build/icon.iconset");

app.whenReady().then(() => {
  try {
    const image = nativeImage.createFromPath(source);
    if (image.isEmpty()) throw new Error("Could not read " + source);
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [16, 32, 48, 64, 128, 256]) {
      const resized = image.resize({ width: size, height: size, quality: "best" });
      fs.writeFileSync(path.join(outDir, `icon_${size}x${size}.png`), resized.toPNG());
    }
    console.log("icon.iconset written from " + source);
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  }
  app.quit();
});
