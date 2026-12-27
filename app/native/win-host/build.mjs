// Builds the Windows native host backend: `cargo build --release --target <windows-triple>`, then verifies the PE
// binary and copies it to build/win-host.exe (what electron/win-host.cjs runs; package-win.mjs ships it as an
// extraResource beside app.asar).
// Run: node native/win-host/build.mjs   (from app/; part of `npm run build:native:win`)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const WINDOWS_TARGET_RE = /^(?:(?:x86_64|i686)-pc-windows-(?:msvc|gnu|gnullvm)|aarch64-pc-windows-(?:msvc|gnullvm))$/;

export function normalizeArch(arch = "x64") {
  const lower = String(arch || "x64").trim().toLowerCase();
  if (lower === "x64" || lower === "x86_64" || lower === "amd64") return "x86_64";
  if (lower === "arm64" || lower === "aarch64") return "aarch64";
  if (lower === "ia32" || lower === "x86" || lower === "i686") return "i686";
  throw new Error(`Unsupported Windows architecture for win-host: "${arch}" (expected x64 or arm64).`);
}

export function resolveTarget({ platform = process.platform, env = process.env } = {}) {
  const explicit = typeof env?.WIN_HOST_TARGET === "string" ? env.WIN_HOST_TARGET.trim() : "";
  if (explicit) {
    if (!WINDOWS_TARGET_RE.test(explicit)) {
      throw new Error(
        `WIN_HOST_TARGET must be a Windows Rust target triple (e.g. x86_64-pc-windows-msvc, x86_64-pc-windows-gnu, or aarch64-pc-windows-gnullvm), got: "${explicit}".`,
      );
    }
    return explicit;
  }
  const rustArch = normalizeArch(env?.WIN_HOST_ARCH || "x64");
  const abi = platform === "win32" ? "msvc" : (rustArch === "aarch64" ? "gnullvm" : "gnu");
  return `${rustArch}-pc-windows-${abi}`;
}

export function cargoArgs({ root, target }) {
  return ["build", "--release", "--target", target, "--manifest-path", path.join(root, "Cargo.toml")];
}

export function outputExePath({ root, target }) {
  return path.join(root, "target", target, "release", "win-host.exe");
}

export function isPeBinary(filePath, readSync = fs.readFileSync) {
  const buf = readSync(filePath);
  return Buffer.isBuffer(buf) && buf.length >= 2 && buf[0] === 0x4d && buf[1] === 0x5a;
}

export function gnuLinkerFor(target) {
  if (target === "x86_64-pc-windows-gnu") return "x86_64-w64-mingw32-gcc";
  if (target === "i686-pc-windows-gnu") return "i686-w64-mingw32-gcc";
  if (target === "aarch64-pc-windows-gnullvm") return "aarch64-w64-mingw32-clang";
  if (target === "x86_64-pc-windows-gnullvm") return "x86_64-w64-mingw32-clang";
  if (target === "i686-pc-windows-gnullvm") return "i686-w64-mingw32-clang";
  return null;
}

export function checkToolchain({ target, platform = process.platform, env = process.env, exec = execFileSync } = {}) {
  try {
    const installed = String(exec("rustup", ["target", "list", "--installed"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }))
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (installed.length > 0 && !installed.includes(target)) {
      throw new Error(
        `Missing Rust target "${target}" required to build win-host.exe.\n` +
        `Install it with:\n  rustup target add ${target}`,
      );
    }
  } catch (error) {
    if (error?.message?.includes("Missing Rust target")) throw error;
    // rustup may not be installed when using a standalone toolchain; proceed and let cargo validate.
  }

  if (platform !== "win32" && (target.endsWith("-pc-windows-gnu") || target.endsWith("-pc-windows-gnullvm"))) {
    const isGnuLlvm = target.endsWith("-pc-windows-gnullvm");
    const linker = gnuLinkerFor(target);
    const cargoLinkerVar = `CARGO_TARGET_${target.toUpperCase().replace(/-/g, "_")}_LINKER`;
    const configuredLinker = (env?.[cargoLinkerVar] || "").trim() || linker;
    if (configuredLinker) {
      try {
        exec(configuredLinker, ["--version"], { stdio: "ignore" });
      } catch {
        const hint = isGnuLlvm
          ? "install llvm-mingw (with *-w64-mingw32-clang on PATH)"
          : (platform === "darwin" ? "brew install mingw-w64" : "install mingw-w64 (e.g. apt install gcc-mingw-w64-x86-64)");
        const toolchainName = isGnuLlvm ? "llvm-mingw" : "MinGW-w64";
        throw new Error(
          `Missing Windows cross-linker "${configuredLinker}" for target "${target}".\n` +
          `Install ${toolchainName} (${hint}), set ${cargoLinkerVar}, or build on Windows with MSVC.`,
        );
      }
    }
  }
}

export function buildWinHost({ root = import.meta.dirname, platform = process.platform, env = process.env, exec = execFileSync } = {}) {
  const target = resolveTarget({ platform, env });
  checkToolchain({ target, platform, env, exec });
  const cargoEnv = { ...env };
  if (target.endsWith("-pc-windows-gnullvm")) {
    const rustflagsVar = `CARGO_TARGET_${target.toUpperCase().replace(/-/g, "_")}_RUSTFLAGS`;
    if (!cargoEnv[rustflagsVar]) cargoEnv[rustflagsVar] = "-C target-feature=+crt-static";
  }
  // Run with cwd: root so Cargo always loads app/native/win-host/.cargo/config.toml (+crt-static).
  exec("cargo", cargoArgs({ root, target }), { cwd: root, env: cargoEnv, stdio: "inherit" });
  const exe = outputExePath({ root, target });
  if (!fs.existsSync(exe)) {
    throw new Error(`Expected Windows binary was not produced at ${exe} (target: ${target}).`);
  }
  if (!isPeBinary(exe)) {
    throw new Error(`Refusing to copy non-PE binary ${exe} as win-host.exe (target: ${target}).`);
  }
  const out = path.join(root, "build");
  fs.mkdirSync(out, { recursive: true });
  const dest = path.join(out, "win-host.exe");
  fs.copyFileSync(exe, dest);
  console.log(`win-host.exe (${target}) -> ${path.relative(process.cwd(), dest)}`);
  return dest;
}

const isEntrypoint = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isEntrypoint) {
  try {
    buildWinHost();
  } catch (error) {
    console.error(`[win-host/build] ${error?.message || error}`);
    process.exit(1);
  }
}
