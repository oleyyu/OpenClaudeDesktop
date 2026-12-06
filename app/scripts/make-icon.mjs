import { chromium } from "../../tools/node_modules/playwright/index.mjs";
import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
const root = path.resolve(import.meta.dirname, "../build");
await fs.mkdir(path.join(root, "icon.iconset"), { recursive: true });
const logo = await fs.readFile(path.resolve(import.meta.dirname, "../assets/openclaude-logo.png"));
const image = `data:image/png;base64,${logo.toString("base64")}`;

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 1024 },
    deviceScaleFactor: 1,
  });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent} img{position:absolute;left:62px;top:62px;width:900px;height:900px;border-radius:208px}</style><img src="${image}" />`,
  );
  await page.screenshot({
    path: path.join(root, "icon.png"),
    omitBackground: true,
  });
} finally {
  await browser.close();
}
for (const size of [16, 32, 128, 256, 512])
  for (const scale of [1, 2])
    execFileSync(
      "sips",
      [
        "-z",
        String(size * scale),
        String(size * scale),
        path.join(root, "icon.png"),
        "--out",
        path.join(
          root,
          `icon.iconset/icon_${size}x${size}${scale === 2 ? "@2x" : ""}.png`,
        ),
      ],
      { stdio: "ignore" },
    );
execFileSync("iconutil", [
  "-c",
  "icns",
  path.join(root, "icon.iconset"),
  "-o",
  path.join(root, "icon.icns"),
]);
await fs.copyFile(path.join(root, "icon.png"), path.resolve(import.meta.dirname, "../../docs/images/logo.png"));
console.log("Created OpenClaude Desktop app icon and README logo.");
