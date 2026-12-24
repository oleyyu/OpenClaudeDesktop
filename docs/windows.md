# Windows 版（x64，便携 zip）

在 Mac 上构建，产物是 `releases/OpenClaude-Desktop-<版本>-win32-x64.zip`。解压后运行 `OpenClaude Desktop.exe`，不需要安装。

**解压到短路径**（如 `C:\OpenClaude`）：包里 DeepSeek 内核的 node_modules 很深，解压到「下载」里默认的「zip 同名文件夹」会有约 100 个文件超过 Windows 的 260 字符路径上限，资源管理器会报错或漏文件。

## 界面资源（先做这一步）

`app/public/assets`、`app/public/reference` 和 `app/public/ui-provenance.json` 不在仓库里，是 macOS 上 `npm run prepare:ui` 生成的。Windows 版必须用同一套，界面才会和 macOS 版一样：

- 在 Mac 上构建：`npm run prepare:ui` 会直接生成；
- 在 Windows 上构建：先从 Mac 的检出目录把这三项拷到相同位置，`prepare:ui` 看到它们就原样使用。

没有这套资源时，`prepare:ui` 会从本机安装的 Claude 应用取替代品，并给出警告。替代品是另一个版本的样式，还有两份样式表是空的，只够开发时把界面跑起来；`package:win` 会按 sha256 核对（`scripts/ui-assets-check.mjs`），不是 macOS 那套就拒绝打包。

## 构建

需要 Rust 工具链（`cargo`）来构建 `native/win-host`。

```sh
cd app
npm run package:win
```

`package:win` 先跑 `build:native:win`（`node native/win-host/build.mjs` → `cargo build --release`，产物 `native/win-host/build/win-host.exe`），再打包；`win-host.exe` 作为资源放在 `resources/win-host.exe`。开发时单独构建：`npm run build:native:win`，测试：`node --test tests/win-host.test.mjs` 与 `cargo test`（在 `native/win-host/`）。

`package:win` = `npm run build` + `scripts/package-win.mjs`（先核对界面资源，见上）：

1. 用 `build/icon.iconset` 生成 `build/icon.ico`；
2. `@electron/packager` 打 win32/x64（exe 的图标和版本信息由 resedit 写入，不需要 Wine）；node-pty 只带 `win32-x64` 预编译（ConPTY）；
3. DeepSeek 内核放进 `resources/harness`：在临时目录里按 `harness/package.windows.json` 和 `package-lock.windows.json` 跑 `npm ci --os=win32 --cpu=x64`，再复制过去；所有软链接都复制成实体文件，因为资源管理器解压 zip 不保留软链接；
4. 打包前检查主进程沿 import 链用到的 `src/` 文件都在白名单里；node-pty 的 `prebuilds` 解包到 `app.asar.unpacked`；
5. 打 zip（Mac 上用 `ditto`）。

Windows 的内核依赖单独放在 `harness/package.windows.json` 和 `package-lock.windows.json`，macOS 用的 `package.json` / `package-lock.json` 不动。在 Windows 上开发时，用下面的命令代替 `npm install`，它按 Windows 那一份装到 `harness/node_modules`：

```sh
node harness/scripts/install-windows.mjs
```

## 和 macOS 版的差异

| 项 | Windows 上 |
|---|---|
| 窗口 | 界面与 macOS 版相同（同一套布局、样式和资源，没有 Windows 专属的页面或动画），只有右上角换成原生「最小化 / 最大化 / 关闭」（Window Controls Overlay，透明底，跟随明暗主题）。贴到右上角的那一栏（会话标题栏、侧边面板标题栏或标签栏）自动在右侧让出按钮宽度，按钮高度跟随那一栏（`src/win-caption.mjs`、`src/style.css`）；左上角没有红绿灯占位；窗口不宽于 1276px 时，设置弹窗从按钮下方开始 |
| Node | 依次找 `CODE_DESKTOP_NODE`、`Program Files\nodejs`、`%LOCALAPPDATA%\Programs\nodejs`、nvm-windows、Volta、Scoop、PATH。都没有（或版本 < 22.19）时，内核直接跑在 App 自带的 Node（Electron 44 内置 Node 24，`ELECTRON_RUN_AS_NODE=1`），所以解压即可用。首次设置里「安装 Node」会下载官方 `.msi` |
| Git | 找 `Program Files\Git\cmd\git.exe`、用户安装目录和 PATH；「安装 Git」打开 git-scm.com 的 Windows 下载页 |
| 终端 | PowerShell 7（pwsh）> Windows PowerShell > `%ComSpec%`（cmd）。没有 `/usr/bin/script` 回退；ConPTY 起不来时直接报错。ConPTY 读不到前台进程，「是否有命令在跑」记为未知：关标签不提示，自动清理也不会停掉它 |
| PATH | 内核、终端、gh、预览服务的 PATH 用 `;` 拼接，并去掉 Mac 专用的 `/opt/homebrew/bin` 等目录（`electron/host-path.cjs`） |
| 用编辑器打开 | VS Code、VS Code Insiders、Cursor、Windsurf、Zed、Sublime Text（按 exe 位置检测）。JetBrains 系列暂未支持 |
| 原生后端 | Rust：`native/win-host`（`win-host.exe`，无第三方 crate），替代 macOS 的 Swift 原生模块。已接：侧栏毛玻璃（`window-vibrancy.cjs`，DWM acrylic 背景 / Windows 10 blur-behind）、Computer Use 的基础调用（`computer-use/native.cjs`：窗口列表、前台窗口、显示器、光标、按键、输入、点击、拖动）。 |
| 暂无 | 口述（Dictation）：`win-host.cjs` 调 `win-host.exe speech-availability` / `speech-run`，用 Windows 自带的 System.Speech（SAPI）识别，只输出整句结果，没有逐词中间结果；没有安装语音识别语言包时 `availability` 返回 `no_recognizer`。 |
| 暂无 | Computer Use 的截图、辅助功能（AX）元素与录制、操作录制、Cowork 虚拟机（Apple Virtualization） |

## 还没在真 Windows 上验证的

这一版是在 Mac 上交叉构建的：单元测试和「模拟 Windows 标题栏」截图都在 Mac 上跑过，但 exe 本身还没在 Windows 机器上启动过。需要在 Windows 上确认：

- 能启动，窗口按钮可用、底色透明，打开 / 关闭侧边面板时按钮高度跟着变，拖动标题栏能移动窗口；
- DeepSeek 内核能连上（设置里填 API Key 后发一条消息）；
- 终端面板能打开 PowerShell，并且有输出（ConPTY 的输出经 node-pty 的 worker 线程读取，该脚本在 app.asar 里，Mac 上无法验证）；
- Agent 执行命令：DeepSeek Harness 带有 `dsh-pwsh-local`（PowerShell 执行器）和 `dsh-sandbox-windows-acl`，但本仓库的 profile 是否在 Windows 上选用它们、bash 工具在没有 Git Bash 时的表现，都还要实测。
