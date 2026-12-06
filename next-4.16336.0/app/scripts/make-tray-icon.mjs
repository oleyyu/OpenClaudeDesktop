import { chromium } from "../../tools/node_modules/playwright/index.mjs";
import fs from "node:fs/promises";
import path from "node:path";
// macOS uses the alpha channel of these monochrome template images.
const root = path.resolve(import.meta.dirname, "../electron/assets");
await fs.mkdir(root, { recursive: true });
const logo = await fs.readFile(path.resolve(import.meta.dirname, "../assets/openclaude-logo.png"));
const image = `data:image/png;base64,${logo.toString("base64")}`;
// Extract the dark mark from the pale generated artwork for a macOS template image.
const glyph = size => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
  <filter id="mark" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -0.4 -0.4 -0.4 0 1.08"/></filter>
  <image href="${image}" x="-180" y="-180" width="1384" height="1384" filter="url(#mark)"/>
</svg>`;
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const [scale, suffix] of [[1, ""], [2, "@2x"], [3, "@3x"]]) {
    const size = 24 * scale;
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<style>html,body{margin:0;background:transparent}</style>${glyph(size)}`);
    await page.screenshot({ path: path.join(root, `TrayIconTemplate${suffix}.png`), omitBackground: true });
    await page.close();
  }
} finally {
  await browser.close();
}
console.log("Created menu bar template icons.");
