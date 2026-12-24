// Builds the Windows native host backend: `cargo build --release`, then copies the executable to
// build/win-host.exe (what electron/win-host.cjs runs; the package step unpacks build/ from app.asar).
// Run: node native/win-host/build.mjs   (from app/; part of `npm run build:native:win`)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = import.meta.dirname;
execFileSync("cargo", ["build", "--release", "--manifest-path", path.join(root, "Cargo.toml")], { stdio: "inherit" });
const out = path.join(root, "build");
fs.mkdirSync(out, { recursive: true });
const exe = path.join(root, "target", "release", "win-host.exe");
fs.copyFileSync(exe, path.join(out, "win-host.exe"));
console.log(`win-host.exe -> ${path.relative(process.cwd(), path.join(out, "win-host.exe"))}`);
