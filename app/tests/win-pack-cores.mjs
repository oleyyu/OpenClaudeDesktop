// Cores that come from Extension Packs a user adds (none of them ships with the app), as the Windows tests need them:
// a native program with its own Windows build, a Node package that runs on every OS, and a macOS-only disk image.
import { registerCodexPack } from "./codex-pack.mjs";

const sha256 = "0".repeat(64);
const asset = (name, extra = {}) => ({ name, size: 1000, sha256, ...extra });
const core = (id, name, agent) => ({ id, name, engine: id, kind: "bridge", implies: { nativeTools: [] }, agent });
const release = (id, version, assets, type = "tar.gz") => ({ type, version, tag: `v${version}`, url: `https://example.invalid/${id}/{tag}/{name}`, assets });

export const WIN_PACK_CORES = [
  core("kimi", "Kimi Code", { binary: "kimi", release: release("kimi", "2.1.1", {
    arm64: asset("kimi-code-darwin-arm64.tar.gz"), x64: asset("kimi-code-darwin-x64.tar.gz"), "win32-x64": asset("kimi-code-win32-x64.tar.gz") }) }),
  core("qwen", "Qwen Code", { binary: "qwen", release: release("qwen", "1.0.0", Object.fromEntries(["arm64", "x64"].map((arch) => [arch,
    asset("qwen-code-1.0.0.tgz", { runner: "node", keep: "dir", binaryPath: "package/cli-entry.js" })]))) }),
  core("zcode", "ZCode", { binary: "zcode", release: release("zcode", "1.0.0", { arm64: asset("ZCode-arm64.dmg"), x64: asset("ZCode-x64.dmg") }, "dmg") }),
];

export const registerWinPackCores = () => registerCodexPack(WIN_PACK_CORES);
