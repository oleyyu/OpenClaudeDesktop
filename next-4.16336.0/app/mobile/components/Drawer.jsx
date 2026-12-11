import Icon from "../icons.jsx";
import { useThreads } from "../bridge.js";

/* Left drawer, 320 wide on #101010.
     bar     "Claude" serif 24 at x=20, search disc 44 at x=256
     rows    48 tall from y=118, glyph 20 at x=27, label 15pt later
     footer  "查看全部" 44 tall, then avatar 44 at x=30 and the solid
             "新建会话" pill 131×44 at x=156                                    */

const DESTINATIONS = [
  { id: "projects", label: "项目", icon: "Projects" },
  { id: "code", label: "Code", icon: "Code" },
  { id: "artifacts", label: "Artifacts", icon: "Artifacts" },
  { id: "scheduled", label: "定时任务", icon: "Clock" },
];

export default function Drawer({ open, onClose, activeId, onPick, onCode, onNew }) {
  const threads = useThreads();

  return (
    <>
      <div className="scrim" data-open={open} onClick={onClose} aria-hidden={!open} tabIndex={-1} />

      <aside className="drawer" data-open={open} aria-label="侧边栏">
        <div className="drawer-bar">
          <button className="drawer-brand" onClick={onNew}>
            Claude
          </button>
          <button className="drawer-search" aria-label="搜索">
            <Icon name="Search" />
          </button>
        </div>

        <div className="drawer-list">
          {DESTINATIONS.map((d) => (
            <button
              key={d.id}
              className="drawer-row"
              onClick={d.id === "code" ? onCode : undefined}
            >
              <span className="drawer-glyph">
                <Icon name={d.icon} />
              </span>
              <span className="drawer-row-title">{d.label}</span>
            </button>
          ))}

          <div className="drawer-label">最近</div>

          {threads.map((t) => (
            <button
              key={t.id}
              className="drawer-row"
              aria-current={t.id === activeId}
              onClick={() => onPick(t)}
            >
              <span className="drawer-glyph">
                <Icon name={t.kind === "chat" ? "Comment" : "Code"} />
              </span>
              <span className="drawer-row-title">{t.title}</span>
              {t.unread && <span className="drawer-row-dot" aria-label="未读" />}
            </button>
          ))}
        </div>

        <div className="drawer-foot">
          <button className="drawer-viewall">
            查看全部
            <Icon name="CaretRight" />
          </button>

          <div className="drawer-base">
            <span className="drawer-avatar">OY</span>
            <button className="drawer-new" onClick={onNew}>
              <Icon name="Add" />
              <span>新建会话</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
