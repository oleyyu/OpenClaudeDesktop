import Icon from "../icons.jsx";

/* Composer card, measured twice over: the AX frames give the targets, the
   screenshot gives the surface. One 424×96 card at x=8, radius 24, 12.5% white;
   inside: a transparent 46pt field, then a 36pt row of
   + disc 32 · model pill 133×36 · mic disc 32 · solid Talk pill 81×36. */
export default function Composer({
  variant = "home",
  value,
  onChange,
  onSend,
  placeholder,
  model,
}) {
  const ready = value.trim().length > 0;
  const inThread = variant === "thread";
  const hint = placeholder || (inThread ? "为这一轮之后排队…" : "与 Claude 对话");
  // the in-thread picker is 118 wide and drops the effort suffix, as shipped
  const modelLabel = model || (inThread ? "Opus 5.5" : "Opus 5.5 Max");

  return (
    <div className={inThread ? "composer composer--thread" : "composer"}>
      <textarea
        className="composer-field"
        id="chat-input"
        rows={1}
        value={value}
        onChange={onChange}
        placeholder={hint}
        aria-label={hint}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (ready) onSend();
          }
        }}
      />

      <div className="composer-row">
        <button className="composer-add" aria-label={inThread ? "添加上下文" : "添加文件和更多"}>
          <Icon name="Add" />
        </button>

        <button className="composer-model" id="chat-model-picker">
          <span>{modelLabel}</span>
          <Icon name="CaretDown" />
        </button>

        <div className="composer-end">
          <button className="composer-mic" aria-label="开始听写">
            <Icon name="Microphone" />
          </button>

          {inThread ? (
            <button
              className="composer-stop"
              data-ready={ready}
              onClick={() => ready && onSend()}
              aria-label="发送"
            >
              <Icon name="ArrowUp" />
            </button>
          ) : (
            <>
              <button className="composer-talk" aria-label="开始语音对话">
                <Icon name="Voice" />
                <span>Talk</span>
              </button>
              <button
                className="composer-send"
                data-ready={ready}
                onClick={() => ready && onSend()}
                aria-label="发送"
                disabled={!ready}
              >
                <Icon name="ArrowUp" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
