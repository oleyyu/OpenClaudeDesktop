import { useTasks } from "../bridge.js";
import Icon from "../icons.jsx";

/* Code destination on surface-0 (#0b0b0b).
     nav: drawer disc 44 @20 · title centred · trailing capsule 110×44 @309.7
          holding the clock and the 36pt clay avatar
     body: "Devices" 19 tall @140.5 · Add device 135.3×44 @24
           "Sessions" 52 tall @228 · flat 72-tall rows, glyph 20 @26,
           title 16/21.3 @64, sub 15/19 @64, 8pt unread dot at x=408        */

const statusText = (s) => (s === "running" ? "进行中" : s === "done" ? "已完成" : "等待你");

export default function Code({ onMenu, onOpen }) {
  const tasks = useTasks("code");

  return (
    <>
      <header className="nav">
        <button className="nav-btn" id="drawer-toggle" onClick={onMenu} aria-label="打开侧边栏">
          <Icon name="Menu" />
        </button>

        <div className="nav-title">Code</div>

        <div className="nav-capsule">
          <button className="nav-capsule__clock" aria-label="定时任务">
            <Icon name="Clock" />
          </button>
          <button className="nav-capsule__avatar" aria-label="账户">
            OY
          </button>
        </div>
      </header>

      <div className="scroll">
        <div className="code-section">
          <div className="code-label">设备</div>
          <button className="code-adddev">
            <Icon name="Add" />
            <span>添加设备</span>
          </button>
        </div>

        <div className="code-sessions-label">会话</div>

        <div className="code-rows">
          {tasks.map((t) => (
            <button key={t.id} className="code-row" onClick={() => onOpen?.(t)}>
              <span className="code-row-glyph" data-tone={t.status}>
                {t.status === "running" ? <Icon name="ArrowClockwise" /> : <i className="code-row-circle" />}
              </span>

              <span className="code-row-body">
                <span className="code-row-title">{t.title}</span>
                <span className="code-row-sub">
                  <span>
                    {statusText(t.status)} · {t.repo}
                  </span>
                  <Icon name="Laptop" />
                </span>
              </span>

              {t.unread && <span className="code-row-dot" aria-label="未读" />}
            </button>
          ))}
        </div>
      </div>

      <div className="code-float">
        <button className="code-search" aria-label="搜索">
          <Icon name="Search" />
        </button>
        <button className="code-new" onClick={() => onOpen?.(null)}>
          <Icon name="Add" />
          <span>新建会话</span>
        </button>
      </div>
    </>
  );
}
