# Antigravity Gemini Cloud 泄漏排查记录

适用范围为 ui-v3 的 OpenClaude Desktop 0.3.1 与 macOS arm64 上的 agy 1.6.1。行号指本轮修复后的文件。下表中 P、S、M 分别代表 app/electron/antigravity-cloud-parser.mjs、antigravity-cloud-service.cjs、antigravity-cloud-model.mjs。

没有确认 P0 级外发或越权操作。P1 表示账户或工具内容越界、轮次身份错误，以及会让用户无法正常操作的选择器问题。P2 表示终端控件残留、格式和文案问题。聊天气泡是本次判定的主要边界，原始 Terminal 仍然显示 CLI 本身的内容。

## 复现与处理

|级别|复现条件和证据|根因及修复位置|
|---|---|---|
|P1|140 列打开 /help、/usage、/agents，正文出现 Account、Workspace、Log File、Conversation 等内容。/config 在 80 列显示本地编辑器设置。重绘期间上一屏的账号仍可能出现。|P 3197、3265、3603。原来只倒查 16 行，遇到导航就放弃裁剪。现在识别输入框下方的菜单、底部导航和启动重绘覆盖的残行，保留原始行偏移。|
|P1|Plan 创建制品后，OSC 8 的 AccountChooser 包装地址含 Email 参数。文件名在 .md 前硬换行会生成两个链接。|P 1453、1608、4865。只解包指向 Antigravity 远程制品的链接，合并同目标的扩展名。|
|P1|60 列 Ctrl+O 展开 124 字符 printf，标题从括号内换行，空 ⎿ 后原始 stdout 从第 0 列开始。两者都成为 agentMessage。|P 4460、4574、4625。原来只拼 VT 软换行。增加已知工具、闭括号、输出标记或折叠提示的联合判断，重组超长 token。|
|P1|在快照定时器触发前 1 ms 收到半个黄色工具头，后续参数晚 2 ms 到达。原快照提前广播 Bash 文本。|S 1118、1293 及 P 4625。补一次最多 10 ms 的合并等待并识别不完整工具头。使用模拟时钟重现。|
|P1|AskUserQuestion 的黄色问句及 Question 行越过 cutoffOffset。切换到梨并提交，蓝色回显被算作第二轮。|P 2571、3116、4317。按实际 Question 1/1 标题回溯到重复问句，提交后转为 AskUserQuestion 工具结果。|
|P1|中文长输入在 60 列硬折、Plan 自动添加 /plan、同文重发或前 40 字相同的两条指令。原匹配会重复、提前确认或在 resize 后改变 ID。|P 1083、1140、5050。按完整回显、换行位置、稳定 turnId 确认，保留已匹配身份。重发、相同前缀由代码路径复现。|
|P1|/plugins 显示 No matches，手工在未清空的 PTY 继续输入可拼成 /plugins/usage。/plugin、/usage、/tasks、/hooks、/artifact 实际打开选择器。|M 512、542、572。纠正菜单名称和终端路由，保留 S 2070、2093 原有的分步清空逻辑。未将手工连续键入当作 sendPrompt 复现。|
|P2|/model、/resume 的 esc Go Back 独占下一行。/plugin 加载中、/tasks、/hooks、斜杠补全及 Esc 后的残留进入气泡。|P 3197、3265。对齐菜单分页、导航续行和局部重绘，排除活动状态栏对输入框裁剪的干扰。|
|P2|Plan 的 1 artifact 提示变为代码块。/artifact 的 Action required、approve reject 和提交回执进入聊天。|P 3197、4397，M 512。审批保留于 Terminal，保留真实拒绝反馈，过滤菜单和回执。|
|P2|/btw 先出现 Thinking 和取消提示，完成后出现展开、关闭快捷键。|P 4237。按重竖线和专用页脚提取侧问回答，沿用原有侧问展示。|
|P2|信任确认后半屏重绘留下 Yes, I trust this folder 和 No, exit。|P 3197。限定启动图案及完整信任文案组合。|
|P2|代码复现。思考行在边界复位 SGR 后软换行，及跨行 spinner，在下一物理行重新进入正文分类。|P 4655、4692。保持软换行所属块。|
|P2|代码复现。管道表格里的转义竖线仍被拆成两列。|P 1665。按前置反斜线奇偶判断分隔符。|
|P2|Cloud Bypass 模式鼠标提示显示 DeepSeek。组件测试直接调用 modeTooltip 复现。|app/src/source-composer.jsx 114、app/electron/i18n/zh-CN/app.mjs 3–7。区分云端远程文件和本地提示。|

## PTY 证据节选

用 node-pty 启动本机 agy --remote-agent --settings，独立目录，altScreenMode=never、verbosity=high、runningLightSpeed=off、clearScrollbackOnResize=false。彩色验证采用服务的 buildCloudEnv。另一次继承 NO_COLOR 的探测只用于观察工具序列。默认备用屏幕和无色环境的差异未计为应用缺陷。strings 中确认了 ctrl+o to expand、ctrl+o to collapse、esc to dismiss、shift+tab to cycle 等文案。未凭二进制字符串单独新增规则。

以下为原始字节的转义节选，省略号表示截去的部分。

    \x1b[?7l\n\x1b[K\x1b[33;1m?\x1b[m 请从苹果和梨中选择一个：\x1b[?7h\x1b[27G\r\n\x1b[K\n\x1b[33;1mQuestion\x1b[m
    \x1b[34;1m> 梨\x1b[?7h\x1b[5G\x1b[m\r\n
    (printf\x1b[m\x1b[K\r\n\x1b[37mabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456\x1b[m\x1b[K\r\n
    \x1b[37m456789)\x1b[m\x1b[K\r\n\x1b[37m  ⎿\x1b[m\x1b[K\r\n\x1b[37m\x1b[mabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456
    \x1b[31m●\x1b[m \x1b[1;33mBash\x1b[m\x1b[37m(false)\x1b[m \x1b[37m(ctrl+o to collapse)

以下为同一探测的 VT 还原行，按场景节选，账号、路径和标识已脱敏。

    Keyboard: ↑/↓ Navigate  ←/→ Effort  enter Select
      esc Go Back
    Keyboard: ↑/↓ Navigate  ←/→ Page  enter Select  f2 Rename  f4 Delete
      esc Go back / Clear search
    Settings
      TUI    Remote Agent   (tab to cycle)
    > Agent View on Start          off
    Antigravity CLI   general    commands    shortcuts   (←/→ or tab to cycle)
    Log File:       [redacted]
    Conversation:   [redacted]
    └ Models & Quota
      Account: [redacted]
    Create New Agents
      Workspace: [redacted]
    Cloud Plugins (updating...)
    Tasks
      No background tasks.
    Hooks
      5 hook types
    > /plugins
       No matches
      ↑/↓ Navigate · enter Select · tab Complete
    > /plan 请为用printf输出hello设计一步计划并调用ExitPlanMode请求我审批，不要读写项目或执行任何命令。
    1 artifact · /artifact to review
    Action required (1 left)
    › □ new printf_hello_plan.md   open  approve reject
    > /artifact
      ⎿  Review submitted
    > [Rejected] printf_hello_plan.md
     ┃ /btw 只回复OK
     ┃ ⣻  Thinking... (Enter/Esc to cancel)
     ┃   OK
     ┃ Tab to expand · Enter/Esc to dismiss
      ⎿  Interrupted · What should Antigravity CLI do instead?

## 首轮覆盖与限制

- 实机覆盖 60、80、100、140 列、Shift+Tab、Plan、Ctrl+O、Esc、/clear、中文长回复、嵌套列表、引用、表格、代码、Bash、Read、Edit、WebSearch 和 false。远程模型用 Bash 运行 grep，独立 Grep 由解析测试覆盖。/diff 和 /mcp 返回 Not available in remote agent sessions.，/status 补全为 /statusline。
- 实机检查了信任、单选、切换光标、制品审批及拒绝。该远程环境没有提供 ExitPlanMode，临时文件命令未弹出普通命令审批。普通命令审批、文件 diff、OAuth、[y/N]、多选、长滚动历史、错误和重启依赖自动测试。未退出个人账号，未切换到其他历史会话，未在真实会话放开 Bypass。
- 复核 app/src/source-antigravity-cloud.jsx 的提示卡、终端、busy 和错误路径，app/src/main.jsx 的首页、会话、分屏、快捷键、附件和菜单分支，以及 app/src/source-permission-menu.jsx 的 Cloud 选项。UI 以静态审查和现有组件/接线测试验证，未逐项手动点击原生窗口。
- 复现测试位于 app/tests/antigravity-cloud-leaks.test.mjs、antigravity-cloud-track-b.test.mjs、antigravity-cloud-wave1-backend.test.mjs。基线 106 项，最终 144 项全部通过。命令为 node --test --test-force-exit tests/antigravity-cloud*.test.mjs。完整未脱敏 PTY 记录不随项目交付。

## 首轮构建与安装

- npx vite build、PREPARE_UI_SKIP_VERIFIERS=1 npm run build、两项 Swift 原生构建、Cowork 资源校验、electron-packager 和 bundle-harness 均完成。未执行 sign-local.mjs。打包器跳过缺少的可选 .icon 格式，已核对安装包的 electron.icns 存在。
- 旧版 app.asar 清单含 93 个 /private/ 路径，源目录下有 Electron Cookies、Code Cache 等文件。本次打包额外排除根目录 private，未更改 package.json 或删除本地缓存。以后直接运行原 package 脚本仍可能打入该目录。
- 安装前校验 app.asar 中的解析器、宿主、模型、语言包、dist/index.html 与 dist/build-info.json，并检查原生模块、PTY、Harness 和 Cowork 镜像。通过 macOS renameatx_np 的 RENAME_SWAP 在同卷交换，保留原应用于 releases/pre-cloud-audit-20261221/OpenClaude Desktop.app。
- 安装后 app.asar 的 SHA-256 为 a9ad2a9a4cc73f05d76698caa461f4783b6e2f861a326cc84790121e5aaf6890，与产物相同。没有终止用户正在运行的旧进程，也没有启动第二个实例。

## 第二轮长时间验证

两次独立启动已登录的 agy 1.6.1，使用项目宿主、node-pty 和 statusLine 桥接，工作目录为本轮专用空目录。两份记录首尾时间之和约 742 秒，含 1,432 个 PTY 数据块、1,139 次快照和 22 次窗口缩放。尺寸包含 60×20、60×22、74×24、80×28、100×34、140×50。原始记录以最新解析器逐块回放。服务计时和交互另用模拟时钟以及实机操作检查。

本轮没有发现新的 P0。下表的 P、S 与首轮相同，V 为 app/src/source-antigravity-cloud.jsx，C 为 app/src/source-composer.jsx。仅通过代码复现的条目已单独标明。

|级别|复现条件和证据|根因及修复位置|
|---|---|---|
|P1|实机 74 列双页表单，勾选苹果和梨，移动至 Write-in。数字前缀让多选框显示成单选和原始 [x]，提交按钮消失。|P 2632、2810、2853、3146。识别编号题与 space Toggle，排除下方的 needs you 状态，保留已选状态和自填入口。|
|P1|实机 60 列，题目问号、题干、Question 1/1 分行。双页表单顶部两行黄色问句进入聊天，长题目重复，回答另起用户轮次。|P 2571、3116、4316。回溯有黄色样式的连续题干，重建折行标题，按原轮次归入工具回执。|
|P1|实机在带历史的 60×22 提问时，旧问句接上蓝色提示尾段。80→60→100 列时旧表格及重复用户消息出现在新问题前。|P 3690、5036 和 S 945、1941。按原问题、用户回显与会话清屏边界保留已确认内容，光标及选项继续读取实时卡片。|
|P1|实机展示 OAuth 和 [y/N] 示例时弹出授权卡，输入回显也出现重复。输入六行，第一帧尚在输入框，下一帧已变为蓝色。/clear 补全时也曾误弹。|P 2612、3267、3627、3652。识别带框多行编辑区、已提交蓝色回显、已确认的菜单和底部状态。仅扫描当前交互尾段。|
|P1|实机 /model 及 /effort 补全、选择器、Esc 三个阶段，历史用户消息消失或工具被分配给 turn-0。|P 3199、3247、3690。识别活跃菜单页脚，在同一个清屏边界沿用菜单打开前的聊天记录。|
|P1|实机两次同文输入后从 120 列缩到 60 列，两个历史开始时间被改为缩放时刻。不同硬折行位置导致 ID 改变。|P 1087 和 S 962。双向匹配硬折行位置，保留行内空格。仅在缩放期且能匹配已有轮次时保留时钟。|
|P1|实机切到 60×20，49 和 129 ms 时卡片消失，171 ms 后第二次重绘才出现。模拟空历史还触发读取空数组 turnId 的异常。|P 3696 和 S 1124、1941。空历史不复用，缩放中的问答卡最多合并等待 220 ms，终端原始字节继续发送。|
|P1|代码复现，同标题、同选项的下一题仍处于 respondBusy。35 ms 后的回车先于 45 ms 快照，可投到下一页。非法选项下标会被夹到最后一项。|S 135、154、1077、2173、2311、2456，V 1133。页号参与卡片身份。更新时取消旧导航，写入前核对页号，越界拒绝。|
|P1|代码复现，IPC 发送返回 ok=false 或回复前草稿已改，原路径仍清空草稿。|app/src/main.jsx 9153、9168。失败时保留，回复成功且当前草稿未变才清空。|
|P1|实机展开 Bash，命令中的 line-19 被还原为 line- 19，90 列时 A 与竖线间的空格丢失。输出最后跟着折叠快捷键。|P 3873、4586、4618。修复字母数字之间的连字符折行与带空格的管道。仅在有对应工具头提示时移除独立灰色样式的尾缀，保留 stdout 中的字面量。|
|P1|首轮旧包清单有 93 个 /private/ 项，含本机 Electron 缓存路径。首轮只在打包命令临时排除。|app/package.json 14。把排除条件固定在打包脚本中，测试确认过滤器覆盖 private 下的 Cookies 路径。未删除本地缓存，没有发现这些文件曾被外发。|
|P2|实机 Esc 跳过时问句加灰色 (skipped) 进入正文。|P 4325。识别紧邻真实黄色题干的灰色回执，保留随后助手的“跳过”及普通字面示例。|
|P2|实机 60、80 列中文长引用中出现行内 >，粗体在行边界撕裂。代码复现无色缩进示例末尾两行快捷键被删。|P 3641、4269、4819。处理独占一行的引用竖线、跨行粗体与连续等缩进快捷键。实机带颜色的代码块在原版本就能保留。|
|P2|中文 Electron 组件在问答卡出现时，模型和权限仍表现为可按，实际菜单回调直接返回。|V 2948，C 957、965、971。显式置灰，保留模型名。360 和 680 像素复验两按钮均禁用。|

### 第二轮 PTY 转义节选

每行取自独立原始片段，保留控制序列。未附账户、连接标识、全量对话及缓存。换行控制用 CR/LF 转义，命令内 printf 的反斜线单独转义。

    \x1b[33;1m?\x1b[m 选择水果\x1b[?7h\x1b[11G\x1b[?7l\r\n\x1b[K\x1b[33;1m?\x1b[m 选择颜色
      1. [x] 苹果\x1b[?7h\x1b[14G\x1b[?7l\r\n\x1b[K\x1b[94m>
    \x1b[94;1mspace\x1b[90;22m Toggle · \x1b[94;1menter\x1b[90;22m Submit
    \x1b[1mQuestion 1/1:\x1b[K\x1b[?7l\x1b[m\r\n\x1b[K\x1b[1m请选择你希望在明天
    \x1b[1;34m  请选择你希望在明天的户外活动中带上的物品，可以同时选择多\x1b[m
    line-18\\nline-\x1b[m\r\n\x1b[37m19\\nline-20\\n')\x1b[m \x1b[37m(ctrl+o to collapse)\x1b[m
    line-20 \x1b[37m(ctrl+o to collapse)\x1b[m
      │\x1b[?7l\n\x08\x1b[K这是一段用于验证渲染效果的长引用内容，其中不仅包含完整
      Then paste the authorization code from the page:\x1b[K\r\n  Continue? [y/N]
    \x1b[37m(skipped)\x1b[m\r\n⣷  Working...

### 第二轮验收与边界

- 本轮增加 30 项测试，并补充既有组件断言。新增文件为 app/tests/antigravity-cloud-soak.test.mjs，另在 antigravity-cloud-wave1-backend.test.mjs 和 antigravity-cloud-track-c.test.mjs 覆盖异步与 UI 路径。先记录失败，再修复。运行 node --test --test-force-exit tests/antigravity-cloud*.test.mjs，174 项通过，0 失败、0 跳过。
- 从已安装 app.asar 取出 parser 与 model，逐块回放两份本轮实机记录。未再次出现假授权卡。双页选择从 74 列切到 60 和 100 列时历史内容相同，苹果与梨同时选中，下一页序号正确。/model 和 /effort 打开及退出后 items 与操作前完全一致。七次 Bash 宽度变化后命令一致，输出止于 line-20。用例保留脱敏片段，完整原始会话和临时 Electron 配置已清理。
- 中文卡片通过隔离的 Electron 窗口加载项目组件和样式，在 360、680 像素宽度检查多选、单选、自填、长标题、长选项、提交及菜单可用状态。原始 Terminal 仍按 CLI 原样显示。真实 OAuth、切换其他历史会话、Bypass 和普通文件审批仍沿用首轮限制。长时间探测不能覆盖任意终端尺寸、CLI 版本或重绘顺序。
- npx vite build 与 PREPARE_UI_SKIP_VERIFIERS=1 npm run build 均通过。按 package.json 的 package 脚本执行本地二进制、原生构建、资源准备、打包及 bundle-harness，止于 sign-local 之前。Vite 提示已有动态与静态导入混用，打包器跳过可选 .icon 格式，已确认 electron.icns 存在。
- 在同卷用 renameatx_np 的 RENAME_SWAP 交换 /Applications/OpenClaude Desktop.app。原应用保留在 releases/pre-cloud-soak-20261221/OpenClaude Desktop.app，上轮构建目录保留在同目录下的 prior-release。未结束运行中的旧进程。安装包 0.3.1 的 app.asar 共 2,158 项，不含根目录 private。校验了核心 Electron 模块、中文资源、前端入口与 dist/assets 下的 JS、node-pty、两个原生模块、Harness 和 Cowork 镜像。安装后的 SHA-256 为 843e43d1249819fcca3d651e6830e1f7330e0dab75413233d4a0a5b83955b92c。
