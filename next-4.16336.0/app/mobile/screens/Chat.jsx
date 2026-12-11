import { useState } from "react";
import Composer from "../components/Composer.jsx";
import Spark from "../components/Spark.jsx";
import Icon from "../icons.jsx";
import { useMessages } from "../bridge.js";

/* Blank thread: one centred spark plus a headline. Conversation: a two-line
   title block at x=76 and a full-width transcript (no bubbles), then the
   in-thread composer. */

function Block({ block }) {
  if (block.kind === "tool") {
    return (
      <button className="msg-tool">
        <span className="msg-tool-glyph">
          <Icon name="CommandLinePrompt" />
        </span>
        <span className="msg-tool-label">{block.detail || block.name}</span>
        <span className="msg-tool-caret">
          <Icon name="CaretRight" />
        </span>
      </button>
    );
  }
  if (block.kind === "code") {
    return (
      <div className="code">
        <div className="code-lang">{block.lang}</div>
        <pre className="code-body">{block.text}</pre>
      </div>
    );
  }
  return <p>{block.text}</p>;
}

export default function Chat({ thread, onMenu }) {
  const messages = useMessages(thread?.id);
  const [draft, setDraft] = useState("");
  const [sent, setSent] = useState([]);

  const empty = messages.length === 0 && sent.length === 0;

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setSent((s) => [...s, text]);
    setDraft("");
  };

  if (empty) {
    return (
      <>
        <header className="nav">
          <button className="nav-btn" id="drawer-toggle" onClick={onMenu} aria-label="打开侧边栏">
            <Icon name="Menu" />
          </button>

          <button className="nav-btn" style={{ marginInlineStart: "auto" }} aria-label="无痕对话">
            <Icon name="Ghost" />
          </button>
        </header>

        <div className="empty">
          <div className="empty-mark">
            <Spark size={36} />
          </div>
          <h1 className="empty-title">向 Claude 提出任何问题</h1>
        </div>

        <Composer variant="home" value={draft} onChange={(e) => setDraft(e.target.value)} onSend={send} />
      </>
    );
  }

  return (
    <>
      <header className="nav nav--thread">
        <button className="nav-btn" id="drawer-toggle" onClick={onMenu} aria-label="打开侧边栏">
          <Icon name="Menu" />
        </button>

        <div className="nav-thread">
          <span className="nav-thread-title">{thread?.title ?? "新会话"}</span>
          <span className="nav-thread-sub">{thread?.repo ?? "最近"}</span>
        </div>

        <div className="nav-capsule nav-capsule--thread">
          <button className="nav-btn nav-btn--usage" aria-label="查看用量">
            <span className="nav-ring" />
          </button>
          <button className="nav-btn nav-btn--more" aria-label="更多">
            <Icon name="DotsHorizontal" />
          </button>
        </div>
      </header>

      <div className="scroll">
        <div className="thread">
          {messages.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="msg msg--me">
                <span className="msg-you">你:</span>
                <div className="msg-mine">{m.text}</div>
              </div>
            ) : (
              <div key={i} className="msg">
                <div className="msg-body">
                  {m.blocks.map((b, j) => (
                    <Block key={j} block={b} />
                  ))}
                </div>
                <div className="msg-actions">
                  <button className="msg-action" aria-label="复制">
                    <Icon name="Copy" />
                  </button>
                  <button className="msg-action" aria-label="朗读">
                    <Icon name="Speaker" />
                  </button>
                </div>
              </div>
            )
          )}
          {sent.map((text, i) => (
            <div key={`s${i}`} className="msg msg--me">
              <span className="msg-you">你:</span>
              <div className="msg-mine">{text}</div>
            </div>
          ))}
        </div>
      </div>

      <Composer variant="thread" value={draft} onChange={(e) => setDraft(e.target.value)} onSend={send} />
    </>
  );
}
